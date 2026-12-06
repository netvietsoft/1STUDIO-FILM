#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.2 Calibration & Human Verdict Corpus Pipeline (corpus v2)
 * Task: V32-05
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO hardcoded paths.
 * Guarantees:
 * - Binds every human verdict strictly to (episode_id, shot_id, take_id, output_sha256).
 * - Enforces deterministic 30 / 20 calibration vs blind-holdout split keyed by subject identity
 *   so ZERO leakage occurs across splits (even when multiple checks exist per take).
 * - Computes exact false_pass_rate, precision, recall, coverage_n, and calibration_ready
 *   (ALWAYS false when N < 50!).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EXIT_CODES } from '../runtime/doctor.mjs';
import { computeCanonicalSha256, SHA256_HEX_RE, VERDICTS } from '../contracts/index.mjs';

export const CALIBRATION_VERSION = 'film-core-calibration/3.2.0';
export const CORPUS_V2_SCHEMA_VERSION = '2.0.0';
export const MIN_CALIBRATION_CORPUS_N = 50;
export const DEFAULT_CALIBRATION_SPLIT_MIN = 30;
export const DEFAULT_HOLDOUT_SPLIT_MIN = 20;

const HUMAN_VERDICTS = Object.freeze(['PASS', 'FAIL']);
const PLACEHOLDER_RE = /<[^>]+>|\b(?:TODO|TBD|FIXME|PLACEHOLDER)\b/i;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function makeSubjectKey(record) {
  return `${record.episode_id}::${record.shot_id}::${record.take_id}::${record.output_sha256}`;
}

/**
 * Strictly validate a corpus v2 human verdict record bound to (episode_id, shot_id, take_id, output_sha256).
 */
