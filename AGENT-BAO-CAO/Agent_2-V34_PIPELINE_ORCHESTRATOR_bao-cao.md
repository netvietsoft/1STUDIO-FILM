# BÁO CÁO TRIỂN KHAI — AGENT 2 (V3.4 PURE-NODE SQLITE DURABLE PIPELINE ORCHESTRATOR)

- **Vai trò:** Agent 2 — Runtime, Finance & Pipeline Orchestration Engineer
- **Nhánh:** `feat/v32-v33-hardening-vision-studio-novel`
- **Ngày hoàn thành:** `2026-12-06`
- **Phạm vi tuân thủ `files_allowed`:** `100%` — chỉ tạo mới đúng 3 tệp được cấp quyền; **0 chỉnh sửa** trên `001_runtime.sql`, `tests/`, `studio/`, `cli.mjs`, `AGENTS.md`, `main`; **0 npm deps**, **0 Docker/Temporal**, **0 đường dẫn cứng**, **0 chi phí trả phí (`$0` offline)**, **0 tệp `.sqlite` sót trong repo**.

---

## 1. Danh Mục Tệp Đã Tạo & SHA-256

| Tệp | Mục đích | SHA-256 |
| --- | --- | --- |
| [`TOOLS/film-core/migrations/002_pipeline_orchestrator.sql`](../TOOLS/film-core/migrations/002_pipeline_orchestrator.sql) | Additive WAL migration thêm bảng `pipeline_runs` & `pipeline_steps` + 4 indexes (`22 + 2 = 24` bảng qua `FilmCoreDb.migrate()`) | `4f1c67e2dd7960186c26f05d76011320c59c072f621a5c43b51413b75fcf9e5b` |
| [`TOOLS/film-core/orchestrator/index.mjs`](../TOOLS/film-core/orchestrator/index.mjs) | Pure-Node 20+ ESM `PipelineOrchestrator` (`film-core-orchestrator/3.4.0`) với 3 presets thật, CAS SQLite `BEGIN IMMEDIATE`, crash recovery & anti-bypass Human Pin | `6769b709c67f21f51b79ed4a241170110bc5bd82db59c343e68a7a4f0b5c53fd` |
| [`AGENT-BAO-CAO/Agent_2-V34_PIPELINE_ORCHESTRATOR_bao-cao.md`](Agent_2-V34_PIPELINE_ORCHESTRATOR_bao-cao.md) | Biên bản bàn giao & bằng chứng xác minh độc lập | *(tệp báo cáo này)* |

---

## 2. Kiến Trúc & Tính Năng Đã Triển Khai

### 2.1. Additive SQLite WAL Schema (`002_pipeline_orchestrator.sql`)
- **`pipeline_runs`:** Đủ toàn bộ 19 cột theo đặc tả (`run_id`, `project_id`, `episode_id`, `pipeline_type`, `idempotency_key UNIQUE`, `status`, `current_stage`, `stage_order_json`, `input_json`, `input_hash`, `context_json`, `checkpoint_version`, `pause_requested`, `last_error_code`, `last_error_message`, `created_by`, `created_at`, `updated_at`, `finished_at`) kèm ràng buộc `CHECK` chặt trên enum trạng thái và loại pipeline.
- **`pipeline_steps`:** Đủ toàn bộ 17 cột (`step_id`, `run_id REFERENCES pipeline_runs(run_id) ON DELETE CASCADE`, `stage_index`, `stage_name`, `status`, `attempt_count`, `max_attempts`, `idempotency_key`, `input_hash`, `output_json`, `output_hash`, `verdict`, `error_code`, `error_message`, `started_at`, `finished_at`, `updated_at`, `UNIQUE(run_id, stage_name)`).
- **Indexes:** `idx_pipeline_runs_status_updated`, `idx_pipeline_runs_project_episode`, `idx_pipeline_steps_run_stage`, `idx_pipeline_steps_status`.
- Ghi nhận phiên bản migration `2` (`002_pipeline_orchestrator`) idempotent vào `schema_migrations`.

