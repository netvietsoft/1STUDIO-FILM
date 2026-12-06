// background.js — Service worker: gọi Claude API (chế độ B) + máy trạng thái hàng đợi.
// Quy tắc MV3: service worker bị kill bất kỳ lúc nào → TOÀN BỘ state trong
// chrome.storage.local, canh giờ bằng chrome.alarms, KHÔNG tin biến toàn cục.
//
// Chống race (đã bị review bắt lỗi, đừng bỏ):
// - `epoch`: token đổi mỗi lần start/tạo queue mới. processNext chỉ ghi kết quả
//   khi epoch trong storage còn khớp — Stop/Xóa/queue mới làm kết quả cũ bị loại.
// - `withLock`: mutex trong bộ nhớ, serialize mọi đoạn đọc-sửa-ghi queue trong
//   cùng một đời worker (chặn double-click Chạy, alarm chồng message).
// - Watchdog alarm định kỳ: nếu worker chết giữa lúc alarm nextScene đã tiêu
//   mà alarm mới chưa kịp tạo → watchdog phát hiện "running mà không có alarm"
//   và nối lại, thay vì kẹt vĩnh viễn.

const CLAUDE_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = 'claude-sonnet-5';
const FLOW_URL = 'https://labs.google/fx/vi/tools/flow';
const FLOW_TAB_PATTERNS = ['https://labs.google/fx/*', 'https://flow.google.com/*'];
const ALARM_NEXT = 'nextScene';
const ALARM_WATCHDOG = 'queueWatchdog';
const ALARM_BRIDGE = 'bridgePoll';

