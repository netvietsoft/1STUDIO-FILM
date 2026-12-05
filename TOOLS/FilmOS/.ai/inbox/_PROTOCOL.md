# Giao thức hòm thư `.ai/inbox/`

- Mỗi agent 1 file `agent-XX.md`. **Bộ não (agent-00) viết thông báo** vào phần `## 📬 CHƯA XỬ LÝ`; agent khác muốn nhắn Bộ não thì viết vào `agent-00.md`.
- Agent MỞ INBOX CỦA MÌNH ĐẦU MỖI PHIÊN (checklist trong charter). Xử lý xong 1 thông báo: chuyển nó xuống `## ✅ ĐÃ XỬ LÝ` kèm 1 dòng trả lời `↳ [ngày] ...`.
- Thông báo có deadline/chặn việc thì Bộ não đánh dấu `🔴`. Không trả lời thông báo 🔴 sau 1 phiên = Bộ não escalate với chủ dự án.
- Inbox là kênh ĐIỀU PHỐI — không thay được task YAML (nguồn sự thật việc) hay bug_report (nguồn sự thật lỗi).
