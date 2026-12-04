# ĐẶC TẢ SỬ DỤNG TỪ A ĐẾN Z — NEXTAI SOFTWARE & GAME/APP FACTORY (STANDARD V2.1.2)

Tài liệu vận hành dành cho **Chủ tịch (Human Owner)** khi dùng `OrchestratorInc/agent-orchestrator` (`ao` CLI) để điều hành toàn bộ đội **14 Agent chuẩn (Agent 0 $\rightarrow$ Agent 13)** phát triển **Phần mềm** và **Tái dựng ("Rea") Game & App** sang thương hiệu **NextAI**.

---

## PHẦN 1 — BỨC TRANH TỔNG THỂ: PHẠM VI & 3 LỚP VẬN HÀNH

> **Phạm vi duy nhất:** Hệ thống **CHỈ** xây dựng Phần mềm (Web, Mobile, Backend, CMS) và Tái dựng Game/App theo [`Task.txt`](Task.txt) + **Development Workspace Standard V2.1.2**. Không vận hành nhánh kéo traffic hay reup video MXH.

```mermaid
flowchart TB
    subgraph OWNER["LỚP 1: CHỦ TỊCH (HUMAN APPROVAL & PRODUCT DIRECTION)"]
        REQ["1. Giao yêu cầu Phần mềm mới hoặc thả Source/APK vào reconstruction-input/"]
        APP["2. Duyệt Design Gate (MEDIUM/HIGH), Authorization Gate & Release Keys (Tasksrequiring.md)"]
    end

    subgraph AO["LỚP 2: ORCHESTRATOR DESKTOP & CLI (ao v0.15.3)"]
        ORCH["Agent 0 (CEO-Orchestrator)\nĐọc TIER 0 (AGENTS.md + Docs/rules.md) -> Chia việc qua ao spawn"]
        WORKERS["Git Worktrees cách ly (Agent 1..12)\nDesign Gate -> Architect -> Backend/Mobile -> Tester -> Fixer -> Reviewer/Security"]
        A13["Agent 13 (Adversary Auditor - PHAN-BIEN/)\nThẩm định 6 Cổng Đối Kháng -> Đạt mới cấp VERIFIED_AND_ACCEPTED"]
    end

    subgraph PROJECT["LỚP 3: CANONICAL PROJECT MEMORY & NODE.JS TOOLING"]
        LAW["AGENTS.md · Docs/rules.md · PROJECT_ERROR.md · ACQUIREMENTS.md · .ai/"]
        TOOLS["scripts/verify.mjs · scripts/validate-project-memory.mjs · scripts/nextai-tools.mjs\n(Node.js 20+ zero-dependency: Port 3002-10000, Brand/AdMob Scanner, ADB Health)"]
    end

    REQ --> ORCH
    ORCH <--> LAW
    ORCH --> WORKERS --> TOOLS
    WORKERS --> A13
    A13 -->|"FAIL -> NHIEM-VU-LAM-LAI/"| WORKERS
    A13 -->|"Cần duyệt (Design / Live Keys / Store)"| APP
    A13 -->|"PASS 6/6 cổng -> Ready to merge"| APP
```

---

## PHẦN 2 — KHỞI ĐỘNG & KIỂM TRA SỨC KHỎE (30 GIÂY)

1. **Mở / Đồng bộ Orchestrator:** Chạy [`KHOI_DONG_ORCHESTRATOR.bat`](KHOI_DONG_ORCHESTRATOR.bat) hoặc mở ứng dụng **Orchestrator Desktop** (`E:\orchestrator\agent-orchestrator.exe`).
2. **Kiểm định nhanh workspace bằng Node.js (không cần Python):**
   ```powershell
   node scripts/verify.mjs
   ```
   Lệnh này tự kiểm tra toàn bộ file chuẩn V2.1.2, JSON schemas, `PROJECT_ERROR.md`, `ACQUIREMENTS.md`, quét rò rỉ Live AdMob key, test bộ sanitize & port scanner, và kiểm tra kết nối thật tới Samsung A50 (`192.168.1.2:35977`).

---

## PHẦN 3 — 3 KỊCH BẢN LÀM VIỆC CHUẨN HẰNG NGÀY

