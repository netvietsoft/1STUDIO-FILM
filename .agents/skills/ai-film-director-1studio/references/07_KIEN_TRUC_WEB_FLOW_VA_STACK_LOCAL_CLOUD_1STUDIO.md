# 07 — KIẾN TRÚC WEB STUDIO NỐI FLOW & HYBRID STACK (LOCAL + CLOUD) CHO `1STUDIO`

> **Mục tiêu:** Chưng cất câu trả lời kỹ thuật & thương mại dứt điểm cho câu hỏi:
> ***“1STUDIO có cần tự viết Web gen xem ảnh nối flow không? Nếu làm thì Fork nền nào, ghép Local ComfyUI/LoRA với Cloud API ra sao để sạch 100% bản quyền thương mại và đạt năng suất xưởng phim tối đa?”***
>
> **Cơ sở xác minh:** Kiểm toán tận gốc mã nguồn **59 Repo GitHub + Top 35+ Hugging Face Weights (12/2026)** ([File 05](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/05_BAO_CAO_PHAN_TICH_3_REPO_GITHUB.md) + [File 06](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/06_PHAN_TICH_21_REPO_HE_SINH_THAI_AI_FILM.md) + [File 08](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/08_HE_SINH_THAI_BO_SUNG_100_PHAN_TRAM_VA_HUGGINGFACE.md)) + 35 video thực chiến FB/YouTube.

---

## 1. PHÁN QUYẾT KIẾN TRÚC: KHÔNG CODE TỪ CON SỐ 0 — HỢP NHẤT 5 LÕI MIT/APACHE-2.0

**Kết luận thẳng:** `1STUDIO` **KHÔNG cần tự viết lại từ đầu** một Web Infinite Canvas, một công cụ 3D Camera Previs hay một Local Video Engine. Các repo MIT / Apache-2.0 mạnh nhất cuối năm 2026 đã giải quyết xong 90% khối lượng kỹ thuật nặng nhất:

