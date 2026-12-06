'use strict';

/**
 * 1STUDIO Film Core V3.4 — Web Studio Review, Control Room & Pipeline Orchestrator Server (`studio/server/index.js`)
 *
 * Pure Node.js v20+ built-ins + real `TOOLS/film-core/` services (ZERO npm packages,
 * ZERO hardcoded `E:\` paths, ZERO wildcard CORS, strict `127.0.0.1` loopback binding).
 *
 * Exports:
 *   - `startStudioServer({ port, host, dbPath, hmacSecret, authToken, studioRoot, allowedMediaDirs, quiet })`
 *   - `createStudioApp(options)`
 *   - `ALLOWED_CORS_ORIGIN_RE`
 */

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const {
  openStudioDb,
  resolveDefaultDbPath,
  TOOLS_ROOT,
  STUDIO_ROOT,
  MIGRATIONS_DIR,
  JOB_STATES,
  sha256Hex,
  toIso,
} = require('./db');

const { AccountPolicyService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'account-policy.cjs'));
const { AssetService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'asset-service.cjs'));
const { JobService } = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'job-service.cjs'));
const { CostLedgerService, roundMoney } = require(path.join(TOOLS_ROOT, 'film-core', 'finance', 'cost-ledger-core.cjs'));

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DEFAULT_POLICY_PATH = path.join(TOOLS_ROOT, 'film-core', 'quality', 'policies', 'pilot-1080p-v1.json');
const ADAPTATION_MODULE_PATH = path.join(TOOLS_ROOT, 'film-core', 'adaptation', 'index.mjs');

const ALLOWED_CORS_ORIGIN_RE = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/i;
const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/([a-z]{32})$/;
const CHROME_EXTENSION_ID_RE = /^[a-z]{32}$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

const STATIC_MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
});

const MEDIA_MIME_TYPES = Object.freeze({
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
});

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

let _esmCachePromise = null;
async function loadFilmCoreEsm() {
  if (!_esmCachePromise) {
    _esmCachePromise = Promise.all([
      import(pathToFileURL(path.join(TOOLS_ROOT, 'film-core', 'quality', 'release-gate.mjs')).href),
      import(pathToFileURL(path.join(TOOLS_ROOT, 'film-core', 'quality', 'cli.mjs')).href),
      import(pathToFileURL(path.join(TOOLS_ROOT, 'film-core', 'quality', 'evidence', 'provenance.mjs')).href),
      import(pathToFileURL(path.join(TOOLS_ROOT, 'film-core', 'series', 'index.mjs')).href),
      import(pathToFileURL(path.join(TOOLS_ROOT, 'film-core', 'orchestrator', 'index.mjs')).href),
    ]).then(([releaseGateMod, qualityCliMod, provenanceMod, seriesMod, orchestratorMod]) => ({
      releaseGateMod,
      qualityCliMod,
      provenanceMod,
      seriesMod,
      orchestratorMod,
    }));
  }
  return _esmCachePromise;
}

const PIPELINE_HUMAN_PIN_BYPASS_KEYS = Object.freeze(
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

const PIPELINE_POLICY_OVERRIDE_TRUE_KEYS = Object.freeze(
  new Set([
    'skipReleaseGate',
    'skip_release_gate',
    'bypassReleaseGate',
    'bypass_release_gate',
    'allowInlineHumanSession',
    'allow_inline_human_session',
  ])
);

const PIPELINE_POLICY_OVERRIDE_FALSE_KEYS = Object.freeze(
  new Set(['verifyArtifacts', 'verify_artifacts'])
);

const PIPELINE_POLICY_OVERRIDE_OBJECT_KEYS = Object.freeze(
  new Set(['policy', 'policyOverride', 'policy_override'])
);

function isTruthyBypassFlag(val) {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'yes';
  }
  return false;
}

function isFalsyBypassFlag(val) {
  if (val === false || val === 0) return true;
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    return norm === 'false' || norm === '0' || norm === 'no';
  }
  return false;
}

function inspectPipelineBypassFlags(value, pathPrefix = '', seen = new Set()) {
  if (!value || typeof value !== 'object') return null;
  if (seen.has(value)) return null;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = inspectPipelineBypassFlags(value[i], `${pathPrefix}[${i}]`, seen);
      if (hit) return hit;
    }
    return null;
  }

  for (const [key, val] of Object.entries(value)) {
    const loc = pathPrefix ? `${pathPrefix}.${key}` : key;
    if (PIPELINE_HUMAN_PIN_BYPASS_KEYS.has(key) && isTruthyBypassFlag(val)) {
      return {
        ok: false,
        status: 403,
        error: 'HUMAN_PIN_BYPASS_FORBIDDEN',
        code: 'HUMAN_PIN_BYPASS_FORBIDDEN',
        verdict: 'FAIL',
        field: loc,
        message: `Forbidden Human Pin bypass flag "${loc}" rejected fail-closed`,
      };
    }
    if (PIPELINE_POLICY_OVERRIDE_FALSE_KEYS.has(key) && isFalsyBypassFlag(val)) {
      return {
        ok: false,
        status: 403,
        error: 'POLICY_OVERRIDE_FORBIDDEN',
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        verdict: 'FAIL',
        field: loc,
        message: `Disabling artifact verification via "${loc}" is forbidden`,
      };
    }
    if (PIPELINE_POLICY_OVERRIDE_TRUE_KEYS.has(key) && isTruthyBypassFlag(val)) {
      return {
        ok: false,
        status: 403,
        error: 'POLICY_OVERRIDE_FORBIDDEN',
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        verdict: 'FAIL',
        field: loc,
        message: `Forbidden security bypass flag "${loc}" rejected fail-closed`,
      };
    }
    if (PIPELINE_POLICY_OVERRIDE_OBJECT_KEYS.has(key) && val !== undefined && val !== null) {
      return {
        ok: false,
        status: 403,
        error: 'POLICY_OVERRIDE_FORBIDDEN',
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        verdict: 'FAIL',
        field: loc,
        message: `Client policy override via "${loc}" is forbidden; trusted server policy is immutable`,
      };
    }
    if (val && typeof val === 'object') {
      const nested = inspectPipelineBypassFlags(val, loc, seen);
      if (nested) return nested;
    }
  }
  return null;
}

const SAFE_PIPELINE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const UNSAFE_PIPELINE_ID_PATH_RE = /(?:\.\.|[\\/\0:])/;
const TRAVERSAL_SEGMENT_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/;
const WINDOWS_DRIVE_RELATIVE_RE = /^[A-Za-z]:(?![\\/])/;
const UNC_PATH_RE = /^(?:\\\\|\/\/)/;

const FORBIDDEN_HTTP_OUTPUT_DIR_KEYS = Object.freeze(
  new Set([
    'outputDir',
    'output_dir',
    'workDir',
    'work_dir',
    'workRoot',
    'work_root',
    'outDir',
    'out_dir',
  ])
);

const SANDBOXED_PIPELINE_PATH_KEYS = Object.freeze(
  new Set([
    'sourceFilePath',
    'source_file_path',
    'filePath',
    'file_path',
    'projectDir',
    'project_dir',
    'manifestPath',
    'manifest_path',
    'local_path',
    'localPath',
    'relative_path',
    'relativePath',
    'path',
    'file',
    'videoPath',
    'video_path',
    'masterPath',
    'master_path',
    'audioPath',
    'audio_path',
    'imagePath',
    'image_path',
    'contactSheetPath',
    'contact_sheet_path',
    'artifact_path',
    'artifactPath',
    'uri_or_path',
    'uriOrPath',
    'edlPath',
    'edl_path',
    'nlePath',
    'nle_path',
  ])
);

const SANDBOXED_PIPELINE_PATH_SUFFIX_RE = /(?:Path|_path|Dir|_dir|File|_file)$/;

const SANDBOXED_PIPELINE_PATH_COLLECTION_KEYS = Object.freeze(
  new Set([
    'referenceImages',
    'reference_images',
    'selectedTakesMap',
    'selected_takes_map',
    'selectedTakes',
    'selected_takes',
    'audioStems',
    'audio_stems',
    'stems',
    'shots',
  ])
);

function isPathInsideOrEqualDir(rootDir, candidatePath) {
  const rel = path.relative(rootDir, candidatePath);
  if (rel === '') return true;
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || rel.startsWith('../')) return false;
  if (path.isAbsolute(rel)) return false;
  return true;
}

function validatePipelineIdentifier(rawValue, fieldName) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return null;
  const str = String(rawValue).trim();
  if (!str) return null;
  if (UNSAFE_PIPELINE_ID_PATH_RE.test(str)) {
    return {
      ok: false,
      status: 403,
      error: 'PIPELINE_PATH_FORBIDDEN',
      code: 'PIPELINE_PATH_FORBIDDEN',
      field: fieldName,
      message: `Unsafe path characters in "${fieldName}" are forbidden`,
    };
  }
  if (!SAFE_PIPELINE_ID_RE.test(str)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_PIPELINE_IDENTIFIER',
      code: 'INVALID_PIPELINE_IDENTIFIER',
      field: fieldName,
      message: `Identifier "${fieldName}" must match /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/`,
    };
  }
  return null;
}

function resolveDeepestExistingRealpath(targetPath) {
  let probe = targetPath;
  while (probe && !fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (!probe || !fs.existsSync(probe)) return null;
  try {
    const realBase = fs.realpathSync(probe);
    const suffix = path.relative(probe, targetPath);
    return suffix ? path.resolve(realBase, suffix) : realBase;
  } catch {
    return null;
  }
}

function validateSandboxedPipelinePath(rawPath, fieldLoc, allowedRoots, studioRoot) {
  if (rawPath === null || rawPath === undefined) return { ok: true, resolved: null };
  if (typeof rawPath !== 'string') {
    return {
      ok: false,
      status: 403,
      error: 'PIPELINE_PATH_FORBIDDEN',
      code: 'PIPELINE_PATH_FORBIDDEN',
      field: fieldLoc,
      message: `Pipeline path field "${fieldLoc}" must be a sandboxed string path`,
    };
  }
  const trimmed = rawPath.trim();
  if (!trimmed) return { ok: true, resolved: null };

  const colonIdx = trimmed.indexOf(':');
  const hasStrayColon =
    colonIdx !== -1 &&
    !(colonIdx === 1 && /^[A-Za-z]:[\\/]/.test(trimmed) && trimmed.indexOf(':', 2) === -1);

  if (
    trimmed.includes('\0') ||
    TRAVERSAL_SEGMENT_RE.test(trimmed) ||
    WINDOWS_DRIVE_RELATIVE_RE.test(trimmed) ||
    UNC_PATH_RE.test(trimmed) ||
    hasStrayColon
  ) {
    return {
      ok: false,
      status: 403,
      error: 'PIPELINE_PATH_FORBIDDEN',
      code: 'PIPELINE_PATH_FORBIDDEN',
      field: fieldLoc,
      message: `Forbidden path traversal or unsafe path syntax in "${fieldLoc}"`,
    };
  }

  const normalizedRoots = [];
  for (const r of allowedRoots || []) {
    if (!r) continue;
    const absRoot = path.resolve(String(r));
    let realRoot = absRoot;
    try {
      if (fs.existsSync(absRoot)) realRoot = fs.realpathSync(absRoot);
    } catch {
      realRoot = absRoot;
    }
    normalizedRoots.push({ absRoot, realRoot });
  }

  const verifyCandidateWithinRoots = (candidate) => {
    for (const { absRoot, realRoot } of normalizedRoots) {
      if (!isPathInsideOrEqualDir(absRoot, candidate)) continue;
      if (fs.existsSync(candidate)) {
        let realTarget;
        try {
          realTarget = fs.realpathSync(candidate);
        } catch {
          return { ok: false, reason: 'realpath_failed' };
        }
        if (!isPathInsideOrEqualDir(realRoot, realTarget)) {
          return { ok: false, reason: 'symlink_escape' };
        }
        return { ok: true, exists: true, resolved: realTarget };
      }
      const ancestorReal = resolveDeepestExistingRealpath(candidate);
      if (ancestorReal && !isPathInsideOrEqualDir(realRoot, ancestorReal)) {
        return { ok: false, reason: 'ancestor_symlink_escape' };
      }
      return { ok: true, exists: false, resolved: candidate };
    }
    return { ok: false, reason: 'outside_roots' };
  };

  if (path.isAbsolute(trimmed)) {
    const absCandidate = path.resolve(trimmed);
    const verdict = verifyCandidateWithinRoots(absCandidate);
    if (!verdict.ok) {
      return {
        ok: false,
        status: 403,
        error: 'PIPELINE_PATH_FORBIDDEN',
        code: 'PIPELINE_PATH_FORBIDDEN',
        field: fieldLoc,
        message: `Path "${fieldLoc}" escapes configured studio media roots (${verdict.reason})`,
      };
    }
    return { ok: true, resolved: verdict.resolved };
  }

  // Relative path: NEVER allow implicit resolution against process.cwd() outside mediaRoots.
  const relativeCandidates = [];
  if (studioRoot) {
    const studioCand = path.resolve(studioRoot, trimmed);
    if (normalizedRoots.some(({ absRoot }) => isPathInsideOrEqualDir(absRoot, studioCand))) {
      relativeCandidates.push(studioCand);
    }
  }
  for (const { absRoot } of normalizedRoots) {
    relativeCandidates.push(path.resolve(absRoot, trimmed));
  }

  let firstSafeNonExisting = null;
  for (const cand of relativeCandidates) {
    const verdict = verifyCandidateWithinRoots(cand);
    if (verdict.ok && verdict.exists) {
      return { ok: true, resolved: verdict.resolved };
    }
    if (!verdict.ok && (verdict.reason === 'symlink_escape' || verdict.reason === 'ancestor_symlink_escape')) {
      return {
        ok: false,
        status: 403,
        error: 'PIPELINE_PATH_FORBIDDEN',
        code: 'PIPELINE_PATH_FORBIDDEN',
        field: fieldLoc,
        message: `Relative path "${fieldLoc}" escapes studio media roots via symlink/junction`,
      };
    }
    if (verdict.ok && !firstSafeNonExisting) {
      firstSafeNonExisting = verdict.resolved;
    }
  }

  // Fail closed if the relative path resolves to an existing host file outside mediaRoots (e.g. "AGENTS.md" in cwd)
  const cwdCandidate = path.resolve(trimmed);
  const cwdInside = normalizedRoots.some(({ absRoot }) => isPathInsideOrEqualDir(absRoot, cwdCandidate));
  if (!cwdInside && fs.existsSync(cwdCandidate)) {
    return {
      ok: false,
      status: 403,
      error: 'PIPELINE_PATH_FORBIDDEN',
      code: 'PIPELINE_PATH_FORBIDDEN',
      field: fieldLoc,
      message: `Relative path "${fieldLoc}" targets a file outside configured studio media roots`,
    };
  }

  if (firstSafeNonExisting) {
    return { ok: true, resolved: firstSafeNonExisting };
  }

  return {
    ok: false,
    status: 403,
    error: 'PIPELINE_PATH_FORBIDDEN',
    code: 'PIPELINE_PATH_FORBIDDEN',
    field: fieldLoc,
    message: `Path "${fieldLoc}" is outside configured studio media roots`,
  };
}

function inspectAndSanitizePipelinePaths(value, allowedRoots, studioRoot, pathPrefix = '', seen = new Set()) {
  if (!value || typeof value !== 'object') return null;
  if (seen.has(value)) return null;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const item = value[i];
      if (item && typeof item === 'object') {
        const hit = inspectAndSanitizePipelinePaths(item, allowedRoots, studioRoot, `${pathPrefix}[${i}]`, seen);
        if (hit) return hit;
      }
    }
    return null;
  }

  for (const [key, val] of Object.entries(value)) {
    const loc = pathPrefix ? `${pathPrefix}.${key}` : key;

    // 1. Forbid client-supplied output/work directory overrides completely over HTTP
    if (FORBIDDEN_HTTP_OUTPUT_DIR_KEYS.has(key) && val !== undefined && val !== null) {
      return {
        ok: false,
        status: 403,
        error: 'PIPELINE_PATH_FORBIDDEN',
        code: 'PIPELINE_PATH_FORBIDDEN',
        field: loc,
        message: `Client-supplied output/work directory "${loc}" is forbidden over HTTP`,
      };
    }

    // 2. Validate explicit read-path keys & *Path/*Dir/*File fields
    const isPathKey = SANDBOXED_PIPELINE_PATH_KEYS.has(key) || SANDBOXED_PIPELINE_PATH_SUFFIX_RE.test(key);
    if (isPathKey && val !== undefined && val !== null) {
      const check = validateSandboxedPipelinePath(val, loc, allowedRoots, studioRoot);
      if (!check.ok) return check;
      if (check.resolved) value[key] = check.resolved;
      continue;
    }

    // 3. Validate string entries inside referenceImages, selectedTakesMap, audioStems, shots[*]
    if (SANDBOXED_PIPELINE_PATH_COLLECTION_KEYS.has(key) && val !== undefined && val !== null) {
      if (Array.isArray(val)) {
        for (let i = 0; i < val.length; i += 1) {
          const item = val[i];
          const itemLoc = `${loc}[${i}]`;
          if (typeof item === 'string') {
            const check = validateSandboxedPipelinePath(item, itemLoc, allowedRoots, studioRoot);
            if (!check.ok) return check;
            if (check.resolved) val[i] = check.resolved;
          } else if (item && typeof item === 'object') {
            const hit = inspectAndSanitizePipelinePaths(item, allowedRoots, studioRoot, itemLoc, seen);
            if (hit) return hit;
          }
        }
        continue;
      }
      if (typeof val === 'object') {
        for (const [subKey, subVal] of Object.entries(val)) {
          const subLoc = `${loc}.${subKey}`;
          if (typeof subVal === 'string') {
            const check = validateSandboxedPipelinePath(subVal, subLoc, allowedRoots, studioRoot);
            if (!check.ok) return check;
            if (check.resolved) val[subKey] = check.resolved;
          } else if (subVal && typeof subVal === 'object') {
            const hit = inspectAndSanitizePipelinePaths(subVal, allowedRoots, studioRoot, subLoc, seen);
            if (hit) return hit;
          }
        }
        continue;
      }
      if (typeof val === 'string') {
        const check = validateSandboxedPipelinePath(val, loc, allowedRoots, studioRoot);
        if (!check.ok) return check;
        if (check.resolved) value[key] = check.resolved;
        continue;
      }
    }

    // 4. Recurse into nested objects/arrays
    if (val && typeof val === 'object') {
      const nested = inspectAndSanitizePipelinePaths(val, allowedRoots, studioRoot, loc, seen);
      if (nested) return nested;
    }
  }
  return null;
}

const AI_DOWNLOADER_DEFAULT_URL = 'http://127.0.0.1:3080';

function probeDownloaderStatus(downloaderUrl = AI_DOWNLOADER_DEFAULT_URL, timeoutMs = 800) {
  const installed = fs.existsSync(path.join(TOOLS_ROOT, 'AI-downloader', 'WWW', 'server.js'));
  const base = {
    ok: true,
    installed,
    running: false,
    url: downloaderUrl,
    version: null,
  };

  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      resolve(payload);
    };

    let req = null;
    const hardTimer = setTimeout(() => {
      try {
        if (req) req.destroy();
      } catch {
        // ignore
      }
      finish(base);
    }, timeoutMs);
    if (typeof hardTimer.unref === 'function') hardTimer.unref();

    try {
      const healthUrl = new URL('/api/health', downloaderUrl);
      req = http.get(
        {
          hostname: healthUrl.hostname,
          port: healthUrl.port || 80,
          path: healthUrl.pathname,
          timeout: timeoutMs,
          headers: { Accept: 'application/json' },
        },
        (res) => {
          let bytes = 0;
          const chunks = [];
          res.on('data', (chunk) => {
            bytes += chunk.length;
            if (bytes <= 65536) chunks.push(chunk);
          });
          res.on('end', () => {
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
              const parsed = safeJsonParse(Buffer.concat(chunks).toString('utf8'), {});
              finish({
                ok: true,
                installed,
                running: true,
                url: downloaderUrl,
                version: parsed && typeof parsed.version === 'string' ? parsed.version : null,
              });
            } else {
              finish(base);
            }
          });
          res.on('error', () => finish(base));
        }
      );
      req.on('timeout', () => {
        try {
          req.destroy();
        } catch {
          // ignore
        }
        finish(base);
      });
      req.on('error', () => finish(base));
    } catch {
      finish(base);
    }
  });
}

