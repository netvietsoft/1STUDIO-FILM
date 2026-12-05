# 02 — CHUYÊN SÂU PHIM ANIMATION 3D, HOẠT HÌNH 2D, ANIME & MOTION GRAPHICS BẰNG AI

> **Tổng hợp tinh hoa chuyên biệt cho mảng Animation / Hoạt hình / Anime / Motion Graphics** từ:
> - **8 Kênh YouTube quốc tế** (`@higgsfieldanimation` #08 & #16, `@jackvsai` #01, `@higgsfieldai` #02 & #17, `@taoprompts` #13, `@yourivanhofwegen` #07 & #15)
> - **17 Video Facebook** (*Jolie Mê Xem Phim* #05, #06, #11, #13, #16)
> - **3 Repo GitHub** (`smixs/visual-skills`, `62656456/ai-film-skills` — FCML 59 chiêu Anime/Đông họa + 6 hệ chất liệu cách điệu, `realaman90/ai-film-skills` — HyperFrames)

---

## 1. CHỌN ĐÚNG MODEL THIẾT KẾ NHÂN VẬT HOẠT HÌNH (BENCHMARK THỰC CHIẾN)

Khi làm phim hoạt hình / animation chất lượng studio (không nhìn như "đồ chơi nhựa AI" hay "sticker cắt dán"), **model tạo ảnh nhân vật quyết định 80% đẳng cấp thẩm mỹ** (kiểm chứng trực diện từ `@higgsfieldanimation` #08 & `smixs/visual-skills`):

| Model Ảnh | Điểm mạnh | Điểm yếu khi làm Animation | Phù hợp nhất cho |
| :--- | :--- | :--- | :--- |
| **Higgsfield Soul 2.0** *(Vô địch Mỹ thuật)* | Nét cọ sắc rõ (visible sharp brushstrokes), ánh sáng–bóng đổ chia mảng phẳng có khối mà **không bị bóng nhựa 3D**, tỷ lệ cơ thể chuẩn, 16 phương án chỉ tốn `~$0.10` | Không hỗ trợ Img2Img edit trực tiếp trên ảnh có sẵn (xem Mục 2.2 cách xử lý bằng Seedance!) | **Hoạt hình nghệ thuật (Arcane / Spider-Verse / Watercolor / Painterly 2.5D)**, Concept Art nhân vật gốc |
| **Seedream 5.5 / 5.0 Pro** | Gương mặt hoạt hình cuốn hút, giữ được phong cách đồng nhất khi chuỗi hóa nhiều nhân vật/rồng/đạo cụ (`16:9`, `2K`, batch `2`), sửa chi tiết phẫu thuật bằng drag-and-drop cực tốt | Đôi khi làm nhân vật bị trẻ/gầy hơn brief hoặc **quên mất phụ kiện nhỏ ở góc sau lưng** (ví dụ mất vòng tay) → phải soi kỹ góc sau! | **Anime, 3D Stylized Animation, Phim hoạt hình thương mại YouTube**, sửa đổi từng chi tiết nhỏ (đổi màu áo, đổi táo thành cà chua) |
| **Nano Banana 2** | Đọc bố cục 3 góc sạch, chuyển **Line-Art 2D không chữ** và **đồng nhất phong cách giữa nhiều nhân vật** xuất sắc (FB #06) | Dễ bị viền đen dày, tô màu bệt kiểu sticker thiếu khối khi thiết kế nhân vật hoạt hình từ đầu | **Chuyển Line-Art 2D**, **Style Transfer đồng nhất cả dàn nhân vật**, Anime 2D phẳng, Storyboard |
| **GPT Image 2.5 (Sunburst / Flare)** | Tuân thủ bố cục phức tạp & chữ nhãn 100% (3-View có đường gióng `#CCCCCC`, Expression Grid `3×2`, Anime Card, 8-Panel Storyboard) | Bề mặt dễ bị **"búp bê 3D bóng nhựa"** thiếu chất họa sĩ vẽ tay nếu không re-texture | **Character Sheet kỹ thuật (3-View / Expression / Outfit Grid / Anime Card)**, **Storyboard lưới 5–8 khung**, **Chibi Vinyl** |

---

## 2. PIPELINE NHÂN VẬT HOẠT HÌNH ĐẲNG CẤP STUDIO (5 KỸ THUẬT ĐỘT PHÁ)

### 2.1 Chuẩn Bảng Thiết Kế Nhân Vật (Chọn 1 trong 3 Mẫu theo Dự án)
1. **Mẫu 1 — Character Bible 1 Trang chuẩn Pixar 3D (`KODA — Little Climber`, FB #13):**
   - Bố cục 5 khối trên nền trắng sạch: **(1) Bio ngắn** (`TYPE / PERSONALITY / BUILD / STYLE / AGE`), **(2) Bảng 7 chấm Color Palette**, **(3) 4 góc toàn thân** (Front / Side / 3/4 Hero Pose / Rear) + **3 góc đầu**, **(4) 6 Biểu cảm** (`Happy, Determined, Confused, Proud, Panicked, Dazed`), **(5) 3 Tư thế hành động đặc trưng**. Chỉ 1 trang duy nhất điều khiển cả bộ phim 3D bằng Seedance 2.5 / Vidfield!
2. **Mẫu 2 — Bộ 3 Tờ Kỹ Thuật (`smixs/patterns/character-design.md`):**
   - *Turnaround Sheet (3-View)*: Front + 3/4 (75° phải) + Back, có đường gióng chiều cao `#CCCCCC` (đỉnh đầu/vai/eo/gối/chân) + chấm màu hex có đường chỉ dẫn `#999999`.
   - *Expression Sheet (`3×2` hoặc `3×3`)*: Khóa cố định 1 góc đầu `3/4 trái`, cùng ánh sáng/tóc/áo, gắn nhãn in hoa (`NEUTRAL`, `HAPPY`, `ANGRY`, `SAD`, `SURPRISED`, `DISGUSTED`).
   - *Anime Character Card*: Trái 40% toàn thân · Phải-trên chân dung 3/4 · Phải-giữa 3 đạo cụ đặc trưng có nhãn · Phải-dưới 4–6 ô màu hex · Dải đáy stat block.
3. **Mẫu 3 — Chuỗi Hóa Toàn Thế Giới (`World-Locked Asset Chaining`, `@jackvsai` #01):**
   - Luôn tạo nhân vật chính trước → khi tạo nhân vật phản diện, rồng/thú cưng, phiên bản đeo mặt nạ, bối cảnh và đạo cụ (bùa hộ mệnh), **BẮT BUỘC đính kèm Character Sheet đã duyệt làm ảnh tham chiếu** để toàn bộ phim dùng chung 1 "gen mỹ thuật".

### 2.2 Chỉnh Sửa Ảnh Bằng Video 360° — Xóa Bỏ "Vệt Nhựa AI" (`@higgsfieldanimation` #08)
- **Vấn đề:** Khi lấy ảnh đẹp từ Soul 2.0 đem sang model chỉnh ảnh khác để sửa (ví dụ xóa phấn mắt, sửa cổ áo), model thứ 2 luôn làm lệch tỷ lệ và phủ 1 lớp bóng nhựa/"watermark AI vô hình" làm video sau đó trông rẻ tiền.
- **Giải pháp đột phá (`Video-Based Image Editing`):** Đưa thẳng ảnh gốc Soul 2.0 vào **Seedance 2.5** tạo clip **xoay 360° toàn thân trên bục trung tính** kèm lệnh chỉnh sửa (ví dụ *"remove violet makeup"*):
  - Thông số chuẩn: **`10 giây` · `3:4` · `1080p` · Không âm thanh (`No Sound`)**.
  - Soi từng frame kiểm tra lỗi dây áo/phụ kiện, rồi **dùng chính video 360° này làm Video Reference** cho các cảnh phim sau! *(Nếu cần tiết kiệm gấp 6× credit cho nhân vật phụ: dùng **MAGI-2** tạo clip 360° 10s!)*

### 2.3 "Phương Pháp Stanislavski" & Trích Xuất 3 Trạng Thái Trong 1 Clip 9 Giây (`@higgsfieldanimation` #08)
- **Thay đổi trạng thái hữu cơ (tóc rối/áo ướt/mệt mỏi):** Đừng dùng model ảnh vẽ lại hay chỉ gõ *"messy hair"*. Đưa sheet gốc vào Seedance 2.5 và cho nhân vật **trải qua nguyên nhân vật lý** (*"một cơn gió mạnh thổi rối tung tóc và áo nhưng giữ nguyên mặt và dáng đứng"*), đợi ổn định rồi **chụp màn hình đúng frame đó** làm ảnh tham chiếu trạng thái mới!
- **Tạo 3 phiên bản Tuổi / Trang phục đồng nhất trong 1 clip duy nhất:** Đưa sheet gốc vào Seedance 2.5 với thông số **`9 giây` (`3 giây đứng im cho mỗi phiên bản`, cắt cứng, khóa khung hình & ánh sáng y hệt), tỷ lệ `1:1`, `1080p`** (ví dụ: hiện tại / hồi trẻ tóc sẫm hơn / nằm viện mặc áo bệnh nhân) → chụp màn hình 3 frame tĩnh làm 3 reference sheet khóa cứng gương mặt!

### 2.4 "Thẻ Thử Vai Diễn Xuất" — Advanced Character & Creature Cards (`@higgsfieldanimation` #08)
Thay vì chỉ đưa ảnh tĩnh khiến nhân vật hoạt hình diễn cứng như robot, tạo **1 Video Card thử vai (`Self-Tape Audition`)** gồm `360° toàn thân + cận mặt diễn xuất cảm xúc + giọng nói/tiếng gầm thật (KHÔNG nhạc nền)`:
- **Nhân vật người:** **`15 giây` · `3:4` · `1080p`** (xoay 360° → cận mặt nhìn sang, cười nhẹ mệt mỏi, thì thầm *"It's okay, sweetheart"*).
- **Quái vật / Sinh vật giả tưởng:** **`15 giây` · `16:9` · `1080p`** (xoay 360° → biểu diễn cơ sinh học: dồn trọng tâm, dựng sống lưng, bụng phát sáng, nheo mắt + tiếng gầm sạch không nhạc nền).
- Sau đó tinh chỉnh giọng nói/tiếng gầm bằng **Seed Audio 1.5** → đưa Video Card vào cảnh nháp `480p`, `21:9` → chuyển biến hoàn toàn diễn xuất vi mô (ánh mắt liếc trước khi quay đầu, nhịp ngập ngừng, mắt rưng rưng)!

### 2.5 Đồng Nhất Phong Cách Nhiều Nhân Vật Hoạt Hình Bằng Line-Art 2D (`Nano Banana 2`, FB #06)
Khi dàn nhân vật đến từ nhiều nguồn/nhiều phong cách khác nhau:
1. Dùng Nano Banana 2 biến Nhân vật 2, 3 thành **2D Line-Art đen trắng sạch không chữ** (`将参考图转成2D线稿图，不要有任何文字。`).
2. Nạp `[Ảnh Nhân vật 1 chuẩn mỹ thuật]` + `[Line-Art Nhân vật 2]` vào Nano Banana 2 để tô màu & render lại theo đúng chất liệu của Nhân vật 1 (khóa mặt/tóc/kiểu dáng trang phục, chỉ định rõ màu vải & màu mắt).

---

## 3. QUY LUẬT MỸ THUẬT CÁCH ĐIỆU (2D / 2.5D / STOP-MOTION / ANIME / ĐÔNG HỌA)

### 3.1 Quy Luật "Ngữ Pháp Vật Liệu Phủ Toàn Thế Giới" (`62656456` — 6 Hệ Chất Liệu)
Khi làm hoạt hình cách điệu (*Đất sét/Claymation*, *Len chọc/Needle-Felt Stop-Motion*, *Giấy cắt/Paper Theatre*, *Gốm men/Glazed Porcelain*, *Tranh nham thái*, *Khắc đồng*), **bẫy chí mạng** là các yếu tố tự nhiên (**nước, mây, lửa, kính**) tự động trượt ngược về tả thực (photorealism)!
- **Luật bắt buộc:** Phải "dịch" cả nước, mây, lửa, khói sang đúng chất liệu của thế giới đó (ví dụ trong phim *Len chọc*: nước phải là *"các lớp vải nỉ xếp tầng và sóng sợi len"*, tuyệt đối không viết *"clear water"*).
- **Luật mô tả 2.5D:** Cấm chỉ ghi mỗi từ `"2.5D"` — phải nêu rõ 3 phần: (a) mức độ khối 3D & phối cảnh giữ lại, (b) bề mặt tô tay (brushwork) ra sao, (c) viền/outline xử lý thế nào.
- **Luật Negative Thông Minh (Tầng 3):** Trong hoạt hình/3D, **CẤM copy-paste chuỗi negative tả thực** (`"no anime, no cartoon, no 3D render"` — sẽ phá nát phong cách!). Chỉ loại trừ *lỗi cấu trúc, trôi phong cách, và photorealism ngoài ý muốn*.

### 3.2 Kho 59 Cơ Chế Máy Quay Chuyên Biệt Cho Anime & Đông Họa (`FCML cat20–cat22` từ `62656456`)
Thay vì dùng mãi cảnh trung/cận tĩnh nhàm chán, áp dụng bộ từ vựng máy quay siêu thực cho Anime & Đông họa Huyền huyễn:
- **Xuyên không gian & Chuyển hệ (`cat20`):** Biến hình chất liệu cùng không gian 2D↔3D (`fcml-099`, `fcml-108`), xuyên qua các mặt phẳng tách lớp (`fcml-100`), vòng lặp phi Euclid (`fcml-101`), tan rã rồi tái cấu trúc để chuyển cảnh (`fcml-102`).
- **Kể chuyện Huyền huyễn / Anime (`cat21`):** Long-take xuyên tỷ lệ vi mô→vĩ mô (`fcml-104`), góc nhìn quét siêu năng lực (`fcml-105`), bay vào đồng tử mắt chuyển sang hồi ức (`fcml-109`), bước vào không gian nội tâm (`fcml-111`), bám sát luồng năng lượng/VFX (`fcml-107`).
- **Chiến đấu Đông họa (`cat22`):** *Action Time-Slice* hiện đồng thời nhiều pha ra đòn (`fcml-073`), lia ngang song song 2 đối thủ (`fcml-112`), khóa camera bám chết vào mũi vũ khí (`fcml-113`), góc nhìn thứ nhất của chiêu thức VFX (`fcml-114`), đảo góc ngược ngay sau cú dịch chuyển tức thời (`fcml-115`), rơi tự do cùng nhân vật (`fcml-116`).

### 3.3 Ma Trận Chuyển Hoạt Hình / 2D Concept Art → Live-Action (`female-image-aesthetics`)
Giữ nguyên **silhouette táo bạo, tỷ lệ kỳ ảo và bảng màu bão hòa cao** (cấm "khử màu cho tối xám để trông thật"), đồng thời dịch 5 lớp: (1) Tỷ lệ cường điệu → giải phẫu người thật + dáng diễn viên; (2) Áo choàng/tay áo khổng lồ → đường cắt may, độ nặng & nếp rủ vải thật; (3) Giáp/vương miện/cánh tay máy → chốt gắn, khớp nối, dây chịu lực thật; (4) Mảng sáng cel-shading → nguồn sáng không gian có động cơ + ánh sáng hắt; (5) Họa tiết vẽ phẳng → thêu, khắc, khảm có độ nổi.

---

## 4. PIPELINE LAI 2D → 3D BLENDER → VIDEO AI (VŨ KHÍ TỐI THƯỢNG CHO ANIMATION)

### 4.1 Biến Bất Kỳ Tranh Minh Họa 2D Nào Thành Nhân Vật 3D Có Rig & Chuyển Động Mượt (`@higgsfieldanimation` #16)
Kiểm chứng 3 phương án cho thấy **Pipeline Lai (2D → Blender 3D Rig/Playblast → Seedance 2.5)** đè bẹp cả 2 cách làm thuần túy:

| Phương án | Ưu điểm | Nhược điểm | Xếp hạng |
| :--- | :--- | :--- | :---: |
| **1. Thuần 2D Image-to-Video (không có Blender ref)** | Giữ chất giấy vẽ tay 2D | **Hỏng trọng lượng, sai thời gian, tay/đạo cụ méo mó** | ★★☆☆☆ |
| **2. Thuần Render 3D Blender** | Chỉnh được từng đường cong animation, khớp cơ học chuẩn 100% | Diễn xuất mặt cứng, mất chất nét chì/giấy vẽ tay (trừ khi phủ thêm Grease Pencil) | ★★★☆☆ |
| **3. LAI: Blender Playblast → Seedance 2.5 (+ Ảnh 2D gốc & Nền)** | **Đỉnh cao nhất:** giữ chặt trọng lượng & blocking 3D + AI tự thêm ease-in/out mượt, diễn xuất mắt/mày/miệng tự nhiên & giữ trọn chất màu nước 2D! | Video đầu ra đã bake (sửa timing phải sửa trên Blender rồi render lại) | ★★★★★ |

**Quy trình 5 bước thực thi bằng GPT-6 Astra / Claude + Blender + Higgsfield Bridge:**
1. **Tạo & Sửa Tranh 2D:** Vẽ nhân vật màu nước bằng **Soul 2.0** → sửa chi tiết bằng **Seedream 5.0** (*"swap all apples for red tomatoes, keep everything else the same"*).
2. **Tạo Ảnh T-Pose Tay Trống + Tách Riêng Đạo Cụ:** *Tuyệt đối không rig từ dáng đang cầm đồ!* Yêu cầu: *"Put character in a T-pose with empty hands, with separate reference images of the [props]."* Tạo thêm góc sau lưng (~80% chuẩn là đủ để dựng khối 3D).
3. **Dựng Mesh + Texture + Rig Tự Động Trong Blender (~40–120 phút tự chạy bằng Python):** Yêu cầu agent giữ clean topology, skin weights, parenting đúng, tách rời đạo cụ và **bắt buộc ghi `"Show the build process as you work"`** để giám sát.
4. **Diễn Hoạt Theo Công Thức "Thực Tập Sinh Nghĩa Đen" (`Literal Junior Intern`):** Không ra lệnh chung chung — phải liệt kê đủ 6 key pose: **`resting position → anticipation → lifting → contact → action peak → returning to rest`**, khớp nối **`shoulder → elbow → wrist + subtle head & torso follow-through`**, và cấm trượt/xuyên đạo cụ (*"no sliding or clipping"*). Luôn xoay góc nghiêng kiểm tra tiếp xúc thật!
5. **Phủ Chất Mỹ Thuật 2D Qua Seedance 2.5:** Xuất Playblast Blender (`24fps`, `MP4`) → nạp làm Animation Reference + `[Image 1: Tranh 2D nhân vật]` + `[Image 2: Bối cảnh màu nước Soul 2.0]` + thêm lệnh **`"Add gentle ease-in and ease-out so the movement feels more natural"`**.

### 4.2 Tái Skin 1 Cảnh 3D Thành Nhiều Phong Cách Hoạt Hình Trong 1 Ngày (`@higgsfieldai` #02)
Dùng **Kiến trúc Prompt Hai Nửa (`Two-Half Prompt`)**: Giữ nguyên video Playblast Blender 3D (khóa 19 góc quay & nhịp cắt rượt đuổi), chỉ đổi lớp văn bản phong cách → xuất ngay **3 bản hoạt hình khác nhau (2.5D, 2D Mực Tàu trên giấy, 3D Toybox)** khớp nhau từng khung hình!

---

## 5. MOTION GRAPHICS, EXPLAINER & VIDEO HOẠT HÌNH 60FPS BẰNG CODE (0 AFTER EFFECTS)

Kết hợp tinh hoa từ **Claude Fable 5.2 / Opus 5.5** (`@higgsfieldai` #17, FB #05 & #16) và **HyperFrames** (`realaman90` — thay thế Remotion nhờ không cần bundler, có `hyperframes check` kiểm tra layout/contrast trong 2 giây):

### 5.1 4 Cấp Độ Sản Xuất & Chi Phí Thực Tế (`@higgsfieldai` #17)
| Cấp độ | Sản phẩm | Kiến trúc tối ưu | Chi phí thực tế vs Thuê Freelance |
| :--- | :--- | :--- | :--- |
| **Level 1** | **2D Brand Explainer (30s)** | Sinh 16 nhân vật bằng **Soul 2.0** (`~$0.10`) → chọn 1 ảnh → cho Claude Code dựng & diễn hoạt theo ảnh tham chiếu + lồng tiếng & nhạc qua MCP | ~2 giờ · **`$40` Claude + `26` credits** *(vs `$800–$2,500`)* |
| **Level 2** | **Podcast / Talking-Head Viral + Kinetic Text** | **Giai đoạn 1:** Mở rộng góc máy bằng Seedance ở `480p` → chốt `4K` (không chữ). **Giai đoạn 2:** Đắp chữ động & **tự cắt nền (rotoscope) người nói** để chữ chạy phía sau đầu! | ~2 giờ · **`$35` Claude + `~930` credits** *(vs `$500–$1,500`)* |
| **Level 3** | **Quảng cáo Sản phẩm 3D Exploded View (18s — 0% AI Video, 0% Blender)** | 100% mô hình 3D chuột/kính tách lớp linh kiện, speed ramp, callout dựng bằng **Code** → xuất bản câm 18s → gửi **Seedance 2.5 qua MCP** tạo SFX khớp chính xác từng frame! | ~4 giờ · **`$97` Claude + `63` credits (chỉ audio)** *(vs `$3,000`)* |
| **Level 4** | **SaaS Feature Launch Video 4K (20s)** | Thu **Brand Kit** (Logo, màu, 2–3 video mẫu) → **Vẽ trước 5 khung SVG tĩnh** (nét tuyệt đối ở 4K, ghép media Higgsfield) → duyệt 5 khung mới diễn hoạt camera 3D. Sửa chữ/màu tốn **`0` credit video**! | ~3–4 giờ · **`$50` Claude + `~650` credits (`~$35`)** *(vs `$1,000–$5,000`)* |

### 5.2 6 Luật Cứng Làm Motion Graphics Bằng Code Không Bị Phèn
1. **Luật #1 — Assets First (Chốt Tài Sản Trước):** Không để AI tự vẽ nhân vật bằng SVG/Canvas thuần (trông rất nghiệp dư). Tạo nhân vật minh họa bằng **Soul 2.0 / Banana AI** trước rồi mới đưa vào code diễn hoạt.
2. **Luật #2 — Thư Mục Tham Khảo Bắt Buộc (FB #05):** Không có ảnh/video mẫu về màu sắc, nhịp camera và ngoại hình sản phẩm → AI sẽ "lười" và tự bịa sai thiết kế.
3. **Luật #3 — Một Việc Một Lần (Tách Video Khỏi Motion Graphics):** Phải khóa xong video `4K` trước khi đắp chữ/đồ họa; gộp chung sẽ khiến mỗi lần sửa 1 từ phải render lại cả clip 4K cực tốn tiền!
4. **Luật #4 — 5 Khung SVG Styleframes / Bản Phác Thảo Phân Cảnh + Cross-AI Critique:** Luôn xuất bản phác thảo phân cảnh đánh số trước → gửi cho AI thứ 2 (GPT/Gemini) soi lỗi lệch trọng tâm & góc máy xa → sửa trước khi viết code animation.
5. **Luật #5 — Match-Cut & Kỷ Luật Chữ (FB #05):** Vật thể cảnh trước phải nối mượt thành điểm bắt đầu cảnh sau (chuyển động/lia máy/mask); **chữ chú thích chỉ được hiện SAU KHI động tác chính dừng ổn định**.
6. **Luật #6 — Con Người Bắt Buộc Xem Playback Thật & Đóng Gói Skill:** LLM chỉ soi được ảnh tĩnh (`check the frames`), **không cảm nhận được nhịp chậm/nhanh hay âm thanh liên tục** → người thật xem bản preview độ phân giải thấp, gom toàn bộ ghi chú nhịp cắt vào **1 prompt sửa duy nhất**, xuất `1080p/4K 60fps`, rồi yêu cầu AI **đóng gói thành Reusable Skill** cho lần sau!

---

## 6. ANIMATIC KEYFRAMES & BẢNG STORYBOARD CÓ GẮN THỜI LƯỢNG (`smixs/visual-skills`)

Khi cần làm Animatic tốc độ cao (đặc biệt hành động/đua xe/hoạt hình không cần lời):
- **Ánh xạ Thời lượng → Lưới Storyboard 1 Ảnh (khung `16:9` sát cạnh không viền trắng):**
  - Cảnh **`≤ 9 giây`** → Lưới **`3×3` (9 ô)** (ví dụ `5s` = 8×0.5s + 1×1s)
  - Cảnh **`9–12 giây`** → Lưới **`3×4` (12 ô)** (mỗi ô `1s`)
  - Cảnh **`> 12 giây`** → Lưới **`4×4` (16 ô)** (ví dụ `15s` = 14×1s + 2×0.5s)
  - Gắn nhãn tối nền chữ trắng **bên trong góc từng ô** (trên-trái = số ô, trên-phải = thời lượng `0.5s/1s/2s`) để khi cắt ô không mất nhãn; **cấm 2 ô giống nhau** (bắt buộc đổi cỡ cảnh, góc máy hoặc vị trí tiền–hậu cảnh).
- **6 Kỹ Thuật Tạo Cảm Giác Chuyển Động Trên Ảnh Tĩnh (`Motion-as-Still`):**
  (1) Chủ thể sắc nét trên nền kéo vệt nhòe theo hướng (`sharp hero + smeared world`), (2) Chỉ 1 chi tiết chuyển động nhòe (lốp xe/tay gạt), (3) Vệt whip-pan toàn khung còn lại 1 bóng hình, (4) Chừa khoảng trống âm phía trước hướng lao tới, (5) Tách sâu nông macro, (6) 1 khung đóng băng sắc nét 0 blur đặt cạnh các khung nhòe để tạo cú giật thị giác!

---

## 7. VŨ KHÍ CHUYÊN SÂU CHO ANIMATION, ANIME & MOTION GRAPHICS TỪ 21 REPO HỆ SINH THAI (12/2026)

### 7.1 3D Previs Ngay Trong Trình Duyệt & Hậu Kỳ Anime Local (`Toonflow-app` MIT)
- **`trumanMap` (Three.js — 64 bối cảnh, >80.000 asset):** Không cần mở Blender nặng nề cho các tập Short Drama / Hoạt hình ngắn — đặt nhân vật & máy quay 3D bạch mô trực tiếp ngay trong node Canvas của `Toonflow-app`, xuất thẳng **ảnh phân cảnh 4-view hoặc video bạch mô** kéo dây nối sang Seedance 2.5 / MAGI-2 / Wan 2.2!
- **Hậu kỳ ONNX Local tích hợp sẵn:** Dùng **`Anime4K`** (3 mức làm nét viền hoạt hình 2D), **`RIFE 4.25 Lite`** (bù khung 16fps → 32/48fps mượt như studio), **`Real-ESRGAN x4`** và **`ORMBG`** tách nền ngay trên máy 0 đồng.

### 7.2 Khóa Nhân Vật & Nét Vẽ Hoạt Hình 100% Bằng Character/Style LoRA (`ostris/ai-toolkit` + `Impact-Pack`)
- **Tại sao LoRA là "đòn kết liễu" cho Series Hoạt hình dài tập?** Với phim dài 10–50 tập (2D Anime hoặc 3D Pixar), chỉ dùng ảnh ref đôi khi vẫn trôi nét vẽ/tỷ lệ ở góc khó. Giải pháp chuẩn 2026:
  1. Tạo **15–30 ảnh sạch** nhân vật ở nhiều góc/biểu cảm → nạp vào Web UI **`ostris/ai-toolkit` (`:8675`, MIT)**, tự gắn chú thích bằng **`Qwen3-VL`** tích hợp.
  2. Train **Image Character LoRA** (`FLUX.1/2/3` hoặc `Qwen-Image 2.1`) và **Video Character LoRA cho `Wan 2.2 A14B MoE`** (`num_frames: 1` chỉ từ ảnh tĩnh, chạy trên **1 card 24GB VRAM** với `uint4 ARA` + `switch_boundary_every: 10` ra cặp LoRA `HIGH + LOW`).
  3. **2 Tham số bắt buộc bật khi train:**
     - **`DOP` (`Differential Output Preservation`):** Chống **tràn mặt (class bleed)** — khi cảnh có 2 nhân vật đứng cạnh nhau, nhân vật phụ sẽ KHÔNG bị biến thành bản sao nhân vật chính!
     - **`content_or_style`:** Chọn `'content'` ($t^3$) cho Character LoRA; chọn `'style'` ($1 - t^3$) cho **Style LoRA** khóa cứng nét cọ/màu toàn bộ series!
  4. **Cảnh có nhiều nhân vật trên cùng 1 khung hình:** Dùng **`ComfyUI-Impact-Pack` v9.4** (`SAM3VideoDetectorSEGS` + `FaceDetailer` + `ImpactWildcardEncode` theo nhãn `[LAB]`) để tự động áp **LoRA Nhân vật A cho mặt 1** và **LoRA Nhân vật B cho mặt 2** trong cùng 1 shot!

### 7.3 Cảnh Báo Kỹ Thuật Lip-Sync & Face Swap Cho Hoạt Hình 2D / Anime
- **TUYỆT ĐỐI KHÔNG dùng `ComfyUI-ReActor` cho Anime 2D / Chibi / Nhân vật phi-nhân-loại** (detector `det_10g` & `inswapper`/`hyperswap` train trên mặt người thật sẽ không nhận diện hoặc dán mặt người thật lên đầu anime; ngoài ra weights `inswapper_128`/`buffalo_l`/`CodeFormer` bị cấm thương mại!).
- **Cẩn trọng với `bytedance/LatentSync` (v1.5/v1.6) cho Hoạt hình 2D:** Dù mạnh cho người thật và 3D CGI bán thực (nhất là v1.6 512×512 sắc răng/môi), trong code `face_detector.py` nó phụ thuộc cứng InsightFace và **crash ngay nếu chỉ 1 frame mất mặt** hoặc gặp nét vẽ 2D phẳng/góc nghiêng.
- **Giải pháp chuẩn cho Hoạt hình 2D & Biểu cảm toàn mặt (Local 0đ):** Dùng **`kijai/ComfyUI-WanVideoWrapper`** với **`InfiniteTalk` / `MultiTalk`** (đa người nói, dài vô hạn), **`HuMo`** (Whisper + ảnh ref), **`Wan 2.2 S2V`**, hoặc **`Ovi`** (sinh đồng thời Video + Audio) — diễn hoạt đồng bộ cả miệng, mắt, lông mày và cử động đầu tự nhiên theo giọng nói!

### 7.4 Hoạt Hình Vector 2D 0$ API (`OpenMontage` Ink Theater & `character-animation` 10 Stages)
- Với hoạt hình giải thích / kể chuyện stick-figure hoặc nhân vật 2D phẳng (cần chi phí gần như 0$):
  - Quy trình **10 giai đoạn `character-animation`** bổ sung 2 chốt chặn sống còn trước khi dựng cảnh: **`character_design`** (tách bộ phận SVG cục bộ) → **`rig_plan`** (bộ xương + `pose_library` + `action_timeline` + kiểm định QA nhân vật).
  - Ý tưởng đột phá **CMU Mocap 3D BVH → 2D Vector Puppet + 2D FABRIK Inverse Kinematics** (như `ink-theater` của OpenMontage — *lưu ý OpenMontage là AGPL-3.0 nên chỉ dùng nội bộ hoặc viết sạch Clean-Room dùng dữ liệu CMU Mocap vốn miễn phí thương mại*): chuyển động đi/chạy/nhảy/vẫy tay/khiêu vũ mượt như hoạt hình vẽ tay (có `feTurbulence` line-boil seek-safe) chạy 60fps trên HyperFrames với **0$ phí gen video AI**!

### 7.5 Nâng Cấp Chuẩn Code Motion Graphics 2026: `HyperFrames` (Apache-2.0) + `Video-Shotcraft` (124 Cards)
- **Vì sao chọn `heygen-com/hyperframes` (Apache-2.0) thay thế hẳn `Remotion`?**
  - **Sạch bản quyền công ty:** Thoát **Remotion Company License** (thu phí đội >3 người). *(Lưu ý nhỏ: nếu làm SaaS builder bán ra ngoài cần kiểm tra GSAP Standard License trong `CREDITS.md`, có thể dùng WAAPI/CSS/custom `FrameAdapter` thay thế).*
  - **Không cần React/bundler:** Viết thẳng HTML/CSS/JS, 0 MB `node_modules` trong dự án; FFmpeg **pre-extract `<video>` → `<img>`** diệt 100% lỗi seek lệch frame; hỗ trợ sẵn **449 Registry Blocks/Components** (`npx hyperframes add`), **`frame.md`** (chuyển `DESIGN.md` sang khung hình video), **`<hf-audio-group>` DSP + voiceover carve**, và **WebMCP (`document.modelContext`)** cho Agent đồng chỉnh sửa trên Browser Studio (chịu tải 50.000 phần tử timeline).
- **Kho 124 Shot Recipe Cards & Nguyên tắc `FIXED vs Exposed` (`Vincentwei1021/video-shotcraft`, Apache-2.0):**
  - Chuyển thể **124 công thức shot SaaS/Promo** (10 nhóm: typography, ui-entrance, effects, transition, interaction, opening, camera, rhythm, outro, data — có sẵn công thức toán học & danh sách lỗi `已知坑`) sang HyperFrames.
  - Khi làm giao diện sửa nhanh cho người dùng/khách hàng: **CHỈ mở Inspector cho nội dung/màu/cỡ chữ (Exposed Props), KHÓA CỨNG (`FIXED`) các thông số nhịp điệu (easing, stagger, camera path)** để chỉnh chữ không bao giờ phá hỏng độ mượt điện ảnh!

### 7.6 Chuỗi 3D Auto-Rig & Hậu Kỳ Hoạt Hình Hoàn Thiện 100% (Đợt 3 — [File 08](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/08_HE_SINH_THAI_BO_SUNG_100_PHAN_TRAM_VA_HUGGINGFACE.md))
- **1 Ảnh → 3D Rig Sẵn Sang Blender Trong 2 Phút:** **`microsoft/TRELLIS.2-4B` (MIT)** sinh 3D Mesh + 4 kênh PBR *(vá bỏ `nvdiffrast` UV bake để sạch 100%)* → **`VAST-AI/UniRig` (container tách GPL, ≥8GB VRAM)** tự động gắn xương **Mixamo 52 bones + skin weights** cho cả người, anime lẫn quái vật/thú → **`ahujasid/mcp-for-blender` v2.5** (`DISABLE_TELEMETRY=true`, 17 tools) tự kiểm tra `weights`/`ground`, xem `xray` + filmstrip `frames` và xuất Playblast 0-credit!
- **Chỉnh Vi Biểu Cảm Mắt/Môi Sau Khi Gen (`LivePortrait` MIT — 67 FPS, 2–4GB VRAM):** Không lỗi thời trước WanAnimate/InfiniteTalk — dùng làm pass hậu kỳ chỉnh nhẹ ánh mắt, nụ cười, khép miệng giữ nguyên 100% nền gốc *(bắt buộc thay detector `InsightFace` NC bằng **MediaPipe Apache-2.0**)*. Còn **`ToonCrafter`** (512×320, 8fps) đã lỗi thời cho production 2026 → dùng **Wan 2.2 FLF2V / Veo 3.1**.
- **Upscale 4K Riêng Cho Hoạt Hình / Anime 2D:** **CHỌN `FlashVSR v1.1` / `FlashVSR+` (Apache-2.0, 11.5–17 FPS, `TinyLong` O(1) VRAM)** để giữ mảng màu phẳng cel-shaded & đường nét sạch mượt — **tránh dùng `SeedVR2` cho Anime 2D** vì `SeedVR2` thiên mạnh photorealistic dễ sinh hạt/nét gắt trên mảng phẳng!
- **Nhạc Phim & Thoại Hoạt Hình Local 0đ Sạch 100%:** **`Fun-CosyVoice3`** (Anh/Trung/Nhật/Hàn, có `[laughter]/[sigh]`) + **`VieNeu-TTS-v3-Turbo`** (Tiếng Việt) + **`InfiniteTalk` / `LongCat-Video-Avatar-1.5`** (lip-sync cả đầu & cơ thể cho Anime) + **`ACE-Step 1.5 XL` (MIT)** thay Suno kèm tách **12 Stems** & train **Series OST LoRA** (8 bài/1h)!
