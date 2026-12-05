# 1STUDIO AI Film Engine (`NextAI Film Studio`) — Master Điều Phối & Checklist START (`V2.0 — 113-Repo Unified Edition`)

> **Trạng thái kho Spec:** `V2.0 — 100% READY FOR EXECUTION` (Nâng cấp đồng bộ ngày `05/12/2026` sau khi chưng cất trọn bộ **113 Repo GitHub + 35+ Hugging Face Weights + 35 Video + Forensic 24fps EP01 (`4.412` frames) + 265 Mã Lỗi**)
> **Chủ đầu tư:** Chủ tịch **Tony** — `1 Person Company` (`E:\1STUDIO`)
> **Phương châm cốt lõi:** **Do Smart Things — Top 1% World Studio** (*Lên Spec 1 lần sắc như dao cạo — 7 Vai Trò tinh gọn code 1 lần chạy chuẩn thương mại, 0 đập đi xây lại, 0 nợ pháp lý, 0 mất context khi mất điện*).
> **Chuẩn vận hành:** `1Company V2.7.0` + **7 Vai Trò Chọn Model Động (`http://127.0.0.1:4789/`)** + **Watchdog Auto-Start Windows** + **14/14 Hard Gates** + **0-API-Key Mặc Định (`LOCAL_CLI` + `CHROME_CDP_ASSISTED` + `LOCAL_GPU`)**.

---

## 1. Bản Đồ Toàn Bộ Hệ Sinh Thái Tri Thức, Skills Toàn Cục & Bộ Spec V2.0 Đã Cất Kho

