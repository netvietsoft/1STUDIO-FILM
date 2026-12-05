# CHƯNG CẤT ĐỢT NÂNG CẤP V3.0 — `Tailieunangcap` (Factory V1 + SOP V3.0), `crisng95/flowkit` & 2 Kênh YouTube (`@dankieft`, `@zero-to-ai3`)

> **Ngày chưng cất:** `2026-12-05` · **Xưởng:** `1STUDIO` (Chủ tịch Tony)
> **Bản quyền & Minh bạch nguồn (theo `DISTILLATION FACTORY V1.0`):**
> - **Nguồn 1 (`Tier S/B` — Đặc tả nội bộ Chủ tịch):** `E:\1studio\Tailieunangcap\1STUDIO_FILM_KNOWLEDGE_DISTILLATION_FACTORY.txt` (`942` dòng) & `1STUDIO_FILM_PRODUCTION_SOP_V3.txt` (`913` dòng) — đọc toàn văn 100%, giữ nguyên bản gốc không chỉnh sửa.
> - **Nguồn 2 (`Tier C` — Mã nguồn GitHub đã kiểm toán trực tiếp từng dòng):** `https://github.com/crisng95/flowkit` (clone tại `PROJECTS/ai-film-knowledge-base/repos/flowkit`, kiểm toán `flow_batch.py`, `flow_client.py`, `processor.py`, `omni_flash.py`, `video_reviewer.py`, `post_process.py`, `tts.py`). **Tuân thủ pháp lý tuyệt đối:** KHÔNG sao chép hay triển khai bất kỳ cơ chế vượt reCAPTCHA/anti-bot nào (`hijack_bypass.js`).
> - **Nguồn 3 & 4 (`Tier D` — Kênh YouTube Creator, đánh dấu `HYPOTHESIS / REQUIRES_LOCAL_VERIFICATION` cho phần chưa benchmark thực):** `https://youtube.com/@dankieft` (`25` video mới nhất đã lập danh mục công khai) & `https://youtube.com/@zero-to-ai3` (`22` video công khai). *Ghi nhận trung thực (No Fake PASS):* phụ đề tự động qua `yt-dlp` gặp cổng xác minh anti-bot YouTube (`Sign in to confirm you're not a bot`) và **không vượt rào**; nội dung chi tiết được tổng hợp qua nguồn web/tài liệu công khai và gắn đúng nhãn tín nhiệm `Tier D`.

---

## 1. Tinh Hoa Chưng Cất Từ `Tailieunangcap` (`DISTILLATION FACTORY V1.0` + `SOP V3.0`)

### 1.1. Nhà Máy Chưng Cất Tri Thức (`DISTILLATION FACTORY V1.0`)
- **Kiến trúc 2 mặt phẳng cách ly:** `Knowledge Plane` (tri thức phổ quát, model registry, rules, skills, evals) ≠ `Production Plane` (dữ liệu dự án, story bible, assets, takes, timeline). Dữ liệu phim riêng **không tự chảy sang tri thức công ty** nếu chưa làm sạch & kiểm quyền.
- **7 Cấp độ chưng cất:** `Knowledge → Rules → Skills (S01–S24) → Workflows → Experience → Datasets (11 JSONL) → Model Training (chỉ khi có ROI định lượng; cấm pretrain LLM từ đầu)`.
- **Thang tín nhiệm 6 bậc (`S → E`):** `S` (policy/spec chính thức) → `A` (thực nghiệm nội bộ có evidence) → `B` (paper/giáo trình) → `C` (GitHub repo có code/test) → `D` (YouTube/creator — bắt buộc xác minh) → `E` (tin đồn/marketing — chỉ làm `HYPOTHESIS`).
- **Tách bạch 7 lớp bản quyền:** `Code ≠ Weights ≠ Training Data ≠ Generated Output Terms ≠ Audio ≠ UI Asset ≠ Trademark` (`UNKNOWN` = cấm dùng production & training).
- **Chưng cất Phim/Video Đa Phương Thức (7 bước `A→G`):** Cấm làm kiểu `Whisper → LLM tóm tắt`. Bắt buộc tách `episode→sequence→scene→beat→shot`, trích keyframe adaptive, ghi 22 trường per-shot, tách `observation` vs `inference`, và **không đoán mò model/prompt/lens thật của creator chỉ từ video**.
- **Watchdog 5 nhịp trên `infra/studio-daemon/` sẵn có (không tạo daemon thứ 2):** 5 phút (lease/reconcile) · Hằng ngày (diff nguồn ưu tiên vào queue, không auto-publish) · Hằng tuần (PR release tri thức + regression) · Hằng tháng (rights audit + restore drill) · Event-driven (đổi model, shot lỗi, chạm budget).