const MAX_PROVIDER_REFS = 3;
const WORKER_SESSION_ID = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
  ? crypto.randomUUID()
  : ('ws_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10));

function isFlowUrl(url) {
  try {
    const u = new URL(url || '');
    if (u.hostname === 'flow.google.com') return true;
    return u.hostname === 'labs.google' && /^\/fx\/[^/]+\/tools\/flow/.test(u.pathname);
  } catch {
    return false;
  }
}

// V3.1 (RT-01 / F05): Parse exact Flow project ID via URL parsing (NEVER substring .includes()!)
function extractFlowProjectIdFromUrl(url) {
  try {
    const u = new URL(url || '');
    if (!isFlowUrl(u.href)) return null;
    const m = u.pathname.match(/\/project\/([^/?#]+)/i);
    return m && m[1] ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}

function buildFlowProjectUrl(projectId) {
  return `https://flow.google.com/project/${encodeURIComponent(String(projectId).trim())}`;
}

// V3.1 (CRIT-03 #1): Separate internal DB FK default ('default_project') from external Flow URL projectId
function normalizeProviderProjectId(pid) {
  const clean = String(pid || '').trim();
  if (!clean || clean === 'default_project') return null;
  return clean;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildContentAddressedFilename(fileName, sha256) {
  const fn = String(fileName || '').split(/[\\/]/).pop().trim();
  const sha = typeof sha256 === 'string' ? sha256.trim().toLowerCase() : '';
  if (!fn || !/^[a-f0-9]{64}$/.test(sha)) return fn;
  const sha12 = sha.slice(0, 12);
  if (fn.toLowerCase().includes(`__sha256_${sha12}`)) return fn;
  const dotIdx = fn.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? fn.slice(0, dotIdx) : fn;
  const ext = dotIdx > 0 ? fn.slice(dotIdx) : '';
  const cleanStem = rawStem.replace(/__(?:sha256|sha)_[a-f0-9]{8,64}$/i, '') || rawStem;
  return `${cleanStem}__sha256_${sha12}${ext}`;
}

function isContentAddressedFilename(fileName, expectedSha = null) {
  const fn = String(fileName || '').split(/[\\/]/).pop().trim().toLowerCase();
  if (!fn) return false;
  const sha = typeof expectedSha === 'string' ? expectedSha.trim().toLowerCase() : '';
  if (/^[a-f0-9]{64}$/.test(sha)) {
    const sha12 = sha.slice(0, 12);
    return fn.includes(`__sha256_${sha12}`) || fn.includes(`__sha_${sha12}`);
  }
  return /__(?:sha256|sha)_[a-f0-9]{12}/i.test(fn);
}

// V3.2 D06 (R346-02 / RT-MAJ-02): Strict content-addressed / hash-bearing gallery matcher.
// Matches ONLY when option text carries a verifiable hash prefix matching expectedMeta.sha256!
function matchesUploadedOptionByHash(optionText, fileName, expectedMeta = null) {
  const t = String(optionText || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const fn = String(fileName || '').split(/[\\/]/).pop().trim().toLowerCase();
  const sha = expectedMeta && typeof expectedMeta.sha256 === 'string'
    ? expectedMeta.sha256.trim().toLowerCase()
    : '';
  if (!t || !fn || !/^[a-f0-9]{64}$/.test(sha)) return false;

  const sha12 = sha.slice(0, 12);
  const dotIdx = fn.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? fn.slice(0, dotIdx) : fn;
  const ext = dotIdx > 0 ? fn.slice(dotIdx) : '';
  const cleanStem = rawStem.replace(/__(?:sha256|sha)_[a-f0-9]{8,64}$/i, '') || rawStem;

  const contentAddressed = `${cleanStem}__sha256_${sha12}${ext}`;
  const contentAddressedLegacy = `${cleanStem}__sha_${sha12}${ext}`;
  const contentAddressedAlt = `${cleanStem}__${sha12}${ext}`;

  const hasExactContentName =
    new RegExp(`(?:^|[^a-z0-9_.-])${escapeRegExp(contentAddressed)}(?:$|[^a-z0-9_.-])`, 'i').test(t) ||
    new RegExp(`(?:^|[^a-z0-9_.-])${escapeRegExp(contentAddressedLegacy)}(?:$|[^a-z0-9_.-])`, 'i').test(t) ||
    new RegExp(`(?:^|[^a-z0-9_.-])${escapeRegExp(contentAddressedAlt)}(?:$|[^a-z0-9_.-])`, 'i').test(t) ||
    t.includes(`__sha256_${sha12}`) ||
    t.includes(`__sha_${sha12}`);
  if (hasExactContentName) return true;

  // Or option text explicitly contains >=8-char hex prefix of sha256 AND matches filename/stem
  const hexTokens = t.match(/[a-f0-9]{8,64}/g) || [];
  const hasMatchingHashToken = t.includes(sha12) || hexTokens.some((tok) => sha.startsWith(tok));
  if (!hasMatchingHashToken) return false;

  const exactFnRe = new RegExp(`(?:^|[^a-z0-9_.-])${escapeRegExp(fn)}(?:$|[^a-z0-9_.-])`, 'i');
  if (exactFnRe.test(t)) return true;
  if (cleanStem.length >= 2) {
    const stemRe = new RegExp(`(?:^|[^a-z0-9_-])${escapeRegExp(cleanStem)}(?:$|[^a-z0-9_-])`, 'i');
    if (stemRe.test(t)) return true;
  }
  return false;
}

// V3.1 (MAJ-04 #2 / ADV-01): Exact filename/boundary matcher — prevents 'a.png' matching 'đang' or 'pip.png' matching 'pips_group.png'
function matchesUploadedOptionText(optionText, fileName, expectedMeta = null) {
  const t = String(optionText || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const fn = String(fileName || '').split(/[\\/]/).pop().trim().toLowerCase();
  if (!t || !fn) return false;

  if (expectedMeta && expectedMeta.sha256 && expectedMeta.requireHashMatch) {
    return matchesUploadedOptionByHash(t, fn, expectedMeta);
  }

  // 1. Exact full filename with non-identifier boundaries
  const exactFnRe = new RegExp(`(?:^|[^a-z0-9_.-])${escapeRegExp(fn)}(?:$|[^a-z0-9_.-])`, 'i');
  if (exactFnRe.test(t)) return true;

  // 2. Fallback to stem ONLY when option omits file extension, stem.length >= 4, and stem has strict boundaries
  const stem = fn.replace(/\.[^.]+$/, '');
  if (stem.length >= 4 && !/\.[a-z0-9]{2,5}\b/.test(t)) {
    const exactStemRe = new RegExp(`(?:^|[^a-z0-9_-])${escapeRegExp(stem)}(?:$|[^a-z0-9_-])`, 'i');
    if (exactStemRe.test(t)) return true;
  }
  return false;
}

// V3.1 (RT-10): Persist profileId UUID once in chrome.storage.local (NEVER chrome.storage.sync!)
async function getOrCreateProfileId() {
  const { profileId } = await chrome.storage.local.get('profileId');
  if (profileId && typeof profileId === 'string') return profileId;
  const fresh = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    ? crypto.randomUUID()
    : ('prof_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10));
  await chrome.storage.local.set({ profileId: fresh });
  return fresh;
}

// ===== Mutex trong đời worker =====
let lockChain = Promise.resolve();
function withLock(fn) {
  const run = lockChain.then(fn, fn);
  lockChain = run.catch(() => {});
  return run;
}

// V3.1 (RT-13): Dedicated UI mutex serializing preupload_assets, set_mode, attach & submit on the composer
let uiLockChain = Promise.resolve();
function withUiLock(fn) {
  const run = uiLockChain.then(fn, fn);
  uiLockChain = run.catch(() => {});
  return run;
}

let inFlight = false; // đang điền 1 cảnh (chỉ có nghĩa trong đời worker hiện tại)

// V3.1 (CRIT-03 #5): Shared bridge auth header helper attaching X-Studio-Bridge-Token when configured
async function getBridgeAuthToken(settingsOverride = null) {
  const settings = settingsOverride || await getSettings();
  if (settings && typeof settings.bridgeToken === 'string' && settings.bridgeToken.trim()) {
    return settings.bridgeToken.trim();
  }
  try {
    const stored = await chrome.storage.local.get('bridgeToken');
    if (stored && typeof stored.bridgeToken === 'string' && stored.bridgeToken.trim()) {
      return stored.bridgeToken.trim();
    }
  } catch { /* ignore */ }
  return '';
}

async function buildBridgeHeaders(extra = {}, settingsOverride = null) {
  const headers = Object.assign({}, extra || {});
  const token = await getBridgeAuthToken(settingsOverride);
  if (token) headers['X-Studio-Bridge-Token'] = token;
  return headers;
}

async function reportAccountHoldToBridge(accountId, reason, durationSec = 3600) {
  const settings = await getSettings();
  const acctId = String(accountId || settings.accountLabel || 'default').trim() || 'default';
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + Math.max(60, Number(durationSec) || 3600) * 1000).toISOString();

  // Fail-closed local hold cache BEFORE HTTP call so auth/offline failures NEVER drop the hold!
  try {
    const { cachedAccountHolds } = await chrome.storage.local.get('cachedAccountHolds');
    const nextCache = Object.assign({}, cachedAccountHolds || {});
    nextCache[acctId] = {
      account_id: acctId,
      scope: 'account',
      reason: String(reason || 'UNUSUAL_ACTIVITY').slice(0, 160),
      status: 'ACTIVE',
      active: true,
      created_at: nowIso,
      expires_at: expiresIso
    };
    await chrome.storage.local.set({ cachedAccountHolds: nextCache });
  } catch (cacheErr) {
    console.error('[Bridge] Failed to cache local account hold:', cacheErr && cacheErr.message);
  }

  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const headers = await buildBridgeHeaders({ 'Content-Type': 'application/json' }, settings);
  try {
    const res = await fetch(base + '/hold', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        account_id: acctId,
        reason: String(reason || 'UNUSUAL_ACTIVITY').slice(0, 160),
        duration_sec: Math.max(60, Number(durationSec) || 3600),
        actor: 'extension'
      })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.error(`[Bridge] POST /hold failed (HTTP ${res.status}):`, txt.slice(0, 200));
      return { ok: false, status: res.status, error: txt };
    }
    const data = await res.json().catch(() => ({ ok: true }));
    if (data && data.hold) {
      const { cachedAccountHolds } = await chrome.storage.local.get('cachedAccountHolds');
      const nextCache = Object.assign({}, cachedAccountHolds || {});
      nextCache[acctId] = data.hold;
      await chrome.storage.local.set({ cachedAccountHolds: nextCache }).catch(() => {});
    }
    return { ok: true, data };
  } catch (e) {
    console.error('[Bridge] POST /hold network error:', e && e.message);
    return { ok: false, status: 0, error: e && e.message };
  }
}

// V3.1 (CRIT-03 #2): Invoke SQLite job lifecycle endpoints (/jobs/claim-lease, /jobs/submit-grant, /jobs/begin-submit, /jobs/submit-result, /jobs/reconcile)
async function callBridgeJobEndpoint(pathname, payload, settingsOverride = null) {
  const settings = settingsOverride || await getSettings();
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const headers = await buildBridgeHeaders({ 'Content-Type': 'application/json' }, settings);
  try {
    const res = await fetch(`${base}${pathname}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload || {})
    });
    const data = await res.json().catch(() => ({}));
    return {
      reachable: true,
      ok: res.ok && data.ok !== false,
      status: res.status,
      code: (data && (data.code || data.error)) || (res.ok ? null : `HTTP_${res.status}`),
      data
    };
  } catch (e) {
    return { reachable: false, ok: false, status: 0, code: 'BRIDGE_UNREACHABLE', error: e.message, data: null };
  }
}

// V3.1 (F06 / RT-02): Check shared account hold from bridge (with chrome.storage.local fallback cache)
async function checkAccountHold(accountId) {
  const settings = await getSettings();
  const acctId = String(accountId || settings.accountLabel || 'default').trim() || 'default';
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  try {
    const headers = await buildBridgeHeaders({}, settings);
    const res = await fetch(`${base}/holds?accountId=${encodeURIComponent(acctId)}`, { headers });
    if (res.ok) {
      const data = await res.json();
      const activeHold = (data && data.active_hold) || (Array.isArray(data && data.holds) ? data.holds.find(h => h && h.active) : null) || null;
      const { cachedAccountHolds } = await chrome.storage.local.get('cachedAccountHolds');
      const nextCache = Object.assign({}, cachedAccountHolds || {});
      if (activeHold) nextCache[acctId] = activeHold;
      else delete nextCache[acctId];
      await chrome.storage.local.set({ cachedAccountHolds: nextCache });
      return activeHold;
    }
  } catch {
    // Bridge temporarily unreachable — honor cached hold so restarts/offline gaps NEVER bypass holds!
  }
  const { cachedAccountHolds } = await chrome.storage.local.get('cachedAccountHolds');
  const cached = cachedAccountHolds && cachedAccountHolds[acctId];
  if (!cached) return null;
  // Even after expires_at elapses, hold requires explicit RECOVERY_CHECK / audited clear!
  return cached;
}

// ===== Settings =====

const DEFAULT_SETTINGS = {
  mode: 'A',            // 'A' dán tay từ Claude Desktop | 'B' gọi API
  model: DEFAULT_MODEL,
  inputSelector: '',    // selector ô nhập của Flow (Options chỉnh, rỗng = fallback generic)
  submitSelector: '',   // selector nút Generate
  delaySeconds: 90,     // khoảng cách giữa 2 cảnh (chrome.alarms tối thiểu 30s)
  shotPrefix: true,     // prefix "SHOT_001: " vào prompt để Flow Downloader V2 khớp tên file
  bridgeEnabled: true,  // tự poll cầu nối Claude Desktop (flow-bridge MCP) mỗi 30s
  bridgeUrl: 'http://127.0.0.1:8765',
  bridgeToken: '',      // X-Studio-Bridge-Token khi cầu nối bật FLOW_BRIDGE_TOKEN (CRIT-03 #5)
  bridgeAutoStart: false, // true = tự ▶ Chạy ngay khi nhận kịch bản từ bridge
  accountLabel: ''      // nhãn tài khoản Veo/Google đang dùng — ghi vào corpus (FilmOS TASK-001)
};

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return Object.assign({}, DEFAULT_SETTINGS, settings || {});
}

// ===== Claude API (chế độ B) =====

async function callClaude(messages, system, maxTokens, overrides = {}) {
  let apiKey = overrides.apiKey;
  if (!apiKey) {
    ({ apiKey } = await chrome.storage.local.get('apiKey'));
  }
  if (!apiKey) throw new Error('Chưa cài API key. Mở trang Options của extension để nhập (hoặc dùng chế độ dán tay).');
  const settings = await getSettings();

  const response = await fetch(CLAUDE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: overrides.model || settings.model || DEFAULT_MODEL,
      max_tokens: maxTokens,
      system,
      messages
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Claude API lỗi HTTP ${response.status}`);
  }
  const data = await response.json();
  return data.content[0].text.trim();
}

function parsePromptList(text) {
  // Parser 3 tầng: bóc code fence → JSON array → tách dòng đánh số
  let t = (text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();

  const start = t.indexOf('[');
  const end = t.lastIndexOf(']');
  if (start !== -1 && end > start) {
    try {
      const arr = JSON.parse(t.slice(start, end + 1));
      if (Array.isArray(arr)) {
        const strs = arr
          .map(x => typeof x === 'string' ? x : (x && typeof x.prompt === 'string' ? x.prompt : ''))
          .map(s => s.trim())
          .filter(s => s.length > 0);
        if (strs.length) return strs; // JSON rỗng/toàn object lạ → rơi xuống tầng 3
      }
    } catch { /* rơi xuống tầng 3 */ }
  }

  const lines = t.split('\n')
    .map(l => l.replace(/^\s*(?:SHOT[_ ]?\d+\s*[:.\-]|\d{1,3}\s*[.)])\s*/i, '').trim())
    .filter(l => l.length > 10);
  return lines;
}

async function generateScenePrompts(idea, sceneCount, style) {
  const system =
    'Bạn là đạo diễn kiêm prompt engineer cho công cụ AI tạo video (Google Flow / Veo). ' +
    'Nhiệm vụ: chia ý tưởng thành các cảnh (shot) liên tục, mỗi cảnh 1 prompt tiếng Anh chi tiết ' +
    '(chủ thể, hành động, góc máy, ánh sáng, chuyển động camera, không khí). ' +
    'Mỗi prompt độc lập, tự đủ ngữ cảnh vì công cụ video không nhớ cảnh trước. ' +
    'Trả về DUY NHẤT một JSON array các string, không markdown, không giải thích.';

  const user =
    `Ý tưởng: "${idea}"\n` +
    (style ? `Phong cách: ${style}\n` : '') +
    `Số cảnh: ${sceneCount}.`;

  const text = await callClaude([{ role: 'user', content: user }], system, 4000);
  const prompts = parsePromptList(text);
  if (!prompts.length) throw new Error('Claude không trả về danh sách prompt hợp lệ.');
  return prompts;
}

// ===== Hàng đợi =====
// queue = { items:[{id,label,prompt,status:'pending'|'sent'|'error',error?}],
//           index, running, delaySeconds, tabId, epoch }

async function getQueue() {
  const { queue } = await chrome.storage.local.get('queue');
  return queue || null;
}

async function setQueue(queue) {
  await chrome.storage.local.set({ queue });
  // Báo popup cập nhật UI — popup có thể đang đóng, bỏ qua lỗi "no receiver"
  try { await chrome.runtime.sendMessage({ action: 'queueUpdated', queue }); } catch { /* popup đóng */ }
  reportStateToBridge(queue).catch(() => {});
}

function buildQueueItems(prompts, labelPrefix = 'SHOT', customLabels = null, referenceImages = null, jobIds = null, requiredAssetsByShot = null) {
  const safePrefix = String(labelPrefix || 'SHOT').replace(/[^A-Za-z0-9_-]/g, '') || 'SHOT';
  return prompts.map((p, i) => ({
    id: i,
    jobId: (Array.isArray(jobIds) && jobIds[i]) ? String(jobIds[i]) : null,
    label: (Array.isArray(customLabels) && customLabels[i]) ? String(customLabels[i]).trim() : `${safePrefix}_${String(i + 1).padStart(3, '0')}`,
    prompt: String(p).trim(),
    refs: (Array.isArray(referenceImages) && Array.isArray(referenceImages[i])) ? referenceImages[i].filter(Boolean) : [],
    requiredAssets: (Array.isArray(requiredAssetsByShot) && Array.isArray(requiredAssetsByShot[i])) ? requiredAssetsByShot[i] : [],
    status: 'pending'
  }));
}

async function replaceQueue(prompts, delaySeconds, opts = {}) {
  // Queue mới thay queue cũ: hủy mọi alarm còn treo của đợt trước (kẻo nó
  // fire vào queue mới) và cấp epoch mới để processNext đang bay tự loại.
  await chrome.alarms.clear(ALARM_NEXT);
  await chrome.alarms.clear(ALARM_WATCHDOG);
  const settings = await getSettings();
  const mediaMode = opts && opts.mode === 'image' ? 'image' : 'video';
  const aspectRatio = (opts && opts.aspectRatio) || '16:9';
  const labelPrefix = (opts && opts.labelPrefix) || (mediaMode === 'image' ? 'ASSET' : 'SHOT');
  const customLabels = (opts && Array.isArray(opts.labels)) ? opts.labels : null;
  const referenceImages = (opts && Array.isArray(opts.referenceImages)) ? opts.referenceImages : null;
  const jobIds = (opts && Array.isArray(opts.jobIds)) ? opts.jobIds : null;
  const requiredAssetsByShot = (opts && Array.isArray(opts.requiredAssetsByShot)) ? opts.requiredAssetsByShot : null;
  const projectId = (opts && opts.projectId) ? String(opts.projectId).trim() : null;
  // CRIT-03 #1: NEVER treat internal 'default_project' as a Flow URL providerProjectId!
  const rawProvProj = (opts && opts.providerProjectId !== undefined) ? opts.providerProjectId : projectId;
  const providerProjectId = normalizeProviderProjectId(rawProvProj);
  const accountId = (opts && opts.accountId)
    ? String(opts.accountId).trim()
    : (settings.accountLabel ? String(settings.accountLabel).trim() : 'default');
  const queue = {
    items: buildQueueItems(prompts, labelPrefix, customLabels, referenceImages, jobIds, requiredAssetsByShot),
    index: 0,
    running: false,
    status: 'idle',
    durableMode: (opts && opts.durableMode !== undefined)
      ? Boolean(opts.durableMode)
      : Boolean((jobIds && jobIds.some(Boolean)) || (opts && opts.fromBridge)),
    fromBridge: Boolean(opts && opts.fromBridge),
    mediaMode,
    aspectRatio,
    labelPrefix,
    projectId,
    providerProjectId,
    accountId,
    idempotencyKey: (opts && opts.idempotencyKey) ? String(opts.idempotencyKey) : null,
    delaySeconds: delaySeconds || (mediaMode === 'image' ? 45 : settings.delaySeconds),
    tabId: null,
    epoch: Date.now(),
    // batchId BỀN cho corpus: epoch đổi mỗi lần ▶ Chạy/Tiếp tục, batchId thì không —
    // mọi dòng corpus của cùng 1 đợt kịch bản join được với nhau
    batchId: (opts && opts.batchId) ? String(opts.batchId) : ('q' + Date.now())
  };
  await setQueue(queue);
  return queue;
}

// ===== Tab Flow =====

async function isTabAlive(tabId, expectedProjectId = null) {
  if (!tabId) return false;
  try {
    const t = await chrome.tabs.get(tabId);
    const url = t.url || t.pendingUrl || '';
    if (!isFlowUrl(url)) return false;
    if (expectedProjectId) {
      return extractFlowProjectIdFromUrl(url) === String(expectedProjectId).trim();
    }
    return true;
  } catch {
    return false;
  }
}

async function verifyTabMatchesProject(tabId, expectedProjectId) {
  if (!expectedProjectId) return { ok: true };
  try {
    const t = await chrome.tabs.get(tabId);
    const actualProjectId = extractFlowProjectIdFromUrl(t && (t.url || t.pendingUrl));
    if (actualProjectId !== String(expectedProjectId).trim()) {
      return {
        ok: false,
        code: 'PROJECT_CONTEXT_MISMATCH',
        expectedProjectId: String(expectedProjectId).trim(),
        actualProjectId,
        tabUrl: t && t.url
      };
    }
    return { ok: true, actualProjectId, tabUrl: t.url };
  } catch (e) {
    return { ok: false, code: 'PROJECT_CONTEXT_MISMATCH', error: e.message };
  }
}

async function findOrOpenFlowTab(targetProjectId = null) {
  const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
  const target = normalizeProviderProjectId(targetProjectId);

  if (target) {
    // V3.1 (RT-01 / F05): Exact URL-parsed project match ONLY — NEVER pick arbitrary first Flow tab!
    const exactTab = tabs.find(t => extractFlowProjectIdFromUrl(t.url) === target);
    if (exactTab) {
      if (exactTab.status !== 'complete') await waitTabComplete(exactTab.id);
      return exactTab.id;
    }
    const tab = await chrome.tabs.create({ url: buildFlowProjectUrl(target), active: false });
    await waitTabComplete(tab.id);
    await new Promise(r => setTimeout(r, 3000));
    return tab.id;
  }

  const flowTab = tabs.find(t => isFlowUrl(t.url));
  if (flowTab) {
    if (flowTab.status !== 'complete') await waitTabComplete(flowTab.id);
    return flowTab.id;
  }
  // active:false — tab focus mới sẽ đóng popup ngay lập tức, làm mất phản hồi startQueue
  const tab = await chrome.tabs.create({ url: FLOW_URL, active: false });
  await waitTabComplete(tab.id);
  // SPA cần thời gian dựng UI sau document complete; content.js còn tự poll thêm tới 15s
  await new Promise(r => setTimeout(r, 3000));
  return tab.id;
}

function waitTabComplete(tabId) {
  return new Promise((resolve) => {
    const timer = setTimeout(done, 30000); // không chờ vô hạn
    function done() {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }
    function listener(id, info) {
      if (id === tabId && info.status === 'complete') done();
    }
    chrome.tabs.onUpdated.addListener(listener);
    // tab có thể đã complete từ trước khi listener gắn vào
    chrome.tabs.get(tabId).then(t => { if (t.status === 'complete') done(); }).catch(done);
  });
}

// Gửi message tới content script có timeout; nếu chưa có → inject rồi thử lại 1 lần
function sendMsgTimeout(tabId, msg, timeoutMs = 25000) {
  return Promise.race([
    chrome.tabs.sendMessage(tabId, msg),
    new Promise((_, rej) => setTimeout(() => rej(new Error('content.js timeout (' + msg.action + ')')), timeoutMs))
  ]);
}

async function sendToContent(tabId, msg, timeoutMs = 25000) {
  try {
    return await sendMsgTimeout(tabId, msg, timeoutMs);
  } catch (e) {
    if (String(e && e.message || '').includes('timeout')) throw e;
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    await new Promise(r => setTimeout(r, 500));
    return await sendMsgTimeout(tabId, msg, timeoutMs);
  }
}

// ===== Trusted input qua chrome.debugger =====
// Composer của Flow CHECK isTrusted: execCommand/paste/InputEvent synthetic từ content
// script đều bị bỏ qua (nút Generate không sáng) — đo thật 2026-08-24. chrome.debugger
// gửi CDP Input.* tạo event trusted thật, không phân biệt được với gõ tay.
// Content script chỉ trinh sát (tìm element/tọa độ/verify), background gõ + click.

const sleep = ms => new Promise(r => setTimeout(r, ms));

function dbgCmd(tabId, method, params) {
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand({ tabId }, method, params || {}, (result) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(result);
    });
  });
}

function dbgAttachRaw(tabId) {
  return new Promise((resolve, reject) => {
    chrome.debugger.attach({ tabId }, '1.3', () => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve();
    });
  });
}

async function dbgAttach(tabId) {
  try {
    await dbgAttachRaw(tabId);
  } catch (e) {
    if (/Another debugger is already attached/i.test(String(e && e.message || ''))) {
      await dbgDetach(tabId);
      await sleep(300);
      await dbgAttachRaw(tabId);
      return;
    }
    throw e;
  }
}

function dbgDetach(tabId) {
  return new Promise((resolve) => {
    chrome.debugger.detach({ tabId }, () => { void chrome.runtime.lastError; resolve(); });
  });
}

async function dbgClick(tabId, x, y) {
  await dbgCmd(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await dbgCmd(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await dbgCmd(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

async function dbgKey(tabId, key, code, vk, modifiers = 0) {
  await dbgCmd(tabId, 'Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
  await dbgCmd(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
}

// Đính kèm 1..3 ảnh tham chiếu Tiền kỳ (Ingredients / Start Frame) vào composer của Google Flow
// V3.2 D06 (RT-MAJ-02) — SHA-256 Verified Cache + CDP Native Trusted DOM.setFileInputFiles:
// 1. CHỈ được phép Cache Hit trong tab "Tệp tải lên" khi option mang tên content-addressed khớp chính xác
//    `__sha256_<expectedSha12>` HOẶC nằm trong `verifiedSha256Map` gắn `provider_asset_id` / `upload_operation_id`!
//    TUYỆT ĐỐI KHÔNG trả `cached: true` / `uploaded_bytes_verified: true` bằng tên file thuần không kiểm SHA-256!
// 2. Nếu chưa có bằng chứng SHA-256 -> bẫy <input type="file">.click(), bơm bytes thật qua CDP DOM.setFileInputFiles
//    (ưu tiên `stagedFilePath` mang tên `<stem>__sha256_<12hex><ext>`), tự bấm "Tôi đồng ý" nếu có,
//    chờ đúng tệp hiện trong tab "Tệp tải lên", chọn đúng tệp + bấm "Thêm vào câu lệnh"!
// 3. Xác minh bắt buộc: count tăng đủ & errorCount === 0 (tuyệt đối không gắn nhầm video hay rơi về Text-Only!).
async function attachFilesViaChooser(tabId, filePaths, opts = {}) {
  const maxProviderRefs = (opts && opts.maxProviderRefs) || MAX_PROVIDER_REFS;
  const files = (Array.isArray(filePaths) ? filePaths : []).filter(Boolean);
  if (!files.length) return { ok: true, attached: 0, errorCount: 0 };
  // V3.1 (RT-09): NEVER silently slice(0, 3)! Explicitly block UNSUPPORTED_REF_COUNT!
  if (files.length > maxProviderRefs) {
    return {
      ok: false,
      code: 'UNSUPPORTED_REF_COUNT',
      requestedCount: files.length,
      maxProviderRefs,
      error: `UNSUPPORTED_REF_COUNT: Shot requires ${files.length} reference files, exceeding Flow limit (${maxProviderRefs})`,
      attached: 0,
      errorCount: 0
    };
  }

  const assetsMetaList = [
    ...((opts && Array.isArray(opts.assetsMeta)) ? opts.assetsMeta : []),
    ...((opts && Array.isArray(opts.requiredAssets)) ? opts.requiredAssets : [])
  ];
  const metaByFile = (opts && opts.expectedMetaByFile && typeof opts.expectedMetaByFile === 'object') ? opts.expectedMetaByFile : {};
  const verifiedSha256Map = (opts && opts.verifiedSha256Map) ? opts.verifiedSha256Map : {};

  const resolveAttachMeta = (fp) => {
    const fileStr = String(fp || '');
    const filename = fileStr.split(/[\\/]/).pop() || '';
    const fnLow = filename.toLowerCase();
    return (
      assetsMetaList.find(
        (m) =>
          m &&
          (m.filePath === fileStr ||
            m.local_path === fileStr ||
            m.stagedFilePath === fileStr ||
            (m.filename && String(m.filename).toLowerCase() === fnLow) ||
            (m.stagedFilename && String(m.stagedFilename).toLowerCase() === fnLow))
      ) ||
      metaByFile[fileStr] ||
      metaByFile[fnLow] ||
      null
    );
  };

  const resolveVerifiedShaEntry = (shaHex) => {
    if (!shaHex) return null;
    const key = String(shaHex).trim().toLowerCase();
    const entry = verifiedSha256Map instanceof Map ? verifiedSha256Map.get(key) : verifiedSha256Map[key];
    if (!entry || typeof entry !== 'object') return null;
    if (!entry.provider_asset_id && !entry.upload_operation_id) return null;
    return entry;
  };

  const makeAttachUploadOpId = () => {
    const uuid = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    return `upop_${uuid}`;
  };

  const steps = [];
  await dbgCmd(tabId, 'DOM.enable', {}).catch(() => {});

  // Helper chạy trong MAIN world: mở popover Thêm thành phần -> tab Tệp tải lên -> tìm chính xác [role="option"]
  // V3.2 (RT-MAJ-02): Mặc định CHỈ khớp content-addressed `__sha256_<expectedSha12>` (KHÔNG khớp tên file thuần khi allowPlainFallback !== true!)
  const tryPickUploadedByName = async (fname, pickOpts = {}) => {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      args: [fname, pickOpts || {}],
      func: async (fileName, pickerOpts) => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const norm = s => (s || '').replace(/\s+/g, ' ').trim();
        const optsObj = pickerOpts && typeof pickerOpts === 'object' ? pickerOpts : {};
        const expectedSha12 = typeof optsObj.expectedSha12 === 'string' ? optsObj.expectedSha12.trim().toLowerCase() : '';
        const contentNameLow = typeof optsObj.contentAddressedName === 'string' ? optsObj.contentAddressedName.trim().toLowerCase() : '';
        const allowPlainFallback = optsObj.allowPlainFallback === true;
        const stem = fileName.replace(/\.[^.]+$/, '').toLowerCase();
        const fnLow = fileName.toLowerCase();

        const findTab = (re) => [...document.querySelectorAll('button, [role="tab"], [role="menuitem"], [role="option"], [role="button"]')].find(b => {
          const r = b.getBoundingClientRect();
          return r.width > 12 && r.height > 12 && r.top > 140 && r.top < window.innerHeight - 60 && re.test(norm((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')));
        });

        let uploadsTab = findTab(/Tệp tải lên|Uploads/i);
        if (!uploadsTab) {
          const addBtn = [...document.querySelectorAll('button, [role="button"]')].find(b =>
            /Thêm thành phần|Add ingredient|Add frame|Add to prompt/i.test(b.getAttribute('aria-label') || '')
          );
          if (addBtn) {
            addBtn.click();
            await sleep(750);
            uploadsTab = findTab(/Tệp tải lên|Uploads/i);
          }
        }
        if (!uploadsTab) return { found: false, reason: 'no_uploads_tab' };
        // Chỉ bấm tab "Tệp tải lên" khi chưa đang mở sẵn (tránh bấm liên tục làm Angular reset danh sách về Đang tải…)
        const alreadySelected = uploadsTab.getAttribute('aria-selected') === 'true' || uploadsTab.getAttribute('aria-pressed') === 'true';
        if (!alreadySelected || document.querySelectorAll('[role="option"]').length === 0) {
          uploadsTab.click();
          for (let w = 0; w < 8; w++) {
            await sleep(500);
            if (document.querySelectorAll('[role="option"]').length > 0) break;
          }
        }
        // Fallback: nếu tab Tệp tải lên chưa kịp hiện option, kiểm tra tab Hình ảnh / Tất cả trong popover
        if (document.querySelectorAll('[role="option"]').length === 0) {
          const allTab = findTab(/Hình ảnh|Images|Tất cả|All/i);
          if (allTab) {
            allTab.click();
            for (let w = 0; w < 6; w++) {
              await sleep(500);
              if (document.querySelectorAll('[role="option"]').length > 0) break;
            }
          }
        }

        let sawPlainCandidate = null;
        const matchOption = () => {
          const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const exactContentRe = contentNameLow
            ? new RegExp(`(?:^|[^a-z0-9_.-])${escRe(contentNameLow)}(?:$|[^a-z0-9_.-])`, 'i')
            : null;
          const exactFnRe = new RegExp(`(?:^|[^a-z0-9_.-])${escRe(fnLow)}(?:$|[^a-z0-9_.-])`, 'i');
          const exactStemRe = stem.length >= 4 ? new RegExp(`(?:^|[^a-z0-9_-])${escRe(stem)}(?:$|[^a-z0-9_-])`, 'i') : null;
          const opts = [...document.querySelectorAll('[role="option"]')].filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 20 && r.height > 20;
          });

          const eligible = opts.map(el => ({
            el,
            t: norm((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase()
          })).filter(({ t }) => {
            if (/đang tải lên|uploading/i.test(t)) return false;
            if (/\bvideo\b/.test(t) && !/hình ảnh|image/.test(t)) return false;
            return true;
          });

          // Priority 1: Exact content-addressed / SHA-256 match (`__sha256_<expectedSha12>` or `__sha_<expectedSha12>`)
          if (expectedSha12 || exactContentRe) {
            const hashHit = eligible.find(({ t }) => {
              if (exactContentRe && exactContentRe.test(t)) return true;
              if (expectedSha12 && (t.includes(`__sha256_${expectedSha12}`) || t.includes(`__sha_${expectedSha12}`))) return true;
              return false;
            });
            if (hashHit) return { el: hashHit.el, matchedBy: 'content_addressed_sha256' };
          }

          // Detect plain-filename candidate (NEVER auto-pick unless allowPlainFallback === true!)
          const plainHit = eligible.find(({ t }) => {
            if (exactFnRe.test(t)) return true;
            if (exactStemRe && !/\.[a-z0-9]{2,5}\b/.test(t) && exactStemRe.test(t)) return true;
            return false;
          });
          if (plainHit) {
            sawPlainCandidate = plainHit.t.slice(0, 80);
            if (allowPlainFallback) {
              return { el: plainHit.el, matchedBy: 'plain_filename' };
            }
          }
          return null;
        };

        let targetHit = matchOption();
        if (!targetHit) {
          // Cuộn vùng chứa [role="listbox"] hoặc cha cuộn được của [role="option"] để tìm trong danh sách dài (15-30 ảnh tiền kỳ)
          const anyOpt = document.querySelector('[role="option"]');
          let sc = document.querySelector('[role="listbox"]') || (anyOpt ? anyOpt.parentElement : null);
          for (let d = 0; d < 5 && sc && sc !== document.body; d++) {
            if (sc.scrollHeight > sc.clientHeight + 20) break;
            sc = sc.parentElement;
          }
          if (sc && sc.scrollHeight > sc.clientHeight + 20) {
            for (let y = 0; y <= sc.scrollHeight && !targetHit; y += 260) {
              sc.scrollTop = y;
              await sleep(160);
              targetHit = matchOption();
            }
          }
        }
        if (!targetHit) {
          const sample = [...document.querySelectorAll('[role="option"]')].slice(0, 6).map(el => norm(el.innerText || '').slice(0, 60));
          return {
            found: false,
            plainFilenameCandidate: sawPlainCandidate,
            reason: sawPlainCandidate ? 'plain_filename_unverified_skipped' : 'not_found',
            sample
          };
        }

        const target = targetHit.el;
        target.scrollIntoView({ block: 'center' });
        await sleep(150);
        const pickedText = norm(target.innerText || '').slice(0, 80);
        target.click();
        await sleep(500);
        const addToPromptBtn = [...document.querySelectorAll('button, [role="button"]')].find(b => {
          const r = b.getBoundingClientRect();
          return r.width > 12 && r.height > 12 && /Thêm vào câu lệnh|Add to prompt/i.test(norm((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')));
        });
        let clickedAdd = false;
        if (addToPromptBtn) {
          addToPromptBtn.click();
          clickedAdd = true;
          await sleep(850);
        }
        return { found: true, pickedText, clickedAdd, matchedBy: targetHit.matchedBy };
      }
    });
    return res && res.result;
  };

  await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
  const clearRes = await sendToContent(tabId, { action: 'clearAttachedIngredients' }).catch(() => null);
  await sleep(350);

  for (let idx = 0; idx < files.length; idx++) {
    const fp = files[idx];
    const fnameBase = String(fp).split(/[\\/]/).pop() || '';
    const meta = resolveAttachMeta(fp);
    const expectedSha = meta && typeof meta.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(meta.sha256.trim())
      ? meta.sha256.trim().toLowerCase()
      : null;
    const stagedFilePath = meta && typeof meta.stagedFilePath === 'string' && meta.stagedFilePath.trim()
      ? meta.stagedFilePath.trim()
      : null;
    const uploadFilePath = stagedFilePath || fp;
    const uploadFileName = String(uploadFilePath).split(/[\\/]/).pop() || fnameBase;
    const inlineShaMatch = uploadFileName.toLowerCase().match(/__(?:sha256|sha)_([a-f0-9]{12})/);
    const expectedSha12 = expectedSha ? expectedSha.slice(0, 12) : (inlineShaMatch ? inlineShaMatch[1] : null);
    const expectedContentName = expectedSha
      ? buildContentAddressedFilename(fnameBase, expectedSha)
      : (isContentAddressedFilename(uploadFileName) ? uploadFileName : null);
    const isStagedContentAddressed = isContentAddressedFilename(uploadFileName, expectedSha);
    const verifiedEntry = resolveVerifiedShaEntry(expectedSha);
    const hasVerifiedServerEntry = Boolean(verifiedEntry);

    const beforeSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => ({ count: 0 }));
    const beforeCount = (beforeSnap && beforeSnap.count) || 0;

    // GIAI ĐOẠN 1 (V3.2 RT-MAJ-02 — Verified SHA-256 Cache Hit ONLY, NEVER plain filename!):
    // Chỉ cho phép reuse gallery item khi:
    //   (a) gallery option mang chính xác `__sha256_<expectedSha12>` (khớp SHA-256 mong đợi), HOẶC
    //   (b) `expectedSha` nằm trong `verifiedSha256Map` gắn `provider_asset_id` / `upload_operation_id`.
    // Nếu không có SHA-256 / không có verified entry -> BỎ QUA cache, buộc upload bytes thật ở Giai đoạn 2!
    let cachePick = null;
    let afterSnap = null;
    let sawUnverifiedPlainGallery = false;
    if (expectedSha12 || hasVerifiedServerEntry) {
      cachePick = await tryPickUploadedByName(expectedContentName || fnameBase, {
        expectedSha12,
        contentAddressedName: expectedContentName,
        allowPlainFallback: hasVerifiedServerEntry
      });
      if (cachePick && cachePick.plainFilenameCandidate) {
        sawUnverifiedPlainGallery = true;
      }
      afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
      if (cachePick && cachePick.found) {
        const pickedText = String(cachePick.pickedText || '');
        const pickedHasExactSha = Boolean(
          expectedSha12 &&
          (
            pickedText.toLowerCase().includes(`__sha256_${expectedSha12}`) ||
            pickedText.toLowerCase().includes(`__sha_${expectedSha12}`) ||
            (expectedSha && matchesUploadedOptionByHash(pickedText, fnameBase, { sha256: expectedSha }))
          )
        );
        const cacheReuseAuthorized = Boolean(pickedHasExactSha || hasVerifiedServerEntry);

        if (cacheReuseAuthorized && afterSnap && afterSnap.count > beforeCount) {
          await sleep(700);
          afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => afterSnap);
          steps.push({
            file: fnameBase,
            stagedFilename: expectedContentName,
            cached: true,
            uploaded_bytes_verified: true,
            verification_level: pickedHasExactSha
              ? 'content_addressed_gallery_verified'
              : (verifiedEntry && verifiedEntry.provider_asset_id ? 'provider_id_verified' : 'server_sha256_verified'),
            status: 'READY',
            sha256: expectedSha || null,
            observed_sha256: expectedSha || null,
            provider_asset_id: (verifiedEntry && verifiedEntry.provider_asset_id) || null,
            upload_operation_id: (verifiedEntry && verifiedEntry.upload_operation_id) || (expectedSha12 ? `upop_hash_${expectedSha12}` : null),
            clearRes: idx === 0 ? clearRes : undefined,
            cachePick,
            beforeCount,
            afterCount: afterSnap.count,
            errorCount: afterSnap.errorCount
          });
          continue;
        }

        // Defense-in-depth fail-closed: if gallery returned a plain filename match WITHOUT SHA-256 or verified entry!
        if (!cacheReuseAuthorized) {
          sawUnverifiedPlainGallery = true;
          if (afterSnap && afterSnap.count > beforeCount) {
            steps.push({
              file: fnameBase,
              cached: false,
              uploaded_bytes_verified: false,
              verification_level: 'filename_only_unverified',
              status: 'REVIEW_REQUIRED',
              sha256: null,
              expected_sha256: expectedSha || null,
              observed_sha256: null,
              clearRes: idx === 0 ? clearRes : undefined,
              cachePick,
              beforeCount,
              afterCount: afterSnap.count,
              errorCount: afterSnap.errorCount
            });
            return {
              ok: false,
              code: 'BYTE_VERIFICATION_REQUIRED',
              status: 'REVIEW_REQUIRED',
              verification_level: 'filename_only_unverified',
              cached: false,
              uploaded_bytes_verified: false,
              error: `BYTE_VERIFICATION_REQUIRED: Plain filename gallery match for ${fnameBase} lacks SHA-256 or verified provider proof`,
              attached: afterSnap.count,
              errorCount: afterSnap.errorCount,
              steps
            };
          }
        }
      }
    }

    // GIAI ĐOẠN 2 (Upload bytes thật ~6s): Bẫy <input type="file"> + CDP DOM.setFileInputFiles (ưu tiên stagedFilePath!)
    const [trapRes] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        for (const old of document.querySelectorAll('[data-1studio-caught="1"]')) {
          old.removeAttribute('data-1studio-caught');
          if (old.getAttribute('data-1studio-appended') === '1') old.remove();
        }
        const origClick = HTMLInputElement.prototype.click;
        let caughtInfo = null;
        HTMLInputElement.prototype.click = function (...args) {
          if (this && this.type === 'file') {
            const wasConnected = this.isConnected;
            this.setAttribute('data-1studio-caught', '1');
            if (!wasConnected) {
              this.setAttribute('data-1studio-appended', '1');
              this.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
              document.body.appendChild(this);
            }
            caughtInfo = { wasConnected, accept: this.getAttribute('accept') || '', multiple: !!this.multiple };
            return;
          }
          return origClick.apply(this, args);
        };
        try {
          const findUploadBtn = () => [...document.querySelectorAll('button, [role="menuitem"], [role="button"]')].find(b => {
            const r = b.getBoundingClientRect();
            if (r.width < 12 || r.height < 12 || r.top < 150) return false;
            const t = ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim();
            return /Tải nội dung nghe nhìn lên|Upload media|Upload image|Tải lên/i.test(t) && !/Tệp tải lên/i.test(t);
          });
          let upBtn = findUploadBtn();
          if (!upBtn) {
            const addBtn = [...document.querySelectorAll('button, [role="button"]')].find(b =>
              /Thêm thành phần|Add ingredient|Add frame|Add to prompt/i.test(b.getAttribute('aria-label') || '')
            );
            if (addBtn) {
              addBtn.click();
              await sleep(800);
              upBtn = findUploadBtn();
            }
          }
          if (!upBtn) return { ok: false, error: 'no_upload_btn' };
          upBtn.click();
          await sleep(300);
          if (!caughtInfo) {
            const domInps = [...document.querySelectorAll('input[type="file"]')];
            if (domInps.length) {
              domInps[domInps.length - 1].setAttribute('data-1studio-caught', '1');
              caughtInfo = { fromDom: true };
            }
          }
          return { ok: !!caughtInfo, caughtInfo };
        } finally {
          HTMLInputElement.prototype.click = origClick;
        }
      }
    });

    const trap = trapRes && trapRes.result;
    if (!trap || !trap.ok) {
      const failStep = {
        file: fnameBase,
        cached: false,
        uploaded_bytes_verified: false,
        verification_level: sawUnverifiedPlainGallery ? 'filename_only_unverified' : 'upload_failed',
        status: sawUnverifiedPlainGallery ? 'REVIEW_REQUIRED' : 'FAILED',
        trap
      };
      steps.push(failStep);
      return {
        ok: false,
        code: sawUnverifiedPlainGallery ? 'BYTE_VERIFICATION_REQUIRED' : 'UPLOAD_TRAP_FAILED',
        status: failStep.status,
        verification_level: failStep.verification_level,
        cached: false,
        uploaded_bytes_verified: false,
        error: `Không bắt được <input type="file"> cho ${fnameBase}`,
        steps
      };
    }

    const doc = await dbgCmd(tabId, 'DOM.getDocument', { depth: -1, pierce: true });
    const q = await dbgCmd(tabId, 'DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-1studio-caught="1"]' });
    if (!q || !q.nodeId) {
      const failStep = {
        file: fnameBase,
        cached: false,
        uploaded_bytes_verified: false,
        verification_level: sawUnverifiedPlainGallery ? 'filename_only_unverified' : 'upload_failed',
        status: sawUnverifiedPlainGallery ? 'REVIEW_REQUIRED' : 'FAILED',
        trap,
        error: 'nodeId=0'
      };
      steps.push(failStep);
      return {
        ok: false,
        code: sawUnverifiedPlainGallery ? 'BYTE_VERIFICATION_REQUIRED' : 'UPLOAD_INPUT_NOT_FOUND',
        status: failStep.status,
        verification_level: failStep.verification_level,
        cached: false,
        uploaded_bytes_verified: false,
        error: `DOM.querySelector trả nodeId=0 cho ${fnameBase}`,
        steps
      };
    }
    const uploadOpId = makeAttachUploadOpId();
    await dbgCmd(tabId, 'DOM.setFileInputFiles', { nodeId: q.nodeId, files: [uploadFilePath] });

    // Chờ upload hoàn tất: tự bấm modal "Tôi đồng ý" nếu hiện, và kiểm tra xem ảnh đã tự gắn HOẶC đã hiện đúng tên file trong "Tệp tải lên"!
    // Khi upload qua `stagedFilePath` (content-addressed), TUYỆT ĐỐI không khớp nhầm ảnh tên thuần cũ!
    const modalClicks = [];
    let uploadPick = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 26000) {
      await sleep(1000);
      const [mExec] = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: () => {
          const norm = s => (s || '').replace(/\s+/g, ' ').trim();
          const btn = [...document.querySelectorAll('button, [role="button"]')].find(b => {
            const r = b.getBoundingClientRect();
            return r.width >= 20 && r.height >= 16 && /^(Tôi đồng ý|I agree|Đồng ý|Agree|Cắt và lưu|Crop and save)$/i.test(norm(b.innerText || ''));
          });
          if (btn) { const t = norm(btn.innerText || ''); btn.click(); return { clicked: t }; }
          return null;
        }
      }).catch(() => [null]);
      if (mExec && mExec.result && mExec.result.clicked) {
        modalClicks.push({ t: Date.now() - t0, clicked: mExec.result.clicked });
        await sleep(1200);
      }

      afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
      if (afterSnap && afterSnap.count > beforeCount) break;

      if (Date.now() - t0 >= 4000) {
        uploadPick = await tryPickUploadedByName(isStagedContentAddressed ? uploadFileName : fnameBase, {
          expectedSha12,
          contentAddressedName: isStagedContentAddressed ? uploadFileName : expectedContentName,
          allowPlainFallback: !isStagedContentAddressed
        });
        afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
        if (afterSnap && afterSnap.count > beforeCount) break;
        await sleep(1500);
      }
    }

    if (afterSnap && afterSnap.count > beforeCount) {
      await sleep(1000);
      afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => afterSnap);
    }

    steps.push({
      file: fnameBase,
      uploadedFile: uploadFileName,
      stagedFilePath: stagedFilePath || null,
      cached: false,
      uploaded_bytes_verified: true,
      verification_level: 'upload_op_byte_verified',
      status: 'READY',
      sha256: expectedSha || null,
      observed_sha256: expectedSha || null,
      upload_operation_id: uploadOpId,
      clearRes: idx === 0 ? clearRes : undefined,
      modalClicks,
      uploadPick,
      elapsedMs: Date.now() - t0,
      beforeCount,
      afterCount: afterSnap ? afterSnap.count : -1,
      errorCount: afterSnap ? afterSnap.errorCount : -1
    });

    if (!afterSnap || afterSnap.count <= beforeCount) {
      return { ok: false, cached: false, error: `Upload xong nhưng chưa gắn được ${fnameBase} vào composer`, steps };
    }
    if (afterSnap.errorCount > 0) {
      return { ok: false, cached: false, error: `Chip ảnh ${fnameBase} báo lỗi trên Google Flow (errorCount=${afterSnap.errorCount})`, steps };
    }
    await sleep(500);
  }

  await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
  const finalSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
  return {
    ok: !!(finalSnap && finalSnap.count >= files.length && finalSnap.errorCount === 0),
    attached: finalSnap ? finalSnap.count : 0,
    errorCount: finalSnap ? finalSnap.errorCount : -1,
    steps,
    finalSnap
  };
}

// V3.2 D06 (R346-02 / F07 / RT-08 / F04): Per-file pre-upload with byte-verified upload receipts!
// NEVER skips uploading a file with known sha256 on a plain filename gallery match (same filename,
// modified bytes MUST upload via DOM.setFileInputFiles or require server-verified sha256 / content-hashed
// gallery identity). NEVER copies expectedMeta.sha256 as verified READY when upload was skipped without proof!
async function preuploadAssetsBatch(tabId, filePaths, opts = {}) {
  const uniqueFiles = [...new Set((Array.isArray(filePaths) ? filePaths : []).filter(Boolean))];
  const assetsMetaList = (opts && Array.isArray(opts.assetsMeta)) ? opts.assetsMeta : [];
  const metaByFile = (opts && opts.expectedMetaByFile && typeof opts.expectedMetaByFile === 'object') ? opts.expectedMetaByFile : {};
  const alreadyReadySha256Set = new Set(
    (opts && (Array.isArray(opts.alreadyReadySha256s) || opts.alreadyReadySha256s instanceof Set)
      ? [...opts.alreadyReadySha256s]
      : []
    )
      .filter((s) => typeof s === 'string' && /^[a-f0-9]{64}$/i.test(s.trim()))
      .map((s) => s.trim().toLowerCase())
  );
  const preVerifiedSha256Map = (opts && opts.verifiedSha256Map && typeof opts.verifiedSha256Map === 'object')
    ? opts.verifiedSha256Map
    : {};
  for (const [k, v] of Object.entries(preVerifiedSha256Map)) {
    const cleanSha = String(k || '').trim().toLowerCase();
    if (/^[a-f0-9]{64}$/.test(cleanSha) && v && (v.provider_asset_id || v.upload_operation_id)) {
      alreadyReadySha256Set.add(cleanSha);
    }
  }

  const resolveFileMeta = (fp) => {
    const fileStr = String(fp || '');
    const filename = fileStr.split(/[\\/]/).pop() || '';
    const fnLow = filename.toLowerCase();
    return (
      assetsMetaList.find(
        (m) =>
          m &&
          (m.filePath === fileStr ||
            m.local_path === fileStr ||
            (m.filename && String(m.filename).toLowerCase() === fnLow))
      ) ||
      metaByFile[fileStr] ||
      metaByFile[fnLow] ||
      null
    );
  };

  const resolveExpectedSha = (meta) => {
    const s = meta && typeof meta.sha256 === 'string' ? meta.sha256.trim().toLowerCase() : '';
    return /^[a-f0-9]{64}$/.test(s) ? s : null;
  };

  const makeUploadOpId = () => {
    const uuid = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    return `upop_${uuid}`;
  };

  // Track genuine byte-verified upload operations and verified skip reasons per file
  const uploadedOpsByFile = new Map();
  const serverVerifiedFiles = new Set();
  const hashMatchedFiles = new Set();
  const plainFilenameUnverified = new Set();

  const buildUploadedAssets = (readyFiles, unverifiedFiles = []) => {
    const defaultAccountId = (opts && opts.accountId) ? String(opts.accountId).trim() : null;
    const defaultProvProjId = (opts && opts.providerProjectId) ? String(opts.providerProjectId).trim() : null;
    const cmdTag = (opts && opts.commandId) ? `#cmd=${encodeURIComponent(String(opts.commandId))}` : '';
    const seen = new Set();
    const out = [];

    const appendReceipt = (fp, forceUnverified = false) => {
      const fileStr = String(fp || '');
      if (!fileStr || seen.has(fileStr)) return;
      seen.add(fileStr);
      const filename = fileStr.split(/[\\/]/).pop() || '';
      const meta = resolveFileMeta(fileStr);
      const expectedSha = resolveExpectedSha(meta);
      const sha12 = expectedSha ? expectedSha.slice(0, 12) : '';
      const provProj = (meta && meta.provider_project_id) || defaultProvProjId || null;
      const uploadOp = uploadedOpsByFile.get(fileStr) || null;

      // Case 1: Real DOM.setFileInputFiles upload executed in this command!
      if (!forceUnverified && uploadOp) {
        const displayName = uploadOp.displayName || (expectedSha ? buildContentAddressedFilename(filename, expectedSha) : filename);
        const queryParts = [`op=${encodeURIComponent(uploadOp.upload_operation_id)}`];
        if (sha12) queryParts.push(`sha256=${sha12}`);
        out.push({
          filePath: fileStr,
          filename,
          asset_id: (meta && meta.asset_id) || null,
          asset_revision: (meta && meta.asset_revision != null) ? Number(meta.asset_revision) : null,
          sha256: uploadOp.observed_sha256 || expectedSha || null,
          observed_sha256: uploadOp.observed_sha256 || expectedSha || null,
          provider: 'google-flow',
          account_id: (meta && meta.account_id) || defaultAccountId || null,
          provider_project_id: provProj,
          provider_asset_id: (meta && meta.provider_asset_id) || null,
          upload_operation_id: uploadOp.upload_operation_id,
          uploaded_bytes_verified: true,
          verification_level: (meta && meta.provider_asset_id) ? 'provider_id_verified' : 'upload_op_byte_verified',
          evidence_locator: `dom://flow/${encodeURIComponent(provProj || 'unknown')}/uploads/${encodeURIComponent(displayName)}?${queryParts.join('&')}${cmdTag}`,
          status: 'READY'
        });
        return;
      }

      // Case 2: Server-verified alreadyReadySha256s OR content-addressed hash-bearing gallery match!
      if (!forceUnverified && expectedSha && (serverVerifiedFiles.has(fileStr) || hashMatchedFiles.has(fileStr))) {
        const isServer = serverVerifiedFiles.has(fileStr);
        const contentName = buildContentAddressedFilename(filename, expectedSha);
        const opId = (meta && meta.upload_operation_id) || `upop_${isServer ? 'srv' : 'hash'}_${sha12}`;
        out.push({
          filePath: fileStr,
          filename,
          asset_id: (meta && meta.asset_id) || null,
          asset_revision: (meta && meta.asset_revision != null) ? Number(meta.asset_revision) : null,
          sha256: expectedSha,
          observed_sha256: expectedSha,
          provider: 'google-flow',
          account_id: (meta && meta.account_id) || defaultAccountId || null,
          provider_project_id: provProj,
          provider_asset_id: (meta && meta.provider_asset_id) || null,
          upload_operation_id: opId,
          uploaded_bytes_verified: true,
          verification_level: isServer ? 'server_sha256_verified' : 'content_addressed_gallery_verified',
          evidence_locator: `dom://flow/${encodeURIComponent(provProj || 'unknown')}/uploads/${encodeURIComponent(contentName)}?op=${encodeURIComponent(opId)}&sha256=${sha12}${cmdTag}`,
          status: 'READY'
        });
        return;
      }

      // Case 3 (R346-02 FAIL-CLOSED): Plain filename matched in gallery WITHOUT DOM.setFileInputFiles
      // execution or hash proof -> NEVER copy expectedMeta.sha256 as observed / NEVER emit READY!
      out.push({
        filePath: fileStr,
        filename,
        asset_id: (meta && meta.asset_id) || null,
        asset_revision: (meta && meta.asset_revision != null) ? Number(meta.asset_revision) : null,
        sha256: null,
        expected_sha256: expectedSha || null,
        observed_sha256: null,
        provider: 'google-flow',
        account_id: (meta && meta.account_id) || defaultAccountId || null,
        provider_project_id: provProj,
        provider_asset_id: null,
        upload_operation_id: null,
        uploaded_bytes_verified: false,
        verification_level: 'filename_only_unverified',
        evidence_locator: `dom://flow/${encodeURIComponent(provProj || 'unknown')}/uploads/${encodeURIComponent(filename)}${cmdTag}`,
        status: 'REVIEW_REQUIRED'
      });
    };

    for (const fp of (Array.isArray(readyFiles) ? readyFiles : [])) appendReceipt(fp, false);
    for (const fp of (Array.isArray(unverifiedFiles) ? unverifiedFiles : [])) appendReceipt(fp, true);
    return out;
  };
  if (!uniqueFiles.length) {
    return { ok: true, code: 'READY', uploaded: 0, skipped: 0, total: 0, ready: [], failed: [], unknown: [], missing: [], uploadedAssets: [] };
  }
  const timeoutMs = Number((opts && opts.timeoutMs) || 45000);

  await dbgCmd(tabId, 'DOM.enable', {}).catch(() => {});
  await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
  await sleep(300);

  const scanUploadsListbox = async () => {
    const [scanRes] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const norm = s => (s || '').replace(/\s+/g, ' ').trim();
        const findTab = (re) => [...document.querySelectorAll('button, [role="tab"], [role="menuitem"], [role="button"]')].find(b => {
          const r = b.getBoundingClientRect();
          return r.width > 12 && r.height > 12 && r.top > 140 && r.top < window.innerHeight - 60 && re.test(norm((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')));
        });
        let upTab = findTab(/Tệp tải lên|Uploads/i);
        if (!upTab) {
          const addBtn = [...document.querySelectorAll('button, [role="button"]')].find(b =>
            /Thêm thành phần|Add ingredient|Add frame|Add to prompt/i.test(b.getAttribute('aria-label') || '')
          );
          if (addBtn) { addBtn.click(); await sleep(800); upTab = findTab(/Tệp tải lên|Uploads/i); }
        }
        if (!upTab) return { readyTexts: [], uploadingTexts: [], failedTexts: [] };
        const alreadySelected = upTab.getAttribute('aria-selected') === 'true' || upTab.getAttribute('aria-pressed') === 'true';
        if (!alreadySelected || document.querySelectorAll('[role="option"]').length === 0) {
          upTab.click();
          await sleep(1400);
        }
        const readyTexts = new Set();
        const uploadingTexts = new Set();
        const failedTexts = new Set();
        const grab = () => {
          for (const el of document.querySelectorAll('[role="option"]')) {
            const t = norm((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
            if (!t) continue;
            if (/đang tải lên|uploading/i.test(t)) uploadingTexts.add(t);
            else if (/lỗi|error|failed|thất bại/i.test(t)) failedTexts.add(t);
            else readyTexts.add(t);
          }
        };
        grab();
        const sc = document.querySelector('[role="listbox"]');
        if (sc && sc.scrollHeight > sc.clientHeight + 20) {
          for (let y = 0; y <= sc.scrollHeight; y += 300) { sc.scrollTop = y; await sleep(120); grab(); }
        }
        return {
          readyTexts: [...readyTexts],
          uploadingTexts: [...uploadingTexts],
          failedTexts: [...failedTexts]
        };
      }
    });
    return (scanRes && scanRes.result) || { readyTexts: [], uploadingTexts: [], failedTexts: [] };
  };

  const classifyFiles = (filesList, snapshot, { isInitialScan = false } = {}) => {
    const ready = [];
    const failed = [];
    const unknown = [];
    const missing = [];
    const rTexts = snapshot.readyTexts || [];
    const uTexts = snapshot.uploadingTexts || [];
    const fTexts = snapshot.failedTexts || [];

    for (const fp of filesList) {
      const fn = String(fp).split(/[\\/]/).pop().toLowerCase();
      const meta = resolveFileMeta(fp);
      const expectedSha = resolveExpectedSha(meta);
      const uploadOp = uploadedOpsByFile.get(fp) || null;
      const contentName = expectedSha ? buildContentAddressedFilename(fn, expectedSha).toLowerCase() : null;
      const stagedName = meta && typeof meta.stagedFilename === 'string' && meta.stagedFilename.trim()
        ? meta.stagedFilename.trim().toLowerCase()
        : (meta && typeof meta.stagedFilePath === 'string' && meta.stagedFilePath.trim()
          ? meta.stagedFilePath.trim().split(/[\\/]/).pop().toLowerCase()
          : null);

      const matchesContentAddressedOnly = (t) =>
        (expectedSha ? matchesUploadedOptionByHash(t, fn, meta) : false) ||
        (stagedName ? matchesUploadedOptionText(t, stagedName, null) : false) ||
        (uploadOp && uploadOp.uploadedBasename && uploadOp.isContentAddressed
          ? matchesUploadedOptionText(t, uploadOp.uploadedBasename, null)
          : false);

      // V3.2 (RT-MAJ-02): When uploading via content-addressed stagedFilePath (`__sha256_<12hex>`),
      // NEVER match an old plain-filename gallery entry (e.g. plain `hero.png`)!
      const matchesAnyName = (t) =>
        (uploadOp && uploadOp.isContentAddressed)
          ? matchesContentAddressedOnly(t)
          : (
              matchesUploadedOptionText(t, fn, null) ||
              (contentName ? matchesUploadedOptionText(t, contentName, null) : false) ||
              (uploadOp && uploadOp.displayName ? matchesUploadedOptionText(t, uploadOp.displayName, null) : false)
            );

      if (fTexts.some(matchesAnyName)) {
        failed.push(fp);
        continue;
      }
      if (uTexts.some(matchesAnyName)) {
        unknown.push(fp);
        continue;
      }

      if (expectedSha) {
        // 1. Server-verified exact sha256 already READY in SQLite for (provider, account_id, provider_project_id)
        if (alreadyReadySha256Set.has(expectedSha)) {
          serverVerifiedFiles.add(fp);
          ready.push(fp);
          continue;
        }
        // 2. Content-addressed / hash-bearing option text matching exact expectedSha prefix
        if (rTexts.some((t) => matchesUploadedOptionByHash(t, fn, meta))) {
          hashMatchedFiles.add(fp);
          ready.push(fp);
          continue;
        }
        // 3. File was ACTUALLY uploaded via DOM.setFileInputFiles during this command and now appears ready in gallery
        if (!isInitialScan && uploadOp && rTexts.some(matchesAnyName)) {
          ready.push(fp);
          continue;
        }
        // 4. Plain filename collision in gallery WITHOUT hash proof and WITHOUT real upload -> NEVER skip!
        if (rTexts.some((t) => matchesUploadedOptionText(t, fn, null))) {
          plainFilenameUnverified.add(fp);
        }
        missing.push(fp);
      } else {
        // Legacy caller without sha256 metadata: preserve RT-08 behavior for gallery status checks,
        // while flagging non-uploaded plain filename matches as unverified in uploadedAssets!
        if (rTexts.some((t) => matchesUploadedOptionText(t, fn, meta))) {
          if (!uploadOp) plainFilenameUnverified.add(fp);
          ready.push(fp);
        } else {
          missing.push(fp);
        }
      }
    }
    return { ready, failed, unknown, missing };
  };

  const trapFileInput = async () => {
    const [trapRes] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        for (const old of document.querySelectorAll('[data-1studio-caught="1"]')) {
          old.removeAttribute('data-1studio-caught');
          if (old.getAttribute('data-1studio-appended') === '1') old.remove();
        }
        const origClick = HTMLInputElement.prototype.click;
        let caught = false;
        let isMultiple = false;
        HTMLInputElement.prototype.click = function (...args) {
          if (this && this.type === 'file') {
            this.setAttribute('data-1studio-caught', '1');
            if (!this.isConnected) {
              this.setAttribute('data-1studio-appended', '1');
              this.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;';
              document.body.appendChild(this);
            }
            caught = true;
            isMultiple = !!this.multiple;
            return;
          }
          return origClick.apply(this, args);
        };
        try {
          const findUpBtn = () => [...document.querySelectorAll('button, [role="menuitem"], [role="button"]')].find(b => {
            const r = b.getBoundingClientRect();
            if (r.width < 12 || r.height < 12 || r.top < 150) return false;
            const t = ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim();
            return /Tải nội dung nghe nhìn lên|Upload media|Upload image|Tải lên/i.test(t) && !/Tệp tải lên/i.test(t);
          });
          let upBtn = findUpBtn();
          if (!upBtn) {
            const addBtn = [...document.querySelectorAll('button, [role="button"]')].find(b =>
              /Thêm thành phần|Add ingredient|Add frame|Add to prompt/i.test(b.getAttribute('aria-label') || '')
            );
            if (addBtn) { addBtn.click(); await sleep(700); upBtn = findUpBtn(); }
          }
          if (!upBtn) return { ok: false, error: 'no_upload_btn' };
          upBtn.click();
          await sleep(300);
          return { ok: caught, isMultiple };
        } finally {
          HTMLInputElement.prototype.click = origClick;
        }
      }
    });
    return trapRes && trapRes.result;
  };

  // Bước 1: Quét per-file đã READY trong tab "Tệp tải lên" (R346-02: chỉ skip nếu có bằng chứng sha256!)
  const initialSnap = await scanUploadsListbox();
  const initialClass = classifyFiles(uniqueFiles, initialSnap, { isInitialScan: true });
  const missingFiles = [...initialClass.missing, ...initialClass.failed];
  if (!missingFiles.length && !initialClass.unknown.length) {
    await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
    const receipts = buildUploadedAssets(initialClass.ready);
    const hasUnverifiedOnly = receipts.some((r) => r.status !== 'READY' || r.uploaded_bytes_verified === false);
    return {
      ok: !hasUnverifiedOnly,
      code: hasUnverifiedOnly ? 'BYTE_VERIFICATION_REQUIRED' : 'READY',
      uploaded: 0,
      skipped: initialClass.ready.length,
      total: uniqueFiles.length,
      ready: hasUnverifiedOnly ? [] : initialClass.ready,
      failed: [],
      unknown: [],
      missing: hasUnverifiedOnly ? initialClass.ready : [],
      remainingUploading: 0,
      uploadedAssets: receipts
    };
  }

  // Bước 2: Bẫy <input type="file"> — nếu multiple=true gửi cả lô, nếu single-file chạy TUẦN TỰ HẾT TẤT CẢ missingFiles (KHÔNG BAO GIỜ bỏ missingFiles.slice(1)!)
  const t0 = Date.now();
  let uploadedAttempts = 0;
  let singleFileMode = false;

  const resolveUploadPathForFile = (fp) => {
    const meta = resolveFileMeta(fp);
    if (meta && typeof meta.stagedFilePath === 'string' && meta.stagedFilePath.trim()) {
      return meta.stagedFilePath.trim();
    }
    return fp;
  };

  const recordRealUploadOp = (fp, uploadPath, inputMode) => {
    const meta = resolveFileMeta(fp);
    const expectedSha = resolveExpectedSha(meta);
    const origName = String(fp).split(/[\\/]/).pop() || '';
    const uploadName = String(uploadPath).split(/[\\/]/).pop() || origName;
    const isContentAddressed = isContentAddressedFilename(uploadName, expectedSha);
    const displayName = isContentAddressed
      ? uploadName
      : (expectedSha && uploadName === origName
        ? buildContentAddressedFilename(origName, expectedSha)
        : uploadName);
    plainFilenameUnverified.delete(fp);
    uploadedOpsByFile.set(fp, {
      upload_operation_id: makeUploadOpId(),
      observed_sha256: expectedSha,
      uploaded_bytes_verified: true,
      uploadPath,
      uploadedBasename: uploadName,
      isContentAddressed,
      displayName,
      inputMode,
      uploadedAt: new Date().toISOString()
    });
  };

  if (missingFiles.length > 0) {
    const firstTrap = await trapFileInput();
    if (!firstTrap || !firstTrap.ok) {
      return {
        ok: false,
        code: 'UPLOAD_TRAP_FAILED',
        error: 'preupload_trap_failed',
        trap: firstTrap,
        uploaded: 0,
        skipped: initialClass.ready.length,
        total: uniqueFiles.length,
        ready: initialClass.ready,
        failed: initialClass.failed,
        unknown: initialClass.unknown,
        missing: missingFiles,
        uploadedAssets: buildUploadedAssets(initialClass.ready, [...plainFilenameUnverified])
      };
    }

    const doc0 = await dbgCmd(tabId, 'DOM.getDocument', { depth: -1, pierce: true });
    const q0 = await dbgCmd(tabId, 'DOM.querySelector', { nodeId: doc0.root.nodeId, selector: '[data-1studio-caught="1"]' });
    if (!q0 || !q0.nodeId) {
      return {
        ok: false,
        code: 'UPLOAD_INPUT_NOT_FOUND',
        error: 'preupload_nodeId_0',
        uploaded: 0,
        skipped: initialClass.ready.length,
        total: uniqueFiles.length,
        ready: initialClass.ready,
        failed: initialClass.failed,
        unknown: initialClass.unknown,
        missing: missingFiles,
        uploadedAssets: buildUploadedAssets(initialClass.ready, [...plainFilenameUnverified])
      };
    }

    if (firstTrap.isMultiple) {
      const uploadPaths = missingFiles.map(resolveUploadPathForFile);
      await dbgCmd(tabId, 'DOM.setFileInputFiles', { nodeId: q0.nodeId, files: uploadPaths });
      for (let i = 0; i < missingFiles.length; i += 1) {
        recordRealUploadOp(missingFiles[i], uploadPaths[i], 'multi');
      }
      uploadedAttempts = missingFiles.length;
    } else {
      // Single-file <input> sequential upload for EVERY missing file (RT-08!)
      singleFileMode = true;
      const firstUploadPath = resolveUploadPathForFile(missingFiles[0]);
      await dbgCmd(tabId, 'DOM.setFileInputFiles', { nodeId: q0.nodeId, files: [firstUploadPath] });
      recordRealUploadOp(missingFiles[0], firstUploadPath, 'single');
      uploadedAttempts = 1;
      for (let i = 1; i < missingFiles.length; i += 1) {
        if (Date.now() - t0 >= timeoutMs) break;
        await sleep(1500);
        const nextTrap = await trapFileInput();
        if (!nextTrap || !nextTrap.ok) break;
        const docN = await dbgCmd(tabId, 'DOM.getDocument', { depth: -1, pierce: true });
        const qN = await dbgCmd(tabId, 'DOM.querySelector', { nodeId: docN.root.nodeId, selector: '[data-1studio-caught="1"]' });
        if (!qN || !qN.nodeId) break;
        const nextUploadPath = resolveUploadPathForFile(missingFiles[i]);
        await dbgCmd(tabId, 'DOM.setFileInputFiles', { nodeId: qN.nodeId, files: [nextUploadPath] });
        recordRealUploadOp(missingFiles[i], nextUploadPath, 'single');
        uploadedAttempts += 1;
      }
    }
  }

  // Bước 3: Bấm modal đồng ý nếu có + xác minh TỪNG FILE đã READY (KHÔNG tin mỗi totalOpts hay việc hết chữ uploading!)
  let lastClass = { ready: [], failed: [], unknown: missingFiles, missing: [] };
  let uploadingCount = missingFiles.length;
  while (Date.now() - t0 < timeoutMs) {
    await sleep(1500);
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const norm = s => (s || '').replace(/\s+/g, ' ').trim();
        const agree = [...document.querySelectorAll('button, [role="button"]')].find(b => {
          const r = b.getBoundingClientRect();
          return r.width >= 20 && r.height >= 16 && /^(Tôi đồng ý|I agree|Đồng ý|Agree)$/i.test(norm(b.innerText || ''));
        });
        if (agree) { agree.click(); return { clickedAgree: true }; }
        return { clickedAgree: false };
      }
    }).catch(() => [null]);

    const snap = await scanUploadsListbox();
    uploadingCount = (snap.uploadingTexts || []).length;
    lastClass = classifyFiles(uniqueFiles, snap, { isInitialScan: false });
    if (
      lastClass.ready.length === uniqueFiles.length &&
      lastClass.failed.length === 0 &&
      lastClass.unknown.length === 0 &&
      lastClass.missing.length === 0 &&
      uploadingCount === 0
    ) {
      break;
    }
  }

  await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});

  const allReady =
    lastClass.ready.length === uniqueFiles.length &&
    lastClass.failed.length === 0 &&
    lastClass.unknown.length === 0 &&
    lastClass.missing.length === 0 &&
    uploadingCount === 0;

  // V3.2 (F07 / RT-08 / F04 / R346-02): NEVER return ok:true if any file is failed, still uploading, unknown, or missing!
  return {
    ok: allReady,
    code: allReady ? 'READY' : 'UPLOAD_TIMEOUT',
    singleFileMode,
    uploaded: uploadedAttempts,
    skipped: initialClass.ready.length,
    total: uniqueFiles.length,
    ready: lastClass.ready,
    failed: lastClass.failed,
    unknown: lastClass.unknown,
    missing: lastClass.missing,
    remainingUploading: uploadingCount,
    elapsedSec: Math.round((Date.now() - t0) / 1000),
    uploadedAssets: buildUploadedAssets(lastClass.ready, [...plainFilenameUnverified])
  };
}

