'use strict';

/**
 * 1STUDIO Film Core V3.1.1 — SQLite Cost Ledger & Concurrent Budget Hard-Cap (`cost-ledger-core.cjs`)
 * CommonJS core shared synchronously by ESM (`cost-ledger.mjs`) AND CJS (`job-service.cjs`, `flow-bridge.js`)
 * across Node 20 and Node 24 with ZERO external npm packages.
 *
 * Implements U15 (COST-01..04, OPS-03) + F09 Hardening:
 *   - Append-only `cost_events` ledger backed by SQLite WAL (`BEGIN IMMEDIATE`).
 *   - Atomic concurrent `reserveForJob` & composable `prepareReserveForJobOps`:
 *     checks `actual_verified + active_reservations + active_unknown_exposure + next_exposure <= hard_cap_amount`
 *     inside ONE SQLite `BEGIN IMMEDIATE` transaction so two concurrent workers racing for the last budget
 *     dollar CANNOT both succeed (OPS-03)!
 *   - F09: An `ACTUAL` event closes its parent money `RESERVATION` ONLY when `actual_amount IS NOT NULL`
 *     (verified monetary charge, including verified `0`), `reconciliation_status = 'ZERO_CHARGE_CONFIRMED'`,
 *     or `event_kind = 'RELEASE'`. A credits-only `ACTUAL` (`provider_credits_actual` present,
 *     `actual_amount = NULL`) NEVER drops the parent money exposure from either hard-cap enforcement
 *     or `getEpisodeCostReport`!
 *   - Unknown price/usage is stored as `estimate_amount: null` (NEVER `0`! COST-01) and applies conservative
 *     `unknown_exposure_estimate` against hard cap!
 *   - `recordActualOrAdjustment` preserves original estimate rows intact, supports late actuals/adjustments/refunds
 *     (COST-04), dedupes retries on `idempotency_key` (COST-02), and NEVER mixes currencies or credit units (COST-03)!
 *   - `releaseReservation` blocks releasing reservations for `SUBMITTING`/`UNKNOWN`/`REVIEW_REQUIRED` jobs (OPS-03).
 *   - `getEpisodeCostReport` separates maps by `currency` & `credit_unit`, reports `unknown_usage_events_count`,
 *     `cost_coverage_pct`, and `cost_per_approved_minute` (`null` / `NOT_AVAILABLE` when `approved_master_seconds <= 0`).
 */

const crypto = require('node:crypto');
const { ERROR_CODES, toIso } = require('../runtime/db.cjs');

function roundMoney(n) {
  return Math.round(Number(n) * 1000000) / 1000000;
}

class CostLedgerService {
  constructor(db) {
    if (!db) throw new Error('CostLedgerService requires FilmCoreDb instance');
    this.db = db;
  }

