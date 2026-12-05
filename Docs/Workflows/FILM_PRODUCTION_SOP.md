# FILM PRODUCTION SOP V3.0 — Quy Trình Vận Hành Sản Xuất Phim AI Chuẩn `1STUDIO-FILM`

> **Phiên bản:** `3.0.0` (Hợp nhất `G0–G8` + `STAGE 01–10` + `Gate A–I` theo [ADR-001](../Decisions/ADR-001-film-production-profile.md))  
> **Phạm vi áp dụng:** Hoạt hình 2D/3D nguyên bản (ưu tiên MVP có thoại tiếng Việt), phim ngắn live-action AI, micro-drama, phim series nhiều tập, video quảng cáo/explainer.  
> **Thứ tự ưu tiên bất biến:** **An toàn, Bản quyền & Phê duyệt** `>` **Hợp đồng dữ liệu & Cổng kiểm định** `>` **Brief đã duyệt** `>` **Tối ưu chất lượng** `>` **Tối ưu chi phí & tốc độ**.

---

## 1. Quy Tắc Nền Tảng Của Mọi Cổng Kiểm Định (`Gate Contract`)

Mọi máy kiểm định từ `Gate A` đến `Gate I` phải xuất kết quả có cấu trúc (`GateResult`) tuân thủ 5 nguyên tắc fail-closed:

1. **Đúng 4 trạng thái đầu ra:** `PASS` · `FAIL` · `REVIEW` · `BLOCKED`.
2. **Đầy đủ chứng cứ bắt buộc:** `gate_id`, `status`, `evidence_refs[]`, `reason_codes[]`, `reviewer`, `timestamp`, `manifest_hash`, `policy_version`.
3. **`REVIEW` KHÔNG PHẢI `PASS`:** Mọi trạng thái không chắc chắn (`UNCERTAIN`) phải trả `REVIEW` — chặn cả auto-retake lẫn assembly/release cho đến khi có chữ ký `HUMAN_VERIFIED`.
4. **Thiếu bằng chứng = `BLOCKED`:** Không đọc được log, thiếu binary `ffprobe`, thiếu file hash, hoặc thiếu `Approval` ký số đều trả `BLOCKED` (cấm fail-open).
5. **Tự hủy hiệu lực khi đầu vào đổi:** Bất kỳ thay đổi nào ở script, asset reference, hoặc manifest khiến `manifest_hash` đổi sẽ tự động chuyển `PASS` trước đó sang `STALE` và yêu cầu thẩm định lại các bước phụ thuộc (`T17`).

---

## 2. Mười Giai Đoạn Sản Xuất (`STAGE 01–10`) & Chín Cổng Kiểm Định (`Gate A–I`)

### `STAGE 01 / G0` — Development & Brief Lock
- **Owner:** Producer + Research · **Reviewer:** Commercial / Legal · **Cổng ra:** **`Gate A (BRIEF)`**
- **Quy trình:** Benchmark tác phẩm cùng thể loại (tuyệt đối không sao chép IP), định vị khán giả, thể loại, ngôn ngữ, thời lượng mục tiêu, tỉ lệ khung hình, deliverables, trần ngân sách, phạm vi tự động hóa.
- **Đầu ra bắt buộc:** `project_brief.json`, `commercial_plan.md`, `rights_register.jsonl`, `budget.json`, `benchmark.md`, `do_not_copy.md`.
- **Điều kiện `Gate A PASS`:** Mục tiêu đo được, toàn bộ quyền đầu vào ≠ `UNKNOWN`, trần ngân sách có duyệt Human Pin, chọn đúng profile thể loại.

