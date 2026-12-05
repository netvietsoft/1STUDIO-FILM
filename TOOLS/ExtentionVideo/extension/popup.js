// popup.js — UI điều khiển: 2 chế độ nguồn prompt (A dán tay / B API), bảng tiến độ SHOT,
// Start/Dừng/Xóa. Popup KHÔNG giữ state — đọc queue từ background (storage) mỗi lần mở,
// và nghe message 'queueUpdated' khi đang mở.

const $ = id => document.getElementById(id);

function showStatus(msg, cls) {
  const el = $('status');
  el.textContent = msg;
  el.className = cls || '';
}

function send(msg) {
  return chrome.runtime.sendMessage(msg);
}

// ===== Prompt mẫu cho chế độ A (dán vào Claude Desktop / claude.ai) =====

function buildTemplate(idea, count, style) {
  return `Bạn là đạo diễn kiêm prompt engineer cho công cụ AI tạo video (Google Flow / Veo).

Ý tưởng video: "${idea}"
${style ? `Phong cách: ${style}\n` : ''}
Hãy chia ý tưởng thành ${count} cảnh (shot) liên tục. Mỗi cảnh viết 1 prompt tiếng Anh chi tiết gồm: chủ thể, hành động, góc máy, ánh sáng, chuyển động camera, không khí. Mỗi prompt phải độc lập và tự đủ ngữ cảnh (công cụ video không nhớ cảnh trước).

Trả về DUY NHẤT một JSON array gồm ${count} string, không markdown, không giải thích. Ví dụ format:
["prompt cảnh 1...", "prompt cảnh 2...", ...]`;
}

// ===== Parser 3 tầng cho kết quả dán từ Claude =====

function parsePrompts(text) {
  let t = (text || '').trim();
  if (!t) throw new Error('Chưa dán gì cả.');

  // Tầng 1: bóc code fence nếu có
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();

  // Tầng 2: tìm JSON array trong text — nếu parse ra mảng rỗng/toàn phần tử lạ
  // thì KHÔNG trả về rỗng mà rơi tiếp xuống tầng 3
  const start = t.indexOf('[');
  const end = t.lastIndexOf(']');
  if (start !== -1 && end > start) {
    try {
      const arr = JSON.parse(t.slice(start, end + 1));
      if (Array.isArray(arr)) {
        const strs = arr
          .map(x => typeof x === 'string' ? x : (x && typeof x.prompt === 'string' ? x.prompt : ''))
          .map(s => s.trim())
          .filter(Boolean);
        if (strs.length) return strs;
      }
    } catch { /* rơi xuống tầng 3 */ }
  }

  // Tầng 3: tách dòng đánh số / nhãn SHOT (regex chặt: chỉ số ≤3 chữ số + "." hoặc ")",
  // tránh nuốt nhầm prompt bắt đầu bằng số kiểu "10 - second clip...")
  const lines = t.split('\n')
    .map(l => l.replace(/^\s*(?:SHOT[_ ]?\d+\s*[:.\-]|\d{1,3}\s*[.)])\s*/i, '').trim())
    .filter(l => l.length > 10);
  if (lines.length) return lines;

  throw new Error('Không nhận dạng được danh sách prompt. Cần JSON array ["...", "..."] hoặc danh sách đánh số từng dòng.');
}

// ===== Render hàng đợi =====

const STATUS_ICON = { pending: '⏳', submitting: '🚀', sent: '✅', error: '❌' };

