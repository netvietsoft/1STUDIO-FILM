/**
 * FilmOS SOP V3.0 — Durable Job & Take Registry with Lease Fencing & Idempotency (Task A06 / T07, T08, T13, T21, T25)
 * Backed by CrashSafeWalStore (zero external dependencies — Pure Node.js v20 ESM).
 *
 * Take State Machine:
 *   DRAFT_REQUESTED -> RESERVED -> SUBMITTING -> SUBMITTED -> RUNNING -> RENDERED
 *   -> QC_REVIEW -> APPROVED | REJECTED | NEEDS_HUMAN
 *   Branches: SUBMIT_UNKNOWN | FAILED | CANCELLED | STALE
 *
 * Hard Invariants:
 * - Every transition validated strictly and logged with { from, to, timestamp, actor, reason, artifact_hash }.
 * - Lease fencing via monotonic fence tokens prevents split-brain workers.
 * - submitWithIdempotency() persists SUBMITTING before calling adapter.submit().
 *   On timeout -> SUBMIT_UNKNOWN + locks MoneyGate reservation + BLOCKS blind retries until reconcileJob() (T07).
 * - On worker restart (new JobTakeRegistry on same WAL dir) -> recovers exact states and refuses duplicate submit (T08).
 * - selectTake(shotId, takeId) ONLY allows takes in state APPROVED with matching valid output_sha256 (T13, T25).
 */

import crypto from 'node:crypto';
import { CrashSafeWalStore, computeEntryChecksum } from './wal-store.mjs';

export { CrashSafeWalStore, computeEntryChecksum };

const SHA256_RE = /^[a-f0-9]{64}$/i;

export const TAKE_STATES = Object.freeze({
  DRAFT_REQUESTED: 'DRAFT_REQUESTED',
  RESERVED: 'RESERVED',
  SUBMITTING: 'SUBMITTING',
  SUBMITTED: 'SUBMITTED',
  RUNNING: 'RUNNING',
  RENDERED: 'RENDERED',
  QC_REVIEW: 'QC_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  NEEDS_HUMAN: 'NEEDS_HUMAN',
  SUBMIT_UNKNOWN: 'SUBMIT_UNKNOWN',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  STALE: 'STALE'
});

export const ALLOWED_TAKE_TRANSITIONS = Object.freeze({
  DRAFT_REQUESTED: ['RESERVED', 'CANCELLED', 'FAILED', 'STALE'],
  RESERVED: ['SUBMITTING', 'CANCELLED', 'FAILED', 'STALE'],
  SUBMITTING: ['SUBMITTED', 'SUBMIT_UNKNOWN', 'FAILED', 'CANCELLED'],
  SUBMITTED: ['RUNNING', 'RENDERED', 'FAILED', 'CANCELLED', 'SUBMIT_UNKNOWN', 'STALE'],
  RUNNING: ['RENDERED', 'FAILED', 'CANCELLED', 'SUBMIT_UNKNOWN', 'STALE'],
  RENDERED: ['QC_REVIEW', 'FAILED', 'STALE'],
  QC_REVIEW: ['APPROVED', 'REJECTED', 'NEEDS_HUMAN', 'STALE'],
  NEEDS_HUMAN: ['APPROVED', 'REJECTED', 'QC_REVIEW', 'STALE'],
  SUBMIT_UNKNOWN: ['SUBMITTED', 'RUNNING', 'RENDERED', 'FAILED', 'CANCELLED'],
  APPROVED: ['STALE'],
  REJECTED: [],
  FAILED: [],
  CANCELLED: [],
  STALE: []
});

const ACTIVE_OR_DONE_IDEMPOTENCY_STATES = new Set([
  'SUBMITTING',
  'SUBMITTED',
  'RUNNING',
  'RENDERED',
  'QC_REVIEW',
  'APPROVED',
  'NEEDS_HUMAN'
]);

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function createEmptyState() {
  return {
    takes: {},
    jobsByIdempotency: {},
    selectedTakes: {},
    leases: {},
    fenceSeq: 0
  };
}

