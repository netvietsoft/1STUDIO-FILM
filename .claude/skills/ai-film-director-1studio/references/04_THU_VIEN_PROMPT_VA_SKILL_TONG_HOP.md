# 04 — THƯ VIỆN PROMPT MẪU & SKILL THỰC CHIẾN (COPY-DÙNG-NGAY)

> **Tuyển tập 18 bộ Prompt & Skeleton tinh hoa nhất** được chắt lọc trực tiếp từ **17 video Facebook**, **18 video Masterclass YouTube (8 kênh)** và **3 Repo GitHub (`smixs/visual-skills`, `62656456/ai-film-skills`, `realaman90/ai-film-skills`)**.
> Mọi mẫu đều giữ nguyên cú pháp, cấu trúc khóa nhân vật/ánh sáng/âm thanh và bộ chống lỗi AI đã được kiểm chứng.

---

## PHẦN A — PROMPT THIẾT KẾ NHÂN VẬT, BỐI CẢNH & STORYBOARD (ẢNH TĨNH)

### Mẫu 1 — Character Sheet 3 Khung "Thân Không Đầu" (`Headless-Front`, Chuẩn 2026 của 4 kênh YouTube)
*Dùng cho: GPT Image 2.5/2.6 Sunburst (`4K`, `16:9`, `High/Max`) hoặc Seedream 5.5 (`2K`, `16:9`).*
```text
Create a 3-panel character reference sheet on a flat, shadowless plain neutral gray background (#808080), arranged left to right in a single 16:9 horizontal frame:
[VIEW 1 — FULL BODY, FRONT, HEADLESS]: Full-body front-facing view of the character's outfit and body proportions from neck collar down to shoes, strictly NO HEAD so the outfit silhouette and fabric folds are clear, standing neutrally with arms slightly relaxed.
[VIEW 2 — FULL BODY, REAR]: Full-body back view of the exact same character and outfit from head to shoes, same height and baseline, showing back hairstyle and back garment seams/props.
[VIEW 3 — FRONT CLOSE-UP]: Tight head-and-shoulders close-up, straight-on eye level, locking exact facial geometry, age, skin pores, [1 CHECKABLE LANDMARK: e.g., tiny scar above left eyebrow / small mole below left jaw], hairstyle, and eye color.
Lighting: completely flat, even, shadowless studio lighting.
Constraints: Nothing about the wardrobe or identity changes between panels. No text, no labels, no watermarks, no extra characters.
```

### Mẫu 2 — Chuyển Ảnh Nhân Vật Thành Line-Art 2D → Đồng Nhất Phong Cách Nhiều Nhân Vật (`Nano Banana 2`, FB #06)
```text
[BƯỚC 1 — TẠO BẢN LINE-ART 2D TỪ NHÂN VẬT 2/3]
将参考图转成2D线稿图，不要有任何文字。
(Convert the reference image into a clean 2D black-and-white line-art drawing with zero text, zero shading, and exact facial/hair/outfit line fidelity.)

[BƯỚC 2 — CHUYỂN PHONG CÁCH ĐỒNG NHẤT THEO NHÂN VẬT 1]
参考图1的画质效果与渲染风格，对图2进行风格转换，不要改变图2角色的面容和发型，不要改变服装样式，不要随便添加任何多余的饰品。[Ghi rõ màu sắc: e.g. 衣服是白色的，瞳孔是蓝色的。]
(Reference the rendering style, lighting, and material quality of Image 1 to repaint Image 2 [the 2D line-art]. Do NOT change Character 2's facial features, hairstyle, or outfit design; do NOT add any extra accessories. [Specify exact outfit & eye colors.])
```

### Mẫu 3 — Character Bible 1 Trang Chuẩn Hoạt Hình 3D (`KODA`, FB #13)
```text
Create a clean 1-page 3D animated character design bible on a plain white background:
- Top-left: short character spec text (NAME, TYPE, PERSONALITY, BUILD, STYLE).
- Top-center: 7 circular color palette swatches with exact labels.
- Middle row: 4 aligned full-body views (Front, Side 90°, 3/4 Hero Pose, Rear) + 3 head views on right (Front, Side, 3/4).
- Bottom-left: 6 distinct facial expressions in a row (HAPPY, DETERMINED, CONFUSED, PROUD, PANICKED, DAZED).
- Bottom-right: 3 signature dynamic action poses.
Maintain 100% consistent proportions, fur/skin materials, and lighting across every drawing.
```