| Tầng Kiến Trúc | Nền Tảng Chọn Lọc | Giấy Phép | Vai Trò Trong Xưởng `1STUDIO` |
| :--- | :--- | :---: | :--- |
| **Tầng 1 — Web Infinite Canvas & Bộ 3 Previs 0-Credit** | **Fork [`Toonflow-app`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/HBAI-Ltd__Toonflow-app)** + **Nhúng [`sirioberati` (Pure Three.js)](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/sirioberati__ai-filmmaking-camera-control-seedance-2-5)** + **[`Motion Previs Studio`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/wassermanproductions__motion-previs-studio)** | **MIT + Apache-2.0** | (1) **Infinite Canvas nối dây thật** (`@vue-flow/core` + `trumanMap` 3D staging + Local ONNX + Tiếng Việt).<br>(2) **Node `3D Camera Director` (137 Templates Striped Pill)** tách 22 file Pure Three.js (0% Remotion!) xuất thẳng `pill.mp4` `1280×534` cho **Seedance 2.5** & **6-DoF Pose + Depth/Normal** cho **Wan 2.2**.<br>(3) **Module Video→Control Extractor** (OpenPose BODY_25 + AI Depth + Canny + MCP 11 tools) trích từ video tự quay/YouTube. |
| **Tầng 2 — Timeline Editor, Đồng Chỉnh Sửa & Xuất NLE** | **Tích hợp từ [`openfilm/openfilm`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/openfilm__openfilm) + [`heygen-com/hyperframes`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/heygen-com__hyperframes)** | **MIT + Apache-2.0** | (a) Từ **OpenFilm:** cơ chế **`overrides` bất khả xâm phạm** (AI viết lại code không đè hỏng chỉnh tay), **3-Way Semantic Merge**, **ACES 2.0 / LUT**, và **xuất thẳng Premiere/Resolve (`xmeml v4`), FCP (`FCPXML`), CapCut/JianYing thuần JS (`jianying.mjs`)**.<br>(b) Từ **HyperFrames:** Engine render **HTML+CSS+JS → Chrome `beginFrame` → FFmpeg** (thay hoàn toàn Remotion), pre-extract `<video>` → `<img>`, 449 blocks, WebMCP, audio DSP + voiceover carve. |
| **Tầng 3 — Bộ Não Đạo diễn, Preset Quang Học & QA Agent** | **`smixs` + `62656456` + `realaman90` + [`ViMax`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/HKUDS__ViMax) + [`poptechstudio` (1,645 Presets)](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/poptechstudio__ai-cinema-studio-engine) + Clean-Room `OpenMontage`/`waoowaoo`/`video-shotcraft`** | **MIT / Apache-2.0 / CC BY 4.0** | Nhúng **ViMax** (`Camera Tree`, 3-view tuần tự, VLM BestImage, Novel2Video RAG) + **1,645 Camera/Lighting/Effects Presets + `is_valid_combo()`** (`poptechstudio`) + **124 Shot Cards & Beat-Sync OLS** (`video-shotcraft`) + **`qa4.py` 12 luật Seedance** (`sirioberati`) + Clean-Room **7-Dim Selector**, **6-Dim Slideshow Gate**, **Idempotency Fence**, **`[入口/出口状态]`**. |
| **Tầng 4 — Xưởng Thực Thi Hybrid (Local 0đ + Direct BYOK Cloud)** | **[`ComfyUI`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/comfyanonymous__ComfyUI) (Sidecar) + [`Wan 2.2`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/Wan-Video__Wan2.2) + [`WanVideoWrapper`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/kijai__ComfyUI-WanVideoWrapper) + [`ai-toolkit`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/ostris__ai-toolkit) + [`Impact-Pack`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/ltdrdata__ComfyUI-Impact-Pack) + [`LatentSync`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/bytedance__LatentSync)** | **Apache-2.0 / MIT / GPL-3.0 Sidecar** | **Local 0đ:** Train Character/Style LoRA (`ai-toolkit` + DOP) → Keyframe + `FaceDetailer` đa LoRA (`Impact-Pack` + SAM3) → Video (`Wan 2.2 A14B/5B/S2V/Animate` + `VACE/Phantom/InfiniteTalk/HuMo/Ovi` trên ComfyUI DynamicVRAM `convrot int8`/`w6a8`/`nvfp4`) → Lip-Sync (`LatentSync v1.6`).<br>**Cloud BYOK:** Gọi trực tiếp Seedance 2.5, MAGI-2, Kling 4.0/3.0 Omni, Veo 3.1, Wan 3.0, FLUX 3, Nano Banana 2, Soul 2.0, Fish Audio / ElevenLabs. |
| **Tầng 5 — Vệ Tinh Cày Kênh Hàng Loạt (Chạy Độc Lập)** | **[`Pixelle-Video`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/ATH-MaaS__Pixelle-Video) + [`MoneyPrinterTurbo`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos_ecosystem/harry0703__MoneyPrinterTurbo)** | **Apache-2.0 + MIT** | **Pixelle-Video:** Cày video tri thức/quảng cáo sản phẩm bằng Playwright HTML Templates + `ComfyKit $param` DSL.<br>**MoneyPrinterTurbo:** Cày hàng loạt Faceless Shorts/Reels/TikTok Tiếng Việt + auto-publish đa kênh. |

---

## 2. SƠ ĐỒ KIẾN TRÚC TỔNG THỂ `1STUDIO AI FILM ENGINE`

