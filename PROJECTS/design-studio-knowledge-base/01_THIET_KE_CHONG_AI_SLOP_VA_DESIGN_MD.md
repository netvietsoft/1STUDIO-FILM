# Cụm 1 — Hệ Thống Thiết Kế, Chống AI Slop, `DESIGN.md` & Motion QA (5 Repos)

> **5 Kho Đã Chưng Cất Trực Tiếp:**
> 1. `MengTo/Skills` (`9.141★`, MIT, **261 skills**)
> 2. `pbakaus/impeccable` (`122.098★`, Apache-2.0 + 1 file MPL-2.0, **`v4.13.1`**, **62 rule Rust**)
> 3. `VoltAgent/awesome-design-md` (`133.554★`, MIT + 50 file `getdesign.md`, **134 brands**)
> 4. `oil-oil/oil-ui` (`4.274★`, MIT, **`v0.34.11`** + gói `oil-motion-effect`)
> 5. `Dammyjay93/interface-design` (`6.084★`, MIT, 15 files — đã cài sẵn tại `E:\Skills\DESINGER\_antigravity_plugins\interface-design`)

---

## 1. Phân Vai 5 Hệ Thiết Kế Trong Dây Chuyền `1STUDIO` (Không Chồng Chéo)

| Giai đoạn thiết kế | Repo chủ lực | Chức năng sắc bén nhất |
| :--- | :--- | :--- |
| **Bước 1 — Khám phá 3 hướng & chốt North Star** | **`oil-oil/oil-ui`** | Sinh 3 phương án độc lập (tối đa trùng 1/4 trục: Khung đầu trang · Kiểu chữ · Họ màu · Hero Visual), so sánh offline 1280px/390px bằng `build_explorer.py`, chấm bởi **Blind Reviewer** cô lập. |
| **Bước 2 — Đóng băng Đặc tả `DESIGN.md` chuẩn máy đọc** | **`VoltAgent/awesome-design-md`** + **`impeccable document`** | Dùng cấu trúc Google Stitch YAML + Markdown (`colors`, `typography`, `rounded`, `spacing`, `components`, `Do's/Don'ts`, `Responsive`, `Known Gaps`) để đẩy thẳng vào `shadcn/ui` & Agent 3 code không sai lệch pixel. |
| **Bước 3 — Thiết kế Product UI / Dashboard / CMS** | **`Dammyjay93/interface-design`** | Lưu trí nhớ thiết kế xuyên phiên tại **`.interface-design/system.md`**, áp bộ quy tắc mật độ & phân cấp cho ứng dụng nghiệp vụ (CMS 10 phân hệ, Dashboard, Studio Workspace). |
| **Bước 4 — Thiết kế Landing Page Awwwards / 3D WebGL / SVG Art** | **`MengTo/Skills`** | Áp quy trình **Ảnh Hero trước → Bóc tách trực quan → Code** (`image-to-code`), 110 skill Web/GSAP/Lenis, 36 skill Three.js 3D, 14 bộ minh họa SVG 480×360 có linter tự động. |
| **Bước 5 — Cổng Kiểm Định Tất Định CI & Motion QA** | **`pbakaus/impeccable v4.13.1`** + **`oil-motion-effect`** | Chạy **62 rule Rust** (31 slop + 31 quality, xuất SARIF 2.1.0, đo tương phản pixel trên ảnh nền) + `motion_check.mjs` bắt 15 lỗi motion AI + 24 lệnh tinh chỉnh (`bolder`, `quieter`, `distill`, `polish`, `harden`, `live`). |

---

## 2. Chưng Cất Chuyên Sâu Từng Repo

