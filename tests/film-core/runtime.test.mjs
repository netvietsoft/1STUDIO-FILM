/**
 * 1STUDIO-FILM V3.1 Independent QA & Regression Suite — Runtime, Bridge, MCPB & Extension
 * Coverage: RT-01 .. RT-14 (14 explicit acceptance cases)
 *
 * Pure Node.js v20 built-ins ONLY — ZERO external npm dependencies, ZERO paid generation,
 * ZERO live Chrome Flow calls. All SQLite/temp artifacts live in os.tmpdir() and are removed in after()/finally.
 */

import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import net from 'node:net';
import http from 'node:http';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..', '..');

const RUNTIME_DIR = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'runtime');
const MIGRATIONS_DIR = path.join(STUDIO_ROOT, 'TOOLS', 'film-core', 'migrations');
const CANONICAL_BRIDGE = path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'bridge', 'flow-bridge.js');
const MCPB_BRIDGE = path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'bridge', 'mcpb', 'server', 'flow-bridge.js');
const BUILD_MCPB_SCRIPT = path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'bridge', 'scripts', 'build-mcpb.cjs');
const EXTENSION_BG_PATH = path.join(STUDIO_ROOT, 'TOOLS', 'ExtentionVideo', 'extension', 'background.js');
const DUAL_TURBO_SCRIPT = path.join(STUDIO_ROOT, 'TOOLS', 'run-dual-turbo.mjs');
const EP01_PROJECT_DIR = path.join(STUDIO_ROOT, 'PROJECTS', 'bruno-ep01-full-3min');
const EP01_SCENES_FILE = path.join(EP01_PROJECT_DIR, 'v2_master', 'scenes_ep01_v2_25shots.json');

const { FilmCoreDb, StorageUnavailableError, ERROR_CODES } = require(path.join(RUNTIME_DIR, 'db.cjs'));
const { AccountPolicyService } = require(path.join(RUNTIME_DIR, 'account-policy.cjs'));
const { AssetService } = require(path.join(RUNTIME_DIR, 'asset-service.cjs'));
const { CommandService } = require(path.join(RUNTIME_DIR, 'command-service.cjs'));
const { JobService } = require(path.join(RUNTIME_DIR, 'job-service.cjs'));
const { ReconcileService } = require(path.join(RUNTIME_DIR, 'reconcile.cjs'));
import { validateV31Contract } from '../../TOOLS/film-core/contracts/index.mjs';
import { CostLedgerService } from '../../TOOLS/film-core/finance/cost-ledger.mjs';

const tempDirsToClean = [];
const spawnedChildren = [];

function makeTempDir(prefix = 'film-core-rt-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirsToClean.push(dir);
  return dir;
}

async function rmDirSafe(dirPath) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      fs.rmSync(dirPath, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 80));
    }
  }
}

async function killChildAndWait(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try { child.kill(); } catch { resolve(); }
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
  });
}