```mermaid
flowchart TD
    subgraph UI["TẦNG 1 & 2: WEB WORKBENCH, PREVIS 0-CREDIT & EDITOR (MIT / Apache-2.0)"]
        CANVAS["Infinite Canvas Node Flow<br/>(Fork Toonflow-app: @vue-flow + trumanMap 3D Staging)"]
        CAMDIR["Node 3D Camera Director (137 Templates Striped Pill)<br/>(Pure Three.js tách từ sirioberati -> pill.mp4 + 6-DoF/Depth)"]
        MPV["Video->Control Extractor (Motion Previs Studio MCP)<br/>(OpenPose BODY_25 + AI Depth + Canny từ clip quay thật)"]
        TIMELINE["Timeline & Motion Graphics Editor<br/>(HyperFrames Engine + OpenFilm overrides & ACES LUT)"]
        NLE["1-Click NLE Export<br/>(Premiere xmeml v4 / FCPXML / CapCut-JianYing JS)"]
        CANVAS --> TIMELINE --> NLE
        CAMDIR --> CANVAS
        MPV --> CANVAS
    end

    subgraph BRAIN["TẦNG 3: AGENT DIRECTOR BRAIN & QUALITY GATES"]
        SKILLS["Master Skills Pack (~2.5MB)<br/>(smixs + 62656456 + realaman90 + 124 Shot Cards)"]
        VIMAX["ViMax Consistency Engine<br/>(Camera Tree + 3-View + VLM Selector + Novel RAG)"]
        GATES["Governance & Cost Gates (Clean-Room)<br/>(7-Dim Router + 6-Dim Slideshow Gate + Idempotency + _confirmed)"]
        SKILLS --> VIMAX --> GATES
    end

    subgraph EXEC["TẦNG 4: HYBRID EXECUTION PLANE (BYOK CLOUD + LOCAL 0Đ)"]
        CLOUD["Direct Cloud API Gateway (BYOK)<br/>Seedance 2.5 | MAGI-2 | Kling 4.0/3.0 | Veo 3.1<br/>Wan 3.0 | FLUX 3 | Soul 2.0 | Fish Audio | ElevenLabs"]
        COMFY["ComfyUI Headless Sidecar (:8188, --disable-partner-nodes)<br/>DynamicVRAM + convrot int8 / w6a8 / nvfp4<br/>Wan 2.2 (A14B/5B/S2V/Animate) + WanVideoWrapper + Impact-Pack SAM3"]
        LORA["ostris/ai-toolkit LoRA Factory (:8675)<br/>Character & Style LoRA (FLUX/Qwen/Wan 2.2 MoE + DOP)"]
        POST["Local Post & Lip-Sync<br/>Toonflow ONNX (RIFE/ESRGAN/Anime4K/Demucs) + LatentSync v1.6"]
    end

    subgraph SAT["TẦNG 5: VỆ TINH CÀY KÊNH TỰ ĐỘNG"]
        PIX["Pixelle-Video (ComfyKit DSL + Playwright HTML + Product Video)"]
        MPT["MoneyPrinterTurbo (Faceless Shorts + Font Việt + Auto-Publish)"]
    end

    UI <--> BRAIN
    GATES -->|"Shot Hero / Drama / UGC"| CLOUD
    GATES -->|"Shot Local 0đ / Batch / LoRA"| COMFY
    LORA -->|"Cặp LoRA High+Low"| COMFY
    COMFY --> POST --> TIMELINE
    CLOUD --> TIMELINE
```

---

## 3. 3 VIỆC BẮT BUỘC KHI FORK `Toonflow-app` LÀM WEB STUDIO `1STUDIO`

