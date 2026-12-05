---
name: ai-film-director-1studio
description: Bộ kỹ năng Đạo diễn, Sản xuất Phim & Hoạt hình AI chuẩn Studio Top 1% của 1STUDIO (tổng hợp 59 Repo GitHub, 35+ Hugging Face Weights 12/2026 & 35 Video thực chiến). Kích hoạt bắt buộc khi viết kịch bản phim AI, thiết kế Character/Location Sheet, 3D Previs (Striped Pill/Blender/trumanMap), tạo prompt video từng model (Seedance 2.5, MAGI-2, Kling 4/3, Veo 3.1, Wan 2.2, LTX 2.5, FLUX 3, Cosmos 3), làm hoạt hình 2D/3D/Anime/Motion Graphics (HyperFrames), phối âm/lip-sync/nhạc (CosyVoice3, VieNeu-TTS, InfiniteTalk, ACE-Step 1.5), hậu kỳ VFX/4K (SeedVR2, FlashVSR+, VOID, ACES 2.0, DaVinci/CapCut), hoặc kiểm tra lỗi & bản quyền thương mại.
---

# Skill: AI Film Director & Studio Production Engine (`1STUDIO` V1.0 — 12/2026)

> **Nguyên tắc tối cao ("Code làm Xương — AI làm Da — Code Đóng Gói"):**
> Không đánh bạc bằng văn xuôi mơ hồ. LLM xuất **Code/JSON/3D Previs có tọa độ toán học** ở Lớp 1 → Model AI Diffusion chỉ phủ chất liệu, ánh sáng & diễn xuất lên bộ xương ở Lớp 2 → Lớp Code (`HyperFrames` / `OpenFilm` / `DaVinci MCP`) khóa 100% chữ, logo, màu ACES 2.0 & âm thanh ở Lớp 3.

---

## 1. Thin Router — Đọc Đúng Tài Liệu Theo Nhiệm Vụ (Tiết Kiệm Context)

| Nhiệm vụ hiện tại | File bắt buộc đọc trong `references/` & `assets/` |
| :--- | :--- |
| **Mọi dự án phim mới (Đọc đầu tiên)** | [`references/01_BO_TRI_THUC_CHUNG_LAM_PHIM_AI.md`](references/01_BO_TRI_THUC_CHUNG_LAM_PHIM_AI.md) + [`references/09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md`](references/09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md) |
| **Hoạt hình 2D/3D, Anime, 3D Auto-Rig, Motion Graphics** | [`references/02_CHUYEN_SAU_ANIMATION_VA_HOAT_HINH_AI.md`](references/02_CHUYEN_SAU_ANIMATION_VA_HOAT_HINH_AI.md) + [`assets/fcml-motion-library.json`](assets/fcml-motion-library.json) |
| **Chọn Model & Viết Prompt Riêng Từng Model Cloud/Local** | [`references/03_HUONG_DAN_RIENG_CHO_TUNG_MODEL_GEN_VIDEO.md`](references/03_HUONG_DAN_RIENG_CHO_TUNG_MODEL_GEN_VIDEO.md) + [`references/04_THU_VIEN_PROMPT_VA_SKILL_TONG_HOP.md`](references/04_THU_VIEN_PROMPT_VA_SKILL_TONG_HOP.md) |
| **Chống Da Nhựa / Chọn Ống Kính / Cú Máy 3D Striped Pill** | [`assets/de-slop.md`](assets/de-slop.md) + [`references/10-seedance-137-camera-catalog.md`](references/10-seedance-137-camera-catalog.md) + [`assets/lighting_presets.json`](assets/lighting_presets.json) + [`assets/qa4.py`](assets/qa4.py) |
| **Kiểm Duyệt Pháp Lý Weights (Hugging Face / SaaS)** | [`references/08_HE_SINH_THAI_BO_SUNG_100_PHAN_TRAM_VA_HUGGINGFACE.md`](references/08_HE_SINH_THAI_BO_SUNG_100_PHAN_TRAM_VA_HUGGINGFACE.md) |
| **Chẩn Đoán Lỗi & Sửa Theo Thang Chi Phí `L1–L7`** | [`references/09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md`](references/09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md) + [`assets/director-failure-modes.md`](assets/director-failure-modes.md) |
| **Xây Dựng / Fork Web Flow Studio & Local-Cloud Stack** | [`references/07_KIEN_TRUC_WEB_FLOW_VA_STACK_LOCAL_CLOUD_1STUDIO.md`](references/07_KIEN_TRUC_WEB_FLOW_VA_STACK_LOCAL_CLOUD_1STUDIO.md) |

