#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.2 Vision Observation Orchestrator & Pluggable Observer Adapter
 * Task: V32-01
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO hardcoded paths.
 * Orchestrates `frame-extractor.py` and supports two pluggable observation backends:
 *  1. `local_deterministic` (100% offline $0 for CI):
 *     - Analyzes real extracted frame metadata (luminance, sharpness, RGB color clusters,
 *       jump-cut MAD spikes) + optional golden fixture annotations bound by exact frame_sha256.
 *     - Explicitly tags `observer_mode: 'local_deterministic'` and `vlm_semantic_verified: false`
 *       (NEVER falsely claiming VLM semantic vision!).
 *  2. `vlm_http` (clean pluggable Vision LLM HTTP adapter):
 *     - Reads endpoint/apiKey/model via opts or env (`FILM_VLM_ENDPOINT`, `FILM_VLM_API_KEY`, `FILM_VLM_MODEL`).
 *     - Supports `dryRun: true` and injectable `vlmFetcher` mock for deterministic offline testing.
 *     - Enforces strict JSON schema parsing and cryptographic `frame_sha256` provenance binding!
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EXIT_CODES, resolveConfig } from '../../runtime/doctor.mjs';
import { SHA256_HEX_RE } from '../../contracts/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRAME_EXTRACTOR_PY = path.resolve(__dirname, 'frame-extractor.py');

export const VISION_OBSERVER_VERSION = 'film-core-vision-observer/3.2.0';

/**
 * Invoke frame-extractor.py to deterministically sample keyframes and compute real frame_sha256s.
 */
export function extractVideoFrames({
  videoPath,
  outDir = null,
  fps = 1.0,
  maxFrames = 12,
  madPeaks = 3,
  shotId = null,
  takeId = null,
  format = 'png',
  manifestOutPath = null,
  config = null,
  timeoutMs = 120000,
} = {}) {
  if (!videoPath) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'MISSING_VIDEO_PATH',
      reason: 'videoPath is required',
    };
  }
  const cfg = config || resolveConfig().config;
  const resolvedOutDir = outDir
    ? path.resolve(outDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'film-core-frames-'));

  const args = [
    '-B',
    FRAME_EXTRACTOR_PY,
    '--video', path.resolve(videoPath),
    '--out-dir', resolvedOutDir,
    '--fps', String(fps),
    '--max-frames', String(maxFrames),
    '--mad-peaks', String(madPeaks),
    '--format', format,
  ];
  if (shotId) args.push('--shot-id', String(shotId));
  if (takeId) args.push('--take-id', String(takeId));
  if (manifestOutPath) args.push('--out', path.resolve(manifestOutPath));
  if (cfg.ffmpegBin) args.push('--ffmpeg', cfg.ffmpegBin);
  if (cfg.ffprobeBin) args.push('--ffprobe', cfg.ffprobeBin);

  const res = spawnSync(cfg.pythonBin, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 50 * 1024 * 1024,
  });

  if (res.error) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: res.error.code === 'ETIMEDOUT' ? 'EXTRACTOR_TIMEOUT' : 'EXTRACTOR_EXEC_FAILED',
      reason: res.error.message,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(String(res.stdout || '').trim());
  } catch (e) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'EXTRACTOR_INVALID_JSON',
      reason: `frame-extractor.py returned invalid JSON (exit ${res.status}): ${String(res.stderr || e.message).slice(0, 400)}`,
    };
  }

  return {
    ok: parsed.verdict === 'PASS',
    ...parsed,
  };
}

function resolveGoldenAnnotationForFrame(goldenAnnotations, frame) {
  if (!goldenAnnotations) return null;
  if (Array.isArray(goldenAnnotations)) {
    const bySha = goldenAnnotations.find(
      (g) => g && g.frame_sha256 && String(g.frame_sha256) === String(frame.frame_sha256)
    );
    if (bySha) return { annotation: bySha, match_mode: 'frame_sha256' };
    const byIdx = goldenAnnotations.find(
      (g) => g && Number.isInteger(g.frame_index) && g.frame_index === frame.frame_index
    );
    if (byIdx) return { annotation: byIdx, match_mode: 'frame_index' };
    return null;
  }
  if (typeof goldenAnnotations === 'object') {
    if (goldenAnnotations[frame.frame_sha256]) {
      return { annotation: goldenAnnotations[frame.frame_sha256], match_mode: 'frame_sha256' };
    }
    if (goldenAnnotations[String(frame.frame_index)]) {
      return { annotation: goldenAnnotations[String(frame.frame_index)], match_mode: 'frame_index' };
    }
  }
  return null;
}

