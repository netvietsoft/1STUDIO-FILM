# PHẢN BIỆN ĐỐI KHÁNG ĐỘC LẬP — 1STUDIO-FILM V3.1.1 HARDENING (`F01–F14` & CLEAN-CHECKOUT CI)

- **Vai trò kiểm định:** Agent 13 — V3.1.1 Independent Adversary Red-Team Auditor
- **Nhánh kiểm định:** `feat/v31-hardening-integration-f01-f14` (base `main`: `7b54ab878b270b5a1ba5bc2799340acf2cd3a999`)
- **Ngày kiểm định:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Tài liệu chuẩn đối chiếu:** `1STUDIO_FILM_KIEM_TRA_V3_1_7b54ab8_2026-12-06.txt` (`F01–F14`, Mục 3, Đợt A/B/C)
- **Môi trường thực thi probe:** Windows, Node.js `v20.20.2`, Python `3.13.17`, SQLite `3.50.4`, FFmpeg/FFprobe `N-129410-g7deb6639f9-20261130` — toàn bộ exploit probe chạy đọc-chỉ trên `os.tmpdir()` và đã dọn sạch `100%` thư mục tạm; **0** sửa đổi mã production hay test; **`$0`** chi phí live.
- **Kết luận cổng phản biện (Round 1 → Round 2 Final):**
  - **Round 1:** `NEEDS_REMEDIATION` (`2 CRITICAL`, `4 MAJOR`, `5 MINOR` — đã phát hiện và chứng minh bằng live exploit probes).
  - **Round 2 (Final Sign-Off):** **`VERIFIED_OFFLINE_ACCEPTED`** (**`0 CRITICAL`**, **`0 MAJOR`**, **`0` kỹ thuật `MINOR` mở** — 10/10 phát hiện kỹ thuật từ Round 1 đã được đóng kín và tái kiểm chứng bằng live exploit probes độc lập; **8/8 cổng CI workspace PASS**; **`141 / 141` tests PASS, `0 FAIL`, `0 SKIP`** với `FLOW_ENFORCE_MONEY_GATE='1'`).
- **Ranh giới công bố trung thực (Scope Lock bất biến):** Chỉ ký mức **`VERIFIED_OFFLINE_ACCEPTED`** (Windows host + mô phỏng clean checkout + workflow `.github/workflows/film-core-ci.yml` sẵn sàng chờ chạy remote khi push). Các phạm vi ngoài offline giữ nguyên: **`U19` pilot 3 tập live & `SHOT_005` paid retake = `NOT_RUN` (`$0`)**, **`nle_import_status: XML_GENERATED_UNVERIFIED`**, **`macos_support: NOT_TESTED`**.

---

## 1. Tóm Tắt Điều Hành (Executive Adversarial Verdict)

Các bản vá của Agent 1–4 trên nhánh `feat/v31-hardening-integration-f01-f14` đã khắc phục chắc chắn **10/14** hạng mục trọng yếu (`F01`, `F03`, `F05`, `F06`, `F07`, `F08`, `F10`, `F11`, `F12`, `F13`), vượt qua **8/8 cổng CI workspace**, **135/135 tests** với `FLOW_ENFORCE_MONEY_GATE=1`, giữ nguyên kỷ luật phạm vi (`0` thay đổi file governance, `0` tuyên bố `PILOT_ACCEPTED`/`LIVE_VERIFIED`/`NLE_VERIFIED`/`macOS SUPPORTED` sai sự thật), và tái dựng thành công render FFmpeg 3-clip 2-dissolve (`144` frame chính xác, pixels pha trộn thật, XML/relink đồng nhất 100%).

Tuy nhiên, quá trình tấn công phản biện đối kháng thực chiến trên các ranh giới module đã **tái hiện thành công 6 lỗ hổng vượt cổng thực tế (`2 CRITICAL` + `4 MAJOR`)** thuộc 4 hạng mục **`F02`**, **`F04`**, **`F09`**, và **`F14`**:

