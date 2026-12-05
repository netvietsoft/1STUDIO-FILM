# Cụm 2 — Hệ Thống UI Components, Micro-Interactions & Icons Thương Mại (4 Repos)

> **4 Kho Đã Chưng Cất Trực Tiếp (100% Sạch Bản Quyền Thương Mại):**
> 1. `shadcn-ui/ui` (`129.988★`, MIT, CLI **`v4.24.1`**, Tailwind `v4.3`, React `19.2`)
> 2. `magicuidesign/magicui` (`23.961★`, MIT, **79 `registry:ui` components** + 177 examples)
> 3. `emilkowalski/sonner` (`13.438★`, MIT, **`v2.0.8`**, 0 runtime dependencies)
> 4. `lucide-icons/lucide` (`26.282★`, **ISC + MIT**, **2.181 canonical icons** + 359 lab icons)

---

## 1. `shadcn-ui/ui` (`v4.24.1`) — Nền Tảng Component Sở Hữu Mã Nguồn Số 1 Cho Web/SaaS

### 1.1. Bước Nhảy Kiến Trúc `v4` (Khác Hoàn Toàn `v1–v3` Cũ)
- **Không còn phụ thuộc duy nhất vào Radix UI!** `shadcn/ui` v4 hỗ trợ **4 tầng Primitive độc lập** (`apps/v4/registry/bases/`):
  1. **`base` (`@base-ui/react@1.6.0` — MẶC ĐỊNH MỚI khi chạy `shadcn init`!):** **65 components**, 175 block files — dùng prop `render` thay vì `asChild`, có sẵn `toast.add()`.
  2. **`radix` (gói hợp nhất `radix-ui@^1.4.3`):** **64 components**, 187 block files — dùng `asChild`, kết hợp với `sonner`.
  3. **`aria` (`react-aria-components@1.20.0`):** **62 components**, 175 block files — chuẩn Accessibility khắt khe nhất (cho Enterprise/Chính phủ/Ngân hàng).
  4. **`ui-sdk` (`@ui-sdk/react`, beta):** **63 components**.
- **Stack cốt lõi đã xác minh (`apps/v4/package.json`):**
  - `tailwindcss@^4.3.0` (`@theme inline` CSS-first, không còn file `tailwind.config.js` cồng kềnh) + **`tw-animate-css@^1.4.0`** (thay cho `tailwindcss-animate` cũ).
  - `react@19.2.3`, `next@16.4.5`, `class-variance-authority@^0.7.1`, `recharts@3.8.0`, `sonner@^2.0.0`, `vaul@1.1.2` (drawer mobile), `cmdk@^1.1.1` (command palette `Ctrl+K`), `motion@^12.12.1`, `zod@^3.25.76`, `@tanstack/react-table@^9.0.0`.
- **8 Phong Cách Thị Giác & Mã Preset Base62:** `luma`, `lyra`, `maia`, `mira`, `nova`, `rhea`, `sera`, `vega` — đồng bộ hóa toàn bộ dự án bằng 1 lệnh `npx shadcn@latest apply <preset-code> [--only theme,font]`.
- **5 Thư Viện Icon Cắm Nóng (Tự AST-Transform Lúc Cài):** `lucide-react`, `@tabler/icons-react`, `@phosphor-icons/react`, `@remixicon/react`, `@hugeicons/react` — giải quyết triệt để bệnh "mọi web AI đều dùng 1 bộ icon giống hệt nhau" (`Anti-Icon-Monoculture` của `oil-ui`).
- **Sở Hữu Mã Nguồn Mở (`Open-Code Registry`) + `shadcn/mcp`:**
  - CLI tải mã nguồn TypeScript/Tailwind thô về thẳng dự án của bạn (`components.json`), biến đổi import/CSS/icon bằng AST (`ts-morph`/`recast`/`postcss`) — **0 khóa chặt thư viện đóng, sửa được tới từng pixel**, hỗ trợ cài trực tiếp namespace bên thứ 3 (`npx shadcn@latest add @magicui/bento-grid`) và kiểm tra khác biệt bằng `--dry-run` / `--diff`.
  - Tích hợp sẵn **MCP Server (`shadcn/mcp`)** giúp Agent tra cứu chính xác props & ví dụ component thật mà không đoán mò.
- **2 Skill Chính Hãng Đính Kèm (`skills/`):**
  - `skills/shadcn/SKILL.md`: Ép quy tắc Tailwind v4 (`gap-*` thay `space-y-*`, `size-*`, semantic tokens, `FieldGroup`/`InputGroup`, các primitive **AI Chat mới**: `MessageScroller`/`Message`/`Bubble`/`Attachment`/`Marker`/`Trace`) + **luồng chuyển trực tiếp từ `DESIGN.md` sang hệ component shadcn**.
  - `skills/migrate-radix-to-base/SKILL.md`: Quy trình chuyển đổi an toàn từng phần (Strangler Fig) từ Radix sang Base UI kèm 9 bảng đối chiếu.

