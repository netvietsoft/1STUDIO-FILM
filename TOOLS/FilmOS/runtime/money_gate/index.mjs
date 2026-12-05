/**
 * FilmOS SOP V3.0 — Money Gate (Task A06)
 * Enforced at EVERY entrypoint: CLI, HTTP, queue, adapter, MCP.
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Invariants:
 * - remaining = authorized_cap - actual_confirmed_spend - outstanding_reservations (ZERO double-counting!)
 * - Blocks (T09) if approval missing, expired, wrong project/scope/provider/manifest_hash,
 *   unknown cost estimate, over budget_limit/cap, or takeCount >= takeLimit.
 * - Blocks (T10) if request.purpose === 'draft' OR request.allow_draft_t2v === true
 *   when targetPipeline === 'master' (DRAFT_FORBIDDEN_IN_MASTER).
 * - settleReservation(reservationId, actualSpend) settles actual spend and releases delta cleanly.
 * - holdUnknownReservation(reservationId, reason) locks reservation during SUBMIT_UNKNOWN until reconciled.
 */

import crypto from 'node:crypto';
import { computeProjectEconomics, COST_COMPONENTS } from './economics.mjs';

export { computeProjectEconomics, COST_COMPONENTS };

const VALID_ENTRY_POINTS = new Set(['cli', 'http', 'queue', 'adapter', 'mcp']);

function round6(n) {
  return Number(Number(n).toFixed(6));
}

function approvalCoversScope(approval, { targetPipeline, shotId, allowDraftT2v }) {
  const scope = approval.scope;
  if (!scope) return false;
  if (typeof scope === 'string') {
    if (scope === 'all') return true;
    if (scope === targetPipeline) return true;
    if (shotId && scope === shotId) return true;
    return false;
  }
  if (Array.isArray(scope)) {
    return scope.includes('all') || scope.includes(targetPipeline) || (shotId && scope.includes(shotId));
  }
  if (typeof scope === 'object') {
    if (Array.isArray(scope.pipelines) && !scope.pipelines.includes(targetPipeline)) return false;
    if (Array.isArray(scope.shots) && shotId && !scope.shots.includes(shotId)) return false;
    if (allowDraftT2v && scope.allow_draft_t2v === false) return false;
    return true;
  }
  return false;
}

function approvalAllowsProvider(approval, providerProfileId) {
  if (!providerProfileId) return false;
  if (Array.isArray(approval.allowed_providers)) {
    return approval.allowed_providers.includes(providerProfileId);
  }
  if (approval.provider_profile_id) {
    return approval.provider_profile_id === providerProfileId;
  }
  if (approval.provider) {
    return approval.provider === providerProfileId;
  }
  return false;
}

export class MoneyGate {
  constructor(options = {}) {
    this.projectId = options.projectId || null;
    this.currency = options.currency || 'USD';
    const cap = Number(options.authorizedCap ?? options.authorized_cap ?? 0);
    if (!Number.isFinite(cap) || cap < 0) {
      throw new Error(`authorizedCap must be a finite number >= 0 (got ${options.authorizedCap})`);
    }
    this.authorized_cap = round6(cap);
    this.maxConcurrency = Math.max(1, Number(options.maxConcurrency ?? 4));
    this.actual_confirmed_spend = 0;
    this._reservations = new Map();
    this._ledger = [];
    this._seq = 0;
  }

  get outstanding_reservations() {
    let sum = 0;
    for (const r of this._reservations.values()) {
      if (r.status === 'RESERVED' || r.status === 'HELD_UNKNOWN') {
        sum += r.estimated_amount;
      }
    }
    return round6(sum);
  }

  get remaining_budget() {
    return round6(this.authorized_cap - this.actual_confirmed_spend - this.outstanding_reservations);
  }

  get active_concurrency() {
    let count = 0;
    for (const r of this._reservations.values()) {
      if (r.status === 'RESERVED' || r.status === 'HELD_UNKNOWN') count += 1;
    }
    return count;
  }

  _spendByApprovalId(approvalId) {
    let sum = 0;
    for (const r of this._reservations.values()) {
      if (r.approval_id !== approvalId) continue;
      if (r.status === 'RESERVED' || r.status === 'HELD_UNKNOWN') sum += r.estimated_amount;
      else if (r.status === 'SETTLED') sum += r.actual_amount;
    }
    return round6(sum);
  }

  _recordEvent(type, payload) {
    this._seq += 1;
    const ev = {
      seq: this._seq,
      event_type: type,
      ts: new Date().toISOString(),
      ...payload
    };
    this._ledger.push(ev);
    return ev;
  }