| ID | Mức độ | Liên quan | Tóm tắt lỗ hổng đã tái hiện thực tế | Vị trí `file:line` |
| :---: | :---: | :---: | :--- | :--- |
| **`CRIT-01`** | **CRITICAL** | `F02` | Giả mạo các QA check cấp master (`technical.*`, `continuity.*`) bằng cách gắn `shot_id` + `take_id` và bỏ `subject_hash` (dù `evidence[].sha256` thuộc master cũ/hỏng khác) vẫn trả **`PASS` (exit `0`) + sinh `release_manifest`**! | `TOOLS/film-core/quality/release-gate.mjs:894-924` |
| **`CRIT-02`** | **CRITICAL** | `F02` | Bỏ qua `takeApprovals` cho phép mọi shot tự khai `approval_status: "APPROVED"` + `approval_event_id` bịa đặt hoặc trùng nhau giữa nhiều shot; ngay cả khi có `takeApprovals` nhưng thiếu `take_id`, shot 2 cùng hash vẫn tái sử dụng `approval_event_id` của shot 1 và trả **`PASS` (exit `0`) + `release_manifest`**! | `TOOLS/film-core/quality/release-gate.mjs:706-728`, `1285-1327` |
| **`MAJ-01`** | **MAJOR** | `F09` | (a) Gọi `/jobs/submit-grant` truyền `currency: "EUR"` (không có policy `EUR`) vượt hoàn toàn hard cap `$1.00 USD` (`HTTP 200, budget_reservation_id: null`); (b) Tái sử dụng 1 `budget_reservation_id` có `job_id: null` cho 2 job khác nhau hoặc tái sử dụng reservation đã đóng `ACTUAL` đều trả **`ok: true`**! | `TOOLS/film-core/runtime/job-service.cjs:1042-1152` |
| **`MAJ-02`** | **MAJOR** | `F04` | Nhánh legacy `result.ready` trong `POST /command-result` tự bịa `evidence_locator = "dom://flow/...#cmd=..."` phía server khi extension gửi **0 bằng chứng** (`provider_asset_id`/`evidence_locator`/`tabUrl`/`evidence_ref` đều thiếu), vẫn đẩy job từ `WAIT_ASSETS -> READY`! | `TOOLS/ExtentionVideo/bridge/flow-bridge.js:1452-1473` (và `mcpb/server/flow-bridge.js`) |
| **`MAJ-03`** | **MAJOR** | `F02` | Master approval bỏ trống `policy_hash`, `policy_version`, `episode_id` vẫn vượt qua `validateApprovalRecord` và trả **`PASS` (exit `0`) + `release_manifest`** do điều kiện kiểm tra chỉ chạy khi các trường này khác falsy! | `TOOLS/film-core/quality/release-gate.mjs:271-314` |
| **`MAJ-04`** | **MAJOR** | `F14` | `verifyImagePixelsViaFfmpeg` trả `{ checked: false, ok: true }` (fail-open!) khi `ffmpeg` không khả dụng, khiến WebP (`VP8 ` magic + rác) và JPEG (`SOI+SOF0+SOS+rác+EOI`) trả **`PASS` (exit `0`, `IMAGE_VALID`, `pixel_decode_verified: false`)** thay vì `BLOCKED / TOOL_MISSING`! | `TOOLS/film-core/postprod/media-validator.mjs:127-130`, `424-440`, `535-551` |

---

## 2. Kiểm Định Quản Trị, Phạm Vi & Cổng CI Workspace

### 2.1. Governance & Scope Integrity
- **Nhánh & Commit:** `git branch --show-current` = `feat/v31-hardening-integration-f01-f14`; `git rev-parse HEAD` = `git rev-parse main` = `7b54ab878b270b5a1ba5bc2799340acf2cd3a999` (`main` hoàn toàn nguyên vẹn, mọi thay đổi nằm trong working tree của nhánh `feat/v31-hardening-integration-f01-f14`).
- **Tệp cấm chạm:** `git diff --name-only main` xác nhận **0** sửa đổi trên `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/` (2 file `.txt` tham chiếu không tracked từ `12/5/2026`, không đổi), và `main`.
- **Kiểm tra `.sqlite`/`.wal`/`.shm`:**
  - `TOOLS/film-core/`: **0** tệp `.sqlite*`.
  - `tests/`: **0** tệp `.sqlite*`.
  - `git ls-files` toàn repo: **0** tệp `.sqlite*` được tracked.
  - `TOOLS/ExtentionVideo/bridge/.runtime_data/runtime.sqlite{,-wal,-shm}`: tồn tại do tiến trình MCP server `flow-bridge.js` đang chạy nền trên máy (`PID 26764`), đã được bảo vệ hợp lệ bởi `TOOLS/ExtentionVideo/bridge/.gitignore:2` (`.runtime_data/`). Không có tệp `.sqlite` test tồn đọng.
- **Kiểm tra tính trung thực tài liệu (`Docs/Film/*.md` & `AGENT-BAO-CAO/Agent_[1-4]-V311*.md`):** Quét toàn bộ biểu thức `PILOT_ACCEPTED|LIVE_VERIFIED|NLE_VERIFIED|macOS.*SUPPORT` xác nhận **0** tuyên bố sai sự thật; mọi tài liệu khóa rõ `OFFLINE_VERIFIED`, `macos_support: NOT_TESTED`, `nle_import_status: XML_GENERATED_UNVERIFIED`, `U19` & `SHOT_005` paid retake = `NOT_RUN`.

### 2.2. Kiểm Định `.github/workflows/film-core-ci.yml` & 8 Cổng Workspace + 135 Tests
- **YAML Workflow:** Đã phân tích bằng Python `PyYAML`: hợp lệ 100%, `permissions: { contents: read }`, `env: { FLOW_ENFORCE_MONEY_GATE: '1', CI_OFFLINE_ONLY: '1' }`, **0** secrets, matrix Node `['20', '24']` + Python `3.12` + `ffmpeg`, tất cả 10 lệnh Gate/Suite đều tồn tại và khớp chính xác đường dẫn thật.

