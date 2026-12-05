# Bản Đồ Tích Hợp Chuẩn Thương Mại Cho `1STUDIO` & Kế Hoạch Nâng Cấp Máy Local

> **Phương châm:** *Do Smart Things — Chọn đúng vũ khí tốt nhất trong 23 repo (bỏ rác, cách ly rủi ro, không trùng lặp công cụ) để lắp ghép thành 4 dây chuyền thương mại chuẩn Top 1% của `1STUDIO` / `NextAI`.*

---

## 1. 4 Bộ Công Thức Chuẩn Đóng Gói Sẵn (Bấm Chạy Cho Mọi Dự Án Thương Mại)

### Công Thức A — Web SaaS, Landing Page Chuyển Đổi Cao & CMS Quản Trị 10 Phân Hệ (`1Company V2.7.0`)
| Lớp | Lựa chọn chuẩn `1STUDIO` | Lý do chọn (0% nợ pháp lý) |
| :--- | :--- | :--- |
| **Quy trình Thiết kế** | `oil-ui` (3 hướng so sánh offline) → chốt **`DESIGN.md` (Google Stitch YAML)** → khóa **`.interface-design/system.md`** | Hết AI Slop, 100% nhất quán giữa các Agent. |
| **Frontend & UI Kit** | **React 19 + Vite/Next + Tailwind v4 + `shadcn/ui v4` (`base` hoặc `radix`) + `Sonner v2.0.8` + `Lucide` (hoặc Phosphor/Tabler)** | 100% MIT/ISC, sở hữu toàn bộ code component, tự động nhận `DESIGN.md`. |
| **Hiệu ứng chọn lọc** | **Landing (`Persuade`):** tối đa 2 primitive MIT của `MagicUI` + `MengTo/Skills` (14 SVG packs / Three.js) · **CMS/Dashboard (`Operate`):** Light-First sạch tuyệt đối (`1Company V2.7.0`), **0 hiệu ứng màu mè**. | Đạt song song cả tỷ lệ chốt đơn cao lẫn độ sắc nét quản trị. |
| **Backend & DB** | **Supabase** (Postgres 17 + GoTrue Auth + PostgREST + Storage gắn **Cloudflare R2** + Deno Edge, khóa chặt RLS + `SafeSqlFragment`) — hoặc **Bun + Express 5 + SQLite WAL/Postgres** cho phần mềm cài máy local. | Apache-2.0 sạch, scale mượt từ 1 người lên trăm nghìn user. |
| **Cổng QA & Chống Slop** | **`impeccable v4.13.1`** (62 rule Rust + `--sarif`) + **`oil-motion-effect/motion_check.mjs`** + **`Playwright MCP` / E2E Real-Click & DOM Geometry** + **`1Company` 14 Hard Gates**. | Kiểm định tất định bằng máy, 0 chấm điểm cảm tính. |

### Công Thức B — Ứng Dụng Mobile Thương Mại (iOS & Android)
- **Trường hợp 1 — Đóng gói Web App / CMS Companion (`F12`) / Game HTML5 thành APK siêu tốc:**
  - Dùng **`ionic-team/capacitor` (MIT)** + Vite build (`dist/`) + `CapacitorHttp` + Gradle local trên Windows → test trực tiếp trên **LDPlayer 14** bằng `adb install` & `adb pull` ảnh chụp thật.
- **Trường hợp 2 — Consumer App đa nền tảng iOS + Android cần cảm giác Native 120fps & OTA Update:**
  - Dùng **`expo/expo` (MIT, SDK v55–v58)** + `Expo Router` + **CNG (`expo prebuild` + `@expo/fingerprint`)** + `expo-ui` (SwiftUI/Compose) + `Supabase` backend + `eas build --local` (hoặc EAS Cloud cho build iOS từ Windows).
- **Trường hợp 3 — App Android chuyên sâu / Tái dựng APK thương hiệu `NextAI`:**
  - Giữ nguyên dây chuyền **Kotlin Jetpack Compose (`com.nextai.solution.*`)** + Google Android Skills đã có sẵn trên máy + `impeccable` `android.md` (Material 3) + khóa AdMob Test Key `3940256099942544`.

