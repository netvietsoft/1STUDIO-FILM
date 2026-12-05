import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import {
  STATE_DIR,
  atomicWriteJson,
  readJsonSafe,
  appendHistoryEvent,
  readRecentHistory,
  loadActiveTasks,
  startOrUpdateTask,
  recordStepDone,
  completeTask,
  recoverInterruptedTasks,
  isPidAlive,
} from './journal-store.mjs';
import { scanStudioEnvironment, CATALOG_FILE } from './scan-llms-and-agents.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROLES_FILE = path.join(__dirname, 'studio-roles.config.json');
const LOCK_FILE = path.join(STATE_DIR, 'daemon.lock');

function loadRolesConfig() {
  return readJsonSafe(ROLES_FILE, { roles: [], watchdog: { port: 4789, bindHost: '127.0.0.1', heartbeatIntervalMs: 300000 } });
}

function saveRolesConfig(cfg) {
  atomicWriteJson(ROLES_FILE, cfg);
  return cfg;
}

function acquireSingleInstanceLock() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const existing = readJsonSafe(LOCK_FILE, null);
  if (existing && existing.pid !== process.pid && isPidAlive(existing.pid)) {
    throw new Error(`1STUDIO Watchdog Daemon is already running (PID ${existing.pid} on ${existing.host}:${existing.port})`);
  }
  atomicWriteJson(LOCK_FILE, {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    host: '127.0.0.1',
    port: loadRolesConfig().watchdog?.port || 4789,
  });
}

function releaseSingleInstanceLock() {
  const existing = readJsonSafe(LOCK_FILE, null);
  if (existing && existing.pid === process.pid) {
    try { fs.unlinkSync(LOCK_FILE); } catch { /* ignore */ }
  }
}

function readBodyJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_048_576) { reject(new Error('PAYLOAD_TOO_LARGE')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data, null, 2));
}

