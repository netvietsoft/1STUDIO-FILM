# BÁO CÁO ĐỐI CHIẾU PHÁP Y 24FPS: V2 IMAGE-ANCHORED CINEMA MASTER vs V1 TEXT-ONLY

- **Tập phim:** `BRUNO & THE PIPS — Tập 01 V2: Cây Đũa Phép Phản Chủ`
- **File Master V2:** `E:\1studio\PROJECTS\bruno-ep01-full-3min\v2_master\output\BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4`
- **Thông số kỹ thuật V2 Master:** `189.25s (3m 09s)` | `1920×1080` | `24/1 CFR` | `yuv420p / bt709` | `48 kHz Stereo AAC 256 kbps` | **`-14.10 LUFS` / `-1.24 dBTP` / `LRA 6.5`** | `212.77 MB` | **`DECODE_EXIT=0` (`4,542` khung hình)**
- **Dự án Google Flow V2 độc lập:** `https://flow.google.com/project/e80d0d3f-f7cd-4d9f-be05-b8bede4cdac9`
- **Extension sử dụng:** `Claude to Flow v1.6.16–v1.6.17` (CDP `DOM.setFileInputFiles` + Cache-First kho `Tệp tải lên` + khóa chế độ `Thành phần` Ingredients-to-Video + bộ lọc lưới `Video`).

---

## 1. Bảng So Sánh Định Lượng Toàn Tuyến 24fps (V1 `4,412` Frames vs V2 `4,542` Frames)

| Hạng mục đo đạc (24fps Forensic Telemetry) | **V1 (Text-Only T2V)** | **V2 (Image-Anchored + 8 Luật Cứng)** | **Mức cải thiện** |
| --- | --- | --- | --- |
| **Ảnh Tiền kỳ đính kèm vào Flow (`AF-ERR-88`)** | `0 / 25` cảnh (`Tiền Kỳ Giấy`) | **`25 / 25` cảnh (`75` lượt neo ảnh, `0` lỗi)** | **`0% → 100%`** |
| **Cú cắt nhảy nội bộ ngoài ý muốn (`AF-ERR-90`)** | `4 / 25` cảnh (`001, 011, 014, 021`) | **`0 / 25` cảnh (`0%`)** | **Triệt tiêu 100%** |
| **Bóng ma PowerPoint trong cùng bối cảnh (`AF-ERR-92`)** | `-19.3%` sụt độ nét trên `22/24` mối nối | **`+2.44%` (`0%` bóng ma trên `21/21` cú Hard Cut 0f!)** | **Triệt tiêu 100%** |
| **Độ nhảy Luma TB cùng Hồi (`AF-ERR-93`)** | `10.56` | **`2.70`** | **Giảm 74.4% (êm hơn 3.9×)** |
| **Đỉnh nhảy Luma cực đại cùng Hồi (`AF-ERR-93`)** | `31.85` (chớp sáng gắt) | **`6.46`** (gần như vô hình) | **Giảm 79.7% (êm hơn 4.9×)** |
| **Độ nhảy Ấm màu TB cùng Hồi (`AF-ERR-93`)** | `11.00` | **`3.81`** | **Giảm 65.4% (êm hơn 2.9×)** |
| **Biên độ Luma Hồi 1 Cabin (`SHOT_001..008`)** | `[62.1, 105.3]` (rộng `43.2`) | **`[65.2, 73.3]` (rộng `8.1`!)** | **Thu hẹp 81.3% (ổn định 5.3×)** |
| **Độ ấm Hồi 3 Hoàng Hôn (`SHOT_018..025`)** | `[40.3, 75.3]` (chớp lạnh `SHOT_018`) | **`[62.8, 82.1]` (ấm hoàng hôn 100%)** | **Xóa sổ chớp lạnh Hồi 3** |
| **Lỗi va chạm danh từ "bandana" trên Pips (`AF-ERR-95`)** | Lỗi nặng (`005, 007, 025` đeo khăn cổ đỏ) | **`0 / 25` cảnh (`0%` khăn cổ, đúng vòng tay đỏ)** | **Triệt tiêu 100%** |
| **Lỗi quên đũa `SHOT_014` (`AF-ERR-91`)** | Tay không, mất đũa hoàn toàn | **Cầm chắc đúng 1 đũa đầu hổ phách 40cm trên tay phải** | **Khắc phục 100%** |
| **Lỗi đảo trục 180° đẩy bóng `SHOT_019/020` (`AF-ERR-94`)** | Đảo trục Phải → Trái | **Khóa chặt trục Trái → Phải xuyên suốt** | **Khắc phục 100%** |
| **Tỷ lệ lỗi gửi / thiếu cảnh (`AF-ERR-87`)** | Cần bù cảnh thiếu | **`0` lỗi gửi, `25/25` cảnh nguyên bản đạt ngay lượt đầu** | **`100% First-Pass`** |

---

## 2. Bằng Chứng Hình Ảnh Đã Soi Mắt Trực Tiếp

1. **Tổng quan 12 khung hình V2 Master 3 Hồi:** `v2_master/output/QC_V2_MASTER_3MIN_12FRAMES.jpg`
2. **Đối chiếu trực diện V1 (Trái/Đỏ) vs V2 (Phải/Xanh) trên 6 cảnh điểm nóng (`001, 005, 014, 018, 020, 025`):** `v2_master/forensic_24fps/V2_VS_V1_SIDEBYSIDE_BOARD.jpg`
3. **Soi từng khung 24fps (`-2f .. +2f`) qua các điểm nối chuyển cảnh V2 (Hard Cut 0f / Smoke Xfade 0.20s / Act Dissolve 0.65s):** `v2_master/forensic_24fps/V2_TRANSITIONS_24FPS_BOARD.jpg`
4. **Dữ liệu số 4,542 khung hình đầy đủ:** `v2_master/forensic_24fps/v2_vs_v1_metrics.json`