  _block(code, reason, meta = {}) {
    this._recordEvent('BLOCK', { code, reason, ...meta });
    return {
      ok: false,
      verdict: 'BLOCKED',
      code,
      reason,
      remaining_budget: this.remaining_budget,
      ...meta
    };
  }

  /**
   * Authorize and atomically reserve budget for a RenderRequest at ANY entrypoint.
   */
  authorizeAndReserve({
    request,
    approval,
    estimate,
    entryPoint = 'cli',
    targetPipeline = 'draft',
    takeCount = 0,
    takeLimit = 3,
    now = new Date()
  } = {}) {
    const ep = String(entryPoint || '').toLowerCase();
    const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);

    if (!VALID_ENTRY_POINTS.has(ep)) {
      return this._block('INVALID_ENTRYPOINT', `Unrecognized MoneyGate entrypoint "${entryPoint}"`, { entry_point: entryPoint });
    }
    if (!request || typeof request !== 'object') {
      return this._block('INVALID_REQUEST', 'RenderRequest object is required', { entry_point: ep });
    }

    // T10: Hard isolation — draft requests or allow_draft_t2v can NEVER enter master pipeline!
    if (
      String(targetPipeline).toLowerCase() === 'master' &&
      (request.purpose === 'draft' || request.allow_draft_t2v === true)
    ) {
      return this._block(
        'DRAFT_FORBIDDEN_IN_MASTER',
        'Draft request or allow_draft_t2v override is strictly forbidden in master pipeline (T10)',
        { entry_point: ep, request_id: request.request_id, purpose: request.purpose, allow_draft_t2v: !!request.allow_draft_t2v }
      );
    }

    // T09: Approval existence & actor (accept both canonical approver_id and legacy approver)
    const approverActor = approval?.approver_id || approval?.approver;
    if (!approval || typeof approval !== 'object' || !approval.approval_id || !approverActor) {
      return this._block(
        'APPROVAL_MISSING',
        'Valid human approval record (approval_id + approver_id/approver) is required before any paid reservation (T09)',
        { entry_point: ep, request_id: request.request_id }
      );
    }
    if (approval.status && String(approval.status).toUpperCase() !== 'APPROVED') {
      return this._block(
        'APPROVAL_NOT_ACTIVE',
        `Approval "${approval.approval_id}" has status="${approval.status}"`,
        { entry_point: ep, approval_id: approval.approval_id }
      );
    }

    // Expiry check
    if (!approval.expires_at || !Number.isFinite(Date.parse(approval.expires_at)) || Date.parse(approval.expires_at) <= nowMs) {
      return this._block(
        'APPROVAL_EXPIRED',
        `Approval "${approval.approval_id}" is missing expires_at or has expired`,
        { entry_point: ep, approval_id: approval.approval_id, expires_at: approval.expires_at || null }
      );
    }

    // Project binding check
    if (!approval.project_id || approval.project_id !== request.project_id) {
      return this._block(
        'APPROVAL_PROJECT_MISMATCH',
        `Approval project_id "${approval.project_id}" does not match request project_id "${request.project_id}"`,
        { entry_point: ep, approval_id: approval.approval_id }
      );
    }
    if (this.projectId && request.project_id !== this.projectId) {
      return this._block(
        'MONEY_GATE_PROJECT_MISMATCH',
        `Request project_id "${request.project_id}" does not match MoneyGate project "${this.projectId}"`,
        { entry_point: ep }
      );
    }

    // Scope check
    if (!approvalCoversScope(approval, { targetPipeline, shotId: request.shot_id, allowDraftT2v: request.allow_draft_t2v })) {
      return this._block(
        'APPROVAL_SCOPE_MISMATCH',
        `Approval "${approval.approval_id}" scope does not cover pipeline="${targetPipeline}" shot="${request.shot_id}"`,
        { entry_point: ep, approval_id: approval.approval_id }
      );
    }

    // Provider check
    if (!approvalAllowsProvider(approval, request.provider_profile_id)) {
      return this._block(
        'APPROVAL_PROVIDER_MISMATCH',
        `Approval "${approval.approval_id}" does not permit provider "${request.provider_profile_id}"`,
        { entry_point: ep, approval_id: approval.approval_id, provider_profile_id: request.provider_profile_id }
      );
    }

    // Manifest hash check (accept both canonical manifest_hash and input_manifest_sha256)
    const approvalHash = approval.manifest_hash || approval.input_manifest_sha256;
    const reqHash = request.manifest_hash || request.input_manifest_sha256;
    if (!approvalHash || !reqHash || approvalHash !== reqHash) {
      return this._block(
        'APPROVAL_MANIFEST_HASH_MISMATCH',
        'Approval manifest hash does not match immutable RenderRequest manifest_hash',
        { entry_point: ep, approval_id: approval.approval_id }
      );
    }

