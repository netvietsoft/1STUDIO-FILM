# PHAN-BIEN — Quy Trình 14 Cổng Phản Biện Đối Kháng (Agent 13 — 1Company V2.7.0)

> Hiến định quy trình kiểm toán độc lập của **Agent 13 — Adversary Auditor / Red Team Critic** theo **1Company V2.7.0 (14-Gate Hard Audit)**, kế thừa và mở rộng toàn bộ 6 trụ cột kiểm toán gốc của **Development Workspace Standard V2.1.2 (Mục 4)** và [`Task.txt`](../Task.txt).
> **Sổ tay kiến thức tái sử dụng:** [`Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`](../Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

## Triết lý hoạt động
**"Guilty until proven 100% verified by real runtime artifacts, DOM geometry, real clicks & visual PNG inspection."**
Không một Module, Màn hình CMS, Trang SEO, Media Player, Backend API hay Mini-Game nào được công nhận hoàn tất nếu chưa vượt qua đủ **14/14 Cổng Phản Biện (`G01..G14`)** kèm bằng chứng chạy thật — test thật trong `BANG-CHUNG-XAC-MINH/` và ảnh chụp màn hình đã được rà soát trực tiếp bằng mắt (`read_file`).

---

## 14 Cổng Phản Biện Cứng Bắt Buộc (`scripts/1company-orchestrate.mjs audit-gates`)

| Cổng | Hạng mục kiểm toán | Tiêu chuẩn PASS | Lý do REJECTED ngay lập tức |
|---|---|---|---|
| **G01** | **Multi-Agent Execution Proof** | Đủ 5 biên bản độc lập trong `AGENT-BAO-CAO/` (`Agent_1`, `Agent_11`, `Agent_2`, `Agent_3`, `Agent_6`) | Thiếu trạm hoặc dấu hiệu Single-Agent làm ẩu |
| **G02** | **Source Parity & Market Benchmark** | Có `SO_SANH_THI_TRUONG_VA_NGUON_GOC.md` & `benchmark-report.json` (>=3 đối thủ, >=5 Must-Match, >=3 Differentiators, `source_parity_score >= 90%`) | Không đối chuẩn thị trường hoặc ghi % parity không có test case |
| **G03** | **Anti-AI-Slop & Light-First Design** | Light-First mặc định, 0 emoji thay icon, 0 `transition: all` trong cả `apps/web/styles.css` & `apps/web/cms.css`, có `DESIGN_SYSTEM.md` | Giao diện tối lem nhem mặc định, dùng emoji làm icon hoặc lạm dụng `transition: all` |
| **G04** | **10-Module Production CMS Contract** | Đủ 10/10 phân hệ `M01..M10` theo `Docs/Contracts/CMS_MINIMUM_STANDARD.md` nối API thật | Thiếu bất kỳ phân hệ CMS nào hoặc nút giả/mock |
| **G05** | **Playwright E2E & Banana AI Artwork** | Có `scripts/e2e-playwright.mjs`, >=12 ảnh bìa raster thật (`naturalWidth > 0`), 0 SVG placeholder trong seed, 0 lỗi console/overflow | Ảnh vỡ, SVG chữ làm bìa, `NaN`/`undefined`, tràn ngang Desktop/Mobile |
| **G06** | **Backend Build & Dynamic Port Probe** | `Backend/dist/server.js` build sạch (`tsc --strict`), dò cổng trống kép cả `0.0.0.0` & `127.0.0.1`, API integration test PASS | Chưa build, lỗi TS, hoặc hardcode cổng gây đụng port trên Windows (`ERR-20261125-005`) |
| **G07** | **Android APK & Startup ANR Guard** | APK built sạch (`>1MB`), khởi tạo MobileAds bất đồng bộ trên `Dispatchers.IO`, DTO Gson null-safe, 0 crash logcat (ảnh chụp qua `adb pull`) | APK thiếu/vỡ, ANR trên Main Thread, Gson NPE (`ERR-20261125-006`), báo PASS giả khi offline (`ERR-20261124-002`) |
| **G08** | **NextAI Brand & AdMob Test Key Lock** | `scan-brand` = 0 sót brand cũ; `scan-ads` = 0 Live Key (`ca-app-pub-3940256099942544/...` only) | Còn 1 chuỗi thương hiệu gốc hoặc lộ Live AdMob/AdSense key (`ERR-20261124-003`) |
| **G09** | **Test Integrity & Zero-Stub Backend** | 0 `TODO`/`FIXME`/`PLACEHOLDER_RESPONSE` trong `Backend/src/routes.ts`; không sửa/skip assertion test để ép xanh | Phát hiện hàm rỗng, stub/mock giả, hoặc gian lận test |
| **G10** | **Workspace Memory & Governance** | Đủ `PROJECT_ERROR.md`, `UPDATETODOS.md`, `LEDGER_DOI_KHANG.json`; `validate-project-memory.mjs` & `verify.mjs` PASS; 0 hardcoded path (`ERR-20261124-004`) | Thiếu sổ cái, rò rỉ secret, hardcode path hoặc vi phạm chuẩn memory |
| **G11** | **CMS Left-Aligned Clean UI, Zero Icon Clutter & Deep Multi-Dimensional Analytics** | `.nav-item` căn trái (`justify-content: flex-start` / `text-align: left`, 0 `justify-content: space-between`), 0 `data-ico=` rác trong `<nav class="sidebar-nav">`, Playwright đo `labelRect.left - itemRect.left <= 24px`, Backend & Dashboard đủ 5 chiều sâu (`funnel`, `genreBreakdown`, `platformBreakdown`, `retention`, `audioAnalytics`) | Sidebar CMS dạt chữ sang phải, rác icon trang trí trong nav/bảng, Dashboard sơ sài (`ERR-20261125-007`) |
| **G12** | **Production Media Streaming (HLS `.m3u8`), Cloudflare R2 Delivery & Full Audio Player UX** | Có `Backend/src/hls.ts` (`#EXTM3U` & `#EXT-X-ENDLIST`), `Backend/src/r2.ts` (`AWS4-HMAC-SHA256` + Local R2 Mirror fallback), `routes.ts` phục vụ `application/vnd.apple.mpegurl`, `Accept-Ranges` (`206`), `/api/v1/admin/r2/`, `/api/v1/admin/audio/transcode-hls`, `/api/v1/audio/stream/`; Audio Player đủ 6 nút transport + 3 điều khiển seek/buffer + parser `.m3u8`; CMS có `r2StoragePanel` & UI transcode HLS | Audio player thiếu nút điều khiển hoặc thiếu trạng thái tải/buffer, không có HLS `.m3u8` / HTTP `206`, thiếu R2 + Mirror hoặc CMS không quản trị được R2/HLS |
| **G13** | **Inline SEO Slug Routing, Zero-Popup Detail, Hashtag Containment & Full SEO** | `Backend/src/routes.ts` phục vụ `/novel/`, `/sitemap.xml`, `/robots.txt`, `application/ld+json`, `rel="canonical"`; `store.ts`/`types.ts` triển khai `slug` (`storyBySlug`/`getStoryByIdOrSlug`); `index.html` & `app.js` mở chi tiết nội tuyến `view-story-detail` + `history.pushState` với `/novel/`; `styles.css` định nghĩa `.tag-chip { display: inline-flex }` | Chi tiết truyện mở bằng popup modal chết SEO, thiếu `/sitemap.xml`/`robots.txt`/JSON-LD/`canonical`, hoặc `<span class="tag-chip">` inline làm lệch chữ ra ngoài pill (`ERR-20261126-009`) |
| **G14** | **Full CMS CRUD (Categories + Story Types + Tags + Spacious Inline Chapter & Audio Studio) & Real Sliding Toggle Switch** | `Backend/src/routes.ts` có `/api/v1/admin/story-types` & `/api/v1/admin/tags` CRUD + persist chapter `audioUrl`/`hlsUrl`; `cms.html` & `cms.js` có `#chapterStudioCard` (inline rộng rãi, CẤM drawer `520px`), `#chAudioUrlInput` + `#chAudioPreviewPlayer`, `#taxonomySubTabs`, `.cms-switch` (`role="switch"`); cả `styles.css` & `cms.css` định nghĩa `[aria-checked="true"]` + `translateX` | Thiếu quản trị Story Types hoặc Tags, trình sửa chương nhét trong drawer `520px` chật hẹp, không nghe thử/lưu được `audioUrl`/`hlsUrl`, hoặc công tắc không trượt thật (`ERR-20261126-009`) |

---

## Post-Mortem Checklist: Tại Sao Kiểm Toán Regex Tĩnh Thất Bại & Bắt Buộc Chạy Thật — Bấm Thật — Soi Ảnh Thật

### Bài học thực tế (Sự cố V2.2 & V2.6 để lọt lỗi nghiêm trọng)
1. **V2.2 (`ERR-20261125-007`):** Audit 10 cổng báo PASS nhưng sidebar CMS bị `.nav-item { justify-content: space-between }` đẩy chữ dạt phải, icon rác dày đặc, Dashboard nông và thiếu hoàn toàn HLS `.m3u8` / Cloudflare R2.
2. **V2.6 (`ERR-20261126-008`, `ERR-20261126-009`):** Audit 12 cổng báo PASS nhưng kiểm nghiệm thật lộ 5 lỗi: (a) thanh đọc/audio dày `6px` + header `390px` bị cắt mép phải (bị `overflow: hidden` che mất khỏi `scrollWidth`), (b) bấm truyện mở popup modal chết SEO thay vì `/novel/<slug>`, (c) `<span class="tag-chip">` dạng `inline` làm chữ hashtag trượt khỏi khung pill, (d) công tắc không trượt tactile, và (e) trình sửa chương CMS bị bóp trong drawer `520px` thiếu quản trị Story Types & Tags.

### Danh mục kiểm tra Runtime BẮT BUỘC (Station 5 & Station 6 — `ACQ-20261126-009`)
- [ ] **1. Đo hình học DOM thật (Runtime DOM Geometry via Playwright):**
  - Sidebar `/cms`: `labelRect.left - itemRect.left <= 24px` cho mọi `.sidebar-nav .nav-item` và `document.querySelectorAll('.sidebar-nav [data-ico]').length === 0`.
  - Hashtag containment: mọi `.tag-chip` có `getComputedStyle(el).display === 'inline-flex'` và `el.scrollWidth <= el.clientWidth + 2`.
  - Micro-craft: reading progress hairline `<= 3px`, audio scrubber `3px/4px` + `12px` circular thumb, cover `3:4`.
  - Mobile `390×844`: `el.getBoundingClientRect().right <= window.innerWidth + 1` cho mọi nút/link hiển thị trong header (chống cắt mép phải) và `scrollWidth <= clientWidth`.
  - Chapter Studio CMS: `#chapterStudioCard textarea` đạt kích thước rộng rãi (`width >= 600px`, `height >= 360px`).
- [ ] **2. Bấm thật & Xác minh Persist (Real-Click & API Verification):**
  - Bấm card truyện $\rightarrow$ URL đổi sang `/novel/<slug>`, `#view-story-detail` hiển thị (0 popup modal), F5 reload giữ nguyên trang, `GET /sitemap.xml` & `GET /robots.txt` trả HTTP `200`, HTML chứa `rel="canonical"` và `application/ld+json`.
  - Bấm thật `.cms-switch[role="switch"]` $\rightarrow$ xác minh `aria-checked` đảo giá trị, thumb trượt bằng `translateX` và trạng thái giữ nguyên sau reload.
  - Thao tác CRUD thật trên cả 3 tab `#taxonomySubTabs` (Categories, Story Types, Tags), lưu chương kèm `#chAudioUrlInput` và kiểm tra `#chAudioPreviewPlayer`.
  - Kiểm tra mạng thật: `GET /api/v1/audio/stream/.../*.m3u8` trả HTTP `200` `application/vnd.apple.mpegurl`, `Range: bytes=0-1023` trả HTTP `206 Partial Content` + `Accept-Ranges: bytes`, `/api/v1/admin/r2/*` & `/api/v1/admin/audio/transcode-hls` hoạt động thật.
- [ ] **3. Soi ảnh chụp màn hình thật bằng mắt (Mandatory Visual PNG Review via `read_file`):**
  - Mở xem trực tiếp ảnh PNG thật của: Desktop `1440px`, Mobile `390px`, Inline Story Detail `/novel/<slug>`, Reader + Audio Player, `/cms` Dashboard & Sidebar, `/cms` Taxonomy & Chapter Studio (`#chapterStudioCard`), `/cms` R2/HLS, và Android (chụp bằng `adb pull`, CẤM PowerShell `>`).
  - Cấm tuyệt đối ký `VERIFIED_AND_ACCEPTED` chỉ dựa trên log text mà chưa đối chiếu ảnh render thật!

---

## Cấu trúc thư mục chuẩn
* `PHAN-BIEN/YEU-CAU-CHUNG-MINH/` — Agent 13 phát hành `CHALLENGE_<module>.md` & `.json` khi cần đòi bằng chứng.
* `PHAN-BIEN/BANG-CHUNG-XAC-MINH/` — Agent 0 & các Worker nộp `PROOF_<module>.md` & `.json` (log build/test/diff/ảnh chụp màn hình thật).
* `PHAN-BIEN/SO-CAI-DOI-KHANG/` — `LEDGER_DOI_KHANG.json` (sổ cái trạng thái từng module) & `AUDIT_SUMMARY.md` (báo cáo trình Chủ tịch Tony).
