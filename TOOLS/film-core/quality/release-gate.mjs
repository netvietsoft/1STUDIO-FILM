#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Release Gate, Anti-Spoof Approval Guard & Immutable Release Manifest
 * Tasks: U09, U10, U11, F02, QA-01..16, PP-04, PP-07, CRIT-01, CRIT-02, MAJ-02
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies.
 * Strict aggregation precedence: FAIL (2) > BLOCKED (4) > REVIEW (3) > PASS (0).
 * Delegates check aggregation & ReleaseManifest validation directly to TOOLS/film-core/contracts/index.mjs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
import { ArtifactResolver, checkEvidenceFreshness } from './evidence/provenance.mjs';

export const RELEASE_GATE_VERSION = 'film-core-release-gate/3.2.0';

export const ALLOWED_APPROVAL_ACTOR_TYPES = Object.freeze([
  'human',
  'service',
  'operator',
  'admin',
]);

export const DEFAULT_TRUSTED_SERVICE_PRINCIPALS = Object.freeze([
  'film-core-qa',
  'qa-service',
  'qc-engine',
  'studio-service',
  'agent-3',
  'agent-13',
  'system-qa',
]);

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
function verifyServiceApprovalHmac(approval, secret) {
  if (!secret || typeof secret !== 'string' || secret.length < 16) return false;
  const sig = approval?.hmac_signature || approval?.signature || null;
  if (typeof sig !== 'string' || !/^[a-f0-9]{64}$/i.test(sig.trim())) return false;
  const payload = {
    approval_id: approval.approval_id || null,
    actor_type: String(approval.actor_type || '').toLowerCase(),
    actor_id: String(approval.actor_id || approval.approver_id || approval.actor_name || ''),
    subject_hash:
      approval.subject_hash ||
      approval.target_hash ||
      approval.artifact_hash ||
      approval.take_sha256 ||
      approval.master_sha256 ||
      null,
    episode_id: approval.episode_id || null,
    shot_id: approval.shot_id || null,
    take_id: approval.take_id || approval.subject_id || null,
    policy_hash: approval.policy_hash || null,
  };
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(computeCanonicalSha256(payload), 'utf8')
    .digest('hex');
  const providedBuf = Buffer.from(sig.trim().toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  return providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function verifyApprovalInAuthoritativeStore(approval, approvalStore, { expectedSubjectHash = null } = {}) {
  if (!approvalStore || !approval?.approval_id) return false;
  const approvalId = String(approval.approval_id).trim();
  if (!approvalId) return false;
  let stored = null;
  try {
    if (typeof approvalStore.queryOne === 'function') {
      stored = approvalStore.queryOne('SELECT * FROM approvals WHERE approval_id = ?', [approvalId]);
    } else if (typeof approvalStore.get === 'function') {
      stored = approvalStore.get(approvalId);
    } else if (typeof approvalStore === 'object' && Object.prototype.hasOwnProperty.call(approvalStore, approvalId)) {
      stored = approvalStore[approvalId];
    }
  } catch {
    return false;
  }
  if (!stored || typeof stored !== 'object') return false;
  const storedDecision = String(stored.decision || '').toUpperCase();
  if (storedDecision !== 'APPROVED') return false;
  const reqActorType = String(approval.actor_type || '').toLowerCase();
  const reqActorId = String(approval.actor_id || approval.approver_id || approval.actor_name || '');
  if (String(stored.actor_type || '').toLowerCase() !== reqActorType) return false;
  if (String(stored.actor_id || '') !== reqActorId) return false;
  const reqHash =
    expectedSubjectHash ||
    approval.subject_hash ||
    approval.target_hash ||
    approval.artifact_hash ||
    approval.take_sha256 ||
    approval.master_sha256 ||
    null;
  if (reqHash && String(stored.subject_hash || '') !== String(reqHash)) return false;
  return true;
}

export function validateApprovalRecord(
  approval,
  {
    expectedSubjectHash = null,
    expectedPolicyVersion = null,
    expectedPolicyHash = null,
    expectedEpisodeId = null,
    expectedShotId = null,
    expectedTakeId = null,
    requireStrictBinding = false,
    requireVerifiedPrincipal = false,
    trustedServicePrincipals = null,
    approvalStore = null,
    serviceApprovalHmacSecret = null,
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

  // Q346-03 #6.3: Strictly validate actor_type enum against ALLOWED_APPROVAL_ACTOR_TYPES (reject 'invented_role' etc.)
  if (!ALLOWED_APPROVAL_ACTOR_TYPES.includes(actorType)) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      invalid_actor: true,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'INVALID_APPROVAL_ACTOR_TYPE',
      actor_type: actorType || null,
      actor_id: actorId || null,
      allowed_actor_types: ALLOWED_APPROVAL_ACTOR_TYPES,
      real_caller_identity: realCallerIdentity,
      reason: `Unrecognized approval actor_type "${actorType || ''}"; allowed: ${ALLOWED_APPROVAL_ACTOR_TYPES.join(', ')}`,
    };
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

  // Q346-03 #6.3: Non-human (service/operator/admin) approvals require verified principal when enforced
  let principalVerifiedVia = claimsHumanIdentity ? 'authenticated_human_session' : 'unconstrained';
  if (!claimsHumanIdentity && actorType !== 'human' && requireVerifiedPrincipal) {
    const trustedSet = new Set(DEFAULT_TRUSTED_SERVICE_PRINCIPALS);
    if (trustedServicePrincipals instanceof Set) {
      for (const p of trustedServicePrincipals) {
        if (typeof p === 'string' && p.trim()) trustedSet.add(p.trim());
      }
    } else if (Array.isArray(trustedServicePrincipals)) {
      for (const p of trustedServicePrincipals) {
        if (typeof p === 'string' && p.trim()) trustedSet.add(p.trim());
      }
    }
    const trimmedActorId = actorId.trim();
    const inTrustedList = Boolean(trimmedActorId && trustedSet.has(trimmedActorId));
    const inStore = verifyApprovalInAuthoritativeStore(approval, approvalStore, { expectedSubjectHash });
    const validHmac = verifyServiceApprovalHmac(approval, serviceApprovalHmacSecret);

    if (inStore) {
      principalVerifiedVia = 'authoritative_approval_store';
    } else if (validHmac) {
      principalVerifiedVia = 'hmac_signed_service_approval';
    } else if (inTrustedList) {
      principalVerifiedVia = 'trusted_service_principal';
    } else {
      return {
        valid: false,
        forged: false,
        rejected: false,
        invalid_principal: true,
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'UNVERIFIED_APPROVAL_PRINCIPAL',
        approval_id: approval.approval_id || null,
        actor_type: actorType,
        actor_id: trimmedActorId || null,
        real_caller_identity: realCallerIdentity,
        reason: `Unverified non-human approval principal "${trimmedActorId || ''}" (actor_type="${actorType}"); must be a recognized studio principal, recorded in authoritative approval store, or HMAC-signed`,
      };
    }
  }

  if (expectedSubjectHash) {
    const subjectHash =
      approval.subject_hash ||
      approval.target_hash ||
      approval.artifact_hash ||
      approval.take_sha256 ||
      approval.master_sha256 ||
      null;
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

  const providedShotId =
    typeof approval.shot_id === 'string' && approval.shot_id.trim() !== ''
      ? approval.shot_id.trim()
      : null;
  if (
    expectedShotId &&
    ((requireStrictBinding && !providedShotId) ||
      (providedShotId && providedShotId !== String(expectedShotId)))
  ) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      stale: true,
      verdict: 'BLOCKED',
      code: providedShotId ? 'APPROVAL_SHOT_ID_MISMATCH' : 'APPROVAL_MISSING_SHOT_ID',
      expected_shot_id: expectedShotId,
      actual_shot_id: providedShotId,
      real_caller_identity: realCallerIdentity,
      reason: providedShotId
        ? `Approval is bound to shot "${providedShotId}", expected "${expectedShotId}"`
        : `Approval is missing required shot_id binding (expected "${expectedShotId}")`,
    };
  }

  const providedTakeId =
    typeof (approval.take_id || approval.subject_id) === 'string' &&
    String(approval.take_id || approval.subject_id).trim() !== ''
      ? String(approval.take_id || approval.subject_id).trim()
      : null;
  if (
    expectedTakeId &&
    ((requireStrictBinding && !providedTakeId) ||
      (providedTakeId && providedTakeId !== String(expectedTakeId)))
  ) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      stale: true,
      verdict: 'BLOCKED',
      code: providedTakeId ? 'APPROVAL_TAKE_ID_MISMATCH' : 'APPROVAL_MISSING_TAKE_ID',
      expected_take_id: expectedTakeId,
      actual_take_id: providedTakeId,
      real_caller_identity: realCallerIdentity,
      reason: providedTakeId
        ? `Approval is bound to take "${providedTakeId}", expected "${expectedTakeId}"`
        : `Approval is missing required take_id binding (expected "${expectedTakeId}")`,
    };
  }

  const providedEpisodeId =
    typeof approval.episode_id === 'string' && approval.episode_id.trim() !== ''
      ? approval.episode_id.trim()
      : null;
  if (
    expectedEpisodeId &&
    ((requireStrictBinding && !providedEpisodeId) ||
      (providedEpisodeId && providedEpisodeId !== String(expectedEpisodeId)))
  ) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      stale: true,
      verdict: 'BLOCKED',
      code: providedEpisodeId ? 'APPROVAL_EPISODE_MISMATCH' : 'APPROVAL_MISSING_EPISODE_ID',
      expected_episode_id: expectedEpisodeId,
      actual_episode_id: providedEpisodeId,
      real_caller_identity: realCallerIdentity,
      reason: providedEpisodeId
        ? `Approval is bound to episode "${providedEpisodeId}", expected "${expectedEpisodeId}"`
        : `Approval is missing required episode_id binding (expected "${expectedEpisodeId}")`,
    };
  }

  const providedPolicyVersion =
    typeof approval.policy_version === 'string' && approval.policy_version.trim() !== ''
      ? approval.policy_version.trim()
      : null;
  if (
    expectedPolicyVersion &&
    ((requireStrictBinding && !providedPolicyVersion) ||
      (providedPolicyVersion && providedPolicyVersion !== String(expectedPolicyVersion)))
  ) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      stale: true,
      verdict: 'BLOCKED',
      code: providedPolicyVersion ? 'APPROVAL_POLICY_VERSION_MISMATCH' : 'APPROVAL_MISSING_POLICY_VERSION',
      expected_policy_version: expectedPolicyVersion,
      actual_policy_version: providedPolicyVersion,
      real_caller_identity: realCallerIdentity,
      reason: providedPolicyVersion
        ? 'Approval was issued under a different policy version'
        : `Approval is missing required policy_version binding (expected "${expectedPolicyVersion}")`,
    };
  }

  const providedPolicyHash =
    typeof approval.policy_hash === 'string' && approval.policy_hash.trim() !== ''
      ? approval.policy_hash.trim()
      : null;
  if (
    expectedPolicyHash &&
    ((requireStrictBinding && !providedPolicyHash) ||
      (providedPolicyHash && providedPolicyHash !== String(expectedPolicyHash)))
  ) {
    return {
      valid: false,
      forged: false,
      rejected: false,
      stale: true,
      verdict: 'BLOCKED',
      code: providedPolicyHash ? 'APPROVAL_POLICY_HASH_MISMATCH' : 'APPROVAL_MISSING_POLICY_HASH',
      expected_policy_hash: expectedPolicyHash,
      actual_policy_hash: providedPolicyHash,
      real_caller_identity: realCallerIdentity,
      reason: providedPolicyHash
        ? 'Approval was issued under a different policy hash'
        : `Approval is missing required policy_hash binding (expected "${expectedPolicyHash}")`,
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
    principal_verified_via: principalVerifiedVia,
    is_authenticated_human: claimsHumanIdentity && authSource === 'authenticated_human_session',
    subject_hash:
      approval.subject_hash ||
      approval.target_hash ||
      approval.artifact_hash ||
      approval.take_sha256 ||
      approval.master_sha256 ||
      null,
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

function hasArtifactLocator(art) {
  if (!art || typeof art !== 'object') return false;
  return Boolean(
    art.relative_path ||
    art.local_path ||
    art.artifact_path ||
    art.logical_uri ||
    art.artifact_uri ||
    art.uri ||
    art.file ||
    art.path
  );
}

function toResolverRef(art, fallbackId) {
  const ref = { ...(art || {}) };
  if (!ref.artifact_id) ref.artifact_id = fallbackId;
  if (!ref.logical_uri && ref.artifact_uri) ref.logical_uri = ref.artifact_uri;
  if (!ref.local_path && ref.artifact_path) ref.local_path = ref.artifact_path;
  if (!ref.local_path && ref.file) ref.local_path = ref.file;
  if (!ref.local_path && ref.path) ref.local_path = ref.path;
  if (!ref.sha256 && ref.artifact_sha256) ref.sha256 = ref.artifact_sha256;
  return ref;
}

function lookupArtifactInRegistry(art, fallbackId, artifactRegistry) {
  if (!artifactRegistry) return null;
  const keys = [
    art?.artifact_id,
    art?.selected_take_id,
    art?.take_id,
    art?.sha256,
    art?.artifact_sha256,
    fallbackId,
  ].filter((k) => typeof k === 'string' && k.trim().length > 0);

  for (const k of keys) {
    let found = null;
    if (artifactRegistry instanceof Map && artifactRegistry.has(k)) {
      found = artifactRegistry.get(k);
    } else if (typeof artifactRegistry === 'object' && Object.prototype.hasOwnProperty.call(artifactRegistry, k)) {
      found = artifactRegistry[k];
    }
    if (found) {
      if (typeof found === 'string') return { local_path: found };
      if (typeof found === 'object') return found;
    }
  }
  return null;
}

function resolveArtifactStrict(
  art,
  fallbackId,
  {
    artifactResolver = null,
    artifactRegistry = null,
    baseDir = null,
    studioRoot = null,
    cacheDir = null,
    uriHandlers = null,
  } = {}
) {
  const regEntry = lookupArtifactInRegistry(art, fallbackId, artifactRegistry);
  const merged = regEntry ? { ...regEntry, ...(art || {}) } : (art || {});
  if (regEntry && !hasArtifactLocator(art) && hasArtifactLocator(regEntry)) {
    if (!merged.local_path && regEntry.local_path) merged.local_path = regEntry.local_path;
    if (!merged.relative_path && regEntry.relative_path) merged.relative_path = regEntry.relative_path;
    if (!merged.logical_uri && regEntry.logical_uri) merged.logical_uri = regEntry.logical_uri;
    if (!merged.artifact_uri && regEntry.artifact_uri) merged.artifact_uri = regEntry.artifact_uri;
  }
  const ref = toResolverRef(merged, fallbackId);

  // Also allow cacheDir resolution by exact SHA-256 when locator is absent
  if (!hasArtifactLocator(ref) && cacheDir && ref.sha256 && SHA256_HEX_RE.test(String(ref.sha256))) {
    const cachedCandidate = path.join(path.resolve(cacheDir), String(ref.sha256));
    if (fs.existsSync(cachedCandidate)) {
      ref.local_path = cachedCandidate;
    }
  }

  if (artifactResolver && typeof artifactResolver.resolve === 'function') {
    return artifactResolver.resolve(ref);
  }
  if (!hasArtifactLocator(ref)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'ARTIFACT_LOCATOR_MISSING',
      artifact_id: ref.artifact_id || fallbackId,
      reason: `Artifact ${ref.artifact_id || fallbackId} has no local_path, relative_path, logical_uri, or cached bytes to verify`,
    };
  }
  const primaryRoot = baseDir || studioRoot || process.cwd();
  const primaryResolver = new ArtifactResolver({
    rootDir: primaryRoot,
    cacheDir: cacheDir || null,
    uriHandlers: uriHandlers || {},
  });
  const first = primaryResolver.resolve(ref);
  if (first.ok) return first;
  // Never fallback past cryptographic/security rejections
  if (first.code !== 'ARTIFACT_NOT_FOUND') return first;
  if (studioRoot && path.resolve(studioRoot) !== path.resolve(primaryRoot)) {
    const fallbackResolver = new ArtifactResolver({
      rootDir: studioRoot,
      cacheDir: cacheDir || null,
      uriHandlers: uriHandlers || {},
    });
    return fallbackResolver.resolve(ref);
  }
  return first;
}

function classifyApprovalScope(apr) {
  const scope = String(apr?.scope || apr?.subject_type || '').toLowerCase().trim();
  if (scope === 'take' || scope === 'shot') return 'take';
  if (scope === 'master' || scope === 'release' || scope === 'episode') return 'master';
  if (apr?.take_id || apr?.shot_id) return 'take';
  return 'master';
}

/**
 * Only explicitly shot/take-scoped check families (e.g. `semantic.*`, `shot.*`, `take.*`)
 * may bind to a shot/take target instead of the release master artifact.
 * Master-scoped checks (`technical.*`, `continuity.*`, etc.) MUST ALWAYS verify `masterSha`
 * binding — NEVER allow attaching `shot_id`/`take_id` to bypass master hash verification (CRIT-01)!
 */
function isShotScopedCheckId(checkId) {
  const norm = String(checkId || '').toLowerCase().trim();
  return norm.startsWith('semantic.') || norm.startsWith('shot.') || norm.startsWith('take.');
}

function extractCheckApplicability(chk) {
  if (chk && typeof chk.applicability === 'object' && chk.applicability !== null) {
    return {
      applicable: chk.applicability.applicable !== false,
      reason: chk.applicability.reason ?? chk.applicability_reason ?? null,
    };
  }
  if (typeof chk?.applicability === 'boolean') {
    return {
      applicable: chk.applicability,
      reason: chk.applicability_reason ?? null,
    };
  }
  return {
    applicable: true,
    reason: null,
  };
}

function hasNonEmptyDialogueValue(val) {
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) {
    return val.some((item) => {
      if (typeof item === 'string') return item.trim().length > 0;
      if (item && typeof item === 'object') {
        return Object.values(item).some((v) => typeof v === 'string' && v.trim().length > 0);
      }
      return Boolean(item);
    });
  }
  if (val && typeof val === 'object') {
    return Object.values(val).some((v) => typeof v === 'string' && v.trim().length > 0);
  }
  return false;
}