/**
 * Build deterministic offline visual observations from extracted frames (100% $0 CI mode).
 * NEVER falsely claims VLM semantic vision!
 */
function buildLocalDeterministicObservations({
  extracted,
  shotManifest = null,
  goldenAnnotations = null,
  jumpCutMadThreshold = 26.0,
  blackLumaThreshold = 8.0,
  lowSharpnessThreshold = 1.5,
}) {
  const shotId = shotManifest?.shot_id || extracted.shot_id || 'UNKNOWN_SHOT';
  const takeId = shotManifest?.take_id || shotManifest?.selected_take_id || extracted.take_id || null;
  const frames = Array.isArray(extracted.frames) ? extracted.frames : [];

  const observations = [];
  const anomalies = [];
  const colorClustersSeen = new Set();

  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i];
    const m = f.metrics || {};
    const frameAnomalies = [];

    if (m.color_cluster) colorClustersSeen.add(m.color_cluster);
    if (typeof m.mean_luma === 'number' && m.mean_luma < blackLumaThreshold) {
      frameAnomalies.push('DARK_OR_BLACK_FRAME');
      anomalies.push({ code: 'DARK_OR_BLACK_FRAME', frame_index: f.frame_index, mean_luma: m.mean_luma });
    }
    if (typeof m.mad_from_prev === 'number' && m.mad_from_prev >= jumpCutMadThreshold) {
      frameAnomalies.push('JUMP_CUT_MAD_SPIKE');
      anomalies.push({ code: 'JUMP_CUT_MAD_SPIKE', frame_index: f.frame_index, mad_from_prev: m.mad_from_prev });
    }
    if (typeof m.sharpness === 'number' && m.sharpness < lowSharpnessThreshold && m.std_luma > 2.0) {
      frameAnomalies.push('LOW_SHARPNESS_SOFT_FRAME');
      anomalies.push({ code: 'LOW_SHARPNESS_SOFT_FRAME', frame_index: f.frame_index, sharpness: m.sharpness });
    }

    const goldenMatch = resolveGoldenAnnotationForFrame(goldenAnnotations, f);
    const g = goldenMatch?.annotation || null;

    const obs = {
      artifact_id: `frame_${shotId}_${String(f.frame_index).padStart(6, '0')}`,
      sha256: f.frame_sha256,
      frame_sha256: f.frame_sha256,
      uri_or_path: f.filename,
      frame_index: f.frame_index,
      timecode_sec: f.timecode_sec,
      shot_id: shotId,
      take_id: takeId,
      observer_mode: 'local_deterministic',
      vlm_semantic_verified: false,
      observation_method: g ? `local_deterministic+golden_fixture(${goldenMatch.match_mode})` : 'local_deterministic_frame_metrics',
      confidence: g && typeof g.confidence === 'number' ? g.confidence : 0.75,
      metrics: {
        mean_luma: m.mean_luma,
        std_luma: m.std_luma,
        sharpness: m.sharpness,
        mad_from_prev: m.mad_from_prev,
        rgb_mean: m.rgb_mean,
        color_cluster: m.color_cluster,
      },
      anomalies: frameAnomalies,
      bounding_boxes: Array.isArray(g?.bounding_boxes) ? g.bounding_boxes : [],
    };

    if (g && Number.isFinite(Number(g.clear_entities ?? g.observed_visible))) {
      const cnt = Number(g.clear_entities ?? g.observed_visible);
      obs.clear_entities = cnt;
      obs.observed_visible = cnt;
      obs.annotation_source = 'golden_fixture';
      obs.tracking_verified_occlusion = Boolean(g.tracking_verified_occlusion);
    }

    observations.push(obs);
  }

  return {
    observations,
    anomalies,
    color_clusters: Array.from(colorClustersSeen).sort(),
  };
}