| # | Cổng / Bộ Kiểm Thử (`FLOW_ENFORCE_MONEY_GATE=1`) | Exit Code | Kết quả thực thi độc lập |
| :-: | :--- | :-: | :--- |
| 1 | `node scripts/verify.mjs --profile film` | `0` | `PASS` (`12/12 passed`, `0 failed`) |
| 2 | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | `0` | `PASS` (`canonical_sha256: 2af64445...24220`, `errors: []`) |
| 3 | `node TOOLS/film-knowledge/sync-skills.mjs --check` | `0` | `IN_SYNC` (`canonical=19, checks=29, drifted=0, missing=0`) |
| 4 | `node TOOLS/film-knowledge/validate-kb.mjs` | `0` | `ok=true` (`errors=0, warnings=0`) |
| 5 | `node scripts/validate-project-memory.mjs` | `0` | `PASS` (`31 ERR, 33 ACQ, errors: []`) |
| 6 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | `ok: true` (`critical_count: 0`, `resoures_dir_gitignored: true`, `tracked_sqlite_files: []`) |
| 7 | `node TOOLS/film-core/cli.mjs doctor --dry-run --no-probe-encoders` | `0` | `PASS` (`mutations_performed: 0`) |
| 8 | `node scripts/audit-local-media.mjs` | `0` | `PASS` (`POPULATED_LOCAL_DISK`, `ALL_PRESENT`, `assertion_failures: []`) |
| 9 | Full 135-test suite (`runtime`, `quality`, `postprod_series_cost_ops`, `sop_v3_t01_t25`, `security_hardening`) | `0` | **`135/135 PASS`, `0 FAIL`, `0 SKIP`** (`17 suites`, `77.03s`) |

---

## 3. Ma Trận Kiểm Định Đối Kháng Độc Lập `F01–F14` (Kèm Bằng Chứng Exploit Probe)

