// options.js — Lưu/đọc cài đặt từ chrome.storage.local. Không hardcode key ở đâu khác.

const DEFAULTS = {
  mode: 'A',
  model: 'claude-sonnet-5',
  inputSelector: '',
  submitSelector: '',
  delaySeconds: 90,
  shotPrefix: true,
  bridgeEnabled: true,
  bridgeUrl: 'http://127.0.0.1:8765',
  bridgeAutoStart: false,
  accountLabel: ''
};

const $ = id => document.getElementById(id);

function showStatus(msg, ok) {
  const el = $('status');
  el.textContent = msg;
  el.className = ok ? 'ok' : 'err';
}

async function load() {
  const { settings, apiKey } = await chrome.storage.local.get(['settings', 'apiKey']);
  const s = Object.assign({}, DEFAULTS, settings || {});
  $('mode').value = s.mode;
  $('model').value = s.model;
  $('inputSelector').value = s.inputSelector;
  $('submitSelector').value = s.submitSelector;
  $('delaySeconds').value = s.delaySeconds;
  $('shotPrefix').checked = !!s.shotPrefix;
  $('bridgeEnabled').checked = !!s.bridgeEnabled;
  $('bridgeAutoStart').checked = !!s.bridgeAutoStart;
  $('bridgeUrl').value = s.bridgeUrl;
  $('accountLabel').value = s.accountLabel || '';
  $('apiKey').value = apiKey || '';
}

async function save() {
  const delay = parseInt($('delaySeconds').value, 10);
  const settings = {
    mode: $('mode').value,
    model: $('model').value.trim() || DEFAULTS.model,
    inputSelector: $('inputSelector').value.trim(),
    submitSelector: $('submitSelector').value.trim(),
    delaySeconds: Number.isFinite(delay) ? Math.max(30, delay) : DEFAULTS.delaySeconds,
    shotPrefix: $('shotPrefix').checked,
    bridgeEnabled: $('bridgeEnabled').checked,
    bridgeAutoStart: $('bridgeAutoStart').checked,
    bridgeUrl: $('bridgeUrl').value.trim() || DEFAULTS.bridgeUrl,
    accountLabel: $('accountLabel').value.trim()
  };
  const apiKey = $('apiKey').value.trim();
  await chrome.storage.local.set({ settings, apiKey });
  showStatus('✅ Đã lưu cài đặt.', true);
}

async function testKey() {
  const apiKey = $('apiKey').value.trim();
  if (!apiKey) { showStatus('⚠️ Nhập key vào ô trước đã.', false); return; }
  showStatus('⏳ Đang gọi Claude...', true);
  try {
    // Gửi key + model NGAY TRONG FORM để test — KHÔNG lưu vào storage trước khi
    // biết key sống (kẻo key gõ sai đè mất key đang dùng tốt).
    const res = await chrome.runtime.sendMessage({
      action: 'testApiKey',
      apiKey,
      model: $('model').value.trim() || DEFAULTS.model
    });
    if (res && res.success) showStatus(`✅ Key hoạt động. Claude trả lời: "${res.reply}"\nNhớ bấm 💾 Lưu cài đặt để dùng key này.`, true);
    else showStatus(`❌ ${res?.error || 'Không rõ lỗi'}`, false);
  } catch (e) {
    showStatus(`❌ Lỗi kết nối background: ${e.message}`, false);
  }
}

$('saveBtn').addEventListener('click', save);
$('testBtn').addEventListener('click', testKey);
load();