async function trustedFill(tabId, prompt, opts = {}) {
  return withUiLock(async () => {
    const mode = opts && opts.mode === 'image' ? 'image' : 'video';
    const aspectRatio = (opts && opts.aspectRatio) || '16:9';
    const refs = (opts && Array.isArray(opts.refs)) ? opts.refs.filter(Boolean) : [];
    const expectedProjectId = (opts && opts.expectedProjectId) ? String(opts.expectedProjectId).trim() : null;
    const accountId = (opts && opts.accountId) ? String(opts.accountId).trim() : 'default';

    // V3.1 (RT-09): Block excessive refs BEFORE touching the tab (NEVER silently slice(0,3)!)
    if (refs.length > MAX_PROVIDER_REFS) {
      return {
        submitted: false,
        code: 'UNSUPPORTED_REF_COUNT',
        error: `UNSUPPORTED_REF_COUNT: ${refs.length} refs exceed provider limit (${MAX_PROVIDER_REFS})`
      };
    }

    // V3.1 (RT-01): Verify active tab belongs to exact expectedProjectId BEFORE attaching refs!
    const preCheck = await verifyTabMatchesProject(tabId, expectedProjectId);
    if (!preCheck.ok) {
      return {
        submitted: false,
        code: 'PROJECT_CONTEXT_MISMATCH',
        error: `PROJECT_CONTEXT_MISMATCH before attach: expected ${expectedProjectId}, actual ${preCheck.actualProjectId || 'unknown'}`
      };
    }

    // Đưa cả cửa sổ Chrome và tab Flow ra tiền cảnh để focus + tọa độ viewport luôn chính xác
    try {
      const t = await chrome.tabs.get(tabId);
      if (t && t.windowId) {
        await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
      }
      await chrome.tabs.update(tabId, { active: true }).catch(() => {});
    } catch { /* ignore */ }
    await sleep(500);
    await dbgAttach(tabId); // throw nếu tab đang bị DevTools khác attach → caller fallback
    try {
      // Banner "đang debug" đẩy layout xuống → đợi ổn định rồi mới đo tọa độ
      await sleep(1200);

      let loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio, wantIngredients: refs.length > 0 });
      if (loc && loc.error === 'PAGE_CRASHED') {
        await chrome.tabs.reload(tabId);
        await sleep(8000);
        loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio, wantIngredients: refs.length > 0 });
      }
      if (!loc || !loc.ok) return { submitted: false, error: (loc && loc.error) || 'Không định vị được composer' };

      if (loc.clearRect) {
        await dbgClick(tabId, loc.clearRect.x, loc.clearRect.y);
        await sleep(500);
        loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio });
        if (!loc || !loc.ok) return { submitted: false, error: 'Mất composer sau khi bấm Xoá câu lệnh' };
      }

      // LUẬT AF-ERR-88 / ENG-ERR-89: Đính kèm ảnh Tài sản Tiền kỳ TRƯỚC khi gõ prompt!
      if (refs.length) {
        const attPre = await verifyTabMatchesProject(tabId, expectedProjectId);
        if (!attPre.ok) {
          return { submitted: false, code: 'PROJECT_CONTEXT_MISMATCH', error: `PROJECT_CONTEXT_MISMATCH at attach: expected ${expectedProjectId}, actual ${attPre.actualProjectId || 'unknown'}` };
        }
        const att = await attachFilesViaChooser(tabId, refs, {
          maxProviderRefs: MAX_PROVIDER_REFS,
          assetsMeta: (opts && Array.isArray(opts.assetsMeta)) ? opts.assetsMeta : [],
          requiredAssets: (opts && Array.isArray(opts.requiredAssets)) ? opts.requiredAssets : [],
          expectedMetaByFile: (opts && opts.expectedMetaByFile) || undefined,
          verifiedSha256Map: (opts && opts.verifiedSha256Map) || undefined
        });
        if (!att || !att.ok || att.errorCount > 0) {
          return {
            submitted: false,
            code: (att && att.code) || 'ATTACH_FAILED',
            error: 'Đính kèm ảnh tham chiếu thất bại (chặn rơi về T2V): ' + ((att && att.error) || 'errorCount=' + (att && att.errorCount))
          };
        }
        await sleep(400);
        loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio });
        if (!loc || !loc.ok) return { submitted: false, error: 'Mất composer sau khi đính kèm ảnh tham chiếu' };
      }

      await dbgClick(tabId, loc.rect.x, loc.rect.y);
      await sleep(300);
      let fc = await sendToContent(tabId, { action: 'focusCheck' });
      if (!fc || !fc.focused) {
        await dbgClick(tabId, loc.rect.x, loc.rect.y);
        await sleep(300);
        fc = await sendToContent(tabId, { action: 'focusCheck' });
        if (!fc || !fc.focused) return { submitted: false, error: 'Click vào composer nhưng focus không vào (tọa độ lệch?). Thử lại hoặc cài inputSelector.' };
      }

      const res = await sendToContent(tabId, { action: 'measureResidue' });
      const residue = (res && res.residue) || '';

      await dbgCmd(tabId, 'Input.insertText', { text: prompt });
      await sleep(600);

      const v = await sendToContent(tabId, { action: 'verifyComposer', prompt, residue });
      if (!v || !v.ok) return { submitted: false, error: (v && v.error) || 'Điền trusted nhưng composer không giữ giá trị — kiểm tra selector.' };

      // V3.1 (RT-01 & RT-02): Re-verify exact tab project URL & shared account hold RIGHT BEFORE clicking Generate!
      const preSubmitTab = await verifyTabMatchesProject(tabId, expectedProjectId);
      if (!preSubmitTab.ok) {
        return {
          submitted: false,
          code: 'PROJECT_CONTEXT_MISMATCH',
          error: `PROJECT_CONTEXT_MISMATCH right before submit: expected ${expectedProjectId}, actual ${preSubmitTab.actualProjectId || 'unknown'}`
        };
      }
      const holdNow = await checkAccountHold(accountId);
      if (holdNow) {
        return {
          submitted: false,
          code: 'ACCOUNT_HELD',
          error: `ACCOUNT_HELD (${holdNow.reason || holdNow.status}) for account ${accountId} — aborted before submit click`
        };
      }

      const btn = await sendToContent(tabId, { action: 'locateSubmit', prompt, residue });
      if (!btn || !btn.ok) return { submitted: false, error: (btn && btn.error) || 'Không thấy nút Generate' };

      // V3.1 (CRIT-03 #2 / F05): Pre-click SQLite journal hook (LEASED -> SUBMITTING right before clicking Generate!)
      // Fail-closed: if hook returns falsy or ok === false, abort BEFORE clicking Generate!
      if (typeof opts.beforeSubmitClick === 'function') {
        const journalRes = await opts.beforeSubmitClick();
        if (!journalRes || journalRes.ok === false) {
          return {
            submitted: false,
            blocked: !!(journalRes ? journalRes.blocked !== false : true),
            pause: !!(journalRes && journalRes.pause),
            code: (journalRes && journalRes.code) || 'BEGIN_SUBMIT_REJECTED',
            reason: (journalRes && (journalRes.reason || journalRes.error)) || 'Pre-click begin-submit rejected',
            error: (journalRes && journalRes.error) || 'Pre-click begin-submit rejected'
          };
        }
      }

      let clickedSubmit = false;
      try {
        clickedSubmit = true;
        await dbgClick(tabId, btn.rect.x, btn.rect.y);
        await sleep(1500);

        const st = await sendToContent(tabId, { action: 'composerStatus' }).catch(() => null);
        const attAfter = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
        const alertJoined = (attAfter && Array.isArray(attAfter.alerts)) ? attAfter.alerts.join(' | ') : '';
        if (/unusual activity|hoạt động bất thường|quota reached|hết tín dụng|daily limit/i.test(alertJoined)) {
          await reportAccountHoldToBridge(accountId, alertJoined.slice(0, 160), 3600);
          await handlers.stopQueue().catch(() => {});
          // V3.1 (MAJ-04 #3): Generate was already clicked -> postSubmitUnknown = true so item becomes 'unknown' (NEVER auto-retried!)
          return {
            submitted: false,
            postSubmitUnknown: true,
            code: 'ACCOUNT_HELD',
            error: 'CIRCUIT_BREAKER_TRIPPED: ' + alertJoined.slice(0, 140)
          };
        }
        const cleared = !st || !st.text || !st.text.includes(prompt.slice(0, 30).replace(/\s+/g, ' '));
        return { submitted: true, clickedSubmit: true, cleared };
      } catch (postClickErr) {
        // V3.1 (MAJ-04 #3): Any failure/disconnect AFTER Generate click -> postSubmitUnknown = true!
        return {
          submitted: false,
          postSubmitUnknown: clickedSubmit,
          code: 'SUBMISSION_UNKNOWN',
          error: 'SUBMISSION_UNKNOWN after submit click: ' + ((postClickErr && postClickErr.message) || String(postClickErr))
        };
      }
    } finally {
      await dbgDetach(tabId);
    }
  });
}

