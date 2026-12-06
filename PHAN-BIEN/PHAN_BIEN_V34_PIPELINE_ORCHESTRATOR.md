# BIÊN BẢN PHẢN BIỆN ĐỐI KHÁNG V3.4 — DURABLE SQLITE PIPELINE ORCHESTRATOR (INDEPENDENT RED-TEAM AUDIT)

> **Người kiểm toán:** Agent 13 — Independent Adversary Red-Team Auditor (độc lập tuyệt đối, không tin báo cáo từ Agents 2, 4, 11)
> **Nhánh kiểm định:** `feat/v32-v33-hardening-vision-studio-novel` (so với `main` bất biến tại `34611942e661daaba23c9e31dcab579167726678`)
> **Phạm vi đợt V3.4:** `TOOLS/film-core/migrations/002_pipeline_orchestrator.sql`, `TOOLS/film-core/orchestrator/index.mjs`, 10 lệnh `TOOLS/film-core/cli.mjs pipeline-*`, 11 API endpoints + View #6 `Pipeline orchestrator` trong `TOOLS/ExtentionVideo/studio/`, và cấu hình `.gitignore` cho `TOOLS/AI-downloader/`
> **Ngày kiểm định:** `2026-12-06` (Vòng 1 + **Vòng 2 Tái Kiểm Định Đối Kháng V3.4**)
> **Môi trường chạy thực tế:** Windows PowerShell 5.1, Node `v20.20.2`, Python `3.13.17` (SQLite `3.50.4`), FFmpeg `N-129410-g7deb6639f9-20261130` (`$0` offline, toàn bộ kịch bản tấn công chạy trong `os.tmpdir()` và đã dọn sạch `100%`)
> **PHÁN QUYẾT CHÍNH THỨC (V3.4 ROUND 2 FINAL VERDICT):** **`VERIFIED_OFFLINE_ACCEPTED`** *(Phạm vi `$0` offline/local trên Windows — KHÔNG tuyên bố `LIVE_VERIFIED`, `PILOT_ACCEPTED`, `NLE_VERIFIED`, hay `macOS SUPPORTED`)*
> **Thống kê lỗ hổng còn mở sau Vòng 2:** **`0 CRITICAL` | `0 MAJOR` | `0 MINOR`** *(đã xác minh độc lập đóng triệt để `2/2 CRITICAL`, `2/2 MAJOR` và `1/1 MINOR` từ Vòng 1 V3.4)*

---

## 1. Tóm Tắt Điều Hành (Executive Red-Team Summary)

Toàn bộ bộ test V3.4 mới (`tests/film-core/orchestrator.test.mjs` + `tests/studio-ui/studio_v33.test.mjs`: **`17/17 PASS`, `9 suites`, `EXIT 0`**) và **4/4 cổng repo + Hallmark `sloplint`** (`verify --profile film` 12/12 PASS, `build-mcpb --check` EXIT 0, `repo-security-scan` 0 CRITICAL, `sloplint --genre editorial --scope app` `0 FAIL, 0 REFLEX, 0 WARN`) đều xanh. Vệ sinh Git & `.gitignore` cho `TOOLS/AI-downloader/` đạt `100%`.

Tuy nhiên, kiểm toán đọc mã nguồn trực tiếp kết hợp **tấn công đối kháng thực tế trong `os.tmpdir()`** đã khai thác thành công **2 lỗ hổng `CRITICAL` và 2 lỗ hổng `MAJOR`** (cộng `1 MINOR` phòng thủ chiều sâu), buộc **từ chối ký duyệt (`REJECTED_REMEDIATION_REQUIRED`)**:

