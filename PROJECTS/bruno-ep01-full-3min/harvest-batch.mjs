#!/usr/bin/env node
/**
 * Harvest ONLY newly rendered Flow videos for a batch, track harvested_srcs.json so we NEVER
 * duplicate clips across 5 batches, and render a contact-sheet preview JPEG of the batch!
 * Usage: node harvest-batch.mjs <batchName>  (e.g. batch_01)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PROJ_DIR = 'E:\\1studio\\PROJECTS\\bruno-ep01-full-3min';
const BRIDGE = 'http://127.0.0.1:8765';
const FFMPEG = 'E:\\ProgramFile\\ffmpeg\\bin\\ffmpeg.exe';
const FFPROBE = 'E:\\ProgramFile\\ffmpeg\\bin\\ffprobe.exe';

const batchName = process.argv[2] || `batch_${Date.now()}`;
const batchDir = path.join(PROJ_DIR, 'clips', '_batches', batchName);
const manifestPath = path.join(PROJ_DIR, 'clips', 'harvested_srcs.json');
fs.mkdirSync(batchDir, { recursive: true });

let knownSrcs = [];
if (fs.existsSync(manifestPath)) {
  try {
    const j = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    knownSrcs = Array.isArray(j.knownSrcs) ? j.knownSrcs : [];
  } catch {}
}

async function getJson(u) {
  const r = await fetch(u);
  return r.json();
}
async function postJson(u, body) {
  const r = await fetch(u, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return r.json();
}

async function main() {
  const beforeState = await getJson(`${BRIDGE}/state`);
  const prevTotal = Number(beforeState.lastInspect?.totalFound || 0);
  const startMs = Date.now();

  const maxCards = Number(process.argv[3] || 7);
  const cmd = await postJson(`${BRIDGE}/command`, {
    action: 'harvest_videos',
    args: { saveDir: batchDir, excludeSrcs: knownSrcs, maxCards, projectId: '7f7de031-931a-4b20-b497-7ade080761ae' }
  });
  console.log(`[harvest] Sent harvest_videos (${cmd.command?.id}, maxCards=${maxCards}) -> ${batchDir} (excluding ${knownSrcs.length} already-harvested srcs)`);

  // Wait strictly until extension finishes THIS exact commandId (v1.5.4+)!
  const deadline = Date.now() + 160_000;
  let result = null;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 4000));
    const h = await getJson(`${BRIDGE}/health`);
    const st = h.extensionState || {};
    if (st.lastInspect?.action === 'harvest_videos' && st.lastInspect?.commandId === cmd.command?.id) {
      result = st.lastInspect;
      break;
    }
  }
  if (!result) throw new Error('Timeout waiting for harvest_videos from extension.');

  // Update harvested_srcs.json with every successfully saved clip's src URL
  const newlySaved = (result.saved || []);
  const knownSet = new Set(knownSrcs);
  for (const s of newlySaved) {
    if (s.src) knownSet.add(s.src);
  }
  fs.writeFileSync(manifestPath, JSON.stringify({
    updatedAt: new Date().toISOString(),
    tabUrl: result.tabUrl,
    totalInProject: result.totalFound,
    knownSrcs: [...knownSet]
  }, null, 2), 'utf8');

  // Probe & extract mid-frame thumbnails for every MP4 in batchDir
  const mp4s = fs.readdirSync(batchDir).filter(f => /\.mp4$/i.test(f)).sort();
  const thumbPaths = [];
  const probed = [];
  for (const f of mp4s) {
    const full = path.join(batchDir, f);
    const outJpg = path.join(batchDir, f.replace(/\.mp4$/i, '_mid.jpg'));
    try {
      const pOut = execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=width,height', '-of', 'json', full], { encoding: 'utf8' });
      const pj = JSON.parse(pOut);
      const dur = Number(pj.format?.duration || 0);
      const v = (pj.streams || []).find(s => s.width);
      probed.push({ file: f, durationSec: Number(dur.toFixed(2)), res: v ? `${v.width}x${v.height}` : '', bytes: fs.statSync(full).size });
      execFileSync(FFMPEG, ['-y', '-ss', Math.min(3.5, Math.max(0.5, dur / 2)).toFixed(2), '-i', full, '-frames:v', '1', '-q:v', '3', outJpg], { stdio: 'ignore' });
      thumbPaths.push(outJpg);
    } catch (e) {
      probed.push({ file: f, error: e.message });
    }
  }

  // Build horizontal contact sheet of all thumbnails in this batch for instant 1-glance visual verification!
  let sheetPath = null;
  if (thumbPaths.length === 1) {
    sheetPath = thumbPaths[0];
  } else if (thumbPaths.length > 1) {
    sheetPath = path.join(batchDir, `${batchName}_contact_sheet.jpg`);
    const args = ['-y'];
    for (const tp of thumbPaths) args.push('-i', tp);
    const scales = thumbPaths.map((_, i) => `[${i}:v]scale=480:270,drawbox=x=0:y=0:w=140:h=34:color=black@0.75:t=fill[v${i}]`);
    const stack = thumbPaths.map((_, i) => `[v${i}]`).join('') + `hstack=inputs=${thumbPaths.length}[out]`;
    args.push('-filter_complex', [...scales, stack].join(';'), '-map', '[out]', '-q:v', '2', sheetPath);
    execFileSync(FFMPEG, args, { stdio: 'ignore' });
  }

  // Also save live queue log snapshot for postprod-check!
  const latestState = await getJson(`${BRIDGE}/state`);
  const logFile = path.join(PROJ_DIR, 'flow_queue_log.json');
  let history = [];
  if (fs.existsSync(logFile)) {
    try { history = JSON.parse(fs.readFileSync(logFile, 'utf8')).batches || []; } catch {}
  }
  history.push({ batchName, ts: new Date().toISOString(), tabUrl: result.tabUrl, queue: latestState.queue || null, newFound: result.newFound, savedCount: newlySaved.length });
  fs.writeFileSync(logFile, JSON.stringify({ updatedAt: new Date().toISOString(), batches: history }, null, 2), 'utf8');

  console.log(JSON.stringify({
    ok: true,
    batchName,
    tabUrl: result.tabUrl,
    totalFoundInFlow: result.totalFound,
    newFoundThisBatch: result.newFound,
    savedCount: newlySaved.length,
    errors: result.errors || [],
    probed,
    contactSheet: sheetPath
  }, null, 2));
}

main().catch(e => {
  console.error('[harvest] ERROR:', e.message);
  process.exit(1);
});
