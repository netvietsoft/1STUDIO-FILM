# CẨM NANG LÀM PHIM BẰNG AI — CHƯNG CẤT THỰC CHIẾN TỪ 17 VIDEO

> **Nguồn nghiên cứu:** Fanpage **Jolie Mê Xem Phim** (`https://www.facebook.com/Joliemexemphim`, từ link `https://www.facebook.com/share/1Dt9kSvfMp/`)
> **Phạm vi dữ liệu đã xử lý:** **17 video hướng dẫn & demo làm phim AI** (bỏ qua 1 tập phim dài 38 phút *Phần 1 - Tôi là Xuali*) · **62.122 khung hình băm ở đúng 24 hình/giây** (`frames_24fps/`) · **314 cảnh ảnh phân tách & 31 bảng storyboard** (`scenes/`) · **17 file audio MP3/WAV** (`audio/`) · **17 bộ phụ đề SRT/VTT/TXT Whisper** (`subtitles/`) · **17 hồ sơ phân tích từng video** (`analysis/`).
> **Nguyên tắc chưng cất:** Đã lọc bỏ 100% đoạn câu tương tác (*"comment 333/666"*, lời dẫn lặp), đính chính tiêu đề gắn nhầm trên Facebook bằng cách **soi trực tiếp khung hình thật & transcript**, và giữ lại nguyên văn các prompt, thông số kỹ thuật, sơ đồ công cụ và kết quả A/B test thực tế.

---

## 1. BẢN ĐỒ 17 VIDEO NGUỒN & PHÂN LOẠI GIÁ TRỊ THỰC CHIẾN

| # | Video ID | Thời lượng | Nhóm kỹ năng | Nội dung cốt lõi thực tế (đã xác minh từ ảnh + sub) | Mức độ giá trị |
| :-: | :--- | :---: | :--- | :--- | :---: |
| **#01** | `946900661435162` | `04:25` | Hạ tầng Local | **ComfyUI Local** (0 tốn điểm): lộ trình model (`SDXL/Flux2/Qwen-Edit`, `Wan 2.2 / LTX 2.3 / Wan 2.1`, `FlashVSR/SeedVR2`) + mẹo dùng **`RIFE VFI` chèn khung hình** khử giật 8fps sau giải mã VAE. | ★★★★★ |
| **#02** | `2140905429860884` | `07:51` | Hạ tầng Local | Hướng dẫn giao diện **ComfyUI** chi tiết: lưu/tải workflow, quản lý hàng chờ (Queue), theo dõi CPU/VRAM, cài/gỡ plugin (`ReActor` đổi mặt) & cài node đỏ bị thiếu qua `ComfyUI Manager`. | ★★★★☆ |
| **#03** | `1433788665430922` | `00:26` | Kiến trúc Pipeline | Minh họa trực quan một **ComfyUI Mega-Graph** chạy song song sinh hàng loạt 15+ cảnh nhân vật đồng nhất trong 1 đồ thị duy nhất. | ★★★☆☆ |
| **#04** | `1806574927225486` | `03:01` | Đạo diễn & Blocking | **Bí kíp Seedance AI kiểm soát vị trí đứng nhiều nhân vật** bằng **Ảnh Phác Thảo 2D góc 45°** (thay cho cắt frame video cũ hay nộm 3D) để render **song song nhiều góc máy cùng lúc**. | ★★★★★ |
| **#05** | `1617837407052937` | `03:42` | Motion / Explainer Code | **Quy trình 4 bước dùng Claude Opus / Codex tạo video hoạt hình không viết code tay**: Thư mục tham khảo → Prompt 3 phần → Phác thảo phân cảnh + GPT phản biện → Preview thấp rồi xuất HD + đóng gói Skill. | ★★★★★ |
| **#06** | `2263576834219737` | `01:33` | Đồng nhất nhân vật | **Đồng nhất phong cách nhiều nhân vật bằng Nano Banana 2**: bước bí mật **chuyển thành Line-Art 2D không chữ trước** rồi mới transfer style theo Ảnh 1 (kèm prompt nguyên văn). | ★★★★★ |
| **#07** | `1726221432352891` | `01:35` | Skill & Dựng cảnh | **Quy trình Skill-First (Thẩm mỹ vật thể khổng lồ)**: dùng file `Skill.md` sinh 10 nhóm prompt → lọc 10 ảnh HD đẹp nhất → sinh storyboard 30s (hard cut `2–3s`, mọi vật thể động, **giữ âm thanh thật & tắt BGM**). | ★★★★★ |
| **#08** | `1464385819142514` | `01:13` | Biểu cảm nhân vật | *(Lưu ý: FB ghi nhầm tiêu đề ComfyUI)* Thực tế là **LiblibAI Canvas Character Library**: tự tạo 3 góc nhìn + tăng chất lượng chân dung hòa ánh sáng + **chỉnh cảm xúc & cường độ cảm xúc** thoát mặt đơ. | ★★★★★ |
| **#09** | `913805985058905` | `01:56` | Reverse Prompt | **ComfyUI + Qwen 2.1 Reverse Prompt**: tách nhánh suy luận ngược prompt từ ảnh đẹp (`max_tokens=1024`, `temp=0.7`) → test 1MP → render 3MP đẹp hơn prompt chép tay. | ★★★★☆ |
| **#10** | `1163823599436646` | `04:26` | Tài sản nhân vật | **Tiến hóa Character Asset (Ảnh 4 ô vs Video Asset 10s chia đôi màn hình + giọng thật `.wav`)** trên Seedance 2.5 / Higgsfield & **A/B Test chi phí/hiệu quả cực kỳ trung thực**. | ★★★★★ |
| **#11** | `1477292764495465` | `01:37` | AI 3D & Game Stack | Demo game thủy mặc 3D dựng trong 24h với stack `Opus 5.5 + Flux 3 Max + GPT Image + Tripo (3D) + Blender + Three.js` — mở ra hướng dựng bối cảnh 3D làm nền cho phim AI. | ★★★★☆ |
| **#12** | `2187974889269903` | `02:50` | Xưởng phim Infinite Canvas | **Quy trình đầy đủ làm phim ngắn 5 phút của các "pháp sư Trung Hoa"** trên **SciCloud AGI Infinite Canvas**: Character Sheet sai số `<=5%`, kịch bản chia block 15s, **biểu đồ cảm xúc 5 phút**, Seedance + MiniMax H3 + MiniMax Music. | ★★★★★ |
| **#13** | `1991636778182493` | `00:29` | Hoạt hình 3D | Mẫu **Character Bible 1 trang chuẩn Pixar** (`KODA - Little Climber`): Bio + 7 ô màu + 4 góc toàn thân + 3 góc đầu + 6 biểu cảm + 3 tư thế hành động chạy Seedance 2.5 / Vidfield. | ★★★★★ |
| **#14** | `1403852568624012` | `04:49` | Hạ tầng Local | Cài đặt **Stable Diffusion WebUI (`sd-webui-aki-v4.9.1`)** + ControlNet local (0 cần mạng). *(Lưu ý: phần sau video lặp lại hướng dẫn 1 lần; tinh hoa chính là luật đường dẫn ASCII tuyệt đối).* | ★★★☆☆ |
| **#15** | `1794573641673296` | `00:40` | Mẫu nhịp dựng Trailer | Trailer siêu phẩm Douyin AI **"Quy Khư"** (40s / 15 cut ≈ 2.6s/shot): mẫu chuẩn leo thang quy mô từ Macro tế bào/côn trùng → Phòng thí nghiệm → Hoảng loạn → Hỏa lực → Toàn cảnh đại dịch. | ★★★★☆ |
| **#16** | `2568027460346761` | `00:18` | Motion Graphics | 6 phong cách Motion Graphics bằng code qua **Claude Opus Code**: hoạt hình 3D tối giản, 2D phẳng, bản đồ 3D isometric chỉ đường, biểu đồ số liệu chuyển động (kinetic typography). | ★★★★☆ |
| **#17** | `1032898476509018` | `02:18` | Phim ngắn xuyên không | **Tái tạo phim ngắn xuyên không trong 2 phút bằng TVDirect Canvas**: công thức vàng ghép **`Seedream 5.0` (nhân vật) + `Image 2.5` (bối cảnh siêu thực) + Chế độ Đạo diễn sửa hàng loạt góc máy**. | ★★★★★ |