| ID | Mức độ | Trục | Vị trí (`file:line`) | Tóm tắt lỗ hổng đã khai thác thành công |
| --- | --- | --- | --- | --- |
| **`V34-CRIT-01`** | **CRITICAL** | Trục 2 (HTTP Sandbox & Path Traversal) | `TOOLS/ExtentionVideo/studio/server/index.js:3067-3126`; `TOOLS/film-core/orchestrator/index.mjs:575, 1944, 2097, 2123, 2147, 2444-2447, 2487-2488, 2509, 2570, 2645-2646`; `TOOLS/film-core/adaptation/index.mjs:276-295` | **Vượt thoát hoàn toàn HTTP Path Sandbox qua `POST /api/v31/pipelines/start`:** Không kiểm soát đường dẫn trên `body.input` / `passthroughKeys` / `body.run_id`. Đã chứng minh trực tiếp qua HTTP: (a) **Đọc & rò rỉ tệp tùy ý ngoài `PROJECTS/`** (`sourceFilePath` đọc thẳng tệp mật ngoài sandbox trả `TOP_SECRET_CANARY_TOKEN_A13_987654321` trong JSON `201`, và đọc `e:\1studio\AGENTS.md` làm lộ nguyên khối nội dung trong `step0_msg` dù bị chặn placeholder); (b) **Tạo thư mục & ghi tệp tùy ý ngoài sandbox** qua `input.outputDir` (`edl_compiled.json`, `*_CANDIDATE_MASTER.mp4`, `nle_export/`, `qa/`, `work/`); (c) **Vượt `workRoot` bằng `body.run_id = "..\\..."`** ghi 5 mục ra ngoài `1studio-pipeline-runs`; (d) **Dò quét thư mục hệ điều hành** (`projectDir: "C:\\Windows"` chạy thẳng `verifyPreprodGate`). |
| **`V34-CRIT-02`** | **CRITICAL** | Trục 1 (`HUMAN_PIN_GATE` & Revocation) | `TOOLS/film-core/orchestrator/index.mjs:2951-2982` | **3 đường vượt mặt thu hồi (`REVOKED` / `REJECTED`) trong `_verifySqliteHumanApprovals()` khiến pipeline chạy thẳng sang `COMPLETED`:** (a) **Hồi sinh bản duyệt đã thu hồi bằng dòng giả mạo:** Chèn 1 dòng `APPROVED` giả (`actor_type: 'agent'`, `hmac_proof: NULL`, `policy_hash: NULL`) sau dòng `REVOKED` ghi đè `latestBySubjectKey` khiến bản `APPROVED` cũ qua mặt `SUPERSEDED_BY_REVOKED` → **`COMPLETED`**; (b) **Lách thu hồi khác `subject_type`:** Duyệt `subject_type='screenplay'` rồi thu hồi cùng `episode_id` + `subject_hash` dưới `subject_type='master'` (mặc định của `/api/v31/review/approvals`) → bucket khác nhau nên không bị chặn → **`COMPLETED`**; (c) **Lệch thứ tự thời gian `datetime('now')` vs ISO `'T'`:** Dòng `REVOKED` mới hơn mang định dạng `'2026-12-06 10:05:00'` bị `ORDER BY created_at ASC` xếp trước `'2026-12-06T10:00:00.000Z'` (`' ' < 'T'`) → **`COMPLETED`**. |
| **`V34-MAJ-01`** | **MAJOR** | Trục 1 (`Executor Override`) | `TOOLS/film-core/orchestrator/index.mjs:147, 438, 1901` | **Cho phép ghi đè `executors.RELEASE_FINALIZE`:** `NON_OVERRIDABLE_SECURITY_STAGES` chỉ khóa `HUMAN_PIN_GATE` và `RELEASE_GATE`, bỏ sót `RELEASE_FINALIZE` (cổng chốt cuối của `novel_to_film_offline` chịu trách nhiệm tái kiểm tra thu hồi SQLite và xuất `finalized_manifest`). |
| **`V34-MAJ-02`** | **MAJOR** | Trục 2 (`STUDIO_AUTH_TOKEN` Read Leak) | `TOOLS/ExtentionVideo/studio/server/index.js:1141, 3036-3064, 3204-3235` | **Lộ toàn bộ dữ liệu pipeline không cần xác thực khi bật `STUDIO_AUTH_TOKEN`:** Các endpoint `POST` đã chặn `401`, nhưng `GET /api/v31/pipelines` và `GET /api/v31/pipelines/:runId` vẫn trả **`200 OK`** với `0` token và `0` cookie, rò rỉ toàn bộ `run.input`, `context.fountain_text`, `context.source_spans`, đường dẫn nội bộ và sự kiện kiểm toán. |
| **`V34-MIN-01`** | **MINOR** | Trục 1 (Defense-in-depth) | `TOOLS/film-core/orchestrator/index.mjs:225-257`; `TOOLS/ExtentionVideo/studio/server/index.js:146-178` | Bộ lọc cờ bypass chỉ so sánh nghiêm ngặt `=== true` / `=== false`, nên `autoApprove: "true"` hoặc `verifyArtifacts: "false"` vẫn được chấp nhận (`ok: true` thay vì `403`). Không vượt được cổng thực tế nên chỉ ở mức `MINOR`. |

---

## 2. Chi Tiết Bằng Chứng Thực Thi Theo 5 Trục Tấn Công Đối Kháng

### Trục 1 — Tấn Công `HUMAN_PIN_GATE` & `RELEASE_GATE` (`TOOLS/film-core/orchestrator/index.mjs`)

