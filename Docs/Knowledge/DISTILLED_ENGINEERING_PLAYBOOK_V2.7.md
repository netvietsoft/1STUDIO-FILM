# DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md — Sổ Tay Kiến Thức Kỹ Thuật Chưng Cất (1Company V2.7.0 → V2.9.0)

> **Mục đích:** Tài liệu tổng hợp toàn bộ bài học xương máu, kiến trúc đã chứng minh trên thực chiến và bộ chuẩn kiểm định **14 Cổng Cứng (`G01..G14`) + Chuẩn V2.8.0 Mobile/Android/Payment Wall + Chuẩn V2.9.0 Free-User Monetization, Clean Compose Craft, Sheen CTAs, Legal & Smart Rating** rút ra từ chuỗi dự án NextAI Novel V2.0 → V2.9.
> **Tính tái sử dụng:** Thiết kế dưới dạng **Drop-in Engineering Handbook** — copy thẳng sang bất kỳ dự án Web / Mobile / SaaS / Content Platform / Game Portal mới nào để áp dụng ngay từ ngày đầu, tránh lặp lại 100% các lỗi đã từng trả giá (`ERR-20261124-001` → `ERR-20261127-011`).
> **Liên kết Canonical:** [`PROJECT_ERROR.md`](../../PROJECT_ERROR.md) · [`ACQUIREMENTS.md`](../../ACQUIREMENTS.md) · [`CMS_MINIMUM_STANDARD.md`](../Contracts/CMS_MINIMUM_STANDARD.md) · [`README_QUY_TRINH_PHAN_BIEN.md`](../../PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md) · [`1company-orchestrate.mjs`](../../scripts/1company-orchestrate.mjs)

---

## Mục Lục Nhanh (Áp Dụng Ngay Cho Dự Án Mới)

