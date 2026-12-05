#!/usr/bin/env node
// flow-bridge.js — Cầu nối Claude Desktop → Extension "Claude to Flow".
// Chạy đồng thời 2 vai:
//   1. MCP server (stdio, JSON-RPC ndjson) — Claude Desktop tự khởi động qua
//      claude_desktop_config.json và gọi tool `send_scenes_to_flow`.
//   2. HTTP server 127.0.0.1:8765 — extension poll GET /pending mỗi 30s, POST /ack
//      sau khi nhận; POST /push cho script ngoài; GET /health để chẩn đoán.
// Không dependency — Node >= 18.
//
// LƯU Ý stdout là kênh JSON-RPC của MCP — log phải đi qua console.error (stderr).

const http = require('http');
const readline = require('readline');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { verifyPreprodGate, validateVideoPromptsNoMusic } = require(path.join(__dirname, '..', '..', 'preprod-gate.cjs'));

const PORT = parseInt(process.env.FLOW_BRIDGE_PORT || '8765', 10);

// Corpus JSONL (TASK-001 FilmOS): ground-truth {prompt, verdict người} từ pipeline thật.
// Mặc định ghi vào workspace FilmOS (bridge nằm ở ExtentionVideo/bridge/ → ../../FilmOS/...);
// máy khác/đường khác: đặt env FLOW_CORPUS_PATH.
const CORPUS_PATH = process.env.FLOW_CORPUS_PATH ||
  path.join(__dirname, '..', '..', 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');

let pending = null;        // batch mặc định chờ extension nhận: {id, prompts[], delaySeconds?, autoStart, createdAt}
const pendingByProject = new Map(); // Dual-Profile Turbo (v1.7.0): mỗi Flow projectId giữ 1 slot batch độc lập!
let pendingCommand = null; // lệnh điều khiển từ xa: {id, action: 'start'|'stop'|'retry_errors'|'clear', createdAt}
let extensionState = null; // trạng thái live do extension POST /state: {version, updatedAt, flowTabs[], queue}
let lastPollAt = null;     // lần cuối extension gọi /pending
let lastAck = null;        // id batch cuối được extension xác nhận đã nhận
let httpMode = 'server';   // 'client' nếu port bận (đã có instance khác) → forward qua HTTP
const HOLD_FILE = path.join(__dirname, 'flow_generation_hold.json'); // Circuit breaker chống khóa tài khoản (chưng cất từ flowkit #67)

function readHoldState() {
  try {
    const j = JSON.parse(fs.readFileSync(HOLD_FILE, 'utf8'));
    if (j && j.untilMs && Date.now() < j.untilMs) return j;
  } catch {}
  return null;
}

function writeHoldState(reason, durationSec = 3600) {
  const existing = readHoldState();
  const nextUntil = Date.now() + Math.max(60, Number(durationSec || 3600)) * 1000;
  // Hold ngắn không bao giờ ghi đè hold dài hơn (luật flowkit circuit breaker!)
  const untilMs = existing && existing.untilMs > nextUntil ? existing.untilMs : nextUntil;
  const obj = { reason: String(reason || 'UNUSUAL_ACTIVITY'), setAt: new Date().toISOString(), untilMs, untilIso: new Date(untilMs).toISOString() };
  fs.writeFileSync(HOLD_FILE, JSON.stringify(obj, null, 2), 'utf8');
  return obj;
}

// ===== Corpus =====
let corpusWritten = 0;      // số dòng ghi được trong đời process này
let corpusChain = Promise.resolve(); // serialize append — 2 request POST /corpus không chen dòng nhau
const corpusSeen = new Set();        // event_id đã ghi (chống trùng khi extension flush lại vì mất response)
let corpusSeeded = false;

// Mồi corpusSeen từ đuôi file (tối đa 256KB cuối) — bridge restart không quên các
// event_id đã nằm trên đĩa, kẻo extension flush lại (chưa nhận được 200) sinh dòng trùng.
async function seedCorpusSeen() {
  if (corpusSeeded) return;
  corpusSeeded = true;
  try {
    const st = await fs.promises.stat(CORPUS_PATH);
    const start = Math.max(0, st.size - 262144);
    const fh = await fs.promises.open(CORPUS_PATH, 'r');
    const buf = Buffer.alloc(st.size - start);
    await fh.read(buf, 0, buf.length, start);
    await fh.close();
    for (const line of buf.toString('utf8').split('\n')) {
      const m = line.match(/"event_id"\s*:\s*"([^"]+)"/);
      if (m) corpusSeen.add(m[1]);
    }
  } catch { /* file chưa tồn tại — lần ghi đầu tiên */ }
}

