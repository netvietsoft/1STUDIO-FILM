# 01 — BỘ TRI THỨC ÁP DỤNG CHUNG: LÀM PHIM BẰNG AI CHUẨN STUDIO

> **Tổng hợp chưng cất từ 3 nguồn thực chiến (2026–2027):**
> - **17 video Facebook** (*Jolie Mê Xem Phim* — xưởng làm phim AI Trung Quốc)
> - **18 video Masterclass YouTube** từ 8 kênh hàng đầu thế giới (`@jackvsai`, `@higgsfieldai`, `@thomascreates12`, `@roboverse987`, `@taoprompts`, `@levelupwithblessing`, `@yourivanhofwegen`, `@higgsfieldanimation`)
> - **3 Repo GitHub AI Film Skills** (`smixs/visual-skills`, `62656456/ai-film-skills`, `realaman90/ai-film-skills` + `DirectorSKILL`)
>
> **Phạm vi:** Các nguyên lý bất biến về **Kịch bản, Đạo diễn, Hình học Máy quay, Khóa Đồng nhất Nhân vật–Bối cảnh–Đạo cụ, Tối ưu 75–95% Chi phí Credit, Âm thanh–Hậu kỳ và Cổng Kiểm định Chất lượng (QA)** — áp dụng chung cho mọi thể loại phim (Live-Action, Micro-Drama, Quảng cáo 4K, Trailer, Animation, Hoạt hình) trước khi rẽ nhánh vào cú pháp từng model gen video ở [File 03](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/03_HUONG_DAN_RIENG_CHO_TUNG_MODEL_GEN_VIDEO.md).

---

## 1. 7 ĐỊNH LUẬT CỐT LÕI CHỐNG "AI SLOP" TRƯỚC KHI ĐỤNG VÀO MODEL

1. **Công thức Cảnh Điện Ảnh (`smixs`):**
   `Scene = Khát khao của nhân vật + Vật cản + Hình học không gian + Ánh mắt bị dẫn dắt + Nhịp cắt dựng`
   Chưa gọi tên đủ 5 thành tố này bằng 1 câu/thành tố → **cấm viết prompt video**.