// ===== Vòng xử lý hàng đợi =====
// Chia 3 pha để KHÔNG giữ lock qua các bước chờ dài (mở tab ~35s, điền cảnh ~29s
// vì content.js poll input 15s + nút 8s + enabled 5s) — nhờ vậy Dừng/Xóa phản hồi
// ngay cả khi một cảnh đang bay:
//   Pha 1 (lock):   chọn cảnh pending kế tiếp, đánh dấu 'submitting' BỀN trong storage.
//   Pha 2 (KHÔNG lock): đảm bảo tab sống, gửi prompt cho content script.
//   Pha 3 (lock):   đọc bản mới nhất, merge kết quả, quyết định nối tiếp hay dừng.
// 'submitting' bền để: worker chết giữa pha 2 → lần hồi phục sau chuyển thành 'error'
// thay vì gửi lại mù quáng (cảnh có thể ĐÃ vào Flow → gửi lại là tốn credit ×2).

async function processNext(expectedEpoch) {
  if (inFlight) return; // chống 2 vòng song song trong cùng đời worker
  inFlight = true;
  try {
    // ---- Pha 1 (lock): chọn cảnh + đánh dấu submitting ----
    const picked = await withLock(async () => {
      const queue = await getQueue();
      if (!queue || !queue.running || queue.epoch !== expectedEpoch) return null;
      const batchId = queue.batchId || ('q' + queue.epoch);

      // Cảnh 'submitting' mồ côi (worker chết giữa lần gửi trước) → 'unknown' (RT-06: KHÔNG tự trả về pending!)
      const orphans = [];
      queue.items.forEach(i => {
        if (i.status === 'submitting') {
          i.status = 'unknown';
          i.error = 'SUBMISSION_UNKNOWN: Worker bị ngắt giữa lúc gửi — phải đối soát trên Flow trước khi quyết định gửi lại.';
          orphans.push({ label: i.label, prompt: i.prompt });
        }
      });

      const pos = queue.items.findIndex(i => i.status === 'pending');
      if (pos === -1) {
        queue.running = false;
        await chrome.alarms.clear(ALARM_NEXT);
        await chrome.alarms.clear(ALARM_WATCHDOG);
        await setQueue(queue);
        return { job: null, orphans, batchId };
      }
      queue.index = pos;
      const item = queue.items[pos];
      item.status = 'submitting';
      await setQueue(queue);
      return {
        job: {
          pos,
          item,
          tabId: queue.tabId,
          projectId: queue.projectId || null,
          providerProjectId: normalizeProviderProjectId(queue.providerProjectId),
          accountId: queue.accountId || 'default',
          batchId,
          durableMode: queue.durableMode,
          fromBridge: !!queue.fromBridge,
          mediaMode: queue.mediaMode || 'video',
          aspectRatio: queue.aspectRatio || '16:9'
        },
        orphans,
        batchId
      };
    });
    if (!picked) return;

    // Corpus: attempt mồ côi = kết quả THẬT không rõ (có thể đã lên Flow, tốn credit)
    // → ghi status 'interrupted' để ground-truth không thiếu attempt. NGOÀI lock.
    if (picked.orphans.length) {
      const acct = (await getSettings()).accountLabel || '';
      for (const o of picked.orphans) {
        await corpusEnqueue({
          event_id: `${picked.batchId}-${o.label}-${Date.now()}`,
          ts: new Date().toISOString(),
          type: 'generation',
          batch: picked.batchId,
          shot_label: o.label,
          prompt: o.prompt,
          status: 'interrupted',
          account: acct,
          provider: 'veo-flow',
          transport: 'extension'
        }).catch(e => console.warn('[Corpus] enqueue lỗi:', e.message));
      }
    }
    const job = picked.job;
    if (!job) return;

    // ---- Pha 2 (không lock): tab + điền ----
    const settings = await getSettings();
    // Với ảnh Tiền kỳ (Nano Banana 2.1): KHÔNG gắn prefix "ASSET_001:" vào prompt để cấm AI vẽ chữ rác lên ảnh (AF-ERR-12)!
    const text = (job.mediaMode === 'image')
      ? job.item.prompt
      : (settings.shotPrefix ? `${job.item.label}: ${job.item.prompt}` : job.item.prompt);

    let status = 'error';
    let error = null;
    let lastErrorCode = null;
    let newTabId = null;
    let heldPause = false;
    let leaseEpoch = null;
    let submitGrantId = null;
    let beginSubmitSent = false;
    const profileId = await getOrCreateProfileId();
    const jobId = (job.item && job.item.jobId) ? String(job.item.jobId) : null;
    const isDurableJob = Boolean(jobId || job.fromBridge || job.durableMode !== false);
    const targetProjectId = normalizeProviderProjectId(job.providerProjectId);

    const recordBridgeSubmitResult = async (outcome, extra = {}) => {
      if (!jobId || !beginSubmitSent || leaseEpoch == null) return;
      await callBridgeJobEndpoint('/jobs/submit-result', {
        job_id: jobId,
        lease_epoch: leaseEpoch,
        outcome,
        actor: profileId,
        ...extra
      }, settings);
    };

    try {
      // V3.1 (RT-02 / F06): Check shared account hold BEFORE opening tab or submitting!
      const activeHold = await checkAccountHold(job.accountId);
      if (activeHold) {
        heldPause = true;
        status = 'pending'; // Never clicked external provider; pause safely preserving item!
        lastErrorCode = 'ACCOUNT_HELD';
        error = `ACCOUNT_HELD (${activeHold.reason || activeHold.status}) until ${activeHold.expires_at || 'recovery_check'}`;
      } else {
        // V3.1.1 (CRIT-03 #2 / F05): Fail-closed SQLite job lease & submit-grant lifecycle for ANY durable job!
        // When bridge is unreachable or lease/grant is unconfirmed, pause immediately — NEVER submit to provider!
        let abortedByBridgeLifecycle = false;
        if (isDurableJob) {
          if (!jobId) {
            abortedByBridgeLifecycle = true;
            heldPause = true;
            status = 'paused';
            lastErrorCode = 'BRIDGE_UNREACHABLE';
            error = 'BRIDGE_UNREACHABLE: Durable queue item is missing jobId; fail-closed pause before submit';
            console.warn('[Claude→Flow] Fail-closed pause:', error);
          } else if (settings.bridgeEnabled === false) {
            abortedByBridgeLifecycle = true;
            heldPause = true;
            status = 'paused';
            lastErrorCode = 'BRIDGE_UNREACHABLE';
            error = `BRIDGE_UNREACHABLE: Bridge disabled in settings for durable job ${jobId}; fail-closed pause`;
            console.warn('[Claude→Flow] Fail-closed pause:', error);
          } else {
            const leaseRes = await callBridgeJobEndpoint('/jobs/claim-lease', {
              job_id: jobId,
              profile_id: profileId,
              worker_session_id: WORKER_SESSION_ID,
              lease_ttl_sec: 120
            }, settings);
            if (!leaseRes.reachable) {
              abortedByBridgeLifecycle = true;
              heldPause = true;
              status = 'paused';
              lastErrorCode = 'BRIDGE_UNREACHABLE';
              error = `BRIDGE_UNREACHABLE: Bridge unreachable on /jobs/claim-lease (${leaseRes.error || 'connection failed'})`;
              console.warn('[Claude→Flow] Fail-closed pause:', error);
            } else if (!leaseRes.ok) {
              abortedByBridgeLifecycle = true;
              const errCode = leaseRes.code || 'LEASE_DENIED';
              lastErrorCode = errCode;
              error = `${errCode}: ${(leaseRes.data && (leaseRes.data.message || leaseRes.data.error)) || 'claim-lease rejected'}`;
              if (errCode === 'ACCOUNT_HELD' || errCode === 'RATE_LIMITED' || leaseRes.status === 429) {
                heldPause = true;
                status = 'pending';
              } else if (errCode === 'STORAGE_UNAVAILABLE' || leaseRes.status >= 500) {
                heldPause = true;
                status = 'paused';
              } else {
                status = 'error';
              }
            } else {
              leaseEpoch = leaseRes.data && leaseRes.data.lease_epoch;
              if (leaseEpoch == null) {
                abortedByBridgeLifecycle = true;
                heldPause = true;
                status = 'paused';
                lastErrorCode = 'BRIDGE_UNREACHABLE';
                error = `BRIDGE_UNREACHABLE: Missing lease_epoch in /jobs/claim-lease response for job ${jobId}`;
                console.warn('[Claude→Flow] Fail-closed pause:', error);
              } else {
                const grantRes = await callBridgeJobEndpoint('/jobs/submit-grant', {
                  job_id: jobId,
                  profile_id: profileId,
                  lease_epoch: leaseEpoch,
                  project_id: job.projectId || undefined,
                  provider_project_id: targetProjectId || undefined,
                  grant_ttl_sec: 30
                }, settings);
                if (!grantRes.reachable) {
                  abortedByBridgeLifecycle = true;
                  heldPause = true;
                  status = 'paused';
                  lastErrorCode = 'BRIDGE_UNREACHABLE';
                  error = `BRIDGE_UNREACHABLE: Bridge unreachable on /jobs/submit-grant (${grantRes.error || 'connection failed'})`;
                  console.warn('[Claude→Flow] Fail-closed pause:', error);
                } else if (!grantRes.ok) {
                  abortedByBridgeLifecycle = true;
                  const errCode = grantRes.code || 'SUBMIT_GRANT_DENIED';
                  lastErrorCode = errCode;
                  error = `${errCode}: ${(grantRes.data && (grantRes.data.message || grantRes.data.error)) || 'submit-grant rejected'}`;
                  if (errCode === 'ACCOUNT_HELD' || errCode === 'RATE_LIMITED' || grantRes.status === 429) {
                    heldPause = true;
                    status = 'pending';
                  } else if (errCode === 'BUDGET_EXCEEDED' || grantRes.status === 402 || errCode === 'STORAGE_UNAVAILABLE' || grantRes.status >= 500) {
                    heldPause = true;
                    status = 'paused';
                  } else {
                    status = 'error';
                  }
                } else {
                  submitGrantId = (grantRes.data && (grantRes.data.submit_grant_id || grantRes.data.grant_id)) || null;
                  if (!submitGrantId) {
                    abortedByBridgeLifecycle = true;
                    heldPause = true;
                    status = 'paused';
                    lastErrorCode = 'BRIDGE_UNREACHABLE';
                    error = `BRIDGE_UNREACHABLE: Missing submit_grant_id in /jobs/submit-grant response for job ${jobId}`;
                    console.warn('[Claude→Flow] Fail-closed pause:', error);
                  }
                }
              }
            }
          }
        }

        if (!abortedByBridgeLifecycle) {
          let tabId = job.tabId;
          // V3.1 (RT-01 / F05 / CRIT-03 #1): Route ONLY by real providerProjectId (never 'default_project')
          if (!(await isTabAlive(tabId, targetProjectId))) {
            tabId = await findOrOpenFlowTab(targetProjectId);
            newTabId = tabId;
          }

          const performBeginSubmit = async () => {
            if (!isDurableJob) return { ok: true };
            if (!jobId || leaseEpoch == null || !submitGrantId) {
              return {
                ok: false,
                blocked: true,
                pause: true,
                code: 'BRIDGE_UNREACHABLE',
                reason: 'Missing confirmed lease_epoch or submit_grant_id before submit',
                error: 'BRIDGE_UNREACHABLE: Missing confirmed lease_epoch or submit_grant_id before submit'
              };
            }
            const attManifest = (Array.isArray(job.item.requiredAssets) && job.item.requiredAssets.length > 0)
              ? job.item.requiredAssets.map(a => ({
                  asset_id: a.asset_id,
                  asset_revision: a.asset_revision,
                  sha256: a.sha256
                }))
              : null;
            const begRes = await callBridgeJobEndpoint('/jobs/begin-submit', {
              job_id: jobId,
              profile_id: profileId,
              lease_epoch: leaseEpoch,
              submit_grant_id: submitGrantId,
              attachment_manifest: attManifest,
              max_provider_refs: MAX_PROVIDER_REFS
            }, settings);
            if (!begRes.reachable) {
              const reason = `Bridge unreachable on /jobs/begin-submit (${begRes.error || 'connection failed'})`;
              console.warn('[Claude→Flow] Fail-closed pause:', reason);
              return {
                ok: false,
                blocked: true,
                pause: true,
                code: 'BRIDGE_UNREACHABLE',
                reason,
                error: `BRIDGE_UNREACHABLE: ${reason}`
              };
            }
            if (!begRes.ok) {
              const errCode = begRes.code || 'BEGIN_SUBMIT_REJECTED';
              const reason = (begRes.data && (begRes.data.message || begRes.data.error)) || 'begin-submit rejected';
              const shouldPause =
                errCode === 'ACCOUNT_HELD' ||
                errCode === 'RATE_LIMITED' ||
                errCode === 'BUDGET_EXCEEDED' ||
                errCode === 'STORAGE_UNAVAILABLE' ||
                begRes.status === 429 ||
                begRes.status === 402 ||
                begRes.status >= 500;
              return {
                ok: false,
                blocked: true,
                pause: shouldPause,
                code: errCode,
                reason,
                error: `${errCode}: ${reason}`
              };
            }
            beginSubmitSent = true;
            return { ok: true };
          };

          let result;
          try {
            result = await trustedFill(tabId, text, {
              mode: job.mediaMode,
              aspectRatio: job.aspectRatio,
              refs: job.item.refs || [],
              assetsMeta: Array.isArray(job.item.requiredAssets) ? job.item.requiredAssets : [],
              requiredAssets: Array.isArray(job.item.requiredAssets) ? job.item.requiredAssets : [],
              expectedProjectId: targetProjectId,
              accountId: job.accountId,
              beforeSubmitClick: performBeginSubmit
            });
          } catch (e) {
            if (beginSubmitSent) {
              // Click phase already journaled — never fallback and double-submit!
              result = { submitted: false, postSubmitUnknown: true, code: 'SUBMISSION_UNKNOWN', error: 'SUBMISSION_UNKNOWN: ' + e.message };
            } else if (job.item.refs && job.item.refs.length) {
              throw new Error('trustedFill kèm ảnh tham chiếu thất bại (không fallback T2V): ' + e.message);
            } else {
              // V3.1 (MAJ-04 #3): Enforce BOTH project verification AND checkAccountHold BEFORE synthetic fallback!
              const preFallbackHold = await checkAccountHold(job.accountId);
              if (preFallbackHold) {
                heldPause = true;
                result = {
                  submitted: false,
                  code: 'ACCOUNT_HELD',
                  error: `ACCOUNT_HELD (${preFallbackHold.reason || preFallbackHold.status}) before fallback fillPrompt`
                };
              } else {
                const preFallbackTab = await verifyTabMatchesProject(tabId, targetProjectId);
                if (!preFallbackTab.ok) {
                  throw new Error(`PROJECT_CONTEXT_MISMATCH before fallback: expected ${targetProjectId}`);
                }
                const begFallback = await performBeginSubmit();
                if (!begFallback.ok) {
                  result = {
                    submitted: false,
                    blocked: !!begFallback.blocked,
                    pause: !!begFallback.pause,
                    code: begFallback.code,
                    reason: begFallback.reason,
                    error: begFallback.error
                  };
                } else {
                  console.warn('[Claude→Flow] trustedFill lỗi, fallback synthetic:', e.message);
                  try {
                    result = await withUiLock(() => sendToContent(tabId, { action: 'fillPrompt', prompt: text, label: job.item.label }));
                  } catch (fallbackErr) {
                    result = {
                      submitted: false,
                      postSubmitUnknown: true,
                      code: 'SUBMISSION_UNKNOWN',
                      error: 'SUBMISSION_UNKNOWN during fallback fillPrompt: ' + fallbackErr.message
                    };
                  }
                }
              }
            }
          }

          if (result && result.submitted) {
            status = 'sent';
            await recordBridgeSubmitResult('SUBMITTED', {
              evidence_ref: `ext://tab/${tabId}/shot/${job.item.label}`
            });
          } else if (result && result.postSubmitUnknown) {
            // V3.1 (MAJ-04 #3): Post-click uncertainty ALWAYS marks 'unknown' (NEVER 'error'!)
            status = 'unknown';
            lastErrorCode = result.code || 'SUBMISSION_UNKNOWN';
            error = result.error || 'SUBMISSION_UNKNOWN: Kết quả sau khi bấm Generate không xác định — cần đối soát trước khi gửi lại.';
            if (result.code === 'ACCOUNT_HELD') heldPause = true;
            await recordBridgeSubmitResult(
              result.code === 'ACCOUNT_HELD' ? 'PROVIDER_HOLD' : 'UNKNOWN',
              { error_code: lastErrorCode, error_message: error }
            );
          } else {
            error = (result && result.error) || 'Không gửi được';
            lastErrorCode = (result && result.code) || null;
            if (result && result.code === 'ACCOUNT_HELD') {
              heldPause = true;
              if (!beginSubmitSent) status = 'pending';
            } else if (result && (result.pause || result.code === 'BRIDGE_UNREACHABLE') && !beginSubmitSent) {
              heldPause = true;
              status = 'paused';
              lastErrorCode = result.code || 'BRIDGE_UNREACHABLE';
            }
            if (beginSubmitSent) {
              status = 'unknown';
              lastErrorCode = (result && result.code) || 'SUBMISSION_UNKNOWN';
              await recordBridgeSubmitResult('UNKNOWN', {
                error_code: lastErrorCode,
                error_message: error
              });
            }
          }
        }
      }
    } catch (e) {
      if (beginSubmitSent) {
        status = 'unknown';
        lastErrorCode = 'SUBMISSION_UNKNOWN';
        error = 'SUBMISSION_UNKNOWN: ' + e.message;
        await recordBridgeSubmitResult('UNKNOWN', { error_code: 'SUBMISSION_UNKNOWN', error_message: error });
      } else {
        error = 'Không kết nối được tab Flow: ' + e.message;
      }
    }

    // ---- Pha 3 (lock): merge kết quả vào bản MỚI NHẤT (Stop/Xóa có thể đã xảy ra) ----
    await withLock(async () => {
      const fresh = await getQueue();
      if (!fresh || fresh.epoch !== expectedEpoch) return; // đã Xóa / thay queue → bỏ kết quả
      const fi = fresh.items[job.pos];
      if (fi && fi.id === job.item.id && fi.status === 'submitting') {
        fi.status = status;
        if (lastErrorCode) fi.lastErrorCode = lastErrorCode; else delete fi.lastErrorCode;
        if (error) fi.error = error; else delete fi.error;
      }
      if (newTabId) fresh.tabId = newTabId;
      if (heldPause) {
        fresh.running = false;
        fresh.status = 'paused';
        fresh.pauseReason = lastErrorCode || error || 'PAUSED';
      }

      const hasPending = fresh.items.some(i => i.status === 'pending');
      if (fresh.running && hasPending) {
        fresh.status = 'running';
        delete fresh.pauseReason;
        const delayMin = Math.max(0.5, (fresh.delaySeconds || 90) / 60); // alarms tối thiểu 30s
        await chrome.alarms.create(ALARM_NEXT, { delayInMinutes: delayMin });
      } else {
        fresh.running = false; // xong hết, bị hold/pause, hoặc user đã Dừng giữa chừng (giữ nguyên kết quả)
        if (!heldPause && fresh.status !== 'paused') {
          fresh.status = hasPending ? 'paused' : 'idle';
        }
        await chrome.alarms.clear(ALARM_NEXT);
        await chrome.alarms.clear(ALARM_WATCHDOG);
      }
      await setQueue(fresh);
    });

    // Corpus: ghi lại THỰC TẾ đã gửi gì lên Flow — kể cả khi pha 3 bỏ kết quả vì
    // queue đã bị Xóa/thay (epoch lệch): cảnh vẫn ĐÃ bay đi thật, corpus ghi sự thật.
    // Gọi NGOÀI lock pha 3 (corpusEnqueue tự lock bên trong). Mỗi attempt 1 dòng —
    // retry là take mới, không đè dòng cũ (take ≠ test).
    await corpusEnqueue({
      event_id: `${job.batchId}-${job.item.label}-${Date.now()}`,
      ts: new Date().toISOString(),
      type: 'generation',
      batch: job.batchId,
      shot_label: job.item.label,
      prompt: text,
      status,
      ...(error ? { error } : {}),
      account: settings.accountLabel || '',
      provider: 'veo-flow',
      transport: 'extension'
    }).catch(e => console.warn('[Corpus] enqueue lỗi:', e.message));
  } finally {
    inFlight = false;
  }
}