function appendCorpus(events) {
  // events: mảng object; mỗi object 1 dòng JSONL. Trả Promise<số dòng ghi>.
  const run = corpusChain.then(async () => {
    await seedCorpusSeen();
    const lines = [];
    const ids = [];
    const batchSeen = new Set(); // chống trùng NGAY TRONG 1 request
    for (const ev of events) {
      // event hợp lệ = object có type string ('generation'/'verdict'/...) — chặn rác vào ground-truth
      if (!ev || typeof ev !== 'object' || Array.isArray(ev) || typeof ev.type !== 'string' || !ev.type) continue;
      const id = typeof ev.event_id === 'string' ? ev.event_id : '';
      if (id && (corpusSeen.has(id) || batchSeen.has(id))) continue; // đã ghi rồi (flush lặp) → bỏ
      if (!ev.ts) ev.ts = new Date().toISOString();
      lines.push(JSON.stringify(ev));
      if (id) { ids.push(id); batchSeen.add(id); }
    }
    if (!lines.length) return 0;
    await fs.promises.mkdir(path.dirname(CORPUS_PATH), { recursive: true });
    await fs.promises.appendFile(CORPUS_PATH, lines.join('\n') + '\n', 'utf8');
    // CHỈ đánh dấu đã-ghi SAU khi append THÀNH CÔNG — nếu ghi fail (file bị khóa,
    // hết đĩa) thì lần flush sau còn ghi lại được, không bị "seen" nuốt mất vĩnh viễn.
    for (const id of ids) corpusSeen.add(id);
    if (corpusSeen.size > 5000) { // chặn phình bộ nhớ — giữ nửa mới
      const keep = [...corpusSeen].slice(-2500);
      corpusSeen.clear();
      keep.forEach(k => corpusSeen.add(k));
    }
    corpusWritten += lines.length;
    return lines.length;
  });
  corpusChain = run.catch(() => {}); // lỗi 1 lần ghi không giết chuỗi
  return run;
}