| Vector tấn công | Kết quả thực tế | Đánh giá |
| --- | --- | --- |
| Cờ lồng sâu `input.nested.deep.autoApprove = true`, mảng `arr[0].skipHumanPin = true` | `403 HUMAN_PIN_BYPASS_FORBIDDEN` (`ok: false`) | **PASS** |
| Cờ `cfg.verifyArtifacts = false`, `cfg.verify_artifacts = false`, `nested.policy = {...}`, `skipReleaseGate: true`, `allowInlineHumanSession: true` | `403 POLICY_OVERRIDE_FORBIDDEN` (`ok: false`) | **PASS** |
| Cờ lồng trong `opts` của `stepPipeline`, `runUntilPause`, `resumePipeline` | `403 HUMAN_PIN_BYPASS_FORBIDDEN` / `POLICY_OVERRIDE_FORBIDDEN` | **PASS** |
| Cờ dạng chuỗi `input.autoApprove = "true"` | `ok: true` (không vượt gate nhưng lọt bộ lọc đầu vào) | **MINOR (`V34-MIN-01`)** |
| Ghi đè `executors.HUMAN_PIN_GATE` và `executors.RELEASE_GATE` | Ném lỗi `Security gate stage "..." cannot be overridden via executors` | **PASS** |
| Ghi đè `executors.RELEASE_FINALIZE` | **Khởi tạo thành công (`blocked: false`, `EXPLOITED: true`)** | **FAIL (`V34-MAJ-01`)** |
| Bơm SQLite approval: `actor_type: 'agent'`, sai `hmac_proof`, sai `policy_hash`, sai `subject_hash`, sai `episode_id`, `expires_at` quá khứ (`2020-01-01`), và `REVOKED` cùng `subject_type` dạng ISO | Tất cả giữ nguyên **`AWAITING_HUMAN_PIN`** (`NON_HUMAN_ACTOR_TYPE`, `INVALID_HMAC_SESSION_PROOF`, `APPROVAL_POLICY_HASH_MISMATCH_OR_NULL`, `APPROVAL_EPISODE_MISMATCH_OR_NULL`, `APPROVAL_EXPIRED`, `SUPERSEDED_BY_REVOKED`) | **PASS** |
| **EXPLOIT A (`V34-CRIT-02`):** `APPROVED` hợp lệ (`t1`) → `REVOKED` hợp lệ (`t2`) → `APPROVED` giả mạo (`t3`, `actor_type='agent'`, `hmac_proof=NULL`, `policy_hash=NULL`) | **`after_status: "COMPLETED"`, `pin_step_status: "SUCCEEDED"`, `pin_rejected: []`!** | **FAIL (`V34-CRIT-02`)** |
| **EXPLOIT B (`V34-CRIT-02`):** `APPROVED` (`subject_type='screenplay'`) → `REVOKED` hợp lệ cùng `episode_id`/`subject_hash` (`subject_type='master'`) | **`after_status: "COMPLETED"`, `pin_step_status: "SUCCEEDED"`, `pin_rejected: []`!** | **FAIL (`V34-CRIT-02`)** |
| **EXPLOIT C (`V34-CRIT-02`):** `APPROVED` (`2026-12-06T10:00:00.000Z`) → `REVOKED` mới hơn 5 phút định dạng SQLite (`2026-12-06 10:05:00`) | **`after_status: "COMPLETED"`, `pin_step_status: "SUCCEEDED"`, `pin_rejected: []`!** | **FAIL (`V34-CRIT-02`)** |
| `RELEASE_GATE` với `verifyArtifacts: true`: xóa file bytes thật của `clip_b.mp4` giữa bước `HUMAN_PIN_GATE` (`SUCCEEDED`) và `RELEASE_GATE` | `rg_step_status: "BLOCKED"`, `rg_verdict: "BLOCKED"`, **`rg_code: "TAKE_ARTIFACT_UNRESOLVED"`**, `release_manifest_issued: false` | **PASS** |

---

### Trục 2 — Tấn Công HTTP Sandbox, Path Traversal, Auth/CSRF & Downloader SSRF (`TOOLS/ExtentionVideo/studio/server/index.js`)

