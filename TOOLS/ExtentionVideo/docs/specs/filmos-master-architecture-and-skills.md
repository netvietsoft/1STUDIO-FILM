# FilmOS — AI Film Studio Operating System
## Master Architecture, Skill Distillation & End-to-End Execution Blueprint

> **Phiên bản:** v1.1 Open-Architecture (Cập nhật ngày 28/08/2026)  
> **Căn cứ tài liệu:** 
> 1. `docs/updateFilmOS_Reference_System_Spec_v1.0.docx` (Reference System & Multi-Genre Rules)
> 2. `docs/specs/filmos-v1-extracted.md` (18 Quyết định Kiến trúc & Hierarchy 10 tầng)
> 3. Chưng cất 31 repositories từ `otherskill/1`, `otherskill/2`, `otherskill/3` và `IdeoGlow`.

---

## PHẦN 1: CHƯNG CẤT KHO TRI THỨC `OTHERSKILL` THÀNH 7 BỘ SKILL CHUẨN CỦA FILMOS

Từ việc phân tích và tổng hợp toàn bộ các repo từ `otherskill/` (Bao gồm: *StoryMind, LocalMiniDrama, Open Montage, OnlyShot, dramaclaw, waoowaoo, pai-pro, cinecraft, clipforge, vox-explainer, story-video-director, IdeoGlow, ComfyUI-Agent-Toolkit, agentic-video-skills*...), FilmOS được chuẩn hóa thành 7 Bộ Skill lõi:

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                               FILMOS SKILL ECOSYSTEM                                      │
├──────────────────────┬──────────────────────┬─────────────────────┬──────────────────────┤
│ 1. STORY & SCREENPLAY│ 2. CINEMATIC DIRECTOR│ 3. ASSET & REFERENCE│ 4. PROMPT COMPILER   │
│ • 5 Script Judges    │ • 14 Director Lenses │ • Multi-Angle Sheets│ • Multi-Provider IR  │
│ • Beat & Cadence     │ • CINEDANCE Blocking │ • Canon Registry    │ • Budget Optimizer   │
│ • Story Soul (Never) │ • Camera Grammar     │ • Auto-Classifier   │ • Model Capability   │
├──────────────────────┴──────────────────────┼─────────────────────┴──────────────────────┤
│ 5. EXECUTOR & ORCHESTRATION                 │ 6. VISION QC & ADAPTIVE RETAKE             │
│ • Multi-Account Lease & Cooldown            │ • Prompt Alignment Check (6-step)          │
│ • Trusted Input (CDP / API)                 │ • Identity/Costume/Continuity Scorer       │
│ • Idempotency & Reconcile Engine            │ • Human-in-the-loop Verdict & Corpus Log   │
├─────────────────────────────────────────────┴────────────────────────────────────────────┤
│ 7. POST-PRODUCTION & MASTERING                                                           │
│ • VO-First Master Clock • 5-Bus Audio Stems • FFmpeg/Remotion Engine • Delivery Packaging │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### Chi tiết 7 Bộ Skill

#### 1. Skill `film-story-architect` (Biên kịch & Cấu trúc Phim)
- **Script Judges (5 Thẩm phán 1-trục từ `clipforge`):** Đánh giá kịch bản qua 5 trục độc lập trước khi sinh hình ảnh: *Rhythm (Nhịp điệu)*, *Colloquial (Khẩu ngữ/Tự nhiên)*, *Creativity (Sáng tạo)*, *Structure (Cấu trúc Hồi/Beat)*, *Visuality (Khả năng hiện thực hóa hình ảnh AI)*.
- **Story Soul & `Never:` Rules (từ `cinecraft`):** Định nghĩa ranh giới tuyệt đối của tác phẩm (những điều model KHÔNG BAO GIỜ được phép vi phạm).
- **Genre Adaptation Modules:** Tự động điều chỉnh cấu trúc theo thể loại (xem Phần 2).

#### 2. Skill `cinematic-director` (Đạo diễn & Ngôn ngữ Điện ảnh)
- **14 Director Lenses:** Áp đặt phong cách thị giác và chuyển động đặc trưng (Spielberg, Christopher Nolan, Denis Villeneuve, Wong Kar-wai, Wes Anderson, David Fincher, Bi Gan...).
- **CINEDANCE Blocking Language (từ `story-video-director`):** Chuẩn hóa vị trí không gian đo được (*"within 1 meter"*, *"hand on the handle"* thay vì từ ngữ mơ hồ), phân biệt rạch ròi giữa *Gaze (hướng nhìn)* và *Body Orientation (hướng thân)*.
- **Camera Movement Presets:** Tự động map ý đồ đạo diễn thành camera prompts tối ưu cho model AI (Push-in, Orbit, Dolly Zoom, Rack Focus, Tracking Shot).

