/**
 * 1STUDIO-FILM V3.3 Web Studio Review & Control Room E2E Security & API Test Suite
 *
 * Pure Node.js v20+ built-ins ONLY (node:test, node:assert/strict, node:http, node:fs,
 * node:os, node:path, node:crypto) — ZERO external npm dependencies, ZERO hardcoded drive paths,
 * 100% $0 offline, ephemeral loopback server (port: 0, host: 127.0.0.1) + temp SQLite WAL in os.tmpdir().
 *
 * Coverage:
 *   1. GET / Light-First HTML + HttpOnly/SameSite=Strict cookie + index.html/style.css/app.js hygiene (Light-First tokens, 0 emoji icons, 0 hardcoded drive paths)
 *   2. Strict CORS (evil origin -> 403 CORS_ORIGIN_FORBIDDEN; 127.0.0.1 origin reflected cleanly, never wildcard)
 *   3. Sandboxed Media Streamer GET /api/v31/media (valid .mp4/.jpg -> 200, Range bytes=0-15 -> 206, ../ & outside root -> 403 MEDIA_PATH_FORBIDDEN, .sqlite/.js -> 403 MEDIA_TYPE_FORBIDDEN)
 *   4. Out-of-Band Human Pin HMAC POST /api/v31/review/approvals (forged agent claiming tony, forged session_id/proof, policy_hash override -> 403; valid Human Pin signs take & master -> 201 hmac_verified: true persisted in SQLite approvals + events)
 *   5. Real Release Gate POST /api/v31/release-check (policy override -> 403, verifyArtifacts/verify_artifacts: false -> 403, selected_take_id !== take_id -> BLOCKED SELECTED_TAKE_ID_CONFLICT, full positive SQLite-hydrated real-bytes flow -> PASS exit_code 0 + release_manifest + SQLite releases row)
 *   6. Control Room Operational APIs: GET /api/v31/dashboard, POST /api/v31/holds & /holds/clear, GET /api/v31/series & POST /api/v31/series/overrides, POST /api/v31/adaptation/preview, GET /api/v31/jobs
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { loadPolicyWithHash } from '../../TOOLS/film-core/quality/evidence/provenance.mjs';
import { SeriesManager } from '../../TOOLS/film-core/series/index.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC_DIR = path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'studio', 'public');
const POLICY_PATH = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'quality', 'policies', 'pilot-1080p-v1.json');

const { startStudioServer } = require(path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'studio', 'server', 'index.js'));

function sha256Buf(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function httpRequest(baseUrl, reqPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(reqPath, baseUrl);
    const reqHeaders = { ...headers };
    let payloadBuf = null;
    if (body !== null && body !== undefined) {
      payloadBuf = Buffer.isBuffer(body)
        ? body
        : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
      if (!reqHeaders['content-type'] && !reqHeaders['Content-Type']) {
        reqHeaders['Content-Type'] = 'application/json';
      }
      reqHeaders['Content-Length'] = String(payloadBuf.length);
    }

    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method,
        headers: reqHeaders,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const rawBuf = Buffer.concat(chunks);
          const text = rawBuf.toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            buffer: rawBuf,
            text,
            json,
          });
        });
      }
    );
    req.on('error', reject);
    if (payloadBuf) req.write(payloadBuf);
    req.end();
  });
}

function extractSessionCookie(setCookieHeader) {
  const arr = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  for (const raw of arr) {
    const first = String(raw).split(';')[0].trim();
    if (first.startsWith('studio_human_session=')) {
      return { raw, cookiePair: first };
    }
  }
  return null;
}

async function startIsolatedStudio(t, prefix = 'studio-v33-e2e-', serverOpts = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const mediaDir = path.join(tmpDir, 'media');
  const outsideDir = path.join(tmpDir, 'outside');
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  const dbPath = path.join(tmpDir, 'studio_runtime.sqlite');
  const corpusPath = path.join(tmpDir, 'corpus.jsonl');
  const hmacSecret = `studio-test-hmac-${crypto.randomBytes(16).toString('hex')}`;

  const srv = await startStudioServer({
    port: 0,
    host: '127.0.0.1',
    dbPath,
    hmacSecret,
    allowedMediaDirs: [mediaDir],
    corpusPath,
    quiet: true,
    ...serverOpts,
  });

  t.after(async () => {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  return { srv, tmpDir, mediaDir, outsideDir, dbPath, hmacSecret };
}

function seedReleaseReadyEpisode(srv, mediaDir, { episodeId = 'EP01', projectId = 'proj_v33_rel' } = {}) {
  const polLoaded = loadPolicyWithHash(POLICY_PATH);
  assert.equal(polLoaded.ok, true);

  const takeBytes = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
    Buffer.from('1STUDIO-SYNTHETIC-TAKE-PAYLOAD-BYTES-FOR-SHA256-VERIFY-001', 'utf8'),
  ]);
  const masterBytes = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
    Buffer.from('1STUDIO-SYNTHETIC-MASTER-PAYLOAD-BYTES-FOR-SHA256-VERIFY-EP01', 'utf8'),
  ]);

  const takeRel = 'take_001.mp4';
  const masterRel = `master_${episodeId}.mp4`;
  fs.writeFileSync(path.join(mediaDir, takeRel), takeBytes);
  fs.writeFileSync(path.join(mediaDir, masterRel), masterBytes);

  const takeSha = sha256Buf(takeBytes);
  const masterSha = sha256Buf(masterBytes);
  const nowIso = '2026-12-06T09:00:00.000Z';

  const manifestObj = {
    schema_version: '1.0.0',
    series_id: 'SERIES_V33_TEST',
    episode_id: episodeId,
    manifest_revision: 1,
    pinned_canon_revision: 1,
    status: 'DRAFT',
    master_artifact_id: `art_master_${episodeId}`,
    master_sha256: masterSha,
    master_relative_path: masterRel,
    ordered_shot_ids: ['SHOT_001'],
    shots: [
      {
        shot_id: 'SHOT_001',
        selected_take_id: 'take_001',
        take_id: 'take_001',
        dialogue_required: true,
        audio_policy: 'dialogue',
      },
    ],
  };

  const runId = `qa_run_${episodeId}_001`;
  const detectorVersion = 'film-core-qa/3.2.0';
  const nonApprovalChecks = polLoaded.policy.required_checks.filter(
    (id) => id !== 'approval.pilot_human_master_review'
  );

  const ops = [
    {
      mode: 'run',
      sql: `INSERT OR IGNORE INTO projects (project_id, series_id, episode_id, title, status, config_json, created_at, updated_at)
            VALUES (?, 'SERIES_V33_TEST', ?, 'Studio V3.3 Release Test', 'active', '{}', ?, ?)`,
      params: [projectId, episodeId, nowIso, nowIso],
    },
    {
      mode: 'run',
      sql: `INSERT INTO artifacts (artifact_id, sha256, byte_size, media_type, logical_uri, relative_path, metadata_json, created_by, created_at)
            VALUES (?, ?, ?, 'video/mp4', ?, ?, '{}', 'studio_test', ?)`,
      params: ['art_take_001', takeSha, takeBytes.length, `media://${takeRel}`, takeRel, nowIso],
    },
    {
      mode: 'run',
      sql: `INSERT INTO artifacts (artifact_id, sha256, byte_size, media_type, logical_uri, relative_path, metadata_json, created_by, created_at)
            VALUES (?, ?, ?, 'video/mp4', ?, ?, '{}', 'studio_test', ?)`,
      params: [`art_master_${episodeId}`, masterSha, masterBytes.length, `media://${masterRel}`, masterRel, nowIso],
    },
    {
      mode: 'run',
      sql: `INSERT INTO takes (
              take_id, project_id, episode_id, shot_id, artifact_id, sha256,
              qc_revision, technical_verdict, semantic_verdict, approval_status, is_selected, created_at, updated_at
            ) VALUES ('take_001', ?, ?, 'SHOT_001', 'art_take_001', ?, 1, 'PASS', 'PASS', 'PENDING_REVIEW', 1, ?, ?)`,
      params: [projectId, episodeId, takeSha, nowIso, nowIso],
    },
    {
      mode: 'run',
      sql: `INSERT INTO episode_manifests (
              episode_id, manifest_revision, series_id, pinned_canon_revision, status, manifest_hash, manifest_json, created_at, updated_at
            ) VALUES (?, 1, 'SERIES_V33_TEST', 1, 'DRAFT', ?, ?, ?, ?)`,
      params: [episodeId, sha256Buf(Buffer.from(JSON.stringify(manifestObj))), JSON.stringify(manifestObj), nowIso, nowIso],
    },
    {
      mode: 'run',
      sql: `INSERT INTO qa_runs (
              run_id, episode_id, subject_hash, policy_version, policy_hash, detector_version,
              aggregate_verdict, evidence_json, started_at, finished_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'PASS', '[]', ?, ?)`,
      params: [runId, episodeId, masterSha, polLoaded.policy_version, polLoaded.policy_hash, detectorVersion, nowIso, nowIso],
    },
  ];

  for (const checkId of nonApprovalChecks) {
    const isSemantic = checkId.startsWith('semantic.');
    const evidence = isSemantic
      ? [{ artifact_id: 'art_take_001', sha256: takeSha }]
      : [{ artifact_id: `art_master_${episodeId}`, sha256: masterSha }];
    ops.push({
      mode: 'run',
      sql: `INSERT INTO qa_checks (
              run_id, episode_id, shot_id, take_id, check_id, execution_status, verdict,
              applicability, applicability_reason, reason_codes_json, severity,
              expected_json, observed_json, evidence_json, actor_type, actor_id, created_at
            ) VALUES (?, ?, ?, ?, ?, 'COMPLETED', 'PASS', 1, NULL, '[]', 'critical', '{}', '{}', ?, 'service', 'film-core-qa', ?)`,
      params: [
        runId,
        episodeId,
        isSemantic ? 'SHOT_001' : null,
        isSemantic ? 'take_001' : null,
        checkId,
        JSON.stringify(evidence),
        nowIso,
      ],
    });
  }

  const txRes = srv.db.tx(ops);
  assert.equal(txRes.ok, true, `Failed seeding release-ready episode: ${JSON.stringify(txRes)}`);

  return { polLoaded, takeSha, masterSha, takeRel, masterRel, manifestObj };
}

// ============================================================================
// 1. Static Light-First Editorial UI & Session Cookie Hygiene
// ============================================================================
describe('V3.3 Studio Control Room — Static UI, Light-First Tokens & Cookie Security', () => {
  test('GET / returns 200 Light-First HTML with HttpOnly; SameSite=Strict cookie; static assets have 0 emoji icons & 0 hardcoded drive paths', async (t) => {
    const { srv } = await startIsolatedStudio(t, 'studio-v33-static-');

    const res = await httpRequest(srv.url, '/');
    assert.equal(res.status, 200);
    assert.match(String(res.headers['content-type'] || ''), /text\/html/i);

    const cookieInfo = extractSessionCookie(res.headers['set-cookie']);
    assert.ok(cookieInfo, 'GET / must issue studio_human_session cookie');
    assert.match(cookieInfo.raw, /\bHttpOnly\b/i);
    assert.match(cookieInfo.raw, /\bSameSite=Strict\b/i);

    const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(PUBLIC_DIR, 'style.css'), 'utf8');
    const js = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8');

    // All 5 V3.3 Control Room views present in served HTML
    for (const viewId of ['view-dashboard', 'view-review', 'view-series', 'view-adaptation', 'view-jobs']) {
      assert.ok(res.text.includes(`id="${viewId}"`), `missing #${viewId} in served index.html`);
    }

    // Light-First editorial palette tokens & anti-slop CSS checks
    assert.ok(css.includes('--bg-canvas: #F7F5F0'), 'expected Light-First --bg-canvas token #F7F5F0');
    assert.ok(css.includes('--bg-paper: #FDFCFA'), 'expected Light-First --bg-paper token #FDFCFA');
    assert.ok(css.includes('--ink-primary: #141413'), 'expected Light-First --ink-primary token #141413');
    assert.ok(css.includes('overflow-x: clip'), 'expected overflow-x: clip overflow protection');
    assert.equal(/\bbackdrop-filter\s*:/i.test(css), false, 'must not use AI-slop backdrop-filter');

    // Zero emoji icons in index.html
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.equal(emojiRe.test(html), false, 'index.html must contain 0 emoji-as-icon characters');

    // Zero external CDN links in index.html
    assert.equal(/https?:\/\/(?:fonts\.googleapis|cdn\.|unpkg\.com|cdnjs\.)/i.test(html), false, 'index.html must be 100% offline with 0 CDN links');

    // Zero hardcoded Windows drive paths across HTML/CSS/JS
    const drivePathRe = /(?:^|[\s"'`(])[A-Za-z]:\\|file:\/\/\/[A-Za-z]:\//;
    assert.equal(drivePathRe.test(html), false, 'index.html must have 0 hardcoded drive paths');
    assert.equal(drivePathRe.test(css), false, 'style.css must have 0 hardcoded drive paths');
    assert.equal(drivePathRe.test(js), false, 'app.js must have 0 hardcoded drive paths');
  });
});

// ============================================================================
// 2. Strict CORS Enforcement
// ============================================================================
describe('V3.3 Studio Control Room — Strict CORS Policy', () => {
  test('rejects untrusted origin with 403 CORS_ORIGIN_FORBIDDEN and reflects only loopback origin (never wildcard)', async (t) => {
    const { srv } = await startIsolatedStudio(t, 'studio-v33-cors-');

    const evilRes = await httpRequest(srv.url, '/health', {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(evilRes.status, 403);
    assert.equal(evilRes.json?.error, 'CORS_ORIGIN_FORBIDDEN');
    assert.equal(evilRes.headers['access-control-allow-origin'], undefined);

    const evilPreflight = await httpRequest(srv.url, '/api/v31/dashboard', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(evilPreflight.status, 403);
    assert.equal(evilPreflight.json?.error, 'CORS_ORIGIN_FORBIDDEN');

    const loopbackOrigin = 'http://127.0.0.1:4199';
    const okRes = await httpRequest(srv.url, '/health', {
      headers: { Origin: loopbackOrigin },
    });
    assert.equal(okRes.status, 200);
    const acao = okRes.headers['access-control-allow-origin'];
    assert.equal(acao, loopbackOrigin);
    assert.notEqual(acao, '*');
    assert.match(String(okRes.headers.vary || ''), /\bOrigin\b/i);
  });
});

// ============================================================================
// 3. Sandboxed Media Streamer (`GET /api/v31/media`)
// ============================================================================
describe('V3.3 Studio Control Room — Sandboxed Media Streamer', () => {
  test('serves allowed .mp4/.jpg with 200 & Range 206, blocks traversal/outside root (MEDIA_PATH_FORBIDDEN) & forbidden extensions (MEDIA_TYPE_FORBIDDEN)', async (t) => {
    const { srv, mediaDir, outsideDir } = await startIsolatedStudio(t, 'studio-v33-media-');

    const mp4Bytes = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', 'utf8');
    const jpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
    fs.writeFileSync(path.join(mediaDir, 'clip.mp4'), mp4Bytes);
    fs.writeFileSync(path.join(mediaDir, 'frame.jpg'), jpgBytes);
    fs.writeFileSync(path.join(mediaDir, 'leak.sqlite'), 'sqlite-bytes');
    fs.writeFileSync(path.join(mediaDir, 'script.js'), 'console.log(1);');
    const outsideJpg = path.join(outsideDir, 'outside_secret.jpg');
    fs.writeFileSync(outsideJpg, jpgBytes);

    // Valid .jpg -> 200
    const jpgRes = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent('frame.jpg')}`);
    assert.equal(jpgRes.status, 200);
    assert.equal(jpgRes.headers['content-type'], 'image/jpeg');
    assert.deepEqual(jpgRes.buffer, jpgBytes);

    // Valid .mp4 -> 200 + full bytes
    const mp4Full = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent('clip.mp4')}`);
    assert.equal(mp4Full.status, 200);
    assert.equal(mp4Full.headers['content-type'], 'video/mp4');
    assert.equal(mp4Full.headers['accept-ranges'], 'bytes');
    assert.deepEqual(mp4Full.buffer, mp4Bytes);

    // Valid .mp4 Range: bytes=0-15 -> 206 Partial Content
    const mp4Range = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent('clip.mp4')}`, {
      headers: { Range: 'bytes=0-15' },
    });
    assert.equal(mp4Range.status, 206);
    assert.equal(mp4Range.headers['content-range'], `bytes 0-15/${mp4Bytes.length}`);
    assert.equal(mp4Range.headers['content-length'], '16');
    assert.deepEqual(mp4Range.buffer, mp4Bytes.subarray(0, 16));

    // Path traversal ../ & ..\..\ -> 403 MEDIA_PATH_FORBIDDEN
    for (const badTrav of ['../outside/outside_secret.jpg', '../package.json', '..\\..\\AGENTS.md']) {
      const travRes = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent(badTrav)}`);
      assert.equal(travRes.status, 403, `Expected 403 MEDIA_PATH_FORBIDDEN for "${badTrav}", got ${travRes.status}`);
      assert.equal(travRes.json?.error, 'MEDIA_PATH_FORBIDDEN');
    }

    // Absolute path outside allowedMediaDirs -> 403 MEDIA_PATH_FORBIDDEN
    const outsideRes = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent(outsideJpg)}`);
    assert.equal(outsideRes.status, 403);
    assert.equal(outsideRes.json?.error, 'MEDIA_PATH_FORBIDDEN');

    // Forbidden extensions .sqlite & .js -> 403 MEDIA_TYPE_FORBIDDEN
    const sqliteRes = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent('leak.sqlite')}`);
    assert.equal(sqliteRes.status, 403);
    assert.equal(sqliteRes.json?.error, 'MEDIA_TYPE_FORBIDDEN');

    const jsRes = await httpRequest(srv.url, `/api/v31/media?path=${encodeURIComponent('script.js')}`);
    assert.equal(jsRes.status, 403);
    assert.equal(jsRes.json?.error, 'MEDIA_TYPE_FORBIDDEN');
  });
});

// ============================================================================
// 4. Out-of-Band Human Pin HMAC Approvals (`POST /api/v31/review/approvals`)
// ============================================================================
describe('V3.3 Studio Control Room — Out-of-Band Human Pin HMAC Signing', () => {
  test('blocks forged agent/session/proof & policy_hash overrides (403) and persists valid HMAC take & master approvals in SQLite', async (t) => {
    const { srv, mediaDir } = await startIsolatedStudio(t, 'studio-v33-hmac-');
    const { takeSha, masterSha } = seedReleaseReadyEpisode(srv, mediaDir);

    // Mint authenticated Human Pin session cookie + CSRF token
    const sessRes = await httpRequest(srv.url, '/api/v31/auth/session', {
      method: 'POST',
      body: { actor_id: 'tony' },
    });
    assert.equal(sessRes.status, 200);
    assert.equal(sessRes.json?.ok, true);
    assert.equal(sessRes.json?.hmac_ready, true);
    const cookieInfo = extractSessionCookie(sessRes.headers['set-cookie']);
    assert.ok(cookieInfo, 'POST /api/v31/auth/session must set session cookie');
    const authHeaders = {
      Cookie: cookieInfo.cookiePair,
      'X-Studio-CSRF': sessRes.json.csrf_token,
    };

    // 1. Forged agent claiming actor_id: 'tony' -> 403 FORGED_HUMAN_APPROVAL
    const forgedAgent = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'agent',
        actor_id: 'tony',
        episode_id: 'EP01',
        scope: 'master',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(forgedAgent.status, 403);
    assert.equal(forgedAgent.json?.error, 'FORGED_HUMAN_APPROVAL');
    assert.equal(forgedAgent.json?.hmac_verified, false);

    // 2. Forged unregistered session_id -> 403 FORGED_HUMAN_APPROVAL
    const forgedSession = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        session_id: 'hs_forged_client_session_id',
        episode_id: 'EP01',
        scope: 'master',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(forgedSession.status, 403);
    assert.equal(forgedSession.json?.error, 'FORGED_HUMAN_APPROVAL');
    assert.equal(forgedSession.json?.hmac_verified, false);

    // 3. Forged HMAC auth_session_proof -> 403 FORGED_HUMAN_APPROVAL
    const forgedProof = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        auth_session_proof: `hs_forged.${'a'.repeat(64)}`,
        episode_id: 'EP01',
        scope: 'master',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(forgedProof.status, 403);
    assert.equal(forgedProof.json?.error, 'FORGED_HUMAN_APPROVAL');
    assert.equal(forgedProof.json?.hmac_verified, false);

    // 4. Client override policy_hash -> 403 POLICY_OVERRIDE_FORBIDDEN
    const overridePolicy = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        episode_id: 'EP01',
        scope: 'master',
        subject_hash: masterSha,
        policy_hash: 'f'.repeat(64),
        decision: 'APPROVED',
      },
    });
    assert.equal(overridePolicy.status, 403);
    assert.equal(overridePolicy.json?.error, 'POLICY_OVERRIDE_FORBIDDEN');

    // 5. Valid authenticated Human Pin session signs take & master -> 201 hmac_verified: true + persisted in SQLite approvals & events
    const signTake = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        session_id: sessRes.json.session_id,
        scope: 'take',
        subject_type: 'take',
        take_id: 'take_001',
        shot_id: 'SHOT_001',
        episode_id: 'EP01',
        subject_hash: takeSha,
        decision: 'APPROVED',
        reason: 'Director Human Pin verified SHOT_001 take_001',
      },
    });
    assert.equal(signTake.status, 201, `expected 201 signing take: ${signTake.text}`);
    assert.equal(signTake.json?.ok, true);
    assert.equal(signTake.json?.hmac_verified, true);
    const takeApprovalId = signTake.json.approval.approval_id;

    const signMaster = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        session_id: sessRes.json.session_id,
        scope: 'master',
        subject_type: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
        reason: 'Director Human Pin signed EP01 final master',
      },
    });
    assert.equal(signMaster.status, 201, `expected 201 signing master: ${signMaster.text}`);
    assert.equal(signMaster.json?.ok, true);
    assert.equal(signMaster.json?.hmac_verified, true);
    const masterApprovalId = signMaster.json.approval.approval_id;

    // Verify durable persistence in SQLite `approvals`, `takes`, and `events`
    const dbTakeApr = srv.db.queryOne('SELECT * FROM approvals WHERE approval_id = ?', [takeApprovalId]);
    const dbMasterApr = srv.db.queryOne('SELECT * FROM approvals WHERE approval_id = ?', [masterApprovalId]);
    assert.ok(dbTakeApr && dbTakeApr.decision === 'APPROVED' && dbTakeApr.subject_hash === takeSha);
    assert.ok(dbTakeApr.hmac_proof && dbTakeApr.hmac_proof.includes('.'));
    assert.ok(dbMasterApr && dbMasterApr.decision === 'APPROVED' && dbMasterApr.subject_hash === masterSha);
    assert.ok(dbMasterApr.hmac_proof && dbMasterApr.hmac_proof.includes('.'));

    const dbTake = srv.db.queryOne('SELECT * FROM takes WHERE take_id = ?', ['take_001']);
    assert.equal(dbTake.approval_status, 'APPROVED');
    assert.equal(dbTake.approval_event_id, takeApprovalId);

    const dbEvents = srv.db.queryAll(
      `SELECT * FROM events WHERE event_type = 'HUMAN_APPROVAL_SIGNED' AND evidence_ref IN (?, ?)`,
      [takeApprovalId, masterApprovalId]
    );
    assert.equal(dbEvents.length, 2, 'both signed approvals must persist HUMAN_APPROVAL_SIGNED audit events');
  });
});

// ============================================================================
// 5. Real Release Gate (`POST /api/v31/release-check`)
// ============================================================================
describe('V3.3 Studio Control Room — Real Release Gate & SQLite Hydration', () => {
  test('blocks policy & verifyArtifacts overrides (403), catches SELECTED_TAKE_ID_CONFLICT (BLOCKED), and passes full positive hydrated real-file flow writing releases row', async (t) => {
    const { srv, mediaDir } = await startIsolatedStudio(t, 'studio-v33-relgate-');
    const { takeSha, masterSha, manifestObj } = seedReleaseReadyEpisode(srv, mediaDir);

    const sessRes = await httpRequest(srv.url, '/api/v31/auth/session', {
      method: 'POST',
      body: { actor_id: 'tony' },
    });
    const cookieInfo = extractSessionCookie(sessRes.headers['set-cookie']);
    const authHeaders = {
      Cookie: cookieInfo.cookiePair,
      'X-Studio-CSRF': sessRes.json.csrf_token,
    };

    // 1. Client override `policy` -> 403 POLICY_OVERRIDE_FORBIDDEN
    const polOverride = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01', policy: { required_checks: [] } },
    });
    assert.equal(polOverride.status, 403);
    assert.equal(polOverride.json?.code, 'POLICY_OVERRIDE_FORBIDDEN');
    assert.equal(polOverride.json?.release_manifest, null);

    // 2. Client `verifyArtifacts: false` & `verify_artifacts: false` -> 403 VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN
    const vaCamel = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01', verifyArtifacts: false },
    });
    assert.equal(vaCamel.status, 403);
    assert.equal(vaCamel.json?.code, 'VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN');
    assert.equal(vaCamel.json?.release_manifest, null);

    const vaSnake = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01', verify_artifacts: false },
    });
    assert.equal(vaSnake.status, 403);
    assert.equal(vaSnake.json?.code, 'VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN');
    assert.equal(vaSnake.json?.release_manifest, null);

    // Sign valid take & master approvals first via Human Pin
    const signTake = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        session_id: sessRes.json.session_id,
        scope: 'take',
        subject_type: 'take',
        take_id: 'take_001',
        shot_id: 'SHOT_001',
        episode_id: 'EP01',
        subject_hash: takeSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(signTake.status, 201);
    const takeApprovalId = signTake.json.approval.approval_id;

    const signMaster = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        session_id: sessRes.json.session_id,
        scope: 'master',
        subject_type: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(signMaster.status, 201);

    // 3. Shot selected_take_id !== take_id -> verdict: 'BLOCKED' (SELECTED_TAKE_ID_CONFLICT)
    const conflictManifest = {
      ...manifestObj,
      shots: [
        {
          ...manifestObj.shots[0],
          selected_take_id: 'take_001',
          take_id: 'take_CONFLICT_999',
        },
      ],
    };
    const conflictRes = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01', episodeManifest: conflictManifest },
    });
    assert.equal(conflictRes.status, 200);
    assert.equal(conflictRes.json?.verdict, 'BLOCKED');
    assert.equal(conflictRes.json?.exit_code, 4);
    assert.ok(
      (conflictRes.json?.reason_codes || []).includes('SELECTED_TAKE_ID_CONFLICT'),
      `expected SELECTED_TAKE_ID_CONFLICT, got ${JSON.stringify(conflictRes.json?.reason_codes)}`
    );
    assert.equal(conflictRes.json?.release_manifest, null);

    // 4. Full positive SQLite-hydrated flow (takes LEFT JOIN artifacts + real disk files + valid QA + signed take & master approvals)
    const passRes = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01' },
    });
    assert.equal(passRes.status, 200);
    assert.equal(passRes.json?.ok, true);
    assert.equal(
      passRes.json?.verdict,
      'PASS',
      `expected PASS on full positive release-check, got ${JSON.stringify({ verdict: passRes.json?.verdict, reasons: passRes.json?.reason_codes })}`
    );
    assert.equal(passRes.json?.exit_code, 0);
    assert.ok(passRes.json?.release_manifest, 'PASS release-check must emit immutable release_manifest');
    assert.equal(passRes.json.release_manifest.episode_id, 'EP01');
    assert.equal(passRes.json.release_manifest.master_sha256, masterSha);
    assert.equal(passRes.json.release_manifest.aggregate_verdict, 'PASS');
    assert.equal(passRes.json.release_manifest.selected_take_snapshot.length, 1);
    assert.equal(passRes.json.release_manifest.selected_take_snapshot[0].take_id, 'take_001');
    assert.equal(passRes.json.release_manifest.selected_take_snapshot[0].approval_event_id, takeApprovalId);

    // Confirm immutable release persisted in SQLite `releases` table
    const dbRel = srv.db.queryOne('SELECT * FROM releases WHERE release_id = ?', [passRes.json.release_manifest.release_id]);
    assert.ok(dbRel, 'PASS release_manifest must be persisted in SQLite releases table');
    assert.equal(dbRel.episode_id, 'EP01');
    assert.equal(dbRel.master_sha256, masterSha);
    assert.equal(dbRel.aggregate_verdict, 'PASS');
  });
});

// ============================================================================
// 6. Dashboard, Holds, Series & Director Overrides, Adaptation Preview & Jobs
// ============================================================================
describe('V3.3 Studio Control Room — Dashboard, Holds, Series Overrides, Adaptation Preview & Jobs', () => {
  test('verifies dashboard finance/jobs, holds set/clear audit guards, series canon + persistent director_overrides, film-core adaptation preview, and jobs queue filtering', async (t) => {
    const { srv } = await startIsolatedStudio(t, 'studio-v33-ops-');

    const sessRes = await httpRequest(srv.url, '/api/v31/auth/session', {
      method: 'POST',
      body: { actor_id: 'tony' },
    });
    const cookieInfo = extractSessionCookie(sessRes.headers['set-cookie']);
    const authHeaders = {
      Cookie: cookieInfo.cookiePair,
      'X-Studio-CSRF': sessRes.json.csrf_token,
    };

    // Seed project + cost events + jobs (1 WAIT_ASSETS + 1 READY)
    const projId = 'proj_ops_v33';
    const nowIso = '2026-12-06T10:00:00.000Z';
    srv.db.run(
      `INSERT INTO projects (project_id, series_id, episode_id, title, status, config_json, created_at, updated_at)
       VALUES (?, 'SERIES_OPS', 'EP01', 'Ops Control Test', 'active', '{}', ?, ?)`,
      [projId, nowIso, nowIso]
    );

    const resv1 = srv.services.costLedger.reserveForJob({
      idempotency_key: 'resv_ops_001',
      project_id: projId,
      episode_id: 'EP01',
      shot_id: 'SHOT_001',
      take_id: 'take_001',
      job_id: 'job_ops_001',
      currency: 'USD',
      estimate_amount: 1.5,
      price_source: 'rate_card_v1',
      now: nowIso,
    });
    assert.equal(resv1.ok, true);

    const actual1 = srv.services.costLedger.recordActualOrAdjustment({
      idempotency_key: 'act_ops_001',
      adjustment_of_event_id: resv1.cost_event.cost_event_id,
      project_id: projId,
      episode_id: 'EP01',
      currency: 'USD',
      actual_amount: 1.25,
      reconciliation_status: 'RECONCILED',
      usage_source: 'provider_invoice',
      now: nowIso,
    });
    assert.equal(actual1.ok, true);

    const polSet = srv.services.costLedger.setBudgetPolicy({
      project_id: projId,
      episode_id: 'EP01',
      currency: 'USD',
      hard_cap_amount: 50,
      unknown_exposure_estimate: 2.5,
      now: nowIso,
    });
    assert.equal(polSet.ok, true);

    const resvUnknown = srv.services.costLedger.reserveForJob({
      idempotency_key: 'resv_ops_unk_002',
      project_id: projId,
      episode_id: 'EP01',
      shot_id: 'SHOT_002',
      take_id: 'take_002',
      job_id: 'job_ops_002',
      currency: 'USD',
      estimate_amount: null,
      price_source: 'unknown_provider_tier',
      now: nowIso,
    });
    assert.equal(resvUnknown.ok, true);

    const jobWait = srv.services.jobService.createJob({
      project_id: projId,
      provider_project_id: 'flow_proj_001',
      episode_id: 'EP01',
      shot_id: 'SHOT_001',
      account_id: 'acc-default',
      prompt: 'Wide establishing shot of coastal lighthouse at dawn, no background music',
      required_assets: [{ asset_id: 'asset_missing_char', asset_revision: 1, sha256: 'a'.repeat(64) }],
      idempotency_key: 'job_wait_assets_001',
      now: nowIso,
    });
    assert.equal(jobWait.ok, true);
    assert.equal(jobWait.job.status, 'WAIT_ASSETS');

    const jobReady = srv.services.jobService.createJob({
      project_id: projId,
      provider_project_id: 'flow_proj_001',
      episode_id: 'EP01',
      shot_id: 'SHOT_002',
      account_id: 'acc-default',
      prompt: 'Close-up on wooden compass on map table, no background music',
      idempotency_key: 'job_ready_002',
      now: nowIso,
    });
    assert.equal(jobReady.ok, true);
    assert.equal(jobReady.job.status, 'READY');

    // 1. GET /api/v31/dashboard
    const dashRes = await httpRequest(srv.url, `/api/v31/dashboard?project_id=${encodeURIComponent(projId)}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.json?.ok, true);
    assert.equal(dashRes.json.jobs_by_state.WAIT_ASSETS, 1);
    assert.equal(dashRes.json.jobs_by_state.READY, 1);
    assert.equal(dashRes.json.cost_report.actual_verified_by_currency.USD, 1.25);
    assert.equal(dashRes.json.cost_report.unknown_exposure_by_currency.USD, 2.5);
    assert.equal(dashRes.json.cost_report.cost_per_approved_minute, null);
    assert.equal(dashRes.json.policy.policy_version, 'pilot-1080p-v1');

    // 2. POST /api/v31/holds + POST /api/v31/holds/clear
    const holdStart = '2026-01-01T00:00:00.000Z';
    const setHoldRes = await httpRequest(srv.url, '/api/v31/holds', {
      method: 'POST',
      headers: authHeaders,
      body: {
        account_id: 'acc-default',
        scope: 'account',
        reason: 'RATE_LIMIT_BURST',
        duration_sec: 120,
        actor: 'tony',
        now: holdStart,
      },
    });
    assert.equal(setHoldRes.status, 201);
    assert.equal(setHoldRes.json?.ok, true);
    assert.equal(setHoldRes.json.hold.active, true);

    // Reject missing role -> 403 FORBIDDEN_ACTOR_ROLE
    const clearNoRole = await httpRequest(srv.url, '/api/v31/holds/clear', {
      method: 'POST',
      headers: authHeaders,
      body: {
        account_id: 'acc-default',
        actor: 'tony',
        reason: 'Cooldown done',
        evidence_ref: 'ticket://ops-1',
        now: '2026-01-01T00:05:00.000Z',
      },
    });
    assert.equal(clearNoRole.status, 403);
    assert.equal(clearNoRole.json?.code, 'FORBIDDEN_ACTOR_ROLE');

    // Reject missing reason -> 400 CLEAR_HOLD_AUDIT_REQUIRED
    const clearNoReason = await httpRequest(srv.url, '/api/v31/holds/clear', {
      method: 'POST',
      headers: authHeaders,
      body: {
        account_id: 'acc-default',
        actor: 'tony',
        role: 'human_pin',
        evidence_ref: 'ticket://ops-1',
        now: '2026-01-01T00:05:00.000Z',
      },
    });
    assert.equal(clearNoReason.status, 400);
    assert.equal(clearNoReason.json?.code, 'CLEAR_HOLD_AUDIT_REQUIRED');

    // Reject before cooldown expires -> 409 COOLDOWN_NOT_EXPIRED
    const clearTooEarly = await httpRequest(srv.url, '/api/v31/holds/clear', {
      method: 'POST',
      headers: authHeaders,
      body: {
        account_id: 'acc-default',
        actor: 'tony',
        role: 'human_pin',
        reason: 'Attempting early clear',
        evidence_ref: 'ticket://ops-early',
        now: '2026-01-01T00:00:30.000Z',
      },
    });
    assert.equal(clearTooEarly.status, 409);
    assert.equal(clearTooEarly.json?.code, 'COOLDOWN_NOT_EXPIRED');

    // Valid clear after cooldown -> 200 cleared: true
    const clearOk = await httpRequest(srv.url, '/api/v31/holds/clear', {
      method: 'POST',
      headers: authHeaders,
      body: {
        account_id: 'acc-default',
        actor: 'tony',
        role: 'human_pin',
        reason: 'Verified provider health after cooldown elapsed',
        evidence_ref: 'ticket://ops-recovery-01',
        now: '2026-01-01T00:05:00.000Z',
      },
    });
    assert.equal(clearOk.status, 200);
    assert.equal(clearOk.json?.ok, true);
    assert.equal(clearOk.json?.cleared, true);

    // 3. GET /api/v31/series + POST /api/v31/series/overrides (Director Override Lock in SQLite `director_overrides`)
    const seriesMgr = new SeriesManager({ db: srv.db });
    const sCreate = seriesMgr.createSeries({
      series_id: 'SER_HARBOR',
      title: 'Harbor Chronicles',
      owner: 'tony',
      declared_state: { 'hero.jacket': 'navy_coat' },
      approved_state: { 'hero.jacket': { value: 'navy_coat', authority: 'human' } },
    });
    assert.equal(sCreate.ok, true);

    const epCreate = seriesMgr.createEpisode({
      series_id: 'SER_HARBOR',
      episode_id: 'SER_HARBOR_EP01',
      title: 'Episode 1',
      shots: [{ shot_id: 'SHOT_001', source_in_frames: 0, source_out_frames: 72 }],
    });
    assert.equal(epCreate.ok, true);

    const ovrBad = await httpRequest(srv.url, '/api/v31/series/overrides', {
      method: 'POST',
      headers: authHeaders,
      body: {
        episode_id: 'SER_HARBOR_EP01',
        target_type: 'invalid_target',
        target_id: 'SHOT_001',
      },
    });
    assert.equal(ovrBad.status, 400);
    assert.equal(ovrBad.json?.error, 'INVALID_OVERRIDE_REQUEST');

    const ovrLock = await httpRequest(srv.url, '/api/v31/series/overrides', {
      method: 'POST',
      headers: authHeaders,
      body: {
        series_id: 'SER_HARBOR',
        episode_id: 'SER_HARBOR_EP01',
        target_type: 'shot',
        target_id: 'SHOT_001',
        locked: true,
        actor: 'tony',
        reason: 'Director locked manual lighting & cut timing',
      },
    });
    assert.equal(ovrLock.status, 200);
    assert.equal(ovrLock.json?.ok, true);
    assert.equal(ovrLock.json.override.locked, true);

    const dbOvr = srv.db.queryOne(
      `SELECT * FROM director_overrides WHERE episode_id = ? AND target_type = 'shot' AND target_id = 'SHOT_001'`,
      ['SER_HARBOR_EP01']
    );
    assert.ok(dbOvr && Number(dbOvr.locked) === 1 && dbOvr.locked_by === 'tony');

    const seriesRes = await httpRequest(srv.url, '/api/v31/series');
    assert.equal(seriesRes.status, 200);
    assert.equal(seriesRes.json?.ok, true);
    assert.ok(seriesRes.json.series.some((s) => s.series_id === 'SER_HARBOR' && s.world_state_diff.length >= 1));
    assert.ok(seriesRes.json.overrides.some((o) => o.episode_id === 'SER_HARBOR_EP01' && o.target_id === 'SHOT_001' && o.locked === true));

    // Toggle unlock and confirm SQLite updates cleanly
    const ovrUnlock = await httpRequest(srv.url, '/api/v31/series/overrides', {
      method: 'POST',
      headers: authHeaders,
      body: {
        series_id: 'SER_HARBOR',
        episode_id: 'SER_HARBOR_EP01',
        target_type: 'shot',
        target_id: 'SHOT_001',
        locked: false,
        actor: 'tony',
        reason: 'Unlock for retake pass',
      },
    });
    assert.equal(ovrUnlock.status, 200);
    assert.equal(ovrUnlock.json.override.locked, false);
    const dbOvrAfter = srv.db.queryOne(
      `SELECT locked FROM director_overrides WHERE episode_id = ? AND target_type = 'shot' AND target_id = 'SHOT_001'`,
      ['SER_HARBOR_EP01']
    );
    assert.equal(Number(dbOvrAfter.locked), 0);

    // 4. POST /api/v31/adaptation/preview (live film-core/adaptation integration)
    const adaptRes = await httpRequest(srv.url, '/api/v31/adaptation/preview', {
      method: 'POST',
      headers: authHeaders,
      body: {
        title: 'Đêm Hải Đăng',
        fidelity_mode: 'BALANCED',
        target_episodes: 2,
        text: [
          '# Chương 1: Ánh Đèn Biển',
          '',
          'Đêm khuya tại ngọn hải đăng cổ, Minh mở cuốn sổ tay cũ trước mặt Lan.',
          '',
          'Minh nói: "Cuốn sổ này ghi lại bí mật về con tàu mất tích."',
          '',
          '# Chương 2: Bến Cảng Sớm',
          '',
          'Bình minh tại cảng cũ, Lan gặp An và thú nhận sự thật về chiếc chìa khóa.',
        ].join('\n'),
      },
    });
    assert.equal(adaptRes.status, 200, `adaptation preview failed: ${adaptRes.text}`);
    assert.equal(adaptRes.json?.ok, true);
    assert.equal(adaptRes.json?.available, true);
    assert.equal(adaptRes.json?.engine, 'film-core/adaptation');
    assert.ok(adaptRes.json.story_graph && Array.isArray(adaptRes.json.story_graph.events) && adaptRes.json.story_graph.events.length >= 3);
    assert.ok(typeof adaptRes.json.screenplay_fountain === 'string' && adaptRes.json.screenplay_fountain.includes('Title:'));
    assert.ok(Array.isArray(adaptRes.json.shot_plan) && adaptRes.json.shot_plan.length >= 1);

    // 5. GET /api/v31/jobs (all & filtered by WAIT_ASSETS)
    const jobsAll = await httpRequest(srv.url, '/api/v31/jobs');
    assert.equal(jobsAll.status, 200);
    assert.equal(jobsAll.json?.ok, true);
    assert.equal(jobsAll.json.jobs.length, 2);
    assert.equal(jobsAll.json.counts_by_state.WAIT_ASSETS, 1);
    assert.equal(jobsAll.json.counts_by_state.READY, 1);

    const jobsWait = await httpRequest(srv.url, '/api/v31/jobs?status=WAIT_ASSETS');
    assert.equal(jobsWait.status, 200);
    assert.equal(jobsWait.json.jobs.length, 1);
    assert.equal(jobsWait.json.jobs[0].status, 'WAIT_ASSETS');
    assert.equal(jobsWait.json.jobs[0].shot_id, 'SHOT_001');
    assert.equal(typeof jobsWait.json.jobs[0].lease_epoch, 'number');
  });
});

// ============================================================================
// 7. Wave 2 Red-Team Security Regression Locks (RT-CRIT-01, RT-CRIT-02, RT-MAJ-01, RT-MAJ-03)
// ============================================================================
describe('V3.3 Studio Control Room — Red-Team Round 1 Security Locks', () => {
  test('RT-CRIT-01: When authToken is enabled, GET / issues NO session cookie; GET /api/v31/auth/session & mutating POSTs without token return 401 UNAUTHORIZED; valid token mints token_authenticated cookie + CSRF that signs 201 approval', async (t) => {
    const authToken = `studio-auth-${crypto.randomBytes(12).toString('hex')}`;
    const { srv, mediaDir } = await startIsolatedStudio(t, 'studio-rt-crit01-', { authToken });
    const { masterSha } = seedReleaseReadyEpisode(srv, mediaDir);

    // 1. GET / MUST NOT auto-issue studio_human_session cookie when authToken is configured
    const htmlRes = await httpRequest(srv.url, '/');
    assert.equal(htmlRes.status, 200);
    assert.equal(
      extractSessionCookie(htmlRes.headers['set-cookie']),
      null,
      'GET / MUST NOT mint session cookie when authToken is enabled'
    );

    // 2. GET /api/v31/auth/session without token -> 401 UNAUTHORIZED (no cookie, no csrf_token)
    const unauthSess = await httpRequest(srv.url, '/api/v31/auth/session');
    assert.equal(unauthSess.status, 401);
    assert.equal(unauthSess.json?.error, 'UNAUTHORIZED');
    assert.equal(extractSessionCookie(unauthSess.headers['set-cookie']), null);
    assert.equal(unauthSess.json?.csrf_token, undefined);

    // 3. Mutating POSTs without token -> 401 UNAUTHORIZED
    const unauthPost = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        episode_id: 'EP01',
        scope: 'master',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(unauthPost.status, 401);

    const unauthHold = await httpRequest(srv.url, '/api/v31/holds', {
      method: 'POST',
      body: { account_id: 'acc-default', reason: 'TEST', duration_sec: 60 },
    });
    assert.equal(unauthHold.status, 401);

    // 4. GET /api/v31/auth/session with valid token -> 200 (token_authenticated: true) + cookie + csrf_token
    const authSess = await httpRequest(srv.url, '/api/v31/auth/session', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(authSess.status, 200, `Expected 200 with valid authToken, got ${authSess.status}: ${authSess.text}`);
    assert.equal(authSess.json?.ok, true);
    assert.equal(authSess.json?.token_authenticated, true);
    assert.ok(authSess.json?.csrf_token && authSess.json.csrf_token.length >= 16);
    const cookieInfo = extractSessionCookie(authSess.headers['set-cookie']);
    assert.ok(cookieInfo, 'Authenticated /api/v31/auth/session must set studio_human_session cookie');
    assert.match(cookieInfo.raw, /\bHttpOnly\b/i);
    assert.match(cookieInfo.raw, /\bSameSite=Strict\b/i);

    // 5. Cookie (token_authenticated) + X-Studio-CSRF signs approval -> 201 hmac_verified: true
    const signedRes = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: {
        Cookie: cookieInfo.cookiePair,
        'X-Studio-CSRF': authSess.json.csrf_token,
      },
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        scope: 'master',
        subject_type: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
        reason: 'RT-CRIT-01 authenticated Human Pin master signoff',
      },
    });
    assert.equal(signedRes.status, 201, `Expected 201 with token_authenticated cookie + CSRF, got ${signedRes.status}: ${signedRes.text}`);
    assert.equal(signedRes.json?.ok, true);
    assert.equal(signedRes.json?.hmac_verified, true);
  });

  test('RT-CRIT-02: Non-human actor_type (even with cookie+CSRF), raw human POST without cookie/CSRF/proof (zero defaultLoopbackSession), and cookie missing X-Studio-CSRF ALL fail closed with 403 FORGED_HUMAN_APPROVAL; valid out-of-band HMAC proof succeeds 201', async (t) => {
    const { srv, mediaDir, hmacSecret } = await startIsolatedStudio(t, 'studio-rt-crit02-');
    const { masterSha } = seedReleaseReadyEpisode(srv, mediaDir);

    const sessRes = await httpRequest(srv.url, '/api/v31/auth/session', {
      method: 'POST',
      body: { actor_id: 'tony' },
    });
    assert.equal(sessRes.status, 200);
    const cookieInfo = extractSessionCookie(sessRes.headers['set-cookie']);
    assert.ok(cookieInfo);

    // 1. actor_type='agent', actor_id='auto-bot-01' EVEN WITH valid cookie + X-Studio-CSRF -> 403 FORGED_HUMAN_APPROVAL
    const agentAttempt = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: {
        Cookie: cookieInfo.cookiePair,
        'X-Studio-CSRF': sessRes.json.csrf_token,
      },
      body: {
        actor_type: 'agent',
        actor_id: 'auto-bot-01',
        scope: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(agentAttempt.status, 403);
    assert.equal(agentAttempt.json?.error, 'FORGED_HUMAN_APPROVAL');
    assert.equal(agentAttempt.json?.hmac_verified, false);

    // 2. Raw { actor_type: 'human', actor_id: 'tony' } WITHOUT cookie/CSRF/proof -> 403 FORGED_HUMAN_APPROVAL
    const rawHumanNoAuth = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        scope: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(rawHumanNoAuth.status, 403);
    assert.equal(rawHumanNoAuth.json?.error, 'FORGED_HUMAN_APPROVAL');
    assert.equal(rawHumanNoAuth.json?.hmac_verified, false);

    // 3. Valid cookie WITHOUT X-Studio-CSRF header -> 403 FORGED_HUMAN_APPROVAL
    const cookieNoCsrf = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: {
        Cookie: cookieInfo.cookiePair,
      },
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        scope: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(cookieNoCsrf.status, 403);
    assert.equal(cookieNoCsrf.json?.error, 'FORGED_HUMAN_APPROVAL');
    assert.equal(cookieNoCsrf.json?.hmac_verified, false);

    // 4. Positive control: valid out-of-band HMAC auth_session_proof (no cookie) -> 201 hmac_verified: true
    const oobSessId = `hs_oob_${crypto.randomBytes(6).toString('hex')}`;
    const oobMac = crypto
      .createHmac('sha256', hmacSecret)
      .update(`human_session:${oobSessId}`, 'utf8')
      .digest('hex');
    const oobRes = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        auth_session_proof: `${oobSessId}.${oobMac}`,
        scope: 'master',
        subject_type: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(oobRes.status, 201, `Expected 201 with valid out-of-band HMAC proof, got ${oobRes.status}: ${oobRes.text}`);
    assert.equal(oobRes.json?.hmac_verified, true);
  });

  test('RT-MAJ-01: SQLite approvals with policy_hash = NULL or episode_id = NULL are NEVER backfilled and fail closed in POST /api/v31/release-check (BLOCKED, release_manifest: null)', async (t) => {
    const { srv, mediaDir } = await startIsolatedStudio(t, 'studio-rt-maj01-');
    const { polLoaded, takeSha, masterSha } = seedReleaseReadyEpisode(srv, mediaDir);

    const sessRes = await httpRequest(srv.url, '/api/v31/auth/session', {
      method: 'POST',
      body: { actor_id: 'tony' },
    });
    const cookieInfo = extractSessionCookie(sessRes.headers['set-cookie']);
    const authHeaders = {
      Cookie: cookieInfo.cookiePair,
      'X-Studio-CSRF': sessRes.json.csrf_token,
    };

    const signTake = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        scope: 'take',
        subject_type: 'take',
        take_id: 'take_001',
        shot_id: 'SHOT_001',
        episode_id: 'EP01',
        subject_hash: takeSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(signTake.status, 201);

    const signMaster = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: 'tony',
        scope: 'master',
        subject_type: 'master',
        episode_id: 'EP01',
        subject_hash: masterSha,
        decision: 'APPROVED',
      },
    });
    assert.equal(signMaster.status, 201);
    const masterAprId = signMaster.json.approval.approval_id;

    // 1. Corrupt master approval policy_hash = NULL in SQLite -> BLOCKED (APPROVAL_MISSING_POLICY_HASH, release_manifest: null)
    srv.db.run('UPDATE approvals SET policy_hash = NULL WHERE approval_id = ?', [masterAprId]);
    const nullPolicyRes = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01' },
    });
    assert.equal(nullPolicyRes.status, 200);
    assert.equal(nullPolicyRes.json?.verdict, 'BLOCKED');
    assert.equal(nullPolicyRes.json?.exit_code, 4);
    assert.equal(nullPolicyRes.json?.release_manifest, null);
    assert.ok(
      (nullPolicyRes.json?.reason_codes || []).includes('APPROVAL_MISSING_POLICY_HASH'),
      `Expected APPROVAL_MISSING_POLICY_HASH, got ${JSON.stringify(nullPolicyRes.json?.reason_codes)}`
    );

    // 2. Restore policy_hash, corrupt episode_id = NULL in SQLite -> BLOCKED (APPROVAL_MISSING_EPISODE_ID, release_manifest: null)
    srv.db.run('UPDATE approvals SET policy_hash = ?, episode_id = NULL WHERE approval_id = ?', [
      polLoaded.policy_hash,
      masterAprId,
    ]);
    const nullEpRes = await httpRequest(srv.url, '/api/v31/release-check', {
      method: 'POST',
      headers: authHeaders,
      body: { episode_id: 'EP01' },
    });
    assert.equal(nullEpRes.status, 200);
    assert.equal(nullEpRes.json?.verdict, 'BLOCKED');
    assert.equal(nullEpRes.json?.exit_code, 4);
    assert.equal(nullEpRes.json?.release_manifest, null);
    assert.ok(
      (nullEpRes.json?.reason_codes || []).includes('APPROVAL_MISSING_EPISODE_ID'),
      `Expected APPROVAL_MISSING_EPISODE_ID, got ${JSON.stringify(nullEpRes.json?.reason_codes)}`
    );
  });

  test('RT-MAJ-03: Unpinned chrome-extension:// origin returns 403 CORS_ORIGIN_FORBIDDEN; pinned ID in allowedExtensionIds returns 200 OK reflecting exact origin', async (t) => {
    const extA = 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const extB = 'chrome-extension://bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

    // 1. Default server (no pinned extension IDs) -> rejects any chrome-extension:// origin with 403 CORS_ORIGIN_FORBIDDEN
    const { srv: defaultSrv } = await startIsolatedStudio(t, 'studio-rt-maj03-default-');
    const unpinnedRes = await httpRequest(defaultSrv.url, '/health', {
      headers: { Origin: extA },
    });
    assert.equal(unpinnedRes.status, 403);
    assert.equal(unpinnedRes.json?.error, 'CORS_ORIGIN_FORBIDDEN');
    assert.equal(unpinnedRes.headers['access-control-allow-origin'], undefined);

    // 2. Server with pinned allowedExtensionIds=['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']
    const { srv: pinnedSrv } = await startIsolatedStudio(t, 'studio-rt-maj03-pinned-', {
      allowedExtensionIds: ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
    });
    const allowedRes = await httpRequest(pinnedSrv.url, '/health', {
      headers: { Origin: extA },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers['access-control-allow-origin'], extA);
    assert.match(String(allowedRes.headers.vary || ''), /\bOrigin\b/i);

    // Different unpinned extension ID MUST still be rejected with 403 CORS_ORIGIN_FORBIDDEN
    const otherExtRes = await httpRequest(pinnedSrv.url, '/health', {
      headers: { Origin: extB },
    });
    assert.equal(otherExtRes.status, 403);
    assert.equal(otherExtRes.json?.error, 'CORS_ORIGIN_FORBIDDEN');
    assert.equal(otherExtRes.headers['access-control-allow-origin'], undefined);
  });
});

// ============================================================================
// 8. V3.4 Durable SQLite Pipeline Orchestrator API & Downloader Status
// ============================================================================
describe('V3.4 Studio Control Room — Durable Pipeline Orchestrator API & Downloader Status', () => {
  const V34_SAMPLE_STORY = [
    '# Chapter 1: Before Dawn',
    '',
    'Minh waited on the wooden pier before dawn while coastal fog concealed the patrol boat.',
    'Linh arrived carrying the brass compass her grandfather hid inside the lighthouse ledger.',
    '',
    '# Chapter 2: Sunrise at the Docks',
    '',
    'At noon, Captain Tran inspected the docks, unaware that the compass had already changed hands at sunrise.',
  ].join('\n');

  async function acquireCsrfHeaders(baseUrl, extraHeaders = {}) {
    const sessRes = await httpRequest(baseUrl, '/api/v31/auth/session', { headers: extraHeaders });
    assert.equal(sessRes.status, 200, `Expected 200 from /api/v31/auth/session, got ${sessRes.status}`);
    const cookieInfo = extractSessionCookie(sessRes.headers['set-cookie']);
    assert.ok(cookieInfo, 'Expected studio_human_session cookie');
    assert.ok(sessRes.json?.csrf_token, 'Expected csrf_token');
    return {
      headers: {
        Cookie: cookieInfo.cookiePair,
        'X-Studio-CSRF': sessRes.json.csrf_token,
      },
      session: sessRes.json,
    };
  }

  test('V34-PIPE-01: POST /api/v31/pipelines/start auto_run stops at AWAITING_HUMAN_PIN (4 SUCCEEDED), blocks bypass/policy overrides (403) & idempotency mismatch (409), signs screenplay Human Pin (201) -> resume+run reaches COMPLETED with 0 re-runs', async (t) => {
    const { srv } = await startIsolatedStudio(t, 'studio-v34-pipe01-');
    const { headers: authHeaders, session } = await acquireCsrfHeaders(srv.url);

    // Verify View #6 (#view-pipelines) is present in served HTML
    const htmlRes = await httpRequest(srv.url, '/');
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.text.includes('id="view-pipelines"'), 'Expected #view-pipelines in served index.html');

    const baseInput = {
      title: 'Lantern Harbor V34',
      rights_status: 'APPROVED_ORIGINAL',
      fidelity_mode: 'BALANCED',
      text: V34_SAMPLE_STORY,
    };

    // 1. Start novel_to_film_offline with auto_run: true -> pauses at AWAITING_HUMAN_PIN with 4 SUCCEEDED stages
    const startRes = await httpRequest(srv.url, '/api/v31/pipelines/start', {
      method: 'POST',
      headers: authHeaders,
      body: {
        project_id: 'proj_v34_api',
        episode_id: 'EP_V34_01',
        pipeline_type: 'novel_to_film_offline',
        idempotency_key: 'studio_v34_idem_01',
        input: baseInput,
        auto_run: true,
      },
    });
    assert.equal(startRes.status, 201, `Expected 201 on pipeline start, got ${startRes.status}: ${startRes.text}`);
    assert.equal(startRes.json?.ok, true);
    assert.equal(startRes.json?.run?.status, 'AWAITING_HUMAN_PIN');
    const succeededBeforePin = (startRes.json?.steps || []).filter((s) => s.status === 'SUCCEEDED');
    assert.equal(succeededBeforePin.length, 4, 'Expected 4 SUCCEEDED stages before HUMAN_PIN_GATE');
    const runId = startRes.json.run.run_id;

    // 2. Anti-bypass & policy override attempts MUST fail closed with 403
    for (const badBody of [
      { project_id: 'proj_v34_api', episode_id: 'EP_BAD1', pipeline_type: 'novel_to_film_offline', autoApprove: true, input: baseInput },
      { project_id: 'proj_v34_api', episode_id: 'EP_BAD2', pipeline_type: 'novel_to_film_offline', input: { ...baseInput, skipHumanPin: true } },
      { project_id: 'proj_v34_api', episode_id: 'EP_BAD3', pipeline_type: 'novel_to_film_offline', input: { ...baseInput, verifyArtifacts: false } },
      { project_id: 'proj_v34_api', episode_id: 'EP_BAD4', pipeline_type: 'novel_to_film_offline', policy: { required_checks: [] }, input: baseInput },
    ]) {
      const badRes = await httpRequest(srv.url, '/api/v31/pipelines/start', {
        method: 'POST',
        headers: authHeaders,
        body: badBody,
      });
      assert.equal(badRes.status, 403, `Expected 403 for forbidden override ${JSON.stringify(badBody)}, got ${badRes.status}`);
    }

    // 3. Same idempotency_key with different input MUST return 409 IDEMPOTENCY_CONFLICT
    const conflictRes = await httpRequest(srv.url, '/api/v31/pipelines/start', {
      method: 'POST',
      headers: authHeaders,
      body: {
        project_id: 'proj_v34_api',
        episode_id: 'EP_V34_01',
        pipeline_type: 'novel_to_film_offline',
        idempotency_key: 'studio_v34_idem_01',
        input: { ...baseInput, title: 'Different Title Conflict' },
      },
    });
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.json?.code, 'IDEMPOTENCY_CONFLICT');

    // 4. Sign Human Pin for screenplay via hardened POST /api/v31/review/approvals (cookie + X-Studio-CSRF)
    const pinStep = startRes.json.steps.find((s) => s.stage_name === 'HUMAN_PIN_GATE');
    const awaitingSubj = pinStep?.output?.awaiting_subjects?.[0];
    assert.ok(awaitingSubj?.subject_hash, 'Expected awaiting screenplay subject_hash');

    const signRes = await httpRequest(srv.url, '/api/v31/review/approvals', {
      method: 'POST',
      headers: authHeaders,
      body: {
        actor_type: 'human',
        actor_id: session.actor_id || 'tony',
        session_id: session.session_id,
        scope: 'screenplay',
        subject_type: 'screenplay',
        subject_id: awaitingSubj.subject_id || 'EP_V34_01',
        episode_id: 'EP_V34_01',
        subject_hash: awaitingSubj.subject_hash,
        decision: 'APPROVED',
        reason: 'V34 Studio API Human Pin approval',
      },
    });
    assert.equal(signRes.status, 201, `Expected 201 signing screenplay Human Pin, got ${signRes.status}: ${signRes.text}`);
    assert.equal(signRes.json?.ok, true);
    assert.equal(signRes.json?.hmac_verified, true);

    // 5. Resume + Run -> MUST reach COMPLETED with 0 re-runs of the 4 prior steps
    const resumeRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(runId)}/resume`, {
      method: 'POST',
      headers: authHeaders,
      body: { reason: 'human_pin_signed' },
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.json?.run?.status, 'QUEUED');

    const finishRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(runId)}/run`, {
      method: 'POST',
      headers: authHeaders,
      body: {},
    });
    assert.equal(finishRes.status, 200, `Expected 200 finishing pipeline, got ${finishRes.status}: ${finishRes.text}`);
    assert.equal(finishRes.json?.run?.status, 'COMPLETED');
    assert.deepEqual(finishRes.json?.executed_stages, ['HUMAN_PIN_GATE', 'RELEASE_FINALIZE']);
    for (const priorStage of ['SOURCE_IMPORT', 'STORY_ANALYZE', 'ADAPTATION_PLAN', 'SCREENPLAY_COMPILE']) {
      const st = finishRes.json.steps.find((s) => s.stage_name === priorStage);
      assert.equal(st.status, 'SUCCEEDED');
      assert.equal(st.attempt_count, 1, `${priorStage} MUST NOT re-execute after Human Pin resume`);
    }
  });

  test('V34-PIPE-02: STUDIO_AUTH_TOKEN blocks unauthenticated /api/v31/pipelines/start (401); step/pause/retry/cancel/recover, list/detail & /api/v31/tools/downloader/status (200 ok:true offline-safe) all pass', async (t) => {
    // 1. Auth token protection on /api/v31/pipelines/start -> 401 without token
    const authToken = `v34-pipe-token-${crypto.randomBytes(10).toString('hex')}`;
    const { srv: lockedSrv } = await startIsolatedStudio(t, 'studio-v34-locked-', { authToken });
    const unauthStart = await httpRequest(lockedSrv.url, '/api/v31/pipelines/start', {
      method: 'POST',
      body: {
        project_id: 'proj_locked',
        episode_id: 'EP_LOCKED',
        pipeline_type: 'novel_to_film_offline',
        input: { title: 'Locked', rights_status: 'APPROVED_ORIGINAL', text: V34_SAMPLE_STORY },
      },
    });
    assert.equal(unauthStart.status, 401);
    assert.equal(unauthStart.json?.error, 'UNAUTHORIZED');

    // 2. Full operational endpoints on default isolated loopback studio
    const { srv } = await startIsolatedStudio(t, 'studio-v34-ops-');
    const { headers: authHeaders } = await acquireCsrfHeaders(srv.url);

    // Start without auto_run (QUEUED) -> step -> pause -> resume -> cancel
    const sRes = await httpRequest(srv.url, '/api/v31/pipelines/start', {
      method: 'POST',
      headers: authHeaders,
      body: {
        project_id: 'proj_v34_ops',
        episode_id: 'EP_OPS_01',
        pipeline_type: 'novel_to_film_offline',
        input: { title: 'Ops Lifecycle', rights_status: 'APPROVED_ORIGINAL', text: V34_SAMPLE_STORY },
        auto_run: false,
      },
    });
    assert.equal(sRes.status, 201);
    const runId = sRes.json.run.run_id;

    // GET /api/v31/pipelines & GET /api/v31/pipelines/:runId
    const listRes = await httpRequest(srv.url, '/api/v31/pipelines?project_id=proj_v34_ops');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json?.ok, true);
    assert.ok((listRes.json?.runs || []).some((r) => r.run_id === runId));
    assert.ok(listRes.json?.presets?.novel_to_film_offline);

    const detailRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(runId)}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.json?.ok, true);
    assert.equal(detailRes.json?.run?.run_id, runId);
    assert.equal(detailRes.json?.steps?.length, 6);

    // Step +1 (SOURCE_IMPORT -> SUCCEEDED)
    const stepRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(runId)}/step`, {
      method: 'POST',
      headers: authHeaders,
      body: {},
    });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.json?.stage_name, 'SOURCE_IMPORT');
    assert.equal(stepRes.json?.step_status, 'SUCCEEDED');

    // Pause -> PAUSED
    const pauseRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(runId)}/pause`, {
      method: 'POST',
      headers: authHeaders,
      body: { reason: 'api_pause_test' },
    });
    assert.equal(pauseRes.status, 200);
    assert.equal(pauseRes.json?.run?.status, 'PAUSED');

    // Cancel -> CANCELLED
    const cancelRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(runId)}/cancel`, {
      method: 'POST',
      headers: authHeaders,
      body: { reason: 'api_cancel_test' },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json?.run?.status, 'CANCELLED');

    // Blocked run -> POST /retry re-queues blocked step cleanly
    const blkStart = await httpRequest(srv.url, '/api/v31/pipelines/start', {
      method: 'POST',
      headers: authHeaders,
      body: {
        project_id: 'proj_v34_ops',
        episode_id: 'EP_OPS_BLK',
        pipeline_type: 'novel_to_film_offline',
        input: { title: 'Blocked Rights', rights_status: 'UNKNOWN', text: V34_SAMPLE_STORY },
        auto_run: true,
      },
    });
    assert.equal(blkStart.status, 201);
    assert.equal(blkStart.json?.run?.status, 'BLOCKED');
    const blkRunId = blkStart.json.run.run_id;

    const retryRes = await httpRequest(srv.url, `/api/v31/pipelines/${encodeURIComponent(blkRunId)}/retry`, {
      method: 'POST',
      headers: authHeaders,
      body: { stage_name: 'SOURCE_IMPORT', reason: 'api_retry_test' },
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.json?.ok, true);
    assert.equal(retryRes.json?.retried_stage, 'SOURCE_IMPORT');
    assert.equal(retryRes.json?.run?.status, 'QUEUED');

    // Simulate crashed RUNNING row directly in SQLite -> POST /api/v31/pipelines/recover recovers it
    srv.db.run(`UPDATE pipeline_runs SET status = 'RUNNING' WHERE run_id = ?`, [blkRunId]);
    srv.db.run(`UPDATE pipeline_steps SET status = 'RUNNING' WHERE run_id = ? AND stage_name = 'SOURCE_IMPORT'`, [blkRunId]);
    const recRes = await httpRequest(srv.url, '/api/v31/pipelines/recover', {
      method: 'POST',
      headers: authHeaders,
      body: { target_status: 'PAUSED' },
    });
    assert.equal(recRes.status, 200);
    assert.equal(recRes.json?.ok, true);
    assert.equal(recRes.json?.recovered_count, 1);

    // GET /api/v31/tools/downloader/status -> ALWAYS 200 ok: true (offline/CI-safe, never assumes port 3080 open)
    const dlRes = await httpRequest(srv.url, '/api/v31/tools/downloader/status');
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.json?.ok, true);
    assert.equal(typeof dlRes.json?.installed, 'boolean');
    assert.equal(typeof dlRes.json?.running, 'boolean');
    assert.equal(typeof dlRes.json?.url, 'string');
  });

  test('V34-REDTEAM-STUDIO: Locks V34-CRIT-01 (HTTP sandbox & ID traversal -> 403 PIPELINE_PATH_FORBIDDEN), V34-MAJ-02 (protected V3.4 GETs -> 401 without token, 200 with Bearer or token_authenticated cookie), and V34-MIN-01 (string bypass flags -> 403)', async (t) => {
    // 1. V34-CRIT-01 HTTP Sandbox + V34-MIN-01 String Flags on isolated studio server
    const { srv, outsideDir } = await startIsolatedStudio(t, 'studio-v34-redteam-sb-');
    const { headers: authHeaders } = await acquireCsrfHeaders(srv.url);

    const outsideSecret = path.join(outsideDir, 'secret_novel.txt');
    fs.writeFileSync(outsideSecret, '# Secret\nShould never be read via HTTP pipeline sandbox.\n', 'utf8');
    const escapedOutDir = path.join(outsideDir, 'escaped_out_dir');

    const baseNovelInput = {
      title: 'Sandbox Probe',
      rights_status: 'APPROVED_ORIGINAL',
      text: V34_SAMPLE_STORY,
    };

    const crit01Payloads = [
      {
        label: 'sourceFilePath outside sandbox',
        body: {
          project_id: 'proj_rt_sb',
          episode_id: 'EP_RT_01',
          pipeline_type: 'novel_to_film_offline',
          input: { title: 'Escape', rights_status: 'APPROVED_ORIGINAL', sourceFilePath: outsideSecret },
        },
      },
      {
        label: 'filePath traversal ../../../AGENTS.md',
        body: {
          project_id: 'proj_rt_sb',
          episode_id: 'EP_RT_02',
          pipeline_type: 'novel_to_film_offline',
          input: { title: 'Escape', rights_status: 'APPROVED_ORIGINAL', filePath: '../../../AGENTS.md' },
        },
      },
      {
        label: 'projectDir outside root',
        body: {
          project_id: 'proj_rt_sb',
          episode_id: 'EP_RT_03',
          pipeline_type: 'episode_postprod_qa',
          input: { projectDir: outsideDir },
        },
      },
      {
        label: 'outputDir outside root',
        body: {
          project_id: 'proj_rt_sb',
          episode_id: 'EP_RT_04',
          pipeline_type: 'novel_to_film_offline',
          input: { ...baseNovelInput, outputDir: escapedOutDir },
        },
      },
      {
        label: 'workDir traversal ../../escape',
        body: {
          project_id: 'proj_rt_sb',
          episode_id: 'EP_RT_05',
          pipeline_type: 'novel_to_film_offline',
          input: { ...baseNovelInput, workDir: '../../escape' },
        },
      },
      {
        label: 'run_id traversal ..\\escape',
        body: {
          run_id: '..\\escape',
          project_id: 'proj_rt_sb',
          episode_id: 'EP_RT_06',
          pipeline_type: 'novel_to_film_offline',
          input: baseNovelInput,
        },
      },
    ];

    for (const tc of crit01Payloads) {
      const res = await httpRequest(srv.url, '/api/v31/pipelines/start', {
        method: 'POST',
        headers: authHeaders,
        body: tc.body,
      });
      assert.equal(res.status, 403, `V34-CRIT-01 (${tc.label}) MUST return 403, got ${res.status}: ${res.text}`);
      assert.equal(
        res.json?.code || res.json?.error,
        'PIPELINE_PATH_FORBIDDEN',
        `V34-CRIT-01 (${tc.label}) expected PIPELINE_PATH_FORBIDDEN, got ${res.text}`
      );
    }
    assert.equal(fs.existsSync(escapedOutDir), false, 'escapedOutDir MUST NOT be created on disk');

    // V34-MIN-01 HTTP String Flags -> 403
    for (const badInput of [
      { ...baseNovelInput, autoApprove: 'true' },
      { ...baseNovelInput, verifyArtifacts: 'false' },
    ]) {
      const res = await httpRequest(srv.url, '/api/v31/pipelines/start', {
        method: 'POST',
        headers: authHeaders,
        body: {
          project_id: 'proj_rt_min01',
          episode_id: 'EP_MIN01',
          pipeline_type: 'novel_to_film_offline',
          input: badInput,
        },
      });
      assert.equal(res.status, 403, `V34-MIN-01 expected 403 for ${JSON.stringify(badInput)}, got ${res.status}`);
    }

    // 2. V34-MAJ-02 Protected GETs when authToken is enabled
    const authToken = `v34-maj02-token-${crypto.randomBytes(12).toString('hex')}`;
    const { srv: lockedSrv } = await startIsolatedStudio(t, 'studio-v34-redteam-maj02-', { authToken });
    const bearerHeaders = { Authorization: `Bearer ${authToken}` };

    // Mint token_authenticated cookie + CSRF and create one real run so :runId exists
    const { headers: tokenCookieCsrf } = await acquireCsrfHeaders(lockedSrv.url, bearerHeaders);
    const createdRun = await httpRequest(lockedSrv.url, '/api/v31/pipelines/start', {
      method: 'POST',
      headers: tokenCookieCsrf,
      body: {
        project_id: 'proj_maj02',
        episode_id: 'EP_MAJ02',
        pipeline_type: 'novel_to_film_offline',
        input: baseNovelInput,
        auto_run: false,
      },
    });
    assert.equal(createdRun.status, 201);
    const runId = createdRun.json.run.run_id;

    const protectedGetPaths = [
      '/api/v31/pipelines',
      `/api/v31/pipelines/${encodeURIComponent(runId)}`,
      '/api/v31/tools/downloader/status',
    ];

    for (const gp of protectedGetPaths) {
      // Unauthenticated -> 401 UNAUTHORIZED
      const unauthRes = await httpRequest(lockedSrv.url, gp);
      assert.equal(unauthRes.status, 401, `Expected 401 without token on GET ${gp}, got ${unauthRes.status}`);
      assert.equal(unauthRes.json?.error || unauthRes.json?.code, 'UNAUTHORIZED');

      // With Bearer token -> 200 OK
      const bearerRes = await httpRequest(lockedSrv.url, gp, { headers: bearerHeaders });
      assert.equal(bearerRes.status, 200, `Expected 200 with Bearer token on GET ${gp}, got ${bearerRes.status}`);
      assert.equal(bearerRes.json?.ok, true);

      // With token_authenticated cookie -> 200 OK
      const cookieRes = await httpRequest(lockedSrv.url, gp, {
        headers: { Cookie: tokenCookieCsrf.Cookie },
      });
      assert.equal(cookieRes.status, 200, `Expected 200 with token_authenticated cookie on GET ${gp}, got ${cookieRes.status}`);
      assert.equal(cookieRes.json?.ok, true);
    }
  });
});