### Mẫu 4 — Sửa Tượng 3D Đất Sét → Map Chất Liệu Thật (`Seedream 5.5` / `Higgsfield`, YT #13)
```text
Keep the exact 3D silhouette, pose, and camera framing of @Image1 (clay sculpt).
Apply the translucent bumpy organic skin texture from @Image2 strictly onto the exposed flesh/body surfaces.
Apply the brushed stainless-steel metallic texture with fine scratches from @Image3 strictly onto the armor plates.
Do NOT blend metal into skin. Natural directional daylight, realistic contact shadows, zero plastic sheen.
```

### Mẫu 5 — De-Slop Chân Dung Đời Thực Không Giả AI (`GPT Image 2.5 Flare/Sunburst`, `quality: medium`, `smixs`)
```text
Scene: narrow rain-damp convenience store aisle at 11:30pm, cool overhead fluorescent tubes humming, cluttered snack shelves softly out of focus in background.
Subject: a 34-year-old Vietnamese man in a slightly faded navy cotton jacket, medium close-up, looking down at a receipt in his hand, jaw set, shoulders slightly hunched.
Important Details: a real candid phone photo, auto HDR off, smeared shadow noise, natural falloff, low micro-contrast, no added sharpening. Located imperfections: visible skin pores along nose and cheeks, slight redness at nostrils, two stray hairs lifting at crown, creased jacket elbows, faint fluorescent glare on forehead.
Use Case: documentary-style candid photograph, looks like a real unretouched photo.
Constraints:
EYES: natural narrow proportion, relaxed eyelids, zero enlargement.
SKIN: unretouched natural skin with pores and uneven tone, zero glow or luminous smoothing.
MEDIUM: genuine candid camera capture, no HDR, no studio gloss, no bokeh beauty filter, no text or watermarks.
```

### Mẫu 6 — Bảng Storyboard Lưới Gắn Thời Lượng Chuẩn Nối Sang Video (`smixs` & `@yourivanhofwegen`)
```text
Create a [3x3 (<=9s) / 3x4 (9-12s) / 4x4 (>12s)] seamless film storyboard sheet composed of 16:9 frames arranged left-to-right, top-to-bottom, separated only by thin dark hairlines (no white borders or gaps).
Inside each panel, place a tiny dark semi-transparent tab with crisp white text: top-left = panel number (01..N), top-right = duration (e.g. 1s, 2s).
Lock exact character appearance from @Image1 and empty room architecture from @Image2 across ALL panels.
Panel Variety Mandate: No two panels may share the same shot size or camera angle — vary framing, height, and foreground/background depth on every cut:
- Panel 01 (2s): [Wide establishing...]
- Panel 02 (1s): [Low-angle medium...]
...
Leave any unused trailing cells solid plain black.
```

### Mẫu 7 — Vision Decomposer 6 Đoạn (Reverse-Engineer Ảnh Bất Kỳ Thành Prompt, `smixs`)
```text
Analyze the attached image strictly without inventing unseen details. Output ONLY:
1) 4-line Analysis Log: Subject & Blocking | Environment & Depth | Lighting & Contrast | Tech & Optics.
2) One English prompt code block using the exact 6-segment comma-separated formula (no intro sentence):
[Shot type, optics and angle], [Subject, mise-en-scène / blocking, visual weight, clothing and action], [Multi-plane environment (FG / MG / BG), overlapping and geometry], [Lighting scheme, optical contrast, gobos and reflexes], [Color palette, temperature contrast and aerial perspective], [Color grading, diffusion filters, film stock, textural artifacts]
```

---

## PHẦN B — PROMPT KỊCH BẢN, BLOCKING & ĐẠO DIỄN

