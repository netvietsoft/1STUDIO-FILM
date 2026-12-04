# Docs/Contracts/CMS_MINIMUM_STANDARD.md — Chuẩn Tối Thiểu Cho Hệ Thống CMS Quản Trị Thực Chiến (V2.7.0)

> **Áp dụng bắt buộc cho Agent 1 (Architect), Agent 2 (Backend & CMS), Agent 3 (Frontend), Agent 6 (Tester), Agent 11 (Designer) và Agent 13 (Adversary Auditor).**
> Mọi sản phẩm Phần mềm hoặc Tái dựng Game/App có CMS **TUYỆT ĐỐI KHÔNG ĐƯỢC** làm trang 1-file HTML sơ sài chỉ có 2 form tạo/xóa, dùng drawer chật hẹp `520px` để soạn thảo chương dài, hoặc giao diện lệch căn/rác icon/checkbox giả. Để được Agent 13 phê duyệt, hệ thống bắt buộc vượt qua **14/14 Cổng Cứng (`G01..G14`)**, bao gồm **10 Phân hệ Quản trị Cốt lõi (`M01..M10` — `G04`)**, **Luật Căn Trái Sạch & Thống Kê Đa Chiều (`G11`)**, **Luật Media Streaming HLS `.m3u8` + Cloudflare R2 (`G12`)**, **Luật Inline SEO Slug & Chống Lệch Hashtag (`G13`)**, và **Luật Full Taxonomy CRUD + Spacious Inline Chapter & Audio Studio + Sliding Switch (`G14`)** (kiểm tra tự động bởi `scripts/1company-orchestrate.mjs audit-gates` và Playwright Runtime E2E).
> **Sổ tay kỹ thuật tái sử dụng:** [`Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`](../Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

---

## Ma Trận 10 Phân Hệ CMS Bắt Buộc (10-Module Production CMS Matrix — Gate G04 & G14)

| # | Phân hệ (Module) | Chức năng tối thiểu BẮT BUỘC phải hoạt động thật với Backend API |
|---|---|---|
| **M01** | **Admin Auth, RBAC & Audit Log** | Đăng nhập/Đăng xuất quản trị viên (JWT Role `ADMIN`/`EDITOR`/`MODERATOR`), phân quyền theo vai trò, màn hình **Audit Log** tự động ghi mọi thao tác `CREATE/UPDATE/DELETE/ADJUST` (ai làm, lúc nào, entity nào, thay đổi gì). |
| **M02** | **Dashboard & Deep OLAP Analytics** | Thống kê đa chiều cấp điều hành thật (0 `NaN`/`undefined`): 8 KPI cốt lõi, bộ lọc 7d/30d/All, biểu đồ đa chỉ số theo ngày, Conversion Funnel (`funnel`), Cohort Retention D1/D7/D30 (`retention`), phân tách theo Thể loại (`genreBreakdown`), Nền tảng/VIP/Unlock (`platformBreakdown`), Audio/Storage telemetry (`audioAnalytics`), bảng Top Content Performance, **Export CSV & JSON** một chạm. |
| **M03** | **Content Catalog Full CRUD** | Danh sách thực thể chính (Stories / Games / Products) có **Thumbnail ảnh thật**, **Tìm kiếm**, **Lọc đa điều kiện** (Category, Status, Free/Paid, Type), **Sắp xếp**, **Phân trang (1.000+ quy mô)**, **Tạo mới**, **Chỉnh sửa đầy đủ (kèm SEO `slug`)**, **Công tắc trượt thật `role="switch"`** (Featured / Banner / Free / Published), **Xóa có xác nhận**, và **Bulk Actions**. |
| **M04** | **Spacious Inline Chapter & Audio Studio (G14)** | Quản trị nội dung con theo từng sản phẩm bằng **Full-Width Inline Studio (`#chapterStudioCard`, `min-height >= 380px`, CẤM drawer chật `520px`)**: xem danh sách, thêm/sửa nội dung kèm **Split Preview**, bật/tắt khóa Paywall bằng `.cms-switch` (`role="switch"`), đổi giá Coin, nhập **Direct Audio URL (`#chAudioUrlInput`)**, **Upload / Transcode HLS `.m3u8`** (persist `audioUrl` + `hlsUrl`), **nghe thử ngay tại chỗ (`#chAudioPreviewPlayer`)**, sắp xếp thứ tự, xóa. |
| **M05** | **Full 3-Layer Taxonomy CRUD (Categories + Story Types + Tags — G14)** | Thanh chuyển tab `#taxonomySubTabs` quản trị đầy đủ CRUD nối API thật cho cả 3 lớp: **Categories** (`/api/v1/admin/categories`), **Story Types** (`/api/v1/admin/story-types`) và **Tags** (`/api/v1/admin/tags`) — tạo mới, sửa tên/slug/mô tả/thứ tự, bật/tắt bằng sliding switch, xóa an toàn, hiển thị số lượng nội dung liên kết. |
| **M06** | **Merchandising & Home Layout** | Quản lý trực quan các vùng hiển thị trang chủ: **Hero Banners**, **Featured Picks**, **Trending / Ranking Pinning**, **Short / Promo Ribbons**, xem trước thứ tự hiển thị ngay trên CMS. |
| **M07** | **Users, Wallets & VIP CRM** | Danh sách người dùng có tìm kiếm/lọc theo Platform & VIP; xem chi tiết hồ sơ + lịch sử đọc + lịch sử giao dịch xu; **Cộng / Trừ Coin thủ công** (bắt buộc nhập lý do & ghi vào `coin_transactions` + `audit_logs`); **Cấp / Gia hạn / Thu hồi VIP**; **Khóa / Mở khóa (Ban/Unban) tài khoản**. |
| **M08** | **Monetization, IAP & Promotions** | Quản lý toàn bộ gói VIP & gói Coin: **Tạo / Sửa giá / Sửa số xu gốc + xu thưởng / Bật-tắt Popular / Gắn tag khuyến mãi (`offer`, `promo`, `first_time`)**, kèm bảng **Lịch sử đơn hàng & đối soát giao dịch** (lọc theo loại EARN/SPEND/TOPUP/VIP). |
| **M09** | **Moderation & Community Center** | Kiểm duyệt toàn bộ nội dung do người dùng tạo: **Comments** (tìm/xóa bình luận vi phạm), **Reports** (xem báo cáo vi phạm + chuyển trạng thái `OPEN` → `RESOLVED` / `DISMISSED`), **Feedback & Ratings**, quản lý **Lounges / Tin nhắn cộng đồng** (đăng thông báo từ Admin, xóa tin spam). |
| **M10** | **Media Library, Cloudflare R2, HLS & System Config** | **Media Library & R2 Delivery:** Thư viện lưới ảnh bìa, banner, file audio/HLS `.m3u8` kèm dung lượng & trạng thái đang dùng/mồ côi; **Panel cấu hình/kiểm tra kết nối/đồng bộ Cloudflare R2 (`r2StoragePanel`)** + Local R2 Mirror status; **Upload & Transcode HLS `.m3u8`**; nút **Zero-Orphan Purge**. **System & Ads Config:** Cấu hình giá mở khóa mặc định, giới hạn xem quảng cáo/ngày, hiển thị trạng thái khóa **Google Official AdMob Test IDs (`3940256099942544`)** & Feature Flags bằng sliding switch. |

---

## Luật 1: Visual Craft & Alignment Law — Căn Trái Sạch & Cấm Rác Icon (Gate G03 & G11)

- **Giao diện Light-First chuyên nghiệp (`interface-design` + `impeccable Operate Mode`):** nền `#F8FAFC`, Sidebar trái cố định `248px`, bề mặt trắng `#FFFFFF`, viền mảnh `#E2E8F0`, chữ `#0F172A`, màu nhấn `#2563EB`, `tabular-nums` cho mọi cột số — **TUYỆT ĐỐI KHÔNG dùng giao diện tối lem nhem**.
- **Sidebar căn trái tuyệt đối (Strictly Left-Aligned Sidebar):**
  - Mọi `.nav-item` trong `apps/web/cms.css` **BẮT BUỘC** căn trái (`justify-content: flex-start` và/hoặc `text-align: left`).
  - **CẤM TUYỆT ĐỐI** `justify-content: space-between` trên `.nav-item` (`ERR-20261125-007` — đẩy nhãn menu CMS dạt sang mép phải sidebar!).
  - Nếu có badge đếm số ở mép phải, đặt `margin-left: auto` trên riêng phần tử badge, **KHÔNG** dùng `justify-content: space-between` trên `.nav-item`.
- **Cấm rác icon trang trí (Zero Decorative Icon Clutter):**
  - **CẤM** gắn icon trang trí (`data-ico=`, emoji hoặc SVG trang trí rườm rà) trong `<nav class="sidebar-nav">...</nav>` của CMS.
  - **CẤM** nhồi nhét icon trang trí lặp lại trong các nút thao tác bảng — dùng nhãn hành động ngắn gọn, rõ nghĩa (`Edit`, `Chapters`, `Delete`, `Sync R2`, `HLS`).
- **Cấm `transition: all`:** Cấm dùng `transition: all` trong cả `apps/web/styles.css` lẫn `apps/web/cms.css`.
- **Bắt buộc kiểm định hình học DOM Runtime bằng Playwright:**
  - Đo `getBoundingClientRect()` trên từng `.sidebar-nav .nav-item` và phần tử nhãn bên trong, assert `labelRect.left - itemRect.left <= 24px`.
  - Chụp và **mở xem trực tiếp ảnh chụp màn hình thật** của `/cms`.

---

## Luật 2: Deep Executive Analytics Law — Thống Kê Đa Chiều Cấp Điều Hành (Gate G11)

Backend (`Backend/src/routes.ts` / `store.ts`) và CMS Dashboard (`apps/web/cms.html` + `apps/web/cms.js`) **BẮT BUỘC** tính toán và hiển thị đủ 7 thành phần phân tích thật:
1. **8 KPI Cấp Điều Hành (Executive KPI Strip):** Doanh thu / GMV, Người dùng trả phí & Tỷ lệ chuyển đổi, DAU/MAU, VIP đang hoạt động, Tổng lượt đọc, Lượt mở khóa chương, Lượt nghe Audio / HLS coverage, Dung lượng & sức khỏe lưu trữ Media/R2.
2. **Biểu đồ Đa Chỉ Số Theo Thời Gian:** So sánh doanh thu, lượt mở khóa, lượt đọc và lượt nghe theo 7d / 30d / All.
3. **Phễu Chuyển Đổi (`funnel`):** Truy cập/Đọc thử → Mở khóa chương → Nạp Xu → Đăng ký VIP.
4. **Duy Trì Người Dùng Theo Cohort (`retention`):** D1 / D7 / D30.
5. **Phân Tách Theo Thể Loại (`genreBreakdown`).**
6. **Phân Tách Nền Tảng, VIP & Kiểu Mở Khóa (`platformBreakdown`).**
7. **Thống Kê Audio & Lưu Trữ (`audioAnalytics`).**

---

## Luật 3: Cloudflare R2 + HLS `.m3u8` Media Delivery Law (Gate G12)

1. **Backend HLS Engine (`Backend/src/hls.ts`):** Sinh playlist chuẩn RFC 8216 chứa `#EXTM3U`, `#EXTINF`, và `#EXT-X-ENDLIST`.
2. **Backend Cloudflare R2 Delivery (`Backend/src/r2.ts`):** Ký chuẩn S3-compatible **AWS Signature V4 (`AWS4-HMAC-SHA256`)** + tích hợp sẵn **Local R2 Mirror fallback** chạy mượt 100% offline.
3. **Backend Streaming & Admin API (`Backend/src/routes.ts`):** Phục vụ `.m3u8` với `application/vnd.apple.mpegurl`, hỗ trợ HTTP Byte-Range (**`Accept-Ranges`** + **`206`**), mở đầy đủ `/api/v1/admin/r2/*`, `/api/v1/admin/audio/transcode-hls`, `/api/v1/audio/stream/*`.
4. **CMS R2 & HLS Operations UI (`apps/web/cms.html` + `apps/web/cms.js`):** Có `r2StoragePanel` (cấu hình, Test Connection, Sync R2 / Mirror) và luồng Upload/Transcode HLS `.m3u8`.
5. **End-User Full Audio Player UX (`apps/web/index.html` + `apps/web/app.js`):** Đủ 6 nút transport (`audioPlayPauseBtn`, `audioRewBtn`, `audioFwdBtn`, `audioPrevBtn`, `audioNextBtn`, `audioMuteBtn`), thanh seek `3px/4px` + thumb `12px` (`audioSeekRange`), `audioBufferBar`, `audioLoadStatus` và parser `.m3u8` (`#EXTINF` / `master.m3u8`).

---

## Luật 4: Inline SEO Slug & Hashtag Containment Law (Gate G13)

1. **Zero Popup Modal Cho Thực Thể Chính:** Mọi truyện/sản phẩm tạo trong CMS đều có `slug` chuẩn hóa (`storyBySlug` / `getStoryByIdOrSlug`) và mở trang chi tiết nội tuyến (`view-story-detail`) tại `/novel/:slug` bằng `history.pushState` + `popstate`.
2. **Full SEO Server Injection:** Backend tự inject `<title>`, `<meta name="description">`, `rel="canonical"`, Open Graph và JSON-LD (`application/ld+json`) + sinh động `/sitemap.xml` và `/robots.txt`.
3. **Hashtag Containment:** `.tag-chip` trong `apps/web/styles.css` **BẮT BUỘC** đặt `display: inline-flex` (`align-items: center; white-space: nowrap;`) chống triệt để lỗi chữ hashtag trượt ra ngoài khung pill (`ERR-20261126-009`).

---

## Luật 5: Full Taxonomy CRUD, Spacious Inline Chapter & Audio Studio & Real Sliding Switches (Gate G14)

1. **Full Taxonomy CRUD (`#taxonomySubTabs`):** Backend mở đủ `/api/v1/admin/categories`, `/api/v1/admin/story-types` và `/api/v1/admin/tags`; CMS cho phép tạo/sửa/bật-tắt/xóa thật cả 3 lớp.
2. **Spacious Inline Chapter & Audio Studio (`#chapterStudioCard`):** Cấm nhồi trình soạn chương vào drawer hẹp `520px`. Studio nội tuyến toàn chiều rộng có vùng soạn thảo `min-height >= 380px`, split preview, `#chAudioUrlInput`, `#chAudioPreviewPlayer` và persist đầy đủ `audioUrl` & `hlsUrl` trên Backend.
3. **Real Sliding Toggle Switches (`role="switch"`):** Mọi công tắc trạng thái trên CMS (`.cms-switch`) và Web App bắt buộc là switch trượt thật sử dụng `[aria-checked="true"]` + `transform: translateX(...)` trong cả `apps/web/styles.css` và `apps/web/cms.css`.

---

## Xác Minh Bắt Buộc
- **Tất cả thao tác Create / Edit / Delete / Bulk / Filter / Export / R2 Test-Sync / HLS Transcode / Taxonomy 3 lớp / Chapter Studio / Sliding Switch đều gọi API thật và persist vào DB**, được kiểm thử tự động bằng `scripts/1company-orchestrate.mjs audit-gates` (**14/14 PASS**), Playwright Runtime Geometry + Real-Click E2E và mở xem trực tiếp ảnh PNG chụp màn hình thật!
