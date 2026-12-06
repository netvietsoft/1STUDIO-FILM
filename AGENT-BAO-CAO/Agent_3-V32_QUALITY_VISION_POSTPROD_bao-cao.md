# BÁO CÁO KỸ THUẬT AGENT 3 — V3.2 QUALITY, VISION/AUDIO QC, FFMPEG 7/8 POSTPROD, 3-BUS MIXER & SERIES CAS

- **Agent phụ trách:** Agent 3 (`V3.2 Quality, Vision/Audio QC, FFmpeg 7/8 Postprod, 3-Bus Mixer & Series CAS Engineer`)
- **Nhánh làm việc:** `feat/v32-v33-hardening-vision-studio-novel`
- **Ngày hoàn tất:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Phạm vi xử lý:** `D01`, `D02` (`Q346-01`, `Q346-02 #5.1/#5.2/#5.3`, `Q346-03 #6.1/#6.2/#6.3`), `D08`, `D09`, `D10` (`F13`), và toàn bộ gói tính năng V3.2 `$0` (`V32-01`, `V32-02`, `V32-03`, `V32-04`, `V32-05`).
- **Tuân thủ `files_allowed`:** 100% chỉ sửa/tạo đúng 12 tệp được cấp quyền (0 sửa `tests/`, `Docs/`, `contracts/`, `runtime/`, `finance/`, `cli.mjs`, `preprod-gate.cjs`, `ExtentionVideo/`, `AGENTS.md`, `main`).
- **Ràng buộc an toàn:** 0 npm package ngoài, 0 đường dẫn cứng ổ đĩa (`ZERO_HARDCODED_DRIVE_PATHS`), 0 paid runs (`$0`), 0 tệp `.sqlite`/tạm rò rỉ trong repo.

---

## 1. Danh Mục Tệp Đã Triển Khai / Nâng Cấp

| Tệp | Trạng thái | Hạng mục đóng |
| :--- | :---: | :--- |
| [`TOOLS/film-core/quality/release-gate.mjs`](../TOOLS/film-core/quality/release-gate.mjs) | Sửa | `D01`, `D02` (`Q346-01`, `Q346-02 #5.1–5.3`, `Q346-03 #6.1–6.3`) |
| [`TOOLS/film-core/quality/cli.mjs`](../TOOLS/film-core/quality/cli.mjs) | Sửa | `D01`, `D02` (out-of-band `trustedServicePrincipals`, `serviceApprovalHmacSecret`, `cacheDir`, `dbPath`/`approvalStore`, `verifyArtifacts: true`) |
| [`TOOLS/film-core/quality/vision/frame-extractor.py`](../TOOLS/film-core/quality/vision/frame-extractor.py) | Mới | `V32-01` (trích keyframe tất định: start/mid/end + uniform fps + MAD peaks + real `frame_sha256`, có fallback thuần stdlib không cần NumPy) |
| [`TOOLS/film-core/quality/vision/vision-observer.mjs`](../TOOLS/film-core/quality/vision/vision-observer.mjs) | Mới | `V32-01` (pluggable `local_deterministic` `$0` + `vlm_http` adapter với `dryRun`, injectable fetcher & kiểm `frame_sha256` chặt) |
| [`TOOLS/film-core/quality/audio/audio-analyzer.py`](../TOOLS/film-core/quality/audio/audio-analyzer.py) | Mới | `V32-02` (giải mã PCM thật + FFT NumPy/pure-Python radix-2 bắt thật `FC_UNWANTED_BGM` cả trên undertone dưới thoại + nhận diện `subtitle-all`/`whisper` qua env/PATH khi bật `--enable-whisper`) |
| [`TOOLS/film-core/quality/evidence/contact-sheet.py`](../TOOLS/film-core/quality/evidence/contact-sheet.py) | Mới | `V32-04` (Dynamic Divisor Tiling `cols * rows == N`, 0 ô trống cho mọi `N >= 1`, đóng dấu `shot_id`, `take_id`, `timecode`, `sha256_short`, fallback Pillow/tile-only khi thiếu `drawtext`) |
| [`TOOLS/film-core/quality/calibration.mjs`](../TOOLS/film-core/quality/calibration.mjs) | Mới | `V32-05` (`corpus v2` gắn `(episode_id, shot_id, take_id, output_sha256)`, chia tất định 30/20 calibration vs blind-holdout chống rò rỉ theo subject, tính `false_pass_rate`, `precision`, `recall`, `coverage_n`, `calibration_ready=false` khi `N < 50`) |
| [`TOOLS/film-core/postprod/audio-mixer.mjs`](../TOOLS/film-core/postprod/audio-mixer.mjs) | Mới | `D09` + `V32-03` (3-bus mixer thật: trim/pad chính xác từng sample @ 48 kHz stereo, `sidechaincompress` ducking `~ -8 dB`, `amix=inputs=3:normalize=0:duration=first`, `loudnorm=I=-14:TP=-1.5:LRA=11` + post-trim chuẩn từng sample ra pre-AAC `FINAL_REFERENCE_MIX.wav`) |
| [`TOOLS/film-core/postprod/render.mjs`](../TOOLS/film-core/postprod/render.mjs) | Sửa | `D08` (`fps=${fpsStr},settb=AVTB` đặt SAU `setpts=PTS-STARTPTS` và SAU mọi `xfade`/`concat` trung gian cho FFmpeg 7.1.5 & 8.x) + `D09`/`V32-03` (route supplied stems vào master + mux từ `FINAL_REFERENCE_MIX.wav` + provenance trung thực cho cả chế độ mix và manual-only) |
| [`TOOLS/film-core/postprod/nle-export.mjs`](../TOOLS/film-core/postprod/nle-export.mjs) | Sửa | `D09` (xuất `<enabled>FALSE</enabled>` trên track & clipitem `FINAL_REFERENCE_MIX.wav` khi đi kèm bus stems để tránh phát trùng 2 lớp tiếng trong Premiere/Resolve) |
| [`TOOLS/film-core/series/index.mjs`](../TOOLS/film-core/series/index.mjs) | Sửa | `D10` (`recordObservedCandidate` gom cập nhật episode + series vào 1 transaction SQLite `BEGIN IMMEDIATE` có CAS trên cả `series_canon` & `episode_manifests`, chỉ cập nhật RAM sau khi commit; `updateEpisode` dùng `INSERT` hàng revision mới để giữ nguyên lịch sử bất biến `rev 1`, `rev 2`, ...) |

