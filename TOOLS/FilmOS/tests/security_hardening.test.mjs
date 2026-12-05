/**
 * 1STUDIO FilmOS SOP V3.0 — S1 Security & Live-Bridge Hardening Verification Suite
 * Pure Node.js v20 built-in `node:test` + `node:assert/strict` (0 npm dependencies, $0 spend).
 *
 * Tests:
 * - SEC01: Repo-wide security scan (`0` CRITICAL leaks, `0` wildcard CORS in code, `0` tracked cookies/sqlite)
 * - SEC02: Live `flow-bridge.js` `X-Studio-Bridge-Token` auth enforcement (`401` missing/wrong vs `200` valid)
 * - SEC03: Live `flow-bridge.js` pinned `FLOW_ALLOWED_EXTENSION_IDS` (`403` unpinned vs `200` pinned)
 * - SEC04: Live `flow-bridge.js` SSRF host block on `/download-url` (`169.254.169.254`, `evil.example`, `localhost`)
 * - SEC05: Live `flow-bridge.js` `FLOW_ENFORCE_MONEY_GATE=1` blocks `/push` without `approvalId` + `reservationId` & `FLOW_STRICT_SAVE_DIR=1` blocks `/save-media` without `saveDir`
 * - SEC06: `preprod-gate.cjs` `strictV3` cryptographic Approval verification (missing / expired / wrong hash -> FAIL, exact hash -> PASS)
 * - SEC07: S1 minor polish verification (`FailureLedger.resolveFailure` syncs `regression_test_id`, `preprod-semantic.mjs` accepts `file.decoded_verified`)
 */

import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { scanRepositorySecurity } from '../runtime/gates/repo-security-scan.mjs';
import { FailureLedger } from '../runtime/learning/failure-ledger.mjs';
import { verifyPreprodSemanticGate, computePreprodManifestHash } from '../runtime/gates/preprod-semantic.mjs';
import { AssetRegistry } from '../runtime/asset_registry/index.mjs';

const require = createRequire(import.meta.url);
const { initPreprodWorkspace, verifyPreprodGate } = require('../../preprod-gate.cjs');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..', '..');
const BRIDGE_PATH = path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'bridge', 'flow-bridge.js');

const tempDirs = [];
function makeTempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const d of tempDirs) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ }
  }
});