### `STAGE 02 / G1` — Story Factory & Independent Cold-Read *(Cổng Duyệt #1)*
- **Owner:** Writer / Story Editor · **Reviewer:** Cold-Reader độc lập + Director · **Cổng ra:** **`Gate B (SCRIPT)`**
- **Quy trình:**
  1. Khóa logline, premise, chủ đề, đối tượng, thể loại, tone.
  2. Xây hồ sơ nhân vật: mục tiêu, động cơ, điểm yếu, lựa chọn, xung đột, biến chuyển.
  3. Thiết kế cấu trúc hồi linh hoạt theo thể loại (`hook → setup → escalation → crisis → climax → payoff`).
  4. Viết beat nhân-quả: mỗi beat phải làm thay đổi trạng thái câu chuyện (không tạo chuỗi ảnh slideshow).
  5. Lập Scene Card: mục đích, thời gian, bối cảnh, ai biết gì, xung đột, kết quả.
  6. Đọc thành tiếng toàn bộ thoại, khớp thời lượng nói và khoảng nghỉ thực tế.
  7. **Independent Cold-Read:** Chuyển kịch bản sạch (không kèm ghi chú ý đồ tác giả) cho reviewer độc lập tóm tắt lại, truy lỗi *Obvious Alternative*, *Replacement Test*, câu thoại gượng và lỗ hổng logic.
- **Đầu ra bắt buộc:** `script.md`, `story_beats.json`, `scene_list.json`, `dialogue_table.json`, `audience_knowledge_ledger.json`, `canon_delta.json`, `cold_read_report.md`.
- **Điều kiện `Gate B PASS`:** Nhân-quả chặt, không mâu thuẫn canon/quyền, thời lượng khả thi, vượt Cold-Read và có ký duyệt Cổng #1.

### `STAGE 03 / G2` — Pre-Production 6-Pack Asset Lock *(Cổng Duyệt #2 — `AF-ERR-85/86`)*
- **Owner:** Art + Asset/Continuity · **Reviewer:** Independent QC · **Cổng ra:** **`Gate C (PREPROD)`**
- **6 Bộ Tài Sản Tiền Kỳ Bắt Buộc:**
  - **Pack 1 — Character Bible (cho TỪNG nhân vật):** ID bất biến (`CHAR_*`), `design_version`, xoay 360° (`front / 3-4 / profile / back`), `6–8` biểu cảm, tỉ lệ/silhouette, bảng màu, quần áo/giày dép/phụ kiện tách rời (`wardrobe_id`, `accessory_id`, cấm đụng độ từ khóa như `AF-ERR-95`), mẫu xa/gần/ánh sáng khác, vượt **4 nhóm Stress-Test** (góc nhìn · biểu cảm/thoại · ánh sáng/cỡ cảnh · chuyển động/tương tác nhiều nhân vật).
  - **Pack 2 — Location Bible (cho TỪNG bối cảnh):** ID (`LOC_*`), sơ đồ mặt bằng, đủ **5 nhóm góc máy** (`establishing_3_4`, `reverse_180`, `side_left_right`, `high_angle`, `detail_closeup`), tối thiểu **`>= 3` spatial anchors có ID**, định rõ vị trí cửa/cửa sổ/nội thất/hướng sáng/thời điểm.
  - **Pack 3 — Hero Props (`PROP_*`):** ID, kích thước tương đối, đa góc nhìn, chất liệu, chủ sở hữu mặc định, danh sách trạng thái cho phép biến đổi (`intact / broken / lost / magic_transformed`).
  - **Pack 4 — Lookdev & Lighting:** Style bible, bảng màu, động cơ ánh sáng (`key/fill/rim`) theo từng Hồi, quy tắc ống kính/máy quay.
  - **Pack 5 — Storyboard & Start/End Keyframes:** Phủ đủ **từng shot bắt buộc** (nêu rõ shot nào có `start_frame` + `target_end_frame`, shot nào `start_only` theo capability model). Nghiêm cấm dùng vài tấm ảnh chung để lách gate (`T03`).
  - **Pack 6 — Audio Bible & Runtime Plan:** Voice cast (`VOICE_*` + consent/quyền giọng), phát âm tên riêng, mẫu giọng, music motif có quyền, kế hoạch ambience/foley, và `timeline_runtime_plan` tính theo trim/overlap thực tế.
