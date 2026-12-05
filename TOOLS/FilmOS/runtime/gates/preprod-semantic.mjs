/**
 * FilmOS SOP V3.0 — Semantic Pre-Production Gate (GATE_C_PREPROD / STAGE_03_G2)
 * Upgrades legacy file-size/lockStatus check into real binary image decoding,
 * 6-pack semantic completeness, per-shot start_frame binding, rights verification,
 * runtime math, and cryptographic Approval manifest_hash binding (T01, T02, T03, T04).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { computeSha256Json, validateContract } from '../contracts/validator.mjs';
import { decodeImageFile } from '../asset_registry/image-decoder.mjs';
import { verifyAssetRights } from '../asset_registry/rights-ledger.mjs';
import { computePlannedRuntime } from './runtime-math.mjs';

export const CHAR_SUBPACKS = Object.freeze(['turnaround_360', 'expressions', 'wardrobe_footwear_props']);
export const BG_REQUIRED_ANGLES = Object.freeze([
  'establishing_3_4',
  'reverse_180',
  'side_left_right',
  'high_angle',
  'detail_closeup',
]);

const IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;

function slugifyAscii(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';
}

function listCandidateImages(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  const files = [];
  const stack = [dirPath];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && IMAGE_EXT_RE.test(ent.name)) {
        files.push(full);
      }
    }
  }
  return files.sort();
}

/**
 * Computes canonical SHA-256 manifest hash for Pre-Prod lock + optional shot manifest.
 * Excludes any embedded `approval` field from `lockConfig` so approval can sign the hash cleanly.
 */
export function computePreprodManifestHash(lockConfig, manifest = null) {
  const sanitizedLock = lockConfig && typeof lockConfig === 'object'
    ? Object.fromEntries(Object.entries(lockConfig).filter(([k]) => k !== 'approval'))
    : lockConfig;
  if (manifest !== null && manifest !== undefined) {
    return computeSha256Json({ lockConfig: sanitizedLock, manifest });
  }
  return computeSha256Json(sanitizedLock);
}

/**
 * Evaluates GATE_C_PREPROD (STAGE_03_G2) fail-closed.
 *
 * @param {object} params
 * @param {string} [params.projectDir]
 * @param {object} [params.lockConfig]
 * @param {object} [params.manifest]
 * @param {import('../asset_registry/index.mjs').AssetRegistry} [params.assetRegistry]
 * @param {object} [params.approvalRecord]
 * @param {object[]} [params.rightsRecords]
 * @param {Date|string} [params.now]
 * @param {boolean} [params.allowSmallFixture=false]
 * @param {string} [params.policyVersion='3.0.0']
 * @param {string} [params.reviewer='GATE_C_PREPROD_ENGINE']
 */
