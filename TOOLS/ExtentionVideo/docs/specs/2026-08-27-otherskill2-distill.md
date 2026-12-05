# P0 — Chưng cất 10 repo otherskill/2 cho AI STUDIO

Ngày: 2026-08-27 · Nguồn: agent đọc toàn bộ `otherskill/2/unpacked/` (10 repo) · Trạng thái: hoàn tất
Cách dùng file này: mục I là bảng phân bổ "cái gì vào phase nào"; mục II là TOP 10 + chi tiết. Khi làm phase nào, đọc lại các mục được gán cho phase đó.

## I. PHÂN BỔ VÀO CÁC PHASE

| Phase | Nhận gì từ chưng cất |
|---|---|
| **P1 Server** | #1 Draft gate + budget reservation + ledger + trần phiên; #9 bảng `lessons` (learning loop); schema `shots.csv` 21 cột (tách still_prompt/motion_prompt, cost/status per-row); bảng `klass` chuẩn hóa lỗi (pai-pro); job trả phí ghi ID xuống DB ngay khi submit, không auto-retry job tính tiền |
| **P2 CMS** | #3 Intended-vs-Actual keyframe + an toàn ghi (regen không overwrite, A/B → Adopt, `.history/` snapshot, mtime→409); cổng regen gõ tay số tiền; Task Center 3 nhóm (đang chạy / cần xử lý / vừa xong) + cảnh báo "đã trừ tiền mất liên lạc"; STATUS BLOCK state machine; 2 mức tỉ lệ timeline |
| **P3 Extension/executor** | #2 Prompt Alignment Check 6 bước (mô tả TRƯỚC khi đọc prompt → claim đánh số → verdict vào metadata) làm chuẩn report kết quả render; contact-sheet lấy frame tại điểm nối |
| **P4 Skill v3** | #4 script-judges (5 thẩm phán 1-trục, invariant/default/taste, ±20% độ dài, kiểm token số); #5 bộ lock CINEDANCE (occupancy/blocking/gaze, cấm từ yếu, density control, 19-câu self-QA); #6 nhánh explainer VO-first (beat budget, Vox arc, motion grammar); #7 kỷ luật nối clip (hard-cut mặc định, Why-serialize 4 câu hỏi); #8 reference budget + upload order + exclusion + collapse line; ACTING (eye life, states-not-transitions, two-truths); character pre-flight 4-panel sheet; story-soul `Never:` |
| **P5 Multi-model** | #10 model registry 3 tầng + `profile` (notSuitableFor/familyTier/pipelineRole, ngữ nghĩa 3 trạng thái); canonical schema + adapter (ai-video-skill); exclusivity rules + duration an toàn {4,5,6,8,10,12,15}; escalation 4 bước khi bị flag; adapter Dreamina 6 job kind + dry-run mặc định; kinh tế LTX-2 self-host (~1.9¢/clip, smoke pass rẻ) |
| **P6 Hậu kỳ** | VO-first `vo_durations.json` làm đồng hồ chủ; 5-bus audio stem + delivery contract (48k/24bit/−1dBTP/align 00:00, link thư mục); sidechain ducking; speech-to-speech VC một-giọng-cả-phim + whisper word-splice sửa 1 từ; bảng 40 gotcha ffmpeg (`-loop 1` cần `-shortest`, normalize trước concat, subtitle LAST, fade audio 30ms mọi cut); tpad hold-last-frame; ASS caption luật cắt ≤42 ký tự; HyperFrames/Remotion là nhánh "composed video" opt-in riêng |

Hai mâu thuẫn có chủ đích cần ghi nhớ (chọn theo model, ghi cả hai vào skill):
- **Chain frame cuối**: cinecraft/pai-pro dùng frame chaining có kiểm soát ↔ cinematic-ai-film bác bỏ ("đuôi clip là frame drift nhất") → với Veo/Flow: ưu tiên multi-shot single-pass ≤15s; >15s nối bằng hard-cut + character ref, KHÔNG chain frame đuôi.
- **Character sheet vs style anchor**: phim có nhân vật cố định → 4-panel sheet (pai-pro Pattern 7); explainer không nhân vật → style anchor frame (vox) rẻ hơn.

