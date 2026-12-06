# AGENT 2 — BÁO CÁO NGHIỆM THU V3.1.1 RUNTIME, SQLITE, BRIDGE, EXTENSION & FINANCE HARDENING (`F04–F09`)

- **Agent phụ trách:** Agent 2 — V3.1.1 Runtime, SQLite, Bridge, Extension & Finance Hardening Engineer
- **Nhánh Git:** `feat/v31-hardening-integration-f01-f14`
- **Commit nền đối chiếu:** `7b54ab878b270b5a1ba5bc2799340acf2cd3a999`
- **Tài liệu kiểm tra gốc:** `1STUDIO_FILM_KIEM_TRA_V3_1_7b54ab8_2026-12-06.txt` (Mục 5: `F04`, `F05`, `F06`, `F07`, `F08`, `F09`; Mục 6; Mục 8: `R1–R4`, `R8`)
- **Môi trường xác minh:** Windows, Node.js `v20.20.2`, Python `3.13.17` + SQLite `3.50.4` (WAL + `PRAGMA synchronous=FULL`), FFmpeg/FFprobe `N-129410`.
- **Phạm vi tuyên bố trung thực:** `OFFLINE_VERIFIED` — 0 paid video generation, 0 live Google Flow calls, 0 external npm packages, 0 hardcoded drive paths, 0 leftover `.sqlite` files created in repo.

---

## 1. Phạm vi `files_allowed` & Bảng SHA-256 Toàn vẹn

Tất cả thay đổi tuân thủ tuyệt đối `files_allowed` (không chạm `tests/`, `Docs/`, `quality/`, `postprod/`, `series/`, `FilmOS/`, `AGENTS.md`, `README.md`, `main`):

| File | Vai trò | Hardcoded `E:\` | SHA-256 (file trên đĩa) |
| --- | --- | --- | --- |
| `TOOLS/film-core/runtime/asset-service.cjs` | F04/F07: `recordUploadState` upsert đúng `UNIQUE(sha256, provider, account_id, provider_project_id)`, `findRegisteredAsset`, `prepareAssetVersionOps`, `verifyBatchReadiness` hỗ trợ cả `required_assets` & `requiredAssets` | `0` | `34d7a8767800b1e95b321f37236ef741c0ae66f4db2862d12a4fbc299686db16` |
| `TOOLS/film-core/runtime/account-policy.cjs` | F08: Định nghĩa chuẩn `ACTIVE_CONCURRENCY_STATES = ['LEASED','SUBMITTING','SUBMITTED','GENERATING','UNKNOWN']` trong `checkAdmission` | `0` | `facd1b0833ed8c3dcf963f59c4aed3a0d245c629086fb686f2b432fc01bc38a4` |
| `TOOLS/film-core/runtime/job-service.cjs` | F04 (`refreshJobsWaitingForAssets` + `JOB_ASSETS_READY`), F06 (`prepareCreateJobOps`), F08 (`claimLease` đếm `SUBMITTED`/`UNKNOWN`), F09 (`costLedger` tích hợp atomic vào `requestSubmitGrant` & cấp `budget_reservation_id`) | `0` | `493bb7e25da08ffbfd2de99e3249b11917360e415c1fa5d2a9c5230d391c078e` |
| `TOOLS/film-core/finance/cost-ledger-core.cjs` | F09 (NEW CJS core dùng chung đồng bộ cho cả Node 20 & Node 24): fix credits-only `ACTUAL` không đóng money `RESERVATION` trong cả SQL hard-cap lẫn `getEpisodeCostReport`, thêm `prepareReserveForJobOps` & `getActivePolicies` | `0` | `f1b5987db25fcd41e8860264b1045dd80394d345bf6e4968c36d0014af1b8742` |
| `TOOLS/film-core/finance/cost-ledger.mjs` | F09: Thin ESM re-export từ `cost-ledger-core.cjs` giữ 100% API cũ | `0` | `1cc7d2cd2950d66d14e45fef6aa52e35cfca24eafb4dba3f8ec83beb476dc7ea` |
| `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | F04 (`POST /assets/upload-receipt`, nối `POST /command-result` cho `preupload_assets`, enrich metadata `assets`), F06 (1 giao dịch atomic `db.tx` cho batch + toàn bộ jobs + `simulateMidBatchErrorAt` + chặn `BATCH_INCOMPLETE_RECOVERY_REQUIRED`), F07 (byte-fingerprint `referenceImages` TRƯỚC `payloadHash` & idempotency check), F09 (`CostLedgerService` + `POST /budget/policy` + `GET /budget/report`) | `0` | `c354ba36ba3c6c80af369e182d1db71200a02036a2ac7e0e2b62505821c4f987` |
| `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` | Sinh tự động từ `build-mcpb.cjs` (canonical LF SHA-256 `2af64445438555ebfa9eef744630b40296d4f3c8d31a0e2fc3d5d3e70de24220`, `build_id=mcpb-2af644454385`) | `0` | `309b9bdf0a1721d3c5b4cd5a0d1ac9b83bf1003569a71577c28fea6f230b4ddd` |
| `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json` | Sinh tự động từ `build-mcpb.cjs` (`build-mcpb.cjs --check` PASS, `errors: []`) | `0` | `ff67ba38d0ddcf0085987ae5f57393517c4dfd95710e2193260ff034cfb48027` |
| `TOOLS/ExtentionVideo/extension/background.js` | F04 (`preuploadAssetsBatch` trả `uploadedAssets[]` với `verification_level: 'dom_gallery_verified'` + gửi `/assets/upload-receipt` & `/command-result`), F05 (fail-closed pause `BRIDGE_UNREACHABLE` khi bridge mất kết nối ở `claim-lease`/`submit-grant`/`begin-submit` hoặc thiếu lease/grant -> `providerSubmitCalls === 0`, giữ lỗi post-click là `unknown`) | `0` | `63cc89462be2ce2048d5dc6c0b0415eb97d4c29233b40c2684dcbd1917ff7246` |

