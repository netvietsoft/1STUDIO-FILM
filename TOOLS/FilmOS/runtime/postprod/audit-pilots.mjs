/**
 * FilmOS SOP V3.0 — Real Pilot & Master Disk Auditor
 * Audits real workspace artifacts under PROJECTS/flow-pilot-ep01 and PROJECTS/bruno-ep01-full-3min
 * using the SOP V3.0 fail-closed engines (ZERO hardcoded drive paths!).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapShotListWithUniqueCheck } from '../contracts/id-mapper.mjs';
import { computeSha256File } from '../contracts/validator.mjs';
import { decodeImageFile } from '../asset_registry/image-decoder.mjs';
import { verifyPreprodSemanticGate } from '../gates/preprod-semantic.mjs';
import { computePlannedRuntime } from '../gates/runtime-math.mjs';
import { verifyPostprodAssemblyGate } from './index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resolves studio root without ever hardcoding a drive path.
 * Priority: explicit argument -> process.env.STUDIO_ROOT -> relative from TOOLS/FilmOS/runtime/postprod.
 */
export function resolveStudioRoot(studioRoot = null) {
  if (studioRoot) return path.resolve(studioRoot);
  if (process.env.STUDIO_ROOT) return path.resolve(process.env.STUDIO_ROOT);
  return path.resolve(__dirname, '..', '..', '..', '..');
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, error: 'FILE_NOT_FOUND', data: null };
  try {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return { ok: true, error: null, data: JSON.parse(raw) };
  } catch (err) {
    return { ok: false, error: `JSON_PARSE_ERROR: ${err.message}`, data: null };
  }
}

/**
 * Audits real PROJECTS/flow-pilot-ep01:
 * - Proves SOP V3.0 fail-closed gate BLOCKS the 7/10 pilot missing SHOT_003, SHOT_004, SHOT_009
 * - Flags the stale legacy post_production_report.json (`ok: true`, 51.5s vs ~80s planned)
 * - Isolates stray RAW_001..007.mp4 files in clips/
 */
export function auditPilotEp01(studioRoot = null) {
  const root = resolveStudioRoot(studioRoot);
  const projectDir = path.join(root, 'PROJECTS', 'flow-pilot-ep01');

  if (!fs.existsSync(projectDir)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      project: 'flow-pilot-ep01',
      error: `Project directory not found: ${projectDir}`,
    };
  }

  const scenesRes = readJsonSafe(path.join(projectDir, 'scenes_ep01.json'));
  const legacyReportRes = readJsonSafe(path.join(projectDir, 'output', 'post_production_report.json'));
  const queueLogPath = path.join(projectDir, 'flow_queue_log.json');
  const hasQueueLog = fs.existsSync(queueLogPath);

  const expectedCount = Array.isArray(scenesRes.data) ? scenesRes.data.length : 10;
  const expectedLabels = Array.from({ length: expectedCount }, (_, i) => `SHOT_${String(i + 1).padStart(3, '0')}`);
  const idMap = mapShotListWithUniqueCheck(expectedLabels, { episode: 1, sequence: 1, scene: 1, beat: 1 });

  const clipsDir = path.join(projectDir, 'clips');
  const presentShots = [];
  const missingOnDisk = [];
  const selectedTakes = [];

  for (const mapping of idMap.mappings) {
    const clipFile = path.join(clipsDir, `${mapping.legacy_alias}.mp4`);
    if (fs.existsSync(clipFile) && fs.statSync(clipFile).size > 0) {
      const sha = computeSha256File(clipFile);
      presentShots.push(mapping.legacy_alias);
      // Treat existing legacy disk clips as legacy-unverified takes to test missing shots + missing log + runtime
      selectedTakes.push({
        shot_id: mapping.canonical_id,
        legacy_alias: mapping.legacy_alias,
        take_id: `${mapping.canonical_id}_TK01`,
        state: 'APPROVED',
        purpose: 'master',
        artifact_path: `clips/${mapping.legacy_alias}.mp4`,
        output_sha256: sha,
        usable_take_duration: 7.63,
      });
    } else {
      missingOnDisk.push(mapping.legacy_alias);
    }
  }

  const plannedTargetSec = expectedCount * 8; // 10 shots * 8s = 80s planned
  const timelineManifest = {
    timeline_id: 'TL_FLOW_PILOT_EP01',
    project_id: 'PRJ_FLOW_PILOT_EP01',
    batch_id: 'PILOT_EP01_LEGACY',
    purpose: 'master',
    target_duration_sec: plannedTargetSec,
    tolerance_pct: 0.03,
    shots: idMap.mappings.map((m, idx) => ({
      shot_id: m.canonical_id,
      legacy_alias: m.legacy_alias,
      edit_order: idx + 1,
      usable_take_duration: 7.63,
      video_overlap: idx === 0 ? 0 : 0.25,
    })),
  };

  const v3Gate = verifyPostprodAssemblyGate({
    projectDir,
    timelineManifest,
    selectedTakes,
    generationLog: hasQueueLog ? queueLogPath : null,
    expectedProjectId: 'PRJ_FLOW_PILOT_EP01',
    expectedBatchId: 'PILOT_EP01_LEGACY',
    tolerancePct: 0.03,
  });

  const legacyReport = legacyReportRes.data;
  const legacyReportFalselyOk = Boolean(
    legacyReport
    && legacyReport.ok === true
    && (Array.isArray(legacyReport.clipsUsed) ? legacyReport.clipsUsed.length < expectedCount : true)
  );

  return {
    project: 'flow-pilot-ep01',
    project_dir_relative: path.relative(root, projectDir).replace(/\\/g, '/'),
    expected_shots: expectedCount,
    present_shots: presentShots,
    missing_shots: missingOnDisk,
    has_generation_log: hasQueueLog,
    legacy_report: {
      exists: legacyReportRes.ok,
      reported_ok: legacyReport?.ok ?? null,
      reported_clips_used: legacyReport?.clipsUsed?.length ?? 0,
      reported_duration_sec: legacyReport?.masterMetadata?.durationSec ?? null,
      planned_target_sec: plannedTargetSec,
      stale_false_pass_flagged: legacyReportFalselyOk,
    },
    v3_gate_verdict: v3Gate.verdict,
    v3_gate_blocked_as_expected: v3Gate.verdict === 'BLOCKED',
    v3_gate_reason_codes: v3Gate.reason_codes,
    v3_gate_failure_classes: v3Gate.failure_classes,
    ignored_stray_files: v3Gate.ignored_stray_files,
    v3_gate_result: v3Gate,
  };
}