| Mã | Đánh giá Red-Team | Các phép thử tấn công đã thực thi trong `os.tmpdir()` | Kết quả thực tế đo được | Lỗ hổng tìm thấy |
| :-: | :---: | :--- | :--- | :--- |
| **`F01`** | **PASS** *(1 MINOR)* | Thử ghi đè trên CẢ `quality/cli.mjs` & `cli.mjs` bằng `payload.policy` (object/string), `policy_hash`, `policy_version`, `episodeManifest.policy_hash`, và trường lồng `pilot_rules`/`required_checks`/`episodeManifest.policy`. | 7/7 ca đều chặn fail-closed với `release_manifest: null` (exit `2` `POLICY_OVERRIDE_FORBIDDEN` / `POLICY_HASH_MISMATCH`, hoặc exit `4` `BLOCKED` cho trường lồng vì gate luôn dùng `polLoaded.policy`). | `MIN-02` (CLI thống nhất chưa forward `--base-dir`/`--studio-root`; không báo `POLICY_OVERRIDE_FORBIDDEN` riêng cho `epManifest.policy_version`). |
| **`F02`** | **FAIL (BLOCKING)** | Thử 13 kịch bản: cross-episode, cross-take, cross-hash, cross-policy, thiếu freshness, URI ảo, đổi 1 byte master, **giả mạo master check thành shot/take bỏ `subject_hash`**, **bịa `approval_event_id` không có bản ghi**, **trùng `approval_event_id` 2 shot**, **tái sử dụng `takeApproval` thiếu `take_id` cùng bytes**, và **xóa `policy_hash`/`episode_id` trên master approval**. | 8 ca cơ bản chặn `BLOCKED` (exit `4`). **NHƯNG 5 ca tấn công nâng cao đều vượt cổng trả `exit 0 / PASS / release_manifest != null`**! | **`CRIT-01`**, **`CRIT-02`**, **`MAJ-03`** |
| **`F03`** | **PASS** *(1 MINOR)* | Thử `evaluateDialogueAndVoice`: inline `caller_identity: { type: 'human_session', verified: true }` không có `trustedAuthContext`; `audio_sha256` khớp nhưng `audioPath` không tồn tại; thiếu `audio_sha256`; sai revision (`1` vs `2`); bỏ trống `revision` khi `expectedRevision: 2`. | Inline session -> `REVIEW` (`UNVERIFIED_HUMAN_LISTENING_SESSION`), file ảo -> `REVIEW` (`HUMAN_LISTENING_AUDIO_FILE_MISSING`), thiếu sha -> `REVIEW`, sai rev -> `REVIEW` (tất cả `human_listening_verified: false`). | `MIN-01` (bỏ trống `revision` trên review khi `expectedRevision: 2` vẫn cho `PASS`). |
| **`F04`** | **FAIL (BLOCKING)** | Live `mcpb/server/flow-bridge.js`: `/assets/upload-receipt` thiếu evidence, sai `provider_project_id`, sai `account_id`, lệch `sha256`; `/command-result` (`uploadedAssets` thiếu evidence); **`/command-result` nhánh legacy `result.ready: [pngB]` với 0 evidence**; receipt hợp lệ chạy trọn `WAIT_ASSETS -> READY -> claimLease -> submitGrant -> beginSubmit`. | Receipt thiếu evidence (`400 VERIFICATION_EVIDENCE_REQUIRED`), sai project/account (giữ `WAIT_ASSETS`), lệch sha (`409 ASSET_REVISION_MISMATCH`), receipt hợp lệ chạy trọn tới `SUBMITTING`. **NHƯNG `result.ready: [pngB]` tự bịa `dom://flow/...#cmd=...` và chuyển job sang `READY`!** | **`MAJ-02`** |
| **`F05`** | **PASS** *(1 MINOR)* | Isolated VM chạy `background.js` `processNext`: `ECONNREFUSED`, HTTP `500` trên `claim-lease`/`submit-grant`/`begin-submit`, `AbortError` timeout trên `begin-submit`, thiếu `item.jobId` trên durable queue, và `item.jobId` có mặt với `durableMode: false`. | **7/7 ca:** `providerSubmitCalls === 0`, `queue.status === 'paused'`, `queue.running === false`, `item.status === 'paused'`, mã lỗi `BRIDGE_UNREACHABLE` / `STORAGE_UNAVAILABLE` / `INTERNAL_ERR`. | `MIN-04` (`cmd.action === 'submit_job'` đi thẳng `trustedFill` bỏ qua lease/grant). |
| **`F06`** | **PASS** *(1 MINOR)* | `simulateMidBatchErrorAt: 7` (lỗi sau job 1/2 có kèm 2 PNG mới); retry sạch; sửa batch dở `jobIds: []` và sửa batch `CREATED` thiếu 1/2 job. | Sau lỗi giữa batch: `batches: 0`, `jobs: 0`, `assets: 0`. Retry sạch: `2/2` job. Cả 2 dạng batch dở đều bị chặn `409 BATCH_INCOMPLETE_RECOVERY_REQUIRED`. | `MIN-03` (`flow-bridge.js:640` kiểm `status === 'PREPARING'` nhưng schema `001_runtime.sql` chỉ có `'CREATED'`). |
| **`F07`** | **PASS** | Đẩy `[pngA, pngB]` cùng `idempotencyKey`: (a) đảo thứ tự `[pngB, pngA]`; (b) nối thêm 1 byte vào `pngA` tại cùng đường dẫn. | Cả 2 ca trả `409 IDEMPOTENCY_CONFLICT` và `assets_unchanged_on_conflict: true` (0 ghi rác vào bảng `assets`). | Không có |
| **`F08`** | **PASS** | `max_concurrency: 1, min_spacing_sec: 0`: Job A ở `SUBMITTED` và Job B ở `UNKNOWN`; kiểm tra CẢ `AccountPolicyService.checkAdmission` LẪN `JobService.claimLease` cho Profile B/A; kiểm tra nhả slot sau `OUTPUT_READY`. | `SUBMITTED` chặn cả `checkAdmission` & `claimLease` (`RATE_LIMITED`), nhả sau `OUTPUT_READY`; `UNKNOWN` chặn cả `checkAdmission` & `claimLease` (`RATE_LIMITED`). | Không có |
| **`F09`** | **FAIL (BLOCKING)** | (a) Credits-only `ACTUAL` (`actual_amount: null, provider_credits_actual: 5`) trên cap `$1.00`; (b) Live bridge `/jobs/submit-grant` Job 1 `$0.80` + Job 2 `$0.80`; (c) Race 2 OS process song song trên `/jobs/submit-grant`; **(d) Live bridge truyền `currency: "EUR"` khi project chỉ có cap `USD`**; **(e) Tái sử dụng `budget_reservation_id` có `job_id: null` hoặc đã đóng `ACTUAL`**. | Credits-only giữ `$0.80` & chặn Job 2 (`BUDGET_EXCEEDED`); live bridge cấp `ce_...` và chặn Job 2 (`402`); race 2 process có đúng `1` winner + `1` `402 BUDGET_EXCEEDED`. **NHƯNG (d) `currency: "EUR"` trả `HTTP 200 / ok: true / budget_reservation_id: null`, và (e) tái sử dụng reservation `job_id: null` hoặc đã đóng `ACTUAL` đều trả `ok: true`!** | **`MAJ-01`** |
| **`F10`** | **PASS** | FFmpeg thật: EDL **3 clip (Đỏ/Xanh dương/Xanh lá) với 2 dissolve 12f** tại frame 48 & 96 + **3 clip 1 cut + 1 dissolve ở `24000/1001` FPS** + transition `wipe` không hỗ trợ. | 3-clip 2-dissolve ra đúng `144` frame, pixels pha thật ở cả 2 điểm: Dissolve 1 `f44=[207,0,37] -> f47=[145,0,103] -> f48=[123,0,122] -> f51=[59,0,185]`, Dissolve 2 `f92=[0,41,208] -> f95=[0,105,144] -> f96=[0,125,123] -> f99=[0,188,60]`; `24000/1001` đúng `144` frame; `wipe` -> `BLOCKED` (exit `4`, `UNSUPPORTED_EDL_TRANSITION`); `stems_separated: false` & `bus_provenance` trung thực. | Không có |
| **`F11`** | **PASS** | Đối chiếu XML + relink manifest của render 3-clip ở cả `nleSourceMode: 'conformed'` và `'original'` + kiểm `nle-export.mjs` với trim OOB (`999`) và sai SHA-256. | `conformed`: XML `S1(0..48/54)`, `S2(6..54/60)`, `S3(6..54/54)` khớp `ffprobe` & SHA-256 đĩa 100%; `original`: `12..60/72` khớp SHA gốc 100%; OOB -> `FAIL / NLE_SOURCE_TRIM_OUT_OF_BOUNDS`; sai hash -> `FAIL / NLE_SOURCE_HASH_MISMATCH`. | Không có |
| **`F12`** | **PASS** | Render FFmpeg thật với `targetNle: 'invalid_target'`. | `ok: false`, `verdict: 'FAIL'`, `exit_code: 2`, `code: 'UNSUPPORTED_TARGET_NLE'`, `nle_package: null`. | Không có |
| **`F13`** | **PASS** | 2 `SeriesManager` độc lập trên cùng SQLite DB tranh chấp trên cả 3 hàm: `updateEpisode`, `promoteCandidateToApproved`, `updateSeriesCanon`. | Cả 3 cuộc đua: đúng `1` instance thành công, instance còn lại trả `REVISION_CONFLICT` và tự reload đúng dữ liệu mới nhất từ SQLite (`Winner A` rev `2`, promote rev `2`, `Bruno V2` rev `3`). | Không có |
| **`F14`** | **FAIL (BLOCKING)** | 6KB `RIFF/WEBP/VP8X` không bitstream; `RIFF/WEBP/VP8 ` có magic `0x9D 0x01 0x2A` + rác; JPEG `SOI+SOF0+SOS+rác+EOI`; WebP/JPEG thật FFmpeg; **và thử lại 2 file rác khi `ffmpegBin` không tồn tại**. | Có FFmpeg: 3 file giả đều `FAIL` (exit `2`: `WEBP_MISSING_BITSTREAM`, `WEBP_DECODE_FAILED`, `JPEG_DECODE_FAILED`); 2 file thật đều `PASS` (`pixel_decode_verified: true`). **NHƯNG thiếu FFmpeg: cả `fake_vp8` lẫn `fake_jpg` đều trả `PASS` (exit `0`, `IMAGE_VALID`, `pixel_decode_verified: false`)!** | **`MAJ-04`** |

