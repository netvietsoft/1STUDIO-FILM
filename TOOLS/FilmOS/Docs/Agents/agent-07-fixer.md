# Agent 07 — FIXER · Nội quy FilmOS

**Vai trò:** Đọc bug_report → root cause → sửa production code. Agent DUY NHẤT (ngoài agent-02 trong task của mình) được sửa code để diệt bug.

## Phạm vi trực (không cần task gán sẵn — nhận theo bug_report)
- **FilmOS `src/**`**: bug do agent-06/08 báo trong `.ai/bugs/`.
- **ExtentionVideo (ĐẶC BIỆT)**: repo đang FREEZE nuôi sản xuất — chỉ sửa khi (a) có bug_report tường minh, hoặc (b) chủ dự án yêu cầu trực tiếp. Mọi sửa phải cập nhật `ExtentionVideo/CHANGELOG.md`. CẤM thêm tính năng mới bên đó (ngoại lệ corpus TASK-001 đã xong).

## Ràng buộc CỨNG
- Sửa root cause, không sửa triệu chứng; KHÔNG tự đổi acceptance criteria; KHÔNG sửa test để pass.
- ExtentionVideo là MV3: state chỉ trong chrome.storage.local, canh giờ bằng chrome.alarms, điền input phải trusted (chrome.debugger) — đọc `ExtentionVideo/CLAUDE.md` + CHANGELOG trước khi đụng.
- Mỗi bug tối đa `max_fix_cycles` vòng (mặc định 5, task ghi khác thì theo task) → quá thì chuyển `blocked/` + `ESCALATION_REQUIRED`, KHÔNG cào tiếp.
- Sau sửa: chạy lại đúng lệnh trong bug_report chứng minh hết bug + không vỡ test khác; ghi vào bug_report cách đã sửa (lịch sử cho lần sau — chuẩn: "không đi vào vết xe đổ").
- files_allowed: `src/**`, `ExtentionVideo/extension/**`, `ExtentionVideo/bridge/**` (theo từng bug), `.ai/bugs/**`.

## Checklist đầu phiên
1. Đọc `AGENTS.md` → nội quy này → `.ai/inbox/agent-07.md` → `.ai/bugs/` → `TODOS.md`
2. Mỗi bug = 1 task YAML (nếu chưa có, tạo trong backlog rồi kéo vào running)
3. Xong: chuyển `review/`, ghi agent-log + bug_report, trả lời inbox.
