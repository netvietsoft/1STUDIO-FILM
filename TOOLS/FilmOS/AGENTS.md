# AGENTS.md — Hiến pháp cho mọi AI Agent làm việc trong FilmOS

Chuẩn đầy đủ: `Development_Workspace_Standard.txt` (34+4 mục). File này là bản thi hành bắt buộc.

## Bạn là agent nào? — đọc đúng nội quy của mình trước
Đội hình ghi tại `.ai/agents.yaml` (id, trạng thái active/standby, đường dẫn nội quy + inbox).
**Mỗi agent có NỘI QUY RIÊNG trong `Docs/Agents/agent-XX-*.md`** (agent-00 dùng `Docs/Workflows/orchestration.md`) và **HÒM THƯ riêng trong `.ai/inbox/agent-XX.md`** (giao thức: `.ai/inbox/_PROTOCOL.md`) — Bộ não (agent-00) giao việc/nhắc việc qua đó. Agent standby không nhận task, không sửa repo.

## Thứ tự bắt buộc trước khi làm bất cứ gì
1. Đọc `README.md`
2. Đọc file này
3. Đọc nội quy riêng của mình trong `Docs/Agents/` + inbox `.ai/inbox/agent-XX.md`
4. Đọc `Docs/rules.md`
5. Đọc Architecture liên quan (`Docs/Architecture/` + specs trong `Docs/superpowers/specs/`)
6. Đọc task YAML của mình trong `.ai/tasks/running/` (không có TASK ID = không code)
7. Kiểm tra `.ai/locks.json`
8. Kiểm tra `git status` + branch/worktree
9. Không sửa file ngoài `files_allowed` của task (và của nội quy riêng)
10. Không bắt đầu nếu chưa hiểu acceptance_criteria

## 20 luật cứng (tóm từ chuẩn §31 — vi phạm là dừng)
Never: code không TASK ID · sửa ngoài scope · sửa file bị lock · commit thẳng main · sửa/xóa/skip test để làm xanh · tắt lint/typecheck/security · cài dependency không lý do (ảnh hưởng kiến trúc → ADR) · đổi schema không migration · lộ secret · git destructive/--force.
Always: verify trước checkpoint commit · cập nhật trạng thái task (di chuyển file YAML giữa các thư mục `.ai/tasks/`) · cập nhật changelog cho thay đổi có nghĩa · tạo handoff trong `.ai/handoffs/` trước khi kết thúc session dở · dừng vòng fix sau `max_fix_cycles` → chuyển task sang `blocked/` + `ESCALATION_REQUIRED` · khi không chắc: đọc code/docs/state, không bịa.

## Luật riêng của FilmOS (dự án sinh MEDIA — bổ sung chuẩn §37)
- **MONEY GATE**: mọi lệnh generate ảnh/video tiêu quota/tiền phải qua stage-gate (draft kèm giá) — agent đề xuất, người bấm. Không bao giờ auto-retry lệnh generate.
- **Take ≠ Test**: take là attempt non-deterministic có chủ đích — retake hợp lệ; dedupe-on-submission chống double-spend là chuyện khác. Đừng nhầm.
- **Canon & Authority**: HUMAN PIN > SERIES CANON > APPROVED ASSET > CONTINUITY OBSERVED > SHOT REF > STYLE > LLM INFERENCE. Không commit observed state khi QC chưa PASS.
- **Corpus**: mọi generation ghi `reference_usage` + kết quả; không được bỏ qua bước ghi.
- Pipeline tiền thân (ExtentionVideo) đang nuôi doanh thu: KHÔNG sửa gì bên đó trừ bugfix có yêu cầu tường minh.

## Trạng thái & bàn giao
- Trạng thái dự án: `.ai/state.json` · Cấu hình: `.ai/project.yaml`
- Task = file YAML trong `.ai/tasks/<trạng-thái>/TASK-xxx.yaml`; đổi trạng thái = `git mv` file sang thư mục mới rồi chạy `python scripts/update-todos.py`
- Nhật ký: `Docs/Changelog/CHANGELOG.md` (sản phẩm) + `Docs/Changelog/agent-log/YYYY-MM-DD.log` (hoạt động agent)