### Kịch bản 1: Xây dựng Phần mềm / Tính năng mới (`Cue #1`)
1. Mở dự án **`NextAI Software & Game/App Factory (nextai-factory)`** trên Orchestrator Desktop.
2. Bấm **Cue #1 (`1. Phat trien Phan mem / Tinh nang moi`)** và mô tả yêu cầu sản phẩm.
3. Quy trình tự chạy theo [`Docs/Workflows/development.md`](Docs/Workflows/development.md):
   * Agent 0 phân loại `design_impact` (`NONE | LOW | MEDIUM | HIGH`).
   * Nếu UI/UX ở mức `MEDIUM`/`HIGH` $\rightarrow$ Agent 11 (Designer) tạo prototype trong `design/prototypes/`, mở `ao preview` và gửi `ao report --needs-input` để bạn bấm duyệt trước khi Agent 3 code production UI.
   * Agent 1 (Architect) chốt SPEC/ADR/OpenAPI $\rightarrow$ Agent 2/3 triển khai trong Git Worktree riêng $\rightarrow$ Agent 6 (Tester) + Agent 7 (Fixer) chạy Antigravity Loop (tối đa 5 vòng) $\rightarrow$ Agent 8/9/13 kiểm định $\rightarrow$ Merge vào `main`.

### Kịch bản 2: Tái dựng ("Rea") Game hoặc App sang `NextAI` (`Cue #2`)
1. Đặt source code hoặc APK hợp pháp vào `reconstruction-input/<ten-app>/`.
2. Bấm **Cue #2 (`2. Tai dung (Rea) Game/App sang NextAI`)**, nêu rõ đường dẫn thư mục và `authorization_reference` (`owner | contract | license | internal_project`).
3. Hệ thống thực thi đúng **10 mục [`Task.txt`](Task.txt) + Phase 00–20 ([`Docs/Workflows/reconstruction.md`](Docs/Workflows/reconstruction.md))**:
   * **Evidence-First:** Phân tách rõ `OBSERVED | INFERRED | NEW_DESIGN`, ghi sổ cái `.ai/reconstruction/ledger.json`.
   * **Android Kotlin + Jetpack Compose (`Task.txt` #1):** Tái cấu trúc hiện đại, không dịch máy 1:1.
   * **Clean Brand 100% (`Task.txt` #2–3):** Xóa sạch brand gốc sang `com.nextai.solution.*` / `nextai.global`, kiểm chứng bằng `node scripts/nextai-tools.mjs scan-brand`.
   * **Khóa AdMob Test Keys (`Task.txt` #4):** Khóa 100% Google Official Test IDs đúng từng loại Banner/Interstitial/Rewarded/Native; kiểm chứng bằng `node scripts/nextai-tools.mjs scan-ads .`.
   * **Backend TS/Node (`Task.txt` #5):** Dựng tại `Backend/` gồm API, CMS, Relational & OLAP Schema + seed data, tự quét cổng trống `3002..10000` (tránh `:3001` của AO).
   * **Asset 100% & Web Game Portal (`Task.txt` #6, 7, 9, 10):** Đủ 100% asset theo thiết kế, tách kho game tại `SOURCE/games/<slug>/` và tích hợp lên [`SOURCE/nextai_web_game_portal.html`](SOURCE/nextai_web_game_portal.html).
   * **Test máy thật Samsung A50 (`Task.txt` #8):** Bật *Wireless Debugging* trên Samsung A50 rồi chạy [`NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat`](NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat). Nếu điện thoại tắt, hệ thống báo trung thực `STANDBY_WAIT_WIFI_PAIR` (tuyệt đối không báo PASS giả).

### Kịch bản 3: Phản biện Đối kháng 6 Cổng — Agent 13 (`Cue #3`)
* Bấm **Cue #3 (`3. Phan bien doi khang & Kiem dinh QA`)** bất kỳ lúc nào (hoặc để lịch tối `20:30` tự chạy bằng `--kind worker`).
* Agent 13 kiểm tra 6 cổng tại [`PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md`](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md). Nếu phát hiện code stub, thiếu asset, sót brand cũ, lộ Live AdMob key hoặc báo cáo ảo $\rightarrow$ đánh `REJECTED` đẩy sang `NHIEM-VU-LAM-LAI/`. Đạt 6/6 cổng mới ghi `VERIFIED_AND_ACCEPTED` vào [`LEDGER_DOI_KHANG.json`](PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json).

---

## PHẦN 4 — NHỮNG ĐIỀU CẤM KỴ SỐNG CÒN
1. ❌ **Cấm code trực tiếp trên nhánh `main`** — luôn làm việc trên nhánh/Git Worktree do Orchestrator tách; sau khi sửa docs/config gốc nhớ `git commit` để worktree mới nhận bản mới nhất.
2. ❌ **Cấm thay Google AdMob / AdSense Live Keys** khi đang dev/test trên Samsung A50 (`ERR-20261124-003`). Chỉ thay khi Chủ tịch duyệt trong [`Tasksrequiring.md`](Tasksrequiring.md).
3. ❌ **Cấm sửa test để làm xanh** và **cấm báo PASS giả** khi chưa chạy build/test thật hoặc khi ADB offline (`ERR-20261124-002`).
4. ❌ **Cấm cấu hình lịch Cron với `--kind orchestrator`** — luôn dùng `--kind worker` để không khóa lẫn nhau với phiên Orchestrator chính (`ERR-20261124-001`).
