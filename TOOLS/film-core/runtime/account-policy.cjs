'use strict';

/**
 * 1STUDIO Film Core V3.1 — Shared Account Policy, Holds & Admission Guard (`account-policy.cjs`)
 * Implements U06 (RT-02, RT-03, RT-13):
 *   - Shared account holds stored atomically in SQLite (`account_holds`), blocking ALL profiles
 *     sharing `account_id` across HTTP, MCP, popup, autostart, retry, watchdog, and post-restart workers.
 *   - Longest hold wins: a shorter hold NEVER shortens an active longer hold (RT-03).
 *   - Expired cooldown transitions to `RECOVERY_CHECK_REQUIRED` instead of blindly flushing backlog.
 *   - `clearHold` enforces actor role (`operator|admin|human_pin`), audit reason, evidence_ref,
 *     and rejects premature clears before cooldown expiry (`COOLDOWN_NOT_EXPIRED`, RT-03).
 *   - `checkAdmission` enforces account-level `max_concurrency` across ALL profiles sharing `account_id`
 *     and `min_spacing_sec` (RT-13).
 */

const crypto = require('node:crypto');
const { ERROR_CODES, toIso, toMs } = require('./db.cjs');

const ALLOWED_CLEAR_ROLES = Object.freeze(new Set(['operator', 'admin', 'human_pin']));
const ALLOWED_HOLD_SCOPES = Object.freeze(new Set(['account', 'provider', 'project']));

// F08 / V3.2 D05 (R346-03) — Canonical account concurrency states:
// `max_concurrency` bounds total active + unreconciled provider operations per `account_id`
// across all profiles sharing that account — INCLUDING `SUBMITTED`, `UNKNOWN`, AND `REVIEW_REQUIRED`!
// Moving `UNKNOWN -> REVIEW_REQUIRED` with empty/ambiguous evidence (`reconciled: false`) does NOT
// prove the external provider stopped running. A slot is released ONLY when monitoring, reconciliation,
// or audited operator resolution transitions a job to a confirmed terminal or non-active state
// (`OUTPUT_READY`, `CANCELLED`, `BLOCKED`, or `RETRYABLE`).
const ACTIVE_CONCURRENCY_STATES = Object.freeze([
  'LEASED',
  'SUBMITTING',
  'SUBMITTED',
  'GENERATING',
  'UNKNOWN',
  'REVIEW_REQUIRED',
]);
const ACTIVE_NON_LEASED_CONCURRENCY_STATES = Object.freeze([
  'SUBMITTING',
  'SUBMITTED',
  'GENERATING',
  'UNKNOWN',
  'REVIEW_REQUIRED',
]);

class AccountPolicyService {
  constructor(db) {
    if (!db) throw new Error('AccountPolicyService requires FilmCoreDb instance');
    this.db = db;
  }