#### 3. Skill `reference-asset-manager` (Quản trị Tham chiếu & Canon - Spec mới)
- **Role-Based Reference Hierarchy:** Phân định 19 vai trò ảnh tham chiếu cụ thể (`character_identity`, `costume`, `location`, `prop`, `shot_storyboard`, `continuity_previous_frame`...).
- **Dynamic Reference Selector & Ranker:** Chấm điểm và lựa chọn bộ tham chiếu tối ưu theo công thức:
  $$\text{Score} = 0.30 \cdot \text{Role} + 0.25 \cdot \text{Relevance} + 0.20 \cdot \text{Canon} + 0.10 \cdot \text{Quality} + 0.10 \cdot \text{Continuity} + 0.05 \cdot \text{HumanPriority}$$
- **Multi-Angle Character Consistency:** Bắt buộc bộ 4-panel sheet (Front, 3/4 Left, 3/4 Right, Profile) cho nhân vật chính.

#### 4. Skill `prompt-compiler-router` (Biên dịch & Điều phối Model)
- **Intermediate Representation (Film DSL):** Độc lập với format prompt của từng nhà cung cấp.
- **Provider Adapters & Profile Capabilities:**
  - *Google Veo / Flow:* Tối ưu slot ít (max 3 ảnh) + First Frame / Last Frame + Camera-first prompt.
  - *Seedance 2.0/2.5:* Tận dụng hệ thống đa ảnh tham chiếu (Subject A/B, Costume, Location, Composition) + Soft Budget.
  - *Kling O1:* Đăng ký Kling Elements cho nhân vật + Scene keyframes.
  - *Flux / ComfyUI:* Sinh storyboard và initial plate frames.

#### 5. Skill `production-orchestrator` (Điều phối Sản xuất & Tài khoản)
- **Account-Bound Pool Management:** Quản lý hàng đợi đa tài khoản (N Chrome Profiles cho Google Flow/Veo + API Keys cho Seedance/Kling), tự động quản lý Lease, Cooldown và Daily Quota.
- **Trusted Input Transport:** Kế thừa cơ chế `chrome.debugger` CDP (đã nghiệm thu v1.3.0) chống bị chặn bởi UI bot detection.
- **Idempotency & Reconcile Engine:** Tách biệt rõ giữa *Dedupe Replay* (chống gửi trùng mất tiền) và *Intentional Retake* (thử lại có chủ đích), kèm cronjob reconcile tiến độ định kỳ.

#### 6. Skill `vision-qc-evaluator` (Đánh giá Chất lượng Thị giác & Phản hồi)
- **Prompt Alignment Check (6 bước từ `pai-pro`):** Mô tả video thực tế trước khi so sánh với prompt gốc để loại bỏ bias; phân tích claim đánh số; so khớp side-by-side với reference.
- **Multi-Factor Scorer Contract:** Chấm điểm theo trọng số: Identity (25%), Continuity (20%), Costume (15%), Emotion (15%), Blocking (10%), Artifacts (10%), Camera (5%).
- **Human-in-the-Loop Verdict & Corpus Logger:** Ghi nhận trực tiếp nhãn Đạt/Hỏng (`verdict: pass/fail`) kèm lý do vào file JSONL để làm ground-truth học máy cho hệ thống selector sau này.

#### 7. Skill `post-production-master` (Hậu kỳ & Hoàn thiện Phim)
- **VO-First Master Clock (từ `vox-explainer`):** Lấy timeline audio/thoại (`vo_durations.json`) làm chuẩn thời gian đồng bộ cho toàn bộ visual clips.
- **5-Bus Audio Stems:** Phân tách 5 luồng âm thanh chuyên nghiệp: Dialogue, Voice-Over, Sound FX, Ambience (không gian), Music (nhạc nền) + Sidechain Ducking tự động.
- **Automated Concat & Mastering (FFmpeg/Remotion):** Chuẩn hóa resolution/FPS, áp dụng quy tắc cắt nối (Hard-cut mặc định, 30ms audio fade, Subtitle burn-in chuẩn ASS).

---

## PHẦN 2: THIẾT KẾ MỞ CHO ĐA DẠNG THỂ LOẠI PHIM (MULTI-GENRE SPEC)

