#!/usr/bin/env node
/**
 * 1STUDIO Local 3-Bus Post-Production Assembler — V3.1 FAIL-CLOSED FILM-CORE WRAPPER
 * Tasks: U03, U12, F02, F12, F13, PP-05, PP-07, PP-08..10
 *
 * V3.1 Hardening over V2.5 Turbo:
 *   1. ZERO hardcoded drive/program paths: resolves project root via import.meta.url and
 *      FFmpeg/FFprobe/Python/Policy via TOOLS/film-core/runtime/doctor.mjs (CLI > env > config > defaults).
 *   2. Fail-closed input clip validation via media-validator.mjs + dialogue_required audio policy
 *      (NEVER silently synthesizes anullsrc silence when dialogue_required=true unless audio_policy='silent_intentional'!).
 *   3. Frame-exact rational-FPS EDL via edl-compiler.mjs + FCP7 XMEML v4 via nle-export.mjs
 *      emitting REAL <transitionitem> elements, 0-frame drift, and all 4 audio stems including FINAL_REFERENCE_MIX.wav.
 *   4. Truthful counters: shotsConformed (NEVER conflated with shotsVerified/shotsApproved!).
 *   5. Evaluates technical verdict against pilot-1080p-v1.json (full decode, runtime policy, loudness -15..-13 LUFS, <= -1.0 dBTP),
 *      binds master_sha256, exits strictly with 0=PASS, 2=FAIL, 3=REVIEW, 4=BLOCKED, 1=error,
 *      and NEVER prints "MASTER COMPLETE" unless verdict === 'PASS'!
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

import {
  EXIT_CODES,
  resolveConfig,
  getEncoderCandidatesForPlatform,
  probeEncoderReal,
} from '../../../TOOLS/film-core/runtime/doctor.mjs';
import {
  validateVideoMedia,
  sha256File,
} from '../../../TOOLS/film-core/postprod/media-validator.mjs';
import { compileEdl } from '../../../TOOLS/film-core/postprod/edl-compiler.mjs';
import { exportNlePackage } from '../../../TOOLS/film-core/postprod/nle-export.mjs';
import { loadPolicyWithHash } from '../../../TOOLS/film-core/quality/evidence/provenance.mjs';
import { aggregateVerdicts } from '../../../TOOLS/film-core/quality/release-gate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseCliFlags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const t = argv[i];
    if (!t.startsWith('--')) continue;
    const key = t.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

const CLI_FLAGS = parseCliFlags(process.argv.slice(2));
const V2_DIR = __dirname;
const ROOT_PROJ = path.resolve(CLI_FLAGS.project || path.resolve(V2_DIR, '..'));
const STUDIO_ROOT = path.resolve(CLI_FLAGS['studio-root'] || path.resolve(ROOT_PROJ, '..', '..'));
const { config: CFG } = resolveConfig({
  cliFlags: { ...CLI_FLAGS, studioRoot: STUDIO_ROOT, projectDir: ROOT_PROJ },
});

const FFMPEG = CFG.ffmpegBin;
const FFPROBE = CFG.ffprobeBin;
const PYTHON = CFG.pythonBin;
const DRY_RUN = Boolean(CLI_FLAGS['dry-run']);
const RUNTIME_MODE = CLI_FLAGS['runtime-mode'] === 'legacy_review' ? 'legacy_review' : 'locked';

const CLIPS_DIR = path.join(V2_DIR, 'clips');
const WORK_DIR = path.join(V2_DIR, 'post_work');
const OUT_DIR = path.resolve(CLI_FLAGS.output || path.join(V2_DIR, 'output'));
const NLE_DIR = path.join(OUT_DIR, 'nle_export');
const QC_DIR = path.join(OUT_DIR, 'qc_frames');
const SCORE_SCRIPT = path.join(ROOT_PROJ, 'generate-cartoon-score-3act.py');
const SCENES_MANIFEST_PATH = path.join(V2_DIR, 'scenes_ep01_v2_25shots.json');
const CONFORM_CONCURRENCY = CFG.workers;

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

function runAsync(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let errBuf = '';
    child.stderr.on('data', d => { errBuf = (errBuf + d.toString()).slice(-3000); });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) reject(new Error(`${path.basename(bin)} exited ${code}:\n${errBuf}`));
      else resolve();
    });
  });
}

async function runPool(items, concurrency, workerFn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await workerFn(items[i], i);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function detectHardwareEncoder() {
  const candidates = getEncoderCandidatesForPlatform().map(c => ({
    ...c,
    args: [...c.args, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'],
  }));
  const ordered = CFG.encoder && CFG.encoder !== 'auto'
    ? [...candidates.filter(c => c.name === CFG.encoder), ...candidates.filter(c => c.name !== CFG.encoder)]
    : candidates;
  for (const c of ordered) {
    const probed = probeEncoderReal(FFMPEG, c);
    if (probed.actually_encoded_frame) return c;
  }
  return null;
}

function probe(filePath) {
  const out = run(FFPROBE, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath]);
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
    nbFrames: v?.nb_frames ? Number.parseInt(v.nb_frames, 10) : null,
    pixFmt: v?.pix_fmt || '',
    colorSpace: v?.color_space || '',
    hasAudio: !!a,
    sampleRate: Number(a?.sample_rate || 0),
    audioChannels: Number(a?.channels || 0),
    audioBitrate: Number(a?.bit_rate || 0),
    bytes: fs.statSync(filePath).size,
  };
}

function loadSceneSpecs() {
  if (fs.existsSync(SCENES_MANIFEST_PATH)) {
    const doc = JSON.parse(fs.readFileSync(SCENES_MANIFEST_PATH, 'utf8').replace(/^\uFEFF/, ''));
    if (Array.isArray(doc.scenes) && doc.scenes.length > 0) {
      return doc.scenes.map((sc, idx) => ({
        shotNum: idx + 1,
        label: sc.label || `SHOT_${String(idx + 1).padStart(3, '0')}`,
        act: Number(sc.act || 1),
        transitionIn: sc.transitionIn || 'IN_SCENE_CUT',
        dialogueRequired: sc.dialogue_required !== undefined ? Boolean(sc.dialogue_required) : true,
        audioPolicy: sc.audio_policy || 'dialogue_required',
      }));
    }
  }
  return [];
}

function validateInputClipsFailClosed(sceneSpecs, policyVersion) {
  const failures = [];
  const blocked = [];
  const list = [];

  for (const sc of sceneSpecs) {
    const fp = path.join(CLIPS_DIR, `${sc.label}.mp4`);
    const vr = validateVideoMedia(fp, {
      ffprobeBin: FFPROBE,
      ffmpegBin: FFMPEG,
      fullDecode: !DRY_RUN,
      dialogueRequired: sc.dialogueRequired,
      audioPolicy: sc.audioPolicy,
      minDurationSec: 1.5,
      policyVersion,
    });
    if (vr.verdict === 'BLOCKED') {
      blocked.push({ label: sc.label, code: vr.code, reason: vr.reason });
      continue;
    }
    if (vr.verdict !== 'PASS') {
      failures.push({ label: sc.label, code: vr.code, reason: vr.reason });
      continue;
    }
    list.push({
      ...sc,
      file: fp,
      sha256: vr.sha256,
      validation: vr,
      info: {
        file: fp,
        name: path.basename(fp),
        duration: vr.probe.duration_sec,
        width: vr.probe.width,
        height: vr.probe.height,
        fps: vr.probe.r_frame_rate,
        avgFps: vr.probe.avg_frame_rate,
        nbFrames: vr.probe.nb_frames,
        pixFmt: vr.probe.pix_fmt,
        colorSpace: vr.probe.color_space,
        hasAudio: vr.probe.has_audio,
        sampleRate: vr.probe.audio_sample_rate || 0,
        audioChannels: vr.probe.audio_channels || 0,
        bytes: vr.byte_size,
      },
    });
  }

  return { list, failures, blocked };
}

function measurePerActColorGrades(shots) {
  // ZERO hardcoded FFMPEG path in embedded Python — passed via JSON payload!
  const pyCode = `
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
payload = json.loads(sys.stdin.read())
ffmpeg_bin = payload['ffmpeg']
items = payload['items']
def measure_one(it):
    cmd = [ffmpeg_bin, '-v', 'error', '-ss', '0.5', '-t', '6.5', '-i', it['file'], '-vf', 'fps=4,scale=160:90:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']
    raw = subprocess.check_output(cmd)
    n = len(raw) // (160*90*3)
    arr = np.frombuffer(raw[:n*160*90*3], dtype=np.uint8).reshape((n, 90, 160, 3)).astype(np.float32)
    r, g, b = arr[:,:,:,0], arr[:,:,:,1], arr[:,:,:,2]
    luma = float((0.2126*r + 0.7152*g + 0.0722*b).mean())
    warm = float((r.mean() - b.mean()))
    return {'shotNum': it['shotNum'], 'act': it['act'], 'luma': round(luma, 2), 'warmth': round(warm, 2)}
with ThreadPoolExecutor(max_workers=6) as ex:
    out = list(ex.map(measure_one, items))
print(json.dumps(out))
`;
  const res = execFileSync(PYTHON, ['-c', pyCode], {
    input: JSON.stringify({
      ffmpeg: FFMPEG,
      items: shots.map(s => ({ shotNum: s.shotNum, act: s.act, file: s.file })),
    }),
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  const stats = JSON.parse(res);
  const actIds = Array.from(new Set(stats.map(x => x.act))).sort((a, b) => a - b);
  const actTargets = {};
  for (const act of actIds) {
    const sub = stats.filter(x => x.act === act);
    const lumas = sub.map(x => x.luma).sort((a, b) => a - b);
    const warms = sub.map(x => x.warmth).sort((a, b) => a - b);
    actTargets[act] = {
      targetLuma: lumas[Math.floor(lumas.length / 2)],
      targetWarmth: warms[Math.floor(warms.length / 2)],
    };
  }
  const gradeMap = new Map();
  for (const st of stats) {
    const tgt = actTargets[st.act];
    const dLuma = tgt.targetLuma - st.luma;
    const dWarm = tgt.targetWarmth - st.warmth;
    const brightness = Math.max(-0.085, Math.min(0.085, (dLuma / 255.0) * 0.72));
    const wb = Math.max(-0.095, Math.min(0.095, (dWarm / 255.0) * 0.65));
    gradeMap.set(st.shotNum, {
      origLuma: st.luma,
      origWarmth: st.warmth,
      targetLuma: tgt.targetLuma,
      targetWarmth: tgt.targetWarmth,
      brightness: Number(brightness.toFixed(4)),
      wb: Number(wb.toFixed(4)),
    });
  }
  return { actTargets, gradeMap };
}

function concatHardCutsCopyMov(clips, outMov) {
  const listFile = outMov + '.concat.txt';
  const lines = clips.map(c => `file '${c.file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(listFile, lines.join('\n') + '\n', 'utf8');
  runWithLogs(FFMPEG, [
    '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
    '-c', 'copy',
    outMov,
  ]);
  return probe(outMov);
}

function buildEpisodeEdlFromConformed(conformed, sceneSpecs) {
  const fpsNum = 24;
  const fpsDen = 1;
  const manifestShots = [];
  const takesMap = {};

  for (let i = 0; i < conformed.length; i += 1) {
    const c = conformed[i];
    const nextSpec = sceneSpecs[i + 1] || null;
    const rawFrames = Math.max(24, c.nbFrames || Math.round(c.duration * fpsNum));

    let transitionToNext = { type: 'hard_cut', duration_frames: 0 };
    if (nextSpec) {
      if (nextSpec.transitionIn === 'ACT_DISSOLVE') {
        transitionToNext = { type: 'dissolve', duration_frames: 16, alignment: 'center', tail_handle_frames: 8, head_handle_frames: 8 };
      } else if (nextSpec.transitionIn === 'VFX_SMOKE_XFADE') {
        transitionToNext = { type: 'smoke_xfade', duration_frames: 5, alignment: 'center', tail_handle_frames: 3, head_handle_frames: 2, baked: true };
      }
    }

    const headPad = i > 0 && sceneSpecs[i].transitionIn === 'ACT_DISSOLVE' ? 8 : (i > 0 && sceneSpecs[i].transitionIn === 'VFX_SMOKE_XFADE' ? 2 : 0);
    const tailPad = transitionToNext.tail_handle_frames || 0;
    const usableTotal = Math.max(rawFrames, headPad + tailPad + 24);
    const sourceIn = headPad;
    const sourceOut = usableTotal - tailPad;

    const takeId = `take_${c.label}_v2_conformed`;
    manifestShots.push({
      shot_id: c.label,
      act_id: `act_${c.act}`,
      selected_take_id: takeId,
      source_in_frame: sourceIn,
      source_out_frame: sourceOut,
      dialogue_required: c.dialogueRequired,
      audio_policy: c.audioPolicy,
      transition_to_next: transitionToNext,
    });
    takesMap[takeId] = {
      take_id: takeId,
      shot_id: c.label,
      artifact_path: c.file,
      sha256: fs.existsSync(c.file) ? sha256File(c.file) : null,
      source_total_frames: usableTotal,
      approval_status: 'IMPORTED_UNVERIFIED',
    };
  }

  return compileEdl(
    {
      episode_id: 'BRUNO_EP01_V2',
      title: 'BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p',
      fps_num: fpsNum,
      fps_den: fpsDen,
      resolution: { width: 1920, height: 1080 },
      audio_sample_rate: 48000,
      ordered_shot_ids: manifestShots.map(s => s.shot_id),
      shots: manifestShots,
    },
    takesMap,
    { mode: 'draft_preview' }
  );
}

async function main() {
  const tStart = Date.now();
  const polLoaded = loadPolicyWithHash(CFG.policyPath);
  if (!polLoaded.ok) {
    console.error(JSON.stringify({ verdict: 'BLOCKED', exit_code: EXIT_CODES.BLOCKED, code: polLoaded.code, path: CFG.policyPath }, null, 2));
    process.exit(EXIT_CODES.BLOCKED);
  }
  const policy = polLoaded.policy;

  const sceneSpecs = loadSceneSpecs();
  if (!sceneSpecs.length) {
    console.error(JSON.stringify({ verdict: 'BLOCKED', exit_code: EXIT_CODES.BLOCKED, code: 'SCENES_MANIFEST_MISSING', path: SCENES_MANIFEST_PATH }, null, 2));
    process.exit(EXIT_CODES.BLOCKED);
  }

  const enc = detectHardwareEncoder();
  if (!enc) {
    console.error(JSON.stringify({ verdict: 'BLOCKED', exit_code: EXIT_CODES.BLOCKED, code: 'NO_WORKING_H264_ENCODER' }, null, 2));
    process.exit(EXIT_CODES.BLOCKED);
  }

  const inputCheck = validateInputClipsFailClosed(sceneSpecs, polLoaded.policy_version);
  if (inputCheck.failures.length > 0 || inputCheck.blocked.length > 0) {
    const verdict = inputCheck.failures.length > 0 ? 'FAIL' : 'BLOCKED';
    const failPayload = {
      verdict,
      exit_code: EXIT_CODES[verdict],
      code: inputCheck.failures.length > 0 ? 'INPUT_CLIP_VALIDATION_FAILED' : 'INPUT_CLIP_BLOCKED',
      shotsExpected: sceneSpecs.length,
      shotsValid: inputCheck.list.length,
      failures: inputCheck.failures,
      blocked: inputCheck.blocked,
    };
    console.error(JSON.stringify(failPayload, null, 2));
    process.exit(EXIT_CODES[verdict]);
  }

  if (DRY_RUN) {
    console.log(JSON.stringify({
      verdict: 'REVIEW',
      exit_code: EXIT_CODES.REVIEW,
      dry_run: true,
      mutations_performed: 0,
      encoder_selected: enc.name,
      policy_version: polLoaded.policy_version,
      policy_hash: polLoaded.policy_hash,
      shots_input_valid: inputCheck.list.length,
      note: 'Dry-run validated inputs without rendering or writing outputs; full QA & human approval required for release PASS.',
    }, null, 2));
    process.exit(EXIT_CODES.REVIEW);
  }

  fs.mkdirSync(WORK_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(NLE_DIR, { recursive: true });
  fs.mkdirSync(QC_DIR, { recursive: true });

  const shots = inputCheck.list;
  const tColor0 = Date.now();
  const { actTargets, gradeMap } = measurePerActColorGrades(shots);
  const colorSec = ((Date.now() - tColor0) / 1000).toFixed(1);

  // Step 1: Parallel Hardware-Accelerated Conform (fail-closed on missing dialogue audio!)
  const tConf0 = Date.now();
  const conformed = await runPool(shots, CONFORM_CONCURRENCY, async (s) => {
    const info = s.info;
    const trimStart = info.duration > 3.0 ? 0.20 : 0.0;
    const trimEnd = info.duration > 3.0 ? 0.20 : 0.0;
    const keepDur = Math.max(1.5, info.duration - trimStart - trimEnd);
    const movPath = path.join(WORK_DIR, `v2_c_${String(s.shotNum).padStart(3, '0')}.mov`);
    const g = gradeMap.get(s.shotNum);

    const vf = [
      'scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos',
      'pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black',
      'fps=24',
      `eq=brightness=${g.brightness}:contrast=1.03:saturation=1.05:gamma=1.0`,
      `colorbalance=rs=${g.wb}:rm=${(g.wb * 0.7).toFixed(4)}:bs=${(-g.wb).toFixed(4)}:bm=${(-g.wb * 0.7).toFixed(4)}`,
      `format=${enc.pixFmt}`,
    ].join(',');

    const fadeOutStart = Math.max(0.1, keepDur - 0.07).toFixed(3);
    const af = [
      'aresample=48000',
      'aformat=channel_layouts=stereo',
      'highpass=f=90',
      'lowpass=f=13500',
      'dynaudnorm=f=150:g=13:p=0.88:m=5',
      'loudnorm=I=-16:TP=-2.0:LRA=11',
      'afade=t=in:st=0:d=0.06',
      `afade=t=out:st=${fadeOutStart}:d=0.07`,
    ].join(',');

    const args = ['-y', '-v', 'error', '-ss', trimStart.toFixed(3), '-t', keepDur.toFixed(3), '-i', s.file];
    if (info.hasAudio) {
      args.push('-vf', vf, '-af', af, '-r', '24', '-fps_mode', 'cfr', ...enc.args, '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', movPath);
    } else if (s.audioPolicy === 'silent_intentional') {
      // ONLY allowed when manifest explicitly declares audio_policy='silent_intentional' (PP-05)
      args.push('-f', 'lavfi', '-t', keepDur.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-map', '0:v:0', '-map', '1:a:0', '-vf', vf, '-r', '24', '-fps_mode', 'cfr', ...enc.args, '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', movPath);
    } else {
      throw new Error(`MISSING_REQUIRED_AUDIO on ${s.label} (audio_policy=${s.audioPolicy})`);
    }
    await runAsync(FFMPEG, args);
    const p2 = probe(movPath);
    return { ...p2, shotNum: s.shotNum, label: s.label, act: s.act, dialogueRequired: s.dialogueRequired, audioPolicy: s.audioPolicy, origName: `${s.label}.mp4`, gradeApplied: g };
  });
  const conformSec = ((Date.now() - tConf0) / 1000).toFixed(1);

  // Step 2: Assemble Acts dynamically from manifest act groupings
  const tAsm0 = Date.now();
  const actNums = Array.from(new Set(conformed.map(c => c.act))).sort((a, b) => a - b);
  const actMovs = [];
  for (const actNum of actNums) {
    const actClips = conformed.filter(c => c.act === actNum);
    const outMov = path.join(WORK_DIR, `v2_act${actNum}.mov`);
    const smokeSplitIdx = actClips.findIndex((c, idx) => idx > 0 && sceneSpecs[c.shotNum - 1]?.transitionIn === 'VFX_SMOKE_XFADE');
    if (smokeSplitIdx > 0) {
      const partA = actClips.slice(0, smokeSplitIdx);
      const partB = actClips.slice(smokeSplitIdx);
      const movA = path.join(WORK_DIR, `act${actNum}_partA.mov`);
      const movB = path.join(WORK_DIR, `act${actNum}_partB.mov`);
      const infoA = concatHardCutsCopyMov(partA, movA);
      concatHardCutsCopyMov(partB, movB);
      const xDur = 0.20;
      const off = Math.max(0.5, infoA.duration - xDur);
      const fg = [
        `[0:v][1:v]xfade=transition=fade:duration=${xDur.toFixed(3)}:offset=${off.toFixed(3)},format=${enc.pixFmt}[vout]`,
        `[0:a][1:a]acrossfade=d=${xDur.toFixed(3)}:c1=tri:c2=tri[aout]`,
      ].join(';');
      runWithLogs(FFMPEG, [
        '-y', '-i', movA, '-i', movB,
        '-filter_complex', fg, '-map', '[vout]', '-map', '[aout]',
        '-r', '24', '-fps_mode', 'cfr', ...enc.args,
        '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', outMov,
      ]);
      actMovs.push({ actNum, file: outMov, info: probe(outMov) });
    } else {
      actMovs.push({ actNum, file: outMov, info: concatHardCutsCopyMov(actClips, outMov) });
    }
  }

  const actX = 0.65;
  const visualAndBus1Mov = path.join(WORK_DIR, 'v2_timeline_v_bus1.mov');
  const actEndSecs = [];
  if (actMovs.length === 1) {
    fs.copyFileSync(actMovs[0].file, visualAndBus1Mov);
  } else {
    const joinInputs = actMovs.flatMap(a => ['-i', a.file]);
    const vfSteps = [];
    const afSteps = [];
    let curDur = actMovs[0].info.duration;
    let prevV = '[0:v]';
    let prevA = '[0:a]';
    for (let i = 1; i < actMovs.length; i += 1) {
      const off = Math.max(1.0, curDur - actX);
      actEndSecs.push(off + actX / 2.0);
      const outV = i === actMovs.length - 1 ? '[vall]' : `[v0${i}]`;
      const outA = i === actMovs.length - 1 ? '[bus1_raw]' : `[a0${i}]`;
      vfSteps.push(`${prevV}[${i}:v]xfade=transition=dissolve:duration=${actX.toFixed(3)}:offset=${off.toFixed(3)}${outV}`);
      afSteps.push(`${prevA}[${i}:a]acrossfade=d=${actX.toFixed(3)}:c1=tri:c2=tri${outA}`);
      curDur = off + actMovs[i].info.duration;
      prevV = outV;
      prevA = outA;
    }
    const fadeOutVStart = Math.max(1.0, curDur - 1.20).toFixed(3);
    vfSteps.push(`[vall]fade=t=in:st=0:d=0.40,fade=t=out:st=${fadeOutVStart}:d=1.20,format=${enc.pixFmt}[vfinal]`);
    runWithLogs(FFMPEG, [
      '-y', '-v', 'error', ...joinInputs,
      '-filter_complex', [...vfSteps, ...afSteps].join(';'),
      '-map', '[vfinal]', '-map', '[bus1_raw]',
      '-r', '24', '-fps_mode', 'cfr', ...enc.args,
      '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
      visualAndBus1Mov,
    ]);
  }
  const tlProbe = probe(visualAndBus1Mov);
  const asmSec = ((Date.now() - tAsm0) / 1000).toFixed(1);

  // Step 3: Export 4 Stems (Bus1_Dialogue, Bus2_Ambience, Bus3_Music3Act, FINAL_REFERENCE_MIX.wav) + FCP7 XML via edl-compiler & nle-export
  const stemDlg = path.join(NLE_DIR, 'Bus1_Dialogue.wav');
  const stemAmb = path.join(NLE_DIR, 'Bus2_Ambience.wav');
  const stemMus = path.join(NLE_DIR, 'Bus3_Music3Act.wav');
  const stemRef = path.join(NLE_DIR, 'FINAL_REFERENCE_MIX.wav');
  runWithLogs(FFMPEG, ['-y', '-v', 'error', '-i', visualAndBus1Mov, '-vn', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', stemDlg]);

  const act1EndSec = actEndSecs[0] ?? tlProbe.duration / 3;
  const act2EndSec = actEndSecs[1] ?? (2 * tlProbe.duration) / 3;
  if (fs.existsSync(SCORE_SCRIPT)) {
    run(PYTHON, [
      SCORE_SCRIPT,
      '--duration', (tlProbe.duration + 0.25).toFixed(3),
      '--act1-end', act1EndSec.toFixed(3),
      '--act2-end', act2EndSec.toFixed(3),
      '--out-music', stemMus,
      '--out-ambience', stemAmb,
    ]);
  } else {
    runWithLogs(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-t', tlProbe.duration.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-c:a', 'pcm_s16le', stemMus]);
    runWithLogs(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-t', tlProbe.duration.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-c:a', 'pcm_s16le', stemAmb]);
  }

  // Step 4: Mix 3-Bus Audio Spine with -8 dB Sidechain Auto-Ducking
  const mixedAudioWav = path.join(WORK_DIR, 'v2_master_audio_pre_norm.wav');
  const mixFilter = [
    '[0:a]asplit=2[dlg_main][dlg_sc]',
    '[1:a]volume=0.22[mus_lvl]',
    '[mus_lvl][dlg_sc]sidechaincompress=threshold=0.03:ratio=4.5:attack=45:release=380:makeup=1[mus_ducked]',
    '[2:a]volume=0.70[amb_lvl]',
    '[dlg_main][mus_ducked][amb_lvl]amix=inputs=3:duration=first:dropout_transition=2:normalize=0[mix_raw]',
    `[mix_raw]alimiter=limit=0.92:attack=5:release=50,afade=t=in:st=0:d=0.35,afade=t=out:st=${Math.max(1.0, tlProbe.duration - 1.60).toFixed(3)}:d=1.60[mix_out]`,
  ].join(';');
  runWithLogs(FFMPEG, [
    '-y', '-v', 'error', '-i', stemDlg, '-i', stemMus, '-i', stemAmb,
    '-filter_complex', mixFilter, '-map', '[mix_out]',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    mixedAudioWav,
  ]);

  // Step 5: Two-Pass FFmpeg loudnorm + Stream-Copy Video Mux
  const p1 = spawnSync(FFMPEG, [
    '-hide_banner', '-i', mixedAudioWav,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', '-',
  ], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  const jm = (p1.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  let loudFilter = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  if (jm) {
    const m = JSON.parse(jm[0]);
    loudFilter = [
      'loudnorm=I=-14:TP=-1.5:LRA=11:linear=true',
      `measured_i=${m.input_i}`,
      `measured_tp=${m.input_tp}`,
      `measured_lra=${m.input_lra}`,
      `measured_thresh=${m.input_thresh}`,
      `offset=${m.target_offset}`,
    ].join(':');
  }

  const finalMasterMp4 = path.join(OUT_DIR, 'BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4');
  runWithLogs(FFMPEG, [
    '-y', '-v', 'error', '-i', visualAndBus1Mov, '-i', mixedAudioWav,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy',
    '-af', loudFilter,
    '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    finalMasterMp4,
  ]);
  // Export FINAL_REFERENCE_MIX.wav post-loudnorm
  runWithLogs(FFMPEG, ['-y', '-v', 'error', '-i', finalMasterMp4, '-vn', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', stemRef]);

  // Export Frame-Exact EDL + FCP7 XMEML v4 with real <transitionitem> & 0-frame drift (F12)
  const compiledEdlRes = buildEpisodeEdlFromConformed(conformed, sceneSpecs);
  const premiereXml = path.join(NLE_DIR, 'BRUNO_EP01_V2_PREMIERE.xml');
  const nleManifestPath = path.join(NLE_DIR, 'BRUNO_EP01_V2_NLE_MANIFEST.json');
  const masterSha256 = sha256File(finalMasterMp4);
  let nleExportRes = null;
  if (compiledEdlRes.ok) {
    nleExportRes = exportNlePackage({
      edl: compiledEdlRes.edl,
      stems: [
        { name: 'Bus1_Dialogue', role: 'dialogue', file: stemDlg, gain_stage: 'pre_duck', dialogue_clean_verified: false },
        { name: 'Bus2_Ambience', role: 'ambience', file: stemAmb, gain_stage: 'pre_duck', dialogue_clean_verified: false },
        { name: 'Bus3_Music', role: 'music', file: stemMus, gain_stage: 'pre_duck', dialogue_clean_verified: false },
        { name: 'FINAL_REFERENCE_MIX.wav', role: 'reference_mix', file: stemRef, gain_stage: 'post_duck', dialogue_clean_verified: false },
      ],
      masterRef: { file: finalMasterMp4, sha256: masterSha256 },
      targetNle: 'premiere_fcp7_v4',
      outXmlPath: premiereXml,
      outManifestPath: nleManifestPath,
      packageRoot: OUT_DIR,
    });
  }

  // Step 6: Fail-Closed Technical Audit (Decode + Runtime Policy + Loudness -15..-13 LUFS / <= -1.0 dBTP)
  const masterVal = validateVideoMedia(finalMasterMp4, {
    ffprobeBin: FFPROBE,
    ffmpegBin: FFMPEG,
    fullDecode: true,
    dialogueRequired: true,
    audioPolicy: 'dialogue_required',
    policyVersion: polLoaded.policy_version,
  });
  const decodeOk = masterVal.verdict === 'PASS' && masterVal.full_decode_ok === true;
  const finalInfo = probe(finalMasterMp4);

  const pCheck = spawnSync(FFMPEG, [
    '-hide_banner', '-i', finalMasterMp4,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', '-',
  ], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  const flm = (pCheck.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  const finalLoud = flm ? JSON.parse(flm[0]) : null;
  const measuredLufs = finalLoud ? Number(finalLoud.input_i) : null;
  const measuredTp = finalLoud ? Number(finalLoud.input_tp) : null;

  const minLufs = Number(policy.audio?.loudness_min_lufs ?? -15.0);
  const maxLufs = Number(policy.audio?.loudness_max_lufs ?? -13.0);
  const maxTp = Number(policy.audio?.true_peak_max_dbtp ?? -1.0);
  const loudnessOk = measuredLufs !== null && measuredTp !== null && measuredLufs >= minLufs && measuredLufs <= maxLufs && measuredTp <= maxTp;

  const minDur = Number(policy.runtime?.min_duration_sec ?? 174.6);
  const maxDur = Number(policy.runtime?.max_duration_sec ?? 185.4);
  const runtimeInPolicy = finalInfo.duration >= minDur && finalInfo.duration <= maxDur;
  const runtimeVerdict = runtimeInPolicy ? 'PASS' : (RUNTIME_MODE === 'legacy_review' ? 'REVIEW' : 'FAIL');

  const technicalChecks = [
    { check_id: 'technical.decode', verdict: decodeOk ? 'PASS' : 'FAIL' },
    { check_id: 'technical.loudness', verdict: finalLoud ? (loudnessOk ? 'PASS' : 'FAIL') : 'BLOCKED', observed: { lufs: measuredLufs, true_peak_dbtp: measuredTp } },
    { check_id: 'technical.runtime_policy', verdict: runtimeVerdict, observed: { duration_sec: Number(finalInfo.duration.toFixed(2)) }, expected: { min_sec: minDur, max_sec: maxDur } },
    { check_id: 'postprod.edl_and_nle', verdict: compiledEdlRes.ok && nleExportRes?.ok ? 'PASS' : 'FAIL' },
  ];
  const technicalVerdict = aggregateVerdicts(technicalChecks.map(c => c.verdict));
  // Post-production script alone NEVER grants semantic QA or pilot human master approval!
  const overallVerdict = aggregateVerdicts([technicalVerdict, 'REVIEW']);
  const exitCode = EXIT_CODES[overallVerdict];

  const totalSec = Number(((Date.now() - tStart) / 1000).toFixed(2));
  const report = {
    schema_version: '3.1.0',
    version: 'V3.1_FAIL_CLOSED_POSTPROD_CANDIDATE',
    policy_version: polLoaded.policy_version,
    policy_hash: polLoaded.policy_hash,
    technicalVerdict,
    verdict: overallVerdict,
    exit_code: exitCode,
    ok: overallVerdict === 'PASS',
    shotsConformed: conformed.length,
    shotsTechnicalPass: decodeOk ? conformed.length : 0,
    shotsSemanticPass: 0,
    shotsApproved: 0,
    masterSha256,
    edlHash: compiledEdlRes.edl?.edl_hash || null,
    checks: technicalChecks,
    turboBenchmark: {
      encoderUsed: enc.name,
      conformWorkers: CONFORM_CONCURRENCY,
      colorMeasureSec: Number(colorSec),
      parallelConformSec: Number(conformSec),
      timelineAssembleSec: Number(asmSec),
      totalPostProdSec: totalSec,
    },
    nleHybridExport: {
      premiereResolveXml: premiereXml,
      relinkManifest: nleManifestPath,
      frameDrift: nleExportRes?.manifest?.frame_drift ?? null,
      transitionItemsEmitted: nleExportRes?.manifest?.transition_items_emitted ?? 0,
      unsupportedEffects: nleExportRes?.manifest?.unsupported_effects ?? [],
      audioStems: [stemDlg, stemAmb, stemMus, stemRef],
    },
    actColorTargets: actTargets,
    clipsUsed: conformed.map(c => ({ orig: c.origName, shotNum: c.shotNum, act: c.act, trimmedDurSec: Number(c.duration.toFixed(2)), gradeApplied: c.gradeApplied })),
    outputMaster: finalMasterMp4,
    masterMetadata: {
      durationSec: Number(finalInfo.duration.toFixed(2)),
      resolution: `${finalInfo.width}x${finalInfo.height}`,
      fps: finalInfo.fps,
      avgFps: finalInfo.avgFps,
      pixFmt: finalInfo.pixFmt,
      colorSpace: finalInfo.colorSpace,
      sampleRate: finalInfo.sampleRate,
      sizeMB: Number((finalInfo.bytes / (1024 * 1024)).toFixed(2)),
      loudnessIntegratedLUFS: measuredLufs,
      loudnessTruePeakDBTP: measuredTp,
      loudnessLRA: finalLoud ? Number(finalLoud.input_lra) : null,
      fullStreamDecodeOk: decodeOk,
    },
  };
  fs.writeFileSync(path.join(OUT_DIR, 'v2_post_production_report.json'), JSON.stringify(report, null, 2));

  if (overallVerdict === 'PASS') {
    console.log('=== 1STUDIO V3.1 MASTER COMPLETE ===');
  } else {
    console.log(`=== 1STUDIO V3.1 POSTPROD CANDIDATE ENDED WITH VERDICT=${overallVerdict} (exit ${exitCode}) ===`);
  }
  console.log(JSON.stringify({ verdict: overallVerdict, technicalVerdict, exit_code: exitCode, masterSha256, shotsConformed: report.shotsConformed, checks: technicalChecks }, null, 2));
  process.exit(exitCode);
}

main().catch(e => {
  console.error('[v3.1-postprod] FATAL:', e.message);
  process.exit(EXIT_CODES.ERROR);
});