  setBudgetPolicy({
    policy_id = null,
    project_id,
    episode_id = null,
    currency = 'USD',
    hard_cap_amount,
    unknown_exposure_estimate = 1.0,
    allocation_method = 'direct_v1',
    policy_version = 'v3.1',
    actor = 'system',
    now = null,
  }) {
    if (!project_id || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    if (!currency || !String(currency).trim()) {
      return { ok: false, status: 400, code: 'INVALID_CURRENCY', message: 'currency is required' };
    }
    const cap = Number(hard_cap_amount);
    if (!Number.isFinite(cap) || cap < 0) {
      return { ok: false, status: 400, code: 'INVALID_HARD_CAP', message: 'hard_cap_amount must be a finite non-negative number' };
    }
    const unkExp = Number(unknown_exposure_estimate);
    if (!Number.isFinite(unkExp) || unkExp < 0) {
      return { ok: false, status: 400, code: 'INVALID_UNKNOWN_EXPOSURE', message: 'unknown_exposure_estimate must be >= 0' };
    }

    const projId = String(project_id).trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const curr = String(currency).trim().toUpperCase();
    const pid = policy_id ? String(policy_id).trim() : `bpol_${projId}_${epId || 'PROJECT'}_${curr}`;
    const nowIso = toIso(now);

    const ev = this.db.buildLogEventOp({
      event_type: 'BUDGET_POLICY_SET',
      entity_type: 'budget_policy',
      entity_id: pid,
      to_state: 'ACTIVE',
      actor,
      reason: 'set_budget_policy',
      payload: {
        project_id: projId,
        episode_id: epId,
        currency: curr,
        hard_cap_amount: cap,
        unknown_exposure_estimate: unkExp,
        policy_version,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO budget_policies (
            policy_id, project_id, episode_id, currency, hard_cap_amount,
            unknown_exposure_estimate, allocation_method, policy_version, active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
          ON CONFLICT(policy_id) DO UPDATE SET
            project_id = excluded.project_id,
            episode_id = excluded.episode_id,
            currency = excluded.currency,
            hard_cap_amount = excluded.hard_cap_amount,
            unknown_exposure_estimate = excluded.unknown_exposure_estimate,
            allocation_method = excluded.allocation_method,
            policy_version = excluded.policy_version,
            active = 1,
            updated_at = excluded.updated_at
        `,
        params: [
          pid,
          projId,
          epId,
          curr,
          cap,
          unkExp,
          String(allocation_method || 'direct_v1'),
          String(policy_version || 'v3.1'),
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM budget_policies WHERE policy_id = ?',
        params: [pid],
      },
    ]);

    if (!txRes.ok) return txRes;
    return { ok: true, policy: txRes.results[2], event_id: ev.event_id };
  }

  getBudgetPolicy({ project_id, episode_id = null, currency = 'USD' }) {
    const projId = String(project_id || '').trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const curr = String(currency || 'USD').trim().toUpperCase();

    if (epId) {
      const epPolicy = this.db.queryOne(
        `SELECT * FROM budget_policies
         WHERE project_id = ? AND episode_id = ? AND currency = ? AND active = 1
         ORDER BY updated_at DESC LIMIT 1`,
        [projId, epId, curr]
      );
      if (epPolicy) return epPolicy;
    }
    return this.db.queryOne(
      `SELECT * FROM budget_policies
       WHERE project_id = ? AND episode_id IS NULL AND currency = ? AND active = 1
       ORDER BY updated_at DESC LIMIT 1`,
      [projId, curr]
    );
  }

  getActivePolicies({ project_id, episode_id = null, currency = null } = {}) {
    const projId = String(project_id || '').trim();
    if (!projId) return [];
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    if (currency && String(currency).trim()) {
      const p = this.getBudgetPolicy({ project_id: projId, episode_id: epId, currency });
      return p ? [p] : [];
    }
    if (epId) {
      const epRows = this.db.queryAll(
        `SELECT * FROM budget_policies
         WHERE project_id = ? AND episode_id = ? AND active = 1
         ORDER BY updated_at DESC`,
        [projId, epId]
      );
      if (epRows.length > 0) return epRows;
    }
    return this.db.queryAll(
      `SELECT * FROM budget_policies
       WHERE project_id = ? AND episode_id IS NULL AND active = 1
       ORDER BY updated_at DESC`,
      [projId]
    );
  }

  getCostEvent(cost_event_id) {
    if (!cost_event_id) return null;
    return this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [String(cost_event_id)]);
  }

  /**
   * Build the atomic SQLite ops (hard-cap `assert_sql`, `INSERT INTO cost_events`, `COST_RESERVED` event)
   * for a job budget reservation so callers such as `JobService.requestSubmitGrant` can compose budget
   * admission directly inside the same `BEGIN IMMEDIATE` grant transaction (F09).
   */
  prepareReserveForJobOps({
    project_id,
    episode_id = null,
    shot_id = null,
    take_id = null,
    job_id = null,
    idempotency_key,
    estimate_amount = null,
    currency = 'USD',
    provider_credits_estimated = null,
    credit_unit = null,
    price_source = null,
    allocation_method = 'direct_v1',
    cost_category = 'provider_generation',
    actor = 'system',
    now = null,
  }) {
    if (!project_id || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    if (!idempotency_key || !String(idempotency_key).trim()) {
      return { ok: false, status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'idempotency_key is required' };
    }
    const projId = String(project_id).trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const curr = String(currency || 'USD').trim().toUpperCase();
    const idemKey = String(idempotency_key).trim();
    const nowIso = toIso(now);

    // 1. Idempotency check (COST-02)
    const existing = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
    if (existing) {
      return {
        ok: true,
        idempotent: true,
        created: false,
        cost_event: existing,
        cost_event_id: existing.cost_event_id,
        ops: [],
      };
    }

    const policy = this.getBudgetPolicy({ project_id: projId, episode_id: epId, currency: curr });
    const isUnknownPrice = estimate_amount === null || estimate_amount === undefined;
    const cleanEstimate = isUnknownPrice ? null : Number(estimate_amount);
    if (!isUnknownPrice && (!Number.isFinite(cleanEstimate) || cleanEstimate < 0)) {
      return { ok: false, status: 400, code: 'INVALID_ESTIMATE', message: 'estimate_amount must be null or a finite non-negative number' };
    }

    const unknownExposure = isUnknownPrice
      ? Number(policy ? policy.unknown_exposure_estimate : 1.0)
      : 0;
    const nextExposure = isUnknownPrice ? unknownExposure : cleanEstimate;
    const reconStatus = isUnknownPrice ? 'PENDING' : 'RESERVED';
    const costEventId = `ce_${crypto.randomUUID()}`;

    const ev = this.db.buildLogEventOp({
      event_type: 'COST_RESERVED',
      entity_type: 'cost_event',
      entity_id: costEventId,
      to_state: reconStatus,
      actor,
      reason: isUnknownPrice ? 'conservative_unknown_exposure_reserved' : 'budget_reserved',
      payload: {
        project_id: projId,
        episode_id: epId,
        shot_id,
        take_id,
        job_id,
        currency: curr,
        estimate_amount: cleanEstimate,
        unknown_exposure_amount: unknownExposure,
        provider_credits_estimated: provider_credits_estimated != null ? Number(provider_credits_estimated) : null,
        credit_unit,
      },
      now: nowIso,
    });

    const ops = [];

    // 2. Atomic hard-cap check inside ONE SQLite BEGIN IMMEDIATE transaction (OPS-03 & F09)!
    // Two concurrent workers racing for the last dollar are serialized by SQLite's write lock.
    // F09: A parent money RESERVATION closes ONLY on RELEASE, verified monetary ACTUAL
    // (actual_amount IS NOT NULL), or explicit ZERO_CHARGE_CONFIRMED — NEVER on a credits-only ACTUAL!
    if (policy) {
      const scopeByEpisode = policy.episode_id != null;
      const scopeWhere = scopeByEpisode
        ? 'project_id = ? AND episode_id = ? AND currency = ?'
        : 'project_id = ? AND currency = ?';
      const scopeParams = scopeByEpisode ? [projId, policy.episode_id, curr] : [projId, curr];

      ops.push({
        mode: 'assert_sql',
        sql: `
          SELECT
            CASE WHEN (actual_verified + active_reservations + active_unknown_exposure + ?) <= (? + 1e-9) THEN 1 ELSE 0 END AS ok,
            actual_verified,
            active_reservations,
            active_unknown_exposure,
            (actual_verified + active_reservations + active_unknown_exposure) AS current_committed,
            (actual_verified + active_reservations + active_unknown_exposure + ?) AS projected_total,
            ? AS hard_cap_amount
          FROM (
            SELECT
              COALESCE(SUM(CASE
                WHEN event_kind IN ('ACTUAL', 'ADJUSTMENT', 'REFUND') AND actual_amount IS NOT NULL
                THEN actual_amount ELSE 0 END), 0.0) AS actual_verified,
              COALESCE(SUM(CASE
                WHEN event_kind = 'RESERVATION'
                  AND estimate_amount IS NOT NULL
                  AND NOT EXISTS (
                    SELECT 1 FROM cost_events c2
                    WHERE c2.adjustment_of_event_id = cost_events.cost_event_id
                      AND (
                        c2.event_kind = 'RELEASE'
                        OR (
                          c2.event_kind = 'ACTUAL'
                          AND (
                            c2.actual_amount IS NOT NULL
                            OR c2.reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
                          )
                        )
                      )
                  )
                THEN estimate_amount ELSE 0 END), 0.0) AS active_reservations,
              COALESCE(SUM(CASE
                WHEN event_kind = 'RESERVATION'
                  AND estimate_amount IS NULL
                  AND NOT EXISTS (
                    SELECT 1 FROM cost_events c2
                    WHERE c2.adjustment_of_event_id = cost_events.cost_event_id
                      AND (
                        c2.event_kind = 'RELEASE'
                        OR (
                          c2.event_kind = 'ACTUAL'
                          AND (
                            c2.actual_amount IS NOT NULL
                            OR c2.reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
                          )
                        )
                      )
                  )
                THEN unknown_exposure_amount ELSE 0 END), 0.0) AS active_unknown_exposure
            FROM cost_events
            WHERE ${scopeWhere}
          )
        `,
        params: [nextExposure, Number(policy.hard_cap_amount), nextExposure, Number(policy.hard_cap_amount), ...scopeParams],
        fail_code: ERROR_CODES.BUDGET_EXCEEDED,
        fail_status: 402,
        fail_retryable: false,
        fail_message: `Budget hard cap exceeded for ${projId}${epId ? '/' + epId : ''} (${curr} cap=${policy.hard_cap_amount})`,
      });
    }

    ops.push({
      mode: 'run',
      sql: `
        INSERT INTO cost_events (
          cost_event_id, idempotency_key, project_id, episode_id, shot_id, take_id, job_id,
          category, source_type, event_kind, currency, credit_unit,
          estimate_amount, unknown_exposure_amount, actual_amount,
          provider_credits_estimated, provider_credits_actual,
          price_source, usage_source, reconciliation_status, allocation_method,
          effective_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'job_reservation', 'RESERVATION', ?, ?, ?, ?, NULL, ?, NULL, ?, NULL, ?, ?, ?, ?, ?)
      `,
      params: [
        costEventId,
        idemKey,
        projId,
        epId,
        shot_id ? String(shot_id) : null,
        take_id ? String(take_id) : null,
        job_id ? String(job_id) : null,
        String(cost_category || 'provider_generation'),
        curr,
        credit_unit ? String(credit_unit).trim() : null,
        cleanEstimate, // STRICTLY NULL when unknown (NEVER 0! COST-01)
        unknownExposure,
        provider_credits_estimated != null ? Number(provider_credits_estimated) : null,
        price_source ? String(price_source) : isUnknownPrice ? 'UNKNOWN_CONSERVATIVE_POLICY' : 'PROVIDER_ESTIMATE',
        reconStatus,
        String(allocation_method || 'direct_v1'),
        nowIso,
        nowIso,
        nowIso,
      ],
    });
    ops.push(ev.op);

    return {
      ok: true,
      idempotent: false,
      created: true,
      cost_event_id: costEventId,
      idempotency_key: idemKey,
      applied_policy_id: policy ? policy.policy_id : null,
      currency: curr,
      event_id: ev.event_id,
      ops,
    };
  }

  reserveForJob(spec) {
    const prep = this.prepareReserveForJobOps(spec);
    if (!prep.ok || prep.idempotent) return prep;

    const ops = [
      ...prep.ops,
      {
        mode: 'one',
        sql: 'SELECT * FROM cost_events WHERE cost_event_id = ?',
        params: [prep.cost_event_id],
      },
    ];

    const txRes = this.db.tx(ops);
    if (!txRes.ok) {
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [prep.idempotency_key]);
        if (raced) return { ok: true, idempotent: true, created: false, cost_event: raced };
      }
      return txRes;
    }

    return {
      ok: true,
      idempotent: false,
      created: true,
      cost_event: txRes.results[txRes.results.length - 1],
      applied_policy_id: prep.applied_policy_id,
      event_id: prep.event_id,
    };
  }

  releaseReservation({
    reservation_event_id,
    idempotency_key,
    job_status = 'CANCELLED',
    reason = 'cancelled_before_submit',
    actor = 'system',
    now = null,
  }) {
    if (!reservation_event_id || !idempotency_key) {
      return { ok: false, status: 400, code: 'INVALID_RELEASE_REQUEST', message: 'reservation_event_id and idempotency_key are required' };
    }
    const normStatus = String(job_status || '').toUpperCase();
    // OPS-03: NEVER release reservation for UNKNOWN, SUBMITTING, or REVIEW_REQUIRED jobs — must keep exposure until reconciled!
    if (normStatus === 'UNKNOWN' || normStatus === 'SUBMITTING' || normStatus === 'REVIEW_REQUIRED') {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE,
        retryable: false,
        message: `Cannot release budget reservation while job status is ${normStatus}; reconciliation required`,
      };
    }

    const idemKey = String(idempotency_key).trim();
    const existing = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
    if (existing) return { ok: true, idempotent: true, cost_event: existing };

    const parent = this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [String(reservation_event_id)]);
    if (!parent || parent.event_kind !== 'RESERVATION') {
      return { ok: false, status: 404, code: 'RESERVATION_NOT_FOUND', message: `Reservation not found: ${reservation_event_id}` };
    }

    const releaseId = `ce_${crypto.randomUUID()}`;
    const nowIso = toIso(now);
    const ev = this.db.buildLogEventOp({
      event_type: 'COST_RESERVATION_RELEASED',
      entity_type: 'cost_event',
      entity_id: releaseId,
      from_state: parent.reconciliation_status,
      to_state: 'RELEASED',
      actor,
      reason,
      payload: { reservation_event_id: parent.cost_event_id, job_status: normStatus },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO cost_events (
            cost_event_id, idempotency_key, project_id, episode_id, shot_id, take_id, job_id,
            category, source_type, event_kind, adjustment_of_event_id, currency, credit_unit,
            estimate_amount, unknown_exposure_amount, actual_amount,
            price_source, usage_source, reconciliation_status, allocation_method,
            effective_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'reservation_release', 'RELEASE', ?, ?, ?, NULL, 0, NULL, ?, ?, 'RELEASED', ?, ?, ?, ?)
        `,
        params: [
          releaseId,
          idemKey,
          parent.project_id,
          parent.episode_id,
          parent.shot_id,
          parent.take_id,
          parent.job_id,
          parent.category || 'provider_generation',
          parent.cost_event_id,
          parent.currency,
          parent.credit_unit,
          parent.price_source,
          `release:${normStatus}`,
          parent.allocation_method,
          nowIso,
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM cost_events WHERE cost_event_id = ?',
        params: [releaseId],
      },
    ]);

    if (!txRes.ok) return txRes;
    return { ok: true, released: true, cost_event: txRes.results[2], event_id: ev.event_id };
  }

  recordActualOrAdjustment({
    cost_event_id = null,
    idempotency_key,
    adjustment_of_event_id = null,
    project_id = null,
    episode_id = null,
    shot_id = null,
    take_id = null,
    job_id = null,
    provider_operation_id = null,
    event_kind = null,
    actual_amount = null,
    provider_credits_actual = null,
    currency = null,
    credit_unit = null,
    reconciliation_status = 'VERIFIED',
    usage_source = null,
    evidence_id = null,
    cost_category = null,
    allocation_method = null,
    actor = 'system',
    now = null,
  }) {
    if (!idempotency_key || !String(idempotency_key).trim()) {
      return { ok: false, status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'idempotency_key is required' };
    }
    const idemKey = String(idempotency_key).trim();

    // Dedupe retries (COST-02)
    const existing = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
    if (existing) {
      return { ok: true, idempotent: true, created: false, cost_event: existing };
    }

    let parent = null;
    if (adjustment_of_event_id) {
      parent = this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [String(adjustment_of_event_id)]);
      if (!parent) {
        return {
          ok: false,
          status: 404,
          code: 'PARENT_COST_EVENT_NOT_FOUND',
          message: `Parent cost_event not found: ${adjustment_of_event_id}`,
        };
      }
      // COST-03: NEVER mix currencies or credit units across parent & adjustment!
      if (currency && String(currency).trim().toUpperCase() !== parent.currency) {
        return {
          ok: false,
          status: 409,
          code: 'CURRENCY_MISMATCH',
          message: `Adjustment currency "${currency}" does not match parent currency "${parent.currency}"`,
        };
      }
      if (credit_unit && parent.credit_unit && String(credit_unit).trim() !== parent.credit_unit) {
        return {
          ok: false,
          status: 409,
          code: 'CREDIT_UNIT_MISMATCH',
          message: `Adjustment credit_unit "${credit_unit}" does not match parent credit_unit "${parent.credit_unit}"`,
        };
      }
    }

    const resolvedProject = project_id || (parent ? parent.project_id : null);
    const resolvedCurrency = (currency ? String(currency).trim().toUpperCase() : null) || (parent ? parent.currency : null);
    if (!resolvedProject || !resolvedCurrency) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COST_EVENT',
        message: 'project_id and currency are required (or inherited from adjustment_of_event_id)',
      };
    }

    const resolvedEpisode = episode_id !== null ? episode_id : parent ? parent.episode_id : null;
    const resolvedShot = shot_id || (parent ? parent.shot_id : null);
    const resolvedTake = take_id || (parent ? parent.take_id : null);
    const resolvedJob = job_id || (parent ? parent.job_id : null);
    const resolvedCreditUnit = credit_unit || (parent ? parent.credit_unit : null);
    const resolvedCategory = cost_category || (parent ? parent.category : 'provider_generation');
    const resolvedAlloc = allocation_method || (parent ? parent.allocation_method : 'direct_v1');

    const reqStatus = String(reconciliation_status || 'RECONCILED').toUpperCase();
    const isZeroChargeConfirmed = reqStatus === 'ZERO_CHARGE_CONFIRMED';

    let hasActualAmount = actual_amount !== null && actual_amount !== undefined;
    const hasActualCredits = provider_credits_actual !== null && provider_credits_actual !== undefined;
    let cleanActual = hasActualAmount ? Number(actual_amount) : null;
    const cleanCredits = hasActualCredits ? Number(provider_credits_actual) : null;

    if (hasActualAmount && !Number.isFinite(cleanActual)) {
      return { ok: false, status: 400, code: 'INVALID_ACTUAL_AMOUNT', message: 'actual_amount must be finite or null' };
    }
    if (hasActualCredits && !Number.isFinite(cleanCredits)) {
      return { ok: false, status: 400, code: 'INVALID_ACTUAL_CREDITS', message: 'provider_credits_actual must be finite or null' };
    }

    // Explicit ZERO_CHARGE_CONFIRMED confirms verified monetary actual_amount = 0 while respecting
    // 001_runtime.sql's reconciliation_status CHECK constraint.
    if (isZeroChargeConfirmed && !hasActualAmount) {
      cleanActual = 0;
      hasActualAmount = true;
    }

    let resolvedKind = event_kind ? String(event_kind).toUpperCase() : null;
    if (!resolvedKind) {
      if (reqStatus === 'REFUNDED' || (hasActualAmount && cleanActual < 0)) {
        resolvedKind = 'REFUND';
      } else if (parent && parent.event_kind !== 'RESERVATION') {
        resolvedKind = 'ADJUSTMENT';
      } else if (parent && parent.event_kind === 'RESERVATION') {
        // F09: Only a prior ACTUAL with verified money closes the initial actual slot;
        // a later monetary ACTUAL following a credits-only ACTUAL still records as ACTUAL!
        const priorMoneyActual = this.db.queryOne(
          `SELECT cost_event_id FROM cost_events
           WHERE adjustment_of_event_id = ?
             AND event_kind = 'ACTUAL'
             AND (actual_amount IS NOT NULL OR reconciliation_status = 'ZERO_CHARGE_CONFIRMED')
           LIMIT 1`,
          [parent.cost_event_id]
        );
        resolvedKind = priorMoneyActual ? 'ADJUSTMENT' : 'ACTUAL';
      } else {
        resolvedKind = 'ACTUAL';
      }
    }

    // Normalize reconciliation_status to 001_runtime.sql CHECK constraint:
    // ('PENDING', 'RESERVED', 'RECONCILED', 'ADJUSTED', 'RELEASED', 'UNKNOWN')
    // F09: Credits-only ACTUAL (actual_amount === null, provider_credits_actual != null) stays PENDING
    // (or UNKNOWN if explicitly requested) — NEVER RECONCILED until money is verified!
    let resolvedStatus;
    if (!hasActualAmount && !hasActualCredits) {
      resolvedStatus = 'UNKNOWN';
    } else if (!hasActualAmount && hasActualCredits) {
      resolvedStatus = reqStatus === 'UNKNOWN' ? 'UNKNOWN' : 'PENDING';
    } else if (resolvedKind === 'REFUND' || resolvedKind === 'ADJUSTMENT' || reqStatus === 'ADJUSTED' || reqStatus === 'REFUNDED') {
      resolvedStatus = 'ADJUSTED';
    } else if (isZeroChargeConfirmed) {
      resolvedStatus = 'RECONCILED';
    } else if (['PENDING', 'RESERVED', 'RECONCILED', 'ADJUSTED', 'RELEASED', 'UNKNOWN'].includes(reqStatus)) {
      resolvedStatus = reqStatus;
    } else {
      resolvedStatus = 'RECONCILED';
    }

    const resolvedUsageSource = usage_source
      ? String(usage_source)
      : isZeroChargeConfirmed
        ? 'zero_charge_confirmed'
        : !hasActualAmount && hasActualCredits
          ? 'provider_credits_only'
          : 'provider_billing';

    const id = cost_event_id ? String(cost_event_id) : `ce_${crypto.randomUUID()}`;
    const nowIso = toIso(now);

    const ev = this.db.buildLogEventOp({
      event_type: `COST_${resolvedKind}_RECORDED`,
      entity_type: 'cost_event',
      entity_id: id,
      from_state: parent ? parent.reconciliation_status : null,
      to_state: resolvedStatus,
      actor,
      reason: resolvedUsageSource || resolvedKind.toLowerCase(),
      evidence_ref: evidence_id || null,
      payload: {
        adjustment_of_event_id: parent ? parent.cost_event_id : null,
        currency: resolvedCurrency,
        actual_amount: cleanActual,
        provider_credits_actual: cleanCredits,
        credit_unit: resolvedCreditUnit,
        zero_charge_confirmed: isZeroChargeConfirmed,
        money_reconciled: hasActualAmount,
      },
      now: nowIso,
    });

    // Strictly append-only: NEVER mutates parent estimate row (COST-04)!
    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO cost_events (
            cost_event_id, idempotency_key, project_id, episode_id, shot_id, take_id, job_id,
            provider_operation_id, category, source_type, event_kind, adjustment_of_event_id,
            currency, credit_unit, estimate_amount, unknown_exposure_amount,
            actual_amount, provider_credits_estimated, provider_credits_actual,
            price_source, usage_source, reconciliation_status, allocation_method,
            evidence_id, effective_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        params: [
          id,
          idemKey,
          resolvedProject,
          resolvedEpisode,
          resolvedShot,
          resolvedTake,
          resolvedJob,
          provider_operation_id ? String(provider_operation_id) : null,
          resolvedCategory,
          resolvedUsageSource || resolvedKind.toLowerCase(),
          resolvedKind,
          parent ? parent.cost_event_id : null,
          resolvedCurrency,
          resolvedCreditUnit,
          cleanActual,
          cleanCredits,
          parent ? parent.price_source : null,
          resolvedUsageSource,
          resolvedStatus,
          resolvedAlloc,
          evidence_id ? String(evidence_id) : null,
          nowIso,
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM cost_events WHERE cost_event_id = ?',
        params: [id],
      },
    ]);

