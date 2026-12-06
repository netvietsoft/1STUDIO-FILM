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
import { aggregateVerdicts } from '../quality/release-gate.mjs';
import { compileEdl, framesToSamples } from './edl-compiler.mjs';
import { validateVideoMedia, sha256File } from './media-validator.mjs';
import { exportNlePackage } from './nle-export.mjs';
import { mixThreeBusAudio, normalizeAudioBusToExactSamples } from './audio-mixer.mjs';

export const RENDERER_VERSION = 'film-core-renderer/3.2.0';

const SUPPORTED_RENDER_TRANSITIONS = Object.freeze({
  cut: null,
  hard_cut: null,
  cross_dissolve: 'fade',
  dissolve: 'fade',
  xfade: 'fade',
  fade: 'fade',
  fade_to_black: 'fadeblack',
  dip_to_black: 'fadeblack',
});

function probeVideoFrameCount(ffprobeBin, videoPath, timeoutMs = 30000) {
  const fast = spawnSync(
    ffprobeBin,
    [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=nb_frames',
      '-print_format', 'json',
      videoPath,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: timeoutMs }
  );
  if (!fast.error && fast.status === 0) {
    try {
      const parsed = JSON.parse(fast.stdout || '{}');
      const nb = Number.parseInt(parsed?.streams?.[0]?.nb_frames, 10);
      if (Number.isInteger(nb) && nb > 0) return nb;
    } catch { /* fallback below */ }
  }
  const counted = spawnSync(
    ffprobeBin,
    [
      '-v', 'error',
      '-count_frames',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=nb_read_frames',
      '-print_format', 'json',
      videoPath,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: timeoutMs }
  );
  if (!counted.error && counted.status === 0) {
    try {
      const parsed = JSON.parse(counted.stdout || '{}');
      const nb = Number.parseInt(parsed?.streams?.[0]?.nb_read_frames, 10);
      if (Number.isInteger(nb) && nb > 0) return nb;
    } catch { /* ignore */ }
  }
  return null;
}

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
  nleSourceMode = 'conformed',
  audioStems = null,
  mixSuppliedStemsIntoMaster = true,
  enableDucking = true,
  enableLoudnorm = true,
  dryRun = false,
} = {}) {
  const resolved = config || resolveConfig().config;
  const planRes = buildRenderPlan({ episodeManifest, selectedTakesMap, config: resolved, policy, mode });
  if (!planRes.ok) return planRes;
  if (dryRun) return planRes;

  if (nleSourceMode !== 'conformed' && nleSourceMode !== 'original') {
    return {
      ok: false,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'INVALID_NLE_SOURCE_MODE',
      reason: `Unsupported nleSourceMode "${nleSourceMode}". Supported: conformed, original`,
      master_artifact: null,
      nle_package: null,
    };
  }

  const edl = planRes.edl;

  // F10 (FAIL-CLOSED): Inspect edl.transitions BEFORE rendering; NEVER silently drop unsupported transitions!
  const transitions = Array.isArray(edl.transitions) ? edl.transitions : [];
  const unsupportedTransitions = [];
  const transitionAfterShot = new Map();
  const transitionBeforeShot = new Map();

  for (const tr of transitions) {
    const trType = String(tr?.type || '').toLowerCase().trim();
    const isSupported =
      tr?.baked !== true &&
      Object.prototype.hasOwnProperty.call(SUPPORTED_RENDER_TRANSITIONS, trType);
    if (!isSupported) {
      unsupportedTransitions.push({
        transition_id: tr?.transition_id || null,
        from_shot_id: tr?.from_shot_id || null,
        to_shot_id: tr?.to_shot_id || null,
        type: tr?.effect_name || tr?.type || 'unknown',
        canonical_type: tr?.type || null,
        baked: Boolean(tr?.baked),
      });
    } else if (tr.duration_frames > 0 && SUPPORTED_RENDER_TRANSITIONS[trType]) {
      transitionAfterShot.set(tr.from_shot_id, { ...tr, xfade_name: SUPPORTED_RENDER_TRANSITIONS[trType] });
      transitionBeforeShot.set(tr.to_shot_id, { ...tr, xfade_name: SUPPORTED_RENDER_TRANSITIONS[trType] });
    }
  }
  if (unsupportedTransitions.length > 0 || (Array.isArray(edl.unsupported_effects) && edl.unsupported_effects.length > 0)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'UNSUPPORTED_EDL_TRANSITION',
      reason: `EDL contains unsupported transition(s) that cannot be faithfully rendered: ${unsupportedTransitions.map((u) => u.type).join(', ') || edl.unsupported_effects.join(', ')}`,
      unsupported_transitions: unsupportedTransitions,
      master_artifact: null,
      nle_package: null,
    };
  }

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

  // 3. Conform every shot using exact integer frame trims INCLUDING exact pre/post transition handles (F10 + F11)
  const fpsStr = `${edl.fps_num}/${edl.fps_den}`;
  const w = edl.resolution.width;
  const h = edl.resolution.height;
  const sr = edl.audio_sample_rate;

  const conformedFiles = [];
  for (let i = 0; i < edl.shots.length; i += 1) {
    const s = edl.shots[i];
    const vr = validationResults[i];
    const trIn = transitionBeforeShot.get(s.shot_id) || null;
    const trOut = transitionAfterShot.get(s.shot_id) || null;

    const reqPreHandle = trIn ? Math.max(0, trIn.cut_frame - trIn.start_frame) : 0;
    const reqPostHandle = trOut ? Math.max(0, trOut.end_frame - trOut.cut_frame) : 0;
    const preHandle = Math.min(reqPreHandle, s.source_in_frame);
    const postHandle = Math.min(reqPostHandle, Math.max(0, s.source_total_frames - s.source_out_frame));

    if (preHandle < reqPreHandle || postHandle < reqPostHandle) {
      return {
        ok: false,
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'EDL_HANDLE_INSUFFICIENT',
        shot_id: s.shot_id,
        reason: `Insufficient source handles for ${s.shot_id} (required pre=${reqPreHandle}/post=${reqPostHandle}, available pre=${preHandle}/post=${postHandle})`,
      };
    }

    const conformStartFrame = s.source_in_frame - preHandle;
    const conformEndFrame = s.source_out_frame + postHandle;
    const conformFrames = conformEndFrame - conformStartFrame;
    const startSample = framesToSamples(conformStartFrame, edl.fps_num, edl.fps_den, sr);
    const endSample = framesToSamples(conformEndFrame, edl.fps_num, edl.fps_den, sr);
    const conformSamples = endSample - startSample;

    const outMov = path.join(workDir, `conformed_${String(i + 1).padStart(3, '0')}_${s.shot_id}.mov`);
    const vf = `scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${fpsStr},trim=start_frame=${conformStartFrame}:end_frame=${conformEndFrame},setpts=PTS-STARTPTS,format=${enc.pixFmt}`;
    const args = ['-y', '-v', 'error', '-i', s.artifact_path];
    if (vr.probe.has_audio) {
      args.push(
        '-vf', vf,
        '-frames:v', String(conformFrames),
        '-af', `aresample=${sr},aformat=channel_layouts=stereo,apad,atrim=start_sample=${startSample}:end_sample=${endSample},asetpts=PTS-STARTPTS`,
        '-r', fpsStr,
        '-fps_mode', 'cfr',
        ...enc.args,
        '-c:a', 'pcm_s16le', '-ar', String(sr), '-ac', '2',
        outMov
      );
    } else {
      // Allowed ONLY because validateVideoMedia passed (i.e. audio_policy === 'silent_intentional' or !dialogue_required)
      const durSec = ((conformFrames * edl.fps_den) / edl.fps_num).toFixed(6);
      args.push(
        '-f', 'lavfi', '-t', durSec, '-i', `anullsrc=channel_layout=stereo:sample_rate=${sr}`,
        '-map', '0:v:0', '-map', '1:a:0',
        '-vf', vf,
        '-frames:v', String(conformFrames),
        '-af', `atrim=0:${conformSamples}s,asetpts=PTS-STARTPTS`,
        '-r', fpsStr,
        '-fps_mode', 'cfr',
        ...enc.args,
        '-c:a', 'pcm_s16le', '-ar', String(sr), '-ac', '2',
        outMov
      );
    }
    runFfmpeg(resolved.ffmpegBin, args);

    const probedFrames = probeVideoFrameCount(resolved.ffprobeBin, outMov);
    const conformedTotalFrames = Number.isInteger(probedFrames) && probedFrames > 0 ? probedFrames : conformFrames;
    const conformedSha = sha256File(outMov);

    conformedFiles.push({
      ...s,
      conformed_path: outMov,
      conformed_sha256: conformedSha,
      conformed_total_frames: conformedTotalFrames,
      pre_handle_frames: preHandle,
      post_handle_frames: postHandle,
      conform_start_frame: conformStartFrame,
      conform_end_frame: conformEndFrame,
    });
  }

  // 4. Assemble video/clip timeline — execute REAL FFmpeg xfade + acrossfade whenever transitions exist (F10 + D08)!
  // D08 (FFmpeg 7.1.5 & 8.x compatibility): ALWAYS place fps=<num>/<den> AFTER setpts=PTS-STARTPTS on EVERY video
  // input entering xfade AND reassert fps=<num>/<den>,settb=AVTB after EVERY intermediate xfade/concat output!
  const masterMp4 = path.join(absOut, `${edl.episode_id}_CANDIDATE_MASTER.mp4`);
  const activeTransitionsCount = transitionAfterShot.size;

  const stemDlg = path.join(nleDir, 'Bus1_Dialogue.wav');
  const stemAmb = path.join(nleDir, 'Bus2_Ambience.wav');
  const stemMus = path.join(nleDir, 'Bus3_Music.wav');
  const stemRef = path.join(nleDir, 'FINAL_REFERENCE_MIX.wav');
  const targetAudioSamples = edl.total_audio_samples || framesToSamples(edl.total_frames, edl.fps_num, edl.fps_den, sr);

  const suppliedDlg = audioStems?.Bus1_Dialogue || audioStems?.dialogue || null;
  const suppliedAmb = audioStems?.Bus2_Ambience || audioStems?.ambience || null;
  const suppliedMus = audioStems?.Bus3_Music || audioStems?.music || null;
  const hasSuppliedDlg = Boolean(suppliedDlg && fs.existsSync(path.resolve(String(suppliedDlg))));
  const hasSuppliedAmb = Boolean(suppliedAmb && fs.existsSync(path.resolve(String(suppliedAmb))));
  const hasSuppliedMus = Boolean(suppliedMus && fs.existsSync(path.resolve(String(suppliedMus))));
  const hasAnySuppliedStem = hasSuppliedDlg || hasSuppliedAmb || hasSuppliedMus;
  const hasAllThreeSuppliedStems = hasSuppliedDlg && hasSuppliedAmb && hasSuppliedMus;
  const shouldMixStemsIntoMaster = Boolean(hasAnySuppliedStem && mixSuppliedStemsIntoMaster !== false);

  const assembledTargetMp4 = shouldMixStemsIntoMaster
    ? path.join(workDir, `${edl.episode_id}_assembled_pre_mix.mp4`)
    : masterMp4;

  if (activeTransitionsCount === 0) {
    const concatListPath = path.join(workDir, 'concat_list.txt');
    const concatLines = conformedFiles.map((c) => `file '${c.conformed_path.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`);
    fs.writeFileSync(concatListPath, concatLines.join('\n') + '\n', 'utf8');

    runFfmpeg(resolved.ffmpegBin, [
      '-y', '-v', 'error',
      '-f', 'concat', '-safe', '0', '-i', concatListPath,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-r', fpsStr, '-fps_mode', 'cfr',
      '-frames:v', String(edl.total_frames),
      '-c:a', 'aac', '-b:a', '256k', '-ar', String(sr), '-ac', '2',
      '-movflags', '+faststart',
      assembledTargetMp4,
    ]);
  } else {
    // Build exact frame-aligned filter_complex with xfade + acrossfade (and concat for any cut boundaries)
    const inputArgs = ['-y', '-v', 'error'];
    for (const cf of conformedFiles) {
      inputArgs.push('-i', cf.conformed_path);
    }

    const filterParts = [];
    for (let i = 0; i < conformedFiles.length; i += 1) {
      // D08: Place fps=${fpsStr},settb=AVTB AFTER setpts=PTS-STARTPTS so FFmpeg 7.1.5 & 8.x both preserve CFR!
      filterParts.push(
        `[${i}:v]setsar=1,format=yuv420p,setpts=PTS-STARTPTS,fps=${fpsStr},settb=AVTB[v${i}]`
      );
      filterParts.push(
        `[${i}:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a${i}]`
      );
    }

    let vCur = 'v0';
    let aCur = 'a0';
    for (let i = 1; i < conformedFiles.length; i += 1) {
      const prevShot = conformedFiles[i - 1];
      const tr = transitionAfterShot.get(prevShot.shot_id) || null;
      const vNext = `v_xf_norm_${i}`;
      const aNext = `am_${i}`;
      if (tr && tr.duration_frames > 0 && tr.xfade_name) {
        const durSec = ((tr.duration_frames * edl.fps_den) / edl.fps_num).toFixed(6);
        const offsetSec = ((tr.start_frame * edl.fps_den) / edl.fps_num).toFixed(6);
        const vXf = `v_xf_${i}`;
        filterParts.push(
          `[${vCur}][v${i}]xfade=transition=${tr.xfade_name}:duration=${durSec}:offset=${offsetSec}[${vXf}]`
        );
        filterParts.push(
          `[${vXf}]fps=${fpsStr},settb=AVTB[${vNext}]`
        );
        filterParts.push(
          `[${aCur}][a${i}]acrossfade=d=${durSec}:c1=tri:c2=tri[${aNext}]`
        );
      } else {
        const vCc = `v_cc_${i}`;
        filterParts.push(
          `[${vCur}][v${i}]concat=n=2:v=1:a=0[${vCc}]`
        );
        filterParts.push(
          `[${vCc}]setpts=PTS-STARTPTS,fps=${fpsStr},settb=AVTB[${vNext}]`
        );
        filterParts.push(
          `[${aCur}][a${i}]concat=n=2:v=0:a=1[${aNext}]`
        );
      }
      vCur = vNext;
      aCur = aNext;
    }

    const filterComplex = filterParts.join(';');
    runFfmpeg(resolved.ffmpegBin, [
      ...inputArgs,
      '-filter_complex', filterComplex,
      '-map', `[${vCur}]`,
      '-map', `[${aCur}]`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-r', fpsStr, '-fps_mode', 'cfr',
      '-frames:v', String(edl.total_frames),
      '-c:a', 'aac', '-b:a', '256k', '-ar', String(sr), '-ac', '2',
      '-movflags', '+faststart',
      assembledTargetMp4,
    ]);
  }

  // 5. Real 3-Bus Audio Mixing & Honest Provenance Export (D09 + V32-03 + F10)
  let stemsSeparated = false;
  let stemsMixedIntoMaster = false;
  let masterStemsEquivalent = false;
  let busProvenance;
  let audioMixTelemetry = null;

  if (shouldMixStemsIntoMaster) {
    // Route actual supplied stems through 3-bus sidechaincompress + amix + loudnorm -> pre-AAC FINAL_REFERENCE_MIX.wav
    // and mux THAT exact mixed PCM stream into masterMp4!
    let dlgInputForMix = hasSuppliedDlg ? path.resolve(String(suppliedDlg)) : null;
    if (!dlgInputForMix) {
      const clipDlgTmp = path.join(workDir, 'clip_audio_for_bus1.wav');
      normalizeAudioBusToExactSamples({
        ffmpegBin: resolved.ffmpegBin,
        inputPath: assembledTargetMp4,
        outputWavPath: clipDlgTmp,
        sampleRate: sr,
        exactSamples: targetAudioSamples,
      });
      dlgInputForMix = clipDlgTmp;
    }

    const mixRes = mixThreeBusAudio({
      ffmpegBin: resolved.ffmpegBin,
      dialoguePath: dlgInputForMix,
      ambiencePath: hasSuppliedAmb ? path.resolve(String(suppliedAmb)) : null,
      musicPath: hasSuppliedMus ? path.resolve(String(suppliedMus)) : null,
      masterDurationSec: edl.total_duration_sec,
      sampleRate: sr,
      targetSamples: targetAudioSamples,
      outputReferenceWavPath: stemRef,
      outputBusDir: nleDir,
      stemOutputPaths: {
        Bus1_Dialogue: stemDlg,
        Bus2_Ambience: stemAmb,
        Bus3_Music: stemMus,
      },
      enableDucking,
      enableLoudnorm,
    });
    audioMixTelemetry = mixRes;

    // Mux the assembled video stream with the exact 3-bus mixed pre-AAC PCM stream into final masterMp4
    runFfmpeg(resolved.ffmpegBin, [
      '-y', '-v', 'error',
      '-i', assembledTargetMp4,
      '-i', stemRef,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '256k', '-ar', String(sr), '-ac', '2',
      '-movflags', '+faststart',
      masterMp4,
    ]);

    stemsSeparated = hasAllThreeSuppliedStems;
    stemsMixedIntoMaster = true;
    masterStemsEquivalent = true;
    busProvenance = {
      Bus1_Dialogue: hasSuppliedDlg ? 'supplied_stem_mixed_into_master' : 'extracted_from_clips_mixed_into_master',
      Bus2_Ambience: hasSuppliedAmb ? 'supplied_stem_mixed_into_master' : 'generated_silence_placeholder_no_stem',
      Bus3_Music: hasSuppliedMus ? 'supplied_stem_mixed_into_master' : 'generated_silence_placeholder_no_stem',
      FINAL_REFERENCE_MIX: 'pre_aac_3bus_mixed_reference_pcm',
    };
  } else if (hasAnySuppliedStem && mixSuppliedStemsIntoMaster === false) {
    // Manual-only supplied stems copied alongside clip audio (explicitly NOT mixed into master!)
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: hasSuppliedDlg ? path.resolve(String(suppliedDlg)) : masterMp4,
      outputWavPath: stemDlg,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: hasSuppliedAmb ? path.resolve(String(suppliedAmb)) : null,
      outputWavPath: stemAmb,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: hasSuppliedMus ? path.resolve(String(suppliedMus)) : null,
      outputWavPath: stemMus,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: masterMp4,
      outputWavPath: stemRef,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });

    stemsSeparated = false;
    stemsMixedIntoMaster = false;
    masterStemsEquivalent = false;
    busProvenance = {
      Bus1_Dialogue: hasSuppliedDlg ? 'supplied_stem_manual_only_not_mixed_into_master' : 'extracted_from_master_unseparated',
      Bus2_Ambience: hasSuppliedAmb ? 'supplied_stem_manual_only_not_mixed_into_master' : 'generated_silence_placeholder_no_stem',
      Bus3_Music: hasSuppliedMus ? 'supplied_stem_manual_only_not_mixed_into_master' : 'generated_silence_placeholder_no_stem',
      FINAL_REFERENCE_MIX: 'extracted_from_master_reference_mix_not_equivalent_to_supplied_stems',
    };
  } else {
    // No supplied stems: preserve honest unseparated / silence placeholder provenance (V311-F10)
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: masterMp4,
      outputWavPath: stemDlg,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: null,
      outputWavPath: stemAmb,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: null,
      outputWavPath: stemMus,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });
    normalizeAudioBusToExactSamples({
      ffmpegBin: resolved.ffmpegBin,
      inputPath: masterMp4,
      outputWavPath: stemRef,
      sampleRate: sr,
      exactSamples: targetAudioSamples,
    });

    stemsSeparated = false;
    stemsMixedIntoMaster = false;
    masterStemsEquivalent = false;
    busProvenance = {
      Bus1_Dialogue: 'extracted_from_master_unseparated',
      Bus2_Ambience: 'generated_silence_placeholder_no_stem',
      Bus3_Music: 'generated_silence_placeholder_no_stem',
      FINAL_REFERENCE_MIX: 'extracted_from_master_reference_mix',
    };
  }

  // F11: Build internally consistent edlForNle matching nleSourceMode ('conformed' vs 'original')!
  const edlForNle =
    nleSourceMode === 'conformed'
      ? {
          ...edl,
          nle_source_mode: 'conformed',
          shots: edl.shots.map((s, idx) => {
            const cf = conformedFiles[idx];
            const rebasedIn = cf.pre_handle_frames;
            const rebasedOut = cf.pre_handle_frames + s.duration_frames;
            return {
              ...s,
              artifact_path: cf.conformed_path,
              source_in_frame: rebasedIn,
              source_out_frame: rebasedOut,
              source_in_frames: rebasedIn,
              source_out_frames: rebasedOut,
              source_total_frames: cf.conformed_total_frames,
              source_artifact_sha256: cf.conformed_sha256,
              source_sha256: cf.conformed_sha256,
            };
          }),
        }
      : {
          ...edl,
          nle_source_mode: 'original',
        };

  const outXmlPath = path.join(nleDir, `${edl.episode_id}_TIMELINE.xml`);
  const outManifestPath = path.join(nleDir, `${edl.episode_id}_NLE_MANIFEST.json`);
  const masterSha = sha256File(masterMp4);

  const nleRes = exportNlePackage({
    edl: edlForNle,
    stems: [
      {
        name: 'Bus1_Dialogue',
        role: 'dialogue',
        file: stemDlg,
        gain_stage: 'pre_duck',
        dialogue_clean_verified: false,
        provenance: busProvenance.Bus1_Dialogue,
      },
      {
        name: 'Bus2_Ambience',
        role: 'ambience',
        file: stemAmb,
        gain_stage: 'pre_duck',
        dialogue_clean_verified: false,
        provenance: busProvenance.Bus2_Ambience,
      },
      {
        name: 'Bus3_Music',
        role: 'music',
        file: stemMus,
        gain_stage: 'pre_duck',
        dialogue_clean_verified: false,
        provenance: busProvenance.Bus3_Music,
      },
      {
        name: 'FINAL_REFERENCE_MIX.wav',
        role: 'reference_mix',
        file: stemRef,
        gain_stage: 'post_duck',
        dialogue_clean_verified: false,
        provenance: busProvenance.FINAL_REFERENCE_MIX,
      },
    ],
    masterRef: { file: masterMp4, sha256: masterSha },
    targetNle,
    outXmlPath,
    outManifestPath,
    packageRoot: absOut,
    verifySourceHashes: true,
    stemsSeparated,
    stemsMixedIntoMaster,
    masterStemsEquivalent,
    busProvenance,
  });

  // 6. Post-render fail-closed decode check
  const masterValidation = validateVideoMedia(masterMp4, {
    ffprobeBin: resolved.ffprobeBin,
    ffmpegBin: resolved.ffmpegBin,
    fullDecode: true,
    dialogueRequired: false,
    policyVersion: policy?.policy_version || 'pilot-1080p-v1',
  });

  // F12 (FAIL-CLOSED): Strict verdict aggregation (FAIL > BLOCKED > REVIEW > PASS) across ALL outputs!
  // If nleRes fails, renderLocalMaster MUST NEVER return PASS / LOCAL_RENDER_CANDIDATE_READY!
  const masterVerdict = masterValidation?.verdict || 'FAIL';
  const nleVerdict = nleRes?.ok
    ? (nleRes.verdict || 'PASS')
    : (nleRes?.verdict && nleRes.verdict !== 'PASS' ? nleRes.verdict : 'FAIL');
  const verdict = aggregateVerdicts([masterVerdict, nleVerdict]);
  const failCode =
    masterVerdict !== 'PASS'
      ? (masterValidation?.code || 'MASTER_VALIDATION_FAILED')
      : (!nleRes?.ok ? (nleRes?.code || 'NLE_EXPORT_FAILED') : 'LOCAL_RENDER_CANDIDATE_READY');

  return {
    ok: verdict === 'PASS',
    verdict,
    exit_code: EXIT_CODES[verdict],
    code: failCode,
    reason: verdict === 'PASS' ? null : (masterVerdict !== 'PASS' ? masterValidation?.reason : nleRes?.reason) || null,
    renderer_version: RENDERER_VERSION,
    encoder_used: enc.name,
    nle_source_mode: nleSourceMode,
    transitions_executed: activeTransitionsCount,
    stems_separated: stemsSeparated,
    stems_mixed_into_master: stemsMixedIntoMaster,
    master_stems_equivalent: masterStemsEquivalent,
    bus_provenance: busProvenance,
    audio_mix_telemetry: audioMixTelemetry,
    shots_conformed: conformedFiles.length,
    shots_approved: 0,
    edl,
    master_artifact: {
      file: masterMp4,
      sha256: masterSha,
      byte_size: fs.statSync(masterMp4).size,
      validation: masterValidation,
    },
    nle_result: {
      ok: Boolean(nleRes?.ok),
      verdict: nleVerdict,
      exit_code: nleRes?.exit_code ?? EXIT_CODES[nleVerdict],
      code: nleRes?.code || null,
      reason: nleRes?.reason || null,
    },
    nle_package: nleRes?.ok ? nleRes.manifest : null,
  };
}
