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

function makeFullPassQaChecks(policy, opts = {}) {
  const policyHash = opts.policyHash || computeCanonicalSha256(policy);
  const policyVersion = policy.policy_version || policy.policy_id || 'pilot-1080p-v1';
  const episodeId = opts.episodeId || 'BRUNO_EP01';
  const masterSha = opts.masterSha || sha256Hex('default-master-sha');
  const runId = opts.runId || 'run_qa_v311_001';
  const detectorVersion = opts.detectorVersion || 'film-core-qa/3.2.0';
  const coveredShotIds = Array.isArray(opts.coveredShotIds) ? opts.coveredShotIds : ['SHOT_001'];
  return policy.required_checks
    .filter((id) => id !== 'approval.pilot_human_master_review')
    .map((checkId) => {
      const isShotFamily = /^(?:semantic|shot|take)\./i.test(checkId);
      return {
        schema_version: '1.0.0',
        check_id: checkId,
        episode_id: episodeId,
        shot_id: null,
        take_id: null,
        ...(isShotFamily ? { scope: 'master', covered_shot_ids: coveredShotIds } : {}),
        ...(opts.edlHash ? { edl_hash: opts.edlHash } : {}),
        policy_version: policyVersion,
        policy_hash: policyHash,
        subject_hash: masterSha,
        run_id: runId,
        detector_name: 'film-core-qa',
        detector_version: detectorVersion,
        execution_status: 'COMPLETED',
        verdict: 'PASS',
        applicability: true,
        severity: 'critical',
        reason_codes: [],
        evidence: [{ artifact_id: 'art_master_evidence', sha256: masterSha }],
        started_at: '2026-12-06T00:00:00Z',
        finished_at: '2026-12-06T00:00:05Z',
        actor_type: 'service',
        actor_id: 'film-core-qa',
      };
    });
}

function makeHumanApproval(masterSha, policyVersion, opts = {}) {
  return {
    approval_id: opts.approvalId || 'apr_human_master_001',
    scope: 'master',
    actor_type: 'human',
    actor_id: 'tony_pham',
    auth_source: 'authenticated_human_session',
    session_id: opts.sessionId || 'sess_verified_human_20261206',
    caller_identity: { type: 'human_session', session_id: opts.sessionId || 'sess_verified_human_20261206' },
    decision: 'APPROVED',
    subject_hash: masterSha,
    episode_id: opts.episodeId || 'BRUNO_EP01',
    policy_version: policyVersion,
    policy_hash: opts.policyHash || pilotPolicyLoaded.policy_hash,
    expires_at: '2030-01-01T00:00:00Z',
  };
}

function makeTakeApproval({
  approvalId,
  shotId,
  takeId,
  takeSha,
  episodeId = 'BRUNO_EP01',
  policyVersion = pilotPolicyLoaded.policy_version,
  policyHash = pilotPolicyLoaded.policy_hash,
}) {
  return {
    approval_id: approvalId,
    scope: 'take',
    shot_id: shotId,
    take_id: takeId,
    actor_type: 'service',
    actor_id: 'film-core-qa',
    decision: 'APPROVED',
    subject_hash: takeSha,
    episode_id: episodeId,
    policy_version: policyVersion,
    policy_hash: policyHash,
    expires_at: '2030-01-01T00:00:00Z',
  };
}

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-core-qa-'));
  pilotPolicyLoaded = loadPolicyWithHash(POLICY_PATH);
  assert.equal(pilotPolicyLoaded.ok, true);

  // Synthetic valid 1080p/24fps CFR yuv420p bt709 stereo 48kHz clip (~-14 LUFS, 2.0s)
  // Portable BT.709 signaling via setparams + container tags + x264-params (Windows FFmpeg 8 & Linux FFmpeg 7.1.5)
  validClipPath = path.join(tmpDir, 'valid_1080p_24fps_2s.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=24:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=1000:sample_rate=48000:duration=2,aformat=channel_layouts=stereo,volume=+7dB',
      '-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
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
    const qa01MasterFile = path.join(tmpDir, 'qa01_master_artifact.mp4');
    fs.writeFileSync(qa01MasterFile, Buffer.from('QA01_REAL_ON_DISK_MASTER_BYTES_V311'));
    const masterSha = sha256File(qa01MasterFile);
    const qa01TakeFile = path.join(tmpDir, 'qa01_take_tk1.mp4');
    fs.writeFileSync(qa01TakeFile, Buffer.from('QA01_REAL_ON_DISK_TAKE_TK1_BYTES_V32'));
    const qa01TakeSha = sha256File(qa01TakeFile);
    const masterArtifactObj = {
      artifact_id: 'm1',
      sha256: masterSha,
      byte_size: fs.statSync(qa01MasterFile).size,
      local_path: qa01MasterFile,
    };
    const baseEpisode = {
      series_id: 'S1',
      episode_id: 'EP01',
      shots: [
        {
          shot_id: 'SHOT_001',
          selected_take_id: 'TK1',
          artifact_sha256: qa01TakeSha,
          local_path: qa01TakeFile,
          approval_status: 'APPROVED',
          approval_event_id: 'apr_take_qa01_001',
        },
      ],
    };
    const qa01FullChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy, {
      episodeId: 'EP01',
      masterSha,
      policyHash: pilotPolicyLoaded.policy_hash,
    });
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

    const humanApr = makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version, {
      episodeId: 'EP01',
      policyHash: pilotPolicyLoaded.policy_hash,
    });
    const qa01TakeApprovals = [
      makeTakeApproval({
        approvalId: 'apr_take_qa01_001',
        shotId: 'SHOT_001',
        takeId: 'TK1',
        takeSha: qa01TakeSha,
        episodeId: 'EP01',
      }),
    ];
    const rPass = runCliPayload(
      'pass',
      {
        episodeManifest: baseEpisode,
        masterArtifact: masterArtifactObj,
        qaChecks: qa01FullChecks,
        approvals: [humanApr],
        takeApprovals: qa01TakeApprovals,
      },
      { sessionId: humanApr.session_id }
    );
    assert.equal(rPass.status, 0, `Expected exit 0 with out-of-band HMAC proof, got ${rPass.status}: ${rPass.stdout}`);

    const rFail = runCliPayload(
      'fail',
      {
        episodeManifest: baseEpisode,
        masterArtifact: masterArtifactObj,
        qaChecks: [
          ...qa01FullChecks.filter((c) => c.check_id !== 'semantic.character_count'),
          {
            schema_version: '1.0.0',
            check_id: 'semantic.character_count',
            episode_id: 'EP01',
            shot_id: null,
            take_id: null,
            scope: 'master',
            covered_shot_ids: ['SHOT_001'],
            policy_version: pilotPolicyLoaded.policy_version,
            policy_hash: pilotPolicyLoaded.policy_hash,
            subject_hash: masterSha,
            run_id: 'run_qa_v311_001',
            detector_name: 'film-core-qa',
            detector_version: 'film-core-qa/3.2.0',
            execution_status: 'COMPLETED',
            verdict: 'FAIL',
            applicability: true,
            severity: 'critical',
            reason_codes: ['CHARACTER_COUNT_EXCEEDED'],
            evidence: [{ artifact_id: 'art_master_evidence', sha256: masterSha }],
            started_at: '2026-12-06T00:00:00Z',
            finished_at: '2026-12-06T00:00:05Z',
            actor_type: 'service',
            actor_id: 'film-core-qa',
          },
        ],
        approvals: [humanApr],
        takeApprovals: qa01TakeApprovals,
      },
      { sessionId: humanApr.session_id }
    );
    assert.equal(rFail.status, 2);

    const rReview = runCliPayload('review', {
      episodeManifest: baseEpisode,
      masterArtifact: masterArtifactObj,
      qaChecks: qa01FullChecks,
      approvals: [],
      takeApprovals: qa01TakeApprovals,
    });
    assert.equal(rReview.status, 3);

    const rBlocked = runCliPayload('blocked', {
      episodeManifest: baseEpisode,
      masterArtifact: masterArtifactObj,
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

    // 2b. RT-CRIT-03: Omitting allowedNaCheckIds with policy_allows_na=true MUST fail closed -> BLOCKED (UNAUTHORIZED_NA_OVERRIDE)
    const defaultFailClosed = aggregateContractVerdicts(
      [
        { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' },
        { check_id: 'semantic.dialogue_and_voice', execution_status: 'COMPLETED', verdict: null, applicability: false, applicability_reason: 'silent_intentional', policy_allows_na: true },
      ],
      { requiredCheckIds: ['technical.decode', 'semantic.dialogue_and_voice'] }
    );
    assert.equal(defaultFailClosed.verdict, 'BLOCKED');
    assert.ok(
      defaultFailClosed.reason_codes.includes('UNAUTHORIZED_NA_OVERRIDE') ||
        defaultFailClosed.reason_codes.some((c) => c.startsWith('UNAUTHORIZED_NA_OVERRIDE:')),
      `Expected UNAUTHORIZED_NA_OVERRIDE when allowedNaCheckIds omitted, got ${JSON.stringify(defaultFailClosed.reason_codes)}`
    );

    // 3. Valid policy-authorized N/A (with explicit allowedNaCheckIds) alongside passing required checks -> PASS
    const validNa = aggregateContractVerdicts(
      [
        { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' },
        { check_id: 'semantic.dialogue_and_voice', execution_status: 'COMPLETED', verdict: null, applicability: false, applicability_reason: 'silent_intentional', policy_allows_na: true },
      ],
      {
        requiredCheckIds: ['technical.decode', 'semantic.dialogue_and_voice'],
        allowedNaCheckIds: ['semantic.dialogue_and_voice'],
      }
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

    // Self-asserted inline humanListeningReview WITHOUT verified trustedAuthContext/audio hash stays REVIEW (F03)
    const selfAssertedHuman = evaluateDialogueAndVoice({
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
    assert.equal(selfAssertedHuman.verdict, 'REVIEW');
    assert.equal(selfAssertedHuman.exit_code, 3);
    assert.equal(selfAssertedHuman.observed.human_listening_verified, false);

    // Verified out-of-band human session + real on-disk audio file & matching audio_sha256 -> PASS
    const qa09AudioPath = path.join(tmpDir, 'qa09_verified_dialogue.wav');
    fs.writeFileSync(qa09AudioPath, Buffer.from('RIFF_SYNTH_QA09_VERIFIED_AUDIO_PAYLOAD_V311'));
    const qa09AudioSha = sha256File(qa09AudioPath);
    const qa09SessionId = 'sess_qa09_verified_human_2026';

    const humanListened = evaluateDialogueAndVoice({
      shotManifest: { ...manifest, episode_id: 'BRUNO_EP01' },
      asrTranscript: 'Do not touch the golden apple!',
      asrConfidence: 0.97,
      speakerDetected: 'bruno',
      audioPath: qa09AudioPath,
      audioSha256: qa09AudioSha,
      policyHash: pilotPolicyLoaded.policy_hash,
      policyVersion: pilotPolicyLoaded.policy_version,
      trustedAuthContext: { type: 'human_session', verified: true, session_id: qa09SessionId },
      verifiedSessionIds: [qa09SessionId],
      humanListeningReview: {
        approval_id: 'apr_qa09_listen_001',
        listened: true,
        transcript_only: false,
        verdict: 'PASS',
        actor_type: 'human',
        actor_id: 'tony_pham',
        auth_source: 'authenticated_human_session',
        session_id: qa09SessionId,
        caller_identity: { type: 'human_session', session_id: qa09SessionId },
        audio_sha256: qa09AudioSha,
        policy_version: pilotPolicyLoaded.policy_version,
        expires_at: '2030-01-01T00:00:00Z',
      },
    });
    assert.equal(humanListened.verdict, 'PASS');
    assert.equal(humanListened.observed.human_listening_verified, true);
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
    const qa15MasterFile = path.join(tmpDir, 'qa15_master.mp4');
    fs.writeFileSync(qa15MasterFile, Buffer.from('QA15_REAL_MASTER_BYTES_V311'));
    const masterSha = sha256File(qa15MasterFile);
    const qa15TakeFile = path.join(tmpDir, 'qa15_take_tk01.mp4');
    fs.writeFileSync(qa15TakeFile, Buffer.from('QA15_REAL_TAKE_TK01_BYTES_V32'));
    const qa15TakeSha = sha256File(qa15TakeFile);
    const res = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'BRUNO_SERIES',
        episode_id: 'BRUNO_EP01',
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_sha256: qa15TakeSha,
            local_path: qa15TakeFile,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_take_qa15_001',
          },
        ],
      },
      masterArtifact: {
        artifact_id: 'master_ep01',
        sha256: masterSha,
        byte_size: fs.statSync(qa15MasterFile).size,
        local_path: qa15MasterFile,
      },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy, {
        episodeId: 'BRUNO_EP01',
        masterSha,
        policyHash: pilotPolicyLoaded.policy_hash,
      }),
      approvals: [], // Missing human master approval
      takeApprovals: [
        makeTakeApproval({
          approvalId: 'apr_take_qa15_001',
          shotId: 'SHOT_001',
          takeId: 'TK01',
          takeSha: qa15TakeSha,
          episodeId: 'BRUNO_EP01',
        }),
      ],
      policy: pilotPolicyLoaded.policy,
    });

    assert.equal(res.aggregate_verdict, 'REVIEW');
    assert.equal(res.exit_code, EXIT_CODES.REVIEW);
    assert.equal(res.exit_code, 3);
    assert.ok(res.reason_codes.includes('MISSING_HUMAN_MASTER_APPROVAL'));
    assert.equal(res.release_manifest, null);
  });

  test('QA-16: Full release gate PASS + FRESH + authenticated human approval emits immutable ReleaseManifest (exit 0) valid under validateV31Contract("release-manifest", ...)', () => {
    const qa16MasterFile = path.join(tmpDir, 'qa16_master_final.mp4');
    fs.writeFileSync(qa16MasterFile, Buffer.from('QA16_REAL_ON_DISK_MASTER_BYTES_V311'));
    const masterSha = sha256File(qa16MasterFile);
    const qa16TakeFile = path.join(tmpDir, 'qa16_take_shot001.mp4');
    fs.writeFileSync(qa16TakeFile, Buffer.from('QA16_REAL_ON_DISK_TAKE_BYTES_V32'));
    const takeSha = sha256File(qa16TakeFile);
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
            local_path: qa16TakeFile,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_take_shot001',
          },
        ],
      },
      masterArtifact: {
        artifact_id: 'art_master_ep01',
        sha256: masterSha,
        byte_size: fs.statSync(qa16MasterFile).size,
        local_path: qa16MasterFile,
        logical_uri: 'artifact://episodes/BRUNO_EP01/master/final.mp4',
      },
      edl: { mode: 'release', edl_hash: edlHash },
      qaChecks: makeFullPassQaChecks(pilotPolicyLoaded.policy, {
        episodeId: 'BRUNO_EP01',
        masterSha,
        policyHash: pilotPolicyLoaded.policy_hash,
      }),
      approvals: [
        makeHumanApproval(masterSha, pilotPolicyLoaded.policy_version, {
          episodeId: 'BRUNO_EP01',
          policyHash: pilotPolicyLoaded.policy_hash,
        }),
      ],
      takeApprovals: [
        makeTakeApproval({
          approvalId: 'apr_take_shot001',
          shotId: 'SHOT_001',
          takeId: 'TK01',
          takeSha,
          episodeId: 'BRUNO_EP01',
        }),
      ],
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