---

## 4. Chi Tiết Các Lỗ Hổng Chặn Nghiệm Thu & Hướng Khắc Phục Bắt Buộc

### 4.1. `CRIT-01` — Vượt Kiểm Định Hash Master Trong `release-gate.mjs` (`F02`)
- **Vị trí:** `TOOLS/film-core/quality/release-gate.mjs:871-924`
- **Cơ chế khai thác:**
  1. Dòng `894` phân nhánh `if (chkShotId || chkTakeId)` mà không đối chiếu xem `chk.check_id` có phải check cấp master (`technical.*`, `continuity.*`, ...) hay không.
  2. Trong nhánh `if (chkShotId || chkTakeId)`, dòng `906` chỉ kiểm tra hash khi `if (explicitSubjectHash)`.
  3. Khi gán `shot_id: "SHOT_001", take_id: "TK_001"` lên toàn bộ 9 required check, bỏ trường `subject_hash`, và để `evidence: [{ artifact_id: "old_broken_master", sha256: sha256("COMPLETELY_DIFFERENT_OLD_BROKEN_MASTER") }]`, lệnh `quality/cli.mjs release-check` trả:
     `{"status": 0, "verdict": "PASS", "code": "RELEASE_GATE_PASS", "reasons": [], "manifest_null": false}`.
- **Khắc phục bắt buộc:**
  - Các check cấp master (`technical.*`, `continuity.*`, hoặc mọi required check trừ nhóm shot-scoped tường minh như `semantic.*`) **bắt buộc** phải ràng buộc với `masterSha` — bất kể payload có chèn `shot_id`/`take_id` hay không.
  - Mọi check cấp shot/take **bắt buộc** phải ràng buộc hash với `shotEntry.sha` (kiểm tra `explicitSubjectHash === shotEntry.sha` hoặc khi không có `explicitSubjectHash` thì `evidenceShas.includes(shotEntry.sha)`), không bao giờ bỏ qua kiểm hash.

### 4.2. `CRIT-02` — Tự Khai `APPROVED` / Bịa & Tái Sử Dụng `approval_event_id` Của Take (`F02`)
- **Vị trí:** `TOOLS/film-core/quality/release-gate.mjs:706-728`, `1210-1327`
- **Cơ chế khai thác (3 ca đều trả `status: 0, verdict: "PASS", manifest_null: false` qua CLI thật):**
  1. Không truyền `takeApprovals`, đặt `approval_event_id: "TOTALLY_FAKE_INVENTED_ID_NO_RECORD"` trên shot -> dòng `1297` (`if (suppliedTakeApprovals.length > 0)`) bỏ qua hoàn toàn việc kiểm chứng bản ghi phê duyệt!
  2. Không truyền `takeApprovals`, cả `SHOT_001` và `SHOT_002` dùng chung `approval_event_id: "apr_take_001"` -> `PASS`!
  3. Có truyền `takeApprovals` với bản ghi `apr_take_001` gắn `shot_id: "SHOT_001"` (bỏ `take_id`); `SHOT_002` (`TK_002`, cùng bytes hash) tái sử dụng `apr_take_001` -> dòng `1314` không kiểm `shot_id` và cho phép `rawTakeId` rỗng -> `PASS`!
- **Khắc phục bắt buộc:**
  - Khi `policy.pilot_rules?.require_approved_selected_takes !== false`, **luôn bắt buộc** tồn tại bản ghi take approval hợp lệ tương ứng trong `takeApprovals` / `approvals` cho từng `approval_event_id` của mọi selected take (bỏ điều kiện bỏ qua khi `suppliedTakeApprovals.length === 0`).
  - Bản ghi take approval bắt buộc khớp **cả** `take_id === t.take_id` (không cho rỗng), `shot_id` (nếu có phải khớp `t.shot_id`), và `subject_hash === t.sha256`; đồng thời cấm 2 shot/take khác nhau tái sử dụng chung 1 `approval_event_id`.
  - Cập nhật các positive fixture trong `tests/film-core/quality.test.mjs` cung cấp bản ghi `takeApprovals` thật.

