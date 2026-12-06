'use strict';

/**
 * 1STUDIO Film Core V3.1 — Job Store, Lease Fencing, Submit Grants & Idempotency (`job-service.cjs`)
 * Implements U04 (RT-04, RT-05, RT-06, RT-07, RT-12, OPS-02):
 *   - Enforces exact 13-state V3.1 state machine (rejects illegal jumps like QUEUED -> OUTPUT_READY).
 *   - Canonical `payload_hash` (prompt + model + mode + aspect_ratio + duration + preset + project/account
 *     + ordered asset hashes — NEVER just prompt).
 *   - Idempotent `createJob` (same key + same hash -> returns existing; same key + different hash -> 409 IDEMPOTENCY_CONFLICT).
 *   - Retake creates brand-new `generation_intent_id` + `take_id`, preserving history (RT-12).
 *   - Atomic `BEGIN IMMEDIATE` `claimLease` enforcing account hold & concurrency across profiles.
 *   - `requestSubmitGrant` & `beginSubmit` enforcing `lease_epoch` fencing (`STALE_LEASE`), short-lived grants (`GRANT_EXPIRED`),
 *     project context, asset readiness, and pre-click journaling (`LEASED -> SUBMITTING`).
 *   - `recordSubmitResult` & `expireStaleLeases`: timeout/disconnect/crash during `SUBMITTING` ALWAYS transitions to `UNKNOWN`
 *     (NEVER back to `READY` — RT-06!).
 */

const crypto = require('node:crypto');
const {
  ERROR_CODES,
  JOB_STATES,
  VALID_JOB_TRANSITIONS,
  canonicalJson,
  sha256Hex,
  toIso,
  toMs,
} = require('./db.cjs');

const VALID_JOB_STATE_SET = Object.freeze(new Set(JOB_STATES));