2. **Luật 3 Chi Tiết Vật Lý — Details Law (`smixs`):**
   Mỗi shot bắt buộc chứa đủ 3 sự kiện nhìn/nghe thấy được:
   - **(1) Áp lực môi trường (Nguyên lý Kurosawa):** Thời tiết, ánh sáng, không gian đóng vai nhân vật thứ hai (đèn tủ lạnh xanh lạnh, hành lang hẹp, mưa tạt kính, hơi nước bốc lên).
   - **(2) 2–4 vi hành động cơ thể (Show, don't tell):** Khóa quai hàm, đốt ngón tay trắng bệch, nuốt khan, mắt hạ 1/4 inch *(dưới 2 → AI đoán bừa; trên 4 → diễn lố)*.
   - **(3) Neo âm thanh hoặc motif thị giác lặp lại:** Tiếng kim giây, phản chiếu trong màn hình tối, tiếng bụng sôi.
   - **CẤM TUYỆT ĐỐI tính từ rỗng:** `cinematic, epic, masterpiece, stunning, ultra-realistic, 8K, beautiful lighting, he is sad / she is angry`.
3. **Luật 3 Nhiệm Vụ (`Three-Jobs Rule`):** Mỗi shot phải làm ít nhất 1 trong 3 việc: **(a) Đổi cảm xúc**, **(b) Đẩy hành động tiến lên**, **(c) Tăng áp lực**. Không làm việc nào → **xóa ngay** (*"cảnh thiết lập đẹp"* không phải một nhiệm vụ!).
4. **Quy tắc 6 Cấp của Walter Murch (Thứ tự ưu tiên điểm cắt):**
   **Cảm xúc (51%) > Câu chuyện (23%) > Nhịp điệu (10%) > Dẫn mắt / Eye-trace (7%) > Trục mặt phẳng 2D / 180° (5%) > Không gian 3D (4%)**. Không bao giờ cắt nhanh kiểu TikTok nếu làm gãy Cảm xúc hoặc Câu chuyện.
5. **Luật Sắt "Ảnh Lỗi Chỉ Để Chẩn Đoán" (`62656456`):**
   **TUYỆT ĐỐI KHÔNG** đưa ảnh bị lỗi (hoặc ảnh crop/upscale từ ảnh lỗi) làm tham chiếu cho lượt tạo kế tiếp. Phải đọc lỗi → sửa lại toàn bộ prompt khẳng định → sinh mới từ ảnh gốc sạch hoặc từ text.
6. **Luật Ranh Giới Chữ & Đồ Họa (`realaman90`):**
   Model gen video chỉ tạo hiệu ứng vật lý trong thế giới phim (*diegetic*: khói, ánh sáng, nước, diễn xuất). **100% chữ chính xác** (tên thương hiệu, giá bán, phụ đề, tiêu đề nhân vật, UI) phải ghép ở lớp dựng hậu kỳ (**HyperFrames / CapCut / Premiere / Remotion**) — tuyệt đối không để model video tự vẽ chữ.
7. **Luật 5 Neo Xuyên Suốt Phim (`Five Anchors`):** Mọi bộ phim ngắn chỉ giữ đúng 5 neo: (1) 1 cảm xúc chủ đạo, (2) 1 motif thị giác, (3) 1 đạo cụ neo cốt truyện, (4) 1 điểm gãy (Break/Crack), (5) 1 khung hình kết thúc bắt buộc.

---

## 2. QUY TRÌNH SẢN XUẤT PHIM AI 9 GIAI ĐOẠN (CHUẨN XƯỞNG `1STUDIO`)

```mermaid
flowchart TD
  G0["G0: Phân tích Reference & Khóa Brief<br/>(Kill Shot + Do-Not-Copy)"] --> G1
  G1["G1: Kịch bản Nhân-Quả + Sổ Tri Thức Khán Giả<br/>(Cold-Read + Chia Block 15s + Nhịp Cảm Xúc)"] --> G2
  G2["G2: Khóa Style Phim + Bộ Tài Sản<br/>(Nhân vật Headless-Front/4-góc + Bối cảnh Trống + Đạo cụ)"] --> G3
  G3["G3: Blocking 2D Sketch 45° / 3D Blender Greybox<br/>(0 tốn credit — Khóa 180° & Vị trí đứng)"] --> G4
  G4["G4: Duyệt Storyboard Tĩnh / Director's Sheet<br/>(Tiền xu thay vì tiền đô)"] --> G5
  G5["G5: Tạo Video Nháp 480p / Draft Mode Song Song<br/>(Nhiều góc máy cùng lúc + Buffer +1s)"] --> G6
  G6["G6: Chốt 1080p/4K + Thang Sửa Lỗi L1–L7<br/>(Luật 3 Cú Trượt + Anchor Reference Fix)"] --> G7
  G7["G7: Âm thanh Tách Lớp (VO-First / Stem Strip)<br/>(Fish Audio / ElevenLabs + SFX thật + BGM riêng)"] --> G8
  G8["G8: Dựng Phim, Cân Đáy Đen p1 & QC 2 Lượt<br/>(RIFE/Upscale + Blind Jury + Loudnorm -14 LUFS)"]
```

---

## 3. KỊCH BẢN & ĐẠO DIỄN: CHỐNG LỖI LOGIC & LÀM CHỦ NHỊP CẢM XÚC

### 3.1 Bộ Kiểm Định Kịch Bản 5 Bước (`director-agent` & `realaman90`)
1. **Công thức 8 bước ngôn ngữ thường:** `Ai muốn gì + Vì sao phải làm ngay lúc này + Ai/Cái gì cản trở + Hành động đầu + Hệ quả + Đổi chiến thuật + Lựa chọn cuối + Cái giá cụ thể phải trả`.
2. **Cổng 30–60 giây mở đầu:** Người đọc mới phải hiểu ngay: đang ở đâu, vấn đề tức thời của ai, họ đang thử làm gì, và lực cản đầu tiên là gì. Với Micro-Drama dọc (`9:16`): **Hook trong 3 giây đầu + Twist cảm xúc + Cliffhanger cuối mỗi tập** (`@thomascreates12`).
3. **Bài test Phương Án Hiển Nhiên (`Obvious-Alternative Test`):** Quét mọi giải pháp đời thường (*hỏi thẳng, gọi điện, thương lượng, bỏ đi, báo công an, chấp nhận mất ít hơn*). Nếu kịch bản không cho thấy phương án đó bị chặn hoặc thất bại → kịch bản bị ép giả tạo.
4. **Sổ Tri Thức Khán Giả (`Audience-Knowledge Ledger`):** Lập bảng 2 cột: `Sự thật cần thiết cho cú twist cuối` → `Cảnh cụ thể đã gieo sự thật đó lên màn hình`. Cấm để động cơ nhân vật chỉ nằm trong đầu biên kịch!
5. **Cổng Đọc Nguội Độc Lập (`Independent Cold-Read`):** Cho 1 agent mới tinh chỉ đọc kịch bản thô (không gửi ghi chú giải thích) để chấm riêng `LOGIC PASS/FAIL` và `STORY PASS/WEAK/FAIL`. Trùng hợp ngẫu nhiên chỉ được phép **tạo ra rắc rối**, tuyệt đối không được dùng để **giải quyết cao trào**.

### 3.2 Đường Cong Cảm Xúc & Cầu Thang Nhịp Dựng (Đã Kiểm Chứng)
- **7 Nhịp Kinh Điển (chuẩn 60–90s, co giãn cho 15s/30s — cấm bỏ `Crack` và `Impact`):**
  `0–5s Hook` → `5–15s Context` → `15–30s Pressure` → `30–45s Crack` → `45–60s Acceleration` → `60–75s Impact` → `75–90s Aftermath`.
- **Cầu thang nhịp điệu:** `dài → ngắn dần → ngắn hơn nữa → KHOẢNG LẶNG (Pause) → CÚ ĐÁNH (Impact)`. **Khoảng lặng 0.3–1s trước cú đánh quan trọng hơn cắt nhanh!**
  - *Tâm lý căng thẳng:* `4s → 4s → 3s → 2s → 1s → pause → 2s`
  - *Quảng cáo sản phẩm:* `3s → 2s → 1.5s → 1s → 0.5s (macro) → 2s (hero)`
  - *Bất an dồn dập:* `2s → 1s → 1s → 0.5s → 0.5s → 0.3s → pause → 1s`
  - *Mật độ nhịp tối đa / 5 giây:* Drama cảm xúc **3–4 nhịp**; Kể chuyện chuẩn **4–7 nhịp**; Montage nhanh **6–9 nhịp** *(>9 nhịp/5s sẽ làm vỡ chuyển động trên mọi model)*.
- **Đường cong cảm xúc Phim Ngắn 5 Phút (20 block × 15s — từ xưởng phim TQ `#12`):**
  `0:00–0:30` Kinh ngạc/Hook mạnh (cắt nhanh) → `0:30–1:15` Hồi hộp (đẩy máy chậm) → `1:15–1:30` Ấm áp (nhịp mềm ổn định) → `1:30–2:15` Biến cố bùng nổ (tăng tốc) → `2:15–3:00` Áp bức/Lựa chọn (nhịp tim đập) → `3:00–3:45` Hy sinh/Bi tráng (rượt đuổi rồi dừng đột ngột) → `3:45–4:15` Đau thương (**Long Take**, ít cắt) → `4:15–4:45` Thức tỉnh (ổn định dần) → `4:45–5:00` Kiềm chế/Thăng hoa (kéo máy lùi chậm + khoảng trống thị giác).
- **Nhịp Trailer Sci-Fi / Hành Động 40s (`#15`):** ~15 cut (**~2.6s/cảnh**), leo thang quy mô từ **Macro vi mô** (tế bào/con ngươi/côn trùng) → **Giải thích 1 câu sốc** → **Handheld đám đông hoảng loạn** → **Cận hỏa lực** → **Toàn cảnh đại dịch vĩ mô** → **Nổ chốt**.

---

## 4. HÌNH HỌC MÁY QUAY, ÁNH SÁNG & QUY TẮC QUAY PHIM

### 4.1 5 Nguyên Lý Máy Quay Chuyên Nghiệp
1. **Quy tắc Fincher (Camera có động cơ):** Chỉ di chuyển camera khi trả lời được *"Điều gì vừa thay đổi?"* (quyết định mới, thông tin mới, áp lực tăng, nhân vật đổi hướng nhìn). Không đổi gì → **khóa tĩnh (`locked-off static frame`)**.
2. **Tách biệt 4 Tốc Độ (`62656456`):** Cấm gộp chung: (1) Tốc độ hành động trong thế giới, (2) Tốc độ máy quay (máy dừng ≠ diễn viên đứng hình!), (3) Tốc độ phát (slow-mo ≠ diễn viên đi chậm!), (4) Mật độ cắt dựng.
3. **5 Nút Xoay Góc Máy + Cấm "Họ Hàng Lỗi" (`realaman90/camera-angles.md`):**
   Mọi góc máy xác định bằng 5 thông số: `Độ cao (height) · Độ ngẩng/cúi (pitch) · Độ nghiêng (roll) · Hướng mặt (facing) · Góc nhìn của ai (whose eyes)`. Luôn mô tả **bằng chứng nhìn thấy trong khung** (trần vs sàn, đường chân trời, đường dọc kiến trúc, số mắt nhìn thấy) VÀ **cấm đích danh góc lỗi AI hay trôi sang**:
   - *High angle* → cấm trôi thành *drone top-down 90°*
   - *Low angle* → cấm trôi thành *worm's-eye quá lố*
   - *Profile (nghiêng 90°)* → cấm trôi thành *3/4*
   - *POV* → cấm trôi thành *Over-the-shoulder (OTS)*
   - *Eye-level* → cấm trôi thành *góc hơi thấp kiểu poster*
4. **Phân biệt Chuyển Động Quang Học (Tránh AI làm sai vật lý):**
   - **Dolly ≠ Zoom:** Dolly di chuyển thân máy làm thay đổi thị sai (parallax) và lộ vùng sau vật cản tiền cảnh; Zoom chỉ phóng to đồng đều.
   - **Truck ≠ Pan:** Truck trượt ngang tạo thị sai; Pan xoay tại chỗ.
   - **Orbit ≠ Roll:** Orbit đi vòng cung giữ cỡ chủ thể và đổi phông nền; Roll làm nghiêng đường chân trời.
5. **Thế Giới Cố Định & Toán Kiểm Tra Trục 180°:** Đổi góc máy không bao giờ di chuyển tường, cửa hay nguồn sáng trong phòng. Trong tọa độ mặt bằng 2D `(Ax,Ay)→(Bx,By)` và máy quay `(Cx,Cy)`, phía của trục = dấu của `(Bx-Ax)*(Cy-Ay) - (By-Ay)*(Cx-Ax)`. Muốn vượt trục 180° phải có cú máy đi vòng thấy rõ hoặc cảnh trung lập nối trục.

### 4.2 Khóa Quang Học & 4 Lớp Màu Sắc
- **Ánh sáng có nguồn vật lý & 70% tối có chủ đích:** Nêu rõ 1 nguồn sáng chính có động cơ (`window key`, `cold fridge light`, `sodium streetlamp`), hướng chiếu, và **lặp lại khối `Lighting constant` ở mọi clip** của cùng một cảnh để chống trôi màu.
- **Mẹo khóa ống kính Anamorphic từ ảnh bối cảnh (`@higgsfieldai` #10):** Tạo ảnh bối cảnh ở góc **3/4** bằng **`24mm Anamorphic`** (ngoại cảnh rộng, bokeh bầu dục) hoặc **`35mm Anamorphic`** (nội cảnh noir). Độ sâu trường ảnh & bokeh trong ảnh bối cảnh sẽ truyền thẳng sang chuyển động video của Seedance 2.5!
- **4 Lớp Màu Sắc tách trách nhiệm (`62656456`):** (1) Thiết kế mỹ thuật (màu gốc & độ nhám vật liệu) → (2) Ánh sáng thực tế → (3) Phơi sáng & Cân bằng trắng → (4) Grade cuối cùng.
- **Sửa ánh sáng mà không đốt credit tạo lại:** Nếu bố cục phòng đã đẹp nhưng tông màu lạnh/sai tâm trạng → dùng lệnh **Relight** trực tiếp trên ảnh thay vì re-roll từ đầu.

---

## 5. HỆ THỐNG KHÓA ĐỒNG NHẤT 4 TẦNG (NHÂN VẬT · BỐI CẢNH · ĐẠO CỤ · KHÔNG GIAN)

### 5.1 Tầng 1 — Nhân Vật (Từ Ảnh Tĩnh → Video Element → Giọng Nói)
1. **Quy tắc Phông & Ánh Sáng Bắt Buộc cho Character Sheet:**
   - **Phông xám trơn trung tính (`#3A3A3A–#4A4A4A` hoặc xám nhạt phẳng), ánh sáng phẳng KHÔNG ĐỔ BÓNG (`flat and shadowless`)** — vì model video sẽ sao chép y nguyên bóng gắt trên sheet sang mọi cảnh tối/sáng sau này (`@roboverse987` #12).
   - **Tuyệt đối không nhồi 8–12 dáng nhỏ** (làm mặt nhỏ, mờ, lệch ngũ quan). Chỉ dùng **3 hoặc 4 khung sắc nét** (sai số chiều cao đỉnh đầu giữa các góc `≤ 5%`, cùng 1 đường baseline dưới bàn chân; sẹo/phụ kiện trái–phải không bao giờ bị lật gương).
2. **Bí kíp "Thân Không Đầu" (`Headless-Front Character Sheet` — `@roboverse987` #04 & `@yourivanhofwegen` #15):**
   - Bố cục 3 khung (`16:9`, `4K`): **(1) Mặt trước trang phục CỐ TÌNH KHÔNG CÓ ĐẦU**, **(2) Toàn thân mặt sau**, **(3) Cận mặt siêu nét**. Lý do: tránh việc model video bị loạn khi nhìn thấy 2 gương mặt khác cỡ trên cùng 1 tờ sheet!
3. **Bí kíp Re-Texture Sửa Da Nhựa AI (`@higgsfieldai` #10 & `@taoprompts` #13):**
   - Nếu ảnh nhân vật từ GPT Image bị da nhựa/tóc bết → đưa sheet vào **Seedream** cùng ảnh thật ngoài đời của *sợi tóc, lỗ chân lông, thớ vải* để "ốp vật liệu 3D" lại sạch bóng trước khi làm video.
   - Với quái vật/sinh vật siêu thực: tạo **tượng đất sét 3D (Clay Sculpt)** trong Seedream 5.5 trước → mới map từng ảnh chất liệu thật (da bạch tuộc + thép không gỉ) để vật liệu không bị chảy lẫn vào nhau.
4. **Đồng nhất phong cách nhiều nhân vật bằng "Chiến thuật Line-Art 2D" (`Nano Banana 2` — FB #06):**
   - Chuyển Nhân vật 2, 3 thành **bản vẽ nét đen trắng 2D sạch không chữ** trước → sau đó mới dùng `[Ảnh Nhân vật 1 chuẩn phong cách] + [Ảnh Line-Art Nhân vật 2]` để transfer style. Ổn định gấp 10 lần image-to-image trực tiếp!
5. **Identity String 30–50 Từ Có Mốc Kiểm Định (`DirectorSKILL`):**
   - Thứ tự cứng: `(1) Tuổi chính xác + sắc tộc` → `(2) 2–3 đặc điểm hình học khuôn mặt` → `(3) 1 dấu hiệu dễ kiểm tra (vết sẹo/nốt ruồi/răng mẻ)` → `(4) Kiểu tóc` → `(5) Trang phục cố định`. Cấm chèn cảm xúc hay ánh sáng vào chuỗi này. Lặp lại ở đầu mọi clip.
6. **Khi nào nâng cấp lên Video Character Element (360° + Thoại)? (Kết hợp FB #10 + YT #08, #10, #13):**
   - **90% cảnh cơ bản:** Dùng **Ảnh Sheet 3–4 ô + File giọng `.wav`** để tiết kiệm credit.
   - **Cảnh đòi hỏi diễn xuất tinh tế / nhiều nhân vật dễ quá tải slot tham chiếu:** Tạo **Video Character Card 10–15s (`1080p`, 360° toàn thân + cận mặt diễn xuất nói thoại không nhạc nền)**. Dùng **MAGI-2 (rẻ gấp 6×)** hoặc **Seedance 2.5** tạo 1 lần dùng cho cả bộ phim!
7. **Khóa giọng nói xuyên suốt các thế hệ clip (2 mẹo cực hay):**
   - *Blank-Video Voice Export (`@jackvsai` #09):* Cắt riêng câu thoại từng nhân vật từ Gen 1 trên Premiere, **tắt track hình (xuất video màn hình đen)**, nạp lại làm `@VoiceRef` cho Gen 2+ và ghi `"ensure her/his voice matches @VoiceRef"`.
   - *Voice-Only Override khi đổi bối cảnh (`@thomascreates12` #11):* Đính kèm video cảnh trước vào cảnh sau nhưng ghi rõ **`"use the video reference ONLY for character voices"`** để không bị lem đạo cụ/bối cảnh cũ sang phòng mới.

### 5.2 Tầng 2 — Bối Cảnh & Đạo Cụ Không Trôi
- **Luật Phòng Trống (`Empty Environment Lock`):** Ảnh bối cảnh gốc **TUYỆT ĐỐI KHÔNG CÓ NGƯỜI** (`@roboverse987` #12) — nếu có người trong ảnh phòng, model sẽ loạn 2 nhân vật và làm biến dạng mặt.
- **Khóa 2 Vách Tường Đối Diện (`2-Sided Room Lock`):** Với cảnh đối thoại trong phòng, luôn tạo đủ **2 góc đối diện (`scene_master` + `reverse_shot`, không bao giờ lật ngang ảnh!)** để các cú cắt qua vai (OTS) không đảo lộn không gian.
- **Biến Thể Trạng Thái Kế Thừa (State Chaining):** Muốn biến *Phòng ngủ → Phòng ác mộng* hay *Bếp sạch → Bếp bừa bột làm bánh*, bắt buộc đính kèm ảnh phòng gốc làm Img2Img reference để khóa tọa độ giường/tủ/góc máy `1:1` (cho phép morph 1 cú máy mượt không cần cắt!).
- **Đạo cụ & Bảo toàn Số Linh Kiện:** Tạo đạo cụ ở trạng thái sơ khai nhất (bánh sinh nhật *chưa cắm nến* nếu nến xuất hiện ở cảnh sau); giữ đúng số nút/chi tiết giữa cảnh toàn và cảnh cận; dùng chữ ký **C01b / S01b** cho biến thể mới thay vì ghi đè bản gốc.

### 5.3 Tầng 3 — Khóa Vị Trí Đứng & Góc Máy (Tiết Kiệm 75–95% Credit!)
Hai kỹ thuật đỉnh cao nhất thay thế hoàn toàn việc "đốt hàng nghìn credit re-roll bằng text":
1. **Ảnh Phác Thảo 2D Góc 45° (`2D Sketch Blocking` — FB #04):**
   - Đưa `[Bối cảnh trống] + [Các nhân vật]` vẽ 1 bức **tranh phác thảo chì 2D góc rộng 45° hiển thị toàn thân**, phối cảnh trùng 1:1 với ảnh bối cảnh trống.
   - Nạp `[Phác thảo 2D] + [Bối cảnh trống] + [Các nhân vật]` kèm giải thích ai ngồi/đứng vị trí số 1/2/3 → **bấm render song song 3–5 góc máy cùng lúc** (không mờ mặt như cắt frame video cũ, không nhiễm nhựa như nộm 3D!).
2. **Blender 3D Greybox Playblast (`@higgsfieldai` #02 & `62656456`):**
   - Dùng khối hộp màu cơ bản trong Blender (`1920×1080`, `24fps`, `MP4`, render Playblast mất **15 giây**, tốn **0 credit**) để khóa góc máy spline, đường đi nhân vật và luật 180° cho cảnh 6 người ngồi bàn tròn hoặc rượt đuổi 19 shot.
   - *Bằng chứng thực tế:* Cảnh đối thoại 6 người làm bằng text đốt **5.000 credit** vẫn hỏng trục; dùng Blender Playblast ăn ngay trong **3 lượt**!
   - **Mẹo cảnh chất lỏng/bắn tung tóe:** Để màn hình **đen trống hoàn toàn** ở đoạn đó trong khối 3D để AI tự sinh vật lý chất lỏng thật.
   - **Kiến trúc Prompt Hai Nửa (`Two-Half Prompt`):** Nửa 1 = Video 3D Playblast (khóa cứng nhịp cắt & góc máy) + Nửa 2 = Lớp Phong Cách thay đổi tự do → biến cùng 1 cảnh rượt đuổi 19 shot sang 2.5D, 2D mực tàu, 3D Toybox chỉ trong 1 ngày!
3. **Bản Đồ Mặt Bằng Từ Trên Xuống (`Overhead Blocking Map` — `@higgsfieldai` #10):** Chạy 1 clip ngắn quay vòng căn phòng → chụp 1 frame từ trên cao → chấm vị trí đứng của từng nhân vật → gắn nhãn rõ **`blocking reference`** để khóa giai đoạn đánh nhau trong phạm vi hẹp (ví dụ *"mọi hành động diễn ra trong bán kính 2 mét quanh ghế sofa đỏ"*).

---

## 6. CHIẾN THUẬT TỐI ƯU CHI PHÍ, NỐI CẢNH & SỬA LỖI HỆ THỐNG

### 6.1 7 Quy Tắc Giảm 75–95% Chi Phí Credit AI
1. **Nháp 480p / Draft Mode / 360p trước → Chốt 1080p/4K sau:** Kiểm tra blocking, diễn xuất và chuyển động ở `480p` (Seedance/Higgsfield) hoặc `360p` `$0.03/s` (Omni) hoặc `draft` 1/3 giá (FLUX 3 Video). Chỉ bấm nút `1080p/4K` cho các take đã duyệt.
2. **Chuyển việc nặng/số lượng lớn sang model rẻ hơn 6×:** Dùng **MAGI-2 (`<$1` vs `$5`)** cho UGC, 360° turnaround video, hoạt hình 2D/3D, thử nghiệm phủ texture lên Blender 3D; giữ **Seedance 2.5** cho cảnh live-action hero.
3. **Đừng chạy 1-Click toàn cây Node:** Trên Canvas (Dreamina 2.0 / ComfyUI / SciCloud), luôn chạy và duyệt **từng chốt chặn** (`Brief → Assets → Storyboard → Video`) trước khi bấm chạy node video đắt tiền.
4. **Luật "Anchor Reference" thay cho Re-roll Mù Quáng (`@jackvsai` #01):** Khi video liên tục sai tương tác (nhân vật A đánh nhầm B), **dừng re-roll ngay** → tạo 1 bức ảnh tĩnh duy nhất mô tả đúng khoảnh khắc tương tác đó rồi nạp vào làm ảnh neo!
5. **Quy tắc Bộ Đệm +1 Giây (`1s Buffer Rule` — `@thomascreates12` #11):** Luôn viết kịch bản hành động ngắn hơn thời lượng tạo 1 giây (viết `9s` → gen `10s`; viết `14s` → gen `15s`) để tránh bị cụt câu thoại hoặc cụt động tác ở đuôi clip.
6. **Mẹo Cắt Đuôi 6 Giây Nối Cảnh (`Last-6-Seconds Tail Trim` — `@roboverse987` #04):** Khi cần nối tiếp từ cuối 1 clip 30s sang cảnh mới/trang phục mới, cắt riêng **6 giây cuối** ở CapCut rồi nạp làm `@video1` thay vì nạp cả clip 30s gây nhiễu.
7. **Mẹo Lặp Câu Thoại Cuối (`Edit Overlap` — `@higgsfieldai` #10):** Lặp lại câu thoại cuối của Gen N ở đầu Gen N+1 để có đoạn gối (overlap handle) cắt tiếng/hình mượt không bị khựng.

### 6.2 Bảng Mã Lỗi `F1–F19`, Thang Chi Phí `L1–L7` & Luật 3 Cú Trượt (`DirectorSKILL`)
- **Chẩn đoán nhanh lỗi AI hay gặp:**
  - *Trôi mặt / trôi quần áo (`F1/F2`):* Lặp Identity String có mốc kiểm chứng + tách sheet `Headless-Front` + dùng Video Element.
  - *Cảnh giả / da nhựa (`F3/F10/F13`):* Xóa sạch từ khen rỗng, áp quy trình `de-slop.md` (Capture Pipeline + ≥3 khuyết điểm có địa chỉ) + re-texture bằng Seedream.
  - *Đám đông đồng bộ như robot:* Cấm mô tả *"đám đông la hét chỉ trỏ"*; giao **việc cụ thể cho từng quần chúng** hoặc giữ đám đông **đứng im nhìn chằm chằm đầy áp lực** (`@taoprompts` #05).
  - *Nói nhầm miệng trong cảnh đông người (5+ người):* Gắn đặc điểm nhận dạng duy nhất trong ngoặc ngay cạnh tên (`Amara (standing behind Mommy Rose, red dress, afro hair): "..."` — `@levelupwithblessing` #06) và giữ thoại **≤ 3–8 giây/clip**.
  - *Vật lý hỏng / tay biến dạng:* Cắt ngắn cảnh rộng để giấu lỗi vật lý bằng **cú cắt nhanh trên chuyển động (cut on action / whip pan)**; hoặc tạo ở **slow-motion rồi tua nhanh ở hậu kỳ** (Kling).
- **Thang Chi Phí Sửa Lỗi `L1 → L7` (Luôn đi từ rẻ đến đắt):**
  `L1` Sửa câu chữ prompt → `L2` Đổi tham số (`cfg/duration/seed`) → `L3` Re-roll tối đa **2 lần** (hỏng y hệt = lỗi xác định, dừng!) → `L4` Tạo lại ảnh keyframe/anchor → `L4.5` Dùng V2V edit pass giữ nguyên diễn xuất chỉ sửa bề mặt → `L5` Đổi cấu trúc cảnh → `L6` Cứu ở bàn dựng (cắt bớt 0.5s rẻ hơn gen lượt 4) → `L7` Bỏ cảnh nếu vượt quá 8% ngân sách dự án.
- **Luật 3 Cú Trượt (`Three-Strike Rule`):** Trượt quá 3 take cùng 1 cảnh → **CẤM re-roll lần 4**, bắt buộc chọn 1 trong 7 đòn đổi cấu trúc: (1) Rút ngắn thời lượng 40–50%, (2) Đẩy cận khung hình giấu tay/chân, (3) Bỏ bớt 1 hành động, (4) Chẻ thành 2 shot, (5) Khóa First + Last Frame, (6) Thay bằng cảnh phản ứng (reaction/insert), (7) Cho hành động xảy ra ngoài khung hình (off-screen) chỉ giữ tiếng + hệ quả.

---

## 7. ÂM THANH, LỒNG TIẾNG, HẬU KỲ & NGHIỆM THU CHUẨN PHÁT HÀNH

### 7.1 Kiến Trúc Âm Thanh Tách Lớp (Audio Spine)
1. **Nguyên tắc Vàng khi gen video AI:** Luôn yêu cầu **`No background music` (chỉ giữ SFX & thoại thực)** — nhạc nền AI tự nhồi vào từng clip 10–30s sẽ đứt gãy thô bạo ở mọi điểm cắt. Nếu model vẫn lỡ chèn nhạc (Seedance/Kling), kéo vào **Fuzz Puppy (`Video Audio Separator` — miễn phí)** hoặc DaVinci/CapCut tách bỏ stem nhạc, giữ nguyên stem thoại + SFX (`@jackvsai` #01).
2. **Giọng nói & Cảm xúc Diễn xuất Chuyên nghiệp:**
   - **Fish Audio Drama 3 (`@levelupwithblessing` #14):** Dùng thẻ chỉ đạo đạo diễn tiếng Anh thường ngay trước chữ cần diễn (`[voice trembling, struggling to hold back tears]`, `[pause]`, `[sigh]`, `[little laugh]`, `[angrily, raising her voice]`); dùng chế độ **`Audiobook → Blank Project`** khóa Voice ID cố định cho từng nhân vật trong cảnh đối thoại nhiều người; nghe đủ cả 2 take và dùng Highlight/Inpainting sửa đúng 1 từ sai thay vì tạo lại cả bài.
   - **ElevenLabs `eleven_v3` (`/with-timestamps` — `realaman90`):** Lấy mốc thời gian đến từng ký tự để căn thời lượng cảnh và điểm nhấn camera khớp chính xác vào từ nói (**VO-First Word-Synced Pacing**).
3. **Mẹo Dựng Tiếng Chuẩn Điện Ảnh:**
   - **Lớp keo dán âm thanh (`Ambient Glue`):** Trải 1 track âm thanh môi trường cực nhỏ (mưa nhẹ + gió / room tone) xuyên suốt toàn bộ timeline + **tách rời (unlink) âm thanh khỏi hình và crossfade mọi mối cắt** để xóa sạch tiếng *tách/bụp*.
   - **Quy tắc Master Cảnh Toàn (`Continuous Wide Master`):** Khi cắt xen cảnh toàn + cảnh cận đối thoại, giữ track hình+tiếng cảnh toàn chạy liền mạch, chỉ đè **hình** cảnh cận lên trên theo mốc Whisper — không bao giờ bị nhảy room tone.
   - **Cắt cứng nhạc nền chính xác theo giây (`align_music.py`):** Đừng bắt AI music tự dừng đúng giây 22s — tạo 1 bản nhạc có 2 đoạn tương phản rồi dùng `ffmpeg` cắt tại đúng mốc, fade 120ms, chèn khoảng lặng + 1 cú `sub-bass pulse` rồi nối đoạn êm.
   - **Thông số CapCut thực chiến cho Short Drama (`@thomascreates12`):** Nhạc nền đặt **`-12 dB`** (`Fade-in 1.5s`, `Fade-out 4s`); Phụ đề chữ trắng đậm, viền đen `40`, size `10`, `Y = -750`; Nhãn tên nhân vật hiện `2s` lần đầu xuất hiện, màu vàng, `Y = -360`.

### 7.2 Hậu Kỳ Đồng Bộ Màu, Chống Giật & Cổng Nghiệm Thu 2 Lượt
1. **Chuẩn hóa FPS & Chống Giật (`CFR Conform + RIFE`):**
   - Mọi clip từ nhiều model khác nhau bắt buộc ép về **CFR `24 fps`** (`ffmpeg -r 24 -vsync cfr -pix_fmt yuv420p`) và chuẩn hóa đúng độ phân giải (FLUX 3 Video ra `1920×1088`!).
   - Video local 8fps bị giật → chạy **`RIFE VFI` (`rife47/49`, `multiplier=2`)** + **`FlashVSR` / `SeedVR2`** upscale.
2. **Cân Màu Theo Đáy Đen `p1` (`realaman90`):** Khi ghép clip từ nhiều model (Seedance + Veo + LTX), dấu hiệu lộ "2 bộ phim khác nhau" lớn nhất là **mức đáy đen (`p1` luma)**. Đo `p1 / mean / p99` của từng clip và khớp đáy đen + 1 LUT/Adjustment Layer chung (nhẹ tay tăng nét + độ tươi cho hoạt hình).
3. **Chuẩn Âm Lượng Phát Hành:** Chạy **2-pass `ffmpeg loudnorm`** chuẩn **`I = -14 LUFS`, `TP = -1.5 dBTP`, `LRA = 11`**, AAC `256k`, `-movflags +faststart`.
4. **Cổng Nghiệm Thu 2 Lượt Xem Toàn Phần (`produce-ai-video` & `DirectorSKILL`):**
   - **Lượt 1 (Mắt Khán Giả):** Xem liên tục 1× không bấm dừng — ghi lại giây đầu tiên làm gãy cảm xúc/niềm tin.
   - **Lượt 2 (Soi Kỹ Thuật):** Xem lại ở 0.25×, xem tắt tiếng (soi lỗi hình/trục), nghe tắt hình (soi lỗi âm/thoại) theo **7 Cổng Cứng (A–G)**.
   - **Hội Đồng Chấm Mù (`Blind Jury` — `realaman90`):** Khi nhờ LLM chấm phim, **tuyệt đối KHÔNG gửi điểm vòng trước** (tránh hiện tượng neo điểm `7/10` mãi không đổi); luôn chạy mù 2 lượt độc lập để đo sai số.

---

## 8. TINH HOA KIẾN TRÚC ĐẠO DIỄN, QUẢN TRỊ & HẬU KỲ TỪ 21 REPO HỆ SINH THAI (12/2026)

*Chưng cất từ kiểm toán mã nguồn `openfilm`, `hyperframes`, `OpenMontage` (Clean-Room), `video-shotcraft`, `Toonflow-app`, `waoowaoo` (Clean-Room), và `HKUDS/ViMax` — chi tiết tại [File 06](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/06_PHAN_TICH_21_REPO_HE_SINH_THAI_AI_FILM.md) & [File 07](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/07_KIEN_TRUC_WEB_FLOW_VA_STACK_LOCAL_CLOUD_1STUDIO.md).*

### 8.1 Khóa Không Gian & Nhân Vật Nâng Cao (`ViMax` + `Toonflow` + `waoowaoo`)
1. **Cây Góc Máy Không Chu Trình (`Camera Tree` — `HKUDS/ViMax`):** Gom mọi shot cùng trục máy thành `Camera`, sắp thành cây đi từ góc rộng bao quát nhất (`CAMERA_0` = root) xuống trung cảnh / cận cảnh / reverse-shot, và bắt buộc liệt kê `missing_info` giữa cha–con để góc máy con luôn kế thừa 100% hình học bối cảnh từ góc máy cha. Khi làm phim từ tiểu thuyết dài (**Novel2Video**), dùng **FAISS RAG + `GlobalInformationPlanner`** để gộp mọi biệt danh của 1 nhân vật về 1 ID duy nhất và tách rạch ròi **`static_features`** (mặt, giới tính, hình thể) khỏi **`dynamic_features`** (quần áo, phụ kiện theo cảnh).
2. **Thứ Tự Ưu Tiên Tham Chiếu & Bài Test Áp Lực (`Toonflow-app/assetDesign.md`):**
   - Khóa cứng thứ bậc: **`Identity > Space & Action > Optics & Light > Style`**. *Ảnh tham chiếu là chân lý về danh tính* — viết mô tả ngoại hình dài dòng trong prompt sẽ **cạnh tranh với ảnh tham chiếu và làm méo mặt**!
   - **Bài Test 10 Lần + 4 Stress-Test Bắt Buộc:** Trước khi đưa nhân vật vào sản xuất, test ngay 4 trạng thái dễ hỏng mặt nhất (**Khóc · Cười lớn · Đang nói · Nghe điện thoại**).
   - **Kế Thừa Biến Thể (Variant Inheritance) & Bất Khả Xâm Phạm Khuôn Mặt:** Biến thể bị thương/rách áo/dính mưa phải kế thừa từ trạng thái gần nhất (không sinh lại từ ảnh sạch ban đầu); khi sửa ảnh/đổi áo, **khuôn mặt là vùng cấm đụng**.
   - **Prompt Versioning (Patch 1 Dòng):** Lưu mỗi prompt theo 4 khối (`Metadata / Nhật ký lỗi / Patch Log "chỉ sửa đúng 1 dòng" / Bản chốt`) kèm **4 bảng sổ cái** (Tài sản / Thử nghiệm / Take thắng / Bản giao).
3. **Chuẩn Đa Shot Xuyên Segment & Asset 4:3 (`waoowaoo` Clean-Room):**
   - Với model dài 15–30s (Seedance 2.5 / MiniMax H3), chia mỗi Segment thành nhiều mốc `[00:00–00:0X]` và **khóa cứng `[Trạng thái vào]` của Segment N+1 trùng khớp tuyệt đối `[Trạng thái ra]` của Segment N**; 100% diễn xuất chỉ viết bằng động từ vật lý.
   - Quy chuẩn Asset 4:3 gọn cho Canvas: Nhân vật = ảnh 4:3 chia đôi **trái cận mặt / phải toàn thân nền trắng**; Bối cảnh = ảnh 4:3 chính diện có **≥ 3 điểm neo không gian (spatial anchors)** và khoảng sàn trống đặt nhân vật.

### 8.2 4 Cổng Quản Trị Tự Động Chống Đốt Tiền & Chống "PowerPoint Biết Nhúc Nhích"
1. **Bộ Chọn Model 7 Chiều (`OpenMontage` Clean-Room):** Chấm điểm minh bạch ứng viên theo công thức `task_fit (30%) + quality (20%) + control (15%) + reliability (15%) + cost (10%) + latency (5%) + continuity (5%)`, lưu vào `decision_log.json` và tự nạp tài liệu prompt đúng của model trúng tuyển.
2. **Cổng Rủi Ro Slideshow 6 Chiều (`OpenMontage` Clean-Room):** Chấm 0–5 trên 6 trục (`repetition`, `decorative_visuals`, `weak_motion`, `weak_shot_intent`, `typography_overreliance`, `unsupported_cinematic_claims`). Trung bình **`>= 4.0` → CHẶN RENDER NGAY** để diệt triệt để phim AI trượt ảnh tĩnh!
3. **Chống Trả Tiền 2 Lần (`Resumable Paid Jobs` + `Idempotency Fence` + MCP `_confirmed`):** Không bao giờ tự retry POST trả phí khi timeout — phải lưu `job_path` để truy thu kết quả (`OpenMontage`/`waoowaoo`); mọi lệnh agent tốn tiền bắt buộc gắn cờ `_confirmed: true` hỏi duyệt Chủ tịch (`openfilm`); và nếu API chặn kiểm duyệt vô lý, chạy **LLM Prompt Safety Neutralizer** (`Pixelle-Video`) trung hòa từ ngữ nhạy cảm trước khi retry.
4. **Beat-Sync Toán Học OLS & Freesound 10ms RMS Peak (`video-shotcraft`):**
   - Không tin `tempo` vô hướng của `librosa` (hay lệch >2%) — chạy **hồi quy tuyến tính OLS** $t_i = t_0 + i \cdot T$ trên mảng beat (sai số ≤ ±15ms) và lọc 3 băng tần trống Butterworth: **Kick (40–160Hz)** chỉ lấy 2–3 cú mạnh nhất toàn phim làm slam, **Snare (150–500Hz + 1–3kHz)** làm điểm cắt cảnh, **Hi-hat (6–14kHz)** dẫn vi chuyển động.
   - SFX tự căn đỉnh tấn công theo cửa sổ **RMS 10ms (`peak_sec`)**, kiểm tra SHA-256 chống trùng, chống hiệu ứng "súng máy" bằng cách luân phiên 2 mẫu âm + giảm dần biên độ, và luôn xuất 2 bản **có BGM / không BGM**.

### 8.3 Đồng Chỉnh Sửa Người–AI (`overrides`) & Xuất Thẳng Sang Phần Mềm Dựng Phim Chuyên Nghiệp
- **Tách Rời Lớp Chỉnh Tay (`overrides` + 3-Way Semantic Merge — `openfilm` MIT):** Khi đạo diễn chỉnh tay chữ, vị trí, màu, audio fade trong Web Studio, lưu vào lớp `overrides` riêng và khóa track `locked` — giúp AI agent thoải mái viết lại code shot mà **không bao giờ phá hỏng chỉnh sửa thủ công của người thật**.
- **Xuất Đa NLE 1-Click (`openfilm` MIT + `video-shotcraft`):** Xuất trực tiếp **FCPXML** (Final Cut), **`xmeml v4`** (Premiere Pro & DaVinci Resolve — tự xuất đồ họa động thành MOV ProRes 4444 alpha và đặt footage gốc ở track ẩn bên dưới), và **CapCut / JianYing Draft** (dùng JS thuần `jianying.mjs` không cần Python, áp dụng quy tắc biên microsecond `f2us(f1) - f2us(f0)` chống `SegmentOverlap` và tách riêng track SFX bằng Greedy Lane Packing).

### 8.4 Cách Mạng Previs 0-Credit: Nguyên Lý "Striped Pill", Video→Control & 1,645 Preset Quang Học
1. **Nguyên lý "Viên Nhộng Sọc Chéo" (`sirioberati/ai-filmmaking-camera-control-seedance-2-5`, MIT):**
   - *Phát hiện cốt lõi:* Đưa hình nộm đất sét vào làm reference video khiến model copy cả chuyển động cứng đơ như game; đưa plate trống khiến diễn viên đứng sai vị trí. Giải pháp: dàn dựng bằng Mannequin 65 xương (Quaternius CC0) nhưng lúc render **ẩn hình nộm và thay bằng chốt ghim/viên nhộng sọc chéo (`pin`/`capsule`, 7 mã màu, 0 tay chân) + 1 chấm trắng `#f4f4f2` ở tầm mắt báo hướng nhìn** trên nền clay xám vô sắc (**cấm dùng wireframe/lưới checker `--marks`** vì sẽ rò rỉ sàn bàn cờ vào video!).
   - *Hiệu quả thực chứng:* Xuất **`1280×534` (21:9), `24fps`, `-an`, `<29s`** → trên phim 30s (`10 shots, 9 cuts`), **Pill Video đạt `9/9` cú cắt chính xác từng frame** (vượt xa Sketch Sheet chỉ trúng `1–3/9` cuts và lệch `0.2–0.8s`), đồng thời diễn viên diễn xuất tự nhiên 100%!
2. **Trích Xuất Control Layers Từ Video Tự Quay (`wassermanproductions/motion-previs-studio`, Apache-2.0):**
   - Dùng điện thoại tự diễn mẫu hoặc lấy clip reference → 1 bấm xuất **Production Pack** (`openpose_pose.mp4` chuẩn BODY_25, `ai_depth.mp4`, `edges.mp4` Canny, `lineart.mp4`, Blender import scripts) qua **MCP Server 11 tools** bơm vào **Wan 2.2 VACE / ControlNet / Seedance 2.5**. *(Lưu ý kỹ thuật: phải patch gỡ trần `8 fps` của `ai_depth.mp4` để khớp 16/24fps; không dùng `depth.mp4`/`normals_proxy.mp4` vì chỉ là grayscale Sobel).*
3. **Bộ Lọc Quang Học 1,645 Cinematography Presets (`poptechstudio/ai-cinema-studio-engine`, MIT):**
   - Áp luật tương thích máy quay–ống kính–vận động `is_valid_combo()` (**1,486** camera combos + **54** cấu hình 3-đèn `key/fill/back + Kelvin 1800K–10000K` + **105** film stock/effects) để chặn lỗi prompt bất khả thi vật lý (ví dụ: cấm ghép Bolex 16mm với Anamorphic, cấm `dolly_zoom` ở 8/14mm, cấm `whip_pan` >50mm).

---

### 8.5 Luật Cứng Xử Lý Hậu Kỳ Local Cho Clip AI 8s / 15s (Check Log & Đủ 100% ID Shot · Gen Chỉ Thoại Không Nhạc · Chuyển Cảnh Mượt · Nhạc Nền Hậu Kỳ Liền Mạch — `AF-ERR-83 / 84 / 87`)

> **Luật Thực Chiến Khóa Cứng 1STUDIO (Chủ tịch Tony):**
> 1. **Gen video CHỈ CÓ THOẠI, KHÔNG NHẠC NỀN (`no background music` bắt buộc trong 100% prompt video).**
> 2. **Các shot gen trên Flow bị lỗi BẮT BUỘC PHẢI GEN LẠI THAY THẾ — NGHIÊM CẤM BỎ QUA, NGHIÊM CẤM GHÉP THIẾU!**
> 3. **Nhạc nền xử lý 100% ở hậu kỳ Local**, ghép hợp lý xuyên suốt nhiều đoạn video để chuyển âm thanh & cảm xúc liền mạch.
> 4. **Chuyển cảnh khi hết mỗi đoạn video 8s hoặc 15s PHẢI MƯỢT MÀ** (tuyệt đối không nhảy giật cục).

**Quy trình 5 bước hậu kỳ Local khóa cứng (`0` ngoại lệ):**

0. **Bước 0 (CỔNG CHẶN BẮT BUỘC) — Check Log Gen Video & Kiểm Tra Đủ Đúng 100% ID Shot (`SHOT_001 → SHOT_NNN`):**
   - Chạy bắt buộc: `node E:\1studio\TOOLS\flow-ctl.mjs postprod-check "<project-dir>"`.
   - Đọc **log gen video** (`flow-bridge` / `corpus.jsonl` / queue log) + đối chiếu danh sách file thực tế trong `clips/`:
     - Mọi shot báo `error` hoặc không có file `SHOT_XXX.mp4` hợp lệ (`ffprobe` sạch, nội dung đúng cảnh) → **CHẶN HẬU KỲ NGAY (`POSTPROD_MISSING_SHOTS_BLOCKED`)**.
     - **BẮT BUỘC gửi gen lại bổ sung/thay thế đúng các ID thiếu hoặc lỗi** đến khi `100% SHOT_001 → SHOT_NNN` đầy đủ liên tục không khuyết bất kỳ ID nào rồi mới được bước sang Bước 1!
1. **Bước 1 — Xác Minh Chỉ Thoại & Chuẩn Hóa Mức Thoại Từng Clip 8s/15s (`Local Dialogue Bus 1`):**
   - Vì mọi video được gen ở chế độ **chỉ có thoại, không nhạc nền (`no background music`)**, vẫn chạy quét kiểm tra toàn bộ clip `8s/15s` ở local; nếu model lỡ rò rỉ nhạc nền lạ thì chạy **`Demucs v4 / Fuzz Puppy` ở local** bóc sạch 100% nhạc rác, giữ nguyên stem thoại + tiếng động nền sạch.
   - Chuẩn hóa độ lớn thoại mọi đoạn 8s/15s về cùng mặt bằng (`Bus 1 — Dialogue`: `-12 → -6 dBFS`) kèm micro-fade chống tiếng *tách/bụp* ở đầu/cuối clip.
2. **Bước 2 — Chuyển Cảnh Mượt Mà Khi Hết Mỗi Đoạn Video 8s Hoặc 15s (`Smooth 8s/15s Boundary Transition`):**
   - **Trim mép khựng:** Cắt gọt `0.20–0.40s` đầu/cuối mỗi clip AI 8s/15s nơi khung hình hay bị đứng cứng hoặc trễ nhịp chuyển động.
   - **Nối mượt đồng bộ:** Không ghép nhảy thô! Trong cùng bối cảnh dùng **Cut-on-Action** + `xfade` ngắn mượt (`0.20–0.30s`) + **J-Cut / L-Cut âm thanh (`0.5–1.2s`)**; khi chuyển phân cảnh/hồi phim dùng **`xfade=transition=dissolve/fade:duration=0.50..0.80`** đồng bộ chính xác với điểm chuyển nhạc.
   - Khớp **Đáy Đen `p1`** & áp 1 LUT / `ACES 2.0` thống nhất toàn hồi phim để 0 bị nhảy màu giữa 2 đoạn 8s/15s.
3. **Bước 3 — Nhạc Nền Xử Lý 100% Ở Hậu Kỳ Cho Cảm Xúc Liền Mạch (`Continuous Local Score — Bus 2 & Bus 3`):**
   - Trải **1 bản nhạc nền thống nhất (`Bus 3`)** ghép hợp lý xuyên suốt qua nhiều đoạn video 8s/15s trong cùng phân cảnh/hồi (sinh bằng `ACE-Step 1.5 XL` local hoặc nhạc bản quyền sạch).
   - Khi đổi cảm xúc/phân cảnh: **BẮT BUỘC giảm dần mượt (`afade=t=out:d=1.5..3.0:curve=qsin`)** hoặc **trộn chuyển nhạc (`acrossfade=d=2.0:c1=tri:c2=tri`)** — **CẤM cắt bụp nhạc khi âm lượng đang lớn!**
   - Kích hoạt **Sidechain Auto-Ducking (`-8 dB`, `attack 45–50ms`, `release 380–400ms`)** tự hạ êm nhạc mỗi khi có thoại `Bus 1`, và lót **Room-Tone / Ambience (`Bus 2`)** chạy liền mạch xóa mọi khoảng lặng chết.
4. **Bước 4 — Đóng Gói Master Ở Local & Kiểm Duyệt 2 Lượt 1×:**
   - Xuất master bằng FFmpeg local (`-fps_mode cfr`, `24fps`, `yuv420p`, `bt709`, **2-pass `loudnorm -14 LUFS` / `-1.5 dBTP`**, `+faststart`).
   - **Checklist bắt buộc trước khi duyệt:** (a) Log gen & ID `SHOT_001..N` đã đủ 100%, `0` shot thiếu/bỏ? (b) Mọi mối nối hết đoạn `8s/15s` có chuyển cảnh mượt mà không? (c) Video gen có sạch nhạc rác và nhạc nền hậu kỳ có liền mạch cảm xúc không cắt bụp không? (d) Âm lượng thoại giữa các đoạn có đồng đều không?

---

### 8.6 LUẬT CỨNG TIỀN KỲ: 6 Bộ Tài Sản Bắt Buộc Phải Gen & Khóa Trước Khi Gen Video (`PRE-PRODUCTION ASSET LOCK` — `AF-ERR-85 / 86`)

> **Luật Thép 1STUDIO (Chủ tịch Tony — Áp dụng cho Veo 3 / Google Flow & Mọi Model Video):** **CẤM TUYỆT ĐỐI** nhảy thẳng vào gen Video Text-to-Video cho một tập phim sản xuất khi chưa hoàn tất, duyệt hình và khóa đủ **6 Bộ Tài Sản Tiền Kỳ** dưới đây!

1. **Bộ 1 — Bộ Nhân Vật Hoàn Chỉnh (`assets/characters/<char_id>/` — Cho TỪNG Nhân Vật):**
   - **`turnaround_360/` (Bộ hình ảnh xoay 360°):** Tối thiểu 4 góc liền mạch trên nền trung tính, 0 rim-light, tay trống: **Chính diện (Front 0°) · Nghiêng 3/4 (45°) · Ngang (Side 90°) · Sau lưng (Back 180°)**.
   - **`expressions/` (Bộ ảnh khuôn mặt & cảm xúc):** Cận mặt độ phân giải cao khóa xương mặt/mắt/răng qua **6–8 biểu cảm chuẩn** (*Bình thường/Neutral · Cười lộ răng · Ngạc nhiên · Tức giận · Hoảng hốt · Tự đắc · Buồn/Khóc · Nói há miệng*) — đảm bảo lip-sync & diễn xuất không bị trôi mặt.
   - **`wardrobe_footwear_props/` (Bộ quần áo, giày dép & phụ kiện đi kèm):** Bảng tách món (Knolling / Breakdown Sheet) gồm đầy đủ **trang phục chính/biến thể, giày dép, mũ/khăn/túi, phụ kiện gắn trên người** kèm góc chi tiết chất liệu để AI không tự xóa mất giày/khăn hay bịa thêm áo giữa các cảnh.
2. **Bộ 2 — Bộ Background Đa Góc & Đa Chiều (`assets/backgrounds/<loc_id>/` — Cho TỪNG Bối Cảnh):**
   - Gen đầy đủ các chiều & các góc máy của **CÙNG 1 KHÔNG GIAN** trước khi quay cảnh nào:
     1. **`establishing_3_4`** — Toàn cảnh rộng 3/4 (khóa bố cục tổng thể + `≥ 3 điểm neo không gian` & hướng ánh sáng).
     2. **`reverse_180`** — Góc nhìn ngược 180° từ phía đối diện (chống hỏng trục khi cắt cảnh đối thoại/rượt đuổi).
     3. **`side_left_right`** — Góc ngang trái & phải (dùng cho cảnh chạy/tracking ngang).
     4. **`high_angle`** — Góc cao / Bird's-eye / Top-down (dùng cho cảnh rượt đuổi, toàn cục sân chơi).
     5. **`detail_closeup`** — Cận cảnh khu vực hành động/bàn ăn/cửa sổ/đạo cụ nền.
   - *(Khuyến nghị chuẩn hóa thêm `floor_plan` sơ đồ mặt bằng hoặc `trumanMap` 3D để không bao giờ đảo vị trí đồ vật.)*
3. **Bộ 3 — Bộ Đạo Cụ Chính (`assets/props/` — Hero Props Sheet):**
   - Từng đạo cụ xuyên suốt phim (VD: đũa phép, rương kho báu, thùng gỗ, bóng khổng lồ, vũ khí, điện thoại...) có ảnh sạch 2 góc + ảnh so tỉ lệ cạnh nhân vật.
4. **Bộ 4 — Style, Color & Lighting Lookdev Sheet (`assets/lookdev/`):**
   - Chốt tối thiểu 1 ảnh Lookdev mẫu cho **mỗi hồi phim** (khóa bảng màu, chất liệu bề mặt, giờ nắng/ánh sáng, độ sâu trường ảnh).
5. **Bộ 5 — Storyboard Keyframes (`assets/keyframes/` — Start Frame / End Frame):**
   - Gen ảnh khung mở đầu (và khung kết với cảnh chuyển biến mạnh) cho từng shot bằng model ảnh (`Nano Banana 2.1` trên Google Flow — chế độ **`--mode image`** hoặc `Banana AI`), **gắn trực tiếp ảnh từ Bộ 1 + Bộ 2 + Bộ 3 làm Ingredients (`Nhân vật` / `Cảnh` / `Thư viện`)**.
   - Duyệt xong ảnh Keyframe (rẻ, nhanh, sửa từng tấm không tốn credit video) rồi mới đẩy sang **Veo 3 (`Ingredients-to-Video` / `Frames-to-Video`)**!
6. **Bộ 6 — Voice Cast, Music Motif & Episode Runtime Lock (`assets/audio_bible/` + `preprod_lock.json`):**
   - Khóa mẫu giọng cho từng nhân vật, motif nhạc nền 3 hồi (liên tục, chống cắt bụp), và **khóa đủ số cảnh đúng thời lượng mục tiêu**:
     - Công thức chuẩn Veo 3 `8s/clip` (hiệu dụng `~7.35s` sau trim & chuyển cảnh): **1 phút = 9 cảnh · 2 phút = 17 cảnh · 3 phút = 25 cảnh**.
     - Khi chạy batch trên Google Flow: chia lô nhỏ **`≤ 5–6 cảnh/lô`**, `delay >= 90s`, và **đối soát `rendered === expected`** (thiếu shot nào bù ngay shot đó trước khi hậu kỳ).
   - **Cổng Khóa Tự Động Bằng Code (`Hard CLI Gate`):** Mọi dự án phim trước khi chạy `flow-ctl.mjs push --mode video` **BẮT BUỘC** vượt qua:
     ```powershell
     node E:\1studio\TOOLS\flow-ctl.mjs preprod-check "<project-dir>"
     ```
     Nếu thiếu bất kỳ bộ tài sản nào trong 6 bộ trên hoặc `preprod_lock.json` chưa ở trạng thái `LOCKED`, CLI sẽ **CHẶN LỆNH GEN VIDEO (`EXIT 1`)**!

### 8.7 Quy Trình Kiểm Định Forensic 24 FPS & 8 Luật Chống Trôi Nhất Quán Thực Chiến (`AF-ERR-88 → AF-ERR-95`)
> **Chưng cất từ kiểm toán 24 fps toàn bộ `4.412` khung hình bản Master 3 phút `BRUNO & THE PIPS EP01` ([FORENSIC_AUDIT_24FPS_EP01.md](file:///e:/1studio/PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/FORENSIC_AUDIT_24FPS_EP01.md)):**

1. **Băm `24 fps` + Đo Telemetry Toàn Bộ Frame Trước Khi Chốt Master:**
   - Trích xuất đủ khung hình `24 fps` (`ffmpeg -vf fps=24`), chạy script đo tự động trên 100% frame: **`frozenRuns`** (phải `= 0`), **đột biến `MAD > 3.0×` median nội shot** (phát hiện AI tự cắt cảnh ngầm trong clip 8s — `AF-ERR-90`), **độ sụt nét biên chuyển cảnh** (`AF-ERR-92`), và **biên độ nhảy `ΔLuma / ΔWarmth > 15` giữa các shot cùng Hồi** (`AF-ERR-93`).
2. **Dựng Bảng Soi `START / Q1 / MID / Q3 / END` Cho 100% Shot & Soi Trực Tiếp Với `BOARD_1/2`:**
   - Kiểm đếm quân số nhân vật nhóm (`N ≥ 4`, `AF-ERR-89`), kiểm định phụ kiện/trang phục không lệch từ khóa (`AF-ERR-95`), kiểm định **`propCount === 1` & không đảo tay cầm** (`AF-ERR-91`), kiểm định **không đảo trục 180° / không đảo tường cửa sổ** (`AF-ERR-94`).
3. **3 Nâng Cấp Bắt Buộc Để Đạt Nhất Quán `95%+` (Từ Thực Nghiệm EP01 → Chuẩn V2):**
   - **Diệt "Tiền Kỳ Giấy" (`AF-ERR-88`):** Ảnh `BOARD_1/2/3` & `keyframes/` PHẢI được đính kèm thật vào `Ingredients to Video` / `Start Frame (I2V)` khi chạy Flow/Veo/Kling/Seedance — không bao giờ chạy Text-Only T2V cho tập phim sản xuất!
   - **Đổi Chuyển Cảnh Nội Cảnh Sang `Cut-on-Action (0-frame)` + `J/L-Cut` (`AF-ERR-92`):** Dứt điểm bóng ma phơi sáng kép `-19.3%` độ nét của `0.25s xfade`; chỉ giữ `xfade` cho cảnh có khói/chớp phép và `dissolve 0.5–0.7s` cho đổi Hồi/Bối cảnh!
   - **Auto Per-Act Shot-Matching Color Grade (`AF-ERR-93`):** Chuẩn hóa tự động độ sáng & cân bằng trắng từng shot về đúng trục Hồi trước khi ghép!
