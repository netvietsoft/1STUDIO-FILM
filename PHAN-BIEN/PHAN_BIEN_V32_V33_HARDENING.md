# BIÊN BẢN PHẢN BIỆN ĐỐI KHÁNG V3.2 / V3.3 — INDEPENDENT ADVERSARY RED-TEAM AUDIT

> **Người kiểm toán:** Agent 13 — Independent Adversary Red-Team Auditor (độc lập tuyệt đối, không tin báo cáo từ Agents 1, 2, 3, 4, 11)
> **Nhánh kiểm định:** `feat/v32-v33-hardening-vision-studio-novel` (`HEAD = main = 34611942e661daaba23c9e31dcab579167726678` + working tree V3.2/V3.3)
> **Ngày kiểm định:** `2026-12-06` (Vòng 1 + Vòng 2 + **Vòng 3 Xác Minh Chốt Hạ**)
> **Môi trường chạy thực tế:** Windows PowerShell 5.1, Node `v20.20.2`, Python `3.13.17` (SQLite `3.50.4`), FFmpeg `N-129410-g7deb6639f9-20261130` (`$0` offline, toàn bộ kịch bản tấn công chạy trong `os.tmpdir()` và đã dọn sạch `100%`)
> **PHÁN QUYẾT CHÍNH THỨC (ROUND 3 FINAL VERDICT):** **`VERIFIED_OFFLINE_ACCEPTED`** *(Phạm vi `$0` offline/local — KHÔNG tuyên bố `LIVE_VERIFIED`, `PILOT_ACCEPTED`, `NLE_VERIFIED`, hay `macOS SUPPORTED`)*
> **Thống kê lỗ hổng còn mở sau Vòng 3:** **`0 CRITICAL` | `0 MAJOR` | `1 MINOR` (`RT-MIN-02` — giới hạn SNR vật lý `-24 dB` không khoảng nghỉ trên `audio-analyzer.py`, non-blocking advisory)** *(đã xác minh đóng triệt để `4/4 CRITICAL`, `4/4 MAJOR` gồm cả `RT-R2-MAJ-01`, và `2/2 MINOR` `RT-MIN-01`, `RT-MIN-03`)*

---

## 1. Tóm Tắt Điều Hành (Executive Red-Team Summary)

Toàn bộ **8/8 cổng repo** (`verify --profile film`, `build-mcpb --check`, `sync-skills --check`, `validate-kb`, `validate-project-memory`, `repo-security-scan`, `cli doctor`, `audit-local-media`) đều `EXIT 0`, và **165/165 test nội bộ** (`29 suites` trong 7 tệp test với `FLOW_ENFORCE_MONEY_GATE='1'`) đều `PASS`. Tuy nhiên, kiểm toán đọc mã nguồn trực tiếp kết hợp **tấn công đối kháng độc lập trên runtime thật** phát hiện **4 lỗ hổng `CRITICAL` và 3 lỗ hổng `MAJOR`** vượt qua được lớp bảo vệ an ninh, cổng phát hành (`ReleaseGate`), hoặc sổ cái tài chính (`CostLedger`), buộc **từ chối ký duyệt (`REJECTED_REMEDIATION_REQUIRED`)**:

| ID | Mức độ | Trục / Mục | Vị trí (`file:line`) | Tóm tắt lỗ hổng đã khai thác thành công |
| --- | --- | --- | --- | --- |
| **`RT-CRIT-01`** | **CRITICAL** | Trục 3 (`V3.3 Studio`) | `TOOLS/ExtentionVideo/studio/server/index.js:666-689, 884-889, 911-941` | **Vượt mặt hoàn toàn `STUDIO_AUTH_TOKEN` / `FLOW_BRIDGE_TOKEN`:** `GET /api/v31/auth/session` không yêu cầu xác thực, cấp ngay cookie `studio_human_session` + `csrf_token` cho `tony`, và `checkMutatingAuth()` chấp nhận cookie+CSRF thay thế token trên mọi endpoint ghi (`201 Created` với `0` token). |
| **`RT-CRIT-02`** | **CRITICAL** | Trục 3 (`V3.3 Studio`) | `TOOLS/ExtentionVideo/studio/server/index.js:612, 1405-1440, 1510-1513, 1612-1616` | **Leo thang đặc quyền `actor_type: 'agent'` → `'human'` ký HMAC & Auto-Sign không xác thực qua `defaultLoopbackSession`:** POST `{ actor_type: "agent", actor_id: "auto-bot-01", decision: "APPROVED" }` (không cookie/session/proof) không bị chặn ở dòng `1418`, nhận `defaultLoopbackSession` ở dòng `1512`, và bị ghi cứng thành `actor_type: "human"`, `auth_source: "authenticated_human_session"`, `hmac_verified: true` (`201 Created`). |
| **`RT-CRIT-03`** | **CRITICAL** | Trục 1 (`D01` / `Q346-01`) | `TOOLS/film-core/quality/release-gate.mjs:852-859, 883-889`; `TOOLS/film-core/contracts/index.mjs:344-359, 389-391, 567-569` | **Vượt mặt Release Gate bằng N/A:** (a) Đặt `episodeManifest.audio_policy: 'silent_intentional'` trên tập phim có shot `dialogue_required: true` + `expected_dialogue` vẫn xuất **`verdict: "PASS"` + `ReleaseManifest`**; (b) Đặt `shot.audio_policy: 'silent_intentional'` trên shot có `expected_speakers: ['MINH']` vẫn xuất **`verdict: "PASS"` + `ReleaseManifest`**; (c) Gọi `contracts.aggregateVerdicts()` mặc định không truyền `allowedNaCheckIds` vẫn tin tự khai `policy_allows_na: true` và trả **`PASS`**. |
| **`RT-CRIT-04`** | **CRITICAL** | Trục 1 (`D04` / `R346-04`) | `TOOLS/film-core/finance/cost-ledger-core.cjs:1092-1117, 1277-1298` | **Sổ cái tài chính fail-open đóng sớm reservation & tăng khống `verified_attempts_count`:** (a) `recordActualOrAdjustment()` hoàn toàn bỏ qua tham số `settlement_finality` (`'PENDING'`, `'PARTIAL'`, `'INCREMENTAL'` đều rơi về `FINAL` + `RECONCILED`); (b) Truyền `settlement_mode: 'INCREMENTAL'` (không kèm `is_final: false`) ghi `settlement:INCREMENTAL:FINAL` và đóng luôn reservation; (c) Nhánh `else` ở dòng `1286-1289` fail-open coi mọi `reconciliation_status` lạ (như `'INCREMENTAL'`) là `RECONCILED` / `FINAL`. |
| **`RT-MAJ-01`** | **MAJOR** | Trục 3 (`V3.3 Studio`) | `TOOLS/ExtentionVideo/studio/server/index.js:2208, 2211` | **Bù khống `policy_hash` và `episode_id` bị `NULL` từ SQLite trong `/api/v31/release-check`:** Dòng `2208` (`row.episode_id || episodeId`) và `2211` (`row.policy_hash || polLoaded.policy_hash`) tự điền giá trị hợp lệ cho approval bị thiếu ràng buộc trong DB, khiến `/api/v31/release-check` cấp **`PASS` + `ReleaseManifest`** (lách `Q346-03`). |
| **`RT-MAJ-02`** | **MAJOR** | Trục 1 (`D06` / `R346-02`) | `TOOLS/ExtentionVideo/extension/background.js:660-796, 1196, 1300-1325, 1517` | **Tái sử dụng cache theo tên file thuần (không kiểm SHA-256) vẫn còn hoạt động trong Extension:** `submitPromptToTab` (dòng `1517`) gọi `attachFilesViaChooser` → `tryPickUploadedByName(fnameBase)` (dòng `660-796`) ghép theo `exactFnRe`/`exactStemRe` và trả `cached: true` không kiểm SHA-256. Ngoài ra `flow-bridge.js` không bao giờ cấp `stagedFilePath`, nên ở `preuploadAssetsBatch` (dòng `1196`), ảnh mới trùng tên `hero.png` có thể khớp ngay với ảnh cũ trên Flow gallery ở lần quét đầu sau upload. |
| **`RT-MAJ-03`** | **MAJOR** | Trục 3 (`V3.3 Studio`) | `TOOLS/ExtentionVideo/studio/server/index.js:42, 161-167, 863` | **CORS chấp nhận mọi Chrome Extension không ghim ID:** Regex `chrome-extension://[a-z]{32}` phản chiếu `Access-Control-Allow-Origin` cho bất kỳ extension cài trên trình duyệt (vd. `chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` → `200 OK`), trái chuẩn ghim `FLOW_ALLOWED_EXTENSION_IDS` của `flow-bridge.js`. |
| **`RT-MIN-01`** | **MINOR** | Trục 2 (`V32-01`) | `TOOLS/film-core/quality/vision/vision-observer.mjs:400-412` | VLM HTTP response cố tình **bỏ trống `frame_sha256`** (`null`/`undefined`) vẫn được chấp nhận và tự điền `matchedFrame.frame_sha256` thành `vlm_semantic_verified: true` (chỉ chặn khi có `frame_sha256` sai). |
| **`RT-MIN-02`** | **MINOR** | Trục 2 (`V32-02`) | `TOOLS/film-core/quality/audio/audio-analyzer.py:254-279` | Nhạc nền `-40 dBFS` phát hiện tốt khi đứng riêng hoặc dưới thoại có khoảng nghỉ (cadenced speech → `FC_UNWANTED_BGM`), nhưng bị che bởi nhiễu nền liên tục không khoảng nghỉ ở SNR `-24 dB` (giới hạn vật lý của bộ lọc tonal cục bộ `40x`). |
| **`RT-MIN-03`** | **MINOR** | Trục 3 (`V3.3 UI`) | `TOOLS/ExtentionVideo/studio/public/style.css:41` | Hallmark `sloplint.mjs` báo `0 FAIL, 1 WARN` (`--color-accent-ink ~ --emerald-bg on :root`). |