function applyWalEntry(state, entry) {
  const s = state || createEmptyState();
  const { op, payload } = entry;
  if (op === 'CREATE_TAKE') {
    s.takes[payload.take_id] = JSON.parse(JSON.stringify(payload));
    if (payload.idempotency_key) {
      s.jobsByIdempotency[payload.idempotency_key] = {
        idempotency_key: payload.idempotency_key,
        take_id: payload.take_id,
        shot_id: payload.shot_id,
        project_id: payload.project_id,
        request_id: payload.request_id || null,
        provider_job_id: payload.provider_job_id || null,
        reservation_id: payload.reservation_id || null,
        approval_id: payload.approval_id || null,
        state: payload.state,
        updated_at: entry.ts
      };
    }
  } else if (op === 'TAKE_TRANSITION') {
    const take = s.takes[payload.take_id];
    if (take) {
      take.state = payload.to;
      take.updated_at = payload.timestamp;
      if (payload.artifact_hash) take.output_sha256 = payload.artifact_hash;
      if (payload.metadata && typeof payload.metadata === 'object') {
        if (payload.metadata.provider_job_id !== undefined) take.provider_job_id = payload.metadata.provider_job_id;
        if (payload.metadata.reservation_id !== undefined) take.reservation_id = payload.metadata.reservation_id;
        if (payload.metadata.approval_id !== undefined) take.approval_id = payload.metadata.approval_id;
        if (payload.metadata.applied_ref_ids !== undefined) take.applied_ref_ids = payload.metadata.applied_ref_ids;
        if (payload.metadata.applied_ref_hashes !== undefined) take.applied_ref_hashes = payload.metadata.applied_ref_hashes;
        if (payload.metadata.artifact_uri !== undefined) take.artifact_uri = payload.metadata.artifact_uri;
      }
      take.audit_trail.push({
        from: payload.from,
        to: payload.to,
        timestamp: payload.timestamp,
        actor: payload.actor,
        reason: payload.reason,
        artifact_hash: payload.artifact_hash || null
      });
      if (take.idempotency_key && s.jobsByIdempotency[take.idempotency_key]) {
        const job = s.jobsByIdempotency[take.idempotency_key];
        job.state = payload.to;
        job.updated_at = payload.timestamp;
        if (take.provider_job_id) job.provider_job_id = take.provider_job_id;
        if (take.reservation_id) job.reservation_id = take.reservation_id;
      }
    }
  } else if (op === 'SELECT_TAKE') {
    s.selectedTakes[payload.shot_id] = { ...payload };
  } else if (op === 'ACQUIRE_LEASE') {
    s.fenceSeq = Math.max(s.fenceSeq || 0, payload.fence_token);
    s.leases[payload.resource_id] = { ...payload };
  } else if (op === 'RENEW_LEASE') {
    if (s.leases[payload.resource_id]) {
      s.leases[payload.resource_id].expires_at_ms = payload.expires_at_ms;
      s.leases[payload.resource_id].renewed_at = payload.renewed_at;
    }
  } else if (op === 'RELEASE_LEASE') {
    delete s.leases[payload.resource_id];
  }
  return s;
}

export class JobTakeRegistry {
  constructor(options = {}) {
    if (options.walStore) {
      this.wal = options.walStore;
    } else if (options.walDir) {
      this.wal = new CrashSafeWalStore(options.walDir);
    } else {
      throw new Error('JobTakeRegistry requires options.walDir or options.walStore');
    }
    this.leaseTtlMs = Number(options.leaseTtlMs || 300_000);
    this._state = createEmptyState();
    this.recoveryReport = this.recover();
  }

  recover() {
    const report = this.wal.recover(applyWalEntry, createEmptyState);
    this._state = report.state || createEmptyState();
    return report;
  }

  checkpoint() {
    return this.wal.checkpoint(this._state);
  }

  static deriveIdempotencyKey(req) {
    return sha256Hex(
      [
        req?.project_id || '',
        req?.shot_id || '',
        req?.take_id || '',
        req?.input_manifest_sha256 || req?.request_id || ''
      ].join('|')
    );
  }

