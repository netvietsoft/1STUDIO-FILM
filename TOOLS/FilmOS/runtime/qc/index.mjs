/**
 * FilmOS SOP V3.0 — 5-Layer QC Engine (Task A09 / T06, T15, T16, T18, T19, T23, T25)
 * Combines:
 *   Q1 Contract (schema, approval, hash identity, reference receipt, rights, evidence)
 *   Q2 Media (optional real ffprobe + audio BGM check T15 + clipping + freeze + duration)
 *   Q3 Semantic (VLM/human findings + scorer calibration drift guard T23)
 *   Q4 Continuity (expected vs observed state comparison T16)
 *   Q5 Creative/Commercial (100-pt rubric + hard fail veto + blind human review gate T18)
 *
 * Strictly distinguishes verification tiers:
 *   AUTO_SUGGESTED | HUMAN_VERIFIED | TEST_VERIFIED
 * Zero external dependencies — Pure Node.js v20 ESM.
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';

import { FAILURE_CLASSES, getFailureClass, isHardFailClass, listFailureClasses } from './failure-classes.mjs';
import { RUBRIC_WEIGHTS, PASS_TOTAL_THRESHOLD, PASS_AXIS_MINIMUM, evaluateRubric } from './rubric.mjs';
import { RETAKE_LEVELS, planRetake } from './retake-ladder.mjs';
import { CalibrationTracker, checkCalibrationValidity } from './calibration.mjs';
import { verifyReferenceReceipt } from '../compiler/reference-resolver.mjs';

export {
  FAILURE_CLASSES,
  getFailureClass,
  isHardFailClass,
  listFailureClasses,
  RUBRIC_WEIGHTS,
  PASS_TOTAL_THRESHOLD,
  PASS_AXIS_MINIMUM,
  evaluateRubric,
  RETAKE_LEVELS,
  planRetake,
  CalibrationTracker,
  checkCalibrationValidity
};

export const VERIFICATION_TIERS = Object.freeze({
  AUTO_SUGGESTED: 'AUTO_SUGGESTED',
  HUMAN_VERIFIED: 'HUMAN_VERIFIED',
  TEST_VERIFIED: 'TEST_VERIFIED'
});

const NO_BGM_PROMPT_RE = /\b(?:no|without|zero)\s+(?:background\s+|bg\s+)?music\b|\bno\s+bgm\b|\bkh[oô]ng\s+nh[aạ]c\s+n[eề]n\b/i;
const FORBIDDEN_RIGHTS = new Set(['UNKNOWN', 'EXPIRED', 'REVOKED', 'PROHIBITED']);

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function probeMediaWithFfprobe(mediaPath, ffprobeBin = process.env.FFPROBE_PATH || 'ffprobe') {
  try {
    const out = execFileSync(
      ffprobeBin,
      [
        '-v', 'error',
        '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate',
        '-of', 'json',
        mediaPath
      ],
      { encoding: 'utf8', timeout: 15_000, windowsHide: true }
    );
    const parsed = JSON.parse(out);
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const vStream = streams.find(s => s.codec_type === 'video');
    const aStream = streams.find(s => s.codec_type === 'audio');
    return {
      ok: true,
      probed: true,
      duration_seconds: Number(parsed.format?.duration || 0),
      bytes: Number(parsed.format?.size || 0),
      has_video: Boolean(vStream),
      has_audio: Boolean(aStream),
      width: vStream ? Number(vStream.width || 0) : 0,
      height: vStream ? Number(vStream.height || 0) : 0,
      video_codec: vStream?.codec_name || null,
      audio_codec: aStream?.codec_name || null
    };
  } catch (err) {
    return {
      ok: false,
      probed: false,
      error: String(err?.message || err)
    };
  }
}

export class QCEngine {
  constructor(options = {}) {
    this.policyVersion = options.policyVersion || 'SOP-V3.0';
    this.ffprobeBin = options.ffprobeBin || process.env.FFPROBE_PATH || 'ffprobe';
    this.durationToleranceRatio = Number(options.durationToleranceRatio ?? 0.15);
    this.bgmConfidenceThreshold = Number(options.bgmConfidenceThreshold ?? 0.60);
  }

  evaluate({
    projectId,
    shotId,
    takeId,
    shotManifest = {},
    take = {},
    compiledPrompt = '',
    referenceReceipt = null,
    actualArtifactSha256 = null,
    mediaPath = null,
    runFfprobe = false,
    mediaProbe = null,
    audioAnalysis = null,
    semanticFindings = [],
    continuityFindings = [],
    expectedState = null,
    observedState = null,
    axisScores = {},
    naAxes = {},
    uncertain = false,
    confidence = 1.0,
    scorer = null,
    activeModelVersion = null,
    rightsStatus = 'APPROVED_COMMERCIAL',
    evidenceRefs = [],
    verificationTier = VERIFICATION_TIERS.AUTO_SUGGESTED,
    reviewerId = null,
    humanVerdict = null
  } = {}) {
    const findings = [];
    const checks = [];

    const effProjectId = projectId || shotManifest.project_id || take.project_id || null;
    const effShotId = shotId || shotManifest.id || take.shot_id || null;
    const effTakeId = takeId || take.take_id || null;
    const claimedSha = take.output_sha256 || null;

    // =========================================================================
    // Q1 CONTRACT: identity hash (T25), reference receipt (T06), rights (T19), evidence
    // =========================================================================
    const q1Checks = [];

    // Compute actual SHA-256 if mediaPath given and actualArtifactSha256 omitted
    let verifiedActualSha = actualArtifactSha256;
    if (!verifiedActualSha && mediaPath && fs.existsSync(mediaPath)) {
      verifiedActualSha = sha256File(mediaPath);
    }

    // T25: generation log / take claims output_sha256 that doesn't match actual artifact hash!
    if (claimedSha && verifiedActualSha && String(claimedSha).toLowerCase() !== String(verifiedActualSha).toLowerCase()) {
      findings.push({
        layer: 'Q1_CONTRACT',
        class: 'FC_WRONG_TAKE',
        severity: 'critical',
        hardFail: true,
        confidence: 1.0,
        expected: claimedSha,
        observed: verifiedActualSha,
        evidence_refs: evidenceRefs,
        reason: 'Artifact SHA-256 mismatch against generation/take log (T25)'
      });
      q1Checks.push({ name: 'artifact_hash_integrity', ok: false });
    } else if (!claimedSha && !verifiedActualSha) {
      findings.push({
        layer: 'Q1_CONTRACT',
        class: 'FC_MISSING_EVIDENCE',
        severity: 'critical',
        hardFail: true,
        confidence: 1.0,
        expected: '64-hex SHA-256 output hash',
        observed: null,
        evidence_refs: evidenceRefs,
        reason: 'Missing output artifact hash evidence'
      });
      q1Checks.push({ name: 'artifact_hash_integrity', ok: false });
    } else {
      q1Checks.push({ name: 'artifact_hash_integrity', ok: true });
    }

    // T06: Reference receipt verification
    if (referenceReceipt) {
      const recCheck = verifyReferenceReceipt(referenceReceipt);
      q1Checks.push({ name: 'reference_receipt', ok: recCheck.ok, code: recCheck.code });
      if (!recCheck.ok) {
        findings.push({
          layer: 'Q1_CONTRACT',
          class: 'FC_MISSING_EVIDENCE',
          severity: 'critical',
          hardFail: true,
          confidence: 1.0,
          expected: referenceReceipt.expected_ref_ids || [],
          observed: referenceReceipt.applied_ref_ids || [],
          evidence_refs: evidenceRefs,
          reason: recCheck.reason
        });
      }
    }

    // T19: Rights verification
    const normRights = String(rightsStatus || 'UNKNOWN').trim().toUpperCase();
    if (FORBIDDEN_RIGHTS.has(normRights)) {
      findings.push({
        layer: 'Q1_CONTRACT',
        class: 'FC_RIGHTS_UNKNOWN',
        severity: 'critical',
        hardFail: true,
        confidence: 1.0,
        expected: 'APPROVED_COMMERCIAL',
        observed: normRights,
        evidence_refs: evidenceRefs,
        reason: `Rights status "${normRights}" blocks QC approval (T19)`
      });
      q1Checks.push({ name: 'rights_clearance', ok: false, rights_status: normRights });
    } else {
      q1Checks.push({ name: 'rights_clearance', ok: true, rights_status: normRights });
    }

    checks.push(...q1Checks);

    // =========================================================================
    // Q2 MEDIA: optional ffprobe + audio BGM check (T15) + clipping + freeze + duration
    // =========================================================================
    const q2Checks = [];
    let probe = mediaProbe || null;
    if (!probe && runFfprobe && mediaPath && fs.existsSync(mediaPath)) {
      probe = probeMediaWithFfprobe(mediaPath, this.ffprobeBin);
    }

    if (probe) {
      if (probe.ok === false || probe.corrupt_frames > 0 || probe.frozen_frames > 0) {
        findings.push({
          layer: 'Q2_MEDIA',
          class: 'FC_FRAME_FREEZE',
          severity: 'critical',
          hardFail: true,
          confidence: 1.0,
          expected: 'decodable media with 0 corrupt/frozen frames',
          observed: probe,
          evidence_refs: evidenceRefs,
          reason: probe.error || 'Corrupt or frozen frames detected in Q2 media probe'
        });
        q2Checks.push({ name: 'media_decode_integrity', ok: false });
      } else {
        q2Checks.push({ name: 'media_decode_integrity', ok: true });
      }

      const targetDur = Number(shotManifest.duration?.target_seconds || 0);
      const actualDur = Number(probe.duration_seconds || 0);
      if (targetDur > 0 && actualDur > 0) {
        const minDur = Number(shotManifest.duration?.min_seconds ?? targetDur * (1 - this.durationToleranceRatio));
        const maxDur = Number(shotManifest.duration?.max_seconds ?? targetDur * (1 + this.durationToleranceRatio));
        const durOk = actualDur >= minDur && actualDur <= maxDur;
        q2Checks.push({ name: 'shot_duration_bounds', ok: durOk, actual: actualDur, min: minDur, max: maxDur });
        if (!durOk) {
          findings.push({
            layer: 'Q2_MEDIA',
            class: 'FC_RUNTIME_MISMATCH',
            severity: 'critical',
            hardFail: true,
            confidence: 1.0,
            expected: `${minDur}s..${maxDur}s`,
            observed: `${actualDur}s`,
            evidence_refs: evidenceRefs,
            reason: `Clip duration ${actualDur}s outside approved shot window [${minDur}s, ${maxDur}s]`
          });
        }
      }
    }

    // T15: Prompt locks "no background music" (or music_intent === 'none') AND audio signal reports BGM!
    const promptStr = String(compiledPrompt || shotManifest.prompt || '');
    const requiresNoBgm =
      NO_BGM_PROMPT_RE.test(promptStr) ||
      String(shotManifest.audio?.music_intent || '').toLowerCase() === 'none';

    if (audioAnalysis && typeof audioAnalysis === 'object') {
      const bgmPresent =
        audioAnalysis.bgm_detected === true ||
        (Number.isFinite(Number(audioAnalysis.bgm_confidence)) &&
          Number(audioAnalysis.bgm_confidence) >= this.bgmConfidenceThreshold) ||
        (Number.isFinite(Number(audioAnalysis.music_energy_db)) &&
          Number(audioAnalysis.music_energy_db) > -25);

      if (requiresNoBgm && bgmPresent) {
        findings.push({
          layer: 'Q2_MEDIA',
          class: 'FC_UNWANTED_BGM',
          severity: 'major',
          hardFail: true,
          confidence: Number(audioAnalysis.bgm_confidence ?? 0.9),
          expected: 'no background music (dialogue/foley only)',
          observed: audioAnalysis,
          evidence_refs: evidenceRefs,
          reason: 'Audio QC detected unwanted background music despite "no background music" prompt lock (T15)'
        });
        q2Checks.push({ name: 'audio_no_bgm_check', ok: false });
      } else {
        q2Checks.push({ name: 'audio_no_bgm_check', ok: true });
      }

      if (Number.isFinite(Number(audioAnalysis.true_peak_dbtp)) && Number(audioAnalysis.true_peak_dbtp) > -0.1) {
        findings.push({
          layer: 'Q2_MEDIA',
          class: 'FC_AUDIO_CLIP',
          severity: 'major',
          hardFail: false,
          confidence: 1.0,
          expected: 'true_peak_dbtp <= -0.1',
          observed: audioAnalysis.true_peak_dbtp,
          evidence_refs: evidenceRefs,
          reason: `Audio true peak clipping detected (${audioAnalysis.true_peak_dbtp} dBTP)`
        });
        q2Checks.push({ name: 'audio_clipping_check', ok: false });
      }
    }

    checks.push(...q2Checks);

    // =========================================================================
    // Q3 SEMANTIC: Calibration drift guard (T23) + semantic findings
    // =========================================================================
    let calibrationStatus = null;
    let forcedUncertain = Boolean(uncertain);

    if (scorer && activeModelVersion) {
      calibrationStatus = checkCalibrationValidity(scorer, activeModelVersion);
      checks.push({ name: 'scorer_calibration_validity', ok: calibrationStatus.calibrated, status: calibrationStatus.status });
      if (!calibrationStatus.calibrated) {
        // Model/prompt drift -> scorer cannot auto-PASS or auto-retake; force REVIEW (T23 + T18)
        forcedUncertain = true;
      }
    }

    for (const sf of Array.isArray(semanticFindings) ? semanticFindings : []) {
      const code = sf.class || sf.class_id || sf.code;
      const spec = getFailureClass(code);
      findings.push({
        layer: 'Q3_SEMANTIC',
        class: code,
        severity: sf.severity || spec?.severity || 'major',
        hardFail: sf.hardFail ?? sf.hard_fail ?? (spec ? spec.hardFail : false),
        confidence: sf.confidence ?? 0.85,
        uncertain: Boolean(sf.uncertain),
        time_range: sf.time_range || null,
        expected: sf.expected ?? null,
        observed: sf.observed ?? null,
        evidence_refs: sf.evidence_refs || evidenceRefs,
        reason: sf.reason || spec?.description || 'Semantic finding'
      });
    }

    // =========================================================================
    // Q4 CONTINUITY: Cross-shot state comparison (T16) + explicit continuity findings
    // =========================================================================
    if (expectedState && observedState) {
      const expProps = Array.isArray(expectedState.props) ? expectedState.props : [];
      const obsProps = Array.isArray(observedState.props) ? observedState.props : [];
      const obsById = new Map(obsProps.map(p => [p.id, p]));
      for (const ep of expProps) {
        const op = obsById.get(ep.id);
        if (!op || (ep.owner !== undefined && op.owner !== ep.owner) || (ep.position && op.position !== ep.position)) {
          findings.push({
            layer: 'Q4_CONTINUITY',
            class: 'FC_PROP_CONTINUITY',
            severity: 'major',
            hardFail: false,
            confidence: 0.95,
            expected: ep,
            observed: op || null,
            evidence_refs: evidenceRefs,
            reason: `Prop continuity mismatch for "${ep.id}" between expected and observed state (T16)`
          });
        }
      }
    }

    for (const cf of Array.isArray(continuityFindings) ? continuityFindings : []) {
      const code = cf.class || cf.class_id || cf.code || 'FC_PROP_CONTINUITY';
      const spec = getFailureClass(code);
      findings.push({
        layer: 'Q4_CONTINUITY',
        class: code,
        severity: cf.severity || spec?.severity || 'major',
        hardFail: cf.hardFail ?? cf.hard_fail ?? (spec ? spec.hardFail : false),
        confidence: cf.confidence ?? 0.9,
        uncertain: Boolean(cf.uncertain),
        time_range: cf.time_range || null,
        expected: cf.expected ?? null,
        observed: cf.observed ?? null,
        evidence_refs: cf.evidence_refs || evidenceRefs,
        reason: cf.reason || spec?.description || 'Continuity finding'
      });
    }

    // =========================================================================
    // Q5 CREATIVE / COMMERCIAL: 100-pt Rubric + Hard Fail Veto + Tier Enforcement
    // =========================================================================
    const rubric = evaluateRubric({
      axisScores,
      naAxes,
      findings,
      uncertain: forcedUncertain,
      confidence
    });

    const tier = VERIFICATION_TIERS[verificationTier] || VERIFICATION_TIERS.AUTO_SUGGESTED;

    // Determine final verdict
    let verdict = rubric.verdict;
    if (tier === VERIFICATION_TIERS.HUMAN_VERIFIED && humanVerdict) {
      const hv = String(humanVerdict).toUpperCase();
      // Even human override cannot waive Q1 critical contract/rights/hash hard fails!
      const q1HardFail = findings.some(f => f.layer === 'Q1_CONTRACT' && f.hardFail);
      if (q1HardFail && hv === 'PASS') {
        verdict = 'BLOCKED';
      } else if (['PASS', 'FAIL', 'REVIEW', 'BLOCKED'].includes(hv)) {
        verdict = hv;
      }
    } else if (findings.some(f => f.layer === 'Q1_CONTRACT' && f.hardFail)) {
      verdict = 'BLOCKED';
    }

    // AUTO_SUGGESTED can NEVER authorize release autonomously!
    const autoReleaseAllowed =
      verdict === 'PASS' &&
      tier === VERIFICATION_TIERS.HUMAN_VERIFIED &&
      !forcedUncertain &&
      findings.every(f => !f.hardFail);

    const qcId = `QC_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const reviewedAt = new Date().toISOString();
    const effectiveScorer = scorer
      ? { ...scorer }
      : {
          model: 'deterministic_rules_v3',
          version: this.policyVersion,
          prompt_version: 'qc-v3.0',
          calibrated_at: null
        };

    return {
      qc_id: qcId,
      project_id: effProjectId,
      shot_id: effShotId,
      take_id: effTakeId,
      output_sha256: verifiedActualSha || claimedSha || null,
      policy_version: this.policyVersion,
      verification_tier: tier,
      verdict_source: tier,
      scorer: effectiveScorer,
      calibration_status: calibrationStatus,
      layers: {
        Q1_contract: { ok: !findings.some(f => f.layer === 'Q1_CONTRACT'), checks: q1Checks },
        Q2_media: { ok: !findings.some(f => f.layer === 'Q2_MEDIA'), checks: q2Checks, probe },
        Q3_semantic: { ok: !findings.some(f => f.layer === 'Q3_SEMANTIC'), calibration_status: calibrationStatus },
        Q4_continuity: { ok: !findings.some(f => f.layer === 'Q4_CONTINUITY') },
        Q5_creative_commercial: { ok: rubric.verdict === 'PASS', rubric }
      },
      checks,
      findings,
      rubric,
      decision: verdict,
      verdict,
      auto_retake_allowed: false,
      auto_release_allowed: autoReleaseAllowed,
      reviewer_id: reviewerId,
      human_verdict: humanVerdict,
      created_at: reviewedAt,
      reviewed_at: reviewedAt
    };
  }
}

export default QCEngine;
