#!/usr/bin/env node
/**
 * 1STUDIO Dual-Profile Turbo Runner (v1.7.0 — Cuts 25-shot 3-min Generation from 72 min -> ~15-20 min!)
 *
 * How it works:
 *   1. Reads any 1STUDIO scenes JSON ({ scenes: [{ label, prompt, refs[] }] }).
 *   2. Splits scenes evenly across 1 or 2 Google Flow projects running in separate Chrome profiles!
 *   3. Fires `preupload_assets` ONCE per profile (uploads all unique Pre-Prod images in 1 multi-file CDP call ~25s!).
 *   4. Pushes BOTH project-scoped batches simultaneously into flow-bridge (`batchesByProject`) with turbo `--delay 45`!
 *
 * Usage:
 *   node E:\1studio\TOOLS\run-dual-turbo.mjs \
 *     --project "E:\1studio\PROJECTS\bruno-ep01-full-3min" \
 *     --file "E:\1studio\PROJECTS\bruno-ep01-full-3min\v2_master\scenes_ep01_v2_25shots.json" \
 *     --projects "<projectIdA>,<projectIdB>" \
 *     --delay 45 --preupload
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const NODE = 'E:\\ProgramFile\\nodejs\\node.exe';
const FLOW_CTL = 'E:\\1studio\\TOOLS\\flow-ctl.mjs';
const BRIDGE = 'http://127.0.0.1:8765';

function argVal(name, def = null) {
  const idx = process.argv.indexOf(name);
  return (idx !== -1 && process.argv[idx + 1]) ? process.argv[idx + 1] : def;
}

async function postJson(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

async function runPreupload(projectId, files) {
  const unique = [...new Set(files.filter(Boolean))];
  if (!unique.length) return { ok: true, uploaded: 0 };
  const cmd = await postJson(`${BRIDGE}/command`, {
    action: 'preupload_assets',
    args: { projectId, files: unique }
  });
  const cmdId = cmd.command?.id;
  console.log(`[turbo] preupload_assets (${unique.length} unique images) -> proj ${projectId.slice(0, 8)} (${cmdId})`);
  const deadline = Date.now() + 95_000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 2000));
    const h = await (await fetch(`${BRIDGE}/health`)).json();
    const li = h.extensionState?.lastInspect;
    if (li && li.commandId === cmdId) return li;
  }
  return { ok: false, error: 'preupload_timeout' };
}

async function main() {
  const projectDir = argVal('--project');
  const scenesFile = argVal('--file');
  const projectsRaw = argVal('--projects', '');
  const delaySec = Number(argVal('--delay', '45'));
  const doPreupload = process.argv.includes('--preupload');
  const dryRun = process.argv.includes('--dry-run');

  const projectIds = projectsRaw.split(',').map(s => s.trim()).filter(Boolean);
  if (!projectDir || !scenesFile || !projectIds.length) {
    console.error('Usage: node run-dual-turbo.mjs --project <dir> --file <scenes.json> --projects <idA[,idB]> [--delay 45] [--preupload] [--dry-run]');
    process.exit(1);
  }

  const doc = JSON.parse(fs.readFileSync(scenesFile, 'utf8').replace(/^\uFEFF/, ''));
  const scenes = Array.isArray(doc) ? doc : (doc.scenes || []);
  if (!scenes.length) throw new Error('scenes JSON rỗng');

  // Split evenly across N projects (1 or 2)
  const n = projectIds.length;
  const chunkSize = Math.ceil(scenes.length / n);
  const splits = projectIds.map((pid, idx) => {
    const slice = scenes.slice(idx * chunkSize, (idx + 1) * chunkSize);
    const uniqueRefs = [...new Set(slice.flatMap(s => s.refs || []).filter(Boolean))];
    return { projectId: pid, slice, uniqueRefs };
  }).filter(s => s.slice.length > 0);

  console.log(JSON.stringify({
    mode: n > 1 ? 'DUAL_PROFILE_TURBO' : 'SINGLE_PROFILE_TURBO',
    totalScenes: scenes.length,
    delaySeconds: delaySec,
    estimatedGenMinutes: Math.round(((chunkSize - 1) * delaySec + 110) / 60),
    splits: splits.map(s => ({ projectId: s.projectId, count: s.slice.length, first: s.slice[0].label, last: s.slice[s.slice.length - 1].label, uniqueRefs: s.uniqueRefs.length }))
  }, null, 2));

  if (dryRun) return;

  const tmpDir = path.join(path.dirname(scenesFile), '_turbo_splits');
  fs.mkdirSync(tmpDir, { recursive: true });

  for (const sp of splits) {
    if (doPreupload && sp.uniqueRefs.length) {
      const pr = await runPreupload(sp.projectId, sp.uniqueRefs);
      console.log(`[turbo] preupload result (${sp.projectId.slice(0, 8)}):`, JSON.stringify(pr.result || pr));
    }
    const splitFile = path.join(tmpDir, `split_${sp.projectId.slice(0, 8)}_${sp.slice[0].label}_to_${sp.slice[sp.slice.length - 1].label}.json`);
    fs.writeFileSync(splitFile, JSON.stringify({ scenes: sp.slice }, null, 2), 'utf8');
    const out = execFileSync(NODE, [
      FLOW_CTL, 'push',
      '--mode', 'video',
      '--project', projectDir,
      '--project-id', sp.projectId,
      '--file', splitFile,
      '--labels', sp.slice.map(x => x.label).join(','),
      '--delay', String(delaySec),
      '--autostart'
    ], { encoding: 'utf8' });
    console.log(`[turbo] pushed ${sp.slice.length} shots -> ${sp.projectId}:`, out.trim());
  }
}

main().catch(e => {
  console.error('[turbo] ERROR:', e.message);
  process.exit(1);
});
