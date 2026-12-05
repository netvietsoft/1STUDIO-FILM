# CLAUDE.md — Claude → Flow Batch Video Extension

## Dự án
Chrome Extension MV3 tự động điền scene prompts (do Claude sinh) vào Google Flow để tạo video hàng loạt.
Spec: `docs/specs/2026-08-22-claude-flow-batch-design.md` · Plan: `docs/plans/2026-08-22-claude-flow-batch-plan.md` · Trạng thái: `TASKS.md`.

## Quy tắc code
- Vanilla JS, KHÔNG framework/bundler — load unpacked chạy ngay.
- KHÔNG hardcode API key. Key chỉ ở `chrome.storage.local` (nhập qua Options).
- State hàng đợi CHỈ ở `chrome.storage.local`; canh giờ bằng `chrome.alarms` (MV3 service worker bị kill bất kỳ lúc nào — không tin biến toàn cục, không dùng setTimeout dài).
- Điền input Flow phải React-safe: native value setter + dispatch `input` bubbles. Không gán `el.value` trần.
- Selector của Flow đọc từ storage (chỉnh ở Options), luôn có fallback generic.
- UI và thông báo lỗi bằng tiếng Việt.

## Quy trình
- Mỗi thay đổi đáng kể: cập nhật `CHANGELOG.md` + tick task trong plan/`TASKS.md`.
- Nghiệm thu làm thật trên Flow (checklist cuối spec), không chỉ đọc code.

## Người dùng
Chủ dự án dùng Claude Team (Claude Desktop) — chế độ dán tay (A) là mặc định; API (B) là tùy chọn.