  createTake({
    take_id,
    shot_id,
    project_id,
    request_id = null,
    idempotency_key = null,
    manifest_hash = null,
    provider_profile_id = null,
    expected_ref_ids = [],
    expected_ref_hashes = {},
    reservation_id = null,
    approval_id = null,
    initial_state = TAKE_STATES.DRAFT_REQUESTED,
    actor = 'system',
    reason = 'Take registered'
  }) {
    if (!take_id || !shot_id || !project_id) {
      throw new Error('createTake requires take_id, shot_id, and project_id');
    }
    if (this._state.takes[take_id]) {
      throw new Error(`Take "${take_id}" already exists`);
    }
    if (!TAKE_STATES[initial_state]) {
      throw new Error(`Invalid initial state "${initial_state}"`);
    }
    const ts = new Date().toISOString();
    const record = {
      take_id,
      shot_id,
      project_id,
      request_id,
      idempotency_key,
      manifest_hash,
      provider_profile_id,
      provider_job_id: null,
      reservation_id,
      approval_id,
      expected_ref_ids: [...expected_ref_ids],
      expected_ref_hashes: { ...expected_ref_hashes },
      applied_ref_ids: [],
      applied_ref_hashes: {},
      artifact_uri: null,
      output_sha256: null,
      state: initial_state,
      created_at: ts,
      updated_at: ts,
      audit_trail: [
        {
          from: null,
          to: initial_state,
          timestamp: ts,
          actor,
          reason,
          artifact_hash: null
        }
      ]
    };
    const entry = this.wal.append('CREATE_TAKE', record);
    applyWalEntry(this._state, entry);
    return this.getTake(take_id);
  }

  transitionTake(
    takeId,
    nextState,
    { actor = 'system', reason = '', artifact_hash = null, metadata = null, viaReconcile = false } = {}
  ) {
    const take = this._state.takes[takeId];
    if (!take) {
      return { ok: false, code: 'TAKE_NOT_FOUND', take_id: takeId };
    }
    if (!TAKE_STATES[nextState]) {
      return { ok: false, code: 'INVALID_STATE', next_state: nextState };
    }
    const allowed = ALLOWED_TAKE_TRANSITIONS[take.state] || [];
    if (!allowed.includes(nextState)) {
      return {
        ok: false,
        code: 'INVALID_STATE_TRANSITION',
        from: take.state,
        to: nextState,
        reason: `Transition ${take.state} -> ${nextState} is forbidden`
      };
    }
    if (take.state === TAKE_STATES.SUBMIT_UNKNOWN && !viaReconcile) {
      return {
        ok: false,
        code: 'RECONCILE_REQUIRED',
        from: take.state,
        to: nextState,
        reason: 'Leaving SUBMIT_UNKNOWN requires explicit reconciliation (viaReconcile=true)'
      };
    }

    const payload = {
      take_id: takeId,
      from: take.state,
      to: nextState,
      timestamp: new Date().toISOString(),
      actor,
      reason: reason || `${take.state} -> ${nextState}`,
      artifact_hash: artifact_hash || null,
      metadata: metadata || null
    };
    const entry = this.wal.append('TAKE_TRANSITION', payload);
    applyWalEntry(this._state, entry);
    return { ok: true, take: this.getTake(takeId) };
  }

  // ===== Lease Fencing =====
  acquireLease(resourceId, ownerId, ttlMs = this.leaseTtlMs, nowMs = Date.now()) {
    const existing = this._state.leases[resourceId];
    if (existing && existing.expires_at_ms > nowMs && existing.owner_id !== ownerId) {
      return {
        ok: false,
        code: 'LEASE_HELD_BY_OTHER_OWNER',
        resource_id: resourceId,
        current_owner: existing.owner_id,
        expires_at_ms: existing.expires_at_ms
      };
    }
    const fenceToken = (this._state.fenceSeq || 0) + 1;
    const payload = {
      resource_id: resourceId,
      owner_id: ownerId,
      fence_token: fenceToken,
      acquired_at: new Date(nowMs).toISOString(),
      renewed_at: new Date(nowMs).toISOString(),
      expires_at_ms: nowMs + Math.max(1000, Number(ttlMs))
    };
    const entry = this.wal.append('ACQUIRE_LEASE', payload);
    applyWalEntry(this._state, entry);
    return { ok: true, lease: { ...payload } };
  }

  renewLease(resourceId, ownerId, fenceToken, ttlMs = this.leaseTtlMs, nowMs = Date.now()) {
    const existing = this._state.leases[resourceId];
    if (!existing || existing.owner_id !== ownerId || existing.fence_token !== fenceToken) {
      return { ok: false, code: 'LEASE_FENCE_MISMATCH', resource_id: resourceId };
    }
    if (existing.expires_at_ms <= nowMs) {
      return { ok: false, code: 'LEASE_EXPIRED', resource_id: resourceId };
    }
    const payload = {
      resource_id: resourceId,
      owner_id: ownerId,
      fence_token: fenceToken,
      renewed_at: new Date(nowMs).toISOString(),
      expires_at_ms: nowMs + Math.max(1000, Number(ttlMs))
    };
    const entry = this.wal.append('RENEW_LEASE', payload);
    applyWalEntry(this._state, entry);
    return { ok: true, lease: { ...this._state.leases[resourceId] } };
  }