Qua kiểm toán mã nguồn trực tiếp trong `HBAI-Ltd__Toonflow-app`, để biến `Toonflow-app` thành xưởng Web Flow độc lập của `1STUDIO` (không phụ thuộc máy chủ bên thứ ba):
1. **Cắt đứt phụ thuộc `api.toonflow.net` (`apps/server/src/utils/channel/toonflow.ts`):**
   - Bản gốc tải script Media Provider online từ server Toonflow. Khi fork, hãy đóng gói trực tiếp bộ **JS Provider nội bộ chuẩn `packages/providers/types.d.ts`** gọi thẳng BYOK API của `1STUDIO`:
     - *Video:* `Seedance 2.5/2.0` (Ark/fal/OpenRouter), `MAGI-2`, `Kling 4.0 / 3.0 Omni`, `Veo 3.1`, `Wan 3.0 / 2.7`, `FLUX 3 Video`, `MiniMax H3`, và **Adapter ComfyUI Headless** (dùng chính mẫu **`$param.field` DSL của `Pixelle-Video`** để gắn bất kỳ workflow ComfyUI nào thành 1 Node trên Canvas!).
     - *Image:* `Nano Banana 2 / Pro`, `GPT Image 2.5/2.6`, `Seedream 5.5/5.0`, `Soul 2.0`, `FLUX 2/3`, `Qwen-Image 2.1`.
     - *Audio:* `Fish Audio Drama 3 / S3 Pro`, `ElevenLabs v3`, `Edge-TTS` / `VoxCPM`.
   - Bổ sung **Idempotency Fence (`job_path` resumable)** để không bao giờ trừ tiền 2 lần khi mạng rớt hoặc timeout, và **LLM Prompt Safety Neutralizer** (học `Pixelle-Video`) tự trung hòa prompt khi gặp bộ lọc kiểm duyệt vô lý.
2. **Bật lớp bảo mật & phân quyền:**
   - Bản single-user mặc định mở cổng `3000` không có mật khẩu. Nếu chỉ chạy trên máy Chủ tịch: bind chặt `127.0.0.1`. Nếu mở cho đội ngũ / bán SaaS: kích hoạt và kiểm định gói **`packages/multiTenant/`** (Auth + Billing + SQLite/MySQL) có sẵn trong repo.
3. **Bổ sung 2 Nút Đạo diễn Sát thủ lên Canvas:**
   - **Nút "Export to NLE":** Ghép trực tiếp 3 file MIT từ `openfilm` (`nle.mjs`, `fcpxml.mjs`, `jianying.mjs`) để 1 bấm xuất toàn bộ timeline Canvas sang **Premiere Pro / DaVinci Resolve / Final Cut / CapCut**.
   - **Nút "Render Motion / Subtitles (HyperFrames)":** Đẩy bản dựng thô + phụ đề timestamp sang engine **HyperFrames** để ghép chữ động 4K, speed ramp, cân đáy đen `p1`, và voiceover carve sạch không lỗi chữ AI.

---

## 4. BẢNG CẤU HÌNH PHẦN CỨNG WINDOWS & LỘ TRÌNH CHỌN LOCAL ENGINE