export function validateHumanVerdictRecord(record) {
  const errors = [];
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return { ok: false, errors: ['Record must be a plain JSON object'] };
  }

  for (const field of ['episode_id', 'shot_id', 'take_id', 'reviewer_id']) {
    const val = record[field];
    if (typeof val !== 'string' || val.trim().length === 0) {
      errors.push(`$.${field}: required non-empty string`);
    } else if (PLACEHOLDER_RE.test(val)) {
      errors.push(`$.${field}: placeholder value rejected`);
    }
  }

  const sha = record.output_sha256;
  if (typeof sha !== 'string' || !SHA256_HEX_RE.test(sha)) {
    errors.push('$.output_sha256: must be a valid 64-character lowercase hex SHA-256 digest');
  }

  const humanVerdict = typeof record.human_verdict === 'string' ? record.human_verdict.toUpperCase() : null;
  if (!humanVerdict || !HUMAN_VERDICTS.includes(humanVerdict)) {
    errors.push(`$.human_verdict: must be one of [${HUMAN_VERDICTS.join(', ')}]`);
  }

  const detectorVerdict = typeof record.detector_verdict === 'string' ? record.detector_verdict.toUpperCase() : null;
  if (!detectorVerdict || !VERDICTS.includes(detectorVerdict)) {
    errors.push(`$.detector_verdict: must be one of [${VERDICTS.join(', ')}]`);
  }

  if (record.reviewed_at !== undefined && record.reviewed_at !== null) {
    if (typeof record.reviewed_at !== 'string' || !ISO_TS_RE.test(record.reviewed_at)) {
      errors.push('$.reviewed_at: must be a valid ISO-8601 timestamp');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

/**
 * Normalize and stamp a validated corpus v2 verdict record with deterministic subject_key & record_sha256.
 */
export function buildCorpusV2Record(record, { nowIso = new Date().toISOString() } = {}) {
  const validation = validateHumanVerdictRecord(record);
  if (!validation.ok) {
    return { ok: false, code: 'INVALID_CORPUS_RECORD', errors: validation.errors, record: null };
  }

  const body = {
    corpus_schema_version: CORPUS_V2_SCHEMA_VERSION,
    episode_id: record.episode_id.trim(),
    shot_id: record.shot_id.trim(),
    take_id: record.take_id.trim(),
    output_sha256: record.output_sha256.trim().toLowerCase(),
    check_id: typeof record.check_id === 'string' && record.check_id.trim() ? record.check_id.trim() : 'semantic.overall',
    human_verdict: record.human_verdict.toUpperCase(),
    detector_verdict: record.detector_verdict.toUpperCase(),
    detector_version: typeof record.detector_version === 'string' && record.detector_version.trim()
      ? record.detector_version.trim()
      : 'unknown',
    policy_hash: typeof record.policy_hash === 'string' && SHA256_HEX_RE.test(record.policy_hash)
      ? record.policy_hash
      : null,
    reviewer_id: record.reviewer_id.trim(),
    review_reason_codes: Array.isArray(record.review_reason_codes) ? record.review_reason_codes.map(String) : [],
    notes: typeof record.notes === 'string' ? record.notes : null,
    reviewed_at: record.reviewed_at || nowIso,
  };

  const subjectKey = makeSubjectKey(body);
  const recordSha256 = computeCanonicalSha256(body);

  return {
    ok: true,
    record: {
      ...body,
      subject_key: subjectKey,
      record_sha256: recordSha256,
    },
  };
}

/**
 * Append a validated human verdict record to a corpus v2 JSONL file (deduplicating identical record_sha256).
 */
export function recordHumanVerdict(corpusPath, record, opts = {}) {
  const absPath = path.resolve(String(corpusPath));
  const built = buildCorpusV2Record(record, opts);
  if (!built.ok) {
    return {
      ok: false,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: built.code,
      errors: built.errors,
    };
  }

  let existingHashes = new Set();
  if (fs.existsSync(absPath)) {
    const loaded = loadCorpusV2(absPath);
    existingHashes = new Set(loaded.records.map((r) => r.record_sha256));
  }

  if (existingHashes.has(built.record.record_sha256)) {
    return {
      ok: true,
      verdict: 'PASS',
      exit_code: EXIT_CODES.PASS,
      code: 'CORPUS_RECORD_DUPLICATE_SKIPPED',
      duplicate: true,
      record: built.record,
    };
  }

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.appendFileSync(absPath, `${JSON.stringify(built.record)}\n`, 'utf8');

  return {
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    code: 'CORPUS_RECORD_APPENDED',
    duplicate: false,
    record: built.record,
  };
}

/**
 * Load and validate all lines of a corpus v2 JSONL file.
 */
export function loadCorpusV2(corpusPath) {
  const absPath = path.resolve(String(corpusPath));
  if (!fs.existsSync(absPath)) {
    return {
      ok: false,
      code: 'CORPUS_NOT_FOUND',
      path: absPath,
      records: [],
      invalid_lines: [],
    };
  }

  const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);
  const records = [];
  const invalidLines = [];

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (!raw) continue;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      invalidLines.push({ line: i + 1, error: `Invalid JSON: ${e.message}` });
      continue;
    }
    const built = buildCorpusV2Record(parsed);
    if (!built.ok) {
      invalidLines.push({ line: i + 1, errors: built.errors });
      continue;
    }
    records.push(built.record);
  }

  return {
    ok: invalidLines.length === 0,
    code: invalidLines.length === 0 ? 'CORPUS_LOADED' : 'CORPUS_HAS_INVALID_LINES',
    path: absPath,
    records,
    invalid_lines: invalidLines,
  };
}

/**
 * Deterministic 30/20 calibration vs blind-holdout split keyed strictly by
 * subject identity (episode_id, shot_id, take_id, output_sha256) to prevent ANY data leakage!
 */