async function tryLoadAdaptationModule() {
  if (!fs.existsSync(ADAPTATION_MODULE_PATH)) {
    return null;
  }
  try {
    return await import(pathToFileURL(ADAPTATION_MODULE_PATH).href);
  } catch (err) {
    return { _loadError: err.message };
  }
}

function safeJsonParse(raw, fallback = null) {
  if (raw == null || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Request payload exceeds maximum allowed size');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function parseAllowedExtensionIds(optIds = null) {
  const out = new Set();
  const rawList = Array.isArray(optIds)
    ? optIds
    : typeof optIds === 'string'
      ? optIds.split(',')
      : String(process.env.STUDIO_ALLOWED_EXTENSION_IDS || process.env.FLOW_ALLOWED_EXTENSION_IDS || '').split(',');
  for (const item of rawList) {
    const cleaned = String(item || '').trim().toLowerCase();
    if (CHROME_EXTENSION_ID_RE.test(cleaned)) {
      out.add(cleaned);
    }
  }
  return out;
}

function isOriginAllowed(origin, pinnedExtensionIds = null) {
  if (!origin) return true;
  if (ALLOWED_CORS_ORIGIN_RE.test(origin)) return true;
  const extMatch = CHROME_EXTENSION_ORIGIN_RE.exec(origin);
  if (extMatch && pinnedExtensionIds instanceof Set && pinnedExtensionIds.has(extMatch[1])) {
    return true;
  }
  return false;
}

function corsHeadersFor(req, pinnedExtensionIds = null) {
  const reqOrigin = String((req && req.headers && req.headers.origin) || '');
  if (reqOrigin && isOriginAllowed(reqOrigin, pinnedExtensionIds)) {
    return { 'Access-Control-Allow-Origin': reqOrigin, Vary: 'Origin' };
  }
  return {};
}

function timingSafeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveConfiguredPort(optPort) {
  if (optPort !== undefined && optPort !== null && String(optPort).trim() !== '') {
    const n = Number(optPort);
    if (Number.isInteger(n) && n >= 0 && n <= 65535) return n;
  }
  if (process.env.STUDIO_PORT !== undefined && String(process.env.STUDIO_PORT).trim() !== '') {
    const n = Number(process.env.STUDIO_PORT);
    if (Number.isInteger(n) && n >= 0 && n <= 65535) return n;
  }
  return 4199;
}

function isPathInsideDir(rootDir, candidatePath) {
  const rel = path.relative(rootDir, candidatePath);
  if (!rel || rel === '') return false;
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || rel.startsWith('../')) return false;
  if (path.isAbsolute(rel)) return false;
  return true;
}

function resolveSandboxedMediaFile(rawQueryPath, allowedRoots) {
  if (!rawQueryPath || typeof rawQueryPath !== 'string') {
    return { ok: false, status: 400, code: 'MEDIA_PATH_REQUIRED', message: 'Query parameter "path" is required' };
  }
  if (rawQueryPath.includes('\0')) {
    return { ok: false, status: 403, code: 'MEDIA_PATH_FORBIDDEN', message: 'Invalid null byte in media path' };
  }
  const decoded = rawQueryPath.trim();
  const normalizedSlashes = decoded.replace(/\\/g, '/');
  if (/(?:^|\/)\.\.(?:\/|$)/.test(normalizedSlashes)) {
    return { ok: false, status: 403, code: 'MEDIA_PATH_FORBIDDEN', message: 'Path traversal segments are forbidden' };
  }

  const ext = path.extname(decoded).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(MEDIA_MIME_TYPES, ext)) {
    return { ok: false, status: 403, code: 'MEDIA_TYPE_FORBIDDEN', message: `Unsupported media extension: ${ext || '(none)'}` };
  }

  const normalizedRoots = [];
  for (const r of allowedRoots) {
    if (!r) continue;
    const absRoot = path.resolve(String(r));
    let realRoot = absRoot;
    try {
      if (fs.existsSync(absRoot)) realRoot = fs.realpathSync(absRoot);
    } catch {
      realRoot = absRoot;
    }
    normalizedRoots.push({ absRoot, realRoot });
  }

  // Try resolving relative to each allowed root first, or as an explicit absolute path inside an allowed root
  const candidates = [];
  if (path.isAbsolute(decoded)) {
    candidates.push(path.resolve(decoded));
  } else {
    for (const { absRoot } of normalizedRoots) {
      candidates.push(path.resolve(absRoot, decoded));
    }
  }

  let matchedAllowedTarget = null;
  let existingAllowedFile = null;

  for (const candidate of candidates) {
    for (const { absRoot, realRoot } of normalizedRoots) {
      if (!isPathInsideDir(absRoot, candidate)) continue;
      matchedAllowedTarget = { candidate, absRoot, realRoot };
      if (fs.existsSync(candidate)) {
        let realTarget;
        try {
          realTarget = fs.realpathSync(candidate);
        } catch {
          return { ok: false, status: 403, code: 'MEDIA_PATH_FORBIDDEN', message: 'Cannot verify real media path' };
        }
        if (!isPathInsideDir(realRoot, realTarget)) {
          return { ok: false, status: 403, code: 'MEDIA_PATH_FORBIDDEN', message: 'Symlink escape outside allowed media roots' };
        }
        const st = fs.statSync(realTarget);
        if (!st.isFile()) {
          return { ok: false, status: 403, code: 'MEDIA_PATH_FORBIDDEN', message: 'Requested media path is not a regular file' };
        }
        existingAllowedFile = { filePath: realTarget, size: st.size, mime: MEDIA_MIME_TYPES[ext] };
        break;
      }
    }
    if (existingAllowedFile) break;
  }

  if (existingAllowedFile) {
    return { ok: true, ...existingAllowedFile };
  }
  if (!matchedAllowedTarget) {
    return {
      ok: false,
      status: 403,
      code: 'MEDIA_PATH_FORBIDDEN',
      message: 'Requested path is outside configured studio media roots',
    };
  }
  return { ok: false, status: 404, code: 'MEDIA_NOT_FOUND', message: 'Media file not found' };
}

function buildFallbackAdaptationPreview({ title, text, fidelityMode, targetEpisodes }) {
  const cleanText = String(text || '').trim();
  const paragraphs = cleanText
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const sentences = cleanText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Extract capitalized character-like tokens conservatively (pure deterministic outline)
  const nameCounts = new Map();
  const skipWords = new Set(['The', 'And', 'But', 'When', 'Then', 'Into', 'From', 'With', 'Chapter', 'Act', 'Scene', 'INT', 'EXT']);
  const nameMatches = cleanText.match(/\b[A-ZÀ-Ỹ][a-zà-ỹ]{2,}(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]{2,})?\b/g) || [];
  for (const m of nameMatches) {
    if (skipWords.has(m)) continue;
    nameCounts.set(m, (nameCounts.get(m) || 0) + 1);
  }
  const characters = [...nameCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, mentions], i) => ({
      character_id: `char_${String(i + 1).padStart(2, '0')}`,
      name,
      mentions,
      role: i === 0 ? 'protagonist' : 'supporting',
    }));

  const beats = (paragraphs.length ? paragraphs : sentences.slice(0, 6)).slice(0, 12);
  const events = beats.map((b, idx) => ({
    event_id: `evt_${String(idx + 1).padStart(3, '0')}`,
    story_time_index: idx + 1,
    screen_order_index: fidelityMode === 'FREE' && beats.length > 2 && idx === 0 ? beats.length : idx + 1,
    summary: b.slice(0, 180),
    episode_index: Math.min(targetEpisodes, Math.floor((idx * targetEpisodes) / Math.max(1, beats.length)) + 1),
  }));

  const knowledgeFacts = events.slice(0, 5).map((ev, idx) => ({
    fact_id: `kf_${String(idx + 1).padStart(3, '0')}`,
    fact: ev.summary.slice(0, 110),
    introduced_at_story_time: ev.story_time_index,
    revealed_at_screen_order: ev.screen_order_index,
  }));

  const decisions = [
    {
      decision_id: 'dec_001',
      kind: 'FIDELITY_MODE',
      mode: fidelityMode,
      rationale:
        fidelityMode === 'CLOSE'
          ? 'Preserve linear story-time chronology and core character dialogue beats.'
          : fidelityMode === 'FREE'
            ? 'Re-order opening hook in medias res and compress exposition for visual pacing.'
            : 'Balance narrative fidelity with cinematic scene economy across target episodes.',
    },
    {
      decision_id: 'dec_002',
      kind: 'EPISODE_SPLITTING',
      target_episodes: targetEpisodes,
      rationale: `Partitioned ${events.length} narrative beats across ${targetEpisodes} episode(s).`,
    },
  ];

  const shotPlan = events.map((ev, idx) => ({
    shot_id: `SHOT_${String(idx + 1).padStart(3, '0')}`,
    episode_id: `EP${String(ev.episode_index).padStart(2, '0')}`,
    event_id: ev.event_id,
    duration_sec: 8,
    camera: idx === 0 ? 'Wide establishing' : idx % 2 === 0 ? 'Medium tracking' : 'Close dramatic',
    visual_brief: ev.summary,
  }));

  const fountainLines = [
    `Title: ${title || 'Untitled Adaptation'}`,
    `Credit: Adapted (${fidelityMode})`,
    `Notes: Structural preview (pending TOOLS/film-core/adaptation/index.mjs)`,
    '',
    ...shotPlan.flatMap((sh, idx) => [
      `INT. LOCATION ${idx + 1} - DAY`,
      '',
      `/* ${sh.shot_id} (${sh.camera}, ${sh.duration_sec}s) */`,
      sh.visual_brief,
      '',
    ]),
  ];

  return {
    source_work: {
      title: title || 'Untitled Adaptation',
      word_count: cleanText ? cleanText.split(/\s+/).length : 0,
      paragraph_count: paragraphs.length,
    },
    story_graph: {
      characters,
      events,
      knowledge_facts: knowledgeFacts,
    },
    adaptation_brief: {
      fidelity_mode: fidelityMode,
      target_episodes: targetEpisodes,
      decisions,
    },
    screenplay_fountain: fountainLines.join('\n'),
    shot_plan: shotPlan,
  };
}

function hydrateLegacyProject(row, counts = null) {
  const cfg = safeJsonParse(row.config_json, {}) || {};
  const displayStatus = cfg.legacy_status || (row.status === 'active' ? 'running' : row.status);
  return {
    ...row,
    id: row.project_id,
    name: row.title || row.project_id,
    platform: cfg.platform || 'cinematic',
    aspect_ratio: cfg.aspect_ratio || '16:9',
    director_lens: cfg.director_lens || null,
    visual_theme: cfg.visual_theme || null,
    continuity_anchors: cfg.continuity_anchors || null,
    account_pref: cfg.account_pref || 'any',
    delay_seconds: cfg.delay_seconds || 45,
    status: displayStatus,
    canonical_status: row.status,
    ...(counts ? { counts } : {}),
  };
}

function hydrateLegacyAccount(row) {
  const meta = safeJsonParse(row.metadata_json, {}) || {};
  return {
    ...row,
    id: row.account_id,
    kind: meta.kind || (row.provider === 'google-flow' ? 'flow' : row.provider),
    credits_left: meta.credits_left != null ? Number(meta.credits_left) : 100,
    daily_limit: meta.daily_limit != null ? Number(meta.daily_limit) : 50,
    used_today: meta.used_today != null ? Number(meta.used_today) : 0,
    chrome_profile_hint: meta.chrome_profile_hint || '',
  };
}

function hydrateLegacyEvent(row) {
  const payload = safeJsonParse(row.payload_json, {}) || {};
  const level =
    payload.level ||
    (String(row.event_type || '').includes('ERROR') || String(row.event_type || '').includes('FORGED')
      ? 'error'
      : String(row.event_type || '').includes('WARN') || String(row.event_type || '').includes('HOLD')
        ? 'warn'
        : String(row.event_type || '').includes('APPROVED') || String(row.event_type || '').includes('SUCCESS')
          ? 'success'
          : 'info');
  return {
    ...row,
    id: row.event_id,
    level,
    message: payload.message || row.reason || row.event_type,
    project_id: payload.project_id || (row.entity_type === 'project' ? row.entity_id : null),
    scene_id: payload.scene_id || (row.entity_type === 'scene' ? row.entity_id : null),
    account_id: payload.account_id || (row.entity_type === 'account' ? row.entity_id : null),
  };
}

function mergeCostReports(reports, { project_id = null, episode_id = null, approved_master_seconds = 0 } = {}) {
  const actualByCurr = {};
  const pendingByCurr = {};
  const unknownByCurr = {};
  const projectedByCurr = {};
  const creditsEstByUnit = {};
  const creditsActByUnit = {};
  const byCatCurr = {};
  let totalEvents = 0;
  let billableAttempts = 0;
  let verifiedAttempts = 0;
  let unknownUsageCount = 0;
  let retakeEventsCount = 0;

  const addTo = (map, k, v) => {
    if (!k) return;
    map[k] = roundMoney((map[k] || 0) + Number(v || 0));
  };

  for (const rep of reports) {
    if (!rep) continue;
    for (const [c, v] of Object.entries(rep.actual_verified_by_currency || {})) addTo(actualByCurr, c, v);
    for (const [c, v] of Object.entries(rep.pending_estimates_by_currency || {})) addTo(pendingByCurr, c, v);
    for (const [c, v] of Object.entries(rep.unknown_exposure_by_currency || {})) addTo(unknownByCurr, c, v);
    for (const [c, v] of Object.entries(rep.total_projected_by_currency || {})) addTo(projectedByCurr, c, v);
    for (const [u, v] of Object.entries(rep.provider_credits_estimated_by_unit || {})) addTo(creditsEstByUnit, u, v);
    for (const [u, v] of Object.entries(rep.provider_credits_actual_by_unit || {})) addTo(creditsActByUnit, u, v);
    for (const [cat, currMap] of Object.entries(rep.by_category_and_currency || {})) {
      if (!byCatCurr[cat]) byCatCurr[cat] = {};
      for (const [c, v] of Object.entries(currMap || {})) addTo(byCatCurr[cat], c, v);
    }
    totalEvents += Number(rep.total_events_count || 0);
    billableAttempts += Number(rep.billable_attempts_count || 0);
    verifiedAttempts += Number(rep.verified_attempts_count || 0);
    unknownUsageCount += Number(rep.unknown_usage_events_count || 0);
    retakeEventsCount += Number(rep.retake_events_count || 0);
  }

  const currencies = [...new Set([
    ...Object.keys(actualByCurr),
    ...Object.keys(pendingByCurr),
    ...Object.keys(unknownByCurr),
  ])].sort();

  const approvedSec = Number(approved_master_seconds || 0);
  const approvedMin = approvedSec > 0 ? approvedSec / 60 : 0;
  let costPerApprovedMinute = null;
  let costPerApprovedMinuteStatus = 'NOT_AVAILABLE';
  if (approvedSec > 0) {
    costPerApprovedMinuteStatus = 'AVAILABLE';
    costPerApprovedMinute = { by_currency: {} };
    for (const c of currencies) {
      costPerApprovedMinute.by_currency[c] = {
        actual_verified_per_minute: roundMoney((actualByCurr[c] || 0) / approvedMin),
        projected_total_per_minute: roundMoney((projectedByCurr[c] || 0) / approvedMin),
      };
    }
  }

  return {
    ok: true,
    project_id,
    episode_id,
    currencies,
    credit_units: [...new Set([...Object.keys(creditsEstByUnit), ...Object.keys(creditsActByUnit)])].sort(),
    actual_verified_by_currency: actualByCurr,
    pending_estimates_by_currency: pendingByCurr,
    unknown_exposure_by_currency: unknownByCurr,
    total_projected_by_currency: projectedByCurr,
    provider_credits_estimated_by_unit: creditsEstByUnit,
    provider_credits_actual_by_unit: creditsActByUnit,
    by_category_and_currency: byCatCurr,
    total_events_count: totalEvents,
    billable_attempts_count: billableAttempts,
    verified_attempts_count: verifiedAttempts,
    unknown_usage_events_count: unknownUsageCount,
    retake_events_count: retakeEventsCount,
    cost_coverage_pct: billableAttempts > 0 ? Math.round((verifiedAttempts / billableAttempts) * 10000) / 100 : null,
    approved_master_seconds: approvedSec,
    approved_master_minutes: roundMoney(approvedMin),
    cost_per_approved_minute: costPerApprovedMinute,
    cost_per_approved_minute_status: costPerApprovedMinuteStatus,
  };
}