### 2.1. `pbakaus/impeccable` (`v4.13.1` · Engine Rust `0.1.35` · 22 Crates)
- **Cảnh báo nâng cấp máy local:** Bản đang cài tại `E:\Skills\DESINGER\_antigravity_plugins\impeccable\` là **`4.9.2`** — bản mới vừa tải là **`4.13.1`** (vượt 4 bản minor, bổ sung hệ thống Rust detector hoàn chỉnh, Chrome/VS Code extension, và 18 harness builds gồm `.agents/`, `.antigravity`, `.claude/`, `.cursor/`, `.gemini/`).
- **4 Chế độ bề mặt (`Surface Modes`):** `Persuade` (Landing/Marketing) · `Operate` (App/Dashboard/CMS) · `Read` (Docs/Bài viết) · `Experience` (Portfolio/Gallery) — cộng thêm **Native Mobile Mode** (`ios` Apple HIG / `android` Material 3 / `adaptive`) khai báo trong `PRODUCT.md`.
- **24 Lệnh Điều Hướng (`skill/scripts/command-metadata.json`):**
  - *Điều chỉnh cảm tính (9):* `bolder`, `quieter`, `distill`, `colorize`, `typeset`, `layout`, `animate`, `delight`, `overdrive`.
  - *Đánh giá (2):* `critique` (điểm UX heuristic), `audit` (báo cáo kỹ thuật P0–P3; có `audit.native.md`).
  - *Hoàn thiện (6):* `polish`, `harden`, `clarify`, `adapt`, `optimize`, `onboard`.
  - *Chỉnh trực tiếp trên trình duyệt (2):* `live` (element picker + đổi biến thể HMR cho Vite/Next/Nuxt/Astro/HTML), `generate`.
  - *Lập kế hoạch & tài liệu (4):* `shape`, `init` (`PRODUCT.md`), `document` (xuất `DESIGN.md` chuẩn Stitch), `extract`.
- **62 Rule Kiểm Định Tất Định (Chạy Trong CI Không Cần Phán Đoán Cảm Tính):**
  - **31 Rule Bắt AI Slop (`slop`):** `side-tab`, `border-accent-on-rounded`, `overused-font`, `flat-type-hierarchy`, `gradient-text`, `ai-color-palette`, `cream-palette`, `nested-cards`, `monotonous-spacing`, `bounce-easing`, `pulsing-dot`, `blinking-cursor`, `shape-assembled-illustration`, `dark-glow`, `radial-halo`, `radial-spotlight-glow`, `marquee`, `icon-tile-stack`, `italic-serif-display`, `hero-eyebrow-chip`, `kicker-above-heading`, `numbered-section-labels`, `em-dash-overuse`, `marketing-buzzword`, `aphoristic-cadence`, `oversized-h1`, `extreme-negative-tracking`, `gpt-thin-border-wide-shadow`, `repeating-stripes-gradient`, `codex-grid-background`, `theater-slop-phrase`.
  - **31 Rule Chất Lượng Kỹ Thuật (`quality`):** `broken-image`, `script-error`, `content-hidden-at-rest`, `text-occlusion`, `first-viewport-column-overflow`, `gray-on-color`, `low-contrast` *(đo trực tiếp pixel trên ảnh nền không cần mở browser!)*, `line-length`, `cramped-padding`, `body-text-viewport-edge`, `tight-leading`, `skipped-heading`, `heading-rhythm`, `justified-text`, `tiny-text`, `undersized-ui-text`, `text-overflow`, `clipped-overflow-container`, `design-system-{font,color,radius,font-size}`, v.v.
  - Hỗ trợ `--sarif` (SARIF 2.1.0), `--json`, `--github`, exit code `2` nếu phát hiện lỗi.
- **Lưu ý Pháp lý & Telemetry:** Lõi Rust & toàn bộ skill là **Apache-2.0**; duy nhất `extension/walks/consent-rules.js` mang **MPL-2.0** (chỉ ảnh hưởng nếu tái phân phối Chrome Extension). Tắt telemetry bằng `DO_NOT_TRACK=1` và tắt kiểm tra gói Pro bằng `IMPECCABLE_PRO=off`.

### 2.2. `VoltAgent/awesome-design-md` (134 Brands — Chuẩn Giải Phẫu `DESIGN.md`)
- **Sự thật trên đĩa:** Có đúng **134 thư mục thương hiệu** (`linear.app`, `stripe`, `anthropic`, `apple`, `vercel`, `notion`, `supabase`, `figma`, `raycast`, `runwayml`, `suno`, `nvidia`, `airbnb`, `shopify`, `tesla`, `wise`, v.v.); **0/134** thư mục chứa `preview.html` cục bộ (khác với mô tả README).
- **Cấu trúc `DESIGN.md` Chuẩn Thương Mại (tương thích `npx @google/design.md lint DESIGN.md`):**
  1. **YAML Frontmatter máy đọc được:** `version`, `name`, `description` + 5 khối token: `colors` (semantic hex), `typography` (role + `fontFamily/Size/Weight/LineHeight/LetterSpacing/fontFeature` như `tnum`/`ss01`), `rounded` (thang bo góc), `spacing` (thang khoảng cách), `components` (ánh xạ từng nút/card/input/nav dùng biến nội suy `{colors.primary}`, `{typography.button}`, `{rounded.md}`).
  2. **8 Mục Markdown Chuẩn:** `Overview` (khí chất + visual thesis) · `Colors` · `Typography` (**bắt buộc có bảng Font Substitute OSS** thay font độc quyền như Söhne/Linear Display bằng `Inter`/`Geist`/`Source Serif 4`/`JetBrains Mono`/`Be Vietnam Pro`) · `Layout` (Grid/Container/Whitespace) · `Elevation & Depth` (Level 0–4) · `Shapes` · `Components` (trạng thái hover/pressed/focus/disabled) · `Do's and Don'ts` (+ `Responsive Behavior`, `Touch Targets ≥44px`, `Known Gaps`).
- **Cảnh Báo Pháp Lý Cực Quan Trọng:**
  - **50/134 file** (`anthropic`, `github`, `openai`, `perplexity`, `tailwindcss`, `v0`...) khai báo **`license: "getdesign.md License"`** bên trong repo gốc MIT!
  - **Nguyên tắc thương mại của `1STUDIO`:** Chỉ dùng 134 file này để học *cấu trúc & toán học phân tầng* (VD: thang surface tối 4 nấc của Linear `#010102→#191a1b`, bóng xanh của Stripe, nền ngà 0-shadow của Anthropic), **tuyệt đối tự sáng tác token thương hiệu `NextAI`/`1STUDIO` độc lập** và dùng 100% font mã nguồn mở (SIL OFL).

