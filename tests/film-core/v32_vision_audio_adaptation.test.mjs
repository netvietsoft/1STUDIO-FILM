/**
 * 1STUDIO-FILM V3.2 Independent QA & Regression Suite — Vision, Audio QC, Contact Sheet,
 * Calibration Corpus v2 & Novel-to-Film Adaptation Pipeline (API + Unified CLI)
 *
 * Pure Node.js v20+ built-ins + local FFmpeg/Python ONLY — ZERO external npm dependencies,
 * ZERO hardcoded drive paths, 100% $0 offline. All temp files live in os.tmpdir() and are removed in after().
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

import { validateV31Contract } from '../../TOOLS/film-core/contracts/index.mjs';
import { extractVideoFrames, observeVideoFrames } from '../../TOOLS/film-core/quality/vision/vision-observer.mjs';
import {
  validateHumanVerdictRecord,
  recordHumanVerdict,
  loadCorpusV2,
  evaluateCalibrationCorpus,
} from '../../TOOLS/film-core/quality/calibration.mjs';
import {
  importSourceWork,
  analyzeStoryGraph,
  planAdaptation,
  compileScreenplayAndShots,
  computeSourceRebaseImpact,
} from '../../TOOLS/film-core/adaptation/index.mjs';
import { validateImageMedia, sha256File } from '../../TOOLS/film-core/postprod/media-validator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');
const FILM_CORE_CLI = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'cli.mjs');

let tmpDir;

function makeSubDir(prefix) {
  const dir = path.join(tmpDir, `${prefix}_${crypto.randomBytes(3).toString('hex')}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function runFilmCoreCli(args, { env = {} } = {}) {
  const res = spawnSync(process.execPath, [FILM_CORE_CLI, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 180000,
    maxBuffer: 50 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  let json = null;
  try {
    json = JSON.parse(String(res.stdout || '').trim());
  } catch {
    json = null;
  }
  return { status: res.status, stdout: res.stdout, stderr: res.stderr, json };
}

// Pure Node.js spec-compliant PNG generator (zero external dependencies)
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function makePngBuffer(width, height, [r, g, b]) {
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    for (let x = 0; x < width; x += 1) {
      const off = y * stride + 1 + x * 3;
      raw[off] = (r + x * 2) & 0xff;
      raw[off + 1] = (g + y * 3) & 0xff;
      raw[off + 2] = b & 0xff;
    }
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-core-v32-vaa-'));
});

after(() => {
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe('V3.2 Vision Observer, Audio Spectral QC, Contact Sheet, Calibration v2 & Novel-to-Film Pipeline', () => {
  test('V32-01-VISION: extractVideoFrames real frame_sha256, local_deterministic detects JUMP_CUT_MAD_SPIKE (vlm_semantic_verified=false), vlm_http dryRun + mock fetcher + VLM_PROVENANCE_MISMATCH, and cli.mjs vision-qa exit 0', async () => {
    const dir = makeSubDir('v32_01_vision');
    const jumpCutVideo = path.join(dir, 'two_scene_jumpcut.mp4');

    // Synthesize 2-scene 3s video with sudden bright-white -> dark-blue jump cut at t=1.5s
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'color=c=white:s=320x180:r=24:d=1.5',
        '-f', 'lavfi', '-i', 'color=c=navy:s=320x180:r=24:d=1.5',
        '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v]',
        '-map', '[v]',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-r', '24', '-fps_mode', 'cfr',
        jumpCutVideo,
      ],
      { windowsHide: true }
    );

    // 1. extractVideoFrames returns real on-disk frames with exact matching frame_sha256
    const framesDir = path.join(dir, 'extracted_frames');
    const extRes = extractVideoFrames({
      videoPath: jumpCutVideo,
      outDir: framesDir,
      fps: 2,
      maxFrames: 10,
      madPeaks: 3,
      shotId: 'SHOT_V32_01',
      takeId: 'TK01',
    });
    assert.equal(extRes.ok, true, `extractVideoFrames failed: ${JSON.stringify(extRes)}`);
    assert.equal(extRes.verdict, 'PASS');
    assert.ok(Array.isArray(extRes.frames) && extRes.frames.length >= 3);
    for (const f of extRes.frames) {
      assert.ok(fs.existsSync(f.file_path), `Extracted frame missing on disk: ${f.file_path}`);
      assert.equal(sha256File(f.file_path), f.frame_sha256, `frame_sha256 mismatch for ${f.filename}`);
    }

    // 2. observeVideoFrames({ backend: 'local_deterministic' }) detects JUMP_CUT_MAD_SPIKE & ALWAYS tags vlm_semantic_verified=false
    const localObs = await observeVideoFrames({
      videoPath: jumpCutVideo,
      outDir: path.join(dir, 'obs_local'),
      backend: 'local_deterministic',
      fps: 2,
      maxFrames: 10,
      madPeaks: 3,
      shotManifest: { shot_id: 'SHOT_V32_01', take_id: 'TK01' },
    });
    assert.equal(localObs.ok, true);
    assert.equal(localObs.verdict, 'PASS');
    assert.equal(localObs.exit_code, 0);
    assert.equal(localObs.observer_mode, 'local_deterministic');
    assert.equal(localObs.vlm_semantic_verified, false, 'local_deterministic MUST NEVER falsely claim VLM semantic verification');
    assert.ok(localObs.observations.every((o) => o.vlm_semantic_verified === false));
    assert.ok(
      Array.isArray(localObs.anomalies) && localObs.anomalies.some((a) => a.code === 'JUMP_CUT_MAD_SPIKE'),
      `Expected JUMP_CUT_MAD_SPIKE anomaly on jump-cut video, got ${JSON.stringify(localObs.anomalies)}`
    );

    // 3. observeVideoFrames({ backend: 'vlm_http', vlmConfig: { dryRun: true } }) works $0 offline
    const dryRes = await observeVideoFrames({
      videoPath: jumpCutVideo,
      outDir: path.join(dir, 'obs_dry'),
      backend: 'vlm_http',
      fps: 2,
      maxFrames: 6,
      vlmConfig: { dryRun: true, model: 'test-offline-vlm' },
    });
    assert.equal(dryRes.ok, true);
    assert.equal(dryRes.code, 'VLM_DRY_RUN');
    assert.equal(dryRes.vlm_semantic_verified, false);
    assert.ok(Array.isArray(dryRes.dry_run_payload?.frames) && dryRes.dry_run_payload.frames.length >= 3);

    // 4. vlm_http with mock vlmFetcher returning exact frame_sha256 -> PASS (vlm_semantic_verified=true)
    const mockGoodRes = await observeVideoFrames({
      videoPath: jumpCutVideo,
      outDir: path.join(dir, 'obs_vlm_ok'),
      backend: 'vlm_http',
      fps: 2,
      maxFrames: 6,
      vlmConfig: { model: 'mock-vlm-v1' },
      vlmFetcher: async (_url, opts) => {
        const reqBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            observations: reqBody.frames.map((fr) => ({
              frame_index: fr.frame_index,
              frame_sha256: fr.frame_sha256,
              clear_entities: 2,
              confidence: 0.94,
              bounding_boxes: [{ label: 'bruno', x: 10, y: 10, w: 60, h: 80, confidence: 0.94 }],
            })),
          }),
        };
      },
    });
    assert.equal(mockGoodRes.ok, true, `vlm_http mock pass failed: ${JSON.stringify(mockGoodRes)}`);
    assert.equal(mockGoodRes.verdict, 'PASS');
    assert.equal(mockGoodRes.exit_code, 0);
    assert.equal(mockGoodRes.vlm_semantic_verified, true);
    assert.equal(mockGoodRes.observations.length, mockGoodRes.frames.length);

    // 5. vlm_http mock returning mismatched frame_sha256 -> fail-closed BLOCKED / VLM_PROVENANCE_MISMATCH
    const mockTamperRes = await observeVideoFrames({
      videoPath: jumpCutVideo,
      outDir: path.join(dir, 'obs_vlm_tamper'),
      backend: 'vlm_http',
      fps: 2,
      maxFrames: 6,
      vlmConfig: { model: 'mock-vlm-v1' },
      vlmFetcher: async (_url, opts) => {
        const reqBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            observations: [
              {
                frame_index: reqBody.frames[0].frame_index,
                frame_sha256: sha256Hex('spoofed_different_frame_hash'),
                clear_entities: 2,
              },
            ],
          }),
        };
      },
    });
    assert.equal(mockTamperRes.ok, false);
    assert.equal(mockTamperRes.verdict, 'BLOCKED');
    assert.equal(mockTamperRes.exit_code, 4);
    assert.equal(mockTamperRes.code, 'VLM_PROVENANCE_MISMATCH');
    assert.equal(mockTamperRes.vlm_semantic_verified, false);

    // 6. Unified CLI: node TOOLS/film-core/cli.mjs vision-qa -> exit 0
    const cliOutJson = path.join(dir, 'vision_cli_out.json');
    const cliRes = runFilmCoreCli([
      'vision-qa',
      '--video', jumpCutVideo,
      '--out-dir', path.join(dir, 'cli_frames'),
      '--shot-id', 'SHOT_CLI_01',
      '--out', cliOutJson,
    ]);
    assert.equal(cliRes.status, 0, `cli.mjs vision-qa failed: ${cliRes.stdout} ${cliRes.stderr}`);
    assert.equal(cliRes.json?.verdict, 'PASS');
    assert.equal(cliRes.json?.vlm_semantic_verified, false);
    assert.ok(fs.existsSync(cliOutJson));
  });

  test('V32-02-AUDIO: audio-qa PASS on silence & clean speech, FAIL (exit 2 FC_UNWANTED_BGM) on 1320Hz music & -40dBFS undertone under speech when bgm_expected=false, PASS when bgm_expected=true, ASR offline disabled by default', () => {
    const dir = makeSubDir('v32_02_audio');

    // (a) Silence WAV
    const silenceWav = path.join(dir, 'silence.wav');
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=2', '-c:a', 'pcm_s16le', silenceWav],
      { windowsHide: true }
    );
    const resSil = runFilmCoreCli(['audio-qa', '--input', silenceWav, '--bgm-expected', 'false']);
    assert.equal(resSil.status, 0, `Silence audio-qa failed: ${resSil.stdout} ${resSil.stderr}`);
    assert.equal(resSil.json?.verdict, 'PASS');
    assert.equal(resSil.json?.unwanted_bgm_detected, false);
    assert.equal(resSil.json?.asr?.mode, 'disabled_offline_ci');

    // (b) Clean speech-like broadband bursts (intermittent voice-band noise pulses ~ -18 dBFS, no steady tonal music)
    const speechWav = path.join(dir, 'clean_speech_like.wav');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.35:r=48000:d=3',
        '-af', "highpass=f=300,lowpass=f=3000,volume='if(lt(mod(t,0.7),0.45),1,0.02)':eval=frame",
        '-c:a', 'pcm_s16le',
        speechWav,
      ],
      { windowsHide: true }
    );
    const resSpeech = runFilmCoreCli(['audio-qa', '--input', speechWav, '--bgm-expected', 'false']);
    assert.equal(resSpeech.status, 0, `Clean speech-like audio-qa failed: ${resSpeech.stdout} ${resSpeech.stderr}`);
    assert.equal(resSpeech.json?.verdict, 'PASS');
    assert.equal(resSpeech.json?.unwanted_bgm_detected, false);
    assert.equal(resSpeech.json?.asr?.mode, 'disabled_offline_ci');

    // (c) 1320 Hz music tone -> bgm_expected=false => FAIL (exit 2, FC_UNWANTED_BGM); bgm_expected=true => PASS (exit 0)
    const musicWav = path.join(dir, 'music_1320hz.wav');
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1320:sample_rate=48000:duration=3,volume=0.5', '-c:a', 'pcm_s16le', musicWav],
      { windowsHide: true }
    );
    const resMusFail = runFilmCoreCli(['audio-qa', '--input', musicWav, '--bgm-expected', 'false']);
    assert.equal(resMusFail.status, 2, `1320Hz music with bgm_expected=false MUST exit 2, got ${resMusFail.status}: ${resMusFail.stdout}`);
    assert.equal(resMusFail.json?.verdict, 'FAIL');
    assert.equal(resMusFail.json?.code, 'FC_UNWANTED_BGM');
    assert.ok(resMusFail.json?.reason_codes?.includes('FC_UNWANTED_BGM'));
    assert.equal(resMusFail.json?.unwanted_bgm_detected, true);
    assert.equal(resMusFail.json?.asr?.mode, 'disabled_offline_ci');

    const resMusAllowed = runFilmCoreCli(['audio-qa', '--input', musicWav, '--bgm-expected', 'true']);
    assert.equal(resMusAllowed.status, 0, `1320Hz music with bgm_expected=true MUST exit 0, got ${resMusAllowed.status}: ${resMusAllowed.stdout}`);
    assert.equal(resMusAllowed.json?.verdict, 'PASS');
    assert.equal(resMusAllowed.json?.bgm_detected, true);
    assert.equal(resMusAllowed.json?.unwanted_bgm_detected, false);

    // (d) Quiet -40 dBFS 1320 Hz BGM undertone underneath louder speech-like bursts (sine default is -18 dBFS, so volume=-22dB => -40 dBFS!)
    const undertoneWav = path.join(dir, 'speech_plus_minus40db_bgm.wav');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-i', speechWav,
        '-f', 'lavfi', '-i', 'sine=frequency=1320:sample_rate=48000:duration=3,volume=-22dB',
        '-filter_complex', '[0:a][1:a]amix=inputs=2:normalize=0:duration=first[out]',
        '-map', '[out]',
        '-c:a', 'pcm_s16le',
        undertoneWav,
      ],
      { windowsHide: true }
    );
    const resUndertone = runFilmCoreCli(['audio-qa', '--input', undertoneWav, '--bgm-expected', 'false']);
    assert.equal(resUndertone.status, 2, `-40dBFS BGM undertone MUST exit 2, got ${resUndertone.status}: ${resUndertone.stdout}`);
    assert.equal(resUndertone.json?.verdict, 'FAIL');
    assert.equal(resUndertone.json?.code, 'FC_UNWANTED_BGM');
    assert.equal(resUndertone.json?.unwanted_bgm_detected, true);
  });

  test('V32-04-CONTACT-SHEET: Dynamic Divisor Tiling produces exact 3x2 (N=6) and 7x1 (prime N=7) sheets with empty_cells===0, valid pixel image & exact output_sha256', () => {
    const dir = makeSubDir('v32_04_sheet');
    const colors = [
      [220, 40, 40],
      [40, 200, 40],
      [40, 80, 220],
      [220, 180, 40],
      [180, 40, 200],
      [40, 200, 200],
      [220, 120, 80],
    ];
    const frameFiles = colors.map((rgb, i) => {
      const p = path.join(dir, `frame_${String(i + 1).padStart(2, '0')}.png`);
      fs.writeFileSync(p, makePngBuffer(64, 36, rgb));
      return p;
    });

    // 1. N=6 -> 3x2 JPEG, empty_cells === 0
    const sheet6 = path.join(dir, 'sheet_n6.jpg');
    const res6 = runFilmCoreCli([
      'contact-sheet',
      '--frames', frameFiles.slice(0, 6).join(','),
      '--out-image', sheet6,
      '--shot-id', 'SHOT_006',
      '--take-id', 'TK01',
      '--cell-width', '160',
      '--cell-height', '90',
    ]);
    assert.equal(res6.status, 0, `contact-sheet N=6 failed: ${res6.stdout} ${res6.stderr}`);
    assert.equal(res6.json?.verdict, 'PASS');
    assert.equal(res6.json?.grid?.cols, 3);
    assert.equal(res6.json?.grid?.rows, 2);
    assert.equal(res6.json?.grid?.empty_cells, 0);
    assert.equal(sha256File(sheet6), res6.json?.output_sha256);
    const val6 = validateImageMedia(sheet6, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(val6.verdict, 'PASS', `N=6 contact sheet failed image validation: ${JSON.stringify(val6)}`);

    // 2. Prime N=7 -> 7x1 PNG, empty_cells === 0
    const sheet7 = path.join(dir, 'sheet_n7.png');
    const res7 = runFilmCoreCli([
      'contact-sheet',
      '--frames', frameFiles.slice(0, 7).join(','),
      '--out-image', sheet7,
      '--shot-id', 'SHOT_007',
      '--take-id', 'TK02',
      '--cell-width', '160',
      '--cell-height', '90',
    ]);
    assert.equal(res7.status, 0, `contact-sheet N=7 failed: ${res7.stdout} ${res7.stderr}`);
    assert.equal(res7.json?.verdict, 'PASS');
    assert.equal(res7.json?.grid?.cols, 7);
    assert.equal(res7.json?.grid?.rows, 1);
    assert.equal(res7.json?.grid?.empty_cells, 0);
    assert.equal(sha256File(sheet7), res7.json?.output_sha256);
    const val7 = validateImageMedia(sheet7, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(val7.verdict, 'PASS', `N=7 contact sheet failed image validation: ${JSON.stringify(val7)}`);
  });

  test('V32-05-CALIBRATION: Corpus v2 rejects missing output_sha256/placeholders, blocks N=49 (exit 4), passes N=50 deterministic 30/20 zero-leakage split with exact precision/recall/false_pass_rate via API & CLI', () => {
    const dir = makeSubDir('v32_05_cal');

    // 1. Missing output_sha256 & placeholder values rejected
    const badMissingSha = validateHumanVerdictRecord({
      episode_id: 'EP01',
      shot_id: 'SHOT_001',
      take_id: 'TK01',
      reviewer_id: 'tony',
      human_verdict: 'PASS',
      detector_verdict: 'PASS',
    });
    assert.equal(badMissingSha.ok, false);

    const badPlaceholder = validateHumanVerdictRecord({
      episode_id: 'EP01',
      shot_id: '<TODO_SHOT>',
      take_id: 'TK01',
      output_sha256: sha256Hex('x'),
      reviewer_id: 'tony',
      human_verdict: 'PASS',
      detector_verdict: 'PASS',
    });
    assert.equal(badPlaceholder.ok, false);

    const makeRecord = (i, { humanVerdict, detectorVerdict, checkId = 'semantic.overall' }) => ({
      episode_id: 'EP_CAL_01',
      shot_id: `SHOT_${String(i).padStart(3, '0')}`,
      take_id: `TK_${String(i).padStart(3, '0')}`,
      output_sha256: sha256Hex(`cal_subject_v2_${i}`),
      check_id: checkId,
      human_verdict: humanVerdict,
      detector_verdict: detectorVerdict,
      detector_version: 'film-core-qa/3.2.0',
      reviewer_id: 'tony',
      reviewed_at: '2026-12-06T10:00:00Z',
    });

    // Build 50 distinct subjects: 35 Human PASS / Detector PASS (TN=35), 15 Human FAIL / Detector FAIL (TP=15) -> 0 FP, 0 FN
    const records49 = [];
    for (let i = 1; i <= 49; i += 1) {
      const isFail = i <= 15;
      records49.push(makeRecord(i, { humanVerdict: isFail ? 'FAIL' : 'PASS', detectorVerdict: isFail ? 'FAIL' : 'PASS' }));
    }

    // 2. N = 49 -> calibration_ready: false, verdict: 'BLOCKED', exit_code: 4
    const eval49 = evaluateCalibrationCorpus(records49);
    assert.equal(eval49.calibration_ready, false);
    assert.equal(eval49.verdict, 'BLOCKED');
    assert.equal(eval49.exit_code, 4);
    assert.equal(eval49.coverage_n, 49);

    // 3. N = 50 + extra multi-check record on SAME subject #1 to prove zero subject leakage across 30/20 split!
    const records50 = [
      ...records49,
      makeRecord(50, { humanVerdict: 'PASS', detectorVerdict: 'PASS' }),
      makeRecord(1, { humanVerdict: 'FAIL', detectorVerdict: 'FAIL', checkId: 'semantic.character_count' }),
    ];
    const eval50a = evaluateCalibrationCorpus(records50);
    const eval50b = evaluateCalibrationCorpus(records50);
    assert.equal(eval50a.calibration_ready, true);
    assert.equal(eval50a.verdict, 'PASS');
    assert.equal(eval50a.exit_code, 0);
    assert.equal(eval50a.coverage_n, 50);
    assert.equal(eval50a.leakage_detected, false);
    assert.equal(eval50a.splits.calibration_subjects, 30);
    assert.equal(eval50a.splits.blind_holdout_subjects, 20);
    assert.equal(eval50a.false_pass_rate, 0);
    assert.equal(eval50a.precision, 1);
    assert.equal(eval50a.recall, 1);
    assert.deepEqual(eval50a.splits.calibration_metrics, eval50b.splits.calibration_metrics, '30/20 split must be deterministic');

    // 4. CLI calibrate on JSONL files (N=49 exit 4, N=50 exit 0)
    const corpus49Path = path.join(dir, 'corpus_49.jsonl');
    const corpus50Path = path.join(dir, 'corpus_50.jsonl');
    for (const r of records49) {
      assert.equal(recordHumanVerdict(corpus49Path, r).ok, true);
    }
    for (const r of records50) {
      assert.equal(recordHumanVerdict(corpus50Path, r).ok, true);
    }
    assert.equal(loadCorpusV2(corpus50Path).ok, true);

    const cli49 = runFilmCoreCli(['calibrate', '--corpus', corpus49Path]);
    assert.equal(cli49.status, 4, `CLI calibrate N=49 must exit 4, got ${cli49.status}: ${cli49.stdout}`);
    assert.equal(cli49.json?.calibration_ready, false);
    assert.equal(cli49.json?.verdict, 'BLOCKED');

    const cli50 = runFilmCoreCli(['calibrate', '--corpus', corpus50Path]);
    assert.equal(cli50.status, 0, `CLI calibrate N=50 must exit 0, got ${cli50.status}: ${cli50.stdout}`);
    assert.equal(cli50.json?.calibration_ready, true);
    assert.equal(cli50.json?.verdict, 'PASS');
    assert.equal(cli50.json?.coverage_n, 50);
    assert.equal(cli50.json?.leakage_detected, false);
  });

  test('V32-NOVEL-TO-FILM: Rights fail-closed (UNKNOWN/REVOKED -> BLOCKED exit 4), TXT/MD/JSON exact offsets, StoryGraph KnowledgeFacts, CLOSE/BALANCED/FREE planning, Fountain + rational FPS shots + no background music, selective STALE rebase, and full unified CLI chain', () => {
    const dir = makeSubDir('v32_novel_to_film');

    const sampleNovelMd = [
      '# Chapter 1: The Harbor Secret',
      '',
      'Linh stepped inside the lighthouse at midnight. She did not know that Minh had hidden the brass key beneath the floorboards.',
      '',
      'Minh whispered: "We must leave the harbor before dawn breaks."',
      '',
      'Linh discovered the hidden letter inside the lantern drawer and realized the secret conspiracy against the village.',
      '',
      '# Chapter 2: The Crossing',
      '',
      'At dawn, Minh guided Linh across the wooden bridge toward the stone tower.',
      '',
      'Captain Hai shouted: "Stop right there and hand over the brass key!"',
      '',
      'Linh revealed the truth to the villagers in the courtyard while Minh unlocked the harbor gate.',
    ].join('\n');

    // 1. Rights gate: UNKNOWN and REVOKED MUST fail closed BLOCKED (exit 4)
    for (const badRights of ['UNKNOWN', 'REVOKED']) {
      const blocked = importSourceWork({ title: 'Blocked Novel', text: sampleNovelMd, rightsStatus: badRights });
      assert.equal(blocked.ok, false);
      assert.equal(blocked.verdict, 'BLOCKED');
      assert.equal(blocked.exit_code, 4);
    }

    // 2. Import TXT, MD, and JSON -> exact char_start/char_end offsets & text_sha256 + 0 schema errors
    const mdFile = path.join(dir, 'novel.md');
    const txtFile = path.join(dir, 'novel.txt');
    const jsonFile = path.join(dir, 'novel.json');
    fs.writeFileSync(mdFile, sampleNovelMd, 'utf8');
    fs.writeFileSync(txtFile, sampleNovelMd.replace(/^#\s+/gm, ''), 'utf8');
    fs.writeFileSync(
      jsonFile,
      JSON.stringify({
        title: 'The Harbor Secret',
        author: 'Original Author',
        language: 'en',
        chapters: [
          {
            title: 'Chapter 1: The Harbor Secret',
            paragraphs: [
              'Linh stepped inside the lighthouse at midnight. She did not know that Minh had hidden the brass key beneath the floorboards.',
              'Minh whispered: "We must leave the harbor before dawn breaks."',
            ],
          },
        ],
      }),
      'utf8'
    );

    const impMd = importSourceWork({ filePath: mdFile, title: 'The Harbor Secret', author: 'Test Author', language: 'en', rightsStatus: 'APPROVED_ORIGINAL' });
    const impTxt = importSourceWork({ filePath: txtFile, title: 'The Harbor Secret TXT', language: 'en', rightsStatus: 'APPROVED_LICENSED' });
    const impJson = importSourceWork({ filePath: jsonFile, rightsStatus: 'PUBLIC_DOMAIN' });
    for (const imp of [impMd, impTxt, impJson]) {
      assert.equal(imp.ok, true, `Import failed: ${JSON.stringify(imp)}`);
      assert.equal(imp.verdict, 'PASS');
      assert.equal(imp.exit_code, 0);
      assert.equal(validateV31Contract('adaptation-v1', imp).ok, true);
      for (const sp of imp.source_spans) {
        assert.equal(sha256Hex(sp.text), sp.text_sha256, `Exact text_sha256 mismatch on ${sp.span_id}`);
        assert.ok(Number.isInteger(sp.char_start) && Number.isInteger(sp.char_end) && sp.char_end > sp.char_start);
      }
    }
    // Verify exact substring offsets into normalized MD text
    for (const sp of impMd.source_spans) {
      assert.equal(sampleNovelMd.slice(sp.char_start, sp.char_end), sp.text, `Exact char offset mismatch for ${sp.span_id}`);
    }

    // 3. analyzeStoryGraph -> characters, events, KnowledgeFact separating story-time vs screen-order, 100% coverage
    const sg = analyzeStoryGraph({
      sourceRevision: impMd.source_revision,
      sourceSpans: impMd.source_spans,
      sourceWork: impMd.source_work,
    });
    assert.equal(sg.ok, true, `analyzeStoryGraph failed: ${JSON.stringify(sg)}`);
    assert.equal(validateV31Contract('adaptation-v1', sg).ok, true);
    assert.ok(sg.characters.length >= 2);
    assert.ok(sg.events.length >= 4);
    assert.equal(sg.source_coverage_pct, 100);
    assert.ok(Array.isArray(sg.knowledge_facts) && sg.knowledge_facts.length >= 1, 'Expected at least 1 KnowledgeFact');
    for (const kf of sg.knowledge_facts) {
      assert.ok('character_knowledge_at_story_time' in kf, 'KnowledgeFact must separate character_knowledge_at_story_time');
      assert.ok('audience_knowledge_at_screen_order' in kf, 'KnowledgeFact must separate audience_knowledge_at_screen_order');
    }

    // 4. planAdaptation: CLOSE blocks unapproved CUT on mandatory beat; BALANCED splits multiple episodes; FREE permits REORDER
    const mandatoryEvent = sg.events.find((e) => e.mandatory_beat) || sg.events[0];
    const closeBlocked = planAdaptation({
      storyGraph: sg,
      fidelityMode: 'CLOSE',
      targetEpisodes: 2,
      decisions: [
        {
          decision_id: 'dec_cut_unapproved',
          action: 'CUT',
          target_event_ids: [mandatoryEvent.event_id],
          approval_status: 'DRAFT',
          rationale: 'Unauthorized cut attempt',
        },
      ],
    });
    assert.equal(closeBlocked.ok, false);
    assert.equal(closeBlocked.verdict, 'BLOCKED');
    assert.equal(closeBlocked.exit_code, 4);

    const balancedPlan = planAdaptation({
      storyGraph: sg,
      fidelityMode: 'BALANCED',
      targetEpisodes: 2,
    });
    assert.equal(balancedPlan.ok, true, `BALANCED plan failed: ${JSON.stringify(balancedPlan)}`);
    assert.equal(validateV31Contract('adaptation-v1', balancedPlan).ok, true);
    assert.equal(balancedPlan.episode_plans.length, 2);

    const lastEvent = sg.events[sg.events.length - 1];
    const freePlan = planAdaptation({
      storyGraph: sg,
      fidelityMode: 'FREE',
      targetEpisodes: 2,
      decisions: [
        {
          decision_id: 'dec_reorder_hook',
          action: 'REORDER',
          target_event_ids: [lastEvent.event_id],
          approval_status: 'APPROVED',
          rationale: 'In medias res cold open',
        },
      ],
    });
    assert.equal(freePlan.ok, true, `FREE plan failed: ${JSON.stringify(freePlan)}`);
    assert.equal(validateV31Contract('adaptation-v1', freePlan).ok, true);

    // 5. compileScreenplayAndShots -> valid Fountain, scene_plans, shot_plans rational FPS + "no background music" + 0 schema errors
    const compiled = compileScreenplayAndShots({
      adaptationPlan: balancedPlan,
      storyGraph: sg,
      sourceSpans: impMd.source_spans,
      episodeNumber: 1,
      fps: { num: 24, den: 1 },
    });
    assert.equal(compiled.ok, true, `compileScreenplayAndShots failed: ${JSON.stringify(compiled)}`);
    assert.equal(validateV31Contract('adaptation-v1', compiled).ok, true);
    assert.ok(typeof compiled.fountain_text === 'string' && compiled.fountain_text.includes('Title:'));
    assert.ok(compiled.scene_plans.length >= 2);
    assert.ok(compiled.shot_plans.length >= 2);
    assert.equal(compiled.fps_num, 24);
    assert.equal(compiled.fps_den, 1);
    for (const sh of compiled.shot_plans) {
      assert.ok(Number.isInteger(sh.duration_frames) && sh.duration_frames > 0);
      assert.ok(
        String(sh.visual_prompt_seed || '').toLowerCase().includes('no background music'),
        `Shot ${sh.shot_id} visual_prompt_seed must enforce "no background music"`
      );
    }

    // 6. computeSourceRebaseImpact: editing 1 span marks ONLY its bound scene/shot STALE and keeps unrelated scenes FRESH!
    const modifiedMd = sampleNovelMd.replace(
      'Minh whispered: "We must leave the harbor before dawn breaks."',
      'Minh whispered: "We must burn the map and sail out of the harbor before midnight."'
    );
    const impRev2 = importSourceWork({
      text: modifiedMd,
      title: 'The Harbor Secret',
      author: 'Test Author',
      language: 'en',
      rightsStatus: 'APPROVED_ORIGINAL',
      sourceWorkId: impMd.source_work.source_work_id,
      revisionNumber: 2,
    });
    assert.equal(impRev2.ok, true);

    const rebase = computeSourceRebaseImpact({
      oldRevision: impMd.source_revision,
      newRevision: impRev2.source_revision,
      oldSpans: impMd.source_spans,
      newSpans: impRev2.source_spans,
      adaptationBindings: compiled.adaptation_bindings,
    });
    assert.equal(rebase.ok, true);
    assert.equal(validateV31Contract('adaptation-v1', rebase).ok, true);
    assert.equal(rebase.rebase_status, 'PARTIAL_REBASE_REQUIRED');
    assert.equal(rebase.changed_span_ids.length, 1);
    assert.ok(rebase.affected_scene_ids.length >= 1);
    assert.ok(rebase.unaffected_scene_ids.length >= 1, 'Unrelated scenes MUST stay FRESH');
    assert.ok(rebase.updated_bindings.some((b) => b.status === 'STALE'));
    assert.ok(rebase.updated_bindings.some((b) => b.status === 'FRESH'));

    // 7. End-to-end unified CLI chain: source-import -> story-analyze -> adaptation-plan -> screenplay-compile -> source-rebase (all exit 0!)
    const cliRev1Path = path.join(dir, 'cli_rev1.json');
    const cliRev2Path = path.join(dir, 'cli_rev2.json');
    const cliSgPath = path.join(dir, 'cli_sg.json');
    const cliPlanPath = path.join(dir, 'cli_plan.json');
    const cliPackPath = path.join(dir, 'cli_pack.json');
    const cliFountainPath = path.join(dir, 'cli_ep01.fountain');
    const cliRebasePath = path.join(dir, 'cli_rebase.json');
    const mdFileRev2 = path.join(dir, 'novel_rev2.md');
    fs.writeFileSync(mdFileRev2, modifiedMd, 'utf8');

    const cImp1 = runFilmCoreCli(['source-import', '--file', mdFile, '--title', 'The Harbor Secret', '--language', 'en', '--rights-status', 'APPROVED_ORIGINAL', '--out', cliRev1Path]);
    assert.equal(cImp1.status, 0, `CLI source-import rev1 failed: ${cImp1.stdout}`);
    const cImp2 = runFilmCoreCli(['source-import', '--file', mdFileRev2, '--title', 'The Harbor Secret', '--language', 'en', '--rights-status', 'APPROVED_ORIGINAL', '--revision', '2', '--out', cliRev2Path]);
    assert.equal(cImp2.status, 0, `CLI source-import rev2 failed: ${cImp2.stdout}`);
    const cBlockedRights = runFilmCoreCli(['source-import', '--file', mdFile, '--rights-status', 'UNKNOWN']);
    assert.equal(cBlockedRights.status, 4);

    const cSg = runFilmCoreCli(['story-analyze', '--input', cliRev1Path, '--out', cliSgPath]);
    assert.equal(cSg.status, 0, `CLI story-analyze failed: ${cSg.stdout}`);

    const cPlan = runFilmCoreCli(['adaptation-plan', '--story-graph', cliSgPath, '--mode', 'BALANCED', '--episodes', '2', '--out', cliPlanPath]);
    assert.equal(cPlan.status, 0, `CLI adaptation-plan failed: ${cPlan.stdout}`);

    const cComp = runFilmCoreCli([
      'screenplay-compile',
      '--plan', cliPlanPath,
      '--story-graph', cliSgPath,
      '--source', cliRev1Path,
      '--episode', '1',
      '--fps', '24/1',
      '--out', cliPackPath,
      '--out-fountain', cliFountainPath,
    ]);
    assert.equal(cComp.status, 0, `CLI screenplay-compile failed: ${cComp.stdout}`);
    assert.ok(fs.existsSync(cliFountainPath));

    const cRebase = runFilmCoreCli([
      'source-rebase',
      '--old-source', cliRev1Path,
      '--new-source', cliRev2Path,
      '--bindings', cliPackPath,
      '--out', cliRebasePath,
    ]);
    assert.equal(cRebase.status, 0, `CLI source-rebase failed: ${cRebase.stdout}`);
    assert.equal(cRebase.json?.rebase_status, 'PARTIAL_REBASE_REQUIRED');
  });

  test('RT-MIN-01: vlm_http mock omitting frame_sha256 (undefined, null, or empty string) MUST fail closed with BLOCKED / VLM_PROVENANCE_MISMATCH and vlm_semantic_verified=false', async () => {
    const dir = makeSubDir('rt_min01_vlm_missing_sha');
    const clipPath = path.join(dir, 'sample.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f', 'lavfi', '-i', 'color=c=#336699:s=320x180:r=24:d=1.0',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an',
        clipPath,
      ],
      { windowsHide: true }
    );

    const badVariants = [
      { label: 'undefined_omitted', makeObs: (fr) => ({ frame_index: fr.frame_index, clear_entities: 1, confidence: 0.9 }) },
      { label: 'null_value', makeObs: (fr) => ({ frame_index: fr.frame_index, frame_sha256: null, clear_entities: 1, confidence: 0.9 }) },
      { label: 'empty_string', makeObs: (fr) => ({ frame_index: fr.frame_index, frame_sha256: '', clear_entities: 1, confidence: 0.9 }) },
      { label: 'whitespace_only', makeObs: (fr) => ({ frame_index: fr.frame_index, frame_sha256: '   ', clear_entities: 1, confidence: 0.9 }) },
    ];

    for (const variant of badVariants) {
      const res = await observeVideoFrames({
        videoPath: clipPath,
        outDir: path.join(dir, `obs_${variant.label}`),
        backend: 'vlm_http',
        fps: 2,
        maxFrames: 4,
        vlmConfig: { model: 'mock-vlm-rt-min01' },
        vlmFetcher: async (_url, opts) => {
          const reqBody = JSON.parse(opts.body);
          return {
            ok: true,
            status: 200,
            json: async () => ({
              observations: reqBody.frames.map((fr) => variant.makeObs(fr)),
            }),
          };
        },
      });
      assert.equal(res.ok, false, `Variant ${variant.label} MUST fail closed`);
      assert.equal(res.verdict, 'BLOCKED', `Variant ${variant.label} MUST return BLOCKED`);
      assert.equal(res.exit_code, 4, `Variant ${variant.label} MUST return exit_code 4`);
      assert.equal(res.code, 'VLM_PROVENANCE_MISMATCH', `Variant ${variant.label} MUST return VLM_PROVENANCE_MISMATCH`);
      assert.equal(res.vlm_semantic_verified, false, `Variant ${variant.label} MUST set vlm_semantic_verified=false`);
      assert.deepEqual(res.observations, []);
    }
  });
});
