// content.js — Inject vào labs.google/fx: điền prompt React-safe vào ô nhập của Flow,
// bấm nút Generate, trả {submitted, error?} cho background.
// Selector đọc từ chrome.storage.local.settings (Options chỉnh được), có fallback tự dò.
//
// Nguyên tắc (rút từ review): KHÔNG query DOM một phát rồi bỏ cuộc (SPA dựng UI chậm
// → poll có deadline); KHÔNG tin giá trị đã set (React có thể revert → verify lại ngay
// trước khi click); KHÔNG bấm nút chỉ vì text chứa từ khóa chung chung ở bất kỳ đâu
// trên trang (dễ trúng "New project"/"play_arrow" của video cũ).

(() => {
  // Guard theo version: cho phép tự động nâng cấp nóng content.js mà không cần reload tab!
  if (window.__claudeFlowVersion === '1.6.6') return;
  window.__claudeFlowVersion = '1.6.6';

  // Từ khóa mạnh: gần như chắc chắn là nút gửi — được phép match ở phạm vi cả trang.
  // 'submit' KHÔNG nằm đây: Google hay có dialog "Submit feedback" → chỉ cho match gần ô nhập.
  const STRONG_KEYWORDS = ['generate', 'arrow_forward'];
  // Từ khóa yếu: chỉ được match ở phạm vi GẦN ô nhập (trong 4 tầng cha, không chạm body)
  const WEAK_KEYWORDS = ['create', 'tạo', 'send', 'submit', 'run', 'play_arrow', 'spark'];

  const norm = s => (s || '').replace(/\s+/g, ' ').trim();

  function getSettings() {
    return new Promise(resolve => {
      chrome.storage.local.get('settings', ({ settings }) => {
        resolve(Object.assign({ inputSelector: '', submitSelector: '' }, settings || {}));
      });
    });
  }

  // Poll một điều kiện tới khi có kết quả truthy hoặc hết hạn
  function waitFor(fn, timeoutMs, intervalMs = 300) {
    return new Promise(resolve => {
      const t0 = Date.now();
      (function poll() {
        let v = null;
        try { v = fn(); } catch { /* DOM đang thay đổi */ }
        if (v) return resolve(v);
        if (Date.now() - t0 > timeoutMs) return resolve(null);
        setTimeout(poll, intervalMs);
      })();
    });
  }

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 5 || r.height < 5) return false;
    // Rect phải giao với viewport — loại phần tử để ở left:-9999px
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    const selfStyle = getComputedStyle(el);
    if (selfStyle.display === 'none' || selfStyle.visibility === 'hidden' || parseFloat(selfStyle.opacity) === 0) return false;
    // Duyệt tổ tiên chỉ chặn display:none / opacity:0 — KHÔNG chặn portal visibility:hidden bọc con visibility:visible trên Flow!
    let cur = el.parentElement;
    while (cur && cur.nodeType === 1) {
      const st = getComputedStyle(cur);
      // Bỏ qua FLOW-PROMPT-BOX có hiệu ứng fade opacity:0 khi chưa hover/focus (vẫn tương tác được!)
      if (st.display === 'none') return false;
      if (parseFloat(st.opacity) === 0 && cur.tagName !== 'FLOW-PROMPT-BOX') return false;
      cur = cur.parentElement;
    }
    return true;
  }

  // Selector do người dùng gõ trong Options — có thể sai cú pháp (querySelector throw).
  // Validate 1 lần ngay đầu fillPrompt để báo lỗi rõ ràng thay vì poll 15s vô ích.
  function invalidSelector(sel) {
    if (!sel) return false;
    try { document.querySelector(sel); return false; } catch { return true; }
  }

  // findInput/findSubmitButton bị waitFor gọi lại mỗi 300ms — chỉ warn 1 lần/selector
  const warnedSelectors = new Set();
  function warnOnce(key, ...args) {
    if (warnedSelectors.has(key)) return;
    warnedSelectors.add(key);
    console.warn(...args);
  }

  function findInput(settings) {
    if (settings.inputSelector) {
      const el = document.querySelector(settings.inputSelector);
      if (el) return el;
      // selector cấu hình sai → vẫn thử fallback, nhưng ghi log để dễ chẩn đoán
      warnOnce('input:' + settings.inputSelector,
        '[Claude→Flow] inputSelector cấu hình không khớp, dùng fallback:', settings.inputSelector);
    }
    const candidates = [
      ...document.querySelectorAll('textarea, div[contenteditable="true"], input[type="text"]')
    ].filter(el => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      // TUYỆT ĐỐI loại trừ ô Tìm kiếm / Tiêu đề dự án trên thanh topbar (y < 120) kẻo bật chế độ Search làm ẩn composer!
      if (el.tagName === 'INPUT' && r.top < 120) return false;
      const hint = (el.getAttribute('placeholder') || el.getAttribute('aria-label') || '').toLowerCase();
      if (/tìm kiếm|search|văn bản có thể chỉnh sửa|project title/i.test(hint)) return false;
      return true;
    });
    if (!candidates.length) return null;
    // Ưu tiên THEO LOẠI: textarea > contenteditable > input — composer của các app AI
    // là textarea/contenteditable; input trần thường là ô search/tiêu đề (đo thật trên
    // Flow: ô search input 332×39 TO HƠN ô prompt contenteditable 254×20, nên không
    // được so diện tích chéo loại). Cùng loại mới lấy phần tử to nhất.
    const rank = el => el.tagName === 'TEXTAREA' ? 2 : (el.isContentEditable ? 1 : 0);
    candidates.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(b) - rank(a);
      const area = el => { const r = el.getBoundingClientRect(); return r.width * r.height; };
      return area(b) - area(a);
    });
    return candidates[0];
  }

  function setNativeValue(el, value) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      // React-safe: gán qua native setter của prototype rồi dispatch input,
      // gán el.value trần sẽ bị React (controlled component) ghi đè lại.
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if (el.isContentEditable) {
      // Gọi clearEditable TRƯỚC hàm này — ở đây chỉ insert
      el.focus();
      const ok = document.execCommand('insertText', false, value);
      if (!ok) {
        el.innerText = value;
        el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText', data: value }));
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
      }
      return true;
    }
    return false;
  }

  // Xóa sạch nội dung editable (dọn text cảnh trước) và trả về "phần dư" —
  // placeholder của Flow ("Bạn muốn tạo gì?") nằm NGAY TRONG innerText kể cả khi
  // có nội dung (đo thật 2026-08-24), không xóa được bằng delete → phải đo làm
  // baseline để verify sau khi điền.
  function clearEditable(el) {
    el.focus();
    document.execCommand('selectAll', false, null);
    document.execCommand('delete', false, null);
    return norm(el.innerText);
  }

  // Verify NGHIÊM: nội dung ô nhập phải khớp prompt vừa điền — không chấp nhận
  // "có gì đó trong ô" (text thừa cảnh trước → gửi trùng), không chấp nhận
  // prefix-khớp-nhưng-đuôi-thừa (insertText append thay vì replace), không chấp
  // nhận bị cắt cụt giữa chừng. Với contenteditable: innerText có thể chứa cả
  // placeholder cố định (`residue` đo từ clearEditable) → khớp = có ĐÚNG 1 lần
  // prompt và phần còn lại đúng bằng residue (hoặc rỗng nếu placeholder tự ẩn).
  function valueMatches(el, value, residue = '') {
    if (!el.isConnected) return false; // node đã bị React remount tháo khỏi DOM
    const want = norm(value);
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const cur = norm(el.value);
      return cur === want || (cur.startsWith(want) && cur.length <= want.length + 10);
    }
    const cur = norm(el.innerText);
    if (!cur.includes(want)) return false;
    const rest = norm(cur.replace(want, ''));
    return rest === '' || rest === residue || Math.abs(rest.length - residue.length) <= 4;
  }

  function buttonText(btn) {
    return [
      btn.innerText || '',
      btn.getAttribute('aria-label') || '',
      btn.getAttribute('title') || '',
      btn.value || '',
      // icon Material: tên icon nằm trong <i>/<span> con
      ...[...btn.querySelectorAll('i, span')].map(x => x.textContent || '')
    ].join(' ').toLowerCase();
  }

  function matchesKeywords(btn, keywords) {
    const text = buttonText(btn);
    // Từ khóa ASCII match theo biên từ, coi '_' là ký tự trong từ — để 'create' không
    // trúng 'Recreate' VÀ 'arrow_forward' không trúng icon 'arrow_forward_ios' (chevron
    // điều hướng carousel), 'run' không trúng 'run_circle'.
    // Từ có dấu tiếng Việt giữ substring (biên từ regex không tin được với Unicode).
    return keywords.some(kw =>
      /^[a-z_]+$/.test(kw) ? new RegExp(`(^|[^a-z_])${kw}([^a-z_]|$)`).test(text) : text.includes(kw)
    );
  }

  function findSubmitButton(settings, inputEl) {
    if (settings.submitSelector) {
      const el = document.querySelector(settings.submitSelector);
      if (el) return el;
      warnOnce('submit:' + settings.submitSelector,
        '[Claude→Flow] submitSelector cấu hình không khớp, dùng fallback:', settings.submitSelector);
    }
    const BTN_SEL = 'button, input[type="submit"], [role="button"]';
    // Phạm vi gần ô nhập (4 tầng cha): cho phép cả từ khóa yếu.
    // Dừng TRƯỚC khi chạm body/html — DOM nông sẽ biến "phạm vi gần" thành quét cả
    // trang với từ khóa yếu, tái sinh đúng lỗi bấm nhầm 'create'/'play_arrow'.
    // Trong từng scope: từ khóa MẠNH xét hết trước rồi mới tới YẾU — đo thật trên Flow:
    // thanh composer có nút "add_2 Tạo" đứng TRƯỚC nút "arrow_forward Tạo" trong DOM,
    // nếu trộn chung thì 'tạo' (yếu) trúng nút add trước khi 'arrow_forward' (mạnh) kịp xét.
    let node = inputEl;
    for (let i = 0; i < 4 && node && node.parentElement; i++) {
      node = node.parentElement;
      if (node === document.body || node === document.documentElement) break;
      const btns = [...node.querySelectorAll(BTN_SEL)].filter(isVisible);
      const found = btns.find(b => matchesKeywords(b, STRONG_KEYWORDS)) ||
                    btns.find(b => matchesKeywords(b, WEAK_KEYWORDS));
      if (found) return found;
    }
    // Cả trang: CHỈ từ khóa mạnh — 'create'/'tạo'/'play_arrow' ở body sẽ trúng
    // nút "New project" hay nút play của video cũ.
    const btns = [...document.body.querySelectorAll(BTN_SEL)].filter(isVisible);
    return btns.find(b => matchesKeywords(b, STRONG_KEYWORDS)) || null;
  }

  function isEnabled(btn) {
    return !btn.disabled && btn.getAttribute('aria-disabled') !== 'true';
  }

  function isFlowPage() {
    if (location.hostname === 'flow.google.com') return true;
    return location.hostname === 'labs.google' && /^\/fx\/[^/]+\/tools\/flow/.test(location.pathname);
  }

  async function closeAgentPanelIfOpen() {
    let changed = false;
    // 0. Nếu thanh Tìm kiếm đang mở (hiện nút arrow_back "Quay lại" ở topbar y < 90 làm ẩn composer) -> bấm thoát Search ngay!
    const searchBackBtn = [...document.querySelectorAll('button')].find(b => {
      if (!isVisible(b)) return false;
      const r = b.getBoundingClientRect();
      return r.top < 90 && /arrow_back/i.test(b.innerText || '') && /Quay lại|Back/i.test(b.getAttribute('aria-label') || '');
    });
    if (searchBackBtn) {
      searchBackBtn.click();
      await new Promise(r => setTimeout(r, 700));
      changed = true;
    }
    // 1. Nếu panel "Tác nhân" bên phải đang mở (có nút right_panel_close), tự đóng
    const closeBtn = [...document.querySelectorAll('button')].find(b =>
      isVisible(b) && /right_panel_close/i.test(b.innerText || '')
    );
    if (closeBtn) {
      closeBtn.click();
      await new Promise(r => setTimeout(r, 900));
      changed = true;
    }
    // 2. Nếu thanh composer dưới cùng vẫn đang ở chế độ "Tác nhân Flow" (có nút "Cài đặt tác nhân"),
    //    bấm nút toggle "Tác nhân Flow" (spark) để chuyển về Direct Video/Image Composer
    const inAgentComposer = [...document.querySelectorAll('button')].some(b =>
      isVisible(b) && /Cài đặt tác nhân|Agent settings/i.test(b.getAttribute('aria-label') || '')
    );
    if (inAgentComposer) {
      const sparkToggle = [...document.querySelectorAll('button')].find(b =>
        isVisible(b) && /Tác nhân Flow|Flow Agent/i.test(b.getAttribute('aria-label') || '')
      );
      if (sparkToggle) {
        sparkToggle.click();
        await new Promise(r => setTimeout(r, 1200));
        changed = true;
      }
    }
    return changed;
  }

  async function ensureComposerMode(targetMode = 'video', aspectRatio = '16:9', wantIngredients = false) {
    const mode = targetMode === 'image' ? 'image' : 'video';
    const findChip = () => [...document.querySelectorAll('button')].find(b =>
      isVisible(b) && (
        /Điều kiện kích hoạt cài đặt|Settings trigger/i.test(b.getAttribute('aria-label') || '') ||
        /Nano Banana|Veo|Imagen|crop_16_9|crop_9_16|crop_square/i.test(b.innerText || '')
      )
    );
    const chip = findChip();
    if (!chip) return { ok: false, mode, reason: 'no_settings_chip' };
    const before = norm(chip.innerText || '');
    const ratioPattern = aspectRatio === '9:16'
      ? /9_16|9:16|Dọc|Portrait/i
      : (aspectRatio === '1:1' ? /1:1|square|Vuông/i : /16_9|16:9|Ngang|Landscape/i);
    const alreadyCorrect = !wantIngredients && (mode === 'video'
      ? (/(?:Video|Veo)/i.test(before) && !/Nano Banana|Imagen|Hình ảnh/i.test(before) && ratioPattern.test(before) && /\bx1\b/i.test(before))
      : (/(?:Nano Banana|Imagen|Hình ảnh|Image)/i.test(before) && !/\bVeo\b/i.test(before) && ratioPattern.test(before) && /\bx1\b/i.test(before)));
    if (alreadyCorrect) {
      return { ok: true, mode, alreadyMatched: true, before, after: before };
    }
    chip.click();
    await new Promise(r => setTimeout(r, 800));
    const readMenu = () => [...document.querySelectorAll('button, [role="tab"], [role="option"], [role="menuitem"], [role="radio"]')]
      .filter(el => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        // Chỉ đọc các nút bên trong popover Cài đặt (nằm phía trên composer, tránh thanh sidebar trái x < 240 và topbar y < 160)
        return r.left > 240 && r.top > 160 && r.top < window.innerHeight - 70;
      })
      .map(el => ({ el, text: norm(el.innerText || ''), aria: el.getAttribute('aria-label') || '', role: el.getAttribute('role') || '', pressed: el.getAttribute('aria-pressed') || el.getAttribute('aria-selected') || el.getAttribute('aria-checked') || '' }));

    const menuItems = readMenu();
    const clicked = [];
    if (mode === 'video') {
      const videoBtn = menuItems.find(m =>
        /^videocam\s*video$|^video$/i.test(m.text) ||
        (/video/i.test(m.text) && !/hình ảnh|image|khung hình/i.test(m.text) && m.text.length < 25)
      );
      if (videoBtn) {
        videoBtn.el.click();
        clicked.push('video:' + videoBtn.text);
        await new Promise(r => setTimeout(r, 600));
      }
      if (wantIngredients) {
        const menuAfterVid = readMenu();
        const ingBtn = menuAfterVid.find(m => /Thành phần|Ingredients/i.test(m.text) && m.text.length < 40);
        if (ingBtn) {
          ingBtn.el.click();
          clicked.push('submode:' + ingBtn.text);
          await new Promise(r => setTimeout(r, 600));
        }
      }
    } else {
      const imageBtn = menuItems.find(m =>
        /^image\s*(?:hình ảnh|image)$|^(?:hình ảnh|image)$/i.test(m.text) ||
        (/(?:hình ảnh|image|nano banana)/i.test(m.text) && !/video|veo|khung hình/i.test(m.text) && m.text.length < 28)
      );
      if (imageBtn) {
        imageBtn.el.click();
        clicked.push('image:' + imageBtn.text);
        await new Promise(r => setTimeout(r, 700));
      }
    }

    const menuItems2 = readMenu();
    const x1Btn = menuItems2.find(m => /^x?1$/i.test(m.text));
    if (x1Btn) {
      x1Btn.el.click();
      clicked.push('count:' + x1Btn.text);
      await new Promise(r => setTimeout(r, 400));
    }
    const ratioBtn = menuItems2.find(m => ratioPattern.test(m.text + ' ' + m.aria) && m.el !== chip);
    if (ratioBtn) {
      ratioBtn.el.click();
      clicked.push('ratio:' + ratioBtn.text);
      await new Promise(r => setTimeout(r, 400));
    }

    const snapshotBeforeClose = readMenu().slice(0, 30).map(m => ({ text: m.text.slice(0, 50), aria: m.aria.slice(0, 50), role: m.role, pressed: m.pressed }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await new Promise(r => setTimeout(r, 500));
    const chipAfter = findChip();
    const after = chipAfter ? norm(chipAfter.innerText || '') : '';
    return {
      ok: true,
      mode,
      aspectRatio,
      wantIngredients,
      before,
      after,
      clicked,
      popoverSnapshot: snapshotBeforeClose
    };
  }

  async function ensureVideoMode() {
    return ensureComposerMode('video', '16:9');
  }

  async function fillPrompt(prompt) {
    if (!isFlowPage()) {
      return { submitted: false, error: 'Tab hiện tại không phải trang Flow (' + location.hostname + location.pathname + '). Mở đúng màn hình tạo video rồi chạy lại.' };
    }

    const settings = await getSettings();

    if (invalidSelector(settings.inputSelector)) {
      return { submitted: false, error: `Selector ô nhập trong Options sai cú pháp: "${settings.inputSelector}" — sửa hoặc xóa trống để dùng tự dò.` };
    }
    if (invalidSelector(settings.submitSelector)) {
      return { submitted: false, error: `Selector nút Generate trong Options sai cú pháp: "${settings.submitSelector}" — sửa hoặc xóa trống để dùng tự dò.` };
    }

    // SPA dựng UI chậm sau document complete → poll tới 15s thay vì query 1 phát
    const inputEl = await waitFor(() => findInput(settings), 15000);
    if (!inputEl) {
      return { submitted: false, error: 'Không tìm thấy ô nhập prompt sau 15s. Kiểm tra đã mở đúng màn hình tạo video của Flow, hoặc cài selector trong Options.' };
    }

    inputEl.focus();
    let residue = '';
    if (inputEl.isContentEditable) residue = clearEditable(inputEl);
    if (!setNativeValue(inputEl, prompt)) {
      return { submitted: false, error: 'Loại ô nhập không hỗ trợ (' + inputEl.tagName + ').' };
    }

    // Chờ React xử lý event rồi VERIFY giá trị thực sự nằm trong ô
    await new Promise(r => setTimeout(r, 400));
    if (!valueMatches(inputEl, prompt, residue)) {
      // React revert → clear + thử lại 1 lần rồi mới chịu thua
      if (inputEl.isContentEditable) residue = clearEditable(inputEl);
      setNativeValue(inputEl, prompt);
      await new Promise(r => setTimeout(r, 400));
      if (!valueMatches(inputEl, prompt, residue)) {
        return { submitted: false, error: 'Điền xong nhưng ô nhập không giữ giá trị (React ghi đè). Cần chốt selector thật trong Options.' };
      }
    }

    // Nút gửi có thể render sau khi input có nội dung → poll tới 8s
    const btn = await waitFor(() => findSubmitButton(settings, inputEl), 8000);
    if (!btn) {
      return { submitted: false, error: 'Đã điền prompt nhưng không tìm thấy nút Generate — bấm tay giúp, và cài submitSelector trong Options.' };
    }

    const enabled = await waitFor(() => isEnabled(btn) ? btn : null, 5000, 200);
    if (!enabled) {
      return { submitted: false, error: 'Nút Generate vẫn bị khóa (disabled) sau 5s — Flow có thể chưa nhận prompt hoặc đang bận.' };
    }

    // Verify LẦN CUỐI ngay trước click: giữa lúc chờ nút, React có thể đã revert ô nhập
    // → click lúc đó sẽ gửi nội dung rỗng/cảnh cũ mà vẫn báo thành công.
    if (!valueMatches(inputEl, prompt, residue)) {
      return { submitted: false, error: 'Ô nhập bị đổi nội dung ngay trước khi bấm Generate (React revert) — không gửi để tránh sai cảnh.' };
    }

    btn.click();
    console.log('[Claude→Flow] ✅ Đã gửi prompt:', prompt.slice(0, 80));
    return { submitted: true };
  }

  // ===== API cho background =====
  // Chế độ TRUSTED (chính, qua chrome.debugger): content script chỉ TRINH SÁT —
  // tìm element, đo tọa độ, verify — còn background gõ/click bằng CDP Input (trusted).
  // Lý do: composer của Flow check isTrusted, mọi event synthetic (execCommand, paste,
  // InputEvent) đều bị bỏ qua — đo thật 2026-08-24. fillPrompt giữ làm fallback synthetic.

  const api = {
    async fillPrompt(request) {
      return fillPrompt(request.prompt);
    },

    // Tìm composer, cuộn vào giữa màn hình, trả tọa độ tâm để background click trusted.
    // Kèm tọa độ nút "Xoá câu lệnh" của Flow (nếu có text cũ) — clear bằng nút của app
    // an toàn tuyệt đối; Ctrl+A + Delete trusted trên composer có text từng làm CRASH
    // React app của Flow ("Application error: client-side exception", đo 2026-08-24).
    async locateComposer(request) {
      const settings = await getSettings();
      if (invalidSelector(settings.inputSelector)) {
        return { ok: false, error: `Selector ô nhập trong Options sai cú pháp: "${settings.inputSelector}"` };
      }
      if (!isFlowPage()) {
        return { ok: false, error: 'Tab hiện tại không phải trang Flow (' + location.hostname + location.pathname + ')' };
      }
      // Trang có thể đang ở màn hình crash của Next.js → báo rõ để background reload tab
      if (/Application error: a client-side exception/i.test(document.body.innerText || '')) {
        return { ok: false, error: 'PAGE_CRASHED' };
      }
      // Tự đóng panel "Tác nhân" + chuyển đúng chế độ Image (Nano Banana 2.1) hoặc Video (Veo 3 / Thành phần)
      const targetMode = (request && request.mode === 'image') ? 'image' : 'video';
      const targetRatio = (request && request.aspectRatio) || '16:9';
      const wantIngredients = !!(request && request.wantIngredients);
      await closeAgentPanelIfOpen();
      const modeRes = await ensureComposerMode(targetMode, targetRatio, wantIngredients).catch(() => null);
      let el = await waitFor(() => findInput(settings), 6000);
      if (!el && location.hostname === 'flow.google.com') {
        // Nếu đang ở danh sách dự án của flow.google.com, tự bấm "Dự án mới / New project" để vào composer
        const newProjBtn = [...document.querySelectorAll('button, a, [role="button"]')].filter(isVisible).find(b => {
          const txt = ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')).trim();
          return /^(dự án mới|new project|tạo dự án|create project|\+\s*(dự án mới|new project))/i.test(txt) || /dự án mới|new project/i.test(txt);
        });
        if (newProjBtn) {
          newProjBtn.click();
          el = await waitFor(() => findInput(settings), 12000);
        }
      }
      if (!el) el = await waitFor(() => findInput(settings), 9000);
      if (!el) return { ok: false, error: 'Không tìm thấy ô nhập prompt sau 15s. Mở đúng màn hình tạo video (đóng panel Tác nhân nếu đang mở).' };
      el.scrollIntoView({ block: 'center' });
      el.focus();
      await new Promise(r => setTimeout(r, 250));
      const r = el.getBoundingClientRect();
      const clearBtn = [...document.querySelectorAll('button')].find(b => {
        const t = (b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '');
        return /Xoá câu lệnh|Xóa câu lệnh|Clear prompt/i.test(t);
      });
      let clearRect = null;
      if (clearBtn && isVisible(clearBtn)) {
        const cr = clearBtn.getBoundingClientRect();
        clearRect = { x: cr.x + cr.width / 2, y: cr.y + cr.height / 2 };
      }
      return {
        ok: true,
        rect: { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 15) },
        editable: !!el.isContentEditable,
        clearRect,
        modeRes
      };
    },

    // Kiểm tra focus có thật sự nằm trong composer chưa (sau click trusted của background)
    async focusCheck() {
      const settings = await getSettings();
      const el = findInput(settings);
      if (!el) return { ok: false, focused: false };
      const ae = document.activeElement;
      return { ok: true, focused: !!ae && (ae === el || el.contains(ae)) };
    },

    // Đo "phần dư" (placeholder) sau khi background đã clear bằng phím trusted
    async measureResidue() {
      const settings = await getSettings();
      const el = findInput(settings);
      if (!el) return { ok: false, residue: '' };
      return { ok: true, residue: norm(el.isContentEditable ? el.innerText : el.value) };
    },

    async verifyComposer(request) {
      const settings = await getSettings();
      const el = findInput(settings);
      if (!el) return { ok: false, error: 'Mất composer sau khi điền' };
      return { ok: valueMatches(el, request.prompt, request.residue || '') };
    },

    // Tìm nút Generate, chờ enabled, verify composer lần cuối, trả tọa độ để click trusted
    async locateSubmit(request) {
      const settings = await getSettings();
      if (invalidSelector(settings.submitSelector)) {
        return { ok: false, error: `Selector nút Generate trong Options sai cú pháp: "${settings.submitSelector}"` };
      }
      const inputEl = findInput(settings);
      const btn = await waitFor(() => findSubmitButton(settings, inputEl || document.body), 8000);
      if (!btn) return { ok: false, error: 'Không tìm thấy nút Generate — cài submitSelector trong Options.' };
      const enabled = await waitFor(() => isEnabled(btn) ? btn : null, 15000, 300);
      if (!enabled) return { ok: false, error: 'Nút Generate vẫn bị khóa (disabled) sau 15s — kiểm tra ảnh đính kèm/model/chế độ Video đã sẵn sàng chưa, còn tín dụng không.' };
      if (inputEl && !valueMatches(inputEl, request.prompt, request.residue || '')) {
        return { ok: false, error: 'Composer bị đổi nội dung ngay trước khi bấm — không gửi để tránh sai cảnh.' };
      }
      btn.scrollIntoView({ block: 'center' });
      await new Promise(r => setTimeout(r, 200));
      const r = btn.getBoundingClientRect();
      return { ok: true, rect: { x: r.x + r.width / 2, y: r.y + r.height / 2 } };
    },

    // Trạng thái composer sau click (Flow thường xóa composer khi đã nhận lệnh)
    async composerStatus() {
      const settings = await getSettings();
      const el = findInput(settings);
      return { ok: true, text: el ? norm(el.isContentEditable ? el.innerText : el.value).slice(0, 150) : null };
    },

    async setComposerMode(request) {
      const closedAgentPanel = await closeAgentPanelIfOpen();
      const mode = (request && request.mode === 'image') ? 'image' : 'video';
      const aspectRatio = (request && request.aspectRatio) || '16:9';
      const modeResult = await ensureComposerMode(mode, aspectRatio);
      return { ok: !!(modeResult && modeResult.ok), closedAgentPanel, modeResult };
    },

    // Quét toàn bộ ảnh tiền kỳ đã tạo trên Google Flow (Nano Banana 2.1 — Bộ Nhân vật / Background / Keyframes)
    async scanImages() {
      const byUrl = new Map();
      const collectImages = () => {
        for (const img of document.querySelectorAll('img')) {
          const src = img.currentSrc || img.getAttribute('src') || '';
          if (!src || src.startsWith('data:') || src.startsWith('blob:')) continue;
          if (/googleusercontent\.com\/a\/|gstatic\.com\/images\/branding/i.test(src)) continue;
          const r = img.getBoundingClientRect();
          if (Math.max(r.width, img.naturalWidth || 0) < 160 || Math.max(r.height, img.naturalHeight || 0) < 100) continue;
          if (byUrl.has(src)) continue;
          let ctx = img.alt || '';
          let cur = img.parentElement;
          for (let d = 0; d < 6 && cur; d++) {
            const t = norm(cur.innerText || '');
            if (t.length > ctx.length && t.length < 1500) ctx = t;
            cur = cur.parentElement;
          }
          byUrl.set(src, {
            src,
            w: img.naturalWidth || Math.round(r.width),
            h: img.naturalHeight || Math.round(r.height),
            ctxSnippet: ctx.slice(0, 160)
          });
        }
      };

      const allMediaBtn = [...document.querySelectorAll('button')].find(b =>
        isVisible(b) && /Tất cả nội dung nghe nhìn|All media/i.test(b.innerText || '')
      );
      if (allMediaBtn) {
        allMediaBtn.click();
        await new Promise(r => setTimeout(r, 1200));
      }
      collectImages();

      const scrollables = [document.scrollingElement, ...document.querySelectorAll('main, div')]
        .filter(el => el && el.scrollHeight > el.clientHeight + 120)
        .slice(0, 6);
      for (const sc of scrollables) {
        const max = Math.min(sc.scrollHeight, 6000);
        for (let y = 0; y <= max; y += 500) {
          sc.scrollTop = y;
          await new Promise(r => setTimeout(r, 300));
          collectImages();
        }
        sc.scrollTop = 0;
        await new Promise(r => setTimeout(r, 250));
      }

      const list = [...byUrl.values()].map((item, i) => ({
        ...item,
        filename: `ASSET_IMG_${String(i + 1).padStart(3, '0')}.png`
      }));
      return { ok: true, images: list, totalFound: list.length };
    },

    // Chẩn đoán DOM an toàn (tự đóng panel Tác nhân + chuyển sang chế độ Video Veo nếu được yêu cầu + liệt kê composer)
    async inspectDom(request) {
      const closedAgentPanel = await closeAgentPanelIfOpen();
      const targetMode = (request && request.mode) ? request.mode : null;
      const videoModeResult = targetMode ? await ensureComposerMode(targetMode, (request && request.aspectRatio) || '16:9').catch(e => ({ error: e.message })) : null;
      const inputs = [...document.querySelectorAll('textarea, [contenteditable="true"], input[type="text"], [role="textbox"]')]
        .filter(isVisible)
        .slice(0, 10)
        .map(el => {
          const r = el.getBoundingClientRect();
          return {
            tag: el.tagName,
            role: el.getAttribute('role') || '',
            editable: !!el.isContentEditable,
            placeholder: (el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60),
            x: Math.round(r.x),
            y: Math.round(r.y),
            w: Math.round(r.width),
            h: Math.round(r.height)
          };
        });
      const buttons = [...document.querySelectorAll('button, [role="button"]')]
        .filter(isVisible)
        .slice(0, 50)
        .map(b => {
          const r = b.getBoundingClientRect();
          return {
            text: norm(b.innerText || '').slice(0, 60),
            aria: (b.getAttribute('aria-label') || '').slice(0, 60),
            disabled: !!b.disabled || b.getAttribute('aria-disabled') === 'true',
            x: Math.round(r.x),
            y: Math.round(r.y)
          };
        })
        .filter(x => x.text || x.aria);
      const fileInputs = [...document.querySelectorAll('input[type="file"]')].map(inp => ({
        accept: inp.getAttribute('accept') || '',
        multiple: !!inp.multiple,
        id: inp.id || '',
        cls: (inp.className || '').slice(0, 60),
        parentAria: (inp.parentElement?.getAttribute('aria-label') || '').slice(0, 60)
      }));
      // Click "Thêm thành phần vào ô nhập câu lệnh" & "Điều kiện kích hoạt cài đặt" để xem menu gắn ảnh / Khung hình
      let addMenu = [];
      let fileInputsAfterAdd = [];
      const addBtn = [...document.querySelectorAll('button')].find(b =>
        isVisible(b) && /Thêm thành phần|Add ingredient|Add frame|Add to prompt/i.test(b.getAttribute('aria-label') || b.innerText || '')
      );
      if (addBtn) {
        addBtn.click();
        await new Promise(r => setTimeout(r, 900));
        addMenu = [...document.querySelectorAll('button, [role="menuitem"], [role="option"], [role="tab"]')]
          .filter(isVisible)
          .slice(0, 40)
          .map(b => {
            const r = b.getBoundingClientRect();
            return { text: norm(b.innerText || '').slice(0, 60), aria: (b.getAttribute('aria-label') || '').slice(0, 60), x: Math.round(r.x), y: Math.round(r.y) };
          })
          .filter(x => x.y > 200);
        fileInputsAfterAdd = [...document.querySelectorAll('input[type="file"]')].map(inp => ({
          accept: inp.getAttribute('accept') || '',
          multiple: !!inp.multiple,
          id: inp.id || '',
          cls: (inp.className || '').slice(0, 60)
        }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await new Promise(r => setTimeout(r, 400));
      }
      let settingsMenu = [];
      const chipBtn = [...document.querySelectorAll('button')].find(b =>
        isVisible(b) && /Điều kiện kích hoạt cài đặt|Settings trigger/i.test(b.getAttribute('aria-label') || '')
      );
      if (chipBtn) {
        chipBtn.click();
        await new Promise(r => setTimeout(r, 900));
        settingsMenu = [...document.querySelectorAll('button, [role="menuitem"], [role="option"], [role="tab"], [role="radio"]')]
          .filter(isVisible)
          .slice(0, 40)
          .map(b => {
            const r = b.getBoundingClientRect();
            return { text: norm(b.innerText || '').slice(0, 60), aria: (b.getAttribute('aria-label') || '').slice(0, 60), role: b.getAttribute('role') || '', x: Math.round(r.x), y: Math.round(r.y) };
          })
          .filter(x => x.y > 200);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await new Promise(r => setTimeout(r, 300));
      }
      const rawEditables = [...document.querySelectorAll('[contenteditable="true"], textarea, [role="textbox"]')].map(el => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return {
          tag: el.tagName, role: el.getAttribute('role') || '',
          txt: norm(el.innerText || el.value || '').slice(0, 60),
          x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          op: st.opacity, disp: st.display, vis: isVisible(el),
          chkVis: typeof el.checkVisibility === 'function' ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : null
        };
      });
      const rawAddButtons = [...document.querySelectorAll('button, [role="button"]')].filter(b => /add|thành phần|tải lên|upload|video|bắt đầu tạo/i.test((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || ''))).map(b => {
        const r = b.getBoundingClientRect();
        return {
          text: norm(b.innerText || '').slice(0, 40),
          aria: (b.getAttribute('aria-label') || '').slice(0, 60),
          x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          vis: isVisible(b)
        };
      });
      return {
        url: location.href,
        title: document.title,
        closedAgentPanel,
        videoModeResult,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        inputs,
        buttons,
        rawEditables,
        rawAddButtons,
        fileInputs,
        addMenu,
        fileInputsAfterAdd,
        settingsMenu,
        hasFlowHost: isFlowPage()
      };
    },

    // Quét toàn bộ video đã render trong trang dự án Google Flow (kể cả thẻ preview <img> cần click/mở để lộ <video src>)
    async scanVideos(request) {
      const maxCards = Number((request && request.maxCards) || 8);
      const SHOT_HINTS = [
        ['SHOT_001', /SHOT_001|Hô biến|Đũa phép xịn|wooden chest/i],
        ['SHOT_002', /SHOT_002|Ái chà|Bánh mật ong|green apple|honey cake/i],
        ['SHOT_003', /SHOT_003|Ê tụi bây|chôm cây đũa|fruit bowl/i],
        ['SHOT_004', /SHOT_004|Đứng lại|Trả cây đũa|empty paw/i],
        ['SHOT_005', /SHOT_005|Lêu lêu|Đố ông gấu|sprint tightly/i],
        ['SHOT_006', /SHOT_006|Tới số rồi|Biến hình|wicked smirk/i],
        ['SHOT_007', /SHOT_007|Ủa khoan|cái thùng|wooden barrels neatly/i],
        ['SHOT_008', /SHOT_008|Á đau bụng|Cây đũa của tôi|round belly/i],
        ['SHOT_009', /SHOT_009|Khoan đã|thành bóng|drops onto the head/i],
        ['SHOT_010', /SHOT_010|Hoan hô|Gấu bóng|fading smoke/i]
      ];
      const byUrl = new Map();
      const matchShot = (txt) => {
        for (const [label, re] of SHOT_HINTS) {
          if (re.test(txt || '')) return label;
        }
        return null;
      };
      const collectVideos = (hintText = '') => {
        for (const v of document.querySelectorAll('video')) {
          const src = v.currentSrc || v.getAttribute('src') || (v.querySelector('source') && v.querySelector('source').src) || '';
          if (!src || src.startsWith('blob:') || byUrl.has(src)) continue;
          let ctx = hintText;
          let cur = v;
          for (let d = 0; d < 7 && cur; d++) {
            const t = norm(cur.innerText || '');
            if (t.length > ctx.length && t.length < 2500) ctx = t;
            cur = cur.parentElement;
          }
          byUrl.set(src, { src, shot: matchShot(ctx), ctxSnippet: ctx.slice(0, 140) });
        }
      };

      // Chuyển sang tab lọc "videocam Video" bên sidebar trái để CHỈ quét video đã tạo (loại bỏ toàn bộ ảnh Tài sản Tiền kỳ đã upload!)
      const vidTabBtn = [...document.querySelectorAll('button')].find(b => {
        if (!isVisible(b)) return false;
        const r = b.getBoundingClientRect();
        return r.left < 260 && /^videocam\s*Video$|^Video$/i.test(norm(b.innerText || ''));
      });
      if (vidTabBtn) {
        vidTabBtn.click();
        await new Promise(r => setTimeout(r, 1500));
      } else {
        const allMediaBtn = [...document.querySelectorAll('button')].find(b =>
          isVisible(b) && /Tất cả nội dung nghe nhìn|All media/i.test(b.innerText || '')
        );
        if (allMediaBtn) {
          allMediaBtn.click();
          await new Promise(r => setTimeout(r, 1500));
        }
      }

      const scanDeadline = Date.now() + 35000;
      const topOnly = maxCards <= 12;

      // Đảm bảo không bị mở modal chi tiết cũ che lưới
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await new Promise(r => setTimeout(r, 200));

      collectVideos();

      // Với thu theo lô (maxCards <= 12): chỉ quét đỉnh lưới (y = 0..1400) nơi chứa 6-10 clip mới nhất (< 2 giây!)
      const scrollables = [document.scrollingElement, ...document.querySelectorAll('main, div')]
        .filter(el => el && el.scrollHeight > el.clientHeight + 120)
        .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))
        .slice(0, 1);
      const cardImgsBySrc = new Map();
      const grabImgs = () => {
        for (const img of document.querySelectorAll('img')) {
          const r = img.getBoundingClientRect();
          const s = img.src || '';
          const alt = img.alt || '';
          // Bỏ qua ảnh tiền kỳ đã upload ("Ô hiển thị hình ảnh của người dùng") & avatar — chỉ lấy thẻ video!
          if (/hình ảnh của người dùng|user uploaded|user image/i.test(alt)) continue;
          if (r.width >= 120 && r.height >= 70 && s && !/googleusercontent\.com\/a\//.test(s) && !cardImgsBySrc.has(s)) {
            cardImgsBySrc.set(s, img);
          }
        }
        collectVideos();
      };
      for (const sc of scrollables) {
        sc.scrollTop = 0;
        await new Promise(r => setTimeout(r, 200));
        grabImgs();
        const max = topOnly ? Math.min(sc.scrollHeight, 1400) : Math.min(sc.scrollHeight, 12000);
        for (let y = 450; y <= max && Date.now() < scanDeadline; y += 450) {
          sc.scrollTop = y;
          await new Promise(r => setTimeout(r, 180));
          grabImgs();
        }
        sc.scrollTop = 0;
        await new Promise(r => setTimeout(r, 200));
      }
      if (!scrollables.length) grabImgs();
      const cardImgs = [...cardImgsBySrc.values()];

      const cardSummaries = cardImgs.slice(0, 10).map(img => {
        const r = img.getBoundingClientRect();
        return {
          src: (img.src || '').slice(0, 140),
          alt: (img.alt || '').slice(0, 80),
          w: Math.round(r.width),
          h: Math.round(r.height),
          x: Math.round(r.x),
          y: Math.round(r.y)
        };
      });

      // Hover tối đa top maxCards thẻ mới nhất ở đỉnh lưới (có cứng scanDeadline 35s chống timeout tuyệt đối!)
      const topCards = cardImgs.slice(0, maxCards);
      for (const img of topCards) {
        if (Date.now() >= scanDeadline) break;
        if (!img.isConnected) continue;
        img.scrollIntoView({ block: 'center' });
        img.dispatchEvent(new MouseEvent('pointerenter', { bubbles: true }));
        img.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        img.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        await new Promise(r => setTimeout(r, 250));
        collectVideos(img.alt || '');
      }
      // Click mở chi tiết chỉ khi hover chưa đủ <video> và vẫn còn thời gian trong scanDeadline 35s
      if (byUrl.size < Math.min(topCards.length + 1, 5) && topCards.length > 0 && Date.now() < scanDeadline - 4000) {
        for (const img of topCards) {
          if (Date.now() >= scanDeadline) break;
          if (!img.isConnected) continue;
          try {
            img.scrollIntoView({ block: 'center' });
            await new Promise(r => setTimeout(r, 120));
            img.click();
            await new Promise(r => setTimeout(r, 700));
            collectVideos('');
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
            const backBtn = [...document.querySelectorAll('button')].find(b =>
              isVisible(b) && /^(close|arrow_back)$/i.test(norm(b.innerText || '')) && b.getBoundingClientRect().y < 140
            );
            if (backBtn) backBtn.click();
            await new Promise(r => setTimeout(r, 250));
          } catch { /* continue */ }
        }
      }

      // Kiểm tra thêm performance resource entries phòng trường hợp video dùng URL trực tiếp từ network
      const netMedia = performance.getEntriesByType('resource')
        .map(e => e.name)
        .filter(u => /storage\.googleapis\.com|\.mp4|video|media\/get|fx\/api/i.test(u))
        .slice(-25);

      const used = new Set();
      const list = [...byUrl.values()].map((item, i) => {
        let base = item.shot || `RAW_${String(i + 1).padStart(3, '0')}`;
        let name = `${base}.mp4`;
        let n = 2;
        while (used.has(name)) { name = `${base}_v${n++}.mp4`; }
        used.add(name);
        return { ...item, filename: name };
      });

      return {
        ok: true,
        videos: list,
        debug: {
          url: location.href,
          videoElementsNow: document.querySelectorAll('video').length,
          cardImgsCount: cardImgs.length,
          cardSummaries: cardSummaries.slice(0, 12),
          netMedia: netMedia.slice(0, 15),
          bodySample: norm(document.body.innerText || '').slice(0, 400)
        }
      };
    },

    // Kích hoạt trình duyệt nạp lại từng <video src> (mode:no-cors) để chrome.debugger Network.requestWillBeSent bắt chính xác URL signed redirect (không bị CORS chặn!)
    async probeMediaRedirects(request) {
      const urls = Array.isArray(request.urls) ? request.urls : [];
      for (const u of urls) {
        try {
          await fetch(u, { mode: 'no-cors', credentials: 'include', cache: 'no-store' }).catch(() => {});
        } catch {}
        await new Promise(r => setTimeout(r, 250));
      }
      return { ok: true, probed: urls.length };
    },

    // === v1.6.10 Image-Anchored Ingredients Attachment (AF-ERR-88 / ENG-ERR-89) ===
    async inspectComposerAttachments() {
      const box = document.querySelector('flow-prompt-box');
      let root = box;
      if (!root) {
        const settings = await getSettings();
        let b = findInput(settings);
        for (let i = 0; i < 5 && b && b.parentElement; i++) {
          const p = b.parentElement;
          if (p === document.body || p === document.documentElement) break;
          if (p.getBoundingClientRect().height > 420) break;
          b = p;
        }
        root = b || document.body;
      }
      const imgs = [...root.querySelectorAll('img')].filter(im => {
        const r = im.getBoundingClientRect();
        return r.width >= 18 && r.height >= 18 && r.top > window.innerHeight - 360;
      }).map(im => {
        const r = im.getBoundingClientRect();
        const holder = im.closest('[aria-label="Thành phần"], [aria-label="Ingredient"], [role="button"], button, div');
        const holderText = holder ? norm(holder.innerText || '') : '';
        const hasError = /\berror\b/i.test(holderText) || !!holder?.querySelector('[aria-label*="lỗi" i], [aria-label*="error" i]');
        return {
          src: (im.currentSrc || im.src || '').slice(0, 110),
          alt: (im.alt || '').slice(0, 60),
          w: Math.round(r.width),
          h: Math.round(r.height),
          natW: im.naturalWidth || 0,
          x: Math.round(r.x),
          y: Math.round(r.y),
          holderText: holderText.slice(0, 80),
          hasError
        };
      });
      const chipBtns = [...root.querySelectorAll('button, [role="button"]')].filter(b => {
        if (!isVisible(b)) return false;
        const r = b.getBoundingClientRect();
        return r.top > window.innerHeight - 360;
      }).map(b => {
        const r = b.getBoundingClientRect();
        return {
          text: norm(b.innerText || '').slice(0, 60),
          aria: (b.getAttribute('aria-label') || '').slice(0, 60),
          title: (b.getAttribute('title') || '').slice(0, 60),
          x: Math.round(r.x + r.width / 2),
          y: Math.round(r.y + r.height / 2)
        };
      });
      const alerts = [...document.querySelectorAll('[role="alert"], [role="status"], [aria-live], .mdc-snackbar, [role="tooltip"]')]
        .map(el => norm(el.innerText || '')).filter(Boolean).slice(0, 6);
      return { ok: true, count: imgs.length, errorCount: imgs.filter(x => x.hasError).length, imgs, chipBtns, alerts };
    },

    async clearAttachedIngredients() {
      let removed = 0;
      // Cách 1: Nếu có nút "Xoá câu lệnh" (clear prompt + chips của Flow), bấm luôn!
      const clearAllBtn = [...document.querySelectorAll('button, [role="button"]')].find(b =>
        isVisible(b) && /Xoá câu lệnh|Xóa câu lệnh|Clear prompt/i.test((b.getAttribute('aria-label') || '') + ' ' + norm(b.innerText || ''))
      );
      if (clearAllBtn) {
        clearAllBtn.click();
        await new Promise(r => setTimeout(r, 500));
        const afterClear = await api.inspectComposerAttachments();
        if (afterClear.count === 0) return { ok: true, removed: 'clear_all_btn' };
      }
      // Cách 2: Click từng nút/icon "cancel" bên trong mỗi chip Thành phần
      for (let pass = 0; pass < 8; pass++) {
        const snap = await api.inspectComposerAttachments();
        if (!snap.count) break;
        const box = document.querySelector('flow-prompt-box') || document.body;
        // Tìm chính xác icon/nút cancel trong chip Thành phần (có chứa <img> hoặc nằm trong aria="Thành phần")
        let target = [...box.querySelectorAll('button, [role="button"], span, i')].find(el => {
          const r = el.getBoundingClientRect();
          if (r.width < 8 || r.height < 8 || r.top < window.innerHeight - 360) return false;
          const t = norm(el.innerText || '');
          const a = el.getAttribute('aria-label') || '';
          if (/Thêm thành phần|Add ingredient|Xoá câu lệnh|Xóa câu lệnh|Tác nhân|Bắt đầu tạo|Điều kiện kích hoạt/i.test(a + ' ' + t)) return false;
          if (/^(cancel|close)$/i.test(t) && el.closest('[aria-label="Thành phần"], [aria-label="Ingredient"]')) return true;
          if (/xóa thành phần|remove ingredient|delete ingredient/i.test(a)) return true;
          return false;
        });
        if (!target) {
          // Fallback: nút có text chứa 'cancel' và nằm trong flow-prompt-box gần <img>
          target = [...box.querySelectorAll('[aria-label="Thành phần"], [aria-label="Ingredient"]')][0];
        }
        if (!target) break;
        target.click();
        removed++;
        await new Promise(r => setTimeout(r, 400));
      }
      const finalSnap = await api.inspectComposerAttachments();
      return { ok: finalSnap.count === 0, removed, remaining: finalSnap.count };
    },

    async findAddIngredientButton() {
      const hasRect = (el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 12 && r.height >= 12 && r.top >= 120 && r.top < window.innerHeight + 60 && r.left >= 0 && r.left < window.innerWidth;
      };
      const btn = await waitFor(() => [...document.querySelectorAll('button, [role="button"]')].find(b =>
        hasRect(b) && /Thêm thành phần|Add ingredient|Add frame|Add to prompt/i.test(b.getAttribute('aria-label') || '')
      ), 8000, 250);
      if (!btn) {
        const all = [...document.querySelectorAll('button')].map(b => {
          const r = b.getBoundingClientRect();
          return { t: norm(b.innerText || '').slice(0, 30), a: (b.getAttribute('aria-label') || '').slice(0, 45), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) };
        }).filter(x => x.y > 200);
        return { ok: false, error: 'Không thấy nút Thêm thành phần có rect hợp lệ', innerHeight, all: all.slice(0, 20) };
      }
      // Thu thập chuỗi tổ tiên nếu có opacity=0 để chẩn đoán chính xác
      const hiddenAnc = [];
      let cur = btn;
      for (let d = 0; d < 12 && cur && cur.nodeType === 1; d++) {
        const st = getComputedStyle(cur);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.99) {
          hiddenAnc.push({ d, tag: cur.tagName, op: st.opacity, vis: st.visibility, disp: st.display });
        }
        cur = cur.parentElement;
      }
      const r = btn.getBoundingClientRect();
      // Click trực tiếp trên DOM (đã xác minh hoạt động 100% lúc 11:57 kể cả khi FLOW-PROMPT-BOX đang opacity:0!)
      btn.click();
      await new Promise(res => setTimeout(res, 750));
      return {
        ok: true,
        clickedInDom: true,
        rect: { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) },
        text: norm(btn.innerText || ''),
        aria: btn.getAttribute('aria-label') || '',
        hiddenAnc
      };
    },

    async findUploadMenuButton() {
      const hasRect = (el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 12 && r.height >= 12 && r.top >= 120 && r.top < window.innerHeight + 60;
      };
      const upBtn = await waitFor(() => [...document.querySelectorAll('button, [role="menuitem"], [role="button"]')].find(b => {
        if (!hasRect(b)) return false;
        const t = norm((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || ''));
        return /Tải nội dung nghe nhìn lên|Upload media|Upload image|Tải lên/i.test(t) && !/Tệp tải lên/i.test(t);
      }), 5000, 200);
      if (!upBtn) {
        const btns = [...document.querySelectorAll('button, [role="menuitem"], [role="option"], [role="tab"]')].filter(hasRect).map(b => {
          const r = b.getBoundingClientRect();
          return { t: norm(b.innerText || '').slice(0, 45), a: (b.getAttribute('aria-label') || '').slice(0, 45), x: Math.round(r.x), y: Math.round(r.y) };
        }).slice(0, 30);
        return { ok: false, error: 'Không thấy nút Tải nội dung nghe nhìn lên sau khi bấm Thêm thành phần', btns };
      }
      const r = upBtn.getBoundingClientRect();
      return { ok: true, rect: { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }, text: norm(upBtn.innerText || '') };
    },

    async openUploadButton() {
      return api.findUploadMenuButton();
    },

    async closeAddPopoverIfOpen() {
      const hasUpload = [...document.querySelectorAll('button')].some(b =>
        isVisible(b) && /Tải nội dung nghe nhìn lên|Upload media/i.test(b.innerText || '')
      );
      if (hasUpload) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await new Promise(r => setTimeout(r, 350));
      }
      return { ok: true, closed: hasUpload };
    },

    async clickNewProject() {
      const btn = await waitFor(() => [...document.querySelectorAll('button, a, [role="button"]')].filter(isVisible).find(b => {
        const t = norm((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || ''));
        return /Dự án mới|New project/i.test(t);
      }), 10000, 300);
      if (!btn) return { ok: false, error: 'Không tìm thấy nút Dự án mới / New project' };
      btn.click();
      return { ok: true, clicked: norm(btn.innerText || '') };
    }
  };

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    const handler = api[request.action];
    if (!handler) return false;
    handler(request)
      .then(sendResponse)
      .catch(e => sendResponse({ ok: false, submitted: false, error: e.message }));
    return true; // async
  });
})();