  upsertAccount({
    account_id,
    label = '',
    provider = 'google-flow',
    max_concurrency = 1,
    min_spacing_sec = 45,
    status = 'active',
    metadata = {},
    actor = 'system',
    now = null,
  }) {
    if (!account_id || typeof account_id !== 'string' || !account_id.trim()) {
      return { ok: false, status: 400, code: 'INVALID_ACCOUNT_ID', message: 'account_id is required' };
    }
    const id = account_id.trim();
    const maxConc = Math.max(1, Math.floor(Number(max_concurrency) || 1));
    const minSpacing = Math.max(0, Math.floor(Number(min_spacing_sec ?? 45)));
    const normStatus = ['active', 'paused', 'held', 'disabled'].includes(String(status || 'active').toLowerCase())
      ? String(status || 'active').toLowerCase()
      : 'active';
    const nowIso = toIso(now);

    const ev = this.db.buildLogEventOp({
      event_type: 'ACCOUNT_UPSERTED',
      entity_type: 'account',
      entity_id: id,
      to_state: normStatus,
      actor,
      reason: 'upsert_account_policy',
      payload: { label, provider, max_concurrency: maxConc, min_spacing_sec: minSpacing },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO accounts (
            account_id, label, provider, max_concurrency, min_spacing_sec, status, metadata_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(account_id) DO UPDATE SET
            label = excluded.label,
            provider = excluded.provider,
            max_concurrency = excluded.max_concurrency,
            min_spacing_sec = excluded.min_spacing_sec,
            status = excluded.status,
            metadata_json = excluded.metadata_json,
            updated_at = excluded.updated_at
        `,
        params: [
          id,
          String(label || id),
          String(provider || 'google-flow'),
          maxConc,
          minSpacing,
          normStatus,
          JSON.stringify(metadata || {}),
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM accounts WHERE account_id = ?',
        params: [id],
      },
    ]);

    if (!txRes.ok) return txRes;
    return { ok: true, account: txRes.results[2] };
  }

  getAccount(account_id) {
    if (!account_id) return null;
    return this.db.queryOne('SELECT * FROM accounts WHERE account_id = ?', [String(account_id)]);
  }

  setHold({
    account_id,
    scope = 'account',
    reason = 'UNUSUAL_ACTIVITY',
    duration_sec = 3600,
    retry_after_sec = null,
    policy_version = 'v3.1',
    actor = 'system',
    now = null,
  }) {
    if (!account_id || typeof account_id !== 'string' || !account_id.trim()) {
      return { ok: false, status: 400, code: 'INVALID_ACCOUNT_ID', message: 'account_id is required' };
    }
    const id = account_id.trim();
    const normScope = ALLOWED_HOLD_SCOPES.has(String(scope || 'account')) ? String(scope || 'account') : 'account';
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const durSec = Math.max(
      60,
      Number.isFinite(Number(retry_after_sec)) && Number(retry_after_sec) > 0
        ? Math.ceil(Number(retry_after_sec))
        : 0,
      Number.isFinite(Number(duration_sec)) && Number(duration_sec) > 0
        ? Math.ceil(Number(duration_sec))
        : 3600
    );
    const requestedExpiresIso = toIso(nowMs + durSec * 1000);
    const reasonClean = String(reason || 'UNUSUAL_ACTIVITY').trim();

    // Read existing non-CLEARED hold first to compute metadata, then enforce longest-hold-wins
    // strictly inside SQLite BEGIN IMMEDIATE so concurrent writers cannot shorten an active hold!
    const existing = this.db.queryOne(
      `SELECT * FROM account_holds
       WHERE account_id = ? AND status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')
       ORDER BY expires_at DESC LIMIT 1`,
      [id]
    );

    const holdId = existing ? existing.hold_id : `hold_${crypto.randomUUID()}`;
    const existingExpiresMs = existing ? toMs(existing.expires_at) : 0;
    const requestedExpiresMs = toMs(requestedExpiresIso);
    const preservedLonger = !!(existing && existingExpiresMs > requestedExpiresMs);

    const ev = this.db.buildLogEventOp({
      event_type: preservedLonger ? 'ACCOUNT_HOLD_PRESERVED_LONGER' : 'ACCOUNT_HOLD_SET',
      entity_type: 'account_hold',
      entity_id: holdId,
      from_state: existing ? existing.status : null,
      to_state: 'ACTIVE',
      actor,
      reason: reasonClean,
      payload: {
        account_id: id,
        scope: normScope,
        requested_expires_at: requestedExpiresIso,
        duration_sec: durSec,
        retry_after_sec: retry_after_sec != null ? Number(retry_after_sec) : null,
        policy_version,
        preserved_longer_hold: preservedLonger,
      },
      now: nowIso,
    });

    const ops = [this.db.buildEnsureAccountOp(id, nowIso)];
    if (existing) {
      ops.push({
        mode: 'run',
        sql: `
          UPDATE account_holds
          SET
            scope = ?,
            status = 'ACTIVE',
            reason = CASE WHEN expires_at > ? THEN reason ELSE ? END,
            retry_after_sec = CASE WHEN expires_at > ? THEN retry_after_sec ELSE ? END,
            policy_version = ?,
            actor = CASE WHEN expires_at > ? THEN actor ELSE ? END,
            expires_at = CASE WHEN expires_at > ? THEN expires_at ELSE ? END,
            updated_at = ?
          WHERE hold_id = ?
        `,
        params: [
          normScope,
          requestedExpiresIso,
          reasonClean,
          requestedExpiresIso,
          retry_after_sec != null ? Math.ceil(Number(retry_after_sec)) : null,
          String(policy_version || 'v3.1'),
          requestedExpiresIso,
          String(actor || 'system'),
          requestedExpiresIso,
          requestedExpiresIso,
          nowIso,
          holdId,
        ],
      });
    } else {
      ops.push({
        mode: 'run',
        sql: `
          INSERT INTO account_holds (
            hold_id, account_id, scope, status, reason, retry_after_sec,
            policy_version, actor, created_at, expires_at, updated_at
          ) VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, ?)
        `,
        params: [
          holdId,
          id,
          normScope,
          reasonClean,
          retry_after_sec != null ? Math.ceil(Number(retry_after_sec)) : null,
          String(policy_version || 'v3.1'),
          String(actor || 'system'),
          nowIso,
          requestedExpiresIso,
          nowIso,
        ],
      });
    }
    ops.push(ev.op);
    ops.push({
      mode: 'one',
      sql: 'SELECT * FROM account_holds WHERE hold_id = ?',
      params: [holdId],
    });

    const txRes = this.db.tx(ops);
    if (!txRes.ok) return txRes;

    const savedHold = txRes.results[txRes.results.length - 1];
    const effectiveExpiresMs = toMs(savedHold.expires_at);
    return {
      ok: true,
      hold: {
        ...savedHold,
        active: true,
        cooldown_remaining_sec: Math.max(0, Math.ceil((effectiveExpiresMs - nowMs) / 1000)),
      },
      preserved_longer_hold: effectiveExpiresMs > requestedExpiresMs,
      extended: !!existing && effectiveExpiresMs >= requestedExpiresMs && effectiveExpiresMs > existingExpiresMs,
      event_id: ev.event_id,
    };
  }

  getActiveHold(account_id, now = null) {
    if (!account_id) return null;
    const id = String(account_id).trim();
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);

    const row = this.db.queryOne(
      `SELECT * FROM account_holds
       WHERE account_id = ? AND status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')
       ORDER BY expires_at DESC LIMIT 1`,
      [id]
    );
    if (!row) return null;

    const expiresMs = toMs(row.expires_at);
    if (nowMs < expiresMs) {
      return {
        ...row,
        status: 'ACTIVE',
        db_status: 'ACTIVE',
        active: true,
        recovery_check_required: false,
        cooldown_remaining_sec: Math.max(1, Math.ceil((expiresMs - nowMs) / 1000)),
      };
    }

    // Cooldown expired -> transition to PENDING_RECOVERY_CHECK in DB & surface RECOVERY_CHECK_REQUIRED (NEVER auto-flush backlog!)
    if (row.status === 'ACTIVE') {
      const ev = this.db.buildLogEventOp({
        event_type: 'ACCOUNT_HOLD_COOLDOWN_EXPIRED',
        entity_type: 'account_hold',
        entity_id: row.hold_id,
        from_state: 'ACTIVE',
        to_state: 'PENDING_RECOVERY_CHECK',
        actor: 'system',
        reason: 'cooldown_elapsed_recovery_check_required',
        payload: { account_id: id, expires_at: row.expires_at },
        now: nowIso,
      });
      this.db.tx([
        {
          mode: 'run',
          sql: `UPDATE account_holds SET status = 'PENDING_RECOVERY_CHECK', updated_at = ? WHERE hold_id = ? AND status = 'ACTIVE'`,
          params: [nowIso, row.hold_id],
        },
        ev.op,
      ]);
    }

    return {
      ...row,
      status: 'PENDING_RECOVERY_CHECK',
      db_status: 'PENDING_RECOVERY_CHECK',
      active: true,
      recovery_check_required: true,
      cooldown_remaining_sec: 0,
    };
  }

  listHolds({ account_id = null, includeCleared = false, now = null } = {}) {
    const nowMs = toMs(now);
    const params = [];
    const clauses = [];
    if (account_id) {
      clauses.push('account_id = ?');
      params.push(String(account_id).trim());
    }
    if (!includeCleared) {
      clauses.push("status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')");
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.queryAll(
      `SELECT * FROM account_holds ${where} ORDER BY expires_at DESC, created_at DESC`,
      params
    );
    return rows.map((row) => {
      if (row.status === 'CLEARED' || row.status === 'EXPIRED') {
        return { ...row, active: false, recovery_check_required: false, cooldown_remaining_sec: 0 };
      }
      const expiresMs = toMs(row.expires_at);
      const expired = nowMs >= expiresMs;
      return {
        ...row,
        status: expired ? 'PENDING_RECOVERY_CHECK' : 'ACTIVE',
        db_status: expired ? 'PENDING_RECOVERY_CHECK' : 'ACTIVE',
        active: true,
        recovery_check_required: expired,
        cooldown_remaining_sec: expired ? 0 : Math.max(1, Math.ceil((expiresMs - nowMs) / 1000)),
      };
    });
  }

  clearHold({
    account_id,
    actor,
    actor_role,
    reason,
    evidence_ref,
    now = null,
  }) {
    if (!account_id || typeof account_id !== 'string' || !account_id.trim()) {
      return { ok: false, status: 400, code: 'INVALID_ACCOUNT_ID', retryable: false, message: 'account_id is required' };
    }
    if (!actor || typeof actor !== 'string' || !actor.trim()) {
      return { ok: false, status: 400, code: 'CLEAR_HOLD_AUDIT_REQUIRED', retryable: false, message: 'actor is required to clear hold' };
    }
    if (!actor_role || !ALLOWED_CLEAR_ROLES.has(String(actor_role))) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN_ACTOR_ROLE',
        retryable: false,
        message: `actor_role "${actor_role || ''}" is not authorized; must be one of: operator, admin, human_pin`,
      };
    }
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return { ok: false, status: 400, code: 'CLEAR_HOLD_AUDIT_REQUIRED', retryable: false, message: 'reason is required to clear hold' };
    }
    if (!evidence_ref || typeof evidence_ref !== 'string' || !evidence_ref.trim()) {
      return { ok: false, status: 400, code: 'CLEAR_HOLD_AUDIT_REQUIRED', retryable: false, message: 'evidence_ref is required to clear hold' };
    }

    const id = account_id.trim();
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);

    const hold = this.getActiveHold(id, nowMs);
    if (!hold) {
      return {
        ok: false,
        status: 404,
        code: 'HOLD_NOT_FOUND',
        retryable: false,
        message: `No active hold found for account "${id}"`,
      };
    }

    const expiresMs = toMs(hold.expires_at);
    if (nowMs < expiresMs) {
      const remainingSec = Math.max(1, Math.ceil((expiresMs - nowMs) / 1000));
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.COOLDOWN_NOT_EXPIRED,
        retryable: true,
        account_id: id,
        hold_id: hold.hold_id,
        expires_at: hold.expires_at,
        cooldown_remaining_sec: remainingSec,
        message: `Cannot clear hold before cooldown expires (${remainingSec}s remaining until ${hold.expires_at})`,
      };
    }

    const ev = this.db.buildLogEventOp({
      event_type: 'ACCOUNT_HOLD_CLEARED',
      entity_type: 'account_hold',
      entity_id: hold.hold_id,
      from_state: hold.status,
      to_state: 'CLEARED',
      actor: actor.trim(),
      reason: reason.trim(),
      evidence_ref: evidence_ref.trim(),
      payload: {
        account_id: id,
        actor_role: String(actor_role),
        previous_expires_at: hold.expires_at,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          UPDATE account_holds
          SET
            status = 'CLEARED',
            cleared_at = ?,
            cleared_by = ?,
            cleared_role = ?,
            clear_reason = ?,
            clear_evidence_ref = ?,
            updated_at = ?
          WHERE account_id = ? AND status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')
        `,
        params: [
          nowIso,
          actor.trim(),
          String(actor_role),
          reason.trim(),
          evidence_ref.trim(),
          nowIso,
          id,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM account_holds WHERE hold_id = ?',
        params: [hold.hold_id],
      },
    ]);

    if (!txRes.ok) return txRes;
    return {
      ok: true,
      cleared: true,
      hold: txRes.results[2],
      event_id: ev.event_id,
    };
  }

