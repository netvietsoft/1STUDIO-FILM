'use strict';

/**
 * 1STUDIO Film Core V3.1 — Reconciliation Service (`reconcile.cjs`)
 * Implements U04 (RT-06, OPS-02):
 *   - Reconciles `UNKNOWN` (or crashed `SUBMITTING`) jobs against provider evidence.
 *   - Transitions `UNKNOWN -> SUBMITTED | GENERATING | OUTPUT_READY` ONLY when provider evidence
 *     identifies a UNIQUE `provider_operation_id` matching `provider_project_id` and timing window.
 *   - Ambiguous or weak evidence (e.g., prompt-text-only match, cleared composer, 0 or >1 candidates)
 *     transitions `UNKNOWN -> REVIEW_REQUIRED` and NEVER auto-resubmits!
 *   - `resolveReviewRequired` supports `LINK_EXISTING` OR `CREATE_NEW_INTENT` (spawns brand-new
 *     `generation_intent_id` + `take_id`, preserves history, logs audit reason & credit risk).
 */

const crypto = require('node:crypto');
const { ERROR_CODES, toIso, toMs } = require('./db.cjs');

const WEAK_EVIDENCE_TYPES = Object.freeze(
  new Set(['prompt_text_only', 'composer_cleared', 'ui_guess', 'heuristic_only'])
);
const LINKABLE_TARGET_STATES = Object.freeze(new Set(['SUBMITTED', 'GENERATING', 'OUTPUT_READY']));

class ReconcileService {
  constructor(db, jobService) {
    if (!db) throw new Error('ReconcileService requires FilmCoreDb instance');
    if (!jobService) throw new Error('ReconcileService requires JobService instance');
    this.db = db;
    this.jobService = jobService;
  }

  reconcileUnknownJob({
    job_id,
    providerEvidence = null,
    actor = 'reconciler',
    timingWindowBeforeSec = 60,
    timingWindowAfterSec = 3600,
    now = null,
  }) {
    const job = this.jobService.getJob(job_id);
    if (!job) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }

    // If worker crashed in SUBMITTING, move to UNKNOWN first so state machine & audit trail stay canonical
    let currentJob = job;
    if (currentJob.status === 'SUBMITTING') {
      const toUnknown = this.jobService.transitionJob({
        job_id: currentJob.job_id,
        to_state: 'UNKNOWN',
        actor,
        reason: 'reconciler_marked_submitting_unknown',
        error_code: ERROR_CODES.SUBMISSION_UNKNOWN,
        now,
      });
      if (!toUnknown.ok) return toUnknown;
      currentJob = toUnknown.job;
    }