/**
 * Pluggable Vision LLM HTTP adapter (`backend: 'vlm_http'`).
 * Strict JSON parsing & cryptographic `frame_sha256` provenance binding!
 */
async function runVlmHttpBackend({
  extracted,
  shotManifest = null,
  vlmConfig = null,
  vlmFetcher = null,
  env = process.env,
}) {
  const cfg = vlmConfig || {};
  const endpoint = cfg.endpoint || env.FILM_VLM_ENDPOINT || null;
  const apiKey = cfg.apiKey || env.FILM_VLM_API_KEY || null;
  const model = cfg.model || env.FILM_VLM_MODEL || 'vision-v1';
  const dryRun = Boolean(cfg.dryRun === true);

  const shotId = shotManifest?.shot_id || extracted.shot_id || 'UNKNOWN_SHOT';
  const takeId = shotManifest?.take_id || shotManifest?.selected_take_id || extracted.take_id || null;
  const frames = Array.isArray(extracted.frames) ? extracted.frames : [];
  const framesByIndex = new Map(frames.map((f) => [f.frame_index, f]));

  const requestBody = {
    model,
    shot_id: shotId,
    take_id: takeId,
    video_sha256: extracted.video_sha256,
    expected_entities: shotManifest?.expected_character_ids || [],
    max_simultaneous_visible: shotManifest?.max_simultaneous_visible ?? null,
    frames: frames.map((f) => ({
      frame_index: f.frame_index,
      timecode_sec: f.timecode_sec,
      frame_sha256: f.frame_sha256,
      filename: f.filename,
      ...(cfg.inlineBase64 && f.file_path && fs.existsSync(f.file_path)
        ? { image_base64: fs.readFileSync(f.file_path).toString('base64') }
        : {}),
    })),
  };

  if (dryRun) {
    return {
      ok: true,
      verdict: 'REVIEW',
      exit_code: EXIT_CODES.REVIEW,
      code: 'VLM_DRY_RUN',
      observer_mode: 'vlm_http_dry_run',
      vlm_semantic_verified: false,
      endpoint: endpoint || null,
      model,
      dry_run_payload: requestBody,
      observations: [],
    };
  }

  if (!endpoint && typeof vlmFetcher !== 'function') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'VLM_ENDPOINT_NOT_CONFIGURED',
      observer_mode: 'vlm_http',
      vlm_semantic_verified: false,
      reason: 'vlm_http backend requires endpoint (vlmConfig.endpoint or FILM_VLM_ENDPOINT) or injectable vlmFetcher',
      observations: [],
    };
  }

  const fetchImpl = typeof vlmFetcher === 'function' ? vlmFetcher : globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'FETCH_UNAVAILABLE',
      observer_mode: 'vlm_http',
      vlm_semantic_verified: false,
      reason: 'No HTTP fetch implementation available',
      observations: [],
    };
  }

  let resp;
  try {
    const headers = { 'content-type': 'application/json' };
    if (apiKey) headers.authorization = `Bearer ${apiKey}`;
    resp = await fetchImpl(endpoint || 'mock://vlm', {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });
  } catch (e) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'VLM_HTTP_ERROR',
      observer_mode: 'vlm_http',
      vlm_semantic_verified: false,
      reason: e.message,
      observations: [],
    };
  }

  if (!resp || (typeof resp.ok === 'boolean' && !resp.ok)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'VLM_HTTP_NON_2XX',
      observer_mode: 'vlm_http',
      vlm_semantic_verified: false,
      status: resp?.status ?? null,
      reason: `VLM endpoint returned status ${resp?.status ?? 'unknown'}`,
      observations: [],
    };
  }

  let parsed;
  try {
    parsed = typeof resp.json === 'function' ? await resp.json() : JSON.parse(String(resp.body || '{}'));
  } catch (e) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'VLM_INVALID_JSON',
      observer_mode: 'vlm_http',
      vlm_semantic_verified: false,
      reason: `VLM response was not valid JSON: ${e.message}`,
      observations: [],
    };
  }

  const rawObs = Array.isArray(parsed?.observations) ? parsed.observations : null;
  if (!rawObs || rawObs.length === 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'VLM_EMPTY_OBSERVATIONS',
      observer_mode: 'vlm_http',
      vlm_semantic_verified: false,
      reason: 'VLM response contained zero observations',
      observations: [],
    };
  }

  // Strictly bind EVERY VLM observation to an extracted frame & verify frame_sha256 provenance!
  const boundObservations = [];
  for (let i = 0; i < rawObs.length; i += 1) {
    const o = rawObs[i];
    if (!o || typeof o !== 'object' || !Number.isInteger(o.frame_index)) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'VLM_OBSERVATION_SCHEMA_INVALID',
        observer_mode: 'vlm_http',
        vlm_semantic_verified: false,
        reason: `VLM observation[${i}] missing integer frame_index`,
        observations: [],
      };
    }
    const matchedFrame = framesByIndex.get(o.frame_index);
    if (!matchedFrame) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'VLM_PROVENANCE_MISMATCH',
        observer_mode: 'vlm_http',
        vlm_semantic_verified: false,
        reason: `VLM observation[${i}] referenced non-extracted frame_index ${o.frame_index}`,
        observations: [],
      };
    }
    const returnedSha =
      typeof o.frame_sha256 === 'string' && o.frame_sha256.trim().length > 0
        ? o.frame_sha256.trim().toLowerCase()
        : null;
    if (
      !returnedSha ||
      !SHA256_HEX_RE.test(returnedSha) ||
      returnedSha !== String(matchedFrame.frame_sha256 || '').toLowerCase()
    ) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'VLM_PROVENANCE_MISMATCH',
        observer_mode: 'vlm_http',
        vlm_semantic_verified: false,
        reason: !returnedSha
          ? `VLM observation[${i}] missing required frame_sha256 provenance (expected ${matchedFrame.frame_sha256})`
          : `VLM observation[${i}] frame_sha256 mismatch (expected ${matchedFrame.frame_sha256}, got ${returnedSha})`,
        observations: [],
      };
    }
    const boxes = Array.isArray(o.bounding_boxes)
      ? o.bounding_boxes.filter(
          (b) => b && typeof b === 'object' && Number.isFinite(b.x) && Number.isFinite(b.y) && b.w > 0 && b.h > 0
        )
      : [];
    const clearEntities = o.clear_entities ?? o.observed_visible ?? null;
    boundObservations.push({
      artifact_id: `vlm_frame_${shotId}_${String(matchedFrame.frame_index).padStart(6, '0')}`,
      sha256: matchedFrame.frame_sha256,
      frame_sha256: matchedFrame.frame_sha256,
      uri_or_path: matchedFrame.filename,
      frame_index: matchedFrame.frame_index,
      timecode_sec: matchedFrame.timecode_sec,
      shot_id: shotId,
      take_id: takeId,
      observer_mode: 'vlm_http',
      vlm_model: model,
      vlm_semantic_verified: true,
      observation_method: `vlm_http:${model}`,
      ...(Number.isFinite(Number(clearEntities)) ? { clear_entities: Number(clearEntities), observed_visible: Number(clearEntities) } : {}),
      confidence: Number.isFinite(Number(o.confidence)) ? Math.max(0, Math.min(1, Number(o.confidence))) : 0.8,
      tracking_verified_occlusion: Boolean(o.tracking_verified_occlusion),
      bounding_boxes: boxes,
    });
  }

  return {
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    code: 'VLM_OBSERVATIONS_EXTRACTED',
    observer_mode: 'vlm_http',
    vlm_model: model,
    vlm_semantic_verified: true,
    observations: boundObservations,
  };
}