/**
 * Audits real PROJECTS/bruno-ep01-full-3min (V2 Master):
 * - Runs real binary image decode across all 6 Pre-Prod asset packs
 * - Verifies 25/25 V2 shots on disk + SHA-256 + V2 master metadata
 * - Honestly reports what PASSES vs what V3 governance records remain PENDING
 */
export function auditBrunoV2Master(studioRoot = null) {
  const root = resolveStudioRoot(studioRoot);
  const projectDir = path.join(root, 'PROJECTS', 'bruno-ep01-full-3min');
  const v2Dir = path.join(projectDir, 'v2_master');

  if (!fs.existsSync(projectDir)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      project: 'bruno-ep01-full-3min',
      error: `Project directory not found: ${projectDir}`,
    };
  }

  // 1. Audit 6 Pre-Prod asset packs with real binary image decoder (NO fake-approval injection!)
  const preprodGate = verifyPreprodSemanticGate({
    projectDir,
    allowSmallFixture: false,
  });

  const decodedImages = preprodGate.details?.decoded_images || [];
  const validImageCount = decodedImages.filter((d) => d.ok).length;
  const failedImageCount = decodedImages.filter((d) => !d.ok).length;

  // 2. Audit 25/25 V2 shots
  const scenesV2Res = readJsonSafe(path.join(v2Dir, 'scenes_ep01_v2_25shots.json'));
  const scenesList = Array.isArray(scenesV2Res.data?.scenes) ? scenesV2Res.data.scenes : [];
  const expectedShotCount = scenesList.length || 25;
  const expectedLabels = Array.from({ length: expectedShotCount }, (_, i) => `SHOT_${String(i + 1).padStart(3, '0')}`);
  const idMap = mapShotListWithUniqueCheck(expectedLabels, { episode: 1, sequence: 1, scene: 1, beat: 1 });

  const v2ClipsDir = path.join(v2Dir, 'clips');
  const clipsVerified = [];
  const missingV2Shots = [];
  for (const mapping of idMap.mappings) {
    const clipPath = path.join(v2ClipsDir, `${mapping.legacy_alias}.mp4`);
    if (fs.existsSync(clipPath) && fs.statSync(clipPath).size > 50_000) {
      clipsVerified.push({
        legacy_alias: mapping.legacy_alias,
        canonical_id: mapping.canonical_id,
        bytes: fs.statSync(clipPath).size,
        sha256: computeSha256File(clipPath),
      });
    } else {
      missingV2Shots.push(mapping.legacy_alias);
    }
  }

  // 3. Check V2 master report & runtime math
  const v2ReportRes = readJsonSafe(path.join(v2Dir, 'output', 'v2_post_production_report.json'));
  const v2QueueLogRes = readJsonSafe(path.join(v2Dir, 'flow_queue_log.json'));
  const preprodLockRes = readJsonSafe(path.join(projectDir, 'preprod_lock.json'));
  const masterPath = path.join(v2Dir, 'output', 'BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4');
  const masterExists = fs.existsSync(masterPath);
  const masterSha256 = masterExists ? computeSha256File(masterPath) : null;

  const targetDurSec = Number(preprodLockRes.data?.runtimePlan?.targetDurationSec || 180);
  const actualMasterDurSec = Number(v2ReportRes.data?.masterMetadata?.durationSec || 0);
  const runtimeDeltaPct = targetDurSec > 0 && actualMasterDurSec > 0
    ? Number((Math.abs(actualMasterDurSec - targetDurSec) / targetDurSec).toFixed(4))
    : null;

  // Check if queue log entries carry V3 output_sha256 & take_id bindings
  const v2LogBatches = Array.isArray(v2QueueLogRes.data?.batches) ? v2QueueLogRes.data.batches : [];
  const logHasSha256Bindings = v2LogBatches.some((b) =>
    Array.isArray(b?.queue?.items) && b.queue.items.some((it) => Boolean(it?.output_sha256))
  );

  // Check QC contact sheet real image decode
  const qcBoardPath = path.join(v2Dir, 'output', 'QC_V2_MASTER_3MIN_12FRAMES.jpg');
  const qcBoardDecode = fs.existsSync(qcBoardPath) ? decodeImageFile(qcBoardPath) : null;

  // Honest separation of verified physical passes vs pending V3 governance records
  const verifiedPasses = [];
  const pendingV3Governance = [];

  if (validImageCount > 0 && failedImageCount === 0) {
    verifiedPasses.push(`All ${validImageCount}/${decodedImages.length} Pre-Prod 6-Pack images decoded cleanly as real binary images (0 fake/corrupt files)`);
  }
  if (missingV2Shots.length === 0 && clipsVerified.length === expectedShotCount) {
    verifiedPasses.push(`All ${clipsVerified.length}/${expectedShotCount} V2 shot clips present on disk (>50KB each) and SHA-256 hashed`);
  }
  if (masterExists && v2ReportRes.data?.masterMetadata?.fullStreamDecodeOk === true) {
    verifiedPasses.push(
      `V2 master MP4 exists (sha256:${masterSha256.slice(0, 12)}), fullStreamDecodeOk=true, ${actualMasterDurSec}s, ${v2ReportRes.data.masterMetadata.loudnessIntegratedLUFS} LUFS / ${v2ReportRes.data.masterMetadata.loudnessTruePeakDBTP} dBTP`
    );
  }
  if (qcBoardDecode?.ok) {
    verifiedPasses.push(`QC 12-frame contact sheet decoded cleanly (${qcBoardDecode.width}x${qcBoardDecode.height} ${qcBoardDecode.format})`);
  }

  // Pending V3 governance items (reported honestly — NO fake PASS!)
  if (!preprodGate.details?.approval_check?.valid) {
    pendingV3Governance.push('GATE_C_PREPROD cryptographic Approval record missing (preprod_lock.json uses legacy lockStatus=LOCKED without manifest_hash + expires_at)');
  }
  if (!logHasSha256Bindings) {
    pendingV3Governance.push('v2_master/flow_queue_log.json lacks per-take take_id and output_sha256 bindings required for V3 T25 hash reconciliation');
  }
  if (!fs.existsSync(path.join(v2Dir, 'selected_takes.json'))) {
    pendingV3Governance.push('selected_takes.json (explicit APPROVED selected_take_id registry) not yet generated for V2 master');
  }
  if (!fs.existsSync(path.join(projectDir, 'rights_register.jsonl')) && !fs.existsSync(path.join(projectDir, 'rights_ledger.json'))) {
    pendingV3Governance.push('7-layer Commercial RightsRecord ledger & ReleaseManifest (Gate I) not yet created');
  }
  if (runtimeDeltaPct !== null && runtimeDeltaPct > 0.03) {
    pendingV3Governance.push(`Runtime ${actualMasterDurSec}s vs target ${targetDurSec}s (+${(runtimeDeltaPct * 100).toFixed(2)}%) exceeds default 3% tolerance without approved runtime revision`);
  }
  const keyframeCount = preprodGate.details?.packs?.pack5_keyframes?.valid || 0;
  if (keyframeCount < expectedShotCount) {
    pendingV3Governance.push(`Pack 5 has ${keyframeCount} act-anchor keyframes; per-shot start_frame bindings for all ${expectedShotCount} I2V shots require V3 ShotManifestV3 mapping`);
  }

  // Also check V2 planned runtime from v2_post_production_report clipsUsed
  let v2ClipsMath = null;
  if (Array.isArray(v2ReportRes.data?.clipsUsed) && v2ReportRes.data.clipsUsed.length > 0) {
    v2ClipsMath = computePlannedRuntime(
      v2ReportRes.data.clipsUsed.map((c) => ({ usable_take_duration: c.trimmedDurSec, video_overlap: 0 })),
      { targetDurationSec: targetDurSec, tolerancePct: 0.03 }
    );
  }

  return {
    project: 'bruno-ep01-full-3min',
    project_dir_relative: path.relative(root, projectDir).replace(/\\/g, '/'),
    preprod_6pack_audit: {
      total_images_scanned: decodedImages.length,
      valid_real_images: validImageCount,
      failed_images: failedImageCount,
      strict_v3_gate_verdict: preprodGate.verdict,
      strict_v3_reason_codes: preprodGate.reason_codes,
    },
    v2_shots_audit: {
      expected_shots: expectedShotCount,
      present_on_disk: clipsVerified.length,
      missing_shots: missingV2Shots,
      queue_log_exists: v2QueueLogRes.ok,
      queue_log_has_v3_sha256_bindings: logHasSha256Bindings,
    },
    v2_master_audit: {
      master_exists: masterExists,
      master_sha256: masterSha256,
      duration_sec: actualMasterDurSec,
      target_duration_sec: targetDurSec,
      runtime_delta_pct: runtimeDeltaPct,
      v2_clips_sum_math: v2ClipsMath,
      loudness_lufs: v2ReportRes.data?.masterMetadata?.loudnessIntegratedLUFS ?? null,
      true_peak_dbtp: v2ReportRes.data?.masterMetadata?.loudnessTruePeakDBTP ?? null,
      full_stream_decode_ok: v2ReportRes.data?.masterMetadata?.fullStreamDecodeOk ?? null,
      qc_board_decoded: qcBoardDecode ? { ok: qcBoardDecode.ok, width: qcBoardDecode.width, height: qcBoardDecode.height, format: qcBoardDecode.format } : null,
    },
    verified_passes: verifiedPasses,
    pending_v3_governance: pendingV3Governance,
    strict_v3_release_verdict: pendingV3Governance.length === 0 ? 'PASS' : 'BLOCKED',
  };
}