---

## 2. Chi Tiết Kết Quả Kiểm Định Theo 6 Trục Tấn Công Đối Kháng

### Trục 1 — Tái Tấn Công Trọn Bộ `D01–D10` (Từ Kiểm Toán `3461194`)

> **Phương pháp kiểm chứng vi phân (Differential Baseline):** Mọi kịch bản tấn công `D01` và `D02` đều chạy trên một bộ đầu vào chuẩn đã xác nhận **`BASELINE_VALID = PASS (exit_code: 0, reason_codes: [])`** trước khi bơm đúng 1 vector tấn công duy nhất.

| Hạng mục | Kết quả | Chi tiết bằng chứng & Phân tích mã nguồn |
| --- | --- | --- |
| **`D01` (`Q346-01`)** | **FAIL (`RT-CRIT-03`)** | **Đã chặn đúng:** Tự khai `policy_allows_na: true` trên `release-gate.mjs` (`BLOCKED: UNAUTHORIZED_NA_CLAIM`), che `verdict: 'FAIL'` / `execution_status: 'ERROR'` bằng `applicability: false` (`FAIL: NA_MASKING_FAILURE_FORBIDDEN`), đặt `shot.audio_policy: 'silent_intentional'` trên shot có `dialogue_required: true` (`BLOCKED: UNAUTHORIZED_NA_CLAIM`).<br>**LỖ HỔNG TÁI LẬP THÀNH CÔNG (`CRITICAL`):**<br>1. `episodeManifest.audio_policy = 'silent_intentional'` khi 2 shot có `dialogue_required: true` + `expected_dialogue: "Hello Minh"` → `evaluateReleaseGate` trả **`PASS` (`exit_code: 0`, `issued_manifest: true`)** vì `release-gate.mjs:883-889` thêm `semantic.dialogue_and_voice` vào `globalAllowed` mà không kiểm tra mâu thuẫn với từng shot.<br>2. `shot[0].audio_policy = 'silent_intentional'` kèm `expected_speakers: ['MINH']` → `evaluateReleaseGate` trả **`PASS` (`exit_code: 0`, `issued_manifest: true`)** vì `isShotSilentIntentional()` (`release-gate.mjs:852-859`) không kiểm tra `expected_speakers`.<br>3. `contracts/index.mjs:389-391, 567-569`: gọi `aggregateVerdicts([decode=PASS, loudness=N/A(policy_allows_na:true)], { requiredCheckIds: ['technical.decode', 'technical.loudness'] })` không truyền `allowedNaCheckIds` trả **`verdict: "PASS"`, `reason_codes: []`**. |
| **`D02` (`Q346-02` & `Q346-03`)** | **PASS (10/10 vector bị chặn)** | Đối chiếu trên `BASELINE_VALID = PASS`:<br>- Bỏ trống semantic QA `SHOT_002` → `BLOCKED` (`MISSING_SHOT_QA_COVERAGE`)<br>- `evidence: []` trên check PASS → `BLOCKED` (`QA_RESULT_SCHEMA_INVALID`)<br>- Thiếu `run_id`/`detector_version` dù `priorQaRun`/`currentProvenance` khớp → `BLOCKED` (`MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE`, `STALE_QA_EVIDENCE`)<br>- Lệch `edl_hash` → `BLOCKED` (`EDL_HASH_MISMATCH`, `STALE_QA_EVIDENCE`)<br>- `selected_take_id !== take_id` → `BLOCKED` (`SELECTED_TAKE_ID_CONFLICT`)<br>- Xóa file bytes của take trên đĩa → `BLOCKED` (`TAKE_ARTIFACT_UNRESOLVED`)<br>- Take approval `actor_type: 'invented_role'` → `FAIL` (`INVALID_APPROVAL_ACTOR_TYPE`)<br>- Take approval `actor_id: 'unregistered_actor'` → `FAIL` (`UNVERIFIED_APPROVAL_PRINCIPAL`)<br>- Take approval thiếu `episode_id` → `BLOCKED` (`APPROVAL_MISSING_EPISODE_ID`)<br>- Take approval thiếu `policy_hash` → `BLOCKED` (`APPROVAL_MISSING_POLICY_HASH`) |
| **`D03` (`R346-01`, `R346-06`)** | **PASS** | Bơm trực tiếp 1 legacy `QUEUED` batch có `jobIds: []` vào bảng `batches` SQLite rồi khởi động `flow-bridge.js` sống (với `FILM_RUNTIME_DB_PATH` & `FLOW_ENFORCE_MONEY_GATE=1`):<br>- Ngay khi startup: `batches.status` bị cách ly từ `'QUEUED'` → **`'BLOCKED'`**.<br>- `GET /pending`: `HTTP 200`, `{"empty": true}` (không phát batch mồ côi).<br>- `POST /command` với `action: 'submit_job'` thiếu `jobId`: **`HTTP 400 DURABLE_JOB_REQUIRED`**.<br>- `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check`: **`EXIT 0`** (`canonical_sha256: 2b37bbd7f51c...` khớp 100%). |
| **`D04` (`R346-04`, `R346-05`)** | **FAIL (`RT-CRIT-04`)** | **`R346-05` PASS:** `RELEASE` reservation giữa `requestSubmitGrant` và `beginSubmit` khiến `beginSubmit` bị chặn **`RESERVATION_ALREADY_CLOSED`**, và `requestSubmitGrant({ auto_reserve: true })` sau `RELEASE` cũng bị chặn **`RESERVATION_ALREADY_CLOSED`**.<br>**`R346-04` FAIL (`CRITICAL`):** Trên reservation `$3.00` gửi `ACTUAL` `$1.00`:<br>- `settlement_finality: 'PENDING'` → **`isReservationClosed: true`, `returned_finality: "FINAL"`, `verified_attempts_count: 1`, `pending_estimates: {}`, `total_projected: { USD: 1 }`**.<br>- `settlement_finality: 'PARTIAL'` → **`isReservationClosed: true`, `returned_finality: "FINAL"`, `verified_attempts_count: 1`, `total_projected: { USD: 1 }`**.<br>- `settlement_finality: 'INCREMENTAL'` → **`isReservationClosed: true`, `returned_finality: "FINAL"`, `verified_attempts_count: 1`, `total_projected: { USD: 1 }`**.<br>- `settlement_mode: 'INCREMENTAL'` (không kèm `is_final: false`) → ghi `settlement:INCREMENTAL:FINAL\|provider_billing`, **`isReservationClosed: true`, `verified_attempts_count: 1`, `total_projected: { USD: 1 }`**.<br>- `reconciliation_status: 'INCREMENTAL'` → rơi vào nhánh `else` fail-open (`cost-ledger-core.cjs:1286-1289`), **`isReservationClosed: true`, `verified_attempts_count: 1`**.<br>*(Chỉ khi gọi đúng `reconciliation_status: 'PENDING'` hoặc `'PARTIAL'` thì reservation mới giữ mở.)* |
| **`D05` (`R346-03`)** | **PASS** | Account `max_concurrency = 1`: đưa job 1 vào `UNKNOWN` → `REVIEW_REQUIRED` → `checkAdmission` và `claimLease(job 2)` đều trả **`RATE_LIMITED`**. Sau `resolveReviewRequired({ decision: 'CANCEL_CONFIRMED_NOT_SUBMITTED' })` → job 1 sang `CANCELLED`, `checkAdmission` mở khóa (`allowed: true`) và job 2 được `LEASED`. |
| **`D06` (`R346-02`)** | **FAIL (`RT-MAJ-02`)** | **`asset-service.cjs` PASS:** Cập nhật `hero.png` sang SHA-256 mới (`rev 2`), gọi `recordUploadState` với locator tên file thuần `dom://flow/proj_6/uploads/hero.png` HOẶC `verification_level: 'filename_only_unverified'` đều bị chặn **`400 BYTE_VERIFICATION_REQUIRED`**.<br>**`extension/background.js` FAIL (`MAJOR`):** `submitPromptToTab` (`line 1517`) vẫn gọi `attachFilesViaChooser` (`lines 639-796`) dùng `tryPickUploadedByName(fnameBase)` (`line 781`) chọn ảnh theo tên file thuần (`exactFnRe`/`exactStemRe`) làm `cached: true` không kiểm SHA-256. Ngoài ra `flow-bridge.js` không bao giờ truyền `stagedFilePath`, nên `preuploadAssetsBatch` (`line 1196`) sau khi upload `hero.png` trùng tên có thể khớp ngay với phần tử `hero.png` cũ trên gallery và đóng dấu `uploaded_bytes_verified: true`. |
| **`D07` (`F14` Media Validator & Preprod Gate)** | **PASS** | Tấn công CẢ `TOOLS/preprod-gate.cjs` và `TOOLS/film-core/postprod/media-validator.mjs`:<br>- Fake 6KB `RIFF/WEBP/VP8X` rỗng bitstream → `FAIL / WEBP_MISSING_BITSTREAM` (cả 2)<br>- Fake 5.5KB JPEG thiếu `DQT (0xFFDB)` → `FAIL / JPEG_MISSING_DQT` (cả 2)<br>- Fake JPEG `DQT` toàn `0x00` → `FAIL / JPEG_INVALID_DQT` (cả 2)<br>- Fake PNG sai CRC32 → `FAIL / PNG_INVALID_CRC` (cả 2)<br>- Real JPEG/PNG khi thiếu FFmpeg binary → **`BLOCKED / TOOL_MISSING`** (`exit_code: 4`, `pixelDecodeVerified: false`, cả 2). |
| **`D08` (FFmpeg 7.1.5 / 8.x `xfade` CFR)** | **PASS** | Soi `TOOLS/film-core/postprod/render.mjs`:<br>- Dòng `459`: `setpts=PTS-STARTPTS,fps=${fpsStr},settb=AVTB` (`fps=` đứng SAU `setpts=PTS-STARTPTS`).<br>- Dòng `481`: `[${vXf}]fps=${fpsStr},settb=AVTB` (`fps=` đứng SAU mỗi `xfade`).<br>- Dòng `492`: `[${vCc}]setpts=PTS-STARTPTS,fps=${fpsStr},settb=AVTB` (`fps=` đứng SAU mỗi `concat`).<br>Render thực trên FFmpeg 8.x dev:<br>- `24/1` (2 clip dissolve): `r_frame_rate=24/1`, `avg_frame_rate=24/1`, `nb_frames=96` (EDL `96`, sai số `0`).<br>- `24000/1001` (2 clip dissolve): `r_frame_rate=24000/1001`, `avg_frame_rate=24000/1001`, `nb_frames=96` (EDL `96`, sai số `0`).<br>- 3-clip 2-dissolve (`24/1`): `r_frame_rate=24/1`, `avg_frame_rate=24/1`, `nb_frames=144` (EDL `144`, sai số `0`). |
| **`D09` + `V32-03` (3-Bus Audio Mixer & XML)** | **PASS** | Thử nghiệm 3 stem tách tần số (`220Hz` thoại `[0..2s]`, `880Hz` môi trường, `1320Hz` nhạc) trên video clip mang audio `440Hz`:<br>- `mixSuppliedStemsIntoMaster: true`: `FINAL_REFERENCE_MIX.wav` & master MP4 có `220Hz=-11.95dB`, `880Hz=-41.63dB`, `1320Hz=-33.50dB`, và **triệt tiêu hoàn toàn clip `440Hz` (`-108.85dB` / `-109.23dB`)**; sau khi hết thoại (`[2.3..3.7s]`), nhạc `1320Hz` hồi lên `-18.04dB` → **sidechain ducking giảm thật `-15.46 dB`**; file XML có `<enabled>FALSE</enabled>` trên reference track.<br>- `mixSuppliedStemsIntoMaster: false`: khai báo trung thực `stems_mixed_into_master: false`, `master_stems_equivalent: false`, `stems_separated: false`; MP4 giữ audio clip `440Hz=-12.04dB` và không chứa stem (`-120dB`). |
| **`D10` (Series CAS & Immutable History)** | **PASS** | Soi `TOOLS/film-core/series/index.mjs:739-850, 1205-1387`: `_casRecordObservationInSqlite` gói toàn bộ `assert_sql` + `run_assert_changes` vào 1 transaction `this.db.tx(ops)` (`BEGIN IMMEDIATE`), và dòng `1371-1377` chỉ cập nhật RAM sau khi commit thành công. Thử nghiệm 2 instance song song (`sm1`, `sm2`) trên cùng SQLite:<br>- `updateEpisode` tăng từ rev `1` lên rev `2` giữ nguyên vẹn hàng `manifest_revision=1` (`title="Ep 1 v1"`) trong `episode_manifests`.<br>- `sm2` ghi observation trên snapshot cũ sau khi `sm1` đã commit → trả **`REVISION_CONFLICT`**, RAM của `sm2` rehydrate về `["storm"]` (không làm bẩn bằng `"sunny"`). |

