#!/usr/bin/env node
// AUTO-GENERATED FROM canonical bridge/flow-bridge.js by scripts/build-mcpb.cjs
// DO NOT EDIT DIRECTLY — run: node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs
// canonical_sha256=01a0df3e9d2214d96e13c5865f8384102083161b3736bb15a71b764c8c58d84c
// source_commit=67e1ce79faa1a3bf0b1e4401f23663203501e81a
// build_id=mcpb-01a0df3e9d22
// flow-bridge.js — Cầu nối 1STUDIO Film Core V3.1 (HTTP + MCP stdio → Extension "Claude to Flow").
// Chạy đồng thời 2 vai:
//   1. MCP server (stdio, JSON-RPC ndjson) — Claude Desktop / MCP client gọi tools.
//   2. HTTP server 127.0.0.1:8765 — extension poll GET /pending, POST /ack, POST /heartbeat,
//      POST /command-result; CLI/scripts gọi POST /push, POST /command, GET /command/:id,
//      GET /profiles, GET /holds, POST /holds/clear, POST /jobs/*, GET /dashboard, GET /health.
// Không dependency npm — Node >= 20 + Python 3.13 stdlib sqlite3 (WAL mode).
//
// LƯU Ý stdout là kênh JSON-RPC của MCP — log phải đi qua console.error (stderr).

'use strict';

const http = require('node:http');
const readline = require('node:readline');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

// Resolve TOOLS/ root portably from both canonical bridge/flow-bridge.js and generated bridge/mcpb/server/flow-bridge.js
function resolveToolsRoot(startDir) {
  let cur = path.resolve(startDir);
  for (let i = 0; i < 6; i += 1) {
    if (
      fs.existsSync(path.join(cur, 'preprod-gate.cjs')) &&
      fs.existsSync(path.join(cur, 'film-core', 'runtime', 'db.cjs'))
    ) {
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return path.resolve(startDir, '..', '..', '..', '..');
}

const TOOLS_ROOT = resolveToolsRoot(__dirname);
const STUDIO_ROOT = path.resolve(TOOLS_ROOT, '..');
const { verifyPreprodGate, validateVideoPromptsNoMusic } = require(path.join(TOOLS_ROOT, 'preprod-gate.cjs'));
const {
  FilmCoreDb,
  StorageUnavailableError,
  ERROR_CODES,
  canonicalJson,
  sha256Hex,
  toIso,
} = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'db.cjs'));
const { AccountPolicyService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'account-policy.cjs'));
const { AssetService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'asset-service.cjs'));
const { CommandService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'command-service.cjs'));
const { JobService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'job-service.cjs'));
const { ReconcileService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'reconcile.cjs'));

const CONTRACT_VERSION = '3.1.0';
const PORT = parseInt(process.env.FLOW_BRIDGE_PORT || '8765', 10);
const DEFAULT_ACCOUNT_ID = String(process.env.FLOW_DEFAULT_ACCOUNT_ID || 'default').trim() || 'default';
const MAX_PROVIDER_REFS = Math.max(1, parseInt(process.env.FLOW_MAX_PROVIDER_REFS || '3', 10));

function resolveDefaultDbPath() {
  const envPath = process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH;
  if (envPath && String(envPath).trim()) {
    return path.resolve(String(envPath).trim());
  }
  if (PORT === 8765) {
    const runtimeDir = path.join(TOOLS_ROOT, 'ExtentionVideo', 'bridge', '.runtime_data');
    return path.join(runtimeDir, 'runtime.sqlite');
  }
  // Ephemeral non-default ports (automated tests / isolated probes) store SQLite outside the repo tree (ADV-03)
  return path.join(os.tmpdir(), '1studio-flow-bridge', `runtime_${PORT}.sqlite`);
}

const DB_PATH = resolveDefaultDbPath();
const MIGRATIONS_DIR = path.join(TOOLS_ROOT, 'film-core', 'migrations');

const CORPUS_PATH = process.env.FLOW_CORPUS_PATH ||
  path.join(TOOLS_ROOT, 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');

// Lazy-initialized durable SQLite V3.1 runtime (keeps startup <200ms while persisting 100% of runtime state in WAL SQLite)
let _runtime = null;
function getRuntime() {
  if (_runtime) return _runtime;
  const db = FilmCoreDb.open({
    dbPath: DB_PATH,
    migrationsDir: MIGRATIONS_DIR,
  });
  const accountPolicy = new AccountPolicyService(db);
  const assetService = new AssetService(db);
  const commandService = new CommandService(db);
  const jobService = new JobService(db, accountPolicy, assetService);
  const reconcileService = new ReconcileService(db, jobService);
  _runtime = { db, accountPolicy, assetService, commandService, jobService, reconcileService };
  return _runtime;
}

// Legacy telemetry mirror (kept for backward compatibility only; authoritative state lives in SQLite)
let extensionState = null;
let lastPollAt = null;
let lastAck = null;
let httpMode = 'server';

// ===== Corpus =====
let corpusWritten = 0;
let corpusChain = Promise.resolve();
const corpusSeen = new Set();
let corpusSeeded = false;

async function seedCorpusSeen() {
  if (corpusSeeded) return;
  corpusSeeded = true;
  try {
    const st = await fs.promises.stat(CORPUS_PATH);
    const start = Math.max(0, st.size - 262144);
    const fh = await fs.promises.open(CORPUS_PATH, 'r');
    const buf = Buffer.alloc(st.size - start);
    await fh.read(buf, 0, buf.length, start);
    await fh.close();
    for (const line of buf.toString('utf8').split('\n')) {
      const m = line.match(/"event_id"\s*:\s*"([^"]+)"/);
      if (m) corpusSeen.add(m[1]);
    }
  } catch { /* file not created yet */ }
}

function appendCorpus(events) {
  const run = corpusChain.then(async () => {
    await seedCorpusSeen();
    const lines = [];
    const ids = [];
    const batchSeen = new Set();
    for (const ev of events) {
      if (!ev || typeof ev !== 'object' || Array.isArray(ev) || typeof ev.type !== 'string' || !ev.type) continue;
      const id = typeof ev.event_id === 'string' ? ev.event_id : '';
      if (id && (corpusSeen.has(id) || batchSeen.has(id))) continue;
      if (!ev.ts) ev.ts = new Date().toISOString();
      lines.push(JSON.stringify(ev));
      if (id) { ids.push(id); batchSeen.add(id); }
    }
    if (!lines.length) return 0;
    await fs.promises.mkdir(path.dirname(CORPUS_PATH), { recursive: true });
    await fs.promises.appendFile(CORPUS_PATH, lines.join('\n') + '\n', 'utf8');
    for (const id of ids) corpusSeen.add(id);
    if (corpusSeen.size > 5000) {
      const keep = [...corpusSeen].slice(-2500);
      corpusSeen.clear();
      keep.forEach(k => corpusSeen.add(k));
    }
    corpusWritten += lines.length;
    return lines.length;
  });
  corpusChain = run.catch(() => {});
  return run;
}

