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

/**
 * Loads the REAL `TOOLS/ExtentionVideo/extension/background.js` into an isolated Node vm.Context
 * with deterministic mock `chrome.*` APIs (ZERO live Chrome / ZERO network side effects).
 */
function loadBackgroundVm({
  initialTabs = [],
  initialStorage = {},
  fetchImpl = null,
  uploadScenario = null,
} = {}) {
  const storage = { ...initialStorage };
  const tabs = initialTabs.map((t) => ({ ...t }));
  let nextTabId = Math.max(100, ...tabs.map((t) => t.id || 0)) + 1;
  const createdTabs = [];
  const debuggerAttachCalls = [];
  const setFileInputCalls = [];
  const alarms = new Map();

  const state = {
    tabs,
    storage,
    createdTabs,
    debuggerAttachCalls,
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
      sendMessage: async (_tabId, msg) => {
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
      executeScript: async ({ func }) => {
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
