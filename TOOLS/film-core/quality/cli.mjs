#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Quality & Release Gate CLI Orchestrator
 * Tasks: U09, U10, U11, QA-01..16
 *
 * Orchestrates technical.py, provenance freshness, and release-gate.mjs.
 * Always outputs JSON + exact exit code: 0=PASS, 2=FAIL, 3=REVIEW, 4=BLOCKED, 1=error.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EXIT_CODES, resolveConfig } from '../runtime/doctor.mjs';
import { computeCanonicalSha256 } from '../contracts/index.mjs';
import { loadPolicyWithHash } from './evidence/provenance.mjs';
import { evaluateReleaseGate } from './release-gate.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_POLICY_PATH = path.resolve(__dirname, 'policies', 'pilot-1080p-v1.json');
const TECHNICAL_PY_PATH = path.resolve(__dirname, 'checks', 'technical.py');

export function runTechnicalQa({
  masterPath,
  policyPath = DEFAULT_POLICY_PATH,
  edlPath = null,
  compareBaseline = null,
  outPath = null,
  runtimeMode = 'locked',
  skipLoudness = false,
  config = null,
} = {}) {
  const cfg = config || resolveConfig().config;
  const args = [TECHNICAL_PY_PATH, '--policy', path.resolve(policyPath)];
  if (masterPath) args.push('--master', path.resolve(masterPath));
  if (edlPath) args.push('--edl', path.resolve(edlPath));
  if (compareBaseline) args.push('--compare-baseline', path.resolve(compareBaseline));
  if (outPath) args.push('--out', path.resolve(outPath));
  if (runtimeMode) args.push('--runtime-mode', runtimeMode);
  if (skipLoudness) args.push('--skip-loudness');
  if (cfg.ffmpegBin) args.push('--ffmpeg', cfg.ffmpegBin);
  if (cfg.ffprobeBin) args.push('--ffprobe', cfg.ffprobeBin);

  const res = spawnSync(cfg.pythonBin, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 300000,
    maxBuffer: 50 * 1024 * 1024,
  });

  if (res.error) {
    return {
      schema_version: '1.0.0',
      command_type: 'qa-run',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: res.error.code === 'ETIMEDOUT' ? 'DETECTOR_TIMEOUT' : 'DETECTOR_EXEC_FAILED',
      reason: res.error.message,
    };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(String(res.stdout || '').trim());
  } catch (e) {
    return {
      schema_version: '1.0.0',
      command_type: 'qa-run',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'DETECTOR_INVALID_JSON',
      reason: `technical.py returned invalid JSON (exit ${res.status}): ${String(res.stderr || e.message).slice(0, 400)}`,
    };
  }

  if (!parsed || !parsed.verdict || !Object.prototype.hasOwnProperty.call(EXIT_CODES, parsed.verdict)) {
    return {
      schema_version: '1.0.0',
      command_type: 'qa-run',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'DETECTOR_SCHEMA_INVALID',
      reason: 'technical.py output missing valid verdict',
    };
  }

  return {
    command_type: 'qa-run',
    ...parsed,
    exit_code: EXIT_CODES[parsed.verdict],
  };
}

/**
 * Derive authoritative out-of-band caller context for CLI release-check (R2-CRIT-02).
 * NEVER reads caller identity, verification flags, or secrets from untrusted --input JSON!
 * Defaults to unverified_cli_or_agent (verified: false) unless an out-of-band host HMAC
 * secret (FILM_HUMAN_AUTH_HMAC_SECRET) verifies the CLI --auth-session-proof token.
 */