function makeBatch(prompts, delaySeconds, autoStart, opts = {}) {
  if (!Array.isArray(prompts) || !prompts.length || !prompts.every(p => typeof p === 'string' && p.trim())) {
    throw new Error('prompts phải là mảng string không rỗng');
  }
  const mode = opts && opts.mode === 'image' ? 'image' : 'video';
  if (mode === 'video') {
    // LUẬT CỨNG AF-ERR-87 / ENG-ERR-88: Gen video CHỈ CÓ THOẠI, TUYỆT ĐỐI KHÔNG NHẠC NỀN!
    const audioRule = validateVideoPromptsNoMusic(prompts);
    if (!audioRule.ok) {
      throw new Error(
        `[VIDEO_PROMPT_MUST_EXCLUDE_BGM — AF-ERR-87/ENG-ERR-88] Chặn gửi prompt video vì thiếu khóa chỉ thoại / không nhạc nền:\n- ` +
        audioRule.violations.slice(0, 6).map(v => `${v.shotLabel}: ${v.reason}`).join('\n- ')
      );
    }
    if (process.env.FLOW_ENFORCE_MONEY_GATE === '1' || opts.strictV3) {
      if (!opts.approvalId || !opts.reservationId) {
        throw new Error(
          '[MONEY_GATE_APPROVAL_REQUIRED — SOP V3.0] Chặn gen Video chế độ strict/MoneyGate vì thiếu approvalId hoặc reservationId (MoneyGate reservation)!'
        );
      }
    }
    if (!opts.allowDraftT2v) {
      const check = verifyPreprodGate(opts.projectDir || opts.preprodLockPath, { strictV3: !!opts.strictV3 });
      if (!check.ok) {
        throw new Error(
          `[PREPROD_ASSET_LOCK_REQUIRED — AF-ERR-85/ENG-ERR-87] Chặn gen Video vì chưa vượt Cổng Tiền Kỳ 6 Bộ Tài Sản:\n- ` +
          check.missing.slice(0, 8).join('\n- ') +
          `\n(Chạy --mode image để gen Bộ Nhân vật 360°/Cảm xúc/Phụ kiện + Background đa góc trước, hoặc chỉ định allowDraftT2v: true nếu chỉ test kỹ thuật.)`
        );
      }
    }
  }
  const minDelay = mode === 'image' ? 30 : 30;
  let cleanRefImages;
  if (opts && Array.isArray(opts.referenceImages)) {
    cleanRefImages = opts.referenceImages.map(list => {
      if (!Array.isArray(list)) return [];
      return list.map(fp => {
        const resolved = path.resolve(String(fp || ''));
        const rel = path.relative(ALLOWED_PROJECTS_ROOT, resolved);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          throw new Error('referenceImage phải nằm trong thư mục PROJECTS của 1STUDIO: ' + fp);
        }
        if (!fs.existsSync(resolved)) {
          throw new Error('Không tìm thấy file ảnh tham chiếu: ' + resolved);
        }
        return resolved;
      });
    });
  }
  return {
    id: 'b' + Date.now(),
    mode,
    aspectRatio: (opts && opts.aspectRatio) || '16:9',
    labelPrefix: (opts && opts.labelPrefix) || (mode === 'image' ? 'ASSET' : 'SHOT'),
    labels: (opts && Array.isArray(opts.labels)) ? opts.labels : undefined,
    referenceImages: cleanRefImages,
    projectId: (opts && opts.projectId) ? String(opts.projectId) : undefined,
    prompts: prompts.map(p => p.trim()),
    delaySeconds: Number.isFinite(delaySeconds) ? Math.max(minDelay, delaySeconds) : undefined,
    autoStart: !!autoStart,
    createdAt: new Date().toISOString()
  };
}

