---
name: production-cms-standard
description: Chuẩn bắt buộc xây dựng CMS Quản trị thực chiến đầy đủ 10 phân hệ, giao diện Light-First căn trái tuyệt đối không rác icon, thống kê đa chiều (G11), Cloudflare R2 + HLS .m3u8 (G12), Inline SEO Slug (G13), Full Taxonomy CRUD 3 lớp + Spacious Inline Chapter & Audio Studio + Sliding Switches (G14) theo chuẩn 1Company V2.7.0.
---

# Skill Adapter: Production CMS Standard (10-Module Matrix + G11/G12/G13/G14 — V2.7.0)

Kích hoạt bắt buộc cho **Agent 2 (Backend & CMS)**, **Agent 3 (Frontend)**, **Agent 11 (Designer)** và **Agent 13 (Adversary Auditor)** trên mọi dự án có hệ thống quản trị CMS.

## 1. Quy chuẩn Kiến trúc, Căn Trái Sạch & Chống Rác Icon (Gate G03, G11, G14)
- Đọc đầy đủ [`Docs/Contracts/CMS_MINIMUM_STANDARD.md`](../../../Docs/Contracts/CMS_MINIMUM_STANDARD.md), [`Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`](../../../Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) và nạp skill `E:\Skills\DESINGER\_antigravity_plugins\interface-design\skills\interface-design\SKILL.md`.
- **Giao diện CMS BẮT BUỘC là Light-First sắc nét** (`#F8FAFC` canvas, `#FFFFFF` sidebar 248px + data surfaces, `#E2E8F0` hairline borders, `#0F172A` ink, `tabular-nums` cho mọi cột số).
- **Sidebar căn trái tuyệt đối (Zero Right-Pushed Labels):**
  - `.nav-item` trong `apps/web/cms.css` **BẮT BUỘC** đặt `justify-content: flex-start` (và/hoặc `text-align: left`).
  - **CẤM TUYỆT ĐỐI** `justify-content: space-between` trên `.nav-item` (`ERR-20261125-007`). Badge đếm số dùng `margin-left: auto`.
  - **CẤM** gắn icon trang trí `data-ico=` trong `<nav class="sidebar-nav">...</nav>` và cấm nhồi icon rác trong nút hành động bảng.
  - **CẤM** `transition: all` trong cả `apps/web/styles.css` và `apps/web/cms.css`.
  - Phải vượt qua kiểm tra bounding-box Playwright: `labelRect.left - itemRect.left <= 24px`.
- **Real Sliding Toggle Switches (G14):** Mọi công tắc trạng thái trên CMS dùng `.cms-switch` chuẩn `role="switch"` + CSS `[aria-checked="true"]` dịch chuyển thumb thật bằng `translateX(...)`.

## 2. 10 Phân Hệ Bắt Buộc, Full Taxonomy CRUD, Spacious Studio & R2/HLS Pipeline (Gate G04, G11..G14)
1. **M01 — Admin Auth, RBAC & Audit Log:** Đăng nhập/đăng xuất Admin (JWT role `ADMIN`/`EDITOR`/`MODERATOR`), tự động ghi `audit_logs`.
2. **M02 — Dashboard & Deep Multi-Dimensional Analytics (G11):** 8 KPI điều hành, bộ lọc 7d/30d/All, biểu đồ đa chỉ số, **Conversion Funnel (`funnel`)**, **Cohort Retention D1/D7/D30 (`retention`)**, **Thể loại (`genreBreakdown`)**, **Nền tảng/VIP/Unlock (`platformBreakdown`)**, **Audio & Storage Telemetry (`audioAnalytics`)**, Top Content table và **Export CSV & JSON** (0 `NaN`/`undefined`).
3. **M03 — Content Catalog Full CRUD & SEO Slugs (G13):** Thumbnail ảnh thật, Search, Multi-filter, Sort, Pagination (hỗ trợ 1.000+ mục với O(1) Maps + Delta Persistence `< 8ms`), Full Edit kèm SEO `slug`, sliding switch (Featured/Banner/Free), Delete có xác nhận, Bulk Actions.
4. **M04 — Spacious Inline Chapter & Audio Studio (G14):** Toàn chiều rộng workspace **`#chapterStudioCard`** (`min-height >= 380px`, CẤM drawer chật `520px`), Split Preview, Paywall sliding switch, giá Coin, **Direct Audio URL (`#chAudioUrlInput`)**, **Upload & Transcode HLS `.m3u8`** (persist `audioUrl` + `hlsUrl`), **nghe thử trực tiếp (`#chAudioPreviewPlayer`)**.
5. **M05 — Full 3-Layer Taxonomy CRUD (G14):** `#taxonomySubTabs` quản lý đầy đủ CRUD nối API thật cho **Categories** (`/api/v1/admin/categories`), **Story Types** (`/api/v1/admin/story-types`) và **Tags** (`/api/v1/admin/tags`).
6. **M06 — Merchandising & Home Layout:** Hero Banners, Featured Slots, Ranking Pinning, Short/Promo sections.
7. **M07 — Users, Wallets & VIP CRM:** Tìm/lọc user, xem lịch sử đọc & sổ cái xu, Cộng/Trừ Coin kèm lý do, Cấp/Gia hạn/Thu hồi VIP, Ban/Unban.
8. **M08 — Monetization, IAP & Promotions:** CRUD gói VIP & gói Coin, bảng đối soát giao dịch.
9. **M09 — Moderation & Community Center:** Comments, Reports (`OPEN` → `RESOLVED`/`DISMISSED`), Feedback, Lounges.
10. **M10 — Media Library, Cloudflare R2 Delivery, HLS & System Config (G12):** Gallery ảnh/audio/HLS, Zero-Orphan Purge, `r2StoragePanel` (cấu hình/Test/Sync `/api/v1/admin/r2/*` + `AWS4-HMAC-SHA256` & Local R2 Mirror), HLS `.m3u8` (`#EXTM3U`/`#EXT-X-ENDLIST` + HTTP `206`), khóa cứng AdMob Test Keys (`3940256099942544`) & Feature Flags bằng sliding switch.

## 3. Kiểm định Bắt Buộc
- Mỗi phân hệ `M01→M10` cùng `G11..G14` phải có API thật, test tích hợp, luồng bấm thật + đo bounding-box trong Playwright E2E (`scripts/e2e-playwright.mjs`) và mở xem ảnh PNG thật.
- Chạy `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` phải đạt **14/14 PASS** (đặc biệt `G03`, `G04`, `G11`, `G12`, `G13`, `G14`).
- Nộp biên bản `AGENT-BAO-CAO/Agent_2-BACKEND_CMS_bao-cao-so-01.md` xác nhận đủ chuẩn trước khi chuyển sang Agent 6 & Agent 13.
