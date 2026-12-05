# FilmOS — AI Film Factory

Hệ điều hành xưởng phim AI: biến yêu cầu tự nhiên thành dây chuyền sản xuất phim (mini-drama, quảng cáo) có kế hoạch, kịch bản, nhân vật/bối cảnh khóa danh tính, storyboard, video đa provider, QC-Retake, dựng và xuất master.

## Trạng thái
**Phase −1 — Đo kinh tế trên transport thật.** Chưa có code production. Nguồn sự thật thiết kế: `Docs/superpowers/specs/` (kiến trúc V1.0 + PHỤ LỤC REVIEW 18 quyết định + Reference System Spec v1.0).

## Tech stack (đã chốt qua eng-review 27/08)
- Backend: Node 24 + NestJS 11 + TypeORM + **SQLite (WAL)** — KHÔNG Redis/MySQL/R2 ở giai đoạn local
- Hàng đợi: bảng `job_queue` trong DB (lease per-account, idempotency, cooldown) — không BullMQ
- Web Studio: Vite + React SPA (serve tĩnh) + SSE
- Executor Veo: Chrome extension trusted-input (ExecutorProvider) — kế thừa bài học pipeline ExtentionVideo
- Provider API: Seedance/Kling qua `provider-profiles/*.json` (capability là data)

## Quy trình làm việc & Đội ngũ AI Agent
1. Hiến pháp: [AGENTS.md](AGENTS.md) — 20 luật cứng bắt buộc cho toàn bộ 16 AI Agents (10 active · 6 standby định nghĩa tại `.ai/agents.yaml`).
2. Luật code & chuẩn kỹ thuật: [Docs/rules.md](Docs/rules.md).
3. Hệ thống Task & Điều phối: [TODOS.md](TODOS.md) (sinh tự động từ `.ai/tasks/` — xem [Docs/Workflows/todos.md](Docs/Workflows/todos.md)).
4. Kiến trúc: [Docs/Architecture/overview.md](Docs/Architecture/overview.md) + sơ đồ [process-model.html](Docs/Architecture/process-model.html).
5. Quyết định: [Docs/Decisions/decision-log.md](Docs/Decisions/decision-log.md).

## Nguồn gốc & Hệ tiền thân
Dự án tiền thân: `D:\SetupC\WWW\ExtentionVideo` — pipeline Claude Desktop → extension (v1.4.0) → Google Flow ĐANG SẢN XUẤT HẰNG NGÀY (freeze bugfix-only + ghi corpus JSONL theo TASK-001). FilmOS là greenfield; pipeline cũ chỉ bị thay khi FilmOS đạt cổng tiếp quản (rẻ/nhanh hơn liên tục 2 tuần).
