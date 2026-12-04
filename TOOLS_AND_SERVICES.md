# TOOLS_AND_SERVICES.md — Sổ Tay Công Cụ & Dịch Vụ Dùng Chung (`1STUDIO`)

> Mọi công cụ nặng đã cài toàn cục trên máy tính này được dùng chung qua đường dẫn chuẩn bên dưới (không nhân bản gigabyte binary vào từng dự án mới).

## 1. Bộ Script Vận Hành Nội Bộ (`E:\1STUDIO\scripts\`)

| Công cụ | Lệnh chạy (từ `E:\1STUDIO`) | Chức năng |
| :--- | :--- | :--- |
| **Khởi tạo dự án mới (Pipeline 6 Trạm)** | `node scripts/1company-orchestrate.mjs init-project "PROJECTS/<ten>" "<project-id>"` | Tạo khung chuẩn 1Company V2.9.7 (AGENTS, rules, skills, benchmarks, design gate, Playbook) cho dự án mới. |
| **Kích hoạt 6 Trạm qua `ao spawn`** | `node scripts/1company-orchestrate.mjs spawn-pipeline "<project-id>" "<mô tả>" [--execute]` | Phân rã & chạy 6 trạm độc lập chống Single-Agent Collapse. |
| **Kiểm định 14 Cổng (Agent 13)** | `node scripts/1company-orchestrate.mjs audit-gates "PROJECTS/<ten>"` | Kiểm tra tự động 14 Hard Gates trước khi bàn giao. |
| **Kiểm định toàn Workspace** | `node scripts/verify.mjs` | Kiểm tra 11 cổng chuẩn Standard V2.1.2 (files, JSON schema, skill sync, AdMob key scan, toolchain). |
| **Kiểm định Bộ Nhớ Tri Thức** | `node scripts/validate-project-memory.mjs` | Kiểm tra toàn vẹn `PROJECT_ERROR.md` (`26 ERR`) & `ACQUIREMENTS.md` (`28 ACQ`). |
| **Tiện ích NextAI Tools** | `node scripts/nextai-tools.mjs health` / `find-port` / `scan-ads .` | Kiểm tra môi trường, tìm cổng Backend trống (`3002–10000`), quét rò rỉ Live AdMob key. |
| **Khởi động & Đồng bộ `ao`** | `KHOI_DONG_ORCHESTRATOR.bat` (`scripts/bootstrap_orchestrator.ps1`) | Đăng ký dự án `1studio-factory`, nạp Cues và Automations `--kind worker` lên daemon `ao`. |

---

## 2. Công Cụ & Kho Tri Thức Toàn Cục Trên Máy (Dùng Chung)

| Nhóm | Đường dẫn / Cổng | Ghi chú vận hành |
| :--- | :--- | :--- |
| **Agent Orchestrator (`ao`)** | `E:\orchestrator` · Daemon `127.0.0.1:3001` | Mọi automation bắt buộc `--kind worker` (`ERR-20261124-001`). Mọi backend dự án mới dùng cổng động `3002–10000`. |
| **Kho Skills Thiết kế & Marketing** | `E:\Skills\DESINGER\_antigravity_plugins\` & `E:\Skills\_antigravity_plugins\` | Bắt buộc nạp `hallmark`, `interface-design`, `impeccable`, `ui-ux-pro-max` khi làm UI; `marketingskills` khi làm GTM/SEO/CRO. |
| **AI Media Suite (`subtitle-all`)** | `D:\VAN-HANH\TOOLS\subtitle-all` (`ensure-subtitle-all.ps1`) | Whisper transcription, SRT/VTT, subtitle burn-in, Edge TTS, tóm tắt/dịch đa ngôn ngữ. |
| **AI Downloader Web** | `D:\VAN-HANH\TOOLS\AI-downloader` · `:3080` (`AI-Downloader-Web`) | Dịch vụ tải media dùng chung qua Windows Task Scheduler. |
| **Offline Whisper Models & Deno** | `E:\ProgramFile\whisper-models` & `E:\ProgramFile\deno\deno.exe` | Speech-to-text offline (cắt từng đoạn 600s tránh OOM `silero-vad`, xem `ERR-20261204-027`). |
| **Android Build & Device QA** | `E:\AndroidSDK\jdk17\`, `E:\ProgramFile\gradle-8.9\`, `adb`, `E:\LDPlayer\LDPlayer14` | Thiết bị thật: Samsung Galaxy A50s (Android 11, 192 MB cap — bắt buộc `largeHeap` + `RGB_565` theo `ACQ-20261204-027`) & Samsung Galaxy A07 (Android 16). |
| **Playwright & Chrome DevTools** | Global Playwright Chromium + Chrome DevTools MCP | Audit runtime geometry, 0 ảnh vỡ, 0 console/network error, mobile `390px` & desktop `1440px`. |

---

## 3. Quy Chuẩn Dịch Vụ Localhost Bền Vững Cho Dự Án Mới

Khi một dự án mới tại `E:\1STUDIO\PROJECTS\<ten>\` có Backend/Web chạy localhost:
1. Chọn cổng cố định trong dải `3002–10000` (tránh `3001` của `ao` và `5104` của Drama Novel) qua `node scripts/nextai-tools.mjs find-port`.
2. Tạo bộ launcher `ensure-<project>-backend.ps1` + `start-<project>-hidden.vbs` và đăng ký **Windows Scheduled Task** (`AtLogOn` + tự hồi sinh) — tuyệt đối không để server chạy như tiến trình con của phiên AI.
