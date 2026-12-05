/**
 * FilmOS SOP V3.0 — QC Scorer Calibration Tracker & Drift Guard (Section 06 / T23)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Rules:
 * - Tracks scorer { model, version, prompt_version, calibrated_at }.
 * - Computes precision, recall, f1, confusion_matrix { tp, fp, fn, tn }, support, abstain_rate.
 * - Model / version / prompt_version change -> RECALIBRATION_REQUIRED & auto_retake_allowed: false (T23!).
 * - Calibrated status requires minimum support AND precision >= 0.90 AND recall >= 0.85.
 * - Auto-retake recommendation requires precision >= 0.95 + minimum support + explicit human policy flag,
 *   and NEVER enables autonomous paid spend (autonomous_paid_spend_allowed is ALWAYS false!).
 */

function round6(n) {
  return Number(n.toFixed(6));
}

/**
 * Pure check for model/version/prompt_version calibration validity (T23).
 */
export function checkCalibrationValidity(scorer, activeModelVersion, opts = {}) {
  const reasons = [];

  if (!scorer || typeof scorer !== 'object') {
    return {
      calibrated: false,
      status: 'RECALIBRATION_REQUIRED',
      auto_retake_allowed: false,
      autonomous_paid_spend_allowed: false,
      reasons: ['SCORER_METADATA_MISSING']
    };
  }
  if (!activeModelVersion || typeof activeModelVersion !== 'object') {
    return {
      calibrated: false,
      status: 'RECALIBRATION_REQUIRED',
      auto_retake_allowed: false,
      autonomous_paid_spend_allowed: false,
      reasons: ['ACTIVE_MODEL_VERSION_MISSING']
    };
  }

  if (!scorer.calibrated_at) {
    reasons.push('NEVER_CALIBRATED');
  }

  const drift = {};
  if (scorer.model !== activeModelVersion.model) {
    reasons.push('MODEL_CHANGED');
    drift.model = { calibrated: scorer.model ?? null, active: activeModelVersion.model ?? null };
  }
  if (scorer.version !== activeModelVersion.version) {
    reasons.push('MODEL_VERSION_CHANGED');
    drift.version = { calibrated: scorer.version ?? null, active: activeModelVersion.version ?? null };
  }
  if (scorer.prompt_version !== activeModelVersion.prompt_version) {
    reasons.push('PROMPT_VERSION_CHANGED');
    drift.prompt_version = {
      calibrated: scorer.prompt_version ?? null,
      active: activeModelVersion.prompt_version ?? null
    };
  }

  if (opts.maxAgeDays && scorer.calibrated_at) {
    const calMs = Date.parse(scorer.calibrated_at);
    const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
    if (!Number.isFinite(calMs) || nowMs - calMs > Number(opts.maxAgeDays) * 86_400_000) {
      reasons.push('CALIBRATION_EXPIRED');
    }
  }

  if (reasons.length > 0) {
    return {
      calibrated: false,
      status: 'RECALIBRATION_REQUIRED',
      auto_retake_allowed: false,
      autonomous_paid_spend_allowed: false,
      reasons,
      drift
    };
  }

  return {
    calibrated: true,
    status: 'CALIBRATED_VALID',
    auto_retake_allowed: Boolean(opts.autoRetakeQualified && opts.humanPolicyAutoRetakeApproved),
    autonomous_paid_spend_allowed: false,
    reasons: [],
    drift: {}
  };
}

export class CalibrationTracker {
  constructor(options = {}) {
    this.scorer = {
      model: options.model || null,
      version: options.version || null,
      prompt_version: options.prompt_version || null,
      calibrated_at: options.calibrated_at || null
    };
    this.minSupport = Math.max(1, Number(options.minSupport ?? 20));
    this.minPrecision = Number(options.minPrecision ?? 0.90);
    this.minRecall = Number(options.minRecall ?? 0.85);
    this.autoRetakePrecision = Number(options.autoRetakePrecision ?? 0.95);
    this.humanPolicyAutoRetakeApproved = Boolean(options.humanPolicyAutoRetakeApproved);
    this._samples = [];
  }