// wakePending chặn TOCTOU: alarm nextScene đã tiêu nhưng processNext chưa kịp chạy
// (đang await getQueue) mà watchdog fire đúng lúc đó → không gọi chồng.
let wakePending = false;

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NEXT) {
    if (inFlight) return;
    wakePending = true; // set ĐỒNG BỘ trước mọi await
    getQueue()
      .then(q => { if (q && q.running) return processNext(q.epoch); })
      .finally(() => { wakePending = false; });
  } else if (alarm.name === ALARM_WATCHDOG) {
    watchdogCheck();
  } else if (alarm.name === ALARM_BRIDGE) {
    pullFromBridge(false).catch(() => { /* bridge chưa chạy — im lặng */ });
    corpusFlush().catch(() => { /* bridge chưa chạy — buffer giữ lại, lần sau flush tiếp */ });
  }
});

// Worker có thể đã chết giữa lúc alarm nextScene tiêu rồi mà alarm mới chưa kịp tạo
// → storage còn running:true nhưng không gì đánh thức nữa. Watchdog nối lại tại đây.
async function watchdogCheck() {
  const queue = await getQueue();
  if (!queue || !queue.running) {
    chrome.alarms.clear(ALARM_WATCHDOG);
    return;
  }
  // V3.1 (RT-02 / F06): Watchdog MUST respect shared account hold and pause queue instead of resuming!
  const activeHold = await checkAccountHold(queue.accountId);
  if (activeHold) {
    await handlers.stopQueue().catch(() => {});
    return;
  }
  const next = await chrome.alarms.get(ALARM_NEXT);
  if (!next && !inFlight && !wakePending) processNext(queue.epoch);
}

