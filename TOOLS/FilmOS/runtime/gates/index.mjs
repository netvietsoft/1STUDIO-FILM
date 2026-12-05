/**
 * FilmOS SOP V3.0 — Full 9-Gate Fail-Closed Governance Engine
 * Gates: GATE_A_BRIEF through GATE_I_RELEASE (SOP V3 Section 03).
 *
 * Fail-closed invariants:
 * - Missing evidence -> BLOCKED
 * - Uncertain evaluation -> REVIEW (NEVER PASS)
 * - Stale input or changed manifest_hash -> BLOCKED
 * - Expired approval -> BLOCKED
 * - Gate I enforces commercial 7-layer rights (T19), secret/PII scan (T20), master hash, and Human Pin approval.
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import { computeSha256Json, validateContract, SHA256_RE } from '../contracts/validator.mjs';
import { verifyAssetRights } from '../asset_registry/rights-ledger.mjs';
import { scanAndRedactSecrets } from './secret-guard.mjs';
import { computePlannedRuntime } from './runtime-math.mjs';
import { verifyPreprodSemanticGate, computePreprodManifestHash } from './preprod-semantic.mjs';

export { scanAndRedactSecrets } from './secret-guard.mjs';
export { computePlannedRuntime } from './runtime-math.mjs';
export {
  verifyPreprodSemanticGate,
  computePreprodManifestHash,
  CHAR_SUBPACKS,
  BG_REQUIRED_ANGLES,
} from './preprod-semantic.mjs';

export const GATE_DEFINITIONS = Object.freeze({
  GATE_A_BRIEF: { gate_id: 'GATE_A_BRIEF', stage: 'STAGE_01_G0', name: 'Development & Brief Lock' },
  GATE_B_SCRIPT: { gate_id: 'GATE_B_SCRIPT', stage: 'STAGE_02_G1', name: 'Story Factory & Script Lock' },
  GATE_C_PREPROD: { gate_id: 'GATE_C_PREPROD', stage: 'STAGE_03_G2', name: 'Pre-Production 6-Pack Asset Lock' },
  GATE_D_PREVIS: { gate_id: 'GATE_D_PREVIS', stage: 'STAGE_04_G3', name: 'Director Blocking & Previs' },
  GATE_E_RENDER_READY: { gate_id: 'GATE_E_RENDER_READY', stage: 'STAGE_05_G4', name: 'Shot Compiler & Render Ready' },
  GATE_F_TAKE_APPROVED: { gate_id: 'GATE_F_TAKE_APPROVED', stage: 'STAGE_06_G5_G6', name: 'Production Take Approval' },
  GATE_G_ASSEMBLY_READY: { gate_id: 'GATE_G_ASSEMBLY_READY', stage: 'STAGE_07_G6', name: 'Cross-Shot Continuity & Assembly Ready' },
  GATE_H_MASTER: { gate_id: 'GATE_H_MASTER', stage: 'STAGE_08_G7_G8', name: 'Post-Production Master QA' },
  GATE_I_RELEASE: { gate_id: 'GATE_I_RELEASE', stage: 'STAGE_09_RELEASE', name: 'Delivery & Commercial Release' },
});

function buildGateResult({
  gateId,
  verdict,
  reasonCodes = [],
  evidenceRefs = [],
  reviewer = 'FILMOS_GATE_ENGINE',
  now = new Date(),
  manifestHash,
  policyVersion = '3.0.0',
  stale = false,
  details = {},
}) {
  const def = GATE_DEFINITIONS[gateId];
  const hash = SHA256_RE.test(String(manifestHash || ''))
    ? manifestHash
    : computeSha256Json({ gateId, details_hash_seed: manifestHash ?? null });
  return {
    gate_id: gateId,
    stage: def ? def.stage : 'UNKNOWN_STAGE',
    verdict,
    ok: verdict === 'PASS',
    reason_codes: reasonCodes.length ? Array.from(new Set(reasonCodes)) : [verdict === 'PASS' ? 'GATE_PASSED' : 'GATE_REJECTED'],
    evidence_refs: Array.from(new Set(evidenceRefs.filter(Boolean))),
    reviewer,
    timestamp: new Date(now).toISOString(),
    manifest_hash: hash,
    policy_version: policyVersion,
    stale: Boolean(stale),
    details,
  };
}

function checkApprovalBinding(approval, expectedHash, now) {
  if (!approval || typeof approval !== 'object') {
    return { ok: false, code: 'MISSING_APPROVAL_RECORD', errors: ['Approval record is required'] };
  }
  const res = validateContract('Approval', approval, {
    now,
    expectedManifestHash: expectedHash,
    requireApproved: true,
  });
  if (!res.ok) {
    const code = res.errors.some((e) => e.includes('APPROVAL_EXPIRED'))
      ? 'APPROVAL_EXPIRED'
      : (res.errors.some((e) => e.includes('APPROVAL_MANIFEST_HASH_MISMATCH'))
        ? 'APPROVAL_MANIFEST_HASH_MISMATCH'
        : 'INVALID_APPROVAL_RECORD');
    return { ok: false, code, errors: res.errors };
  }
  return { ok: true, code: 'APPROVAL_VERIFIED', errors: [] };
}

/**
 * Evaluates any of the 9 canonical SOP V3.0 gates (GATE_A_BRIEF -> GATE_I_RELEASE).
 */