  releaseLease(resourceId, ownerId, fenceToken) {
    const existing = this._state.leases[resourceId];
    if (!existing || existing.owner_id !== ownerId || existing.fence_token !== fenceToken) {
      return { ok: false, code: 'LEASE_FENCE_MISMATCH', resource_id: resourceId };
    }
    const entry = this.wal.append('RELEASE_LEASE', { resource_id: resourceId, owner_id: ownerId, fence_token: fenceToken });
    applyWalEntry(this._state, entry);
    return { ok: true, released: true };
  }

  isLeaseValid(resourceId, ownerId, fenceToken, nowMs = Date.now()) {
    const existing = this._state.leases[resourceId];
    if (!existing) return false;
    return (
      existing.owner_id === ownerId &&
      existing.fence_token === fenceToken &&
      existing.expires_at_ms > nowMs
    );
  }

  // ===== Idempotent Submission & Unknown Reconciliation (T07, T08) =====
  async submitWithIdempotency(approvedReq, adapter, moneyGate = null, opts = {}) {
    if (!approvedReq || typeof approvedReq !== 'object') {
      return { ok: false, blocked: true, code: 'INVALID_REQUEST' };
    }
    if (!approvedReq.money_gate_reservation_id || !approvedReq.approval_id) {
      return {
        ok: false,
        blocked: true,
        code: 'MONEY_GATE_RESERVATION_REQUIRED',
        reason: 'Cannot submit job without valid money_gate_reservation_id and approval_id'
      };
    }

    const idempotencyKey = opts.idempotencyKey || JobTakeRegistry.deriveIdempotencyKey(approvedReq);
    const actor = opts.actor || 'render-executor';

    // Check existing idempotency index BEFORE calling adapter (T07 & T08!)
    const existingJob = this._state.jobsByIdempotency[idempotencyKey];
    if (existingJob) {
      if (existingJob.state === TAKE_STATES.SUBMIT_UNKNOWN) {
        return {
          ok: false,
          blocked: true,
          code: 'RECONCILE_REQUIRED_BEFORE_RETRY',
          reason: `Idempotency key "${idempotencyKey}" is in SUBMIT_UNKNOWN; blind retry is forbidden until reconcileJob() succeeds (T07)`,
          idempotency_key: idempotencyKey,
          existing_take_id: existingJob.take_id,
          existing_state: existingJob.state
        };
      }
      if (ACTIVE_OR_DONE_IDEMPOTENCY_STATES.has(existingJob.state)) {
        return {
          ok: false,
          blocked: true,
          code: 'DUPLICATE_SUBMISSION_BLOCKED',
          reason: `Idempotency key "${idempotencyKey}" already exists in state "${existingJob.state}"; duplicate submission prevented (T08)`,
          idempotency_key: idempotencyKey,
          existing_take_id: existingJob.take_id,
          existing_provider_job_id: existingJob.provider_job_id,
          existing_state: existingJob.state
        };
      }
    }

    // Ensure take record exists and reaches RESERVED -> SUBMITTING before adapter call (write-ahead!)
    const takeId = approvedReq.take_id || `TAKE_${approvedReq.shot_id}_01`;
    let take = this._state.takes[takeId];
    if (!take) {
      take = this.createTake({
        take_id: takeId,
        shot_id: approvedReq.shot_id,
        project_id: approvedReq.project_id,
        request_id: approvedReq.request_id,
        idempotency_key: idempotencyKey,
        manifest_hash: approvedReq.input_manifest_sha256,
        provider_profile_id: approvedReq.provider_profile_id,
        expected_ref_ids: approvedReq.expected_ref_ids || [],
        expected_ref_hashes: approvedReq.expected_ref_hashes || {},
        reservation_id: approvedReq.money_gate_reservation_id,
        approval_id: approvedReq.approval_id,
        initial_state: TAKE_STATES.RESERVED,
        actor,
        reason: 'Reserved via MoneyGate before submission'
      });
    } else if (take.state === TAKE_STATES.DRAFT_REQUESTED) {
      this.transitionTake(takeId, TAKE_STATES.RESERVED, {
        actor,
        reason: 'MoneyGate reservation attached',
        metadata: {
          reservation_id: approvedReq.money_gate_reservation_id,
          approval_id: approvedReq.approval_id
        }
      });
    }

    const toSubmitting = this.transitionTake(takeId, TAKE_STATES.SUBMITTING, {
      actor,
      reason: 'Persisting SUBMITTING write-ahead before provider adapter call'
    });
    if (!toSubmitting.ok) {
      return { ok: false, blocked: true, code: toSubmitting.code, details: toSubmitting };
    }

    let submitRes;
    try {
      submitRes = await adapter.submit(approvedReq, idempotencyKey);
    } catch (err) {
      submitRes = {
        ok: false,
        status: 'SUBMIT_UNKNOWN',
        provider_job_id: null,
        error: typeof adapter.normalizeError === 'function' ? adapter.normalizeError(err) : { message: String(err) }
      };
    }

    // Timeout / unknown submission -> SUBMIT_UNKNOWN + lock MoneyGate reservation (T07!)
    if (submitRes?.status === 'SUBMIT_UNKNOWN' || (!submitRes?.ok && submitRes?.error?.action === 'RECONCILE_REQUIRED')) {
      this.transitionTake(takeId, TAKE_STATES.SUBMIT_UNKNOWN, {
        actor,
        reason: submitRes?.error?.message || 'Provider submission timed out / unknown state; reconcile required'
      });
      if (moneyGate && typeof moneyGate.holdUnknownReservation === 'function') {
        moneyGate.holdUnknownReservation(approvedReq.money_gate_reservation_id, 'SUBMIT_UNKNOWN');
      }
      return {
        ok: false,
        status: TAKE_STATES.SUBMIT_UNKNOWN,
        code: 'SUBMIT_UNKNOWN_RECONCILE_REQUIRED',
        idempotency_key: idempotencyKey,
        take_id: takeId,
        reservation_held: true,
        error: submitRes?.error || null
      };
    }

    if (!submitRes?.ok || !submitRes?.provider_job_id) {
      this.transitionTake(takeId, TAKE_STATES.FAILED, {
        actor,
        reason: submitRes?.error?.message || submitRes?.reason || 'Adapter rejected submission'
      });
      // Release MoneyGate reservation on definitive pre-execution adapter rejection (MED-03: no leaked reservation/concurrency!)
      let reservationReleased = false;
      if (moneyGate && approvedReq.money_gate_reservation_id && typeof moneyGate.releaseReservation === 'function') {
        moneyGate.releaseReservation(approvedReq.money_gate_reservation_id, submitRes?.code || 'ADAPTER_REJECTED');
        reservationReleased = true;
      } else if (moneyGate && approvedReq.money_gate_reservation_id && typeof moneyGate.settleReservation === 'function') {
        moneyGate.settleReservation(approvedReq.money_gate_reservation_id, 0, { reason: 'ADAPTER_REJECTED' });
        reservationReleased = true;
      }
      return {
        ok: false,
        status: TAKE_STATES.FAILED,
        code: submitRes?.code || submitRes?.error?.code || 'SUBMIT_FAILED',
        idempotency_key: idempotencyKey,
        take_id: takeId,
        reservation_released: reservationReleased,
        error: submitRes?.error || submitRes
      };
    }

    this.transitionTake(takeId, TAKE_STATES.SUBMITTED, {
      actor,
      reason: 'Provider accepted submission',
      metadata: {
        provider_job_id: submitRes.provider_job_id,
        applied_ref_ids: submitRes.applied_ref_ids || [],
        applied_ref_hashes: submitRes.applied_ref_hashes || {}
      }
    });

    return {
      ok: true,
      status: TAKE_STATES.SUBMITTED,
      take_id: takeId,
      provider_job_id: submitRes.provider_job_id,
      idempotency_key: idempotencyKey,
      applied_ref_ids: submitRes.applied_ref_ids || [],
      applied_ref_hashes: submitRes.applied_ref_hashes || {}
    };
  }

