# 08 — BỘ MẢNH GHÉP HOÀN THIỆN 100%: 31 REPO ĐỢT 3 & BẢN ĐỒ HUGGING FACE WEIGHTS SẠCH PHÁP LÝ (12/2026)

> **Mục tiêu:** Lấp kín **100% các khoảng trống cuối cùng** của dây chuyền làm phim & hoạt hình AI (Audio/Voice Acting, Lip-Sync toàn thân, Foley SFX, Nhạc phim Local, 2D/3D/Auto-Rig/Mocap, Blender & DaVinci MCP, VFX Matting/Relighting/Inpainting/4K Upscale, Low-VRAM Studio, Inference Acceleration và Hugging Face Weights).
> **Cơ sở xác minh:** Kiểm toán trực tiếp mã nguồn & file `LICENSE` của **31 Repo GitHub Đợt 3** tại [`repos_ecosystem_phase2/`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem_phase2) + **Hugging Face Hub API Audit** (`hf_top30_audit.json`, `hf_discovery.json`) → Nâng tổng kho tri thức `1STUDIO` lên **59 Repo GitHub + 35+ Top Hugging Face Models + 35 Video FB/YouTube**.

---

## 1. BẢN ĐỒ TOP HUGGING FACE WEIGHTS (12/2026) — PHÂN TÁCH PHÁP LÝ TUYỆT ĐỐI

> **Bài học đắt giá nhất từ đợt kiểm toán Hugging Face:** Rất nhiều dự án hot có **Code GitHub là MIT / Apache-2.0** nhưng **Weights trên Hugging Face là `CC-BY-NC-4.0` / `Research-Only` / `Cấm EU-UK-KR`** (`MMAudio`, `InfiniteYou`, `Fish Drama 3`, `Qwen-Image-2.1`, `FLUX.2-dev`, `YuE2-3B`, `MatAnyone`, `ProPainter`, `InsightFace`). Bảng dưới phân tách dứt khoát 3 vùng an toàn để `1STUDIO` **không bao giờ dính kiện tụng thương mại toàn cầu**.

### 🟢 CỘT 1 — 100% THƯƠNG MẠI SẠCH TOÀN CẦU (`MIT` / `Apache-2.0` / `OpenMDW-1.1`)