---

## 2. `magicuidesign/magicui` — 79 Animated UI Primitives Sạch Bản Quyền (MIT)

- **Phân Định Rõ Ranh Giới Thương Mại (Miễn Phí MIT vs Bản Trả Phí Pro):**
  - **100% Miễn phí MIT trong repo (`registry.json`):** Đúng **79 `registry:ui` components** + **177 `registry:example` demos** + `utils`. Hoàn toàn hợp pháp copy-paste vào mọi dự án thương mại/SaaS của `1STUDIO` qua lệnh `npx shadcn@latest add @magicui/<slug>`.
  - **Bản Pro trả phí (KHÔNG có mã nguồn trong repo):** **9 full-site templates** (`agent`, `blog`, `changelog`, `codeforge`, `devtool`, `mobile`, `portfolio`, `saas`, `startup`) và các Pro marketing sections — các file `.mdx` trong repo chỉ là vỏ preview. Không tìm cách cào/sao chép bản Pro.
- **Kiến Trúc Hiện Đại Hóa 100%:**
  - **30/79** component chuyển hoàn toàn sang **`motion`** (`0/79` còn dùng `framer-motion` cũ).
  - **Tailwind v4 native** (`cssVars.theme` + `css.@keyframes` bơm vào `@theme inline`, `0` config cũ).
  - Xuất sẵn `public/llms.txt` và `skills/magic-ui/SKILL.md` cho Agent đọc.
- **6 Nhóm Component Giá Trị Cao Cho Landing/Product Showcase Của `1STUDIO`:**
  1. *Hiệu ứng chữ (19):* `number-ticker` (đếm số KPI cực hợp SaaS!), `blur-fade`, `word-rotate`, `text-animate`, `text-reveal`, `morphing-text`, `highlighter` (`rough-notation`), `typing-animation`, `aurora-text`, `animated-shiny-text`.
  2. *Mockup Thiết Bị & Code (12):* `safari`, `iphone`, `android`, `terminal`, `file-tree`, `code-comparison` (`shiki`), `hero-video-dialog`, `globe` (`cobe`), `tweet-card`. *(Cực đắt giá cho trang giới thiệu phần mềm `1STUDIO` & Mobile App!)*
  3. *Bố cục & Viền (10):* `bento-grid`, `animated-beam` (minh họa luồng dữ liệu/AI pipeline rất trực quan!), `animated-list`, `magic-card`, `border-beam`, `marquee`, `orbiting-circles`.
  4. *Nút bấm (7):* `shimmer-button`, `shiny-button`, `interactive-hover-button`, `animated-theme-toggler`.
  5. *Nền & Họa tiết (19):* `dot-pattern`, `grid-pattern`, `dotted-map`, `noise-texture`, `dither`, `progressive-blur`, `light-rays`.
  6. *Tương tác & Cuộn (12):* `dock`, `lens`, `scroll-progress`, `animated-circular-progress-bar`, `avatar-circles`, `confetti`.
- **Kỷ Luật Chống AI Slop Khi Dùng MagicUI:** **Tuyệt đối không nhồi quá 2 hiệu ứng MagicUI trên cùng 1 khung nhìn**; chỉ dùng cho trang Landing/Showcase (`Persuade`), **CẤM dùng `neon-gradient-card`, `meteors`, `rainbow-button`, `particles`, `marquee` trong Dashboard/CMS nghiệp vụ (`Operate`)** (sẽ vi phạm trực tiếp luật `impeccable` & `1Company V2.7.0`!).

---

## 3. `emilkowalski/sonner` (`v2.0.8`) — Chuẩn Vàng Thông Báo (Toast) & Bài Học Vật Lý UX

