/**
 * FilmOS SOP V3.0 — Project Economics Calculator (Section 8.1)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Rules:
 * - C_total includes ALL 11 real cost components (local GPU / electricity / labor are NEVER 0 by assumption).
 * - cost_per_approved_minute returns null with status: 'NO_APPROVED_MASTER' when approved_master_seconds <= 0
 *   (NEVER divides by failed or unapproved footage!).
 */

export const COST_COMPONENTS = Object.freeze([
  'C_story',
  'C_assets',
  'C_draft',
  'C_master',
  'C_retake',
  'C_audio_vfx',
  'C_qc',
  'C_storage_network',
  'C_labor',
  'C_hardware_electricity',
  'C_other'
]);

function round6(n) {
  return Number(n.toFixed(6));
}

export function computeProjectEconomics(costs = {}, metrics = {}) {
  const breakdown = {};
  let total = 0;

  for (const key of COST_COMPONENTS) {
    const raw = costs[key] ?? 0;
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) {
      throw new Error(`Invalid cost component "${key}": must be a finite number >= 0 (got ${raw})`);
    }
    breakdown[key] = round6(val);
    total += val;
  }

  const C_total = round6(total);
  const approvedMasterSeconds = Number(metrics.approved_master_seconds ?? 0);
  const approvedRequiredShots = Number(metrics.approved_required_shots ?? 0);
  const firstPassApprovedShots = Number(metrics.first_pass_approved_shots ?? 0);
  const firstAttemptShots = Number(metrics.first_attempt_shots ?? 0);
  const retakeShots = Number(metrics.retake_shots ?? 0);
  const attemptedShots = Number(metrics.attempted_shots ?? 0);
  const reusedApprovedAssetUses = Number(metrics.reused_approved_asset_uses ?? 0);
  const eligibleReusableAssetUses = Number(metrics.eligible_reusable_asset_uses ?? 0);
  const productionHours = Number(metrics.production_hours ?? 0);

  const hasApprovedMaster = Number.isFinite(approvedMasterSeconds) && approvedMasterSeconds > 0;
  const approvedMinutes = hasApprovedMaster ? approvedMasterSeconds / 60 : 0;

  const cost_per_approved_minute = hasApprovedMaster
    ? round6(C_total / approvedMinutes)
    : null;

  const cost_per_approved_shot =
    Number.isFinite(approvedRequiredShots) && approvedRequiredShots > 0
      ? round6(C_total / approvedRequiredShots)
      : null;

  const first_pass_yield =
    Number.isFinite(firstAttemptShots) && firstAttemptShots > 0
      ? round6(firstPassApprovedShots / firstAttemptShots)
      : null;

  const retake_rate =
    Number.isFinite(attemptedShots) && attemptedShots > 0
      ? round6(retakeShots / attemptedShots)
      : null;

  const reuse_rate =
    Number.isFinite(eligibleReusableAssetUses) && eligibleReusableAssetUses > 0
      ? round6(reusedApprovedAssetUses / eligibleReusableAssetUses)
      : null;

  const throughput_approved_min_per_hour =
    hasApprovedMaster && Number.isFinite(productionHours) && productionHours > 0
      ? round6(approvedMinutes / productionHours)
      : null;

  return {
    status: hasApprovedMaster ? 'OK' : 'NO_APPROVED_MASTER',
    currency: costs.currency || metrics.currency || 'USD',
    C_total,
    breakdown,
    approved_master_seconds: hasApprovedMaster ? approvedMasterSeconds : 0,
    approved_master_minutes: round6(approvedMinutes),
    cost_per_approved_minute,
    cost_per_approved_shot,
    first_pass_yield,
    retake_rate,
    reuse_rate,
    throughput_approved_min_per_hour,
    failed_attempts_included_in_total: true
  };
}