### 2.2. Lớp Lõi `PipelineOrchestrator` (`TOOLS/film-core/orchestrator/index.mjs`)
- **Exports đầy đủ:** `PIPELINE_ORCHESTRATOR_VERSION`, `PIPELINE_TYPES`, `PIPELINE_STATUSES`, `STEP_STATUSES`, `PIPELINE_STAGE_PRESETS`, `PipelineOrchestrator` (và `default`).
- **Đủ 10 phương thức vận hành chuẩn Production:**
  1. `createPipelineRun` (idempotent theo `idempotency_key + input_hash`, khác payload trả `409 IDEMPOTENCY_CONFLICT`)
  2. `getPipelineRun` (trả `run`, `steps` theo `stage_index ASC`, và audit `events`)
  3. `listPipelineRuns` (lọc theo `project_id`, `episode_id`, `status`, `pipeline_type`, `limit` + bộ đếm `completed_steps`/`total_steps`)
  4. `stepPipeline` (2-phase atomic CAS `BEGIN IMMEDIATE`: claim `PENDING -> RUNNING`, chạy stage thật, commit kết quả & `context_json` + audit event; tuyệt đối không chạy lại step đã `SUCCEEDED`)
  5. `runUntilPause` (tự động tiến đến `AWAITING_HUMAN_PIN`, `PAUSED`, `BLOCKED`, `FAILED`, `COMPLETED` hoặc `CANCELLED`)
  6. `pausePipeline` (cooperative pause qua `pause_requested = 1` + CAS)
  7. `resumePipeline` (chuyển `PAUSED`/`AWAITING_HUMAN_PIN`/`BLOCKED` -> `QUEUED`, giữ nguyên 100% step đã `SUCCEEDED`)
  8. `retryFailedStep` (tái xếp hàng riêng step `FAILED`/`BLOCKED` trong giới hạn `max_attempts`, giữ nguyên step đã `SUCCEEDED`)
  9. `cancelPipeline` (hủy run & các step chưa xong, bảo toàn lịch sử `SUCCEEDED`)
  10. `recoverInterruptedRuns` (quét step/run kẹt `RUNNING` sau crash -> đưa step về `PENDING` hoặc `FAILED` khi hết `max_attempts`, đặt run `PAUSED`/`QUEUED` và ghi `PIPELINE_CRASH_RECOVERED`)

- **3 Presets thật kết nối trực tiếp vào `TOOLS/film-core/*`:**
  1. **`novel_to_film_offline` (6 chặng):** `SOURCE_IMPORT` (`importSourceWork`, fail-closed khi rights `UNKNOWN`/`REVOKED`) -> `STORY_ANALYZE` (`analyzeStoryGraph`) -> `ADAPTATION_PLAN` (`planAdaptation`) -> `SCREENPLAY_COMPILE` (`compileScreenplayAndShots` + `screenplay_sha256`) -> `HUMAN_PIN_GATE` -> `RELEASE_FINALIZE` (tạo `finalized_manifest_hash` bất biến).
  2. **`episode_postprod_qa` (6 chặng):** `PREPROD_GATE` (`verifyPreprodGate` + `validateImageMedia`/`validateVideoMedia` + tự nạp `source_total_frames` thật từ FFprobe) -> `EDL_COMPILE` (`compileEdl`) -> `RENDER_AND_NLE` (`conformAndRenderLocal` 3-bus audio + `exportNlePackage`) -> `TECHNICAL_AND_MEDIA_QA` (`runTechnicalQa` + `observeVideoFrames({ backend: 'local_deterministic' })` + `audio-analyzer.py` + `contact-sheet.py` + `evaluateCrossShotContinuity` + `semantic.mjs`) -> `HUMAN_PIN_GATE` -> `RELEASE_GATE` (`evaluateReleaseGate` với `verifyArtifacts: true`, server-pinned policy, `approvalStore: db`, `allowInlineHumanSession: false`).
  3. **`full_film_pipeline` (11 chặng):** Nối đầy đủ từ tiểu thuyết -> tiền kỳ -> `GENERATION_DISPATCH_CHECK` (`$0` offline-safe, KHÔNG gọi sinh video trả phí; fail-closed `BLOCKED / AWAITING_VERIFIED_TAKES` khi chưa đủ take hợp lệ trên đĩa/SQLite) -> hậu kỳ -> QA -> `HUMAN_PIN_GATE` -> `RELEASE_GATE`.

### 2.3. Chốt Bảo Mật Chống Bypass (Anti-Red-Team)
- **Từ chối ngay `403` trước mọi ghi DB:**
  - `autoApprove`, `skipHumanPin`, `bypassHumanPin`, `allowAutoApprove`, `skipApproval` (`=== true`, kể cả lồng sâu) -> `403 HUMAN_PIN_BYPASS_FORBIDDEN`.
  - `verifyArtifacts: false`, inline `policy` / `policyOverride`, `skipReleaseGate`, `bypassReleaseGate`, `allowInlineHumanSession: true` -> `403 POLICY_OVERRIDE_FORBIDDEN`.
- **Không cho override cổng bảo mật qua `executors`:** Constructor ném lỗi nếu caller truyền `executors.HUMAN_PIN_GATE` hoặc `executors.RELEASE_GATE`.
- **Xác thực Human Pin ngoài băng (`resolveOutOfBandCliAuthContext`):**
  - Chỉ đọc `hmacSecret` từ constructor hoặc `process.env.FILM_HUMAN_AUTH_HMAC_SECRET` (tuyệt đối không đọc từ `input` JSON).
  - Yêu cầu `actor_type === 'human'`, `auth_source === 'authenticated_human_session'`, `decision === 'APPROVED'`, không bị `REVOKED`/`REJECTED` bởi bản ghi mới hơn, không hết hạn, `episode_id` khớp chính xác (không backfill `NULL`), `policy_hash` khớp policy ghim trên máy chủ (không backfill `NULL`), `subject_hash` khớp chính xác (`screenplay_sha256` hoặc `master.sha256` + mọi selected take), và `hmac_proof` xác minh khớp `session_id`.

