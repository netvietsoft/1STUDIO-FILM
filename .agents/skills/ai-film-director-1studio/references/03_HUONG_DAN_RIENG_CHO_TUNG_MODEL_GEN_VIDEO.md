# 03 — BỘ TRI THỨC ÁP DỤNG RIÊNG CHO TỪNG MODEL GEN VIDEO, ẢNH & GIỌNG (2026–2027)

> **Tổng hợp đối chiếu thực nghiệm từ:** 18 Masterclass YouTube (8 kênh, bao gồm các bài test đối đầu trực diện `#12`, `#13`, `#18`), 17 video Facebook (*Jolie Mê Xem Phim*), và 3 Repo GitHub (`smixs/visual-skills`, `realaman90/ai-film-skills` v2.3.0, `62656456/ai-film-skills`).
> **Mục đích:** Mỗi model gen video có "tính khí", cú pháp riêng, giới hạn tham chiếu và **cạm bẫy ẩn** khác nhau. Tuyệt đối không dùng chung 1 prompt cho mọi model — hãy tra đúng mục model bên dưới trước khi bấm Generate!

---

## 1. BẢNG ĐỊNH TUYẾN CHỌN MODEL TỐI ƯU (ROUTING MATRIX 2026–2027)

| Nhu cầu cảnh quay | Model Số 1 (Chất lượng) | Model Thay Thế / Tiết Kiệm | Lý do cốt lõi (Đã kiểm chứng thực tế) |
| :--- | :--- | :--- | :--- |
| **Phim ngắn Live-Action / Drama cảm xúc / Thoại tinh tế** | **Seedance 2.5** | **FLUX 3 Video** / **Veo 3.1** | Seedance 2.5 vô địch vi diễn xuất (mắt rưng rưng, thì thầm, căng hàm), tuân thủ góc máy phức tạp & ánh sáng điện ảnh mềm |
| **Phủ texture lên Blender 3D Greybox / Blocking 2D Sketch** | **Seedance 2.5** | **MAGI-2** *(rẻ 6×)* | Seedance 2.5 & MAGI-2 là 2 model duy nhất bám sát chuyển động khối 3D mà không biến dạng (Kling 4.0 & Wan 3.0 trượt bài test này — YT #18) |
| **Quảng cáo UGC / Hoạt hình 2D–3D / Video 360° Nhân vật (Cày số lượng lớn)** | **MAGI-2** *(rẻ 6×: `<$1` vs `$5`)* | **Kling 3.0 Turbo** / **LTX 2.5** | MAGI-2 rẻ gấp 6 lần Seedance 2.5, giữ nguyên framing ảnh gốc & chất iPhone UGC thật (không tự "điện ảnh hóa" quá đà) |
| **Character Swap / Face Swap trên video thật** | **Kling 4.0** / **Higgsfield `/genjutsu`** | **Kling 3.0 Omni** | Kling 4.0 khớp môi/răng cực thật và ít bị chặn kiểm duyệt mặt người thật hơn Seedance 2.5 & Wan 3.0 (YT #18) |
| **Chèn VFX (Sét, năng lượng, phép thuật) lên video quay thật** | **Wan 3.0** | **Gemini Omni 1.1 Flash** *(Video Edit)* | Wan 3.0 giữ nguyên 100% framing gốc & hắt sáng VFX cực mượt (Seedance 2.5 hay tự ý đổi khung hình gốc — YT #18) |
| **Cảnh khóa chính xác Khung Đầu → Khung Cuối (Time-lapse / Biến đổi không gian)** | **Veo 3.1** *(Google Flow, 8s)* | **FLUX 3 Video** *(tối đa 10 keyframe)* | Veo 3.1 nội suy First+Last Frame mượt tuyệt đối không nhảy cắt, giữ chặt đạo cụ phông nền (YT #12) |
| **Quay nháp siêu rẻ + Chỉnh sửa đối thoại từng lượt** | **Gemini Omni 1.1 Flash** (`360p $0.03/s`) | **FLUX 3 Video** (`draft $0.06/s`) | Nháp `360p` → chỉnh qua `--previous` → upscale `1080p/4K`; FLUX 3 `draft→enhance` tiết kiệm 2/3 chi phí |
| **Chạy Local 0 Đồng / Không kiểm duyệt / Tùy biến Node** | **ComfyUI + Wan 2.2 / LTX 2.3 / Wan 2.1** | **LTX 2.5 Fast** (Cloud rẻ) | Chi phí `0 đồng`, gắn thêm `RIFE VFI` (`rife47/49`) khử giật 8fps + `FlashVSR/SeedVR2` upscale |
| **Motion Graphics / Explainer / Product 3D Exploded / Chữ động 60fps** | **Claude Fable 5.2 / Opus 5.5 + HyperFrames** | **Remotion** | Chữ nét tuyệt đối 4K, sửa chữ tốn `0` credit video, tách nền rotoscope người nói bằng code |

---

## 2. HƯỚNG DẪN CHUYÊN SÂU TỪNG MODEL GEN VIDEO

---

### 2.1 SEEDANCE 2.5 & SEEDANCE 2.0 (ByteDance / Dreamina / Higgsfield / OpenArt)
*Nguồn: `smixs/seedance-25.md`, `realaman90`, YT #01, #02, #04, #07, #08, #09, #10, #11, #13, #18, FB #04, #10.*

- **Thông số cốt lõi (2.5 vs 2.0):**
  - **Thời lượng:** 2.0 tối đa `15s`; **2.5 lên tới `30s` single-pass** (nested extension `≤60s`, Ultra Long mode `30–180s`). Luôn áp **Quy tắc bộ đệm +1s** (viết hành động `9s` → gen `10s`; viết `29s` → gen `30s`).
  - **Giới hạn tham chiếu (2.5):** Trần kỹ thuật **50 file** (`30 ảnh + 10 video + 10 audio`). **Vùng ổn định thực tế (Sweet Spot):** chỉ dùng **1–8 ảnh** (9–12 mất ổn định) và **1–5 video/audio ref** (mỗi clip 5–10s). Không nhồi collage khi >5 chủ thể — tách ảnh rời từng nhân vật.
  - **Chi phí & Chế độ nháp:** Đắt nhất thị trường (~`$5` cho 30s/1080p; `~500–700 credits` 720p). **BẮT BUỘC chạy `Draft Mode / 480p` trước**, duyệt xong mới xuất `1080p`.
- **Cú pháp độc quyền Seedance 2.5:**
  - **4 cặp ký hiệu âm thanh (chỉ 2.5):** Nhạc **`( )`** · SFX **`< >`** · Thoại **`{ }`** · Chữ/Tiêu đề **`【 】`**.
  - **Công thức thoại 11 ngôn ngữ:** `Ngôn ngữ + Giọng vùng miền + Cách diễn đạt + Người nói + {Lời thoại nguyên văn}` *(phải ghi lời thoại nguyên văn, nếu không Seedance sẽ tự viết lại!)*.
  - **Kèm Phân tích cảm xúc (`Directive + Subtext`):** Ngay sau hành động vật lý, viết thêm `"Emotion analysis: ..."` giải thích *vì sao* nhân vật làm vậy để kích hoạt vi diễn xuất đỉnh cao.
  - **Timestamp chính xác tới từng giây (`[0-4s]`, `[4-10s]`):** Mỗi cửa sổ thời gian tối thiểu `≥3s`, liên tục không chồng lấn. Nhắc lại tag `@Image 1`, `@Video 1` nhiều lần trong prompt sẽ tăng độ bám dính.
  - **3 Câu thần chú bắt buộc ở cuối prompt 2.5:**
    1. `"retaining real fine pores and skin texture"` *(chống da nhựa/mịn quá)*
    2. `"prohibit rigid cutting, prohibit objects appearing out of thin air"` *(chống nhảy cắt/vật thể mọc từ hư không)*
    3. `"Pure video, no subtitles, no background music."` *(negative prompt hoạt động tốt trên 2.5; với 1.x/2.0 phải đảo sang khẳng định)*.
  - **KHÔNG gắn CLI tail (`--resolution --duration`) vào prompt 2.5** (trừ Ultra Long mode).
- **Điểm mạnh đặc trưng:** Vô địch live-action drama, ánh sáng điện ảnh mềm ấm (hơi golden glow nhẹ làm video trông thật hơn các model sắc gắt), theo sát 3D Blender Playblast & 2D Sketch Blocking 45°, hỗ trợ Forward/Backward Extension & Partial Video Editing (`nguồn ≤20s`).
- **5 Cạm bẫy & Cách xử lý bắt buộc:**
  1. **Bộ lọc ảnh mặt người thật (`Photoreal Face Filter` — `realaman90`):** API BytePlus chặn ảnh chụp thật, Nano Banana, GPT Image, thậm chí frame cắt từ chính Seedance. **Cách xử lý:** Dùng **Seedream 5.0 text-only** (chống glamour, tối thiểu `3.68 MP`, ví dụ `1440×2560`) hoặc tạo nhân vật trực tiếp trong hệ sinh thái Dreamina/Higgsfield/OpenArt.
  2. **Tự ý "sáng tạo" đổi khung hình gốc (YT #13 & #18):** Seedance 2.5 hay tự điều chỉnh góc máy/framing so với ảnh ref (khó chịu khi ghép VFX lên footage thật). Muốn khóa cứng framing → dùng **MAGI-2** hoặc **Wan 3.0**.
  3. **Bóp méo phát âm không phải tiếng Anh khi dùng `--ref-audio`:** Seedance 2.5 tự tổng hợp lại giọng khi lip-sync (dễ lơ lớ với tiếng Hindi/Việt) → giữ hình đẹp, tách bỏ tiếng bằng **Fuzz Puppy**, đặt lại track **Fish Audio / ElevenLabs** sạch ở hậu kỳ!
  4. **Nhạc nền tự chèn gây đứt đoạn giữa các clip 30s:** Luôn ghi `no background music`; nếu vẫn lọt → tách stem nhạc bằng **Fuzz Puppy**.
  5. **Thứ tự đính kèm `@image1/@video1` & Ràng buộc API:** Luôn đánh số đúng thứ tự upload; `first-frame / edit / extend` ép `ratio=adaptive`; `--ref-audio` tối thiểu `≥1.8s`; 1 nhân vật biến hình 2 trạng thái phải tách 2 slot ảnh gắn mốc giây rõ ràng.
- **Kỹ Thuật Kiểm Soát Camera Tuyệt Đối Bằng "Striped Pill Video" (`sirioberati`, MIT — 137 Templates):**
  - *Chuẩn video `@video1`:* **`1280×534` (21:9, ≥407.696 px), `24fps`, `-an` (câm), `<29s`**, dùng khối `pin` (đầu cầu + thân nhộng mảnh, 0 tay chân) phủ sọc chéo + chấm trắng tầm mắt trên nền clay xám vô sắc (**cấm dùng `--marks` lưới checker!**). Trúng **`9/9` cú cắt chính xác từng frame** trên phim 30s!
  - *6 Luật Cấm Bắt Buộc Vượt `qa4.py` (Q0–Q11):*
    1. **Cấm từ "tượng đá"** (`"very still"`, `"motionless"`, `"stands still"`, `"frozen"`) trong cảnh thoại → Seedance làm diễn viên hóa tượng (`Q4`).
    2. **Cấm từ `"tripod"`** (model sẽ vẽ chân máy vào hình → viết `"locked off"`) và **cấm nhắc thiết bị trong câu phủ định** (`"no crane/equipment"` → lại vẽ ra cần cẩu!).
    3. **Cấm ngoặc tròn `(...)`** trong phần mô tả (Seedance 2.5 nhận nhầm là cú pháp nhạc!).
    4. **Cấm đặt timestamp trong đoạn diễn xuất** (`Q3`, đồng hồ do `@video1` kiểm soát) và **cấm mô tả chân/bước đi** nếu chiều cao chủ thể hiển thị `< 45%` (`Q8`).
    5. **Cấm đính `@audio1` vào cảnh câm** (`Q6`, dễ làm nhân vật tự mấp máy nói); delivery note thoại giữ **`≤ 6 từ`** (`Q1`).
    6. Với cảnh nhiều shot/thoại, đặt mục **`【Dialogue, exact words】`** ngay gần đầu prompt và khai báo rõ những shot nào câm (`Shots 1, 2, 5: nobody speaks`) — xem nguyên văn ở [Mẫu 25](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/04_THU_VIEN_PROMPT_VA_SKILL_TONG_HOP.md).

---

### 2.2 MAGI-2 (Vũ Khí Tiết Kiệm 6× — `$0.08/giây`)
*Nguồn: YT #13 (`@taoprompts`), YT `@higgsfieldai`, `@roboverse987`, `@yourivanhofwegen`.*

- **Thông số & Kinh tế:**
  - **Rẻ hơn Seedance 2.5 đúng 6 lần** (`<$1` so với `$5` cho cùng 1 clip 30s; `~$0.08/s`).
  - Hỗ trợ tới **`30 giây`** kèm thoại, SFX, nhạc nền gốc; trần tham chiếu **`10 ảnh + 5 video + 5 audio`**.
- **Điểm mạnh vượt trội Seedance 2.5:**
  1. **Tuân thủ framing ảnh tham chiếu cực chặt:** Không tự ý đổi bố cục hay xóa chi tiết bối cảnh như Seedance 2.5.
  2. **Chất raw iPhone UGC tự nhiên:** Không tự biến video đời thường thành phim thương mại ánh vàng giả tạo.
  3. **Rất sáng tạo với Hoạt hình 2D/3D & Đánh đấm:** Diễn đầy đủ đòn đánh qua lại của cả 2 phe (Seedance đôi khi bỏ qua đòn phản công).
  4. **Kinh tế hoàn hảo cho Video Turnaround 360° (`10s`) & Phủ Texture lên Blender 3D Previs:** Biến kỹ thuật Video Character Reference thành khả thi về mặt chi phí!
- **Cú pháp & Lưu ý:**
  - Giữ prompt UGC đơn giản, ghi rõ **cảm xúc & biểu cảm giọng nói ngay trong kịch bản thoại**.
  - Với sinh vật/vật thể nặng, bắt buộc thêm từ khóa vật lý: **`mass with inertia`, `heavy and deliberate movements`, `deep booming impacts`, `groaning steel`**.
  - Khi gọi qua **Higgsfield MCP trong Claude**, **BẮT BUỘC gọi đích danh tên `MAGI-2`** (nếu không Claude sẽ âm thầm chọn model đắt tiền khác!).
- **Điểm yếu cần tránh:** Đôi khi mọc vật thể lạ ở nền xa (xe trôi ngoài biển), chuyển động nhanh hơi motion blur, giọng thoại UGC hơi "vang rỗng nhẹ" (khắc phục bằng Fish Audio / ElevenLabs), và cảnh POV xoay đa trục cực gắt (đi dây thừng lộn nhào) vẫn bị trôi nền.

---

### 2.3 KLING 4.0 & KLING 3.0 / TURBO / OMNI / ELEMENTS 3.0 (Kuaishou)
*Nguồn: `smixs/kling.md`, YT #18 (`@taoprompts`), `62656456`.*

- **Phân tầng phiên bản & Chọn đúng bản:**
  - **Kling 4.0:** Vô địch **Character Swap / Motion Transfer** từ video người thật (khớp môi/răng cực chuẩn, ít kiểm duyệt hơn Seedance 2.5 & Wan 3.0); giá rẻ hơn Seedance 2.5 rõ rệt; tốt cho đối thoại đơn giản, cảnh ít chuyển động phức tạp. *Yếu hơn Seedance 2.5 ở:* multi-shot hành động phức tạp (hay đảo chiều xe), cảm xúc bi thương sâu (mặt dễ cứng/nhựa, giọt nước mắt lệch mặt), và 3D blocking (hay nhân đôi vật thể).
  - **Kling 3.0 (`v3/pro`):** Multi-shot tối đa **6 shots / `≤15s`**, **native 4K 60fps**, native audio + lip-sync đa nhân vật (~30–60 từ/shot).
  - **Kling 3.0 Turbo:** Rẻ & nhanh, **lip-sync talking-head tốt nhất dòng 3.0**, trần **1080p** (không 4K).
  - **Kling 3.0 Omni (`o3`):** Flagship cho **Elements 3.0 kèm Voice Binding** (nhận 1 video `3–8s` lấy cả hình + giọng, hoặc tối đa 4 ảnh đa góc + audio `5–30s`, gọi bằng `@Grace picks up the folder`). **Cảnh báo:** Bật Elements có thể làm hơi giảm độ nét ảnh → clip đơn lẻ ưu tiên khóa nhân vật bằng nhãn chữ `[Character A: ...]`.
  - **Kling 2.6 / 2.5 / 2.1:** Prompt cực gọn **50–80 từ** (I2V chỉ **20–40 từ**); Motion Brush (tối đa 6 vùng — động từ trong text *bắt buộc khớp* hướng cọ).
- **Cú pháp & Luật Cứng Độc Quyền của Kling:**
  1. **Negative Prompt Field — CẤM VIẾT TỪ `"no"`:** Chỉ liệt kê danh từ thực thể ngắn gọn (`blurry, distorted hands, extra fingers, melted face, watermark, subtitles, jitter, dialogue overlap`). Danh sách quá dài sẽ làm đơ chuyển động!
  2. **Giao Thức Thoại P1–P4 (Kling 3.0 — Bắt buộc để không trượt lip-sync):**
     - **P1:** Đặt tên có cấu trúc `[Character A: Black-suited Agent]` (cấm viết `he says`).
     - **P2 (Visual Anchor):** Gắn ngay 1 hành động nhìn thấy được trước câu thoại (`Character A slides a photo across the table and says:`) — thiếu neo hành động là trượt khẩu hình.
     - **P3 (Voice Tone trong ngoặc):** `[Character A, raspy deep voice]: "..."`.
     - **P4 (Từ nối thời gian):** Chèn `Immediately,` hoặc `After a beat,` giữa 2 câu thoại để cấm chồng giọng.
  3. **Tham số `cfg_scale`:** `0.5` mặc định; `0.3–0.4` cho sáng tạo tự do; `0.7–1.0` cho sản phẩm/bám sát prompt.
  4. **Cạm bẫy Âm thanh:** Kling 3.0 **không có công tắc "no music"** — vẫn hay tự chèn nhạc bất chấp negative prompt → muốn sạch nhạc phải tắt `generate_audio` hoặc tách stem hậu kỳ.
  5. **Mẹo chống chảy hình (morphing) ở pha đánh nhanh:** Render ở **`slow-motion`** rồi tua nhanh ở bàn dựng!

---

### 2.4 WAN 3.0 (Cloud) & WAN 2.2 / 2.1 (ComfyUI Local 0 Đồng)
*Nguồn: YT #18 (`@taoprompts`), FB #01, #02.*

- **Wan 3.0 (Cloud — Rẻ, sắc nét):**
  - **Vô địch Chèn VFX lên video quay thật (YT #18):** Luồng sét xanh, bão tố, hắt sáng lên diễn viên cực tự nhiên và **giữ nguyên 100% khung hình gốc** (đè bẹp cả Seedance 2.5 & Kling 4.0 ở hạng mục này!).
  - **Rất mạnh ở Multi-shot hành động xe cộ** (tự sinh vết móp thân xe thật) và có chiều sâu cảm xúc mắt đỏ/rưng lệ khá tốt ở cảnh bi thương.
  - **Điểm yếu:** Cảnh tĩnh/đối thoại nhiều góc dễ mất nhất quán bố cục nền (bến tàu/thuyền nhảy từ trái sang phải); hay tự chèn hiệu ứng **fade transition** giữa các cut (cần cấm rõ `hard cut only, no fade transitions`); trượt hoàn toàn bài test 3D blocking; giọng thoại gốc hơi đều/thiếu biểu cảm; lọc mặt người thật gắt.
- **Wan 2.2 / 2.1 (Local ComfyUI — 0 đồng, không kiểm duyệt):**
  - Chạy cục bộ trên GPU NVIDIA (từ RTX 2060/3070 trở lên, khuyến nghị VRAM 12–24GB).
  - **Luật hậu kỳ bắt buộc (FB #01):** Video xuất sau giải mã VAE thường chỉ ở **8 fps** nên giật rõ → bắt buộc nối ngay qua node **`RIFE VFI`** (`rife47.pth` hoặc `rife49.pth`, `multiplier = 2`, `fast_mode = true`) trước **`Video Combine`**, sau đó upscale qua **`FlashVSR`** hoặc **`SeedVR2`**.

---

### 2.5 GOOGLE VEO 3.1 & GEMINI OMNI 1.1 FLASH (Google Flow / API)
*Nguồn: `smixs/veo.md`, `realaman90`, YT #05 (`@taoprompts`), YT #12 (`@roboverse987`).*

- **Veo 3.1 (`veo-3.1-generate-preview` & `lite`):**
  - **Thông số cứng:** Thời lượng đúng **`4s, 6s, hoặc 8s`** (trên Google Flow cố định `8s`). **1080p/4K và nội suy First+Last Frame BẮT BUỘC dùng bản `full` + `duration = 8s`**. Extension chỉ xuất `720p` (tối đa 148s); tối đa **3 Reference Ingredients** (`reference_1..3`).
  - **Điểm mạnh nhất:** Độ ổn định hình ảnh & giữ đạo cụ nền giữa các cảnh vượt trội OmniFlash (YT #12); **First Frame + Last Frame Interpolation** tạo cảnh chuyển thời gian (ngày→đêm) 1 cú máy mượt tuyệt đối không cần dựng; hỗ trợ **JSON Schema** triệt tiêu hoàn toàn lỗi *concept bleed* (từ khóa tâm trạng làm đổi màu quần áo).
  - **Cú pháp bắt buộc:**
    - Độ dài lý tưởng **50–125 từ** (quá dài sẽ bị cherry-pick).
    - **Thoại dùng dấu hai chấm `:`** (`He says in a weary voice: "We are fine."`) để **không bị sinh phụ đề dính vào hình**; lời thoại tối đa **≤8 giây** đọc tự nhiên.
    - **Gắn nhãn âm thanh tường minh:** `Audio: ...`, `SFX: ...`, `Says: ...` (không gắn nhãn dễ bị mất tiếng).
    - **I2V:** Khóa đầu bằng `"Maintain the subject from the first frame."` và chỉ mô tả chuyển động + âm thanh.
    - **Negative mạnh cho âm thanh:** `"completely silent and quiet, no gunshots, no clicking, no trigger"` (ngăn model tự bóp cò sinh khói súng — YT #05).
- **Gemini Omni 1.1 Flash (`gemini-omni-1.1-flash`):**
  - **Thông số & Chi phí:** `3–10s` (ghi vào prompt), `24fps`, giá theo bậc độ phân giải: **`360p $0.03/s` → `720p $0.10/s` → `1080p $0.15/s` → `4K $0.30/s`**, hỗ trợ chỉnh sửa đối thoại nhiều vòng qua `--previous` (tránh chặn vùng EEA khi upscale bằng cách trỏ lại `interaction_id` gốc!).
  - **Video Edit trên footage quay thật (Google Flow):** Áp **Quy tắc 50/50 Invariance** (50% prompt mô tả biến đổi dần dần như tuyết rơi; 50% khóa cứng ánh sáng vàng, áo trắng, dáng đi, xe đỗ). *Cạm bẫy:* Output bị **downscale từ `1080p → 720p`**, hay sinh "người ma" xuất hiện bất ngờ sau giây thứ 4 nếu bắt cảnh đứng im, và dễ hỏng mặt ở cảnh toàn rộng.

---

### 2.6 FLUX 3 VIDEO (Black Forest Labs API — `api.bfl.ai/v1/flux-3-video`)
*Nguồn: `realaman90/ai-film-skills` v2.3.0.*

- **Thông số & Chi phí:**
  - Chế độ: `t2v`, `i2v` (**tối đa 10 keyframe theo mốc giây** `[[sec, img]]`), `v2v` (nối tiếp `5–15s` từ clip `≤15s`), và **`draft → enhance`** (tiết kiệm 2/3 chi phí!).
  - Giá: `t2v/i2v` = `$0.06/s draft | $0.17/s hd | $0.29/s fhd`; `v2v` = `$0.12 | $0.43 | $0.54`.
- **Điểm mạnh:** Lip-sync đa ngôn ngữ (13+ thứ tiếng), hỗ trợ multi-shot `SHOT N / HARD CUT` (`5–20s`, dùng `3+` keyframe bắt buộc truyền `--duration`), không cần upload S3 (nhận inline base64).
- **4 Cạm bẫy Bắt Buộc Ghi Nhớ:**
  1. **Độ phân giải là bội số của 32:** `hd = 1280×704`, `fhd = 1920×1088` → bắt buộc chạy `ffmpeg` crop/conform về đúng `1920×1080`!
  2. **Link tải hết hạn sau 1–2 giờ:** Phải tải ngay `.mp4` + `.draft_cache.bin` về đĩa.
  3. **`draft_enhance` làm lệch thời gian:** Tự tổng hợp lại thoại (lệch tối đa `0.6s`) và dịch chuyển mốc `HARD CUT` → phải đo lại mốc cắt/Whisper sau khi enhance!
  4. **Không có Voice ID / Seed:** Phải khóa giọng bằng 1 khối **`VOICE:` nguyên văn** (dải tần Hz + tốc độ từ/giây + chất giọng + phòng thu khô) và luôn kết thúc bằng `"No on-screen text, no subtitles."`

---

### 2.7 LTX 2.5 / 2.3 (Cloud API, `LTX-Desktop` v1.3.3 & Local ComfyUI)
*Nguồn: `realaman90/ai-film-skills` v2.3.0, `Lightricks/LTX-Desktop` (11/2026), `ComfyUI` (12/2026), FB #01.*

- **Thông số & Vai trò:** `ltx-2-5-fast` (22B distilled, **sinh đồng bộ Video + Audio native**, `6–20s`, tối đa `4K`, Cloud `~$0.09–0.37/s`), `ltx-2-3-fast` (`~$0.06/s`), `ltx-2-5-pro` / `ltx-2-3-pro` (Cloud API), hỗ trợ **Audio-to-Video (A2V)**, **Multi-Keyframe**, **`/retake`** (quay lại đoạn hỏng 2–10s), **`/extend`** (nối trước/sau 4–12s), và **IC-LoRA V2V** (Day-to-Night, Clean Plate, Relight, Depth/Canny/Pose).
- **Chạy Local qua `LTX-Desktop` v1.3.3 hoặc `ComfyUI` 12/2026 Native (`nodes_lt*.py`):**
  - Mẹo cực hay của `LTX-Desktop`: bật **Free Cloud Text Encoding qua LTX API (miễn phí 100%)** để không phải tải/nạp bộ Gemma 4 (`26.3 GB`) về máy local!
  - **Cảnh báo phần cứng & pháp lý:** `LTX-Desktop` áp **sàn cứng `9 GiB VRAM FP8` (chặn 100% card 8GB!)**, cần `100–160GB SSD` (khuyến nghị 24GB RTX 4090 / 32GB RTX 5090); code app là Apache-2.0 nhưng **weights LTX 2.5 bị Gated License** (kiểm tra ngưỡng doanh thu thương mại Lightricks trước khi đóng gói bán lại).
- **3 Cạm bẫy Chí Mạng của LTX:**
  1. **`ltx-2-5-fast` ở `1080p/24fps` CHỈ nhận thời lượng CHẴN** (`6, 8, 10...20s`).
  2. **Trần đồng thời = 3 job / API key** (vượt là dính `429 concurrency_limit_error`).
  3. **Từ khóa kích hoạt rác I2V:** CẤM mô tả lại chi tiết ảnh tĩnh; **TUYỆT ĐỐI CẤM** viết `"dust"`, `"particles"`, `"motes"`, `"drop swelling"` (gây rác kim tuyến/hạt giả) và `"reflections"` (nhân đôi người). Chỉ giữ `"Camera holds for a moment."` + `--camera-motion static` + diễn biến ánh sáng; riêng LTX 2.5 luôn phải viết **prompt audio-visual** (`wants_audio_visual_captions=True`).

---

### 2.8 MINIMAX H3 & MINIMAX MUSIC (Hailuo / SciCloud AGI)
*Nguồn: `smixs/seedance-25.md`, FB #12.*

- **MiniMax H3:** Độ mượt điện ảnh trên mỗi credit rất cao; khác biệt triết lý với Seedance 2.5 là **H3 hay lỗi bỏ sót** (*errs by omission* — mượt nhưng bỏ qua 1–2 shot nếu prompt quá dày), còn Seedance 2.5 hay lỗi làm quá (*errs by commission*). Hợp với cảnh đơn/ít shot cần độ mượt phim cao.
- **MiniMax Music:** Kết nối trực tiếp trên Infinite Canvas (`SciCloud AGI`) để tạo nhạc nền khớp tâm trạng sau khi đã hoàn tất video câm/SFX.

---

## 3. BẢNG TRA NHANH MODEL ẢNH & GIỌNG PHỐI HỢP BẮT BUỘC

| Nhóm | Model | Thông số / Quy tắc vàng | Tránh bẫy gì? |
| :--- | :--- | :--- | :--- |
| **Ảnh** | **GPT Image 2.5/2.6 (`Flare` / `Sunburst`)** | 5 bậc `quality`: `low ($0.01) / medium ($0.024) / high ($0.09) / xhigh / max`; 2 cạnh chia hết cho `16`, tối đa `3840px`, tỷ lệ tối đa `3:1`; tối đa **16 ảnh ref**; cấu trúc 5 slot (`Scene / Subject / Important Details / Use Case / Constraints`) | **Bẫy `high` cho chân dung đời thực** (làm sắc nét quá như ảnh retouch → giữ `medium` + De-Slop!); từ khen rỗng (`stunning, masterpiece`) **trực tiếp làm xấu ảnh**; tier-1 trần **5 ảnh/phút** (chạy tối đa 4 song song) |
| **Ảnh** | **Nano Banana (`NB2 Lite` / `NB2` / `Pro`)** | Văn xuôi tự nhiên; **CẤM viết thông số ống kính số (`50mm, f/2.8`)** — viết mô tả (`shallow DOF`); NB2 hỗ trợ tỷ lệ siêu dị (`1:8`, `4:1`) & Image Grounding địa danh thật; `image_size` viết HOA chữ `K` (`1K/2K/4K`); thêm `"natural contrast, no HDR look"` | Chữ nhỏ ở `1K` dễ nhòe (lên `2K+`); hay lệch cơ khí sản phẩm (biến vòi nhấn thành ống nhỏ giọt) & sai ký tự đặc biệt (`Å, Ö`); không tự vẽ nhân vật hoạt hình có khối sâu bằng Soul 2.0 |
| **Ảnh** | **Seedream 5.5 / 5.0 Pro** | Vô địch **Character Sheet 3–4 góc**, **Re-texture da/tóc/vải** sửa lỗi da nhựa GPT Image, **Clay Sculpt 3D**, sửa phẫu thuật 1 chi tiết giữ nguyên bố cục; **duy nhất bản text-only chống glamour qua được bộ lọc mặt Seedance API** | Soi kỹ góc sau lưng (hay quên vòng tay/phụ kiện nhỏ) |
| **Ảnh** | **Higgsfield Soul 2.0** | Vô địch mỹ thuật hoạt hình vẽ tay/watercolor/2.5D có nét cọ rõ, `~$0.10` / 16 phương án | Không có Img2Img trực tiếp → chỉnh sửa bằng video 360° Seedance 2.5 |
| **Ảnh** | **Qwen-Image 2.1 (ComfyUI)** | Reverse Prompt (`max_tokens=1024`, `temp=0.7`) → test `1MP` → xuất `3MP`; **Qwen Image Edit Camera Control** xoay góc mặt `±45°` / bird-eye / worm-eye | Làm mịn da nhẹ khi xoay góc → luôn chạy qua **Image Upscaler** |
| **Ảnh** | **LiblibAI Canvas** | Character Library tự tạo 3 góc + nút **Tăng chất lượng chân dung hòa ánh sáng** + **Thanh trượt Cảm xúc & Cường độ** | Dùng cho ảnh nhân vật bị mặt đơ hoặc sai sáng bối cảnh |
| **Giọng** | **Fish Audio Drama 3** | Cú pháp thẻ `[cảm xúc / hành động]` tiếng Anh thường ngay trước chữ; `Audiobook → Blank Project` khóa Voice ID cho nhiều nhân vật; 10s Instant Clone (`Private`); mở trọng số Local (`Open-Weight`) | Luôn nghe đủ cả **2 take**; dùng Highlight/Inpainting sửa 1 từ lỗi thay vì tạo lại cả bài |
| **Giọng** | **ElevenLabs (`v3` / `Music` / `SFX`)** | `/with-timestamps` lấy mốc đến từng ký tự cho **VO-First Word-Synced Pacing**; presets: audiobook `0.50/0.75/0.0/0.95`, dramatic `0.30/0.75/0.15/1.0` | Không bao giờ ghi tên ca sĩ/thương hiệu trong Music prompt (lỗi TOS) |
| **Giọng** | **Seed Audio 1.5 / Fuzz Puppy** | **Seed Audio 1.5** tinh chỉnh thoại/tiếng gầm quái vật/SFX trên Higgsfield; **Fuzz Puppy** (miễn phí) tách bỏ nhạc nền dính trong clip Seedance/Kling | Luôn tách nhạc ra trước khi ghép nhiều clip 30s để tránh giật nhạc tại điểm cắt |

---

## 4. HỆ SINH THÁI MODEL LOCAL 0 ĐỒNG, COMFYUI 2026 & LORA TRAINING (KIỂM CHỨNG TẬN CODE)

*Tổng hợp trực tiếp từ mã nguồn `Wan-Video/Wan2.2`, `Comfy-Org/ComfyUI` (12/2026), `kijai/ComfyUI-WanVideoWrapper` (v1.4.8), `ostris/ai-toolkit` (12/2026), `ltdrdata/ComfyUI-Impact-Pack` (v9.4), `bytedance/LatentSync` (v1.6), `Tencent-Hunyuan/HunyuanVideo`, `lllyasviel/FramePack`.*

### 4.1 WAN 2.2 (`Wan-Video/Wan2.2` — Apache-2.0 Thương Mại Sạch 100%)
- **5 Biến thể chính thức & Thông số thật trong code (`wan/configs/`):**
  | Biến thể | Kiến trúc | Độ phân giải & FPS | VRAM chính chủ (BF16) | VRAM qua ComfyUI 2026 (`w6a8`/`int8`/`fp8`) | Vai trò |
  | :--- | :--- | :--- | :---: | :---: | :--- |
  | **`t2v-A14B`** | MoE 27B (2×14B, active 14B; `boundary=0.875`, CFG `4.0→3.0`) | `480P` / `720P` · **16 fps** (`81f ≈ 5s`) | 41–60 GB | **12–24 GB** | T2V chất lượng đỉnh nhất họ Wan |
  | **`i2v-A14B`** | MoE 27B (`boundary=0.900`, CFG `3.5→3.5`) | Giữ tỷ lệ ảnh (`480P`/`720P`) · **16 fps** | 41–60 GB | **12–24 GB** | I2V chủ lực; giữ nhân vật cực vững với Character LoRA |
  | **`ti2v-5B`** | Dense 5B + `Wan2.2_VAE` (`4×32×32`) | **`1280×704` · 24 fps** (`121f = 5s`) | **22.8 GB** (chạy native 4090!) | **6–12 GB** | Hybrid T2V+I2V nhanh, 24fps mượt cho preview & GPU 8–16GB |
  | **`s2v-14B`** | Dense 14B + `wav2vec2` + `enable_framepack=True` | `480P` / `720P` · **16 fps** (tự kéo theo audio) | 80 GB | **16–24 GB** | Audio-driven Talking Avatar + Pose |
  | **`animate-14B`** | Dense 14B + DWPose + SAM2 + `relighting_lora` | `720P` · **30 fps** (`77f`/đoạn) | 80 GB | **16–24 GB** | Diễn hoạt theo video mẫu hoặc Thay thế nhân vật có Relight |
- **Luật viết Prompt đặc thù của Wan 2.2 (từ chính `wan/utils/system_prompt.py`):**
  - **T2V (`60–200 từ`):** Chỉ gài tối đa **4 thông số thẩm mỹ** (thời điểm, nguồn sáng, độ gắt sáng, góc sáng, tông màu, cỡ cảnh, góc máy — *bỏ góc máy nếu đã có vận động camera*); **cấm văn hoa mỹ trừu tượng về cảm xúc**; đưa **phong cách lên đầu câu** và bỏ tag ánh sáng phim thật nếu làm 2D/Anime.
  - **I2V (`≤ 100 từ`):** **XÓA SẠCH mọi mô tả tĩnh đã thấy trong ảnh** — chỉ viết đúng **diễn biến chuyển động chủ thể + vận động camera**!

### 4.2 COMFYUI 12/2026 & `kijai/ComfyUI-WanVideoWrapper` (v1.4.8)
- **Quy tắc Tối ưu Tốc độ & VRAM 2026 (`ComfyUI/QUANTIZATION.md`):**
  - **BỎ GGUF!** Dùng **`convrot int8`**, **`w6a8_int8`**, hoặc **`nvfp4`** (RTX 50xx) native của ComfyUI + **`DynamicVRAM` + `--async-offload` + `--fast-disk`** → chạy nhanh hơn GGUF **> 2 lần**, hoạt động từ **4GB VRAM + 8GB RAM**!
  - Nếu dùng `WanVideoWrapper`: bật **`fp8_scaled`** (hoặc `fp8_fast` cho RTX 40/50) + **`WanVideoBlockSwap`** (`prefetch_blocks=1`, unmerged LoRA tự swap theo block) + **`SageAttention 2/3`** + **`TeaCache` / `MagCache`** + **`WanVideoContextOptions`** (chạy tới **1.025 frames ở 1.3B chỉ <5GB VRAM**!).
- **Bản đồ Chọn Module Mở Rộng trong `WanVideoWrapper`:**
  - *Inpaint / Thay vật thể / Đầu–Cuối:* **VACE**
  - *Khóa nhiều nhân vật (Zero-shot):* **Phantom** / **Stand-In** / **Lynx** (ArcFace) / **StoryMem** (đa cảnh)
  - *Khóa Camera & Quỹ đạo:* **Uni3C** (3D camera) / **ReCamMaster** / **ATI** (kéo điểm) / **WanMove**
  - *Thay người & Chỉnh sáng:* **WanAnimate** / **MoCha** / **UniLumos** (relight) / **MiniMaxRemover** (xóa vật thể)
  - *Nói chuyện theo giọng (đặc biệt Anime 2D & diễn cả đầu/mắt):* **InfiniteTalk / MultiTalk** / **HuMo** / **Wan 2.2 S2V** / **Ovi** (sinh luôn Video + Audio)
  - *Upscale Video 4K:* **FlashVSR** (trong Wrapper) hoặc **SeedVR2** (Native ComfyUI).
- **Cảnh báo `comfy_api_nodes/` (Partner Nodes):** Toàn bộ 55 node cloud trong ComfyUI đi qua proxy `api.comfy.org` tính Comfy Credits (không phải BYOK). Khi dùng làm Headless Worker cho `1STUDIO`, khởi chạy với `--disable-partner-nodes` và để Backend tự gọi API trực tiếp!

### 4.3 `ostris/ai-toolkit` (Train LoRA 2026) & `bytedance/LatentSync` (v1.6)
- **`ostris/ai-toolkit` (MIT, Web UI `:8675`):** Train LoRA/Fine-tune cho **FLUX.1/2/3**, **Qwen-Image 2.1/Edit (hỗ trợ RGBA)**, **Chroma**, **HiDream**, **Wan 2.1/2.2 MoE (`HIGH+LOW`)**, **LTX 2/2.3/2.5 (Audio+Video)**, **MiniMax H3**, **ACE-Step 1.5** *(KHÔNG hỗ trợ HunyuanVideo)*.
  - *Mức VRAM:* **24GB (RTX 3090/4090)** là chuẩn vàng (train Wan 2.2 A14B từ 15–30 ảnh tĩnh với `uint4 ARA` + `low_vram` + `switch_boundary_every: 10`); **12–16GB** ép chạy được bằng `convrot4` + `layer_offloading` RamTorch ra 32–64GB RAM. Bắt buộc bật **`DOP`** chống tràn mặt!
- **`bytedance/LatentSync` (Lip-Sync đè lên video có sẵn):**
  - **v1.5 (`256×256`):** tối thiểu **8 GB VRAM**. **v1.6 (`512×512`, khử mờ răng/môi + `--enable_deepcache`):** tối thiểu **18 GB VRAM**.
  - Dùng Whisper `tiny.pt` đa ngôn ngữ → **khớp môi tốt cho tiếng Anh, Trung, Việt** trên người thật & 3D CGI. **Cạm bẫy:** crash ngay nếu 1 frame mất mặt InsightFace (`<50×80px`) → chỉ cắt đúng đoạn thấy rõ mặt đưa vào, và **không dùng cho Anime 2D phẳng** (thay bằng `InfiniteTalk`/`HuMo`).

### 4.4 CÁC MODEL / PLUGIN CẦN NÉ HOẶC LOẠI BỎ NĂM 2026
1. **`Tencent-Hunyuan/HunyuanVideo` 1.0 (và `lllyasviel/FramePack`):** `LICENSE.txt` (Điều 1.l & 5.c) **CẤM sử dụng, phân phối, hiển thị cả VIDEO OUTPUT tại EU, UK và Hàn Quốc!** Thêm nữa `FramePack` đã ngừng bảo trì từ `10/2025`, chỉ I2V ~640p, laptop chậm 6–20s/frame → **Thay hoàn toàn bằng `Wan 2.2` (Apache-2.0) + ComfyUI DynamicVRAM**.
2. **`Gourieff/ComfyUI-ReActor`:** Weights `buffalo_l`, `inswapper_128`, `codeformer` là **Non-Commercial Research Only** (cấm dùng sản phẩm thương mại) và vô dụng với Anime 2D.
3. **`cubiq/ComfyUI_IPAdapter_plus`:** Vào `maintenance-only` từ 04/2025, chỉ dùng cho pipeline cũ SD1.5/SDXL.
4. **`XLabs-AI/x-flux-comfyui`:** Chết từ 10/2024 → **Cấm cài** (dùng ComfyUI Native + `ai-toolkit` + FLUX Kontext / Qwen-Image-Edit).

### 4.5 Cập Nhật Đợt 3 (12/2026): `Cosmos 3`, `LightX2V`, `WanGP`, `LTX-2.5 License`, `SeedVR2` vs `FlashVSR+` & Audio/VFX Sạch 100%
*Chi tiết đối chiếu mã nguồn & bảng Top 35+ Hugging Face Weights xem tại [File 08](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/08_HE_SINH_THAI_BO_SUNG_100_PHAN_TRAM_VA_HUGGINGFACE.md).*
- **`NVIDIA/cosmos-framework` (Cosmos 3 — Thay Thế `Cosmos-Predict2.5`):**
  - **Bước ngoặt pháp lý & VRAM:** `Cosmos-Predict2.5` đã sang Limited Maintenance (và dính bẫy Guardrail Automatic Termination + 2B ngốn 32.5GB). Bản kế nhiệm **Cosmos 3 (`nvidia/Cosmos3-Nano` 8B, 2.32M downloads)** đã chuyển sang **`OpenMDW-1.1` (100% sạch thương mại toàn cầu, xóa bẫy Guardrail!)**, hỗ trợ Native Audio + Video + Transfer, chạy được từ **12GB VRAM FP8 streaming** (`packages/diffusers-cpu-offloading`), và tắt được `RetinaFaceFilter` hợp pháp bằng `--no-guardrails`. Vẫn **Linux/WSL2-only** → dùng cho VFX vật lý đặc thù song song với `Wan 2.2` (95% phim nhân vật).
- **`Lightricks/LTX-2` (`LTX-2.5` 22B, `DFRPipeline` 4K HDR ACEScg):** Code Apache-2.0; Weights mang **`LTX-2.x Community License` — MIỄN PHÍ 100% cho xưởng doanh thu `< $10M/năm` (`1STUDIO`)** làm phim/TVC cho khách hàng, **NHƯNG cấm mở SaaS cạnh tranh trực diện LTX Studio (`Attachment A #20`) & cấm tắt watermark `PixelSeal`/`AudioSeal` (`#19`)**. LoRA LTX-2.3 & 2.5 không dùng lẫn.
- **`ModelTC/LightX2V` (Apache-2.0) & `deepbeepmeep/WanGP` (`mmgp` v4.2):**
  - **`LightX2V`:** Bổ trợ tăng tốc **>50× trên RTX 5090** (`Wan2.2-NVFP4-Sparse` 4-step, `Qwen-Image-Lightning` 42×, `Minimax-h3-Turbo`), có **`lightx2v_comfyui/`** làm persistent GPU daemon & `lightx2v.server` sạch bản quyền cho SaaS.
  - **`WanGP`:** Workstation Local #1 chạy **6–12GB VRAM** (323 presets, Showrunner, `queue.zip --offline`, Sliding Window `[/new_shot]`) — dùng nội bộ studio/agency miễn phí (`WanGP Community 2.0`), **cấm nhúng SaaS thu phí**.
- **`SkyReels-V3`:** Bổ sung đột phá **`shot_switching_extension`** (5 kiểu cắt cảnh điện ảnh: Cut-In, Cut-Out, Shot/Reverse Shot, Multi-Angle, Cut Away) & Talking Avatar 19B dài **200 giây** (`Skywork Community License` — kiểm PDF trước khi đưa lên SaaS).
- **Cảnh Báo Bẫy License Hugging Face Đã Khui Ra (12/2026 — Tuyệt đối không dùng nguyên bản cho thương mại toàn cầu):**
  - **Image:** `Qwen/Qwen-Image-2.1` (`qwen-research` NC!) · `FLUX.2-dev` (`flux-non-commercial`) · `ByteDance/InfiniteYou` (bẫy 3 tầng NC) → Thay bằng **`FLUX.2-klein-4B` (`Apache-2.0`)**, **`Qwen/Qwen-Image` v1 (`Apache-2.0`)**, **`Ming-Image-0.2-Design` (`MIT`)**, **`Kandinsky-ImageSR-2.0` (`MIT`)**.
  - **Audio / Foley / Music:** `hkchengrex/MMAudio` (`CC-BY-NC-4.0`) · `HunyuanVideo-Foley` (cấm EU/UK/KR Output!) · `fishaudio/drama-3` (≥48GB VRAM + `fish-audio-research-license` trên HF) · `m-a-p/YuE2-3B` (`CC-BY-NC-4.0`) → Thay bằng **`Fun-CosyVoice3` (`Apache-2.0`) + `VieNeu-TTS-v3-Turbo` (`Apache-2.0`, Tiếng Việt) + `Kokoro-82M` (`Apache-2.0`) + `MOSS-SoundEffect` (`Apache-2.0`) + `ACE-Step 1.5 XL` (`MIT`, thay Suno 95–100%)**.
  - **VFX / Matting / Inpainting / Upscale:** Loại `MatAnyone 1/2` (NTU S-Lab NC), `DiffuEraser` (dính ProPainter NC), `MiniMax-Remover` (CC-BY-NC), `IC-Light/briarmbg.py` (RMBG 1.4 NC) → Dùng **`SAM 3` + `BiRefNet` (MIT)**, **`Netflix VOID` (Native ComfyUI Core, Apache-2.0)**, **`SeedVR2` (Apache-2.0, người thật 4K)**, **`FlashVSR v1.1+` (Apache-2.0, Anime/Batch 4×)**, cùng **`ComfyUI-VideoHelperSuite` + `ComfyUI-KJNodes`**.
- **Danh mục 15 Cloud Lip-Sync Endpoints đã kiểm chứng (`poptechstudio/tools/lipsync_compare.py`):**
  - *9 model qua `Muapi.ai`:* `latentsync-video`, `infinitetalk-image-to-video`, `infinitetalk-video-to-video`, `wan2.2-speech-to-video`, `ltx-2.3-lipsync`, `ltx-2-19b-lipsync`, `sync-lipsync`, `creatify-lipsync`, `veed-lipsync`.
  - *6 model qua `fal.ai`:* `fal-ai/latentsync`, `fal-ai/hallo`, `fal-ai/musetalk`, `fal-ai/live-portrait`, `fal-ai/wav2lip`, `fal-ai/lipsync`.