function shotDeclaresDialogue(shot) {
  if (!shot || typeof shot !== 'object') return false;
  if (shot.dialogue_required === true) return true;
  if (hasNonEmptyDialogueValue(shot.expected_dialogue)) return true;
  if (
    Array.isArray(shot.expected_speakers) &&
    shot.expected_speakers.some((x) => hasNonEmptyDialogueValue(x))
  ) {
    return true;
  }
  if (Array.isArray(shot.dialogue_lines) && shot.dialogue_lines.length > 0) return true;
  if (hasNonEmptyDialogueValue(shot.dialogue)) return true;
  const audioPol = String(shot.audio_policy || '').toLowerCase().trim();
  if (audioPol === 'dialogue_required' || audioPol === 'dialogue') return true;
  return false;
}

function isShotSilentIntentional(shot) {
  if (!shot || typeof shot !== 'object') return false;
  if (shotDeclaresDialogue(shot)) return false;
  return String(shot.audio_policy || '').toLowerCase().trim() === 'silent_intentional';
}

/**
 * Derive authoritative allowedNaCheckIds STRICTLY from trusted `policy` + `episodeManifest` (Q346-01, RT-CRIT-03, RT-R2-MAJ-01).
 * NEVER reads `policy_allows_na` from untrusted QA checks!
 * Fail-closed: `episodeManifest.audio_policy === 'silent_intentional'` NEVER authorizes global N/A on
 * `semantic.dialogue_and_voice` if ANY shot (or the episode manifest) declares dialogue or if policy forbids it!
 */
