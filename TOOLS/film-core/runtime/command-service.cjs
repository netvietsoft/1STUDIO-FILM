'use strict';

/**
 * 1STUDIO Film Core V3.1 — Durable Command Service & Per-Profile Heartbeats (`command-service.cjs`)
 * Implements U08 (RT-10, RT-11, RT-12):
 *   - Durable `commands` with idempotency_key + canonical payload_hash conflict detection (RT-12).
 *   - ACK marks `RECEIVED` (distinct from terminal `SUCCEEDED|FAILED|UNKNOWN|TIMED_OUT`).
 *   - `command_results` keyed strictly by `command_id` — Profile B heartbeat NEVER overwrites Profile A result (RT-10).
 *   - `recordHeartbeat` updates `profiles` strictly per `profile_id` and `listProfiles` surfaces ALL profiles with `is_stale` (RT-10).
 */

const crypto = require('node:crypto');
const { ERROR_CODES, canonicalJson, sha256Hex, toIso, toMs } = require('./db.cjs');

const TERMINAL_COMMAND_STATUSES = Object.freeze(new Set(['SUCCEEDED', 'FAILED', 'UNKNOWN', 'TIMED_OUT']));
const CANONICAL_RUNTIME_ERROR_CODES = Object.freeze(new Set([
  'ACCOUNT_HELD',
  'ACCOUNT_CONTEXT_MISMATCH',
  'PROJECT_CONTEXT_MISMATCH',
  'PROFILE_OFFLINE',
  'STALE_LEASE',
  'SUBMISSION_UNKNOWN',
  'IDEMPOTENCY_CONFLICT',
  'ASSET_NOT_READY',
  'ASSET_REVISION_MISMATCH',
  'UPLOAD_TIMEOUT',
  'UNSUPPORTED_BATCH_UPLOAD',
  'RATE_LIMITED',
  'STORAGE_UNAVAILABLE',
  'CONTRACT_VERSION_MISMATCH',
]));

function resolveTimeoutErrorCode(action) {
  const act = String(action || '').trim().toLowerCase();
  if (act === 'preupload_assets') return ERROR_CODES.UPLOAD_TIMEOUT;
  if (act === 'submit_job') return ERROR_CODES.SUBMISSION_UNKNOWN;
  return null;
}

function buildContractCommandResult(commandObj) {
  if (!commandObj) return null;
  const rawErr = commandObj.error_code ? String(commandObj.error_code) : null;
  const canonicalErr = rawErr && CANONICAL_RUNTIME_ERROR_CODES.has(rawErr) ? rawErr : null;
  const normalizedResult =
    commandObj.result && typeof commandObj.result === 'object' && !Array.isArray(commandObj.result)
      ? commandObj.result
      : commandObj.result != null
        ? { value: commandObj.result }
        : null;
  return {
    command_id: commandObj.command_id,
    profile_id: commandObj.profile_id || null,
    status: commandObj.status === 'PENDING' ? 'RECEIVED' : commandObj.status,
    result: normalizedResult,
    error_code: canonicalErr,
    error_message: commandObj.error_message || (rawErr && !canonicalErr ? rawErr : null),
    evidence_ref: commandObj.evidence_ref || null,
    recorded_at: commandObj.recorded_at,
  };
}