Theo tài liệu mới `updateFilmOS_Reference_System_Spec_v1.0.docx`, FilmOS được thiết kế mở để hỗ trợ linh hoạt 5 dạng phim chính:

| Thể loại Phim | Đặc điểm Nhịp (Cadence) | Trọng tâm Reference | Chiến lược Model & Compiler |
|---|---|---|---|
| **1. Phim Ngắn / Mini-Drama / Xuyên Không / Cổ Trang** | 60–90s/tập, 12–18 shots. Cao trào nhanh, kịch tính, cliffhanger cuối tập. | **Character Identity (4-panel) + Costume v1/v2 + Location cung điện/phòng + Continuity frame.** | Ưu tiên Seedance/Kling cho multi-character dialogue; Veo cho hero action. Khóa chặt diện mạo và trang phục. |
| **2. Short-form / TikTok / Reels / Ads** | 15–30s, 4–6 shots. Công thức: Hook (0-3s) → Build → Payoff → CTA. | **Visual Theme + Style/Lighting + Product Hero Prop + Shot Composition.** | Ưu tiên Veo (chất lượng điện ảnh, camera movement mạnh). Tối ưu 1 single-pass prompt cho chuỗi ≤15s. |
| **3. Phim Điện ảnh Nghệ thuật / Sci-Fi / Drama** | 3–5 phút, nhiều phân đoạn (Sequences). Tiết tấu chậm, sâu sắc, giàu hình ảnh biểu tượng. | **Director Lens (Villeneuve/Nolan) + Location Master Wide + Lighting Reference + Continuity State Graph.** | Multi-model routing: Flux sinh Master Plate → Veo/Seedance tạo Motion → Upscale 4K. |
| **4. Explainer / Voice-Over First / Documentary** | 60–120s, chia theo 5–8 ý giải thích (Beats). Visual minh họa cho lời đọc. | **Style Anchor Frame + Composition Collage + Motion Grammar (Do/Don't).** | VO-first pipeline: Thu âm TTS trước (`vo_durations.json`) → Sinh visual fit đúng số giây của từng câu nói. |
| **5. Music Video (MV) / Visual Rhythm** | Theo trường đoạn bài hát (Intro → Verse → Chorus → Bridge → Outro). | **Color Palette + Dynamic Pose/Dance Reference + Audio-visual Beat Sync.** | Match cut theo BPM âm thanh, hiệu ứng ánh sáng đồng bộ, loop seamless. |

---

## PHẦN 3: SƠ ĐỒ KIẾN TRÚC TỔNG QUAN HỆ THỐNG FILMOS (MERMAID DIAGRAM)

```mermaid
flowchart TB
    subgraph S1["1. INTAKE & CREATIVE CONTROL PLANE (Claude & User)"]
        A1["User Natural Language / Script / Novel / PDF"] --> A2["Project Ingestion & Scope Parser"]
        A2 --> A3["Script Judges (5 Axes QA)"]
        A3 --> A4["Story Bible & Series Canon (Character, World, Lore)"]
        A4 --> A5["Film DSL / Shot Manifest Graph (Scene -> Beat -> Shot)"]
    end

    subgraph S2["2. REFERENCE REGISTRY & SELECTION ENGINE"]
        B1["Asset Ingest / Vision Auto-Classifier"] --> B2["Reference Registry (Identity, Costume, Location, Prop)"]
        A5 --> B3["Reference Candidate Query"]
        B2 --> B3
        B3 --> B4["Filter & Multi-Factor Ranker (Role, Canon, Quality, Continuity)"]
        B4 --> B5["Reference Bundle (Intermediate Representation)"]
    end

    subgraph S3["3. PROMPT COMPILER & PROVIDER ROUTING"]
        B5 --> C1["Prompt Compiler (Applies Director Lens & Constraints)"]
        A5 --> C1
        C1 --> C2["Provider Capability Matrix (Veo / Seedance / Kling / ComfyUI)"]
        C2 --> C3{"Smart Router"}
        C3 -->|Slot-limited / Camera| C4["Veo / Google Flow Adapter (1st Frame + Prompt)"]
        C3 -->|Multi-ref / Dialogue| C5["Seedance Adapter (Subject Elements + BG)"]
        C3 -->|Subject-lock / Complex| C6["Kling O1 Adapter (Element IDs + Keyframes)"]
        C3 -->|Storyboard / Master Plate| C7["Flux / SDXL ComfyUI Adapter"]
    end

    subgraph S4["4. EXECUTION LAYER & ACCOUNT POOL"]
        D1["Studio Server Job Queue (SQLite WAL, Atomic Lease, Cooldown)"]
        C4 & C5 & C6 & C7 --> D1
        D1 --> D2["Account Pool Dispatcher (N Chrome Profiles / API Keys)"]
        D2 --> D3["Trusted Input Executor (chrome.debugger CDP)"]
        D2 --> D4["Official API Workers"]
        D3 & D4 --> D5["Raw Video Take Ingest"]
    end

    subgraph S5["5. VISION QC, CONTINUITY & LEARNING LOOP"]
        D5 --> E1["Prompt Alignment Check (6-Step Unbiased Vision QA)"]
        E1 --> E2["Multi-Weight QC Scorer (Face, Costume, Motion, Artifacts)"]
        E2 --> E3{"QC Evaluation"}
        E3 -->|PASS| E4["Approved Take -> Extract End-Frame for Continuity"]
        E4 --> E5["Update Observed Continuity State Graph"]
        E3 -->|FAIL| E6["Selective Retake Strategy (Prompt tweak / Ref switch)"]
        E6 --> D1
        E3 --> E7["Corpus Logger (JSONL: Prompt + Refs + Take + Verdict)"]
        E7 --> B4
    end

    subgraph S6["6. POST-PRODUCTION, AUDIO & MASTERING"]
        E4 --> F1["VO-First Audio Clock (TTS / Voice Clone Sync)"]
        F1 --> F2["5-Bus Audio Mixer (VO + Dialogue + SFX + Ambient + Music)"]
        F2 --> F3["FFmpeg / Remotion Assembly (Hard-cuts, Seam smoothing, Color match)"]
        F3 --> F4["Subtitle Engine (ASS Multi-language Burn-in)"]
        F4 --> F5["Final Master Export & Delivery Package (4K MP4 + Stems + Manifest)"]
    end

    classDef creative fill:#2b1b54,stroke:#7c3aed,stroke-width:2px,color:#fff;
    classDef reference fill:#1e3a5f,stroke:#2563eb,stroke-width:2px,color:#fff;
    classDef compiler fill:#064e3b,stroke:#059669,stroke-width:2px,color:#fff;
    classDef executor fill:#78350f,stroke:#d97706,stroke-width:2px,color:#fff;
    classDef qc fill:#831843,stroke:#db2777,stroke-width:2px,color:#fff;
    classDef post fill:#134e4a,stroke:#0d9488,stroke-width:2px,color:#fff;

    class S1 creative;
    class S2 reference;
    class S3 compiler;
    class S4 executor;
    class S5 qc;
    class S6 post;
```

---

## PHẦN 4: HƯỚNG DẪN CHI TIẾT TỪNG BƯỚC KHỞI CHẠY DỰ ÁN (END-TO-END EXECUTION GUIDE)

Quy trình vận hành chuẩn từ lúc nhận ý tưởng đến khi xuất file phim hoàn chỉnh gồm 8 bước tuần tự:

```
┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐
│ BƯỚC 1  │──▶│ BƯỚC 2  │──▶│ BƯỚC 3  │──▶│ BƯỚC 4  │──▶│ BƯỚC 5  │──▶│ BƯỚC 6  │──▶│ BƯỚC 7  │──▶│ BƯỚC 8  │
│ Intake  │   │ Asset   │   │ Shot    │   │ Compile │   │ Render  │   │ QC &    │   │ Audio & │   │ Master  │
│ & Script│   │ Registry│   │ Manifest│   │ & Route │   │ Batch   │   │ Retake  │   │ Post    │   │ Package │
└─────────┘   └─────────┘   └─────────┘   └─────────┘   └─────────┘   └─────────┘   └─────────┘   └─────────┘
```

### Bước 1: Tiếp nhận yêu cầu & Xây dựng Kịch bản (Intake & Screenplay)
1. **Thu thập Intent:** Người dùng cung cấp tóm tắt cốt truyện, thể loại (Mini-drama, TikTok ad, Sci-fi short...), số lượng tập/cảnh mong muốn.
2. **Kích hoạt Script Judges:** 5 thẩm phán AI phân tích và tinh chỉnh lời thoại, nhịp cắt, tính điện ảnh.
3. **Tạo Series Canon & Story Bible:** Khóa danh sách nhân vật (tính cách, đặc điểm bất biến), bối cảnh chính, quy tắc `Never:` của phim.

### Bước 2: Khởi tạo Reference Registry & Chuẩn hóa Asset
1. **Import & Auto-Classify:** Đưa ảnh nhân vật, trang phục, bối cảnh vào `references/`. Vision AI tự phân loại vai trò (`character_identity`, `costume`, `location`...).
2. **Tạo Character 4-Panel Sheets:** Với mỗi nhân vật chính, sinh hoặc chọn 4 góc mặt (Front, 3/4 Left, 3/4 Right, Profile) để đảm bảo độ nhận diện 99%.
3. **Phê duyệt Canon Assets:** Đánh dấu `status: approved` cho các tài sản chính thức.

### Bước 3: Soạn thảo Shot Manifest & Khóa Continuity Graph
1. **Tạo Shot Manifest JSON (Contract trung tâm):** Mô tả chi tiết từng shot:
   - `camera`: góc quay, tiêu cự lens (50mm/35mm), chuyển động máy.
   - `blocking`: vị trí nhân vật, hướng nhìn, hành động từ start -> action -> end.
   - `visual`: ánh sáng (Key/Fill), tông màu, phong cách đạo diễn.
   - `continuity`: những yếu tố bắt buộc giữ nguyên từ cảnh trước (`must_preserve`).

### Bước 4: Biên dịch Prompt & Lựa chọn Reference (Compile & Route)
1. **Chạy Reference Selector:** Tự động truy vấn và xếp hạng bộ ảnh tham chiếu phù hợp nhất cho shot (theo trọng số và giới hạn của model đích).
2. **Biên dịch theo Provider Compiler:**
   - *Target Veo:* Format prompt camera-first, gắn First Frame từ shot trước + 2 reference tối ưu.
   - *Target Seedance:* Gán nhãn `Subject A`, `Subject B`, `Location`, `Storyboard`.
   - *Target Kling:* Gán `@Element1`, `@Element2` và compose prompt.

### Bước 5: Đưa vào Hàng đợi & Thực thi Sinh Video (Execute Generation)
1. **Phát lệnh qua Studio Server:** Đẩy job vào SQLite queue kèm cơ chế khóa `lease_id` chống xung đột.
2. **Điều phối theo Tài khoản:**
   - Với Google Flow: Extension v1.3/v2 gắn qua Chrome Debugger (`chrome.debugger`) gõ trusted input và bấm tạo.
   - Với API chính thức: Bắn payload trực tiếp và nhận callback/polling.
3. **Giám sát thời gian thực:** Cập nhật trạng thái từng shot (`queued` → `submitting` → `rendering` → `done`).

### Bước 6: Kiểm định Thị giác & Xử lý Cảnh Lỗi (Vision QC & Retake)
1. **Chạy Prompt Alignment Check:** VLM phân tích clip sinh ra:
   - Có đúng nhân vật (Face Identity)?
   - Đúng trang phục và màu sắc?
   - Động tác và góc máy có mượt, không bị dị tật/morphing?
2. **Đánh giá Đạt/Hỏng:**
   - *Nếu PASS:* Trích xuất Last Frame làm `REF_CONTINUITY` cho shot tiếp theo. Ghi log `PASS` vào Corpus.
   - *Nếu FAIL:* Kích hoạt Retake có mục tiêu (sửa prompt hoặc đổi reference), không render lại mù quáng.

### Bước 7: Hậu kỳ Âm thanh & Lồng tiếng (Audio & Voice-Over)
1. **Tạo Voice Track:** Sinh giọng đọc/lồng tiếng theo `vo_durations.json` (giữ nguyên chất giọng cho từng nhân vật).
2. **Phối âm 5 Luồng:** Ghép lời thoại + Voice-Over + Fx tiếng động + Không gian (Ambience) + Nhạc nền (Music) với sidechain tự động giảm nhạc khi có tiếng nói.

### Bước 8: Dựng phim, Đóng gói & Xuất bản (Mastering & Delivery)
1. **Automated Concat:** FFmpeg ghép nối các shot đã PASS theo thứ tự timeline; xử lý chuyển cảnh (Hard-cut hoặc smooth seam).
2. **Gắn Phụ đề (Subtitles):** Burn-in phụ đề chuẩn ASS/SRT tự canh chỉnh thời gian.
3. **Xuất Delivery Package:** Tạo file Master 4K MP4 + Stems âm thanh rời + Báo cáo Provenance (lịch sử prompt, model, chi phí từng shot).
