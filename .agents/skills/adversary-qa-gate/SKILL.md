---
name: adversary-qa-gate
description: Cổng phản biện đối kháng 14 Cổng của Agent 13 (Adversary Auditor V2.7.0) — kiểm định đa Agent, chống AI slop, đủ 10 phân hệ CMS, căn trái sạch & analytics đa chiều (G11), HLS .m3u8 + Cloudflare R2 + Full Audio UX (G12), Inline SEO Slug + Zero-Popup + .tag-chip inline-flex (G13), Full Taxonomy CRUD + Spacious Chapter Studio + Sliding Switches (G14), kiểm hình học DOM/click thật bằng Playwright & soi ảnh PNG trực tiếp.
---

# Skill Adapter: Adversary QA Gate (Agent 13 — 14-Gate Hard Audit V2.7.0)

Kích hoạt trước khi chấp nhận bất kỳ dự án/module/game nào hoàn tất. Nguyên tắc tối cao: **"Guilty until proven 100% verified by real runtime artifacts, DOM geometry, real clicks & visual PNG screenshots."**
Đọc kèm sổ tay tái sử dụng: [`Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`](../../../Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

## 14 Cổng Phản Biện Bắt Buộc (Thiếu 1 Cổng = REJECTED)
1. **Cổng 1 (`G01`) — Multi-Agent Execution Proof:** Xác minh có đầy đủ biên bản độc lập trong `AGENT-BAO-CAO/` cho các trạm đã chạy (`Agent_1`, `Agent_11`, `Agent_2`, `Agent_3`, `Agent_6`) — phát hiện Single-Agent làm ẩu → REJECT.
2. **Cổng 2 (`G02`) — Source Parity & Market Benchmark Gate:** Tồn tại `Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md` & `.ai/benchmarks/benchmark-report.json` có ít nhất 3 đối thủ thị trường, 5 Must-Match, 3 Differentiators và `source_parity_score >= 90%` (với tái dựng).
3. **Cổng 3 (`G03`) — Anti-AI-Slop Design Gate:** Giao diện không mặc định tối lem nhem (Light-First cho Reader/CMS), không dùng emoji làm icon, không SVG chữ làm bìa sách/banner, không dùng `transition: all` trong cả `apps/web/styles.css` và `apps/web/cms.css`, đạt ma trận Micro-Craft (`2px` hairline, `3px/4px` audio scrubber + `12px` thumb, cover `3:4`, Mobile `390px` zero right-edge clipping), có báo cáo `hallmark/sloplint` hoặc `impeccable` (`0 FAIL`).
4. **Cổng 4 (`G04`) — 10-Module Production CMS Contract Gate:** Với mọi dự án có CMS, xác minh đủ 10/10 phân hệ `M01→M10` trong `Docs/Contracts/CMS_MINIMUM_STANDARD.md` hoạt động thật với Backend API.
5. **Cổng 5 (`G05`) — Real Visual & Media Audit (DevTools + Playwright + Banana AI):** Chạy `e2e-playwright.mjs` xác nhận `0` ảnh vỡ (`naturalWidth > 0`), `0` SVG cover placeholder, `0` console error, `0` HTTP error, `0` chữ `NaN`/`undefined`, `0` tràn ngang Desktop (`1440×900`) & Mobile (`390×844`).
6. **Cổng 6 (`G06`) — Backend Build, API, Security & Dynamic Port Gate:** `tsc --strict` PASS, API integration tests PASS (JWT, HMAC, IAP idempotency, rate limit, cổng động kép `0.0.0.0`+`127.0.0.1` chống `ERR-20261125-005`).
7. **Cổng 7 (`G07`) — Android/Mobile Real Runtime Gate:** Kotlin unit tests PASS, DTO Gson null-safe & có `material-icons-extended` (`ERR-20261125-006`), APK built sạch bằng JDK 17 (`> 1MB`), khởi tạo MobileAds bất đồng bộ trên `Dispatchers.IO`, chạy lạnh trên thiết bị thật hoặc AVD/LDPlayer với `0` crash logcat và ảnh chụp lấy bằng `adb pull` (CẤM PowerShell `>`).
8. **Cổng 8 (`G08`) — Brand Sanitization & AdMob Test Lock Gate:** `0` chuỗi brand cũ sót lại, `0` Live AdMob/AdSense keys (`3940256099942544` locked).
9. **Cổng 9 (`G09`) — Test Integrity & Zero-Stub Gate:** Không sửa/skip/xóa test để làm xanh, không để `TODO`/`FIXME`/`PLACEHOLDER_RESPONSE`/stub/mock giả trả dữ liệu ở luồng production.
10. **Cổng 10 (`G10`) — Workspace Memory & Governance Gate:** Chạy `node scripts/verify.mjs` và `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` trả `exit 0`; cập nhật `PROJECT_ERROR.md`, `ACQUIREMENTS.md`, `PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json`, `CHANGELOG.md`.
11. **Cổng 11 (`G11`) — CMS Left-Aligned Clean UI, Zero Icon Clutter & Deep Multi-Dimensional Analytics Gate:**
    - `apps/web/cms.css` `.nav-item` **KHÔNG** chứa `justify-content: space-between` và **BẮT BUỘC** có `justify-content: flex-start` hoặc `text-align: left`.
    - `<nav class="sidebar-nav">` trong `apps/web/cms.html` có **0** icon rác (`data-ico=`).
    - Backend (`Backend/src/routes.ts` / `store.ts`) & CMS Dashboard (`cms.html`/`cms.js`) có đủ 5 chiều phân tích điều hành (`funnel`, `genreBreakdown`, `platformBreakdown`, `retention`, `audioAnalytics`) cùng 8 KPI và biểu đồ đa chỉ số thật.
    - Playwright đo bounding-box mọi `.sidebar-nav .nav-item`: assert `labelRect.left - itemRect.left <= 24px`.
12. **Cổng 12 (`G12`) — Production Media Streaming (HLS `.m3u8`), Cloudflare R2 Delivery & Full Audio Player UX Gate:**
    - `Backend/src/hls.ts` tồn tại và sinh playlist chứa `#EXTM3U` & `#EXT-X-ENDLIST`.
    - `Backend/src/r2.ts` tồn tại, triển khai ký Cloudflare R2 **AWS Signature V4 (`AWS4-HMAC-SHA256`)** và có **Local R2 Mirror fallback**.
    - `Backend/src/routes.ts` phục vụ `application/vnd.apple.mpegurl`, hỗ trợ HTTP Byte-Range (`Accept-Ranges` + `206`), và mở đầy đủ `/api/v1/admin/r2/`, `/api/v1/admin/audio/transcode-hls`, `/api/v1/audio/stream/`.
    - Web Audio Player (`apps/web/index.html` & `apps/web/app.js`) nối thật đủ 6 nút transport (`audioPlayPauseBtn`, `audioRewBtn`, `audioFwdBtn`, `audioPrevBtn`, `audioNextBtn`, `audioMuteBtn`), thanh seek/buffering/trạng thái tải (`audioSeekRange`, `audioBufferBar`, `audioLoadStatus`), và parser `.m3u8` (`#EXTINF` hoặc `master.m3u8`).
    - CMS (`apps/web/cms.html` & `apps/web/cms.js`) có `r2StoragePanel` và UI upload/transcode HLS `.m3u8`.
13. **Cổng 13 (`G13`) — Inline SEO Slug Routing, Zero-Popup Detail, Hashtag Containment & Full SEO Gate:**
    - `Backend/src/routes.ts` phục vụ `/novel/`, `/sitemap.xml`, `/robots.txt`, inject `application/ld+json` và `rel="canonical"`.
    - `Backend/src/store.ts` hoặc `types.ts` hỗ trợ story `slug` với tra cứu `storyBySlug` hoặc `getStoryByIdOrSlug`.
    - `apps/web/index.html` & `apps/web/app.js` mở chi tiết truyện nội tuyến (`view-story-detail`, **CẤM popup modal**) kèm `history.pushState` với `/novel/`.
    - `apps/web/styles.css` định nghĩa `.tag-chip` với `display: inline-flex` (chống triệt để lỗi `<span class="tag-chip">` trượt chữ hashtag ra ngoài pill).
14. **Cổng 14 (`G14`) — Full CMS CRUD (Categories + Story Types + Tags + Spacious Inline Chapter & Audio Studio) & Real Sliding Toggle Switch Gate:**
    - `Backend/src/routes.ts` triển khai CRUD đầy đủ cho `/api/v1/admin/story-types` VÀ `/api/v1/admin/tags`, cùng lưu bền vững `audioUrl` & `hlsUrl` cho chương.
    - `apps/web/cms.html` & `apps/web/cms.js` triển khai studio soạn chương toàn chiều rộng `#chapterStudioCard` (CẤM drawer chật `520px`), `#chAudioUrlInput` + `#chAudioPreviewPlayer`, `#taxonomySubTabs` (Categories + Story Types + Tags), và công tắc trượt `.cms-switch` chuẩn `role="switch"`.
    - Cả `apps/web/styles.css` và `apps/web/cms.css` định nghĩa công tắc trượt thật với `[aria-checked="true"]` + `translateX(...)`.

## Kiểm Định Hình Học, Click Thật & Thị Giác Bắt Buộc (Anti Static-Audit Blindspot — `ACQ-20261126-009`)
- **Không bao giờ duyệt chỉ bằng grep/regex tĩnh!** Agent 13 bắt buộc:
  1. Xác minh Playwright đã chạy đo hình học bounding-box (`labelRect.left - itemRect.left <= 24px` trên `/cms`, `.tag-chip` `inline-flex` 0 overflow, hairline `<= 3px`, Mobile `390px` `rect.right <= 390` 0 cắt mép phải, `#chapterStudioCard textarea` rộng rãi `>= 600×360px`).
  2. Xác minh Playwright đã **bấm thật**: mở `/novel/<slug>` & F5 reload, bấm `.cms-switch[role="switch"]` đổi `aria-checked`, thực thi CRUD trên 3 tab Taxonomy, lưu chương + nghe thử `#chAudioPreviewPlayer`, bấm 6 nút Audio Player và gọi mạng thật trả HTTP `200` `application/vnd.apple.mpegurl` + HTTP `206` `Accept-Ranges` + HTTP `200` `/sitemap.xml` & `/robots.txt`.
  3. Mở và kiểm tra trực tiếp bằng mắt (`read_file`) ảnh chụp màn hình PNG thật của: Desktop `1440px`, Mobile `390px`, Story Detail `/novel/<slug>`, Reader + Audio Player, `/cms` Dashboard & Sidebar, `/cms` Chapter Studio (`#chapterStudioCard`), `/cms` R2/HLS và Android (`adb pull`).

## Ra Phán Quyết
- **FAIL / REJECTED:** Tạo `CHALLENGE_<module>.md` trong `PHAN-BIEN/YEU-CAU-CHUNG-MINH/`, tạo task làm lại trong `NHIEM-VU-LAM-LAI/`, gửi `ao report --stuck`.
- **PASS (14/14 + Runtime Click/Geometry + Visual PNG Review PASS):** Ghi `VERIFIED_AND_ACCEPTED` vào `LEDGER_DOI_KHANG.json` và `AUDIT_SUMMARY.md`, rồi `ao report --done`.
