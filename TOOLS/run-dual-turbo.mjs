#!/usr/bin/env node
/**
 * 1STUDIO Dual-Profile Turbo Runner (V3.1 — Portable, Durable Command Polling, Fail-Closed Pre-Upload)
 *
 * Implements F07, F08, F13, RT-08, RT-10, RT-12, RT-14:
 *   - Uses `process.execPath` and `path.resolve(__dirname, 'flow-ctl.mjs')` (ZERO hardcoded E:\ paths!).
 *   - Polls durable `GET /command/:id` (never relies on shared `extensionState.lastInspect` on V3.1 bridge).
 *   - STOPS IMMEDIATELY and exits non-zero if `preupload_assets` fails, times out, or leaves missing/unknown assets (F07 / RT-08).
 *   - Passes `--idempotency-key` and `--account-id` to `flow-ctl.mjs` (RT-04 / RT-12).
 *   - Labels dry-run timing explicitly as `estimated_only_not_measured` (NEVER conflated with measured RT-14 benchmark!).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NODE_BIN = process.execPath;
const FLOW_CTL = path.resolve(__dirname, 'flow-ctl.mjs');

function argVal(name, def = null) {
  const idx = process.argv.indexOf(name);
  return (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--'))
    ? process.argv[idx + 1]
    : def;
}

function buildHeaders(hasBody = false) {
  const headers = {};
  if (hasBody) headers['Content-Type'] = 'application/json';
  if (process.env.FLOW_BRIDGE_TOKEN) {
    headers['X-Studio-Bridge-Token'] = process.env.FLOW_BRIDGE_TOKEN;
  }
  return headers;
}

async function postJson(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || j.message || `HTTP ${r.status}`);
  return j;
}

async function getJson(url) {
  const r = await fetch(url, { headers: buildHeaders(false) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, body: j };
}

async function runPreupload(bridgeUrl, { projectId, accountId, files, idempotencyKey, timeoutMs = 95_000 }) {
  const unique = [...new Set(files.filter(Boolean))];
  if (!unique.length) return { ok: true, status: 'SUCCEEDED', uploaded: 0, ready: [], failed: [], unknown: [], missing: [] };

  const cmdResp = await postJson(`${bridgeUrl}/command`, {
    action: 'preupload_assets',
    target_project_id: projectId,
    target_account_id: accountId,
    idempotency_key: idempotencyKey,
    deadline_sec: Math.ceil(timeoutMs / 1000),
    args: { projectId, accountId, files: unique },
  });
  const cmdId = cmdResp.command?.command_id || cmdResp.command?.id;
  if (!cmdId) {
    return { ok: false, status: 'FAILED', code: 'COMMAND_ID_MISSING', error: 'Bridge did not return command_id' };
  }

  console.log(`[turbo] preupload_assets (${unique.length} unique images) -> proj ${projectId.slice(0, 8)} (${cmdId})`);
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));

    // Primary V3.1 path: poll durable GET /command/:id (F08 / RT-10)
    const cmdPoll = await getJson(`${bridgeUrl}/command/${encodeURIComponent(cmdId)}`);
    if (cmdPoll.ok && cmdPoll.body && cmdPoll.body.command) {
      const cmd = cmdPoll.body.command;
      if (cmd.status === 'SUCCEEDED') {
        const inner = cmd.result || {};
        // Fail-closed even if status says SUCCEEDED: verify inner.ok !== false & 0 failed/unknown/missing!
        const hasFailures =
          inner.ok === false ||
          (Array.isArray(inner.failed) && inner.failed.length > 0) ||
          (Array.isArray(inner.unknown) && inner.unknown.length > 0) ||
          (Array.isArray(inner.missing) && inner.missing.length > 0) ||
          Number(inner.remainingUploading || 0) > 0;
        if (hasFailures) {
          return {
            ok: false,
            status: 'FAILED',
            code: inner.code || 'ASSET_NOT_READY',
            command_id: cmdId,
            result: inner,
          };
        }
        return { ok: true, status: 'SUCCEEDED', command_id: cmdId, result: inner };
      }
      if (cmd.status === 'FAILED' || cmd.status === 'UNKNOWN' || cmd.status === 'TIMED_OUT') {
        return {
          ok: false,
          status: cmd.status,
          code: cmd.error_code || (cmd.status === 'TIMED_OUT' ? 'UPLOAD_TIMEOUT' : 'PREUPLOAD_FAILED'),
          error: cmd.error_message || `preupload command ended with status ${cmd.status}`,
          command_id: cmdId,
          result: cmd.result || null,
        };
      }
      continue;
    }

    // Legacy fallback ONLY when bridge does not expose /command/:id (HTTP 404)
    if (cmdPoll.status === 404) {
      const h = await getJson(`${bridgeUrl}/health`);
      const li = h.body?.extensionState?.lastInspect;
      if (li && li.commandId === cmdId) {
        const inner = li.result || li;
        const ok = inner.ok === true && !li.error && Number(inner.remainingUploading || 0) === 0;
        return { ok, status: ok ? 'SUCCEEDED' : 'FAILED', code: inner.code || (ok ? 'OK' : 'UPLOAD_TIMEOUT'), command_id: cmdId, result: inner };
      }
    }
  }

  return { ok: false, status: 'TIMED_OUT', code: 'UPLOAD_TIMEOUT', command_id: cmdId, error: 'preupload_timeout' };
}

async function main() {
  const projectDir = argVal('--project');
  const scenesFile = argVal('--file');
  const projectsRaw = argVal('--projects', '');
  const accountId = argVal('--account-id', process.env.FLOW_DEFAULT_ACCOUNT_ID || 'default');
  const idempotencyPrefix = argVal('--idempotency-key', '');
  const bridgeUrl = (argVal('--bridge-url') || process.env.FLOW_BRIDGE_URL || `http://127.0.0.1:${process.env.FLOW_BRIDGE_PORT || '8765'}`).replace(/\/$/, '');
  const delaySec = Number(argVal('--delay', '45'));
  const doPreupload = process.argv.includes('--preupload');
  const dryRun = process.argv.includes('--dry-run');

  const projectIds = projectsRaw.split(',').map((s) => s.trim()).filter(Boolean);
  if (!projectDir || !scenesFile || !projectIds.length) {
    console.error(
      'Usage: node run-dual-turbo.mjs --project <dir> --file <scenes.json> --projects <idA[,idB]> [--account-id <id>] [--idempotency-key <key>] [--bridge-url <url>] [--delay 45] [--preupload] [--dry-run]'
    );
    process.exit(1);
  }

  const resolvedProjectDir = path.resolve(projectDir);
  const resolvedScenesFile = path.resolve(scenesFile);
  const rawScenesText = fs.readFileSync(resolvedScenesFile, 'utf8').replace(/^\uFEFF/, '');
  const doc = JSON.parse(rawScenesText);
  const scenes = Array.isArray(doc) ? doc : (doc.scenes || []);
  if (!scenes.length) throw new Error('scenes JSON rỗng');

  const baseIdemKey =
    idempotencyPrefix ||
    `turbo_${crypto.createHash('sha256').update(`${resolvedProjectDir}|${projectIds.join(',')}|${rawScenesText}`).digest('hex').slice(0, 16)}`;

  const n = projectIds.length;
  const chunkSize = Math.ceil(scenes.length / n);
  const splits = projectIds
    .map((pid, idx) => {
      const slice = scenes.slice(idx * chunkSize, (idx + 1) * chunkSize);
      const uniqueRefs = [...new Set(slice.flatMap((s) => s.refs || []).filter(Boolean))];
      return {
        projectId: pid,
        slice,
        uniqueRefs,
        splitIndex: idx,
        preuploadIdemKey: `${baseIdemKey}:preupload:${pid}`,
        pushIdemKey: `${baseIdemKey}:push:${pid}`,
      };
    })
    .filter((s) => s.slice.length > 0);

  const roughEstimateMin = Math.round(((chunkSize - 1) * delaySec + 110) / 60);

  console.log(
    JSON.stringify(
      {
        mode: n > 1 ? 'DUAL_PROFILE_TURBO' : 'SINGLE_PROFILE_TURBO',
        accountId,
        bridgeUrl,
        idempotencyBaseKey: baseIdemKey,
        totalScenes: scenes.length,
        delaySeconds: delaySec,
        estimated_only_not_measured: true,
        estimatedGenMinutes: roughEstimateMin,
        benchmarkDisclaimer:
          'estimatedGenMinutes is estimated_only_not_measured (planning heuristic ONLY — NOT a measured RT-14 live benchmark).',
        splits: splits.map((s) => ({
          projectId: s.projectId,
          count: s.slice.length,
          first: s.slice[0].label,
          last: s.slice[s.slice.length - 1].label,
          uniqueRefs: s.uniqueRefs.length,
          pushIdempotencyKey: s.pushIdemKey,
        })),
      },
      null,
      2
    )
  );

  if (dryRun) return;

  const tmpDir = path.join(path.dirname(resolvedScenesFile), '_turbo_splits');
  fs.mkdirSync(tmpDir, { recursive: true });

  for (const sp of splits) {
    if (doPreupload && sp.uniqueRefs.length) {
      const pr = await runPreupload(bridgeUrl, {
        projectId: sp.projectId,
        accountId,
        files: sp.uniqueRefs,
        idempotencyKey: sp.preuploadIdemKey,
      });
      console.log(`[turbo] preupload result (${sp.projectId.slice(0, 8)}):`, JSON.stringify(pr));
      // F07 / RT-08: HARD STOP on pre-upload failure or timeout — NEVER continue pushing unverified shots!
      if (!pr.ok) {
        console.error(
          `[turbo] HALTED (fail-closed F07/RT-08): preupload_assets failed/timed out for project ${sp.projectId} (${pr.code || pr.status || 'UPLOAD_TIMEOUT'}). Refusing to push video batch!`
        );
        process.exit(2);
      }
    }

    const splitFile = path.join(
      tmpDir,
      `split_${sp.projectId.slice(0, 8)}_${sp.slice[0].label}_to_${sp.slice[sp.slice.length - 1].label}.json`
    );
    fs.writeFileSync(splitFile, JSON.stringify({ scenes: sp.slice }, null, 2), 'utf8');

    const ctlArgs = [
      FLOW_CTL,
      'push',
      '--mode', 'video',
      '--project', resolvedProjectDir,
      '--project-id', sp.projectId,
      '--account-id', accountId,
      '--idempotency-key', sp.pushIdemKey,
      '--file', splitFile,
      '--labels', sp.slice.map((x) => x.label).join(','),
      '--delay', String(delaySec),
      '--autostart',
    ];
    const out = execFileSync(NODE_BIN, ctlArgs, {
      encoding: 'utf8',
      env: { ...process.env, FLOW_BRIDGE_URL: bridgeUrl },
    });
    console.log(`[turbo] pushed ${sp.slice.length} shots -> ${sp.projectId}:`, out.trim());
  }
}

main().catch((e) => {
  console.error('[turbo] ERROR:', e.message);
  process.exit(1);
});
