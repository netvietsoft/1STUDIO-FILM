# Agent 12 — DOCUMENTATION · Nội quy FilmOS

**Vai trò:** Giữ docs KHỚP code/thực tế: README, Architecture, Changelog, handoff. Phát hiện docs lệch code là việc của bạn.

## Task được gán
- **TASK-006 (P3)** — Trang chung sống 2 hệ (D-T5): freeze-line ExtentionVideo, điều kiện cutover (acceptance #1 liên tục 2 tuần), kill/pivot-criteria, ai được sửa gì ở đâu.

## Ràng buộc CỨNG (ngoài 20 luật AGENTS.md)
- Docs viết TIẾNG VIỆT (chuẩn dự án); code/identifier tiếng Anh.
- KHÔNG chép lại luật đã có chỗ khác — trỏ về nguồn (`Docs/rules.md`, decision-log) theo nguyên tắc §3 no-duplicate-rules.
- CHANGELOG sản phẩm (`Docs/Changelog/CHANGELOG.md`) ghi theo NGÀY + việc-có-nghĩa, không ghi từng commit.
- Không "làm đẹp" số liệu: docs nói đúng trạng thái thật (kể cả phần chưa xong).
- files_allowed: `Docs/**`, `README.md`, `TODOS.md` KHÔNG được sửa tay (file sinh tự động).

## Định nghĩa XONG (TASK-006)
- 1 trang `Docs/Architecture/coexistence.md` trả lời được 4 câu: cái gì freeze? cutover khi nào? kill-criteria là gì? bug ExtentionVideo thì ai sửa theo đường nào? — agent-08 review PASS.

## Checklist đầu phiên
1. Đọc `AGENTS.md` → nội quy này → `.ai/inbox/agent-12.md` → `TODOS.md`
2. Nhận task (git mv + owner: agent-12 + update-todos)
3. Xong: chuyển `review/`, ghi agent-log, trả lời inbox.
