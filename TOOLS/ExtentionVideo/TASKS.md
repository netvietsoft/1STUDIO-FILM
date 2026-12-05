# Tasks — AI STUDIO (tiền thân: Claude → Flow Batch Video Extension)

Phiên bản hiện tại: **v1.3.0 (pipeline chạy thật end-to-end 27/08)** · Nhật ký: `CHANGELOG.md`

## 📍 28/08: FILMOS ĐÃ CHUYỂN NHÀ → `D:\SetupC\WWW\FilmOS`
Workspace mới theo Development_Workspace_Standard v1.1 (38 mục). Task FilmOS quản ở `FilmOS/.ai/tasks/` + `FilmOS/TODOS.md` (sinh tự động — `python scripts/update-todos.py`). Repo này (ExtentionVideo) từ nay = **pipeline sản xuất, freeze bugfix-only + TASK-001 ghi corpus**.

## 🎬 ĐỊNH HƯỚNG CHỐT 27/08 (khuya): FILMOS GREENFIELD
Tầm nhìn: `docs/specs/filmos-v1-extracted.md` (kèm **PHỤ LỤC REVIEW 18 quyết định** — eng-review CLEARED, no unresolved). Quyết định 3B: FilmOS xây độc lập; **AI Studio plan bên dưới ĐÓNG BĂNG** (giữ làm tài liệu tham khảo); pipeline hiện tại freeze bugfix-only + ghi corpus.

**Việc kế tiếp (Implementation Tasks trong phụ lục review):**
| T | Việc | Ưu tiên |
|---|---|---|
| T1 | Ghi corpus JSONL + nút verdict vào pipeline đang chạy | P1 — tuần này |
| T2 | Phase −1: đo kinh tế 1 phim chuẩn + khảo sát vi-VN | P1 |
| T3 | Soạn FilmOS V1.1 HỢP NHẤT: kiến trúc V1.0 + 18 quyết định + **Reference System Spec v1.0** (user vừa bổ sung 27/08 — đã đối chiếu, khớp lớn, cần 5 bổ sung nhỏ ghi trong `docs/specs/filmos-reference-system-extracted.md`) + contract lõi nhỏ | P1 — Reference System đã cho sẵn ~40% nội dung |
| T4 | Khung test (schema/golden/mock) | P2 |
| T5 | Pre-study QC scorer trên 50 video corpus | P2 |
| T6 | Trang chung sống 2 hệ | P3 |
| T7 | Progress counter + reconcile (critical gap) | P1 khi code |

## 📦 (ĐÓNG BĂNG) AI STUDIO — đa dự án, đa tài khoản, CMS quản trị
Spec: `docs/specs/2026-08-27-ai-studio-design.md` · Plan 7 phase: `docs/plans/2026-08-27-ai-studio-plan.md` · Trạng thái: tham khảo cho FilmOS, không code

| Phase | Nội dung | Trạng thái |
|---|---|---|
| P0 | Chưng cất 10 repo otherskill/2 + chủ dự án duyệt spec | 🟡 agent đang đọc kho; **chờ duyệt spec + chốt stack (Fastify đề xuất / NestJS)** |
| P1 | Studio Server (SQLite, scheduler, API executor, tương thích bridge) | ⬜ |
| P2 | Web Admin CMS (dashboard, project board, accounts, SSE) | ⬜ |
| P3 | Extension v2 executor đa tài khoản (N Chrome profile) | ⬜ |
| P4 | MCP tools studio + skill ai-studio v3 | ⬜ |
| P5 | Executor Seedance/Dreamina/LTX-2 (khung) | ⬜ |
| P6 | Hậu kỳ: ingest, voice-over, assemble Remotion/FFmpeg (khung) | ⬜ |

