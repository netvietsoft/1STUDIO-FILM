# Claude → Flow Batch Video Extension — Design

Ngày: 2026-08-22 · Trạng thái: **✅ v1.2.0 NGHIỆM THU THÀNH CÔNG 2026-08-24 — 2/2 cảnh gửi vào Flow, video Veo thật được tạo (acc gói thường, popup thật, model Veo 3.1 Lite)**

> **Thay đổi kiến trúc quan trọng v1.2.0 (rút từ nghiệm thu):** composer của Flow check
> `isTrusted` — mọi event synthetic từ content script bị bỏ qua. Giải pháp: permission
> `debugger`; background attach CDP vào tab và gõ/click bằng `Input.insertText` /
> `Input.dispatchMouseEvent` (trusted thật); content script hạ vai trò xuống TRINH SÁT
> (locate/verify/đo tọa độ). Clear composer bằng nút "Xoá câu lệnh" của Flow — Ctrl+A+Delete
> trusted từng làm crash React app của Flow. Chi tiết trong CHANGELOG 2026-08-24.
>
> **v1.3.0 — nguồn prompt thứ 3 (tự động, khuyến nghị):** cầu nối MCP `bridge/flow-bridge.js` —
> Claude Desktop gọi tool `send_scenes_to_flow` → bridge giữ batch tại 127.0.0.1:8765 →
> extension poll 30s tự import queue (+nút 📥 kéo ngay, badge trên icon, tùy chọn tự Chạy).
> Không đè queue đang chạy — batch chờ ở bridge tới khi đợt hiện tại xong.

> Cập nhật so với thiết kế ban đầu (rút từ 2 vòng review, 30 lỗi đã sửa):
> - Hàng đợi thêm **epoch token** + mutex `withLock` + **watchdog alarm** định kỳ 1 phút + reconcile `onStartup/onInstalled` — chống race Dừng/Xóa, double-start, và kẹt vĩnh viễn khi service worker chết.
> - processNext chạy **3 pha** (lock → không lock → lock); trạng thái bền **`submitting`** trước khi gửi → recovery kiểu *at-most-once*, worker chết giữa chừng thì cảnh thành `error` kèm hướng dẫn kiểm tra, không tự gửi lại.
> - Content script: **poll DOM có deadline** (input 15s, nút 8s), verify giá trị ô nhập ngay trước click, matching nút 2 tầng từ khóa (yếu chỉ gần ô nhập, mạnh theo biên từ coi `_` là ký tự trong từ).
> - Quyền tối thiểu: bỏ `tabs`, scope thu về `https://labs.google/fx/*`.
> - Thêm nút **🔁 Thử lại lỗi**; Test key không lưu key trước khi test.

## Vấn đề