  checkAdmission({
    account_id,
    profile_id = null,
    exclude_job_id = null,
    include_leased = true,
    now = null,
  }) {
    if (!account_id || typeof account_id !== 'string' || !account_id.trim()) {
      return {
        ok: false,
        allowed: false,
        status: 400,
        code: ERROR_CODES.ACCOUNT_CONTEXT_MISMATCH,
        retryable: false,
        message: 'account_id is required for admission check',
      };
    }
    const id = account_id.trim();
    const nowMs = toMs(now);

    // 1. Account hold blocks ALL profiles sharing account_id (RT-02)
    const hold = this.getActiveHold(id, nowMs);
    if (hold) {
      const needsRecovery = hold.status === 'PENDING_RECOVERY_CHECK' || !!hold.recovery_check_required;
      return {
        ok: false,
        allowed: false,
        status: 429,
        code: ERROR_CODES.ACCOUNT_HELD,
        reason_code: needsRecovery ? 'RECOVERY_CHECK_REQUIRED' : ERROR_CODES.ACCOUNT_HELD,
        recovery_check_required: needsRecovery,
        retryable: hold.status === 'ACTIVE',
        account_id: id,
        profile_id,
        hold,
        message: needsRecovery
          ? `Account "${id}" hold cooldown elapsed (${hold.status}) and requires operator recovery check & audited clearHold before resuming`
          : `Account "${id}" is held (${hold.reason}) until ${hold.expires_at}`,
      };
    }

    // 2. Account concurrency across ALL profiles sharing account_id (RT-13 / F08 / R346-03)
    // Counts active + unreconciled provider operations (LEASED, SUBMITTING, SUBMITTED, GENERATING, UNKNOWN, REVIEW_REQUIRED).
    const acct = this.getAccount(id) || { max_concurrency: 1, min_spacing_sec: 45, last_submit_at: null };
    const maxConcurrency = Math.max(1, Number(acct.max_concurrency) || 1);
    const minSpacingSec = Math.max(0, Number(acct.min_spacing_sec ?? 45));

    const activeStateList = include_leased
      ? ACTIVE_CONCURRENCY_STATES
      : ACTIVE_NON_LEASED_CONCURRENCY_STATES;
    const states = `(${activeStateList.map((s) => `'${s}'`).join(', ')})`;
    const params = [id];
    let excludeClause = '';
    if (exclude_job_id) {
      excludeClause = ' AND job_id != ?';
      params.push(String(exclude_job_id));
    }
    const activeRow = this.db.queryOne(
      `SELECT COUNT(*) AS cnt FROM generation_jobs WHERE account_id = ? AND status IN ${states}${excludeClause}`,
      params
    );
    const activeCount = activeRow ? Number(activeRow.cnt) : 0;

    if (activeCount >= maxConcurrency) {
      return {
        ok: false,
        allowed: false,
        status: 429,
        code: ERROR_CODES.RATE_LIMITED,
        retryable: true,
        account_id: id,
        profile_id,
        active_jobs: activeCount,
        max_concurrency: maxConcurrency,
        message: `Account "${id}" concurrency limit reached (${activeCount}/${maxConcurrency} across all profiles)`,
      };
    }

    // 3. Account min_spacing_sec across ALL profiles sharing account_id
    if (minSpacingSec > 0 && acct.last_submit_at) {
      const lastMs = toMs(acct.last_submit_at);
      if (Number.isFinite(lastMs)) {
        const elapsedSec = (nowMs - lastMs) / 1000;
        if (elapsedSec < minSpacingSec) {
          const waitSec = Math.ceil(minSpacingSec - elapsedSec);
          return {
            ok: false,
            allowed: false,
            status: 429,
            code: ERROR_CODES.RATE_LIMITED,
            retryable: true,
            account_id: id,
            profile_id,
            retry_after_sec: waitSec,
            min_spacing_sec: minSpacingSec,
            last_submit_at: acct.last_submit_at,
            message: `Account "${id}" min_spacing_sec=${minSpacingSec}s enforced; retry after ${waitSec}s`,
          };
        }
      }
    }

    return {
      ok: true,
      allowed: true,
      account_id: id,
      profile_id,
      active_jobs: activeCount,
      max_concurrency: maxConcurrency,
      min_spacing_sec: minSpacingSec,
    };
  }
}

module.exports = {
  AccountPolicyService,
  ALLOWED_CLEAR_ROLES,
  ACTIVE_CONCURRENCY_STATES,
  ACTIVE_NON_LEASED_CONCURRENCY_STATES,
};
