/**
 * FilmOS SOP V3.0 — 100-Point QC Rubric Evaluator (Section 06 / T18 / AF-ERR-99)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Weights (sum = 100):
 *   story_beat: 15, identity: 20, continuity: 20, motion_anatomy: 15,
 *   composition_look: 10, audio_dialogue: 10, pacing_edit: 10
 *
 * Hard Rules:
 * - uncertain === true OR confidence < minConfidence -> verdict: 'REVIEW'
 *   (NEVER PASS, NEVER auto-retake, NEVER release — solves T18!).
 * - Any hard-fail finding -> verdict: 'FAIL' (cannot be rescued by high average score!).
 * - Undocumented N/A axis -> rejected (prevents dropping low-scoring axes!).
 * - Candidate PASS ONLY if normalized_total >= 85 AND every applicable axis >= 70
 *   AND 0 hard fails AND uncertain === false.
 */

import { isHardFailClass } from './failure-classes.mjs';

export const RUBRIC_WEIGHTS = Object.freeze({
  story_beat: 15,
  identity: 20,
  continuity: 20,
  motion_anatomy: 15,
  composition_look: 10,
  audio_dialogue: 10,
  pacing_edit: 10
});

export const PASS_TOTAL_THRESHOLD = 85;
export const PASS_AXIS_MINIMUM = 70;

