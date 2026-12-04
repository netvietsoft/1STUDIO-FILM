# MỤC TIÊU CHIẾN LƯỢC — NEXTAI SOFTWARE & GAME/APP FACTORY (`goals.md`)

> **Nguồn gốc:** [`Development_Workspace_Standard_V2.1_Design_Gated 29-9-2026.txt`](Development_Workspace_Standard_V2.1_Design_Gated%2029-9-2026.txt) (V2.1.2) và [`Task.txt`](Task.txt).
> **Phạm vi duy nhất:** Thiết kế, phát triển mới **Phần mềm (Web / Mobile / Backend / CMS)** và **Tái dựng (Reconstruction / Rebrand) Game & App** chuẩn hóa thương hiệu **NextAI**.

---

## TRỤ CỘT 1: PHÁT TRIỂN PHẦN MỀM CHUẨN DESIGN-GATED (CORE + PRODUCT)
* **KR 1.1 (Design-Gated UI/UX):** Mọi thay đổi UI/UX được phân loại rõ `design_impact` (`NONE | LOW | MEDIUM | HIGH`). Mức `MEDIUM`/`HIGH` bắt buộc đi qua Design Gate (`Docs/Workflows/design.md`) và có Human Approval trước khi implement production UI.
* **KR 1.2 (Full-Stack Engineering):** Phát triển Backend TypeScript + Node.js (API chuẩn OpenAPI, CMS, Relational & OLAP Schema), Frontend Web và Android Kotlin + Jetpack Compose theo đúng Clean Architecture, migration an toàn và kiểm thử tự động.
* **KR 1.3 (Antigravity Loop & Quality Gate):** Mọi code đều đi qua `Build -> Lint -> TypeCheck -> Test -> Reviewer -> Security -> Agent 13 Adversary Gate` trên nhánh/Git Worktree riêng; tuyệt đối không sửa test để làm xanh.

## TRỤ CỘT 2: TÁI DỰNG (REA) GAME & APP SANG HỆ SINH THÁI `NEXTAI` (`Task.txt` + RECONSTRUCTION PHASE 00–20)
* **KR 2.1 (Authorization & Evidence-First):** Chỉ phân tích mã nguồn/APK có quyền hợp lệ (`Authorization Gate`), mọi phát hiện tách bạch `OBSERVED | INFERRED | NEW_DESIGN` và ghi sổ cái `.ai/reconstruction/ledger.json`.
* **KR 2.2 (Làm sạch 100% Brand sang NextAI):** Xóa sạch mọi namespace, package, class, function, comment, folder, API endpoint mang thương hiệu gốc; chuẩn hóa sang `next`, `nextai`, `next.ai`, `nextai.solution`, `nextai.technology`, `nextai.global`, `nextaiglobal`, `nextaitechnology`, `nextaisolution` (mặc định `com.nextai.solution.*`).
* **KR 2.3 (An toàn Quảng cáo & Backend Nội bộ):**
  * Khóa cứng 100% **Google AdMob Test Keys** trong toàn bộ giai đoạn phát triển/test; chỉ mở Live Keys khi Chủ tịch duyệt trong `Tasksrequiring.md` / `KE-HOACH-CEO/ESCALATION_CHO_CHU_TICH.json`.
  * Thay toàn bộ API gốc bằng **Backend nội bộ (`Backend/`)** dùng TypeScript + Node.js có dữ liệu mẫu, tự động chọn cổng trống trong dải `1000..10000` (mặc định quét `3002..10000` tránh `:3001` của AO).
* **KR 2.4 (Hoàn thiện 100% Asset & Cổng Web Game HTML5):** Giữ đúng thiết kế asset (ảnh, âm thanh, hiệu ứng, icon), tải đủ 100% asset còn thiếu từ CDN/R2/S3 hợp lệ, tổ chức kho game riêng tại `SOURCE/games/` và tích hợp cổng Web Game HTML5 tổng hợp (`SOURCE/nextai_web_game_portal.html`).

## TRỤ CỘT 3: KIỂM ĐỊNH THỰC TẾ, PHẢN BIỆN ĐỐI KHÁNG & BỘ NHỚ DỰ ÁN
* **KR 3.1 (Kiểm thử Thiết bị Thật):** Cài và test APK thực tế trên **Samsung A50 (`192.168.1.2:35977`, pairing `28721`, code `741742`)**; báo đúng trạng thái `STANDBY_WAIT_WIFI_PAIR` nếu thiết bị offline, tuyệt đối cấm báo PASS giả.
* **KR 3.2 (6 Cổng Phản Biện Agent 13):** Mọi module/màn hình/game phải vượt qua đối soát của **Agent 13 (`PHAN-BIEN/`)** với bằng chứng thực thi mới được chứng nhận `VERIFIED_AND_ACCEPTED`.
* **KR 3.3 (Project Knowledge Learning Loop):** Mọi lỗi tái diễn cập nhật ngay vào [`PROJECT_ERROR.md`](PROJECT_ERROR.md), mọi kinh nghiệm tối ưu chưng cất vào [`ACQUIREMENTS.md`](ACQUIREMENTS.md) và kiểm định tự động bằng `node scripts/verify.mjs`.