---

## 3. Bằng Chứng Xác Minh Thực Thi (`$0` Offline)

| # | Kịch bản kiểm chứng | Kết quả | Bằng chứng cụ thể |
| --- | --- | --- | --- |
| **1** | `FilmCoreDb.migrate()` nạp `001_runtime.sql` + `002_pipeline_orchestrator.sql` | **PASS** | `journal_mode: "wal"`, đúng **`24` bảng** (`pipeline_runs`, `pipeline_steps` có mặt), `schema_migrations` ghi nhận đủ version `1` & `2`. |
| **2** | `novel_to_film_offline` chạy `runUntilPause` + rights fail-closed + idempotency | **PASS** | `rightsStatus: "UNKNOWN"` -> `BLOCKED` ở `SOURCE_IMPORT`; cùng `idempotency_key` + payload giống trả `idempotent: true`; khác payload trả `409 IDEMPOTENCY_CONFLICT`; bản hợp lệ qua đủ 4 chặng và **dừng cứng ở `AWAITING_HUMAN_PIN`** (`screenplay_sha256: 49c6e630a35c...`). |
| **3** | Mô phỏng crash giữa chặng (`ADAPTATION_PLAN` kẹt `RUNNING`) + mở instance mới từ cùng SQLite | **PASS** | `recoverInterruptedRuns()` phục hồi `ADAPTATION_PLAN` về `PENDING`, run về `PAUSED`, ghi event `PIPELINE_CRASH_RECOVERED`; `resumePipeline` + `runUntilPause` chỉ chạy `['ADAPTATION_PLAN', 'SCREENPLAY_COMPILE', 'HUMAN_PIN_GATE']`, **0 lần chạy lại** `SOURCE_IMPORT` và `STORY_ANALYZE`. |
| **4** | Tấn công bypass (`autoApprove`, `skipHumanPin`, nested `bypass_human_pin`, `verifyArtifacts: false`, inline `policy`, `executors` override, giả mạo `actor_type: 'agent'`, `hmac_proof` sai) | **PASS** | Chặn `403 HUMAN_PIN_BYPASS_FORBIDDEN` / `403 POLICY_OVERRIDE_FORBIDDEN`; `executors.HUMAN_PIN_GATE` & `RELEASE_GATE` bị từ chối; bản ghi giả mạo trong SQLite bị loại và run giữ nguyên `AWAITING_HUMAN_PIN`. |
| **5** | Chèn Human Pin ký HMAC hợp lệ vào SQLite `approvals` -> `resumePipeline` + `runUntilPause` | **PASS** | Vượt `HUMAN_PIN_GATE` và hoàn tất `RELEASE_FINALIZE` (`status: "COMPLETED"`, `finalized_manifest_hash: 1786c5ab1cd0...`, `checkpoint_version: 22`). |
| **6** | `episode_postprod_qa` chạy thực tế (FFmpeg clips + EDL + 3-bus audio render + `technical.py` + `observeVideoFrames` `local_deterministic` + `audio-analyzer.py` + `contact-sheet.py` `empty_cells=0` + `HUMAN_PIN_GATE` + `RELEASE_GATE`) | **PASS** | Dừng cứng tại `AWAITING_HUMAN_PIN` sau 4 chặng; sau khi ký HMAC thật cho master + 2 takes -> `resumePipeline` + `runUntilPause` vượt `RELEASE_GATE` (`verdict: "PASS"`, `status: "COMPLETED"`, `manifest_hash: 238abca0d3e3...`, `contact_sheet_sha256: f9a457664def...`, `vlm_semantic_verified: false`). |
| **7** | `full_film_pipeline` offline + `pausePipeline` + `retryFailedStep` + `cancelPipeline` + repo gates | **PASS** | `GENERATION_DISPATCH_CHECK` dừng an toàn `BLOCKED / AWAITING_VERIFIED_TAKES` (`$0` paid calls); `pausePipeline`/`resumePipeline`/`retryFailedStep`/`cancelPipeline` PASS; `node scripts/verify.mjs --profile film` **`12/12 PASS`**; `repo-security-scan.mjs` **`0 CRITICAL`**; `0` hardcoded path. |

---

## 4. Ghi Chú Trung Thực Phạm Vi
- Toàn bộ xác minh chạy `$0` offline với FFmpeg/Python/SQLite thật tại chỗ (`LIVE_NOT_RUN` cho provider trả phí, `NLE_GUI_IMPORT: MANUAL_NOT_RUN`, `vlm_semantic_verified: false` ở chế độ `local_deterministic`).
- Sẵn sàng để Agent tích hợp CLI / Studio UI gọi trực tiếp `PipelineOrchestrator` và cho Agent 4 / Agent 13 viết regression suite & kiểm định đối kháng.