### 4.3. `MAJ-01` — Vượt Hard-Cap Ngân Sách Qua `currency` Chưa Cấu Hình & Tái Sử Dụng Reservation (`F09`)
- **Vị trí:** `TOOLS/film-core/runtime/job-service.cjs:1042-1152`
- **Cơ chế khai thác (đều tái hiện thật):**
  1. Project `proj_f09` có policy hard cap `$1.00 USD` (đã giữ `$0.80`, Job 2 `$0.80 USD` bị chặn `402 BUDGET_EXCEEDED`). Gửi `POST /jobs/submit-grant` cho Job 3 kèm `{ currency: "EUR" }` -> dòng `1078` tìm policy `EUR` trả `null` -> trả **`HTTP 200, ok: true, budget_reservation_id: null`**, bỏ qua hoàn toàn hard cap USD!
  2. Tạo 1 reservation `$0.80` với `job_id: null` trên cap `$1.00`, truyền `budget_reservation_id` đó cho CẢ Job 1 và Job 2 -> dòng `1051` chỉ chặn khi `existingResv.job_id && existingResv.job_id !== job.job_id` -> cả 2 job trả **`ok: true`**!
  3. Reservation đã được đóng bằng `ACTUAL = $0.80` vẫn được `requestSubmitGrant` chấp nhận lại (**`ok: true`**) vì dòng `1062` chỉ kiểm `event_kind = 'RELEASE'`.
- **Khắc phục bắt buộc:**
  - Khi project/episode có active policy bất kỳ trong `costLedger`, nếu caller truyền `currency` không khớp policy đang hoạt động -> từ chối fail-closed `409 BUDGET_CURRENCY_POLICY_MISMATCH`.
  - Khi caller truyền tường minh `budget_reservation_id`, bắt buộc `existingResv.job_id === job.job_id` (cấm `null`), kiểm tra reservation chưa bị đóng bởi `RELEASE`, verified monetary `ACTUAL`, hay `ZERO_CHARGE_CONFIRMED`, và chưa bị gắn vào grant của job khác.

### 4.4. `MAJ-02` — Tự Bịa `evidence_locator` Trên Nhánh Legacy `result.ready` Của `POST /command-result` (`F04`)
- **Vị trí:** `TOOLS/ExtentionVideo/bridge/flow-bridge.js:1452-1473` (và `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js`)
- **Cơ chế khai thác:** Gửi `POST /command-result` cho lệnh `preupload_assets` với `{ command_id, status: "SUCCEEDED", result: { ready: [pngB] } }` (không có `provider_asset_id`, `evidence_locator`, `tabUrl`, `evidence_ref`). Bridge tự tạo `dom://flow/flow_proj_f04_leg/uploads/ref_b.png#cmd=...`, ghi `asset_uploads.status = 'READY'` và chuyển job từ `WAIT_ASSETS -> READY`!
- **Khắc phục bắt buộc:** Xóa chuỗi tổng hợp giả lập ở dòng `1469`. Chỉ truyền `evidence_locator` thật do extension gửi lên (`data.evidence_ref || data.evidenceRef || resObj.tabUrl` hoặc từ từng phần tử object); nếu thiếu bằng chứng thật thì để `recordUploadState` từ chối `VERIFICATION_EVIDENCE_REQUIRED` và giữ job ở `WAIT_ASSETS`. Chạy lại `build-mcpb.cjs` để đồng bộ bản `mcpb/server/flow-bridge.js`.

### 4.5. `MAJ-03` — Master Approval Bỏ Trống `policy_hash`/`policy_version`/`episode_id` Vẫn `PASS` (`F02`)
- **Vị trí:** `TOOLS/film-core/quality/release-gate.mjs:271-314`
- **Cơ chế khai thác:** Xóa 3 trường `policy_hash`, `policy_version`, `episode_id` khỏi `masterApr` rồi chạy `quality/cli.mjs release-check` -> trả **`status: 0, verdict: "PASS", manifest_null: false`**.
- **Khắc phục bắt buộc:** Trong ngữ cảnh release gate (hoặc qua cờ `requireStrictBinding: true` truyền từ `evaluateReleaseGate`), bắt buộc mọi bản ghi phê duyệt phát hành phải có đủ `policy_hash === policyHash`, `policy_version === policyVersion`, và `episode_id === episodeId` (thiếu -> `BLOCKED`).

### 4.6. `MAJ-04` — `media-validator.mjs` Fail-Open Khi FFmpeg Không Khả Dụng (`F14`)
- **Vị trí:** `TOOLS/film-core/postprod/media-validator.mjs:127-130`, `424-440`, `535-551`
- **Cơ chế khai thác:** Gọi `validateImageMedia(fakeVp8Path, { ffmpegBin: 'nonexistent_ffmpeg_12345' })` và `validateImageMedia(fakeJpgPath, { ffmpegBin: 'nonexistent_ffmpeg_12345' })` trên 2 file giả mạo chứa payload rác -> cả 2 trả **`verdict: "PASS", exit_code: 0, code: "IMAGE_VALID", pixel_decode_verified: false`**.
- **Khắc phục bắt buộc:** Khi `verifyPixelsWithFfmpeg !== false` mà FFmpeg không khả dụng, trả `verdict: 'BLOCKED'`, `exit_code: 4`, `code: 'TOOL_MISSING'` (nhất quán 100% với `validateVideoMedia`), tuyệt đối không trả `PASS / IMAGE_VALID` khi chưa giải mã được pixels.