function safeJsonParse(str, fallback = null) {
  if (str == null || str === '') return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

class CommandService {
  constructor(db) {
    if (!db) throw new Error('CommandService requires FilmCoreDb instance');
    this.db = db;
  }

  enqueueCommand({
    action,
    target_profile_id = null,
    target_account_id = null,
    target_project_id = null,
    payload = {},
    idempotency_key = null,
    deadline_sec = 90,
    broadcast_sec = null,
    actor = 'system',
    now = null,
  }) {
    const cleanAction = String(action || '').trim();
    if (!cleanAction) {
      return { ok: false, status: 400, code: 'INVALID_COMMAND_ACTION', message: 'action is required' };
    }

    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const deadlineIso = toIso(nowMs + Math.max(5, Number(deadline_sec) || 90) * 1000);
    const broadcastUntilIso =
      broadcast_sec != null && Number(broadcast_sec) > 0
        ? toIso(nowMs + Number(broadcast_sec) * 1000)
        : null;

    const canonicalPayload = {
      action: cleanAction,
      target_profile_id: target_profile_id ? String(target_profile_id) : null,
      target_account_id: target_account_id ? String(target_account_id) : null,
      target_project_id: target_project_id ? String(target_project_id) : null,
      payload: payload || {},
    };
    const payloadHash = sha256Hex(canonicalJson(canonicalPayload));
    const idemKey = idempotency_key ? String(idempotency_key).trim() : null;

    if (idemKey) {
      const existing = this.db.queryOne('SELECT * FROM commands WHERE idempotency_key = ?', [idemKey]);
      if (existing) {
        if (existing.payload_hash === payloadHash) {
          return {
            ok: true,
            idempotent: true,
            created: false,
            command: this.getCommand(existing.command_id, { now: nowMs }),
          };
        }
        return {
          ok: false,
          status: 409,
          code: ERROR_CODES.IDEMPOTENCY_CONFLICT,
          retryable: false,
          command_id: existing.command_id,
          message: `Command idempotency_key "${idemKey}" already exists with a different payload`,
        };
      }
    }

    const commandId = `cmd_${crypto.randomUUID()}`;
    const ev = this.db.buildLogEventOp({
      event_type: 'COMMAND_ENQUEUED',
      entity_type: 'command',
      entity_id: commandId,
      to_state: 'PENDING',
      actor,
      reason: cleanAction,
      payload: {
        action: cleanAction,
        target_profile_id: canonicalPayload.target_profile_id,
        target_account_id: canonicalPayload.target_account_id,
        target_project_id: canonicalPayload.target_project_id,
        idempotency_key: idemKey,
        deadline_at: deadlineIso,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO commands (
            command_id, idempotency_key, payload_hash, action,
            target_profile_id, target_account_id, target_project_id,
            payload_json, status, deadline_at, broadcast_until, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?)
        `,
        params: [
          commandId,
          idemKey,
          payloadHash,
          cleanAction,
          canonicalPayload.target_profile_id,
          canonicalPayload.target_account_id,
          canonicalPayload.target_project_id,
          JSON.stringify(payload || {}),
          deadlineIso,
          broadcastUntilIso,
          nowIso,
          nowIso,
        ],
      },
      ev.op,
    ]);

    if (!txRes.ok) {
      // Handle concurrent duplicate idempotency_key race atomically
      if (idemKey && txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.db.queryOne('SELECT * FROM commands WHERE idempotency_key = ?', [idemKey]);
        if (raced && raced.payload_hash === payloadHash) {
          return {
            ok: true,
            idempotent: true,
            created: false,
            command: this.getCommand(raced.command_id, { now: nowMs }),
          };
        }
        return {
          ok: false,
          status: 409,
          code: ERROR_CODES.IDEMPOTENCY_CONFLICT,
          retryable: false,
          command_id: raced ? raced.command_id : null,
          message: `Concurrent command idempotency_key "${idemKey}" payload mismatch`,
        };
      }
      return txRes;
    }

    return {
      ok: true,
      idempotent: false,
      created: true,
      command: this.getCommand(commandId, { now: nowMs }),
      event_id: ev.event_id,
    };
  }

  ackCommand(command_id, profile_id, { now = null } = {}) {
    if (!command_id) {
      return { ok: false, status: 400, code: 'INVALID_COMMAND_ID', message: 'command_id is required' };
    }
    const nowIso = toIso(now);
    const cmd = this.db.queryOne('SELECT * FROM commands WHERE command_id = ?', [String(command_id)]);
    if (!cmd) {
      return { ok: false, status: 404, code: 'COMMAND_NOT_FOUND', message: `Command not found: ${command_id}` };
    }

    // ACK only marks RECEIVED (never overwrites a terminal execution result!)
    if (cmd.status === 'PENDING') {
      const ev = this.db.buildLogEventOp({
        event_type: 'COMMAND_ACKED',
        entity_type: 'command',
        entity_id: cmd.command_id,
        from_state: 'PENDING',
        to_state: 'RECEIVED',
        actor: profile_id || 'extension',
        reason: 'worker_received_command',
        now: nowIso,
      });
      this.db.tx([
        {
          mode: 'run',
          sql: `
            UPDATE commands
            SET status = 'RECEIVED', acked_at = ?, acked_by_profile_id = ?, updated_at = ?
            WHERE command_id = ? AND status = 'PENDING'
          `,
          params: [nowIso, profile_id ? String(profile_id) : null, nowIso, cmd.command_id],
        },
        ev.op,
      ]);
    }

    return {
      ok: true,
      command: this.getCommand(cmd.command_id, { now: nowIso }),
    };
  }

  recordCommandResult({
    command_id,
    profile_id = null,
    status,
    result = null,
    error_code = null,
    error_message = null,
    evidence_ref = null,
    now = null,
  }) {
    if (!command_id) {
      return { ok: false, status: 400, code: 'INVALID_COMMAND_ID', message: 'command_id is required' };
    }
    const termStatus = String(status || '').toUpperCase();
    if (!TERMINAL_COMMAND_STATUSES.has(termStatus)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COMMAND_RESULT_STATUS',
        message: `Result status must be one of: ${[...TERMINAL_COMMAND_STATUSES].join(', ')}`,
      };
    }

    const cmd = this.db.queryOne('SELECT * FROM commands WHERE command_id = ?', [String(command_id)]);
    if (!cmd) {
      return { ok: false, status: 404, code: 'COMMAND_NOT_FOUND', message: `Command not found: ${command_id}` };
    }

    const nowIso = toIso(now);
    const ev = this.db.buildLogEventOp({
      event_type: 'COMMAND_RESULT_RECORDED',
      entity_type: 'command',
      entity_id: cmd.command_id,
      from_state: cmd.status,
      to_state: termStatus,
      actor: profile_id || 'extension',
      reason: error_code || termStatus.toLowerCase(),
      evidence_ref: evidence_ref ? String(evidence_ref) : null,
      payload: { profile_id: profile_id || null, error_code: error_code || null },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO command_results (
            command_id, profile_id, status, result_json, error_code, error_message, evidence_ref, recorded_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(command_id) DO UPDATE SET
            profile_id = COALESCE(excluded.profile_id, command_results.profile_id),
            status = excluded.status,
            result_json = excluded.result_json,
            error_code = excluded.error_code,
            error_message = excluded.error_message,
            evidence_ref = COALESCE(excluded.evidence_ref, command_results.evidence_ref),
            recorded_at = excluded.recorded_at
        `,
        params: [
          cmd.command_id,
          profile_id ? String(profile_id) : null,
          termStatus,
          result !== undefined ? JSON.stringify(result) : null,
          error_code ? String(error_code) : null,
          error_message ? String(error_message) : null,
          evidence_ref ? String(evidence_ref) : null,
          nowIso,
        ],
      },
      {
        mode: 'run',
        sql: `UPDATE commands SET status = ?, updated_at = ? WHERE command_id = ?`,
        params: [termStatus, nowIso, cmd.command_id],
      },
      ev.op,
    ]);

    if (!txRes.ok) return txRes;
    const commandObj = this.getCommand(cmd.command_id, { now: nowIso });
    return {
      ok: true,
      command: commandObj,
      command_result: buildContractCommandResult(commandObj),
      event_id: ev.event_id,
    };
  }

  getCommand(command_id, { now = null } = {}) {
    if (!command_id) return null;
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);

    const row = this.db.queryOne(
      `SELECT
         c.*,
         r.profile_id AS result_profile_id,
         r.status AS result_status,
         r.result_json,
         r.error_code,
         r.error_message,
         r.evidence_ref,
         r.recorded_at AS result_updated_at
       FROM commands c
       LEFT JOIN command_results r ON r.command_id = c.command_id
       WHERE c.command_id = ?`,
      [String(command_id)]
    );
    if (!row) return null;

    // Auto-expire open commands past deadline_at
    if (
      !row.result_status &&
      (row.status === 'PENDING' || row.status === 'RECEIVED') &&
      row.deadline_at &&
      nowMs > toMs(row.deadline_at)
    ) {
      const timeoutErrorCode = resolveTimeoutErrorCode(row.action);
      const timeoutProfileId = row.acked_by_profile_id || row.target_profile_id || null;
      const timeoutMessage = `Command exceeded deadline (${row.deadline_at})`;
      const ev = this.db.buildLogEventOp({
        event_type: 'COMMAND_TIMED_OUT',
        entity_type: 'command',
        entity_id: row.command_id,
        from_state: row.status,
        to_state: 'TIMED_OUT',
        actor: 'system',
        reason: 'command_deadline_exceeded',
        now: nowIso,
      });
      this.db.tx([
        {
          mode: 'run',
          sql: `UPDATE commands SET status = 'TIMED_OUT', updated_at = ? WHERE command_id = ? AND status IN ('PENDING', 'RECEIVED')`,
          params: [nowIso, row.command_id],
        },
        {
          mode: 'run',
          sql: `
            INSERT OR IGNORE INTO command_results (
              command_id, profile_id, status, result_json, error_code, error_message, recorded_at
            ) VALUES (?, ?, 'TIMED_OUT', NULL, ?, ?, ?)
          `,
          params: [
            row.command_id,
            timeoutProfileId,
            timeoutErrorCode,
            timeoutMessage,
            nowIso,
          ],
        },
        ev.op,
      ]);
      row.status = 'TIMED_OUT';
      row.result_status = 'TIMED_OUT';
      row.result_profile_id = timeoutProfileId;
      row.error_code = timeoutErrorCode;
      row.error_message = timeoutMessage;
      row.result_updated_at = nowIso;
    }

    const parsedResult = safeJsonParse(row.result_json, null);
    const resolvedProfileId = row.result_profile_id || row.acked_by_profile_id || null;
    const recordedAt = row.result_updated_at || row.acked_at || row.updated_at || row.created_at;

    return {
      command_id: row.command_id,
      id: row.command_id,
      idempotency_key: row.idempotency_key,
      payload_hash: row.payload_hash,
      action: row.action,
      target_profile_id: row.target_profile_id,
      target_account_id: row.target_account_id,
      target_project_id: row.target_project_id,
      payload: safeJsonParse(row.payload_json, {}),
      args: safeJsonParse(row.payload_json, {}),
      status: row.result_status || row.status,
      deadline_at: row.deadline_at,
      acked_at: row.acked_at,
      acked_by_profile_id: row.acked_by_profile_id,
      broadcast_until: row.broadcast_until,
      profile_id: resolvedProfileId,
      result_profile_id: row.result_profile_id,
      result: parsedResult,
      error_code: row.error_code || null,
      error_message: row.error_message || null,
      evidence_ref: row.evidence_ref || null,
      recorded_at: recordedAt,
      created_at: row.created_at,
      updated_at: row.result_updated_at || row.updated_at,
    };
  }

  getPendingCommandForProfile({ profile_id = null, project_ids = [], now = null } = {}) {
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const rows = this.db.queryAll(
      `SELECT command_id, target_profile_id, target_project_id, deadline_at, broadcast_until, status
       FROM commands
       WHERE status = 'PENDING' OR (broadcast_until IS NOT NULL AND broadcast_until > ?)
       ORDER BY created_at ASC`,
      [nowIso]
    );
    const projSet = new Set((Array.isArray(project_ids) ? project_ids : []).map(String));

    for (const r of rows) {
      if (r.deadline_at && nowMs > toMs(r.deadline_at)) {
        // Trigger auto-timeout
        this.getCommand(r.command_id, { now: nowMs });
        continue;
      }
      // Fail-closed: a profile-targeted command must NEVER be delivered to an unidentified poller or another profile (MAJ-04 #4)
      if (r.target_profile_id && String(r.target_profile_id) !== String(profile_id || '')) {
        continue;
      }
      if (r.target_project_id && projSet.size > 0 && !projSet.has(String(r.target_project_id))) {
        continue;
      }
      return this.getCommand(r.command_id, { now: nowMs });
    }
    return null;
  }

  listRecentCommands(limit = 50, { now = null } = {}) {
    const rows = this.db.queryAll(
      `SELECT command_id FROM commands ORDER BY created_at DESC LIMIT ?`,
      [Math.max(1, Number(limit) || 50)]
    );
    return rows.map((r) => this.getCommand(r.command_id, { now })).filter(Boolean);
  }

  recordHeartbeat({
    profile_id,
    account_id = null,
    label = '',
    worker_session_id = null,
    tab_id = null,
    project_id = null,
    provider_project_id = null,
    extension_version = null,
    flow_tabs = [],
    queue_summary = null,
    now = null,
  }) {
    if (!profile_id || typeof profile_id !== 'string' || !profile_id.trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROFILE_ID', message: 'profile_id is required' };
    }
    const profId = profile_id.trim();
    const acctId = account_id && String(account_id).trim() ? String(account_id).trim() : 'default';
    const nowIso = toIso(now);

    const ops = [this.db.buildEnsureAccountOp(acctId, nowIso)];
    ops.push({
      mode: 'run',
      sql: `
        INSERT INTO profiles (
          profile_id, account_id, label, worker_session_id,
          current_tab_id, current_project_id, current_provider_project_id, extension_version,
          flow_tabs_json, queue_summary_json, status, last_seen_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', ?, ?, ?)
        ON CONFLICT(profile_id) DO UPDATE SET
          account_id = COALESCE(excluded.account_id, profiles.account_id),
          label = CASE WHEN excluded.label != '' THEN excluded.label ELSE profiles.label END,
          worker_session_id = COALESCE(excluded.worker_session_id, profiles.worker_session_id),
          current_tab_id = COALESCE(excluded.current_tab_id, profiles.current_tab_id),
          current_project_id = COALESCE(excluded.current_project_id, profiles.current_project_id),
          current_provider_project_id = COALESCE(excluded.current_provider_project_id, profiles.current_provider_project_id),
          extension_version = COALESCE(excluded.extension_version, profiles.extension_version),
          flow_tabs_json = excluded.flow_tabs_json,
          queue_summary_json = excluded.queue_summary_json,
          status = 'online',
          last_seen_at = excluded.last_seen_at,
          updated_at = excluded.updated_at
      `,
      params: [
        profId,
        acctId,
        String(label || ''),
        worker_session_id && String(worker_session_id).trim() ? String(worker_session_id).trim() : `ws_${profId}`,
        tab_id != null ? Number(tab_id) : null,
        project_id ? String(project_id) : null,
        provider_project_id ? String(provider_project_id) : null,
        extension_version ? String(extension_version) : null,
        JSON.stringify(Array.isArray(flow_tabs) ? flow_tabs : []),
        JSON.stringify(queue_summary || {}),
        nowIso,
        nowIso,
        nowIso,
      ],
    });
    ops.push({
      mode: 'one',
      sql: 'SELECT * FROM profiles WHERE profile_id = ?',
      params: [profId],
    });

    const txRes = this.db.tx(ops);
    if (!txRes.ok) return txRes;
    const row = txRes.results[txRes.results.length - 1];
    return {
      ok: true,
      profile: {
        ...row,
        tab_id: row.current_tab_id,
        project_id: row.current_project_id,
        provider_project_id: row.current_provider_project_id,
        flow_tabs: safeJsonParse(row.flow_tabs_json, []),
        queue_summary: safeJsonParse(row.queue_summary_json, {}),
        is_stale: false,
        age_sec: 0,
      },
    };
  }

  listProfiles({ staleAfterSec = 90, now = null } = {}) {
    const nowMs = toMs(now);
    const thresholdSec = Math.max(1, Number(staleAfterSec) || 90);
    const rows = this.db.queryAll('SELECT * FROM profiles ORDER BY last_seen_at DESC, profile_id ASC');
    return rows.map((row) => {
      const lastMs = toMs(row.last_seen_at);
      const ageSec = Number.isFinite(lastMs) ? Math.max(0, Math.floor((nowMs - lastMs) / 1000)) : thresholdSec + 1;
      const isStale = ageSec > thresholdSec;
      return {
        profile_id: row.profile_id,
        account_id: row.account_id,
        label: row.label,
        worker_session_id: row.worker_session_id,
        tab_id: row.current_tab_id,
        current_tab_id: row.current_tab_id,
        project_id: row.current_project_id,
        current_project_id: row.current_project_id,
        provider_project_id: row.current_provider_project_id,
        current_provider_project_id: row.current_provider_project_id,
        extension_version: row.extension_version,
        flow_tabs: safeJsonParse(row.flow_tabs_json, []),
        queue_summary: safeJsonParse(row.queue_summary_json, {}),
        status: isStale ? 'stale' : row.status,
        is_stale: isStale,
        age_sec: ageSec,
        last_seen_at: row.last_seen_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    });
  }
}

module.exports = {
  CommandService,
  TERMINAL_COMMAND_STATUSES,
  CANONICAL_RUNTIME_ERROR_CODES,
  buildContractCommandResult,
};