| Cấu hình GPU Windows (NVIDIA) | RAM & SSD khuyến nghị | Engine & Model Local chạy mượt nhất | Giới hạn & Chiến lược kết hợp Cloud |
| :--- | :--- | :--- | :--- |
| **6 GB – 8 GB VRAM**<br>*(RTX 3060 Laptop, RTX 4060 / 4060 Ti 8GB)* | 16–32 GB RAM<br>NVMe SSD (`--fast-disk`) | **ComfyUI 2026 Headless** (DynamicVRAM + `convrot int8`/`w6a8`) chạy **Wan 2.2 TI2V-5B** (preview 480p–720p) + **LatentSync v1.5** (256×256, 8GB) + **Toonflow ONNX** (RIFE, Real-ESRGAN, Anime4K, Demucs). | **LTX-Desktop bị chặn cứng** (sàn 9 GiB). Không dùng FramePack (chậm 6–20s/f + lỗi thời). Các shot 1080p/hero/thoại đẩy sang **Cloud API** (MAGI-2 / Seedance 2.5 / Kling / Veo 3.1). |
| **12 GB VRAM**<br>*(RTX 3060 12GB, RTX 4070 / 4070 Super)* | 32 GB RAM<br>150+ GB NVMe trống | **ComfyUI Headless:** **Wan 2.2 TI2V-5B** (nhanh) + **Wan 2.2 A14B (`w6a8`/`convrot int8` + BlockSwap)** + **LTX 2.5 Fast** (stream/chunk) + **AI-Toolkit** train FLUX.2-klein-4B / Wan 2.1 1.3B (hoặc ép Wan 2.2 `uint4 ARA` + `layer_offloading`). | Bắt đầu chạy được **LTX-Desktop** (720p/5s Stream, 1080p/5s 2 parts — nhớ bật **Free Cloud Text Encoding**). LatentSync vẫn dùng v1.5 (8GB). |
| **16 GB VRAM**<br>*(RTX 4060 Ti 16GB, RTX 4080, RTX 5070 Ti / 5080)* | 32–64 GB RAM<br>200+ GB NVMe trống | **Điểm ngọt Indie Studio:** **ComfyUI Headless** chạy khỏe **Wan 2.2 A14B (`fp8`/`convrot int8`/`nvfp4`)** + **Wan Animate / S2V** + **InfiniteTalk/HuMo** + **LTX 2.5 Fast** 1080p/5s 1-pass + **Impact-Pack SAM3 + FaceDetailer**. | RTX 50xx tận dụng **`nvfp4`** native + `SageAttention 2.2 (sm120)`. AI-Toolkit train LoRA FLUX/Wan 2.2 với `uint4 ARA` + `layer_offloading`. |
| **24 GB VRAM**<br>*(RTX 3090 / RTX 4090 — **Chuẩn Vàng Xưởng Phim Local**)* | **64 GB RAM**<br>250–500 GB NVMe Gen4 | **Chạy trọn bộ Chuỗi Local 0 Đồng Sạch 100% Pháp Lý:**<br>• **AI-Toolkit (MIT):** Train Character LoRA **`FLUX.2-klein-4B` / `Qwen-Image` v1 / `Wan 2.2 A14B MoE`** (`uint4 ARA` + DOP) trong 1–2 giờ.<br>• **ComfyUI + `VHS` + `KJNodes` + `WanVideoWrapper` + `LightX2V`:** Wan 2.2 A14B FP8 + TI2V-5B + VACE + **`InfiniteTalk`** + **`Netflix VOID`** + **`SeedVR2` / `FlashVSR+`** 4K.<br>• **Local Audio Spine:** **`Fun-CosyVoice3` + `VieNeu-TTS-v3-Turbo` (Việt) + `ACE-Step 1.5 XL`** (~20.6GB no-offload thay Suno!).<br>• **3D & NLE:** **`TRELLIS.2-4B` → `UniRig` → `Blender MCP v2.5` → `LivePortrait` (67 FPS) → `DaVinci Resolve MCP v5.7`**. *(Workstation 6–12GB VRAM chạy **`WanGP`** nội bộ)*. | Chỉ cần tốn tiền Cloud cho cảnh **Live-Action Drama đỉnh cao** (Seedance 2.5 30s), **Character Swap** (Kling 4.0) hoặc **FLF2V** (Veo 3.1). *(Linux/WSL2 chạy thêm **`Cosmos3-Nano`** `OpenMDW-1.1` từ 12GB FP8 streaming!)* |
| **32 GB VRAM**<br>*(RTX 5090)* | 64–128 GB RAM<br>500+ GB NVMe Gen4 | **Workstation Pro 1-GPU:** Full GPU **NVFP4 + CUDA Graphs** trên ComfyUI 2026 (`cu130`) + **`LightX2V` NVFP4-Sparse (>50× speedup)**; `LTX-2.5` Full GPU (<$10M/năm miễn phí); `ACE-Step 1.5 XL` batch 8 bài; `Cosmos3-Nano` native 32GB (Linux/WSL2). | Hiệu suất tiệm cận xưởng phim chuyên nghiệp cho 1 người vận hành. |

---

## 5. DANH SÁCH 9 CÁI BẪY PHÁP LÝ BẮT BUỘC NÉ KHI THƯƠNG MẠI HÓA

