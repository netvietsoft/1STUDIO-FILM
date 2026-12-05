# CHANGELOG — FilmOS

## 2026-08-29
### Changed
- Cập nhật `README.md` và `Docs/Architecture/overview.md` đồng bộ thực tế: đội hình 16 AI Agents (10 active, 6 standby), chi tiết hóa 5 tầng kiến trúc, vòng lặp phản hồi corpus từ ExtentionVideo v1.4.0 (TASK-001) và trạng thái hoàn thiện Spec V1.1 Hợp nhất.

## 2026-08-28
### Added
- Khởi tạo workspace theo Development_Workspace_Standard v1.1 (38 mục — thêm 35 TODOS workflow, 36 Media Gates, 37 FilmOS instantiation, 38 quan hệ hệ tiền thân).
- Di trú nguồn sự thật thiết kế từ ExtentionVideo: kiến trúc V1.0 + 18 quyết định eng-review, Reference System Spec v1.0 + đối chiếu, 3 tài liệu chưng cất, sơ đồ process-model.
- Hệ task máy-đọc-được: 7 task seed (.ai/tasks/), workflow `scripts/update-todos.py` sinh TODOS.md + state.json.
- README/AGENTS/CLAUDE/rules/decision-log/todos-workflow.