### Mẫu 8 — Khung Đạo Diễn Phim Ngắn 5 Phút Chia Block 15s + Guardrail Chống Vỡ (`SciCloud AGI`, FB #12)
```text
Bạn là đạo diễn, biên kịch và bậc thầy vận hành máy quay. Viết kịch bản phân cảnh phim ngắn 5 phút (chia chính xác 20 block × 15 giây: 0:00–0:15 ... 4:45–5:00) theo đường cong cảm xúc:
0:00–0:30 Hook mạnh cắt nhanh | 0:30–1:15 Hồi hộp đẩy máy chậm | 1:15–1:30 Ấm áp ổn định | 1:30–2:15 Biến cố bùng nổ | 2:15–3:00 Áp bức nhịp tim | 3:00–3:45 Rượt đuổi dừng đột ngột | 3:45–4:15 Long-take đau thương | 4:15–4:45 Thức tỉnh | 4:45–5:00 Lùi máy chậm để lại khoảng trống.
Mỗi block ghi rõ: [Thời gian | Cỡ cảnh & góc máy | Hành động vật lý + vi biểu cảm | Lời thoại đúng số giây | Âm thanh môi trường].
Global Negative Guardrail: Cấm biến mặt đột ngột, đổi tuổi/tóc/trang phục, biến mất đạo cụ, xuyên mô hình, ngón tay biến dạng, nhân vật lơ lửng, nhảy trục 180°, xuất hiện đồ vật sai thời đại, tự sinh phụ đề lỗi chữ hoặc watermark.
```

### Mẫu 9 — Chuyển Playblast Blender 3D Thành Prompt Seedance 2.5 Từng Giây (`@higgsfieldai` #02)
```text
Write a 30-second Seedance 2.5 prompt based on the attached 3D Blender blocking video (@Video1) and the attached character/location references (@Image1..N).
Read @Video1 carefully and write the prompt second by second to match every exact camera movement, speed ramp, and hard cut in the clip.
Rule: @Video1 strictly controls camera timing, framing, and spatial blocking; @Image1..N strictly control character appearance, textures, and lighting.
[Optional for fluid cuts: On the black blank cut at Xs–Ys, generate realistic high-speed liquid splash dynamics bridging cleanly into the next shot.]
End with: Pure video, no subtitles, no background music.
```

### Mẫu 10 — Khóa Vị Trí Đứng Nhiều Nhân Vật Bằng Ảnh Phác Thảo 2D Góc 45° (`Seedance`, FB #04)
```text
@Image1 is the 2D 45-degree full-body sketch blocking map locking exact seating/standing positions.
@Image2 is the empty room environment (preserve exact lighting, furniture, and perspective).
@Image3..N define each character's exact face, hair, and outfit.
Spatial Blocking Lock: Center head of table = [Character A]; Left side near window = [Character B] and [Character C]; Right side = [Character D] and [Character E].
Camera & Action: [Specify exact shot angle — wide / OTS on B / close-up on A — so 3–5 angles can be rendered IN PARALLEL with zero seat swaps].
Prohibit seat swapping, prohibit rigid cutting, prohibit objects appearing out of thin air. Retaining real fine pores and skin texture. Pure video, no subtitles, no background music.
```

---

## PHẦN C — PROMPT CHUYÊN BIỆT CHO TỪNG MODEL GEN VIDEO

### Mẫu 11 — Seedance 2.5: Video Tài Sản Nhân Vật 15s "Thẻ Thử Vai" (360° + Diễn Xuất + Giọng, FB #10 & YT #08)
```text
[Generation Goal] Generate a 15-second 3:4 1080p character self-tape audition card based on @Image1 (character appearance) and @Audio1 (voice timbre reference).
[0-7s] Neutral studio plain gray backdrop, soft even lighting. Full-body 360-degree slow turntable rotation of @Image1 preserving exact silhouette, back details, and fabric drape. <quiet studio room tone>
[7-15s] Smooth cut to tight head-and-shoulders close-up, 85mm lens. Character pauses half a beat, eyes soften with a subtle micro-smile, and speaks directly off-axis:
English, natural soft delivery, @Image1 {"It's okay, sweetheart. We'll figure it out."}
Retaining real fine pores and skin texture. Pure video, no subtitles, no background music.
```