Sản xuất video hàng loạt trên Google Flow (https://labs.google/fx/tools/flow — Veo) hiện phải làm tay:
nghĩ prompt từng cảnh → dán vào khung chat → bấm Generate → lặp lại N lần. Với quy trình 20+ cảnh/ngày
(quy ước đặt tên `SHOT_XXX`, khớp tool "Flow Downloader V2" đang dùng để tải 4K hàng loạt) thì việc này
tốn hàng giờ và dễ sót cảnh.

## Mục tiêu

Chrome Extension (Manifest V3) tự động hóa chuỗi:

```
Ý tưởng → Claude sinh N scene prompts (SHOT_001…SHOT_N) → hàng đợi → điền lần lượt vào Flow → Generate
```

Đầu ra khớp với Flow Downloader V2: mỗi cảnh là 1 video, đặt tên theo prompt `SHOT_XXX` để tool tải
về thành `SHOT_XXX_4K.mp4`.

## Nguồn prompt Claude — 2 chế độ (bắt buộc cả 2)

| Chế độ | Cách hoạt động | Khi nào dùng |
|---|---|---|
| **A. Dán tay (mặc định)** | Người dùng chạy prompt mẫu trong Claude Desktop / claude.ai (gói Team), copy JSON array kết quả, dán vào popup | Không cần API key, tận dụng gói Team đang trả phí |
| **B. API trực tiếp** | Nhập API key ở Options, background gọi `api.anthropic.com` với header `anthropic-dangerous-direct-browser-access: true`, model `claude-sonnet-5` | Muốn 1-click, có key API |

Chế độ A cung cấp nút **"📋 Copy prompt mẫu"** — sinh sẵn prompt yêu cầu Claude trả JSON array N cảnh,
người dùng chỉ việc dán vào Claude Desktop rồi dán kết quả ngược lại. Parser chấp nhận: JSON array,
JSON bọc ```json```, hoặc danh sách đánh số từng dòng (fallback).

## Kiến trúc

```
extension/
├── manifest.json      # MV3, host: labs.google + api.anthropic.com
├── popup.html/js/css  # UI: ý tưởng, số cảnh, phong cách, delay; bảng tiến độ SHOT; Start/Stop/Clear
├── options.html/js    # Lưu API key (chrome.storage.local), chọn chế độ mặc định A/B
├── background.js      # Service worker: gọi Claude API (chế độ B), máy trạng thái hàng đợi
└── content.js         # Inject vào labs.google: điền prompt React-safe + bấm Generate + báo kết quả
```

### Máy trạng thái hàng đợi (background)

- State duy nhất trong `chrome.storage.local.queue`:
  `{ items:[{id,label,prompt,status:'pending'|'sent'|'error',error?}], index, running, delaySeconds, tabId }`
- **KHÔNG giữ state trong biến toàn cục** — MV3 service worker bị kill bất kỳ lúc nào.
- Canh giờ giữa 2 cảnh bằng `chrome.alarms` (sống sót qua worker restart), KHÔNG dùng `setTimeout`.
- Delay mặc định 90s/cảnh, người dùng chỉnh được (Flow cho phép xếp hàng generate, nhưng delay tránh
  rate-limit và cho trang kịp nhận prompt).
- Popup đóng/mở lại vẫn thấy đúng tiến độ (đọc queue từ storage, nghe message `queueUpdated`).

### Content script — điền prompt React-safe

Flow là SPA React ⇒ gán `el.value` trực tiếp bị React ghi đè. Bắt buộc:

```js
const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
setter.call(el, prompt);
el.dispatchEvent(new Event('input', { bubbles: true }));
```

Tìm input theo thứ tự ưu tiên: selector cấu hình được trong Options (khi có selector thật) →
`textarea` → `div[contenteditable="true"]`. Nút gửi: selector cấu hình → nút có aria-label/text khớp
từ khóa (generate/create/send/arrow icon). **Selector thật của Flow sẽ chốt ở bước nghiệm thu bằng
DevTools** — code phải đọc selector từ storage để đổi không cần build lại.

Mỗi lệnh `fillPrompt` trả `{submitted:boolean, error?}` cho background để đánh status SHOT.

### Đặt tên SHOT trong prompt

Prompt gửi vào Flow được prefix nhãn: `SHOT_001: <prompt tiếng Anh>` — Flow Downloader V2 đổi tên file
theo prompt nên nhãn này là chìa khóa khớp file. Có checkbox tắt prefix nếu ảnh hưởng chất lượng video.

## Không làm (YAGNI)

- Không tự tải video về (đã có Flow Downloader V2 lo).
- Không phát hiện "Flow generate xong" ở v1 — chỉ delay cố định (Flow cho xếp hàng; v2 mới cân nhắc).
- Không proxy server — 2 chế độ trên đủ, key nằm local machine của chính người dùng.
- Không hỗ trợ Firefox/Edge store ở v1 (load unpacked).

## Rủi ro & đối sách

| Rủi ro | Đối sách |
|---|---|
| Flow đổi DOM | Selector đọc từ storage, sửa trong Options không cần build lại |
| Google rate-limit / hết credit | Status từng SHOT + nút Dừng; delay chỉnh được |
| Claude trả sai format | Parser 3 tầng (JSON → strip fence → tách dòng), lỗi hiện rõ ở popup |
| Service worker chết giữa chừng | Toàn bộ state trong storage + alarms |

## Nghiệm thu

- Chế độ A: dán JSON 5 cảnh → bảng hiện 5 SHOT pending → Start → Flow nhận đủ 5 prompt đúng thứ tự,
  mỗi prompt có prefix `SHOT_XXX:`, status chuyển sent.
- Chế độ B: nhập key ở Options → nhập ý tưởng + số cảnh 5 → Claude trả 5 prompt → chạy như trên.
- Đóng popup giữa chừng, mở lại → tiến độ đúng. Bấm Dừng → alarm bị clear, không điền tiếp.
- Flow chưa mở → extension tự mở tab Flow, chờ load rồi mới điền.
- Sai key/hết hạn → lỗi đọc được bằng tiếng Việt ở popup, không treo.