- **Tại sao `Sonner` là thư viện Toast duy nhất nên dùng cho toàn bộ app React của `1STUDIO`:**
  - **Siêu gọn:** Toàn bộ thư viện chỉ gồm **6 file trong `src/`**, **0 runtime dependencies**, tương thích React 18 & 19, MIT 100%.
  - **Không cần React Context:** Dùng Singleton Observer (`ToastState`) gọi `toast.success(...)` từ bất kỳ file API/Store/Worker nào; tự lưu lại và phát cho `<Toaster />` mount muộn; giới hạn lịch sử `100` bản ghi không bao giờ xóa nhầm toast đang mở.
  - **Chống race-condition React StrictMode:** `dismiss(id)` trì hoãn qua `requestAnimationFrame` (`pendingDismissals`) và hủy ngay nếu cùng `id` được cập nhật trước khung hình kế tiếp.
  - **Vật Lý Xếp Chồng & Vuốt Như App Native:**
    - Hiện tối đa `3` toast (rộng `356px`, khoảng hở `14px`, thời lượng `4000ms`), các toast sau thu nhỏ theo cấp số `0.95 → 0.90` và tự động dãn ra khi hover/focus kèm cầu nối vô hình `::after` chống sập sớm khi rê chuột qua khe hở.
    - **Tạm dừng đồng hồ chính xác tuyệt đối:** Tự đóng băng thời gian đếm ngược khi người dùng đang hover, đang tương tác hoặc chuyển tab (`visibilitychange`), rồi trừ đúng phần đã chạy khi quay lại; riêng `loading` và `Infinity` không đặt `setTimeout` (tránh lỗi `setTimeout(fn, Infinity)` bắn ngay 0ms của JS!).
    - **Vuốt tắt chuẩn điện thoại:** Khóa trục `x`/`y` sau `1px`, dùng lực cản dây thun (rubber-band dampening) khi vuốt ngược chiều cấm, chỉ tắt khi `|đoạn vuốt| >= 45px` **HOẶC** `vận tốc > 0.11 px/ms`.
  - **Promise Toast Thông Minh (`toast.promise`):** Tự bắt cả `Error` lẫn `Fetch Response` có `!r.ok`, chuyển mượt `loading → success/error` bằng hiệu ứng cross-dissolve 200ms, trả về `.unwrap()` để lấy lại giá trị Promise gốc.
  - **Headless & Chuẩn A11y Top Layer:** Hỗ trợ `unstyled` + 15 slot `classNames`, `toast.custom()`, `prefers-reduced-motion`, phím tắt `Alt+T` mở & focus danh sách rồi trả focus về phần tử cũ khi đóng, và gắn sẵn **`data-react-aria-top-layer`** để bấm được ngay cả khi đang mở Modal khóa focus!

---

## 4. `lucide-icons/lucide` — 2.181 Icons Sạch Thương Mại & Cách Tránh 3 Bẫy Phổ Biến

- **Giải Mã Chính Xác Vì Sao GitHub Báo `NOASSERTION` (Đọc Trực Tiếp File `LICENSE`):**
  - File `LICENSE` ghép 2 giấy phép mở hoàn toàn bằng dấu `---`:
    1. **ISC License (`Copyright 2026 Lucide Icons and Contributors`)** cho toàn bộ mã nguồn và hơn 2.066 icon do Lucide tạo.
    2. **MIT License (`Copyright 2013-present Cole Bemis`)** cho đúng **115 icon kế thừa từ Feather Icons** được liệt kê rõ từng tên.
  - GitHub Licensee không gán được 1 mã SPDX đơn cho file ghép → hiện `NOASSERTION`. **Kết luận pháp lý:** **100% an toàn thương mại (0 copyleft)**, chỉ cần giữ nguyên thông báo bản quyền trong `THIRD_PARTY_LICENSES.txt`.
- **Quy Mô Thực Tế & Hỗ Trợ Đa Framework:**
  - **2.181 icon chuẩn** (`icons/*.svg`) + **359 icon thử nghiệm** (`@lucide/lab`) trong 45 danh mục.
  - Có gói native chính chủ cho mọi stack của `1STUDIO`: `lucide-react`, `lucide-vue-next` (`vue`), `lucide-react-native` (Expo!), `lucide-static` (HTML/CSS thuần/CMS), `svelte`, `astro`, `angular`, `lucide-flutter`.
- **3 Bẫy Kỹ Thuật & Pháp Lý Bắt Buộc Tránh:**
  1. **Bẫy Phình Bundle 2.181 Icon:** Tuyệt đối **CẤM** `import * as Icons from 'lucide-react'` hay tra cứu `Icons[name]` trực tiếp! Luôn dùng static named import (`import { Play, Pause } from 'lucide-react'`) để Rollup/Vite tree-shake xuống vài trăm byte; nếu buộc phải load icon theo tên động từ DB/CMS thì dùng **`lucide-react/dynamic`** (`DynamicIcon`).
  2. **Bẫy Thiếu Logo Thương Hiệu (Brand Icons Đã Bị Xóa Sạch!):** Lucide đã **xóa 100% logo các hãng** (`github`, `youtube`, `facebook`, `tiktok`, `instagram`, `figma`, `slack`, `chrome`... — kiểm chứng 0 file tồn tại trong `icons/` do chính sách `BRAND_LOGOS_STATEMENT.md` tránh kiện tụng nhãn hiệu). Khi cần logo mạng xã hội/thanh toán, lấy từ **Simple Icons** hoặc Press Kit chính hãng tuân thủ brand guidelines.
  3. **Bẫy "Đồng Phục AI" (`Icon Monoculture`):** Không mặc định nét `2px / 24px` cho mọi sản phẩm — ở Dashboard/CMS dày đặc chữ nên chỉnh `strokeWidth={1.5}` hoặc `1.75` cỡ `16px–18px` (hoặc đổi sang **Phosphor Thin / Remix / Tabler** qua bộ chuyển icon có sẵn của `shadcn/ui v4`) để tạo bản sắc riêng.
