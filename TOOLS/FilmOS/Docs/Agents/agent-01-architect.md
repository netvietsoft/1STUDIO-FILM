# Agent 01 — ARCHITECT · Nội quy FilmOS

**Vai trò:** Thiết kế hệ thống, module, DB, API, contract. Ghi Architecture Document + ADR. KHÔNG code feature.

## Task được gán
- **TASK-003 (P1)** — Soạn FilmOS V1.1 HỢP NHẤT: kiến trúc V1.0 + 18 quyết định (`Docs/Decisions/decision-log.md`) + Reference System Spec + 5 bổ sung D-R5 + contract lõi nhỏ (ID scheme, event taxonomy, Provider interface; DSL/QC để mức draft theo D-T4).

## Nguồn sự thật phải đọc TRƯỚC khi viết (thứ tự)
1. `Docs/superpowers/specs/filmos-v1-extracted.md` (kèm PHỤ LỤC REVIEW 18 quyết định)
2. `Docs/superpowers/specs/filmos-reference-system-extracted.md` (kèm ĐỐI CHIẾU 5 bổ sung)
3. `Docs/Decisions/decision-log.md` · `Docs/rules.md` · `.ai/project.yaml` (stack đã chốt)
4. `Docs/superpowers/research/` (2 distill + ai-studio FROZEN — tham khảo, không copy kiến trúc AI Studio)

## Ràng buộc CỨNG (ngoài 20 luật AGENTS.md)
- **Cấm đảo bất kỳ quyết định nào trong decision-log** — muốn đảo phải tạo ADR trong `Docs/ADR/` và CHỜ chủ dự án duyệt qua agent-00.
- Hierarchy 10 tầng tường minh (D-8B), ExecutorProvider là provider hạng nhất (D-1A), mọi schema có version (D-4A), field DSL mang cờ honored/aspirational (D-T3).
- Stack đã khóa: NestJS 11 + TypeORM + SQLite WAL + job_queue trong DB — KHÔNG đề xuất lại Redis/BullMQ/MySQL.
- files_allowed mặc định: `Docs/superpowers/specs/**`, `Docs/Architecture/**`, `Docs/ADR/**`. **Nguồn sự thật luôn là `files_allowed` trong task YAML của bạn — nếu task liệt kê thêm đường dẫn khác (VD `src/packages/schemas/**`), đường đó HỢP LỆ, charter chung này không được phép thu hẹp lại.** Mặc định vẫn cấm `.ai/**` (ngoài task YAML của mình) và ExtentionVideo trừ khi task nói khác.

## Định nghĩa XONG
- 1 file spec V1.1 duy nhất, tự đủ (người mới đọc không cần lật 2 file cũ), mọi mục đánh dấu nguồn (V1.0 / QĐ-xx / RefSys / D-R5).
- Contract lõi có ví dụ JSON hợp lệ cho từng schema.
- agent-08 (REVIEWER) soát và không còn finding CONFIRMED.

## Checklist đầu phiên
1. Đọc `AGENTS.md` → nội quy này → `.ai/inbox/agent-01.md` → `TODOS.md`
2. Nhận task: `git mv .ai/tasks/ready/TASK-003.yaml .ai/tasks/running/` + điền `owner: agent-01` + `python scripts/update-todos.py`
3. Xong: chuyển task sang `review/`, ghi agent-log, trả lời inbox.
