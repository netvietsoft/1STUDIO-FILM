#!/usr/bin/env node
/**
 * Push a selected subset of shots (e.g. 1,2,3,4,5 or 14,19) from scenes_ep01_25shots.json
 * with exact SHOT_XXX labels, enforcing Gate #2 (PREPROD_ASSET_LOCK) & Dialogue-Only law!
 * Usage: node run-batch.mjs 1,2,3,4,5 [--delay 95]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PROJ_DIR = 'E:\\1studio\\PROJECTS\\bruno-ep01-full-3min';
const SCENES_FILE = path.join(PROJ_DIR, 'scenes_ep01_25shots.json');
const FLOW_CTL = 'E:\\1studio\\TOOLS\\flow-ctl.mjs';
const NODE = 'E:\\ProgramFile\\nodejs\\node.exe';

const rawNums = (process.argv[2] || '').split(',').map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n >= 1 && n <= 25);
if (!rawNums.length) {
  console.error('Usage: node run-batch.mjs 1,2,3,4,5 [--delay 95]');
  process.exit(1);
}
const delayIdx = process.argv.indexOf('--delay');
const delaySec = delayIdx !== -1 && process.argv[delayIdx + 1] ? Number(process.argv[delayIdx + 1]) : 95;

const allScenes = JSON.parse(fs.readFileSync(SCENES_FILE, 'utf8').replace(/^\uFEFF/, ''));
const prompts = rawNums.map(n => allScenes[n - 1]);
const labels = rawNums.map(n => `SHOT_${String(n).padStart(3, '0')}`);

const batchDir = path.join(PROJ_DIR, '_batches');
fs.mkdirSync(batchDir, { recursive: true });
const tmpFile = path.join(batchDir, `batch_${labels[0]}_to_${labels[labels.length - 1]}.json`);
fs.writeFileSync(tmpFile, JSON.stringify(prompts, null, 2), 'utf8');

const out = execFileSync(NODE, [
  FLOW_CTL, 'push',
  '--mode', 'video',
  '--project', PROJ_DIR,
  '--project-id', '7f7de031-931a-4b20-b497-7ade080761ae',
  '--file', tmpFile,
  '--labels', labels.join(','),
  '--delay', String(delaySec),
  '--autostart'
], { encoding: 'utf8' });
console.log(out);