    if (currentJob.status !== 'UNKNOWN') {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ILLEGAL_STATE_TRANSITION,
        message: `reconcileUnknownJob requires job in UNKNOWN state (current: ${currentJob.status})`,
      };
    }

    const rawCandidates = Array.isArray(providerEvidence)
      ? providerEvidence
      : providerEvidence && Array.isArray(providerEvidence.candidates)
      ? providerEvidence.candidates
      : providerEvidence && typeof providerEvidence === 'object'
      ? [providerEvidence]
      : [];

    const jobCreatedMs = toMs(currentJob.created_at);
    const jobUpdatedMs = toMs(currentJob.updated_at);
    const windowStartMs = Math.min(jobCreatedMs, jobUpdatedMs) - timingWindowBeforeSec * 1000;
    const windowEndMs = Math.max(jobCreatedMs, jobUpdatedMs) + timingWindowAfterSec * 1000;

    const strongMatches = [];
    const rejectionReasons = [];

    for (const cand of rawCandidates) {
      if (!cand || typeof cand !== 'object') continue;
      const evType = String(cand.evidence_type || '').toLowerCase();
      if (WEAK_EVIDENCE_TYPES.has(evType) || cand.prompt_text_only || cand.composer_cleared_only) {
        rejectionReasons.push(`weak_evidence_rejected:${evType || 'prompt_or_composer_only'}`);
        continue;
      }

      const opId = cand.provider_operation_id ? String(cand.provider_operation_id).trim() : '';
      if (!opId) {
        rejectionReasons.push('missing_provider_operation_id');
        continue;
      }

      if (currentJob.provider_project_id) {
        const candProj = cand.provider_project_id ? String(cand.provider_project_id).trim() : '';
        if (candProj !== String(currentJob.provider_project_id)) {
          rejectionReasons.push(`provider_project_mismatch:${candProj || 'missing'}`);
          continue;
        }
      }

      const candTimeStr = cand.submitted_at || cand.created_at || cand.timestamp || null;
      if (candTimeStr) {
        const candMs = toMs(candTimeStr);
        if (!Number.isFinite(candMs) || candMs < windowStartMs || candMs > windowEndMs) {
          rejectionReasons.push(`outside_timing_window:${candTimeStr}`);
          continue;
        }
      }

      strongMatches.push(cand);
    }

    // Deduplicate identical provider_operation_id entries
    const uniqueByOpId = new Map();
    for (const m of strongMatches) {
      uniqueByOpId.set(String(m.provider_operation_id).trim(), m);
    }

    if (uniqueByOpId.size === 1) {
      const [opId, match] = [...uniqueByOpId.entries()][0];
      const requestedStatus = String(match.provider_status || match.status || 'SUBMITTED').toUpperCase();
      const targetState = LINKABLE_TARGET_STATES.has(requestedStatus) ? requestedStatus : 'SUBMITTED';

      const linked = this.jobService.transitionJob({
        job_id: currentJob.job_id,
        to_state: targetState,
        actor,
        reason: 'reconciled_unique_provider_operation',
        provider_operation_id: opId,
        evidence_ref: match.evidence_ref || `provider_op:${opId}`,
        output_artifact_id: match.output_artifact_id || null,
        output_sha256: match.output_sha256 || null,
        last_known_provider_state: targetState,
        error_code: null,
        error_message: null,
        now,
      });
      if (!linked.ok) return linked;
      return {
        ok: true,
        reconciled: true,
        resolution: 'LINKED',
        status: targetState,
        provider_operation_id: opId,
        job: linked.job,
        event_id: linked.event_id,
      };
    }

    // Ambiguous (0 or >1 candidates, or weak evidence) -> REVIEW_REQUIRED (NEVER auto-resubmit!)
    const reasonDetail =
      uniqueByOpId.size > 1
        ? `ambiguous_multiple_operations:${[...uniqueByOpId.keys()].join(',')}`
        : rejectionReasons.length
        ? `insufficient_evidence:${rejectionReasons.join(';')}`
        : 'no_matching_provider_operation_found';

    const reviewRes = this.jobService.transitionJob({
      job_id: currentJob.job_id,
      to_state: 'REVIEW_REQUIRED',
      actor,
      reason: reasonDetail,
      error_code: 'AMBIGUOUS_PROVIDER_EVIDENCE',
      error_message: `Could not uniquely reconcile UNKNOWN submission (${reasonDetail}); human review required`,
      last_known_provider_state: 'AMBIGUOUS',
      now,
    });
    if (!reviewRes.ok) return reviewRes;

    return {
      ok: true,
      reconciled: false,
      resolution: 'REVIEW_REQUIRED',
      status: 'REVIEW_REQUIRED',
      reason: reasonDetail,
      auto_resubmitted: false,
      slot_retained: true,
      job: reviewRes.job,
      event_id: reviewRes.event_id,
    };
  }

  resolveReviewRequired({
    job_id,
    decision,
    provider_operation_id = null,
    target_status = 'SUBMITTED',
    output_artifact_id = null,
    output_sha256 = null,
    actor,
    reason,
    evidence_ref = null,
    new_idempotency_key = null,
    now = null,
  }) {
    if (!actor || !String(actor).trim()) {
      return { ok: false, status: 400, code: 'REVIEW_ACTOR_REQUIRED', message: 'actor is required' };
    }
    if (!reason || !String(reason).trim()) {
      return { ok: false, status: 400, code: 'REVIEW_REASON_REQUIRED', message: 'reason is required' };
    }
    const job = this.jobService.getJob(job_id);
    if (!job) {
      return { ok: false, status: 404, code: 'JOB_NOT_FOUND', message: `Job not found: ${job_id}` };
    }
    if (job.status !== 'REVIEW_REQUIRED') {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ILLEGAL_STATE_TRANSITION,
        message: `resolveReviewRequired requires job in REVIEW_REQUIRED state (current: ${job.status})`,
      };
    }

    const normDecision = String(decision || '').toUpperCase();
    const nowIso = toIso(now);

    if (normDecision === 'LINK_EXISTING') {
      if (!provider_operation_id || !String(provider_operation_id).trim()) {
        return {
          ok: false,
          status: 400,
          code: 'PROVIDER_OPERATION_ID_REQUIRED',
          message: 'provider_operation_id is required for LINK_EXISTING decision',
        };
      }
      const nextStatus = LINKABLE_TARGET_STATES.has(String(target_status).toUpperCase())
        ? String(target_status).toUpperCase()
        : 'SUBMITTED';
      const linked = this.jobService.transitionJob({
        job_id: job.job_id,
        to_state: nextStatus,
        actor: String(actor).trim(),
        reason: `review_resolved_link_existing: ${String(reason).trim()}`,
        provider_operation_id: String(provider_operation_id).trim(),
        evidence_ref: evidence_ref || `review_link:${provider_operation_id}`,
        output_artifact_id: output_artifact_id || null,
        output_sha256: output_sha256 || null,
        last_known_provider_state: nextStatus,
        error_code: null,
        error_message: null,
        now: nowIso,
      });
      if (!linked.ok) return linked;
      return {
        ok: true,
        decision: 'LINK_EXISTING',
        slot_released: nextStatus === 'OUTPUT_READY',
        job: linked.job,
        event_id: linked.event_id,
      };
    }

    if (normDecision === 'CANCEL_CONFIRMED_NOT_SUBMITTED') {
      if (!evidence_ref || !String(evidence_ref).trim()) {
        return {
          ok: false,
          status: 400,
          code: 'EVIDENCE_REF_REQUIRED',
          message: 'evidence_ref is required to confirm job was not submitted and release its concurrency slot',
        };
      }
      const auditEv = this.db.logEvent({
        event_type: 'REVIEW_CONFIRMED_NOT_SUBMITTED',
        entity_type: 'generation_job',
        entity_id: job.job_id,
        from_state: 'REVIEW_REQUIRED',
        to_state: 'CANCELLED',
        actor: String(actor).trim(),
        reason: String(reason).trim(),
        evidence_ref: String(evidence_ref).trim(),
        payload: {
          job_id: job.job_id,
          generation_intent_id: job.generation_intent_id,
          take_id: job.take_id,
          confirmed_not_submitted: true,
          slot_released: true,
        },
        now: nowIso,
      });
      const closed = this.jobService.transitionJob({
        job_id: job.job_id,
        to_state: 'CANCELLED',
        actor: String(actor).trim(),
        reason: `review_confirmed_not_submitted: ${String(reason).trim()}`,
        evidence_ref: String(evidence_ref).trim(),
        last_known_provider_state: 'CONFIRMED_NOT_SUBMITTED',
        error_code: null,
        error_message: null,
        now: nowIso,
      });
      if (!closed.ok) return closed;
      return {
        ok: true,
        decision: 'CANCEL_CONFIRMED_NOT_SUBMITTED',
        slot_released: true,
        audit_event_id: auditEv.event_id,
        job: closed.job,
        event_id: closed.event_id,
      };
    }

    if (normDecision === 'CREATE_NEW_INTENT') {
      // 1. Audit credit risk explicitly before cancelling old ambiguous job and creating a brand-new intent/take
      const riskEvent = this.db.logEvent({
        event_type: 'REVIEW_NEW_INTENT_CREDIT_RISK',
        entity_type: 'generation_job',
        entity_id: job.job_id,
        from_state: 'REVIEW_REQUIRED',
        to_state: 'CANCELLED',
        actor: String(actor).trim(),
        reason: String(reason).trim(),
        evidence_ref: evidence_ref ? String(evidence_ref) : null,
        payload: {
          credit_risk: 'POTENTIAL_DUPLICATE_CREDIT_SPEND',
          superseded_job_id: job.job_id,
          superseded_take_id: job.take_id,
          superseded_generation_intent_id: job.generation_intent_id,
        },
        now: nowIso,
      });

      const closed = this.jobService.transitionJob({
        job_id: job.job_id,
        to_state: 'CANCELLED',
        actor: String(actor).trim(),
        reason: `superseded_by_new_intent: ${String(reason).trim()}`,
        evidence_ref: evidence_ref || riskEvent.event_id,
        now: nowIso,
      });
      if (!closed.ok) return closed;

      const created = this.jobService.createJob({
        batch_id: job.batch_id,
        project_id: job.project_id,
        provider_project_id: job.provider_project_id,
        episode_id: job.episode_id,
        shot_id: job.shot_id,
        account_id: job.account_id,
        provider: job.provider,
        mode: job.mode,
        prompt: job.payload.prompt,
        model: job.payload.model,
        aspect_ratio: job.payload.aspect_ratio,
        duration: job.payload.duration,
        preset: job.payload.preset,
        label: job.payload.label,
        required_assets: job.required_assets,
        is_retake: true,
        supersedes_take_id: job.take_id,
        idempotency_key: new_idempotency_key || `retake_${job.shot_id}_${crypto.randomUUID()}`,
        actor: String(actor).trim(),
        now: nowIso,
      });
      if (!created.ok) return created;

      return {
        ok: true,
        decision: 'CREATE_NEW_INTENT',
        slot_released: true,
        credit_risk_logged: true,
        credit_risk_event_id: riskEvent.event_id,
        previous_job: closed.job,
        new_job: created.job,
      };
    }

    return {
      ok: false,
      status: 400,
      code: 'INVALID_REVIEW_DECISION',
      message: `Unsupported decision "${decision}"; must be LINK_EXISTING, CREATE_NEW_INTENT, or CANCEL_CONFIRMED_NOT_SUBMITTED`,
    };
  }
}

module.exports = {
  ReconcileService,
};