- **Đầu ra bắt buộc:** `preprod_lock.json`, `asset_manifest.jsonl`, Character/Location/Prop bibles, `reference_asset` manifests, `voice_cast.json`, `lookdev.json`, approved keyframes, `Approval` record ký `manifest_sha256`.
- **Điều kiện `Gate C PASS`:** Đạt kiểm định ngữ nghĩa (giải mã ảnh thật, SHA-256, coverage đủ mọi entity & shot, đúng danh tính/không gian, quyền sử dụng hợp lệ ≠ `UNKNOWN`, chữ ký `Approval` khớp `manifest_sha256`). Ảnh `>= 5KB` và cờ chữ `LOCKED` **không đủ để PASS** (`T02, T04`).

### `STAGE 04 / G3` — Director, Blocking & 0-Credit Previs
- **Owner:** Director + Cinematography · **Reviewer:** Continuity · **Cổng ra:** **`Gate D (PREVIS)`**
- **Quy trình:** Lập sơ đồ vị trí (blocking map), trục 180° (`AF-ERR-94`), eyeline, cỡ cảnh, động cơ cú máy, nhịp hành động/phản ứng, mục đích từng vết cắt. Chọn Previs rẻ phù hợp: storyboard tĩnh, 2D blocking, Striped Pill Three.js (`1280×534 24fps < 28.92s`), hoặc Blender MCP Clay Pre-Vis (`AF-ERR-100`).
- **Quy tắc chuyển cảnh (`AF-ERR-92`):** Cấm áp `xfade` mặc định lên mọi điểm cắt. Nội cảnh dùng **Hard Cut / Cut-on-Action (0-frame hình)** + **J/L-Cut âm thanh**; chỉ dùng `match cut`, `masked xfade` (khói/tia sáng), hoặc `dissolve 0.5–0.7s` khi đổi Hồi/không gian/thời gian có chủ đích.
- **Đầu ra bắt buộc:** `shot_list.json`, `ShotManifest` chuẩn hóa (khóa `state_in` / `expected_state_out`), blocking maps, animatic, camera plans.
- **Điều kiện `Gate D PASS`:** Đủ beat/shot, trục & continuity hợp lệ, tổng thời lượng animatic khớp kế hoạch, reviewer hiểu trọn câu chuyện trước khi tốn credit.

### `STAGE 05 / G4` — Shot Compiler & Provider Routing
- **Owner:** Production Engineering · **Reviewer:** Technical QC · **Cổng ra:** **`Gate E (RENDER_READY)`**
- **Quy trình:** `ShotManifest` → `ReferenceResolver` (chỉ nhận asset `APPROVED` đúng project/scope/hash) → `ModelRouter` (lọc rights → capability → chất lượng đo được → ngân sách → độ trễ) → `PromptCompiler` (biên dịch theo `honored_dsl_fields` của từng model version; không ép 1 template chung) → kiểm giới hạn tham chiếu (`max_ref_count`, `accepted_ref_roles`) → `MoneyGate.estimate()` & `reserve()`.
- **Cấm tuyệt đối:** Không silent fallback về Text-to-Video (`T05`), không lấy tài sản failed/chưa duyệt làm reference, không để `--allow-draft-t2v` hay `autoStart` đi vòng qua approval (`T09, T10`).
- **Đầu ra bắt buộc:** Immutable `RenderRequest`, `prompt_lint.json` (gồm khóa `no background music` theo profile), `dry_run_plan.json`, `reference_plan.json`, `budget_reservation`.
- **Điều kiện `Gate E PASS`:** Đúng schema, có `Approval` hợp lệ, đủ refs trong capability provider, rights sạch, đủ ngân sách dự phòng, có `idempotency_key`, draft cách ly hoàn toàn khỏi master.