function renderQueue(queue) {
  const section = $('queueSection');
  if (!queue || !queue.items || !queue.items.length) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  const sent = queue.items.filter(i => i.status === 'sent').length;
  const errors = queue.items.filter(i => i.status === 'error').length;
  $('queueSummary').textContent =
    `${sent}/${queue.items.length} đã gửi` + (errors ? ` · ${errors} lỗi` : '') + (queue.running ? ' · đang chạy…' : '');

  const list = $('queueList');
  list.textContent = '';
  queue.items.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'queue-item' + (queue.running && idx === queue.index ? ' current' : '');

    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.textContent = STATUS_ICON[item.status] || '⏳';

    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = item.label;

    const text = document.createElement('span');
    text.className = 'text';
    text.textContent = item.prompt.slice(0, 80);
    text.title = item.prompt;

    row.append(icon, label, text);
    if (item.error) {
      const err = document.createElement('span');
      err.className = 'err-msg';
      err.textContent = item.error;
      err.title = item.error;
      row.append(err);
    }
    // Verdict đạt/hỏng cho cảnh đã gửi — ghi corpus FilmOS (TASK-001)
    if (item.status === 'sent') row.append(buildVerdictZone(item, queue.batchId || ('q' + queue.epoch)));
    list.append(row);
  });

  // Nút theo trạng thái: "xong" = không còn cảnh pending (không dựa vào index —
  // index chỉ là con trỏ hiển thị cảnh hiện tại)
  const pending = queue.items.filter(i => i.status === 'pending').length;
  const started = queue.items.some(i => i.status !== 'pending');
  $('startBtn').classList.toggle('hidden', queue.running || pending === 0);
  $('startBtn').textContent = started ? '▶ Tiếp tục' : '▶ Chạy';
  $('stopBtn').classList.toggle('hidden', !queue.running);
  // Hiện 🔁 khi có cảnh lỗi, hoặc cảnh kẹt 'submitting' (worker chết giữa chừng) lúc không chạy
  const stuck = queue.items.some(i => i.status === 'submitting');
  $('retryBtn').classList.toggle('hidden', queue.running || (errors === 0 && !stuck));
}

async function refreshQueue() {
  try {
    const res = await send({ action: 'getQueue' });
    renderQueue(res && res.queue);
  } catch { /* background chưa sẵn sàng */ }
}

// ===== Verdict đạt/hỏng (corpus FilmOS) =====
// Người xem video trên Flow rồi đánh 👍/👎 ngay trên card cảnh. 👎 hỏi lý do (tùy chọn).
// verdictDraft giữ nội dung đang gõ dở — renderQueue có thể chạy lại bất kỳ lúc nào
// (background bắn queueUpdated khi cảnh sau được gửi) và dựng lại toàn bộ list.
// Khóa theo CẢ batchKey lẫn itemId: queue bị thay bằng đợt mới thì draft cũ không
// được bung lại trên cảnh cùng số thứ tự của đợt khác (kẻo Enter ghi verdict nhầm cảnh).

let verdictDraft = null; // { batchKey, itemId, value }

function buildVerdictZone(item, batchKey) {
  const zone = document.createElement('span');
  zone.className = 'verdict';

  const showChoice = () => {
    zone.textContent = '';
    const ok = document.createElement('button');
    ok.className = 'v-btn pass';
    ok.textContent = '👍';
    ok.title = 'Video ĐẠT — ghi vào corpus';
    ok.addEventListener('click', () => sendVerdict(item.id, 'pass', ''));
    const bad = document.createElement('button');
    bad.className = 'v-btn fail';
    bad.textContent = '👎';
    bad.title = 'Video HỎNG — ghi vào corpus (kèm lý do nếu có)';
    bad.addEventListener('click', () => { verdictDraft = { batchKey, itemId: item.id, value: '' }; showReason(''); });
    zone.append(ok, bad);
  };

  const showReason = (value) => {
    zone.textContent = '';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'v-reason';
    input.placeholder = 'lý do hỏng (Enter — để trống cũng được)';
    input.value = value || '';
    input.addEventListener('input', () => { verdictDraft = { batchKey, itemId: item.id, value: input.value }; });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { verdictDraft = null; sendVerdict(item.id, 'fail', input.value.trim()); }
      if (e.key === 'Escape') { verdictDraft = null; showChoice(); }
    });
    const save = document.createElement('button');
    save.className = 'v-btn fail';
    save.textContent = '✓';
    save.title = 'Lưu verdict HỎNG';
    save.addEventListener('click', () => { verdictDraft = null; sendVerdict(item.id, 'fail', input.value.trim()); });
    zone.append(input, save);
    setTimeout(() => input.focus(), 0);
  };

  if (verdictDraft && verdictDraft.itemId === item.id && verdictDraft.batchKey === batchKey) {
    showReason(verdictDraft.value); // đang gõ dở lý do thì render lại không được xóa mất
  } else if (item.verdict) {
    const badge = document.createElement('button');
    badge.className = 'v-badge ' + (item.verdict === 'pass' ? 'pass' : 'fail');
    badge.textContent = item.verdict === 'pass' ? '✔ Đạt' : '✘ Hỏng';
    badge.title = (item.verdictReason ? 'Lý do: ' + item.verdictReason + '\n' : '') + 'Bấm để đánh giá lại';
    badge.addEventListener('click', showChoice);
    zone.append(badge);
  } else {
    showChoice();
  }
  return zone;
}