| Mảng | Hugging Face Model ID | License Weights | Tải / Likes (12/2026) | Vai trò tối ưu tại `1STUDIO` |
| :--- | :--- | :---: | :---: | :--- |
| **Video Core** | `Wan-AI/Wan2.2-I2V-A14B` *(repack `Comfy-Org/Wan-2.2`: **11.74M dl**)* | `Apache-2.0` | 11.74M / 989 | Xương sống I2V/T2V MoE điện ảnh số 1 Local 0đ |
| **Video Core** | `Wan-AI/Wan2.2-TI2V-5B` | `Apache-2.0` | 20.3K / 1,110 | Hybrid 5B 720p@24fps chạy mượt trên GPU 8–24GB |
| **Video Core** | `Wan-AI/Wan2.2-Animate-14B` | `Apache-2.0` | 222.7K / 1,314 | Diễn hoạt & thay thế nhân vật có Relight |
| **Video VFX** | `Wan-AI/Wan2.1-VACE-14B` & `alibaba-pai/Wan2.2-VACE-Fun-A14B` | `Apache-2.0` | 422.9K / 522 | All-in-One R2V / Inpaint / Outpaint / Swap / Depth / Pose *(bỏ annotator InsightFace)* |
| **World / AV** | **`nvidia/Cosmos3-Nano`** *(Cosmos 3 — 8B Omnimodal)* | **`OpenMDW-1.1`** | **2.32M** / 428 | **Đã xóa bẫy Guardrail Termination!** Chạy được từ **12GB VRAM FP8 streaming** (Linux/WSL2), mạnh VFX vật lý + Native Audio |
| **Lip-Sync** | **`MeiGen-AI/InfiniteTalk`** | `Apache-2.0` | 246.0K / 249 | Talking Body + Lip-Sync dài vô hạn, 2 người nói, không dính InsightFace *(lộ trình lên `LongCat-Video-Avatar-1.5` cho Anime 2D)* |
| **4K Upscale** | **`Comfy-Org/SeedVR2`** *(3B/7B 1-step diffusion)* | `Apache-2.0` | **1.03M** / 186 | Vua upscale **Phim Người Thật (1080p→4K)** & phục chế footage mờ (Native ComfyUI Core) |
| **4K Upscale** | **`JunhaoZhuang/FlashVSR-v1.1`** & **`FlashVSR+`** | `Apache-2.0` | 9.0K / 188 | Vua upscale **Hoạt hình / Anime 2D / Batch 4× (`540p→4K`)** tốc độ 11.5–17 FPS (`TinyLong` O(1) VRAM) |
| **Biểu cảm** | **`KlingTeam/LivePortrait`** | `MIT` | 29.3K / 521 | Chỉnh vi biểu cảm mắt/môi/cười giữ nguyên nền (**67 FPS, 2–4GB VRAM**) — **BẮT BUỘC thay InsightFace → MediaPipe!** |
| **Image** | `black-forest-labs/FLUX.2-klein-4B` · `OpenMOSS-Team/MOSS-Image-SFT` · `sensenova/SenseNova-U1.6-8B-MoT` | `Apache-2.0` | 475K+ | Tạo ảnh & Keyframe sạch thương mại 100% |
| **Image** | `inclusionAI/Ming-Image-0.2-Design` · `kandinskylab/Kandinsky-ImageSR-2.0` | `MIT` | 412 / 721 | Thiết kế đồ họa/typography/RGBA trong suốt & Upscale ảnh sạch |
| **Image Fast** | `lightx2v/Qwen-Image-Lightning` *(chỉ ghép base `Qwen/Qwen-Image` v1 Apache-2.0!)* | `Apache-2.0` | 198.5K / 845 | Distilled LoRA 4–8 bước tăng tốc 42× |
| **3D + Rig** | **`microsoft/TRELLIS.2-4B`** · **`VAST-AI/UniRig`** | `MIT` | **2.48M** / 1,578 | 1 ảnh → 3D Mesh + 4 kênh PBR → Auto-Rig Mixamo 52 xương *(vá bỏ `nvdiffrast` UV bake; chạy `UniRig` container riêng vì GPL `michelangelo`)* |
| **TTS Đa ngữ** | **`FunAudioLLM/Fun-CosyVoice3-0.5B-2512`** *(dùng `wetext`, không cài `ttsfrd`)* | `Apache-2.0` | 138.1K / 697 | Voice Acting 9 ngôn ngữ + 18 phương ngữ TQ, 14+ inline tags (`[laughter]`, `[sigh]`, `[breath]`), 4–6GB VRAM, 150ms streaming |
| **TTS Việt** | **`pnnbao-ump/VieNeu-TTS-v3-Turbo`** · `Qwen/Qwen3-TTS-12Hz-1.7B` | `Apache-2.0` | **2.46M** / 978K | Lấp khoảng trống **Tiếng Việt (`vi`)** thương mại sạch 100% |
| **TTS Nhẹ** | **`hexgrad/Kokoro-82M`** *(và `ResembleAI/chatterbox` MIT — đã EOL 08/2026)* | `Apache-2.0` | **14.05M** / 7,402 | Narrator/previs siêu nhanh <2GB VRAM hoặc CPU |
| **SFX / Music** | **`ilintar/moss-soundeffect-gguf`** (`MOSS-SoundEffect`) · **`ACE-Music/Ace-Step1.5`** | `Apache-2.0` / `MIT` | 94K / 111K | **ACE-Step 1.5 (MIT, data sạch)** thay **95–100% Suno** (48kHz, có Tiếng Việt `'vi'`, 12 Stems, Series LoRA, Full XL 4B chạy ~20.6GB VRAM không offload trên 4090/5090!) |

### 🟡 CỘT 2 — COMMUNITY CÓ NGƯỠNG DOANH THU / ĐIỀU KHOẢN RIÊNG (Kiểm soát trước khi dùng)