export function splitCalibrationHoldout(
  records,
  {
    calibrationTarget = DEFAULT_CALIBRATION_SPLIT_MIN,
    holdoutTarget = DEFAULT_HOLDOUT_SPLIT_MIN,
    seed = 'film-core-corpus-v2',
  } = {}
) {
  const validRecords = [];
  const invalidRecords = [];
  for (let i = 0; i < (Array.isArray(records) ? records.length : 0); i += 1) {
    const built = buildCorpusV2Record(records[i]);
    if (built.ok) validRecords.push(built.record);
    else invalidRecords.push({ index: i, errors: built.errors });
  }

  // Group strictly by composite subject_key so the same take NEVER appears in both splits!
  const groupsMap = new Map();
  for (const r of validRecords) {
    if (!groupsMap.has(r.subject_key)) groupsMap.set(r.subject_key, []);
    groupsMap.get(r.subject_key).push(r);
  }

  const sortedSubjects = Array.from(groupsMap.keys())
    .map((key) => ({
      key,
      sortHash: crypto.createHash('sha256').update(`${seed}:${key}`, 'utf8').digest('hex'),
    }))
    .sort((a, b) => (a.sortHash < b.sortHash ? -1 : a.sortHash > b.sortHash ? 1 : a.key.localeCompare(b.key)));

  const totalSubjects = sortedSubjects.length;
  const ratioCal = calibrationTarget / Math.max(1, calibrationTarget + holdoutTarget); // 30/50 = 0.6
  let calCount;
  if (totalSubjects === calibrationTarget + holdoutTarget) {
    calCount = calibrationTarget;
  } else {
    calCount = Math.round(totalSubjects * ratioCal);
    if (totalSubjects >= calibrationTarget + holdoutTarget) {
      calCount = Math.max(calibrationTarget, Math.min(totalSubjects - holdoutTarget, calCount));
    }
  }

  const calibrationSubjects = sortedSubjects.slice(0, calCount);
  const holdoutSubjects = sortedSubjects.slice(calCount);

  const calKeySet = new Set(calibrationSubjects.map((s) => s.key));
  const holdoutKeySet = new Set(holdoutSubjects.map((s) => s.key));

  // Verify mathematical zero leakage
  let overlapCount = 0;
  for (const k of calKeySet) {
    if (holdoutKeySet.has(k)) overlapCount += 1;
  }

  const calibrationRecords = [];
  for (const s of calibrationSubjects) {
    calibrationRecords.push(...groupsMap.get(s.key));
  }
  const holdoutRecords = [];
  for (const s of holdoutSubjects) {
    holdoutRecords.push(...groupsMap.get(s.key));
  }

  return {
    seed,
    total_valid_records: validRecords.length,
    invalid_records_count: invalidRecords.length,
    invalid_records: invalidRecords,
    unique_subjects: totalSubjects,
    calibration_subject_count: calKeySet.size,
    holdout_subject_count: holdoutKeySet.size,
    leakage_detected: overlapCount > 0,
    overlap_subject_count: overlapCount,
    calibration: calibrationRecords,
    blind_holdout: holdoutRecords,
    calibration_subject_keys: Array.from(calKeySet),
    holdout_subject_keys: Array.from(holdoutKeySet),
  };
}

function computeSplitMetrics(records) {
  let tp = 0; // Human FAIL & Detector flagged (FAIL/REVIEW/BLOCKED)
  let fn = 0; // Human FAIL & Detector PASS -> FALSE PASS!
  let fp = 0; // Human PASS & Detector flagged (FAIL/REVIEW/BLOCKED)
  let tn = 0; // Human PASS & Detector PASS

  for (const r of records) {
    const hFail = r.human_verdict === 'FAIL';
    const dPass = r.detector_verdict === 'PASS';
    if (hFail && !dPass) tp += 1;
    else if (hFail && dPass) fn += 1;
    else if (!hFail && !dPass) fp += 1;
    else tn += 1;
  }

  const n = records.length;
  const detectorPasses = tn + fn;
  const humanFails = tp + fn;
  const detectorFlags = tp + fp;

  const falsePassRate = detectorPasses > 0 ? Number((fn / detectorPasses).toFixed(6)) : 0;
  const falseNegativeRate = humanFails > 0 ? Number((fn / humanFails).toFixed(6)) : 0;
  const precision = detectorFlags > 0 ? Number((tp / detectorFlags).toFixed(6)) : null;
  const recall = humanFails > 0 ? Number((tp / humanFails).toFixed(6)) : null;
  const f1Score =
    precision !== null && recall !== null && precision + recall > 0
      ? Number(((2 * precision * recall) / (precision + recall)).toFixed(6))
      : null;

  return {
    n,
    confusion_matrix: { tp, fp, tn, fn },
    false_pass_count: fn,
    false_pass_rate: falsePassRate,
    false_negative_rate: falseNegativeRate,
    precision,
    recall,
    f1_score: f1Score,
  };
}

