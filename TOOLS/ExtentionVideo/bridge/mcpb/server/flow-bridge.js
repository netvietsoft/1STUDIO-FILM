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

const PORT = parseInt(process.env.FLOW_BRIDGE_PORT || '8765', 10);

// Corpus JSONL (TASK-001 FilmOS): ground-truth {prompt, verdict người} từ pipeline thật.
// Mặc định ghi vào workspace FilmOS (bridge nằm ở ExtentionVideo/bridge/ → ../../FilmOS/...);
// máy khác/đường khác: đặt env FLOW_CORPUS_PATH.
const CORPUS_PATH = process.env.FLOW_CORPUS_PATH ||
  path.join(__dirname, '..', '..', 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');

let pending = null;     // batch đang chờ extension nhận: {id, prompts[], delaySeconds?, autoStart, createdAt}
let lastPollAt = null;  // lần cuối extension gọi /pending
let lastAck = null;     // id batch cuối được extension xác nhận đã nhận
let httpMode = 'server'; // 'client' nếu port bận (đã có instance khác) → forward qua HTTP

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

function makeBatch(prompts, delaySeconds, autoStart) {
  if (!Array.isArray(prompts) || !prompts.length || !prompts.every(p => typeof p === 'string' && p.trim())) {
    throw new Error('prompts phải là mảng string không rỗng');
  }
  return {
    id: 'b' + Date.now(),
    prompts: prompts.map(p => p.trim()),
    delaySeconds: Number.isFinite(delaySeconds) ? Math.max(30, delaySeconds) : undefined,
    autoStart: !!autoStart,
    createdAt: new Date().toISOString()
  };
}

const ALLOWED_CORS_ORIGIN_RE = /^(?:chrome-extension:\/\/[a-z]{32}|https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)$/i;

// ===== HTTP cho extension =====
const server = http.createServer((req, res) => {
  const reqOrigin = String(req.headers.origin || '');
  if (reqOrigin && ALLOWED_CORS_ORIGIN_RE.test(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  } else if (reqOrigin) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'CORS_ORIGIN_FORBIDDEN', origin: reqOrigin }));
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'GET' && req.url === '/pending') {
    lastPollAt = Date.now();
    res.end(JSON.stringify(pending || { empty: true }));
  } else if (req.method === 'POST' && (req.url === '/ack' || req.url === '/push' || req.url === '/corpus')) {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        if (req.url === '/ack') {
          if (pending && data.id === pending.id) {
            lastAck = pending.id;
            pending = null;
          }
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
          pending = makeBatch(data.prompts, data.delaySeconds, data.autoStart);
          console.error(`[flow-bridge] /push: ${pending.prompts.length} cảnh (id ${pending.id})`);
          res.end(JSON.stringify({ ok: true, id: pending.id }));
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
      extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null,
      lastAck,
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
      'Gửi danh sách scene prompts (kịch bản video) sang Chrome extension "Claude to Flow" — extension sẽ tự động điền lần lượt từng cảnh vào Google Flow (Veo) để tạo video hàng loạt, nhãn SHOT_001..N. ' +
      'Dùng khi người dùng muốn đưa kịch bản vừa soạn sang Flow. Mỗi prompt: 1 cảnh, tiếng Anh, chi tiết (chủ thể, hành động, góc máy, ánh sáng, chuyển động camera), tự đủ ngữ cảnh.',
    inputSchema: {
      type: 'object',
      properties: {
        prompts: { type: 'array', items: { type: 'string' }, description: 'Danh sách prompt, mỗi phần tử là 1 cảnh' },
        delaySeconds: { type: 'number', description: 'Khoảng cách giây giữa 2 cảnh (tối thiểu 30; bỏ trống = theo cài đặt extension)' },
        autoStart: { type: 'boolean', description: 'true = extension tự bấm ▶ Chạy ngay khi nhận (mặc định false — người dùng bấm tay trong popup)' }
      },
      required: ['prompts']
    }
  },
  {
    name: 'flow_bridge_status',
    description: 'Kiểm tra cầu nối Flow: extension có đang poll không, còn kịch bản nào chờ nhận không.',
    inputSchema: { type: 'object', properties: {} }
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
    pending = makeBatch(args.prompts, args.delaySeconds, args.autoStart);
    const polledRecently = lastPollAt && Date.now() - lastPollAt < 70000;
    return (
      `Đã xếp ${pending.prompts.length} cảnh chờ extension nhận (id ${pending.id}, nhãn SHOT_001..SHOT_${String(pending.prompts.length).padStart(3, '0')}). ` +
      (polledRecently
        ? 'Extension đang poll — sẽ tự nhận trong tối đa 30 giây.'
        : 'CHƯA thấy extension poll gần đây — người dùng cần bật "Tự nhận từ Claude Desktop" trong Options của extension, hoặc bấm nút 📥 trong popup.')
    );
  }
  if (name === 'flow_bridge_status') {
    let state = { pending: pending ? { id: pending.id, count: pending.prompts.length } : null, extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : 'chưa bao giờ', lastAck };
    if (httpMode === 'client') {
      const r = await fetch(`http://127.0.0.1:${PORT}/health`);
      state = await r.json();
    }
    return JSON.stringify(state);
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