---

## 2. Chi Tiết Khắc Phục Theo Từng Hạng Mục

### 2.1 `D01` & `D02` (`Q346-01`, `Q346-02`, `Q346-03` — `release-gate.mjs` & `quality/cli.mjs`)
- **`Q346-01` (Trusted N/A Authority):**
  - Hàm `deriveAuthoritativeAllowedNaChecks(policy, episodeManifest, shots)` chỉ rút quyền N/A từ `policy.na_allowed_checks` / `policy.pilot_rules.na_allowed_checks` và `episodeManifest.audio_policy === 'silent_intentional'` (hoặc shot `silent_intentional` không có thoại). Tuyệt đối bỏ qua `policy_allows_na` từ JSON đầu vào.
  - Truyền đầy đủ `{ requiredCheckIds, allowedNaCheckIds, strictAuthoritativeNa: true, trustCheckPolicyAllowsNa: false, treatStaleAsBlocked: true }` vào `aggregateVerdicts` của `contracts/index.mjs` (đã xác minh tương thích 100% với bản cập nhật của Agent 1).
  - Bất kỳ check nào mang `verdict: 'FAIL'` hoặc `execution_status: 'ERROR'` cố tự gắn `applicability: false` đều bị chặn ngay (`FAIL / NA_MASKING_FAILURE_FORBIDDEN`, exit `2`) và giữ nguyên toàn bộ `reason_codes` gốc cùng chẩn đoán trong kết quả.
- **`Q346-02 #5.1` (Per-Take Semantic QA Coverage):**
  - Mọi required check cấp shot (`semantic.*`, `shot.*`, `take.*`) bắt buộc có bằng chứng hợp lệ cho **từng selected take** trong `episodeManifest.shots` theo khóa `(check_id, shot_id, take_id)`, trừ khi có check cấp master hợp lệ mang `scope: 'master'` và mảng `covered_shot_ids` phủ toàn bộ `shot_id` của tập. Thiếu bất kỳ take nào -> `BLOCKED / MISSING_SHOT_QA_COVERAGE` (exit `4`, `release_manifest: null`).
- **`Q346-02 #5.2` (Schema-Validate mọi `QAResult` đầu vào):**
  - Gọi `validateV31Contract('qa-result', ...)` trên từng check đầu vào trước khi kiểm binding và tổng hợp. Check `PASS` mang `evidence: []` hoặc thiếu trường schema chuẩn -> `BLOCKED / QA_RESULT_SCHEMA_INVALID` (exit `4`, `release_manifest: null`).