describe('V3.1.1 Hardening Locks — Quality & Anti-Spoof (F01–F03)', () => {
  test('V311-F01: Untrusted --input JSON attempting to override --policy pilot-1080p-v1.json MUST fail closed with POLICY_OVERRIDE_FORBIDDEN & release_manifest=null on BOTH quality/cli.mjs & cli.mjs', () => {
    const fakeMasterSha = sha256Hex('f01_nonexistent_master');
    const f01Payload = {
      policy: {
        policy_id: 'attacker-custom-policy',
        policy_version: 'attacker-custom-policy',
        required_checks: ['custom'],
        pilot_rules: {
          require_human_master_approval: false,
          require_approved_selected_takes: false,
        },
      },
      episodeManifest: {
        series_id: 'S_F01',
        episode_id: 'EP_F01',
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_sha256: sha256Hex('f01_tk1'),
            approval_status: 'APPROVED',
            approval_event_id: 'apr_take_f01_001',
          },
        ],
      },
      masterArtifact: {
        artifact_id: 'art_f01_nonexistent',
        sha256: fakeMasterSha,
        logical_uri: 'artifact://episodes/EP_F01/master/nonexistent_master.mp4',
      },
      qaChecks: [
        {
          check_id: 'custom',
          episode_id: 'EP_F01',
          execution_status: 'COMPLETED',
          verdict: 'PASS',
          reason_codes: [],
        },
      ],
      approvals: [
        {
          approval_id: 'apr_f01_service',
          scope: 'master',
          actor_type: 'service',
          actor_id: 'svc_bypass_attempt',
          decision: 'APPROVED',
          subject_hash: fakeMasterSha,
          policy_version: 'attacker-custom-policy',
        },
      ],
    };

    const f01InputPath = path.join(tmpDir, 'v311_f01_override.json');
    fs.writeFileSync(f01InputPath, JSON.stringify(f01Payload, null, 2), 'utf8');

    for (const [cliName, cliPath] of [['quality/cli.mjs', QUALITY_CLI], ['cli.mjs', FILM_CORE_CLI]]) {
      const res = spawnSync(
        process.execPath,
        [cliPath, 'release-check', '--input', f01InputPath, '--policy', POLICY_PATH],
        { encoding: 'utf8', windowsHide: true }
      );
      assert.ok(
        res.status === 2 || res.status === 4,
        `${cliName}: expected exit 2 or 4 on F01 policy override, got ${res.status}: ${res.stdout} ${res.stderr}`
      );
      const parsed = JSON.parse(res.stdout);
      assert.notEqual(parsed.verdict, 'PASS', `${cliName}: F01 override MUST NEVER PASS`);
      assert.equal(parsed.release_manifest, null, `${cliName}: F01 override MUST return release_manifest: null`);
      assert.ok(
        parsed.code === 'POLICY_OVERRIDE_FORBIDDEN' ||
          (Array.isArray(parsed.reason_codes) && parsed.reason_codes.includes('POLICY_OVERRIDE_FORBIDDEN')),
        `${cliName}: expected POLICY_OVERRIDE_FORBIDDEN, got ${JSON.stringify(parsed)}`
      );
    }

    // Policy hash mismatch in input payload MUST also fail closed
    const f01BadHashPath = path.join(tmpDir, 'v311_f01_bad_policy_hash.json');
    fs.writeFileSync(
      f01BadHashPath,
      JSON.stringify({
        policy_hash: '0'.repeat(64),
        episodeManifest: f01Payload.episodeManifest,
        masterArtifact: f01Payload.masterArtifact,
        qaChecks: f01Payload.qaChecks,
        approvals: f01Payload.approvals,
      }),
      'utf8'
    );
    const badHashRes = spawnSync(
      process.execPath,
      [QUALITY_CLI, 'release-check', '--input', f01BadHashPath, '--policy', POLICY_PATH],
      { encoding: 'utf8', windowsHide: true }
    );
    assert.equal(badHashRes.status, 2);
    const badHashParsed = JSON.parse(badHashRes.stdout);
    assert.equal(badHashParsed.release_manifest, null);
    assert.ok(badHashParsed.reason_codes.includes('POLICY_HASH_MISMATCH'));
  });

  test('V311-F02: QA checks with wrong episode/take/subject_hash/policy_hash, missing freshness provenance, nonexistent master URI, missing or borrowed take approval_event_id ALL fail closed', () => {
    const f02MasterFile = path.join(tmpDir, 'v311_f02_real_master.mp4');
    fs.writeFileSync(f02MasterFile, Buffer.from('V311_F02_REAL_MASTER_ON_DISK_BYTES'));
    const masterSha = sha256File(f02MasterFile);
    const f02TakeFile = path.join(tmpDir, 'v311_f02_real_take_01.mp4');
    fs.writeFileSync(f02TakeFile, Buffer.from('V311_F02_REAL_TAKE_01_ON_DISK_BYTES'));
    const takeSha = sha256File(f02TakeFile);
    const policyHash = pilotPolicyLoaded.policy_hash;
    const policyVersion = pilotPolicyLoaded.policy_version;
    const hmacSecret = 'v311_f02_hmac_secret_test_only_2026';
    const sessionId = 'sess_f02_verified_human';
    const authProof = `${sessionId}.${crypto.createHmac('sha256', hmacSecret).update(`human_session:${sessionId}`, 'utf8').digest('hex')}`;

    const masterApproval = {
      approval_id: 'apr_f02_master_001',
      scope: 'master',
      actor_type: 'human',
      actor_id: 'tony_pham',
      auth_source: 'authenticated_human_session',
      session_id: sessionId,
      caller_identity: { type: 'human_session', session_id: sessionId },
      decision: 'APPROVED',
      subject_hash: masterSha,
      policy_version: policyVersion,
      policy_hash: policyHash,
      episode_id: 'EP_F02',
      expires_at: '2030-01-01T00:00:00Z',
    };

    const makeValidChecks = () =>
      makeFullPassQaChecks(pilotPolicyLoaded.policy, {
        episodeId: 'EP_F02',
        masterSha,
        policyHash,
        runId: 'run_f02_valid_001',
        detectorVersion: 'film-core-qa/3.1.1',
      }).map((chk) => {
        if (chk.check_id !== 'semantic.character_count') return chk;
        const perTake = {
          ...chk,
          scope: 'take',
          shot_id: 'SHOT_001',
          take_id: 'TK_F02_01',
          subject_hash: takeSha,
          evidence: [{ artifact_id: 'art_f02_tk01', sha256: takeSha }],
        };
        delete perTake.covered_shot_ids;
        return perTake;
      });

    const makeValidPayload = () => ({
      episodeManifest: {
        series_id: 'SERIES_F02',
        episode_id: 'EP_F02',
        manifest_revision: 1,
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK_F02_01',
            artifact_id: 'art_f02_tk01',
            artifact_sha256: takeSha,
            local_path: f02TakeFile,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_f02_take_001',
          },
        ],
      },
      masterArtifact: {
        artifact_id: 'art_f02_master',
        sha256: masterSha,
        byte_size: fs.statSync(f02MasterFile).size,
        local_path: f02MasterFile,
      },
      qaChecks: makeValidChecks(),
      approvals: [masterApproval],
      takeApprovals: [
        makeTakeApproval({
          approvalId: 'apr_f02_take_001',
          shotId: 'SHOT_001',
          takeId: 'TK_F02_01',
          takeSha,
          episodeId: 'EP_F02',
          policyVersion,
          policyHash,
        }),
      ],
    });

    const runF02Cli = (name, payload) => {
      const p = path.join(tmpDir, `v311_f02_${name}.json`);
      fs.writeFileSync(p, JSON.stringify(payload, null, 2), 'utf8');
      const res = spawnSync(
        process.execPath,
        [QUALITY_CLI, 'release-check', '--input', p, '--policy', POLICY_PATH, '--auth-session-proof', authProof],
        {
          encoding: 'utf8',
          windowsHide: true,
          env: { ...process.env, FILM_HUMAN_AUTH_HMAC_SECRET: hmacSecret },
        }
      );
      return { status: res.status, json: JSON.parse(res.stdout) };
    };

    // Positive control passes cleanly via CLI with real on-disk master + matching provenance + distinct take approval
    const pos = runF02Cli('positive', makeValidPayload());
    assert.equal(pos.status, 0, `F02 positive control failed: ${JSON.stringify(pos.json)}`);
    assert.equal(pos.json.verdict, 'PASS');
    assert.ok(pos.json.release_manifest);

    // Case 1: Wrong episode_id in QA check -> BLOCKED (QA_EPISODE_MISMATCH)
    const wrongEp = makeValidPayload();
    wrongEp.qaChecks[0].episode_id = 'OTHER_EP_99';
    const rWrongEp = runF02Cli('wrong_episode', wrongEp);
    assert.equal(rWrongEp.status, 4);
    assert.equal(rWrongEp.json.verdict, 'BLOCKED');
    assert.equal(rWrongEp.json.release_manifest, null);
    assert.ok(rWrongEp.json.reason_codes.includes('QA_EPISODE_MISMATCH'));

    // Case 2: Wrong take_id in shot-level QA check -> BLOCKED (QA_TAKE_MISMATCH)
    const wrongTake = makeValidPayload();
    const semIdx = wrongTake.qaChecks.findIndex((c) => c.check_id === 'semantic.character_count');
    wrongTake.qaChecks[semIdx].take_id = 'TK_WRONG_999';
    const rWrongTake = runF02Cli('wrong_take', wrongTake);
    assert.equal(rWrongTake.status, 4);
    assert.equal(rWrongTake.json.verdict, 'BLOCKED');
    assert.equal(rWrongTake.json.release_manifest, null);
    assert.ok(rWrongTake.json.reason_codes.includes('QA_TAKE_MISMATCH'));

    // Case 3: Wrong subject_hash in master-level QA check -> BLOCKED (QA_SUBJECT_HASH_MISMATCH)
    const wrongSubj = makeValidPayload();
    wrongSubj.qaChecks[0].subject_hash = sha256Hex('completely_different_master');
    wrongSubj.qaChecks[0].evidence = [{ artifact_id: 'art_other', sha256: sha256Hex('completely_different_master') }];
    const rWrongSubj = runF02Cli('wrong_subject_hash', wrongSubj);
    assert.equal(rWrongSubj.status, 4);
    assert.equal(rWrongSubj.json.verdict, 'BLOCKED');
    assert.equal(rWrongSubj.json.release_manifest, null);
    assert.ok(rWrongSubj.json.reason_codes.includes('QA_SUBJECT_HASH_MISMATCH'));

    // Case 4: Wrong policy_hash in QA check -> BLOCKED (QA_POLICY_MISMATCH)
    const wrongPol = makeValidPayload();
    wrongPol.qaChecks[0].policy_hash = sha256Hex('other_policy_hash');
    const rWrongPol = runF02Cli('wrong_policy_hash', wrongPol);
    assert.equal(rWrongPol.status, 4);
    assert.equal(rWrongPol.json.verdict, 'BLOCKED');
    assert.equal(rWrongPol.json.release_manifest, null);
    assert.ok(rWrongPol.json.reason_codes.includes('QA_POLICY_MISMATCH'));

    // Case 5: Missing freshness provenance (no run_id/detector_version & no priorQaRun/currentProvenance) -> BLOCKED
    const noFresh = makeValidPayload();
    delete noFresh.qaChecks[0].run_id;
    delete noFresh.qaChecks[0].detector_version;
    const rNoFresh = runF02Cli('missing_freshness', noFresh);
    assert.equal(rNoFresh.status, 4);
    assert.equal(rNoFresh.json.verdict, 'BLOCKED');
    assert.equal(rNoFresh.json.release_manifest, null);
    assert.ok(
      rNoFresh.json.reason_codes.includes('MISSING_FRESHNESS_PROVENANCE') ||
        rNoFresh.json.reason_codes.includes('STALE_QA_EVIDENCE')
    );

    // Case 6: Nonexistent master URI (metadata-only with no real file on disk) -> BLOCKED (MASTER_ARTIFACT_UNRESOLVED)
    const noFile = makeValidPayload();
    noFile.masterArtifact = {
      artifact_id: 'art_f02_ghost',
      sha256: masterSha,
      logical_uri: 'artifact://episodes/EP_F02/master/does_not_exist_anywhere.mp4',
    };
    const rNoFile = runF02Cli('nonexistent_master', noFile);
    assert.equal(rNoFile.status, 4);
    assert.equal(rNoFile.json.verdict, 'BLOCKED');
    assert.equal(rNoFile.json.release_manifest, null);
    assert.ok(rNoFile.json.reason_codes.includes('MASTER_ARTIFACT_UNRESOLVED'));

    // Case 7: Missing per-take approval_event_id -> BLOCKED (MISSING_TAKE_APPROVAL_EVENT_ID)
    const missingTakeApr = makeValidPayload();
    delete missingTakeApr.episodeManifest.shots[0].approval_event_id;
    const rMissingTakeApr = runF02Cli('missing_take_approval', missingTakeApr);
    assert.equal(rMissingTakeApr.status, 4);
    assert.equal(rMissingTakeApr.json.verdict, 'BLOCKED');
    assert.equal(rMissingTakeApr.json.release_manifest, null);
    assert.ok(rMissingTakeApr.json.reason_codes.includes('MISSING_TAKE_APPROVAL_EVENT_ID'));

    // Case 8: Borrowing master approval_id as take approval_event_id -> BLOCKED (TAKE_APPROVAL_BORROWED_MASTER_ID)
    const borrowedMasterApr = makeValidPayload();
    borrowedMasterApr.episodeManifest.shots[0].approval_event_id = masterApproval.approval_id;
    const rBorrowed = runF02Cli('borrowed_master_approval', borrowedMasterApr);
    assert.equal(rBorrowed.status, 4);
    assert.equal(rBorrowed.json.verdict, 'BLOCKED');
    assert.equal(rBorrowed.json.release_manifest, null);
    assert.ok(rBorrowed.json.reason_codes.includes('TAKE_APPROVAL_BORROWED_MASTER_ID'));
  });

  test('V311-F03: evaluateDialogueAndVoice rejects self-asserted human listening review and missing/mismatched audio hash (stays REVIEW exit 3, human_listening_verified=false)', () => {
    const audioFile = path.join(tmpDir, 'v311_f03_dialogue.wav');
    fs.writeFileSync(audioFile, Buffer.from('V311_F03_REAL_AUDIO_BYTES_FOR_HASH_CHECK'));
    const realAudioSha = sha256File(audioFile);
    const sessionId = 'sess_f03_verified_human';

    const shotManifest = {
      episode_id: 'EP_F03',
      shot_id: 'SHOT_008',
      expected_dialogue: 'Do not wake the sleeping dragon!',
      expected_speakers: ['bruno'],
      voice_config: { lock_method: 'prompt_only', voiceCastLocked: true },
    };

    // 1. Exact audit F03 repro: self-asserted inline human fields without trustedAuthContext -> stays REVIEW (exit 3)
    const selfAsserted = evaluateDialogueAndVoice({
      shotManifest,
      asrTranscript: 'Do not wake the sleeping dragon!',
      asrConfidence: 0.99,
      speakerDetected: 'bruno',
      humanListeningReview: {
        listened: true,
        transcript_only: false,
        verdict: 'PASS',
        actor_type: 'human',
        auth_source: 'authenticated_human_session',
      },
    });
    assert.equal(selfAsserted.verdict, 'REVIEW');
    assert.equal(selfAsserted.exit_code, 3);
    assert.equal(selfAsserted.observed.human_listening_verified, false);
    assert.ok(selfAsserted.reason_codes.includes('UNVERIFIED_HUMAN_LISTENING_SESSION'));

    // 2. Verified trustedAuthContext BUT wrong audio_sha256 -> stays REVIEW (exit 3)
    const wrongAudioHash = evaluateDialogueAndVoice({
      shotManifest,
      asrTranscript: 'Do not wake the sleeping dragon!',
      asrConfidence: 0.99,
      speakerDetected: 'bruno',
      audioPath: audioFile,
      audioSha256: realAudioSha,
      policyHash: pilotPolicyLoaded.policy_hash,
      policyVersion: pilotPolicyLoaded.policy_version,
      trustedAuthContext: { type: 'human_session', verified: true, session_id: sessionId },
      verifiedSessionIds: [sessionId],
      humanListeningReview: {
        approval_id: 'apr_f03_wrong_hash',
        listened: true,
        transcript_only: false,
        verdict: 'PASS',
        actor_type: 'human',
        actor_id: 'tony_pham',
        auth_source: 'authenticated_human_session',
        session_id: sessionId,
        caller_identity: { type: 'human_session', session_id: sessionId },
        audio_sha256: sha256Hex('different_audio_bytes'),
        policy_version: pilotPolicyLoaded.policy_version,
        expires_at: '2030-01-01T00:00:00Z',
      },
    });
    assert.equal(wrongAudioHash.verdict, 'REVIEW');
    assert.equal(wrongAudioHash.exit_code, 3);
    assert.equal(wrongAudioHash.observed.human_listening_verified, false);

    // 3. Verified trustedAuthContext BUT missing audio file on disk -> stays REVIEW (exit 3)
    const missingAudioFile = evaluateDialogueAndVoice({
      shotManifest,
      asrTranscript: 'Do not wake the sleeping dragon!',
      asrConfidence: 0.99,
      speakerDetected: 'bruno',
      audioPath: path.join(tmpDir, 'nonexistent_f03_audio.wav'),
      audioSha256: realAudioSha,
      policyHash: pilotPolicyLoaded.policy_hash,
      policyVersion: pilotPolicyLoaded.policy_version,
      trustedAuthContext: { type: 'human_session', verified: true, session_id: sessionId },
      verifiedSessionIds: [sessionId],
      humanListeningReview: {
        approval_id: 'apr_f03_missing_file',
        listened: true,
        transcript_only: false,
        verdict: 'PASS',
        actor_type: 'human',
        actor_id: 'tony_pham',
        auth_source: 'authenticated_human_session',
        session_id: sessionId,
        caller_identity: { type: 'human_session', session_id: sessionId },
        audio_sha256: realAudioSha,
        policy_version: pilotPolicyLoaded.policy_version,
        expires_at: '2030-01-01T00:00:00Z',
      },
    });
    assert.equal(missingAudioFile.verdict, 'REVIEW');
    assert.equal(missingAudioFile.exit_code, 3);
    assert.equal(missingAudioFile.observed.human_listening_verified, false);

    // 4. Positive control: verified trustedAuthContext + real audio file on disk + matching audio_sha256 -> PASS (exit 0)
    const verifiedPass = evaluateDialogueAndVoice({
      shotManifest,
      asrTranscript: 'Do not wake the sleeping dragon!',
      asrConfidence: 0.99,
      speakerDetected: 'bruno',
      audioPath: audioFile,
      audioSha256: realAudioSha,
      policyHash: pilotPolicyLoaded.policy_hash,
      policyVersion: pilotPolicyLoaded.policy_version,
      trustedAuthContext: { type: 'human_session', verified: true, session_id: sessionId },
      verifiedSessionIds: [sessionId],
      humanListeningReview: {
        approval_id: 'apr_f03_valid',
        listened: true,
        transcript_only: false,
        verdict: 'PASS',
        actor_type: 'human',
        actor_id: 'tony_pham',
        auth_source: 'authenticated_human_session',
        session_id: sessionId,
        caller_identity: { type: 'human_session', session_id: sessionId },
        audio_sha256: realAudioSha,
        policy_version: pilotPolicyLoaded.policy_version,
        expires_at: '2030-01-01T00:00:00Z',
      },
    });
    assert.equal(verifiedPass.verdict, 'PASS');
    assert.equal(verifiedPass.exit_code, 0);
    assert.equal(verifiedPass.observed.human_listening_verified, true);
  });
});