1. [Ma Trận Micro-Craft Thị Giác Chuẩn App $10M+/Tháng (`ACQ-20261126-004`)](#1-ma-trận-micro-craft-thị-giác-chuẩn-app-10mtháng)
2. [Kiến Trúc Inline SEO Slug — Zero Popup Modal (`ACQ-20261126-005`)](#2-kiến-trúc-inline-seo-slug--zero-popup-modal)
3. [Chuẩn CMS Full-Workspace & Studio Soạn Thảo Rộng Rãi (`ACQ-20261126-006`)](#3-chuẩn-cms-full-workspace--studio-soạn-thảo-rộng-rãi)
4. [High-Scale 1.000+ Catalog Engine & Delta Persistence `< 8ms` (`ACQ-20261126-007`)](#4-high-scale-1000-catalog-engine--delta-persistence--8ms)
5. [Hạ Tầng Cloudflare R2 (AWS4-HMAC-SHA256) + Pure-Node RFC 8216 HLS `.m3u8` (`ACQ-20261126-008`)](#5-hạ-tầng-cloudflare-r2-aws4-hmac-sha256--pure-node-rfc-8216-hls-m3u8)
6. [Cẩm Nang Chống Lỗi Hạ Tầng Windows & Android (`ERR-20261125-005`, `ERR-20261125-006`)](#6-cẩm-nang-chống-lỗi-hạ-tầng-windows--android)
7. [Giao Thức Nghiệm Thu Chạy Thật — Test Thật 14 Cổng (`G01..G14`) & Runtime Geometry (`ACQ-20261126-009`)](#7-giao-thức-nghiệm-thu-chạy-thật--test-thật-14-cổng-g01g14--runtime-geometry)
8. [V2.8.0 — Chuẩn Mobile Responsive Tuyệt Đối, Tinh Chỉnh Native Android & Payment Wall Chuyển Đổi Cao (`ERR-20261126-010`, `ACQ-20261126-010`)](#8-v280--chuẩn-mobile-responsive-tuyệt-đối-tinh-chỉnh-native-android--payment-wall-chuyển-đổi-cao)
9. [V2.9.0 — Free-User Monetization, Clean Click/Opaque Surface Craft, Sheen CTAs, Legal & Smart Rating (`ERR-20261127-011`, `ACQ-20261127-011`)](#9-v290--free-user-monetization-clean-clickopaque-surface-craft-sheen-ctas-legal--smart-rating)
10. [Checklist Drop-In 10 Phút Khi Khởi Tạo Dự Án Mới](#10-checklist-drop-in-10-phút-khi-khởi-tạo-dự-án-mới)

---

## 1. Ma Trận Micro-Craft Thị Giác Chuẩn App $10M+/Tháng

> Tham chiếu: `ACQ-20261126-004`, khắc phục triệt để `ERR-20261126-008` & `ERR-20261126-009`.

Sự khác biệt giữa một bản dựng AI nghiệp dư và các ứng dụng top doanh thu (Kindle, Webnovel, Substack, Linear, Spotify, GoodNovel) nằm ở **kỷ luật pixel vi mô (Visual Micro-Craft)** — không bao giờ làm thanh dày thô, header rối nút, pill tràn chữ hay mobile cắt mép phải.

### 1.1 Bảng Thông Số Pixel Bắt Buộc (Exact CSS Craft Specs)

| Thành phần UI | Lỗi AI thường gặp (CẤM) | Chuẩn Production Bắt Buộc |
|---|---|---|
| **Reading Progress Bar** | Thanh dày `6px–8px` thô kệch, chiếm diện tích mắt đọc | **`2px` hairline** (`height: 2px`) gắn mép trên/dưới reader + quiet editorial footer hiển thị `%` & chương hiện tại bằng `tabular-nums`. |
| **Audio Scrubber / Seek Bar** | Thanh trượt mặc định trình duyệt hoặc dày `6px` không có nút kéo | **`3px` resting / `4px` hover** kèm **`12px` circular thumb** (`width: 12px; height: 12px; border-radius: 999px`) nổi khi hover/kéo + thanh buffer riêng (`audioBufferBar`). |
| **Reading Surface & Controls** | Header nhồi 10+ nút chữ & icon gây nhiễu thị giác | **Framed editorial reading sheet** (`max-width: 680px–740px`, `line-height: 1.75–1.9`, Light-First `#FAF8F5`/`#FFFFFF`) + **Right-margin quiet dock** (nút TOC, Typography, Audio, Bookmark gọn gàng). |
| **Badge / Note Pills** | Hiển thị pill đậm màu khi giá trị là `0` (ví dụ `0 notes` chói mắt) | **Quiet empty counters:** ẩn hoặc chuyển `opacity`/`muted hairline` khi count = `0`, chỉ nhấn mạnh khi `count > 0`. |
| **Book / Content Cover Ratio** | Ảnh méo tỷ lệ, cắt đầu nhân vật hoặc dùng SVG chữ | **Khóa tỷ lệ `3:4`** (`aspect-ratio: 3 / 4; object-fit: cover;`) + 100% ảnh raster thật (Banana AI / verified asset, `naturalWidth > 0`). |
| **Hashtag / Tag Chips** | `<span class="tag-chip">` dạng `display: inline` khiến nền pill vỡ dòng và chữ trượt ra ngoài khung | Bắt buộc **`display: inline-flex; align-items: center; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis;`** trong container `display: flex; flex-wrap: wrap; gap: 6px;`. |
| **Toggle Switches** | Checkbox thô mặc định trình duyệt hoặc nút text `ON/OFF` tĩnh | **Real sliding toggle (`role="switch"`):** track `40px × 22px` bo tròn + thumb tròn `16px–18px` trượt mượt bằng `transform: translateX(...)` theo `[aria-checked="true"]` (tuyệt đối không dùng `transition: all`). |
| **Mobile `390px` Viewport** | Topbar nhồi 5–6 nút khiến nút bên phải bị cắt xén ngoài mép `390px` | **Zero right-edge clipping** (`rect.right <= window.innerWidth` cho mọi control hiển thị) + **5-tab Bottom Navigation** gọn gàng, touch target `>= 44×44px`. |

### 1.2 CSS Mẫu Chuẩn (Copy-Paste Ready)

```css
/* 1. Hashtag Pill Containment (Chống lệch chữ ngoài pill — Gate G13) */
.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.3;
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 2. Hairline Reading Progress (2px) */
.reading-progress-track {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: transparent;
  z-index: 60;
}
.reading-progress-fill {
  height: 2px;
  width: 0%;
  background: var(--accent);
  transition: width 120ms ease-out;
}

/* 3. Audio Scrubber (3px resting -> 4px hover + 12px circular thumb) */
.audio-scrubber-wrap {
  position: relative;
  height: 16px;
  display: flex;
  align-items: center;
}
.audio-scrubber-track {
  height: 3px;
  width: 100%;
  border-radius: 999px;
  transition: height 120ms ease;
}
.audio-scrubber-wrap:hover .audio-scrubber-track {
  height: 4px;
}
.audio-scrubber-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: var(--accent);
  cursor: pointer;
}

/* 4. Real Tactile Sliding Switch (Gate G14 — Zero transition: all!) */
.cms-switch,
.ui-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 40px;
  height: 22px;
  padding: 2px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: #CBD5E1;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease;
}
.cms-switch::after,
.ui-switch::after {
  content: "";
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #FFFFFF;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.2);
  transform: translateX(0);
  transition: transform 160ms ease;
}
.cms-switch[aria-checked="true"],
.ui-switch[aria-checked="true"] {
  background: var(--accent, #2563EB);
  border-color: var(--accent, #2563EB);
}
.cms-switch[aria-checked="true"]::after,
.ui-switch[aria-checked="true"]::after {
  transform: translateX(18px);
}
```

---

## 2. Kiến Trúc Inline SEO Slug — Zero Popup Modal

> Tham chiếu: `ACQ-20261126-005` & Gate `G13`, khắc phục triệt để `ERR-20261126-009`.

**Nguyên tắc bất di bất dịch:** Mọi thực thể nội dung chính (Truyện, Sản phẩm, Bài viết, Khóa học, Game, Danh mục) **TUYỆT ĐỐI KHÔNG** mở bằng popup modal đè màn hình. Mở bằng popup làm chết SEO index, mất nút Back trình duyệt, không chia sẻ được link trực tiếp và phá vỡ trải nghiệm trên Mobile.

### 2.1 Cây URL Chuẩn SEO (Clean Semantic Slug Routes)

| Thực thể | URL Route chuẩn | Hành vi Frontend + Backend |
|---|---|---|
| Trang chủ | `/` | Khám phá catalog, phân trang, tìm kiếm, bộ lọc. |
| Chi tiết thực thể chính | `/novel/:slug` *(hoặc `/product/:slug`, `/article/:slug`)* | Mở **inline page view (`#view-story-detail`)** với breadcrumb, ảnh bìa `3:4`, mô tả, tag pills, danh sách chương, đánh giá & bình luận. |
| Nội dung con / Chương | `/novel/:slug/chapter-:n` | Mở thẳng trình đọc/nghe tại chương `n`, đồng bộ URL qua `history.pushState`. |
| Trang danh mục | `/category/:slug` | Lọc inline toàn bộ thực thể thuộc danh mục + thẻ `canonical` riêng. |
| SEO Discovery | `/sitemap.xml` & `/robots.txt` | Sinh động từ toàn bộ catalog trong Store (bao gồm mọi `/novel/:slug` và `/category/:slug`). |

### 2.2 Server-Side HTML Meta Injection (Không Cần SSR Framework Cồng Kềnh)

Khi Backend Node/TS nhận `GET /novel/:slug` (hoặc `/novel/:slug/chapter-:n`, `/category/:slug`):
1. Tra cứu thực thể qua `O(1)` Map `storyBySlug.get(slug)` (fallback `getStoryByIdOrSlug(param)`).
2. Đọc template `apps/web/index.html` (đã cache RAM) và **inject động trước khi trả HTTP `200 text/html`**:
   - `<title>${escapeHtml(story.title)} — NextAI Novel</title>`
   - `<meta name="description" content="${escapeHtml(summary)}">`
   - `<link rel="canonical" href="${origin}/novel/${story.slug}">`
   - Open Graph & Twitter Card (`og:title`, `og:description`, `og:image`, `og:type="book"`, `og:url`)
   - `<script type="application/ld+json">` chứa Schema.org **`@type: "Book"`** (hoặc `Product`/`Article`) với `name`, `author`, `genre`, `image`, `url`, `aggregateRating`.
3. Frontend (`apps/web/app.js`) điều hướng bằng **`history.pushState`** khi bấm card/breadcrumb/chương và lắng nghe **`window.addEventListener("popstate", ...)`** để Back/Forward trình duyệt hoạt động tức thì không reload trắng trang.
4. Khi refresh trình duyệt (F5) tại `/novel/<slug>`, cả SEO bot (Googlebot/curl) lẫn trình duyệt thật đều nhận đúng metadata + mở thẳng `view-story-detail`!

---

## 3. Chuẩn CMS Full-Workspace & Studio Soạn Thảo Rộng Rãi

> Tham chiếu: `ACQ-20261126-006`, `Docs/Contracts/CMS_MINIMUM_STANDARD.md` & Gates `G04`, `G11`, `G14`.

### 3.1 Kỷ Luật Hình Học & Thị Giác CMS
- **Light-First sắc nét:** nền `#F8FAFC`, sidebar trắng `#FFFFFF` (`248px`), viền `#E2E8F0`, chữ `#0F172A`, `tabular-nums` cho mọi con số.
- **Sidebar căn trái tuyệt đối (`G11`):**
  - `.nav-item { display: flex; align-items: center; justify-content: flex-start; text-align: left; }`
  - **CẤM TUYỆT ĐỐI** `justify-content: space-between` trên `.nav-item` (lỗi đẩy chữ dạt phải `ERR-20261125-007`). Badge đếm số dùng `margin-left: auto`.
  - **0 icon trang trí rác (`data-ico=`)** trong `<nav class="sidebar-nav">` và các nút hành động bảng.
- **Tactile Switches khắp mọi nơi (`G14`):** Mọi trạng thái bật/tắt (Featured, Banner, Free, Published, Paywall Lock, Active, Feature Flags) đều dùng `.cms-switch` chuẩn `role="switch"` + `aria-checked="true|false"` trượt thật bằng `translateX`.

### 3.2 Full Taxonomy CRUD (3 Lớp Độc Lập — Gate `G14`)
Không chỉ làm mỗi Categories — mọi hệ thống nội dung/SaaS đều cần tab quản trị Taxonomy đa lớp (`#taxonomySubTabs`):
1. **Categories CRUD** (`/api/v1/admin/categories`): Tên, slug, mô tả, thứ tự hiển thị, bật/tắt Active, số lượng nội dung.
2. **Story Types / Content Types CRUD** (`/api/v1/admin/story-types`): Ví dụ *Long Novel*, *Short Drama*, *Audio Original*, *Interactive* — tạo/sửa/bật-tắt/xóa thật, cập nhật ngay vào dropdown form tạo truyện.
3. **Tags CRUD** (`/api/v1/admin/tags`): Tạo/sửa/xóa tag + kiểm soát slug/màu sắc, gắn hàng loạt lên thực thể, tự động hiển thị bằng `.tag-chip` `inline-flex` trên Web App.

### 3.3 Full-Width Spacious Inline Chapter & Audio Studio (`#chapterStudioCard`)
**Cấm nhồi trình soạn thảo nội dung dài vào side-drawer chật hẹp `520px` (`ERR-20261126-009`)!**
Thay vào đó, xây dựng **Full-Width Inline Writing & Audio Studio (`#chapterStudioCard`)**:
- Chiếm toàn chiều rộng workspace chính của CMS (`width: 100%`).
- Vùng soạn thảo chữ rộng rãi **`min-height >= 380px`** với đếm từ/ký tự tức thì và **Split Preview** xem trực tiếp giao diện đọc như người dùng cuối.
- Thanh cài đặt Paywall (công tắc trượt `role="switch"` Lock/Unlock + ô giá Coin + số thứ tự chương).
- **Audio & Streaming Panel gắn liền trong Studio:**
  - Nhập **Direct Audio URL** (`#chAudioUrlInput`) hoặc upload file trực tiếp lên Cloudflare R2 / Local Mirror.
  - Nút **Transcode sang HLS `.m3u8`** (`/api/v1/admin/audio/transcode-hls`) + tự lưu `audioUrl` & `hlsUrl` vào bản ghi chương.
  - **Trình nghe thử ngay tại chỗ (`#chAudioPreviewPlayer`)** giúp biên tập viên kiểm tra âm thanh trước khi xuất bản.

---

## 4. High-Scale 1.000+ Catalog Engine & Delta Persistence `< 8ms`

> Tham chiếu: `ACQ-20261126-007`.

Khi dữ liệu tăng từ 20 bản ghi mẫu lên **1.000+ thực thể / hàng chục nghìn chương**, các cách code ngây thơ (`Array.find()` lặp trong vòng lặp + `fs.writeFileSync` dump toàn bộ 15MB JSON mỗi khi có 1 lượt đọc) sẽ làm nghẽn CPU & I/O ngay lập tức.

### 4.1 Kiến Trúc Lưu Trữ & Tra Cứu O(1)
1. **Tách Static Seed & Runtime Delta:**
   - Dữ liệu nền quy mô lớn (1.000+ truyện, danh mục, chương seed) được nạp 1 lần lúc khởi động từ file seed tĩnh (`seed-catalog.json` hoặc generator có xác định).
   - File trạng thái ghi đĩa (`state-delta.json` / WAL / SQLite) **chỉ lưu phần biến đổi (Delta):** bản ghi mới tạo, bản ghi đã sửa, ID đã xóa, giao dịch user, lượt đọc, bình luận, cấu hình R2/Ads.
2. **Chỉ mục Hash Map `O(1)` trên RAM:**
   - Duy trì đồng bộ 3 chỉ mục: `storyById: Map<string, Story>`, `storyBySlug: Map<string, Story>`, `storiesByCategory: Map<string, Story[]>`.
   - Mọi request `GET /novel/:slug` hoặc `GET /api/v1/stories/:idOrSlug` trả về trong **`< 1ms`** bất kể catalog có 1.000 hay 50.000 bản ghi.
3. **Delta-Only `persist()` `< 8ms` & Atomic Write:**
   - Ghi file tạm `.tmp` rồi `fs.renameSync` (atomic swap) để không bao giờ corrupt file JSON khi tắt đột ngột.
   - Kích thước delta nhỏ giúp thời gian `persist()` duy trì dưới **`8ms`** (thay vì 300ms–1.200ms khi serialize toàn bộ catalog).
4. **Zero-Copy Static/CDN Serving & Pagination Bắt Buộc:**
   - Ảnh bìa & audio stream qua `fs.createReadStream` (streaming zero-copy) kèm header `Cache-Control` & `ETag`.
   - Mọi endpoint danh sách cho Web, CMS và Android **BẮT BUỘC phân trang (`page`, `pageSize`, `total`, `totalPages`)** và lọc phía server — tuyệt đối không đổ mảng 1.000+ phần tử vào 1 DOM list không phân trang.

---

## 5. Hạ Tầng Cloudflare R2 (AWS4-HMAC-SHA256) + Pure-Node RFC 8216 HLS `.m3u8`

> Tham chiếu: `ACQ-20261126-008` & Gate `G12`.

Để phát Audio/Media mượt như ứng dụng thương mại mà vẫn **chạy được 100% offline/local khi chưa điền Cloudflare secret**, áp dụng mô hình **Dual-Mode R2 + Pure-Node HLS**:

### 5.1 Cloudflare R2 S3-Compatible Client (`Backend/src/r2.ts`)
- Triển khai **AWS Signature V4 (`AWS4-HMAC-SHA256`)** thuần Node.js `node:crypto` (0 dependency nặng): hỗ trợ `PUT`, `GET`, `HEAD`, `DELETE`, `ListObjectsV2` và tạo Presigned URL.
- **Local R2 Edge Mirror Fallback:** Khi chưa cấu hình `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`, tự động chuyển sang thư mục Local Mirror (mô phỏng đầy đủ bucket/key/ETag/metadata/sync state). Khi Admin nhập credentials thật trong CMS (`#r2StoragePanel`) và bấm **Test Connection** → **Sync to R2**, toàn bộ file được đẩy thẳng lên Cloudflare R2 mà không đổi 1 dòng code gọi API.

### 5.2 Pure-Node RFC 8216 HLS Engine (`Backend/src/hls.ts`)
- Tách nguồn audio thành các phân đoạn có độ dài chuẩn và sinh playlist chuẩn **RFC 8216**:
  - Header: `#EXTM3U`, `#EXT-X-VERSION:3`, `#EXT-X-TARGETDURATION:...`, `#EXT-X-MEDIA-SEQUENCE:0`
  - Segment entries: `#EXTINF:<duration>,` + đường dẫn segment
  - Footer: `#EXT-X-ENDLIST`
- **Streaming HTTP chuẩn (`Backend/src/routes.ts`):**
  - Playlist `.m3u8`: HTTP `200`, `Content-Type: application/vnd.apple.mpegurl`, `Cache-Control: public, max-age=60`.
  - Segment & direct audio: Hỗ trợ đầy đủ **`Accept-Ranges: bytes`** và trả HTTP **`206 Partial Content`** kèm `Content-Range: bytes start-end/total` khi client tua (`Range: bytes=...`).

### 5.3 Client Playback Đa Nền Tảng
- **Web App:** Parser `.m3u8` (`#EXTINF` / `master.m3u8`) + Web Audio API / `<audio>` hỗ trợ nối đoạn không khựng (gapless), đầy đủ 6 nút transport (`audioPlayPauseBtn`, `audioRewBtn`, `audioFwdBtn`, `audioPrevBtn`, `audioNextBtn`, `audioMuteBtn`) + 3 điều khiển tiến độ (`audioSeekRange`, `audioBufferBar`, `audioLoadStatus`).
- **Android (Kotlin Compose):** Dual Engine — ưu tiên phát stream thật bằng `MediaPlayer` / `ExoPlayer` qua `hlsUrl`/`audioUrl`, tự động fallback sang Android `TextToSpeech (TTS)` khi chương chưa có file audio, luôn đồng bộ trạng thái Play/Pause/Seek và giải phóng tài nguyên đúng lifecycle.

---

## 6. Cẩm Nang Chống Lỗi Hạ Tầng Windows & Android

> Tham chiếu: `ERR-20261125-005` & `ERR-20261125-006`.

### 6.1 Windows Dual-Bind Port Scanner (`0.0.0.0` + `127.0.0.1`) & Bẫy Daemon Ẩn (`ERR-20261125-005`)
- **Sự cố thực tế:** Trên Windows, một tiến trình bind `0.0.0.0:3002` (hoặc IPv6 `::`) nhưng bộ quét cổng chỉ thử bind `127.0.0.1:3002` (hoặc ngược lại) vẫn có thể trả kết quả sai dẫn tới đụng cổng khi khởi chạy, hoặc gặp **stale elevated daemon** (tiến trình Node cũ chạy quyền Admin còn chiếm cổng khiến request từ trình duyệt bắn nhầm vào server cũ không có route mới!).
- **Giải pháp chuẩn:**
  1. Dò cổng trong dải `3002..10000` (tránh `<1024` và tránh `:3001` của `ao` daemon) bằng cách kiểm tra **CẢ HAI** `0.0.0.0` VÀ `127.0.0.1` với `exclusive: true` trước khi cấp phát.
  2. Mọi script test/verify phải kiểm tra endpoint `/api/v1/health` có chứa `version`/`buildId`/`pid` thực tế để phát hiện ngay nếu đang gọi nhầm vào stale daemon cũ.

### 6.2 Bộ 3 Cái Bẫy Android & PowerShell (`ERR-20261125-006`)
1. **Gson Null-Safety Crash với Kotlin Non-Null Defaults:**
   - *Nguyên nhân:* Gson dùng Java Reflection khởi tạo object bỏ qua constructor Kotlin, nên trường khai báo `val coverAsset: String = ""` vẫn bị set thành **`null`** nếu API JSON thiếu key → `NullPointerException` nổ thẳng trên thiết bị thật!
   - *Chuẩn phòng chống:* Mọi DTO parse bằng Gson **BẮT BUỘC** khai báo nullable (`val coverAsset: String? = null`) rồi map sang Domain Model sạch bằng `dto.coverAsset.orEmpty()` trước khi đưa lên Compose UI.
2. **Thiếu Dependency `material-icons-extended`:**
   - *Nguyên nhân:* Dùng `Icons.Rounded.AutoStories`, `Icons.Rounded.Headphones`, `Icons.Rounded.Bookmark` nhưng `build.gradle.kts` chỉ có `material-icons-core` → lỗi compile hoặc phải thay icon xấu.
   - *Chuẩn phòng chống:* Khai báo sẵn `implementation("androidx.compose.material:material-icons-extended")` ngay khi dựng skeleton Compose.
3. **PowerShell `>` Phá Hỏng File PNG Chụp Màn Hình ADB (`UTF-16LE` Corruption):**
   - *Nguyên nhân:* Chạy `adb exec-out screencap -p > screen.png` trong PowerShell sẽ convert binary stdout qua encoding **UTF-16LE + CRLF**, làm file PNG hỏng 100% không mở được!
   - *Chuẩn phòng chống:* **TUYỆT ĐỐI KHÔNG** dùng PowerShell `>` cho dữ liệu nhị phân. Luôn chụp rồi kéo file nhị phân nguyên vẹn bằng 2 bước:
     ```powershell
     adb shell screencap -p /sdcard/screen.png
     adb pull /sdcard/screen.png .\artifacts\screen.png
     adb shell rm /sdcard/screen.png
     ```

---

## 7. Giao Thức Nghiệm Thu Chạy Thật — Test Thật 14 Cổng (`G01..G14`) & Runtime Geometry

> Tham chiếu: `ACQ-20261126-009`, `PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md` & `scripts/1company-orchestrate.mjs`.

**Luật thép:** Không bao giờ tin chỉ riêng regex tĩnh! Mọi sản phẩm chỉ được duyệt `VERIFIED_AND_ACCEPTED` khi vượt qua **ĐỒNG THỜI**:
1. **14/14 Hard Gates tự động** (`node scripts/1company-orchestrate.mjs audit-gates <targetDir>` → exit `0`).
2. **Playwright Runtime Geometry + Real-Click E2E** (đo tọa độ pixel thực tế + bấm thật từng nút/switch/CRUD).
3. **Visual Screenshot Inspection bằng mắt** (mở xem trực tiếp file PNG bằng `read_file`).

### 7.1 Bảng 14 Cổng Kiểm Định Bắt Buộc (`G01..G14`)

| Gate | Tên Cổng | Trọng Tâm Kiểm Định |
|---|---|---|
| **G01** | Multi-Agent Execution Proof | Đủ 5 báo cáo trạm độc lập trong `AGENT-BAO-CAO/` (chống Single-Agent Collapse). |
| **G02** | Source Parity & Market Benchmark | >= 3 đối thủ thật, >= 5 Must-Match, >= 3 Differentiators, `source_parity_score >= 90%`. |
| **G03** | Anti-AI-Slop & Light-First Design | Light-First mặc định, 0 emoji thay icon, 0 `transition: all` trong `styles.css` & `cms.css`, có `DESIGN_SYSTEM.md`. |
| **G04** | 10-Module Production CMS Contract | Đủ 10/10 phân hệ `M01..M10` nối API thật. |
| **G05** | Playwright E2E & Banana AI Artwork | Có `e2e-playwright.mjs`, >= 12 ảnh raster thật (`naturalWidth > 0`), 0 SVG placeholder trong seed. |
| **G06** | Backend Build & Dual-Bind Port Scanner | `Backend/dist/server.js` built sạch + dò cổng kép `0.0.0.0` & `127.0.0.1`. |
| **G07** | Android APK & Startup ANR Guard | APK `> 1MB`, khởi tạo MobileAds trên `Dispatchers.IO`, 0 crash logcat. |
| **G08** | Brand Cleanliness & AdMob Test Lock | 0 brand cũ sót, 0 Live AdMob ID (chỉ khóa test `3940256099942544`). |
| **G09** | Zero-Stub Production Backend | 0 `TODO`/`FIXME`/`PLACEHOLDER_RESPONSE` trong `Backend/src/routes.ts`. |
| **G10** | Governance & Adversary Ledgers | Đủ `PROJECT_ERROR.md`, `UPDATETODOS.md`, `LEDGER_DOI_KHANG.json` + `verify.mjs` PASS. |
| **G11** | CMS Left-Aligned Clean UI & Deep Analytics | `.nav-item` căn trái (0 `space-between`), 0 `data-ico=` trong sidebar, đủ 5 chiều `funnel`/`genreBreakdown`/`platformBreakdown`/`retention`/`audioAnalytics`. |
| **G12** | HLS `.m3u8`, Cloudflare R2 & Audio Player UX | `hls.ts` (`#EXTM3U`/`#EXT-X-ENDLIST`), `r2.ts` (`AWS4-HMAC-SHA256` + Local Mirror), `application/vnd.apple.mpegurl`, HTTP `206` `Accept-Ranges`, đủ 6 nút transport + 3 progress + `r2StoragePanel`. |
| **G13** | Inline SEO Slug, Zero-Popup Detail & Hashtag Containment | `/novel/`, `/sitemap.xml`, `/robots.txt`, `application/ld+json`, `rel="canonical"`, `storyBySlug`/`getStoryByIdOrSlug`, `view-story-detail`, `history.pushState('/novel/...')`, `.tag-chip { display: inline-flex }`. |
| **G14** | Full CMS CRUD, Spacious Chapter Studio & Sliding Switches | `/api/v1/admin/story-types` & `/api/v1/admin/tags` CRUD, chapter `audioUrl`/`hlsUrl`, `#chapterStudioCard` (spacious inline), `#chAudioUrlInput` + `#chAudioPreviewPlayer`, `#taxonomySubTabs`, `.cms-switch` (`role="switch"`), CSS `[aria-checked="true"]` + `translateX`. |

### 7.2 Bộ Assertion Hình Học & Click Thật Bằng Playwright (Copy-Paste Vào `e2e-playwright.mjs`)

```js
// 1. Sidebar CMS căn trái tuyệt đối (G11)
for (const item of await page.locator(".sidebar-nav .nav-item").all()) {
  const itemRect = await item.boundingBox();
  const labelRect = await item.locator("span, .nav-label").first().boundingBox();
  if (itemRect && labelRect) {
    assert(labelRect.x - itemRect.x <= 24, `Sidebar label pushed right: ${labelRect.x - itemRect.x}px`);
  }
}

// 2. Hashtag containment — chữ nằm gọn trong khung pill (G13)
const tagOverflow = await page.evaluate(() => {
  return [...document.querySelectorAll(".tag-chip")].filter((el) => {
    const cs = getComputedStyle(el);
    return cs.display !== "inline-flex" || el.scrollWidth > el.clientWidth + 2;
  }).length;
});
assert(tagOverflow === 0, `Found ${tagOverflow} misaligned/overflowing .tag-chip elements`);

// 3. Hairline progress bar <= 3px & Mobile 390px zero right-edge clipping (ACQ-20261126-004)
await page.setViewportSize({ width: 390, height: 844 });
const clippedControls = await page.evaluate(() => {
  return [...document.querySelectorAll("header button, header a, .topbar button, .topbar a")]
    .filter((el) => el.offsetParent !== null)
    .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length;
});
assert(clippedControls === 0, `Mobile 390px header clips ${clippedControls} control(s) beyond right edge`);

// 4. Inline SEO Slug navigation (NO popup modal! — G13)
await page.locator(".story-card").first().click();
assert(page.url().includes("/novel/"), `Expected /novel/<slug> URL, got ${page.url()}`);
await page.locator("#view-story-detail").waitFor({ state: "visible" });

// 5. Real sliding switch click flips aria-checked & persists (G14)
const sw = page.locator('.cms-switch[role="switch"]').first();
const before = await sw.getAttribute("aria-checked");
await sw.click();
const after = await sw.getAttribute("aria-checked");
assert(before !== after, `Switch aria-checked did not flip on real click (${before} -> ${after})`);

// 6. Spacious Inline Chapter Studio dimensions (G14)
const studioBox = await page.locator("#chapterStudioCard textarea").boundingBox();
assert(studioBox && studioBox.width >= 600 && studioBox.height >= 360, `Chapter editor cramped: ${JSON.stringify(studioBox)}`);
```

---

## 8. V2.8.0 — Chuẩn Mobile Responsive Tuyệt Đối, Tinh Chỉnh Native Android & Payment Wall Chuyển Đổi Cao

> Tham chiếu: `ERR-20261126-010` & `ACQ-20261126-010`. Áp dụng bắt buộc ngay từ **Ngày 1** trên mọi dự án Web + Android mới để không bao giờ tái diễn lỗi vỡ bố cục `390px`, thô cứng Material 3 mặc định hay đứt mạch thanh toán tại paywall.

### 8.1 Chuẩn Web Mobile Responsive Tuyệt Đối (`390px`) Trên Mọi Primary View

Kiểm tra tràn ngang mỗi header trang chủ là **chưa đủ** (`ERR-20261126-010`). Ở breakpoint Mobile (`@media (max-width: 640px)` và viewport chuẩn `390×844`), **MỌI** màn hình chính (`Discover`, `Rankings`, `Story Detail`, `Reader`, `Paywall -> Payment Wall`) phải thỏa mãn 4 luật cứng:

| Vùng giao diện | Lỗi thực tế từng gặp (`ERR-20261126-010`) | Luật bắt buộc từ Ngày 1 |
|---|---|---|
| **Reader Topbar (`390px`)** | Quá nhiều nút cạnh nhau bóp tiêu đề truyện/chương thành `V.. / C...` | Thu gọn nút phụ vào bottom/overflow dock; giữ `min-width: 0; flex: 1;` cho cụm tiêu đề với chiều rộng đọc được thực tế (`titleRect.width >= 140px`). |
| **Reader Prose (`.para-block`)** | Giữ desktop 2-col comment gutter đẩy toàn bộ đoạn văn lệch sang trái | Chuyển sang **1 cột đơn đối xứng** (`grid-template-columns: 1fr`), khóa lề ngang cân đối (`|leftMargin - rightMargin| <= 6px`); nút comment đoạn đặt dạng inline trigger gọn nhẹ cuối đoạn. |
| **Rankings List (`.rank-row`)** | Giữ grid 4 cột trên `390px` bóp cột nội dung thành dải chữ dọc siêu hẹp | Chuyển về bố cục card ngang tối ưu (Rank badge + Cover `3:4` bên trái; Title + Author + Metrics xếp chồng bên phải) bảo đảm cột nội dung chính đạt **`colWidth >= 180px`**. |
| **Chips / Filter / Action Buttons** | Nút 1 từ bị ép hẹp gãy dòng thành 2 dòng méo mó | Bắt buộc `white-space: nowrap; flex-shrink: 0;` trong strip `overflow-x: auto` hoặc `flex-wrap: wrap` rộng rãi, bảo đảm chiều cao chip **`chipHeight <= 36px`**. |

```css
/* Mẫu CSS Mobile 390px chuẩn V2.8.0 (Copy-Paste Ready) */
@media (max-width: 640px) {
  /* 1. Reader prose đối xứng tuyệt đối — xóa 2-col comment gutter */
  .para-block {
    display: block;
    grid-template-columns: 1fr;
    padding-inline: 0;
  }
  .reader-sheet,
  .reader-body {
    padding-inline: 18px;
    margin-inline: auto;
  }

  /* 2. Rankings row không bao giờ ép 4 cột bóp dọc */
  .rank-row {
    display: grid;
    grid-template-columns: 28px 56px minmax(180px, 1fr);
    align-items: start;
    gap: 12px;
  }
  .rank-row .rank-metrics {
    grid-column: 3;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 4px;
  }

  /* 3. Chip & nút ngắn cấm gãy đơn từ */
  .chip,
  .filter-chip,
  .pill-btn {
    white-space: nowrap;
    flex-shrink: 0;
    max-height: 36px;
  }
}
```

### 8.2 Tinh Chỉnh Native Android Compose (Chống Thô Material 3 & Cắt Chữ)

1. **Thay Thế M3 `LinearProgressIndicator` & `Slider` Bằng Custom `Canvas` Hairline Bars:**
   - Material 3 (1.3+) mặc định vẽ track dày kèm chấm dừng (stop-dot) cuối thanh gây cảm giác thô cứng trong trình đọc và trình nghe.
   - **Quy tắc bắt buộc:**
     - **Reading Progress Bar:** vẽ bằng `Canvas` cao đúng **`2.dp`** (`Modifier.fillMaxWidth().height(2.dp)`), không stop-dot, màu track trung tính nhạt + fill màu accent sắc nét.
     - **Audio Scrubber:** vẽ bằng `Canvas` với track mảnh **`3.dp`**, lớp buffer riêng và circular thumb `12.dp` điều khiển kéo/chạm qua `Modifier.pointerInput`, không dùng `Slider` M3 thô kệch.
2. **Chống Gãy Chữ Đơn Từ Trên Chip (`"Of\nf"`):**
   - Mọi chip ngắn (Sleep Timer `Off / 15m / 30m`, Speed `1.0x`, Filter Tab) bắt buộc dùng `LazyRow` hoặc `FlowRow` (không ép `Modifier.weight(1f)` trong `Row` hẹp) và đặt:
     ```kotlin
     Text(
       text = label,
       maxLines = 1,
       softWrap = false,
       overflow = TextOverflow.Ellipsis
     )
     ```
3. **Chống Cắt Chữ Thương Hiệu Trên Topbar (`"NextA..."`):**
   - Dành đủ không gian cho tiêu đề thương hiệu trên màn hình phổ thông `360dp–412dp` (Samsung A50 / Pixel): giới hạn tối đa 2 icon hành động gọn bên phải topbar, các tiện ích phụ dời vào sheet/menu, tuyệt đối không để thương hiệu bị cắt thành `"NextA..."`.

### 8.3 Frictionless In-Reader Coin Payment Wall & Retention Loop Standard (`ACQ-20261126-010`)

Mọi nền tảng nội dung trả phí theo chương (Web + Android) triển khai khép kín mô hình chuyển đổi không ma sát kết hợp vòng lặp giữ chân 4 trụ cột:

1. **Luồng `HTTP 402 INSUFFICIENT_COINS` → In-Reader Payment Wall → Auto-Unlock:**
   - **Backend:** Khi người dùng mở khóa chương nhưng ví không đủ Coin, trả đúng **`HTTP 402 Payment Required`** với payload:
     ```json
     {
       "error": "INSUFFICIENT_COINS",
       "storyId": "st_001",
       "chapterId": "ch_012",
       "requiredCoins": 20,
       "currentCoins": 5,
       "shortfall": 15
     }
     ```
   - **Client (Web & Android):**
     1. Giữ nguyên màn hình Reader và lưu `pendingUnlockChapter = { storyId, chapterId }`.
     2. Mở ngay **In-Reader Recharge Sheet (Payment Wall)** ngay đè nhẹ tại chỗ với:
        - Thông báo trực diện số Coin còn thiếu (`Cần 20 • Hiện có 5 • Thiếu 15 Coin`).
        - **4 Coin Packs** rõ bậc giá trị (Starter, Popular/Best Value badge, Bulk, Super/Whale kèm % bonus).
        - **VIP Alternative Card** (mở khóa không giới hạn / ưu đãi giảm giá chương + tắt quảng cáo).
     3. Ngay khi người dùng mua Coin Pack hoặc kích hoạt VIP thành công → **tự động gọi lại unlock (`Auto-Unlock`)** cho `pendingUnlockChapter`, đóng sheet và render nội dung chương tức thì không cần bấm thêm bước nào!
2. **4 Trụ Cột Retention Loop Chuẩn Thương Mại:**
   - **Author Profile & Follow:** Hồ sơ tác giả riêng (bio, tác phẩm, số follower) + nút Follow/Unfollow persist thật qua Backend.
   - **End-of-Chapter Author Gifting:** Thẻ tặng quà tác giả bằng Coin ngay cuối chương (nhiều mức quà, ghi nhận giao dịch & bảng fan ủng hộ) tạo sink Coin tự nhiên.
   - **Reading Time Milestones:** Bộ đếm thời gian đọc tích lũy hằng ngày (`5m / 15m / 30m / 60m`) kèm nút **Claim** nhận Bonus Coins kéo dài thời lượng phiên và tỷ lệ quay lại D1/D7.
   - **4-Tab Library:** Tủ sách tách rõ 4 tab chuyên biệt (*Reading / History*, *Bookmarks / Saved*, *Unlocked / Purchased*, *Following / Updates*) giúp quay lại mạch đọc chỉ với 1 chạm.

### 8.4 Playwright Multi-View Mobile `390px` & Payment Wall Assertions (Copy-Paste Vào `e2e-playwright.mjs`)

```js
// Kiểm định đa màn hình Mobile 390x844 (ERR-20261126-010 & ACQ-20261126-010)
await page.setViewportSize({ width: 390, height: 844 });

// 1. Discover & Rankings: không có cột nội dung bị bóp < 180px & 0 chip vỡ 2 dòng (> 36px)
for (const viewName of ["Discover", "Rankings", "Story Detail", "Reader"]) {
  // Navigate to each view...
  const wrappedChips = await page.evaluate(() =>
    [...document.querySelectorAll(".chip, .filter-chip, .pill-btn, .tag-chip")]
      .filter((el) => el.offsetParent !== null)
      .filter((el) => el.getBoundingClientRect().height > 36).length
  );
  assert(wrappedChips === 0, `[${viewName}] Found ${wrappedChips} wrapped chip(s) with height > 36px`);
}

// 2. Rankings .rank-row primary info column >= 180px
const minRankCol = await page.evaluate(() => {
  const cols = [...document.querySelectorAll(".rank-row .rank-info, .rank-row .rank-meta")]
    .filter((el) => el.offsetParent !== null)
    .map((el) => el.getBoundingClientRect().width);
  return cols.length ? Math.min(...cols) : 999;
});
assert(minRankCol >= 180, `Rankings column squeezed below 180px: ${minRankCol}px`);

// 3. Reader Mobile 390px: tiêu đề không bị bóp thành "V.. / C..." & lề .para-block đối xứng
const readerMetrics = await page.evaluate(() => {
  const title = document.querySelector(".reader-topbar-title, #readerStoryTitle");
  const para = document.querySelector(".para-block p, .reader-body p");
  const tRect = title ? title.getBoundingClientRect() : null;
  const pRect = para ? para.getBoundingClientRect() : null;
  return {
    titleWidth: tRect ? tRect.width : 0,
    leftMargin: pRect ? pRect.left : 0,
    rightMargin: pRect ? window.innerWidth - pRect.right : 0,
  };
});
assert(readerMetrics.titleWidth >= 140, `Reader title squashed on 390px: ${readerMetrics.titleWidth}px`);
assert(
  Math.abs(readerMetrics.leftMargin - readerMetrics.rightMargin) <= 6,
  `Reader prose asymmetric margins: left=${readerMetrics.leftMargin}px right=${readerMetrics.rightMargin}px`
);

// 4. Paywall -> Payment Wall (HTTP 402 INSUFFICIENT_COINS) -> 4 Coin Packs + VIP -> Auto-Unlock
// Khi số dư < giá chương, bấm mở khóa phải mở In-Reader Recharge Sheet & tự mở khóa sau mua:
const packCount = await page.locator(".payment-wall-sheet .coin-pack-card").count();
assert(packCount >= 4, `Expected >= 4 coin packs in Payment Wall, got ${packCount}`);
await page.locator(".payment-wall-sheet .vip-alternative-card").waitFor({ state: "visible" });
await page.locator(".payment-wall-sheet .coin-pack-card").first().click();
await page.locator(".reader-chapter-content, .para-block").first().waitFor({ state: "visible" });
```

---

## 9. V2.9.0 — Free-User Monetization, Clean Click/Opaque Surface Craft, Sheen CTAs, Legal & Smart Rating

> Tham chiếu: `ERR-20261127-011` & `ACQ-20261127-011`. Bộ chuẩn sản xuất bắt buộc từ **Ngày 1** cho mọi dự án Web + Android Consumer nhằm loại sạch khuyết tật thị giác Compose, triệt tiêu ANR Main-Thread, tối đa hóa doanh thu từ 95%+ free-user và khóa sẵn tuân thủ pháp lý + bảo vệ rating cửa hàng ứng dụng.

### 9.1 Kỷ Luật Compose UI Craft & Chống ANR Main-Thread (`ERR-20261127-011`)

| Hạng mục kỹ thuật | Bẫy thực tế từng gặp (CẤM) | Chuẩn Production V2.9.0 (BẮT BUỘC) |
|---|---|---|
| **Elevated `Surface` (Payment Wall / Cards)** | `Surface(color = Accent.copy(alpha = 0.08f), shadowElevation = 2.dp)` làm bóng RenderNode hắt xuyên qua nền bán trong suốt tạo hình chữ nhật xám đục xấu xí | Mọi `Surface` có `shadowElevation > 0.dp` **PHẢI dùng màu đục 100% (`alpha == 1f`, ví dụ `Color(0xFFFFF5F2)`)**. Nếu muốn tint bán trong suốt, khóa **`shadowElevation = 0.dp`** và dùng `BorderStroke`. |
| **Clickable Story Cards & Covers** | `.clickable { onClick() }` đặt thô không có `indication = null` hoặc đặt trước `.clip(shape)` tạo ô vuông xám đè tràn góc bo | Bắt buộc **`.clip(RoundedCornerShape(12.dp))` trước `.clickable(...)`**, hoặc dùng `clickable(interactionSource = remember { MutableInteractionSource() }, indication = null)` kết hợp feedback nhấn gọn sạch. |
| **Action Buttons có Icon + Thưởng** | Chiều cao cứng (`height(34.dp)`) nhồi emoji + copy dài (`"✏ Write Review (+5 Coins)"`) gây cắt chữ dọc và đè icon | Dùng **`heightIn(min = 44.dp)`**, **Vector Icon chuẩn** (`Icons.Rounded.RateReview`, 0 emoji), nhãn gọn (`"Write Review"`) + pill thưởng tách riêng (`"+5"`), kèm `maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis`. |
| **Cover Decoding & JSON Seed I/O** | Gọi `BitmapFactory.decodeStream(...)` hoặc `loadSeedBundle()` đồng bộ trên UI thread gây khựng cuộn và rủi ro ANR `> 5s` | 100% decode ảnh (`inSampleSize` + LRU cache) và parse JSON seed chạy trên **`Dispatchers.IO`** qua `produceState` / `LaunchedEffect` + `withContext(Dispatchers.IO)`. |

```kotlin
// 1. Opaque Elevated Selected Payment Card (ZERO muddy grey inner rectangle!)
Surface(
    shape = RoundedCornerShape(14.dp),
    color = if (isSelected) Color(0xFFFFF5F2) else Color.White, // alpha == 1f ALWAYS with shadowElevation > 0.dp
    border = BorderStroke(
        width = if (isSelected) 1.5.dp else 1.dp,
        color = if (isSelected) EditorialCrimson else DividerHairline
    ),
    shadowElevation = if (isSelected) 2.dp else 0.dp,
    modifier = Modifier
        .fillMaxWidth()
        .clip(RoundedCornerShape(14.dp))
        .clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onSelect
        )
) { /* pack content */ }

// 2. Adaptive Review CTA (ZERO emoji, ZERO fixed-height truncation!)
OutlinedButton(
    onClick = onOpenReview,
    modifier = Modifier.heightIn(min = 44.dp),
    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp)
) {
    Icon(Icons.Rounded.RateReview, contentDescription = null, modifier = Modifier.size(16.dp))
    Spacer(Modifier.width(6.dp))
    Text("Write Review", maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
    if (!hasClaimedReviewReward) {
        Spacer(Modifier.width(6.dp))
        Surface(color = WarmAmberSoft, shape = RoundedCornerShape(999.dp)) {
            Text("+5", modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp), maxLines = 1, softWrap = false)
        }
    }
}

// 3. ANR-Zero Async Cover Decode & Seed Loading on Dispatchers.IO
@Composable
fun rememberAsyncAssetCover(context: Context, assetPath: String): ImageBitmap? {
    val cached = CoverBitmapCache.get(assetPath)
    val state by produceState<ImageBitmap?>(initialValue = cached, key1 = assetPath) {
        if (value == null && assetPath.isNotBlank()) {
            value = withContext(Dispatchers.IO) {
                CoverBitmapCache.decodeAndCache(context.assets, assetPath)
            }
        }
    }
    return state
}
```

### 9.2 Hiệu Ứng Glossy Sheen CTA Chuyển Đổi Cao (Web CSS & Android Compose)

Dùng cho các điểm chuyển đổi cốt lõi (**Unlock Chapter**, **VIP Upgrade**, **Best Value Coin Pack**, **2× Claim Bonus**, **Install App**) để thu hút ánh nhìn tinh tế mà không gây nhức mắt hay vi phạm Gate `G03` (cấm `transition: all`):

```css
/* Web Glossy Sheen CTA — Zero transition: all, GPU transform-only, reduced-motion safe */
.cta-sheen {
  position: relative;
  overflow: hidden;
  isolation: isolate;
}
.cta-sheen::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(
    110deg,
    transparent 20%,
    rgba(255, 255, 255, 0.36) 48%,
    transparent 76%
  );
  transform: translateX(-120%);
  pointer-events: none;
  animation: ctaSheenSweep 3.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
@keyframes ctaSheenSweep {
  0%, 62% { transform: translateX(-120%); }
  100%    { transform: translateX(130%); }
}
@media (prefers-reduced-motion: reduce) {
  .cta-sheen::after { animation: none; display: none; }
}
```

Trên **Android Compose**, triển khai `Modifier.sheenSweep(enabled: Boolean)` bằng `rememberInfiniteTransition` kéo offset `0f → 1f` trong `3600ms` kết hợp `Modifier.drawWithContent` vẽ dải `Brush.linearGradient` trắng trong suốt (`alpha = 0.28f`) cắt gọn trong hình `clip(RoundedCornerShape(...))`.

### 9.3 Động Cơ Kiếm Tiền & Giữ Chân Free-User (Non-Payer LTV Engine)

Để 95%+ người dùng không nạp tiền ngay vẫn tạo ra doanh thu quảng cáo đều đặn và quay lại đọc/nghe mỗi ngày:

1. **10-Tier Rewarded Ad Ladder (Thang Quảng Cáo Thưởng 10 Bậc/Ngày):**
   - Thiết kế chuỗi **10 slot/ngày** (`1/10 → 10/10`) với phần thưởng leo thang (ví dụ `+5 → +15 Coins/lượt` + rương thưởng mốc ở bậc `3`, `6`, `10`).
   - Backend lưu trạng thái tiến độ theo ngày UTC/local của user, kiểm tra idempotency/nonce chống replay, và **luôn khóa Google Test Rewarded ID (`ca-app-pub-3940256099942544/5224354917`)** trong mọi bản dev/test (`ERR-20261124-003`).
2. **2× Check-In Ad Double:**
   - Ngay khi người dùng nhận thưởng điểm danh ngày (ví dụ Day 3: `+15 Coins`), bật ngay nút Sheen **"Watch Ad to 2× (+15 Bonus)"** cho phép xem 1 video thưởng để nhân đôi phần thưởng ngay trong phiên check-in (mỗi ngày tối đa 1 lần, xác thực phía Backend).
3. **3×/Ngày Scheduled Push + Unfinished Reading/Audio Reminders:**
   - **Lịch 3 khung giờ vàng hằng ngày:** Sáng (`08:30` — *Morning Chapter / Check-In*), Trưa (`12:30` — *Lunch Break Quick Read*), Tối (`20:30` — *Evening Unwind & Streak Save*).
   - **Smart Unfinished Reminders:** Khi user rời app với chương đang đọc dở hoặc audiobook đang nghe dở (`progress` từ `5%` đến `94%`, chưa quay lại sau `12h`), bắn nhắc đúng tên truyện + chương/phút nghe hiện tại để deep-link mở thẳng vào đúng vị trí cũ.
   - **Triển khai chuẩn Android & Web:** Android dùng `WorkManager` / `NotificationChannel` phân nhóm rõ (*Daily Rewards*, *Continue Reading & Audio*), tôn trọng runtime permission `POST_NOTIFICATIONS` (Android 13+) và công tắc opt-in trong Settings; Web/Backend đồng bộ hộp thư nhắc nhở (`/api/v1/users/me/notifications`) + opt-in toggle nhận thưởng kích hoạt.

### 9.4 Web-to-App Install Funnel, Web Stripe Checkout & Pháp Lý (`/privacy`, `/terms`)

1. **Web-to-App Install Funnel:**
   - Đặt **Smart Install Banner** gọn nhẹ (có nút đóng ghi nhớ trạng thái, không che nội dung đọc, không gây clipping trên Mobile `390px`) và nút **Get App** ở Header/Profile dẫn tới trang tải APK / Google Play, truyền kèm ngữ cảnh `/novel/:slug` hoặc `/chapter-:n` và ưu đãi Bonus Coins cho lần đăng nhập đầu trên Android App.
2. **Web Stripe Checkout (Tránh Phí 30% Store Trên Lưu Lượng Web):**
   - Mở endpoint `POST /api/v1/payments/stripe/checkout` (trả `checkoutUrl` / `sessionId` cho 4 Coin Packs + VIP) và webhook xác thực chữ ký `POST /api/v1/payments/stripe/webhook` cập nhật ví + kích hoạt **Auto-Unlock** cho `pendingUnlockChapter`.
   - Khi chưa có biến môi trường `STRIPE_SECRET_KEY`, tự động chạy **Sandbox/Test Checkout Mode** hoàn chỉnh để E2E test luồng đầu-cuối 100% mà **TUYỆT ĐỐI KHÔNG** ghi cứng khóa thật trong code hay memory.
3. **Trang Pháp Lý Bắt Buộc (`/privacy`, `/terms`):**
   - Phục vụ đầy đủ 2 trang **Privacy Policy** (`/privacy`) và **Terms of Service** (`/terms`) với nội dung rõ ràng về dữ liệu tài khoản, quảng cáo AdMob, thanh toán IAP/Stripe, quyền xóa tài khoản và liên hệ hỗ trợ.
   - Gắn liên kết trực tiếp ở **Web Footer**, **Payment Wall / Checkout** và **Android Settings / Profile** (in-app legal sheet/screen).

### 9.5 Bộ Định Tuyến Đánh Giá Thông Minh (`1–4★` Feedback vs `5★` Play Store) & Checklist Kiểm Định

```text
[User reaches delight moment: 3 chapters read / streak claimed / Settings "Rate Us"]
                                   │
                           [5-Star Rating Sheet]
                            ┌────────┴────────┐
                       [1★ .. 4★]           [5★]
                            │                 │
                            ▼                 ▼
         [In-App Feedback Form]       [Google Play Store /
         POST /api/v1/feedback         In-App Review API]
         -> Admin CMS Feedback Queue
```

- **Quy tắc tuân thủ Google Play Policy:** Chỉ định tuyến trải nghiệm UX sau khi người dùng tự chọn số sao; **tuyệt đối không** dùng Coin để mua chuộc hay ép buộc người dùng chọn 5★ (mọi nhiệm vụ thưởng viết đánh giá phải trung lập theo hành động gửi góp ý/review, không điều kiện số sao).
- **Checklist kiểm định bắt buộc cho V2.9.0:**
  1. Static/Code Audit Compose: `0` trường hợp `Surface` có cả `alpha < 1f` và `shadowElevation > 0.dp`; `0` `.clickable` trần trên card/cover bo góc không clip; `0` `BitmapFactory.decodeStream` hay `loadSeedBundle` chạy trên Main Thread.
  2. Playwright Web (`1440×900` & `390×844`): xác minh HTTP `200` cho `/privacy` và `/terms`, bấm thật 10-tier rewarded ladder & 2× check-in double, kiểm tra Smart Install Banner (0 clipping ở `390px`), test Web Stripe Checkout sandbox → cộng Coin → Auto-Unlock, và test Smart Rating Dialog tách đúng 1–4★ (gửi `POST /api/v1/feedback`) vs 5★ (chuyển luồng Play Store).
  3. Governance Gate: `node scripts/verify.mjs` đạt **`11/11 PASS`** (0 live AdMob ID, 0 Stripe secret leak, Project Memory hợp lệ 100%).

---

## 10. Chuẩn V2.9.5 & V2.9.6: Real AdMob/AdSense Test SDK + In-Chapter Native Ads, Zero-CDN 16-Screen Prototype Studio, Split App/Content Language & Pixel-Exact Hero Bottom Alignment

> Chưng cất trực tiếp từ NextAI Novel V2.9.5 (`0b8ae10`, `867040e`, `a5fc322`) và V2.9.6 (`e95e1ea`, `5594c1b`, `fc1d522`, `288ab0c`, `9a014a4`) — tham chiếu `ERR-20261127-012`, `ERR-20261127-013`, `ACQ-20261127-012`, `ACQ-20261127-013`.

### 10.1 Real Google AdMob Test SDK (Android), AdSense Test (Web) & In-Chapter Prose Native Ads
1. **Android (`play-services-ads:23.6.0`, khóa cứng Test Publisher `3940256099942544`):**
   - `RealAdMobBannerView` (`/6300978111`), `RealAdMobNativeAdCard` (`/2247696110` — **bắt buộc** gọi `ad.destroy()` trong `DisposableEffect { onDispose { ... } }`), Interstitial (`/1033173712` mỗi 3 chương), Rewarded (`/5224354917`).
   - Chèn **In-Chapter Prose Native Ads** mỗi `3` đoạn văn + End-of-Chapter Native + Discover In-Feed + Story Detail Native; **ẩn 100%** khi người dùng đang có gói VIP.
2. **Web (`ca-pub-3940256099942544`, `data-adtest="on"`):**
   - Triển khai 5 slot chuẩn (Top Banner `1000000001`, Discover In-Feed `1000000002`, Story Detail `1000000003`, In-Chapter In-Article mỗi 3 đoạn `1000000004`, End-of-Chapter `1000000005`), điều khiển động qua `GET /api/v1/ads/config`.

### 10.2 Zero-CDN Interactive 16-Screen Visual HTML Prototype Studio (`/prototype`)
- Tự chứa 100% trong `prototype/nextai-visual-studio.html`, dùng `resolveRealAssetUrl()` để nạp ảnh raster thật ở cả 2 chế độ HTTP (`/cdn/...`) và offline (`../Backend/assets/...`) — 0 SVG placeholder.
- Đầy đủ **16 màn hình tiếng Anh** (`splash`, `intro_genres`, `intro_language`, `discover`, `rank`, `short`, `library`, `tags`, `detail`, `reader`, `audio_player`, `store`, `payment_wall`, `rewards`, `wallet`, `settings`), hỗ trợ drag-reorder, drag-resize `W×H px`, Cover & Button Icon pickers, Undo/Redo, `localStorage` auto-save, Export/Import JSON và đồng bộ nguyên tử `GET/PUT /api/v1/prototype/layout` (`Backend/data/ui_layout_override.json`).
- **3 Luật Cứng Studio:**
  1. Ẩn `.topbar-screens-group` dưới `2120px` để đảm bảo `overflowX == 0` tại `1440px` (nút `Export` & `Save to Project` luôn nằm trong khung hình).
  2. Giữ 100% ngôn ngữ UI đồng nhất (tiếng Anh), không trộn ngôn ngữ khác ngoại trừ danh sách tên bản địa của 30 ngôn ngữ.
  3. **Non-Destructive Merge:** Không bao giờ chạy `DELETE /api/v1/prototype/layout` lên dữ liệu thực đã có chỉnh sửa của user.

### 10.3 Clean Flash Screen, 2-Step Intro Onboarding & Tách Bạch App UI vs Content/Audio Language
1. **Flash Screen Siêu Sạch (1 Block):** Chỉ hiển thị Logo + tagline + 3 bìa quạt + thanh tải `3px` đáy; **cấm** nhồi thẻ debug SDK, ghi chú test mode hay badge nền thừa.
2. **2-Step Onboarding:**
   - **Intro 1 — Favorite Genre Cards:** Dạng thẻ dễ chạm (`POST /api/v1/users/categories`), tự động ưu tiên truyện thuộc thể loại yêu thích lên đầu Discover/Featured/List (điều khiển qua CMS M06 `prioritizeFavoriteGenres` & `introOnboardingEnabled`).
   - **Intro 2 — `Choose Language` (`Chọn ngôn ngữ`):** Danh sách 30 ngôn ngữ thế giới, **bỏ** thẻ `Live UI Preview`, chỉ có **duy nhất 1 nút `Next` (`Tiếp theo`)** rộng toàn phần ở đáy.
3. **Decoupled App Language vs Content/Audio Language:**
   - `uiLanguage` dịch toàn bộ menu/nút/giao diện cứng (`UI_I18N` / `AppStrings`).
   - `contentLanguage` (`all`, `en`, `vi`, `es`, `id`, `zh-CN`, `ja`, `ko`, `fr`, `pt`, `th`) lọc danh mục truyện từ Backend và định tuyến đúng giọng đọc HLS/TTS (`vi-VN`, `en-US`...) — cho phép user dùng **App tiếng Anh + đọc/nghe truyện tiếng Việt** mượt mà, đổi lại bất cứ lúc nào trong Settings (`PATCH /api/v1/users/me/languages`).
   - **Admin CMS:** M03 Story Catalog thêm `#storyLangFilter`, cột `Language`, `#sdContentLang` + safe object badge helper (chống `[OBJECT OBJECT]`) + `.row-actions { flex-wrap: wrap; gap: var(--space-2); }`; M04 Chapter Audio thêm `#chAudioLangSelect`.

### 10.4 Settings 1-Row Legal, Sticky Bottom `AudioMiniPlayerBar` & Pixel-Exact Hero Bottom Alignment (`0px` Delta)
- **Settings Legal Row:** `Privacy Policy` và `Terms of Service` luôn xếp trên **cùng 1 hàng ngang**.
- **Sticky Bottom AudioMiniPlayerBar (`3px` scrubber):** Web dùng `position: fixed; bottom: 0`; Android dùng `Scaffold(bottomBar)` kèm `navigationBarsPadding()`.
- **Spotlight Hero Bottom Alignment (Bắt buộc trên Studio, Web & Android):**
  - `Read Ch. 1` (không dùng icon Play thừa) và `+ Library` đặt trên **1 hàng duy nhất (`flex-wrap: nowrap; gap: 6px`)** và **căn thẳng đáy với đáy ảnh `Hero Book Cover`** (`|coverBottom - btnBottom| <= 1px`):
  ```css
  /* Web & Prototype Studio — 0px bottom delta bất kể chiều cao bìa */
  .hero-card { display: flex; align-items: stretch; gap: 14px; }
  .hero-cover { align-self: flex-start; flex-shrink: 0; }
  .hero-info  { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .hero-actions { display: flex; flex-wrap: nowrap; gap: 6px; margin-top: auto; }
  ```
  - Trên **Android Compose**: cột thông tin bên phải bìa dùng `Modifier.weight(1f).heightIn(min = 162.dp)` với `verticalArrangement = Arrangement.SpaceBetween`.
- **Tooling Guardrails:** Luôn chạy Hallmark `sloplint.mjs` **tách riêng từng cặp app** (`index.html+styles.css` riêng, `cms.html+cms.css` riêng; 0 em-dash `—`; đúng thang `4px`), và trên Windows PowerShell 5.1 luôn chụp màn hình Android qua `adb shell screencap -p /sdcard/shot.png && adb pull` (tuyệt đối không dùng `adb exec-out >`).

---

## 11. Chuẩn V2.9.7: Android 16-Screen Studio Parity, Priority Non-Blocking Splash Coverflow (`RGB_565`) & Google Play 3-Set Creative Pipeline

> Chưng cất trực tiếp từ NextAI Novel / **Drama Novel** V2.9.7 (`fb8029b`, `33e4daa`, `7d4440b`, `969c636` & bộ ảnh Google Play `store-assets/google-play-drama-novel/`) — tham chiếu `ERR-20261128-014`, `ERR-20261128-015`, `ACQ-20261128-014`, `ACQ-20261128-015`.

### 11.1 Ghép 16 Màn Hình Prototype Studio Vào Android Compose & Splash Coverflow Tức Thì (`RGB_565`)
1. **Tách Module Parity Rõ Ràng (`StudioParityScreens.kt`):** Không nhồi thêm hàng nghìn dòng vào file cũ; đóng gói các khối mới (Discover Sub-Tabs, Top Ranked Hot `#1–#6`, Short Promo, Studio Rank 2 cột, Short Trope Showcase, Tags Browse, Full Audio Player, Wallet & News, Settings Dark VIP/Wallet, Rewards Starter/Weekly) trong `StudioParityScreens.kt`.
2. **Quy Tắc Tinh Gọn UI Rank & Settings:**
   - Tab active trên Rank (`Most Read`) chỉ đổi màu chữ đỏ đậm không đóng khung nút màu; mọi thẻ bìa dùng trong danh sách xếp hạng truyền `showCornerBadge = false` để số `#1` không đè lên nhãn `"Free"`.
   - Settings chỉ giữ 1 dòng đánh giá gọn **`Rate us`** (loại bỏ dòng trùng lặp `+10c`).
3. **Priority Non-Blocking Splash Coverflow (`ERR-20261128-014`):**
   - **Cấm dùng `.awaitAll()`** để chờ tất cả ảnh Splash giải mã xong cùng lúc vì sẽ kẹt placeholder lúc cold-start cạnh tranh với `MobileAds.initialize` và `loadSeedBundle()`.
   - Decode JPEG không alpha bằng `inSampleSize = 4` + `Bitmap.Config.RGB_565` (giảm 50% RAM & upload GPU nhanh gấp đôi), pre-warm ngay trong `NovelViewModel.init` trên `Dispatchers.IO`, và cập nhật từng ảnh theo thứ tự ưu tiên 5 bìa hiển thị trước vào `mutableStateMapOf` trên Main:
   ```kotlin
   // CoverBitmapCache: 2x lighter & faster decode for opaque .jpg book covers
   val opts = BitmapFactory.Options().apply {
       inSampleSize = 4
       inPreferredConfig = android.graphics.Bitmap.Config.RGB_565
   }

   // SplashCoverCoverflowCarousel: ZERO awaitAll() barrier, Snapshot-safe Main updates
   LaunchedEffect(Unit) {
       val appContext = context.applicationContext
       priorityOrder.forEach { asset ->
           if (!loadedCovers.containsKey(asset)) {
               launch {
                   val bmp = CoverBitmapCache.loadAsync(appContext, asset)
                   if (bmp != null) loadedCovers[asset] = bmp
               }
           }
       }
   }
   ```
4. **Dynamic Multi-Device Wireless ADB:** Không hardcode `adb -t 1`; luôn parse động `transport_id:(\d+)` theo model máy (`SM_A075F`, `SM_A507FN`) từ `adb devices -l` sau `adb start-server`.

### 11.2 Dây Chuyền Thiết Kế 3 Bộ Ảnh Google Play Store Tuân Thủ Policy (`ACQ-20261128-015`)
Áp dụng cho mọi sản phẩm mobile trước khi xuất bản Google Play Console (hoặc chạy A/B Store Listing Experiments với 3 biến thể):
1. **Phân Vai Đúng Công Cụ (Zero AI Hallucinated UI / Zero Garbled Text):**
   - Gọi `aso` (`google-play-specs.md`), `ui-ux-pro-max`, `banner-design`, `brand`, `image` để chốt 3 định hướng thị giác tách biệt.
   - Gọi **Gemini Banana (`image-generator`)** sinh **100% artwork không chữ**: Icon `1:1` full-bleed (biểu tượng nằm trong ~66% vùng an toàn trung tâm, không tự bo góc) và Cover Background khổ ngang (48% trái không gian âm sạch cho chữ, 52% phải minh họa an toàn gia đình/teen).
   - Phủ typography sắc nét bằng **Playwright Chromium** (khi script `.mjs` đặt ngoài repo gốc có `node_modules`, nạp bằng `createRequire('E:/1COMPANY/package.json')`), khóa `white-space: nowrap` cho tên app trên Cover và `text-wrap: balance` chống từ lẻ cuối dòng.
2. **Vệ Sinh Ảnh Chụp App Thật Tuyệt Đối (`ERR-20261128-015`):**
   - Bật **VIP** trên điện thoại thật độ phân giải Full HD+ (`1080×2340`) trước khi chụp để **0 banner `AdMob Test Banner`**, chỉ chụp truyện dùng artwork gốc Banana AI (0 bìa bản quyền bên thứ 3), cắt sạch status bar + 3 nút Samsung + tay cầm Edge Panel (`x=0..16`), đồng màu status bar theo đúng từng màn (`#FFFFFF`, `#141418`, `#EDE3CF`) và đồng bộ tên app trên TopBar khớp tên Play Store Listing.
   - Tablet 10" (`1920×1080`, `16:9`) ghép bố cục **2 khung app thật song song** bên trong bezel tablet ngang; Tablet 7" (`1215×2160`, `9:16`, cạnh ngắn `≥ 1080px`) đạt chuẩn Featured Large Screen.
3. **Cổng Kiểm Định Play Console Spec & Policy Bắt Buộc:**
   - Chạy Python Pillow chuyển **toàn bộ Cover & Screenshots sang 24-bit RGB (no alpha)**, giữ Icon **32-bit RGBA `512×512` `≤ 1,024 KB`**, kiểm tra đủ kích thước & giới hạn dung lượng (`≤ 8 MB`) trên `100%` file.
   - Soi trực quan bằng `read_file` xác nhận **0 tính năng bịa đặt**, **0 từ khóa cấm** (`#1`, `Best`, `Top Rated`, `Free`, `Download Now`, sao giả) và bàn giao kèm trang duyệt so sánh `preview-3-sets.html` + `POLICY_COMPLIANCE_REPORT.md`.

---

## 12. Checklist Drop-In 10 Phút Khi Khởi Tạo Dự Án Mới

Khi bắt đầu bất kỳ dự án phần mềm / ứng dụng / web mới nào, thực hiện đúng 5 bước sau để kế thừa 100% tri thức V2.7 → V2.9.7:

1. **Khởi tạo chuẩn 1Company V2.7.0 → V2.9.7:**
   ```powershell
   node scripts/1company-orchestrate.mjs init-project "<targetDir>" "<projectId>"
   ```
   Lệnh tự động copy bộ chuẩn `DESIGN_SYSTEM.md`, `CMS_MINIMUM_STANDARD.md`, `DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`, toàn bộ skills và chính auditor 14 cổng `1company-orchestrate.mjs` sang dự án mới.
2. **Nạp Memory Trước Khi Viết Dòng Code Đầu Tiên:** Đọc `PROJECT_ERROR.md` (`ERR-001..015`) và `ACQUIREMENTS.md` (`ACQ-001..015`).
3. **Chốt Kiến Trúc Trước Khi Dựng UI:**
   - Chọn **Inline Slug URLs** (`/entity/:slug` + server meta injection + `/sitemap.xml`) thay vì popup modal.
   - Thiết kế **O(1) Lookup Maps + Delta Persistence** ngay từ đầu.
   - Khóa **Light-First Micro-Craft + V2.8.0→V2.9.7 Mobile, Android & Hero Alignment Rules**: Web `2px` hairline, `3px`/`4px` scrubber + `12px` thumb, `inline-flex` `.tag-chip`, `role="switch"` trượt thật, **Hero `align-items: stretch` + `margin-top: auto` (`0px` bottom delta)**, sticky bottom `AudioMiniPlayerBar`, 1-row Privacy/Terms; Mobile `390px` đối xứng lề Reader (`.para-block` 1 cột), `.rank-row` `colWidth >= 180px`, `chipHeight <= 36px`; Android `Canvas` hairline `2.dp`/`3.dp` không stop-dot, `maxLines = 1, softWrap = false`, **Opaque Elevated Surface (`alpha == 1f`)**, **Clean Click**, **`heightIn(min = 44.dp)` / `heightIn(min = 162.dp)`**, **100% `Dispatchers.IO`**, **Priority Non-Blocking `RGB_565` Coverflow** (0 `awaitAll()`), `showCornerBadge = false` trên thẻ Rank và borderless bold active tabs.
   - Khóa luồng **Monetization + Global Onboarding + Interactive Prototype (`ACQ-20261126-010`, `ACQ-20261127-011..013`, `ACQ-20261128-014..015`)**: Real AdMob/AdSense Test SDK (`3940256099942544`) + In-Chapter Prose Native Ads (3p, VIP-hidden) + 16-Screen Zero-CDN Prototype Studio + Clean Flash Screen + 2-Step Intro (Favorite Genre Priority + Concise `Choose Language` 30 World Languages + single `Next`) + Decoupled `uiLanguage` vs `contentLanguage` + In-Reader Payment Wall (`HTTP 402` → Auto-Unlock) + 10-Tier Rewarded Ad Ladder + 2× Check-In Double + 3×/Day Push & Unfinished Reminders + Web Stripe Checkout + `/privacy` & `/terms` + Smart 1–4★ vs 5★ Rating Router + **3-Set Policy-Compliant Google Play Creative Pipeline**.
4. **Dựng CMS Đủ 10 Phân Hệ + Full Taxonomy + Multi-Language + Spacious Studio:** Sidebar căn trái tuyệt đối, 0 icon rác, 5 chiều analytics, Categories + Types + Tags CRUD, M03/M04 `contentLanguage`/`audioLanguage` + M06 personalization toggles, `#chapterStudioCard` rộng rãi, R2 + HLS `.m3u8`, safe object badge formatter & `.row-actions` wrap.
5. **Nghiệm Thu Chạy Thật — Test Thật:**
   - Chạy `node scripts/1company-orchestrate.mjs audit-gates "<targetDir>"` → **14/14 PASS** và `node scripts/verify.mjs` → **11/11 PASS**; chạy Hallmark `sloplint.mjs` **riêng từng cặp app** (`0 FAIL / 0 WARN`).
   - Chạy Playwright E2E đo bounding-box đa màn hình ở cả `1440×900` và `390×844` (bao gồm `/prototype` `16/16` màn hình, Hero `0px` bottom align, Split App/Content Language, CMS, Payment Wall, `/privacy`, `/terms`) + kiểm mạng `.m3u8` / HTTP `206` / HTTP `402` / `/sitemap.xml`.
   - Mở xem trực tiếp toàn bộ ảnh chụp màn hình Desktop `1440px`, Mobile `390px`, Prototype Studio, CMS, Android thật (dynamic `transport_id` + `adb shell screencap` + `adb pull`) và bộ ảnh Store Listing (`24-bit RGB` / `32-bit RGBA` verified) trước khi đóng gói bàn giao!


---

## 13. Chưng Cất Kỹ Thuật V3.7.3 → V3.7.5 (Background Audio Preload, Đa Ngôn Ngữ 1:1, Bìa Độc Bản & Phòng Thủ OOM Android 11)

Áp dụng cho mọi sản phẩm sách nói, ứng dụng đọc truyện đa ngôn ngữ và ứng dụng Android nhúng catalog lớn (`>= 500` đầu mục):

1. **Phát Audio Nền Bền Vững & Preload-First (`ERR-20261204-024`, `ACQ-20261204-026`):**
   - Đặt engine audio trong Process Singleton + `ForegroundService` (`foregroundServiceType="mediaPlayback"`) + `MediaSession` + `PARTIAL_WAKE_LOCK`; preload sẵn `Ch. N` + `Ch. N+1..N+2` vào đĩa LRU `180 MB` (Android) / `blob:` cache (Web) và phát trực tiếp qua `FileDescriptor`; thanh tiến trình chỉ tăng khi `MediaPlayer.isPlaying == true` (tuyệt đối không chạy tick giả).
2. **Phòng Thủ OOM Trên Máy Tầm Trung Android 10–12 (`ERR-20261204-025`, `ACQ-20261204-027`):**
   - Máy 4GB RAM Android 11 (như Samsung Galaxy A50s) khóa ART heap mặc định ở `192 MB`. Khi đóng gói catalog preloaded `>= 50 MB`, bắt buộc kết hợp 3 lớp: (a) `android:largeHeap="true"` trong `AndroidManifest.xml`, (b) giải mã ảnh bìa JPEG mờ đục bằng `Bitmap.Config.RGB_565` (giảm 50% RAM ảnh) + tự hạ `inSampleSize = 2` khi `maxMemory <= 256 MB`, (c) gắn `MainActivity.onTrimMemory`/`onLowMemory` gọi `CoverBitmapCache.trimMemory(level)`. Nghiệm thu bằng `adb shell dumpsys meminfo` + Logcat 0 OOM/Crash trên máy thật 4GB.
3. **Bìa Độc Bản Đa Ngôn Ngữ & Chữ Phức Hợp (`ERR-20261204-026`, `ACQ-20261204-028`):**
   - Cấm tuyệt đối tái sử dụng nền bìa cũ từ truyện khác; mọi đầu sách mới bắt buộc gen tranh riêng đúng bối cảnh tác phẩm (`bespoke_plates/{storyId}.jpg`).
   - Giữ trống tuyệt đối `120×60px` hai góc trên để không đè badge `END` / `#1` / 🎧 của app; kết xuất chữ Indic/Devanagari (Hindi) qua Windows WPF **DirectWrite (`Nirmala UI`)** thay vì Pillow thô để không bị đảo dấu *matra*; đính `?v=<timestamp>` cache-busting trên Cổng Duyệt `/review`.
4. **Pipeline Audiobook Đa Ngôn Ngữ Khớp Text–Audio 1:1 (`ERR-20261204-027`, `ACQ-20261204-029`):**
   - Xác minh ngôn ngữ thật từ transcript đầu/cuối trước khi nhập (tránh kênh Nepal bị YouTube gắn nhầm `hi` hoặc kênh self-help/truyện kết lửng).
   - Khóa `yt-dlp` bằng `deno` EJS + `ba[language^={lang}]` để chống YouTube trả track lồng tiếng Anh tự động (`dubbed-auto`); cắt WAV thành từng lát `600s` (`vad_filter=False`) cho `faster-whisper` (`< 120 MB` RAM/worker); xử lý dứt điểm mọi mục `needs_review` và quảng cáo giữa chương (`Booktime`, `50k`, `Giang Tuệ Mẫn`, `Top Ngôn Tình`) bằng Whisper word-timestamp + `acrossfade=d=0.06` + hậu kiểm Whisper sau cắt; gắn `continuityReport` + `reviewStatus: "PENDING_REVIEW"` + deep-link `/review?batch=<BATCH_ID>`.
