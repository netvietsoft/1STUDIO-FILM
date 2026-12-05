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

function isFlowUrl(url) {
  try {
    const u = new URL(url || '');
    if (u.hostname === 'flow.google.com') return true;
    return u.hostname === 'labs.google' && /^\/fx\/[^/]+\/tools\/flow/.test(u.pathname);
  } catch {
    return false;
  }
}

// ===== Mutex trong đời worker =====
let lockChain = Promise.resolve();
function withLock(fn) {
  const run = lockChain.then(fn, fn);
  lockChain = run.catch(() => {});
  return run;
}
let inFlight = false; // đang điền 1 cảnh (chỉ có nghĩa trong đời worker hiện tại)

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

function buildQueueItems(prompts, labelPrefix = 'SHOT', customLabels = null, referenceImages = null) {
  const safePrefix = String(labelPrefix || 'SHOT').replace(/[^A-Za-z0-9_-]/g, '') || 'SHOT';
  return prompts.map((p, i) => ({
    id: i,
    label: (Array.isArray(customLabels) && customLabels[i]) ? String(customLabels[i]).trim() : `${safePrefix}_${String(i + 1).padStart(3, '0')}`,
    prompt: String(p).trim(),
    refs: (Array.isArray(referenceImages) && Array.isArray(referenceImages[i])) ? referenceImages[i].filter(Boolean) : [],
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
  const queue = {
    items: buildQueueItems(prompts, labelPrefix, customLabels, referenceImages),
    index: 0,
    running: false,
    mediaMode,
    aspectRatio,
    labelPrefix,
    delaySeconds: delaySeconds || (mediaMode === 'image' ? 45 : settings.delaySeconds),
    tabId: null,
    epoch: Date.now(),
    // batchId BỀN cho corpus: epoch đổi mỗi lần ▶ Chạy/Tiếp tục, batchId thì không —
    // mọi dòng corpus của cùng 1 đợt kịch bản join được với nhau
    batchId: 'q' + Date.now()
  };
  await setQueue(queue);
  return queue;
}

// ===== Tab Flow =====

async function isTabAlive(tabId) {
  if (!tabId) return false;
  try {
    const t = await chrome.tabs.get(tabId);
    return isFlowUrl(t.url || t.pendingUrl);
  } catch {
    return false;
  }
}

async function findOrOpenFlowTab() {
  const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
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
// Cơ chế Cache-First + CDP Native Trusted DOM.setFileInputFiles (v1.6.13):
// 1. Kiểm tra nhanh trong tab "Tệp tải lên" xem ảnh cùng tên đã tồn tại chưa -> Cache Hit (~2s), chọn đúng tên file + bấm "Thêm vào câu lệnh"!
// 2. Nếu chưa có -> bẫy <input type="file">.click(), bơm file thật qua CDP DOM.setFileInputFiles, tự bấm "Tôi đồng ý" nếu có,
//    chờ đúng tên file hiện trong tab "Tệp tải lên" (~5-10s), chọn đúng file + bấm "Thêm vào câu lệnh"!
// 3. Xác minh bắt buộc: count tăng đủ & errorCount === 0 (tuyệt đối không gắn nhầm video hay rơi về Text-Only!).
async function attachFilesViaChooser(tabId, filePaths) {
  const files = (Array.isArray(filePaths) ? filePaths : []).filter(Boolean).slice(0, 3);
  if (!files.length) return { ok: true, attached: 0, errorCount: 0 };

  const steps = [];
  await dbgCmd(tabId, 'DOM.enable', {}).catch(() => {});

  // Helper chạy trong MAIN world: mở popover Thêm thành phần -> tab Tệp tải lên -> tìm chính xác [role="option"] theo tên file (có cuộn listbox!) -> click chọn + bấm "Thêm vào câu lệnh"
  const tryPickUploadedByName = async (fname) => {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      args: [fname],
      func: async (fileName) => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const norm = s => (s || '').replace(/\s+/g, ' ').trim();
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

        const matchOption = () => {
          const opts = [...document.querySelectorAll('[role="option"]')].filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 20 && r.height > 20;
          });
          return opts.find(el => {
            const t = norm((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
            if (/đang tải lên|uploading/i.test(t)) return false;
            if (/\bvideo\b/.test(t) && !/hình ảnh|image/.test(t)) return false;
            return t.includes(fnLow) || t.includes(stem);
          }) || null;
        };

        let target = matchOption();
        if (!target) {
          // Cuộn vùng chứa [role="listbox"] hoặc cha cuộn được của [role="option"] để tìm trong danh sách dài (15-30 ảnh tiền kỳ)
          const anyOpt = document.querySelector('[role="option"]');
          let sc = document.querySelector('[role="listbox"]') || (anyOpt ? anyOpt.parentElement : null);
          for (let d = 0; d < 5 && sc && sc !== document.body; d++) {
            if (sc.scrollHeight > sc.clientHeight + 20) break;
            sc = sc.parentElement;
          }
          if (sc && sc.scrollHeight > sc.clientHeight + 20) {
            for (let y = 0; y <= sc.scrollHeight && !target; y += 260) {
              sc.scrollTop = y;
              await sleep(160);
              target = matchOption();
            }
          }
        }
        if (!target) {
          const sample = [...document.querySelectorAll('[role="option"]')].slice(0, 6).map(el => norm(el.innerText || '').slice(0, 60));
          return { found: false, sample };
        }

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
        return { found: true, pickedText, clickedAdd };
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
    const beforeSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => ({ count: 0 }));
    const beforeCount = (beforeSnap && beforeSnap.count) || 0;

    // GIAI ĐOẠN 1 (Cache Hit ~2s): Kiểm tra ảnh đã có sẵn trong "Tệp tải lên" chưa!
    const cachePick = await tryPickUploadedByName(fnameBase);
    let afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
    if (cachePick && cachePick.found && afterSnap && afterSnap.count > beforeCount) {
      await sleep(700);
      afterSnap = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => afterSnap);
      steps.push({
        file: fnameBase,
        cached: true,
        clearRes: idx === 0 ? clearRes : undefined,
        cachePick,
        beforeCount,
        afterCount: afterSnap.count,
        errorCount: afterSnap.errorCount
      });
      continue;
    }

    // GIAI ĐOẠN 2 (Upload lần đầu ~6s): Bẫy <input type="file"> + CDP DOM.setFileInputFiles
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
      steps.push({ file: fnameBase, trap });
      return { ok: false, error: `Không bắt được <input type="file"> cho ${fnameBase}`, steps };
    }

    const doc = await dbgCmd(tabId, 'DOM.getDocument', { depth: -1, pierce: true });
    const q = await dbgCmd(tabId, 'DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-1studio-caught="1"]' });
    if (!q || !q.nodeId) {
      steps.push({ file: fnameBase, trap, error: 'nodeId=0' });
      return { ok: false, error: `DOM.querySelector trả nodeId=0 cho ${fnameBase}`, steps };
    }
    await dbgCmd(tabId, 'DOM.setFileInputFiles', { nodeId: q.nodeId, files: [fp] });

    // Chờ upload hoàn tất: tự bấm modal "Tôi đồng ý" nếu hiện, và cứ mỗi ~2s kiểm tra xem ảnh đã tự gắn HOẶC đã hiện đúng tên file trong "Tệp tải lên"!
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
        uploadPick = await tryPickUploadedByName(fnameBase);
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
      cached: false,
      clearRes: idx === 0 ? clearRes : undefined,
      modalClicks,
      uploadPick,
      elapsedMs: Date.now() - t0,
      beforeCount,
      afterCount: afterSnap ? afterSnap.count : -1,
      errorCount: afterSnap ? afterSnap.errorCount : -1
    });

    if (!afterSnap || afterSnap.count <= beforeCount) {
      return { ok: false, error: `Upload xong nhưng chưa gắn được ${fnameBase} vào composer`, steps };
    }
    if (afterSnap.errorCount > 0) {
      return { ok: false, error: `Chip ảnh ${fnameBase} báo lỗi trên Google Flow (errorCount=${afterSnap.errorCount})`, steps };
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

// v1.7.0 TURBO: Upload hàng loạt TOÀN BỘ ảnh Tiền kỳ (10-25 ảnh) trong 1 phát gọi CDP DOM.setFileInputFiles
// tận dụng <input type="file" multiple> sẵn có của Google Flow (~20-30s cho cả tập phim thay vì 11 phút upload lẻ!)
async function preuploadAssetsBatch(tabId, filePaths) {
  const uniqueFiles = [...new Set((Array.isArray(filePaths) ? filePaths : []).filter(Boolean))];
  if (!uniqueFiles.length) return { ok: true, uploaded: 0, skipped: 0 };

  await dbgCmd(tabId, 'DOM.enable', {}).catch(() => {});
  await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
  await sleep(300);

  // Bước 1: Quét danh sách file đã tồn tại trong tab "Tệp tải lên" để bỏ qua (idempotent)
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
      if (!upTab) return { existing: [] };
      upTab.click();
      await sleep(1600);
      const found = new Set();
      const grab = () => {
        for (const el of document.querySelectorAll('[role="option"]')) {
          const t = norm(el.innerText || '').toLowerCase();
          if (t && !/đang tải lên|uploading/i.test(t)) found.add(t);
        }
      };
      grab();
      const sc = document.querySelector('[role="listbox"]');
      if (sc && sc.scrollHeight > sc.clientHeight + 20) {
        for (let y = 0; y <= sc.scrollHeight; y += 300) { sc.scrollTop = y; await sleep(150); grab(); }
      }
      return { existing: [...found] };
    }
  });
  const existingTexts = (scanRes && scanRes.result && scanRes.result.existing) || [];
  const missingFiles = uniqueFiles.filter(fp => {
    const fn = String(fp).split(/[\\/]/).pop().toLowerCase();
    const stem = fn.replace(/\.[^.]+$/, '');
    return !existingTexts.some(t => t.includes(fn) || t.includes(stem));
  });
  if (!missingFiles.length) {
    await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
    return { ok: true, uploaded: 0, skipped: uniqueFiles.length, total: uniqueFiles.length };
  }

  // Bước 2: Bẫy <input type="file">.click() 1 lần và truyền cả mảng missingFiles (multiple:true!)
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
        const upBtn = [...document.querySelectorAll('button, [role="menuitem"], [role="button"]')].find(b => {
          const r = b.getBoundingClientRect();
          if (r.width < 12 || r.height < 12 || r.top < 150) return false;
          const t = ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim();
          return /Tải nội dung nghe nhìn lên|Upload media|Upload image|Tải lên/i.test(t) && !/Tệp tải lên/i.test(t);
        });
        if (!upBtn) return { ok: false, error: 'no_upload_btn' };
        upBtn.click();
        await sleep(300);
        return { ok: caught, isMultiple };
      } finally {
        HTMLInputElement.prototype.click = origClick;
      }
    }
  });
  const trap = trapRes && trapRes.result;
  if (!trap || !trap.ok) return { ok: false, error: 'preupload_trap_failed', trap };

  const doc = await dbgCmd(tabId, 'DOM.getDocument', { depth: -1, pierce: true });
  const q = await dbgCmd(tabId, 'DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-1studio-caught="1"]' });
  if (!q || !q.nodeId) return { ok: false, error: 'preupload_nodeId_0' };

  const toSend = trap.isMultiple ? missingFiles : [missingFiles[0]];
  await dbgCmd(tabId, 'DOM.setFileInputFiles', { nodeId: q.nodeId, files: toSend });

  // Bước 3: Tự bấm "Tôi đồng ý" nếu hiện + chờ sạch hết trạng thái "Đang tải lên" (tối đa 45s cho lô 18 ảnh!)
  const t0 = Date.now();
  let uploadingCount = toSend.length;
  while (Date.now() - t0 < 45000) {
    await sleep(1500);
    const [chk] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const norm = s => (s || '').replace(/\s+/g, ' ').trim();
        const agree = [...document.querySelectorAll('button, [role="button"]')].find(b => {
          const r = b.getBoundingClientRect();
          return r.width >= 20 && r.height >= 16 && /^(Tôi đồng ý|I agree|Đồng ý|Agree)$/i.test(norm(b.innerText || ''));
        });
        if (agree) { agree.click(); return { clickedAgree: true, uploading: 1 }; }
        const opts = [...document.querySelectorAll('[role="option"]')];
        const up = opts.filter(el => /đang tải lên|uploading/i.test(norm(el.innerText || ''))).length;
        return { clickedAgree: false, totalOpts: opts.length, uploading: up };
      }
    }).catch(() => [null]);
    const r = chk && chk.result;
    if (r && !r.clickedAgree) {
      uploadingCount = r.uploading;
      if (Date.now() - t0 > 5000 && r.uploading === 0 && r.totalOpts >= toSend.length) break;
    }
  }
  await sendToContent(tabId, { action: 'closeAddPopoverIfOpen' }).catch(() => {});
  return { ok: true, uploaded: toSend.length, skipped: uniqueFiles.length - missingFiles.length, total: uniqueFiles.length, remainingUploading: uploadingCount, elapsedSec: Math.round((Date.now() - t0) / 1000) };
}