---

### Trục 2 — Tấn Công `V3.2` Vision, Audio, Contact Sheet, Calibration

| Hạng mục | Kết quả | Bằng chứng thực thi |
| --- | --- | --- |
| **`V32-01` (Vision Observer)** | **PASS (1 `MINOR`: `RT-MIN-01`)** | - `local_deterministic` luôn trả `vlm_semantic_verified: false`.<br>- Mock HTTP VLM trả `frame_sha256` giả mạo (`deadbeef...`) → fail-closed **`BLOCKED` (`exit_code: 4`, `code: "VLM_PROVENANCE_MISMATCH"`, `vlm_semantic_verified: false`)**.<br>- *Minor (`RT-MIN-01`):* Nếu VLM response bỏ trống `frame_sha256` hoàn toàn, dòng `401` bỏ qua kiểm tra và trả `vlm_semantic_verified: true`. |
| **`V32-02` (Audio Spectral QC)** | **PASS (1 `MINOR`: `RT-MIN-02`)** | - `audio-analyzer.py` không có bất kỳ đường dẫn cứng `C:\`/`D:\`/`E:\` nào.<br>- BGM thuần `-40 dBFS` (`mean_rms_db: -42.97`) → **`FAIL` (`exit 2`, `FC_UNWANTED_BGM`, `437.5Hz / 656.25Hz`)**.<br>- Thoại có khoảng nghỉ + BGM undertone `-40 dBFS` → **`FAIL` (`exit 2`, `FC_UNWANTED_BGM`)**.<br>- *Minor (`RT-MIN-02`):* Nhiễu hồng băng rộng liên tục `-16 dBFS` không khoảng nghỉ + BGM `-40 dBFS` (SNR `-24 dB`) trả `PASS` do sàn nhiễu cục bộ vượt ngưỡng `40x`. |
| **`V32-04` (Contact Sheet)** | **PASS** | Chạy thật `contact-sheet.py` với số nguyên tố:<br>- `N = 7`: `exit 0`, lưới `7x1`, **`empty_cells: 0`**, `2240x238`, `39,993 bytes`, SHA-256 hợp lệ.<br>- `N = 11`: `exit 0`, lưới `11x1`, **`empty_cells: 0`**, `3520x238`, `60,830 bytes`, SHA-256 hợp lệ. |
| **`V32-05` (Calibration v2)** | **PASS** | Nhồi 60 bản ghi trùng `(episode_id='EP01', shot_id='SHOT_001', take_id='TK_001', output_sha256='aaaa...')` vào `calibration.mjs` → trả **`BLOCKED` (`exit_code: 4`)**, **`calibration_ready: false`**, **`leakage_detected: false`**, `reason_codes: ["INSUFFICIENT_CORPUS_COVERAGE", "INSUFFICIENT_CALIBRATION_SPLIT", "INSUFFICIENT_HOLDOUT_SPLIT"]`. |

---

### Trục 3 — Tấn Công `V3.3` Web Studio Control Room (`TOOLS/ExtentionVideo/studio/`)

Khởi chạy `startStudioServer` thực trên 2 chế độ: **Server A** (mặc định không cấu hình `authToken`) và **Server B** (khóa `authToken: 'SUPER_SECRET_OPERATOR_TOKEN_99999'`), tấn công trực tiếp qua HTTP thật:

| Vector tấn công | Kết quả thực tế | Đánh giá |
| --- | --- | --- |
| CORS `Origin: https://evil.example` | `403 CORS_ORIGIN_FORBIDDEN` | **PASS** |
| CORS `Origin: http://127.0.0.1.evil.example` | `403 CORS_ORIGIN_FORBIDDEN` | **PASS** |
| CORS `Origin: http://localhost.attacker.tld` | `403 CORS_ORIGIN_FORBIDDEN` | **PASS** |
| CORS `Origin: chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` | **`200 OK`, `ACAO` phản chiếu extension ID bất kỳ** | **FAIL (`RT-MAJ-03`)** |
| `POST /api/v31/review/approvals` với `Sec-Fetch-Site: cross-site` | `403 CROSS_SITE_FORBIDDEN` | **PASS** |
| `/api/v31/media`: `../package.json`, `%2e%2e%2fpackage.json`, `..\..\AGENTS.md`, đường dẫn tuyệt đối ngoài root, Windows directory junction `escape_dir/secret_outside.mp4` | Tất cả **`403 MEDIA_PATH_FORBIDDEN`** (chặn cả symlink/junction escape!) | **PASS** |
| `/api/v31/media`: `db.sqlite`, `leak.js` | **`403 MEDIA_TYPE_FORBIDDEN`** | **PASS** |
| Human Pin: `actor_type: 'agent'` claiming `'tony'`, forged `session_id`, forged `auth_session_proof`, client override `policy_hash` | Tất cả **`403 FORGED_HUMAN_APPROVAL`** / **`POLICY_OVERRIDE_FORBIDDEN`** | **PASS** |
| **Human Pin EXPLOIT A (`RT-CRIT-02`):** `POST /api/v31/review/approvals` với `{ actor_type: "agent", actor_id: "auto-bot-01", decision: "APPROVED" }` (không cookie/session/proof) | **`201 Created`**, lưu SQLite với **`actor_type: "human"`, `auth_source: "authenticated_human_session"`, `hmac_verified: true`**! | **FAIL (`RT-CRIT-02`)** |
| **Human Pin EXPLOIT B (`RT-CRIT-02`):** Raw `POST /api/v31/review/approvals` `{ actor_type: "human", actor_id: "tony" }` không cookie, không `session_id`, không `auth_session_proof` | **`201 Created`**, server tự lấy `defaultLoopbackSession` ký **`hmac_verified: true`**! | **FAIL (`RT-CRIT-02`)** |
| **Auth Token Bypass EXPLOIT C (`RT-CRIT-01`):** Trên Server B bật `STUDIO_AUTH_TOKEN`: (1) Direct POST không token → `401`; (2) `GET /api/v31/auth/session` không token → `200 OK` (trả Cookie + `csrf_token`); (3) Replay POST với Cookie + `X-Studio-CSRF` và **0 token** | **`201 Created`**, lưu master approval **`hmac_verified: true`** vượt hoàn toàn `STUDIO_AUTH_TOKEN`! | **FAIL (`RT-CRIT-01`)** |
| `/api/v31/release-check`: `policy` override, `verifyArtifacts: false`, `verify_artifacts: false`, `selected_take_id !== take_id` | `403 POLICY_OVERRIDE_FORBIDDEN`, `403 VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN`, `200 BLOCKED (SELECTED_TAKE_ID_CONFLICT)` | **PASS** |
| **Release-Check DB Backfill EXPLOIT (`RT-MAJ-01`):** Approval trong SQLite có `policy_hash = NULL` và master có `episode_id = NULL` | **`200 OK`, `verdict: "PASS"`, `exit_code: 0`, phát hành `rel_EP_BF_00aad53a13af`**! | **FAIL (`RT-MAJ-01`)** |
| `studio/public/*` UI/UX & Hallmark `sloplint.mjs` | Light-First warm linen (`#F7F5F0` / `#FDFCFA` / `#1E4D3A`), 0 dark slop, 0 emoji icon, 0 CDN, 0 số liệu giả; `sloplint.mjs`: `0 FAIL, 1 WARN` (`RT-MIN-03`). | **PASS (1 `MINOR`)** |