### 2.3. `Dammyjay93/interface-design` (Chuẩn Vàng Cho Product UI, Dashboard & CMS 10 Phân Hệ)
- **Phạm vi sắc nét:** **CHỈ dành cho Product UI** (Admin CMS, Dashboard, SaaS Tool, Studio App) — **KHÔNG** dùng cho trang Landing Marketing.
- **Cơ chế khóa nhất quán xuyên phiên (`.interface-design/system.md`):**
  - Lưu 4 khối bất biến: `Direction` (Tính cách · Nhiệt độ nền · Chiến lược độ sâu duy nhất) · `Tokens` (Spacing · Colors · Radius · Typography) · `Patterns` (khóa kích thước chính xác khi tái sử dụng từ lần thứ 2, VD: `Height: 36px, Padding: 12px 16px, Radius: 6px`) · `Decisions` (bảng quyết định + lý do để các lần audit sau không báo lỗi giả).
- **8 Luật Thủ Công Cao Cấp (Khớp Tuyệt Đối Với `1Company V2.7.0`):**
  1. **7 dòng Checkpoint trước khi viết component:** Ghi rõ `Intent · Hierarchy · Palette · Depth · Surfaces · Typography · Spacing` + lý do.
  2. **Độ đậm + Màu thắng Kích thước chữ:** Cùng cỡ `14px` tạo đủ 3 tầng phân cấp qua `600/primary · 500/secondary · 400/muted`; luôn bật `tabular-nums` cho cột số/tiền/timecode.
  3. **Bo góc đồng tâm:** `outerRadius = innerRadius + padding`; đệm quang học bên có icon giảm `2px`; vùng bấm tối thiểu `40–44px`.
  4. **1 chiến lược độ sâu duy nhất:** Chọn 1 trong 4 (*chỉ viền mảnh* / *bóng nhẹ* / *bóng nhiều lớp* / *nền tint*); ô input **tối hơn (inset)** so với bề mặt chứa nó; sidebar dùng chung nền canvas + đường kẻ mảnh.
  5. **Phân cấp không chế lại bánh xe:** `HTML chuẩn → Headless Primitive (Base UI / Radix / React Aria / Vaul / cmdk) → Tự code cuối cùng`.
  6. **Chuyển động cực kỳ tiết chế:** **0 animation** trên thao tác bàn phím lặp >100 lần/ngày; UI motion `< 300ms` dùng `cubic-bezier(0.23, 1, 0.32, 1)`, cấm `ease-in`, cấm `transition: all`, cấm `scale(0)` (bắt đầu từ `scale(0.95)`), nút bấm `:active { transform: scale(0.97) }`.
  7. **4 Phép thử tự soi:** Swap test · Squint test · Signature test (chỉ ra 5 chi tiết đặc trưng) · Token test (tên biến mang ngữ nghĩa sản phẩm, không dùng `--gray-700`).
  8. **2 Lệnh kiểm định:** `/design-review` (chỉ đọc, 6 lăng kính độc lập A–F) và `/design-deslop` (2 lượt dọn dẹp theo diff, không phá hành vi).