export function evaluateGate(gateId, context = {}) {
  const def = GATE_DEFINITIONS[gateId];
  const now = context.now ? new Date(context.now) : new Date();
  const policyVersion = context.policyVersion || '3.0.0';
  const reviewer = context.reviewer || `${gateId}_ENGINE`;

  if (!def) {
    return {
      gate_id: String(gateId),
      stage: 'UNKNOWN_STAGE',
      verdict: 'BLOCKED',
      ok: false,
      reason_codes: ['UNKNOWN_GATE_ID'],
      evidence_refs: [],
      reviewer,
      timestamp: now.toISOString(),
      manifest_hash: computeSha256Json({ gateId }),
      policy_version: policyVersion,
      stale: false,
      details: { error: `Unknown gate "${gateId}"` },
    };
  }

  // Global STALE / invalidation guard across all 9 gates
  if (context.stale === true) {
    return buildGateResult({
      gateId,
      verdict: 'BLOCKED',
      reasonCodes: ['STALE_GATE_INPUT'],
      evidenceRefs: context.evidenceRefs || [],
      reviewer,
      now,
      manifestHash: context.manifestHash || computeSha256Json(context.payload || { gateId }),
      policyVersion,
      stale: true,
      details: { stale_reason: context.staleReason || 'Upstream asset or canon changed' },
    });
  }

  // Global input-changed check against previous PASS manifest_hash
  if (context.previousManifestHash && context.manifestHash && context.previousManifestHash !== context.manifestHash) {
    return buildGateResult({
      gateId,
      verdict: 'BLOCKED',
      reasonCodes: ['INPUT_HASH_CHANGED_STALE'],
      evidenceRefs: context.evidenceRefs || [],
      reviewer,
      now,
      manifestHash: context.manifestHash,
      policyVersion,
      stale: true,
      details: {
        previous_manifest_hash: context.previousManifestHash,
        current_manifest_hash: context.manifestHash,
      },
    });
  }

  // Gate C delegates directly to full semantic preprod engine
  if (gateId === 'GATE_C_PREPROD') {
    return verifyPreprodSemanticGate({
      ...context,
      now,
      policyVersion,
      reviewer,
    });
  }

  const reasonCodes = [];
  const evidenceRefs = Array.isArray(context.evidenceRefs) ? [...context.evidenceRefs] : [];
  const details = {};

  switch (gateId) {
    case 'GATE_A_BRIEF': {
      const brief = context.brief;
      if (!brief) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_PROJECT_BRIEF'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || computeSha256Json(brief);
      const val = validateContract('ProjectBrief', brief);
      if (!val.ok) {
        return buildGateResult({ gateId, verdict: 'FAIL', reasonCodes: ['INVALID_PROJECT_BRIEF'], reviewer, now, manifestHash: mHash, policyVersion, details: { errors: val.errors } });
      }
      if (context.rightsRecord) {
        const rCheck = verifyAssetRights(context.rightsRecord, { usage: brief.rights_scope || 'production', now });
        details.rights_check = rCheck;
        if (!rCheck.ok) {
          return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: rCheck.reason_codes, reviewer, now, manifestHash: mHash, policyVersion, details });
        }
      }
      const appCheck = checkApprovalBinding(context.approvalRecord, mHash, now);
      if (!appCheck.ok) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: [appCheck.code], reviewer, now, manifestHash: mHash, policyVersion, details: { approval_errors: appCheck.errors } });
      }
      evidenceRefs.push(`brief:${brief.brief_id}`, `approval:${context.approvalRecord.approval_id}`);
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['BRIEF_LOCKED'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion, details });
    }

    case 'GATE_B_SCRIPT': {
      const script = context.script;
      if (!script || !Array.isArray(script.story_beats) || script.story_beats.length === 0) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_STORY_BEATS'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || computeSha256Json(script);
      if (!context.coldReadReport || context.coldReadReport.completed !== true) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_COLD_READ_REPORT'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      if (context.canonConflict === true || (Array.isArray(context.canonViolations) && context.canonViolations.length > 0)) {
        return buildGateResult({ gateId, verdict: 'FAIL', reasonCodes: ['CANON_VIOLATION'], reviewer, now, manifestHash: mHash, policyVersion, details: { canon_violations: context.canonViolations || [] } });
      }
      if (context.uncertain === true || context.coldReadReport.verdict === 'REVIEW') {
        return buildGateResult({ gateId, verdict: 'REVIEW', reasonCodes: ['SCRIPT_REQUIRES_HUMAN_REVIEW'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion });
      }
      evidenceRefs.push('cold_read_report');
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['SCRIPT_LOCKED'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion });
    }

    case 'GATE_D_PREVIS': {
      const shotList = context.shotList;
      if (!Array.isArray(shotList) || shotList.length === 0) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_SHOT_LIST'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || computeSha256Json(shotList);
      if (context.timelineSegments && context.targetDurationSec) {
        const rt = computePlannedRuntime(context.timelineSegments, {
          targetDurationSec: context.targetDurationSec,
          tolerancePct: context.tolerancePct ?? 0.03,
        });
        details.runtime_check = rt;
        if (!rt.ok) {
          return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['FC_RUNTIME_MISMATCH'], reviewer, now, manifestHash: mHash, policyVersion, details });
        }
      }
      if (context.continuityCheck && context.continuityCheck.verdict !== 'PASS') {
        return buildGateResult({
          gateId,
          verdict: context.continuityCheck.verdict === 'REVIEW' ? 'REVIEW' : 'FAIL',
          reasonCodes: ['PREVIS_CONTINUITY_FAILED'],
          reviewer,
          now,
          manifestHash: mHash,
          policyVersion,
          details: { continuity: context.continuityCheck },
        });
      }
      if (context.uncertain === true) {
        return buildGateResult({ gateId, verdict: 'REVIEW', reasonCodes: ['PREVIS_UNCERTAIN'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      evidenceRefs.push(`shot_list:${shotList.length}`);
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['PREVIS_APPROVED'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion, details });
    }

    case 'GATE_E_RENDER_READY': {
      const req = context.renderRequest;
      const cap = context.providerCapability;
      if (!req || !cap) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_RENDER_REQUEST_OR_CAPABILITY'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || req.manifest_hash || computeSha256Json(req);
      const reqVal = validateContract('RenderRequest', req);
      if (!reqVal.ok) {
        return buildGateResult({ gateId, verdict: 'FAIL', reasonCodes: ['INVALID_RENDER_REQUEST'], reviewer, now, manifestHash: mHash, policyVersion, details: { errors: reqVal.errors } });
      }
      // Capability checks (T05: refs exceed capability or mode unsupported -> BLOCKED, no silent T2V)
      if (!Array.isArray(cap.supported_modes) || !cap.supported_modes.includes(req.mode)) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['UNSUPPORTED_PROVIDER_MODE'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      const refCount = Array.isArray(req.reference_bindings) ? req.reference_bindings.length : 0;
      if (refCount > Number(cap.max_ref_count ?? 0)) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['REFS_EXCEED_PROVIDER_CAPABILITY'], reviewer, now, manifestHash: mHash, policyVersion, details: { refCount, max_ref_count: cap.max_ref_count } });
      }
      // Draft isolation check (T10)
      if (req.purpose === 'draft' && context.targetPipeline === 'master') {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['DRAFT_FORBIDDEN_IN_MASTER'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      // Money / Approval gate (T09)
      if (context.budgetRemaining !== undefined && req.estimated_cost !== undefined && req.estimated_cost > context.budgetRemaining) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['BUDGET_EXCEEDED'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      const appCheck = checkApprovalBinding(context.approvalRecord, mHash, now);
      if (!appCheck.ok) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: [appCheck.code], reviewer, now, manifestHash: mHash, policyVersion, details: { approval_errors: appCheck.errors } });
      }
      evidenceRefs.push(`render_request:${req.request_id}`, `approval:${context.approvalRecord.approval_id}`);
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['RENDER_READY'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion });
    }

    case 'GATE_F_TAKE_APPROVED': {
      const take = context.take;
      const qcResult = context.qcResult;
      if (!take || !qcResult) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_TAKE_OR_QC'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || computeSha256Json({ take_id: take.take_id, output_sha256: take.output_sha256, qc_id: qcResult.qc_id });
      const qcDecision = String(qcResult.decision || qcResult.verdict || '').toUpperCase();
      const verdictSource = qcResult.verdict_source || qcResult.verification_tier || null;
      const hasHardFailFinding = Array.isArray(qcResult.findings) && qcResult.findings.some(
        (f) => f && (f.severity === 'critical' || f.hardFail === true || f.hard_fail === true)
      );

      if (!qcDecision) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_QC_DECISION'], evidenceRefs: [`qc:${qcResult.qc_id}`], reviewer, now, manifestHash: mHash, policyVersion });
      }
      if (qcDecision === 'BLOCKED') {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['QC_BLOCKED'], evidenceRefs: [`qc:${qcResult.qc_id}`], reviewer, now, manifestHash: mHash, policyVersion, details: { findings: qcResult.findings } });
      }
      if (qcDecision === 'FAIL' || hasHardFailFinding) {
        return buildGateResult({ gateId, verdict: 'FAIL', reasonCodes: ['QC_TAKE_FAILED'], evidenceRefs: [`qc:${qcResult.qc_id}`], reviewer, now, manifestHash: mHash, policyVersion, details: { findings: qcResult.findings } });
      }
      if (qcDecision === 'REVIEW' || context.uncertain === true || qcDecision !== 'PASS') {
        return buildGateResult({ gateId, verdict: 'REVIEW', reasonCodes: ['QC_UNCERTAIN_REQUIRES_HUMAN_REVIEW'], evidenceRefs: [`qc:${qcResult.qc_id}`], reviewer, now, manifestHash: mHash, policyVersion });
      }
      if (take.state !== 'APPROVED' && verdictSource !== 'HUMAN_VERIFIED') {
        return buildGateResult({ gateId, verdict: 'REVIEW', reasonCodes: ['AWAITING_HUMAN_TAKE_APPROVAL'], evidenceRefs: [`qc:${qcResult.qc_id}`], reviewer, now, manifestHash: mHash, policyVersion });
      }
      evidenceRefs.push(`take:${take.take_id}`, `qc:${qcResult.qc_id}`);
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['TAKE_APPROVED'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion });
    }

    case 'GATE_G_ASSEMBLY_READY': {
      const assemblyReport = context.assemblyReport;
      if (!assemblyReport) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_ASSEMBLY_REPORT'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || assemblyReport.manifest_hash || computeSha256Json(assemblyReport);
      if (assemblyReport.verdict !== 'PASS') {
        return buildGateResult({
          gateId,
          verdict: assemblyReport.verdict || 'BLOCKED',
          reasonCodes: assemblyReport.reason_codes || ['ASSEMBLY_NOT_READY'],
          evidenceRefs: assemblyReport.evidence_refs || evidenceRefs,
          reviewer,
          now,
          manifestHash: mHash,
          policyVersion,
          details: assemblyReport,
        });
      }
      if (context.continuityConflict === true) {
        return buildGateResult({ gateId, verdict: 'FAIL', reasonCodes: ['UNRESOLVED_CONTINUITY_CONFLICT'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      evidenceRefs.push(...(assemblyReport.evidence_refs || ['assembly_verified']));
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['ASSEMBLY_READY'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion });
    }

    case 'GATE_H_MASTER': {
      const master = context.masterEvidence;
      if (!master || !master.master_sha256) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_MASTER_EVIDENCE'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || master.master_sha256;
      if (master.contains_draft_takes === true) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['DRAFT_TAKE_FORBIDDEN_IN_MASTER'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      if (master.full_stream_decode_ok !== true) {
        return buildGateResult({ gateId, verdict: 'FAIL', reasonCodes: ['MASTER_MEDIA_DECODE_FAILED'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      if (master.full_playback_1x_verified !== true || master.blind_qc_verified !== true) {
        return buildGateResult({ gateId, verdict: 'REVIEW', reasonCodes: ['REQUIRES_FULL_1X_PLAYBACK_AND_BLIND_QC'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      if (context.uncertain === true) {
        return buildGateResult({ gateId, verdict: 'REVIEW', reasonCodes: ['MASTER_QC_UNCERTAIN'], reviewer, now, manifestHash: mHash, policyVersion });
      }
      evidenceRefs.push(`master:${master.master_sha256.slice(0, 12)}`);
      return buildGateResult({ gateId, verdict: 'PASS', reasonCodes: ['MASTER_APPROVED'], evidenceRefs, reviewer, now, manifestHash: mHash, policyVersion });
    }

    case 'GATE_I_RELEASE': {
      const release = context.releaseManifest;
      if (!release) {
        return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['MISSING_EVIDENCE', 'MISSING_RELEASE_MANIFEST'], reviewer, now, policyVersion });
      }
      const mHash = context.manifestHash || release.package_hash || computeSha256Json(release);

      // 1. Validate ReleaseManifest schema & master hash
      const relVal = validateContract('ReleaseManifest', release);
      if (!relVal.ok) {
        reasonCodes.push('INVALID_RELEASE_MANIFEST');
        details.schema_errors = relVal.errors;
      }
      if (!SHA256_RE.test(String(release.master_sha256 || ''))) {
        reasonCodes.push('MISSING_OR_INVALID_MASTER_HASH');
      }
      if (context.expectedMasterSha256 && release.master_sha256 !== context.expectedMasterSha256) {
        reasonCodes.push('MASTER_HASH_MISMATCH');
      }

      // 2. Prior Gate H check (if provided)
      if (context.gateHResult && (context.gateHResult.verdict !== 'PASS' || context.gateHResult.stale === true)) {
        reasonCodes.push('GATE_H_MASTER_NOT_PASSED');
      }

      // 3. Commercial Rights check (SOP V3 T19)
      const rightsList = Array.isArray(context.rightsRecords)
        ? context.rightsRecords
        : (context.rightsRecord ? [context.rightsRecord] : []);
      if (rightsList.length === 0) {
        reasonCodes.push('MISSING_COMMERCIAL_RIGHTS_LEDGER');
      } else {
        details.rights_checks = [];
        for (const rr of rightsList) {
          const rCheck = verifyAssetRights(rr, { usage: 'commercial', now });
          details.rights_checks.push(rCheck);
          if (!rCheck.ok) {
            reasonCodes.push(...rCheck.reason_codes);
          }
        }
      }

      // 4. Secret & PII scan on BOTH releaseManifest AND publicMetadata (SOP V3 T20 + RT06 fix!)
      const secretScan = scanAndRedactSecrets(
        context.publicMetadata !== undefined
          ? { releaseManifest: release, publicMetadata: context.publicMetadata }
          : release
      );
      details.secret_scan = secretScan;
      if (!secretScan.ok) {
        reasonCodes.push('SECRET_OR_PII_LEAK_DETECTED');
      }

      // 5. Human Pin cryptographic approval bound to release package hash
      const appCheck = checkApprovalBinding(context.approvalRecord, mHash, now);
      details.approval_check = appCheck;
      if (!appCheck.ok) {
        reasonCodes.push(appCheck.code);
      }

      if (reasonCodes.length > 0) {
        return buildGateResult({
          gateId,
          verdict: 'BLOCKED',
          reasonCodes,
          evidenceRefs,
          reviewer,
          now,
          manifestHash: mHash,
          policyVersion,
          details,
        });
      }

      evidenceRefs.push(
        `release:${release.release_id}`,
        `master_sha256:${release.master_sha256.slice(0, 12)}`,
        `approval:${context.approvalRecord.approval_id}`
      );
      return buildGateResult({
        gateId,
        verdict: 'PASS',
        reasonCodes: ['COMMERCIAL_RELEASE_APPROVED'],
        evidenceRefs,
        reviewer,
        now,
        manifestHash: mHash,
        policyVersion,
        details,
      });
    }

    default:
      return buildGateResult({ gateId, verdict: 'BLOCKED', reasonCodes: ['UNHANDLED_GATE'], reviewer, now, policyVersion });
  }
}

export class NineGateEngine {
  constructor({ policyVersion = '3.0.0' } = {}) {
    this.policyVersion = policyVersion;
    this.history = [];
    this.latestByGate = new Map();
  }

  evaluate(gateId, context = {}) {
    const prev = this.latestByGate.get(gateId);
    const result = evaluateGate(gateId, {
      policyVersion: this.policyVersion,
      previousManifestHash: prev?.verdict === 'PASS' ? prev.manifest_hash : undefined,
      ...context,
    });
    this.latestByGate.set(gateId, result);
    this.history.push(result);
    return result;
  }

  invalidateGate(gateId, reason = 'upstream_changed') {
    const prev = this.latestByGate.get(gateId);
    if (!prev) return null;
    const staleResult = {
      ...prev,
      verdict: 'BLOCKED',
      ok: false,
      stale: true,
      reason_codes: Array.from(new Set([...(prev.reason_codes || []), 'STALE_INVALIDATED', reason])),
      timestamp: new Date().toISOString(),
    };
    this.latestByGate.set(gateId, staleResult);
    this.history.push(staleResult);
    return staleResult;
  }

  getLatest(gateId) {
    return this.latestByGate.get(gateId) || null;
  }
}