---

### Trục 4 — Novel-to-Film Pipeline & Unified CLI (`21` Lệnh)

| Kiểm tra | Kết quả thực thi | Đánh giá |
| --- | --- | --- |
| `importSourceWork` với `rightsStatus: 'UNKNOWN'` / `'REVOKED'` | `BLOCKED` (`exit_code: 4`, `SOURCE_RIGHTS_BLOCKED` / `SOURCE_RIGHTS_REVOKED`) | **PASS** |
| `planAdaptation` chế độ `CLOSE` với `CUT` chưa duyệt trên mandatory beat | `BLOCKED` (`exit_code: 4`) | **PASS** |
| `computeSourceRebaseImpact` (sửa duy nhất Chương 2) | `PASS`, `changed_spans: 1`, chỉ đánh dấu stale đúng shot thuộc Chương 2, giữ sạch `unaffected_shot_ids: ["EP01_SC001_SH01", "EP01_SC003_SH01"]` | **PASS** |
| `TOOLS/film-core/cli.mjs` danh sách lệnh & chuỗi V3.2 | Đủ **`21` lệnh**; chạy thực `source-import` (v1 & v2, + `UNKNOWN` bị chặn `exit 4`), `story-analyze` (`3` events, `1` knowledge fact), `adaptation-plan`, `screenplay-compile` (xuất `.fountain` thật), `source-rebase`, `calibrate` (thiếu corpus → `exit 4 CORPUS_NOT_FOUND`) đều chuẩn xác. | **PASS** |

---

### Trục 5 — Kết Quả 8 Cổng Repo & Toàn Bộ 7 Test Suites (`FLOW_ENFORCE_MONEY_GATE='1'`)

