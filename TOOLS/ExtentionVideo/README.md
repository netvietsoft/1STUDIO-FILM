# Claude → Flow Batch Video Extension

Chrome Extension (Manifest V3) tự động hóa sản xuất video hàng loạt trên **Google Flow**
(https://labs.google/fx/tools/flow):

```
Ý tưởng → Claude sinh N scene prompts (SHOT_001…SHOT_N) → điền lần lượt vào Flow → Generate
```

Đầu ra khớp quy ước `SHOT_XXX` để tool **Flow Downloader V2** tải về thành `SHOT_XXX_4K.mp4`.

## 3 đường nguồn prompt

- **📥 Tự động từ Claude Desktop (MCP flow-bridge — khuyến nghị):** chat trong Claude Desktop
  "soạn kịch bản N cảnh về X rồi gửi sang Flow extension" → Claude gọi tool `send_scenes_to_flow`
  → extension tự nhận vào hàng đợi (badge trên icon), bật "tự chạy" thì khỏi mở popup.
  Cần: `bridge/flow-bridge.js` đăng ký trong `claude_desktop_config.json` (xem `bridge/*.example.json`).
- **A. Dán tay (không cần API key):** bấm "📋 Copy prompt mẫu" → dán vào Claude Desktop /
  claude.ai (gói Team) → copy JSON kết quả → dán ngược vào popup.
- **B. API:** nhập Anthropic API key ở trang Options → 1 nút sinh prompt tự động.

## Cấu trúc

```
extension/          # source extension (load unpacked)
docs/specs/         # thiết kế
docs/plans/         # plan task chi tiết
CHANGELOG.md        # nhật ký thay đổi
TASKS.md            # bảng trạng thái task
Idea.txt, cau truc.txt  # tài liệu yêu cầu gốc
```

## Cài đặt (dev)

1. Chrome → `chrome://extensions` → bật Developer mode
2. "Load unpacked" → chọn thư mục `extension/`
3. (Chế độ B) Chuột phải icon extension → Options → nhập API key
4. Mở https://labs.google/fx/tools/flow và đăng nhập Google trước khi chạy hàng đợi

## Cấu trúc (bổ sung)

```
bridge/             # MCP flow-bridge: Claude Desktop → extension (kèm config mẫu)
```

## Trạng thái

**v1.3.0 — NGHIỆM THU THÀNH CÔNG trên Flow thật (2026-08-24): 2/2 cảnh gửi, video Veo render xong.**
Đã qua 2 vòng review đối kháng (30 lỗi phát hiện & sửa) + 6 vòng test E2E trên acc thật.
Còn chờ: test toàn tuyến Claude Desktop → bridge (cần khởi động lại Claude Desktop). Chi tiết: `TASKS.md`, `CHANGELOG.md`.

Tính năng chính: **trusted input qua chrome.debugger** (Flow check isTrusted — synthetic event không qua được),
hàng đợi bền (đóng popup/restart browser vẫn chạy tiếp), watchdog tự hồi phục, chống gửi trùng cảnh
(at-most-once), tự phát hiện trang Flow crash → tự reload, nút Dừng/Tiếp tục/Thử lại lỗi,
tiến độ từng SHOT (⏳/🚀/✅/❌), badge báo kịch bản mới từ Claude Desktop.

## Lưu ý vận hành

1. Trong Flow: đóng panel "Tác nhân", chọn sẵn chế độ **Video + model Veo + x1** trong settings composer
2. Banner vàng "đang debug" hiện thoáng qua mỗi lần điền cảnh — bình thường (trusted input)
3. Cảnh lỗi phía Flow ("Không thành công") → retry trên card Flow hoặc 🔁 Thử lại lỗi