---

## 2. Chi tiết khắc phục từng lỗi (`F04` – `F09`)

### F04 — Hoàn thiện luồng Pre-upload → Asset `READY` → Job `WAIT_ASSETS -> READY` → Lease → Grant → Begin-Submit
- **`asset-service.cjs`:** Chuẩn hóa `recordUploadState` (kiểm định `sha256` 64-hex, `asset_revision >= 1`, truy vấn `existing` khớp đúng khóa `UNIQUE(sha256, provider, account_id, provider_project_id)`, yêu cầu bằng chứng `provider_asset_id` hoặc `evidence_locator` cho `READY`), bổ sung `findRegisteredAsset(...)` và hỗ trợ đồng thời `required_assets` / `requiredAssets` trong `verifyBatchReadiness(...)`.
- **`job-service.cjs`:** Thêm `refreshJobsWaitingForAssets({ account_id, provider_project_id, provider, sha256s, actor, now })` truy vấn các job `WAIT_ASSETS`, kiểm định 100% required assets qua `assetService.verifyBatchReadiness`, chuyển trạng thái nguyên tử `WAIT_ASSETS -> READY` (tăng `revision`, xóa `error_code`/`error_message`, ghi sự kiện `JOB_ASSETS_READY` vào bảng `events`), trả `{ ok: true, checked_count, transitioned_job_ids, still_waiting_job_ids }`.
- **`flow-bridge.js`:**
  - Thêm endpoint bảo vệ bằng token `POST /assets/upload-receipt` (hỗ trợ đơn lẻ hoặc lô `receipts` / `uploadedAssets`) ghi `asset_uploads` và gọi ngay `refreshJobsWaitingForAssets`.
  - Nối `POST /command-result` cho lệnh `preupload_assets` (xử lý cả `uploadedAssets`/`receipts` lẫn danh sách `ready` kế thừa) để tự động ghi `asset_uploads` và chuyển job sang `READY`.
  - Làm giàu payload lệnh `preupload_assets` trong `dispatchBridgeControl` với mảng `assets: [{ filePath, filename, asset_id, asset_revision, sha256, account_id, provider_project_id }]`.
