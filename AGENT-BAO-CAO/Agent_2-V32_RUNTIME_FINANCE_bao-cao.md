# BÁO CÁO KỸ THUẬT — AGENT 2 (V3.2 RUNTIME, BRIDGE, EXTENSION & FINANCE HARDENING)

- **Vai trò:** Agent 2 — V3.2 Runtime, Bridge, Extension & Finance Hardening Engineer
- **Nhánh Git:** `feat/v32-v33-hardening-vision-studio-novel`
- **Ngày hoàn tất:** 2026-12-06
- **Nguồn đối chiếu bắt buộc:** `1STUDIO_FILM_KIEM_TRA_V3_1_1_3461194_2026-12-06.txt` — Mục C, D (`D03`, `D04`, `D05`, `D06`) và Phụ lục H (`R346-01` .. `R346-06`)
- **Trạng thái nghiệm thu phạm vi Agent 2:** **HOÀN TẤT 6/6 PHÁT HIỆN (`R346-01`..`R346-06`)** — 0 npm packages ngoài, 0 hardcoded `E:\` paths, 0 paid runs, 0 file `.sqlite` dư trong repo, `build-mcpb.cjs --check` PASS 100%.

---

## 1. Phạm vi `files_allowed` & Bảng SHA-256 Xác thực

Toàn bộ chỉnh sửa của Agent 2 nằm nghiêm ngặt trong danh sách `files_allowed` (KHÔNG sửa `tests/`, `Docs/`, `contracts/`, `quality/`, `postprod/`, `series/`, `preprod-gate.cjs`, `studio/`, `AGENTS.md`, `README.md`, `main`):

| File | Mục tiêu đóng | SHA-256 (file trên đĩa) |
| --- | --- | --- |
| `TOOLS/film-core/finance/cost-ledger-core.cjs` | D04 (`R346-04`, `R346-05`) | `9360aa1907af4e84a48a3d47b966ee7201dc65968d0135051f95cddceb22703d` |
| `TOOLS/film-core/runtime/account-policy.cjs` | D05 (`R346-03`) | `b92b862c4d5aaad45fee6da0e88c143996f849bc506670b6d5c256b74ab78e2c` |
| `TOOLS/film-core/runtime/reconcile.cjs` | D05 (`R346-03`) | `25c1bc0596ec107a2aca4175a6dbefe04df18882ae6eaca1d67fdb5dd2636bdd` |
| `TOOLS/film-core/runtime/job-service.cjs` | D04 (`R346-05`) & D05 (`R346-03`) | `e44348299813c47737b068b1d49005bc9af08ad3d6f2d75eb9e1008c3473b253` |
| `TOOLS/film-core/runtime/asset-service.cjs` | D06 (`R346-02`) | `fd2abb666fe9c13722882d27e4c3907cf9eef83d1bf34183cba2f5f87e8540f2` |
| `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | D03 (`R346-01`, `R346-06`) & D06 (`R346-02`) | `5f91dccc13132b87881ce2c607a26bf3648d4e387a5f88986ce292f527afb8cd` |
| `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` | Generated via `build-mcpb.cjs` | `719938c3fe9dcdf071e7a83613080cf66d0c8cca6ea103ed3d4f24e6d7493c2c` |
| `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json` | Generated via `build-mcpb.cjs` | `436f451f3e6c0e7dd8053512f508c1b4421d2d4777b8a68539dc17e6dbabbd71` |
| `TOOLS/ExtentionVideo/extension/background.js` | D03 (`R346-01`) & D06 (`R346-02`) | `34f0b571fa7c59b852d62f60e369d3072ad907535a1beb6b45412384a5a71508` |

- **MCPB Canonical Parity (`build-mcpb.cjs --check`):** `ok: true`, `build_id: mcpb-2b37bbd7f51c`, `canonical_sha256: 2b37bbd7f51c3bfccec46c66d18ea91550b403f5459d9fa3dbc4bf5540233426`, `errors: []`.

---

## 2. Chi tiết khắc phục `D03`, `D04`, `D05`, `D06` (`R346-01` .. `R346-06`)