| Model / Repo | License thực tế | Quy định & Giới hạn bắt buộc nhớ |
| :--- | :--- | :--- |
| **`Lightricks/LTX-2.5`** (3.15M dl) | `LTX-2.x Community License` | **Miễn phí cho xưởng doanh thu `< $10M/năm` (`1STUDIO`)** làm phim/TVC cho khách; **CẤM** mở SaaS cạnh tranh trực diện LTX Studio (`Attachment A #20`) & **CẤM** tắt watermark `PixelSeal`/`AudioSeal` (`#19`); LoRA 2.3 & 2.5 không dùng lẫn. |
| **`deepbeepmeep/WanGP`** (`mmgp` v4.2) | `WanGP Community License 2.0` | **Miễn phí dùng nội bộ studio/agency** (323 presets, chạy cực ngon trên GPU **6–12GB VRAM**); **CẤM** nhúng vào SaaS/API thu phí bán ra ngoài. |
| **`IndexTeam/IndexTTS-2.5`** | `Bilibili Model License` | Miễn phí nếu `MAU ≤ 100M` & doanh thu `< 1 tỷ RMB`; khóa độ dài dubbing tới **~12ms** bằng `duration_factor` (`s2mel`), nhưng **không hỗ trợ Tiếng Việt native** và tự tải phụ thuộc `amphion/MaskGCT` (rủi ro NC). |
| **`SkyworkAI/SkyReels-V3`** | `Skywork Community License` | Hỗ trợ thương mại (`shot_switching_extension` 5 kiểu cắt cảnh + Talking Avatar 200s), nhưng phải kiểm PDF điều khoản gốc trước khi đưa lên SaaS công cộng. |
| **`Pika-Labs/Pika-H3-Flex`** · **`lightx2v/Minimax-h3-Turbo`** · **`flux-3-image-klein`** · **`Krea-2-Raw`** · **`stable-audio-3-small-sfx`** | Community License từng hãng | Có trần doanh thu hoặc điều khoản cạnh tranh riêng — dùng nội bộ R&D hoặc đọc kỹ `LICENSE.md` từng hãng trước khi đóng gói SaaS. |

### 🔴 CỘT 3 — CẤM ĐƯA VÀO PRODUCTION THƯƠNG MẠI TOÀN CẦU (NON-COMMERCIAL / EU-BAN / RESEARCH)