---

## 5. Ghi Nhận Cấp `MINOR` (Khuyến Nghị Đóng Cùng Đợt)

1. **`MIN-01` (`TOOLS/film-core/quality/checks/semantic.mjs:688-691`):** Khi `targetRevision !== null` (VD `expectedRevision: 2`), `reviewRevision === null` vẫn vượt qua `revisionOk`; nên yêu cầu `reviewRevision !== null && String(reviewRevision) === String(targetRevision)`.
2. **`MIN-02` (`TOOLS/film-core/cli.mjs:211-219`, `TOOLS/film-core/quality/cli.mjs:294-315`):** `cli.mjs release-check` chưa chuyển tiếp `--base-dir`/`--studio-root` cho `runReleaseCheckFromFile`; `quality/cli.mjs` nên kiểm luôn `epManifest.policy_version` lệch để báo rõ `POLICY_OVERRIDE_FORBIDDEN`.
3. **`MIN-03` (`TOOLS/ExtentionVideo/bridge/flow-bridge.js:640`):** Kiểm `existingBatch.status === 'PREPARING'` trong khi `001_runtime.sql` chỉ định nghĩa `'CREATED'` trong `CHECK constraint`; nên thêm `existingBatch.status === 'CREATED'`.
4. **`MIN-04` (`TOOLS/ExtentionVideo/extension/background.js:2094-2131`):** Lệnh từ xa `submit_job` gọi trực tiếp `trustedFill` chưa đi qua `claim-lease`/`submit-grant`/`begin-submit` nếu có `jobId`.
5. **`MIN-05` (`TOOLS/ExtentionVideo/bridge/.runtime_data/`):** Đã xác nhận là DB của MCP daemon `flow-bridge.js` đang chạy (gitignored đúng chuẩn), không phải file test tồn đọng.

---

## 6. Kiểm Định Tái Xác Minh Round 2 (Final Independent Re-Audit — `2026-12-06`)

Sau đợt khắc phục Wave 3 của Agent 2, Agent 3 và khóa hồi quy của Agent 4, Agent 13 đã thực thi độc lập lại **toàn bộ 10 exploit probes từ Round 1 + 4 probe phụ nâng cao** trong `os.tmpdir()` (dọn sạch 100% sau khi chạy), chạy lại **8/8 cổng CI workspace** và toàn bộ **141 tests** với `FLOW_ENFORCE_MONEY_GATE='1'`.

### 6.1. Ma Trận Xác Nhận Đóng Kín 10/10 Phát Hiện Round 1