// ===== HTTP cho extension =====
const VALID_COMMANDS = new Set([
  'start', 'stop', 'retry_errors', 'clear', 'reload_tab', 'reload',
  'inspect_tab', 'open_project', 'new_project', 'test_attach', 'preupload_assets',
  'harvest_videos', 'harvest_images', 'set_mode'
]);
const SAVE_CLIPS_DIR = process.env.FLOW_CLIPS_DIR || path.join(__dirname, '..', '..', '..', 'PROJECTS', 'flow-pilot-ep01', 'clips');
const ALLOWED_PROJECTS_ROOT = path.resolve(process.env.FLOW_PROJECTS_ROOT || path.join(__dirname, '..', '..', '..', 'PROJECTS'));
const ALLOWED_DOWNLOAD_HOST_RE = /(?:^|\.)(?:googlevideo\.com|googleusercontent\.com|googleapis\.com|gstatic\.com|flow\.google\.com|labs\.google)$/i;
const ALLOWED_CORS_ORIGIN_RE = /^(?:chrome-extension:\/\/([a-z]{32})|https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)$/i;
const PINNED_EXTENSION_IDS = new Set(
  String(process.env.FLOW_ALLOWED_EXTENSION_IDS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
);
const BRIDGE_AUTH_TOKEN = String(process.env.FLOW_BRIDGE_TOKEN || '').trim();
const PROTECTED_BRIDGE_PATHS = new Set(['/push', '/command', '/read-file', '/download-url', '/save-media', '/hold', '/clear-hold']);

function isOriginAllowed(origin) {
  if (!origin) return true;
  const m = String(origin).match(ALLOWED_CORS_ORIGIN_RE);
  if (!m) return false;
  if (m[1] && PINNED_EXTENSION_IDS.size > 0) {
    return PINNED_EXTENSION_IDS.has(m[1].toLowerCase());
  }
  return true;
}

function isBridgeTokenValid(req) {
  if (!BRIDGE_AUTH_TOKEN) return true;
  const provided = String(req.headers['x-studio-bridge-token'] || '').trim();
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(BRIDGE_AUTH_TOKEN, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function resolveSafeSaveDir(requestedDir) {
  if (!requestedDir) return SAVE_CLIPS_DIR;
  const resolved = path.resolve(String(requestedDir));
  const rel = path.relative(ALLOWED_PROJECTS_ROOT, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('saveDir phải nằm trong thư mục PROJECTS của 1STUDIO');
  }
  return resolved;
}

const server = http.createServer((req, res) => {
  const reqOrigin = String(req.headers.origin || '');
  if (reqOrigin && isOriginAllowed(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  } else if (reqOrigin) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'CORS_ORIGIN_FORBIDDEN', origin: reqOrigin }));
    return;
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Studio-Bridge-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  const reqPathname = String(req.url || '/').split('?')[0];
  if (PROTECTED_BRIDGE_PATHS.has(reqPathname) && !isBridgeTokenValid(req)) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'BRIDGE_AUTH_REQUIRED', hint: 'Missing or invalid X-Studio-Bridge-Token header' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/pending') {
    lastPollAt = Date.now();
    if (pendingCommand && pendingCommand.broadcastUntil && Date.now() > pendingCommand.broadcastUntil) {
      pendingCommand = null;
    }
    const payload = pending ? { ...pending } : { empty: true };
    if (pendingByProject.size > 0) {
      payload.batchesByProject = Object.fromEntries(pendingByProject.entries());
    }
    if (pendingCommand) payload.command = pendingCommand;
    const hold = readHoldState();
    if (hold) payload.hold = hold;
    res.end(JSON.stringify(payload));
  } else if (req.method === 'GET' && req.url.startsWith('/read-file?')) {
    try {
      const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
      const reqPath = u.searchParams.get('path') || '';
      const resolved = path.resolve(reqPath);
      const rel = path.relative(ALLOWED_PROJECTS_ROOT, resolved);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error('path phải nằm trong thư mục PROJECTS của 1STUDIO');
      }
      if (!fs.existsSync(resolved)) throw new Error('Không tìm thấy file: ' + resolved);
      const ext = path.extname(resolved).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
      const buf = fs.readFileSync(resolved);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: true, filename: path.basename(resolved), mime, bytes: buf.length, base64: buf.toString('base64') }));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: e.message }));
    }
  } else if (req.method === 'GET' && req.url === '/state') {
    res.end(JSON.stringify(extensionState || { connected: false, extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null }));
  } else if (req.method === 'POST' && req.url === '/download-url') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        const targetUrl = String(data.url || '').trim();
        if (!/^https:\/\//i.test(targetUrl)) throw new Error('url phải là https://');
        const parsedTargetUrl = new URL(targetUrl);
        if (!ALLOWED_DOWNLOAD_HOST_RE.test(parsedTargetUrl.hostname)) {
          throw new Error(`SSRF_HOST_BLOCKED: host "${parsedTargetUrl.hostname}" không thuộc allowlist media Google/Flow`);
        }
        const isImage = data.mediaKind === 'image' || /\.(png|jpe?g|webp)$/i.test(String(data.filename || ''));
        const safeName = path.basename(String(data.filename || (isImage ? `asset_${Date.now()}.png` : `clip_${Date.now()}.mp4`))).replace(/[^a-zA-Z0-9._-]/g, '_');
        const targetDir = resolveSafeSaveDir(data.saveDir);
        await fs.promises.mkdir(targetDir, { recursive: true });
        const outPath = path.join(targetDir, safeName);
        const { execFile } = require('child_process');
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
        // Bắt buộc IPv4 (-4) để khớp chữ ký ip= trên URL googlevideo.com/videoplayback mà Chrome vừa nhận!
        await new Promise((resolve, reject) => {
          execFile('curl.exe', [
            '-4', '-f', '-s', '-S', '-L', '--max-time', '90',
            '-A', ua,
            '-H', 'Referer: https://flow.google.com/',
            '-o', outPath,
            targetUrl
          ], { windowsHide: true }, (err, _so, se) => {
            if (err) reject(new Error((se || err.message || 'curl failed').trim().slice(0, 200)));
            else resolve();
          });
        });
        const st = await fs.promises.stat(outPath);
        const minSize = isImage ? 5000 : 20000;
        if (st.size < minSize) {
          await fs.promises.unlink(outPath).catch(() => {});
          throw new Error('File quá nhỏ (' + st.size + 'B)');
        }
        console.error(`[flow-bridge] /download-url (IPv4): ${safeName} (${st.size}B) -> ${outPath}`);
        res.end(JSON.stringify({ ok: true, filename: safeName, path: outPath, bytes: st.size, contentType: isImage ? 'image/png' : 'video/mp4' }));
      } catch (e) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: e.message }));
      }
    });
  } else if (req.method === 'POST' && req.url.startsWith('/save-media')) {
    const chunks = [];
    let total = 0;
    const MAX_BYTES = 150 * 1024 * 1024;
    req.on('data', c => {
      total += c.length;
      if (total <= MAX_BYTES) chunks.push(c);
    });
    req.on('end', async () => {
      try {
        if (total > MAX_BYTES) throw new Error('File vượt giới hạn 150MB');
        const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
        const rawName = u.searchParams.get('name') || `clip_${Date.now()}.mp4`;
        const reqSaveDir = u.searchParams.get('saveDir') || '';
        const projectIdMeta = u.searchParams.get('projectId') || null;
        const takeIdMeta = u.searchParams.get('takeId') || null;
        if (process.env.FLOW_STRICT_SAVE_DIR === '1' && !reqSaveDir) {
          throw new Error('SAVE_DIR_REQUIRED: FLOW_STRICT_SAVE_DIR=1 yêu cầu chỉ rõ saveDir thuộc PROJECTS/ và projectId/takeId');
        }
        const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
        if (!safeName || safeName.startsWith('.')) throw new Error('Tên file không hợp lệ');
        const buf = Buffer.concat(chunks);
        if (!buf.length) throw new Error('Body rỗng');
        const targetDir = resolveSafeSaveDir(reqSaveDir);
        await fs.promises.mkdir(targetDir, { recursive: true });
        const outPath = path.join(targetDir, safeName);
        await fs.promises.writeFile(outPath, buf);
        console.error(`[flow-bridge] /save-media: ${safeName} (${buf.length} bytes) -> ${outPath}`);
        res.end(JSON.stringify({ ok: true, filename: safeName, path: outPath, bytes: buf.length, projectId: projectIdMeta, takeId: takeIdMeta }));
      } catch (e) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: e.message }));
      }
    });
  } else if (req.method === 'POST' && (req.url === '/ack' || req.url === '/push' || req.url === '/corpus' || req.url === '/command' || req.url === '/state' || req.url === '/hold' || req.url === '/clear-hold')) {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        if (req.url === '/hold') {
          const h = writeHoldState(data.reason || 'UNUSUAL_ACTIVITY', data.durationSec || 3600);
          console.error(`[flow-bridge] CIRCUIT BREAKER HOLD until ${h.untilIso}: ${h.reason}`);
          res.end(JSON.stringify({ ok: true, hold: h }));
        } else if (req.url === '/clear-hold') {
          try { fs.unlinkSync(HOLD_FILE); } catch {}
          console.error('[flow-bridge] CIRCUIT BREAKER CLEARED');
          res.end(JSON.stringify({ ok: true, cleared: true }));
        } else if (req.url === '/ack') {
          if (pending && data.id === pending.id) {
            lastAck = pending.id;
            pending = null;
          }
          for (const [pid, b] of pendingByProject.entries()) {
            if (b && b.id === data.id) {
              lastAck = b.id;
              pendingByProject.delete(pid);
            }
          }
          if (pendingCommand && data.commandId === pendingCommand.id && !pendingCommand.broadcastUntil) {
            pendingCommand = null;
          }
          res.end(JSON.stringify({ ok: true }));
        } else if (req.url === '/command') {
          const action = String(data.action || '').trim();
          if (!VALID_COMMANDS.has(action)) throw new Error('action phải thuộc: ' + [...VALID_COMMANDS].join(' | '));
          pendingCommand = {
            id: 'c' + Date.now(),
            action,
            args: data.args || null,
            createdAt: new Date().toISOString(),
            ...(action === 'reload' ? { broadcastUntil: Date.now() + 34000 } : {})
          };
          console.error(`[flow-bridge] /command: ${action} (id ${pendingCommand.id})`);
          res.end(JSON.stringify({ ok: true, command: pendingCommand }));
        } else if (req.url === '/state') {
          const prevInspect = extensionState ? extensionState.lastInspect : null;
          const prevTabs = extensionState && Array.isArray(extensionState.flowTabs) ? extensionState.flowTabs : [];
          const hasTabs = Array.isArray(data.flowTabs) && data.flowTabs.length > 0;
          extensionState = {
            ...data,
            flowTabs: hasTabs ? data.flowTabs : prevTabs,
            lastInspect: data.lastInspect || prevInspect,
            receivedAt: new Date().toISOString()
          };
          res.end(JSON.stringify({ ok: true }));
        } else if (req.url === '/corpus') {
          // Nhận {events:[...]} hoặc 1 object đơn (phải có type) — extension flush buffer sự kiện corpus
          if ('events' in data && !Array.isArray(data.events)) throw new Error('events phải là mảng');
          const events = Array.isArray(data.events) ? data.events : [data];
          if (!events.length || events.length > 1000) throw new Error('events phải là mảng 1..1000 phần tử');
          if (!events.some(ev => ev && typeof ev === 'object' && typeof ev.type === 'string')) {
            throw new Error('không có event hợp lệ nào (mỗi event cần trường type)');
          }
          const written = await appendCorpus(events);
          res.end(JSON.stringify({ ok: true, written, path: CORPUS_PATH }));
        } else {
          const activeHold = readHoldState();
          if (activeHold) {
            res.statusCode = 429;
            res.end(JSON.stringify({ error: `CIRCUIT_BREAKER_HOLD (${activeHold.reason}) đến ${activeHold.untilIso} — gỡ bằng POST /clear-hold sau khi kiểm tra tài khoản.`, hold: activeHold }));
            return;
          }
          const created = makeBatch(data.prompts, data.delaySeconds, data.autoStart, {
            mode: data.mode,
            aspectRatio: data.aspectRatio,
            labelPrefix: data.labelPrefix,
            labels: data.labels,
            referenceImages: data.referenceImages,
            projectId: data.projectId,
            projectDir: data.projectDir,
            preprodLockPath: data.preprodLockPath,
            allowDraftT2v: data.allowDraftT2v,
            approvalId: data.approvalId,
            reservationId: data.reservationId,
            strictV3: data.strictV3
          });
          if (created.projectId) {
            pendingByProject.set(created.projectId, created);
          } else {
            pending = created;
          }
          console.error(`[flow-bridge] /push [${created.mode}]${created.projectId ? ` [proj:${created.projectId.slice(0,8)}]` : ''}: ${created.prompts.length} mục (id ${created.id})`);
          res.end(JSON.stringify({ ok: true, id: created.id, mode: created.mode, projectId: created.projectId }));
        }
      } catch (e) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: e.message }));
      }
    });
  } else if (req.method === 'GET' && req.url === '/health') {
    res.end(JSON.stringify({
      ok: true,
      pending: pending ? { id: pending.id, count: pending.prompts.length } : null,
      pendingCommand,
      extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null,
      lastAck,
      extensionState,
      corpus: { path: CORPUS_PATH, writtenThisSession: corpusWritten }
    }));
  } else {
    res.statusCode = 404;
    res.end('{}');
  }
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    // Đã có instance khác (VD: 2 cửa sổ Claude Desktop) → vai client, forward qua HTTP
    httpMode = 'client';
    console.error(`[flow-bridge] Port ${PORT} bận → forward tới instance đang chạy`);
  } else {
    console.error('[flow-bridge] HTTP lỗi:', e.message);
  }
});
server.listen(PORT, '127.0.0.1', () => {
  console.error(`[flow-bridge] HTTP sẵn sàng: http://127.0.0.1:${PORT} (/pending /ack /push /health)`);
});