### Mẫu 12 — Seedance 2.5: Phim Ngắn 30s Multi-Shot Anti-Collapse (3 Module + 4 Ký Hiệu Âm Thanh, `smixs`)
```text
<One-line dramatic logline>

[Module 1 — Reference Layer]
Strictly keep @Image1's face, hairstyle, and wardrobe consistent. Keep @Image2's room geometry and lighting constant. Strictly lock blocking from @Image3.

[Module 2 — Global Settings & Anti-Collapse]
35mm film naturalism, motivated window key light from frame-left, cold blue-gray shadow falloff, retaining real fine pores and skin texture.
Prohibitions: Pure video, no subtitles, no background music, prohibit rigid cutting, prohibit objects appearing out of thin air, no identical clones, no extra fingers.

[Module 3 — Timestamped Storyboard]
[0-5s] [Establish] Wide 24mm locked frame... <rain tapping glass>
[5-12s] [Pressure] Medium 50mm slow push-in... Character A's jaw tightens, knuckles whiten on chair arm. Emotion analysis: concealing panic so B won't notice. Vietnamese, Northern accent, low restrained voice, Character A {"Anh đã nói là đừng mở hộp đó rồi."}
[12-20s] [Crack] ...
[20-30s] [Impact & Final Image] ... End state: [explicit visible final frame].
```

### Mẫu 13 — Kling 3.0 / Omni: Multi-Shot 12s Đối Thoại Chuẩn Giao Thức P1–P4 (`smixs`)
```text
[Character A: Investigator — late 30s, navy raincoat, tired eyes, 3-day stubble]
[Character B: Witness — early 20s, oversized charcoal hoodie, red eyes, gripping paper cup]

Master intent: 12-second tense interrogation at 2am under flickering overhead fluorescent light.

Shot 1 (0-3s). Two-shot, eye level, 35mm static locked frame. Character A sits across from Character B.
Shot 2 (3-6s). OTS over Character A. Character B's fingers crush the paper cup rim.
Shot 3 (6-9s). Profile close-up on Character A. He slides a creased photograph across the metal table and says:
[Character A, raspy low voice]: "You were there."
Shot 4 (9-12s). Reverse close-up on Character B. She stares down at the photo without blinking.
After a beat, [Character B, fragile trembling voice]: "I didn't see anything."

Lighting: Cold overhead fluorescent tube with subtle flicker, hard under-eye shadows.
Audio: Fluorescent buzz, distant corridor hum.

[Negative Field — NO "no" words!]: blurry, distorted hands, extra fingers, melted face, watermark, subtitles, jitter, dialogue overlap.
```

### Mẫu 14 — Veo 3.1: Prose + Dialogue Colon Syntax / First-Last Frame (`smixs` & `@roboverse987`)
```text
[PROSE 8s DIALOGUE]
50mm medium close-up, slow deliberate push-in. A 42-year-old watchmaker in a grease-stained canvas apron pauses mid-turn of a brass gear under a single warm tungsten desk lamp, rain streaking the dark shop window behind him. He lowers his loupe, exhales slowly, and says in a quiet weary voice: "You're ten years too late."
Audio: soft ticking of twenty wall clocks, muffled rain outside.
SFX: sharp metallic click as the brass gear drops onto the wood bench.
No background music. No subtitles. Duration: 8 seconds.

[FIRST-LAST FRAME TIME TRANSITION — Veo 3.1 8s]
Maintain the exact bookshop aisle, locked-off camera, and shelf geometry between the first frame and last frame. Over 8 seconds, daylight fades smoothly into blue dusk as the shopkeeper steps down from the ladder, switches off the shelf lamps one by one, and pauses at the front door with his hand on the main switch. Native ambient room acoustics only, no music, no dialogue.
```

### Mẫu 15 — FLUX 3 Video: Multi-Shot `HARD CUT` + Khóa Giọng (`realaman90`)
```text
SHOT 1 (0-4s): 35mm medium shot, overcast daylight through studio window...
HARD CUT
SHOT 2 (4-8s): 85mm close-up...
HARD CUT
SHOT 3 (8-12s): ...

VOICE: Adult female, warm contralto (170-210 Hz), natural 2.6 words/second conversational pace, dry close-mic room acoustics, zero studio reverb, zero vocal fry.
No on-screen text, no subtitles, no background music.
```