---

## 2. HỆ SINH THÁI CÔNG CỤ LÀM PHIM AI 2026 (CHỌN ĐÚNG HỆ CHO TỪNG MỤC TIÊU)

### 2.1 Hai nhánh hạ tầng: Cloud Infinite Canvas (Tốc độ thương mại) vs Local Miễn Phí (Không giới hạn)

| Tiêu chí | Nhánh A: Cloud Infinite Canvas *(Phim ngắn thương mại, tốc độ cao)* | Nhánh B: Local Miễn Phí 100% *(Cày số lượng lớn, 0 tốn điểm, 0 kiểm duyệt)* |
| :--- | :--- | :--- |
| **Nền tảng cốt lõi** | **SciCloud AGI**, **Yimeng AI** (`yimengaigc.com/canvas`), **TVDirect**, **LiblibAI**, **Higgsfield**, **Vidfield** | **ComfyUI** (bản mở rộng/tích hợp sẵn 368–500 workflow), **Stable Diffusion WebUI** (`sd-webui-aki`) |
| **Model Tạo Ảnh** | **Seedream 5.0** (nhân vật hợp gu số đông), **Nano Banana 2** (chuyển nét & đồng nhất style), **Image 2.5 / Flux 3 Max** (bối cảnh siêu thực) | **Flux 2**, **Flux Klein**, **Z-Image-Turbo**, **Qwen-Image 2.1 / Edit**, **SDXL / SD 1.5** + **ControlNet** |
| **Model Tạo Video** | **Seedance 2.5 / 2.0**, **MiniMax H3**, **Kling**, **Claude Opus + Code/Remotion** (Motion Graphics & Explainer) | **Wan 2.2**, **LTX 2.3**, **Wan 2.1** (chạy cục bộ) |
| **Âm thanh & Hậu kỳ** | **MiniMax Music**, giữ âm thanh môi trường thực từ Seedance, ghép BGM riêng trong editor | **`RIFE VFI` (`rife47`/`rife49`)** chèn khung hình x2, **`FlashVSR` / `SeedVR2`** upscale 2K/4K, **`ReActor`** đổi mặt |
| **Phần cứng / Chi phí** | Không cần GPU mạnh; tốn điểm credit (cần tối ưu bằng quy trình 4-ô ảnh & bản phác thảo) | GPU NVIDIA từ **RTX 2060 / 3070+** (khuyến nghị VRAM 12–24GB cho Wan 2.2 / Flux); **chi phí 0 đồng** |

### 2.2 Công thức phối Model "Vàng" theo từng vai trò (Rút từ #06, #08, #12, #17)

> **Sai lầm lớn nhất của người mới:** Dùng 1 model duy nhất làm từ kịch bản, nhân vật, bối cảnh đến video.
> **Cách làm của studio thực chiến:** Ghép đúng model mạnh nhất cho từng mắt xích:

1. **Đạo diễn kịch bản & phân cảnh (`LLM Agent`):** Claude Opus / GPT (viết kịch bản theo block 15s + biểu đồ cảm xúc + kiểm tra lỗi phân cảnh chéo).
2. **Tạo nhân vật gốc (`Character Master`):** **Seedream 5.0** (gương mặt hợp thị hiếu, dễ chỉnh tạo dáng/trang phục) hoặc tạo 3D Character Bible.
3. **Đồng nhất phong cách nhiều nhân vật (`Style Lock`):** **Nano Banana 2** (chuyển 2D Line-Art trước → Transfer Style theo Ảnh 1).
4. **Tinh chỉnh gương mặt & cảm xúc (`Expression Fix`):** **LiblibAI Canvas** (nâng chất lượng chân dung hòa ánh sáng cảnh + thanh trượt chọn cảm xúc & cường độ).
5. **Tạo bối cảnh siêu thực (`Environment`):** **Image 2.5** / **Flux 3 Max** + tiền tố khóa phong cách ánh sáng (**Style Board**).
6. **Dựng video phân cảnh (`Video Gen`):** **Seedance 2.5** (đỉnh nhất về kiểm soát vị trí đứng qua ảnh phác thảo & đồng bộ thoại) / **MiniMax H3** / **Wan 2.2** (Local).
7. **Hậu kỳ mượt & sắc nét (`Post-Processing`):** **ComfyUI `RIFE VFI`** (chống giật 8fps → 16/24/48fps) + **`FlashVSR` / `SeedVR2`** (upscale) + **MiniMax Music / Editor** ghép nhạc nền riêng.