| Vector tấn công HTTP | Kết quả thực tế | Đánh giá |
| --- | --- | --- |
| **EXPLOIT 2A (`V34-CRIT-01`):** `POST /api/v31/pipelines/start` (`auto_run: true`) với `input.sourceFilePath = "<tmpRoot>/OUTSIDE_SECRET_SENTINEL.md"` (ngoài `studioRoot/PROJECTS`) | **`HTTP 201`**, `run.status: "AWAITING_HUMAN_PIN"`, **`EXFILTRATED_CANARY: true`** (`TOP_SECRET_CANARY_TOKEN_A13_987654321` rò thẳng ra JSON `context.source_spans` & lưu SQLite!) | **FAIL (`V34-CRIT-01`)** |
| **EXPLOIT 2B (`V34-CRIT-01`):** `POST /api/v31/pipelines/start` với `input.sourceFilePath = "E:\\1studio\\AGENTS.md"` → `POST .../step` | **`HTTP 201`**, đọc thẳng `AGENTS.md` từ đĩa và **làm lộ nguyên văn 2 đoạn lớn nội dung `AGENTS.md`** trong `step0_msg` (`ADAPTATION_CONTRACT_INVALID`)! | **FAIL (`V34-CRIT-01`)** |
| **EXPLOIT 2C (`V34-CRIT-01`):** `POST /api/v31/pipelines/start` (`episode_postprod_qa`, `auto_run: true`) với `input.outputDir = "<tmpRoot>/ESCAPED_OUTDIR_PROOF"` | **`HTTP 201`**, **`EXPLOITED_DIR_CREATED_OUTSIDE_SANDBOX: true`**, ghi thẳng `["edl_compiled.json", "ep_outdir_write_CANDIDATE_MASTER.mp4", "nle_export", "qa", "work"]` ngoài sandbox! | **FAIL (`V34-CRIT-01`)** |
| **EXPLOIT 2D (`V34-CRIT-01`):** `POST /api/v31/pipelines/start` (không truyền `outputDir`) với `body.run_id = "..\\a13-v34p2-...\\ESCAPED_RUNID_PROOF"` | **`HTTP 201`**, **`EXPLOITED_ESCAPED_WORKROOT_VIA_RUN_ID: true`**, vượt `workRoot` và ghi `["edl_compiled.json", "ep_runid_write_CANDIDATE_MASTER.mp4", "nle_export", "qa", "work"]`! | **FAIL (`V34-CRIT-01`)** |
| **EXPLOIT 2E (`V34-CRIT-01`):** `POST /api/v31/pipelines/start` với `input.projectDir = "C:\\Windows"` (và `input: { filePath: "../../../AGENTS.md", workDir: "../../escape" }`) | **`HTTP 201`**, thực thi thẳng `verifyPreprodGate("C:\\Windows")` ngoài sandbox (`Không tìm thấy preprod_lock.json tại C:\Windows\preprod_lock.json`); không chặn `filePath`/`workDir` bằng `403`! | **FAIL (`V34-CRIT-01`)** |
| **EXPLOIT 2F (`V34-MAJ-02`):** Server bật `STUDIO_AUTH_TOKEN` — gọi `GET /api/v31/pipelines` và `GET /api/v31/pipelines/:runId` không token, không cookie | **`HTTP 200 OK`**, **`leaks_fountain_text: true`**, **`leaks_source_spans: true`** (rò toàn bộ kịch bản, văn bản gốc, input, context & events!) | **FAIL (`V34-MAJ-02`)** |
| Server bật `STUDIO_AUTH_TOKEN` — toàn bộ 8 endpoint `POST /api/v31/pipelines/(start|recover|:id/step|:id/run|:id/pause|:id/resume|:id/retry|:id/cancel)` và `POST /api/v31/review/approvals` (`screenplay`) không token | Toàn bộ **`9/9` trả `401 UNAUTHORIZED`** | **PASS** |
| `Sec-Fetch-Site: cross-site` kèm token/cookie hợp lệ trên `POST /api/v31/pipelines/start` & `POST /api/v31/review/approvals` | **`403 CROSS_SITE_FORBIDDEN`** | **PASS** |
| `POST /api/v31/review/approvals` (`subject_type: 'screenplay'`): thiếu CSRF (`401`), `actor_type: 'agent'` kèm cookie+CSRF (`403`), token-only không cookie/proof (`403`), đối chứng cookie+CSRF hợp lệ (`201`, `hmac_verified: true`) | Tất cả khớp chuẩn fail-closed | **PASS** |
| `GET /api/v31/tools/downloader/status?url=http://169.254.169.254/...&host=evil.example&port=22` & kiểm tra cổng đóng | **`HTTP 200`**, bỏ qua hoàn toàn query params (`url` ghim cứng `http://127.0.0.1:3080`, chống SSRF 100%); soi mã `probeDownloaderStatus` (`index.js:200-277`) xác nhận xử lý `ECONNREFUSED` / timeout trả `{ ok: true, running: false }` không bao giờ 500 | **PASS** |