### 1.2. Hệ Điều Hành Sản Xuất Phim AI (`SOP V3.0`) — Các Nâng Cấp Vượt Hẳn V2
1. **10 Giai đoạn (`STAGE 01–10`) & 9 Cổng kiểm định cứng (`Gate A → Gate I`):** Mọi cổng chỉ trả `PASS | FAIL | REVIEW | BLOCKED` kèm `manifest_hash + policy_version + evidence_refs`. **Xóa bỏ hoàn toàn quy tắc cũ `"Unsure = PASS"` → bắt buộc `REVIEW / REVIEW_REQUIRED` (`AF-ERR-99`)**.
2. **Gate C Semantic Preprod Lock:** File `>5KB` + cờ `LOCKED` **KHÔNG ĐỦ PASS**; bắt buộc giải mã ảnh thật, kiểm coverage từng entity/shot, hash + approval ký số; đổi asset → tự động đánh `STALE` downstream.
3. **Film World State Engine:** Tách chặt **`STORY ORDER ≠ EDIT ORDER ≠ GENERATION ORDER`** (hỗ trợ render out-of-order, flashback, time jump); tách **`expected_state` (kịch bản)** vs **`observed_state` (take thật đã duyệt)**; cấm nối chuỗi frame vô hạn gây drift tích lũy (phải quay về canonical anchor).
4. **Hậu kỳ Fail-Closed & Selected Take (`T11–T14, T25`):** Cấm chọn file dung lượng nặng nhất làm bản chính; ghép **100% theo `selected_take_id` (`APPROVED`)** + đối soát artifact hash + full log (thiếu log → `BLOCKED`); runtime động `T_master = sum(usable_take) - sum(overlap) + planned_additions` (`±3%`, cấm nhét filler); kiểm nhạc nền thừa bằng audio classifier/stem + nghe thật (không chỉ dựa chữ `"no background music"` trong prompt).
5. **QC Engine 5 Tầng (`Q1–Q5`), 19 mã `FC_*` & Rubric 100 điểm:** Đạt khi tổng **`>= 85`** VÀ **mọi trục áp dụng `>= 70`** + `0` Hard Fail; Calibration chống leakage (`Precision >= 0.90`, `Recall >= 0.85`, chỉ gợi ý auto-retake khi `>= 0.95` + vẫn qua Human Money Gate).
6. **Retake Ladder `L1 → L7` + Stop Rule 2 lần:** Sau **2 lần cùng lỗi** → dừng chẩn đoán gốc (cấm reroll mù); giới hạn `take_limit` trong manifest (VD: `3` lần).
7. **Kinh tế học thực (`Cost_per_approved_minute`):** Tính đủ cả chi phí hardware/điện/labor/failed takes; **master lỗi = `0` phút được duyệt**.
8. **Series Dài Tập 11 Cấp & Scale Gates `S0 → S5`:** Quản trị `Series Bible 10 mục`, `Open Threads Tracker`, `Recap/Spoiler Ledger`, **immutable released episode snapshots (`T22`)**; vượt lần lượt `S0` (25 offline tests `T01–T25`) → `S1` (30–60s) → `S2` (180s) → `S3` (10p) → `S4` (3 tập liền) → `S5` (10 tập). Đẩy xây UI/CMS (`C03`) xuống sau khi 9 runtime engines ổn định.

---

## 2. Tinh Hoa Kỹ Thuật & Tăng Tốc Chưng Cất Từ `crisng95/flowkit` (`Tier C`)

1. **Two-Tier Concurrency + Multi-Profile Chrome Parallel Routing (`AF-ERR-96`):**
   - Tách riêng **Submit Stagger** (gửi lệnh cách nhau `35–45s`) khỏi **Render/Poll** — Google Flow cho phép **render song song 3–5 video cùng lúc** trên 1 tài khoản thay vì chờ từng clip `105s` tuần tự!
   - Kết hợp chạy song song **2 Profile Chrome** (Profile A chạy nửa đầu `1..13`, Profile B chạy nửa sau `14..25` qua `batchesByProject` trong `flow-bridge.js` & `run-dual-turbo.mjs`): cắt thời gian gen 25 cảnh từ **72 phút → ~15–20 phút**!
