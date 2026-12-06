#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Semantic QA Checks (100% qa-result.v1.schema.json compliant)
 * Tasks: U10, F01, F14, QA-06, QA-07, QA-08, QA-09, CRIT-02, MAJ-02 #1
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies.
 * Core guarantees:
 * - MAJ-02 #1: Empty observations: [] NEVER returns PASS even if reviewVerdict={decision:'PASS'} -> BLOCKED (exit 4)!
 * - QA-06 (F01 SHOT_005 6-Pips Regression): observed simultaneous clear entities (6) > max_simultaneous_visible (5)
 *   NEVER returns PASS! Returns REVIEW (unconfirmed detector) or FAIL (CHARACTER_COUNT_EXCEEDED) once confirmed.
 * - QA-07 (Permitted Occlusion): 5 Pips with permitted_occlusion=2 observing 3 visible does NOT falsely FAIL;
 *   returns PASS when tracking verifies occlusion, or REVIEW otherwise.
 * - QA-08 (Props & Scripted Transforms): catches prop duplication / unscripted ownership swap; allows declared magic_transform.
 * - QA-09 / F14 (Dialogue & Voice): catches missing negation / wrong speaker; low ASR confidence -> REVIEW;
 *   lock_method='prompt_only' requires authenticated human listening review (boolean voiceCastLocked alone is insufficient!).
 * - CRIT-02: Never emits illegal execution_status="BLOCKED"; silent_intentional emits applicability=false, policy_allows_na=true, verdict=null.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../../runtime/doctor.mjs';
import { computeCanonicalSha256, SHA256_HEX_RE } from '../../contracts/index.mjs';
import { loadPolicyWithHash, sha256File } from '../evidence/provenance.mjs';
import { validateApprovalRecord } from '../release-gate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_POLICY_PATH = path.resolve(__dirname, '..', 'policies', 'pilot-1080p-v1.json');

export const SEMANTIC_DETECTOR_VERSION = 'film-core-semantic/3.1.0';

let cachedDefaultPolicyHash = null;
function getDefaultPolicyHash(policyVersion) {
  if (cachedDefaultPolicyHash && policyVersion === 'pilot-1080p-v1') return cachedDefaultPolicyHash;
  try {
    const loaded = loadPolicyWithHash(DEFAULT_POLICY_PATH);
    if (loaded.ok && loaded.policy_hash) {
      cachedDefaultPolicyHash = loaded.policy_hash;
      if (policyVersion === 'pilot-1080p-v1') return cachedDefaultPolicyHash;
    }
  } catch { /* ignore */ }
  return computeCanonicalSha256({ policy_version: policyVersion || 'pilot-1080p-v1' });
}

function resolvePolicyHash(policyHash, policyVersion) {
  if (policyHash && SHA256_HEX_RE.test(String(policyHash))) return String(policyHash);
  return getDefaultPolicyHash(policyVersion);
}

const NEGATION_TOKENS = new Set([
  'khong', 'dung', 'chang', 'chua', 'het', 'khoi', 'cam',
  'no', 'not', 'never', 'none', 'dont', 'wont', 'cant', 'cannot', 'neither', 'nor',
]);