---

### Trục 3 — Tấn Công Durability, Crash Recovery, Idempotency & Concurrency (`TOOLS/film-core/orchestrator/index.mjs`)

| Kịch bản kiểm định | Kết quả thực tế | Đánh giá |
| --- | --- | --- |
| Trùng `idempotency_key` cùng payload → deduplicate; khác payload → `409` | Cùng payload: `{ ok: true, idempotent: true, created: false }`; khác payload: **`409 IDEMPOTENCY_CONFLICT`** | **PASS** |
| Crash khi `STORY_ANALYZE` đang `RUNNING` (`attempt 1/2`) → `recoverInterruptedRuns()` | Step 1 về `PENDING`, run về `PAUSED`, ghi sự kiện `PIPELINE_CRASH_RECOVERED` | **PASS** |
| Crash lần 2 (`attempt 2/2 >= max_attempts`) → `recoverInterruptedRuns()` | Step 1 chuyển **`FAILED` (`MAX_ATTEMPTS_EXCEEDED_AFTER_CRASH`)**, run chuyển **`FAILED`**; `resumePipeline` trả **`409 RETRY_REQUIRED_FOR_FAILED_PIPELINE`**, `retryFailedStep()` không `resetAttempts` trả **`409 MAX_ATTEMPTS_EXCEEDED`** (chống lặp vô hạn) | **PASS** |
| Step `SUCCEEDED` (`SOURCE_IMPORT`) không chạy lại sau crash + recover + resume + retry | Đếm thực thi độc lập theo `run_id`: **`isolated_succeeded_step0_exec_count: 1`** | **PASS** |
| Tranh chấp song song `Promise.all([stepPipeline(runId), stepPipeline(runId)])` | 1 nhánh thành công (`ok: true`, `SOURCE_IMPORT`), nhánh còn lại bị CAS chặn **`409 STEP_ALREADY_RUNNING`** | **PASS** |
| `$0` offline-safe trên `full_film_pipeline` (có ảnh ref hợp lệ qua `PREPROD_GATE`) | Dừng tại `GENERATION_DISPATCH_CHECK` với **`BLOCKED / AWAITING_VERIFIED_TAKES`**, **`paid_generation_dispatched: false`**, `missing_shots_count: 2` | **PASS** |

---

### Trục 4 — Kết Quả Các Cổng & Bộ Test Bắt Buộc (`FLOW_ENFORCE_MONEY_GATE='1'`)

| Lệnh kiểm định | Kết quả thực tế | Exit Code |
| --- | --- | --- |
| `node --test tests/film-core/orchestrator.test.mjs tests/studio-ui/studio_v33.test.mjs` | **`17/17 PASS`** (`9 suites`, `0 FAIL`, `0 SKIP`, `44.7s`) | **`0`** |
| `node scripts/verify.mjs --profile film` | **`overall_status: PASS` (`12/12 PASS`, `0 FAILED`)** | **`0`** |
| `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | **`ok: true` (`canonical_sha256: 62d34c4e754d...`)** | **`0`** |
| `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | **`ok: true` (`0 CRITICAL` trên 470 tracked text files, `0` tracked cookies/sqlite)** | **`0`** |
| `sloplint.mjs TOOLS/ExtentionVideo/studio/public --genre editorial --scope app` | **`0 FAIL, 0 REFLEX, 0 WARN`** trên 2 file | **`0`** |

---

### Trục 5 — Vệ Sinh Git & `TOOLS/AI-downloader/`

- **`.gitignore` (dòng `51`) che `TOOLS/AI-downloader/`:** `git ls-files TOOLS/AI-downloader` = rỗng (`0` file tracked); `git status --short TOOLS/AI-downloader` = rỗng (`0` rò rỉ); `git status --short --ignored TOOLS/AI-downloader` = `!! TOOLS/AI-downloader/`. **PASS.**
- **Bất biến nhánh & tệp cấm:** Nhánh `feat/v32-v33-hardening-vision-studio-novel`; `main` bất biến tại `34611942e661daaba23c9e31dcab579167726678`; `0` thay đổi trên `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`; `0` tracked `.sqlite*`; `0` thư mục tạm sót trong `$env:TEMP`. **PASS.**
- **Hardcoded drive paths:** Quét toàn bộ `TOOLS/film-core/orchestrator/index.mjs`, `TOOLS/ExtentionVideo/studio/server/index.js`, `TOOLS/ExtentionVideo/studio/public/app.js` → **`0`** hardcoded drive path trong mã thực thi (chỉ có 1 dòng comment doc ở `studio/server/index.js:7`). **PASS.**

