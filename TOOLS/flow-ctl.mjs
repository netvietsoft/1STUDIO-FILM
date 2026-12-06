#!/usr/bin/env node
/**
 * 1STUDIO Flow Bridge Controller CLI (Zero-Dependency, 100% Portable)
 * Path: TOOLS/flow-ctl.mjs
 *
 * Commands:
 *   node flow-ctl.mjs status
 *   node flow-ctl.mjs preprod-init <project-dir> [--title "..."] [--duration 180] [--characters "bruno,pips"] [--backgrounds "cabin,clearing"]
 *   node flow-ctl.mjs preprod-check <project-dir>
 *   node flow-ctl.mjs postprod-check <project-dir> [--expected N] [--no-bridge-log]
 *   node flow-ctl.mjs push --mode image --file assets.json [--prefix ASSET] [--ratio 16:9] [--delay 45] [--autostart]
 *   node flow-ctl.mjs push --mode video --project <project-dir> --file scenes.json [--delay 90] [--autostart]
 *   node flow-ctl.mjs control <start|stop|retry_errors|clear|set_mode|harvest_images|harvest_videos|inspect_tab|open_project|reload_tab|reload> [--mode image|video] [--ratio 16:9] [--save-dir <dir>]
 *   node flow-ctl.mjs wait [--timeout 600]
 *   node flow-ctl.mjs export-playwright-cookies [--in <netscape.txt>] [--out <storageState.json>]
 *
 * Security rule: NEVER prints raw cookie values or auth tokens.
 * Hard Studio Law (AF-ERR-83..87 & ENG-ERR-86..88):
 *   1. push --mode video is HARD-BLOCKED unless preprod-check PASS AND 100% prompts include "no background music"!
 *   2. postprod-check MUST PASS (log checked + 100% SHOT_001..N intact, 0 skipped/missing shots) BEFORE local post-production!
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const {
  initPreprodWorkspace,
  verifyPreprodGate,
  validateVideoPromptsNoMusic,
  verifyPostprodReadyGate
} = require(path.join(__dirname, 'preprod-gate.cjs'));
const STUDIO_ROOT = path.resolve(__dirname, '..');
const BRIDGE_URL = (process.env.FLOW_BRIDGE_URL || `http://127.0.0.1:${process.env.FLOW_BRIDGE_PORT || '8765'}`).replace(/\/$/, '');
const DEFAULT_COOKIES_TXT = path.join(STUDIO_ROOT, 'RESOURES', 'flow.google.com_cookies.txt');
const DEFAULT_STORAGE_JSON = path.join(STUDIO_ROOT, 'RESOURES', 'flow.playwright.storageState.json');

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[k] = true;
      } else {
        flags[k] = next;
        i++;
      }
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function parseNetscapeCookies(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const nowSec = Math.floor(Date.now() / 1000);
  const cookies = [];
  let expired = 0;
  let valid = 0;
  let session = 0;
  const domains = {};

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let httpOnly = false;
    let clean = trimmed;
    if (clean.startsWith('#HttpOnly_')) {
      httpOnly = true;
      clean = clean.slice('#HttpOnly_'.length);
    } else if (clean.startsWith('#')) {
      continue;
    }
    const parts = clean.split('\t');
    if (parts.length < 7) continue;
    const [domain, _flag, cookiePath, secureStr, expStr, name, value] = parts;
    const expires = Number(expStr) || -1;
    if (expires <= 0) session++;
    else if (expires < nowSec) expired++;
    else valid++;

    domains[domain] = (domains[domain] || 0) + 1;
    cookies.push({
      name,
      value,
      domain,
      path: cookiePath || '/',
      expires: expires > 0 ? expires : -1,
      httpOnly,
      secure: String(secureStr).toUpperCase() === 'TRUE',
      sameSite: 'Lax',
    });
  }

  return {
    file: filePath,
    total: cookies.length,
    validNonExpired: valid,
    sessionCookies: session,
    expiredCookies: expired,
    domains,
    cookies,
  };
}

async function reqJson(method, endpoint, body) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (process.env.FLOW_BRIDGE_TOKEN) headers['X-Studio-Bridge-Token'] = process.env.FLOW_BRIDGE_TOKEN;
  const res = await fetch(`${BRIDGE_URL}${endpoint}`, {
    method,
    headers: Object.keys(headers).length ? headers : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

async function cmdStatus(flags) {
  let health = null;
  let bridgeErr = null;
  try {
    health = await reqJson('GET', '/health');
  } catch (e) {
    bridgeErr = e.message;
  }

  const cookiePath = flags.cookies || DEFAULT_COOKIES_TXT;
  const parsed = parseNetscapeCookies(cookiePath);
  const cookieMeta = parsed
    ? {
        exists: true,
        file: parsed.file,
        total: parsed.total,
        validNonExpired: parsed.validNonExpired,
        sessionCookies: parsed.sessionCookies,
        expiredCookies: parsed.expiredCookies,
        domains: parsed.domains,
      }
    : { exists: false, file: cookiePath };

  const playwrightStorageExists = fs.existsSync(DEFAULT_STORAGE_JSON);

  console.log(JSON.stringify({
    bridgeUrl: BRIDGE_URL,
    bridgeReachable: !bridgeErr,
    bridgeError: bridgeErr,
    health,
    cookiesBackup: cookieMeta,
    playwrightStorageReady: playwrightStorageExists,
  }, null, 2));
}

function cmdPreprodInit(projectDir, flags) {
  if (!projectDir) throw new Error('Cần đường dẫn dự án: node flow-ctl.mjs preprod-init "<project-dir>"');
  const characters = flags.characters ? String(flags.characters).split(',').map(s => s.trim()).filter(Boolean) : undefined;
  const backgrounds = flags.backgrounds ? String(flags.backgrounds).split(',').map(s => s.trim()).filter(Boolean) : undefined;
  const res = initPreprodWorkspace(projectDir, {
    title: flags.title,
    targetDurationSec: flags.duration ? Number(flags.duration) : 180,
    characters,
    backgrounds,
    force: !!flags.force,
  });
  console.log(JSON.stringify(res, null, 2));
}

function cmdPreprodCheck(projectDir, flags = {}) {
  const res = verifyPreprodGate(projectDir, { strictV3: !!flags['strict-v3'] });
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exit(Number.isInteger(res.exit_code) ? res.exit_code : 4);
}

async function cmdPostprodCheck(projectDir, flags) {
  let bridgeState = null;
  if (!flags['no-bridge-log']) {
    try { bridgeState = await reqJson('GET', '/state'); } catch { /* bridge offline -> check disk logs only */ }
  }
  // MAJ-03: strictV3 is ON by default in V3.1; explicit --no-strict-v3 required to disable
  const strictV3 = flags['no-strict-v3'] ? false : true;
  const res = verifyPostprodReadyGate(projectDir, {
    expectedShots: flags.expected ? Number(flags.expected) : undefined,
    bridgeState,
    probeMedia: !flags['no-probe'],
    strictV3,
    audioPolicy: flags['audio-policy'] ? String(flags['audio-policy']) : undefined,
    dialogueRequired: flags['silent-intentional'] ? false : undefined,
    fullDecode: !flags['no-full-decode']
  });
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exit(Number.isInteger(res.exit_code) ? res.exit_code : 2);
}