// Allow direct CLI execution for quick smoke verification
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const rootArg = process.argv[2] || null;
  const ep01 = auditPilotEp01(rootArg);
  const bruno = auditBrunoV2Master(rootArg);
  console.log(JSON.stringify({
    studio_root_resolved: path.basename(resolveStudioRoot(rootArg)),
    flow_pilot_ep01: {
      expected_shots: ep01.expected_shots,
      present_shots: ep01.present_shots,
      missing_shots: ep01.missing_shots,
      legacy_report_stale_false_pass: ep01.legacy_report?.stale_false_pass_flagged,
      v3_gate_verdict: ep01.v3_gate_verdict,
      v3_gate_reason_codes: ep01.v3_gate_reason_codes,
      ignored_stray_files: ep01.ignored_stray_files,
    },
    bruno_v2_master: {
      preprod_6pack_audit: bruno.preprod_6pack_audit,
      v2_shots_audit: bruno.v2_shots_audit,
      v2_master_audit: {
        master_exists: bruno.v2_master_audit?.master_exists,
        master_sha256_prefix: bruno.v2_master_audit?.master_sha256?.slice(0, 12),
        duration_sec: bruno.v2_master_audit?.duration_sec,
        target_duration_sec: bruno.v2_master_audit?.target_duration_sec,
        runtime_delta_pct: bruno.v2_master_audit?.runtime_delta_pct,
        qc_board_decoded: bruno.v2_master_audit?.qc_board_decoded,
      },
      verified_passes: bruno.verified_passes,
      pending_v3_governance: bruno.pending_v3_governance,
      strict_v3_release_verdict: bruno.strict_v3_release_verdict,
    },
  }, null, 2));
}