- **`background.js`:** Nâng cấp `preuploadAssetsBatch` phát ra mảng `uploadedAssets` có cấu trúc đầy đủ (`verification_level: 'dom_gallery_verified'`, `evidence_locator`, `status: 'READY'`), chủ động gửi `/assets/upload-receipt` và đính kèm trong `/command-result`.

### F05 — Fail-Closed Pause khi Bridge mất kết nối (`background.js`)
- Trong `replaceQueue` và `pullFromBridge`, đánh dấu `durableMode: true` cho mọi batch từ bridge (và mọi item có `jobId` luôn được coi là durable job bất kể cờ).
- Trong `processNext` và `performBeginSubmit` (`beforeSubmitClick`):
  - Nếu bridge mất kết nối (`!reachable`) ở `/jobs/claim-lease`, `/jobs/submit-grant`, hoặc `/jobs/begin-submit`, hoặc thiếu `lease_epoch` / `submit_grant_id` đã xác nhận -> **CHẶN TUYỆT ĐỐI (`ok: false, blocked: true, pause: true, code: 'BRIDGE_UNREACHABLE'`)**.
  - Ghi rõ `item.status = 'paused'`, `item.lastErrorCode = 'BRIDGE_UNREACHABLE'`, `queue.status = 'paused'`, `queue.running = false`, hủy alarms và lưu state — **tuyệt đối không gọi `trustedFill` / `fillPrompt` / bấm Generate (`providerSubmitCalls === 0`)**.
  - Mọi lỗi xảy ra sau khi đã bấm Generate (`beginSubmitSent === true` hoặc `postSubmitUnknown === true`) vẫn giữ nghiêm trạng thái `'unknown'` (không tự retry).

### F06 — Tạo Batch + Toàn bộ Jobs trong 1 giao dịch nguyên tử & Recovery Guard (`flow-bridge.js`, `job-service.cjs`)
- Tách `JobService.prepareCreateJobOps` và gom toàn bộ lệnh SQL (ensure account, ensure project, `INSERT INTO batches` với `jobIds` và `requiredAssetsByShot` đầy đủ + `status='QUEUED'`, `BATCH_ENQUEUED` event, toàn bộ `INSERT INTO generation_jobs` + job events, cùng `INSERT INTO assets` mới) vào **1 giao dịch duy nhất `db.tx(atomicOps, { simulateMidTxErrorAt: simulateMidBatchErrorAt })`** (`BEGIN IMMEDIATE`).
- Hỗ trợ fault-injection hook `simulateMidBatchErrorAt` qua options của `submitScenesBatch` để kiểm chứng rollback sạch 0 dòng dở dang trong `batches` và `generation_jobs`.
- Gia cố đường kiểm tra idempotency của `batches`: nếu dòng batch tồn tại ở trạng thái `PREPARING` hoặc `storedJobIds.length !== expectedCount` hoặc `dbJobCount !== expectedCount` -> từ chối fail-closed `409 BATCH_INCOMPLETE_RECOVERY_REQUIRED` (không bao giờ trả `{ ok: true, idempotent: true }` cho batch dở).

### F07 — Byte-Fingerprint Ảnh Tham Chiếu TRƯỚC Kiểm Tra Batch Idempotency (`flow-bridge.js`, `asset-service.cjs`)
- Thêm `AssetService.prepareAssetVersionOps(...)` (chỉ đọc bytes trên đĩa, tính `sha256` thật và dự tính `asset_revision` mà chưa ghi DB).
- Trong `submitScenesBatch`, đọc và băm toàn bộ `referenceImages` theo đúng thứ tự shot & attachment **TRƯỚC** khi tính `payloadHash` và **TRƯỚC** khi truy vấn `batches` theo `idempotency_key`, đưa `requiredAssetsByShot` (`[{ asset_id, asset_revision, sha256 }]`) vào `canonicalJson` của `payloadHash`.
- Đổi bytes tại cùng đường dẫn file và gửi lại cùng `idempotency_key` -> từ chối ngay **`409 IDEMPOTENCY_CONFLICT`** với 0 ghi thừa xuống SQLite.