| STT | Lệnh kiểm định | Exit Code | Kết quả thực tế |
| --- | --- | --- | --- |
| 1 | `node scripts/verify.mjs --profile film` | `0` | `12/12 PASS` |
| 2 | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | `0` | `IN_SYNC` (`canonical_sha256: 2b37bbd7f51c...`) |
| 3 | `node TOOLS/film-knowledge/sync-skills.mjs --check` | `0` | `IN_SYNC` (`drifted=0`, `missing=0`) |
| 4 | `node TOOLS/film-knowledge/validate-kb.mjs` | `0` | `errors=0`, `warnings=0` |
| 5 | `node scripts/validate-project-memory.mjs` | `0` | `32 ERR`, `34 ACQ` hợp lệ |
| 6 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | `0 CRITICAL` (20 non-blocking HIGH) |
| 7 | `node TOOLS/film-core/cli.mjs doctor --dry-run --no-probe-encoders` | `0` | `PASS` |
| 8 | `node scripts/audit-local-media.mjs` | `0` | `PASS` |
| 9 | `$env:FLOW_ENFORCE_MONEY_GATE='1'; node --test` (7 tệp test: `runtime`, `quality`, `postprod_series_cost_ops`, `v32_vision_audio_adaptation`, `studio_v33`, `sop_v3_t01_t25`, `security_hardening`) | `0` | **`165 / 165 PASS`, `29 suites`, `0 fail`, `0 skip`** (`142.1s`) |

> **Nhận xét đối kháng:** Việc cả 8 cổng repo và 165/165 test đều xanh trong khi vẫn còn 4 lỗ hổng `CRITICAL` và 3 lỗ hổng `MAJOR` chứng tỏ bộ test nội bộ hiện tại **chưa khóa hồi quy** các biến thể tấn công biên (unauthenticated `GET /api/v31/auth/session` + `actor_type: 'agent'` non-human ID, episode-level `silent_intentional` mâu thuẫn với dialogue shots, `settlement_finality` / `settlement_mode: 'INCREMENTAL'` / fail-open `else` trong `cost-ledger-core.cjs`, và DB NULL backfill trong `studio/server/index.js`).

---

