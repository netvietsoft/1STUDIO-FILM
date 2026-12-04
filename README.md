# NextAI Software & Game/App Reconstruction Factory (`VAN-HANH`)

Workspace chuẩn hóa theo **Development Workspace Standard V2.1.2** (Profile: `CORE + PRODUCT + RECONSTRUCTION`, `design_gate: true`), kết hợp đặc tả tái dựng sản phẩm trong [`Task.txt`](Task.txt) và điều phối đa Agent song song bằng **`OrchestratorInc/agent-orchestrator` (`ao` CLI)**.

> **Phạm vi duy nhất của hệ thống:** Thiết kế, phát triển mới **Phần mềm / Web / Backend / Mobile App** và **Tái dựng (Reconstruction / Rebrand) Game & App** sang hệ sinh thái thương hiệu **NextAI** (`next`, `nextai`, `next.ai`, `nextai.solution`, `nextai.technology`, `nextai.global`).

---

## 1. Kiến trúc & Tech Stack chuẩn
* **Android App / Game:** Kotlin + Jetpack Compose (Clean Architecture / MVVM), khóa cứng Google AdMob Test Keys trong giai đoạn dev/test.
* **Backend & CMS:** TypeScript + Node.js (`Backend/`), API REST/OpenAPI, CMS quản trị, Relational & OLAP Schema + seed data, tự động chọn cổng trống trong dải `1000..10000` (mặc định quét từ `:3002` để tránh cổng `:3001` của `ao` daemon).
* **Web Game Portal:** HTML5 / TypeScript (`SOURCE/nextai_web_game_portal.html` & `SOURCE/games/`).
* **Thiết bị kiểm thử thật:** Samsung A50 (`192.168.1.2:35977`, pairing `28721`, code `741742`).
* **Điều phối đa Agent:** `OrchestratorInc/agent-orchestrator` (`ao` CLI) + Git Worktree cách ly + 14 vai trò Agent chuẩn (**Agent 0 CEO-Orchestrator** $\rightarrow$ **Agent 13 Adversary Auditor / Red Team Critic**).

## 2. Khởi chạy nhanh
1. **Kiểm tra sức khỏe môi trường & bộ nhớ dự án (Node.js 20+, không cần Python):**
   ```powershell
   node scripts/verify.mjs
   ```
2. **Khởi động & đồng bộ Orchestrator (`nextai-factory`, 4 Cues, 2 Cron Worker):**
   * Nhấp đúp [`KHOI_DONG_ORCHESTRATOR.bat`](KHOI_DONG_ORCHESTRATOR.bat) hoặc chạy:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/bootstrap_orchestrator.ps1
   ```
3. **Làm việc hằng ngày:** Xem hướng dẫn chi tiết tại [`DAC_TA_SU_DUNG_TU_A_DEN_Z.md`](DAC_TA_SU_DUNG_TU_A_DEN_Z.md) và [`HUONG_DAN_TICH_HOP_ORCHESTRATOR.md`](HUONG_DAN_TICH_HOP_ORCHESTRATOR.md).

## 3. Liên kết tài liệu Canonical
* **Luật vận hành (TIER 0 — bắt buộc đọc trước mọi task):** [`AGENTS.md`](AGENTS.md) · [`Docs/rules.md`](Docs/rules.md)
* **Bộ nhớ bền vững (Project Knowledge Loop):** [`PROJECT_ERROR.md`](PROJECT_ERROR.md) · [`ACQUIREMENTS.md`](ACQUIREMENTS.md)
* **Mục tiêu & Yêu cầu sản phẩm:** [`goals.md`](goals.md) · [`Task.txt`](Task.txt) · [`Tasksrequiring.md`](Tasksrequiring.md)
* **Kiến trúc & Cấu trúc thư mục:** [`Docs/Architecture/overview.md`](Docs/Architecture/overview.md) · [`Docs/CAU_TRUC_THU_MUC.md`](Docs/CAU_TRUC_THU_MUC.md)
* **Hệ thống Vai trò & Quy trình:** [`Docs/Agents/README.md`](Docs/Agents/README.md) · [`Docs/Workflows/development.md`](Docs/Workflows/development.md) · [`Docs/Workflows/design.md`](Docs/Workflows/design.md) · [`Docs/Workflows/reconstruction.md`](Docs/Workflows/reconstruction.md)
* **Design System:** [`Docs/Design/DESIGN_SYSTEM.md`](Docs/Design/DESIGN_SYSTEM.md)
* **Phản biện Đối kháng (Agent 13):** [`PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md`](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md)
* **Lịch sử thay đổi & Trạng thái:** [`Docs/Changelog/CHANGELOG.md`](Docs/Changelog/CHANGELOG.md) · [`UPDATETODOS.md`](UPDATETODOS.md) · [`.ai/state.json`](.ai/state.json)
* **Meta-Standard tham chiếu (TIER 2 — nạp theo nhu cầu):** [`Development_Workspace_Standard_V2.1_Design_Gated 29-9-2026.txt`](Development_Workspace_Standard_V2.1_Design_Gated%2029-9-2026.txt)