### Mẫu 16 — LTX 2.5 / 2.3 Image-to-Video Sạch (Tránh 100% Từ Khóa Gây Rác, `realaman90`)
```text
Camera holds steady for a moment, then glides smoothly forward 10% (use --camera-motion static or dolly_in, EVEN duration 6/8/10s at 1080p/24fps).
Warm afternoon sunlight shifts gradually across the character's shoulder as she blinks naturally and turns her gaze toward the window.
[CẤM TUYỆT ĐỐI viết các từ: "dust", "particles", "motes", "drop swelling", "reflections" — gây kim tuyến/nhân đôi người trên LTX!]
```

### Mẫu 17 — Fish Audio Drama 3: Kịch Bản Thoại Đa Nhân Vật Có Chỉ Đạo Cảm Xúc (`@levelupwithblessing` #14)
```text
[Trong Fish Audio -> Audiobook -> Blank Project -> Model: Drama 3]
- Speaker 1 (Voice ID: Sarah): Wait, you're telling me you've been seeing her behind my back?
- Speaker 2 (Voice ID: Alex): [nervous, speaking cautiously] Please, can you just let me explain?
- Speaker 3 (Voice ID: Laura): [confidently and sarcastically] There's really nothing left to explain. [little laugh] He already made his decision.
- Speaker 1 (Voice ID: Sarah): [voice trembling, struggling to hold back tears] I never thought you would betray me. [pause] [angrily, raising her voice] Get out of my house, both of you!
```

### Mẫu 18 — Code Motion Graphics 60fps 2 Pha (`Claude Fable 5.2 / Opus 5.5 + HyperFrames/Remotion`, FB #05 & YT #17)
```text
[PHASE 1 — STATIC SVG STYLEFRAMES FIRST (0 ANIMATION COST)]
Using our attached Brand Kit (logo, hex colors, and 2 reference motion videos in /refs/), build 5 static 4K SVG styleframes for a 20-second 16:9 launch video. Populate hero visuals with our approved Soul 2.0 / Higgsfield assets. Do NOT animate yet — output the 5 numbered frames so I can approve typography, hierarchy, and visual balance first.

[PHASE 2 — ANIMATE APPROVED FRAMES]
Now animate the 5 approved SVG styleframes into a 20s 16:9 MP4 (1080p/4K, 60fps):
1. Use match-cut inertia so the key element of Frame N smoothly becomes the starting point of Frame N+1.
2. Any callout text MUST wait until the primary object motion settles before appearing.
3. Render a fast low-res preview first and inspect frames; wait for my real-time playback notes before final 4K render.
4. Keep ALL text editable in the code layer (never bake titles into AI video clips).
```

---

## PHẦN D — PROMPT, SKELETON & CONFIG TỪ 21 REPO HỆ SINH THAI (LOCAL + WEB FLOW 2026)

### Mẫu 19 — Wan 2.2 T2V & I2V Chuẩn `system_prompt.py` (`Wan-Video/Wan2.2`)
```text
[T2V — 60–200 từ: Đưa Style lên đầu, tối đa 4 thông số ánh sáng/cỡ cảnh, cấm văn hoa trừu tượng]
[STYLE, e.g., 35mm live-action film / Cel-shaded 2D anime]. Soft overcast morning side-light, warm muted palette, medium shot. [Mô tả chủ thể + chuỗi hành động vật lý liên tục]. Camera tracks steadily to the right keeping the subject centered as wind pulls at the coat hem.

[I2V — ≤ 100 từ: XÓA SẠCH mọi mô tả tĩnh đã có trong ảnh đầu, CHỈ viết chuyển động & camera]
The woman slowly raises her chin, blinks once, and exhales a thin plume of breath in the cold air while her fingers tighten around the porcelain cup. Camera performs a slow, steady 10% dolly-in toward her eyes.
```

