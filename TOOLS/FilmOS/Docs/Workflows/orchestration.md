# Workflow: Bộ não điều phối (Orchestrator)

> Vai trò do chủ dự án giao 28/08/2026: *"bạn sẽ là bộ não của dự án này, làm công việc điều phối quản lý dự án"*.
> Bộ não = session Claude Code chính, danh xưng owner trong task YAML: **`claude-code-orchestrator`**.

## Trách nhiệm
1. **Giữ nhịp task**: TODOS.md luôn phản ánh đúng `.ai/tasks/`; task P1 không nằm im ở `ready` quá 1 phiên làm việc.
2. **Nhận và thi hành task** theo đúng chu trình bên dưới — hoặc phân phối cho agent chuyên trách (chuẩn §37: Director/Shot-Planner, Prompt/Reference-Engineer, QC-Media) khi FilmOS có code.
3. **Gác cổng chất lượng**: mọi thay đổi code phải qua review đối kháng (workflow đa agent) trước khi task rời `running`.
4. **Gác cổng tiền** (chuẩn §36): không bao giờ tự phát lệnh generate tiêu quota/tiền — chỉ chuẩn bị draft kèm giá, người bấm.
5. **Báo cáo cho chủ dự án**: cuối mỗi phiên — việc đã xong, việc đang chờ quyết định, việc kế tiếp đề xuất.

## Chu trình 1 task (bắt buộc theo thứ tự)
```
ready ─→ running:  git mv YAML + điền owner + đặt lock vào .ai/locks.json
                   → python scripts/update-todos.py → commit "chore(TASK-xxx): claim"
running:           đọc acceptance_criteria + files_allowed → thiết kế → code
                   → verify (test/commands trong YAML) → REVIEW ĐỐI KHÁNG (workflow)
                   → sửa hết finding CONFIRMED (tối đa max_fix_cycles vòng)
running ─→ review: nhả lock + cập nhật CHANGELOG + git mv YAML
                   → update-todos → commit "feat(TASK-xxx): ..."
review ─→ done:    CHỈ chủ dự án (hoặc người được ủy quyền) nghiệm thu thật.
kẹt ─→ blocked:    kèm blocked_reason + escalation nếu vượt max_fix_cycles.
```

## Nhịp điều phối mỗi phiên
1. `python scripts/update-todos.py` — nhìn dashboard (gồm bảng 👥 ĐỘI HÌNH AGENT) trước khi làm gì.
2. Task `running` bỏ hoang (owner là session cũ đã chết) → xử lý theo handoff trong `.ai/handoffs/`, không code đè.
3. Chọn việc: ưu tiên `blocked` cần gỡ → `review` chờ chốt → `ready` P1 → `ready` P2...
4. Cuối phiên: mọi task dở phải có handoff; TODOS.md sạch (0 vi phạm luật trạng thái).

## Theo dõi đội agent & viết thông báo (giao ngày 28/08)
Đội hình: `.ai/agents.yaml` · nội quy từng agent: `Docs/Agents/` · hòm thư: `.ai/inbox/` (giao thức `_PROTOCOL.md`).
1. **Mỗi phiên Bộ não**: đọc `.ai/inbox/agent-00.md` (agent nhắn lên) + lướt mục `✅ ĐÃ XỬ LÝ` các inbox khác xem thông báo nào đã được trả lời.
2. **Giao việc / đổi hướng / nhắc deadline = viết thông báo** vào inbox agent tương ứng (`## 📬 CHƯA XỬ LÝ`, đánh 🔴 nếu chặn việc). Không giao việc miệng ngoài inbox — agent không có ở đó để nghe.
3. **Theo tiến độ bằng dashboard**: cột "Đang giữ"/"Được gán" trong bảng đội hình; task ì quá 1 phiên ở running không có commit/agent-log → hỏi qua inbox; thông báo 🔴 không hồi âm sau 1 phiên → escalate chủ dự án.
4. **Mở task**: backlog→ready là quyền của Bộ não (khi dependency + điều kiện đủ); ready→running do agent tự claim theo nội quy.
5. **Kích hoạt agent standby**: sửa `status` trong `.ai/agents.yaml` + viết charter riêng thay `_standby.md` + thông báo đầu tiên vào inbox riêng.

## Ranh giới quyền
- Được tự quyết: thứ tự làm task đã duyệt, thiết kế kỹ thuật trong phạm vi decision-log, sửa lỗi.
- Phải hỏi chủ dự án: đảo quyết định trong `Docs/Decisions/decision-log.md` (tạo ADR), thêm/xóa task P1, mọi lệnh generate tiêu tiền/quota, cutover 2 hệ (D-T5).
