#!/usr/bin/env node
/**
 * 1STUDIO Film Core V3.4 — Pure-Node SQLite Durable Pipeline Orchestrator
 * File: TOOLS/film-core/orchestrator/index.mjs
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO Docker/Temporal,
 * ZERO hardcoded drive paths, $0 offline-safe by design.
 *
 * Guarantees:
 *   1. Durable SQLite WAL (`002_pipeline_orchestrator.sql`) with atomic `BEGIN IMMEDIATE`
 *      CAS (`assert_sql` on `checkpoint_version` + `run_assert_changes` expected_changes=1)
 *      and append-only audit `events` on EVERY state transition.
 *   2. Exact checkpoint resume: `SUCCEEDED` steps are NEVER re-executed after crash/restart;
 *      `recoverInterruptedRuns()` safely transitions stuck `RUNNING` steps back to `PENDING`
 *      (or `FAILED` when `attempt_count >= max_attempts`) and logs `PIPELINE_CRASH_RECOVERED`.
 *   3. Fail-closed Anti-Bypass Guards:
 *      - Rejects `autoApprove`, `skipHumanPin`, `bypassHumanPin`, `allowAutoApprove`, `skipApproval`
 *        with `403 HUMAN_PIN_BYPASS_FORBIDDEN`.
 *      - Rejects `verifyArtifacts: false`, inline `policy` overrides, `skipReleaseGate`,
 *        `bypassReleaseGate`, `allowInlineHumanSession: true` with `403 POLICY_OVERRIDE_FORBIDDEN`.
 *      - `HUMAN_PIN_GATE`, `RELEASE_GATE`, and `RELEASE_FINALIZE` CANNOT be overridden via constructor `executors`!
 *      - `HUMAN_PIN_GATE` verifies out-of-band HMAC proofs from SQLite `approvals` via
 *        `resolveOutOfBandCliAuthContext`, requiring `actor_type === 'human'`,
 *        `auth_source === 'authenticated_human_session'`, `decision === 'APPROVED'`,
 *        non-null exact `episode_id`, exact `policy_hash`, and exact `subject_hash`!
 *   4. Three real offline presets wired directly into `TOOLS/film-core/*`:
 *      - `novel_to_film_offline`
 *      - `episode_postprod_qa`
 *      - `full_film_pipeline` ($0 offline-safe `GENERATION_DISPATCH_CHECK`)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import {
  importSourceWork,
  analyzeStoryGraph,
  planAdaptation,
  compileScreenplayAndShots,
} from '../adaptation/index.mjs';
import { compileEdl } from '../postprod/edl-compiler.mjs';
import { conformAndRenderLocal } from '../postprod/render.mjs';
import { exportNlePackage } from '../postprod/nle-export.mjs';
import { validateImageMedia, validateVideoMedia, sha256File } from '../postprod/media-validator.mjs';
import { runTechnicalQa, resolveOutOfBandCliAuthContext } from '../quality/cli.mjs';
import { evaluateReleaseGate } from '../quality/release-gate.mjs';
import { loadPolicyWithHash } from '../quality/evidence/provenance.mjs';
import { observeVideoFrames } from '../quality/vision/vision-observer.mjs';
import { evaluateCrossShotContinuity } from '../quality/checks/continuity.mjs';
import {
  evaluateCharacterCount,
  evaluatePropsAndTransform,
  evaluateDialogueAndVoice,
} from '../quality/checks/semantic.mjs';
import { EXIT_CODES, resolveConfig } from '../runtime/doctor.mjs';
import { computeCanonicalSha256, SHA256_HEX_RE } from '../contracts/index.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FILM_CORE_ROOT = path.resolve(__dirname, '..');
const TOOLS_ROOT = path.resolve(FILM_CORE_ROOT, '..');
const DEFAULT_STUDIO_ROOT = path.resolve(TOOLS_ROOT, '..');
const DEFAULT_MIGRATIONS_DIR = path.join(FILM_CORE_ROOT, 'migrations');
const DEFAULT_POLICY_PATH = path.join(FILM_CORE_ROOT, 'quality', 'policies', 'pilot-1080p-v1.json');
const AUDIO_ANALYZER_PY = path.join(FILM_CORE_ROOT, 'quality', 'audio', 'audio-analyzer.py');
const CONTACT_SHEET_PY = path.join(FILM_CORE_ROOT, 'quality', 'evidence', 'contact-sheet.py');

const {
  FilmCoreDb,
  ERROR_CODES,
  canonicalJson,
  sha256Hex,
  toIso,
} = require(path.join(FILM_CORE_ROOT, 'runtime', 'db.cjs'));
const { verifyPreprodGate } = require(path.join(TOOLS_ROOT, 'preprod-gate.cjs'));

export const PIPELINE_ORCHESTRATOR_VERSION = 'film-core-orchestrator/3.4.0';

export const PIPELINE_TYPES = Object.freeze([
  'novel_to_film_offline',
  'episode_postprod_qa',
  'full_film_pipeline',
]);

export const PIPELINE_STATUSES = Object.freeze([
  'QUEUED',
  'RUNNING',
  'PAUSED',
  'AWAITING_HUMAN_PIN',
  'BLOCKED',
  'FAILED',
  'COMPLETED',
  'CANCELLED',
]);

export const STEP_STATUSES = Object.freeze([
  'PENDING',
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'BLOCKED',
  'AWAITING_HUMAN_PIN',
  'SKIPPED',
  'CANCELLED',
]);

export const PIPELINE_STAGE_PRESETS = Object.freeze({
  novel_to_film_offline: Object.freeze([
    'SOURCE_IMPORT',
    'STORY_ANALYZE',
    'ADAPTATION_PLAN',
    'SCREENPLAY_COMPILE',
    'HUMAN_PIN_GATE',
    'RELEASE_FINALIZE',
  ]),
  episode_postprod_qa: Object.freeze([
    'PREPROD_GATE',
    'EDL_COMPILE',
    'RENDER_AND_NLE',
    'TECHNICAL_AND_MEDIA_QA',
    'HUMAN_PIN_GATE',
    'RELEASE_GATE',
  ]),
  full_film_pipeline: Object.freeze([
    'SOURCE_IMPORT',
    'STORY_ANALYZE',
    'ADAPTATION_PLAN',
    'SCREENPLAY_COMPILE',
    'PREPROD_GATE',
    'GENERATION_DISPATCH_CHECK',
    'EDL_COMPILE',
    'RENDER_AND_NLE',
    'TECHNICAL_AND_MEDIA_QA',
    'HUMAN_PIN_GATE',
    'RELEASE_GATE',
  ]),
});

const TERMINAL_RUN_STATUSES = Object.freeze(new Set(['COMPLETED', 'CANCELLED']));
const NON_OVERRIDABLE_SECURITY_STAGES = Object.freeze(
  new Set(['HUMAN_PIN_GATE', 'RELEASE_GATE', 'RELEASE_FINALIZE'])
);
const SAFE_PIPELINE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const EPISODE_RELEASE_GROUP_TYPES = Object.freeze(
  new Set(['screenplay', 'adaptation', 'master', 'release'])
);
const PATH_TRAVERSAL_SEGMENT_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/;
const TAKE_PATH_KEYS = Object.freeze([
  'artifact_path',
  'path',
  'file_path',
  'filePath',
  'local_path',
  'uri_or_path',
  'relative_path',
]);

const APPROVAL_EXTRA_COLUMNS = Object.freeze([
  { name: 'episode_id', definition: 'TEXT' },
  { name: 'policy_hash', definition: 'TEXT' },
  { name: 'session_id', definition: 'TEXT' },
  { name: 'hmac_proof', definition: 'TEXT' },
  { name: 'shot_id', definition: 'TEXT' },
  { name: 'scope', definition: 'TEXT' },
]);

const HUMAN_PIN_BYPASS_KEYS = Object.freeze(
  new Set([
    'autoApprove',
    'auto_approve',
    'skipHumanPin',
    'skip_human_pin',
    'bypassHumanPin',
    'bypass_human_pin',
    'allowAutoApprove',
    'allow_auto_approve',
    'skipApproval',
    'skip_approval',
  ])
);

const POLICY_OVERRIDE_TRUE_KEYS = Object.freeze(
  new Set([
    'skipReleaseGate',
    'skip_release_gate',
    'bypassReleaseGate',
    'bypass_release_gate',
    'allowInlineHumanSession',
    'allow_inline_human_session',
  ])
);

const POLICY_OVERRIDE_FALSE_KEYS = Object.freeze(
  new Set(['verifyArtifacts', 'verify_artifacts'])
);

const POLICY_OVERRIDE_OBJECT_KEYS = Object.freeze(
  new Set(['policy', 'policyOverride', 'policy_override'])
);

function safeJsonParse(raw, fallback = null) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function isSafePipelineIdentifier(val) {
  if (typeof val !== 'string') return false;
  if (!val || val.includes('\0') || val.includes('..') || val.includes('/') || val.includes('\\')) {
    return false;
  }
  return SAFE_PIPELINE_ID_RE.test(val);
}

function isPathInsideDir(rootDir, candidatePath, { allowEqual = false } = {}) {
  if (!rootDir || !candidatePath) return false;
  const absRoot = path.resolve(String(rootDir));
  const absCand = path.resolve(String(candidatePath));
  const rel = path.relative(absRoot, absCand);
  if (rel === '') return Boolean(allowEqual);
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || rel.startsWith('../')) return false;
  if (path.isAbsolute(rel)) return false;
  return true;
}

/**
 * Resolves the realpath of `targetPath` if it exists, or resolves the nearest
 * existing ancestor's realpath and re-joins the remaining non-existent tail.
 * Fails closed (returns null) on broken symlinks or unstatable path errors.
 */
function resolveRealOrAncestorPath(targetPath) {
  const abs = path.resolve(String(targetPath));
  const tail = [];
  let cur = abs;
  while (true) {
    let lstat = null;
    try {
      lstat = fs.lstatSync(cur);
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        lstat = null;
      } else {
        return null;
      }
    }
    if (lstat) {
      try {
        const realCur = fs.realpathSync(cur);
        return tail.length > 0 ? path.join(realCur, ...tail.reverse()) : realCur;
      } catch {
        return null;
      }
    }
    const parent = path.dirname(cur);
    if (parent === cur) {
      return abs;
    }
    tail.push(path.basename(cur));
    cur = parent;
  }
}

function isPathContainedInRoot(rootDir, candidatePath, { allowEqual = false } = {}) {
  if (!rootDir || !candidatePath) return false;
  const absRoot = path.resolve(String(rootDir));
  const absCand = path.resolve(String(candidatePath));
  if (!isPathInsideDir(absRoot, absCand, { allowEqual })) return false;
  const realRoot = resolveRealOrAncestorPath(absRoot);
  const realCand = resolveRealOrAncestorPath(absCand);
  if (!realRoot || !realCand) return false;
  return isPathInsideDir(realRoot, realCand, { allowEqual });
}

function isTruthyBypassFlagValue(val) {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'yes';
  }
  return false;
}

function isFalsyBypassFlagValue(val) {
  if (val === false || val === 0) return true;
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    return norm === 'false' || norm === '0' || norm === 'no';
  }
  return false;
}

function parseApprovalTimestampMs(ts) {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  const raw = String(ts).trim();
  if (!raw) return null;
  let normalized = raw.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(normalized)) {
    normalized += 'Z';
  } else {
    normalized = normalized.replace(/(\d{2}:\d{2}:\d{2})$/, '$1Z');
  }
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function isApprovalOrderGte(candidate, target) {
  if (candidate._epochMs !== null && target._epochMs !== null) {
    if (candidate._epochMs !== target._epochMs) {
      return candidate._epochMs > target._epochMs;
    }
    return candidate._rowid >= target._rowid;
  }
  return candidate._rowid >= target._rowid;
}

function computeApprovalGroupKey(row, targetEpisodeId) {
  const subjectType = String(row.subject_type || '').trim().toLowerCase();
  const scope = String(row.scope || '').trim().toLowerCase();
  const hash = String(row.subject_hash || '').trim().toLowerCase();
  const rowEpId =
    row.episode_id !== null && row.episode_id !== undefined && String(row.episode_id).trim()
      ? String(row.episode_id).trim()
      : String(targetEpisodeId || '').trim();

  if (subjectType === 'take' || (scope === 'take' && !EPISODE_RELEASE_GROUP_TYPES.has(subjectType))) {
    const takeId = String(row.subject_id || '').trim();
    return `take::${rowEpId}::${takeId}::${hash}`;
  }
  if (
    EPISODE_RELEASE_GROUP_TYPES.has(subjectType) ||
    scope === 'master' ||
    scope === 'screenplay' ||
    scope === 'release' ||
    scope === 'adaptation'
  ) {
    return `episode_release_group::${rowEpId}::${hash}`;
  }
  return `${subjectType || 'unknown'}::${rowEpId}::${String(row.subject_id || '').trim()}::${hash}`;
}

/**
 * Recursively scans untrusted input / opts objects for forbidden Human Pin bypass
 * or trusted release-policy / artifact-verification override flags (fail-closed).
 * Rejects booleans AND string/numeric coercions ('true'/'1'/'yes', 'false'/'0'/'no').
 */
function inspectForbiddenBypassFlags(value, pathPrefix = '', seen = new Set()) {
  if (!value || typeof value !== 'object') return null;
  if (seen.has(value)) return null;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = inspectForbiddenBypassFlags(value[i], `${pathPrefix}[${i}]`, seen);
      if (hit) return hit;
    }
    return null;
  }

  for (const [key, val] of Object.entries(value)) {
    const loc = pathPrefix ? `${pathPrefix}.${key}` : key;
    if (HUMAN_PIN_BYPASS_KEYS.has(key) && isTruthyBypassFlagValue(val)) {
      return {
        ok: false,
        status: 403,
        code: 'HUMAN_PIN_BYPASS_FORBIDDEN',
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        field: loc,
        message: `Forbidden Human Pin bypass flag "${loc}=${String(val)}" rejected fail-closed`,
      };
    }
    if (POLICY_OVERRIDE_FALSE_KEYS.has(key) && isFalsyBypassFlagValue(val)) {
      return {
        ok: false,
        status: 403,
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        field: loc,
        message: `Disabling artifact verification via "${loc}=${String(val)}" is forbidden`,
      };
    }
    if (POLICY_OVERRIDE_TRUE_KEYS.has(key) && isTruthyBypassFlagValue(val)) {
      return {
        ok: false,
        status: 403,
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        field: loc,
        message: `Policy/gate bypass flag "${loc}=${String(val)}" is forbidden`,
      };
    }
    if (POLICY_OVERRIDE_OBJECT_KEYS.has(key) && val !== undefined && val !== null) {
      return {
        ok: false,
        status: 403,
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        field: loc,
        message: `Inline policy override "${loc}" is forbidden; release policy is strictly server-pinned`,
      };
    }
    if (val && typeof val === 'object') {
      const nested = inspectForbiddenBypassFlags(val, loc, seen);
      if (nested) return nested;
    }
  }
  return null;
}

function hydrateRunRow(row) {
  if (!row) return null;
  return {
    run_id: row.run_id,
    project_id: row.project_id,
    episode_id: row.episode_id,
    pipeline_type: row.pipeline_type,
    idempotency_key: row.idempotency_key || null,
    status: row.status,
    current_stage: row.current_stage || null,
    stage_order: safeJsonParse(row.stage_order_json, []),
    input: safeJsonParse(row.input_json, {}),
    input_hash: row.input_hash,
    context: safeJsonParse(row.context_json, {}),
    checkpoint_version: Number(row.checkpoint_version || 1),
    pause_requested: Number(row.pause_requested || 0) === 1,
    last_error_code: row.last_error_code || null,
    last_error_message: row.last_error_message || null,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    finished_at: row.finished_at || null,
  };
}

function hydrateStepRow(row) {
  if (!row) return null;
  return {
    step_id: row.step_id,
    run_id: row.run_id,
    stage_index: Number(row.stage_index),
    stage_name: row.stage_name,
    status: row.status,
    attempt_count: Number(row.attempt_count || 0),
    max_attempts: Number(row.max_attempts || 3),
    idempotency_key: row.idempotency_key,
    input_hash: row.input_hash || null,
    output: safeJsonParse(row.output_json, null),
    output_hash: row.output_hash || null,
    verdict: row.verdict || null,
    error_code: row.error_code || null,
    error_message: row.error_message || null,
    started_at: row.started_at || null,
    finished_at: row.finished_at || null,
    updated_at: row.updated_at,
  };
}

function normalizeSelectedTakesMap(rawTakes) {
  const out = {};
  if (!rawTakes) return out;
  if (Array.isArray(rawTakes)) {
    for (const item of rawTakes) {
      if (!item || typeof item !== 'object') continue;
      const key = item.shot_id || item.take_id;
      if (key) out[String(key)] = { ...item };
    }
    return out;
  }
  if (typeof rawTakes === 'object') {
    for (const [k, v] of Object.entries(rawTakes)) {
      if (v && typeof v === 'object') out[String(k)] = { ...v };
    }
  }
  return out;
}

function resolveTakePath(take) {
  if (!take || typeof take !== 'object') return null;
  const raw =
    take.artifact_path ||
    take.path ||
    take.file_path ||
    take.filePath ||
    take.local_path ||
    take.uri_or_path ||
    take.relative_path ||
    null;
  if (!raw || typeof raw !== 'string' || !raw.trim()) return null;
  return path.resolve(raw.trim());
}

function runPythonJsonTool(pythonBin, scriptPath, args = [], timeoutMs = 180000) {
  const res = spawnSync(pythonBin, ['-B', scriptPath, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (res.error) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: res.error.code === 'ETIMEDOUT' ? 'DETECTOR_TIMEOUT' : 'DETECTOR_EXEC_FAILED',
      reason: res.error.message,
    };
  }
  const stdout = String(res.stdout || '').trim();
  if (!stdout) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'DETECTOR_EMPTY_OUTPUT',
      reason: String(res.stderr || `Empty stdout from ${path.basename(scriptPath)} (exit ${res.status})`).slice(0, 400),
    };
  }
  try {
    const parsed = JSON.parse(stdout);
    return parsed;
  } catch (err) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'DETECTOR_INVALID_JSON',
      reason: `Invalid JSON from ${path.basename(scriptPath)}: ${err.message}`,
    };
  }
}