function deriveAuthoritativeAllowedNaChecks(policy, episodeManifest, shots = []) {
  const globalAllowed = new Set();
  const perShotAllowed = new Map(); // shot_id -> Set<check_id>

  const policyLists = [
    policy?.na_allowed_checks,
    policy?.pilot_rules?.na_allowed_checks,
  ];
  for (const list of policyLists) {
    if (Array.isArray(list)) {
      for (const id of list) {
        if (typeof id === 'string' && id.trim()) {
          globalAllowed.add(id.trim());
        }
      }
    }
  }

  const policyAllowsSilentDialogueNa =
    policy?.applicability_rules?.['semantic.dialogue_and_voice']?.allow_na_when_silent_intentional !== false &&
    policy?.allow_na_when_silent_intentional !== false &&
    policy?.allow_silent_intentional_dialogue_na !== false &&
    policy?.pilot_rules?.allow_na_when_silent_intentional !== false &&
    policy?.pilot_rules?.allow_silent_intentional_dialogue_na !== false;

  const anyShotDeclaresDialogue = Array.isArray(shots) && shots.some((s) => shotDeclaresDialogue(s));
  const episodeDeclaresDialogue = shotDeclaresDialogue(episodeManifest) || anyShotDeclaresDialogue;

  const episodeSilent =
    policyAllowsSilentDialogueNa &&
    !episodeDeclaresDialogue &&
    (String(episodeManifest?.audio_policy || '').toLowerCase().trim() === 'silent_intentional' ||
      (shots.length > 0 && shots.every((s) => isShotSilentIntentional(s))));

  if (episodeSilent) {
    globalAllowed.add('semantic.dialogue_and_voice');
  }

  for (const s of shots) {
    if (!s || !s.shot_id) continue;
    const shotSet = new Set(globalAllowed);
    if (policyAllowsSilentDialogueNa && isShotSilentIntentional(s)) {
      shotSet.add('semantic.dialogue_and_voice');
    }
    perShotAllowed.set(s.shot_id, shotSet);
  }

  // Union of globally allowed + any check authorized on at least one genuinely silent shot
  // (master-scoped and per-shot checks are strictly validated against globalAllowed / perShotAllowed!)
  const aggregateAllowed = new Set(globalAllowed);
  for (const sSet of perShotAllowed.values()) {
    for (const id of sSet) aggregateAllowed.add(id);
  }

  return { globalAllowed, perShotAllowed, aggregateAllowed };
}

/**
 * Evaluate full release gate & produce immutable canonical ReleaseManifest (release-manifest.v1)
 * ONLY when ALL gates + object-bound QA provenance + verified artifact bytes + authenticated human approval PASS (QA-01..16, CRIT-01, CRIT-02, F02, Q346-01..03).
 */
