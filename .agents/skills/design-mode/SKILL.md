---
name: design-mode
description: Quy trình Design Gate V2.2.0 chống AI Slop tối lem nhem — bắt buộc nạp bộ Design Skills đã cài trên máy (Hallmark, Interface-Design, Impeccable, UI-UX-Pro-Max), chạy sloplint --render và sinh ảnh minh họa thật bằng Banana AI.
---

# Skill Adapter: Design Mode V2.2.0 (Anti-AI-Slop & Domain-Native)

Bắt buộc kích hoạt cho **Agent 11 (Designer)** và kiểm duyệt lại ở **Agent 13** với mọi task có `design_impact` là `LOW`, `MEDIUM`, hoặc `HIGH`.

## 1. Nạp bộ Design Skills ĐÃ CÀI TRÊN MÁY (Bắt buộc — Không tự chế!)
Tùy bề mặt sản phẩm (`Surface Mode`), đọc trực tiếp `SKILL.md` tương ứng trước khi chốt bảng màu, kiểu chữ hay viết 1 dòng CSS/Compose:
1. **Website / Reading App / Consumer Product:**
   - `E:\Skills\DESINGER\_antigravity_plugins\hallmark\skills\hallmark\SKILL.md`
   - `E:\Skills\DESINGER\_antigravity_plugins\impeccable\skills\impeccable\SKILL.md` (`Read` / `Persuade` / `Experience` mode + `reference/craft-floor.md`)
   - `E:\Skills\DESINGER\_antigravity_plugins\ui-ux-pro-max\skills\ui-ux-pro-max\SKILL.md`
2. **Admin CMS / Dashboard / Backoffice / SaaS / Settings:**
   - `E:\Skills\DESINGER\_antigravity_plugins\interface-design\skills\interface-design\SKILL.md` (**Bắt buộc Light-First chuẩn Linear / Stripe / Directus**)
   - `E:\Skills\DESINGER\_antigravity_plugins\impeccable\skills\impeccable\SKILL.md` (`Operate` mode)
3. **Design Tokens & Component Architecture:**
   - `E:\Skills\DESINGER\_antigravity_plugins\ui-ux-pro-max\skills\design-system\SKILL.md`
   - `Docs/Design/DESIGN_SYSTEM.md`

## 2. Luật Cứng Chống "Thiết kế AI Tối Lem Nhem"
- **Light-First mặc định** cho App đọc sách, Web nội dung, Thương mại điện tử và **100% Admin CMS** (`#FAF8F5`/`#FFFFFF` hoặc `#F8FAFC`/`#FFFFFF`, chữ mực tương phản > 12:1, tối đa 1 màu nhấn chủ đạo). Dark Mode chỉ là chế độ chuyển phụ hoặc chỉ dùng cho Game Hub có lý do domain rõ ràng.
- **Cấm Emoji làm Icon:** Toàn bộ icon UI phải dùng SVG vector sắc nét / Lucide / Material Vector.
- **Cấm Eyebrow chữ hoa giãn chữ lặp lại**, cấm card lồng card, cấm `transition: all`, cấm gradient tím-xanh neon mặc định.
- **Cấm ảnh bìa/banner bằng SVG chữ:** Mọi ảnh minh họa, bìa sách, game banner, hero backdrop thiếu hoặc vỡ (`naturalWidth === 0`) **BẮT BUỘC gọi subagent `image-generator` (Banana AI Image)** để tạo ảnh raster chất lượng cao và đồng bộ cho cả Web CDN lẫn Android assets.

## 3. Cổng Kiểm Định Tự Động Bắt Buộc (Design Gate Verification)
1. Lưu prototype & design tokens tại `design/prototypes/<DESIGN-ID>/` và cập nhật `Docs/Design/DESIGN_SYSTEM.md`.
2. Chạy Hallmark Slop Lint trên mọi trang HTML/CSS chính:
   ```powershell
   node E:\Skills\DESINGER\_antigravity_plugins\hallmark\skills\hallmark\scripts\sloplint.mjs <path-to-html-or-url> --render
   ```
   Sửa triệt để mọi `FAIL`; sửa hoặc ghi lý do miễn trừ có cơ sở cho mọi `REFLEX`.
3. Chạy Visual QA thực tế bằng **Chrome DevTools MCP** + **Playwright** trên 3 kích thước `1440x900`, `1280x800`, `390x844` (xem trực tiếp ảnh chụp PNG bằng mắt).
4. Với `MEDIUM`/`HIGH`, ghi biên bản `AGENT-BAO-CAO/Agent_11-DESIGNER_bao-cao-so-01.md` và gửi `ao report --needs-input` khi cần Chủ tịch duyệt trước khi đóng băng thiết kế.