function httpRequestJson(port, method, urlPath, { body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      { hostname: '127.0.0.1', port, path: urlPath, method, headers: reqHeaders },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk.toString('utf8'); });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch { /* non-json */ }
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function spawnBridgeServer(scriptPath, { port, dbPath, corpusPath, token = '', projectsRoot = null } = {}) {
  const env = {
    ...process.env,
    FLOW_BRIDGE_PORT: String(port),
    FILM_CORE_DB_PATH: dbPath,
    FLOW_CORPUS_PATH: corpusPath,
    FLOW_BRIDGE_TOKEN: token,
  };
  if (projectsRoot) env.FLOW_PROJECTS_ROOT = projectsRoot;

  const child = spawn(process.execPath, [scriptPath], {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  spawnedChildren.push(child);

  let stderrBuf = '';
  let listeningReady = false;
  child.stderr.on('data', (d) => {
    stderrBuf += d.toString('utf8');
    if (stderrBuf.includes('HTTP V3.1')) listeningReady = true;
  });

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Bridge exited prematurely (code ${child.exitCode}): ${stderrBuf}`);
    }
    if (listeningReady) {
      return { child, stderr: () => stderrBuf };
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  await killChildAndWait(child);
  throw new Error(`Timed out waiting for bridge on port ${port}: ${stderrBuf}`);
}

function sendMcpRpc(child, rpcMsg, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      child.stdout.off('data', onData);
      reject(new Error(`MCP JSON-RPC timeout waiting for id=${rpcMsg.id}`));
    }, timeoutMs);

    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.id === rpcMsg.id) {
            clearTimeout(timer);
            child.stdout.off('data', onData);
            resolve(parsed);
            return;
          }
        } catch {
          // ignore non-json
        }
      }
    };
    child.stdout.on('data', onData);
    child.stdin.write(JSON.stringify(rpcMsg) + '\n');
  });
}

function createRuntimeFixture() {
  const dir = makeTempDir('film-core-rt-db-');
  const dbPath = path.join(dir, 'runtime.sqlite');
  const db = FilmCoreDb.open({ dbPath, migrationsDir: MIGRATIONS_DIR });
  const accountPolicy = new AccountPolicyService(db);
  const assetService = new AssetService(db);
  const commandService = new CommandService(db);
  const jobService = new JobService(db, accountPolicy, assetService);
  const reconcileService = new ReconcileService(db, jobService);
  return { dir, dbPath, db, accountPolicy, assetService, commandService, jobService, reconcileService };
}

function makeValidTestPngBuffer(width = 8, height = 8, fillByte = 0x42) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const pngCrc = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const mkChunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(pngCrc(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const stride = 1 + width * 3;
  const rawScanlines = Buffer.alloc(height * stride, fillByte);
  for (let y = 0; y < height; y += 1) rawScanlines[y * stride] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    mkChunk('IHDR', ihdr),
    mkChunk('IDAT', zlib.deflateSync(rawScanlines)),
    mkChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Loads the REAL `TOOLS/ExtentionVideo/extension/background.js` into an isolated Node vm.Context
 * with deterministic mock `chrome.*` APIs (ZERO live Chrome / ZERO network side effects).
 */
function loadBackgroundVm({
  initialTabs = [],
  initialStorage = {},
  fetchImpl = null,
  uploadScenario = null,
  sendMessageImpl = null,
  onDebuggerCommand = null,
  executeScriptImpl = null,
} = {}) {
  const storage = { ...initialStorage };
  const tabs = initialTabs.map((t) => ({ ...t }));
  let nextTabId = Math.max(100, ...tabs.map((t) => t.id || 0)) + 1;
  const createdTabs = [];
  const debuggerAttachCalls = [];
  const debuggerCommands = [];
  const setFileInputCalls = [];
  const alarms = new Map();

  const state = {
    tabs,
    storage,
    createdTabs,
    debuggerAttachCalls,
    debuggerCommands,
    setFileInputCalls,
    alarms,
  };

  const tabUpdateListeners = new Set();

  const chromeMock = {
    runtime: {
      lastError: null,
      getManifest: () => ({ version: '3.1.0-test' }),
      sendMessage: async () => ({}),
      onStartup: { addListener: () => {} },
      onInstalled: { addListener: () => {} },
      onMessage: { addListener: () => {} },
      reload: () => {},
    },
    storage: {
      local: {
        get: async (keys) => {
          if (typeof keys === 'string') return { [keys]: storage[keys] };
          if (Array.isArray(keys)) {
            const out = {};
            for (const k of keys) out[k] = storage[k];
            return out;
          }
          return { ...storage };
        },
        set: async (obj) => {
          Object.assign(storage, obj);
        },
        remove: async (key) => {
          delete storage[key];
        },
      },
    },
    alarms: {
      create: async (name, info) => { alarms.set(name, info); },
      clear: async (name) => { alarms.delete(name); },
      get: async (name) => alarms.get(name) || null,
      onAlarm: { addListener: () => {} },
    },
    action: {
      setBadgeBackgroundColor: async () => {},
      setBadgeText: async () => {},
    },
    windows: {
      update: async () => ({}),
    },
    tabs: {
      query: async () => tabs.map((t) => ({ ...t })),
      get: async (id) => {
        const found = tabs.find((t) => t.id === id);
        if (!found) throw new Error(`No tab with id: ${id}`);
        return { ...found };
      },
      create: async (opts) => {
        const tab = {
          id: nextTabId++,
          url: opts.url,
          status: 'complete',
          active: !!opts.active,
          windowId: opts.windowId || 1,
        };
        tabs.push(tab);
        createdTabs.push({ ...tab });
        return { ...tab };
      },
      update: async (id, patch) => {
        const found = tabs.find((t) => t.id === id);
        if (found) Object.assign(found, patch);
        return found ? { ...found } : null;
      },
      remove: async (id) => {
        const idx = tabs.findIndex((t) => t.id === id);
        if (idx !== -1) tabs.splice(idx, 1);
      },
      reload: async () => {},
      sendMessage: async (tabId, msg) => {
        if (typeof sendMessageImpl === 'function') {
          return sendMessageImpl(tabId, msg);
        }
        if (msg && msg.action === 'closeAddPopoverIfOpen') return { ok: true };
        return { ok: true };
      },
      onUpdated: {
        addListener: (fn) => tabUpdateListeners.add(fn),
        removeListener: (fn) => tabUpdateListeners.delete(fn),
      },
    },
    debugger: {
      attach: (target, _ver, cb) => {
        debuggerAttachCalls.push(target.tabId);
        cb();
      },
      detach: (_target, cb) => cb(),
      sendCommand: (_target, method, params, cb) => {
        debuggerCommands.push({ method, params: params || {} });
        if (typeof onDebuggerCommand === 'function') {
          onDebuggerCommand(method, params || {});
        }
        if (method === 'DOM.enable') return cb({});
        if (method === 'DOM.getDocument') return cb({ root: { nodeId: 1 } });
        if (method === 'DOM.querySelector') return cb({ nodeId: 42 });
        if (method === 'DOM.setFileInputFiles') {
          setFileInputCalls.push([...(params.files || [])]);
          if (uploadScenario && typeof uploadScenario.onSetFileInputFiles === 'function') {
            uploadScenario.onSetFileInputFiles(params.files || []);
          }
          return cb({});
        }
        cb({});
      },
      onEvent: {
        addListener: () => {},
        removeListener: () => {},
      },
    },
    scripting: {
      executeScript: async (details) => {
        if (typeof executeScriptImpl === 'function') {
          const custom = await executeScriptImpl(details);
          if (custom !== undefined) return custom;
        }
        const { func } = details || {};
        const src = String(func || '');
        if (src.includes('readyTexts') && src.includes('uploadingTexts')) {
          const snap = uploadScenario && typeof uploadScenario.scanSnapshot === 'function'
            ? uploadScenario.scanSnapshot()
            : { readyTexts: [], uploadingTexts: [], failedTexts: [] };
          return [{ result: snap }];
        }
        if (src.includes('data-1studio-caught') && src.includes('isMultiple')) {
          const trap = uploadScenario && typeof uploadScenario.trapResult === 'function'
            ? uploadScenario.trapResult()
            : { ok: true, isMultiple: false };
          return [{ result: trap }];
        }
        if (src.includes('clickedAgree')) {
          return [{ result: { clickedAgree: false } }];
        }
        return [{ result: null }];
      },
    },
  };

  const defaultFetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  const bgSource = fs.readFileSync(EXTENSION_BG_PATH, 'utf8');
  const wrappedSource = `${bgSource}
;globalThis.__bgExports = {
  extractFlowProjectIdFromUrl,
  isFlowUrl,
  buildFlowProjectUrl,
  normalizeProviderProjectId,
  matchesUploadedOptionText,
  isTabAlive,
  verifyTabMatchesProject,
  findOrOpenFlowTab,
  preuploadAssetsBatch,
  attachFilesViaChooser,
  trustedFill,
  withUiLock,
  pullFromBridge,
  processNext,
  checkAccountHold,
  replaceQueue,
  getQueue,
  handlers
};`;

  const sandbox = {
    chrome: chromeMock,
    fetch: fetchImpl || defaultFetch,
    URL,
    crypto: { randomUUID: () => crypto.randomUUID() },
    console: { log: () => {}, warn: () => {}, error: () => {} },
    // Cap long UI sleeps inside isolated VM tests so preupload/tab waits run fast and deterministically
    setTimeout: (fn, ms, ...args) => setTimeout(fn, Math.min(Number(ms) || 0, 15), ...args),
    clearTimeout,
    Date,
    Promise,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Math,
    Error,
    encodeURIComponent,
    decodeURIComponent,
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(wrappedSource, ctx, { filename: 'background.js' });
  return { exports: sandbox.__bgExports, state };
}

after(async () => {
  for (const child of spawnedChildren) {
    await killChildAndWait(child);
  }
  for (const dir of tempDirsToClean) {
    await rmDirSafe(dir);
  }
});

describe('V3.1 Runtime, Bridge, MCPB & Extension Suite (RT-01 .. RT-14)', () => {
  test('RT-01: Project/tab URL exact extraction & strict isolation in background.js VM harness (live Chrome Flow: LIVE_NOT_RUN)', async () => {
    // 1. Isolated VM harness on real background.js with Tab 1 = proj-B, Tab 2 = proj-A
    const vmRun = loadBackgroundVm({
      initialTabs: [
        { id: 101, url: 'https://flow.google.com/project/proj-B', status: 'complete', active: true, windowId: 1 },
        { id: 102, url: 'https://labs.google/fx/vi/tools/flow/project/proj-A/edit?x=1', status: 'complete', active: false, windowId: 1 },
      ],
    });
    const bg = vmRun.exports;

    // Exact URL parsing (no substring .includes() collisions, rejects non-Flow origins)
    assert.equal(bg.extractFlowProjectIdFromUrl('https://flow.google.com/project/proj-A?tab=1'), 'proj-A');
    assert.equal(bg.extractFlowProjectIdFromUrl('https://labs.google/fx/vi/tools/flow/project/proj-B/edit'), 'proj-B');
    assert.equal(bg.extractFlowProjectIdFromUrl('https://evil.example.com/project/proj-A'), null);
    assert.notEqual(bg.extractFlowProjectIdFromUrl('https://flow.google.com/project/proj-A-extra'), 'proj-A');

    // Never routes proj-A to Tab 1 (proj-B); selects exact Tab 2
    const foundA = await bg.findOrOpenFlowTab('proj-A');
    assert.equal(foundA, 102);

    // Unknown project NEVER falls back to first Flow tab (Tab 1); opens exact new project URL
    const foundUnknown = await bg.findOrOpenFlowTab('proj-UNKNOWN-99');
    assert.notEqual(foundUnknown, 101);
    assert.notEqual(foundUnknown, 102);
    assert.equal(vmRun.state.createdTabs.length, 1);
    assert.equal(vmRun.state.createdTabs[0].url, 'https://flow.google.com/project/proj-UNKNOWN-99');

    // verifyTabMatchesProject & trustedFill fail closed with PROJECT_CONTEXT_MISMATCH
    const mismatch = await bg.verifyTabMatchesProject(101, 'proj-A');
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.code, 'PROJECT_CONTEXT_MISMATCH');
    assert.equal(mismatch.expectedProjectId, 'proj-A');
    assert.equal(mismatch.actualProjectId, 'proj-B');

    const fillBlocked = await bg.trustedFill(101, 'Test prompt no background music', {
      expectedProjectId: 'proj-A',
      accountId: 'acct_1',
    });
    assert.equal(fillBlocked.submitted, false);
    assert.equal(fillBlocked.code, 'PROJECT_CONTEXT_MISMATCH');
    assert.equal(vmRun.state.debuggerAttachCalls.length, 0, 'Must abort before attaching debugger to wrong tab');

    // Closing Tab 2 between shots reopens ONLY proj-A (never routes to Tab 1)
    const idx2 = vmRun.state.tabs.findIndex((t) => t.id === 102);
    vmRun.state.tabs.splice(idx2, 1);
    assert.equal(await bg.isTabAlive(102, 'proj-A'), false);
    const reopenedA = await bg.findOrOpenFlowTab('proj-A');
    assert.notEqual(reopenedA, 101);
    const reopenedTab = vmRun.state.tabs.find((t) => t.id === reopenedA);
    assert.equal(bg.extractFlowProjectIdFromUrl(reopenedTab.url), 'proj-A');

    // 2. Runtime JobService submit grant also rejects wrong project context
    const fx = createRuntimeFixture();
    const jobRes = fx.jobService.createJob({
      project_id: 'internal_ep01',
      provider_project_id: 'proj-A',
      account_id: 'acct_rt01',
      shot_id: 'SHOT_001',
      prompt: 'Bruno walks in garden, no background music',
      idempotency_key: 'rt01_job_001',
    });
    assert.equal(jobRes.ok, true);
    const lease = fx.jobService.claimLease({ job_id: jobRes.job.job_id, profile_id: 'prof_1' });
    assert.equal(lease.ok, true);
    const grantWrong = fx.jobService.requestSubmitGrant({
      job_id: jobRes.job.job_id,
      profile_id: 'prof_1',
      lease_epoch: lease.lease_epoch,
      project_id: 'internal_ep01',
      provider_project_id: 'proj-B',
    });
    assert.equal(grantWrong.ok, false);
    assert.equal(grantWrong.code, ERROR_CODES.PROJECT_CONTEXT_MISMATCH);
  });

  test('RT-02: Shared account hold across 2 profiles blocks admission, lease & live HTTP /push with 429 ACCOUNT_HELD', async () => {
    const fx = createRuntimeFixture();
    const now = Date.parse('2026-12-06T10:00:00Z');
    fx.accountPolicy.upsertAccount({ account_id: 'acct_shared', max_concurrency: 2, min_spacing_sec: 0, now });

    // Profile 1 trips hold on shared account_id
    const holdRes = fx.accountPolicy.setHold({
      account_id: 'acct_shared',
      reason: 'UNUSUAL_ACTIVITY_PROFILE_1',
      duration_sec: 1800,
      actor: 'prof_1',
      now,
    });
    assert.equal(holdRes.ok, true);

    // Profile 2 admission & lease claim are immediately blocked
    const adm2 = fx.accountPolicy.checkAdmission({ account_id: 'acct_shared', profile_id: 'prof_2', now });
    assert.equal(adm2.ok, false);
    assert.equal(adm2.status, 429);
    assert.equal(adm2.code, ERROR_CODES.ACCOUNT_HELD);

    const job2 = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_p2',
      account_id: 'acct_shared',
      shot_id: 'SHOT_002',
      prompt: 'Pips run across grass, no background music',
      idempotency_key: 'rt02_job_p2',
      now,
    });
    assert.equal(job2.ok, true);
    const claim2 = fx.jobService.claimLease({ job_id: job2.job.job_id, profile_id: 'prof_2', now });
    assert.equal(claim2.ok, false);
    assert.equal(claim2.code, ERROR_CODES.ACCOUNT_HELD);

    // Live ephemeral flow-bridge.js HTTP /push & /command start/retry_errors enforce 429 ACCOUNT_HELD
    const bridgeDir = makeTempDir('film-core-rt02-bridge-');
    const port = await getFreePort();
    const bridge = await spawnBridgeServer(CANONICAL_BRIDGE, {
      port,
      dbPath: path.join(bridgeDir, 'runtime.sqlite'),
      corpusPath: path.join(bridgeDir, 'corpus.jsonl'),
    });
    try {
      const setH = await httpRequestJson(port, 'POST', '/hold', {
        body: { account_id: 'acct_shared_http', reason: 'FLOW_UNUSUAL_ACTIVITY', duration_sec: 1800, actor: 'prof_1' },
      });
      assert.equal(setH.status, 200);
      assert.equal(setH.json.ok, true);

      const pushRes = await httpRequestJson(port, 'POST', '/push', {
        body: {
          mode: 'video',
          allowDraftT2v: true,
          approvalId: 'apr_rt02_hold_check',
          reservationId: 'resv_rt02_hold_check',
          accountId: 'acct_shared_http',
          projectId: 'proj_p2',
          prompts: ['Bruno waves goodbye, dialogue only, no background music.'],
        },
      });
      assert.equal(pushRes.status, 429);
      assert.equal(pushRes.json.ok, false);
      assert.equal(pushRes.json.code, ERROR_CODES.ACCOUNT_HELD);

      const startCmd = await httpRequestJson(port, 'POST', '/command', {
        body: { action: 'start', targetAccountId: 'acct_shared_http', targetProfileId: 'prof_2' },
      });
      assert.equal(startCmd.status, 429);
      assert.equal(startCmd.json.code, ERROR_CODES.ACCOUNT_HELD);
    } finally {
      await killChildAndWait(bridge.child);
    }
  });

  test('RT-03: Longest-hold-wins, premature clear rejected (COOLDOWN_NOT_EXPIRED), expired -> PENDING_RECOVERY_CHECK, audited clear', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T12:00:00Z');

    // Set 30m hold, then 5m hold -> must preserve 30m expiry
    const longHold = fx.accountPolicy.setHold({
      account_id: 'acct_rt03',
      reason: 'PROVIDER_30M_COOLDOWN',
      duration_sec: 1800,
      actor: 'prof_1',
      now: t0,
    });
    assert.equal(longHold.ok, true);
    const shortHold = fx.accountPolicy.setHold({
      account_id: 'acct_rt03',
      reason: 'SHORT_5M_WARNING',
      duration_sec: 300,
      actor: 'prof_2',
      now: t0 + 10_000,
    });
    assert.equal(shortHold.ok, true);
    assert.equal(shortHold.preserved_longer_hold, true);
    assert.equal(shortHold.hold.expires_at, longHold.hold.expires_at);

    // Premature clear at T+10m rejected with COOLDOWN_NOT_EXPIRED
    const premature = fx.accountPolicy.clearHold({
      account_id: 'acct_rt03',
      actor: 'tony',
      actor_role: 'human_pin',
      reason: 'checked early',
      evidence_ref: 'ev://early',
      now: t0 + 600_000,
    });
    assert.equal(premature.ok, false);
    assert.equal(premature.code, ERROR_CODES.COOLDOWN_NOT_EXPIRED);

    // After cooldown expires (T+35m) -> transitions to canonical PENDING_RECOVERY_CHECK (no auto-flush!)
    const tAfter = t0 + 2100_000;
    const expiredHold = fx.accountPolicy.getActiveHold('acct_rt03', tAfter);
    assert.ok(expiredHold);
    assert.equal(expiredHold.status, 'PENDING_RECOVERY_CHECK');
    assert.equal(expiredHold.db_status, 'PENDING_RECOVERY_CHECK');
    assert.equal(expiredHold.active, true);
    assert.equal(expiredHold.recovery_check_required, true);
    const holdSchemaRes = validateV31Contract('AccountHold', expiredHold);
    assert.equal(holdSchemaRes.ok, true, `Expired AccountHold failed schema validation: ${holdSchemaRes.errors.join('; ')}`);

    const admStillBlocked = fx.accountPolicy.checkAdmission({ account_id: 'acct_rt03', now: tAfter });
    assert.equal(admStillBlocked.ok, false);
    assert.equal(admStillBlocked.code, ERROR_CODES.ACCOUNT_HELD);

    // Unauthorized role or missing audit fields rejected
    const badRole = fx.accountPolicy.clearHold({
      account_id: 'acct_rt03',
      actor: 'agent_bot',
      actor_role: 'agent',
      reason: 'auto clear',
      evidence_ref: 'ev://bot',
      now: tAfter,
    });
    assert.equal(badRole.ok, false);
    assert.equal(badRole.code, 'FORBIDDEN_ACTOR_ROLE');

    const missingEvidence = fx.accountPolicy.clearHold({
      account_id: 'acct_rt03',
      actor: 'tony',
      actor_role: 'operator',
      reason: 'verified recovery',
      evidence_ref: '',
      now: tAfter,
    });
    assert.equal(missingEvidence.ok, false);
    assert.equal(missingEvidence.code, 'CLEAR_HOLD_AUDIT_REQUIRED');

    // Valid audited clear succeeds & logs audit event in SQLite events table
    const cleared = fx.accountPolicy.clearHold({
      account_id: 'acct_rt03',
      actor: 'tony',
      actor_role: 'human_pin',
      reason: 'Manual canary shot verified green',
      evidence_ref: 'ev://canary/shot_check_001',
      now: tAfter,
    });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.cleared, true);
    assert.equal(cleared.hold.status, 'CLEARED');
    assert.equal(cleared.hold.cleared_by, 'tony');
    assert.equal(cleared.hold.cleared_role, 'human_pin');

    const auditEv = fx.db.queryOne(
      `SELECT * FROM events WHERE event_id = ? AND event_type = 'ACCOUNT_HOLD_CLEARED'`,
      [cleared.event_id]
    );
    assert.ok(auditEv);
    assert.equal(auditEv.actor, 'tony');
    assert.equal(auditEv.evidence_ref, 'ev://canary/shot_check_001');

    // Admission now allowed
    const admOk = fx.accountPolicy.checkAdmission({ account_id: 'acct_rt03', now: tAfter + 1000 });
    assert.equal(admOk.ok, true);
  });

  test('RT-04: Idempotent createJob (same key+payload deduped, changed model -> 409 IDEMPOTENCY_CONFLICT) & illegal state jump rejected', () => {
    const fx = createRuntimeFixture();
    const baseSpec = {
      project_id: 'ep01',
      provider_project_id: 'flow_ep01',
      account_id: 'acct_rt04',
      shot_id: 'SHOT_004',
      prompt: 'Bruno looks at glowing wand, no background music',
      model: 'veo-3',
      aspect_ratio: '16:9',
      duration: 8,
      idempotency_key: 'idem_rt04_unique_key',
    };

    const r1 = fx.jobService.createJob(baseSpec);
    assert.equal(r1.ok, true);
    assert.equal(r1.created, true);
    assert.equal(r1.idempotent, false);

    // Same key + identical payload -> deduped
    const r2 = fx.jobService.createJob({ ...baseSpec });
    assert.equal(r2.ok, true);
    assert.equal(r2.created, false);
    assert.equal(r2.idempotent, true);
    assert.equal(r2.job.job_id, r1.job.job_id);

    // Same key + changed model -> 409 IDEMPOTENCY_CONFLICT
    const r3 = fx.jobService.createJob({ ...baseSpec, model: 'veo-3-fast' });
    assert.equal(r3.ok, false);
    assert.equal(r3.status, 409);
    assert.equal(r3.code, ERROR_CODES.IDEMPOTENCY_CONFLICT);
    assert.equal(r3.existing_job_id, r1.job.job_id);

    // Illegal state jump READY -> OUTPUT_READY rejected
    assert.equal(r1.job.status, 'READY');
    const badJump = fx.jobService.transitionJob({
      job_id: r1.job.job_id,
      to_state: 'OUTPUT_READY',
      actor: 'extension',
      reason: 'clicked_generate',
    });
    assert.equal(badJump.ok, false);
    assert.equal(badJump.code, ERROR_CODES.ILLEGAL_STATE_TRANSITION);
    assert.equal(fx.jobService.getJob(r1.job.job_id).status, 'READY');
  });

  test('RT-05: Atomic lease fencing (claimLease race, STALE_LEASE after epoch+1, GRANT_EXPIRED)', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T14:00:00Z');
    fx.accountPolicy.upsertAccount({ account_id: 'acct_rt05', max_concurrency: 2, min_spacing_sec: 0, now: t0 });

    const jobRes = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_ep01',
      account_id: 'acct_rt05',
      shot_id: 'SHOT_005',
      prompt: 'Five Pips gather around table, no background music',
      idempotency_key: 'idem_rt05_001',
      now: t0,
    });
    const jobId = jobRes.job.job_id;

    // Worker 1 claims lease (epoch 1); Worker 2 racing on same job fails
    const l1 = fx.jobService.claimLease({ job_id: jobId, profile_id: 'worker_1', lease_ttl_sec: 60, now: t0 });
    assert.equal(l1.ok, true);
    assert.equal(l1.lease_epoch, 1);

    const l2Race = fx.jobService.claimLease({ job_id: jobId, profile_id: 'worker_2', lease_ttl_sec: 60, now: t0 + 1000 });
    assert.equal(l2Race.ok, false);
    assert.equal(l2Race.code, 'JOB_NOT_READY');

    // Short-lived submit grant expires -> beginSubmit fails with GRANT_EXPIRED
    const g1 = fx.jobService.requestSubmitGrant({
      job_id: jobId,
      profile_id: 'worker_1',
      lease_epoch: 1,
      project_id: 'ep01',
      provider_project_id: 'flow_ep01',
      grant_ttl_sec: 10,
      now: t0 + 2000,
    });
    assert.equal(g1.ok, true);

    const expiredGrantSubmit = fx.jobService.beginSubmit({
      job_id: jobId,
      profile_id: 'worker_1',
      lease_epoch: 1,
      submit_grant_id: g1.submit_grant_id,
      now: t0 + 20_000, // > grant expiry (t0 + 12s), still within lease (t0 + 60s)
    });
    assert.equal(expiredGrantSubmit.ok, false);
    assert.equal(expiredGrantSubmit.code, ERROR_CODES.GRANT_EXPIRED);

    // Lease expires -> reaped to READY -> Worker 2 claims epoch 2 -> old Worker 1 fails STALE_LEASE
    const reap = fx.jobService.expireStaleLeases(t0 + 70_000);
    assert.equal(reap.ok, true);
    assert.ok(reap.requeued_leased.includes(jobId));

    const l2 = fx.jobService.claimLease({ job_id: jobId, profile_id: 'worker_2', lease_ttl_sec: 60, now: t0 + 71_000 });
    assert.equal(l2.ok, true);
    assert.equal(l2.lease_epoch, 2);

    const staleBegin = fx.jobService.beginSubmit({
      job_id: jobId,
      profile_id: 'worker_1',
      lease_epoch: 1,
      submit_grant_id: g1.submit_grant_id,
      now: t0 + 72_000,
    });
    assert.equal(staleBegin.ok, false);
    assert.equal(staleBegin.code, ERROR_CODES.STALE_LEASE);

    const staleRenew = fx.jobService.renewLease({
      job_id: jobId,
      profile_id: 'worker_1',
      lease_epoch: 1,
      now: t0 + 72_000,
    });
    assert.equal(staleRenew.ok, false);
    assert.equal(staleRenew.code, ERROR_CODES.STALE_LEASE);
  });

  test('RT-06: Crash/timeout during SUBMITTING -> UNKNOWN (NEVER READY), unique op reconciles, weak/ambiguous -> REVIEW_REQUIRED', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T15:00:00Z');
    fx.accountPolicy.upsertAccount({ account_id: 'acct_rt06', max_concurrency: 5, min_spacing_sec: 0, now: t0 });

    const makeSubmittingJob = (shotId, idemKey) => {
      const created = fx.jobService.createJob({
        project_id: 'ep01',
        provider_project_id: 'flow_proj_06',
        account_id: 'acct_rt06',
        shot_id: shotId,
        prompt: `${shotId} cinematic animation, no background music`,
        idempotency_key: idemKey,
        now: t0,
      });
      const lease = fx.jobService.claimLease({ job_id: created.job.job_id, profile_id: 'prof_1', lease_ttl_sec: 30, now: t0 + 1000 });
      const grant = fx.jobService.requestSubmitGrant({
        job_id: created.job.job_id,
        profile_id: 'prof_1',
        lease_epoch: lease.lease_epoch,
        project_id: 'ep01',
        provider_project_id: 'flow_proj_06',
        now: t0 + 2000,
      });
      const began = fx.jobService.beginSubmit({
        job_id: created.job.job_id,
        profile_id: 'prof_1',
        lease_epoch: lease.lease_epoch,
        submit_grant_id: grant.submit_grant_id,
        now: t0 + 3000,
      });
      assert.equal(began.ok, true);
      assert.equal(began.job.status, 'SUBMITTING');
      return { job: began.job, leaseEpoch: lease.lease_epoch };
    };

    // Job A: worker dies during SUBMITTING and lease expires -> MUST become UNKNOWN (NEVER READY!)
    const { job: jobA } = makeSubmittingJob('SHOT_006A', 'idem_rt06_a');
    const reaped = fx.jobService.expireStaleLeases(t0 + 60_000);
    assert.ok(reaped.marked_unknown.includes(jobA.job_id));
    assert.equal(reaped.requeued_leased.includes(jobA.job_id), false);
    assert.equal(fx.jobService.getJob(jobA.job_id).status, 'UNKNOWN');

    // Reconcile Job A with weak prompt-text-only / composer-cleared evidence -> REVIEW_REQUIRED (no auto-resubmit!)
    const weakRec = fx.reconcileService.reconcileUnknownJob({
      job_id: jobA.job_id,
      providerEvidence: [
        { evidence_type: 'prompt_text_only', provider_project_id: 'flow_proj_06', submitted_at: new Date(t0 + 4000).toISOString() },
        { evidence_type: 'composer_cleared', composer_cleared_only: true },
      ],
      now: t0 + 65_000,
    });
    assert.equal(weakRec.ok, true);
    assert.equal(weakRec.reconciled, false);
    assert.equal(weakRec.resolution, 'REVIEW_REQUIRED');
    assert.equal(weakRec.auto_resubmitted, false);
    assert.equal(fx.jobService.getJob(jobA.job_id).status, 'REVIEW_REQUIRED');

    // Job B: explicit TIMEOUT during SUBMITTING -> UNKNOWN -> unique provider_operation_id + project + window links cleanly
    const { job: jobB, leaseEpoch: epB } = makeSubmittingJob('SHOT_006B', 'idem_rt06_b');
    const timeoutRes = fx.jobService.recordSubmitResult({
      job_id: jobB.job_id,
      lease_epoch: epB,
      outcome: 'TIMEOUT',
      now: t0 + 15_000,
    });
    assert.equal(timeoutRes.ok, true);
    assert.equal(timeoutRes.job.status, 'UNKNOWN');

    const strongRec = fx.reconcileService.reconcileUnknownJob({
      job_id: jobB.job_id,
      providerEvidence: [
        {
          provider_operation_id: 'op_flow_unique_98765',
          provider_project_id: 'flow_proj_06',
          submitted_at: new Date(t0 + 4000).toISOString(),
          provider_status: 'GENERATING',
          evidence_ref: 'flow://op/op_flow_unique_98765',
        },
      ],
      now: t0 + 25_000,
    });
    assert.equal(strongRec.ok, true);
    assert.equal(strongRec.reconciled, true);
    assert.equal(strongRec.resolution, 'LINKED');
    assert.equal(strongRec.status, 'GENERATING');
    assert.equal(strongRec.provider_operation_id, 'op_flow_unique_98765');
    assert.equal(fx.jobService.getJob(jobB.job_id).provider_operation_id, 'op_flow_unique_98765');
  });

  test('RT-07: STORAGE_UNAVAILABLE fault injection fails closed cleanly without returning PASS or losing previous state', () => {
    const fx = createRuntimeFixture();
    const initial = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_ep01',
      account_id: 'acct_rt07',
      shot_id: 'SHOT_007_OK',
      prompt: 'Committed before disk full, no background music',
      idempotency_key: 'idem_rt07_committed',
    });
    assert.equal(initial.ok, true);

    // Inject STORAGE_UNAVAILABLE fault
    fx.db.simulateStorageError = (op) => (op === 'tx' ? 'Simulated ENOSPC: database or disk is full' : false);
    assert.throws(
      () => {
        fx.jobService.createJob({
          project_id: 'ep01',
          provider_project_id: 'flow_ep01',
          account_id: 'acct_rt07',
          shot_id: 'SHOT_007_FAIL',
          prompt: 'Should fail closed, no background music',
          idempotency_key: 'idem_rt07_failed',
        });
      },
      (err) => err instanceof StorageUnavailableError && err.code === ERROR_CODES.STORAGE_UNAVAILABLE
    );

    // Clear fault & re-open DB: previous state intact, failed write left 0 partial rows
    fx.db.simulateStorageError = null;
    const reopenedDb = FilmCoreDb.open({ dbPath: fx.dbPath, migrationsDir: MIGRATIONS_DIR });
    const reopenedJobs = new JobService(reopenedDb, new AccountPolicyService(reopenedDb));
    assert.ok(reopenedJobs.getJob(initial.job.job_id));
    assert.equal(reopenedJobs.getJobByIdempotencyKey('idem_rt07_failed'), null);
  });

  test('RT-08: Pre-upload per-asset fail-closed readiness & background.js single-file sequential remainder / UPLOAD_TIMEOUT (live Flow: LIVE_NOT_RUN)', async () => {
    // 1. AssetService.verifyBatchReadiness fails closed on pending/failed/missing uploads
    const fx = createRuntimeFixture();
    const img1 = path.join(fx.dir, 'bruno_ref.png');
    const img2 = path.join(fx.dir, 'pips_ref.png');
    fs.writeFileSync(img1, Buffer.from('PNG_SYNTH_ASSET_1_BYTES_0001'));
    fs.writeFileSync(img2, Buffer.from('PNG_SYNTH_ASSET_2_BYTES_0002'));

    const reg1 = fx.assetService.registerAssetVersion({ project_id: 'ep01', filePath: img1 });
    const reg2 = fx.assetService.registerAssetVersion({ project_id: 'ep01', filePath: img2 });
    assert.equal(reg1.ok, true);
    assert.equal(reg2.ok, true);

    const ready1 = fx.assetService.recordUploadState({
      asset_id: reg1.asset.asset_id,
      asset_revision: reg1.asset.asset_revision,
      sha256: reg1.asset.sha256,
      account_id: 'acct_rt08',
      provider_project_id: 'flow_p8',
      status: 'READY',
      provider_asset_id: 'prov_asset_1',
    });
    assert.equal(ready1.ok, true);

    // Asset 2 still UPLOADING -> ASSET_NOT_READY
    fx.assetService.recordUploadState({
      asset_id: reg2.asset.asset_id,
      asset_revision: reg2.asset.asset_revision,
      sha256: reg2.asset.sha256,
      account_id: 'acct_rt08',
      provider_project_id: 'flow_p8',
      status: 'UPLOADING',
    });
    const checkUploading = fx.assetService.verifyBatchReadiness({
      requiredAssets: [reg1.asset, reg2.asset],
      account_id: 'acct_rt08',
      provider_project_id: 'flow_p8',
    });
    assert.equal(checkUploading.ok, false);
    assert.equal(checkUploading.code, ERROR_CODES.ASSET_NOT_READY);
    assert.equal(checkUploading.ready.length, 1);
    assert.equal(checkUploading.unknown.length, 1);

    // Asset 2 FAILED -> ASSET_NOT_READY
    fx.assetService.recordUploadState({
      asset_id: reg2.asset.asset_id,
      asset_revision: reg2.asset.asset_revision,
      sha256: reg2.asset.sha256,
      account_id: 'acct_rt08',
      provider_project_id: 'flow_p8',
      status: 'FAILED',
      error_code: ERROR_CODES.UPLOAD_TIMEOUT,
    });
    const checkFailed = fx.assetService.verifyBatchReadiness({
      requiredAssets: [reg1.asset, reg2.asset],
      account_id: 'acct_rt08',
      provider_project_id: 'flow_p8',
    });
    assert.equal(checkFailed.ok, false);
    assert.equal(checkFailed.code, ERROR_CODES.ASSET_NOT_READY);
    assert.equal(checkFailed.failed.length, 1);

    // 2. background.js preuploadAssetsBatch: single-file <input> uploads ALL remaining files sequentially
    const readyList = [];
    const vmSingle = loadBackgroundVm({
      initialTabs: [{ id: 201, url: 'https://flow.google.com/project/flow_p8', status: 'complete', active: true }],
      uploadScenario: {
        trapResult: () => ({ ok: true, isMultiple: false }),
        onSetFileInputFiles: (files) => {
          for (const f of files) readyList.push(path.basename(f).toLowerCase());
        },
        scanSnapshot: () => ({ readyTexts: [...readyList], uploadingTexts: [], failedTexts: [] }),
      },
    });
    const resSingle = await vmSingle.exports.preuploadAssetsBatch(
      201,
      ['bruno_ref_01.png', 'pips_ref_02.png', 'wand_ref_03.png'],
      { timeoutMs: 2000 }
    );
    assert.equal(resSingle.ok, true);
    assert.equal(resSingle.singleFileMode, true);
    assert.equal(resSingle.uploaded, 3);
    assert.deepEqual(vmSingle.state.setFileInputCalls, [
      ['bruno_ref_01.png'],
      ['pips_ref_02.png'],
      ['wand_ref_03.png'],
    ]);

    // 3. background.js preuploadAssetsBatch: perpetual uploading fails closed with UPLOAD_TIMEOUT
    // Note: uses realistic filenames (>1 char stems); short-stem substring matching in background.js:816-817 is logged as ADV-01
    const vmTimeout = loadBackgroundVm({
      initialTabs: [{ id: 202, url: 'https://flow.google.com/project/flow_p8', status: 'complete', active: true }],
      uploadScenario: {
        trapResult: () => ({ ok: true, isMultiple: true }),
        scanSnapshot: () => ({
          readyTexts: ['bruno_ref_01.png'],
          uploadingTexts: ['pips_ref_02.png đang tải lên'],
          failedTexts: [],
        }),
      },
    });
    const resTimeout = await vmTimeout.exports.preuploadAssetsBatch(
      202,
      ['bruno_ref_01.png', 'pips_ref_02.png'],
      { timeoutMs: 120 }
    );
    assert.equal(resTimeout.ok, false);
    assert.equal(resTimeout.code, 'UPLOAD_TIMEOUT');
    assert.equal(resTimeout.remainingUploading, 1);
    assert.deepEqual(Array.from(resTimeout.ready), ['bruno_ref_01.png']);
    assert.deepEqual(Array.from(resTimeout.unknown), ['pips_ref_02.png']);
  });

  test('RT-09: Asset content change increments asset_revision, rejects ASSET_REVISION_MISMATCH & >3 refs UNSUPPORTED_REF_COUNT (zero slice(0,3))', async () => {
    const fx = createRuntimeFixture();
    const assetFile = path.join(fx.dir, 'bruno_sheet.png');

    fs.writeFileSync(assetFile, Buffer.from('BRUNO_V1_CONTENT_BYTES'));
    const v1 = fx.assetService.registerAssetVersion({ project_id: 'ep01', filePath: assetFile });
    assert.equal(v1.ok, true);
    assert.equal(v1.asset.asset_revision, 1);

    // Same filename, modified bytes -> MUST increment asset_revision to 2 with new sha256 (never reuse stale hash!)
    fs.writeFileSync(assetFile, Buffer.from('BRUNO_V2_UPDATED_CONTENT_BYTES'));
    const v2 = fx.assetService.registerAssetVersion({ project_id: 'ep01', filePath: assetFile });
    assert.equal(v2.ok, true);
    assert.equal(v2.revision_incremented, true);
    assert.equal(v2.asset.asset_revision, 2);
    assert.notEqual(v2.asset.sha256, v1.asset.sha256);

    // Uploading ONLY v1 fails readiness when v2 is required
    fx.assetService.recordUploadState({
      asset_id: v1.asset.asset_id,
      asset_revision: 1,
      sha256: v1.asset.sha256,
      account_id: 'acct_rt09',
      provider_project_id: 'flow_p9',
      status: 'READY',
      provider_asset_id: 'prov_v1',
    });
    const staleCheck = fx.assetService.verifyBatchReadiness({
      requiredAssets: [{ asset_id: v2.asset.asset_id, asset_revision: 2, sha256: v2.asset.sha256 }],
      account_id: 'acct_rt09',
      provider_project_id: 'flow_p9',
    });
    assert.equal(staleCheck.ok, false);
    assert.equal(staleCheck.code, ERROR_CODES.ASSET_NOT_READY);
    assert.equal(staleCheck.missing[0].reason, ERROR_CODES.ASSET_REVISION_MISMATCH);

    // verifyShotAttachments catches revision/hash mismatch
    const mismatchAtt = fx.assetService.verifyShotAttachments({
      expectedAssets: [{ asset_id: v2.asset.asset_id, asset_revision: 2, sha256: v2.asset.sha256 }],
      attachedAssets: [{ asset_id: v1.asset.asset_id, asset_revision: 1, sha256: v1.asset.sha256 }],
      maxProviderRefs: 3,
    });
    assert.equal(mismatchAtt.ok, false);
    assert.equal(mismatchAtt.code, ERROR_CODES.ASSET_REVISION_MISMATCH);

    // verifyShotAttachments rejects >3 refs with UNSUPPORTED_REF_COUNT (zero silent slice(0,3))
    const fourRefs = [1, 2, 3, 4].map((n) => ({
      asset_id: `ref_${n}`,
      asset_revision: 1,
      sha256: crypto.createHash('sha256').update(`r${n}`).digest('hex'),
    }));
    const tooMany = fx.assetService.verifyShotAttachments({
      expectedAssets: fourRefs,
      attachedAssets: fourRefs.slice(0, 3),
      maxProviderRefs: 3,
    });
    assert.equal(tooMany.ok, false);
    assert.equal(tooMany.code, ERROR_CODES.UNSUPPORTED_REF_COUNT);

    // background.js also rejects >3 refs with UNSUPPORTED_REF_COUNT
    const vmBg = loadBackgroundVm({
      initialTabs: [{ id: 301, url: 'https://flow.google.com/project/flow_p9', status: 'complete', active: true }],
    });
    const bgAttach = await vmBg.exports.attachFilesViaChooser(301, ['1.png', '2.png', '3.png', '4.png']);
    assert.equal(bgAttach.ok, false);
    assert.equal(bgAttach.code, 'UNSUPPORTED_REF_COUNT');
  });

  test('RT-10: Durable CommandService (ACK -> RECEIVED, per-command_id result, isolated per-profile heartbeats + is_stale, survives restart)', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T16:00:00Z');

    // Enqueue command for Profile A -> ACK -> RECEIVED -> recordCommandResult SUCCEEDED
    const enqA = fx.commandService.enqueueCommand({
      action: 'inspect_tab',
      target_profile_id: 'prof_A',
      target_project_id: 'proj_A',
      idempotency_key: 'cmd_rt10_a',
      now: t0,
    });
    assert.equal(enqA.ok, true);
    const cmdIdA = enqA.command.command_id;

    const acked = fx.commandService.ackCommand(cmdIdA, 'prof_A', { now: t0 + 1000 });
    assert.equal(acked.ok, true);
    assert.equal(acked.command.status, 'RECEIVED');

    const doneA = fx.commandService.recordCommandResult({
      command_id: cmdIdA,
      profile_id: 'prof_A',
      status: 'SUCCEEDED',
      result: { domReady: true, profile: 'A' },
      now: t0 + 2000,
    });
    assert.equal(doneA.ok, true);

    // Profile A heartbeat at t0, Profile B sends continuous heartbeats up to t0+150s
    fx.commandService.recordHeartbeat({ profile_id: 'prof_A', account_id: 'acct_10', project_id: 'proj_A', now: t0 });
    for (let step = 1; step <= 5; step += 1) {
      fx.commandService.recordHeartbeat({
        profile_id: 'prof_B',
        account_id: 'acct_10',
        project_id: 'proj_B',
        queue_summary: { tick: step },
        now: t0 + step * 30_000,
      });
    }

    // Re-open fresh DB & CommandService simulating bridge restart on same runtime.sqlite
    const db2 = FilmCoreDb.open({ dbPath: fx.dbPath, migrationsDir: MIGRATIONS_DIR });
    const cmdSvc2 = new CommandService(db2);

    // Profile A command result is intact & never overwritten by Profile B heartbeats
    const fetchedA = cmdSvc2.getCommand(cmdIdA, { now: t0 + 150_000 });
    assert.ok(fetchedA);
    assert.equal(fetchedA.status, 'SUCCEEDED');
    assert.deepEqual(fetchedA.result, { domReady: true, profile: 'A' });

    // Per-profile heartbeat isolation & stale detection (staleAfterSec=90 at t0+150s -> A stale, B online)
    const profiles = cmdSvc2.listProfiles({ staleAfterSec: 90, now: t0 + 150_000 });
    assert.equal(profiles.length, 2);
    const pA = profiles.find((p) => p.profile_id === 'prof_A');
    const pB = profiles.find((p) => p.profile_id === 'prof_B');
    assert.ok(pA && pB);
    assert.equal(pA.is_stale, true);
    assert.equal(pA.status, 'stale');
    assert.equal(pB.is_stale, false);
    assert.equal(pB.status, 'online');
  });

  test('RT-11: build-mcpb.cjs --check parity AND live mcpb/server/flow-bridge.js enforces identical ACCOUNT_HELD & token auth across HTTP & MCP stdio', async () => {
    // 1. Parity check script exits 0 with ok:true and matching canonical_sha256 & build_id
    const checkStdout = execFileSync(process.execPath, [BUILD_MCPB_SCRIPT, '--check'], {
      cwd: STUDIO_ROOT,
      encoding: 'utf8',
      windowsHide: true,
    });
    const checkReport = JSON.parse(checkStdout);
    assert.equal(checkReport.ok, true);
    assert.deepEqual(checkReport.errors, []);
    assert.match(checkReport.canonical_sha256, /^[a-f0-9]{64}$/);
    assert.equal(checkReport.build_id, `mcpb-${checkReport.canonical_sha256.slice(0, 12)}`);

    // 2. Spawn REAL packaged mcpb/server/flow-bridge.js on ephemeral port with token auth
    const tmpDir = makeTempDir('film-core-rt11-mcpb-');
    const port = await getFreePort();
    const token = 'rt11_secret_token_xyz';
    const bridge = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath: path.join(tmpDir, 'runtime.sqlite'),
      corpusPath: path.join(tmpDir, 'corpus.jsonl'),
      token,
    });

    try {
      // HTTP without token -> 401 BRIDGE_AUTH_REQUIRED
      const unauth = await httpRequestJson(port, 'POST', '/push', {
        body: { mode: 'video', allowDraftT2v: true, prompts: ['Test, no background music'] },
      });
      assert.equal(unauth.status, 401);
      assert.equal(unauth.json.error, 'BRIDGE_AUTH_REQUIRED');

      // Set shared account hold via authenticated HTTP
      const setHold = await httpRequestJson(port, 'POST', '/hold', {
        headers: { 'X-Studio-Bridge-Token': token },
        body: { account_id: 'acct_rt11', reason: 'PARITY_HOLD_TEST', duration_sec: 1800, actor: 'operator' },
      });
      assert.equal(setHold.status, 200);

      // HTTP /push on held account -> 429 ACCOUNT_HELD
      const httpPush = await httpRequestJson(port, 'POST', '/push', {
        headers: { 'X-Studio-Bridge-Token': token },
        body: {
          mode: 'video',
          allowDraftT2v: true,
          approvalId: 'apr_rt11_hold_check',
          reservationId: 'resv_rt11_hold_check',
          accountId: 'acct_rt11',
          projectId: 'proj_rt11',
          prompts: ['Bruno walks in sunlit yard, dialogue only, no background music.'],
        },
      });
      assert.equal(httpPush.status, 429);
      assert.equal(httpPush.json.code, ERROR_CODES.ACCOUNT_HELD);

      // MCP stdio initialize + tools/list + send_scenes_to_flow -> IDENTICAL ACCOUNT_HELD error!
      const initResp = await sendMcpRpc(bridge.child, {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'qa-rt11', version: '1.0' } },
      });
      assert.equal(initResp.result.serverInfo.name, 'flow-bridge');

      const toolsResp = await sendMcpRpc(bridge.child, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
      const toolNames = toolsResp.result.tools.map((t) => t.name).sort();
      assert.deepEqual(toolNames, ['flow_bridge_control', 'flow_bridge_status', 'send_scenes_to_flow']);

      const mcpPush = await sendMcpRpc(bridge.child, {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'send_scenes_to_flow',
          arguments: {
            mode: 'video',
            allowDraftT2v: true,
            approvalId: 'apr_rt11_hold_check',
            reservationId: 'resv_rt11_hold_check',
            accountId: 'acct_rt11',
            projectId: 'proj_rt11',
            prompts: ['Bruno walks in sunlit yard, dialogue only, no background music.'],
          },
        },
      });
      assert.equal(mcpPush.result.isError, true);
      const errJson = JSON.parse(mcpPush.result.content[0].text);
      assert.equal(errJson.ok, false);
      assert.equal(errJson.code, ERROR_CODES.ACCOUNT_HELD);
    } finally {
      await killChildAndWait(bridge.child);
    }
  });

  test('RT-12: Retake creates new generation_intent_id + take_id preserving history; bridge restart retains commands, command_results, generation_jobs & account_holds', async () => {
    // 1. Retake creates brand-new generation_intent_id & take_id while preserving original take
    const fx = createRuntimeFixture();
    const take1 = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_ep01',
      account_id: 'acct_rt12',
      shot_id: 'SHOT_005',
      take_id: 'SHOT_005_TK01',
      prompt: 'Five Pips around table, no background music',
      idempotency_key: 'rt12_shot005_tk01',
    });
    assert.equal(take1.ok, true);

    const retake = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_ep01',
      account_id: 'acct_rt12',
      shot_id: 'SHOT_005',
      prompt: 'EXACTLY FIVE Pips around wooden table, no background music',
      is_retake: true,
      supersedes_take_id: take1.job.take_id,
      idempotency_key: 'rt12_shot005_tk02',
    });
    assert.equal(retake.ok, true);
    assert.notEqual(retake.job.generation_intent_id, take1.job.generation_intent_id);
    assert.notEqual(retake.job.take_id, take1.job.take_id);
    assert.equal(retake.job.supersedes_take_id, take1.job.take_id);
    assert.equal(fx.jobService.listJobs({ project_id: 'ep01' }).length, 2);

    // 2. Live bridge restart persistence on identical runtime.sqlite
    const tmpDir = makeTempDir('film-core-rt12-restart-');
    const dbPath = path.join(tmpDir, 'runtime.sqlite');
    const corpusPath = path.join(tmpDir, 'corpus.jsonl');
    const port1 = await getFreePort();

    let savedJobId;
    let savedCmdId;
    let savedHoldId;

    const b1 = await spawnBridgeServer(CANONICAL_BRIDGE, { port: port1, dbPath, corpusPath });
    try {
      const pushRes = await httpRequestJson(port1, 'POST', '/push', {
        body: {
          mode: 'video',
          allowDraftT2v: true,
          approvalId: 'apr_rt12_persist',
          reservationId: 'resv_rt12_persist',
          accountId: 'acct_persist',
          projectId: 'proj_persist',
          idempotencyKey: 'rt12_batch_persist',
          prompts: ['Bruno enters barn, no background music.'],
        },
      });
      assert.equal(pushRes.status, 200);
      savedJobId = pushRes.json.jobIds[0];
      assert.ok(savedJobId);

      const cmdRes = await httpRequestJson(port1, 'POST', '/command', {
        body: { action: 'inspect_tab', targetProfileId: 'prof_p1', idempotencyKey: 'rt12_cmd_persist' },
      });
      assert.equal(cmdRes.status, 200);
      savedCmdId = cmdRes.json.command.command_id;

      const recRes = await httpRequestJson(port1, 'POST', '/command-result', {
        body: { command_id: savedCmdId, profile_id: 'prof_p1', status: 'SUCCEEDED', result: { persisted: true } },
      });
      assert.equal(recRes.status, 200);

      const holdRes = await httpRequestJson(port1, 'POST', '/hold', {
        body: { account_id: 'acct_persist', reason: 'RESTART_DURABILITY_CHECK', duration_sec: 1800 },
      });
      assert.equal(holdRes.status, 200);
      savedHoldId = holdRes.json.hold.hold_id;
    } finally {
      await killChildAndWait(b1.child);
    }

    // Restart bridge process on SAME runtime.sqlite
    const port2 = await getFreePort();
    const b2 = await spawnBridgeServer(CANONICAL_BRIDGE, { port: port2, dbPath, corpusPath });
    try {
      const jobAfter = await httpRequestJson(port2, 'GET', `/jobs/${encodeURIComponent(savedJobId)}`);
      assert.equal(jobAfter.status, 200);
      assert.equal(jobAfter.json.job.job_id, savedJobId);

      const cmdAfter = await httpRequestJson(port2, 'GET', `/command/${encodeURIComponent(savedCmdId)}`);
      assert.equal(cmdAfter.status, 200);
      assert.equal(cmdAfter.json.command.status, 'SUCCEEDED');
      assert.deepEqual(cmdAfter.json.command.result, { persisted: true });

      const holdsAfter = await httpRequestJson(port2, 'GET', '/holds?accountId=acct_persist');
      assert.equal(holdsAfter.status, 200);
      assert.ok(holdsAfter.json.holds.some((h) => h.hold_id === savedHoldId && h.active));
    } finally {
      await killChildAndWait(b2.child);
    }
  });

  test('RT-13: Account-wide max_concurrency=1 & min_spacing_sec enforced across 2 profiles + background.js withUiLock serialization', async () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T18:00:00Z');
    fx.accountPolicy.upsertAccount({
      account_id: 'acct_rt13',
      max_concurrency: 1,
      min_spacing_sec: 45,
      now: t0,
    });

    const j1 = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_a',
      account_id: 'acct_rt13',
      shot_id: 'SHOT_001',
      prompt: 'Shot 1, no background music',
      idempotency_key: 'rt13_j1',
      now: t0,
    });
    const j2 = fx.jobService.createJob({
      project_id: 'ep01',
      provider_project_id: 'flow_b',
      account_id: 'acct_rt13',
      shot_id: 'SHOT_002',
      prompt: 'Shot 2, no background music',
      idempotency_key: 'rt13_j2',
      now: t0,
    });

    // Profile 1 leases Job 1 -> Profile 2 CANNOT lease Job 2 on same account (max_concurrency=1)
    const l1 = fx.jobService.claimLease({ job_id: j1.job.job_id, profile_id: 'prof_1', now: t0 + 1000 });
    assert.equal(l1.ok, true);
    const l2BlockedConc = fx.jobService.claimLease({ job_id: j2.job.job_id, profile_id: 'prof_2', now: t0 + 2000 });
    assert.equal(l2BlockedConc.ok, false);
    assert.equal(l2BlockedConc.code, ERROR_CODES.RATE_LIMITED);

    // Complete Job 1 submit at t0+3s -> last_submit_at = t0+3s -> transition to OUTPUT_READY (0 active jobs)
    const g1 = fx.jobService.requestSubmitGrant({
      job_id: j1.job.job_id,
      profile_id: 'prof_1',
      lease_epoch: l1.lease_epoch,
      now: t0 + 2500,
    });
    assert.equal(g1.ok, true);
    const b1 = fx.jobService.beginSubmit({
      job_id: j1.job.job_id,
      profile_id: 'prof_1',
      lease_epoch: l1.lease_epoch,
      submit_grant_id: g1.submit_grant_id,
      now: t0 + 3000,
    });
    assert.equal(b1.ok, true);
    fx.jobService.recordSubmitResult({
      job_id: j1.job.job_id,
      lease_epoch: l1.lease_epoch,
      outcome: 'SUBMITTED',
      provider_operation_id: 'op_rt13_1',
      now: t0 + 4000,
    });
    fx.jobService.transitionJob({ job_id: j1.job.job_id, to_state: 'OUTPUT_READY', now: t0 + 5000 });

    // At t0+20s (< 45s spacing) Profile 2 is STILL blocked by min_spacing_sec
    const l2BlockedSpacing = fx.jobService.claimLease({ job_id: j2.job.job_id, profile_id: 'prof_2', now: t0 + 20_000 });
    assert.equal(l2BlockedSpacing.ok, false);
    assert.equal(l2BlockedSpacing.code, ERROR_CODES.RATE_LIMITED);

    // At t0+50s (> 45s spacing) Profile 2 is admitted cleanly
    const l2Ok = fx.jobService.claimLease({ job_id: j2.job.job_id, profile_id: 'prof_2', now: t0 + 50_000 });
    assert.equal(l2Ok.ok, true);

    // Verify background.js withUiLock strictly serializes concurrent pre-upload & submit composer actions
    const vmUi = loadBackgroundVm();
    const order = [];
    await Promise.all([
      vmUi.exports.withUiLock(async () => {
        order.push('preupload_start');
        await new Promise((r) => setTimeout(r, 25));
        order.push('preupload_end');
      }),
      vmUi.exports.withUiLock(async () => {
        order.push('submit_start');
        await new Promise((r) => setTimeout(r, 5));
        order.push('submit_end');
      }),
    ]);
    assert.deepEqual(order, ['preupload_start', 'preupload_end', 'submit_start', 'submit_end']);
  });

  test('RT-14: run-dual-turbo.mjs --dry-run exits 0 with estimated_only_not_measured: true and 0 hardcoded E:\\ paths (live 25-shot Flow: LIVE_NOT_RUN)', () => {
    // 1. Source scan: 0 hardcoded E:\ paths
    const src = fs.readFileSync(DUAL_TURBO_SCRIPT, 'utf8');
    assert.equal(/[A-Za-z]:\\(?:1studio|ProgramFile)/i.test(src), false, 'run-dual-turbo.mjs must have 0 hardcoded drive paths');

    // 2. Real --dry-run execution (zero live bridge calls, zero mutations)
    const stdout = execFileSync(
      process.execPath,
      [
        DUAL_TURBO_SCRIPT,
        '--project', EP01_PROJECT_DIR,
        '--file', EP01_SCENES_FILE,
        '--projects', 'proj_alpha_dry,proj_beta_dry',
        '--account-id', 'acct_dry_test',
        '--dry-run',
      ],
      { cwd: STUDIO_ROOT, encoding: 'utf8', windowsHide: true }
    );
    const plan = JSON.parse(stdout);
    assert.equal(plan.mode, 'DUAL_PROFILE_TURBO');
    assert.equal(plan.estimated_only_not_measured, true);
    assert.equal(plan.totalScenes, 25);
    assert.equal(plan.splits.length, 2);
    assert.equal(plan.splits[0].count + plan.splits[1].count, 25);
    assert.match(String(plan.benchmarkDisclaimer || ''), /estimated_only_not_measured/i);
  });
});

describe('V3.1 Red-Team Regression Locks — Runtime, Bridge & SQLite (CRIT-02, CRIT-03, MAJ-01, MAJ-04)', () => {
  test('REDTEAM-RT-01 (CRIT-02): Canonical AccountHold, CommandResult & SubmitGrant pass validateV31Contract with 0 errors', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T03:00:00.000Z');

    // 1. AccountHold (ACTIVE + PENDING_RECOVERY_CHECK)
    const setRes = fx.accountPolicy.setHold({
      account_id: 'acct_schema_rt',
      reason: 'REDTEAM_HOLD_CHECK',
      duration_sec: 120,
      actor: 'qa_rt',
      now: t0,
    });
    assert.equal(setRes.ok, true);
    const activeHoldCheck = validateV31Contract('AccountHold', setRes.hold);
    assert.equal(activeHoldCheck.ok, true, `Active AccountHold errors: ${activeHoldCheck.errors.join('; ')}`);

    const expHold = fx.accountPolicy.getActiveHold('acct_schema_rt', t0 + 180_000);
    assert.equal(expHold.status, 'PENDING_RECOVERY_CHECK');
    const expHoldCheck = validateV31Contract('AccountHold', expHold);
    assert.equal(expHoldCheck.ok, true, `Expired AccountHold errors: ${expHoldCheck.errors.join('; ')}`);

    // Clear hold so SubmitGrant can be issued on a fresh account
    fx.accountPolicy.upsertAccount({ account_id: 'acct_grant_rt', max_concurrency: 1, min_spacing_sec: 0, now: t0 });
    const jobRes = fx.jobService.createJob({
      project_id: 'proj_schema_rt',
      provider_project_id: 'flow_schema_rt',
      account_id: 'acct_grant_rt',
      shot_id: 'SHOT_001',
      prompt: 'Canonical submit grant verification shot',
      idempotency_key: 'idem_redteam_grant_01',
      now: t0,
    });
    assert.equal(jobRes.ok, true);

    const leaseRes = fx.jobService.claimLease({
      job_id: jobRes.job.job_id,
      profile_id: 'prof_schema_1',
      now: t0 + 1000,
    });
    assert.equal(leaseRes.ok, true);

    // 2. SubmitGrant
    const grantRes = fx.jobService.requestSubmitGrant({
      job_id: jobRes.job.job_id,
      profile_id: 'prof_schema_1',
      lease_epoch: leaseRes.lease_epoch,
      project_id: 'proj_schema_rt',
      provider_project_id: 'flow_schema_rt',
      now: t0 + 2000,
    });
    assert.equal(grantRes.ok, true);
    assert.ok(grantRes.grant);
    const grantCheck = validateV31Contract('SubmitGrant', grantRes.grant);
    assert.equal(grantCheck.ok, true, `SubmitGrant errors: ${grantCheck.errors.join('; ')}`);

    // 3. CommandResult
    const cmdEnq = fx.commandService.enqueueCommand({
      action: 'health_ping',
      target_profile_id: 'prof_schema_1',
      target_account_id: 'acct_grant_rt',
      payload: { ping: 1 },
      now: t0 + 3000,
    });
    assert.equal(cmdEnq.ok, true);
    const cmdRec = fx.commandService.recordCommandResult({
      command_id: cmdEnq.command.command_id,
      profile_id: 'prof_schema_1',
      status: 'SUCCEEDED',
      result: { pong: true },
      now: t0 + 4000,
    });
    assert.equal(cmdRec.ok, true);
    assert.ok(cmdRec.command_result);
    const cmdResCheck = validateV31Contract('CommandResult', cmdRec.command_result);
    assert.equal(cmdResCheck.ok, true, `CommandResult errors: ${cmdResCheck.errors.join('; ')}`);
  });

  test('REDTEAM-RT-02 (CRIT-03 & MAJ-04): submit_job blocked 429 on HTTP+MCP under hold, token auth on /command-result & /heartbeat, anonymous /pending isolation & FIFO batch order', async () => {
    const dir = makeTempDir('film-core-rt-redteam-');
    const dbPath = path.join(dir, 'bridge_redteam.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();
    const token = 'redteam_bridge_token_v31_secret';

    const srv = await spawnBridgeServer(CANONICAL_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      token,
    });

    try {
      const authHeaders = { 'X-Studio-Bridge-Token': token };

      // 1. /command-result & /heartbeat MUST reject missing/wrong X-Studio-Bridge-Token with 401
      const unauthHb = await httpRequestJson(port, 'POST', '/heartbeat', {
        body: { profile_id: 'prof_auth', account_id: 'acct_auth' },
      });
      assert.equal(unauthHb.status, 401);
      assert.equal(unauthHb.json.error, 'BRIDGE_AUTH_REQUIRED');

      const badTokCr = await httpRequestJson(port, 'POST', '/command-result', {
        headers: { 'X-Studio-Bridge-Token': 'wrong_token' },
        body: { command_id: 'cmd_dummy', status: 'SUCCEEDED' },
      });
      assert.equal(badTokCr.status, 401);
      assert.equal(badTokCr.json.error, 'BRIDGE_AUTH_REQUIRED');

      const okHb = await httpRequestJson(port, 'POST', '/heartbeat', {
        headers: authHeaders,
        body: { profile_id: 'prof_target', account_id: 'acct_rt_lock' },
      });
      assert.equal(okHb.status, 200);
      assert.equal(okHb.json.ok, true);

      // 2. Targeted command MUST NOT leak to anonymous GET /pending without profileId
      const enqTargeted = await httpRequestJson(port, 'POST', '/command', {
        headers: authHeaders,
        body: {
          action: 'health_ping',
          target_profile_id: 'prof_target',
          target_account_id: 'acct_rt_lock',
          args: { check: 'isolation' },
        },
      });
      assert.equal(enqTargeted.status, 200);
      assert.equal(enqTargeted.json.ok, true);
      const targetedCmdId = enqTargeted.json.command.command_id;

      const anonPending = await httpRequestJson(port, 'GET', '/pending');
      assert.equal(anonPending.status, 200);
      assert.equal(anonPending.json.command, undefined, 'Anonymous /pending must NEVER receive target_profile_id command');

      const otherProfilePending = await httpRequestJson(port, 'GET', '/pending?profileId=prof_other');
      assert.equal(otherProfilePending.status, 200);
      assert.equal(otherProfilePending.json.command, undefined, 'Wrong profileId must NEVER receive target_profile_id command');

      const targetPending = await httpRequestJson(port, 'GET', '/pending?profileId=prof_target');
      assert.equal(targetPending.status, 200);
      assert.equal(targetPending.json.command?.command_id, targetedCmdId);

      // Authenticated /command-result records terminal result cleanly
      const okCr = await httpRequestJson(port, 'POST', '/command-result', {
        headers: authHeaders,
        body: { command_id: targetedCmdId, profile_id: 'prof_target', status: 'SUCCEEDED', result: { ok: true } },
      });
      assert.equal(okCr.status, 200);
      assert.equal(okCr.json.ok, true);

      // 3. FIFO batch order: Batch 1 pushed before Batch 2 for same providerProjectId MUST be delivered FIRST
      const push1 = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          prompts: ['SHOT_001: First FIFO batch reference frame'],
          projectId: 'proj_fifo_1',
          providerProjectId: 'flow_fifo_p1',
          accountId: 'acct_fifo',
          idempotencyKey: 'idem_fifo_batch_01',
        },
      });
      assert.equal(push1.status, 200, `push1 failed: ${JSON.stringify(push1.json)}`);
      const batch1Id = push1.json.batchId || push1.json.id;
      await new Promise((r) => setTimeout(r, 25));

      const push2 = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          prompts: ['SHOT_002: Second FIFO batch reference frame'],
          projectId: 'proj_fifo_1',
          providerProjectId: 'flow_fifo_p1',
          accountId: 'acct_fifo',
          idempotencyKey: 'idem_fifo_batch_02',
        },
      });
      assert.equal(push2.status, 200, `push2 failed: ${JSON.stringify(push2.json)}`);
      const batch2Id = push2.json.batchId || push2.json.id;
      assert.notEqual(batch1Id, batch2Id);

      const fifoPending = await httpRequestJson(port, 'GET', '/pending?profileId=prof_target');
      assert.equal(fifoPending.status, 200);
      assert.equal(
        fifoPending.json.batchesByProject?.flow_fifo_p1?.id,
        batch1Id,
        'Strict FIFO violated: newer batch clobbered older queued batch!'
      );

      // 4. Active account hold MUST block submit_job on BOTH HTTP /command (429 ACCOUNT_HELD) AND MCP stdio flow_bridge_control
      const holdRes = await httpRequestJson(port, 'POST', '/hold', {
        headers: authHeaders,
        body: { account_id: 'acct_held_submit', reason: 'UNUSUAL_ACTIVITY', duration_sec: 1800, actor: 'qa_redteam' },
      });
      assert.equal(holdRes.status, 200);

      const httpSubmitBlocked = await httpRequestJson(port, 'POST', '/command', {
        headers: authHeaders,
        body: { action: 'submit_job', target_account_id: 'acct_held_submit', args: { jobId: 'job_x' } },
      });
      assert.equal(httpSubmitBlocked.status, 429);
      assert.equal(httpSubmitBlocked.json.code, ERROR_CODES.ACCOUNT_HELD);

      const mcpInit = await sendMcpRpc(srv.child, { jsonrpc: '2.0', id: 101, method: 'initialize', params: {} });
      assert.ok(mcpInit.result?.serverInfo);

      const mcpSubmitBlocked = await sendMcpRpc(srv.child, {
        jsonrpc: '2.0',
        id: 102,
        method: 'tools/call',
        params: {
          name: 'flow_bridge_control',
          arguments: { action: 'submit_job', target_account_id: 'acct_held_submit', args: { jobId: 'job_x' } },
        },
      });
      assert.equal(mcpSubmitBlocked.result?.isError, true);
      const mcpErrJson = JSON.parse(mcpSubmitBlocked.result.content[0].text);
      assert.equal(mcpErrJson.code, ERROR_CODES.ACCOUNT_HELD);
    } finally {
      await killChildAndWait(srv.child);
    }
  });

  test('REDTEAM-RT-03 (CRIT-03 & MAJ-04): background.js matchesUploadedOptionText boundary checks & open_project non-deadlock', async () => {
    const reportedResults = [];
    let pendingDelivered = false;
    const vmBg = loadBackgroundVm({
      initialTabs: [{ id: 301, url: 'https://flow.google.com/project/proj_existing', status: 'complete', active: true }],
      initialStorage: {
        settings: { bridgeEnabled: true, bridgeUrl: 'http://127.0.0.1:18765', bridgeToken: 'tok_vm' },
      },
      fetchImpl: async (url, opts) => {
        const u = String(url);
        if (u.includes('/pending')) {
          if (!pendingDelivered) {
            pendingDelivered = true;
            return {
              ok: true,
              status: 200,
              json: async () => ({
                empty: true,
                command: {
                  id: 'cmd_open_proj_01',
                  command_id: 'cmd_open_proj_01',
                  action: 'open_project',
                  args: { projectId: 'proj_new_open_target' },
                  target_project_id: 'proj_new_open_target',
                },
              }),
            };
          }
          return { ok: true, status: 200, json: async () => ({ empty: true }) };
        }
        if (u.includes('/command-result')) {
          reportedResults.push(JSON.parse(opts.body));
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      },
    });

    // 1. matchesUploadedOptionText strict filename/stem boundary checks (ADV-01 / MAJ-04)
    const { matchesUploadedOptionText } = vmBg.exports;
    assert.equal(matchesUploadedOptionText('b.png đang tải lên', 'a.png'), false);
    assert.equal(matchesUploadedOptionText('pips_group.png', 'pip.png'), false);
    assert.equal(matchesUploadedOptionText('a.png', 'a.png'), true);
    assert.equal(matchesUploadedOptionText('pip.png ready', 'pip.png'), true);

    // 2. open_project executed through pullFromBridge MUST NOT deadlock and MUST report SUCCEEDED
    const pullRes = await Promise.race([
      vmBg.exports.pullFromBridge(true),
      new Promise((_, rej) => setTimeout(() => rej(new Error('OPEN_PROJECT_DEADLOCK_TIMEOUT')), 3000)),
    ]);
    assert.equal(pullRes.success, true);
    assert.ok(
      vmBg.state.createdTabs.some((t) => t.url === 'https://flow.google.com/project/proj_new_open_target'),
      'Expected open_project to open new Flow tab for target project'
    );
    const cmdRes = reportedResults.find((r) => r.command_id === 'cmd_open_proj_01' || r.commandId === 'cmd_open_proj_01');
    assert.ok(cmdRes, 'Expected open_project to report terminal command result');
    assert.equal(cmdRes.status, 'SUCCEEDED');
  });

  test('REDTEAM-RT-04 (MAJ-01): Fresh SQLite DB from ONLY 001_runtime.sql has PRAGMA synchronous=FULL (2) and supports CostLedgerService & AccountPolicyService', () => {
    const dir = makeTempDir('film-core-rt-mig001-');
    const migOnlyDir = path.join(dir, 'migrations_only');
    fs.mkdirSync(migOnlyDir, { recursive: true });
    fs.copyFileSync(
      path.join(MIGRATIONS_DIR, '001_runtime.sql'),
      path.join(migOnlyDir, '001_runtime.sql')
    );

    const dbPath = path.join(dir, 'pure_001.sqlite');
    const db = FilmCoreDb.open({ dbPath, migrationsDir: migOnlyDir });

    const migRows = db.queryAll('SELECT version, name FROM schema_migrations ORDER BY version ASC');
    assert.equal(migRows.length, 1);
    assert.match(String(migRows[0].name), /^001_runtime(?:\.sql)?$/);

    // Verify PRAGMA synchronous = FULL (2)
    const syncRow = db.queryOne('PRAGMA synchronous;');
    assert.equal(Number(syncRow.synchronous), 2, `Expected PRAGMA synchronous=2 (FULL), got ${JSON.stringify(syncRow)}`);

    // Verify AccountPolicyService.setHold works cleanly on pure 001_runtime.sql schema
    const acctPolicy = new AccountPolicyService(db);
    const holdRes = acctPolicy.setHold({
      account_id: 'acct_pure_001',
      reason: 'PURE_MIGRATION_CHECK',
      duration_sec: 600,
      actor: 'qa_mig001',
    });
    assert.equal(holdRes.ok, true);
    assert.equal(holdRes.hold.status, 'ACTIVE');

    // Verify CostLedgerService.reserveForJob works cleanly on pure 001_runtime.sql schema
    const ledger = new CostLedgerService(db);
    const resv = ledger.reserveForJob({
      project_id: 'proj_pure_001',
      episode_id: 'EP_PURE',
      shot_id: 'SHOT_001',
      idempotency_key: 'idem_pure_001_cost',
      estimate_amount: 0.75,
      currency: 'USD',
    });
    assert.equal(resv.ok, true);
    const report = ledger.getEpisodeCostReport({ project_id: 'proj_pure_001', episode_id: 'EP_PURE' });
    assert.equal(report.pending_estimates_by_currency.USD, 0.75);
  });

  test('REDTEAM-RT-05 (R2-CRIT-01): Live mcpb/server/flow-bridge.js /push registers referenceImages fail-closed -> WAIT_ASSETS + required_assets & rejects missing ref file with HTTP 400', async () => {
    const dir = makeTempDir('film-core-rt-r2crit01-');
    const dbPath = path.join(dir, 'mcpb_r2crit01.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();

    // Build a real spec-compliant 8x8 RGB PNG in os.tmpdir() (zero external dependencies)
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    const pngCrc = (buf) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const mkChunk = (type, data) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length, 0);
      const t = Buffer.from(type, 'ascii');
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(pngCrc(Buffer.concat([t, data])), 0);
      return Buffer.concat([len, t, data, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(8, 0);
    ihdr.writeUInt32BE(8, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const rawScanlines = Buffer.alloc(8 * (1 + 8 * 3), 0x42);
    for (let y = 0; y < 8; y += 1) rawScanlines[y * (1 + 8 * 3)] = 0;
    const validPngBuf = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      mkChunk('IHDR', ihdr),
      mkChunk('IDAT', zlib.deflateSync(rawScanlines)),
      mkChunk('IEND', Buffer.alloc(0)),
    ]);

    const absRef = path.join(dir, 'bruno_ref_r2crit01.png');
    fs.writeFileSync(absRef, validPngBuf);
    const expectedSha = crypto.createHash('sha256').update(validPngBuf).digest('hex');
    const missingRef = path.join(dir, 'nonexistent_ref_r2crit01.png');

    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      projectsRoot: dir,
    });

    try {
      // 1. Valid ref PNG -> HTTP 200, requiredAssetsByShot[0].length === 1 with matching real sha256,
      //    and persisted job transitions to WAIT_ASSETS with required_assets.length === 1
      const pushOk = await httpRequestJson(port, 'POST', '/push', {
        body: {
          mode: 'image',
          prompts: ['SHOT_001: Bruno reference-locked test frame'],
          referenceImages: [[absRef]],
          projectId: 'proj_r2crit01',
          providerProjectId: 'flow_r2crit01',
          accountId: 'acct_r2crit01',
          idempotencyKey: 'idem_r2crit01_ok',
        },
      });
      assert.equal(pushOk.status, 200, `Expected HTTP 200, got ${pushOk.status}: ${JSON.stringify(pushOk.json)}`);
      assert.equal(pushOk.json.ok, true);
      assert.ok(Array.isArray(pushOk.json.requiredAssetsByShot), 'Expected requiredAssetsByShot array');
      assert.equal(pushOk.json.requiredAssetsByShot[0].length, 1);
      assert.equal(pushOk.json.requiredAssetsByShot[0][0].sha256, expectedSha);
      assert.ok(Array.isArray(pushOk.json.jobIds) && pushOk.json.jobIds.length === 1);

      const jobId = pushOk.json.jobIds[0];
      const jobGet = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobId)}`);
      assert.equal(jobGet.status, 200);
      assert.equal(jobGet.json.ok, true);
      assert.equal(jobGet.json.job.status, 'WAIT_ASSETS');
      assert.equal(jobGet.json.job.required_assets.length, 1);
      assert.equal(jobGet.json.job.required_assets[0].sha256, expectedSha);

      // 2. Non-existent ref file path -> MUST fail closed with HTTP 400!
      const pushMissing = await httpRequestJson(port, 'POST', '/push', {
        body: {
          mode: 'image',
          prompts: ['SHOT_002: Missing ref must fail closed'],
          referenceImages: [[missingRef]],
          projectId: 'proj_r2crit01',
          providerProjectId: 'flow_r2crit01',
          accountId: 'acct_r2crit01',
          idempotencyKey: 'idem_r2crit01_missing',
        },
      });
      assert.equal(pushMissing.status, 400, `Expected HTTP 400 on missing ref, got ${pushMissing.status}: ${JSON.stringify(pushMissing.json)}`);
      assert.equal(pushMissing.json.ok, false);
    } finally {
      await killChildAndWait(srv.child);
    }
  });
});

