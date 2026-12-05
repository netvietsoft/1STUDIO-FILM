#!/usr/bin/env node
/**
 * 1STUDIO V2 Batch Harvester + Instant 24fps Internal Jump-Cut Pre-Check (AF-ERR-90)
 * Harvests ONLY newly rendered videos from V2 Flow Project (e80d0d3f-f7cd-4d9f-be05-b8bede4cdac9),
 * builds 3-frame-per-clip (START/MID/END) verification contact sheet for 1-glance visual QC!
 * Usage: node harvest-batch-v2.mjs <batchName> [maxCards=8]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const V2_DIR = 'E:\\1studio\\PROJECTS\\bruno-ep01-full-3min\\v2_master';
const BRIDGE = 'http://127.0.0.1:8765';
const FFMPEG = 'E:\\ProgramFile\\ffmpeg\\bin\\ffmpeg.exe';
const FFPROBE = 'E:\\ProgramFile\\ffmpeg\\bin\\ffprobe.exe';
const V2_PROJECT_ID = 'e80d0d3f-f7cd-4d9f-be05-b8bede4cdac9';

const batchName = process.argv[2] || `v2_batch_${Date.now()}`;
const maxCards = Number(process.argv[3] || 8);
const clipsDir = path.join(V2_DIR, 'clips');
const batchDir = path.join(clipsDir, '_batches', batchName);
const manifestPath = path.join(clipsDir, 'harvested_srcs.json');
fs.mkdirSync(batchDir, { recursive: true });

let knownSrcs = [];
if (fs.existsSync(manifestPath)) {
  try {
    const j = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    knownSrcs = Array.isArray(j.knownSrcs) ? j.knownSrcs : [];
  } catch {}
}

async function getJson(u) { return (await fetch(u)).json(); }
async function postJson(u, body) {
  return (await fetch(u, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })).json();
}

async function main() {
  const cmd = await postJson(`${BRIDGE}/command`, {
    action: 'harvest_videos',
    args: { saveDir: batchDir, excludeSrcs: knownSrcs, maxCards, projectId: V2_PROJECT_ID }
  });
  console.log(`[harvest-v2] Sent harvest_videos (${cmd.command?.id}, maxCards=${maxCards}) -> ${batchDir} (excluding ${knownSrcs.length} srcs)`);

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

  const newlySaved = (result.saved || []);
  const knownSet = new Set(knownSrcs);
  for (const s of newlySaved) { if (s.src) knownSet.add(s.src); }
  fs.writeFileSync(manifestPath, JSON.stringify({
    updatedAt: new Date().toISOString(),
    tabUrl: result.tabUrl,
    totalInProject: result.totalFound,
    knownSrcs: [...knownSet]
  }, null, 2), 'utf8');

  // Extract START (0.6s), MID (4.0s), END (7.3s) for EVERY clip -> builds a 3-column forensic strip per clip!
  const mp4s = fs.readdirSync(batchDir).filter(f => /\.mp4$/i.test(f)).sort();
  const probed = [];
  const tileInputs = [];
  const tileFilters = [];
  let tIdx = 0;

  for (const f of mp4s) {
    const full = path.join(batchDir, f);
    try {
      const pj = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=width,height', '-of', 'json', full], { encoding: 'utf8' }));
      const dur = Number(pj.format?.duration || 0);
      const v = (pj.streams || []).find(s => s.width);
      probed.push({ file: f, durationSec: Number(dur.toFixed(2)), res: v ? `${v.width}x${v.height}` : '', bytes: fs.statSync(full).size });

      const stamps = [
        ['S', Math.min(0.6, dur * 0.1)],
        ['M', Math.max(0.5, dur * 0.5)],
        ['E', Math.max(0.8, dur - 0.7)]
      ];
      for (const [tag, sec] of stamps) {
        const jpg = path.join(batchDir, f.replace(/\.mp4$/i, `_${tag}.jpg`));
        execFileSync(FFMPEG, ['-y', '-ss', sec.toFixed(2), '-i', full, '-frames:v', '1', '-q:v', '3', jpg], { stdio: 'ignore' });
        tileInputs.push('-i', jpg);
        const lbl = `${f.replace('.mp4', '')} ${tag} (${sec.toFixed(1)}s)`;
        tileFilters.push(
          `[${tIdx}:v]scale=480:270,drawbox=x=0:y=0:w=220:h=28:color=black@0.72:t=fill,` +
          `drawtext=expansion=none:text='${lbl}':fontcolor=white:fontsize=16:x=8:y=6[v${tIdx}]`
        );
        tIdx++;
      }
    } catch (e) {
      probed.push({ file: f, error: e.message });
    }
  }

  let sheetPath = null;
  if (mp4s.length >= 1 && tIdx === mp4s.length * 3) {
    sheetPath = path.join(batchDir, `${batchName}_3frame_sheet.jpg`);
    const layout = [];
    for (let r = 0; r < mp4s.length; r++) {
      for (let c = 0; c < 3; c++) layout.push(`${c * 480}_${r * 270}`);
    }
    const ins = Array.from({ length: tIdx }, (_, i) => `[v${i}]`).join('');
    tileFilters.push(`${ins}xstack=inputs=${tIdx}:layout=${layout.join('|')}[out]`);
    execFileSync(FFMPEG, ['-y', ...tileInputs, '-filter_complex', tileFilters.join(';'), '-map', '[out]', '-q:v', '2', sheetPath], { stdio: 'ignore' });
  }

  const latestState = await getJson(`${BRIDGE}/state`);
  const logFile = path.join(V2_DIR, 'flow_queue_log.json');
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
  console.error('[harvest-v2] ERROR:', e.message);
  process.exit(1);
});