---

## 3. Kết Luận Kiểm Định (Agent 13 / Studio Sign-Off — Lịch Sử V2, Đã Bị Thu Hồi Bên Dưới)

- **VERDICT LỊCH SỬ (ĐÃ THU HỒI TẠI PHỤ LỤC V3.1):** ~~PASS TUYỆT ĐỐI (`10/10` Cổng kỹ thuật & liên tục điện ảnh)~~ — Kết luận này đã được chứng minh là **không chính xác** khi rà soát độc lập V3.1 (`F01`, `F10`, `F12`, `F02`).

---

## 4. V3.1 Correction Addendum (`2026-12-06` — Rút Lại Kết Luận "10/10 Tuyệt Đối" & Ghi Nhận Lỗi Thực Tế)

> **TRẠNG THÁI HIỆU CHỈNH V3.1:** Kết luận cũ **"PASS TUYỆT ĐỐI (`10/10`)"** và **"100% First-Pass"** bị **THU HỒI CHÍNH THỨC**. Báo cáo V2 gốc bên trên chỉ được giữ lại làm lịch sử truy vết (audit trail), **KHÔNG** còn hiệu lực làm chứng từ phát hành (`release PASS`).

1. **`F01` — Lỗi Đếm Nhân Vật `SHOT_005` (`6` Pips thay vì `5` Pips) → `FAIL — RETAKE REQUIRED`:**
   - **Bằng chứng soi mắt trực tiếp:** Quan sát trực tiếp ô phải hàng 2 (`V2 (Image-Anchored) SHOT_005`) trong ảnh đối chứng `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` (`SHA-256: a27f3029e515e05b9905a8ca4251536fea4f1c5c607926e4fe4844792e0f596d`) xác nhận có **6 chú Pips** cùng xuất hiện rõ ràng trong khung hình (2 trái trước bát táo, 2 sau bát táo, 1 sát mép phải bát táo, và 1 thêm ở góc phải gần chồng bánh mật ong).
   - **Đối chiếu yêu cầu & đối chứng dương:** Manifest `scenes_ep01_v2_25shots.json` dòng `71` yêu cầu cứng **`EXACTLY FIVE`** (`max_simultaneous_visible = 5`), và ảnh tiền kỳ đối chứng dương `assets/keyframes/key_005_pips_plot.jpg` (`SHA-256: ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198`) chỉ có đúng **5 chú Pips**.
   - **Phân loại lại:** `SHOT_005` chuyển từ `PASS` sang **`FAIL — RETAKE REQUIRED (CHARACTER_COUNT_EXCEEDED)`**. Mọi kết luận "25/25 nguyên bản đạt ngay lượt đầu" bị hủy bỏ. Lưu ý phạm vi: ảnh contact sheet chứng minh chắc chắn sự tồn tại của lỗi 6 Pips tại frame trích xuất; kiểm định toàn bộ chuỗi thời gian 8 giây của clip `SHOT_005` cần chạy trên video clip đầy đủ sau khi retake.
2. **`F10` — So Sánh V1/V2 Không Cùng Cấu Hình Detector & Sai Lệch Dung Lượng Chưa Ràng Buộc Hash:**
   - Detector V1 (`analyze_24fps_forensic.py`) chạy resize `160×90` với ngưỡng `maxMAD > max(10.0, median × 2.8)`, trong khi comparator V2 (`compare_v2_vs_v1.py` cũ) chạy `320×180` với ngưỡng `maxMAD > 26.0` & `ratio > 4.5` và **ghi cứng `"v1InternalJumpCuts": 4`**. Các tỷ lệ "% cải thiện" ở Mục 1 được tính trên hai cấu hình không tương đương (`INCOMPARABLE_CONFIG`) và cần chạy lại bằng detector thống nhất `TOOLS/film-core/quality/checks/technical.py` với cùng `policy_hash`.
   - Báo cáo này ghi master V2 dung lượng **`212.77 MB`**, trong khi `v2_post_production_report.json` hiện đang commit ghi **`164.14 MB`**, cả hai đều **không có `master_sha256`**. Do không ràng buộc hash, bằng chứng cũ ở trạng thái **`STALE` / `UNBOUND`** và không thể dùng để duyệt phát hành.
3. **`F02` & Chính Sách Thời Lượng V3.1 (`189.25s` vs `180s ±3%`):**
   - Thời lượng `189.25s` nằm ngoài khoảng mặc định đề xuất của policy `pilot-1080p-v1` (`174.6s – 185.4s`). Theo quy định V3.1, bản dựng legacy mang trạng thái **`REVIEW`** (chờ quyết định giữ brief `180s ±3%` để dựng lại hay xác nhận policy thời lượng mới), tuyệt đối không tự nới ngưỡng.
   - Thông số `DECODE_EXIT=0` và đọc `4,542` khung chỉ chứng minh phạm vi giải mã kỹ thuật, **không** chứng minh đúng số nhân vật, đúng thoại/giọng hay đạt phát hành.
4. **`F12` — Bất Nhất Timeline NLE XML Cũ:**
   - File `BRUNO_EP01_V2_PREMIERE.xml` cũ có sequence `<duration>4542</duration>` nhưng clip video cuối kết thúc tại frame `4540` (lệch `2` frame) và dùng overlap trần không có `<transitionitem>`. Pipeline V3.1 đã chuyển sang `edl-compiler.mjs` + `nle-export.mjs` chuẩn `0`-frame drift và có `<transitionitem>` thực.