async function trustedFill(tabId, prompt, opts = {}) {
  const mode = opts && opts.mode === 'image' ? 'image' : 'video';
  const aspectRatio = (opts && opts.aspectRatio) || '16:9';
  const refs = (opts && Array.isArray(opts.refs)) ? opts.refs.filter(Boolean) : [];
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
      // React app của Flow crash → reload tab rồi thử lại 1 lần
      await chrome.tabs.reload(tabId);
      await sleep(8000);
      loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio, wantIngredients: refs.length > 0 });
    }
    if (!loc || !loc.ok) return { submitted: false, error: (loc && loc.error) || 'Không định vị được composer' };

    // Text cảnh trước còn trong composer → clear bằng NÚT "Xoá câu lệnh" của Flow
    // (KHÔNG dùng Ctrl+A + Delete: từng làm crash React app của Flow)
    if (loc.clearRect) {
      await dbgClick(tabId, loc.clearRect.x, loc.clearRect.y);
      await sleep(500);
      loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio });
      if (!loc || !loc.ok) return { submitted: false, error: 'Mất composer sau khi bấm Xoá câu lệnh' };
    }

    // LUẬT AF-ERR-88 / ENG-ERR-89: Đính kèm ảnh Tài sản Tiền kỳ (Ingredients / Start Frame) TRƯỚC khi gõ prompt!
    if (refs.length) {
      const att = await attachFilesViaChooser(tabId, refs);
      if (!att || !att.ok || att.errorCount > 0) {
        return { submitted: false, error: 'Đính kèm ảnh tham chiếu thất bại (chặn rơi về T2V): ' + ((att && att.error) || 'errorCount=' + (att && att.errorCount)) };
      }
      // Re-locate composer vì hàng chip ảnh vừa đẩy vị trí ô nhập
      await sleep(400);
      loc = await sendToContent(tabId, { action: 'locateComposer', mode, aspectRatio });
      if (!loc || !loc.ok) return { submitted: false, error: 'Mất composer sau khi đính kèm ảnh tham chiếu' };
    }

    // Click trusted vào composer để focus + đặt caret; verify focus, lệch thì click lại 1 lần
    await dbgClick(tabId, loc.rect.x, loc.rect.y);
    await sleep(300);
    let fc = await sendToContent(tabId, { action: 'focusCheck' });
    if (!fc || !fc.focused) {
      await dbgClick(tabId, loc.rect.x, loc.rect.y);
      await sleep(300);
      fc = await sendToContent(tabId, { action: 'focusCheck' });
      if (!fc || !fc.focused) return { submitted: false, error: 'Click vào composer nhưng focus không vào (tọa độ lệch?). Thử lại hoặc cài inputSelector.' };
    }

    // Đo phần dư (placeholder Flow nằm trong innerText) làm baseline verify
    const res = await sendToContent(tabId, { action: 'measureResidue' });
    const residue = (res && res.residue) || '';

    // Gõ trusted
    await dbgCmd(tabId, 'Input.insertText', { text: prompt });
    await sleep(600);

    const v = await sendToContent(tabId, { action: 'verifyComposer', prompt, residue });
    if (!v || !v.ok) return { submitted: false, error: (v && v.error) || 'Điền trusted nhưng composer không giữ giá trị — kiểm tra selector.' };

    // Tìm nút Generate (content chờ enabled + verify lần cuối) rồi click trusted
    const btn = await sendToContent(tabId, { action: 'locateSubmit', prompt, residue });
    if (!btn || !btn.ok) return { submitted: false, error: (btn && btn.error) || 'Không thấy nút Generate' };
    await dbgClick(tabId, btn.rect.x, btn.rect.y);
    await sleep(1500);

    // Tín hiệu phụ: Flow xóa composer sau khi nhận lệnh + kiểm tra cảnh báo khóa/hết tín dụng (Circuit Breaker)
    const st = await sendToContent(tabId, { action: 'composerStatus' }).catch(() => null);
    const attAfter = await sendToContent(tabId, { action: 'inspectComposerAttachments' }).catch(() => null);
    const alertJoined = (attAfter && Array.isArray(attAfter.alerts)) ? attAfter.alerts.join(' | ') : '';
    if (/unusual activity|hoạt động bất thường|quota reached|hết tín dụng|daily limit/i.test(alertJoined)) {
      const settings = await getSettings();
      const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
      await fetch(base + '/hold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: alertJoined.slice(0, 160), durationSec: 3600 })
      }).catch(() => {});
      await handlers.stopQueue().catch(() => {});
      return { submitted: false, error: 'CIRCUIT_BREAKER_TRIPPED: ' + alertJoined.slice(0, 140) };
    }
    const cleared = !st || !st.text || !st.text.includes(prompt.slice(0, 30).replace(/\s+/g, ' '));
    return { submitted: true, cleared };
  } finally {
    await dbgDetach(tabId);
  }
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

      // Cảnh 'submitting' mồ côi (worker chết giữa lần gửi trước) → error, KHÔNG gửi lại
      const orphans = [];
      queue.items.forEach(i => {
        if (i.status === 'submitting') {
          i.status = 'error';
          i.error = 'Worker bị ngắt giữa lúc gửi — kiểm tra trên Flow xem cảnh đã chạy chưa, rồi 🔁 Thử lại nếu cần.';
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
          batchId,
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
    let newTabId = null;
    try {
      let tabId = job.tabId;
      // Tab có thể đã bị đóng / điều hướng đi nơi khác giữa 2 cảnh → mở lại
      if (!(await isTabAlive(tabId))) {
        tabId = await findOrOpenFlowTab();
        newTabId = tabId;
      }
      let result;
      try {
        // Đường chính: trusted input qua chrome.debugger (Flow check isTrusted) + đính kèm ảnh Ingredients nếu có
        result = await trustedFill(tabId, text, { mode: job.mediaMode, aspectRatio: job.aspectRatio, refs: job.item.refs || [] });
      } catch (e) {
        if (job.item.refs && job.item.refs.length) {
          throw new Error('trustedFill kèm ảnh tham chiếu thất bại (không fallback T2V): ' + e.message);
        }
        // debugger attach fail (DevTools đang mở tab đó / policy chặn) → fallback synthetic
        console.warn('[Claude→Flow] trustedFill lỗi, fallback synthetic:', e.message);
        result = await sendToContent(tabId, { action: 'fillPrompt', prompt: text, label: job.item.label });
      }
      if (result && result.submitted) status = 'sent';
      else error = (result && result.error) || 'Không gửi được';
    } catch (e) {
      error = 'Không kết nối được tab Flow: ' + e.message;
    }

    // ---- Pha 3 (lock): merge kết quả vào bản MỚI NHẤT (Stop/Xóa có thể đã xảy ra) ----
    await withLock(async () => {
      const fresh = await getQueue();
      if (!fresh || fresh.epoch !== expectedEpoch) return; // đã Xóa / thay queue → bỏ kết quả
      const fi = fresh.items[job.pos];
      if (fi && fi.id === job.item.id && fi.status === 'submitting') {
        fi.status = status;
        if (error) fi.error = error; else delete fi.error;
      }
      if (newTabId) fresh.tabId = newTabId;

      const hasPending = fresh.items.some(i => i.status === 'pending');
      if (fresh.running && hasPending) {
        const delayMin = Math.max(0.5, (fresh.delaySeconds || 90) / 60); // alarms tối thiểu 30s
        await chrome.alarms.create(ALARM_NEXT, { delayInMinutes: delayMin });
      } else {
        fresh.running = false; // xong hết, hoặc user đã Dừng giữa chừng (giữ nguyên kết quả)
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

async function reportStateToBridge(queueOverride) {
  const settings = await getSettings();
  if (!settings.bridgeEnabled) return;
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');
  const queue = queueOverride !== undefined ? queueOverride : await getQueue();
  let flowTabs = [];
  try {
    const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
    flowTabs = tabs.filter(t => isFlowUrl(t.url)).map(t => ({
      id: t.id,
      url: t.url,
      active: !!t.active,
      status: t.status || ''
    }));
  } catch { /* ignore */ }
  let qSummary = null;
  if (queue && Array.isArray(queue.items)) {
    const counts = { total: queue.items.length, pending: 0, submitting: 0, sent: 0, error: 0 };
    for (const it of queue.items) {
      if (it.status in counts) counts[it.status]++;
    }
    qSummary = {
      batchId: queue.batchId || ('q' + queue.epoch),
      running: !!queue.running,
      mediaMode: queue.mediaMode || 'video',
      aspectRatio: queue.aspectRatio || '16:9',
      delaySeconds: queue.delaySeconds,
      tabId: queue.tabId || null,
      counts,
      items: queue.items.map(i => ({ id: i.id, label: i.label, status: i.status, error: i.error || null }))
    };
  }
  await fetch(base + '/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version: chrome.runtime.getManifest().version,
      updatedAt: new Date().toISOString(),
      flowTabs,
      queue: qSummary,
      lastInspect
    })
  });
}

async function pullFromBridge(manual) {
  const settings = await getSettings();
  if (!manual && !settings.bridgeEnabled) return { success: true, imported: false, reason: 'bridge tắt trong Options' };
  const base = (settings.bridgeUrl || 'http://127.0.0.1:8765').replace(/\/$/, '');

  let batch;
  try {
    const res = await fetch(base + '/pending');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    batch = await res.json();
  } catch (e) {
    // Server chưa chạy là chuyện bình thường (Claude Desktop đang tắt) — chỉ báo khi bấm tay
    if (manual) throw new Error('Không kết nối được cầu nối (' + base + '). Claude Desktop có đang mở và đã cấu hình MCP flow-bridge chưa?');
    return { success: true, imported: false, reason: 'bridge chưa chạy' };
  }

  // Luôn báo trạng thái tab Flow + tiến độ hàng đợi về cầu nối
  reportStateToBridge().catch(() => {});

  // Xử lý lệnh điều khiển từ xa từ 1STUDIO Agent
  if (batch && batch.command && batch.command.id && batch.command.action) {
    const cmd = batch.command;
    // Nếu có nhiều profile Chrome cùng chạy extension: chỉ profile ĐANG MỞ tab Flow (và khớp projectId nếu có) mới nhận lệnh!
    const needsTab = ['start', 'stop', 'retry_errors', 'clear', 'inspect_tab', 'reload_tab', 'harvest_videos', 'harvest_images', 'set_mode', 'open_project', 'new_project', 'test_attach', 'preupload_assets'].includes(cmd.action);
    const tabsNow = needsTab ? (await chrome.tabs.query({ url: FLOW_TAB_PATTERNS })).filter(t => isFlowUrl(t.url)) : [];
    const reqProj = (cmd.args && cmd.args.projectId) ? String(cmd.args.projectId) : '';
    if (needsTab && tabsNow.length === 0) {
      return { success: true, imported: false, reason: 'skip_tab_cmd_no_flow_tab_in_this_profile' };
    }
    if (reqProj && !tabsNow.some(t => (t.url || '').includes(reqProj))) {
      return { success: true, imported: false, reason: 'skip_tab_cmd_wrong_project_profile' };
    }
    try {
      await fetch(base + '/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commandId: cmd.id })
      });
    } catch { /* ignore */ }
    try {
      if (cmd.action === 'start') await handlers.startQueue();
      else if (cmd.action === 'stop') await handlers.stopQueue();
      else if (cmd.action === 'retry_errors') await handlers.retryErrors();
      else if (cmd.action === 'clear') await handlers.clearQueue();
      else if (cmd.action === 'reload_tab') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = tabs.find(t => isFlowUrl(t.url));
        if (ft) await chrome.tabs.reload(ft.id);
      } else if (cmd.action === 'inspect_tab') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = (reqProj && tabs.find(t => (t.url || '').includes(reqProj))) || tabs.find(t => isFlowUrl(t.url));
        if (ft) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
          } catch {}
          await sleep(500);
          const insp = await sendToContent(ft.id, { action: 'inspectDom' }).catch(err => ({ error: err.message }));
          lastInspect = { ...insp, commandId: cmd.id };
        } else {
          lastInspect = { error: 'no_flow_tab', commandId: cmd.id };
        }
      } else if (cmd.action === 'open_project') {
        const targetUrl = (cmd.args && cmd.args.url) || FLOW_URL;
        const freshTab = !!(cmd.args && cmd.args.freshTab);
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        let ft = (reqProj && tabs.find(t => (t.url || '').includes(reqProj))) || tabs.find(t => isFlowUrl(t.url));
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
      } else if (cmd.action === 'new_project') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = (reqProj && tabs.find(t => (t.url || '').includes(reqProj))) || tabs.find(t => isFlowUrl(t.url));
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
              if (tNow && /\/project\/[a-f0-9-]{8,}/i.test(tNow.url || '')) {
                finalUrl = tNow.url;
                break;
              }
            }
            const m = finalUrl.match(/\/project\/([a-f0-9-]+)/i);
            lastInspect = { action: 'new_project', commandId: cmd.id, tabId: ft.id, clickResult: clk, url: finalUrl, newProjectId: m ? m[1] : null };
          } catch (e) {
            lastInspect = { action: 'new_project', commandId: cmd.id, error: e.message };
          }
        } else {
          lastInspect = { action: 'new_project', commandId: cmd.id, error: 'no_flow_tab' };
        }
      } else if (cmd.action === 'test_attach') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = (reqProj && tabs.find(t => (t.url || '').includes(reqProj))) || tabs.find(t => isFlowUrl(t.url));
        const files = (cmd.args && Array.isArray(cmd.args.files)) ? cmd.args.files : [];
        if (ft && files.length) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            await sleep(600);
            await dbgAttach(ft.id);
            try {
              await sleep(1000);
              const locRes = await sendToContent(ft.id, { action: 'locateComposer', mode: 'video', aspectRatio: '16:9', wantIngredients: true }).catch(() => null);
              await sleep(500);
              const attRes = await attachFilesViaChooser(ft.id, files);
              lastInspect = { action: 'test_attach', commandId: cmd.id, tabUrl: ft.url, modeRes: locRes && locRes.modeRes, result: attRes };
            } finally {
              await dbgDetach(ft.id);
            }
          } catch (e) {
            lastInspect = { action: 'test_attach', commandId: cmd.id, error: e.message };
          }
        } else {
          lastInspect = { action: 'test_attach', commandId: cmd.id, error: 'missing_flow_tab_or_files' };
        }
      } else if (cmd.action === 'preupload_assets') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = (reqProj && tabs.find(t => (t.url || '').includes(reqProj))) || tabs.find(t => isFlowUrl(t.url));
        const files = (cmd.args && Array.isArray(cmd.args.files)) ? cmd.args.files : [];
        if (ft && files.length) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
            await sleep(500);
            await dbgAttach(ft.id);
            try {
              await sleep(900);
              const preRes = await preuploadAssetsBatch(ft.id, files);
              lastInspect = { action: 'preupload_assets', commandId: cmd.id, tabUrl: ft.url, result: preRes };
            } finally {
              await dbgDetach(ft.id);
            }
          } catch (e) {
            lastInspect = { action: 'preupload_assets', commandId: cmd.id, error: e.message };
          }
        } else {
          lastInspect = { action: 'preupload_assets', commandId: cmd.id, error: 'missing_flow_tab_or_files' };
        }
      } else if (cmd.action === 'harvest_videos') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = (reqProj && tabs.find(t => (t.url || '').includes(reqProj))) || tabs.find(t => isFlowUrl(t.url));
        if (ft) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
          } catch {}
          await sleep(800);
          // 1. Trinh sát URL & nhãn SHOT từ content.js (có thể truyền excludeSrcs & maxCards để chỉ mở 6-8 thẻ mới nhất trên đỉnh lưới!)
          const excludeSet = new Set((cmd.args && Array.isArray(cmd.args.excludeSrcs)) ? cmd.args.excludeSrcs : []);
          const maxCards = Number((cmd.args && cmd.args.maxCards) || 8);
          const scan = await sendToContent(ft.id, { action: 'scanVideos', maxCards }, 90000).catch(err => ({ error: err.message }));
          if (scan && Array.isArray(scan.videos)) {
            const targetVideos = excludeSet.size ? scan.videos.filter(v => !excludeSet.has(v.src)) : scan.videos;
            const saved = [];
            const errors = [];
            const capturedMedia = new Map(); // origUrl -> { finalUrl, contentType }
            const capturedSigned = [];

            // Gắn chrome.debugger bật Network.enable để bắt chính xác URL 302 signed GCS (storage.googleapis.com / googleusercontent) không bị giới hạn CORS!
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
              // Bắn no-cors probe cho các URL video cần tải để Chrome theo 302 redirect và lộ signed URL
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

            // Tải từng video mới bằng Node.js (/download-url — 0 giới hạn CORS!) từ signed URL vừa bắt được
            for (let idx = 0; idx < targetVideos.length; idx++) {
              const v = targetVideos[idx];
              const fname = `RAW_${String(idx + 1).padStart(3, '0')}.mp4`;
              const mapped = capturedMedia.get(v.src);
              const dlUrl = (mapped && mapped.finalUrl) || v.src;
              try {
                const up = await fetch(`${base}/download-url`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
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
          } else {
            lastInspect = { action: 'harvest_videos', commandId: cmd.id, tabUrl: ft.url, scan };
          }
        } else {
          lastInspect = { action: 'harvest_videos', error: 'no_flow_tab' };
        }
      } else if (cmd.action === 'set_mode') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = tabs.find(t => isFlowUrl(t.url));
        if (ft) {
          try {
            if (ft.windowId) await chrome.windows.update(ft.windowId, { focused: true }).catch(() => {});
            await chrome.tabs.update(ft.id, { active: true }).catch(() => {});
          } catch {}
          await sleep(500);
          lastInspect = await sendToContent(ft.id, {
            action: 'setComposerMode',
            mode: (cmd.args && cmd.args.mode) || 'video',
            aspectRatio: (cmd.args && cmd.args.aspectRatio) || '16:9'
          }).catch(err => ({ error: err.message }));
        } else {
          lastInspect = { action: 'set_mode', error: 'no_flow_tab' };
        }
      } else if (cmd.action === 'harvest_images') {
        const tabs = await chrome.tabs.query({ url: FLOW_TAB_PATTERNS });
        const ft = tabs.find(t => isFlowUrl(t.url));
        if (ft) {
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
                  headers: { 'Content-Type': 'application/json' },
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
            lastInspect = { action: 'harvest_images', tabUrl: ft.url, totalFound: scan.images.length, saved, errors };
          } else {
            lastInspect = { action: 'harvest_images', tabUrl: ft.url, scan };
          }
        } else {
          lastInspect = { action: 'harvest_images', error: 'no_flow_tab' };
        }
      } else if (cmd.action === 'reload') {
        setTimeout(() => chrome.runtime.reload(), 200);
      }
    } catch (e) {
      console.warn('[Bridge] command lỗi:', cmd.action, e.message);
    }
    reportStateToBridge().catch(() => {});
  }

  // v1.7.0 Dual-Profile Turbo: ưu tiên chọn đúng batch dành riêng cho projectId đang mở trong Profile Chrome này!
  const flowTabsHere = (await chrome.tabs.query({ url: FLOW_TAB_PATTERNS })).filter(t => isFlowUrl(t.url));
  let matchedBatch = null;
  if (batch && batch.batchesByProject && typeof batch.batchesByProject === 'object') {
    for (const [pid, projBatch] of Object.entries(batch.batchesByProject)) {
      if (flowTabsHere.some(t => (t.url || '').includes(pid))) {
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

  // Nếu có nhiều profile Chrome cùng poll :8765: CHỈ profile ĐANG MỞ tab Flow (và khớp batch.projectId nếu có) mới được nhận batch!
  if (!manual) {
    if (flowTabsHere.length === 0) {
      return { success: true, imported: false, reason: 'skip_batch_no_flow_tab_in_this_profile' };
    }
    if (batch.projectId && !flowTabsHere.some(t => (t.url || '').includes(String(batch.projectId)))) {
      return { success: true, imported: false, reason: 'skip_batch_wrong_project_profile' };
    }
  }

  const existing = await getQueue();
  if (existing && existing.running) {
    // Không đè queue đang chạy — batch nằm lại bridge, vòng poll sau (khi xong) sẽ nhận
    return { success: true, imported: false, reason: 'queue đang chạy — kịch bản chờ ở bridge' };
  }

  const queue = await withLock(() => replaceQueue(batch.prompts, batch.delaySeconds, {
    mode: batch.mode,
    aspectRatio: batch.aspectRatio,
    labelPrefix: batch.labelPrefix,
    labels: batch.labels,
    referenceImages: batch.referenceImages
  }));
  try {
    await fetch(base + '/ack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: batch.id })
    });
  } catch { /* ack fail → batch còn ở bridge, lần sau import lại đè queue (chưa chạy) — vô hại */ }

  // Badge báo có kịch bản mới (popup mở sẽ xóa)
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#10a37f' });
    await chrome.action.setBadgeText({ text: String(queue.items.length) });
  } catch { /* không sao */ }

  if (batch.autoStart) {
    try { await handlers.startQueue(); } catch (e) { console.warn('[Bridge] autoStart lỗi:', e.message); }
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
  const res = await fetch(base + '/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
    // Đoạn kiểm tra + đặt running:true nằm trong lock để double-click "Chạy"
    // không tạo 2 vòng processNext song song (gửi trùng cảnh = tốn credit x2).
    const epoch = await withLock(async () => {
      const queue = await getQueue();
      if (!queue || !queue.items.length) throw new Error('Chưa có hàng đợi. Sinh hoặc dán prompt trước.');
      if (queue.running) throw new Error('Hàng đợi đang chạy rồi.');
      if (!queue.items.some(i => i.status === 'pending')) {
        throw new Error('Không còn cảnh nào chờ gửi. Bấm 🔁 Thử lại lỗi hoặc 🗑 Xóa để tạo đợt mới.');
      }
      // Queue tạo trước v1.4.0 chưa có batchId — pin NGAY TRƯỚC khi epoch đổi,
      // kẻo mỗi lần ▶ Tiếp tục fallback 'q'+epoch lại ra giá trị khác (corpus không join được)
      if (!queue.batchId) queue.batchId = 'q' + queue.epoch;
      await chrome.alarms.clear(ALARM_NEXT);
      // Watchdog tạo TRONG lock, TRƯỚC khi ghi running:true — không còn khe hở
      // "running mà chưa có watchdog", và Dừng ngay sau đó (xếp sau lock này)
      // không thể bị clear-cũ đè lên create-mới.
      await chrome.alarms.create(ALARM_WATCHDOG, { periodInMinutes: 1 });
      queue.running = true;
      queue.epoch = Date.now();
      await setQueue(queue);
      return queue.epoch;
    });

    // Mở/tìm tab NGOÀI lock (có thể mất tới 35s) để Dừng không bị chặn chờ
    const tabId = await findOrOpenFlowTab();

    const stillRunning = await withLock(async () => {
      const queue = await getQueue();
      if (!queue || queue.epoch !== epoch || !queue.running) return false; // đã Dừng/Xóa trong lúc mở tab
      queue.tabId = tabId;
      await setQueue(queue);
      return true;
    });

    if (stillRunning) processNext(epoch);
    try { await chrome.action.setBadgeText({ text: '' }); } catch { /* không sao */ }
    return { success: true };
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

  // Đặt lại các cảnh lỗi về 'pending' để chạy lại (không đụng các cảnh đã sent).
  // 'submitting' mồ côi (Dừng trước khi watchdog kịp dọn) cũng reset được tại đây —
  // nhưng chỉ khi queue không chạy, kẻo đụng cảnh đang bay thật.
  async retryErrors() {
    const result = await withLock(async () => {
      const q = await getQueue();
      if (!q) throw new Error('Chưa có hàng đợi.');
      const orphans = [];
      q.items.forEach(i => {
        if (i.status === 'error' || (i.status === 'submitting' && !q.running)) {
          // Mồ côi 'submitting' reset thẳng về pending tại đây thì attempt cũ biến mất
          // khỏi lịch sử → ghi corpus 'interrupted' (ngoài lock, bên dưới) trước đã
          if (i.status === 'submitting') orphans.push({ label: i.label, prompt: i.prompt });
          i.status = 'pending';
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