export class PipelineOrchestrator {
  constructor({
    db = null,
    dbPath = null,
    migrationsDir = DEFAULT_MIGRATIONS_DIR,
    hmacSecret = null,
    policyPath = DEFAULT_POLICY_PATH,
    studioRoot = DEFAULT_STUDIO_ROOT,
    workRoot = null,
    allowedRoots = null,
    sandboxPaths = false,
    config = null,
    executors = null,
    env = process.env,
  } = {}) {
    if (db) {
      this.db = db;
    } else if (dbPath) {
      this.db = FilmCoreDb.open({ dbPath, migrationsDir });
    } else {
      throw new Error('PipelineOrchestrator requires a FilmCoreDb instance (`db`) or `dbPath`');
    }

    this.migrationsDir = migrationsDir ? path.resolve(String(migrationsDir)) : DEFAULT_MIGRATIONS_DIR;
    this.policyPath = path.resolve(String(policyPath || DEFAULT_POLICY_PATH));
    this.studioRoot = path.resolve(String(studioRoot || DEFAULT_STUDIO_ROOT));
    this.workRoot = workRoot
      ? path.resolve(String(workRoot))
      : path.join(os.tmpdir(), '1studio-pipeline-runs');

    // Optional strict path sandbox (auto-enabled when allowedRoots is passed or sandboxPaths === true)
    const hasExplicitAllowedRoots = Array.isArray(allowedRoots);
    this.sandboxPaths = Boolean(sandboxPaths) || hasExplicitAllowedRoots;
    if (hasExplicitAllowedRoots) {
      this.allowedRoots = allowedRoots
        .filter((r) => typeof r === 'string' && r.trim().length > 0)
        .map((r) => path.resolve(r.trim()));
    } else if (this.sandboxPaths) {
      this.allowedRoots = [this.workRoot];
    } else {
      this.allowedRoots = null;
    }

    this.env = env || process.env;
    this.config = config || null;

    // Out-of-band HMAC secret ONLY from constructor or host environment (NEVER from pipeline input JSON!)
    const rawSecret = hmacSecret !== null && hmacSecret !== undefined
      ? String(hmacSecret)
      : (this.env && this.env.FILM_HUMAN_AUTH_HMAC_SECRET ? String(this.env.FILM_HUMAN_AUTH_HMAC_SECRET) : null);
    this.hmacSecret = rawSecret && rawSecret.length >= 16 ? rawSecret : null;

    // Optional custom executors for non-security stages only; HUMAN_PIN_GATE, RELEASE_GATE & RELEASE_FINALIZE are non-overridable!
    this.customExecutors = {};
    if (executors && typeof executors === 'object') {
      for (const [stageName, fn] of Object.entries(executors)) {
        const normalizedStage = String(stageName || '').trim().toUpperCase();
        if (NON_OVERRIDABLE_SECURITY_STAGES.has(stageName) || NON_OVERRIDABLE_SECURITY_STAGES.has(normalizedStage)) {
          throw new Error(`Security gate stage "${stageName}" cannot be overridden via executors`);
        }
        if (typeof fn === 'function') {
          this.customExecutors[stageName] = fn;
        }
      }
    }

    this._ensureSchemaReady();
  }

  _ensureSchemaReady() {
    const tables = this.db.queryAll(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('pipeline_runs', 'pipeline_steps', 'approvals')",
      []
    );
    const presentTables = new Set(tables.map((r) => r.name));
    if (!presentTables.has('pipeline_runs') || !presentTables.has('pipeline_steps')) {
      if (typeof this.db.migrate === 'function') {
        this.db.migrate();
      }
    }

    // Safely ensure V3.3/V3.4 approval binding columns exist on standalone SQLite DBs without touching 001_runtime.sql
    const infoRows = this.db.queryAll('PRAGMA table_info("approvals")', []);
    if (infoRows.length > 0) {
      const presentCols = new Set(infoRows.map((r) => r.name));
      const alterOps = [];
      for (const col of APPROVAL_EXTRA_COLUMNS) {
        if (!presentCols.has(col.name)) {
          alterOps.push({
            mode: 'run',
            sql: `ALTER TABLE "approvals" ADD COLUMN "${col.name}" ${col.definition}`,
            params: [],
          });
        }
      }
      if (alterOps.length > 0) {
        const res = this.db.tx(alterOps);
        if (!res.ok) {
          const err = new Error(res.message || 'Failed to ensure approval binding columns');
          err.code = res.code || 'SCHEMA_INIT_FAILED';
          throw err;
        }
      }
    }
  }

  _loadTrustedPolicy() {
    return loadPolicyWithHash(this.policyPath);
  }

  _getResolvedConfig() {
    return this.config || resolveConfig().config;
  }

  _pathViolation(field, message) {
    return {
      ok: false,
      status: 403,
      code: 'PIPELINE_PATH_FORBIDDEN',
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      field,
      message,
    };
  }

  /**
   * Validates a single filesystem path string against null bytes, `..` traversal,
   * broken/escaping symlinks, and (when `this.sandboxPaths` is enabled) containment
   * inside `this.allowedRoots`.
   */
  _validatePathValue(rawPath, { field, isDir = false, relativeBase = null, requireInsideWorkRootIfRelative = false } = {}) {
    if (rawPath === null || rawPath === undefined || rawPath === '') return { ok: true, resolved: null };
    if (typeof rawPath !== 'string') {
      return this._pathViolation(field, `Path field "${field}" must be a string`);
    }
    if (rawPath.includes('\0')) {
      return this._pathViolation(field, `Null byte forbidden in path field "${field}"`);
    }
    const trimmed = rawPath.trim();
    if (!trimmed) return { ok: true, resolved: null };
    if (PATH_TRAVERSAL_SEGMENT_RE.test(trimmed)) {
      return this._pathViolation(field, `Path traversal segment ".." is forbidden in "${field}"`);
    }

    const isAbs = path.isAbsolute(trimmed);
    const resolved = isAbs
      ? path.resolve(trimmed)
      : (relativeBase ? path.resolve(relativeBase, trimmed) : path.resolve(trimmed));

    const realTarget = resolveRealOrAncestorPath(resolved);
    if (!realTarget) {
      return this._pathViolation(field, `Cannot verify real filesystem path for "${field}" (possible broken symlink escape)`);
    }

    if (!isAbs && requireInsideWorkRootIfRelative) {
      if (!isPathContainedInRoot(this.workRoot, resolved, { allowEqual: false })) {
        return this._pathViolation(field, `Relative directory "${field}" escapes pipeline workRoot sandbox`);
      }
    }

    if (this.sandboxPaths) {
      const roots = Array.isArray(this.allowedRoots) ? this.allowedRoots : [];
      const insideAny = roots.some((root) => isPathContainedInRoot(root, resolved, { allowEqual: isDir }));
      if (!insideAny) {
        return this._pathViolation(
          field,
          `Path "${field}" escapes allowed pipeline sandbox roots`
        );
      }
    } else if (isPathInsideDir(this.workRoot, resolved, { allowEqual: isDir })) {
      // Defense-in-depth: if path appears inside workRoot, verify realpath does not symlink-escape workRoot
      if (!isPathContainedInRoot(this.workRoot, resolved, { allowEqual: isDir })) {
        return this._pathViolation(
          field,
          `Path "${field}" escapes workRoot via symlink or junction`
        );
      }
    }

    return { ok: true, resolved };
  }

  /**
   * Resolves a run-scoped work directory under `this.workRoot` and enforces strict
   * containment (both `path.resolve` and `realpathSync` / nearest ancestor) so neither
   * `run.run_id` nor symlinks can escape `this.workRoot`.
   */
  _resolveSandboxedRunWorkDir(runId, ...subSegments) {
    if (!isSafePipelineIdentifier(String(runId || ''))) {
      return this._pathViolation('run_id', `Unsafe run_id "${String(runId || '').slice(0, 64)}" cannot be used in work directory path`);
    }
    for (const seg of subSegments) {
      if (typeof seg !== 'string' || seg.includes('\0') || PATH_TRAVERSAL_SEGMENT_RE.test(seg)) {
        return this._pathViolation('workDir', `Unsafe path segment in run work directory`);
      }
    }
    const candidate = path.resolve(this.workRoot, String(runId), ...subSegments);
    if (!isPathContainedInRoot(this.workRoot, candidate, { allowEqual: false })) {
      return this._pathViolation('workDir', `Computed run work directory escapes workRoot sandbox`);
    }
    return { ok: true, resolved: candidate };
  }

  /**
   * Validates ALL path-bearing fields in pipeline `input` fail-closed before DB insert or stage execution.
   */
  _validateInputPaths(input, { runId = null } = {}) {
    if (!isPlainObject(input)) return null;

    const runWorkBase =
      runId && isSafePipelineIdentifier(String(runId))
        ? path.resolve(this.workRoot, String(runId))
        : this.workRoot;

    const dirFields = [
      ['projectDir', false],
      ['project_dir', false],
      ['outputDir', true],
      ['output_dir', true],
      ['workDir', true],
      ['work_dir', true],
    ];
    for (const [key, isRunDir] of dirFields) {
      if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== null && input[key] !== undefined && input[key] !== '') {
        const chk = this._validatePathValue(input[key], {
          field: `input.${key}`,
          isDir: true,
          relativeBase: isRunDir ? runWorkBase : null,
          requireInsideWorkRootIfRelative: isRunDir,
        });
        if (!chk.ok) return chk;
      }
    }

