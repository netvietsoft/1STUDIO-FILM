# Workflow: TODOS — nguồn sự thật và cách cập nhật

## Nguyên tắc
- **Nguồn sự thật là `.ai/tasks/`** — mỗi task là 1 file YAML nằm trong đúng thư mục trạng thái: `backlog / ready / running / review / blocked / done`.
- **`TODOS.md` ở gốc là DASHBOARD SINH TỰ ĐỘNG** — cấm sửa tay (mọi sửa tay sẽ bị ghi đè).
- `.ai/state.json` (đếm task, health) cũng do script cập nhật.

## Cách cập nhật (mọi agent + người)
1. **Đổi trạng thái task** = di chuyển file YAML sang thư mục trạng thái mới:
   `git mv .ai/tasks/ready/TASK-001.yaml .ai/tasks/running/`
2. **Sửa nội dung task** (owner, notes, acceptance đã đạt) = sửa trực tiếp file YAML.
3. **Tạo task mới** = thêm file `TASK-xxx.yaml` vào `backlog/` (ID tăng dần, không tái sử dụng) theo schema chuẩn §6: id, title, owner, priority, dependencies, files_allowed, files_forbidden, acceptance_criteria, commands, max_fix_cycles.
4. **Sau MỌI thay đổi ở bước 1–3, chạy:**
   ```
   python scripts/update-todos.py
   ```
   Script sinh lại `TODOS.md` + cập nhật `.ai/state.json`. Commit cả thay đổi task lẫn 2 file sinh ra trong cùng checkpoint.

## Khi nào bắt buộc chạy
- Nhận task (ready→running) · nộp review (running→review) · xong (review→done) · kẹt (→blocked, kèm lý do trong YAML) · tạo/hủy task.
- Cuối mỗi session làm việc (cùng lúc với handoff `.ai/handoffs/`).

## Luật trạng thái
- `running` chỉ được giữ bởi 1 owner; task không owner không được nằm trong running.
- `blocked` bắt buộc có trường `blocked_reason` + `escalation: true` nếu vượt max_fix_cycles.
- `done` bắt buộc mọi mục Quality Gate (chuẩn §19) đã tick trong `acceptance_criteria`.
