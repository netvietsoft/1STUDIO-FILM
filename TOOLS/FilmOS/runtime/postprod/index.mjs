/**
 * FilmOS SOP V3.0 — Fail-Closed Post-Production Assembly Gate (GATE_G_ASSEMBLY_READY / STAGE_07_G6)
 * Enforces:
 * - Zero missing required shots (T11, FC_STORY_BEAT_MISSING)
 * - Valid non-corrupt generation log matching project_id & batch_id (T12, FC_MISSING_EVIDENCE)
 * - Exact APPROVED selected_take_id enforcement — NEVER chooses largest file by byte size (T13)
 * - Stray file isolation in clips/ (T14)
 * - Draft take exclusion from master timelines (T10)
 * - Runtime math tolerance verification (T24, FC_RUNTIME_MISMATCH)
 * - Real disk SHA-256 verification against both selected take AND generation log (T25, FC_WRONG_TAKE)
 * - Optional fail-closed ffprobe full stream verification when probeMedia: true
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { computeSha256File, computeSha256Json, SHA256_RE } from '../contracts/validator.mjs';
import { computePlannedRuntime } from '../gates/runtime-math.mjs';

const LOG_SUCCESS_STATUSES = new Set(['success', 'succeeded', 'completed', 'rendered', 'ok', 'sent']);

/**
 * Fail-closed ffprobe media stream check (no hardcoded OS paths).
 */
export function probeMediaFile(filePath, { ffprobePath = null, timeoutMs = 15000 } = {}) {
  const bin = ffprobePath || process.env.FFPROBE_PATH || 'ffprobe';
  try {
    const out = execFileSync(
      bin,
      [
        '-v', 'error',
        '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,sample_rate',
        '-of', 'json',
        path.resolve(filePath),
      ],
      { encoding: 'utf8', windowsHide: true, timeout: timeoutMs }
    );
    const parsed = JSON.parse(out);
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const video = streams.find((s) => s.codec_type === 'video');
    const audio = streams.find((s) => s.codec_type === 'audio');
    const durationSec = Number(parsed.format?.duration || 0);
    if (!video || !Number.isFinite(durationSec) || durationSec <= 0) {
      return {
        ok: false,
        error: 'INVALID_VIDEO_STREAM',
        detail: `No valid video stream or duration<=0 (${durationSec})`,
      };
    }
    return {
      ok: true,
      duration_sec: Number(durationSec.toFixed(3)),
      width: video.width || 0,
      height: video.height || 0,
      fps: video.r_frame_rate || null,
      pix_fmt: video.pix_fmt || null,
      has_audio: Boolean(audio),
      sample_rate: audio ? Number(audio.sample_rate || 0) : 0,
    };
  } catch (err) {
    return {
      ok: false,
      error: 'FFPROBE_EXEC_FAILED',
      detail: err.message,
    };
  }
}

function loadGenerationLog(generationLog) {
  if (generationLog === null || generationLog === undefined) {
    return { ok: false, error: 'Generation log is missing (null/undefined)' };
  }
  if (typeof generationLog === 'string') {
    const abs = path.resolve(generationLog);
    if (!fs.existsSync(abs)) {
      return { ok: false, error: `Generation log file not found: ${abs}` };
    }
    try {
      const raw = fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '');
      if (!raw.trim()) return { ok: false, error: `Generation log file is empty: ${abs}` };
      const parsed = JSON.parse(raw);
      return { ok: true, data: parsed, source: abs };
    } catch (err) {
      return { ok: false, error: `Generation log JSON corrupt: ${err.message}` };
    }
  }
  if (typeof generationLog === 'object') {
    return { ok: true, data: generationLog, source: 'in_memory_log' };
  }
  return { ok: false, error: 'Unsupported generationLog type' };
}

