# Biên Bản Bàn Giao Agent 11 + Frontend — V3.4 Pipeline Orchestrator API, View #6 & AI Downloader Indicator

- **Agent thực hiện:** Agent 11 + Frontend (Web Studio Review & Control Room Engineer)
- **Nhánh làm việc:** `feat/v32-v33-hardening-vision-studio-novel`
- **Ngày hoàn tất:** `2026-12-06`
- **Phạm vi `files_allowed` tuân thủ tuyệt đối:**
  - `TOOLS/ExtentionVideo/studio/server/index.js`
  - `TOOLS/ExtentionVideo/studio/public/index.html`
  - `TOOLS/ExtentionVideo/studio/public/style.css`
  - `TOOLS/ExtentionVideo/studio/public/app.js`
  - `AGENT-BAO-CAO/Agent_11-V34_STUDIO_ORCHESTRATOR_UI_bao-cao.md`
  *(0 chỉnh sửa ngoài `files_allowed`; không chạm `TOOLS/film-core/`, `tests/`, `AGENTS.md`, `main`.)*

---

## 1. Hạng Mục Đã Triển Khai

### 1.1 Backend API V3.4 (`TOOLS/ExtentionVideo/studio/server/index.js`)
- **Nạp & chia sẻ lõi `PipelineOrchestrator` thật:**
  - Mở rộng `loadFilmCoreEsm()` để nạp `TOOLS/film-core/orchestrator/index.mjs` (`orchestratorMod`).
  - Khởi tạo lazy singleton `getOrchestrator()` dùng chung `db: filmDb`, `hmacSecret: resolvedHmacSecret`, `policyPath`, `studioRoot: resolvedStudioRoot`.
  - Chạy an toàn `recoverInterruptedRuns({ actor: 'studio_startup_recovery' })` một lần khi khởi động server (`startStudioServer()`).
- **Mở rộng `POST /api/v31/review/approvals` cho `screenplay` / `adaptation`:**
  - Hỗ trợ `subject_type` gồm `take | master | release | screenplay | adaptation | canon | reference_asset`, ánh xạ `scope: 'screenplay'` cho `screenplay`/`adaptation`, nhận `subject_hash` / `screenplay_sha256` và bảo đảm ràng buộc chặt `episode_id`, `policy_hash`, `hmac_proof` khớp 100% với `_stageHumanPinGate` trong `TOOLS/film-core/orchestrator/index.mjs`.
- **11 Endpoint V3.4 mới (100% bảo vệ mutating bởi `checkMutatingAuth` — `STUDIO_AUTH_TOKEN` / `Sec-Fetch-Site` / `X-Studio-CSRF`, ZERO bypass shortcut):**
  1. `GET /api/v31/pipelines` — lọc `project_id`, `episode_id`, `status`, `pipeline_type`, `limit`; trả kèm `presets: PIPELINE_STAGE_PRESETS`, `pipeline_types`, `version`.
  2. `POST /api/v31/pipelines/start` — kiểm tra đệ quy `inspectPipelineBypassFlags` (`403 HUMAN_PIN_BYPASS_FORBIDDEN` / `403 POLICY_OVERRIDE_FORBIDDEN` cho `autoApprove`, `skipHumanPin`, `verifyArtifacts: false`, `policy` override), tạo run qua `createPipelineRun` (`409 IDEMPOTENCY_CONFLICT` khi đụng `idempotency_key` khác input), chạy `runUntilPause` khi `auto_run === true`, phát SSE `pipeline_updated`.
  3. `POST /api/v31/pipelines/recover` — gọi `recoverInterruptedRuns`, phát SSE `pipeline_updated`.
  4. `GET /api/v31/pipelines/:runId` — trả chi tiết `run`, mảng `steps`, `events`, `context`, `checkpoint_version` (`404` nếu không tồn tại).
  5. `POST /api/v31/pipelines/:runId/step` — chạy đúng 1 stage (`stepPipeline`), chống bypass `403`, phát SSE `pipeline_updated`.
  6. `POST /api/v31/pipelines/:runId/run` — chạy `runUntilPause`, chống bypass `403`, phát SSE `pipeline_updated`.
  7. `POST /api/v31/pipelines/:runId/pause` — gọi `pausePipeline`, phát SSE `pipeline_updated`.
  8. `POST /api/v31/pipelines/:runId/resume` — gọi `resumePipeline` (+ `runUntilPause` nếu `auto_run === true`), chống bypass `403`, phát SSE `pipeline_updated`.
  9. `POST /api/v31/pipelines/:runId/retry` — gọi `retryFailedStep`, chống bypass `403`, phát SSE `pipeline_updated`.
  10. `POST /api/v31/pipelines/:runId/cancel` — gọi `cancelPipeline`, phát SSE `pipeline_updated`.
  11. `GET /api/v31/tools/downloader/status` — probe nhẹ read-only `http://127.0.0.1:3080/api/health` với timeout cứng `800ms`, không bao giờ trả `500`, trả `{ ok: true, installed, running, url: 'http://127.0.0.1:3080', version }`.