### Mẫu 20 — Multi-Shot Segment Khóa `[Trạng thái vào/ra]` & Asset 4:3 (`waoowaoo` Clean-Room)
```text
[ASSET CHARACTER — Tỷ lệ 4:3, nền trắng tuyệt đối, không hành động/cảm xúc]
4:3 split character sheet on pure white background: left half shows straight-on head-and-shoulders close-up locking exact skin tone, eye color, hairstyle, and facial structure; right half shows full-body standing front view from head to shoes with zero occlusion. Neutral expression, flat shadowless light.

[MULTI-SHOT SEGMENT 15s–30s — Khóa liên tục giữa Segment N và Segment N+1]
[ENTRY_STATE]: Must match Segment N-1 EXIT_STATE exactly (character standing left of doorframe, wet umbrella held in right hand, warm hall light from camera-left).
[00:00-00:04] Shot 1 (Medium Wide): @Image1 steps across the threshold, shakes water off the umbrella tip twice, looks down at the muddy tile.
[00:04-00:09] Shot 2 (Over-the-shoulder Close-Up): Camera cuts behind @Image1's right shoulder; fingers pull a folded receipt from the coat pocket, thumb smoothing the damp crease.
[00:09-00:14] Shot 3 (Tight Face Close-Up): Jaw tightens, pupils shift left toward the closed study door. Voice (@Audio1): "{Exact dialogue}"
[EXIT_STATE]: Character frozen at threshold holding open receipt in left hand, gaze locked on study door (carry directly into Segment N+1 ENTRY_STATE).
Constraints: Physical verbs only. No dissolves, no looking into lens, no generated subtitles, no background music.
```

### Mẫu 21 — ViMax Camera Tree & Tách `static_features` / `dynamic_features` (`HKUDS/ViMax`, MIT)
```text
You are the Cinematography Consistency Planner for a multi-shot AI film scene.
1. For every character, strictly separate:
   - static_features (immutable face geometry, age, gender, skin tone, build, permanent landmark)
   - dynamic_features (scene-specific wardrobe, hair state, held prop, grime/injury)
2. Group all shots sharing a camera setup into Camera nodes and build an acyclic Camera Tree rooted at CAMERA_0 (the widest establishing shot).
3. For each child Camera node, specify:
   - parent_camera_id: which already-rendered shot anchors the background geometry
   - missing_info: exact objects/background areas newly revealed by the tighter/reverse angle
   - selected_refs (max 8): exact filenames of character 3-views + parent camera frame
4. In every shot's motion_desc, replace character names with concrete visible traits so video models never lose subject identity.
```

### Mẫu 22 — Toonflow 4-Stress-Test Nhân Vật & Prompt Version Header (`HBAI-Ltd/Toonflow-app`, MIT)
```text
[4-STRESS-TEST TRƯỚC KHI DUYỆT CHARACTER ASSET]
Run 4 mandatory stress tests using the approved character sheet (Identity > Space & Action > Optics & Light > Style; NEVER overwrite face region during edits; do NOT repeat long facial descriptions that fight the reference image):
1. CRYING (tears welling, brows knitted, mouth quivering — verify identity holds)
2. LAUGHING (wide open genuine laugh, crinkled eyes — verify teeth & cheekbones hold)
3. SPEAKING (mid-syllable lip articulation, head turned 30° — verify jaw & age hold)
4. ON PHONE (hand holding phone against ear/cheek — verify hand occlusion doesn't warp face)

[PROMPT VERSION HEADER — KỶ LUẬT CHỈ SỬA 1 DÒNG/LẦN]
# Shot_ID: EP01_SC02_SH04 | Model: Seedance 2.5 | Version: v1.2
# Failure_Log: v1.1 drifted jacket zipper color & swung camera too fast at 00:04
# Patch_Diff (1 line only): Changed "rapid whip pan" -> "steady 1.5s pan holding on jacket lapel"
# Locked_Prompt: ...
```