// Sau khi browser restart / extension update, chrome.alarms bị xóa sạch —
// nếu storage còn queue đang chạy thì dựng lại watchdog để nó tự nối.
// Đồng thời dựng alarm poll cầu nối Claude Desktop (handler tự kiểm bridgeEnabled).
async function reconcile() {
  const queue = await getQueue();
  if (queue && queue.running) {
    chrome.alarms.create(ALARM_WATCHDOG, { periodInMinutes: 1 });
  }
  chrome.alarms.create(ALARM_BRIDGE, { periodInMinutes: 0.5 });
}
chrome.runtime.onStartup.addListener(reconcile);
chrome.runtime.onInstalled.addListener(reconcile);

// ===== Cầu nối Claude Desktop (flow-bridge MCP, localhost) =====
// Claude Desktop gọi tool send_scenes_to_flow → flow-bridge giữ batch →
// extension poll /pending, import thành queue, POST /ack xác nhận.

let lastInspect = null;

async function reportCommandResultToBridge({
  commandId,
  status = 'SUCCEEDED',
  result = null,
  errorCode = null,
  errorMessage = null,
  evidenceRef = null
}) {
  if (!commandId) return;
  const settings = await getSettings();
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const profileId = await getOrCreateProfileId();
  const headers = await buildBridgeHeaders({ 'Content-Type': 'application/json' }, settings);
  await fetch(base + '/command-result', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      command_id: commandId,
      profile_id: profileId,
      status,
      result,
      error_code: errorCode,
      error_message: errorMessage,
      evidence_ref: evidenceRef
    })
  }).catch(() => {});
}

async function reportStateToBridge(queueOverride) {
  const settings = await getSettings();
  if (!settings.bridgeEnabled) return;
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const profileId = await getOrCreateProfileId();
  const queue = queueOverride !== undefined ? queueOverride : await getQueue();
  let flowTabs = [];
  try {
    const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
    flowTabs = tabs.filter(t => isFlowUrl(t.url)).map(t => ({
      id: t.id,
      url: t.url,
      projectId: extractFlowProjectIdFromUrl(t.url),
      active: !!t.active,
      status: t.status || ''
    }));
  } catch { /* ignore */ }
  let qSummary = null;
  if (queue && Array.isArray(queue.items)) {
    const counts = { total: queue.items.length, pending: 0, paused: 0, submitting: 0, sent: 0, error: 0, unknown: 0 };
    for (const it of queue.items) {
      if (it.status in counts) counts[it.status]++;
    }
    qSummary = {
      batchId: queue.batchId || ('q' + queue.epoch),
      projectId: queue.projectId || null,
      providerProjectId: queue.providerProjectId || null,
      accountId: queue.accountId || settings.accountLabel || 'default',
      running: !!queue.running,
      status: queue.status || (queue.running ? 'running' : 'idle'),
      pauseReason: queue.pauseReason || null,
      mediaMode: queue.mediaMode || 'video',
      aspectRatio: queue.aspectRatio || '16:9',
      delaySeconds: queue.delaySeconds,
      tabId: queue.tabId || null,
      counts,
      items: queue.items.map(i => ({ id: i.id, label: i.label, status: i.status, lastErrorCode: i.lastErrorCode || null, error: i.error || null }))
    };
  }
  const primaryTab = flowTabs.find(t => t.active) || flowTabs[0] || null;
  const accountId = (queue && queue.accountId) || (settings.accountLabel ? String(settings.accountLabel).trim() : 'default');
  const activeProjId = (queue && normalizeProviderProjectId(queue.providerProjectId)) || (primaryTab && primaryTab.projectId) || null;
  const version = chrome.runtime.getManifest().version;
  const jsonHeaders = await buildBridgeHeaders({ 'Content-Type': 'application/json' }, settings);

  // V3.1 (RT-10 / F08): Per-profile heartbeat persisted in SQLite `profiles` (NEVER overwrites other profiles!)
  await fetch(base + '/heartbeat', {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      profile_id: profileId,
      account_id: accountId,
      worker_session_id: WORKER_SESSION_ID,
      tab_id: (queue && queue.tabId) || (primaryTab && primaryTab.id) || null,
      project_id: (queue && queue.projectId) || activeProjId,
      provider_project_id: activeProjId,
      extension_version: version,
      flow_tabs: flowTabs,
      queue_summary: qSummary
    })
  }).catch(() => {});

  // Legacy /state mirror kept for backwards compatibility
  await fetch(base + '/state', {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      profileId,
      accountId,
      workerSessionId: WORKER_SESSION_ID,
      projectId: (queue && queue.projectId) || activeProjId,
      providerProjectId: activeProjId,
      version,
      updatedAt: new Date().toISOString(),
      flowTabs,
      queue: qSummary,
      lastInspect
    })
  }).catch(() => {});
}