2. **Pre-Upload Hàng Loạt Toàn Bộ Ảnh Tiền Kỳ (`preupload_assets` — `multiple: true`):**
   - Thay vì upload lẻ từng ảnh trong lúc chạy cảnh (`~11 phút`), gửi 1 phát toàn bộ 18 ảnh Tiền kỳ duy nhất qua `DOM.setFileInputFiles({ nodeId, files: missingFiles })` (~`20–30 giây`), mọi cảnh sau chỉ việc chọn Cache-Hit trong `~2 giây/ảnh`.
3. **Omni 1.2 Flash Linh Hoạt `3–15s` + `360p` Draft (`AF-ERR-100`):**
   - Dùng `360p` test bố cục/chuyển động rẻ trước khi render `720p`; dùng độ dài biến thiên `10–15s` cho cảnh thoại dài/establishing giúp phim 3 phút rút từ `25` clip 8s xuống chỉ còn **`15–18` cảnh**!
4. **Lá Chắn Chống Khóa Nick & Zero-Double-Bill (`AF-ERR-97`):**
   - **Disk Circuit Breaker (`flow_generation_hold.json`):** Gặp `UNUSUAL_ACTIVITY` / hết quota → khóa cứng submit `3600s` (hold ngắn không ghi đè hold dài), cấm retry mù kéo dài thời gian khóa tài khoản!
   - **Guard `"polling timeout"` vs `"not found"`:** Tách biệt lỗi timeout poll khỏi lỗi hết hạn `media_id` (`and "polling timeout" not in err`).
   - **Idempotent Operation Re-Poll:** Lưu `operation_id` sau khi gửi thành công để retry/restart chỉ poll lại chứ không bắn trùng đốt đôi credit.
5. **Contact Sheet `Dynamic Divisor Tiling` Chống Ảo Giác Vision QC (`AF-ERR-98`):**
   - Tính `cols_eff` chia hết số khung để **0 ô trống** trên contact sheet — tránh AI Vision đọc nhầm ô trống màu đen/trắng thành lỗi hỏng khung hình!
6. **FFmpeg 1-Pass Fast-Seek + Stream-Copy Concat (`AF-ERR-96` — Đã Benchmark Thực Tế Tại 1STUDIO):**
   - Đặt `-ss` **TRƯỚC `-i`** (fast input-seek), dùng **`-f concat -safe 0 -c copy`** cho toàn bộ chuỗi Hard Cut (0 giây nén lại!), bật **Intel Quick Sync `h264_qsv`** (hoặc `h264_nvenc`) + **3 worker conform song song** + xuất kèm **Premiere/Resolve FCP7 `.xml` & 3 WAV Stems**.
   - **Kết quả đo thực tế trên tập `BRUNO EP01 V2` (`Intel UHD Graphics 630`):** Thời gian hậu kỳ giảm từ **`976s (16m 16s)` → `322.92s (5m 23s)`** (**nhanh gấp `3.02×`**, `DECODE_EXIT=0`, `-14.09 LUFS`, `1920×1080 24/1 CFR`).

---

## 3. Tinh Hoa Quy Trình Sáng Tạo Từ 2 Kênh YouTube (`Tier D — Cần Benchmark Nội Bộ Khi Áp Dụng`)

### 3.1. Kênh `@dankieft` (Dan Kieft — 25 video công khai, đỉnh 789K & 650K views)
- **Video trụ cột:** `Claude + Blender Is The Best Way To Make AI Videos (650K)`, `Claude + Blender Got Even Better (NEW Method)`, `How To Make Your Own AI Cartoon Show (183K)`, `Stop Wasting Credits on AI Video Generators (157K)`, `Master AI Video Editing in 25 Minutes (184K)`, `Seedance 2.5 Creates Pixar-Level AI Animated Films Easily (99K)`.
- **3 Bài học cốt lõi:**
  1. **Claude + Blender MCP 3D Clay Pre-Vis ("Gray-Box Director Pipeline" — `AF-ERR-100`):** Tách hình học 3D khỏi pixel AI — để Claude điều khiển Blender qua MCP dựng khối xám + quỹ đạo máy quay chính xác (`0` credit), xuất video clay render làm Motion/Camera Reference cho Seedance 2.5 / Omni để triệt tiêu rung/trôi camera.
  2. **Chiến lược Draft-First (`Stop Wasting Credits`):** Luôn test khóa blocking & nhịp dựng ở độ phân giải rẻ (`360p/480p`), chỉ nâng cấp lên `1080p/4K` cho những take thắng cuộc.
  3. **Kỹ thuật Dựng Series Hoạt Hình Pixar (`ZRUpbbZF0_A` / `8gQ6qUmKjHg`):** Dùng thuật ngữ điện ảnh chính xác (*dolly-in, side-tracking, low-angle*) + Multi-Reference Character/Location Sheet + biên tập nhịp chặt trên NLE kết hợp âm nhạc đồng nhất.