| Model / Repo | Bẫy pháp lý đã kiểm chứng trực tiếp | Giải pháp thay thế 100% Sạch tại `1STUDIO` |
| :--- | :--- | :--- |
| **`hkchengrex/MMAudio`** | Code MIT nhưng **Weights `CC-BY-NC-4.0`**! | Dùng **Hybrid 3-Layer Clean SFX**: VLM Onset JSON + Kho CC0 + `MOSS-SoundEffect` (Apache-2.0) + `ACE-Step 1.5` (`fx`, MIT). |
| **`Tencent/HunyuanVideo-Foley`** & **`Hunyuan3D-2.1`** | **Cấm EU, UK, Hàn Quốc** (`extra_gated_eu_disallowed: true` + Điều 5.c cấm cả Output!) | Dùng `MOSS-SoundEffect` + VLM/CC0 cho Foley; dùng **`microsoft/TRELLIS.2-4B` (MIT)** cho 3D. |
| **`pq-yang/MatAnyone` (1 & 2)** | **NTU S-Lab License 1.0 (Non-Commercial Only!)** | Dùng **`SAM 3` tracking + `BiRefNet` (MIT)** hoặc **`MODNet` (Apache-2.0)**. |
| **`lixiaowen-xw/DiffuEraser`** & **`MiniMax-Remover`** | `DiffuEraser` dính **`ProPainter` NTU S-Lab 1.0 NC** (và 720p ngốn 33GB); `MiniMax-Remover` weights **`CC-BY-NC-4.0`**. | Dùng **`Netflix VOID`** (Native ComfyUI Core, **Apache-2.0** — xóa luôn bóng đổ/phản chiếu/tương tác vật lý!) hoặc **`Wan 2.1 VACE`** (Apache-2.0). |
| **`zju3dv/GVHMR`** | **Strict Non-Commercial** (ZJU NC + SMPL-X NC + YOLOv8 AGPL-3.0); cũng không xuất `.bvh` trực tiếp. | Chỉ dùng R&D nội bộ; thương mại thay bằng **MediaPipe Pose / RTMPose (Apache-2.0) + Foot-Lock IK** hoặc mocap thương mại. |
| **`bytedance/InfiniteYou`** | **Bẫy 3 tầng NC** (`InfiniteYou` CC-BY-NC + `FLUX.1-dev` NC + `InsightFace` NC). | Dùng Character LoRA (`ai-toolkit` MIT) trên `FLUX.2-klein-4B` / `Wan 2.2` + `VACE`. |
| **`Qwen/Qwen-Image-2.1`** · **`black-forest-labs/FLUX.2-dev`** | `qwen-research` / `flux-non-commercial-license` (**Cấm thương mại!**). | Dùng `Qwen/Qwen-Image` v1 (Apache-2.0), `FLUX.2-klein-4B` (Apache-2.0), `Ming-Image-0.2-Design` (MIT). |
| **`fishaudio/drama-3`** & **`S2-Pro`** · **`m-a-p/YuE2-3B`** | `Drama 3` cần ≥48GB VRAM FP8, cấm SaaS, mâu thuẫn license (`fish-audio-research-license` trên HF); `S2-Pro` & `YuE2` là NC/Research. | Dùng **`VieNeu-TTS-v3-Turbo`** (Tiếng Việt) + **`Fun-CosyVoice3`** (Đa ngữ) + **`ACE-Step 1.5`** (Nhạc MIT); hoặc mua Fish Audio Cloud API trả phí. |
| **`chatfire-AI/huobao-drama`** | **`CC BY-NC-SA 4.0`** (Cấm thương mại + ShareAlike, 100% Cloud API, không Tiếng Việt). | **KHÔNG FORK** — dùng **`HBAI-Ltd/Toonflow-app` (MIT)**; chỉ học ý tưởng Clean-Room (SQLite zero-install, sửa `SKILL.md` trên UI). |
| **`lllyasviel/IC-Light` (`briarmbg.py`)** & **`k2-fsa/OmniVoice`** | `IC-Light` chỉ image-only SD1.5 và kéo **`BRIA RMBG 1.4` NC**; `OmniVoice` để `license: null` trên HF. | Thay `RMBG 1.4` → **`BiRefNet` (MIT)**; Video Relighting 2026 dùng **`UniLumos`**; chặn `OmniVoice` đến khi xác minh license gốc. |

---

## 2. KIỂM TOÁN 4 CỤM MẢNH GHÉP ĐỢT 3 (31 REPOS)

### 2.1 Cụm E1 — Chuỗi "Local Audio Spine 100% Thương Mại Sạch" (`1STUDIO`)
1. **Voice Acting (Diễn xuất thoại Local 0đ):**
   - **Anh / Trung / Nhật / Hàn / Châu Âu:** **`Fun-CosyVoice3-0.5B-2512`** (`Apache-2.0`, 4–6GB VRAM, 14+ inline tags `[laughter]/[sigh]/[breath]/[cough]`, instruct cảm xúc/phương ngữ, 150ms streaming, vLLM + TensorRT-LLM 4×).
   - **Tiếng Việt (`vi`):** **`VieNeu-TTS-v3-Turbo`** (`Apache-2.0`, 2.46M downloads — bù đắp việc CosyVoice 3, IndexTTS 2.5 và Chatterbox V3 đều thiếu Tiếng Việt native!).
   - **Narrator / Previs siêu nhanh:** **`Kokoro-82M`** (`Apache-2.0`, <2GB VRAM hoặc CPU). *(Tránh `Chatterbox` cho dự án mới vì đã **RETIRED từ 08/2026** và ép nhúng PerTh neural watermark).*
   - **Dubbing khóa độ dài ~12ms (Tùy chọn SME):** **`IndexTTS-2.5`** mở `duration_factor` (0.5–2.0) trong `s2mel['length_regulator']` trước CFM Flow Matching — sửa 1 dòng truyền `target_ms` là khóa khớp khung hình ~12ms không méo pitch *(chỉ dùng nếu xác minh sạch aux `MaskGCT` và chấp nhận Bilibili License)*.
