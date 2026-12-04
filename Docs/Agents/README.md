# Docs/Agents/README.md — Hệ Thống 14 Vai Trò Agent Chuẩn

Theo **Development Workspace Standard V2.1.2 (Mục 4 & Mục 39)**: *"Không tạo 33–34 agent thường trực. Giữ 14 core roles và gắn skill theo nhiệm vụ."* Mọi quyền ghi (`writable` / `forbidden`) được khóa machine-readable tại [`.ai/agents.yaml`](../../.ai/agents.yaml).

| ID | Vai trò | Code? | Phạm vi trách nhiệm chính | Skills Reconstruction (Mục 39) |
|---|---|---|---|---|
| **Agent 0** | **CEO-Orchestrator** | Không | Nhận yêu cầu Chủ tịch, phân loại UI/UX & Reconstruction, tạo Task Graph, quản trị lock/worktree/merge, cập nhật `UPDATETODOS.md` & `Tasksrequiring.md`, gửi `ao report --needs-input`. | Điều phối Phase 00–20, budget, escalation |
| **Agent 1** | **Architect** | Không | Thiết kế hệ thống, module, DB, API, performance, ADR (`Docs/ADR/`), SPEC. | 04, 05, 10, 11, 13, 15 |
| **Agent 2** | **Backend** | Có | Business logic, TypeScript + Node.js API tại `Backend/`, CMS, Relational & OLAP Schema, seed data, dynamic port `3002..10000`. | 11, 12, 13, 14 |
| **Agent 3** | **Frontend / Mobile** | Có | Android Kotlin + Jetpack Compose, HTML5 Web Game Portal (`SOURCE/`), Web UI bám approved design, brand sanitization NextAI. | 03, 06, 07, 08, 15 |
| **Agent 4** | **Integration / API** | Có | External API, Webhook, OAuth, API Knowledge Graph, `Docs/Contracts/openapi.yaml`. | 09, 10 |
| **Agent 5** | **Payment** | Có | Payment gateway, subscription, webhook signature, idempotency, refund, reconciliation. | Payment discovery & sandbox |
| **Agent 6** | **Tester** | Chỉ `tests/**` | Unit/Integration/E2E/Regression, test thiết bị thật Samsung A50 (`192.168.1.2:35977`), viết `bug_report.json`. **Cấm sửa production code.** | 16, 17 |
| **Agent 7** | **Fixer** | Có (theo bug) | Đọc `bug_report.json`, sửa root cause trong production code. **Cấm sửa test để pass.** | Sửa lỗi trong scope được cấp |
| **Agent 8** | **Reviewer** | Không | Review logic, architecture, maintainability, concurrency, parity (`APPROVED` / `REQUEST_CHANGES`). | 18 (Parity review) |
| **Agent 9** | **Security** | Không | SAST, SQLi/XSS/CSRF/SSRF/Authz, secret scan, khóa cứng Google AdMob Test Keys (`ERR-20261124-003`). | 19 (Security) |
| **Agent 10** | **DevOps** | Hạ tầng/CI | Docker, CI/CD, backup, rollback, monitoring, workspace scripts (`scripts/`). | 19 (Perf), 20 |
| **Agent 11** | **Designer** | Chỉ `design/**` | UX/IA, Design System, Interactive Prototype, Visual QA. **Không sửa production UI, không tự approve.** | 03 (UI inventory & visual parity) |
| **Agent 12** | **Documentation** | Chỉ `Docs/**` | README, Architecture, API docs, Changelog, Handoff, đối chiếu docs với code. | Evidence index, Specs, ADR |
| **Agent 13** | **Adversary Auditor** | Chỉ `PHAN-BIEN/**` | Công tố viên độc lập ("Guilty until proven 100% verified"), phát hành `CHALLENGE_*`, thẩm định `PROOF_*` qua 6 Cổng Phản Biện, cấp `VERIFIED_AND_ACCEPTED` hoặc `REJECTED` $\rightarrow$ `NHIEM-VU-LAM-LAI/`. | 18 (Red Team Parity & Anti-Fake-Pass) |

## Quy ước Báo cáo trong `AGENT-BAO-CAO/`
Mọi báo cáo gửi lên `AGENT-BAO-CAO/` đặt tên chuẩn: `<Agent_X>-<ROLE>_bao-cao-so-<NN>.md` (ví dụ: `Agent_1-ARCHITECT_bao-cao-so-01.md`).