function normalizeTextTokens(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function resolveSegmentContract(shotManifest, segmentName) {
  const segSpec = shotManifest?.expected_count_by_segment;
  let seg = null;
  if (Array.isArray(segSpec)) {
    seg = segSpec.find((s) => s && s.segment === segmentName) || null;
  } else if (segSpec && typeof segSpec === 'object' && segmentName && segSpec[segmentName]) {
    seg = segSpec[segmentName];
  }

  const expectedTotal =
    seg?.expected_total ??
    seg?.exact_count ??
    shotManifest?.expected_total ??
    shotManifest?.max_simultaneous_visible ??
    null;
  const maxSimultaneous =
    seg?.max_simultaneous_visible ??
    seg?.max_visible ??
    shotManifest?.max_simultaneous_visible ??
    expectedTotal;

  const occRaw = seg?.permitted_occlusion ?? shotManifest?.permitted_occlusion ?? 0;
  const maxOccluded =
    typeof occRaw === 'number'
      ? occRaw
      : occRaw && typeof occRaw === 'object'
        ? Number(occRaw.max_occluded ?? occRaw.count ?? 0)
        : 0;

  const minVisible =
    seg?.min_visible ?? (expectedTotal !== null ? Math.max(0, expectedTotal - maxOccluded) : 0);

  return {
    entity_group: shotManifest?.entity_group || 'characters',
    expected_total: expectedTotal,
    max_simultaneous_visible: maxSimultaneous,
    max_occluded: maxOccluded,
    min_visible_with_occlusion: minVisible,
  };
}

function buildCanonicalEvidenceItem(obs, fallbackIdPrefix, idx) {
  const rawArtId = obs?.artifact_id;
  const artifactId =
    typeof rawArtId === 'string' && rawArtId.trim().length > 0 && !/<[^>]+>/.test(rawArtId)
      ? rawArtId.trim()
      : `${fallbackIdPrefix}_${idx + 1}`;
  const rawSha = obs?.sha256 || obs?.artifact_sha256 || null;
  const sha256 = rawSha && SHA256_HEX_RE.test(String(rawSha))
    ? String(rawSha)
    : computeCanonicalSha256(obs || { artifact_id: artifactId, idx });
  return { artifact_id: artifactId, sha256 };
}

/**
 * Evaluate character count & permitted occlusion (QA-06, QA-07, F01, MAJ-02 #1).
 */
export function evaluateCharacterCount({
  shotManifest,
  observations = [],
  reviewVerdict = null,
  runId = null,
  policyVersion = 'pilot-1080p-v1',
  policyHash = null,
  confidenceThreshold = 0.85,
} = {}) {
  const startedAt = new Date().toISOString();
  const shotId = shotManifest?.shot_id || 'UNKNOWN_SHOT';
  const episodeId = shotManifest?.episode_id || 'UNKNOWN_EPISODE';
  const takeId = shotManifest?.take_id || shotManifest?.selected_take_id || null;
  const resolvedPolicyHash = resolvePolicyHash(policyHash, policyVersion);

  const base = {
    schema_version: '1.0.0',
    run_id: runId || `qa_sem_char_${crypto.randomUUID().slice(0, 12)}`,
    episode_id: episodeId,
    shot_id: shotId,
    take_id: takeId,
    check_id: 'semantic.character_count',
    applicability: true,
    severity: 'critical',
    detector_name: 'film-core-semantic.character_count',
    detector_version: SEMANTIC_DETECTOR_VERSION,
    policy_version: policyVersion,
    policy_hash: resolvedPolicyHash,
    evidence_freshness: 'FRESH',
    actor_type: 'service',
    actor_id: 'film-core-semantic-service',
    started_at: startedAt,
  };

  const obsList = Array.isArray(observations) ? observations : [];
  // MAJ-02 #1 (FAIL-CLOSED): Empty observations MUST NEVER return PASS even if reviewVerdict={decision:'PASS'}!
  if (obsList.length === 0) {
    return {
      ...base,
      execution_status: 'COMPLETED',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      reason_codes: ['MISSING_OBSERVATIONS'],
      evidence: [],
      review_verdict: reviewVerdict || null,
      finished_at: new Date().toISOString(),
    };
  }

  const reasonCodes = new Set();
  const evidence = [];
  let exceededMax = false;
  let belowMin = false;
  let withinOcclusionNeedsReview = false;
  let lowConfidence = false;
  let disagreement = false;

  // Detect disagreement across observations on the same frame/cell
  const byFrameKey = new Map();
  for (const obs of obsList) {
    const fKey = obs.cell_id ? `cell:${obs.sheet_id || ''}:${obs.cell_id}` : `frame:${obs.frame_index ?? 'na'}`;
    const countVal = Number(obs.clear_entities ?? obs.observed_visible ?? obs.simultaneous_visible);
    if (Number.isFinite(countVal)) {
      if (!byFrameKey.has(fKey)) byFrameKey.set(fKey, new Set());
      byFrameKey.get(fKey).add(countVal);
    }
  }
  for (const counts of byFrameKey.values()) {
    if (counts.size > 1) {
      disagreement = true;
      reasonCodes.add('DETECTOR_DISAGREEMENT');
    }
  }

  let maxObserved = 0;
  let contractSnapshot = resolveSegmentContract(shotManifest, null);

  for (let idx = 0; idx < obsList.length; idx += 1) {
    const obs = obsList[idx];
    const contract = resolveSegmentContract(shotManifest, obs.segment || null);
    contractSnapshot = contract;
    const observed = Number(obs.clear_entities ?? obs.observed_visible ?? obs.simultaneous_visible);
    if (!Number.isFinite(observed) || observed < 0) {
      return {
        ...base,
        execution_status: 'COMPLETED',
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        reason_codes: ['INVALID_OBSERVATION_COUNT'],
        evidence,
        finished_at: new Date().toISOString(),
      };
    }
    if (observed > maxObserved) maxObserved = observed;

    const conf = obs.confidence !== undefined && obs.confidence !== null ? Number(obs.confidence) : 1.0;
    if (conf < confidenceThreshold) {
      lowConfidence = true;
      reasonCodes.add('LOW_DETECTOR_CONFIDENCE');
    }

    const canonEv = buildCanonicalEvidenceItem(obs, `obs_${shotId}`, idx);
    evidence.push({
      artifact_id: canonEv.artifact_id,
      sha256: canonEv.sha256,
      artifact_sha256: canonEv.sha256,
      segment: obs.segment || null,
      frame_index: Number.isInteger(obs.frame_index) ? obs.frame_index : null,
      sheet_id: obs.sheet_id || null,
      cell_ref: obs.cell_id || obs.cell_ref || null,
      cell_id: obs.cell_id || null,
      expected_value: contract.max_simultaneous_visible,
      observed_value: observed,
      expected_max_simultaneous_visible: contract.max_simultaneous_visible,
      expected_min_visible_with_occlusion: contract.min_visible_with_occlusion,
      observed_visible: observed,
      confidence: conf,
      tracking_verified_occlusion: Boolean(obs.tracking_verified_occlusion),
      bounding_boxes: Array.isArray(obs.bounding_boxes) ? obs.bounding_boxes : [],
    });

    // QA-06: Excess simultaneous clear entities -> NEVER PASS!
    if (contract.max_simultaneous_visible !== null && observed > contract.max_simultaneous_visible) {
      exceededMax = true;
    } else if (contract.expected_total !== null && observed < contract.expected_total) {
      // QA-07: Check permitted_occlusion window before ever considering FAIL!
      if (observed >= contract.min_visible_with_occlusion) {
        if (!obs.tracking_verified_occlusion) {
          withinOcclusionNeedsReview = true;
          reasonCodes.add('OCCLUSION_REQUIRES_TRACKING_OR_REVIEW');
        }
      } else {
        belowMin = true;
      }
    }
  }

  const reviewConfirmedFail = Boolean(
    reviewVerdict &&
      (String(reviewVerdict.decision || reviewVerdict.verdict || '').toUpperCase() === 'FAIL' ||
        reviewVerdict.confirmed === true)
  );
  const reviewConfirmedPass = Boolean(
    reviewVerdict &&
      String(reviewVerdict.decision || reviewVerdict.verdict || '').toUpperCase() === 'PASS' &&
      !exceededMax
  );

  let verdict = 'PASS';
  if (exceededMax) {
    if (reviewConfirmedFail) {
      verdict = 'FAIL';
      reasonCodes.add('CHARACTER_COUNT_EXCEEDED');
    } else {
      verdict = 'REVIEW';
      reasonCodes.add('CHARACTER_COUNT_EXCEEDED_PENDING_REVIEW');
    }
  } else if (belowMin) {
    if (reviewConfirmedFail) {
      verdict = 'FAIL';
      reasonCodes.add('CHARACTER_COUNT_BELOW_MINIMUM');
    } else {
      verdict = 'REVIEW';
      reasonCodes.add('CHARACTER_COUNT_BELOW_MINIMUM_PENDING_REVIEW');
    }
  } else if (disagreement || lowConfidence || withinOcclusionNeedsReview) {
    verdict = reviewConfirmedPass ? 'PASS' : 'REVIEW';
  }

  return {
    ...base,
    execution_status: 'COMPLETED',
    verdict,
    exit_code: EXIT_CODES[verdict],
    reason_codes: Array.from(reasonCodes),
    expected: contractSnapshot,
    observed: {
      max_simultaneous_visible: maxObserved,
      observations_checked: obsList.length,
    },
    evidence,
    review_verdict: reviewVerdict || null,
    finished_at: new Date().toISOString(),
  };
}

/**
 * Evaluate props continuity, duplication, unscripted ownership swap & declared magic transforms (QA-08).
 */
export function evaluatePropsAndTransform({
  shotManifest,
  observedProps = [],
  scriptedTransforms = null,
  reviewVerdict = null,
  runId = null,
  policyVersion = 'pilot-1080p-v1',
  policyHash = null,
} = {}) {
  const startedAt = new Date().toISOString();
  const shotId = shotManifest?.shot_id || 'UNKNOWN_SHOT';
  const episodeId = shotManifest?.episode_id || 'UNKNOWN_EPISODE';
  const takeId = shotManifest?.take_id || shotManifest?.selected_take_id || null;
  const resolvedPolicyHash = resolvePolicyHash(policyHash, policyVersion);

  const base = {
    schema_version: '1.0.0',
    run_id: runId || `qa_sem_prop_${crypto.randomUUID().slice(0, 12)}`,
    episode_id: episodeId,
    shot_id: shotId,
    take_id: takeId,
    check_id: 'semantic.props_and_transform',
    applicability: true,
    severity: 'critical',
    detector_name: 'film-core-semantic.props_and_transform',
    detector_version: SEMANTIC_DETECTOR_VERSION,
    policy_version: policyVersion,
    policy_hash: resolvedPolicyHash,
    evidence_freshness: 'FRESH',
    actor_type: 'service',
    actor_id: 'film-core-semantic-service',
    started_at: startedAt,
  };

  const obsArr = Array.isArray(observedProps) ? observedProps : [];
  // Fail-closed: empty prop observations NEVER pass even with reviewVerdict
  if (obsArr.length === 0) {
    return {
      ...base,
      execution_status: 'COMPLETED',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      reason_codes: ['MISSING_PROP_OBSERVATIONS'],
      evidence: [],
      finished_at: new Date().toISOString(),
    };
  }

  const transforms = Array.isArray(scriptedTransforms)
    ? scriptedTransforms
    : Array.isArray(shotManifest?.scripted_transforms)
      ? shotManifest.scripted_transforms
      : Array.isArray(shotManifest?.magic_transforms)
        ? shotManifest.magic_transforms
        : [];

  const expectedProps = new Map();
  for (const ep of shotManifest?.expected_props || []) {
    if (ep && ep.prop_id) expectedProps.set(ep.prop_id, ep);
  }
  const propStateIn = shotManifest?.prop_state_in || {};
  const propStateOut = shotManifest?.prop_state_out || {};

  const isScriptedTransformAllowed = (obs) => {
    return transforms.some((t) => {
      if (!t) return false;
      const typeOk = !t.type || t.type === 'magic_transform' || t.type === obs.transform_type;
      const fromMatch = !obs.transformed_from || t.from_prop === obs.transformed_from || t.from_entity === obs.transformed_from;
      const toMatch = t.to_prop === obs.prop_id || t.to_entity === obs.prop_id || t.prop_id === obs.prop_id;
      const holderSwapOk = t.type === 'ownership_transfer' && t.prop_id === obs.prop_id && t.to_holder === obs.holder;
      return (typeOk && fromMatch && toMatch) || holderSwapOk;
    });
  };

  const violations = [];
  const allowedTransforms = [];
  const canonicalEvidence = [];

  for (let idx = 0; idx < obsArr.length; idx += 1) {
    const obs = obsArr[idx];
    const propId = obs.prop_id;
    const exp = expectedProps.get(propId) || null;
    const inState = propStateIn[propId] || null;
    const outState = propStateOut[propId] || null;

    const canonEv = buildCanonicalEvidenceItem(obs, `prop_${shotId}_${propId || idx}`, idx);
    canonicalEvidence.push({
      ...obs,
      artifact_id: canonEv.artifact_id,
      sha256: canonEv.sha256,
      frame_index: Number.isInteger(obs.frame_index) ? obs.frame_index : null,
    });

    // 1. Prop duplication check
    const maxCount = exp?.max_count ?? outState?.max_count ?? inState?.max_count ?? 1;
    const observedCount = Number(obs.observed_count ?? obs.count ?? 1);
    if (observedCount > maxCount) {
      violations.push({
        code: 'PROP_DUPLICATED',
        prop_id: propId,
        expected_max_count: maxCount,
        observed_count: observedCount,
        frame_index: obs.frame_index ?? null,
      });
    }

    // 2. Ownership / holder check
    const allowedHolders = new Set(
      [
        exp?.holder,
        ...(Array.isArray(exp?.allowed_holders) ? exp.allowed_holders : []),
        inState?.holder,
        outState?.holder,
      ].filter(Boolean)
    );
    if (obs.holder && allowedHolders.size > 0 && !allowedHolders.has(obs.holder)) {
      if (!isScriptedTransformAllowed(obs)) {
        violations.push({
          code: 'UNSCRIPTED_PROP_OWNERSHIP_SWAP',
          prop_id: propId,
          expected_holders: Array.from(allowedHolders),
          observed_holder: obs.holder,
          frame_index: obs.frame_index ?? null,
        });
      }
    }

    // 3. Transformation / unexpected prop appearance check
    if (obs.transformed_from || obs.transform_type === 'magic_transform') {
      if (isScriptedTransformAllowed(obs)) {
        allowedTransforms.push({
          prop_id: propId,
          transformed_from: obs.transformed_from || null,
          transform_type: obs.transform_type || 'magic_transform',
          status: 'DECLARED_TRANSFORM_ALLOWED',
        });
      } else {
        violations.push({
          code: 'UNSCRIPTED_PROP_TRANSFORM',
          prop_id: propId,
          transformed_from: obs.transformed_from || null,
          frame_index: obs.frame_index ?? null,
        });
      }
    }
  }

  const confirmed = Boolean(
    reviewVerdict &&
      (String(reviewVerdict.decision || reviewVerdict.verdict || '').toUpperCase() === 'FAIL' ||
        reviewVerdict.confirmed === true)
  );

  let verdict = 'PASS';
  const reasonCodes = [];
  if (violations.length > 0) {
    verdict = confirmed ? 'FAIL' : 'REVIEW';
    for (const v of violations) {
      if (!reasonCodes.includes(v.code)) reasonCodes.push(v.code);
    }
  }

  return {
    ...base,
    execution_status: 'COMPLETED',
    verdict,
    exit_code: EXIT_CODES[verdict],
    reason_codes: reasonCodes,
    violations,
    allowed_transforms: allowedTransforms,
    evidence: canonicalEvidence,
    finished_at: new Date().toISOString(),
  };
}

/**
 * Evaluate dialogue ASR accuracy, negation preservation, speaker match & voice lock policy (QA-09, F14).
 */
export function evaluateDialogueAndVoice({
  shotManifest,
  asrTranscript = null,
  asrConfidence = null,
  speakerDetected = null,
  voiceConfig = null,
  humanListeningReview = null,
  trustedAuthContext = null,
  verifiedSessionIds = null,
  audioPath = null,
  audioSha256 = null,
  masterSha256 = null,
  expectedRevision = null,
  runId = null,
  policyVersion = 'pilot-1080p-v1',
  policyHash = null,
  asrConfidenceThreshold = 0.85,
} = {}) {
  const startedAt = new Date().toISOString();
  const shotId = shotManifest?.shot_id || 'UNKNOWN_SHOT';
  const episodeId = shotManifest?.episode_id || 'UNKNOWN_EPISODE';
  const takeId = shotManifest?.take_id || shotManifest?.selected_take_id || null;
  const resolvedPolicyHash = resolvePolicyHash(policyHash, policyVersion);

  const base = {
    schema_version: '1.0.0',
    run_id: runId || `qa_sem_dlg_${crypto.randomUUID().slice(0, 12)}`,
    episode_id: episodeId,
    shot_id: shotId,
    take_id: takeId,
    check_id: 'semantic.dialogue_and_voice',
    applicability: true,
    severity: 'critical',
    detector_name: 'film-core-semantic.dialogue_and_voice',
    detector_version: SEMANTIC_DETECTOR_VERSION,
    policy_version: policyVersion,
    policy_hash: resolvedPolicyHash,
    evidence_freshness: 'FRESH',
    actor_type: 'service',
    actor_id: 'film-core-semantic-service',
    started_at: startedAt,
  };

  // CRIT-02: silent_intentional is policy-allowed N/A (applicability: false, policy_allows_na: true, verdict: null)
  if (shotManifest?.audio_policy === 'silent_intentional' && !shotManifest?.expected_dialogue) {
    return {
      ...base,
      applicability: false,
      applicability_reason: 'audio_policy=silent_intentional with no expected dialogue',
      policy_allows_na: true,
      severity: 'info',
      execution_status: 'COMPLETED',
      verdict: null,
      exit_code: EXIT_CODES.PASS,
      reason_codes: [],
      evidence: [
        {
          artifact_id: shotManifest?.audio_artifact_id || `manifest_silent_${shotId}`,
          sha256: computeCanonicalSha256({ shot_id: shotId, audio_policy: 'silent_intentional' }),
        },
      ],
      finished_at: new Date().toISOString(),
    };
  }

  const expectedDialogue = shotManifest?.expected_dialogue || '';
  const expectedSpeakers = Array.isArray(shotManifest?.expected_speakers)
    ? shotManifest.expected_speakers.map((s) => String(s).toLowerCase())
    : shotManifest?.expected_speaker
      ? [String(shotManifest.expected_speaker).toLowerCase()]
      : [];

  const reasonCodes = [];
  let hasFail = false;
  let hasReview = false;

  // 1. ASR transcript & confidence check
  if (expectedDialogue && (asrTranscript === null || asrTranscript === undefined)) {
    return {
      ...base,
      execution_status: 'COMPLETED',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      reason_codes: ['MISSING_ASR_TRANSCRIPT'],
      evidence: [],
      finished_at: new Date().toISOString(),
    };
  }

  const conf = asrConfidence !== null && asrConfidence !== undefined ? Number(asrConfidence) : null;
  const isHighConf = conf !== null && Number.isFinite(conf) && conf >= asrConfidenceThreshold;
  if (expectedDialogue && !isHighConf) {
    hasReview = true;
    reasonCodes.push('LOW_ASR_CONFIDENCE');
  }

  const expTokens = normalizeTextTokens(expectedDialogue);
  const obsTokens = normalizeTextTokens(asrTranscript);
  const obsSet = new Set(obsTokens);

  // Check negation preservation (QA-09: missing negation must NEVER auto-PASS!)
  const expNegations = expTokens.filter((t) => NEGATION_TOKENS.has(t));
  const missingNegations = expNegations.filter((t) => !obsSet.has(t));
  if (missingNegations.length > 0) {
    reasonCodes.push('DIALOGUE_NEGATION_MISSING');
    if (isHighConf) hasFail = true;
    else hasReview = true;
  }

  // Word overlap check
  let matchRatio = 1.0;
  if (expTokens.length > 0) {
    const matched = expTokens.filter((t) => obsSet.has(t)).length;
    matchRatio = Number((matched / expTokens.length).toFixed(3));
    if (matchRatio < 0.75) {
      reasonCodes.push('DIALOGUE_TRANSCRIPT_MISMATCH');
      if (isHighConf && matchRatio < 0.5) hasFail = true;
      else hasReview = true;
    }
  }

  // 2. Speaker check (QA-09)
  if (expectedSpeakers.length > 0 && speakerDetected) {
    const detNorm = String(speakerDetected).toLowerCase();
    if (!expectedSpeakers.includes(detNorm)) {
      reasonCodes.push('WRONG_SPEAKER_DETECTED');
      if (isHighConf) hasFail = true;
      else hasReview = true;
    }
  }

  // 3. Voice lock method check (F14 + F03: prompt_only requires verified out-of-band human session + audio hash/bytes binding!)
  const vCfg = voiceConfig || shotManifest?.voice_config || {};
  const lockMethod = vCfg.lock_method || (vCfg.voice_asset_id ? 'voice_asset_ref' : 'prompt_only');

  const resolvedAudioPath = audioPath || shotManifest?.audio_path || shotManifest?.artifact_path || null;
  const declaredAudioSha =
    audioSha256 ||
    masterSha256 ||
    shotManifest?.audio_sha256 ||
    shotManifest?.master_sha256 ||
    shotManifest?.artifact_sha256 ||
    null;

  let actualAudioShaOnDisk = null;
  let audioBytesVerified = false;
  let audioCheckError = null;
  if (resolvedAudioPath) {
    const absAudio = path.resolve(String(resolvedAudioPath));
    if (!fs.existsSync(absAudio)) {
      audioCheckError = 'HUMAN_LISTENING_AUDIO_FILE_MISSING';
    } else {
      actualAudioShaOnDisk = sha256File(absAudio);
      if (declaredAudioSha && SHA256_HEX_RE.test(String(declaredAudioSha)) && actualAudioShaOnDisk !== String(declaredAudioSha)) {
        audioCheckError = 'HUMAN_LISTENING_AUDIO_HASH_MISMATCH';
      } else {
        audioBytesVerified = true;
      }
    }
  }

  const effectiveAudioSha =
    actualAudioShaOnDisk ||
    (declaredAudioSha && SHA256_HEX_RE.test(String(declaredAudioSha)) ? String(declaredAudioSha) : null);

  let humanListeningValid = false;
  let humanListeningAuthResult = null;
  let humanListeningRejectReason = null;

  const reviewDecisionRaw = humanListeningReview
    ? String(humanListeningReview.verdict || humanListeningReview.decision || '').toUpperCase()
    : '';

  if (humanListeningReview && typeof humanListeningReview === 'object') {
    const reviewListenedOk =
      humanListeningReview.listened === true &&
      humanListeningReview.transcript_only !== true;
    const reviewPassed = reviewDecisionRaw === 'PASS' || reviewDecisionRaw === 'APPROVED';

    if (reviewListenedOk && reviewPassed) {
      const reviewSubjectHash =
        humanListeningReview.audio_sha256 ||
        humanListeningReview.master_sha256 ||
        humanListeningReview.subject_hash ||
        humanListeningReview.artifact_sha256 ||
        null;

      const targetRevision =
        expectedRevision ??
        shotManifest?.qc_revision ??
        shotManifest?.revision ??
        null;
      const reviewRevision =
        humanListeningReview.qc_revision ??
        humanListeningReview.take_revision ??
        humanListeningReview.revision ??
        null;
      const revisionOk =
        targetRevision === null ||
        (reviewRevision !== null && String(reviewRevision) === String(targetRevision));

      const hasVerifiedTrustedSession = Boolean(
        trustedAuthContext &&
          typeof trustedAuthContext === 'object' &&
          trustedAuthContext.verified === true
      );

      // F03: Delegate human identity/session proof to release-gate.mjs validateApprovalRecord
      // with allowInlineHumanSession: false so self-asserted JSON fields can NEVER pass!
      humanListeningAuthResult = validateApprovalRecord(
        {
          ...humanListeningReview,
          decision: 'APPROVED',
          subject_hash: reviewSubjectHash,
          policy_version: humanListeningReview.policy_version || policyVersion,
        },
        {
          expectedSubjectHash: effectiveAudioSha,
          expectedPolicyVersion: policyVersion,
          expectedPolicyHash: resolvedPolicyHash,
          expectedEpisodeId: episodeId !== 'UNKNOWN_EPISODE' ? episodeId : null,
          trustedAuthContext: hasVerifiedTrustedSession ? trustedAuthContext : null,
          verifiedSessionIds,
          allowInlineHumanSession: false,
        }
      );

      const hashBound = Boolean(
        effectiveAudioSha &&
          SHA256_HEX_RE.test(effectiveAudioSha) &&
          reviewSubjectHash &&
          String(reviewSubjectHash) === effectiveAudioSha
      );
      const audioDiskOk = !resolvedAudioPath || audioBytesVerified;

      if (!hasVerifiedTrustedSession || !humanListeningAuthResult.valid || !humanListeningAuthResult.is_authenticated_human) {
        humanListeningRejectReason = 'UNVERIFIED_HUMAN_LISTENING_SESSION';
      } else if (!audioDiskOk) {
        humanListeningRejectReason = audioCheckError || 'HUMAN_LISTENING_AUDIO_UNVERIFIED';
      } else if (!hashBound) {
        humanListeningRejectReason = 'HUMAN_LISTENING_AUDIO_HASH_MISMATCH';
      } else if (!revisionOk) {
        humanListeningRejectReason = 'HUMAN_LISTENING_REVISION_MISMATCH';
      } else {
        humanListeningValid = true;
      }
    }
  }

  if (
    humanListeningReview &&
    (reviewDecisionRaw === 'FAIL' || reviewDecisionRaw === 'REJECTED')
  ) {
    hasFail = true;
    reasonCodes.push('VOICE_HUMAN_LISTENING_REJECTED');
  } else if (lockMethod === 'prompt_only' && !humanListeningValid) {
    hasReview = true;
    reasonCodes.push('VOICE_PROMPT_ONLY_REQUIRES_HUMAN_LISTENING');
    if (humanListeningRejectReason && !reasonCodes.includes(humanListeningRejectReason)) {
      reasonCodes.push(humanListeningRejectReason);
    }
  } else if (humanListeningReview && !humanListeningValid && humanListeningRejectReason) {
    hasReview = true;
    reasonCodes.push(humanListeningRejectReason);
  }

  const verdict = hasFail ? 'FAIL' : hasReview ? 'REVIEW' : 'PASS';
  const audioSha =
    effectiveAudioSha ||
    computeCanonicalSha256({
      shot_id: shotId,
      asr_transcript: asrTranscript,
      speaker_detected: speakerDetected,
      human_listening_verified: humanListeningValid,
    });

  return {
    ...base,
    execution_status: 'COMPLETED',
    verdict,
    exit_code: EXIT_CODES[verdict],
    reason_codes: reasonCodes,
    confidence: conf !== null && Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : null,
    expected: {
      dialogue: expectedDialogue,
      speakers: expectedSpeakers,
      lock_method: lockMethod,
      voice_asset_id: vCfg.voice_asset_id || null,
      legacy_voice_cast_locked_bool: Boolean(vCfg.voiceCastLocked),
    },
    observed: {
      asr_transcript: asrTranscript,
      asr_confidence: conf,
      token_match_ratio: matchRatio,
      missing_negations: missingNegations,
      speaker_detected: speakerDetected,
      human_listening_verified: humanListeningValid,
    },
    evidence: [
      {
        artifact_id: shotManifest?.audio_artifact_id || `audio_${shotId}`,
        sha256: audioSha,
        observation_method: humanListeningValid ? 'asr_and_human_listening' : 'asr_transcript',
        expected_value: expectedDialogue,
        observed_value: asrTranscript,
      },
    ],
    finished_at: new Date().toISOString(),
  };
}
