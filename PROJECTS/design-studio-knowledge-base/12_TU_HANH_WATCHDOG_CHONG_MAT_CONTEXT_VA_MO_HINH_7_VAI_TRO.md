# Hệ Thống Tự Khởi Động Windows, Watchdog Chống Mất Context, Quét LLM Tự Động & Mô Hình 7 Vai Trò Tinh Gọn

> **Giải quyết dứt điểm 4 bài toán vận hành thực tế của Chủ tịch Tony (`1 Person Company`):**
> 1. **Windows khởi động → AI Studio tự khởi động theo** (không cần mở tay từng dịch vụ).
> 2. **Máy đơ, mất điện, BSOD reset → Watchdog tự thức dậy khôi phục & làm tiếp việc đang dở** với **0% mất context (`Doing / Done / Pending`)**.
> 3. **Tự động quét toàn bộ LLM Models & AI Agents đang có trên máy** + giao diện/CLI **chọn đúng AI Model cho từng vai trò & từng công việc**.
> 4. **Tinh gọn từ 14–34 Agent cồng kềnh xuống còn ĐÚNG 7 VAI TRÒ SẮC BÉN** (không trùng lặp, không mất token handoff vòng vo, vẫn khớp 100% Pipeline 6 Trạm + CEO của `1Company V2.7.0`!).

---

## 1. Kiến Trúc Watchdog Daemon & Nhật Ký Chống Mất Context (`E:\1studio\infra\studio-daemon\`)

Kết hợp tinh hoa đã kiểm toán từ **`thedotmack/claude-mem v17.2.4`** (Apache-2.0 — Atomic Disk Spool, Persistent Quota Cooldown, 3/hour Self-Heal Budget, Windows Ghost-Socket Probe) + **`snarktank/ralph`** (MIT — Disk Ledger + Fresh Context Per Task) + **`OpenHands v1.49.0`** (MIT — `/alive` Liveness Watchdog) + **`Code Buddy`** (MIT — External Deterministic Verification):

```mermaid
flowchart TB
    WinBoot["Windows Startup / User Logon<br/>(Task Scheduler: 1StudioWatchdogDaemon<br/>RestartOnFailure + 5-min KeepAlive)"] --> Daemon

    subgraph Daemon["1STUDIO Watchdog Daemon (127.0.0.1:4789)"]
        PIDCheck["1. PID Liveness & Stale Lock Recovery<br/>(Phát hiện mất điện/crash ngay lập tức)"]
        Journal["2. Atomic Checkpoint Journal<br/>doing_history.jsonl + active_tasks.json<br/>(tmp -> fsync -> rename — 0 hỏng file)"]
        Scanner["3. Live LLM & AI Agent Auto-Scanner<br/>(Antigravity · Codex · Claude · Gemini · Ollama · GPU)"]
        Breaker["4. Circuit Breakers Bền Vững<br/>quota-cooldown.json · selfheal-budget.json (Max 3/1h)"]
        Watchdog["5. Heartbeat Watchdog (mỗi 5 phút)<br/>Check tiến trình · Thu hồi task kẹt · Bơm Resume Prompt"]
    end

    PIDCheck --> Journal
    Journal --> Watchdog
    Scanner --> Watchdog
    Breaker --> Watchdog
    Watchdog --> Agents["Khôi phục & Điều phối 7 Vai Trò Tinh Gọn<br/>(Bơm gọn: Đã làm + Đang làm dở + Bước kế tiếp)"]
```