### 3.2. Kênh `@zero-to-ai3` (Zero to AI — 22 video công khai, đỉnh 25K views)
- **Video trụ cột:** `Viral Stickman Shorts with Gemini (25K)`, `Viral Animation Channel with Gemini (3.5K)`, `AI Car Transformation with Google Flow`, `AI Ads with ChatGPT & Google Flow`, `Entire AI Serial for FREE`, `Claude AI Motion Graphics + Get Clients`, `Google Vids AI Videos`.
- **3 Bài học cốt lõi cho Thương Mại Hóa Kênh Ngắn & Dịch Vụ (`AF-ERR-101`):**
  1. **Khung Master Prompt 4 Trụ cho Shorts/Reels giữ chân cao:** (a) **Hook hình ảnh 1 giây đầu** + leo thang tò mò + kết vòng lặp (*looping payoff*); (b) Consistency Sheet khóa chặt phong cách; (c) Bảng Shotlist kèm Camera Movement; (d) **Điểm SFX dày đặc trên từng vết cắt** (*whooshes, pops, risers, engine/foley*) + phụ đề nhảy nhấn từ khóa.
  2. **Đa dạng hóa định dạng kiếm tiền chi phí thấp:** Stickman/3D isometric explainer, Biến hình sản phẩm/xe hơi bằng Google Flow Ingredients, AI Serial nhiều tập, UGC Product Ads, và nhận job khách hàng **Claude AI Motion Graphics** (`HyperFrames` / HTML-SVG-Remotion không tốn credit video).
  3. **Kết hợp Google Flow + Google Vids / CapCut:** Luồng sản xuất gọn cho kênh chạy số lượng lớn (Shorts/Reels) song song với dây chuyền phim 3 phút chuẩn điện ảnh.

---

## 4. 6 Mã Lỗi Mới Khóa Cứng (`AF-ERR-96 → AF-ERR-101` / `ENG-ERR-97 → ENG-ERR-102`)
- **`AF-ERR-96 / ENG-ERR-97`:** Chống nghẽn tuần tự `delay > 90s`, upload lẻ từng ảnh & nén CPU 3 lượt — áp dụng **`preupload_assets` + Dual-Profile Turbo (`delay 45s`) + `h264_qsv`/`h264_nvenc` + `-c copy` Hard Cuts + Premiere XML**.
- **`AF-ERR-97 / ENG-ERR-98`:** Cấm retry mù khi `UNUSUAL_ACTIVITY` / hết quota — khóa **Disk Circuit Breaker (`3600s`)**, re-poll idempotent `operation_id`, tách lỗi `"polling timeout"` khỏi `"not found"`.
- **`AF-ERR-98 / ENG-ERR-99`:** Cấm ô trống trên Contact Sheet Vision QC — dùng **`Dynamic Divisor Tiling`**.
- **`AF-ERR-99 / ENG-ERR-100`:** Cấm `"Unsure = PASS"`, cấm chọn file nặng nhất, cấm fail-open — mọi `UNCERTAIN -> REVIEW`, ghép đúng `selected_take_id` (`APPROVED`), **Stop Rule 2 lần cùng lỗi** (`L1–L7`), tính `Cost_per_approved_minute`.
- **`AF-ERR-100 / ENG-ERR-101`:** Khóa **3D Pre-Vis (`Claude + Blender MCP`)** & **Draft-First (`360p/480p`)** + tận dụng độ dài linh hoạt `3–15s` (Omni 1.2 Flash) trước khi đốt credit cao.
- **`AF-ERR-101 / ENG-ERR-102`:** Khóa **Hook 1 giây đầu + SFX Sync theo từng vết cắt + Phụ đề nhấn từ khóa** cho sản phẩm thương mại YouTube/Shorts/Ads.