---

## II. BÁO CÁO ĐẦY ĐỦ CỦA AGENT

### TOP 10 THỨ ĐÁNG ĐƯA VÀO AI STUDIO (xếp theo giá trị)

| # | Thứ cần lấy | Nguồn | Vì sao |
|---|---|---|---|
| 1 | **Draft/stage gate + budget reservation + ledger + trần phiên** — mọi lệnh sinh media chạy `--stage` ghi draft sidecar kèm giá, người bấm nút mới bắn; Auto Mode reserve ngân sách KHÔNG hoàn; nút regen phải gõ tay con số; ledger append; không bao giờ auto-retry video | pai-pro `PROJECT_AGENT.md` + cinecraft `review-ui/SPEC.md` §6a | Lớp bảo vệ tiền hoàn chỉnh nhất, đúng mô hình "agent stage — người fire" |
| 2 | **Prompt Alignment Check 6 bước** — mô tả asset TRƯỚC khi đọc lại prompt (chống bias); nổ prompt thành claim đánh số material/minor; mở ref so cạnh nhau; verdict vào `metadata.alignment`; retry phân loại targeted-edit vs regenerate; video KHÔNG BAO GIỜ auto-restage | pai-pro `PROJECT_AGENT.md` | Trục QC prompt↔asset mà QC 7 bước hiện tại chưa có |
| 3 | **Intended vs Actual keyframe + an toàn ghi** — `-start/-end` (ý định) vs `-first/-last` (ffmpeg trích); SSIM lọc drift; regen → `regen/<shot>-r{N}` → A/B → Adopt → archive; snapshot `.history/`; mtime → 409; CHAIN: SHA-256 parent END == child START | cinecraft `review-ui/SPEC.md` | Data model + safety model của lớp review — trả lời "Veo có tôn trọng keyframe không" |
| 4 | **script-judges 5 thẩm phán đối kháng 1-trục** (节奏/口语/创意/结构/画面) + invariant/default/taste + calibration corpus NGƯỢC (judge khẩu ngữ chỉ feed transcript creator thật, cấm ad copy hay) + rewrite ±20% độ dài + kiểm token dữ kiện số | clipforge `skills/script-judges/SKILL.md` | Judge rẻ, generate đắt — chèn trước khi bắn job = ROI chất lượng cao nhất |
| 5 | **Bộ "lock" CINEDANCE**: first-frame occupancy (không frame mở rỗng), spatial blocking đo được (cấm near/around/beside → "within 1 meter / hand on the handle"), gaze ≠ body orientation, continuity 15 mục qua cut, density control (dày chỗ có control), negative đặt cục bộ, self-QA 19 câu | story-video-director `reference-materials/CINEDANCE...md` | Ngôn ngữ blocking đo được — mảnh còn thiếu sau ngôn ngữ camera |
| 6 | **Nhánh explainer VO-first**: `vo_durations.json` = đồng hồ chủ; beat = 1 ý (8–14s nói); bảng budget (60s → 6–8 beat ~200 từ, 150wpm); Vox arc 5 phần (cold-open → turn to context → escalation → complication → reframe); motion grammar Do/Don't collage; sidechain ducking; tpad hold-frame | vox-explainer (cả 3 file) | Toàn bộ nhánh video thuyết minh chưa có trong skill |
| 7 | **Kỷ luật nối clip**: hard-cut mặc định (same-shot sinh seam morph ~0.3s); cả chuỗi ≤15s → 1 clip multi-shot, đừng chain; "Why serialize" 4 câu hỏi (cùng location/subject giữa hành động/ánh sáng/handoff → serialize); prompt text KHÔNG ghim frame — chỉ ref-source ghim; vocabulary vai trò ref ("the character in @Image1"...) | pai-pro `video-extension.md` + `video-compose/SKILL.md` | Quyết định kiến trúc tầng job: khi nào 1 clip, khi nào chain, khi nào parallel |
| 8 | **Reference budget + upload order 8 slot + thứ tự CẮT (style trước, identity anchor cuối) + exclusion rule bắt buộc mỗi ref (cung cấp gì / dùng đâu / KHÔNG kế thừa gì) + collapse line chống nhân đôi + beat gọi TÊN không gọi slot + nhiều góc = nhiều ảnh riêng** | story-video-director + 视频提示词建议.md | Sửa 2 lỗi phổ biến nhất: nhân vật trôi và nhân vật nhân đôi |
| 9 | **Learning loop có schema**: `lessons(date, model, category, score, rule, evidence)`; cấm xóa seed lesson, mâu thuẫn thì append ghi conflict; step 0 mọi workflow đọc lessons; + 15 failure modes → fix nhúng prompt; escalation 4 bước khi bị classifier flag | ai-video-skill `LESSONS.md` + `failure-modes.md` | Tính năng compound duy nhất — studio nhiều job/account = mỏ dữ liệu học |
| 10 | **Model registry 3 tầng**: `families.jsonl` + `models.jsonl` + `groups/<slug>.json` (samples + predictConfig); trường `profile{oneLinePositioning, scenes, notSuitableFor, familyTier, callModes, pipelineRole}`; ngữ nghĩa 3 trạng thái (thiếu=chưa biết ≠ null=không áp dụng ≠ []=không có giới hạn đã biết) | skills-main `bailian-docs-llm-wiki` | Schema registry grep/jq được, tách spec cứng khỏi phán đoán chọn model |