/**
 * Evaluate full corpus v2 calibration metrics with strict 30/20 anti-leakage split & N >= 50 readiness gate.
 */
export function evaluateCalibrationCorpus(
  records,
  {
    minSamples = MIN_CALIBRATION_CORPUS_N,
    calibrationTarget = DEFAULT_CALIBRATION_SPLIT_MIN,
    holdoutTarget = DEFAULT_HOLDOUT_SPLIT_MIN,
    maxFalsePassRate = 0.05,
    seed = 'film-core-corpus-v2',
  } = {}
) {
  const split = splitCalibrationHoldout(records, { calibrationTarget, holdoutTarget, seed });
  const overall = computeSplitMetrics([...split.calibration, ...split.blind_holdout]);
  const calMetrics = computeSplitMetrics(split.calibration);
  const holdoutMetrics = computeSplitMetrics(split.blind_holdout);

  const coverageN = split.unique_subjects;
  const blockingReasons = [];
  if (split.invalid_records_count > 0) {
    blockingReasons.push('CORPUS_CONTAINS_INVALID_RECORDS');
  }
  if (split.leakage_detected) {
    blockingReasons.push('CALIBRATION_HOLDOUT_LEAKAGE_DETECTED');
  }
  if (coverageN < minSamples) {
    blockingReasons.push('INSUFFICIENT_CORPUS_COVERAGE');
  }
  if (split.calibration_subject_count < calibrationTarget) {
    blockingReasons.push('INSUFFICIENT_CALIBRATION_SPLIT');
  }
  if (split.holdout_subject_count < holdoutTarget) {
    blockingReasons.push('INSUFFICIENT_HOLDOUT_SPLIT');
  }

  const calibrationReady =
    coverageN >= minSamples &&
    split.calibration_subject_count >= calibrationTarget &&
    split.holdout_subject_count >= holdoutTarget &&
    !split.leakage_detected &&
    split.invalid_records_count === 0;

  let verdict;
  if (!calibrationReady) {
    verdict = 'BLOCKED';
  } else if (holdoutMetrics.false_pass_rate > maxFalsePassRate) {
    verdict = 'FAIL';
    blockingReasons.push('HOLDOUT_FALSE_PASS_RATE_EXCEEDED');
  } else {
    verdict = 'PASS';
  }

  return {
    schema_version: '1.0.0',
    corpus_schema_version: CORPUS_V2_SCHEMA_VERSION,
    calibration_version: CALIBRATION_VERSION,
    verdict,
    exit_code: EXIT_CODES[verdict],
    calibration_ready: calibrationReady,
    coverage_n: coverageN,
    min_required_n: minSamples,
    leakage_detected: split.leakage_detected,
    false_pass_rate: overall.false_pass_rate,
    precision: overall.precision,
    recall: overall.recall,
    f1_score: overall.f1_score,
    holdout_false_pass_rate: holdoutMetrics.false_pass_rate,
    holdout_precision: holdoutMetrics.precision,
    holdout_recall: holdoutMetrics.recall,
    splits: {
      seed: split.seed,
      calibration_subjects: split.calibration_subject_count,
      blind_holdout_subjects: split.holdout_subject_count,
      calibration_metrics: calMetrics,
      blind_holdout_metrics: holdoutMetrics,
      overall_metrics: overall,
    },
    invalid_records_count: split.invalid_records_count,
    reason_codes: blockingReasons,
  };
}