export function resolveOutOfBandCliAuthContext({
  authSessionProof = null,
  env = process.env,
} = {}) {
  const unverifiedCtx = {
    type: 'unverified_cli_or_agent',
    verified: false,
    source: 'cli_process',
    pid: process.pid,
    host: os.hostname(),
  };
  const secret = env?.FILM_HUMAN_AUTH_HMAC_SECRET;
  if (
    !secret ||
    typeof secret !== 'string' ||
    secret.length < 16 ||
    !authSessionProof ||
    typeof authSessionProof !== 'string'
  ) {
    return unverifiedCtx;
  }
  const dotIdx = authSessionProof.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === authSessionProof.length - 1) {
    return unverifiedCtx;
  }
  const sessionId = authSessionProof.slice(0, dotIdx);
  const providedHex = authSessionProof.slice(dotIdx + 1).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(providedHex)) {
    return unverifiedCtx;
  }
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`human_session:${sessionId}`, 'utf8')
    .digest('hex');
  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return unverifiedCtx;
  }
  return {
    type: 'human_session',
    verified: true,
    session_id: sessionId,
    source: 'host_out_of_band_hmac_session',
    pid: process.pid,
    host: os.hostname(),
  };
}

function resolveOutOfBandTrustedPrincipals({ trustedServicePrincipals = null, env = process.env } = {}) {
  const list = [];
  if (Array.isArray(trustedServicePrincipals)) {
    for (const p of trustedServicePrincipals) {
      if (typeof p === 'string' && p.trim()) list.push(p.trim());
    }
  } else if (trustedServicePrincipals instanceof Set) {
    for (const p of trustedServicePrincipals) {
      if (typeof p === 'string' && p.trim()) list.push(p.trim());
    }
  }
  const envVal = env?.FILM_TRUSTED_SERVICE_PRINCIPALS;
  if (typeof envVal === 'string' && envVal.trim()) {
    for (const tok of envVal.split(',')) {
      if (tok.trim()) list.push(tok.trim());
    }
  }
  return list.length > 0 ? list : null;
}

