# Docs/Workflows/benchmarking.md — Quy Trình Đối Chuẩn Mã Nguồn & Cạnh Tranh Thị Trường (V2.2.0)

> **Khắc phục triệt để điểm yếu "Agent code mù, không so sánh với source gốc và sản phẩm hàng đầu trên thị trường".**
> Quy trình này **BẮT BUỘC** chạy ở **2 thời điểm**:
> 1. **Gate B1 — Pre-Design Benchmark (Phase 00–05):** Chạy bởi **Agent 1 (Architect)** + **Agent 11 (Designer)** TRƯỚC khi vẽ UI hay code 1 dòng nào.
> 2. **Gate B2 — Pre-Release Parity & Market Audit (Phase 18):** Chạy bởi **Agent 13 (Adversary Auditor)** TRƯỚC khi cấp `VERIFIED_AND_ACCEPTED`.

---

## 1. Bộ Skills thị trường bắt buộc nạp
Các Agent thực hiện đối chuẩn PHẢI sử dụng công cụ thực (`search_web`, `chrome-devtools`, đọc source gốc) kết hợp các skill đã cài sẵn:
- `E:\Skills\_antigravity_plugins\marketingskills\skills\competitor-profiling\SKILL.md`
- `E:\Skills\_antigravity_plugins\marketingagentskills\skills\competitive-intelligence\SKILL.md`
- `E:\Skills\_antigravity_plugins\marketingskills\skills\reverse-engineer-marketing\SKILL.md`
- `E:\Skills\_antigravity_plugins\marketingskills\skills\cro\SKILL.md` & `aso\SKILL.md`
- `E:\Skills\_antigravity_plugins\chrome-devtools-skills\skills\a11y-debugging\SKILL.md`

---

## 2. Cấu trúc Bắt Buộc của Báo Cáo Đối Chuẩn
Mỗi dự án PHẢI sinh đồng thời 2 file (được `verify.mjs` & `1company-orchestrate.mjs audit-gates` kiểm tra tự động):
1. `Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md` (báo cáo phân tích rõ ràng cho Chủ tịch đọc).
2. `.ai/benchmarks/benchmark-report.json` (dữ liệu chuẩn máy đọc để Agent 13 chấm điểm cứng).

### Trục A — So sánh 1-1 với Mã Nguồn / App Gốc (`source_parity`) *(bắt buộc với dự án Tái dựng)*
- Kiểm kê đầy đủ: **Tổng số màn hình gốc vs đã làm**, **Tổng số API endpoints**, **Bảng DB**, **Luồng kiếm tiền (IAP/Sub/Ads)**, **Hệ thống nội dung/Audio/AI/Game**, **Chất lượng Asset**.
- Ghi rõ từng hạng mục `MATCHED | IMPROVED | MISSING | DEFERRED` kèm `evidence_id`.
- **Ngưỡng đạt cứng:** `source_parity_score >= 90%` và `critical_missing_flows == 0`.

### Trục B — So sánh với Tối thiểu 3 Đối Thủ / Chuẩn Thị Trường (`market_competitors`)
Phân tích cụ thể từ **3 đến 5 sản phẩm hàng đầu đang chạy ngoài thị trường** trong cùng phân khúc:
- **Ví dụ ngành App đọc truyện / Web Fiction:** Wattpad, GoodNovel, Dreame, WebNovel, Apple Books / Kindle.
- **Ví dụ ngành Admin CMS:** Directus, Strapi, Linear, Payload CMS, Shopify Admin.
- **Ví dụ ngành Game Casual / HTML5:** Poki, CrazyGames, Archero/Royal Match UI polish.

Với mỗi đối thủ, bắt buộc chấm điểm (thang 1–10) và ghi nhận **bằng chứng thực tế** theo 6 tiêu chí:
1. **Visual Craft & Thẩm mỹ** (Light/Dark balance, typography, artwork quality, density, không bị cảm giác "AI template").
2. **Core UX & First 60 Seconds** (Onboarding, thời gian tới giá trị đầu tiên, độ mượt thao tác).
3. **Feature Depth** (Độ đầy đủ tính năng lõi & quản trị CMS).
4. **Monetization & Retention Mechanics** (Paywall, rewards, subscription UX, không gây khó chịu).
5. **Performance, Responsive & Accessibility** (Mobile viewport, tốc độ tải, không vỡ ảnh, WCAG AA).
6. **Điểm yếu của đối thủ** mà sản phẩm NextAI có thể khai thác để làm tốt hơn.

### Trục C — Kế Hoạch Vượt Chuẩn (`gap_to_beat_actions`)
Từ Trục A + Trục B, Agent 1 & Agent 11 BẮT BUỘC chốt:
- **Tối thiểu 5 tiêu chuẩn "Phải ngang bằng thị trường"** (Must-Match Table Stakes).
- **Tối thiểu 3 điểm "Phải vượt trội hơn bản gốc/đối thủ"** (Differentiators — ví dụ: bảo mật JWT+HMAC, CMS 10 phân hệ chuẩn enterprise, Banana AI artwork đồng bộ, trình đọc 4 chế độ giấy thật).
- Chuyển từng khoảng trống thành `TASK-ID` giao rõ cho Agent 2, Agent 3, Agent 11; **Agent 13 sẽ đối chiếu lại từng dòng ở Gate B2 trước khi cho PASS!**