function renderControlPanelHtml() {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>1STUDIO Watchdog, LLM Auto-Scanner & 7-Role Model Selector</title>
<style>
  :root { --bg:#F8FAFC; --card:#FFFFFF; --border:#E2E8F0; --ink:#0F172A; --muted:#475569; --accent:#2563EB; --ok:#15803D; --warn:#B45309; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:Inter,'Segoe UI',system-ui,sans-serif; background:var(--bg); color:var(--ink); font-size:14px; line-height:1.5; }
  header { background:var(--card); border-bottom:1px solid var(--border); padding:16px 24px; display:flex; align-items:center; justify-content:space-between; gap:16px; }
  h1 { margin:0; font-size:18px; font-weight:600; }
  .sub { color:var(--muted); font-size:13px; }
  main { max-width:1280px; margin:20px auto; padding:0 24px 40px; display:grid; gap:20px; }
  .grid-kpi { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:8px; padding:16px; }
  .kpi-label { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:0.04em; }
  .kpi-val { font-size:22px; font-weight:600; font-variant-numeric:tabular-nums; margin-top:4px; }
  .row { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:12px; }
  h2 { margin:0; font-size:15px; font-weight:600; }
  button { background:var(--accent); color:#fff; border:none; border-radius:6px; padding:7px 14px; font-weight:500; cursor:pointer; }
  button.sec { background:#F1F5F9; color:var(--ink); border:1px solid var(--border); }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th, td { text-align:left; padding:10px 8px; border-bottom:1px solid var(--border); vertical-align:top; }
  th { color:var(--muted); font-weight:500; background:#F8FAFC; }
  select { padding:6px 8px; border:1px solid var(--border); border-radius:6px; background:#fff; color:var(--ink); font-size:13px; max-width:240px; }
  .badge { display:inline-flex; align-items:center; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; background:#EFF6FF; color:#1D4ED8; }
  .badge.ok { background:#DCFCE7; color:var(--ok); }
  .badge.warn { background:#FEF3C7; color:var(--warn); }
  .mono { font-family:'JetBrains Mono',Consolas,monospace; font-size:12px; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>1STUDIO Watchdog &amp; 7-Role AI Model Router</h1>
      <div class="sub">Chống mất Context khi mất điện / reset · Tự quét LLM &amp; AI Agents · Chọn Model theo từng vai trò (127.0.0.1:4789)</div>
    </div>
    <div style="display:flex;gap:8px;">
      <button class="sec" onclick="rescan()">Quét lại LLM &amp; Agents</button>
      <button onclick="runRecover()">Kiểm tra &amp; Khôi phục Task</button>
    </div>
  </header>
  <main>
    <div class="grid-kpi" id="kpis"></div>
    <section class="card">
      <div class="row"><h2>Chọn AI Model cho 7 Vai Trò Tinh Gọn (Thay thế 14–34 Agent)</h2><span class="sub" id="saveMsg"></span></div>
      <table>
        <thead><tr><th>Trạm / Vai trò</th><th>Nhiệm vụ cốt lõi</th><th>Primary Model</th><th>Fallback Model</th><th>Thinking</th><th>Lưu</th></tr></thead>
        <tbody id="rolesBody"></tbody>
      </table>
    </section>
    <section class="card">
      <div class="row"><h2>Nhật Ký Việc Đang Làm / Đã Làm (Crash-Safe Doing Journal)</h2><span class="sub" id="journalMeta"></span></div>
      <table>
        <thead><tr><th>Task ID</th><th>Vai trò / Model</th><th>Trạng thái</th><th>Đã xong</th><th>Đang làm dở</th><th>Resume Packet</th></tr></thead>
        <tbody id="tasksBody"></tbody>
      </table>
    </section>
  </main>
<script>
let catalog = null, rolesCfg = null;
async function loadAll() {
  const [cat, roles, journal] = await Promise.all([
    fetch('/api/v1/catalog').then(r=>r.json()),
    fetch('/api/v1/roles').then(r=>r.json()),
    fetch('/api/v1/journal').then(r=>r.json()),
  ]);
  catalog = cat; rolesCfg = roles;
  document.getElementById('kpis').innerHTML = [
    ['Hardware Mode', cat.hardware?.mode || 'MODE_A'],
    ['AI Agents Live', cat.availableAgentsCount + ' CLIs'],
    ['LLM Models Live', cat.availableModelsCount + ' models'],
    ['Core Studio Roles', (roles.roles?.length || 0) + ' vai trò'],
    ['Active Tasks', Object.keys(journal.active?.tasks || {}).length],
    ['Flow Bridge :8765', cat.flowExtensionBridge?.connected ? (cat.flowExtensionBridge.extensionLastPoll ? 'EXT POLLING' : 'ONLINE') : 'STANDBY'],
    ['Chrome CDP :9222', cat.chromeCdpBridge?.connected ? 'CONNECTED' : 'STANDBY'],
  ].map(([k,v]) => '<div class="card"><div class="kpi-label">'+k+'</div><div class="kpi-val">'+v+'</div></div>').join('');

  const allModels = (cat.models || []).filter(m => m.available);
  const opts = (sel) => allModels.map(m => '<option value="'+m.id+'" '+(m.id===sel?'selected':'')+'>'+m.label+' ('+m.provider+')</option>').join('');
  document.getElementById('rolesBody').innerHTML = (roles.roles || []).map(r => \`
    <tr>
      <td><strong>\${r.title}</strong><div class="mono sub">\${r.station} · \${r.id}</div></td>
      <td class="sub">\${r.responsibilities}</td>
      <td><select id="p_\${r.id}">\${opts(r.primaryModel)}</select></td>
      <td><select id="f_\${r.id}">\${opts(r.fallbackModel)}</select></td>
      <td><select id="t_\${r.id}">\${['low','medium','high','xhigh'].map(x=>'<option '+(x===r.thinking?'selected':'')+'>'+x+'</option>').join('')}</select></td>
      <td><button onclick="saveRole('\${r.id}')">Áp dụng</button></td>
    </tr>\`).join('');

  const tasks = Object.values(journal.active?.tasks || {});
  document.getElementById('journalMeta').textContent = 'Tổng sự kiện lịch sử: ' + (journal.recentHistory?.length || 0);
  document.getElementById('tasksBody').innerHTML = tasks.length ? tasks.map(t => \`
    <tr>
      <td class="mono"><strong>\${t.taskId}</strong><div class="sub">\${t.title}</div></td>
      <td class="mono">\${t.roleId}<div class="sub">\${t.modelId}</div></td>
      <td><span class="badge \${t.status==='COMPLETED'?'ok':(t.status==='IN_PROGRESS'?'':'warn')}">\${t.status}</span></td>
      <td>\${(t.doneSteps||[]).length} bước</td>
      <td>\${t.currentStep || '—'}</td>
      <td class="mono">\${t.resumePacketPath ? 'Ready' : '—'}</td>
    </tr>\`).join('') : '<tr><td colspan="6" class="sub">Chưa có task nào trong Journal.</td></tr>';
}
async function saveRole(roleId) {
  const body = {
    primaryModel: document.getElementById('p_'+roleId).value,
    fallbackModel: document.getElementById('f_'+roleId).value,
    thinking: document.getElementById('t_'+roleId).value,
  };
  const r = await fetch('/api/v1/roles/'+roleId+'/model', { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
  document.getElementById('saveMsg').textContent = r.ok ? 'Đã lưu cấu hình model cho ' + roleId : 'Lỗi lưu!';
}
async function rescan() { await fetch('/api/v1/catalog/rescan', { method:'POST' }); await loadAll(); }
async function runRecover() { await fetch('/api/v1/journal/recover', { method:'POST' }); await loadAll(); }
loadAll();
</script>
</body>
</html>`;
}

export async function startWatchdogDaemon({ runOnce = false } = {}) {
  const rolesCfg = loadRolesConfig();
  const host = rolesCfg.watchdog?.bindHost || '127.0.0.1';
  const port = rolesCfg.watchdog?.port || 4789;
  const intervalMs = rolesCfg.watchdog?.heartbeatIntervalMs || 300000;

  // Boot sequence: 1) Rescan live LLMs/Agents, 2) Recover any tasks interrupted by power loss / crash
  const catalog = await scanStudioEnvironment();
  const recovery = recoverInterruptedTasks({ staleMs: rolesCfg.watchdog?.staleTaskTimeoutMs || 600000 });
  appendHistoryEvent({
    eventType: 'DAEMON_BOOT',
    hardwareMode: catalog.hardware.mode,
    availableModelsCount: catalog.availableModelsCount,
    recoveredCount: recovery.recovered.length,
    haltedByBudgetCount: recovery.haltedByBudget.length,
  });

  if (runOnce) {
    return { catalog, recovery };
  }

  acquireSingleInstanceLock();
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${host}:${port}`);
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(renderControlPanelHtml());
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/health') {
        return sendJson(res, 200, { ok: true, pid: process.pid, uptimeSec: Math.round(process.uptime()), host, port });
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/catalog') {
        return sendJson(res, 200, readJsonSafe(CATALOG_FILE, catalog));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/catalog/rescan') {
        return sendJson(res, 200, await scanStudioEnvironment());
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/roles') {
        return sendJson(res, 200, loadRolesConfig());
      }
      if (req.method === 'PUT' && url.pathname.startsWith('/api/v1/roles/') && url.pathname.endsWith('/model')) {
        const roleId = url.pathname.split('/')[4];
        const body = await readBodyJson(req);
        const cfg = loadRolesConfig();
        const role = cfg.roles.find((r) => r.id === roleId);
        if (!role) return sendJson(res, 404, { error: 'ROLE_NOT_FOUND', roleId });
        if (body.primaryModel) role.primaryModel = body.primaryModel;
        if (body.fallbackModel) role.fallbackModel = body.fallbackModel;
        if (body.thinking) role.thinking = body.thinking;
        saveRolesConfig(cfg);
        appendHistoryEvent({ eventType: 'ROLE_MODEL_UPDATED', roleId, primaryModel: role.primaryModel, fallbackModel: role.fallbackModel, thinking: role.thinking });
        return sendJson(res, 200, { ok: true, role });
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/journal') {
        return sendJson(res, 200, { active: loadActiveTasks(), recentHistory: readRecentHistory(50) });
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/journal/tasks') {
        const body = await readBodyJson(req);
        if (!body.taskId) return sendJson(res, 400, { error: 'MISSING_TASK_ID' });
        return sendJson(res, 200, startOrUpdateTask(body));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/journal/step-done') {
        const body = await readBodyJson(req);
        return sendJson(res, 200, recordStepDone(body.taskId, body));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/journal/complete') {
        const body = await readBodyJson(req);
        return sendJson(res, 200, completeTask(body.taskId, body.summary || ''));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/journal/recover') {
        return sendJson(res, 200, recoverInterruptedTasks({ staleMs: rolesCfg.watchdog?.staleTaskTimeoutMs || 600000 }));
      }
      return sendJson(res, 404, { error: 'NOT_FOUND' });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  });

  const timer = setInterval(async () => {
    try {
      const rec = recoverInterruptedTasks({ staleMs: loadRolesConfig().watchdog?.staleTaskTimeoutMs || 600000 });
      appendHistoryEvent({
        eventType: 'WATCHDOG_HEARTBEAT',
        recoveredCount: rec.recovered.length,
        haltedByBudgetCount: rec.haltedByBudget.length,
      });
    } catch (err) {
      appendHistoryEvent({ eventType: 'WATCHDOG_ERROR', message: err.message });
    }
  }, intervalMs);

  const shutdown = (sig) => {
    clearInterval(timer);
    appendHistoryEvent({ eventType: 'DAEMON_SHUTDOWN', signal: sig });
    releaseSingleInstanceLock();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await new Promise((resolve) => server.listen(port, host, resolve));
  console.log(`[1STUDIO-WATCHDOG] Running on http://${host}:${port} (PID ${process.pid}) | Heartbeat every ${intervalMs / 1000}s`);
  return { server, catalog, recovery };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const runOnce = process.argv.includes('--once');
  const res = await startWatchdogDaemon({ runOnce });
  if (runOnce) {
    console.log(JSON.stringify({
      ok: true,
      mode: 'once',
      hardwareMode: res.catalog.hardware.mode,
      availableModelsCount: res.catalog.availableModelsCount,
      recoveredTasks: res.recovery.recovered.map((t) => ({ taskId: t.taskId, resumePacket: t.resumePacketPath })),
    }, null, 2));
  }
}