async function sendVerdict(itemId, verdict, reason) {
  try {
    const res = await send({ action: 'setVerdict', itemId, verdict, reason });
    if (!res || !res.success) throw new Error((res && res.error) || 'Không rõ lỗi');
    renderQueue(res.queue);
    showStatus(verdict === 'pass'
      ? '👍 Đã ghi verdict ĐẠT vào corpus.'
      : '👎 Đã ghi verdict HỎNG vào corpus.' + (reason ? ` Lý do: ${reason}` : ''), 'success');
  } catch (e) {
    showStatus('❌ ' + e.message, 'error');
  }
}

// ===== Handlers =====

function readCommonInputs() {
  const idea = $('ideaInput').value.trim();
  const sceneCount = Math.max(1, Math.min(100, parseInt($('sceneCount').value, 10) || 10));
  const style = $('styleInput').value.trim();
  const delaySeconds = Math.max(30, parseInt($('delayInput').value, 10) || 90);
  return { idea, sceneCount, style, delaySeconds };
}

// Chế độ A: nhận kịch bản từ cầu nối Claude Desktop (flow-bridge MCP)
$('pullBtn').addEventListener('click', () =>
  controlAction('pullBtn', { action: 'bridgePull' }, (res) => {
    if (res.imported) {
      renderQueue(res.queue);
      showStatus(`📥 Đã nhận ${res.count} cảnh từ Claude Desktop.` + (res.autoStarted ? ' Đang chạy…' : ' Bấm ▶ Chạy để bắt đầu.'), 'success');
    } else {
      showStatus('📭 ' + (res.reason || 'Chưa có kịch bản chờ.') + '\nTrong Claude Desktop: nhờ Claude soạn kịch bản rồi "gửi sang Flow extension" (tool send_scenes_to_flow).', '');
    }
  }));

// Chế độ A: copy prompt mẫu
$('copyTemplateBtn').addEventListener('click', async () => {
  const { idea, sceneCount, style } = readCommonInputs();
  if (!idea) { showStatus('⚠️ Nhập ý tưởng trước đã.', 'error'); return; }
  try {
    await navigator.clipboard.writeText(buildTemplate(idea, sceneCount, style));
    showStatus('✅ Đã copy prompt mẫu. Dán vào Claude Desktop / claude.ai, rồi copy JSON kết quả dán vào ô bên dưới.', 'success');
  } catch (e) {
    showStatus('❌ Không copy được vào clipboard: ' + e.message, 'error');
  }
});

// Chế độ A: parse kết quả dán → dựng hàng đợi
$('parseBtn').addEventListener('click', async () => {
  try {
    const prompts = parsePrompts($('pasteInput').value);
    const { delaySeconds } = readCommonInputs();
    const res = await send({ action: 'setQueue', prompts, delaySeconds });
    if (!res.success) throw new Error(res.error);
    renderQueue(res.queue);
    showStatus(`✅ Đã tạo hàng đợi ${prompts.length} cảnh. Bấm ▶ Chạy để bắt đầu.`, 'success');
  } catch (e) {
    showStatus('❌ ' + e.message, 'error');
  }
});