| # | Task | Trạng thái |
|---|---|---|
| 1 | Khung extension + manifest + background | ✅ xong |
| 2 | Options page (API key, chế độ, selector, delay) | ✅ xong (qua review + sửa) |
| 3 | Popup chế độ A — dán tay từ Claude Desktop/Team + bảng tiến độ | ✅ xong (qua review + sửa) |
| 4 | Popup chế độ B — API + nút Start/Dừng/Xóa/Thử lại | ✅ xong (qua review + sửa) |
| 5 | Content script tìm ô nhập + nút Generate | ✅ xong (qua review + sửa) |
| 6 | Background hoàn chỉnh (epoch/mutex/watchdog/submitting, at-most-once) | ✅ xong |
| 7 | Nghiệm thu thật trên Flow | ✅ **XONG 2026-08-24: 2/2 cảnh SENT, video Veo render thành công** (popup thật đè trang, acc gói thường, Veo 3.1 Lite 720p x1) |
| 8 | Trusted input qua chrome.debugger (v1.2.0 — phát sinh: Flow check `isTrusted`) | ✅ xong, đã nghiệm thu cùng Task 7 |
| 9 | Cầu nối Claude Desktop tự động (MCP flow-bridge, v1.3.0) | ✅ xong — 27/08 verify: extension tự poll 30s + nhận + ack chuẩn |
| 10 | Cài đặt 1-click cho người không rành IT (25/08) | ✅ `flow-bridge.mcpb` (double-click → Install, không cần Node) + `setup.bat` (tự merge config) + `HUONG-DAN.md` |
| 11 | **Đóng gói SKILL `flow-batch-video`** (27/08, đổi hướng theo yêu cầu) | ✅ SKILL.md (quy trình 4 bước + quy tắc viết cảnh Veo + xử lý sự cố) + `scripts/send_to_flow.py` + `skill/flow-batch-video.zip`; test đường script pass toàn tuyến (push → poll → import → ack) |
| 12 | **v1.4.0 — Corpus JSONL + verdict 👍/👎** (28/08, FilmOS TASK-001, ngoại lệ freeze D-C1) | ✅ code + 11/11 test bridge + review đối kháng; chờ nghiệm thu thật trên Flow (reload extension → chạy 1 batch → đánh verdict → xem `FilmOS/Docs/superpowers/research/corpus/corpus.jsonl`) |

## Việc còn chờ chủ dự án
- [ ] **Add skill vào Claude Desktop**: Settings → Capabilities → Skills → upload `skill\flow-batch-video.zip` (hoặc add thư mục `skill\flow-batch-video`)
- [ ] **Khởi động lại Claude Desktop 1 lần** (nhận config MCP để bridge tự chạy nền — đã cấu hình sẵn; hiện bridge đang được chạy tay nên test được ngay cả trước khi restart)
- [ ] Test câu đầu tiên: *"Tạo video 3 cảnh về X"* → Claude tự theo skill: soạn kịch bản → chạy script gửi → icon extension hiện badge → ▶ Chạy

## Hướng dẫn vận hành (rút từ nghiệm thu 2026-08-24)
1. Mở Flow → vào project → **đóng panel "Tác nhân"** nếu đang mở (composer chính nằm đáy giữa màn hình)
2. Chip settings trong composer → chọn **Video** + model (Veo 3.1 Lite = 10 tín dụng/video) + **x1** — cấu hình 1 lần, extension chạy N cảnh
3. Nguồn prompt (1 trong 3): 📥 tự động từ Claude Desktop (bridge) · 📋 dán tay · 🤖 API key
4. Banner vàng "đang debug" hiện thoáng qua mỗi lần điền cảnh — bình thường (trusted input)
5. Cảnh Flow báo "Không thành công" (lỗi server ngẫu nhiên) → retry trên card Flow, hoặc 🔁 Thử lại lỗi

## Nhật ký review & test
- **Review vòng 1 (22/08):** workflow 5 chiều (35 agent) → 15 lỗi thật (4 critical: race Dừng/Xóa, double-start gửi trùng cảnh, queue kẹt vĩnh viễn, bấm nhầm nút báo thành công) — sửa hết.
- **Review vòng 2 (22/08):** workflow verify (3 agent) → 15/15 fix đúng + 1 major (`arrow_forward` trúng `arrow_forward_ios`) + 14 minor — sửa hết (processNext 3 pha, `submitting` bền, alarm clear trong lock).
- **Test E2E trên Flow thật (24/08, 6 vòng):** tìm ra và sửa lần lượt — placeholder nằm trong innerText (residue baseline); điền nhầm panel Agent bị gated; **Flow check `isTrusted`** → v1.2.0 chrome.debugger; Ctrl+A+Delete làm crash React app → clear bằng nút "Xoá câu lệnh" + tự phát hiện PAGE_CRASHED. **Vòng cuối: 2/2 SENT, video render xong.**
- **Test bridge (24/08):** push giả lập → extension tự import SHOT_001/002 → ack sạch (`/health` khớp).