export function evaluateReleaseGate({
  episodeManifest,
  masterArtifact,
  edl = null,
  qaChecks = [],
  approvals = [],
  takeApprovals = null,
  policy,
  priorQaRun = null,
  currentProvenance = null,
  trustedAuthContext = null,
  verifiedSessionIds = null,
  trustedServicePrincipals = null,
  approvalStore = null,
  serviceApprovalHmacSecret = null,
  allowInlineHumanSession = true,
  verifyArtifacts = undefined,
  artifactResolver = null,
  artifactRegistry = null,
  baseDir = null,
  studioRoot = null,
  cacheDir = null,
  uriHandlers = null,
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
      code: 'MISSING_POLICY',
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

  // 1. Validate master artifact presence, SHA-256 & real disk bytes/hash via ArtifactResolver (F02)
  const masterShaValid = Boolean(masterArtifact && masterSha && SHA256_HEX_RE.test(masterSha));
  if (!masterShaValid) {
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

  const shouldVerifyMaster = verifyArtifacts !== false;
  let resolvedMasterArtifact = null;
  if (masterShaValid && shouldVerifyMaster) {
    const resolved = resolveArtifactStrict(
      masterArtifact,
      masterArtifact.artifact_id || `master_${episodeId}`,
      { artifactResolver, artifactRegistry, baseDir, studioRoot, cacheDir, uriHandlers }
    );
    if (!resolved.ok) {
      const codes =
        resolved.code === 'ARTIFACT_HASH_MISMATCH'
          ? ['ARTIFACT_HASH_MISMATCH']
          : ['MASTER_ARTIFACT_UNRESOLVED', resolved.code || 'ARTIFACT_NOT_FOUND'];
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'artifact.master_verify',
          verdict: 'BLOCKED',
          reasonCodes: codes,
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: {
            resolver_code: resolved.code || null,
            reason: resolved.reason || 'Master artifact could not be resolved or verified on disk',
          },
        })
      );
      for (const c of codes) reasonCodes.add(c);
    } else {
      resolvedMasterArtifact = resolved;
    }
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

  // 3. Verify non-empty shots, ordered_shot_ids match, selected take hashes, disk verification & per-take approvals (CRIT-01, QA-02, PP-04, F02)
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

  const shotsById = new Map();
  const shotsByTakeId = new Map();
  const selectedTakeRaw = [];
  const selectedTakeConflicts = [];
  const unapprovedTakes = [];
  const missingTakes = [];
  const missingTakeApprovalIds = [];
  const unresolvedTakeArtifacts = [];

  for (const s of shots) {
    const shotId = s?.shot_id || 'UNKNOWN_SHOT';
    // Q346-03 #6.1: Canonical selected_take_id takes precedence; conflicting alias take_id MUST fail closed!
    const canonicalSelectedTakeId =
      typeof s?.selected_take_id === 'string' && s.selected_take_id.trim() !== ''
        ? s.selected_take_id.trim()
        : null;
    const aliasTakeId =
      typeof s?.take_id === 'string' && s.take_id.trim() !== ''
        ? s.take_id.trim()
        : null;
    if (canonicalSelectedTakeId && aliasTakeId && canonicalSelectedTakeId !== aliasTakeId) {
      selectedTakeConflicts.push({
        shot_id: shotId,
        selected_take_id: canonicalSelectedTakeId,
        take_id: aliasTakeId,
      });
    }
    const takeId = canonicalSelectedTakeId || aliasTakeId || null;
    const status = String(s?.approval_status || '').toUpperCase();
    const sha = s?.sha256 || s?.artifact_sha256 || null;
    const approvalEventId =
      typeof s?.approval_event_id === 'string' && s.approval_event_id.trim().length > 0
        ? s.approval_event_id.trim()
        : null;

    if (s?.shot_id) shotsById.set(s.shot_id, { shot: s, takeId, sha, status, approvalEventId });
    if (takeId) shotsByTakeId.set(takeId, { shot: s, shotId, takeId, sha, status, approvalEventId });

    if (!takeId || !sha || !SHA256_HEX_RE.test(sha)) {
      missingTakes.push(shotId);
    } else if (policy.pilot_rules?.require_approved_selected_takes !== false) {
      if (status !== 'APPROVED') {
        unapprovedTakes.push({ shot_id: shotId, take_id: takeId, approval_status: status || 'UNVERIFIED' });
      } else if (!approvalEventId) {
        // F02: Every selected APPROVED take MUST carry its OWN non-empty approval_event_id (NEVER borrow master approval!)
        missingTakeApprovalIds.push({ shot_id: shotId, take_id: takeId });
      }
    }

    // Q346-03 #6.2: Mandatory real bytes resolution for EVERY selected take when verifyArtifacts !== false!
    if (verifyArtifacts !== false && takeId && sha && SHA256_HEX_RE.test(sha)) {
      const takeRes = resolveArtifactStrict(
        s,
        s?.artifact_id || `art_${shotId}_${takeId}`,
        { artifactResolver, artifactRegistry, baseDir, studioRoot, cacheDir, uriHandlers }
      );
      if (!takeRes.ok) {
        unresolvedTakeArtifacts.push({
          shot_id: shotId,
          take_id: takeId,
          code: takeRes.code || 'ARTIFACT_NOT_FOUND',
          reason: takeRes.reason || 'Take artifact could not be resolved or hash-verified',
        });
      }
    }

    selectedTakeRaw.push({
      shot_id: shotId,
      legacy_alias: s?.legacy_alias ?? null,
      take_id: takeId,
      artifact_id: s?.artifact_id || (takeId ? `art_${shotId}_${takeId}` : null),
      sha256: sha,
      approval_status: status || 'IMPORTED_UNVERIFIED',
      approval_event_id: approvalEventId,
      qc_revision: Number.isInteger(s?.qc_revision) ? s.qc_revision : 0,
    });
  }

  if (selectedTakeConflicts.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.selected_take_id_conflict',
        verdict: 'BLOCKED',
        reasonCodes: ['SELECTED_TAKE_ID_CONFLICT'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: {
          conflicts: selectedTakeConflicts,
          reason: 'Manifest shot declares conflicting selected_take_id and legacy take_id alias',
        },
      })
    );
    reasonCodes.add('SELECTED_TAKE_ID_CONFLICT');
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
  if (missingTakeApprovalIds.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.selected_approval_event',
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_TAKE_APPROVAL_EVENT_ID'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: {
          missing_approval_event_takes: missingTakeApprovalIds,
          reason: 'Every approved selected take must carry its own genuine approval_event_id; borrowing master approval is forbidden',
        },
      })
    );
    reasonCodes.add('MISSING_TAKE_APPROVAL_EVENT_ID');
  }
  if (unresolvedTakeArtifacts.length > 0) {
    const hasHashMismatch = unresolvedTakeArtifacts.some((u) => u.code === 'ARTIFACT_HASH_MISMATCH');
    const takeCodes = hasHashMismatch
      ? ['ARTIFACT_HASH_MISMATCH', 'TAKE_ARTIFACT_UNRESOLVED']
      : ['TAKE_ARTIFACT_UNRESOLVED'];
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'artifact.take_verify',
        verdict: 'BLOCKED',
        reasonCodes: takeCodes,
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: { unresolved_takes: unresolvedTakeArtifacts },
      })
    );
    for (const c of takeCodes) reasonCodes.add(c);
  }

  // 4. Validate provided QA checks: Trusted N/A authority (Q346-01), full QAResult contract validation (Q346-02 #5.2),
  // strict object/episode/policy/take/hash/EDL binding (F02, Q346-02 #5.3), & per-take coverage tracking (Q346-02 #5.1)
  const allowedNaInfo = deriveAuthoritativeAllowedNaChecks(policy, episodeManifest, shots);
  const rawQaList = Array.isArray(qaChecks) ? qaChecks : [];
  let allChecksProvenanceVerified = rawQaList.length > 0;
  const qaBindingFailures = [];
  const missingProvenanceChecks = [];
  const edlHashDriftDetails = [];
  const coveredShotCheckKeys = new Set(); // `${checkId}::${shotId}::${takeId}`

  // Authoritative EDL hash resolution & internal consistency check (Q346-02 #5.3)
  const edlObjHash = edl?.edl_hash || edl?.timeline_hash || null;
  const manifestEdlHash = episodeManifest?.edl_hash || episodeManifest?.timeline_hash || null;
  if (edlObjHash && manifestEdlHash && String(edlObjHash) !== String(manifestEdlHash)) {
    edlHashDriftDetails.push({
      source: 'edl_vs_episode_manifest',
      edl_hash: edlObjHash,
      manifest_edl_hash: manifestEdlHash,
    });
  }
  const inputEdlHash = edlObjHash || manifestEdlHash || null;
  if (inputEdlHash && !SHA256_HEX_RE.test(String(inputEdlHash))) {
    edlHashDriftDetails.push({
      source: 'invalid_edl_hash_format',
      provided: String(inputEdlHash),
    });
  }

  for (let idx = 0; idx < rawQaList.length; idx += 1) {
    const chk = rawQaList[idx];
    if (!chk || typeof chk !== 'object' || !chk.check_id) {
      allChecksProvenanceVerified = false;
      qaBindingFailures.push({ index: idx, check_id: null, codes: ['QA_RESULT_SCHEMA_INVALID'] });
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: `qa.schema.invalid_${idx}`,
          verdict: 'BLOCKED',
          reasonCodes: ['QA_RESULT_SCHEMA_INVALID'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { index: idx, reason: 'QA check entry must be an object with non-empty check_id' },
        })
      );
      reasonCodes.add('QA_RESULT_SCHEMA_INVALID');
      continue;
    }

    const chkReasons = [];
    const chkShotId =
      typeof (chk.shot_id ?? chk.subject?.shot_id) === 'string' && String(chk.shot_id ?? chk.subject?.shot_id).trim() !== ''
        ? String(chk.shot_id ?? chk.subject?.shot_id).trim()
        : null;
    const chkTakeId =
      typeof (chk.take_id ?? chk.subject?.take_id) === 'string' && String(chk.take_id ?? chk.subject?.take_id).trim() !== ''
        ? String(chk.take_id ?? chk.subject?.take_id).trim()
        : null;

    // 4.0 Q346-01: Trusted N/A Authority & FAIL/ERROR masking guard
    const chkApp = extractCheckApplicability(chk);
    const rawVerdictUpper = typeof chk.verdict === 'string' ? chk.verdict.toUpperCase() : null;
    const rawExecStatusUpper = typeof chk.execution_status === 'string' ? chk.execution_status.toUpperCase() : 'COMPLETED';
    let isAuthorizedNa = false;
    let naRejected = false;
    let checkForAggregation = chk;

    if (!chkApp.applicable) {
      const hasNonEmptyReason = typeof chkApp.reason === 'string' && chkApp.reason.trim().length > 0;
      const isFailureMaskedAsNa =
        rawVerdictUpper === 'FAIL' ||
        rawVerdictUpper === 'ERROR' ||
        rawExecStatusUpper === 'ERROR';

      if (isFailureMaskedAsNa) {
        // NEVER allow FAIL or ERROR checks to be stripped/masked via applicability=false!
        naRejected = true;
        const failMaskCodes = Array.from(
          new Set(['NA_MASKING_FAILURE_FORBIDDEN', ...(Array.isArray(chk.reason_codes) ? chk.reason_codes : [])])
        );
        allChecks.push(
          makeGateCheck({
            runId,
            episodeId,
            checkId: `qa.na_masking_guard.${chk.check_id}`,
            verdict: 'FAIL',
            reasonCodes: failMaskCodes,
            policyVersion,
            policyHash,
            masterSha,
            startedAt: nowIso,
            finishedAt: nowIso,
            extra: {
              target_check_id: chk.check_id,
              original_verdict: chk.verdict,
              original_execution_status: chk.execution_status,
              reason: 'A FAIL or ERROR check MUST NEVER be masked as Not Applicable (N/A)',
            },
          })
        );
        for (const c of failMaskCodes) reasonCodes.add(c);
        checkForAggregation = {
          ...chk,
          applicability: true,
          policy_allows_na: false,
          verdict: rawVerdictUpper === 'FAIL' ? 'FAIL' : chk.verdict,
          reason_codes: failMaskCodes,
        };
      } else {
        // Authoritative N/A decision derived strictly from trusted policy + episodeManifest!
        // Master-scoped checks MUST be globally authorized (cannot borrow a single silent shot's per-shot N/A).
        const chkScopeForNa = String(chk.scope || chk.subject?.scope || '').toLowerCase().trim();
        if (chkScopeForNa === 'master') {
          isAuthorizedNa = allowedNaInfo.globalAllowed.has(chk.check_id);
        } else if (allowedNaInfo.globalAllowed.has(chk.check_id)) {
          isAuthorizedNa = true;
        } else if (chkShotId && allowedNaInfo.perShotAllowed.has(chkShotId)) {
          isAuthorizedNa = allowedNaInfo.perShotAllowed.get(chkShotId).has(chk.check_id);
        }

        const hasDisallowedNonNullVerdict = chk.verdict !== null && chk.verdict !== undefined;
        if (!isAuthorizedNa || !hasNonEmptyReason || hasDisallowedNonNullVerdict) {
          naRejected = true;
          const naCode = !hasNonEmptyReason
            ? 'INVALID_NA_MISSING_REASON'
            : hasDisallowedNonNullVerdict
              ? 'INVALID_NA_NON_NULL_VERDICT'
              : 'UNAUTHORIZED_NA_CLAIM';
          allChecks.push(
            makeGateCheck({
              runId,
              episodeId,
              checkId: `qa.na_authority.${chk.check_id}`,
              verdict: 'BLOCKED',
              reasonCodes: [naCode],
              policyVersion,
              policyHash,
              masterSha,
              startedAt: nowIso,
              finishedAt: nowIso,
              extra: {
                target_check_id: chk.check_id,
                shot_id: chkShotId,
                take_id: chkTakeId,
                applicability_reason: chkApp.reason,
                client_claimed_policy_allows_na: Boolean(chk.policy_allows_na || chk.applicability?.policy_allows_na),
                reason: `Check "${chk.check_id}" is not authoritatively permitted to be N/A under trusted policy/manifest`,
              },
            })
          );
          reasonCodes.add(naCode);
          // Sanitize untrusted policy_allows_na=true so downstream aggregation CANNOT skip this check!
          checkForAggregation = {
            ...chk,
            policy_allows_na: false,
            ...(typeof chk.applicability === 'object' && chk.applicability !== null
              ? { applicability: { ...chk.applicability, policy_allows_na: false } }
              : {}),
          };
        } else {
          // Authoritatively authorized N/A
          checkForAggregation = {
            ...chk,
            policy_allows_na: true,
            ...(typeof chk.applicability === 'object' && chk.applicability !== null
              ? { applicability: { ...chk.applicability, policy_allows_na: true } }
              : {}),
          };
        }
      }
    }

    // 4.1 Q346-02 #5.2: Schema-validate EVERY input QAResult BEFORE binding/aggregation!
    const schemaInput =
      !chkApp.applicable && isAuthorizedNa && !naRejected
        ? checkForAggregation
        : chk;
    const schemaValidation = validateV31Contract('qa-result', schemaInput);
    if (!schemaValidation.ok) {
      allChecksProvenanceVerified = false;
      qaBindingFailures.push({
        index: idx,
        check_id: chk.check_id,
        codes: ['QA_RESULT_SCHEMA_INVALID'],
        errors: schemaValidation.errors,
      });
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: `qa.schema.${chk.check_id}`,
          verdict: 'BLOCKED',
          reasonCodes: ['QA_RESULT_SCHEMA_INVALID'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: {
            target_check_id: chk.check_id,
            shot_id: chkShotId,
            take_id: chkTakeId,
            schema_errors: schemaValidation.errors,
          },
        })
      );
      reasonCodes.add('QA_RESULT_SCHEMA_INVALID');
    }

    // 4a. Episode binding
    const chkEpisodeId = chk.episode_id ?? chk.subject?.episode_id ?? null;
    if (!chkEpisodeId || typeof chkEpisodeId !== 'string' || chkEpisodeId !== episodeId) {
      chkReasons.push('QA_EPISODE_MISMATCH');
    }

    // 4b. Policy hash & version binding
    const chkPolicyHash = chk.policy_hash ?? null;
    if (!chkPolicyHash || !SHA256_HEX_RE.test(String(chkPolicyHash)) || String(chkPolicyHash) !== policyHash) {
      chkReasons.push('QA_POLICY_MISMATCH');
    } else if (
      chk.policy_version !== undefined &&
      chk.policy_version !== null &&
      String(chk.policy_version) !== String(policyVersion)
    ) {
      chkReasons.push('QA_POLICY_MISMATCH');
    }

    // 4b.2 Q346-02 #5.3: EDL / timeline hash drift binding
    const chkEdlHash =
      chk.edl_hash ||
      chk.timeline_hash ||
      chk.provenance?.edl_hash ||
      chk.provenance?.timeline_hash ||
      null;
    if (inputEdlHash && chkEdlHash && String(chkEdlHash) !== String(inputEdlHash)) {
      chkReasons.push('EDL_HASH_MISMATCH');
      edlHashDriftDetails.push({
        check_id: chk.check_id,
        expected_edl_hash: inputEdlHash,
        check_edl_hash: String(chkEdlHash),
      });
    }

    // 4c. Target binding: Master-scoped checks ALWAYS verify masterSha; shot-scoped checks ALWAYS verify shotEntry.sha (CRIT-01)
    const explicitSubjectHash =
      chk.subject_hash ||
      chk.artifact_sha256 ||
      chk.master_sha256 ||
      chk.take_sha256 ||
      chk.subject?.artifact_sha256 ||
      chk.subject?.sha256 ||
      null;
    const rawEvidenceList = Array.isArray(chk.evidence) ? chk.evidence : [];
    const hasInvalidEvidenceSha = rawEvidenceList.some((e) => {
      const candidate = e?.sha256 ?? e?.artifact_sha256;
      return candidate !== undefined && candidate !== null && !SHA256_HEX_RE.test(String(candidate));
    });
    const evidenceShas = rawEvidenceList
      .map((e) => e?.sha256 || e?.artifact_sha256 || null)
      .filter((v) => typeof v === 'string' && SHA256_HEX_RE.test(v));

    const allowShotTakeScope = isShotScopedCheckId(chk.check_id) && Boolean(chkShotId || chkTakeId);

    if (allowShotTakeScope) {
      // Shot/take-scoped QA check MUST bind to an actual selected take AND its SHA-256 hash!
      const shotEntry = chkShotId ? shotsById.get(chkShotId) : shotsByTakeId.get(chkTakeId);
      if (!shotEntry) {
        chkReasons.push('QA_TAKE_MISMATCH');
      } else {
        if (chkShotId && shotEntry.shot?.shot_id !== chkShotId) {
          chkReasons.push('QA_TAKE_MISMATCH');
        }
        if (!chkTakeId || chkTakeId !== shotEntry.takeId) {
          chkReasons.push('QA_TAKE_MISMATCH');
        }
        const takeShaValid = Boolean(shotEntry.sha && SHA256_HEX_RE.test(String(shotEntry.sha)));
        if (!takeShaValid || hasInvalidEvidenceSha) {
          chkReasons.push('QA_TAKE_MISMATCH');
          chkReasons.push('QA_SUBJECT_HASH_MISMATCH');
        } else if (explicitSubjectHash) {
          if (String(explicitSubjectHash) !== String(shotEntry.sha)) {
            chkReasons.push('QA_TAKE_MISMATCH');
            chkReasons.push('QA_SUBJECT_HASH_MISMATCH');
          }
          // Reject any non-frame-specific evidence item claiming a mismatched artifact hash
          const nonFrameEvidenceShas = rawEvidenceList
            .filter((e) => e && e.frame_index === undefined && e.cell_id === undefined && e.cell_ref === undefined)
            .map((e) => e.sha256 || e.artifact_sha256 || null)
            .filter((v) => typeof v === 'string' && SHA256_HEX_RE.test(v));
          if (nonFrameEvidenceShas.some((s) => s !== String(shotEntry.sha))) {
            chkReasons.push('QA_TAKE_MISMATCH');
            chkReasons.push('QA_SUBJECT_HASH_MISMATCH');
          }
        } else {
          // CRIT-01: When explicitSubjectHash is omitted on shot/take check, NEVER skip hash verification!
          // Require non-empty evidenceShas matching shotEntry.sha with zero mismatched evidence hashes!
          const allEvidenceMatchTake =
            evidenceShas.length > 0 &&
            evidenceShas.includes(String(shotEntry.sha)) &&
            evidenceShas.every((s) => s === String(shotEntry.sha));
          if (!allEvidenceMatchTake) {
            chkReasons.push('QA_TAKE_MISMATCH');
            chkReasons.push('QA_SUBJECT_HASH_MISMATCH');
          }
        }
      }
    } else {
      // Master-scoped QA check (technical.*, continuity.*, or master-scoped semantic check)
      // MUST ALWAYS verify masterSha binding — adding shot_id/take_id can NEVER bypass master hash binding!
      const isContinuityCheck = String(chk.check_id || '').toLowerCase().startsWith('continuity.');
      const explicitOk = !explicitSubjectHash || String(explicitSubjectHash) === masterSha;
      const evidenceOk =
        evidenceShas.length === 0
          ? Boolean(explicitSubjectHash)
          : (isContinuityCheck
              ? evidenceShas.includes(masterSha)
              : evidenceShas.every((s) => s === masterSha));
      const masterBound = Boolean(
        masterShaValid &&
        !hasInvalidEvidenceSha &&
        explicitOk &&
        evidenceOk &&
        (Boolean(explicitSubjectHash) || evidenceShas.length > 0)
      );
      if (!masterBound) {
        chkReasons.push('QA_SUBJECT_HASH_MISMATCH');
      }
    }

    // 4d. Detector & run provenance completeness (Q346-02 #5.3)
    const hasRunId = typeof chk.run_id === 'string' && chk.run_id.trim().length > 0;
    const hasDetectorVersion =
      typeof chk.detector_version === 'string' && chk.detector_version.trim().length > 0;
    const isExplicitlyStale =
      chk.stale === true ||
      String(chk.evidence_freshness || '').toUpperCase() === 'STALE' ||
      String(chk.freshness || '').toUpperCase() === 'STALE';

    if (!hasRunId || !hasDetectorVersion) {
      missingProvenanceChecks.push({
        index: idx,
        check_id: chk.check_id,
        missing_run_id: !hasRunId,
        missing_detector_version: !hasDetectorVersion,
      });
    }

    if (chkReasons.length > 0 || !hasRunId || !hasDetectorVersion || isExplicitlyStale) {
      allChecksProvenanceVerified = false;
    }

    // 4e. Q346-02 #5.1: Track valid per-take coverage for shot-scoped checks
    const isValidExecutedOrAuthorizedNa =
      schemaValidation.ok &&
      chkReasons.length === 0 &&
      !naRejected &&
      ((chkApp.applicable && rawExecStatusUpper === 'COMPLETED' && rawVerdictUpper !== null && Object.prototype.hasOwnProperty.call(VERDICT_PRIORITY, rawVerdictUpper)) ||
        (!chkApp.applicable && isAuthorizedNa));

    if (isValidExecutedOrAuthorizedNa && isShotScopedCheckId(chk.check_id)) {
      if (allowShotTakeScope && chkShotId && chkTakeId) {
        coveredShotCheckKeys.add(`${chk.check_id}::${chkShotId}::${chkTakeId}`);
      } else {
        const chkScope = String(chk.scope || chk.subject?.scope || '').toLowerCase().trim();
        const coveredShotIds = Array.isArray(chk.covered_shot_ids) ? chk.covered_shot_ids : null;
        const coveredTakeIds = Array.isArray(chk.covered_take_ids) ? chk.covered_take_ids : null;
        if (chkScope === 'master' && coveredShotIds) {
          const shotIdSet = new Set(coveredShotIds.map(String));
          const takeIdSet = coveredTakeIds ? new Set(coveredTakeIds.map(String)) : null;
          const allManifestShotsCovered =
            selectedTakeRaw.length > 0 &&
            selectedTakeRaw.every(
              (t) =>
                t.shot_id &&
                t.take_id &&
                shotIdSet.has(t.shot_id) &&
                (!takeIdSet || takeIdSet.has(t.take_id))
            );
          if (allManifestShotsCovered) {
            for (const t of selectedTakeRaw) {
              coveredShotCheckKeys.add(`${chk.check_id}::${t.shot_id}::${t.take_id}`);
            }
          }
        }
      }
    }

    // Push sanitized check so FAIL/STALE/ERROR/PENDING/invalid-NA are ALWAYS preserved in report diagnostics & aggregation!
    allChecks.push(checkForAggregation);
    for (const rc of (chk.reason_codes || [])) reasonCodes.add(rc);

    if (chkReasons.length > 0) {
      const uniqReasons = Array.from(new Set(chkReasons));
      qaBindingFailures.push({ check_id: chk.check_id, codes: uniqReasons });
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: `qa.binding.${chk.check_id}`,
          verdict: 'BLOCKED',
          reasonCodes: uniqReasons,
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          evidenceFreshness: 'STALE',
          extra: {
            target_check_id: chk.check_id,
            check_episode_id: chkEpisodeId,
            expected_episode_id: episodeId,
            check_policy_hash: chkPolicyHash,
            expected_policy_hash: policyHash,
            check_shot_id: chkShotId,
            check_take_id: chkTakeId,
            check_subject_hash: explicitSubjectHash,
            expected_master_sha256: masterSha,
          },
        })
      );
      for (const rc of uniqReasons) reasonCodes.add(rc);
    }
  }

  // 4f. Q346-02 #5.1: Enforce per-take QA coverage for EVERY shot-scoped required check!
  const requireHumanMaster = policy.pilot_rules?.require_human_master_approval !== false;
  const requiredCheckIds = Array.isArray(policy.required_checks)
    ? policy.required_checks.filter((id) => requireHumanMaster || id !== 'approval.pilot_human_master_review')
    : [];

  const requiredShotScopedChecks = requiredCheckIds.filter((id) => isShotScopedCheckId(id));
  const missingShotQaCoverage = [];
  for (const reqCheckId of requiredShotScopedChecks) {
    for (const t of selectedTakeRaw) {
      if (!t.shot_id || !t.take_id) continue;
      const covKey = `${reqCheckId}::${t.shot_id}::${t.take_id}`;
      if (!coveredShotCheckKeys.has(covKey)) {
        missingShotQaCoverage.push({
          check_id: reqCheckId,
          shot_id: t.shot_id,
          take_id: t.take_id,
        });
      }
    }
  }
  if (missingShotQaCoverage.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'qa.coverage.per_take',
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_SHOT_QA_COVERAGE'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: {
          missing_coverage: missingShotQaCoverage,
          reason: 'Every selected take in episodeManifest.shots must be covered by all required shot-scoped QA checks (or an authoritative master-scoped check listing all covered_shot_ids)',
        },
      })
    );
    reasonCodes.add('MISSING_SHOT_QA_COVERAGE');
  }

  // 5. Check evidence freshness (F02, Q346-02 #5.3: NEVER silently default FRESH or bypass missing check run/detector provenance!)
  let freshnessReport = {
    freshness: 'STALE',
    is_stale: true,
    stale_reasons: [],
    invalidated_check_groups: [],
  };

  if (priorQaRun && currentProvenance) {
    // Also cross-check currentProvenance against the actual release target (masterSha, policyHash, edl_hash)
    const targetDriftReasons = [];
    if (
      masterShaValid &&
      currentProvenance.master_sha256 &&
      currentProvenance.master_sha256 !== masterSha
    ) {
      targetDriftReasons.push({
        code: 'CURRENT_PROVENANCE_MASTER_HASH_MISMATCH',
        expected: masterSha,
        provided: currentProvenance.master_sha256,
      });
    }
    if (
      currentProvenance.policy_hash &&
      currentProvenance.policy_hash !== policyHash
    ) {
      targetDriftReasons.push({
        code: 'CURRENT_PROVENANCE_POLICY_HASH_MISMATCH',
        expected: policyHash,
        provided: currentProvenance.policy_hash,
      });
    }
    const curProvEdl = currentProvenance.edl_hash || currentProvenance.timeline_hash || null;
    if (inputEdlHash && curProvEdl && String(curProvEdl) !== String(inputEdlHash)) {
      targetDriftReasons.push({
        code: 'EDL_HASH_MISMATCH',
        expected: inputEdlHash,
        provided: curProvEdl,
      });
    }

    const effectiveCurrent = {
      ...currentProvenance,
      ...(masterShaValid && !currentProvenance.master_sha256 ? { master_sha256: masterSha } : {}),
      ...(!currentProvenance.policy_hash ? { policy_hash: policyHash } : {}),
      ...(inputEdlHash && !currentProvenance.edl_hash && !currentProvenance.timeline_hash
        ? { edl_hash: inputEdlHash }
        : {}),
    };
    freshnessReport = checkEvidenceFreshness(priorQaRun, effectiveCurrent);
    if (targetDriftReasons.length > 0) {
      freshnessReport = {
        ...freshnessReport,
        freshness: 'STALE',
        is_stale: true,
        stale_reasons: [...(freshnessReport.stale_reasons || []), ...targetDriftReasons],
      };
    }
    if (freshnessReport.is_stale) {
      const staleCodes = [
        'EVIDENCE_STALE',
        'STALE_QA_EVIDENCE',
        ...freshnessReport.stale_reasons.map((r) => r.code),
      ];
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'evidence.freshness',
          verdict: 'BLOCKED',
          reasonCodes: staleCodes,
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
      for (const rc of staleCodes) reasonCodes.add(rc);
    }
  } else if (allChecksProvenanceVerified && qaBindingFailures.length === 0 && edlHashDriftDetails.length === 0) {
    freshnessReport = {
      freshness: 'FRESH',
      is_stale: false,
      verified_via: 'per_check_provenance',
      stale_reasons: [],
      invalidated_check_groups: [],
    };
  } else {
    // Neither priorQaRun+currentProvenance nor complete verified per-check provenance exist -> STALE / BLOCKED!
    freshnessReport = {
      freshness: 'STALE',
      is_stale: true,
      stale_reasons: [
        {
          code: 'MISSING_FRESHNESS_PROVENANCE',
          reason:
            'Release gate requires either (priorQaRun + currentProvenance) or complete per-check provenance (episode_id, policy_hash, subject_hash/take binding, detector_version, run_id) on every QA check',
        },
      ],
      invalidated_check_groups: ['technical', 'semantic', 'continuity'],
    };
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'evidence.freshness_provenance',
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_FRESHNESS_PROVENANCE', 'STALE_QA_EVIDENCE'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        evidenceFreshness: 'STALE',
        extra: {
          stale: true,
          stale_reasons: freshnessReport.stale_reasons,
        },
      })
    );
    reasonCodes.add('MISSING_FRESHNESS_PROVENANCE');
    reasonCodes.add('STALE_QA_EVIDENCE');
  }

  // Q346-02 #5.3: ALWAYS block when ANY check is missing run_id or detector_version, EVEN IF priorQaRun/currentProvenance match!
  if (missingProvenanceChecks.length > 0) {
    freshnessReport = {
      ...freshnessReport,
      freshness: 'STALE',
      is_stale: true,
      stale_reasons: [
        ...(freshnessReport.stale_reasons || []),
        {
          code: 'MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE',
          checks: missingProvenanceChecks,
        },
      ],
    };
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'evidence.check_provenance_completeness',
        verdict: 'BLOCKED',
        reasonCodes: ['MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE', 'STALE_QA_EVIDENCE'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        evidenceFreshness: 'STALE',
        extra: {
          stale: true,
          missing_provenance_checks: missingProvenanceChecks,
          reason: 'Every QA check MUST carry non-empty run_id and detector_version; priorQaRun/currentProvenance cannot hide missing per-check provenance',
        },
      })
    );
    reasonCodes.add('MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE');
    reasonCodes.add('STALE_QA_EVIDENCE');
  }

  // Q346-02 #5.3: EDL hash drift ALWAYS marks STALE and BLOCKED!
  if (edlHashDriftDetails.length > 0) {
    freshnessReport = {
      ...freshnessReport,
      freshness: 'STALE',
      is_stale: true,
      stale_reasons: [
        ...(freshnessReport.stale_reasons || []),
        {
          code: 'EDL_HASH_MISMATCH',
          details: edlHashDriftDetails,
        },
      ],
    };
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'evidence.edl_hash_binding',
        verdict: 'BLOCKED',
        reasonCodes: ['EDL_HASH_MISMATCH', 'STALE_QA_EVIDENCE'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        evidenceFreshness: 'STALE',
        extra: {
          stale: true,
          edl_drift: edlHashDriftDetails,
        },
      })
    );
    reasonCodes.add('EDL_HASH_MISMATCH');
    reasonCodes.add('STALE_QA_EVIDENCE');
  }

  // 6. Validate master & take approvals through Anti-Spoof Guard (QA-12, CRIT-01, F02), REJECTED veto, & Pilot Human Master Review (QA-15)
  const validHumanMasterApprovals = [];
  const validApprovals = [];
  const masterApprovalIds = new Set();
  const suppliedTakeApprovals = [];
  let forgedDetected = false;
  let rejectedDetected = false;

  const rawApprovals = Array.isArray(approvals) ? approvals : [];
  const rawTakeApprovals = Array.isArray(takeApprovals) ? takeApprovals : [];

  for (const apr of rawApprovals) {
    const scope = classifyApprovalScope(apr);
    if (scope === 'take') {
      suppliedTakeApprovals.push(apr);
      continue;
    }
    if (apr && typeof apr.approval_id === 'string' && apr.approval_id.trim()) {
      masterApprovalIds.add(apr.approval_id.trim());
    }
    const res = validateApprovalRecord(apr, {
      expectedSubjectHash: masterSha,
      expectedPolicyVersion: policyVersion,
      expectedPolicyHash: policyHash,
      expectedEpisodeId: episodeId,
      requireStrictBinding: true,
      requireVerifiedPrincipal: true,
      trustedServicePrincipals,
      approvalStore,
      serviceApprovalHmacSecret,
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
    } else if (res.invalid_actor || res.invalid_principal) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.master_authority_guard',
          verdict: 'FAIL',
          reasonCodes: [res.code],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { actor_type: res.actor_type, actor_id: res.actor_id, reason: res.reason },
        })
      );
      reasonCodes.add(res.code);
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
      masterApprovalIds.add(res.approval_id);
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

  for (const tApr of rawTakeApprovals) {
    suppliedTakeApprovals.push(tApr);
  }

  // 6b. Verify take approval records with strict binding, actor enum & principal verification (F02, CRIT-02, Q346-03 #6.3)
  const validTakeApprovalsById = new Map();
  const duplicateSuppliedTakeApprovalIds = new Set();
  for (const tApr of suppliedTakeApprovals) {
    const tId =
      typeof (tApr?.take_id || tApr?.subject_id) === 'string' && String(tApr.take_id || tApr.subject_id).trim() !== ''
        ? String(tApr.take_id || tApr.subject_id).trim()
        : null;
    const matchedShot = tId ? shotsByTakeId.get(tId) : (tApr?.shot_id ? shotsById.get(tApr.shot_id) : null);
    const expectedTakeSha = matchedShot?.sha || null;
    const expectedShotIdForTake = matchedShot?.shot?.shot_id || null;
    const expectedTakeIdForTake = matchedShot?.takeId || null;
    const tRes = validateApprovalRecord(tApr, {
      expectedSubjectHash: expectedTakeSha,
      expectedPolicyVersion: policyVersion,
      expectedPolicyHash: policyHash,
      expectedEpisodeId: episodeId,
      expectedShotId: expectedShotIdForTake,
      expectedTakeId: expectedTakeIdForTake,
      requireStrictBinding: true,
      requireVerifiedPrincipal: true,
      trustedServicePrincipals,
      approvalStore,
      serviceApprovalHmacSecret,
      trustedAuthContext,
      verifiedSessionIds,
      allowInlineHumanSession,
      nowMs,
    });
    if (tRes.forged) {
      forgedDetected = true;
      auditEvents.push(tRes.audit_event);
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.take_anti_spoof_guard',
          verdict: 'FAIL',
          reasonCodes: ['FORGED_HUMAN_APPROVAL'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { audit_event: tRes.audit_event, reason: tRes.reason },
        })
      );
      reasonCodes.add('FORGED_HUMAN_APPROVAL');
    } else if (tRes.invalid_actor || tRes.invalid_principal) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.take_authority_guard',
          verdict: 'FAIL',
          reasonCodes: [tRes.code],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: {
            approval_id: tRes.approval_id || tApr?.approval_id || null,
            take_id: tId,
            actor_type: tRes.actor_type,
            actor_id: tRes.actor_id,
            reason: tRes.reason,
          },
        })
      );
      reasonCodes.add(tRes.code);
    } else if (tRes.rejected) {
      rejectedDetected = true;
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.take_rejection_veto',
          verdict: 'FAIL',
          reasonCodes: ['APPROVAL_REJECTED'],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          extra: { approval_id: tRes.approval_id, take_id: tId, reason: tRes.reason },
        })
      );
      reasonCodes.add('APPROVAL_REJECTED');
    } else if (tRes.valid) {
      if (validTakeApprovalsById.has(tRes.approval_id)) {
        duplicateSuppliedTakeApprovalIds.add(tRes.approval_id);
      } else {
        validTakeApprovalsById.set(tRes.approval_id, { raw: tApr, validated: tRes });
      }
    } else if (tRes.stale) {
      allChecks.push(
        makeGateCheck({
          runId,
          episodeId,
          checkId: 'approval.take_freshness',
          verdict: 'BLOCKED',
          reasonCodes: [tRes.code],
          policyVersion,
          policyHash,
          masterSha,
          startedAt: nowIso,
          finishedAt: nowIso,
          evidenceFreshness: 'STALE',
          extra: { stale: true, take_id: tId, reason: tRes.reason },
        })
      );
      reasonCodes.add(tRes.code);
    }
  }

  const requireApprovedTakes = policy.pilot_rules?.require_approved_selected_takes !== false;
  const borrowedMasterIdTakes = [];
  const duplicateTakeApprovalIds = [];
  const mismatchedTakeApprovalRecords = [];
  const seenTakeApprovalEventIds = new Map();

  for (const t of selectedTakeRaw) {
    if (!t.approval_event_id) continue;
    if (masterApprovalIds.has(t.approval_event_id)) {
      borrowedMasterIdTakes.push({
        shot_id: t.shot_id,
        take_id: t.take_id,
        approval_event_id: t.approval_event_id,
      });
      continue;
    }

    // CRIT-02: Two different shots/takes MUST NEVER reuse the same approval_event_id!
    if (seenTakeApprovalEventIds.has(t.approval_event_id) || duplicateSuppliedTakeApprovalIds.has(t.approval_event_id)) {
      duplicateTakeApprovalIds.push({
        shot_id: t.shot_id,
        take_id: t.take_id,
        approval_event_id: t.approval_event_id,
        prior_owner: seenTakeApprovalEventIds.get(t.approval_event_id) || null,
      });
      continue;
    }
    seenTakeApprovalEventIds.set(t.approval_event_id, { shot_id: t.shot_id, take_id: t.take_id });

    // CRIT-02: ALWAYS require a real verified take approval record when require_approved_selected_takes !== false!
    if (requireApprovedTakes || suppliedTakeApprovals.length > 0) {
      const rec = validTakeApprovalsById.get(t.approval_event_id);
      if (!rec) {
        mismatchedTakeApprovalRecords.push({
          shot_id: t.shot_id,
          take_id: t.take_id,
          approval_event_id: t.approval_event_id,
          reason: 'Matching valid take approval record not found in takeApprovals/approvals',
        });
      } else {
        const rawTakeId =
          typeof (rec.raw.take_id || rec.raw.subject_id) === 'string' &&
          String(rec.raw.take_id || rec.raw.subject_id).trim() !== ''
            ? String(rec.raw.take_id || rec.raw.subject_id).trim()
            : null;
        const rawShotId =
          typeof rec.raw.shot_id === 'string' && rec.raw.shot_id.trim() !== ''
            ? rec.raw.shot_id.trim()
            : null;
        const rawTakeHash =
          rec.raw.subject_hash ||
          rec.raw.target_hash ||
          rec.raw.artifact_hash ||
          rec.raw.take_sha256 ||
          null;
        const takeIdOk = Boolean(rawTakeId && rawTakeId === t.take_id);
        const shotIdOk = Boolean(rawShotId && rawShotId === t.shot_id);
        const hashOk = Boolean(rawTakeHash && SHA256_HEX_RE.test(String(rawTakeHash)) && String(rawTakeHash) === String(t.sha256));
        if (!takeIdOk || !shotIdOk || !hashOk) {
          mismatchedTakeApprovalRecords.push({
            shot_id: t.shot_id,
            take_id: t.take_id,
            approval_event_id: t.approval_event_id,
            expected_sha256: t.sha256,
            actual_sha256: rawTakeHash,
            expected_take_id: t.take_id,
            actual_take_id: rawTakeId,
            expected_shot_id: t.shot_id,
            actual_shot_id: rawShotId,
            reason: 'Take approval record MUST strictly bind non-empty take_id, non-empty matching shot_id, and matching subject_hash',
          });
        }
      }
    }
  }

  if (borrowedMasterIdTakes.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.approval_no_master_borrowing',
        verdict: 'BLOCKED',
        reasonCodes: ['TAKE_APPROVAL_BORROWED_MASTER_ID'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: { borrowed_takes: borrowedMasterIdTakes },
      })
    );
    reasonCodes.add('TAKE_APPROVAL_BORROWED_MASTER_ID');
  }
  if (duplicateTakeApprovalIds.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.approval_unique_event_id',
        verdict: 'BLOCKED',
        reasonCodes: ['DUPLICATE_TAKE_APPROVAL_EVENT_ID'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: { duplicate_takes: duplicateTakeApprovalIds },
      })
    );
    reasonCodes.add('DUPLICATE_TAKE_APPROVAL_EVENT_ID');
  }
  if (mismatchedTakeApprovalRecords.length > 0) {
    allChecks.push(
      makeGateCheck({
        runId,
        episodeId,
        checkId: 'takes.approval_record_binding',
        verdict: 'BLOCKED',
        reasonCodes: ['TAKE_APPROVAL_BINDING_MISMATCH'],
        policyVersion,
        policyHash,
        masterSha,
        startedAt: nowIso,
        finishedAt: nowIso,
        extra: { mismatched_takes: mismatchedTakeApprovalRecords },
      })
    );
    reasonCodes.add('TAKE_APPROVAL_BINDING_MISMATCH');
  }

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

  // 7. Canonical V3.1/V3.2 Aggregation via contracts/index.mjs (FAIL > BLOCKED > REVIEW > PASS)
  // Q346-01: Passes authoritative allowedNaCheckIds derived strictly from trusted policy + episodeManifest!
  const allowedNaCheckIds = Array.from(allowedNaInfo.aggregateAllowed);

  const contractAgg = aggregateContractVerdicts(allChecks, {
    requiredCheckIds,
    allowedNaCheckIds,
    strictAuthoritativeNa: true,
    trustCheckPolicyAllowsNa: false,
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

  // 8. Produce immutable canonical release-manifest.v1 ONLY when aggregateVerdict === 'PASS' (QA-16, CRIT-02, F02)
  // NEVER borrow master approval ID into selected_take_snapshot[*].approval_event_id!
  let releaseManifest = null;
  if (aggregateVerdict === 'PASS') {
    const canonicalSelectedTakes = selectedTakeRaw.map((t) => ({
      shot_id: t.shot_id,
      legacy_alias: t.legacy_alias,
      take_id: t.take_id,
      artifact_id: t.artifact_id,
      sha256: t.sha256,
      approval_status: t.approval_status,
      approval_event_id: t.approval_event_id,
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
      approval_ids: Array.from(
        new Set([
          ...validApprovals.map((a) => a.approval_id),
          ...Array.from(validTakeApprovalsById.keys()),
        ])
      ),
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
    code:
      aggregateVerdict === 'PASS'
        ? 'RELEASE_GATE_PASS'
        : (Array.from(reasonCodes)[0] || `RELEASE_GATE_${aggregateVerdict}`),
    master_artifact_verified: Boolean(resolvedMasterArtifact),
    take_artifacts_verified: verifyArtifacts !== false && unresolvedTakeArtifacts.length === 0 && missingTakes.length === 0,
    allowed_na_check_ids: allowedNaCheckIds,
    not_applicable_checks: contractAgg.not_applicable_checks || [],
    publish_authorized: false, // Release PASS != external channel publish authorization (Section 6.4)
    shot_counters: shotCounters,
    checks: allChecks,
    reason_codes: Array.from(reasonCodes),
    audit_events: auditEvents,
    release_manifest: releaseManifest,
    evaluated_at: nowIso,
  };
}