### Mẫu 23 — `ostris/ai-toolkit`: Config Train Character LoRA Wan 2.2 A14B MoE trên 1 Card 24GB (`num_frames: 1` + DOP)
```yaml
# Chạy qua Web UI :8675 (ostris/ai-toolkit, MIT) — Chuẩn 15–30 ảnh tĩnh, khóa mặt & trang phục 100%
# Tham chiếu thực tế: config/examples/train_lora_wan22_14b_24gb.yaml
job: extension
config:
  name: "char_minh_wan22_lora_v1"
  process:
    - type: sd_trainer
      training_folder: "output"
      device: cuda:0
      trigger_word: "minh_char"
      network:
        type: "lora"
        linear: 16
        linear_alpha: 16
      datasets:
        - folder_path: "E:/1studio/datasets/char_minh_30imgs" # 100% ASCII path!
          caption_ext: "txt" # Auto-caption bằng Qwen3-VL tích hợp trong UI
          resolution: [512, 768]
          num_frames: 1 # Train trên ảnh tĩnh -> sinh cặp LoRA [HIGH + LOW] dùng cho video!
      train:
        batch_size: 1
        steps: 2000
        lr: 1e-4
        optimizer: "adamw8bit"
        gradient_checkpointing: true
        content_or_style: "content" # 'content' (t^3) cho nhân vật | 'style' (1-t^3) cho nét vẽ phim
        diff_output_preservation: true # BẮT BUỘC: DOP chống tràn mặt sang nhân vật phụ!
        diff_output_preservation_class: "young man"
        switch_boundary_every: 10 # Luân phiên unload High/Low Noise MoE trên 24GB VRAM
      model:
        name_or_path: "ai-toolkit/Wan2.2-T2V-A14B-Diffusers-bf16"
        arch: "wan22_14b"
        quantize: true
        qtype: "uint4|ostris/accuracy_recovery_adapters/wan22_14b_t2i_torchao_uint4.safetensors"
        low_vram: true
        cache_text_embeddings: true
```

### Mẫu 24 — `ComfyUI` Headless Sidecar (12/2026) + `ComfyKit` `$param` DSL (`Pixelle-Video`)
```powershell
# 1. Khởi chạy ComfyUI Headless Sidecar (tách tiến trình -> 100% an toàn thương mại khỏi GPL-3.0)
# Lưu ý: Bật --disable-partner-nodes để dùng BYOK trực tiếp, tận dụng DynamicVRAM + Async Offload
python main.py --listen 127.0.0.1 --port 8188 --enable-cors-header "*" --disable-partner-nodes --async-offload --fast-disk
```
```json
// 2. Gắn biến động DSL chuẩn ComfyKit (Pixelle-Video) ngay trong _meta.title của Workflow JSON ComfyUI
// -> Web Canvas 1STUDIO tự động sinh form/node input mà không cần hard-code ID node!
{
  "6": {
    "class_type": "CLIPTextEncode",
    "inputs": { "text": "placeholder prompt", "clip": ["38", 0] },
    "_meta": { "title": "$prompt.text! | Prompt chính" }
  },
  "50": {
    "class_type": "WanImageToVideo",
    "inputs": { "width": 832, "height": 480, "length": 81 },
    "_meta": { "title": "$width.width | $height.height | $frames.length" }
  }
}
```