### 2.4. `oil-oil/oil-ui` (`v0.34.11` + `oil-motion-effect`)
- **Bản chất thật:** Không phải thư viện component UI mà là **quy trình đạo diễn thiết kế UI/UX + bộ kiểm định thị giác & motion tự động** (MIT, không phụ thuộc gói ngoài: Python 3.10 stdlib + Node 22+ CDP Chrome).
- **4 Vũ khí đáng đưa ngay vào `1STUDIO`:**
  1. **Trình So Sánh 3 Phương Án Offline (`scripts/build_explorer.py`):** Đóng gói 3 hướng thiết kế độc lập thành 1 file HTML xem ngay Desktop `1280px` & Mobile `390px` (kèm Luật Chống Nhân Bản: tối đa trùng 1/4 trục thiết kế) để Chủ tịch duyệt trong 30 giây.
  2. **Kiểm Định Thị Giác Thực Bằng Chrome CDP (`scripts/shoot.mjs` + `chrome.mjs`):** Chụp desktop/mobile, chuỗi tương tác `--steps` và dải khung hình `--frames`.
  3. **Blind Reviewer Cô Lập (`references/reviewer-manual.md`):** Chấm không ngữ cảnh với **4 Quyền Phủ Quyết Cứng** (chữ không đọc được · hero dùng placeholder · đổi tên thương hiệu vẫn khớp không có bản sắc · sau 3 giây không rõ nút hành động chính) + phép thử thu nhỏ `480px/180px` + tối đa 2–3 trục căn lề trái.
  4. **Bộ `skills/oil-motion-effect/` (MIT):**
     - `scripts/spring.mjs`: Biên dịch 4 công thức lò xo chuẩn (`snap`, `glide`, `flow`, `pop`) ra **10 stack** (`CSS linear()`, Tailwind, Motion, React Spring, Reanimated, GSAP, SwiftUI, UIKit, Jetpack Compose, Flutter)!
     - `scripts/motion_check.mjs`: Kiểm toán tĩnh + chạy Chrome quay chậm `--slow 10` bắt **15 lỗi motion AI** (`transition-all`, `default-ease`, `scale-from-zero`, `big-hover`, `scroll-reveal-everywhere`, `no-press-feedback`, `not-interruptible`, `layout-props`, `reduced-motion-ignored`).
  - *Lưu ý:* Tắt kiểm tra update bằng `OIL_NO_UPDATE_CHECK=1`; tránh nhầm lẫn bản OSS (MIT) với `oil-ui-pro` ($19.99 ngoài repo).

### 2.5. `MengTo/Skills` (**261 Skills** Trên 11 Nhóm — Kho Ý Tưởng Web Art, 3D & SVG)
- **Đính chính quan trọng:** Dù nổi tiếng với Design+Code, repo này có **0 skill thiết kế giao diện SwiftUI/iOS** (chỉ có 1 skill `performance-profiling` đo Instruments/MetricKit). Sức mạnh thực sự nằm ở **261 skill Web/3D/Game/SVG/Video**:
  - `web-design` (**110**): `image-to-code` (1.228 dòng), `build-awwwards-quality-sites`, `pricing-page`, `tailwindcss`, `gsap-scrolltrigger-storytelling`, `cinematic-gsap-lenis-motion-system`, `threejs`, `cobejs`, `liquid-metal-border`, `progressive-blur`, `css-alpha-masking`.
  - `game-development` (**37**) & `game-combat` (**7**): Game web Three.js (ARPG, Spellblade, Glass HUD, VFX lửa/băng/sét kèm blind judge script).
  - `3d` (**36**) & `procedural-film` (**8**): Nước/bầu trời/vật liệu PBR Three.js, HiDPI 200%, đạo diễn phim ngắn procedural bằng Three.js.
  - `illustration` (**14**): 14 phong cách minh họa **SVG 480×360 vẽ bằng code sạch**, mỗi bộ có sẵn `style.json` + 3 SVG mẫu + `scripts/render.mjs` (Playwright 2×) + `scripts/lint.mjs` (cấm `<style>`/`<image>`, khóa palette & prefix ID) — cực hữu ích khi cần spot illustration sắc nét nhẹ KB cho SaaS!
  - `ui` (**7**): `no-ai-design-slop` (Phép thử loại bỏ 5 bước — mặc định trừ bớt chi tiết thừa, **không chấm điểm slop giả tạo**), `design-first-ui-prompting` (khung 9 mục chặt chẽ), `refract-liquid-glass`.
  - `codex` (**20**), `video-editing` (**10**), `media` (**7**), `workflow` (**5**).
- **Quy tắc vàng từ `image-to-code`:** Phải **tạo ảnh Hero sắc nét từng section riêng biệt trước** (cấm cắt ghép từ moodboard/collage) → trích xuất tỷ lệ, ánh sáng, màu từ ảnh → mới viết code; Hero tối giản 1–3 dòng; **Cấm thẻ bọc thẻ (Anti-Nested-Box)**; giới hạn đúng 4 Signature Components + 2 Motion Languages trên toàn trang.