export function runReleaseCheckFromFile({
  inputPath,
  policyPath = DEFAULT_POLICY_PATH,
  outPath = null,
  trustedAuthContext = null,
  verifiedSessionIds = null,
  trustedServicePrincipals = null,
  approvalStore = null,
  dbPath = null,
  serviceApprovalHmacSecret = null,
  authSessionProof = null,
  cacheDir = null,
  baseDir = null,
  studioRoot = null,
  env = process.env,
} = {}) {
  const writeOutIfNeeded = (obj) => {
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(obj, null, 2), 'utf8');
    }
    return obj;
  };

  if (!inputPath || !fs.existsSync(inputPath)) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'BLOCKED',
      aggregate_verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'RELEASE_INPUT_NOT_FOUND',
      reason_codes: ['RELEASE_INPUT_NOT_FOUND'],
      reason: `Release input file not found: ${inputPath}`,
      release_manifest: null,
    });
  }
  const polLoaded = loadPolicyWithHash(policyPath);
  if (!polLoaded.ok) {
    return writeOutIfNeeded({
      command_type: 'release-check',
      ...polLoaded,
      aggregate_verdict: polLoaded.verdict || 'BLOCKED',
      release_manifest: null,
    });
  }

  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'FAIL',
      aggregate_verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'RELEASE_INPUT_INVALID_JSON',
      reason_codes: ['RELEASE_INPUT_INVALID_JSON'],
      reason: `Failed to parse release input JSON: ${e.message}`,
      release_manifest: null,
    });
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'FAIL',
      aggregate_verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'RELEASE_INPUT_INVALID_OBJECT',
      reason_codes: ['RELEASE_INPUT_INVALID_OBJECT'],
      reason: 'Release input JSON must be a plain object',
      release_manifest: null,
    });
  }

  // F01 (FAIL-CLOSED): Untrusted --input JSON can NEVER override or alter the trusted --policy file!
  if (payload.policy !== undefined && payload.policy !== null) {
    let providedPolicyHash = null;
    if (typeof payload.policy === 'object' && !Array.isArray(payload.policy)) {
      try {
        providedPolicyHash = computeCanonicalSha256(payload.policy);
      } catch {
        providedPolicyHash = null;
      }
    }
    if (!providedPolicyHash || providedPolicyHash !== polLoaded.policy_hash) {
      return writeOutIfNeeded({
        schema_version: '1.0.0',
        command_type: 'release-check',
        verdict: 'FAIL',
        aggregate_verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'POLICY_OVERRIDE_FORBIDDEN',
        reason_codes: ['POLICY_OVERRIDE_FORBIDDEN', 'POLICY_HASH_MISMATCH'],
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        provided_policy_hash: providedPolicyHash,
        reason: 'Untrusted release input attempted to override or alter the trusted release policy',
        release_manifest: null,
      });
    }
  }

  const providedPolicyHashField = payload.policy_hash ?? payload.policyHash ?? null;
  if (
    providedPolicyHashField !== null &&
    String(providedPolicyHashField) !== polLoaded.policy_hash
  ) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'FAIL',
      aggregate_verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'POLICY_HASH_MISMATCH',
      reason_codes: ['POLICY_HASH_MISMATCH', 'POLICY_OVERRIDE_FORBIDDEN'],
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      provided_policy_hash: String(providedPolicyHashField),
      reason: `Input policy_hash (${providedPolicyHashField}) does not match trusted policy (${polLoaded.policy_hash})`,
      release_manifest: null,
    });
  }

  const providedPolicyVersionField = payload.policy_version ?? payload.policyVersion ?? null;
  if (
    providedPolicyVersionField !== null &&
    String(providedPolicyVersionField) !== polLoaded.policy_version
  ) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'FAIL',
      aggregate_verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'POLICY_OVERRIDE_FORBIDDEN',
      reason_codes: ['POLICY_OVERRIDE_FORBIDDEN', 'POLICY_VERSION_MISMATCH'],
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      provided_policy_version: String(providedPolicyVersionField),
      reason: `Input policy_version (${providedPolicyVersionField}) does not match trusted policy (${polLoaded.policy_version})`,
      release_manifest: null,
    });
  }

  const epManifest = payload.episodeManifest || payload.episode_manifest;
  if (
    epManifest &&
    typeof epManifest === 'object' &&
    epManifest.policy_hash &&
    String(epManifest.policy_hash) !== polLoaded.policy_hash
  ) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'FAIL',
      aggregate_verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'POLICY_HASH_MISMATCH',
      reason_codes: ['POLICY_HASH_MISMATCH'],
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      provided_policy_hash: String(epManifest.policy_hash),
      reason: `Episode manifest policy_hash (${epManifest.policy_hash}) does not match trusted policy (${polLoaded.policy_hash})`,
      release_manifest: null,
    });
  }

  if (
    epManifest &&
    typeof epManifest === 'object' &&
    epManifest.policy_version !== undefined &&
    epManifest.policy_version !== null &&
    String(epManifest.policy_version) !== polLoaded.policy_version
  ) {
    return writeOutIfNeeded({
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'FAIL',
      aggregate_verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'POLICY_OVERRIDE_FORBIDDEN',
      reason_codes: ['POLICY_OVERRIDE_FORBIDDEN', 'POLICY_VERSION_MISMATCH'],
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      provided_policy_version: String(epManifest.policy_version),
      reason: `Episode manifest policy_version (${epManifest.policy_version}) does not match trusted policy (${polLoaded.policy_version})`,
      release_manifest: null,
    });
  }

  // R2-CRIT-02: ALWAYS pass an explicit process/server-derived trustedAuthContext and disable
  // inline caller_identity fallback so untrusted --input JSON can NEVER self-assert human auth!
  const effectiveTrustedAuthContext =
    trustedAuthContext && typeof trustedAuthContext === 'object'
      ? trustedAuthContext
      : resolveOutOfBandCliAuthContext({ authSessionProof, env });

  const resolvedBaseDir = baseDir ? path.resolve(baseDir) : path.dirname(path.resolve(inputPath));
  const resolvedStudioRoot = studioRoot
    ? path.resolve(studioRoot)
    : resolveConfig().config.studioRoot;
  const effectivePrincipals = resolveOutOfBandTrustedPrincipals({ trustedServicePrincipals, env });
  const effectiveServiceHmacSecret =
    serviceApprovalHmacSecret ||
    (typeof env?.FILM_SERVICE_APPROVAL_HMAC_SECRET === 'string' && env.FILM_SERVICE_APPROVAL_HMAC_SECRET.length >= 16
      ? env.FILM_SERVICE_APPROVAL_HMAC_SECRET
      : null);

  let effectiveApprovalStore = approvalStore || null;
  if (!effectiveApprovalStore && dbPath && fs.existsSync(path.resolve(dbPath))) {
    try {
      const { FilmCoreDb } = require('../runtime/db.cjs');
      effectiveApprovalStore = new FilmCoreDb({ dbPath: path.resolve(dbPath) });
    } catch {
      effectiveApprovalStore = null;
    }
  }

  // F01 + F02 + Q346-01..03: ALWAYS enforce trusted polLoaded.policy, ALWAYS verify real artifact bytes/hashes on disk,
  // and NEVER read auth context, trusted principals, or HMAC secrets from untrusted --input JSON!
  const result = evaluateReleaseGate({
    episodeManifest: epManifest,
    masterArtifact: payload.masterArtifact || payload.master_artifact,
    edl: payload.edl || null,
    qaChecks: payload.qaChecks || payload.qa_checks || [],
    approvals: payload.approvals || [],
    takeApprovals: payload.takeApprovals || payload.take_approvals || null,
    policy: polLoaded.policy,
    priorQaRun: payload.priorQaRun || payload.prior_qa_run || null,
    currentProvenance: payload.currentProvenance || payload.current_provenance || null,
    trustedAuthContext: effectiveTrustedAuthContext,
    verifiedSessionIds,
    trustedServicePrincipals: effectivePrincipals,
    approvalStore: effectiveApprovalStore,
    serviceApprovalHmacSecret: effectiveServiceHmacSecret,
    allowInlineHumanSession: false,
    verifyArtifacts: true,
    cacheDir: cacheDir ? path.resolve(cacheDir) : null,
    baseDir: resolvedBaseDir,
    studioRoot: resolvedStudioRoot,
  });

  const out = { command_type: 'release-check', ...result };
  return writeOutIfNeeded(out);
}