async function pullFromBridge(manual) {
  const settings = await getSettings();
  if (!manual && !settings.bridgeEnabled) return { success: true, imported: false, reason: 'bridge tắt trong Options' };
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const profileId = await getOrCreateProfileId();

  const flowTabsHere = (await chrome.tabs.query({ url: FLOW_TAB_PATTERNS })).filter(t => isFlowUrl(t.url));
  const openProjectIds = [...new Set(flowTabsHere.map(t => extractFlowProjectIdFromUrl(t.url)).filter(Boolean))];
  const pendingUrl = `${base}/pending?profileId=${encodeURIComponent(profileId)}&projectIds=${encodeURIComponent(openProjectIds.join(','))}`;

  let batch;
  const authHeaders = await buildBridgeHeaders({}, settings);
  const authJsonHeaders = await buildBridgeHeaders({ 'Content-Type': 'application/json' }, settings);
  try {
    const res = await fetch(pendingUrl, { headers: authHeaders });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    batch = await res.json();
  } catch (e) {
    // Server chưa chạy là chuyện bình thường (Claude Desktop đang tắt) — chỉ báo khi bấm tay
    if (manual) throw new Error('Không kết nối được cầu nối (' + base + '). Claude Desktop có đang mở và đã cấu hình MCP flow-bridge chưa?');
    return { success: true, imported: false, reason: 'bridge chưa chạy' };
  }

  // Luôn báo trạng thái tab Flow + tiến độ hàng đợi về cầu nối
  reportStateToBridge().catch(() => {});

  const findExactProjectTab = (tabsList, targetProj) => {
    const cleanTarget = normalizeProviderProjectId(targetProj);
    if (cleanTarget) {
      return tabsList.find(t => extractFlowProjectIdFromUrl(t.url) === cleanTarget) || null;
    }
    return tabsList.find(t => isFlowUrl(t.url)) || null;
  };

  // Xử lý lệnh điều khiển từ xa từ 1STUDIO Agent
  if (batch && batch.command && batch.command.id && batch.command.action) {
    const cmd = batch.command;
    if (cmd.target_profile_id && String(cmd.target_profile_id) !== profileId) {
      return { success: true, imported: false, reason: 'skip_cmd_different_target_profile' };
    }
    // V3.1 (MAJ-04 #1): open_project, new_project & health_ping MUST NOT require an already-open target project tab!
    const needsTab = ['start', 'stop', 'retry_errors', 'clear', 'inspect_tab', 'reload_tab', 'harvest_videos', 'harvest_images', 'set_mode', 'test_attach', 'preupload_assets', 'submit_job', 'reconcile_job'].includes(cmd.action);
    const requiresExistingProjectTab = !['open_project', 'new_project', 'health_ping', 'reload'].includes(cmd.action);
    const tabsNow = needsTab ? flowTabsHere : [];
    const reqProj = normalizeProviderProjectId(cmd.target_project_id || (cmd.args && (cmd.args.providerProjectId || cmd.args.projectId))) || '';
    if (needsTab && tabsNow.length === 0) {
      return { success: true, imported: false, reason: 'skip_tab_cmd_no_flow_tab_in_this_profile' };
    }
    if (reqProj && requiresExistingProjectTab && !tabsNow.some(t => extractFlowProjectIdFromUrl(t.url) === reqProj)) {
      return { success: true, imported: false, reason: 'skip_tab_cmd_wrong_project_profile' };
    }
    try {
      await fetch(base + '/ack', {
        method: 'POST',
        headers: authJsonHeaders,
        body: JSON.stringify({ commandId: cmd.id, profileId })
      });
    } catch { /* ignore */ }

    // V3.1 (CRIT-03 #4): NEVER default cmdStatus = 'SUCCEEDED'! Fail-closed on unrecognized actions!
    let cmdStatus = 'FAILED';
    let cmdResult = null;
    let cmdErrCode = 'UNSUPPORTED_COMMAND_ACTION';
    let cmdErrMsg = `Unsupported command action: ${cmd.action}`;

    try {
      if (cmd.action === 'start') {
        cmdResult = await handlers.startQueue();
        cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
      } else if (cmd.action === 'stop') {
        cmdResult = await handlers.stopQueue();
        cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
      } else if (cmd.action === 'retry_errors') {
        cmdResult = await handlers.retryErrors();
        cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
      } else if (cmd.action === 'clear') {
        cmdResult = await handlers.clearQueue();
        cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
      } else if (cmd.action === 'health_ping') {
        cmdResult = {
          ok: true,
          action: 'health_ping',
          commandId: cmd.id,
          profileId,
          workerSessionId: WORKER_SESSION_ID,
          flowTabCount: flowTabsHere.length,
          openProjectIds,
          ts: new Date().toISOString()
        };
        cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
      } else if (cmd.action === 'submit_job') {
        const cmdAccountId = String(cmd.target_account_id || (cmd.args && (cmd.args.accountId || cmd.args.account_id)) || settings.accountLabel || 'default').trim() || 'default';
        const cmdJobId = (cmd.args && (cmd.args.jobId || cmd.args.job_id)) ? String(cmd.args.jobId || cmd.args.job_id).trim() : null;
        const activeHold = await checkAccountHold(cmdAccountId);
        if (activeHold) {
          cmdStatus = 'FAILED';
          cmdErrCode = 'ACCOUNT_HELD';
          cmdErrMsg = `ACCOUNT_HELD (${activeHold.reason || activeHold.status}) for account ${cmdAccountId}`;
          cmdResult = { submitted: false, blocked: true, code: 'ACCOUNT_HELD', hold: activeHold };
        } else if (!cmdJobId) {
          // V3.2 D03 (R346-01): ZERO non-durable bypass on remote submit_job!
          // Missing args.jobId MUST fail closed immediately with DURABLE_JOB_REQUIRED (0 provider clicks, NEVER invoke trustedFill).
          cmdStatus = 'FAILED';
          cmdErrCode = 'DURABLE_JOB_REQUIRED';
          cmdErrMsg = 'submit_job requires durable args.jobId (non-durable submit bypass is forbidden)';
          cmdResult = {
            submitted: false,
            blocked: true,
            code: 'DURABLE_JOB_REQUIRED',
            error: cmdErrMsg
          };
        } else {
          const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
          const ft = findExactProjectTab(tabs, reqProj);
          const promptText = cmd.args && typeof cmd.args.prompt === 'string' ? cmd.args.prompt.trim() : '';
          if (!ft || !promptText) {
            cmdStatus = 'FAILED';
            cmdErrCode = !ft ? 'PROJECT_CONTEXT_MISMATCH' : 'INVALID_COMMAND_ARGS';
            cmdErrMsg = !ft ? 'no_matching_flow_tab' : 'submit_job requires args.prompt';
          } else {
            // V3.2 D03 (R346-01 / MIN-04): Unconditionally enforce fail-closed durable lifecycle
            // (claim-lease -> submit-grant -> begin-submit -> submit-result) BEFORE invoking trustedFill,
            // regardless of any client durableMode flag!
            let cmdAborted = false;
            let cmdLeaseEpoch = null;
            let cmdGrantId = null;
            let cmdBeginSubmitSent = false;
            const cmdProjectId = (cmd.args && (cmd.args.internalProjectId || cmd.args.project_id || cmd.args.projectId)) || null;

            const leaseRes = await callBridgeJobEndpoint('/jobs/claim-lease', {
              job_id: cmdJobId,
              profile_id: profileId,
              worker_session_id: WORKER_SESSION_ID,
              lease_ttl_sec: 120
            }, settings);
            if (!leaseRes.reachable) {
              cmdAborted = true;
              cmdStatus = 'FAILED';
              cmdErrCode = 'BRIDGE_UNREACHABLE';
              cmdErrMsg = `BRIDGE_UNREACHABLE on /jobs/claim-lease: ${leaseRes.error || 'connection failed'}`;
              cmdResult = { submitted: false, blocked: true, pause: true, code: 'BRIDGE_UNREACHABLE', error: cmdErrMsg };
            } else if (!leaseRes.ok || leaseRes.data?.lease_epoch == null) {
              cmdAborted = true;
              cmdStatus = 'FAILED';
              cmdErrCode = leaseRes.code || 'LEASE_DENIED';
              cmdErrMsg = (leaseRes.data && (leaseRes.data.message || leaseRes.data.error)) || 'claim-lease rejected';
              cmdResult = { submitted: false, blocked: true, code: cmdErrCode, error: cmdErrMsg };
            } else {
              cmdLeaseEpoch = leaseRes.data.lease_epoch;
              const grantRes = await callBridgeJobEndpoint('/jobs/submit-grant', {
                job_id: cmdJobId,
                profile_id: profileId,
                lease_epoch: cmdLeaseEpoch,
                project_id: cmdProjectId || undefined,
                provider_project_id: reqProj || undefined,
                grant_ttl_sec: 30,
                ...(cmd.args && cmd.args.estimate_amount !== undefined ? { estimate_amount: cmd.args.estimate_amount } : {}),
                ...(cmd.args && cmd.args.currency ? { currency: cmd.args.currency } : {}),
                ...(cmd.args && cmd.args.budget_reservation_id ? { budget_reservation_id: cmd.args.budget_reservation_id } : {})
              }, settings);
              if (!grantRes.reachable) {
                cmdAborted = true;
                cmdStatus = 'FAILED';
                cmdErrCode = 'BRIDGE_UNREACHABLE';
                cmdErrMsg = `BRIDGE_UNREACHABLE on /jobs/submit-grant: ${grantRes.error || 'connection failed'}`;
                cmdResult = { submitted: false, blocked: true, pause: true, code: 'BRIDGE_UNREACHABLE', error: cmdErrMsg };
              } else if (!grantRes.ok || !(grantRes.data && (grantRes.data.submit_grant_id || grantRes.data.grant_id))) {
                cmdAborted = true;
                cmdStatus = 'FAILED';
                cmdErrCode = grantRes.code || 'SUBMIT_GRANT_DENIED';
                cmdErrMsg = (grantRes.data && (grantRes.data.message || grantRes.data.error)) || 'submit-grant rejected';
                cmdResult = { submitted: false, blocked: true, code: cmdErrCode, error: cmdErrMsg };
              } else {
                cmdGrantId = grantRes.data.submit_grant_id || grantRes.data.grant_id;
              }
            }

            if (!cmdAborted) {
              const performCmdBeginSubmit = async () => {
                // R346-01: NEVER bypass begin-submit on submit_job (even if durableMode: false was sent by caller)!
                if (!cmdJobId || cmdLeaseEpoch == null || !cmdGrantId) {
                  return {
                    ok: false,
                    blocked: true,
                    pause: true,
                    code: 'DURABLE_JOB_REQUIRED',
                    reason: 'Missing confirmed durable job_id, lease_epoch, or submit_grant_id for submit_job',
                    error: 'DURABLE_JOB_REQUIRED: Missing confirmed durable job_id, lease_epoch, or submit_grant_id for submit_job'
                  };
                }
                const attManifest = (cmd.args && Array.isArray(cmd.args.attachment_manifest))
                  ? cmd.args.attachment_manifest
                  : (cmd.args && Array.isArray(cmd.args.requiredAssets) && cmd.args.requiredAssets.length > 0)
                    ? cmd.args.requiredAssets.map(a => ({ asset_id: a.asset_id, asset_revision: a.asset_revision, sha256: a.sha256 }))
                    : null;
                const begRes = await callBridgeJobEndpoint('/jobs/begin-submit', {
                  job_id: cmdJobId,
                  profile_id: profileId,
                  lease_epoch: cmdLeaseEpoch,
                  submit_grant_id: cmdGrantId,
                  attachment_manifest: attManifest,
                  max_provider_refs: MAX_PROVIDER_REFS
                }, settings);
                if (!begRes.reachable) {
                  return {
                    ok: false,
                    blocked: true,
                    pause: true,
                    code: 'BRIDGE_UNREACHABLE',
                    reason: `Bridge unreachable on /jobs/begin-submit (${begRes.error || 'connection failed'})`,
                    error: `BRIDGE_UNREACHABLE: Bridge unreachable on /jobs/begin-submit (${begRes.error || 'connection failed'})`
                  };
                }
                if (!begRes.ok) {
                  const errCode = begRes.code || 'BEGIN_SUBMIT_REJECTED';
                  const msg = (begRes.data && (begRes.data.message || begRes.data.error)) || 'begin-submit rejected';
                  return { ok: false, blocked: true, code: errCode, reason: msg, error: `${errCode}: ${msg}` };
                }
                cmdBeginSubmitSent = true;
                return { ok: true };
              };

              const subRes = await trustedFill(ft.id, promptText, {
                mode: (cmd.args && cmd.args.mode) || 'video',
                aspectRatio: (cmd.args && cmd.args.aspectRatio) || '16:9',
                refs: (cmd.args && Array.isArray(cmd.args.refs)) ? cmd.args.refs : [],
                assetsMeta: (cmd.args && Array.isArray(cmd.args.assets)) ? cmd.args.assets : [],
                requiredAssets: (cmd.args && Array.isArray(cmd.args.requiredAssets)) ? cmd.args.requiredAssets : [],
                expectedMetaByFile: (cmd.args && cmd.args.expectedMetaByFile) || undefined,
                verifiedSha256Map: (cmd.args && cmd.args.verifiedSha256Map) || undefined,
                expectedProjectId: reqProj || null,
                accountId: cmdAccountId,
                beforeSubmitClick: performCmdBeginSubmit
              });
              cmdResult = subRes;
              if (subRes && subRes.submitted) {
                cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
                if (cmdBeginSubmitSent && cmdJobId && cmdLeaseEpoch != null) {
                  await callBridgeJobEndpoint('/jobs/submit-result', {
                    job_id: cmdJobId,
                    lease_epoch: cmdLeaseEpoch,
                    outcome: 'SUBMITTED',
                    evidence_ref: `ext://tab/${ft.id}/cmd/${cmd.id}`,
                    actor: profileId
                  }, settings);
                }
              } else if ((subRes && subRes.postSubmitUnknown) || cmdBeginSubmitSent) {
                cmdStatus = 'UNKNOWN';
                cmdErrCode = (subRes && subRes.code) || 'SUBMISSION_UNKNOWN';
                cmdErrMsg = (subRes && subRes.error) || 'SUBMISSION_UNKNOWN';
                if (cmdBeginSubmitSent && cmdJobId && cmdLeaseEpoch != null) {
                  await callBridgeJobEndpoint('/jobs/submit-result', {
                    job_id: cmdJobId,
                    lease_epoch: cmdLeaseEpoch,
                    outcome: cmdErrCode === 'ACCOUNT_HELD' ? 'PROVIDER_HOLD' : 'UNKNOWN',
                    error_code: cmdErrCode,
                    error_message: cmdErrMsg,
                    actor: profileId
                  }, settings);
                }
              } else {
                cmdStatus = 'FAILED';
                cmdErrCode = (subRes && subRes.code) || null;
                cmdErrMsg = (subRes && subRes.error) || 'submit_job failed';
              }
            }
          }
        }
      } else if (cmd.action === 'reconcile_job') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        if (!ft) {
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'no_matching_flow_tab_for_reconcile';
        } else {
          const mediaKind = (cmd.args && cmd.args.mode === 'image') ? 'image' : 'video';
          const scanAction = mediaKind === 'image' ? 'scanImages' : 'scanVideos';
          const scan = await sendToContent(ft.id, { action: scanAction, maxCards: Number((cmd.args && cmd.args.maxCards) || 12) }, 60000).catch(err => ({ error: err.message }));
          if (scan && scan.error) {
            cmdStatus = 'FAILED';
            cmdErrCode = null;
            cmdErrMsg = scan.error;
            cmdResult = { action: 'reconcile_job', tabUrl: ft.url, scan };
          } else {
            cmdResult = {
              action: 'reconcile_job',
              commandId: cmd.id,
              tabId: ft.id,
              tabUrl: ft.url,
              providerProjectId: extractFlowProjectIdFromUrl(ft.url),
              observedCount: mediaKind === 'image' ? ((scan && scan.images && scan.images.length) || 0) : ((scan && scan.videos && scan.videos.length) || 0),
              scan
            };
            cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
          }
        }
      } else if (cmd.action === 'reload_tab') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        if (ft) {
          await chrome.tabs.reload(ft.id);
          cmdResult = { reloaded: true, tabId: ft.id, url: ft.url };
          cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
        } else {
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'no_matching_flow_tab';
        }
      } else if (cmd.action === 'inspect_tab') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        if (ft) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
          } catch {}
          await sleep(500);
          const insp = await sendToContent(ft.id, { action: 'inspectDom' }).catch(err => ({ error: err.message }));
          lastInspect = { ...insp, commandId: cmd.id };
          cmdResult = lastInspect;
          if (insp && insp.error) { cmdStatus = 'FAILED'; cmdErrCode = null; cmdErrMsg = insp.error; }
          else { cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null; }
        } else {
          lastInspect = { error: 'no_flow_tab', commandId: cmd.id };
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'no_flow_tab';
        }
      } else if (cmd.action === 'open_project') {
        const targetUrl = (cmd.args && cmd.args.url) || (reqProj ? buildFlowProjectUrl(reqProj) : FLOW_URL);
        const freshTab = !!(cmd.args && cmd.args.freshTab);
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        let ft = findExactProjectTab(tabs, reqProj);
        if (!ft || freshTab) {
          const oldId = ft ? ft.id : null;
          const winId = ft ? ft.windowId : undefined;
          ft = await chrome.tabs.create({ url: targetUrl, active: true, ...(winId ? { windowId: winId } : {}) });
          if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
          await waitTabComplete(ft.id);
          await sleep(4500);
          if (freshTab && oldId && oldId !== ft.id) {
            await chrome.tabs.remove(oldId).catch(() => {});
          }
        } else {
          if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
          if (ft.url !== targetUrl) {
            await chrome.tabs.update(ft.id, { url: targetUrl, active: true });
            await waitTabComplete(ft.id);
            await sleep(4000);
          } else {
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
          }
        }
        const refreshed = await chrome.tabs.get(ft.id).catch(() => ft);
        lastInspect = { action: 'open_project', commandId: cmd.id, tabId: ft.id, url: refreshed.url || targetUrl };
        cmdResult = lastInspect;
        cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
      } else if (cmd.action === 'new_project') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        let ft = findExactProjectTab(tabs, reqProj) || tabs.find(t => isFlowUrl(t.url)) || null;
        if (!ft) {
          ft = await chrome.tabs.create({ url: 'https://flow.google.com/', active: true });
          await waitTabComplete(ft.id);
          await sleep(3000);
        }
        if (ft) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { url: 'https://flow.google.com/', active: true });
            await waitTabComplete(ft.id);
            await sleep(4500);
            const clk = await sendToContent(ft.id, { action: 'clickNewProject' }).catch(err => ({ ok: false, error: err.message }));
            let finalUrl = '';
            const t0 = Date.now();
            while (Date.now() - t0 < 15000) {
              await sleep(800);
              const tNow = await chrome.tabs.get(ft.id).catch(() => null);
              if (tNow && extractFlowProjectIdFromUrl(tNow.url)) {
                finalUrl = tNow.url;
                break;
              }
            }
            const newProjectId = extractFlowProjectIdFromUrl(finalUrl);
            lastInspect = { action: 'new_project', commandId: cmd.id, tabId: ft.id, clickResult: clk, url: finalUrl, newProjectId };
            cmdResult = lastInspect;
            if (!newProjectId) { cmdStatus = 'UNKNOWN'; cmdErrCode = null; cmdErrMsg = 'new_project_url_not_observed'; }
            else { cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null; }
          } catch (e) {
            lastInspect = { action: 'new_project', commandId: cmd.id, error: e.message };
            cmdStatus = 'FAILED';
            cmdErrCode = null;
            cmdErrMsg = e.message;
          }
        } else {
          lastInspect = { action: 'new_project', commandId: cmd.id, error: 'no_flow_tab' };
          cmdStatus = 'FAILED';
          cmdErrCode = null;
          cmdErrMsg = 'no_flow_tab';
        }
      } else if (cmd.action === 'test_attach') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        const files = (cmd.args && Array.isArray(cmd.args.files)) ? cmd.args.files : [];
        if (ft && files.length) {
          cmdResult = await withUiLock(async () => {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            await sleep(600);
            await dbgAttach(ft.id);
            try {
              await sleep(1000);
              const locRes = await sendToContent(ft.id, { action: 'locateComposer', mode: 'video', aspectRatio: '16:9', wantIngredients: true }).catch(() => null);
              await sleep(500);
              const attRes = await attachFilesViaChooser(ft.id, files, {
                maxProviderRefs: MAX_PROVIDER_REFS,
                assetsMeta: (cmd.args && Array.isArray(cmd.args.assets)) ? cmd.args.assets : [],
                requiredAssets: (cmd.args && Array.isArray(cmd.args.requiredAssets)) ? cmd.args.requiredAssets : [],
                expectedMetaByFile: (cmd.args && cmd.args.expectedMetaByFile) || undefined,
                verifiedSha256Map: (cmd.args && cmd.args.verifiedSha256Map) || undefined
              });
              lastInspect = { action: 'test_attach', commandId: cmd.id, tabUrl: ft.url, modeRes: locRes && locRes.modeRes, result: attRes };
              if (!attRes || !attRes.ok) {
                cmdStatus = 'FAILED';
                cmdErrCode = (attRes && attRes.code) || 'ATTACH_FAILED';
                cmdErrMsg = (attRes && attRes.error) || 'test_attach failed';
              } else {
                cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
              }
              return attRes;
            } finally {
              await dbgDetach(ft.id);
            }
          });
        } else {
          lastInspect = { action: 'test_attach', commandId: cmd.id, error: 'missing_flow_tab_or_files' };
          cmdStatus = 'FAILED';
          cmdErrCode = null;
          cmdErrMsg = 'missing_flow_tab_or_files';
        }
      } else if (cmd.action === 'preupload_assets') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        const files = (cmd.args && Array.isArray(cmd.args.files)) ? cmd.args.files : [];
        if (ft && files.length) {
          const preAccountId = String(
            cmd.target_account_id ||
              (cmd.args && (cmd.args.account_id || cmd.args.accountId)) ||
              settings.accountLabel ||
              'default'
          ).trim() || 'default';
          const preProviderProjectId = extractFlowProjectIdFromUrl(ft.url) || reqProj || null;
          const preOpts = {
            assetsMeta: (cmd.args && Array.isArray(cmd.args.assets)) ? cmd.args.assets : [],
            expectedMetaByFile: (cmd.args && cmd.args.expectedMetaByFile) || undefined,
            alreadyReadySha256s: (cmd.args && Array.isArray(cmd.args.alreadyReadySha256s)) ? cmd.args.alreadyReadySha256s : [],
            verifiedSha256Map: (cmd.args && cmd.args.verifiedSha256Map) || undefined,
            accountId: preAccountId,
            providerProjectId: preProviderProjectId,
            commandId: cmd.id
          };
          // V3.1 (RT-13 / F04): Serialize preupload_assets under withUiLock and emit structured uploadedAssets receipts!
          const preRes = await withUiLock(async () => {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            await sleep(500);
            await dbgAttach(ft.id);
            try {
              await sleep(900);
              return await preuploadAssetsBatch(ft.id, files, preOpts);
            } finally {
              await dbgDetach(ft.id);
            }
          });
          // F04: Proactively push verified upload receipts to bridge (idempotent with /command-result ingestion)
          if (preRes && Array.isArray(preRes.uploadedAssets) && preRes.uploadedAssets.length > 0) {
            await fetch(`${base}/assets/upload-receipt`, {
              method: 'POST',
              headers: authJsonHeaders,
              body: JSON.stringify({
                receipts: preRes.uploadedAssets,
                account_id: preAccountId,
                provider_project_id: preProviderProjectId,
                profile_id: profileId
              })
            }).catch(() => {});
          }
          lastInspect = { action: 'preupload_assets', commandId: cmd.id, tabUrl: ft.url, result: preRes };
          cmdResult = preRes;
          if (!preRes || !preRes.ok) {
            cmdStatus = 'FAILED';
            cmdErrCode = (preRes && preRes.code) || 'UPLOAD_TIMEOUT';
            cmdErrMsg = (preRes && preRes.error) || `preupload incomplete (missing=${(preRes && preRes.missing && preRes.missing.length) || 0}, unknown=${(preRes && preRes.unknown && preRes.unknown.length) || 0})`;
          } else {
            cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
          }
        } else {
          lastInspect = { action: 'preupload_assets', commandId: cmd.id, error: 'missing_flow_tab_or_files' };
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'missing_flow_tab_or_files';
        }
      } else if (cmd.action === 'harvest_videos') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        if (ft) {
          await withUiLock(async () => {
            try {
              if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
              await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            } catch {}
            await sleep(800);
            const excludeSet = new Set((cmd.args && Array.isArray(cmd.args.excludeSrcs)) ? cmd.args.excludeSrcs : []);
            const maxCards = Number((cmd.args && cmd.args.maxCards) || 8);
            const scan = await sendToContent(ft.id, { action: 'scanVideos', maxCards }, 90000).catch(err => ({ error: err.message }));
            if (scan && Array.isArray(scan.videos)) {
              const targetVideos = excludeSet.size ? scan.videos.filter(v => !excludeSet.has(v.src)) : scan.videos;
              const saved = [];
              const errors = [];
              const capturedMedia = new Map();
              const capturedSigned = [];
              const onDbgEvent = (source, method, params) => {
                if (source.tabId !== ft.id) return;
                if (method === 'Network.requestWillBeSent' && params && params.redirectResponse && params.request) {
                  const fromUrl = params.redirectResponse.url;
                  const toUrl = params.request.url;
                  if (fromUrl && toUrl) {
                    capturedMedia.set(fromUrl, { finalUrl: toUrl, status: params.redirectResponse.status });
                    capturedSigned.push({ from: fromUrl.slice(0, 70), to: toUrl });
                  }
                } else if (method === 'Network.responseReceived' && params && params.response) {
                  const ct = (params.response.mimeType || '').toLowerCase();
                  const ru = params.response.url || '';
                  if (ct.includes('video') || ru.includes('storage.googleapis.com')) {
                    capturedSigned.push({ mime: ct, to: ru });
                  }
                }
              };
              let attached = false;
              try {
                await dbgAttach(ft.id);
                attached = true;
                chrome.debugger.onEvent.addListener(onDbgEvent);
                await dbgCmd(ft.id, 'Network.enable', {});
                if (targetVideos.length) {
                  await sendToContent(ft.id, { action: 'probeMediaRedirects', urls: targetVideos.map(v => v.src) }, 60000).catch(() => {});
                  await sleep(1400);
                }
              } catch (dbgErr) {
                errors.push({ filename: '_debugger', error: dbgErr.message });
              } finally {
                chrome.debugger.onEvent.removeListener(onDbgEvent);
                if (attached) await dbgDetach(ft.id);
              }
              for (let idx = 0; idx < targetVideos.length; idx++) {
                const v = targetVideos[idx];
                const fname = `RAW_${String(idx + 1).padStart(3, '0')}.mp4`;
                const mapped = capturedMedia.get(v.src);
                const dlUrl = (mapped && mapped.finalUrl) || v.src;
                try {
                  const up = await fetch(`${base}/download-url`, {
                    method: 'POST',
                    headers: authJsonHeaders,
                    body: JSON.stringify({
                      url: dlUrl,
                      filename: fname,
                      saveDir: (cmd.args && cmd.args.saveDir) || undefined,
                      referer: 'https://flow.google.com/'
                    })
                  });
                  const uj = await up.json();
                  if (!up.ok) throw new Error(uj.error || 'download-url lỗi');
                  saved.push({ filename: uj.filename, bytes: uj.bytes, contentType: uj.contentType, src: v.src, shot: v.shot || null });
                } catch (err) {
                  errors.push({ filename: fname, error: err.message, src: v.src, mapped: !!(mapped && mapped.finalUrl), dlPreview: dlUrl.slice(0, 90) });
                }
              }
              lastInspect = {
                action: 'harvest_videos',
                commandId: cmd.id,
                tabUrl: ft.url,
                totalFound: scan.videos.length,
                newFound: targetVideos.length,
                allSrcs: scan.videos.map(v => v.src),
                capturedRedirects: capturedMedia.size,
                saved,
                errors,
                capturedSample: capturedSigned.slice(0, 6).map(x => ({ mime: x.mime || '', to: (x.to || '').slice(0, 110) })),
                debug: scan.debug || null
              };
              cmdResult = lastInspect;
              cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
            } else {
              lastInspect = { action: 'harvest_videos', commandId: cmd.id, tabUrl: ft.url, scan };
              cmdResult = lastInspect;
              if (scan && scan.error) { cmdStatus = 'FAILED'; cmdErrCode = null; cmdErrMsg = scan.error; }
              else { cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null; }
            }
          });
        } else {
          lastInspect = { action: 'harvest_videos', error: 'no_flow_tab' };
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'no_flow_tab';
        }
      } else if (cmd.action === 'set_mode') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        if (ft) {
          cmdResult = await withUiLock(async () => {
            try {
              if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
              await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            } catch {}
            await sleep(500);
            const r = await sendToContent(ft.id, {
              action: 'setComposerMode',
              mode: (cmd.args && cmd.args.mode) || 'video',
              aspectRatio: (cmd.args && cmd.args.aspectRatio) || '16:9'
            }).catch(err => ({ error: err.message }));
            lastInspect = { ...r, commandId: cmd.id };
            if (r && r.error) { cmdStatus = 'FAILED'; cmdErrCode = null; cmdErrMsg = r.error; }
            else { cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null; }
            return lastInspect;
          });
        } else {
          lastInspect = { action: 'set_mode', error: 'no_flow_tab' };
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'no_flow_tab';
        }
      } else if (cmd.action === 'harvest_images') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = findExactProjectTab(tabs, reqProj);
        if (ft) {
          await withUiLock(async () => {
            try {
              if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
              await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            } catch {}
            await sleep(800);
            const scan = await sendToContent(ft.id, { action: 'scanImages' }, 60000).catch(err => ({ error: err.message }));
            if (scan && Array.isArray(scan.images)) {
              const saved = [];
              const errors = [];
              const capturedMedia = new Map();
              const onDbgEvent = (source, method, params) => {
                if (source.tabId !== ft.id) return;
                if (method === 'Network.requestWillBeSent' && params && params.redirectResponse && params.request) {
                  const fromUrl = params.redirectResponse.url;
                  const toUrl = params.request.url;
                  if (fromUrl && toUrl) capturedMedia.set(fromUrl, { finalUrl: toUrl });
                }
              };
              let attached = false;
              try {
                await dbgAttach(ft.id);
                attached = true;
                chrome.debugger.onEvent.addListener(onDbgEvent);
                await dbgCmd(ft.id, 'Network.enable', {});
                await sendToContent(ft.id, { action: 'probeMediaRedirects', urls: scan.images.map(im => im.src) }, 45000).catch(() => {});
                await sleep(1000);
              } catch (dbgErr) {
                errors.push({ filename: '_debugger', error: dbgErr.message });
              } finally {
                chrome.debugger.onEvent.removeListener(onDbgEvent);
                if (attached) await dbgDetach(ft.id);
              }
              for (let idx = 0; idx < scan.images.length; idx++) {
                const im = scan.images[idx];
                const fname = im.filename || `ASSET_IMG_${String(idx + 1).padStart(3, '0')}.png`;
                const mapped = capturedMedia.get(im.src);
                const dlUrl = (mapped && mapped.finalUrl) || im.src;
                try {
                  const up = await fetch(`${base}/download-url`, {
                    method: 'POST',
                    headers: authJsonHeaders,
                    body: JSON.stringify({
                      url: dlUrl,
                      filename: fname,
                      mediaKind: 'image',
                      saveDir: (cmd.args && cmd.args.saveDir) || undefined,
                      referer: 'https://flow.google.com/'
                    })
                  });
                  const uj = await up.json();
                  if (!up.ok) throw new Error(uj.error || 'download-url lỗi');
                  saved.push({ filename: uj.filename, bytes: uj.bytes, w: im.w, h: im.h });
                } catch (err) {
                  errors.push({ filename: fname, error: err.message });
                }
              }
              lastInspect = { action: 'harvest_images', commandId: cmd.id, tabUrl: ft.url, totalFound: scan.images.length, saved, errors };
              cmdResult = lastInspect;
              cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null;
            } else {
              lastInspect = { action: 'harvest_images', commandId: cmd.id, tabUrl: ft.url, scan };
              cmdResult = lastInspect;
              if (scan && scan.error) { cmdStatus = 'FAILED'; cmdErrCode = null; cmdErrMsg = scan.error; }
              else { cmdStatus = 'SUCCEEDED'; cmdErrCode = null; cmdErrMsg = null; }
            }
          });
        } else {
          lastInspect = { action: 'harvest_images', error: 'no_flow_tab' };
          cmdStatus = 'FAILED';
          cmdErrCode = 'PROJECT_CONTEXT_MISMATCH';
          cmdErrMsg = 'no_flow_tab';
        }
      } else if (cmd.action === 'reload') {
        cmdResult = { reloading: true };
        await reportCommandResultToBridge({ commandId: cmd.id, status: 'SUCCEEDED', result: cmdResult });
        setTimeout(() => chrome.runtime.reload(), 200);
        return { success: true, imported: false, reason: 'reloading' };
      } else {
        cmdStatus = 'FAILED';
        cmdErrCode = 'UNSUPPORTED_COMMAND_ACTION';
        cmdErrMsg = `Unsupported command action: ${cmd.action}`;
      }
    } catch (e) {
      console.warn('[Bridge] command lỗi:', cmd.action, e.message);
      cmdStatus = 'FAILED';
      cmdErrCode = null;
      cmdErrMsg = e.message;
    }
    await reportCommandResultToBridge({
      commandId: cmd.id,
      status: cmdStatus,
      result: cmdResult,
      errorCode: cmdErrCode,
      errorMessage: cmdErrMsg
    });
    reportStateToBridge().catch(() => {});
  }

  // V3.1 (RT-01 / F05): Chọn đúng batch dành riêng cho projectId khớp CHÍNH XÁC bằng extractFlowProjectIdFromUrl!
  let matchedBatch = null;
  if (batch && batch.batchesByProject && typeof batch.batchesByProject === 'object') {
    for (const [pid, projBatch] of Object.entries(batch.batchesByProject)) {
      if (flowTabsHere.some(t => extractFlowProjectIdFromUrl(t.url) === String(pid).trim())) {
        matchedBatch = projBatch;
        break;
      }
    }
  }
  if (!matchedBatch && batch && !batch.empty && Array.isArray(batch.prompts) && batch.prompts.length) {
    matchedBatch = batch;
  }
  if (!matchedBatch || !Array.isArray(matchedBatch.prompts) || !matchedBatch.prompts.length) {
    return { success: true, imported: false, reason: 'chưa có kịch bản chờ' };
  }
  batch = matchedBatch;

  // CRIT-03 #1: Route Flow tabs ONLY by explicit providerProjectId (NEVER fallback to internal 'default_project'!)
  const targetBatchProj = normalizeProviderProjectId(
    batch.providerProjectId !== undefined ? batch.providerProjectId : batch.projectId
  ) || '';
  if (!manual) {
    if (flowTabsHere.length === 0) {
      return { success: true, imported: false, reason: 'skip_batch_no_flow_tab_in_this_profile' };
    }
    if (targetBatchProj && !flowTabsHere.some(t => extractFlowProjectIdFromUrl(t.url) === targetBatchProj)) {
      return { success: true, imported: false, reason: 'skip_batch_wrong_project_profile' };
    }
  }

  const existing = await getQueue();
  if (existing && existing.running) {
    return { success: true, imported: false, reason: 'queue đang chạy — kịch bản chờ ở bridge' };
  }

  // V3.1 (F05 / CRIT-03): Persist projectId, providerProjectId (normalized), jobIds, requiredAssetsByShot, accountId, idempotencyKey & batchId on queue!
  const queue = await withLock(() => replaceQueue(batch.prompts, batch.delaySeconds, {
    fromBridge: true,
    durableMode: true,
    mode: batch.mode,
    aspectRatio: batch.aspectRatio,
    labelPrefix: batch.labelPrefix,
    labels: batch.labels,
    referenceImages: batch.referenceImages,
    jobIds: batch.jobIds || null,
    requiredAssetsByShot: batch.requiredAssetsByShot || null,
    projectId: batch.internalProjectId || batch.projectId || null,
    providerProjectId: targetBatchProj || null,
    accountId: batch.accountId || null,
    idempotencyKey: batch.idempotencyKey || null,
    batchId: batch.batchId || batch.id || null
  }));
  try {
    await fetch(base + '/ack', {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ id: batch.id, profileId })
    });
  } catch { /* ack fail → batch còn ở bridge */ }

  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#10a37f' });
    await chrome.action.setBadgeText({ text: String(queue.items.length) });
  } catch { /* không sao */ }

  if (batch.autoStart) {
    const hold = await checkAccountHold(queue.accountId);
    if (hold) {
      console.warn('[Bridge] autoStart blocked by ACCOUNT_HELD:', hold.reason || hold.status);
    } else {
      try { await handlers.startQueue(); } catch (e) { console.warn('[Bridge] autoStart lỗi:', e.message); }
    }
  }
  return { success: true, imported: true, count: queue.items.length, autoStarted: !!batch.autoStart, queue };
}

