# Docs/Design/DESIGN_SYSTEM.md — Canonical Design System (`NextAI V2.2.0 — Anti-AI-Slop & Domain-Native`)

> **Bắt buộc cho Agent 11 (Designer), Agent 3 (Frontend/Mobile) và Agent 13 (Adversary Auditor).**
> **CHẤM DỨT THIẾT KẾ AI SLOP "MÀU TỐI LEM NHEM":** Cấm dùng mặc định nền đen + vàng/tím neon cho mọi ứng dụng. Màu sắc, tỷ lệ, kiểu chữ và mật độ PHẢI xuất phát từ **thế giới thực của sản phẩm (Product Domain)** và **chế độ sử dụng (Mode)**.

---

## 1. Quy tắc bắt buộc kích hoạt Design Skills đã cài trên máy
Trước khi vẽ wireframe, chọn màu, hay viết CSS/Compose UI, **Agent 11 (Designer)** PHẢI đọc và áp dụng đúng bộ kỹ năng thiết kế đã cài tại `E:\Skills\DESINGER\_antigravity_plugins\`:

| Loại giao diện (Surface Mode) | Skill BẮT BUỘC phải nạp | Công cụ kiểm định tự động |
| --- | --- | --- |
| **Website / Landing / Reading / Consumer App** | `hallmark/SKILL.md` + `impeccable/SKILL.md` + `ui-ux-pro-max/SKILL.md` | `node E:\Skills\DESINGER\_antigravity_plugins\hallmark\skills\hallmark\scripts\sloplint.mjs <file> --render` (`0 FAIL`) |
| **Admin CMS / Dashboard / SaaS / Settings / Ops** | `interface-design/SKILL.md` + `impeccable/SKILL.md` (`Operate` mode) | Visual QA + `sloplint.mjs --render` + Contrast WCAG AA (`>= 4.5:1`) |
| **Design Tokens / Component Specs / Slides** | `design-system/SKILL.md` + `ui-styling/SKILL.md` + `brand/SKILL.md` | Token audit (0 literal color/font ngoài `:root`) |
| **Hình ảnh / Bìa sách / Game Banner / Icon thiếu** | Subagent `image-generator` (**Antigravity Banana AI Image**) | Playwright image audit (`0 broken`, `0 SVG cover placeholder`) |

---

## 2. Nguyên tắc Chọn Bảng Màu Theo Domain (Light-First mặc định)
**KHÔNG ĐƯỢC MẶC ĐỊNH DARK MODE** trừ khi có lý do domain xác đáng được ghi rõ trong Design Brief và duyệt bởi Chủ tịch.

### A. Editorial / Reading / Publishing / E-Commerce (Light-First — Chuẩn Kindle / Apple Books / Substack)
- **Canvas:** Giấy ấm tinh sạch `#FAF8F5` hoặc `#FFFFFF` (KHÔNG tối lem nhem).
- **Surface Card:** `#FFFFFF` với viền mảnh sắc nét `#E7E2D8` (1px, không đổ bóng đen dày).
- **Ink Primary:** `#18161C` (tương phản > 14:1) · **Ink Secondary:** `#55515E` · **Muted:** `#7A7585`.
- **Accent chọn 1 màu chủ đạo duy nhất:** Ví dụ Crimson Editorial `#C8324B` hoặc Indigo Ink `#2D4DE0` hoặc Amber Ochre `#B4690E` (tối đa 1 màu nhấn chính + màu ngữ nghĩa Success/Warning/Danger).
- **Reader Canvas Modes (cho App đọc sách):** Mặc định **Paper Light (`#FFFFFF`)** hoặc **Warm Sepia (`#F6EFE2`)**, cung cấp tùy chọn chuyển **Sage (`#E6EFE4`)** và **Night Dark (`#17171B`)** cho người đọc buổi tối.

### B. Admin CMS / Operations / Analytics / Backoffice (Clean Light-First — Chuẩn Linear / Stripe / Directus)
- **Canvas:** `#F8FAFC` · **Sidebar:** `#FFFFFF` (width `248px`–`260px`, border-right `1px solid #E2E8F0`).
- **Surface Card / Table:** `#FFFFFF` (`border: 1px solid #E2E8F0`, radius `10px`).
- **Ink Primary:** `#0F172A` · **Secondary:** `#475569` · **Muted:** `#64748B`.
- **Brand Action:** `#2563EB` (hover `#1D4ED8`) hoặc `#0F766E` — sắc nét, chuyên nghiệp, dễ quét bảng dữ liệu hàng nghìn dòng.
- **Data Typography:** `font-variant-numeric: tabular-nums` cho mọi cột số, KPI, tiền tệ, ngày giờ.

### C. Game Hub / Arcade / Cinema (Chỉ khi domain giải trí cần độ nổi của artwork)
- Chỉ dùng nền tối có chủ đích (`#11131A` / `#181B24` sạch, độ tương phản chữ `#F8FAFC` >= 12:1, tuyệt đối không tối xỉn hay chói neon tím-xanh).

---

## 3. Luật Cứng Chống AI Slop (Hallmark Floor + Impeccable Craft Floor)
Agent 13 sẽ **TỰ ĐỘNG REJECT** nếu UI vi phạm bất kỳ luật nào sau đây:
1. ❌ **Cấm mặc định Dark-Mode + Gold/Purple Glow** cho App đọc sách, Web tin tức, Thương mại điện tử hoặc Admin CMS khi không có yêu cầu tường minh.
2. ❌ **Cấm màu & font hardcode ngoài `:root` / Theme tokens.**
3. ❌ **Cấm dùng Emoji (`🔍`, `🔔`, `🔒`, `💬`, `⭐`) thay cho Vector Icon chuyên nghiệp** (bắt buộc dùng SVG sắc nét / Lucide / Material Icons).
4. ❌ **Cấm nhồi chữ hoa giãn chữ (`eyebrow tracked uppercase`) lặp đi lặp lại trên mọi card/section.**
5. ❌ **Cấm card lồng trong card, cấm `transition: all`, cấm gradient tím-xanh AI mặc định.**
6. ❌ **Cấm dùng ảnh SVG chữ làm ảnh bìa sách, ảnh sản phẩm, ảnh banner game** — bắt buộc sinh ảnh minh họa thật bằng **Banana AI (`image-generator`)** hoặc dùng asset thật đã xác minh.
7. ❌ **Cấm chữ `NaN`, `undefined`, `[object Object]`, lorem ipsum hoặc số liệu giả bịa đặt** xuất hiện trên giao diện.
8. ✅ **Bắt buộc đủ 8 trạng thái UI:** `default`, `hover`, `focus-visible`, `active`, `disabled`, `loading` (skeleton), `empty` (có CTA hành động), `error` (có nút thử lại).
9. ✅ **Bắt buộc Visual QA trên 3 khung hình thật:** Desktop (`1440×900`), Laptop (`1280×800`), Mobile (`390×844` / `360×800`), `0` tràn ngang (`scrollWidth <= innerWidth`), `0` ảnh vỡ (`naturalWidth > 0`), `0` lỗi Console/Network.