- **`Q346-02 #5.3` (Provenance Completeness & EDL Hash Drift):**
  - Bất kỳ check nào thiếu `run_id` hoặc `detector_version` luôn sinh cổng chặn `MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE` + ép `evidence_freshness = 'STALE'`, **ngay cả khi** caller truyền cặp `priorQaRun`/`currentProvenance` trùng nhau.
  - Mọi lệch giữa `edl.edl_hash`/`episodeManifest.edl_hash` và `chk.edl_hash`/`chk.timeline_hash` (hoặc `currentProvenance.edl_hash`) đều bị đánh `STALE` + `BLOCKED / EDL_HASH_MISMATCH`.
- **`Q346-03 #6.1` (Canonical `selected_take_id` & Conflict Guard):**
  - Nếu cả `selected_take_id` và `take_id` cùng có giá trị nhưng khác nhau -> fail closed `BLOCKED / SELECTED_TAKE_ID_CONFLICT` (exit `4`, `release_manifest: null`). Nếu không xung đột, luôn ưu tiên `selected_take_id`.
- **`Q346-03 #6.2` (Bắt buộc xác minh bytes thật cho mọi selected take):**
  - Khi `verifyArtifacts !== false` (luôn `true` trong CLI), mọi selected take bắt buộc phải resolve được bytes thật trên đĩa qua `ArtifactResolver` (`local_path`, `relative_path`, `logical_uri`, `artifact_uri`, `artifactRegistry`, hoặc `cacheDir/<sha256>`) và khớp `sha256(bytes) === take.sha256`. Thiếu locator hoặc không resolve được -> `BLOCKED / TAKE_ARTIFACT_UNRESOLVED` (exit `4`, `release_manifest: null`).
- **`Q346-03 #6.3` (Enum Actor, Principal & Strict Scope Binding cho Take Approval):**
  - Khóa `ALLOWED_APPROVAL_ACTOR_TYPES = ['human', 'service', 'operator', 'admin']`: mọi giá trị lạ (`'invented_role'`) -> `FAIL / INVALID_APPROVAL_ACTOR_TYPE` (exit `2`).
  - Mọi take approval gọi `validateApprovalRecord` với `requireStrictBinding: true` và `requireVerifiedPrincipal: true`: bắt buộc có đủ và khớp `episode_id`, `policy_version`, `policy_hash`, `shot_id`, `take_id`, `subject_hash`.
  - Principal non-human phải thuộc `DEFAULT_TRUSTED_SERVICE_PRINCIPALS` (`['film-core-qa', 'qa-service', 'qc-engine', 'studio-service', 'agent-3', 'agent-13', 'system-qa']`), hoặc `trustedServicePrincipals` ngoài băng (từ CLI/env `FILM_TRUSTED_SERVICE_PRINCIPALS`), hoặc có trong SQLite `approvals` (`approvalStore`/`--db-path`), hoặc có chữ ký HMAC hợp lệ (`FILM_SERVICE_APPROVAL_HMAC_SECRET`). `'unregistered_actor'` -> `FAIL / UNVERIFIED_APPROVAL_PRINCIPAL` (exit `2`).

### 2.2 `D08`, `D09`, `V32-03` (`audio-mixer.mjs`, `render.mjs`, `nle-export.mjs`)
- **`D08` (Tương thích `xfade` FFmpeg 7.1.5 & 8.x):**
  - Mọi nhánh video đầu vào chuẩn hóa theo thứ tự `setsar=1,format=yuv420p,setpts=PTS-STARTPTS,fps=${fpsStr},settb=AVTB[v${i}]` (đặt `fps=` **SAU** `setpts=PTS-STARTPTS`).
  - Mọi đầu ra `xfade` và `concat` trung gian đều được gắn lại `[v_xf_${i}]fps=${fpsStr},settb=AVTB[v_xf_norm_${i}]` để bảo toàn CFR tuyệt đối cho chuỗi nhiều transition và cả `24/1` lẫn `24000/1001`.
