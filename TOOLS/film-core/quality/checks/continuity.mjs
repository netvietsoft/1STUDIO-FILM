#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Cross-Shot Continuity Check (100% qa-result.v1.schema.json compliant)
 * Tasks: U10, U11, QA-08, QA-11, CRIT-02
 *
 * Verifies shot[i].expected_state_out -> shot[i+1].expected_state_in compatibility
 * and binds boundary evidence frames & SHA-256 hashes.
 */
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../../runtime/doctor.mjs';
import { computeCanonicalSha256, SHA256_HEX_RE } from '../../contracts/index.mjs';
import { loadPolicyWithHash } from '../evidence/provenance.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_POLICY_PATH = path.resolve(__dirname, '..', 'policies', 'pilot-1080p-v1.json');

export const CONTINUITY_DETECTOR_VERSION = 'film-core-continuity/3.1.0';

let cachedPolicyHash = null;
function resolvePolicyHash(policyHash, policyVersion) {
  if (policyHash && SHA256_HEX_RE.test(String(policyHash))) return String(policyHash);
  if (cachedPolicyHash && policyVersion === 'pilot-1080p-v1') return cachedPolicyHash;
  try {
    const loaded = loadPolicyWithHash(DEFAULT_POLICY_PATH);
    if (loaded.ok && loaded.policy_hash) {
      cachedPolicyHash = loaded.policy_hash;
      if (policyVersion === 'pilot-1080p-v1') return cachedPolicyHash;
    }
  } catch { /* ignore */ }
  return computeCanonicalSha256({ policy_version: policyVersion || 'pilot-1080p-v1' });
}

function compareStateMaps(stateOut = {}, stateIn = {}, allowedResets = new Set()) {
  const diffs = [];
  const keys = new Set([...Object.keys(stateOut || {}), ...Object.keys(stateIn || {})]);
  for (const key of keys) {
    if (allowedResets.has(key)) continue;
    const outVal = stateOut[key];
    const inVal = stateIn[key];
    if (outVal === undefined || inVal === undefined) continue;
    if (JSON.stringify(outVal) !== JSON.stringify(inVal)) {
      diffs.push({ key, state_out: outVal, state_in: inVal });
    }
  }
  return diffs;
}

/**
 * Evaluate cross-shot state continuity & evidence frame hash binding.
 */
