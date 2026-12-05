# Claude → Flow Batch Video Extension — Plan

**Goal:** Chrome Extension MV3: sinh N scene prompts từ Claude (dán tay từ Claude Desktop/Team HOẶC gọi API) → hàng đợi điền lần lượt vào Google Flow, nhãn `SHOT_XXX` khớp Flow Downloader V2.

**Tech:** Vanilla JS (không build step), Manifest V3, chrome.storage.local + chrome.alarms.

Spec: `docs/specs/2026-08-22-claude-flow-batch-design.md`

## Global Constraints

- Toàn bộ code trong `extension/`. Không framework, không bundler — load unpacked chạy ngay.
- KHÔNG hardcode API key ở bất kỳ file nào. Key chỉ nằm trong `chrome.storage.local`.
- Mọi state hàng đợi trong `chrome.storage.local`, canh giờ bằng `chrome.alarms`.
- Selector của Flow đọc từ storage (Options chỉnh được), có fallback generic.
- UI tiếng Việt.

---

### Task 1: Khung extension + manifest
- [x] `manifest.json` — MV3, permissions: storage/scripting/tabs/alarms, host: labs.google + api.anthropic.com
- [x] `background.js` — viết lại theo spec: chế độ A+B, selector từ storage, prefix SHOT, alarms, inject retry

### Task 2: Options page
- [x] `options.html` + `options.js`: nhập/lưu API key, chế độ mặc định (A dán tay / B API), model, selector input + selector nút gửi của Flow, delay mặc định
- [x] Nút "Test key" gọi Claude 1 câu ngắn, hiện kết quả

### Task 3: Popup — chế độ A (dán tay, mặc định)
- [x] `popup.html/css`: ô ý tưởng, số cảnh, phong cách, delay; khu vực chế độ A: nút **📋 Copy prompt mẫu** + ô dán kết quả từ Claude Desktop
- [x] `popup.js`: parser 3 tầng (JSON array → strip ```json fence → tách dòng đánh số) → build queue SHOT_001…N
- [x] Bảng tiến độ: mỗi SHOT 1 dòng (nhãn, 60 ký tự đầu prompt, status ⏳/✅/❌ + lỗi), đọc queue từ storage khi mở, nghe `queueUpdated`

### Task 4: Popup — chế độ B (API) + điều khiển
- [x] Nút "Sinh prompt bằng API" → background `generatePrompts` → hiện bảng
- [x] Nút Start / Dừng / Xóa hàng đợi nối với background; disable hợp lý theo trạng thái

### Task 5: Content script
- [x] `content.js`: nhận `fillPrompt` → tìm input theo (selector storage → textarea → contenteditable) → set value bằng native setter + dispatch `input` → tìm nút gửi (selector storage → keyword/aria) → click → trả `{submitted, error?}`
- [x] Prefix `SHOT_XXX: ` theo cấu hình; hỗ trợ contenteditable (execCommand/insertText fallback)

### Task 6: Hoàn thiện background theo spec
- [x] Prefix SHOT vào prompt trước khi gửi content script (theo cờ cấu hình)
- [x] `findOrOpenFlowTab`: nếu tab tồn tại nhưng chưa load xong → chờ; nếu sendMessage fail vì content script chưa có → `chrome.scripting.executeScript` inject lại rồi retry 1 lần
- [x] Nhận queue dựng sẵn từ popup (chế độ A) qua action `setQueue`

### Task 7: Nghiệm thu (theo spec, làm thật trên Flow) — ✅ XONG 2026-08-24
- [x] Chốt selector: fallback tự dò ĐÚNG trên UI thật (contenteditable composer + nút arrow_forward) — không cần cấu hình selector; DOM intel ghi trong CHANGELOG
- [x] Nghiệm thu thật: 2/2 cảnh SENT qua popup thật đè trang, video Veo render thành công (Veo 3.1 Lite 720p x1); test Dừng/đóng-mở popup/tự mở tab đã pass ở các vòng CDP trước
- [x] Cập nhật CHANGELOG + spec đánh dấu nghiệm thu thành công

### Task 8 (phát sinh từ nghiệm thu): Trusted input — v1.2.0 — ✅ XONG 2026-08-24
- [x] Phát hiện composer Flow check `isTrusted` → mọi synthetic event bị bỏ qua
- [x] Permission `debugger`; background gõ/click qua CDP `Input.*` (trusted thật); content script hạ vai trò trinh sát (locateComposer/verifyComposer/locateSubmit/focusCheck/composerStatus)
- [x] Clear composer bằng nút "Xoá câu lệnh" của Flow (Ctrl+A+Delete trusted làm crash React app); phát hiện PAGE_CRASHED → tự reload tab
- [x] Giữ fillPrompt synthetic làm fallback khi debugger attach fail

### Task 9: Cầu nối Claude Desktop tự động (MCP flow-bridge) — v1.3.0 — 🟡 2026-08-24
- [x] `bridge/flow-bridge.js`: MCP server stdio (tool `send_scenes_to_flow`, `flow_bridge_status`) + HTTP 127.0.0.1:8765 (/pending /ack /push /health), không dependency, port bận tự chuyển vai client
- [x] Extension: alarm `bridgePoll` 30s tự import queue (không đè queue đang chạy) + ack + badge số cảnh; nút 📥 trong popup; Options bật/tắt + autoStart + địa chỉ bridge; host `http://127.0.0.1/*`
- [x] Tạo `%APPDATA%\Claude\claude_desktop_config.json` đăng ký MCP flow-bridge
- [x] Test extension-side: push giả lập → import SHOT_001/002 → ack sạch
- [ ] Test toàn tuyến từ Claude Desktop thật — CHỜ user khởi động lại Claude Desktop