2. **Lip-Sync & Talking Body:** **`MeiGen-AI/InfiniteTalk`** (`Apache-2.0`, 16–24GB khuyến nghị / 8–12GB FP8+offload) đồng bộ **môi + đầu + biểu cảm + cơ thể**, V2V dài vô hạn (sliding window 81f + motion 9f + color match), hỗ trợ **2 người nói** (`para`/`add` + `bbox`), sạch bẫy InsightFace. *(Nâng cấp lên **`LongCat-Video-Avatar-1.5`** cho Anime 2D; `LatentSync` chỉ dùng sau khi thay detector `insightface` sang MediaPipe/YOLO-Face sạch).*
3. **Foley & SFX 48kHz Sạch 100%:** Thay vì dùng `MMAudio` (CC-BY-NC) hay `HunyuanVideo-Foley` (cấm EU/UK/KR), dùng kiến trúc 3 tầng sạch: **(1) VLM xuất bảng Event Onset Timestamp JSON** → tự động ghép **Kho Foley CC0/Royalty-Free** đúng mili-giây bằng FFmpeg/DaVinci MCP + **(2) `MOSS-SoundEffect` (`Apache-2.0`)** + **(3) `ACE-Step 1.5` (`xl-base`, track `fx`/`percussion`, MIT)**.
4. **Nhạc Phim OST & Ca Khúc Thay Suno 0đ:** **`ACE-Music/ACE-Step-1.5`** (`MIT`, training data sạch bản quyền, 48kHz dài tới **10 phút**, hỗ trợ **Tiếng Việt `'vi'`**):
   - Kiến trúc 2 não: `5Hz LM Planner` (0.6B/1.7B/4B) + `DiT` (2B hoặc **XL 4B**). Trên RTX 4090/5090 chạy **Full XL 4B + LM 4B (~20.6 GB VRAM, 0 offload, ~2–5s/bài turbo)**!
   - Vũ khí hậu kỳ phim vượt Suno: **`extract`** tách **12 Stems** (tự hạ strings/synth khi thoại), **`lego`** thêm lớp nhạc cụ, **`repaint`** sửa cục bộ, **`complete`** (Vocal2BGM), và **train Series Soundtrack LoRA** (chỉ 8 bài / 1 giờ trên 24GB VRAM) khóa chất nhạc xuyên suốt cả mùa phim! Có REST API (`:8001`) + VST3 Plugin.

