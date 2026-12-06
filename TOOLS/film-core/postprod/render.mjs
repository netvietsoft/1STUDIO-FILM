#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Shared Render Plan & Local Conform Helper
 * Tasks: U12, PP-08..10, SERIES-01
 *
 * Uses edl-compiler, media-validator, and nle-export.
 * Supports dry-run render plans (ZERO file writes) and local FFmpeg fixture rendering
 * for arbitrary episode shot counts, act layouts, and 24/1 or 24000/1001 frame rates.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { EXIT_CODES, resolveConfig, getEncoderCandidatesForPlatform, probeEncoderReal } from '../runtime/doctor.mjs';
import { compileEdl, framesToSamples } from './edl-compiler.mjs';
import { validateVideoMedia, sha256File } from './media-validator.mjs';
import { exportNlePackage } from './nle-export.mjs';

export const RENDERER_VERSION = 'film-core-renderer/3.1.0';

function runFfmpeg(ffmpegBin, args, timeoutMs = 120000) {
  const res = spawnSync(ffmpegBin, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 50 * 1024 * 1024,
  });
  if (res.error) {
    throw new Error(`ffmpeg exec error (${res.error.code || res.error.message})`);
  }
  if (res.status !== 0) {
    throw new Error(`ffmpeg exited ${res.status}: ${String(res.stderr || '').slice(-1000)}`);
  }
  return res;
}

function selectWorkingEncoder(ffmpegBin, requested = 'auto') {
  const candidates = getEncoderCandidatesForPlatform();
  const ordered = requested && requested !== 'auto'
    ? [...candidates.filter(c => c.name === requested), ...candidates.filter(c => c.name !== requested)]
    : candidates;
  for (const cand of ordered) {
    const probe = probeEncoderReal(ffmpegBin, cand);
    if (probe.actually_encoded_frame) {
      return cand;
    }
  }
  return null;
}

/**
 * Pure dry-run render plan (ZERO disk writes, ZERO mutations, ZERO paid generation).
 */
export function buildRenderPlan({
  episodeManifest,
  selectedTakesMap,
  config = null,
  policy = null,
  mode = 'release',
} = {}) {
  const resolved = config || resolveConfig().config;
  const compiled = compileEdl(episodeManifest, selectedTakesMap, { mode });
  if (!compiled.ok) {
    return {
      ok: false,
      verdict: compiled.verdict,
      exit_code: compiled.exit_code,
      code: compiled.code,
      errors: compiled.errors,
      plan: null,
    };
  }
  const edl = compiled.edl;

  // Check runtime bounds against manifest/policy if provided
  const runtimeWarnings = [];
  const runtimeErrors = [];
  const minFrames = episodeManifest.runtime_min_frames ?? null;
  const maxFrames = episodeManifest.runtime_max_frames ?? null;
  if (Number.isInteger(minFrames) && edl.total_frames < minFrames) {
    runtimeErrors.push({ code: 'RUNTIME_BELOW_MIN_FRAMES', total_frames: edl.total_frames, min_frames: minFrames });
  }
  if (Number.isInteger(maxFrames) && edl.total_frames > maxFrames) {
    runtimeErrors.push({ code: 'RUNTIME_ABOVE_MAX_FRAMES', total_frames: edl.total_frames, max_frames: maxFrames });
  }
  if (policy?.runtime && !Number.isInteger(minFrames) && !Number.isInteger(maxFrames)) {
    const target = Number(policy.runtime.target_duration_sec);
    const tol = Number(policy.runtime.tolerance_pct ?? 0.03);
    if (Number.isFinite(target) && target > 0) {
      const lo = target * (1 - tol);
      const hi = target * (1 + tol);
      if (edl.total_duration_sec < lo || edl.total_duration_sec > hi) {
        runtimeWarnings.push({
          code: 'RUNTIME_OUTSIDE_DEFAULT_POLICY',
          total_duration_sec: edl.total_duration_sec,
          policy_range_sec: [Number(lo.toFixed(3)), Number(hi.toFixed(3))],
        });
      }
    }
  }

  const verdict = runtimeErrors.length > 0 ? 'FAIL' : 'PASS';
  return {
    ok: verdict === 'PASS',
    verdict,
    exit_code: EXIT_CODES[verdict],
    code: verdict === 'PASS' ? 'RENDER_PLAN_READY' : runtimeErrors[0].code,
    dry_run: true,
    mutations_performed: 0,
    plan: {
      renderer_version: RENDERER_VERSION,
      episode_id: edl.episode_id,
      edl_hash: edl.edl_hash,
      fps_label: edl.fps_label,
      resolution: edl.resolution,
      shot_count: edl.shot_count,
      act_count: edl.acts.length,
      transition_count: edl.transitions.length,
      total_frames: edl.total_frames,
      total_duration_sec: edl.total_duration_sec,
      total_audio_samples: edl.total_audio_samples,
      requested_encoder: resolved.encoder,
      workers: resolved.workers,
      runtime_errors: runtimeErrors,
      runtime_warnings: runtimeWarnings,
      steps: [
        'validate_selected_takes_fail_closed',
        'conform_shots_to_rational_fps_and_resolution',
        'assemble_timeline_from_frozen_edl',
        'export_4_audio_stems_and_nle_fcp7_xml',
        'validate_master_full_decode',
      ],
    },
    edl,
  };
}