// ===== MCP qua stdio =====
const send = obj => process.stdout.write(JSON.stringify(obj) + '\n');

const TOOLS = [
  {
    name: 'send_scenes_to_flow',
    description:
      'Gửi danh sách prompts sang Chrome extension "Claude to Flow" trên Google Flow. Hỗ trợ 2 pha chuẩn 1STUDIO (AF-ERR-85/ENG-ERR-87): ' +
      '(1) mode="image" (Nano Banana 2.1) để gen 6 Bộ Tài Sản Tiền Kỳ (Nhân vật 360°/Cảm xúc/Quần áo-Giày dép-Phụ kiện + Background đa góc + Đạo cụ + Keyframes); ' +
      '(2) mode="video" (Veo 3) — BẮT BUỘC truyền projectDir/preprodLockPath đã vượt Cổng Tiền Kỳ LOCKED (trừ khi allowDraftT2v=true chỉ cho test kỹ thuật).',
    inputSchema: {
      type: 'object',
      properties: {
        prompts: { type: 'array', items: { type: 'string' }, description: 'Danh sách prompt tiếng Anh' },
        labels: { type: 'array', items: { type: 'string' }, description: 'Nhãn tường minh từng shot (VD: SHOT_001..N)' },
        referenceImages: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'Ảnh tham chiếu Tiền kỳ theo từng shot (nằm trong PROJECTS/)' },
        projectId: { type: 'string', description: 'Flow projectId mục tiêu (chạy song song Dual-Profile)' },
        mode: { type: 'string', enum: ['image', 'video'], description: 'image = Nano Banana 2.1 Tiền kỳ | video = Veo 3 (mặc định video)' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], description: 'Tỉ lệ khung hình (mặc định 16:9)' },
        labelPrefix: { type: 'string', description: 'Tiền tố nhãn (ASSET cho image, SHOT cho video)' },
        projectDir: { type: 'string', description: 'Đường dẫn thư mục dự án chứa preprod_lock.json & 6 Bộ Tài Sản (BẮT BUỘC khi mode=video)' },
        allowDraftT2v: { type: 'boolean', description: 'Chỉ bật true cho test kỹ thuật ngắn, CẤM bật khi sản xuất tập phim' },
        approvalId: { type: 'string', description: 'Mã Approval (Human Pin) cho chế độ MoneyGate/strictV3' },
        reservationId: { type: 'string', description: 'Mã MoneyGate reservationId cho chế độ strictV3' },
        strictV3: { type: 'boolean', description: 'Bật kiểm định SOP V3.0 strict (yêu cầu Approval + MoneyGate reservation)' },
        delaySeconds: { type: 'number', description: 'Khoảng cách giây giữa 2 lần gửi (image >= 45s, video >= 90s)' },
        autoStart: { type: 'boolean', description: 'true = extension tự bấm ▶ Chạy ngay khi nhận' }
      },
      required: ['prompts']
    }
  },
  {
    name: 'flow_bridge_status',
    description: 'Kiểm tra cầu nối Flow: extension có đang poll không, tab Flow đang mở, tiến độ từng shot SHOT_001..N và kịch bản đang chờ.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'flow_bridge_control',
    description: 'Điều khiển hàng đợi extension "Claude to Flow" từ xa: start, stop, retry_errors, clear, set_mode (image|video), harvest_images, harvest_videos, inspect_tab, reload_tab, reload.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['start', 'stop', 'retry_errors', 'clear', 'reload_tab', 'reload', 'inspect_tab', 'set_mode', 'harvest_images', 'harvest_videos'], description: 'Lệnh điều khiển hàng đợi/extension từ xa' },
        args: { type: 'object', description: 'Tham số bổ sung (VD: { mode: "image", aspectRatio: "16:9" } hoặc { saveDir: "..." })' }
      },
      required: ['action']
    }
  }
];

