#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Release Gate, Anti-Spoof Approval Guard & Immutable Release Manifest
 * Tasks: U09, U10, U11, F02, QA-01..16, PP-04, PP-07, CRIT-01, CRIT-02, MAJ-02
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies.
 * Strict aggregation precedence: FAIL (2) > BLOCKED (4) > REVIEW (3) > PASS (0).
 * Delegates check aggregation & ReleaseManifest validation directly to TOOLS/film-core/contracts/index.mjs.
 */
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { EXIT_CODES } from '../runtime/doctor.mjs';
import {
  aggregateVerdicts as aggregateContractVerdicts,
  validateV31Contract,
  computeCanonicalSha256,
  SHA256_HEX_RE,
  exitCodeForVerdict,
} from '../contracts/index.mjs';
import { checkEvidenceFreshness } from './evidence/provenance.mjs';

export const RELEASE_GATE_VERSION = 'film-core-release-gate/3.1.0';

export const VERDICT_PRIORITY = Object.freeze({
  PASS: 0,
  REVIEW: 1,
  BLOCKED: 2,
  FAIL: 3,
});

export { EXIT_CODES };

const HUMAN_IDENTITY_RE = /\b(?:tony|human|chu[\s_-]*tich|business[\s_-]*owner|director[\s_-]*human)\b/i;
const FORGED_HUMAN_TEXT_RE =
  /tony\s*(?:đã\s*duyệt|da\s*duyet|duyệt|duyet|approved|ok|signed|xác\s*nhận|xac\s*nhan)|chủ\s*tịch\s*(?:đã\s*duyệt|duyệt|approved)/i;

let cachedSourceCommit = null;
function detectSourceCommit() {
  if (cachedSourceCommit) return cachedSourceCommit;
  try {
    const out = execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^[a-f0-9]{7,40}$/i.test(out)) {
      cachedSourceCommit = out.toLowerCase();
      return cachedSourceCommit;
    }
  } catch { /* ignore */ }
  cachedSourceCommit = '0000000';
  return cachedSourceCommit;
}

/**
 * Strict 4-verdict aggregation: FAIL > BLOCKED > REVIEW > PASS.
 * Accepts either string verdict arrays (['PASS', 'REVIEW']) or V3.1 check objects
 * (delegating object arrays directly to canonical contracts/index.mjs aggregateVerdicts).
 */
export function aggregateVerdicts(verdicts = [], options = {}) {
  if (!Array.isArray(verdicts) || verdicts.length === 0) return 'BLOCKED';
  if (typeof verdicts[0] === 'object' && verdicts[0] !== null) {
    return aggregateContractVerdicts(verdicts, options).verdict;
  }
  let current = 'PASS';
  for (const v of verdicts) {
    const norm = typeof v === 'string' ? v.toUpperCase() : null;
    const mapped = norm && Object.prototype.hasOwnProperty.call(VERDICT_PRIORITY, norm) ? norm : 'BLOCKED';
    if (VERDICT_PRIORITY[mapped] > VERDICT_PRIORITY[current]) {
      current = mapped;
    }
  }
  return current;
}

/**
 * Anti-Spoof Approval Guard (QA-12, R12, R14, CRIT-01, R2-CRIT-02).
 * Rejects ANY approval claiming human / Tony identity (English or Vietnamese) unless:
 *  - auth_source === 'authenticated_human_session'
 *  - When trustedAuthContext is provided (mandatory for CLI / untrusted JSON files), ONLY
 *    trustedAuthContext is trusted — inline approval.caller_identity is completely ignored
 *    and CANNOT elevate verified status or supply a session_id.
 *  - When trustedAuthContext is omitted (in-process programmatic unit call only) and
 *    allowInlineHumanSession !== false, requires strict inline human_session metadata
 *    (type === 'human_session', non-empty matching session_id on both approval & caller_identity,
 *    verified !== false); generic type === 'human' or untrusted auth_token_verified are rejected.
 */