describe('V3.1.1 Hardening Locks — Runtime, Bridge, Extension & Finance (F04–F09)', () => {
  test('V311-F04: Real mcpb/server/flow-bridge.js preupload_assets receipt (/command-result & /assets/upload-receipt) transitions WAIT_ASSETS -> READY -> claimLease -> requestSubmitGrant -> beginSubmit', async () => {
    const dir = makeTempDir('film-core-v311-f04-');
    const dbPath = path.join(dir, 'f04_runtime.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();
    const token = 'v311_f04_bridge_token';
    const authHeaders = { 'X-Studio-Bridge-Token': token };

    const refA = path.join(dir, 'bruno_f04_cmd_result.png');
    const refB = path.join(dir, 'pips_f04_direct_receipt.png');
    const bufA = makeValidTestPngBuffer(8, 8, 0x31);
    const bufB = makeValidTestPngBuffer(8, 8, 0x52);
    fs.writeFileSync(refA, bufA);
    fs.writeFileSync(refB, bufB);
    const shaA = crypto.createHash('sha256').update(bufA).digest('hex');
    const shaB = crypto.createHash('sha256').update(bufB).digest('hex');

    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      token,
      projectsRoot: dir,
    });

    try {
      // Path A: Push with refA -> WAIT_ASSETS -> preupload_assets /command-result with uploadedAssets -> READY -> lease -> grant -> begin-submit
      const pushA = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          prompts: ['SHOT_001: Bruno F04 preupload via command-result'],
          referenceImages: [[refA]],
          projectId: 'proj_f04_a',
          providerProjectId: 'flow_f04_a',
          accountId: 'acct_f04_a',
          idempotencyKey: 'idem_v311_f04_a',
        },
      });
      assert.equal(pushA.status, 200, `pushA failed: ${JSON.stringify(pushA.json)}`);
      const jobAId = pushA.json.jobIds[0];
      const reqAssetA = pushA.json.requiredAssetsByShot[0][0];
      assert.equal(reqAssetA.sha256, shaA);

      const jobABefore = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobAId)}`);
      assert.equal(jobABefore.status, 200);
      assert.equal(jobABefore.json.job.status, 'WAIT_ASSETS');

      // Cannot claim lease while WAIT_ASSETS
      const claimBeforeA = await httpRequestJson(port, 'POST', '/jobs/claim-lease', {
        headers: authHeaders,
        body: { job_id: jobAId, profile_id: 'prof_f04_1' },
      });
      assert.equal(claimBeforeA.status, 409);
      assert.equal(claimBeforeA.json.code, 'JOB_NOT_READY');

      // Enqueue preupload_assets command and record structured uploadedAssets via POST /command-result
      const enqPreupload = await httpRequestJson(port, 'POST', '/command', {
        headers: authHeaders,
        body: {
          action: 'preupload_assets',
          target_profile_id: 'prof_f04_1',
          target_account_id: 'acct_f04_a',
          target_project_id: 'flow_f04_a',
          args: { files: [refA], projectId: 'flow_f04_a', accountId: 'acct_f04_a' },
        },
      });
      assert.equal(enqPreupload.status, 200);
      const preuploadCmdId = enqPreupload.json.command.command_id;

      // Negative control (V3.2 D06 / R346-02): filename-only receipt lacking provider_asset_id, upload_operation_id, or sha256 proof MUST be rejected 400 BYTE_VERIFICATION_REQUIRED!
      const cmdResUnverified = await httpRequestJson(port, 'POST', '/assets/upload-receipt', {
        headers: authHeaders,
        body: {
          asset_id: reqAssetA.asset_id,
          asset_revision: reqAssetA.asset_revision,
          sha256: shaA,
          account_id: 'acct_f04_a',
          provider_project_id: 'flow_f04_a',
          provider: 'google-flow',
          status: 'READY',
          verification_level: 'dom_gallery_verified',
          evidence_locator: 'dom://flow/flow_f04_a/uploads/bruno_f04_cmd_result.png',
        },
      });
      assert.equal(cmdResUnverified.status, 400, `Expected 400 BYTE_VERIFICATION_REQUIRED for filename-only receipt, got ${cmdResUnverified.status}: ${JSON.stringify(cmdResUnverified.json)}`);
      assert.equal(cmdResUnverified.json?.errors?.[0]?.code || cmdResUnverified.json?.code, 'BYTE_VERIFICATION_REQUIRED');

      const cmdResA = await httpRequestJson(port, 'POST', '/command-result', {
        headers: authHeaders,
        body: {
          command_id: preuploadCmdId,
          profile_id: 'prof_f04_1',
          status: 'SUCCEEDED',
          result: {
            ok: true,
            uploadedAssets: [
              {
                filePath: refA,
                filename: path.basename(refA),
                asset_id: reqAssetA.asset_id,
                asset_revision: reqAssetA.asset_revision,
                sha256: shaA,
                observed_sha256: shaA,
                provider: 'google-flow',
                account_id: 'acct_f04_a',
                provider_project_id: 'flow_f04_a',
                status: 'READY',
                upload_operation_id: 'upop_f04_cmd_a_001',
                uploaded_bytes_verified: true,
                verification_level: 'upload_op_byte_verified',
                evidence_locator: `dom://flow/flow_f04_a/uploads/bruno_f04_cmd_result.png?op=upop_f04_cmd_a_001&sha256=${shaA.slice(0, 12)}`,
              },
            ],
          },
        },
      });
      assert.equal(cmdResA.status, 200, `command-result failed: ${JSON.stringify(cmdResA.json)}`);
      assert.equal(cmdResA.json.asset_uploads_recorded?.length, 1);
      assert.equal(cmdResA.json.asset_uploads_recorded[0].status, 'READY');
      assert.ok(
        Array.isArray(cmdResA.json.refresh?.transitioned_job_ids) &&
          cmdResA.json.refresh.transitioned_job_ids.includes(jobAId),
        `Expected jobAId ${jobAId} transitioned to READY, got ${JSON.stringify(cmdResA.json.refresh)}`
      );

      const jobAAfter = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobAId)}`);
      assert.equal(jobAAfter.json.job.status, 'READY');

      // Full submit chain: claimLease -> requestSubmitGrant -> beginSubmit SUCCEEDS
      const leaseA = await httpRequestJson(port, 'POST', '/jobs/claim-lease', {
        headers: authHeaders,
        body: { job_id: jobAId, profile_id: 'prof_f04_1' },
      });
      assert.equal(leaseA.status, 200, `claim-lease failed: ${JSON.stringify(leaseA.json)}`);
      const grantA = await httpRequestJson(port, 'POST', '/jobs/submit-grant', {
        headers: authHeaders,
        body: {
          job_id: jobAId,
          profile_id: 'prof_f04_1',
          lease_epoch: leaseA.json.lease_epoch,
          project_id: 'proj_f04_a',
          provider_project_id: 'flow_f04_a',
        },
      });
      assert.equal(grantA.status, 200, `submit-grant failed: ${JSON.stringify(grantA.json)}`);
      const beginA = await httpRequestJson(port, 'POST', '/jobs/begin-submit', {
        headers: authHeaders,
        body: {
          job_id: jobAId,
          profile_id: 'prof_f04_1',
          lease_epoch: leaseA.json.lease_epoch,
          submit_grant_id: grantA.json.submit_grant_id,
        },
      });
      assert.equal(beginA.status, 200, `begin-submit failed: ${JSON.stringify(beginA.json)}`);
      assert.equal(beginA.json.job.status, 'SUBMITTING');

      // Path B: Separate POST /assets/upload-receipt -> asset_uploads READY -> WAIT_ASSETS -> READY -> lease -> grant -> begin-submit
      const pushB = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          prompts: ['SHOT_002: Pips F04 preupload via direct /assets/upload-receipt'],
          referenceImages: [[refB]],
          projectId: 'proj_f04_b',
          providerProjectId: 'flow_f04_b',
          accountId: 'acct_f04_b',
          idempotencyKey: 'idem_v311_f04_b',
        },
      });
      assert.equal(pushB.status, 200);
      const jobBId = pushB.json.jobIds[0];
      const reqAssetB = pushB.json.requiredAssetsByShot[0][0];
      assert.equal(reqAssetB.sha256, shaB);

      const jobBBefore = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobBId)}`);
      assert.equal(jobBBefore.json.job.status, 'WAIT_ASSETS');

      const receiptRes = await httpRequestJson(port, 'POST', '/assets/upload-receipt', {
        headers: authHeaders,
        body: {
          asset_id: reqAssetB.asset_id,
          asset_revision: reqAssetB.asset_revision,
          sha256: shaB,
          account_id: 'acct_f04_b',
          provider_project_id: 'flow_f04_b',
          provider: 'google-flow',
          status: 'READY',
          provider_asset_id: 'prov_f04_asset_b',
          verification_level: 'dom_gallery_verified',
          evidence_locator: 'dom://flow/flow_f04_b/uploads/pips_f04_direct_receipt.png',
        },
      });
      assert.equal(receiptRes.status, 200, `upload-receipt failed: ${JSON.stringify(receiptRes.json)}`);
      assert.equal(receiptRes.json.recorded?.length, 1);
      assert.equal(receiptRes.json.recorded[0].status, 'READY');
      assert.ok(receiptRes.json.refresh.transitioned_job_ids.includes(jobBId));

      const jobBAfter = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobBId)}`);
      assert.equal(jobBAfter.json.job.status, 'READY');

      const leaseB = await httpRequestJson(port, 'POST', '/jobs/claim-lease', {
        headers: authHeaders,
        body: { job_id: jobBId, profile_id: 'prof_f04_2' },
      });
      assert.equal(leaseB.status, 200);
      const grantB = await httpRequestJson(port, 'POST', '/jobs/submit-grant', {
        headers: authHeaders,
        body: {
          job_id: jobBId,
          profile_id: 'prof_f04_2',
          lease_epoch: leaseB.json.lease_epoch,
          project_id: 'proj_f04_b',
          provider_project_id: 'flow_f04_b',
        },
      });
      assert.equal(grantB.status, 200);
      const beginB = await httpRequestJson(port, 'POST', '/jobs/begin-submit', {
        headers: authHeaders,
        body: {
          job_id: jobBId,
          profile_id: 'prof_f04_2',
          lease_epoch: leaseB.json.lease_epoch,
          submit_grant_id: grantB.json.submit_grant_id,
        },
      });
      assert.equal(beginB.status, 200);
      assert.equal(beginB.json.job.status, 'SUBMITTING');
    } finally {
      await killChildAndWait(srv.child);
    }
  });

  test('V311-F05: Isolated VM running real background.js processNext pauses fail-closed (BRIDGE_UNREACHABLE, providerSubmitCalls===0) when bridge is unreachable', async () => {
    // Case A: Bridge completely unreachable on /jobs/claim-lease
    let providerSubmitCallsA = 0;
    const vmA = loadBackgroundVm({
      initialTabs: [
        { id: 501, url: 'https://flow.google.com/project/flow_f05_proj', status: 'complete', active: true, windowId: 1 },
      ],
      initialStorage: {
        settings: {
          bridgeEnabled: true,
          bridgeUrl: 'http://127.0.0.1:1',
          bridgeToken: 'tok_f05',
          delaySeconds: 30,
        },
        queue: {
          epoch: 55,
          running: true,
          status: 'running',
          index: 0,
          batchId: 'batch_f05_a',
          tabId: 501,
          projectId: 'proj_f05',
          providerProjectId: 'flow_f05_proj',
          accountId: 'acct_f05',
          durableMode: true,
          fromBridge: true,
          mediaMode: 'video',
          aspectRatio: '16:9',
          items: [
            {
              label: 'SHOT_001',
              prompt: 'Bruno walks across meadow, dialogue only, no background music',
              status: 'pending',
              jobId: 'job_f05_durable_a',
              refs: [],
            },
          ],
        },
      },
      fetchImpl: async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:1');
      },
      sendMessageImpl: async (_tabId, msg) => {
        if (msg && msg.action === 'fillPrompt') providerSubmitCallsA += 1;
        return { submitted: true };
      },
      onDebuggerCommand: (method, params) => {
        if (method === 'Input.dispatchMouseEvent' && params.type === 'mousePressed') {
          providerSubmitCallsA += 1;
        }
      },
    });

    await vmA.exports.processNext(55);
    const queueA = await vmA.exports.getQueue();
    assert.equal(providerSubmitCallsA, 0, 'Extension MUST NOT call provider submit when bridge is unreachable');
    assert.equal(vmA.state.debuggerAttachCalls.length, 0, 'Extension MUST abort before attaching debugger');
    assert.equal(queueA.items[0].status, 'paused');
    assert.equal(queueA.items[0].lastErrorCode, 'BRIDGE_UNREACHABLE');
    assert.equal(queueA.running, false);
    assert.equal(queueA.status, 'paused');

    // Case B: Bridge reachable for /holds, /jobs/claim-lease & /jobs/submit-grant, then UNREACHABLE on /jobs/begin-submit
    let providerSubmitCallsB = 0;
    const vmB = loadBackgroundVm({
      initialTabs: [
        { id: 502, url: 'https://flow.google.com/project/flow_f05_proj_b', status: 'complete', active: true, windowId: 1 },
      ],
      initialStorage: {
        settings: {
          bridgeEnabled: true,
          bridgeUrl: 'http://127.0.0.1:18765',
          bridgeToken: 'tok_f05',
          delaySeconds: 30,
        },
        queue: {
          epoch: 56,
          running: true,
          status: 'running',
          index: 0,
          batchId: 'batch_f05_b',
          tabId: 502,
          projectId: 'proj_f05_b',
          providerProjectId: 'flow_f05_proj_b',
          accountId: 'acct_f05_b',
          durableMode: true,
          fromBridge: true,
          mediaMode: 'video',
          aspectRatio: '16:9',
          items: [
            {
              label: 'SHOT_002',
              prompt: 'Pips wave lanterns, dialogue only, no background music',
              status: 'pending',
              jobId: 'job_f05_durable_b',
              refs: [],
            },
          ],
        },
      },
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.includes('/holds')) {
          return { ok: true, status: 200, json: async () => ({ ok: true, holds: [] }) };
        }
        if (u.includes('/jobs/claim-lease')) {
          return { ok: true, status: 200, json: async () => ({ ok: true, lease_epoch: 1 }) };
        }
        if (u.includes('/jobs/submit-grant')) {
          return { ok: true, status: 200, json: async () => ({ ok: true, submit_grant_id: 'sg_f05_b' }) };
        }
        if (u.includes('/jobs/begin-submit')) {
          throw new Error('connect ECONNREFUSED on /jobs/begin-submit');
        }
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      },
      sendMessageImpl: async (_tabId, msg) => {
        if (!msg) return { ok: true };
        if (msg.action === 'locateComposer') return { ok: true, rect: { x: 100, y: 100 } };
        if (msg.action === 'focusCheck') return { focused: true };
        if (msg.action === 'measureResidue') return { residue: '' };
        if (msg.action === 'verifyComposer') return { ok: true };
        if (msg.action === 'locateSubmit') return { ok: true, rect: { x: 999, y: 999 } };
        if (msg.action === 'fillPrompt') {
          providerSubmitCallsB += 1;
          return { submitted: true };
        }
        return { ok: true };
      },
      onDebuggerCommand: (method, params) => {
        if (method === 'Input.dispatchMouseEvent' && params.type === 'mousePressed' && params.x === 999 && params.y === 999) {
          providerSubmitCallsB += 1;
        }
      },
    });

    await vmB.exports.processNext(56);
    const queueB = await vmB.exports.getQueue();
    assert.equal(providerSubmitCallsB, 0, 'Extension MUST NOT click Generate or fallback fillPrompt when /jobs/begin-submit is unreachable');
    assert.equal(queueB.items[0].status, 'paused');
    assert.equal(queueB.items[0].lastErrorCode, 'BRIDGE_UNREACHABLE');
    assert.equal(queueB.running, false);
    assert.equal(queueB.status, 'paused');
  });

  test('V311-F06: Mid-batch fault injection rolls back 100% atomically (0 partial batches & 0 partial jobs) and retry with same idempotencyKey commits 2/2 cleanly', () => {
    const dir = makeTempDir('film-core-v311-f06-');
    const dbPath = path.join(dir, 'f06_atomic.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');

    const probeScript = `
      const bridge = require(${JSON.stringify(CANONICAL_BRIDGE)});
      const { submitScenesBatch, getRuntime } = bridge;
      const input = {
        mode: 'image',
        projectId: 'proj_f06',
        providerProjectId: 'flow_f06',
        accountId: 'acct_f06',
        idempotencyKey: 'idem_v311_f06_atomic',
        prompts: [
          'SHOT_001: First atomic batch prompt',
          'SHOT_002: Second atomic batch prompt',
        ],
      };

      // 1. Fault right after job 1 of 2 inside the single atomic transaction (op index 6)
      let faultCode = null;
      try {
        submitScenesBatch(input, { actor: 'qa_f06', simulateMidBatchErrorAt: 6 });
      } catch (e) {
        faultCode = e.code || e.message;
      }

      const { db } = getRuntime();
      const batchesAfterFault = Number(db.queryOne('SELECT COUNT(*) AS cnt FROM batches').cnt);
      const jobsAfterFault = Number(db.queryOne('SELECT COUNT(*) AS cnt FROM generation_jobs').cnt);

      // 2. Retry with identical idempotencyKey succeeds cleanly with 2/2 jobs
      const retryRes = submitScenesBatch(input, { actor: 'qa_f06' });
      const batchesAfterRetry = Number(db.queryOne('SELECT COUNT(*) AS cnt FROM batches').cnt);
      const jobsAfterRetry = Number(db.queryOne('SELECT COUNT(*) AS cnt FROM generation_jobs').cnt);

      // 3. Re-calling with same key returns idempotent=true with all 2 jobIds
      const dedupRes = submitScenesBatch(input, { actor: 'qa_f06' });

      // 4. Incomplete legacy batch row (QUEUED with empty jobIds & 0 DB jobs) fails closed with 409 BATCH_INCOMPLETE_RECOVERY_REQUIRED
      const nowIso = new Date().toISOString();
      const partialInput = { ...input, idempotencyKey: 'idem_v311_f06_incomplete' };
      const goodPayloadHash = db.queryOne('SELECT payload_hash FROM batches WHERE idempotency_key = ?', [input.idempotencyKey]).payload_hash;
      db.run(
        \`INSERT INTO batches (batch_id, project_id, provider_project_id, account_id, idempotency_key, payload_hash, mode, status, total_jobs, payload_json, created_at, updated_at)
         VALUES ('b_corrupt_partial', 'proj_f06', 'flow_f06', 'acct_f06', ?, ?, 'image', 'QUEUED', 2, '{"jobIds":[]}', ?, ?)\`,
        [partialInput.idempotencyKey, goodPayloadHash, nowIso, nowIso]
      );
      let incompleteErr = null;
      try {
        submitScenesBatch(partialInput, { actor: 'qa_f06' });
      } catch (e) {
        incompleteErr = { status: e.status, code: e.code };
      }

      console.log(JSON.stringify({
        faultCode,
        batchesAfterFault,
        jobsAfterFault,
        retryOk: retryRes.ok,
        retryIdempotent: Boolean(retryRes.idempotent),
        retryJobIdsCount: retryRes.jobIds.length,
        batchesAfterRetry,
        jobsAfterRetry,
        dedupIdempotent: Boolean(dedupRes.idempotent),
        dedupJobIdsCount: dedupRes.jobIds.length,
        incompleteErr,
      }));
    `;

    const stdout = execFileSync(process.execPath, ['-e', probeScript], {
      encoding: 'utf8',
      windowsHide: true,
      env: {
        ...process.env,
        FILM_CORE_DB_PATH: dbPath,
        FLOW_CORPUS_PATH: corpusPath,
        FLOW_PROJECTS_ROOT: dir,
        FLOW_BRIDGE_PORT: '18906',
      },
    });
    const out = JSON.parse(stdout.trim());
    assert.ok(out.faultCode, 'Expected simulated mid-batch fault to throw');
    assert.equal(out.batchesAfterFault, 0, 'Mid-batch fault MUST leave 0 partial batches rows');
    assert.equal(out.jobsAfterFault, 0, 'Mid-batch fault MUST leave 0 partial generation_jobs rows');
    assert.equal(out.retryOk, true);
    assert.equal(out.retryIdempotent, false);
    assert.equal(out.retryJobIdsCount, 2);
    assert.equal(out.batchesAfterRetry, 1);
    assert.equal(out.jobsAfterRetry, 2);
    assert.equal(out.dedupIdempotent, true);
    assert.equal(out.dedupJobIdsCount, 2);
    assert.equal(out.incompleteErr?.status, 409);
    assert.equal(out.incompleteErr?.code, 'BATCH_INCOMPLETE_RECOVERY_REQUIRED');
  });

  test('V311-F07: Modifying 1 byte of a reference PNG at the same path & re-pushing with same idempotencyKey MUST reject 409 IDEMPOTENCY_CONFLICT', async () => {
    const dir = makeTempDir('film-core-v311-f07-');
    const dbPath = path.join(dir, 'f07_idem.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();
    const refPath = path.join(dir, 'bruno_mutable_ref.png');

    const pngV1 = makeValidTestPngBuffer(8, 8, 0x41);
    const pngV2 = makeValidTestPngBuffer(8, 8, 0x42);
    fs.writeFileSync(refPath, pngV1);
    const shaV1 = crypto.createHash('sha256').update(pngV1).digest('hex');
    const shaV2 = crypto.createHash('sha256').update(pngV2).digest('hex');
    assert.notEqual(shaV1, shaV2);

    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      projectsRoot: dir,
    });

    try {
      const baseBody = {
        mode: 'image',
        prompts: ['SHOT_001: Bruno F07 byte-fingerprinted reference'],
        referenceImages: [[refPath]],
        projectId: 'proj_f07',
        providerProjectId: 'flow_f07',
        accountId: 'acct_f07',
        idempotencyKey: 'idem_v311_f07_fixed',
      };

      // 1. Initial push succeeds with V1 sha256
      const push1 = await httpRequestJson(port, 'POST', '/push', { body: baseBody });
      assert.equal(push1.status, 200);
      assert.equal(push1.json.requiredAssetsByShot[0][0].sha256, shaV1);
      assert.equal(push1.json.requiredAssetsByShot[0][0].asset_revision, 1);

      // 2. Modify PNG bytes at the EXACT SAME path & re-push with SAME idempotencyKey -> MUST reject 409 IDEMPOTENCY_CONFLICT!
      fs.writeFileSync(refPath, pngV2);
      const pushConflict = await httpRequestJson(port, 'POST', '/push', { body: baseBody });
      assert.equal(
        pushConflict.status,
        409,
        `Expected 409 IDEMPOTENCY_CONFLICT on modified ref bytes, got ${pushConflict.status}: ${JSON.stringify(pushConflict.json)}`
      );
      assert.equal(pushConflict.json.ok, false);
      assert.equal(pushConflict.json.code, ERROR_CODES.IDEMPOTENCY_CONFLICT);

      // 3. Intentional retake with NEW idempotencyKey succeeds with new shaV2 & asset_revision=2
      const pushRetake = await httpRequestJson(port, 'POST', '/push', {
        body: { ...baseBody, idempotencyKey: 'idem_v311_f07_retake_v2' },
      });
      assert.equal(pushRetake.status, 200);
      assert.equal(pushRetake.json.requiredAssetsByShot[0][0].sha256, shaV2);
      assert.equal(pushRetake.json.requiredAssetsByShot[0][0].asset_revision, 2);
    } finally {
      await killChildAndWait(srv.child);
    }
  });

  test('V311-F08: Account max_concurrency=1 holds slot across SUBMITTED, UNKNOWN, AND REVIEW_REQUIRED until terminal reconciliation (OUTPUT_READY or CANCEL_CONFIRMED_NOT_SUBMITTED)', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T19:00:00Z');
    fx.accountPolicy.upsertAccount({
      account_id: 'acct_f08',
      max_concurrency: 1,
      min_spacing_sec: 0,
      now: t0,
    });

    const jobA = fx.jobService.createJob({
      project_id: 'ep_f08',
      provider_project_id: 'flow_f08_a',
      account_id: 'acct_f08',
      shot_id: 'SHOT_001',
      prompt: 'Shot A concurrency lock, no background music',
      idempotency_key: 'idem_f08_a',
      now: t0,
    }).job;
    const jobB = fx.jobService.createJob({
      project_id: 'ep_f08',
      provider_project_id: 'flow_f08_b',
      account_id: 'acct_f08',
      shot_id: 'SHOT_002',
      prompt: 'Shot B waiting for slot, no background music',
      idempotency_key: 'idem_f08_b',
      now: t0,
    }).job;

    // 1. Move Job A to SUBMITTED -> Profile B MUST be blocked (RATE_LIMITED)
    const leaseA = fx.jobService.claimLease({ job_id: jobA.job_id, profile_id: 'prof_A', now: t0 + 1000 });
    assert.equal(leaseA.ok, true);
    const grantA = fx.jobService.requestSubmitGrant({ job_id: jobA.job_id, profile_id: 'prof_A', lease_epoch: leaseA.lease_epoch, now: t0 + 2000 });
    assert.equal(grantA.ok, true);
    const beginA = fx.jobService.beginSubmit({ job_id: jobA.job_id, profile_id: 'prof_A', lease_epoch: leaseA.lease_epoch, submit_grant_id: grantA.submit_grant_id, now: t0 + 3000 });
    assert.equal(beginA.ok, true);
    const subA = fx.jobService.recordSubmitResult({
      job_id: jobA.job_id,
      lease_epoch: leaseA.lease_epoch,
      outcome: 'SUBMITTED',
      provider_operation_id: 'op_f08_sub_a',
      now: t0 + 4000,
    });
    assert.equal(subA.ok, true);
    assert.equal(subA.job.status, 'SUBMITTED');

    const claimWhileSubmitted = fx.jobService.claimLease({ job_id: jobB.job_id, profile_id: 'prof_B', now: t0 + 5000 });
    assert.equal(claimWhileSubmitted.ok, false, 'Job A in SUBMITTED MUST still hold account concurrency slot');
    assert.equal(claimWhileSubmitted.code, ERROR_CODES.RATE_LIMITED);

    // 2. Release Job A via OUTPUT_READY -> Profile B can now claim Job B
    const doneA = fx.jobService.transitionJob({ job_id: jobA.job_id, to_state: 'OUTPUT_READY', now: t0 + 6000 });
    assert.equal(doneA.ok, true);

    const leaseB = fx.jobService.claimLease({ job_id: jobB.job_id, profile_id: 'prof_B', now: t0 + 7000 });
    assert.equal(leaseB.ok, true);

    // 3. Move Job B to UNKNOWN (timeout during SUBMITTING) -> Job C on Profile A MUST STILL be blocked!
    const jobC = fx.jobService.createJob({
      project_id: 'ep_f08',
      provider_project_id: 'flow_f08_c',
      account_id: 'acct_f08',
      shot_id: 'SHOT_003',
      prompt: 'Shot C blocked by UNKNOWN, no background music',
      idempotency_key: 'idem_f08_c',
      now: t0 + 7500,
    }).job;

    const grantB = fx.jobService.requestSubmitGrant({ job_id: jobB.job_id, profile_id: 'prof_B', lease_epoch: leaseB.lease_epoch, now: t0 + 8000 });
    assert.equal(grantB.ok, true);
    const beginB = fx.jobService.beginSubmit({ job_id: jobB.job_id, profile_id: 'prof_B', lease_epoch: leaseB.lease_epoch, submit_grant_id: grantB.submit_grant_id, now: t0 + 9000 });
    assert.equal(beginB.ok, true);
    const unkB = fx.jobService.recordSubmitResult({
      job_id: jobB.job_id,
      lease_epoch: leaseB.lease_epoch,
      outcome: 'TIMEOUT',
      now: t0 + 10_000,
    });
    assert.equal(unkB.ok, true);
    assert.equal(unkB.job.status, 'UNKNOWN');

    const claimWhileUnknown = fx.jobService.claimLease({ job_id: jobC.job_id, profile_id: 'prof_A', now: t0 + 11_000 });
    assert.equal(claimWhileUnknown.ok, false, 'Job B in UNKNOWN MUST still hold account concurrency slot');
    assert.equal(claimWhileUnknown.code, ERROR_CODES.RATE_LIMITED);

    // 4. V3.2 D05 (R346-03): Reconcile Job B -> REVIEW_REQUIRED MUST RETAIN slot (Profile A stays RATE_LIMITED)!
    const recB = fx.reconcileService.reconcileUnknownJob({
      job_id: jobB.job_id,
      providerEvidence: [],
      now: t0 + 12_000,
    });
    assert.equal(recB.resolution, 'REVIEW_REQUIRED');
    assert.equal(recB.slot_retained, true);

    const claimWhileReviewRequired = fx.jobService.claimLease({ job_id: jobC.job_id, profile_id: 'prof_A', now: t0 + 12_500 });
    assert.equal(claimWhileReviewRequired.ok, false, 'Job B in REVIEW_REQUIRED MUST retain account concurrency slot');
    assert.equal(claimWhileReviewRequired.code, ERROR_CODES.RATE_LIMITED);

    // 5. Terminal audited resolution (CANCEL_CONFIRMED_NOT_SUBMITTED with evidence_ref) releases slot -> Profile A claims Job C!
    const resolveB = fx.reconcileService.resolveReviewRequired({
      job_id: jobB.job_id,
      decision: 'CANCEL_CONFIRMED_NOT_SUBMITTED',
      actor: 'qa_operator',
      reason: 'Confirmed in provider dashboard that job B was never submitted',
      evidence_ref: 'ev_f08_provider_not_submitted_001',
      now: t0 + 13_000,
    });
    assert.equal(resolveB.ok, true, `resolveReviewRequired failed: ${JSON.stringify(resolveB)}`);
    assert.equal(resolveB.slot_released, true);
    assert.equal(resolveB.job.status, 'CANCELLED');

    const claimAfterRelease = fx.jobService.claimLease({ job_id: jobC.job_id, profile_id: 'prof_A', now: t0 + 13_500 });
    assert.equal(claimAfterRelease.ok, true, 'Slot MUST be released once REVIEW_REQUIRED resolves terminally');
  });

  test('V311-F09: Credits-only ACTUAL preserves USD reservation exposure against hard cap AND live bridge requestSubmitGrant enforces budget hard-cap with real budget_reservation_id & HTTP 402', async () => {
    // Part (a): Direct CostLedgerService credits-only ACTUAL exposure lock
    const fx = createRuntimeFixture();
    const ledger = new CostLedgerService(fx.db);
    ledger.setBudgetPolicy({
      project_id: 'proj_f09_unit',
      episode_id: 'EP_F09',
      currency: 'USD',
      hard_cap_amount: 1.0,
      unknown_exposure_estimate: 0.8,
    });

    const r1 = ledger.reserveForJob({
      project_id: 'proj_f09_unit',
      episode_id: 'EP_F09',
      shot_id: 'SHOT_001',
      idempotency_key: 'f09_unit_job1',
      estimate_amount: 0.8,
      currency: 'USD',
      provider_credits_estimated: 5,
      credit_unit: 'veo_credits',
    });
    assert.equal(r1.ok, true);

    // Record credits-only ACTUAL (actual_amount: null, provider_credits_actual: 5) -> MUST NOT drop $0.80 exposure!
    const actCreditsOnly = ledger.recordActualOrAdjustment({
      idempotency_key: 'f09_unit_job1_credits_only',
      adjustment_of_event_id: r1.cost_event.cost_event_id,
      actual_amount: null,
      currency: 'USD',
      provider_credits_actual: 5,
      credit_unit: 'veo_credits',
      usage_source: 'provider_credit_counter',
    });
    assert.equal(actCreditsOnly.ok, true);
    assert.equal(actCreditsOnly.cost_event.actual_amount, null);

    // Job 2 reserve $0.80 ($0.80 + $0.80 > $1.00 cap) -> MUST FAIL BUDGET_EXCEEDED!
    const r2 = ledger.reserveForJob({
      project_id: 'proj_f09_unit',
      episode_id: 'EP_F09',
      shot_id: 'SHOT_002',
      idempotency_key: 'f09_unit_job2',
      estimate_amount: 0.8,
      currency: 'USD',
    });
    assert.equal(r2.ok, false);
    assert.equal(r2.code, ERROR_CODES.BUDGET_EXCEEDED);

    const repUnit = ledger.getEpisodeCostReport({ project_id: 'proj_f09_unit', episode_id: 'EP_F09' });
    assert.equal(repUnit.pending_estimates_by_currency.USD, 0.8);
    assert.equal(repUnit.total_projected_by_currency.USD, 0.8);

    // Part (b): Live mcpb/server/flow-bridge.js budget policy + requestSubmitGrant reservation & HTTP 402 enforcement
    const dir = makeTempDir('film-core-v311-f09-live-');
    const dbPath = path.join(dir, 'f09_live.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();
    const token = 'v311_f09_token';
    const authHeaders = { 'X-Studio-Bridge-Token': token };

    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      token,
      projectsRoot: dir,
    });

    try {
      const polRes = await httpRequestJson(port, 'POST', '/budget/policy', {
        headers: authHeaders,
        body: {
          project_id: 'proj_f09_live',
          episode_id: 'EP_F09',
          currency: 'USD',
          hard_cap_amount: 1.0,
          unknown_exposure_estimate: 0.8,
        },
      });
      assert.equal(polRes.status, 200, `POST /budget/policy failed: ${JSON.stringify(polRes.json)}`);

      // Push 2 jobs on separate accounts sharing the same project+episode $1.00 hard cap
      const push1 = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          projectId: 'proj_f09_live',
          providerProjectId: 'flow_f09_live',
          episodeId: 'EP_F09',
          accountId: 'acct_f09_1',
          idempotencyKey: 'idem_f09_live_1',
          prompts: ['SHOT_001: Budget test job 1'],
        },
      });
      assert.equal(push1.status, 200);
      const job1Id = push1.json.jobIds[0];

      const push2 = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          projectId: 'proj_f09_live',
          providerProjectId: 'flow_f09_live',
          episodeId: 'EP_F09',
          accountId: 'acct_f09_2',
          idempotencyKey: 'idem_f09_live_2',
          prompts: ['SHOT_002: Budget test job 2'],
        },
      });
      assert.equal(push2.status, 200);
      const job2Id = push2.json.jobIds[0];

      // Job 1 lease + requestSubmitGrant ($0.80) -> SUCCEEDS with real non-null budget_reservation_id!
      const lease1 = await httpRequestJson(port, 'POST', '/jobs/claim-lease', {
        headers: authHeaders,
        body: { job_id: job1Id, profile_id: 'prof_f09_1' },
      });
      assert.equal(lease1.status, 200);

      const grant1 = await httpRequestJson(port, 'POST', '/jobs/submit-grant', {
        headers: authHeaders,
        body: {
          job_id: job1Id,
          profile_id: 'prof_f09_1',
          lease_epoch: lease1.json.lease_epoch,
          project_id: 'proj_f09_live',
          provider_project_id: 'flow_f09_live',
          estimate_amount: 0.8,
          currency: 'USD',
        },
      });
      assert.equal(grant1.status, 200, `Expected grant1 200, got ${grant1.status}: ${JSON.stringify(grant1.json)}`);
      assert.ok(grant1.json.budget_reservation_id, 'Expected non-null budget_reservation_id on SubmitGrant');
      assert.equal(grant1.json.grant.budget_reservation_id, grant1.json.budget_reservation_id);
      const grant1Schema = validateV31Contract('SubmitGrant', grant1.json.grant);
      assert.equal(grant1Schema.ok, true, `SubmitGrant schema errors: ${grant1Schema.errors.join('; ')}`);

      // Job 2 lease + requestSubmitGrant ($0.80) -> MUST FAIL CLOSED with HTTP 402 BUDGET_EXCEEDED!
      const lease2 = await httpRequestJson(port, 'POST', '/jobs/claim-lease', {
        headers: authHeaders,
        body: { job_id: job2Id, profile_id: 'prof_f09_2' },
      });
      assert.equal(lease2.status, 200);

      const grant2 = await httpRequestJson(port, 'POST', '/jobs/submit-grant', {
        headers: authHeaders,
        body: {
          job_id: job2Id,
          profile_id: 'prof_f09_2',
          lease_epoch: lease2.json.lease_epoch,
          project_id: 'proj_f09_live',
          provider_project_id: 'flow_f09_live',
          estimate_amount: 0.8,
          currency: 'USD',
        },
      });
      assert.equal(grant2.status, 402, `Expected HTTP 402 BUDGET_EXCEEDED on grant2, got ${grant2.status}: ${JSON.stringify(grant2.json)}`);
      assert.equal(grant2.json.ok, false);
      assert.equal(grant2.json.code, ERROR_CODES.BUDGET_EXCEEDED);

      // GET /budget/report confirms projected exposure remains $0.80
      const repLive = await httpRequestJson(port, 'GET', '/budget/report?projectId=proj_f09_live&episodeId=EP_F09', {
        headers: authHeaders,
      });
      assert.equal(repLive.status, 200);
      assert.equal(repLive.json.total_projected_by_currency.USD, 0.8);
    } finally {
      await killChildAndWait(srv.child);
    }
  });
});