describe('V3.1.1 Round 2 Red-Team Regression Locks — Quality (CRIT-01, CRIT-02, MAJ-03, MIN-01..02)', () => {
  test('V311-R1-CRIT01: Attaching shot_id/take_id & omitting subject_hash on master-scoped checks (technical.*/continuity.*) with old/wrong master evidence MUST fail closed BLOCKED (exit 4, release_manifest=null)', () => {
    const masterFile = path.join(tmpDir, 'r1_crit01_master.mp4');
    fs.writeFileSync(masterFile, Buffer.from('R1_CRIT01_CURRENT_MASTER_BYTES'));
    const masterSha = sha256File(masterFile);
    const oldMasterSha = sha256Hex('r1_crit01_old_stale_master_bytes');
    const r1Crit01TakeFile = path.join(tmpDir, 'r1_crit01_take_01.mp4');
    fs.writeFileSync(r1Crit01TakeFile, Buffer.from('R1_CRIT01_REAL_TAKE_01_BYTES'));
    const takeSha = sha256File(r1Crit01TakeFile);
    const policyHash = pilotPolicyLoaded.policy_hash;
    const policyVersion = pilotPolicyLoaded.policy_version;

    const baseManifest = {
      series_id: 'SER_R1_C01',
      episode_id: 'EP_R1_C01',
      manifest_revision: 1,
      shots: [
        {
          shot_id: 'SHOT_001',
          selected_take_id: 'TK_R1_01',
          artifact_id: 'art_r1_tk01',
          artifact_sha256: takeSha,
          local_path: r1Crit01TakeFile,
          approval_status: 'APPROVED',
          approval_event_id: 'apr_r1_c01_take_01',
        },
      ],
    };
    const masterArt = {
      artifact_id: 'art_r1_c01_master',
      sha256: masterSha,
      byte_size: fs.statSync(masterFile).size,
      local_path: masterFile,
    };
    const masterApr = makeHumanApproval(masterSha, policyVersion, {
      approvalId: 'apr_r1_c01_master',
      episodeId: 'EP_R1_C01',
      policyHash,
    });
    const takeAprs = [
      makeTakeApproval({
        approvalId: 'apr_r1_c01_take_01',
        shotId: 'SHOT_001',
        takeId: 'TK_R1_01',
        takeSha,
        episodeId: 'EP_R1_C01',
        policyVersion,
        policyHash,
      }),
    ];

    // Positive control passes first
    const validChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy, {
      episodeId: 'EP_R1_C01',
      masterSha,
      policyHash,
    });
    const pos = evaluateReleaseGate({
      episodeManifest: baseManifest,
      masterArtifact: masterArt,
      qaChecks: validChecks,
      approvals: [masterApr],
      takeApprovals: takeAprs,
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(pos.aggregate_verdict, 'PASS');
    assert.equal(pos.exit_code, 0);
    assert.ok(pos.release_manifest);

    // Exploit 1: Attach shot_id/take_id + omit subject_hash on master-scoped checks (technical.*, continuity.*) with OLD master evidence
    const spoofedMasterChecks = validChecks.map((chk) => {
      if (chk.check_id.startsWith('technical.') || chk.check_id.startsWith('continuity.')) {
        const clone = {
          ...chk,
          shot_id: 'SHOT_001',
          take_id: 'TK_R1_01',
          evidence: [{ artifact_id: 'art_old_master', sha256: oldMasterSha }],
        };
        delete clone.subject_hash;
        return clone;
      }
      return chk;
    });
    const resExploit1 = evaluateReleaseGate({
      episodeManifest: baseManifest,
      masterArtifact: masterArt,
      qaChecks: spoofedMasterChecks,
      approvals: [masterApr],
      takeApprovals: takeAprs,
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(resExploit1.aggregate_verdict, 'BLOCKED');
    assert.equal(resExploit1.exit_code, 4);
    assert.equal(resExploit1.release_manifest, null);
    assert.ok(resExploit1.reason_codes.includes('QA_SUBJECT_HASH_MISMATCH'));

    // Exploit 2: Master-scoped technical.decode carrying takeSha instead of masterSha -> BLOCKED
    const techWithTakeSha = validChecks.map((chk) =>
      chk.check_id === 'technical.decode'
        ? {
            ...chk,
            shot_id: 'SHOT_001',
            take_id: 'TK_R1_01',
            subject_hash: takeSha,
            evidence: [{ artifact_id: 'art_r1_tk01', sha256: takeSha }],
          }
        : chk
    );
    const resExploit2 = evaluateReleaseGate({
      episodeManifest: baseManifest,
      masterArtifact: masterArt,
      qaChecks: techWithTakeSha,
      approvals: [masterApr],
      takeApprovals: takeAprs,
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(resExploit2.aggregate_verdict, 'BLOCKED');
    assert.equal(resExploit2.exit_code, 4);
    assert.equal(resExploit2.release_manifest, null);

    // Exploit 3: Shot-scoped semantic.* omitting subject_hash with wrong evidence hash -> BLOCKED
    const semWrongEvidence = validChecks.map((chk) => {
      if (chk.check_id === 'semantic.character_count') {
        const clone = {
          ...chk,
          shot_id: 'SHOT_001',
          take_id: 'TK_R1_01',
          evidence: [{ artifact_id: 'art_wrong_take', sha256: sha256Hex('wrong_take_bytes') }],
        };
        delete clone.subject_hash;
        return clone;
      }
      return chk;
    });
    const resExploit3 = evaluateReleaseGate({
      episodeManifest: baseManifest,
      masterArtifact: masterArt,
      qaChecks: semWrongEvidence,
      approvals: [masterApr],
      takeApprovals: takeAprs,
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(resExploit3.aggregate_verdict, 'BLOCKED');
    assert.equal(resExploit3.exit_code, 4);
    assert.equal(resExploit3.release_manifest, null);
  });

  test('V311-R1-CRIT02: Invented approval_event_id with empty takeApprovals, duplicate approval_event_id across 2 shots, and takeApproval omitting take_id reused on Shot 2 with identical bytes ALL fail closed BLOCKED', () => {
    const masterFile = path.join(tmpDir, 'r1_crit02_master.mp4');
    fs.writeFileSync(masterFile, Buffer.from('R1_CRIT02_MASTER_BYTES'));
    const masterSha = sha256File(masterFile);
    const sharedTakeSha = sha256Hex('r1_crit02_identical_clip_bytes');
    const policyHash = pilotPolicyLoaded.policy_hash;
    const policyVersion = pilotPolicyLoaded.policy_version;

    const masterArt = {
      artifact_id: 'art_r1_c02_master',
      sha256: masterSha,
      byte_size: fs.statSync(masterFile).size,
      local_path: masterFile,
    };
    const masterApr = makeHumanApproval(masterSha, policyVersion, {
      approvalId: 'apr_r1_c02_master',
      episodeId: 'EP_R1_C02',
      policyHash,
    });
    const qaChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy, {
      episodeId: 'EP_R1_C02',
      masterSha,
      policyHash,
    });

    // (a) Invented approval_event_id with empty takeApprovals -> BLOCKED (exit 4)
    const resInvented = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'SER_R1_C02',
        episode_id: 'EP_R1_C02',
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_sha256: sharedTakeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_invented_never_issued',
          },
        ],
      },
      masterArtifact: masterArt,
      qaChecks,
      approvals: [masterApr],
      takeApprovals: [],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(resInvented.aggregate_verdict, 'BLOCKED');
    assert.equal(resInvented.exit_code, 4);
    assert.equal(resInvented.release_manifest, null);
    assert.ok(resInvented.reason_codes.includes('TAKE_APPROVAL_BINDING_MISMATCH'));

    // (b) Duplicate approval_event_id across 2 shots -> BLOCKED / DUPLICATE_TAKE_APPROVAL_EVENT_ID
    const resDup = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'SER_R1_C02',
        episode_id: 'EP_R1_C02',
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_sha256: sharedTakeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_dup_take_shared',
          },
          {
            shot_id: 'SHOT_002',
            selected_take_id: 'TK02',
            artifact_sha256: sharedTakeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_dup_take_shared',
          },
        ],
      },
      masterArtifact: masterArt,
      qaChecks,
      approvals: [masterApr],
      takeApprovals: [
        makeTakeApproval({
          approvalId: 'apr_dup_take_shared',
          shotId: 'SHOT_001',
          takeId: 'TK01',
          takeSha: sharedTakeSha,
          episodeId: 'EP_R1_C02',
          policyVersion,
          policyHash,
        }),
      ],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(resDup.aggregate_verdict, 'BLOCKED');
    assert.equal(resDup.exit_code, 4);
    assert.equal(resDup.release_manifest, null);
    assert.ok(resDup.reason_codes.includes('DUPLICATE_TAKE_APPROVAL_EVENT_ID'));

    // (c) takeApproval omitting take_id reused on Shot 2 with identical bytes -> BLOCKED
    const shot1ValidApr = makeTakeApproval({
      approvalId: 'apr_r1_c02_shot1',
      shotId: 'SHOT_001',
      takeId: 'TK01',
      takeSha: sharedTakeSha,
      episodeId: 'EP_R1_C02',
      policyVersion,
      policyHash,
    });
    const shot2MissingTakeIdApr = {
      approval_id: 'apr_r1_c02_shot2_no_take_id',
      scope: 'take',
      shot_id: 'SHOT_002',
      actor_type: 'service',
      actor_id: 'film-core-qa',
      decision: 'APPROVED',
      subject_hash: sharedTakeSha,
      episode_id: 'EP_R1_C02',
      policy_version: policyVersion,
      policy_hash: policyHash,
      expires_at: '2030-01-01T00:00:00Z',
    };
    const resOmitTakeId = evaluateReleaseGate({
      episodeManifest: {
        series_id: 'SER_R1_C02',
        episode_id: 'EP_R1_C02',
        shots: [
          {
            shot_id: 'SHOT_001',
            selected_take_id: 'TK01',
            artifact_sha256: sharedTakeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_r1_c02_shot1',
          },
          {
            shot_id: 'SHOT_002',
            selected_take_id: 'TK02',
            artifact_sha256: sharedTakeSha,
            approval_status: 'APPROVED',
            approval_event_id: 'apr_r1_c02_shot2_no_take_id',
          },
        ],
      },
      masterArtifact: masterArt,
      qaChecks,
      approvals: [masterApr],
      takeApprovals: [shot1ValidApr, shot2MissingTakeIdApr],
      policy: pilotPolicyLoaded.policy,
    });
    assert.equal(resOmitTakeId.aggregate_verdict, 'BLOCKED');
    assert.equal(resOmitTakeId.exit_code, 4);
    assert.equal(resOmitTakeId.release_manifest, null);
    assert.ok(resOmitTakeId.reason_codes.includes('TAKE_APPROVAL_BINDING_MISMATCH'));
  });

  test('V311-R1-MAJ03: Strict master approval binding (missing policy_hash/policy_version/episode_id -> BLOCKED), MIN-01 omitted revision -> REVIEW, MIN-02 cli.mjs --base-dir positive & episodeManifest.policy_version conflict -> FAIL', () => {
    const policyHash = pilotPolicyLoaded.policy_hash;
    const policyVersion = pilotPolicyLoaded.policy_version;

    // Place master & take files inside a dedicated media directory separate from the input JSON directory (for MIN-02 --base-dir check)
    const mediaDir = path.join(tmpDir, 'r1_maj03_media_dir');
    const inputDir = path.join(tmpDir, 'r1_maj03_input_dir');
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.mkdirSync(inputDir, { recursive: true });
    const masterFile = path.join(mediaDir, 'master_r1_maj03.mp4');
    fs.writeFileSync(masterFile, Buffer.from('R1_MAJ03_MIN02_REAL_MASTER_BYTES'));
    const masterSha = sha256File(masterFile);
    const takeFile = path.join(mediaDir, 'take_r1_maj03.mp4');
    fs.writeFileSync(takeFile, Buffer.from('R1_MAJ03_MIN02_REAL_TAKE_BYTES'));
    const takeSha = sha256File(takeFile);

    const baseManifest = {
      series_id: 'SER_R1_M03',
      episode_id: 'EP_R1_M03',
      manifest_revision: 1,
      shots: [
        {
          shot_id: 'SHOT_001',
          selected_take_id: 'TK01',
          artifact_sha256: takeSha,
          relative_path: 'take_r1_maj03.mp4',
          approval_status: 'APPROVED',
          approval_event_id: 'apr_r1_m03_take_01',
        },
      ],
    };
    const qaChecks = makeFullPassQaChecks(pilotPolicyLoaded.policy, {
      episodeId: 'EP_R1_M03',
      masterSha,
      policyHash,
    });
    const takeAprs = [
      makeTakeApproval({
        approvalId: 'apr_r1_m03_take_01',
        shotId: 'SHOT_001',
        takeId: 'TK01',
        takeSha,
        episodeId: 'EP_R1_M03',
        policyVersion,
        policyHash,
      }),
    ];
    const fullMasterApr = makeHumanApproval(masterSha, policyVersion, {
      approvalId: 'apr_r1_m03_master',
      episodeId: 'EP_R1_M03',
      policyHash,
    });

    // 1. MAJ-03: Omitting policy_hash, policy_version, or episode_id on master approval -> BLOCKED (exit 4, release_manifest=null)
    for (const [omittedField, expectedCode] of [
      ['policy_hash', 'APPROVAL_MISSING_POLICY_HASH'],
      ['policy_version', 'APPROVAL_MISSING_POLICY_VERSION'],
      ['episode_id', 'APPROVAL_MISSING_EPISODE_ID'],
    ]) {
      const strippedApr = { ...fullMasterApr };
      delete strippedApr[omittedField];
      const res = evaluateReleaseGate({
        episodeManifest: baseManifest,
        masterArtifact: { artifact_id: 'art_m03', sha256: masterSha, local_path: masterFile },
        qaChecks,
        approvals: [strippedApr],
        takeApprovals: takeAprs,
        policy: pilotPolicyLoaded.policy,
        baseDir: mediaDir,
      });
      assert.equal(res.aggregate_verdict, 'BLOCKED', `Omitting ${omittedField} MUST return BLOCKED`);
      assert.equal(res.exit_code, 4);
      assert.equal(res.release_manifest, null);
      assert.ok(
        res.reason_codes.includes(expectedCode),
        `Expected ${expectedCode} when omitting ${omittedField}, got ${JSON.stringify(res.reason_codes)}`
      );
    }

    // 2. MIN-01: evaluateDialogueAndVoice omitting revision when expectedRevision=2 -> stays REVIEW (exit 3)
    const audioPath = path.join(mediaDir, 'r1_min01_audio.wav');
    fs.writeFileSync(audioPath, Buffer.from('R1_MIN01_AUDIO_BYTES'));
    const audioSha = sha256File(audioPath);
    const min01SessionId = 'sess_r1_min01_human';
    const baseListenReview = {
      approval_id: 'apr_r1_min01_listen',
      listened: true,
      transcript_only: false,
      verdict: 'PASS',
      actor_type: 'human',
      actor_id: 'tony_pham',
      auth_source: 'authenticated_human_session',
      session_id: min01SessionId,
      caller_identity: { type: 'human_session', session_id: min01SessionId },
      audio_sha256: audioSha,
      policy_version: policyVersion,
      expires_at: '2030-01-01T00:00:00Z',
    };
    const min01MissingRev = evaluateDialogueAndVoice({
      shotManifest: {
        episode_id: 'EP_R1_M03',
        shot_id: 'SHOT_001',
        expected_dialogue: 'Do not open the chest!',
        expected_speakers: ['bruno'],
        voice_config: { lock_method: 'prompt_only', voiceCastLocked: true },
      },
      asrTranscript: 'Do not open the chest!',
      asrConfidence: 0.99,
      speakerDetected: 'bruno',
      audioPath,
      audioSha256: audioSha,
      expectedRevision: 2,
      policyHash,
      policyVersion,
      trustedAuthContext: { type: 'human_session', verified: true, session_id: min01SessionId },
      verifiedSessionIds: [min01SessionId],
      humanListeningReview: baseListenReview, // revision intentionally omitted!
    });
    assert.equal(min01MissingRev.verdict, 'REVIEW');
    assert.equal(min01MissingRev.exit_code, 3);
    assert.equal(min01MissingRev.observed.human_listening_verified, false);
    assert.ok(min01MissingRev.reason_codes.includes('HUMAN_LISTENING_REVISION_MISMATCH'));

    const min01MatchingRev = evaluateDialogueAndVoice({
      shotManifest: {
        episode_id: 'EP_R1_M03',
        shot_id: 'SHOT_001',
        expected_dialogue: 'Do not open the chest!',
        expected_speakers: ['bruno'],
        voice_config: { lock_method: 'prompt_only', voiceCastLocked: true },
      },
      asrTranscript: 'Do not open the chest!',
      asrConfidence: 0.99,
      speakerDetected: 'bruno',
      audioPath,
      audioSha256: audioSha,
      expectedRevision: 2,
      policyHash,
      policyVersion,
      trustedAuthContext: { type: 'human_session', verified: true, session_id: min01SessionId },
      verifiedSessionIds: [min01SessionId],
      humanListeningReview: { ...baseListenReview, revision: 2 },
    });
    assert.equal(min01MatchingRev.verdict, 'PASS');
    assert.equal(min01MatchingRev.exit_code, 0);
    assert.equal(min01MatchingRev.observed.human_listening_verified, true);

    // 3. MIN-02: TOOLS/film-core/cli.mjs release-check --base-dir positive control + conflicting episodeManifest.policy_version -> FAIL / POLICY_OVERRIDE_FORBIDDEN
    const hmacSecret = 'v311_r1_min02_hmac_secret_2026';
    const authProof = `${fullMasterApr.session_id}.${crypto.createHmac('sha256', hmacSecret).update(`human_session:${fullMasterApr.session_id}`, 'utf8').digest('hex')}`;

    const min02PosInput = path.join(inputDir, 'min02_basedir_pos.json');
    fs.writeFileSync(
      min02PosInput,
      JSON.stringify({
        episodeManifest: baseManifest,
        masterArtifact: {
          artifact_id: 'art_m03_rel',
          sha256: masterSha,
          byte_size: fs.statSync(masterFile).size,
          relative_path: 'master_r1_maj03.mp4',
        },
        qaChecks,
        approvals: [fullMasterApr],
        takeApprovals: takeAprs,
      }, null, 2),
      'utf8'
    );
    const cliBaseDirRes = spawnSync(
      process.execPath,
      [
        FILM_CORE_CLI,
        'release-check',
        '--input', min02PosInput,
        '--policy', POLICY_PATH,
        '--base-dir', mediaDir,
        '--auth-session-proof', authProof,
      ],
      {
        encoding: 'utf8',
        windowsHide: true,
        env: { ...process.env, FILM_HUMAN_AUTH_HMAC_SECRET: hmacSecret },
      }
    );
    assert.equal(cliBaseDirRes.status, 0, `cli.mjs --base-dir positive control failed: ${cliBaseDirRes.stdout} ${cliBaseDirRes.stderr}`);
    const cliBaseDirJson = JSON.parse(cliBaseDirRes.stdout);
    assert.equal(cliBaseDirJson.verdict, 'PASS');
    assert.ok(cliBaseDirJson.release_manifest);

    // Conflicting episodeManifest.policy_version -> FAIL / POLICY_OVERRIDE_FORBIDDEN on BOTH quality/cli.mjs & cli.mjs
    const min02ConflictInput = path.join(inputDir, 'min02_ep_policy_conflict.json');
    fs.writeFileSync(
      min02ConflictInput,
      JSON.stringify({
        episodeManifest: { ...baseManifest, policy_version: 'tampered-episode-policy-v99' },
        masterArtifact: {
          artifact_id: 'art_m03_rel',
          sha256: masterSha,
          byte_size: fs.statSync(masterFile).size,
          relative_path: 'master_r1_maj03.mp4',
        },
        qaChecks,
        approvals: [fullMasterApr],
        takeApprovals: takeAprs,
      }, null, 2),
      'utf8'
    );
    for (const [cliName, cliPath] of [['quality/cli.mjs', QUALITY_CLI], ['cli.mjs', FILM_CORE_CLI]]) {
      const conflictRes = spawnSync(
        process.execPath,
        [
          cliPath,
          'release-check',
          '--input', min02ConflictInput,
          '--policy', POLICY_PATH,
          '--base-dir', mediaDir,
          '--auth-session-proof', authProof,
        ],
        {
          encoding: 'utf8',
          windowsHide: true,
          env: { ...process.env, FILM_HUMAN_AUTH_HMAC_SECRET: hmacSecret },
        }
      );
      assert.equal(conflictRes.status, 2, `${cliName}: conflicting episodeManifest.policy_version MUST exit 2, got ${conflictRes.status}: ${conflictRes.stdout}`);
      const parsed = JSON.parse(conflictRes.stdout);
      assert.equal(parsed.verdict, 'FAIL');
      assert.equal(parsed.release_manifest, null);
      assert.ok(
        parsed.code === 'POLICY_OVERRIDE_FORBIDDEN' ||
          (Array.isArray(parsed.reason_codes) && parsed.reason_codes.includes('POLICY_OVERRIDE_FORBIDDEN')),
        `${cliName}: expected POLICY_OVERRIDE_FORBIDDEN, got ${JSON.stringify(parsed)}`
      );
    }
  });
});