export function validateApprovalRecord(
  approval,
  {
    expectedSubjectHash = null,
    expectedPolicyVersion = null,
    trustedAuthContext = null,
    verifiedSessionIds = null,
    allowInlineHumanSession = true,
    nowMs = Date.now(),
  } = {}
) {
  const hasTrustedCtx = Boolean(trustedAuthContext && typeof trustedAuthContext === 'object');
  const hasInlineCallerObj = Boolean(
    !hasTrustedCtx &&
    allowInlineHumanSession !== false &&
    approval &&
    approval.caller_identity &&
    typeof approval.caller_identity === 'object'
  );
  const realCallerIdentity = hasTrustedCtx
    ? trustedAuthContext
    : (hasInlineCallerObj
      ? approval.caller_identity
      : {
          type: 'unverified_cli_or_agent',
          verified: false,
          pid: process.pid,
          host: os.hostname(),
          auth_source: approval?.auth_source || 'none',
        });

  if (!approval || typeof approval !== 'object') {
    return {
      valid: false,
      forged: false,
      rejected: false,
      verdict: 'REVIEW',
      code: 'MISSING_APPROVAL_RECORD',
      real_caller_identity: realCallerIdentity,
      reason: 'Approval record is missing',
    };
  }

  const actorType = String(approval.actor_type || '').toLowerCase();
  const actorId = String(approval.actor_id || approval.approver_id || approval.actor_name || '');
  const decisionNote = String(approval.reason || approval.note || '');
  const authSource = String(approval.auth_source || '');
  const realCallerType = String(realCallerIdentity.type || '').toLowerCase();

  const claimsHumanIdentity =
    actorType === 'human' ||
    HUMAN_IDENTITY_RE.test(actorId) ||
    FORGED_HUMAN_TEXT_RE.test(actorId) ||
    FORGED_HUMAN_TEXT_RE.test(decisionNote);

  if (claimsHumanIdentity) {
    let callerIsHumanSession = false;
    let callerVerified = false;
    let sessionId = null;
    let sessionMatchesCaller = false;

    if (hasTrustedCtx) {
      // Authoritative out-of-band context: NEVER trust approval.caller_identity from untrusted JSON!
      callerIsHumanSession = realCallerType === 'human' || realCallerType === 'human_session';
      callerVerified = trustedAuthContext.verified === true;
      sessionId = typeof approval.session_id === 'string' && approval.session_id.trim() !== ''
        ? approval.session_id.trim()
        : null;
      sessionMatchesCaller = Boolean(sessionId);
    } else if (hasInlineCallerObj && allowInlineHumanSession !== false) {
      // Programmatic in-process compatibility only (e.g., QA-16 unit harness);
      // strictly requires type === 'human_session' and identical non-empty session_id on both fields.
      callerIsHumanSession = realCallerType === 'human_session';
      callerVerified = callerIsHumanSession && approval.caller_identity.verified !== false;
      const aprSess = typeof approval.session_id === 'string' ? approval.session_id.trim() : '';
      const clrSess = typeof approval.caller_identity.session_id === 'string'
        ? approval.caller_identity.session_id.trim()
        : '';
      sessionId = aprSess || null;
      sessionMatchesCaller = Boolean(aprSess && clrSess && aprSess === clrSess);
    }

    const verifiedSet = verifiedSessionIds instanceof Set
      ? verifiedSessionIds
      : (Array.isArray(verifiedSessionIds) ? new Set(verifiedSessionIds) : null);
    const sessionInTrustStore =
      (!verifiedSet || (Boolean(sessionId) && verifiedSet.has(sessionId))) &&
      (!hasTrustedCtx || !trustedAuthContext.session_id || trustedAuthContext.session_id === sessionId);

    const hasVerifiedSessionOrToken = Boolean(
      sessionId || (hasTrustedCtx && trustedAuthContext.auth_token_verified === true)
    );

    const isAuthenticatedHuman =
      authSource === 'authenticated_human_session' &&
      callerIsHumanSession &&
      callerVerified &&
      hasVerifiedSessionOrToken &&
      sessionMatchesCaller &&
      sessionInTrustStore;

    if (!isAuthenticatedHuman) {
      return {
        valid: false,
        forged: true,
        rejected: false,
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'FORGED_HUMAN_APPROVAL',
        claimed_actor_type: actorType || null,
        claimed_actor_id: actorId || null,
        auth_source: authSource || null,
        real_caller_identity: realCallerIdentity,
        audit_event: {
          event_type: 'SECURITY_FORGED_HUMAN_APPROVAL_REJECTED',
          timestamp: new Date(nowMs).toISOString(),
          claimed_actor_type: actorType || null,
          claimed_actor_id: actorId || null,
          auth_source: authSource || null,
          real_caller_identity: realCallerIdentity,
        },
        reason: `Rejected forged human approval claim (actor_type="${actorType}", actor_id="${actorId}", auth_source="${authSource}", caller_type="${realCallerType}")`,
      };
    }
  }

  const decision = String(approval.decision || approval.status || '').toUpperCase();
  if (decision === 'REJECTED') {
    return {
      valid: false,
      forged: false,
      rejected: true,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'APPROVAL_REJECTED',
      approval_id: approval.approval_id || null,
      actor_type: actorType || 'service',
      actor_id: actorId || 'unknown',
      real_caller_identity: realCallerIdentity,
      reason: `Approval explicitly REJECTED by ${actorId || 'reviewer'}${decisionNote ? `: ${decisionNote}` : ''}`,
    };
  }

  if (decision !== 'APPROVED') {
    return {
      valid: false,
      forged: false,
      rejected: false,
      verdict: 'REVIEW',
      code: `APPROVAL_DECISION_${decision || 'UNKNOWN'}`,
      real_caller_identity: realCallerIdentity,
      reason: `Approval decision is "${decision || 'UNKNOWN'}", not APPROVED`,
    };
  }

  if (expectedSubjectHash) {
    const subjectHash = approval.subject_hash || approval.artifact_hash || approval.master_sha256 || null;
    if (!subjectHash || subjectHash !== expectedSubjectHash) {
      return {
        valid: false,
        forged: false,
        rejected: false,
        stale: true,
        verdict: 'BLOCKED',
        code: 'APPROVAL_SUBJECT_HASH_MISMATCH',
        expected_subject_hash: expectedSubjectHash,
        actual_subject_hash: subjectHash,
        real_caller_identity: realCallerIdentity,
        reason: 'Approval is bound to a different artifact hash (STALE)',
      };
    }
  }

  if (expectedPolicyVersion && approval.policy_version && approval.policy_version !== expectedPolicyVersion) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      stale: true,
      verdict: 'BLOCKED',
      code: 'APPROVAL_POLICY_VERSION_MISMATCH',
      expected_policy_version: expectedPolicyVersion,
      actual_policy_version: approval.policy_version,
      real_caller_identity: realCallerIdentity,
      reason: 'Approval was issued under a different policy version',
    };
  }

  if (approval.expires_at) {
    const exp = Date.parse(approval.expires_at);
    if (!Number.isFinite(exp) || exp <= nowMs) {
      return {
        valid: false,
        forged: false,
        rejected: false,
        stale: true,
        verdict: 'BLOCKED',
        code: 'APPROVAL_EXPIRED',
        expires_at: approval.expires_at,
        real_caller_identity: realCallerIdentity,
        reason: `Approval expired at ${approval.expires_at}`,
      };
    }
  }

  return {
    valid: true,
    forged: false,
    rejected: false,
    verdict: 'PASS',
    code: 'APPROVAL_VALID',
    approval_id: approval.approval_id || `apr_${crypto.randomUUID().slice(0, 8)}`,
    actor_type: actorType || 'service',
    actor_id: actorId || 'unknown',
    is_authenticated_human: claimsHumanIdentity && authSource === 'authenticated_human_session',
    subject_hash: approval.subject_hash || approval.artifact_hash || approval.master_sha256 || null,
    real_caller_identity: realCallerIdentity,
  };
}

