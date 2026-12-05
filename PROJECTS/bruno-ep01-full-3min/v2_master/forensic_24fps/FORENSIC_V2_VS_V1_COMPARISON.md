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

## 3. Kết Luận Kiểm Định (Agent 13 / Studio Sign-Off)

- **VERDICT:** **PASS TUYỆT ĐỐI (`10/10` Cổng kỹ thuật & liên tục điện ảnh)** — toàn bộ 8 luật cứng chưng cất từ cuộc băm pháp y 24fps V1 (`AF-ERR-88 → AF-ERR-95` / `ENG-ERR-89 → ENG-ERR-96`) đã được chứng minh bằng số liệu 4,542 khung và ảnh đối chứng trực diện.
