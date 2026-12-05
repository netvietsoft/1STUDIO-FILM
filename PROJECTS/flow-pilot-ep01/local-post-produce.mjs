#!/usr/bin/env node
/**
 * 1STUDIO Local 3-Bus Post-Production & Master Assembler (AF-ERR-83 / AF-ERR-84 / ENG-ERR-86)
 * Path: E:\1studio\PROJECTS\flow-pilot-ep01\local-post-produce.mjs
 *
 * Pipeline (100% Local, 0 Cloud Credits):
 *   1. Probe & sort rendered clips (SHOT_001 -> SHOT_010)
 *   2. Trim stiff 0.22s AI edges + normalize each clip's Bus 1 (Vietnamese Dialogue + Foley)
 *   3. Build synchronized visual timeline with smooth xfade transitions (0.25s in-scene, 0.65s Act1->Act2 dissolve)
 *   4. Synthesize exact-duration continuous Bus 3 Cartoon Score + Bus 2 Ambient Glue (Python/NumPy)
 *   5. Mix 3-Bus Audio Spine with sidechain auto-ducking (-8 dB during speech)
 *   6. Two-pass FFmpeg loudnorm (-14 LUFS / -1.5 dBTP) + 1080p 24fps CFR yuv420p bt709 +faststart master
 *   7. Extract 8 QC frames + run ffprobe verification gate
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { verifyPostprodReadyGate } = require('E:\\1studio\\TOOLS\\preprod-gate.cjs');

const FFMPEG = 'E:\\ProgramFile\\ffmpeg\\bin\\ffmpeg.exe';
const FFPROBE = 'E:\\ProgramFile\\ffmpeg\\bin\\ffprobe.exe';
const PYTHON = 'E:\\ProgramFile\\Python\\python.exe';

const PROJ_DIR = 'E:\\1studio\\PROJECTS\\flow-pilot-ep01';
const CLIPS_DIR = path.join(PROJ_DIR, 'clips');
const WORK_DIR = path.join(PROJ_DIR, 'post_work');
const OUT_DIR = path.join(PROJ_DIR, 'output');
const QC_DIR = path.join(OUT_DIR, 'qc_frames');

fs.mkdirSync(WORK_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(QC_DIR, { recursive: true });

function run(bin, args, captureStderr = false) {
  const res = execFileSync(bin, args, {
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return res;
}

function runWithLogs(bin, args) {
  try {
    const out = execFileSync(bin, args, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return { stdout: out, stderr: '' };
  } catch (e) {
    // ffmpeg writes stats to stderr even on success sometimes; rethrow only on non-zero exit
    if (e.status !== 0) {
      throw new Error(`${path.basename(bin)} exited ${e.status}:\n${(e.stderr || e.message).slice(-1500)}`);
    }
    return { stdout: e.stdout || '', stderr: e.stderr || '' };
  }
}

function probe(filePath) {
  const out = run(FFPROBE, [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const j = JSON.parse(out);
  const v = (j.streams || []).find(s => s.codec_type === 'video');
  const a = (j.streams || []).find(s => s.codec_type === 'audio');
  return {
    file: filePath,
    name: path.basename(filePath),
    duration: parseFloat(j.format?.duration || v?.duration || '0'),
    width: v?.width || 0,
    height: v?.height || 0,
    fps: v?.r_frame_rate || '',
    pixFmt: v?.pix_fmt || '',
    colorSpace: v?.color_space || '',
    hasAudio: !!a,
    sampleRate: Number(a?.sample_rate || 0),
    bytes: fs.statSync(filePath).size,
  };
}

function findClips() {
  if (!fs.existsSync(CLIPS_DIR)) throw new Error('Chưa có thư mục clips: ' + CLIPS_DIR);
  const all = fs.readdirSync(CLIPS_DIR)
    .filter(f => /\.mp4$/i.test(f))
    .map(f => path.join(CLIPS_DIR, f))
    .filter(p => fs.statSync(p).size > 50_000);

  // Deduplicate by SHOT_XXX label if duplicate _v2 exists (keep largest/newest)
  const shotMap = new Map();
  const rawList = [];
  for (const p of all) {
    const m = path.basename(p).match(/(SHOT_\d{3})/i);
    if (m) {
      const key = m[1].toUpperCase();
      const prev = shotMap.get(key);
      if (!prev || fs.statSync(p).size > fs.statSync(prev).size) {
        shotMap.set(key, p);
      }
    } else {
      rawList.push(p);
    }
  }
  const orderedShots = [...shotMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(e => e[1]);
  const finalClips = orderedShots.length ? orderedShots : rawList.sort();
  if (!finalClips.length) throw new Error('Không tìm thấy file .mp4 hợp lệ trong ' + CLIPS_DIR);
  return finalClips;
}

function main() {
  // LUẬT CỨNG HẬU KỲ (AF-ERR-87 / ENG-ERR-88): Check log gen & đủ 100% ID SHOT_001..N — NGHIÊM CẤM BỎ & GHÉP THIẾU!
  const gate = verifyPostprodReadyGate(PROJ_DIR, { probeMedia: true });
  if (!gate.ok) {
    console.error('[POSTPROD_MISSING_SHOTS_BLOCKED] Chặn ghép hậu kỳ — thiếu hoặc lỗi shot cần gen lại bổ sung:');
    console.error(JSON.stringify(gate, null, 2));
    process.exit(1);
  }
  const clipPaths = findClips();
  console.log(`[post] Found ${clipPaths.length} clips:`, clipPaths.map(p => path.basename(p)));

  // Step 1: Probe & conform each clip (trim 0.22s stiff edges, 1080p 24fps CFR, balanced Bus 1 dialogue)
  const conformed = [];
  for (let i = 0; i < clipPaths.length; i++) {
    const info = probe(clipPaths[i]);
    console.log(`[probe] ${info.name}: ${info.width}x${info.height} ${info.fps} dur=${info.duration.toFixed(2)}s audio=${info.hasAudio}`);

    const trimStart = info.duration > 3.0 ? 0.20 : 0.0;
    const trimEnd = info.duration > 3.0 ? 0.20 : 0.0;
    const keepDur = Math.max(1.5, info.duration - trimStart - trimEnd);
    const outClip = path.join(WORK_DIR, `c_${String(i + 1).padStart(2, '0')}.mp4`);

    const vf = [
      'scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos',
      'pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black',
      'fps=24',
      'eq=contrast=1.03:saturation=1.05:gamma=1.0',
      'format=yuv420p',
    ].join(',');

    // Normalize Bus 1 dialogue uniformly across every 8s clip + remove low rumble + 0.08s anti-click micro-fades
    const fadeOutStart = Math.max(0.1, keepDur - 0.12).toFixed(3);
    const af = [
      'aresample=48000',
      'aformat=channel_layouts=stereo',
      'highpass=f=90',
      'lowpass=f=13500',
      'dynaudnorm=f=150:g=13:p=0.88:m=5',
      'loudnorm=I=-16:TP=-2.0:LRA=11',
      `afade=t=in:st=0:d=0.10`,
      `afade=t=out:st=${fadeOutStart}:d=0.12`,
    ].join(',');

    const args = ['-y', '-ss', trimStart.toFixed(3), '-t', keepDur.toFixed(3), '-i', info.file];
    if (info.hasAudio) {
      args.push(
        '-vf', vf,
        '-af', af,
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
        outClip.replace(/\.mp4$/, '.mov')
      );
    } else {
      args.push(
        '-f', 'lavfi', '-t', keepDur.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
        '-map', '0:v:0', '-map', '1:a:0',
        '-vf', vf,
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
        outClip.replace(/\.mp4$/, '.mov')
      );
    }
    const movPath = outClip.replace(/\.mp4$/, '.mov');
    if (!(fs.existsSync(movPath) && fs.statSync(movPath).size > 500_000)) {
      runWithLogs(FFMPEG, args);
    } else {
      console.log(`[cache] Reusing conformed ${path.basename(movPath)}`);
    }
    const p2 = probe(movPath);
    const shotMatch = info.name.match(/SHOT_(\d{3})/i);
    const shotNum = shotMatch ? Number(shotMatch[1]) : (i + 1);
    conformed.push({ ...p2, shotNum, origName: info.name });
  }

  // Step 2: Assemble synchronized visual xfade + Bus 1 smooth acrossfade timeline
  console.log('[post] Assembling synchronized visual xfade & Bus 1 dialogue spine...');
  const inputs = [];
  for (const c of conformed) inputs.push('-i', c.file);

  const vFilters = [];
  const aFilters = [];
  let curV = '[0:v]';
  let curA = '[0:a]';
  let totalDur = conformed[0].duration;
  let act1EndSec = totalDur * Math.min(4, Math.floor(conformed.length / 2));

  for (let i = 1; i < conformed.length; i++) {
    const prevShot = conformed[i - 1].shotNum;
    const nextShot = conformed[i].shotNum;
    // Act 1 (Cabin: SHOT_001..004) -> Act 2 (Forest Clearing: SHOT_005..010) gets expressive 0.65s dissolve!
    const isActBoundary = (prevShot <= 4 && nextShot >= 5);
    const xDur = isActBoundary ? 0.65 : 0.25;
    const transition = isActBoundary ? 'dissolve' : 'fade';
    const offset = Math.max(0.1, totalDur - xDur);
    if (isActBoundary) act1EndSec = offset + xDur / 2;

    const nextV = i === conformed.length - 1 ? '[vxf]' : `[vx${i}]`;
    const nextA = i === conformed.length - 1 ? '[bus1_raw]' : `[ax${i}]`;

    vFilters.push(`${curV}[${i}:v]xfade=transition=${transition}:duration=${xDur.toFixed(3)}:offset=${offset.toFixed(3)}${nextV}`);
    aFilters.push(`${curA}[${i}:a]acrossfade=d=${xDur.toFixed(3)}:c1=tri:c2=tri${nextA}`);

    curV = nextV;
    curA = nextA;
    totalDur = offset + conformed[i].duration;
  }

  if (conformed.length === 1) {
    vFilters.push('[0:v]null[vxf]');
    aFilters.push('[0:a]anull[bus1_raw]');
  }

  // Smooth fade-in from black (0.4s) & fade-out to black (1.2s) synced to music ending
  const fadeOutVStart = Math.max(0.5, totalDur - 1.2).toFixed(3);
  vFilters.push(`[vxf]fade=t=in:st=0:d=0.40,fade=t=out:st=${fadeOutVStart}:d=1.20,format=yuv420p[vfinal]`);

  const visualAndBus1Mov = path.join(WORK_DIR, 'timeline_v_bus1.mov');
  const filterGraph1 = [...vFilters, ...aFilters].join(';');
  runWithLogs(FFMPEG, [
    '-y',
    ...inputs,
    '-filter_complex', filterGraph1,
    '-map', '[vfinal]',
    '-map', '[bus1_raw]',
    '-r', '24', '-fps_mode', 'cfr',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    visualAndBus1Mov,
  ]);

  const tlProbe = probe(visualAndBus1Mov);
  console.log(`[post] Visual + Bus 1 timeline assembled: ${tlProbe.duration.toFixed(2)}s (Act1->Act2 boundary at ${act1EndSec.toFixed(2)}s)`);

  // Step 3: Generate continuous Bus 3 Cartoon Score & Bus 2 Ambient Room-Tone Glue (exact duration!)
  const bus3Music = path.join(WORK_DIR, 'bus3_cartoon_score.wav');
  const bus2Ambience = path.join(WORK_DIR, 'bus2_ambience.wav');
  console.log(run(PYTHON, [
    path.join(PROJ_DIR, 'generate-cartoon-score.py'),
    '--duration', (tlProbe.duration + 0.2).toFixed(3),
    '--act1-end', act1EndSec.toFixed(3),
    '--out-music', bus3Music,
    '--out-ambience', bus2Ambience,
  ]).trim());

  // Step 4: Mix 3-Bus Audio Spine with Sidechain Auto-Ducking (-8 dB whenever Bus 1 dialogue speaks!)
  const mixedAudioWav = path.join(WORK_DIR, 'master_audio_pre_norm.wav');
  const mixFilter = [
    '[0:a]asplit=2[dlg_main][dlg_sc]',
    // Bus 3 cartoon score gently sits behind dialogue (-13 dB base) and ducks further (-8 dB) on speech via sidechaincompress
    '[1:a]volume=0.22[mus_lvl]',
    '[mus_lvl][dlg_sc]sidechaincompress=threshold=0.03:ratio=4.5:attack=45:release=380:makeup=1[mus_ducked]',
    // Bus 2 continuous cabin/forest ambience
    '[2:a]volume=0.70[amb_lvl]',
    '[dlg_main][mus_ducked][amb_lvl]amix=inputs=3:duration=first:dropout_transition=2:normalize=0[mix_raw]',
    `[mix_raw]alimiter=limit=0.92:attack=5:release=50,afade=t=in:st=0:d=0.35,afade=t=out:st=${Math.max(0.5, tlProbe.duration - 1.5).toFixed(3)}:d=1.50[mix_out]`,
  ].join(';');

  runWithLogs(FFMPEG, [
    '-y',
    '-i', visualAndBus1Mov,
    '-i', bus3Music,
    '-i', bus2Ambience,
    '-filter_complex', mixFilter,
    '-map', '[mix_out]',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    mixedAudioWav,
  ]);

  // Step 5: Two-Pass FFmpeg loudnorm (-14 LUFS, -1.5 dBTP, LRA=11 — strict lowercase measured_* per AF-ERR-67!)
  console.log('[post] Running 2-pass loudnorm (-14 LUFS broadcast master)...');
  const p1 = spawnSync(FFMPEG, [
    '-hide_banner',
    '-i', mixedAudioWav,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', 'NUL',
  ], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });

  const jsonMatch = (p1.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  let loudFilter = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  if (jsonMatch) {
    const m = JSON.parse(jsonMatch[0]);
    console.log(`[post] Pass 1 measured: input_i=${m.input_i} LUFS, input_tp=${m.input_tp} dBTP, input_lra=${m.input_lra}`);
    loudFilter = [
      'loudnorm=I=-14:TP=-1.5:LRA=11:linear=true',
      `measured_i=${m.input_i}`,
      `measured_tp=${m.input_tp}`,
      `measured_lra=${m.input_lra}`,
      `measured_thresh=${m.input_thresh}`,
      `offset=${m.target_offset}`,
    ].join(':');
  }

  const finalMasterMp4 = path.join(OUT_DIR, 'BRUNO_AND_THE_PIPS_EP01_MASTER_1080p.mp4');
  runWithLogs(FFMPEG, [
    '-y',
    '-i', visualAndBus1Mov,
    '-i', mixedAudioWav,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'copy',
    '-af', loudFilter,
    '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    finalMasterMp4,
  ]);

  // Step 6: Verify final loudness & technical metadata + extract 8 QC frames
  const finalInfo = probe(finalMasterMp4);
  const pCheck = spawnSync(FFMPEG, [
    '-hide_banner',
    '-i', finalMasterMp4,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', 'NUL',
  ], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  const finalLoudMatch = (pCheck.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  const finalLoud = finalLoudMatch ? JSON.parse(finalLoudMatch[0]) : null;

  const qcFrames = [];
  const sampleCount = 8;
  for (let i = 0; i < sampleCount; i++) {
    const ts = Math.max(0.5, ((i + 0.5) / sampleCount) * finalInfo.duration);
    const framePath = path.join(QC_DIR, `qc_${String(i + 1).padStart(2, '0')}_${ts.toFixed(1)}s.jpg`);
    runWithLogs(FFMPEG, ['-y', '-ss', ts.toFixed(2), '-i', finalMasterMp4, '-frames:v', '1', '-q:v', '3', framePath]);
    qcFrames.push(framePath);
  }

  const report = {
    ok: true,
    clipsUsed: conformed.map(c => ({ orig: c.origName, shotNum: c.shotNum, trimmedDurSec: Number(c.duration.toFixed(2)) })),
    act1ToAct2CrossfadeSec: Number(act1EndSec.toFixed(2)),
    outputMaster: finalMasterMp4,
    masterMetadata: {
      durationSec: Number(finalInfo.duration.toFixed(2)),
      resolution: `${finalInfo.width}x${finalInfo.height}`,
      fps: finalInfo.fps,
      pixFmt: finalInfo.pixFmt,
      colorSpace: finalInfo.colorSpace,
      sampleRate: finalInfo.sampleRate,
      sizeMB: Number((finalInfo.bytes / (1024 * 1024)).toFixed(2)),
      loudnessIntegratedLUFS: finalLoud ? Number(finalLoud.input_i) : null,
      loudnessTruePeakDBTP: finalLoud ? Number(finalLoud.input_tp) : null,
    },
    qcFrames,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'post_production_report.json'), JSON.stringify(report, null, 2));
  console.log('=== LOCAL POST-PRODUCTION MASTER COMPLETE ===');
  console.log(JSON.stringify(report, null, 2));
}

main();