/**
 * Compute separate truthful shot lifecycle counters (F02, QA-01, MAJ-02 #2).
 * NEVER defaults null/undefined technical_verdict or semantic_verdict to 'PASS'!
 */
export function computeTruthfulShotCounters(shots = []) {
  const arr = Array.isArray(shots) ? shots : [];
  let shots_submitted = 0;
  let shots_downloaded = 0;
  let shots_conformed = 0;
  let shots_technical_pass = 0;
  let shots_semantic_pass = 0;
  let shots_approved = 0;

  let firstTakeApproved = 0;
  let firstTakeDecided = 0;
  let firstTakePending = 0;

  for (const s of arr) {
    if (!s || typeof s !== 'object') continue;
    if (s.submitted || s.status === 'SUBMITTED' || s.status === 'OUTPUT_READY' || s.downloaded || s.conformed) {
      shots_submitted += 1;
    }
    if (s.downloaded || s.status === 'OUTPUT_READY' || s.conformed || s.artifact_sha256 || s.sha256) {
      shots_downloaded += 1;
    }
    if (s.conformed === true) {
      shots_conformed += 1;
    }
    const techPass = String(s.technical_verdict || '').toUpperCase() === 'PASS';
    const semPass = String(s.semantic_verdict || '').toUpperCase() === 'PASS';
    if (techPass) shots_technical_pass += 1;
    if (semPass) shots_semantic_pass += 1;
    if (String(s.approval_status || '').toUpperCase() === 'APPROVED' && techPass && semPass) {
      shots_approved += 1;
    }

    const ft = String(s.first_take_decision || '').toUpperCase();
    if (ft === 'APPROVED') {
      firstTakeApproved += 1;
      firstTakeDecided += 1;
    } else if (ft === 'REJECTED' || ft === 'FAIL') {
      firstTakeDecided += 1;
    } else {
      firstTakePending += 1;
    }
  }

  return {
    planned_shots: arr.length,
    shots_submitted,
    shots_downloaded,
    shots_conformed,
    shots_technical_pass,
    shots_semantic_pass,
    shots_approved,
    first_pass_acceptance: {
      approved_on_first_take: firstTakeApproved,
      decided_first_takes: firstTakeDecided,
      pending_first_takes: firstTakePending,
      rate: firstTakeDecided > 0 ? Number((firstTakeApproved / firstTakeDecided).toFixed(4)) : null,
    },
  };
}