    // Take limit check
    if (!Number.isFinite(Number(takeLimit)) || Number(takeLimit) <= 0 || Number(takeCount) >= Number(takeLimit)) {
      return this._block(
        'TAKE_LIMIT_EXCEEDED',
        `Shot takeCount (${takeCount}) reached or exceeded takeLimit (${takeLimit})`,
        { entry_point: ep, take_count: takeCount, take_limit: takeLimit }
      );
    }

    // Cost estimate check (fail closed on unknown cost!)
    if (!estimate || estimate.unknown === true || !Number.isFinite(Number(estimate.amount)) || Number(estimate.amount) < 0) {
      return this._block(
        'COST_ESTIMATE_UNKNOWN',
        'Cannot reserve budget when cost estimate is missing, unknown, or negative',
        { entry_point: ep, request_id: request.request_id }
      );
    }
    const estAmount = round6(Number(estimate.amount));

    // Approval budget_limit check
    if (approval.budget_limit !== undefined && approval.budget_limit !== null) {
      const limit = Number(approval.budget_limit);
      const priorUsed = this._spendByApprovalId(approval.approval_id);
      if (!Number.isFinite(limit) || priorUsed + estAmount > limit + 1e-9) {
        return this._block(
          'APPROVAL_BUDGET_LIMIT_EXCEEDED',
          `Estimated spend (${priorUsed + estAmount}) exceeds approval budget_limit (${limit})`,
          { entry_point: ep, approval_id: approval.approval_id, requested: estAmount, prior_used: priorUsed, budget_limit: limit }
        );
      }
    }

    // Project remaining cap check (T09!)
    if (estAmount > this.remaining_budget + 1e-9) {
      return this._block(
        'BUDGET_EXCEEDED',
        `Estimated spend (${estAmount}) exceeds remaining authorized budget (${this.remaining_budget})`,
        { entry_point: ep, requested: estAmount, remaining_budget: this.remaining_budget, authorized_cap: this.authorized_cap }
      );
    }

    // Concurrency cap check
    if (this.active_concurrency >= this.maxConcurrency) {
      return this._block(
        'CONCURRENCY_LIMIT_EXCEEDED',
        `Active reservations (${this.active_concurrency}) reached maxConcurrency (${this.maxConcurrency})`,
        { entry_point: ep, active_concurrency: this.active_concurrency, max_concurrency: this.maxConcurrency }
      );
    }

