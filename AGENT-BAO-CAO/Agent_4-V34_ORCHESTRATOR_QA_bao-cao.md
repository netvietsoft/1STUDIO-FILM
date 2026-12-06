# BÁO CÁO NGHIỆM THU ĐỘC LẬP — AGENT 4R (V3.4 DURABLE SQLITE PIPELINE ORCHESTRATOR QA, CLEAN-CHECKOUT & STUDIO E2E)

- **Vai trò:** Agent 4R — V3.4 Independent QA, Clean-Checkout & Studio E2E Engineer
- **Nhánh Git:** `feat/v32-v33-hardening-vision-studio-novel` (`main` bất biến tại `3461194`)
- **Ngày hoàn tất:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Môi trường kiểm chứng:** Windows (Node `v20.20.2`, Python `3.13.17` / SQLite `3.50.4` WAL `synchronous=FULL`, FFmpeg `N-129410-g7deb6639f9-20261130`, Playwright Chromium headless)
- **Trạng thái xác minh trung thực (`verification_status`):** **`OFFLINE_VERIFIED_100_PCT_PASS`** (`0` external npm dependencies, `0` Docker/Temporal, `0` hardcoded drive paths, `$0` paid calls; live paid generation = `LIVE_NOT_RUN`, NLE GUI import = `MANUAL_NOT_RUN`, macOS = `NOT_TESTED`)
- **Tuân thủ tuyệt đối `files_allowed`:** Chỉ tạo/sửa đúng 3 tệp được cấp quyền (`tests/film-core/orchestrator.test.mjs`, `tests/studio-ui/studio_v33.test.mjs`, `AGENT-BAO-CAO/Agent_4-V34_ORCHESTRATOR_QA_bao-cao.md`); **`0` chỉnh sửa** vào `TOOLS/`, `Docs/`, `scripts/`, `.github/`, `AGENTS.md`, `main`.

---

## 1. Phạm Vi Tệp Sở Hữu & Mã Băm SHA-256

| Tệp | Loại | Kích thước (bytes) | SHA-256 |
| :--- | :---: | ---: | :--- |
| `tests/film-core/orchestrator.test.mjs` | Mới (`ORCH-01 .. ORCH-05` + `V34-REDTEAM-ORCH`) | `49734` | `4dbd97e20d6c204d07ca819dee1fa680ced34a6ab8bd4b4c1d9f113052515a40` |
| `tests/studio-ui/studio_v33.test.mjs` | Sửa (Suite V3.4 `V34-PIPE-01..02` + `V34-REDTEAM-STUDIO`) | `74948` | `5802444e582d7442250f0286c91a51898b09c1ea2a22d6e1156040a38f4f192c` |
| `AGENT-BAO-CAO/Agent_4-V34_ORCHESTRATOR_QA_bao-cao.md` | Mới (Biên bản kiểm định này) | — | — |

---

## 2. Kết Quả Chạy Toàn Bộ 8 Tệp Test (`FLOW_ENFORCE_MONEY_GATE=1`)

### 2.1. Workspace Hiện Tại vs 100% Clean Git Checkout Simulation (`os.tmpdir()`, 519 files, 0 `TOOLS/AI-downloader/`, 0 `.mp4`/`.sqlite*`/`corpus.jsonl`/`RESOURES/`/`Tailieunangcap/`/`Phantich/`/untracked `PROJECTS/`)

| # | Tệp Test | Suites | Workspace (PASS / FAIL / SKIP) | Thời lượng WS | Clean Checkout (PASS / FAIL / SKIP) | Thời lượng Clean | Exit |
| :-: | :--- | :-: | :---: | ---: | :---: | ---: | :-: |
| 1 | `tests/film-core/runtime.test.mjs` | 5 | **35 / 0 / 0** | `118.71s` | **35 / 0 / 0** | `92.36s` | `0` |
| 2 | `tests/film-core/quality.test.mjs` | 5 | **31 / 0 / 0** | `11.74s` | **31 / 0 / 0** | `11.25s` | `0` |
| 3 | `tests/film-core/postprod_series_cost_ops.test.mjs` | 7 | **42 / 0 / 0** | `50.18s` | **42 / 0 / 0** | `41.48s` | `0` |
| 4 | `tests/film-core/v32_vision_audio_adaptation.test.mjs` | 1 | **6 / 0 / 0** | `9.43s` | **6 / 0 / 0** | `9.26s` | `0` |
| 5 | `tests/film-core/orchestrator.test.mjs` *(mới V3.4 + Red-Team)* | 1 | **6 / 0 / 0** | `82.83s` | **5 / 0 / 0**\* | `37.65s` | `0` |
| 6 | `tests/studio-ui/studio_v33.test.mjs` *(+3 V3.4 & Red-Team)* | 8 | **13 / 0 / 0** | `34.00s`+ | **12 / 0 / 0**\* | `31.96s` | `0` |
| 7 | `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` | 4 | **43 / 0 / 0** | `5.85s` | **43 / 0 / 0** | `3.28s` | `0` |
| 8 | `TOOLS/FilmOS/tests/security_hardening.test.mjs` | 1 | **7 / 0 / 0** | `3.41s` | **7 / 0 / 0** | `3.54s` | `0` |
| — | **TỔNG CỘNG (8 TỆP / 32 SUITES)** | **32** | **183 / 0 / 0** | **`316s`** | **181 / 0 / 0**\* | **`230.78s`** | **`0`** |