---

## 3. QUY TRÌNH 7 BƯỚC CHUẨN SẢN XUẤT 1 BỘ PHIM NGẮN AI (END-TO-END SOP)

Quy trình tổng hợp từ toàn bộ 17 video — áp dụng được cho cả phim người thật (Live-Action / Xuyên không / Cổ trang) lẫn hoạt hình 3D:

```mermaid
flowchart LR
  S1["1. Kịch bản & Nhịp cảm xúc<br/>(Block 15s + Guardrail)"] --> S2["2. Hồ sơ Nhân vật<br/>(4-ô / 3-góc + Đồng nhất Style)"]
  S2 --> S3["3. Bối cảnh & Style Board<br/>(Khóa ánh sáng, màu sắc)"]
  S3 --> S4["4. Sơ đồ vị trí 2D Sketch<br/>(Góc 45° toàn thân)"]
  S4 --> S5["5. Tạo Ảnh / Video Song Song<br/>(Nhiều góc máy cùng lúc)"]
  S5 --> S6["6. Soi & Sửa Biểu cảm / Chuyển động<br/>(Preview thấp -> Chế độ Đạo diễn)"]
  S6 --> S7["7. Hậu kỳ RIFE + Upscale + Audio<br/>(Giữ SFX thật + BGM riêng)"]
```