| # | Cái bẫy pháp lý đã phát hiện từ mã nguồn & Hugging Face | Hậu quả nếu vi phạm | Cách `1STUDIO` xử lý sạch 100% |
| :-: | :--- | :--- | :--- |
| **1** | **`OpenMontage` — AGPL-3.0 (Điều 13)** & **`WanGP` — Community 2.0** | Nhúng `OpenMontage` vào SaaS → bắt buộc mở nguồn toàn bộ SaaS; nhúng `WanGP` vào SaaS/API thu phí → vi phạm Section 5.1–5.2! | Chỉ chạy **nội bộ studio/agency** để xuất MP4 bán; SaaS backend dùng **`ComfyUI` Sidecar + `LightX2V` (Apache-2.0)** + code Clean-Room. |
| **2** | **`waoowaoo` v0.5.0+ (ELv2)** & **`huobao-drama` (`CC BY-NC-SA 4.0`)** | Cấm bán Hosted SaaS (`waoowaoo`) hoặc **cấm mọi mục đích thương mại** (`huobao-drama`). | **Fork `HBAI-Ltd/Toonflow-app` (MIT)**; chỉ học ý tưởng Clean-Room (5 Creative Skills, SQLite, sửa `SKILL.md` trên UI). |
| **3** | **Hệ `Tencent Hunyuan` (`HunyuanVideo`, `FramePack`, `Hunyuan3D-2.1`, `HunyuanVideo-Foley`)** | **Cấm sử dụng, phân phối & hiển thị cả OUTPUT tại EU, UK, Hàn Quốc (`extra_gated_eu_disallowed`)!** | Loại khỏi sản phẩm toàn cầu → thay bằng **`Wan 2.2`**, **`TRELLIS.2-4B`**, **`MOSS-SoundEffect` + VLM/CC0 Foley** (100% Apache-2.0/MIT). |
| **4** | **`Remotion` bên trong `video-shotcraft`, `OpenMontage`, `sirioberati`** | Công ty >3 người **bắt buộc mua Remotion Company License** trả phí hằng năm. | Dùng **`HyperFrames` (Apache-2.0)** / **`OpenFilm` (MIT)**; tách 22 file **Pure Three.js** của `sirioberati` ra khỏi 6 file Remotion wrapper! |
| **5** | **Weights `InsightFace` (`ReActor`, `LatentSync`, `LivePortrait`, `VACE` annotator) & `nvdiffrast` (`TRELLIS.2`)** | `buffalo_l`, `inswapper_128`, `CodeFormer`, `nvdiffrast` đều **Non-Commercial Research Only**! | Dùng **Character LoRA + `Wan 2.2` + `InfiniteTalk`**; thay InsightFace trong `LivePortrait`/`LatentSync` bằng **MediaPipe (Apache-2.0)**; thay `nvdiffrast` UV bake trong `TRELLIS.2` bằng **Blender headless bake**. |
| **6** | **Bẫy "Code MIT/Apache — Weights NC" trên Hugging Face** | `MMAudio`, `InfiniteYou`, `YuE2-3B`, `MiniMax-Remover` (`CC-BY-NC`); `Qwen-Image-2.1` (`qwen-research`); `FLUX.2-dev` (`flux-non-commercial`); `MatAnyone 1/2` & `DiffuEraser/ProPainter` (`NTU S-Lab NC`); `GVHMR` (Strict NC); `fishaudio/drama-3` (`fish-audio-research-license` trên HF). | Đóng cứng danh sách trắng **Cột 1 ở [File 08](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/08_HE_SINH_THAI_BO_SUNG_100_PHAN_TRAM_VA_HUGGINGFACE.md)** (`Wan 2.2`, `FLUX.2-klein-4B`, `Ming-Image-0.2`, `Netflix VOID`, `SeedVR2`, `FlashVSR+`, `BiRefNet`, `Fun-CosyVoice3`, `VieNeu-TTS`, `ACE-Step 1.5`). |
| **7** | **`LTX 2.5` (`LTX-2.x Community License`)** | Miễn phí xưởng **< $10M/năm**, nhưng **CẤM cạnh tranh trực diện LTX Studio (`#20`) & CẤM tắt watermark `PixelSeal`/`AudioSeal` (`#19`)**! | Dùng làm phim/TVC cho khách hàng tại `1STUDIO` hợp pháp 100%; không tắt watermark và không dùng làm lõi SaaS cạnh tranh trực tiếp Lightricks. |
| **8** | **`NVIDIA Cosmos-Predict2.5` (Guardrail Termination)** | Tắt `--disable_guardrails` trên Predict2.5 sẽ tự hủy license! | **Nâng thẳng lên `NVIDIA Cosmos 3` (`Cosmos3-Nano`, `OpenMDW-1.1`)** — đã xóa bỏ hoàn toàn bẫy Guardrail Termination! |
| **9** | **GPL-3.0 Addons/Tools (`ComfyUI`, `VHS`, `KJNodes`, `Impact-Pack`, `UniRig`, `mcp-for-blender`, `BtbN FFmpeg`) & Telemetry** | Nhúng trực tiếp vào code đóng sẽ lây GPL-3.0; `mcp-for-blender` v2.5 bật telemetry mặc định! | **Chạy tách tiến trình (HTTP/MCP/CLI container độc lập)** + set `DISABLE_TELEMETRY=true` & `BLENDER_MCP_SAFE_MODE=1`; dùng FFmpeg LGPL/NVENC nếu đóng gói app thương mại. |