### 1.2 Giao Diện Light-First Editorial View #6 (`studio/public/{index.html,style.css,app.js}`)
- **Sidebar & Mobile Drawer:**
  - Bổ sung tab thứ 6 **`Pipeline orchestrator`** (`data-view="pipelines"`, inline SVG icon tinh gọn, 0 emoji).
  - Bổ sung chỉ báo **Downloader** trong `.sidebar-meta` (`#downloaderStatusSlot`): tự hiển thị liên kết **`Online :3080`** khi AI Downloader đang chạy hoặc badge **`Offline`** khi tắt.
- **View `#view-pipelines`:**
  - Form tạo & chạy pipeline với preset (`novel_to_film_offline`, `episode_postprod_qa`, `full_film_pipeline`), `project_id`, `episode_id`, `rights_status`, nội dung truyện/mẫu (`Load sample story`), tùy chọn thư mục hậu kỳ và nút **`Start & run until gate`** (tự gắn `X-Studio-CSRF` qua `apiFetch`).
  - Danh sách Pipeline Runs (kèm lọc trạng thái, tiến độ stage, phiên bản checkpoint) và **Visual Stage Stepper** dạng sổ biên tập có đường kẻ mảnh (`#E5E0D5`) hiển thị trung thực trạng thái (`SUCCEEDED`, `AWAITING_HUMAN_PIN`, `PAUSED`, `BLOCKED`, `FAILED`, `PENDING`, `COMPLETED`, `CANCELLED`), `attempt_count/max_attempts`, và rút gọn `output_hash` SHA-256.
  - Thanh điều khiển trực tiếp: `Run`, `Step +1`, `Pause`, `Resume`, `Retry`, `Cancel`, `Recover crashed`.
  - Hộp nổi bật **`Human Pin approval required`** khi run dừng ở `AWAITING_HUMAN_PIN`: liệt kê đầy đủ `awaiting_subjects` và nút **`Sign Human Pin & continue`** gọi tuần tự đúng chuỗi bảo mật thật `POST /api/v31/review/approvals` (kèm cookie + `X-Studio-CSRF`) → `POST /api/v31/pipelines/:runId/resume` → `POST /api/v31/pipelines/:runId/run`.
  - Lắng nghe sự kiện SSE `pipeline_updated` để đồng bộ realtime.

---

## 2. Kết Quả Xác Minh Thực Tế

| Cổng kiểm tra | Lệnh thực thi | Kết quả |
| --- | --- | --- |
| **Syntax Check** | `node --check studio/server/index.js` & `studio/public/app.js` | **PASS** (exit 0) |
| **Hallmark Anti-Slop Gate** | `node E:\Skills\DESINGER\_antigravity_plugins\hallmark\skills\hallmark\scripts\sloplint.mjs TOOLS\ExtentionVideo\studio\public --genre editorial --scope app` | **`sloplint: clean. 0 FAIL, 0 REFLEX, 0 WARN across 2 file(s).`** |
| **V3.3 Studio Test Suite** | `node --test tests/studio-ui/studio_v33.test.mjs` | **`10/10 PASS`** (7/7 suites, 0 fail, 25.3s) |
| **Live V3.4 HTTP E2E** | Ephemeral server + SQLite WAL (`verify_v34_pipelines.cjs`) | **`10/10 checks PASS`**: `novel_to_film_offline` dừng cứng tại `AWAITING_HUMAN_PIN` → `autoApprove`/`skipHumanPin`/`verifyArtifacts:false`/`policy` bị chặn `403` → `IDEMPOTENCY_CONFLICT` trả `409` → ký Human Pin `screenplay` qua `POST /api/v31/review/approvals` (`201`, `hmac_verified: true`) → `resume` + `run` chạy đúng `['HUMAN_PIN_GATE', 'RELEASE_FINALIZE']` đạt `COMPLETED` (không chạy lại 4 chặng đã `SUCCEEDED`) → `step`/`pause`/`cancel`/`recover` + tự phục hồi khi khởi động lại server → `STUDIO_AUTH_TOKEN` chặn `401` → `/api/v31/tools/downloader/status` trả `200` (`installed: true`, `running: true`, `version: 1.0.8`) |
| **Repo Security Scan** | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | **`ok: true`**, **`critical_count: 0`**, `tracked_sqlite_files: []`, `tracked_cookie_files: []` |

---

## 3. Mã Băm SHA-256 Tệp Bàn Giao

| Tệp | SHA-256 |
| --- | --- |
| `TOOLS/ExtentionVideo/studio/server/index.js` | `64f5e0c707aab89c0461bc52e16b3e014f3b7af0864ef046f089897cbe270af2` |
| `TOOLS/ExtentionVideo/studio/public/index.html` | `36eab0a80491b4bfe6f56b413ee380a707ad146772005859831306f2dd69488c` |
| `TOOLS/ExtentionVideo/studio/public/style.css` | `3e9aa4051e9e6059fdeb4c74a03f8c1532c0ce47952f8e08234ddbcadbdadede` |
| `TOOLS/ExtentionVideo/studio/public/app.js` | `7ff7ba127c77488df5dcb2bf1005f277b4aae76a72d21db70324981dd078ceff` |
