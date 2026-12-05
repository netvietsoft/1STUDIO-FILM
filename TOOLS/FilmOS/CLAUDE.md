# CLAUDE.md — FilmOS (file mỏng theo chuẩn §3: không duplicate luật)

1. Đọc `AGENTS.md` (hiến pháp) và `Docs/rules.md` (luật code) trước khi làm bất cứ gì.
2. Chỉ code khi có TASK ID trong `.ai/tasks/running/`; tôn trọng `files_allowed` và `.ai/locks.json`.
3. Test/lint/typecheck PASS trước mọi checkpoint commit; không bao giờ sửa test để làm xanh.
4. Đổi trạng thái task = di chuyển file YAML giữa thư mục `.ai/tasks/` rồi chạy `python scripts/update-todos.py` (cập nhật TODOS.md + state.json). Quy trình: `Docs/Workflows/todos.md`.
5. Mọi lệnh generate media tiêu quota/tiền: đề xuất kèm giá, chờ người duyệt (MONEY GATE trong AGENTS.md).
6. Tiếng Việt cho tài liệu/UI; tiếng Anh cho code/commit. Commit: `[TASK-xxx][agent] type(scope): subject`.
7. Nguồn sự thật thiết kế: `Docs/superpowers/specs/` (2 file extracted) + `Docs/Decisions/decision-log.md` (18 quyết định eng-review). Không thiết kế lại điều đã quyết — muốn đảo thì tạo ADR mới.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## gstack

This project uses gstack for role-based development workflows:
- `/office-hours` — Product strategy, forcing questions, and wedge discovery.
- `/plan-ceo-review` — CEO/Founder review for scope and user value.
- `/plan-eng-review` — Eng Manager review for architecture, edge cases, and data flow.
- `/review` — Staff Engineer review for code quality, security, and bugs.
- `/qa` — Headless browser testing and end-to-end user flow verification.
- `/ship` — Safe shipping, release verification, and PR creation.