### F08 — Đếm `SUBMITTED` & `UNKNOWN` trong giới hạn Concurrency theo Account (`account-policy.cjs`, `job-service.cjs`)
- Chuẩn hóa hằng `ACTIVE_CONCURRENCY_STATES = ['LEASED', 'SUBMITTING', 'SUBMITTED', 'GENERATING', 'UNKNOWN']` và áp dụng đồng nhất tại cả `AccountPolicyService.checkAdmission` lẫn `JobService.claimLease` (`BEGIN IMMEDIATE` `assert_sql`).
- Slot chỉ được giải phóng khi monitor/reconcile đưa job sang `OUTPUT_READY`, `REVIEW_REQUIRED`, `CANCELLED`, `BLOCKED`, hoặc `RETRYABLE`.

### F09 — Giữ dự phòng tiền khi chỉ có Credits-Only `ACTUAL` & Nối Budget Hard-Cap vào Submit Admission
- **Phần A (`cost-ledger-core.cjs` + `cost-ledger.mjs`):**
  - Chuyển lõi `CostLedgerService` sang CommonJS đồng bộ `cost-ledger-core.cjs` và tái xuất từ `cost-ledger.mjs` (tương thích 100% Node 20 & Node 24).
  - Trong cả truy vấn SQL hard-cap của `prepareReserveForJobOps`/`reserveForJob` lẫn `getEpisodeCostReport`, một sự kiện `ACTUAL` **CHỈ** đóng `RESERVATION` tiền khi `actual_amount IS NOT NULL` (kể cả `0` đã xác minh), hoặc `reconciliation_status = 'ZERO_CHARGE_CONFIRMED'`, hoặc có `event_kind = 'RELEASE'`.
  - Credits-only `ACTUAL` (`provider_credits_actual = 5, actual_amount = NULL`) giữ nguyên `reconciliation_status = 'PENDING'` và giữ nguyên tiền dự phòng mở trong `active_reservations` + `pending_estimates_by_currency` + `total_projected_by_currency`. Khi hóa đơn tiền về sau, sự kiện vẫn được ghi đúng `ACTUAL` và đóng dự phòng tiền.
- **Phần B (`job-service.cjs` + `flow-bridge.js`):**
  - `JobService` nhận `costLedger` (hỗ trợ cả chữ ký options `new JobService(db, { accountPolicy, assetService, costLedger })` lẫn chữ ký vị trí cũ).
  - `requestSubmitGrant` gắn trực tiếp `costLedger.prepareReserveForJobOps` (khóa idempotent `submit_resv:${job_id}:${generation_intent_id}`) vào **cùng 1 giao dịch `BEGIN IMMEDIATE`** với kiểm tra `account_holds` và `UPDATE generation_jobs SET submit_grant_id = ...`: vượt hard cap trả ngay `402 BUDGET_EXCEEDED` và không cấp `SubmitGrant`; đạt hạn mức thì đóng dấu `budget_reservation_id` (`ce_...`) thật lên `SubmitGrant` (đạt chuẩn `runtime.schema.json`) và audit event `SUBMIT_GRANT_ISSUED`.
  - `flow-bridge.js` khởi tạo `CostLedgerService(db)`, truyền vào `JobService`, và mở 2 endpoint bảo vệ bằng token: `POST /budget/policy` và `GET /budget/report`.

---

## 3. Kết quả kiểm chứng thực tế (Verbatim Outputs)

### 3.1. Rebuild & kiểm định parity MCPB (`build-mcpb.cjs --check`)
```json
{
  "ok": true,
  "mode": "check",
  "canonical_sha256": "2af64445438555ebfa9eef744630b40296d4f3c8d31a0e2fc3d5d3e70de24220",
  "source_commit": "7b54ab878b270b5a1ba5bc2799340acf2cd3a999",
  "build_id": "mcpb-2af644454385",
  "errors": []
}
```