export function verifyPreprodSemanticGate({
  projectDir = null,
  lockConfig = null,
  manifest = null,
  assetRegistry = null,
  approvalRecord = null,
  rightsRecords = null,
  now = new Date(),
  allowSmallFixture = false,
  policyVersion = '3.0.0',
  reviewer = 'GATE_C_PREPROD_ENGINE',
} = {}) {
  const checkedAt = new Date(now);
  const absDir = projectDir ? path.resolve(projectDir) : null;
  const reasonCodes = [];
  const failureClasses = [];
  const evidenceRefs = [];
  const blockingErrors = [];
  const decodeErrors = [];
  const reviewWarnings = [];
  const decodedImages = [];

  const addReason = (code) => {
    if (code && !reasonCodes.includes(code)) reasonCodes.push(code);
  };
  const addFC = (fc) => {
    if (fc && !failureClasses.includes(fc)) failureClasses.push(fc);
  };

  // Load preprod_lock.json if lockConfig not supplied directly
  let cfg = lockConfig;
  let lockFilePath = null;
  if (!cfg && absDir) {
    const candidatePath = fs.existsSync(absDir) && fs.statSync(absDir).isFile()
      ? absDir
      : path.join(absDir, 'preprod_lock.json');
    if (fs.existsSync(candidatePath)) {
      lockFilePath = candidatePath;
      evidenceRefs.push(path.relative(absDir, candidatePath) || 'preprod_lock.json');
      try {
        cfg = JSON.parse(fs.readFileSync(candidatePath, 'utf8').replace(/^\uFEFF/, ''));
      } catch (err) {
        addReason('CORRUPT_PREPROD_LOCK_JSON');
        addFC('FC_MISSING_EVIDENCE');
        blockingErrors.push(`Failed to parse preprod_lock.json: ${err.message}`);
      }
    }
  }

  const rootDir = lockFilePath ? path.dirname(lockFilePath) : absDir;

  if (!cfg || typeof cfg !== 'object') {
    const fallbackHash = computeSha256Json({ projectDir: absDir || null, missing: true });
    addReason('MISSING_PREPROD_LOCK');
    addFC('FC_MISSING_EVIDENCE');
    return {
      gate_id: 'GATE_C_PREPROD',
      stage: 'STAGE_03_G2',
      verdict: 'BLOCKED',
      ok: false,
      reason_codes: reasonCodes,
      failure_classes: failureClasses,
      evidence_refs: evidenceRefs,
      reviewer,
      timestamp: checkedAt.toISOString(),
      manifest_hash: fallbackHash,
      policy_version: policyVersion,
      details: {
        errors: ['Missing preprod_lock.json or lockConfig'],
        decode_errors: [],
        warnings: [],
      },
    };
  }

  const manifestHash = computePreprodManifestHash(cfg, manifest);
  const lockOnlyHash = computePreprodManifestHash(cfg, null);

  const inspectDirectoryImages = (dirPath, packLabel) => {
    const candidates = listCandidateImages(dirPath);
    const valid = [];
    const failed = [];
    for (const imgPath of candidates) {
      const dec = decodeImageFile(imgPath, { allowSmallFixture });
      const rel = rootDir ? path.relative(rootDir, imgPath).replace(/\\/g, '/') : imgPath;
      decodedImages.push({
        pack: packLabel,
        path: rel,
        ok: dec.ok,
        format: dec.format,
        mime: dec.mime,
        width: dec.width,
        height: dec.height,
        bytes: dec.bytes,
        sha256: dec.sha256,
        error: dec.error,
      });
      if (dec.ok) {
        valid.push({ path: rel, ...dec });
        evidenceRefs.push(`${rel}#sha256:${dec.sha256.slice(0, 12)}`);
      } else {
        failed.push({ path: rel, error: dec.error, detail: dec.detail });
        addReason(dec.error || 'INVALID_IMAGE_BINARY');
        addFC('FC_MISSING_EVIDENCE');
        decodeErrors.push(`[${packLabel}] ${rel}: ${dec.error} (${dec.detail})`);
      }
    }
    return { total: candidates.length, valid, failed };
  };

  // -------------------------------------------------------------------------
  // PACK 1: Characters (turnaround_360, expressions, wardrobe_footwear_props)
  // -------------------------------------------------------------------------
  const characters = Array.isArray(cfg.characters) ? cfg.characters : [];
  const pack1Summary = {};
  if (characters.length === 0) {
    addReason('MISSING_CHARACTER_PACK');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 1] No characters declared in lockConfig');
  } else {
    for (const ch of characters) {
      const cid = slugifyAscii(ch.id || ch.character_id || ch.name);
      const subpacks = Array.isArray(ch.requiredPacks) && ch.requiredPacks.length > 0
        ? ch.requiredPacks
        : CHAR_SUBPACKS;
      pack1Summary[cid] = {};
      for (const sub of subpacks) {
        if (rootDir) {
          const subDir = path.join(rootDir, 'assets', 'characters', cid, sub);
          const res = inspectDirectoryImages(subDir, `Pack1:${cid}/${sub}`);
          pack1Summary[cid][sub] = { valid: res.valid.length, failed: res.failed.length };
          if (res.total === 0) {
            addReason('MISSING_CHARACTER_PACK');
            addFC('FC_MISSING_EVIDENCE');
            blockingErrors.push(`[Pack 1] Character "${cid}" missing required subpack "${sub}"`);
          }
        } else {
          pack1Summary[cid][sub] = { valid: 0, failed: 0 };
          addReason('MISSING_CHARACTER_PACK');
          blockingErrors.push(`[Pack 1] No projectDir to verify character "${cid}/${sub}"`);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // PACK 2: Backgrounds / Locations (>=3 spatial anchors + 5 required angles)
  // -------------------------------------------------------------------------
  const backgrounds = Array.isArray(cfg.backgrounds)
    ? cfg.backgrounds
    : (Array.isArray(cfg.locations) ? cfg.locations : []);
  const pack2Summary = {};
  if (backgrounds.length === 0) {
    addReason('MISSING_LOCATION_PACK');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 2] No locations/backgrounds declared in lockConfig');
  } else {
    for (const bg of backgrounds) {
      const bid = slugifyAscii(bg.id || bg.location_id || bg.name);
      const anchors = Array.isArray(bg.spatialAnchors)
        ? bg.spatialAnchors
        : (Array.isArray(bg.spatial_anchors) ? bg.spatial_anchors : []);
      const angles = Array.isArray(bg.requiredAngles) && bg.requiredAngles.length > 0
        ? bg.requiredAngles
        : BG_REQUIRED_ANGLES;
      pack2Summary[bid] = { spatialAnchors: anchors.length, angles: {} };

      if (anchors.length < 3) {
        addReason('INSUFFICIENT_SPATIAL_ANCHORS');
        addFC('FC_ENVIRONMENT_DRIFT');
        blockingErrors.push(`[Pack 2] Location "${bid}" requires >= 3 spatial anchors (found ${anchors.length})`);
      }

      if (angles.length < 5) {
        addReason('INSUFFICIENT_LOCATION_ANGLES');
        addFC('FC_ENVIRONMENT_DRIFT');
        blockingErrors.push(`[Pack 2] Location "${bid}" requires >= 5 camera angles (declared ${angles.length})`);
      }

      for (const ang of angles) {
        if (rootDir) {
          const angDir = path.join(rootDir, 'assets', 'backgrounds', bid, ang);
          const res = inspectDirectoryImages(angDir, `Pack2:${bid}/${ang}`);
          pack2Summary[bid].angles[ang] = { valid: res.valid.length, failed: res.failed.length };
          if (res.total === 0) {
            addReason('MISSING_LOCATION_ANGLE');
            addFC('FC_MISSING_EVIDENCE');
            blockingErrors.push(`[Pack 2] Location "${bid}" missing angle "${ang}"`);
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // PACK 3: Hero Props
  // -------------------------------------------------------------------------
  const pack3Res = rootDir
    ? inspectDirectoryImages(path.join(rootDir, 'assets', 'props'), 'Pack3:props')
    : { total: 0, valid: [], failed: [] };
  if (pack3Res.total === 0) {
    addReason('MISSING_PROPS_PACK');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 3] Missing hero prop images in assets/props/');
  }

  // -------------------------------------------------------------------------
  // PACK 4: Lookdev & Lighting
  // -------------------------------------------------------------------------
  const pack4Res = rootDir
    ? inspectDirectoryImages(path.join(rootDir, 'assets', 'lookdev'), 'Pack4:lookdev')
    : { total: 0, valid: [], failed: [] };
  if (pack4Res.total === 0) {
    addReason('MISSING_LOOKDEV_PACK');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 4] Missing lookdev/lighting sheets in assets/lookdev/');
  }

  // -------------------------------------------------------------------------
  // PACK 5: Keyframes + Per-Shot Start Frame Enforcement (SOP V3 T03)
  // -------------------------------------------------------------------------
  const pack5Res = rootDir
    ? inspectDirectoryImages(path.join(rootDir, 'assets', 'keyframes'), 'Pack5:keyframes')
    : { total: 0, valid: [], failed: [] };
  if (pack5Res.total === 0) {
    addReason('MISSING_KEYFRAMES_PACK');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 5] Missing storyboard keyframes in assets/keyframes/');
  }

  const missingStartFrameShots = [];
  const shots = Array.isArray(manifest?.shots) ? manifest.shots : [];
  for (const shot of shots) {
    const shotId = shot?.id || shot?.shot_id || shot?.label || 'UNKNOWN_SHOT';
    const reqRoles = Array.isArray(shot?.references?.required_roles) ? shot.references.required_roles : [];
    const requiresStartFrame = shot?.start_frame_required === true
      || shot?.references?.start_frame_required === true
      || reqRoles.includes('start_frame')
      || shot?.mode === 'I2V'
      || shot?.mode === 'START_END';

    if (!requiresStartFrame) continue;

    let boundValid = false;

    // Option A: Check explicit reference_bindings / references.bindings for role === 'start_frame'
    const bindings = [
      ...(Array.isArray(shot?.reference_bindings) ? shot.reference_bindings : []),
      ...(Array.isArray(shot?.references?.bindings) ? shot.references.bindings : []),
    ];
    const startBinding = bindings.find((b) => b?.role === 'start_frame');

    if (startBinding) {
      if (assetRegistry && startBinding.asset_id) {
        const approved = assetRegistry.getApprovedAsset(startBinding.asset_id, startBinding.version ?? null, { now: checkedAt });
        if (approved && approved.role === 'start_frame') {
          if (approved.file?.decoded_verified === true) {
            boundValid = true;
          } else if (approved.file?.path) {
            const fp = path.isAbsolute(approved.file.path)
              ? approved.file.path
              : (rootDir ? path.resolve(rootDir, approved.file.path) : approved.file.path);
            const dec = decodeImageFile(fp, { allowSmallFixture });
            if (dec.ok) {
              boundValid = true;
            } else {
              addReason(dec.error || 'INVALID_IMAGE_BINARY');
              decodeErrors.push(`[Pack 5] Shot "${shotId}" start_frame failed decode: ${dec.detail}`);
            }
          }
        }
      } else if (startBinding.path && startBinding.approved !== false) {
        const fp = path.isAbsolute(startBinding.path)
          ? startBinding.path
          : (rootDir ? path.resolve(rootDir, startBinding.path) : startBinding.path);
        const dec = decodeImageFile(fp, { allowSmallFixture });
        if (dec.ok) {
          boundValid = true;
        } else if (fs.existsSync(fp)) {
          addReason(dec.error || 'INVALID_IMAGE_BINARY');
          decodeErrors.push(`[Pack 5] Shot "${shotId}" start_frame failed decode: ${dec.detail}`);
        }
      }
    } else if (shot?.start_frame) {
      // Option B: Direct start_frame asset_id or approved file path on shot (MED-04: enforce role === 'start_frame' + decode!)
      if (typeof shot.start_frame === 'string') {
        if (assetRegistry && shot.start_frame.startsWith('REF_')) {
          const approved = assetRegistry.getApprovedAsset(shot.start_frame, null, { now: checkedAt });
          if (approved && approved.role === 'start_frame') {
            if (approved.decoded_verified === true || approved.file?.decoded_verified === true) {
              boundValid = true;
            } else if (approved.file?.path) {
              const fp = path.isAbsolute(approved.file.path)
                ? approved.file.path
                : (rootDir ? path.resolve(rootDir, approved.file.path) : approved.file.path);
              const dec = decodeImageFile(fp, { allowSmallFixture });
              if (dec.ok) boundValid = true;
              else {
                addReason(dec.error || 'INVALID_IMAGE_BINARY');
                decodeErrors.push(`[Pack 5] Shot "${shotId}" start_frame failed decode: ${dec.detail}`);
              }
            }
          }
        } else {
          const fp = path.isAbsolute(shot.start_frame)
            ? shot.start_frame
            : (rootDir ? path.resolve(rootDir, shot.start_frame) : shot.start_frame);
          const dec = decodeImageFile(fp, { allowSmallFixture });
          if (dec.ok) boundValid = true;
          else if (fs.existsSync(fp)) {
            addReason(dec.error || 'INVALID_IMAGE_BINARY');
            decodeErrors.push(`[Pack 5] Shot "${shotId}" start_frame failed decode: ${dec.detail}`);
          }
        }
      } else if (typeof shot.start_frame === 'object' && shot.start_frame.asset_id && assetRegistry) {
        const approved = assetRegistry.getApprovedAsset(shot.start_frame.asset_id, shot.start_frame.version ?? null, { now: checkedAt });
        if (approved && approved.role === 'start_frame') {
          if (approved.decoded_verified === true || approved.file?.decoded_verified === true) {
            boundValid = true;
          } else if (approved.file?.path) {
            const fp = path.isAbsolute(approved.file.path)
              ? approved.file.path
              : (rootDir ? path.resolve(rootDir, approved.file.path) : approved.file.path);
            const dec = decodeImageFile(fp, { allowSmallFixture });
            if (dec.ok) boundValid = true;
            else {
              addReason(dec.error || 'INVALID_IMAGE_BINARY');
              decodeErrors.push(`[Pack 5] Shot "${shotId}" start_frame failed decode: ${dec.detail}`);
            }
          }
        }
      }
    }

    if (!boundValid) {
      missingStartFrameShots.push(shotId);
      addReason('MISSING_REQUIRED_START_FRAME');
      addFC('FC_MISSING_EVIDENCE');
      blockingErrors.push(`[Pack 5] Shot "${shotId}" requires an approved decodable start_frame binding`);
    }
  }

  // -------------------------------------------------------------------------
  // PACK 6: Audio Bible + Rights Ledger + Runtime Math
  // -------------------------------------------------------------------------
  const audioBible = cfg.audioBible || cfg.audio_bible || {};
  if (!audioBible.voiceCastLocked && !audioBible.voice_cast_locked) {
    addReason('AUDIO_VOICE_CAST_UNLOCKED');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 6] Audio Bible voiceCastLocked is not true');
  }
  if (!audioBible.musicMotifLocked && !audioBible.music_motif_locked) {
    addReason('AUDIO_MUSIC_MOTIF_UNLOCKED');
    addFC('FC_MISSING_EVIDENCE');
    blockingErrors.push('[Pack 6] Audio Bible musicMotifLocked is not true');
  }
  if (audioBible.docPath && rootDir) {
    const docAbs = path.isAbsolute(audioBible.docPath) ? audioBible.docPath : path.resolve(rootDir, audioBible.docPath);
    if (!fs.existsSync(docAbs) || fs.statSync(docAbs).size === 0) {
      addReason('MISSING_AUDIO_BIBLE_DOC');
      addFC('FC_MISSING_EVIDENCE');
      blockingErrors.push(`[Pack 6] Audio Bible document missing or empty: ${audioBible.docPath}`);
    } else {
      evidenceRefs.push(audioBible.docPath.replace(/\\/g, '/'));
    }
  }

  // Rights check (fail-closed if rights records provided or attached to lockConfig)
  const rightsList = Array.isArray(rightsRecords)
    ? rightsRecords
    : (Array.isArray(cfg.rightsRecords)
      ? cfg.rightsRecords
      : (cfg.rights ? [cfg.rights] : []));
  const rightsResults = [];
  if (rightsList.length === 0 && assetRegistry) {
    const regAssets = assetRegistry.listAssets({ status: 'approved' });
    for (const a of regAssets) {
      if (a.rights) rightsList.push(a.rights);
    }
  }
  for (const rr of rightsList) {
    const rCheck = verifyAssetRights(rr, { usage: cfg.rightsScope || 'production', now: checkedAt });
    rightsResults.push(rCheck);
    if (!rCheck.ok) {
      for (const rc of rCheck.reason_codes) addReason(rc);
      addFC('FC_RIGHTS_UNKNOWN');
      blockingErrors.push(`[Pack 6 - Rights] Blocked: ${rCheck.reason_codes.join(', ')}`);
    }
  }

  // Runtime plan check
  let runtimeCheck = null;
  const rp = cfg.runtimePlan || cfg.runtime_plan || {};
  const targetDurationSec = Number(rp.targetDurationSec ?? rp.target_duration_sec ?? manifest?.target_duration_sec ?? 0);
  if (Array.isArray(manifest?.timeline_segments) && manifest.timeline_segments.length > 0 && targetDurationSec > 0) {
    runtimeCheck = computePlannedRuntime(manifest.timeline_segments, {
      targetDurationSec,
      tolerancePct: Number(rp.tolerancePct ?? rp.tolerance_pct ?? 0.03),
    });
    if (!runtimeCheck.ok) {
      addReason('RUNTIME_OUT_OF_TOLERANCE');
      addFC('FC_RUNTIME_MISMATCH');
      blockingErrors.push(`[Pack 6 - Runtime] Planned ${runtimeCheck.planned_sec}s vs target ${runtimeCheck.target_sec}s exceeds tolerance`);
    }
  } else {
    const expectedShots = Number(rp.expectedShots ?? rp.expected_shots ?? 0);
    const effectiveClip = Number(rp.effectiveClipSec ?? rp.effective_clip_sec ?? 7.35);
    if (targetDurationSec <= 0 || expectedShots <= 0 || expectedShots * effectiveClip < targetDurationSec * 0.90) {
      addReason('INVALID_RUNTIME_PLAN');
      addFC('FC_RUNTIME_MISMATCH');
      blockingErrors.push(`[Pack 6 - Runtime] Invalid runtimePlan: target=${targetDurationSec}s, expectedShots=${expectedShots}, effectiveClipSec=${effectiveClip}s`);
    } else {
      runtimeCheck = {
        ok: true,
        verdict: 'PASS',
        planned_sec: Number((expectedShots * effectiveClip).toFixed(2)),
        target_sec: targetDurationSec,
      };
    }
  }

  // -------------------------------------------------------------------------
  // GATE #2 CRYPTOGRAPHIC APPROVAL CHECK (SOP V3 T04)
  // lockStatus === 'LOCKED' alone is NEVER sufficient!
  // -------------------------------------------------------------------------
  const effectiveApproval = approvalRecord || cfg.approval || null;
  const approvalCheck = {
    lock_status: cfg.lockStatus || cfg.lock_status || 'DRAFT',
    has_approval_record: Boolean(effectiveApproval),
    hash_matched: false,
    valid: false,
    errors: [],
  };

  if (approvalCheck.lock_status !== 'LOCKED') {
    addReason('PREPROD_NOT_LOCKED');
    addFC('FC_MISSING_EVIDENCE');
    approvalCheck.errors.push(`lockStatus is "${approvalCheck.lock_status}" (must be "LOCKED")`);
    blockingErrors.push(`[Gate #2] lockStatus is "${approvalCheck.lock_status}", expected "LOCKED"`);
  }

  if (!effectiveApproval || typeof effectiveApproval !== 'object') {
    addReason('MISSING_APPROVAL_RECORD');
    addFC('FC_MISSING_EVIDENCE');
    approvalCheck.errors.push('lockStatus=LOCKED without cryptographic Approval record is rejected (SOP V3 T04)');
    blockingErrors.push('[Gate #2] Missing cryptographic Approval record bound to manifest_hash (T04)');
  } else {
    const hashMatches = effectiveApproval.manifest_hash === manifestHash || effectiveApproval.manifest_hash === lockOnlyHash;
    approvalCheck.hash_matched = hashMatches;
    if (!hashMatches) {
      addReason('APPROVAL_MANIFEST_HASH_MISMATCH');
      addFC('FC_MISSING_EVIDENCE');
      approvalCheck.errors.push(`approvalRecord.manifest_hash (${effectiveApproval.manifest_hash}) != computed (${manifestHash})`);
      blockingErrors.push('[Gate #2] Approval manifest_hash mismatch (input changed or forged lock)');
    }

    const expectedHash = hashMatches ? effectiveApproval.manifest_hash : manifestHash;
    const appVal = validateContract('Approval', effectiveApproval, {
      now: checkedAt,
      expectedManifestHash: expectedHash,
      requireApproved: true,
    });
    if (!appVal.ok) {
      for (const err of appVal.errors) {
        approvalCheck.errors.push(err);
        if (err.includes('APPROVAL_EXPIRED')) addReason('APPROVAL_EXPIRED');
        else if (err.includes('manifest_hash')) addReason('APPROVAL_MANIFEST_HASH_MISMATCH');
        else addReason('INVALID_APPROVAL_RECORD');
      }
      addFC('FC_MISSING_EVIDENCE');
      blockingErrors.push(`[Gate #2] Approval invalid: ${appVal.errors.join('; ')}`);
    } else if (hashMatches && approvalCheck.lock_status === 'LOCKED') {
      approvalCheck.valid = true;
      evidenceRefs.push(`approval:${effectiveApproval.approval_id}`);
    }
  }

  // -------------------------------------------------------------------------
  // FINAL FAIL-CLOSED VERDICT
  // Decode corruption (T02) -> FAIL; Missing packs / start_frames / approval / rights (T01/T03/T04) -> BLOCKED
  // -------------------------------------------------------------------------
  let verdict = 'PASS';
  if (decodeErrors.length > 0 && blockingErrors.length === 0) {
    verdict = 'FAIL';
  } else if (blockingErrors.length > 0) {
    verdict = 'BLOCKED';
  } else if (reviewWarnings.length > 0) {
    verdict = 'REVIEW';
  }

  if (verdict === 'PASS' && reasonCodes.length === 0) {
    reasonCodes.push('PREPROD_SEMANTIC_LOCK_VERIFIED');
  }

  return {
    gate_id: 'GATE_C_PREPROD',
    stage: 'STAGE_03_G2',
    verdict,
    ok: verdict === 'PASS',
    reason_codes: reasonCodes,
    failure_classes: failureClasses,
    evidence_refs: evidenceRefs,
    reviewer,
    timestamp: checkedAt.toISOString(),
    manifest_hash: manifestHash,
    policy_version: policyVersion,
    details: {
      packs: {
        pack1_characters: pack1Summary,
        pack2_backgrounds: pack2Summary,
        pack3_props: { valid: pack3Res.valid.length, failed: pack3Res.failed.length },
        pack4_lookdev: { valid: pack4Res.valid.length, failed: pack4Res.failed.length },
        pack5_keyframes: {
          valid: pack5Res.valid.length,
          failed: pack5Res.failed.length,
          missing_start_frame_shots: missingStartFrameShots,
        },
        pack6_audio_rights_runtime: {
          voice_cast_locked: Boolean(audioBible.voiceCastLocked || audioBible.voice_cast_locked),
          music_motif_locked: Boolean(audioBible.musicMotifLocked || audioBible.music_motif_locked),
          rights_checked: rightsResults.length,
          runtime_check: runtimeCheck,
        },
      },
      decoded_images: decodedImages,
      approval_check: approvalCheck,
      errors: blockingErrors,
      decode_errors: decodeErrors,
      warnings: reviewWarnings,
    },
  };
}