- **Bước 1 — Kịch bản phân cảnh chuẩn thời lượng:** Không viết văn kể chuyện dài dòng. Yêu cầu LLM đóng vai Đạo diễn viết **bảng phân cảnh chia theo từng đoạn 15 giây** (`0:00–0:15`, `0:15–0:30`...) kèm rõ: *cỡ cảnh, chuyển động máy quay, hành động, lời thoại, âm thanh môi trường, và đường cong cảm xúc*.
- **Bước 2 — Xây bộ Tài sản Nhân vật (Character Assets):** Tạo ảnh chuẩn **4 ô gọn gàng** (hoặc 3 góc chính diện/nghiêng 90°/sau lưng + 1 cận mặt trên nền xám trung tính `#3A3A3A–#4A4A4A`). Nếu phim có nhiều nhân vật từ nhiều nguồn → chạy bước **chuyển Line-Art 2D + đồng nhất Style bằng Nano Banana 2** (#06).
- **Bước 3 — Khóa Bối cảnh & Style Board:** Tạo ảnh bối cảnh trống (chưa có nhân vật) bằng Image 2.5 / Flux với cùng 1 tiền tố phong cách, hoặc chuẩn bị **1 tấm ảnh điện ảnh làm Style Board** (ví dụ ánh sáng trắng vô trùng kiểu *Alien: Covenant* trong #10) để mọi cảnh đồng nhất màu sắc.
- **Bước 4 — Khóa vị trí đứng nhiều nhân vật bằng Ảnh Phác Thảo 2D (#04):** Với bất kỳ cảnh nào có từ 2 nhân vật trở lên, tạo trước 1 **bản phác thảo nét chì 2D góc rộng 45°** đặt đúng các nhân vật vào trong bối cảnh trống.
- **Bước 5 — Render Song Song trên Infinite Canvas:** Nối dây `[Ảnh Nhân vật] + [Ảnh Bối cảnh trống] + [Ảnh Phác thảo 2D]` vào nhiều node tạo video cùng lúc (Toàn cảnh, Trung cảnh, Cận cảnh nhân vật A, Cận cảnh nhân vật B) — **tạo song song 1 lượt**, không cần đợi từng clip!
- **Bước 6 — Tinh chỉnh Đạo diễn & Biểu cảm:**
  - Nếu là hoạt hình/motion code (#05): xuất **bản phác thảo phân cảnh** → đưa cho AI thứ 2 (GPT/Claude) soi lỗi bố cục/góc máy → xuất **preview độ phân giải thấp** kiểm tra nhịp chuyển động → đạt mới render HD.
  - Nếu là phim nhân vật (#08, #17): dùng **Chế độ Đạo diễn (Director Mode)** chọn riêng các node cảnh lỗi để sửa hàng loạt góc máy; dùng **LiblibAI Portrait + Emotion Slider** cứu các cảnh mặt đơ/lệch sáng.
- **Bước 7 — Hậu kỳ & Âm thanh tách lớp:**
  - Khi gen video AI: luôn yêu cầu **giữ lại âm thanh môi trường thực (SFX/thoại)** và **KHÔNG tạo nhạc nền (No BGM)** để tránh nhiễu âm (#07, #10).
  - Video chạy local bị khựng 8fps → qua node **`RIFE VFI`** nội suy tăng gấp đôi khung hình + **`FlashVSR`/`SeedVR2`** upscale nét (#01).
  - Đưa vào phần mềm dựng phim ghép cắt nhịp cứng (`2–3s/shot` cho trailer/cảnh hành động, long-take cho cảnh cao trào cảm xúc) và lồng nhạc nền riêng (`MiniMax Music`).

---

## 4. KỸ THUẬT KHÓA ĐỒNG NHẤT NHÂN VẬT (4 BÍ KÍP CỐT LÕI)

### 4.1 Chuẩn tạo Character Sheet không lệch mặt (#10, #12, #13)
- **Sai lầm cũ (tháng 6):** Nhồi quá nhiều góc nhỏ (8–12 dáng) vào 1 ảnh → độ phân giải mỗi khuôn mặt quá bé, model video đọc sai ngũ quan.
- **Chuẩn Live-Action tối ưu (`SciCloud AGI` #12 & #10):**
  - Chỉ dùng **4 khung gọn gàng**: (1) Chính diện `0°` toàn thân, hai tay xuôi hoặc mở `15–20°`; (2) Nghiêng chính xác `90°` không xoay chéo; (3) Sau lưng `180°` đối xứng; (4) Cận mặt từ đầu đến thắt lưng (`45°` hoặc chính diện rõ từng sợi tóc & chất liệu vải).
  - **Khóa hình học:** Vẽ chung 1 đường chân trời/baseline dưới bàn chân; **sai số chiều cao đỉnh đầu giữa 3 góc không vượt quá 5%**; nền xám trung tính trơn `#3A3A3A–#4A4A4A` (cấm nền rối).
- **Chuẩn Hoạt Hình 3D 1 Trang (`KODA — Little Climber` #13):**
  - Gồm đúng 5 khối trên 1 nền trắng sạch: **(1) Thông số nhân vật** (`TYPE / PERSONALITY / BUILD / STYLE / AGE`), **(2) Bảng 7 chấm Color Palette**, **(3) 4 góc toàn thân** (Front / Side / 3/4 Hero / Rear) + **3 góc đầu**, **(4) 6 biểu cảm** (`Happy, Determined, Confused, Proud, Panicked, Dazed`), **(5) 3 tư thế hành động đặc trưng**.

### 4.2 Đồng nhất phong cách nhiều nhân vật bằng "Chiến thuật Line-Art 2D" (`Nano Banana 2` — #06)
Khi dàn diễn viên AI bị lệch kiểu (*người tả thực, người như game cũ, người hoạt hình*):
- **Vì sao KHÔNG nên lấy thẳng ảnh gốc nhân vật 2 đi style-transfer theo nhân vật 1?** Vì ánh sáng, chất liệu da và độ bóng của ảnh gốc 2 sẽ "đánh nhau" với phong cách ảnh 1 khiến kết quả chập chờn.
- **Giải pháp 2 bước cực ổn định:**
  1. Đưa nhân vật 2, 3... vào **Nano Banana 2**, ép chuyển thành **bản vẽ nét 2D đen trắng sạch hoàn toàn không có chữ** (xóa sạch ánh sáng/rendering cũ nhưng giữ nguyên 100% đường nét mặt, tóc, trang phục).
  2. Đưa **`[Ảnh 1: Nhân vật chuẩn phong cách]` + `[Ảnh 2: Bản vẽ nét 2D của Nhân vật 2]`** vào Nano Banana 2 để tô màu & render lại theo đúng chất liệu/ánh sáng của Ảnh 1, đồng thời khóa cứng không đổi mặt/tóc/kiểu áo và chỉ định rõ màu áo + màu mắt. Tạo mỗi lần 2 phương án để chọn tấm đẹp nhất.

### 4.3 Khắc phục 3 lỗi khiến nhân vật AI "nhìn là biết giả" (`LiblibAI` — #08)
Ba nguyên nhân gốc khiến nhân vật AI bị giả: **(1) Thiếu chi tiết vi mô trên da mặt, (2) Ánh sáng mặt không ăn khớp ánh sáng bối cảnh, (3) Biểu cảm cứng đơ hoặc la hét méo mặt.**
- **Quy trình khắc phục trên LiblibAI Canvas:**
  1. Chọn **Thư viện nhân vật (Character Library)** ở đáy canvas → tự sinh 3 góc nhìn + ảnh tham khảo cảm xúc.
  2. Nối dây ảnh nhân vật vào **Node Kịch bản** → sinh hàng loạt ảnh phân cảnh.
  3. Chọn từng ảnh phân cảnh có nhân vật → bấm **Điều chỉnh chất lượng chân dung** (tích 3 tùy chọn làm nét da/ánh sáng) để mặt nhân vật hòa tự nhiên vào ánh sáng phòng.
  4. Bấm **Điều chỉnh cảm xúc** → khoanh khuôn mặt → chọn đúng loại cảm xúc + **kéo thanh cường độ cảm xúc** thay vì gõ prompt chữ mù quáng.

### 4.4 So sánh thực chiến: Ảnh 4 Ô + File Giọng `.wav` vs Video Nhân Vật 10 Giây Chia Đôi Màn Hình (#10)
Video #10 công bố một kỹ thuật rất mới của **Higgsfield / Seedance 2.5**: dùng ảnh 4 ô + file giọng người thật `.wav` để sinh ra **1 clip Video Nhân Vật 10 giây chia đôi 16:9**:
- *Nửa trái:* Nhân vật xoay 360° toàn thân + cắt cận từng chi tiết (`4.5–6s` vai & độ bóng vải; `6–7.3s` tai & tóc mai; `7.3–8.6s` tay & tà váy; `8.6–10s` bàn chân & bóng đổ).
- *Nửa phải:* Cận mặt nói lời giới thiệu đồng bộ khẩu hình 100% với giọng `.wav`, không nhạc nền, không phụ đề.

> **KẾT LUẬN A/B TEST TRUNG THỰC VỀ CHI PHÍ/HIỆU QUẢ (#10):**
> - Trong thử nghiệm đặt song song cùng 1 prompt (cả cảnh đối thoại phòng trắng lẫn cảnh diễn tâm lý phòng tối), mức độ sống động và biểu cảm giữa **`[Ảnh 4 ô + Giọng .wav]`** và **`[Video Asset 10s]`** **chênh lệch rất nhỏ (~5%)**, trong khi dùng Video Asset làm tham chiếu **đốt điểm credit đắt hơn rõ rệt**.
> - **Khuyến nghị áp dụng:**
>   - **90% cảnh thông thường:** Dùng **`Ảnh 4 ô + File giọng .wav`** để tối ưu ngân sách.
>   - **10% cảnh phức tạp (nhiều nhân vật + nhiều đạo cụ):** Dùng **`Video Asset 10s`** để **gộp cả Hình ảnh + Giọng nói vào 1 slot tham chiếu duy nhất**, giúp model không bị phân tán sự chú ý khi số lượng slot ảnh tham chiếu bị quá tải.

---

## 5. KỸ THUẬT KHÓA VỊ TRÍ ĐỨNG & RENDER SONG SONG BẰNG ẢNH PHÁC THẢO 2D (`Seedance AI` — #04)

Đây là **một trong những kỹ thuật đạo diễn đắt giá nhất** trong cả bộ 17 video, giải quyết dứt điểm bài toán "nhân vật tự nhảy chỗ ngồi / đổi vị trí giữa các cảnh":

### 5.1 Vì sao 3 cách làm cũ đều thất bại?
1. **Cắt 1 frame từ video toàn cảnh đã render để làm ảnh tham chiếu cảnh sau:** Càng tham chiếu qua nhiều đời ảnh càng mờ, mặt nhân vật xuất hiện vết đốm loang lổ.
2. **Dùng ảnh mô hình nộm 3D (3D Director Mannequin):** Model video hay bị nhiễm chất liệu nhựa/nộm 3D đè vào nhân vật người thật.
3. **Render video toàn cảnh trước rồi ngồi chờ mới làm tiếp cảnh cận:** Tốn thời gian chờ đợi tuần tự; nếu góc toàn cảnh lỗi phải làm lại từ đầu.

### 5.2 Quy trình "2D Sketch Blocking" chuẩn (Chạy trên Yimeng AI Canvas / Seedance AI)
1. **Tạo Ảnh Phác Thảo Vị Trí Đứng (2D Pencil Sketch):** Đưa `[Ảnh bối cảnh trống]` + `[Các ảnh nhân vật]` cho AI vẽ ra 1 bức **tranh phác thảo đen trắng (chì/line-art)** đặt đủ toàn bộ nhân vật vào đúng chỗ ngồi/vị trí đứng mong muốn.
2. **3 Quy tắc vàng của Ảnh Phác Thảo:**
   - Bắt buộc vẽ ở **góc nhìn toàn cảnh 45 độ hiển thị toàn thân nhân vật** (không vẽ quá cận gây mờ nhân vật phía sau).
   - **Cỡ cảnh và góc phối cảnh của ảnh phác thảo phải gần như trùng khớp 1:1 với ảnh bối cảnh trống** — chỉ khác về phong cách vẽ (ảnh thật vs tranh phác thảo chì).
3. **Viết Prompt mô tả tường minh sơ đồ vị trí:** Đưa đồng thời **`[Ảnh phác thảo 2D]` + `[Ảnh bối cảnh trống]` + `[Ảnh từng nhân vật]`** vào Seedance, rồi giải thích rõ bằng chữ trong prompt: *ai ngồi ở vị trí trung tâm, ai bên trái #1/#2, ai bên phải #1/#2, góc máy hiện tại đang quay ai*.
4. **Hiệu suất đột phá:** Vì vị trí đứng đã được đóng đinh từ đầu bằng ảnh phác thảo, ta có thể **bấm render song song 3–5 góc máy (Toàn cảnh, Trung cảnh, Cận cảnh từng người) CÙNG MỘT LÚC** — tốc độ sản xuất tăng gấp 3–4 lần và **chất lượng ảnh giữ nguyên độ sắc nét gốc**!

---

## 6. KỸ THUẬT ĐẠO DIỄN, NHỊP CẮT DỰNG & CẢM XÚC ĐIỆN ẢNH

### 6.1 Biểu Đồ Đường Cong Cảm Xúc & Nhịp Quay Cho Phim Ngắn 5 Phút (`SciCloud AGI` — #12)

Khi viết kịch bản phim ngắn AI ~5 phút (chia thành 20 đoạn × 15 giây), áp dụng trực tiếp khung nhịp điện ảnh sau để giữ chân người xem từ đầu tới cuối:

| Khung giờ | Trạng thái cảm xúc | Nhịp cắt dựng & Chuyển động máy quay (Camera Pacing) |
| :---: | :--- | :--- |
| **`0:00 – 0:30`** | Kinh ngạc, nghi vấn | **Hook cực mạnh, cắt cảnh nhanh** (`强钩子、快速切换`) |
| **`0:30 – 1:15`** | Hồi hộp, lần theo dấu vết | **Đẩy máy chậm rãi (Slow Push-in)** (`缓慢推进`) |
| **`1:15 – 1:30`** | Ấm áp, hoài niệm | **Mềm mại, nhịp ổn định** (`柔和稳定`) |
| **`1:30 – 2:15`** | Biến cố đột ngột, kinh hoàng | **Tăng tốc bùng nổ** (`爆炸式加速`) |
| **`2:15 – 3:00`** | Áp bức, đứng trước lựa chọn | **Nhịp cắt như nhịp tim đập** (`心跳式节奏`) |
| **`3:00 – 3:45`** | Hy sinh, bi tráng | **Rượt đuổi dồn dập rồi dừng đột ngột (Sudden Freeze)** (`追逐后骤停`) |
| **`3:45 – 4:15`** | Đau thương, đồng cảm | **Cú máy dài (Long Take), rất ít cắt cảnh** (`长镜头、少剪辑`) |
| **`4:15 – 4:45`** | Thức tỉnh, tiếp nối | **Nhịp dần ổn định trở lại** (`节奏逐渐稳定`) |
| **`4:45 – 5:00`** | Kiềm chế, thăng hoa | **Kéo máy lùi chậm, tạo khoảng trống thị giác (Negative Space)** (`缓慢后拉、留白`) |

### 6.2 Công Thức Nhịp Dựng Trailer Sci-Fi / Hành Động 40 Giây (*Quy Khư* — #15)
- **Tốc độ cắt:** ~15 cảnh trong 40 giây (**trung bình `2.6 giây/cảnh`**).
- **Cấu trúc leo thang quy mô (Scale Escalation):**
  1. `0–10s` **Vi mô / Cận cực đại (Macro):** Tế bào biến dị → Con ngươi mắt thú → Cận mặt côn trùng khổng lồ.
  2. `10–16s` **Giải thích ngắn (Exposition):** Nhà khoa học trong đồ bảo hộ phán 1 câu gây sốc (*"Nó không chỉ lây nhiễm, nó đang viết lại mã gen vật chủ"*).
  3. `16–24s` **Nhân vật chính & Hỗn loạn:** Cận mặt nữ chính chuẩn bị trang bị → Máy quay cầm tay (handheld) chạy theo đám đông tháo chạy trong trung tâm thương mại.
  4. `24–40s` **Hỏa lực & Toàn cảnh đại chiến:** Cận nòng súng máy tóe lửa văng vỏ đạn → Toàn cảnh tường thành ngập biển quái vật + trực thăng nhỏ xíu (tạo cảm giác vĩ mô) → Chốt bằng cú nổ cầu lửa.

### 6.3 Công Thức Thẩm Mỹ Vật Thể Khổng Lồ (`Giant Object Aesthetics` — #07)
- **Tỷ lệ vàng tạo cảm giác choáng ngợp:** Con người chỉ chiếm khoảng **`1/20` diện tích khung hình** đặt cạnh vật thể/thực vật khổng lồ, chụp **góc máy thấp (low-angle)**, ánh sáng trong trẻo không cháy sáng.
- **Luật chuyển động bắt buộc khi lên video:**
  - Cắt cứng (**Hard Cut**), mỗi cảnh đúng **`2–3 giây`**, tổng clip dưới `30 giây`.
  - **CẤM TUYỆT ĐỐI khung hình tĩnh:** Mọi vật thể khổng lồ phải có biên độ đung đưa theo gió rõ rệt + mỗi cảnh đều có 1 chuyển động máy quay đơn giản.
  - **Tách riêng Audio:** Khi gen video, lệnh rõ **giữ âm thanh môi trường tự nhiên (gió, nước, lá), KHÔNG thêm nhạc nền**; sau đó ghép nhạc nền riêng ở bước biên tập cuối.

---

## 7. QUY TRÌNH 4 BƯỚC LÀM VIDEO HOẠT HÌNH & MOTION GRAPHICS BẰNG CODE (KHÔNG DỰNG TAY — #05, #16)

Dùng **Claude Opus / Claude Code**, **Codex**, hoặc **WorkBuddy** (kết hợp **Remotion / HTML5 Canvas / SVG** — *trùng khớp sẵn với skill `remotion` đã cài tại máy!*):

1. **Bước 1 — Bắt buộc chuẩn bị Thư mục Tài liệu Tham khảo (Reference Folder):**
   - *Nguyên tắc sống còn:* Nếu không đưa ảnh/video mẫu, AI sẽ "lười" và tự vẽ theo kiểu mặc định cực kỳ thô.
   - Đưa vào thư mục: (a) ảnh chụp màn hình tông màu & bố cục mẫu, (b) 1 đoạn video mẫu để AI học nhịp di chuyển camera, (c) ảnh chụp thật của sản phẩm/nhân vật (nếu không AI sẽ tự bịa ra bản nhái).
2. **Bước 2 — Viết Prompt theo cấu trúc 3 phần cứng:**
   - **Phần 1 (Thông số):** Thời lượng (`20s`), tỷ lệ (`16:9` hoặc `9:16`), xuất `MP4 1080p 60fps`.
   - **Phần 2 (Tuyến hành động):** Liệt kê theo số thứ tự `1 -> 6` diễn biến từng khoảnh khắc.
   - **Phần 3 (Chi tiết nâng tầm chất lượng — bí quyết làm video "đắt tiền"):**
     1. *Chuyển cảnh mượt (Match-cut):* Lấy vật thể chính của cảnh trước làm điểm mở đầu tự nhiên cho cảnh sau nhờ quán tính chuyển động, lia máy hoặc mask.
     2. *Chữ xuất hiện có kỷ luật:* Chú thích chữ (text annotation) **bắt buộc phải đợi động tác chính dừng ổn định rồi mới hiện ra**.
     3. *Kích chất lượng:* Kết prompt bằng yêu cầu xuất **Bản phác thảo phân cảnh có đánh số trước — KHÔNG xuất video ngay**.
3. **Bước 3 — Tối ưu phân cảnh bằng "Mẹo Lười Cross-AI Critique":**
   - Chụp màn hình bảng phân cảnh gửi cho một AI khác (ví dụ GPT/Gemini) nhờ đóng vai chuyên gia đạo diễn soi lỗi: *trọng tâm thị giác có bị lệch không? góc máy có bị giữ quá xa từ đầu đến cuối không?* → Sửa ngay trên phân cảnh.
4. **Bước 4 — Render 2 nấc (Preview thấp → Final HD) & Đóng gói Skill:**
   - Luôn xuất bản **preview độ phân giải thấp** trước để kiểm tra những lỗi **ảnh tĩnh không bao giờ thấy được**: nhịp chuyển động quá chậm/rời rạc, máy quay lia xuống khi động tác trước chưa xong, chuyển cảnh khựng, lệch nhịp nhạc.
   - Sửa tới khi ưng ý 100% mới render bản **HD/60fps**.
   - **Bước đòn bẩy:** Sau khi xong video đẹp, bảo AI **chưng cất ngược thành 1 bộ Prompt/Skill mẫu tái sử dụng** — lần sau làm video cùng thể loại (ví dụ đổi từ tai nghe sang điện thoại/đồng hồ, hoặc đổi chủ đề kiến thức) chỉ mất 1/10 thời gian!

---

## 8. KỸ THUẬT COMFYUI LOCAL: REVERSE PROMPT, CHỐNG GIẬT VIDEO & CÀI ĐẶT KHÔNG LỖI (#01, #02, #09, #14)

### 8.1 Reverse Prompt (Phân tích ngược ảnh đẹp thành Prompt chuẩn bằng Qwen 2.1 — #09)
Khi thấy 1 bức ảnh AI quá đẹp nhưng tự viết prompt chạy ra không giống chất:
1. Trong ComfyUI, mở mục **Mẫu (Templates)** → chọn workflow **`Qwen-Image 2.1`** có tích hợp nhánh suy luận ngược prompt.
2. Xóa phần đuôi tạo ảnh đi, chỉ giữ lại **nhóm node Reverse Prompt**.
3. Nối ảnh mẫu vào node tham chiếu, đặt **Độ dài văn bản đầu ra (`max_tokens`) = `1024`**, **Nhiệt độ (`temperature`) = `0.7`**, tắt node prompt mặc định, bật công tắc nhóm Reverse Prompt → Chạy.
4. Copy prompt vừa trích xuất sang workflow Text-to-Image (`Wenxiangtu`) → **chạy thử ở `1 Megapixel`** → gỡ giới hạn phong cách nếu muốn tự nhiên hơn → xuất bản hoàn chỉnh ở **`3 Megapixel`**.

### 8.2 Khắc phục video AI Local bị giật khung hình & mờ (`RIFE VFI` + `FlashVSR/SeedVR2` — #01)
- Video AI local sau khi giải mã VAE gốc thường chỉ có **8 fps** nên xem bị giật rõ rệt.
- **Giải pháp chuẩn:** Gắn ngay node **`RIFE VFI`** (chọn model **`rife47.pth`** hoặc **`rife49.pth`**, đặt **`multiplier = 2`**, `fast_mode = true`) trước node **`Video Combine`** để tăng gấp đôi tốc độ khung hình cực mượt, sau đó qua **`FlashVSR`** hoặc **`SeedVR2`** để đẩy lên độ phân giải HD/2K.

### 8.3 Luật sinh tử khi triển khai ComfyUI / Stable Diffusion Local trên Windows (#02, #14)
1. **Đường dẫn 100% ASCII thuần tiếng Anh:** Thư mục cài đặt, file nén bộ cài và thư mục chứa model **TUYỆT ĐỐI KHÔNG chứa tiếng Việt có dấu, tiếng Trung, khoảng trắng hay ký tự đặc biệt** (ví dụ dùng `E:\AI\ComfyUI` hoặc `E:\AI\sd-webui`).
2. **Đặt đúng thư mục model:** ControlNet chép vào `models/ControlNet`, Checkpoint vào `models/checkpoints`, sau khi chép nhớ bấm nút **Refresh** trên giao diện.
3. **Sửa lỗi workflow bị báo Node Đỏ (Missing Nodes):** Mở **`ComfyUI Manager` → `Install Missing Custom Nodes`** → bấm cài toàn bộ node thiếu → khởi động lại ComfyUI. Khi tự tìm plugin mới (ví dụ `ReActor` đổi mặt), ưu tiên bản có **nhiều sao + ngày cập nhật gần nhất**.

---

## 9. THƯ VIỆN PROMPT MẪU THỰC CHIẾN (TRÍCH TRỰC TIẾP TỪ 17 VIDEO)

### Prompt 1 — Chuyển Ảnh Nhân Vật Thành Line-Art 2D Sạch (`Nano Banana 2` — #06)
```text
[Gốc Trung]
将参考图转成2D线稿图，不要有任何文字。

[Bản Anh/Việt chuẩn hóa]
Convert the reference image into a clean 2D black-and-white line-art drawing. Do NOT include any text, watermarks, or shading. Preserve exact facial features, hairstyle, and outfit structure.
```

### Prompt 2 — Đồng Nhất Phong Cách Nhân Vật Từ Ảnh Mẫu + Bản Line-Art (`Nano Banana 2` — #06)
```text
[Gốc Trung]
参考图1的画质效果与渲染风格，对图2进行风格转换，不要改变图2角色的面容和发型，不要改变服装样式，不要随便添加任何多余的饰品。（补充外观要求：例如衣服是白色的，瞳孔是蓝色的。）

[Bản Anh/Việt chuẩn hóa]
Reference the image quality, lighting, and rendering style of Image 1 to perform style transfer on Image 2 (the 2D line-art). Do NOT alter Character 2's facial features, hairstyle, or clothing silhouette. Do NOT add any extra accessories. [Specify colors: e.g., white outfit, blue eyes.]
```

### Prompt 3 — Tạo Character Sheet 3 Góc + Cận Mặt Chuẩn Phim (`SciCloud AGI` — #12)
```text
Bạn là chuyên gia thiết kế nhân vật (Concept Artist). Dựa trên ảnh tham khảo [@Ảnh], hãy tạo 1 bảng Character Sheet chuẩn với quy cách nghiêm ngặt trên nền xám trung tính trơn (#3A3A3A–#4A4A4A):
1. Ba góc toàn thân (Front View 0° đứng thẳng hai tay mở nhẹ 15–20°; Side View chính xác 90° không xoay chéo; Back View 180° đối xứng).
2. Căn chỉnh kỹ thuật bắt buộc: Vẽ chung 1 đường baseline dưới bàn chân; sai số chiều cao đỉnh đầu giữa 3 góc không quá 5%.
3. Một khung cận nửa thân trên (đầu tới thắt lưng, góc chính diện hoặc 45°) sắc nét từng đường nét khuôn mặt, sợi tóc và chất liệu trang phục.
```

### Prompt 4 — Tạo Video Tài Sản Nhân Vật 10s Chia Đôi Màn Hình + Đồng Bộ Giọng (`Seedance 2.5` — #10)
```text
Seedance 2.5 | 10s | 16:9 ngang | Video trình diễn tài sản nhân vật người thật
Đầu vào: [Ảnh nhân vật 4 ô.jpg] + [File giọng người thật.wav].
Khung hình đầu tiên chia đôi trái-phải đều nhau với đường chia dọc mảnh ở giữa; cả hai bên là cùng một nhân vật, cùng tạo hình, cùng phông nền studio sáng trơn, cùng hướng ánh sáng mềm, tông da và màu vải đồng nhất.
- Cột trái (Xoay toàn thân & chi tiết): 0–4.5s xoay toàn thân 360°; 4.5–6s cắt cận vai & chất liệu vải bắt sáng; 6–7.3s cận tai & lọn tóc mai; 7.3–8.6s cận bàn tay & tà áo/váy; 8.6–10s cận chân & bóng đổ mềm.
- Cột phải (Cận mặt nói thoại): Cố định góc máy, chỉ nhân vật bên phải mở miệng nói câu giới thiệu đồng bộ khẩu hình 100% theo [File giọng.wav], giữ khoảng lặng thở tự nhiên; cuối clip mỉm cười nhẹ.
Ràng buộc: Chỉ 1 track giọng nói sạch, KHÔNG nhạc nền, KHÔNG phụ đề, KHÔNG chữ/UI.
```

### Prompt 5 — Tạo Ảnh Phim Thẩm Mỹ Vật Thể Khổng Lồ & Storyboard 30s (`#07`)
```text
[Ảnh đơn]
Cinematic photorealism, giant-object fantasy aesthetic, bright clear natural daylight. A graceful character wearing [trang phục], realistic body proportion, sharp facial features, intact hands with no deformation, situated on a gigantic [vật thể khổng lồ, e.g. lotus leaf as large as a plaza]. The person occupies about 1/20 of the frame to create a dramatic scale contrast. Low-angle medium-wide shot with environmental negative space, unified color palette, soft natural light without overexposure, realistic fabric folds and gentle breeze, like a frame from a film.

[Chuyển 10 ảnh thành Storyboard Video 30s]
Dùng bộ ảnh đính kèm, sắp xếp thứ tự hợp lý và thiết kế kịch bản phân cảnh 2–3 giây mỗi cảnh (tổng dưới 30 giây). Dùng cắt cứng (hard cut), mỗi cảnh bắt buộc có chuyển động máy quay đơn giản; nhân vật tự nhiên không thoại; vật thể khổng lồ đung đưa biên độ lớn theo gió — KHÔNG được để bất kỳ vật thể nào đứng im. Giữ âm thanh môi trường thực, KHÔNG thêm nhạc nền.
```

### Prompt 6 — Khung Đạo Diễn Kịch Bản Phim Ngắn 5 Phút + Negative Guardrail (`SciCloud AGI` — #12)
```text
Bạn là đạo diễn, biên kịch và bậc thầy vận hành máy quay hàng đầu. Hãy viết kịch bản phân cảnh phim ngắn ~5 phút (chia chính xác từng block 15 giây: 0:00–0:15 ... 4:45–5:00) theo đường cong cảm xúc: Mở đầu hook mạnh -> Hồi hộp -> Ấm áp -> Biến cố bùng nổ -> Giằng xé nhịp tim -> Cao trào hy sinh -> Long-take lắng đọng -> Thức tỉnh -> Kết lùi máy để lại khoảng trống.
Thông số chung: 16:9, 2K, 24fps, motion blur tự nhiên, ánh sáng điện ảnh thực, khẩu hình khớp thoại, diễn xuất tiết chế.
Ràng buộc cấm tuyệt đối (Global Negative Guardrail): Cấm biến mặt đột ngột, thay đổi tuổi/kiểu tóc/trang phục giữa chừng, biến mất đạo cụ, nhảy không gian, xuyên mô hình (clipping), biến dạng ngón tay/khuôn mặt, nhân vật lơ lửng, nhảy góc máy vô lý, xuất hiện vật thể hiện đại trong cảnh cổ trang, tự sinh phụ đề lỗi chữ hoặc watermark.
```

### Prompt 7 — Tạo Video Hoạt Hình / Motion Graphics 60fps Bằng Code (`Claude Opus / Remotion` — #05, #16)
```text
Hãy tạo cho tôi một video hoạt hình/motion graphics về [Chủ đề/Sản phẩm], lấy ngoại hình và bảng màu chuẩn từ các ảnh/video trong thư mục tham khảo đính kèm.
1. Thông số: Thời lượng 20s | Khung hình 16:9 (hoặc 9:16) | Xuất MP4, 1080p, 60fps.
2. Tuyến hành động chính: [Liệt kê từng nhịp 1..6 theo đúng thứ tự].
3. Chi tiết nâng tầm chất lượng:
   - Để vật thể chính của cảnh trước trở thành điểm bắt đầu mượt mà cho cảnh sau bằng chuyển động vật thể, lia máy hoặc mask chuyển cảnh.
   - Mọi chú thích chữ trong khung hình chỉ được xuất hiện SAU KHI động tác chính đã ổn định.
   - Hãy phát huy mức độ thẩm mỹ và kỹ thuật cao nhất của bạn.
QUAN TRỌNG: Đừng render video ngay — hãy tạo trước bản phác thảo phân cảnh có đánh số để tôi duyệt bố cục và góc máy!
```

---

## 10. KẾ HOẠCH ÁP DỤNG NGAY TẠI XƯỞNG `E:\1STUDIO`

Với hạ tầng sẵn có trên máy của Chủ tịch Tony, ta có thể vận hành ngay **2 dây chuyền làm phim AI thương mại song song**:

1. **Dây chuyền 1 — Video Kiến Thức / Motion Graphics / Quảng Cáo Sản Phẩm (100% Tự Hành Ngay Trên Máy, 0 Tốn Credit Cloud):**
   - Kết hợp **Skill `remotion`** đã có sẵn + **Quy trình 4 bước (#05, #16)** + **Edge TTS (`subtitle-all`)** lồng tiếng Việt/Anh + **`ffmpeg`** xuất MP4 1080p 60fps.
2. **Dây chuyền 2 — Phim Ngắn AI / Phim Hoạt Hình Truyện (Tích Hợp Kho Truyện `NextAI`):**
   - **Tạo ảnh nhân vật & đồng nhất Style:** Dùng **Nano Banana (`image-generator`)** theo đúng kỹ thuật Line-Art 2D → Style Transfer (#06) + Character Sheet 4-ô / 3D Bible (#12, #13).
   - **Kịch bản & Blocking:** Dùng Agent biên kịch chia block 15s theo biểu đồ cảm xúc 5 phút (#12) + vẽ ảnh phác thảo 2D góc 45° khóa vị trí đứng (#04).
   - **Tạo video & Hậu kỳ:** Đẩy sang **Seedance 2.5 / TVDirect / SciCloud AGI** (hoặc ComfyUI Local khi nâng GPU) → tách giữ SFX thật → ghép thoại & nhạc nền riêng → nội suy `RIFE` / `ffmpeg` chuẩn 24fps điện ảnh.

---

*Toàn bộ dữ liệu thô, 62.122 ảnh băm 24fps, 314 cảnh ảnh, 17 audio, 17 bộ phụ đề và 17 báo cáo phân tích từng video được lưu gọn trong `E:\1studio\PROJECTS\fb-ai-filmmaking-distill\`.*