### 2.2 Cụm E2 — Chuỗi Tự Động Hóa 3D Previs & Hậu Kỳ NLE Bằng MCP
```mermaid
flowchart LR
    IMG["1 Ảnh Nhân Vật<br/>(A-Pose / T-Pose)"] --> T2["TRELLIS.2-4B (MIT)<br/>3D Mesh + 4 PBR<br/>(Vá UV bake không dùng nvdiffrast)"]
    T2 --> UR["UniRig (Container tách GPL)<br/>Auto-Rig Mixamo 52 Bones<br/>+ Skin Weights (≥8GB VRAM)"]
    VID["Clip Tự Quay 1 Góc"] --> MOC["MediaPipe/RTMPose (Apache-2.0)<br/>+ Foot-Lock IK -> .BVH<br/>(GVHMR chỉ dùng R&D nội bộ!)"]
    UR --> BMCP["Blender MCP v2.5 (Out-of-Proc)<br/>DISABLE_TELEMETRY=true<br/>17 Tools + look(frames/xray)"]
    MOC --> BMCP
    BMCP --> SKIN["Skin Video 1080p<br/>Seedance 2.5 / Wan 2.2 VACE / LTX-2.5"]
    SKIN --> LP["LivePortrait (MIT, 67 FPS)<br/>Sửa vi biểu cảm mắt/môi<br/>(Thay InsightFace -> MediaPipe)"]
    LP --> DVR["DaVinci Resolve MCP v5.7 (MIT)<br/>18 Tools Offline .drx/.drp<br/>+ 37 Live Studio Tools"]
    LP --> CC["1STUDIO CapCut/JianYing Exporter<br/>(openfilm JS + shotcraft OS fix + VectCut v10)"]
```
- **Điểm đắt giá từ kiểm toán 8 repo E2:**
  - **`ahujasid/mcp-for-blender` v2.5.0 (37.3K★):** 17 MCP Tools (`get_scene_info` soi `ground/topology/weights` kiểm lỗi rig UniRig, `look(mode="frames", shading="xray")` soi filmstrip animation + xương, `search_assets(polyhaven CC0)`, `generate_3d`, `generate_gaussian_world` Marble, `generate_image(images=["camera"])`, `generate_video`). **Lưu ý:** từ v2.4.0 là **GPL-3.0** + bật telemetry mặc định → **chạy tách tiến trình + bắt buộc `DISABLE_TELEMETRY=true` & `BLENDER_MCP_SAFE_MODE=1`**!
  - **`samuelgursky/davinci-resolve-mcp` v5.7.16 (MIT 100% Sạch!):** Gồm **Live Server (37 compound / 390 full tools)** cho Resolve Studio ($295) VÀ **Advanced Server Offline (18 Node tools)** đọc/ghi trực tiếp `.drp`/`.drt`/`.drx` (chạy `exposure_level`, `skin_match`, `shot_match`, Primary Wheels, Power Windows, HDR Zones, ColorSlice, Fusion Comp) **KHÔNG CẦN MỞ RESOLVE** — giải quyết triệt để việc DaVinci Resolve Free 21.1 khóa Python Scripting!
  - **`LivePortrait` (MIT, ~2–4GB VRAM, 67 FPS trên 4090):** Không lỗi thời — cực mạnh để **sửa vi biểu cảm mắt/môi/cười giữ nguyên 100% nền** sau khi gen video từ Wan 2.2 / Seedance 2.5 *(nhớ thay InsightFace → MediaPipe)*. Còn **`ToonCrafter`** (512×320, 16f, 8fps) đã lỗi thời trước **Wan 2.2 FLF2V / Veo 3.1**, chỉ giữ cho rough sketch-to-sketch.
  - **`VectCutAPI`:** Không cần chạy Flask stateful — trích profile `jianying_pro_10` (`Timelines/project.json`) + catalog ID hiệu ứng ghép vào **`openfilm/jianying.mjs` (0-dependency)** + quy tắc vá macOS/Win từ `video-shotcraft`.

### 2.3 Cụm E3 — Hậu Kỳ VFX Chuẩn Rạp & 2 Bộ Node ComfyUI Bắt Buộc
1. **Upscale 4K Video Diffusion (Cả 2 đều Apache-2.0 100% Sạch):**
   - **`SeedVR2` (Native ComfyUI Core `SeedVR2 3B Int8` + `SeedVR2TemporalChunk/Merge` + `color_correction=lab`, hoặc `numz` 7B):** Chọn cho **Phim Người Thật (1080p→4K, phục chế footage mờ nặng)** cần vi kết cấu da/vải/chữ siêu thực. *Tránh dùng cho Anime 2D vì thiên kiến photorealistic!*
   - **`FlashVSR v1.1` / `FlashVSR+` (1.3B streaming 1-step, 11.5–17 FPS):** Chọn cho **Hoạt hình / Anime 2D / 3D CGI** (giữ mảng màu phẳng & line sạch mượt) và **upscale 4× hàng loạt (`540p→4K`)** trên 4090 24GB (`TinyLong` O(1) VRAM; `FlashVSR+` chạy untiled 4K ~20GB VRAM).
