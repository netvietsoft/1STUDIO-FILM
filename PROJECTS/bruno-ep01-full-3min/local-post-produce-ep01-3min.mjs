#!/usr/bin/env node
/**
 * 1STUDIO Local 3-Bus Post-Production & Master Assembler — FULL 3-MINUTE 25-SHOT EDITION
 * Path: E:\1studio\PROJECTS\bruno-ep01-full-3min\local-post-produce-ep01-3min.mjs
 *
 * Enforces ALL 1STUDIO Hard Laws (AF-ERR-67 / AF-ERR-83..87 / ENG-ERR-86..88):
 *   0. HARD GATE: verifyPostprodReadyGate(25/25) — BLOCKS if even 1 shot is missing/corrupt!
 *   1. Conform all 25 clips: trim 0.20s stiff AI edges, 1920x1080 24fps CFR yuv420p bt709,
 *      Bus 1 Dialogue normalize (-16 LUFS, highpass 90Hz, lowpass 13.5kHz, dynaudnorm, 0.10/0.12s fades)
 *   2. Zero-OOM 3-Act Hierarchical Visual & Bus 1 Assembly:
 *        - Act 1 (SHOT_001..008): 0.25s smooth xfade + acrossfade
 *        - Act 2 (SHOT_009..017): 0.25s smooth xfade + acrossfade
 *        - Act 3 (SHOT_018..025): 0.25s smooth xfade + acrossfade
 *        - Master Timeline: Act1 -> (0.65s dissolve) -> Act2 -> (0.65s dissolve) -> Act3
 *          + 0.40s video fade-in & 1.20s fade-out, strict -r 24 -fps_mode cfr
 *   3. Synthesize exact-duration 3-Act Bus 3 Cartoon Score + Bus 2 Cabin->Forest Ambience
 *   4. Mix 3-Bus Audio Spine with sidechain auto-ducking (-8 dB during speech)
 *   5. Two-pass FFmpeg loudnorm (-14.0 LUFS / -1.5 dBTP, lowercase measured_*) + AAC 256k 48kHz +faststart
 *   6. Full-stream decode verification (ffmpeg -v error -f null NUL) + 12 QC frames + 4x3 QC Contact Sheet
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

const PROJ_DIR = 'E:\\1studio\\PROJECTS\\bruno-ep01-full-3min';
const CLIPS_DIR = path.join(PROJ_DIR, 'clips');
const WORK_DIR = path.join(PROJ_DIR, 'post_work');
const OUT_DIR = path.join(PROJ_DIR, 'output');
const QC_DIR = path.join(OUT_DIR, 'qc_frames');

fs.mkdirSync(WORK_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(QC_DIR, { recursive: true });

function run(bin, args) {
  return execFileSync(bin, args, {
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function runWithLogs(bin, args) {
  try {
    const out = execFileSync(bin, args, {
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { stdout: out, stderr: '' };
  } catch (e) {
    if (e.status !== 0) {
      throw new Error(`${path.basename(bin)} exited ${e.status}:\n${(e.stderr || e.message).slice(-2000)}`);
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
    avgFps: v?.avg_frame_rate || '',
    pixFmt: v?.pix_fmt || '',
    colorSpace: v?.color_space || '',
    hasAudio: !!a,
    sampleRate: Number(a?.sample_rate || 0),
    audioBitrate: Number(a?.bit_rate || 0),
    bytes: fs.statSync(filePath).size,
  };
}

function findExact25Clips() {
  const list = [];
  for (let i = 1; i <= 25; i++) {
    const label = `SHOT_${String(i).padStart(3, '0')}`;
    const fp = path.join(CLIPS_DIR, `${label}.mp4`);
    if (!fs.existsSync(fp) || fs.statSync(fp).size < 50_000) {
      throw new Error(`Thiếu clip bắt buộc ${label}.mp4 tại ${fp}`);
    }
    list.push({ shotNum: i, label, file: fp });
  }
  return list;
}

function assembleActMov(clips, outMov, xDur = 0.25) {
  const inputs = [];
  for (const c of clips) inputs.push('-i', c.file);

  const vFilters = [];
  const aFilters = [];
  let curV = '[0:v]';
  let curA = '[0:a]';
  let totalDur = clips[0].duration;

  for (let i = 1; i < clips.length; i++) {
    const offset = Math.max(0.1, totalDur - xDur);
    const nextV = i === clips.length - 1 ? '[vact]' : `[vx${i}]`;
    const nextA = i === clips.length - 1 ? '[aact]' : `[ax${i}]`;
    vFilters.push(`${curV}[${i}:v]xfade=transition=fade:duration=${xDur.toFixed(3)}:offset=${offset.toFixed(3)}${nextV}`);
    aFilters.push(`${curA}[${i}:a]acrossfade=d=${xDur.toFixed(3)}:c1=tri:c2=tri${nextA}`);
    curV = nextV;
    curA = nextA;
    totalDur = offset + clips[i].duration;
  }

  if (clips.length === 1) {
    vFilters.push('[0:v]null[vact]');
    aFilters.push('[0:a]anull[aact]');
  }

  const fg = [...vFilters, ...aFilters].join(';');
  runWithLogs(FFMPEG, [
    '-y',
    ...inputs,
    '-filter_complex', fg,
    '-map', '[vact]',
    '-map', '[aact]',
    '-r', '24', '-fps_mode', 'cfr',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    outMov,
  ]);

  return probe(outMov);
}

function main() {
  // 0. HARD GATE — AF-ERR-87 / ENG-ERR-88 (100% 25/25 verified shots required!)
  const gate = verifyPostprodReadyGate(PROJ_DIR, { probeMedia: true });
  if (!gate.ok || gate.verifiedCount !== 25) {
    console.error('[POSTPROD_MISSING_SHOTS_BLOCKED] Chặn ghép hậu kỳ — thiếu hoặc lỗi shot:');
    console.error(JSON.stringify(gate, null, 2));
    process.exit(1);
  }
  console.log(`[gate] POSTPROD_READY_PASS (${gate.verifiedCount}/${gate.expectedShots} shots verified)`);

  const shotList = findExact25Clips();

  // 1. Conform all 25 shots (trim 0.20s edges, 1080p 24fps CFR, Bus 1 normalized dialogue)
  const conformed = [];
  for (const item of shotList) {
    const info = probe(item.file);
    const trimStart = info.duration > 3.0 ? 0.20 : 0.0;
    const trimEnd = info.duration > 3.0 ? 0.20 : 0.0;
    const keepDur = Math.max(1.5, info.duration - trimStart - trimEnd);
    const movPath = path.join(WORK_DIR, `c_${String(item.shotNum).padStart(3, '0')}.mov`);

    const vf = [
      'scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos',
      'pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black',
      'fps=24',
      'eq=contrast=1.03:saturation=1.05:gamma=1.0',
      'format=yuv420p',
    ].join(',');

    const fadeOutStart = Math.max(0.1, keepDur - 0.12).toFixed(3);
    const af = [
      'aresample=48000',
      'aformat=channel_layouts=stereo',
      'highpass=f=90',
      'lowpass=f=13500',
      'dynaudnorm=f=150:g=13:p=0.88:m=5',
      'loudnorm=I=-16:TP=-2.0:LRA=11',
      'afade=t=in:st=0:d=0.10',
      `afade=t=out:st=${fadeOutStart}:d=0.12`,
    ].join(',');

    const srcStat = fs.statSync(item.file);
    const cacheValid = fs.existsSync(movPath) && fs.statSync(movPath).size > 500_000 && fs.statSync(movPath).mtimeMs >= srcStat.mtimeMs;
    if (!cacheValid) {
      const args = ['-y', '-ss', trimStart.toFixed(3), '-t', keepDur.toFixed(3), '-i', item.file];
      if (info.hasAudio) {
        args.push(
          '-vf', vf,
          '-af', af,
          '-r', '24', '-fps_mode', 'cfr',
          '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
          '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
          '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
          movPath
        );
      } else {
        args.push(
          '-f', 'lavfi', '-t', keepDur.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
          '-map', '0:v:0', '-map', '1:a:0',
          '-vf', vf,
          '-r', '24', '-fps_mode', 'cfr',
          '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
          '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
          '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
          movPath
        );
      }
      console.log(`[conform] ${item.label} (${info.width}x${info.height} ${info.duration.toFixed(2)}s -> ${keepDur.toFixed(2)}s 1080p24)`);
      runWithLogs(FFMPEG, args);
    } else {
      console.log(`[cache] Reusing conformed ${path.basename(movPath)}`);
    }
    const p2 = probe(movPath);
    conformed.push({ ...p2, shotNum: item.shotNum, origName: `${item.label}.mp4` });
  }

  // 2. Zero-OOM 3-Act Hierarchical Assembly
  //    Act 1: SHOT_001..008 (Cabin)
  //    Act 2: SHOT_009..017 (Forest Chase)
  //    Act 3: SHOT_018..025 (Climax & Sunset Finale)
  const act1Clips = conformed.filter(c => c.shotNum >= 1 && c.shotNum <= 8);
  const act2Clips = conformed.filter(c => c.shotNum >= 9 && c.shotNum <= 17);
  const act3Clips = conformed.filter(c => c.shotNum >= 18 && c.shotNum <= 25);

  console.log('[post] Building Act 1 (SHOT_001..008)...');
  const act1Mov = path.join(WORK_DIR, 'act1_cabin.mov');
  const act1Info = assembleActMov(act1Clips, act1Mov, 0.25);

  console.log('[post] Building Act 2 (SHOT_009..017)...');
  const act2Mov = path.join(WORK_DIR, 'act2_forest.mov');
  const act2Info = assembleActMov(act2Clips, act2Mov, 0.25);

  console.log('[post] Building Act 3 (SHOT_018..025)...');
  const act3Mov = path.join(WORK_DIR, 'act3_finale.mov');
  const act3Info = assembleActMov(act3Clips, act3Mov, 0.25);

  console.log(
    `[post] Act durations: Act1=${act1Info.duration.toFixed(2)}s | Act2=${act2Info.duration.toFixed(2)}s | Act3=${act3Info.duration.toFixed(2)}s`
  );

  // Join Act 1 -> Act 2 -> Act 3 with expressive 0.65s dissolves!
  const actX = 0.65;
  const off12 = Math.max(1.0, act1Info.duration - actX);
  const act12Dur = off12 + act2Info.duration;
  const off23 = Math.max(1.0, act12Dur - actX);
  const estTotalDur = off23 + act3Info.duration;

  const act1EndSec = off12 + actX / 2.0;
  const act2EndSec = off23 + actX / 2.0;
  const fadeOutVStart = Math.max(1.0, estTotalDur - 1.20).toFixed(3);

  const visualAndBus1Mov = path.join(WORK_DIR, 'timeline_3act_v_bus1.mov');
  const joinFg = [
    `[0:v][1:v]xfade=transition=dissolve:duration=${actX.toFixed(3)}:offset=${off12.toFixed(3)}[v12]`,
    `[v12][2:v]xfade=transition=dissolve:duration=${actX.toFixed(3)}:offset=${off23.toFixed(3)}[v123]`,
    `[v123]fade=t=in:st=0:d=0.40,fade=t=out:st=${fadeOutVStart}:d=1.20,format=yuv420p[vfinal]`,
    `[0:a][1:a]acrossfade=d=${actX.toFixed(3)}:c1=tri:c2=tri[a12]`,
    `[a12][2:a]acrossfade=d=${actX.toFixed(3)}:c1=tri:c2=tri[bus1_raw]`,
  ].join(';');

  console.log('[post] Joining 3 Acts with 0.65s dissolves + fade-in/out...');
  runWithLogs(FFMPEG, [
    '-y',
    '-i', act1Mov,
    '-i', act2Mov,
    '-i', act3Mov,
    '-filter_complex', joinFg,
    '-map', '[vfinal]',
    '-map', '[bus1_raw]',
    '-r', '24', '-fps_mode', 'cfr',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    visualAndBus1Mov,
  ]);

  const tlProbe = probe(visualAndBus1Mov);
  console.log(
    `[post] Master visual + Bus 1 assembled: ${tlProbe.duration.toFixed(2)}s ` +
    `(Act1->2 at ${act1EndSec.toFixed(2)}s | Act2->3 at ${act2EndSec.toFixed(2)}s)`
  );

  // 3. Synthesize exact-duration 3-Act continuous Bus 3 Score & Bus 2 Ambience
  const bus3Music = path.join(WORK_DIR, 'bus3_cartoon_score_3act.wav');
  const bus2Ambience = path.join(WORK_DIR, 'bus2_ambience_3act.wav');
  console.log(run(PYTHON, [
    path.join(PROJ_DIR, 'generate-cartoon-score-3act.py'),
    '--duration', (tlProbe.duration + 0.25).toFixed(3),
    '--act1-end', act1EndSec.toFixed(3),
    '--act2-end', act2EndSec.toFixed(3),
    '--out-music', bus3Music,
    '--out-ambience', bus2Ambience,
  ]).trim());

  // 4. Mix 3-Bus Audio Spine with Sidechain Auto-Ducking (-8 dB during dialogue)
  const mixedAudioWav = path.join(WORK_DIR, 'master_audio_pre_norm.wav');
  const mixFilter = [
    '[0:a]asplit=2[dlg_main][dlg_sc]',
    '[1:a]volume=0.22[mus_lvl]',
    '[mus_lvl][dlg_sc]sidechaincompress=threshold=0.03:ratio=4.5:attack=45:release=380:makeup=1[mus_ducked]',
    '[2:a]volume=0.70[amb_lvl]',
    '[dlg_main][mus_ducked][amb_lvl]amix=inputs=3:duration=first:dropout_transition=2:normalize=0[mix_raw]',
    `[mix_raw]alimiter=limit=0.92:attack=5:release=50,afade=t=in:st=0:d=0.35,afade=t=out:st=${Math.max(1.0, tlProbe.duration - 1.60).toFixed(3)}:d=1.60[mix_out]`,
  ].join(';');

  console.log('[post] Mixing 3-Bus Audio Spine with -8 dB sidechain auto-ducking...');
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

  // 5. Two-Pass FFmpeg loudnorm (-14.0 LUFS / -1.5 dBTP / LRA=11 — strict lowercase measured_*)
  console.log('[post] Running 2-pass loudnorm (-14.0 LUFS broadcast master)...');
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

  const finalMasterMp4 = path.join(OUT_DIR, 'BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4');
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

  // 6. Full-stream Decode Audit + Final Loudness Audit + 12 QC Frames + Contact Sheet
  console.log('[qc] Running full-stream decode check & final loudness verification...');
  const dec = spawnSync(FFMPEG, ['-v', 'error', '-i', finalMasterMp4, '-f', 'null', 'NUL'], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  const decodeOk = dec.status === 0 && !(dec.stderr || '').trim();

  const finalInfo = probe(finalMasterMp4);
  const pCheck = spawnSync(FFMPEG, [
    '-hide_banner',
    '-i', finalMasterMp4,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', 'NUL',
  ], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  const finalLoudMatch = (pCheck.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  const finalLoud = finalLoudMatch ? JSON.parse(finalLoudMatch[0]) : null;

  // Clean old QC frames
  for (const old of fs.readdirSync(QC_DIR)) {
    try { fs.unlinkSync(path.join(QC_DIR, old)); } catch { /* ignore */ }
  }
  const qcFrames = [];
  const sampleCount = 12;
  for (let i = 0; i < sampleCount; i++) {
    const ts = Math.max(1.0, ((i + 0.5) / sampleCount) * finalInfo.duration);
    const framePath = path.join(QC_DIR, `qc_${String(i + 1).padStart(2, '0')}_${ts.toFixed(1)}s.jpg`);
    runWithLogs(FFMPEG, ['-y', '-ss', ts.toFixed(2), '-i', finalMasterMp4, '-frames:v', '1', '-q:v', '2', framePath]);
    qcFrames.push(framePath);
  }

  // Build 4x3 QC Contact Sheet
  const qcSheetPath = path.join(OUT_DIR, 'QC_MASTER_3MIN_12FRAMES.jpg');
  const qcInputs = [];
  const qcFilters = [];
  for (let i = 0; i < qcFrames.length; i++) {
    qcInputs.push('-i', qcFrames[i]);
    const ts = Math.max(1.0, ((i + 0.5) / sampleCount) * finalInfo.duration);
    const actLbl = ts < act1EndSec ? 'ACT 1' : (ts < act2EndSec ? 'ACT 2' : 'ACT 3');
    const lbl = `QC_${String(i + 1).padStart(2, '0')} ${actLbl} (${ts.toFixed(1)}s)`;
    qcFilters.push(
      `[${i}:v]scale=480:270,drawbox=x=0:y=0:w=480:h=30:color=black@0.68:t=fill,` +
      `drawtext=text='${lbl.replace(/:/g, '\\:')}':fontcolor=white:fontsize=18:x=10:y=6[q${i}]`
    );
  }
  const tileIn = qcFrames.map((_, i) => `[q${i}]`).join('');
  qcFilters.push(`${tileIn}xstack=inputs=12:layout=0_0|480_0|960_0|1440_0|0_270|480_270|960_270|1440_270|0_540|480_540|960_540|1440_540[sheet]`);
  runWithLogs(FFMPEG, ['-y', ...qcInputs, '-filter_complex', qcFilters.join(';'), '-map', '[sheet]', '-q:v', '2', qcSheetPath]);

  const report = {
    ok: decodeOk && finalInfo.duration >= 175,
    standard: '1STUDIO_FULL_3MIN_POSTPROD_V2 (AF-ERR-67 / AF-ERR-83..87 / ENG-ERR-86..88)',
    shotsVerified: conformed.length,
    clipsUsed: conformed.map(c => ({ orig: c.origName, shotNum: c.shotNum, trimmedDurSec: Number(c.duration.toFixed(2)) })),
    actDurationsSec: {
      act1Cabin: Number(act1Info.duration.toFixed(2)),
      act2Forest: Number(act2Info.duration.toFixed(2)),
      act3Finale: Number(act3Info.duration.toFixed(2)),
    },
    actBoundariesSec: {
      act1ToAct2Dissolve: Number(act1EndSec.toFixed(2)),
      act2ToAct3Dissolve: Number(act2EndSec.toFixed(2)),
    },
    outputMaster: finalMasterMp4,
    qcContactSheet: qcSheetPath,
    masterMetadata: {
      durationSec: Number(finalInfo.duration.toFixed(2)),
      durationFormatted: `${Math.floor(finalInfo.duration / 60)}m ${String(Math.round(finalInfo.duration % 60)).padStart(2, '0')}s`,
      resolution: `${finalInfo.width}x${finalInfo.height}`,
      fps: finalInfo.fps,
      avgFps: finalInfo.avgFps,
      pixFmt: finalInfo.pixFmt,
      colorSpace: finalInfo.colorSpace,
      sampleRate: finalInfo.sampleRate,
      audioBitrateKbps: Math.round(finalInfo.audioBitrate / 1000),
      sizeMB: Number((finalInfo.bytes / (1024 * 1024)).toFixed(2)),
      loudnessIntegratedLUFS: finalLoud ? Number(finalLoud.input_i) : null,
      loudnessTruePeakDBTP: finalLoud ? Number(finalLoud.input_tp) : null,
      loudnessLRA: finalLoud ? Number(finalLoud.input_lra) : null,
      fullStreamDecodeExit: dec.status,
      fullStreamDecodeOk: decodeOk,
    },
    qcFrames,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'post_production_report.json'), JSON.stringify(report, null, 2));
  console.log('=== 1STUDIO FULL 3-MINUTE MASTER POST-PRODUCTION COMPLETE ===');
  console.log(JSON.stringify(report.masterMetadata, null, 2));
  if (!decodeOk) {
    console.error('[ERROR] Decode check failed:', dec.stderr);
    process.exit(2);
  }
}

main();
