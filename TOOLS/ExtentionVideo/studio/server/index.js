// index.js — AI Studio Server & Web Admin Backend
const http = require('http');
const fs = require('fs');
const path = require('path');
const { db, queryAll, queryOne, run, logEvent } = require('./db');
const scheduler = require('./scheduler');

const PORT = parseInt(process.env.FLOW_BRIDGE_PORT || '8765', 10);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const CORPUS_PATH = process.env.FLOW_CORPUS_PATH ||
  path.join(__dirname, '..', '..', '..', 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');

// SSE Client Registry
const sseClients = new Set();

function broadcastSSE(type, data) {
  const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Log event and broadcast to SSE
function emitEvent(level, message, projectId = null, sceneId = null, accountId = null) {
  logEvent(level, message, projectId, sceneId, accountId);
  broadcastSSE('event', {
    ts: new Date().toISOString(),
    level,
    message,
    projectId,
    sceneId,
    accountId
  });
}

// Helper for parsing JSON body
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const ALLOWED_CORS_ORIGIN_RE = /^(?:chrome-extension:\/\/[a-z]{32}|https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)$/i;

function corsHeadersFor(req) {
  const reqOrigin = String((req && req.headers && req.headers.origin) || '');
  if (reqOrigin && ALLOWED_CORS_ORIGIN_RE.test(reqOrigin)) {
    return { 'Access-Control-Allow-Origin': reqOrigin, 'Vary': 'Origin' };
  }
  return {};
}

function sendJson(res, statusCode, data, req = null) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...corsHeadersFor(req),
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Studio-Bridge-Token'
  });
  res.end(JSON.stringify(data));
}

// Static File Serving
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, filePath) {
  let target = path.join(PUBLIC_DIR, filePath === '/' || filePath === '/admin' ? 'index.html' : filePath);
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(target, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
    } else {
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    }
  });
}

// Legacy batch tracker for v1.3/v1.4 backwards compatibility
let legacyPending = null;
let lastAck = null;
let lastPollAt = null;