    if (!txRes.ok) {
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
        if (raced) return { ok: true, idempotent: true, created: false, cost_event: raced };
      }
      return txRes;
    }

    return {
      ok: true,
      idempotent: false,
      created: true,
      cost_event: txRes.results[2],
      event_id: ev.event_id,
    };
  }

  getEpisodeCostReport({
    project_id,
    episode_id = null,
    approved_master_seconds = 0,
  }) {
    const projId = String(project_id || '').trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const rows = epId
      ? this.db.queryAll(
          'SELECT * FROM cost_events WHERE project_id = ? AND episode_id = ? ORDER BY created_at ASC',
          [projId, epId]
        )
      : this.db.queryAll(
          'SELECT * FROM cost_events WHERE project_id = ? ORDER BY created_at ASC',
          [projId]
        );

    // F09: Track monetary closure separately from credits closure.
    // A credits-only ACTUAL (actual_amount == null and not ZERO_CHARGE_CONFIRMED) MUST NOT
    // close its parent money RESERVATION!
    const closedMoneyReservations = new Set();
    const closedCreditReservations = new Set();
    const releasedReservations = new Set();
    for (const r of rows) {
      if (!r.adjustment_of_event_id) continue;
      if (r.event_kind === 'RELEASE') {
        closedMoneyReservations.add(r.adjustment_of_event_id);
        closedCreditReservations.add(r.adjustment_of_event_id);
        releasedReservations.add(r.adjustment_of_event_id);
      } else if (r.event_kind === 'ACTUAL') {
        const hasVerifiedMoney =
          (r.actual_amount !== null && r.actual_amount !== undefined) ||
          r.reconciliation_status === 'ZERO_CHARGE_CONFIRMED';
        if (hasVerifiedMoney) {
          closedMoneyReservations.add(r.adjustment_of_event_id);
        }
        if (r.provider_credits_actual !== null && r.provider_credits_actual !== undefined) {
          closedCreditReservations.add(r.adjustment_of_event_id);
        }
      }
    }

    const actualVerifiedByCurrency = {};
    const pendingEstimatesByCurrency = {};
    const unknownExposureByCurrency = {};
    const providerCreditsEstimatedByUnit = {};
    const providerCreditsActualByUnit = {};
    const byCategoryAndCurrency = {};

    let unknownUsageEventsCount = 0;
    let verifiedAttemptCount = 0;
    let totalBillableAttemptCount = 0;
    const shotTakesSeen = new Map();

    const addMap = (map, key, val) => {
      if (!key) return;
      map[key] = roundMoney((map[key] || 0) + Number(val));
    };

    for (const r of rows) {
      const curr = r.currency;
      const unit = r.credit_unit;
      const cat = r.category || 'provider_generation';

      if (r.shot_id && r.take_id && r.event_kind === 'RESERVATION') {
        if (!shotTakesSeen.has(r.shot_id)) shotTakesSeen.set(r.shot_id, new Set());
        shotTakesSeen.get(r.shot_id).add(r.take_id);
      }

      if (r.event_kind === 'RESERVATION') {
        if (releasedReservations.has(r.cost_event_id)) {
          continue; // Confirmed pre-submit cancel released
        }
        totalBillableAttemptCount += 1;
        const isMoneyClosed = closedMoneyReservations.has(r.cost_event_id);
        if (!isMoneyClosed) {
          if (r.estimate_amount === null || r.estimate_amount === undefined) {
            unknownUsageEventsCount += 1;
            addMap(unknownExposureByCurrency, curr, Number(r.unknown_exposure_amount || 0));
          } else {
            addMap(pendingEstimatesByCurrency, curr, Number(r.estimate_amount));
          }
        }
        const isCreditClosed = closedCreditReservations.has(r.cost_event_id);
        if (!isCreditClosed && unit && r.provider_credits_estimated != null) {
          addMap(providerCreditsEstimatedByUnit, unit, Number(r.provider_credits_estimated));
        }
      } else if (r.event_kind === 'ACTUAL' || r.event_kind === 'ADJUSTMENT' || r.event_kind === 'REFUND') {
        if (r.event_kind === 'ACTUAL' && !r.adjustment_of_event_id) {
          totalBillableAttemptCount += 1;
        }
        if (r.actual_amount !== null && r.actual_amount !== undefined) {
          addMap(actualVerifiedByCurrency, curr, Number(r.actual_amount));
          if (!byCategoryAndCurrency[cat]) byCategoryAndCurrency[cat] = {};
          addMap(byCategoryAndCurrency[cat], curr, Number(r.actual_amount));
          if (r.event_kind === 'ACTUAL') verifiedAttemptCount += 1;
        } else if (r.reconciliation_status === 'ZERO_CHARGE_CONFIRMED') {
          addMap(actualVerifiedByCurrency, curr, 0);
          if (r.event_kind === 'ACTUAL') verifiedAttemptCount += 1;
        } else if (r.reconciliation_status === 'UNKNOWN' || r.reconciliation_status === 'UNKNOWN_USAGE') {
          unknownUsageEventsCount += 1;
        }
        if (unit && r.provider_credits_actual != null) {
          addMap(providerCreditsActualByUnit, unit, Number(r.provider_credits_actual));
        }
      }
    }

    const currencies = new Set([
      ...Object.keys(actualVerifiedByCurrency),
      ...Object.keys(pendingEstimatesByCurrency),
      ...Object.keys(unknownExposureByCurrency),
    ]);
    const totalProjectedByCurrency = {};
    for (const c of currencies) {
      totalProjectedByCurrency[c] = roundMoney(
        (actualVerifiedByCurrency[c] || 0) +
          (pendingEstimatesByCurrency[c] || 0) +
          (unknownExposureByCurrency[c] || 0)
      );
    }

    let retakeEventsCount = 0;
    for (const takes of shotTakesSeen.values()) {
      if (takes.size > 1) retakeEventsCount += takes.size - 1;
    }

    const approvedSec = Number(approved_master_seconds || 0);
    const approvedMin = approvedSec > 0 ? approvedSec / 60 : 0;

    let costPerApprovedMinute = null;
    let costPerApprovedMinuteStatus = 'NOT_AVAILABLE';
    if (approvedSec > 0) {
      costPerApprovedMinuteStatus = 'AVAILABLE';
      costPerApprovedMinute = { by_currency: {} };
      for (const c of currencies) {
        costPerApprovedMinute.by_currency[c] = {
          actual_verified_per_minute: roundMoney((actualVerifiedByCurrency[c] || 0) / approvedMin),
          projected_total_per_minute: roundMoney((totalProjectedByCurrency[c] || 0) / approvedMin),
        };
      }
    }

    const costCoveragePct =
      totalBillableAttemptCount > 0
        ? Math.round((verifiedAttemptCount / totalBillableAttemptCount) * 10000) / 100
        : null;

    return {
      ok: true,
      project_id: projId,
      episode_id: epId,
      currencies: [...currencies].sort(),
      credit_units: [
        ...new Set([
          ...Object.keys(providerCreditsEstimatedByUnit),
          ...Object.keys(providerCreditsActualByUnit),
        ]),
      ].sort(),
      actual_verified_by_currency: actualVerifiedByCurrency,
      pending_estimates_by_currency: pendingEstimatesByCurrency,
      unknown_exposure_by_currency: unknownExposureByCurrency,
      total_projected_by_currency: totalProjectedByCurrency,
      provider_credits_estimated_by_unit: providerCreditsEstimatedByUnit,
      provider_credits_actual_by_unit: providerCreditsActualByUnit,
      by_category_and_currency: byCategoryAndCurrency,
      total_events_count: rows.length,
      billable_attempts_count: totalBillableAttemptCount,
      verified_attempts_count: verifiedAttemptCount,
      unknown_usage_events_count: unknownUsageEventsCount,
      retake_events_count: retakeEventsCount,
      cost_coverage_pct: costCoveragePct,
      approved_master_seconds: approvedSec,
      approved_master_minutes: roundMoney(approvedMin),
      cost_per_approved_minute: costPerApprovedMinute,
      cost_per_approved_minute_status: costPerApprovedMinuteStatus,
    };
  }
}

module.exports = {
  CostLedgerService,
  roundMoney,
};