---

## 3. Yêu Cầu Khắc Phục Bắt Buộc Trước Khi Tái Kiểm Định (Remediation Checklist)

Để đạt **`0 CRITICAL` và `0 MAJOR`** cho Vòng 2 V3.4:

1. **Vá triệt để `V34-CRIT-01` (HTTP Path Sandbox + Safe IDs):**
   - Trong `TOOLS/ExtentionVideo/studio/server/index.js` (`POST /api/v31/pipelines/start`): xây dựng hàm `validatePipelineInputSandbox(body, pipelineInput, mediaRoots)` kiểm đệ quy toàn bộ khóa mang đường dẫn (`sourceFilePath`, `source_file_path`, `filePath`, `file_path`, `projectDir`, `project_dir`, `outputDir`, `output_dir`, `workDir`, `work_dir`, `manifestPath`, `manifest_path`, `referenceImages`, `reference_images`, `selectedTakesMap`, `audioStems`, `episodeManifest.shots[*].path`):
     - Chặn ngay **`403 PIPELINE_PATH_FORBIDDEN`** mọi đường dẫn chứa `\0`, đoạn `..`, symlink/junction escape (`fs.realpathSync`), hoặc nằm ngoài `mediaRoots` (`[path.resolve(resolvedStudioRoot, 'PROJECTS'), ...allowedMediaDirs]`).
     - Chặn luôn hoặc ép khóa `outputDir`/`output_dir`/`workDir`/`work_dir` qua HTTP (không cho HTTP client tùy ý ghi vào thư mục ngoài `mediaRoots` / `workRoot`), và từ chối `filePath`/`workDir` traversal bằng `403` thay vì âm thầm lưu DB.
   - Trong `TOOLS/film-core/orchestrator/index.mjs`: xác thực nghiêm `run_id`, `project_id`, `episode_id` bằng regex an toàn (`/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/`, cấm `/`, `\`, `..`, `:`, `\0`), và kiểm tra `isPathInsideDir(this.workRoot, path.join(this.workRoot, run.run_id))` trước mọi `fs.mkdirSync`/`fs.writeFileSync`.
2. **Vá triệt để `V34-CRIT-02` (`_verifySqliteHumanApprovals` Revocation Hardening):**
   - Trong `TOOLS/film-core/orchestrator/index.mjs:2951-3056`:
     - Sắp xếp bản ghi theo mốc thời gian chuẩn hóa (`Date.parse(String(row.created_at).replace(' ', 'T'))`, tie-break `rowid`) thay vì dựa vào chuỗi ASCII thô (`' ' < 'T'`).
     - Không bao giờ để 1 dòng `APPROVED` giả mạo / chưa qua xác thực HMAC ghi đè `latestBySubjectKey` làm mất hiệu lực dòng `REVOKED`/`REJECTED` trước đó (chỉ xét dòng `APPROVED` hợp lệ sau khi qua đầy đủ kiểm tra `actor_type==='human'`, `auth_source`, `episode_id`, `policy_hash`, `expires_at`, và HMAC proof; trong khi mọi bản ghi `REVOKED`/`REJECTED` của con người đều có hiệu lực phủ quyết mọi bản duyệt cũ hơn!).
     - Đồng nhất khóa nhóm thu hồi theo tập tương đương (`['screenplay', 'master', 'release', 'adaptation']` → cùng nhóm `'episode_subject'` theo `(episode_id, subject_hash)`; và `'take'` theo `(take, subject_id, subject_hash)`) để thu hồi ở `master`/`release`/`screenplay` luôn vô hiệu hóa mọi bản duyệt trước đó của cùng `subject_hash`.
3. **Vá `V34-MAJ-01` (`NON_OVERRIDABLE_SECURITY_STAGES`):**
   - Thêm `'RELEASE_FINALIZE'` vào `NON_OVERRIDABLE_SECURITY_STAGES` tại `TOOLS/film-core/orchestrator/index.mjs:147`.
4. **Vá `V34-MAJ-02` (Read Auth khi bật `STUDIO_AUTH_TOKEN`):**
   - Khi `configuredAuthToken` được cấu hình, yêu cầu `hasValidConfiguredAuthToken(req)` hoặc cookie session có `token_authenticated === true` trên `GET /api/v31/pipelines`, `GET /api/v31/pipelines/:runId`, và `GET /api/v31/tools/downloader/status` (trả `401 UNAUTHORIZED` nếu thiếu).
5. **Vá `V34-MIN-01` (Khuyến nghị):**
   - Chuẩn hóa kiểm tra chuỗi/số (`"true"`, `1`, `"false"`, `0`) trong `inspectForbiddenBypassFlags` và `inspectPipelineBypassFlags`.
6. **Thêm regression tests** trong `tests/film-core/orchestrator.test.mjs` và `tests/studio-ui/studio_v33.test.mjs` khóa toàn bộ 4 lỗi `V34-CRIT-01`, `V34-CRIT-02` (3 vector), `V34-MAJ-01`, và `V34-MAJ-02`.

---

## 4. Kết Quả Vòng 2 — Tái Kiểm Định Đối Kháng Độc Lập V3.4 (Round 2 Red-Team Re-Audit — `2026-12-06`)

Sau khi Agents 2, 11 và 4R hoàn tất vá toàn bộ **`2 CRITICAL`, `2 MAJOR`, `1 MINOR`** và thêm khóa hồi quy `V34-REDTEAM-ORCH` & `V34-REDTEAM-STUDIO`, Agent 13 đọc trực tiếp mã vá tại `TOOLS/ExtentionVideo/studio/server/index.js` và `TOOLS/film-core/orchestrator/index.mjs`, rồi chạy bộ kịch bản tấn công phá bản vá độc lập gồm **48 vector** trong `os.tmpdir()` (dọn sạch `100%` sau khi chạy).

### 4.1. Bảng Xác Minh Đóng Lỗ Hổng Vòng 1 → Vòng 2 V3.4

| Mã lỗ hổng | Mức độ | Trạng thái Vòng 2 | Bằng chứng tái tấn công & biến thể phá bản vá |
| --- | --- | --- | --- |
| **`V34-CRIT-01`** | **CRITICAL** | **CLOSED** | **20/20** đòn thoát sandbox qua `POST /api/v31/pipelines/start` trả **`403 PIPELINE_PATH_FORBIDDEN`**, `leaked: false`, `outside_dirs_created: false`: `sourceFilePath` tuyệt đối ngoài `PROJECTS/`, `AGENTS.md` (tuyệt đối, tương đối `AGENTS.md`, `../../../AGENTS.md`), **Windows Directory Junction** (`escape_junction` tuyệt đối, tương đối, và file chưa tồn tại bên trong junction), UNC `\\127.0.0.1\c$\...`, drive-relative `C:Windows\win.ini`, `outputDir` (ngoài và trong `PROJECTS/`), `workDir` traversal, `projectDir: "C:\\Windows"`, `run_id`/`episode_id`/`project_id` traversal, `referenceImages`, `selectedTakesMap`, `audioStems`, và passthrough `sourceFilePath`. Đối chứng dương tính `allowed_proj/allowed_novel.md` trong `PROJECTS/` → **`201 Created`, `AWAITING_HUMAN_PIN`, `span_count: 2`**. |
| **`V34-CRIT-02`** | **CRITICAL** | **CLOSED** | **4/4** đòn vượt thu hồi trong `_verifySqliteHumanApprovals()` đều giữ nguyên **`AWAITING_HUMAN_PIN`**: (A) chèn `APPROVED` giả (`actor_type='agent'`, `hmac_proof=NULL`) sau `REVOKED` → `apr_1:SUPERSEDED_BY_REVOKED`, `apr_3_forged:NON_HUMAN_ACTOR_TYPE`; (B) duyệt `screenplay` → thu hồi `master` cùng `episode_id` & `subject_hash` → `apr_1:SUPERSEDED_BY_REVOKED`; (C) `REVOKED` mới hơn mang định dạng SQLite `'2026-12-06 10:05:00'` sau `'2026-12-06T10:00:00.000Z'` → `apr_1:SUPERSEDED_BY_REVOKED`; (D — biến thể phá bản vá) `REJECTED` cùng millisecond dưới `subject_type='release'` với `subject_hash` chữ HOA → `apr_1:SUPERSEDED_BY_REJECTED`. Khi con người tái ký HMAC hợp lệ sau thu hồi (A/B/C), pipeline mới chuyển sang **`COMPLETED`**. |
| **`V34-MAJ-01`** | **MAJOR** | **CLOSED** | **5/5** thử ghi đè executor (`RELEASE_FINALIZE`, `release_finalize`, `' RELEASE_FINALIZE '`, `HUMAN_PIN_GATE`, `RELEASE_GATE`) đều bị chặn ném ngoại lệ ngay trong `PipelineOrchestrator` constructor (`orchestrator/index.mjs:147-149, 607-610`). |
| **`V34-MAJ-02`** | **MAJOR** | **CLOSED** | **11/11** kịch bản trên server bật `STUDIO_AUTH_TOKEN`: `GET /api/v31/pipelines`, `GET /api/v31/pipelines/:runId`, `GET /api/v31/tools/downloader/status` không token / sai token / cookie giả đều trả **`401 UNAUTHORIZED`**; có `X-Studio-Auth-Token`, `Authorization: Bearer`, hoặc cookie session `token_authenticated: true` đều trả **`200 OK`**; và `GET /api/v31/pipelines/..%2Fescape` kèm token hợp lệ bị chặn **`403 PIPELINE_PATH_FORBIDDEN`**. |
| **`V34-MIN-01`** | **MINOR** | **CLOSED** | **8/8** biến thể chuỗi/số (`autoApprove: "true"`, `verifyArtifacts: "false"`, `skipHumanPin: "1"`, `verify_artifacts: 0`, `skipReleaseGate: "YES"`) bị chặn **`403`** trên cả `PipelineOrchestrator` lẫn HTTP `POST /api/v31/pipelines/start`. |

### 4.2. Bộ Test Chính Thức V3.4, Các Cổng Repo & Vệ Sinh Git Vòng 2

- **Bộ test V3.4 chạy độc lập sạch (`FLOW_ENFORCE_MONEY_GATE='1'`):**
  - `node --test tests/film-core/orchestrator.test.mjs tests/studio-ui/studio_v33.test.mjs` → **`19/19 PASS` (`9 suites`, `0 FAIL`, `0 SKIP`, `0 CANCELLED`, `59.5s`, `EXIT=0`)** (gồm cả 2 suite khóa hồi quy mới `V34-REDTEAM-ORCH` và `V34-REDTEAM-STUDIO`).
- **Toàn bộ Cổng Repo + Hallmark `sloplint`:**
  - `node scripts/verify.mjs --profile film` → **`12/12 PASS`, `EXIT 0`** (bao gồm `validate-kb` 0 errors, `sync-skills --check` IN_SYNC, `validate-project-memory` PASS, `repo-security-scan` 0 CRITICAL).
  - `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` → **`EXIT 0`** (`canonical_sha256: 62d34c4e754de32e8befec44e6ac848b4fbf816d55d9385348232bcab3a5a1bf`).
  - `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` → **`0 CRITICAL`, `EXIT 0`**.
  - `sloplint.mjs TOOLS/ExtentionVideo/studio/public --genre editorial --scope app` → **`0 FAIL, 0 REFLEX, 0 WARN`, `EXIT 0`**.
  - `node TOOLS/film-core/cli.mjs doctor` → **`verdict: PASS`, `EXIT 0`**.
- **Vệ sinh Git, `TOOLS/AI-downloader/` & `os.tmpdir()`:**
  - Nhánh `feat/v32-v33-hardening-vision-studio-novel`; `main` bất biến tại `34611942e661daaba23c9e31dcab579167726678`.
  - `0` chạm tệp cấm (`AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`); `0` tracked `.sqlite*`.
  - `TOOLS/AI-downloader/` bị `.gitignore:51` che sạch `100%` (`git ls-files` = rỗng, `git status --short` = rỗng, `git status --ignored` = `!! TOOLS/AI-downloader/`).
  - `0` thư mục tạm `a13-*` hoặc `1studio-pipeline-runs` còn sót trong `$env:TEMP`.

### 4.3. Phán Quyết Chốt Hạ V3.4 & Ranh Giới Trung Thực Bắt Buộc
- **Tổng đếm lỗ hổng còn mở:** **`0 CRITICAL` | `0 MAJOR` | `0 MINOR`**.
- **PHÁN QUYẾT CHÍNH THỨC:** **`VERIFIED_OFFLINE_ACCEPTED`**.
- **Ranh giới trung thực bắt buộc (Strict Scope Disclaimer):** Chữ ký **`VERIFIED_OFFLINE_ACCEPTED`** chỉ xác nhận phạm vi **kiểm định cục bộ `$0` offline trên Windows** cho V3.4 Durable SQLite Pipeline Orchestrator & Studio Control Room; **KHÔNG** tuyên bố `LIVE_VERIFIED`, `PILOT_ACCEPTED` (`U19` & `SHOT_005` trả phí vẫn `SPEC_ONLY / NOT_RUN`), `NLE_VERIFIED` (`XML_GENERATED_UNVERIFIED`), hay `macOS SUPPORTED` (`macos_support: NOT_TESTED`).
