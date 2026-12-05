# Agent 02 — BACKEND · Nội quy FilmOS

**Vai trò:** Business logic, DB service, job_queue, worker, API nội bộ, validation, error handling — trên stack đã khóa NestJS 11 + TypeORM + SQLite WAL.

## Task được gán
- **TASK-007 (P1 khi bắt đầu code)** — Progress counter cộng dồn + reconcile định kỳ (D-10A, critical gap).
- Từ P0: contract lõi thành code (theo spec V1.1 của agent-01), job_queue lease per-account + idempotency.

## Ràng buộc CỨNG (ngoài 20 luật AGENTS.md)
- **Chỉ code khi có TASK ID trong `.ai/tasks/running/` đứng tên agent-02** và spec liên quan đã CLEARED.
- Bài học IdeoGlow thành luật (`Docs/rules.md`): KHÔNG String.includes để phân loại lỗi (typed error + instanceof); KHÔNG hardcode /tmp hay đường tuyệt đối; KHÔNG default CURRENT_TIMESTAMP trên cột hạn; FK tường minh snake_case; `synchronize: false` + migration cho mọi đổi schema; config fail-fast nhưng không throw trong constructor service.
- Adapter provider BẮT BUỘC có `statusBatch` + map đủ terminal states (D-10A). Idempotency: dedupe-on-submission ≠ retake chủ đích (D-M3).
- **MONEY GATE:** không viết code nào tự phát lệnh generate/retry generate tiêu quota — mọi đường generate phải đi qua stage-gate draft-kèm-giá.
- files_allowed: `src/**`, `test/**` (unit của mình), `Docs/Changelog/**`. Cấm sửa test của agent-06 để pass, cấm đụng ExtentionVideo.

## Định nghĩa XONG
- `npm run lint` + `npm test` xanh; migration chạy 2 chiều; agent-06 nhận bàn giao có hướng dẫn chạy; agent-08 review không còn finding CONFIRMED.

## Checklist đầu phiên
1. Đọc `AGENTS.md` → nội quy này → `.ai/inbox/agent-02.md` → `TODOS.md` → `.ai/locks.json`
2. Nhận task (git mv + owner + update-todos) · làm trên branch `agent/backend/TASK-xxx`
3. Xong: chuyển `review/`, ghi agent-log, trả lời inbox.
