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
const { ACTIVE_CONCURRENCY_STATES } = require('./account-policy.cjs');

const VALID_JOB_STATE_SET = Object.freeze(new Set(JOB_STATES));
const ACTIVE_CONCURRENCY_STATES_SQL = ACTIVE_CONCURRENCY_STATES.map((s) => `'${s}'`).join(', ');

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
  constructor(db, accountPolicyOrOpts, assetService = null, costLedger = null) {
    if (!db) throw new Error('JobService requires FilmCoreDb instance');
    let resolvedAccountPolicy = accountPolicyOrOpts;
    let resolvedAssetService = assetService;
    let resolvedCostLedger = costLedger;

    if (
      accountPolicyOrOpts &&
      typeof accountPolicyOrOpts === 'object' &&
      typeof accountPolicyOrOpts.checkAdmission !== 'function' &&
      accountPolicyOrOpts.accountPolicy
    ) {
      resolvedAccountPolicy = accountPolicyOrOpts.accountPolicy;
      resolvedAssetService = accountPolicyOrOpts.assetService ?? assetService ?? null;
      resolvedCostLedger = accountPolicyOrOpts.costLedger ?? costLedger ?? null;
    } else if (
      assetService &&
      typeof assetService === 'object' &&
      typeof assetService.verifyBatchReadiness !== 'function' &&
      ('assetService' in assetService || 'costLedger' in assetService)
    ) {
      resolvedAssetService = assetService.assetService ?? null;
      resolvedCostLedger = assetService.costLedger ?? costLedger ?? null;
    }

    if (!resolvedAccountPolicy) throw new Error('JobService requires AccountPolicyService instance');
    this.db = db;
    this.accountPolicy = resolvedAccountPolicy;
    this.assetService = resolvedAssetService;
    this.costLedger = resolvedCostLedger;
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

  /**
   * Build the SQLite ops for creating a single generation_job so both `createJob` and
   * `submitScenesBatch` (F06 single atomic batch+jobs transaction) share 100% identical logic.
   */
  prepareCreateJobOps(spec, { includeEnsureOps = false } = {}) {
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
          job_id: existing.job_id,
          idempotency_key: idempotencyKey,
          payload_hash: payloadHash,
          job: existing,
          ops: [],
          event_ids: [],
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

    const ops = [];
    if (includeEnsureOps) {
      ops.push(this.db.buildEnsureAccountOp(accountId, nowIso));
      ops.push(this.db.buildEnsureProjectOp(projectId, providerProjectId, accountId, episodeId, nowIso));
    }
    ops.push(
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
      evReady.op
    );

    return {
      ok: true,
      idempotent: false,
      created: true,
      job_id: jobId,
      idempotency_key: idempotencyKey,
      payload_hash: payloadHash,
      target_status: targetStatus,
      asset_readiness: assetReadiness,
      event_ids: [evCreate.event_id, evReady.event_id],
      ops,
    };
  }

  createJob(spec) {
    const prep = this.prepareCreateJobOps(spec, { includeEnsureOps: true });
    if (!prep.ok || prep.idempotent) return prep;

    const ops = [
      ...prep.ops,
      {
        mode: 'one',
        sql: 'SELECT * FROM generation_jobs WHERE job_id = ?',
        params: [prep.job_id],
      },
    ];

    const txRes = this.db.tx(ops);
    if (!txRes.ok) {
      // Handle simultaneous concurrent createJob with identical idempotency_key (RT-04)
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.getJobByIdempotencyKey(prep.idempotency_key);
        if (raced) {
          if (raced.payload_hash === prep.payload_hash) {
            return { ok: true, idempotent: true, created: false, job: raced };
          }
          return {
            ok: false,
            status: 409,
            code: ERROR_CODES.IDEMPOTENCY_CONFLICT,
            retryable: false,
            existing_job_id: raced.job_id,
            idempotency_key: prep.idempotency_key,
            message: `Concurrent idempotency_key "${prep.idempotency_key}" payload mismatch`,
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
      asset_readiness: prep.asset_readiness,
      event_ids: prep.event_ids,
    };
  }

  refreshAssetReadiness(job_id, { actor = 'system', now = null } = {}) {
    const job = this.getJob(job_id);
    if (!job) return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    if (job.status !== 'WAIT_ASSETS' && job.status !== 'QUEUED') {
      return { ok: true, unchanged: true, job };
    }
    const jobRequiredAssets =
      Array.isArray(job.required_assets) && job.required_assets.length > 0
        ? job.required_assets
        : Array.isArray(job.attachment_manifest)
          ? job.attachment_manifest
          : job.attachment_manifest && Array.isArray(job.attachment_manifest.required_assets)
            ? job.attachment_manifest.required_assets
            : [];
    if (!this.assetService) {
      return this.transitionJob({
        job_id,
        to_state: 'READY',
        actor,
        reason: 'no_asset_service_required',
        event_type: 'JOB_ASSETS_READY',
        now,
      });
    }
    const check = this.assetService.verifyBatchReadiness({
      requiredAssets: jobRequiredAssets,
      required_assets: jobRequiredAssets,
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
      actor,
      reason: 'all_required_assets_ready',
      event_type: 'JOB_ASSETS_READY',
      now,
    });
  }

  /**
   * F04 — Re-evaluate all WAIT_ASSETS jobs for an account (and optional provider_project_id / sha256s)
   * after upload receipts are recorded, atomically transitioning satisfied jobs WAIT_ASSETS -> READY.
   */
  refreshJobsWaitingForAssets({
    account_id = null,
    provider_project_id = null,
    provider = 'google-flow',
    sha256s = null,
    actor = 'system',
    now = null,
  } = {}) {
    const clauses = ["status = 'WAIT_ASSETS'"];
    const params = [];

    if (account_id && String(account_id).trim()) {
      clauses.push('account_id = ?');
      params.push(String(account_id).trim());
    }
    if (provider_project_id && String(provider_project_id).trim()) {
      clauses.push('COALESCE(provider_project_id, project_id) = ?');
      params.push(String(provider_project_id).trim());
    }
    if (provider && String(provider).trim()) {
      clauses.push("COALESCE(provider, 'google-flow') = ?");
      params.push(String(provider).trim());
    }

    const rows = this.db.queryAll(
      `SELECT * FROM generation_jobs WHERE ${clauses.join(' AND ')} ORDER BY created_at ASC`,
      params
    );

    const shaFilter =
      Array.isArray(sha256s) && sha256s.length > 0
        ? new Set(sha256s.filter(Boolean).map((s) => String(s).trim().toLowerCase()))
        : null;

    let checkedCount = 0;
    const transitionedJobIds = [];
    const stillWaitingJobIds = [];

    for (const row of rows) {
      const job = hydrateJob(row);
      const jobRequiredAssets =
        Array.isArray(job.required_assets) && job.required_assets.length > 0
          ? job.required_assets
          : Array.isArray(job.attachment_manifest)
            ? job.attachment_manifest
            : job.attachment_manifest && Array.isArray(job.attachment_manifest.required_assets)
              ? job.attachment_manifest.required_assets
              : [];

      if (shaFilter && jobRequiredAssets.length > 0) {
        const hasAnySha = jobRequiredAssets.some((a) => a && a.sha256);
        const matchesFilter = jobRequiredAssets.some(
          (a) => a && a.sha256 && shaFilter.has(String(a.sha256).trim().toLowerCase())
        );
        if (hasAnySha && !matchesFilter) {
          continue;
        }
      }

      checkedCount += 1;

      if (this.assetService && jobRequiredAssets.length > 0) {
        const readiness = this.assetService.verifyBatchReadiness({
          required_assets: jobRequiredAssets,
          requiredAssets: jobRequiredAssets,
          provider: job.provider || provider || 'google-flow',
          account_id: job.account_id,
          provider_project_id: job.provider_project_id || provider_project_id || job.project_id,
        });
        if (!readiness.ok) {
          stillWaitingJobIds.push(job.job_id);
          continue;
        }
      }

      const tr = this.transitionJob({
        job_id: job.job_id,
        to_state: 'READY',
        actor,
        reason: 'all_required_assets_ready',
        event_type: 'JOB_ASSETS_READY',
        now,
      });
      if (tr && tr.ok) {
        transitionedJobIds.push(job.job_id);
      } else {
        stillWaitingJobIds.push(job.job_id);
      }
    }

    return {
      ok: true,
      checked_count: checkedCount,
      transitioned_job_ids: transitionedJobIds,
      still_waiting_job_ids: stillWaitingJobIds,
    };
  }

  transitionJob({
    job_id,
    to_state,
    lease_epoch = null,
    actor = 'system',
    reason = 'state_transition',
    event_type = 'JOB_STATE_CHANGED',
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
      event_type: event_type || 'JOB_STATE_CHANGED',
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
        // F08 / R346-03: max_concurrency bounds ALL active + unreconciled provider operations per account_id
        // (LEASED, SUBMITTING, SUBMITTED, GENERATING, UNKNOWN, REVIEW_REQUIRED). Released ONLY when monitoring,
        // reconciliation, or audited resolution transitions a job to OUTPUT_READY, CANCELLED, BLOCKED, or RETRYABLE.
        sql: `
          SELECT
            CASE WHEN (
              SELECT COUNT(*) FROM generation_jobs
              WHERE account_id = ? AND status IN (${ACTIVE_CONCURRENCY_STATES_SQL})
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

  /**
   * V3.2 D04 (R346-05) — Unified open-reservation validator shared by:
   *   (1) Explicit `budget_reservation_id` in `requestSubmitGrant`
   *   (2) Auto-reserved / idempotent replay (`submit_resv:<job_id>:<intent>`) in `requestSubmitGrant`
   *   (3) Concurrent `UNIQUE_CONSTRAINT_VIOLATION` race replay in `requestSubmitGrant`
   *   (4) Atomic pre-click re-verification inside `beginSubmit` (`BEGIN IMMEDIATE`)
   *
   * Guarantees the reservation exists, belongs strictly to `job.job_id`, matches project/episode/currency
   * policy scope, is STILL OPEN (neither `RELEASE`d nor closed by final `ACTUAL`/`ZERO_CHARGE_CONFIRMED`),
   * and is not bound to another job — returning `assertOps` for atomic enforcement inside `BEGIN IMMEDIATE`.
   */
  validateOpenReservationForJob({ job, reservation_id, reqCurrency = null, scopePolicies = null }) {
    if (!reservation_id || !String(reservation_id).trim()) {
      return {
        ok: false,
        status: 409,
        code: 'INVALID_BUDGET_RESERVATION',
        retryable: false,
        job_id: job.job_id,
        message: `Missing budget_reservation_id for job "${job.job_id}"`,
      };
    }
    const resvId = String(reservation_id).trim();
    const existingResv =
      this.costLedger && typeof this.costLedger.getCostEvent === 'function'
        ? this.costLedger.getCostEvent(resvId)
        : this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [resvId]);
    if (!existingResv || existingResv.event_kind !== 'RESERVATION') {
      return {
        ok: false,
        status: 409,
        code: 'INVALID_BUDGET_RESERVATION',
        retryable: false,
        job_id: job.job_id,
        message: `Invalid or missing budget_reservation_id "${resvId}" for job "${job.job_id}"`,
      };
    }
    if (!existingResv.job_id || String(existingResv.job_id) !== String(job.job_id)) {
      return {
        ok: false,
        status: 409,
        code: 'RESERVATION_JOB_MISMATCH',
        retryable: false,
        job_id: job.job_id,
        budget_reservation_id: existingResv.cost_event_id,
        reservation_job_id: existingResv.job_id || null,
        message: `Budget reservation "${existingResv.cost_event_id}" is bound to job_id="${existingResv.job_id || 'null'}", not "${job.job_id}"`,
      };
    }
    if (
      existingResv.project_id !== job.project_id ||
      (job.episode_id && existingResv.episode_id !== job.episode_id) ||
      (!job.episode_id && existingResv.episode_id != null)
    ) {
      return {
        ok: false,
        status: 409,
        code: 'INVALID_BUDGET_RESERVATION',
        retryable: false,
        job_id: job.job_id,
        budget_reservation_id: existingResv.cost_event_id,
        message: `Budget reservation "${existingResv.cost_event_id}" scope (${existingResv.project_id}/${existingResv.episode_id || 'PROJECT'}) does not match job (${job.project_id}/${job.episode_id || 'PROJECT'})`,
      };
    }

    const resvCurrency = String(existingResv.currency || '').trim().toUpperCase();
    const normReqCurrency = reqCurrency && String(reqCurrency).trim() ? String(reqCurrency).trim().toUpperCase() : null;
    if (normReqCurrency && normReqCurrency !== resvCurrency) {
      return {
        ok: false,
        status: 409,
        code: 'BUDGET_CURRENCY_POLICY_MISMATCH',
        retryable: false,
        job_id: job.job_id,
        requested_currency: normReqCurrency,
        reservation_currency: resvCurrency,
        message: `Requested currency "${normReqCurrency}" does not match reservation currency "${resvCurrency}"`,
      };
    }

    const activeScopePolicies = Array.isArray(scopePolicies)
      ? scopePolicies
      : this.db.queryAll(
          `SELECT * FROM budget_policies
           WHERE project_id = ?
             AND (episode_id = ? OR episode_id IS NULL)
             AND active = 1
           ORDER BY CASE WHEN episode_id IS NOT NULL THEN 0 ELSE 1 END, updated_at DESC`,
          [job.project_id, job.episode_id]
        );
    if (activeScopePolicies.length > 0 && this.costLedger) {
      const matchingPol = this.costLedger.getBudgetPolicy({
        project_id: job.project_id,
        episode_id: job.episode_id,
        currency: resvCurrency,
      });
      if (!matchingPol) {
        return {
          ok: false,
          status: 409,
          code: 'BUDGET_CURRENCY_POLICY_MISMATCH',
          retryable: false,
          job_id: job.job_id,
          reservation_currency: resvCurrency,
          active_policy_currencies: [...new Set(activeScopePolicies.map((p) => p.currency))],
          message: `Budget reservation currency "${resvCurrency}" does not match any active budget policy for ${job.project_id}${job.episode_id ? '/' + job.episode_id : ''}`,
        };
      }
    }

    // Check openness using CostLedgerService canonical finality/closure predicate (NEVER accepts RELEASEd or final-closed!)
    const closingRow =
      this.costLedger && typeof this.costLedger.getReservationClosingEvent === 'function'
        ? this.costLedger.getReservationClosingEvent(existingResv.cost_event_id)
        : this.db.queryOne(
            `SELECT cost_event_id, event_kind, actual_amount, reconciliation_status
             FROM cost_events
             WHERE adjustment_of_event_id = ?
               AND (
                 event_kind = 'RELEASE'
                 OR (
                   event_kind = 'ACTUAL'
                   AND (
                     reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
                     OR COALESCE(source_type, '') LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
                     OR (
                       actual_amount IS NOT NULL
                       AND reconciliation_status IN ('RECONCILED', 'VERIFIED', 'FINAL')
                       AND COALESCE(source_type, '') NOT LIKE 'settlement:%:PARTIAL|%'
                       AND COALESCE(source_type, '') NOT LIKE 'settlement:%:PENDING|%'
                       AND COALESCE(source_type, '') NOT LIKE 'settlement:%:UNKNOWN|%'
                     )
                   )
                 )
               )
             LIMIT 1`,
            [existingResv.cost_event_id]
          );
    if (closingRow) {
      return {
        ok: false,
        status: 409,
        code: 'RESERVATION_ALREADY_CLOSED',
        retryable: false,
        job_id: job.job_id,
        budget_reservation_id: existingResv.cost_event_id,
        closing_event_id: closingRow.cost_event_id,
        closing_event_kind: closingRow.event_kind,
        message: `Budget reservation "${existingResv.cost_event_id}" was already closed by ${closingRow.event_kind} (${closingRow.cost_event_id})`,
      };
    }

    // Check reservation is not already bound to another job's issued grant
    const boundOther = this.db.queryOne(
      `SELECT event_id, entity_id
       FROM events
       WHERE event_type = 'SUBMIT_GRANT_ISSUED'
         AND entity_id != ?
         AND json_extract(payload_json, '$.budget_reservation_id') = ?
       LIMIT 1`,
      [job.job_id, existingResv.cost_event_id]
    );
    if (boundOther) {
      return {
        ok: false,
        status: 409,
        code: 'RESERVATION_ALREADY_BOUND',
        retryable: false,
        job_id: job.job_id,
        budget_reservation_id: existingResv.cost_event_id,
        bound_job_id: boundOther.entity_id,
        message: `Budget reservation "${existingResv.cost_event_id}" is already bound to job "${boundOther.entity_id}"`,
      };
    }

    const assertOpenOp =
      this.costLedger && typeof this.costLedger.buildAssertReservationOpenOp === 'function'
        ? this.costLedger.buildAssertReservationOpenOp(
            existingResv.cost_event_id,
            `Budget reservation "${existingResv.cost_event_id}" became closed before commit`
          )
        : {
            mode: 'assert_sql',
            sql: `
              SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok
              FROM cost_events
              WHERE adjustment_of_event_id = ?
                AND (
                  event_kind = 'RELEASE'
                  OR (
                    event_kind = 'ACTUAL'
                    AND (
                      reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
                      OR COALESCE(source_type, '') LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
                      OR (
                        actual_amount IS NOT NULL
                        AND reconciliation_status IN ('RECONCILED', 'VERIFIED', 'FINAL')
                        AND COALESCE(source_type, '') NOT LIKE 'settlement:%:PARTIAL|%'
                        AND COALESCE(source_type, '') NOT LIKE 'settlement:%:PENDING|%'
                        AND COALESCE(source_type, '') NOT LIKE 'settlement:%:UNKNOWN|%'
                      )
                    )
                  )
                )
            `,
            params: [existingResv.cost_event_id],
            fail_code: 'RESERVATION_ALREADY_CLOSED',
            fail_status: 409,
            fail_retryable: false,
            fail_message: `Budget reservation "${existingResv.cost_event_id}" became closed before commit`,
          };

    const assertOps = [
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE WHEN COUNT(*) = 1 THEN 1 ELSE 0 END AS ok
          FROM cost_events
          WHERE cost_event_id = ?
            AND event_kind = 'RESERVATION'
            AND job_id = ?
            AND project_id = ?
        `,
        params: [existingResv.cost_event_id, job.job_id, job.project_id],
        fail_code: 'INVALID_BUDGET_RESERVATION',
        fail_status: 409,
        fail_retryable: false,
        fail_message: `Budget reservation "${existingResv.cost_event_id}" missing or scope mismatched before commit`,
      },
      assertOpenOp,
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok
          FROM events
          WHERE event_type = 'SUBMIT_GRANT_ISSUED'
            AND entity_id != ?
            AND json_extract(payload_json, '$.budget_reservation_id') = ?
        `,
        params: [job.job_id, existingResv.cost_event_id],
        fail_code: 'RESERVATION_ALREADY_BOUND',
        fail_status: 409,
        fail_retryable: false,
        fail_message: `Budget reservation "${existingResv.cost_event_id}" became bound to another job before commit`,
      },
    ];

    return { ok: true, reservation: existingResv, assertOps };
  }

  requestSubmitGrant({
    job_id,
    profile_id = null,
    lease_owner = null,
    lease_epoch,
    project_id = undefined,
    provider_project_id = undefined,
    grant_ttl_sec = null,
    ttlSec = null,
    estimate_amount = undefined,
    currency = null,
    budget_reservation_id = null,
    provider_credits_estimated = null,
    credit_unit = null,
    now = null,
  }) {
    const resolvedProfileId = profile_id || lease_owner;
    const resolvedGrantTtlSec = grant_ttl_sec ?? ttlSec ?? 20;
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
      String(job.lease_owner || '') !== String(resolvedProfileId || '') ||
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

    // 2. Re-check shared account hold & admission (RT-02, RT-13, F08, R346-03)
    const admission = this.accountPolicy.checkAdmission({
      account_id: job.account_id,
      profile_id: resolvedProfileId,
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
        required_assets: job.required_assets,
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

    // 5. F09 / MAJ-01 / R346-05 — Unified Budget Hard-Cap & Open Reservation Validator across
    // explicit `budget_reservation_id`, auto-reserve, and concurrent race replay!
    let resolvedBudgetReservationId = null;
    let budgetOps = [];
    let resvIdemKey = null;
    let scopePolicies = [];
    let effectiveCurrencyForRace = null;

    if (this.costLedger) {
      scopePolicies = this.db.queryAll(
        `SELECT * FROM budget_policies
         WHERE project_id = ?
           AND (episode_id = ? OR episode_id IS NULL)
           AND active = 1
         ORDER BY CASE WHEN episode_id IS NOT NULL THEN 0 ELSE 1 END, updated_at DESC`,
        [job.project_id, job.episode_id]
      );
      const reqCurrency =
        currency != null && String(currency).trim() ? String(currency).trim().toUpperCase() : null;

      if (budget_reservation_id) {
        const valRes = this.validateOpenReservationForJob({
          job,
          reservation_id: budget_reservation_id,
          reqCurrency,
          scopePolicies,
        });
        if (!valRes.ok) return valRes;
        resolvedBudgetReservationId = valRes.reservation.cost_event_id;
        budgetOps = valRes.assertOps;
      } else {
        // MAJ-01(a): When ANY active budget policy governs this project/episode, requesting a currency
        // without a matching active policy MUST fail closed with 409 BUDGET_CURRENCY_POLICY_MISMATCH!
        let activePolicy = null;
        if (reqCurrency) {
          activePolicy = this.costLedger.getBudgetPolicy({
            project_id: job.project_id,
            episode_id: job.episode_id,
            currency: reqCurrency,
          });
          if (!activePolicy && scopePolicies.length > 0) {
            return {
              ok: false,
              status: 409,
              code: 'BUDGET_CURRENCY_POLICY_MISMATCH',
              retryable: false,
              job_id: job.job_id,
              requested_currency: reqCurrency,
              active_policy_currencies: [...new Set(scopePolicies.map((p) => p.currency))],
              message: `Currency "${reqCurrency}" has no active budget policy for ${job.project_id}${job.episode_id ? '/' + job.episode_id : ''} (active policies: ${[...new Set(scopePolicies.map((p) => p.currency))].join(', ')})`,
            };
          }
        } else {
          activePolicy = scopePolicies[0] || null;
        }

        if (activePolicy || estimate_amount !== undefined) {
          const payloadMeta = (job.payload && job.payload.metadata) || {};
          const effectiveEstimate =
            estimate_amount !== undefined
              ? estimate_amount
              : payloadMeta.estimate_amount !== undefined
                ? payloadMeta.estimate_amount
                : null;
          const effectiveCurrency = reqCurrency || (activePolicy ? activePolicy.currency : 'USD');
          effectiveCurrencyForRace = effectiveCurrency;
          resvIdemKey = `submit_resv:${job.job_id}:${job.generation_intent_id}`;

          if (typeof this.costLedger.prepareReserveForJobOps === 'function') {
            const prepResv = this.costLedger.prepareReserveForJobOps({
              project_id: job.project_id,
              episode_id: job.episode_id,
              shot_id: job.shot_id,
              take_id: job.take_id,
              job_id: job.job_id,
              idempotency_key: resvIdemKey,
              estimate_amount: effectiveEstimate,
              currency: effectiveCurrency,
              provider_credits_estimated,
              credit_unit,
              actor: String(resolvedProfileId),
              now: nowIso,
            });
            if (!prepResv.ok) {
              return { ...prepResv, status: prepResv.status || 402, job_id: job.job_id };
            }
            if (prepResv.idempotent) {
              // R346-05: Idempotent auto-reservation MUST pass the EXACT SAME open-reservation validator
              // and attach atomic `assertOps` inside `BEGIN IMMEDIATE` (NEVER pass `budgetOps = []`!).
              const valAuto = this.validateOpenReservationForJob({
                job,
                reservation_id: prepResv.cost_event_id,
                reqCurrency: effectiveCurrency,
                scopePolicies,
              });
              if (!valAuto.ok) return valAuto;
              resolvedBudgetReservationId = valAuto.reservation.cost_event_id;
              budgetOps = valAuto.assertOps;
            } else {
              resolvedBudgetReservationId = prepResv.cost_event_id;
              budgetOps = prepResv.ops || [];
            }
          } else {
            const resv = this.costLedger.reserveForJob({
              project_id: job.project_id,
              episode_id: job.episode_id,
              shot_id: job.shot_id,
              take_id: job.take_id,
              job_id: job.job_id,
              idempotency_key: resvIdemKey,
              estimate_amount: effectiveEstimate,
              currency: effectiveCurrency,
              provider_credits_estimated,
              credit_unit,
              actor: String(resolvedProfileId),
              now: nowIso,
            });
            if (!resv.ok) {
              return { ...resv, status: resv.status || 402, job_id: job.job_id };
            }
            const resvId = resv.cost_event ? resv.cost_event.cost_event_id : null;
            if (resvId) {
              const valAuto = this.validateOpenReservationForJob({
                job,
                reservation_id: resvId,
                reqCurrency: effectiveCurrency,
                scopePolicies,
              });
              if (!valAuto.ok) return valAuto;
              resolvedBudgetReservationId = valAuto.reservation.cost_event_id;
              budgetOps = valAuto.assertOps;
            }
          }
        }
      }
    }

    const grantId = `sg_${crypto.randomUUID()}`;
    const grantExpiresIso = toIso(nowMs + Math.max(2, Number(resolvedGrantTtlSec) || 20) * 1000);
    const buildGrantTx = (resvId, extraBudgetOps) => {
      const ev = this.db.buildLogEventOp({
        event_type: 'SUBMIT_GRANT_ISSUED',
        entity_type: 'generation_job',
        entity_id: job.job_id,
        from_state: 'LEASED',
        to_state: 'LEASED',
        actor: String(resolvedProfileId),
        reason: 'short_lived_submit_grant',
        revision: job.revision,
        payload: {
          lease_epoch: job.lease_epoch,
          submit_grant_id: grantId,
          submit_grant_expires_at: grantExpiresIso,
          budget_reservation_id: resvId,
        },
        now: nowIso,
      });

      const ops = [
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
        ...extraBudgetOps,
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
          params: [grantId, grantExpiresIso, nowIso, job.job_id, Number(lease_epoch), String(resolvedProfileId)],
        },
        ev.op,
      ];
      return { ev, txRes: this.db.tx(ops) };
    };

    let { ev, txRes } = buildGrantTx(resolvedBudgetReservationId, budgetOps);
    if (!txRes.ok && txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION' && resvIdemKey && budgetOps.length > 0) {
      const racedResv = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [resvIdemKey]);
      if (racedResv) {
        // R346-05: Concurrent race replay MUST ALSO pass unified open-reservation validation & assertOps!
        const valRaced = this.validateOpenReservationForJob({
          job,
          reservation_id: racedResv.cost_event_id,
          reqCurrency: effectiveCurrencyForRace,
          scopePolicies,
        });
        if (!valRaced.ok) return valRaced;
        resolvedBudgetReservationId = valRaced.reservation.cost_event_id;
        ({ ev, txRes } = buildGrantTx(resolvedBudgetReservationId, valRaced.assertOps));
      }
    }

    if (!txRes.ok) {
      return { ...txRes, job_id: job.job_id };
    }
    const resolvedProviderProjectId = job.provider_project_id || job.project_id;
    const grant = {
      grant_id: grantId,
      job_id: job.job_id,
      account_id: job.account_id,
      profile_id: String(resolvedProfileId),
      project_id: job.project_id,
      provider_project_id: resolvedProviderProjectId,
      lease_epoch: job.lease_epoch,
      attachment_manifest_hash: null,
      budget_reservation_id: resolvedBudgetReservationId,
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
      budget_reservation_id: resolvedBudgetReservationId,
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

    // 4.5. V3.2 D04 (R346-05): When `costLedger` is attached and an active budget policy governs this job
    // (or the grant carries a budget_reservation_id), atomically RE-VERIFY inside `beginSubmit`'s
    // `BEGIN IMMEDIATE` transaction that the reservation is non-null AND STILL OPEN (not RELEASEd/closed)!
    let beginBudgetAssertOps = [];
    let boundBudgetReservationId = null;
    if (this.costLedger) {
      const scopePolicies = this.db.queryAll(
        `SELECT * FROM budget_policies
         WHERE project_id = ?
           AND (episode_id = ? OR episode_id IS NULL)
           AND active = 1
         ORDER BY CASE WHEN episode_id IS NOT NULL THEN 0 ELSE 1 END, updated_at DESC`,
        [job.project_id, job.episode_id]
      );
      const grantEvent = this.db.queryOne(
        `SELECT payload_json FROM events
         WHERE event_type = 'SUBMIT_GRANT_ISSUED'
           AND entity_id = ?
           AND json_extract(payload_json, '$.submit_grant_id') = ?
         ORDER BY rowid DESC LIMIT 1`,
        [job.job_id, String(submit_grant_id)]
      );
      const grantPayload = grantEvent ? safeJsonParse(grantEvent.payload_json, {}) : {};
      boundBudgetReservationId = grantPayload.budget_reservation_id || job.budget_reservation_id || null;

      if (boundBudgetReservationId || scopePolicies.length > 0) {
        if (!boundBudgetReservationId) {
          return {
            ok: false,
            status: 409,
            code: 'BUDGET_RESERVATION_REQUIRED',
            retryable: false,
            job_id: job.job_id,
            message: `Active budget policy requires an open budget reservation on submit grant "${submit_grant_id}" for job "${job.job_id}"`,
          };
        }
        const valBeginResv = this.validateOpenReservationForJob({
          job,
          reservation_id: boundBudgetReservationId,
          scopePolicies,
        });
        if (!valBeginResv.ok) return valBeginResv;
        beginBudgetAssertOps = valBeginResv.assertOps;
      }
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
        budget_reservation_id: boundBudgetReservationId,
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
      ...beginBudgetAssertOps,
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