export function evaluateRubric({
  axisScores = {},
  naAxes = {},
  findings = [],
  uncertain = false,
  confidence = 1.0,
  minConfidence = 0.75
} = {}) {
  const axes = Object.keys(RUBRIC_WEIGHTS);
  const undocumentedNa = [];
  const documentedNa = {};
  const applicableAxes = [];

  for (const axis of axes) {
    if (Object.prototype.hasOwnProperty.call(naAxes, axis) && naAxes[axis] !== undefined && naAxes[axis] !== false && naAxes[axis] !== null) {
      const reason = naAxes[axis];
      if (typeof reason !== 'string' || reason.trim().length < 3) {
        undocumentedNa.push(axis);
      } else {
        documentedNa[axis] = reason.trim();
      }
    } else {
      applicableAxes.push(axis);
    }
  }

  if (undocumentedNa.length > 0) {
    return {
      ok: false,
      verdict: 'FAIL',
      code: 'UNDOCUMENTED_NA_AXIS',
      reason: `N/A axes require an explicit documented rationale (>=3 chars): ${undocumentedNa.join(', ')}`,
      undocumented_na_axes: undocumentedNa,
      normalized_total: null,
      auto_retake_allowed: false,
      auto_release_allowed: false
    };
  }

  if (applicableAxes.length === 0) {
    return {
      ok: false,
      verdict: 'REVIEW',
      code: 'NO_APPLICABLE_AXES',
      reason: 'All rubric axes marked N/A; human review required',
      normalized_total: null,
      auto_retake_allowed: false,
      auto_release_allowed: false
    };
  }

  // Re-normalize weights across applicable axes so total applicable weight = 100
  const rawApplicableWeightSum = applicableAxes.reduce((acc, a) => acc + RUBRIC_WEIGHTS[a], 0);
  const normalizedWeights = {};
  for (const a of applicableAxes) {
    normalizedWeights[a] = Number(((RUBRIC_WEIGHTS[a] / rawApplicableWeightSum) * 100).toFixed(6));
  }

  // Evaluate hard-fail findings FIRST (cannot be rescued by high score!)
  const findingList = Array.isArray(findings) ? findings : [];
  const hardFails = findingList.filter(
    f =>
      f &&
      (f.hardFail === true ||
        f.hard_fail === true ||
        f.severity === 'critical' ||
        isHardFailClass(f.class || f.class_id || f.code))
  );
  const uncertainFinding = findingList.some(f => f && f.uncertain === true);

  // Score applicable axes (0..100 each)
  const missingAxes = [];
  const belowMinAxes = [];
  const scoredAxes = {};
  let weightedSum = 0;

  for (const a of applicableAxes) {
    const raw = axisScores[a];
    if (raw === undefined || raw === null || !Number.isFinite(Number(raw))) {
      missingAxes.push(a);
      continue;
    }
    const clamped = Math.max(0, Math.min(100, Number(raw)));
    scoredAxes[a] = clamped;
    weightedSum += (clamped * normalizedWeights[a]) / 100;
    if (clamped < PASS_AXIS_MINIMUM) {
      belowMinAxes.push({ axis: a, score: clamped, minimum: PASS_AXIS_MINIMUM });
    }
  }

  const normalizedTotal = missingAxes.length === 0 ? Number(weightedSum.toFixed(4)) : null;
  const lowConfidence = !Number.isFinite(Number(confidence)) || Number(confidence) < Number(minConfidence);
  const isUncertain = Boolean(uncertain) || uncertainFinding || lowConfidence || missingAxes.length > 0;

  // Hard fail ALWAYS overrides average score -> FAIL
  if (hardFails.length > 0) {
    return {
      ok: false,
      verdict: 'FAIL',
      code: 'HARD_FAIL_VETO',
      reason: `Hard fail finding(s) block PASS regardless of rubric score: ${hardFails.map(f => f.class || f.class_id || f.code || 'HARD_FAIL').join(', ')}`,
      normalized_total: normalizedTotal,
      normalized_weights: normalizedWeights,
      axis_scores: scoredAxes,
      na_axes: documentedNa,
      below_min_axes: belowMinAxes,
      hard_fail_count: hardFails.length,
      hard_fails: hardFails,
      uncertain: isUncertain,
      auto_retake_allowed: false,
      auto_release_allowed: false
    };
  }

  // T18 / AF-ERR-99: Uncertain or low-confidence -> REVIEW (NEVER PASS, NEVER auto-retake, NEVER release!)
  if (isUncertain) {
    const reasons = [];
    if (uncertain) reasons.push('explicit uncertain flag');
    if (uncertainFinding) reasons.push('uncertain finding present');
    if (lowConfidence) reasons.push(`confidence ${confidence} < minConfidence ${minConfidence}`);
    if (missingAxes.length > 0) reasons.push(`missing scores for applicable axes: ${missingAxes.join(', ')}`);
    return {
      ok: false,
      verdict: 'REVIEW',
      code: 'UNCERTAIN_REVIEW_REQUIRED',
      reason: `Uncertain evaluation routed to human REVIEW (never PASS / never auto-retake / never release): ${reasons.join('; ')}`,
      normalized_total: normalizedTotal,
      normalized_weights: normalizedWeights,
      axis_scores: scoredAxes,
      na_axes: documentedNa,
      missing_axes: missingAxes,
      below_min_axes: belowMinAxes,
      hard_fail_count: 0,
      uncertain: true,
      auto_retake_allowed: false,
      auto_release_allowed: false
    };
  }

  // Candidate PASS check: total >= 85 AND every applicable axis >= 70 AND 0 hard fails AND not uncertain
  const passesTotal = normalizedTotal >= PASS_TOTAL_THRESHOLD;
  const passesAllAxes = belowMinAxes.length === 0;
  const passed = passesTotal && passesAllAxes;

  return {
    ok: passed,
    verdict: passed ? 'PASS' : 'FAIL',
    code: passed
      ? 'RUBRIC_CANDIDATE_PASS'
      : (!passesTotal ? 'RUBRIC_TOTAL_BELOW_THRESHOLD' : 'RUBRIC_AXIS_BELOW_MINIMUM'),
    reason: passed
      ? `Candidate PASS: total ${normalizedTotal} >= ${PASS_TOTAL_THRESHOLD} and all applicable axes >= ${PASS_AXIS_MINIMUM}`
      : `Rubric FAIL: total=${normalizedTotal} (min ${PASS_TOTAL_THRESHOLD}), belowMinAxes=${belowMinAxes.map(x => `${x.axis}:${x.score}`).join(',') || 'none'}`,
    normalized_total: normalizedTotal,
    normalized_weights: normalizedWeights,
    axis_scores: scoredAxes,
    na_axes: documentedNa,
    below_min_axes: belowMinAxes,
    hard_fail_count: 0,
    uncertain: false,
    auto_retake_allowed: false,
    auto_release_allowed: false
  };
}

export default evaluateRubric;