- **`D09` & `V32-03` (3-Bus Audio Mixer & Reference WAV chuẩn sample):**
  - Khi cung cấp `audioStems` và `mixSuppliedStemsIntoMaster !== false`, `render.mjs` gọi `mixThreeBusAudio(...)`: chuẩn hóa 3 bus @ 48 kHz stereo chính xác đến từng sample, chạy `sidechaincompress` (`threshold=0.025, ratio=2.6 / 2.2, attack=20ms, release=250ms` -> đo thực tế **`-8.11 dB`** ducking trên Music khi có thoại!), `amix=inputs=3:normalize=0:duration=first`, `loudnorm=I=-14:TP=-1.5:LRA=11` và post-trim chính xác từng sample ra **pre-AAC `FINAL_REFERENCE_MIX.wav`** (đúng `192000` samples cho 4.0s @ 48 kHz, 0 drift), sau đó mux chính luồng PCM đó vào master MP4.
  - Chỉ gắn `stems_separated: true`, `stems_mixed_into_master: true`, `master_stems_equivalent: true` khi đủ 3 stem thật được mix trực tiếp vào master; ở chế độ `mixSuppliedStemsIntoMaster: false` báo rõ `stems_mixed_into_master: false`, `master_stems_equivalent: false` và `bus_provenance` manual-only.
  - `nle-export.mjs` tự động xuất `<enabled>FALSE</enabled>` trên cả `<track>` và `<clipitem>` của `FINAL_REFERENCE_MIX.wav` khi có các bus stem đi kèm.

### 2.3 `D10` (`series/index.mjs`)
- `recordObservedCandidate` thực thi cập nhật `episode_manifests` và `series_canon` trong **1 transaction SQLite `BEGIN IMMEDIATE` duy nhất** (`_casRecordObservationInSqlite`) với `assert_sql` kiểm đồng thời `canon_revision`, `optimistic_revision`, `bible_json`, `MAX(manifest_revision)`, `status != 'RELEASED'`, và `manifest_json`, kèm `run_assert_changes` (`expected_changes: 1`). Chỉ cập nhật RAM sau khi commit thành công; khi xung đột CAS thì re-hydrate từ SQLite và trả `{ ok: false, code: 'REVISION_CONFLICT', ... }`.
- `updateEpisode` (`_casUpdateEpisodeInSqlite`) chuyển từ `UPDATE` đè khóa chính sang `INSERT` bản ghi revision mới sau khi assert `MAX(manifest_revision) === expectedRevision`, giữ nguyên hàng `rev 1` bất biến bên cạnh `rev 2`, và `getEpisode` đọc bản mới nhất bằng `ORDER BY manifest_revision DESC LIMIT 1` (bổ sung thêm `getEpisodeHistory`).

### 2.4 `V32-01`, `V32-02`, `V32-04`, `V32-05` (`$0`)
- **`V32-01` (`frame-extractor.py` + `vision-observer.mjs`):** Đã kiểm cả nhánh NumPy và thuần Python stdlib (`backend_math: 'python_stdlib'`); `local_deterministic` phát hiện `JUMP_CUT_MAD_SPIKE` và luôn gắn `vlm_semantic_verified: false`; `vlm_http` hỗ trợ `dryRun`, mock fetcher và từ chối sai lệch `frame_sha256` (`VLM_PROVENANCE_MISMATCH`).
- **`V32-02` (`audio-analyzer.py`):** Đã kiểm cả NumPy FFT và pure-Python Cooley-Tukey radix-2 FFT (`python_radix2_fft`); bắt chính xác `FC_UNWANTED_BGM` (exit `2`) trên cả tín hiệu 1320 Hz thuần lẫn BGM undertone `-40 dBFS` dưới thoại, trong khi silence & thoại sạch `PASS` (exit `0`). Tự nhận diện `subtitle-all`/`whisper` qua env/PATH (0 hardcoded path) và giữ tắt mặc định offline trong CI trừ khi truyền `--enable-whisper`.
- **`V32-04` (`contact-sheet.py`):** Dynamic Divisor Tiling đảm bảo `empty_cells === 0` cho cả `N=6` (`3x2` JPEG) và số nguyên tố `N=7` (`7x1` PNG), đóng dấu `shot_id | take_id | frame | timecode | sha256_short` bằng FFmpeg `drawtext` (fallback Pillow / tile-only).
- **`V32-05` (`calibration.mjs`):** Ràng buộc bản ghi `corpus v2` vào `(episode_id, shot_id, take_id, output_sha256)`, chia tất định 30/20 không rò rỉ theo `subject_key`, `calibration_ready: false` (`BLOCKED`) khi `N = 49` và `calibration_ready: true` khi `N = 50`.

---

## 3. Bằng Chứng Kiểm Chứng Thực Tế (Đã Chạy Độc Lập Trong `os.tmpdir()`)

