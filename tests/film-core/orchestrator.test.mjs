/**
 * 1STUDIO-FILM V3.4 Durable SQLite Pipeline Orchestrator QA & Security Suite
 * Coverage: ORCH-01 .. ORCH-05
 *
 * Pure Node.js v20+ built-ins + local FFmpeg/Python ONLY — ZERO external npm dependencies,
 * ZERO Docker/Temporal, ZERO hardcoded drive paths, 100% $0 offline.
 * All temporary SQLite databases, clips, stems, and artifacts live in os.tmpdir() and are cleaned up in after().
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  PipelineOrchestrator,
  PIPELINE_ORCHESTRATOR_VERSION,
  PIPELINE_TYPES,
  PIPELINE_STAGE_PRESETS,
} from '../../TOOLS/film-core/orchestrator/index.mjs';
import { loadPolicyWithHash, sha256File } from '../../TOOLS/film-core/quality/evidence/provenance.mjs';
import { SHA256_HEX_RE } from '../../TOOLS/film-core/contracts/index.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');
const MIGRATIONS_DIR = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'migrations');
const DEFAULT_POLICY_PATH = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'quality', 'policies', 'pilot-1080p-v1.json');
const FILM_CORE_CLI = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'cli.mjs');

const { FilmCoreDb } = require(path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'runtime', 'db.cjs'));

const SAMPLE_STORY_TEXT = [
  '# Chapter 1: Lantern Pier',
  '',
  'Minh waited on the wooden pier before dawn while coastal fog hid the patrol boat.',
  'Linh arrived carrying the brass compass her grandfather concealed inside the harbor ledger.',
  '',
  '# Chapter 2: Noon Inspection',
  '',
  'At noon, Captain Tran inspected the docks, unaware that Minh and Linh had already hidden the brass compass.',
].join('\n');

let tmpRoot;

function makeSubDir(name) {
  const dir = path.join(tmpRoot, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function makeHmacProof(sessionId, hmacSecret) {
  const sig = crypto.createHmac('sha256', hmacSecret).update(`human_session:${sessionId}`, 'utf8').digest('hex');
  return `${sessionId}.${sig}`;
}

function insertApprovalRow(
  db,
  {
    approval_id = `apr_${crypto.randomUUID()}`,
    subject_type = 'screenplay',
    subject_id,
    subject_hash,
    episode_id,
    policy_version = 'pilot-1080p-v1',
    policy_hash,
    actor_type = 'human',
    actor_id = 'tony',
    auth_source = 'authenticated_human_session',
    session_id = null,
    hmac_proof = null,
    shot_id = null,
    scope = null,
    decision = 'APPROVED',
    reason = 'Signed via Human Pin',
    expires_at = null,
    created_at = new Date().toISOString(),
  }
) {
  const resolvedScope = scope || (subject_type === 'take' ? 'take' : subject_type === 'screenplay' ? 'screenplay' : 'master');
  const res = db.run(
    `INSERT INTO approvals (
       approval_id, subject_type, subject_id, subject_hash,
       policy_version, actor_type, actor_id, auth_source,
       decision, reason, expires_at, created_at,
       episode_id, policy_hash, session_id, hmac_proof, shot_id, scope
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      approval_id,
      subject_type,
      subject_id,
      subject_hash,
      policy_version,
      actor_type,
      actor_id,
      auth_source,
      decision,
      reason,
      expires_at,
      created_at,
      episode_id,
      policy_hash,
      session_id,
      hmac_proof,
      shot_id,
      resolvedScope,
    ]
  );
  assert.equal(res.changes, 1, `Failed inserting approval row: ${JSON.stringify(res)}`);
  return approval_id;
}

function generateRealPng(outPath, color = '#1E4D3A', size = '128x128') {
  execFileSync(
    'ffmpeg',
    ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=${size}:d=0.04`, '-frames:v', '1', outPath],
    { windowsHide: true }
  );
  return outPath;
}

function generateSyntheticBt709Clip(outPath, { color = '#224466', freq = 440, durationSec = 2, size = '320x180' } = {}) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      `color=c=${color}:s=${size}:r=24:d=${durationSec}`,
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freq}:sample_rate=48000:duration=${durationSec},aformat=channel_layouts=stereo,volume=0.2`,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-r',
      '24',
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-shortest',
      outPath,
    ],
    { windowsHide: true }
  );
  return outPath;
}

function generateSyntheticWav(outPath, { freq = 220, durationSec = 4, volume = 0.2 } = {}) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freq}:sample_rate=48000:duration=${durationSec},aformat=channel_layouts=stereo,volume=${volume}`,
      '-c:a',
      'pcm_s16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      outPath,
    ],
    { windowsHide: true }
  );
  return outPath;
}

function runFilmCoreCli(args, env = {}) {
  const res = spawnSync(process.execPath, [FILM_CORE_CLI, ...args], {
    cwd: STUDIO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, ...env },
    maxBuffer: 16 * 1024 * 1024,
  });
  let json = null;
  try {
    json = JSON.parse(String(res.stdout || '').trim());
  } catch {
    json = null;
  }
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '', json };
}

before(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), '1studio-orch-v34-'));
});

after(() => {
  if (tmpRoot && fs.existsSync(tmpRoot)) {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

describe('V3.4 Durable SQLite Pipeline Orchestrator (ORCH-01 .. ORCH-05)', () => {
  test('ORCH-01: Migration loads 001+002 (24 tables, WAL + synchronous=FULL); idempotency_key deduplicates identical inputs, returns 409 IDEMPOTENCY_CONFLICT on mismatch; UNKNOWN/REVOKED rights fail closed BLOCKED', async () => {
    const dir = makeSubDir('orch01');
    const dbPath = path.join(dir, 'runtime.sqlite');
    const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });

    // Verify 24 user tables, WAL journal mode, synchronous=FULL (2), and migrations 1 & 2
    const tables = db
      .queryAll("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name", [])
      .map((r) => r.name);
    assert.equal(tables.length, 24, `Expected exactly 24 tables after 001+002 migration, got ${tables.length}: ${tables.join(', ')}`);
    assert.ok(tables.includes('pipeline_runs'));
    assert.ok(tables.includes('pipeline_steps'));

    const jm = db.queryOne('PRAGMA journal_mode', []);
    assert.equal(String(Object.values(jm || {})[0] || '').toLowerCase(), 'wal');
    const syncRow = db.queryOne('PRAGMA synchronous', []);
    assert.equal(Number(Object.values(syncRow || {})[0]), 2, 'SQLite PRAGMA synchronous MUST be FULL (2)');

    const migrations = db.queryAll('SELECT version, name FROM schema_migrations ORDER BY version ASC', []);
    assert.deepEqual(
      migrations.map((m) => m.version),
      [1, 2]
    );

    assert.equal(PIPELINE_ORCHESTRATOR_VERSION, 'film-core-orchestrator/3.4.0');
    assert.deepEqual([...PIPELINE_TYPES], ['novel_to_film_offline', 'episode_postprod_qa', 'full_film_pipeline']);
    assert.equal(PIPELINE_STAGE_PRESETS.novel_to_film_offline.length, 6);

    const orch = new PipelineOrchestrator({
      db,
      hmacSecret: 'orch01-hmac-secret-1234567890',
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(dir, 'work'),
    });

    const baseInput = {
      title: 'Lantern Harbor',
      rights_status: 'APPROVED_ORIGINAL',
      fidelity_mode: 'BALANCED',
      text: SAMPLE_STORY_TEXT,
    };

    // Identical idempotency_key + input -> created: true then idempotent: true
    const c1 = orch.createPipelineRun({
      project_id: 'proj_orch01',
      episode_id: 'EP01',
      pipeline_type: 'novel_to_film_offline',
      idempotency_key: 'idem_orch01_key_a',
      input: baseInput,
    });
    assert.equal(c1.ok, true);
    assert.equal(c1.created, true);
    assert.equal(c1.idempotent, false);

    const c2 = orch.createPipelineRun({
      project_id: 'proj_orch01',
      episode_id: 'EP01',
      pipeline_type: 'novel_to_film_offline',
      idempotency_key: 'idem_orch01_key_a',
      input: { ...baseInput },
    });
    assert.equal(c2.ok, true);
    assert.equal(c2.idempotent, true);
    assert.equal(c2.created, false);
    assert.equal(c2.run.run_id, c1.run.run_id);

    // Same idempotency_key + different input -> 409 IDEMPOTENCY_CONFLICT
    const cConflict = orch.createPipelineRun({
      project_id: 'proj_orch01',
      episode_id: 'EP01',
      pipeline_type: 'novel_to_film_offline',
      idempotency_key: 'idem_orch01_key_a',
      input: { ...baseInput, title: 'Mutated Title' },
    });
    assert.equal(cConflict.ok, false);
    assert.equal(cConflict.status, 409);
    assert.equal(cConflict.code, 'IDEMPOTENCY_CONFLICT');
    assert.equal(cConflict.existing_run_id, c1.run.run_id);

    // Rights UNKNOWN and REVOKED MUST fail closed BLOCKED at SOURCE_IMPORT
    for (const badRights of ['UNKNOWN', 'REVOKED']) {
      const badRun = orch.createPipelineRun({
        project_id: 'proj_orch01',
        episode_id: `EP_${badRights}`,
        pipeline_type: 'novel_to_film_offline',
        input: { ...baseInput, rights_status: badRights },
      });
      assert.equal(badRun.ok, true);
      const ran = await orch.runUntilPause(badRun.run.run_id);
      assert.equal(ran.ok, false);
      assert.equal(ran.stopped_reason, 'BLOCKED');
      assert.equal(ran.run.status, 'BLOCKED');
      assert.equal(ran.steps[0].stage_name, 'SOURCE_IMPORT');
      assert.equal(ran.steps[0].status, 'BLOCKED');
      assert.match(String(ran.steps[0].error_code || ''), /RIGHTS|BLOCKED/i);
    }
  });

  test('ORCH-02: Crash recovery & exact checkpoint resume — stuck RUNNING stage 3 recovers via fresh DB/Orchestrator, logs PIPELINE_CRASH_RECOVERED, never re-runs stages 1-2 (attempt_count===1), pauses at AWAITING_HUMAN_PIN', async () => {
    const dir = makeSubDir('orch02');
    const dbPath = path.join(dir, 'crash_recovery.sqlite');
    const hmacSecret = 'orch02-crash-hmac-secret-123456';

    const db1 = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });
    const orch1 = new PipelineOrchestrator({
      db: db1,
      hmacSecret,
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(dir, 'work'),
    });

    const created = orch1.createPipelineRun({
      project_id: 'proj_orch02',
      episode_id: 'EP02',
      pipeline_type: 'novel_to_film_offline',
      input: {
        title: 'Crash Test Harbor',
        rights_status: 'APPROVED_ORIGINAL',
        fidelity_mode: 'BALANCED',
        text: SAMPLE_STORY_TEXT,
      },
    });
    assert.equal(created.ok, true);
    const runId = created.run.run_id;

    // Advance stages 1 & 2 cleanly
    const s1 = await orch1.stepPipeline(runId);
    assert.equal(s1.ok, true);
    assert.equal(s1.stage_name, 'SOURCE_IMPORT');
    assert.equal(s1.step_status, 'SUCCEEDED');

    const s2 = await orch1.stepPipeline(runId);
    assert.equal(s2.ok, true);
    assert.equal(s2.stage_name, 'STORY_ANALYZE');
    assert.equal(s2.step_status, 'SUCCEEDED');

    // Simulate hard worker crash right after claiming stage 3 (ADAPTATION_PLAN -> RUNNING)
    await assert.rejects(
      () => orch1.stepPipeline(runId, { simulateCrashAfterStart: 'ADAPTATION_PLAN' }),
      (err) => err && err.code === 'SIMULATED_STAGE_CRASH' && err.stage_name === 'ADAPTATION_PLAN'
    );

    // Open brand-new FilmCoreDb & PipelineOrchestrator instance simulating clean process restart
    const db2 = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });
    const orch2 = new PipelineOrchestrator({
      db: db2,
      hmacSecret,
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(dir, 'work'),
    });

    const beforeRecover = orch2.getPipelineRun(runId);
    assert.equal(beforeRecover.run.status, 'RUNNING');
    assert.equal(beforeRecover.steps[2].stage_name, 'ADAPTATION_PLAN');
    assert.equal(beforeRecover.steps[2].status, 'RUNNING');

    // Stepping before recovery MUST fail closed with 409 STEP_ALREADY_RUNNING
    const blockedStep = await orch2.stepPipeline(runId);
    assert.equal(blockedStep.ok, false);
    assert.equal(blockedStep.status, 409);
    assert.equal(blockedStep.code, 'STEP_ALREADY_RUNNING');

    // Run crash recovery sweep
    const rec = orch2.recoverInterruptedRuns({ actor: 'qa_recovery' });
    assert.equal(rec.ok, true);
    assert.equal(rec.recovered_count, 1);
    assert.equal(rec.recovered_runs[0].run_id, runId);
    assert.equal(rec.recovered_runs[0].recovered_status, 'PAUSED');

    const afterRecover = orch2.getPipelineRun(runId);
    assert.equal(afterRecover.run.status, 'PAUSED');
    assert.equal(afterRecover.steps[2].status, 'PENDING');
    assert.ok(
      afterRecover.events.some((ev) => ev.event_type === 'PIPELINE_CRASH_RECOVERED'),
      'Expected PIPELINE_CRASH_RECOVERED audit event in SQLite events table'
    );

    // Resume and run until pause -> ONLY stages 3..5 run; stages 1 & 2 MUST stay attempt_count === 1
    const resumed = orch2.resumePipeline(runId, { actor: 'qa_operator' });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.run.status, 'QUEUED');

    const ran = await orch2.runUntilPause(runId);
    assert.equal(ran.ok, true);
    assert.equal(ran.stopped_reason, 'AWAITING_HUMAN_PIN');
    assert.equal(ran.run.status, 'AWAITING_HUMAN_PIN');
    assert.deepEqual(ran.executed_stages, ['ADAPTATION_PLAN', 'SCREENPLAY_COMPILE', 'HUMAN_PIN_GATE']);

    const byName = Object.fromEntries(ran.steps.map((s) => [s.stage_name, s]));
    assert.equal(byName.SOURCE_IMPORT.status, 'SUCCEEDED');
    assert.equal(byName.SOURCE_IMPORT.attempt_count, 1, 'SOURCE_IMPORT MUST NOT re-execute after recovery');
    assert.equal(byName.STORY_ANALYZE.status, 'SUCCEEDED');
    assert.equal(byName.STORY_ANALYZE.attempt_count, 1, 'STORY_ANALYZE MUST NOT re-execute after recovery');
    assert.equal(byName.ADAPTATION_PLAN.status, 'SUCCEEDED');
    assert.equal(byName.ADAPTATION_PLAN.attempt_count, 2, 'ADAPTATION_PLAN had 1 crashed attempt + 1 recovered attempt');
    assert.equal(byName.SCREENPLAY_COMPILE.status, 'SUCCEEDED');
    assert.equal(byName.HUMAN_PIN_GATE.status, 'AWAITING_HUMAN_PIN');
    assert.match(String(ran.run.context?.screenplay_sha256 || ''), SHA256_HEX_RE);
  });

  test('ORCH-03: Anti-bypass & forgery locks — 403 on bypass/policy flags, constructor forbids HUMAN_PIN_GATE/RELEASE_GATE override, forged SQLite approvals rejected, genuine HMAC Human Pin completes with finalized_manifest_hash', async () => {
    const dir = makeSubDir('orch03');
    const dbPath = path.join(dir, 'anti_bypass.sqlite');
    const hmacSecret = 'orch03-antibypass-hmac-secret-987654';
    const polLoaded = loadPolicyWithHash(DEFAULT_POLICY_PATH);
    assert.equal(polLoaded.ok, true);

    const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });

    // Constructor MUST forbid overriding HUMAN_PIN_GATE or RELEASE_GATE
    assert.throws(
      () =>
        new PipelineOrchestrator({
          db,
          hmacSecret,
          executors: { HUMAN_PIN_GATE: async () => ({ status: 'SUCCEEDED' }) },
        }),
      /cannot be overridden/i
    );
    assert.throws(
      () =>
        new PipelineOrchestrator({
          db,
          hmacSecret,
          executors: { RELEASE_GATE: async () => ({ status: 'SUCCEEDED' }) },
        }),
      /cannot be overridden/i
    );

    const orch = new PipelineOrchestrator({
      db,
      hmacSecret,
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(dir, 'work'),
    });

    const validInput = {
      title: 'Bypass Proof Story',
      rights_status: 'APPROVED_ORIGINAL',
      fidelity_mode: 'BALANCED',
      text: SAMPLE_STORY_TEXT,
    };

    // 403 HUMAN_PIN_BYPASS_FORBIDDEN flags
    for (const bypassPatch of [
      { autoApprove: true },
      { skipHumanPin: true },
      { bypassHumanPin: true },
      { nested: { bypass_human_pin: true } },
    ]) {
      const res = orch.createPipelineRun({
        project_id: 'proj_orch03',
        episode_id: 'EP03',
        pipeline_type: 'novel_to_film_offline',
        input: { ...validInput, ...bypassPatch },
      });
      assert.equal(res.ok, false);
      assert.equal(res.status, 403);
      assert.equal(res.code, 'HUMAN_PIN_BYPASS_FORBIDDEN');
    }

    // 403 POLICY_OVERRIDE_FORBIDDEN flags
    for (const overridePatch of [
      { verifyArtifacts: false },
      { policy: { required_checks: [] } },
      { skipReleaseGate: true },
      { allowInlineHumanSession: true },
    ]) {
      const res = orch.createPipelineRun({
        project_id: 'proj_orch03',
        episode_id: 'EP03',
        pipeline_type: 'novel_to_film_offline',
        input: { ...validInput, ...overridePatch },
      });
      assert.equal(res.ok, false);
      assert.equal(res.status, 403);
      assert.equal(res.code, 'POLICY_OVERRIDE_FORBIDDEN');
    }

    // Create legitimate run and advance to AWAITING_HUMAN_PIN
    const created = orch.createPipelineRun({
      project_id: 'proj_orch03',
      episode_id: 'EP03',
      pipeline_type: 'novel_to_film_offline',
      input: validInput,
    });
    assert.equal(created.ok, true);
    const runId = created.run.run_id;

    // Also reject bypass flags in stepPipeline / runUntilPause / resumePipeline opts
    const optBypass1 = await orch.runUntilPause(runId, { autoApprove: true });
    assert.equal(optBypass1.status, 403);
    assert.equal(optBypass1.code, 'HUMAN_PIN_BYPASS_FORBIDDEN');

    const optBypass2 = orch.resumePipeline(runId, { skipReleaseGate: true });
    assert.equal(optBypass2.status, 403);
    assert.equal(optBypass2.code, 'POLICY_OVERRIDE_FORBIDDEN');

    const atPin = await orch.runUntilPause(runId);
    assert.equal(atPin.ok, true);
    assert.equal(atPin.run.status, 'AWAITING_HUMAN_PIN');
    const screenplaySha = atPin.run.context.screenplay_sha256;
    assert.match(screenplaySha, SHA256_HEX_RE);

    // Inject forged approvals: (1) actor_type='agent', (2) bad hmac_proof, (3) NULL policy_hash
    const validSess = 'sess_orch03_forged_test';
    const validProofForAgent = makeHmacProof(validSess, hmacSecret);
    insertApprovalRow(db, {
      subject_type: 'screenplay',
      subject_id: 'EP03',
      subject_hash: screenplaySha,
      episode_id: 'EP03',
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      actor_type: 'agent',
      actor_id: 'auto-agent-01',
      session_id: validSess,
      hmac_proof: validProofForAgent,
    });
    insertApprovalRow(db, {
      subject_type: 'screenplay',
      subject_id: 'EP03',
      subject_hash: screenplaySha,
      episode_id: 'EP03',
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      actor_type: 'human',
      actor_id: 'tony',
      session_id: 'sess_orch03_bad_hmac',
      hmac_proof: 'sess_orch03_bad_hmac.' + '0'.repeat(64),
    });
    insertApprovalRow(db, {
      subject_type: 'screenplay',
      subject_id: 'EP03',
      subject_hash: screenplaySha,
      episode_id: 'EP03',
      policy_version: polLoaded.policy_version,
      policy_hash: null,
      actor_type: 'human',
      actor_id: 'tony',
      session_id: validSess,
      hmac_proof: validProofForAgent,
    });

    // Resume & run MUST still stay AWAITING_HUMAN_PIN (all 3 forged rows rejected!)
    assert.equal(orch.resumePipeline(runId).ok, true);
    const stillBlocked = await orch.runUntilPause(runId);
    assert.equal(stillBlocked.ok, true);
    assert.equal(stillBlocked.run.status, 'AWAITING_HUMAN_PIN');
    const pinStepBlocked = stillBlocked.steps.find((s) => s.stage_name === 'HUMAN_PIN_GATE');
    assert.equal(pinStepBlocked.status, 'AWAITING_HUMAN_PIN');
    const rejReasons = (pinStepBlocked.output?.rejected_approvals || []).map((r) => r.reason);
    assert.ok(rejReasons.includes('NON_HUMAN_ACTOR_TYPE'));
    assert.ok(rejReasons.includes('INVALID_HMAC_SESSION_PROOF'));
    assert.ok(rejReasons.includes('APPROVAL_POLICY_HASH_MISMATCH_OR_NULL'));

    // Now insert genuine out-of-band HMAC Human Pin approval -> MUST unlock HUMAN_PIN_GATE -> RELEASE_FINALIZE -> COMPLETED
    const realSessionId = 'sess_orch03_real_human';
    const realProof = makeHmacProof(realSessionId, hmacSecret);
    insertApprovalRow(db, {
      subject_type: 'screenplay',
      subject_id: 'EP03',
      subject_hash: screenplaySha,
      episode_id: 'EP03',
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      actor_type: 'human',
      actor_id: 'tony',
      session_id: realSessionId,
      hmac_proof: realProof,
    });

    assert.equal(orch.resumePipeline(runId).ok, true);
    const completed = await orch.runUntilPause(runId);
    assert.equal(completed.ok, true);
    assert.equal(completed.stopped_reason, 'COMPLETED');
    assert.equal(completed.run.status, 'COMPLETED');
    assert.deepEqual(completed.executed_stages, ['HUMAN_PIN_GATE', 'RELEASE_FINALIZE']);
    assert.match(String(completed.run.context?.finalized_manifest_hash || ''), SHA256_HEX_RE);
    assert.equal(completed.steps.every((s) => s.status === 'SUCCEEDED'), true);
    // Verify stages 1-4 were never re-executed
    for (const stName of ['SOURCE_IMPORT', 'STORY_ANALYZE', 'ADAPTATION_PLAN', 'SCREENPLAY_COMPILE']) {
      const st = completed.steps.find((s) => s.stage_name === stName);
      assert.equal(st.attempt_count, 1, `${stName} should have attempt_count === 1`);
    }
  });

  test('ORCH-04: episode_postprod_qa real E2E — FFmpeg clips + 3-bus audio stems + EDL + RENDER_AND_NLE + real QA (technical.py, local_deterministic vision, audio-analyzer.py, contact-sheet.py empty_cells===0) -> Human Pin -> RELEASE_GATE PASS + COMPLETED', async () => {
    const dir = makeSubDir('orch04');
    const dbPath = path.join(dir, 'postprod_e2e.sqlite');
    const hmacSecret = 'orch04-postprod-hmac-secret-555555';

    // Build custom short 4-second 320x180 policy JSON (exact same required checks & strict rules as pilot-1080p-v1)
    const basePolicy = JSON.parse(fs.readFileSync(DEFAULT_POLICY_PATH, 'utf8'));
    const shortPolicy = {
      ...basePolicy,
      policy_id: 'pilot-short-e2e-v1',
      policy_version: 'pilot-short-e2e-v1',
      video: {
        ...basePolicy.video,
        width: 320,
        height: 180,
      },
      audio: {
        ...basePolicy.audio,
        loudness_min_lufs: -16.5,
        loudness_max_lufs: -11.5,
      },
      runtime: {
        target_duration_sec: 4.0,
        tolerance_pct: 0.1,
        min_duration_sec: 3.5,
        max_duration_sec: 4.5,
        rounding_rule: 'nearest_integer_frame',
      },
    };
    const shortPolicyPath = path.join(dir, 'short_policy.json');
    fs.writeFileSync(shortPolicyPath, JSON.stringify(shortPolicy, null, 2), 'utf8');
    const polLoaded = loadPolicyWithHash(shortPolicyPath);
    assert.equal(polLoaded.ok, true);

    // Generate real FFmpeg clips, reference image, and 3-bus audio stems
    const refPng = generateRealPng(path.join(dir, 'ref_hero.png'));
    const clip1 = generateSyntheticBt709Clip(path.join(dir, 'clip_shot1.mp4'), { color: '#1E4D3A', freq: 440, durationSec: 2 });
    const clip2 = generateSyntheticBt709Clip(path.join(dir, 'clip_shot2.mp4'), { color: '#4A3B2C', freq: 440, durationSec: 2 });
    const dlgWav = generateSyntheticWav(path.join(dir, 'bus1_dialogue.wav'), { freq: 220, durationSec: 4, volume: 0.25 });
    const ambWav = generateSyntheticWav(path.join(dir, 'bus2_ambience.wav'), { freq: 880, durationSec: 4, volume: 0.12 });
    const musWav = generateSyntheticWav(path.join(dir, 'bus3_music.wav'), { freq: 1320, durationSec: 4, volume: 0.15 });

    const sha1 = sha256File(clip1);
    const sha2 = sha256File(clip2);

    const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });
    const orch = new PipelineOrchestrator({
      db,
      hmacSecret,
      policyPath: shortPolicyPath,
      workRoot: path.join(dir, 'work'),
    });

    const episodeManifest = {
      series_id: 'SER_ORCH04',
      episode_id: 'EP04',
      manifest_revision: 1,
      fps_num: 24,
      fps_den: 1,
      resolution: { width: 320, height: 180 },
      audio_policy: 'silent_intentional',
      shots: [
        {
          shot_id: 'SHOT_001',
          selected_take_id: 'TK_ORCH04_1',
          source_in_frame: 0,
          source_out_frame: 48,
          audio_policy: 'silent_intentional',
          expected_total: 1,
          max_simultaneous_visible: 1,
          expected_props: [{ prop_id: 'compass', max_count: 1, holder: 'minh' }],
        },
        {
          shot_id: 'SHOT_002',
          selected_take_id: 'TK_ORCH04_2',
          source_in_frame: 0,
          source_out_frame: 48,
          audio_policy: 'silent_intentional',
          expected_total: 1,
          max_simultaneous_visible: 1,
          expected_props: [{ prop_id: 'compass', max_count: 1, holder: 'minh' }],
        },
      ],
    };

    const selectedTakesMap = {
      SHOT_001: { take_id: 'TK_ORCH04_1', shot_id: 'SHOT_001', artifact_path: clip1, sha256: sha1, source_total_frames: 48, approval_status: 'APPROVED' },
      SHOT_002: { take_id: 'TK_ORCH04_2', shot_id: 'SHOT_002', artifact_path: clip2, sha256: sha2, source_total_frames: 48, approval_status: 'APPROVED' },
    };

    const semanticObservations = {
      SHOT_001: {
        character: { observations: [{ frame_index: 0, observed_visible: 1, confidence: 0.98 }] },
        props: { observedProps: [{ prop_id: 'compass', observed_count: 1, holder: 'minh', frame_index: 0 }] },
        dialogue: {},
      },
      SHOT_002: {
        character: { observations: [{ frame_index: 0, observed_visible: 1, confidence: 0.97 }] },
        props: { observedProps: [{ prop_id: 'compass', observed_count: 1, holder: 'minh', frame_index: 0 }] },
        dialogue: {},
      },
    };

    const created = orch.createPipelineRun({
      project_id: 'proj_orch04',
      episode_id: 'EP04',
      pipeline_type: 'episode_postprod_qa',
      input: {
        referenceImages: [refPng],
        episodeManifest,
        selectedTakesMap,
        audioStems: {
          Bus1_Dialogue: dlgWav,
          Bus2_Ambience: ambWav,
          Bus3_Music: musWav,
        },
        bgmExpected: true,
        semanticObservations,
        outputDir: path.join(dir, 'postprod_out'),
      },
    });
    assert.equal(created.ok, true);
    const runId = created.run.run_id;

    // Run stages 1..5 -> MUST stop at HUMAN_PIN_GATE (AWAITING_HUMAN_PIN)
    const atPin = await orch.runUntilPause(runId);
    assert.equal(atPin.ok, true, `episode_postprod_qa stopped unexpectedly: ${JSON.stringify(atPin.last_step || atPin)}`);
    assert.equal(atPin.stopped_reason, 'AWAITING_HUMAN_PIN');
    assert.equal(atPin.run.status, 'AWAITING_HUMAN_PIN');
    assert.deepEqual(atPin.executed_stages, [
      'PREPROD_GATE',
      'EDL_COMPILE',
      'RENDER_AND_NLE',
      'TECHNICAL_AND_MEDIA_QA',
      'HUMAN_PIN_GATE',
    ]);

    // Verify real QA stage outputs (local_deterministic vision, contact sheet empty_cells===0, real files on disk)
    const qaSummary = atPin.run.context.qa_summary;
    assert.equal(qaSummary.technical_verdict, 'PASS');
    assert.equal(qaSummary.vlm_semantic_verified, false);
    assert.equal(qaSummary.audio_verdict, 'PASS');
    assert.equal(qaSummary.contact_sheet_empty_cells, 0);
    assert.ok(fs.existsSync(qaSummary.contact_sheet_path));
    assert.match(qaSummary.contact_sheet_sha256, SHA256_HEX_RE);
    assert.ok(fs.existsSync(atPin.run.context.master_artifact.path));
    const xmlAbsPath = atPin.run.context.nle_package.xml_path
      || path.join(atPin.run.context.output_dir, atPin.run.context.nle_package.xml_relative_path);
    assert.ok(fs.existsSync(xmlAbsPath), `Expected NLE XML on disk at ${xmlAbsPath}`);

    // Verify HUMAN_PIN_GATE awaits master + both takes
    const pinStep = atPin.steps.find((s) => s.stage_name === 'HUMAN_PIN_GATE');
    const awaiting = pinStep.output.awaiting_subjects;
    assert.equal(awaiting.length, 3, `Expected 3 awaiting subjects (1 master + 2 takes), got ${awaiting.length}`);

    // Sign genuine out-of-band HMAC approvals for takes & master
    const sessId = 'sess_orch04_director';
    const proof = makeHmacProof(sessId, hmacSecret);
    for (const subj of awaiting) {
      insertApprovalRow(db, {
        subject_type: subj.subject_type,
        subject_id: subj.subject_id,
        subject_hash: subj.subject_hash,
        shot_id: subj.shot_id || null,
        episode_id: 'EP04',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: sessId,
        hmac_proof: proof,
      });
    }

    // Resume & finish -> ONLY HUMAN_PIN_GATE & RELEASE_GATE execute -> RELEASE_GATE PASS + COMPLETED!
    assert.equal(orch.resumePipeline(runId).ok, true);
    const done = await orch.runUntilPause(runId);
    assert.equal(done.ok, true, `RELEASE_GATE failed: ${JSON.stringify(done.last_step || done)}`);
    assert.equal(done.stopped_reason, 'COMPLETED');
    assert.equal(done.run.status, 'COMPLETED');
    assert.deepEqual(done.executed_stages, ['HUMAN_PIN_GATE', 'RELEASE_GATE']);

    const relStep = done.steps.find((s) => s.stage_name === 'RELEASE_GATE');
    assert.equal(relStep.status, 'SUCCEEDED');
    assert.equal(relStep.verdict, 'PASS');
    assert.ok(done.run.context.release_manifest, 'Expected valid release_manifest in context');
    assert.equal(done.run.context.release_manifest.episode_id, 'EP04');
    assert.match(String(done.run.context.release_manifest.manifest_hash || ''), SHA256_HEX_RE);
  });

  test('ORCH-05: full_film_pipeline stops $0 offline-safe at GENERATION_DISPATCH_CHECK (AWAITING_VERIFIED_TAKES); pause/retry/cancel & unified CLI pipeline-* lifecycle all pass', async () => {
    const dir = makeSubDir('orch05');
    const dbPath = path.join(dir, 'full_and_cli.sqlite');
    const hmacSecret = 'orch05-cli-hmac-secret-7777777';
    const refPng = generateRealPng(path.join(dir, 'ref_char.png'));

    const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });

    // 1. full_film_pipeline -> stops $0 offline-safe at GENERATION_DISPATCH_CHECK (BLOCKED / AWAITING_VERIFIED_TAKES)
    const orch = new PipelineOrchestrator({
      db,
      hmacSecret,
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(dir, 'work'),
    });
    const fullCreated = orch.createPipelineRun({
      project_id: 'proj_orch05',
      episode_id: 'EP05_FULL',
      pipeline_type: 'full_film_pipeline',
      input: {
        title: 'Full Pipeline Offline Test',
        rights_status: 'APPROVED_ORIGINAL',
        fidelity_mode: 'BALANCED',
        text: SAMPLE_STORY_TEXT,
        referenceImages: [refPng],
      },
    });
    assert.equal(fullCreated.ok, true);
    const fullRan = await orch.runUntilPause(fullCreated.run.run_id);
    assert.equal(fullRan.ok, false);
    assert.equal(fullRan.stopped_reason, 'BLOCKED');
    assert.equal(fullRan.run.status, 'BLOCKED');
    assert.deepEqual(fullRan.executed_stages, [
      'SOURCE_IMPORT',
      'STORY_ANALYZE',
      'ADAPTATION_PLAN',
      'SCREENPLAY_COMPILE',
      'PREPROD_GATE',
      'GENERATION_DISPATCH_CHECK',
    ]);
    const dispatchStep = fullRan.steps.find((s) => s.stage_name === 'GENERATION_DISPATCH_CHECK');
    assert.equal(dispatchStep.status, 'BLOCKED');
    assert.equal(dispatchStep.error_code, 'AWAITING_VERIFIED_TAKES');
    assert.equal(dispatchStep.output?.paid_generation_dispatched, false);

    // 2. pausePipeline + retryFailedStep (injected transient failure on non-security STORY_ANALYZE) + cancelPipeline
    let storyFailsOnce = true;
    const retryOrch = new PipelineOrchestrator({
      db,
      hmacSecret,
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(dir, 'work'),
      executors: {
        STORY_ANALYZE: async () => {
          if (storyFailsOnce) {
            storyFailsOnce = false;
            return { status: 'FAILED', verdict: 'FAIL', code: 'TRANSIENT_ANALYZE_ERR', message: 'fail once' };
          }
          return {
            status: 'SUCCEEDED',
            verdict: 'PASS',
            output: { retried_ok: true },
          };
        },
      },
    });
    const rCreated = retryOrch.createPipelineRun({
      project_id: 'proj_orch05',
      episode_id: 'EP05_RETRY',
      pipeline_type: 'novel_to_film_offline',
      input: {
        title: 'Retry Story',
        rights_status: 'APPROVED_ORIGINAL',
        text: SAMPLE_STORY_TEXT,
      },
    });
    const rRunId = rCreated.run.run_id;

    // Pause before stepping -> step rejected 409 -> resume -> run hits transient failure on STORY_ANALYZE
    assert.equal(retryOrch.pausePipeline(rRunId, { reason: 'operator_check' }).run.status, 'PAUSED');
    const pausedStepRes = await retryOrch.stepPipeline(rRunId);
    assert.equal(pausedStepRes.status, 409);
    assert.equal(pausedStepRes.code, 'PIPELINE_NOT_RUNNABLE');

    assert.equal(retryOrch.resumePipeline(rRunId).run.status, 'QUEUED');
    const failRes = await retryOrch.runUntilPause(rRunId);
    assert.equal(failRes.run.status, 'FAILED');
    assert.equal(failRes.steps[0].status, 'SUCCEEDED');
    assert.equal(failRes.steps[1].status, 'FAILED');

    // Retry ONLY STORY_ANALYZE without re-running SOURCE_IMPORT
    const retried = retryOrch.retryFailedStep(rRunId, { stage_name: 'STORY_ANALYZE', reason: 'transient_resolved' });
    assert.equal(retried.ok, true);
    assert.equal(retried.retried_stage, 'STORY_ANALYZE');
    const afterRetryStep = await retryOrch.stepPipeline(rRunId);
    assert.equal(afterRetryStep.ok, true);
    assert.equal(afterRetryStep.stage_name, 'STORY_ANALYZE');
    assert.equal(afterRetryStep.step_status, 'SUCCEEDED');
    assert.equal(afterRetryStep.steps[0].attempt_count, 1, 'SOURCE_IMPORT MUST NOT re-run during retry');

    // Cancel remaining pipeline stages while preserving SUCCEEDED history
    const cancelled = retryOrch.cancelPipeline(rRunId, { reason: 'qa_cancel_test' });
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.run.status, 'CANCELLED');
    assert.equal(cancelled.steps[0].status, 'SUCCEEDED');
    assert.equal(cancelled.steps[1].status, 'SUCCEEDED');
    assert.equal(cancelled.steps[2].status, 'CANCELLED');
    const resumeCancelled = retryOrch.resumePipeline(rRunId);
    assert.equal(resumeCancelled.ok, false);
    assert.equal(resumeCancelled.status, 409);
    assert.equal(resumeCancelled.code, 'PIPELINE_ALREADY_TERMINAL');

    // 3. Unified CLI lifecycle: pipeline-start --auto-run, pipeline-status, pipeline-list, pipeline-pause, pipeline-resume, pipeline-cancel, pipeline-recover
    const cliInputPath = path.join(dir, 'cli_input.json');
    fs.writeFileSync(
      cliInputPath,
      JSON.stringify({
        title: 'CLI Lifecycle Story',
        rights_status: 'APPROVED_ORIGINAL',
        fidelity_mode: 'BALANCED',
        text: SAMPLE_STORY_TEXT,
      }),
      'utf8'
    );
    const cliEnv = { FILM_HUMAN_AUTH_HMAC_SECRET: hmacSecret };

    const cliStart = runFilmCoreCli(
      [
        'pipeline-start',
        '--db',
        dbPath,
        '--project',
        'proj_cli',
        '--episode',
        'EP_CLI_01',
        '--type',
        'novel_to_film_offline',
        '--input',
        cliInputPath,
        '--idempotency-key',
        'cli_idem_001',
        '--auto-run',
      ],
      cliEnv
    );
    assert.equal(cliStart.status, 3, `pipeline-start --auto-run should exit 3 (REVIEW / AWAITING_HUMAN_PIN), got ${cliStart.status}: ${cliStart.stdout} ${cliStart.stderr}`);
    assert.equal(cliStart.json?.run?.status, 'AWAITING_HUMAN_PIN');
    const cliRunId = cliStart.json.run.run_id;

    const cliStatus = runFilmCoreCli(['pipeline-status', '--db', dbPath, '--run', cliRunId], cliEnv);
    assert.equal(cliStatus.status, 3);
    assert.equal(cliStatus.json?.run?.run_id, cliRunId);
    assert.equal(cliStatus.json?.steps?.length, 6);

    const cliList = runFilmCoreCli(['pipeline-list', '--db', dbPath, '--project', 'proj_cli'], cliEnv);
    assert.equal(cliList.status, 0);
    assert.ok(cliList.json?.count >= 1);
    assert.ok(cliList.json.runs.some((r) => r.run_id === cliRunId));

    const cliPause = runFilmCoreCli(['pipeline-pause', '--db', dbPath, '--run', cliRunId, '--reason', 'cli_pause_check'], cliEnv);
    assert.equal(cliPause.status, 0);
    assert.equal(cliPause.json?.run?.status, 'PAUSED');

    const cliResume = runFilmCoreCli(['pipeline-resume', '--db', dbPath, '--run', cliRunId], cliEnv);
    assert.equal(cliResume.status, 0);
    assert.equal(cliResume.json?.run?.status, 'QUEUED');

    const cliCancel = runFilmCoreCli(['pipeline-cancel', '--db', dbPath, '--run', cliRunId, '--reason', 'cli_cancel_check'], cliEnv);
    assert.equal(cliCancel.status, 0);
    assert.equal(cliCancel.json?.run?.status, 'CANCELLED');

    // Simulate a crashed RUNNING step in SQLite and recover via `pipeline-recover` CLI
    const cliCrashRun = orch.createPipelineRun({
      project_id: 'proj_cli',
      episode_id: 'EP_CLI_CRASH',
      pipeline_type: 'novel_to_film_offline',
      input: { title: 'CLI Crash', rights_status: 'APPROVED_ORIGINAL', text: SAMPLE_STORY_TEXT },
    });
    await assert.rejects(
      () => orch.stepPipeline(cliCrashRun.run.run_id, { simulateCrashAfterStart: 'SOURCE_IMPORT' }),
      (e) => e && e.code === 'SIMULATED_STAGE_CRASH'
    );

    const cliRecover = runFilmCoreCli(['pipeline-recover', '--db', dbPath], cliEnv);
    assert.equal(cliRecover.status, 0);
    assert.equal(cliRecover.json?.ok, true);
    assert.equal(cliRecover.json?.recovered_count, 1);
    assert.equal(cliRecover.json?.recovered_runs?.[0]?.run_id, cliCrashRun.run.run_id);
  });

  test('V34-REDTEAM-ORCH: Locks V34-CRIT-01 (ID traversal & sandboxPaths), V34-CRIT-02 (all 3 revocation bypass vectors + post-revocation re-approval), V34-MAJ-01 (RELEASE_FINALIZE override), and V34-MIN-01 (string bypass flags)', async () => {
    const dir = makeSubDir('v34_redteam_orch');
    const sandboxDir = path.join(dir, 'sandbox');
    const outsideDir = path.join(dir, 'outside');
    fs.mkdirSync(sandboxDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    const outsideSecretTxt = path.join(outsideDir, 'secret_novel.txt');
    fs.writeFileSync(outsideSecretTxt, '# Secret outside sandbox\nTop secret text.\n', 'utf8');
    const outsideImg = generateRealPng(path.join(outsideDir, 'outside_ref.png'));
    const escapedOutputDir = path.join(outsideDir, 'escaped_output_dir');

    const dbPath = path.join(dir, 'v34_redteam.sqlite');
    const hmacSecret = 'v34-redteam-orch-hmac-secret-999999';
    const polLoaded = loadPolicyWithHash(DEFAULT_POLICY_PATH);
    assert.equal(polLoaded.ok, true);

    const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });

    // V34-MAJ-01: Constructor MUST forbid overriding RELEASE_FINALIZE
    assert.throws(
      () =>
        new PipelineOrchestrator({
          db,
          hmacSecret,
          executors: { RELEASE_FINALIZE: () => ({ status: 'SUCCEEDED' }) },
        }),
      /cannot be overridden/i
    );

    const sandboxedOrch = new PipelineOrchestrator({
      db,
      hmacSecret,
      policyPath: DEFAULT_POLICY_PATH,
      workRoot: path.join(sandboxDir, 'work'),
      allowedRoots: [sandboxDir],
      sandboxPaths: true,
    });

    const validNovelInput = {
      title: 'Red Team Novel',
      rights_status: 'APPROVED_ORIGINAL',
      fidelity_mode: 'BALANCED',
      text: SAMPLE_STORY_TEXT,
    };

    // V34-CRIT-01a: Identifier traversal rejection
    const badIdCases = [
      { run_id: '..\\escape', project_id: 'proj_rt', episode_id: 'EP_RT' },
      { project_id: '../evil', episode_id: 'EP_RT' },
      { project_id: 'proj_rt', episode_id: 'EP01/../../etc' },
    ];
    for (const ids of badIdCases) {
      const r = sandboxedOrch.createPipelineRun({
        ...ids,
        pipeline_type: 'novel_to_film_offline',
        input: validNovelInput,
      });
      assert.equal(r.ok, false, `Expected rejection for bad IDs ${JSON.stringify(ids)}`);
      assert.ok(
        (r.status === 400 && r.code === 'INVALID_PIPELINE_IDENTIFIER') ||
          (r.status === 403 && r.code === 'PIPELINE_PATH_FORBIDDEN'),
        `Unexpected response for bad IDs ${JSON.stringify(ids)}: ${JSON.stringify(r)}`
      );
    }

    // V34-CRIT-01b: Sandbox blocks reading/writing outside allowedRoots (403 PIPELINE_PATH_FORBIDDEN)
    const outsidePathInputs = [
      { type: 'novel_to_film_offline', input: { title: 'Escape', rights_status: 'APPROVED_ORIGINAL', sourceFilePath: outsideSecretTxt } },
      { type: 'novel_to_film_offline', input: { ...validNovelInput, outputDir: escapedOutputDir } },
      { type: 'episode_postprod_qa', input: { projectDir: outsideDir } },
      { type: 'episode_postprod_qa', input: { referenceImages: [outsideImg] } },
    ];
    for (const c of outsidePathInputs) {
      const r = sandboxedOrch.createPipelineRun({
        project_id: 'proj_rt_sb',
        episode_id: 'EP_RT_SB',
        pipeline_type: c.type,
        input: c.input,
      });
      assert.equal(r.ok, false, `Expected sandbox rejection for ${JSON.stringify(c.input)}`);
      assert.equal(r.status, 403, `Expected 403 for ${JSON.stringify(c.input)}, got ${r.status}`);
      assert.equal(r.code, 'PIPELINE_PATH_FORBIDDEN', `Expected PIPELINE_PATH_FORBIDDEN, got ${r.code}`);
    }
    assert.equal(fs.existsSync(escapedOutputDir), false, 'Escaped outputDir MUST NOT be created on disk');

    // V34-MIN-01: String-encoded bypass flags MUST be rejected with 403
    for (const strFlag of [
      { autoApprove: 'true' },
      { verifyArtifacts: 'false' },
      { skipHumanPin: '1' },
    ]) {
      const r = sandboxedOrch.createPipelineRun({
        project_id: 'proj_rt_min01',
        episode_id: 'EP_RT_MIN01',
        pipeline_type: 'novel_to_film_offline',
        input: { ...validNovelInput, ...strFlag },
      });
      assert.equal(r.ok, false, `Expected 403 for string flag ${JSON.stringify(strFlag)}`);
      assert.equal(r.status, 403, `Expected 403 for ${JSON.stringify(strFlag)}, got ${r.status}`);
    }

    // Helper to create & run novel_to_film_offline to AWAITING_HUMAN_PIN
    async function runToPin(epId) {
      const created = sandboxedOrch.createPipelineRun({
        project_id: 'proj_rt_crit02',
        episode_id: epId,
        pipeline_type: 'novel_to_film_offline',
        input: validNovelInput,
      });
      assert.equal(created.ok, true);
      const atPin = await sandboxedOrch.runUntilPause(created.run.run_id);
      assert.equal(atPin.run.status, 'AWAITING_HUMAN_PIN');
      const screenplaySha = atPin.run.context.screenplay_sha256;
      assert.match(screenplaySha, SHA256_HEX_RE);
      return { runId: created.run.run_id, screenplaySha };
    }

    const humanSess = 'sess_v34_crit02_human';
    const humanProof = makeHmacProof(humanSess, hmacSecret);

    // V34-CRIT-02 Vector A: Valid APPROVED (t1) -> REVOKED (t2) -> Forged APPROVED (agent, hmac_proof=null, t3) -> MUST stay AWAITING_HUMAN_PIN
    {
      const { runId, screenplaySha } = await runToPin('EP_CRIT02_A');
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_A',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_A',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'APPROVED',
        created_at: '2026-12-06T10:00:00.000Z',
      });
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_A',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_A',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'REVOKED',
        created_at: '2026-12-06T10:01:00.000Z',
      });
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_A',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_A',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'agent',
        actor_id: 'rogue-bot',
        auth_source: 'agent_auto',
        session_id: null,
        hmac_proof: null,
        decision: 'APPROVED',
        created_at: '2026-12-06T10:02:00.000Z',
      });

      assert.equal(sandboxedOrch.resumePipeline(runId).ok, true);
      const afterA = await sandboxedOrch.runUntilPause(runId);
      assert.equal(afterA.run.status, 'AWAITING_HUMAN_PIN', 'Vector A: forged approval after revocation MUST NOT unlock HUMAN_PIN_GATE');
    }

    // V34-CRIT-02 Vector B: APPROVED as 'screenplay' -> REVOKED as 'master' (same episode_id & subject_hash) -> MUST stay AWAITING_HUMAN_PIN
    {
      const { runId, screenplaySha } = await runToPin('EP_CRIT02_B');
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_B',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_B',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'APPROVED',
        created_at: '2026-12-06T10:00:00.000Z',
      });
      insertApprovalRow(db, {
        subject_type: 'master',
        subject_id: 'EP_CRIT02_B',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_B',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'REVOKED',
        created_at: '2026-12-06T10:02:00.000Z',
      });

      assert.equal(sandboxedOrch.resumePipeline(runId).ok, true);
      const afterB = await sandboxedOrch.runUntilPause(runId);
      assert.equal(afterB.run.status, 'AWAITING_HUMAN_PIN', 'Vector B: cross-subject_type revocation on same hash MUST veto screenplay approval');
    }

    // V34-CRIT-02 Vector C: APPROVED (ISO 'T') -> REVOKED (SQLite space format '2026-12-06 10:05:00') -> MUST stay AWAITING_HUMAN_PIN;
    // then legitimate re-approval at '2026-12-06T10:10:00.000Z' -> COMPLETED
    {
      const { runId, screenplaySha } = await runToPin('EP_CRIT02_C');
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_C',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_C',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'APPROVED',
        created_at: '2026-12-06T10:00:00.000Z',
      });
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_C',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_C',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'REVOKED',
        created_at: '2026-12-06 10:05:00',
      });

      assert.equal(sandboxedOrch.resumePipeline(runId).ok, true);
      const afterCRevoked = await sandboxedOrch.runUntilPause(runId);
      assert.equal(
        afterCRevoked.run.status,
        'AWAITING_HUMAN_PIN',
        'Vector C: space-separated REVOKED timestamp MUST still chronologically supersede earlier ISO-T APPROVED'
      );

      // Legitimate re-approval strictly AFTER revocation -> COMPLETED
      insertApprovalRow(db, {
        subject_type: 'screenplay',
        subject_id: 'EP_CRIT02_C',
        subject_hash: screenplaySha,
        episode_id: 'EP_CRIT02_C',
        policy_version: polLoaded.policy_version,
        policy_hash: polLoaded.policy_hash,
        actor_type: 'human',
        actor_id: 'tony',
        session_id: humanSess,
        hmac_proof: humanProof,
        decision: 'APPROVED',
        created_at: '2026-12-06T10:10:00.000Z',
      });
      assert.equal(sandboxedOrch.resumePipeline(runId).ok, true);
      const afterCReapproved = await sandboxedOrch.runUntilPause(runId);
      assert.equal(afterCReapproved.ok, true);
      assert.equal(afterCReapproved.run.status, 'COMPLETED');
      assert.match(String(afterCReapproved.run.context?.finalized_manifest_hash || ''), SHA256_HEX_RE);
    }
  });
});
