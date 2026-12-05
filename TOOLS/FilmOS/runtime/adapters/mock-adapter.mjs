/**
 * FilmOS SOP V3.0 — Deterministic Offline MockProviderAdapter (Task A05)
 * Implements the full 10-method SOP V3.0 Provider Adapter Interface.
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Injectable fault modes for offline regression tests (T05–T10, T25):
 * - simulateTimeoutAfterSubmit: returns SUBMIT_UNKNOWN while recording provider receipt
 *   so reconcile(idempotencyKey) discovers the existing job (T07, T08).
 * - simulateRefMismatch: drops one expected reference from applied_ref_ids (T06).
 * - simulateHashMismatch: returns claimed output_sha256 != actual artifact content SHA-256 (T25).
 * - simulateRateLimit: returns normalized rate-limit error (retryable: true, action: BLOCKED_COOLDOWN, cooldown_sec: 3600).
 * - simulateUnwantedBgm: tags synthetic audio signal with bgm_detected=true (T15).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CapabilityRegistry } from './capability-registry.mjs';

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

export class MockProviderAdapter {
  constructor(options = {}) {
    const registry = options.capabilityRegistry || new CapabilityRegistry();
    this.profile = options.profile
      ? JSON.parse(JSON.stringify(options.profile))
      : registry.get('mock-deterministic-v1');
    this.providerId = this.profile.provider_id;
    this.outputDir = options.outputDir ? path.resolve(options.outputDir) : null;
    this.ledgerPath = options.ledgerPath ? path.resolve(options.ledgerPath) : null;
    this.unitCost = Number.isFinite(Number(options.unitCost)) ? Number(options.unitCost) : 1.0;
    this.currency = options.currency || 'MOCK_CREDITS';
    this.healthStatus = options.healthStatus || 'READY';

    this.faults = {
      simulateTimeoutAfterSubmit: Boolean(options.simulateTimeoutAfterSubmit),
      simulateRefMismatch: Boolean(options.simulateRefMismatch),
      simulateHashMismatch: Boolean(options.simulateHashMismatch),
      simulateRateLimit: Boolean(options.simulateRateLimit),
      simulateUnknownEstimate: Boolean(options.simulateUnknownEstimate),
      simulateUnwantedBgm: Boolean(options.simulateUnwantedBgm)
    };

    // Provider-side durable state (supports simulated restarts when ledgerPath is provided)
    this._jobsById = new Map();
    this._jobIdByIdempotency = new Map();
    this._metrics = {
      submitCalls: 0,
      reconcileCalls: 0,
      statusCalls: 0,
      fetchCalls: 0,
      cancelCalls: 0
    };

    this._loadLedger();
  }

  _loadLedger() {
    if (!this.ledgerPath || !fs.existsSync(this.ledgerPath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.ledgerPath, 'utf8'));
      if (Array.isArray(parsed.jobs)) {
        for (const job of parsed.jobs) {
          this._jobsById.set(job.provider_job_id, job);
          if (job.idempotency_key) {
            this._jobIdByIdempotency.set(job.idempotency_key, job.provider_job_id);
          }
        }
      }
    } catch {
      // Ignore empty/corrupt test ledger on fresh init
    }
  }

  _saveLedger() {
    if (!this.ledgerPath) return;
    fs.mkdirSync(path.dirname(this.ledgerPath), { recursive: true });
    const tmp = `${this.ledgerPath}.tmp.${process.pid}`;
    const payload = JSON.stringify({ jobs: [...this._jobsById.values()] }, null, 2);
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, this.ledgerPath);
  }

  setFaults(patch = {}) {
    Object.assign(this.faults, patch);
  }

  getMetrics() {
    return { ...this._metrics, jobCount: this._jobsById.size };
  }

  // 1. capabilities()
  capabilities() {
    return JSON.parse(JSON.stringify(this.profile));
  }

  // 2. health()
  async health() {
    if (this.faults.simulateRateLimit) {
      return {
        status: 'DEGRADED',
        provider_id: this.providerId,
        checked_at: new Date().toISOString(),
        reason: 'RATE_LIMIT_ACTIVE',
        cooldown_sec: 3600
      };
    }
    return {
      status: this.healthStatus,
      provider_id: this.providerId,
      checked_at: new Date().toISOString(),
      transport: this.profile.transport
    };
  }

  // 3. estimate(req)
  async estimate(req = {}) {
    if (this.faults.simulateUnknownEstimate) {
      return {
        unknown: true,
        amount: null,
        credits: null,
        currency: this.currency,
        uncertainty: 1.0,
        quote_date: new Date().toISOString().slice(0, 10),
        provider_id: this.providerId,
        model_id: this.profile.model_id,
        reason: 'SIMULATED_UNKNOWN_ESTIMATE'
      };
    }
    const dur = Number(req.duration_seconds || 8);
    const multiplier = req.purpose === 'master' ? 2.0 : 1.0;
    const amount = Number((this.unitCost * (dur / 8) * multiplier).toFixed(4));
    return {
      unknown: false,
      amount,
      credits: amount,
      currency: this.currency,
      uncertainty: 0.0,
      quote_date: new Date().toISOString().slice(0, 10),
      provider_id: this.providerId,
      model_id: this.profile.model_id,
      mode: req.mode || 'I2V',
      duration_seconds: dur
    };
  }

  // 4. prepare(req)
  async prepare(req = {}) {
    if (!req || typeof req !== 'object') {
      return { ok: false, code: 'INVALID_REQUEST', reason: 'RenderRequest object required' };
    }
    const expectedRefIds = Array.isArray(req.expected_ref_ids)
      ? [...req.expected_ref_ids]
      : (Array.isArray(req.reference_bindings) ? req.reference_bindings.map(b => b.asset_id) : []);
    const expectedRefHashes = req.expected_ref_hashes
      ? { ...req.expected_ref_hashes }
      : Object.fromEntries(
          (req.reference_bindings || []).map(b => [b.asset_id, b.sha256 || b.hash || null])
        );

    const payload = {
      request_id: req.request_id || null,
      project_id: req.project_id || null,
      shot_id: req.shot_id || null,
      take_id: req.take_id || null,
      provider_id: this.providerId,
      model_id: this.profile.model_id,
      mode: req.mode || 'I2V',
      duration_seconds: Number(req.duration_seconds || 8),
      compiled_prompt: String(req.compiled_prompt || ''),
      expected_ref_ids: expectedRefIds,
      expected_ref_hashes: expectedRefHashes
    };

    const payloadSha = sha256Hex(stableStringify(payload));
    return {
      ok: true,
      request_id: payload.request_id,
      payload,
      payload_sha256: payloadSha,
      reference_receipt: {
        expected_ref_ids: expectedRefIds,
        expected_ref_hashes: expectedRefHashes,
        prepared_at: new Date().toISOString()
      }
    };
  }

  // 5. submit(approvedReq, idempotencyKey)
  async submit(approvedReq, idempotencyKey) {
    this._metrics.submitCalls += 1;

    if (!idempotencyKey || typeof idempotencyKey !== 'string') {
      throw new Error('idempotencyKey is required for adapter.submit');
    }

    if (this.faults.simulateRateLimit) {
      const normalized = this.normalizeError({
        code: 'RATE_LIMIT',
        statusCode: 429,
        message: 'Provider rate limit / unusual activity triggered (simulated)'
      });
      return {
        ok: false,
        status: 'FAILED',
        provider_job_id: null,
        idempotency_key: idempotencyKey,
        error: normalized
      };
    }

    // Provider-side idempotency guard: return existing receipt if same key was already received
    if (this._jobIdByIdempotency.has(idempotencyKey)) {
      const existingId = this._jobIdByIdempotency.get(idempotencyKey);
      const existing = this._jobsById.get(existingId);
      return {
        ok: true,
        status: existing.status,
        provider_job_id: existing.provider_job_id,
        idempotency_key: idempotencyKey,
        deduplicated_by_provider: true,
        applied_ref_ids: [...existing.applied_ref_ids],
        applied_ref_hashes: { ...existing.applied_ref_hashes }
      };
    }

    const expectedRefIds = Array.isArray(approvedReq?.expected_ref_ids)
      ? [...approvedReq.expected_ref_ids]
      : (Array.isArray(approvedReq?.reference_bindings)
          ? approvedReq.reference_bindings.map(b => b.asset_id)
          : []);
    const expectedRefHashes = approvedReq?.expected_ref_hashes
      ? { ...approvedReq.expected_ref_hashes }
      : Object.fromEntries(
          (approvedReq?.reference_bindings || []).map(b => [b.asset_id, b.sha256 || b.hash || null])
        );

    // Fault: simulateRefMismatch (T06) — drop one expected ref from applied receipt
    let appliedRefIds = [...expectedRefIds];
    const appliedRefHashes = { ...expectedRefHashes };
    if (this.faults.simulateRefMismatch && appliedRefIds.length > 0) {
      const dropped = appliedRefIds.pop();
      delete appliedRefHashes[dropped];
    }

    const providerJobId = `MOCK_JOB_${sha256Hex(idempotencyKey).slice(0, 12).toUpperCase()}`;
    const est = await this.estimate(approvedReq || {});
    const deterministicPayload = stableStringify({
      provider_job_id: providerJobId,
      idempotency_key: idempotencyKey,
      project_id: approvedReq?.project_id || null,
      shot_id: approvedReq?.shot_id || null,
      take_id: approvedReq?.take_id || null,
      compiled_prompt: approvedReq?.compiled_prompt || '',
      applied_ref_ids: appliedRefIds
    });
    const artifactContent = `MOCK_MP4_SYNTHETIC_HEADER|${deterministicPayload}\n`;
    const actualSha256 = sha256Hex(artifactContent);
    const claimedOutputSha256 = this.faults.simulateHashMismatch
      ? sha256Hex(`TAMPERED_CLAIMED_HASH|${actualSha256}`)
      : actualSha256;

    let artifactUri = `mock://artifacts/${providerJobId}.mp4`;
    if (this.outputDir) {
      fs.mkdirSync(this.outputDir, { recursive: true });
      const filePath = path.join(this.outputDir, `${providerJobId}.mp4`);
      fs.writeFileSync(filePath, artifactContent, 'utf8');
      artifactUri = filePath;
    }

    const jobRecord = {
      provider_job_id: providerJobId,
      idempotency_key: idempotencyKey,
      request_id: approvedReq?.request_id || null,
      project_id: approvedReq?.project_id || null,
      shot_id: approvedReq?.shot_id || null,
      take_id: approvedReq?.take_id || null,
      status: 'RENDERED',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      expected_ref_ids: expectedRefIds,
      expected_ref_hashes: expectedRefHashes,
      applied_ref_ids: appliedRefIds,
      applied_ref_hashes: appliedRefHashes,
      artifact_uri: artifactUri,
      artifact_content: artifactContent,
      actual_sha256: actualSha256,
      output_sha256: claimedOutputSha256,
      actual_spend: est.unknown ? 0 : est.amount,
      currency: this.currency,
      audio_signals: {
        bgm_detected: this.faults.simulateUnwantedBgm,
        bgm_confidence: this.faults.simulateUnwantedBgm ? 0.94 : 0.02,
        true_peak_dbtp: -1.5,
        integrated_lufs: -14.1
      },
      media_metadata: {
        duration_seconds: Number(approvedReq?.duration_seconds || 8),
        width: 1920,
        height: 1080,
        fps: 24,
        corrupt_frames: 0,
        frozen_frames: 0,
        synthetic: true
      }
    };

    this._jobsById.set(providerJobId, jobRecord);
    this._jobIdByIdempotency.set(idempotencyKey, providerJobId);
    this._saveLedger();

    // Fault: simulateTimeoutAfterSubmit (T07, T08)
    // Provider DID receive and record the job above, but caller gets SUBMIT_UNKNOWN!
    if (this.faults.simulateTimeoutAfterSubmit) {
      return {
        ok: false,
        status: 'SUBMIT_UNKNOWN',
        provider_job_id: null,
        idempotency_key: idempotencyKey,
        error: this.normalizeError({
          code: 'TIMEOUT_AFTER_SUBMIT',
          message: 'Simulated network timeout after provider received submission'
        })
      };
    }

    return {
      ok: true,
      status: 'SUBMITTED',
      provider_job_id: providerJobId,
      idempotency_key: idempotencyKey,
      accepted_at: jobRecord.created_at,
      applied_ref_ids: [...appliedRefIds],
      applied_ref_hashes: { ...appliedRefHashes }
    };
  }

  // 6. status(providerJobId)
  async status(providerJobId) {
    this._metrics.statusCalls += 1;
    const job = this._jobsById.get(String(providerJobId || ''));
    if (!job) {
      return {
        provider_job_id: providerJobId || null,
        status: 'UNKNOWN',
        found: false,
        updated_at: new Date().toISOString()
      };
    }
    return {
      provider_job_id: job.provider_job_id,
      status: job.status,
      found: true,
      updated_at: job.updated_at,
      applied_ref_ids: [...job.applied_ref_ids],
      applied_ref_hashes: { ...job.applied_ref_hashes }
    };
  }

  // 7. reconcile(idempotencyKey, meta)
  async reconcile(idempotencyKey, meta = {}) {
    this._metrics.reconcileCalls += 1;
    this._loadLedger();
    let jobId = this._jobIdByIdempotency.get(String(idempotencyKey || ''));
    if (!jobId && meta?.provider_job_id && this._jobsById.has(meta.provider_job_id)) {
      jobId = meta.provider_job_id;
    }
    if (!jobId) {
      return {
        found: false,
        status: 'UNKNOWN',
        provider_job_id: null,
        idempotency_key: idempotencyKey || null,
        charge_confirmed: false,
        reconciled_at: new Date().toISOString()
      };
    }
    const job = this._jobsById.get(jobId);
    return {
      found: true,
      status: job.status,
      provider_job_id: job.provider_job_id,
      idempotency_key: job.idempotency_key,
      charge_confirmed: true,
      actual_spend: job.actual_spend,
      currency: job.currency,
      applied_ref_ids: [...job.applied_ref_ids],
      applied_ref_hashes: { ...job.applied_ref_hashes },
      output_sha256: job.output_sha256,
      reconciled_at: new Date().toISOString()
    };
  }

  // 8. cancel(providerJobId)
  async cancel(providerJobId) {
    this._metrics.cancelCalls += 1;
    const job = this._jobsById.get(String(providerJobId || ''));
    if (!job) {
      return {
        provider_job_id: providerJobId || null,
        result: 'UNKNOWN',
        status: 'UNKNOWN'
      };
    }
    if (job.status === 'RENDERED') {
      return {
        provider_job_id: job.provider_job_id,
        result: 'UNSUPPORTED',
        status: job.status,
        reason: 'Job already completed'
      };
    }
    job.status = 'CANCELLED';
    job.updated_at = new Date().toISOString();
    this._saveLedger();
    return {
      provider_job_id: job.provider_job_id,
      result: 'CONFIRMED',
      status: 'CANCELLED'
    };
  }

  // 9. fetchResult(providerJobId)
  async fetchResult(providerJobId) {
    this._metrics.fetchCalls += 1;
    const job = this._jobsById.get(String(providerJobId || ''));
    if (!job) {
      return {
        ok: false,
        code: 'JOB_NOT_FOUND',
        provider_job_id: providerJobId || null
      };
    }
    return {
      ok: true,
      provider_job_id: job.provider_job_id,
      idempotency_key: job.idempotency_key,
      request_id: job.request_id,
      project_id: job.project_id,
      shot_id: job.shot_id,
      take_id: job.take_id,
      status: job.status,
      artifact_uri: job.artifact_uri,
      artifact_bytes: Buffer.from(job.artifact_content, 'utf8'),
      actual_sha256: job.actual_sha256,
      output_sha256: job.output_sha256,
      expected_ref_ids: [...job.expected_ref_ids],
      expected_ref_hashes: { ...job.expected_ref_hashes },
      applied_ref_ids: [...job.applied_ref_ids],
      applied_ref_hashes: { ...job.applied_ref_hashes },
      actual_spend: job.actual_spend,
      currency: job.currency,
      audio_signals: { ...job.audio_signals },
      media_metadata: { ...job.media_metadata }
    };
  }

  // 10. normalizeError(err)
  normalizeError(err) {
    const code = String(err?.code || '').toUpperCase();
    const statusCode = Number(err?.statusCode || err?.status || 0);
    const msg = String(err?.message || err || 'Unknown provider error');
    const lower = msg.toLowerCase();

    if (
      code === 'RATE_LIMIT' ||
      code === 'RATE_LIMITED' ||
      code === 'UNUSUAL_ACTIVITY' ||
      statusCode === 429 ||
      lower.includes('rate limit') ||
      lower.includes('unusual activity') ||
      lower.includes('quota')
    ) {
      return {
        code: 'RATE_LIMITED',
        retryable: true,
        action: 'BLOCKED_COOLDOWN',
        cooldown_sec: 3600,
        bypass_forbidden: true,
        message: msg
      };
    }

    if (
      code === 'TIMEOUT_AFTER_SUBMIT' ||
      code === 'ETIMEDOUT' ||
      lower.includes('timeout')
    ) {
      return {
        code: 'TIMEOUT_AFTER_SUBMIT',
        retryable: false,
        action: 'RECONCILE_REQUIRED',
        cooldown_sec: 0,
        message: msg
      };
    }

    if (statusCode === 401 || statusCode === 403 || code === 'AUTH_ERROR') {
      return {
        code: 'AUTH_OR_PERMISSION_DENIED',
        retryable: false,
        action: 'BLOCKED_AUTH',
        cooldown_sec: 0,
        bypass_forbidden: true,
        message: msg
      };
    }

    if (statusCode === 400 || code === 'BAD_ARGS') {
      return {
        code: 'INVALID_REQUEST',
        retryable: false,
        action: 'FIX_INPUT',
        cooldown_sec: 0,
        message: msg
      };
    }

    return {
      code: code || 'PROVIDER_UNKNOWN_ERROR',
      retryable: false,
      action: 'MANUAL_REVIEW',
      cooldown_sec: 0,
      message: msg
    };
  }
}

export default MockProviderAdapter;