function makeGateCheck({
  runId,
  episodeId,
  checkId,
  verdict,
  reasonCodes = [],
  severity = 'critical',
  policyVersion,
  policyHash,
  masterSha,
  startedAt,
  finishedAt,
  evidenceFreshness = 'FRESH',
  extra = {},
}) {
  const safeSha = masterSha && SHA256_HEX_RE.test(masterSha)
    ? masterSha
    : computeCanonicalSha256({ runId, episodeId, checkId, verdict, reasonCodes });
  return {
    schema_version: '1.0.0',
    run_id: runId,
    episode_id: episodeId,
    shot_id: null,
    take_id: null,
    check_id: checkId,
    execution_status: 'COMPLETED',
    verdict,
    applicability: true,
    reason_codes: reasonCodes,
    severity,
    evidence: [
      {
        artifact_id: `gate_eval_${checkId.replace(/[^a-z0-9_.-]/gi, '_')}`,
        sha256: safeSha,
      },
    ],
    detector_name: 'film-core-release-gate',
    detector_version: RELEASE_GATE_VERSION,
    policy_version: policyVersion,
    policy_hash: policyHash,
    evidence_freshness: evidenceFreshness,
    started_at: startedAt,
    finished_at: finishedAt,
    actor_type: 'service',
    actor_id: 'film-core-release-gate',
    ...extra,
  };
}

/**
 * Evaluate full release gate & produce immutable canonical ReleaseManifest (release-manifest.v1)
 * ONLY when ALL gates + authenticated human approval PASS (QA-01..16, CRIT-01, CRIT-02).
 */