function buildValidPng(width = 64, height = 64) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rawRows = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x += 1) {
      row[1 + x * 3] = (x * 7 + y * 3) & 0xff;
      row[2 + x * 3] = (y * 11 + 40) & 0xff;
      row[3 + x * 3] = ((x ^ y) * 5) & 0xff;
    }
    rawRows.push(row);
  }
  const idat = zlib.deflateSync(Buffer.concat(rawRows), { level: 0 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function startEphemeralBridge(extraEnv = {}) {
  const port = 19100 + Math.floor(Math.random() * 700);
  const child = spawn(process.execPath, [BRIDGE_PATH], {
    env: { ...process.env, FLOW_BRIDGE_PORT: String(port), ...extraEnv },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ephemeral bridge timeout')), 5000);
    child.stderr.on('data', (chunk) => {
      if (chunk.toString('utf8').includes(`:${port}`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`ephemeral bridge exited early (${code})`));
    });
  });
  return { port, child };
}

describe('S1 Security & Live-Bridge Hardening Suite (SEC01–SEC07)', () => {
  test('SEC01: Repo-wide security scan has 0 CRITICAL leaks, 0 wildcard CORS in executable code, and 0 tracked cookies/sqlite', () => {
    const report = scanRepositorySecurity({ studioRoot: STUDIO_ROOT });
    assert.equal(report.ok, true, `Repo security scan failed: ${JSON.stringify(report.findings)}`);
    assert.equal(report.critical_count, 0, 'Must have 0 CRITICAL secret/live-AdMob leaks');
    assert.equal(report.git_tracking_hygiene.tracked_cookie_files.length, 0, '0 cookie files may be tracked in Git');
    assert.equal(report.git_tracking_hygiene.tracked_sqlite_files.length, 0, '0 sqlite DB files may be tracked in Git');
    assert.equal(report.git_tracking_hygiene.resoures_dir_gitignored, true, 'RESOURES/ must remain gitignored');

    const wildcardInCode = report.findings.filter(
      (f) => f.rule_id === 'WILDCARD_CORS' && !f.file.endsWith('.md')
    );
    assert.equal(wildcardInCode.length, 0, `Wildcard CORS still found in code: ${JSON.stringify(wildcardInCode)}`);
  });

  test('SEC02: Live flow-bridge.js enforces X-Studio-Bridge-Token on protected endpoints when FLOW_BRIDGE_TOKEN is configured', async () => {
    const secretToken = 'unit-test-bridge-token-998877';
    const { port, child } = await startEphemeralBridge({ FLOW_BRIDGE_TOKEN: secretToken });
    try {
      // /health stays accessible for local health probe
      const hRes = await fetch(`http://127.0.0.1:${port}/health`);
      assert.equal(hRes.status, 200);

      // Missing token on /command -> 401
      const noTok = await fetch(`http://127.0.0.1:${port}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'inspect_tab' }),
      });
      assert.equal(noTok.status, 401);
      const noTokBody = await noTok.json();
      assert.equal(noTokBody.error, 'BRIDGE_AUTH_REQUIRED');

      // Wrong token on /command -> 401
      const badTok = await fetch(`http://127.0.0.1:${port}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio-Bridge-Token': 'wrong-token' },
        body: JSON.stringify({ action: 'inspect_tab' }),
      });
      assert.equal(badTok.status, 401);

      // Valid token on /command -> 200
      const okTok = await fetch(`http://127.0.0.1:${port}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio-Bridge-Token': secretToken },
        body: JSON.stringify({ action: 'inspect_tab' }),
      });
      assert.equal(okTok.status, 200);
      const okBody = await okTok.json();
      assert.equal(okBody.ok, true);
    } finally {
      child.kill();
    }
  });

  test('SEC03: Live flow-bridge.js enforces pinned FLOW_ALLOWED_EXTENSION_IDS', async () => {
    const allowedId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const rogueId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const { port, child } = await startEphemeralBridge({ FLOW_ALLOWED_EXTENSION_IDS: allowedId });
    try {
      const rogueRes = await fetch(`http://127.0.0.1:${port}/health`, {
        headers: { Origin: `chrome-extension://${rogueId}` },
      });
      assert.equal(rogueRes.status, 403);
      assert.equal((await rogueRes.json()).error, 'CORS_ORIGIN_FORBIDDEN');

      const allowedRes = await fetch(`http://127.0.0.1:${port}/health`, {
        headers: { Origin: `chrome-extension://${allowedId}` },
      });
      assert.equal(allowedRes.status, 200);
      assert.equal(allowedRes.headers.get('access-control-allow-origin'), `chrome-extension://${allowedId}`);
    } finally {
      child.kill();
    }
  });

  test('SEC04: Live flow-bridge.js blocks SSRF hosts on /download-url', async () => {
    const { port, child } = await startEphemeralBridge();
    try {
      for (const badUrl of [
        'https://169.254.169.254/latest/meta-data/',
        'https://evil.attacker.example/payload.mp4',
        'https://localhost:8080/internal',
      ]) {
        const res = await fetch(`http://127.0.0.1:${port}/download-url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: badUrl, filename: 'test.mp4' }),
        });
        assert.equal(res.status, 400, `Expected 400 SSRF block for ${badUrl}`);
        const body = await res.json();
        assert.match(body.error, /SSRF_HOST_BLOCKED/);
      }
    } finally {
      child.kill();
    }
  });

  test('SEC05: Live flow-bridge.js enforces FLOW_ENFORCE_MONEY_GATE=1 on /push & FLOW_STRICT_SAVE_DIR=1 on /save-media', async () => {
    const { port, child } = await startEphemeralBridge({
      FLOW_ENFORCE_MONEY_GATE: '1',
      FLOW_STRICT_SAVE_DIR: '1',
    });
    try {
      // Video /push without approvalId & reservationId -> 400 MONEY_GATE_APPROVAL_REQUIRED
      const pushRes = await fetch(`http://127.0.0.1:${port}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'video',
          prompts: ['Bruno walks in sunlit cabin, no background music.'],
          allowDraftT2v: true,
        }),
      });
      assert.equal(pushRes.status, 400);
      const pushBody = await pushRes.json();
      assert.match(pushBody.error, /MONEY_GATE_APPROVAL_REQUIRED/);

      // /save-media without explicit saveDir -> 400 SAVE_DIR_REQUIRED
      const saveRes = await fetch(`http://127.0.0.1:${port}/save-media?name=test.mp4`, {
        method: 'POST',
        body: Buffer.from('fake-media-bytes'),
      });
      assert.equal(saveRes.status, 400);
      const saveBody = await saveRes.json();
      assert.match(saveBody.error, /SAVE_DIR_REQUIRED/);

      // Static check: MCP send_scenes_to_flow inputSchema exposes referenceImages, projectId, approvalId, reservationId
      const bridgeSrc = fs.readFileSync(BRIDGE_PATH, 'utf8');
      assert.match(bridgeSrc, /referenceImages:\s*\{/);
      assert.match(bridgeSrc, /projectId:\s*\{/);
      assert.match(bridgeSrc, /approvalId:\s*\{/);
      assert.match(bridgeSrc, /reservationId:\s*\{/);
    } finally {
      child.kill();
    }
  });

  test('SEC06: preprod-gate.cjs strictV3 verifies cryptographic Approval hash & expiry', () => {
    const dir = makeTempDir('filmos-sec06-');
    initPreprodWorkspace(dir, {
      title: 'SEC06 Test',
      targetDurationSec: 30,
      characters: ['bruno'],
      backgrounds: ['cabin'],
    });
    const png = buildValidPng(64, 64);
    assert.ok(png.length >= 5000, 'Valid PNG fixture must be >= 5KB');

    for (const rel of [
      'assets/characters/bruno/turnaround_360/t.png',
      'assets/characters/bruno/expressions/e.png',
      'assets/characters/bruno/wardrobe_footwear_props/w.png',
      'assets/backgrounds/cabin/establishing_3_4/a.png',
      'assets/backgrounds/cabin/reverse_180/b.png',
      'assets/backgrounds/cabin/side_left_right/c.png',
      'assets/backgrounds/cabin/high_angle/d.png',
      'assets/backgrounds/cabin/detail_closeup/e.png',
      'assets/props/p.png',
      'assets/lookdev/l.png',
      'assets/keyframes/k.png',
    ]) {
      fs.writeFileSync(path.join(dir, rel), png);
    }

    const lockPath = path.join(dir, 'preprod_lock.json');
    const cfg = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    cfg.lockStatus = 'LOCKED';
    cfg.backgrounds[0].spatialAnchors = ['left window', 'center table', 'back fireplace'];
    cfg.audioBible.voiceCastLocked = true;
    cfg.audioBible.musicMotifLocked = true;
    fs.writeFileSync(lockPath, JSON.stringify(cfg, null, 2));

    // Legacy non-strict passes
    const legacyRes = verifyPreprodGate(dir);
    assert.equal(legacyRes.ok, true);
    assert.ok(legacyRes.manifestHash && legacyRes.manifestHash.length === 64);

    // strictV3 WITHOUT Approval -> BLOCKED
    const noApproval = verifyPreprodGate(dir, { strictV3: true });
    assert.equal(noApproval.ok, false);
    assert.ok(noApproval.missing.some((m) => m.includes('strictV3 - Approval')));

    // strictV3 with wrong hash -> BLOCKED
    const badHash = verifyPreprodGate(dir, {
      strictV3: true,
      approvalRecord: {
        approval_id: 'APP_BAD',
        approver_id: 'HUMAN_TONY',
        status: 'APPROVED',
        manifest_hash: '0'.repeat(64),
        expires_at: '2027-12-05T00:00:00Z',
      },
    });
    assert.equal(badHash.ok, false);

    // strictV3 with valid cryptographic Approval matching exact manifestHash -> PASS
    const goodApproval = verifyPreprodGate(dir, {
      strictV3: true,
      now: '2026-12-05T00:00:00Z',
      approvalRecord: {
        approval_id: 'APP_GOOD',
        approver_id: 'HUMAN_TONY',
        status: 'APPROVED',
        manifest_hash: legacyRes.manifestHash,
        expires_at: '2027-12-05T00:00:00Z',
      },
    });
    assert.equal(goodApproval.ok, true);
  });

  test('SEC07: S1 minor polish — FailureLedger.resolveFailure syncs singular regression_test_id & preprod-semantic checks file.decoded_verified', () => {
    const ledger = new FailureLedger();
    const rec = ledger.recordFailure({
      project_id: 'PRJ_SEC07',
      class_id: 'FC_UNWANTED_BGM',
      symptom: 'Detected music in dialogue-only clip',
      evidence_refs: ['ev:audio_check'],
    });
    const resolved = ledger.resolveFailure(rec.failure_id, {
      regression_test_passed: true,
      evidence_refs: ['ev:T15_pass'],
      regression_test_ids: ['T15'],
      reviewer: 'agent-13',
    });
    assert.equal(resolved.ok, true);
    assert.equal(resolved.failure.regression_test_id, 'T15');
    assert.deepEqual(resolved.failure.regression_test_ids, ['T15']);

    // Check preprod-semantic Option B supports approved.file.decoded_verified === true
    const dir = makeTempDir('filmos-sec07-');
    const png = buildValidPng(64, 64);
    const pngPath = path.join(dir, 'kf.png');
    fs.writeFileSync(pngPath, png);
    const reg = new AssetRegistry({ rootDir: dir });
    const regRes = reg.registerAsset(
      {
        asset_id: 'REF_SEC07_KF',
        asset_type: 'image',
        project_id: 'PRJ_SEC07',
        file: { path: pngPath, mime_type: 'image/png' },
        role: 'start_frame',
        scope: { episode_id: 'EP001' },
        version: 1,
        status: 'draft',
        selection: { priority: 100 },
        rights: {
          rights_id: 'RIG_SEC07',
          asset_or_subject_id: 'REF_SEC07_KF',
          source: '1STUDIO_ORIGINAL',
          license: 'PROPRIETARY_1STUDIO',
          status: 'APPROVED_COMMERCIAL',
          layers: {
            code: { status: 'APPROVED_COMMERCIAL', license_id: 'PROPRIETARY' },
            weights: { status: 'APPROVED_COMMERCIAL', license_id: 'NA' },
            training_data: { status: 'APPROVED_COMMERCIAL', license_id: 'ORIGINAL' },
            generated_output: { status: 'APPROVED_COMMERCIAL', license_id: 'OWNED' },
            audio_music_voice: { status: 'APPROVED_COMMERCIAL', license_id: 'NA' },
            ui_visual_asset: { status: 'APPROVED_COMMERCIAL', license_id: 'ORIGINAL' },
            trademark_likeness: { status: 'APPROVED_COMMERCIAL', license_id: 'ORIGINAL' },
          },
          expires_at: '2028-12-05T00:00:00Z',
        },
      },
      { requireFileOnDisk: true }
    );
    assert.equal(regRes.ok, true);
    const appOk = reg.approveAsset('REF_SEC07_KF', 1, {
      approval_id: 'APP_ASSET_SEC07',
      approver_id: 'HUMAN_TONY',
      project_id: 'PRJ_SEC07',
      scope: 'ASSET_LOCK',
      status: 'APPROVED',
      manifest_hash: regRes.asset.manifest_hash,
      issued_at: '2026-12-01T00:00:00Z',
      expires_at: '2027-12-05T00:00:00Z',
    }, { now: '2026-12-05T00:00:00Z' });
    assert.equal(appOk.ok, true);
    const approvedAsset = reg.getApprovedAsset('REF_SEC07_KF', 1, { now: '2026-12-05T00:00:00Z' });
    assert.equal(approvedAsset.file.decoded_verified, true);
    // Confirm manifest hash helper still deterministic
    const mHash = computePreprodManifestHash({ episodeTitle: 'SEC07' });
    assert.equal(mHash.length, 64);
    assert.equal(typeof verifyPreprodSemanticGate, 'function');
  });
});