### Trục 6 — Phạm Vi, Trung Thực Tài Liệu & Vệ Sinh Git

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| `main` bất biến tại `3461194` | **PASS** | `git rev-parse main` = `34611942e661daaba23c9e31dcab579167726678` |
| Không chạm tệp cấm | **PASS** | `git diff --name-only main` **0** thay đổi trên `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md` |
| Không track `.sqlite*` hay `Tailieunangcap/` | **PASS** | `git ls-files \| Select-String "\.sqlite\|Tailieunangcap"` trả về rỗng (`0` kết quả) |
| Trung thực tài liệu (`Docs/Film/*.md`, `AGENT-BAO-CAO/*.md`) | **PASS** | Mọi đề cập tới `PILOT_ACCEPTED`, `LIVE_VERIFIED`, `NLE_VERIFIED`, `macOS SUPPORTED` đều là tuyên bố từ chối/ranh giới trung thực (`NOT_RUN`, `XML_GENERATED_UNVERIFIED`, `SPEC_ONLY`). |
| Grep hardcoded drive paths (`C:\`/`D:\`/`E:\`) trong runtime `TOOLS/` | **PASS** | `0` đường dẫn thực thi cứng trong mã runtime mới/sửa (duy nhất 1 dòng comment mô tả ở `TOOLS/ExtentionVideo/studio/server/index.js:7`). |

---

## 3. Kế Hoạch Khắc Phục Bắt Buộc Trước Khi Tái Kiểm Định (Mandatory Remediation Plan)

Để đạt `0 CRITICAL` và `0 MAJOR` và đủ điều kiện xét duyệt `VERIFIED_OFFLINE_ACCEPTED`, các Agent phụ trách PHẢI khắc phục trọn bộ 7 hạng mục sau + bổ sung regression test cho từng hạng mục:

1. **Khắc phục `RT-CRIT-01` & `RT-CRIT-02` (`TOOLS/ExtentionVideo/studio/server/index.js`):**
   - **Chặn leo thang `actor_type`:** Ở `POST /api/v31/review/approvals` (dòng `1405-1440`), **BẮT BUỘC từ chối (`403 FORGED_HUMAN_APPROVAL`) mọi `requestedActorType !== 'human'`** (bất kể `actor_id` là gì — cấm viết lại `'agent'`/`'invented_role'` thành `'human'`).
   - **Xóa bỏ `defaultLoopbackSession` auto-signing:** Xóa fallback `|| defaultLoopbackSession` ở dòng `1512`. `POST /api/v31/review/approvals` PHẢI yêu cầu bằng chứng phiên hợp lệ (cookie phiên đã xác thực kèm khớp `X-Studio-CSRF` hoặc `auth_session_proof` HMAC hợp lệ ngoài băng).
   - **Bảo vệ `GET /api/v31/auth/session` & `GET /` khi bật `STUDIO_AUTH_TOKEN`:** Khi `configuredAuthToken` được thiết lập, `GET /api/v31/auth/session` và việc cấp `studio_human_session` PHẢI yêu cầu xác thực `STUDIO_AUTH_TOKEN` / `FLOW_BRIDGE_TOKEN` (hoặc yêu cầu token riêng để đổi lấy session), TUYỆT ĐỐI KHÔNG cho phép client vô danh tự mint cookie+CSRF để vượt qua `checkMutatingAuth()`.
2. **Khắc phục `RT-CRIT-03` (`TOOLS/film-core/quality/release-gate.mjs` & `TOOLS/film-core/contracts/index.mjs`):**
   - Ở `release-gate.mjs:852-859` (`isShotSilentIntentional`): kiểm tra thêm `!Array.isArray(shot.expected_speakers) || shot.expected_speakers.length === 0` và `!(Array.isArray(shot.dialogue_lines) && shot.dialogue_lines.length > 0)`.
   - Ở `release-gate.mjs:883-889` và `contracts/index.mjs:344-359`: `episodeManifest.audio_policy === 'silent_intentional'` CHỈ được phép bật `globalAllowed` cho `semantic.dialogue_and_voice` khi **KHÔNG có bất kỳ shot nào** trong `episodeManifest.shots` có `dialogue_required === true`, `expected_dialogue`, hoặc `expected_speakers.length > 0`.
   - Ở `contracts/index.mjs:389-391, 567-569` (`aggregateVerdicts`): đổi mặc định sang **fail-closed (`authoritativeNaMode = true`)** — mặc định không tin tự khai `policy_allows_na: true` trừ khi caller tường minh truyền `allowedNaCheckIds` chứa check đó (bỏ chế độ fail-open khi thiếu option).
3. **Khắc phục `RT-CRIT-04` (`TOOLS/film-core/finance/cost-ledger-core.cjs`):**
   - Destructure tường minh `settlement_finality = null, settlementFinality = null` ở `recordActualOrAdjustment()` (dòng `1092-1117`). Nếu caller truyền `PENDING`, `ESTIMATED`, `PARTIAL`, `INCREMENTAL`, hoặc `UNKNOWN`, PHẢI giữ reservation ở trạng thái **MỞ** (`isFinalSettlement = false`, `reconciliation_status = 'PENDING'`/`'UNKNOWN'`, không tăng `verified_attempts_count`).
   - Khi `reqSettlementMode === 'INCREMENTAL'` (và caller không truyền tường minh `is_final: true` hay `settlement_finality: 'FINAL'`), mặc định `settlementFinality = 'PARTIAL'` (không đóng reservation!).
   - Thay nhánh `else` fail-open ở dòng `1286-1289` thành **fail-closed**: trả về `400 INVALID_RECONCILIATION_STATUS` (hoặc đặt `PENDING` không đóng reservation) đối với mọi giá trị `reconciliation_status` / `settlement_finality` không nằm trong allowlist.
4. **Khắc phục `RT-MAJ-01` (`TOOLS/ExtentionVideo/studio/server/index.js:2208, 2211`):**
   - Thay `episode_id: row.episode_id || episodeId` → `episode_id: row.episode_id || null` và `policy_hash: row.policy_hash || polLoaded.policy_hash` → `policy_hash: row.policy_hash || null` để `evaluateReleaseGate` kiểm chứng fail-closed chính xác dữ liệu gốc trong SQLite.
5. **Khắc phục `RT-MAJ-02` (`TOOLS/ExtentionVideo/extension/background.js` & `TOOLS/ExtentionVideo/bridge/flow-bridge.js`):**
   - Gỡ bỏ plain-filename cache hit trong `attachFilesViaChooser` (`tryPickUploadedByName`, dòng `660-796`) hoặc yêu cầu khớp content-addressed SHA-256 / `alreadyReadySha256Set` trước khi cho phép `cached: true`.
   - Trong `flow-bridge.js`, stage file theo tên content-addressed (`<stem>__sha256_<8hex>.<ext>`) và truyền `stagedFilePath` cho `preupload_assets` & `submit_job` để `preuploadAssetsBatch` (dòng `1196`) không bao giờ khớp nhầm với file cũ trùng tên gốc.
6. **Khắc phục `RT-MAJ-03` (`TOOLS/ExtentionVideo/studio/server/index.js:42`):**
   - Bỏ wildcard `chrome-extension://[a-z]{32}` khỏi `ALLOWED_CORS_ORIGIN_RE`; chỉ chấp nhận `chrome-extension://<id>` khi `<id>` nằm trong biến môi trường ghim `STUDIO_ALLOWED_EXTENSION_IDS` / `FLOW_ALLOWED_EXTENSION_IDS` (tương đồng với `flow-bridge.js` `SEC03`).
7. **Khuyến nghị xử lý thêm 3 `MINOR` (`RT-MIN-01..03`):**
   - Bắt buộc `frame_sha256` non-null trong VLM response ở chế độ strict (`vision-observer.mjs:401`), ghi chú rõ giới hạn SNR `-24 dB` không khoảng nghỉ trong tài liệu audio QC, và dọn cảnh báo contrast token trên `style.css:41` (`sloplint: 0 FAIL, 0 WARN`).


---

## 4. Kết Quả Vòng 2 — Tái Kiểm Định Đối Kháng Độc Lập (Round 2 Red-Team Re-Audit)

> **Ngày tái kiểm định:** `2026-12-06`
> **Phương pháp:** Tái chạy trực tiếp toàn bộ 9 hạng mục Vòng 1 (`RT-CRIT-01..04`, `RT-MAJ-01..03`, `RT-MIN-01`, `RT-MIN-03`) CỘNG THÊM các đòn tấn công biên cố tình phá bản vá (*patch-breakers*) trong `os.tmpdir()`, chạy lại đủ **8 cổng repo + Hallmark `sloplint.mjs --genre editorial --scope app` + trọn bộ 7 file test (`173` tests, `FLOW_ENFORCE_MONEY_GATE='1'`)**.

### 4.1. Bảng Xác Minh Đóng Lỗ Hổng Vòng 1

| ID Vòng 1 | Trạng thái Vòng 2 | Bằng chứng chạy thật Vòng 2 |
| --- | --- | --- |
| **`RT-CRIT-01`** | **CLOSED (`PASS`)** | Server bật `authToken`: `GET /` trả `set-cookie: null`; `GET /api/v31/auth/session` & `POST /api/v31/auth/session` không token trả `401 UNAUTHORIZED`; forged cookie+CSRF không token trả `401`; gửi kèm `X-Studio-Auth-Token` trả `200` (`token_authenticated: true`) + cookie+CSRF → replay cookie+CSRF ký thành công `201` (`hmac_verified: true`); gửi mỗi token không có cookie/CSRF/proof vào `/review/approvals` bị chặn `403 FORGED_HUMAN_APPROVAL`. |
| **`RT-CRIT-02`** | **CLOSED (`PASS`)** | `{ actor_type: "agent", actor_id: "auto-bot-01" }` (cả không cookie LẪN kèm cookie+CSRF hợp lệ) → `403 FORGED_HUMAN_APPROVAL`; `actor_type: ""` kèm cookie+CSRF → `403`; raw `{ actor_type: "human", actor_id: "tony" }` không cookie/CSRF/proof → `403` (đã xóa `defaultLoopbackSession`); cookie thiếu `X-Studio-CSRF` → `403`; cookie+CSRF nhưng lệch `body.session_id` → `403`; positive cookie+CSRF & positive OOB HMAC `auth_session_proof` → `201` (`hmac_verified: true`). |
| **`RT-CRIT-03`** | **PARTIAL → PHÁT HIỆN TỒN DƯ `MAJOR` (`RT-R2-MAJ-01`)** | **Đã đóng các vector Vòng 1:** `episodeManifest.audio_policy='silent_intentional'` trên tập có `dialogue_required: true`/`expected_dialogue` → `BLOCKED (UNAUTHORIZED_NA_CLAIM)`; `shot.audio_policy='silent_intentional'` kèm `expected_speakers:['MINH']` hoặc `dialogue_lines` → `BLOCKED (UNAUTHORIZED_NA_CLAIM)`; tập hỗn hợp dùng master-scoped N/A → `BLOCKED`, dùng per-shot N/A trên đúng shot im lặng → `PASS`; `contracts.aggregateVerdicts()` mặc định không truyền `allowedNaCheckIds` với `policy_allows_na: true` → `BLOCKED (UNAUTHORIZED_NA_OVERRIDE)`.<br>**LỖ HỔNG PHÁ BẢN VÁ VÒNG 2 (`RT-R2-MAJ-01`, `MAJOR`):** Xem chi tiết §4.2 bên dưới (`release-gate.mjs:881` bỏ sót enum chuẩn `"dialogue"` của `episode-v1.schema.json:102`!). |
| **`RT-CRIT-04`** | **CLOSED (`PASS`)** | Trên reservation `$3.00` gửi `ACTUAL` `$1.00`: cả 5 `settlement_finality` (`PENDING`, `PARTIAL`, `INCREMENTAL`, `ESTIMATED`, `UNKNOWN`) và `settlement_mode: 'INCREMENTAL'` (không kèm `is_final: true`) đều giữ `isReservationClosed: false`, `is_final: false`, `verified_attempts_count: 0`, `total_projected: { USD: 3 }`. `reconciliation_status: 'INCREMENTAL'` → `400 INVALID_RECONCILIATION_STATUS`; `settlement_finality: 'BOGUS'` → `400 INVALID_SETTLEMENT_FINALITY`. Thử hard cap `$4.00`: resv1 `$3.00` + `ACTUAL $1.00 (INCREMENTAL)` → resv2 `$2.00` bị chặn **`BUDGET_EXCEEDED`**; sau khi chốt `FINAL $1.50` → resv2 `$2.00` được phép (`ok: true`). `PARTIAL` rồi `CUMULATIVE + is_final: true` chốt chuẩn `$2.50`, `verified_attempts_count: 1`. |
| **`RT-MAJ-01`** | **CLOSED (`PASS`)** | Bơm trực tiếp SQLite master approval (`episode_id=NULL`, `policy_hash=NULL`) & take approval (`policy_hash=NULL`) → `POST /api/v31/release-check` trả **`BLOCKED` (`exit_code: 4`, `release_manifest: null`)** với đủ `APPROVAL_MISSING_EPISODE_ID`, `APPROVAL_MISSING_POLICY_HASH`, `MISSING_HUMAN_MASTER_APPROVAL`. |
| **`RT-MAJ-02`** | **CLOSED (`PASS`)** | `stageContentAddressedAsset(hero.png, realSha)` tạo `hero__sha256_b467adb8131a.png` sau khi băm kiểm thực bytes; SHA lệch ném **`409 ASSET_SHA256_MISMATCH`**. `attachFilesViaChooser` & `preuploadAssetsBatch` (`background.js:650-960, 1403-1486`) chỉ cho phép cache hit khi khớp `__sha256_<12hex>` hoặc `verifiedSha256Map` có `provider_asset_id`/`upload_operation_id`; `build-mcpb.cjs --check` `EXIT 0` (`canonical_sha256: 62d34c4e754d...`). |
| **`RT-MAJ-03`** | **CLOSED (`PASS`)** | `Origin: chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` (không ghim) → `403 CORS_ORIGIN_FORBIDDEN`; extension ID ghim trong `STUDIO_ALLOWED_EXTENSION_IDS` → `200 OK` phản chiếu đúng origin; chữ hoa `CHROME-EXTENSION://...` → `403`. |
| **`RT-MIN-01`** | **CLOSED (`PASS`)** | Mock `vlm_http` với `frame_sha256` là `undefined`, `null`, và `""` đều bị chặn **`BLOCKED` (`exit_code: 4`, `VLM_PROVENANCE_MISMATCH`, `vlm_semantic_verified: false`)**. |
| **`RT-MIN-02`** | **OPEN (`MINOR` — giới hạn vật lý đã ghi nhận)** | Không chặn release (`audio-analyzer.py` vẫn bắt tốt BGM `-40 dBFS` thuần & dưới thoại có khoảng nghỉ; giới hạn SNR `-24 dB` dưới nhiễu băng rộng liên tục không khoảng nghỉ là giới hạn vật lý của tonal peak cục bộ). |
| **`RT-MIN-03`** | **CLOSED (`PASS`)** | `sloplint.mjs TOOLS/ExtentionVideo/studio/public --genre editorial --scope app` → **`sloplint: clean. 0 FAIL, 0 REFLEX, 0 WARN across 2 file(s).`** (`EXIT 0`). |

### 4.2. Lỗ Hổng Mới Phát Hiện Bởi Đòn Phá Bản Vá Vòng 2 (`1 MAJOR`)

#### **`RT-R2-MAJ-01` [MAJOR] — `release-gate.mjs:881` Bỏ Sót Enum Chuẩn `audio_policy: "dialogue"` (`episode-v1.schema.json:102`), Cho Phép Vượt Release Gate Xuất `PASS` + `ReleaseManifest`**
- **Vị trí lỗi:**
  - `TOOLS/film-core/quality/release-gate.mjs:881`:
    ```js
    if (String(shot.audio_policy || '').toLowerCase().trim() === 'dialogue_required') return true;
    ```
  - Đối chiếu chuẩn hợp đồng:
    - `TOOLS/film-core/contracts/episode-v1.schema.json:100-103`:
      `"audio_policy": { "type": "string", "enum": ["dialogue", "ambience_only", "music_only", "silent_intentional"] }` — **`"dialogue"` là giá trị enum thoại duy nhất hợp lệ theo schema!** (`"dialogue_required"` thậm chí không có trong enum của schema!)
    - `TOOLS/film-core/contracts/index.mjs:346`:
      `if (shotAudioPolicy === 'dialogue_required' || shotAudioPolicy === 'dialogue') return true;`
    - Ngoài ra, `release-gate.mjs:918-935` (`deriveAuthoritativeAllowedNaChecks`) cũng chưa đồng bộ kiểm tra cờ `policy?.applicability_rules?.['semantic.dialogue_and_voice']?.allow_na_when_silent_intentional !== false && policy?.allow_silent_intentional_dialogue_na !== false` như `contracts/index.mjs:370-372`.
- **Bước tái lập (`100%` offline, 0 chi phí):**
  1. Tạo `episodeManifest` hợp lệ theo `episode-v1.schema.json` với `episodeManifest.audio_policy = 'silent_intentional'` và `shots[0] = { shot_id: 'SHOT_001', audio_policy: 'dialogue', dialogue_required: false, ... }` (hoặc `dialogue_required` không khai báo).
  2. Gắn `semantic.dialogue_and_voice` là `applicability: false, verdict: null, execution_status: 'COMPLETED'` (các check khác `PASS`).
  3. So sánh `computeAllowedNaCheckIds(policy, epManifest)` và `evaluateReleaseGate(...)`.
- **Bằng chứng output chạy thật Vòng 2:**
  ```json
  {
    "contractsAllowed": [],
    "gateVerdict": "PASS",
    "gateExit": 0,
    "issuedManifest": true,
    "reason_codes": []
  }
  ```
- **Tác động:** Tạo ra phân rã hợp đồng (*split-brain*) giữa `contracts/index.mjs` (từ chối N/A) và `release-gate.mjs` (cho phép N/A), khiến bất kỳ tập phim nào đặt `episodeManifest.audio_policy = 'silent_intentional'` kèm shot mang enum chuẩn `audio_policy: 'dialogue'` vẫn vượt mặt cổng phát hành và xuất **`PASS` + `ReleaseManifest`** dù bỏ qua hoàn toàn `semantic.dialogue_and_voice`.
- **Khắc phục bắt buộc (2 dòng code + 1 regression test):**
  1. Tại `TOOLS/film-core/quality/release-gate.mjs:881`, đổi điều kiện thành:
     ```js
     const shotAudioPolicy = String(shot.audio_policy || '').toLowerCase().trim();
     if (shotAudioPolicy === 'dialogue_required' || shotAudioPolicy === 'dialogue') return true;
     ```
  2. Tại `TOOLS/film-core/quality/release-gate.mjs:918-935`, bổ sung kiểm tra `policyAllowsSilentDialogueNa` khớp 1-1 với `contracts/index.mjs:370-372`.
  3. Bổ sung regression test trong `tests/film-core/quality.test.mjs` khóa trường hợp `episodeManifest.audio_policy = 'silent_intentional'` + `shot.audio_policy = 'dialogue'` (PHẢI trả `BLOCKED / UNAUTHORIZED_NA_CLAIM`) và `policy.allow_silent_intentional_dialogue_na = false`.

### 4.3. Kết Quả 8 Cổng Repo, Test Suites & Vệ Sinh Git Vòng 2
- **8 Cổng Repo + Hallmark `sloplint`:** **9/9 `EXIT 0`** (`verify --profile film` 12/12 PASS, `build-mcpb --check` `canonical_sha256: 62d34c4e754d...`, `sync-skills --check` IN_SYNC, `validate-kb` 0 errors, `validate-project-memory` PASS, `repo-security-scan` 0 CRITICAL, `cli doctor` PASS, `audit-local-media` PASS, `sloplint --genre editorial --scope app` `0 FAIL, 0 REFLEX, 0 WARN`).
- **Bộ 7 Test Suites (`FLOW_ENFORCE_MONEY_GATE='1'`):**
  - Lần chạy song song đồng thời với kịch bản red-team: `172/173 PASS`, `1` lỗi mạng cục bộ tức thời (`read ECONNRESET` tại `tests/studio-ui/studio_v33.test.mjs:699`).
  - Lần chạy độc lập `tests/studio-ui/studio_v33.test.mjs`: **`10/10 PASS` (`7 suites`, `0 fail`, `EXIT 0`)** → xác nhận toàn bộ `173/173` bài test đều PASS khi không bị tranh chấp tải cục bộ song song.
- **Vệ sinh Git & Phạm vi:** `main` vẫn bất biến tại `34611942e661daaba23c9e31dcab579167726678`; `0` chạm `AGENTS.md`/`Docs/rules.md`/`README.md`/`PROJECT_MEMORY.md`; `0` tracked `.sqlite*`/`Tailieunangcap/`; `0` hardcoded drive paths mới trong mã thực thi `TOOLS/`.

### 4.4. Phán Quyết Vòng 2
- **Tổng đếm lỗ hổng còn mở:** **`0 CRITICAL` | `1 MAJOR` (`RT-R2-MAJ-01`) | `1 MINOR` (`RT-MIN-02`)**.
- **VERDICT:** Giữ **`REJECTED_REMEDIATION_REQUIRED`** cho tới khi đóng dứt điểm **`RT-R2-MAJ-01`** tại `TOOLS/film-core/quality/release-gate.mjs:881, 918-935` kèm regression test và tái xác minh `0 CRITICAL / 0 MAJOR`.

---

## 5. Kết Quả Vòng 3 — Xác Minh Chốt Hạ (Round 3 Final Sign-Off — `2026-12-06`)

Sau khi Agent 3 vá **`RT-R2-MAJ-01`** tại `TOOLS/film-core/quality/release-gate.mjs` và Agent 4R khóa regression test tương ứng trong `tests/film-core/quality.test.mjs`, Agent 13 thực hiện kiểm định độc lập Vòng 3 gồm đọc mã nguồn trực tiếp, tái tấn công `RT-R2-MAJ-01` trong `os.tmpdir()`, chạy sạch đơn luồng trọn bộ 7 tệp test (`FLOW_ENFORCE_MONEY_GATE='1'`), và xác minh vệ sinh Git + công cụ cổng.

### 5.1. Xác Minh Đóng Dứt Điểm `RT-R2-MAJ-01` (`TOOLS/film-core/quality/release-gate.mjs`)
- **Đọc trực tiếp mã nguồn (`TOOLS/film-core/quality/release-gate.mjs:865-955`):**
  - `shotDeclaresDialogue` (dòng `881-882`): chuẩn hóa `const audioPol = String(shot.audio_policy || '').toLowerCase().trim();` và chặn cả hai enum **`'dialogue_required'`** lẫn **`'dialogue'`** (khớp 1-1 `episode-v1.schema.json:102` và `contracts/index.mjs:346`).
  - `deriveAuthoritativeAllowedNaChecks` (dòng `916-943`): đồng bộ đủ **5 cờ `policyAllowsSilentDialogueNa`** (`policy?.applicability_rules?.['semantic.dialogue_and_voice']?.allow_na_when_silent_intentional !== false`, `policy?.allow_na_when_silent_intentional !== false`, `policy?.allow_silent_intentional_dialogue_na !== false`, `policy?.pilot_rules?.allow_na_when_silent_intentional !== false`, `policy?.pilot_rules?.allow_silent_intentional_dialogue_na !== false`) trên cả nhánh `episodeSilent` lẫn nhánh per-shot `isShotSilentIntentional`.
- **Tái tấn công đối kháng thực tế trong `os.tmpdir()` (Differential Baseline, đã dọn sạch `100%`):**

| Kịch bản kiểm định (`RT-R2-MAJ-01`) | `contractsAllowed` | `verdict` | `exit_code` | `release_manifest` | Kết quả |
| --- | --- | --- | --- | --- | --- |
| `baseline_pass_with_dialogue_executed` (đối chứng dương tính có thoại) | `[]` | **`PASS`** | `0` | `ISSUED` | **PASS** (đối chứng sống) |
| `control_truly_silent_na_pass` (tập & shot thật sự im lặng, policy cho phép N/A) | `["semantic.dialogue_and_voice"]` | **`PASS`** | `0` | `ISSUED` | **PASS** (đối chứng sống) |
| `attack1_epSilent_shotDialogue` (`episode.audio_policy='silent_intentional'`, `shot.audio_policy='dialogue'`, `dialogue_required:false`) | `[]` | **`BLOCKED`** | `4` | **`null`** | **CLOSED** (`UNAUTHORIZED_NA_CLAIM`, `UNAUTHORIZED_NA_OVERRIDE:semantic.dialogue_and_voice`, `REQUIRED_CHECK_MISSING:semantic.dialogue_and_voice`) |
| `attack2_epSilent_shotDialogue_upper` (`shot.audio_policy='DIALOGUE'`) | `[]` | **`BLOCKED`** | `4` | **`null`** | **CLOSED** (`UNAUTHORIZED_NA_CLAIM`) |
| `attack3_policyAllowSilentDialogueNaFalse` (`policy.allow_silent_intentional_dialogue_na: false`) | `[]` | **`BLOCKED`** | `4` | **`null`** | **CLOSED** (`UNAUTHORIZED_NA_CLAIM`) |
| `attack4_applicabilityRulesAllowNaFalse` (`policy.applicability_rules['semantic.dialogue_and_voice'].allow_na_when_silent_intentional: false`) | `[]` | **`BLOCKED`** | `4` | **`null`** | **CLOSED** (`UNAUTHORIZED_NA_CLAIM`) |

### 5.2. Toàn Bộ 7 Tệp Test Chạy Độc Lập Sạch (`FLOW_ENFORCE_MONEY_GATE='1'`)
- Chạy một lượt sạch **không song song** trên:
  `tests/film-core/runtime.test.mjs`, `tests/film-core/quality.test.mjs`, `tests/film-core/postprod_series_cost_ops.test.mjs`, `tests/film-core/v32_vision_audio_adaptation.test.mjs`, `tests/studio-ui/studio_v33.test.mjs`, `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`, `TOOLS/FilmOS/tests/security_hardening.test.mjs`.
- **Kết quả thực thi trực tiếp:**
  - **`# tests 174`** | **`# suites 30`** | **`# pass 174`** | **`# fail 0`** | **`# cancelled 0`** | **`# skipped 0`** | **`# todo 0`**
  - `duration_ms: 127895.5091` (~2m08s) | **`EXIT_TESTS=0`** (không còn bất kỳ lỗi mạng cục bộ hay tranh chấp tải nào).

### 5.3. Cổng Repo, MCPB Parity, Hallmark SlopLint & Vệ Sinh Git Vòng 3
- **Cổng kiểm định lại Vòng 3 + 8 Cổng Repo (tổng `9/9 EXIT 0`):**
  - `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` → **`EXIT 0`** (`canonical_sha256: 62d34c4e754de32e8befec44e6ac848b4fbf816d55d9385348232bcab3a5a1bf`).
  - `sloplint.mjs TOOLS/ExtentionVideo/studio/public --genre editorial --scope app` → **`EXIT 0`** (`0 FAIL, 0 REFLEX, 0 WARN` trên `2` tệp).
  - Các cổng repo còn lại đã xác minh `EXIT 0` ở Vòng 2 (`verify --profile film` 12/12 PASS, `sync-skills --check` IN_SYNC, `validate-kb` 0 errors, `validate-project-memory` PASS, `repo-security-scan` 0 CRITICAL, `cli doctor` PASS, `audit-local-media` PASS).
- **Vệ sinh Git & `os.tmpdir()`:**
  - Nhánh: `feat/v32-v33-hardening-vision-studio-novel`; `main` bất biến tại `34611942e661daaba23c9e31dcab579167726678`.
  - `0` thay đổi trên tệp cấm (`AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`); Agent 13 chỉ sửa đúng 2 tệp trong `files_allowed`.
  - `0` tệp `.sqlite*` hoặc `Tailieunangcap/` bị track trong Git index (`git ls-files` sạch).
  - `0` thư mục tạm `a13-*` còn sót trong `$env:TEMP`.

### 5.4. Phán Quyết Chốt Hạ Vòng 3 & Ranh Giới Phạm Vi Trung Thực
- **Tổng đếm lỗ hổng còn mở:** **`0 CRITICAL` | `0 MAJOR` | `1 MINOR`** (`RT-MIN-02` — giới hạn vật lý SNR `-24 dB` dưới nhiễu băng rộng liên tục không khoảng nghỉ trên `audio-analyzer.py`, advisory không chặn phát hành).
- **PHÁN QUYẾT CHÍNH THỨC:** **`VERIFIED_OFFLINE_ACCEPTED`**.
- **Ranh giới trung thực bắt buộc (Strict Scope Boundary):**
  - Chữ ký **`VERIFIED_OFFLINE_ACCEPTED`** chỉ xác nhận phạm vi **kiểm định cục bộ `$0` offline** (mã nguồn, kiến trúc bảo mật, hợp đồng dữ liệu, cổng phát hành, sổ cái tài chính, dựng phim FFmpeg/3-bus audio, Vision/Audio QC offline, Web Studio Control Room local, và 174/174 bài test tự động).
  - **KHÔNG** tuyên bố `LIVE_VERIFIED`, `PILOT_ACCEPTED`, `NLE_VERIFIED`, hay `macOS SUPPORTED`: chiến dịch pilot 3 tập thật (`U19`) & retake trả phí `SHOT_005` vẫn ở trạng thái `SPEC_ONLY / NOT_RUN`, kiểm chứng import thực tế trên phần mềm NLE ngoài vẫn `nle_import_status: XML_GENERATED_UNVERIFIED`, và nền tảng macOS vẫn `macos_support: NOT_TESTED`.