    const fileFields = [
      'sourceFilePath',
      'source_file_path',
      'filePath',
      'file_path',
      'manifestPath',
      'manifest_path',
      'edlPath',
      'edl_path',
    ];
    for (const key of fileFields) {
      if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== null && input[key] !== undefined && input[key] !== '') {
        const chk = this._validatePathValue(input[key], { field: `input.${key}`, isDir: false });
        if (!chk.ok) return chk;
      }
    }

    // referenceImages / reference_images
    for (const refKey of ['referenceImages', 'reference_images']) {
      const refs = input[refKey];
      if (Array.isArray(refs)) {
        for (let i = 0; i < refs.length; i += 1) {
          const item = refs[i];
          if (typeof item === 'string') {
            const chk = this._validatePathValue(item, { field: `input.${refKey}[${i}]`, isDir: false });
            if (!chk.ok) return chk;
          } else if (isPlainObject(item)) {
            for (const pk of TAKE_PATH_KEYS) {
              if (item[pk] !== null && item[pk] !== undefined && item[pk] !== '') {
                const chk = this._validatePathValue(item[pk], { field: `input.${refKey}[${i}].${pk}`, isDir: false });
                if (!chk.ok) return chk;
              }
            }
          }
        }
      }
    }

    // selectedTakesMap / selected_takes_map / selectedTakes / selected_takes
    for (const tkKey of ['selectedTakesMap', 'selected_takes_map', 'selectedTakes', 'selected_takes']) {
      const rawTakes = input[tkKey];
      if (!rawTakes) continue;
      const entries = Array.isArray(rawTakes)
        ? rawTakes.map((v, i) => [String(i), v])
        : (typeof rawTakes === 'object' ? Object.entries(rawTakes) : []);
      for (const [k, take] of entries) {
        if (typeof take === 'string') {
          const chk = this._validatePathValue(take, { field: `input.${tkKey}[${k}]`, isDir: false });
          if (!chk.ok) return chk;
        } else if (take && typeof take === 'object') {
          for (const pk of TAKE_PATH_KEYS) {
            if (take[pk] !== null && take[pk] !== undefined && take[pk] !== '') {
              const chk = this._validatePathValue(take[pk], { field: `input.${tkKey}[${k}].${pk}`, isDir: false });
              if (!chk.ok) return chk;
            }
          }
        }
      }
    }

    // audioStems / audio_stems
    for (const stemKey of ['audioStems', 'audio_stems']) {
      const stems = input[stemKey];
      if (!stems) continue;
      const entries = Array.isArray(stems)
        ? stems.map((v, i) => [String(i), v])
        : (typeof stems === 'object' ? Object.entries(stems) : []);
      for (const [k, stem] of entries) {
        if (typeof stem === 'string') {
          const chk = this._validatePathValue(stem, { field: `input.${stemKey}.${k}`, isDir: false });
          if (!chk.ok) return chk;
        } else if (stem && typeof stem === 'object') {
          for (const pk of TAKE_PATH_KEYS) {
            if (stem[pk] !== null && stem[pk] !== undefined && stem[pk] !== '') {
              const chk = this._validatePathValue(stem[pk], { field: `input.${stemKey}.${k}.${pk}`, isDir: false });
              if (!chk.ok) return chk;
            }
          }
        }
      }
    }

    // episodeManifest / episode_manifest
    const relBase = input.projectDir || input.project_dir || input.outputDir || input.output_dir || null;
    for (const manKey of ['episodeManifest', 'episode_manifest']) {
      const man = input[manKey];
      if (!isPlainObject(man)) continue;
      for (const mk of ['manifest_path', 'base_dir', 'project_dir', 'output_dir']) {
        if (man[mk] !== null && man[mk] !== undefined && man[mk] !== '') {
          const chk = this._validatePathValue(man[mk], {
            field: `input.${manKey}.${mk}`,
            isDir: mk !== 'manifest_path',
          });
          if (!chk.ok) return chk;
        }
      }
      if (Array.isArray(man.shots)) {
        for (let i = 0; i < man.shots.length; i += 1) {
          const shot = man.shots[i];
          if (!shot || typeof shot !== 'object') continue;
          for (const pk of TAKE_PATH_KEYS) {
            if (shot[pk] !== null && shot[pk] !== undefined && shot[pk] !== '') {
              const chk = this._validatePathValue(shot[pk], {
                field: `input.${manKey}.shots[${i}].${pk}`,
                isDir: false,
                relativeBase: pk === 'relative_path' && relBase ? path.resolve(String(relBase)) : null,
              });
              if (!chk.ok) return chk;
            }
          }
          if (isPlainObject(shot.selected_take)) {
            for (const pk of TAKE_PATH_KEYS) {
              if (shot.selected_take[pk] !== null && shot.selected_take[pk] !== undefined && shot.selected_take[pk] !== '') {
                const chk = this._validatePathValue(shot.selected_take[pk], {
                  field: `input.${manKey}.shots[${i}].selected_take.${pk}`,
                  isDir: false,
                  relativeBase: pk === 'relative_path' && relBase ? path.resolve(String(relBase)) : null,
                });
                if (!chk.ok) return chk;
              }
            }
          }
        }
      }
    }

    return null;
  }

  /**
   * 1. Create a durable pipeline run (idempotent by idempotency_key + input_hash, atomic BEGIN IMMEDIATE).
   */
  createPipelineRun({
    run_id = null,
    project_id,
    episode_id,
    pipeline_type,
    idempotency_key = null,
    input = {},
    max_attempts = 3,
    actor = 'film-core-orchestrator',
    now = null,
  } = {}) {
    if (project_id === null || project_id === undefined || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    if (typeof project_id !== 'string' || !isSafePipelineIdentifier(project_id)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PIPELINE_IDENTIFIER',
        field: 'project_id',
        message: `Invalid project_id "${String(project_id).slice(0, 64)}": must match ${SAFE_PIPELINE_ID_RE} and contain no path traversal`,
      };
    }
    if (episode_id === null || episode_id === undefined || !String(episode_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_EPISODE_ID', message: 'episode_id is required' };
    }
    if (typeof episode_id !== 'string' || !isSafePipelineIdentifier(episode_id)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PIPELINE_IDENTIFIER',
        field: 'episode_id',
        message: `Invalid episode_id "${String(episode_id).slice(0, 64)}": must match ${SAFE_PIPELINE_ID_RE} and contain no path traversal`,
      };
    }
    if (run_id !== null && run_id !== undefined && run_id !== '') {
      if (typeof run_id !== 'string' || !isSafePipelineIdentifier(run_id)) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_PIPELINE_IDENTIFIER',
          field: 'run_id',
          message: `Invalid run_id "${String(run_id).slice(0, 64)}": must match ${SAFE_PIPELINE_ID_RE} and contain no path traversal`,
        };
      }
    }
    const cleanType = String(pipeline_type || '').trim();
    if (!PIPELINE_TYPES.includes(cleanType)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PIPELINE_TYPE',
        message: `Unsupported pipeline_type "${pipeline_type}"; allowed: ${PIPELINE_TYPES.join(', ')}`,
      };
    }
    if (!isPlainObject(input)) {
      return { ok: false, status: 400, code: 'INVALID_PIPELINE_INPUT', message: 'input must be a plain object' };
    }

    // Fail-closed Anti-Bypass & Path Sandbox Guards BEFORE any DB write!
    const bypassViolation = inspectForbiddenBypassFlags(input, 'input');
    if (bypassViolation) return bypassViolation;

    const cleanProjectId = project_id;
    const cleanEpisodeId = episode_id;
    const tentativeRunId = run_id !== null && run_id !== undefined && run_id !== ''
      ? run_id
      : `prun_${crypto.randomUUID()}`;

    const runDirCheck = this._resolveSandboxedRunWorkDir(tentativeRunId);
    if (!runDirCheck.ok) return runDirCheck;

    const pathViolation = this._validateInputPaths(input, { runId: tentativeRunId });
    if (pathViolation) return pathViolation;
    const cleanIdemKey =
      idempotency_key !== null && idempotency_key !== undefined && String(idempotency_key).trim()
        ? String(idempotency_key).trim()
        : null;
    const cleanMaxAttempts = Math.max(1, Number.isInteger(Number(max_attempts)) ? Number(max_attempts) : 3);
    const stageOrder = [...PIPELINE_STAGE_PRESETS[cleanType]];

    const inputHash = sha256Hex(
      canonicalJson({
        project_id: cleanProjectId,
        episode_id: cleanEpisodeId,
        pipeline_type: cleanType,
        input,
      })
    );

    const resolveIdempotentExisting = (existingRow) => {
      if (existingRow.input_hash !== inputHash) {
        return {
          ok: false,
          status: 409,
          code: ERROR_CODES.IDEMPOTENCY_CONFLICT,
          message: `idempotency_key "${cleanIdemKey}" already bound to a different pipeline input payload`,
          existing_run_id: existingRow.run_id,
        };
      }
      const hydrated = this.getPipelineRun(existingRow.run_id);
      return {
        ok: true,
        idempotent: true,
        created: false,
        run: hydrated.run,
        steps: hydrated.steps,
      };
    };

    if (cleanIdemKey) {
      const existing = this.db.queryOne('SELECT * FROM pipeline_runs WHERE idempotency_key = ?', [cleanIdemKey]);
      if (existing) return resolveIdempotentExisting(existing);
    }

    const newRunId = tentativeRunId;
    const nowIso = toIso(now);
    const inputJson = JSON.stringify(input);
    const stageOrderJson = JSON.stringify(stageOrder);

    const stepOps = stageOrder.map((stageName, idx) => ({
      mode: 'run',
      sql: `
        INSERT INTO pipeline_steps (
          step_id, run_id, stage_index, stage_name, status,
          attempt_count, max_attempts, idempotency_key,
          input_hash, output_json, output_hash, verdict,
          error_code, error_message, started_at, finished_at, updated_at
        ) VALUES (?, ?, ?, ?, 'PENDING', 0, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?)
      `,
      params: [
        `pstep_${crypto.randomUUID()}`,
        newRunId,
        idx,
        stageName,
        cleanMaxAttempts,
        `${newRunId}:${stageName}`,
        nowIso,
      ],
    }));

    const ev = this.db.buildLogEventOp({
      event_type: 'PIPELINE_RUN_CREATED',
      entity_type: 'pipeline_run',
      entity_id: newRunId,
      from_state: null,
      to_state: 'QUEUED',
      actor,
      reason: `create_pipeline_run:${cleanType}`,
      revision: 1,
      payload: {
        project_id: cleanProjectId,
        episode_id: cleanEpisodeId,
        pipeline_type: cleanType,
        idempotency_key: cleanIdemKey,
        input_hash: inputHash,
        stage_order: stageOrder,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO pipeline_runs (
            run_id, project_id, episode_id, pipeline_type, idempotency_key,
            status, current_stage, stage_order_json, input_json, input_hash,
            context_json, checkpoint_version, pause_requested,
            last_error_code, last_error_message, created_by,
            created_at, updated_at, finished_at
          ) VALUES (?, ?, ?, ?, ?, 'QUEUED', ?, ?, ?, ?, '{}', 1, 0, NULL, NULL, ?, ?, ?, NULL)
        `,
        params: [
          newRunId,
          cleanProjectId,
          cleanEpisodeId,
          cleanType,
          cleanIdemKey,
          stageOrder[0] || null,
          stageOrderJson,
          inputJson,
          inputHash,
          String(actor || 'film-core-orchestrator'),
          nowIso,
          nowIso,
        ],
      },
      ...stepOps,
      ev.op,
    ]);

    if (!txRes.ok) {
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION' && cleanIdemKey) {
        const raced = this.db.queryOne('SELECT * FROM pipeline_runs WHERE idempotency_key = ?', [cleanIdemKey]);
        if (raced) return resolveIdempotentExisting(raced);
      }
      return {
        ok: false,
        status: txRes.status || 500,
        code: txRes.code || ERROR_CODES.STORAGE_UNAVAILABLE,
        message: txRes.message || 'Failed to create pipeline run',
      };
    }

    const loaded = this.getPipelineRun(newRunId);
    return {
      ok: true,
      idempotent: false,
      created: true,
      run: loaded.run,
      steps: loaded.steps,
      event_id: ev.event_id,
    };
  }

  /**
   * 2. Fetch durable pipeline run, ordered steps & audit event history.
   */
  getPipelineRun(runId) {
    if (!runId || !String(runId).trim()) return null;
    const cleanId = String(runId).trim();
    const res = this.db.tx(
      [
        { mode: 'one', sql: 'SELECT * FROM pipeline_runs WHERE run_id = ?', params: [cleanId] },
        {
          mode: 'all',
          sql: 'SELECT * FROM pipeline_steps WHERE run_id = ? ORDER BY stage_index ASC',
          params: [cleanId],
        },
        {
          mode: 'all',
          sql: `SELECT * FROM events WHERE entity_type = 'pipeline_run' AND entity_id = ? ORDER BY ts ASC, rowid ASC`,
          params: [cleanId],
        },
      ],
      { readOnly: true }
    );
    if (!res.ok || !res.results[0]) return null;
    const run = hydrateRunRow(res.results[0]);
    const steps = (res.results[1] || []).map(hydrateStepRow);
    const events = (res.results[2] || []).map((ev) => ({
      ...ev,
      payload: safeJsonParse(ev.payload_json, {}),
    }));
    return { run, steps, events };
  }

  /**
   * 3. List durable pipeline runs with optional filtering by project/episode/status/type.
   */
  listPipelineRuns({
    project_id = null,
    episode_id = null,
    status = null,
    pipeline_type = null,
    limit = 50,
  } = {}) {
    const clauses = [];
    const params = [];
    if (project_id) {
      clauses.push('r.project_id = ?');
      params.push(String(project_id).trim());
    }
    if (episode_id) {
      clauses.push('r.episode_id = ?');
      params.push(String(episode_id).trim());
    }
    if (status) {
      clauses.push('r.status = ?');
      params.push(String(status).trim().toUpperCase());
    }
    if (pipeline_type) {
      clauses.push('r.pipeline_type = ?');
      params.push(String(pipeline_type).trim());
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const cleanLimit = Math.max(1, Math.min(500, Number(limit) || 50));
    params.push(cleanLimit);

    const rows = this.db.queryAll(
      `SELECT r.*,
        (SELECT COUNT(*) FROM pipeline_steps s WHERE s.run_id = r.run_id) AS total_steps,
        (SELECT COUNT(*) FROM pipeline_steps s WHERE s.run_id = r.run_id AND s.status = 'SUCCEEDED') AS completed_steps
       FROM pipeline_runs r
       ${whereSql}
       ORDER BY r.updated_at DESC, r.rowid DESC
       LIMIT ?`,
      params
    );
    return rows.map((row) => ({
      ...hydrateRunRow(row),
      total_steps: Number(row.total_steps || 0),
      completed_steps: Number(row.completed_steps || 0),
    }));
  }

  /**
   * 4. Execute strictly ONE pending pipeline stage with atomic CAS claim + commit.
   * NEVER re-executes a stage whose SQLite status is already `SUCCEEDED`.
   */
  async stepPipeline(runId, opts = {}) {
    const bypassViolation = inspectForbiddenBypassFlags(opts, 'opts');
    if (bypassViolation) return bypassViolation;

    const actor = (opts && opts.actor) || 'film-core-orchestrator';
    const loaded = this.getPipelineRun(runId);
    if (!loaded) {
      return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
    }

    const { run, steps } = loaded;
    if (TERMINAL_RUN_STATUSES.has(run.status)) {
      return {
        ok: true,
        advanced: false,
        terminal: true,
        stopped_reason: run.status,
        run,
        steps,
      };
    }

    if (run.status === 'PAUSED' || run.status === 'AWAITING_HUMAN_PIN' || run.status === 'BLOCKED' || run.status === 'FAILED') {
      return {
        ok: false,
        status: 409,
        code: 'PIPELINE_NOT_RUNNABLE',
        run_status: run.status,
        message: `Pipeline run "${run.run_id}" is in status "${run.status}"; call resumePipeline() or retryFailedStep() first`,
        run,
        steps,
      };
    }

    // Honor cooperative pause_requested before starting next step
    if (run.pause_requested) {
      const nowIso = toIso(opts.now || null);
      const pauseEv = this.db.buildLogEventOp({
        event_type: 'PIPELINE_PAUSED',
        entity_type: 'pipeline_run',
        entity_id: run.run_id,
        from_state: run.status,
        to_state: 'PAUSED',
        actor,
        reason: 'pause_requested_honored_at_step_boundary',
        revision: run.checkpoint_version + 1,
        payload: { current_stage: run.current_stage },
        now: nowIso,
      });
      const pauseTx = this.db.tx([
        {
          mode: 'assert_sql',
          sql: `SELECT CASE WHEN checkpoint_version = ? AND status IN ('QUEUED', 'RUNNING') THEN 1 ELSE 0 END AS ok FROM pipeline_runs WHERE run_id = ?`,
          params: [run.checkpoint_version, run.run_id],
          fail_code: 'CHECKPOINT_CONFLICT',
          fail_status: 409,
          fail_message: 'Concurrent checkpoint modification while pausing pipeline',
        },
        {
          mode: 'run_assert_changes',
          sql: `UPDATE pipeline_runs SET status = 'PAUSED', checkpoint_version = checkpoint_version + 1, updated_at = ? WHERE run_id = ? AND checkpoint_version = ?`,
          params: [nowIso, run.run_id, run.checkpoint_version],
          expected_changes: 1,
          fail_code: 'CHECKPOINT_CONFLICT',
          fail_status: 409,
        },
        pauseEv.op,
      ]);
      if (!pauseTx.ok) return pauseTx;
      const updated = this.getPipelineRun(run.run_id);
      return {
        ok: true,
        advanced: false,
        paused: true,
        stopped_reason: 'PAUSED',
        run: updated.run,
        steps: updated.steps,
      };
    }

    // Detect stuck RUNNING step (crash recovery needed)
    const stuckRunning = steps.find((s) => s.status === 'RUNNING');
    if (stuckRunning) {
      return {
        ok: false,
        status: 409,
        code: 'STEP_ALREADY_RUNNING',
        stage_name: stuckRunning.stage_name,
        message: `Stage "${stuckRunning.stage_name}" is stuck in RUNNING; call recoverInterruptedRuns() before stepping`,
        run,
        steps,
      };
    }

    // Find next PENDING step in strict stage_index order (NEVER re-runs SUCCEEDED steps!)
    const nextStep = steps.find((s) => s.status === 'PENDING');
    if (!nextStep) {
      const allDone = steps.every((s) => s.status === 'SUCCEEDED' || s.status === 'SKIPPED');
      if (allDone) {
        const nowIso = toIso(opts.now || null);
        const compEv = this.db.buildLogEventOp({
          event_type: 'PIPELINE_RUN_COMPLETED',
          entity_type: 'pipeline_run',
          entity_id: run.run_id,
          from_state: run.status,
          to_state: 'COMPLETED',
          actor,
          reason: 'all_stages_succeeded',
          revision: run.checkpoint_version + 1,
          payload: { completed_stages: steps.length },
          now: nowIso,
        });
        const compTx = this.db.tx([
          {
            mode: 'assert_sql',
            sql: 'SELECT CASE WHEN checkpoint_version = ? THEN 1 ELSE 0 END AS ok FROM pipeline_runs WHERE run_id = ?',
            params: [run.checkpoint_version, run.run_id],
            fail_code: 'CHECKPOINT_CONFLICT',
            fail_status: 409,
          },
          {
            mode: 'run_assert_changes',
            sql: `UPDATE pipeline_runs SET status = 'COMPLETED', checkpoint_version = checkpoint_version + 1, updated_at = ?, finished_at = ? WHERE run_id = ? AND checkpoint_version = ?`,
            params: [nowIso, nowIso, run.run_id, run.checkpoint_version],
            expected_changes: 1,
            fail_code: 'CHECKPOINT_CONFLICT',
            fail_status: 409,
          },
          compEv.op,
        ]);
        if (!compTx.ok) return compTx;
        const doneState = this.getPipelineRun(run.run_id);
        return {
          ok: true,
          advanced: false,
          terminal: true,
          stopped_reason: 'COMPLETED',
          run: doneState.run,
          steps: doneState.steps,
        };
      }
      return {
        ok: false,
        status: 409,
        code: 'NO_PENDING_STEP',
        message: 'No PENDING step available to execute',
        run,
        steps,
      };
    }

    // Re-check input & identifiers stored in DB (defense-in-depth against direct SQLite tampering!)
    if (
      !isSafePipelineIdentifier(String(run.run_id || '')) ||
      !isSafePipelineIdentifier(String(run.episode_id || '')) ||
      !isSafePipelineIdentifier(String(run.project_id || ''))
    ) {
      return this._pathViolation(
        'run',
        'Stored pipeline run contains unsafe identifier (possible direct database tampering)'
      );
    }
    const storedBypass = inspectForbiddenBypassFlags(run.input, 'run.input');
    if (storedBypass) return storedBypass;
    const storedPathViolation = this._validateInputPaths(run.input, { runId: run.run_id });
    if (storedPathViolation) return storedPathViolation;

    // Phase 1: Atomic CAS Claim (PENDING -> RUNNING)
    const claimIso = toIso(opts.now || null);
    const stepInputHash = sha256Hex(
      canonicalJson({
        stage_name: nextStep.stage_name,
        input_hash: run.input_hash,
        context_hash: sha256Hex(canonicalJson(run.context || {})),
      })
    );
    const claimedVersion = run.checkpoint_version + 1;

    const startEv = this.db.buildLogEventOp({
      event_type: 'PIPELINE_STEP_STARTED',
      entity_type: 'pipeline_run',
      entity_id: run.run_id,
      from_state: run.status,
      to_state: 'RUNNING',
      actor,
      reason: `stage_start:${nextStep.stage_name}`,
      revision: claimedVersion,
      payload: {
        step_id: nextStep.step_id,
        stage_name: nextStep.stage_name,
        stage_index: nextStep.stage_index,
        attempt: nextStep.attempt_count + 1,
        input_hash: stepInputHash,
      },
      now: claimIso,
    });

    const claimTx = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE
            WHEN r.checkpoint_version = ?
              AND r.status IN ('QUEUED', 'RUNNING')
              AND r.pause_requested = 0
              AND s.status = 'PENDING'
              AND s.attempt_count < s.max_attempts
            THEN 1 ELSE 0
          END AS ok,
          r.checkpoint_version AS actual_version,
          r.status AS actual_run_status,
          s.status AS actual_step_status,
          s.attempt_count AS actual_attempts,
          s.max_attempts AS max_attempts
          FROM pipeline_runs r
          JOIN pipeline_steps s ON s.run_id = r.run_id AND s.step_id = ?
          WHERE r.run_id = ?
        `,
        params: [run.checkpoint_version, nextStep.step_id, run.run_id],
        fail_code: 'STEP_CLAIM_CAS_FAILED',
        fail_status: 409,
        fail_message: `Atomic CAS claim failed for stage ${nextStep.stage_name}`,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_steps
          SET status = 'RUNNING',
              attempt_count = attempt_count + 1,
              input_hash = ?,
              error_code = NULL,
              error_message = NULL,
              started_at = ?,
              updated_at = ?
          WHERE step_id = ? AND status = 'PENDING'
        `,
        params: [stepInputHash, claimIso, claimIso, nextStep.step_id],
        expected_changes: 1,
        fail_code: 'STEP_CLAIM_CAS_FAILED',
        fail_status: 409,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_runs
          SET status = 'RUNNING',
              current_stage = ?,
              checkpoint_version = checkpoint_version + 1,
              last_error_code = NULL,
              last_error_message = NULL,
              updated_at = ?
          WHERE run_id = ? AND checkpoint_version = ?
        `,
        params: [nextStep.stage_name, claimIso, run.run_id, run.checkpoint_version],
        expected_changes: 1,
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      startEv.op,
    ]);

    if (!claimTx.ok) return claimTx;

    // Test hook: simulate hard worker crash immediately after durable RUNNING commit
    if (opts && opts.simulateCrashAfterStart === nextStep.stage_name) {
      const crashErr = new Error(`SIMULATED_CRASH_DURING_STAGE:${nextStep.stage_name}`);
      crashErr.code = 'SIMULATED_STAGE_CRASH';
      crashErr.stage_name = nextStep.stage_name;
      throw crashErr;
    }

    // Execute real stage logic
    let outcome;
    try {
      outcome = await this._executeStage(nextStep.stage_name, {
        run: { ...run, checkpoint_version: claimedVersion, status: 'RUNNING', current_stage: nextStep.stage_name },
        step: { ...nextStep, status: 'RUNNING', attempt_count: nextStep.attempt_count + 1 },
        steps,
        input: run.input || {},
        context: run.context || {},
        opts,
      });
    } catch (err) {
      outcome = {
        status: 'FAILED',
        verdict: 'FAIL',
        code: (err && err.code) || 'STAGE_EXECUTION_ERROR',
        message: (err && err.message) || String(err),
        output: { error: (err && err.message) || String(err) },
      };
    }

    // Re-read current run checkpoint & pause_requested before Phase 2 commit
    const liveRow = this.db.queryOne(
      'SELECT checkpoint_version, pause_requested, context_json FROM pipeline_runs WHERE run_id = ?',
      [run.run_id]
    );
    if (!liveRow) {
      return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: 'Run vanished during stage execution' };
    }
    const commitBaseVersion = Number(liveRow.checkpoint_version);
    const livePauseRequested = Number(liveRow.pause_requested || 0) === 1;
    const liveContext = safeJsonParse(liveRow.context_json, {}) || {};

    const mergedContext =
      outcome && isPlainObject(outcome.contextPatch)
        ? { ...liveContext, ...outcome.contextPatch }
        : liveContext;

    const stageOutput = outcome && outcome.output !== undefined ? outcome.output : {};
    const stageOutputJson = JSON.stringify(stageOutput);
    const stageOutputHash = sha256Hex(canonicalJson(stageOutput));
    const finishIso = toIso(opts.now || null);

    const stepOutcomeStatus = String((outcome && outcome.status) || 'FAILED').toUpperCase();
    const isLastStage = nextStep.stage_index >= steps.length - 1;
    const followingStageName = isLastStage ? nextStep.stage_name : steps[nextStep.stage_index + 1].stage_name;

    let finalStepStatus;
    let finalRunStatus;
    let finalCurrentStage = nextStep.stage_name;
    let finalVerdict = (outcome && outcome.verdict) || null;
    let finalErrCode = (outcome && outcome.code) || null;
    let finalErrMsg = (outcome && outcome.message) || null;
    let stepFinishedAt = finishIso;
    let runFinishedAt = null;
    let auditEventType = 'PIPELINE_STEP_FAILED';
    let rollbackAttemptCount = false;

    if (stepOutcomeStatus === 'SUCCEEDED') {
      finalStepStatus = 'SUCCEEDED';
      finalVerdict = finalVerdict || 'PASS';
      finalErrCode = null;
      finalErrMsg = null;
      auditEventType = 'PIPELINE_STEP_SUCCEEDED';
      if (isLastStage) {
        finalRunStatus = 'COMPLETED';
        runFinishedAt = finishIso;
      } else if (livePauseRequested) {
        finalRunStatus = 'PAUSED';
        finalCurrentStage = followingStageName;
      } else {
        finalRunStatus = 'RUNNING';
        finalCurrentStage = followingStageName;
      }
    } else if (stepOutcomeStatus === 'AWAITING_HUMAN_PIN') {
      finalStepStatus = 'AWAITING_HUMAN_PIN';
      finalRunStatus = 'AWAITING_HUMAN_PIN';
      finalVerdict = 'REVIEW';
      finalErrCode = finalErrCode || 'AWAITING_HUMAN_PIN';
      finalErrMsg = finalErrMsg || 'Human Pin approval required before release';
      stepFinishedAt = null;
      rollbackAttemptCount = true; // Waiting for human sign-off does not exhaust failure retry budget
      auditEventType = 'PIPELINE_AWAITING_HUMAN_PIN';
    } else if (stepOutcomeStatus === 'BLOCKED') {
      finalStepStatus = 'BLOCKED';
      finalRunStatus = 'BLOCKED';
      finalVerdict = 'BLOCKED';
      finalErrCode = finalErrCode || 'STAGE_BLOCKED';
      finalErrMsg = finalErrMsg || `Stage ${nextStep.stage_name} blocked`;
      auditEventType = 'PIPELINE_STEP_BLOCKED';
    } else {
      finalStepStatus = 'FAILED';
      finalRunStatus = 'FAILED';
      finalVerdict = 'FAIL';
      finalErrCode = finalErrCode || 'STAGE_FAILED';
      finalErrMsg = finalErrMsg || `Stage ${nextStep.stage_name} failed`;
      auditEventType = 'PIPELINE_STEP_FAILED';
    }

    const nextVersion = commitBaseVersion + 1;
    const commitEv = this.db.buildLogEventOp({
      event_type: auditEventType,
      entity_type: 'pipeline_run',
      entity_id: run.run_id,
      from_state: 'RUNNING',
      to_state: finalRunStatus,
      actor,
      reason: finalErrCode || `stage_complete:${nextStep.stage_name}`,
      revision: nextVersion,
      payload: {
        step_id: nextStep.step_id,
        stage_name: nextStep.stage_name,
        step_status: finalStepStatus,
        verdict: finalVerdict,
        output_hash: stageOutputHash,
        error_code: finalErrCode,
        error_message: finalErrMsg,
      },
      now: finishIso,
    });

    const commitOps = [
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE
            WHEN r.checkpoint_version = ? AND s.status = 'RUNNING' THEN 1 ELSE 0
          END AS ok
          FROM pipeline_runs r
          JOIN pipeline_steps s ON s.run_id = r.run_id AND s.step_id = ?
          WHERE r.run_id = ?
        `,
        params: [commitBaseVersion, nextStep.step_id, run.run_id],
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
        fail_message: `Checkpoint CAS conflict committing stage ${nextStep.stage_name}`,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_steps
          SET status = ?,
              attempt_count = CASE WHEN ? = 1 AND attempt_count > 0 THEN attempt_count - 1 ELSE attempt_count END,
              output_json = ?,
              output_hash = ?,
              verdict = ?,
              error_code = ?,
              error_message = ?,
              finished_at = ?,
              updated_at = ?
          WHERE step_id = ? AND status = 'RUNNING'
        `,
        params: [
          finalStepStatus,
          rollbackAttemptCount ? 1 : 0,
          stageOutputJson,
          stageOutputHash,
          finalVerdict,
          finalErrCode,
          finalErrMsg,
          stepFinishedAt,
          finishIso,
          nextStep.step_id,
        ],
        expected_changes: 1,
        fail_code: 'STEP_COMMIT_CAS_FAILED',
        fail_status: 409,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_runs
          SET status = ?,
              current_stage = ?,
              context_json = ?,
              checkpoint_version = checkpoint_version + 1,
              last_error_code = ?,
              last_error_message = ?,
              updated_at = ?,
              finished_at = COALESCE(?, finished_at)
          WHERE run_id = ? AND checkpoint_version = ?
        `,
        params: [
          finalRunStatus,
          finalCurrentStage,
          JSON.stringify(mergedContext),
          finalErrCode,
          finalErrMsg,
          finishIso,
          runFinishedAt,
          run.run_id,
          commitBaseVersion,
        ],
        expected_changes: 1,
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      commitEv.op,
    ];

    if (finalRunStatus === 'COMPLETED') {
      commitOps.push(
        this.db.buildLogEventOp({
          event_type: 'PIPELINE_RUN_COMPLETED',
          entity_type: 'pipeline_run',
          entity_id: run.run_id,
          from_state: 'RUNNING',
          to_state: 'COMPLETED',
          actor,
          reason: 'final_stage_succeeded',
          revision: nextVersion,
          payload: { final_stage: nextStep.stage_name, output_hash: stageOutputHash },
          now: finishIso,
        }).op
      );
    }

    const commitTx = this.db.tx(commitOps);
    if (!commitTx.ok) return commitTx;

    const afterState = this.getPipelineRun(run.run_id);
    return {
      ok: finalStepStatus === 'SUCCEEDED' || finalStepStatus === 'AWAITING_HUMAN_PIN',
      advanced: true,
      stage_name: nextStep.stage_name,
      step_status: finalStepStatus,
      verdict: finalVerdict,
      code: finalErrCode,
      message: finalErrMsg,
      run: afterState.run,
      steps: afterState.steps,
    };
  }

  /**
   * 5. Advance a pipeline run automatically until it hits AWAITING_HUMAN_PIN, PAUSED,
   *    BLOCKED, FAILED, COMPLETED, or CANCELLED.
   */
  async runUntilPause(runId, opts = {}) {
    const bypassViolation = inspectForbiddenBypassFlags(opts, 'opts');
    if (bypassViolation) return bypassViolation;

    const maxSteps = Math.max(1, Number(opts.maxSteps || 32));
    const executedStages = [];
    let lastStepResult = null;

    for (let i = 0; i < maxSteps; i += 1) {
      const current = this.getPipelineRun(runId);
      if (!current) {
        return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
      }
      if (
        TERMINAL_RUN_STATUSES.has(current.run.status) ||
        current.run.status === 'PAUSED' ||
        current.run.status === 'AWAITING_HUMAN_PIN' ||
        current.run.status === 'BLOCKED' ||
        current.run.status === 'FAILED'
      ) {
        return {
          ok: current.run.status === 'COMPLETED' || current.run.status === 'AWAITING_HUMAN_PIN' || current.run.status === 'PAUSED',
          stopped_reason: current.run.status,
          executed_stages: executedStages,
          last_step: lastStepResult,
          run: current.run,
          steps: current.steps,
        };
      }

      const stepRes = await this.stepPipeline(runId, opts);
      lastStepResult = stepRes;
      if (stepRes.stage_name) executedStages.push(stepRes.stage_name);

      if (!stepRes.advanced) {
        const refreshed = this.getPipelineRun(runId);
        return {
          ok: Boolean(stepRes.ok),
          status: stepRes.status,
          code: stepRes.code || null,
          message: stepRes.message || null,
          stopped_reason: stepRes.stopped_reason || (refreshed && refreshed.run.status) || 'STOPPED',
          executed_stages: executedStages,
          last_step: stepRes,
          run: refreshed ? refreshed.run : stepRes.run || null,
          steps: refreshed ? refreshed.steps : stepRes.steps || [],
        };
      }

      const st = stepRes.run && stepRes.run.status;
      if (
        TERMINAL_RUN_STATUSES.has(st) ||
        st === 'PAUSED' ||
        st === 'AWAITING_HUMAN_PIN' ||
        st === 'BLOCKED' ||
        st === 'FAILED'
      ) {
        return {
          ok: st === 'COMPLETED' || st === 'AWAITING_HUMAN_PIN' || st === 'PAUSED',
          stopped_reason: st,
          code: stepRes.code || null,
          message: stepRes.message || null,
          executed_stages: executedStages,
          last_step: stepRes,
          run: stepRes.run,
          steps: stepRes.steps,
        };
      }
    }

    const finalState = this.getPipelineRun(runId);
    return {
      ok: false,
      status: 409,
      code: 'MAX_STEPS_EXCEEDED',
      stopped_reason: 'MAX_STEPS_EXCEEDED',
      executed_stages: executedStages,
      last_step: lastStepResult,
      run: finalState ? finalState.run : null,
      steps: finalState ? finalState.steps : [],
    };
  }

  /**
   * 6. Request cooperative pause (immediate PAUSED when idle, or at step boundary when RUNNING).
   */
  pausePipeline(runId, { actor = 'operator', reason = 'pause_requested', now = null } = {}) {
    const loaded = this.getPipelineRun(runId);
    if (!loaded) {
      return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
    }
    const { run, steps } = loaded;
    if (TERMINAL_RUN_STATUSES.has(run.status)) {
      return {
        ok: false,
        status: 409,
        code: 'PIPELINE_ALREADY_TERMINAL',
        message: `Cannot pause terminal pipeline run in status "${run.status}"`,
        run,
        steps,
      };
    }

    const hasRunningStep = steps.some((s) => s.status === 'RUNNING');
    const targetStatus = hasRunningStep ? run.status : 'PAUSED';
    const nowIso = toIso(now);
    const nextVersion = run.checkpoint_version + 1;

    const ev = this.db.buildLogEventOp({
      event_type: hasRunningStep ? 'PIPELINE_PAUSE_REQUESTED' : 'PIPELINE_PAUSED',
      entity_type: 'pipeline_run',
      entity_id: run.run_id,
      from_state: run.status,
      to_state: targetStatus,
      actor,
      reason,
      revision: nextVersion,
      payload: { has_running_step: hasRunningStep },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE WHEN checkpoint_version = ? AND status NOT IN ('COMPLETED', 'CANCELLED') THEN 1 ELSE 0 END AS ok FROM pipeline_runs WHERE run_id = ?`,
        params: [run.checkpoint_version, run.run_id],
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_runs
          SET pause_requested = 1,
              status = ?,
              checkpoint_version = checkpoint_version + 1,
              updated_at = ?
          WHERE run_id = ? AND checkpoint_version = ?
        `,
        params: [targetStatus, nowIso, run.run_id, run.checkpoint_version],
        expected_changes: 1,
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      ev.op,
    ]);
    if (!txRes.ok) return txRes;
    const after = this.getPipelineRun(run.run_id);
    return { ok: true, run: after.run, steps: after.steps, event_id: ev.event_id };
  }

  /**
   * 7. Resume a PAUSED / AWAITING_HUMAN_PIN / BLOCKED pipeline run without re-running SUCCEEDED steps.
   */
  resumePipeline(runId, opts = {}) {
    const bypassViolation = inspectForbiddenBypassFlags(opts, 'opts');
    if (bypassViolation) return bypassViolation;

    const { actor = 'operator', reason = 'resumed', now = null } = opts || {};
    const loaded = this.getPipelineRun(runId);
    if (!loaded) {
      return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
    }
    const { run, steps } = loaded;
    if (TERMINAL_RUN_STATUSES.has(run.status)) {
      return {
        ok: false,
        status: 409,
        code: 'PIPELINE_ALREADY_TERMINAL',
        message: `Cannot resume terminal pipeline run in status "${run.status}"`,
        run,
        steps,
      };
    }
    if (run.status === 'FAILED') {
      return {
        ok: false,
        status: 409,
        code: 'RETRY_REQUIRED_FOR_FAILED_PIPELINE',
        message: 'Pipeline run is FAILED; call retryFailedStep() to explicitly re-queue the failed stage',
        run,
        steps,
      };
    }
    if (steps.some((s) => s.status === 'RUNNING')) {
      return {
        ok: false,
        status: 409,
        code: 'STEP_ALREADY_RUNNING',
        message: 'A step is currently RUNNING; call recoverInterruptedRuns() if previous worker crashed',
        run,
        steps,
      };
    }

    const nowIso = toIso(now);
    const nextVersion = run.checkpoint_version + 1;
    const resetSteps = steps.filter((s) => s.status === 'AWAITING_HUMAN_PIN' || s.status === 'BLOCKED');
    const nextStage =
      (resetSteps[0] && resetSteps[0].stage_name) ||
      (steps.find((s) => s.status === 'PENDING') && steps.find((s) => s.status === 'PENDING').stage_name) ||
      run.current_stage;

    const ev = this.db.buildLogEventOp({
      event_type: 'PIPELINE_RESUMED',
      entity_type: 'pipeline_run',
      entity_id: run.run_id,
      from_state: run.status,
      to_state: 'QUEUED',
      actor,
      reason,
      revision: nextVersion,
      payload: {
        reset_stages: resetSteps.map((s) => s.stage_name),
        preserved_succeeded_stages: steps.filter((s) => s.status === 'SUCCEEDED').map((s) => s.stage_name),
        next_stage: nextStage,
      },
      now: nowIso,
    });

    const ops = [
      {
        mode: 'assert_sql',
        sql: `SELECT CASE WHEN checkpoint_version = ? AND status IN ('PAUSED', 'AWAITING_HUMAN_PIN', 'BLOCKED', 'QUEUED') THEN 1 ELSE 0 END AS ok FROM pipeline_runs WHERE run_id = ?`,
        params: [run.checkpoint_version, run.run_id],
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
    ];

    for (const s of resetSteps) {
      ops.push({
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_steps
          SET status = 'PENDING',
              error_code = NULL,
              error_message = NULL,
              updated_at = ?
          WHERE step_id = ? AND status IN ('AWAITING_HUMAN_PIN', 'BLOCKED')
        `,
        params: [nowIso, s.step_id],
        expected_changes: 1,
        fail_code: 'STEP_RESET_CAS_FAILED',
        fail_status: 409,
      });
    }

    ops.push(
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_runs
          SET status = 'QUEUED',
              current_stage = ?,
              pause_requested = 0,
              last_error_code = NULL,
              last_error_message = NULL,
              checkpoint_version = checkpoint_version + 1,
              updated_at = ?
          WHERE run_id = ? AND checkpoint_version = ?
        `,
        params: [nextStage, nowIso, run.run_id, run.checkpoint_version],
        expected_changes: 1,
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      ev.op
    );

    const txRes = this.db.tx(ops);
    if (!txRes.ok) return txRes;
    const after = this.getPipelineRun(run.run_id);
    return { ok: true, run: after.run, steps: after.steps, event_id: ev.event_id };
  }

  /**
   * 8. Explicitly re-queue a FAILED (or BLOCKED) stage while keeping all SUCCEEDED stages intact.
   */
  retryFailedStep(
    runId,
    { stage_name = null, actor = 'operator', reason = 'manual_retry', resetAttempts = false, now = null } = {}
  ) {
    const loaded = this.getPipelineRun(runId);
    if (!loaded) {
      return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
    }
    const { run, steps } = loaded;
    if (TERMINAL_RUN_STATUSES.has(run.status)) {
      return {
        ok: false,
        status: 409,
        code: 'PIPELINE_ALREADY_TERMINAL',
        message: `Cannot retry stage on terminal pipeline run in status "${run.status}"`,
        run,
        steps,
      };
    }

    const targetStep = stage_name
      ? steps.find((s) => s.stage_name === String(stage_name) && (s.status === 'FAILED' || s.status === 'BLOCKED'))
      : steps.find((s) => s.status === 'FAILED' || s.status === 'BLOCKED');

    if (!targetStep) {
      return {
        ok: false,
        status: 409,
        code: 'NO_FAILED_STEP_TO_RETRY',
        message: stage_name
          ? `Stage "${stage_name}" is not in FAILED/BLOCKED status`
          : 'No FAILED or BLOCKED stage found to retry',
        run,
        steps,
      };
    }

    if (!resetAttempts && targetStep.attempt_count >= targetStep.max_attempts) {
      return {
        ok: false,
        status: 409,
        code: 'MAX_ATTEMPTS_EXCEEDED',
        stage_name: targetStep.stage_name,
        attempt_count: targetStep.attempt_count,
        max_attempts: targetStep.max_attempts,
        message: `Stage "${targetStep.stage_name}" exhausted max_attempts (${targetStep.attempt_count}/${targetStep.max_attempts}); pass resetAttempts: true for explicit operator override`,
        run,
        steps,
      };
    }

    const nowIso = toIso(now);
    const nextVersion = run.checkpoint_version + 1;
    const ev = this.db.buildLogEventOp({
      event_type: 'PIPELINE_STEP_RETRY_QUEUED',
      entity_type: 'pipeline_run',
      entity_id: run.run_id,
      from_state: run.status,
      to_state: 'QUEUED',
      actor,
      reason,
      revision: nextVersion,
      payload: {
        step_id: targetStep.step_id,
        stage_name: targetStep.stage_name,
        previous_attempts: targetStep.attempt_count,
        reset_attempts: Boolean(resetAttempts),
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `
          SELECT CASE
            WHEN r.checkpoint_version = ? AND s.status IN ('FAILED', 'BLOCKED') THEN 1 ELSE 0
          END AS ok
          FROM pipeline_runs r
          JOIN pipeline_steps s ON s.run_id = r.run_id AND s.step_id = ?
          WHERE r.run_id = ?
        `,
        params: [run.checkpoint_version, targetStep.step_id, run.run_id],
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_steps
          SET status = 'PENDING',
              attempt_count = CASE WHEN ? = 1 THEN 0 ELSE attempt_count END,
              error_code = NULL,
              error_message = NULL,
              verdict = NULL,
              finished_at = NULL,
              updated_at = ?
          WHERE step_id = ? AND status IN ('FAILED', 'BLOCKED')
        `,
        params: [resetAttempts ? 1 : 0, nowIso, targetStep.step_id],
        expected_changes: 1,
        fail_code: 'STEP_RETRY_CAS_FAILED',
        fail_status: 409,
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_runs
          SET status = 'QUEUED',
              current_stage = ?,
              pause_requested = 0,
              last_error_code = NULL,
              last_error_message = NULL,
              checkpoint_version = checkpoint_version + 1,
              updated_at = ?
          WHERE run_id = ? AND checkpoint_version = ?
        `,
        params: [targetStep.stage_name, nowIso, run.run_id, run.checkpoint_version],
        expected_changes: 1,
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      ev.op,
    ]);
    if (!txRes.ok) return txRes;
    const after = this.getPipelineRun(run.run_id);
    return { ok: true, retried_stage: targetStep.stage_name, run: after.run, steps: after.steps, event_id: ev.event_id };
  }

  /**
   * 9. Cancel an active/paused/blocked/failed pipeline run atomically (preserving SUCCEEDED steps).
   */
  cancelPipeline(runId, { actor = 'operator', reason = 'cancelled', now = null } = {}) {
    const loaded = this.getPipelineRun(runId);
    if (!loaded) {
      return { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
    }
    const { run, steps } = loaded;
    if (run.status === 'COMPLETED') {
      return {
        ok: false,
        status: 409,
        code: 'PIPELINE_ALREADY_COMPLETED',
        message: 'Cannot cancel an already COMPLETED pipeline run',
        run,
        steps,
      };
    }
    if (run.status === 'CANCELLED') {
      return { ok: true, idempotent: true, run, steps };
    }

    const nowIso = toIso(now);
    const nextVersion = run.checkpoint_version + 1;
    const ev = this.db.buildLogEventOp({
      event_type: 'PIPELINE_CANCELLED',
      entity_type: 'pipeline_run',
      entity_id: run.run_id,
      from_state: run.status,
      to_state: 'CANCELLED',
      actor,
      reason,
      revision: nextVersion,
      payload: {
        cancelled_stages: steps
          .filter((s) => !['SUCCEEDED', 'SKIPPED', 'CANCELLED'].includes(s.status))
          .map((s) => s.stage_name),
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE WHEN checkpoint_version = ? AND status != 'COMPLETED' THEN 1 ELSE 0 END AS ok FROM pipeline_runs WHERE run_id = ?`,
        params: [run.checkpoint_version, run.run_id],
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      {
        mode: 'run',
        sql: `
          UPDATE pipeline_steps
          SET status = 'CANCELLED',
              finished_at = COALESCE(finished_at, ?),
              updated_at = ?
          WHERE run_id = ? AND status NOT IN ('SUCCEEDED', 'SKIPPED', 'CANCELLED')
        `,
        params: [nowIso, nowIso, run.run_id],
      },
      {
        mode: 'run_assert_changes',
        sql: `
          UPDATE pipeline_runs
          SET status = 'CANCELLED',
              pause_requested = 0,
              last_error_code = 'PIPELINE_CANCELLED',
              last_error_message = ?,
              checkpoint_version = checkpoint_version + 1,
              updated_at = ?,
              finished_at = ?
          WHERE run_id = ? AND checkpoint_version = ?
        `,
        params: [String(reason || 'cancelled'), nowIso, nowIso, run.run_id, run.checkpoint_version],
        expected_changes: 1,
        fail_code: 'CHECKPOINT_CONFLICT',
        fail_status: 409,
      },
      ev.op,
    ]);
    if (!txRes.ok) return txRes;
    const after = this.getPipelineRun(run.run_id);
    return { ok: true, run: after.run, steps: after.steps, event_id: ev.event_id };
  }

  /**
   * 10. Crash recovery sweep: recovers any pipeline_steps stuck in RUNNING (or runs stuck in RUNNING)
   *     back to PENDING (if attempt_count < max_attempts) or FAILED, sets run to PAUSED or QUEUED,
   *     bumps checkpoint_version atomically, and logs PIPELINE_CRASH_RECOVERED.
   */
  recoverInterruptedRuns({ actor = 'orchestrator_recovery', targetStatus = 'PAUSED', now = null } = {}) {
    const cleanTarget = String(targetStatus || 'PAUSED').trim().toUpperCase();
    const resolvedTarget = cleanTarget === 'QUEUED' ? 'QUEUED' : 'PAUSED';
    const nowIso = toIso(now);

    const affectedRows = this.db.queryAll(
      `SELECT DISTINCT r.run_id
       FROM pipeline_runs r
       LEFT JOIN pipeline_steps s ON s.run_id = r.run_id
       WHERE r.status = 'RUNNING' OR s.status = 'RUNNING'`,
      []
    );

    const recoveredRuns = [];
    for (const row of affectedRows) {
      const loaded = this.getPipelineRun(row.run_id);
      if (!loaded) continue;
      const { run, steps } = loaded;
      const stuckSteps = steps.filter((s) => s.status === 'RUNNING');
      if (run.status !== 'RUNNING' && stuckSteps.length === 0) continue;

      const ops = [
        {
          mode: 'assert_sql',
          sql: 'SELECT CASE WHEN checkpoint_version = ? THEN 1 ELSE 0 END AS ok FROM pipeline_runs WHERE run_id = ?',
          params: [run.checkpoint_version, run.run_id],
          fail_code: 'CHECKPOINT_CONFLICT',
          fail_status: 409,
        },
      ];

      let anyExhausted = false;
      const recoveredStepDetails = [];
      for (const s of stuckSteps) {
        const exhausted = s.attempt_count >= s.max_attempts;
        if (exhausted) anyExhausted = true;
        const newStepStatus = exhausted ? 'FAILED' : 'PENDING';
        const errCode = exhausted ? 'MAX_ATTEMPTS_EXCEEDED_AFTER_CRASH' : 'INTERRUPTED_RECOVERY';
        const errMsg = exhausted
          ? `Stage "${s.stage_name}" crashed and exhausted max_attempts (${s.attempt_count}/${s.max_attempts})`
          : `Recovered interrupted RUNNING stage "${s.stage_name}" back to PENDING (attempt ${s.attempt_count}/${s.max_attempts})`;

        recoveredStepDetails.push({
          step_id: s.step_id,
          stage_name: s.stage_name,
          previous_status: 'RUNNING',
          recovered_status: newStepStatus,
          attempt_count: s.attempt_count,
          max_attempts: s.max_attempts,
        });

        ops.push({
          mode: 'run_assert_changes',
          sql: `
            UPDATE pipeline_steps
            SET status = ?,
                verdict = ?,
                error_code = ?,
                error_message = ?,
                finished_at = ?,
                updated_at = ?
            WHERE step_id = ? AND status = 'RUNNING'
          `,
          params: [
            newStepStatus,
            exhausted ? 'FAIL' : null,
            errCode,
            errMsg,
            exhausted ? nowIso : null,
            nowIso,
            s.step_id,
          ],
          expected_changes: 1,
          fail_code: 'RECOVERY_STEP_CAS_FAILED',
          fail_status: 409,
        });
      }

      const newRunStatus = anyExhausted ? 'FAILED' : resolvedTarget;
      const runErrCode = anyExhausted ? 'MAX_ATTEMPTS_EXCEEDED_AFTER_CRASH' : 'INTERRUPTED_RECOVERY';
      const runErrMsg = anyExhausted
        ? 'Recovered crashed run; one or more stages exhausted max_attempts'
        : `Recovered interrupted run to ${newRunStatus} (${stuckSteps.length} stuck RUNNING step(s) reset)`;
      const nextVersion = run.checkpoint_version + 1;

      const ev = this.db.buildLogEventOp({
        event_type: 'PIPELINE_CRASH_RECOVERED',
        entity_type: 'pipeline_run',
        entity_id: run.run_id,
        from_state: run.status,
        to_state: newRunStatus,
        actor,
        reason: runErrCode,
        revision: nextVersion,
        payload: {
          recovered_steps: recoveredStepDetails,
          preserved_succeeded_stages: steps.filter((s) => s.status === 'SUCCEEDED').map((s) => s.stage_name),
        },
        now: nowIso,
      });

      ops.push(
        {
          mode: 'run_assert_changes',
          sql: `
            UPDATE pipeline_runs
            SET status = ?,
                last_error_code = ?,
                last_error_message = ?,
                checkpoint_version = checkpoint_version + 1,
                updated_at = ?
            WHERE run_id = ? AND checkpoint_version = ?
          `,
          params: [newRunStatus, runErrCode, runErrMsg, nowIso, run.run_id, run.checkpoint_version],
          expected_changes: 1,
          fail_code: 'CHECKPOINT_CONFLICT',
          fail_status: 409,
        },
        ev.op
      );

      const txRes = this.db.tx(ops);
      if (txRes.ok) {
        recoveredRuns.push({
          run_id: run.run_id,
          previous_status: run.status,
          recovered_status: newRunStatus,
          recovered_steps: recoveredStepDetails,
          event_id: ev.event_id,
        });
      }
    }

    return {
      ok: true,
      recovered_count: recoveredRuns.length,
      recovered_runs: recoveredRuns,
    };
  }

  // ==================== STAGE DISPATCHER ====================

  async _executeStage(stageName, state) {
    // Non-security stages may use injected test executors; HUMAN_PIN_GATE, RELEASE_GATE & RELEASE_FINALIZE are NEVER overridable!
    const normalizedStage = String(stageName || '').trim().toUpperCase();
    if (
      !NON_OVERRIDABLE_SECURITY_STAGES.has(stageName) &&
      !NON_OVERRIDABLE_SECURITY_STAGES.has(normalizedStage) &&
      typeof this.customExecutors[stageName] === 'function'
    ) {
      return await this.customExecutors[stageName](state);
    }

    switch (stageName) {
      case 'SOURCE_IMPORT':
        return this._stageSourceImport(state);
      case 'STORY_ANALYZE':
        return this._stageStoryAnalyze(state);
      case 'ADAPTATION_PLAN':
        return this._stageAdaptationPlan(state);
      case 'SCREENPLAY_COMPILE':
        return this._stageScreenplayCompile(state);
      case 'PREPROD_GATE':
        return this._stagePreprodGate(state);
      case 'GENERATION_DISPATCH_CHECK':
        return this._stageGenerationDispatchCheck(state);
      case 'EDL_COMPILE':
        return this._stageEdlCompile(state);
      case 'RENDER_AND_NLE':
        return this._stageRenderAndNle(state);
      case 'TECHNICAL_AND_MEDIA_QA':
        return await this._stageTechnicalAndMediaQa(state);
      case 'HUMAN_PIN_GATE':
        return this._stageHumanPinGate(state);
      case 'RELEASE_FINALIZE':
        return this._stageReleaseFinalize(state);
      case 'RELEASE_GATE':
        return this._stageReleaseGate(state);
      default:
        return {
          status: 'FAILED',
          verdict: 'FAIL',
          code: 'UNKNOWN_PIPELINE_STAGE',
          message: `Unrecognized pipeline stage "${stageName}"`,
        };
    }
  }

  // ==================== NOVEL-TO-FILM STAGES ====================

  _stageSourceImport({ input }) {
    const rawFilePath = input.sourceFilePath || input.source_file_path || input.filePath || input.file_path || null;
    let safeFilePath = null;
    if (rawFilePath !== null && rawFilePath !== undefined && rawFilePath !== '') {
      const pChk = this._validatePathValue(rawFilePath, { field: 'input.sourceFilePath', isDir: false });
      if (!pChk.ok) {
        return {
          status: 'FAILED',
          verdict: 'FAIL',
          code: pChk.code,
          message: pChk.message,
          output: pChk,
        };
      }
      safeFilePath = pChk.resolved;
    }
    const res = importSourceWork({
      filePath: safeFilePath,
      text: input.sourceText ?? input.source_text ?? input.text ?? null,
      title: input.title || null,
      author: input.author || null,
      language: input.language || 'vi',
      rightsStatus: input.rightsStatus ?? input.rights_status ?? 'UNKNOWN',
      rightsEvidence: input.rightsEvidence || input.rights_evidence || null,
      sourceWorkId: input.sourceWorkId || input.source_work_id || null,
      revisionNumber: input.revisionNumber || input.revision_number || 1,
    });
    if (!res || !res.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (res && res.code) || 'SOURCE_IMPORT_BLOCKED',
        message: (res && res.reason) || 'importSourceWork blocked',
        output: res || {},
      };
    }
    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        source_work_id: res.source_work.source_work_id,
        revision_id: res.source_revision.revision_id,
        content_sha256: res.source_revision.content_sha256,
        span_count: res.source_spans.length,
        rights_status: res.source_work.rights_status,
      },
      contextPatch: {
        source_work: res.source_work,
        source_revision: res.source_revision,
        source_spans: res.source_spans,
      },
    };
  }

  _stageStoryAnalyze({ input, context }) {
    const res = analyzeStoryGraph({
      sourceRevision: context.source_revision,
      sourceSpans: context.source_spans,
      sourceWork: context.source_work,
      characterHints: input.characterHints || input.character_hints || [],
      eventHints: input.eventHints || input.event_hints || [],
      knowledgeHints: input.knowledgeHints || input.knowledge_hints || [],
    });
    if (!res || !res.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (res && res.code) || 'STORY_ANALYZE_BLOCKED',
        message: (res && res.reason) || 'analyzeStoryGraph blocked',
        output: res || {},
      };
    }
    const sg = res.story_graph || res;
    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        story_graph_id: sg.story_graph_id,
        graph_hash: sg.graph_hash || null,
        character_count: (sg.characters || []).length,
        event_count: (sg.events || []).length,
        assertion_count: (sg.assertions || []).length,
        knowledge_fact_count: (sg.knowledge_facts || []).length,
      },
      contextPatch: {
        story_graph: sg,
      },
    };
  }

  _stageAdaptationPlan({ input, context }) {
    const res = planAdaptation({
      storyGraph: context.story_graph,
      fidelityMode: input.fidelityMode || input.fidelity_mode || 'BALANCED',
      targetEpisodes: input.targetEpisodes || input.target_episodes || 1,
      targetEpisodeDurationSec: input.targetEpisodeDurationSec || input.target_episode_duration_sec || 180,
      decisions: input.decisions || [],
    });
    if (!res || !res.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (res && res.code) || 'ADAPTATION_PLAN_BLOCKED',
        message: (res && res.reason) || 'planAdaptation blocked by fidelity rules',
        output: res || {},
      };
    }
    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        adaptation_brief_id: res.adaptation_brief_id,
        brief_hash: res.brief_hash,
        fidelity_mode: res.fidelity_mode || res.adaptation_brief?.fidelity_mode || input.fidelityMode || 'BALANCED',
        episode_count: (res.episode_plans || []).length,
      },
      contextPatch: {
        adaptation_plan: res,
      },
    };
  }

  _stageScreenplayCompile({ input, context }) {
    const res = compileScreenplayAndShots({
      adaptationPlan: context.adaptation_plan,
      storyGraph: context.story_graph,
      sourceSpans: context.source_spans,
      episodeNumber: input.episodeNumber || input.episode_number || 1,
      fps: input.fps || { num: 24, den: 1 },
      defaultShotSec: input.defaultShotSec || input.default_shot_sec || 7.5,
    });
    if (!res || !res.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (res && res.code) || 'SCREENPLAY_COMPILE_BLOCKED',
        message: (res && res.reason) || 'compileScreenplayAndShots blocked',
        output: res || {},
      };
    }
    const screenplaySha256 = sha256Hex(Buffer.from(String(res.fountain_text || ''), 'utf8'));
    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        screenplay_pack_id: res.screenplay_pack_id,
        screenplay_sha256: screenplaySha256,
        pack_hash: res.pack_hash,
        scene_count: (res.scene_plans || []).length,
        shot_count: (res.shot_plans || []).length,
        total_frames: res.total_frames,
        source_coverage: res.source_coverage,
      },
      contextPatch: {
        screenplay_pack_id: res.screenplay_pack_id,
        screenplay_pack_hash: res.pack_hash,
        screenplay_sha256: screenplaySha256,
        fountain_text: res.fountain_text,
        scene_plans: res.scene_plans,
        shot_plans: res.shot_plans,
        adaptation_bindings: res.adaptation_bindings,
        source_coverage: res.source_coverage,
      },
    };
  }

  // ==================== POSTPROD & MEDIA QA STAGES ====================

  _stagePreprodGate({ input }) {
    const cfg = this._getResolvedConfig();
    const rawProjectDir = input.projectDir || input.project_dir || null;
    let projectDir = null;
    if (rawProjectDir) {
      const pChk = this._validatePathValue(rawProjectDir, { field: 'input.projectDir', isDir: true });
      if (!pChk.ok) {
        return { status: 'FAILED', verdict: 'FAIL', code: pChk.code, message: pChk.message, output: pChk };
      }
      projectDir = pChk.resolved;
    }
    let preprodGateRes = null;

    if (projectDir) {
      preprodGateRes = verifyPreprodGate(projectDir, { strictV3: Boolean(input.strictV3 || input.strict_v3) });
      if (!preprodGateRes || !preprodGateRes.ok) {
        const isFail = preprodGateRes && preprodGateRes.verdict === 'FAIL';
        return {
          status: isFail ? 'FAILED' : 'BLOCKED',
          verdict: (preprodGateRes && preprodGateRes.verdict) || 'BLOCKED',
          code: (preprodGateRes && preprodGateRes.code) || 'PREPROD_GATE_FAILED',
          message:
            (preprodGateRes && (preprodGateRes.reason || (preprodGateRes.missing || []).join('; '))) ||
            'preprod-gate.cjs check failed',
          output: preprodGateRes || {},
        };
      }
    }

    const validatedImages = [];
    const validatedTakes = {};
    const refImages = Array.isArray(input.referenceImages || input.reference_images)
      ? (input.referenceImages || input.reference_images)
      : [];

    for (const imgPath of refImages) {
      const rawImg = typeof imgPath === 'string' ? imgPath : resolveTakePath(imgPath);
      const imgChk = this._validatePathValue(rawImg, { field: 'input.referenceImages', isDir: false });
      if (!imgChk.ok || !imgChk.resolved) {
        return {
          status: 'FAILED',
          verdict: 'FAIL',
          code: (imgChk && imgChk.code) || 'PIPELINE_PATH_FORBIDDEN',
          message: (imgChk && imgChk.message) || 'Invalid reference image path',
          output: imgChk || {},
        };
      }
      const absImg = imgChk.resolved;
      const vImg = validateImageMedia(absImg, { config: cfg });
      const imgPassed = Boolean(vImg && (vImg.ok === true || vImg.verdict === 'PASS'));
      if (!imgPassed) {
        const isFail = vImg && vImg.verdict === 'FAIL';
        return {
          status: isFail ? 'FAILED' : 'BLOCKED',
          verdict: (vImg && vImg.verdict) || 'FAIL',
          code: (vImg && vImg.code) || 'PREPROD_INVALID_IMAGE_ASSET',
          message: (vImg && vImg.reason) || `Invalid reference image: ${path.basename(absImg)}`,
          output: { file: path.basename(absImg), validation: vImg },
        };
      }
      validatedImages.push({
        file: path.basename(absImg),
        path: absImg,
        sha256: vImg.sha256 || sha256File(absImg),
        width: vImg.width || null,
        height: vImg.height || null,
      });
    }

    const takesMap = normalizeSelectedTakesMap(input.selectedTakesMap || input.selected_takes_map || input.selectedTakes);
    for (const [key, take] of Object.entries(takesMap)) {
      const absVid = resolveTakePath(take);
      if (!absVid) {
        return {
          status: 'BLOCKED',
          verdict: 'BLOCKED',
          code: 'TAKE_FILE_PATH_MISSING',
          message: `Selected take "${key}" is missing local file path`,
          output: { key },
        };
      }
      const vidChk = this._validatePathValue(absVid, { field: `input.selectedTakesMap.${key}`, isDir: false });
      if (!vidChk.ok) {
        return { status: 'FAILED', verdict: 'FAIL', code: vidChk.code, message: vidChk.message, output: vidChk };
      }
      const vVid = validateVideoMedia(absVid, { config: cfg });
      const vidPassed = Boolean(vVid && (vVid.ok === true || vVid.verdict === 'PASS'));
      if (!vidPassed) {
        const isFail = vVid && vVid.verdict === 'FAIL';
        return {
          status: isFail ? 'FAILED' : 'BLOCKED',
          verdict: (vVid && vVid.verdict) || 'FAIL',
          code: (vVid && vVid.code) || 'PREPROD_INVALID_VIDEO_TAKE',
          message: (vVid && vVid.reason) || `Invalid video take "${key}": ${path.basename(absVid)}`,
          output: { key, file: path.basename(absVid), validation: vVid },
        };
      }
      const realSha = vVid.sha256 || sha256File(absVid);
      if (take.sha256 && String(take.sha256).toLowerCase() !== realSha.toLowerCase()) {
        return {
          status: 'FAILED',
          verdict: 'FAIL',
          code: 'TAKE_SHA256_MISMATCH',
          message: `Take "${key}" SHA-256 mismatch (declared ${take.sha256.slice(0, 12)} vs disk ${realSha.slice(0, 12)})`,
          output: { key, declared_sha256: take.sha256, disk_sha256: realSha },
        };
      }
      const probedFrames =
        Number.isInteger(vVid.probe?.nb_frames) && vVid.probe.nb_frames > 0
          ? vVid.probe.nb_frames
          : (Number.isFinite(Number(vVid.probe?.duration_sec)) && vVid.probe?.fps_rational?.num && vVid.probe?.fps_rational?.den
            ? Math.round((Number(vVid.probe.duration_sec) * vVid.probe.fps_rational.num) / vVid.probe.fps_rational.den)
            : null);
      validatedTakes[key] = {
        ...take,
        path: absVid,
        artifact_path: absVid,
        sha256: realSha,
        source_total_frames: take.source_total_frames ?? take.nb_frames ?? probedFrames,
        nb_frames: take.nb_frames ?? probedFrames,
        duration_sec: take.duration_sec ?? vVid.duration_sec ?? vVid.probe?.duration_sec ?? null,
        media_probe: take.media_probe || vVid.probe || null,
      };
    }

    if (!projectDir && validatedImages.length === 0 && Object.keys(validatedTakes).length === 0) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'PREPROD_INPUT_REQUIRED',
        message: 'PREPROD_GATE requires projectDir, referenceImages, or selectedTakesMap to verify',
        output: {},
      };
    }

    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        project_dir_checked: Boolean(projectDir),
        validated_images_count: validatedImages.length,
        validated_takes_count: Object.keys(validatedTakes).length,
      },
      contextPatch: {
        preprod_gate: {
          ok: true,
          project_gate: preprodGateRes ? { ok: true, verdict: preprodGateRes.verdict || 'PASS' } : null,
          validated_images: validatedImages,
          validated_takes: validatedTakes,
        },
        ...(Object.keys(validatedTakes).length > 0 ? { selected_takes_map: validatedTakes } : {}),
      },
    };
  }

  /**
   * 100% $0 offline-safe gate for `full_film_pipeline`:
   * NEVER triggers paid video generation. Verifies whether every required shot already has
   * a hash-verified take on disk / SQLite; otherwise fails closed BLOCKED (`AWAITING_VERIFIED_TAKES`).
   */
  _stageGenerationDispatchCheck({ run, input, context }) {
    const plannedShots = Array.isArray(context.shot_plans) && context.shot_plans.length > 0
      ? context.shot_plans
      : Array.isArray(input.episodeManifest?.shots)
        ? input.episodeManifest.shots
        : [];

    if (plannedShots.length === 0) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'AWAITING_VERIFIED_TAKES',
        message: 'No shot_plans or episodeManifest.shots found for generation dispatch check',
        output: { paid_generation_dispatched: false, missing_shots: [], available_shots: [] },
      };
    }

    const takesMap = {
      ...normalizeSelectedTakesMap(input.selectedTakesMap || input.selected_takes_map || input.selectedTakes),
      ...(isPlainObject(context.selected_takes_map) ? context.selected_takes_map : {}),
    };

    const dbTakes = this.db.queryAll(
      `SELECT t.*, a.relative_path AS artifact_path
       FROM takes t
       LEFT JOIN artifacts a ON a.artifact_id = t.artifact_id
       WHERE t.project_id = ? AND (t.episode_id = ? OR t.episode_id IS NULL)
       ORDER BY t.updated_at DESC`,
      [run.project_id, run.episode_id]
    );

    const resolvedTakesMap = {};
    const missingShots = [];
    const availableShots = [];

    for (const shot of plannedShots) {
      const shotId = String(shot.shot_id || '');
      if (!shotId) continue;

      let candidate = takesMap[shotId] || (shot.selected_take_id ? takesMap[shot.selected_take_id] : null) || null;
      if (!candidate) {
        const dbMatch = dbTakes.find((r) => r.shot_id === shotId && r.sha256 && SHA256_HEX_RE.test(r.sha256));
        if (dbMatch && dbMatch.artifact_path) {
          candidate = {
            take_id: dbMatch.take_id,
            shot_id: shotId,
            path: dbMatch.artifact_path,
            sha256: dbMatch.sha256,
            approval_status: dbMatch.approval_status,
            approval_event_id: dbMatch.approval_event_id || null,
          };
        }
      }

      const absPath = resolveTakePath(candidate);
      if (absPath) {
        const takePathChk = this._validatePathValue(absPath, { field: `takes.${shotId}`, isDir: false });
        if (!takePathChk.ok) {
          return {
            status: 'FAILED',
            verdict: 'FAIL',
            code: takePathChk.code,
            message: takePathChk.message,
            output: takePathChk,
          };
        }
      }
      if (!candidate || !absPath || !fs.existsSync(absPath)) {
        missingShots.push({
          shot_id: shotId,
          reason: !candidate ? 'NO_TAKE_REGISTERED' : 'TAKE_FILE_NOT_FOUND_ON_DISK',
        });
        continue;
      }

      const diskSha = sha256File(absPath);
      if (candidate.sha256 && String(candidate.sha256).toLowerCase() !== diskSha.toLowerCase()) {
        missingShots.push({
          shot_id: shotId,
          take_id: candidate.take_id || null,
          reason: 'TAKE_SHA256_MISMATCH',
        });
        continue;
      }

      resolvedTakesMap[shotId] = {
        ...candidate,
        shot_id: shotId,
        take_id: candidate.take_id || shot.selected_take_id || `tk_${shotId}`,
        path: absPath,
        artifact_path: absPath,
        sha256: diskSha,
      };
      availableShots.push({
        shot_id: shotId,
        take_id: resolvedTakesMap[shotId].take_id,
        sha256: diskSha,
      });
    }

    if (missingShots.length > 0) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'AWAITING_VERIFIED_TAKES',
        message: `${missingShots.length}/${plannedShots.length} shot(s) awaiting verified takes on disk (offline $0 mode never triggers paid generation)`,
        output: {
          paid_generation_dispatched: false,
          total_shots: plannedShots.length,
          available_shots: availableShots,
          missing_shots: missingShots,
        },
      };
    }

    const baseManifest = isPlainObject(input.episodeManifest)
      ? input.episodeManifest
      : {
          episode_id: run.episode_id,
          project_id: run.project_id,
          series_id: input.series_id || run.project_id,
          fps: input.fps || { num: 24, den: 1 },
          resolution: input.resolution || { width: 1920, height: 1080 },
          ordered_shot_ids: plannedShots.map((s) => s.shot_id),
          shots: plannedShots.map((s) => ({
            ...s,
            selected_take_id: resolvedTakesMap[s.shot_id].take_id,
            sha256: resolvedTakesMap[s.shot_id].sha256,
            approval_status: resolvedTakesMap[s.shot_id].approval_status || 'APPROVED',
          })),
        };

    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        paid_generation_dispatched: false,
        total_shots: plannedShots.length,
        available_shots: availableShots,
        missing_shots: [],
      },
      contextPatch: {
        episode_manifest: baseManifest,
        selected_takes_map: resolvedTakesMap,
      },
    };
  }

  _stageEdlCompile({ run, input, context }) {
    const rawManifest = context.episode_manifest || input.episodeManifest || input.episode_manifest || null;
    const takesMap = context.selected_takes_map || normalizeSelectedTakesMap(input.selectedTakesMap || input.selected_takes_map || input.selectedTakes);

    if (!rawManifest) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'MISSING_EPISODE_MANIFEST',
        message: 'EDL_COMPILE requires episodeManifest',
        output: {},
      };
    }

    // Ensure every manifest shot has its real disk sha256 bound from validated takesMap
    const manifest = {
      ...rawManifest,
      episode_id: rawManifest.episode_id || run.episode_id,
      shots: (Array.isArray(rawManifest.shots) ? rawManifest.shots : []).map((s) => {
        const tk = takesMap[s.shot_id] || (s.selected_take_id ? takesMap[s.selected_take_id] : null) || null;
        return {
          ...s,
          selected_take_id: s.selected_take_id || (tk && tk.take_id) || null,
          sha256: s.sha256 || (tk && tk.sha256) || null,
          path: s.path || (tk && tk.path) || null,
        };
      }),
    };

    const compiled = compileEdl(manifest, takesMap, { mode: 'release' });
    if (!compiled || !compiled.ok || !compiled.edl) {
      return {
        status: compiled && compiled.verdict === 'FAIL' ? 'FAILED' : 'BLOCKED',
        verdict: (compiled && compiled.verdict) || 'BLOCKED',
        code: (compiled && compiled.code) || 'EDL_COMPILE_FAILED',
        message:
          (compiled && compiled.errors && compiled.errors.map((e) => e.message || e.code).join('; ')) ||
          'compileEdl failed',
        output: compiled || {},
      };
    }

    const updatedManifest = { ...manifest, edl_hash: compiled.edl.edl_hash };
    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        edl_hash: compiled.edl.edl_hash,
        shot_count: compiled.edl.shot_count,
        total_frames: compiled.edl.total_frames,
        total_duration_sec: compiled.edl.total_duration_sec,
        fps_label: compiled.edl.fps_label,
      },
      contextPatch: {
        edl: compiled.edl,
        episode_manifest: updatedManifest,
        selected_takes_map: takesMap,
      },
    };
  }

  _stageRenderAndNle({ run, input, context }) {
    const polLoaded = this._loadTrustedPolicy();
    if (!polLoaded.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: polLoaded.code || 'POLICY_NOT_FOUND',
        message: `Trusted policy could not be loaded from ${this.policyPath}`,
        output: polLoaded,
      };
    }

    const cfg = this._getResolvedConfig();
    const episodeManifest = context.episode_manifest || input.episodeManifest;
    const selectedTakesMap = context.selected_takes_map || normalizeSelectedTakesMap(input.selectedTakesMap || input.selected_takes_map);
    const defaultRunPostprod = this._resolveSandboxedRunWorkDir(run.run_id, 'postprod');
    if (!defaultRunPostprod.ok) {
      return {
        status: 'FAILED',
        verdict: 'FAIL',
        code: defaultRunPostprod.code,
        message: defaultRunPostprod.message,
        output: defaultRunPostprod,
      };
    }

    const rawOutputDir = input.outputDir || input.output_dir || input.workDir || input.work_dir || null;
    let outputDir = defaultRunPostprod.resolved;
    if (rawOutputDir !== null && rawOutputDir !== undefined && rawOutputDir !== '') {
      const runBase = this._resolveSandboxedRunWorkDir(run.run_id);
      if (!runBase.ok) {
        return { status: 'FAILED', verdict: 'FAIL', code: runBase.code, message: runBase.message, output: runBase };
      }
      const outChk = this._validatePathValue(rawOutputDir, {
        field: 'input.outputDir',
        isDir: true,
        relativeBase: runBase.resolved,
        requireInsideWorkRootIfRelative: true,
      });
      if (!outChk.ok || !outChk.resolved) {
        return {
          status: 'FAILED',
          verdict: 'FAIL',
          code: (outChk && outChk.code) || 'PIPELINE_PATH_FORBIDDEN',
          message: (outChk && outChk.message) || 'outputDir violates pipeline path sandbox',
          output: outChk || {},
        };
      }
      outputDir = outChk.resolved;
    }
    if (!isSafePipelineIdentifier(String(run.episode_id || ''))) {
      return {
        status: 'FAILED',
        verdict: 'FAIL',
        code: 'PIPELINE_PATH_FORBIDDEN',
        message: 'Unsafe episode_id cannot be used in output artifact filename',
        output: {},
      };
    }
    fs.mkdirSync(outputDir, { recursive: true });

    const renderRes = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap,
      outputDir,
      config: cfg,
      policy: polLoaded.policy,
      mode: 'release',
      targetNle: input.targetNle || input.target_nle || 'premiere_fcp7_v4',
      nleSourceMode: input.nleSourceMode || input.nle_source_mode || 'conformed',
      audioStems: input.audioStems || input.audio_stems || null,
      mixSuppliedStemsIntoMaster: input.mixSuppliedStemsIntoMaster !== false,
      enableDucking: input.enableDucking !== false,
      enableLoudnorm: input.enableLoudnorm !== false,
    });

    if (!renderRes || !renderRes.ok || !renderRes.master_artifact) {
      const isFail = renderRes && renderRes.verdict === 'FAIL';
      return {
        status: isFail ? 'FAILED' : 'BLOCKED',
        verdict: (renderRes && renderRes.verdict) || 'FAIL',
        code: (renderRes && renderRes.code) || 'RENDER_FAILED',
        message: (renderRes && renderRes.reason) || 'conformAndRenderLocal failed',
        output: renderRes || {},
      };
    }

    const finalEdl = renderRes.edl || context.edl;
    const edlPath = path.join(outputDir, 'edl_compiled.json');
    fs.writeFileSync(edlPath, JSON.stringify(finalEdl, null, 2), 'utf8');

    let nlePackage = renderRes.nle_package || null;
    if (!nlePackage) {
      const nleDir = path.join(outputDir, 'nle_export');
      const outXmlPath = path.join(nleDir, `${run.episode_id}.xml`);
      const outManifestPath = path.join(nleDir, `${run.episode_id}.relink.json`);
      if (
        !isPathContainedInRoot(outputDir, nleDir) ||
        !isPathContainedInRoot(outputDir, outXmlPath) ||
        !isPathContainedInRoot(outputDir, outManifestPath)
      ) {
        return {
          status: 'FAILED',
          verdict: 'FAIL',
          code: 'PIPELINE_PATH_FORBIDDEN',
          message: 'NLE export path escaped outputDir sandbox',
          output: {},
        };
      }
      fs.mkdirSync(nleDir, { recursive: true });
      const nleRes = exportNlePackage({
        edl: finalEdl,
        masterRef: renderRes.master_artifact,
        targetNle: input.targetNle || input.target_nle || 'premiere_fcp7_v4',
        outXmlPath,
        outManifestPath,
        packageRoot: outputDir,
        writeFiles: true,
        verifySourceHashes: true,
      });
      if (!nleRes || !nleRes.ok) {
        return {
          status: nleRes && nleRes.verdict === 'FAIL' ? 'FAILED' : 'BLOCKED',
          verdict: (nleRes && nleRes.verdict) || 'FAIL',
          code: (nleRes && nleRes.code) || 'NLE_EXPORT_FAILED',
          message: (nleRes && nleRes.reason) || 'exportNlePackage failed',
          output: nleRes || {},
        };
      }
      nlePackage = nleRes;
    }

    const masterPath = path.resolve(
      renderRes.master_artifact.file ||
        renderRes.master_artifact.path ||
        renderRes.master_artifact.uri_or_path ||
        path.join(outputDir, renderRes.master_artifact.relative_path || `${run.episode_id}_master.mp4`)
    );
    if (!isPathContainedInRoot(outputDir, masterPath)) {
      return {
        status: 'FAILED',
        verdict: 'FAIL',
        code: 'PIPELINE_PATH_FORBIDDEN',
        message: 'Rendered master artifact path escaped outputDir sandbox',
        output: {},
      };
    }
    const masterSha = renderRes.master_artifact.sha256 || sha256File(masterPath);
    const masterArtifact = {
      ...renderRes.master_artifact,
      artifact_id: renderRes.master_artifact.artifact_id || `art_master_${masterSha.slice(0, 12)}`,
      file: masterPath,
      path: masterPath,
      uri_or_path: masterPath,
      sha256: masterSha,
    };

    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        output_dir: outputDir,
        edl_path: edlPath,
        edl_hash: finalEdl.edl_hash,
        master_artifact_id: masterArtifact.artifact_id,
        master_path: masterPath,
        master_sha256: masterSha,
        nle_xml_path: nlePackage.xml_path || null,
        nle_relink_manifest_path: nlePackage.relink_manifest_path || null,
      },
      contextPatch: {
        output_dir: outputDir,
        edl: finalEdl,
        edl_path: edlPath,
        episode_manifest: { ...episodeManifest, edl_hash: finalEdl.edl_hash },
        master_artifact: masterArtifact,
        nle_package: nlePackage,
        audio_mix: renderRes.audio_mix || null,
      },
    };
  }

  async _stageTechnicalAndMediaQa({ run, input, context }) {
    const polLoaded = this._loadTrustedPolicy();
    if (!polLoaded.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: polLoaded.code || 'POLICY_NOT_FOUND',
        message: `Trusted policy could not be loaded from ${this.policyPath}`,
        output: polLoaded,
      };
    }
    const cfg = this._getResolvedConfig();
    const masterArtifact = context.master_artifact;
    const masterPath = masterArtifact && masterArtifact.path ? path.resolve(masterArtifact.path) : null;
    if (!masterPath || !fs.existsSync(masterPath)) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'MASTER_ARTIFACT_NOT_FOUND',
        message: 'Master artifact not found on disk before TECHNICAL_AND_MEDIA_QA',
        output: {},
      };
    }

    let qaBaseDir;
    if (context.output_dir) {
      const ctxDir = String(context.output_dir);
      const isDefaultWork = isPathContainedInRoot(this.workRoot, ctxDir);
      if (!isDefaultWork) {
        const ctxChk = this._validatePathValue(ctxDir, { field: 'context.output_dir', isDir: true });
        if (!ctxChk.ok) {
          return { status: 'FAILED', verdict: 'FAIL', code: ctxChk.code, message: ctxChk.message, output: ctxChk };
        }
        qaBaseDir = ctxChk.resolved;
      } else {
        qaBaseDir = path.resolve(ctxDir);
      }
    } else {
      const runDirChk = this._resolveSandboxedRunWorkDir(run.run_id);
      if (!runDirChk.ok) {
        return { status: 'FAILED', verdict: 'FAIL', code: runDirChk.code, message: runDirChk.message, output: runDirChk };
      }
      qaBaseDir = runDirChk.resolved;
    }
    const qaDir = path.join(qaBaseDir, 'qa');
    const visionDir = path.join(qaDir, 'vision_frames');
    if (!isPathContainedInRoot(qaBaseDir, qaDir) || !isPathContainedInRoot(qaBaseDir, visionDir)) {
      return {
        status: 'FAILED',
        verdict: 'FAIL',
        code: 'PIPELINE_PATH_FORBIDDEN',
        message: 'QA directory escaped pipeline work sandbox',
        output: {},
      };
    }
    fs.mkdirSync(visionDir, { recursive: true });

    const edl = context.edl;
    const edlHash = edl && edl.edl_hash ? edl.edl_hash : null;
    const edlPath = context.edl_path || null;
    const qaRunId = `qa_run_${run.run_id}_${crypto.randomUUID().slice(0, 8)}`;

    // 1. Real Technical QA (`technical.py`)
    const techOutPath = path.join(qaDir, 'technical_qa.json');
    const techRes = runTechnicalQa({
      masterPath,
      policyPath: this.policyPath,
      edlPath,
      outPath: techOutPath,
      runtimeMode: input.runtimeMode || input.runtime_mode || 'locked',
      skipLoudness: false,
      config: cfg,
    });
    if (!techRes || techRes.verdict === 'BLOCKED') {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (techRes && techRes.code) || 'TECHNICAL_QA_BLOCKED',
        message: (techRes && techRes.reason) || 'runTechnicalQa returned BLOCKED',
        output: { technical_qa: techRes },
      };
    }

    // 2. Real Vision Observer (`local_deterministic`, NEVER falsely claims vlm_semantic_verified=true!)
    const visionRes = await observeVideoFrames({
      videoPath: masterPath,
      shotManifest: { shot_id: 'MASTER', take_id: 'MASTER' },
      outDir: visionDir,
      backend: 'local_deterministic',
      fps: Number(input.visionFps || input.vision_fps || 1.0),
      maxFrames: Number(input.visionMaxFrames || input.vision_max_frames || 8),
      config: cfg,
    });
    if (!visionRes || !visionRes.ok || visionRes.verdict === 'BLOCKED') {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (visionRes && visionRes.code) || 'VISION_OBSERVER_BLOCKED',
        message: (visionRes && visionRes.reason) || 'observeVideoFrames returned BLOCKED',
        output: { vision_observation: visionRes },
      };
    }

    // 3. Real Audio Spectral Analyzer (`audio-analyzer.py`)
    const audioOutPath = path.join(qaDir, 'audio_analysis.json');
    const bgmExpected = Boolean(input.bgmExpected || input.bgm_expected);
    const audioArgs = [
      '--input',
      masterPath,
      '--bgm-expected',
      bgmExpected ? 'true' : 'false',
      '--out',
      audioOutPath,
    ];
    if (cfg.ffmpegBin) audioArgs.push('--ffmpeg', cfg.ffmpegBin);
    if (cfg.ffprobeBin) audioArgs.push('--ffprobe', cfg.ffprobeBin);
    const audioRes = runPythonJsonTool(cfg.pythonBin, AUDIO_ANALYZER_PY, audioArgs);
    if (!audioRes || audioRes.verdict === 'BLOCKED') {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (audioRes && audioRes.code) || 'AUDIO_ANALYZER_BLOCKED',
        message: (audioRes && audioRes.reason) || 'audio-analyzer.py returned BLOCKED',
        output: { audio_analysis: audioRes },
      };
    }

    // 4. Real Dynamic Divisor Contact Sheet (`contact-sheet.py`)
    const contactImgPath = path.join(qaDir, `${run.episode_id}_contact_sheet.jpg`);
    const contactJsonPath = path.join(qaDir, `${run.episode_id}_contact_sheet.json`);
    if (!isPathContainedInRoot(qaDir, contactImgPath) || !isPathContainedInRoot(qaDir, contactJsonPath)) {
      return {
        status: 'FAILED',
        verdict: 'FAIL',
        code: 'PIPELINE_PATH_FORBIDDEN',
        message: 'Contact sheet output path escaped QA directory sandbox',
        output: {},
      };
    }
    const framePaths = (visionRes.frames || [])
      .map((f) => f && (f.file_path || f.path))
      .filter((p) => p && fs.existsSync(p));
    const contactArgs =
      framePaths.length > 0
        ? ['--frames', ...framePaths, '--out-image', contactImgPath, '--out-json', contactJsonPath]
        : ['--video', masterPath, '--out-image', contactImgPath, '--out-json', contactJsonPath, '--fps', '1', '--max-frames', '6'];
    contactArgs.push('--shot-id', run.episode_id, '--take-id', 'MASTER');
    if (cfg.ffmpegBin) contactArgs.push('--ffmpeg', cfg.ffmpegBin);
    if (cfg.ffprobeBin) contactArgs.push('--ffprobe', cfg.ffprobeBin);
    const contactRes = runPythonJsonTool(cfg.pythonBin, CONTACT_SHEET_PY, contactArgs);
    if (!contactRes || contactRes.verdict === 'BLOCKED' || !fs.existsSync(contactImgPath)) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: (contactRes && contactRes.code) || 'CONTACT_SHEET_BLOCKED',
        message: (contactRes && contactRes.reason) || 'contact-sheet.py returned BLOCKED',
        output: { contact_sheet: contactRes },
      };
    }
    const contactSheetSha256 = contactRes.output_sha256 || sha256File(contactImgPath);

    // 5. Real Cross-Shot Continuity Check (`continuity.mjs`)
    const episodeManifest = context.episode_manifest || input.episodeManifest || {};
    const manifestShots = Array.isArray(episodeManifest.shots) ? episodeManifest.shots : [];
    const extractedFrames = (visionRes.frames || []).filter((f) => {
      const fp = f && (f.file_path || f.path);
      return Boolean(fp && fs.existsSync(fp));
    });
    const pairEvidenceFrames = [];
    for (let i = 0; i < manifestShots.length - 1; i += 1) {
      const prev = manifestShots[i];
      const next = manifestShots[i + 1];
      const tailFrame = extractedFrames[Math.min(i, Math.max(0, extractedFrames.length - 1))] || null;
      const headFrame = extractedFrames[Math.min(i + 1, Math.max(0, extractedFrames.length - 1))] || tailFrame;
      const tailFramePath = tailFrame ? (tailFrame.file_path || tailFrame.path) : null;
      const headFramePath = headFrame ? (headFrame.file_path || headFrame.path) : null;
      const tailSha = (tailFrame && (tailFrame.frame_sha256 || tailFrame.sha256 || (tailFramePath && sha256File(tailFramePath)))) || contactSheetSha256;
      const headSha = (headFrame && (headFrame.frame_sha256 || headFrame.sha256 || (headFramePath && sha256File(headFramePath)))) || contactSheetSha256;
      pairEvidenceFrames.push({
        from_shot_id: prev.shot_id,
        to_shot_id: next.shot_id,
        tail_frame_artifact_id: `frame_tail_${prev.shot_id}_${tailSha.slice(0, 8)}`,
        tail_frame_sha256: tailSha,
        head_frame_artifact_id: `frame_head_${next.shot_id}_${headSha.slice(0, 8)}`,
        head_frame_sha256: headSha,
      });
    }

    const contRes = evaluateCrossShotContinuity({
      episodeId: run.episode_id,
      runId: qaRunId,
      shots: manifestShots,
      evidenceFrames: pairEvidenceFrames,
      requireEvidenceHashes: true,
      policyVersion: polLoaded.policy_version,
      policyHash: polLoaded.policy_hash,
    });

    // Assemble V3.1 schema-compliant QA checks bound to real masterSha, edl_hash, policy_hash & detector_version
    const nowIso = toIso();
    const qaChecks = [];

    for (const rawChk of Array.isArray(techRes.checks) ? techRes.checks : []) {
      qaChecks.push({
        ...rawChk,
        episode_id: run.episode_id,
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        edl_hash: edlHash,
        subject: {
          episode_id: run.episode_id,
          shot_id: null,
          take_id: null,
          artifact_sha256: masterArtifact.sha256,
        },
      });
    }

    // Audio spectral check from real audio-analyzer.py
    qaChecks.push({
      schema_version: '1.0.0',
      run_id: qaRunId,
      episode_id: run.episode_id,
      shot_id: null,
      take_id: null,
      subject: {
        episode_id: run.episode_id,
        shot_id: null,
        take_id: null,
        artifact_sha256: masterArtifact.sha256,
      },
      check_id: 'audio.bgm_spectral',
      execution_status: 'COMPLETED',
      verdict: audioRes.verdict || 'PASS',
      applicability: true,
      reason_codes: Array.isArray(audioRes.reason_codes) ? audioRes.reason_codes : [],
      severity: 'critical',
      expected: { bgm_expected: bgmExpected },
      observed: {
        bgm_detected: Boolean(audioRes.bgm_detected),
        mean_rms_db: audioRes.metrics?.mean_rms_db ?? null,
      },
      evidence: [
        {
          artifact_id: masterArtifact.artifact_id,
          sha256: masterArtifact.sha256,
          uri_or_path: masterPath,
          observation_method: 'fft_spectral_analysis',
        },
      ],
      detector_name: 'film-core-audio-analyzer',
      detector_version: audioRes.analyzer_version || 'film-core-audio-analyzer/3.2.0',
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      edl_hash: edlHash,
      evidence_freshness: 'FRESH',
      started_at: nowIso,
      finished_at: nowIso,
      actor_type: 'service',
      actor_id: 'film-core-qa',
    });

    // Continuity check bound to real edl_hash & master artifact SHA-256
    const contEvidence = [
      ...(Array.isArray(contRes.evidence) ? contRes.evidence : []),
      {
        artifact_id: masterArtifact.artifact_id,
        sha256: masterArtifact.sha256,
        uri_or_path: masterPath,
        observation_method: 'master_timeline_continuity',
      },
    ];
    qaChecks.push({
      ...contRes,
      episode_id: run.episode_id,
      edl_hash: edlHash,
      subject: {
        episode_id: run.episode_id,
        shot_id: null,
        take_id: null,
        artifact_sha256: masterArtifact.sha256,
      },
      evidence: contEvidence,
    });

    // Optional real semantic checks when caller supplies genuine per-shot semantic observations or precomputed checks
    if (Array.isArray(input.semanticChecks || input.semantic_checks)) {
      for (const sc of input.semanticChecks || input.semantic_checks) {
        if (!sc || typeof sc !== 'object') continue;
        qaChecks.push({
          ...sc,
          episode_id: sc.episode_id || run.episode_id,
          policy_version: sc.policy_version || polLoaded.policy_version,
          policy_hash: sc.policy_hash || polLoaded.policy_hash,
          edl_hash: sc.edl_hash || edlHash,
        });
      }
    } else if (isPlainObject(input.semanticObservations || input.semantic_observations)) {
      const obsByShot = input.semanticObservations || input.semantic_observations;
      for (const shot of manifestShots) {
        const shotId = shot.shot_id;
        const takeId = shot.selected_take_id || shot.take_id || null;
        const shotSha = String(shot.sha256 || masterArtifact.sha256).toLowerCase();
        const shotObs = obsByShot[shotId] || null;
        if (!shotObs || typeof shotObs !== 'object') continue;

        const shotManifestBound = {
          ...shot,
          episode_id: run.episode_id,
          take_id: takeId,
          selected_take_id: takeId,
        };

        if (shotObs.character) {
          const charObs = (shotObs.character.observations || []).map((o, idx) => ({
            ...o,
            frame_index: o.frame_index ?? idx,
            artifact_id: o.artifact_id || `contact_${shotId}_${contactSheetSha256.slice(0, 10)}`,
            sha256: o.sha256 || contactSheetSha256,
          }));
          const cRes = evaluateCharacterCount({
            shotManifest: shotManifestBound,
            observations: charObs,
            reviewVerdict: shotObs.character.reviewVerdict || null,
            policyVersion: polLoaded.policy_version,
            policyHash: polLoaded.policy_hash,
            runId: qaRunId,
          });
          qaChecks.push({
            ...cRes,
            episode_id: run.episode_id,
            edl_hash: edlHash,
            subject: { episode_id: run.episode_id, shot_id: shotId, take_id: takeId, artifact_sha256: shotSha },
          });
        }
        if (shotObs.props) {
          const propObs = (shotObs.props.observedProps || shotObs.props.observations || []).map((o, idx) => ({
            ...o,
            frame_index: o.frame_index ?? idx,
            artifact_id: o.artifact_id || `contact_${shotId}_${contactSheetSha256.slice(0, 10)}`,
            sha256: o.sha256 || contactSheetSha256,
          }));
          const pRes = evaluatePropsAndTransform({
            shotManifest: shotManifestBound,
            observedProps: propObs,
            scriptedTransforms: shotObs.props.scriptedTransforms || null,
            reviewVerdict: shotObs.props.reviewVerdict || null,
            policyVersion: polLoaded.policy_version,
            policyHash: polLoaded.policy_hash,
            runId: qaRunId,
          });
          qaChecks.push({
            ...pRes,
            episode_id: run.episode_id,
            edl_hash: edlHash,
            subject: { episode_id: run.episode_id, shot_id: shotId, take_id: takeId, artifact_sha256: shotSha },
          });
        }
        if (shotObs.dialogue) {
          const dRes = evaluateDialogueAndVoice({
            shotManifest: shotManifestBound,
            asrTranscript: shotObs.dialogue.asrTranscript ?? null,
            asrConfidence: shotObs.dialogue.asrConfidence ?? null,
            speakerDetected: shotObs.dialogue.speakerDetected ?? null,
            voiceConfig: shotObs.dialogue.voiceConfig || null,
            humanListeningReview: shotObs.dialogue.humanListeningReview || null,
            audioSha256: shotSha,
            masterSha256: masterArtifact.sha256,
            policyVersion: polLoaded.policy_version,
            policyHash: polLoaded.policy_hash,
            runId: qaRunId,
          });
          const boundDlgEvidence = (Array.isArray(dRes.evidence) ? dRes.evidence : []).map((ev) => ({
            ...ev,
            sha256: dRes.applicability === false ? shotSha : ev.sha256,
          }));
          qaChecks.push({
            ...dRes,
            episode_id: run.episode_id,
            edl_hash: edlHash,
            evidence: boundDlgEvidence,
            subject: { episode_id: run.episode_id, shot_id: shotId, take_id: takeId, artifact_sha256: shotSha },
          });
        }
      }
    }

    const failedCheck = qaChecks.find((c) => c && c.verdict === 'FAIL');
    const provenanceObj = {
      master_sha256: masterArtifact.sha256,
      policy_hash: polLoaded.policy_hash,
      policy_version: polLoaded.policy_version,
      edl_hash: edlHash,
      detector_version: techRes.detector_version || 'film-core-technical/3.1.0',
      selected_take_hashes: Object.fromEntries(manifestShots.map((s) => [s.shot_id, s.sha256])),
    };

    const qaSummary = {
      qa_run_id: qaRunId,
      technical_verdict: techRes.verdict,
      vision_verdict: visionRes.verdict,
      vlm_semantic_verified: false,
      audio_verdict: audioRes.verdict,
      bgm_detected: Boolean(audioRes.bgm_detected),
      contact_sheet_path: contactImgPath,
      contact_sheet_sha256: contactSheetSha256,
      contact_sheet_empty_cells: contactRes.grid?.empty_cells ?? 0,
      continuity_verdict: contRes.verdict,
      checks_count: qaChecks.length,
    };

    const contextPatch = {
      qa_run_id: qaRunId,
      qa_checks: qaChecks,
      qa_summary: qaSummary,
      contact_sheet: {
        image_path: contactImgPath,
        json_path: contactJsonPath,
        sha256: contactSheetSha256,
        grid: contactRes.grid || null,
      },
      prior_qa_run: provenanceObj,
      current_provenance: provenanceObj,
    };

    if (failedCheck) {
      return {
        status: 'FAILED',
        verdict: 'FAIL',
        code: (failedCheck.reason_codes && failedCheck.reason_codes[0]) || 'TECHNICAL_OR_AUDIO_QA_FAILED',
        message: `QA check "${failedCheck.check_id}" returned FAIL (${(failedCheck.reason_codes || []).join(', ')})`,
        output: qaSummary,
        contextPatch,
      };
    }

    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: qaSummary,
      contextPatch,
    };
  }

  // ==================== SECURITY-CRITICAL HUMAN PIN & RELEASE STAGES ====================

  /**
   * Cryptographically verify SQLite `approvals` rows via out-of-band HMAC secret.
   * Fail-closed anti-revocation-bypass guarantees (V34-CRIT-02):
   *   - Vector C: True UTC epoch parsing (`' '` vs `'T'`, fractional secs, TZ) sorted by `(epochMs ASC, rowid ASC)`.
   *   - Vector B: Subject-type equivalence groups (`screenplay`/`adaptation`/`master`/`release` share
   *     `episode_release_group::${episode_id}::${subject_hash}`; takes share `take::${episode_id}::${take_id}::${subject_hash}`).
   *   - Vector A: Every `REVOKED`/`REJECTED` row is recorded permanently as a veto at `(epochMs, rowid)`;
   *     a forged/invalid/expired `APPROVED` row NEVER overwrites a revocation, and an authentic `APPROVED`
   *     row is accepted ONLY if it passes all HMAC/actor/policy/expiry checks AND has NO newer-or-equal
   *     `REVOKED`/`REJECTED` veto in the same equivalence group!
   */
  _verifySqliteHumanApprovals({ episodeId, policyHash, nowMs = Date.now() }) {
    const cleanEpisodeId = String(episodeId);
    const rawRows = this.db.queryAll(
      `SELECT rowid AS _rowid, * FROM approvals
       WHERE episode_id = ?
          OR subject_id = ?
          OR (episode_id IS NULL AND UPPER(COALESCE(decision, '')) IN ('REVOKED', 'REJECTED'))
       ORDER BY rowid ASC`,
      [cleanEpisodeId, cleanEpisodeId]
    );

    const enrichedRows = rawRows.map((row) => ({
      ...row,
      _rowid: Number(row._rowid || 0),
      _epochMs: parseApprovalTimestampMs(row.created_at),
      _decision: String(row.decision || '').trim().toUpperCase(),
      _groupKey: computeApprovalGroupKey(row, cleanEpisodeId),
    }));

    // True chronological ordering by (epochMs ASC, rowid ASC) — immune to SQLite ' ' vs 'T' string sort
    enrichedRows.sort((a, b) => {
      const ea = a._epochMs !== null ? a._epochMs : Number.MAX_SAFE_INTEGER;
      const eb = b._epochMs !== null ? b._epochMs : Number.MAX_SAFE_INTEGER;
      if (ea !== eb) return ea - eb;
      return a._rowid - b._rowid;
    });

    const verified = [];
    const rejected = [];
    const verifiedSessionIds = new Set();

    // Pass 1: Collect ALL REVOKED/REJECTED vetoes per equivalence group (never overwritten by forged rows!)
    const vetoesByGroup = new Map();
    for (const row of enrichedRows) {
      if (row._decision === 'REVOKED' || row._decision === 'REJECTED') {
        const rowEp = row.episode_id !== null && row.episode_id !== undefined ? String(row.episode_id).trim() : '';
        if (rowEp && rowEp !== cleanEpisodeId) continue;
        if (!vetoesByGroup.has(row._groupKey)) vetoesByGroup.set(row._groupKey, []);
        vetoesByGroup.get(row._groupKey).push(row);
        rejected.push({ approval_id: row.approval_id, reason: `DECISION_${row._decision}` });
      }
    }

    // Pass 2: Validate each non-veto row independently, then enforce that NO veto in the same group is >= its (epochMs, rowid)
    for (const row of enrichedRows) {
      const decision = row._decision;
      if (decision === 'REVOKED' || decision === 'REJECTED') {
        continue;
      }
      if (decision !== 'APPROVED') {
        rejected.push({ approval_id: row.approval_id, reason: `DECISION_${decision || 'UNKNOWN'}` });
        continue;
      }

      const actorType = String(row.actor_type || '').toLowerCase();
      if (actorType !== 'human') {
        rejected.push({ approval_id: row.approval_id, reason: 'NON_HUMAN_ACTOR_TYPE' });
        continue;
      }

      if (String(row.auth_source || '') !== 'authenticated_human_session') {
        rejected.push({ approval_id: row.approval_id, reason: 'INVALID_AUTH_SOURCE' });
        continue;
      }

      // Fail-closed strict binding (NO backfilling NULL episode_id or policy_hash!)
      if (!row.episode_id || String(row.episode_id) !== cleanEpisodeId) {
        rejected.push({ approval_id: row.approval_id, reason: 'APPROVAL_EPISODE_MISMATCH_OR_NULL' });
        continue;
      }
      if (!row.policy_hash || String(row.policy_hash) !== String(policyHash)) {
        rejected.push({ approval_id: row.approval_id, reason: 'APPROVAL_POLICY_HASH_MISMATCH_OR_NULL' });
        continue;
      }

      if (row.expires_at) {
        const expMs = parseApprovalTimestampMs(row.expires_at);
        if (!Number.isFinite(expMs) || expMs <= nowMs) {
          rejected.push({ approval_id: row.approval_id, reason: 'APPROVAL_EXPIRED' });
          continue;
        }
      }

      const sessionId = typeof row.session_id === 'string' && row.session_id.trim() ? row.session_id.trim() : null;
      const hmacProof = typeof row.hmac_proof === 'string' && row.hmac_proof.trim() ? row.hmac_proof.trim() : null;
      if (!sessionId || !hmacProof || !this.hmacSecret) {
        rejected.push({
          approval_id: row.approval_id,
          reason: !this.hmacSecret ? 'MISSING_OUT_OF_BAND_HMAC_SECRET' : 'MISSING_SESSION_OR_HMAC_PROOF',
        });
        continue;
      }

      const authCtx = resolveOutOfBandCliAuthContext({
        authSessionProof: hmacProof,
        env: { FILM_HUMAN_AUTH_HMAC_SECRET: this.hmacSecret },
      });
      if (!authCtx || authCtx.verified !== true || authCtx.session_id !== sessionId) {
        rejected.push({ approval_id: row.approval_id, reason: 'INVALID_HMAC_SESSION_PROOF' });
        continue;
      }

      // Enforce immutable revocation veto: ANY REVOKED/REJECTED row in the same equivalence group
      // with (epochMs, rowid) >= this authentic approval permanently invalidates this approval!
      const groupVetoes = vetoesByGroup.get(row._groupKey) || [];
      const supersedingVeto = groupVetoes.find((v) => isApprovalOrderGte(v, row));
      if (supersedingVeto) {
        rejected.push({
          approval_id: row.approval_id,
          reason: `SUPERSEDED_BY_${supersedingVeto._decision}`,
        });
        continue;
      }

      verifiedSessionIds.add(sessionId);
      verified.push({
        approval_id: row.approval_id,
        subject_type: String(row.subject_type || '').toLowerCase(),
        scope: row.scope || (String(row.subject_type || '').toLowerCase() === 'take' ? 'take' : 'master'),
        subject_id: row.subject_id,
        take_id: String(row.subject_type || '').toLowerCase() === 'take' ? row.subject_id : null,
        shot_id: row.shot_id || null,
        episode_id: row.episode_id,
        subject_hash: String(row.subject_hash || '').toLowerCase(),
        policy_version: row.policy_version,
        policy_hash: row.policy_hash,
        actor_type: 'human',
        actor_id: row.actor_id,
        auth_source: 'authenticated_human_session',
        session_id: sessionId,
        decision: 'APPROVED',
        reason: row.reason || null,
        expires_at: row.expires_at || null,
        created_at: row.created_at,
      });
    }

    return { verified, rejected, verifiedSessionIds };
  }

  _stageHumanPinGate({ run, context }) {
    const polLoaded = this._loadTrustedPolicy();
    if (!polLoaded.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: polLoaded.code || 'POLICY_NOT_FOUND',
        message: `Trusted policy missing at ${this.policyPath}`,
        output: polLoaded,
      };
    }

    const { verified, rejected, verifiedSessionIds } = this._verifySqliteHumanApprovals({
      episodeId: run.episode_id,
      policyHash: polLoaded.policy_hash,
    });

    if (run.pipeline_type === 'novel_to_film_offline') {
      const targetHash = String(context.screenplay_sha256 || '').toLowerCase();
      if (!SHA256_HEX_RE.test(targetHash)) {
        return {
          status: 'BLOCKED',
          verdict: 'BLOCKED',
          code: 'MISSING_SCREENPLAY_HASH',
          message: 'SCREENPLAY_COMPILE must produce screenplay_sha256 before HUMAN_PIN_GATE',
          output: {},
        };
      }

      const matched = verified.filter(
        (a) =>
          a.subject_hash === targetHash &&
          ['screenplay', 'master', 'release', 'adaptation'].includes(a.subject_type)
      );

      if (matched.length === 0) {
        return {
          status: 'AWAITING_HUMAN_PIN',
          verdict: 'REVIEW',
          code: 'AWAITING_HUMAN_PIN',
          message: `Awaiting out-of-band HMAC-signed Human Pin approval for screenplay_sha256=${targetHash.slice(0, 12)} (episode=${run.episode_id})`,
          output: {
            awaiting_subjects: [
              {
                scope: 'screenplay',
                subject_type: 'screenplay',
                subject_id: run.episode_id,
                subject_hash: targetHash,
                episode_id: run.episode_id,
                policy_hash: polLoaded.policy_hash,
              },
            ],
            verified_count: 0,
            rejected_approvals: rejected,
          },
        };
      }

      return {
        status: 'SUCCEEDED',
        verdict: 'PASS',
        output: {
          verified: true,
          scope: 'screenplay',
          subject_hash: targetHash,
          policy_hash: polLoaded.policy_hash,
          approval_ids: matched.map((a) => a.approval_id),
          verified_session_ids: [...verifiedSessionIds],
        },
        contextPatch: {
          human_pin: {
            verified: true,
            scope: 'screenplay',
            subject_hash: targetHash,
            policy_hash: polLoaded.policy_hash,
            approval_ids: matched.map((a) => a.approval_id),
            verified_session_ids: [...verifiedSessionIds],
          },
        },
      };
    }

    // episode_postprod_qa & full_film_pipeline: require HMAC-verified Human Pin for master AND all selected takes!
    const masterHash = String(context.master_artifact?.sha256 || '').toLowerCase();
    if (!SHA256_HEX_RE.test(masterHash)) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'MISSING_MASTER_HASH',
        message: 'RENDER_AND_NLE must produce master_artifact.sha256 before HUMAN_PIN_GATE',
        output: {},
      };
    }

    const masterApprovals = verified.filter(
      (a) => a.subject_hash === masterHash && ['master', 'release'].includes(a.subject_type)
    );

    const manifestShots = Array.isArray(context.episode_manifest?.shots) ? context.episode_manifest.shots : [];
    const missingTakePins = [];
    const matchedTakeApprovals = [];

    for (const shot of manifestShots) {
      const takeId = shot.selected_take_id || shot.take_id || null;
      const takeSha = String(shot.sha256 || '').toLowerCase();
      if (!takeId || !SHA256_HEX_RE.test(takeSha)) {
        missingTakePins.push({
          scope: 'take',
          shot_id: shot.shot_id,
          take_id: takeId,
          reason: 'MISSING_TAKE_OR_HASH',
        });
        continue;
      }
      const hit = verified.find(
        (a) =>
          a.subject_type === 'take' &&
          a.subject_id === takeId &&
          a.subject_hash === takeSha &&
          (!a.shot_id || a.shot_id === shot.shot_id)
      );
      if (!hit) {
        missingTakePins.push({
          scope: 'take',
          subject_type: 'take',
          shot_id: shot.shot_id,
          subject_id: takeId,
          subject_hash: takeSha,
          episode_id: run.episode_id,
          policy_hash: polLoaded.policy_hash,
        });
      } else {
        matchedTakeApprovals.push(hit);
      }
    }

    const awaitingSubjects = [];
    if (masterApprovals.length === 0) {
      awaitingSubjects.push({
        scope: 'master',
        subject_type: 'master',
        subject_id: run.episode_id,
        subject_hash: masterHash,
        episode_id: run.episode_id,
        policy_hash: polLoaded.policy_hash,
      });
    }
    awaitingSubjects.push(...missingTakePins);

    if (awaitingSubjects.length > 0) {
      return {
        status: 'AWAITING_HUMAN_PIN',
        verdict: 'REVIEW',
        code: 'AWAITING_HUMAN_PIN',
        message: `Awaiting out-of-band HMAC-signed Human Pin approval for ${awaitingSubjects.length} subject(s) (master & selected takes)`,
        output: {
          awaiting_subjects: awaitingSubjects,
          verified_master_approvals: masterApprovals.map((a) => a.approval_id),
          verified_take_approvals: matchedTakeApprovals.map((a) => a.approval_id),
          rejected_approvals: rejected,
        },
      };
    }

    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        verified: true,
        scope: 'master_and_takes',
        master_sha256: masterHash,
        policy_hash: polLoaded.policy_hash,
        master_approval_ids: masterApprovals.map((a) => a.approval_id),
        take_approval_ids: matchedTakeApprovals.map((a) => a.approval_id),
        verified_session_ids: [...verifiedSessionIds],
      },
      contextPatch: {
        human_pin: {
          verified: true,
          scope: 'master_and_takes',
          master_sha256: masterHash,
          policy_hash: polLoaded.policy_hash,
          master_approval_ids: masterApprovals.map((a) => a.approval_id),
          take_approval_ids: matchedTakeApprovals.map((a) => a.approval_id),
          verified_session_ids: [...verifiedSessionIds],
        },
      },
    };
  }

  _stageReleaseFinalize({ run, steps, context }) {
    const humanPinStep = steps.find((s) => s.stage_name === 'HUMAN_PIN_GATE');
    if (!humanPinStep || humanPinStep.status !== 'SUCCEEDED') {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'HUMAN_PIN_GATE_REQUIRED',
        message: 'RELEASE_FINALIZE cannot execute before HUMAN_PIN_GATE has SUCCEEDED',
        output: {},
      };
    }

    const polLoaded = this._loadTrustedPolicy();
    if (!polLoaded.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: polLoaded.code || 'POLICY_NOT_FOUND',
        message: `Trusted policy missing at ${this.policyPath}`,
        output: polLoaded,
      };
    }

    // Re-verify Human Pin directly against SQLite (catches post-gate revocation!)
    const targetHash = String(context.screenplay_sha256 || '').toLowerCase();
    const { verified } = this._verifySqliteHumanApprovals({
      episodeId: run.episode_id,
      policyHash: polLoaded.policy_hash,
    });
    const activePins = verified.filter(
      (a) =>
        a.subject_hash === targetHash &&
        ['screenplay', 'master', 'release', 'adaptation'].includes(a.subject_type)
    );
    if (activePins.length === 0) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'HUMAN_PIN_REVOKED_OR_MISSING',
        message: 'Verified Human Pin approval is no longer active in SQLite approvals',
        output: {},
      };
    }

    const finalizedManifest = {
      schema_version: '1.0.0',
      manifest_type: 'novel_to_film_finalized_screenplay',
      orchestrator_version: PIPELINE_ORCHESTRATOR_VERSION,
      run_id: run.run_id,
      project_id: run.project_id,
      episode_id: run.episode_id,
      source_work_id: context.source_work?.source_work_id || null,
      source_revision_sha256: context.source_revision?.content_sha256 || null,
      adaptation_brief_hash: context.adaptation_plan?.brief_hash || null,
      screenplay_pack_id: context.screenplay_pack_id || null,
      screenplay_pack_hash: context.screenplay_pack_hash || null,
      screenplay_sha256: targetHash,
      scene_count: (context.scene_plans || []).length,
      shot_count: (context.shot_plans || []).length,
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      human_pin_approval_ids: activePins.map((a) => a.approval_id),
      finalized_at: toIso(),
    };
    const finalizedManifestHash = computeCanonicalSha256(finalizedManifest);

    return {
      status: 'SUCCEEDED',
      verdict: 'PASS',
      output: {
        finalized_manifest_hash: finalizedManifestHash,
        finalized_manifest: finalizedManifest,
      },
      contextPatch: {
        finalized_manifest: finalizedManifest,
        finalized_manifest_hash: finalizedManifestHash,
      },
    };
  }

  _stageReleaseGate({ run, steps, context }) {
    const humanPinStep = steps.find((s) => s.stage_name === 'HUMAN_PIN_GATE');
    if (!humanPinStep || humanPinStep.status !== 'SUCCEEDED') {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'HUMAN_PIN_GATE_REQUIRED',
        message: 'RELEASE_GATE cannot execute before HUMAN_PIN_GATE has SUCCEEDED',
        output: {},
      };
    }

    const polLoaded = this._loadTrustedPolicy();
    if (!polLoaded.ok) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: polLoaded.code || 'POLICY_NOT_FOUND',
        message: `Trusted policy missing at ${this.policyPath}`,
        output: polLoaded,
      };
    }

    const masterArtifact = context.master_artifact;
    const edl = context.edl;
    const rawManifest = context.episode_manifest;
    const takesMap = context.selected_takes_map || {};
    if (!masterArtifact || !rawManifest) {
      return {
        status: 'BLOCKED',
        verdict: 'BLOCKED',
        code: 'MISSING_RELEASE_INPUTS',
        message: 'RELEASE_GATE requires master_artifact and episode_manifest in checkpoint context',
        output: {},
      };
    }

    // Re-read & cryptographically verify SQLite approvals fresh (ZERO backfilling!)
    const { verified, verifiedSessionIds } = this._verifySqliteHumanApprovals({
      episodeId: run.episode_id,
      policyHash: polLoaded.policy_hash,
    });

    const masterApprovals = verified.filter(
      (a) =>
        a.subject_hash === String(masterArtifact.sha256 || '').toLowerCase() &&
        ['master', 'release'].includes(a.subject_type)
    );
    const takeApprovals = verified.filter((a) => a.subject_type === 'take');

    // Bind verified take approval_event_id & real disk artifact paths onto episodeManifest.shots
    const artifactRegistry = {};
    artifactRegistry[masterArtifact.artifact_id] = {
      artifact_id: masterArtifact.artifact_id,
      path: masterArtifact.path,
      sha256: masterArtifact.sha256,
    };

    const hydratedShots = (Array.isArray(rawManifest.shots) ? rawManifest.shots : []).map((s) => {
      const tk = takesMap[s.shot_id] || (s.selected_take_id ? takesMap[s.selected_take_id] : null) || null;
      const takeId = s.selected_take_id || (tk && tk.take_id) || null;
      const takeSha = String(s.sha256 || (tk && tk.sha256) || '').toLowerCase();
      const takePath = s.path || (tk && tk.path) || null;
      const takeArtId = s.artifact_id || (takeId ? `art_${s.shot_id}_${takeId}` : null);
      if (takeArtId && takePath && takeSha) {
        artifactRegistry[takeArtId] = { artifact_id: takeArtId, path: takePath, sha256: takeSha };
      }
      const matchedTakePin = takeApprovals.find(
        (a) => a.subject_id === takeId && a.subject_hash === takeSha && (!a.shot_id || a.shot_id === s.shot_id)
      );
      return {
        ...s,
        selected_take_id: takeId,
        artifact_id: takeArtId,
        path: takePath,
        sha256: takeSha,
        approval_status: matchedTakePin ? 'APPROVED' : s.approval_status,
        approval_event_id: matchedTakePin ? matchedTakePin.approval_id : s.approval_event_id || null,
      };
    });

    const episodeManifest = {
      ...rawManifest,
      episode_id: run.episode_id,
      edl_hash: (edl && edl.edl_hash) || rawManifest.edl_hash || null,
      shots: hydratedShots,
    };

    const trustedAuthContext =
      verifiedSessionIds.size > 0
        ? {
            type: 'human_session',
            verified: true,
            source: 'host_out_of_band_hmac_session',
            pid: process.pid,
            host: os.hostname(),
          }
        : {
            type: 'unverified_cli_or_agent',
            verified: false,
            source: 'orchestrator_no_verified_session',
            pid: process.pid,
            host: os.hostname(),
          };

    const gateRes = evaluateReleaseGate({
      episodeManifest,
      masterArtifact,
      edl,
      qaChecks: Array.isArray(context.qa_checks) ? context.qa_checks : [],
      approvals: masterApprovals,
      takeApprovals,
      policy: polLoaded.policy,
      priorQaRun: context.prior_qa_run || null,
      currentProvenance: context.current_provenance || null,
      trustedAuthContext,
      verifiedSessionIds,
      approvalStore: this.db,
      allowInlineHumanSession: false,
      verifyArtifacts: true,
      artifactRegistry,
      baseDir: context.output_dir || this.workRoot,
      studioRoot: this.studioRoot,
    });

    const verdict = String(gateRes?.verdict || gateRes?.aggregate_verdict || 'BLOCKED').toUpperCase();
    const firstCode =
      (Array.isArray(gateRes?.reason_codes) && gateRes.reason_codes[0]) ||
      gateRes?.code ||
      null;

    if (verdict === 'PASS' && gateRes?.release_manifest) {
      return {
        status: 'SUCCEEDED',
        verdict: 'PASS',
        output: {
          verdict: 'PASS',
          exit_code: EXIT_CODES.PASS,
          manifest_hash: gateRes.manifest_hash || gateRes.release_manifest.manifest_hash || null,
          release_manifest: gateRes.release_manifest,
          policy_version: polLoaded.policy_version,
          policy_hash: polLoaded.policy_hash,
        },
        contextPatch: {
          release_gate_result: {
            verdict: 'PASS',
            exit_code: EXIT_CODES.PASS,
            manifest_hash: gateRes.manifest_hash || gateRes.release_manifest.manifest_hash || null,
          },
          release_manifest: gateRes.release_manifest,
        },
      };
    }

    return {
      status: verdict === 'FAIL' ? 'FAILED' : 'BLOCKED',
      verdict,
      code: firstCode || (verdict === 'FAIL' ? 'RELEASE_GATE_FAILED' : 'RELEASE_GATE_BLOCKED'),
      message: `evaluateReleaseGate returned ${verdict}: ${(gateRes?.reason_codes || []).join(', ') || gateRes?.reason || 'blocked'}`,
      output: {
        verdict,
        exit_code: gateRes?.exit_code ?? EXIT_CODES[verdict] ?? EXIT_CODES.BLOCKED,
        reason_codes: gateRes?.reason_codes || [],
        release_manifest: null,
      },
      contextPatch: {
        release_gate_result: {
          verdict,
          exit_code: gateRes?.exit_code ?? EXIT_CODES[verdict] ?? EXIT_CODES.BLOCKED,
          reason_codes: gateRes?.reason_codes || [],
        },
      },
    };
  }
}

export default PipelineOrchestrator;