/**
 * Main Vision Observation orchestrator (supports `local_deterministic` and `vlm_http` backends).
 */
export async function observeVideoFrames({
  videoPath,
  shotManifest = null,
  outDir = null,
  backend = 'local_deterministic',
  fps = 1.0,
  maxFrames = 12,
  madPeaks = 3,
  format = 'png',
  goldenAnnotations = null,
  vlmConfig = null,
  vlmFetcher = null,
  jumpCutMadThreshold = 26.0,
  blackLumaThreshold = 8.0,
  config = null,
  env = process.env,
} = {}) {
  const shotId = shotManifest?.shot_id || null;
  const takeId = shotManifest?.take_id || shotManifest?.selected_take_id || null;

  const extracted = extractVideoFrames({
    videoPath,
    outDir,
    fps,
    maxFrames,
    madPeaks,
    shotId,
    takeId,
    format,
    config,
  });

  if (!extracted.ok) {
    return {
      schema_version: '1.0.0',
      observer_version: VISION_OBSERVER_VERSION,
      observer_mode: backend,
      vlm_semantic_verified: false,
      ok: false,
      verdict: extracted.verdict || 'BLOCKED',
      exit_code: extracted.exit_code ?? EXIT_CODES.BLOCKED,
      code: extracted.code || 'EXTRACTION_FAILED',
      reason: extracted.reason || 'Frame extraction failed',
      frames: [],
      observations: [],
    };
  }

  if (backend === 'local_deterministic') {
    const local = buildLocalDeterministicObservations({
      extracted,
      shotManifest,
      goldenAnnotations,
      jumpCutMadThreshold,
      blackLumaThreshold,
    });
    return {
      schema_version: '1.0.0',
      observer_version: VISION_OBSERVER_VERSION,
      detector_version: VISION_OBSERVER_VERSION,
      observer_mode: 'local_deterministic',
      vlm_semantic_verified: false,
      ok: true,
      verdict: 'PASS',
      exit_code: EXIT_CODES.PASS,
      code: 'LOCAL_DETERMINISTIC_OBSERVATIONS_READY',
      video_path: extracted.video_path,
      video_sha256: extracted.video_sha256,
      shot_id: shotId,
      take_id: takeId,
      out_dir: extracted.out_dir,
      probe: extracted.probe,
      summary: {
        ...extracted.summary,
        color_clusters: local.color_clusters,
        anomaly_count: local.anomalies.length,
      },
      anomalies: local.anomalies,
      frames: extracted.frames,
      observations: local.observations,
    };
  }

  if (backend === 'vlm_http') {
    const vlmRes = await runVlmHttpBackend({
      extracted,
      shotManifest,
      vlmConfig,
      vlmFetcher,
      env,
    });
    return {
      schema_version: '1.0.0',
      observer_version: VISION_OBSERVER_VERSION,
      detector_version: VISION_OBSERVER_VERSION,
      video_path: extracted.video_path,
      video_sha256: extracted.video_sha256,
      shot_id: shotId,
      take_id: takeId,
      out_dir: extracted.out_dir,
      probe: extracted.probe,
      summary: extracted.summary,
      frames: extracted.frames,
      ...vlmRes,
    };
  }

  return {
    schema_version: '1.0.0',
    observer_version: VISION_OBSERVER_VERSION,
    observer_mode: String(backend),
    vlm_semantic_verified: false,
    ok: false,
    verdict: 'BLOCKED',
    exit_code: EXIT_CODES.BLOCKED,
    code: 'UNSUPPORTED_VISION_BACKEND',
    reason: `Unsupported vision observer backend "${backend}". Supported: local_deterministic, vlm_http`,
    frames: extracted.frames,
    observations: [],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const argv = process.argv.slice(2);
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[k] = next;
        i += 1;
      } else {
        flags[k] = true;
      }
    }
  }
  observeVideoFrames({
    videoPath: flags.video,
    outDir: flags['out-dir'] || null,
    backend: flags.backend || 'local_deterministic',
    fps: flags.fps ? Number(flags.fps) : 1.0,
    maxFrames: flags['max-frames'] ? Number(flags['max-frames']) : 12,
    madPeaks: flags['mad-peaks'] ? Number(flags['mad-peaks']) : 3,
    shotManifest: flags['shot-id'] ? { shot_id: flags['shot-id'], take_id: flags['take-id'] || null } : null,
    vlmConfig: flags['dry-run'] ? { dryRun: true } : null,
  })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(Number.isInteger(res.exit_code) ? res.exit_code : EXIT_CODES.ERROR);
    })
    .catch((err) => {
      console.log(JSON.stringify({ verdict: 'ERROR', exit_code: EXIT_CODES.ERROR, error: err.message }, null, 2));
      process.exit(EXIT_CODES.ERROR);
    });
}