### 2.1. `D03` — Mandatory Durable Lifecycle (`R346-01`) & Quarantine Legacy Incomplete Batches (`R346-06`)
- **`R346-01` (`TOOLS/ExtentionVideo/extension/background.js`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`):**
  - Gỡ bỏ hoàn toàn nhánh bypass `isDurableSubmitCmd` trong xử lý lệnh `submit_job` (`background.js`). Mọi lệnh `submit_job` từ xa BẮT BUỘC có `args.jobId` / `args.job_id` và đi qua chuỗi admission đầy đủ `/jobs/claim-lease -> /jobs/submit-grant -> /jobs/begin-submit -> /jobs/submit-result`.
  - Khi thiếu `jobId`, extension **FAIL CLOSED ngay lập tức** (`cmdStatus = 'FAILED'`, `errorCode = 'DURABLE_JOB_REQUIRED'`, `providerClicks === 0`, KHÔNG gọi `trustedFill`).
  - `performCmdBeginSubmit` không còn trả `{ ok: true }` khi `durableMode: false` — cờ phía client không thể vô hiệu hóa cổng durable.
  - Ở `processNext`, mọi hàng đợi `fromBridge: true` luôn ép durable mode.
  - Ở `flow-bridge.js` (`dispatchBridgeControl`), lệnh `action === 'submit_job'` thiếu `jobId` bị chặn ngay với HTTP `400 DURABLE_JOB_REQUIRED` (sau bước kiểm tra `ACCOUNT_HELD`).
- **`R346-06` (`TOOLS/ExtentionVideo/bridge/flow-bridge.js`):**
  - Bổ sung `inspectAndQuarantineBatchIfIncomplete()` và `quarantineIncompleteLegacyBatches()`.
  - Kiểm tra đồng thời: (a) `payload.jobIds` khác rỗng và có độ dài khớp `prompts.length` (khi `prompts.length > 0`), và (b) `SELECT COUNT(*) FROM generation_jobs WHERE batch_id = ?` khớp đúng số lượng yêu cầu.
  - Mọi batch `QUEUED`/`CREATED` không hoàn chỉnh bị cách ly tự động trong SQLite (`UPDATE batches SET status = 'BLOCKED'`, chèn event audit `LEGACY_INCOMPLETE_BATCH_QUARANTINED`) và **KHÔNG BAO GIỜ** được trả về trên `GET /pending`.
  - Kích hoạt quét cách ly ngay lúc khởi tạo runtime (`getRuntime()`) và lúc khởi động HTTP server (`server.listen`), đồng thời bảo vệ ở `getPendingBatchesFromDb()` và `resolveExistingBatchIdempotency()`.

### 2.2. `D04` — Settlement Finality (`R346-04`) & Unified Open-Reservation Validator (`R346-05`)
- **`R346-04` (`TOOLS/film-core/finance/cost-ledger-core.cjs`):**
  - Triển khai **một bộ quy chuẩn settlement finality & projection dùng chung** (`classifyCostEventRow`, `CLOSING_EVENT_SQL_CONDITION`, `buildHardCapAssertSql`, `projectCostSettlements`) đồng bộ 1-1 giữa kiểm tra hard-cap nguyên tử `BEGIN IMMEDIATE` (`prepareReserveForJobOps`) và báo cáo `getEpisodeCostReport`.
  - Hỗ trợ đầy đủ `reconciliation_status` (`ESTIMATED | PENDING | PARTIAL | VERIFIED | FINAL | RECONCILED | ADJUSTED | REFUNDED | ZERO_CHARGE_CONFIRMED | UNKNOWN | UNKNOWN_USAGE`) và `settlement_mode` (`INCREMENTAL | CUMULATIVE | FINAL`) mà vẫn tuân thủ chặt ràng buộc `CHECK` của `001_runtime.sql` (lưu thẻ `settlement:<MODE>:<FINALITY>|<source>` trong `source_type`).
  - `RESERVATION` tiền CHỈ đóng khi có `RELEASE`, `ZERO_CHARGE_CONFIRMED`, hoặc `ACTUAL` đã xác minh cuối cùng (`VERIFIED | FINAL | RECONCILED`), TUYỆT ĐỐI KHÔNG đóng trên `PENDING` / `ESTIMATED` / `PARTIAL` / `UNKNOWN` / credits-only.
  - Toán học exposure chuẩn xác:
    - `ACTUAL $8 PENDING` trên dự phòng `$20` (cap `$100`): `actual_verified_by_currency` không chứa `$8`, `verified_attempts_count = 0`, `cost_coverage_pct = 0%`, exposure còn nguyên `$20`, đặt thêm `$90` bị chặn `402 BUDGET_EXCEEDED`.
    - `ACTUAL $8 PARTIAL` trên dự phòng `$20`: `actual_verified = $8`, remaining outstanding `max(0, 20 - 8) = $12`, tổng projected vẫn `$20`, `verified_attempts_count = 0`, đặt thêm `$90` bị chặn `402 BUDGET_EXCEEDED`.
    - `ACTUAL $25 VERIFIED` với `settlement_mode: 'CUMULATIVE'` sau `$8`: tổng cuối cùng chính xác là **`$25`** (KHÔNG phải `$8 + $25 = $33`), đóng reservation, `verified_attempts_count = 1`, `cost_coverage_pct = 100%`.
- **`R346-05` (`TOOLS/film-core/finance/cost-ledger-core.cjs`, `TOOLS/film-core/runtime/job-service.cjs`):**
  - `prepareReserveForJobOps` & nhánh race replay `UNIQUE_CONSTRAINT_VIOLATION` trong `reserveForJob`: khi `idempotency_key` khớp reservation đã bị `RELEASE` hoặc đóng cuối cùng -> **FAIL CLOSED `409 RESERVATION_ALREADY_CLOSED`** (và nếu còn mở vẫn kèm `assert_sql` nguyên tử).
  - `releaseReservation` kiểm tra trạng thái thực tế trong bảng `generation_jobs` (không tin `job_status` tự khai từ caller) và gắn `assert_sql` trong `BEGIN IMMEDIATE` chống release khi job đang ở `SUBMITTING | SUBMITTED | GENERATING | UNKNOWN | REVIEW_REQUIRED`.
  - Bổ sung validator dùng chung `JobService.validateOpenReservationForJob()` cho cả 4 đường: (1) explicit `budget_reservation_id`, (2) auto-reserve idempotent replay, (3) concurrent race replay trong `requestSubmitGrant`, và (4) tái xác minh nguyên tử trong `beginSubmit` (`BEGIN IMMEDIATE` — tra `SUBMIT_GRANT_ISSUED` lấy `budget_reservation_id` và chặn `409 RESERVATION_ALREADY_CLOSED` nếu reservation đã bị `RELEASE` sau khi cấp grant).

### 2.3. `D05` — `REVIEW_REQUIRED` Giữ Slot Concurrency (`R346-03`)
- **`TOOLS/film-core/runtime/account-policy.cjs`, `job-service.cjs`, `reconcile.cjs`:**
  - Bổ sung `'REVIEW_REQUIRED'` vào `ACTIVE_CONCURRENCY_STATES` và `ACTIVE_NON_LEASED_CONCURRENCY_STATES` (`['LEASED', 'SUBMITTING', 'SUBMITTED', 'GENERATING', 'UNKNOWN', 'REVIEW_REQUIRED']`).
  - `UNKNOWN -> REVIEW_REQUIRED` với `providerEvidence: []` (`reconciled: false`) giờ trả `slot_retained: true` và tiếp tục chặn Profile B với `429 RATE_LIMITED`.
  - Nâng cấp `ReconcileService.resolveReviewRequired()` hỗ trợ rõ cả `LINK_EXISTING` (khi `target_status: 'OUTPUT_READY'` -> `slot_released: true`) và quyết định có kiểm toán **`CANCEL_CONFIRMED_NOT_SUBMITTED`** (bắt buộc có `evidence_ref`, ghi sự kiện `REVIEW_CONFIRMED_NOT_SUBMITTED`, chuyển `REVIEW_REQUIRED -> CANCELLED`, `slot_released: true`).

### 2.4. `D06` — Byte-Verified Upload Receipts (`R346-02`)
- **`TOOLS/ExtentionVideo/extension/background.js`:**
  - Hợp nhất tra cứu metadata trên cả `opts.assetsMeta` và `opts.expectedMetaByFile` (`resolveFileMeta`).
  - Sửa `preuploadAssetsBatch`: khi biết `sha256` của file (VD `ref.png` ảnh B), **KHÔNG BAO GIỜ** skip upload chỉ vì tên `ref.png` xuất hiện trong gallery (ảnh A cũ). Chỉ được skip khi: (a) `sha256` khớp `opts.alreadyReadySha256s` do server xác thực từ SQLite theo đúng `(provider, account_id, provider_project_id)`, HOẶC (b) tên hiển thị trong gallery khớp định danh có hash (`matchesUploadedOptionByHash`, VD `ref__sha_<sha12>.png`).
  - Mỗi lần `DOM.setFileInputFiles` chạy thật sinh `upload_operation_id: 'upop_...'`, gắn `uploaded_bytes_verified: true`, `observed_sha256`, `verification_level: 'upload_op_byte_verified'` và `evidence_locator` mang `?op=<upload_operation_id>&sha256=<sha12>`.
  - Nếu khớp tên gallery trơn mà `DOM.setFileInputFiles` không chạy (không có bằng chứng byte): TUYỆT ĐỐI không sao chép `expectedMeta.sha256` sang `READY`; xuất `status: 'REVIEW_REQUIRED'`, `verification_level: 'filename_only_unverified'`, `uploaded_bytes_verified: false`, `sha256: null`.
- **`TOOLS/film-core/runtime/asset-service.cjs` & `TOOLS/ExtentionVideo/bridge/flow-bridge.js`:**
  - `AssetService.recordUploadState` khi ghi `status === 'READY'` bắt buộc từ chối `verification_level === 'filename_only_unverified'` hoặc `uploaded_bytes_verified === false` (`400 BYTE_VERIFICATION_REQUIRED`), đồng thời yêu cầu `provider_asset_id` HOẶC (`upload_operation_id` / `evidence_locator` chứa hash prefix khớp `sha256` hoặc `op=upop_...` kèm `uploaded_bytes_verified !== false`). Các locator tên file trơn kiểu `dom://flow/<proj>/uploads/ref.png#cmd=...` bị từ chối `400 BYTE_VERIFICATION_REQUIRED`.
  - `flow-bridge.js` truyền đầy đủ `upload_operation_id`, `uploaded_bytes_verified`, `observed_sha256` vào `assetService.recordUploadState`, và bổ sung `args.alreadyReadySha256s` (từ `AssetService.listReadySha256s`) khi enqueue lệnh `preupload_assets`.

---

## 3. Bằng chứng kiểm chứng đã chạy

### 3.1. Standalone Adversarial Probes (`R346-01` .. `R346-06` trong `os.tmpdir()`, đã dọn sạch)
Toàn bộ **6/6 probe PASS** (`exit 0`, 39s):
```json
{
  "ok": true,
  "all_probes_passed": true,
  "summary": {
    "R346_01": {
      "pass": true,
      "r01NoJob": { "providerClicks": 0, "lifecycleCalls": [], "status": "FAILED", "error_code": "DURABLE_JOB_REQUIRED" },
      "r01NoJobOutage": { "providerClicks": 0, "lifecycleCalls": [], "status": "FAILED", "error_code": "DURABLE_JOB_REQUIRED" },
      "r01FalseFlagDenied": { "providerClicks": 0, "lifecycleCalls": ["/jobs/claim-lease", "/jobs/submit-grant"], "status": "FAILED", "error_code": "BUDGET_EXCEEDED" },
      "r01FalseFlagHappy": { "providerClicks": 1, "lifecycleCalls": ["/jobs/claim-lease", "/jobs/submit-grant", "/jobs/begin-submit", "/jobs/submit-result"], "status": "SUCCEEDED", "error_code": null }
    },
    "R346_02": {
      "pass": true,
      "httpCommandNoJobStatus": 400,
      "trapFailReceipt": { "status": "REVIEW_REQUIRED", "level": "filename_only_unverified", "sha256": null },
      "forgedHttpStatus": 400,
      "forgedHttpCode": "BYTE_VERIFICATION_REQUIRED",
      "realUploadCalls": 1,
      "jobAfterRealReceipt": "READY",
      "bridgeAlreadyReadyShaCount": 1
    },
    "R346_03": {
      "pass": true,
      "blockedCode": "RATE_LIMITED",
      "outputReadyReleased": true,
      "cancelConfirmedReleased": true
    },
    "R346_04": {
      "pass": true,
      "pendingReport": { "actual": {}, "unknown": { "USD": 20 }, "projected": { "USD": 20 }, "verifiedAttempts": 0, "reserve90Code": "BUDGET_EXCEEDED" },
      "partialReport": { "actual": { "USD": 8 }, "pending": { "USD": 12 }, "projected": { "USD": 20 }, "verifiedAttempts": 0, "reserve90Code": "BUDGET_EXCEEDED" },
      "cumulativeFinalReport": { "actual": { "USD": 25 }, "projected": { "USD": 25 }, "verifiedAttempts": 1, "coveragePct": 100 }
    },
    "R346_05": {
      "pass": true,
      "explicitGrantStatus": 409, "explicitGrantCode": "RESERVATION_ALREADY_CLOSED",
      "autoGrantStatus": 409, "autoGrantCode": "RESERVATION_ALREADY_CLOSED",
      "beginSubmitStatus": 409, "beginSubmitCode": "RESERVATION_ALREADY_CLOSED",
      "jobStatusAfterBlockedBegin": "LEASED",
      "spoofedReleaseBlockedCode": "RECONCILE_REQUIRED_BEFORE_RELEASE"
    },
    "R346_06": {
      "pass": true,
      "startupQuarantinedStatus": "BLOCKED",
      "startupEvent": "LEGACY_INCOMPLETE_BATCH_QUARANTINED",
      "pendingQuarantinedStatus": "BLOCKED",
      "pendingEvent": "LEGACY_INCOMPLETE_BATCH_QUARANTINED",
      "servedProjects": ["flow_r06_valid"]
    }
  }
}
```

### 3.2. Các bộ test hiện hữu & Bàn giao bắt buộc cho Agent 4 (Tests)
1. **`node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check`:** **PASS (exit 0)**
2. **`node --test --test-name-pattern="COST-|OPS-" tests/film-core/postprod_series_cost_ops.test.mjs`:** **8/8 PASS (exit 0)** — bao gồm `COST-01..04` và `OPS-01..04` (race 2 OS process thật `OPS-03`).
3. **`node --test tests/film-core/runtime.test.mjs`:** **24/27 PASS, 3 FAIL (100% do kỳ vọng V3.1.1 cũ cần Agent 4 cập nhật theo Audit §D):**
   - **`V311-F08` (`tests/film-core/runtime.test.mjs:2556-2565`):** Hiện đang assert `claimAfterRelease.ok === true` ngay khi `UNKNOWN -> REVIEW_REQUIRED` với `providerEvidence: []`. Theo Audit §D05 (`R346-03`), cần sửa thành assert **bị chặn `RATE_LIMITED` khi ở `REVIEW_REQUIRED`**, sau đó gọi `resolveReviewRequired` (`LINK_EXISTING` -> `OUTPUT_READY` hoặc `CANCEL_CONFIRMED_NOT_SUBMITTED` có `evidence_ref` -> `CANCELLED`) rồi mới assert `claimLease` thành công!
   - **`V311-F04` Path A (`tests/film-core/runtime.test.mjs:2033-2052`):** Hiện gửi `uploadedAssets[0]` với `evidence_locator: 'dom://flow/flow_f04_a/uploads/bruno_f04_cmd_result.png'` không có `provider_asset_id`, `upload_operation_id` hay `sha256` prefix — bị cổng `R346-02` từ chối `400 BYTE_VERIFICATION_REQUIRED`. Agent 4 cần bổ sung `upload_operation_id` (hoặc `provider_asset_id` / content-hashed locator `?op=upop_...&sha256=...`) cho positive control và giữ thêm negative case filename-only trả `400 BYTE_VERIFICATION_REQUIRED`!
   - **`V311-R1-MAJ02` (`tests/film-core/runtime.test.mjs:3057-3073`):** Hiện gửi `evidence_ref: 'dom://flow/flow_r1_m02/gallery/verified-ref-001'` không mang `provider_asset_id`, `upload_operation_id` hay `sha256` prefix. Agent 4 cần nâng positive control này dùng `upload_operation_id` hoặc `evidence_ref` gắn hash (`?sha256=${shaB.slice(0,12)}` / `provider_asset_id`), đồng thời thêm test cho `R346-01` .. `R346-06`!

---

*Ký xác nhận: **Agent 2 — V3.2 Runtime, Bridge, Extension & Finance Hardening Engineer** — 2026-12-06.*