| # | Gói tài sản / Tài liệu | Đường dẫn | Nội dung & Công dụng cho 7 Vai Trò Code |
| :---: | :--- | :--- | :--- |
| **Skill 1** | **Global Skill Đạo diễn Phim AI (18 files, 3.05 MB)** | [`ai-film-director-1studio/SKILL.md`](file:///E:/Skills/_antigravity_plugins/1studio-ai-film-director/skills/ai-film-director-1studio/SKILL.md) | 9 bước sản xuất phim, 3 Cổng duyệt, **95 lỗi làm phim & 26 Cấm Kỵ** (gồm **Cổng Tiền Kỳ 6 Bộ `AF-ERR-85/86`**, **Cấm Bỏ Shot Lỗi & Gen Chỉ Thoại + Check Log Hậu Kỳ `AF-ERR-87`**, **Hậu kỳ Local mượt 8s/15s `AF-ERR-83/84`** & **8 Luật Forensic 24fps `AF-ERR-88..95`**), 26 prompt templates, 137 cú máy Striped Pill, 1.645 presets, 115 FCML, `qa4.py`, `de-slop.md`. |
| **Skill 2** | **Global Skill Thiết kế, Icon & Chống Slop** | [`design-product-studio-1studio/SKILL.md`](file:///E:/Skills/DESINGER/_antigravity_plugins/1studio-design-and-icons/skills/design-product-studio-1studio/SKILL.md) | `DESIGN.md` Stitch YAML, `.interface-design/system.md`, **13 bộ Icon đồng bộ**, **30 lỗi AI thiết kế**, `oil-motion-effect` (`spring.mjs`, `motion_check.mjs`, `build_explorer.py`) + **`impeccable v4.13.1`** (62 rule Rust). |
| **Skill 3** | **Global Skill Kỹ nghệ, Bảo mật, DevOps & 7 Vai trò** | [`engineering-security-studio-1studio/SKILL.md`](file:///E:/Skills/_antigravity_plugins/1studio-engineering-security/skills/engineering-security-studio-1studio/SKILL.md) | `ship-safe v11.1.0`, `prismor v1.82.1`, OWASP Agentic 2026, Supabase RLS, `mobile-mcp`, `act`, `fastlane`, `Phaser 4.3`, `R3F 9.8`, Payment VN/Global, Deploy 3-2-1 + **`fastapi-2026-1studio`** + **`obra/superpowers v7.0.2`** (15 skills). |
| **Daemon** | **Watchdog Auto-Start Windows & Chọn Model 7 Vai Trò** | [`E:/1studio/infra/studio-daemon/watchdog-daemon.mjs`](file:///E:/1studio/infra/studio-daemon/watchdog-daemon.mjs) | Đang chạy sống qua Windows Task Scheduler tại **`http://127.0.0.1:4789/`** — tự quét LLM/Agents, đổi model 1 click, lưu Journal `Doing/Done/Pending` chống mất context khi mất điện/reset, giám sát cầu nối Chrome `Flow Bridge :8765` + CDP `:9222`, nối thẳng [`scripts/1company-orchestrate.mjs`](file:///e:/1studio/scripts/1company-orchestrate.mjs). |
| **Bridge** | **Cầu Nối Chrome Google Flow/Veo (`ExtentionVideo` + `FilmOS`)** | [`E:/1studio/TOOLS/ExtentionVideo/`](file:///E:/1studio/TOOLS/ExtentionVideo/README.md) · [`E:/1studio/TOOLS/FilmOS/`](file:///E:/1studio/TOOLS/FilmOS/README.md) | Cầu nối Chrome thực chiến `127.0.0.1:8765` (`1StudioFlowBridge`, MCP `flow-bridge`: `send_scenes_to_flow` / `flow_bridge_status`) + MV3 Extension `"Claude to Flow"` (`chrome.debugger` trusted input vượt lỗi `isTrusted` trên Google Flow, queue bền `SHOT_001..N`) + **Global Skill `flow-batch-video`** + ghi ground-truth corpus JSONL vào `E:\1studio\TOOLS\FilmOS\Docs\superpowers\research\corpus\corpus.jsonl`. |
| **File 0** | **Tổng quan điều phối & Checklist START V2.0** | [`00_README_DIEU_PHOI_VA_START_CHECKLIST.md`](file:///E:/1studio/PROJECTS/1studio-film-studio-spec/00_README_DIEU_PHOI_VA_START_CHECKLIST.md) | Tài liệu này: Stack 100% sạch bản quyền, Dual Hardware Mode, **14 Luật Pháp lý & An ninh cứng**, và Checklist 3 bước bấm `START`. |
| **File 1** | **Sổ Đen 96 Lỗi Code Chí Mạng (`ENG-ERR-01 → 96`)** | [`01_TRI_THUC_VA_SO_DEN_LOI_CODE_WEB_APP_AI_VIDEO.md`](file:///E:/1studio/PROJECTS/1studio-film-studio-spec/01_TRI_THUC_VA_SO_DEN_LOI_CODE_WEB_APP_AI_VIDEO.md) | 12 Tầng phòng thủ kỹ thuật từ 113 repo + Forensic 24fps EP01: Canvas, WebCodecs, Video SaaS, Desktop Win32, Local GPU, NLE, CMS, Chrome CDP, Icon/Tailwind v4/Motion, AppSec/MCP/Watchdog, Payment/RLS/FastAPI/Deploy 3-2-1, **Hậu kỳ Local 8s/15s (`ENG-ERR-86`)**, **Cổng Tiền Kỳ 6 Bộ (`ENG-ERR-87`)**, **Cổng Check Log & Cấm Bỏ Shot Lỗi (`ENG-ERR-88`)**, và **8 Guardrail Forensic 24fps (`ENG-ERR-89 → 96`)**. |
| **File 2** | **Master Spec Chức Năng Chi Tiết (`F01→F14` + `M01→M10`)** | [`02_MASTER_SPEC_CHUC_NANG_CHI_TIET_CON_CHAU_CHUT_CHIT.md`](file:///E:/1studio/PROJECTS/1studio-film-studio-spec/02_MASTER_SPEC_CHUC_NANG_CHI_TIET_CON_CHAU_CHUT_CHIT.md) | Đặc tả tới từng nút bấm, 18 Node `N01→N18`, **14 Phân hệ Sản xuất & Vận hành (`F01→F14`)** (mới bổ sung **`F13` Studio Command Center 7 Vai trò/Watchdog** & **`F14` Thu tiền VN-Global + Backup 3-2-1**) + **10 Phân hệ CMS (`M01→M10`)**. |
| **File 3** | **Kiến Trúc Hệ Thống, 33 Bảng DDL, API & Data Contracts** | [`03_KIEN_TRUC_HE_THONG_DB_API_VA_DATA_CONTRACTS.md`](file:///E:/1studio/PROJECTS/1studio-film-studio-spec/03_KIEN_TRUC_HE_THONG_DB_API_VA_DATA_CONTRACTS.md) | Sơ đồ Mermaid V2.0, Monorepo sạch, **33 bảng SQLite WAL/PostgreSQL + Supabase RLS**, OpenAPI REST/SSE/Webhook/MCP/Payment/Watchdog contracts, FastAPI 2026 & TypeScript interfaces. |
| **File 4** | **Bản Phân Công 7 Vai Trò Tinh Gọn & 54 Tasks** | [`04_BAN_PHAN_CONG_DAU_VIEC_6_TRAM_AGENT_CODE.md`](file:///E:/1studio/PROJECTS/1studio-film-studio-spec/04_BAN_PHAN_CONG_DAU_VIEC_6_TRAM_AGENT_CODE.md) | Điều phối **7 Vai Trò Sắc Bén** (thay thế 14–34 agent cũ, khớp 1–1 CEO + 6 Trạm) + **54 Tasks (`TASK-001 → TASK-054`)** khóa rõ model, skills, `files_allowed`, nghiệm thu `ship-safe`, `impeccable v4.13.1`, `mobile-mcp`, `act` & **14/14 Hard Gates**. |
| **Kho gốc** | **Kho Phim AI (59 Repo) & Kho Design/Dev/Sec/Game (54 Repo)** | [`ai-film-knowledge-base/README.md`](file:///E:/1studio/PROJECTS/ai-film-knowledge-base/README.md) · [`design-studio-knowledge-base/README.md`](file:///E:/1studio/PROJECTS/design-studio-knowledge-base/README.md) | Toàn bộ **113 repo** + **24 tài liệu chưng cất** nằm sẵn trên đĩa local làm nguồn đối chiếu 100% chính xác. |

---

## 2. Tầm Nhìn Sản Phẩm & Triết Lý "Code Làm Xương — AI Làm Da — Code Đóng Gói"

**`1STUDIO AI Film Engine`** (phiên bản thương mại đa người dùng: **`NextAI Film Studio`**) hợp nhất 2 chế độ trên **cùng 1 codebase chuẩn thương mại**:
1. **Chế độ Nội bộ (`STUDIO_INTERNAL` — Mặc định cho Chủ tịch Tony):**
   - Chạy **`0-API-Key` mặc định**: dùng **CLI đã đăng nhập sẵn** (`antigravity` / `codex` / `claude` / `gemini` / `ollama`) cho não 7 Vai trò + **Dual Chrome Bridge**: (a) **Google Flow/Veo 3 ưu tiên** qua **`E:\1studio\TOOLS\ExtentionVideo`** (`flow-bridge.js` `:8765` + MCP `send_scenes_to_flow` + MV3 Extension `chrome.debugger` trusted input + ghi corpus về `E:\1studio\TOOLS\FilmOS`) và (b) **`CHROME_CDP_ASSISTED`** (Playwright MCP / `connectOverCDP :9222` nối Chrome thật cho Kling Web, Seedance Web, Higgsfield Web — dừng `PAUSED_NEEDS_HUMAN` khi gặp 2FA/CAPTCHA) + **Local GPU Sidecar** khi chạy trên máy trạm có card NVIDIA.
   - 1 người + 7 Vai trò tự hành sản xuất trọn vẹn từ TVC 30s, MV, Anime Series đến **Phim điện ảnh 2 tiếng** qua 3 Cổng Duyệt (Desktop + Mobile Companion bọc bằng **`Capacitor`**).
   - Bảo vệ bởi **Watchdog Auto-Start Windows (`127.0.0.1:4789`)** & **Atomic Doing/Done Journal** — mất điện, BSOD hay đơ máy đều tự thức dậy khôi phục đúng bước đang làm dở.
2. **Chế độ Thương mại (`SAAS_TENANT` — Bán gói Credit / VIP toàn cầu & Việt Nam):**
   - Đầy đủ **CMS 10 Phân hệ (`M01→M10`)** Light-First chuẩn 1Company V2.7.0, **Supabase Postgres 17 + 6 Luật RLS** (hoặc SQLite WAL + `Litestream`), **Cloudflare R2 + HLS `.m3u8`**, **Thu tiền 2 đường** (**Paddle/LemonSqueezy MoR** toàn cầu + **PayOS/SePay Dynamic VietQR** Việt Nam), triển khai **Zero-Trust Cloudflare Tunnel + Coolify/Dokploy + Backup 3-2-1** (`~$20–$45/tháng`).

---

## 3. Ma Trận Công Nghệ V2.0 — 100% Sạch Bản Quyền Thương Mại (Kiểm Toán Từ 113 Repo)

| Lớp Kiến Trúc | Công Nghệ / Nguồn Kế Thừa Đã Kiểm Toán | Giấy Phép | Tích Hợp & Nâng Cấp Tại `1STUDIO` |
| :--- | :--- | :---: | :--- |
| **Lõi Web Canvas & Desktop Shell** | Fork **`HBAI-Ltd/Toonflow-app`** (`Vue 3.5` + `Vite 8` + `@vue-flow/core` + `Bun 1.4+` + `Express 5` + `Electrobun` + `packages/multiTenant` + `22 ngôn ngữ`) | **MIT** | Cắt 100% `api.toonflow.net`; gia cố Win32 Job Object chống zombie sidecar + 3-Level LOD + Video Teardown + Shared WebGL Pool. |
| **Hệ Thống Thiết Kế, UI & Icon Đồng Bộ** | **`DESIGN.md` Stitch YAML** + **`.interface-design/system.md`** + **`Tailwind v4.3.5`** (Oxide Rust) + **`shadcn/ui v4`** *(Base UI mặc định cho module React)* + **`Sonner v2.0.8`** (0 deps) + **`@tabler/icons`** *(CMS/Studio)* & **`simple-icons`** *(chỉ Brand logos)* + **`oil-motion-effect`** | **MIT / ISC / CC0** | Khóa **1 Lưới Icon / 1 Sản Phẩm**; `impeccable v4.13.1` (62 rule Rust, `0 FAIL`) + `motion_check.mjs` làm cổng CI bắt buộc; chỉ dùng tối đa 2 primitive MIT `MagicUI` ở trang Landing (`Persuade`), **0 hiệu ứng màu mè** ở CMS (`Operate`). |
| **3D Previs Engine (0-Credit)** | 22 file Pure Three.js từ **`sirioberati`** (0% Remotion!) + **`trumanMap`** + tùy chọn **`@react-three/fiber@9.8.1`** (`frameloop="never"` + `advance()` cho React 19) | **MIT** | `@1studio/camera-director`: 137 mẫu cú máy Striped Pill + WebCodecs/Mediabunny MP4 `1280×534 24fps < 28.92s` + `qa4.ts` + `THREE.Timer` (không tham số). |
| **Optical & Motion Presets** | **`poptechstudio`** (1.645 presets + `is_valid_combo()`) + **`62656456`** (115 FCML) | **MIT / Apache-2.0** | `@1studio/presets-engine`: khóa quang học không cho chọn sai tổ hợp + 26 prompt templates + Safety Neutralizer. |
| **Timeline, Code Motion, Color & NLE** | **`HyperFrames`** (HTML/CSS/WAAPI→Chrome→FFmpeg) + **`openfilm`** (`overrides` bất biến + 3-Way Merge + **ACES 2.0** + 24 `.ctf` + 21 `.cube`) + **`video-shotcraft`/`VectCutAPI`** (`1µs` CapCut v10) + `xmeml v4` / `FCPXML 1.10` / `DaVinci MCP v5.7` | **Apache-2.0 / MIT** | Khóa 100% chữ/logo/UI bằng Code; cân đáy đen `p1`; 2-pass `-14 LUFS`; 1 bấm mở Premiere / DaVinci (cả Free 21.1!) / Final Cut / CapCut. |
| **0-API-Key & Hybrid Router + Watchdog** | **`@1studio/local-cli-adapter`** (`antigravity`/`codex`/`claude`/`gemini`/`ollama`) + **Dual Chrome Bridge** (**`E:\1studio\TOOLS\ExtentionVideo`** `flow-bridge.js :8765` + MV3 `chrome.debugger` + **`FilmOS`** corpus JSONL cho Google Flow/Veo & **`microsoft/playwright-mcp`** `--cdp-endpoint :9222` cho Kling/Seedance Web) + **`E:\1studio\infra\studio-daemon\`** (`claude-mem`/`ralph`/`OpenHands`/`Aider`) | **MIT / Apache-2.0** | Chạy `0-API-Key` mặc định ở `STUDIO_INTERNAL`; bắn thẳng `SHOT_001..N` sang Google Flow qua MCP `send_scenes_to_flow` (`isTrusted` thật); tự quét LLM + chọn model động **7 Vai Trò**; auto-failover `quota-cooldown.json`; crash recovery `<= 3/hr` + BOM-safe atomic journal! |
| **Mobile Companion & App Delivery** | **`ionic-team/capacitor`** (MIT — bọc siêu nhanh Mobile Companion & HTML5 Games thành APK trên Windows + LDPlayer 14) · **`expo/expo`** (MIT — cho Consumer Flagship iOS+Android) · **Kotlin Compose** (Android chuyên sâu) | **MIT** | Kiểm thử tự động trên LDPlayer 14 / AVD bằng **`@mobilenext/mobile-mcp v1.0.21`** (`DO_NOT_TRACK=1`, `MOBILEMCP_DISABLE_TELEMETRY=1`) + `adb pull` + phát hành Store bằng `fastlane supply`. |
| **Backend SaaS, Python AI & Payments** | **Bun + Express 5 + SQLite WAL + `Litestream`** *(Studio)* / **Supabase Postgres 17 + 6 Luật RLS** *(SaaS)* · **FastAPI 2026** *(Python GPU sidecar: native SSE, OTel, `max_body_size`)* · **Paddle/LemonSqueezy MoR** + **PayOS/SePay Dynamic VietQR** | **MIT / Apache-2.0** | Deploy Zero-Trust **Cloudflare Tunnel + Coolify/Dokploy** (0 mở port công khai) + Backup **3-2-1** (NVMe + Cloudflare R2 + Backblaze B2 Object Lock). |
| **AppSec, QA & Kỷ Luật Kỹ Sư** | **`obra/superpowers v7.0.2`** (15 skills, 4 Luật Thép) + **`asamassekou10/ship-safe v11.1.0`** (`--no-ai` offline SAST/MCP/SlopSquat/RLS) + **`PrismorSec/prismor v1.82.1`** (MCP Gateway/SupplyChain) + **`upstash/context7`** (`ctx7` CLI) + **`nektos/act v0.2.99`** | **MIT / Apache-2.0** | Chặn 100% vibe-code bugs, MCP Tool Poisoning, SlopSquatting, lỗ hổng RLS và lỗi API cũ ngay trước khi merge! |
| **Local GPU Sidecar Pool** *(Process riêng)* | `ComfyUI` (`:8188`) · `LightX2V` (`:8190`) · `ostris/ai-toolkit` (`:8675`, `DOP`) · `ACE-Step 1.5 XL` (`:8001`) · `Fun-CosyVoice3` + `VieNeu-TTS-v3-Turbo` (`:8002`) · `Blender MCP v2.5` (`DISABLE_TELEMETRY=true`) · `TRELLIS.2→UniRig` (`:8003`) | **Cách ly IPC `127.0.0.1`** | Tự kích hoạt ở **Mode B (NVIDIA GPU >= 12GB VRAM)**; quản lý bởi Win32 Job Object + GPU Lease Scheduler chống OOM/thrashing. |

---

## 4. 14 Luật Pháp Lý & An Ninh Cứng Bắt Buộc (Nhúng Sẵn Vào `@1studio/legal-guard` & Trạm 6)

1. **Cấm weights AI Phim Non-Commercial / Research / EU-Ban:** Hard-block `MMAudio`, `Qwen-Image-2.1`, `FLUX.2-dev`, `InfiniteYou`, `MatAnyone 1/2`, `DiffuEraser/ProPainter`, `MiniMax-Remover`, `GVHMR`, `InsightFace/ReActor`, `nvdiffrast`, `fishaudio/drama-3` (HF), `YuE2-3B`, `huobao-drama`, toàn bộ họ `Tencent Hunyuan`.
2. **Cách ly tiến trình GPL:** `ComfyUI`, `VHS`, `KJNodes`, `Impact-Pack`, `UniRig`, `mcp-for-blender` (`DISABLE_TELEMETRY=true`), `FFmpeg` chạy 100% out-of-process trên `127.0.0.1`.
3. **Cấm lây nhiễm Copy-Left & Source-Available vào SaaS/Sản phẩm thương mại:** Cấm copy/nhúng `OpenMontage` (AGPL), `waoowaoo` (ELv2), `WanGP` (Community 2.0), `Remotion` (>3 người), **`langgenius/dify`** (Modified Apache-2.0 cấm multi-tenant, khóa logo, appearance patent), **`smtg-ai/claude-squad`** & **`Kritt-ai/open-kritt`** (AGPL-3.0), **`Ayesh96/code-akos`** (FSL-1.1), **`Senegan/AI-Kavach`** (0 LICENSE).
4. **Cấm tuyệt đối công cụ dính Critical RCE:** Cách ly vĩnh viễn **`sandraschi/godot-mcp`** (mở TCP `:9080` `*` không auth + `Expression.new()` RCE + Path Traversal + ZipSlip).
5. **Cấm cài hàng loạt kho tổng hợp không kiểm duyệt:** Cấm bulk-install **`sickn33/agentic-awesome-skills`** (lẫn AGPL-3.0/FSL-1.1/`LicenseRef-Treg` + tài khoản npm bị khóa + tràn context) — chỉ nhặt lẻ sau khi kiểm tra license.
6. **Khóa bản quyền hệ thiết kế & Icon:** Không copy nguyên bản **50/134 file `getdesign.md License`** & font độc quyền từ `awesome-design-md`; **cấm dùng `RemixIcon` làm Logo/App Icon** (`Remix Icon License v1.0 §3.3`); **cấm `@expo/vector-icons`** (deprecated SDK 56 + lẫn `Entypo` CC BY-SA) & **`@icon-park/react`** (bỏ hoang 2023); `game-icons` bắt buộc có Credits **CC BY 3.0**; `Iconify` bắt buộc bundle offline + allowlist license.
7. **Quy tắc `LTX 2.5` (`<$10M/năm`):** Không tắt watermark `PixelSeal/AudioSeal`, không mở SaaS cạnh tranh trực diện LTX Studio.
8. **Quy tắc `GSAP` trong `HyperFrames`:** Mặc định dùng WAAPI / CSS Keyframes / Motion One (MIT) khi mở SaaS.
9. **Chống rò rỉ mã nguồn & Telemetry ngầm:** Không dùng `snyk-agent-scan scan` (upload skill lên `api.snyk.io`), không bật `ship-safe --share`; khóa cứng biến toàn cục `DO_NOT_TRACK=1`, `MOBILEMCP_DISABLE_TELEMETRY=1`, `CLAUDE_MEM_ONLINE_OPTIN=false`, `SUPERPOWERS_DISABLE_TELEMETRY=1`, `OIL_NO_UPDATE_CHECK=1`, `IMPECCABLE_PRO=off`.
10. **Tường lửa Offline AppSec:** Mọi release phải vượt qua `npx ship-safe ci . --no-ai --fail-on-verdict confirmed` (bắt SQLi, XSS, SSRF, Supabase RLS, SlopSquat, MCP Poisoning, Pickle `.pt/.pkl`).
11. **An ninh Chrome CDP & MCP:** `CHROME_CDP_ASSISTED` chỉ bật ở `STUDIO_INTERNAL`, khóa cứng `127.0.0.1:9222` + `--user-data-dir` riêng, tuyệt đối **0 stealth / 0 vượt CAPTCHA** (dừng ngay `PAUSED_NEEDS_HUMAN`); tắt/cô lập `playwright-mcp` `browser_run_code_unsafe`.
12. **An ninh Supabase & SQL:** 6 Luật RLS + mẫu `SafeSqlFragment` cấm LLM tự thực thi SQL chưa duyệt.
13. **Khai báo AI 2026 & Consent Nhân Dạng:** Tự xuất BOM bản quyền, C2PA, checklist YouTube/TikTok AI Disclosure và `consent_record` khi clone mặt/giọng người thật.
14. **Khóa Test Keys & Payment Sandbox:** Khóa cứng AdMob Test Keys (`3940256099942544`) và sandbox payment trong dev/staging (`G08`).

---

## 5. Checklist Bấm Nút `START` V2.0 Cho Chủ Tịch Tony (3 Bước — 3 Phút)

### Bước 1: Kiểm Tra Watchdog, Flow Chrome Bridge & Chọn AI Model Cho 7 Vai Trò (Đã Chạy Sẵn!)
1. Mở trình duyệt vào **`http://127.0.0.1:4789/`** (hoặc chạy `node scripts/1company-orchestrate.mjs roles-status`) — kiểm tra 7 vai trò đang dùng model nào, đèn **`Flow Bridge :8765`** xanh (`1StudioFlowBridge`), và đổi dropdown model nếu muốn.
2. **Nối Chrome thật cho Google Flow / Veo 3 (1 lần duy nhất):** Mở `chrome://extensions` → bật **Developer mode** → bấm **Load unpacked** chọn `E:\1studio\TOOLS\ExtentionVideo\extension` → bật *"Tự nhận từ Claude Desktop"* trong Options của extension. Khi đó mọi AI Agent / MCP (`flow-bridge`) gửi cảnh trực tiếp vào Chrome qua `127.0.0.1:8765` không cần mở cờ CDP.
3. *(Tùy chọn cho Kling Web / Seedance Web / Higgsfield Web)*: mở cửa sổ Chrome thật chuyên dụng với cổng CDP riêng:
```powershell
chrome.exe --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir="E:\1StudioData\chrome-profile"
```
*(Tùy chọn SaaS/BYOK tốc độ cao: điền biến API Key + PayOS/SePay/Paddle/R2 trong `.env.local` theo mẫu tại File 3.)*

### Bước 2: Ra Lệnh Cho CEO Kích Hoạt Pipeline 7 Vai Trò (Tự Động Ghi Watchdog Journal!)
Chủ tịch chỉ cần nhắn đúng **1 câu**:
> **`"START dự án 1studio-film-studio theo Master Spec V2.0"`**

Hệ thống chạy tuần tự đúng chuẩn `1Company V2.7.0` + 7 Vai Trò + Watchdog chống mất context:
```powershell
# 1. Xác minh trạng thái 7 vai trò, model đang chọn & Watchdog daemon
node scripts/1company-orchestrate.mjs roles-status

# 2. Khởi tạo thư mục dự án chuẩn 1Company V2.7.0
node scripts/1company-orchestrate.mjs init-project "E:\1studio\PROJECTS\1studio-film-studio" "1studio-film-studio"

# 3. Kích hoạt Pipeline 6 Trạm (tự đọc model 7 vai trò, auto-failover cooldown & ghi Doing Journal chống mất điện)
node scripts/1company-orchestrate.mjs spawn-pipeline "1studio-film-studio" "Triển khai 1STUDIO AI Film Engine theo Master Spec V2.0 tại E:\1studio\PROJECTS\1studio-film-studio-spec (5 files) — đủ F01..F14, M01..M10, 88 Guardrails ENG-ERR-01..88, đạt 14/14 Hard Gates + ship-safe + impeccable v4.13.1" --execute --record-journal

# 4. Cổng phản biện cuối cùng 14/14 Gates (Trạm 6 — Security, Legal & Adversary Auditor)
node scripts/1company-orchestrate.mjs audit-gates "E:\1studio\PROJECTS\1studio-film-studio"
```

### Bước 3: Duyệt Tại 3 Cổng Mốc (Desktop Hoặc Mobile Companion)
1. **Mốc Thiết kế (Sau Trạm 2 — `design-director`):** Duyệt 3 phương án offline (`build_explorer.py`) + `DESIGN.md` + `impeccable v4.13.1` (`0 FAIL`).
2. **Mốc MVP Chạy Thật (Sau Sprint 3 — `qa-verifier-fixer`):** Test 1 phim mẫu 30s E2E (`0-API-Key` hoặc Local GPU) + Mobile Companion trên LDPlayer 14 (`mobile-mcp`).
3. **Mốc Nghiệm Thu Production (Sau Trạm 6 — `security-legal-auditor`):** Duyệt báo cáo **14/14 Gates PASS** + `ship-safe --no-ai` PASS + ảnh chụp PNG thật → Mở sản xuất thương mại!
