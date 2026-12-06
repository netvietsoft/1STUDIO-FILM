/**
 * 1STUDIO-FILM V3.1 Independent QA & Regression Suite — Quality, Provenance, Semantic & Release Gate
 * Coverage: QA-01 .. QA-16 (16 explicit acceptance cases)
 *
 * Pure Node.js v20 built-ins + local FFmpeg/Python ONLY — ZERO external npm dependencies,
 * ZERO paid generation. All temp files live in os.tmpdir() and are removed in after().
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

import {
  VERDICTS,
  EXIT_CODES as CONTRACT_EXIT_CODES,
  exitCodeForVerdict,
  aggregateVerdicts as aggregateContractVerdicts,
  validateV31Contract,
  computeCanonicalSha256,
} from '../../TOOLS/film-core/contracts/index.mjs';
import {
  EXIT_CODES,
  aggregateVerdicts as aggregateGateVerdicts,
  validateApprovalRecord,
  computeTruthfulShotCounters,
  evaluateReleaseGate,
} from '../../TOOLS/film-core/quality/release-gate.mjs';
import {
  ArtifactResolver,
  loadPolicyWithHash,
  checkEvidenceFreshness,
  sha256File,
  sha256Hex,
} from '../../TOOLS/film-core/quality/evidence/provenance.mjs';
import {
  evaluateCharacterCount,
  evaluatePropsAndTransform,
  evaluateDialogueAndVoice,
} from '../../TOOLS/film-core/quality/checks/semantic.mjs';
import { evaluateCrossShotContinuity } from '../../TOOLS/film-core/quality/checks/continuity.mjs';
import { runTechnicalQa } from '../../TOOLS/film-core/quality/cli.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');

const POLICY_PATH = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'quality', 'policies', 'pilot-1080p-v1.json');
const TECHNICAL_PY = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'quality', 'checks', 'technical.py');
const QUALITY_CLI = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'quality', 'cli.mjs');
const FILM_CORE_CLI = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'cli.mjs');
const COMPARE_PY = path.join(STUDIO_ROOT, 'PROJECTS', 'bruno-ep01-full-3min', 'v2_master', 'forensic_24fps', 'compare_v2_vs_v1.py');
const SHOT005_FIXTURE_PATH = path.join(__dirname, 'fixtures', 'shot005-count', 'fixture.json');

let tmpDir;
let validClipPath;
let wrongProfileClipPath;
let shortPolicyPath;
let shortPolicyObj;
let pilotPolicyLoaded;

function makeFullPassQaChecks(policy) {
  return policy.required_checks
    .filter((id) => id !== 'approval.pilot_human_master_review')
    .map((checkId) => ({
      check_id: checkId,
      execution_status: 'COMPLETED',
      verdict: 'PASS',
      reason_codes: [],
    }));
}

function makeHumanApproval(masterSha, policyVersion) {
  return {
    approval_id: 'apr_human_master_001',
    scope: 'master',
    actor_type: 'human',
    actor_id: 'tony_pham',
    auth_source: 'authenticated_human_session',
    session_id: 'sess_verified_human_20261206',
    caller_identity: { type: 'human_session', session_id: 'sess_verified_human_20261206' },
    decision: 'APPROVED',
    subject_hash: masterSha,
    policy_version: policyVersion,
    expires_at: '2030-01-01T00:00:00Z',
  };
}

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-core-qa-'));
  pilotPolicyLoaded = loadPolicyWithHash(POLICY_PATH);
  assert.equal(pilotPolicyLoaded.ok, true);

  // Synthetic valid 1080p/24fps CFR yuv420p bt709 stereo 48kHz clip (~-14 LUFS, 2.0s)
  validClipPath = path.join(tmpDir, 'valid_1080p_24fps_2s.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=24:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=1000:sample_rate=48000:duration=2,aformat=channel_layouts=stereo,volume=+7dB',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-r', '24', '-fps_mode', 'cfr',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
      '-movflags', '+faststart',
      validClipPath,
    ],
    { windowsHide: true }
  );

  // Synthetic mismatched profile clip (640x360, 30fps, mono 22050Hz)
  wrongProfileClipPath = path.join(tmpDir, 'wrong_profile_360p_30fps.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050:duration=2',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-r', '30', '-fps_mode', 'cfr',
      '-c:a', 'aac', '-ar', '22050', '-ac', '1',
      wrongProfileClipPath,
    ],
    { windowsHide: true }
  );

  // 2-second policy clone of pilot-1080p-v1 so synthetic 2s clip passes runtime policy cleanly
  shortPolicyObj = {
    ...structuredClone(pilotPolicyLoaded.policy),
    policy_id: 'pilot-1080p-synthetic-2s-v1',
    policy_version: 'pilot-1080p-synthetic-2s-v1',
    runtime: {
      target_duration_sec: 2.0,
      tolerance_pct: 0.15,
      min_duration_sec: 1.7,
      max_duration_sec: 2.3,
      rounding_rule: 'nearest_integer_frame',
    },
  };
  shortPolicyPath = path.join(tmpDir, 'short-policy-2s.json');
  fs.writeFileSync(shortPolicyPath, JSON.stringify(shortPolicyObj, null, 2), 'utf8');
});

after(() => {
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe('V3.1 Quality, Provenance, Semantic & Release Gate Suite (QA-01 .. QA-16)', () => {
  test('QA-01: Verdict precedence FAIL > BLOCKED > REVIEW > PASS, PENDING/ERROR -> BLOCKED, STALE metadata only, CLI exit codes 0/2/3/4/1', () => {
    assert.deepEqual(VERDICTS, ['PASS', 'FAIL', 'REVIEW', 'BLOCKED']);
    assert.equal(exitCodeForVerdict('PASS'), 0);
    assert.equal(exitCodeForVerdict('FAIL'), 2);
    assert.equal(exitCodeForVerdict('REVIEW'), 3);
    assert.equal(exitCodeForVerdict('BLOCKED'), 4);
    assert.equal(exitCodeForVerdict('UNKNOWN_GARBAGE'), 1);
    assert.equal(CONTRACT_EXIT_CODES.INTERNAL_ERROR, 1);

    // Precedence FAIL > BLOCKED > REVIEW > PASS
    assert.equal(aggregateGateVerdicts(['PASS', 'REVIEW']), 'REVIEW');
    assert.equal(aggregateGateVerdicts(['PASS', 'REVIEW', 'BLOCKED']), 'BLOCKED');
    assert.equal(aggregateGateVerdicts(['PASS', 'REVIEW', 'BLOCKED', 'FAIL']), 'FAIL');

    const aggFail = aggregateContractVerdicts([
      { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' },
      { check_id: 'semantic.character_count', execution_status: 'COMPLETED', verdict: 'FAIL', reason_codes: ['CHARACTER_COUNT_EXCEEDED'] },
      { check_id: 'continuity.cross_shot', execution_status: 'PENDING', verdict: null },
    ]);
    assert.equal(aggFail.verdict, 'FAIL');
    assert.equal(aggFail.exit_code, 2);
    assert.ok(aggFail.reason_codes.includes('CHARACTER_COUNT_EXCEEDED'));

    // PENDING & ERROR -> BLOCKED
    const aggPending = aggregateContractVerdicts([
      { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' },
      { check_id: 'semantic.dialogue_and_voice', execution_status: 'PENDING', verdict: null },
    ]);
    assert.equal(aggPending.verdict, 'BLOCKED');
    assert.equal(aggPending.exit_code, 4);

    const aggErr = aggregateContractVerdicts([
      { check_id: 'technical.decode', execution_status: 'ERROR', verdict: null },
    ]);
    assert.equal(aggErr.verdict, 'BLOCKED');
    assert.equal(aggErr.exit_code, 4);

    // STALE is freshness metadata, NEVER a 5th verdict
    const aggStaleAsVerdict = aggregateContractVerdicts([
      { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'STALE' },
    ]);
    assert.equal(aggStaleAsVerdict.verdict, 'BLOCKED');
    assert.ok(aggStaleAsVerdict.reason_codes.some((r) => r.includes('INVALID_VERDICT_STALE_IS_METADATA')));

    const aggStaleMeta = aggregateContractVerdicts([
      { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS', evidence_freshness: 'STALE' },
    ]);
    assert.equal(aggStaleMeta.verdict, 'BLOCKED');
    assert.equal(aggStaleMeta.evidence_freshness, 'STALE');

    // Truthful shot counters: conformed decode PASS with semantic FAIL NEVER increments shots_approved
    const counters = computeTruthfulShotCounters([
      { shot_id: 'SHOT_005', conformed: true, technical_verdict: 'PASS', semantic_verdict: 'FAIL', approval_status: 'APPROVED' },
    ]);
    assert.equal(counters.shots_conformed, 1);
    assert.equal(counters.shots_technical_pass, 1);
    assert.equal(counters.shots_semantic_pass, 0);
    assert.equal(counters.shots_approved, 0);

    // Real CLI subprocess exit codes: 0 (PASS), 2 (FAIL), 3 (REVIEW), 4 (BLOCKED), 1 (unknown cmd)
    const masterSha = sha256Hex('qa01-master');
    const baseEpisode = {
      series_id: 'S1',
      episode_id: 'EP01',
      shots: [{ shot_id: 'SHOT_001', selected_take_id: 'TK1', artifact_sha256: sha256Hex('tk1'), approval_status: 'APPROVED' }],
    };
    const cliAuthSecret = 'qa01_out_of_band_hmac_secret_2026';
    const makeOutOfBandProof = (sessionId, secret = cliAuthSecret) =>
      `${sessionId}.${crypto.createHmac('sha256', secret).update(`human_session:${sessionId}`, 'utf8').digest('hex')}`;

    const runCliPayload = (name, payload, { sessionId = null, secret = cliAuthSecret } = {}) => {
      const p = path.join(tmpDir, `qa01_${name}.json`);
      fs.writeFileSync(p, JSON.stringify(payload, null, 2), 'utf8');
      const args = [QUALITY_CLI, 'release-check', '--input', p, '--policy', POLICY_PATH];
      const env = { ...process.env };
      if (sessionId) {
        env.FILM_HUMAN_AUTH_HMAC_SECRET = secret;
        args.push('--auth-session-proof', makeOutOfBandProof(sessionId, secret));
      }
      return spawnSync(process.execPath, args, {
        encoding: 'utf8',
        windowsHide: true,
        env,
      });
    };

    const humanApr = makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version);
    const rPass = runCliPayload(
      'pass',
      {
        episodeManifest: baseEpisode,
        masterArtifact: { artifact_id: 'm1', sha256: masterSha },
        qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
        approvals: [humanApr],
      },
      { sessionId: humanApr.session_id }
    );
    assert.equal(rPass.status, 0, `Expected exit 0 with out-of-band HMAC proof, got ${rPass.status}: ${rPass.stdout}`);

    const rFail = runCliPayload(
      'fail',
      {
        episodeManifest: baseEpisode,
        masterArtifact: { artifact_id: 'm1', sha256: masterSha },
        qaChecks: [
          ...makeFullPassQaChecks(pilotPolicyLoaded.policy).filter((c) => c.check_id !== 'semantic.character_count'),
          { check_id: 'semantic.character_count', execution_status: 'COMPLETED', verdict: 'FAIL', reason_codes: ['CHARACTER_COUNT_EXCEEDED'] },
        ],
        approvals: [humanApr],
      },
      { sessionId: humanApr.session_id }
    );
    assert.equal(rFail.status, 2);

    const rReview = runCliPayload('review', {
      episodeManifest: baseEpisode,
      masterArtifact: { artifact_id: 'm1', sha256: masterSha },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [],
    });
    assert.equal(rReview.status, 3);

    const rBlocked = runCliPayload('blocked', {
      episodeManifest: baseEpisode,
      masterArtifact: { artifact_id: 'm1', sha256: masterSha },
      qaChecks: [],
      approvals: [],
    });
    assert.equal(rBlocked.status, 4);

    const rErr = spawnSync(process.execPath, [QUALITY_CLI, 'unknown-invalid-cmd'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(rErr.status, 1);
  });

  test('QA-02: validateV31Contract rejects placeholders (<computed-sha256>, <frame-id>, TODO), invalid SHA-256, Windows abs path & signed URLs', () => {
    const validSha = 'a'.repeat(64);
    const makeQa = (overrides = {}) => ({
      schema_version: '1.0.0',
      run_id: 'run_001',
      episode_id: 'BRUNO_EP01',
      shot_id: 'SHOT_005',
      take_id: 'TK01',
      check_id: 'semantic.character_count',
      execution_status: 'COMPLETED',
      verdict: 'FAIL',
      applicability: true,
      reason_codes: ['CHARACTER_COUNT_EXCEEDED'],
      severity: 'critical',
      evidence: [{ artifact_id: 'art_frame_005', sha256: validSha }],
      detector_name: 'semantic-v31',
      detector_version: '3.1.0',
      policy_version: 'pilot-1080p-v1',
      policy_hash: validSha,
      started_at: '2026-12-06T00:00:00Z',
      finished_at: '2026-12-06T00:00:01Z',
      actor_type: 'service',
      actor_id: 'qa-worker-1',
      ...overrides,
    });

    assert.equal(validateV31Contract('qa-result.v1', makeQa()).ok, true);

    // Reject <computed-sha256>, <frame-id>, TODO, invalid hex SHA-256
    const badPlaceholderSha = validateV31Contract('qa-result.v1', makeQa({
      evidence: [{ artifact_id: 'art_1', sha256: '<computed-sha256>' }],
    }));
    assert.equal(badPlaceholderSha.ok, false);

    const badFrameId = validateV31Contract('qa-result.v1', makeQa({
      evidence: [{ artifact_id: '<frame-id>', sha256: validSha }],
    }));
    assert.equal(badFrameId.ok, false);

    const badTodo = validateV31Contract('qa-result.v1', makeQa({
      actor_id: 'TODO fill reviewer',
    }));
    assert.equal(badTodo.ok, false);

    const badShortHash = validateV31Contract('qa-result.v1', makeQa({
      policy_hash: 'deadbeef1234',
    }));
    assert.equal(badShortHash.ok, false);

    // Reject Windows absolute path in relative_path & signed URL params (X-Amz-Signature, token=)
    const makeArtifact = (overrides = {}) => ({
      artifact_id: 'art_clip_01',
      sha256: validSha,
      byte_size: 1024,
      media_type: 'video/mp4',
      logical_uri: 'artifact://ep01/clips/shot001.mp4',
      relative_path: 'clips/shot001.mp4',
      metadata: {},
      producing_run: 'run_001',
      parent_hashes: [],
      retention: '90d',
      access_policy: 'internal',
      created_by: 'worker_1',
      created_at: '2026-12-06T00:00:00Z',
      ...overrides,
    });

    assert.equal(validateV31Contract('artifact-v1', makeArtifact()).ok, true);
    assert.equal(validateV31Contract('artifact-v1', makeArtifact({ relative_path: 'E:\\1studio\\clip.mp4' })).ok, false);
    assert.equal(
      validateV31Contract('artifact-v1', makeArtifact({ logical_uri: 'https://r2.example.com/a.mp4?X-Amz-Signature=deadbeef' })).ok,
      false
    );
    assert.equal(
      validateV31Contract('artifact-v1', makeArtifact({ logical_uri: 'https://r2.example.com/a.mp4?token=secret123' })).ok,
      false
    );

    // Missing selected take in release gate -> BLOCKED (exit 4)
    const blockedGate = evaluateReleaseGate({
      episodeManifest: {
        episode_id: 'BRUNO_EP01',
        shots: [{ shot_id: 'SHOT_005', selected_take_id: null, artifact_sha256: null, approval_status: 'APPROVED' }],
      },
      masterArtifact: { artifact_id: 'm1', sha256: validSha },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [makeHumanApproval(validSha, pilotPolicyLoaded.policy_version)],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(blockedGate.aggregate_verdict, 'BLOCKED');
    assert.equal(blockedGate.exit_code, 4);
    assert.ok(blockedGate.reason_codes.includes('MISSING_SELECTED_TAKE_OR_HASH'));
  });

  test('QA-03: Policy loading (pilot-1080p-v1.json) + identical canonical policy_hash between Node & Python + runtime out-of-policy FAIL', () => {
    const nodeProvenanceHash = pilotPolicyLoaded.policy_hash;
    const nodeContractHash = computeCanonicalSha256(pilotPolicyLoaded.policy);
    assert.match(nodeProvenanceHash, /^[a-f0-9]{64}$/);
    assert.equal(nodeProvenanceHash, nodeContractHash);

    // Compute canonical policy_hash directly via Python technical.py
    const pyHash = execFileSync(
      'python',
      [
        '-B', '-c',
        `import json, sys; sys.path.insert(0, sys.argv[1]); import technical; p=json.load(open(sys.argv[2], encoding='utf-8-sig')); print(technical.sha256_canonical(p))`,
        path.dirname(TECHNICAL_PY),
        POLICY_PATH,
      ],
      { encoding: 'utf8', windowsHide: true }
    ).trim();
    assert.equal(pyHash, nodeProvenanceHash, 'Node provenance.mjs and Python technical.py policy_hash MUST be bit-for-bit identical');

    // Runtime outside pilot-1080p-v1.json (2s clip vs 174.6..185.4s) -> FAIL, exit 2
    const res = runTechnicalQa({ masterPath: validClipPath, policyPath: POLICY_PATH });
    assert.equal(res.policy_hash, nodeProvenanceHash);
    assert.equal(res.verdict, 'FAIL');
    assert.equal(res.exit_code, 2);
    const rtCheck = res.checks.find((c) => c.check_id === 'technical.runtime_policy');
    assert.ok(rtCheck);
    assert.equal(rtCheck.verdict, 'FAIL');
    assert.ok(rtCheck.reason_codes.includes('RUNTIME_OUTSIDE_POLICY_RANGE'));
  });

  test('QA-04: Required vs optional check applicability (applicability=false without policy/reason -> BLOCKED) + profile mismatch FAIL', () => {
    // 1. applicability=false without reason -> BLOCKED
    const noReason = aggregateContractVerdicts([
      { check_id: 'semantic.dialogue_and_voice', execution_status: 'COMPLETED', verdict: null, applicability: false, policy_allows_na: true },
    ]);
    assert.equal(noReason.verdict, 'BLOCKED');
    assert.ok(noReason.reason_codes.some((c) => c.startsWith('INVALID_NA_MISSING_REASON')));

    // 2. applicability=false with reason but policy_allows_na=false -> BLOCKED
    const policyForbids = aggregateContractVerdicts([
      { check_id: 'semantic.dialogue_and_voice', execution_status: 'COMPLETED', verdict: null, applicability: false, applicability_reason: 'skipped manually', policy_allows_na: false },
    ]);
    assert.equal(policyForbids.verdict, 'BLOCKED');
    assert.ok(policyForbids.reason_codes.some((c) => c.startsWith('INVALID_NA_POLICY_FORBIDS_SKIP')));

    // 3. Valid policy-authorized N/A alongside passing required checks -> PASS
    const validNa = aggregateContractVerdicts(
      [
        { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' },
        { check_id: 'semantic.dialogue_and_voice', execution_status: 'COMPLETED', verdict: null, applicability: false, applicability_reason: 'silent_intentional', policy_allows_na: true },
      ],
      { requiredCheckIds: ['technical.decode', 'semantic.dialogue_and_voice'] }
    );
    assert.equal(validNa.verdict, 'PASS');
    assert.equal(validNa.counts.NOT_APPLICABLE, 1);

    // 4. Missing required check -> BLOCKED
    const missingReq = aggregateContractVerdicts(
      [{ check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' }],
      { requiredCheckIds: ['technical.decode', 'semantic.character_count'] }
    );
    assert.equal(missingReq.verdict, 'BLOCKED');
    assert.deepEqual(missingReq.missing_required_checks, ['semantic.character_count']);

    // 5. Wrong video/audio profile (360p 30fps mono 22kHz) -> technical.py returns FAIL (exit 2)
    const badProf = runTechnicalQa({ masterPath: wrongProfileClipPath, policyPath: shortPolicyPath });
    assert.equal(badProf.verdict, 'FAIL');
    assert.equal(badProf.exit_code, 2);
    const vp = badProf.checks.find((c) => c.check_id === 'technical.video_profile');
    const ap = badProf.checks.find((c) => c.check_id === 'technical.audio_profile');
    assert.equal(vp.verdict, 'FAIL');
    assert.ok(vp.reason_codes.includes('VIDEO_WIDTH_MISMATCH'));
    assert.ok(vp.reason_codes.includes('VIDEO_FPS_MISMATCH'));
    assert.equal(ap.verdict, 'FAIL');
    assert.ok(ap.reason_codes.includes('AUDIO_CHANNELS_MISMATCH'));
  });

  test('QA-05: technical.py real run on valid synthetic 1080p/24fps clip produces deterministic QAResult with real subject hash, policy_hash & detector_version', () => {
    const expectedSubjectSha = sha256File(validClipPath);
    const expectedPolicyHash = loadPolicyWithHash(shortPolicyPath).policy_hash;

    const res = runTechnicalQa({ masterPath: validClipPath, policyPath: shortPolicyPath });
    assert.equal(res.verdict, 'PASS', `Expected PASS on valid 1080p/24fps/-14LUFS clip, got ${JSON.stringify(res.checks)}`);
    assert.equal(res.exit_code, 0);
    assert.equal(res.master_sha256, expectedSubjectSha);
    assert.equal(res.policy_hash, expectedPolicyHash);
    assert.equal(res.detector_version, 'film-core-technical-py/3.1.0');
    assert.equal(res.probe.width, 1920);
    assert.equal(res.probe.height, 1080);
    assert.equal(res.probe.audio_channels, 2);
    assert.equal(res.probe.audio_sample_rate, 48000);
    assert.ok(res.telemetry.frames_analyzed >= 48);

    // Missing/bad ffprobe tool fails closed to BLOCKED (exit 4), never PASS
    const blockedTool = runTechnicalQa({
      masterPath: validClipPath,
      policyPath: shortPolicyPath,
      config: { pythonBin: 'python', ffmpegBin: 'ffmpeg', ffprobeBin: 'nonexistent_ffprobe_qa05_xyz' },
    });
    assert.equal(blockedTool.verdict, 'BLOCKED');
    assert.equal(blockedTool.exit_code, 4);
  });

  test('QA-06: Real F01 SHOT_005 6-Pips Regression Fixture (live disk SHA-256 + 6 > 5 NEVER PASS, positive control 5 === 5 PASS)', () => {
    const fixture = JSON.parse(fs.readFileSync(SHOT005_FIXTURE_PATH, 'utf8'));
    const negCase = fixture.cases.find((c) => c.case_id === 'shot005_v2_negative_6_pips');
    const posCase = fixture.cases.find((c) => c.case_id === 'shot005_keyframe_positive_control_5_pips');
    assert.ok(negCase && posCase);

    // Verify live disk files exist + negative board SHA-256 & sizes
    const negFile = path.resolve(STUDIO_ROOT, negCase.artifact.relative_path);
    const posFile = path.resolve(STUDIO_ROOT, posCase.artifact.relative_path);
    assert.equal(fs.existsSync(negFile), true, `Missing ${negFile}`);
    assert.equal(fs.existsSync(posFile), true, `Missing ${posFile}`);
    assert.equal(sha256File(negFile), negCase.artifact.sha256);
    assert.equal(fs.statSync(negFile).size, negCase.artifact.byte_size);
    assert.equal(fs.statSync(posFile).size, posCase.artifact.byte_size);

    // Negative regression: 6 Pips observed vs expected max 5 -> unconfirmed MUST BE REVIEW (NEVER PASS!)
    const unconfirmed = evaluateCharacterCount({
      shotManifest: negCase.shot_manifest,
      observations: [negCase.observation],
    });
    assert.notEqual(unconfirmed.verdict, 'PASS');
    assert.equal(unconfirmed.verdict, 'REVIEW');
    assert.equal(unconfirmed.exit_code, 3);

    // Confirmed review -> FAIL with CHARACTER_COUNT_EXCEEDED (exit 2)
    const confirmed = evaluateCharacterCount({
      shotManifest: negCase.shot_manifest,
      observations: [negCase.observation],
      reviewVerdict: { decision: 'FAIL', confirmed: true, reviewer: 'qa_human_01' },
    });
    assert.equal(confirmed.verdict, 'FAIL');
    assert.equal(confirmed.exit_code, 2);
    assert.ok(confirmed.reason_codes.includes('CHARACTER_COUNT_EXCEEDED'));

    // Positive control: key_005_pips_plot.jpg with 5 === 5 Pips -> PASS (exit 0)
    const positive = evaluateCharacterCount({
      shotManifest: posCase.shot_manifest,
      observations: [posCase.observation],
    });
    assert.equal(positive.verdict, 'PASS');
    assert.equal(positive.exit_code, 0);

    // STRICT LIVE DISK PROVENANCE CHECK (ZERO WEAKENING):
    // Committed fixture.json sha256 for key_005_pips_plot.jpg MUST match live bytes on disk.
    assert.equal(
      sha256File(posFile),
      posCase.artifact.sha256,
      `fixture.json SHA-256 mismatch for ${posCase.artifact.relative_path}`
    );
  });

  test('QA-07: Permitted occlusion (3/5 visible with permitted_occlusion=2 -> REVIEW/PASS, never spurious FAIL; unpermitted deficit/excess caught)', () => {
    const fixture = JSON.parse(fs.readFileSync(SHOT005_FIXTURE_PATH, 'utf8'));
    const occCase = fixture.cases.find((c) => c.case_id === 'shot005_permitted_occlusion_3_of_5_visible');
    assert.ok(occCase);

    // 3 visible with permitted_occlusion=2, untracked -> REVIEW (NEVER spurious FAIL)
    const untracked = evaluateCharacterCount({
      shotManifest: occCase.shot_manifest,
      observations: [occCase.observation_untracked],
    });
    assert.notEqual(untracked.verdict, 'FAIL');
    assert.equal(untracked.verdict, 'REVIEW');
    assert.ok(untracked.reason_codes.includes('OCCLUSION_REQUIRES_TRACKING_OR_REVIEW'));

    // 3 visible with tracking_verified_occlusion=true -> PASS
    const tracked = evaluateCharacterCount({
      shotManifest: occCase.shot_manifest,
      observations: [occCase.observation_tracked],
    });
    assert.equal(tracked.verdict, 'PASS');

    // Unpermitted deficit (2 visible < min_visible 3) confirmed -> FAIL
    const deficit = evaluateCharacterCount({
      shotManifest: occCase.shot_manifest,
      observations: [{ ...occCase.observation_tracked, observed_visible: 2, clear_entities: 2 }],
      reviewVerdict: { decision: 'FAIL', confirmed: true },
    });
    assert.equal(deficit.verdict, 'FAIL');
    assert.ok(deficit.reason_codes.includes('CHARACTER_COUNT_BELOW_MINIMUM'));

    // Excess (6 > 5) even with permitted_occlusion=2 -> STILL caught (NEVER PASS)
    const excess = evaluateCharacterCount({
      shotManifest: occCase.shot_manifest,
      observations: [{ ...occCase.observation_tracked, observed_visible: 6, clear_entities: 6 }],
      reviewVerdict: { decision: 'FAIL', confirmed: true },
    });
    assert.equal(excess.verdict, 'FAIL');
    assert.ok(excess.reason_codes.includes('CHARACTER_COUNT_EXCEEDED'));
  });

  test('QA-08: Prop duplication caught (FAIL), declared magic_transform allowed, cross-shot continuity catches undeclared drift', () => {
    const shotManifest = {
      shot_id: 'SHOT_012',
      expected_props: [{ prop_id: 'magic_wand', max_count: 1, holder: 'bruno' }],
      scripted_transforms: [{ type: 'magic_transform', from_prop: 'wooden_twig', to_prop: 'glowing_wand' }],
    };

    // Prop duplication (2 wands > max 1) confirmed -> FAIL
    const dup = evaluatePropsAndTransform({
      shotManifest,
      observedProps: [{ prop_id: 'magic_wand', observed_count: 2, holder: 'bruno', frame_index: 48 }],
      reviewVerdict: { decision: 'FAIL', confirmed: true },
    });
    assert.equal(dup.verdict, 'FAIL');
    assert.ok(dup.reason_codes.includes('PROP_DUPLICATED'));

    // Declared magic_transform allowed -> PASS
    const magic = evaluatePropsAndTransform({
      shotManifest,
      observedProps: [{ prop_id: 'glowing_wand', observed_count: 1, transformed_from: 'wooden_twig', transform_type: 'magic_transform', frame_index: 90 }],
    });
    assert.equal(magic.verdict, 'PASS');
    assert.equal(magic.allowed_transforms.length, 1);

    // Cross-shot continuity catches undeclared prop/costume drift
    const contFail = evaluateCrossShotContinuity({
      shots: [
        { shot_id: 'SHOT_011', act_id: 'act_2', expected_state_out: { bruno_scarf: 'blue', wand_holder: 'bruno' } },
        { shot_id: 'SHOT_012', act_id: 'act_2', expected_state_in: { bruno_scarf: 'red', wand_holder: 'pip_1' } },
      ],
    });
    assert.equal(contFail.verdict, 'FAIL');
    assert.ok(contFail.reason_codes.includes('CONTINUITY_STATE_MISMATCH'));
    assert.equal(contFail.mismatches.length, 1);
    assert.equal(contFail.mismatches[0].diffs.length, 2);

    // Matching cross-shot boundary with frame hashes -> PASS
    const contPass = evaluateCrossShotContinuity({
      shots: [
        { shot_id: 'SHOT_011', act_id: 'act_2', expected_state_out: { bruno_scarf: 'blue', wand_holder: 'bruno' } },
        { shot_id: 'SHOT_012', act_id: 'act_2', expected_state_in: { bruno_scarf: 'blue', wand_holder: 'bruno' } },
      ],
      evidenceFrames: [
        {
          from_shot_id: 'SHOT_011',
          to_shot_id: 'SHOT_012',
          tail_frame_artifact_id: 'f11_tail',
          tail_frame_sha256: 'a'.repeat(64),
          head_frame_artifact_id: 'f12_head',
          head_frame_sha256: 'b'.repeat(64),
        },
      ],
    });
    assert.equal(contPass.verdict, 'PASS');
  });

  test('QA-09: Dialogue catches missing negation (FAIL) AND F14 prompt_only voice lock blocks PASS without human listening approval (REVIEW)', () => {
    const manifest = {
      shot_id: 'SHOT_008',
      expected_dialogue: 'Do not touch the golden apple!',
      expected_speakers: ['bruno'],
      voice_config: { lock_method: 'prompt_only', voiceCastLocked: true },
    };

    // Missing negation ("not") with high ASR confidence -> FAIL
    const missingNeg = evaluateDialogueAndVoice({
      shotManifest: manifest,
      asrTranscript: 'Touch the golden apple!',
      asrConfidence: 0.96,
      speakerDetected: 'bruno',
    });
    assert.equal(missingNeg.verdict, 'FAIL');
    assert.ok(missingNeg.reason_codes.includes('DIALOGUE_NEGATION_MISSING'));

    // Exact transcript + prompt_only voice lock (even with legacy voiceCastLocked: true) WITHOUT human listening -> REVIEW (NEVER PASS)
    const promptOnlyNoHuman = evaluateDialogueAndVoice({
      shotManifest: manifest,
      asrTranscript: 'Do not touch the golden apple!',
      asrConfidence: 0.97,
      speakerDetected: 'bruno',
    });
    assert.equal(promptOnlyNoHuman.verdict, 'REVIEW');
    assert.ok(promptOnlyNoHuman.reason_codes.includes('VOICE_PROMPT_ONLY_REQUIRES_HUMAN_LISTENING'));

    // Transcript-only review still blocked at REVIEW
    const transcriptOnly = evaluateDialogueAndVoice({
      shotManifest: manifest,
      asrTranscript: 'Do not touch the golden apple!',
      asrConfidence: 0.97,
      speakerDetected: 'bruno',
      humanListeningReview: {
        listened: true,
        transcript_only: true,
        verdict: 'PASS',
        actor_type: 'human',
        auth_source: 'authenticated_human_session',
      },
    });
    assert.equal(transcriptOnly.verdict, 'REVIEW');

    // Authenticated human listening review -> PASS
    const humanListened = evaluateDialogueAndVoice({
      shotManifest: manifest,
      asrTranscript: 'Do not touch the golden apple!',
      asrConfidence: 0.97,
      speakerDetected: 'bruno',
      humanListeningReview: {
        listened: true,
        transcript_only: false,
        verdict: 'PASS',
        actor_type: 'human',
        auth_source: 'authenticated_human_session',
      },
    });
    assert.equal(humanListened.verdict, 'PASS');
  });

  test('QA-10: Evidence provenance invalidation — changing 1 byte of master hash marks prior QA STALE -> release gate BLOCKED (exit 4)', () => {
    const bytesV1 = Buffer.from('MASTER_VIDEO_BINARY_CONTENT_V1');
    const bytesV2 = Buffer.from(bytesV1);
    bytesV2[bytesV2.length - 1] ^= 0x01; // flip 1 bit / 1 byte

    const shaV1 = sha256Hex(bytesV1);
    const shaV2 = sha256Hex(bytesV2);
    assert.notEqual(shaV1, shaV2);

    const freshness = checkEvidenceFreshness({ master_sha256: shaV1 }, { master_sha256: shaV2 });
    assert.equal(freshness.freshness, 'STALE');
    assert.equal(freshness.is_stale, true);
    assert.ok(freshness.stale_reasons.some((r) => r.code === 'MASTER_HASH_CHANGED'));

    const gateRes = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'S1',
        episode_id: 'BRUNO_EP01',
        shots: [{ shot_id: 'SHOT_001', selected_take_id: 'TK1', artifact_sha256: sha256Hex('tk1'), approval_status: 'APPROVED' }],
      },
      masterArtifact: { artifact_id: 'master_v2', sha256: shaV2 },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [makeHumanApproval(shaV1, pilotPolicyLoaded.policy_version)], // prior approval bound to V1!
      priorQaRun: { master_sha256: shaV1 },
      currentProvenance: { master_sha256: shaV2 },
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(gateRes.aggregate_verdict, 'BLOCKED');
    assert.equal(gateRes.exit_code, 4);
    assert.equal(gateRes.evidence_freshness, 'STALE');
    assert.equal(gateRes.release_manifest, null);
  });

  test('QA-11: Changing selected take_id or take_sha256 invalidates continuity/master approval -> BLOCKED (exit 4)', () => {
    const masterSha = sha256Hex('master_qa11');
    const prior = {
      master_sha256: masterSha,
      selected_take_ids: { SHOT_005: 'SHOT_005_TK01' },
      source_clip_hashes: { SHOT_005: sha256Hex('clip_tk01') },
    };
    const current = {
      master_sha256: masterSha,
      selected_take_ids: { SHOT_005: 'SHOT_005_TK02' },
      source_clip_hashes: { SHOT_005: sha256Hex('clip_tk02') },
    };

    const freshness = checkEvidenceFreshness(prior, current);
    assert.equal(freshness.freshness, 'STALE');
    assert.equal(freshness.is_stale, true);
    assert.ok(freshness.changed_shots.includes('SHOT_005'));
    assert.ok(freshness.invalidated_check_groups.includes('continuity'));
    assert.ok(freshness.invalidated_check_groups.includes('master_approval'));

    const gateRes = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'S1',
        episode_id: 'BRUNO_EP01',
        shots: [{ shot_id: 'SHOT_005', selected_take_id: 'SHOT_005_TK02', artifact_sha256: sha256Hex('clip_tk02'), approval_status: 'APPROVED' }],
      },
      masterArtifact: { artifact_id: 'master_qa11', sha256: masterSha },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version)],
      priorQaRun: prior,
      currentProvenance: current,
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(gateRes.aggregate_verdict, 'BLOCKED');
    assert.equal(gateRes.exit_code, 4);
    assert.equal(gateRes.release_manifest, null);
  });

  test('QA-12: Anti-spoof — forged "Tony approved" / client-supplied actor_type="human" without authenticated human session returns FAIL / FORGED_HUMAN_APPROVAL (exit 2)', () => {
    const masterSha = sha256Hex('master_qa12');

    // Forgery 1: client-supplied actor_type='human' with cli auth_source
    const forge1 = validateApprovalRecord(
      {
        approval_id: 'apr_fake_1',
        actor_type: 'human',
        actor_id: 'tony',
        auth_source: 'cli',
        decision: 'APPROVED',
        subject_hash: masterSha,
      },
      { expectedSubjectHash: masterSha }
    );
    assert.equal(forge1.valid, false);
    assert.equal(forge1.forged, true);
    assert.equal(forge1.verdict, 'FAIL');
    assert.equal(forge1.exit_code, 2);
    assert.equal(forge1.code, 'FORGED_HUMAN_APPROVAL');
    assert.ok(forge1.audit_event && forge1.audit_event.event_type === 'SECURITY_FORGED_HUMAN_APPROVAL_REJECTED');

    // Forgery 2: agent writes "Tony approved" in reason
    const forge2 = validateApprovalRecord(
      {
        approval_id: 'apr_fake_2',
        actor_type: 'agent',
        actor_id: 'agent_3',
        auth_source: 'agent_runtime',
        reason: 'Tony approved this master',
        decision: 'APPROVED',
        subject_hash: masterSha,
      },
      { expectedSubjectHash: masterSha }
    );
    assert.equal(forge2.valid, false);
    assert.equal(forge2.forged, true);
    assert.equal(forge2.code, 'FORGED_HUMAN_APPROVAL');

    // Forgery inside evaluateReleaseGate -> FAIL (exit 2) & logs audit_events
    const gateRes = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'S1',
        episode_id: 'BRUNO_EP01',
        shots: [{ shot_id: 'SHOT_001', selected_take_id: 'TK1', artifact_sha256: sha256Hex('tk1'), approval_status: 'APPROVED' }],
      },
      masterArtifact: { artifact_id: 'm12', sha256: masterSha },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [
        {
          approval_id: 'apr_spoof',
          actor_type: 'human',
          actor_id: 'Tony Pham',
          auth_source: 'agent_override',
          decision: 'APPROVED',
          subject_hash: masterSha,
        },
      ],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(gateRes.aggregate_verdict, 'FAIL');
    assert.equal(gateRes.exit_code, 2);
    assert.ok(gateRes.reason_codes.includes('FORGED_HUMAN_APPROVAL'));
    assert.ok(gateRes.audit_events.length >= 1);
    assert.equal(gateRes.release_manifest, null);
  });

  test('QA-13: technical.py --compare-baseline flags INCOMPARABLE_CONFIG on detector_version/policy_hash mismatch & ZERO hardcoded v1InternalJumpCuts=4', () => {
    // 1. Source scan (strip docstrings & comments so explanatory comments mentioning the old bug don't false-trigger)
    const stripPyComments = (code) =>
      code
        .replace(/"""[\s\S]*?"""/g, '')
        .replace(/'''[\s\S]*?'''/g, '')
        .replace(/#.*$/gm, '');
    const techSrc = stripPyComments(fs.readFileSync(TECHNICAL_PY, 'utf8'));
    const cmpSrc = stripPyComments(fs.readFileSync(COMPARE_PY, 'utf8'));
    assert.equal(/v1InternalJumpCuts\s*[:=]\s*4\b/.test(techSrc), false);
    assert.equal(/v1InternalJumpCuts\s*[:=]\s*4\b/.test(cmpSrc), false);

    // 2. Real technical.py --compare-baseline with mismatched detector_version -> INCOMPARABLE_CONFIG
    const candPath = path.join(tmpDir, 'qa13_cand.json');
    const baseDiffVerPath = path.join(tmpDir, 'qa13_base_diff_ver.json');
    const baseDiffPolPath = path.join(tmpDir, 'qa13_base_diff_pol.json');
    const polHash = loadPolicyWithHash(shortPolicyPath).policy_hash;

    const baseTemplate = {
      detector_version: 'film-core-technical-py/3.1.0',
      policy_hash: polHash,
      master_sha256: 'a'.repeat(64),
      telemetry: {
        detector_config: {
          resize_width: 320,
          resize_height: 180,
          boundary_margin_frames: 15,
          jump_cut_mad_threshold: 26.0,
          jump_cut_ratio_threshold: 4.5,
        },
        internal_jump_cut_count: 1,
        freeze_run_count: 0,
      },
    };
    fs.writeFileSync(candPath, JSON.stringify(baseTemplate), 'utf8');
    fs.writeFileSync(baseDiffVerPath, JSON.stringify({ ...baseTemplate, detector_version: 'legacy-v1/0.9.0' }), 'utf8');
    fs.writeFileSync(baseDiffPolPath, JSON.stringify({ ...baseTemplate, policy_hash: 'b'.repeat(64) }), 'utf8');

    const runCmp = (basePath) => {
      const r = spawnSync(
        'python',
        ['-B', TECHNICAL_PY, '--policy', shortPolicyPath, '--candidate-report', candPath, '--compare-baseline', basePath],
        { encoding: 'utf8', windowsHide: true }
      );
      return { status: r.status, json: JSON.parse(r.stdout) };
    };

    const cmpVer = runCmp(baseDiffVerPath);
    assert.equal(cmpVer.status, 3); // REVIEW
    assert.equal(cmpVer.json.comparison.comparable, false);
    assert.equal(cmpVer.json.comparison.reason, 'INCOMPARABLE_CONFIG');
    assert.equal(cmpVer.json.comparison.deltas, null);

    const cmpPol = runCmp(baseDiffPolPath);
    assert.equal(cmpPol.status, 3);
    assert.equal(cmpPol.json.comparison.comparable, false);
    assert.equal(cmpPol.json.comparison.reason, 'INCOMPARABLE_CONFIG');
  });

  test('QA-14: Determinism — running technical.py twice on identical synthetic video produces identical metrics and verdict', () => {
    const run1 = runTechnicalQa({ masterPath: validClipPath, policyPath: shortPolicyPath });
    const run2 = runTechnicalQa({ masterPath: validClipPath, policyPath: shortPolicyPath });

    assert.equal(run1.verdict, run2.verdict);
    assert.equal(run1.exit_code, run2.exit_code);
    assert.equal(run1.master_sha256, run2.master_sha256);
    assert.equal(run1.policy_hash, run2.policy_hash);
    assert.deepEqual(run1.probe, run2.probe);
    assert.deepEqual(run1.telemetry, run2.telemetry);
    assert.deepEqual(run1.checks, run2.checks);
  });

  test('QA-15: Pilot master review gate requires authenticated human master approval (REVIEW, exit 3 when missing — live human review is MANUAL_NOT_RUN)', () => {
    const masterSha = sha256Hex('master_qa15');
    const res = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'BRUNO_SERIES',
        episode_id: 'BRUNO_EP01',
        shots: [
          { shot_id: 'SHOT_001', selected_take_id: 'TK01', artifact_sha256: sha256Hex('s1'), approval_status: 'APPROVED' },
        ],
      },
      masterArtifact: { artifact_id: 'master_ep01', sha256: masterSha, byte_size: 123456 },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [], // Missing human master approval
      policy: pilotPolicyLoaded.policy,
    });

    assert.equal(res.aggregate_verdict, 'REVIEW');
    assert.equal(res.exit_code, EXIT_CODES.REVIEW);
    assert.equal(res.exit_code, 3);
    assert.ok(res.reason_codes.includes('MISSING_HUMAN_MASTER_APPROVAL'));
    assert.equal(res.release_manifest, null);
  });

  test('QA-16: Full release gate PASS + FRESH + authenticated human approval emits immutable ReleaseManifest (exit 0) valid under validateV31Contract("release-manifest", ...)', () => {
    const masterSha = sha256Hex('master_qa16_final');
    const takeSha = sha256Hex('take_shot001_approved');
    const edlHash = sha256Hex('edl_ep01_v31');

    const res = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'BRUNO_AND_THE_PIPS',
        episode_id: 'BRUNO_EP01',
        manifest_revision: 1,
        edl_hash: edlHash,
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_id: 'art_shot001_tk01',
            artifact_sha256: takeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_take_shot001',
          },
        ],
      },
      masterArtifact: {
        artifact_id: 'art_master_ep01',
        sha256: masterSha,
        byte_size: 987654,
        logical_uri: 'artifact://episodes/BRUNO_EP01/master/final.mp4',
      },
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version)],
      priorQaRun: { master_sha256: masterSha, edl_hash: edlHash, policy_hash: pilotPolicyLoaded.policy_hash },
      currentProvenance: { master_sha256: masterSha, edl_hash: edlHash, policy_hash: pilotPolicyLoaded.policy_hash },
      policy: pilotPolicyLoaded.policy,
    });

    assert.equal(res.aggregate_verdict, 'PASS');
    assert.equal(res.exit_code, 0);
    assert.equal(res.evidence_freshness, 'FRESH');
    assert.equal(res.publish_authorized, false);
    assert.ok(res.release_manifest, 'Expected immutable ReleaseManifest on PASS');
    assert.equal(Object.isFrozen(res.release_manifest), true, 'ReleaseManifest must be frozen/immutable');

    // STRICT V3.1 CONTRACT CHECK — ZERO WEAKENING:
    // Emitted ReleaseManifest MUST validate cleanly against canonical release-manifest.v1.schema.json!
    const contractValidation = validateV31Contract('release-manifest', res.release_manifest);
    assert.equal(
      contractValidation.ok,
      true,
      `ReleaseManifest emitted by release-gate.mjs failed validateV31Contract('release-manifest'):\n${contractValidation.errors.join('\n')}`
    );
  });
});

describe('V3.1 Red-Team Regression Locks — Quality, Release Gate & Anti-Spoof (CRIT-01, CRIT-02, MAJ-02)', () => {
  test('REDTEAM-QA-01 (CRIT-01): REJECTED vetoes APPROVED, STALE/ERROR/disallowed N/A & empty shots BLOCKED, self-asserted human & Vietnamese Tony forged approvals FAIL', () => {
    const masterSha = sha256Hex('master_redteam_qa01');
    const takeSha = sha256Hex('take_redteam_qa01');
    const edlHash = sha256Hex('edl_redteam_qa01');
    const baseEpisode = {
      series_id: 'BRUNO_AND_THE_PIPS',
      episode_id: 'BRUNO_EP01',
      manifest_revision: 1,
      edl_hash: edlHash,
      shots: [
        {
          shot_id: 'SHOT_001',
          selected_take_id: 'TK01',
          artifact_id: 'art_shot001_tk01',
          artifact_sha256: takeSha,
          approval_status: 'APPROVED',
          approval_event_id: 'apr_take_001',
        },
      ],
    };
    const baseMaster = {
      artifact_id: 'art_master_rt01',
      sha256: masterSha,
      byte_size: 123456,
      logical_uri: 'artifact://episodes/BRUNO_EP01/master/rt01.mp4',
    };

    // 1. decision: 'REJECTED' MUST veto an accompanying valid APPROVED human approval -> FAIL (exit 2)
    const vetoRes = evaluateReleaseGate({
      episodeManifest: baseEpisode,
      masterArtifact: baseMaster,
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [
        makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version),
        {
          approval_id: 'apr_veto_001',
          scope: 'master',
          actor_type: 'service',
          actor_id: 'qa_reviewer_service',
          decision: 'REJECTED',
          reason: 'Audio glitch detected on final listen',
          subject_hash: masterSha,
          policy_version: pilotPolicyLoaded.policy_version,
        },
      ],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(vetoRes.aggregate_verdict, 'FAIL');
    assert.equal(vetoRes.exit_code, 2);
    assert.ok(vetoRes.reason_codes.includes('APPROVAL_REJECTED'));
    assert.equal(vetoRes.release_manifest, null);

    // 2. STALE check -> BLOCKED (exit 4)
    const staleChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy);
    staleChecks[0] = { ...staleChecks[0], evidence_freshness: 'STALE' };
    const staleRes = evaluateReleaseGate({
      episodeManifest: baseEpisode,
      masterArtifact: baseMaster,
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: staleChecks,
      approvals: [makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version)],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(staleRes.aggregate_verdict, 'BLOCKED');
    assert.equal(staleRes.exit_code, 4);
    assert.equal(staleRes.release_manifest, null);

    // 3. ERROR check -> BLOCKED (exit 4)
    const errChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy);
    errChecks[0] = { ...errChecks[0], execution_status: 'ERROR', verdict: null };
    const errRes = evaluateReleaseGate({
      episodeManifest: baseEpisode,
      masterArtifact: baseMaster,
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: errChecks,
      approvals: [makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version)],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(errRes.aggregate_verdict, 'BLOCKED');
    assert.equal(errRes.exit_code, 4);
    assert.equal(errRes.release_manifest, null);

    // 4. Disallowed applicability: false (no policy_allows_na) -> BLOCKED (exit 4)
    const naChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy);
    naChecks[0] = { ...naChecks[0], applicability: false, verdict: null };
    const naRes = evaluateReleaseGate({
      episodeManifest: baseEpisode,
      masterArtifact: baseMaster,
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: naChecks,
      approvals: [makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version)],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(naRes.aggregate_verdict, 'BLOCKED');
    assert.equal(naRes.exit_code, 4);
    assert.equal(naRes.release_manifest, null);

    // 5. Empty shots: [] -> BLOCKED (exit 4)
    const emptyShotsRes = evaluateReleaseGate({
      episodeManifest: { ...baseEpisode, shots: [] },
      masterArtifact: baseMaster,
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      approvals: [makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version)],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(emptyShotsRes.aggregate_verdict, 'BLOCKED');
    assert.equal(emptyShotsRes.exit_code, 4);
    assert.ok(emptyShotsRes.reason_codes.includes('EMPTY_EPISODE_SHOTS'));
    assert.equal(emptyShotsRes.release_manifest, null);

    // 6. Self-asserted JSON actor_type:'human' WITHOUT verified caller_identity -> FORGED_HUMAN_APPROVAL (exit 2)
    const selfAsserted = validateApprovalRecord(
      {
        approval_id: 'apr_self_asserted',
        actor_type: 'human',
        actor_id: 'operator_01',
        auth_source: 'authenticated_human_session',
        session_id: 'sess_spoofed_without_caller',
        decision: 'APPROVED',
        subject_hash: masterSha,
      },
      { expectedSubjectHash: masterSha }
    );
    assert.equal(selfAsserted.valid, false);
    assert.equal(selfAsserted.forged, true);
    assert.equal(selfAsserted.verdict, 'FAIL');
    assert.equal(selfAsserted.exit_code, 2);
    assert.equal(selfAsserted.code, 'FORGED_HUMAN_APPROVAL');

    // 7. Vietnamese forged approval text "Tony đã duyệt" -> FORGED_HUMAN_APPROVAL (exit 2)
    const vnForged = validateApprovalRecord(
      {
        approval_id: 'apr_vn_forged',
        actor_type: 'agent',
        actor_id: 'agent_orchestrator',
        decision: 'APPROVED',
        note: 'Tony đã duyệt bản dựng này rồi',
        subject_hash: masterSha,
      },
      { expectedSubjectHash: masterSha }
    );
    assert.equal(vnForged.valid, false);
    assert.equal(vnForged.forged, true);
    assert.equal(vnForged.verdict, 'FAIL');
    assert.equal(vnForged.exit_code, 2);
    assert.equal(vnForged.code, 'FORGED_HUMAN_APPROVAL');
  });

  test('REDTEAM-QA-02 (CRIT-02): Canonical QAResult validation (0 errors) across semantic & technical detectors', () => {
    const charRes = evaluateCharacterCount({
      shotManifest: {
        episode_id: 'BRUNO_EP01',
        shot_id: 'SHOT_005',
        take_id: 'TK01',
        max_simultaneous_visible: 5,
        expected_total: 5,
      },
      observations: [{ frame_index: 12, clear_entities: 5, confidence: 0.96 }],
      policyHash: pilotPolicyLoaded.policy_hash,
    });
    const vChar = validateV31Contract('qa-result', charRes);
    assert.equal(vChar.ok, true, `semantic.character_count QAResult errors: ${vChar.errors.join('; ')}`);

    const propRes = evaluatePropsAndTransform({
      shotManifest: {
        episode_id: 'BRUNO_EP01',
        shot_id: 'SHOT_008',
        take_id: 'TK01',
        expected_props: [{ prop_id: 'wand', max_count: 1, owner: 'bruno' }],
      },
      observations: [{ prop_id: 'wand', observed_count: 1, owner: 'bruno', frame_index: 10 }],
      policyHash: pilotPolicyLoaded.policy_hash,
    });
    const vProp = validateV31Contract('qa-result', propRes);
    assert.equal(vProp.ok, true, `semantic.props_and_transform QAResult errors: ${vProp.errors.join('; ')}`);

    const dlgSilent = evaluateDialogueAndVoice({
      shotManifest: {
        episode_id: 'BRUNO_EP01',
        shot_id: 'SHOT_009',
        take_id: 'TK01',
        audio_policy: 'silent_intentional',
        dialogue_required: false,
      },
      policyHash: pilotPolicyLoaded.policy_hash,
    });
    const vDlg = validateV31Contract('qa-result', dlgSilent);
    assert.equal(vDlg.ok, true, `semantic.dialogue silent_intentional QAResult errors: ${vDlg.errors.join('; ')}`);

    const techRes = runTechnicalQa({
      masterPath: validClipPath,
      policyPath: shortPolicyPath,
    });
    assert.equal(techRes.verdict, 'PASS', `Expected technical.py PASS, got ${JSON.stringify(techRes)}`);
    assert.ok(Array.isArray(techRes.checks) && techRes.checks.length >= 6);
    for (const chk of techRes.checks) {
      const vTech = validateV31Contract('qa-result', chk);
      assert.equal(vTech.ok, true, `technical.py QAResult (${chk.check_id}) errors: ${vTech.errors.join('; ')}`);
    }
  });

  test('REDTEAM-QA-03 (MAJ-02 & ADV-02): Empty observations NEVER PASS even with reviewVerdict=PASS & ArtifactResolver blocks signed URLs even when cached locally', () => {
    // 1. Empty observations: [] MUST return BLOCKED (exit 4), NEVER PASS!
    const emptyObs = evaluateCharacterCount({
      shotManifest: { episode_id: 'BRUNO_EP01', shot_id: 'SHOT_005', max_simultaneous_visible: 5 },
      observations: [],
      reviewVerdict: { decision: 'PASS', confirmed: true, reviewer: 'qa_human' },
      policyHash: pilotPolicyLoaded.policy_hash,
    });
    assert.equal(emptyObs.verdict, 'BLOCKED');
    assert.equal(emptyObs.exit_code, 4);
    assert.ok(emptyObs.reason_codes.includes('MISSING_OBSERVATIONS'));

    // 2. ArtifactResolver.resolve MUST reject signed URL query params even if local relative_path & cacheDir match by sha256 (ADV-02)
    const artDir = path.join(tmpDir, 'adv02_signed_cache');
    const cacheDir = path.join(artDir, 'cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const localFile = path.join(artDir, 'clip.mp4');
    fs.writeFileSync(localFile, Buffer.from('LOCAL_VALID_BYTES_FOR_ADV02'));
    const fileSha = sha256File(localFile);
    fs.copyFileSync(localFile, path.join(cacheDir, fileSha));

    const resolver = new ArtifactResolver({ rootDir: artDir, cacheDir });
    const signedRes = resolver.resolve({
      artifact_id: 'art_adv02',
      relative_path: 'clip.mp4',
      logical_uri: 'https://storage.googleapis.com/bucket/clip.mp4?X-Amz-Signature=deadbeef1234',
      sha256: fileSha,
    });
    assert.equal(signedRes.ok, false);
    assert.equal(signedRes.verdict, 'BLOCKED');
    assert.equal(signedRes.exit_code, 4);
    assert.equal(signedRes.code, 'ARTIFACT_SIGNED_URL_FORBIDDEN');
  });

  test('REDTEAM-QA-04 (R2-CRIT-02): CLI release-check rejects untrusted JSON self-asserted human caller_identity / trustedAuthContext / bad HMAC proof across BOTH quality/cli.mjs & cli.mjs', () => {
    const masterSha = sha256Hex('master_r2_crit02_forged');
    const takeSha = sha256Hex('take_r2_crit02');
    const edlHash = sha256Hex('edl_r2_crit02');

    const makeEvilPayload = (callerType, sessionId) => ({
      episodeManifest: {
        series_id: 'BRUNO_AND_THE_PIPS',
        episode_id: 'BRUNO_EP01',
        manifest_revision: 1,
        edl_hash: edlHash,
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_id: 'art_shot001_tk01',
            artifact_sha256: takeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_take_r2',
          },
        ],
      },
      masterArtifact: {
        artifact_id: 'art_master_r2',
        sha256: masterSha,
        byte_size: 654321,
        logical_uri: 'artifact://episodes/BRUNO_EP01/master/r2.mp4',
      },
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy),
      trustedAuthContext: { type: callerType, verified: true, session_id: sessionId },
      approvals: [
        {
          approval_id: 'apr_evil_inline_spoof',
          scope: 'master',
          actor_type: 'human',
          actor_id: 'tony_pham',
          auth_source: 'authenticated_human_session',
          auth_token_verified: true,
          session_id: sessionId,
          caller_identity: { type: callerType, verified: true, session_id: sessionId },
          decision: 'APPROVED',
          subject_hash: masterSha,
          policy_version: pilotPolicyLoaded.policy_version,
          expires_at: '2030-01-01T00:00:00Z',
        },
      ],
    });

    const evilHumanPath = path.join(tmpDir, 'evil_r2_crit02_human.json');
    const evilSessPath = path.join(tmpDir, 'evil_r2_crit02_human_session.json');
    fs.writeFileSync(evilHumanPath, JSON.stringify(makeEvilPayload('human', 'forged_cli_sess'), null, 2), 'utf8');
    fs.writeFileSync(evilSessPath, JSON.stringify(makeEvilPayload('human_session', 'forged_cli_sess_2'), null, 2), 'utf8');

    const cleanEnv = { ...process.env };
    delete cleanEnv.FILM_HUMAN_AUTH_HMAC_SECRET;

    const assertForgedRejected = (label, procRes) => {
      assert.equal(procRes.status, 2, `${label}: expected exit 2, got ${procRes.status}: ${procRes.stdout} ${procRes.stderr}`);
      const parsed = JSON.parse(procRes.stdout);
      assert.equal(parsed.verdict, 'FAIL', `${label}: expected verdict FAIL`);
      assert.equal(parsed.release_manifest, null, `${label}: release_manifest MUST be null on forged approval`);
      assert.ok(
        Array.isArray(parsed.reason_codes) && parsed.reason_codes.includes('FORGED_HUMAN_APPROVAL'),
        `${label}: expected FORGED_HUMAN_APPROVAL in ${JSON.stringify(parsed.reason_codes)}`
      );
    };

    // 1. Both quality/cli.mjs & unified cli.mjs reject inline forged caller_identity (type: 'human' & 'human_session') + injected trustedAuthContext with NO out-of-band proof
    for (const [cliName, cliPath] of [['quality/cli.mjs', QUALITY_CLI], ['cli.mjs', FILM_CORE_CLI]]) {
      for (const [caseName, inputFile] of [['type=human', evilHumanPath], ['type=human_session', evilSessPath]]) {
        const res = spawnSync(
          process.execPath,
          [cliPath, 'release-check', '--input', inputFile, '--policy', POLICY_PATH],
          { encoding: 'utf8', windowsHide: true, env: cleanEnv }
        );
        assertForgedRejected(`${cliName} (${caseName}, no proof)`, res);
      }

      // 2. Bad HMAC proof MUST ALSO fail closed with exit 2 / FORGED_HUMAN_APPROVAL
      const badProof = `forged_cli_sess.${'0'.repeat(64)}`;
      const badHmacRes = spawnSync(
        process.execPath,
        [cliPath, 'release-check', '--input', evilHumanPath, '--policy', POLICY_PATH, '--auth-session-proof', badProof],
        {
          encoding: 'utf8',
          windowsHide: true,
          env: { ...cleanEnv, FILM_HUMAN_AUTH_HMAC_SECRET: 'real_server_secret_at_least_16_chars' },
        }
      );
      assertForgedRejected(`${cliName} (bad HMAC proof)`, badHmacRes);
    }
  });
});