### `STAGE 06 / G5–G6` — Production: Draft, Render, QC & Retake
- **Owner:** Render Agent · **Reviewer:** Independent Media QC · **Cổng ra:** **`Gate F (TAKE_APPROVED)`**
- **Thứ tự chuẩn:** Pilot test → Draft rẻ (`360p/480p` nếu model hỗ trợ) → QC → chọn take hoặc lập `RetakeProposal` → phê duyệt render master chất lượng cao → QC lại *(không giả định upscale/cùng seed sẽ tái tạo y hệt nội dung)*.
- **Quản trị lỗi mạng & chống nộp trùng (`T07, T08`):** Mọi job ghi đủ `request_id`, `provider_job_id`, `shot_id`, `take_id`, `refs_sha256`, `provider/model/version/settings`, timestamps, cost, `output_sha256`. Mất kết nối khi gửi → **`SUBMIT_UNKNOWN`** → bắt buộc chạy `reconcile()` trước mọi hành động khác; tuyệt đối không retry mù hay bắn vượt rate limit/circuit breaker (`flow_generation_hold.json`).
- **Điều kiện `Gate F PASS`:** Take đạt QC nội dung, danh tính, âm thanh, continuity, rights, và có biên bản gắn đúng `selected_take_id`. Retake trả phí bắt buộc qua Money Gate; hết tiền → `BLOCKED`.

### `STAGE 07 / G6` — Cross-Shot Continuity & Assembly Readiness
- **Owner:** Continuity Agent · **Reviewer:** Independent QC · **Cổng ra:** **`Gate G (ASSEMBLY_READY)`**
- **Quy trình:** Đối chiếu `expected_state_out` với `observed_state` của take đã duyệt trên toàn chuỗi shot; kiểm đủ `100%` shot bắt buộc theo đúng `canonical shot_id + selected_take_id + output_sha256`, log chi phí đầy đủ, và tổng thời lượng hữu dụng.
- **Cấm tuyệt đối (`AF-ERR-87`, `T11–T14, T25`):** Cấm bỏ shot hỏng, cấm lấy file nặng byte nhất thay cho `selected_take_id`, cấm ghép file thừa ngoài timeline, cấm dùng clip từ batch/project khác, cấm sửa `expectedShots` để che lỗi thiếu cảnh.
- **Đầu ra bắt buộc:** `selected_takes.json`, `observed_state.jsonl`, `continuity_report.json`, `timeline_manifest.json`, `generation_reconciliation.json`.
- **Điều kiện `Gate G PASS`:** `100%` shot bắt buộc có take `APPROVED` đúng hash, `0` xung đột continuity mở, `100%` log đối soát được (`fail-closed`), thời lượng trong tolerance (`±3%`), xác minh audio/no-BGM đạt chuẩn.

### `STAGE 08 / G7–G8` — Post-Production & Master QC *(Cổng Duyệt #3)*
- **Owner:** Editor, Audio, Color/VFX · **Reviewer:** Director + Independent QC · **Cổng ra:** **`Gate H (MASTER)`**
- **Quy trình:**
  1. Conform đúng `fps`, `resolution`, `aspect`, `pix_fmt`, `color_space` theo profile delivery (không ép cứng `24fps` cho mọi nền tảng nếu brief yêu cầu khác; tránh nội suy làm biến dạng nhịp).
  2. Rough cut theo story beats; kiểm soát nhịp hành động/phản ứng.
  3. **Audio Spine tách 3 Bus:** Bus 1 Dialogue (sạch thoại, đồng nhất giọng, phát âm tiếng Việt, lip-sync; lưu bản gốc), Bus 2 Room Tone / Ambience / Foley-SFX, Bus 3 Music Stem có bản quyền chạy liên tục nhiều shot + auto-ducking theo thoại (không cắt cụt nhạc giữa shot). Chuẩn hóa loudness theo profile delivery (VD: web stereo mục tiêu nội bộ `-14 LUFS`, `TP <= -1 dBTP`).
  4. Color grade khớp lookdev từng Hồi (`AF-ERR-93`), kiểm tra đáy đen, da/lông, gradient, chống flicker.
  5. VFX vá vùng nhỏ + compositing 100% chữ/logo/phụ đề bằng lớp Code kiểm soát được (`HyperFrames` / NLE).
  6. Xuất NLE timeline (`Premiere/Resolve XML`, EDL) + 3 audio stems + mezzanine + `master_candidate`.