describe('V3.2 Quality & Release Gate Hardening Locks (D01, D02 / Q346-01..03)', () => {
  function buildV32ReleaseFixture(tag, { shotIds = ['SHOT_001'], audioPolicy = null, edlHash = null } = {}) {
    const subDir = path.join(tmpDir, `v32_q346_${tag}`);
    fs.mkdirSync(subDir, { recursive: true });
    const policy = pilotPolicyLoaded.policy;
    const policyHash = pilotPolicyLoaded.policy_hash;
    const policyVersion = pilotPolicyLoaded.policy_version;
    const episodeId = `EP_${tag.toUpperCase()}`;
    const hmacSecret = `v32_q346_hmac_${tag}_secret_2026`;
    const sessionId = `sess_v32_${tag}`;
    const authProof = `${sessionId}.${crypto.createHmac('sha256', hmacSecret).update(`human_session:${sessionId}`, 'utf8').digest('hex')}`;

    const masterFile = path.join(subDir, `${tag}_master.mp4`);
    fs.writeFileSync(masterFile, Buffer.from(`V32_Q346_MASTER_${tag}_REAL_BYTES`));
    const masterSha = sha256File(masterFile);

    const shots = [];
    const takeApprovals = [];
    const takeShaByShot = {};
    for (let i = 0; i < shotIds.length; i += 1) {
      const sid = shotIds[i];
      const tid = `TK_${tag}_${i + 1}`;
      const tf = path.join(subDir, `${tag}_${sid}.mp4`);
      fs.writeFileSync(tf, Buffer.from(`V32_Q346_TAKE_${tag}_${sid}_BYTES`));
      const tsha = sha256File(tf);
      takeShaByShot[sid] = { takeId: tid, takeFile: tf, takeSha: tsha };
      const aprId = `apr_take_${tag}_${sid}`;
      shots.push({
        shot_id: sid,
        selected_take_id: tid,
        artifact_id: `art_${tag}_${sid}`,
        artifact_sha256: tsha,
        local_path: tf,
        approval_status: 'APPROVED',
        approval_event_id: aprId,
      });
      takeApprovals.push(
        makeTakeApproval({
          approvalId: aprId,
          shotId: sid,
          takeId: tid,
          takeSha: tsha,
          episodeId,
          policyVersion,
          policyHash,
        })
      );
    }

    const masterApproval = makeHumanApproval(masterSha, policyVersion, {
      approvalId: `apr_master_${tag}`,
      sessionId,
      episodeId,
      policyHash,
    });

    const episodeManifest = {
      series_id: `SER_${tag.toUpperCase()}`,
      episode_id: episodeId,
      manifest_revision: 1,
      ...(audioPolicy ? { audio_policy: audioPolicy } : {}),
      ...(edlHash ? { edl_hash: edlHash } : {}),
      shots,
    };

    const masterArtifact = {
      artifact_id: `art_master_${tag}`,
      sha256: masterSha,
      byte_size: fs.statSync(masterFile).size,
      local_path: masterFile,
    };

    const qaChecks = makeFullPassQaChecks(policy, {
      episodeId,
      masterSha,
      policyHash,
      coveredShotIds: shotIds,
      edlHash,
      runId: `run_v32_${tag}`,
      detectorVersion: 'film-core-qa/3.2.0',
    });

    const runCli = (caseName, payload, policyPathOverride = POLICY_PATH) => {
      const inPath = path.join(subDir, `in_${caseName}.json`);
      fs.writeFileSync(inPath, JSON.stringify(payload, null, 2), 'utf8');
      const res = spawnSync(
        process.execPath,
        [FILM_CORE_CLI, 'release-check', '--input', inPath, '--policy', policyPathOverride, '--auth-session-proof', authProof],
        {
          encoding: 'utf8',
          windowsHide: true,
          env: { ...process.env, FILM_HUMAN_AUTH_HMAC_SECRET: hmacSecret },
        }
      );
      return { status: res.status, json: JSON.parse(res.stdout) };
    };

    return {
      subDir,
      policy,
      policyHash,
      policyVersion,
      episodeId,
      masterFile,
      masterSha,
      takeShaByShot,
      episodeManifest,
      masterArtifact,
      masterApproval,
      takeApprovals,
      qaChecks,
      runCli,
    };
  }

  test('V32-D01-Q346-01: Self-asserted policy_allows_na -> BLOCKED (4), FAIL masked as N/A -> FAIL (2) preserving reason_codes, silent_intentional N/A -> PASS (0) across BOTH API & CLI', () => {
    const fx = buildV32ReleaseFixture('q346_01');

    // 1. Self-asserted policy_allows_na: true on semantic.character_count -> BLOCKED (4) on BOTH API & CLI
    const unauthNaChecks = fx.qaChecks.map((c) =>
      c.check_id === 'semantic.character_count'
        ? { ...c, applicability: false, policy_allows_na: true, applicability_reason: 'self_claimed_skip', verdict: 'PASS' }
        : c
    );
    const apiUnauth = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: unauthNaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(apiUnauth.aggregate_verdict, 'BLOCKED');
    assert.equal(apiUnauth.exit_code, 4);
    assert.equal(apiUnauth.release_manifest, null);
    assert.ok(
      apiUnauth.reason_codes.some((r) => r.includes('UNAUTHORIZED_NA_')),
      `Expected UNAUTHORIZED_NA_* in ${JSON.stringify(apiUnauth.reason_codes)}`
    );

    const cliUnauth = fx.runCli('unauth_na', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: unauthNaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cliUnauth.status, 4);
    assert.equal(cliUnauth.json.verdict, 'BLOCKED');
    assert.equal(cliUnauth.json.release_manifest, null);
    assert.ok(cliUnauth.json.reason_codes.some((r) => r.includes('UNAUTHORIZED_NA_')));

    // Also lock contracts aggregateVerdicts directly with strictAuthoritativeNa
    const aggUnauth = aggregateContractVerdicts(unauthNaChecks, {
      requiredCheckIds: fx.policy.required_checks.filter((id) => id !== 'approval.pilot_human_master_review'),
      allowedNaCheckIds: [],
      strictAuthoritativeNa: true,
    });
    assert.equal(aggUnauth.verdict, 'BLOCKED');
    assert.equal(aggUnauth.exit_code, 4);
    assert.ok(aggUnauth.reason_codes.includes('UNAUTHORIZED_NA_OVERRIDE'));

    // 2. verdict='FAIL' + applicability=false + policy_allows_na=true -> FAIL (2) preserving original reason_codes!
    const maskedFailChecks = fx.qaChecks.map((c) =>
      c.check_id === 'technical.decode'
        ? {
            ...c,
            verdict: 'FAIL',
            applicability: false,
            policy_allows_na: true,
            reason_codes: ['CONFIRMED_CORRUPT_DECODE_FAILURE'],
          }
        : c
    );
    const apiMaskedFail = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: maskedFailChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(apiMaskedFail.aggregate_verdict, 'FAIL');
    assert.equal(apiMaskedFail.exit_code, 2);
    assert.equal(apiMaskedFail.release_manifest, null);
    assert.ok(apiMaskedFail.reason_codes.includes('CONFIRMED_CORRUPT_DECODE_FAILURE'));
    assert.ok(
      apiMaskedFail.reason_codes.includes('FAIL_MASKED_AS_NA') ||
        apiMaskedFail.reason_codes.includes('NA_MASKING_FAILURE_FORBIDDEN'),
      `Expected FAIL_MASKED_AS_NA/NA_MASKING_FAILURE_FORBIDDEN, got ${JSON.stringify(apiMaskedFail.reason_codes)}`
    );

    const cliMaskedFail = fx.runCli('masked_fail', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: maskedFailChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cliMaskedFail.status, 2);
    assert.equal(cliMaskedFail.json.verdict, 'FAIL');
    assert.ok(cliMaskedFail.json.reason_codes.includes('CONFIRMED_CORRUPT_DECODE_FAILURE'));
    assert.ok(
      cliMaskedFail.json.reason_codes.includes('FAIL_MASKED_AS_NA') ||
        cliMaskedFail.json.reason_codes.includes('NA_MASKING_FAILURE_FORBIDDEN')
    );

    // 3. Authoritative silent_intentional allows N/A on semantic.dialogue_and_voice -> PASS (0) on BOTH API & CLI!
    const fxSilent = buildV32ReleaseFixture('q346_01_silent', { audioPolicy: 'silent_intentional' });
    const silentChecks = fxSilent.qaChecks.map((c) =>
      c.check_id === 'semantic.dialogue_and_voice'
        ? {
            ...c,
            execution_status: 'COMPLETED',
            applicability: false,
            applicability_reason: 'silent_intentional_episode',
            verdict: null,
          }
        : c
    );
    const apiSilent = evaluateReleaseGate({
      episodeManifest: fxSilent.episodeManifest,
      masterArtifact: fxSilent.masterArtifact,
      qaChecks: silentChecks,
      approvals: [fxSilent.masterApproval],
      takeApprovals: fxSilent.takeApprovals,
      policy: fxSilent.policy,
    });
    assert.equal(apiSilent.aggregate_verdict, 'PASS', `Silent intentional failed: ${JSON.stringify(apiSilent.reason_codes)}`);
    assert.equal(apiSilent.exit_code, 0);
    assert.ok(apiSilent.release_manifest);

    const cliSilent = fxSilent.runCli('silent_pass', {
      episodeManifest: fxSilent.episodeManifest,
      masterArtifact: fxSilent.masterArtifact,
      qaChecks: silentChecks,
      approvals: [fxSilent.masterApproval],
      takeApprovals: fxSilent.takeApprovals,
    });
    assert.equal(cliSilent.status, 0, `CLI silent intentional failed: ${JSON.stringify(cliSilent.json)}`);
    assert.equal(cliSilent.json.verdict, 'PASS');
  });

  test('V32-D02-Q346-02: Missing per-take semantic QA coverage (#5.1), PASS with empty evidence (#5.2), missing run_id/detector_version despite priorQaRun (#5.3a), and EDL hash drift (#5.3b) ALL fail closed BLOCKED (4) on BOTH API & CLI', () => {
    const edlHashA = sha256Hex('edl_v32_q346_02_hash_a');
    const edlHashB = sha256Hex('edl_v32_q346_02_hash_b');
    const fx = buildV32ReleaseFixture('q346_02', { shotIds: ['SHOT_001', 'SHOT_002'], edlHash: edlHashA });

    // #5.1: Only SHOT_001 covered by semantic.character_count (missing SHOT_002) -> BLOCKED (4) / MISSING_SHOT_QA_COVERAGE
    const missingShot2Checks = fx.qaChecks.map((c) => {
      if (c.check_id !== 'semantic.character_count') return c;
      const perShot1 = {
        ...c,
        scope: 'take',
        shot_id: 'SHOT_001',
        take_id: fx.takeShaByShot.SHOT_001.takeId,
        subject_hash: fx.takeShaByShot.SHOT_001.takeSha,
        evidence: [{ artifact_id: 'art_shot1', sha256: fx.takeShaByShot.SHOT_001.takeSha }],
      };
      delete perShot1.covered_shot_ids;
      return perShot1;
    });
    const api51 = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: missingShot2Checks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(api51.aggregate_verdict, 'BLOCKED');
    assert.equal(api51.exit_code, 4);
    assert.equal(api51.release_manifest, null);
    assert.ok(api51.reason_codes.includes('MISSING_SHOT_QA_COVERAGE'));

    const cli51 = fx.runCli('51_missing_shot2', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: missingShot2Checks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cli51.status, 4);
    assert.ok(cli51.json.reason_codes.includes('MISSING_SHOT_QA_COVERAGE'));

    // #5.2: PASS check with evidence: [] -> BLOCKED (4) / QA_RESULT_SCHEMA_INVALID
    const emptyEvChecks = fx.qaChecks.map((c) =>
      c.check_id === 'technical.decode' ? { ...c, evidence: [] } : c
    );
    const api52 = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: emptyEvChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(api52.aggregate_verdict, 'BLOCKED');
    assert.equal(api52.exit_code, 4);
    assert.ok(api52.reason_codes.includes('QA_RESULT_SCHEMA_INVALID'));

    const cli52 = fx.runCli('52_empty_evidence', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: emptyEvChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cli52.status, 4);
    assert.ok(cli52.json.reason_codes.includes('QA_RESULT_SCHEMA_INVALID'));

    // #5.3a: Missing run_id & detector_version EVEN WITH matching priorQaRun & currentProvenance -> BLOCKED (4) / STALE / MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE
    const strippedProvChecks = fx.qaChecks.map((c) => {
      if (c.check_id !== 'technical.decode') return c;
      const clone = { ...c };
      delete clone.run_id;
      delete clone.detector_version;
      return clone;
    });
    const matchingProv = { master_sha256: fx.masterSha, edl_hash: edlHashA, policy_hash: fx.policyHash };
    const api53a = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: strippedProvChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      priorQaRun: matchingProv,
      currentProvenance: matchingProv,
      policy: fx.policy,
    });
    assert.equal(api53a.aggregate_verdict, 'BLOCKED');
    assert.equal(api53a.exit_code, 4);
    assert.equal(api53a.evidence_freshness, 'STALE');
    assert.ok(api53a.reason_codes.includes('MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE'));

    const cli53a = fx.runCli('53a_missing_run_detector', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: strippedProvChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      priorQaRun: matchingProv,
      currentProvenance: matchingProv,
    });
    assert.equal(cli53a.status, 4);
    assert.equal(cli53a.json.evidence_freshness, 'STALE');
    assert.ok(cli53a.json.reason_codes.includes('MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE'));

    // #5.3b: Mismatched edl_hash on QA check vs current EDL -> BLOCKED (4) / STALE / EDL_HASH_MISMATCH
    const driftedEdlChecks = fx.qaChecks.map((c) =>
      c.check_id === 'technical.decode' ? { ...c, edl_hash: edlHashB } : c
    );
    const api53b = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: driftedEdlChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(api53b.aggregate_verdict, 'BLOCKED');
    assert.equal(api53b.exit_code, 4);
    assert.equal(api53b.evidence_freshness, 'STALE');
    assert.ok(api53b.reason_codes.includes('EDL_HASH_MISMATCH'));

    const cli53b = fx.runCli('53b_edl_drift', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      edl: { mode: 'release', edl_hash: edlHashA },
      qaChecks: driftedEdlChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cli53b.status, 4);
    assert.equal(cli53b.json.evidence_freshness, 'STALE');
    assert.ok(cli53b.json.reason_codes.includes('EDL_HASH_MISMATCH'));
  });

  test('V32-D02-Q346-03: selected_take_id !== take_id (#6.1), missing take bytes on disk (#6.2), and invalid actor_type / unregistered principal / missing scope fields (#6.3) ALL fail closed on BOTH API & CLI', () => {
    const fx = buildV32ReleaseFixture('q346_03');

    // #6.1: selected_take_id !== take_id -> BLOCKED (4) / SELECTED_TAKE_ID_CONFLICT
    const conflictManifest = structuredClone(fx.episodeManifest);
    conflictManifest.shots[0].take_id = 'TK_CONFLICTING_OTHER';
    const api61 = evaluateReleaseGate({
      episodeManifest: conflictManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(api61.aggregate_verdict, 'BLOCKED');
    assert.equal(api61.exit_code, 4);
    assert.ok(api61.reason_codes.includes('SELECTED_TAKE_ID_CONFLICT'));

    const cli61 = fx.runCli('61_take_conflict', {
      episodeManifest: conflictManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cli61.status, 4);
    assert.ok(cli61.json.reason_codes.includes('SELECTED_TAKE_ID_CONFLICT'));

    // #6.2: Selected take missing real bytes on disk -> BLOCKED (4) / TAKE_ARTIFACT_UNRESOLVED
    const ghostTakeManifest = structuredClone(fx.episodeManifest);
    ghostTakeManifest.shots[0].local_path = path.join(fx.subDir, 'nonexistent_take_ghost.mp4');
    const api62 = evaluateReleaseGate({
      episodeManifest: ghostTakeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
      policy: fx.policy,
    });
    assert.equal(api62.aggregate_verdict, 'BLOCKED');
    assert.equal(api62.exit_code, 4);
    assert.ok(api62.reason_codes.includes('TAKE_ARTIFACT_UNRESOLVED'));

    const cli62 = fx.runCli('62_take_unresolved', {
      episodeManifest: ghostTakeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: fx.takeApprovals,
    });
    assert.equal(cli62.status, 4);
    assert.ok(cli62.json.reason_codes.includes('TAKE_ARTIFACT_UNRESOLVED'));

    // #6.3a: Take approval with actor_type='invented_role' -> FAIL (2) / INVALID_APPROVAL_ACTOR_TYPE
    const inventedRoleAprs = [{ ...fx.takeApprovals[0], actor_type: 'invented_role' }];
    const api63a = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: inventedRoleAprs,
      policy: fx.policy,
    });
    assert.equal(api63a.aggregate_verdict, 'FAIL');
    assert.equal(api63a.exit_code, 2);
    assert.ok(api63a.reason_codes.includes('INVALID_APPROVAL_ACTOR_TYPE'));

    const cli63a = fx.runCli('63a_invented_role', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: inventedRoleAprs,
    });
    assert.equal(cli63a.status, 2);
    assert.ok(cli63a.json.reason_codes.includes('INVALID_APPROVAL_ACTOR_TYPE'));

    // #6.3b: Take approval with actor_id='unregistered_actor' -> FAIL (2) / UNVERIFIED_APPROVAL_PRINCIPAL
    const unregActorAprs = [{ ...fx.takeApprovals[0], actor_id: 'unregistered_actor' }];
    const api63b = evaluateReleaseGate({
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: unregActorAprs,
      policy: fx.policy,
    });
    assert.equal(api63b.aggregate_verdict, 'FAIL');
    assert.equal(api63b.exit_code, 2);
    assert.ok(api63b.reason_codes.includes('UNVERIFIED_APPROVAL_PRINCIPAL'));

    const cli63b = fx.runCli('63b_unregistered_actor', {
      episodeManifest: fx.episodeManifest,
      masterArtifact: fx.masterArtifact,
      qaChecks: fx.qaChecks,
      approvals: [fx.masterApproval],
      takeApprovals: unregActorAprs,
    });
    assert.equal(cli63b.status, 2);
    assert.ok(cli63b.json.reason_codes.includes('UNVERIFIED_APPROVAL_PRINCIPAL'));

    // #6.3c: Take approval omitting episode_id or policy_hash -> BLOCKED (4) on BOTH API & CLI
    for (const field of ['episode_id', 'policy_hash']) {
      const strippedTake = { ...fx.takeApprovals[0] };
      delete strippedTake[field];
      const api63c = evaluateReleaseGate({
        episodeManifest: fx.episodeManifest,
        masterArtifact: fx.masterArtifact,
        qaChecks: fx.qaChecks,
        approvals: [fx.masterApproval],
        takeApprovals: [strippedTake],
        policy: fx.policy,
      });
      assert.equal(api63c.aggregate_verdict, 'BLOCKED', `Omitting ${field} on take approval MUST return BLOCKED`);
      assert.equal(api63c.exit_code, 4);

      const cli63c = fx.runCli(`63c_missing_${field}`, {
        episodeManifest: fx.episodeManifest,
        masterArtifact: fx.masterArtifact,
        qaChecks: fx.qaChecks,
        approvals: [fx.masterApproval],
        takeApprovals: [strippedTake],
      });
      assert.equal(cli63c.status, 4);
      assert.equal(cli63c.json.verdict, 'BLOCKED');
    }
  });

  test('RT-CRIT-03: Dialogue/silent_intentional contradictions & mixed-episode master-scoped N/A fail closed (UNAUTHORIZED_NA_CLAIM), per-shot N/A on silent shot + PASS on dialogue shot passes, and contracts.aggregateVerdicts fails closed without allowedNaCheckIds', () => {
    // 1. episodeManifest.audio_policy='silent_intentional' + shot with dialogue_required=true / expected_dialogue -> BLOCKED / UNAUTHORIZED_NA_CLAIM
    const fxEpConflict = buildV32ReleaseFixture('rt_crit03_ep_conflict', {
      shotIds: ['SHOT_001'],
      audioPolicy: 'silent_intentional',
    });
    fxEpConflict.episodeManifest.shots[0].dialogue_required = true;
    fxEpConflict.episodeManifest.shots[0].expected_dialogue = 'Minh: Chung ta phai roi ben cang.';
    const epConflictChecks = fxEpConflict.qaChecks.map((c) =>
      c.check_id === 'semantic.dialogue_and_voice'
        ? {
            ...c,
            applicability: false,
            policy_allows_na: true,
            applicability_reason: 'silent_intentional',
            verdict: null,
          }
        : c
    );
    const apiEpConflict = evaluateReleaseGate({
      episodeManifest: fxEpConflict.episodeManifest,
      masterArtifact: fxEpConflict.masterArtifact,
      qaChecks: epConflictChecks,
      approvals: [fxEpConflict.masterApproval],
      takeApprovals: fxEpConflict.takeApprovals,
      policy: fxEpConflict.policy,
    });
    assert.equal(apiEpConflict.aggregate_verdict, 'BLOCKED');
    assert.equal(apiEpConflict.exit_code, 4);
    assert.equal(apiEpConflict.release_manifest, null);
    assert.ok(
      apiEpConflict.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'),
      `Expected UNAUTHORIZED_NA_CLAIM, got ${JSON.stringify(apiEpConflict.reason_codes)}`
    );

    const cliEpConflict = fxEpConflict.runCli('ep_conflict', {
      episodeManifest: fxEpConflict.episodeManifest,
      masterArtifact: fxEpConflict.masterArtifact,
      qaChecks: epConflictChecks,
      approvals: [fxEpConflict.masterApproval],
      takeApprovals: fxEpConflict.takeApprovals,
    });
    assert.equal(cliEpConflict.status, 4);
    assert.equal(cliEpConflict.json.verdict, 'BLOCKED');
    assert.equal(cliEpConflict.json.release_manifest, null);
    assert.ok(cliEpConflict.json.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'));

    // 2. shot.audio_policy='silent_intentional' + expected_speakers=['MINH'] -> BLOCKED / UNAUTHORIZED_NA_CLAIM
    const fxShotConflict = buildV32ReleaseFixture('rt_crit03_shot_conflict', {
      shotIds: ['SHOT_001'],
    });
    fxShotConflict.episodeManifest.shots[0].audio_policy = 'silent_intentional';
    fxShotConflict.episodeManifest.shots[0].expected_speakers = ['MINH'];
    const shotConflictChecks = fxShotConflict.qaChecks.map((c) =>
      c.check_id === 'semantic.dialogue_and_voice'
        ? {
            ...c,
            shot_id: 'SHOT_001',
            take_id: fxShotConflict.takeShaByShot.SHOT_001.takeId,
            subject_hash: fxShotConflict.takeShaByShot.SHOT_001.takeSha,
            subject: {
              episode_id: fxShotConflict.episodeId,
              shot_id: 'SHOT_001',
              take_id: fxShotConflict.takeShaByShot.SHOT_001.takeId,
              artifact_sha256: fxShotConflict.takeShaByShot.SHOT_001.takeSha,
            },
            evidence: [{ artifact_id: 'ev_shot1_conflict', sha256: fxShotConflict.takeShaByShot.SHOT_001.takeSha }],
            applicability: false,
            policy_allows_na: true,
            applicability_reason: 'silent_intentional',
            verdict: null,
          }
        : c
    );
    const apiShotConflict = evaluateReleaseGate({
      episodeManifest: fxShotConflict.episodeManifest,
      masterArtifact: fxShotConflict.masterArtifact,
      qaChecks: shotConflictChecks,
      approvals: [fxShotConflict.masterApproval],
      takeApprovals: fxShotConflict.takeApprovals,
      policy: fxShotConflict.policy,
    });
    assert.equal(apiShotConflict.aggregate_verdict, 'BLOCKED');
    assert.equal(apiShotConflict.exit_code, 4);
    assert.equal(apiShotConflict.release_manifest, null);
    assert.ok(
      apiShotConflict.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'),
      `Expected UNAUTHORIZED_NA_CLAIM for shot silent_intentional + expected_speakers, got ${JSON.stringify(apiShotConflict.reason_codes)}`
    );

    const cliShotConflict = fxShotConflict.runCli('shot_conflict', {
      episodeManifest: fxShotConflict.episodeManifest,
      masterArtifact: fxShotConflict.masterArtifact,
      qaChecks: shotConflictChecks,
      approvals: [fxShotConflict.masterApproval],
      takeApprovals: fxShotConflict.takeApprovals,
    });
    assert.equal(cliShotConflict.status, 4);
    assert.equal(cliShotConflict.json.verdict, 'BLOCKED');
    assert.equal(cliShotConflict.json.release_manifest, null);
    assert.ok(cliShotConflict.json.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'));

    // 3. Mixed episode (SHOT_001 silent_intentional + SHOT_002 dialogue_required=true):
    //    (a) Master-scoped N/A -> BLOCKED / UNAUTHORIZED_NA_CLAIM
    //    (b) Per-shot N/A for silent SHOT_001 + PASS for dialogue SHOT_002 -> PASS (exit 0)
    const fxMixed = buildV32ReleaseFixture('rt_crit03_mixed', {
      shotIds: ['SHOT_001', 'SHOT_002'],
    });
    fxMixed.episodeManifest.shots[0].audio_policy = 'silent_intentional';
    fxMixed.episodeManifest.shots[1].dialogue_required = true;
    fxMixed.episodeManifest.shots[1].expected_dialogue = 'Lan: Toi da tim thay chia khoa.';

    const masterScopedNaChecks = fxMixed.qaChecks.map((c) =>
      c.check_id === 'semantic.dialogue_and_voice'
        ? {
            ...c,
            scope: 'master',
            shot_id: null,
            take_id: null,
            applicability: false,
            policy_allows_na: true,
            applicability_reason: 'silent_intentional',
            verdict: null,
          }
        : c
    );
    const apiMixedMasterNa = evaluateReleaseGate({
      episodeManifest: fxMixed.episodeManifest,
      masterArtifact: fxMixed.masterArtifact,
      qaChecks: masterScopedNaChecks,
      approvals: [fxMixed.masterApproval],
      takeApprovals: fxMixed.takeApprovals,
      policy: fxMixed.policy,
    });
    assert.equal(apiMixedMasterNa.aggregate_verdict, 'BLOCKED');
    assert.equal(apiMixedMasterNa.exit_code, 4);
    assert.equal(apiMixedMasterNa.release_manifest, null);
    assert.ok(
      apiMixedMasterNa.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'),
      `Master-scoped N/A on mixed episode MUST be blocked with UNAUTHORIZED_NA_CLAIM, got ${JSON.stringify(apiMixedMasterNa.reason_codes)}`
    );

    const baseDialogueTpl = fxMixed.qaChecks.find((c) => c.check_id === 'semantic.dialogue_and_voice');
    const nonDialogueChecks = fxMixed.qaChecks.filter((c) => c.check_id !== 'semantic.dialogue_and_voice');
    const s1 = fxMixed.takeShaByShot.SHOT_001;
    const s2 = fxMixed.takeShaByShot.SHOT_002;
    const perShotMixedChecks = [
      ...nonDialogueChecks,
      {
        ...baseDialogueTpl,
        scope: 'shot',
        shot_id: 'SHOT_001',
        take_id: s1.takeId,
        subject_hash: s1.takeSha,
        subject: {
          episode_id: fxMixed.episodeId,
          shot_id: 'SHOT_001',
          take_id: s1.takeId,
          artifact_sha256: s1.takeSha,
        },
        evidence: [{ artifact_id: 'ev_mixed_shot1_silent', sha256: s1.takeSha }],
        applicability: false,
        applicability_reason: 'silent_intentional',
        verdict: null,
      },
      {
        ...baseDialogueTpl,
        scope: 'shot',
        shot_id: 'SHOT_002',
        take_id: s2.takeId,
        subject_hash: s2.takeSha,
        subject: {
          episode_id: fxMixed.episodeId,
          shot_id: 'SHOT_002',
          take_id: s2.takeId,
          artifact_sha256: s2.takeSha,
        },
        evidence: [{ artifact_id: 'ev_mixed_shot2_dialogue', sha256: s2.takeSha }],
        applicability: true,
        verdict: 'PASS',
      },
    ];
    const apiMixedPass = evaluateReleaseGate({
      episodeManifest: fxMixed.episodeManifest,
      masterArtifact: fxMixed.masterArtifact,
      qaChecks: perShotMixedChecks,
      approvals: [fxMixed.masterApproval],
      takeApprovals: fxMixed.takeApprovals,
      policy: fxMixed.policy,
    });
    assert.equal(
      apiMixedPass.aggregate_verdict,
      'PASS',
      `Per-shot N/A on silent shot + PASS on dialogue shot MUST PASS, got ${JSON.stringify(apiMixedPass.reason_codes)}`
    );
    assert.equal(apiMixedPass.exit_code, 0);
    assert.ok(apiMixedPass.release_manifest, 'PASS mixed episode MUST emit release_manifest');

    const cliMixedPass = fxMixed.runCli('mixed_pass', {
      episodeManifest: fxMixed.episodeManifest,
      masterArtifact: fxMixed.masterArtifact,
      qaChecks: perShotMixedChecks,
      approvals: [fxMixed.masterApproval],
      takeApprovals: fxMixed.takeApprovals,
    });
    assert.equal(cliMixedPass.status, 0);
    assert.equal(cliMixedPass.json.verdict, 'PASS');
    assert.ok(cliMixedPass.json.release_manifest);

    // 4. contracts.aggregateVerdicts() called with default options (no allowedNaCheckIds) MUST fail closed on policy_allows_na: true
    const defaultContractAgg = aggregateContractVerdicts([
      { check_id: 'technical.decode', execution_status: 'COMPLETED', verdict: 'PASS' },
      {
        check_id: 'semantic.dialogue_and_voice',
        execution_status: 'COMPLETED',
        verdict: null,
        applicability: false,
        applicability_reason: 'silent_intentional',
        policy_allows_na: true,
      },
    ]);
    assert.equal(defaultContractAgg.verdict, 'BLOCKED');
    assert.equal(defaultContractAgg.exit_code, 4);
    assert.ok(defaultContractAgg.reason_codes.includes('UNAUTHORIZED_NA_OVERRIDE'));
  });

  test('RT-R2-MAJ-01: Episode silent_intentional with shot audio_policy=dialogue (dialogue_required=false) AND policies disallowing silent dialogue N/A both fail closed (BLOCKED, exit_code 4, UNAUTHORIZED_NA_CLAIM, release_manifest: null)', () => {
    // Vector 1: episodeManifest.audio_policy='silent_intentional' + shots[0]={ audio_policy: 'dialogue', dialogue_required: false }
    // skipping semantic.dialogue_and_voice MUST fail closed across BOTH API & CLI
    const fxDialogueShot = buildV32ReleaseFixture('rt_r2_maj01_shot_dialogue', {
      shotIds: ['SHOT_001'],
      audioPolicy: 'silent_intentional',
    });
    fxDialogueShot.episodeManifest.shots[0].audio_policy = 'dialogue';
    fxDialogueShot.episodeManifest.shots[0].dialogue_required = false;
    const dialogueNaChecks = fxDialogueShot.qaChecks.map((c) =>
      c.check_id === 'semantic.dialogue_and_voice'
        ? {
            ...c,
            applicability: false,
            policy_allows_na: true,
            applicability_reason: 'silent_intentional',
            verdict: null,
          }
        : c
    );

    const apiDialogueShot = evaluateReleaseGate({
      episodeManifest: fxDialogueShot.episodeManifest,
      masterArtifact: fxDialogueShot.masterArtifact,
      qaChecks: dialogueNaChecks,
      approvals: [fxDialogueShot.masterApproval],
      takeApprovals: fxDialogueShot.takeApprovals,
      policy: fxDialogueShot.policy,
    });
    assert.equal(apiDialogueShot.aggregate_verdict, 'BLOCKED');
    assert.equal(apiDialogueShot.exit_code, 4);
    assert.equal(apiDialogueShot.release_manifest, null);
    assert.ok(
      apiDialogueShot.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'),
      `Expected UNAUTHORIZED_NA_CLAIM for shot.audio_policy='dialogue' with dialogue_required=false, got ${JSON.stringify(apiDialogueShot.reason_codes)}`
    );

    const cliDialogueShot = fxDialogueShot.runCli('shot_dialogue_conflict', {
      episodeManifest: fxDialogueShot.episodeManifest,
      masterArtifact: fxDialogueShot.masterArtifact,
      qaChecks: dialogueNaChecks,
      approvals: [fxDialogueShot.masterApproval],
      takeApprovals: fxDialogueShot.takeApprovals,
    });
    assert.equal(cliDialogueShot.status, 4);
    assert.equal(cliDialogueShot.json.verdict, 'BLOCKED');
    assert.equal(cliDialogueShot.json.release_manifest, null);
    assert.ok(cliDialogueShot.json.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'));

    // Vector 2: Clean silent_intentional episode passes under default policy, then MUST fail closed
    // when policy.allow_silent_intentional_dialogue_na === false OR
    // policy.applicability_rules['semantic.dialogue_and_voice'].allow_na_when_silent_intentional === false
    const fxSilent = buildV32ReleaseFixture('rt_r2_maj01_policy_forbid', {
      shotIds: ['SHOT_001'],
      audioPolicy: 'silent_intentional',
    });
    fxSilent.episodeManifest.shots[0].audio_policy = 'silent_intentional';
    fxSilent.episodeManifest.shots[0].dialogue_required = false;

    const silentBaseNaChecks = fxSilent.qaChecks.map((c) =>
      c.check_id === 'semantic.dialogue_and_voice'
        ? {
            ...c,
            applicability: false,
            applicability_reason: 'silent_intentional',
            verdict: null,
          }
        : c
    );

    // Positive differential baseline under default policy -> PASS (exit 0)
    const apiSilentBaseline = evaluateReleaseGate({
      episodeManifest: fxSilent.episodeManifest,
      masterArtifact: fxSilent.masterArtifact,
      qaChecks: silentBaseNaChecks,
      approvals: [fxSilent.masterApproval],
      takeApprovals: fxSilent.takeApprovals,
      policy: fxSilent.policy,
    });
    assert.equal(
      apiSilentBaseline.aggregate_verdict,
      'PASS',
      `Differential baseline silent_intentional episode should PASS under default policy, got ${JSON.stringify(apiSilentBaseline.reason_codes)}`
    );
    assert.equal(apiSilentBaseline.exit_code, 0);
    assert.ok(apiSilentBaseline.release_manifest);

    const policyCases = [
      {
        label: 'allow_silent_intentional_dialogue_na_false',
        mutator: (p) => ({
          ...p,
          allow_silent_intentional_dialogue_na: false,
        }),
      },
      {
        label: 'applicability_rule_allow_na_false',
        mutator: (p) => ({
          ...p,
          applicability_rules: {
            ...(p.applicability_rules || {}),
            'semantic.dialogue_and_voice': {
              ...((p.applicability_rules && p.applicability_rules['semantic.dialogue_and_voice']) || {}),
              allow_na_when_silent_intentional: false,
            },
          },
        }),
      },
    ];

    for (const pc of policyCases) {
      const customPolicyObj = pc.mutator(JSON.parse(JSON.stringify(fxSilent.policy)));
      const customPolicyPath = path.join(fxSilent.subDir, `policy_${pc.label}.json`);
      fs.writeFileSync(customPolicyPath, JSON.stringify(customPolicyObj, null, 2), 'utf8');
      const loadedCustom = loadPolicyWithHash(customPolicyPath);
      assert.equal(loadedCustom.ok, true, `Failed loading custom policy ${pc.label}`);

      const reboundChecks = silentBaseNaChecks.map((c) => ({
        ...c,
        policy_hash: loadedCustom.policy_hash,
      }));
      const reboundMasterApproval = {
        ...fxSilent.masterApproval,
        policy_hash: loadedCustom.policy_hash,
      };
      const reboundTakeApprovals = fxSilent.takeApprovals.map((a) => ({
        ...a,
        policy_hash: loadedCustom.policy_hash,
      }));

      const apiRes = evaluateReleaseGate({
        episodeManifest: fxSilent.episodeManifest,
        masterArtifact: fxSilent.masterArtifact,
        qaChecks: reboundChecks,
        approvals: [reboundMasterApproval],
        takeApprovals: reboundTakeApprovals,
        policy: loadedCustom.policy,
        policyHash: loadedCustom.policy_hash,
      });
      assert.equal(
        apiRes.aggregate_verdict,
        'BLOCKED',
        `API (${pc.label}) MUST return BLOCKED, got ${apiRes.aggregate_verdict} (${JSON.stringify(apiRes.reason_codes)})`
      );
      assert.equal(apiRes.exit_code, 4);
      assert.equal(apiRes.release_manifest, null);
      assert.ok(
        apiRes.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'),
        `API (${pc.label}) expected UNAUTHORIZED_NA_CLAIM, got ${JSON.stringify(apiRes.reason_codes)}`
      );

      const cliRes = fxSilent.runCli(
        pc.label,
        {
          episodeManifest: fxSilent.episodeManifest,
          masterArtifact: fxSilent.masterArtifact,
          qaChecks: reboundChecks,
          approvals: [reboundMasterApproval],
          takeApprovals: reboundTakeApprovals,
        },
        customPolicyPath
      );
      assert.equal(cliRes.status, 4, `CLI (${pc.label}) MUST exit 4, got ${cliRes.status}`);
      assert.equal(cliRes.json.verdict, 'BLOCKED');
      assert.equal(cliRes.json.release_manifest, null);
      assert.ok(
        cliRes.json.reason_codes.includes('UNAUTHORIZED_NA_CLAIM'),
        `CLI (${pc.label}) expected UNAUTHORIZED_NA_CLAIM, got ${JSON.stringify(cliRes.json.reason_codes)}`
      );
    }
  });
});