### 1.1. Cơ Chế Lưu Lịch Sử "Đã Làm / Đang Làm / Việc Tiếp Theo" Không Bao Giờ Mất Context
Mọi thao tác của bất kỳ Agent nào đều đi qua **`journal-store.mjs`** (lưu bền vững ngoài Git working tree và ngoài OneDrive tại `E:\1studio\infra\studio-daemon\state\`):
1. **`doing_history.jsonl` (Append-Only Event Log):** Ghi từng sự kiện có timestamp ISO, `taskId`, `roleId`, `modelUsed`, `eventType` (`TASK_CREATED`, `STEP_DONE`, `CHECKPOINT_SAVED`, `INTERRUPTED_BY_CRASH`, `RESUMED`, `COMPLETED`, `FAILED`), `filesTouched[]`, `verificationOutput`, và `nextAction`.
2. **`active_tasks.json` (Atomic Snapshot):** Ghi theo chuẩn **Atomic Write (`write .tmp → rename`)** giữ trạng thái sống của từng task:
   - `doneSteps[]`: Danh sách đầu việc **đã hoàn tất** (có bằng chứng lệnh/file đã verify — không bao giờ làm lại!).
   - `currentStep`: Đúng bước **đang làm dở** ngay trước khi mất điện/đơ máy + `lastHeartbeatAt` + `ownerPid`.
   - `pendingSteps[]`: Các bước **sẽ làm tiếp**.
   - `invariants[]`: Luật bất biến của dự án (chống `Context Drift` — luôn được bơm lại khi thức dậy!).
3. **Quy Trình Tự Thức Dậy Sau Mất Điện / Reset Máy (`Boot Crash Recovery`):**
   - Ngay khi Windows bật lại → Task Scheduler tự khởi động `watchdog-daemon.mjs`.
   - Daemon đọc `active_tasks.json` và kiểm tra **`isPidAlive(task.ownerPid)`** (`SEC-DEV-ERR-15`: không bao giờ bị kẹt lock 6 tiếng!).
   - Mọi task đang `IN_PROGRESS` mà `ownerPid` đã chết (hoặc quá `heartbeatTimeoutMs = 10 phút` máy bị đơ) → tự động đánh dấu `RECOVERING`, ghi sự kiện `INTERRUPTED_BY_CRASH` vào `doing_history.jsonl`, **tự động sinh gói `resume-packet-<taskId>.md` siêu gọn** (chỉ gồm: *Đã xong những gì · Đang kẹt ở bước nào · Diff Git hiện tại · Luật bất biến · Đúng 1 bước kế tiếp phải làm*) và gọi lại đúng vai trò + model đã chọn (tôn trọng phanh `selfheal-budget.json <= 3 lần/giờ` chống crash-loop!).

---

## 2. Cơ Chế Tự Quét LLM Models & AI Agents + Bảng Chọn Model Động

### 2.1. Máy Quét Tự Động (`scan-llms-and-agents.mjs`)
Tự động quét thực tế toàn máy tính mỗi lần khởi động (hoặc khi bấm `Scan Now` trên UI/CLI) qua **4 nguồn đồng thời**:
1. **CLI Agents cài trên PATH:** `agy` (Antigravity), `codex`, `claude`, `gemini`, `copilot`, `aider`, `opencode`, `fastlane`, `act`, `adb`, `ffmpeg`, `docker`.
2. **Paseo / Antigravity Runtime Catalog:** Đọc toàn bộ provider & model đang active (hiện tại máy Chủ tịch quét thực tế có sẵn **16 model sống không cần API key**: **8 model `antigravity`** [`gemini-4-neon`, `gemini-4-carbon`, `gemini-4-hydrogen`, `gemini-pro-orchestrator-*`, `claude-opus-5-5`, `claude-sonnet-5-5`] + **8 model `codex`** [`gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-luna`]).
3. **Local LLM Servers (nếu bật trên workstation):** Tự động dò `Ollama` (`http://127.0.0.1:11434/api/tags`) và `LM Studio` (`http://127.0.0.1:1234/v1/models`).
4. **Phần cứng GPU (`nvidia-smi`):** Tự phân loại `MODE_A_CLOUD_CLI` vs `MODE_B_NVIDIA_GPU` (VRAM MB).

### 2.2. Cho Phép Chọn Model Linh Hoạt Theo Từng Vai Trò & Từng Tác Vụ
- Lưu cấu hình trung tâm tại [`E:/1studio/infra/studio-daemon/studio-roles.config.json`](file:///E:/1studio/infra/studio-daemon/studio-roles.config.json) và mở API `GET /api/v1/system/llm-catalog` + `PUT /api/v1/system/roles/:roleId/model` (đồng thời có CLI `node studio-ctl.mjs set-model <roleId> <provider/model> [thinking]`).
- Hỗ trợ **Failover thông minh** học từ `claude-mem` + `Aider` + `Dify`:
  - Mỗi vai trò có `primaryModel` + `fallbackModel` + `thinkingLevel`.
  - Nếu `primaryModel` dính rate-limit/quota → tự ghi `quota-cooldown.json` (60s–15m) và **tự động chuyển mượt sang `fallbackModel`** (VD: từ `antigravity/claude-opus-5-5` sang `codex/gpt-6.2-astra` hoặc `antigravity/gemini-4-neon`) mà **không làm gián đoạn công việc**! (Riêng lỗi `AUTH_ERROR` thì dừng báo rõ thay vì im lặng.)

---

## 3. Tái Cấu Trúc Tinh Gọn: Từ 14–34 Agent Cồng Kềnh → **ĐÚNG 7 VAI TRÒ SẮC BÉN**

> **Tại sao bỏ mô hình 34 agent (và gộp gọn các vai trò chồng chéo)?**
> Phân tích thực tế cho thấy có 34 agent làm phát sinh 4 bệnh chí mạng: (1) tốn gấp 4–5× token chỉ để truyền giấy tờ qua lại giữa các vai trò gần nhau, (2) đụng độ quyền sửa file, (3) phân tán trách nhiệm khi có bug, (4) khó chọn model tối ưu.
> **Giải pháp chuẩn `1STUDIO`:** Khóa **7 Vai Trò Cốt Lõi Rõ Ràng** — vừa siêu tinh gọn, **vừa ánh xạ 1–1 vào đúng 6 Trạm Độc Lập + CEO của `AGENTS.md` (1Company V2.7.0)** để giữ vững kỷ luật chống Single-Agent Collapse & 14 Hard Gates!

| # | Mã Vai Trò (`roleId`) | Tên Vai Trò | Ánh xạ Trạm `1Company` | Nhiệm Vụ Rõ Ràng (Ranh Giới Không Chồng Chéo) | Model Mặc Định Đề Xuất (Trên Máy Hiện Tại — Đổi 1 Click) | Model Dự Phòng (`Fallback`) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| **1** | **`ceo-orchestrator`** | **CEO Điều Phối & Watchdog** | Agent 0 | Lập kế hoạch, phân rã task, giữ Journal `Doing/Done`, chạy Watchdog hồi phục sau mất điện, kiểm soát ngân sách & trình Chủ tịch duyệt tại 3 Cổng. *(Không trực tiếp code sản phẩm.)* | `antigravity/gemini-4-neon` (`high`) | `codex/gpt-6.2-astra` (`high`) |
| **2** | **`architect-researcher`** | **Kiến Trúc Sư & Nghiên Cứu Thị Trường** | Trạm 1 (Gộp Agent 1 + 12) | Benchmark ≥3 đối thủ & source parity, chọn stack & giấy phép sạch, thiết kế DB DDL / OpenAPI / ADR / Spec, tra `Context7` khóa API thật. *(Chỉ đọc + viết Docs/Contracts.)* | `antigravity/claude-opus-5-5` (`high`) | `codex/gpt-6.2-astra` (`xhigh`) |
| **3** | **`design-director`** | **Giám Đốc Thiết Kế & Icon/Motion** | Trạm 2 (Agent 11) | Dựng 3 hướng so sánh (`oil-ui`), khóa **`DESIGN.md`** + **`.interface-design/system.md`** + **1 bộ Icon đồng bộ**, sinh ảnh Banana AI, chạy `impeccable v4.13.1` (62 rules, 0 FAIL). | `antigravity/gemini-4-neon` (`high`) | `antigravity/claude-sonnet-5-5` (`high`) |
| **4** | **`backend-cms-devops`** | **Kỹ Sư Backend, DB, CMS 10 Phân Hệ & DevOps** | Trạm 3 (Gộp Agent 2 + 4 + 5 + 10) | Code Server/API/Auth/RLS/Billing/Durable Queue, 10-Module CMS (`M01–M10`), Cloudflare R2 + HLS `.m3u8`, FastAPI/Supabase, Local GPU Sidecars, Chrome CDP Bridge, CI `act`/`fastlane`. | `codex/gpt-6.2-astra` (`high`) | `antigravity/claude-sonnet-5-5` (`high`) |
| **5** | **`frontend-mobile-game`** | **Kỹ Sư Web UI, Mobile, Desktop & Game 2D/3D** | Trạm 4 (Agent 3) | Code Web App (`shadcn v4`/Tailwind v4/VueFlow/Sonner/Icon), Light-First `/cms`, Desktop (`Electrobun`), Mobile (`Capacitor`/`Expo`/Kotlin Compose), Game 2D/3D (`Phaser 4.3`/`R3F 9.8`). | `codex/gpt-6.2-sol` (`medium`) | `antigravity/gemini-4-neon` (`medium`) |
| **6** | **`qa-verifier-fixer`** | **Kỹ Sư Kiểm Thử Thực Chiến & Sửa Lỗi (TDD)** | Trạm 5 (Gộp Agent 6 + 7 tách pha) | Chạy Playwright MCP / Chrome DevTools (Real-Click + DOM Geometry + Mobile `390px`), `mobile-mcp` trên LDPlayer 14 / ADB (`adb pull`), `oil-motion-effect`, chạy TDD & sửa lỗi theo **3-Fix Breaker** *(không được tự sửa test để làm xanh!)*. | `antigravity/claude-sonnet-5-5` (`high`) | `codex/gpt-6.2-sol` (`high`) |
| **7** | **`security-legal-auditor`** | **Kiểm Toán An Ninh, Pháp Lý & Phản Biện 14 Cổng** | Trạm 6 (Gộp Agent 8 + 9 + 13) | **Độc lập tuyệt đối (Read-Only + Quyền Phủ Quyết):** Chạy `ship-safe --no-ai`, kiểm OWASP Agentic 2026 & RLS, kiểm toán bản quyền thương mại, soi trực tiếp ảnh PNG thật & chấm **14/14 Hard Gates** (`NOT ASSESSED` đứng trên `APPROVE`). | `antigravity/claude-opus-5-5` (`high`) | `codex/gpt-6.2-astra` (`high`) |

### Tùy Chọn Gói Chuyên Gia Gọi Theo Nhu Cầu (`On-Demand Domain Packs` — Chỉ Bật Khi Đúng Dự Án)
- **Khi làm Phim AI:** Gắn thêm Skill **`ai-film-director-1studio`** vào Vai trò #2/#3/#5 (không cần đẻ thêm 10 agent dư thừa!).
- **Khi làm Game Chuyên Sâu:** Gắn thêm Skill **`Phaser 4` / `awesome-gamedev-agent-skills` / `Playable-First`** vào Vai trò #2/#5/#6.
- **Tác vụ nhẹ/tóm tắt lịch sử/commit (`Weak Summarizer` học từ `Aider`):** Giao riêng model nhẹ siêu nhanh (`antigravity/gemini-4-carbon` hoặc `codex/gpt-6-luna`) để tiết kiệm 80% chi phí/quota!