### 3.2. Standalone Adversarial Probes (`F04–F09`, chạy trong `os.tmpdir()` và dọn sạch)
```json
{
  "ok": true,
  "probes": {
    "F04": {
      "ok": true,
      "job_before": "WAIT_ASSETS",
      "upload_status": "READY",
      "job_after_preupload": "READY",
      "job_assets_ready_event_id": "ev_a3d046ff-843f-414a-b3e5-a6534acd5529",
      "after_begin_submit": "SUBMITTING"
    },
    "F05": {
      "ok": true,
      "caseA_unreachable_claim_providerSubmitCalls": 0,
      "caseA_item_status": "paused",
      "caseA_lastErrorCode": "BRIDGE_UNREACHABLE",
      "caseB_unreachable_begin_providerSubmitCalls": 0,
      "caseB_item_status": "paused",
      "caseC_post_click_error_status": "unknown"
    },
    "F06": {
      "ok": true,
      "batchesAfterFault": 0,
      "jobsAfterFault": 0,
      "retryJobIdsCount": 2,
      "incompleteCode": "BATCH_INCOMPLETE_RECOVERY_REQUIRED"
    },
    "F07": {
      "ok": true,
      "conflictStatus": 409,
      "conflictCode": "IDEMPOTENCY_CONFLICT",
      "retakeRev": 2,
      "assetRevsOnConflict": 1
    },
    "F08": {
      "ok": true,
      "blocked_on_SUBMITTED": "RATE_LIMITED",
      "blocked_on_UNKNOWN": "RATE_LIMITED",
      "admitted_after_REVIEW_REQUIRED": true
    },
    "F09": {
      "ok": true,
      "credits_only_blocked_job2": "BUDGET_EXCEEDED",
      "credits_only_projected_usd": 0.8,
      "live_grant1_budget_reservation_id": "ce_66054b3d-cd76-4c63-85ce-156cd13321c4",
      "live_grant1_schema_valid": true,
      "live_grant2_blocked_status": 402,
      "live_grant2_blocked_code": "BUDGET_EXCEEDED",
      "live_report_projected_usd": 0.8
    }
  }
}
```
Kiểm chứng bổ sung edge-case (`POST /command-result` đơn lẻ không qua `/assets/upload-receipt` + `requestSubmitGrant` không truyền `estimate_amount` tự áp dụng `unknown_exposure_estimate`):
```json
{"ok":true,"edge1_f09_implicit_unknown_exposure_blocked":"BUDGET_EXCEEDED","edge2_f04_command_result_only_transitioned":["job_758f24ba-715c-4491-b416-7d7a0fc057a4"]}
```