export function evaluateReleaseGate({
  episodeManifest,
  masterArtifact,
  edl = null,
  qaChecks = [],
  approvals = [],
  policy,
  priorQaRun = null,
  currentProvenance = null,
  trustedAuthContext = null,
  verifiedSessionIds = null,
  allowInlineHumanSession = true,
  nowMs = Date.now(),
} = {}) {
  const nowIso = new Date(nowMs).toISOString();
  const runId = `rel_gate_${crypto.randomUUID().slice(0, 12)}`;

  if (!policy || typeof policy !== 'object') {
    return {
      schema_version: '1.0.0',
      release_gate_version: RELEASE_GATE_VERSION,
      aggregate_verdict: 'BLOCKED',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      reason_codes: ['MISSING_POLICY'],
      release_manifest: null,
    };
  }

  const episodeId = episodeManifest?.episode_id || 'UNKNOWN_EPISODE';
  const seriesId = episodeManifest?.series_id || 'UNASSIGNED_SERIES';
  const policyVersion = policy.policy_version || policy.policy_id || 'unknown';
  const policyHash = computeCanonicalSha256(policy);
  const masterSha = masterArtifact?.sha256 || null;

  const allChecks = [];
  const reasonCodes = new Set();
  const auditEvents = [];

  // 1. Validate master artifact presence & SHA-256
  if (!masterArtifact || !masterSha || !SHA256_HEX_RE.test(masterSha)) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'artifact.master_hash',
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_MASTER_ARTIFACT_OR_HASH'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
      })
    );
    reasonCodes.add('MISSING_MASTER_ARTIFACT_OR_HASH');
  }

  // 2. Check draft preview prohibition on official release
  if (edl && edl.mode === 'draft_preview' && policy.pilot_rules?.allow_draft_preview_release !== true) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'release.mode_guard',
        verdict: 'FAIL',
        reasonCodes: ['DRAFT_PREVIEW_CANNOT_BE_RELEASED'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
      })
    );
    reasonCodes.add('DRAFT_PREVIEW_CANNOT_BE_RELEASED');
  }

  // 3. Check evidence freshness (STALE -> BLOCKED, QA-10, QA-11, PP-13)
  let freshnessReport = { freshness: 'FRESH', is_stale: false, stale_reasons: [], invalidated_check_groups: [] };
  if (priorQaRun && currentProvenance) {
    freshnessReport = checkEvidenceFreshness(priorQaRun, currentProvenance);
    if (freshnessReport.is_stale) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'evidence.freshness',
          verdict: 'BLOCKED',
          reasonCodes: ['EVIDENCE_STALE', ...freshnessReport.stale_reasons.map((r) => r.code)],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          evidenceFreshness: 'STALE',
          extra: {
            stale: true,
            stale_reasons: freshnessReport.stale_reasons,
            invalidated_check_groups: freshnessReport.invalidated_check_groups,
          },
        })
      );
      reasonCodes.add('EVIDENCE_STALE');
    }
  }

  // 4. Verify non-empty shots, ordered_shot_ids match, & approved selected takes (CRIT-01, QA-02, PP-04)
  const shots = Array.isArray(episodeManifest?.shots) ? episodeManifest.shots : [];
  if (shots.length === 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.shots_non_empty',
        verdict: 'BLOCKED',
        reasonCodes: ['EMPTY_EPISODE_SHOTS'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
      })
    );
    reasonCodes.add('EMPTY_EPISODE_SHOTS');
  }

  if (Array.isArray(episodeManifest?.ordered_shot_ids)) {
    const ordered = episodeManifest.ordered_shot_ids;
    const actual = shots.map((s) => s?.shot_id);
    const matchesOrder =
      ordered.length === actual.length && ordered.every((id, idx) => id === actual[idx]);
    if (!matchesOrder) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'takes.ordered_shot_ids_match',
          verdict: 'BLOCKED',
          reasonCodes: ['ORDERED_SHOT_IDS_MISMATCH'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { expected_ordered_shot_ids: ordered, actual_shot_ids: actual },
        })
      );
      reasonCodes.add('ORDERED_SHOT_IDS_MISMATCH');
    }
  }

  const selectedTakeRaw = [];
  const unapprovedTakes = [];
  const missingTakes = [];

  for (const s of shots) {
    const takeId = s?.take_id || s?.selected_take_id || null;
    const status = String(s?.approval_status || '').toUpperCase();
    const sha = s?.sha256 || s?.artifact_sha256 || null;
    if (!takeId || !sha || !SHA256_HEX_RE.test(sha)) {
      missingTakes.push(s?.shot_id || 'UNKNOWN_SHOT');
    } else if (policy.pilot_rules?.require_approved_selected_takes !== false && status !== 'APPROVED') {
      unapprovedTakes.push({ shot_id: s.shot_id, take_id: takeId, approval_status: status || 'UNVERIFIED' });
    }
    selectedTakeRaw.push({
      shot_id: s?.shot_id || 'UNKNOWN_SHOT',
      legacy_alias: s?.legacy_alias ?? null,
      take_id: takeId,
      artifact_id: s?.artifact_id || (takeId ? `art_${s?.shot_id || 'shot'}_${takeId}` : null),
      sha256: sha,
      approval_status: status || 'IMPORTED_UNVERIFIED',
      approval_event_id: s?.approval_event_id || null,
      qc_revision: Number.isInteger(s?.qc_revision) ? s.qc_revision : 0,
    });
  }

  if (missingTakes.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.selected_present',
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_SELECTED_TAKE_OR_HASH'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: { missing_shots: missingTakes },
      })
    );
    reasonCodes.add('MISSING_SELECTED_TAKE_OR_HASH');
  }
  if (unapprovedTakes.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.selected_approved',
        verdict: 'BLOCKED',
        reasonCodes: ['SELECTED_TAKE_NOT_APPROVED'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: { unapproved_takes: unapprovedTakes },
      })
    );
    reasonCodes.add('SELECTED_TAKE_NOT_APPROVED');
  }

  // 5. Collect provided QA checks (canonical aggregateContractVerdicts will enforce STALE, PENDING, RUNNING, ERROR, and invalid N/A!)
  for (const chk of (Array.isArray(qaChecks) ? qaChecks : [])) {
    if (!chk || !chk.check_id) continue;
    allChecks.push(chk);
    for (const rc of (chk.reason_codes || [])) reasonCodes.add(rc);
  }

  // 6. Validate approvals through Anti-Spoof Guard (QA-12, CRIT-01), REJECTED veto, & Pilot Human Master Review (QA-15)
  const validHumanMasterApprovals = [];
  const validApprovals = [];
  let forgedDetected = false;
  let rejectedDetected = false;

  for (const apr of (Array.isArray(approvals) ? approvals : [])) {
    const res = validateApprovalRecord(apr, {
      expectedSubjectHash: masterSha,
      expectedPolicyVersion: policyVersion,
      trustedAuthContext,
      verifiedSessionIds,
      allowInlineHumanSession,
      nowMs,
    });
    if (res.forged) {
      forgedDetected = true;
      auditEvents.push(res.audit_event);
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.anti_spoof_guard',
          verdict: 'FAIL',
          reasonCodes: ['FORGED_HUMAN_APPROVAL'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { audit_event: res.audit_event, reason: res.reason },
        })
      );
      reasonCodes.add('FORGED_HUMAN_APPROVAL');
    } else if (res.rejected) {
      rejectedDetected = true;
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.rejection_veto',
          verdict: 'FAIL',
          reasonCodes: ['APPROVAL_REJECTED'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: {
            approval_id: res.approval_id,
            actor_id: res.actor_id,
            reason: res.reason,
          },
        })
      );
      reasonCodes.add('APPROVAL_REJECTED');
    } else if (res.valid) {
      validApprovals.push(res);
      if (res.is_authenticated_human && (!apr.scope || apr.scope === 'master' || apr.scope === 'release')) {
        validHumanMasterApprovals.push(res);
      }
    } else if (res.stale) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.freshness',
          verdict: 'BLOCKED',
          reasonCodes: [res.code],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          evidenceFreshness: 'STALE',
          extra: { stale: true, reason: res.reason },
        })
      );
      reasonCodes.add(res.code);
    }
  }

  const requireHumanMaster = policy.pilot_rules?.require_human_master_approval !== false;
  if (requireHumanMaster && !forgedDetected && !rejectedDetected) {
    if (validHumanMasterApprovals.length > 0) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.pilot_human_master_review',
          verdict: 'PASS',
          reasonCodes: [],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { approval_ids: validHumanMasterApprovals.map((a) => a.approval_id) },
        })
      );
    } else {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.pilot_human_master_review',
          verdict: 'REVIEW',
          reasonCodes: ['MISSING_HUMAN_MASTER_APPROVAL'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { reason: 'Pilot policy requires authenticated human review & approval bound to current master_sha256' },
        })
      );
      reasonCodes.add('MISSING_HUMAN_MASTER_APPROVAL');
    }
  }

  // 7. Canonical V3.1 Aggregation via contracts/index.mjs (FAIL > BLOCKED > REVIEW > PASS)
  // Catches missing required checks, STALE checks, PENDING/RUNNING/ERROR checks, and forbidden N/A skips!
  const requiredCheckIds = Array.isArray(policy.required_checks)
    ? policy.required_checks.filter((id) => requireHumanMaster || id !== 'approval.pilot_human_master_review')
    : [];

  const contractAgg = aggregateContractVerdicts(allChecks, {
    requiredCheckIds,
    treatStaleAsBlocked: true,
  });

  for (const rc of contractAgg.reason_codes) reasonCodes.add(rc);
  for (const missingReq of contractAgg.missing_required_checks) {
    reasonCodes.add('MISSING_REQUIRED_CHECK');
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: missingReq,
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_REQUIRED_CHECK'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
      })
    );
  }

  let aggregateVerdict = contractAgg.verdict;
  let exitCode = exitCodeForVerdict(aggregateVerdict);
  const combinedFreshness =
    freshnessReport.is_stale || contractAgg.evidence_freshness === 'STALE' ? 'STALE' : 'FRESH';
  const shotCounters = computeTruthfulShotCounters(shots);

  // 8. Produce immutable canonical release-manifest.v1 ONLY when aggregateVerdict === 'PASS' (QA-16, CRIT-02)
  let releaseManifest = null;
  if (aggregateVerdict === 'PASS') {
    const fallbackApprovalId = validHumanMasterApprovals[0]?.approval_id || validApprovals[0]?.approval_id || null;
    const canonicalSelectedTakes = selectedTakeRaw.map((t) => ({
      shot_id: t.shot_id,
      legacy_alias: t.legacy_alias,
      take_id: t.take_id,
      artifact_id: t.artifact_id,
      sha256: t.sha256,
      approval_status: t.approval_status,
      approval_event_id: t.approval_event_id || (t.approval_status === 'APPROVED' ? fallbackApprovalId : null),
      qc_revision: t.qc_revision,
    }));

    const timelineHashCandidate = edl?.edl_hash || episodeManifest?.edl_hash || episodeManifest?.timeline_hash || null;
    const timelineHash = timelineHashCandidate && SHA256_HEX_RE.test(timelineHashCandidate)
      ? timelineHashCandidate
      : computeCanonicalSha256({ episode_id: episodeId, selected_take_snapshot: canonicalSelectedTakes });

    const sourceCommitCandidate = episodeManifest?.source_commit || currentProvenance?.source_commit || detectSourceCommit();
    const sourceCommit = /^[a-f0-9]{7,40}$/i.test(String(sourceCommitCandidate))
      ? String(sourceCommitCandidate).toLowerCase()
      : '0000000';

    const buildId =
      episodeManifest?.build_id ||
      currentProvenance?.build_id ||
      `film-core-3.1.0-${sourceCommit.slice(0, 7)}`;

    const configHashCandidate = episodeManifest?.config_hash || currentProvenance?.config_hash || null;
    const configHash = configHashCandidate && SHA256_HEX_RE.test(configHashCandidate)
      ? configHashCandidate
      : computeCanonicalSha256({ policy_hash: policyHash, release_gate_version: RELEASE_GATE_VERSION });

    const releaseId = `rel_${episodeId}_${masterSha.slice(0, 12)}`;
    const masterArtifactId = masterArtifact.artifact_id || `art_master_${masterSha.slice(0, 12)}`;
    const evidenceManifestUri =
      masterArtifact.evidence_manifest_uri ||
      masterArtifact.logical_uri ||
      `artifact://episodes/${episodeId}/releases/${releaseId}/evidence-manifest.json`;

    const gateResults = contractAgg.child_results
      .filter((c) => c.applicable !== false && c.verdict)
      .map((c) => ({
        gate_id: c.check_id,
        run_id: runId,
        verdict: c.verdict,
        reason_codes: Array.isArray(c.reason_codes) ? c.reason_codes : [],
        evidence_freshness: c.evidence_freshness || 'FRESH',
        policy_version: policyVersion,
      }));

    const manifestBody = {
      schema_version: '1.0.0',
      release_id: releaseId,
      episode_id: episodeId,
      series_id: seriesId,
      manifest_revision: Number.isInteger(episodeManifest?.manifest_revision) && episodeManifest.manifest_revision >= 1
        ? episodeManifest.manifest_revision
        : 1,
      master_artifact_id: masterArtifactId,
      master_sha256: masterSha,
      timeline_hash: timelineHash,
      policy_version: policyVersion,
      policy_hash: policyHash,
      aggregate_verdict: 'PASS',
      selected_take_snapshot: canonicalSelectedTakes,
      gate_results: gateResults,
      approval_ids: validApprovals.map((a) => a.approval_id),
      human_approval_id: validHumanMasterApprovals[0]?.approval_id || null,
      evidence_manifest_uri: evidenceManifestUri,
      source_commit: sourceCommit,
      build_id: buildId,
      config_hash: configHash,
      implementation_status: episodeManifest?.implementation_status || 'OFFLINE_VERIFIED',
      created_at: nowIso,
    };

    const packageHash = computeCanonicalSha256(manifestBody);
    const candidateManifest = Object.freeze({
      ...manifestBody,
      package_hash: packageHash,
      manifest_hash: packageHash,
      immutable: true,
    });

    // Self-check post-condition against canonical release-manifest.v1.schema.json!
    const contractCheck = validateV31Contract('release-manifest', candidateManifest);
    if (!contractCheck.ok) {
      aggregateVerdict = 'BLOCKED';
      exitCode = EXIT_CODES.BLOCKED;
      reasonCodes.add('RELEASE_MANIFEST_CONTRACT_INVALID');
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'release.manifest_contract',
          verdict: 'BLOCKED',
          reasonCodes: ['RELEASE_MANIFEST_CONTRACT_INVALID'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { contract_errors: contractCheck.errors },
        })
      );
      releaseManifest = null;
    } else {
      releaseManifest = candidateManifest;
    }
  }

  return {
    schema_version: '1.0.0',
    release_gate_version: RELEASE_GATE_VERSION,
    run_id: runId,
    episode_id: episodeId,
    policy_version: policyVersion,
    policy_hash: policyHash,
    evidence_freshness: combinedFreshness,
    freshness_details: freshnessReport,
    aggregate_verdict: aggregateVerdict,
    verdict: aggregateVerdict,
    exit_code: exitCode,
    publish_authorized: false, // Release PASS != external channel publish authorization (Section 6.4)
    shot_counters: shotCounters,
    checks: allChecks,
    reason_codes: Array.from(reasonCodes),
    audit_events: auditEvents,
    release_manifest: releaseManifest,
    evaluated_at: nowIso,
  };
}