/**
 * Local conform + render pipeline driven strictly by compiled EDL.
 * Works cleanly on synthetic FFmpeg fixtures for PP-08..10 and SERIES-01 (e.g. EP02 with 12 shots / 2 acts).
 */
export function conformAndRenderLocal({
  episodeManifest,
  selectedTakesMap,
  outputDir,
  config = null,
  policy = null,
  mode = 'release',
  targetNle = 'premiere_fcp7_v4',
  dryRun = false,
} = {}) {
  const resolved = config || resolveConfig().config;
  const planRes = buildRenderPlan({ episodeManifest, selectedTakesMap, config: resolved, policy, mode });
  if (!planRes.ok) return planRes;
  if (dryRun) return planRes;

  const edl = planRes.edl;
  const absOut = path.resolve(outputDir);
  const workDir = path.join(absOut, 'work');
  const nleDir = path.join(absOut, 'nle_export');
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(nleDir, { recursive: true });

  // 1. Validate all selected takes fail-closed before touching FFmpeg render
  const validationResults = [];
  for (const s of edl.shots) {
    if (!s.artifact_path) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'MISSING_ARTIFACT_PATH',
        shot_id: s.shot_id,
      };
    }
    const vr = validateVideoMedia(s.artifact_path, {
      ffprobeBin: resolved.ffprobeBin,
      ffmpegBin: resolved.ffmpegBin,
      fullDecode: true,
      dialogueRequired: s.dialogue_required,
      audioPolicy: s.audio_policy,
      expectedSha256: s.source_sha256 || null,
      policyVersion: policy?.policy_version || 'pilot-1080p-v1',
    });
    validationResults.push({ shot_id: s.shot_id, ...vr });
    if (vr.verdict !== 'PASS') {
      return {
        ok: false,
        verdict: vr.verdict,
        exit_code: vr.exit_code,
        code: vr.code,
        shot_id: s.shot_id,
        reason: vr.reason,
        validation_results: validationResults,
      };
    }
  }

  // 2. Pick real working encoder
  const enc = selectWorkingEncoder(resolved.ffmpegBin, resolved.encoder);
  if (!enc) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'NO_WORKING_H264_ENCODER',
      reason: 'No working H.264 encoder succeeded during 1-frame lavfi probe',
    };
  }

  // 3. Conform every shot using exact integer frame trims from EDL
  const fpsStr = `${edl.fps_num}/${edl.fps_den}`;
  const w = edl.resolution.width;
  const h = edl.resolution.height;
  const sr = edl.audio_sample_rate;

  const conformedFiles = [];
  for (let i = 0; i < edl.shots.length; i += 1) {
    const s = edl.shots[i];
    const vr = validationResults[i];
    const startSec = ((s.source_in_frame * edl.fps_den) / edl.fps_num).toFixed(6);
    const outMov = path.join(workDir, `conformed_${String(i + 1).padStart(3, '0')}_${s.shot_id}.mov`);
    const vf = `scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${fpsStr},format=${enc.pixFmt}`;
    const args = ['-y', '-v', 'error', '-ss', startSec, '-i', s.artifact_path];
    if (vr.probe.has_audio) {
      const targetSamples = framesToSamples(s.duration_frames, edl.fps_num, edl.fps_den, sr);
      args.push(
        '-vf', vf,
        '-frames:v', String(s.duration_frames),
        '-af', `aresample=${sr},aformat=channel_layouts=stereo,atrim=0:${targetSamples}s,asetpts=PTS-STARTPTS`,
        '-r', fpsStr,
        '-fps_mode', 'cfr',
        ...enc.args,
        '-c:a', 'pcm_s16le', '-ar', String(sr), '-ac', '2',
        outMov
      );
    } else {
      // Allowed ONLY because validateVideoMedia passed (i.e. audio_policy === 'silent_intentional' or !dialogue_required)
      const durSec = ((s.duration_frames * edl.fps_den) / edl.fps_num).toFixed(6);
      args.push(
        '-f', 'lavfi', '-t', durSec, '-i', `anullsrc=channel_layout=stereo:sample_rate=${sr}`,
        '-map', '0:v:0', '-map', '1:a:0',
        '-vf', vf,
        '-frames:v', String(s.duration_frames),
        '-r', fpsStr,
        '-fps_mode', 'cfr',
        ...enc.args,
        '-c:a', 'pcm_s16le', '-ar', String(sr), '-ac', '2',
        outMov
      );
    }
    runFfmpeg(resolved.ffmpegBin, args);
    conformedFiles.push({ ...s, conformed_path: outMov });
  }

  // 4. Concatenate conformed segments cleanly
  const concatListPath = path.join(workDir, 'concat_list.txt');
  const concatLines = conformedFiles.map(c => `file '${c.conformed_path.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(concatListPath, concatLines.join('\n') + '\n', 'utf8');

  const masterMp4 = path.join(absOut, `${edl.episode_id}_CANDIDATE_MASTER.mp4`);
  runFfmpeg(resolved.ffmpegBin, [
    '-y', '-v', 'error',
    '-f', 'concat', '-safe', '0', '-i', concatListPath,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-r', fpsStr, '-fps_mode', 'cfr',
    '-frames:v', String(edl.total_frames),
    '-c:a', 'aac', '-b:a', '256k', '-ar', String(sr), '-ac', '2',
    '-movflags', '+faststart',
    masterMp4,
  ]);

  // 5. Export 4 WAV audio stems + FCP7 XMEML v4 + portable relink manifest
  const stemDlg = path.join(nleDir, 'Bus1_Dialogue.wav');
  const stemAmb = path.join(nleDir, 'Bus2_Ambience.wav');
  const stemMus = path.join(nleDir, 'Bus3_Music.wav');
  const stemRef = path.join(nleDir, 'FINAL_REFERENCE_MIX.wav');
  const totalSecStr = edl.total_duration_sec.toFixed(6);

  runFfmpeg(resolved.ffmpegBin, ['-y', '-v', 'error', '-i', masterMp4, '-vn', '-c:a', 'pcm_s16le', '-ar', String(sr), '-ac', '2', stemDlg]);
  runFfmpeg(resolved.ffmpegBin, ['-y', '-v', 'error', '-f', 'lavfi', '-t', totalSecStr, '-i', `anullsrc=channel_layout=stereo:sample_rate=${sr}`, '-c:a', 'pcm_s16le', stemAmb]);
  runFfmpeg(resolved.ffmpegBin, ['-y', '-v', 'error', '-f', 'lavfi', '-t', totalSecStr, '-i', `anullsrc=channel_layout=stereo:sample_rate=${sr}`, '-c:a', 'pcm_s16le', stemMus]);
  runFfmpeg(resolved.ffmpegBin, ['-y', '-v', 'error', '-i', masterMp4, '-vn', '-c:a', 'pcm_s16le', '-ar', String(sr), '-ac', '2', stemRef]);

  const edlForNle = {
    ...edl,
    shots: edl.shots.map((s, idx) => ({ ...s, artifact_path: conformedFiles[idx].conformed_path })),
  };
  const outXmlPath = path.join(nleDir, `${edl.episode_id}_TIMELINE.xml`);
  const outManifestPath = path.join(nleDir, `${edl.episode_id}_NLE_MANIFEST.json`);
  const masterSha = sha256File(masterMp4);

  const nleRes = exportNlePackage({
    edl: edlForNle,
    stems: [
      { name: 'Bus1_Dialogue', role: 'dialogue', file: stemDlg, gain_stage: 'pre_duck', dialogue_clean_verified: false },
      { name: 'Bus2_Ambience', role: 'ambience', file: stemAmb, gain_stage: 'pre_duck', dialogue_clean_verified: false },
      { name: 'Bus3_Music', role: 'music', file: stemMus, gain_stage: 'pre_duck', dialogue_clean_verified: false },
      { name: 'FINAL_REFERENCE_MIX.wav', role: 'reference_mix', file: stemRef, gain_stage: 'post_duck', dialogue_clean_verified: false },
    ],
    masterRef: { file: masterMp4, sha256: masterSha },
    targetNle,
    outXmlPath,
    outManifestPath,
    packageRoot: absOut,
  });

  // 6. Post-render fail-closed decode check
  const masterValidation = validateVideoMedia(masterMp4, {
    ffprobeBin: resolved.ffprobeBin,
    ffmpegBin: resolved.ffmpegBin,
    fullDecode: true,
    dialogueRequired: false,
    policyVersion: policy?.policy_version || 'pilot-1080p-v1',
  });

  const verdict = masterValidation.verdict === 'PASS' && nleRes.ok ? 'PASS' : (masterValidation.verdict || 'FAIL');
  return {
    ok: verdict === 'PASS',
    verdict,
    exit_code: EXIT_CODES[verdict],
    code: verdict === 'PASS' ? 'LOCAL_RENDER_CANDIDATE_READY' : (masterValidation.code || nleRes.code),
    renderer_version: RENDERER_VERSION,
    encoder_used: enc.name,
    shots_conformed: conformedFiles.length,
    shots_approved: 0,
    edl,
    master_artifact: {
      file: masterMp4,
      sha256: masterSha,
      byte_size: fs.statSync(masterMp4).size,
      validation: masterValidation,
    },
    nle_package: nleRes.manifest,
  };
}