### 3.3. Bộ Test Regression hiện có & Gate kiểm tra
| Lệnh kiểm thử | Kết quả | Ghi chú |
| --- | --- | --- |
| `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | **PASS (exit 0)** | `errors: []`, canonical SHA-256 khớp 100% |
| `node --test tests/film-core/runtime.test.mjs` | **19/19 PASS, 0 FAIL** | Toàn bộ `RT-01..RT-14` & `REDTEAM-RT-01..05` |
| `node --test tests/film-core/postprod_series_cost_ops.test.mjs` | **32/32 PASS, 0 FAIL** | Toàn bộ `PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04`, `REDTEAM-PP-01..04` |
| `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs` | **50/50 PASS, 0 FAIL** | Toàn bộ `SEC01–SEC07`, `T01–T25`, `K01–K06`, `H01–H03`, `RT01–RT07` |
| `node scripts/verify.mjs --profile film` | **12/12 PASS, 0 FAIL** | 0 CRITICAL security leaks, 0 tracked cookies/SQLite, KB/Skills IN_SYNC |

---

## 4. Ký xác nhận bàn giao

- **Trạng thái hoàn thành:** `READY_FOR_INTEGRATION_REVIEW` (6/6 lỗi `F04–F09` đã đóng kín và có bằng chứng kiểm thử độc lập, 101/101 test hiện hữu PASS, 0 regression).
- **Người ký:** Agent 2 — V3.1.1 Runtime, SQLite, Bridge, Extension & Finance Hardening Engineer
- **Thời điểm:** 2026-12-06


---

## 5. Round 2 Remediation Addendum (Wave 3 — Đóng kín `MAJ-01`, `MAJ-02`, `MIN-03`, `MIN-04` từ `PHAN_BIEN_V311_HARDENING.md`)

- **Thời điểm khắc phục:** `2026-12-06` (Wave 3 sau biên bản đối kháng `NEEDS_REMEDIATION` của Agent 13)
- **Phạm vi file chạm trong Wave 3:** Chỉ 3 file nguồn (`job-service.cjs`, `flow-bridge.js`, `background.js`) + 2 file generated từ `build-mcpb.cjs` (`mcpb/server/flow-bridge.js`, `mcpb/manifest.json`) + báo cáo này.

### 5.1. Chi tiết đóng 4 điểm phản biện
1. **`MAJ-01` (`TOOLS/film-core/runtime/job-service.cjs` — `requestSubmitGrant`):**
   - **(a) Khóa lỗ hổng bypass qua `currency` chưa cấu hình:** Luôn truy vấn toàn bộ `budget_policies` đang `active = 1` cho `(project_id, episode_id)` và project-level (`episode_id IS NULL`). Nếu phạm vi job đã có active policy mà caller truyền `currency` không có policy khớp (VD: `currency: "EUR"` trên project có cap `USD`) -> từ chối fail-closed **`409 BUDGET_CURRENCY_POLICY_MISMATCH`** (tuyệt đối không trả `ok: true, budget_reservation_id: null`).
   - **(b) Khóa lỗ hổng tái sử dụng `budget_reservation_id`:** Khi caller truyền tường minh `budget_reservation_id`, kiểm tra nghiêm ngặt cả 4 điều kiện (và tái kiểm nguyên tử bên trong `BEGIN IMMEDIATE` `assert_sql`):
     1. `existingResv.job_id` bắt buộc khác `null` và khớp tuyệt đối `job.job_id` -> lệch/null trả **`409 RESERVATION_JOB_MISMATCH`**.
     2. `existingResv` không được đóng bởi `RELEASE`, verified monetary `ACTUAL` (`actual_amount IS NOT NULL`), hoặc `ZERO_CHARGE_CONFIRMED` -> đã đóng trả **`409 RESERVATION_ALREADY_CLOSED`**.
     3. `existingResv` không được gắn trên sự kiện `SUBMIT_GRANT_ISSUED` của bất kỳ job nào khác (`entity_id != job.job_id`) -> trả **`409 RESERVATION_ALREADY_BOUND`**.
     4. Khớp `project_id`, `episode_id`, `currency`, và policy đang hoạt động -> lệch trả **`409 INVALID_BUDGET_RESERVATION`** / **`409 BUDGET_CURRENCY_POLICY_MISMATCH`**.
2. **`MAJ-02` (`TOOLS/ExtentionVideo/bridge/flow-bridge.js` + rebuild `mcpb`):**
   - Gỡ bỏ hoàn toàn chuỗi tổng hợp giả lập `dom://flow/...#cmd=...` trong nhánh legacy `result.ready` của `POST /command-result`.
   - Chỉ nhận bằng chứng thật từ extension (`item.evidence_locator` / `item.provider_asset_id` / `data.evidence_ref` / `resObj.tabUrl`); nếu thiếu -> `assetService.recordUploadState` từ chối `VERIFICATION_EVIDENCE_REQUIRED` và giữ nguyên job tại `WAIT_ASSETS`.
3. **`MIN-03` (`TOOLS/ExtentionVideo/bridge/flow-bridge.js`):**
   - Mở rộng guard batch idempotency kiểm tra cả `existingBatch.status === 'PREPARING' || existingBatch.status === 'CREATED'` -> chặn **`409 BATCH_INCOMPLETE_RECOVERY_REQUIRED`**.
