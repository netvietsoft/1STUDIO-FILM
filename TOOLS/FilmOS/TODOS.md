# TODOS — FilmOS  

> ⚙️ SINH TỰ ĐỘNG từ `.ai/tasks/` lúc 2026-08-29 07:32 — **cấm sửa tay**, xem `Docs/Workflows/todos.md`.

**Tiến độ: 0/7 done** · running 1 · review 2 · blocked 0 · ready 0 · backlog 4

## 👥 ĐỘI HÌNH AGENT (10 active · 6 standby)

| Agent | Vai trò | Đang giữ | Được gán (chưa xong) | Nội quy | Inbox |
|---|---|---|---|---|---|
| **agent-00** | ORCHESTRATOR (Bộ não) | TASK-001·review | — | `Docs/Workflows/orchestration.md` | `.ai/inbox/agent-00.md` |
| **agent-01** | ARCHITECT | TASK-003·review | — | `Docs/Agents/agent-01-architect.md` | `.ai/inbox/agent-01.md` |
| **agent-02** | BACKEND | — | TASK-007·backlog | `Docs/Agents/agent-02-backend.md` | `.ai/inbox/agent-02.md` |
| **agent-06** | TESTER | — | TASK-004·backlog | `Docs/Agents/agent-06-tester.md` | `.ai/inbox/agent-06.md` |
| **agent-07** | FIXER | — | TASK-001·review | `Docs/Agents/agent-07-fixer.md` | `.ai/inbox/agent-07.md` |
| **agent-08** | REVIEWER | — | — | `Docs/Agents/agent-08-reviewer.md` | `.ai/inbox/agent-08.md` |
| **agent-12** | DOCUMENTATION | — | TASK-006·backlog | `Docs/Agents/agent-12-documentation.md` | `.ai/inbox/agent-12.md` |
| **agent-13** | DIRECTOR-SHOT-PLANNER | TASK-002·running | — | `Docs/Agents/agent-13-director.md` | `.ai/inbox/agent-13.md` |
| **agent-14** | PROMPT-REFERENCE-ENGINEER | — | — | `Docs/Agents/agent-14-prompt-engineer.md` | `.ai/inbox/agent-14.md` |
| **agent-15** | QC-MEDIA | — | TASK-005·backlog | `Docs/Agents/agent-15-qc-media.md` | `.ai/inbox/agent-15.md` |

Standby: agent-03 (FRONTEND), agent-04 (INTEGRATION-API), agent-05 (PAYMENT), agent-09 (SECURITY), agent-10 (DEVOPS), agent-11 (DESIGNER) — xem `Docs/Agents/_standby.md`.

## 🔵 RUNNING (1)

| ID | Việc | Ưu tiên | Phase | Owner | Gán cho | Phụ thuộc |
|---|---|---|---|---|---|---|
| TASK-002 | Phase -1: do kinh te 1 phim chuan 90s tren transport that + khao sat vi-VN | P1 | -1 | agent-13 | agent-13 | TASK-001 |

## 🟣 REVIEW (2)

| ID | Việc | Ưu tiên | Phase | Owner | Gán cho | Phụ thuộc |
|---|---|---|---|---|---|---|
| TASK-001 | Ghi corpus JSONL + nút verdict đạt/hỏng vào pipeline ExtentionVideo đang chạy | P1 | -1 | agent-00 | agent-07 | — |
| TASK-003 | Soan FilmOS V1.1 HOP NHAT + bo contract loi nho (Phase 0) | P1 | 0 | agent-01 | agent-01 | TASK-002 |

## ⚪ BACKLOG (4)

| ID | Việc | Ưu tiên | Phase | Owner | Gán cho | Phụ thuộc |
|---|---|---|---|---|---|---|
| TASK-004 | Khung test (schema validation + golden harness + mock providers) | P2 | 0 | — | agent-06 | TASK-003 |
| TASK-005 | Pre-study QC scorer tren 50 video corpus | P2 | 0 | — | agent-15 | TASK-001 |
| TASK-006 | Trang chung song 2 he (freeze-line / cutover gate / kill-criteria) | P3 | 0 | — | agent-12 | TASK-002 |
| TASK-007 | Progress counter + job reconcile dinh ky (critical gap tu review) | P1 | 1 | — | agent-02 | TASK-003 |