- **Điều kiện `Gate H PASS`:** Decode toàn luồng (`DECODE_EXIT=0`), kiểm kỹ thuật mọi stream, **Independent Blind Review + xem full playback tốc độ `1×`**, quyền sử dụng hợp lệ, chữ ký duyệt Cổng #3 gắn `master_sha256` *(cấm duyệt chỉ bằng `ffprobe` hoặc ảnh contact sheet)*.

### `STAGE 09` — Delivery & Commercial Release
- **Owner:** Distribution / Producer · **Reviewer:** Legal / Business + Human Pin · **Cổng ra:** **`Gate I (RELEASE)`**
- **Đầu ra:** Master nghiệm thu, mezzanine, subtitle `SRT/VTT`, audio stems, trailer, thumbnail, metadata, phân loại độ tuổi, khai báo AI theo chính sách nền tảng hiện hành, rights/credits manifest, checksum toàn gói, archive backup.
- **Điều kiện `Gate I PASS`:** Chữ ký Human Pin, 100% quyền thương mại sạch, `0` secrets/PII trong metadata (`T20`), khớp định dạng/thời lượng, hoàn tất đối soát tài chính & backup. **Nghiêm cấm Agent tự upload public, mua quảng cáo hay ký hợp đồng.**

### `STAGE 10` — Experience Learning & Distillation
- **Owner:** Knowledge Agent · **Reviewer:** Research / QA
- **Quy trình:** Nối dữ liệu `shot + take + render + QC + cost + audience` thành `ExperienceRecord` & `FailureRecord`. Phân tích nguyên nhân gốc (không suy diễn nhân-quả từ 1 trường hợp đơn lẻ). Chỉ đưa bài học trừu tượng đã làm sạch quyền sang Knowledge Plane; cập nhật KB, Model Registry, Skill, và regression tests qua PR độc lập có rollback. **Cấm Agent tự sửa gate/chính sách để hợp thức hóa lỗi.**

---

## 3. Động Cơ QC 5 Tầng (`Q1–Q5`), 19 Mã Lỗi `FC_*` & Rubric 100 Điểm

### 3.1. Năm Tầng Kiểm Định Độc Lập
- **`Q1 — CONTRACT`:** Schema, manifest hash, quyền sử dụng (`rights_status`), danh tính input/output, `Approval` hợp lệ, ngân sách.
- **`Q2 — MEDIA`:** Giải mã toàn bộ file (`ffmpeg -f null`), kiểm mọi stream video/audio, phát hiện frame đen/đóng băng/rớt khung, thời lượng, fps, độ phân giải, loudness, true peak, clipping.
- **`Q3 — SEMANTIC`:** Khớp kịch bản, danh tính nhân vật, giải phẫu, biểu cảm, hành động, văn bản rác, số lượng nhân vật (`AF-ERR-89`), trang phục, bối cảnh, chuyển động máy quay, kiểm nhạc nền thừa bằng audio classifier/stem + nghe lại (`T15`). Lấy mẫu adaptive quanh đầu/giữa/cuối & điểm chuyển động mạnh, hiển thị lưới `Dynamic Divisor Tiling` (0 ô trống — `AF-ERR-98`).
- **`Q4 — CONTINUITY`:** Đối chiếu `expected` vs `observed` trong cùng shot, giữa cặp shot liền kề, toàn cảnh, và giữa các tập liền kề (`T16, T22`).
- **`Q5 — CREATIVE / COMMERCIAL`:** Blind review độc lập tốc độ `1×` (không tiết lộ điểm tự chấm của Agent sản xuất), đánh giá kể chuyện, diễn xuất, nhịp dựng, cảm xúc, độ nguyên bản IP, và điều kiện phát hành.

### 3.2. Danh Mục 19 Lớp Lỗi Chuẩn (`FC_*`) & Ánh Xạ `AF-ERR`

