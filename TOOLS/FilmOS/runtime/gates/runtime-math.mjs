/**
 * FilmOS SOP V3.0 — Timeline Runtime Math Verifier (SOP V3 Section 8.1, T24)
 * Formula: T_master = sum(usable_take_duration) - sum(video_overlap) + sum(planned_additions)
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

function extractUsableDuration(seg) {
  if (!seg || typeof seg !== 'object') return NaN;
  if (typeof seg.usable_take_duration === 'number') return seg.usable_take_duration;
  if (typeof seg.usableDurationSec === 'number') return seg.usableDurationSec;
  if (typeof seg.trimmedDurSec === 'number') return seg.trimmedDurSec;
  if (typeof seg.duration_sec === 'number') {
    const trimIn = Number(seg.trim_in_sec ?? seg.trimInSec ?? 0);
    const trimOut = Number(seg.trim_out_sec ?? seg.trimOutSec ?? 0);
    return seg.duration_sec - trimIn - trimOut;
  }
  if (typeof seg.clip_duration_sec === 'number') {
    const trim = Number(seg.trim_sec ?? 0);
    return seg.clip_duration_sec - trim;
  }
  return NaN;
}

function extractOverlap(seg) {
  if (!seg || typeof seg !== 'object') return 0;
  const val = seg.video_overlap ?? seg.overlap_sec ?? seg.transition_overlap_sec ?? seg.transitionOverlapSec ?? 0;
  return Number(val);
}

function extractAddition(seg) {
  if (!seg || typeof seg !== 'object') return 0;
  const val = seg.planned_addition ?? seg.planned_additions ?? seg.addition_sec ?? 0;
  return Number(val);
}

/**
 * Computes planned master runtime and enforces tolerance against targetDurationSec.
 * Fail-closed: invalid inputs or deviation > tolerancePct -> BLOCKED + FC_RUNTIME_MISMATCH.
 */
export function computePlannedRuntime(timelineSegments, {
  targetDurationSec,
  tolerancePct = 0.03,
  plannedAdditionsSec = 0,
} = {}) {
  const target = Number(targetDurationSec);
  const tol = Number(tolerancePct);
  const globalAdd = Number(plannedAdditionsSec || 0);

  if (!Array.isArray(timelineSegments) || timelineSegments.length === 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      planned_sec: 0,
      target_sec: Number.isFinite(target) ? target : 0,
      usable_total_sec: 0,
      overlap_total_sec: 0,
      additions_total_sec: globalAdd,
      delta_sec: Number.isFinite(target) ? -target : 0,
      delta_pct: 1,
      tolerance_pct: Number.isFinite(tol) ? tol : 0.03,
      failure_class: 'FC_RUNTIME_MISMATCH',
      error: 'timelineSegments must be a non-empty array',
    };
  }

  if (!Number.isFinite(target) || target <= 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      planned_sec: 0,
      target_sec: target,
      usable_total_sec: 0,
      overlap_total_sec: 0,
      additions_total_sec: globalAdd,
      delta_sec: 0,
      delta_pct: 1,
      tolerance_pct: tol,
      failure_class: 'FC_RUNTIME_MISMATCH',
      error: `targetDurationSec must be > 0 (got ${targetDurationSec})`,
    };
  }

  if (!Number.isFinite(tol) || tol < 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      planned_sec: 0,
      target_sec: target,
      usable_total_sec: 0,
      overlap_total_sec: 0,
      additions_total_sec: globalAdd,
      delta_sec: 0,
      delta_pct: 1,
      tolerance_pct: tol,
      failure_class: 'FC_RUNTIME_MISMATCH',
      error: `tolerancePct must be >= 0 (got ${tolerancePct})`,
    };
  }

  let usableTotal = 0;
  let overlapTotal = 0;
  let additionsTotal = globalAdd;

  for (let i = 0; i < timelineSegments.length; i++) {
    const seg = timelineSegments[i];
    const usable = extractUsableDuration(seg);
    const overlap = extractOverlap(seg);
    const addition = extractAddition(seg);

    if (!Number.isFinite(usable) || usable <= 0 || !Number.isFinite(overlap) || overlap < 0 || !Number.isFinite(addition) || addition < 0) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        planned_sec: 0,
        target_sec: target,
        usable_total_sec: Number(usableTotal.toFixed(4)),
        overlap_total_sec: Number(overlapTotal.toFixed(4)),
        additions_total_sec: Number(additionsTotal.toFixed(4)),
        delta_sec: -target,
        delta_pct: 1,
        tolerance_pct: tol,
        failure_class: 'FC_RUNTIME_MISMATCH',
        error: `Invalid segment timing at index ${i} (usable=${usable}, overlap=${overlap}, addition=${addition})`,
      };
    }

    usableTotal += usable;
    overlapTotal += overlap;
    additionsTotal += addition;
  }

  const plannedSec = Number((usableTotal - overlapTotal + additionsTotal).toFixed(4));
  const deltaSec = Number((plannedSec - target).toFixed(4));
  const deltaPct = Number((Math.abs(deltaSec) / target).toFixed(6));
  const ok = plannedSec > 0 && deltaPct <= tol + 1e-9;

  return {
    ok,
    verdict: ok ? 'PASS' : 'BLOCKED',
    planned_sec: plannedSec,
    target_sec: target,
    usable_total_sec: Number(usableTotal.toFixed(4)),
    overlap_total_sec: Number(overlapTotal.toFixed(4)),
    additions_total_sec: Number(additionsTotal.toFixed(4)),
    delta_sec: deltaSec,
    delta_pct: deltaPct,
    tolerance_pct: tol,
    failure_class: ok ? null : 'FC_RUNTIME_MISMATCH',
  };
}