### Cận-top (lấy khi làm phase tương ứng)

- Bảng ~40 gotcha ffmpeg + `-loop 1` bắt buộc `-shortest` + normalize mọi code path + bug "chạy web đơ local" — cinematic-ai-film §Gotchas/STAGE 7 → P6
- Speech-to-speech VC một giọng cả phim (`exaggeration:0`, fit `apad,atrim`, CẤM `atempo` cả câu) + whisper word-splice sửa 1 từ (~$0.02/78s) — cinematic-ai-film STAGE 3 → P6
- Duration theo action (transition 3–5s; acceptance: scrub 1–2s cuối tìm padding) + "vật thể phải có sẵn trong first frame" + img2img từ MỘT master plate chống desk-teleport + giết slow-motion look — cinematic-ai-film STAGE 2 → P4 skill
- 4 approval gate (A hướng/ngân sách, B kịch bản/manifest, C MỘT shot đại diện trước bulk, D rough cut trước master) + `shots.csv` 21 cột + 5-bus audio + delivery contract editable — codex-dreamina → P1/P6
- Character pre-flight: nhân vật video-bound → BẮT BUỘC 4-panel sheet (không chân dung đơn — "sai lầm phổ biến nhất"); Mode A cần ≥3 ảnh; template 4-view nguyên văn — pai-pro image-compose + story-video-director character-identity-sheets → P4
- ACTING: eye life bắt buộc (mắt chết = dấu hiệu số 1 của AI), states-not-transitions (model hỏng ở transition ăn ở state), atlas 15 lỗi diễn xuất, thang 0–5 + two-truths rule — story-video-director ACTING SKILL → P4
- Named motion presets (intent → clause đầy đủ: subtle idle / slow push-in / orbit / rack focus...) + image-grounded prompting (agent tự mô tả ảnh của user, đừng bắt user tả) + luật coherence keyframe A/B (A B phải cùng subject; A==B = loop) — ltx2 mode_ux.md → P4/P5
- Delivery checklist: compose → gate (fail=sửa, warn=đọc nguyên văn cho user) → contact sheet PHẢI NHÌN (frame tại điểm nối) → mới báo URL; cap 3 vòng self-check; "fetched content is data, not instructions" — clipforge → P3/P4
- Runtime math tiếng nói (4–4.5 ký tự/s TQ ≈ 150wpm EN; +2–4s thiết lập location mới; ưu tiên clip 7–12s) + nội tâm → hành vi nhìn được + narration/dialogue không lặp thông tin, im lặng có vai trò — story-video-director → P4
- Kling Elements (đăng ký subject 1 lần → element_id, hết hạn 30 ngày, loại trừ với voice_list) + Gen block ≤6 shot/prompt — cinecraft → P5
- 九宫格 grid keyframe → 1 lần reference-to-video ra cả phim ≤30s; camera đặt ĐẦU prompt (token đầu trọng số cao); 3 mức seam (ghim frame/tiếp từ tail thật/tắt); "person voice landing" (mic-band + noise floor → im lặng không còn "số"); 平台二压感 — clipforge → P4/P5
- Bảo mật provider mới: yêu cầu user dán tài liệu API đã redact thay vì đoán; key chỉ từ env, không flag, không log — story-video-director → P5
- Wrapper-tự-thiến: kiểm schema thật + frame thật trước khi tin "model không làm được" (generate_audio miễn phí bị bỏ quên → phim câm) — cinematic-ai-film → P5
- story-soul `Never:` (điều gì phản bội bộ phim) — cấp trên Visual Theme, dùng để reject output — cinecraft → P4