function extractLogEntries(logData) {
  if (Array.isArray(logData)) return logData;
  if (Array.isArray(logData.entries)) return logData.entries;
  if (Array.isArray(logData.jobs)) return logData.jobs;
  if (Array.isArray(logData.items)) return logData.items;
  if (Array.isArray(logData.records)) return logData.records;
  if (Array.isArray(logData.batches)) {
    const out = [];
    for (const batch of logData.batches) {
      const batchId = batch?.queue?.batchId || batch?.batch_id || batch?.batchName || null;
      const items = Array.isArray(batch?.queue?.items) ? batch.queue.items : (Array.isArray(batch?.items) ? batch.items : []);
      for (const it of items) {
        out.push({ batch_id: batchId, ...it });
      }
    }
    return out;
  }
  return [];
}

function indexTakes(selectedTakes) {
  const byTakeId = new Map();
  const byShotId = new Map();

  const addTake = (take, fallbackShotKey = null) => {
    if (!take || typeof take !== 'object') return;
    const shotKey = take.shot_id || take.legacy_alias || take.label || fallbackShotKey;
    if (take.take_id) {
      byTakeId.set(take.take_id, take);
    }
    if (shotKey) {
      if (!byShotId.has(shotKey)) byShotId.set(shotKey, []);
      byShotId.get(shotKey).push(take);
    }
    if (take.legacy_alias && take.legacy_alias !== shotKey) {
      if (!byShotId.has(take.legacy_alias)) byShotId.set(take.legacy_alias, []);
      byShotId.get(take.legacy_alias).push(take);
    }
  };

  if (Array.isArray(selectedTakes)) {
    for (const t of selectedTakes) addTake(t);
  } else if (selectedTakes && typeof selectedTakes === 'object') {
    if (Array.isArray(selectedTakes.takes)) {
      for (const t of selectedTakes.takes) addTake(t);
    } else {
      for (const [k, v] of Object.entries(selectedTakes)) {
        if (Array.isArray(v)) {
          for (const t of v) addTake(t, k);
        } else if (v && typeof v === 'object') {
          addTake(v, k);
        }
      }
    }
  }

  return { byTakeId, byShotId };
}

function normalizeTakeStatus(take) {
  return String(take?.state || take?.status || '').toUpperCase();
}

function resolveClipPath(projectDir, rawPath) {
  if (!rawPath) return null;
  if (path.isAbsolute(rawPath)) return path.resolve(rawPath);
  if (projectDir) return path.resolve(projectDir, rawPath);
  return path.resolve(rawPath);
}

/**
 * Fail-closed Post-Production Assembly Gate (SOP V3 Stage 07 / Gate G).
 */