> **So với V3.3 (`174/174 PASS`):** Tăng lên **`183 / 183 PASS`** (`+6` trong `orchestrator.test.mjs` gồm `ORCH-01..05` & `V34-REDTEAM-ORCH`, `+3` trong `studio_v33.test.mjs` gồm `V34-PIPE-01..02` & `V34-REDTEAM-STUDIO`).
> \* *Ghi chú trung thực:* Đợt Clean Checkout full 8 tệp (`181/181 PASS`) chạy ngay trước khi bổ sung 2 khóa hồi quy thuần `os.tmpdir()` `V34-REDTEAM-ORCH` & `V34-REDTEAM-STUDIO`; ngay sau khi bổ sung, chạy xác minh trực tiếp `node --test tests/film-core/orchestrator.test.mjs tests/studio-ui/studio_v33.test.mjs` (`FLOW_ENFORCE_MONEY_GATE=1`) đạt **`19 / 19 PASS`, `9 suites`, `0 FAIL`, `0 SKIP`** (`82.97s`, `EXIT 0`, không phụ thuộc đĩa ngoài).

### 2.2. Các Cổng Hệ Thống & An Ninh Repo (Workspace & Clean Checkout)

| Cổng Kiểm Định | Workspace | Clean Git Checkout (`519` files) | Ghi chú bằng chứng |
| :--- | :---: | :---: | :--- |
| `node scripts/audit-local-media.mjs` | **PASS (`exit 0`)** (`POPULATED_LOCAL_DISK`) | **PASS (`exit 0`, `0.23s`)** (`CLEAN_GIT_CHECKOUT`) | Tách bạch tuyệt đối đĩa local và CI clean checkout |
| `node scripts/verify.mjs --profile film` | **PASS (`12/12`, `exit 0`)** | **PASS (`12/12`, `exit 0`, `0.77s`)** | Đủ toolchain Node/Python/SQLite/FFmpeg, contracts, KB sync, Project Memory |
| `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | **PASS (`exit 0`)** | **PASS (`exit 0`, `0.19s`)** | `canonical_sha256: 62d34c4e754de32e8befec44e6ac848b4fbf816d55d9385348232bcab3a5a1bf`, `errors: []` |
| `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | **PASS (`0 CRITICAL`, `exit 0`)** | **PASS (`0 CRITICAL`, `exit 0`, `0.79s`)** | `475` text files scanned trong Clean Checkout, `tracked_sqlite_files: []`, `tracked_cookie_files: []` |
| Quét thư mục/tệp cấm trong Clean Checkout | — | **PASS (`0` tệp cấm)** | `forbiddenPresent: []` (0 `TOOLS/AI-downloader/`, 0 `.mp4`, 0 `.sqlite*`, 0 `corpus.jsonl`, 0 `RESOURES/`, 0 `Tailieunangcap/`, 0 `Phantich/`) |
| Quét hardcoded drive path trong 2 tệp test V3.4 | **PASS (`0` matches)** | **PASS (`0` matches)** | 0 đường dẫn Windows cứng |
| Dọn dẹp thư mục tạm Clean Checkout | **VERIFIED** | **VERIFIED** | `cleanupVerified: true` (`!fs.existsSync(cleanDir)`) trong `finally` |

---

## 3. Chi Tiết Kiểm Chứng Hạng Mục V3.4 (`ORCH-01..05` & `V34-PIPE-01..02`)

