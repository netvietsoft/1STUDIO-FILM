/**
 * FilmOS SOP V3.0 — Failure Ledger & Experience Store (Section 10.3 / Task A09)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Invariants:
 * - Synthetic test fixtures (synthetic: true) are STRICTLY isolated and NEVER mixed
 *   into real production metrics!
 * - A FailureRecord can ONLY transition to RESOLVED when
 *   regression_test_passed === true AND evidence_refs.length > 0!
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export class FailureLedger {
  constructor(options = {}) {
    this.filePath = options.filePath ? path.resolve(options.filePath) : null;
    this._failures = new Map();
    this._experiences = [];

    if (this.filePath && fs.existsSync(this.filePath)) {
      this._load();
    }
  }

  _load() {
    const lines = fs.readFileSync(this.filePath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const rec = JSON.parse(trimmed);
        if (rec.record_type === 'FAILURE') {
          this._failures.set(rec.failure_id, rec);
        } else if (rec.record_type === 'EXPERIENCE') {
          this._experiences.push(rec);
        }
      } catch {
        // Ignore malformed line
      }
    }
  }

  _appendDisk(record) {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.appendFileSync(this.filePath, JSON.stringify(record) + '\n', 'utf8');
  }

  recordFailure({
    failure_id = null,
    project_id,
    episode_id = null,
    shot_id = null,
    take_id = null,
    class_id,
    af_err_id = null,
    severity = 'major',
    symptom,
    expected,
    observed,
    evidence_refs = [],
    provider_model_version = null,
    root_cause_status = 'hypothesis',
    corrective_action = null,
    cost_before = null,
    prevent_rule = null,
    regression_test_ids = [],
    owner = null,
    reviewer = null,
    synthetic = false
  } = {}) {
    if (!project_id || !class_id || !symptom) {
      throw new Error('recordFailure requires project_id, class_id, and symptom');
    }
    const id = failure_id || `FAIL_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const record = {
      record_type: 'FAILURE',
      failure_id: id,
      project_id,
      episode_id,
      shot_id,
      take_id,
      class_id,
      failure_class: class_id,
      af_err_id,
      severity,
      symptom,
      expected: expected ?? null,
      observed: observed ?? null,
      evidence_refs: Array.isArray(evidence_refs) ? [...evidence_refs] : [],
      provider_model_version,
      root_cause_status,
      corrective_action,
      cost_before,
      cost_after: null,
      prevent_rule,
      regression_test_ids: Array.isArray(regression_test_ids) ? [...regression_test_ids] : [],
      regression_test_id: Array.isArray(regression_test_ids) && regression_test_ids.length ? regression_test_ids[0] : null,
      regression_test_passed: false,
      owner,
      reviewer,
      synthetic: Boolean(synthetic),
      status: 'OPEN',
      detected_at: new Date().toISOString(),
      resolved_at: null
    };
    this._failures.set(id, record);
    this._appendDisk(record);
    return { ...record };
  }

  /**
   * Transition a failure to RESOLVED ONLY when regression_test_passed === true AND evidence_refs.length > 0.
   */
  resolveFailure(
    failureId,
    {
      regression_test_passed = false,
      evidence_refs = [],
      regression_test_ids = [],
      root_cause_status = 'verified',
      corrective_action = null,
      cost_after = null,
      reviewer = null,
      resolved_at = new Date().toISOString()
    } = {}
  ) {
    const rec = this._failures.get(String(failureId || ''));
    if (!rec) {
      return { ok: false, code: 'FAILURE_NOT_FOUND', failure_id: failureId };
    }

    const combinedEvidence = [
      ...(Array.isArray(rec.evidence_refs) ? rec.evidence_refs : []),
      ...(Array.isArray(evidence_refs) ? evidence_refs : [])
    ].filter(Boolean);

    if (regression_test_passed !== true || combinedEvidence.length === 0) {
      return {
        ok: false,
        code: 'RESOLUTION_EVIDENCE_REQUIRED',
        reason: 'FailureRecord can ONLY be marked RESOLVED when regression_test_passed === true AND evidence_refs.length > 0',
        failure_id: failureId,
        regression_test_passed: Boolean(regression_test_passed),
        evidence_count: combinedEvidence.length
      };
    }

    const updated = {
      ...rec,
      status: 'RESOLVED',
      regression_test_passed: true,
      evidence_refs: [...new Set(combinedEvidence)],
      regression_test_ids: [
        ...new Set([
          ...(rec.regression_test_ids || []),
          ...(Array.isArray(regression_test_ids) ? regression_test_ids : [])
        ])
      ],
      regression_test_id:
        (Array.isArray(regression_test_ids) && regression_test_ids[0]) ||
        rec.regression_test_id ||
        (Array.isArray(rec.regression_test_ids) && rec.regression_test_ids[0]) ||
        null,
      root_cause_status,
      corrective_action: corrective_action ?? rec.corrective_action,
      cost_after: cost_after ?? rec.cost_after,
      reviewer: reviewer ?? rec.reviewer,
      resolved_at
    };
    this._failures.set(updated.failure_id, updated);
    this._appendDisk(updated);
    return { ok: true, failure: { ...updated } };
  }

  recordExperience({
    experience_id = null,
    project_id,
    shot_id = null,
    take_id = null,
    outcome = 'SUCCESS',
    lesson,
    scope = [],
    evidence_refs = [],
    cost = null,
    synthetic = false,
    reviewer = null
  } = {}) {
    if (!project_id || !lesson) {
      throw new Error('recordExperience requires project_id and lesson');
    }
    const rec = {
      record_type: 'EXPERIENCE',
      experience_id: experience_id || `EXP_${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      project_id,
      shot_id,
      take_id,
      outcome,
      lesson,
      scope: Array.isArray(scope) ? [...scope] : [],
      evidence_refs: Array.isArray(evidence_refs) ? [...evidence_refs] : [],
      cost,
      synthetic: Boolean(synthetic),
      reviewer,
      recorded_at: new Date().toISOString()
    };
    this._experiences.push(rec);
    this._appendDisk(rec);
    return { ...rec };
  }

  getFailure(failureId) {
    const r = this._failures.get(String(failureId || ''));
    return r ? { ...r } : null;
  }

  listFailures({ includeSynthetic = false, status = null, classId = null } = {}) {
    return [...this._failures.values()]
      .filter(r => {
        if (!includeSynthetic && r.synthetic === true) return false;
        if (status && r.status !== status) return false;
        if (classId && r.class_id !== classId) return false;
        return true;
      })
      .map(r => ({ ...r }));
  }

  listExperiences({ includeSynthetic = false } = {}) {
    return this._experiences
      .filter(r => includeSynthetic || r.synthetic !== true)
      .map(r => ({ ...r }));
  }

  /**
   * Production metrics STRICTLY exclude synthetic === true test fixtures!
   */
  getProductionMetrics() {
    const allFailures = [...this._failures.values()];
    const realFailures = allFailures.filter(r => r.synthetic !== true);
    const syntheticExcluded = allFailures.length - realFailures.length;
    const realExperiences = this._experiences.filter(r => r.synthetic !== true);
    const syntheticExperiencesExcluded = this._experiences.length - realExperiences.length;

    const byClass = {};
    let openCount = 0;
    let resolvedCount = 0;
    for (const f of realFailures) {
      byClass[f.class_id] = (byClass[f.class_id] || 0) + 1;
      if (f.status === 'RESOLVED') resolvedCount += 1;
      else openCount += 1;
    }

    return {
      synthetic_isolated: true,
      production_failures_total: realFailures.length,
      production_failures_open: openCount,
      production_failures_resolved: resolvedCount,
      production_experiences_total: realExperiences.length,
      failures_by_class: byClass,
      synthetic_failures_excluded: syntheticExcluded,
      synthetic_experiences_excluded: syntheticExperiencesExcluded
    };
  }
}

export default FailureLedger;
