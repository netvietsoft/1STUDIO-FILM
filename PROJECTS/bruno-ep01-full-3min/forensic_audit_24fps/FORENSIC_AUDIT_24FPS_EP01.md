# BÁO CÁO MỔ XẺ FORENSIC 24 FPS — `BRUNO & THE PIPS EP01 FULL 3 MIN`
> **Mục tiêu:** Băm toàn bộ bản Master `183.83s` thành **`4.412` khung hình (`24 fps`)**, đo định lượng từng frame và soi trực tiếp bằng mắt toàn bộ `25/25` cảnh (`125` khung hình nội cảnh + `36` khung hình biên chuyển cảnh 24fps + `12` khung hình đột biến + đối chiếu 1–1 với `BOARD_1` & `BOARD_2`) để chỉ thẳng **mọi điểm đúng, mọi điểm lệch/sai**, tìm **nguyên nhân gốc** và **chưng cất thành Luật Cứng + Mã Lỗi Tránh (`AF-ERR-88 → AF-ERR-95` & `ENG-ERR-89 → ENG-ERR-96`)** cho hệ thống `1STUDIO`.

---

## 1. Bằng Chứng Số Liệu 24 FPS & Bảng Điểm Thực Chất (Không Tô Hồng)

- **Nguồn phân tích:** [BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/output/BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4) (`183.83s`, `1920×1080`, `24/1 CFR`, `-14.07 LUFS`, `DECODE_EXIT=0`)
- **Kho khung hình 24fps đã băm:** `E:\1studio\PROJECTS\bruno-ep01-full-3min\forensic_audit_24fps\frames_24fps\` (**`4.412` ảnh JPG**, `561.44 MB`)
- **Dữ liệu đo định lượng 4.412 frame:** [forensic_24fps_telemetry.json](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/forensic_24fps_telemetry.json)
- **7 Bảng ảnh Forensic soi trực tiếp:**
  - [FORENSIC_SHOTS_001_005.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_SHOTS_001_005.jpg) · [FORENSIC_SHOTS_006_010.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_SHOTS_006_010.jpg) · [FORENSIC_SHOTS_011_015.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_SHOTS_011_015.jpg)
  - [FORENSIC_SHOTS_016_020.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_SHOTS_016_020.jpg) · [FORENSIC_SHOTS_021_025.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_SHOTS_021_025.jpg)
  - [FORENSIC_TRANSITIONS_24FPS.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_TRANSITIONS_24FPS.jpg) · [FORENSIC_TOP12_MOTION_SPIKES.jpg](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/boards/FORENSIC_TOP12_MOTION_SPIKES.jpg)

| Hạng mục kiểm định (24 FPS) | Điểm thực tế | Đánh giá thẳng thắn |
| :--- | :---: | :--- |
| **1. Kỹ thuật mã hóa & Khung hình (`24fps CFR`, đứng hình, vỡ frame)** | **`100 / 100`** | **`0` đoạn đứng hình (`frozenRuns=0`)** trên 4.412 frame, `0` chữ rác/watermark, `0` frame đen lỗi, âm thanh `-14.07 LUFS` chuẩn phát sóng. |
| **2. Nhận diện tổng thể Nhân vật chính (`Bruno`)** | **`82 / 100`** | Dáng gấu nâu, lông, mặt, khăn xanh, thắt lưng, ủng nâu giữ tốt (`24/25` cảnh nhận ra ngay), **NHƯNG** khóa thắt lưng bị biến dạng (chữ nhật ↔ bầu dục cao bồi), nút khăn xanh mất ở `SHOT_016`, tai sẫm nhỏ ở `SHOT_010`. |
| **3. Nhất quán Nhóm Nhân vật (`5 The Pips` & `5 Thùng Gỗ`)** | **`48 / 100`** | **YẾU NHẤT:** Quân số nhảy loạn (`0, 1, 4, 6, 7` con thay vì cố định `5`), bị thu nhỏ cỡ con chuột (`SHOT_012, 014`), trang phục **sai so với `BOARD_1`** (sinh khăn đỏ quanh cổ thay vì vòng cổ tay đỏ, mất dép vỏ cây, mất mắt vàng ở đa số cảnh!). |
| **4. Nhất quán Đạo cụ chính (`Đũa phép`, `Bóng hồng sao vàng`)** | **`64 / 100`** | Quả bóng hồng sao vàng **rất ổn định** (`SHOT_014..025`); ngược lại **Cây đũa phép lỗi nặng**: mất hẳn đũa ở `SHOT_014`, nhân đôi thành 2 cây ở `SHOT_022`, đảo tay trái↔phải trong cùng shot (`SHOT_001, 002, 013, 016`), biến thành gậy khổng lồ/cành cây cụt đá hổ phách (`SHOT_007, 021, 023, 024`). |
| **5. Cố định Bối cảnh (`Ranger Cabin` & `Pine Clearing`)** | **`56 / 100`** | Bãi cỏ rừng thông ngoài trời khá ổn (`~75%`), **NHƯNG Nhà gỗ Hồi 1 (`SHOT_001..008`) bị xoay/đảo đồ đạc liên tục (`~35%`)**: cửa sổ & lò sưởi đảo trái↔phải, ghế bành đỏ và bánh mật ong tự biến mất rồi xuất hiện lại! |
| **6. Độ mượt Chuyển cảnh 24fps & Cân màu Liên cảnh** | **`58 / 100`** | Áp `0.25s xfade` lên **mọi** vết cắt nội cảnh gây **bóng ma phơi sáng kép 4–6 frame (`-19.3%` độ nét)**; lộ rõ sốc sáng (`ΔLuma = -31.85` ở `007→008`) và nhảy nhiệt độ màu (`ΔWarmth = +22.61` ở `024→025`, `SHOT_018` bị xanh lạnh `40.31`). |

> **KẾT LUẬN TỔNG QUAN:** Bản Master đạt **100% chuẩn kỹ thuật phát sóng & mạch truyện đủ 25/25 cảnh**, nhưng **hình ảnh KHÔNG CỐ ĐỊNH hoàn toàn ở cấp độ Studio 95%+** vì **1 nguyên nhân cốt lõi số 1 (`AF-ERR-88`)**: *đã gen khóa đủ 6 bộ Tài sản Tiền Kỳ trên ổ cứng (`BOARD_1/2/3`), nhưng khi gửi sang Google Flow lại chạy **Text-to-Video (chỉ gửi chữ)** mà **chưa đính kèm trực tiếp ảnh `Ingredients / Start Keyframe` vào UI của Veo 3**!*

---

## 2. Bảng Mổ Xẻ Chi Tiết Từng Cảnh (`SHOT_001 → SHOT_025` · Theo Khung Hình 24 FPS)

| Shot | Khung hình (`24fps`) | Luma / Warmth | Nhân vật & Quân số | Đạo cụ & Bối cảnh | Lỗi lệch/sai phát hiện được (Kèm số Frame) |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **`001`** | `f0001–f0183` | `81.3 / 77.6` | Bruno: **Tốt** | Rương + đũa + cabin cửa sổ trái: **Tốt** | **Đảo tay cầm đũa:** `f0052` cầm tay trái → `f0092` nhảy sang tay phải trong cùng 8s. |
| **`002`** | `f0178–f0360` | `79.6 / 71.6` | Bruno: Mặt tốt; **khóa thắt lưng biến dạng** | Táo → Bánh mật ong: **Tốt** | `f0190` khóa thắt lưng thành **bầu dục cao bồi** (lệch `BOARD_1`); đũa đảo tay trái (`f0190`) → tay phải (`f0308`); tự mọc thêm cửa xanh sau lưng. |
| **`003`** | `f0355–f0537` | **`62.1`** / `63.5` | Bruno: **Tốt** | Ghế gỗ → Ghế nhung đỏ | **Cắt cảnh ngầm (`f0406→f0446`):** Veo tự cắt đổi góc làm **cửa sổ dịch chuyển từ trái sang phải**; tối tụt `-17.5` luma; **bánh mật ong từ `SHOT_002` biến mất**. |
| **`004`** | `f0532–f0714` | `77.5 / 82.0` | Bruno: **Tốt** | Chổi bay: **Tốt**, nhưng xuất hiện **2 cây chổi** (`f0544`) | **Reset toàn bộ bố cục phòng:** Ghế nhung đỏ `SHOT_003` biến mất, đổi thành ghế caro xanh bên trái; lò sưởi ra giữa tường sau; nhảy `+18.5` warmth. |
| **`005`** | `f0709–f0892` | `94.0 / 64.2` | Pips: **5 → 6 → 5 con** (`f0800` **nhân bản thành 6 con!**) | Đũa ở mép phải biến thành **đũa ngôi sao vàng** (`f0721`) | **Đụng độ từ khóa (`AF-ERR-95`):** Toàn bộ Pips đeo **khăn đỏ quanh cổ** thay vì vòng cổ tay đỏ; mất dép vỏ cây; đột biến `MAD f0805 = 12.33` lúc sinh thêm con thứ 6! |
| **`006`** | `f0887–f1069` | `81.6 / 81.9` | Bruno: **Tốt** | Ghế đỏ + bánh mật ong + đũa đều xuất hiện lại đẹp | Lệch kịch bản nhẹ (Bruno ngồi bàn thay vì nằm ghế đỏ); nhảy `+17.7` warmth so với `SHOT_005`. |
| **`007`** | `f1064–f1246` | **`105.3`** / `60.9` | Pips: **Đúng 5 con** | Đũa phép bị **kéo dài thành cây sào khổng lồ** (`f1155`) | Vẫn đeo **khăn cổ đỏ** + giày nâu (sai `BOARD_1`); **sốc sáng `+23.7` luma / `-21.0` warmth** so với `SHOT_006`. |
| **`008`** | `f1241–f1423` | `73.4 / 77.6` | Pips: **5 → dịch chuyển tức thời** | Ghế gỗ thường thay cho ghế nhung đỏ | **LỖI LOGIC KHÔNG GIAN NẶNG:** `f1253` Pips trên bệ cửa sổ → `f1292` nhảy xuống sàn dưới chân Bruno → `f1372` **4 Pips tự hiện lại trên cửa sổ bên TRÁI trong khi Bruno chạy sang cửa bên PHẢI ngược hướng!** Tụt **`-31.85` luma** (mạnh nhất phim!). |
| **`009`** | `f1408–f1590` | `103.7 / 62.4` | Pips: **5 → 6 (`f1460`) → 4 (`f1578`)** | Rừng thông sáng rõ, đũa hổ phách tốt | **Mất sạch phụ kiện đỏ & dép** trên cả đàn Pips (trần trụi màu xanh!); quân số tăng lên 6 rồi tụt còn 4. |
| **`010`** | `f1585–f1768` | `103.5 / 63.6` | **Chỉ còn 1 Pip** (thiếu 4 con!); Bruno tai nhỏ viền đen | Đôi ủng nhảy tóe tia vàng: **Tốt** | Mất 4 chú sóc còn lại; 1 chú sóc bên trái đeo cả khăn cổ đỏ lẫn vòng cổ tay đỏ. |
| **`011`** | `f1763–f1945` | `107.5 / 62.9` | Pips: **5 (`f1775`) → 4 con (`f1814–f1933`)** | Tảng đá xám trái + khúc gỗ rêu phải: **Rất chuẩn!** | Mất 1 chú sóc giữa shot; mất sạch phụ kiện đỏ & dép trên Pips. |
| **`012`** | `f1940–f2122` | `86.6 / 59.5` | Pips: **5 (`f1952`) → 4 con TÍ HON (`f2031`)** | Khúc gỗ rêu tốt; **`f2031` đũa biến thành chiếc lá vàng rồi mọc lại thành gậy (`f2070`)!** | **CẮT CẢNH NGẦM MẠNH NHẤT PHIM (`MAD f2014 = 16.33`, `6.2×`):** Veo tự cắt góc, thu nhỏ Pips còn `1/8` chiều cao Bruno, tụt `-20.9` luma! |
| **`013`** | `f2117–f2299` | `104.3 / 76.0` | **0 Pips** (thiếu toàn bộ 5 con!) | Khóa thắt lưng biến thành **bầu dục cao bồi** (`f2168–f2287`) | **Cắt zoom ngầm (`f2168→f2208`)** kèm **đảo đũa tay phải → tay trái**; không thấy 5 chú sóc chạy trốn như kịch bản. |
| **`014`** | `f2294–f2476` | `100.1 / 67.4` | **7 con Pips SIÊU NHỎ** (`f2306`, cỡ con chuột!) rồi biến mất sạch (`f2385`) | **MẤT HẲN CÂY ĐŨA PHÉP TRÊN TAY BRUNO!** | **LỖI ĐẠO CỤ NẶNG NHẤT:** Bruno đứng tay không gãi đầu trong toàn bộ `f2306–f2464`, tảng đá tự nổ thành bóng hồng! Quân số Pips thành 7 con siêu nhỏ. |
| **`015`** | `f2471–f2653` | `107.1 / 71.2` | **Đúng 5 Pips** + Bruno rất chuẩn | Bóng hồng + đũa phép tay phải: **Rất tốt** | Pips vẫn đeo khăn cổ đỏ (không phải vòng tay); đầu đá hổ phách tan vào cầu lửa ở `f2641`. |
| **`016`** | `f2648–f2830` | `94.7 / 63.7` | Bruno **mất nút thắt khăn xanh** (`f2700–f2818`); 0 Pips trong khung | Đũa phép đảo tay phải (`f2660`) → trái (`f2778`); khóa thắt lưng biến dạng | **Cắt cảnh ngầm (`MAD f2726 = 16.46`, `3.3×`)** đổi cỡ cảnh và đảo tay cầm đũa giữa shot. |
| **`017`** | `f2825–f3007` | `100.0 / 53.9` | **Đúng 5 thùng gỗ xanh** | Khói trắng + bóng hồng sao vàng: **Rất tốt** | Sạch, rõ nét; cuối shot `f2995` bắt đầu bị bóng mờ Bruno từ `0.65s dissolve`. |
| **`018`** | `f2993–f3175` | `80.1` / **`40.3`** | Thùng gỗ: **4 (`f3005–f3084`) → 5 thùng (`f3124`)** | Bruno + đũa tay trái: **Rất tốt** | **Tụt nhiệt độ màu xanh lạnh nhất Hồi 3 (`warmth=40.31`, `-13.6` vs `017`, `-18.1` vs `019`)**; thùng thứ 5 tự mọc thêm lúc đi sang phải! |
| **`019`** | `f3170–f3352` | `87.6 / 58.4` | Thùng gỗ: **5 (`f3182–f3261`) → 4 thùng (`f3300–f3340`)** | Bóng hồng ở bên TRÁI, thùng đẩy **Phải → Trái** | **ĐẢO TRỤC 180° SO VỚI `SHOT_020`!** Thùng phình to gấp `3×` kích thước ở `SHOT_018`; mất 1 thùng ở `f3300`. |
| **`020`** | `f3347–f3529` | `80.5 / 56.8` | **Đúng 5 thùng gỗ xanh** | Bóng hồng bị đẩy **Trái → Phải** tung bụi rất đẹp | Khớp hướng bay vào `SHOT_021`, nhưng đảo ngược trục chuyển động 180° so với `SHOT_019` ngay trước nó. |
| **`021`** | `f3524–f3706` | `91.3 / 64.9` | Bruno + **Đúng 5 thùng gỗ** góc phải | Bóng đập bụng + đũa xoay bay lên trời: **Rất tốt** | Đầu đá hổ phách sáng ở `f3536` biến mất thành cành cây trơn ở `f3694`. |
| **`022`** | `f3701–f3883` | `96.5 / 75.3` | Bruno biểu cảm hốt hoảng: **Rất tốt** | Hào quang hồng vàng đẹp | **NHÂN BẢN ĐŨA PHÉP (`f3832–f3871`):** Một cây đũa rơi bên trái (`f3792`), rồi mọc thêm **cán đũa thứ 2** ở mép dưới bên phải! |
| **`023`** | `f3878–f4061` | `93.6 / 66.8` | Bóng hồng Bruno mọc mặt cau có: **Rất duyên & mượt** | Khói phép hồng + đường mòn khớp `SHOT_022` | Đũa phép rơi trên cỏ bên trái **mất đầu đá hổ phách** (thành cành cây khô). |
| **`024`** | `f4056–f4238` | `94.5` / **`51.6`** | **5 thùng → Đúng 5 Pips** (có cả vòng tay đỏ + dép vỏ cây!) | **Đũa phình thành gậy mục đồng cao 2m cắm đất không đầu đá!** | **Cắt cảnh ngầm (`MAD f4231 = 15.56`):** 0.3s cuối tự cắt làm **cây gậy dịch chuyển tức thời từ PHẢI sang TRÁI**; tụt màu lạnh `51.6` tạo cú nhảy **`+22.61` warmth** (lớn nhất phim!) sang `SHOT_025`. |
| **`025`** | `f4233–f4412` | `101.6 / 74.2` | **Đúng 5 Pips** + bóng Bruno cau có: **Đẹp chuẩn Pixar!** | Đũa phép có lại đầu đá hổ phách sáng đẹp | Vẫn đeo khăn cổ đỏ (kèm dép vỏ cây đúng `BOARD_1`); fade-to-black cuối phim mượt (`f4408`). |

---

## 3. Phân Tích Chuyên Sâu Biên Chuyển Cảnh 24 FPS (`FORENSIC_TRANSITIONS_24FPS.jpg`)

Khi bổ 6 khung hình liên tiếp @ `24 fps` tại các điểm chuyển cảnh, ta thu được bằng chứng định lượng cực rõ:
1. **Lạm dụng `xfade 0.25s` (6 frame) cho cắt nội cảnh gây bóng ma phơi sáng kép (`-19.3%` độ nét):**
   - `SHOT_001 → 002 (f0180–f0181)`: Hai khuôn mặt Bruno đè bóng mờ lên nhau.
   - `SHOT_004 → 005 (f0711–f0712)`: Thân hình Bruno đè mờ trực tiếp lên 5 chú sóc như slide PowerPoint!
   - `SHOT_013 → 014 (f2296–f2297)`: Cận mặt Bruno đè mờ lên cảnh toàn 7 chú sóc tí hon!
2. **Nơi `xfade` phát huy hiệu quả điện ảnh thực sự (`SHOT_022 → 023`, `f3878–f3883`):** Khi hai đầu có **lớp khói/tia sáng phép thuật che phủ**, `0.25s xfade` nối liền không tì vết!
3. **Nơi cần `Cut-on-Action` (0-frame hard cut) + `J/L-Cut` âm thanh:** Toàn bộ các vết cắt đổi góc máy trong cùng bối cảnh (`001→002`, `004→005`, `013→014`, `018→019`...) nếu cắt dứt khoát 0-frame đúng nhịp động tác kèm nối cầu âm thanh `0.25–0.40s` + Bus 2/3 liên tục sẽ **sắc nét hơn gấp 10 lần và hết sạch bóng ma**!

---

## 4. 8 Bài Học & Mã Lỗi Mới Chưng Cất Vào Hệ Thống `1STUDIO` (`AF-ERR-88 → AF-ERR-95` / `ENG-ERR-89 → ENG-ERR-96`)

| Mã AI Film | Mã Code Engine | Tên Lỗi / Nguyên Nhân Gốc | Luật Cứng Chống Tái Phạm |
| :---: | :---: | :--- | :--- |
| **`AF-ERR-88`** | **`ENG-ERR-89`** | **Hội Chứng "Tiền Kỳ Giấy" (Gen 6 Bộ Tài Sản Nhưng Vẫn Bắn Text-Only T2V)** | Cấm chỉ lưu sheet Tiền kỳ để ngắm rồi gửi Text-Only Veo 3. Mọi shot phim sản xuất BẮT BUỘC truyền **Ảnh Tham Chiếu (`Ingredients to Video` / `Frames to Video — Start Keyframe`)** từ `BOARD_1/2/3` trực tiếp vào UI/API model video! Nâng cấp `Claude to Flow v1.6.0` hỗ trợ auto-attach `referenceImages[]`. |
| **`AF-ERR-89`** | **`ENG-ERR-90`** | **Loạn Quân Số Nhóm (`N >= 4`) & Sụp Tỉ Lệ Khổng Lồ–Tí Hon** | Model khuếch tán video từ chữ không giữ được chính xác `N >= 4` (5 con nhảy `0/1/4/6/7`, thu nhỏ `1/10`). Bắt buộc **khóa quân số & tỉ lệ chiều cao thật bằng ảnh Start Keyframe (`I2V`)** trước khi gen chuyển động; kiểm đếm quân số tại `START/MID/END` của từng clip. |
| **`AF-ERR-90`** | **`ENG-ERR-91`** | **AI Tự Cắt Cảnh Ngầm Trong Clip 8s (`Unprompted Internal Jump-Cut`)** | Do nhồi 2–3 nhịp hành động/đổi góc vào 1 prompt 8s (`SHOT_003, 012, 013, 016, 024`). Áp **Luật 1 Nhịp / 1 Cú Máy Liền Mạch** (`Single continuous unbroken take, no internal cuts, locked camera`) + chạy **24fps MAD-Spike Gate** (`MAD > 3.0×` median → cắt đuôi nếu ở cuối, gen lại nếu ở giữa!). |
| **`AF-ERR-91`** | **`ENG-ERR-92`** | **Quên Đạo Cụ Chính, Đảo Tay Giữa Shot & Nhân Bản Đạo Cụ** | `SHOT_014` mất sạch đũa, `SHOT_022` mọc 2 cây đũa, `SHOT_001/002/013/016` đảo tay cầm, `SHOT_007/024` phình thành sào/gậy cụt đá. Bắt buộc ghi rõ **tay cầm cố định & kích thước thật** (`40cm wand held firmly in RIGHT paw throughout`), kiểm định `propCount == 1` qua 3 frame `START/MID/END`. |
| **`AF-ERR-92`** | **`ENG-ERR-93`** | **Bẫy Bóng Ma Phơi Sáng Kép Do `0.25s xfade` Mọi Vết Cắt Nội Cảnh** | Cấm rải `xfade` đều tay lên mọi vết cắt đổi góc máy (gây tụt `-19.3%` độ nét, bóng ma 4–6 frame kiểu PowerPoint). **Nội cảnh:** dùng **Hard Cut-on-Action (0 frame)** + **J/L-Cut âm thanh `0.25–0.40s`** + nhạc/ambience liền; **chỉ dùng `xfade`** khi có khói/tia sáng/match-cut; **chỉ dùng `dissolve 0.5–0.7s`** khi đổi Hồi/Bối cảnh/Thời gian! |
| **`AF-ERR-93`** | **`ENG-ERR-94`** | **Sốc Sáng & Nhảy Nhiệt Độ Màu Liên Cảnh (`ΔLuma > 15`, `ΔWarmth > 15`)** | Cấm áp 1 bộ lọc `eq=` cố định cho cả 25 clip AI. Bắt buộc thêm bước **Auto Shot-Matching Color Grade** trong hậu kỳ Local: đo `lumaMean` & `R-B warmth` từng clip theo từng Hồi, tự kéo các clip lệch quá `±10` về đúng trục sáng/ấm của Hồi trước khi ghép! |
| **`AF-ERR-94`** | **`ENG-ERR-95`** | **Đảo Trục 180° Hướng Chuyển Động & Đảo Layout Nội Thất** | `SHOT_008` chỉ trái chạy phải, `SHOT_019→020` đảo hướng đẩy bóng, Cabin đảo cửa sổ trái↔phải. Bắt buộc khóa **Vector Hướng Màn Hình (`LEFT→RIGHT` / `RIGHT→LEFT`)** trong mọi chuỗi rượt đuổi + đính kèm ảnh góc máy nền `BOARD_2` cho nội thất. |
| **`AF-ERR-95`** | **`ENG-ERR-96`** | **Đụng Độ Ngữ Nghĩa Từ Khóa Trang Phục (`Wardrobe Keyword Collision`)** | Dùng chung danh từ `"bandana"` cho 2 vị trí (`green neck bandana` của Bruno và `red bandana wristbands` của Pips) khiến model ưu tiên đeo **khăn đỏ quanh cổ** cho cả 5 Pips! Cấm tuyệt đối trùng danh từ trang phục giữa các nhân vật — dùng từ đơn nghĩa (`red cloth wrist-cuffs`, `red sweatbands`). |

---

## 5. Lộ Trình Nâng Cấp Ngay Cho Tập 01 V2 / Tập 02 (Đạt Chuẩn `95+/100`)
1. **Nâng cấp `Claude to Flow v1.6.0`:** Thêm cơ chế tự đính kèm file ảnh `Ingredients` / `Start Frame` (`<input type="file">`) trên giao diện Google Flow trước khi bấm Generate → diệt dứt điểm `AF-ERR-88, 89, 91, 94` ngay từ nguồn!
2. **Nâng cấp `local-post-produce` V3:** (a) Đổi vết cắt nội cảnh sang **Cut-on-Action (0-frame)** + J/L-Cut âm thanh, chỉ giữ `xfade` cho cảnh khói/phép và `dissolve` cho ranh giới Hồi (`AF-ERR-92`); (b) Bật **Auto Per-Act Luma & White-Balance Matching** (`AF-ERR-93`).
3. **Tích hợp `24fps Forensic Gate` vào `flow-ctl.mjs`:** Tự động chạy `analyze_24fps_forensic.py` sau khi ghép để báo ngay bất kỳ clip nào có `MAD spike > 3×` (`AF-ERR-90`) hoặc `ΔLuma / ΔWarmth > 15` (`AF-ERR-93`) trước khi bàn giao!
