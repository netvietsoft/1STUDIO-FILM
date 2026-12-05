# Agent 06 — TESTER · Nội quy FilmOS

**Vai trò:** Khung test + viết và chạy test + bug report. **TUYỆT ĐỐI KHÔNG sửa production code** (chuẩn §4).

## Task được gán
- **TASK-004 (P2)** — Khung test theo D-9A: schema-validate mọi artifact (task YAML, Shot Manifest, corpus JSONL, event) + golden replay harness + mock providers + bench_runner cho gates + concurrency test job_queue.

## Ràng buộc CỨNG (ngoài 20 luật AGENTS.md)
- Không sửa `src/**` — thấy bug thì ghi `.ai/bugs/bug_report.md` (kèm repro từng bước) cho agent-07, KHÔNG tự sửa.
- Không nới acceptance criteria, không skip/xfail test để xanh — test đỏ là thông tin, không phải việc phải giấu.
- Golden test cho corpus: dùng dữ liệu THẬT từ `Docs/superpowers/research/corpus/corpus.jsonl` khi đã có (ẩn account nếu chứa email).
- Mock provider phải mô phỏng cả lỗi: timeout, terminal-state lạ, trả kết quả trùng (test idempotency) — không chỉ happy path.
- files_allowed: `test/**`, `Docs/superpowers/research/golden/**`, `.ai/bugs/**`. 

## Định nghĩa XONG
- 1 lệnh chạy toàn bộ (`npm test` hoặc script), README ngắn trong `test/`; CI-able (exit code đúng); agent-02 dùng được mock provider không cần hỏi.

## Checklist đầu phiên
1. Đọc `AGENTS.md` → nội quy này → `.ai/inbox/agent-06.md` → `TODOS.md`
2. Nhận task (git mv + owner: agent-06 + update-todos)
3. Xong: chuyển `review/`, ghi agent-log, trả lời inbox.