describe('V3.1.1 Round 2 Red-Team Regression Locks — Runtime, Bridge & Extension (MAJ-01, MAJ-02, MIN-03..04)', () => {
  test('V311-R1-MAJ01: Unconfigured currency bypass -> 409 BUDGET_CURRENCY_POLICY_MISMATCH, null/cross job reservation -> RESERVATION_JOB_MISMATCH, ACTUAL-closed -> RESERVATION_ALREADY_CLOSED, bound -> RESERVATION_ALREADY_BOUND', async () => {
    // 1. Live bridge: USD-capped project rejects unconfigured currency "EUR" with 409 BUDGET_CURRENCY_POLICY_MISMATCH
    const dir = makeTempDir('film-core-v311-r1-maj01-');
    const dbPath = path.join(dir, 'r1_maj01.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();
    const token = 'r1_maj01_token';
    const authHeaders = { 'X-Studio-Bridge-Token': token };

    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      token,
      projectsRoot: dir,
    });
    try {
      const polRes = await httpRequestJson(port, 'POST', '/budget/policy', {
        headers: authHeaders,
        body: {
          project_id: 'proj_r1_maj01',
          episode_id: 'EP_R1_MAJ01',
          currency: 'USD',
          hard_cap_amount: 1.0,
          unknown_exposure_estimate: 0.8,
        },
      });
      assert.equal(polRes.status, 200);

      const pushRes = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          projectId: 'proj_r1_maj01',
          providerProjectId: 'flow_r1_maj01',
          episodeId: 'EP_R1_MAJ01',
          accountId: 'acct_r1_maj01',
          idempotencyKey: 'idem_r1_maj01_eur',
          prompts: ['SHOT_001: EUR currency bypass attempt on USD cap'],
        },
      });
      assert.equal(pushRes.status, 200);
      const liveJobId = pushRes.json.jobIds[0];

      const leaseLive = await httpRequestJson(port, 'POST', '/jobs/claim-lease', {
        headers: authHeaders,
        body: { job_id: liveJobId, profile_id: 'prof_r1_m01' },
      });
      assert.equal(leaseLive.status, 200);

      const eurGrant = await httpRequestJson(port, 'POST', '/jobs/submit-grant', {
        headers: authHeaders,
        body: {
          job_id: liveJobId,
          profile_id: 'prof_r1_m01',
          lease_epoch: leaseLive.json.lease_epoch,
          project_id: 'proj_r1_maj01',
          provider_project_id: 'flow_r1_maj01',
          estimate_amount: 0.1,
          currency: 'EUR',
        },
      });
      assert.equal(eurGrant.status, 409, `Expected 409 BUDGET_CURRENCY_POLICY_MISMATCH, got ${eurGrant.status}: ${JSON.stringify(eurGrant.json)}`);
      assert.equal(eurGrant.json.ok, false);
      assert.equal(eurGrant.json.code, 'BUDGET_CURRENCY_POLICY_MISMATCH');
    } finally {
      await killChildAndWait(srv.child);
    }

    // 2. Direct JobService + CostLedgerService reservation binding & closure checks
    const fx = createRuntimeFixture();
    const costLedger = new CostLedgerService(fx.db);
    const jobSvc = new JobService(fx.db, {
      accountPolicy: fx.accountPolicy,
      assetService: fx.assetService,
      costLedger,
    });
    const t0 = Date.parse('2026-12-06T20:00:00Z');
    fx.accountPolicy.upsertAccount({ account_id: 'acct_r1_resv', max_concurrency: 5, min_spacing_sec: 0, now: t0 });
    costLedger.setBudgetPolicy({
      project_id: 'proj_r1_resv',
      episode_id: 'EP_R1_RESV',
      currency: 'USD',
      hard_cap_amount: 5.0,
      unknown_exposure_estimate: 0.5,
      now: t0,
    });

    const job1 = jobSvc.createJob({
      project_id: 'proj_r1_resv',
      provider_project_id: 'flow_r1_resv',
      episode_id: 'EP_R1_RESV',
      account_id: 'acct_r1_resv',
      shot_id: 'SHOT_001',
      prompt: 'Job 1 reservation guard, no background music',
      idempotency_key: 'idem_r1_resv_j1',
      now: t0,
    }).job;
    const job2 = jobSvc.createJob({
      project_id: 'proj_r1_resv',
      provider_project_id: 'flow_r1_resv',
      episode_id: 'EP_R1_RESV',
      account_id: 'acct_r1_resv',
      shot_id: 'SHOT_002',
      prompt: 'Job 2 reservation guard, no background music',
      idempotency_key: 'idem_r1_resv_j2',
      now: t0,
    }).job;

    const l1 = jobSvc.claimLease({ job_id: job1.job_id, profile_id: 'prof_1', now: t0 + 1000 });
    const l2 = jobSvc.claimLease({ job_id: job2.job_id, profile_id: 'prof_2', now: t0 + 1000 });
    assert.equal(l1.ok, true);
    assert.equal(l2.ok, true);

    // (a) Reusing job_id: null reservation -> RESERVATION_JOB_MISMATCH
    const nullJobResv = costLedger.reserveForJob({
      project_id: 'proj_r1_resv',
      episode_id: 'EP_R1_RESV',
      job_id: null,
      idempotency_key: 'resv_null_job_id',
      estimate_amount: 0.5,
      currency: 'USD',
      now: t0 + 1500,
    });
    assert.equal(nullJobResv.ok, true);
    const grantNullJob = jobSvc.requestSubmitGrant({
      job_id: job1.job_id,
      profile_id: 'prof_1',
      lease_epoch: l1.lease_epoch,
      budget_reservation_id: nullJobResv.cost_event.cost_event_id,
      now: t0 + 2000,
    });
    assert.equal(grantNullJob.ok, false);
    assert.equal(grantNullJob.status, 409);
    assert.equal(grantNullJob.code, 'RESERVATION_JOB_MISMATCH');

    // (b) Reusing ACTUAL-closed reservation -> RESERVATION_ALREADY_CLOSED
    const closedResv = costLedger.reserveForJob({
      project_id: 'proj_r1_resv',
      episode_id: 'EP_R1_RESV',
      job_id: job1.job_id,
      idempotency_key: 'resv_for_actual_close',
      estimate_amount: 0.5,
      currency: 'USD',
      now: t0 + 2500,
    });
    assert.equal(closedResv.ok, true);
    const actClose = costLedger.recordActualOrAdjustment({
      idempotency_key: 'act_close_r1_m01',
      adjustment_of_event_id: closedResv.cost_event.cost_event_id,
      actual_amount: 0.5,
      currency: 'USD',
      now: t0 + 2600,
    });
    assert.equal(actClose.ok, true);

    const grantClosed = jobSvc.requestSubmitGrant({
      job_id: job1.job_id,
      profile_id: 'prof_1',
      lease_epoch: l1.lease_epoch,
      budget_reservation_id: closedResv.cost_event.cost_event_id,
      now: t0 + 3000,
    });
    assert.equal(grantClosed.ok, false);
    assert.equal(grantClosed.status, 409);
    assert.equal(grantClosed.code, 'RESERVATION_ALREADY_CLOSED');

    // (c) Reusing bound reservation across jobs -> RESERVATION_JOB_MISMATCH & RESERVATION_ALREADY_BOUND
    const validResvJ1 = costLedger.reserveForJob({
      project_id: 'proj_r1_resv',
      episode_id: 'EP_R1_RESV',
      job_id: job1.job_id,
      idempotency_key: 'resv_valid_j1_bind',
      estimate_amount: 0.5,
      currency: 'USD',
      now: t0 + 3500,
    });
    assert.equal(validResvJ1.ok, true);
    const grantJ1Ok = jobSvc.requestSubmitGrant({
      job_id: job1.job_id,
      profile_id: 'prof_1',
      lease_epoch: l1.lease_epoch,
      budget_reservation_id: validResvJ1.cost_event.cost_event_id,
      now: t0 + 3600,
    });
    assert.equal(grantJ1Ok.ok, true);
    assert.equal(grantJ1Ok.budget_reservation_id, validResvJ1.cost_event.cost_event_id);

    // Passing job1's bound reservation to job2 -> RESERVATION_JOB_MISMATCH
    const grantCrossJob = jobSvc.requestSubmitGrant({
      job_id: job2.job_id,
      profile_id: 'prof_2',
      lease_epoch: l2.lease_epoch,
      budget_reservation_id: validResvJ1.cost_event.cost_event_id,
      now: t0 + 3700,
    });
    assert.equal(grantCrossJob.ok, false);
    assert.equal(grantCrossJob.code, 'RESERVATION_JOB_MISMATCH');

    // Reservation matching job2's job_id that is ALREADY bound on another job's SUBMIT_GRANT_ISSUED -> RESERVATION_ALREADY_BOUND
    const boundElsewhereResv = costLedger.reserveForJob({
      project_id: 'proj_r1_resv',
      episode_id: 'EP_R1_RESV',
      job_id: job2.job_id,
      idempotency_key: 'resv_already_bound_elsewhere',
      estimate_amount: 0.5,
      currency: 'USD',
      now: t0 + 3800,
    });
    assert.equal(boundElsewhereResv.ok, true);
    const evBind = fx.db.buildLogEventOp({
      event_type: 'SUBMIT_GRANT_ISSUED',
      entity_type: 'job',
      entity_id: job1.job_id,
      to_state: 'LEASED',
      actor: 'prof_1',
      reason: 'simulate_already_bound_grant',
      payload: { budget_reservation_id: boundElsewhereResv.cost_event.cost_event_id },
      now: t0 + 3850,
    });
    assert.equal(fx.db.tx([evBind.op]).ok, true);

    const grantAlreadyBound = jobSvc.requestSubmitGrant({
      job_id: job2.job_id,
      profile_id: 'prof_2',
      lease_epoch: l2.lease_epoch,
      budget_reservation_id: boundElsewhereResv.cost_event.cost_event_id,
      now: t0 + 3900,
    });
    assert.equal(grantAlreadyBound.ok, false);
    assert.equal(grantAlreadyBound.status, 409);
    assert.equal(grantAlreadyBound.code, 'RESERVATION_ALREADY_BOUND');
  });

  test('V311-R1-MAJ02: Legacy /command-result ready[] without evidence rejects VERIFICATION_EVIDENCE_REQUIRED (stays WAIT_ASSETS) while real evidence transitions READY; MIN-03 CREATED batch -> 409; MIN-04 remote submit_job enforces fail-closed lease/grant/begin-submit', async () => {
    // 1. MAJ-02 on live mcpb/server/flow-bridge.js
    const dir = makeTempDir('film-core-v311-r1-maj02-');
    const dbPath = path.join(dir, 'r1_maj02.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const port = await getFreePort();
    const token = 'r1_maj02_token';
    const authHeaders = { 'X-Studio-Bridge-Token': token };

    const pngB = path.join(dir, 'ref_r1_maj02.png');
    const pngBBuf = makeValidTestPngBuffer(8, 8, 0x63);
    fs.writeFileSync(pngB, pngBBuf);
    const shaB = crypto.createHash('sha256').update(pngBBuf).digest('hex');

    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      token,
      projectsRoot: dir,
    });
    try {
      const pushRes = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          prompts: ['SHOT_001: MAJ-02 legacy ready[] zero-evidence rejection test'],
          referenceImages: [[pngB]],
          projectId: 'proj_r1_m02',
          providerProjectId: 'flow_r1_m02',
          accountId: 'acct_r1_m02',
          idempotencyKey: 'idem_r1_m02_wait',
        },
      });
      assert.equal(pushRes.status, 200);
      const jobId = pushRes.json.jobIds[0];

      const cmd1 = await httpRequestJson(port, 'POST', '/command', {
        headers: authHeaders,
        body: {
          action: 'preupload_assets',
          target_profile_id: 'prof_m02',
          target_account_id: 'acct_r1_m02',
          target_project_id: 'flow_r1_m02',
          args: { files: [pngB], projectId: 'flow_r1_m02', accountId: 'acct_r1_m02' },
        },
      });
      assert.equal(cmd1.status, 200);

      // Legacy result.ready: [pngB] with ZERO evidence -> VERIFICATION_EVIDENCE_REQUIRED, job MUST stay WAIT_ASSETS!
      const noEvRes = await httpRequestJson(port, 'POST', '/command-result', {
        headers: authHeaders,
        body: {
          command_id: cmd1.json.command.command_id,
          profile_id: 'prof_m02',
          status: 'SUCCEEDED',
          result: { ok: true, ready: [pngB] },
        },
      });
      assert.equal(noEvRes.status, 200);
      assert.equal(noEvRes.json.asset_uploads_recorded?.length || 0, 0);
      assert.ok(
        Array.isArray(noEvRes.json.asset_upload_errors) &&
          noEvRes.json.asset_upload_errors.some((e) => e.code === 'VERIFICATION_EVIDENCE_REQUIRED'),
        `Expected VERIFICATION_EVIDENCE_REQUIRED, got ${JSON.stringify(noEvRes.json)}`
      );

      const jobStillWaiting = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobId)}`);
      assert.equal(jobStillWaiting.json.job.status, 'WAIT_ASSETS');

      // V3.2 D06 (R346-02): Legacy result.ready: [pngB] with filename-only evidence_ref lacking hash/op proof MUST be rejected BYTE_VERIFICATION_REQUIRED!
      const cmdUnverified = await httpRequestJson(port, 'POST', '/command', {
        headers: authHeaders,
        body: {
          action: 'preupload_assets',
          target_profile_id: 'prof_m02',
          target_account_id: 'acct_r1_m02',
          target_project_id: 'flow_r1_m02',
          args: { files: [pngB], projectId: 'flow_r1_m02', accountId: 'acct_r1_m02' },
        },
      });
      assert.equal(cmdUnverified.status, 200);
      const unverifiedEvRes = await httpRequestJson(port, 'POST', '/command-result', {
        headers: authHeaders,
        body: {
          command_id: cmdUnverified.json.command.command_id,
          profile_id: 'prof_m02',
          status: 'SUCCEEDED',
          evidence_ref: 'dom://flow/flow_r1_m02/gallery/verified-ref-001',
          result: { ok: true, ready: [pngB] },
        },
      });
      assert.equal(unverifiedEvRes.status, 200);
      assert.equal(unverifiedEvRes.json.asset_uploads_recorded?.length || 0, 0);
      assert.ok(
        Array.isArray(unverifiedEvRes.json.asset_upload_errors) &&
          unverifiedEvRes.json.asset_upload_errors.some((e) => e.code === 'BYTE_VERIFICATION_REQUIRED'),
        `Expected BYTE_VERIFICATION_REQUIRED for filename-only evidence_ref, got ${JSON.stringify(unverifiedEvRes.json)}`
      );
      const jobStillWaitingUnverified = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobId)}`);
      assert.equal(jobStillWaitingUnverified.json.job.status, 'WAIT_ASSETS');

      // Now submit legacy result.ready: [pngB] WITH byte-verified hash+op bound evidence_ref -> transitions WAIT_ASSETS -> READY!
      const cmd2 = await httpRequestJson(port, 'POST', '/command', {
        headers: authHeaders,
        body: {
          action: 'preupload_assets',
          target_profile_id: 'prof_m02',
          target_account_id: 'acct_r1_m02',
          target_project_id: 'flow_r1_m02',
          args: { files: [pngB], projectId: 'flow_r1_m02', accountId: 'acct_r1_m02' },
        },
      });
      assert.equal(cmd2.status, 200);

      const withEvRes = await httpRequestJson(port, 'POST', '/command-result', {
        headers: authHeaders,
        body: {
          command_id: cmd2.json.command.command_id,
          profile_id: 'prof_m02',
          status: 'SUCCEEDED',
          evidence_ref: `dom://flow/flow_r1_m02/gallery/verified-ref-001?op=upop_r1_m02_001&sha256=${shaB.slice(0, 12)}`,
          result: { ok: true, ready: [pngB] },
        },
      });
      assert.equal(withEvRes.status, 200);
      assert.equal(withEvRes.json.asset_uploads_recorded?.length, 1);
      assert.equal(withEvRes.json.asset_uploads_recorded[0].status, 'READY');
      assert.ok(withEvRes.json.refresh?.transitioned_job_ids?.includes(jobId));

      const jobNowReady = await httpRequestJson(port, 'GET', `/jobs/${encodeURIComponent(jobId)}`);
      assert.equal(jobNowReady.json.job.status, 'READY');
    } finally {
      await killChildAndWait(srv.child);
    }

    // 2. MIN-03: CREATED incomplete batch row -> 409 BATCH_INCOMPLETE_RECOVERY_REQUIRED
    const min03Dir = makeTempDir('film-core-v311-r1-min03-');
    const min03Script = `
      const bridge = require(${JSON.stringify(CANONICAL_BRIDGE)});
      const { submitScenesBatch, getRuntime } = bridge;
      const baseInput = {
        mode: 'image',
        projectId: 'proj_min03',
        providerProjectId: 'flow_min03',
        accountId: 'acct_min03',
        idempotencyKey: 'idem_min03_seed',
        prompts: ['SHOT_001: Seed', 'SHOT_002: Seed'],
      };
      submitScenesBatch(baseInput, { actor: 'qa_min03' });
      const { db } = getRuntime();
      const goodHash = db.queryOne('SELECT payload_hash FROM batches WHERE idempotency_key = ?', [baseInput.idempotencyKey]).payload_hash;
      const nowIso = new Date().toISOString();
      const createdKey = 'idem_min03_created_incomplete';
      db.run(
        \`INSERT INTO batches (batch_id, project_id, provider_project_id, account_id, idempotency_key, payload_hash, mode, status, total_jobs, payload_json, created_at, updated_at)
         VALUES ('b_min03_created', 'proj_min03', 'flow_min03', 'acct_min03', ?, ?, 'image', 'CREATED', 2, '{"jobIds":[]}', ?, ?)\`,
        [createdKey, goodHash, nowIso, nowIso]
      );
      let errOut = null;
      try {
        submitScenesBatch({ ...baseInput, idempotencyKey: createdKey }, { actor: 'qa_min03' });
      } catch (e) {
        errOut = { status: e.status, code: e.code };
      }
      console.log(JSON.stringify(errOut));
    `;
    const min03Stdout = execFileSync(process.execPath, ['-e', min03Script], {
      encoding: 'utf8',
      windowsHide: true,
      env: {
        ...process.env,
        FILM_CORE_DB_PATH: path.join(min03Dir, 'min03.sqlite'),
        FLOW_CORPUS_PATH: path.join(min03Dir, 'corpus.jsonl'),
        FLOW_PROJECTS_ROOT: min03Dir,
        FLOW_BRIDGE_PORT: '18913',
      },
    });
    const min03Err = JSON.parse(min03Stdout.trim());
    assert.equal(min03Err.status, 409);
    assert.equal(min03Err.code, 'BATCH_INCOMPLETE_RECOVERY_REQUIRED');

    // 3. MIN-04: VM remote submit_job with jobId enforces claim-lease -> submit-grant -> begin-submit fail-closed (0 clicks when bridge unreachable/denied)
    const runMin04Scenario = async (scenario) => {
      let delivered = false;
      let providerClicks = 0;
      const lifecycleCalls = [];
      const cmdResults = [];

      const vmBg = loadBackgroundVm({
        initialTabs: [
          { id: 701, url: 'https://flow.google.com/project/flow_min04', status: 'complete', active: true, windowId: 1 },
        ],
        initialStorage: {
          settings: { bridgeEnabled: true, bridgeUrl: 'http://127.0.0.1:18765', bridgeToken: 'tok_min04' },
        },
        fetchImpl: async (url, opts) => {
          const u = String(url);
          if (u.includes('/pending')) {
            if (!delivered) {
              delivered = true;
              return {
                ok: true,
                status: 200,
                json: async () => ({
                  empty: true,
                  command: {
                    id: `cmd_min04_${scenario}`,
                    command_id: `cmd_min04_${scenario}`,
                    action: 'submit_job',
                    target_project_id: 'flow_min04',
                    target_account_id: 'acct_min04',
                    args: {
                      jobId: `job_min04_${scenario}`,
                      projectId: 'flow_min04',
                      internalProjectId: 'proj_min04',
                      accountId: 'acct_min04',
                      mode: 'video',
                      prompt: 'Bruno checks lantern, dialogue only, no background music',
                    },
                  },
                }),
              };
            }
            return { ok: true, status: 200, json: async () => ({ empty: true }) };
          }
          if (u.includes('/holds')) {
            return { ok: true, status: 200, json: async () => ({ ok: true, holds: [] }) };
          }
          if (u.includes('/jobs/claim-lease')) {
            lifecycleCalls.push('claim-lease');
            if (scenario === 'unreachable_lease') throw new Error('ECONNREFUSED claim-lease');
            return { ok: true, status: 200, json: async () => ({ ok: true, lease_epoch: 1 }) };
          }
          if (u.includes('/jobs/submit-grant')) {
            lifecycleCalls.push('submit-grant');
            if (scenario === 'denied_grant') {
              return { ok: false, status: 402, json: async () => ({ ok: false, code: 'BUDGET_EXCEEDED', error: 'cap reached' }) };
            }
            return { ok: true, status: 200, json: async () => ({ ok: true, submit_grant_id: 'sg_min04_1' }) };
          }
          if (u.includes('/jobs/begin-submit')) {
            lifecycleCalls.push('begin-submit');
            if (scenario === 'unreachable_begin') throw new Error('ECONNREFUSED begin-submit');
            return { ok: true, status: 200, json: async () => ({ ok: true }) };
          }
          if (u.includes('/jobs/submit-result')) {
            lifecycleCalls.push('submit-result');
            return { ok: true, status: 200, json: async () => ({ ok: true }) };
          }
          if (u.includes('/command-result')) {
            cmdResults.push(JSON.parse(opts.body));
            return { ok: true, status: 200, json: async () => ({ ok: true }) };
          }
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        },
        sendMessageImpl: async (_tabId, msg) => {
          if (!msg) return { ok: true };
          if (msg.action === 'locateComposer') return { ok: true, rect: { x: 100, y: 100 } };
          if (msg.action === 'focusCheck') return { focused: true };
          if (msg.action === 'measureResidue') return { residue: '' };
          if (msg.action === 'verifyComposer') return { ok: true };
          if (msg.action === 'locateSubmit') return { ok: true, rect: { x: 888, y: 888 } };
          if (msg.action === 'composerStatus') return { text: '' };
          if (msg.action === 'inspectComposerAttachments') return { alerts: [] };
          if (msg.action === 'fillPrompt') {
            providerClicks += 1;
            return { submitted: true };
          }
          return { ok: true };
        },
        onDebuggerCommand: (method, params) => {
          if (method === 'Input.dispatchMouseEvent' && params.type === 'mousePressed' && params.x === 888 && params.y === 888) {
            providerClicks += 1;
          }
        },
      });

      await vmBg.exports.pullFromBridge(true);
      return {
        providerClicks,
        lifecycleCalls,
        cmdResult: cmdResults.find((r) => (r.command_id || r.commandId) === `cmd_min04_${scenario}`) || null,
      };
    };

    const sUnreachLease = await runMin04Scenario('unreachable_lease');
    assert.equal(sUnreachLease.providerClicks, 0);
    assert.deepEqual(sUnreachLease.lifecycleCalls, ['claim-lease']);
    assert.equal(sUnreachLease.cmdResult?.status, 'FAILED');
    assert.equal(sUnreachLease.cmdResult?.error_code, 'BRIDGE_UNREACHABLE');

    const sDeniedGrant = await runMin04Scenario('denied_grant');
    assert.equal(sDeniedGrant.providerClicks, 0);
    assert.deepEqual(sDeniedGrant.lifecycleCalls, ['claim-lease', 'submit-grant']);
    assert.equal(sDeniedGrant.cmdResult?.status, 'FAILED');
    assert.equal(sDeniedGrant.cmdResult?.error_code, 'BUDGET_EXCEEDED');

    const sUnreachBegin = await runMin04Scenario('unreachable_begin');
    assert.equal(sUnreachBegin.providerClicks, 0);
    assert.deepEqual(sUnreachBegin.lifecycleCalls, ['claim-lease', 'submit-grant', 'begin-submit']);
    assert.equal(sUnreachBegin.cmdResult?.status, 'FAILED');
    assert.equal(sUnreachBegin.cmdResult?.error_code, 'BRIDGE_UNREACHABLE');

    const sHappy = await runMin04Scenario('happy');
    assert.equal(sHappy.providerClicks, 1);
    assert.deepEqual(sHappy.lifecycleCalls, ['claim-lease', 'submit-grant', 'begin-submit', 'submit-result']);
    assert.equal(sHappy.cmdResult?.status, 'SUCCEEDED');
  });
});