  /**
   * Reconcile a SUBMIT_UNKNOWN (or active) job with the provider before permitting any retry (T07, T08).
   */
  async reconcileJob(idempotencyKey, adapter, moneyGate = null, opts = {}) {
    const job = this._state.jobsByIdempotency[idempotencyKey];
    if (!job) {
      return { ok: false, code: 'JOB_NOT_FOUND', idempotency_key: idempotencyKey };
    }
    const actor = opts.actor || 'reconciler';
    const take = this._state.takes[job.take_id];
    const recon = await adapter.reconcile(idempotencyKey, {
      provider_job_id: job.provider_job_id,
      request_id: job.request_id,
      shot_id: job.shot_id,
      take_id: job.take_id
    });

    if (!recon || recon.found !== true) {
      return {
        ok: false,
        reconciled: false,
        found: false,
        status: take?.state || TAKE_STATES.SUBMIT_UNKNOWN,
        code: 'PROVIDER_STATE_STILL_UNKNOWN',
        idempotency_key: idempotencyKey,
        reservation_remains_held: true
      };
    }

    const rawStatus = String(recon.status || 'SUBMITTED').toUpperCase();
    const targetState = TAKE_STATES[rawStatus] || TAKE_STATES.SUBMITTED;

    if (take && take.state !== targetState) {
      const tr = this.transitionTake(take.take_id, targetState, {
        actor,
        reason: `Reconciled existing provider job ${recon.provider_job_id} (${targetState})`,
        artifact_hash: recon.output_sha256 || null,
        viaReconcile: true,
        metadata: {
          provider_job_id: recon.provider_job_id,
          applied_ref_ids: recon.applied_ref_ids || [],
          applied_ref_hashes: recon.applied_ref_hashes || {}
        }
      });
      if (!tr.ok) {
        return { ok: false, code: tr.code, details: tr };
      }
    }

    let settlement = null;
    if (
      moneyGate &&
      job.reservation_id &&
      recon.charge_confirmed === true &&
      Number.isFinite(Number(recon.actual_spend)) &&
      opts.settleIfConfirmed !== false
    ) {
      settlement = moneyGate.settleReservation(job.reservation_id, recon.actual_spend);
    }

    return {
      ok: true,
      reconciled: true,
      found: true,
      duplicate_prevented: true,
      idempotency_key: idempotencyKey,
      take_id: job.take_id,
      provider_job_id: recon.provider_job_id,
      state: targetState,
      settlement
    };
  }