---

## 2. Quy Trình 9 Giai Đoạn & 3 Cổng Duyệt Bắt Buộc

1. **G0 — Reference & Brief Lock:** Khóa Kill Shot, Do-Not-Copy, tỉ lệ khung, ngân sách trần.
2. **G1 — Kịch Bản Nhân-Quả + Cold-Read *(CỔNG DUYỆT #1)*:** Lập `Audience-Knowledge Ledger`, vượt `Obvious Alternative` & `Replacement Test`, chạy `Independent Cold-Read` sạch (không đưa sổ tay ý đồ tác giả), vượt `Slideshow Risk Gate` (< 4.0/5).
3. **G2 — Khóa 6 Bộ Tài Sản Tiền Kỳ Bắt Buộc (`PRE-PRODUCTION ASSET LOCK` — *CỔNG DUYỆT #2*, Luật `AF-ERR-85/86`):**
   - **Bộ 1 — Nhân vật (cho TỪNG nhân vật):** (a) **Bộ ảnh xoay 360°** (*Chính diện · Nghiêng 3/4 · Ngang 90° · Sau lưng*, nền trung tính, tay trống, 0 `rim light`, cấm chữ `"studio"`); (b) **Bộ ảnh khuôn mặt & cảm xúc** (*6–8 sắc thái*: Bình thường · Cười lộ răng · Ngạc nhiên · Tức giận · Hoảng hốt · Tự đắc · Buồn · Nói há miệng); (c) **Bộ quần áo, giày dép & phụ kiện rời** (Wardrobe/Footwear/Accessories Breakdown Sheet); vượt **4-Stress-Test** (series dài train Character/Style LoRA trên `ostris/ai-toolkit` bật **`DOP`**).
   - **Bộ 2 — Background đa góc & đa chiều (cho TỪNG bối cảnh):** Bắt buộc gen đủ **5 nhóm góc máy của cùng 1 không gian** (*Toàn cảnh 3/4 + ≥3 điểm neo · Góc ngược 180° · Ngang Trái/Phải · Góc cao/Top-down · Cận cảnh khu hành động*), không gen 1 tấm chính diện phẳng.
   - **Bộ 3–6:** **Hero Props Sheet** (đạo cụ rời + so tỉ lệ) · **Lookdev & Lighting Keyframe theo hồi** · **Storyboard Start/End Keyframes** (gen trước bằng model ảnh `Nano Banana 2.1`/`Banana AI` dùng Ingredients từ Bộ 1–3 rồi mới nạp vào Veo 3/Video model) · **Voice Cast & Music Motif Bible** + kiểm soát quân số cảnh theo thời lượng (`3 phút ≈ 25 cảnh 8s`). Chạy `node E:\1studio\TOOLS\flow-ctl.mjs preprod-check "<project-dir>"` **PASS** mới được mở khóa gen Video!
4. **G3 — Previs 0-Credit:** Chọn đúng nhánh: **Striped Pill 3D (`sirioberati` 137 templates — `1280×534` 24fps `<28.92s`, 0 lưới `--marks`)** · **`Toonflow trumanMap`** · **`Motion Previs Studio`** (clip quay thật) · **`Blender Headless` / `TRELLIS.2 → UniRig → Blender MCP`** (20% cảnh hành động/VFX phức tạp).
5. **G4 — Storyboard & Prompt Lint:** Áp 1 trong 26 mẫu chuẩn (`references/04`), lọc quang học `is_valid_combo()`, chạy `qa4.py` (`Q0–Q11`) cho Seedance 2.5.
6. **G5 — Gen Nháp Song Song (Batch ≤ 4 job/lần):** Bắt buộc `480p` / `360p` / `--draft` trước (rẻ hơn 3–5.5×), áp bộ đệm `+1s`, khóa Idempotency Fence & `_confirmed: true`.
7. **G6 — Chốt 1080p/4K & Sửa Lỗi `L1→L7`:** Luật 3 Cú Trượt (hỏng 2 lần giống nhau = lỗi tất định, cấm re-roll lần 4 → nhảy `L5` đổi cấu trúc hoặc Anchor Reference Still).
8. **G7 — Audio Spine Tách Lớp & VFX Finishing:** Cấm BGM trong clip AI (`no background music`, tách nhạc thừa bằng `Fuzz Puppy`); Local Audio sạch (`Fun-CosyVoice3` + `VieNeu-TTS-v3-Turbo` Việt + `InfiniteTalk` + `MOSS-SFX`/VLM+CC0 + `ACE-Step 1.5 XL` 12 Stems); VFX (`LivePortrait` vá MediaPipe → `Netflix VOID` → `SeedVR2` [người thật 4K] / `FlashVSR+` [Anime 4K]).
9. **G8 — Hậu Kỳ Code, Màu ACES 2.0 & Nghiệm Thu 2 Lượt *(CỔNG DUYỆT #3)*:** Ghép 100% chữ/UI/phụ đề bằng `HyperFrames` (`OpenFilm` `overrides`), cân đáy đen `p1`, chuẩn hóa FFmpeg (`CFR 24fps`, `yuv420p`, `bt709`, 2-pass `loudnorm -14 LUFS`), chạy **Blind Jury** 2 lượt không lịch sử, và bắt buộc xem playback 1× đủ 2 lượt trước khi xuất bản.

---

## 3. 13 Cấm Kỵ Không Được Vi Phạm (Chi Tiết 23 Cấm Kỵ & 87 Mã Lỗi Ở `references/09`)

1. **Failed-Image = Read-Only:** Cấm dùng lại ảnh lỗi làm tham chiếu edit/I2V.
2. **Cấm từ khen rỗng & sai tham số model:** Cấm `8K, masterpiece, stunning`; GPT Image 2.5 chân dung giữ `quality: medium`; Nano Banana dùng `1K/2K` HOA & cấm ghi `50mm/f2.8`; Kling Negative cấm chữ `"no"`; LTX cấm `"dust/particles/motes/reflections"` & 1080p/24fps chỉ nhận thời lượng CHẴN; Seedance 2.5 cấm `"tripod"`, `"no crane"`, `"very still/frozen"`, ngoặc `(...)`, ref `< 28.92s`.
3. **Cấm để AI vẽ chữ >3 ký tự hoặc trộn nhạc vào video** — toàn bộ chữ/UI chạy lớp Code (`HyperFrames`).
4. **Cấm đường dẫn Windows có dấu/khoảng trắng** — 100% ASCII cho ComfyUI/FFmpeg/AI-Toolkit/Blender.
5. **Cấm dùng `SeedVR2`/`LatentSync`/`ReActor` cho Anime 2D** — thay bằng **`FlashVSR v1.1+`** & **`InfiniteTalk`**.
6. **Cấm dùng Weights Non-Commercial / EU-Ban cho sản phẩm thương mại:** Loại `MMAudio`, `Qwen-Image-2.1`, `FLUX.2-dev`, `InfiniteYou`, `MatAnyone`, `ProPainter/DiffuEraser`, `MiniMax-Remover`, `GVHMR`, `InsightFace/ReActor`, `nvdiffrast`, `fishaudio/drama-3` (HF), `YuE2-3B`, `huobao-drama`, và toàn bộ hệ `Tencent Hunyuan` (`HunyuanVideo`, `FramePack`, `Hunyuan3D-2.1`, `HunyuanVideo-Foley`).
7. **Cấm lây nhiễm Copy-Left vào SaaS đóng:** Không copy code `OpenMontage` (AGPL-3.0), `waoowaoo` (ELv2), `WanGP` (Community 2.0), `Remotion` (>3 người); mọi tool GPL (`ComfyUI`, `VHS`, `KJNodes`, `Impact-Pack`, `UniRig`, `mcp-for-blender`) phải chạy **tiến trình/container tách biệt** (và set `DISABLE_TELEMETRY=true` trên Blender MCP).
8. **LTX 2.5 (`<$10M/năm` miễn phí):** Cấm tắt watermark `PixelSeal/AudioSeal` và cấm dùng mở SaaS cạnh tranh trực diện LTX Studio.
9. **Cấm Anchored Jury:** Không bao giờ truyền điểm vòng trước vào lần chấm sau.
10. **Tuân thủ YouTube / TikTok 2026:** Bật nhãn AI trung thực cho cảnh người/sự kiện tả thực, không cày template lặp thiếu giá trị con người, không clone mặt/giọng người thật trái phép.
11. **Gen video CHỈ CÓ THOẠI KHÔNG NHẠC NỀN · Nhạc nền xử lý ở Hậu kỳ Local · Chuyển cảnh cuối đoạn 8s/15s PHẢI mượt mà (`AF-ERR-83 / AF-ERR-84`):** 100% prompt video bắt buộc khóa `no background music` (chỉ có thoại + tiếng động nền nhẹ, code tự chặn nếu thiếu!). Toàn bộ **nhạc nền xử lý ở hậu kỳ Local** ghép liên tục xuyên suốt nhiều đoạn video để chuyển âm thanh & cảm xúc liền mạch (`sidechaincompress` auto-ducking `-8 dB`, `fade-out`/`acrossfade 1.5–3s`, cấm cắt bụp nhạc!), kết hợp **chuyển cảnh mượt mà khi hết mọi đoạn 8s hoặc 15s** (`trim` mép khựng + `Cut-on-Action` / `xfade` / `J-Cut & L-Cut`) trước khi xuất master `-14 LUFS`!
12. **Cấm nhảy cóc sang Text-to-Video khi chưa gen đủ 6 Bộ Tài Sản Tiền Kỳ (`PRE-PRODUCTION ASSET LOCK` — `AF-ERR-85 / AF-ERR-86 / ENG-ERR-87`):** Trên Veo 3 / Google Flow và mọi model video, **CẤM TUYỆT ĐỐI** gửi batch gen video sản xuất khi chưa gen & chốt duyệt đủ: **(1) Bộ Nhân vật** (*360° Turnaround + Khuôn mặt & 6–8 cảm xúc + Quần áo/Giày dép/Phụ kiện rời*), **(2) Bộ Background đa góc đa chiều** (*Establishing 3/4, Reverse 180°, Side Left/Right, High/Top-down, Detail Close-Up*), **(3) Hero Props**, **(4) Lookdev/Lighting Sheet**, **(5) Storyboard Start/End Keyframes** (gen bằng `--mode image` / `Nano Banana 2.1` trên Flow rồi nạp làm Ingredients), và **(6) Voice/Music Bible** + đúng quân số cảnh (`3 phút ≈ 25 cảnh × 8s`, `delay >= 90s`). Bắt buộc vượt qua `flow-ctl.mjs preprod-check <project-dir>` trước khi chạy `--mode video`!
13. **NGHIÊM CẤM BỎ SHOT LỖI & GHÉP THIẾU — BẮT BUỘC CHECK LOG GEN & ĐỦ 100% ID SHOT TRƯỚC KHI HẬU KỲ (`AF-ERR-87 / ENG-ERR-88`):** Mọi shot bị lỗi khi gen trên Google Flow **BẮT BUỘC PHẢI GEN LẠI THAY THẾ**, tuyệt đối nghiêm cấm bỏ qua hoặc ghép thiếu cảnh! Trước khi bấm ghép hậu kỳ Local, bắt buộc chạy `node E:\1studio\TOOLS\flow-ctl.mjs postprod-check "<project-dir>"` để: **(a) Check log gen video (`flow-bridge` / `corpus.jsonl` / queue log)**, **(b) Check đủ & đúng 100% chuỗi ID `SHOT_001 → SHOT_NNN`** (chưa đủ → chặn ghép, gửi gen bổ sung ngay), và **(c) Kiểm tra chuyển cảnh mượt mà giữa mọi đoạn 8s/15s**!
14. **8 LUẬT CHỐNG TRÔI NHẤT QUÁN & KIỂM ĐỊNH FORENSIC 24 FPS (`AF-ERR-88 → AF-ERR-95` / `ENG-ERR-89 → ENG-ERR-96`):** Chưng cất trực tiếp từ kiểm toán `4.412` khung hình 24fps Tập 01 (`FORENSIC_AUDIT_24FPS_EP01.md`):
    - **Cấm "Tiền Kỳ Giấy" (`AF-ERR-88`):** Ảnh Tiền kỳ `BOARD_1/2/3` & `keyframes/` PHẢI được đính kèm thật làm **`Ingredients to Video` / `Start Frame (I2V)`** khi gen video — tuyệt đối không để ảnh nằm trên ổ cứng rồi bắn Text-Only T2V!
    - **Khóa Quân Số & Tỉ Lệ (`AF-ERR-89`):** Cảnh có nhóm `N ≥ 4` hoặc chênh lệch chiều cao lớn (`Bruno + 5 Pips`) bắt buộc khóa quân số & tỉ lệ thật trong **Start Keyframe (`I2V`)** và đếm lại ở `START/MID/END`.
    - **1 Nhịp / 1 Cú Máy Liền Mạch (`AF-ERR-90`):** Khóa tường minh `Single continuous unbroken take, no internal cuts`; quét 24fps phát hiện đỉnh `MAD > 3.0×` median (cắt cảnh ngầm trong clip 8s → cắt đuôi hoặc gen lại!).
    - **Khóa Tay Cầm & `propCount === 1` (`AF-ERR-91`):** Ghi rõ tay cầm cố định (`held firmly in RIGHT paw throughout`), kiểm định đạo cụ ở `START/MID/END` chống mất đũa (`SHOT_014`) hay nhân đôi đũa (`SHOT_022`).
    - **Diệt Bóng Ma `xfade 0.25s` Nội Cảnh (`AF-ERR-92`):** Nội cảnh cùng bối cảnh dùng **Hard Cut-on-Action (0-frame hình)** + **J/L-Cut âm thanh `0.25–0.40s`**; chỉ dùng `xfade` khi có khói/tia sáng che và `dissolve 0.5–0.7s` khi đổi Hồi/Bối cảnh!
    - **Auto Per-Act Shot-Matching Color Grade (`AF-ERR-93`):** Tự cân độ sáng `lumaMean` & nhiệt độ màu `R-B warmth` từng clip theo trung vị Hồi trước khi ghép (`|ΔLuma| <= 12`, `|ΔWarmth| <= 12`).
    - **Khóa Trục 180° (`AF-ERR-94`) & 0 Đụng Độ Từ Khóa Trang Phục (`AF-ERR-95`):** Ghi rõ vector hướng màn hình (`LEFT→RIGHT`) cho chuỗi hành động; cấm dùng chung danh từ trang phục cho 2 bộ phận khác nhau (VD: `"bandana"` cho cổ lẫn cổ tay → đổi sang `wrist-cuffs`!).
- **8.8. Chuẩn V3.0 Turbo, Lá Chắn FlowKit & Kênh Creator (`AF-ERR-96 → AF-ERR-101` — chưng cất từ `Tailieunangcap`, `crisng95/flowkit`, `@dankieft`, `@zero-to-ai3`):**
  - **Tăng tốc 3–4× (`AF-ERR-96`):** Pre-upload 1 phát toàn bộ ảnh Tiền kỳ (`preupload_assets`, `multiple: true`), chạy song song **Dual-Profile Turbo** (`TOOLS/run-dual-turbo.mjs`, `delay 45s`, `batchesByProject`) cắt gen 25 cảnh từ `72p → ~15–20p`; hậu kỳ dùng **`h264_qsv`/`h264_nvenc` + 3 worker song song + `-c copy` Hard Cuts** (giảm `16m16s → 5m23s` = `3.02×`) kèm xuất **Premiere/Resolve FCP7 `.xml` & 3 WAV Stems**.
  - **Lá chắn an toàn tài khoản (`AF-ERR-97`):** Khóa **Disk Circuit Breaker** (`flow_generation_hold.json`, `3600s` khi `UNUSUAL_ACTIVITY`/hết quota, cấm retry mù), re-poll `operation_id` không nộp trùng, cấm tuyệt đối mã vượt reCAPTCHA/anti-bot.
  - **QC & SOP V3.0 Fail-Closed (`AF-ERR-98/99`):** Lưới contact sheet **0 ô trống** (`Dynamic Divisor Tiling`), **xóa bỏ `"Unsure = PASS"` → `REVIEW`**, ghép đúng **`selected_take_id` (`APPROVED`)** (cấm chọn file nặng nhất), **Stop Rule 2 lần cùng lỗi** (`L1→L7`), tính `Cost_per_approved_minute`, vượt 25 offline tests `T01–T25` + World State Engine (`STORY ≠ EDIT ≠ GEN ORDER`).
  - **Pre-Vis & Thương mại hóa (`AF-ERR-100/101`):** Cảnh camera khó dùng **3D Clay Pre-Vis (`Claude + Blender MCP`)** hoặc **Draft-First (`360p/480p`)** + độ dài linh hoạt `3–15s` (Omni 1.2); Shorts/Ads khóa **Hook 1 giây đầu + SFX Sync theo vết cắt + phụ đề nhấn từ khóa** (`10_CHUNG_CAT_SOP_V3_FLOWKIT_VA_2_KENH_YOUTUBE.md`).