### 3.1. Bộ Kiểm Thử Lõi Orchestrator (`tests/film-core/orchestrator.test.mjs`)
- **`ORCH-01` (Migration & Idempotency):** Xác nhận `FilmCoreDb.migrate()` nạp cả `001_runtime.sql` + `002_pipeline_orchestrator.sql` tạo đúng **`24` bảng**, `PRAGMA journal_mode = wal`, `PRAGMA synchronous = 2 (FULL)`, `schema_migrations = [1, 2]`; `createPipelineRun` cùng `idempotency_key` + cùng input trả `idempotent: true`, khác input trả **`409 IDEMPOTENCY_CONFLICT`**; rights `UNKNOWN` và `REVOKED` đều fail-closed `BLOCKED` tại `SOURCE_IMPORT`.
- **`ORCH-02` (Crash Recovery & Exact Checkpoint Resume):** Chạy `novel_to_film_offline` qua `SOURCE_IMPORT` và `STORY_ANALYZE` -> giả lập crash ngay sau khi claim `ADAPTATION_PLAN` thành `RUNNING` -> mở hoàn toàn mới `FilmCoreDb` + `PipelineOrchestrator` -> `stepPipeline` trước recovery trả `409 STEP_ALREADY_RUNNING` -> `recoverInterruptedRuns()` đưa `ADAPTATION_PLAN` về `PENDING`, đặt run về `PAUSED`, ghi event **`PIPELINE_CRASH_RECOVERED`** -> `resumePipeline()` + `runUntilPause()` CHỈ chạy `['ADAPTATION_PLAN', 'SCREENPLAY_COMPILE', 'HUMAN_PIN_GATE']` (xác minh `SOURCE_IMPORT` & `STORY_ANALYZE` giữ nguyên `attempt_count === 1`, **0 lần chạy lại**) và dừng cứng tại `AWAITING_HUMAN_PIN`.
- **`ORCH-03` (Anti-Bypass & Forgery Locks):** Chặn **`403 HUMAN_PIN_BYPASS_FORBIDDEN`** với `autoApprove`, `skipHumanPin`, `bypassHumanPin`, nested `bypass_human_pin`; chặn **`403 POLICY_OVERRIDE_FORBIDDEN`** với `verifyArtifacts: false`, inline `policy`, `skipReleaseGate`, `allowInlineHumanSession: true` (kể cả trong `opts` của `runUntilPause`/`resumePipeline`); constructor ném lỗi khi cố override `executors.HUMAN_PIN_GATE` hoặc `executors.RELEASE_GATE`; bản ghi giả mạo trong SQLite `approvals` (`actor_type: 'agent'`, sai `hmac_proof`, `policy_hash = NULL`) bị loại toàn bộ (`NON_HUMAN_ACTOR_TYPE`, `INVALID_HMAC_SESSION_PROOF`, `APPROVAL_POLICY_HASH_MISMATCH_OR_NULL`); chỉ Human Pin thật ký out-of-band HMAC hợp lệ mới hoàn tất `RELEASE_FINALIZE` (`status: 'COMPLETED'`, có 64-hex `finalized_manifest_hash`).
- **`ORCH-04` (`episode_postprod_qa` Real E2E):** Sinh thật 2 clip FFmpeg BT.709 24fps + 3 WAV stems (`Bus1_Dialogue`, `Bus2_Ambience`, `Bus3_Music`) + PNG tham chiếu + short policy -> chạy thật `PREPROD_GATE` -> `EDL_COMPILE` -> `RENDER_AND_NLE` -> `TECHNICAL_AND_MEDIA_QA` (real `technical.py`, `vision-observer.mjs` `local_deterministic` với `vlm_semantic_verified: false`, `audio-analyzer.py`, `contact-sheet.py` `contact_sheet_empty_cells === 0`, tồn tại master MP4 & NLE XML trên đĩa) -> dừng ở `AWAITING_HUMAN_PIN` (3 subjects: master + 2 takes) -> ký out-of-band HMAC cho cả 3 -> `resumePipeline()` + `runUntilPause()` chạy đúng `['HUMAN_PIN_GATE', 'RELEASE_GATE']` -> `RELEASE_GATE` trả **`verdict: 'PASS'`, `status: 'COMPLETED'`** kèm `release_manifest` hợp lệ!
- **`ORCH-05` (`full_film_pipeline`, Pause/Retry/Cancel & Unified CLI):** `full_film_pipeline` chạy 100% `$0` offline-safe, dừng `BLOCKED` ở `GENERATION_DISPATCH_CHECK` với `error_code: 'AWAITING_VERIFIED_TAKES'` & `paid_generation_dispatched: false`; xác minh `pausePipeline`, `retryFailedStep` (không chạy lại stage đã `SUCCEEDED`), `cancelPipeline` (`409 PIPELINE_ALREADY_TERMINAL` khi resume sau cancel); chạy thực thi subprocess `TOOLS/film-core/cli.mjs` qua trọn bộ `pipeline-start --auto-run` (exit `3` `REVIEW`), `pipeline-status`, `pipeline-list`, `pipeline-pause`, `pipeline-resume`, `pipeline-cancel`, `pipeline-recover` (exit `0`, `recovered_count: 1`).