| # | Mã `FC_*` | Nguồn | Trục Rubric | Mức độ mặc định | Ánh xạ `AF-ERR` tiêu biểu |
| :-: | :--- | :---: | :--- | :---: | :--- |
| 1 | `FC_FACE_IDENTITY` | FilmOS v1 | Identity | Critical | `AF-ERR-05, 85, 88` |
| 2 | `FC_ANATOMY_GLITCH` | FilmOS v1 | Motion / Anatomy | Critical | `AF-ERR-08, 12` |
| 3 | `FC_WARDROBE_DRIFT` | FilmOS v1 | Continuity | Major | `AF-ERR-85, 95` |
| 4 | `FC_ENVIRONMENT_DRIFT` | FilmOS v1 | Continuity | Major | `AF-ERR-86, 93` |
| 5 | `FC_MOTION_COLLAPSE` | FilmOS v1 | Motion / Anatomy | Critical | `AF-ERR-15, 90` |
| 6 | `FC_EXTRA_ENTITY` | FilmOS v1 | Composition / Identity | Major | `AF-ERR-89` |
| 7 | `FC_LIP_SYNC_MISMATCH` | FilmOS v1 | Audio / Dialogue | Major | `AF-ERR-40, 83` |
| 8 | `FC_PROP_CONTINUITY` | SOP V3.0 | Continuity | Major/Critical | `AF-ERR-91` |
| 9 | `FC_STORY_BEAT_MISSING` | SOP V3.0 | Story / Beat | Critical | `AF-ERR-01, 87` |
| 10 | `FC_WRONG_SPEAKER` | SOP V3.0 | Audio / Dialogue | Critical | `AF-ERR-83` |
| 11 | `FC_DIALOGUE_TRUNCATION` | SOP V3.0 | Audio / Dialogue | Major/Critical | `AF-ERR-83` |
| 12 | `FC_UNWANTED_BGM` | SOP V3.0 | Audio / Dialogue | Major/Critical | `AF-ERR-83, 84, 87` |
| 13 | `FC_AUDIO_CLIP` | SOP V3.0 | Audio / Dialogue | Major | `AF-ERR-84` |
| 14 | `FC_FRAME_FREEZE` | SOP V3.0 | Media / Motion | Critical | `AF-ERR-90` |
| 15 | `FC_CUT_DISCONTINUITY` | SOP V3.0 | Pacing / Continuity | Major | `AF-ERR-90, 92, 94` |
| 16 | `FC_WRONG_TAKE` | SOP V3.0 | Contract / Integrity | **Hard Fail** | `AF-ERR-87, 99` |
| 17 | `FC_MISSING_EVIDENCE` | SOP V3.0 | Contract / Integrity | **Hard Fail** | `AF-ERR-87, 99` |
| 18 | `FC_RIGHTS_UNKNOWN` | SOP V3.0 | Legal / Commercial | **Hard Fail** | Luật Pháp Lý 7 Lớp |
| 19 | `FC_RUNTIME_MISMATCH` | SOP V3.0 | Pacing / Contract | **Hard Fail** | `AF-ERR-86, 87` |

### 3.3. Rubric 100 Điểm & Chuẩn Hiệu Chuẩn (`Calibration`)
- **Phân bổ 7 trục (`Tổng = 100`):**
  - `Story / Beat`: **15 điểm**
  - `Identity`: **20 điểm**
  - `Continuity`: **20 điểm**
  - `Motion / Anatomy`: **15 điểm**
  - `Composition / Look`: **10 điểm**
  - `Audio / Dialogue`: **10 điểm**
  - `Pacing / Edit`: **10 điểm**