// Chế độ B: sinh prompt bằng API
$('generateBtn').addEventListener('click', async () => {
  const { idea, sceneCount, style, delaySeconds } = readCommonInputs();
  if (!idea) { showStatus('⚠️ Nhập ý tưởng trước đã.', 'error'); return; }
  $('generateBtn').disabled = true;
  showStatus('⏳ Đang gọi Claude sinh ' + sceneCount + ' scene prompts...', 'loading');
  try {
    const res = await send({ action: 'generatePrompts', idea, sceneCount, style, delaySeconds });
    if (!res.success) throw new Error(res.error);
    renderQueue(res.queue);
    showStatus(`✅ Claude đã sinh ${res.queue.items.length} cảnh. Bấm ▶ Chạy để bắt đầu.`, 'success');
  } catch (e) {
    showStatus('❌ ' + e.message, 'error');
  } finally {
    $('generateBtn').disabled = false;
  }
});

// Điều khiển hàng đợi — disable nút khi request đang bay để tránh double-click
// (background cũng tự chặn, đây là lớp bảo vệ thứ 2 phía UI)
async function controlAction(btnId, msg, onOk) {
  const btn = $(btnId);
  btn.disabled = true;
  try {
    const res = await send(msg);
    if (res && res.success) onOk(res);
    else showStatus('❌ ' + (res?.error || 'Không rõ lỗi'), 'error');
  } catch (e) {
    showStatus('❌ Lỗi kết nối background: ' + e.message, 'error');
  } finally {
    btn.disabled = false;
    refreshQueue();
  }
}

$('startBtn').addEventListener('click', () => {
  showStatus('⏳ Đang mở tab Flow và bắt đầu điền...', 'loading');
  controlAction('startBtn', { action: 'startQueue' }, () =>
    showStatus('▶ Đang chạy. Có thể đóng popup — hàng đợi vẫn tiếp tục.', 'success'));
});

$('stopBtn').addEventListener('click', () =>
  controlAction('stopBtn', { action: 'stopQueue' }, () =>
    showStatus('⏸ Đã dừng. Bấm ▶ Tiếp tục để chạy tiếp các cảnh còn chờ.', 'success')));

$('retryBtn').addEventListener('click', () =>
  controlAction('retryBtn', { action: 'retryErrors' }, () =>
    showStatus('🔁 Đã đặt lại các cảnh lỗi về chờ gửi. Bấm nút ▶ để chạy lại.', 'success')));

$('clearBtn').addEventListener('click', () =>
  controlAction('clearBtn', { action: 'clearQueue' }, () => {
    renderQueue(null);
    showStatus('🗑 Đã xóa hàng đợi.', 'success');
  }));

// Tabs A/B
function setMode(mode) {
  $('tabA').classList.toggle('active', mode === 'A');
  $('tabB').classList.toggle('active', mode === 'B');
  $('modeA').classList.toggle('hidden', mode !== 'A');
  $('modeB').classList.toggle('hidden', mode !== 'B');
}
$('tabA').addEventListener('click', () => setMode('A'));
$('tabB').addEventListener('click', () => setMode('B'));

$('openOptions').addEventListener('click', e => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

// Nghe background báo tiến độ (khi popup đang mở)
chrome.runtime.onMessage.addListener(request => {
  if (request.action === 'queueUpdated') renderQueue(request.queue);
});

// Khởi tạo: chế độ mặc định từ Options + tiến độ hiện tại + xóa badge 📥
(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  setMode((settings && settings.mode) || 'A');
  if (settings && settings.delaySeconds) $('delayInput').value = settings.delaySeconds;
  try { chrome.action.setBadgeText({ text: '' }); } catch { /* không sao */ }
  refreshQueue();
})();