  /**
   * Add a human-verified labeled sample: { actual: boolean, predicted: boolean|null, abstained?: boolean, failure_class?: string }
   */
  recordSample(sample) {
    if (!sample || typeof sample !== 'object' || typeof sample.actual !== 'boolean') {
      throw new Error('Calibration sample requires boolean human-verified "actual" ground truth');
    }
    const abstained = Boolean(sample.abstained) || sample.predicted === null || sample.predicted === undefined;
    this._samples.push({
      actual: sample.actual,
      predicted: abstained ? null : Boolean(sample.predicted),
      abstained,
      failure_class: sample.failure_class || 'ALL',
      recorded_at: new Date().toISOString()
    });
  }

  recordBatch(samples = []) {
    for (const s of samples) this.recordSample(s);
  }

  computeMetrics(samples = this._samples) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;
    let abstained = 0;

    for (const s of samples) {
      if (s.abstained || s.predicted === null) {
        abstained += 1;
        continue;
      }
      if (s.predicted === true && s.actual === true) tp += 1;
      else if (s.predicted === true && s.actual === false) fp += 1;
      else if (s.predicted === false && s.actual === true) fn += 1;
      else tn += 1;
    }

    const total = samples.length;
    const decided = tp + fp + fn + tn;
    const precision = tp + fp > 0 ? round6(tp / (tp + fp)) : null;
    const recall = tp + fn > 0 ? round6(tp / (tp + fn)) : null;
    const f1 =
      precision !== null && recall !== null && precision + recall > 0
        ? round6((2 * precision * recall) / (precision + recall))
        : null;
    const abstain_rate = total > 0 ? round6(abstained / total) : 0;

    const hasSupport = decided >= this.minSupport;
    const meetsCalibration =
      hasSupport &&
      precision !== null &&
      recall !== null &&
      precision >= this.minPrecision &&
      recall >= this.minRecall;

    const autoRetakeQualified =
      meetsCalibration &&
      precision >= this.autoRetakePrecision &&
      this.humanPolicyAutoRetakeApproved === true;

    return {
      scorer: { ...this.scorer },
      support: total,
      decided_support: decided,
      min_support_required: this.minSupport,
      confusion_matrix: { tp, fp, fn, tn },
      precision,
      recall,
      f1,
      abstain_rate,
      calibrated: meetsCalibration,
      status: meetsCalibration ? 'CALIBRATED' : 'UNcalibrated_INSUFFICIENT_OR_BELOW_TARGET'.toUpperCase(),
      auto_retake_recommended: autoRetakeQualified,
      autonomous_paid_spend_allowed: false
    };
  }

  finalizeCalibration(calibratedAt = new Date().toISOString()) {
    const metrics = this.computeMetrics();
    if (metrics.calibrated) {
      this.scorer.calibrated_at = calibratedAt;
      metrics.scorer = { ...this.scorer };
    }
    return metrics;
  }

  checkValidity(activeModelVersion, opts = {}) {
    const metrics = this.computeMetrics();
    if (!metrics.calibrated) {
      return {
        calibrated: false,
        status: 'RECALIBRATION_REQUIRED',
        auto_retake_allowed: false,
        autonomous_paid_spend_allowed: false,
        reasons: ['BELOW_CALIBRATION_THRESHOLD_OR_INSUFFICIENT_SUPPORT'],
        metrics
      };
    }
    return {
      ...checkCalibrationValidity(this.scorer, activeModelVersion, {
        ...opts,
        autoRetakeQualified: metrics.auto_retake_recommended,
        humanPolicyAutoRetakeApproved: this.humanPolicyAutoRetakeApproved
      }),
      metrics
    };
  }
}

export default CalibrationTracker;
