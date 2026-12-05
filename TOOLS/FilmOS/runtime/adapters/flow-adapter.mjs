/**
 * FilmOS SOP V3.0 — Compliant FlowBridgeAdapter (Task A07)
 * Wraps TOOLS/ExtentionVideo/bridge/flow-bridge.js v1.7.0 over HTTP (127.0.0.1:8765).
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Compliance & Safety Guarantees:
 * - Defaults to dryRun: true safe mode so accidental paid submission is IMPOSSIBLE.
 * - NEVER bypasses reCAPTCHA, anti-bot, circuit-breaker hold, or account quota.
 * - submit() HARD-BLOCKS unless money_gate_reservation_id AND approval_id are valid AND dryRun !== true.
 * - prepare() verifies reference files exist on disk, computes real SHA-256 hashes,
 *   enforces "no background music" on video prompts, and constructs preupload_assets + batchesByProject payloads.
 * - reconcile() checks bridge /state AND local corpus.jsonl before allowing any retry.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CapabilityRegistry } from './capability-registry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STUDIO_ROOT = process.env.STUDIO_ROOT
  ? path.resolve(process.env.STUDIO_ROOT)
  : path.resolve(__dirname, '..', '..', '..', '..');

const HAS_NO_MUSIC_RE = /\b(?:no|without|zero)\s+(?:background\s+|bg\s+)?music\b|\bno\s+bgm\b|\bno\s+soundtrack\b|\bkh[oô]ng\s+nh[aạ]c\s+n[eề]n\b/i;
const NEGATED_MUSIC_RE = /\b(?:no|without|zero)\s+(?:[\w-]+\s+){0,3}(?:music|bgm|soundtrack|score)\b/gi;
const POSITIVE_MUSIC_RE = /\b(?:background\s+music|upbeat\s+music|epic\s+music|cinematic\s+music|orchestral\s+score|playful\s+music|dramatic\s+score|soundtrack|bgm)\b/i;

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256String(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

export class FlowBridgeAdapter {
  constructor(options = {}) {
    const registry = options.capabilityRegistry || new CapabilityRegistry();
    this.profile = options.profile
      ? JSON.parse(JSON.stringify(options.profile))
      : registry.get('google-flow-veo31-extension');
    this.providerId = this.profile.provider_id;
    this.studioRoot = options.studioRoot ? path.resolve(options.studioRoot) : DEFAULT_STUDIO_ROOT;
    this.baseUrl = String(options.baseUrl || process.env.FLOW_BRIDGE_URL || 'http://127.0.0.1:8765').replace(/\/+$/, '');
    // Safe default: dryRun = true unless explicitly disabled!
    this.dryRun = options.dryRun !== false;
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    this.corpusPath = options.corpusPath
      ? path.resolve(options.corpusPath)
      : path.join(this.studioRoot, 'TOOLS', 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');
    this.holdFilePath = options.holdFilePath
      ? path.resolve(options.holdFilePath)
      : path.join(this.studioRoot, 'TOOLS', 'ExtentionVideo', 'bridge', 'flow_generation_hold.json');
    this.costQuote = options.costQuote || null;
    this.timeoutMs = Number(options.timeoutMs || 10000);
  }

  _readLocalHold() {
    try {
      if (!fs.existsSync(this.holdFilePath)) return null;
      const data = JSON.parse(fs.readFileSync(this.holdFilePath, 'utf8'));
      if (data && data.untilMs && Date.now() < Number(data.untilMs)) {
        return data;
      }
    } catch {
      // No active local hold file
    }
    return null;
  }

  async _httpJson(endpoint, init = {}) {
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('fetch implementation unavailable');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.baseUrl}${endpoint}`, {
        ...init,
        signal: controller.signal
      });
      const text = await res.text();
      let json = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = { raw: text };
      }
      return { ok: res.ok, status: res.status, data: json };
    } finally {
      clearTimeout(timer);
    }
  }

  // 1. capabilities()
  capabilities() {
    return JSON.parse(JSON.stringify(this.profile));
  }

  // 2. health()
  async health() {
    const localHold = this._readLocalHold();
    try {
      const resp = await this._httpJson('/health', { method: 'GET' });
      if (!resp.ok) {
        return {
          status: 'OFFLINE',
          provider_id: this.providerId,
          checked_at: new Date().toISOString(),
          http_status: resp.status,
          hold: localHold
        };
      }
      const data = resp.data || {};
      const activeHold = data.hold && data.hold.untilMs > Date.now() ? data.hold : localHold;
      if (activeHold) {
        return {
          status: 'BLOCKED',
          provider_id: this.providerId,
          checked_at: new Date().toISOString(),
          reason: 'CIRCUIT_BREAKER_HOLD',
          hold: activeHold,
          bridge: data
        };
      }
      const lastPollMs = data.extensionLastPoll ? Date.parse(data.extensionLastPoll) : 0;
      const recentlyPolled = Number.isFinite(lastPollMs) && Date.now() - lastPollMs < 70_000;
      return {
        status: recentlyPolled ? 'READY' : 'DEGRADED',
        provider_id: this.providerId,
        checked_at: new Date().toISOString(),
        extension_connected: recentlyPolled,
        hold: null,
        bridge: data
      };
    } catch (err) {
      return {
        status: localHold ? 'BLOCKED' : 'OFFLINE',
        provider_id: this.providerId,
        checked_at: new Date().toISOString(),
        hold: localHold,
        error: String(err?.message || err)
      };
    }
  }

  // 3. estimate(req)
  async estimate(req = {}) {
    if (this.costQuote && Number.isFinite(Number(this.costQuote.amount))) {
      return {
        unknown: false,
        amount: Number(this.costQuote.amount),
        credits: Number(this.costQuote.credits ?? this.costQuote.amount),
        currency: this.costQuote.currency || 'USD',
        uncertainty: Number(this.costQuote.uncertainty ?? 0.15),
        quote_date: this.costQuote.quote_date || new Date().toISOString().slice(0, 10),
        provider_id: this.providerId,
        model_id: this.profile.model_id,
        mode: req.mode || 'I2V',
        duration_seconds: Number(req.duration_seconds || 8)
      };
    }
    // Honest unknown estimate when no verified quote is configured (MoneyGate fails closed!)
    return {
      unknown: true,
      amount: null,
      credits: null,
      currency: 'UNKNOWN',
      uncertainty: 1.0,
      quote_date: new Date().toISOString().slice(0, 10),
      provider_id: this.providerId,
      model_id: this.profile.model_id,
      reason: 'FLOW_PROVIDER_COST_QUOTE_REQUIRED'
    };
  }

  // 4. prepare(req)
  async prepare(req = {}) {
    const violations = [];
    const mode = req.mode || 'I2V';
    if (!this.profile.supported_modes.includes(mode)) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'UNSUPPORTED_CAPABILITY',
        reason: `Flow bridge does not support mode "${mode}" (allowed: ${this.profile.supported_modes.join(', ')})`,
        fallback_silent_forbidden: true
      };
    }

    const bindings = Array.isArray(req.reference_bindings) ? req.reference_bindings : [];
    if (bindings.length > this.profile.max_ref_count) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'CAPABILITY_EXCEEDED',
        reason: `Reference count ${bindings.length} exceeds Flow max_ref_count (${this.profile.max_ref_count})`,
        fallback_silent_forbidden: true
      };
    }

    const promptText = String(req.compiled_prompt || '').trim();
    if (!promptText) {
      violations.push('compiled_prompt is empty');
    } else if (req.media_kind !== 'image') {
      if (!HAS_NO_MUSIC_RE.test(promptText)) {
        violations.push('Video prompt missing mandatory "no background music" lock (AF-ERR-87)');
      } else {
        const stripped = promptText.replace(NEGATED_MUSIC_RE, ' ');
        if (POSITIVE_MUSIC_RE.test(stripped)) {
          violations.push('Video prompt still requests background music/score (AF-ERR-87)');
        }
      }
    }

    const expectedRefIds = [];
    const expectedRefHashes = {};
    const verifiedFiles = [];

    for (const ref of bindings) {
      if (!this.profile.accepted_ref_roles.includes(ref.role)) {
        violations.push(`Unsupported reference role "${ref.role}" for Flow adapter`);
        continue;
      }
      const rawPath = ref.file_path || ref.path || ref.file?.path;
      if (!rawPath) {
        violations.push(`Reference "${ref.asset_id}" missing file path`);
        continue;
      }
      const resolvedPath = path.isAbsolute(rawPath)
        ? path.resolve(rawPath)
        : path.resolve(this.studioRoot, rawPath);
      if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
        violations.push(`Reference file does not exist on disk: ${ref.asset_id} (${resolvedPath})`);
        continue;
      }
      if (fs.statSync(resolvedPath).size === 0) {
        violations.push(`Reference file is empty (0 bytes): ${ref.asset_id}`);
        continue;
      }
      const computedSha = sha256File(resolvedPath);
      if (ref.sha256 && ref.sha256 !== computedSha) {
        violations.push(`Reference SHA-256 mismatch for ${ref.asset_id}: expected ${ref.sha256}, computed ${computedSha}`);
        continue;
      }
      expectedRefIds.push(ref.asset_id);
      expectedRefHashes[ref.asset_id] = computedSha;
      verifiedFiles.push({
        asset_id: ref.asset_id,
        role: ref.role,
        version: ref.version || 1,
        path: resolvedPath,
        sha256: computedSha
      });
    }

    if (violations.length > 0) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'PREPARE_VALIDATION_FAILED',
        violations
      };
    }

    const flowProjectId = String(req.flow_project_id || req.project_id || 'DEFAULT_FLOW_PROJECT');
    const shotLabel = String(req.shot_label || req.shot_id || 'SHOT_001');
    const preuploadCommand = {
      action: 'preupload_assets',
      args: {
        projectId: flowProjectId,
        files: verifiedFiles.map(f => f.path)
      }
    };

    const batchPayload = {
      projectId: flowProjectId,
      mode: req.media_kind === 'image' ? 'image' : 'video',
      aspectRatio: req.aspect_ratio || '16:9',
      labels: [shotLabel],
      prompts: [promptText],
      referenceImages: [verifiedFiles.map(f => f.path)],
      delaySeconds: Math.max(30, Number(req.delay_seconds || 45)),
      autoStart: false,
      projectDir: req.project_dir || undefined,
      allowDraftT2v: false
    };

    const batchesByProject = {
      [flowProjectId]: batchPayload
    };

    const payloadSha = sha256String(JSON.stringify({ preuploadCommand, batchesByProject, expectedRefHashes }));

    return {
      ok: true,
      request_id: req.request_id || null,
      preupload_assets: preuploadCommand,
      batchesByProject,
      payload: batchPayload,
      payload_sha256: payloadSha,
      reference_receipt: {
        expected_ref_ids: expectedRefIds,
        expected_ref_hashes: expectedRefHashes,
        files: verifiedFiles,
        prepared_at: new Date().toISOString()
      }
    };
  }

  // 5. submit(approvedReq, idempotencyKey)
  async submit(approvedReq, idempotencyKey) {
    if (!idempotencyKey || typeof idempotencyKey !== 'string') {
      return {
        ok: false,
        blocked: true,
        status: 'BLOCKED',
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        reason: 'idempotencyKey is mandatory before submitting to Flow bridge'
      };
    }

    // Hard gate #1: valid MoneyGate reservation + human approval required
    if (!approvedReq?.money_gate_reservation_id || !approvedReq?.approval_id) {
      return {
        ok: false,
        blocked: true,
        status: 'BLOCKED',
        code: 'MONEY_GATE_OR_APPROVAL_REQUIRED',
        reason: 'FlowBridgeAdapter hard-blocks submit without both money_gate_reservation_id and approval_id'
      };
    }

    // Hard gate #2: dryRun safe mode (defaults to true!)
    if (this.dryRun === true || approvedReq?.dry_run === true) {
      return {
        ok: false,
        blocked: true,
        dry_run: true,
        status: 'DRY_RUN_BLOCKED',
        code: 'DRY_RUN_SAFE_MODE',
        reason: 'FlowBridgeAdapter is in dryRun=true safe mode; live push to Flow bridge is disabled',
        idempotency_key: idempotencyKey
      };
    }

    // Hard gate #3: circuit breaker hold check (never bypass!)
    const healthSnap = await this.health();
    if (healthSnap.status === 'BLOCKED') {
      return {
        ok: false,
        blocked: true,
        status: 'BLOCKED',
        code: 'BLOCKED_COOLDOWN',
        error: this.normalizeError({
          code: 'UNUSUAL_ACTIVITY',
          statusCode: 429,
          message: `Circuit breaker hold active until ${healthSnap.hold?.untilIso || 'unknown'}`
        })
      };
    }

    // Hard gate #4: reconcile before submit to prevent duplicate spend
    const recon = await this.reconcile(idempotencyKey, {
      shot_label: approvedReq.shot_label || approvedReq.shot_id,
      compiled_prompt: approvedReq.compiled_prompt
    });
    if (recon.found) {
      return {
        ok: false,
        blocked: true,
        status: 'BLOCKED',
        code: 'DUPLICATE_SUBMISSION_PREVENTED',
        reconcile: recon
      };
    }

    const prepared = await this.prepare(approvedReq);
    if (!prepared.ok) {
      return { ok: false, blocked: true, status: 'BLOCKED', code: prepared.code, details: prepared };
    }

    try {
      const resp = await this._httpJson('/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...prepared.payload,
          idempotencyKey
        })
      });
      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status === 429 ? 'BLOCKED' : 'FAILED',
          provider_job_id: null,
          idempotency_key: idempotencyKey,
          error: this.normalizeError({ statusCode: resp.status, message: resp.data?.error || `HTTP ${resp.status}` })
        };
      }
      return {
        ok: true,
        status: 'SUBMITTED',
        provider_job_id: resp.data?.id || null,
        idempotency_key: idempotencyKey,
        accepted_at: new Date().toISOString(),
        expected_ref_ids: prepared.reference_receipt.expected_ref_ids,
        expected_ref_hashes: prepared.reference_receipt.expected_ref_hashes
      };
    } catch (err) {
      // Network uncertainty after POST -> SUBMIT_UNKNOWN (reconcile required!)
      return {
        ok: false,
        status: 'SUBMIT_UNKNOWN',
        provider_job_id: null,
        idempotency_key: idempotencyKey,
        error: this.normalizeError({ code: 'TIMEOUT_AFTER_SUBMIT', message: String(err?.message || err) })
      };
    }
  }

  // 6. status(providerJobId)
  async status(providerJobId) {
    try {
      const resp = await this._httpJson('/state', { method: 'GET' });
      if (!resp.ok) {
        return { provider_job_id: providerJobId, status: 'UNKNOWN', found: false };
      }
      const state = resp.data || {};
      const queue = state.queue || {};
      const items = Array.isArray(queue.items) ? queue.items : [];
      const match = items.find(
        it => it.id === providerJobId || it.batchId === providerJobId || it.operation_id === providerJobId
      );
      if (!match) {
        return { provider_job_id: providerJobId, status: 'UNKNOWN', found: false, extension_state: state };
      }
      return {
        provider_job_id: providerJobId,
        status: String(match.status || 'UNKNOWN').toUpperCase(),
        found: true,
        item: match
      };
    } catch (err) {
      return {
        provider_job_id: providerJobId,
        status: 'UNKNOWN',
        found: false,
        error: String(err?.message || err)
      };
    }
  }

  // 7. reconcile(idempotencyKey, meta)
  async reconcile(idempotencyKey, meta = {}) {
    const matches = [];

    // Check 1: Bridge /state
    let bridgeChecked = false;
    try {
      const resp = await this._httpJson('/state', { method: 'GET' });
      if (resp.ok && resp.data) {
        bridgeChecked = true;
        const items = Array.isArray(resp.data?.queue?.items) ? resp.data.queue.items : [];
        for (const it of items) {
          if (
            (idempotencyKey && it.idempotencyKey === idempotencyKey) ||
            (meta?.provider_job_id && (it.id === meta.provider_job_id || it.batchId === meta.provider_job_id))
          ) {
            matches.push({ source: 'bridge_state', record: it });
          }
        }
      }
    } catch {
      // Bridge offline — still inspect local corpus.jsonl!
    }

    // Check 2: Local corpus.jsonl events
    let corpusChecked = false;
    if (this.corpusPath && fs.existsSync(this.corpusPath)) {
      corpusChecked = true;
      const lines = fs.readFileSync(this.corpusPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const ev = JSON.parse(trimmed);
          const idMatch =
            (idempotencyKey && (ev.idempotency_key === idempotencyKey || ev.event_id === idempotencyKey)) ||
            (meta?.provider_job_id && (ev.provider_job_id === meta.provider_job_id || ev.batch === meta.provider_job_id));
          const shotPromptMatch =
            !idMatch &&
            meta?.shot_label &&
            meta?.compiled_prompt &&
            ev.type === 'generation' &&
            ev.shot_label === meta.shot_label &&
            ev.prompt === meta.compiled_prompt &&
            ev.status === 'sent';
          if (idMatch || shotPromptMatch) {
            matches.push({ source: 'corpus_jsonl', record: ev });
          }
        } catch {
          // Ignore malformed corpus line during reconcile scan
        }
      }
    }

    if (matches.length > 0) {
      const latest = matches[matches.length - 1].record;
      const rawStatus = String(latest.status || 'SUBMITTED').toLowerCase();
      const mappedStatus =
        rawStatus === 'error' || rawStatus === 'failed'
          ? 'FAILED'
          : rawStatus === 'done' || rawStatus === 'rendered'
            ? 'RENDERED'
            : 'SUBMITTED';
      return {
        found: true,
        status: mappedStatus,
        provider_job_id: latest.provider_job_id || latest.batch || latest.id || meta?.provider_job_id || null,
        idempotency_key: idempotencyKey || null,
        matches_count: matches.length,
        sources_checked: { bridge: bridgeChecked, corpus: corpusChecked },
        latest_evidence: latest,
        reconciled_at: new Date().toISOString()
      };
    }

    return {
      found: false,
      status: 'UNKNOWN',
      provider_job_id: null,
      idempotency_key: idempotencyKey || null,
      sources_checked: { bridge: bridgeChecked, corpus: corpusChecked },
      reconciled_at: new Date().toISOString()
    };
  }

  // 8. cancel(providerJobId)
  async cancel(providerJobId) {
    if (this.dryRun) {
      return {
        provider_job_id: providerJobId || null,
        result: 'DRY_RUN_BLOCKED',
        status: 'UNKNOWN'
      };
    }
    return {
      provider_job_id: providerJobId || null,
      result: 'UNSUPPORTED',
      status: 'UNKNOWN',
      reason: 'Google Flow extension supports queue-level stop only, not single provider_job_id cancel'
    };
  }

  // 9. fetchResult(providerJobId)
  async fetchResult(providerJobId, opts = {}) {
    const filePath = opts.artifactPath ? path.resolve(opts.artifactPath) : null;
    if (!filePath || !fs.existsSync(filePath)) {
      return {
        ok: false,
        code: 'ARTIFACT_NOT_HARVESTED',
        provider_job_id: providerJobId || null,
        reason: 'Local harvested clip file not found; harvest via compliant extension workflow first'
      };
    }
    const sha = sha256File(filePath);
    const stat = fs.statSync(filePath);
    return {
      ok: true,
      provider_job_id: providerJobId || null,
      artifact_uri: filePath,
      bytes: stat.size,
      actual_sha256: sha,
      output_sha256: sha
    };
  }

  // 10. normalizeError(err)
  normalizeError(err) {
    const statusCode = Number(err?.statusCode || err?.status || 0);
    const code = String(err?.code || '').toUpperCase();
    const msg = String(err?.message || err || 'Unknown Flow bridge error');
    const lower = msg.toLowerCase();

    if (
      statusCode === 429 ||
      code === 'UNUSUAL_ACTIVITY' ||
      code === 'CIRCUIT_BREAKER_HOLD' ||
      lower.includes('unusual activity') ||
      lower.includes('circuit_breaker_hold') ||
      lower.includes('quota') ||
      lower.includes('rate limit')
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

    // AF-ERR-97: strictly distinguish "polling timeout" from "not found"
    if (lower.includes('polling timeout') || code === 'TIMEOUT_AFTER_SUBMIT' || lower.includes('timeout')) {
      return {
        code: 'POLLING_OR_SUBMIT_TIMEOUT',
        retryable: false,
        action: 'RECONCILE_REQUIRED',
        cooldown_sec: 0,
        media_expired: false,
        message: msg
      };
    }

    if (lower.includes('not found') && !lower.includes('polling timeout')) {
      return {
        code: 'MEDIA_OR_JOB_NOT_FOUND',
        retryable: false,
        action: 'REVERIFY_ASSETS_AND_RECONCILE',
        cooldown_sec: 0,
        media_expired: true,
        message: msg
      };
    }

    return {
      code: code || 'FLOW_BRIDGE_ERROR',
      retryable: false,
      action: 'MANUAL_REVIEW',
      cooldown_sec: 0,
      message: msg
    };
  }
}

export default FlowBridgeAdapter;