// HTTP Request Handler
const server = http.createServer(async (req, res) => {
  const reqOrigin = String(req.headers.origin || '');
  if (reqOrigin && !ALLOWED_CORS_ORIGIN_RE.test(reqOrigin)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'CORS_ORIGIN_FORBIDDEN', origin: reqOrigin }));
  }

  // Handle CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...corsHeadersFor(req),
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Studio-Bridge-Token'
    });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  try {
    // ==========================================
    // 1. SSE Realtime Stream
    // ==========================================
    if (pathname === '/api/events/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        ...corsHeadersFor(req)
      });
      res.write('retry: 5000\n\n');
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    // ==========================================
    // 2. REST API: Projects & Scenes
    // ==========================================
    if (pathname === '/api/projects' && req.method === 'GET') {
      const projects = queryAll('SELECT * FROM projects ORDER BY created_at DESC');
      const results = projects.map(p => {
        const stats = queryAll(`
          SELECT status, COUNT(*) as count 
          FROM scenes WHERE project_id = ? GROUP BY status
        `, [p.id]);
        const counts = { total: 0, queued: 0, dispatched: 0, sent: 0, rendering: 0, done: 0, failed: 0 };
        for (const s of stats) {
          counts[s.status] = s.count;
          counts.total += s.count;
        }
        return { ...p, counts };
      });
      return sendJson(res, 200, { ok: true, projects: results });
    }

    if (pathname === '/api/projects' && req.method === 'POST') {
      const body = await parseBody(req);
      const projectId = 'proj_' + Date.now();
      const name = body.name || `Phim mới ${new Date().toLocaleDateString('vi-VN')}`;
      const platform = body.platform || 'cinematic';
      const aspectRatio = body.aspectRatio || '16:9';
      const directorLens = body.directorLens || null;
      const visualTheme = body.visualTheme || null;
      const continuityAnchors = body.continuityAnchors || null;
      const delaySeconds = body.delaySeconds || 45;
      const status = body.autoStart ? 'running' : 'draft';

      run(`
        INSERT INTO projects (id, name, platform, aspect_ratio, director_lens, visual_theme, continuity_anchors, delay_seconds, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [projectId, name, platform, aspectRatio, directorLens, visualTheme, continuityAnchors, delaySeconds, status]);

      const prompts = Array.isArray(body.prompts) ? body.prompts : [];
      prompts.forEach((p, index) => {
        const sceneId = `sc_${projectId}_${index + 1}`;
        const label = `SHOT_${String(index + 1).padStart(3, '0')}`;
        run(`
          INSERT INTO scenes (id, project_id, idx, label, prompt, status)
          VALUES (?, ?, ?, ?, ?, 'queued')
        `, [sceneId, projectId, index + 1, label, p]);
      });

      emitEvent('info', `Tạo dự án phim mới: "${name}" (${prompts.length} cảnh)`, projectId);
      broadcastSSE('project_updated', { projectId });

      return sendJson(res, 201, { ok: true, projectId, sceneCount: prompts.length });
    }

    if (pathname.startsWith('/api/projects/') && req.method === 'GET') {
      const projectId = pathname.split('/')[3];
      const project = queryOne('SELECT * FROM projects WHERE id = ?', [projectId]);
      if (!project) return sendJson(res, 404, { error: 'Project not found' });

      const scenes = queryAll('SELECT * FROM scenes WHERE project_id = ? ORDER BY idx ASC', [projectId]);
      return sendJson(res, 200, { ok: true, project: { ...project, scenes } });
    }

    if (pathname.startsWith('/api/projects/') && pathname.endsWith('/control') && req.method === 'POST') {
      const projectId = pathname.split('/')[3];
      const body = await parseBody(req);
      const action = body.action;

      if (action === 'start') {
        scheduler.startProject(projectId);
      } else if (action === 'pause') {
        scheduler.pauseProject(projectId);
      } else if (action === 'retry_failed') {
        scheduler.retryFailedScenes(projectId);
      } else {
        return sendJson(res, 400, { error: 'Unknown action' });
      }

      broadcastSSE('project_updated', { projectId });
      return sendJson(res, 200, { ok: true, action });
    }

    if (pathname.startsWith('/api/projects/') && pathname.endsWith('/scenes') && req.method === 'POST') {
      const projectId = pathname.split('/')[3];
      const body = await parseBody(req);
      const prompts = Array.isArray(body.prompts) ? body.prompts : [body.prompt].filter(Boolean);

      const maxIdx = queryOne('SELECT MAX(idx) as maxIdx FROM scenes WHERE project_id = ?', [projectId])?.maxIdx || 0;
      prompts.forEach((p, i) => {
        const newIdx = maxIdx + i + 1;
        const sceneId = `sc_${projectId}_${newIdx}`;
        const label = `SHOT_${String(newIdx).padStart(3, '0')}`;
        run(`
          INSERT INTO scenes (id, project_id, idx, label, prompt, status)
          VALUES (?, ?, ?, ?, ?, 'queued')
        `, [sceneId, projectId, newIdx, label, p]);
      });

      emitEvent('info', `Đã thêm ${prompts.length} cảnh vào dự án`, projectId);
      broadcastSSE('project_updated', { projectId });
      return sendJson(res, 200, { ok: true, added: prompts.length });
    }

    if (pathname.startsWith('/api/scenes/') && req.method === 'PATCH') {
      const sceneId = pathname.split('/')[3];
      const body = await parseBody(req);

      const updates = [];
      const values = [];
      for (const key of ['prompt', 'status', 'verdict', 'verdict_reason', 'audio_note', 'video_url']) {
        if (key in body) {
          updates.push(`${key} = ?`);
          values.push(body[key]);
        }
      }
      if (updates.length) {
        updates.push(`updated_at = datetime('now')`);
        values.push(sceneId);
        run(`UPDATE scenes SET ${updates.join(', ')} WHERE id = ?`, values);
        broadcastSSE('scene_updated', { sceneId });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname.startsWith('/api/projects/') && req.method === 'DELETE') {
      const projectId = pathname.split('/')[3];
      run('DELETE FROM scenes WHERE project_id = ?', [projectId]);
      run('DELETE FROM projects WHERE id = ?', [projectId]);
      emitEvent('warn', `Đã xóa dự án ${projectId}`, projectId);
      broadcastSSE('project_updated', { projectId });
      return sendJson(res, 200, { ok: true });
    }

    // ==========================================
    // 3. REST API: Accounts & Stats
    // ==========================================
    if (pathname === '/api/accounts' && req.method === 'GET') {
      const accounts = queryAll('SELECT * FROM accounts ORDER BY created_at ASC');
      return sendJson(res, 200, { ok: true, accounts });
    }

    if (pathname === '/api/accounts' && req.method === 'POST') {
      const body = await parseBody(req);
      const id = body.id || 'acc_' + Date.now();
      const label = body.label || 'Tài khoản mới';
      const kind = body.kind || 'flow';
      const dailyLimit = body.dailyLimit || 50;
      const creditsLeft = body.creditsLeft || 100;

      run(`
        INSERT INTO accounts (id, label, kind, status, daily_limit, credits_left)
        VALUES (?, ?, ?, 'active', ?, ?)
      `, [id, label, kind, dailyLimit, creditsLeft]);

      broadcastSSE('account_updated', { id });
      return sendJson(res, 201, { ok: true, id });
    }

    if (pathname.startsWith('/api/accounts/') && req.method === 'PATCH') {
      const accountId = pathname.split('/')[3];
      const body = await parseBody(req);
      const updates = [];
      const values = [];
      for (const key of ['label', 'status', 'daily_limit', 'credits_left', 'used_today', 'chrome_profile_hint']) {
        if (key in body) {
          updates.push(`${key} = ?`);
          values.push(body[key]);
        }
      }
      if (updates.length) {
        updates.push(`updated_at = datetime('now')`);
        values.push(accountId);
        run(`UPDATE accounts SET ${updates.join(', ')} WHERE id = ?`, values);
        broadcastSSE('account_updated', { accountId });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      const events = queryAll('SELECT * FROM events ORDER BY ts DESC LIMIT 100');
      return sendJson(res, 200, { ok: true, events });
    }

    if (pathname === '/api/stats' && req.method === 'GET') {
      const projectCounts = queryOne(`SELECT COUNT(*) as count FROM projects`);
      const sceneStats = queryAll(`SELECT status, COUNT(*) as count FROM scenes GROUP BY status`);
      const accountStats = queryOne(`SELECT SUM(credits_left) as credits, SUM(used_today) as used FROM accounts`);
      return sendJson(res, 200, {
        ok: true,
        stats: {
          totalProjects: projectCounts?.count || 0,
          sceneStats,
          totalCredits: accountStats?.credits || 0,
          totalUsedToday: accountStats?.used || 0
        }
      });
    }

    // ==========================================
    // 4. Executor REST API
    // ==========================================
    if (pathname === '/api/executor/next' && req.method === 'GET') {
      const accountId = url.searchParams.get('account') || 'acc-default';
      const item = scheduler.getNextScene(accountId);
      if (item) {
        broadcastSSE('scene_updated', { sceneId: item.scene.id });
        return sendJson(res, 200, { ok: true, ...item });
      }
      return sendJson(res, 200, { ok: true, empty: true });
    }

    if (pathname === '/api/executor/report' && req.method === 'POST') {
      const body = await parseBody(req);
      const { sceneId, outcome, error, videoUrl } = body;
      const success = scheduler.reportOutcome(sceneId, outcome, error, videoUrl);
      broadcastSSE('scene_updated', { sceneId });
      return sendJson(res, 200, { ok: success });
    }

    // ==========================================
    // 5. Backwards Compatibility for Extension v1.3/v1.4 & Claude Desktop
    // ==========================================
    if (pathname === '/pending' && req.method === 'GET') {
      lastPollAt = Date.now();
      // First check if legacy pending exists
      if (legacyPending) {
        return sendJson(res, 200, legacyPending);
      }
      // Otherwise check scheduler for active projects
      const next = scheduler.getNextScene('acc-default');
      if (next && next.scene) {
        const batch = {
          id: 'b_' + next.scene.id,
          prompts: [next.scene.prompt],
          delaySeconds: next.delaySeconds,
          autoStart: true,
          createdAt: new Date().toISOString()
        };
        return sendJson(res, 200, batch);
      }
      return sendJson(res, 200, { empty: true });
    }

    if (pathname === '/ack' && req.method === 'POST') {
      const body = await parseBody(req);
      if (legacyPending && body.id === legacyPending.id) {
        lastAck = legacyPending.id;
        legacyPending = null;
      } else if (body.id && body.id.startsWith('b_sc_')) {
        const sceneId = body.id.replace('b_', '');
        scheduler.reportOutcome(sceneId, 'sent');
        lastAck = body.id;
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/push' && req.method === 'POST') {
      const body = await parseBody(req);
      const prompts = body.prompts || [];
      const batchId = 'b' + Date.now();

      // Create a Quick Project in Studio DB
      const projId = 'proj_' + Date.now();
      const projName = `Quick Batch ${new Date().toLocaleTimeString('vi-VN')}`;
      run(`
        INSERT INTO projects (id, name, platform, aspect_ratio, delay_seconds, status)
        VALUES (?, ?, 'cinematic', '16:9', ?, ?)
      `, [projId, projName, body.delaySeconds || 45, body.autoStart ? 'running' : 'draft']);

      prompts.forEach((p, idx) => {
        run(`
          INSERT INTO scenes (id, project_id, idx, label, prompt, status)
          VALUES (?, ?, ?, ?, ?, 'queued')
        `, [`sc_${projId}_${idx + 1}`, projId, idx + 1, `SHOT_${String(idx + 1).padStart(3, '0')}`, p]);
      });

      legacyPending = {
        id: batchId,
        prompts,
        delaySeconds: body.delaySeconds,
        autoStart: !!body.autoStart,
        createdAt: new Date().toISOString()
      };

      emitEvent('info', `Nhận kịch bản từ Claude Desktop: ${prompts.length} cảnh (Batch ID: ${batchId})`, projId);
      broadcastSSE('project_updated', { projectId: projId });

      return sendJson(res, 200, { ok: true, id: batchId, projectId: projId });
    }

    if (pathname === '/health' && req.method === 'GET') {
      const activeProjectCount = queryOne(`SELECT COUNT(*) as count FROM projects WHERE status = 'running'`)?.count || 0;
      return sendJson(res, 200, {
        ok: true,
        pending: legacyPending ? { id: legacyPending.id, count: legacyPending.prompts.length } : null,
        activeProjects: activeProjectCount,
        extensionLastPoll: lastPollAt ? new Date(lastPollAt).toISOString() : null,
        lastAck,
        studio: { status: 'online', version: '2.0.0' }
      });
    }

    if (pathname === '/corpus' && req.method === 'POST') {
      const body = await parseBody(req);
      const events = Array.isArray(body.events) ? body.events : [body];
      let written = 0;
      for (const ev of events) {
        if (!ev || typeof ev !== 'object' || !ev.type) continue;
        try {
          run(`
            INSERT OR IGNORE INTO corpus_events (event_id, type, payload_json)
            VALUES (?, ?, ?)
          `, [ev.event_id || `ev_${Date.now()}_${Math.random()}`, ev.type, JSON.stringify(ev)]);
          written++;
        } catch {}
      }

      // Also append to JSONL file if path is available
      try {
        fs.mkdirSync(path.dirname(CORPUS_PATH), { recursive: true });
        const lines = events.map(e => JSON.stringify(e)).join('\n') + '\n';
        fs.appendFileSync(CORPUS_PATH, lines, 'utf8');
      } catch {}

      emitEvent('info', `Ghi nhận ${written} sự kiện Corpus Ground-Truth`);
      return sendJson(res, 200, { ok: true, written, path: CORPUS_PATH });
    }

    // ==========================================
    // 6. Static Web Admin Files
    // ==========================================
    if (req.method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    console.error('[Studio Server Error]', err);
    sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n=============================================================`);
  console.log(`🎬 AI STUDIO SERVER & CMS đang chạy tại: http://127.0.0.1:${PORT}`);
  console.log(`📊 Web Admin Dashboard: http://127.0.0.1:${PORT}/`);
  console.log(`🔌 API & Legacy Bridge sẵn sàng trên cổng ${PORT}`);
  console.log(`=============================================================\n`);
});
