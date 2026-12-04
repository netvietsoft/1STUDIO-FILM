# Docs/rules.md — Canonical Engineering Rules (`Development Workspace Standard V2.2.0` + `NextAI 1Company`)

> Cùng với [`AGENTS.md`](../AGENTS.md), file này là **Canonical Runtime Law (TIER 0)** cho mọi AI Agent trong workspace.

---

## 1. Phạm vi & Tech Stack chuẩn
Hệ thống **CHỈ** xây dựng **Phần mềm (Web / Backend / CMS / Mobile / Desktop)** và **Tái dựng (Reconstruction / Rebrand) Game & App**.
* **Android App / Game (`Task.txt` #1):** Kotlin + Jetpack Compose (Clean Architecture / MVVM, Gradle Kotlin DSL, JDK 17, `in-process` compiler option tránh OOM daemon, null-safe Gson/Moshi models, khởi tạo `MobileAds` & `TextToSpeech` bất đồng bộ ngoài Main Thread chống ANR).
* **Backend & Production CMS (`Task.txt` #5 + `CMS_MINIMUM_STANDARD.md`):** TypeScript (`strict: true`) + Node.js (`>= 20 LTS`) đặt tại `Backend/`, gồm API REST/OpenAPI, **CMS Quản trị đầy đủ 10 phân hệ** (Auth/RBAC/AuditLog, OLAP+Export, Content Full CRUD+Bulk, Chapter/Sub-Item Editor, Categories/Tags CRUD, Home Layout/Banners, User/Wallet/VIP CRM, IAP/Pricing/Promo, Moderation Center, Media Library + Ads/Config), Relational & OLAP Schema + seed data.
* **Backend Port Policy (`Task.txt` #5 & `ACQ-20261124-002`):** Tự động quét cổng trống kiểm tra đồng thời `0.0.0.0` và `127.0.0.1` trong dải `3002..10000` (tránh `:3001` của `ao` daemon và cổng legacy).
* **Web Reader / App & Web Game Portal (`Task.txt` #9–10):** Giao diện thiết kế theo **Design System V2.2.0 (Light-First / Domain-Native, chống AI slop)**; gom mã nguồn từng game trong `SOURCE/games/<game-slug>/` và tích hợp vào cổng Web Game HTML5.
* **Workspace Tooling (`ACQ-20261124-003`):** Node.js ESM thuần (`scripts/*.mjs`), kết hợp Playwright Chromium E2E & Chrome DevTools MCP.

## 2. Quy chuẩn Thiết kế Chống AI Slop & Asset Banana AI
* Mọi sản phẩm UI mới PHẢI nạp bộ design skills đã cài tại `E:\Skills\DESINGER\_antigravity_plugins\` (`hallmark`, `interface-design`, `impeccable`, `ui-ux-pro-max`).
* Chạy kiểm tra tự động `sloplint.mjs --render` trước khi bàn giao (0 `FAIL`).
* **Cấm mặc định nền tối lem nhem** cho App đọc sách, Web nội dung và Admin CMS; dùng Light-First sạch, tương phản cao, tách lớp rõ ràng, vector SVG icons (cấm dùng emoji làm icon).
* **Cấm ảnh SVG chữ làm ảnh bìa/banner**; khi phát hiện ảnh thiếu/lỗi (`naturalWidth === 0`), bắt buộc gọi **Banana AI (`image-generator`)** tạo ảnh thật và đồng bộ cả Web/CDN lẫn Android assets.

## 3. Quy chuẩn Đối chuẩn Source & Thị trường (Benchmark Gate)
* Mọi dự án mới hoặc tái dựng PHẢI hoàn thành `Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md` và `.ai/benchmarks/benchmark-report.json` trước Design Freeze và thẩm định lại trước Release.
* Bắt buộc đối chiếu 1-1 với mã nguồn gốc (nếu là tái dựng, `source_parity_score >= 90%`) VÀ so sánh với tối thiểu **3 đối thủ đầu ngành trên thị trường** (chấm điểm 6 tiêu chí + lập danh sách Gap-to-Beat).

## 4. Quy chuẩn Thương hiệu NextAI & Quảng cáo (`Task.txt` #2–4)
* **Danh sách định danh thương hiệu hợp lệ duy nhất:**
  `next`, `nextai`, `next.ai`, `nextai.solution`, `nextai.technology`, `nextai.global`, `nextaiglobal`, `nextaitechnology`, `nextaisolution` (Android package root: `com.nextai.solution.*`).
* **Brand Sanitization Rule:** 0 chuỗi brand gốc sót lại trong mã nguồn sản phẩm mới.
* **AdMob / AdSense Safe Test Rule (`ERR-20261124-003`):** 100% Google Official Test Publisher `3940256099942544`; cấm gắn Live Keys khi chưa có Human Approval trong `Tasksrequiring.md`.

## 5. Testing, DevTools, Playwright & Thiết bị thật
* **Cấm sửa test để làm xanh.** Tester (Agent 6) không sửa production code; Fixer (Agent 7) không sửa test.
* **Kiểm thử trình duyệt thực tế (Bắt buộc):** Chạy **Chrome DevTools MCP** + **Playwright Chromium E2E** xác nhận `0` console error, `0` HTTP error, `0` ảnh vỡ (`naturalWidth > 0`), `0` SVG cover placeholder, `0` chữ `NaN`/`undefined`, `0` tràn ngang trên cả Desktop (`1440×900`) & Mobile (`390×844`), kiểm thử tương tác đủ 10 module CMS.
* **Kiểm thử Android thực tế:** Build APK + Unit Tests + cài chạy lạnh trên thiết bị thật (Samsung A50 / thiết bị ADB đang gắn) hoặc Android AVD / LDPlayer; bắt buộc chụp ảnh màn hình thật xác nhận render đúng UI + `0` crash logcat (cấm báo PASS giả nếu thiết bị offline).

## 6. Dependency, Security, Memory & Git Conventions
* Kiểm tra 8 tiêu chí dependency trước khi cài thư viện mới; ghi ADR khi đổi kiến trúc.
* Luôn tra cứu & cập nhật `PROJECT_ERROR.md` và `ACQUIREMENTS.md`.
* **3-Strike / Loop Guard:** Quá 3 lần kẹt cùng lỗi $\rightarrow$ dừng, báo `[NEED_HUMAN_INTERVENTION]` và `ao report --stuck`.
* Cấm `git push --force`, `git reset --hard`, `git clean -fd`. Tuyệt đối trung thực với bằng chứng chạy thực tế.
