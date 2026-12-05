/**
 * FilmOS SOP V3.0 — Retake Ladder L1–L7 & 2-Strike Stop Rule (Section 06 / AF-ERR-99)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Rules:
 * - Same failureClass repeated >= 2 times on the same shot -> ESCALATE_STOP_REVIEW (bans infinite reroll!).
 * - Total attempts >= takeLimit -> ESCALATE_TAKE_LIMIT.
 * - Recommends cheapest valid level L1..L7; levels L4..L7 explicitly marked paid: true & approval_required: true.
 */

import { getFailureClass } from './failure-classes.mjs';

export const RETAKE_LEVELS = Object.freeze([
  Object.freeze({
    level: 1,
    code: 'L1',
    name: 'manifest_log_adapter_fix',
    paid: false,
    approval_required: false,
    description: 'Fix data, manifest, selected_take mapping, log, or adapter issue without re-rendering'
  }),
  Object.freeze({
    level: 2,
    code: 'L2',
    name: 'local_postprod_edit_audio_color',
    paid: false,
    approval_required: false,
    description: 'Adjust trim, cut point, audio stem removal/ducking, color balance, or crop locally'
  }),
  Object.freeze({
    level: 3,
    code: 'L3',
    name: 'targeted_region_composite',
    paid: false,
    approval_required: false,
    description: 'Targeted small-region cleanup, inpaint, or compositing with rights & QC verification'
  }),
  Object.freeze({
    level: 4,
    code: 'L4',
    name: 'reference_anchor_prompt_delta_draft',
    paid: true,
    approval_required: true,
    description: 'Update reference binding, anchor frame, or shot prompt with explicit delta; test draft first'
  }),
  Object.freeze({
    level: 5,
    code: 'L5',
    name: 'reblock_split_or_previs',
    paid: true,
    approval_required: true,
    description: 'Simplify shot, split action into two beats, change blocking, or use 3D clay previs/rig'
  }),
  Object.freeze({
    level: 6,
    code: 'L6',
    name: 'switch_approved_provider_model',
    paid: true,
    approval_required: true,
    description: 'Route shot to an alternate capability-verified and approved provider/model'
  }),
  Object.freeze({
    level: 7,
    code: 'L7',
    name: 'controlled_script_revision',
    paid: true,
    approval_required: true,
    description: 'Controlled script revision with formal human approval and downstream dependency invalidation'
  })
]);

function countSameFailure(history, failureClass) {
  let count = 0;
  for (const item of history) {
    if (!item || typeof item !== 'object') continue;
    const direct = item.failureClass || item.failure_class || item.class || item.class_id;
    if (direct === failureClass) {
      count += 1;
      continue;
    }
    if (Array.isArray(item.findings) && item.findings.some(f => (f?.class || f?.class_id || f?.code) === failureClass)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Compute cheapest compliant retake action from L1..L7 with 2-strike & takeLimit hard stops.
 */
export function planRetake({
  shotId,
  failureClass,
  history = [],
  takeLimit = 3,
  proposedDelta = null
} = {}) {
  const attempts = Array.isArray(history) ? history : [];
  const fc = getFailureClass(failureClass);
  const sameErrorCount = countSameFailure(attempts, failureClass);

  // Rule 1: 2-strike stop rule — NEVER reroll infinitely on the same error!
  if (sameErrorCount >= 2) {
    return {
      ok: false,
      shot_id: shotId || null,
      failure_class: failureClass || null,
      action: 'ESCALATE_STOP_REVIEW',
      code: 'STOP_RULE_2_STRIKES',
      reason: `Failure class "${failureClass}" occurred ${sameErrorCount} times on shot "${shotId}"; stop and perform root-cause review (no blind reroll)`,
      same_error_count: sameErrorCount,
      attempts_used: attempts.length,
      take_limit: takeLimit,
      level: null,
      level_code: null,
      paid: false,
      approval_required: true,
      money_gate_required: false
    };
  }

  // Rule 2: Hard takeLimit escalation
  if (attempts.length >= Number(takeLimit)) {
    return {
      ok: false,
      shot_id: shotId || null,
      failure_class: failureClass || null,
      action: 'ESCALATE_TAKE_LIMIT',
      code: 'TAKE_LIMIT_REACHED',
      reason: `Shot "${shotId}" reached take_limit (${attempts.length}/${takeLimit}); human escalation required`,
      same_error_count: sameErrorCount,
      attempts_used: attempts.length,
      take_limit: takeLimit,
      level: null,
      level_code: null,
      paid: false,
      approval_required: true,
      money_gate_required: false
    };
  }

  // Rule 3: Cheapest valid level L1..L7; if this error already failed once at level k, escalate to k+1
  let targetLevel = fc ? fc.defaultRetakeLevel : 4;
  if (sameErrorCount === 1) {
    const prevLevels = attempts
      .filter(a => {
        const direct = a?.failureClass || a?.failure_class || a?.class;
        return direct === failureClass || (Array.isArray(a?.findings) && a.findings.some(f => (f?.class || f?.code) === failureClass));
      })
      .map(a => Number(a?.level || 0))
      .filter(n => n > 0);
    const maxPrev = prevLevels.length ? Math.max(...prevLevels) : targetLevel;
    targetLevel = Math.min(7, Math.max(targetLevel, maxPrev) + 1);
  }

  const spec = RETAKE_LEVELS[targetLevel - 1] || RETAKE_LEVELS[3];
  const isPaid = spec.level >= 4;

  return {
    ok: true,
    shot_id: shotId || null,
    failure_class: failureClass || null,
    action: isPaid ? 'PROPOSE_PAID_RETAKE' : 'EXECUTE_LOCAL_FIX',
    code: `RETAKE_${spec.code}`,
    level: spec.level,
    level_code: spec.code,
    level_name: spec.name,
    description: spec.description,
    paid: isPaid,
    approval_required: isPaid,
    money_gate_required: isPaid,
    same_error_count: sameErrorCount,
    attempts_used: attempts.length,
    take_limit: takeLimit,
    proposed_delta: proposedDelta,
    requires_explicit_delta: isPaid
  };
}

export default planRetake;