function parseArgs(argv) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const k = tok.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[k] = next;
        i += 1;
      } else {
        flags[k] = true;
      }
    } else {
      positionals.push(tok);
    }
  }
  return { command: positionals[0] || null, positionals: positionals.slice(1), flags };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    const { command, flags } = parseArgs(process.argv.slice(2));
    let res;
    if (command === 'qa-run') {
      res = runTechnicalQa({
        masterPath: flags.master,
        policyPath: flags.policy || DEFAULT_POLICY_PATH,
        edlPath: flags.edl || null,
        compareBaseline: flags['compare-baseline'] || null,
        outPath: flags.out || null,
        runtimeMode: flags['runtime-mode'] || 'locked',
        skipLoudness: Boolean(flags['skip-loudness']),
      });
    } else if (command === 'release-check') {
      res = runReleaseCheckFromFile({
        inputPath: flags.input,
        policyPath: flags.policy || DEFAULT_POLICY_PATH,
        outPath: flags.out || null,
        authSessionProof: flags['auth-session-proof'] || null,
        cacheDir: flags['cache-dir'] || null,
        dbPath: flags['db-path'] || null,
        baseDir: flags['base-dir'] || null,
        studioRoot: flags['studio-root'] || null,
      });
    } else {
      res = {
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.ERROR,
        code: 'UNKNOWN_COMMAND',
        usage: 'node TOOLS/film-core/quality/cli.mjs <qa-run|release-check> [--master ...] [--input ...] [--policy ...]',
      };
    }
    console.log(JSON.stringify(res, null, 2));
    process.exit(Number.isInteger(res.exit_code) ? res.exit_code : EXIT_CODES.ERROR);
  } catch (e) {
    console.log(JSON.stringify({ verdict: 'ERROR', exit_code: EXIT_CODES.ERROR, error: e.message }, null, 2));
    process.exit(EXIT_CODES.ERROR);
  }
}