describe('V3.2 Runtime, Bridge, Extension & Finance Hardening Locks (D03..D06 / R346-01..06)', () => {
  test('V32-D03-R346-01: Extension VM AND live bridge block submit_job missing jobId with DURABLE_JOB_REQUIRED (0 clicks), and durableMode=false cannot bypass admission', async () => {
    // 1. Extension background.js VM: submit_job missing jobId -> FAILED / DURABLE_JOB_REQUIRED, 0 provider clicks, 0 lifecycle calls
    const runVmSubmit = async (cmdArgs, { denyGrant = false } = {}) => {
      let delivered = false;
      let providerClicks = 0;
      const lifecycleCalls = [];
      const cmdResults = [];
      const vmBg = loadBackgroundVm({
        initialTabs: [
          { id: 801, url: 'https://flow.google.com/project/flow_r346_01', status: 'complete', active: true, windowId: 1 },
        ],
        initialStorage: {
          settings: { bridgeEnabled: true, bridgeUrl: 'http://127.0.0.1:18765', bridgeToken: 'tok_r346_01' },
        },
        fetchImpl: async (url, opts) => {
          const u = String(url);
          if (u.includes('/pending')) {
            if (!delivered) {
              delivered = true;
              return {
                ok: true,
                status: 200,
                json: async () => ({
                  empty: true,
                  command: {
                    id: 'cmd_r346_01',
                    command_id: 'cmd_r346_01',
                    action: 'submit_job',
                    target_project_id: 'flow_r346_01',
                    target_account_id: 'acct_r346_01',
                    args: cmdArgs,
                  },
                }),
              };
            }
            return { ok: true, status: 200, json: async () => ({ empty: true }) };
          }
          if (u.includes('/holds')) return { ok: true, status: 200, json: async () => ({ ok: true, holds: [] }) };
          if (u.includes('/jobs/claim-lease')) {
            lifecycleCalls.push('/jobs/claim-lease');
            return { ok: true, status: 200, json: async () => ({ ok: true, lease_epoch: 1 }) };
          }
          if (u.includes('/jobs/submit-grant')) {
            lifecycleCalls.push('/jobs/submit-grant');
            if (denyGrant) {
              return { ok: false, status: 402, json: async () => ({ ok: false, code: 'BUDGET_EXCEEDED' }) };
            }
            return { ok: true, status: 200, json: async () => ({ ok: true, submit_grant_id: 'sg_r346_01' }) };
          }
          if (u.includes('/jobs/begin-submit')) {
            lifecycleCalls.push('/jobs/begin-submit');
            return { ok: true, status: 200, json: async () => ({ ok: true }) };
          }
          if (u.includes('/jobs/submit-result')) {
            lifecycleCalls.push('/jobs/submit-result');
            return { ok: true, status: 200, json: async () => ({ ok: true }) };
          }
          if (u.includes('/command-result')) {
            cmdResults.push(JSON.parse(opts.body));
            return { ok: true, status: 200, json: async () => ({ ok: true }) };
          }
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        },
        sendMessageImpl: async (_tabId, msg) => {
          if (!msg) return { ok: true };
          if (msg.action === 'locateComposer') return { ok: true, rect: { x: 100, y: 100 } };
          if (msg.action === 'focusCheck') return { focused: true };
          if (msg.action === 'measureResidue') return { residue: '' };
          if (msg.action === 'verifyComposer') return { ok: true };
          if (msg.action === 'locateSubmit') return { ok: true, rect: { x: 777, y: 777 } };
          if (msg.action === 'composerStatus') return { text: '' };
          if (msg.action === 'inspectComposerAttachments') return { alerts: [] };
          if (msg.action === 'fillPrompt') {
            providerClicks += 1;
            return { submitted: true };
          }
          return { ok: true };
        },
        onDebuggerCommand: (method, params) => {
          if (method === 'Input.dispatchMouseEvent' && params.type === 'mousePressed' && params.x === 777 && params.y === 777) {
            providerClicks += 1;
          }
        },
      });

      await vmBg.exports.pullFromBridge(true);
      return {
        providerClicks,
        lifecycleCalls,
        cmdResult: cmdResults.find((r) => (r.command_id || r.commandId) === 'cmd_r346_01') || null,
      };
    };

    const missingJobIdRes = await runVmSubmit({
      projectId: 'flow_r346_01',
      accountId: 'acct_r346_01',
      mode: 'video',
      prompt: 'Bypass attempt without jobId, dialogue only, no background music',
    });
    assert.equal(missingJobIdRes.providerClicks, 0, 'Missing jobId MUST produce 0 provider clicks');
    assert.deepEqual(missingJobIdRes.lifecycleCalls, []);
    assert.equal(missingJobIdRes.cmdResult?.status, 'FAILED');
    assert.equal(missingJobIdRes.cmdResult?.error_code, 'DURABLE_JOB_REQUIRED');

    // Attempt to disable durable mode via args.durableMode = false MUST still run claim-lease & submit-grant!
    const falseFlagDenied = await runVmSubmit(
      {
        jobId: 'job_r346_01_false_flag',
        durableMode: false,
        projectId: 'flow_r346_01',
        accountId: 'acct_r346_01',
        mode: 'video',
        prompt: 'Durable flag bypass attempt, dialogue only, no background music',
      },
      { denyGrant: true }
    );
    assert.equal(falseFlagDenied.providerClicks, 0);
    assert.deepEqual(falseFlagDenied.lifecycleCalls, ['/jobs/claim-lease', '/jobs/submit-grant']);
    assert.equal(falseFlagDenied.cmdResult?.status, 'FAILED');
    assert.equal(falseFlagDenied.cmdResult?.error_code, 'BUDGET_EXCEEDED');

    // 2. Live bridge POST /command with action=submit_job lacking jobId MUST reject 400 DURABLE_JOB_REQUIRED
    const dir = makeTempDir('film-core-v32-r346-01-');
    const port = await getFreePort();
    const token = 'tok_v32_r346_01';
    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath: path.join(dir, 'r346_01.sqlite'),
      corpusPath: path.join(dir, 'corpus.jsonl'),
      token,
      projectsRoot: dir,
    });
    try {
      const enqNoJob = await httpRequestJson(port, 'POST', '/command', {
        headers: { 'X-Studio-Bridge-Token': token },
        body: {
          action: 'submit_job',
          target_profile_id: 'prof_r346_01',
          target_account_id: 'acct_r346_01',
          target_project_id: 'flow_r346_01',
          args: { prompt: 'No jobId here, no background music', projectId: 'flow_r346_01' },
        },
      });
      assert.equal(enqNoJob.status, 400, `Expected 400 DURABLE_JOB_REQUIRED from bridge, got ${enqNoJob.status}: ${JSON.stringify(enqNoJob.json)}`);
      assert.equal(enqNoJob.json?.code, 'DURABLE_JOB_REQUIRED');
    } finally {
      await killChildAndWait(srv.child);
    }
  });

  test('V32-D03-R346-06: Legacy QUEUED incomplete batches lacking matching job_ids are quarantined (BLOCKED + LEGACY_INCOMPLETE_BATCH_QUARANTINED) BOTH at startup AND on GET /pending', async () => {
    const dir = makeTempDir('film-core-v32-r346-06-');
    const dbPath = path.join(dir, 'r346_06.sqlite');
    const corpusPath = path.join(dir, 'corpus.jsonl');
    const token = 'tok_v32_r346_06';
    const authHeaders = { 'X-Studio-Bridge-Token': token };

    // Pre-seed SQLite with a legacy incomplete QUEUED batch BEFORE starting the bridge server
    const seedDb = new FilmCoreDb({ dbPath, migrationsDir: MIGRATIONS_DIR });
    seedDb.migrate();
    const nowIso = new Date().toISOString();
    seedDb.run(
      `INSERT INTO projects (project_id, title, status, config_json, created_at, updated_at)
       VALUES ('proj_r346_06', 'R346-06 Quarantine Test', 'active', '{}', ?, ?)`,
      [nowIso, nowIso]
    );
    seedDb.run(
      `INSERT INTO accounts (account_id, provider, label, status, max_concurrency, min_spacing_sec, created_at, updated_at)
       VALUES ('acct_r346_06', 'google-flow', 'R346-06 Account', 'active', 2, 0, ?, ?)`,
      [nowIso, nowIso]
    );
    seedDb.run(
      `INSERT INTO batches (batch_id, project_id, provider_project_id, account_id, idempotency_key, payload_hash, mode, status, total_jobs, payload_json, created_at, updated_at)
       VALUES ('b_legacy_startup', 'proj_r346_06', 'flow_r346_legacy_start', 'acct_r346_06', 'idem_legacy_start', 'hash_start', 'video', 'QUEUED', 2, '{"prompts":["p1","p2"],"jobIds":[]}', ?, ?)`,
      [nowIso, nowIso]
    );

    const port = await getFreePort();
    const srv = await spawnBridgeServer(MCPB_BRIDGE, {
      port,
      dbPath,
      corpusPath,
      token,
      projectsRoot: dir,
    });
    try {
      // 1. Startup quarantine MUST have already moved b_legacy_startup -> BLOCKED + logged audit event
      const startupRow = seedDb.queryOne('SELECT status FROM batches WHERE batch_id = ?', ['b_legacy_startup']);
      assert.equal(startupRow?.status, 'BLOCKED', 'Startup scan MUST quarantine legacy incomplete QUEUED batch to BLOCKED');
      const startupEv = seedDb.queryOne(
        `SELECT event_type FROM events WHERE entity_id = ? AND event_type = 'LEGACY_INCOMPLETE_BATCH_QUARANTINED'`,
        ['b_legacy_startup']
      );
      assert.ok(startupEv, 'Startup quarantine MUST emit LEGACY_INCOMPLETE_BATCH_QUARANTINED audit event');

      // 2. Insert a second legacy incomplete QUEUED batch while bridge is running, plus push a valid batch
      seedDb.run(
        `INSERT INTO batches (batch_id, project_id, provider_project_id, account_id, idempotency_key, payload_hash, mode, status, total_jobs, payload_json, created_at, updated_at)
         VALUES ('b_legacy_runtime', 'proj_r346_06', 'flow_r346_legacy_rt', 'acct_r346_06', 'idem_legacy_rt', 'hash_rt', 'video', 'QUEUED', 1, '{"prompts":["p1"],"jobIds":["missing_job_id"]}', ?, ?)`,
        [nowIso, nowIso]
      );
      const validPush = await httpRequestJson(port, 'POST', '/push', {
        headers: authHeaders,
        body: {
          mode: 'image',
          prompts: ['SHOT_001: Valid R346-06 batch'],
          projectId: 'proj_r346_06',
          providerProjectId: 'flow_r346_valid',
          accountId: 'acct_r346_06',
          idempotencyKey: 'idem_r346_06_valid',
        },
      });
      assert.equal(validPush.status, 200);

      // 3. GET /pending MUST quarantine b_legacy_runtime -> BLOCKED and serve ONLY flow_r346_valid!
      const pendingRes = await httpRequestJson(port, 'GET', '/pending?profileId=prof_r346_06', {
        headers: authHeaders,
      });
      assert.equal(pendingRes.status, 200);
      const servedProjects = Object.keys(pendingRes.json?.batchesByProject || {});
      assert.deepEqual(servedProjects, ['flow_r346_valid'], `Expected ONLY valid project in batchesByProject, got ${JSON.stringify(pendingRes.json)}`);
      const validBatch = pendingRes.json.batchesByProject.flow_r346_valid;
      assert.ok(Array.isArray(validBatch?.jobIds) && validBatch.jobIds.length === 1);

      const rtRow = seedDb.queryOne('SELECT status FROM batches WHERE batch_id = ?', ['b_legacy_runtime']);
      assert.equal(rtRow?.status, 'BLOCKED', 'GET /pending MUST quarantine runtime-discovered incomplete batch to BLOCKED');
      const rtEv = seedDb.queryOne(
        `SELECT event_type FROM events WHERE entity_id = ? AND event_type = 'LEGACY_INCOMPLETE_BATCH_QUARANTINED'`,
        ['b_legacy_runtime']
      );
      assert.ok(rtEv, 'GET /pending quarantine MUST emit LEGACY_INCOMPLETE_BATCH_QUARANTINED audit event');
    } finally {
      await killChildAndWait(srv.child);
    }
  });

  test('V32-D04-R346-04: PENDING/PARTIAL/INCREMENTAL ACTUALs NEVER close reservation or inflate verified counts; only FINAL/CUMULATIVE settles atomically without double-counting', () => {
    const fx = createRuntimeFixture();
    const ledger = new CostLedgerService(fx.db);
    ledger.setBudgetPolicy({
      project_id: 'proj_r346_04',
      episode_id: 'EP_R346_04',
      currency: 'USD',
      hard_cap_amount: 100.0,
      unknown_exposure_estimate: 20.0,
    });

    // Reserve $20 against $100 hard cap
    const r1 = ledger.reserveForJob({
      project_id: 'proj_r346_04',
      episode_id: 'EP_R346_04',
      shot_id: 'SHOT_001',
      idempotency_key: 'idem_r346_04_resv1',
      estimate_amount: 20.0,
      currency: 'USD',
    });
    assert.equal(r1.ok, true);
    const resvId = r1.cost_event.cost_event_id;

    // 1. ACTUAL $8 with reconciliation_status='PENDING' -> does NOT close reservation, NOT in actual_verified, verified_attempts=0, blocks $90 reserve!
    const actPending = ledger.recordActualOrAdjustment({
      idempotency_key: 'idem_r346_04_pending',
      adjustment_of_event_id: resvId,
      actual_amount: 8.0,
      currency: 'USD',
      reconciliation_status: 'PENDING',
    });
    assert.equal(actPending.ok, true);
    assert.equal(actPending.settlement_finality, 'PENDING');
    assert.equal(actPending.is_final_settlement, false);

    const repPending = ledger.getEpisodeCostReport({ project_id: 'proj_r346_04', episode_id: 'EP_R346_04' });
    assert.equal(repPending.actual_verified_by_currency.USD || 0, 0, 'PENDING actual MUST NOT enter actual_verified_by_currency');
    assert.equal(repPending.verified_attempts_count, 0);
    assert.equal(repPending.cost_coverage_pct, 0);
    assert.equal(repPending.total_projected_by_currency.USD, 20.0);

    const overCapPending = ledger.reserveForJob({
      project_id: 'proj_r346_04',
      episode_id: 'EP_R346_04',
      shot_id: 'SHOT_002',
      idempotency_key: 'idem_r346_04_overcap_pending',
      estimate_amount: 90.0,
      currency: 'USD',
    });
    assert.equal(overCapPending.ok, false);
    assert.equal(overCapPending.status, 402);
    assert.equal(overCapPending.code, ERROR_CODES.BUDGET_EXCEEDED);

    // 2. ACTUAL $8 with reconciliation_status='PARTIAL' & settlement_mode='INCREMENTAL' -> keeps $12 pending_estimates, verified_attempts still 0, blocks $90 reserve!
    const actPartial = ledger.recordActualOrAdjustment({
      idempotency_key: 'idem_r346_04_partial',
      adjustment_of_event_id: resvId,
      actual_amount: 8.0,
      currency: 'USD',
      reconciliation_status: 'PARTIAL',
      settlement_mode: 'INCREMENTAL',
    });
    assert.equal(actPartial.ok, true);
    assert.equal(actPartial.settlement_finality, 'PARTIAL');
    assert.equal(actPartial.is_final_settlement, false);

    const repPartial = ledger.getEpisodeCostReport({ project_id: 'proj_r346_04', episode_id: 'EP_R346_04' });
    assert.equal(repPartial.actual_verified_by_currency.USD, 8.0);
    assert.equal(repPartial.pending_estimates_by_currency.USD, 12.0);
    assert.equal(repPartial.total_projected_by_currency.USD, 20.0);
    assert.equal(repPartial.verified_attempts_count, 0, 'PARTIAL settlement MUST NOT increment verified_attempts_count');

    const overCapPartial = ledger.reserveForJob({
      project_id: 'proj_r346_04',
      episode_id: 'EP_R346_04',
      shot_id: 'SHOT_002',
      idempotency_key: 'idem_r346_04_overcap_partial',
      estimate_amount: 90.0,
      currency: 'USD',
    });
    assert.equal(overCapPartial.ok, false);
    assert.equal(overCapPartial.status, 402);
    assert.equal(overCapPartial.code, ERROR_CODES.BUDGET_EXCEEDED);

    // 3. ACTUAL $25 with reconciliation_status='FINAL' & settlement_mode='CUMULATIVE' -> closes reservation, exact total=$25 (NO double-count $33!), verified_attempts=1, coverage=100%
    const actFinal = ledger.recordActualOrAdjustment({
      idempotency_key: 'idem_r346_04_final_cum',
      adjustment_of_event_id: resvId,
      actual_amount: 25.0,
      currency: 'USD',
      reconciliation_status: 'FINAL',
      settlement_mode: 'CUMULATIVE',
    });
    assert.equal(actFinal.ok, true);
    assert.equal(actFinal.settlement_finality, 'FINAL');
    assert.equal(actFinal.is_final_settlement, true);

    const repFinal = ledger.getEpisodeCostReport({ project_id: 'proj_r346_04', episode_id: 'EP_R346_04' });
    assert.equal(repFinal.actual_verified_by_currency.USD, 25.0, 'CUMULATIVE FINAL must replace prior partial (no double-count $33)');
    assert.equal(repFinal.pending_estimates_by_currency.USD || 0, 0);
    assert.equal(repFinal.total_projected_by_currency.USD, 25.0);
    assert.equal(repFinal.verified_attempts_count, 1);
    assert.equal(repFinal.cost_coverage_pct, 100);

    // After final $25 settlement on $100 cap, $75 remaining is allowed while $76 is blocked
    const allow75 = ledger.reserveForJob({
      project_id: 'proj_r346_04',
      episode_id: 'EP_R346_04',
      shot_id: 'SHOT_003',
      idempotency_key: 'idem_r346_04_allow75',
      estimate_amount: 75.0,
      currency: 'USD',
    });
    assert.equal(allow75.ok, true);
  });

  test('V32-D04-R346-05: Auto-reserve NEVER reuses a RELEASEd reservation; beginSubmit atomically re-validates open reservation; releaseReservation blocks spoofed job_status against SQLite', () => {
    const fx = createRuntimeFixture();
    const ledger = new CostLedgerService(fx.db);
    const budgetedJobs = new JobService(fx.db, {
      accountPolicy: fx.accountPolicy,
      assetService: fx.assetService,
      costLedger: ledger,
    });
    const t0 = Date.parse('2026-12-06T20:00:00Z');
    ledger.setBudgetPolicy({
      project_id: 'proj_r346_05',
      episode_id: 'EP_R346_05',
      currency: 'USD',
      hard_cap_amount: 50.0,
      unknown_exposure_estimate: 5.0,
    });

    // 1. Pre-create and RELEASE the exact auto-reserve idempotency key (`submit_resv:<job_id>:<generation_intent_id>`)
    const jobA = budgetedJobs.createJob({
      project_id: 'proj_r346_05',
      episode_id: 'EP_R346_05',
      provider_project_id: 'flow_r346_05',
      account_id: 'acct_r346_05',
      shot_id: 'SHOT_001',
      prompt: 'R346-05 auto-reserve reuse test, no background music',
      idempotency_key: 'idem_r346_05_jobA',
      now: t0,
    }).job;

    const autoKey = `submit_resv:${jobA.job_id}:${jobA.generation_intent_id}`;
    const preResv = ledger.reserveForJob({
      project_id: 'proj_r346_05',
      episode_id: 'EP_R346_05',
      shot_id: 'SHOT_001',
      job_id: jobA.job_id,
      idempotency_key: autoKey,
      estimate_amount: 5.0,
      currency: 'USD',
      now: t0 + 1000,
    });
    assert.equal(preResv.ok, true);
    const relPre = ledger.releaseReservation({
      reservation_event_id: preResv.cost_event.cost_event_id,
      idempotency_key: 'idem_r346_05_release_auto',
      job_status: 'READY',
      now: t0 + 2000,
    });
    assert.equal(relPre.ok, true);

    const leaseA = budgetedJobs.claimLease({ job_id: jobA.job_id, profile_id: 'prof_r346_05', now: t0 + 3000 });
    assert.equal(leaseA.ok, true);

    // Explicit closed reservation -> 409 RESERVATION_ALREADY_CLOSED
    const explicitClosed = budgetedJobs.requestSubmitGrant({
      job_id: jobA.job_id,
      profile_id: 'prof_r346_05',
      lease_epoch: leaseA.lease_epoch,
      budget_reservation_id: preResv.cost_event.cost_event_id,
      now: t0 + 4000,
    });
    assert.equal(explicitClosed.ok, false);
    assert.equal(explicitClosed.status, 409);
    assert.equal(explicitClosed.code, 'RESERVATION_ALREADY_CLOSED');

    // Auto-reserve replay of the same released idempotency_key -> 409 RESERVATION_ALREADY_CLOSED (NEVER silently reuses!)
    const autoClosed = budgetedJobs.requestSubmitGrant({
      job_id: jobA.job_id,
      profile_id: 'prof_r346_05',
      lease_epoch: leaseA.lease_epoch,
      estimate_amount: 5.0,
      currency: 'USD',
      now: t0 + 5000,
    });
    assert.equal(autoClosed.ok, false);
    assert.equal(autoClosed.status, 409);
    assert.equal(autoClosed.code, 'RESERVATION_ALREADY_CLOSED');

    // 2. Reservation released BETWEEN requestSubmitGrant and beginSubmit -> beginSubmit rejects 409 RESERVATION_ALREADY_CLOSED (job stays LEASED!)
    const jobB = budgetedJobs.createJob({
      project_id: 'proj_r346_05',
      episode_id: 'EP_R346_05',
      provider_project_id: 'flow_r346_05',
      account_id: 'acct_r346_05_b',
      shot_id: 'SHOT_002',
      prompt: 'R346-05 beginSubmit TOCTOU test, no background music',
      idempotency_key: 'idem_r346_05_jobB',
      now: t0 + 6000,
    }).job;
    const leaseB = budgetedJobs.claimLease({ job_id: jobB.job_id, profile_id: 'prof_r346_05_b', now: t0 + 7000 });
    assert.equal(leaseB.ok, true);
    const grantB = budgetedJobs.requestSubmitGrant({
      job_id: jobB.job_id,
      profile_id: 'prof_r346_05_b',
      lease_epoch: leaseB.lease_epoch,
      estimate_amount: 5.0,
      currency: 'USD',
      now: t0 + 8000,
    });
    assert.equal(grantB.ok, true);
    assert.ok(grantB.budget_reservation_id);

    // Release reservation while jobB is still LEASED (before beginSubmit)
    const relBetween = ledger.releaseReservation({
      reservation_event_id: grantB.budget_reservation_id,
      idempotency_key: 'idem_r346_05_rel_between',
      job_status: 'LEASED',
      now: t0 + 8500,
    });
    assert.equal(relBetween.ok, true);

    const beginBlocked = budgetedJobs.beginSubmit({
      job_id: jobB.job_id,
      profile_id: 'prof_r346_05_b',
      lease_epoch: leaseB.lease_epoch,
      submit_grant_id: grantB.submit_grant_id,
      now: t0 + 9000,
    });
    assert.equal(beginBlocked.ok, false, 'beginSubmit MUST reject if reservation was released after grant');
    assert.equal(beginBlocked.status, 409);
    assert.equal(beginBlocked.code, 'RESERVATION_ALREADY_CLOSED');
    assert.equal(budgetedJobs.getJob(jobB.job_id).status, 'LEASED');

    // 3. Spoofed releaseReservation({ job_status: 'CANCELLED' }) while SQLite generation_jobs.status is SUBMITTING -> 409 RECONCILE_REQUIRED_BEFORE_RELEASE
    const jobC = budgetedJobs.createJob({
      project_id: 'proj_r346_05',
      episode_id: 'EP_R346_05',
      provider_project_id: 'flow_r346_05',
      account_id: 'acct_r346_05_c',
      shot_id: 'SHOT_003',
      prompt: 'R346-05 spoofed release test, no background music',
      idempotency_key: 'idem_r346_05_jobC',
      now: t0 + 10_000,
    }).job;
    const leaseC = budgetedJobs.claimLease({ job_id: jobC.job_id, profile_id: 'prof_r346_05_c', now: t0 + 11_000 });
    const grantC = budgetedJobs.requestSubmitGrant({
      job_id: jobC.job_id,
      profile_id: 'prof_r346_05_c',
      lease_epoch: leaseC.lease_epoch,
      estimate_amount: 5.0,
      currency: 'USD',
      now: t0 + 12_000,
    });
    assert.equal(grantC.ok, true);
    const beginC = budgetedJobs.beginSubmit({
      job_id: jobC.job_id,
      profile_id: 'prof_r346_05_c',
      lease_epoch: leaseC.lease_epoch,
      submit_grant_id: grantC.submit_grant_id,
      now: t0 + 13_000,
    });
    assert.equal(beginC.ok, true);
    assert.equal(beginC.job.status, 'SUBMITTING');

    const spoofedRel = ledger.releaseReservation({
      reservation_event_id: grantC.budget_reservation_id,
      idempotency_key: 'idem_r346_05_spoof_rel',
      job_status: 'CANCELLED', // Caller lies while SQLite says SUBMITTING!
      now: t0 + 14_000,
    });
    assert.equal(spoofedRel.ok, false);
    assert.equal(spoofedRel.status, 409);
    assert.equal(spoofedRel.code, ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE);
  });

  test('V32-D05-R346-03: REVIEW_REQUIRED retains account concurrency slot across BOTH resolution paths (LINK_EXISTING -> OUTPUT_READY & CANCEL_CONFIRMED_NOT_SUBMITTED)', () => {
    const fx = createRuntimeFixture();
    const t0 = Date.parse('2026-12-06T21:00:00Z');
    fx.accountPolicy.upsertAccount({
      account_id: 'acct_r346_03',
      max_concurrency: 1,
      min_spacing_sec: 0,
      now: t0,
    });

    const moveToReviewRequired = (shotId, idemKey, offsetMs) => {
      const job = fx.jobService.createJob({
        project_id: 'proj_r346_03',
        provider_project_id: 'flow_r346_03',
        account_id: 'acct_r346_03',
        shot_id: shotId,
        prompt: `R346-03 ${shotId}, no background music`,
        idempotency_key: idemKey,
        now: t0 + offsetMs,
      }).job;
      const l = fx.jobService.claimLease({ job_id: job.job_id, profile_id: 'prof_1', now: t0 + offsetMs + 100 });
      assert.equal(l.ok, true);
      const g = fx.jobService.requestSubmitGrant({ job_id: job.job_id, profile_id: 'prof_1', lease_epoch: l.lease_epoch, now: t0 + offsetMs + 200 });
      assert.equal(g.ok, true);
      const b = fx.jobService.beginSubmit({ job_id: job.job_id, profile_id: 'prof_1', lease_epoch: l.lease_epoch, submit_grant_id: g.submit_grant_id, now: t0 + offsetMs + 300 });
      assert.equal(b.ok, true);
      const u = fx.jobService.recordSubmitResult({ job_id: job.job_id, lease_epoch: l.lease_epoch, outcome: 'TIMEOUT', now: t0 + offsetMs + 400 });
      assert.equal(u.job.status, 'UNKNOWN');
      const r = fx.reconcileService.reconcileUnknownJob({ job_id: job.job_id, providerEvidence: [], now: t0 + offsetMs + 500 });
      assert.equal(r.resolution, 'REVIEW_REQUIRED');
      assert.equal(r.slot_retained, true);
      return job;
    };

    const job1 = moveToReviewRequired('SHOT_001', 'idem_r346_03_1', 0);
    const job2 = fx.jobService.createJob({
      project_id: 'proj_r346_03',
      provider_project_id: 'flow_r346_03',
      account_id: 'acct_r346_03',
      shot_id: 'SHOT_002',
      prompt: 'R346-03 SHOT_002 blocked while job1 in REVIEW_REQUIRED, no background music',
      idempotency_key: 'idem_r346_03_2',
      now: t0 + 1000,
    }).job;

    // Blocked while job1 is REVIEW_REQUIRED
    const blocked1 = fx.jobService.claimLease({ job_id: job2.job_id, profile_id: 'prof_2', now: t0 + 2000 });
    assert.equal(blocked1.ok, false);
    assert.equal(blocked1.code, ERROR_CODES.RATE_LIMITED);

    // Path 1: LINK_EXISTING -> OUTPUT_READY releases slot!
    const linkDone = fx.reconcileService.resolveReviewRequired({
      job_id: job1.job_id,
      decision: 'LINK_EXISTING',
      provider_operation_id: 'op_r346_03_found_done',
      target_status: 'OUTPUT_READY',
      actor: 'tony',
      reason: 'Found finished clip in provider gallery',
      evidence_ref: 'ev_r346_03_output_ready',
      now: t0 + 3000,
    });
    assert.equal(linkDone.ok, true);
    assert.equal(linkDone.slot_released, true);
    assert.equal(linkDone.job.status, 'OUTPUT_READY');

    // Now job2 can claim lease and move to REVIEW_REQUIRED
    const l2 = fx.jobService.claimLease({ job_id: job2.job_id, profile_id: 'prof_2', now: t0 + 4000 });
    assert.equal(l2.ok, true);
    const g2 = fx.jobService.requestSubmitGrant({ job_id: job2.job_id, profile_id: 'prof_2', lease_epoch: l2.lease_epoch, now: t0 + 4100 });
    const b2 = fx.jobService.beginSubmit({ job_id: job2.job_id, profile_id: 'prof_2', lease_epoch: l2.lease_epoch, submit_grant_id: g2.submit_grant_id, now: t0 + 4200 });
    assert.equal(b2.ok, true);
    fx.jobService.recordSubmitResult({ job_id: job2.job_id, lease_epoch: l2.lease_epoch, outcome: 'TIMEOUT', now: t0 + 4300 });
    fx.reconcileService.reconcileUnknownJob({ job_id: job2.job_id, providerEvidence: [], now: t0 + 4400 });

    const job3 = fx.jobService.createJob({
      project_id: 'proj_r346_03',
      provider_project_id: 'flow_r346_03',
      account_id: 'acct_r346_03',
      shot_id: 'SHOT_003',
      prompt: 'R346-03 SHOT_003 waiting for CANCEL_CONFIRMED_NOT_SUBMITTED, no background music',
      idempotency_key: 'idem_r346_03_3',
      now: t0 + 4500,
    }).job;
    const blocked2 = fx.jobService.claimLease({ job_id: job3.job_id, profile_id: 'prof_3', now: t0 + 5000 });
    assert.equal(blocked2.ok, false);
    assert.equal(blocked2.code, ERROR_CODES.RATE_LIMITED);

    // Missing evidence_ref on CANCEL_CONFIRMED_NOT_SUBMITTED -> 400 EVIDENCE_REF_REQUIRED
    const cancelNoEv = fx.reconcileService.resolveReviewRequired({
      job_id: job2.job_id,
      decision: 'CANCEL_CONFIRMED_NOT_SUBMITTED',
      actor: 'tony',
      reason: 'Missing evidence check',
      now: t0 + 5500,
    });
    assert.equal(cancelNoEv.ok, false);
    assert.equal(cancelNoEv.status, 400);
    assert.equal(cancelNoEv.code, 'EVIDENCE_REF_REQUIRED');

    // Path 2: CANCEL_CONFIRMED_NOT_SUBMITTED with evidence_ref -> releases slot!
    const cancelOk = fx.reconcileService.resolveReviewRequired({
      job_id: job2.job_id,
      decision: 'CANCEL_CONFIRMED_NOT_SUBMITTED',
      actor: 'tony',
      reason: 'Verified zero provider operations in audit log',
      evidence_ref: 'ev_r346_03_not_submitted',
      now: t0 + 6000,
    });
    assert.equal(cancelOk.ok, true);
    assert.equal(cancelOk.slot_released, true);
    assert.equal(cancelOk.job.status, 'CANCELLED');

    const unblocked3 = fx.jobService.claimLease({ job_id: job3.job_id, profile_id: 'prof_3', now: t0 + 7000 });
    assert.equal(unblocked3.ok, true);
  });

  test('V32-D06-R346-02: Same filename with new SHA-256 NEVER reuses old gallery receipt in extension VM; AssetService rejects filename_only_unverified with 400 BYTE_VERIFICATION_REQUIRED', async () => {
    const dir = makeTempDir('film-core-v32-r346-02-');
    const refPath = path.join(dir, 'ref.png');
    const bytesV1 = makeValidTestPngBuffer(8, 8, 0x11);
    const bytesV2 = makeValidTestPngBuffer(8, 8, 0x99);
    const shaV1 = crypto.createHash('sha256').update(bytesV1).digest('hex');
    const shaV2 = crypto.createHash('sha256').update(bytesV2).digest('hex');
    assert.notEqual(shaV1, shaV2);
    fs.writeFileSync(refPath, bytesV2);

    // 1. Extension VM: gallery already displays plain "ref.png" (from old image V1),
    //    we pass expected shaV2 (NOT in alreadyReadySha256s):
    //    (a) When chooser trap fails (DOM.setFileInputFiles never runs) -> MUST emit status='REVIEW_REQUIRED', verification_level='filename_only_unverified', uploaded_bytes_verified=false, sha256=null!
    const vmTrapFail = loadBackgroundVm({
      initialTabs: [
        { id: 861, url: 'https://flow.google.com/project/flow_r346_02', status: 'complete', active: true, windowId: 1 },
      ],
      uploadScenario: {
        scanSnapshot: () => ({ readyTexts: ['ref.png'], uploadingTexts: [], failedTexts: [] }),
        trapResult: () => ({ ok: false, error: 'chooser_trap_unavailable' }),
      },
      sendMessageImpl: async (_tabId, msg) => {
        if (msg?.action === 'openAddPopover') return { ok: true };
        if (msg?.action === 'clickUploadTile') return { ok: true };
        if (msg?.action === 'closeAddPopoverIfOpen') return { ok: true };
        return { ok: true };
      },
    });
    const trapRes = await vmTrapFail.exports.preuploadAssetsBatch(861, [refPath], {
      accountId: 'acct_r346_02',
      providerProjectId: 'flow_r346_02',
      alreadyReadySha256s: [shaV1], // Only OLD shaV1 was ready on server!
      assetsMeta: [{ filePath: refPath, filename: 'ref.png', asset_id: 'proj:ref.png', asset_revision: 2, sha256: shaV2 }],
    });
    assert.equal(vmTrapFail.state.setFileInputCalls.length, 0);
    const trapReceipt = (trapRes.uploadedAssets || []).find((a) => a.filename === 'ref.png');
    assert.ok(trapReceipt, `Expected unverified receipt in trap-fail case, got ${JSON.stringify(trapRes)}`);
    assert.equal(trapReceipt.status, 'REVIEW_REQUIRED');
    assert.equal(trapReceipt.verification_level, 'filename_only_unverified');
    assert.equal(trapReceipt.uploaded_bytes_verified, false);
    assert.equal(trapReceipt.sha256, null, 'Unverified filename-only receipt MUST NOT claim expected sha256');

    //    (b) When chooser trap succeeds -> MUST NOT skip upload for same filename with new shaV2; DOM.setFileInputFiles runs once and emits byte-verified receipt!
    const vmRealUpload = loadBackgroundVm({
      initialTabs: [
        { id: 862, url: 'https://flow.google.com/project/flow_r346_02', status: 'complete', active: true, windowId: 1 },
      ],
      uploadScenario: {
        scanSnapshot: () => ({ readyTexts: ['ref.png'], uploadingTexts: [], failedTexts: [] }),
        trapResult: () => ({ ok: true, isMultiple: false }),
      },
      sendMessageImpl: async (_tabId, msg) => {
        if (msg?.action === 'openAddPopover') return { ok: true };
        if (msg?.action === 'clickUploadTile') return { ok: true };
        if (msg?.action === 'closeAddPopoverIfOpen') return { ok: true };
        return { ok: true };
      },
    });
    const realRes = await vmRealUpload.exports.preuploadAssetsBatch(862, [refPath], {
      accountId: 'acct_r346_02',
      providerProjectId: 'flow_r346_02',
      alreadyReadySha256s: [shaV1],
      assetsMeta: [{ filePath: refPath, filename: 'ref.png', asset_id: 'proj:ref.png', asset_revision: 2, sha256: shaV2 }],
    });
    assert.equal(vmRealUpload.state.setFileInputCalls.length, 1, 'New sha256 with same filename MUST execute real DOM.setFileInputFiles upload');
    const realReceipt = (realRes.uploadedAssets || []).find((a) => a.filename === 'ref.png');
    assert.ok(realReceipt);
    assert.equal(realReceipt.status, 'READY');
    assert.equal(realReceipt.uploaded_bytes_verified, true);
    assert.equal(realReceipt.observed_sha256, shaV2);
    assert.ok(String(realReceipt.upload_operation_id || '').startsWith('upop_'));

    // 2. AssetService.recordUploadState directly rejects filename_only_unverified & generic filename-only locator with 400 BYTE_VERIFICATION_REQUIRED
    const fx = createRuntimeFixture();
    const reg = fx.assetService.registerAssetVersion({
      project_id: 'proj_r346_02',
      asset_id: 'proj_r346_02:ref.png',
      filePath: refPath,
    });
    assert.equal(reg.ok, true);

    const rejUnverified = fx.assetService.recordUploadState({
      asset_id: reg.asset.asset_id,
      asset_revision: reg.asset.asset_revision,
      sha256: shaV2,
      account_id: 'acct_r346_02',
      provider_project_id: 'flow_r346_02',
      status: 'READY',
      verification_level: 'filename_only_unverified',
      uploaded_bytes_verified: false,
      evidence_locator: 'dom://flow/flow_r346_02/uploads/ref.png',
    });
    assert.equal(rejUnverified.ok, false);
    assert.equal(rejUnverified.status, 400);
    assert.equal(rejUnverified.code, 'BYTE_VERIFICATION_REQUIRED');

    const rejGenericLocator = fx.assetService.recordUploadState({
      asset_id: reg.asset.asset_id,
      asset_revision: reg.asset.asset_revision,
      sha256: shaV2,
      account_id: 'acct_r346_02',
      provider_project_id: 'flow_r346_02',
      status: 'READY',
      verification_level: 'dom_gallery_verified',
      evidence_locator: 'dom://flow/flow_r346_02/uploads/ref.png#cmd=cmd_123',
    });
    assert.equal(rejGenericLocator.ok, false);
    assert.equal(rejGenericLocator.status, 400);
    assert.equal(rejGenericLocator.code, 'BYTE_VERIFICATION_REQUIRED');

    // Positive control: real byte-verified receipt from extension VM succeeds!
    const okRec = fx.assetService.recordUploadState({
      asset_id: reg.asset.asset_id,
      asset_revision: reg.asset.asset_revision,
      sha256: shaV2,
      observed_sha256: realReceipt.observed_sha256,
      account_id: 'acct_r346_02',
      provider_project_id: 'flow_r346_02',
      status: 'READY',
      upload_operation_id: realReceipt.upload_operation_id,
      uploaded_bytes_verified: realReceipt.uploaded_bytes_verified,
      verification_level: realReceipt.verification_level,
      evidence_locator: realReceipt.evidence_locator,
    });
    assert.equal(okRec.ok, true, `Expected byte-verified receipt to record READY, got ${JSON.stringify(okRec)}`);
    assert.equal(okRec.upload.status, 'READY');
  });

  test('RT-CRIT-04: On $3.00 reservation, ACTUAL $1.00 with settlement_finality PENDING|PARTIAL|INCREMENTAL or settlement_mode=INCREMENTAL (without is_final) keeps reservation OPEN (verified_attempts=0, blocks over-cap 402); invalid reconciliation_status / settlement_finality return 400', () => {
    const fx = createRuntimeFixture();
    const ledger = new CostLedgerService(fx.db);
    ledger.setBudgetPolicy({
      project_id: 'proj_rt_crit04',
      episode_id: 'EP_RT_CRIT04',
      currency: 'USD',
      hard_cap_amount: 5.0,
      unknown_exposure_estimate: 1.0,
    });

    // Reserve $3.00 on a $5.00 hard cap (leaves $2.00 headroom while OPEN; if falsely closed at $1.00, $3.00 would pass!)
    const resv = ledger.reserveForJob({
      project_id: 'proj_rt_crit04',
      episode_id: 'EP_RT_CRIT04',
      shot_id: 'SHOT_001',
      idempotency_key: 'idem_rt_crit04_resv3',
      estimate_amount: 3.0,
      currency: 'USD',
    });
    assert.equal(resv.ok, true);
    const resvId = resv.cost_event.cost_event_id;

    // 1. Invalid reconciliation_status='INCREMENTAL' -> 400 INVALID_RECONCILIATION_STATUS
    const badRecStatus = ledger.recordActualOrAdjustment({
      idempotency_key: 'idem_rt_crit04_bad_rec',
      adjustment_of_event_id: resvId,
      actual_amount: 1.0,
      currency: 'USD',
      reconciliation_status: 'INCREMENTAL',
    });
    assert.equal(badRecStatus.ok, false);
    assert.equal(badRecStatus.status, 400);
    assert.equal(badRecStatus.code, 'INVALID_RECONCILIATION_STATUS');

    // 2. Unknown settlement_finality -> 400 INVALID_SETTLEMENT_FINALITY
    const badFinality = ledger.recordActualOrAdjustment({
      idempotency_key: 'idem_rt_crit04_bad_fin',
      adjustment_of_event_id: resvId,
      actual_amount: 1.0,
      currency: 'USD',
      settlement_finality: 'BOGUS_FINALITY',
    });
    assert.equal(badFinality.ok, false);
    assert.equal(badFinality.status, 400);
    assert.equal(badFinality.code, 'INVALID_SETTLEMENT_FINALITY');

    // 3. Test PENDING, PARTIAL, INCREMENTAL settlement_finality AND settlement_mode='INCREMENTAL' (without is_final:true)
    const nonFinalCases = [
      { key: 'pending', payload: { settlement_finality: 'PENDING' } },
      { key: 'partial', payload: { settlement_finality: 'PARTIAL' } },
      { key: 'incremental_fin', payload: { settlement_finality: 'INCREMENTAL' } },
      { key: 'incremental_mode', payload: { reconciliation_status: 'RECONCILED', settlement_mode: 'INCREMENTAL' } },
    ];

    for (const tc of nonFinalCases) {
      const act = ledger.recordActualOrAdjustment({
        idempotency_key: `idem_rt_crit04_${tc.key}`,
        adjustment_of_event_id: resvId,
        actual_amount: 1.0,
        currency: 'USD',
        ...tc.payload,
      });
      assert.equal(act.ok, true, `Case ${tc.key} failed: ${JSON.stringify(act)}`);
      assert.equal(act.is_final_settlement, false, `Case ${tc.key} MUST NOT finalize reservation`);

      const rep = ledger.getEpisodeCostReport({ project_id: 'proj_rt_crit04', episode_id: 'EP_RT_CRIT04' });
      assert.equal(rep.verified_attempts_count, 0, `Case ${tc.key} MUST keep verified_attempts_count === 0`);

      // Over-cap check: $3.00 new reserve MUST be blocked with 402 BUDGET_EXCEEDED while reservation remains OPEN!
      const overCap = ledger.reserveForJob({
        project_id: 'proj_rt_crit04',
        episode_id: 'EP_RT_CRIT04',
        shot_id: 'SHOT_OVERCAP',
        idempotency_key: `idem_rt_crit04_overcap_${tc.key}`,
        estimate_amount: 3.0,
        currency: 'USD',
      });
      assert.equal(overCap.ok, false, `Case ${tc.key} MUST keep reservation OPEN so over-cap $3.00 reserve is blocked`);
      assert.equal(overCap.status, 402);
      assert.equal(overCap.code, ERROR_CODES.BUDGET_EXCEEDED);
    }

    // 4. Positive control: FINAL CUMULATIVE $1.00 closes reservation atomically, unlocking $4.00 remaining headroom
    const finalAct = ledger.recordActualOrAdjustment({
      idempotency_key: 'idem_rt_crit04_final_cum',
      adjustment_of_event_id: resvId,
      actual_amount: 1.0,
      currency: 'USD',
      settlement_finality: 'FINAL',
      settlement_mode: 'CUMULATIVE',
    });
    assert.equal(finalAct.ok, true);
    assert.equal(finalAct.is_final_settlement, true);
    const repFinal = ledger.getEpisodeCostReport({ project_id: 'proj_rt_crit04', episode_id: 'EP_RT_CRIT04' });
    assert.equal(repFinal.verified_attempts_count, 1);
    assert.equal(repFinal.actual_verified_by_currency.USD, 1.0);

    const afterFinalOk = ledger.reserveForJob({
      project_id: 'proj_rt_crit04',
      episode_id: 'EP_RT_CRIT04',
      shot_id: 'SHOT_AFTER_FINAL',
      idempotency_key: 'idem_rt_crit04_after_final_ok',
      estimate_amount: 3.0,
      currency: 'USD',
    });
    assert.equal(afterFinalOk.ok, true);
  });

  test('RT-MAJ-02: stageContentAddressedAsset generates __sha256_<12hex> & blocks 409 ASSET_SHA256_MISMATCH; background.js attachFilesViaChooser NEVER returns cached:true for plain hero.png lacking SHA-256 and fails closed to filename_only_unverified / REVIEW_REQUIRED', async () => {
    const dir = makeTempDir('film-core-rt-maj02-');
    const stageDir = path.join(dir, 'stage');
    const heroPath = path.join(dir, 'hero.png');
    const heroBytes = makeValidTestPngBuffer(8, 8, 0x5a);
    const heroSha = crypto.createHash('sha256').update(heroBytes).digest('hex');
    const wrongSha = crypto.createHash('sha256').update(Buffer.from('different-image-bytes')).digest('hex');
    fs.writeFileSync(heroPath, heroBytes);

    // 1. Real flow-bridge.js stageContentAddressedAsset
    const { stageContentAddressedAsset } = require(CANONICAL_BRIDGE);
    assert.equal(typeof stageContentAddressedAsset, 'function');

    const staged = stageContentAddressedAsset(heroPath, heroSha, stageDir);
    assert.equal(staged.ok, true);
    assert.equal(staged.sha256, heroSha);
    assert.equal(staged.stagedFilename, `hero__sha256_${heroSha.slice(0, 12)}.png`);
    assert.ok(fs.existsSync(staged.stagedFilePath), 'Staged content-addressed file must exist on disk');
    assert.equal(
      crypto.createHash('sha256').update(fs.readFileSync(staged.stagedFilePath)).digest('hex'),
      heroSha
    );

    // Mismatched SHA-256 -> throws 409 ASSET_SHA256_MISMATCH
    assert.throws(
      () => stageContentAddressedAsset(heroPath, wrongSha, stageDir),
      (err) => err && err.status === 409 && err.code === 'ASSET_SHA256_MISMATCH'
    );

    // 2. background.js attachFilesViaChooser:
    //    (a) Plain hero.png lacking SHA-256 (no assetsMeta, upload trap unavailable) -> MUST NEVER return cached:true!
    const vmPlainNoSha = loadBackgroundVm({
      initialTabs: [
        { id: 901, url: 'https://flow.google.com/project/flow_rt_maj02', status: 'complete', active: true, windowId: 1 },
      ],
      sendMessageImpl: async (_tabId, msg) => {
        if (msg?.action === 'inspectComposerAttachments') return { count: 0, errorCount: 0 };
        return { ok: true };
      },
      executeScriptImpl: async ({ func }) => {
        const src = String(func || '');
        if (src.includes('no_upload_btn')) return [{ result: { ok: false, error: 'no_upload_btn' } }];
        return [{ result: null }];
      },
    });
    const resPlainNoSha = await vmPlainNoSha.exports.attachFilesViaChooser(901, [heroPath], {});
    assert.equal(resPlainNoSha.ok, false);
    assert.equal(resPlainNoSha.cached, false);
    assert.equal(resPlainNoSha.uploaded_bytes_verified, false);
    assert.equal(resPlainNoSha.steps.some((s) => s.cached === true), false);

    //    (b) hero.png with expected SHA-256 where gallery only has plain unverified hero.png -> returns filename_only_unverified / REVIEW_REQUIRED (never cached:true!)
    const vmPlainGalleryOnly = loadBackgroundVm({
      initialTabs: [
        { id: 902, url: 'https://flow.google.com/project/flow_rt_maj02', status: 'complete', active: true, windowId: 1 },
      ],
      sendMessageImpl: async (_tabId, msg) => {
        if (msg?.action === 'inspectComposerAttachments') return { count: 0, errorCount: 0 };
        return { ok: true };
      },
      executeScriptImpl: async ({ func }) => {
        const src = String(func || '');
        if (src.includes('plain_filename_unverified_skipped')) {
          return [{ result: { found: false, plainFilenameCandidate: 'hero.png', reason: 'plain_filename_unverified_skipped', sample: ['hero.png'] } }];
        }
        if (src.includes('no_upload_btn')) {
          return [{ result: { ok: false, error: 'no_upload_btn' } }];
        }
        return [{ result: null }];
      },
    });
    const resPlainGallery = await vmPlainGalleryOnly.exports.attachFilesViaChooser(902, [heroPath], {
      assetsMeta: [{ filePath: heroPath, filename: 'hero.png', sha256: heroSha, stagedFilePath: staged.stagedFilePath }],
    });
    assert.equal(resPlainGallery.ok, false);
    assert.equal(resPlainGallery.code, 'BYTE_VERIFICATION_REQUIRED');
    assert.equal(resPlainGallery.status, 'REVIEW_REQUIRED');
    assert.equal(resPlainGallery.verification_level, 'filename_only_unverified');
    assert.equal(resPlainGallery.cached, false);
    assert.equal(resPlainGallery.uploaded_bytes_verified, false);

    //    (c) Defense-in-depth: even if picker claims found=true on plain "hero.png" (without __sha256_<12hex> & not in verifiedSha256Map), attachFilesViaChooser STILL blocks with REVIEW_REQUIRED / filename_only_unverified!
    let snapCalls = 0;
    const vmSpoofedPlainPick = loadBackgroundVm({
      initialTabs: [
        { id: 903, url: 'https://flow.google.com/project/flow_rt_maj02', status: 'complete', active: true, windowId: 1 },
      ],
      sendMessageImpl: async (_tabId, msg) => {
        if (msg?.action === 'inspectComposerAttachments') {
          snapCalls += 1;
          return { count: snapCalls >= 2 ? 1 : 0, errorCount: 0 };
        }
        return { ok: true };
      },
      executeScriptImpl: async ({ func }) => {
        const src = String(func || '');
        if (src.includes('plain_filename_unverified_skipped')) {
          return [{ result: { found: true, pickedText: 'hero.png', clickedAdd: true, matchedBy: 'plain_filename' } }];
        }
        return [{ result: null }];
      },
    });
    const resSpoofedPlain = await vmSpoofedPlainPick.exports.attachFilesViaChooser(903, [heroPath], {
      assetsMeta: [{ filePath: heroPath, filename: 'hero.png', sha256: heroSha }],
    });
    assert.equal(resSpoofedPlain.ok, false);
    assert.equal(resSpoofedPlain.code, 'BYTE_VERIFICATION_REQUIRED');
    assert.equal(resSpoofedPlain.status, 'REVIEW_REQUIRED');
    assert.equal(resSpoofedPlain.verification_level, 'filename_only_unverified');
    assert.equal(resSpoofedPlain.cached, false);
    assert.equal(resSpoofedPlain.uploaded_bytes_verified, false);

    //    (d) Positive control: gallery option matching exact content-addressed `__sha256_<12hex>` authorizes verified cache hit!
    let snapOkCalls = 0;
    const vmContentAddressedHit = loadBackgroundVm({
      initialTabs: [
        { id: 904, url: 'https://flow.google.com/project/flow_rt_maj02', status: 'complete', active: true, windowId: 1 },
      ],
      sendMessageImpl: async (_tabId, msg) => {
        if (msg?.action === 'inspectComposerAttachments') {
          snapOkCalls += 1;
          return { count: snapOkCalls >= 2 ? 1 : 0, errorCount: 0 };
        }
        return { ok: true };
      },
      executeScriptImpl: async ({ func }) => {
        const src = String(func || '');
        if (src.includes('plain_filename_unverified_skipped')) {
          return [{ result: { found: true, pickedText: staged.stagedFilename, clickedAdd: true, matchedBy: 'content_addressed_sha256' } }];
        }
        return [{ result: null }];
      },
    });
    const resVerifiedHit = await vmContentAddressedHit.exports.attachFilesViaChooser(904, [heroPath], {
      assetsMeta: [{ filePath: heroPath, filename: 'hero.png', sha256: heroSha, stagedFilePath: staged.stagedFilePath }],
    });
    assert.equal(resVerifiedHit.ok, true);
    assert.equal(resVerifiedHit.steps[0].cached, true);
    assert.equal(resVerifiedHit.steps[0].uploaded_bytes_verified, true);
    assert.equal(resVerifiedHit.steps[0].verification_level, 'content_addressed_gallery_verified');
  });
});