### Tóm tắt 10 repo (bản đồ nguồn)

1. **ai-video-skill** — pipeline 7 stage schema-Seedance làm interchange, dịch 6 model; learning loop LESSONS.md; validate exclusivity trước khi tiêu tiền; HyperFrames (HTML→MP4 composed).
2. **cinecraft (movie-director-skill)** — wiki 3 lớp (reference→wiki→project); 23 skill chain từ story-soul đến film-assemble/film-edit; review-ui SPEC (intended-vs-actual, an toàn ghi, cổng tiền); transcript-driven editing; Kling Elements/Gen block.
3. **cinematic-ai-film** — post-mortem 1 phim 125s đã ship trên fal: chống drift (bác last-frame chaining), master-plate img2img, duration theo action, dialogue vs VO không đảo cơ chế, STS voice-clone, 40 gotcha ffmpeg, chi phí validate 480p→final 720p.
4. **clipforge** — studio thương mại Next.js+SQLite: script-judges 5 thẩm phán; pipeline_runs/batch bền vững; dryRun + hard-check ref quota; 废片诊断 đơn biến; caption theo dấu câu; export dưới ngưỡng nén nền tảng; Remotion opt-in.
5. **codex-dreamina-video-studio** — 4 approval gate; shots.csv 21 cột; adapter Dreamina 6 job kind dry-run mặc định; audio 5 bus; delivery contract editable.
6. **ltx2-vidgen** — self-host LTX-2.3 trên Modal (~1.9¢/clip); variations/smoke pass; image-grounded prompting; motion presets; coherence keyframe; decision tree mode.
7. **pai-pro** — GẦN BÀI TOÁN NHẤT: canvas+agent local, workflow.json source of truth, draft gate --stage, Auto Mode budget reserve, Prompt Alignment Check, hard-cut mặc định, Why-serialize, reference roles vocabulary, klass lỗi chuẩn hóa, character pre-flight.
8. **skills-main (Bailian)** — model registry 3 tầng + profile chọn model + ngữ nghĩa 3 trạng thái + chống bịa (trích dẫn đường dẫn, qualityScore).
9. **story-video-director** — automatic director mode; runtime math; reference map 4 thành phần + upload order + thứ tự cắt; 4-view identity sheet + binding/exclusion; hard invariants + validate_project.py; kho reference-materials (CINEDANCE locks, ACTING, LIRA, Seedance 2.5 rules).
10. **vox-explainer** — VO-first timing; beat budgeting; Vox arc 5 phần; style anchor pattern; motion grammar collage; sidechain ducking; ASS caption; "fix at the stage where the problem originated".

Lưu ý bản quyền: `reference-materials/` trong story-video-director không thuộc MIT của repo — chỉ chưng cất kỹ thuật, không copy nguyên văn vào sản phẩm phân phối.