### Mẫu 25 — Seedance 2.5 Striped Pill Camera Control 6 Khối Khóa Cứng (`sirioberati/gallery_v4.py`, MIT)
*Dùng kèm `@video1` = `pill.mp4` (`1280×534`, 24fps, `-an`, `<29s`, nền clay xám + chốt ghim sọc chéo + chấm trắng tầm mắt), `@image1` = chân dung mặt, `@image2` = ảnh mood ánh sáng/màu, `@audio1` = mẫu giọng (CHỈ gắn khi có thoại).*
```text
【Generation Goal】
Photorealistic live-action cinema following the exact camera path, lens feel, shot sizes, and hard-cut timing of @video1.

【Dialogue, exact words】
The film contains exactly these lines and no other words. Each line is spoken verbatim inside quotation marks, never paraphrased, shortened, reordered, or added to. Each line is lip-synced in a natural, breathing voice; anyone not speaking keeps their mouth closed.
- Shot 2 ({Name}, low and quiet): "{Exact spoken line}"
- Shots 1 and 3: nobody speaks.

【Reference Asset Roles】
@video1 is a coarse-blockout reference: a grey clay set in which the person is replaced by a tall rounded capsule with loud diagonal stripes, as tall as {he} is, standing exactly where {he} stands, with a round white dot on the side {he} faces, at eye height. Use it for the camera: positions, movements, lens feel, framing, shot size and their timing, and for where {name} stands, how large {he} is in the frame and which way {he} faces. The capsule carries no body or pose, so every pose, gesture and expression comes from this description. Never show a capsule: the capsule becomes {name}. Do not adopt its grey clay set or its stand-in shapes.
The set in @video1 is only a layout of crude placeholders: rebuild every wall, window, piece of furniture, vehicle and prop as a real, fully detailed object of the same size in the same place, with real materials, textures, wear and dirt. No cone, sphere, plain box or untextured surface appears in the final video.
The capsule's red and black stripes are only a label for where {name} is: no clothing, skin, prop or surface takes those colours or stripes, and no striped capsule appears at any moment.
@image1 is used only for {name}'s facial features; ignore background and lighting from @image1.
@image2 is used only for the mood of the place: colour palette, light quality, haze and film feel. Do not copy its architecture or layout.
@audio1 is {name}'s own voice, a real recording: {he} speaks the line with that timbre, pace and accent.

【Subjects and Relationships】
{Name}: [Tuổi, trang phục thật không dính màu sọc đỏ-đen, chất liệu vải, tóc, chi tiết da thật].

【Camera and Event Script】
The edit is fixed: every cut in @video1 is a hard cut at the exact same frame; no other cuts, no dissolves, no extra shots.
The capsule is {name}'s exact silhouette: where the frame edge cuts the capsule off, it cuts {name} off at the same place. Do not make the shot wider or looser than @video1.
[Mô tả từng Shot theo diễn xuất vật lý tự nhiên — CẤM dùng "very still/motionless/frozen", CẤM "tripod", CẤM ngoặc tròn "(...)", CẤM ghi timestamp trong phần diễn xuất, CẤM tả chân nếu khung hình chỉ thấy <45% thân người.]

【Maintain Consistency】
Every action is performed with natural, realistic human motion: real weight, balance, momentum, loose believable arms and shoulders. {Name} is a real human being; no mannequin, clay figure, capsule or doll appears anywhere.
Live-action photographic cinema shot on ARRI Alexa 35 with anamorphic lenses, natural film grain, soft diffusion and halation, shallow depth of field, motivated light and real atmospheric haze. There is no music of any kind.
```

### Mẫu 26 — Product Robot-Arm Dead-Stop (`sirioberati/PRD02`) & Khung 3-Đèn Quang Học (`poptechstudio`, MIT)
```text
[PATTERN 1 — PRODUCT ROBOT-ARM DEAD-STOP (QUẢNG CÁO SẢN PHẨM TỐC ĐỘ CAO)]
Three stops, each frame already completely still on the beat: no soft landing, no settle, no drift after a stop.
Move 1, from about 1.3 to 2.0 seconds: the camera crosses the studio in seven tenths of a second, a violent fast move on a descending curve, lens tightening from 24 mm to 50 mm as it goes, with strong directional motion blur streaking the softboxes and flags past. At 2.0 seconds it stops dead: an extreme close-up 40 centimetres from the product's outer edge, crisp macro detail, zero camera drift.

[PATTERN 2 — SCHEMA 3-ĐÈN + LUẬT QUANG HỌC (1,645 PRESETS — poptechstudio)]
Camera & Lens (kiểm chứng is_valid_combo): ARRI Alexa 35 | Cooke Anamorphic/i | 50mm | T2.0 | Slow Dolly-In (cấm Bolex 16mm + Anamorphic, cấm dolly_zoom ở 8/14mm, cấm whip_pan >50mm).
3-Point Lighting Spec:
- Key Light: 45° camera-left, soft diffused 8×8 frame, high intensity, 3200K warm tungsten.
- Fill Light: camera-right negative fill / 1:4 ratio, subtle bounce, 4500K neutral.
- Back / Rim Light: 150° behind subject high angle, crisp edge separation on hair & shoulders, 5600K cool daylight.
```
