/**
 * 1STUDIO-FILM V3.1 Independent QA & Regression Suite — Post-Production, Series, Cost Ledger & Ops
 * Coverage: PP-01..14, SERIES-01..06, COST-01..04, OPS-01..04 (28 explicit acceptance cases)
 *
 * Pure Node.js v20 built-ins + local FFmpeg/Python ONLY — ZERO external npm dependencies,
 * ZERO paid generation. All SQLite/media/temp artifacts live in os.tmpdir() and are removed in after().
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

import { validateV31Contract } from '../../TOOLS/film-core/contracts/index.mjs';
import { resolveConfig, runDoctor } from '../../TOOLS/film-core/runtime/doctor.mjs';
import {
  validateImageMedia,
  validateVideoMedia,
  MediaValidationCache,
  sha256File,
} from '../../TOOLS/film-core/postprod/media-validator.mjs';
import { compileEdl, framesToSamples } from '../../TOOLS/film-core/postprod/edl-compiler.mjs';
import { exportNlePackage } from '../../TOOLS/film-core/postprod/nle-export.mjs';
import { conformAndRenderLocal } from '../../TOOLS/film-core/postprod/render.mjs';
import { mixThreeBusAudio, probeWavSampleCount } from '../../TOOLS/film-core/postprod/audio-mixer.mjs';
import { ArtifactResolver, loadPolicyWithHash, sha256Hex } from '../../TOOLS/film-core/quality/evidence/provenance.mjs';
import { evaluateReleaseGate } from '../../TOOLS/film-core/quality/release-gate.mjs';
import { SeriesManager, computeRetakeStateDiff, importLegacyEp01 } from '../../TOOLS/film-core/series/index.mjs';
import { CostLedgerService } from '../../TOOLS/film-core/finance/cost-ledger.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');

const RUNTIME_DIR = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'runtime');
const MIGRATIONS_DIR = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'migrations');
const FILM_CORE_CLI = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'cli.mjs');
const POLICY_PATH = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'quality', 'policies', 'pilot-1080p-v1.json');
const VERIFY_SCRIPT = path.join(STUDIO_ROOT, 'scripts', 'verify.mjs');
const EP01_PROJECT_DIR = path.join(STUDIO_ROOT, 'PROJECTS', 'bruno-ep01-full-3min');
const EP01_POSTPROD_SCRIPT = path.join(EP01_PROJECT_DIR, 'v2_master', 'local-post-produce-ep01-v2.mjs');

const { FilmCoreDb, ERROR_CODES } = require(path.join(RUNTIME_DIR, 'db.cjs'));
const { AccountPolicyService } = require(path.join(RUNTIME_DIR, 'account-policy.cjs'));
const { JobService } = require(path.join(RUNTIME_DIR, 'job-service.cjs'));
const { ReconcileService } = require(path.join(RUNTIME_DIR, 'reconcile.cjs'));
const preprodGate = require(path.join(STUDIO_ROOT, 'TOOLS', 'preprod-gate.cjs'));

// Pure Node.js CRC32 + spec-compliant PNG generator (zero external dependencies)
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createValidPngBuffer(width, height, { noise = false } = {}) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  if (noise) {
    const rnd = crypto.randomBytes(width * 3 * height);
    for (let y = 0; y < height; y += 1) {
      raw[y * stride] = 0;
      rnd.copy(raw, y * stride + 1, y * width * 3, (y + 1) * width * 3);
    }
  } else {
    for (let y = 0; y < height; y += 1) {
      raw[y * stride] = 0;
      for (let x = 0; x < width; x += 1) {
        const off = y * stride + 1 + x * 3;
        raw[off] = (x * 7) & 0xff;
        raw[off + 1] = (y * 11) & 0xff;
        raw[off + 2] = 128;
      }
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

let tmpDir;
let synthAudioClipA;
let synthAudioClipB;
let synthSilentClip;

function makeSubDir(name) {
  const d = path.join(tmpDir, `${name}_${crypto.randomUUID().slice(0, 6)}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function openTempDb(tag) {
  const d = makeSubDir(tag);
  const dbPath = path.join(d, 'runtime.sqlite');
  const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });
  return { dir: d, dbPath, db };
}

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-core-pp-series-cost-ops-'));

  // Fast synthetic 320x180 24fps clips with stereo 48kHz audio (24 frames = 1.0s each)
  // Portable BT.709 signaling via setparams + container tags + x264-params (Windows FFmpeg 8 & Linux FFmpeg 7.1.5)
  synthAudioClipA = path.join(tmpDir, 'synth_clip_a_24f.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=blue:s=320x180:r=24:d=1',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=1,aformat=channel_layouts=stereo,volume=-14dB',
      '-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-r', '24', '-fps_mode', 'cfr', '-frames:v', '24',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2',
      '-movflags', '+faststart',
      synthAudioClipA,
    ],
    { windowsHide: true }
  );

  synthAudioClipB = path.join(tmpDir, 'synth_clip_b_24f.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=green:s=320x180:r=24:d=1',
      '-f', 'lavfi', '-i', 'sine=frequency=660:sample_rate=48000:duration=1,aformat=channel_layouts=stereo,volume=-14dB',
      '-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-r', '24', '-fps_mode', 'cfr', '-frames:v', '24',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2',
      '-movflags', '+faststart',
      synthAudioClipB,
    ],
    { windowsHide: true }
  );

  // Synthetic video-only clip (NO audio stream) for PP-05
  synthSilentClip = path.join(tmpDir, 'synth_no_audio.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'color=c=red:s=320x180:r=24:d=1',
      '-an',
      '-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-r', '24', '-fps_mode', 'cfr', '-frames:v', '24',
      '-movflags', '+faststart',
      synthSilentClip,
    ],
    { windowsHide: true }
  );
});

after(() => {
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =========================================================================
// PART 1: POST-PRODUCTION, MEDIA VALIDATION, EDL, NLE & DOCTOR (PP-01..14)
// =========================================================================

describe('V3.1 Post-Production, Media, EDL, NLE & Portability Suite (PP-01 .. PP-14)', () => {
  test('PP-01: Rejects fake 6KB JPG (invalid magic/truncated) with FAIL (exit 2) and valid tiny PNG below minWidth/minHeight with FAIL (exit 2)', () => {
    const fakeJpg = path.join(tmpDir, 'fake_6kb.jpg');
    fs.writeFileSync(fakeJpg, Buffer.alloc(6144, 0x41));
    const resFake = validateImageMedia(fakeJpg, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(resFake.verdict, 'FAIL');
    assert.equal(resFake.exit_code, 2);

    const tinyPng = path.join(tmpDir, 'tiny_16x16.png');
    fs.writeFileSync(tinyPng, createValidPngBuffer(16, 16));
    const resTiny = validateImageMedia(tinyPng, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(resTiny.verdict, 'FAIL');
    assert.equal(resTiny.exit_code, 2);
    assert.equal(resTiny.code, 'IMAGE_DIMENSIONS_BELOW_POLICY');
    assert.equal(resTiny.width, 16);
    assert.equal(resTiny.height, 16);
  });

  test('PP-02: Rejects fake 60KB MP4 with FAIL (exit 2)', () => {
    const fakeMp4 = path.join(tmpDir, 'fake_60kb.mp4');
    fs.writeFileSync(fakeMp4, Buffer.alloc(61440, 0x58));
    const res = validateVideoMedia(fakeMp4, { fullDecode: true });
    assert.equal(res.verdict, 'FAIL');
    assert.equal(res.exit_code, 2);
    assert.equal(res.code, 'INVALID_MEDIA');
  });

  test('PP-03: Missing/invalid ffprobe binary returns BLOCKED (exit 4), NEVER PASS', () => {
    const res = validateVideoMedia(synthAudioClipA, {
      ffprobeBin: 'nonexistent_ffprobe_binary_v31_xyz',
      fullDecode: false,
    });
    assert.equal(res.verdict, 'BLOCKED');
    assert.equal(res.exit_code, 4);
    assert.equal(res.code, 'TOOL_MISSING');
  });

  test('PP-04: local-post-produce-ep01-v2.mjs --dry-run returns REVIEW (exit 3, 0 mutations) when clips present, BLOCKED (exit 4) when missing (synthetic + dynamic EP01) & unapproved takes rejected BLOCKED (exit 4)', () => {
    // 1a. Self-contained synthetic temp-dir --dry-run (works identically on clean Git checkout & author disk!)
    const synthProjRoot = makeSubDir('pp04_synth_proj');
    const synthV2Dir = path.join(synthProjRoot, 'v2_master');
    const synthClipsDir = path.join(synthV2Dir, 'clips');
    fs.mkdirSync(synthClipsDir, { recursive: true });

    const filmCoreBaseUrl = pathToFileURL(path.join(STUDIO_ROOT, 'TOOLS', 'film-core')).href.replace(/\/+$/, '');
    const origWrapperSrc = fs.readFileSync(EP01_POSTPROD_SCRIPT, 'utf8');
    const tempWrapperSrc = origWrapperSrc.replaceAll('../../../TOOLS/film-core', filmCoreBaseUrl);
    const synthWrapperPath = path.join(synthV2Dir, 'local-post-produce-ep01-v2.mjs');
    fs.writeFileSync(synthWrapperPath, tempWrapperSrc, 'utf8');

    fs.writeFileSync(
      path.join(synthV2Dir, 'scenes_ep01_v2_25shots.json'),
      JSON.stringify({
        scenes: [
          { label: 'SHOT_001', act: 1, transitionIn: 'IN_SCENE_CUT', dialogue_required: true, audio_policy: 'dialogue_required' },
          { label: 'SHOT_002', act: 1, transitionIn: 'IN_SCENE_CUT', dialogue_required: true, audio_policy: 'dialogue_required' },
        ],
      }, null, 2),
      'utf8'
    );

    // Encode valid 2.0s clip (> 1.5s minDurationSec) with stereo audio & portable BT.709 signaling
    const synthClip1 = path.join(synthClipsDir, 'SHOT_001.mp4');
    const synthClip2 = path.join(synthClipsDir, 'SHOT_002.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'color=c=blue:s=320x180:r=24:d=2',
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2,aformat=channel_layouts=stereo,volume=-14dB',
        '-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
        '-r', '24', '-fps_mode', 'cfr', '-frames:v', '48',
        '-c:a', 'aac', '-ar', '48000', '-ac', '2',
        '-movflags', '+faststart',
        synthClip1,
      ],
      { windowsHide: true }
    );
    fs.copyFileSync(synthClip1, synthClip2);

    // Synthetic --dry-run with all clips present (0 approvals) -> REVIEW (exit 3, 0 mutations)
    const synthReview = spawnSync(
      process.execPath,
      [synthWrapperPath, '--dry-run', '--studio-root', STUDIO_ROOT, '--policy', POLICY_PATH],
      { cwd: STUDIO_ROOT, encoding: 'utf8', windowsHide: true, timeout: 60000 }
    );
    assert.equal(synthReview.status, 3, `Expected synthetic dry-run exit 3 (REVIEW), got ${synthReview.status}. stderr=${synthReview.stderr}`);
    const synthReviewJson = JSON.parse(synthReview.stdout.trim());
    assert.equal(synthReviewJson.verdict, 'REVIEW');
    assert.equal(synthReviewJson.exit_code, 3);
    assert.equal(synthReviewJson.dry_run, true);
    assert.equal(synthReviewJson.mutations_performed, 0);
    assert.equal(synthReviewJson.shots_input_valid, 2);
    assert.equal(synthReviewJson.shotsVerified, undefined);

    // Synthetic --dry-run with missing clip -> fail-closed BLOCKED (exit 4)
    fs.unlinkSync(synthClip2);
    const synthBlocked = spawnSync(
      process.execPath,
      [synthWrapperPath, '--dry-run', '--studio-root', STUDIO_ROOT, '--policy', POLICY_PATH],
      { cwd: STUDIO_ROOT, encoding: 'utf8', windowsHide: true, timeout: 60000 }
    );
    assert.equal(synthBlocked.status, 4, `Expected synthetic missing-clip dry-run exit 4 (BLOCKED), got ${synthBlocked.status}. stdout=${synthBlocked.stdout} stderr=${synthBlocked.stderr}`);
    const synthBlockedJson = JSON.parse((synthBlocked.stdout.trim() || synthBlocked.stderr.trim()));
    assert.equal(synthBlockedJson.verdict, 'BLOCKED');
    assert.equal(synthBlockedJson.exit_code, 4);
    assert.equal(synthBlockedJson.code, 'INPUT_CLIP_BLOCKED');
    assert.equal(synthBlockedJson.blocked.length, 1);

    // 1b. Dynamic audit on PROJECTS/bruno-ep01-full-3min/v2_master/local-post-produce-ep01-v2.mjs --dry-run:
    //     REVIEW (exit 3) when all 25 untracked clips exist on local disk, OR fail-closed BLOCKED (exit 4) on clean Git checkout!
    const ep01ClipsDir = path.join(EP01_PROJECT_DIR, 'v2_master', 'clips');
    let presentEp01Clips = 0;
    for (let i = 1; i <= 25; i += 1) {
      const fp = path.join(ep01ClipsDir, `SHOT_${String(i).padStart(3, '0')}.mp4`);
      if (fs.existsSync(fp) && fs.statSync(fp).size > 0) presentEp01Clips += 1;
    }

    const dry = spawnSync(process.execPath, [EP01_POSTPROD_SCRIPT, '--dry-run'], {
      cwd: STUDIO_ROOT,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 60000,
    });
    if (presentEp01Clips === 25) {
      assert.equal(dry.status, 3, `Expected exit 3 (REVIEW) with all 25 local clips present, got ${dry.status}. stderr=${dry.stderr}`);
      const parsed = JSON.parse(dry.stdout.trim());
      assert.equal(parsed.verdict, 'REVIEW');
      assert.equal(parsed.exit_code, 3);
      assert.equal(parsed.dry_run, true);
      assert.equal(parsed.mutations_performed, 0);
      assert.equal(parsed.shots_input_valid, 25);
      assert.equal(parsed.shotsVerified, undefined);
    } else {
      assert.equal(dry.status, 4, `Expected fail-closed exit 4 (BLOCKED) on clean checkout (${presentEp01Clips}/25 clips), got ${dry.status}. stdout=${dry.stdout} stderr=${dry.stderr}`);
      const parsed = JSON.parse((dry.stdout.trim() || dry.stderr.trim()));
      assert.equal(parsed.verdict, 'BLOCKED');
      assert.equal(parsed.exit_code, 4);
      assert.equal(parsed.code, 'INPUT_CLIP_BLOCKED');
      assert.equal(parsed.shotsExpected, 25);
      assert.ok(Array.isArray(parsed.blocked) && parsed.blocked.length >= (25 - presentEp01Clips));
    }

    // 2. Release EDL & Release Gate reject unapproved / hash-mismatched takes with BLOCKED (exit 4)
    const shaA = sha256File(synthAudioClipA);
    const edlUnapproved = compileEdl(
      {
        episode_id: 'EP_PP04',
        fps_num: 24,
        fps_den: 1,
        shots: [{ shot_id: 'SHOT_001', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 24 }],
      },
      { TK1: { take_id: 'TK1', shot_id: 'SHOT_001', sha256: shaA, source_total_frames: 24, approval_status: 'IMPORTED_UNVERIFIED' } },
      { mode: 'release' }
    );
    assert.equal(edlUnapproved.ok, false);
    assert.equal(edlUnapproved.verdict, 'BLOCKED');
    assert.equal(edlUnapproved.exit_code, 4);
    assert.equal(edlUnapproved.code, 'SELECTED_TAKE_NOT_APPROVED');

    const pol = loadPolicyWithHash(POLICY_PATH).policy;
    const gateUnapproved = evaluateReleaseGate({
      episodeManifest: {
        episode_id: 'EP_PP04',
        shots: [{ shot_id: 'SHOT_001', selected_take_id: 'TK1', artifact_sha256: shaA, approval_status: 'DRAFT' }],
      },
      masterArtifact: { artifact_id: 'm_pp04', sha256: sha256Hex('m_pp04') },
      qaChecks: [],
      approvals: [],
      policy: pol,
    });
    assert.equal(gateUnapproved.aggregate_verdict, 'BLOCKED');
    assert.equal(gateUnapproved.exit_code, 4);
  });

  test('PP-05: Missing audio stream with dialogueRequired=true -> FAIL (exit 2); audioPolicy="silent_intentional" -> PASS (exit 0)', () => {
    const resReq = validateVideoMedia(synthSilentClip, {
      dialogueRequired: true,
      audioPolicy: 'dialogue_required',
      fullDecode: true,
    });
    assert.equal(resReq.verdict, 'FAIL');
    assert.equal(resReq.exit_code, 2);
    assert.equal(resReq.code, 'MISSING_REQUIRED_AUDIO');

    const resSilent = validateVideoMedia(synthSilentClip, {
      dialogueRequired: true,
      audioPolicy: 'silent_intentional',
      fullDecode: true,
    });
    assert.equal(resSilent.verdict, 'PASS');
    assert.equal(resSilent.exit_code, 0);
  });

  test('PP-06: Mid-stream corrupt MP4 (valid moov header, corrupted mdat payload) caught by full-stream decode -> FAIL (exit 2)', () => {
    const baseClip = path.join(tmpDir, 'pp06_valid_2s.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=2',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        baseClip,
      ],
      { windowsHide: true }
    );

    const buf = Buffer.from(fs.readFileSync(baseClip));
    const mdatIdx = buf.indexOf(Buffer.from('mdat', 'ascii'));
    assert.ok(mdatIdx > 0, 'Expected faststart MP4 with mdat atom after moov');
    const corruptOffset = mdatIdx + Math.floor((buf.length - mdatIdx) / 2);
    const corruptLen = Math.min(2048, buf.length - corruptOffset);
    for (let i = 0; i < corruptLen; i += 1) {
      buf[corruptOffset + i] ^= 0xa5;
    }
    const corruptClip = path.join(tmpDir, 'pp06_midstream_corrupt.mp4');
    fs.writeFileSync(corruptClip, buf);

    // Header probe alone still parses container, proving full-stream decode catches mid-stream corruption!
    const probeOnly = validateVideoMedia(corruptClip, { fullDecode: false });
    assert.equal(probeOnly.verdict, 'PASS');

    const fullDec = validateVideoMedia(corruptClip, { fullDecode: true });
    assert.equal(fullDec.verdict, 'FAIL');
    assert.equal(fullDec.exit_code, 2);
    assert.equal(fullDec.code, 'FULL_DECODE_FAILED');
  });

  test('PP-07: preprod-gate.cjs --strict-v3 rejects missing/tampered cryptographic approval and passes valid fixture', () => {
    const projDir = makeSubDir('pp07_preprod');
    const init = preprodGate.initPreprodWorkspace(projDir, {
      title: 'PP07 Test Episode',
      targetDurationSec: 30,
      characters: ['bruno'],
      backgrounds: ['garden'],
    });
    assert.equal(init.ok, true);

    // Populate all 6 required asset packs with genuine >5KB decoded PNGs
    const validPng = createValidPngBuffer(96, 96, { noise: true });
    assert.ok(validPng.length >= 5000);
    const imgTargets = [
      'assets/characters/bruno/turnaround_360/bruno_360.png',
      'assets/characters/bruno/expressions/bruno_expr.png',
      'assets/characters/bruno/wardrobe_footwear_props/bruno_wardrobe.png',
      'assets/backgrounds/garden/establishing_3_4/bg1.png',
      'assets/backgrounds/garden/reverse_180/bg2.png',
      'assets/backgrounds/garden/side_left_right/bg3.png',
      'assets/backgrounds/garden/high_angle/bg4.png',
      'assets/backgrounds/garden/detail_closeup/bg5.png',
      'assets/props/wand.png',
      'assets/lookdev/act1.png',
      'assets/keyframes/key_001.png',
    ];
    for (const rel of imgTargets) {
      fs.writeFileSync(path.join(projDir, rel), validPng);
    }

    const lockPath = path.join(projDir, 'preprod_lock.json');
    const lockDoc = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    lockDoc.lockStatus = 'LOCKED';
    lockDoc.backgrounds[0].spatialAnchors = ['oak_tree_left', 'stone_well_center', 'wooden_fence_back'];
    lockDoc.audioBible.voiceCastLocked = true;
    lockDoc.audioBible.musicMotifLocked = true;
    fs.writeFileSync(lockPath, JSON.stringify(lockDoc, null, 2), 'utf8');

    // Missing approval under strictV3 -> fails
    const missingApr = preprodGate.verifyPreprodGate(projDir, { strictV3: true });
    assert.equal(missingApr.ok, false);
    assert.match(missingApr.manifestHash, /^[a-f0-9]{64}$/);

    // Tampered manifest_hash under strictV3 -> fails
    const tampered = preprodGate.verifyPreprodGate(projDir, {
      strictV3: true,
      approvalRecord: {
        approval_id: 'apr_pp07_tampered',
        approver_id: 'tony',
        status: 'APPROVED',
        manifest_hash: '0'.repeat(64),
        expires_at: '2030-01-01T00:00:00Z',
      },
    });
    assert.equal(tampered.ok, false);

    // Valid cryptographic approval -> passes strictV3
    const valid = preprodGate.verifyPreprodGate(projDir, {
      strictV3: true,
      approvalRecord: {
        approval_id: 'apr_pp07_valid',
        approver_id: 'tony',
        status: 'APPROVED',
        manifest_hash: missingApr.manifestHash,
        expires_at: '2030-01-01T00:00:00Z',
      },
    });
    assert.equal(valid.ok, true);
    assert.equal(valid.code, 'PREPROD_LOCKED_PASS');
  });

  test('PP-08: Rational-FPS EDL compiler (24/1 and 24000/1001 NTSC) produces exact integer frames & samples with 0 drift', () => {
    const buildManifest = (fps_num, fps_den) => {
      const shots = [];
      const takes = {};
      for (let i = 1; i <= 10; i += 1) {
        const sid = `SHOT_${String(i).padStart(3, '0')}`;
        const tid = `${sid}_TK01`;
        shots.push({ shot_id: sid, selected_take_id: tid, source_in_frame: 0, source_out_frame: 72 });
        takes[tid] = {
          take_id: tid,
          shot_id: sid,
          sha256: sha256Hex(tid),
          source_total_frames: 96,
          approval_status: 'APPROVED',
        };
      }
      return {
        manifest: { episode_id: `EP_FPS_${fps_num}_${fps_den}`, fps_num, fps_den, audio_sample_rate: 48000, shots },
        takes,
      };
    };

    // 24/1 exact integer frames & samples
    const m24 = buildManifest(24, 1);
    const edl24 = compileEdl(m24.manifest, m24.takes, { mode: 'release' });
    assert.equal(edl24.ok, true);
    assert.equal(edl24.edl.total_frames, 720);
    assert.equal(edl24.edl.total_audio_samples, 1_440_000);
    assert.equal(edl24.edl.shots.at(-1).timeline_end_frame, 720);
    assert.equal(edl24.edl.shots.at(-1).audio_end_sample, 1_440_000);

    // 24000/1001 NTSC exact rational conversion with 0 cumulative drift
    const mNtsc = buildManifest(24000, 1001);
    const edlNtsc = compileEdl(mNtsc.manifest, mNtsc.takes, { mode: 'release' });
    assert.equal(edlNtsc.ok, true);
    assert.equal(edlNtsc.edl.total_frames, 720);
    const expectedNtscSamples = framesToSamples(720, 24000, 1001, 48000);
    assert.equal(expectedNtscSamples, 1_441_440);
    assert.equal(edlNtsc.edl.total_audio_samples, expectedNtscSamples);
    assert.equal(edlNtsc.edl.shots.at(-1).timeline_end_frame, edlNtsc.edl.total_frames);
    assert.equal(edlNtsc.edl.shots.at(-1).audio_end_sample, edlNtsc.edl.total_audio_samples);
    for (let i = 1; i < edlNtsc.edl.shots.length; i += 1) {
      assert.equal(edlNtsc.edl.shots[i].timeline_start_frame, edlNtsc.edl.shots[i - 1].timeline_end_frame);
      assert.equal(edlNtsc.edl.shots[i].audio_start_sample, edlNtsc.edl.shots[i - 1].audio_end_sample);
    }
  });

  test('PP-09: Transition handles check — insufficient handle length fails closed; valid handles compile exact overlap math', () => {
    const takes = {
      TK1: { take_id: 'TK1', shot_id: 'SHOT_001', sha256: sha256Hex('t1'), source_total_frames: 96, approval_status: 'APPROVED' },
      TK2: { take_id: 'TK2', shot_id: 'SHOT_002', sha256: sha256Hex('t2'), source_total_frames: 96, approval_status: 'APPROVED' },
    };

    // Insufficient tail/head handles (source_out_frame === 96 -> 0 tail handle for 16f dissolve)
    const badHandles = compileEdl(
      {
        episode_id: 'EP_PP09',
        fps_num: 24,
        fps_den: 1,
        shots: [
          { shot_id: 'SHOT_001', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 96, transition_to_next: { type: 'dissolve', duration_frames: 16 } },
          { shot_id: 'SHOT_002', selected_take_id: 'TK2', source_in_frame: 0, source_out_frame: 96 },
        ],
      },
      takes,
      { mode: 'release' }
    );
    assert.equal(badHandles.ok, false);
    assert.equal(badHandles.verdict, 'FAIL');
    assert.equal(badHandles.exit_code, 2);
    assert.equal(badHandles.code, 'EDL_HANDLE_INSUFFICIENT');

    // Valid handles (12f head/tail available >= 8f needed for 16f centered dissolve)
    const goodHandles = compileEdl(
      {
        episode_id: 'EP_PP09',
        fps_num: 24,
        fps_den: 1,
        shots: [
          { shot_id: 'SHOT_001', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 84, transition_to_next: { type: 'dissolve', duration_frames: 16, alignment: 'center' } },
          { shot_id: 'SHOT_002', selected_take_id: 'TK2', source_in_frame: 12, source_out_frame: 96 },
        ],
      },
      takes,
      { mode: 'release' }
    );
    assert.equal(goodHandles.ok, true);
    assert.equal(goodHandles.edl.transitions.length, 1);
    const tr = goodHandles.edl.transitions[0];
    assert.equal(tr.cut_frame, 84);
    assert.equal(tr.start_frame, 76);
    assert.equal(tr.end_frame, 92);
    assert.equal(tr.duration_frames, 16);
    assert.equal(tr.tail_handle_frames, 8);
    assert.equal(tr.head_handle_frames, 8);
  });

  test('PP-10: nle-export.mjs generates FCP7 XMEML v4 with real <transitionitem>, frame_drift=0, baked unsupported_effects[] (GUI import: MANUAL_NOT_RUN)', () => {
    const takes = {
      TK1: { take_id: 'TK1', shot_id: 'SHOT_001', artifact_path: synthAudioClipA, sha256: sha256File(synthAudioClipA), source_total_frames: 96, approval_status: 'APPROVED' },
      TK2: { take_id: 'TK2', shot_id: 'SHOT_002', artifact_path: synthAudioClipB, sha256: sha256File(synthAudioClipB), source_total_frames: 96, approval_status: 'APPROVED' },
      TK3: { take_id: 'TK3', shot_id: 'SHOT_003', artifact_path: synthAudioClipA, sha256: sha256File(synthAudioClipA), source_total_frames: 96, approval_status: 'APPROVED' },
    };
    const compiled = compileEdl(
      {
        episode_id: 'EP_PP10',
        fps_num: 24,
        fps_den: 1,
        shots: [
          { shot_id: 'SHOT_001', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 80, transition_to_next: { type: 'dissolve', duration_frames: 16 } },
          { shot_id: 'SHOT_002', selected_take_id: 'TK2', source_in_frame: 12, source_out_frame: 84, transition_to_next: { type: 'smoke_xfade', duration_frames: 6 } },
          { shot_id: 'SHOT_003', selected_take_id: 'TK3', source_in_frame: 12, source_out_frame: 96 },
        ],
      },
      takes,
      { mode: 'release' }
    );
    assert.equal(compiled.ok, true);

    const outDir = makeSubDir('pp10_nle');
    const xmlPath = path.join(outDir, 'EP_PP10.xml');
    const manifestPath = path.join(outDir, 'EP_PP10_nle_manifest.json');
    const exp = exportNlePackage({
      edl: compiled.edl,
      targetNle: 'premiere_fcp7_v4',
      outXmlPath: xmlPath,
      outManifestPath: manifestPath,
      packageRoot: outDir,
    });
    assert.equal(exp.ok, true);
    assert.equal(exp.manifest.frame_drift, 0);
    assert.equal(exp.manifest.sequence_duration_frames, exp.manifest.final_clip_end_frame);
    assert.equal(exp.manifest.transition_items_emitted, 1);
    assert.equal(exp.manifest.baked, true);
    assert.equal(exp.manifest.unsupported_effects.length, 1);
    assert.equal(exp.manifest.unsupported_effects[0].type, 'smoke_xfade');
    assert.equal(exp.manifest.unsupported_effects[0].baked, true);
    assert.equal(exp.manifest.nle_import_status, 'XML_GENERATED_UNVERIFIED');
    assert.equal(exp.manifest.relink_manifest.length, 3);
    assert.match(exp.xml, /<xmeml version="4">/);
    assert.match(exp.xml, /<transitionitem>/);
    assert.match(exp.xml, new RegExp(`<duration>${compiled.edl.total_frames}</duration>`));
  });

  test('PP-11: doctor.mjs config precedence (CLI > ENV > projectConfig > safeDefaults), --dry-run 0 mutations, default bridgeUrl, android_adb_required=false, macos_support=NOT_TESTED', () => {
    // 1. Strict precedence CLI > ENV > projectConfig > safeDefaults
    const pDefault = resolveConfig({ cliFlags: {}, env: {}, projectConfig: {} });
    assert.equal(pDefault.config.bridgeUrl, 'http://127.0.0.1:8765');
    assert.equal(pDefault.sources.bridgeUrl, 'default');

    const pProj = resolveConfig({
      cliFlags: {},
      env: {},
      projectConfig: { bridgeUrl: 'http://127.0.0.1:9100', encoder: 'libx264', workers: 2 },
    });
    assert.equal(pProj.config.bridgeUrl, 'http://127.0.0.1:9100');
    assert.equal(pProj.sources.bridgeUrl, 'projectConfig');

    const pEnv = resolveConfig({
      cliFlags: {},
      env: { FLOW_BRIDGE_URL: 'http://127.0.0.1:9200', FILM_ENCODER: 'h264_qsv', FILM_WORKERS: '3' },
      projectConfig: { bridgeUrl: 'http://127.0.0.1:9100', encoder: 'libx264', workers: 2 },
    });
    assert.equal(pEnv.config.bridgeUrl, 'http://127.0.0.1:9200');
    assert.equal(pEnv.sources.bridgeUrl, 'env');

    const pCli = resolveConfig({
      cliFlags: { 'bridge-url': 'http://127.0.0.1:9300', encoder: 'libx264', workers: '4' },
      env: { FLOW_BRIDGE_URL: 'http://127.0.0.1:9200', FILM_ENCODER: 'h264_qsv', FILM_WORKERS: '3' },
      projectConfig: { bridgeUrl: 'http://127.0.0.1:9100', encoder: 'h264_nvenc', workers: 2 },
    });
    assert.equal(pCli.config.bridgeUrl, 'http://127.0.0.1:9300');
    assert.equal(pCli.sources.bridgeUrl, 'cli');
    assert.equal(pCli.config.encoder, 'libx264');
    assert.equal(pCli.config.workers, 4);

    // 2. runDoctor({ dryRun: true }) performs 0 mutations & honestly reports platform flags
    const doc = runDoctor({ dryRun: true, probeEncoders: false });
    assert.equal(doc.verdict, 'PASS');
    assert.equal(doc.exit_code, 0);
    assert.equal(doc.dry_run, true);
    assert.equal(doc.mutations_performed, 0);
    assert.equal(doc.paid_generation_triggered, false);
    assert.equal(doc.approvals_modified, false);
    assert.equal(doc.android_adb_required, false);
    assert.equal(doc.checks.storage.temp.dry_run_no_mutation, true);
    assert.equal(doc.platform.macos_support, process.platform === 'darwin' ? 'VERIFIED_ON_HOST' : 'NOT_TESTED');
  });

  test('PP-12: External artifact URI with expired/signed query params (X-Amz-Signature / expires_at past) rejected BLOCKED (exit 4)', () => {
    const extDir = makeSubDir('pp12_artifacts');
    const clipFile = path.join(extDir, 'shot001.mp4');
    fs.copyFileSync(synthAudioClipA, clipFile);
    const clipSha = sha256File(clipFile);

    const resolver = new ArtifactResolver({
      rootDir: extDir,
      nowProvider: () => Date.parse('2026-12-06T12:00:00Z'),
    });

    // Valid artifact resolves with exact SHA-256
    const okRes = resolver.resolve({ artifact_id: 'art_ok', relative_path: 'shot001.mp4', sha256: clipSha });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.verdict, 'PASS');
    assert.equal(okRes.exit_code, 0);

    // Expired expires_at -> BLOCKED (exit 4) even when local file exists
    const expRes = resolver.resolve({
      artifact_id: 'art_expired',
      relative_path: 'shot001.mp4',
      logical_uri: 'artifact://ep01/shot001.mp4',
      expires_at: '2026-12-01T00:00:00Z',
      sha256: clipSha,
    });
    assert.equal(expRes.ok, false);
    assert.equal(expRes.verdict, 'BLOCKED');
    assert.equal(expRes.exit_code, 4);
    assert.equal(expRes.code, 'ARTIFACT_URI_EXPIRED');

    // External signed URL (X-Amz-Signature) -> BLOCKED (exit 4) in ArtifactResolver AND rejected by artifact-v1 contract
    const signedUri = 'https://r2.example.com/ep01/shot001.mp4?X-Amz-Signature=deadbeef0123456&X-Amz-Expires=300';
    const signedRes = resolver.resolve({
      artifact_id: 'art_signed',
      logical_uri: signedUri,
      sha256: clipSha,
    });
    assert.equal(signedRes.ok, false);
    assert.equal(signedRes.verdict, 'BLOCKED');
    assert.equal(signedRes.exit_code, 4);

    const contractSigned = validateV31Contract('artifact-v1', {
      artifact_id: 'art_signed',
      sha256: clipSha,
      byte_size: fs.statSync(clipFile).size,
      media_type: 'video/mp4',
      logical_uri: signedUri,
      relative_path: 'shot001.mp4',
      metadata: {},
      producing_run: 'run_1',
      parent_hashes: [],
      retention: '30d',
      access_policy: 'internal',
      created_by: 'qa',
      created_at: '2026-12-06T00:00:00Z',
    });
    assert.equal(contractSigned.ok, false);
  });

  test('PP-13: Cache/probe invalidation when 1 byte of media file changes (SHA-256 mismatch caught immediately)', () => {
    const fileCopy = path.join(tmpDir, 'pp13_mutable.mp4');
    fs.copyFileSync(synthAudioClipA, fileCopy);
    const cache = new MediaValidationCache();

    const first = validateVideoMedia(fileCopy, { cache, fullDecode: true });
    assert.equal(first.verdict, 'PASS');
    assert.equal(first.cache_hit, false);
    const shaBefore = first.sha256;

    const second = validateVideoMedia(fileCopy, { cache, fullDecode: true });
    assert.equal(second.verdict, 'PASS');
    assert.equal(second.cache_hit, true);

    // Append 1 byte -> changes file SHA-256 -> cache MUST miss & expectedSha256 MUST fail BLOCKED
    fs.appendFileSync(fileCopy, Buffer.from([0x00]));
    const mismatch = validateVideoMedia(fileCopy, { expectedSha256: shaBefore, cache, fullDecode: true });
    assert.equal(mismatch.verdict, 'BLOCKED');
    assert.equal(mismatch.exit_code, 4);
    assert.equal(mismatch.code, 'HASH_MISMATCH');

    const revalidated = validateVideoMedia(fileCopy, { cache, fullDecode: true });
    assert.equal(revalidated.cache_hit, false);
    assert.notEqual(revalidated.sha256, shaBefore);
    assert.notEqual(revalidated.cache_key, first.cache_key);
  });

  test('PP-14: Real synthetic local FFmpeg render via render.mjs produces conformant master matching compiled EDL frame count & duration', () => {
    const outDir = makeSubDir('pp14_render');
    const shaA = sha256File(synthAudioClipA);
    const shaB = sha256File(synthAudioClipB);
    const episodeManifest = {
      series_id: 'TEST_SERIES',
      episode_id: 'EP_PP14_SYNTH',
      fps_num: 24,
      fps_den: 1,
      resolution: { width: 320, height: 180 },
      audio_sample_rate: 48000,
      shots: [
        { shot_id: 'SHOT_001', act_id: 'act_1', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 24, dialogue_required: true },
        { shot_id: 'SHOT_002', act_id: 'act_1', selected_take_id: 'TK2', source_in_frame: 0, source_out_frame: 24, dialogue_required: true },
      ],
    };
    const takes = {
      TK1: { take_id: 'TK1', shot_id: 'SHOT_001', artifact_path: synthAudioClipA, sha256: shaA, source_total_frames: 24, approval_status: 'APPROVED' },
      TK2: { take_id: 'TK2', shot_id: 'SHOT_002', artifact_path: synthAudioClipB, sha256: shaB, source_total_frames: 24, approval_status: 'APPROVED' },
    };

    const res = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap: takes,
      outputDir: outDir,
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
    });
    assert.equal(res.ok, true);
    assert.equal(res.verdict, 'PASS');
    assert.equal(res.exit_code, 0);
    assert.equal(res.shots_conformed, 2);
    assert.equal(res.shots_approved, 0);
    assert.equal(res.edl.total_frames, 48);
    assert.equal(fs.existsSync(res.master_artifact.file), true);
    assert.equal(res.master_artifact.validation.verdict, 'PASS');
    assert.equal(res.master_artifact.validation.probe.nb_frames, 48);
    assert.ok(Math.abs(res.master_artifact.validation.probe.duration_sec - 2.0) < 0.12);
    assert.equal(res.nle_package.frame_drift, 0);
  });
});

// =========================================================================
// PART 2: SERIES, WORLD STATE & EP01 MIGRATION (SERIES-01..06)
// =========================================================================

describe('V3.1 Series, World State & Migration Suite (SERIES-01 .. SERIES-06)', () => {
  test('SERIES-01: Non-EP01 configurable EP02 fixture (12 shots, 2 acts) compiles EDL, exports NLE & renders cleanly with ZERO code edits', () => {
    const storePath = path.join(makeSubDir('series01'), 'series_store.json');
    const mgr = new SeriesManager({ storePath });
    mgr.createSeries({ series_id: 'BRUNO_S1', title: 'Bruno & The Pips', initial_canon: { scarf: 'blue', pips: 5 } });

    const shaA = sha256File(synthAudioClipA);
    const shaB = sha256File(synthAudioClipB);
    const shots = [];
    const takes = {};
    for (let i = 1; i <= 12; i += 1) {
      const sid = `EP02_SHOT_${String(i).padStart(3, '0')}`;
      const tid = `${sid}_TK01`;
      const actId = i <= 6 ? 'act_1' : 'act_2';
      const clipPath = i % 2 === 1 ? synthAudioClipA : synthAudioClipB;
      const clipSha = i % 2 === 1 ? shaA : shaB;
      shots.push({
        shot_id: sid,
        act_id: actId,
        selected_take_id: tid,
        source_in_frame: 0,
        source_out_frame: 12,
        dialogue_required: true,
      });
      takes[tid] = {
        take_id: tid,
        shot_id: sid,
        artifact_path: clipPath,
        sha256: clipSha,
        source_total_frames: 24,
        approval_status: 'APPROVED',
      };
    }

    const epRes = mgr.createEpisode({
      series_id: 'BRUNO_S1',
      episode_id: 'BRUNO_EP02',
      title: 'EP02 Configurable 12-Shot 2-Act Fixture',
      acts: [
        { act_id: 'act_1', name: 'Act 1', shot_ids: shots.slice(0, 6).map((s) => s.shot_id) },
        { act_id: 'act_2', name: 'Act 2', shot_ids: shots.slice(6).map((s) => s.shot_id) },
      ],
      shots,
      fps_num: 24,
      fps_den: 1,
      resolution: { width: 320, height: 180 },
    });
    assert.equal(epRes.ok, true);

    const outDir = makeSubDir('series01_ep02_render');
    const renderRes = conformAndRenderLocal({
      episodeManifest: epRes.episode,
      selectedTakesMap: takes,
      outputDir: outDir,
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
    });
    assert.equal(renderRes.ok, true);
    assert.equal(renderRes.edl.shot_count, 12);
    assert.equal(renderRes.edl.acts.length, 2);
    assert.equal(renderRes.edl.total_frames, 144);
    assert.equal(renderRes.nle_package.frame_drift, 0);
    assert.equal(renderRes.master_artifact.validation.probe.nb_frames, 144);
  });

  test('SERIES-02: World State isolates declared_state, observed_candidates & approved_state (observed drift never overwrites approved canon)', () => {
    const mgr = new SeriesManager();
    mgr.createSeries({
      series_id: 'S_WSTATE',
      declared_state: { 'bruno.scarf': 'blue' },
      approved_state: { 'bruno.scarf': { value: 'blue', authority: 'human' } },
    });

    const obs = mgr.recordObservedCandidate({
      series_id: 'S_WSTATE',
      shot_id: 'SHOT_003',
      fact_key: 'bruno.scarf',
      observed_value: 'red_drift',
      evidence_ref: 'frame://shot003/f48',
      detector_id: 'vlm_costume_v1',
      confidence: 0.91,
    });
    assert.equal(obs.ok, true);
    assert.equal(obs.approved_state_mutated, false);

    const seriesNow = mgr.getSeries('S_WSTATE');
    assert.equal(seriesNow.declared_state['bruno.scarf'], 'blue');
    assert.equal(seriesNow.approved_state['bruno.scarf'].value, 'blue');
    assert.equal(seriesNow.observed_candidates.length, 1);
    assert.equal(seriesNow.observed_candidates[0].auto_promoted, false);

    // Forged promotion attempt rejected
    const forgedPromote = mgr.promoteCandidateToApproved({
      series_id: 'S_WSTATE',
      candidate_id: obs.candidate.candidate_id,
      expected_revision: 1,
      approval: { actor_type: 'human', actor_id: 'tony', auth_source: 'agent_spoof', decision: 'APPROVED' },
    });
    assert.equal(forgedPromote.ok, false);
    assert.equal(forgedPromote.code, 'FORGED_HUMAN_APPROVAL');
    assert.equal(mgr.getSeries('S_WSTATE').approved_state['bruno.scarf'].value, 'blue');
  });

  test('SERIES-03: EP02 pins canon_revision from EP01 and preserves pinned snapshot when series canon advances', () => {
    const mgr = new SeriesManager();
    mgr.createSeries({ series_id: 'S_PIN', initial_canon: { bruno_scarf: 'blue', pips_count: 5 } });
    const ep2 = mgr.createEpisode({
      series_id: 'S_PIN',
      episode_id: 'EP02',
      shots: [{ shot_id: 'S1' }],
      pin_canon_revision: 1,
    });
    assert.equal(ep2.ok, true);
    assert.equal(ep2.episode.pinned_canon_revision, 1);

    // Advance series canon to rev 2
    const upd = mgr.updateSeriesCanon({
      series_id: 'S_PIN',
      patch: { bruno_scarf: 'winter_gold' },
      expected_revision: 1,
    });
    assert.equal(upd.ok, true);
    assert.equal(upd.canon_revision, 2);
    assert.equal(upd.pinned_episodes_mutated, 0);

    // EP02 still sees pinned rev 1 and detects drift against series rev 2
    const eff = mgr.getEpisodeEffectiveCanon('EP02');
    const latestSeries = mgr.getSeries('S_PIN');
    assert.equal(eff.pinned_canon_revision, 1);
    assert.equal(eff.canon.bruno_scarf, 'blue');
    assert.notEqual(eff.pinned_canon_revision, latestSeries.canon_revision);
  });

  test('SERIES-04: computeRetakeStateDiff identifies exact changed facts, downstream affected_shots & affected_episodes', () => {
    const diff = computeRetakeStateDiff(
      'EP01:SHOT_005',
      { props: { wand: { holder: 'bruno', intact: true } }, costume: { scarf: 'blue' } },
      { props: { wand: { holder: 'pip_1', intact: false } }, costume: { scarf: 'blue' } },
      {
        released_episodes: ['EP01'],
        edges: [
          { from: 'EP01:SHOT_005', to: 'EP01:SHOT_006', episode_id: 'EP01', watched_keys: ['props.wand'] },
          { from: 'EP01:SHOT_006', to: 'EP02:SHOT_001', episode_id: 'EP02', watched_keys: ['props.wand'] },
          { from: 'EP01:SHOT_005', to: 'EP01:SHOT_020', episode_id: 'EP01', watched_keys: ['costume.scarf'] },
        ],
      }
    );

    assert.equal(diff.has_state_change, true);
    assert.equal(diff.state_diff.length, 2);
    assert.deepEqual(diff.affected_shots, ['EP01:SHOT_006', 'EP02:SHOT_001']);
    assert.deepEqual(diff.affected_episodes, ['EP01', 'EP02']);
    assert.equal(diff.invalidation_scope.released_episodes_auto_mutated, false);
    assert.deepEqual(diff.invalidation_scope.released_episodes_needing_new_revision, ['EP01']);
  });

  test('SERIES-05: Optimistic locking rejects stale revision update with REVISION_CONFLICT', () => {
    const mgr = new SeriesManager();
    mgr.createSeries({ series_id: 'S_LOCK', initial_canon: { v: 1 } });
    mgr.createEpisode({ series_id: 'S_LOCK', episode_id: 'EP_LOCK', title: 'Initial', shots: [{ shot_id: 'S1' }] });

    const w1 = mgr.updateEpisode({ episode_id: 'EP_LOCK', patch: { title: 'Agent A Title' }, expected_revision: 1, actor: 'agent_a' });
    assert.equal(w1.ok, true);
    assert.equal(w1.optimistic_revision, 2);

    const w2 = mgr.updateEpisode({ episode_id: 'EP_LOCK', patch: { title: 'Agent B Stale Title' }, expected_revision: 1, actor: 'agent_b' });
    assert.equal(w2.ok, false);
    assert.equal(w2.code, 'REVISION_CONFLICT');
    assert.equal(w2.expected_revision, 1);
    assert.equal(w2.actual_revision, 2);
    assert.equal(mgr.getEpisode('EP_LOCK').title, 'Agent A Title');
  });

  test('SERIES-06: importLegacyEp01 --dry-run imports 25 shots/3 acts/18 refs as IMPORTED_UNVERIFIED (REVIEW exit 3, 189.25s mismatch) & rolls back cleanly on mid-import error', () => {
    const dry = importLegacyEp01({
      projectDir: EP01_PROJECT_DIR,
      policyPath: POLICY_PATH,
      dryRun: true,
    });
    assert.equal(dry.verdict, 'REVIEW');
    assert.equal(dry.exit_code, 3);
    assert.equal(dry.dry_run, true);
    assert.equal(dry.mutations_applied, 0);
    assert.equal(dry.import_status, 'IMPORTED_UNVERIFIED');
    assert.equal(dry.auto_approved, false);
    assert.equal(dry.counts.shots, 25);
    assert.equal(dry.counts.acts, 3);
    assert.equal(dry.counts.reference_assets, 18);
    assert.equal(dry.counts.takes_approved, 0);
    assert.equal(dry.counts.takes_imported_unverified, 25);
    assert.equal(dry.runtime_policy_check.legacy_master_duration_sec, 189.25);
    assert.equal(dry.runtime_policy_check.within_policy, false);
    assert.ok(dry.review_findings.some((f) => f.code === 'RUNTIME_POLICY_MISMATCH_LEGACY'));

    // Transactional rollback on mid-import error leaves 0 partial rows in SeriesManager
    const storePath = path.join(makeSubDir('series06_rollback'), 'store.json');
    const mgr = new SeriesManager({ storePath });
    const rolled = importLegacyEp01({
      projectDir: EP01_PROJECT_DIR,
      policyPath: POLICY_PATH,
      dryRun: false,
      manager: mgr,
      injectMidTransactionError: true,
    });
    assert.equal(rolled.verdict, 'FAIL');
    assert.equal(rolled.code, 'IMPORT_TRANSACTION_ROLLED_BACK');
    assert.equal(rolled.rolled_back, true);
    assert.equal(rolled.mutations_applied, 0);
    assert.equal(mgr.getSeries('BRUNO_AND_THE_PIPS'), null);
    assert.equal(mgr.getEpisode('BRUNO_EP01'), null);
  });
});

// =========================================================================
// PART 3: COST LEDGER & BUDGET HARD-CAP (COST-01..04)
// =========================================================================

describe('V3.1 Cost Ledger & Budget Policy Suite (COST-01 .. COST-04)', () => {
  test('COST-01: Unknown provider price stored as estimate_amount: null (NEVER 0), conservative unknown_exposure_estimate enforced, cost_per_approved_minute=null when 0s', () => {
    const { db } = openTempDb('cost01');
    const ledger = new CostLedgerService(db);

    ledger.setBudgetPolicy({
      project_id: 'proj_c1',
      episode_id: 'EP01',
      currency: 'USD',
      hard_cap_amount: 3.0,
      unknown_exposure_estimate: 2.0,
    });

    // Reserve unknown price -> estimate_amount strictly null (NEVER 0!)
    const r1 = ledger.reserveForJob({
      project_id: 'proj_c1',
      episode_id: 'EP01',
      shot_id: 'SHOT_001',
      take_id: 'TK01',
      idempotency_key: 'cost01_unk_1',
      estimate_amount: null,
      currency: 'USD',
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.cost_event.estimate_amount, null);
    assert.equal(r1.cost_event.unknown_exposure_amount, 2.0);
    assert.equal(r1.cost_event.reconciliation_status, 'PENDING');

    // Second unknown reservation ($2.00 + $2.00 > $3.00 cap) -> blocked BUDGET_EXCEEDED
    const r2 = ledger.reserveForJob({
      project_id: 'proj_c1',
      episode_id: 'EP01',
      shot_id: 'SHOT_002',
      take_id: 'TK01',
      idempotency_key: 'cost01_unk_2',
      estimate_amount: null,
      currency: 'USD',
    });
    assert.equal(r2.ok, false);
    assert.equal(r2.code, ERROR_CODES.BUDGET_EXCEEDED);

    // 0 approved seconds -> cost_per_approved_minute strictly null (NOT_AVAILABLE)
    const report = ledger.getEpisodeCostReport({ project_id: 'proj_c1', episode_id: 'EP01', approved_master_seconds: 0 });
    assert.equal(report.ok, true);
    assert.equal(report.unknown_usage_events_count, 1);
    assert.equal(report.unknown_exposure_by_currency.USD, 2.0);
    assert.equal(report.cost_per_approved_minute, null);
    assert.equal(report.cost_per_approved_minute_status, 'NOT_AVAILABLE');
  });

  test('COST-02: Retry with same idempotency_key does NOT double-charge; retake with new key/take DOES record separately', () => {
    const { db } = openTempDb('cost02');
    const ledger = new CostLedgerService(db);

    const a1 = ledger.reserveForJob({
      project_id: 'proj_c2',
      episode_id: 'EP01',
      shot_id: 'SHOT_005',
      take_id: 'SHOT_005_TK01',
      idempotency_key: 'cost02_retry_key',
      estimate_amount: 0.75,
      currency: 'USD',
    });
    const a2 = ledger.reserveForJob({
      project_id: 'proj_c2',
      episode_id: 'EP01',
      shot_id: 'SHOT_005',
      take_id: 'SHOT_005_TK01',
      idempotency_key: 'cost02_retry_key',
      estimate_amount: 0.75,
      currency: 'USD',
    });
    assert.equal(a1.ok, true);
    assert.equal(a2.ok, true);
    assert.equal(a2.idempotent, true);
    assert.equal(a2.created, false);
    assert.equal(a2.cost_event.cost_event_id, a1.cost_event.cost_event_id);

    // Retake (rejected take 1 -> take 2) with new idempotency_key records separate billable attempt
    const retake = ledger.reserveForJob({
      project_id: 'proj_c2',
      episode_id: 'EP01',
      shot_id: 'SHOT_005',
      take_id: 'SHOT_005_TK02',
      idempotency_key: 'cost02_retake_key',
      estimate_amount: 0.75,
      currency: 'USD',
    });
    assert.equal(retake.ok, true);
    assert.equal(retake.created, true);

    const report = ledger.getEpisodeCostReport({ project_id: 'proj_c2', episode_id: 'EP01' });
    assert.equal(report.billable_attempts_count, 2);
    assert.equal(report.retake_events_count, 1);
    assert.equal(report.pending_estimates_by_currency.USD, 1.5);
  });

  test('COST-03: Separate maps for USD vs VND and veo_credits vs kling_credits (zero cross-currency/credit mixing)', () => {
    const { db } = openTempDb('cost03');
    const ledger = new CostLedgerService(db);

    const usdVeo = ledger.reserveForJob({
      project_id: 'proj_c3',
      episode_id: 'EP01',
      idempotency_key: 'c3_usd_veo',
      estimate_amount: 2.5,
      currency: 'USD',
      provider_credits_estimated: 100,
      credit_unit: 'veo_credits',
    });
    const vndKling = ledger.reserveForJob({
      project_id: 'proj_c3',
      episode_id: 'EP01',
      idempotency_key: 'c3_vnd_kling',
      estimate_amount: 50000,
      currency: 'VND',
      provider_credits_estimated: 40,
      credit_unit: 'kling_credits',
    });
    assert.equal(usdVeo.ok, true);
    assert.equal(vndKling.ok, true);

    // Cross-currency or cross-credit adjustment against parent MUST be rejected (409)
    const badCurr = ledger.recordActualOrAdjustment({
      idempotency_key: 'c3_bad_curr',
      adjustment_of_event_id: usdVeo.cost_event.cost_event_id,
      actual_amount: 1000,
      currency: 'VND',
    });
    assert.equal(badCurr.ok, false);
    assert.equal(badCurr.code, 'CURRENCY_MISMATCH');

    const badCredit = ledger.recordActualOrAdjustment({
      idempotency_key: 'c3_bad_credit',
      adjustment_of_event_id: usdVeo.cost_event.cost_event_id,
      actual_amount: 2.0,
      currency: 'USD',
      provider_credits_actual: 50,
      credit_unit: 'kling_credits',
    });
    assert.equal(badCredit.ok, false);
    assert.equal(badCredit.code, 'CREDIT_UNIT_MISMATCH');

    const report = ledger.getEpisodeCostReport({ project_id: 'proj_c3', episode_id: 'EP01' });
    assert.deepEqual(report.currencies, ['USD', 'VND']);
    assert.deepEqual(report.credit_units, ['kling_credits', 'veo_credits']);
    assert.equal(report.pending_estimates_by_currency.USD, 2.5);
    assert.equal(report.pending_estimates_by_currency.VND, 50000);
    assert.equal(report.provider_credits_estimated_by_unit.veo_credits, 100);
    assert.equal(report.provider_credits_estimated_by_unit.kling_credits, 40);
  });

  test('COST-04: Late actuals, adjustments & negative refunds preserve original RESERVATION estimate rows and compute exact net actual_verified_by_currency', () => {
    const { db } = openTempDb('cost04');
    const ledger = new CostLedgerService(db);

    const resv = ledger.reserveForJob({
      project_id: 'proj_c4',
      episode_id: 'EP01',
      shot_id: 'SHOT_001',
      take_id: 'TK01',
      idempotency_key: 'c4_resv',
      estimate_amount: 1.25,
      currency: 'USD',
    });
    assert.equal(resv.ok, true);

    const act = ledger.recordActualOrAdjustment({
      idempotency_key: 'c4_actual',
      adjustment_of_event_id: resv.cost_event.cost_event_id,
      actual_amount: 1.0,
      currency: 'USD',
      usage_source: 'provider_invoice',
    });
    assert.equal(act.ok, true);
    assert.equal(act.cost_event.event_kind, 'ACTUAL');

    const refund = ledger.recordActualOrAdjustment({
      idempotency_key: 'c4_refund',
      adjustment_of_event_id: resv.cost_event.cost_event_id,
      actual_amount: -0.4,
      currency: 'USD',
      reconciliation_status: 'REFUNDED',
      usage_source: 'provider_refund',
    });
    assert.equal(refund.ok, true);
    assert.equal(refund.cost_event.event_kind, 'REFUND');

    // Original RESERVATION row preserved untouched (strictly append-only)
    const origRow = db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [resv.cost_event.cost_event_id]);
    assert.equal(origRow.estimate_amount, 1.25);
    assert.equal(origRow.event_kind, 'RESERVATION');

    const report = ledger.getEpisodeCostReport({
      project_id: 'proj_c4',
      episode_id: 'EP01',
      approved_master_seconds: 180,
    });
    assert.equal(report.actual_verified_by_currency.USD, 0.6);
    assert.equal(report.pending_estimates_by_currency.USD, undefined);
    assert.equal(report.cost_per_approved_minute_status, 'AVAILABLE');
    assert.equal(report.cost_per_approved_minute.by_currency.USD.actual_verified_per_minute, 0.2);
  });
});

// =========================================================================
// PART 4: OPERATIONS, MIGRATION, ROLLBACK, CONCURRENCY & PROFILE (OPS-01..04)
// =========================================================================

describe('V3.1 Operations, Migration, Concurrency & Profile Suite (OPS-01 .. OPS-04)', () => {
  test('OPS-01: cli.mjs migrate --dry-run (0 mutations), migrate, simulateMidTxErrorAt clean rollback, hot WAL backup + integrity-verified restore', () => {
    const dir = makeSubDir('ops01');
    const dbPath = path.join(dir, 'ops01_runtime.sqlite');
    const backupPath = path.join(dir, 'ops01_backup.sqlite');
    const manifestPath = path.join(dir, 'ops01_backup.manifest.json');
    const restoredPath = path.join(dir, 'ops01_restored.sqlite');

    // 1. migrate --dry-run -> 0 mutations, DB file not created
    const dry = spawnSync(process.execPath, [FILM_CORE_CLI, 'migrate', '--db', dbPath, '--dry-run'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(dry.status, 0);
    const dryJson = JSON.parse(dry.stdout);
    assert.equal(dryJson.dry_run, true);
    assert.equal(dryJson.mutations_performed, 0);
    assert.equal(fs.existsSync(dbPath), false);

    // 2. Real migrate -> creates WAL DB with all 22 tables
    const mig = spawnSync(process.execPath, [FILM_CORE_CLI, 'migrate', '--db', dbPath], {
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(mig.status, 0);
    const migJson = JSON.parse(mig.stdout);
    assert.equal(migJson.ok, true);
    assert.equal(migJson.journal_mode, 'wal');
    assert.ok(migJson.tables.length >= 22);

    // 3. Seed row + verify simulateMidTxErrorAt rolls back completely (0 partial rows)
    const db = new FilmCoreDb({ dbPath, migrationsDir: MIGRATIONS_DIR });
    const nowIso = '2026-12-06T12:00:00.000Z';
    db.run(
      `INSERT INTO accounts (account_id, label, provider, created_at, updated_at) VALUES ('acct_keep', 'Keep', 'google-flow', ?, ?)`,
      [nowIso, nowIso]
    );
    const midTxFail = db.tx(
      [
        {
          mode: 'run',
          sql: `INSERT INTO accounts (account_id, label, provider, created_at, updated_at) VALUES ('acct_partial', 'Partial', 'google-flow', ?, ?)`,
          params: [nowIso, nowIso],
        },
        {
          mode: 'run',
          sql: `INSERT INTO accounts (account_id, label, provider, created_at, updated_at) VALUES ('acct_never', 'Never', 'google-flow', ?, ?)`,
          params: [nowIso, nowIso],
        },
      ],
      { simulateMidTxErrorAt: 1 }
    );
    assert.equal(midTxFail.ok, false);
    assert.equal(db.queryOne(`SELECT * FROM accounts WHERE account_id = 'acct_partial'`), null);
    assert.ok(db.queryOne(`SELECT * FROM accounts WHERE account_id = 'acct_keep'`));

    // 4. Hot WAL backup + restore verified by PRAGMA integrity_check=ok & SHA-256 manifest
    const bk = spawnSync(
      process.execPath,
      [FILM_CORE_CLI, 'backup', '--db', dbPath, '--out', backupPath, '--manifest', manifestPath],
      { encoding: 'utf8', windowsHide: true }
    );
    assert.equal(bk.status, 0);
    const bkJson = JSON.parse(bk.stdout);
    assert.equal(bkJson.ok, true);
    assert.equal(bkJson.manifest.integrity_check, 'ok');
    assert.match(bkJson.manifest.sha256, /^[a-f0-9]{64}$/);

    const rs = spawnSync(
      process.execPath,
      [FILM_CORE_CLI, 'restore', '--backup', backupPath, '--target', restoredPath, '--manifest', manifestPath],
      { encoding: 'utf8', windowsHide: true }
    );
    assert.equal(rs.status, 0);
    const rsJson = JSON.parse(rs.stdout);
    assert.equal(rsJson.ok, true);
    assert.equal(rsJson.integrity_check, 'ok');
    assert.deepEqual(rsJson.foreign_key_violations, []);

    const restoredDb = new FilmCoreDb({ dbPath: restoredPath, migrationsDir: MIGRATIONS_DIR });
    assert.ok(restoredDb.queryOne(`SELECT * FROM accounts WHERE account_id = 'acct_keep'`));
  });

  test('OPS-02: Rollback safety during UNKNOWN — UNKNOWN never reset to READY, releaseReservation blocked, resolveReviewRequired requires LINK_EXISTING or CREATE_NEW_INTENT', () => {
    const { db } = openTempDb('ops02');
    const accountPolicy = new AccountPolicyService(db);
    const jobService = new JobService(db, accountPolicy);
    const reconcileService = new ReconcileService(db, jobService);
    const ledger = new CostLedgerService(db);

    const created = jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_ops02',
      account_id: 'acct_ops02',
      shot_id: 'SHOT_009',
      prompt: 'Bruno inspects lantern, no background music',
      idempotency_key: 'ops02_job_1',
    });
    const resv = ledger.reserveForJob({
      project_id: 'ep01',
      episode_id: 'EP01',
      shot_id: 'SHOT_009',
      take_id: created.job.take_id,
      job_id: created.job.job_id,
      idempotency_key: 'ops02_resv_1',
      estimate_amount: 1.0,
      currency: 'USD',
    });
    assert.equal(resv.ok, true);

    const lease = jobService.claimLease({ job_id: created.job.job_id, profile_id: 'prof_1' });
    const grant = jobService.requestSubmitGrant({ job_id: created.job.job_id, profile_id: 'prof_1', lease_epoch: lease.lease_epoch });
    jobService.beginSubmit({ job_id: created.job.job_id, profile_id: 'prof_1', lease_epoch: lease.lease_epoch, submit_grant_id: grant.submit_grant_id });

    // releaseReservation blocked while SUBMITTING
    const relSub = ledger.releaseReservation({
      reservation_event_id: resv.cost_event.cost_event_id,
      idempotency_key: 'ops02_rel_sub',
      job_status: 'SUBMITTING',
    });
    assert.equal(relSub.ok, false);
    assert.equal(relSub.code, ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE);

    // Move to UNKNOWN -> cannot transition UNKNOWN -> READY AND cannot release reservation
    jobService.recordSubmitResult({ job_id: created.job.job_id, lease_epoch: lease.lease_epoch, outcome: 'DISCONNECT' });
    const illegalReset = jobService.transitionJob({ job_id: created.job.job_id, to_state: 'READY', actor: 'rollback' });
    assert.equal(illegalReset.ok, false);
    assert.equal(illegalReset.code, ERROR_CODES.ILLEGAL_STATE_TRANSITION);

    const relUnk = ledger.releaseReservation({
      reservation_event_id: resv.cost_event.cost_event_id,
      idempotency_key: 'ops02_rel_unk',
      job_status: 'UNKNOWN',
    });
    assert.equal(relUnk.ok, false);
    assert.equal(relUnk.code, ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE);

    // Reconcile with empty evidence -> REVIEW_REQUIRED -> invalid decision rejected -> CREATE_NEW_INTENT succeeds with credit-risk audit
    const rev = reconcileService.reconcileUnknownJob({ job_id: created.job.job_id, providerEvidence: [] });
    assert.equal(rev.resolution, 'REVIEW_REQUIRED');

    const badDec = reconcileService.resolveReviewRequired({
      job_id: created.job.job_id,
      decision: 'BLIND_RETRY',
      actor: 'operator',
      reason: 'retry',
    });
    assert.equal(badDec.ok, false);
    assert.equal(badDec.code, 'INVALID_REVIEW_DECISION');

    const newIntent = reconcileService.resolveReviewRequired({
      job_id: created.job.job_id,
      decision: 'CREATE_NEW_INTENT',
      actor: 'tony',
      reason: 'Verified absent in Flow UI history',
      evidence_ref: 'screenshot://flow_history_empty',
    });
    assert.equal(newIntent.ok, true);
    assert.equal(newIntent.credit_risk_logged, true);
    assert.equal(newIntent.previous_job.status, 'CANCELLED');
    assert.notEqual(newIntent.new_job.generation_intent_id, created.job.generation_intent_id);
    assert.notEqual(newIntent.new_job.take_id, created.job.take_id);
  });

  test('OPS-03: Real 2-OS-process concurrent worker race for last $1.00 hard cap -> strictly 1 winner + 1 BUDGET_EXCEEDED', async () => {
    const { db, dbPath } = openTempDb('ops03_race');
    const ledger = new CostLedgerService(db);
    ledger.setBudgetPolicy({
      project_id: 'proj_race',
      episode_id: 'EP01',
      currency: 'USD',
      hard_cap_amount: 1.0,
      unknown_exposure_estimate: 1.0,
    });

    const dbModUrl = pathToFileURL(path.join(RUNTIME_DIR, 'db.cjs')).href;
    const ledgerModUrl = pathToFileURL(path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'finance', 'cost-ledger.mjs')).href;

    const workerScript = `
      import { createRequire } from 'node:module';
      import { CostLedgerService } from ${JSON.stringify(ledgerModUrl)};
      const require = createRequire(import.meta.url);
      const { FilmCoreDb } = require(${JSON.stringify(path.join(RUNTIME_DIR, 'db.cjs'))});
      const dbPath = process.argv[1];
      const workerId = process.argv[2];
      const db = new FilmCoreDb({ dbPath, migrationsDir: ${JSON.stringify(MIGRATIONS_DIR)}, busyTimeoutMs: 10000 });
      const ledger = new CostLedgerService(db);
      const res = ledger.reserveForJob({
        project_id: 'proj_race',
        episode_id: 'EP01',
        shot_id: 'SHOT_' + workerId,
        take_id: 'TK_' + workerId,
        idempotency_key: 'race_key_' + workerId,
        estimate_amount: 1.0,
        currency: 'USD',
        actor: workerId,
      });
      console.log(JSON.stringify({ workerId, ok: res.ok, code: res.code || null, cost_event_id: res.cost_event?.cost_event_id || null }));
    `;

    const runWorker = (workerId) =>
      new Promise((resolve, reject) => {
        const child = spawn(
          process.execPath,
          ['--input-type=module', '-e', workerScript, dbPath, workerId],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
        );
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
        child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
        child.on('error', reject);
        child.on('close', (code) => {
          if (code !== 0) {
            reject(new Error(`Worker ${workerId} exited ${code}: ${stderr}`));
            return;
          }
          resolve(JSON.parse(stdout.trim()));
        });
      });

    // Launch both OS processes simultaneously!
    const results = await Promise.all([runWorker('W1'), runWorker('W2')]);
    const winners = results.filter((r) => r.ok === true);
    const losers = results.filter((r) => r.ok === false);

    assert.equal(winners.length, 1, `Expected strictly 1 winner, got ${JSON.stringify(results)}`);
    assert.equal(losers.length, 1, `Expected strictly 1 loser, got ${JSON.stringify(results)}`);
    assert.equal(losers[0].code, ERROR_CODES.BUDGET_EXCEEDED);

    const rowCount = db.queryOne(`SELECT COUNT(*) AS cnt FROM cost_events WHERE project_id = 'proj_race'`);
    assert.equal(Number(rowCount.cnt), 1);
  });

  test('OPS-04: scripts/verify.mjs --profile film exits 0 (PASS, skips ao/adb/android_sdk) AND cli.mjs dashboard & cost-report exit 0 on migrated SQLite DB', () => {
    // 1. verify.mjs --profile film
    const ver = spawnSync(process.execPath, [VERIFY_SCRIPT, '--profile', 'film'], {
      cwd: STUDIO_ROOT,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 60000,
    });
    assert.equal(ver.status, 0, `verify.mjs --profile film exited ${ver.status}: ${ver.stdout} ${ver.stderr}`);
    const verJson = JSON.parse(ver.stdout.trim());
    assert.equal(verJson.profile, 'film');
    assert.equal(verJson.overall_status, 'PASS');
    assert.equal(verJson.failed_count, 0);
    const skippedChecks = (verJson.skipped_non_film_checks || []).map((s) => s.check);
    assert.ok(skippedChecks.includes('ao'));
    assert.ok(skippedChecks.includes('adb'));
    assert.ok(skippedChecks.includes('android_sdk'));

    // 2. cli.mjs dashboard & cost-report on migrated SQLite DB
    const { db, dbPath } = openTempDb('ops04_cli');
    const ledger = new CostLedgerService(db);
    ledger.reserveForJob({
      project_id: 'proj_ops04',
      episode_id: 'EP01',
      idempotency_key: 'ops04_ce_1',
      estimate_amount: 0.5,
      currency: 'USD',
    });

    const dash = spawnSync(
      process.execPath,
      [FILM_CORE_CLI, 'dashboard', '--db', dbPath, '--project', 'proj_ops04', '--episode', 'EP01'],
      { encoding: 'utf8', windowsHide: true }
    );
    assert.equal(dash.status, 0);
    const dashJson = JSON.parse(dash.stdout);
    assert.equal(dashJson.verdict, 'PASS');
    assert.equal(dashJson.project_id, 'proj_ops04');
    assert.equal(dashJson.cost_summary.pending_estimates_by_currency.USD, 0.5);

    const costRep = spawnSync(
      process.execPath,
      [FILM_CORE_CLI, 'cost-report', '--db', dbPath, '--project', 'proj_ops04', '--episode', 'EP01', '--approved-seconds', '0'],
      { encoding: 'utf8', windowsHide: true }
    );
    assert.equal(costRep.status, 0);
    const costJson = JSON.parse(costRep.stdout);
    assert.equal(costJson.verdict, 'PASS');
    assert.equal(costJson.cost_per_approved_minute, null);
  });
});

describe('V3.1 Red-Team Regression Locks — PostProd, EDL, Series & Preprod Gate (CRIT-02, MAJ-02, MAJ-03)', () => {
  test('REDTEAM-PP-01 (CRIT-02): Episode, WorldState & EDL pass validateV31Contract (0 errors) AND edl-compiler honors source_in_frames/source_out_frames + string "1280x720"', () => {
    const dir = makeSubDir('redteam_pp01_contracts');
    const mgr = new SeriesManager({ storePath: path.join(dir, 'series.json') });

    const sRes = mgr.createSeries({
      series_id: 'REDTEAM_SERIES',
      title: 'Red-Team Canonical Contracts',
      initial_canon: { hero_coat: 'navy_blue' },
      declared_state: { weather: 'clear' },
      approved_state: { hero_coat: { value: 'navy_blue', authority: 'human' } },
    });
    assert.equal(sRes.ok, true);

    const epRes = mgr.createEpisode({
      series_id: 'REDTEAM_SERIES',
      episode_id: 'RT_EP01',
      title: 'Canonical 720p Episode',
      fps_num: 24,
      fps_den: 1,
      resolution: '1280x720',
      acts: [{ act_id: 'act_1', title: 'Act 1', shot_ids: ['SHOT_001', 'SHOT_002'] }],
      shots: [
        {
          shot_id: 'SHOT_001',
          selected_take_id: 'TK01',
          source_in_frames: 12,
          source_out_frames: 60,
          transition_to_next: { type: 'cross_dissolve', duration_frames: 6 },
        },
        {
          shot_id: 'SHOT_002',
          selected_take_id: 'TK02',
          source_in_frames: 6,
          source_out_frames: 54,
          transition_to_next: { type: 'hard_cut', duration_frames: 0 },
        },
      ],
    });
    assert.equal(epRes.ok, true);

    // 1. Canonical Episode schema
    const vEp = validateV31Contract('episode', epRes.episode);
    assert.equal(vEp.ok, true, `Episode schema errors: ${vEp.errors.join('; ')}`);

    // 2. Canonical WorldState schema
    const ws = mgr.getWorldState('RT_EP01');
    const vWs = validateV31Contract('world-state', ws);
    assert.equal(vWs.ok, true, `WorldState schema errors: ${vWs.errors.join('; ')}`);

    // 3. Canonical EDL schema + plural source_in_frames/source_out_frames + string "1280x720"
    const sha1 = sha256Hex('rt_pp01_take1');
    const sha2 = sha256Hex('rt_pp01_take2');
    const edlRes = compileEdl(
      epRes.episode,
      {
        TK01: {
          take_id: 'TK01',
          artifact_id: 'art_rt_tk01',
          sha256: sha1,
          relative_path: 'clips/SHOT_001.mp4',
          source_total_frames: 96,
          approval_status: 'APPROVED',
        },
        TK02: {
          take_id: 'TK02',
          artifact_id: 'art_rt_tk02',
          sha256: sha2,
          relative_path: 'clips/SHOT_002.mp4',
          source_total_frames: 96,
          approval_status: 'APPROVED',
        },
      },
      { mode: 'release' }
    );
    assert.equal(edlRes.ok, true, `compileEdl failed: ${JSON.stringify(edlRes)}`);
    assert.equal(edlRes.edl.resolution.width, 1280);
    assert.equal(edlRes.edl.resolution.height, 720);
    assert.equal(edlRes.edl.shots[0].source_in_frame, 12);
    assert.equal(edlRes.edl.shots[0].source_out_frame, 60);
    assert.equal(edlRes.edl.shots[1].source_in_frame, 6);
    assert.equal(edlRes.edl.shots[1].source_out_frame, 54);
    // 48 + 48 = 96 timeline frames with centered 6f cross_dissolve using source handles [45..51)
    assert.equal(edlRes.edl.total_frames, 96);
    assert.equal(edlRes.edl.transitions.length, 1);
    assert.equal(edlRes.edl.transitions[0].type, 'cross_dissolve');
    assert.equal(edlRes.edl.transitions[0].duration_frames, 6);
    assert.equal(edlRes.edl.transitions[0].cut_frame, 48);

    const vEdl = validateV31Contract('edl', edlRes.edl);
    assert.equal(vEdl.ok, true, `EDL schema errors: ${vEdl.errors.join('; ')}`);
  });

  test('REDTEAM-PP-02 (MAJ-02): Crafted 6KB PNG with 0xAA garbage IDAT + 0x00000000 CRC is rejected FAIL (exit 2)', () => {
    const dir = makeSubDir('redteam_pp02_png');
    const badPngPath = path.join(dir, 'crafted_6kb_garbage_idat.png');

    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ihdrData = Buffer.alloc(13);
    ihdrData.writeUInt32BE(1280, 0);
    ihdrData.writeUInt32BE(720, 4);
    ihdrData[8] = 8; // bit depth
    ihdrData[9] = 2; // RGB
    const ihdrLen = Buffer.alloc(4);
    ihdrLen.writeUInt32BE(13, 0);
    const ihdrChunk = Buffer.concat([ihdrLen, Buffer.from('IHDR', 'ascii'), ihdrData, Buffer.alloc(4, 0x00)]);

    const garbageIdat = Buffer.alloc(6000, 0xaa);
    const idatLen = Buffer.alloc(4);
    idatLen.writeUInt32BE(garbageIdat.length, 0);
    const idatChunk = Buffer.concat([idatLen, Buffer.from('IDAT', 'ascii'), garbageIdat, Buffer.alloc(4, 0x00)]);

    const iendChunk = Buffer.concat([Buffer.alloc(4, 0x00), Buffer.from('IEND', 'ascii'), Buffer.alloc(4, 0x00)]);
    fs.writeFileSync(badPngPath, Buffer.concat([sig, ihdrChunk, idatChunk, iendChunk]));

    const res = validateImageMedia(badPngPath, { minWidth: 64, minHeight: 64 });
    assert.equal(res.verdict, 'FAIL');
    assert.equal(res.exit_code, 2);
  });

  test('REDTEAM-PP-03 (MAJ-02): RELEASED episode is immutable & promotion to RELEASED requires verified approval', () => {
    const dir = makeSubDir('redteam_pp03_imm');
    const mgr = new SeriesManager({ storePath: path.join(dir, 'series_imm.json') });
    mgr.createSeries({ series_id: 'SER_IMM', title: 'Immutability Test' });
    const epRes = mgr.createEpisode({
      series_id: 'SER_IMM',
      episode_id: 'EP_IMM_01',
      shots: [{ shot_id: 'SHOT_001', source_in_frames: 0, source_out_frames: 48 }],
    });
    assert.equal(epRes.ok, true);

    // 1. Promoting to RELEASED without approval MUST fail closed
    const unapprovedRelease = mgr.updateEpisode({
      episode_id: 'EP_IMM_01',
      patch: { status: 'RELEASED' },
      expected_revision: 1,
    });
    assert.equal(unapprovedRelease.ok, false);
    assert.equal(unapprovedRelease.code, 'RELEASE_APPROVAL_REQUIRED');

    // 2. Promoting with verified human session approval succeeds
    const approvedRelease = mgr.updateEpisode({
      episode_id: 'EP_IMM_01',
      patch: { status: 'RELEASED' },
      expected_revision: 1,
      approval: {
        approval_id: 'apr_release_imm_01',
        actor_type: 'human',
        actor_id: 'tony_pham',
        auth_source: 'authenticated_human_session',
        session_id: 'sess_imm_ok',
        caller_identity: { type: 'human_session', session_id: 'sess_imm_ok', verified: true },
        decision: 'APPROVED',
        expires_at: '2030-01-01T00:00:00Z',
      },
      trustedAuthContext: { type: 'human_session', session_id: 'sess_imm_ok', verified: true },
      verifiedSessionIds: ['sess_imm_ok'],
    });
    assert.equal(approvedRelease.ok, true);
    assert.equal(approvedRelease.episode.status, 'RELEASED');

    // 3. Any subsequent mutation on RELEASED episode MUST be rejected with RELEASED_EPISODE_IMMUTABLE
    const mutateReleased = mgr.updateEpisode({
      episode_id: 'EP_IMM_01',
      patch: { title: 'Tampered Title After Release' },
      expected_revision: approvedRelease.episode.optimistic_revision,
    });
    assert.equal(mutateReleased.ok, false);
    assert.equal(mutateReleased.code, 'RELEASED_EPISODE_IMMUTABLE');
  });

  test('REDTEAM-PP-04 (MAJ-03): preprod-gate.cjs default verifyPostprodReadyGate fails closed on missing selected_takes.json & silent MP4 with 4-verdict & non-zero exit_code', () => {
    // 1. Missing selected_takes.json (default strictV3=true, no opts passed) -> BLOCKED (exit 4)
    const dirMissing = makeSubDir('redteam_pp04_missing');
    fs.mkdirSync(path.join(dirMissing, 'clips'), { recursive: true });
    fs.writeFileSync(
      path.join(dirMissing, 'scenes.json'),
      JSON.stringify({ prompts: ['SHOT_001: Bruno opens the door, spoken dialogue only, no background music'] })
    );
    // Generate valid 2.0s clip WITH audio (>50KB MIN_VIDEO_BYTES) so missing selected_takes.json is isolated -> BLOCKED (exit 4)
    const validClipMissing = path.join(dirMissing, 'clips', 'SHOT_001.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=2',
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2,aformat=channel_layouts=stereo',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p',
        '-r', '24', '-fps_mode', 'cfr',
        '-c:a', 'aac', '-ar', '48000', '-ac', '2',
        '-movflags', '+faststart',
        validClipMissing,
      ],
      { windowsHide: true }
    );
    assert.ok(fs.statSync(validClipMissing).size >= 50000, 'Synthetic 2s clip must exceed MIN_VIDEO_BYTES (50KB)');

    const resMissing = preprodGate.verifyPostprodReadyGate(dirMissing);
    assert.equal(resMissing.ok, false);
    assert.equal(resMissing.strictV3, true);
    assert.equal(resMissing.verdict, 'BLOCKED', `Expected BLOCKED, got ${JSON.stringify(resMissing)}`);
    assert.equal(resMissing.exit_code, 4);

    // 2. Valid selected_takes.json + flow_queue_log.json pointing to a real 2.0s >50KB SILENT MP4 -> FAIL (exit 2)
    const dirSilent = makeSubDir('redteam_pp04_silent');
    fs.mkdirSync(path.join(dirSilent, 'clips'), { recursive: true });
    const silentDest = path.join(dirSilent, 'clips', 'SHOT_001.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=2',
        '-an',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p',
        '-r', '24', '-fps_mode', 'cfr',
        '-movflags', '+faststart',
        silentDest,
      ],
      { windowsHide: true }
    );
    assert.ok(fs.statSync(silentDest).size >= 50000, 'Synthetic 2s silent MP4 must exceed MIN_VIDEO_BYTES (50KB)');
    const silentSha = sha256File(silentDest);

    fs.writeFileSync(
      path.join(dirSilent, 'scenes.json'),
      JSON.stringify({ prompts: ['SHOT_001: Bruno speaks clearly, spoken dialogue only, no background music'] })
    );
    fs.writeFileSync(
      path.join(dirSilent, 'selected_takes.json'),
      JSON.stringify({
        takes: [
          {
            shot_label: 'SHOT_001',
            take_id: 'TK01',
            state: 'APPROVED',
            artifact_path: 'clips/SHOT_001.mp4',
            output_sha256: silentSha,
          },
        ],
      })
    );
    fs.writeFileSync(
      path.join(dirSilent, 'flow_queue_log.json'),
      JSON.stringify({ items: [{ label: 'SHOT_001', status: 'done' }] })
    );

    const resSilent = preprodGate.verifyPostprodReadyGate(dirSilent);
    assert.equal(resSilent.ok, false);
    assert.equal(resSilent.verdict, 'FAIL');
    assert.equal(resSilent.exit_code, 2);
  });
});

// =========================================================================
// PART 5: V3.1.1 HARDENING LOCKS — POSTPROD, SERIES & MEDIA (F10–F14)
// =========================================================================

describe('V3.1.1 Hardening Locks — Postprod, Series & Media (F10–F14)', () => {
  function encodeSolid72FrameClip(filePath, colorHex, freqHz) {
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', `color=c=${colorHex}:s=320x180:r=24:d=3`,
        '-f', 'lavfi', '-i', `sine=frequency=${freqHz}:sample_rate=48000:duration=3,aformat=channel_layouts=stereo,volume=-14dB`,
        '-vf', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '16', '-pix_fmt', 'yuv420p',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
        '-r', '24', '-fps_mode', 'cfr', '-frames:v', '72',
        '-c:a', 'aac', '-ar', '48000', '-ac', '2',
        '-movflags', '+faststart',
        filePath,
      ],
      { windowsHide: true }
    );
    return sha256File(filePath);
  }

  function sampleFrameCenterRgb(mp4Path, width, height, frameIndices) {
    const raw = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', mp4Path, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
      { maxBuffer: 64 * 1024 * 1024, windowsHide: true }
    );
    const frameBytes = width * height * 3;
    const cx = Math.floor(width / 2);
    const cy = Math.floor(height / 2);
    const pixelOffset = (cy * width + cx) * 3;
    const out = {};
    for (const fi of frameIndices) {
      const off = fi * frameBytes + pixelOffset;
      assert.ok(off + 3 <= raw.length, `Frame ${fi} out of decoded RGB buffer range (${raw.length} bytes)`);
      out[fi] = [raw[off], raw[off + 1], raw[off + 2]];
    }
    return out;
  }

  test('V311-F10: Real FFmpeg cross_dissolve blends RGB pixels (NOT hard cut), unsupported transition fails BLOCKED/UNSUPPORTED_EDL_TRANSITION, audio stems report honest bus_provenance', () => {
    const dir = makeSubDir('v311_f10_dissolve');
    const redClip = path.join(dir, 'red_72f.mp4');
    const blueClip = path.join(dir, 'blue_72f.mp4');
    const shaRed = encodeSolid72FrameClip(redClip, '0xff0000', 440);
    const shaBlue = encodeSolid72FrameClip(blueClip, '0x0000ff', 660);

    const takes = {
      TK_RED: { take_id: 'TK_RED', shot_id: 'SHOT_001', artifact_path: redClip, sha256: shaRed, source_total_frames: 72, approval_status: 'APPROVED' },
      TK_BLUE: { take_id: 'TK_BLUE', shot_id: 'SHOT_002', artifact_path: blueClip, sha256: shaBlue, source_total_frames: 72, approval_status: 'APPROVED' },
    };

    const episodeManifest = {
      series_id: 'SER_F10',
      episode_id: 'EP_F10_DISSOLVE',
      fps_num: 24,
      fps_den: 1,
      resolution: { width: 320, height: 180 },
      audio_sample_rate: 48000,
      shots: [
        {
          shot_id: 'SHOT_001',
          act_id: 'act_1',
          selected_take_id: 'TK_RED',
          source_in_frame: 12,
          source_out_frame: 60,
          dialogue_required: true,
          transition_to_next: { type: 'cross_dissolve', duration_frames: 12, alignment: 'center' },
        },
        {
          shot_id: 'SHOT_002',
          act_id: 'act_1',
          selected_take_id: 'TK_BLUE',
          source_in_frame: 12,
          source_out_frame: 60,
          dialogue_required: true,
        },
      ],
    };

    const outDir = path.join(dir, 'render_out');
    const res = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap: takes,
      outputDir: outDir,
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
      nleSourceMode: 'conformed',
    });
    assert.equal(res.ok, true, `F10 dissolve render failed: ${JSON.stringify(res)}`);
    assert.equal(res.verdict, 'PASS');
    assert.equal(res.transitions_executed, 1);
    assert.equal(res.edl.total_frames, 96);
    assert.equal(res.master_artifact.validation.probe.nb_frames, 96);

    // Extract actual RGB pixels before, mid-dissolve [42..54), and after dissolve!
    const px = sampleFrameCenterRgb(res.master_artifact.file, 320, 180, [10, 44, 47, 48, 50, 80]);
    assert.ok(px[10][0] > 200 && px[10][2] < 40, `Frame 10 expected pure red, got ${JSON.stringify(px[10])}`);
    assert.ok(px[80][2] > 200 && px[80][0] < 40, `Frame 80 expected pure blue, got ${JSON.stringify(px[80])}`);
    // Mid-dissolve frames 47 & 48 MUST be real purple blend (both R & B strongly non-zero, NOT hard cut!)
    assert.ok(px[47][0] > 50 && px[47][2] > 50, `Frame 47 expected real purple blend, got ${JSON.stringify(px[47])}`);
    assert.ok(px[48][0] > 50 && px[48][2] > 50, `Frame 48 expected real purple blend, got ${JSON.stringify(px[48])}`);
    assert.ok(px[44][0] > px[47][0] && px[47][0] >= px[48][0] && px[48][0] > px[50][0], `Expected R channel fade-out across dissolve: ${JSON.stringify(px)}`);
    assert.ok(px[44][2] < px[47][2] && px[47][2] <= px[48][2] && px[48][2] < px[50][2], `Expected B channel fade-in across dissolve: ${JSON.stringify(px)}`);

    // Honest audio bus provenance (no fake "separated stems" claim when Bus2/Bus3 are silence placeholders!)
    assert.equal(res.stems_separated, false);
    assert.equal(res.bus_provenance.Bus1_Dialogue, 'extracted_from_master_unseparated');
    assert.equal(res.bus_provenance.Bus2_Ambience, 'generated_silence_placeholder_no_stem');
    assert.equal(res.bus_provenance.Bus3_Music, 'generated_silence_placeholder_no_stem');
    assert.equal(res.bus_provenance.FINAL_REFERENCE_MIX, 'extracted_from_master_reference_mix');

    // Unsupported EDL transition (smoke_xfade) MUST fail closed BLOCKED / UNSUPPORTED_EDL_TRANSITION
    const unsupportedEp = structuredClone(episodeManifest);
    unsupportedEp.episode_id = 'EP_F10_UNSUP';
    unsupportedEp.shots[0].transition_to_next = { type: 'smoke_xfade', duration_frames: 6 };
    const unsupRes = conformAndRenderLocal({
      episodeManifest: unsupportedEp,
      selectedTakesMap: takes,
      outputDir: path.join(dir, 'render_unsup'),
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
    });
    assert.equal(unsupRes.ok, false);
    assert.equal(unsupRes.verdict, 'BLOCKED');
    assert.equal(unsupRes.exit_code, 4);
    assert.equal(unsupRes.code, 'UNSUPPORTED_EDL_TRANSITION');
    assert.equal(unsupRes.master_artifact, null);
  });

  test('V311-F11: nleSourceMode conformed vs original keeps XML trims/total_frames/relink SHA-256 100% consistent & exportNlePackage rejects out-of-bounds trim and hash mismatch', () => {
    const dir = makeSubDir('v311_f11_nle');
    const redClip = path.join(dir, 'f11_red_72f.mp4');
    const blueClip = path.join(dir, 'f11_blue_72f.mp4');
    const shaRed = encodeSolid72FrameClip(redClip, '0xff0000', 440);
    const shaBlue = encodeSolid72FrameClip(blueClip, '0x0000ff', 660);

    const takes = {
      TK_1: { take_id: 'TK_1', shot_id: 'SHOT_001', artifact_path: redClip, sha256: shaRed, source_total_frames: 72, approval_status: 'APPROVED' },
      TK_2: { take_id: 'TK_2', shot_id: 'SHOT_002', artifact_path: blueClip, sha256: shaBlue, source_total_frames: 72, approval_status: 'APPROVED' },
    };
    const episodeManifest = {
      series_id: 'SER_F11',
      episode_id: 'EP_F11_CONSISTENCY',
      fps_num: 24,
      fps_den: 1,
      resolution: { width: 320, height: 180 },
      audio_sample_rate: 48000,
      shots: [
        {
          shot_id: 'SHOT_001',
          act_id: 'act_1',
          selected_take_id: 'TK_1',
          source_in_frame: 12,
          source_out_frame: 60,
          dialogue_required: true,
          transition_to_next: { type: 'cross_dissolve', duration_frames: 12, alignment: 'center' },
        },
        {
          shot_id: 'SHOT_002',
          act_id: 'act_1',
          selected_take_id: 'TK_2',
          source_in_frame: 12,
          source_out_frame: 60,
          dialogue_required: true,
        },
      ],
    };

    // 1. Conformed mode: XML trims & relink manifest SHA-256 match ACTUAL conformed files on disk!
    const confOutDir = path.join(dir, 'out_conformed');
    const confRes = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap: takes,
      outputDir: confOutDir,
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
      nleSourceMode: 'conformed',
    });
    assert.equal(confRes.ok, true, `F11 conformed render failed: ${JSON.stringify(confRes)}`);
    assert.equal(confRes.nle_source_mode, 'conformed');

    const confVideoEntries = confRes.nle_package.relink_manifest.filter((e) => e.kind === 'video_take');
    assert.equal(confVideoEntries.length, 2);

    const probeFrames = (fp) => {
      const out = execFileSync(
        'ffprobe',
        ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames', '-print_format', 'json', fp],
        { encoding: 'utf8', windowsHide: true }
      );
      return Number.parseInt(JSON.parse(out).streams[0].nb_frames, 10);
    };

    for (const entry of confVideoEntries) {
      const diskPath = path.resolve(confOutDir, entry.relative_path);
      assert.equal(fs.existsSync(diskPath), true, `Conformed file missing on disk: ${diskPath}`);
      const actualFrames = probeFrames(diskPath);
      const actualSha = sha256File(diskPath);
      assert.equal(entry.sha256, actualSha, `Relink SHA-256 mismatch for ${entry.shot_id}`);
      assert.ok(entry.source_in_frame >= 0 && entry.source_out_frame > entry.source_in_frame);
      assert.ok(entry.source_out_frame <= actualFrames, `Clip ${entry.shot_id} out=${entry.source_out_frame} exceeds probed conformed frames=${actualFrames}`);
    }
    // Clip 1: preHandle=0, postHandle=6 -> in=0, out=48, total=54; Clip 2: preHandle=6, postHandle=0 -> in=6, out=54, total=54
    assert.equal(confVideoEntries[0].source_in_frame, 0);
    assert.equal(confVideoEntries[0].source_out_frame, 48);
    assert.equal(confVideoEntries[1].source_in_frame, 6);
    assert.equal(confVideoEntries[1].source_out_frame, 54);

    const confXml = fs.readFileSync(path.join(confOutDir, 'nle_export', 'EP_F11_CONSISTENCY_TIMELINE.xml'), 'utf8');
    assert.match(confXml, /<in>0<\/in>\s*<out>48<\/out>/);
    assert.match(confXml, /<in>6<\/in>\s*<out>54<\/out>/);
    assert.match(confXml, /<duration>54<\/duration>/);

    // 2. Original mode: preserves original 12..60 trims and original source SHA-256s
    const origOutDir = path.join(dir, 'out_original');
    const origRes = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap: takes,
      outputDir: origOutDir,
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
      nleSourceMode: 'original',
    });
    assert.equal(origRes.ok, true, `F11 original render failed: ${JSON.stringify(origRes)}`);
    assert.equal(origRes.nle_source_mode, 'original');
    const origVideoEntries = origRes.nle_package.relink_manifest.filter((e) => e.kind === 'video_take');
    assert.equal(origVideoEntries[0].source_in_frame, 12);
    assert.equal(origVideoEntries[0].source_out_frame, 60);
    assert.equal(origVideoEntries[0].sha256, shaRed);
    assert.equal(origVideoEntries[1].source_in_frame, 12);
    assert.equal(origVideoEntries[1].source_out_frame, 60);
    assert.equal(origVideoEntries[1].sha256, shaBlue);

    // 3. Direct exportNlePackage rejects out-of-bounds trim & source hash mismatch fail-closed
    const compiledEdl = compileEdl(episodeManifest, takes, { mode: 'release' }).edl;
    const oobEdl = structuredClone(compiledEdl);
    oobEdl.shots[0].source_total_frames = 48; // out=60 > total=48!
    const oobRes = exportNlePackage({
      edl: oobEdl,
      targetNle: 'premiere_fcp7_v4',
      writeFiles: false,
    });
    assert.equal(oobRes.ok, false);
    assert.equal(oobRes.verdict, 'FAIL');
    assert.equal(oobRes.exit_code, 2);
    assert.equal(oobRes.code, 'NLE_SOURCE_TRIM_OUT_OF_BOUNDS');

    const badHashEdl = structuredClone(compiledEdl);
    badHashEdl.shots[0].source_artifact_sha256 = '0'.repeat(64);
    badHashEdl.shots[0].source_sha256 = '0'.repeat(64);
    const badHashRes = exportNlePackage({
      edl: badHashEdl,
      targetNle: 'premiere_fcp7_v4',
      writeFiles: false,
      verifySourceHashes: true,
    });
    assert.equal(badHashRes.ok, false);
    assert.equal(badHashRes.verdict, 'FAIL');
    assert.equal(badHashRes.exit_code, 2);
    assert.equal(badHashRes.code, 'NLE_SOURCE_HASH_MISMATCH');
  });

  test('V311-F12: Real FFmpeg render with invalid targetNle MUST fail closed (ok:false, verdict:FAIL, exit_code:2, nle_package:null — NEVER PASS)', () => {
    const outDir = makeSubDir('v311_f12_bad_nle');
    const shaA = sha256File(synthAudioClipA);
    const res = conformAndRenderLocal({
      episodeManifest: {
        series_id: 'SER_F12',
        episode_id: 'EP_F12_BAD_TARGET',
        fps_num: 24,
        fps_den: 1,
        resolution: { width: 320, height: 180 },
        audio_sample_rate: 48000,
        shots: [
          { shot_id: 'SHOT_001', act_id: 'act_1', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 24, dialogue_required: true },
        ],
      },
      selectedTakesMap: {
        TK1: { take_id: 'TK1', shot_id: 'SHOT_001', artifact_path: synthAudioClipA, sha256: shaA, source_total_frames: 24, approval_status: 'APPROVED' },
      },
      outputDir: outDir,
      config: { ...resolveConfig().config, encoder: 'libx264' },
      mode: 'release',
      targetNle: 'invalid_target',
    });

    assert.equal(res.ok, false, 'Invalid targetNle MUST NEVER return ok: true');
    assert.equal(res.verdict, 'FAIL');
    assert.equal(res.exit_code, 2);
    assert.equal(res.code, 'UNSUPPORTED_TARGET_NLE');
    assert.equal(res.nle_package, null);
    assert.equal(res.nle_result.ok, false);
  });

  test('V311-F13: Atomic SQLite CAS prevents lost updates across 2 independent SeriesManager instances AND across 2 concurrent OS processes', async () => {
    const { db, dbPath } = openTempDb('v311_f13_cas');

    const seed = new SeriesManager({ db });
    assert.equal(
      seed.createSeries({ series_id: 'SER_F13', title: 'Bruno CAS Series', initial_canon: { scarf: 'blue' } }).ok,
      true
    );
    assert.equal(
      seed.createEpisode({ series_id: 'SER_F13', episode_id: 'EP_F13', title: 'Initial Title', shots: [{ shot_id: 'SHOT_001' }] }).ok,
      true
    );

    // 1. Two independent SeriesManager instances hydrated at revision 1 on the SAME SQLite DB
    const mgrA = new SeriesManager({ db });
    const mgrB = new SeriesManager({ db });
    assert.equal(mgrA.getEpisode('EP_F13').optimistic_revision, 1);
    assert.equal(mgrB.getEpisode('EP_F13').optimistic_revision, 1);

    const resA = mgrA.updateEpisode({
      episode_id: 'EP_F13',
      patch: { title: 'Title A' },
      expected_revision: 1,
      actor: 'instance_a',
    });
    assert.equal(resA.ok, true);
    assert.equal(resA.optimistic_revision, 2);

    const resB = mgrB.updateEpisode({
      episode_id: 'EP_F13',
      patch: { title: 'Title B' },
      expected_revision: 1,
      actor: 'instance_b',
    });
    assert.equal(resB.ok, false, 'Second instance at stale rev 1 MUST fail with REVISION_CONFLICT');
    assert.equal(resB.code, 'REVISION_CONFLICT');
    assert.equal(resB.expected_revision, 1);
    assert.equal(resB.actual_revision, 2);
    // Instance B reloads winner's state (Title A, rev 2)
    assert.equal(mgrB.getEpisode('EP_F13').title, 'Title A');
    assert.equal(mgrB.getEpisode('EP_F13').optimistic_revision, 2);

    // Independent Instance C reads Title A rev 2 from SQLite
    const mgrC = new SeriesManager({ db });
    assert.equal(mgrC.getEpisode('EP_F13').title, 'Title A');
    assert.equal(mgrC.getEpisode('EP_F13').optimistic_revision, 2);

    // Also verify 2-instance CAS conflict on updateSeriesCanon
    const canonA = mgrA.updateSeriesCanon({ series_id: 'SER_F13', patch: { scarf: 'gold' }, expected_revision: 1, actor: 'instance_a' });
    assert.equal(canonA.ok, true);
    const canonB = mgrB.updateSeriesCanon({ series_id: 'SER_F13', patch: { scarf: 'green' }, expected_revision: 1, actor: 'instance_b' });
    assert.equal(canonB.ok, false);
    assert.equal(canonB.code, 'REVISION_CONFLICT');

    // 2. Real 2-OS-process concurrent race on EP_F13 revision 2 -> strictly 1 winner + 1 REVISION_CONFLICT
    const seriesModUrl = pathToFileURL(path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'series', 'index.mjs')).href;
    const workerScript = `
      import { createRequire } from 'node:module';
      import { SeriesManager } from ${JSON.stringify(seriesModUrl)};
      const require = createRequire(import.meta.url);
      const { FilmCoreDb } = require(${JSON.stringify(path.join(RUNTIME_DIR, 'db.cjs'))});
      const dbPath = process.argv[1];
      const who = process.argv[2];
      const db = new FilmCoreDb({ dbPath, migrationsDir: ${JSON.stringify(MIGRATIONS_DIR)}, busyTimeoutMs: 10000 });
      const mgr = new SeriesManager({ db });
      const res = mgr.updateEpisode({
        episode_id: 'EP_F13',
        patch: { title: 'Winner_' + who },
        expected_revision: 2,
        actor: who,
      });
      const afterEp = mgr.getEpisode('EP_F13');
      console.log(JSON.stringify({ who, ok: res.ok, code: res.code || null, rev: afterEp.optimistic_revision, title: afterEp.title }));
    `;

    const runSeriesWorker = (who) =>
      new Promise((resolve, reject) => {
        const child = spawn(
          process.execPath,
          ['--input-type=module', '-e', workerScript, dbPath, who],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
        );
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
        child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
        child.on('error', reject);
        child.on('close', (code) => {
          if (code !== 0) reject(new Error(`Series worker ${who} exited ${code}: ${stderr}`));
          else resolve(JSON.parse(stdout.trim()));
        });
      });

    const raceResults = await Promise.all([runSeriesWorker('P1'), runSeriesWorker('P2')]);
    const winners = raceResults.filter((r) => r.ok === true);
    const losers = raceResults.filter((r) => r.ok === false);
    assert.equal(winners.length, 1, `Expected strictly 1 winner in 2-process CAS race, got ${JSON.stringify(raceResults)}`);
    assert.equal(losers.length, 1, `Expected strictly 1 loser in 2-process CAS race, got ${JSON.stringify(raceResults)}`);
    assert.equal(losers[0].code, 'REVISION_CONFLICT');
    assert.equal(winners[0].rev, 3);

    const mgrFinal = new SeriesManager({ db });
    assert.equal(mgrFinal.getEpisode('EP_F13').optimistic_revision, 3);
    assert.equal(mgrFinal.getEpisode('EP_F13').title, `Winner_${winners[0].who}`);
  });

  test('V311-F14: Crafted 6000-byte RIFF/WEBP/VP8X without bitstream & fake header-only JPEG fail closed (FAIL exit 2), while real FFmpeg-encoded WebP & JPEG PASS with pixel_decode_verified=true', () => {
    const dir = makeSubDir('v311_f14_media');

    // 1. Crafted 6,000-byte RIFF/WEBP/VP8X (64x64) with ZERO VP8/VP8L/ANMF image bitstream
    const fakeWebpPath = path.join(dir, 'fake_vp8x_6000b.webp');
    const fakeWebp = Buffer.alloc(6000, 0x00);
    fakeWebp.write('RIFF', 0, 'ascii');
    fakeWebp.writeUInt32LE(fakeWebp.length - 8, 4);
    fakeWebp.write('WEBP', 8, 'ascii');
    fakeWebp.write('VP8X', 12, 'ascii');
    fakeWebp.writeUInt32LE(10, 16); // VP8X chunk size = 10
    // Canvas width-1 = 63 (0x3F, 0x00, 0x00), height-1 = 63 (0x3F, 0x00, 0x00)
    fakeWebp[24] = 63;
    fakeWebp[27] = 63;
    // Trailing dummy non-image chunk (ICCP) filling rest of 6000 bytes
    fakeWebp.write('ICCP', 30, 'ascii');
    fakeWebp.writeUInt32LE(fakeWebp.length - 38, 34);
    fs.writeFileSync(fakeWebpPath, fakeWebp);

    const resFakeWebp = validateImageMedia(fakeWebpPath, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(resFakeWebp.verdict, 'FAIL', `Crafted VP8X WebP without bitstream MUST FAIL, got ${JSON.stringify(resFakeWebp)}`);
    assert.equal(resFakeWebp.exit_code, 2);
    assert.equal(resFakeWebp.code, 'WEBP_MISSING_BITSTREAM');

    // 2. Fake header-only JPEG (SOI + SOF0 64x64 + SOS + non-empty invalid garbage scan + EOI) -> FAIL exit 2
    const fakeJpgPath = path.join(dir, 'fake_header_only.jpg');
    const soi = Buffer.from([0xff, 0xd8]);
    // SOF0 (FF C0), length 11, precision 8, height 64, width 64, 1 component
    const sof0 = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00]);
    // SOS (FF DA), length 8
    const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
    const garbageScan = Buffer.alloc(512, 0xaa);
    const eoi = Buffer.from([0xff, 0xd9]);
    fs.writeFileSync(fakeJpgPath, Buffer.concat([soi, sof0, sos, garbageScan, eoi]));

    const resFakeJpg = validateImageMedia(fakeJpgPath, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(resFakeJpg.verdict, 'FAIL', `Fake header-only JPEG MUST FAIL, got ${JSON.stringify(resFakeJpg)}`);
    assert.equal(resFakeJpg.exit_code, 2);

    // 3. Real FFmpeg-encoded 64x64 WebP -> PASS with pixel_decode_verified === true
    const realWebpPath = path.join(dir, 'real_64x64.webp');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'testsrc2=size=64x64:duration=1',
        '-frames:v', '1',
        '-c:v', 'libwebp',
        realWebpPath,
      ],
      { windowsHide: true }
    );
    const resRealWebp = validateImageMedia(realWebpPath, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(resRealWebp.verdict, 'PASS', `Real FFmpeg WebP should PASS, got ${JSON.stringify(resRealWebp)}`);
    assert.equal(resRealWebp.exit_code, 0);
    assert.equal(resRealWebp.pixel_decode_verified, true);
    assert.equal(resRealWebp.width, 64);
    assert.equal(resRealWebp.height, 64);

    // 4. Real FFmpeg-encoded 64x64 JPEG -> PASS with pixel_decode_verified === true
    const realJpgPath = path.join(dir, 'real_64x64.jpg');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'testsrc2=size=64x64:duration=1',
        '-frames:v', '1',
        realJpgPath,
      ],
      { windowsHide: true }
    );
    const resRealJpg = validateImageMedia(realJpgPath, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(resRealJpg.verdict, 'PASS', `Real FFmpeg JPEG should PASS, got ${JSON.stringify(resRealJpg)}`);
    assert.equal(resRealJpg.exit_code, 0);
    assert.equal(resRealJpg.pixel_decode_verified, true);
    assert.equal(resRealJpg.width, 64);
    assert.equal(resRealJpg.height, 64);
  });

  test('V311-R1-MAJ04: Crafted fake_vp8.webp & fake_jpg.jpg with missing ffmpegBin MUST fail closed BLOCKED (exit 4, TOOL_MISSING, pixel_decode_verified=false — NEVER PASS)', () => {
    const dir = makeSubDir('v311_r1_maj04_missing_ffmpeg');

    // 1. Crafted VP8 WebP with valid RIFF/WEBP/VP8 keyframe header (sync 0x9D 0x01 0x2A, 64x64) + garbage payload
    const fakeVp8Path = path.join(dir, 'fake_vp8.webp');
    const vp8Payload = Buffer.alloc(512, 0xaa);
    vp8Payload[0] = 0x00; // bit 0 = 0 (keyframe)
    vp8Payload[1] = 0x00;
    vp8Payload[2] = 0x00;
    vp8Payload[3] = 0x9d;
    vp8Payload[4] = 0x01;
    vp8Payload[5] = 0x2a;
    vp8Payload.writeUInt16LE(64, 6);
    vp8Payload.writeUInt16LE(64, 8);
    const riffHdr = Buffer.alloc(20);
    riffHdr.write('RIFF', 0, 'ascii');
    riffHdr.writeUInt32LE(12 + vp8Payload.length, 4);
    riffHdr.write('WEBP', 8, 'ascii');
    riffHdr.write('VP8 ', 12, 'ascii');
    riffHdr.writeUInt32LE(vp8Payload.length, 16);
    fs.writeFileSync(fakeVp8Path, Buffer.concat([riffHdr, vp8Payload]));

    // 2. Crafted fake JPEG (SOI + SOF0 64x64 + SOS + garbage scan + EOI)
    const fakeJpgPath = path.join(dir, 'fake_jpg.jpg');
    const soi = Buffer.from([0xff, 0xd8]);
    const sof0 = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00]);
    const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
    const garbageScan = Buffer.alloc(512, 0xaa);
    const eoi = Buffer.from([0xff, 0xd9]);
    fs.writeFileSync(fakeJpgPath, Buffer.concat([soi, sof0, sos, garbageScan, eoi]));

    // With missing ffmpegBin -> BOTH MUST fail closed BLOCKED / TOOL_MISSING / exit 4 / pixel_decode_verified=false (NEVER PASS!)
    const missingBin = 'nonexistent_ffmpeg_12345';
    const resWebpBlocked = validateImageMedia(fakeVp8Path, {
      minWidth: 64,
      minHeight: 64,
      minBytes: 100,
      ffmpegBin: missingBin,
    });
    assert.equal(resWebpBlocked.verdict, 'BLOCKED', `fake_vp8.webp with missing ffmpeg MUST return BLOCKED, got ${JSON.stringify(resWebpBlocked)}`);
    assert.equal(resWebpBlocked.exit_code, 4);
    assert.equal(resWebpBlocked.code, 'TOOL_MISSING');
    assert.equal(resWebpBlocked.pixel_decode_verified, false);

    const resJpgBlocked = validateImageMedia(fakeJpgPath, {
      minWidth: 64,
      minHeight: 64,
      minBytes: 100,
      ffmpegBin: missingBin,
    });
    assert.equal(resJpgBlocked.verdict, 'BLOCKED', `fake_jpg.jpg with missing ffmpeg MUST return BLOCKED, got ${JSON.stringify(resJpgBlocked)}`);
    assert.equal(resJpgBlocked.exit_code, 4);
    assert.equal(resJpgBlocked.code, 'TOOL_MISSING');
    assert.equal(resJpgBlocked.pixel_decode_verified, false);

    // Pure-Node PNG decode still passes PASS (exit 0) even without ffmpegBin
    const validPngPath = path.join(dir, 'valid_pure_node.png');
    fs.writeFileSync(validPngPath, createValidPngBuffer(64, 64));
    const resPngOk = validateImageMedia(validPngPath, {
      minWidth: 64,
      minHeight: 64,
      minBytes: 100,
      ffmpegBin: missingBin,
    });
    assert.equal(resPngOk.verdict, 'PASS');
    assert.equal(resPngOk.exit_code, 0);
    assert.equal(resPngOk.pixel_decode_verified, true);
  });
});

describe('V3.2 Postprod, Preprod Pixel Gate, 3-Bus Mixer & Series CAS Locks (D07..D10 + V32-03)', () => {
  // Helper: decode mono float64 PCM from any WAV/MP4 via FFmpeg and measure exact single-frequency DFT magnitude (Goertzel)
  function decodeMonoPcm16(mediaPath, sampleRate = 48000) {
    const raw = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', mediaPath, '-vn', '-ac', '1', '-ar', String(sampleRate), '-f', 's16le', 'pipe:1'],
      { windowsHide: true, maxBuffer: 50 * 1024 * 1024 }
    );
    const n = Math.floor(raw.length / 2);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      out[i] = raw.readInt16LE(i * 2) / 32768.0;
    }
    return out;
  }

  function dftToneMagnitude(samples, freqHz, sampleRate = 48000, startIdx = 0, endIdx = samples.length) {
    const start = Math.max(0, Math.min(samples.length, startIdx));
    const end = Math.max(start + 1, Math.min(samples.length, endIdx));
    const n = end - start;
    const w = (2 * Math.PI * freqHz) / sampleRate;
    let re = 0;
    let im = 0;
    for (let i = start; i < end; i += 1) {
      const angle = w * (i - start);
      const v = samples[i];
      re += v * Math.cos(angle);
      im -= v * Math.sin(angle);
    }
    return (2.0 * Math.hypot(re, im)) / n;
  }

  function probeCenterPixelRgbAtFrame(videoPath, frameIndex) {
    const raw = execFileSync(
      'ffmpeg',
      [
        '-v', 'error',
        '-i', videoPath,
        '-vf', `select=eq(n\\,${frameIndex}),format=rgb24,crop=1:1:160:90`,
        '-frames:v', '1',
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        'pipe:1',
      ],
      { windowsHide: true }
    );
    assert.equal(raw.length, 3, `Expected 3 RGB bytes for frame ${frameIndex}, got ${raw.length}`);
    return [raw[0], raw[1], raw[2]];
  }

  function probeFrameCount(videoPath) {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', videoPath],
      { encoding: 'utf8', windowsHide: true }
    ).trim();
    return Number(out);
  }

  test('V32-D07-PREPROD-PIXEL: preprod-gate.cjs rejects fake 6KB RIFF/WEBP/VP8X, header-only JPEG & CRC-corrupt PNG (FAIL exit 2 PREPROD_INVALID_IMAGE_ASSET), and PASSES real decoded PNG/JPEG/WebP', () => {
    const projDir = makeSubDir('v32_d07_preprod_pixel');
    const init = preprodGate.initPreprodWorkspace(projDir, {
      title: 'D07 Pixel Decode Preprod Gate',
      targetDurationSec: 30,
      characters: ['bruno'],
      backgrounds: ['garden'],
    });
    assert.equal(init.ok, true);

    const validPng = createValidPngBuffer(96, 96, { noise: true });
    assert.ok(validPng.length >= 5000);

    const imgTargets = [
      'assets/characters/bruno/turnaround_360/bruno_360.png',
      'assets/characters/bruno/expressions/bruno_expr.png',
      'assets/characters/bruno/wardrobe_footwear_props/bruno_wardrobe.png',
      'assets/backgrounds/garden/establishing_3_4/bg1.png',
      'assets/backgrounds/garden/reverse_180/bg2.png',
      'assets/backgrounds/garden/side_left_right/bg3.png',
      'assets/backgrounds/garden/high_angle/bg4.png',
      'assets/backgrounds/garden/detail_closeup/bg5.png',
      'assets/props/wand.png',
      'assets/lookdev/act1.png',
      'assets/keyframes/key_001.png',
    ];
    for (const rel of imgTargets) {
      fs.writeFileSync(path.join(projDir, rel), validPng);
    }

    const lockPath = path.join(projDir, 'preprod_lock.json');
    const lockDoc = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    lockDoc.lockStatus = 'LOCKED';
    lockDoc.backgrounds[0].spatialAnchors = ['oak_tree', 'stone_well', 'fence'];
    lockDoc.audioBible.voiceCastLocked = true;
    lockDoc.audioBible.musicMotifLocked = true;
    fs.writeFileSync(lockPath, JSON.stringify(lockDoc, null, 2), 'utf8');

    // 1. Replace 3 assets with crafted invalid files >= 5KB:
    //    (a) 6KB RIFF/WEBP/VP8X without VP8/VP8L/ANMF bitstream
    fs.rmSync(path.join(projDir, 'assets/props/wand.png'));
    const fakeWebp = Buffer.alloc(6000, 0x00);
    fakeWebp.write('RIFF', 0, 'ascii');
    fakeWebp.writeUInt32LE(fakeWebp.length - 8, 4);
    fakeWebp.write('WEBP', 8, 'ascii');
    fakeWebp.write('VP8X', 12, 'ascii');
    fakeWebp.writeUInt32LE(10, 16);
    fakeWebp[24] = 63;
    fakeWebp[27] = 63;
    fakeWebp.write('ICCP', 30, 'ascii');
    fakeWebp.writeUInt32LE(fakeWebp.length - 38, 34);
    const fakeWebpFile = path.join(projDir, 'assets/props/wand.webp');
    fs.writeFileSync(fakeWebpFile, fakeWebp);

    //    (b) >5KB header-only JPEG (SOI + SOF0 + COM 5.5KB padding + SOS + EOI, ZERO entropy scan data!)
    fs.rmSync(path.join(projDir, 'assets/lookdev/act1.png'));
    const fakeJpg = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00]),
      Buffer.from([0xff, 0xfe, 0x15, 0x80]), // COM marker length 5504
      Buffer.alloc(5502, 0x00),
      Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]),
      Buffer.from([0xff, 0xd9]),
    ]);
    const fakeJpgFile = path.join(projDir, 'assets/lookdev/act1.jpg');
    fs.writeFileSync(fakeJpgFile, fakeJpg);

    //    (c) >5KB PNG with corrupted IHDR CRC
    const badPng = Buffer.from(validPng);
    badPng[29] ^= 0xff; // Flip IHDR CRC byte
    fs.writeFileSync(path.join(projDir, 'assets/keyframes/key_001.png'), badPng);

    //    (d) 5.5KB crafted JPEG missing mandatory DQT (0xFFDB) with non-empty 0xBB scan payload -> FAIL / JPEG_MISSING_DQT on BOTH preprod-gate & media-validator!
    const fakeJpgNoDqt = path.join(projDir, 'assets/lookdev/fake_no_dqt.jpg');
    fs.writeFileSync(
      fakeJpgNoDqt,
      Buffer.concat([
        Buffer.from([0xff, 0xd8]),
        Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00]),
        Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]),
        Buffer.alloc(5500, 0xbb),
        Buffer.from([0xff, 0xd9]),
      ])
    );
    const dqtPreprod = preprodGate.decodeImageBinary(fakeJpgNoDqt);
    assert.equal(dqtPreprod.valid, false);
    assert.equal(dqtPreprod.verdict, 'FAIL');
    assert.equal(dqtPreprod.code, 'JPEG_MISSING_DQT');
    const dqtMedia = validateImageMedia(fakeJpgNoDqt, { minWidth: 64, minHeight: 64, minBytes: 100 });
    assert.equal(dqtMedia.verdict, 'FAIL');
    assert.equal(dqtMedia.exit_code, 2);
    assert.equal(dqtMedia.code, 'JPEG_MISSING_DQT');

    const failRes = preprodGate.verifyPreprodGate(projDir, { strictV3: false });
    assert.equal(failRes.ok, false, `Crafted invalid assets MUST fail preprod-gate, got ${JSON.stringify(failRes)}`);
    assert.equal(failRes.verdict, 'FAIL');
    assert.equal(failRes.exit_code, 2);
    assert.equal(failRes.code, 'PREPROD_INVALID_IMAGE_ASSET');
    assert.ok(
      Array.isArray(failRes.invalidImages) && failRes.invalidImages.length >= 4,
      `Expected >=4 invalidImages, got ${JSON.stringify(failRes.invalidImages)}`
    );

    // 2. Replace with genuine >5KB pixel-decoded WebP, JPEG & PNG -> PASS!
    fs.rmSync(fakeJpgNoDqt);
    const tmpNoisePng = path.join(projDir, '_seed_noise.png');
    fs.writeFileSync(tmpNoisePng, createValidPngBuffer(256, 256, { noise: true }));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', tmpNoisePng, '-c:v', 'libwebp', '-q:v', '95', fakeWebpFile], { windowsHide: true });
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', tmpNoisePng, '-q:v', '2', fakeJpgFile], { windowsHide: true });
    fs.rmSync(tmpNoisePng);
    fs.writeFileSync(path.join(projDir, 'assets/keyframes/key_001.png'), validPng);

    assert.ok(fs.statSync(fakeWebpFile).size >= 5000);
    assert.ok(fs.statSync(fakeJpgFile).size >= 5000);

    const passRes = preprodGate.verifyPreprodGate(projDir, { strictV3: false });
    assert.equal(passRes.ok, true, `Valid pixel-decoded PNG/JPEG/WebP should PASS, got ${JSON.stringify(passRes)}`);
    assert.equal(passRes.verdict, 'PASS');
    assert.equal(passRes.exit_code, 0);
    assert.equal(passRes.code, 'PREPROD_LOCKED_PASS');
  });

  test('V32-D08-XFADE-CFR: Real FFmpeg xfade preserves exact CFR frame counts AND real pixel blends across 24/1, 24000/1001 NTSC, and 3-clip 2-dissolve chains', () => {
    const dir = makeSubDir('v32_d08_xfade_cfr');
    const makeColorClip = (name, color, fpsStr, durSec = 3) => {
      const p = path.join(dir, name);
      execFileSync(
        'ffmpeg',
        [
          '-y', '-v', 'error',
          '-f', 'lavfi', '-i', `color=c=${color}:s=320x180:r=${fpsStr}:d=${durSec}`,
          '-f', 'lavfi', '-i', `sine=frequency=440:sample_rate=48000:duration=${durSec},aformat=channel_layouts=stereo`,
          '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '18', '-pix_fmt', 'yuv420p',
          '-r', fpsStr, '-fps_mode', 'cfr',
          '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
          p,
        ],
        { windowsHide: true }
      );
      return { file: p, sha256: sha256File(p) };
    };

    const runXfadeCase = (caseName, fpsNum, fpsDen, clips) => {
      const fpsStr = `${fpsNum}/${fpsDen}`;
      const shots = [];
      const takes = {};
      for (let i = 0; i < clips.length; i += 1) {
        const sid = `SHOT_${String(i + 1).padStart(3, '0')}`;
        const tid = `${sid}_TK01`;
        const c = makeColorClip(`${caseName}_${i}.mp4`, clips[i], fpsStr, 3);
        shots.push({
          shot_id: sid,
          selected_take_id: tid,
          source_in_frame: 12,
          source_out_frame: 60, // 48 frames nominal per shot, 12-frame handles available on BOTH sides!
          dialogue_required: false,
          audio_policy: 'silent_intentional',
          ...(i < clips.length - 1
            ? { transition_to_next: { type: 'cross_dissolve', duration_frames: 12, alignment: 'center' } }
            : {}),
        });
        takes[tid] = {
          take_id: tid,
          shot_id: sid,
          sha256: c.sha256,
          artifact_path: c.file,
          source_total_frames: 72,
          approval_status: 'APPROVED',
        };
      }
      const episodeManifest = {
        episode_id: `EP_D08_${caseName.toUpperCase()}`,
        fps_num: fpsNum,
        fps_den: fpsDen,
        resolution: { width: 320, height: 180 },
        shots,
      };
      const edlRes = compileEdl(episodeManifest, takes, { mode: 'release' });
      assert.equal(edlRes.ok, true, `EDL compile failed for ${caseName}: ${JSON.stringify(edlRes)}`);
      assert.equal(edlRes.edl.transitions.length, clips.length - 1);
      const outDir = path.join(dir, `out_${caseName}`);
      const renderRes = conformAndRenderLocal({
        episodeManifest,
        selectedTakesMap: takes,
        outputDir: outDir,
      });
      assert.equal(renderRes.ok, true, `render failed for ${caseName}: ${JSON.stringify(renderRes)}`);
      assert.equal(renderRes.verdict, 'PASS');
      assert.equal(renderRes.transitions_executed, clips.length - 1);
      const actualFrames = probeFrameCount(renderRes.master_artifact.file);
      assert.equal(actualFrames, edlRes.edl.total_frames, `${caseName}: expected exact ${edlRes.edl.total_frames} frames, got ${actualFrames}`);
      return { renderRes, edl: edlRes.edl, actualFrames };
    };

    // 1. 24/1 2-clip Red -> Blue dissolve (96 frames)
    const r24 = runXfadeCase('cfr24', 24, 1, ['red', 'blue']);
    assert.equal(r24.actualFrames, 96);
    const mid24 = r24.edl.transitions[0].start_frame + Math.floor(r24.edl.transitions[0].duration_frames / 2);
    const px24 = probeCenterPixelRgbAtFrame(r24.renderRes.master_artifact.file, mid24);
    assert.ok(px24[0] > 50 && px24[2] > 50, `Expected blended R+B pixel at 24/1 dissolve midpoint frame ${mid24}, got RGB=${JSON.stringify(px24)}`);

    // 2. 24000/1001 NTSC 2-clip Red -> Blue dissolve (96 frames)
    const rNtsc = runXfadeCase('ntsc23976', 24000, 1001, ['red', 'blue']);
    assert.equal(rNtsc.actualFrames, 96);
    const midNtsc = rNtsc.edl.transitions[0].start_frame + Math.floor(rNtsc.edl.transitions[0].duration_frames / 2);
    const pxNtsc = probeCenterPixelRgbAtFrame(rNtsc.renderRes.master_artifact.file, midNtsc);
    assert.ok(pxNtsc[0] > 50 && pxNtsc[2] > 50, `Expected blended R+B pixel at 24000/1001 dissolve midpoint frame ${midNtsc}, got RGB=${JSON.stringify(pxNtsc)}`);

    // 3. 3-clip 2-dissolve chain Red -> Green -> Blue (144 frames)
    const r3 = runXfadeCase('chain3', 24, 1, ['red', 'green', 'blue']);
    assert.equal(r3.actualFrames, 144);
    const midRG = r3.edl.transitions[0].start_frame + Math.floor(r3.edl.transitions[0].duration_frames / 2);
    const midGB = r3.edl.transitions[1].start_frame + Math.floor(r3.edl.transitions[1].duration_frames / 2);
    const pxRG = probeCenterPixelRgbAtFrame(r3.renderRes.master_artifact.file, midRG);
    const pxGB = probeCenterPixelRgbAtFrame(r3.renderRes.master_artifact.file, midGB);
    assert.ok(pxRG[0] > 40 && pxRG[1] > 40, `Expected R+G blend at dissolve #1 (frame ${midRG}), got RGB=${JSON.stringify(pxRG)}`);
    assert.ok(pxGB[1] > 40 && pxGB[2] > 40, `Expected G+B blend at dissolve #2 (frame ${midGB}), got RGB=${JSON.stringify(pxGB)}`);
  });

  test('V32-D09-THREE-BUS-MIX: 3-bus audio mixer routes real 220/880/1320Hz stems into master MP4 & sample-exact FINAL_REFERENCE_MIX.wav (excluding 440Hz clip audio), ducks music under dialogue, disables ref track in XML, and honors mixSuppliedStemsIntoMaster=false', () => {
    const dir = makeSubDir('v32_d09_3bus');

    // Original clips carry 440 Hz tone; 3 supplied stems carry 220 Hz (Dialogue), 880 Hz (Ambience), 1320 Hz (Music)
    const clip1 = path.join(dir, 'clip_440hz_1.mp4');
    const clip2 = path.join(dir, 'clip_440hz_2.mp4');
    for (const p of [clip1, clip2]) {
      execFileSync(
        'ffmpeg',
        [
          '-y', '-v', 'error',
          '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=2',
          '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2,aformat=channel_layouts=stereo',
          '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-r', '24', '-fps_mode', 'cfr',
          '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
          p,
        ],
        { windowsHide: true }
      );
    }

    const dlgWav = path.join(dir, 'stem_dlg_220hz.wav');
    const ambWav = path.join(dir, 'stem_amb_880hz.wav');
    const musWav = path.join(dir, 'stem_mus_1320hz.wav');
    for (const [wavPath, freq] of [[dlgWav, 220], [ambWav, 880], [musWav, 1320]]) {
      execFileSync(
        'ffmpeg',
        [
          '-y', '-v', 'error',
          '-f', 'lavfi', '-i', `sine=frequency=${freq}:sample_rate=48000:duration=4,aformat=channel_layouts=stereo,volume=0.25`,
          '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
          wavPath,
        ],
        { windowsHide: true }
      );
    }

    const episodeManifest = {
      episode_id: 'EP_D09_MIX',
      fps_num: 24,
      fps_den: 1,
      resolution: { width: 320, height: 180 },
      shots: [
        { shot_id: 'SHOT_001', selected_take_id: 'TK1', source_in_frame: 0, source_out_frame: 48 },
        { shot_id: 'SHOT_002', selected_take_id: 'TK2', source_in_frame: 0, source_out_frame: 48 },
      ],
    };
    const takesMap = {
      TK1: { take_id: 'TK1', shot_id: 'SHOT_001', sha256: sha256File(clip1), artifact_path: clip1, source_total_frames: 48, approval_status: 'APPROVED' },
      TK2: { take_id: 'TK2', shot_id: 'SHOT_002', sha256: sha256File(clip2), artifact_path: clip2, source_total_frames: 48, approval_status: 'APPROVED' },
    };
    const edlRes = compileEdl(episodeManifest, takesMap, { mode: 'release' });
    assert.equal(edlRes.ok, true);
    assert.equal(edlRes.edl.total_audio_samples, 192000);

    // 1. Default render with supplied 3 stems -> mixed into BOTH master MP4 and sample-exact FINAL_REFERENCE_MIX.wav!
    const outMixedDir = path.join(dir, 'out_mixed');
    const mixedRes = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap: takesMap,
      outputDir: outMixedDir,
      audioStems: { Bus1_Dialogue: dlgWav, Bus2_Ambience: ambWav, Bus3_Music: musWav },
    });
    assert.equal(mixedRes.ok, true, `3-bus render failed: ${JSON.stringify(mixedRes)}`);
    assert.equal(mixedRes.stems_separated, true);
    assert.equal(mixedRes.stems_mixed_into_master, true);
    assert.equal(mixedRes.master_stems_equivalent, true);

    const refWavPath = path.join(outMixedDir, 'nle_export', 'FINAL_REFERENCE_MIX.wav');
    const refProbe = probeWavSampleCount(refWavPath);
    assert.equal(refProbe?.sample_count, 192000, `FINAL_REFERENCE_MIX.wav MUST have exact 192000 samples, got ${JSON.stringify(refProbe)}`);

    // DFT verification on BOTH master MP4 and FINAL_REFERENCE_MIX.wav (slice 1.0s..3.0s to avoid AAC priming)
    for (const [label, mediaFile] of [['master_mp4', mixedRes.master_artifact.file], ['ref_wav', refWavPath]]) {
      const pcm = decodeMonoPcm16(mediaFile, 48000);
      const m220 = dftToneMagnitude(pcm, 220, 48000, 48000, 144000);
      const m440 = dftToneMagnitude(pcm, 440, 48000, 48000, 144000);
      const m880 = dftToneMagnitude(pcm, 880, 48000, 48000, 144000);
      const m1320 = dftToneMagnitude(pcm, 1320, 48000, 48000, 144000);
      assert.ok(m220 > 0.03, `${label}: expected strong 220Hz Dialogue stem, got ${m220}`);
      assert.ok(m880 > 0.02, `${label}: expected strong 880Hz Ambience stem, got ${m880}`);
      assert.ok(m1320 > 0.02, `${label}: expected strong 1320Hz Music stem, got ${m1320}`);
      assert.ok(m440 < 0.01, `${label}: original clip 440Hz audio MUST NOT leak into 3-bus master, got ${m440}`);
    }

    // XML MUST disable FINAL_REFERENCE_MIX.wav track/clipitem to prevent double-loudness in Premiere/Resolve
    const xmlPath = path.join(outMixedDir, 'nle_export', 'EP_D09_MIX_TIMELINE.xml');
    const xmlText = fs.readFileSync(xmlPath, 'utf8');
    const refIdx = xmlText.indexOf('FINAL_REFERENCE_MIX.wav');
    assert.ok(refIdx > 0, 'Expected FINAL_REFERENCE_MIX.wav in NLE XML');
    const refTrackSlice = xmlText.slice(Math.max(0, refIdx - 400), refIdx + 400);
    assert.ok(refTrackSlice.includes('<enabled>FALSE</enabled>'), `Expected <enabled>FALSE</enabled> on FINAL_REFERENCE_MIX.wav track/clipitem`);

    // 2. Direct mixThreeBusAudio sidechain ducking check: dialogue active ONLY in t=2..4s -> 1320Hz Music measurably attenuated!
    const dlgBurstWav = path.join(dir, 'dlg_burst_2to4s.wav');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo:d=2',
        '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=48000:duration=2,aformat=channel_layouts=stereo,volume=4.0',
        '-filter_complex', '[0:a][1:a]concat=n=2:v=0:a=1[out]',
        '-map', '[out]', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
        dlgBurstWav,
      ],
      { windowsHide: true }
    );
    const duckedOut = path.join(dir, 'duck_test', 'FINAL_REFERENCE_MIX.wav');
    const duckRes = mixThreeBusAudio({
      dialoguePath: dlgBurstWav,
      ambiencePath: null,
      musicPath: musWav,
      targetSamples: 192000,
      outputReferenceWavPath: duckedOut,
      enableDucking: true,
      enableLoudnorm: false,
    });
    assert.equal(duckRes.ok, true);
    assert.equal(duckRes.reference_mix.sample_exact, true);
    const duckPcm = decodeMonoPcm16(duckedOut, 48000);
    const musBeforeDlg = dftToneMagnitude(duckPcm, 1320, 48000, 24000, 72000);   // 0.5s..1.5s (no dialogue)
    const musDuringDlg = dftToneMagnitude(duckPcm, 1320, 48000, 120000, 168000); // 2.5s..3.5s (dialogue active)
    const duckDeltaDb = 20 * Math.log10(Math.max(musDuringDlg, 1e-9) / Math.max(musBeforeDlg, 1e-9));
    assert.ok(duckDeltaDb <= -3.0, `Expected measurable sidechain ducking <= -3 dB on 1320Hz music during dialogue, measured ${duckDeltaDb.toFixed(2)} dB`);

    // 3. mixSuppliedStemsIntoMaster: false -> reports honest manual-only provenance (`stems_mixed_into_master: false`)
    const outManualDir = path.join(dir, 'out_manual');
    const manualRes = conformAndRenderLocal({
      episodeManifest,
      selectedTakesMap: takesMap,
      outputDir: outManualDir,
      audioStems: { Bus1_Dialogue: dlgWav, Bus2_Ambience: ambWav, Bus3_Music: musWav },
      mixSuppliedStemsIntoMaster: false,
    });
    assert.equal(manualRes.ok, true);
    assert.equal(manualRes.stems_mixed_into_master, false);
    assert.equal(manualRes.master_stems_equivalent, false);
    assert.equal(manualRes.stems_separated, false);
  });

  test('V32-D10-SERIES-CAS-IMMUTABLE: 2-OS-process recordObservedCandidate CAS race produces strictly 1 winner + 1 REVISION_CONFLICT with consistent series/episode SQLite state, and updateEpisode preserves immutable rev 1 & rev 2 rows', async () => {
    const { db, dbPath } = openTempDb('v32_d10_series_cas');
    const seed = new SeriesManager({ db });
    assert.equal(
      seed.createSeries({ series_id: 'SER_D10', title: 'D10 Atomic Series', initial_canon: { hat_color: 'blue' } }).ok,
      true
    );
    assert.equal(
      seed.createEpisode({ series_id: 'SER_D10', episode_id: 'EP_D10', title: 'Original Rev1 Title', shots: [{ shot_id: 'SHOT_001' }] }).ok,
      true
    );

    // 1. 2-OS-process concurrent race on recordObservedCandidate (single atomic SQLite transaction updating BOTH series_canon & episode_manifests)
    const seriesModUrl = pathToFileURL(path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'series', 'index.mjs')).href;
    const workerCode = `
      import { createRequire } from 'node:module';
      import { SeriesManager } from ${JSON.stringify(seriesModUrl)};
      const require = createRequire(import.meta.url);
      const { FilmCoreDb } = require(${JSON.stringify(path.join(RUNTIME_DIR, 'db.cjs'))});
      const dbPath = process.argv[1];
      const who = process.argv[2];
      const db = new FilmCoreDb({ dbPath, migrationsDir: ${JSON.stringify(MIGRATIONS_DIR)}, busyTimeoutMs: 10000 });
      const mgr = new SeriesManager({ db });
      const res = mgr.recordObservedCandidate({
        series_id: 'SER_D10',
        episode_id: 'EP_D10',
        shot_id: 'SHOT_001',
        take_id: 'TK01',
        fact_key: 'bruno.hat_color',
        observed_value: 'crimson_' + who,
        detector_id: 'vision_' + who,
        expected_series_revision: 1,
        expected_episode_revision: 1,
      });
      console.log(JSON.stringify({ who, ok: res.ok, code: res.code || null }));
    `;
    const runWorker = (who) =>
      new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['--input-type=module', '-e', workerCode, dbPath, who], {
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let out = '';
        let err = '';
        child.stdout.on('data', (d) => { out += d.toString('utf8'); });
        child.stderr.on('data', (d) => { err += d.toString('utf8'); });
        child.on('error', reject);
        child.on('close', (code) => {
          if (code !== 0) reject(new Error(`D10 worker ${who} failed (${code}): ${err}`));
          else resolve(JSON.parse(out.trim()));
        });
      });

    const raceRes = await Promise.all([runWorker('W1'), runWorker('W2')]);
    const winners = raceRes.filter((r) => r.ok === true);
    const losers = raceRes.filter((r) => r.ok === false);
    assert.equal(winners.length, 1, `Expected strictly 1 winner in recordObservedCandidate race, got ${JSON.stringify(raceRes)}`);
    assert.equal(losers.length, 1, `Expected strictly 1 loser in recordObservedCandidate race, got ${JSON.stringify(raceRes)}`);
    assert.equal(losers[0].code, 'REVISION_CONFLICT');

    // Reload from SQLite and verify 100% consistency between series & episode observed_candidates!
    const freshMgr = new SeriesManager({ db });
    const freshSeries = freshMgr.getSeries('SER_D10');
    const freshEp = freshMgr.getEpisode('EP_D10');
    assert.equal(freshSeries.observed_candidates.length, 1);
    assert.equal(freshEp.observed_candidates.length, 1);
    assert.equal(freshSeries.observed_candidates[0].observed_value, `crimson_${winners[0].who}`);
    assert.equal(freshEp.observed_candidates[0].observed_value, `crimson_${winners[0].who}`);

    // 2. updateEpisode creates immutable revision 2 while preserving rev 1 intact in SQLite episode_manifests!
    const currentRev = freshEp.optimistic_revision;
    const upd = freshMgr.updateEpisode({
      episode_id: 'EP_D10',
      patch: { title: 'Updated Next Revision Title' },
      expected_revision: currentRev,
      actor: 'director_qa',
    });
    assert.equal(upd.ok, true);
    assert.equal(upd.optimistic_revision, currentRev + 1);

    const rows = db.queryAll(
      'SELECT manifest_revision, manifest_json FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision ASC',
      ['EP_D10']
    );
    const revs = rows.map((r) => Number(r.manifest_revision));
    assert.ok(revs.includes(1) && revs.includes(currentRev + 1), `Expected immutable revisions [1, ..., ${currentRev + 1}], got ${JSON.stringify(revs)}`);
    const rev1Manifest = JSON.parse(rows[0].manifest_json);
    const latestManifest = JSON.parse(rows[rows.length - 1].manifest_json);
    assert.equal(rev1Manifest.title, 'Original Rev1 Title', 'Rev 1 row in episode_manifests MUST remain immutable!');
    assert.equal(latestManifest.title, 'Updated Next Revision Title');
  });
});