async function handleToolCall(name, args) {
  if (name === 'send_scenes_to_flow') {
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(args)
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'push lỗi');
      return `Đã xếp ${args.prompts.length} cảnh chờ extension nhận (id ${j.id}).`;
    }
    const hold = readHoldState();
    if (hold) {
      throw new Error(`CIRCUIT_BREAKER_HOLD (${hold.reason}) tới ${hold.untilIso} — dừng gửi lệnh mới để bảo vệ tài khoản Flow!`);
    }
    const batch = makeBatch(args.prompts, args.delaySeconds, args.autoStart, {
      mode: args.mode,
      aspectRatio: args.aspectRatio,
      labelPrefix: args.labelPrefix,
      labels: args.labels,
      referenceImages: args.referenceImages,
      projectId: args.projectId,
      projectDir: args.projectDir,
      preprodLockPath: args.preprodLockPath,
      allowDraftT2v: args.allowDraftT2v,
      approvalId: args.approvalId,
      reservationId: args.reservationId,
      strictV3: args.strictV3
    });
    if (batch.projectId) {
      pendingByProject.set(batch.projectId, batch);
    } else {
      pending = batch;
    }
    const polledRecently = lastPollAt && Date.now() - lastPollAt < 70000;
    return (
      `Đã xếp ${batch.prompts.length} mục [${batch.mode}] chờ extension nhận (id ${batch.id}, nhãn ${batch.labelPrefix}_001..${batch.labelPrefix}_${String(batch.prompts.length).padStart(3, '0')}). ` +
      (polledRecently
        ? 'Extension đang poll — sẽ tự nhận trong tối đa 30 giây.'
        : 'CHƯA thấy extension poll gần đây — người dùng cần bật "Tự nhận từ Claude Desktop" trong Options của extension, hoặc bấm nút 📥 trong popup.')
    );
  }
  if (name === 'flow_bridge_status') {
    let state = {
      pending: pending ? { id: pending.id, count: pending.prompts.length } : null,
      pendingCommand,
      extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : 'chưa bao giờ',
      lastAck,
      extensionState
    };
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/health`);
      state = await r.json();
    }
    return JSON.stringify(state);
  }
  if (name === 'flow_bridge_control') {
    const action = String(args.action || '').trim();
    if (!VALID_COMMANDS.has(action)) throw new Error('action phải thuộc: ' + [...VALID_COMMANDS].join(' | '));
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, args: args.args || null })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'command lỗi');
      return `Đã xếp lệnh "${action}" (id ${j.command.id}) — extension sẽ thực thi trong tối đa 30 giây.`;
    }
    pendingCommand = { id: 'c' + Date.now(), action, args: args.args || null, createdAt: new Date().toISOString() };
    return `Đã xếp lệnh "${action}" (id ${pendingCommand.id}) — extension sẽ thực thi trong tối đa 30 giây.`;
  }
  throw new Error('Tool không tồn tại: ' + name);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  line = line.trim();
  if (!line) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  try {
    if (method === 'initialize') {
      send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'flow-bridge', version: '1.0.0' } } });
    } else if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      // notification — không trả lời
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const text = await handleToolCall(params.name, params.arguments || {});
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
    }
  } catch (e) {
    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Lỗi: ' + e.message }], isError: true } });
    }
  }
});

console.error('[flow-bridge] MCP stdio sẵn sàng — tool: send_scenes_to_flow, flow_bridge_status');