async function cmdPush(flags) {
  let prompts = [];
  let referenceImages = undefined;
  let embeddedLabels = undefined;
  if (flags.file) {
    const raw = fs.readFileSync(flags.file, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : (parsed.prompts || parsed.scenes || []);
    if (arr.length && typeof arr[0] === 'object' && arr[0] !== null) {
      prompts = arr.map(x => String(x.prompt || '').trim());
      if (arr.some(x => Array.isArray(x.refs) && x.refs.length)) {
        referenceImages = arr.map(x => Array.isArray(x.refs) ? x.refs : []);
      }
      if (arr.some(x => x.label)) {
        embeddedLabels = arr.map((x, idx) => x.label || `SHOT_${String(idx + 1).padStart(3, '0')}`);
      }
    } else {
      prompts = arr;
    }
    if (!referenceImages && parsed && Array.isArray(parsed.referenceImages)) {
      referenceImages = parsed.referenceImages;
    }
  } else if (flags.prompt) {
    prompts = [String(flags.prompt)];
  } else {
    throw new Error('Cần --file <scenes.json> hoặc --prompt "<prompt>"');
  }
  if (!prompts.length) throw new Error('Danh sách prompt rỗng.');

  const mode = flags.mode === 'image' ? 'image' : 'video';
  const allowDraftT2v = !!flags['allow-draft-t2v'];
  const projectDir = flags.project ? path.resolve(flags.project) : undefined;

  // HARD GATE 1 (AF-ERR-87 / ENG-ERR-88): Gen video CHỈ CÓ THOẠI, KHÔNG NHẠC NỀN!
  if (mode === 'video') {
    const noBgm = validateVideoPromptsNoMusic(prompts);
    if (!noBgm.ok) {
      console.error(JSON.stringify({
        ok: false,
        code: 'VIDEO_PROMPT_MUST_EXCLUDE_BGM',
        law: '1STUDIO Hard Law AF-ERR-87 / ENG-ERR-88',
        message: 'BỊ CHẶN: Gen video CHỈ CÓ THOẠI, TUYỆT ĐỐI KHÔNG NHẠC NỀN — nhạc nền xử lý 100% ở hậu kỳ Local! Bổ sung "no background music" vào mọi prompt video.',
        violations: noBgm.violations
      }, null, 2));
      process.exit(1);
    }
  }

  const strictV3 = !!flags['strict-v3'] || process.env.FLOW_ENFORCE_MONEY_GATE === '1';

  // HARD GATE 2 (AF-ERR-85 / ENG-ERR-87 / SOP V3.0): Cấm đẩy Video sản xuất nếu chưa đủ 6 Bộ Tài Sản Tiền Kỳ LOCKED (và Approval + MoneyGate khi strictV3)!
  if (mode === 'video' && strictV3) {
    if (!flags['approval-id'] || !flags['reservation-id']) {
      console.error(JSON.stringify({
        ok: false,
        code: 'MONEY_GATE_APPROVAL_REQUIRED',
        law: '1STUDIO SOP V3.0 Money Gate',
        message: 'BỊ CHẶN (--strict-v3 / FLOW_ENFORCE_MONEY_GATE=1): Bắt buộc truyền --approval-id và --reservation-id từ MoneyGate trước khi đẩy lệnh gen Video!',
      }, null, 2));
      process.exit(1);
    }
  }
  if (mode === 'video' && !allowDraftT2v) {
    const gate = verifyPreprodGate(projectDir, { strictV3 });
    if (!gate.ok) {
      console.error(JSON.stringify({
        ok: false,
        code: 'PREPROD_ASSET_LOCK_REQUIRED',
        law: '1STUDIO Hard Law AF-ERR-85 / AF-ERR-86 / ENG-ERR-87',
        message: 'BỊ CHẶN: Không thể gen Video khi chưa hoàn tất & khóa đủ 6 Bộ Tài Sản Tiền Kỳ (Nhân vật 360°/Cảm xúc/Quần áo-Giày dép-Phụ kiện + Background đa góc + Đạo cụ + Lookdev + Keyframes + Voice/Music Bible)!',
        missing: gate.missing,
        howToProceed: [
          '1. Khởi tạo cấu trúc 6 Bộ Tiền Kỳ: node flow-ctl.mjs preprod-init "<project-dir>"',
          '2. Gen ảnh Tiền Kỳ trên Flow (Nano Banana 2.1): node flow-ctl.mjs push --mode image --file assets.json',
          '3. Duyệt & khóa lockStatus="LOCKED", xác nhận: node flow-ctl.mjs preprod-check "<project-dir>"',
          '4. Sau khi PASS mới chạy: node flow-ctl.mjs push --mode video --project "<project-dir>" --file scenes.json --delay 90'
        ]
      }, null, 2));
      process.exit(1);
    }
  } else if (mode === 'video' && allowDraftT2v && !flags.reason) {
    throw new Error('Dùng --allow-draft-t2v bắt buộc phải ghi --reason "<lý do test kỹ thuật>" (CẤM dùng cho tập phim sản xuất!).');
  }

  const payload = {
    prompts,
    mode,
    aspectRatio: flags.ratio || '16:9',
    labelPrefix: flags.prefix || (mode === 'image' ? 'ASSET' : 'SHOT'),
    labels: flags.labels ? String(flags.labels).split(',').map(s => s.trim()).filter(Boolean) : embeddedLabels,
    referenceImages,
    projectId: flags['project-id'] ? String(flags['project-id']) : undefined,
    providerProjectId: flags['provider-project-id'] ? String(flags['provider-project-id']) : undefined,
    accountId: flags['account-id'] ? String(flags['account-id']) : undefined,
    idempotencyKey: flags['idempotency-key'] ? String(flags['idempotency-key']) : undefined,
    projectDir,
    allowDraftT2v,
    approvalId: flags['approval-id'] ? String(flags['approval-id']) : undefined,
    reservationId: flags['reservation-id'] ? String(flags['reservation-id']) : undefined,
    strictV3
  };
  if (flags.delay) {
    const minDelay = mode === 'video' ? 30 : 30;
    payload.delaySeconds = Math.max(minDelay, Number(flags.delay));
  }
  if (flags.autostart) payload.autoStart = true;

  const res = await reqJson('POST', '/push', payload);
  console.log(JSON.stringify({ ok: true, mode, pushed: prompts.length, autoStart: !!payload.autoStart, ...res }, null, 2));
}

async function cmdControl(action, flags) {
  const valid = [
    'start', 'stop', 'retry_errors', 'clear', 'reload_tab', 'reload',
    'inspect_tab', 'open_project', 'new_project', 'test_attach', 'preupload_assets',
    'harvest_videos', 'harvest_images', 'set_mode', 'submit_job', 'reconcile_job', 'health_ping'
  ];
  if (!valid.includes(action)) {
    throw new Error(`Lệnh không hợp lệ "${action}". Chọn: ${valid.join(' | ')}`);
  }
  const body = { action };
  const args = {};
  if (flags && flags.url) args.url = flags.url;
  if (flags && flags.mode) args.mode = flags.mode;
  if (flags && flags.ratio) args.aspectRatio = flags.ratio;
  if (flags && flags['save-dir']) args.saveDir = path.resolve(flags['save-dir']);
  if (flags && flags['exclude-file']) {
    const rawEx = fs.readFileSync(path.resolve(flags['exclude-file']), 'utf8').replace(/^\uFEFF/, '');
    const parsedEx = JSON.parse(rawEx);
    args.excludeSrcs = Array.isArray(parsedEx) ? parsedEx : (parsedEx.allSrcs || []);
  }
  if (Object.keys(args).length) body.args = args;
  const res = await reqJson('POST', '/command', body);
  console.log(JSON.stringify(res, null, 2));
}

async function cmdWait(flags) {
  const timeoutSec = Math.max(30, Number(flags.timeout || 600));
  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    const h = await reqJson('GET', '/health');
    const q = h.extensionState?.queue;
    if (!h.pending && q && !q.running && q.counts?.pending === 0 && q.counts?.submitting === 0) {
      console.log(JSON.stringify({ done: true, counts: q.counts, items: q.items }, null, 2));
      return;
    }
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error(`Hết thời gian chờ (${timeoutSec}s). Kiểm tra bằng: node flow-ctl.mjs status`);
}

function cmdExportPlaywrightCookies(flags) {
  const inPath = path.resolve(flags.in || DEFAULT_COOKIES_TXT);
  const outPath = path.resolve(flags.out || DEFAULT_STORAGE_JSON);
  const parsed = parseNetscapeCookies(inPath);
  if (!parsed) throw new Error(`Không tìm thấy file cookie: ${inPath}`);

  // Keep only non-expired or session cookies for Playwright storageState
  const nowSec = Math.floor(Date.now() / 1000);
  const activeCookies = parsed.cookies.filter(c => c.expires === -1 || c.expires > nowSec);
  const storageState = {
    cookies: activeCookies,
    origins: [],
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(storageState, null, 2), 'utf8');

  // Print strictly safe metadata (ZERO values!)
  console.log(JSON.stringify({
    ok: true,
    source: inPath,
    output: outPath,
    exportedCookies: activeCookies.length,
    domains: parsed.domains,
    note: 'File output nằm trong RESOURES/ (đã được .gitignore bảo vệ).',
  }, null, 2));
}

async function main() {
  const { pos, flags } = parseArgs(process.argv.slice(2));
  const cmd = pos[0] || 'status';
  if (cmd === 'status') await cmdStatus(flags);
  else if (cmd === 'preprod-init') cmdPreprodInit(pos[1] || flags.project, flags);
  else if (cmd === 'preprod-check') cmdPreprodCheck(pos[1] || flags.project, flags);
  else if (cmd === 'postprod-check') await cmdPostprodCheck(pos[1] || flags.project, flags);
  else if (cmd === 'push') await cmdPush(flags);
  else if (cmd === 'control') await cmdControl(pos[1], flags);
  else if (cmd === 'wait') await cmdWait(flags);
  else if (cmd === 'export-playwright-cookies') cmdExportPlaywrightCookies(flags);
  else throw new Error(`Không rõ lệnh: ${cmd}. Dùng: status | preprod-init | preprod-check | postprod-check | push | control | wait | export-playwright-cookies`);
}

main().catch(err => {
  console.error('[flow-ctl] Lỗi:', err.message);
  process.exit(1);
});