2. **Xóa Vật Thể & Inpainting Video:** Chọn **`Netflix VOID`** (**Native ComfyUI Core, Apache-2.0** — xóa luôn bóng đổ, phản chiếu & hệ quả vật lý!) hoặc **`Wan 2.1 VACE`** (Apache-2.0). Loại bỏ `DiffuEraser` (dính ProPainter NC) và `MiniMax-Remover` (CC-BY-NC).
3. **2 Bộ Node Xương Sống Bắt Buộc Trong Mọi Workflow Video ComfyUI (GPL-3.0 chạy sidecar an toàn):**
   - **`ComfyUI-VideoHelperSuite` (VHS v1.7.10):** `VHS_LoadVideoFFmpeg` (`rgba64le` 16-bit alpha), `VHS_VideoCombine` (**ProRes 4444 10-bit alpha / FFV1 16-bit / NVENC HEVC-AV1 + Rec.709 chuẩn gamma**), **`VHS_BatchManager`** (render phim hàng nghìn frame không nổ RAM!).
   - **`ComfyUI-KJNodes` (v1.5.6):** **`ColorMatchV2`** (`reinhard_lab_gpu` chống trôi màu xuyên shot), **`PatchTritonVAE`** (tăng tốc VAE decode **1.4×–1.8×**!), `WanChunkFeedForward` / `LTXVChunkFeedForward`, `PathchSageAttentionKJ`, `ImageResizeKJv2` (có `nvidia_rtx_vsr`), `BatchCropFromMask`/`BatchUncrop`, `SplineEditor`, và **`SetNode`/`GetNode` 2.0** xuyên Subgraph.

### 2.4 Cụm E4 — Siêu Trạm Local Low-VRAM & Tăng Tốc Suy Luận 50× (`WanGP` + `LightX2V` + `LTX-2.5` + `Cosmos 3`)
- **`deepbeepmeep/WanGP` (12.6K★, 323 JSON presets, `mmgp` v4.2):**
  - **Workstation Local #1 cho nghệ sĩ/đạo diễn máy 6–12GB VRAM:** 1-click chạy Wan 2.2, LTX-2.5, MiniMax H3, FLUX 3 Klein, Qwen 2.1, ACE-Step 1.5, TRELLIS.2, Showrunner (Deepy AI tự chia cảnh), Sliding Window đa cảnh (`[/new_shot]`, `[/duration=4s]`, tối đa 3.000f RAM streaming), và `queue.zip --process --offline`.
  - **Quy tắc dùng:** Dùng làm **trạm sáng tạo cá nhân/nội bộ** (`WanGP Community License 2.0`), **KHÔNG** nhúng làm backend SaaS thu phí.
- **`ModelTC/LightX2V` (v0.5.0, Apache-2.0 — 100% Sạch SaaS!):**
  - Engine suy luận tăng tốc **>50× trên RTX 5090** (`Wan2.2-NVFP4-Sparse` 4-step, `Qwen-Image-Lightning` 42×, `Minimax-h3-Turbo`, `LTX-2.5`, `Cosmos3-Nano`, `SeedVR2`, `InfiniteTalk`), hỗ trợ Disaggregated Deployment (Mooncake) và **`lightx2v_comfyui/`** (7 nodes gọi persistent GPU daemon từ ComfyUI).
  - **Vai trò:** Bổ trợ cho ComfyUI & làm **Serving Engine API chính** khi mở rộng SaaS `1STUDIO` (sạch bản quyền hơn cả ComfyUI GPL lẫn WanGP!).
- **`NVIDIA/cosmos-framework` (Cosmos 3 — `OpenMDW-1.1`):** Đã gỡ sạch bẫy Guardrail Termination của Predict2.5, chạy được **`Cosmos3-Nano` 8B (Full Audio+Video+Transfer)** trên **12GB VRAM FP8 streaming** (Linux/WSL2) và tắt được `RetinaFaceFilter` hợp pháp bằng `--no-guardrails` — bổ sung hoàn hảo mảng **VFX vật lý phức tạp** cho `1STUDIO`!
- **`Lightricks/LTX-2` (LTX-2.5 22B) & `SkyworkAI/SkyReels-V3`:** LTX-2.5 cung cấp `DFRPipeline` (4K 48/96fps + Native HDR/EXR ACEScg), `DubItPipeline`, `RetakePipeline`, `A2V` miễn phí cho xưởng `<$10M/năm`; SkyReels-V3 cung cấp **`shot_switching_extension`** (5 kiểu cắt cảnh tự động) và Talking Avatar 19B dài 200s.