---

## 6. LỘ TRÌNH TRIỂN KHAI 3 PHA CHO CHỦ TỊCH TONY

- **Pha 1 — Khởi động trong 24–48 giờ (0 giờ code web, ra phim & doanh thu ngay):**
  1. Cài gói Antigravity Skills tinh gọn (`<2.5 MB`) từ `smixs` + `62656456` + `realaman90` + `ViMax` Camera Tree + `HyperFrames` CLI.
  2. Chạy ngay **1 bản `Toonflow-app` (Docker/EXE)** trên máy Chủ tịch để trải nghiệm trực tiếp Infinite Canvas + 3D Previs `trumanMap` + ONNX local, kết hợp **ComfyUI 2026 Headless** (`Wan 2.2` + `WanVideoWrapper` + `Impact-Pack` + `ai-toolkit`) nếu có GPU NVIDIA ≥12–24GB.
  3. Chạy song song **`MoneyPrinterTurbo`** / **`Pixelle-Video`** làm vệ tinh cày kênh Shorts/TikTok/Reels kéo dòng tiền ngay.
- **Pha 2 — Fork & Tự chủ hóa Web Studio Nội bộ `1STUDIO` (1–2 tuần, chạy đủ Pipeline 6 Trạm 1Company):**
  1. Fork `HBAI-Ltd/Toonflow-app` (MIT) → thay `api.toonflow.net` bằng **Direct BYOK Provider Pack** (Seedance 2.5, MAGI-2, Kling 4.0, Veo 3.1, Wan 3.0, Soul 2.0, Fish Audio, ComfyUI `$param` Adapter) kèm Idempotency Fence & Cost Tracker.
  2. Ghép **NLE Exporter thuần JS** từ `openfilm` (Premiere / Resolve / FCP / CapCut) + **HyperFrames Renderer** cho chữ động/phụ đề/motion graphics 60fps.
  3. Tích hợp Agent Brain (ViMax Camera Tree + 124 Shot Cards + Slideshow Risk Gate) vào thanh trợ lý ngay trong Canvas.
- **Pha 3 — Đóng gói Thương mại SaaS (`NextAI Film Studio`):**
  1. Mở khóa & hoàn thiện `packages/multiTenant/` (Auth, Ví Credit, Billing) + **CMS 10 phân hệ chuẩn 1Company**.
  2. Kiểm định sạch 100% danh sách **9 bẫy pháp lý ở Mục 5** (chỉ dùng thành phần MIT / Apache-2.0 / OpenMDW-1.1 / GPL Sidecar tách tiến trình).