function safeJsonParse(str, fallback = null) {
  if (str == null || str === '') return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function normalizeRequiredAssets(requiredAssets) {
  if (!Array.isArray(requiredAssets)) return [];
  return requiredAssets.map((a) => {
    if (typeof a === 'string') {
      return { asset_id: a, asset_revision: null, sha256: null };
    }
    return {
      asset_id: a && a.asset_id ? String(a.asset_id) : '',
      asset_revision: a && a.asset_revision != null ? Number(a.asset_revision) : null,
      sha256: a && a.sha256 ? String(a.sha256).trim().toLowerCase() : null,
    };
  });
}

function computeCanonicalJobPayloadHash(spec) {
  const mode = spec.mode === 'image' ? 'image' : 'video';
  const orderedAssets = normalizeRequiredAssets(spec.required_assets || spec.assets || []);
  const orderedHashes = Array.isArray(spec.ordered_asset_hashes)
    ? spec.ordered_asset_hashes.map((h) => String(h).trim().toLowerCase())
    : orderedAssets.map((a) => ({
        asset_id: a.asset_id,
        asset_revision: a.asset_revision,
        sha256: a.sha256,
      }));

  const canonical = {
    prompt: String(spec.prompt || '').trim(),
    model: String(spec.model || (mode === 'image' ? 'nano-banana-2.1' : 'veo-3')).trim(),
    mode,
    aspect_ratio: String(spec.aspect_ratio || '16:9').trim(),
    duration: spec.duration != null ? Number(spec.duration) : spec.duration_sec != null ? Number(spec.duration_sec) : null,
    preset: spec.preset != null ? String(spec.preset).trim() : null,
    project_id: String(spec.project_id || '').trim(),
    provider_project_id: spec.provider_project_id != null ? String(spec.provider_project_id).trim() : null,
    account_id: String(spec.account_id || '').trim(),
    episode_id: spec.episode_id != null ? String(spec.episode_id).trim() : null,
    shot_id: String(spec.shot_id || '').trim(),
    ordered_asset_hashes: orderedHashes,
  };
  return sha256Hex(canonicalJson(canonical));
}

function hydrateJob(row) {
  if (!row) return null;
  return {
    ...row,
    revision: Number(row.revision || 1),
    lease_epoch: Number(row.lease_epoch || 0),
    attempt_count: Number(row.attempt_count || 0),
    max_attempts: Number(row.max_attempts || 3),
    payload: safeJsonParse(row.payload_json, {}),
    required_assets: safeJsonParse(row.required_assets_json, []),
    attachment_manifest: safeJsonParse(row.attachment_manifest_json, null),
  };
}

class JobService {
  constructor(db, accountPolicy, assetService = null) {
    if (!db) throw new Error('JobService requires FilmCoreDb instance');
    if (!accountPolicy) throw new Error('JobService requires AccountPolicyService instance');
    this.db = db;
    this.accountPolicy = accountPolicy;
    this.assetService = assetService;
  }

  getJob(job_id) {
    if (!job_id) return null;
    const row = this.db.queryOne('SELECT * FROM generation_jobs WHERE job_id = ?', [String(job_id)]);
    return hydrateJob(row);
  }

  getJobByIdempotencyKey(idempotency_key) {
    if (!idempotency_key) return null;
    const row = this.db.queryOne('SELECT * FROM generation_jobs WHERE idempotency_key = ?', [String(idempotency_key)]);
    return hydrateJob(row);
  }

  listJobs({ project_id = null, account_id = null, status = null, limit = 100 } = {}) {
    const clauses = [];
    const params = [];
    if (project_id) {
      clauses.push('project_id = ?');
      params.push(String(project_id));
    }
    if (account_id) {
      clauses.push('account_id = ?');
      params.push(String(account_id));
    }
    if (status) {
      clauses.push('status = ?');
      params.push(String(status).toUpperCase());
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(Math.max(1, Number(limit) || 100));
    const rows = this.db.queryAll(
      `SELECT * FROM generation_jobs ${where} ORDER BY created_at DESC LIMIT ?`,
      params
    );
    return rows.map(hydrateJob);
  }

  createJob(spec) {
    if (!spec || typeof spec !== 'object') {
      return { ok: false, status: 400, code: 'INVALID_JOB_SPEC', message: 'Job spec object is required' };
    }
    const projectId = String(spec.project_id || '').trim();
    const accountId = String(spec.account_id || '').trim();
    const shotId = String(spec.shot_id || '').trim();
    const prompt = String(spec.prompt || '').trim();
    if (!projectId || !accountId || !shotId || !prompt) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_JOB_SPEC',
        message: 'project_id, account_id, shot_id, and prompt are required',
      };
    }

    const mode = spec.mode === 'image' ? 'image' : 'video';
    const provider = String(spec.provider || 'google-flow');
    const providerProjectId = spec.provider_project_id ? String(spec.provider_project_id).trim() : null;
    const episodeId = spec.episode_id ? String(spec.episode_id).trim() : null;
    const requiredAssets = normalizeRequiredAssets(spec.required_assets || spec.assets || []);

    // Resolve registered asset sha256/revision when asset_id is registered so payload_hash binds exact bytes!
    const resolvedAssets = requiredAssets.map((ra) => {
      if (this.assetService && ra.asset_id && (!ra.sha256 || ra.asset_revision == null)) {
        const reg = this.assetService.getAssetVersion(ra.asset_id, ra.asset_revision);
        if (reg) {
          return {
            asset_id: reg.asset_id,
            asset_revision: Number(reg.asset_revision),
            sha256: reg.sha256,
          };
        }
      }
      return ra;
    });

    const payloadHash = computeCanonicalJobPayloadHash({
      ...spec,
      project_id: projectId,
      provider_project_id: providerProjectId,
      account_id: accountId,
      episode_id: episodeId,
      shot_id: shotId,
      mode,
      prompt,
      required_assets: resolvedAssets,
    });

    const isRetake = !!(spec.is_retake || spec.supersedes_take_id);
    const supersedesTakeId = spec.supersedes_take_id ? String(spec.supersedes_take_id) : null;
    const generationIntentId = isRetake
      ? `intent_${crypto.randomUUID()}`
      : String(spec.generation_intent_id || `intent_${crypto.randomUUID()}`);
    const takeId = isRetake
      ? String(spec.take_id || `${shotId}_TK_${crypto.randomUUID().slice(0, 8)}`)
      : String(spec.take_id || `${shotId}_TK01`);
    const idempotencyKey = spec.idempotency_key
      ? String(spec.idempotency_key).trim()
      : `idem_${crypto.randomUUID()}`;

    // Idempotency check BEFORE insert (RT-04)
    const existing = this.getJobByIdempotencyKey(idempotencyKey);
    if (existing) {
      if (existing.payload_hash === payloadHash) {
        return {
          ok: true,
          idempotent: true,
          created: false,
          job: existing,
        };
      }
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.IDEMPOTENCY_CONFLICT,
        retryable: false,
        existing_job_id: existing.job_id,
        idempotency_key: idempotencyKey,
        message: `idempotency_key "${idempotencyKey}" already exists with a different payload_hash`,
      };
    }

    // Asset readiness check (U07 / RT-08 / RT-09)
    let targetStatus = 'READY';
    let assetErrorCode = null;
    let assetErrorMessage = null;
    let assetReadiness = null;

    if (resolvedAssets.length > 0 && this.assetService) {
      assetReadiness = this.assetService.verifyBatchReadiness({
        requiredAssets: resolvedAssets,
        provider,
        account_id: accountId,
        provider_project_id: providerProjectId || projectId,
      });
      if (!assetReadiness.ok) {
        targetStatus = 'WAIT_ASSETS';
        assetErrorCode = ERROR_CODES.ASSET_NOT_READY;
        assetErrorMessage = assetReadiness.message;
      }
    }

    const jobId = spec.job_id ? String(spec.job_id) : `job_${crypto.randomUUID()}`;
    const nowIso = toIso(spec.now);
    const payloadObj = {
      prompt,
      model: spec.model || (mode === 'image' ? 'nano-banana-2.1' : 'veo-3'),
      mode,
      aspect_ratio: spec.aspect_ratio || '16:9',
      duration: spec.duration ?? spec.duration_sec ?? null,
      preset: spec.preset ?? null,
      label: spec.label || shotId,
      metadata: spec.metadata || {},
    };

    const evCreate = this.db.buildLogEventOp({
      event_type: isRetake ? 'JOB_RETAKE_CREATED' : 'JOB_CREATED',
      entity_type: 'generation_job',
      entity_id: jobId,
      from_state: null,
      to_state: 'QUEUED',
      actor: spec.actor || 'system',
      reason: isRetake ? `retake_supersedes_${supersedesTakeId || 'previous'}` : 'job_enqueued',
      revision: 1,
      payload: {
        shot_id: shotId,
        take_id: takeId,
        generation_intent_id: generationIntentId,
        supersedes_take_id: supersedesTakeId,
        idempotency_key: idempotencyKey,
        payload_hash: payloadHash,
      },
      now: nowIso,
    });

    const evReady = this.db.buildLogEventOp({
      event_type: 'JOB_STATE_CHANGED',
      entity_type: 'generation_job',
      entity_id: jobId,
      from_state: 'QUEUED',
      to_state: targetStatus,
      actor: 'system',
      reason: targetStatus === 'WAIT_ASSETS' ? ERROR_CODES.ASSET_NOT_READY : 'assets_verified_ready',
      revision: 2,
      payload: assetReadiness ? { asset_readiness: assetReadiness } : {},
      now: nowIso,
    });

    const ops = [
      this.db.buildEnsureAccountOp(accountId, nowIso),
      this.db.buildEnsureProjectOp(projectId, providerProjectId, accountId, episodeId, nowIso),
      {
        mode: 'run',
        sql: `
          INSERT INTO generation_jobs (
            job_id, batch_id, project_id, provider_project_id, episode_id,
            shot_id, take_id, generation_intent_id, supersedes_take_id,
            account_id, profile_id, provider, mode,
            idempotency_key, payload_hash, payload_json, required_assets_json,
            status, revision, lease_epoch, max_attempts,
            error_code, error_message, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 2, 0, ?, ?, ?, ?, ?)
        `,
        params: [
          jobId,
          spec.batch_id ? String(spec.batch_id) : null,
          projectId,
          providerProjectId,
          episodeId,
          shotId,
          takeId,
          generationIntentId,
          supersedesTakeId,
          accountId,
          spec.profile_id ? String(spec.profile_id) : null,
          provider,
          mode,
          idempotencyKey,
          payloadHash,
          JSON.stringify(payloadObj),
          JSON.stringify(resolvedAssets),
          targetStatus,
          Math.max(1, Number(spec.max_attempts) || 3),
          assetErrorCode,
          assetErrorMessage,
          nowIso,
          nowIso,
        ],
      },
      evCreate.op,
      evReady.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM generation_jobs WHERE job_id = ?',
        params: [jobId],
      },
    ];

    const txRes = this.db.tx(ops);
    if (!txRes.ok) {
      // Handle simultaneous concurrent createJob with identical idempotency_key (RT-04)
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.getJobByIdempotencyKey(idempotencyKey);
        if (raced) {
          if (raced.payload_hash === payloadHash) {
            return { ok: true, idempotent: true, created: false, job: raced };
          }
          return {
            ok: false,
            status: 409,
            code: ERROR_CODES.IDEMPOTENCY_CONFLICT,
            retryable: false,
            existing_job_id: raced.job_id,
            idempotency_key: idempotencyKey,
            message: `Concurrent idempotency_key "${idempotencyKey}" payload mismatch`,
          };
        }
      }
      return txRes;
    }

    return {
      ok: true,
      idempotent: false,
      created: true,
      job: hydrateJob(txRes.results[txRes.results.length - 1]),
      asset_readiness: assetReadiness,
      event_ids: [evCreate.event_id, evReady.event_id],
    };
  }

  refreshAssetReadiness(job_id, { now = null } = {}) {
    const job = this.getJob(job_id);
    if (!job) return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    if (job.status !== 'WAIT_ASSETS' && job.status !== 'QUEUED') {
      return { ok: true, unchanged: true, job };
    }
    if (!this.assetService) {
      return this.transitionJob({
        job_id,
        to_state: 'READY',
        actor: 'system',
        reason: 'no_asset_service_required',
        now,
      });
    }
    const check = this.assetService.verifyBatchReadiness({
      requiredAssets: job.required_assets,
      provider: job.provider,
      account_id: job.account_id,
      provider_project_id: job.provider_project_id || job.project_id,
    });
    if (!check.ok) {
      return { ok: false, code: ERROR_CODES.ASSET_NOT_READY, asset_readiness: check, job };
    }
    return this.transitionJob({
      job_id,
      to_state: 'READY',
      actor: 'system',
      reason: 'all_required_assets_ready',
      now,
    });
  }

  transitionJob({
    job_id,
    to_state,
    lease_epoch = null,
    actor = 'system',
    reason = 'state_transition',
    evidence_ref = null,
    provider_operation_id = null,
    output_artifact_id = null,
    output_sha256 = null,
    last_known_provider_state = null,
    error_code = null,
    error_message = null,
    now = null,
  }) {
    const target = String(to_state || '').toUpperCase();
    if (!VALID_JOB_STATE_SET.has(target)) {
      return {
        ok: false,
        status: 400,
        code: ERROR_CODES.ILLEGAL_STATE_TRANSITION,
        message: `Unknown target job state "${to_state}"`,
      };
    }

    const job = this.getJob(job_id);
    if (!job) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }

    const allowed = VALID_JOB_TRANSITIONS[job.status] || [];
    if (!allowed.includes(target)) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ILLEGAL_STATE_TRANSITION,
        retryable: false,
        job_id: job.job_id,
        from_state: job.status,
        to_state: target,
        message: `Illegal job transition ${job.status} -> ${target}`,
      };
    }

    if (lease_epoch != null && Number(job.lease_epoch) !== Number(lease_epoch)) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.STALE_LEASE,
        retryable: false,
        job_id: job.job_id,
        expected_lease_epoch: job.lease_epoch,
        provided_lease_epoch: Number(lease_epoch),
        message: `Stale lease epoch ${lease_epoch} (current ${job.lease_epoch})`,
      };
    }

    const nowIso = toIso(now);
    const nextRevision = job.revision + 1;
    const prevStateToStore = target === 'BLOCKED' ? job.status : job.previous_state;
    const clearLease = target === 'READY' || target === 'CANCELLED' || target === 'RETRYABLE';

    const ev = this.db.buildLogEventOp({
      event_type: 'JOB_STATE_CHANGED',
      entity_type: 'generation_job',
      entity_id: job.job_id,
      from_state: job.status,
      to_state: target,
      actor,
      reason,
      revision: nextRevision,
      evidence_ref,
      payload: {
        provider_operation_id: provider_operation_id || job.provider_operation_id || null,
        error_code: error_code || null,
        last_known_provider_state: last_known_provider_state || null,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        fail_code: 'CONCURRENT_MODIFICATION',
        fail_message: `Job ${job.job_id} was concurrently modified (expected revision ${job.revision})`,
        sql: `
          UPDATE generation_jobs
          SET
            status = ?,
            previous_state = ?,
            last_known_provider_state = COALESCE(?, last_known_provider_state),
            provider_operation_id = COALESCE(?, provider_operation_id),
            output_artifact_id = COALESCE(?, output_artifact_id),
            output_sha256 = COALESCE(?, output_sha256),
            evidence_ref = COALESCE(?, evidence_ref),
            error_code = ?,
            error_message = ?,
            lease_owner = CASE WHEN ? THEN NULL ELSE lease_owner END,
            lease_expires_at = CASE WHEN ? THEN NULL ELSE lease_expires_at END,
            submit_grant_id = CASE WHEN ? THEN NULL ELSE submit_grant_id END,
            submit_grant_expires_at = CASE WHEN ? THEN NULL ELSE submit_grant_expires_at END,
            revision = ?,
            updated_at = ?
          WHERE job_id = ? AND revision = ?
        `,
        params: [
          target,
          prevStateToStore,
          last_known_provider_state,
          provider_operation_id,
          output_artifact_id,
          output_sha256,
          evidence_ref,
          error_code,
          error_message,
          clearLease ? 1 : 0,
          clearLease ? 1 : 0,
          clearLease ? 1 : 0,
          clearLease ? 1 : 0,
          nextRevision,
          nowIso,
          job.job_id,
          job.revision,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM generation_jobs WHERE job_id = ?',
        params: [job.job_id],
      },
    ]);

    if (!txRes.ok) return txRes;
    return {
      ok: true,
      job: hydrateJob(txRes.results[2]),
      event_id: ev.event_id,
    };
  }

  claimLease({
    job_id,
    profile_id,
    worker_session_id = null,
    lease_ttl_sec = 60,
    now = null,
  }) {
    if (!job_id || !profile_id) {
      return { ok: false, status: 400, code: 'INVALID_LEASE_REQUEST', message: 'job_id and profile_id are required' };
    }
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const leaseExpiresIso = toIso(nowMs + Math.max(5, Number(lease_ttl_sec) || 60) * 1000);

    const jobPre = this.getJob(job_id);
    if (!jobPre) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }

    // Trigger cooldown expiry transition if needed before atomic check
    const activeHold = this.accountPolicy.getActiveHold(jobPre.account_id, nowMs);
    if (activeHold) {
      return {
        ok: false,
        status: 429,
        code: ERROR_CODES.ACCOUNT_HELD,
        retryable: activeHold.status === 'ACTIVE',
        job_id: jobPre.job_id,
        account_id: jobPre.account_id,
        hold: activeHold,
        message: `Cannot claim lease: account "${jobPre.account_id}" is held (${activeHold.status})`,
      };
    }

    // Atomic BEGIN IMMEDIATE transaction checking READY, account hold, concurrency, min_spacing, and incrementing lease_epoch!
    const ev = this.db.buildLogEventOp({
      event_type: 'JOB_LEASED',
      entity_type: 'generation_job',
      entity_id: jobPre.job_id,
      from_state: 'READY',
      to_state: 'LEASED',
      actor: String(profile_id),
      reason: 'lease_claimed',
      revision: jobPre.revision + 1,
      payload: {
        profile_id: String(profile_id),
        worker_session_id: worker_session_id ? String(worker_session_id) : null,
        lease_expires_at: leaseExpiresIso,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      this.db.buildEnsureAccountOp(jobPre.account_id, nowIso),
      {
        mode: 'assert_sql',
        sql: `SELECT CASE WHEN status = 'READY' THEN 1 ELSE 0 END AS ok, status FROM generation_jobs WHERE job_id = ?`,
        params: [jobPre.job_id],
        fail_code: 'JOB_NOT_READY',
        fail_status: 409,
        fail_message: `Job "${jobPre.job_id}" is not READY for lease`,
      },
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok, COUNT(*) AS active_holds
          FROM account_holds
          WHERE account_id = ? AND status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')
        `,
        params: [jobPre.account_id],
        fail_code: ERROR_CODES.ACCOUNT_HELD,
        fail_status: 429,
        fail_retryable: true,
        fail_message: `Account "${jobPre.account_id}" has an active hold`,
      },
      {
        mode: 'assert_sql',
        sql: `
          SELECT
            CASE WHEN (
              SELECT COUNT(*) FROM generation_jobs
              WHERE account_id = ? AND status IN ('LEASED', 'SUBMITTING', 'GENERATING')
            ) < a.max_concurrency THEN 1 ELSE 0 END AS ok,
            a.max_concurrency AS max_concurrency
          FROM accounts a
          WHERE a.account_id = ?
        `,
        params: [jobPre.account_id, jobPre.account_id],
        fail_code: ERROR_CODES.RATE_LIMITED,
        fail_status: 429,
        fail_retryable: true,
        fail_message: `Account "${jobPre.account_id}" concurrency limit reached across profiles`,
      },
      {
        mode: 'assert_sql',
        sql: `
          SELECT
            CASE
              WHEN a.min_spacing_sec <= 0 OR a.last_submit_at IS NULL THEN 1
              WHEN (julianday(?) - julianday(a.last_submit_at)) * 86400.0 >= a.min_spacing_sec THEN 1
              ELSE 0
            END AS ok,
            a.min_spacing_sec AS min_spacing_sec,
            a.last_submit_at AS last_submit_at
          FROM accounts a
          WHERE a.account_id = ?
        `,
        params: [nowIso, jobPre.account_id],
        fail_code: ERROR_CODES.RATE_LIMITED,
        fail_status: 429,
        fail_retryable: true,
        fail_message: `Account "${jobPre.account_id}" min_spacing_sec not yet elapsed`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        fail_code: 'JOB_NOT_READY',
        fail_status: 409,
        fail_message: `Job "${jobPre.job_id}" was claimed by another worker`,
        sql: `
          UPDATE generation_jobs
          SET
            status = 'LEASED',
            profile_id = ?,
            lease_owner = ?,
            worker_session_id = ?,
            lease_epoch = lease_epoch + 1,
            lease_expires_at = ?,
            submit_grant_id = NULL,
            submit_grant_expires_at = NULL,
            revision = revision + 1,
            updated_at = ?
          WHERE job_id = ? AND status = 'READY'
        `,
        params: [
          String(profile_id),
          String(profile_id),
          worker_session_id ? String(worker_session_id) : null,
          leaseExpiresIso,
          nowIso,
          jobPre.job_id,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM generation_jobs WHERE job_id = ?',
        params: [jobPre.job_id],
      },
    ]);

    if (!txRes.ok) return txRes;
    const leasedJob = hydrateJob(txRes.results[txRes.results.length - 1]);
    return {
      ok: true,
      job: leasedJob,
      lease_epoch: leasedJob.lease_epoch,
      lease_expires_at: leasedJob.lease_expires_at,
      event_id: ev.event_id,
    };
  }

  renewLease({ job_id, profile_id, lease_epoch, lease_ttl_sec = 60, now = null }) {
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const job = this.getJob(job_id);
    if (!job) return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    if (
      (job.status !== 'LEASED' && job.status !== 'SUBMITTING') ||
      Number(job.lease_epoch) !== Number(lease_epoch) ||
      String(job.lease_owner || '') !== String(profile_id || '') ||
      (job.lease_expires_at && nowMs > toMs(job.lease_expires_at))
    ) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.STALE_LEASE,
        retryable: false,
        job_id: job.job_id,
        message: `Cannot renew stale or expired lease (epoch=${lease_epoch}, current=${job.lease_epoch})`,
      };
    }

    const nextExpiresIso = toIso(nowMs + Math.max(5, Number(lease_ttl_sec) || 60) * 1000);
    const txRes = this.db.tx([
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        fail_code: ERROR_CODES.STALE_LEASE,
        fail_message: 'Lease lost during renewal',
        sql: `
          UPDATE generation_jobs
          SET lease_expires_at = ?, updated_at = ?
          WHERE job_id = ? AND lease_epoch = ? AND lease_owner = ?
        `,
        params: [nextExpiresIso, nowIso, job.job_id, Number(lease_epoch), String(profile_id)],
      },
      {
        mode: 'one',
        sql: 'SELECT * FROM generation_jobs WHERE job_id = ?',
        params: [job.job_id],
      },
    ]);
    if (!txRes.ok) return txRes;
    return { ok: true, job: hydrateJob(txRes.results[1]), lease_expires_at: nextExpiresIso };
  }

  requestSubmitGrant({
    job_id,
    profile_id,
    lease_epoch,
    project_id = undefined,
    provider_project_id = undefined,
    grant_ttl_sec = 20,
    now = null,
  }) {
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const job = this.getJob(job_id);
    if (!job) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }

    // 1. Lease fencing check (RT-05)
    if (
      job.status !== 'LEASED' ||
      Number(job.lease_epoch) !== Number(lease_epoch) ||
      String(job.lease_owner || '') !== String(profile_id || '') ||
      !job.lease_expires_at ||
      nowMs > toMs(job.lease_expires_at)
    ) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.STALE_LEASE,
        retryable: false,
        job_id: job.job_id,
        expected_lease_epoch: job.lease_epoch,
        provided_lease_epoch: Number(lease_epoch),
        message: `Stale or expired lease for job "${job.job_id}"`,
      };
    }

    // 2. Re-check shared account hold & admission (RT-02, RT-13)
    const admission = this.accountPolicy.checkAdmission({
      account_id: job.account_id,
      profile_id,
      exclude_job_id: job.job_id,
      include_leased: true,
      now: nowMs,
    });
    if (!admission.ok) return admission;

    // 3. Project context check (RT-01)
    if (project_id !== undefined && String(project_id || '') !== String(job.project_id)) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.PROJECT_CONTEXT_MISMATCH,
        retryable: false,
        job_id: job.job_id,
        expected_project_id: job.project_id,
        provided_project_id: project_id,
        message: `Project mismatch: expected "${job.project_id}", got "${project_id}"`,
      };
    }
    if (
      job.provider_project_id &&
      provider_project_id !== undefined &&
      String(provider_project_id || '') !== String(job.provider_project_id)
    ) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.PROJECT_CONTEXT_MISMATCH,
        retryable: false,
        job_id: job.job_id,
        expected_provider_project_id: job.provider_project_id,
        provided_provider_project_id: provider_project_id,
        message: `Provider project mismatch: expected "${job.provider_project_id}", got "${provider_project_id}"`,
      };
    }

    // 4. Asset readiness verification (RT-08, RT-09)
    if (job.required_assets.length > 0 && this.assetService) {
      const readiness = this.assetService.verifyBatchReadiness({
        requiredAssets: job.required_assets,
        provider: job.provider,
        account_id: job.account_id,
        provider_project_id: job.provider_project_id || job.project_id,
      });
      if (!readiness.ok) {
        return {
          ...readiness,
          status: 409,
          job_id: job.job_id,
        };
      }
    }

    const grantId = `sg_${crypto.randomUUID()}`;
    const grantExpiresIso = toIso(nowMs + Math.max(2, Number(grant_ttl_sec) || 20) * 1000);
    const ev = this.db.buildLogEventOp({
      event_type: 'SUBMIT_GRANT_ISSUED',
      entity_type: 'generation_job',
      entity_id: job.job_id,
      from_state: 'LEASED',
      to_state: 'LEASED',
      actor: String(profile_id),
      reason: 'short_lived_submit_grant',
      revision: job.revision,
      payload: {
        lease_epoch: job.lease_epoch,
        submit_grant_id: grantId,
        submit_grant_expires_at: grantExpiresIso,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok
          FROM account_holds
          WHERE account_id = ? AND status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')
        `,
        params: [job.account_id],
        fail_code: ERROR_CODES.ACCOUNT_HELD,
        fail_status: 429,
        fail_retryable: true,
        fail_message: `Account "${job.account_id}" became held before submit grant`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        fail_code: ERROR_CODES.STALE_LEASE,
        fail_status: 409,
        fail_message: 'Lease changed before submit grant could be issued',
        sql: `
          UPDATE generation_jobs
          SET submit_grant_id = ?, submit_grant_expires_at = ?, updated_at = ?
          WHERE job_id = ? AND status = 'LEASED' AND lease_epoch = ? AND lease_owner = ?
        `,
        params: [grantId, grantExpiresIso, nowIso, job.job_id, Number(lease_epoch), String(profile_id)],
      },
      ev.op,
    ]);

    if (!txRes.ok) return txRes;
    const resolvedProviderProjectId = job.provider_project_id || job.project_id;
    const grant = {
      grant_id: grantId,
      job_id: job.job_id,
      account_id: job.account_id,
      profile_id: String(profile_id),
      project_id: job.project_id,
      provider_project_id: resolvedProviderProjectId,
      lease_epoch: job.lease_epoch,
      attachment_manifest_hash: null,
      budget_reservation_id: null,
      status: 'ISSUED',
      issued_at: nowIso,
      expires_at: grantExpiresIso,
    };
    return {
      ok: true,
      ...grant,
      grant,
      submit_grant_id: grantId,
      submit_grant_expires_at: grantExpiresIso,
      event_id: ev.event_id,
    };
  }

  beginSubmit({
    job_id,
    profile_id = null,
    lease_epoch,
    submit_grant_id,
    attachment_manifest = null,
    max_provider_refs = 3,
    now = null,
  }) {
    const nowMs = toMs(now);
    const nowIso = toIso(nowMs);
    const job = this.getJob(job_id);
    if (!job) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }

    // 1. Fencing check (RT-05)
    if (
      job.status !== 'LEASED' ||
      Number(job.lease_epoch) !== Number(lease_epoch) ||
      (profile_id && String(job.lease_owner || '') !== String(profile_id)) ||
      !job.lease_expires_at ||
      nowMs > toMs(job.lease_expires_at)
    ) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.STALE_LEASE,
        retryable: false,
        job_id: job.job_id,
        message: `Stale or expired lease epoch ${lease_epoch} (current ${job.lease_epoch})`,
      };
    }

    // 2. Short-lived submit grant validation (RT-05)
    if (
      !submit_grant_id ||
      job.submit_grant_id !== String(submit_grant_id) ||
      !job.submit_grant_expires_at ||
      nowMs > toMs(job.submit_grant_expires_at)
    ) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.GRANT_EXPIRED,
        retryable: false,
        job_id: job.job_id,
        message: `Submit grant "${submit_grant_id || ''}" is invalid or expired`,
      };
    }

    // 3. Re-verify shared account hold right before click (RT-02)
    const admission = this.accountPolicy.checkAdmission({
      account_id: job.account_id,
      profile_id: job.lease_owner,
      exclude_job_id: job.job_id,
      include_leased: true,
      now: nowMs,
    });
    if (!admission.ok) return admission;

    // 4. Verify shot attachment manifest if provided (RT-09 / no silent slice(0,3))
    let verifiedAttachmentManifest = attachment_manifest;
    if (attachment_manifest != null && this.assetService) {
      const expected = job.required_assets;
      if (expected.length > 0 || (Array.isArray(attachment_manifest) && attachment_manifest.length > max_provider_refs)) {
        const attCheck = this.assetService.verifyShotAttachments({
          expectedAssets: expected.length > 0 ? expected : attachment_manifest,
          attachedAssets: attachment_manifest,
          maxProviderRefs: max_provider_refs,
        });
        if (!attCheck.ok) return { ...attCheck, job_id: job.job_id };
        verifiedAttachmentManifest = attCheck.attachment_manifest;
      }
    } else if (job.required_assets.length > max_provider_refs) {
      return {
        ok: false,
        status: 400,
        code: ERROR_CODES.UNSUPPORTED_REF_COUNT,
        retryable: false,
        job_id: job.job_id,
        requested_count: job.required_assets.length,
        max_provider_refs,
        message: `Job requires ${job.required_assets.length} references, exceeding provider limit ${max_provider_refs}`,
      };
    }

    // 5. Atomically journal LEASED -> SUBMITTING BEFORE any external provider click!
    const nextRevision = job.revision + 1;
    const ev = this.db.buildLogEventOp({
      event_type: 'JOB_BEGIN_SUBMIT',
      entity_type: 'generation_job',
      entity_id: job.job_id,
      from_state: 'LEASED',
      to_state: 'SUBMITTING',
      actor: job.lease_owner || 'worker',
      reason: 'pre_click_journal_committed',
      revision: nextRevision,
      payload: {
        lease_epoch: job.lease_epoch,
        submit_grant_id,
        attachment_manifest: verifiedAttachmentManifest,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok
          FROM account_holds
          WHERE account_id = ? AND status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK')
        `,
        params: [job.account_id],
        fail_code: ERROR_CODES.ACCOUNT_HELD,
        fail_status: 429,
        fail_retryable: true,
        fail_message: `Account "${job.account_id}" became held before submit journal commit`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        fail_code: ERROR_CODES.STALE_LEASE,
        fail_status: 409,
        fail_message: 'Lease or submit grant invalidated before commit',
        sql: `
          UPDATE generation_jobs
          SET
            status = 'SUBMITTING',
            attachment_manifest_json = ?,
            attempt_count = attempt_count + 1,
            revision = ?,
            updated_at = ?
          WHERE job_id = ? AND status = 'LEASED' AND lease_epoch = ? AND submit_grant_id = ?
        `,
        params: [
          verifiedAttachmentManifest != null ? JSON.stringify(verifiedAttachmentManifest) : null,
          nextRevision,
          nowIso,
          job.job_id,
          Number(lease_epoch),
          String(submit_grant_id),
        ],
      },
      {
        mode: 'run',
        sql: `UPDATE accounts SET last_submit_at = ?, updated_at = ? WHERE account_id = ?`,
        params: [nowIso, nowIso, job.account_id],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM generation_jobs WHERE job_id = ?',
        params: [job.job_id],
      },
    ]);

    if (!txRes.ok) return txRes;
    return {
      ok: true,
      job: hydrateJob(txRes.results[txRes.results.length - 1]),
      event_id: ev.event_id,
    };
  }

  recordSubmitResult({
    job_id,
    lease_epoch,
    outcome,
    provider_operation_id = null,
    evidence_ref = null,
    error_code = null,
    error_message = null,
    actor = 'worker',
    now = null,
  }) {
    const job = this.getJob(job_id);
    if (!job) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }
    if (Number(job.lease_epoch) !== Number(lease_epoch)) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.STALE_LEASE,
        retryable: false,
        job_id: job.job_id,
        expected_lease_epoch: job.lease_epoch,
        provided_lease_epoch: Number(lease_epoch),
        message: `Rejected submit result from stale lease epoch ${lease_epoch} (current ${job.lease_epoch})`,
      };
    }
    if (job.status !== 'SUBMITTING') {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ILLEGAL_STATE_TRANSITION,
        retryable: false,
        job_id: job.job_id,
        from_state: job.status,
        message: `recordSubmitResult requires job in SUBMITTING state (current: ${job.status})`,
      };
    }

    const normOutcome = String(outcome || 'UNKNOWN').toUpperCase();
    let toState = 'UNKNOWN';
    let finalErrorCode = error_code || ERROR_CODES.SUBMISSION_UNKNOWN;
    let finalErrorMessage = error_message || null;
    let reason = `submit_outcome_${normOutcome.toLowerCase()}`;

    if (normOutcome === 'SUBMITTED') {
      if (provider_operation_id || evidence_ref) {
        toState = 'SUBMITTED';
        finalErrorCode = null;
        finalErrorMessage = null;
        reason = 'provider_submission_confirmed';
      } else {
        // Never mark SUBMITTED without provider_operation_id or evidence_ref!
        toState = 'UNKNOWN';
        finalErrorCode = ERROR_CODES.SUBMISSION_UNKNOWN;
        finalErrorMessage = 'Submit outcome lacked provider_operation_id or verifiable evidence_ref';
        reason = 'submit_missing_confirmation_evidence';
      }
    } else if (normOutcome === 'PROVIDER_HOLD') {
      // Hold detected around click -> set shared hold AND move job to UNKNOWN for reconciliation!
      this.accountPolicy.setHold({
        account_id: job.account_id,
        reason: error_message || 'PROVIDER_HOLD_DURING_SUBMIT',
        actor,
        now,
      });
      toState = 'UNKNOWN';
      finalErrorCode = ERROR_CODES.ACCOUNT_HELD;
      finalErrorMessage = error_message || 'Provider hold triggered during submit; reconcile before any retry';
      reason = 'provider_hold_during_submit';
    } else if (normOutcome === 'BLOCKED') {
      toState = 'BLOCKED';
      finalErrorCode = error_code || 'SUBMIT_BLOCKED';
      reason = 'submit_blocked';
    } else {
      // TIMEOUT, DISCONNECT, UNKNOWN, INTERRUPTED, etc. -> ALWAYS UNKNOWN (NEVER READY! RT-06)
      toState = 'UNKNOWN';
      finalErrorCode = error_code || ERROR_CODES.SUBMISSION_UNKNOWN;
      finalErrorMessage =
        error_message || 'Timeout or disconnect during SUBMITTING; reconciliation required before any retry';
      reason = 'submission_unknown_requires_reconcile';
    }

    return this.transitionJob({
      job_id: job.job_id,
      to_state: toState,
      lease_epoch,
      actor,
      reason,
      evidence_ref,
      provider_operation_id,
      error_code: finalErrorCode,
      error_message: finalErrorMessage,
      last_known_provider_state: toState === 'SUBMITTED' ? 'SUBMITTED' : 'UNKNOWN',
      now,
    });
  }

  expireStaleLeases(now = null) {
    const nowIso = toIso(now);
    const expiredLeased = this.db.queryAll(
      `SELECT * FROM generation_jobs WHERE status = 'LEASED' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?`,
      [nowIso]
    );
    const expiredSubmitting = this.db.queryAll(
      `SELECT * FROM generation_jobs WHERE status = 'SUBMITTING' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?`,
      [nowIso]
    );

    const requeuedLeased = [];
    const markedUnknown = [];

    for (const row of expiredLeased) {
      const res = this.transitionJob({
        job_id: row.job_id,
        to_state: 'READY',
        actor: 'lease_reaper',
        reason: 'pre_submit_lease_expired_requeued',
        now: nowIso,
      });
      if (res.ok) requeuedLeased.push(row.job_id);
    }

    for (const row of expiredSubmitting) {
      // CRITICAL RT-06 INVARIANT: expired lease while SUBMITTING MUST become UNKNOWN (NEVER READY!)
      const res = this.transitionJob({
        job_id: row.job_id,
        to_state: 'UNKNOWN',
        actor: 'lease_reaper',
        reason: 'submitting_lease_expired_unknown',
        error_code: ERROR_CODES.SUBMISSION_UNKNOWN,
        error_message: 'Worker lease expired during SUBMITTING; must reconcile before retry',
        last_known_provider_state: 'UNKNOWN',
        now: nowIso,
      });
      if (res.ok) markedUnknown.push(row.job_id);
    }

    return {
      ok: true,
      checked_at: nowIso,
      requeued_leased: requeuedLeased,
      marked_unknown: markedUnknown,
    };
  }
}

module.exports = {
  JobService,
  computeCanonicalJobPayloadHash,
  normalizeRequiredAssets,
};