  /**
   * Select the official take for a shot.
   * ONLY allows takes whose current state is APPROVED and whose output_sha256 matches (T13, T25).
   */
  selectTake(shotId, takeId, expectedSha256 = null, actor = 'system') {
    const take = this._state.takes[takeId];
    if (!take) {
      return { ok: false, verdict: 'BLOCKED', code: 'TAKE_NOT_FOUND', shot_id: shotId, take_id: takeId };
    }
    if (take.shot_id !== shotId) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'TAKE_SHOT_MISMATCH',
        expected_shot_id: shotId,
        actual_shot_id: take.shot_id,
        take_id: takeId
      };
    }
    if (take.state !== TAKE_STATES.APPROVED) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'TAKE_NOT_APPROVED',
        reason: `Cannot select take "${takeId}" in state "${take.state}"; only APPROVED takes may be selected (T13)`,
        take_id: takeId,
        current_state: take.state
      };
    }
    if (!take.output_sha256 || !SHA256_RE.test(String(take.output_sha256))) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'TAKE_HASH_MISSING_OR_INVALID',
        reason: `Take "${takeId}" lacks a verified 64-hex output_sha256 (T25)`,
        take_id: takeId
      };
    }
    if (expectedSha256 && String(expectedSha256).toLowerCase() !== String(take.output_sha256).toLowerCase()) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'TAKE_HASH_MISMATCH',
        reason: `Take "${takeId}" output_sha256 does not match expected artifact hash (T25)`,
        expected_sha256: expectedSha256,
        actual_sha256: take.output_sha256
      };
    }

    const payload = {
      shot_id: shotId,
      take_id: takeId,
      output_sha256: take.output_sha256,
      selected_at: new Date().toISOString(),
      actor
    };
    const entry = this.wal.append('SELECT_TAKE', payload);
    applyWalEntry(this._state, entry);
    return { ok: true, verdict: 'SELECTED', selected: { ...payload } };
  }

  getTake(takeId) {
    const t = this._state.takes[takeId];
    return t ? JSON.parse(JSON.stringify(t)) : null;
  }

  getJobByIdempotencyKey(key) {
    const j = this._state.jobsByIdempotency[key];
    return j ? { ...j } : null;
  }

  getSelectedTake(shotId) {
    const s = this._state.selectedTakes[shotId];
    return s ? { ...s } : null;
  }

  listTakes(filter = {}) {
    return Object.values(this._state.takes)
      .filter(t => {
        if (filter.project_id && t.project_id !== filter.project_id) return false;
        if (filter.shot_id && t.shot_id !== filter.shot_id) return false;
        if (filter.state && t.state !== filter.state) return false;
        return true;
      })
      .map(t => JSON.parse(JSON.stringify(t)));
  }
}

export default JobTakeRegistry;