### Công Thức C — Phần Mềm Desktop & Studio AI (`1STUDIO AI Film Engine`)
- **Nền tảng cốt lõi:** Giữ nguyên kiến trúc đã khóa tại [`1studio-film-studio-spec/`](file:///E:/1studio/PROJECTS/1studio-film-studio-spec/00_README_DIEU_PHOI_VA_START_CHECKLIST.md) (`Toonflow-app` MIT + `Electrobun` + Win32 Job Object + `LOCAL_CLI` + `CHROME_CDP_ASSISTED`) và **gia cố thêm 4 mảnh ghép từ kho 23 repo này:**
  1. Nối **`microsoft/playwright-mcp` (`--cdp-endpoint http://127.0.0.1:9222`)** làm bộ khám phá ARIA Accessibility Snapshot cho `Chrome CDP Bridge` (bền vững hơn CSS selector gấp nhiều lần!).
  2. Áp **4 Luật Thép & Sổ cái chống nén `progress.md`** của **`obra/superpowers v7.0.2`** cho các phiên code dài xuyên đêm của 6 Trạm Agent.
  3. Dùng **`upstash/context7`** (qua CLI `ctx7` hoặc MCP) giúp Agent 2 & Agent 3 luôn tra đúng API thật của Tailwind v4, VueFlow, Three.js r187, Phaser 4.3, Supabase PG17 mà không bịa code.
  4. Dùng **`@react-three/fiber@9.8.1`** (`frameloop="never"` + `advance()`) cho mọi sản phẩm web 3D tương tác / Product Viewer / Previs dựa trên React 19!

### Công Thức D — Studio Sản Xuất Game Thương Mại (2D HTML5 · 3D Web · Godot 4)
| Loại Game | Stack chuẩn `1STUDIO` | Quy trình bắt buộc |
| :--- | :--- | :--- |
| **Game 2D HTML5 / Playable Ads / APK WebView (`SOURCE/games/`)** | **`Phaser 4.3.0`** (MIT, 313–345 KB gzip) + Vite + TypeScript + **32 official Phaser skills** + **`Capacitor`** (nếu đóng gói Play Store) | Áp **Playable-First (`/prototype → grow`)** của `Claude-Code-Game-Studios` + tách thuần logic test bằng Vitest + `asset_report.py` kiểm tra alpha + Playwright WebGL smoke test + `-18 LUFS` mobile audio! |
| **Game 3D Web / Trải nghiệm tương tác** | **`@react-three/fiber@9.8.1`** + `drei` + `rapier` + `zustand` + `@react-three/eslint-plugin` + `MengTo/Skills` (`3d`/`game-combat` VFX) | Khóa `DPR <= 1.5`, 1 `<Canvas>` duy nhất, 0 allocation trong `useFrame`, `THREE.Timer` không tham số. |
| **Game Indie PC/Steam/Mobile Native** | **Godot 4.4–4.7+** + `awesome-gamedev-agent-skills` (16 Godot skills) + `Claude-Code-Game-Studios` (5 Godot agents) | **Chỉ dùng Godot CLI Headless chính thống** (`--headless --import`, `--write-movie`, `gdUnit4`, băm hash PNG) — **tuyệt đối CẤM cài `sandraschi/godot-mcp`**! |

---

## 2. Lộ Trình Nâng Cấp Ngay Trên Máy `1STUDIO` (Làm 1 Lần, Xài Cho Mọi Dự Án Sau)

| Ưu tiên | Hạng mục nâng cấp | Trạng thái hiện tại trên máy | Hành động khuyến nghị (An toàn 100%) |
| :---: | :--- | :--- | :--- |
| **P0** | **Nâng cấp `impeccable` `4.9.2 → 4.13.1`** | `E:\Skills\DESINGER\_antigravity_plugins\impeccable\` đang ở `v4.9.2` | Cập nhật lên bản `v4.13.1` (62 rule Rust + SARIF + 24 lệnh) từ kho vừa tải + set `DO_NOT_TRACK=1`, `IMPECCABLE_PRO=off`. |
| **P0** | **Kích hoạt `obra/superpowers v7.0.2`** | Chưa cài vào plugin chính | Đã có sẵn `.antigravity-plugin/` trong `repos\obra__superpowers\` — nạp vào hệ thống skill để áp 4 Luật Thép TDD/Debug/Verify cho toàn bộ 6 Trạm! |
| **P1** | **Tích hợp `oil-motion-effect` + `oil-ui` comparator** | Chưa cài | Đóng gói `scripts/spring.mjs`, `scripts/motion_check.mjs` và `scripts/build_explorer.py` (MIT, 0 deps) làm công cụ bắt buộc của Agent 11 (Designer) & Agent 6 (QA). |
| **P1** | **Cài CLI `ctx7` (`Context7`) & `Playwright MCP`** | Đã có Chrome DevTools MCP; chưa có `ctx7` & `playwright-mcp` | Cài `ctx7` CLI (tiết kiệm token, Free 1.000 calls/tháng) + cấu hình `@playwright/mcp` hỗ trợ `--cdp-endpoint http://127.0.0.1:9222` (tắt `browser_run_code_unsafe`). |
| **P1** | **Nạp gói GameDev Skills sạch (`Phaser 4` + `awesome-gamedev-agent-skills`)** | Chưa nạp vào `.agents/skills/` | Copy chọn lọc router + nhóm `web-engines`/`disciplines`/`godot` (Apache-2.0) + `node_modules/phaser/skills/` (32 skills) khi chạy dự án Game. |
| **P2** | **Nhặt tay Security Skills từ `github/awesome-copilot`** | Chưa nạp | Lọc riêng 4 skill/agent bảo mật cực mạnh: `agent-owasp-compliance` (ASI01–10), `trojan-skill-hunter`, `supabase-rls-policies`, `secrets-scanner`. |
| **CẤM** | **Cách ly `sandraschi/godot-mcp` & chặn cài bulk `sickn33`** | Đã lưu chỉ đọc trong `repos/` | Giữ nguyên trạng thái kho tham khảo đọc-chỉ; cấm kích hoạt tự động để tránh Critical RCE & nhiễm AGPL/FSL! |