4. **`MIN-04` (`TOOLS/ExtentionVideo/extension/background.js`):**
   - Lệnh từ xa `submit_job` khi có `args.jobId` / `args.job_id` hoặc `args.durableMode === true` bắt buộc chạy trọn chu trình fail-closed `claim-lease -> submit-grant -> begin-submit` (`beforeSubmitClick`) và báo `/jobs/submit-result`; mất kết nối hoặc bị từ chối thì dừng ngay (`providerClicks === 0`, `BRIDGE_UNREACHABLE` / `BUDGET_EXCEEDED` / mã lỗi tương ứng), tuyệt đối không đi tắt vào `trustedFill`.

### 5.2. SHA-256 Cập nhật (Wave 3)
| File | SHA-256 (file trên đĩa) |
| --- | --- |
| `TOOLS/film-core/runtime/job-service.cjs` | `b2a9e56b494d757ccf96da9e20ea1c8e3eb80849ae2692f3a4417f7a65d79863` |
| `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | `0341190b4390a6c2db63d3e9c643668003d4a2ff43f3c35abf15557b0f4c25fd` |
| `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` | `66880f30288c5c1db86006e305de558abef4a67a00d533b72e8935186a913de6` |
| `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json` | `f6bf81d0c0814eff6b072f0b7c4e1d22800aa4ac525fda257409fce7a4b768fe` |
| `TOOLS/ExtentionVideo/extension/background.js` | `19682027985af114afb7e7470db6305a96af7730a8bb71c916aeebc09301ddc2` |

### 5.3. Bằng chứng xác minh Wave 3 (Verbatim)
- **`node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check`:**
  `{"ok": true, "mode": "check", "canonical_sha256": "4cd379e6047c6e5cb6e797c91d60ecf30a215d8486c67729466089f70d31dedb", "source_commit": "7b54ab878b270b5a1ba5bc2799340acf2cd3a999", "build_id": "mcpb-4cd379e6047c", "errors": []}`
- **Live Adversarial Wave 3 Probes (`os.tmpdir()`, dọn sạch 100%, `SQLITE_IN_FILMCORE_AND_TESTS=0`):**
```json
{
  "ok": true,
  "wave3": {
    "MAJ01": {
      "ok": true,
      "eur_bypass": "BUDGET_CURRENCY_POLICY_MISMATCH",
      "null_job_resv": "RESERVATION_JOB_MISMATCH",
      "cross_job_resv": "RESERVATION_JOB_MISMATCH",
      "closed_actual_resv": "RESERVATION_ALREADY_CLOSED",
      "already_bound_resv": "RESERVATION_ALREADY_BOUND",
      "eur_resv_mismatch": "BUDGET_CURRENCY_POLICY_MISMATCH"
    },
    "MAJ02": {
      "ok": true,
      "no_evidence_error": "VERIFICATION_EVIDENCE_REQUIRED",
      "no_evidence_job_status": "WAIT_ASSETS",
      "with_evidence_job_status": "READY"
    },
    "MIN03": {
      "ok": true,
      "status": 409,
      "code": "BATCH_INCOMPLETE_RECOVERY_REQUIRED"
    },
    "MIN04": {
      "ok": true,
      "unreachable_lease_clicks": 0,
      "denied_grant_code": "BUDGET_EXCEEDED",
      "unreachable_begin_clicks": 0,
      "happy_path_order": ["claim-lease", "submit-grant", "begin-submit", "submit-result"]
    }
  }
}
```
- **Regression Suite (`FLOW_ENFORCE_MONEY_GATE=1`, `tests/film-core/runtime.test.mjs` + `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` + `TOOLS/FilmOS/tests/security_hardening.test.mjs`):** **`75/75 PASS, 0 FAIL, 0 SKIP`** (gồm cả `V311-F04..F09`).
- **Trạng thái ký bàn giao Wave 3:** `READY_FOR_AGENT13_REAUDIT`.