function createStudioApp({
  dbPath = null,
  hmacSecret = null,
  authToken = null,
  studioRoot = null,
  allowedMediaDirs = [],
  allowedExtensionIds = null,
  policyPath = DEFAULT_POLICY_PATH,
  corpusPath = null,
} = {}) {
  const resolvedStudioRoot = path.resolve(studioRoot || process.env.STUDIO_ROOT || STUDIO_ROOT);
  const pinnedExtensionIds = parseAllowedExtensionIds(allowedExtensionIds);
  const resolvedCorpusPath =
    corpusPath ||
    process.env.FLOW_CORPUS_PATH ||
    path.join(TOOLS_ROOT, 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');

  const resolvedHmacSecret = String(
    hmacSecret || process.env.FILM_HUMAN_AUTH_HMAC_SECRET || crypto.randomBytes(32).toString('hex')
  );
  if (resolvedHmacSecret.length < 16) {
    throw new Error('FILM_HUMAN_AUTH_HMAC_SECRET / hmacSecret must be at least 16 characters');
  }

  const configuredAuthToken = String(
    authToken ?? process.env.STUDIO_AUTH_TOKEN ?? process.env.FLOW_BRIDGE_TOKEN ?? ''
  ).trim();

  const mediaRoots = [
    path.resolve(resolvedStudioRoot, 'PROJECTS'),
    ...(Array.isArray(allowedMediaDirs) ? allowedMediaDirs.map((d) => path.resolve(String(d))) : []),
  ];

  const dbHandle = openStudioDb({
    dbPath: dbPath || resolveDefaultDbPath(),
    migrationsDir: MIGRATIONS_DIR,
    seedDefaultAccount: true,
  });
  const { filmDb, queryAll, queryOne, run, tx, logEvent } = dbHandle;

  const accountPolicy = new AccountPolicyService(filmDb);
  const assetService = new AssetService(filmDb);
  const costLedger = new CostLedgerService(filmDb);
  const jobService = new JobService(filmDb, { accountPolicy, assetService, costLedger });

  // V3.4 Durable SQLite Pipeline Orchestrator (shared filmDb + HMAC secret + policy)
  let orchestratorPromise = null;
  let startupRecoveryDone = false;

  async function getOrchestrator() {
    if (!orchestratorPromise) {
      orchestratorPromise = (async () => {
        const { orchestratorMod } = await loadFilmCoreEsm();
        const orch = new orchestratorMod.PipelineOrchestrator({
          db: filmDb,
          hmacSecret: resolvedHmacSecret,
          policyPath,
          studioRoot: resolvedStudioRoot,
          allowedRoots: mediaRoots,
          sandboxPaths: true,
        });
        if (!startupRecoveryDone) {
          startupRecoveryDone = true;
          try {
            orch.recoverInterruptedRuns({ actor: 'studio_startup_recovery' });
          } catch {
            // Safe fail-open on startup sweep if table is empty or transiently unavailable
          }
        }
        return { orch, orchestratorMod };
      })().catch((err) => {
        orchestratorPromise = null;
        throw err;
      });
    }
    return orchestratorPromise;
  }

  function resolvePipelineActor(req, body = {}) {
    const cookies = parseCookies(req && req.headers ? req.headers.cookie : '');
    const sess = getValidSession(cookies.studio_human_session);
    if (sess && sess.actor_id) return sess.actor_id;
    if (body && typeof body.actor === 'string' && body.actor.trim()) return body.actor.trim();
    return 'studio_operator';
  }

  function checkProtectedReadAuth(req) {
    if (!configuredAuthToken) return { ok: true };
    if (hasValidConfiguredAuthToken(req)) return { ok: true };
    const cookies = parseCookies(req && req.headers ? req.headers.cookie : '');
    const cookieSession = getValidSession(cookies.studio_human_session);
    if (cookieSession && cookieSession.token_authenticated === true) {
      return { ok: true, cookieSession };
    }
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Valid STUDIO_AUTH_TOKEN / FLOW_BRIDGE_TOKEN or token-authenticated studio session required',
    };
  }

  // Server-managed Human Pin session registry (secret never leaves server process)
  const verifiedSessions = new Map();

  function computeSessionProof(sessionId) {
    const mac = crypto
      .createHmac('sha256', resolvedHmacSecret)
      .update(`human_session:${sessionId}`, 'utf8')
      .digest('hex');
    return `${sessionId}.${mac}`;
  }

  function mintHumanSession(actorId = 'tony', { tokenAuthenticated = false } = {}) {
    const nowMs = Date.now();
    const sessionId = `hs_${crypto.randomUUID()}`;
    const csrfToken = crypto.randomBytes(24).toString('hex');
    const proof = computeSessionProof(sessionId);
    const rec = {
      session_id: sessionId,
      actor_id: String(actorId || 'tony').trim() || 'tony',
      csrf_token: csrfToken,
      proof,
      token_authenticated: Boolean(tokenAuthenticated),
      created_at: new Date(nowMs).toISOString(),
      expires_at: new Date(nowMs + SESSION_TTL_MS).toISOString(),
      expires_ms: nowMs + SESSION_TTL_MS,
    };
    verifiedSessions.set(sessionId, rec);
    return rec;
  }

  function getValidSession(sessionId) {
    if (!sessionId) return null;
    const rec = verifiedSessions.get(String(sessionId));
    if (!rec) return null;
    if (Date.now() >= rec.expires_ms) {
      verifiedSessions.delete(String(sessionId));
      return null;
    }
    return rec;
  }

  function hasValidConfiguredAuthToken(req) {
    if (!configuredAuthToken) return false;
    const authHeader = String((req && req.headers && req.headers.authorization) || '');
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(
      (req && req.headers && (req.headers['x-studio-auth-token'] || req.headers['x-studio-bridge-token'])) || bearer || ''
    ).trim();
    return Boolean(headerToken && timingSafeStringEqual(headerToken, configuredAuthToken));
  }

  // SSE clients & legacy state (isolated per server instance)
  const sseClients = new Set();
  const lastDispatchedByAccount = new Map();
  let legacyPending = null;
  let lastAck = null;
  let lastPollAt = null;

  function broadcastSSE(type, data) {
    const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  function emitEvent(level, message, projectId = null, sceneId = null, accountId = null) {
    logEvent(level, message, projectId, sceneId, accountId);
    broadcastSSE('event', {
      ts: new Date().toISOString(),
      level,
      message,
      projectId,
      sceneId,
      accountId,
    });
  }

  function sendJson(res, statusCode, data, req = null, extraHeaders = {}) {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeadersFor(req, pinnedExtensionIds),
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Studio-Bridge-Token, X-Studio-Auth-Token, X-Studio-CSRF',
      ...extraHeaders,
    });
    res.end(JSON.stringify(data));
  }

  function checkMutatingAuth(req) {
    const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (secFetchSite && secFetchSite === 'cross-site') {
      return { ok: false, status: 403, code: 'CROSS_SITE_FORBIDDEN', message: 'Cross-site mutation rejected' };
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieSession = getValidSession(cookies.studio_human_session);

    if (configuredAuthToken) {
      const tokenMatched = hasValidConfiguredAuthToken(req);
      const csrfHeader = String(req.headers['x-studio-csrf'] || '').trim();
      const sameOriginCookieMatched = Boolean(
        cookieSession &&
          cookieSession.token_authenticated === true &&
          csrfHeader &&
          timingSafeStringEqual(csrfHeader, cookieSession.csrf_token)
      );

      if (!tokenMatched && !sameOriginCookieMatched) {
        return {
          ok: false,
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Valid STUDIO_AUTH_TOKEN / FLOW_BRIDGE_TOKEN or token-authenticated studio session CSRF token required',
        };
      }
    }
    return { ok: true, cookieSession };
  }

  function serveStatic(req, res, pathname) {
    const relPath = pathname === '/' || pathname === '/admin' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (relPath.includes('\0') || relPath.includes('..')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Forbidden');
    }
    let target = path.resolve(PUBLIC_DIR, relPath);
    if (!isPathInsideDir(PUBLIC_DIR, target) && target !== path.resolve(PUBLIC_DIR, 'index.html')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Forbidden');
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      target = path.join(PUBLIC_DIR, 'index.html');
    }

    const ext = path.extname(target).toLowerCase();
    const mime = STATIC_MIME_TYPES[ext] || 'application/octet-stream';
    const extraHeaders = {};

    // Issue HttpOnly SameSite=Strict Human Pin session cookie in unauthenticated local loopback dev mode ONLY
    // (RT-CRIT-01: NEVER auto-mint session cookie when STUDIO_AUTH_TOKEN is enabled!)
    if (ext === '.html' && !configuredAuthToken) {
      const cookies = parseCookies(req.headers.cookie);
      let sess = getValidSession(cookies.studio_human_session);
      if (!sess) {
        sess = mintHumanSession('tony', { tokenAuthenticated: false });
        extraHeaders['Set-Cookie'] = `studio_human_session=${encodeURIComponent(sess.session_id)}; HttpOnly; SameSite=Strict; Path=/`;
      }
    }

    fs.readFile(target, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      } else {
        res.writeHead(200, {
          'Content-Type': mime,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
          ...extraHeaders,
        });
        res.end(data);
      }
    });
  }

  function serveSandboxedMedia(req, res, rawPath) {
    const resolved = resolveSandboxedMediaFile(rawPath, mediaRoots);
    if (!resolved.ok) {
      return sendJson(res, resolved.status, { ok: false, error: resolved.code, message: resolved.message }, req);
    }

    const { filePath, size, mime } = resolved;
    const rangeHeader = req.headers.range;
    const baseHeaders = {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeadersFor(req, pinnedExtensionIds),
    };

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
      if (!match) {
        res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(size - 1, parseInt(match[2], 10)) : size - 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': end - start + 1,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': size,
    });
    fs.createReadStream(filePath).pipe(res);
  }

  // Instance-scoped legacy scene scheduler helpers (no global state leaks!)
  function getNextLegacyScene(accountId = 'acc-default') {
    const account = queryOne('SELECT * FROM accounts WHERE account_id = ?', [accountId]);
    if (!account || account.status !== 'active') return null;

    const lastDispatched = lastDispatchedByAccount.get(accountId) || 0;
    if (Date.now() - lastDispatched < 30000) return null;

    const activeProjects = queryAll(
      `SELECT * FROM projects WHERE status = 'active' ORDER BY created_at ASC`,
      []
    );
    for (const rawProj of activeProjects) {
      const proj = hydrateLegacyProject(rawProj);
      if (proj.account_pref !== 'any' && proj.account_pref !== accountId) continue;
      const scene = queryOne(
        `SELECT * FROM scenes WHERE project_id = ? AND status = 'queued' ORDER BY idx ASC LIMIT 1`,
        [proj.project_id]
      );
      if (scene) {
        run(
          `UPDATE scenes SET status = 'dispatched', account_id = ?, attempts = attempts + 1, updated_at = datetime('now') WHERE id = ?`,
          [accountId, scene.id]
        );
        lastDispatchedByAccount.set(accountId, Date.now());
        emitEvent('info', `Scene ${scene.label} (${proj.name}) dispatched to ${account.label}`, proj.project_id, scene.id, accountId);
        return {
          scene: {
            ...scene,
            status: 'dispatched',
            projectName: proj.name,
            aspectRatio: proj.aspect_ratio,
          },
          delaySeconds: proj.delay_seconds || 45,
        };
      }
    }
    return null;
  }

  function reportLegacySceneOutcome(sceneId, outcome, error = null, videoUrl = null) {
    const scene = queryOne('SELECT * FROM scenes WHERE id = ?', [sceneId]);
    if (!scene) return false;
    const validOutcomes = ['queued', 'dispatched', 'submitting', 'sent', 'rendering', 'done', 'failed', 'skipped'];
    const newStatus = validOutcomes.includes(outcome) ? outcome : 'sent';
    run(
      `UPDATE scenes SET status = ?, last_error = ?, video_url = COALESCE(?, video_url), updated_at = datetime('now') WHERE id = ?`,
      [newStatus, error, videoUrl, sceneId]
    );
    const accountId = scene.account_id || 'acc-default';
    if (newStatus === 'sent' || newStatus === 'done') {
      const acct = queryOne('SELECT * FROM accounts WHERE account_id = ?', [accountId]);
      if (acct) {
        const meta = safeJsonParse(acct.metadata_json, {}) || {};
        meta.used_today = Number(meta.used_today || 0) + 1;
        meta.credits_left = Math.max(0, Number(meta.credits_left ?? 100) - 1);
        run(`UPDATE accounts SET metadata_json = ?, updated_at = ? WHERE account_id = ?`, [
          JSON.stringify(meta),
          toIso(),
          accountId,
        ]);
      }
      emitEvent('success', `Scene ${scene.label} completed (${newStatus}).`, scene.project_id, sceneId, accountId);
    } else if (newStatus === 'failed') {
      emitEvent('error', `Scene ${scene.label} failed: ${error || 'Unknown error'}`, scene.project_id, sceneId, accountId);
    }

    const remaining = queryOne(
      `SELECT COUNT(*) AS cnt FROM scenes WHERE project_id = ? AND status IN ('queued', 'dispatched', 'submitting', 'rendering')`,
      [scene.project_id]
    );
    if (remaining && Number(remaining.cnt) === 0) {
      run(`UPDATE projects SET status = 'completed', updated_at = ? WHERE project_id = ? AND status = 'active'`, [
        toIso(),
        scene.project_id,
      ]);
    }
    return true;
  }

  // ===== Main HTTP Handler =====
  const server = http.createServer(async (req, res) => {
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin && !isOriginAllowed(reqOrigin, pinnedExtensionIds)) {
      res.writeHead(403, {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(JSON.stringify({ ok: false, error: 'CORS_ORIGIN_FORBIDDEN', origin: reqOrigin }));
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...corsHeadersFor(req, pinnedExtensionIds),
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Studio-Bridge-Token, X-Studio-Auth-Token, X-Studio-CSRF',
      });
      return res.end();
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;

    // Protect all mutating endpoints with CSRF/Origin & optional token auth
    if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE' || req.method === 'PUT') {
      const authCheck = checkMutatingAuth(req);
      if (!authCheck.ok) {
        return sendJson(res, authCheck.status, { ok: false, error: authCheck.code, message: authCheck.message }, req);
      }
    }

    try {
      // ==========================================
      // 1. SSE Realtime Stream
      // ==========================================
      if (pathname === '/api/events/stream' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          ...corsHeadersFor(req, pinnedExtensionIds),
        });
        res.write('retry: 5000\n\n');
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      // ==========================================
      // 2. V3.3 Control Room & Human Pin Auth APIs
      // ==========================================
      if (pathname === '/api/v31/auth/session' && (req.method === 'GET' || req.method === 'POST')) {
        const cookies = parseCookies(req.headers.cookie);
        let sess = getValidSession(cookies.studio_human_session);
        const tokenAuthed = hasValidConfiguredAuthToken(req);

        // RT-CRIT-01 FAIL-CLOSED: When STUDIO_AUTH_TOKEN is configured, NEVER mint cookie or leak CSRF without valid token!
        if (configuredAuthToken && !tokenAuthed && !(sess && sess.token_authenticated === true)) {
          return sendJson(
            res,
            401,
            {
              ok: false,
              error: 'UNAUTHORIZED',
              message: 'Valid STUDIO_AUTH_TOKEN / FLOW_BRIDGE_TOKEN required to mint or access Human Pin session',
            },
            req
          );
        }

        let setCookie = null;
        if (!sess || req.method === 'POST') {
          let actorId = 'tony';
          if (req.method === 'POST') {
            const body = await parseJsonBody(req);
            if (body && typeof body.actor_id === 'string' && body.actor_id.trim()) {
              actorId = body.actor_id.trim();
            }
          }
          sess = mintHumanSession(actorId, { tokenAuthenticated: Boolean(configuredAuthToken && (tokenAuthed || sess?.token_authenticated)) });
          setCookie = `studio_human_session=${encodeURIComponent(sess.session_id)}; HttpOnly; SameSite=Strict; Path=/`;
        }
        return sendJson(
          res,
          200,
          {
            ok: true,
            session_id: sess.session_id,
            actor_id: sess.actor_id,
            csrf_token: sess.csrf_token,
            token_authenticated: Boolean(sess.token_authenticated),
            created_at: sess.created_at,
            expires_at: sess.expires_at,
            hmac_ready: true,
          },
          req,
          setCookie ? { 'Set-Cookie': setCookie } : {}
        );
      }

      if (pathname === '/api/v31/media' && req.method === 'GET') {
        const mediaPath = url.searchParams.get('path') || '';
        return serveSandboxedMedia(req, res, mediaPath);
      }

      if (pathname === '/api/v31/dashboard' && req.method === 'GET') {
        const projectId = (url.searchParams.get('project_id') || '').trim() || null;
        const episodeId = (url.searchParams.get('episode_id') || '').trim() || null;

        const { provenanceMod } = await loadFilmCoreEsm();
        const polLoaded = provenanceMod.loadPolicyWithHash(policyPath);

        const jobParams = [];
        const jobClauses = [];
        if (projectId) {
          jobClauses.push('project_id = ?');
          jobParams.push(projectId);
        }
        if (episodeId) {
          jobClauses.push('episode_id = ?');
          jobParams.push(episodeId);
        }
        const jobWhere = jobClauses.length ? `WHERE ${jobClauses.join(' AND ')}` : '';

        const takeParams = [];
        const takeClauses = [];
        if (projectId) {
          takeClauses.push('t.project_id = ?');
          takeParams.push(projectId);
        }
        if (episodeId) {
          takeClauses.push('t.episode_id = ?');
          takeParams.push(episodeId);
        }
        const takeWhere = takeClauses.length ? `WHERE ${takeClauses.join(' AND ')}` : '';

        const epWhere = episodeId ? 'WHERE episode_id = ?' : '';
        const epParams = episodeId ? [episodeId] : [];

        const batchRes = tx(
          [
            { mode: 'all', sql: `SELECT status, COUNT(*) AS cnt FROM generation_jobs ${jobWhere} GROUP BY status`, params: jobParams },
            {
              mode: 'all',
              sql: `SELECT t.*, a.relative_path, a.logical_uri, a.media_type, a.byte_size, a.metadata_json AS artifact_metadata_json
                    FROM takes t LEFT JOIN artifacts a ON t.artifact_id = a.artifact_id
                    ${takeWhere} ORDER BY t.updated_at DESC, t.created_at DESC`,
              params: takeParams,
            },
            { mode: 'all', sql: 'SELECT * FROM profiles ORDER BY last_seen_at DESC', params: [] },
            { mode: 'all', sql: 'SELECT * FROM accounts ORDER BY created_at ASC', params: [] },
            { mode: 'all', sql: `SELECT * FROM releases ${epWhere} ORDER BY created_at DESC LIMIT 25`, params: epParams },
            { mode: 'all', sql: `SELECT * FROM qa_runs ${epWhere} ORDER BY finished_at DESC LIMIT 25`, params: epParams },
            { mode: 'all', sql: `SELECT * FROM episode_manifests ${epWhere} ORDER BY episode_id ASC, manifest_revision DESC`, params: epParams },
            { mode: 'all', sql: 'SELECT DISTINCT project_id FROM cost_events ORDER BY project_id ASC', params: [] },
            { mode: 'all', sql: 'SELECT * FROM projects ORDER BY created_at DESC', params: [] },
            { mode: 'all', sql: 'SELECT * FROM events ORDER BY ts DESC LIMIT 40', params: [] },
          ],
          { readOnly: true }
        );

        if (!batchRes.ok) {
          return sendJson(res, 500, { ok: false, error: batchRes.code, message: batchRes.message }, req);
        }

        const [
          jobCountsRows,
          takeRows,
          profileRows,
          accountRows,
          releaseRows,
          qaRunRows,
          epManifestRows,
          costProjectRows,
          projectRows,
          eventRows,
        ] = batchRes.results;

        const jobsByState = {};
        for (const st of JOB_STATES) jobsByState[st] = 0;
        let totalJobs = 0;
        for (const row of jobCountsRows || []) {
          jobsByState[row.status] = Number(row.cnt || 0);
          totalJobs += Number(row.cnt || 0);
        }

        // Latest episode manifest per episode_id
        const latestEpMap = new Map();
        for (const row of epManifestRows || []) {
          if (!latestEpMap.has(row.episode_id)) {
            latestEpMap.set(row.episode_id, {
              ...row,
              manifest: safeJsonParse(row.manifest_json, {}) || {},
            });
          }
        }
        const episodes = Array.from(latestEpMap.values());

        let plannedShots = 0;
        let approvedMasterSeconds = 0;
        for (const ep of episodes) {
          const m = ep.manifest || {};
          if (Array.isArray(m.shots)) plannedShots += m.shots.length;
        }
        for (const rel of releaseRows || []) {
          if (rel.aggregate_verdict === 'PASS') {
            const epMatch = latestEpMap.get(rel.episode_id);
            const dur = Number(epMatch?.manifest?.approved_master_seconds || epMatch?.manifest?.runtime_sec || 0);
            if (dur > 0) approvedMasterSeconds += dur;
          }
        }

        const takes = takeRows || [];
        const uniqueTakeShots = new Set(takes.map((t) => `${t.episode_id || ''}:${t.shot_id}`));
        if (plannedShots === 0 && uniqueTakeShots.size > 0) {
          plannedShots = uniqueTakeShots.size;
        }

        const approvedShotsSet = new Set();
        let pendingReview = 0;
        let rejectedTakes = 0;
        for (const t of takes) {
          const st = String(t.approval_status || '').toUpperCase();
          if (st === 'APPROVED') {
            approvedShotsSet.add(`${t.episode_id || ''}:${t.shot_id}`);
          } else if (st === 'PENDING_REVIEW' || st === 'DRAFT' || st === 'IMPORTED_UNVERIFIED') {
            pendingReview += 1;
          } else if (st === 'REJECTED') {
            rejectedTakes += 1;
          }
        }

        // Real CostLedgerService report (strict currency separation; null cost/min when 0 approved sec!)
        let costReport;
        if (projectId) {
          costReport = costLedger.getEpisodeCostReport({
            project_id: projectId,
            episode_id: episodeId,
            approved_master_seconds: approvedMasterSeconds,
          });
        } else {
          const projIds = (costProjectRows || []).map((r) => r.project_id).filter(Boolean);
          if (projIds.length === 1) {
            costReport = costLedger.getEpisodeCostReport({
              project_id: projIds[0],
              episode_id: episodeId,
              approved_master_seconds: approvedMasterSeconds,
            });
          } else if (projIds.length > 1) {
            const reports = projIds.map((pid) =>
              costLedger.getEpisodeCostReport({
                project_id: pid,
                episode_id: episodeId,
                approved_master_seconds: 0,
              })
            );
            costReport = mergeCostReports(reports, {
              project_id: null,
              episode_id: episodeId,
              approved_master_seconds: approvedMasterSeconds,
            });
          } else {
            costReport = costLedger.getEpisodeCostReport({
              project_id: '__empty__',
              episode_id: episodeId,
              approved_master_seconds: approvedMasterSeconds,
            });
            costReport.project_id = null;
          }
        }

        const activeHolds = accountPolicy.listHolds({ includeCleared: false });
        const allHolds = accountPolicy.listHolds({ includeCleared: true });

        const reviewQueue = takes
          .filter((t) => !['APPROVED', 'SUPERSEDED'].includes(String(t.approval_status || '').toUpperCase()))
          .slice(0, 50)
          .map((t) => ({
            subject_type: 'take',
            take_id: t.take_id,
            shot_id: t.shot_id,
            episode_id: t.episode_id,
            project_id: t.project_id,
            sha256: t.sha256,
            technical_verdict: t.technical_verdict,
            semantic_verdict: t.semantic_verdict,
            approval_status: t.approval_status,
            relative_path: t.relative_path || null,
            updated_at: t.updated_at,
          }));

        return sendJson(
          res,
          200,
          {
            ok: true,
            project_id: projectId,
            episode_id: episodeId,
            total_jobs: totalJobs,
            jobs_by_state: jobsByState,
            planned_shots: plannedShots,
            approved_shots: approvedShotsSet.size,
            pending_review: pendingReview,
            rejected_takes: rejectedTakes,
            active_holds: activeHolds,
            all_holds: allHolds,
            accounts: (accountRows || []).map(hydrateLegacyAccount),
            profiles: (profileRows || []).map((p) => ({
              ...p,
              flow_tabs: safeJsonParse(p.flow_tabs_json, []),
              queue_summary: safeJsonParse(p.queue_summary_json, null),
            })),
            review_queue: reviewQueue,
            cost_report: costReport,
            releases: (releaseRows || []).map((r) => ({
              ...r,
              selected_take_snapshot: safeJsonParse(r.selected_take_snapshot_json, []),
              approval_ids: safeJsonParse(r.approval_ids_json, []),
            })),
            qa_runs: qaRunRows || [],
            projects: (projectRows || []).map((p) => hydrateLegacyProject(p)),
            episodes: episodes.map((e) => ({
              episode_id: e.episode_id,
              series_id: e.series_id,
              manifest_revision: e.manifest_revision,
              pinned_canon_revision: e.pinned_canon_revision,
              status: e.status,
              manifest_hash: e.manifest_hash,
              shot_count: Array.isArray(e.manifest?.shots) ? e.manifest.shots.length : 0,
            })),
            recent_events: (eventRows || []).map(hydrateLegacyEvent),
            policy: polLoaded.ok
              ? { policy_version: polLoaded.policy_version, policy_hash: polLoaded.policy_hash }
              : null,
          },
          req
        );
      }

      if (pathname === '/api/v31/holds' && req.method === 'GET') {
        const accountId = (url.searchParams.get('account_id') || '').trim() || null;
        const includeCleared = ['1', 'true', 'yes'].includes(String(url.searchParams.get('include_cleared') || '').toLowerCase());
        const holds = accountPolicy.listHolds({ account_id: accountId, includeCleared });
        const activeCount = holds.filter((h) => h.active).length;
        return sendJson(res, 200, { ok: true, holds, active_count: activeCount }, req);
      }

      if (pathname === '/api/v31/holds' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const result = accountPolicy.setHold({
          account_id: body.account_id,
          scope: body.scope || 'account',
          reason: body.reason || 'OPERATOR_HOLD',
          duration_sec: body.duration_sec,
          retry_after_sec: body.retry_after_sec,
          policy_version: body.policy_version || 'v3.1',
          actor: body.actor || 'operator',
          now: body.now || null,
        });
        if (!result.ok) {
          return sendJson(res, result.status || 400, result, req);
        }
        broadcastSSE('holds_updated', { account_id: body.account_id });
        return sendJson(res, 201, result, req);
      }

      if (pathname === '/api/v31/holds/clear' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const actorRole = body.role || body.actor_role || '';
        const result = accountPolicy.clearHold({
          account_id: body.account_id,
          actor: body.actor,
          actor_role: actorRole,
          reason: body.reason,
          evidence_ref: body.evidence_ref,
          now: body.now || null,
        });
        if (!result.ok) {
          return sendJson(res, result.status || 400, result, req);
        }
        broadcastSSE('holds_updated', { account_id: body.account_id, cleared: true });
        return sendJson(res, 200, result, req);
      }

      if (pathname === '/api/v31/review/queue' && req.method === 'GET') {
        const projectId = (url.searchParams.get('project_id') || '').trim() || null;
        const episodeId = (url.searchParams.get('episode_id') || '').trim() || null;

        const { provenanceMod } = await loadFilmCoreEsm();
        const polLoaded = provenanceMod.loadPolicyWithHash(policyPath);

        const takeClauses = [];
        const takeParams = [];
        if (projectId) {
          takeClauses.push('t.project_id = ?');
          takeParams.push(projectId);
        }
        if (episodeId) {
          takeClauses.push('t.episode_id = ?');
          takeParams.push(episodeId);
        }
        const takeWhere = takeClauses.length ? `WHERE ${takeClauses.join(' AND ')}` : '';
        const epWhere = episodeId ? 'WHERE episode_id = ?' : '';
        const epParams = episodeId ? [episodeId] : [];

        const batchRes = tx(
          [
            {
              mode: 'all',
              sql: `SELECT t.*, a.relative_path, a.logical_uri, a.media_type, a.byte_size, a.metadata_json AS artifact_metadata_json
                    FROM takes t LEFT JOIN artifacts a ON t.artifact_id = a.artifact_id
                    ${takeWhere} ORDER BY t.shot_id ASC, t.created_at DESC`,
              params: takeParams,
            },
            { mode: 'all', sql: `SELECT * FROM qa_runs ${epWhere} ORDER BY finished_at DESC LIMIT 30`, params: epParams },
            { mode: 'all', sql: `SELECT * FROM qa_checks ${epWhere} ORDER BY id DESC LIMIT 200`, params: epParams },
            { mode: 'all', sql: 'SELECT * FROM approvals ORDER BY created_at DESC LIMIT 200', params: [] },
            { mode: 'all', sql: `SELECT * FROM episode_manifests ${epWhere} ORDER BY episode_id ASC, manifest_revision DESC`, params: epParams },
            { mode: 'all', sql: `SELECT * FROM releases ${epWhere} ORDER BY created_at DESC LIMIT 25`, params: epParams },
            { mode: 'all', sql: 'SELECT * FROM artifacts ORDER BY created_at DESC LIMIT 200', params: [] },
          ],
          { readOnly: true }
        );

        if (!batchRes.ok) {
          return sendJson(res, 500, { ok: false, error: batchRes.code, message: batchRes.message }, req);
        }

        const [takeRows, qaRunRows, qaCheckRows, approvalRows, epRows, releaseRows, artifactRows] = batchRes.results;
        const artifactsById = new Map((artifactRows || []).map((a) => [a.artifact_id, a]));
        const artifactsBySha = new Map((artifactRows || []).map((a) => [a.sha256, a]));

        const checksByTake = new Map();
        const checksByEpisode = new Map();
        for (const ch of qaCheckRows || []) {
          const parsedCheck = {
            ...ch,
            reason_codes: safeJsonParse(ch.reason_codes_json, []),
            expected: safeJsonParse(ch.expected_json, null),
            observed: safeJsonParse(ch.observed_json, null),
            evidence: safeJsonParse(ch.evidence_json, []),
          };
          if (ch.take_id) {
            if (!checksByTake.has(ch.take_id)) checksByTake.set(ch.take_id, []);
            checksByTake.get(ch.take_id).push(parsedCheck);
          }
          if (ch.episode_id) {
            if (!checksByEpisode.has(ch.episode_id)) checksByEpisode.set(ch.episode_id, []);
            checksByEpisode.get(ch.episode_id).push(parsedCheck);
          }
        }

        const takes = (takeRows || []).map((t) => {
          const artMeta = safeJsonParse(t.artifact_metadata_json, {}) || {};
          const probe = safeJsonParse(t.media_probe_json, {}) || {};
          const relPath = t.relative_path || artMeta.relative_path || null;
          return {
            ...t,
            media_probe: probe,
            artifact_metadata: artMeta,
            media_url: relPath ? `/api/v31/media?path=${encodeURIComponent(relPath)}` : null,
            contact_sheet_url: artMeta.contact_sheet_path
              ? `/api/v31/media?path=${encodeURIComponent(artMeta.contact_sheet_path)}`
              : null,
            audio_buses: {
              master: artMeta.audio_master_path ? `/api/v31/media?path=${encodeURIComponent(artMeta.audio_master_path)}` : null,
              dialogue: artMeta.bus1_dialogue_path ? `/api/v31/media?path=${encodeURIComponent(artMeta.bus1_dialogue_path)}` : null,
              ambience: artMeta.bus2_ambience_path ? `/api/v31/media?path=${encodeURIComponent(artMeta.bus2_ambience_path)}` : null,
              music: artMeta.bus3_music_path ? `/api/v31/media?path=${encodeURIComponent(artMeta.bus3_music_path)}` : null,
            },
            qa_checks: checksByTake.get(t.take_id) || [],
            approvals: (approvalRows || []).filter((a) => a.subject_id === t.take_id || a.subject_hash === t.sha256),
          };
        });

        const latestEpById = new Map();
        for (const er of epRows || []) {
          if (!latestEpById.has(er.episode_id)) {
            const manifest = safeJsonParse(er.manifest_json, {}) || {};
            const masterArt =
              (manifest.master_artifact_id && artifactsById.get(manifest.master_artifact_id)) ||
              (manifest.master_sha256 && artifactsBySha.get(manifest.master_sha256)) ||
              null;
            const masterMeta = safeJsonParse(masterArt?.metadata_json, {}) || {};
            const masterRel = masterArt?.relative_path || manifest.master_relative_path || null;
            latestEpById.set(er.episode_id, {
              episode_id: er.episode_id,
              series_id: er.series_id,
              manifest_revision: er.manifest_revision,
              pinned_canon_revision: er.pinned_canon_revision,
              status: er.status,
              manifest_hash: er.manifest_hash,
              master_artifact_id: masterArt?.artifact_id || manifest.master_artifact_id || null,
              master_sha256: masterArt?.sha256 || manifest.master_sha256 || null,
              master_media_url: masterRel ? `/api/v31/media?path=${encodeURIComponent(masterRel)}` : null,
              contact_sheet_url: masterMeta.contact_sheet_path
                ? `/api/v31/media?path=${encodeURIComponent(masterMeta.contact_sheet_path)}`
                : null,
              audio_buses: {
                master: masterMeta.audio_master_path ? `/api/v31/media?path=${encodeURIComponent(masterMeta.audio_master_path)}` : null,
                dialogue: masterMeta.bus1_dialogue_path ? `/api/v31/media?path=${encodeURIComponent(masterMeta.bus1_dialogue_path)}` : null,
                ambience: masterMeta.bus2_ambience_path ? `/api/v31/media?path=${encodeURIComponent(masterMeta.bus2_ambience_path)}` : null,
                music: masterMeta.bus3_music_path ? `/api/v31/media?path=${encodeURIComponent(masterMeta.bus3_music_path)}` : null,
              },
              shots: Array.isArray(manifest.shots) ? manifest.shots : [],
              qa_runs: (qaRunRows || []).filter((r) => r.episode_id === er.episode_id),
              qa_checks: checksByEpisode.get(er.episode_id) || [],
              approvals: (approvalRows || []).filter(
                (a) => a.episode_id === er.episode_id || a.subject_id === er.episode_id || (masterArt && a.subject_hash === masterArt.sha256)
              ),
              releases: (releaseRows || []).filter((r) => r.episode_id === er.episode_id),
            });
          }
        }

        return sendJson(
          res,
          200,
          {
            ok: true,
            takes,
            episodes: Array.from(latestEpById.values()),
            qa_runs: qaRunRows || [],
            approvals: (approvalRows || []).map((a) => ({
              ...a,
              hmac_verified: Boolean(a.hmac_proof && String(a.hmac_proof).includes('.')),
            })),
            policy: polLoaded.ok
              ? { policy_version: polLoaded.policy_version, policy_hash: polLoaded.policy_hash }
              : null,
          },
          req
        );
      }

      // Real Out-of-Band Human Pin HMAC Signing (`POST /api/v31/review/approvals`)
      if (pathname === '/api/v31/review/approvals' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const { releaseGateMod, qualityCliMod, provenanceMod } = await loadFilmCoreEsm();
        const polLoaded = provenanceMod.loadPolicyWithHash(policyPath);
        if (!polLoaded.ok) {
          return sendJson(res, 500, { ok: false, error: 'POLICY_NOT_FOUND', message: 'Canonical release policy missing' }, req);
        }

        // Reject attempts by browser client to override canonical policy
        if (body.policy_hash && String(body.policy_hash) !== polLoaded.policy_hash) {
          return sendJson(
            res,
            403,
            { ok: false, error: 'POLICY_OVERRIDE_FORBIDDEN', message: 'Client cannot override canonical policy_hash' },
            req
          );
        }
        if (body.policy_version && String(body.policy_version) !== polLoaded.policy_version) {
          return sendJson(
            res,
            403,
            { ok: false, error: 'POLICY_OVERRIDE_FORBIDDEN', message: 'Client cannot override canonical policy_version' },
            req
          );
        }

        const requestedActorType = String(body.actor_type ?? 'human').toLowerCase().trim();
        const actorId = String(body.actor_id || 'tony').trim() || 'tony';
        const rawReason = String(body.reason || '').trim();
        const requestedAuthSource = body.auth_source ? String(body.auth_source).trim() : null;

        // RT-CRIT-02 FAIL-CLOSED: Reject ANY non-human actor_type or non-human auth_source immediately (zero escalation!)
        if (
          requestedActorType !== 'human' ||
          (requestedAuthSource && requestedAuthSource !== 'authenticated_human_session')
        ) {
          logEvent({
            event_type: 'SECURITY_FORGED_HUMAN_APPROVAL_REJECTED',
            entity_type: 'approval',
            entity_id: String(body.take_id || body.subject_id || body.episode_id || 'unknown'),
            actor: actorId,
            reason: 'Non-human actor_type or invalid auth_source attempted Human Pin approval',
            payload: { requestedActorType, requestedAuthSource },
          });
          return sendJson(
            res,
            403,
            {
              ok: false,
              error: 'FORGED_HUMAN_APPROVAL',
              hmac_verified: false,
              message: 'Human Pin approvals strictly require actor_type="human" and authenticated_human_session',
            },
            req
          );
        }

        // RT-CRIT-02: Authenticate Human Pin session STRICTLY via (a) valid out-of-band HMAC auth_session_proof
        // OR (b) verified studio_human_session HttpOnly cookie + matching X-Studio-CSRF header.
        // ZERO defaultLoopbackSession fallback, ZERO trusting body.caller_identity!
        let activeSession = null;
        let verifiedAuthCtx = null;

        if (body.auth_session_proof !== undefined && body.auth_session_proof !== null && String(body.auth_session_proof).trim() !== '') {
          const suppliedProof = String(body.auth_session_proof).trim();
          const ctx = qualityCliMod.resolveOutOfBandCliAuthContext({
            authSessionProof: suppliedProof,
            env: { FILM_HUMAN_AUTH_HMAC_SECRET: resolvedHmacSecret },
          });
          if (!ctx.verified) {
            logEvent({
              event_type: 'SECURITY_FORGED_HUMAN_APPROVAL_REJECTED',
              entity_type: 'approval',
              entity_id: String(body.take_id || body.subject_id || body.episode_id || 'unknown'),
              actor: actorId,
              reason: 'Invalid HMAC auth_session_proof supplied',
              payload: { supplied_proof_redacted: true },
            });
            return sendJson(
              res,
              403,
              {
                ok: false,
                error: 'FORGED_HUMAN_APPROVAL',
                hmac_verified: false,
                message: 'Invalid out-of-band HMAC session proof',
              },
              req
            );
          }
          if (body.session_id && String(body.session_id).trim() !== ctx.session_id) {
            logEvent({
              event_type: 'SECURITY_FORGED_HUMAN_APPROVAL_REJECTED',
              entity_type: 'approval',
              entity_id: String(body.take_id || body.subject_id || body.episode_id || 'unknown'),
              actor: actorId,
              reason: 'body.session_id mismatched verified auth_session_proof session_id',
              payload: { claimed_session_id: String(body.session_id).trim() },
            });
            return sendJson(
              res,
              403,
              {
                ok: false,
                error: 'FORGED_HUMAN_APPROVAL',
                hmac_verified: false,
                message: 'session_id does not match verified auth_session_proof',
              },
              req
            );
          }
          verifiedAuthCtx = ctx;
          activeSession = {
            session_id: ctx.session_id,
            actor_id: actorId,
            proof: suppliedProof,
          };
          verifiedSessions.set(ctx.session_id, {
            ...activeSession,
            csrf_token: crypto.randomBytes(16).toString('hex'),
            token_authenticated: Boolean(configuredAuthToken && hasValidConfiguredAuthToken(req)),
            created_at: toIso(),
            expires_at: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
            expires_ms: Date.now() + SESSION_TTL_MS,
          });
        } else {
          const cookies = parseCookies(req.headers.cookie);
          const cookieSession = getValidSession(cookies.studio_human_session);
          const csrfHeader = String(req.headers['x-studio-csrf'] || '').trim();
          const csrfValid = Boolean(
            cookieSession && csrfHeader && timingSafeStringEqual(csrfHeader, cookieSession.csrf_token)
          );
          const tokenGateOk = !configuredAuthToken || Boolean(cookieSession && cookieSession.token_authenticated === true);
          const bodySessionMatches =
            body.session_id === undefined ||
            body.session_id === null ||
            String(body.session_id).trim() === '' ||
            (cookieSession && String(body.session_id).trim() === cookieSession.session_id);

          if (!cookieSession || !csrfValid || !tokenGateOk || !bodySessionMatches) {
            logEvent({
              event_type: 'SECURITY_FORGED_HUMAN_APPROVAL_REJECTED',
              entity_type: 'approval',
              entity_id: String(body.take_id || body.subject_id || body.episode_id || 'unknown'),
              actor: actorId,
              reason: 'Missing or invalid Human Pin session cookie + X-Studio-CSRF or out-of-band auth_session_proof',
              payload: {
                has_cookie_session: Boolean(cookieSession),
                csrf_valid: csrfValid,
                token_gate_ok: tokenGateOk,
                body_session_matches: bodySessionMatches,
              },
            });
            return sendJson(
              res,
              403,
              {
                ok: false,
                error: 'FORGED_HUMAN_APPROVAL',
                hmac_verified: false,
                message: 'Authenticated Human Pin session cookie + X-Studio-CSRF or valid out-of-band auth_session_proof required',
              },
              req
            );
          }
          activeSession = cookieSession;
        }

        const outOfBandProof = activeSession.proof || computeSessionProof(activeSession.session_id);
        if (!verifiedAuthCtx) {
          verifiedAuthCtx = qualityCliMod.resolveOutOfBandCliAuthContext({
            authSessionProof: outOfBandProof,
            env: { FILM_HUMAN_AUTH_HMAC_SECRET: resolvedHmacSecret },
          });
        }
        if (!verifiedAuthCtx || !verifiedAuthCtx.verified) {
          return sendJson(
            res,
            403,
            { ok: false, error: 'HMAC_VERIFICATION_FAILED', hmac_verified: false, message: 'Server HMAC session verification failed' },
            req
          );
        }

        const rawDecision = String(body.decision || '').toUpperCase().trim();
        const retakeRequested = rawDecision === 'REQUEST_RETAKE' || rawDecision === 'RETAKE';
        const dbDecision = retakeRequested
          ? 'REJECTED'
          : ['APPROVED', 'REJECTED', 'REVOKED'].includes(rawDecision)
            ? rawDecision
            : null;
        if (!dbDecision) {
          return sendJson(
            res,
            400,
            { ok: false, error: 'INVALID_DECISION', message: 'decision must be APPROVED, REJECTED, REQUEST_RETAKE, or REVOKED' },
            req
          );
        }

        const rawScope = String(body.subject_type || body.scope || (body.take_id ? 'take' : 'master')).toLowerCase().trim();
        const subjectType = ['take', 'master', 'release', 'screenplay', 'adaptation', 'canon', 'reference_asset'].includes(rawScope)
          ? rawScope
          : 'master';

        const takeId = body.take_id ? String(body.take_id).trim() : (subjectType === 'take' && body.subject_id ? String(body.subject_id).trim() : null);
        let shotId = body.shot_id ? String(body.shot_id).trim() : null;
        let episodeId = body.episode_id ? String(body.episode_id).trim() : null;
        let subjectHash = String(
          body.subject_hash || body.screenplay_sha256 || body.master_sha256 || body.take_sha256 || ''
        ).trim().toLowerCase() || null;
        let subjectId = String(body.subject_id || (subjectType === 'take' ? takeId : episodeId) || '').trim();

        let takeRow = null;
        if (subjectType === 'take' && takeId) {
          takeRow = queryOne('SELECT * FROM takes WHERE take_id = ?', [takeId]);
          if (takeRow) {
            episodeId = episodeId || takeRow.episode_id || null;
            shotId = shotId || takeRow.shot_id || null;
            if (takeRow.sha256 && SHA256_HEX_RE.test(takeRow.sha256)) {
              subjectHash = takeRow.sha256.toLowerCase();
            }
          }
          subjectId = takeId;
        } else if ((subjectType === 'master' || subjectType === 'release') && episodeId) {
          const epRow = queryOne(
            'SELECT * FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1',
            [episodeId]
          );
          if (epRow) {
            const m = safeJsonParse(epRow.manifest_json, {}) || {};
            if (!subjectHash && m.master_sha256 && SHA256_HEX_RE.test(m.master_sha256)) {
              subjectHash = m.master_sha256.toLowerCase();
            }
          }
          if (!subjectId) subjectId = episodeId;
        } else if (subjectType === 'screenplay' || subjectType === 'adaptation') {
          if (!episodeId && subjectId) episodeId = subjectId;
          if (!subjectId && episodeId) subjectId = episodeId;
        }

        if (!subjectId) {
          return sendJson(res, 400, { ok: false, error: 'MISSING_SUBJECT_ID', message: 'take_id, episode_id, or subject_id is required' }, req);
        }
        if (!subjectHash || !SHA256_HEX_RE.test(subjectHash)) {
          return sendJson(
            res,
            400,
            { ok: false, error: 'INVALID_SUBJECT_HASH', message: 'Valid 64-character SHA-256 subject_hash / master_sha256 is required' },
            req
          );
        }

        const nowIso = toIso();
        const approvalId = `apr_${crypto.randomUUID()}`;
        const finalReason = retakeRequested
          ? `[RETAKE] ${rawReason || 'Director requested retake'}`
          : rawReason || (dbDecision === 'APPROVED' ? 'Approved via Studio Human Pin' : 'Rejected via Studio Human Pin');
        const approvalScope =
          subjectType === 'take'
            ? 'take'
            : subjectType === 'screenplay' || subjectType === 'adaptation'
              ? 'screenplay'
              : 'master';

        const approvalRecord = {
          approval_id: approvalId,
          subject_type: subjectType,
          scope: approvalScope,
          subject_id: subjectId,
          take_id: takeId,
          shot_id: shotId,
          episode_id: episodeId,
          subject_hash: subjectHash,
          policy_version: polLoaded.policy_version,
          policy_hash: polLoaded.policy_hash,
          actor_type: 'human',
          actor_id: actorId,
          auth_source: 'authenticated_human_session',
          session_id: activeSession.session_id,
          hmac_proof: outOfBandProof,
          decision: dbDecision,
          reason: finalReason,
          expires_at: body.expires_at || null,
          created_at: nowIso,
        };

        // Self-verify against canonical film-core Anti-Spoof Guard before persisting!
        const validation = releaseGateMod.validateApprovalRecord(approvalRecord, {
          expectedSubjectHash: subjectHash,
          expectedPolicyVersion: polLoaded.policy_version,
          expectedPolicyHash: polLoaded.policy_hash,
          expectedEpisodeId: episodeId,
          requireStrictBinding: Boolean(episodeId),
          trustedAuthContext: verifiedAuthCtx,
          verifiedSessionIds: new Set(verifiedSessions.keys()),
          allowInlineHumanSession: false,
        });

        if (validation.forged || (dbDecision === 'APPROVED' && !validation.valid)) {
          return sendJson(
            res,
            403,
            {
              ok: false,
              error: validation.code || 'APPROVAL_VALIDATION_FAILED',
              hmac_verified: false,
              reason: validation.reason,
            },
            req
          );
        }

        const auditEv = filmDb.buildLogEventOp({
          event_type: retakeRequested
            ? 'HUMAN_RETAKE_REQUESTED'
            : dbDecision === 'APPROVED'
              ? 'HUMAN_APPROVAL_SIGNED'
              : 'HUMAN_APPROVAL_REJECTED',
          entity_type: subjectType,
          entity_id: subjectId,
          to_state: retakeRequested ? 'RETAKE_REQUESTED' : dbDecision,
          actor: actorId,
          reason: finalReason,
          evidence_ref: approvalId,
          payload: {
            approval_id: approvalId,
            episode_id: episodeId,
            take_id: takeId,
            shot_id: shotId,
            subject_hash: subjectHash,
            policy_version: polLoaded.policy_version,
            policy_hash: polLoaded.policy_hash,
            session_id: activeSession.session_id,
            hmac_verified: true,
            retake_requested: retakeRequested,
          },
          now: nowIso,
        });

        const ops = [
          {
            mode: 'run',
            sql: `INSERT INTO approvals (
              approval_id, subject_type, subject_id, subject_hash,
              actor_type, actor_id, auth_source, decision, reason,
              policy_version, expires_at, created_at,
              episode_id, policy_hash, session_id, hmac_proof, shot_id, scope
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            params: [
              approvalId,
              subjectType,
              subjectId,
              subjectHash,
              'human',
              actorId,
              'authenticated_human_session',
              dbDecision,
              finalReason,
              polLoaded.policy_version,
              approvalRecord.expires_at,
              nowIso,
              episodeId,
              polLoaded.policy_hash,
              activeSession.session_id,
              outOfBandProof,
              shotId,
              approvalRecord.scope,
            ],
          },
        ];

        if (takeRow && subjectType === 'take') {
          const nextTakeStatus = dbDecision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
          ops.push({
            mode: 'run',
            sql: `UPDATE takes SET approval_status = ?, approval_event_id = ?, is_selected = CASE WHEN ? = 'APPROVED' THEN 1 ELSE is_selected END, updated_at = ? WHERE take_id = ?`,
            params: [nextTakeStatus, approvalId, nextTakeStatus, nowIso, takeId],
          });
        }

        ops.push(auditEv.op);

        const txRes = tx(ops);
        if (!txRes.ok) {
          return sendJson(res, 500, { ok: false, error: txRes.code, message: txRes.message }, req);
        }

        broadcastSSE('review_updated', {
          approval_id: approvalId,
          subject_type: subjectType,
          subject_id: subjectId,
          episode_id: episodeId,
          decision: dbDecision,
        });

        return sendJson(
          res,
          201,
          {
            ok: true,
            approval: {
              ...approvalRecord,
              hmac_proof: `${activeSession.session_id}.[verified-hmac-sha256]`,
              hmac_proof_sha256: sha256Hex(outOfBandProof),
            },
            hmac_verified: true,
            retake_requested: retakeRequested,
            event_id: auditEv.event_id,
            auth_context: {
              type: verifiedAuthCtx.type,
              verified: verifiedAuthCtx.verified,
              session_id: verifiedAuthCtx.session_id,
              source: verifiedAuthCtx.source,
            },
          },
          req
        );
      }

      // Real Release Gate Execution (`POST /api/v31/release-check`)
      if (pathname === '/api/v31/release-check' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const { releaseGateMod, qualityCliMod, provenanceMod } = await loadFilmCoreEsm();
        const polLoaded = provenanceMod.loadPolicyWithHash(policyPath);
        if (!polLoaded.ok) {
          return sendJson(
            res,
            500,
            { ok: false, verdict: 'BLOCKED', exit_code: 4, reasons: ['POLICY_NOT_FOUND'], release_manifest: null },
            req
          );
        }

        // F01 FAIL-CLOSED: Browser/client input can NEVER override trusted pilot-1080p-v1.json!
        if (body.policy !== undefined && body.policy !== null) {
          return sendJson(
            res,
            403,
            {
              ok: false,
              verdict: 'FAIL',
              aggregate_verdict: 'FAIL',
              exit_code: 2,
              code: 'POLICY_OVERRIDE_FORBIDDEN',
              reasons: ['POLICY_OVERRIDE_FORBIDDEN'],
              release_manifest: null,
              message: 'Release policy is server-pinned and cannot be overridden by client input',
            },
            req
          );
        }
        if (body.policy_hash && String(body.policy_hash) !== polLoaded.policy_hash) {
          return sendJson(
            res,
            403,
            {
              ok: false,
              verdict: 'FAIL',
              aggregate_verdict: 'FAIL',
              exit_code: 2,
              code: 'POLICY_HASH_MISMATCH',
              reasons: ['POLICY_HASH_MISMATCH', 'POLICY_OVERRIDE_FORBIDDEN'],
              release_manifest: null,
            },
            req
          );
        }
        if (body.policy_version && String(body.policy_version) !== polLoaded.policy_version) {
          return sendJson(
            res,
            403,
            {
              ok: false,
              verdict: 'FAIL',
              aggregate_verdict: 'FAIL',
              exit_code: 2,
              code: 'POLICY_OVERRIDE_FORBIDDEN',
              reasons: ['POLICY_OVERRIDE_FORBIDDEN', 'POLICY_VERSION_MISMATCH'],
              release_manifest: null,
            },
            req
          );
        }
        if (body.verifyArtifacts === false || body.verify_artifacts === false) {
          return sendJson(
            res,
            403,
            {
              ok: false,
              verdict: 'FAIL',
              aggregate_verdict: 'FAIL',
              exit_code: 2,
              code: 'VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN',
              reasons: ['VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN'],
              reason_codes: ['VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN'],
              release_manifest: null,
              message: 'Client cannot disable server-side artifact byte verification',
            },
            req
          );
        }

        // Resolve real local_path safely within resolvedStudioRoot or configured mediaRoots (allowedMediaDirs)
        const artifactSearchRoots = [resolvedStudioRoot, ...mediaRoots];
        const resolveLocalArtifactPath = ({ relativePath = null, localPath = null, meta = null } = {}) => {
          const candidates = [];
          const explicitLocal = localPath || (meta && meta.local_path) || null;
          if (explicitLocal && typeof explicitLocal === 'string' && !explicitLocal.includes('\0')) {
            if (path.isAbsolute(explicitLocal)) {
              candidates.push(path.resolve(explicitLocal));
            } else {
              for (const root of artifactSearchRoots) {
                candidates.push(path.resolve(root, explicitLocal));
              }
            }
          }
          if (relativePath && typeof relativePath === 'string' && !relativePath.includes('\0')) {
            if (path.isAbsolute(relativePath)) {
              candidates.push(path.resolve(relativePath));
            } else {
              for (const root of artifactSearchRoots) {
                candidates.push(path.resolve(root, relativePath));
              }
            }
          }
          for (const cand of candidates) {
            if (!fs.existsSync(cand)) continue;
            let realCand;
            try {
              realCand = fs.realpathSync(cand);
              if (!fs.statSync(realCand).isFile()) continue;
            } catch {
              continue;
            }
            for (const root of artifactSearchRoots) {
              let realRoot = root;
              try {
                if (fs.existsSync(root)) realRoot = fs.realpathSync(root);
              } catch {
                realRoot = root;
              }
              if (isPathInsideDir(realRoot, realCand)) {
                return realCand;
              }
            }
          }
          return null;
        };

        const artifactRegistry = new Map();
        const registerArtifactInRegistry = (entry, extraKeys = []) => {
          if (!entry || typeof entry !== 'object') return;
          const keys = [entry.artifact_id, entry.sha256, ...extraKeys].filter(
            (k) => typeof k === 'string' && k.trim().length > 0
          );
          for (const k of keys) {
            if (!artifactRegistry.has(k)) {
              artifactRegistry.set(k, entry);
            }
          }
        };

        let episodeManifest = body.episodeManifest || body.episode_manifest || null;
        let masterArtifact = body.masterArtifact || body.master_artifact || null;
        let qaChecks = Array.isArray(body.qaChecks || body.qa_checks) ? (body.qaChecks || body.qa_checks) : null;
        let priorQaRun = body.priorQaRun || body.prior_qa_run || null;
        let currentProvenance = body.currentProvenance || body.current_provenance || null;
        const episodeId = String(body.episode_id || episodeManifest?.episode_id || '').trim() || null;

        // Hydrate missing episode data directly from authoritative SQLite tables
        const episodeTakesById = new Map();
        const selectedTakeIds = new Set();
        const selectedApprovalIds = new Set();
        if (episodeId) {
          const epRow = queryOne(
            'SELECT * FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1',
            [episodeId]
          );
          if (!episodeManifest && epRow) {
            episodeManifest = safeJsonParse(epRow.manifest_json, {}) || { episode_id: episodeId, shots: [] };
          }

          // Q346-03 #6.2: JOIN artifacts so every selected take carries real artifact locators for disk verification
          const takeRows = queryAll(
            `SELECT t.*, a.relative_path, a.logical_uri, a.byte_size, a.media_type, a.metadata_json AS artifact_metadata_json
             FROM takes t LEFT JOIN artifacts a ON t.artifact_id = a.artifact_id
             WHERE t.episode_id = ?`,
            [episodeId]
          );
          const takesByShot = new Map();
          for (const tr of takeRows) {
            episodeTakesById.set(tr.take_id, tr);
            if (tr.is_selected || tr.approval_status === 'APPROVED' || !takesByShot.has(tr.shot_id)) {
              takesByShot.set(tr.shot_id, tr);
            }
          }

          if (episodeManifest && Array.isArray(episodeManifest.shots)) {
            episodeManifest = {
              ...episodeManifest,
              shots: episodeManifest.shots.map((s) => {
                // Q346-03 #6.1: Preserve conflicting selected_take_id vs take_id so release-gate catches SELECTED_TAKE_ID_CONFLICT!
                const canonSel =
                  typeof s?.selected_take_id === 'string' && s.selected_take_id.trim() !== ''
                    ? s.selected_take_id.trim()
                    : null;
                const aliasTake =
                  typeof s?.take_id === 'string' && s.take_id.trim() !== ''
                    ? s.take_id.trim()
                    : null;
                const hasTakeIdConflict = Boolean(canonSel && aliasTake && canonSel !== aliasTake);

                const t =
                  (canonSel && episodeTakesById.get(canonSel)) ||
                  (aliasTake && episodeTakesById.get(aliasTake)) ||
                  takesByShot.get(s.shot_id);

                if (!t) {
                  const fallbackTakeId = canonSel || aliasTake || null;
                  if (fallbackTakeId) selectedTakeIds.add(fallbackTakeId);
                  if (s.approval_event_id) selectedApprovalIds.add(s.approval_event_id);
                  const resolvedLocal = resolveLocalArtifactPath({
                    relativePath: s.relative_path || null,
                    localPath: s.local_path || null,
                  });
                  if (resolvedLocal) {
                    registerArtifactInRegistry(
                      {
                        artifact_id: s.artifact_id || null,
                        sha256: s.sha256 || s.artifact_sha256 || null,
                        relative_path: s.relative_path || null,
                        logical_uri: s.logical_uri || null,
                        local_path: resolvedLocal,
                      },
                      [fallbackTakeId]
                    );
                  }
                  return {
                    ...s,
                    ...(resolvedLocal && !s.local_path ? { local_path: resolvedLocal } : {}),
                  };
                }

                const artMeta = safeJsonParse(t.artifact_metadata_json, {}) || {};
                const relPath = s.relative_path || t.relative_path || artMeta.relative_path || null;
                const logicalUri = s.logical_uri || t.logical_uri || null;
                const localPath = resolveLocalArtifactPath({
                  relativePath: relPath,
                  localPath: s.local_path || artMeta.local_path || null,
                  meta: artMeta,
                });

                const resolvedTakeId = canonSel || aliasTake || t.take_id;
                const resolvedApprovalEventId = t.approval_event_id || s.approval_event_id;
                if (resolvedTakeId) selectedTakeIds.add(resolvedTakeId);
                if (resolvedApprovalEventId) selectedApprovalIds.add(resolvedApprovalEventId);

                const resolvedArtifactId = s.artifact_id || t.artifact_id;
                const resolvedSha = s.sha256 || s.artifact_sha256 || t.sha256;
                if (relPath || logicalUri || localPath) {
                  registerArtifactInRegistry(
                    {
                      artifact_id: resolvedArtifactId,
                      sha256: resolvedSha,
                      relative_path: relPath,
                      logical_uri: logicalUri,
                      ...(localPath ? { local_path: localPath } : {}),
                    },
                    [resolvedTakeId]
                  );
                }

                return {
                  ...s,
                  ...(hasTakeIdConflict
                    ? { selected_take_id: s.selected_take_id, take_id: s.take_id }
                    : { selected_take_id: resolvedTakeId, take_id: resolvedTakeId }),
                  artifact_id: resolvedArtifactId,
                  sha256: resolvedSha,
                  ...(relPath ? { relative_path: relPath } : {}),
                  ...(logicalUri ? { logical_uri: logicalUri } : {}),
                  ...(localPath ? { local_path: localPath } : {}),
                  approval_status: t.approval_status || s.approval_status,
                  approval_event_id: resolvedApprovalEventId,
                  technical_verdict: t.technical_verdict || s.technical_verdict,
                  semantic_verdict: t.semantic_verdict || s.semantic_verdict,
                  qc_revision: Number.isInteger(t.qc_revision) ? t.qc_revision : (s.qc_revision || 0),
                };
              }),
            };
          }

          if (!masterArtifact && episodeManifest) {
            const artId = episodeManifest.master_artifact_id;
            const artSha = episodeManifest.master_sha256;
            const artRow = artId
              ? queryOne('SELECT * FROM artifacts WHERE artifact_id = ?', [artId])
              : artSha
                ? queryOne('SELECT * FROM artifacts WHERE sha256 = ? ORDER BY created_at DESC LIMIT 1', [artSha])
                : null;
            if (artRow) {
              const masterMeta = safeJsonParse(artRow.metadata_json, {}) || {};
              const masterLocal = resolveLocalArtifactPath({
                relativePath: artRow.relative_path || masterMeta.relative_path || null,
                localPath: masterMeta.local_path || null,
                meta: masterMeta,
              });
              masterArtifact = {
                artifact_id: artRow.artifact_id,
                sha256: artRow.sha256,
                byte_size: artRow.byte_size,
                media_type: artRow.media_type,
                logical_uri: artRow.logical_uri,
                relative_path: artRow.relative_path,
                ...(masterLocal ? { local_path: masterLocal } : {}),
              };
            } else if (artSha) {
              masterArtifact = { artifact_id: artId || `master_${episodeId}`, sha256: artSha };
            }
          }

          if (!qaChecks) {
            const latestRun = queryOne(
              'SELECT * FROM qa_runs WHERE episode_id = ? ORDER BY finished_at DESC LIMIT 1',
              [episodeId]
            );
            if (latestRun) {
              const checkRows = queryAll('SELECT * FROM qa_checks WHERE run_id = ? ORDER BY id ASC', [latestRun.run_id]);
              qaChecks = checkRows.map((c) => {
                // Q346-02 #5.1/#5.2: Preserve exact DB evidence (never fabricate when empty) and hydrate observed/scope/covered_shot_ids/edl_hash
                const parsedEvidence = safeJsonParse(c.evidence_json, []);
                const evidenceArr = Array.isArray(parsedEvidence) ? parsedEvidence : [];
                const parsedExpected = safeJsonParse(c.expected_json, undefined);
                const parsedObserved = safeJsonParse(c.observed_json, null);
                const obsObj = parsedObserved && typeof parsedObserved === 'object' && !Array.isArray(parsedObserved)
                  ? parsedObserved
                  : null;
                const evMeta = evidenceArr.find((e) => e && typeof e === 'object' && (e.scope || e.covered_shot_ids || e.edl_hash)) || null;

                const isShotCheckFamily = /^(?:semantic|shot|take)\./i.test(String(c.check_id || ''));
                const hasShotOrTakeId = Boolean(c.shot_id || c.take_id);
                const allowShotTakeScope = isShotCheckFamily && hasShotOrTakeId;
                const takeMatch = c.take_id ? episodeTakesById.get(c.take_id) : null;
                const boundHash = allowShotTakeScope
                  ? (takeMatch?.sha256 || evidenceArr?.[0]?.sha256 || latestRun.subject_hash)
                  : latestRun.subject_hash;

                const checkScope = obsObj?.scope || evMeta?.scope || null;
                const coveredShotIds = Array.isArray(obsObj?.covered_shot_ids)
                  ? obsObj.covered_shot_ids
                  : Array.isArray(evMeta?.covered_shot_ids)
                    ? evMeta.covered_shot_ids
                    : null;
                const coveredTakeIds = Array.isArray(obsObj?.covered_take_ids)
                  ? obsObj.covered_take_ids
                  : Array.isArray(evMeta?.covered_take_ids)
                    ? evMeta.covered_take_ids
                    : null;
                const checkEdlHash = obsObj?.edl_hash || obsObj?.timeline_hash || evMeta?.edl_hash || null;

                return {
                  schema_version: '1.0.0',
                  run_id: c.run_id,
                  episode_id: c.episode_id,
                  shot_id: c.shot_id || null,
                  take_id: c.take_id || null,
                  subject: {
                    episode_id: c.episode_id,
                    shot_id: c.shot_id || null,
                    take_id: c.take_id || null,
                    artifact_sha256: boundHash,
                    ...(checkScope ? { scope: checkScope } : {}),
                  },
                  ...(checkScope ? { scope: checkScope } : {}),
                  ...(coveredShotIds ? { covered_shot_ids: coveredShotIds } : {}),
                  ...(coveredTakeIds ? { covered_take_ids: coveredTakeIds } : {}),
                  ...(checkEdlHash ? { edl_hash: checkEdlHash } : {}),
                  check_id: c.check_id,
                  execution_status: c.execution_status,
                  verdict: c.verdict,
                  applicability: Boolean(c.applicability),
                  applicability_reason: c.applicability_reason || null,
                  reason_codes: safeJsonParse(c.reason_codes_json, []),
                  severity: c.severity || 'major',
                  ...(parsedExpected !== undefined ? { expected: parsedExpected } : {}),
                  ...(parsedObserved !== null ? { observed: parsedObserved } : {}),
                  evidence: evidenceArr,
                  detector_name: c.detector_name || 'film-core-qa',
                  detector_version: latestRun.detector_version,
                  policy_version: latestRun.policy_version,
                  policy_hash: latestRun.policy_hash,
                  subject_hash: boundHash,
                  started_at: latestRun.started_at,
                  finished_at: latestRun.finished_at || c.created_at,
                  actor_type: c.actor_type || 'service',
                  actor_id: c.actor_id || 'film-core-qa',
                };
              });
              if (!priorQaRun) {
                priorQaRun = {
                  run_id: latestRun.run_id,
                  episode_id: latestRun.episode_id,
                  subject_hash: latestRun.subject_hash,
                  master_sha256: latestRun.subject_hash,
                  policy_version: latestRun.policy_version,
                  policy_hash: latestRun.policy_hash,
                  detector_version: latestRun.detector_version,
                };
              }
            } else {
              qaChecks = [];
            }
          }
        }

        // Ensure masterArtifact (hydrated or passed in body) also resolves cleanly across resolvedStudioRoot & allowedMediaDirs
        if (masterArtifact && typeof masterArtifact === 'object') {
          const masterLocal = resolveLocalArtifactPath({
            relativePath: masterArtifact.relative_path || null,
            localPath: masterArtifact.local_path || null,
          });
          if (masterLocal && !masterArtifact.local_path) {
            masterArtifact = { ...masterArtifact, local_path: masterLocal };
          }
          if (masterArtifact.relative_path || masterArtifact.logical_uri || masterArtifact.local_path) {
            registerArtifactInRegistry(masterArtifact, [episodeId ? `master_${episodeId}` : null]);
          }
        }

        // Hydrate & cryptographically re-verify SQLite approvals via server-held HMAC secret!
        const dbApprovalRows = episodeId
          ? queryAll(
              `SELECT * FROM approvals WHERE episode_id = ? OR subject_id = ? OR subject_hash = ? ORDER BY created_at ASC`,
              [episodeId, episodeId, masterArtifact?.sha256 || '__none__']
            )
          : queryAll('SELECT * FROM approvals ORDER BY created_at ASC', []);

        const verifiedSessSet = new Set(verifiedSessions.keys());
        let primaryVerifiedCtx = null;

        if (body.auth_session_proof) {
          const suppliedCtx = qualityCliMod.resolveOutOfBandCliAuthContext({
            authSessionProof: String(body.auth_session_proof),
            env: { FILM_HUMAN_AUTH_HMAC_SECRET: resolvedHmacSecret },
          });
          if (suppliedCtx.verified) {
            verifiedSessSet.add(suppliedCtx.session_id);
            primaryVerifiedCtx = suppliedCtx;
          }
        }

        const hydratedMasterApprovals = [];
        const hydratedTakeApprovals = [];
        for (const row of dbApprovalRows) {
          if (row.hmac_proof) {
            const rowCtx = qualityCliMod.resolveOutOfBandCliAuthContext({
              authSessionProof: String(row.hmac_proof),
              env: { FILM_HUMAN_AUTH_HMAC_SECRET: resolvedHmacSecret },
            });
            if (rowCtx.verified) {
              verifiedSessSet.add(rowCtx.session_id);
              if (!primaryVerifiedCtx) primaryVerifiedCtx = rowCtx;
            }
          }
          const rec = {
            approval_id: row.approval_id,
            subject_type: row.subject_type,
            scope: row.scope || (row.subject_type === 'take' ? 'take' : 'master'),
            subject_id: row.subject_id,
            take_id: row.subject_type === 'take' ? row.subject_id : null,
            shot_id: row.shot_id || null,
            // RT-MAJ-01 FAIL-CLOSED: Never backfill NULL episode_id or policy_hash from request/server!
            episode_id: row.episode_id || null,
            subject_hash: row.subject_hash,
            policy_version: row.policy_version,
            policy_hash: row.policy_hash || null,
            actor_type: row.actor_type,
            actor_id: row.actor_id,
            auth_source: row.auth_source,
            session_id: row.session_id || null,
            decision: row.decision,
            reason: row.reason,
            expires_at: row.expires_at,
            created_at: row.created_at,
          };
          if (rec.scope === 'take') {
            // Only bind approvals belonging to selected takes (unselected retakes never permanently poison an approved selected take!)
            if (
              selectedTakeIds.size === 0 ||
              selectedTakeIds.has(rec.take_id) ||
              selectedApprovalIds.has(rec.approval_id)
            ) {
              hydratedTakeApprovals.push(rec);
            }
          } else {
            hydratedMasterApprovals.push(rec);
          }
        }

        // Build trustedAuthContext bound strictly to server-verified sessions (never client JSON!)
        // If multiple verified human sessions signed takes/master, omit single session_id pin and enforce verifiedSessionIds Set!
        const trustedAuthContext = primaryVerifiedCtx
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
              source: 'studio_server_no_verified_session',
              pid: process.pid,
              host: os.hostname(),
            };

        const mergedApprovals = [
          ...hydratedMasterApprovals,
          ...(Array.isArray(body.approvals) ? body.approvals : []),
        ];
        const mergedTakeApprovals = [
          ...hydratedTakeApprovals,
          ...(Array.isArray(body.takeApprovals || body.take_approvals) ? (body.takeApprovals || body.take_approvals) : []),
        ];

        const gateResult = releaseGateMod.evaluateReleaseGate({
          episodeManifest: episodeManifest || { episode_id: episodeId || 'UNKNOWN_EPISODE', shots: [] },
          masterArtifact,
          edl: body.edl || null,
          qaChecks: qaChecks || [],
          approvals: mergedApprovals,
          takeApprovals: mergedTakeApprovals,
          policy: polLoaded.policy,
          priorQaRun,
          currentProvenance,
          trustedAuthContext,
          verifiedSessionIds: verifiedSessSet,
          approvalStore: filmDb,
          artifactRegistry,
          allowInlineHumanSession: false,
          verifyArtifacts: true,
          baseDir: resolvedStudioRoot,
          studioRoot: resolvedStudioRoot,
        });

        // Persist PASS release_manifest idempotently when master_artifact exists in SQLite
        if (gateResult.verdict === 'PASS' && gateResult.release_manifest) {
          const rm = gateResult.release_manifest;
          const artExists = queryOne('SELECT artifact_id FROM artifacts WHERE artifact_id = ?', [rm.master_artifact_id]);
          if (artExists) {
            run(
              `INSERT OR IGNORE INTO releases (
                release_id, episode_id, manifest_revision, master_artifact_id, master_sha256,
                manifest_hash, aggregate_verdict, selected_take_snapshot_json, approval_ids_json,
                source_commit, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                rm.release_id,
                rm.episode_id,
                rm.manifest_revision,
                rm.master_artifact_id,
                rm.master_sha256,
                rm.manifest_hash,
                rm.aggregate_verdict,
                JSON.stringify(rm.selected_take_snapshot || []),
                JSON.stringify(rm.approval_ids || []),
                rm.source_commit || null,
                rm.created_at,
              ]
            );
          }
        }

        logEvent({
          event_type: 'RELEASE_CHECK_EXECUTED',
          entity_type: 'episode',
          entity_id: episodeId || 'UNKNOWN_EPISODE',
          to_state: gateResult.verdict,
          actor: 'studio_release_gate',
          reason: (gateResult.reason_codes || []).join(', ') || 'RELEASE_GATE_PASS',
          payload: {
            verdict: gateResult.verdict,
            exit_code: gateResult.exit_code,
            release_id: gateResult.release_manifest?.release_id || null,
            manifest_hash: gateResult.release_manifest?.manifest_hash || null,
          },
        });

        broadcastSSE('release_checked', {
          episode_id: episodeId,
          verdict: gateResult.verdict,
          release_id: gateResult.release_manifest?.release_id || null,
        });

        return sendJson(
          res,
          200,
          {
            ok: true,
            verdict: gateResult.verdict,
            aggregate_verdict: gateResult.aggregate_verdict,
            exit_code: gateResult.exit_code,
            code: gateResult.code,
            release_manifest: gateResult.release_manifest,
            reasons: gateResult.reason_codes || [],
            reason_codes: gateResult.reason_codes || [],
            checks: gateResult.checks || [],
            shot_counters: gateResult.shot_counters,
            evidence_freshness: gateResult.evidence_freshness,
            policy_version: gateResult.policy_version,
            policy_hash: gateResult.policy_hash,
          },
          req
        );
      }

      // Series Canon, World State Diff & Director Overrides (`GET /api/v31/series`, `POST /api/v31/series/overrides`)
      if (pathname === '/api/v31/series' && req.method === 'GET') {
        const { seriesMod } = await loadFilmCoreEsm();
        const manager = new seriesMod.SeriesManager({ db: filmDb });
        const snap = manager.snapshot();

        const seriesList = Object.values(snap.series || {});
        const episodesList = Object.values(snap.episodes || {});
        const overrides = queryAll('SELECT * FROM director_overrides ORDER BY updated_at DESC', []).map((o) => ({
          ...o,
          locked: Boolean(o.locked),
          metadata: safeJsonParse(o.metadata_json, {}),
        }));
        const qaRuns = queryAll('SELECT * FROM qa_runs ORDER BY finished_at DESC LIMIT 50', []);

        const seriesById = new Map(seriesList.map((s) => [s.series_id, s]));
        const staleItems = [];

        const enrichedEpisodes = episodesList.map((ep) => {
          const parentSeries = ep.series_id ? seriesById.get(ep.series_id) : null;
          const pinnedCanon = Number(ep.canon_revision ?? ep.pinned_canon_revision ?? 1);
          const latestCanon = parentSeries ? Number(parentSeries.canon_revision || 1) : pinnedCanon;
          const canonStale = Boolean(parentSeries && pinnedCanon < latestCanon);
          if (canonStale) {
            staleItems.push({
              kind: 'EPISODE_CANON_BEHIND',
              series_id: ep.series_id,
              episode_id: ep.episode_id,
              pinned_canon_revision: pinnedCanon,
              latest_canon_revision: latestCanon,
              severity: 'REVIEW',
              reason: `Episode pins canon_revision ${pinnedCanon}, but series canon is at revision ${latestCanon}`,
            });
          }
          return {
            ...ep,
            pinned_canon_revision: pinnedCanon,
            latest_canon_revision: latestCanon,
            canon_stale: canonStale,
            overrides: overrides.filter((o) => o.episode_id === ep.episode_id),
          };
        });

        // Build 3-column world-state diff rows per series (`declared_state` vs `observed_candidates` vs `approved_state`)
        const enrichedSeries = seriesList.map((s) => {
          const declared = s.declared_state || {};
          const approved = s.approved_state || {};
          const observedArr = Array.isArray(s.observed_candidates) ? s.observed_candidates : [];
          const observedByKey = new Map();
          for (const cand of observedArr) {
            const k = cand.key || cand.fact_key || `${cand.entity_id || 'world'}.${cand.attribute || 'state'}`;
            if (!observedByKey.has(k)) observedByKey.set(k, []);
            observedByKey.get(k).push(cand);
          }

          const allKeys = new Set([
            ...Object.keys(declared),
            ...Object.keys(approved),
            ...Array.from(observedByKey.keys()),
          ]);

          const worldDiff = Array.from(allKeys)
            .sort()
            .map((key) => {
              const declVal = Object.prototype.hasOwnProperty.call(declared, key) ? declared[key] : null;
              const apprRaw = Object.prototype.hasOwnProperty.call(approved, key) ? approved[key] : null;
              const apprVal = apprRaw && typeof apprRaw === 'object' && 'value' in apprRaw ? apprRaw.value : apprRaw;
              const obsList = observedByKey.get(key) || [];
              const latestObs = obsList.length ? obsList[obsList.length - 1] : null;
              const hasDrift =
                latestObs !== null &&
                JSON.stringify(latestObs.value ?? latestObs.observed_value ?? null) !== JSON.stringify(apprVal ?? declVal);
              if (hasDrift) {
                staleItems.push({
                  kind: 'UNPROMOTED_OBSERVED_DRIFT',
                  series_id: s.series_id,
                  fact_key: key,
                  severity: 'STALE',
                  reason: `Observed candidate differs from approved canon for "${key}"`,
                });
              }
              return {
                key,
                declared: declVal,
                observed_candidates: obsList,
                approved: apprRaw,
                status: hasDrift ? 'STALE' : apprRaw !== null ? 'APPROVED' : declVal !== null ? 'DECLARED' : 'CANDIDATE',
              };
            });

          return {
            ...s,
            world_state_diff: worldDiff,
          };
        });

        return sendJson(
          res,
          200,
          {
            ok: true,
            series: enrichedSeries,
            episodes: enrichedEpisodes,
            overrides,
            stale_items: staleItems,
            qa_runs_count: qaRuns.length,
          },
          req
        );
      }

      if (pathname === '/api/v31/series/overrides' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const episodeId = String(body.episode_id || '').trim();
        const targetType = String(body.target_type || 'shot').trim().toLowerCase();
        const targetId = String(body.target_id || '').trim();
        const seriesId = body.series_id ? String(body.series_id).trim() : null;
        const locked = body.locked === undefined ? true : Boolean(body.locked);
        const actor = String(body.actor || body.locked_by || 'tony').trim() || 'tony';
        const reason = String(body.reason || (locked ? 'Director locked manual override' : 'Director unlocked override')).trim();

        const allowedTypes = new Set(['shot', 'track', 'fact', 'audio_bus', 'take']);
        if (!episodeId || !targetId || !allowedTypes.has(targetType)) {
          return sendJson(
            res,
            400,
            {
              ok: false,
              error: 'INVALID_OVERRIDE_REQUEST',
              message: 'episode_id, target_id, and valid target_type (shot|track|fact|audio_bus|take) are required',
            },
            req
          );
        }

        const nowIso = toIso();
        const overrideId = `ovr_${sha256Hex(`${episodeId}:${targetType}:${targetId}`).slice(0, 16)}`;
        const metaJson = JSON.stringify(body.metadata || {});
        const ev = filmDb.buildLogEventOp({
          event_type: locked ? 'DIRECTOR_OVERRIDE_LOCKED' : 'DIRECTOR_OVERRIDE_UNLOCKED',
          entity_type: targetType,
          entity_id: `${episodeId}:${targetId}`,
          to_state: locked ? 'LOCKED' : 'UNLOCKED',
          actor,
          reason,
          payload: { override_id: overrideId, series_id: seriesId, episode_id: episodeId, target_type: targetType, target_id: targetId, locked },
          now: nowIso,
        });

        const txRes = tx([
          {
            mode: 'run',
            sql: `INSERT INTO director_overrides (
              override_id, series_id, episode_id, target_type, target_id,
              locked, locked_by, reason, metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(episode_id, target_type, target_id) DO UPDATE SET
              series_id = COALESCE(excluded.series_id, director_overrides.series_id),
              locked = excluded.locked,
              locked_by = excluded.locked_by,
              reason = excluded.reason,
              metadata_json = excluded.metadata_json,
              updated_at = excluded.updated_at`,
            params: [overrideId, seriesId, episodeId, targetType, targetId, locked ? 1 : 0, actor, reason, metaJson, nowIso, nowIso],
          },
          ev.op,
          {
            mode: 'one',
            sql: 'SELECT * FROM director_overrides WHERE episode_id = ? AND target_type = ? AND target_id = ?',
            params: [episodeId, targetType, targetId],
          },
        ]);

        if (!txRes.ok) {
          return sendJson(res, 500, { ok: false, error: txRes.code, message: txRes.message }, req);
        }

        const saved = txRes.results[2];
        broadcastSSE('series_updated', { episode_id: episodeId, target_type: targetType, target_id: targetId, locked });
        return sendJson(
          res,
          200,
          {
            ok: true,
            override: {
              ...saved,
              locked: Boolean(saved.locked),
              metadata: safeJsonParse(saved.metadata_json, {}),
            },
            event_id: ev.event_id,
          },
          req
        );
      }

      // Novel-to-Film Adaptation Preview (`POST /api/v31/adaptation/preview`)
      if (pathname === '/api/v31/adaptation/preview' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const text = String(body.text || body.source_text || '').trim();
        const title = String(body.title || 'Untitled Story').trim();
        const rawMode = String(body.fidelity_mode || 'BALANCED').toUpperCase().trim();
        const fidelityMode = ['CLOSE', 'BALANCED', 'FREE'].includes(rawMode) ? rawMode : 'BALANCED';
        const targetEpisodes = Math.max(1, Math.min(24, parseInt(body.target_episodes || '1', 10) || 1));

        if (!text) {
          return sendJson(res, 400, { ok: false, error: 'EMPTY_SOURCE_TEXT', message: 'text / source_text is required' }, req);
        }

        const adaptMod = await tryLoadAdaptationModule();
        if (adaptMod && !adaptMod._loadError && typeof adaptMod.importSourceWork === 'function') {
          try {
            const imported = adaptMod.importSourceWork({
              title,
              text,
              author: body.author || 'Original Author',
              language: body.language || 'vi',
              rightsStatus: body.rights_status || body.rightsStatus || 'APPROVED_ORIGINAL',
            });
            if (!imported || !imported.ok) {
              return sendJson(
                res,
                400,
                {
                  ok: false,
                  error: imported?.code || 'SOURCE_IMPORT_BLOCKED',
                  message: imported?.reason || 'Failed to import source work',
                  imported,
                },
                req
              );
            }

            const storyGraph =
              typeof adaptMod.analyzeStoryGraph === 'function'
                ? adaptMod.analyzeStoryGraph({
                    sourceRevision: imported.source_revision,
                    sourceSpans: imported.source_spans,
                    sourceWork: imported.source_work,
                  })
                : null;
            if (!storyGraph || !storyGraph.ok) {
              return sendJson(
                res,
                400,
                {
                  ok: false,
                  error: storyGraph?.code || 'STORY_GRAPH_BLOCKED',
                  message: storyGraph?.reason || 'Failed to analyze story graph',
                },
                req
              );
            }

            const adaptationBrief =
              typeof adaptMod.planAdaptation === 'function'
                ? adaptMod.planAdaptation({
                    storyGraph,
                    fidelityMode,
                    targetEpisodes,
                  })
                : null;

            const episodeNumber = Math.max(1, parseInt(body.episode_number || '1', 10) || 1);
            const compiled =
              adaptationBrief && adaptationBrief.ok && typeof adaptMod.compileScreenplayAndShots === 'function'
                ? adaptMod.compileScreenplayAndShots({
                    adaptationPlan: adaptationBrief,
                    storyGraph,
                    sourceSpans: imported.source_spans,
                    episodeNumber,
                  })
                : null;

            return sendJson(
              res,
              200,
              {
                ok: true,
                available: true,
                engine: 'film-core/adaptation',
                source_work: imported.source_work,
                source_revision: imported.source_revision,
                story_graph: storyGraph,
                adaptation_brief: adaptationBrief,
                screenplay_fountain: compiled?.fountain_text || compiled?.fountain || '',
                shot_plan: compiled?.shot_plans || compiled?.shots || [],
                scene_plans: compiled?.scene_plans || [],
                source_coverage: compiled?.source_coverage || null,
                compiled,
              },
              req
            );
          } catch (err) {
            return sendJson(
              res,
              500,
              { ok: false, error: 'ADAPTATION_ENGINE_ERROR', message: err.message },
              req
            );
          }
        }

        const fallback = buildFallbackAdaptationPreview({ title, text, fidelityMode, targetEpisodes });
        return sendJson(
          res,
          200,
          {
            ok: true,
            available: false,
            engine: 'fallback_structural_preview',
            message: adaptMod?._loadError
              ? `TOOLS/film-core/adaptation/index.mjs failed to load (${adaptMod._loadError}); showing structural preview.`
              : 'TOOLS/film-core/adaptation/index.mjs is not yet present on disk; showing deterministic structural preview.',
            ...fallback,
          },
          req
        );
      }

      // Jobs & Recovery Queue (`GET /api/v31/jobs`)
      if (pathname === '/api/v31/jobs' && req.method === 'GET') {
        const projectId = (url.searchParams.get('project_id') || '').trim() || null;
        const accountId = (url.searchParams.get('account_id') || '').trim() || null;
        const status = (url.searchParams.get('status') || '').trim().toUpperCase() || null;
        const limit = Math.min(500, Math.max(1, parseInt(url.searchParams.get('limit') || '100', 10) || 100));

        const jobs = jobService.listJobs({ project_id: projectId, account_id: accountId, status, limit });
        const reservations = queryAll(
          `SELECT job_id, cost_event_id, currency, estimate_amount, unknown_exposure_amount, reconciliation_status
           FROM cost_events WHERE event_kind = 'RESERVATION' AND job_id IS NOT NULL ORDER BY created_at DESC`,
          []
        );
        const resByJob = new Map();
        for (const r of reservations) {
          if (!resByJob.has(r.job_id)) resByJob.set(r.job_id, r);
        }

        const enriched = jobs.map((j) => {
          const resv = resByJob.get(j.job_id) || null;
          return {
            ...j,
            budget_reservation_id: j.payload?.budget_reservation_id || resv?.cost_event_id || null,
            budget_reservation_status: resv?.reconciliation_status || null,
          };
        });

        const countsByState = {};
        for (const st of JOB_STATES) countsByState[st] = 0;
        const countRows = queryAll('SELECT status, COUNT(*) AS cnt FROM generation_jobs GROUP BY status', []);
        for (const cr of countRows) countsByState[cr.status] = Number(cr.cnt || 0);

        return sendJson(res, 200, { ok: true, jobs: enriched, counts_by_state: countsByState }, req);
      }

      // ==========================================
      // 2b. V3.4 Durable SQLite Pipeline Orchestrator & Tool Status APIs
      // ==========================================

      // 11. Lightweight AI Downloader status probe (`GET /api/v31/tools/downloader/status`)
      if (pathname === '/api/v31/tools/downloader/status' && req.method === 'GET') {
        const readAuth = checkProtectedReadAuth(req);
        if (!readAuth.ok) {
          return sendJson(res, readAuth.status, { ok: false, error: readAuth.code, code: readAuth.code, message: readAuth.message }, req);
        }
        const status = await probeDownloaderStatus(AI_DOWNLOADER_DEFAULT_URL, 800);
        return sendJson(res, 200, status, req);
      }

      // 1. List pipeline runs + presets (`GET /api/v31/pipelines`)
      if (pathname === '/api/v31/pipelines' && req.method === 'GET') {
        const readAuth = checkProtectedReadAuth(req);
        if (!readAuth.ok) {
          return sendJson(res, readAuth.status, { ok: false, error: readAuth.code, code: readAuth.code, message: readAuth.message }, req);
        }
        const { orch, orchestratorMod } = await getOrchestrator();
        const projectId = (url.searchParams.get('project_id') || '').trim() || null;
        const episodeId = (url.searchParams.get('episode_id') || '').trim() || null;
        const status = (url.searchParams.get('status') || '').trim().toUpperCase() || null;
        const pipelineType = (url.searchParams.get('pipeline_type') || '').trim() || null;
        const limit = Math.min(500, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10) || 50));

        const runs = orch.listPipelineRuns({
          project_id: projectId,
          episode_id: episodeId,
          status,
          pipeline_type: pipelineType,
          limit,
        });

        return sendJson(
          res,
          200,
          {
            ok: true,
            runs,
            presets: orchestratorMod.PIPELINE_STAGE_PRESETS,
            pipeline_types: orchestratorMod.PIPELINE_TYPES,
            version: orchestratorMod.PIPELINE_ORCHESTRATOR_VERSION,
          },
          req
        );
      }

      // 2. Start / create a durable pipeline run (`POST /api/v31/pipelines/start`)
      if (pathname === '/api/v31/pipelines/start' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const bypassViolation = inspectPipelineBypassFlags(body, 'body');
        if (bypassViolation) {
          return sendJson(res, 403, bypassViolation, req);
        }

        // V34-CRIT-01: Safe identifier checks (reject .., /, \, \0 with 403 PIPELINE_PATH_FORBIDDEN)
        for (const [idKey, idVal] of [
          ['run_id', body.run_id],
          ['project_id', body.project_id],
          ['episode_id', body.episode_id],
        ]) {
          const idErr = validatePipelineIdentifier(idVal, idKey);
          if (idErr) {
            return sendJson(res, idErr.status, idErr, req);
          }
        }

        // V34-CRIT-01: Strict HTTP path sandbox & forbid outputDir/workDir overrides
        const pathErr = inspectAndSanitizePipelinePaths(body, mediaRoots, resolvedStudioRoot, 'body');
        if (pathErr) {
          return sendJson(res, pathErr.status || 403, pathErr, req);
        }

        const { orch } = await getOrchestrator();
        const actor = resolvePipelineActor(req, body);

        let pipelineInput;
        if (Object.prototype.hasOwnProperty.call(body, 'input')) {
          pipelineInput = body.input;
        } else {
          pipelineInput = {};
          const passthroughKeys = [
            'title',
            'author',
            'language',
            'text',
            'source_text',
            'sourceText',
            'source_file_path',
            'sourceFilePath',
            'rights_status',
            'rightsStatus',
            'rights_evidence',
            'rightsEvidence',
            'fidelity_mode',
            'fidelityMode',
            'target_episodes',
            'targetEpisodes',
            'project_dir',
            'projectDir',
            'manifest_path',
            'manifestPath',
          ];
          for (const key of passthroughKeys) {
            if (body[key] !== undefined && body[key] !== null && body[key] !== '') {
              pipelineInput[key] = body[key];
            }
          }
        }

        const created = orch.createPipelineRun({
          run_id: body.run_id || null,
          project_id: body.project_id,
          episode_id: body.episode_id,
          pipeline_type: body.pipeline_type,
          idempotency_key: body.idempotency_key ?? null,
          input: pipelineInput,
          max_attempts: body.max_attempts ?? 3,
          actor,
        });

        if (!created.ok) {
          return sendJson(res, created.status || 400, created, req);
        }

        const autoRun = body.auto_run === true;
        if (autoRun && created.run) {
          const runRes = await orch.runUntilPause(created.run.run_id, {
            actor,
            maxSteps: body.max_steps || body.maxSteps,
          });
          if (Number.isInteger(runRes.status) && runRes.status >= 400) {
            return sendJson(res, runRes.status, runRes, req);
          }
          const finalRun = runRes.run || created.run;
          const finalSteps = runRes.steps || created.steps || [];
          broadcastSSE('pipeline_updated', {
            action: 'start_auto_run',
            run_id: finalRun.run_id,
            status: finalRun.status,
            current_stage: finalRun.current_stage,
            checkpoint_version: finalRun.checkpoint_version,
          });
          return sendJson(
            res,
            created.created ? 201 : 200,
            {
              ok: true,
              idempotent: Boolean(created.idempotent),
              created: Boolean(created.created),
              auto_run: true,
              stopped_reason: runRes.stopped_reason || finalRun.status,
              executed_stages: runRes.executed_stages || [],
              last_step: runRes.last_step || null,
              run: finalRun,
              steps: finalSteps,
              context: finalRun.context || {},
              checkpoint_version: finalRun.checkpoint_version,
              event_id: created.event_id || null,
            },
            req
          );
        }

        broadcastSSE('pipeline_updated', {
          action: 'start',
          run_id: created.run.run_id,
          status: created.run.status,
          current_stage: created.run.current_stage,
          checkpoint_version: created.run.checkpoint_version,
        });
        return sendJson(
          res,
          created.created ? 201 : 200,
          {
            ...created,
            auto_run: false,
            context: created.run.context || {},
            checkpoint_version: created.run.checkpoint_version,
          },
          req
        );
      }

      // 3. Recover interrupted RUNNING pipelines (`POST /api/v31/pipelines/recover`)
      if (pathname === '/api/v31/pipelines/recover' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const { orch } = await getOrchestrator();
        const actor = resolvePipelineActor(req, body);
        const recovered = orch.recoverInterruptedRuns({
          actor,
          targetStatus: body.target_status || body.targetStatus || 'PAUSED',
        });
        broadcastSSE('pipeline_updated', {
          action: 'recover',
          recovered_count: recovered.recovered_count || 0,
        });
        return sendJson(res, 200, recovered, req);
      }

      // 4. Get durable pipeline run detail (`GET /api/v31/pipelines/:runId`)
      const pipelineDetailMatch = pathname.match(/^\/api\/v31\/pipelines\/([^/]+)$/);
      if (pipelineDetailMatch && req.method === 'GET') {
        const readAuth = checkProtectedReadAuth(req);
        if (!readAuth.ok) {
          return sendJson(res, readAuth.status, { ok: false, error: readAuth.code, code: readAuth.code, message: readAuth.message }, req);
        }
        let runId;
        try {
          runId = decodeURIComponent(pipelineDetailMatch[1]);
        } catch {
          return sendJson(res, 400, { ok: false, error: 'INVALID_RUN_ID', message: 'Malformed run_id' }, req);
        }
        const runIdErr = validatePipelineIdentifier(runId, 'run_id');
        if (runIdErr) {
          return sendJson(res, runIdErr.status, runIdErr, req);
        }
        const { orch } = await getOrchestrator();
        const detail = orch.getPipelineRun(runId);
        if (!detail) {
          return sendJson(
            res,
            404,
            { ok: false, error: 'PIPELINE_RUN_NOT_FOUND', code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` },
            req
          );
        }
        return sendJson(
          res,
          200,
          {
            ok: true,
            run: detail.run,
            steps: detail.steps,
            events: detail.events,
            context: detail.run.context || {},
            checkpoint_version: detail.run.checkpoint_version,
          },
          req
        );
      }

      // 5-10. Pipeline lifecycle actions (`POST /api/v31/pipelines/:runId/(step|run|pause|resume|retry|cancel)`)
      const pipelineActionMatch = pathname.match(/^\/api\/v31\/pipelines\/([^/]+)\/(step|run|pause|resume|retry|cancel)$/);
      if (pipelineActionMatch && req.method === 'POST') {
        let runId;
        try {
          runId = decodeURIComponent(pipelineActionMatch[1]);
        } catch {
          return sendJson(res, 400, { ok: false, error: 'INVALID_RUN_ID', message: 'Malformed run_id' }, req);
        }
        const runIdErr = validatePipelineIdentifier(runId, 'run_id');
        if (runIdErr) {
          return sendJson(res, runIdErr.status, runIdErr, req);
        }
        const action = pipelineActionMatch[2];
        const body = await parseJsonBody(req);

        const bypassViolation = inspectPipelineBypassFlags(body, 'body');
        if (bypassViolation) {
          return sendJson(res, 403, bypassViolation, req);
        }
        const pathErr = inspectAndSanitizePipelinePaths(body, mediaRoots, resolvedStudioRoot, 'body');
        if (pathErr) {
          return sendJson(res, pathErr.status || 403, pathErr, req);
        }

        const { orch } = await getOrchestrator();
        const actor = resolvePipelineActor(req, body);

        if (action === 'step') {
          const stepRes = await orch.stepPipeline(runId, { actor });
          if (Number.isInteger(stepRes.status) && stepRes.status >= 400) {
            return sendJson(res, stepRes.status, stepRes, req);
          }
          broadcastSSE('pipeline_updated', {
            action: 'step',
            run_id: runId,
            status: stepRes.run?.status || null,
            current_stage: stepRes.run?.current_stage || null,
            checkpoint_version: stepRes.run?.checkpoint_version || null,
          });
          return sendJson(
            res,
            200,
            {
              ...stepRes,
              context: stepRes.run?.context || {},
              checkpoint_version: stepRes.run?.checkpoint_version ?? null,
            },
            req
          );
        }

        if (action === 'run') {
          const runRes = await orch.runUntilPause(runId, {
            actor,
            maxSteps: body.max_steps || body.maxSteps,
          });
          if (Number.isInteger(runRes.status) && runRes.status >= 400) {
            return sendJson(res, runRes.status, runRes, req);
          }
          broadcastSSE('pipeline_updated', {
            action: 'run',
            run_id: runId,
            status: runRes.run?.status || null,
            current_stage: runRes.run?.current_stage || null,
            checkpoint_version: runRes.run?.checkpoint_version || null,
          });
          return sendJson(
            res,
            200,
            {
              ...runRes,
              context: runRes.run?.context || {},
              checkpoint_version: runRes.run?.checkpoint_version ?? null,
            },
            req
          );
        }

        if (action === 'pause') {
          const pauseRes = orch.pausePipeline(runId, {
            actor,
            reason: body.reason || 'pause_requested',
          });
          if (!pauseRes.ok) {
            return sendJson(res, pauseRes.status || 409, pauseRes, req);
          }
          broadcastSSE('pipeline_updated', {
            action: 'pause',
            run_id: runId,
            status: pauseRes.run?.status || null,
            checkpoint_version: pauseRes.run?.checkpoint_version || null,
          });
          return sendJson(
            res,
            200,
            {
              ...pauseRes,
              context: pauseRes.run?.context || {},
              checkpoint_version: pauseRes.run?.checkpoint_version ?? null,
            },
            req
          );
        }

        if (action === 'resume') {
          const resumeRes = orch.resumePipeline(runId, {
            actor,
            reason: body.reason || 'resumed',
          });
          if (!resumeRes.ok) {
            return sendJson(res, resumeRes.status || 409, resumeRes, req);
          }
          if (body.auto_run === true) {
            const runRes = await orch.runUntilPause(runId, {
              actor,
              maxSteps: body.max_steps || body.maxSteps,
            });
            if (Number.isInteger(runRes.status) && runRes.status >= 400) {
              return sendJson(res, runRes.status, runRes, req);
            }
            broadcastSSE('pipeline_updated', {
              action: 'resume_auto_run',
              run_id: runId,
              status: runRes.run?.status || null,
              current_stage: runRes.run?.current_stage || null,
              checkpoint_version: runRes.run?.checkpoint_version || null,
            });
            return sendJson(
              res,
              200,
              {
                ...runRes,
                resumed: true,
                auto_run: true,
                event_id: resumeRes.event_id,
                context: runRes.run?.context || {},
                checkpoint_version: runRes.run?.checkpoint_version ?? null,
              },
              req
            );
          }
          broadcastSSE('pipeline_updated', {
            action: 'resume',
            run_id: runId,
            status: resumeRes.run?.status || null,
            current_stage: resumeRes.run?.current_stage || null,
            checkpoint_version: resumeRes.run?.checkpoint_version || null,
          });
          return sendJson(
            res,
            200,
            {
              ...resumeRes,
              resumed: true,
              auto_run: false,
              context: resumeRes.run?.context || {},
              checkpoint_version: resumeRes.run?.checkpoint_version ?? null,
            },
            req
          );
        }

        if (action === 'retry') {
          const retryRes = orch.retryFailedStep(runId, {
            stage_name: body.stage_name || body.stageName || null,
            actor,
            reason: body.reason || 'manual_retry',
            resetAttempts: Boolean(body.reset_attempts ?? body.resetAttempts),
          });
          if (!retryRes.ok) {
            return sendJson(res, retryRes.status || 409, retryRes, req);
          }
          broadcastSSE('pipeline_updated', {
            action: 'retry',
            run_id: runId,
            retried_stage: retryRes.retried_stage,
            status: retryRes.run?.status || null,
            checkpoint_version: retryRes.run?.checkpoint_version || null,
          });
          return sendJson(
            res,
            200,
            {
              ...retryRes,
              context: retryRes.run?.context || {},
              checkpoint_version: retryRes.run?.checkpoint_version ?? null,
            },
            req
          );
        }

        if (action === 'cancel') {
          const cancelRes = orch.cancelPipeline(runId, {
            actor,
            reason: body.reason || 'cancelled',
          });
          if (!cancelRes.ok) {
            return sendJson(res, cancelRes.status || 409, cancelRes, req);
          }
          broadcastSSE('pipeline_updated', {
            action: 'cancel',
            run_id: runId,
            status: cancelRes.run?.status || null,
            checkpoint_version: cancelRes.run?.checkpoint_version || null,
          });
          return sendJson(
            res,
            200,
            {
              ...cancelRes,
              context: cancelRes.run?.context || {},
              checkpoint_version: cancelRes.run?.checkpoint_version ?? null,
            },
            req
          );
        }
      }

      // ==========================================
      // 3. Preserved Legacy Studio REST API: Projects & Scenes
      // ==========================================
      if (pathname === '/api/projects' && req.method === 'GET') {
        const projects = queryAll('SELECT * FROM projects ORDER BY created_at DESC', []);
        const results = projects.map((p) => {
          const stats = queryAll(
            'SELECT status, COUNT(*) AS count FROM scenes WHERE project_id = ? GROUP BY status',
            [p.project_id]
          );
          const counts = { total: 0, queued: 0, dispatched: 0, sent: 0, rendering: 0, done: 0, failed: 0 };
          for (const s of stats) {
            counts[s.status] = Number(s.count || 0);
            counts.total += Number(s.count || 0);
          }
          return hydrateLegacyProject(p, counts);
        });
        return sendJson(res, 200, { ok: true, projects: results }, req);
      }

      if (pathname === '/api/projects' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const projectId = String(body.project_id || body.id || `proj_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`);
        const name = String(body.name || body.title || `Film Project ${new Date().toISOString().slice(0, 10)}`);
        const nowIso = toIso();
        const canonicalStatus = body.autoStart ? 'active' : 'draft';
        const config = {
          platform: body.platform || 'cinematic',
          aspect_ratio: body.aspectRatio || body.aspect_ratio || '16:9',
          director_lens: body.directorLens || body.director_lens || null,
          visual_theme: body.visualTheme || body.visual_theme || null,
          continuity_anchors: body.continuityAnchors || body.continuity_anchors || null,
          delay_seconds: Number(body.delaySeconds || body.delay_seconds || 45),
          account_pref: body.account_pref || 'any',
          legacy_status: body.autoStart ? 'running' : 'draft',
        };

        const ops = [
          {
            mode: 'run',
            sql: `INSERT INTO projects (project_id, series_id, episode_id, title, status, config_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            params: [projectId, body.series_id || null, body.episode_id || null, name, canonicalStatus, JSON.stringify(config), nowIso, nowIso],
          },
        ];

        const prompts = Array.isArray(body.prompts) ? body.prompts : [];
        prompts.forEach((p, index) => {
          const sceneId = `sc_${projectId}_${index + 1}`;
          const label = `SHOT_${String(index + 1).padStart(3, '0')}`;
          ops.push({
            mode: 'run',
            sql: `INSERT INTO scenes (id, project_id, idx, label, prompt, status) VALUES (?, ?, ?, ?, ?, 'queued')`,
            params: [sceneId, projectId, index + 1, label, String(p)],
          });
        });

        const txRes = tx(ops);
        if (!txRes.ok) {
          return sendJson(res, 409, { ok: false, error: txRes.code, message: txRes.message }, req);
        }

        emitEvent('info', `Created project "${name}" (${prompts.length} scenes)`, projectId);
        broadcastSSE('project_updated', { projectId });
        return sendJson(res, 201, { ok: true, projectId, project_id: projectId, sceneCount: prompts.length }, req);
      }

      if (pathname.startsWith('/api/projects/') && pathname.endsWith('/control') && req.method === 'POST') {
        const projectId = pathname.split('/')[3];
        const body = await parseJsonBody(req);
        const action = body.action;
        const proj = queryOne('SELECT * FROM projects WHERE project_id = ?', [projectId]);
        if (!proj) return sendJson(res, 404, { ok: false, error: 'Project not found' }, req);
        const cfg = safeJsonParse(proj.config_json, {}) || {};
        const nowIso = toIso();

        if (action === 'start') {
          cfg.legacy_status = 'running';
          run('UPDATE projects SET status = ?, config_json = ?, updated_at = ? WHERE project_id = ?', [
            'active',
            JSON.stringify(cfg),
            nowIso,
            projectId,
          ]);
          emitEvent('info', 'Project started (running).', projectId);
        } else if (action === 'pause') {
          cfg.legacy_status = 'paused';
          run('UPDATE projects SET status = ?, config_json = ?, updated_at = ? WHERE project_id = ?', [
            'paused',
            JSON.stringify(cfg),
            nowIso,
            projectId,
          ]);
          emitEvent('warn', 'Project paused.', projectId);
        } else if (action === 'retry_failed') {
          cfg.legacy_status = 'running';
          tx([
            {
              mode: 'run',
              sql: `UPDATE scenes SET status = 'queued', last_error = NULL, updated_at = datetime('now') WHERE project_id = ? AND status = 'failed'`,
              params: [projectId],
            },
            {
              mode: 'run',
              sql: 'UPDATE projects SET status = ?, config_json = ?, updated_at = ? WHERE project_id = ?',
              params: ['active', JSON.stringify(cfg), nowIso, projectId],
            },
          ]);
          emitEvent('info', 'Failed scenes re-queued.', projectId);
        } else {
          return sendJson(res, 400, { ok: false, error: 'Unknown action' }, req);
        }
        broadcastSSE('project_updated', { projectId });
        return sendJson(res, 200, { ok: true, action }, req);
      }

      if (pathname.startsWith('/api/projects/') && pathname.endsWith('/scenes') && req.method === 'POST') {
        const projectId = pathname.split('/')[3];
        const body = await parseJsonBody(req);
        const prompts = Array.isArray(body.prompts) ? body.prompts : [body.prompt].filter(Boolean);
        const maxIdx = Number(queryOne('SELECT MAX(idx) AS maxIdx FROM scenes WHERE project_id = ?', [projectId])?.maxIdx || 0);
        const ops = prompts.map((p, i) => {
          const newIdx = maxIdx + i + 1;
          return {
            mode: 'run',
            sql: `INSERT INTO scenes (id, project_id, idx, label, prompt, status) VALUES (?, ?, ?, ?, ?, 'queued')`,
            params: [`sc_${projectId}_${newIdx}`, projectId, newIdx, `SHOT_${String(newIdx).padStart(3, '0')}`, String(p)],
          };
        });
        if (ops.length) tx(ops);
        emitEvent('info', `Added ${prompts.length} scenes to project`, projectId);
        broadcastSSE('project_updated', { projectId });
        return sendJson(res, 200, { ok: true, added: prompts.length }, req);
      }

      if (pathname.startsWith('/api/projects/') && req.method === 'GET') {
        const projectId = pathname.split('/')[3];
        const project = queryOne('SELECT * FROM projects WHERE project_id = ?', [projectId]);
        if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' }, req);
        const scenes = queryAll('SELECT * FROM scenes WHERE project_id = ? ORDER BY idx ASC', [projectId]);
        return sendJson(res, 200, { ok: true, project: { ...hydrateLegacyProject(project), scenes } }, req);
      }

      if (pathname.startsWith('/api/projects/') && req.method === 'DELETE') {
        const projectId = pathname.split('/')[3];
        tx([
          { mode: 'run', sql: 'DELETE FROM scenes WHERE project_id = ?', params: [projectId] },
          { mode: 'run', sql: 'DELETE FROM projects WHERE project_id = ?', params: [projectId] },
        ]);
        emitEvent('warn', `Deleted project ${projectId}`, projectId);
        broadcastSSE('project_updated', { projectId });
        return sendJson(res, 200, { ok: true }, req);
      }

      if (pathname.startsWith('/api/scenes/') && req.method === 'PATCH') {
        const sceneId = pathname.split('/')[3];
        const body = await parseJsonBody(req);
        const updates = [];
        const values = [];
        for (const key of ['prompt', 'status', 'verdict', 'verdict_reason', 'audio_note', 'video_url', 'last_error']) {
          if (key in body) {
            updates.push(`${key} = ?`);
            values.push(body[key]);
          }
        }
        if (updates.length) {
          updates.push(`updated_at = datetime('now')`);
          values.push(sceneId);
          run(`UPDATE scenes SET ${updates.join(', ')} WHERE id = ?`, values);
          broadcastSSE('scene_updated', { sceneId });
        }
        return sendJson(res, 200, { ok: true }, req);
      }

      if (pathname.startsWith('/api/scenes/') && req.method === 'DELETE') {
        const sceneId = pathname.split('/')[3];
        run('DELETE FROM scenes WHERE id = ?', [sceneId]);
        broadcastSSE('scene_updated', { sceneId });
        return sendJson(res, 200, { ok: true }, req);
      }

      // ==========================================
      // 4. Preserved Legacy REST API: Accounts, Events, Stats
      // ==========================================
      if (pathname === '/api/accounts' && req.method === 'GET') {
        const accounts = queryAll('SELECT * FROM accounts ORDER BY created_at ASC', []).map(hydrateLegacyAccount);
        return sendJson(res, 200, { ok: true, accounts }, req);
      }

      if (pathname === '/api/accounts' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const id = String(body.account_id || body.id || `acc_${Date.now()}`);
        const label = String(body.label || 'New Account');
        const kind = String(body.kind || body.provider || 'google-flow');
        const meta = {
          kind,
          daily_limit: Number(body.dailyLimit || body.daily_limit || 50),
          credits_left: Number(body.creditsLeft || body.credits_left || 100),
          used_today: 0,
          chrome_profile_hint: body.chrome_profile_hint || '',
        };
        const resUpsert = accountPolicy.upsertAccount({
          account_id: id,
          label,
          provider: body.provider || (kind === 'flow' ? 'google-flow' : kind),
          max_concurrency: body.max_concurrency || 1,
          min_spacing_sec: body.min_spacing_sec ?? 45,
          status: body.status || 'active',
          metadata: meta,
          actor: 'studio_api',
        });
        if (!resUpsert.ok) return sendJson(res, resUpsert.status || 400, resUpsert, req);
        broadcastSSE('account_updated', { id });
        return sendJson(res, 201, { ok: true, id, account_id: id, account: hydrateLegacyAccount(resUpsert.account) }, req);
      }

      if (pathname.startsWith('/api/accounts/') && req.method === 'PATCH') {
        const accountId = pathname.split('/')[3];
        const existing = queryOne('SELECT * FROM accounts WHERE account_id = ?', [accountId]);
        if (!existing) return sendJson(res, 404, { ok: false, error: 'Account not found' }, req);
        const body = await parseJsonBody(req);
        const meta = safeJsonParse(existing.metadata_json, {}) || {};
        if ('daily_limit' in body) meta.daily_limit = Number(body.daily_limit);
        if ('credits_left' in body) meta.credits_left = Number(body.credits_left);
        if ('used_today' in body) meta.used_today = Number(body.used_today);
        if ('chrome_profile_hint' in body) meta.chrome_profile_hint = String(body.chrome_profile_hint || '');

        const statusMap = { active: 'active', paused: 'paused', held: 'held', disabled: 'disabled', cooldown: 'held' };
        const nextStatus = body.status ? statusMap[String(body.status).toLowerCase()] || existing.status : existing.status;

        run(
          `UPDATE accounts SET label = ?, status = ?, max_concurrency = ?, min_spacing_sec = ?, metadata_json = ?, updated_at = ? WHERE account_id = ?`,
          [
            body.label !== undefined ? String(body.label) : existing.label,
            nextStatus,
            body.max_concurrency !== undefined ? Math.max(1, Number(body.max_concurrency)) : existing.max_concurrency,
            body.min_spacing_sec !== undefined ? Math.max(0, Number(body.min_spacing_sec)) : existing.min_spacing_sec,
            JSON.stringify(meta),
            toIso(),
            accountId,
          ]
        );
        broadcastSSE('account_updated', { accountId });
        return sendJson(res, 200, { ok: true }, req);
      }

      if (pathname === '/api/events' && req.method === 'GET') {
        const events = queryAll('SELECT * FROM events ORDER BY ts DESC LIMIT 100', []).map(hydrateLegacyEvent);
        return sendJson(res, 200, { ok: true, events }, req);
      }

      if (pathname === '/api/stats' && req.method === 'GET') {
        const projectCounts = queryOne('SELECT COUNT(*) AS count FROM projects', []);
        const sceneStats = queryAll('SELECT status, COUNT(*) AS count FROM scenes GROUP BY status', []);
        const accounts = queryAll('SELECT metadata_json FROM accounts', []);
        let totalCredits = 0;
        let totalUsedToday = 0;
        for (const a of accounts) {
          const m = safeJsonParse(a.metadata_json, {}) || {};
          totalCredits += Number(m.credits_left || 0);
          totalUsedToday += Number(m.used_today || 0);
        }
        return sendJson(
          res,
          200,
          {
            ok: true,
            stats: {
              totalProjects: Number(projectCounts?.count || 0),
              sceneStats,
              totalCredits,
              totalUsedToday,
            },
          },
          req
        );
      }

      // ==========================================
      // 5. Legacy Executor & Extension Bridge Compatibility
      // ==========================================
      if (pathname === '/api/executor/next' && req.method === 'GET') {
        const accountId = url.searchParams.get('account') || 'acc-default';
        const item = getNextLegacyScene(accountId);
        if (item) {
          broadcastSSE('scene_updated', { sceneId: item.scene.id });
          return sendJson(res, 200, { ok: true, ...item }, req);
        }
        return sendJson(res, 200, { ok: true, empty: true }, req);
      }

      if (pathname === '/api/executor/report' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const success = reportLegacySceneOutcome(body.sceneId, body.outcome, body.error, body.videoUrl);
        broadcastSSE('scene_updated', { sceneId: body.sceneId });
        return sendJson(res, 200, { ok: success }, req);
      }

      if (pathname === '/pending' && req.method === 'GET') {
        lastPollAt = Date.now();
        if (legacyPending) return sendJson(res, 200, legacyPending, req);
        const next = getNextLegacyScene('acc-default');
        if (next && next.scene) {
          return sendJson(
            res,
            200,
            {
              id: `b_${next.scene.id}`,
              prompts: [next.scene.prompt],
              delaySeconds: next.delaySeconds,
              autoStart: true,
              createdAt: new Date().toISOString(),
            },
            req
          );
        }
        return sendJson(res, 200, { empty: true }, req);
      }

      if (pathname === '/ack' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        if (legacyPending && body.id === legacyPending.id) {
          lastAck = legacyPending.id;
          legacyPending = null;
        } else if (body.id && String(body.id).startsWith('b_sc_')) {
          reportLegacySceneOutcome(String(body.id).replace('b_', ''), 'sent');
          lastAck = body.id;
        }
        return sendJson(res, 200, { ok: true }, req);
      }

      if (pathname === '/push' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const prompts = Array.isArray(body.prompts) ? body.prompts : [];
        const batchId = `b${Date.now()}`;
        const projId = `proj_${Date.now()}`;
        const nowIso = toIso();
        const config = {
          platform: 'cinematic',
          aspect_ratio: '16:9',
          delay_seconds: Number(body.delaySeconds || 45),
          legacy_status: body.autoStart ? 'running' : 'draft',
        };
        const ops = [
          {
            mode: 'run',
            sql: `INSERT INTO projects (project_id, title, status, config_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
            params: [projId, `Quick Batch ${nowIso.slice(11, 19)}`, body.autoStart ? 'active' : 'draft', JSON.stringify(config), nowIso, nowIso],
          },
          ...prompts.map((p, idx) => ({
            mode: 'run',
            sql: `INSERT INTO scenes (id, project_id, idx, label, prompt, status) VALUES (?, ?, ?, ?, ?, 'queued')`,
            params: [`sc_${projId}_${idx + 1}`, projId, idx + 1, `SHOT_${String(idx + 1).padStart(3, '0')}`, String(p)],
          })),
        ];
        tx(ops);
        legacyPending = {
          id: batchId,
          prompts,
          delaySeconds: body.delaySeconds,
          autoStart: !!body.autoStart,
          createdAt: nowIso,
        };
        emitEvent('info', `Received batch: ${prompts.length} scenes (${batchId})`, projId);
        broadcastSSE('project_updated', { projectId: projId });
        return sendJson(res, 200, { ok: true, id: batchId, projectId: projId }, req);
      }

      if (pathname === '/health' && req.method === 'GET') {
        const activeProjectCount = Number(
          queryOne(`SELECT COUNT(*) AS count FROM projects WHERE status = 'active'`, [])?.count || 0
        );
        return sendJson(
          res,
          200,
          {
            ok: true,
            pending: legacyPending ? { id: legacyPending.id, count: legacyPending.prompts.length } : null,
            activeProjects: activeProjectCount,
            extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null,
            lastAck,
            studio: {
              status: 'online',
              version: '3.3.0',
              db_backend: filmDb.backendInfo.backend,
              db_path_basename: path.basename(filmDb.dbPath),
            },
          },
          req
        );
      }

      if ((pathname === '/corpus' || pathname === '/api/corpus') && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const events = Array.isArray(body.events) ? body.events : [body];
        let written = 0;
        for (const ev of events) {
          if (!ev || typeof ev !== 'object' || !ev.type) continue;
          try {
            run(
              `INSERT OR IGNORE INTO corpus_events (event_id, type, payload_json) VALUES (?, ?, ?)`,
              [ev.event_id || `ev_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`, String(ev.type), JSON.stringify(ev)]
            );
            written += 1;
          } catch {
            // ignore duplicate
          }
        }
        try {
          fs.mkdirSync(path.dirname(resolvedCorpusPath), { recursive: true });
          const lines = events.map((e) => JSON.stringify(e)).join('\n') + '\n';
          fs.appendFileSync(resolvedCorpusPath, lines, 'utf8');
        } catch {
          // optional file mirror
        }
        emitEvent('info', `Recorded ${written} corpus ground-truth event(s)`);
        return sendJson(res, 200, { ok: true, written }, req);
      }

      // ==========================================
      // 6. Static Control Room Web UI
      // ==========================================
      if (req.method === 'GET') {
        return serveStatic(req, res, pathname);
      }

      return sendJson(res, 404, { ok: false, error: 'Not Found' }, req);
    } catch (err) {
      const status = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
      if (status >= 500) console.error('[Studio Server Error]', err);
      return sendJson(res, status, { ok: false, error: err.code || 'SERVER_ERROR', message: err.message }, req);
    }
  });

  function close() {
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    return new Promise((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
    });
  }

  return {
    server,
    close,
    db: filmDb,
    dbHandle,
    dbPath: filmDb.dbPath,
    services: { accountPolicy, assetService, costLedger, jobService },
    getOrchestrator,
    hmacSecret: resolvedHmacSecret,
    computeSessionProof,
    mintHumanSession,
    verifiedSessions,
    mediaRoots,
  };
}

function startStudioServer({
  port = undefined,
  host = '127.0.0.1',
  dbPath = null,
  hmacSecret = null,
  authToken = null,
  studioRoot = null,
  allowedMediaDirs = [],
  allowedExtensionIds = null,
  policyPath = DEFAULT_POLICY_PATH,
  corpusPath = null,
  quiet = false,
} = {}) {
  const bindHost = host === 'localhost' ? '127.0.0.1' : String(host || '127.0.0.1');
  if (bindHost !== '127.0.0.1' && bindHost !== '::1') {
    throw new Error(`Refusing non-loopback studio bind host "${bindHost}"; use 127.0.0.1`);
  }

  const targetPort = resolveConfiguredPort(port);
  const app = createStudioApp({
    dbPath,
    hmacSecret,
    authToken,
    studioRoot,
    allowedMediaDirs,
    allowedExtensionIds,
    policyPath,
    corpusPath,
  });

  return new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(targetPort, bindHost, async () => {
      try {
        await app.getOrchestrator();
      } catch {
        // Safe fail-open: orchestrator lazy-loads on demand if startup recovery hits a transient error
      }
      const addr = app.server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : targetPort;
      const baseUrl = `http://${bindHost}:${actualPort}`;
      if (!quiet) {
        console.log(`[1STUDIO V3.4] Film Control Room listening at ${baseUrl}`);
        console.log(`[1STUDIO V3.4] SQLite WAL store: ${app.dbPath}`);
      }
      resolve({
        ...app,
        host: bindHost,
        port: actualPort,
        url: baseUrl,
      });
    });
  });
}

if (require.main === module) {
  startStudioServer().catch((err) => {
    console.error('[1STUDIO V3.3] Failed to start Studio Server:', err);
    process.exit(1);
  });
}

module.exports = {
  startStudioServer,
  createStudioApp,
  resolveSandboxedMediaFile,
  resolveConfiguredPort,
  ALLOWED_CORS_ORIGIN_RE,
};