- **Quy tắc kết luận:**
  - **Ứng viên `PASS`:** Tổng điểm **`>= 85/100`** VÀ **mọi trục áp dụng đều đạt `>= 70%`** điểm trục VÀ **`0` Hard Fail**.
  - **Hard Fail (không thể bù bằng tổng điểm cao):** Sai danh tính nghiêm trọng, thiếu shot bắt buộc, sai vai/thoại trọng yếu, hỏng media decode, `rights_status = UNKNOWN`, thiếu bằng chứng hoặc thiếu phê duyệt bắt buộc.
  - **Trục `N/A`:** Phải có lý do xác đáng (ví dụ shot câm không thoại) và chuẩn hóa lại trọng số theo bảng quy ước trước — cấm tự ý bỏ trục điểm thấp.
  - **Phân biệt nguồn verdict:** Mọi `QCResult` phải gắn rõ nhãn `AUTO_SUGGESTED` · `HUMAN_VERIFIED` · `TEST_VERIFIED`.
- **Hiệu chuẩn Scorer (`Calibration`):**
  - Khởi đầu feasibility: tối thiểu `50` clip có nhãn người duyệt (`30` calibration / `20` blind holdout), **split theo project/scene/character/model** để chống rò rỉ biến thể giữa train và test; mở rộng thêm mẫu cho các class hiếm.
  - Báo cáo đủ `TP / FP / FN / TN`, `Precision = TP/(TP+FP)`, `Recall = TP/(TP+FN)`, tỉ lệ `abstain/REVIEW`, độ đồng thuận giữa reviewer, và chi phí retake sai.
  - Ngưỡng mục tiêu thực nghiệm: **`Precision >= 0.90`**, **`Recall >= 0.85`**. Chỉ cho phép **đề xuất** auto-retake cho class đạt **`Precision >= 0.95`** với đủ support — **vẫn không được tự mở quyền chi tiền nếu chưa qua Human Money Gate**.
  - Đổi model hoặc prompt version của scorer → tự động vô hiệu hóa calibration cũ và yêu cầu kiểm định lại (`T23`).

---

## 4. Thang Sửa Lỗi `L1 → L7` & Luật Dừng 2 Lần (`2-Strike Stop Rule`)

| Cấp | Chi phí | Chiến lược sửa lỗi (ưu tiên từ rẻ nhất lên đắt nhất) |
| :-: | :-: | :--- |
| **L1** | `$0` | Sửa lỗi dữ liệu, manifest, mapping ID, log, adapter config — **không render lại**. |
| **L2** | `$0` | Chỉnh trim/timing, điểm cắt, audio mix, màu/luma, crop nhẹ ở hậu kỳ nếu không làm sai nội dung. |
| **L3** | Thấp | Sửa vùng cục bộ / compositing / inpainting có quyền sử dụng rõ ràng và chạy lại QC. |
| **L4** | Trung bình | Thay reference / anchor frame / sửa prompt có delta chẩn đoán cụ thể → thử bản nháp trước (cần approval). |
| **L5** | Trung bình | Đổi blocking, chia nhỏ hành động, dựng lại Previs / 3D clay / rig, đơn giản hóa cú máy. |
| **L6** | Cao | Chuyển provider/model khác đáp ứng đủ `CapabilityProfile` sau khi được phê duyệt ngân sách. |
| **L7** | Cao nhất | Chỉnh sửa kịch bản có kiểm soát, xin duyệt lại `Gate B` và cập nhật toàn bộ dependency graph downstream. |

- **Luật Dừng 2 Lần (`2-Strike Stop Rule`):** Hỏng **2 lần liên tiếp cùng một mã lỗi `FC_*`** → **DỪNG NGAY**, cấm re-roll lần 3 với cùng chiến lược; bắt buộc chẩn đoán gốc và leo thang cấp cao hơn (VD nhảy sang `L5` đổi cấu trúc/previs hoặc anchor mới).
- **Trần số lần thử (`take_limit`):** Khóa cứng trong `ShotManifest` (mặc định `3` lần tổng gồm nháp, tối đa `5` tùy ngân sách duyệt). Hết `take_limit` → chuyển **`BLOCKED`** và escalate lên Chủ tịch Tony (cấm bỏ shot lỗi cho xong, cấm hạ ngưỡng QC).