### 3.2. Bộ Kiểm Thử Studio V3.4 API & Downloader (`tests/studio-ui/studio_v33.test.mjs`)
- **`V34-PIPE-01`:** Xác minh `#view-pipelines` có trong HTML; `POST /api/v31/pipelines/start` (`novel_to_film_offline`, `auto_run: true`) trả `201`, dừng `AWAITING_HUMAN_PIN` với 4 chặng `SUCCEEDED`; chặn `403` cho `autoApprove`/`skipHumanPin`/`verifyArtifacts: false`/`policy`; trả `409 IDEMPOTENCY_CONFLICT` khi trùng `idempotency_key` khác input; ký Human Pin `screenplay` qua `POST /api/v31/review/approvals` (cookie + `X-Studio-CSRF` -> `201`, `hmac_verified: true`) -> `resume` + `run` đạt **`COMPLETED`** với `executed_stages = ['HUMAN_PIN_GATE', 'RELEASE_FINALIZE']` và `attempt_count === 1` trên 4 chặng trước.
- **`V34-PIPE-02`:** Bật `STUDIO_AUTH_TOKEN` -> `POST /api/v31/pipelines/start` thiếu token bị chặn **`401 UNAUTHORIZED`**; xác minh trọn bộ `GET /api/v31/pipelines`, `GET /api/v31/pipelines/:runId`, `step`, `pause`, `retry`, `cancel`, `recover`; xác minh **`GET /api/v31/tools/downloader/status`** trả **`200`, `ok: true`** (chỉ kiểm kiểu `boolean`/`string`, không giả định cổng `3080` đang mở -> PASS 100% trên cả Workspace và Clean Checkout không có `TOOLS/AI-downloader/`).

### 3.3. Khóa Hồi Quy 5 Phát Hiện Red-Team V3.4 (`V34-REDTEAM-ORCH` & `V34-REDTEAM-STUDIO` — `19/19 PASS`)

| Mã Red-Team V3.4 | Tệp Khóa Hồi Quy | Nội dung kiểm chứng fail-closed đã khóa cứng | Kết quả |
| :--- | :--- | :--- | :---: |
| **`V34-CRIT-01`** | `orchestrator.test.mjs` + `studio_v33.test.mjs` | Chặn traversal ID (`run_id = "..\escape"`, `project_id = "../evil"`, `episode_id = "EP01/../../etc"`); khi bật `allowedRoots` & `sandboxPaths: true` chặn `sourceFilePath`, `outputDir`, `projectDir`, `referenceImages` ngoài sandbox bằng `403 PIPELINE_PATH_FORBIDDEN`; trên HTTP Studio chặn toàn bộ `sourceFilePath`, `filePath: "../../../AGENTS.md"`, `projectDir`, `outputDir`, `workDir: "../../escape"`, `run_id: "..\escape"` bằng `403 PIPELINE_PATH_FORBIDDEN` và xác minh không tạo thư mục ngoài đĩa. | **PASS** |
| **`V34-CRIT-02`** | `orchestrator.test.mjs` | Khóa đủ 3 vector thu hồi Human Pin: (A) `APPROVED (t1) -> REVOKED (t2) -> forged agent APPROVED (hmac_proof=NULL, t3)` giữ `AWAITING_HUMAN_PIN`; (B) duyệt `screenplay` rồi `REVOKED` bằng `master` cùng `episode_id`/`subject_hash` giữ `AWAITING_HUMAN_PIN`; (C) `APPROVED (2026-12-06T10:00:00.000Z)` -> `REVOKED (2026-12-06 10:05:00)` giữ `AWAITING_HUMAN_PIN`, tái duyệt hợp lệ (`2026-12-06T10:10:00.000Z`) hoàn tất `COMPLETED`. | **PASS** |
| **`V34-MAJ-01`** | `orchestrator.test.mjs` | `new PipelineOrchestrator({ ..., executors: { RELEASE_FINALIZE: () => ({}) } })` ném lỗi chặn override cổng bảo mật. | **PASS** |
| **`V34-MAJ-02`** | `studio_v33.test.mjs` | Server bật `authToken`: `GET /api/v31/pipelines`, `GET /api/v31/pipelines/:runId`, `GET /api/v31/tools/downloader/status` không token trả `401 UNAUTHORIZED`; có `Authorization: Bearer` hoặc cookie `token_authenticated` đều trả `200 OK`. | **PASS** |
| **`V34-MIN-01`** | `orchestrator.test.mjs` + `studio_v33.test.mjs` | Cờ dạng chuỗi `autoApprove: 'true'`, `verifyArtifacts: 'false'`, `skipHumanPin: '1'` đều bị chặn `403` trên cả Orchestrator core lẫn HTTP Studio API. | **PASS** |