// ===== Security & Path Guards =====
const VALID_COMMANDS = new Set([
  'start', 'stop', 'retry_errors', 'clear', 'reload_tab', 'reload',
  'inspect_tab', 'open_project', 'new_project', 'test_attach', 'preupload_assets',
  'harvest_videos', 'harvest_images', 'set_mode', 'submit_job', 'reconcile_job', 'health_ping',
]);
const SAVE_CLIPS_DIR = process.env.FLOW_CLIPS_DIR || path.join(STUDIO_ROOT, 'PROJECTS', 'flow-pilot-ep01', 'clips');
const ALLOWED_PROJECTS_ROOT = path.resolve(process.env.FLOW_PROJECTS_ROOT || path.join(STUDIO_ROOT, 'PROJECTS'));
const ALLOWED_DOWNLOAD_HOST_RE = /(?:^|\.)(?:googlevideo\.com|googleusercontent\.com|googleapis\.com|gstatic\.com|flow\.google\.com|labs\.google)$/i;
const ALLOWED_CORS_ORIGIN_RE = /^(?:chrome-extension:\/\/([a-z]{32})|https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)$/i;
const PINNED_EXTENSION_IDS = new Set(
  String(process.env.FLOW_ALLOWED_EXTENSION_IDS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
);
const BRIDGE_AUTH_TOKEN = String(process.env.FLOW_BRIDGE_TOKEN || '').trim();
const PROTECTED_BRIDGE_PATHS = new Set([
  '/push',
  '/command',
  '/command-result',
  '/heartbeat',
  '/ack',
  '/corpus',
  '/state',
  '/read-file',
  '/download-url',
  '/save-media',
  '/hold',
  '/clear-hold',
  '/holds/clear',
  '/jobs/claim-lease',
  '/jobs/submit-grant',
  '/jobs/begin-submit',
  '/jobs/submit-result',
  '/jobs/reconcile',
]);

function isOriginAllowed(origin) {
  if (!origin) return true;
  const m = String(origin).match(ALLOWED_CORS_ORIGIN_RE);
  if (!m) return false;
  if (m[1] && PINNED_EXTENSION_IDS.size > 0) {
    return PINNED_EXTENSION_IDS.has(m[1].toLowerCase());
  }
  return true;
}

function isBridgeTokenValid(req) {
  if (!BRIDGE_AUTH_TOKEN) return true;
  const provided = String(req.headers['x-studio-bridge-token'] || '').trim();
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(BRIDGE_AUTH_TOKEN, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function resolveSafeSaveDir(requestedDir) {
  if (!requestedDir) return SAVE_CLIPS_DIR;
  const resolved = path.resolve(String(requestedDir));
  const rel = path.relative(ALLOWED_PROJECTS_ROOT, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('saveDir phải nằm trong thư mục PROJECTS của 1STUDIO');
  }
  return resolved;
}

class BridgeAppError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

// ===== Shared V3.1 Application Service (IDENTICAL path for HTTP & MCP — RT-11) =====
function validateAndPrepareBatch(input) {
  const prompts = input && input.prompts;
  if (!Array.isArray(prompts) || !prompts.length || !prompts.every(p => typeof p === 'string' && p.trim())) {
    throw new BridgeAppError(400, 'INVALID_PROMPTS', 'prompts phải là mảng string không rỗng');
  }
  const mode = input && input.mode === 'image' ? 'image' : 'video';
  if (mode === 'video') {
    const audioRule = validateVideoPromptsNoMusic(prompts);
    if (!audioRule.ok) {
      throw new BridgeAppError(
        400,
        'VIDEO_PROMPT_MUST_EXCLUDE_BGM',
        `[VIDEO_PROMPT_MUST_EXCLUDE_BGM — AF-ERR-87/ENG-ERR-88] Chặn gửi prompt video vì thiếu khóa chỉ thoại / không nhạc nền:\n- ` +
          audioRule.violations.slice(0, 6).map(v => `${v.shotLabel}: ${v.reason}`).join('\n- ')
      );
    }
    if (process.env.FLOW_ENFORCE_MONEY_GATE === '1' || input.strictV3) {
      if (!input.approvalId || !input.reservationId) {
        throw new BridgeAppError(
          400,
          'MONEY_GATE_APPROVAL_REQUIRED',
          '[MONEY_GATE_APPROVAL_REQUIRED — SOP V3.0] Chặn gen Video chế độ strict/MoneyGate vì thiếu approvalId hoặc reservationId (MoneyGate reservation)!'
        );
      }
    }
    if (!input.allowDraftT2v) {
      const check = verifyPreprodGate(input.projectDir || input.preprodLockPath, { strictV3: !!input.strictV3 });
      if (!check.ok) {
        throw new BridgeAppError(
          400,
          'PREPROD_ASSET_LOCK_REQUIRED',
          `[PREPROD_ASSET_LOCK_REQUIRED — AF-ERR-85/ENG-ERR-87] Chặn gen Video vì chưa vượt Cổng Tiền Kỳ 6 Bộ Tài Sản:\n- ` +
            check.missing.slice(0, 8).join('\n- ') +
            `\n(Chạy --mode image để gen Bộ Nhân vật 360°/Cảm xúc/Phụ kiện + Background đa góc trước, hoặc chỉ định allowDraftT2v: true nếu chỉ test kỹ thuật.)`
        );
      }
    }
  }

  let cleanRefImages;
  if (input && Array.isArray(input.referenceImages)) {
    cleanRefImages = input.referenceImages.map((list, shotIdx) => {
      if (!Array.isArray(list)) return [];
      // RT-09: NEVER silently slice(0, 3)! Block exceeding provider ref limit!
      if (list.length > MAX_PROVIDER_REFS) {
        throw new BridgeAppError(
          400,
          ERROR_CODES.UNSUPPORTED_REF_COUNT,
          `Shot index ${shotIdx} khai báo ${list.length} ảnh tham chiếu vượt giới hạn ${MAX_PROVIDER_REFS} của Flow (cấm tự cắt slice(0,3))`
        );
      }
      return list.map(fp => {
        const resolved = path.resolve(String(fp || ''));
        const rel = path.relative(ALLOWED_PROJECTS_ROOT, resolved);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          throw new BridgeAppError(400, 'REFERENCE_PATH_OUTSIDE_PROJECTS', 'referenceImage phải nằm trong thư mục PROJECTS của 1STUDIO: ' + fp);
        }
        if (!fs.existsSync(resolved)) {
          throw new BridgeAppError(400, 'REFERENCE_FILE_NOT_FOUND', 'Không tìm thấy file ảnh tham chiếu: ' + resolved);
        }
        return resolved;
      });
    });
  }

  const minDelay = 30;
  const delaySeconds = Number.isFinite(Number(input.delaySeconds))
    ? Math.max(minDelay, Number(input.delaySeconds))
    : undefined;
  const accountId = String(input.accountId || input.account_id || DEFAULT_ACCOUNT_ID).trim() || DEFAULT_ACCOUNT_ID;
  const rawProviderProj =
    input.providerProjectId ||
    input.provider_project_id ||
    (input.projectId && String(input.projectId).trim() !== 'default_project' ? input.projectId : null) ||
    null;
  const providerProjectId =
    rawProviderProj && String(rawProviderProj).trim() && String(rawProviderProj).trim() !== 'default_project'
      ? String(rawProviderProj).trim()
      : null;
  const projectId = String(input.projectId || input.project_id || providerProjectId || 'default_project').trim() || 'default_project';
  const labelPrefix = (input && input.labelPrefix) || (mode === 'image' ? 'ASSET' : 'SHOT');

  return {
    mode,
    aspectRatio: (input && input.aspectRatio) || '16:9',
    labelPrefix,
    labels: (input && Array.isArray(input.labels)) ? input.labels : undefined,
    referenceImages: cleanRefImages,
    projectId: String(projectId),
    providerProjectId: providerProjectId ? String(providerProjectId) : null,
    accountId,
    episodeId: input.episodeId || input.episode_id || null,
    model: input.model || (mode === 'image' ? 'nano-banana-2.1' : 'veo-3'),
    duration: input.duration ?? input.durationSec ?? null,
    preset: input.preset ?? null,
    prompts: prompts.map(p => p.trim()),
    delaySeconds,
    autoStart: !!input.autoStart,
    idempotencyKey: input.idempotencyKey || input.idempotency_key || null,
  };
}

function submitScenesBatch(input, { actor = 'api' } = {}) {
  const prepared = validateAndPrepareBatch(input);
  const { db, accountPolicy, assetService, jobService } = getRuntime();

  // RT-02: Shared account hold check enforced identically on BOTH HTTP & MCP!
  const hold = accountPolicy.getActiveHold(prepared.accountId);
  if (hold) {
    throw new BridgeAppError(
      429,
      ERROR_CODES.ACCOUNT_HELD,
      `CIRCUIT_BREAKER_HOLD (${hold.reason}) [${hold.status}] đến ${hold.expires_at} — chặn gửi mới cho account "${prepared.accountId}".`,
      { hold, retryable: hold.status === 'ACTIVE' }
    );
  }

  const nowIso = toIso();
  const payloadHash = sha256Hex(
    canonicalJson({
      mode: prepared.mode,
      aspectRatio: prepared.aspectRatio,
      projectId: prepared.projectId,
      providerProjectId: prepared.providerProjectId,
      accountId: prepared.accountId,
      model: prepared.model,
      duration: prepared.duration,
      preset: prepared.preset,
      prompts: prepared.prompts,
      labels: prepared.labels || null,
      referenceImages: prepared.referenceImages || null,
    })
  );

  // RT-04: Batch idempotency check
  if (prepared.idempotencyKey) {
    const existingBatch = db.queryOne('SELECT * FROM batches WHERE idempotency_key = ?', [String(prepared.idempotencyKey)]);
    if (existingBatch) {
      if (existingBatch.payload_hash === payloadHash) {
        const storedPayload = existingBatch.payload_json ? JSON.parse(existingBatch.payload_json) : {};
        return {
          ok: true,
          idempotent: true,
          id: existingBatch.batch_id,
          batch_id: existingBatch.batch_id,
          mode: existingBatch.mode || prepared.mode,
          projectId: existingBatch.provider_project_id || null,
          internalProjectId: existingBatch.project_id,
          providerProjectId: existingBatch.provider_project_id || null,
          accountId: existingBatch.account_id,
          jobIds: storedPayload.jobIds || [],
          requiredAssetsByShot: storedPayload.requiredAssetsByShot || [],
          batch: storedPayload,
        };
      }
      throw new BridgeAppError(
        409,
        ERROR_CODES.IDEMPOTENCY_CONFLICT,
        `Batch idempotencyKey "${prepared.idempotencyKey}" already exists with a different payload`,
        { existing_batch_id: existingBatch.batch_id, retryable: false }
      );
    }
  }

  // R2-CRIT-01: Register all referenceImages fail-closed BEFORE inserting batch/jobs so required_assets are never silently dropped!
  const requiredAssetsByShot = [];
  for (let i = 0; i < prepared.prompts.length; i += 1) {
    const shotRefPaths =
      Array.isArray(prepared.referenceImages) && Array.isArray(prepared.referenceImages[i])
        ? prepared.referenceImages[i]
        : [];
    const requiredAssets = [];
    for (const refPath of shotRefPaths) {
      const relNorm = path.relative(ALLOWED_PROJECTS_ROOT, refPath).replace(/\\/g, '/');
      const assetId = `ref_${sha256Hex(relNorm).slice(0, 16)}`;
      const ext = path.extname(refPath).toLowerCase();
      const mediaType =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : undefined;
      const reg = assetService.registerAssetVersion({
        asset_id: assetId,
        project_id: prepared.projectId,
        purpose: 'reference',
        filePath: refPath,
        relativePath: relNorm,
        filename: path.basename(refPath),
        media_type: mediaType,
        actor,
        now: nowIso,
      });
      if (!reg || !reg.ok || !reg.asset) {
        throw new BridgeAppError(
          (reg && reg.status) || 400,
          (reg && reg.code) || 'ASSET_REGISTRATION_FAILED',
          `Không thể đăng ký ảnh tham chiếu "${path.basename(refPath)}": ${(reg && reg.message) || 'unknown asset registration error'}`
        );
      }
      requiredAssets.push({
        asset_id: reg.asset.asset_id,
        asset_revision: Number(reg.asset.asset_revision),
        sha256: reg.asset.sha256,
        filename: path.basename(refPath),
        local_path: refPath,
      });
    }
    requiredAssetsByShot.push(requiredAssets);
  }

  const batchId = 'b' + Date.now() + '_' + crypto.randomUUID().slice(0, 6);
  const batchPayload = {
    id: batchId,
    batchId,
    mode: prepared.mode,
    aspectRatio: prepared.aspectRatio,
    labelPrefix: prepared.labelPrefix,
    labels: prepared.labels,
    referenceImages: prepared.referenceImages,
    projectId: prepared.providerProjectId || null,
    internalProjectId: prepared.projectId,
    providerProjectId: prepared.providerProjectId,
    accountId: prepared.accountId,
    episodeId: prepared.episodeId,
    prompts: prepared.prompts,
    delaySeconds: prepared.delaySeconds,
    autoStart: prepared.autoStart,
    idempotencyKey: prepared.idempotencyKey,
    createdAt: nowIso,
    jobIds: [],
    requiredAssetsByShot,
  };

  // Persist batch atomically in SQLite BEFORE creating jobs (RT-07)
  const batchTx = db.tx([
    db.buildEnsureAccountOp(prepared.accountId, nowIso),
    db.buildEnsureProjectOp(prepared.projectId, prepared.providerProjectId, prepared.accountId, prepared.episodeId, nowIso),
    {
      mode: 'run',
      sql: `
        INSERT INTO batches (
          batch_id, project_id, provider_project_id, account_id, episode_id,
          idempotency_key, payload_hash, mode, aspect_ratio, label_prefix,
          delay_seconds, auto_start, status, total_jobs, payload_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED', ?, ?, ?, ?)
      `,
      params: [
        batchId,
        prepared.projectId,
        prepared.providerProjectId,
        prepared.accountId,
        prepared.episodeId,
        prepared.idempotencyKey ? String(prepared.idempotencyKey) : null,
        payloadHash,
        prepared.mode,
        prepared.aspectRatio,
        prepared.labelPrefix,
        prepared.delaySeconds != null ? prepared.delaySeconds : null,
        prepared.autoStart ? 1 : 0,
        prepared.prompts.length,
        JSON.stringify(batchPayload),
        nowIso,
        nowIso,
      ],
    },
    db.buildLogEventOp({
      event_type: 'BATCH_ENQUEUED',
      entity_type: 'batch',
      entity_id: batchId,
      to_state: 'QUEUED',
      actor,
      reason: 'submit_scenes_batch',
      payload: {
        project_id: prepared.projectId,
        provider_project_id: prepared.providerProjectId,
        account_id: prepared.accountId,
        count: prepared.prompts.length,
        mode: prepared.mode,
      },
      now: nowIso,
    }).op,
  ]);
  if (!batchTx.ok) {
    throw new BridgeAppError(batchTx.status || 500, batchTx.code || ERROR_CODES.STORAGE_UNAVAILABLE, batchTx.message);
  }

  // Create durable generation_jobs rows bound to this batch (with fail-closed required_assets -> WAIT_ASSETS gating)
  const jobIds = [];
  for (let i = 0; i < prepared.prompts.length; i += 1) {
    const shotLabel =
      prepared.labels && prepared.labels[i]
        ? String(prepared.labels[i]).trim()
        : `${prepared.labelPrefix}_${String(i + 1).padStart(3, '0')}`;
    const shotIdem = prepared.idempotencyKey ? `${prepared.idempotencyKey}:${i}` : `${batchId}:${shotLabel}`;
    const requiredAssets = requiredAssetsByShot[i] || [];

    const createdJob = jobService.createJob({
      batch_id: batchId,
      project_id: prepared.projectId,
      provider_project_id: prepared.providerProjectId,
      episode_id: prepared.episodeId,
      shot_id: shotLabel,
      take_id: `${shotLabel}_TK01`,
      account_id: prepared.accountId,
      mode: prepared.mode,
      model: prepared.model,
      aspect_ratio: prepared.aspectRatio,
      duration: prepared.duration,
      preset: prepared.preset,
      label: shotLabel,
      prompt: prepared.prompts[i],
      required_assets: requiredAssets,
      idempotency_key: shotIdem,
      actor,
      now: nowIso,
    });
    if (!createdJob || !createdJob.ok || !createdJob.job) {
      throw new BridgeAppError(
        (createdJob && createdJob.status) || 500,
        (createdJob && createdJob.code) || 'JOB_CREATION_FAILED',
        `Không thể tạo generation_job cho ${shotLabel}: ${(createdJob && createdJob.message) || 'unknown error'}`
      );
    }
    jobIds.push(createdJob.job.job_id);
  }
  batchPayload.jobIds = jobIds;
  batchPayload.requiredAssetsByShot = requiredAssetsByShot;
  db.run('UPDATE batches SET payload_json = ?, updated_at = ? WHERE batch_id = ?', [
    JSON.stringify(batchPayload),
    nowIso,
    batchId,
  ]);

  console.error(
    `[flow-bridge] submitScenesBatch [${prepared.mode}] [acct:${prepared.accountId}]${prepared.providerProjectId ? ` [proj:${prepared.providerProjectId.slice(0, 8)}]` : ''}: ${prepared.prompts.length} mục (id ${batchId})`
  );

  return {
    ok: true,
    idempotent: false,
    id: batchId,
    batch_id: batchId,
    mode: prepared.mode,
    projectId: prepared.providerProjectId || undefined,
    internalProjectId: prepared.projectId,
    accountId: prepared.accountId,
    jobIds,
    requiredAssetsByShot,
    batch: batchPayload,
  };
}

function dispatchBridgeControl(input, { actor = 'api' } = {}) {
  const { accountPolicy, commandService, jobService } = getRuntime();
  const action = String((input && input.action) || '').trim();
  if (!VALID_COMMANDS.has(action)) {
    throw new BridgeAppError(400, 'INVALID_COMMAND_ACTION', 'action phải thuộc: ' + [...VALID_COMMANDS].join(' | '));
  }

  const args = (input && (input.args || input.payload)) || {};
  let targetAccountId =
    (input && (input.targetAccountId || input.target_account_id || input.accountId)) ||
    (args && (args.accountId || args.account_id)) ||
    null;
  const targetJobId = (args && (args.job_id || args.jobId)) || null;
  if (!targetAccountId && targetJobId) {
    const existingJob = jobService.getJob(targetJobId);
    if (existingJob && existingJob.account_id) {
      targetAccountId = existingJob.account_id;
    }
  }
  targetAccountId = String(targetAccountId || DEFAULT_ACCOUNT_ID).trim() || DEFAULT_ACCOUNT_ID;
  const targetProfileId = (input && (input.targetProfileId || input.target_profile_id || input.profileId)) || null;
  const targetProjectId =
    (input && (input.targetProjectId || input.target_project_id || input.projectId)) ||
    (args && (args.projectId || args.providerProjectId || args.provider_project_id)) ||
    null;

  // RT-02 / CRIT-03: Generation-triggering commands MUST respect shared account hold across HTTP & MCP!
  const HOLD_BLOCKED_ACTIONS = new Set(['start', 'retry_errors', 'submit_job']);
  if (HOLD_BLOCKED_ACTIONS.has(action)) {
    const hold = accountPolicy.getActiveHold(targetAccountId);
    if (hold) {
      throw new BridgeAppError(
        429,
        ERROR_CODES.ACCOUNT_HELD,
        `Account "${targetAccountId}" is held (${hold.status}: ${hold.reason}); command "${action}" blocked.`,
        { hold, retryable: hold.status === 'ACTIVE' }
      );
    }
  }

  const enq = commandService.enqueueCommand({
    action,
    target_profile_id: targetProfileId,
    target_account_id: targetAccountId,
    target_project_id: targetProjectId,
    payload: args,
    idempotency_key: (input && (input.idempotencyKey || input.idempotency_key)) || null,
    deadline_sec: (input && (input.deadlineSec || input.deadline_sec)) || 90,
    broadcast_sec: action === 'reload' ? 34 : null,
    actor,
  });

  if (!enq.ok) {
    throw new BridgeAppError(enq.status || 400, enq.code || 'COMMAND_ERROR', enq.message || 'enqueueCommand failed', enq);
  }

  console.error(`[flow-bridge] /command: ${action} (id ${enq.command.command_id})`);
  return { ok: true, idempotent: !!enq.idempotent, command: enq.command };
}

function getPendingBatchesFromDb() {
  const { db } = getRuntime();
  const rows = db.queryAll(`SELECT * FROM batches WHERE status = 'QUEUED' ORDER BY created_at ASC`);
  let defaultPending = null;
  const byProject = {};
  for (const r of rows) {
    let payload;
    try {
      payload = JSON.parse(r.payload_json || '{}');
    } catch {
      payload = {};
    }
    if (!payload.id) payload.id = r.batch_id;
    if (r.provider_project_id) {
      // Strict FIFO (ORDER BY created_at ASC): never clobber an older queued batch for the same project (MAJ-04 #5)
      if (!byProject[r.provider_project_id]) {
        byProject[r.provider_project_id] = payload;
      }
    } else if (!defaultPending) {
      defaultPending = payload;
    }
  }
  return { defaultPending, byProject };
}

function getBridgeStatus({ staleAfterSec = 90 } = {}) {
  const { db, accountPolicy, commandService, jobService } = getRuntime();
  const { defaultPending, byProject } = getPendingBatchesFromDb();
  const profiles = commandService.listProfiles({ staleAfterSec });
  const holds = accountPolicy.listHolds();
  const recentCommands = commandService.listRecentCommands(20);
  const jobs = jobService.listJobs({ limit: 50 });
  const statusCounts = {};
  for (const j of jobs) {
    statusCounts[j.status] = (statusCounts[j.status] || 0) + 1;
  }
  return {
    ok: true,
    contract_version: CONTRACT_VERSION,
    db_backend: db.backendInfo.backend,
    pending: defaultPending ? { id: defaultPending.id, count: (defaultPending.prompts || []).length } : null,
    pendingProjects: Object.keys(byProject),
    pendingCommand: recentCommands.find(c => c.status === 'PENDING' || c.status === 'RECEIVED') || null,
    extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null,
    lastAck,
    extensionState,
    profiles,
    holds,
    jobsSummary: { total: jobs.length, byStatus: statusCounts },
    corpus: { path: CORPUS_PATH, writtenThisSession: corpusWritten },
  };
}

function readBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new BridgeAppError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds limit'));
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function sendError(res, err) {
  if (err instanceof BridgeAppError) {
    res.statusCode = err.status || 400;
    res.end(
      JSON.stringify({
        ok: false,
        code: err.code,
        error: err.message,
        message: err.message,
        contract_version: CONTRACT_VERSION,
        ...(err.extra || {}),
      })
    );
    return;
  }
  if (err instanceof StorageUnavailableError || (err && err.code === ERROR_CODES.STORAGE_UNAVAILABLE)) {
    res.statusCode = 503;
    res.end(
      JSON.stringify({
        ok: false,
        code: ERROR_CODES.STORAGE_UNAVAILABLE,
        retryable: true,
        error: err.message,
        message: err.message,
        contract_version: CONTRACT_VERSION,
      })
    );
    return;
  }
  res.statusCode = 400;
  res.end(
    JSON.stringify({
      ok: false,
      code: (err && err.code) || 'BAD_REQUEST',
      error: (err && err.message) || 'Unknown error',
      message: (err && err.message) || 'Unknown error',
      contract_version: CONTRACT_VERSION,
    })
  );
}

// ===== HTTP Server =====
const server = http.createServer(async (req, res) => {
  const reqOrigin = String(req.headers.origin || '');
  if (reqOrigin && isOriginAllowed(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  } else if (reqOrigin) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'CORS_ORIGIN_FORBIDDEN', origin: reqOrigin }));
    return;
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Studio-Bridge-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const reqPathname = parsedUrl.pathname;

  if (PROTECTED_BRIDGE_PATHS.has(reqPathname) && !isBridgeTokenValid(req)) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'BRIDGE_AUTH_REQUIRED', hint: 'Missing or invalid X-Studio-Bridge-Token header' }));
    return;
  }

  try {
    // GET /health
    if (req.method === 'GET' && reqPathname === '/health') {
      res.end(JSON.stringify(getBridgeStatus()));
      return;
    }

    // GET /dashboard
    if (req.method === 'GET' && reqPathname === '/dashboard') {
      const { db, accountPolicy, commandService, jobService } = getRuntime();
      const jobs = jobService.listJobs({ limit: 100 });
      const byStatus = {};
      for (const j of jobs) byStatus[j.status] = (byStatus[j.status] || 0) + 1;
      const batches = db.queryAll('SELECT batch_id, project_id, provider_project_id, account_id, mode, status, total_jobs, created_at, acked_at FROM batches ORDER BY created_at DESC LIMIT 30');
      res.end(
        JSON.stringify({
          ok: true,
          contract_version: CONTRACT_VERSION,
          db_backend: db.backendInfo.backend,
          profiles: commandService.listProfiles(),
          holds: accountPolicy.listHolds({ includeCleared: parsedUrl.searchParams.get('includeCleared') === '1' }),
          jobs_summary: { total: jobs.length, by_status: byStatus },
          recent_jobs: jobs.slice(0, 30),
          recent_commands: commandService.listRecentCommands(30),
          batches,
        })
      );
      return;
    }

    // GET /pending
    if (req.method === 'GET' && reqPathname === '/pending') {
      lastPollAt = Date.now();
      const { accountPolicy, commandService } = getRuntime();
      const profileId = parsedUrl.searchParams.get('profileId') || null;
      const projectIdsParam = parsedUrl.searchParams.get('projectIds') || '';
      const projectIds = projectIdsParam ? projectIdsParam.split(',').map(s => s.trim()).filter(Boolean) : [];

      const { defaultPending, byProject } = getPendingBatchesFromDb();
      const payload = defaultPending ? { ...defaultPending } : { empty: true };
      if (Object.keys(byProject).length > 0) {
        payload.batchesByProject = byProject;
      }
      const cmd = commandService.getPendingCommandForProfile({ profile_id: profileId, project_ids: projectIds });
      if (cmd) {
        payload.command = {
          id: cmd.command_id,
          command_id: cmd.command_id,
          action: cmd.action,
          args: cmd.payload,
          target_profile_id: cmd.target_profile_id,
          target_project_id: cmd.target_project_id,
          target_account_id: cmd.target_account_id,
          deadline_at: cmd.deadline_at,
          createdAt: cmd.created_at,
          ...(cmd.broadcast_until ? { broadcastUntil: Date.parse(cmd.broadcast_until) } : {}),
        };
      }
      const activeHolds = accountPolicy.listHolds();
      if (activeHolds.length > 0) {
        payload.holds = activeHolds;
        payload.hold = activeHolds[0];
      }
      res.end(JSON.stringify(payload));
      return;
    }

    // GET /command/:id
    if (req.method === 'GET' && reqPathname.startsWith('/command/')) {
      const cmdId = decodeURIComponent(reqPathname.slice('/command/'.length));
      const { commandService } = getRuntime();
      const cmd = commandService.getCommand(cmdId);
      if (!cmd) {
        res.statusCode = 404;
        res.end(JSON.stringify({ ok: false, code: 'COMMAND_NOT_FOUND', error: `Command not found: ${cmdId}` }));
        return;
      }
      res.end(JSON.stringify({ ok: true, command: cmd }));
      return;
    }

    // GET /profiles
    if (req.method === 'GET' && reqPathname === '/profiles') {
      const staleAfterSec = Number(parsedUrl.searchParams.get('staleAfterSec') || '90');
      const { commandService } = getRuntime();
      res.end(JSON.stringify({ ok: true, profiles: commandService.listProfiles({ staleAfterSec }) }));
      return;
    }

    // GET /holds
    if (req.method === 'GET' && reqPathname === '/holds') {
      const accountId = parsedUrl.searchParams.get('accountId') || parsedUrl.searchParams.get('account_id') || null;
      const includeCleared = parsedUrl.searchParams.get('includeCleared') === '1';
      const { accountPolicy } = getRuntime();
      const holds = accountPolicy.listHolds({ account_id: accountId, includeCleared });
      res.end(JSON.stringify({ ok: true, account_id: accountId, holds, active_hold: holds.find(h => h.active) || null }));
      return;
    }

    // GET /jobs & GET /jobs/:id
    if (req.method === 'GET' && reqPathname === '/jobs') {
      const { jobService } = getRuntime();
      const jobs = jobService.listJobs({
        project_id: parsedUrl.searchParams.get('projectId') || null,
        account_id: parsedUrl.searchParams.get('accountId') || null,
        status: parsedUrl.searchParams.get('status') || null,
        limit: Number(parsedUrl.searchParams.get('limit') || '100'),
      });
      res.end(JSON.stringify({ ok: true, jobs }));
      return;
    }
    if (req.method === 'GET' && reqPathname.startsWith('/jobs/')) {
      const jobId = decodeURIComponent(reqPathname.slice('/jobs/'.length));
      const { jobService } = getRuntime();
      const job = jobService.getJob(jobId);
      if (!job) {
        res.statusCode = 404;
        res.end(JSON.stringify({ ok: false, code: 'JOB_NOT_FOUND', error: `Job not found: ${jobId}` }));
        return;
      }
      res.end(JSON.stringify({ ok: true, job }));
      return;
    }

    // GET /state
    if (req.method === 'GET' && reqPathname === '/state') {
      const { commandService } = getRuntime();
      const profiles = commandService.listProfiles();
      res.end(
        JSON.stringify({
          ...(extensionState || { connected: false, extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null }),
          profiles,
        })
      );
      return;
    }

    // GET /read-file
    if (req.method === 'GET' && reqPathname === '/read-file') {
      const reqPath = parsedUrl.searchParams.get('path') || '';
      const resolved = path.resolve(reqPath);
      const rel = path.relative(ALLOWED_PROJECTS_ROOT, resolved);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new BridgeAppError(400, 'PATH_OUTSIDE_PROJECTS', 'path phải nằm trong thư mục PROJECTS của 1STUDIO');
      }
      if (!fs.existsSync(resolved)) throw new BridgeAppError(400, 'FILE_NOT_FOUND', 'Không tìm thấy file: ' + resolved);
      const ext = path.extname(resolved).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
      const buf = fs.readFileSync(resolved);
      res.end(JSON.stringify({ ok: true, filename: path.basename(resolved), mime, bytes: buf.length, base64: buf.toString('base64') }));
      return;
    }

    // POST /download-url
    if (req.method === 'POST' && reqPathname === '/download-url') {
      const raw = await readBody(req);
      const data = JSON.parse(raw || '{}');
      const targetUrl = String(data.url || '').trim();
      if (!/^https:\/\//i.test(targetUrl)) throw new Error('url phải là https://');
      const parsedTargetUrl = new URL(targetUrl);
      if (!ALLOWED_DOWNLOAD_HOST_RE.test(parsedTargetUrl.hostname)) {
        throw new Error(`SSRF_HOST_BLOCKED: host "${parsedTargetUrl.hostname}" không thuộc allowlist media Google/Flow`);
      }
      const isImage = data.mediaKind === 'image' || /\.(png|jpe?g|webp)$/i.test(String(data.filename || ''));
      const safeName = path.basename(String(data.filename || (isImage ? `asset_${Date.now()}.png` : `clip_${Date.now()}.mp4`))).replace(/[^a-zA-Z0-9._-]/g, '_');
      const targetDir = resolveSafeSaveDir(data.saveDir);
      await fs.promises.mkdir(targetDir, { recursive: true });
      const outPath = path.join(targetDir, safeName);
      const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
      await new Promise((resolve, reject) => {
        execFile(
          'curl.exe',
          ['-4', '-f', '-s', '-S', '-L', '--max-time', '90', '-A', ua, '-H', 'Referer: https://flow.google.com/', '-o', outPath, targetUrl],
          { windowsHide: true },
          (err, _so, se) => {
            if (err) reject(new Error((se || err.message || 'curl failed').trim().slice(0, 200)));
            else resolve();
          }
        );
      });
      const st = await fs.promises.stat(outPath);
      const minSize = isImage ? 5000 : 20000;
      if (st.size < minSize) {
        await fs.promises.unlink(outPath).catch(() => {});
        throw new Error('File quá nhỏ (' + st.size + 'B)');
      }
      console.error(`[flow-bridge] /download-url (IPv4): ${safeName} (${st.size}B) -> ${outPath}`);
      res.end(JSON.stringify({ ok: true, filename: safeName, path: outPath, bytes: st.size, contentType: isImage ? 'image/png' : 'video/mp4' }));
      return;
    }

    // POST /save-media
    if (req.method === 'POST' && reqPathname === '/save-media') {
      const chunks = [];
      let total = 0;
      const MAX_BYTES = 150 * 1024 * 1024;
      await new Promise((resolve, reject) => {
        req.on('data', c => {
          total += c.length;
          if (total <= MAX_BYTES) chunks.push(c);
        });
        req.on('end', resolve);
        req.on('error', reject);
      });
      if (total > MAX_BYTES) throw new Error('File vượt giới hạn 150MB');
      const rawName = parsedUrl.searchParams.get('name') || `clip_${Date.now()}.mp4`;
      const reqSaveDir = parsedUrl.searchParams.get('saveDir') || '';
      const projectIdMeta = parsedUrl.searchParams.get('projectId') || null;
      const takeIdMeta = parsedUrl.searchParams.get('takeId') || null;
      if (process.env.FLOW_STRICT_SAVE_DIR === '1' && !reqSaveDir) {
        throw new Error('SAVE_DIR_REQUIRED: FLOW_STRICT_SAVE_DIR=1 yêu cầu chỉ rõ saveDir thuộc PROJECTS/ và projectId/takeId');
      }
      const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!safeName || safeName.startsWith('.')) throw new Error('Tên file không hợp lệ');
      const buf = Buffer.concat(chunks);
      if (!buf.length) throw new Error('Body rỗng');
      const targetDir = resolveSafeSaveDir(reqSaveDir);
      await fs.promises.mkdir(targetDir, { recursive: true });
      const outPath = path.join(targetDir, safeName);
      await fs.promises.writeFile(outPath, buf);
      console.error(`[flow-bridge] /save-media: ${safeName} (${buf.length} bytes) -> ${outPath}`);
      res.end(JSON.stringify({ ok: true, filename: safeName, path: outPath, bytes: buf.length, projectId: projectIdMeta, takeId: takeIdMeta }));
      return;
    }

    // JSON POST endpoints
    if (req.method === 'POST') {
      const raw = await readBody(req);
      const data = JSON.parse(raw || '{}');

      if (reqPathname === '/hold') {
        const { accountPolicy } = getRuntime();
        const acctId = String(data.account_id || data.accountId || DEFAULT_ACCOUNT_ID).trim() || DEFAULT_ACCOUNT_ID;
        const result = accountPolicy.setHold({
          account_id: acctId,
          scope: data.scope || 'account',
          reason: data.reason || 'UNUSUAL_ACTIVITY',
          duration_sec: data.duration_sec ?? data.durationSec ?? 3600,
          retry_after_sec: data.retry_after_sec ?? data.retryAfterSec ?? null,
          policy_version: data.policy_version || 'v3.1',
          actor: data.actor || 'extension',
        });
        if (!result.ok) throw new BridgeAppError(result.status || 400, result.code, result.message, result);
        console.error(`[flow-bridge] SHARED ACCOUNT HOLD [${acctId}] until ${result.hold.expires_at}: ${result.hold.reason}`);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/holds/clear' || reqPathname === '/clear-hold') {
        const { accountPolicy } = getRuntime();
        const acctId = String(data.account_id || data.accountId || DEFAULT_ACCOUNT_ID).trim() || DEFAULT_ACCOUNT_ID;
        const result = accountPolicy.clearHold({
          account_id: acctId,
          actor: data.actor,
          actor_role: data.actor_role || data.actorRole,
          reason: data.reason,
          evidence_ref: data.evidence_ref || data.evidenceRef,
          now: data.now || null,
        });
        if (!result.ok) throw new BridgeAppError(result.status || 400, result.code, result.message, result);
        console.error(`[flow-bridge] HOLD CLEARED [${acctId}] by ${data.actor} (${data.actor_role || data.actorRole})`);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/ack') {
        const { db, commandService } = getRuntime();
        const nowIso = toIso();
        const profileId = data.profileId || data.profile_id || null;
        if (data.id) {
          lastAck = data.id;
          db.run(
            `UPDATE batches SET status = 'RUNNING', acked_at = ?, acked_by_profile_id = ?, updated_at = ? WHERE batch_id = ? AND status = 'QUEUED'`,
            [nowIso, profileId ? String(profileId) : null, nowIso, String(data.id)]
          );
        }
        if (data.commandId || data.command_id) {
          commandService.ackCommand(data.commandId || data.command_id, profileId);
        }
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (reqPathname === '/command') {
        const result = dispatchBridgeControl(data, { actor: 'http' });
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/command-result') {
        const { commandService } = getRuntime();
        const result = commandService.recordCommandResult({
          command_id: data.command_id || data.commandId,
          profile_id: data.profile_id || data.profileId || null,
          status: data.status || 'SUCCEEDED',
          result: data.result !== undefined ? data.result : null,
          error_code: data.error_code || data.errorCode || null,
          error_message: data.error_message || data.errorMessage || null,
          evidence_ref: data.evidence_ref || data.evidenceRef || null,
        });
        if (!result.ok) throw new BridgeAppError(result.status || 400, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/heartbeat') {
        const { commandService } = getRuntime();
        const result = commandService.recordHeartbeat({
          profile_id: data.profile_id || data.profileId,
          account_id: data.account_id || data.accountId || DEFAULT_ACCOUNT_ID,
          label: data.label || '',
          worker_session_id: data.worker_session_id || data.workerSessionId || null,
          tab_id: data.tab_id ?? data.tabId ?? data.current_tab_id ?? null,
          project_id: data.project_id || data.projectId || data.current_project_id || null,
          provider_project_id: data.provider_project_id || data.providerProjectId || data.current_provider_project_id || null,
          extension_version: data.extension_version || data.extensionVersion || data.version || null,
          flow_tabs: data.flow_tabs || data.flowTabs || [],
          queue_summary: data.queue_summary || data.queueSummary || data.queue || null,
        });
        if (!result.ok) throw new BridgeAppError(result.status || 400, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/state') {
        const prevInspect = extensionState ? extensionState.lastInspect : null;
        const prevTabs = extensionState && Array.isArray(extensionState.flowTabs) ? extensionState.flowTabs : [];
        const hasTabs = Array.isArray(data.flowTabs) && data.flowTabs.length > 0;
        extensionState = {
          ...data,
          flowTabs: hasTabs ? data.flowTabs : prevTabs,
          lastInspect: data.lastInspect || prevInspect,
          receivedAt: new Date().toISOString(),
        };
        if (data.profileId || data.profile_id) {
          const { commandService } = getRuntime();
          commandService.recordHeartbeat({
            profile_id: data.profileId || data.profile_id,
            account_id: data.accountId || data.account_id || DEFAULT_ACCOUNT_ID,
            worker_session_id: data.workerSessionId || data.worker_session_id || null,
            tab_id: data.tabId ?? data.tab_id ?? null,
            project_id: data.projectId || data.project_id || null,
            provider_project_id: data.providerProjectId || data.provider_project_id || null,
            extension_version: data.version || null,
            flow_tabs: data.flowTabs || [],
            queue_summary: data.queue || null,
          });
        }
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (reqPathname === '/corpus') {
        if ('events' in data && !Array.isArray(data.events)) throw new Error('events phải là mảng');
        const events = Array.isArray(data.events) ? data.events : [data];
        if (!events.length || events.length > 1000) throw new Error('events phải là mảng 1..1000 phần tử');
        if (!events.some(ev => ev && typeof ev === 'object' && typeof ev.type === 'string')) {
          throw new Error('không có event hợp lệ nào (mỗi event cần trường type)');
        }
        const written = await appendCorpus(events);
        res.end(JSON.stringify({ ok: true, written, path: CORPUS_PATH }));
        return;
      }

      if (reqPathname === '/push') {
        const result = submitScenesBatch(data, { actor: 'http' });
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/jobs/claim-lease') {
        const { jobService } = getRuntime();
        const result = jobService.claimLease(data);
        if (!result.ok) throw new BridgeAppError(result.status || 409, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/jobs/submit-grant') {
        const { jobService } = getRuntime();
        const result = jobService.requestSubmitGrant(data);
        if (!result.ok) throw new BridgeAppError(result.status || 409, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/jobs/begin-submit') {
        const { jobService } = getRuntime();
        const result = jobService.beginSubmit(data);
        if (!result.ok) throw new BridgeAppError(result.status || 409, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/jobs/submit-result') {
        const { jobService } = getRuntime();
        const result = jobService.recordSubmitResult(data);
        if (!result.ok) throw new BridgeAppError(result.status || 409, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }

      if (reqPathname === '/jobs/reconcile') {
        const { reconcileService } = getRuntime();
        const result = data.decision
          ? reconcileService.resolveReviewRequired(data)
          : reconcileService.reconcileUnknownJob(data);
        if (!result.ok) throw new BridgeAppError(result.status || 409, result.code, result.message, result);
        res.end(JSON.stringify(result));
        return;
      }
    }

    res.statusCode = 404;
    res.end('{}');
  } catch (e) {
    sendError(res, e);
  }
});

// ===== MCP over stdio (calls EXACT same application service as HTTP — RT-11) =====
const send = obj => process.stdout.write(JSON.stringify(obj) + '\n');

const TOOLS = [
  {
    name: 'send_scenes_to_flow',
    description:
      'Gửi danh sách prompts sang Chrome extension "Claude to Flow" trên Google Flow (dùng chung lõi Film Core V3.1 với HTTP /push: hold theo account, idempotency, project routing, giới hạn ref).',
    inputSchema: {
      type: 'object',
      properties: {
        prompts: { type: 'array', items: { type: 'string' }, description: 'Danh sách prompt tiếng Anh' },
        labels: { type: 'array', items: { type: 'string' }, description: 'Nhãn tường minh từng shot (VD: SHOT_001..N)' },
        referenceImages: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'Ảnh tham chiếu Tiền kỳ theo từng shot (nằm trong PROJECTS/)' },
        projectId: { type: 'string', description: 'Flow projectId mục tiêu (chạy song song Dual-Profile)' },
        providerProjectId: { type: 'string', description: 'Mã project trên Google Flow (nếu khác projectId nội bộ)' },
        accountId: { type: 'string', description: 'Mã tài khoản nội bộ chia sẻ hạn mức và hold giữa các profile' },
        episodeId: { type: 'string', description: 'Mã tập phim (VD: BRUNO_EP01)' },
        idempotencyKey: { type: 'string', description: 'Khóa idempotency chống gửi trùng khi mất phản hồi' },
        model: { type: 'string', description: 'Model đích (VD: veo-3, nano-banana-2.1)' },
        duration: { type: 'number', description: 'Thời lượng clip (giây)' },
        preset: { type: 'string', description: 'Preset cấu hình' },
        mode: { type: 'string', enum: ['image', 'video'], description: 'image = Nano Banana 2.1 Tiền kỳ | video = Veo 3 (mặc định video)' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], description: 'Tỉ lệ khung hình (mặc định 16:9)' },
        labelPrefix: { type: 'string', description: 'Tiền tố nhãn (ASSET cho image, SHOT cho video)' },
        projectDir: { type: 'string', description: 'Đường dẫn thư mục dự án chứa preprod_lock.json & 6 Bộ Tài Sản (BẮT BUỘC khi mode=video)' },
        allowDraftT2v: { type: 'boolean', description: 'Chỉ bật true cho test kỹ thuật ngắn, CẤM bật khi sản xuất tập phim' },
        approvalId: { type: 'string', description: 'Mã Approval (Human Pin) cho chế độ MoneyGate/strictV3' },
        reservationId: { type: 'string', description: 'Mã MoneyGate reservationId cho chế độ strictV3' },
        strictV3: { type: 'boolean', description: 'Bật kiểm định SOP V3.0/V3.1 strict (yêu cầu Approval + MoneyGate reservation)' },
        delaySeconds: { type: 'number', description: 'Khoảng cách giây giữa 2 lần gửi (>= 30s)' },
        autoStart: { type: 'boolean', description: 'true = extension tự bấm ▶ Chạy ngay khi nhận' },
      },
      required: ['prompts'],
    },
  },
  {
    name: 'flow_bridge_status',
    description: 'Kiểm tra cầu nối Flow V3.1: danh sách profile & trạng thái stale, account holds, tiến độ jobs, command và batch đang chờ.',
    inputSchema: {
      type: 'object',
      properties: {
        staleAfterSec: { type: 'number', description: 'Ngưỡng giây đánh dấu profile stale (mặc định 90)' },
      },
    },
  },
  {
    name: 'flow_bridge_control',
    description: 'Điều khiển hàng đợi extension "Claude to Flow" từ xa qua bảng commands bền (truy vấn kết quả theo command_id).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: [...VALID_COMMANDS], description: 'Lệnh điều khiển hàng đợi/extension từ xa' },
        args: { type: 'object', description: 'Tham số bổ sung (VD: { projectId, files, mode, aspectRatio, saveDir })' },
        targetProfileId: { type: 'string', description: 'UUID profile đích' },
        targetAccountId: { type: 'string', description: 'Mã account đích (kiểm hold)' },
        targetProjectId: { type: 'string', description: 'Flow projectId đích' },
        idempotencyKey: { type: 'string', description: 'Khóa idempotency cho command' },
        deadlineSec: { type: 'number', description: 'Thời hạn giây trước khi TIMED_OUT (mặc định 90)' },
      },
      required: ['action'],
    },
  },
];

async function handleToolCall(name, args) {
  const headers = { 'Content-Type': 'application/json' };
  if (BRIDGE_AUTH_TOKEN) headers['X-Studio-Bridge-Token'] = BRIDGE_AUTH_TOKEN;

  if (name === 'send_scenes_to_flow') {
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/push`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || j.message || 'push lỗi');
      return JSON.stringify(j);
    }
    const result = submitScenesBatch(args, { actor: 'mcp' });
    return JSON.stringify(result);
  }

  if (name === 'flow_bridge_status') {
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/health`);
      return JSON.stringify(await r.json());
    }
    return JSON.stringify(getBridgeStatus({ staleAfterSec: args && args.staleAfterSec }));
  }

  if (name === 'flow_bridge_control') {
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/command`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args || {}),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || j.message || 'command lỗi');
      return JSON.stringify(j);
    }
    const result = dispatchBridgeControl(args || {}, { actor: 'mcp' });
    return JSON.stringify(result);
  }

  throw new Error('Tool không tồn tại: ' + name);
}

if (require.main === module) {
  server.on('error', e => {
    if (e.code === 'EADDRINUSE') {
      httpMode = 'client';
      console.error(`[flow-bridge] Port ${PORT} bận → forward tới instance đang chạy`);
    } else {
      console.error('[flow-bridge] HTTP lỗi:', e.message);
    }
  });
  server.listen(PORT, '127.0.0.1', () => {
    console.error(`[flow-bridge] HTTP V3.1 sẵn sàng: http://127.0.0.1:${PORT} (SQLite WAL: ${DB_PATH})`);
  });

  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async line => {
    line = line.trim();
    if (!line) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const { id, method, params } = msg;
    try {
      if (method === 'initialize') {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: (params && params.protocolVersion) || '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'flow-bridge', version: CONTRACT_VERSION },
          },
        });
      } else if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        // notification — no reply
      } else if (method === 'tools/list') {
        send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      } else if (method === 'tools/call') {
        const text = await handleToolCall(params.name, params.arguments || {});
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
      } else if (method === 'ping') {
        send({ jsonrpc: '2.0', id, result: {} });
      } else if (id !== undefined) {
        send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
      }
    } catch (e) {
      if (id !== undefined) {
        const errPayload = e instanceof BridgeAppError
          ? JSON.stringify({ ok: false, code: e.code, error: e.message, ...(e.extra || {}) })
          : 'Lỗi: ' + e.message;
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: errPayload }], isError: true } });
      }
    }
  });

  console.error('[flow-bridge] MCP stdio V3.1 sẵn sàng — tools: send_scenes_to_flow, flow_bridge_status, flow_bridge_control');
}

module.exports = {
  CONTRACT_VERSION,
  TOOLS,
  VALID_COMMANDS,
  getRuntime,
  submitScenesBatch,
  dispatchBridgeControl,
  getBridgeStatus,
  handleToolCall,
  BridgeAppError,
  server,
};