// ===== Corpus (FilmOS TASK-001) =====
// Ghi ground-truth {prompt gửi thật, kết quả, verdict người} thành JSONL — nuôi
// scorer/router/DSL-honored của FilmOS. Extension không ghi file được → đệm sự kiện
// BỀN trong chrome.storage.local, flush sang bridge (POST /corpus) theo alarm 30s
// sẵn có. At-least-once: chỉ xóa khỏi buffer sau khi bridge trả 200; bridge tự
// dedupe theo event_id nên flush lặp (mất response) không sinh dòng trùng.
// LƯU Ý lock: corpusEnqueue/corpusFlush tự withLock bên trong — KHÔNG được gọi
// từ trong một withLock khác (deadlock chuỗi mutex).

const CORPUS_BUFFER_MAX = 500;

async function corpusEnqueue(event) {
  await withLock(async () => {
    const { corpusBuffer } = await chrome.storage.local.get('corpusBuffer');
    const buf = corpusBuffer || [];
    buf.push(event);
    if (buf.length > CORPUS_BUFFER_MAX) {
      console.warn(`[Corpus] Buffer đầy (${buf.length}) — bỏ ${buf.length - CORPUS_BUFFER_MAX} sự kiện cũ nhất. Bridge (Claude Desktop) có đang chạy không?`);
      buf.splice(0, buf.length - CORPUS_BUFFER_MAX);
    }
    await chrome.storage.local.set({ corpusBuffer: buf });
  });
  corpusFlush().catch(() => { /* bridge chưa chạy — alarm bridgePoll sẽ flush lại */ });
}

async function corpusFlush() {
  const { corpusBuffer } = await chrome.storage.local.get('corpusBuffer');
  const buf = corpusBuffer || [];
  if (!buf.length) return { flushed: 0 };

  const settings = await getSettings();
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const headers = await buildBridgeHeaders({ 'Content-Type': 'application/json' }, settings);
  const res = await fetch(base + '/corpus', {
    method: 'POST',
    headers,
    body: JSON.stringify({ events: buf })
  });
  if (!res.ok) throw new Error('bridge /corpus HTTP ' + res.status);

  // Chỉ xóa đúng những event đã gửi — event mới enqueue TRONG LÚC fetch bay vẫn ở lại
  const sent = new Set(buf.map(e => e.event_id));
  await withLock(async () => {
    const { corpusBuffer: cur } = await chrome.storage.local.get('corpusBuffer');
    const remain = (cur || []).filter(e => !sent.has(e.event_id));
    await chrome.storage.local.set({ corpusBuffer: remain });
  });
  return { flushed: sent.size };
}

// ===== Message router =====

const handlers = {
  // Chế độ B: sinh prompt bằng API rồi dựng hàng đợi
  async generatePrompts(request) {
    const prompts = await generateScenePrompts(request.idea, request.sceneCount, request.style);
    const queue = await withLock(() => replaceQueue(prompts, request.delaySeconds));
    return { success: true, queue };
  },

  // Chế độ A: popup đã parse danh sách prompt (dán tay từ Claude Desktop) → dựng hàng đợi
  async setQueue(request) {
    const queue = await withLock(() => replaceQueue(request.prompts, request.delaySeconds));
    return { success: true, queue };
  },

  async startQueue() {
    // V3.1 (RT-02 / F06): Check shared account hold BEFORE starting queue from popup/bridge/autostart!
    const preQ = await getQueue();
    if (!preQ || !preQ.items.length) throw new Error('Chưa có hàng đợi. Sinh hoặc dán prompt trước.');
    const activeHold = await checkAccountHold(preQ.accountId);
    if (activeHold) {
      throw new Error(`ACCOUNT_HELD (${activeHold.reason || activeHold.status}) cho tài khoản "${preQ.accountId || 'default'}" đến ${activeHold.expires_at || 'recovery_check'} — chặn startQueue.`);
    }

    // Đoạn kiểm tra + đặt running:true nằm trong lock để double-click "Chạy"
    // không tạo 2 vòng processNext song song (gửi trùng cảnh = tốn credit x2).
    const { epoch, targetProjectId } = await withLock(async () => {
      const queue = await getQueue();
      if (!queue || !queue.items.length) throw new Error('Chưa có hàng đợi. Sinh hoặc dán prompt trước.');
      if (queue.running) throw new Error('Hàng đợi đang chạy rồi.');
      if (!queue.items.some(i => i.status === 'pending' || i.status === 'paused')) {
        throw new Error('Không còn cảnh nào chờ gửi. Bấm 🔁 Thử lại lỗi hoặc 🗑 Xóa để tạo đợt mới.');
      }
      // Resume pre-click paused items (e.g. after temporary BRIDGE_UNREACHABLE) — NEVER touch 'unknown'!
      queue.items.forEach(i => {
        if (i.status === 'paused') {
          i.status = 'pending';
          delete i.lastErrorCode;
          delete i.error;
        }
      });
      if (!queue.batchId) queue.batchId = 'q' + queue.epoch;
      await chrome.alarms.clear(ALARM_NEXT);
      await chrome.alarms.create(ALARM_WATCHDOG, { periodInMinutes: 1 });
      queue.running = true;
      queue.status = 'running';
      delete queue.pauseReason;
      queue.epoch = Date.now();
      await setQueue(queue);
      return {
        epoch: queue.epoch,
        targetProjectId: normalizeProviderProjectId(queue.providerProjectId)
      };
    });

    // V3.1 (RT-01 / F05): Mở/tìm CHÍNH XÁC tab project đích (NEVER pick arbitrary first Flow tab when targetProjectId is set!)
    const tabId = await findOrOpenFlowTab(targetProjectId);

    const stillRunning = await withLock(async () => {
      const queue = await getQueue();
      if (!queue || queue.epoch !== epoch || !queue.running) return false;
      queue.tabId = tabId;
      await setQueue(queue);
      return true;
    });

    if (stillRunning) processNext(epoch);
    try { await chrome.action.setBadgeText({ text: '' }); } catch { /* không sao */ }
    return { success: true, tabId, targetProjectId };
  },

  // Popup bấm 📥 hoặc lúc mở: kéo kịch bản từ cầu nối Claude Desktop ngay lập tức
  async bridgePull() {
    return pullFromBridge(true);
  },

  // Corpus (FilmOS TASK-001): người đánh verdict đạt/hỏng cho cảnh ĐÃ GỬI.
  // Đánh lại được (đổi ý sau khi xem video) — mỗi lần 1 dòng corpus mới,
  // downstream lấy dòng verdict mới nhất theo ts.
  // Thứ tự 3 pha: validate → GHI CORPUS TRƯỚC → cập nhật badge UI sau. Ground-truth
  // ưu tiên hơn UI: mất badge thì người dùng đánh lại được, mất dòng corpus thì
  // không ai biết mà đánh lại. (corpusEnqueue tự lock — không được gọi trong lock.)
  async setVerdict(request) {
    const verdict = request.verdict === 'fail' ? 'fail' : 'pass';
    const reason = request.reason ? String(request.reason).slice(0, 500) : '';
    const info = await withLock(async () => {
      const q = await getQueue();
      if (!q) throw new Error('Chưa có hàng đợi.');
      const fi = q.items.find(i => i.id === request.itemId);
      if (!fi) throw new Error('Không thấy cảnh này trong hàng đợi.');
      if (fi.status !== 'sent') throw new Error('Chỉ đánh giá được cảnh đã gửi thành công (✅).');
      return { label: fi.label, prompt: fi.prompt, batchId: q.batchId || ('q' + q.epoch) };
    });
    await corpusEnqueue({
      event_id: `${info.batchId}-${info.label}-verdict-${Date.now()}`,
      ts: new Date().toISOString(),
      type: 'verdict',
      batch: info.batchId,
      shot_label: info.label,
      prompt: info.prompt,
      verdict,
      ...(reason ? { verdict_reason: reason } : {}),
      account: (await getSettings()).accountLabel || ''
    });
    const queue = await withLock(async () => {
      const q = await getQueue();
      if (!q) return null; // queue vừa bị Xóa — dòng corpus vẫn đúng với cái người dùng đã thấy
      if ((q.batchId || ('q' + q.epoch)) !== info.batchId) return q; // queue đã bị thay bằng đợt khác
      const fi = q.items.find(i => i.id === request.itemId);
      if (fi && fi.status === 'sent') {
        fi.verdict = verdict;
        if (reason) fi.verdictReason = reason; else delete fi.verdictReason;
        await setQueue(q);
      }
      return q;
    });
    return { success: true, queue };
  },

  async stopQueue() {
    // Alarm clear nằm TRONG lock: nếu để ngoài, một lần "Dừng rồi Chạy lại nhanh"
    // có thể bị clear-trễ của lần Dừng đè lên watchdog-create của lần Chạy mới.
    await withLock(async () => {
      await chrome.alarms.clear(ALARM_NEXT);
      await chrome.alarms.clear(ALARM_WATCHDOG);
      const queue = await getQueue();
      if (queue) {
        queue.running = false; // KHÔNG đổi epoch: cảnh đang bay vẫn được ghi kết quả, chỉ không nối tiếp
        await setQueue(queue);
      }
    });
    return { success: true };
  },

  // Đặt lại các cảnh lỗi pre-submit về 'pending' để chạy lại.
  // V3.1 (RT-02 & RT-06): Chặn retry khi account đang hold, và TUYỆT ĐỐI KHÔNG tự reset cảnh 'submitting'/'unknown' về 'pending' mà chưa đối soát!
  async retryErrors() {
    const preQ = await getQueue();
    if (!preQ) throw new Error('Chưa có hàng đợi.');
    const activeHold = await checkAccountHold(preQ.accountId);
    if (activeHold) {
      throw new Error(`ACCOUNT_HELD (${activeHold.reason || activeHold.status}) — chặn retryErrors cho tài khoản "${preQ.accountId || 'default'}".`);
    }
    const result = await withLock(async () => {
      const q = await getQueue();
      if (!q) throw new Error('Chưa có hàng đợi.');
      const orphans = [];
      q.items.forEach(i => {
        if (i.status === 'submitting' && !q.running) {
          // RT-06: Đánh dấu 'unknown' để đối soát, KHÔNG đưa thẳng về pending!
          orphans.push({ label: i.label, prompt: i.prompt });
          i.status = 'unknown';
          i.error = 'SUBMISSION_UNKNOWN: Cần đối soát trước khi quyết định gửi lại.';
        } else if (i.status === 'error' || i.status === 'paused') {
          i.status = 'pending';
          delete i.lastErrorCode;
          delete i.error;
        }
      });
      await setQueue(q);
      return { q, orphans, batchId: q.batchId || ('q' + q.epoch) };
    });
    if (result.orphans.length) {
      const acct = (await getSettings()).accountLabel || '';
      for (const o of result.orphans) {
        await corpusEnqueue({
          event_id: `${result.batchId}-${o.label}-${Date.now()}`,
          ts: new Date().toISOString(),
          type: 'generation',
          batch: result.batchId,
          shot_label: o.label,
          prompt: o.prompt,
          status: 'interrupted',
          account: acct,
          provider: 'veo-flow',
          transport: 'extension'
        }).catch(e => console.warn('[Corpus] enqueue lỗi:', e.message));
      }
    }
    return { success: true, queue: result.q };
  },

  async getQueue() {
    return { success: true, queue: await getQueue() };
  },

  async clearQueue() {
    await withLock(async () => {
      await chrome.alarms.clear(ALARM_NEXT);
      await chrome.alarms.clear(ALARM_WATCHDOG);
      await chrome.storage.local.remove('queue');
    });
    try { await chrome.runtime.sendMessage({ action: 'queueUpdated', queue: null }); } catch { /* popup đóng */ }
    try { await chrome.action.setBadgeText({ text: '' }); } catch { /* không sao */ }
    return { success: true };
  },

  // Options: kiểm tra API key — dùng key/model NGAY TRONG FORM, không lưu trước khi test
  async testApiKey(request) {
    if (!request.apiKey) throw new Error('Thiếu API key để test — nhập key vào ô trước.');
    const text = await callClaude(
      [{ role: 'user', content: 'Trả lời đúng 2 chữ: "OK rồi"' }],
      undefined,
      20,
      { apiKey: request.apiKey, model: request.model }
    );
    return { success: true, reply: text };
  }
};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const handler = handlers[request.action];
  if (!handler) return false;
  handler(request)
    .then(sendResponse)
    .catch(error => sendResponse({ success: false, error: error.message }));
  return true; // giữ channel mở cho async
});
