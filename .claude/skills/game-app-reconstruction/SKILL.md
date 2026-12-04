---
name: game-app-reconstruction
description: Quy trình tái dựng ("rea") Game & App theo cơ chế 1Company V2.2.0 (6 Trạm đa Agent độc lập, Benchmark Source & Thị trường, Design Mode chống AI Slop + Banana AI Image, CMS 10 phân hệ, Playwright/DevTools & Emulator/ADB).
---

# Skill Adapter: Game & App Reconstruction (`Task.txt` + Standard V2.2.0)

Kích hoạt khi nhận yêu cầu tái dựng, rebrand hoặc xây dựng lại Game/App từ source/APK sang hệ sinh thái **NextAI**.

## Quy trình 6 Trạm Bắt Buộc (Cấm 1 Agent Tự Làm Trọn Gói!)
1. **Khởi tạo & Ủy quyền (Agent 0 — CEO-Orchestrator):**
   - Đọc TIER 0 (`AGENTS.md`, `Docs/rules.md`, `Task.txt`, `PROJECT_ERROR.md`, `ACQUIREMENTS.md`).
   - Xác nhận **Authorization Gate** (`authorization_reference` & `authorization_status: approved`).
   - Chạy `node scripts/1company-orchestrate.mjs init-project <dir> <projectId>` để thiết lập khung quản trị đầy đủ và tách việc qua `ao spawn` (hoặc subagent chuyên biệt cho từng Trạm 1→6).
2. **Trạm 1 — Discovery & Benchmark (Agent 1):**
   - Thực thi `.agents/skills/market-benchmark-and-parity/SKILL.md`: nạp source chỉ đọc vào `reconstruction-input/`, lập bảng đối chiếu 100% tính năng gốc (`OBSERVED | INFERRED | NEW_DESIGN`) **VÀ** so sánh với tối thiểu 3 đối thủ đầu ngành trên thị trường.
   - Xuất `Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md`, `.ai/benchmarks/benchmark-report.json`, `Docs/Architecture/overview.md`, `Docs/Contracts/openapi.yaml`, `AGENT-BAO-CAO/Agent_1-ARCHITECT_bao-cao-so-01.md`.
3. **Trạm 2 — Design System, Prototype & Banana AI Assets (Agent 11):**
   - Thực thi `.agents/skills/design-mode/SKILL.md`: nạp `hallmark`, `interface-design`, `impeccable`, `ui-ux-pro-max`; chốt giao diện **Light-First / Domain-Native** (cấm màu tối lem nhem mặc định), sinh đủ 100% ảnh minh họa/bìa/banner bằng **Banana AI (`image-generator`)**, chạy `sloplint.mjs --render` (`0 FAIL`), nộp `AGENT-BAO-CAO/Agent_11-DESIGNER_bao-cao-so-01.md`.
4. **Trạm 3 — Backend, OLAP & 10-Module Production CMS (Agent 2 & 5):**
   - Thực thi `.agents/skills/production-cms-standard/SKILL.md`: dựng `Backend/` TypeScript strict, tự dò cổng trống `0.0.0.0`+`127.0.0.1` (`3002..10000`), JWT+HMAC VIP, AdMob SSV, IAP idempotency, Relational+OLAP SQL, Local CDN + Zero-Orphan GC và **đầy đủ 10/10 phân hệ CMS quản trị thật**. Nộp `AGENT-BAO-CAO/Agent_2-BACKEND_CMS_bao-cao-so-01.md`.
5. **Trạm 4 — Web Client, HTML5 Games & Android Kotlin Compose (Agent 3):**
   - Xây Web App, CMS 10 phân hệ, HTML5 Games (`SOURCE/games/<slug>/`) và Android **Kotlin + Jetpack Compose** (`com.nextai.solution.*`, 100% sạch brand gốc, khóa **Google Official AdMob Test IDs `3940256099942544`**, null-safe Gson, async `MobileAds` + lazy TTS chống ANR). Nộp `AGENT-BAO-CAO/Agent_3-FRONTEND_MOBILE_bao-cao-so-01.md`.
6. **Trạm 5 — Live QA: DevTools, Playwright E2E & Android AVD/Device (Agent 6 & 7):**
   - Mở **Chrome DevTools MCP** + chạy **Playwright Chromium E2E** kiểm chứng 0 console error, 0 ảnh vỡ, 0 SVG placeholder, 0 `NaN`/`undefined`, 0 overflow desktop & mobile 390px, test đủ 10 phân hệ CMS và mọi game HTML5. Nếu phát hiện ảnh thiếu/lỗi → kích hoạt ngay Banana AI Image.
   - Build APK (`JDK 17`) + Unit Tests + cài chạy lạnh trên thiết bị thật (Samsung A50 / LDPlayer / Android AVD), chụp ảnh màn hình thật xác nhận render UI + `0` crash logcat. Nộp `AGENT-BAO-CAO/Agent_6-TESTER_bao-cao-so-01.md`.
7. **Trạm 6 — Adversary Audit 10 Cổng (Agent 9 & 13):**
   - Thực thi `.agents/skills/adversary-qa-gate/SKILL.md` (`node scripts/1company-orchestrate.mjs audit-gates <dir>`). Chỉ báo `ao report --done` khi đạt 10/10 cổng.
