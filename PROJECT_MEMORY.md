# PROJECT_MEMORY.md — Bộ Nhớ Vận Hành Hiện Hành (`1STUDIO`)

> Lưu bối cảnh vận hành hiện tại của xưởng dự án mới `E:\1STUDIO` (`Development Workspace Standard V2.1.2` Mục 2 & 57.2).
> *Không* dùng thay cho `PROJECT_ERROR.md` (lỗi bền vững) hoặc `ACQUIREMENTS.md` (kiến thức đã chưng cất).

* **Studio / Dự án gốc:** `1studio-factory` (`E:\1STUDIO`) — Xưởng sản xuất Phần mềm & Tái dựng Game/App theo mô hình **1 Person Company** (sạch hoàn toàn, **0 code app cũ**).
* **Chuẩn áp dụng:** Development Workspace Standard V2.1.2 (`CORE + PRODUCT + RECONSTRUCTION`, `design_gate: true`) + **1Company Engine V2.9.7 (Pipeline 6 Trạm Độc Lập & 14 Hard Gates `G01..G14`)**.
* **Kho Tri Thức Chưng Cất Đã Thừa Kế Nguyên Vẹn:**
  * [`Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) — **13 Mục** kinh nghiệm kỹ thuật thực chiến (Light-First Design, 10-Module CMS, R2/HLS, Monetization, AdMob Test Lock, Android OOM Defense, MediaSession Background Audio, Bespoke AI Covers & Multi-Script DirectWrite, 1:1 Data Cleaning & Continuity QA).
  * [`PROJECT_ERROR.md`](PROJECT_ERROR.md) — **26 `ERR`** bền vững (`ERR-20261124-001`..`ERR-20261204-027`).
  * [`ACQUIREMENTS.md`](ACQUIREMENTS.md) — **28 `ACQ`** chuẩn mực tái sử dụng (`ACQ-20261124-001`..`ACQ-20261204-029`).
* **Danh mục Tools & Dịch vụ Global sẵn sàng:** Xem [`TOOLS_AND_SERVICES.md`](TOOLS_AND_SERVICES.md).
* **Phần mềm điều phối:** `OrchestratorInc/agent-orchestrator` (`ao v0.15.3`) cài tại `E:\orchestrator`, daemon lắng nghe `127.0.0.1:3001` (dùng cổng động `3002–10000` cho mọi backend dự án mới).
* **AI Harness sẵn sàng trên máy:** `agy` (mặc định cho cả `orchestrator` và `worker`), `codex`.
* **Toolchain sẵn sàng trên máy:** `git 2.48.1`, `node v20.20.2`, `python`, `Pillow`, `faster-whisper-base` (`E:\ProgramFile\whisper-models`), `deno 2.9.8` (`E:\ProgramFile\deno\deno.exe`), `ffmpeg/ffprobe`, `adb`, JDK 17 (`E:\AndroidSDK\jdk17\`), Gradle 8.9 (`E:\ProgramFile\gradle-8.9\`), Playwright Chromium, Gemini Banana (`image-generator`), PowerShell + WPF DirectWrite, kho Skills tại `E:\Skills\`.
* **Thiết bị kiểm thử thật sẵn sàng:** Samsung Galaxy A50s (`SM-A507FN`, `1080×2340`, Android 11, Wireless ADB), Samsung Galaxy A07 (`SM-A075F`, `720×1600`, Android 16, Wireless ADB), Emulator (`emulator-5554`), LDPlayer 14 (`E:\LDPlayer\LDPlayer14`).
* **Trạng thái xưởng `E:\1STUDIO`:** Khởi tạo sạch hoàn tất (`validate-project-memory.mjs PASS`, `verify.mjs 11/11 PASS`), sẵn sàng khởi chạy dự án mới đầu tiên trong `PROJECTS/` bằng lệnh `node scripts/1company-orchestrate.mjs init-project "PROJECTS/<ten-du-an>" "<project-id>"`.
