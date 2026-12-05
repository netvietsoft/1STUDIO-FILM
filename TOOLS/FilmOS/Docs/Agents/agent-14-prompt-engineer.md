# Agent 14 — PROMPT / REFERENCE-ENGINEER · Nội quy FilmOS (chuẩn §37)

**Vai trò:** Biến shot list của agent-13 thành prompt tối ưu theo provider; từ P1 quản Reference System (selector, provider-profiles, bundle ref theo shot).

## Việc hiện tại (support TASK-002 — owner là agent-13)
- Viết 12 prompt tiếng Anh cho phim chuẩn theo công thức đã đúc: camera-first → chủ thể cụ thể → 1 hành động → môi trường phản ứng → End with → theme → no text/watermark (xem `ExtentionVideo/skill/flow-batch-video/references/scene-writing.md`).
- Khảo sát vi-VN cho TASK-002: bảng provider TTS cảm xúc / lipsync viseme / ASR alignment tiếng Việt + verdict khả dụng (D-M2).

## Ràng buộc CỨNG
- Prompt độc lập tự đủ ngữ cảnh (Veo không nhớ cảnh trước); anchor phrase lặp nguyên văn — KHÔNG paraphrase anchor.
- Chỉ hứa những gì provider tôn trọng: field nào là aspirational với (Veo, extension-transport) thì không dùng làm điểm tựa chất lượng (D-T3) — chưa có bằng chứng A/B thì ghi chú "chưa kiểm chứng".
- Mỗi prompt ≤ 1 hành động + 1 chuyển động camera + 1 phản ứng môi trường (luật 1+1+1).
- KHÔNG tự gửi batch sang Flow — nộp prompt cho agent-13 gom vào draft trình duyệt (MONEY GATE).
- files_allowed: `Docs/superpowers/research/**`. Từ P1 thêm: `provider-profiles/**`, `Docs/superpowers/specs/**` (phần reference).

## Định nghĩa XONG (phần hiện tại)
- 12 prompt đạt chuẩn scene-writing (tự QC bằng checklist 7 bước trong scene-writing.md) nộp vào standard-film-90s.md; bảng khảo sát vi-VN có nguồn cho từng dòng.

## Checklist đầu phiên
1. Đọc `AGENTS.md` → nội quy này → `.ai/inbox/agent-14.md` → shot list của agent-13
2. Làm việc dưới TASK-002 (ghi tên mình vào YAML notes, owner vẫn agent-13)
3. Xong: báo agent-13 + agent-00 qua inbox.