export function evaluateCrossShotContinuity({
  episodeId = 'UNKNOWN_EPISODE',
  runId = null,
  shots = [],
  evidenceFrames = [],
  requireEvidenceHashes = true,
  policyVersion = 'pilot-1080p-v1',
  policyHash = null,
} = {}) {
  const startedAt = new Date().toISOString();
  const resolvedPolicyHash = resolvePolicyHash(policyHash, policyVersion);
  const base = {
    schema_version: '1.0.0',
    run_id: runId || `qa_cont_${crypto.randomUUID().slice(0, 12)}`,
    episode_id: episodeId || shots?.[0]?.episode_id || 'UNKNOWN_EPISODE',
    shot_id: null,
    take_id: null,
    check_id: 'continuity.cross_shot',
    applicability: true,
    severity: 'major',
    detector_name: 'film-core-continuity.cross_shot',
    detector_version: CONTINUITY_DETECTOR_VERSION,
    policy_version: policyVersion,
    policy_hash: resolvedPolicyHash,
    evidence_freshness: 'FRESH',
    actor_type: 'service',
    actor_id: 'film-core-continuity-service',
    started_at: startedAt,
  };

  if (!Array.isArray(shots) || shots.length < 2) {
    return {
      ...base,
      execution_status: 'COMPLETED',
      verdict: 'PASS',
      exit_code: EXIT_CODES.PASS,
      reason_codes: [],
      transitions_checked: 0,
      mismatches: [],
      evidence: [
        {
          artifact_id: 'continuity_trivial_single_shot',
          sha256: computeCanonicalSha256({ episode_id: base.episode_id, shot_count: shots?.length || 0 }),
        },
      ],
      finished_at: new Date().toISOString(),
    };
  }

  const evidenceByPair = new Map();
  for (const ev of Array.isArray(evidenceFrames) ? evidenceFrames : []) {
    if (ev && ev.from_shot_id && ev.to_shot_id) {
      evidenceByPair.set(`${ev.from_shot_id}->${ev.to_shot_id}`, ev);
    }
  }

  const mismatches = [];
  const boundEvidence = [];
  const reasonCodes = new Set();
  let hasFail = false;
  let hasBlocked = false;
  let hasReview = false;

  for (let i = 0; i < shots.length - 1; i += 1) {
    const prev = shots[i];
    const next = shots[i + 1];
    const pairKey = `${prev.shot_id}->${next.shot_id}`;
    const isActChange =
      prev.act_id !== undefined && next.act_id !== undefined && String(prev.act_id) !== String(next.act_id);
    const allowedResets = new Set([
      ...(isActChange ? ['location', 'lighting', 'time_of_day', 'movement_axis'] : []),
      ...(Array.isArray(next.allowed_state_resets) ? next.allowed_state_resets : []),
    ]);

    const diffs = compareStateMaps(prev.expected_state_out, next.expected_state_in, allowedResets);
    if (diffs.length > 0) {
      hasFail = true;
      reasonCodes.add('CONTINUITY_STATE_MISMATCH');
      mismatches.push({
        from_shot_id: prev.shot_id,
        to_shot_id: next.shot_id,
        diffs,
      });
    }

    // 180-degree movement axis check within same scene/act
    if (
      !isActChange &&
      !allowedResets.has('movement_axis') &&
      prev.movement_axis &&
      next.movement_axis &&
      prev.movement_axis !== next.movement_axis
    ) {
      hasFail = true;
      reasonCodes.add('AXIS_180_VIOLATION');
      mismatches.push({
        from_shot_id: prev.shot_id,
        to_shot_id: next.shot_id,
        diffs: [{ key: 'movement_axis', state_out: prev.movement_axis, state_in: next.movement_axis }],
      });
    }

    const ev = evidenceByPair.get(pairKey) || null;
    if (ev) {
      const tailValid = Boolean(ev.tail_frame_sha256 && SHA256_HEX_RE.test(ev.tail_frame_sha256));
      const headValid = Boolean(ev.head_frame_sha256 && SHA256_HEX_RE.test(ev.head_frame_sha256));
      if (requireEvidenceHashes && (!tailValid || !headValid)) {
        hasBlocked = true;
        reasonCodes.add('CONTINUITY_EVIDENCE_HASH_MISSING');
      }
      if (ev.reviewer_verdict === 'FAIL') {
        hasFail = true;
        reasonCodes.add('CONTINUITY_REVIEW_REJECTED');
      } else if (ev.reviewer_verdict === 'REVIEW') {
        hasReview = true;
        reasonCodes.add('CONTINUITY_REVIEW_PENDING');
      }
      const pairSha = tailValid && headValid
        ? computeCanonicalSha256({ tail: ev.tail_frame_sha256, head: ev.head_frame_sha256 })
        : computeCanonicalSha256({ pair: pairKey, missing_frame_hash: true });
      boundEvidence.push({
        artifact_id: ev.tail_frame_artifact_id || `continuity_${prev.shot_id}_${next.shot_id}`,
        sha256: pairSha,
        from_shot_id: prev.shot_id,
        to_shot_id: next.shot_id,
        tail_frame_artifact_id: ev.tail_frame_artifact_id || null,
        tail_frame_sha256: tailValid ? ev.tail_frame_sha256 : null,
        head_frame_artifact_id: ev.head_frame_artifact_id || null,
        head_frame_sha256: headValid ? ev.head_frame_sha256 : null,
      });
    } else if (requireEvidenceHashes && evidenceFrames.length > 0) {
      hasReview = true;
      reasonCodes.add('CONTINUITY_EVIDENCE_PARTIAL');
    } else {
      boundEvidence.push({
        artifact_id: `continuity_state_${prev.shot_id}_${next.shot_id}`,
        sha256: computeCanonicalSha256({
          from_shot_id: prev.shot_id,
          to_shot_id: next.shot_id,
          state_out: prev.expected_state_out || {},
          state_in: next.expected_state_in || {},
        }),
        from_shot_id: prev.shot_id,
        to_shot_id: next.shot_id,
      });
    }
  }

  const verdict = hasFail ? 'FAIL' : hasBlocked ? 'BLOCKED' : hasReview ? 'REVIEW' : 'PASS';
  return {
    ...base,
    execution_status: 'COMPLETED',
    verdict,
    exit_code: EXIT_CODES[verdict],
    reason_codes: Array.from(reasonCodes),
    transitions_checked: shots.length - 1,
    mismatches,
    evidence: boundEvidence,
    finished_at: new Date().toISOString(),
  };
}
