#!/usr/bin/env node
/**
 * 1STUDIO V2 Image-Anchored Batch Runner (AF-ERR-88 / ENG-ERR-89)
 * Pushes selected shots from v2_master/scenes_ep01_v2_25shots.json WITH 3 locked Pre-Prod referenceImages[]
 * per shot directly into our clean V2 Google Flow Project (e80d0d3f-f7cd-4d9f-be05-b8bede4cdac9)!
 * Usage: node run-batch-v2.mjs 1,2,3,4,5 [--delay 100]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PROJ_DIR = 'E:\\1studio\\PROJECTS\\bruno-ep01-full-3min';
const V2_DIR = path.join(PROJ_DIR, 'v2_master');
const SCENES_FILE = path.join(V2_DIR, 'scenes_ep01_v2_25shots.json');
const FLOW_CTL = 'E:\\1studio\\TOOLS\\flow-ctl.mjs';
const NODE = 'E:\\ProgramFile\\nodejs\\node.exe';
const V2_PROJECT_ID = 'e80d0d3f-f7cd-4d9f-be05-b8bede4cdac9';

const rawNums = (process.argv[2] || '').split(',').map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n >= 1 && n <= 25);
if (!rawNums.length) {
  console.error('Usage: node run-batch-v2.mjs 1,2,3,4,5 [--delay 100]');
  process.exit(1);
}
const delayIdx = process.argv.indexOf('--delay');
const delaySec = delayIdx !== -1 && process.argv[delayIdx + 1] ? Number(process.argv[delayIdx + 1]) : 100;

const doc = JSON.parse(fs.readFileSync(SCENES_FILE, 'utf8').replace(/^\uFEFF/, ''));
const selected = rawNums.map(n => doc.scenes[n - 1]);
const labels = selected.map(s => s.label);

const batchDir = path.join(V2_DIR, '_batches');
fs.mkdirSync(batchDir, { recursive: true });
const tmpFile = path.join(batchDir, `v2_batch_${labels[0]}_to_${labels[labels.length - 1]}.json`);
fs.writeFileSync(tmpFile, JSON.stringify({ scenes: selected }, null, 2), 'utf8');

const out = execFileSync(NODE, [
  FLOW_CTL, 'push',
  '--mode', 'video',
  '--project', PROJ_DIR,
  '--project-id', V2_PROJECT_ID,
  '--file', tmpFile,
  '--labels', labels.join(','),
  '--delay', String(delaySec),
  '--autostart'
], { encoding: 'utf8' });
console.log(out);