export function verifyPostprodAssemblyGate({
  projectDir = null,
  timelineManifest = null,
  selectedTakes = null,
  generationLog = null,
  probeMedia = false,
  ffprobePath = null,
  expectedProjectId = null,
  expectedBatchId = null,
  tolerancePct = 0.03,
  now = new Date(),
  policyVersion = '3.0.0',
  reviewer = 'GATE_G_POSTPROD_ENGINE',
} = {}) {
  const checkedAt = new Date(now);
  const absProjectDir = projectDir ? path.resolve(projectDir) : null;
  const reasonCodes = [];
  const failureClasses = [];
  const evidenceRefs = [];
  const errors = [];
  const missingShots = [];
  const assembledClips = [];
  const hashMismatches = [];
  const probeResults = [];

  const addReason = (code) => {
    if (code && !reasonCodes.includes(code)) reasonCodes.push(code);
  };
  const addFC = (fc) => {
    if (fc && !failureClasses.includes(fc)) failureClasses.push(fc);
  };

  const manifestHash = computeSha256Json({
    timelineManifest: timelineManifest || null,
    expectedProjectId: expectedProjectId || timelineManifest?.project_id || null,
    expectedBatchId: expectedBatchId || timelineManifest?.batch_id || null,
  });

  // 1. Timeline manifest required
  const timelineShots = Array.isArray(timelineManifest?.shots)
    ? timelineManifest.shots
    : (Array.isArray(timelineManifest?.segments) ? timelineManifest.segments : []);

  if (!timelineManifest || typeof timelineManifest !== 'object' || timelineShots.length === 0) {
    addReason('MISSING_TIMELINE_MANIFEST');
    addFC('FC_MISSING_EVIDENCE');
    errors.push('timelineManifest is missing or declares 0 required shots');
    return {
      gate_id: 'GATE_G_ASSEMBLY_READY',
      stage: 'STAGE_07_G6',
      verdict: 'BLOCKED',
      ok: false,
      reason_codes: reasonCodes,
      failure_classes: failureClasses,
      missing_shots: missingShots,
      assembled_clips: assembledClips,
      ignored_stray_files: [],
      hash_mismatches: hashMismatches,
      runtime_check: null,
      evidence_refs: evidenceRefs,
      reviewer,
      timestamp: checkedAt.toISOString(),
      manifest_hash: manifestHash,
      policy_version: policyVersion,
      errors,
    };
  }

  const targetProjectId = expectedProjectId || timelineManifest.project_id || null;
  const targetBatchId = expectedBatchId || timelineManifest.batch_id || null;
  const timelinePurpose = String(timelineManifest.purpose || 'master').toLowerCase();

  // 2. Generation log required & verified against project_id / batch_id (T12)
  const loadedLog = loadGenerationLog(generationLog);
  let logEntries = [];
  if (!loadedLog.ok) {
    addReason('MISSING_OR_CORRUPT_GENERATION_LOG');
    addFC('FC_MISSING_EVIDENCE');
    errors.push(loadedLog.error);
  } else {
    const logData = loadedLog.data;
    if (loadedLog.source) evidenceRefs.push(`generation_log:${path.basename(loadedLog.source)}`);
    const logProjectId = logData.project_id || logData.projectId || null;
    const logBatchId = logData.batch_id || logData.batchId || null;

    if (targetProjectId && logProjectId !== targetProjectId) {
      addReason('GENERATION_LOG_PROJECT_MISMATCH');
      addFC('FC_MISSING_EVIDENCE');
      errors.push(`Generation log project_id (${logProjectId}) does not match expected (${targetProjectId})`);
    }
    if (targetBatchId && logBatchId !== targetBatchId) {
      addReason('GENERATION_LOG_BATCH_MISMATCH');
      addFC('FC_MISSING_EVIDENCE');
      errors.push(`Generation log batch_id (${logBatchId}) does not match expected (${targetBatchId})`);
    }
    logEntries = extractLogEntries(logData);
    if (logEntries.length === 0) {
      addReason('EMPTY_GENERATION_LOG');
      addFC('FC_MISSING_EVIDENCE');
      errors.push('Generation log contains 0 entries');
    }
  }

  // 3. Index selected takes & enforce exact selected_take_id (NEVER largest file by byte size — T13!)
  const { byTakeId, byShotId } = indexTakes(selectedTakes);
  const assembledResolvedPaths = new Set();
  const runtimeSegments = [];

  for (const shotItem of timelineShots) {
    const shotId = typeof shotItem === 'string'
      ? shotItem
      : (shotItem.shot_id || shotItem.id || shotItem.label || shotItem.legacy_alias);
    const legacyAlias = typeof shotItem === 'object' ? (shotItem.legacy_alias || shotItem.label || null) : null;
    const explicitTakeId = typeof shotItem === 'object' ? (shotItem.selected_take_id || null) : null;

    let chosenTake = null;

    if (explicitTakeId) {
      chosenTake = byTakeId.get(explicitTakeId) || null;
      if (!chosenTake) {
        // Also search candidates under shotId
        const candidates = [
          ...(byShotId.get(shotId) || []),
          ...(legacyAlias && legacyAlias !== shotId ? (byShotId.get(legacyAlias) || []) : []),
        ];
        chosenTake = candidates.find((t) => t.take_id === explicitTakeId) || null;
      }
      if (!chosenTake) {
        missingShots.push(shotId);
        addReason('SELECTED_TAKE_NOT_FOUND');
        addFC('FC_STORY_BEAT_MISSING');
        errors.push(`Shot "${shotId}" selected_take_id="${explicitTakeId}" not found in selectedTakes`);
        continue;
      }
      if (normalizeTakeStatus(chosenTake) !== 'APPROVED') {
        addReason('SELECTED_TAKE_NOT_APPROVED');
        addFC('FC_WRONG_TAKE');
        errors.push(`Shot "${shotId}" selected_take_id="${explicitTakeId}" has status="${normalizeTakeStatus(chosenTake)}" (must be APPROVED)`);
        continue;
      }
    } else {
      const candidates = [
        ...(byShotId.get(shotId) || []),
        ...(legacyAlias && legacyAlias !== shotId ? (byShotId.get(legacyAlias) || []) : []),
      ];
      // Deduplicate by object ref or take_id
      const uniqueCandidates = [];
      const seenTakeKeys = new Set();
      for (const c of candidates) {
        const key = c.take_id || JSON.stringify(c);
        if (!seenTakeKeys.has(key)) {
          seenTakeKeys.add(key);
          uniqueCandidates.push(c);
        }
      }

      if (uniqueCandidates.length === 0) {
        missingShots.push(shotId);
        addReason('MISSING_REQUIRED_SHOT');
        addFC('FC_STORY_BEAT_MISSING');
        errors.push(`Required shot "${shotId}" has no take record in selectedTakes`);
        continue;
      }

      // Strictly filter by APPROVED — NEVER sort or pick by byte size!
      const approvedCandidates = uniqueCandidates.filter((t) => normalizeTakeStatus(t) === 'APPROVED');
      if (approvedCandidates.length === 0) {
        addReason('NO_APPROVED_TAKE_FOR_SHOT');
        addFC('FC_WRONG_TAKE');
        errors.push(`Shot "${shotId}" has ${uniqueCandidates.length} take(s) but 0 APPROVED takes`);
        continue;
      }
      if (approvedCandidates.length > 1) {
        addReason('AMBIGUOUS_MULTIPLE_APPROVED_TAKES');
        addFC('FC_WRONG_TAKE');
        errors.push(`Shot "${shotId}" has ${approvedCandidates.length} APPROVED takes without explicit selected_take_id`);
        continue;
      }
      chosenTake = approvedCandidates[0];
    }

    // Draft exclusion in master pipeline (T10)
    const takePurpose = String(chosenTake.purpose || '').toLowerCase();
    if (timelinePurpose === 'master' && (takePurpose === 'draft' || chosenTake.is_draft === true)) {
      addReason('DRAFT_TAKE_FORBIDDEN_IN_MASTER');
      addFC('FC_WRONG_TAKE');
      errors.push(`Shot "${shotId}" take "${chosenTake.take_id}" is a DRAFT take and cannot enter a master timeline`);
      continue;
    }

    // Verify clip file exists on disk
    const rawClipPath = chosenTake.artifact_path || chosenTake.file_path || chosenTake.path || shotItem.artifact_path || shotItem.path;
    const clipAbsPath = resolveClipPath(absProjectDir, rawClipPath);
    if (!clipAbsPath || !fs.existsSync(clipAbsPath) || !fs.statSync(clipAbsPath).isFile()) {
      missingShots.push(shotId);
      addReason('MISSING_CLIP_ARTIFACT');
      addFC('FC_STORY_BEAT_MISSING');
      errors.push(`Shot "${shotId}" clip artifact missing on disk: ${rawClipPath || '(none)'}`);
      continue;
    }

    const fileBytes = fs.statSync(clipAbsPath).size;
    if (fileBytes === 0) {
      addReason('EMPTY_CLIP_ARTIFACT');
      addFC('FC_WRONG_TAKE');
      errors.push(`Shot "${shotId}" clip file is 0 bytes: ${clipAbsPath}`);
      continue;
    }

    // Compute real disk SHA-256 and enforce take + generationLog agreement (T25)
    const diskSha256 = computeSha256File(clipAbsPath);

    if (!SHA256_RE.test(String(chosenTake.output_sha256 || ''))) {
      addReason('MISSING_TAKE_SHA256');
      addFC('FC_MISSING_EVIDENCE');
      hashMismatches.push({
        shot_id: shotId,
        take_id: chosenTake.take_id,
        source: 'selected_take',
        expected: chosenTake.output_sha256 || null,
        actual_disk_sha256: diskSha256,
      });
      errors.push(`Shot "${shotId}" selected take "${chosenTake.take_id}" is missing a valid output_sha256`);
      continue;
    }

    if (chosenTake.output_sha256 !== diskSha256) {
      addReason('TAKE_ARTIFACT_HASH_MISMATCH');
      addFC('FC_WRONG_TAKE');
      hashMismatches.push({
        shot_id: shotId,
        take_id: chosenTake.take_id,
        source: 'selected_take',
        expected: chosenTake.output_sha256,
        actual_disk_sha256: diskSha256,
      });
      errors.push(`Shot "${shotId}" disk SHA-256 (${diskSha256}) != selected take output_sha256 (${chosenTake.output_sha256})`);
      continue;
    }

    // Reconcile against generationLog entry (T12 + T25)
    if (loadedLog.ok) {
      const logEntry = logEntries.find((e) => {
        if (!e) return false;
        if (chosenTake.take_id && e.take_id) {
          return e.take_id === chosenTake.take_id;
        }
        const entryShot = e.shot_id || e.label || e.shotLabel;
        return entryShot === shotId || (legacyAlias && entryShot === legacyAlias);
      });

      if (!logEntry) {
        addReason('SHOT_MISSING_FROM_GENERATION_LOG');
        addFC('FC_MISSING_EVIDENCE');
        errors.push(`Shot "${shotId}" (take "${chosenTake.take_id}") not found in generationLog`);
        continue;
      }

      if (targetProjectId && logEntry.project_id && logEntry.project_id !== targetProjectId) {
        addReason('GENERATION_LOG_PROJECT_MISMATCH');
        addFC('FC_MISSING_EVIDENCE');
        errors.push(`Generation log entry for "${shotId}" has project_id="${logEntry.project_id}" != "${targetProjectId}"`);
        continue;
      }

      if (targetBatchId && logEntry.batch_id && logEntry.batch_id !== targetBatchId) {
        addReason('GENERATION_LOG_BATCH_MISMATCH');
        addFC('FC_MISSING_EVIDENCE');
        errors.push(`Generation log entry for "${shotId}" has batch_id="${logEntry.batch_id}" != "${targetBatchId}"`);
        continue;
      }

      const entryStatus = String(logEntry.status || '').toLowerCase();
      if (!LOG_SUCCESS_STATUSES.has(entryStatus)) {
        addReason('GENERATION_LOG_ENTRY_NOT_SUCCESS');
        addFC('FC_WRONG_TAKE');
        errors.push(`Generation log entry for "${shotId}" has non-success status="${logEntry.status}"`);
        continue;
      }

      if (!SHA256_RE.test(String(logEntry.output_sha256 || '')) || logEntry.output_sha256 !== diskSha256) {
        addReason('GENERATION_LOG_HASH_MISMATCH');
        addFC('FC_WRONG_TAKE');
        hashMismatches.push({
          shot_id: shotId,
          take_id: chosenTake.take_id,
          source: 'generation_log',
          expected: logEntry.output_sha256 || null,
          actual_disk_sha256: diskSha256,
        });
        errors.push(
          `Generation log claims "${logEntry.status}" for "${shotId}" but output_sha256 (${logEntry.output_sha256 || 'missing'}) != disk SHA-256 (${diskSha256})`
        );
        continue;
      }
    }

    // Optional fail-closed ffprobe media stream verification
    let probed = null;
    if (probeMedia === true) {
      probed = probeMediaFile(clipAbsPath, { ffprobePath });
      probeResults.push({ shot_id: shotId, take_id: chosenTake.take_id, ...probed });
      if (!probed.ok) {
        addReason('MEDIA_PROBE_FAILED');
        addFC('FC_WRONG_TAKE');
        errors.push(`ffprobe verification failed for "${shotId}": ${probed.error} (${probed.detail})`);
        continue;
      }
    }

    const relClip = absProjectDir ? path.relative(absProjectDir, clipAbsPath).replace(/\\/g, '/') : clipAbsPath;
    assembledResolvedPaths.add(clipAbsPath);

    const usableDur = shotItem.usable_take_duration
      ?? shotItem.trimmedDurSec
      ?? chosenTake.usable_take_duration
      ?? chosenTake.duration_sec
      ?? probed?.duration_sec
      ?? null;
    const overlap = shotItem.video_overlap ?? shotItem.overlap_sec ?? 0;

    if (typeof usableDur === 'number' && usableDur > 0) {
      runtimeSegments.push({
        shot_id: shotId,
        usable_take_duration: usableDur,
        video_overlap: overlap,
        planned_addition: shotItem.planned_addition ?? 0,
      });
    }

    assembledClips.push({
      shot_id: shotId,
      take_id: chosenTake.take_id,
      path: relClip,
      bytes: fileBytes,
      output_sha256: diskSha256,
      usable_take_duration: usableDur,
      video_overlap: overlap,
      probe: probed,
    });
    evidenceRefs.push(`${relClip}#sha256:${diskSha256.slice(0, 12)}`);
  }

  // 4. Stray file isolation in clips/ (T14 — NEVER include stray files in assembled_clips!)
  const ignoredStrayFiles = [];
  if (absProjectDir) {
    const clipsDir = path.join(absProjectDir, 'clips');
    if (fs.existsSync(clipsDir) && fs.statSync(clipsDir).isDirectory()) {
      for (const ent of fs.readdirSync(clipsDir, { withFileTypes: true })) {
        if (!ent.isFile()) continue;
        const full = path.resolve(clipsDir, ent.name);
        if (!assembledResolvedPaths.has(full)) {
          ignoredStrayFiles.push(path.relative(absProjectDir, full).replace(/\\/g, '/'));
        }
      }
      ignoredStrayFiles.sort();
    }
  }

  // 5. Runtime math check against timelineManifest.target_duration_sec (T24)
  let runtimeCheck = null;
  const targetDur = Number(timelineManifest.target_duration_sec ?? timelineManifest.targetDurationSec ?? 0);
  if (targetDur > 0) {
    const segmentsForMath = runtimeSegments.length > 0
      ? runtimeSegments
      : timelineShots.filter((s) => typeof s === 'object' && (s.usable_take_duration || s.trimmedDurSec || s.duration_sec));
    runtimeCheck = computePlannedRuntime(segmentsForMath, {
      targetDurationSec: targetDur,
      tolerancePct: Number(timelineManifest.tolerance_pct ?? tolerancePct),
      plannedAdditionsSec: Number(timelineManifest.planned_additions_sec ?? 0),
    });
    if (!runtimeCheck.ok) {
      addReason('RUNTIME_OUT_OF_TOLERANCE');
      addFC('FC_RUNTIME_MISMATCH');
      errors.push(
        `Master runtime ${runtimeCheck.planned_sec}s deviates from target ${runtimeCheck.target_sec}s by ${(runtimeCheck.delta_pct * 100).toFixed(2)}% (tolerance ${(runtimeCheck.tolerance_pct * 100).toFixed(2)}%)`
      );
    }
  }

  const ok = errors.length === 0 && missingShots.length === 0 && hashMismatches.length === 0;
  const verdict = ok ? 'PASS' : 'BLOCKED';
  if (ok && reasonCodes.length === 0) {
    reasonCodes.push('POSTPROD_ASSEMBLY_VERIFIED');
  }

  return {
    gate_id: 'GATE_G_ASSEMBLY_READY',
    stage: 'STAGE_07_G6',
    verdict,
    ok,
    reason_codes: reasonCodes,
    failure_classes: failureClasses,
    expected_shots: timelineShots.length,
    assembled_count: assembledClips.length,
    missing_shots: missingShots,
    assembled_clips: assembledClips,
    ignored_stray_files: ignoredStrayFiles,
    hash_mismatches: hashMismatches,
    runtime_check: runtimeCheck,
    probe_results: probeResults,
    evidence_refs: evidenceRefs,
    reviewer,
    timestamp: checkedAt.toISOString(),
    manifest_hash: manifestHash,
    policy_version: policyVersion,
    errors,
  };
}
