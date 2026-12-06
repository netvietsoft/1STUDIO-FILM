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
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EXIT_CODES, resolveConfig } from '../runtime/doctor.mjs';
import { loadPolicyWithHash } from './evidence/provenance.mjs';
import { evaluateReleaseGate } from './release-gate.mjs';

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

export function runReleaseCheckFromFile({
  inputPath,
  policyPath = DEFAULT_POLICY_PATH,
  outPath = null,
  trustedAuthContext = null,
  verifiedSessionIds = null,
  authSessionProof = null,
  env = process.env,
} = {}) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    return {
      schema_version: '1.0.0',
      command_type: 'release-check',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'RELEASE_INPUT_NOT_FOUND',
      reason: `Release input file not found: ${inputPath}`,
    };
  }
  const polLoaded = loadPolicyWithHash(policyPath);
  if (!polLoaded.ok) return { command_type: 'release-check', ...polLoaded };

  const payload = JSON.parse(fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, ''));

  // R2-CRIT-02: ALWAYS pass an explicit process/server-derived trustedAuthContext and disable
  // inline caller_identity fallback so untrusted --input JSON can NEVER self-assert human auth!
  const effectiveTrustedAuthContext =
    trustedAuthContext && typeof trustedAuthContext === 'object'
      ? trustedAuthContext
      : resolveOutOfBandCliAuthContext({ authSessionProof, env });

  const result = evaluateReleaseGate({
    episodeManifest: payload.episodeManifest || payload.episode_manifest,
    masterArtifact: payload.masterArtifact || payload.master_artifact,
    edl: payload.edl || null,
    qaChecks: payload.qaChecks || payload.qa_checks || [],
    approvals: payload.approvals || [],
    policy: payload.policy || polLoaded.policy,
    priorQaRun: payload.priorQaRun || payload.prior_qa_run || null,
    currentProvenance: payload.currentProvenance || payload.current_provenance || null,
    trustedAuthContext: effectiveTrustedAuthContext,
    verifiedSessionIds,
    allowInlineHumanSession: false,
  });

  const out = { command_type: 'release-check', ...result };
  if (outPath) {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  }
  return out;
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