| Mã | Mức độ R1 | Trạng thái R2 | Bằng chứng Live Exploit Re-Probe Độc Lập (Round 2) |
| :-: | :---: | :---: | :--- |
| **`CRIT-01`** | CRITICAL | **CLOSED** | (a) Spoof cả 9 required checks gắn `shot_id`/`take_id`, bỏ `subject_hash`, evidence trỏ master hỏng -> **`exit 4 / BLOCKED / QA_SUBJECT_HASH_MISMATCH / manifest_null: true`**; (b) `semantic.character_count` bỏ `subject_hash` + evidence sai -> **`exit 4 / BLOCKED / QA_TAKE_MISMATCH / manifest_null: true`**; (c) `technical.decode` gắn `takeSha` thay vì `masterSha` -> **`exit 4 / BLOCKED / QA_SUBJECT_HASH_MISMATCH / manifest_null: true`**; positive control -> `exit 0 / PASS`. |
| **`CRIT-02`** | CRITICAL | **CLOSED** | (a) Bịa `approval_event_id` với `takeApprovals: []` -> **`exit 4 / BLOCKED / TAKE_APPROVAL_BINDING_MISMATCH / manifest_null: true`**; (b) 2 shot trùng `approval_event_id` -> **`exit 4 / BLOCKED / DUPLICATE_TAKE_APPROVAL_EVENT_ID / manifest_null: true`**; (c) `takeApproval` thiếu `take_id` tái dùng trên Shot 2 cùng bytes -> **`exit 4 / BLOCKED / DUPLICATE_TAKE_APPROVAL_EVENT_ID + TAKE_APPROVAL_BINDING_MISMATCH / manifest_null: true`**; (d) 1 shot có `takeApproval` thiếu `take_id` -> **`exit 4 / BLOCKED / TAKE_APPROVAL_BINDING_MISMATCH / manifest_null: true`**. |
| **`MAJ-01`** | MAJOR | **CLOSED** | (a) Live bridge `/jobs/submit-grant` truyền `currency: "EUR"` trên project có cap `USD` -> **`HTTP 409 / BUDGET_CURRENCY_POLICY_MISMATCH`**; (b) Reservation `job_id: null` -> **`409 RESERVATION_JOB_MISMATCH`**; (c) Reservation đóng `ACTUAL` -> **`409 RESERVATION_ALREADY_CLOSED`**; (d) Cross-job reservation -> **`409 RESERVATION_JOB_MISMATCH`**; (e) Reservation đã gắn grant job khác (ngay cả khi sửa DB `cost_events.job_id`) -> **`409 RESERVATION_ALREADY_BOUND`**. |
| **`MAJ-02`** | MAJOR | **CLOSED** | Live `mcpb/server/flow-bridge.js` nhận `POST /command-result` nhánh legacy `result.ready: [pngB]` với 0 bằng chứng -> **`recorded_count: 0`, `upload_errors: ["VERIFICATION_EVIDENCE_REQUIRED"]`, `job_status_remains: "WAIT_ASSETS"`**. `build-mcpb.cjs --check` -> **`PASS`** (canonical SHA-256 `4cd379e6047c6e5cb6e797c91d60ecf30a215d8486c67729466089f70d31dedb`, `errors: []`). |
| **`MAJ-03`** | MAJOR | **CLOSED** | Master approval xóa cả 3 trường -> **`exit 4 / BLOCKED / APPROVAL_MISSING_EPISODE_ID`**; xóa riêng `policy_hash` -> **`exit 4 / BLOCKED / APPROVAL_MISSING_POLICY_HASH`**; xóa riêng `episode_id` -> **`exit 4 / BLOCKED / APPROVAL_MISSING_EPISODE_ID`** (tất cả `manifest_null: true`). |
| **`MAJ-04`** | MAJOR | **CLOSED** | `validateImageMedia` trên `fake_vp8.webp` & `fake_jpg.jpg` với `ffmpegBin: 'nonexistent_ffmpeg_12345'` -> cả 2 trả **`verdict: "BLOCKED", exit_code: 4, code: "TOOL_MISSING", pixel_decode_verified: false`** (có FFmpeg thật -> `FAIL` exit `2`: `WEBP_DECODE_FAILED` / `JPEG_DECODE_FAILED`). |
| **`MIN-01`** | MINOR | **CLOSED** | `evaluateDialogueAndVoice` bỏ trống `revision` khi `expectedRevision: 2` -> **`verdict: "REVIEW", exit_code: 3, human_listening_verified: false, HUMAN_LISTENING_REVISION_MISMATCH`**. |
| **`MIN-02`** | MINOR | **CLOSED** | `cli.mjs release-check --base-dir <dir>` giải quyết đúng master tương đối (`exit 0 / PASS`); `episodeManifest.policy_version: "evil-policy-v99"` -> **`exit 2 / FAIL / POLICY_OVERRIDE_FORBIDDEN / manifest_null: true`**. |
| **`MIN-03`** | MINOR | **CLOSED** | Batch ở trạng thái `status = 'CREATED'` (dù đủ job trong DB) bị chặn **`409 BATCH_INCOMPLETE_RECOVERY_REQUIRED`**. |
| **`MIN-04`** | MINOR | **CLOSED** | Isolated VM `background.js` lệnh từ xa `submit_job` có `jobId`: (a) offline tại `claim-lease` -> **`providerSubmitCalls: 0`, `FAILED / BRIDGE_UNREACHABLE`**; (b) offline tại `begin-submit` -> **`providerSubmitCalls: 0`, `FAILED / BRIDGE_UNREACHABLE`**; (c) online -> chạy trọn **`claim-lease -> submit-grant -> begin-submit -> submit-result`**, `SUCCEEDED`. |
| **`MIN-05`** | INFO | **VERIFIED** | **0** tệp `.sqlite*` trong `TOOLS/film-core/` và `tests/`; **0** tệp `.sqlite*` tracked trong Git; `.runtime_data/` thuộc tiến trình MCP daemon đang chạy và được gitignore hợp lệ. |

### 6.2. Xác Nhận 8 Cổng CI & Bộ Test Đầy Đủ Round 2 (`FLOW_ENFORCE_MONEY_GATE='1'`)
- **Quản trị & Phạm vi:** `main` nguyên vẹn (`7b54ab8`); **0** thay đổi trên `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`; **0** tuyên bố `PILOT_ACCEPTED` / `LIVE_VERIFIED` / `NLE_VERIFIED` / `macOS SUPPORTED` sai sự thật.
- **8/8 Cổng Workspace CI:** `verify --profile film` (`12/12 PASS`), `build-mcpb --check` (`PASS`, `4cd379e6...`), `sync-skills --check` (`IN_SYNC`), `validate-kb` (`0 errors`), `validate-project-memory` (`PASS`), `repo-security-scan` (`0 CRITICAL`), `doctor --dry-run` (`PASS`, `mutations_performed: 0`), `audit-local-media.mjs` (`PASS`) — toàn bộ **exit `0`**.
- **Bộ Test Đầy Đủ (`FLOW_ENFORCE_MONEY_GATE='1'`):** **`141 / 141 PASS, 0 FAIL, 0 SKIP`** (`19 suites`, `95.77s`).

---

**Người lập biên bản:** Agent 13 — V3.1.1 Independent Adversary Red-Team Auditor  
**Phán quyết ký đóng cổng (Round 2 Final):** **`VERIFIED_OFFLINE_ACCEPTED`** (**`0 CRITICAL`**, **`0 MAJOR`**, **`0` kỹ thuật `MINOR` mở**; giữ nguyên ranh giới trung thực ngoài offline: `U19` live pilot & `SHOT_005` paid retake = `NOT_RUN`, `nle_import_status: XML_GENERATED_UNVERIFIED`, `macos_support: NOT_TESTED`, remote GitHub Actions chờ chạy khi push).