---

## 4. Kiểm Chứng Giao Diện View #6 `Pipeline orchestrator` (Playwright Chromium + Hallmark `sloplint`)

### 4.1. Hallmark `sloplint.mjs` (`--genre editorial --scope app` trên `TOOLS/ExtentionVideo/studio/public`)
```text
sloplint: clean. 0 FAIL, 0 REFLEX, 0 WARN across 2 file(s).
```

### 4.2. Playwright Real-Browser E2E (Headless Chromium trên ephemeral Studio server, dọn sạch trong `finally`)

| Viewport | Computed Palette | Tabs Clicked | Console / Page Errors | HTTP >=400 | Max Overflow | `NaN` / `undefined` | Luồng Người Dùng Thật Trên Tab #6 (`Pipeline orchestrator`) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Desktop `1440x900`** | `rgb(247, 245, 240)` / `rgb(20, 20, 19)` | **6/6** (`dashboard`, `review`, `series`, `adaptation`, `jobs`, `pipelines`) | **0 / 0** | **0** | **0 px** (`1440 / 1440`) | **0 / 0** | Bấm `Load sample story` -> **`Start & run until gate`** (`POST /api/v31/pipelines/start` + `X-Studio-CSRF` -> `201`, hiển thị `AWAITING_HUMAN_PIN` & panel `#pipeHumanPinBox`) -> bấm **`Sign Human Pin & continue`** (`POST /review/approvals` `201` `hmac_verified: true` -> `POST /resume` `200` -> `POST /run` `200`) -> trạng thái lên **`COMPLETED`** với **6/6 stages `SUCCEEDED`**. |
| **Mobile `390x844`** | `rgb(247, 245, 240)` / `rgb(20, 20, 19)` | **6/6** (qua mobile drawer `#sidebarToggleBtn`) | **0 / 0** | **0** | **0 px** (`390 / 390`) | **0 / 0** | Thực hiện trọn luồng `Load sample story` -> **`Start & run until gate`** -> `AWAITING_HUMAN_PIN` -> **`Sign Human Pin & continue`** -> **`COMPLETED`** (6/6 stages `SUCCEEDED`, 4/4 POST gắn `X-Studio-CSRF`, `0 px` tràn ngang ở mọi trạng thái). |

---

## 5. Ghi Nhận Tối Ưu Không Chặn (Non-Blocking QA Observation)

- **Gợi ý tối ưu hiệu năng nhỏ (không phải lỗi chức năng, 181/181 PASS):** Trong `TOOLS/film-core/orchestrator/index.mjs` (dòng `2647` và `2670`), `_stageTechnicalAndMediaQa` đang đọc `f.path` trên `visionRes.frames` trong khi `frame-extractor.py` xuất tên trường là `f.file_path`. Do đó `contact-sheet.py` tự rơi về nhánh fallback `--video` và giải mã lại video thêm một lần (vẫn cho ra contact sheet hợp lệ `empty_cells === 0`, nhưng nếu Agent 2 đổi thành `f.file_path || f.path` ở bản tối ưu sau sẽ tái sử dụng ngay các frame đã trích xuất và giảm thời gian + RAM khi chạy QA).
- **Số lượng defect chặn trong phạm vi kiểm định offline V3.4:** **`0`**.

---

*Ký xác nhận: **Agent 4R — V3.4 Independent QA, Clean-Checkout & Studio E2E Engineer** — `2026-12-06` — Sẵn sàng bàn giao CEO & Agent 13 kiểm định đối kháng.*