    // Atomic reservation
    const reservationId = `RES_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const ts = new Date(nowMs).toISOString();
    const record = {
      reservation_id: reservationId,
      request_id: request.request_id || null,
      project_id: request.project_id,
      shot_id: request.shot_id || null,
      take_id: request.take_id || null,
      approval_id: approval.approval_id,
      approver_id: approverActor,
      approver: approverActor,
      provider_profile_id: request.provider_profile_id,
      entry_point: ep,
      target_pipeline: targetPipeline,
      estimated_amount: estAmount,
      actual_amount: null,
      status: 'RESERVED',
      reason: 'AUTHORIZED_AND_RESERVED',
      created_at: ts,
      updated_at: ts
    };
    this._reservations.set(reservationId, record);
    this._recordEvent('RESERVE', {
      reservation_id: reservationId,
      request_id: record.request_id,
      approval_id: record.approval_id,
      estimated_amount: estAmount,
      remaining_after_reserve: this.remaining_budget
    });

    const approvedRequest = Object.freeze({
      ...request,
      approval_id: approval.approval_id,
      money_gate_reservation_id: reservationId,
      state: 'RESERVED'
    });

    return {
      ok: true,
      verdict: 'RESERVED',
      reservation_id: reservationId,
      estimated_amount: estAmount,
      remaining_after_reserve: this.remaining_budget,
      approval_id: approval.approval_id,
      approved_request: approvedRequest
    };
  }

  /**
   * Settle a RESERVED or HELD_UNKNOWN reservation with actual confirmed spend.
   * Releases (estimated_amount - actualSpend) cleanly with zero double-counting.
   */
  settleReservation(reservationId, actualSpend) {
    const rec = this._reservations.get(String(reservationId || ''));
    if (!rec) {
      return { ok: false, code: 'RESERVATION_NOT_FOUND', reservation_id: reservationId };
    }
    if (rec.status !== 'RESERVED' && rec.status !== 'HELD_UNKNOWN') {
      return {
        ok: false,
        code: 'RESERVATION_ALREADY_FINALIZED',
        reservation_id: reservationId,
        current_status: rec.status
      };
    }
    const actual = Number(actualSpend);
    if (!Number.isFinite(actual) || actual < 0) {
      return { ok: false, code: 'INVALID_ACTUAL_SPEND', actual_spend: actualSpend };
    }

    rec.status = 'SETTLED';
    rec.actual_amount = round6(actual);
    rec.updated_at = new Date().toISOString();
    rec.reason = 'SETTLED_ACTUAL_SPEND';
    this.actual_confirmed_spend = round6(this.actual_confirmed_spend + rec.actual_amount);

    const deltaReleased = round6(rec.estimated_amount - rec.actual_amount);
    this._recordEvent('SETTLE', {
      reservation_id: reservationId,
      estimated_amount: rec.estimated_amount,
      actual_amount: rec.actual_amount,
      delta_released: deltaReleased,
      actual_confirmed_spend: this.actual_confirmed_spend,
      remaining_budget: this.remaining_budget
    });

    return {
      ok: true,
      reservation_id: reservationId,
      estimated_amount: rec.estimated_amount,
      actual_spend: rec.actual_amount,
      delta_released: deltaReleased,
      actual_confirmed_spend: this.actual_confirmed_spend,
      outstanding_reservations: this.outstanding_reservations,
      remaining_budget: this.remaining_budget
    };
  }

  /**
   * Lock reservation in HELD_UNKNOWN during SUBMIT_UNKNOWN until provider reconciliation finishes (T07).
   */
  holdUnknownReservation(reservationId, reason = 'SUBMIT_UNKNOWN') {
    const rec = this._reservations.get(String(reservationId || ''));
    if (!rec) {
      return { ok: false, code: 'RESERVATION_NOT_FOUND', reservation_id: reservationId };
    }
    if (rec.status !== 'RESERVED' && rec.status !== 'HELD_UNKNOWN') {
      return { ok: false, code: 'INVALID_RESERVATION_STATE', current_status: rec.status };
    }
    rec.status = 'HELD_UNKNOWN';
    rec.reason = String(reason || 'SUBMIT_UNKNOWN');
    rec.updated_at = new Date().toISOString();
    this._recordEvent('HOLD_UNKNOWN', {
      reservation_id: reservationId,
      reason: rec.reason,
      locked_amount: rec.estimated_amount,
      remaining_budget: this.remaining_budget
    });
    return {
      ok: true,
      reservation_id: reservationId,
      status: rec.status,
      locked_amount: rec.estimated_amount,
      outstanding_reservations: this.outstanding_reservations,
      remaining_budget: this.remaining_budget
    };
  }

  /**
   * Release an unused reservation (e.g. cancelled before submission or verified zero charge).
   */
  releaseReservation(reservationId, reason = 'CANCELLED_BEFORE_SUBMIT', { reconciledZeroCharge = false } = {}) {
    const rec = this._reservations.get(String(reservationId || ''));
    if (!rec) {
      return { ok: false, code: 'RESERVATION_NOT_FOUND', reservation_id: reservationId };
    }
    if (rec.status === 'HELD_UNKNOWN' && !reconciledZeroCharge) {
      return {
        ok: false,
        code: 'RECONCILE_REQUIRED_BEFORE_RELEASE',
        reason: 'Cannot release HELD_UNKNOWN reservation without verified zero-charge reconciliation'
      };
    }
    if (rec.status !== 'RESERVED' && rec.status !== 'HELD_UNKNOWN') {
      return { ok: false, code: 'RESERVATION_ALREADY_FINALIZED', current_status: rec.status };
    }
    rec.status = 'RELEASED';
    rec.actual_amount = 0;
    rec.reason = String(reason);
    rec.updated_at = new Date().toISOString();
    this._recordEvent('RELEASE_RESERVATION', {
      reservation_id: reservationId,
      released_amount: rec.estimated_amount,
      reason: rec.reason,
      remaining_budget: this.remaining_budget
    });
    return {
      ok: true,
      reservation_id: reservationId,
      released_amount: rec.estimated_amount,
      remaining_budget: this.remaining_budget
    };
  }

  getReservation(reservationId) {
    const rec = this._reservations.get(String(reservationId || ''));
    return rec ? { ...rec } : null;
  }

  getSummary() {
    return {
      project_id: this.projectId,
      currency: this.currency,
      authorized_cap: this.authorized_cap,
      actual_confirmed_spend: this.actual_confirmed_spend,
      outstanding_reservations: this.outstanding_reservations,
      remaining_budget: this.remaining_budget,
      active_concurrency: this.active_concurrency,
      max_concurrency: this.maxConcurrency,
      reservation_count: this._reservations.size,
      ledger_events: this._ledger.length
    };
  }

  getLedger() {
    return this._ledger.map(e => ({ ...e }));
  }
}

export default MoneyGate;