---

## 5. Công Thức Kinh Tế Học (`Economics`) & Thời Lượng (`Runtime Math`)

### 5.1. Kinh Tế Học Thực (Không Coi Local GPU = `$0`)
```text
C_total = C_story + C_assets + C_draft + C_master + C_retake
        + C_audio_vfx + C_QC + C_storage_network
        + C_labor + C_hardware_electricity_alloc + C_overhead

Cost_per_approved_minute = C_total / (approved_master_seconds / 60)
Cost_per_approved_shot   = C_total / approved_required_shots
First_pass_yield         = shots_passed_on_take_1 / shots_attempted
Retake_rate              = shots_needing_ge_1_retake / shots_attempted
Reuse_rate               = eligible_approved_library_asset_uses / total_eligible_asset_uses
Throughput               = approved_master_minutes / actual_production_hours
```
> **Quy tắc chống ảo giác KPI:** Nếu đầu ra chưa vượt `Gate H` (như bản `51.5s` thiếu 3 cảnh của `flow-pilot-ep01`), số `approved_master_seconds = 0` — tuyệt đối không chia chi phí cho phút phim lỗi. Doanh thu và biên lợi nhuận chỉ tính trên tiền thực thu, không quy đổi lượt view thành tiền.

### 5.2. Công Thức Thời Lượng Thống Nhất (Thay Thế `ceil(T/7.5)` vs `ceil(T/7.35)`)
```text
T_master = sum(usable_take_duration_i) - sum(video_overlap_j) + sum(planned_additions_k)
```
- Tính theo **interval/timebase thực tế của từng shot và điểm chuyển cảnh** trong `timeline_manifest.json` (không ép cố định mọi shot phải là `8s` hay mọi mối nối đều là `xfade`).
- *Ví dụ minh họa:* 25 shot `8s`, trim tổng `0.4s`/shot, 24 điểm chồng `0.4s` → `T_master = 25 × 7.6 - 24 × 0.4 = 180.4s`. Nếu dùng Hard Cut `0f` nội cảnh + 2 điểm dissolve `0.65s` giữa 3 Hồi như Bruno V2 (`7.63s`/shot) → `T_master ≈ 189.25s`.
- **Dung sai nghiệm thu (`T24`):** Lệch ngoài tolerance đã duyệt (mặc định `±3%`) → **`BLOCKED`**; phải xin revision timeline có duyệt, cấm nhét cảnh filler vô nghĩa chỉ để đủ giây.

---

## 6. Sáu Cổng Scale (`S0 → S5`) — Mở Rộng Theo Bằng Chứng

1. **`S0` (Offline Foundation):** `100%` hợp đồng dữ liệu + Mock Adapter + `25/25` offline tests `T01–T25` PASS (`$0` credit) → mới được phép trình xin ngân sách `S1`.
2. **`S1` (Pilot 30–60s):** 2 nhân vật, 1 bối cảnh → chứng minh đủ `Q1–Q5`, `applied_ref_ids` receipt, cost ledger thực, human verdict.
3. **`S2` (Phim 180s):** Nhiều cảnh, thoại tiếng Việt → đủ 100% shot `APPROVED`, thời lượng đúng tolerance, blind playback `1×`.
4. **`S3` (Phim 10 phút):** Kiểm định độ bền continuity đa hồi, storytelling, audio stems/NLE và chi phí thực.
5. **`S4` (3 tập liên tiếp):** Kiểm định Series Canon, `end_state(N-1) → start_state(N)`, `Reuse_rate`, recovery không trùng job (`T22`).
6. **`S5` (10 tập × 3 phút):** Kiểm định ổn định vận hành song song theo ngân sách, kinh tế thực và dữ liệu khán giả.

> **Luật cứng:** Nếu fail ở bất kỳ cấp `Sk` nào, bắt buộc dừng lại sửa nguyên nhân gốc và kiểm định lại ngay tại `Sk` — tuyệt đối không nhảy lên `S(k+1)` để che lỗi.