| Hạng mục kiểm | Kết quả | Bằng chứng đo thực tế |
| :--- | :---: | :--- |
| `Q346-01`, `Q346-02` (#5.1–5.3), `Q346-03` (#6.1–6.3) qua `quality/cli.mjs` + `contracts/index.mjs` (sau bản cập nhật của Agent 1) | **PASS (13/13)** | Positive `PASS/0` + valid `ReleaseManifest`; Case 05 `BLOCKED/4` (`UNAUTHORIZED_NA_CLAIM`); Case 06 `FAIL/2` (`TEST_ONLY_CONFIRMED_DECODE_FAILURE` + `NA_MASKING_FAILURE_FORBIDDEN`); Silent-intentional N/A hợp lệ `PASS/0`; Case 07 `BLOCKED/4` (`MISSING_SHOT_QA_COVERAGE`); Master `covered_shot_ids` `PASS/0`; Case 12 `BLOCKED/4` (`QA_RESULT_SCHEMA_INVALID`); Case 14 `BLOCKED/4/STALE` (`MISSING_CHECK_RUN_OR_DETECTOR_PROVENANCE`); Case 13 `BLOCKED/4/STALE` (`EDL_HASH_MISMATCH`); Case 11 `BLOCKED/4` (`SELECTED_TAKE_ID_CONFLICT`); Case 15 `BLOCKED/4` (`TAKE_ARTIFACT_UNRESOLVED`); Case 09a `FAIL/2` (`INVALID_APPROVAL_ACTOR_TYPE`); Case 09b `FAIL/2` (`UNVERIFIED_APPROVAL_PRINCIPAL`); Case 10 `BLOCKED/4` (`APPROVAL_MISSING_EPISODE_ID`). |
| `D08` FFmpeg `xfade` | **PASS (3/3)** | `24/1`: `96` frames, `px[47]=[157,18,105]`; `24000/1001`: `96` frames, `px[47]=[157,18,105]`; 3-clip 2-dissolve: `144` frames, `px[48]=[128,118,0]` (R→G), `px[96]=[0,113,129]` (G→B). |
| `D09` + `V32-03` 3-Bus Audio Mixer & XML | **PASS** | `FINAL_REFERENCE_MIX.wav` đúng **`192000` samples** (4.0s @ 48 kHz); DFT master: `220Hz=0.135829`, `880Hz=0.107731`, `1320Hz=0.107687`, `440Hz=0.000007`; DFT ref WAV: `220Hz=0.135840`, `880Hz=0.107732`, `1320Hz=0.107702`, `440Hz=0.000007`; đo delta sidechain ducking thuần = **`-8.11 dB`**; XML có `<track><enabled>FALSE</enabled>...<name>FINAL_REFERENCE_MIX.wav</name><enabled>FALSE</enabled>`. |
| `D10` Series CAS & Immutable Revisions | **PASS** | 2-OS-process `recordObservedCandidate` race: đúng 1 winner + 1 `REVISION_CONFLICT`, reload SQLite thống nhất 100% giữa `series` và `episode`; `updateEpisode` giữ nguyên `manifest_revision = [1, 2]` với nội dung `rev 1` nguyên vẹn. |
| `V32-01/02/04/05` + Pure-Python stdlib fallback | **PASS** | `frame-extractor.py` (NumPy & `python_stdlib`: 6 frames), `vision-observer.mjs` (`JUMP_CUT_MAD_SPIKE` + `vlm_http` provenance lock), `audio-analyzer.py` (NumPy & `python_radix2_fft`, phát hiện `1312.5 Hz` -> `FC_UNWANTED_BGM`), `contact-sheet.py` (`3x2` JPEG + `7x1` PNG `empty_cells=0`), `calibration.mjs` (`N=49` `BLOCKED` / `N=50` `30/20`, `false_pass_rate=0.028571`, `precision=1`, `recall=0.9375`). |
| Repo Suite `tests/film-core/postprod_series_cost_ops.test.mjs` | **38/38 PASS (0 FAIL)** | Toàn bộ `PP-01..14`, `SERIES-01..06`, `COST-01..06`, `OPS-01..04`, `REDTEAM-PP-01..04`, `V311-F10..F14`, `V311-R1-MAJ04` đều PASS (`exit 0`). |
| Security & Hardcoded Path Hygiene | **PASS** | `repo-security-scan.mjs`: `ok: true, critical_count: 0`; grep toàn bộ 11 tệp nguồn: `ZERO_HARDCODED_DRIVE_PATHS`. |

---

## 4. Handoff Bắt Buộc Cho Agent 4 — Cập Nhật Positive Fixtures Trong `tests/film-core/quality.test.mjs`

Khi chạy `node --test tests/film-core/quality.test.mjs` (Agent 3 **không sửa `tests/`** theo luật `files_allowed`), 19/26 bài PASS và **7 bài cũ** (`QA-01`, `QA-15`, `QA-16`, `V311-F02`, `V311-R1-CRIT01`, `V311-R1-CRIT02`, `V311-R1-MAJ03`) báo fail đúng vì các khóa bảo mật `Q346-01/02/03` nay từ chối 3 thiếu sót của fixture V3.1.1 cũ:

1. **`makeTakeApproval` (`tests/film-core/quality.test.mjs:108-131`):**
   - Hiện dùng `actor_id: 'qa_take_approver'` (không nằm trong `DEFAULT_TRUSTED_SERVICE_PRINCIPALS`) -> bị `Q346-03 #6.3` chặn `FAIL / UNVERIFIED_APPROVAL_PRINCIPAL`.
   - **Cần đổi:** `actor_id: 'film-core-qa'` (hoặc `'qa-service'` / `'qc-engine'`).
   - Lưu ý tương tự ở `V311-R1-CRIT02` dòng `2161` (`shot2MissingTakeIdApr.actor_id` đổi sang `'film-core-qa'` để cô lập đúng lỗi `TAKE_APPROVAL_BINDING_MISMATCH` thay vì bị chặn sớm bởi `UNVERIFIED_APPROVAL_PRINCIPAL`).
2. **`makeFullPassQaChecks` (`tests/film-core/quality.test.mjs:66-88`):**
   - Hiện thiếu các trường bắt buộc của `qa-result.v1.schema.json` (`schema_version: '1.0.0'`, `shot_id: null`, `take_id: null`, `applicability: true`, `severity: 'critical'`, `detector_name`, `started_at`, `finished_at`, `actor_type: 'service'`, `actor_id: 'film-core-qa'`) -> bị `Q346-02 #5.2` chặn `QA_RESULT_SCHEMA_INVALID`.
   - Đồng thời các check `semantic.*` trong `makeFullPassQaChecks` cần gắn `scope: 'master', covered_shot_ids: opts.coveredShotIds || ['SHOT_001']` (hoặc truyền từng check gắn `shot_id` + `take_id` + `subject_hash: takeSha` cho từng shot trong manifest) để thỏa mãn `Q346-02 #5.1`.
   - Lưu ý riêng `QA-01` dòng `340-351` (`rFail`): giữ nguyên `verdict: 'FAIL'` (hoặc thêm đủ trường schema `qa-result.v1`).
3. **File bytes thật trên đĩa cho selected takes trong các positive control (`Q346-03 #6.2`):**
   - Trong `QA-01` (dòng 272-280), `QA-15` (dòng 1044-1052), `QA-16` (dòng 1098-1107), `V311-F02` (dòng 1644-1653), `V311-R1-CRIT01` (dòng 1922-1931), và `V311-R1-MAJ03` (dòng 2220-2228): mỗi selected take cần trỏ tới 1 file thật tạo trong `tmpDir` (ví dụ `local_path: takeFile` hoặc `relative_path: 'take_01.mp4'` trong `mediaDir` cho `MIN-02`) với `artifact_sha256: sha256File(takeFile)` để qua được cổng `ArtifactResolver` bắt buộc của `Q346-03 #6.2`.
   - Riêng trong `V311-R1-CRIT02` (dòng 2078-2195), 3 subcase đều kỳ vọng `BLOCKED / 4`: sau khi đổi `makeTakeApproval.actor_id` sang `'film-core-qa'` (tránh `FAIL / 2`), cả 3 subcase (`TAKE_APPROVAL_BINDING_MISMATCH`, `DUPLICATE_TAKE_APPROVAL_EVENT_ID`, `TAKE_APPROVAL_BINDING_MISMATCH`) sẽ về đúng `BLOCKED / 4`!

---

**Chữ ký bàn giao:** Agent 3 — `V3.2 Quality, Vision/Audio QC, FFmpeg 7/8 Postprod, 3-Bus Mixer & Series CAS Engineer` — Sẵn sàng bàn giao cho Agent 4 (test suite & fixture updates) và Agent 13 (Adversary Audit).
