# Báo cáo Bàn giao Agent 2 — V3.1 Runtime, SQLite WAL, Cost Ledger, Bridge, MCPB & Extension

- **Vai trò:** Agent 2 (V3.1 Runtime, SQLite, Bridge & Extension Engineer)
- **Nhánh Git:** `feat/sop-v3-filmos-runtime`
- **Base Commit:** `67e1ce79faa1a3bf0b1e4401f23663203501e81a`
- **Phạm vi Task:** `U04`, `U05`, `U06`, `U07`, `U08`, `U15` (đóng `F05`, `F06`, `F07`, `F08`, `F09`, `F13`)
- **Mức xác minh hiện tại:** `OFFLINE_VERIFIED` (Lớp A + Lớp B cục bộ chạy thật với SQLite 3.50.4 WAL, đa tiến trình OS concurrency & HTTP/MCP stdio sống; **chưa** chạy Lớp C live Google Flow trả phí — không claim `LIVE_VERIFIED` hay `PILOT_ACCEPTED`).
- **Phụ thuộc bên ngoài:** `0` gói npm (chỉ Node.js `v20.20.2` built-in + Python `3.13.17` stdlib `sqlite3 3.50.4`).
- **Đường dẫn cứng `E:\1studio` / `E:\ProgramFile`:** `0` (đã quét kiểm chứng 100%).

---

## 1. Danh mục Artifact đã xây dựng & SHA-256

| STT | Tệp | Phạm vi V3.1 | SHA-256 |
| --- | --- | --- | --- |
| 1 | `TOOLS/film-core/runtime/sqlite_engine.py` | SQLite 3.50.4 WAL engine, `BEGIN IMMEDIATE`, `assert_sql`, `conn.backup()` hot WAL backup + restore có kiểm `integrity_check` | `f25f8de23dadafbb5216c9c98e4524511fbc352475618f6cc5cd078f1cb3e092` |
| 2 | `TOOLS/film-core/runtime/db.cjs` | `FilmCoreDb` wrapper tương thích `001_runtime.sql` (ưu tiên file migration trên đĩa + kiểm đủ bảng, tự nhận diện Node 20 vs 22+, fault injection `STORAGE_UNAVAILABLE`) | `c50b015b6fb3a926aec20995c9c17dff526c267657994b8e7c5d34366eb7a597` |
| 3 | `TOOLS/film-core/runtime/account-policy.cjs` | `AccountPolicyService` (`U06`: `RT-02`, `RT-03`, `RT-13` — hold chung theo `account_id`, longest-hold-wins, `RECOVERY_CHECK_REQUIRED`, audit clearHold & `COOLDOWN_NOT_EXPIRED`, concurrency + spacing xuyên profile) | `a3a6590c592f25d5c8e63b8ad64b81da3b1d0ad6c7f55b824516f11b69752998` |
| 4 | `TOOLS/film-core/runtime/asset-service.cjs` | `AssetService` (`U07`: `RT-08`, `RT-09` — SHA-256 thật, đổi bytes tăng `asset_revision`, per-asset upload readiness, chặn `UNSUPPORTED_REF_COUNT` thay vì `slice(0,3)`) | `5998b56732736c30c97b753718acbed0475e420cd9cfb3d7685daa7565da7a16` |
| 5 | `TOOLS/film-core/runtime/command-service.cjs` | `CommandService` (`U08`: `RT-10`, `RT-11`, `RT-12` — durable `commands` idempotent, `ACK=RECEIVED`, `command_results` theo `command_id`, per-`profile_id` heartbeat & `is_stale`) | `2c72ace1102200c851e208f3dc5d0c48cbd47eb5926dd116f79462c2ebe889b5` |
| 6 | `TOOLS/film-core/runtime/job-service.cjs` | `JobService` (`U04`: `RT-04..07`, `RT-12`, `RT-13` — đủ 13 trạng thái, chặn nhảy trạng thái trái luật, canonical `payload_hash`, `409 IDEMPOTENCY_CONFLICT`, atomic `claimLease`, fencing `STALE_LEASE` / `GRANT_EXPIRED`, `SUBMITTING -> UNKNOWN` không về `READY`) | `6a2a0a33464a6737d8591939c30d2f4ae5e74f96fda5ea836f712a2fed4b3981` |
| 7 | `TOOLS/film-core/runtime/reconcile.cjs` | `ReconcileService` (`U04`: `RT-06`, `OPS-02` — chỉ link khi có duy nhất `provider_operation_id` khớp project & cửa sổ thời gian; bằng chứng yếu/mơ hồ -> `REVIEW_REQUIRED`; `LINK_EXISTING` / `CREATE_NEW_INTENT` có audit rủi ro credit) | `f0ea989319a5894499bcd10782cc22ace34c5e14d420344053415d90a0778b78` |
| 8 | `TOOLS/film-core/finance/cost-ledger.mjs` | `CostLedgerService` (`U15`: `COST-01..04`, `OPS-03` — append-only SQLite ledger, atomic `BEGIN IMMEDIATE` hard-cap chống 2 worker đua tiêu $1 cuối, unknown=`null` không về `0`, tách riêng map theo currency & credit_unit, refund/adjustment bảo toàn estimate, `cost_per_approved_minute=null` khi 0s) | `b7b879526f75888278364879a3c37f5a1a85196cc295bc1f874117d4d4fdde37` |
| 9 | `TOOLS/ExtentionVideo/bridge/.gitignore` | Chặn tuyệt đối `.runtime_data/`, `*.sqlite*`, `flow_generation_hold.json` khỏi Git | `7ff2ab3f1b231b046d2f3e8c23b2fc79d96ad5c4c92b48af6f81dc225e5a40b5` |
| 10 | `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | Nối lõi SQLite V3.1, shared app service 100% đồng nhất HTTP `/push`/`/command`/`/health` với MCP stdio, bổ sung `/command/:id`, `/command-result`, `/heartbeat`, `/profiles`, `/holds`, `/holds/clear`, `/jobs/*`, `/dashboard`, bảo toàn 100% bảo mật `SEC01–SEC07` & `H02` | `5dcb309d567de93a81cd28275e6591fa77812db8e9134f8e53fc3193d8e259a5` |
| 11 | `TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` | Bộ dựng & kiểm parity `--check` từ canonical `flow-bridge.js` sang `mcpb/server/flow-bridge.js` + đóng dấu `build_id`, `source_commit`, `canonical_sha256` vào `mcpb/manifest.json` (`F09` / `RT-11`) | `0431e6e8b8c11070778d9c5a155bc8c882026dbf843d028af0cdbd77aabea740` |
| 12 | `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` | Bản đóng gói MCPB sinh trực tiếp từ canonical (`build_id=mcpb-5dcb309d567d`) | `806b963520ee305311bf92d4ae6428ef3c22f5a99d0c4f16de25492650bbe6f1` |
| 13 | `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json` | Manifest MCPB đồng bộ 3 tools (`send_scenes_to_flow`, `flow_bridge_status`, `flow_bridge_control`) + metadata build/hash | `93fd2406fa01ca7088d3b5ba38d132c3cfc0fdcdb9c6708121c031520dc4b17d` |
| 14 | `TOOLS/ExtentionVideo/extension/background.js` | `profileId` UUID bền (`chrome.storage.local`), lưu `projectId`/`providerProjectId`/`accountId` trên queue (`F05`), `extractFlowProjectIdFromUrl` + `findOrOpenFlowTab(targetProjectId)` chính xác (`RT-01`), `withUiLock` (`RT-13`), kiểm hold từ `/holds` + cache (`RT-02`), sửa `preuploadAssetsBatch` single-file tuần tự + fail-closed `UPLOAD_TIMEOUT` (`F07`/`RT-08`), bỏ `slice(0,3)` thay bằng `UNSUPPORTED_REF_COUNT` (`RT-09`), gửi `/heartbeat` & `/command-result` (`F08`/`RT-10`) | `00193865dd74bfdb1a2298ad87f76b9f6debaa7916cee84b05b2023b7d7e8292` |
| 15 | `TOOLS/flow-ctl.mjs` | Chuyển tiếp `--account-id`, `--provider-project-id`, `--idempotency-key` sang `POST /push` | `02927e0524b6994039762ca82ad835c0c6fc25e96508bf3b36829fe41fb8f01a` |
| 16 | `TOOLS/run-dual-turbo.mjs` | Bỏ đường cứng `E:\` (`process.execPath` + `path.resolve`), poll `GET /command/:id`, dừng ngay `exit 2` khi pre-upload lỗi/timeout (`F07`), truyền `--idempotency-key` & `--account-id`, gắn nhãn `estimated_only_not_measured: true` (`F13`) | `60b265e862670feb2a86cf5589376f5b6075c678aca266beadbfada5bc475f54` |

---

## 2. Kết quả Kiểm chứng đã chạy (Evidence thật)

1. **Cú pháp & MCPB Parity (`PASS`):**
   - `python -B -m py_compile TOOLS/film-core/runtime/sqlite_engine.py` -> **exit 0**
   - `node --check` trên đủ **13 tệp** `.js/.cjs/.mjs` -> **13/13 PASS**
   - `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` & `--check` -> **`ok: true`, `errors: []`, `canonical_sha256=5dcb309d567de93a81cd28275e6591fa77812db8e9134f8e53fc3193d8e259a5`**
   - Quét `Select-String` tìm `E:\1studio|E:\ProgramFile` trên cả 14 tệp nguồn -> **`ZERO_HARDCODED_E_PATHS_VERIFIED`**

2. **Bộ kiểm thử hồi quy sẵn có (`50/50 PASS`, `0 FAIL`):**
   - Lệnh: `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs`
   - Kết quả: `# tests 50 | # suites 5 | # pass 50 | # fail 0 | duration_ms 47671.45`
   - Bao gồm đủ `SEC01` (0 secret leak, 0 wildcard CORS, 0 sqlite/cookie bị track trong Git), `SEC02–SEC07`, `T01–T25`, `K01–K06`, `H01–H03`, `RT01–RT07`.

3. **Kiểm chứng Tích hợp V3.1, Concurrency OS & HTTP/MCP Parity (`PASS`):**
   - Migration trực tiếp trên `TOOLS/film-core/migrations/001_runtime.sql` của Agent 1: tạo đủ 22 bảng, bật `WAL` + `PRAGMA foreign_keys = ON`, `foreign_key_check` = 0 lỗi.
   - `OPS-01`: `simulateMidTxErrorAt` rollback sạch 0 ghi dở dang; `backup()` bằng `sqlite3.Connection.backup()` + `restore()` qua `PRAGMA integrity_check = ok`.
   - `RT-02`, `RT-03`, `RT-11`, `RT-13`: hold chung chặn đồng thời cả HTTP `POST /push` (`429 ACCOUNT_HELD`) lẫn MCP stdio `send_scenes_to_flow` trên bản đóng gói `mcpb/server/flow-bridge.js`; hold ngắn không rút ngắn hold dài; clear sớm bị chặn `COOLDOWN_NOT_EXPIRED`; hết cooldown chuyển `RECOVERY_CHECK_REQUIRED`; 2 profile dùng chung `account_id` không vượt `max_concurrency = 1`.
   - `RT-04`, `RT-05`, `RT-06`, `RT-07`, `RT-09`, `RT-10`, `RT-12`, `OPS-02`: `409 IDEMPOTENCY_CONFLICT` khi đổi `model`/payload, chặn nhảy `READY -> OUTPUT_READY`, chặn `GRANT_EXPIRED`/`STALE_LEASE`, lease hết hạn ở `SUBMITTING` sang `UNKNOWN` (không về `READY`), bằng chứng yếu `prompt_text_only` sang `REVIEW_REQUIRED` (không auto-resubmit), `CREATE_NEW_INTENT` sinh intent/take mới + ghi audit rủi ro credit, `UNSUPPORTED_REF_COUNT` chặn >3 ảnh ref, lệnh + kết quả + hold + profile sống sót sau khi tắt và khởi động lại bridge trên cùng `runtime.sqlite`.
   - `COST-01..04`, `OPS-03`: 2 tiến trình Node con chạy song song đua đặt cọc `$1.00` cuối cùng trên hard-cap `$1.00` -> **chính xác 1 tiến trình thắng, 1 tiến trình bị chặn `BUDGET_EXCEEDED`**; giá chưa biết lưu `estimate_amount: null`; tiền `USD`/`VND` và `veo_credits`/`kling_credits` tách biệt hoàn toàn; refund `-0.4 USD` giữ nguyên lịch sử estimate; `approved_master_seconds = 0` trả `cost_per_approved_minute: null`.

---

## 3. Hạng mục chưa chạy & Giới hạn còn mở

- **Lớp C (Adapter thật trên Chrome + Google Flow sống, `RT-01/RT-08/RT-14` live):** `NOT_RUN` trong phiên này theo luật cấm gửi job trả phí live và chưa mở phiên Chrome Flow thực tế.
- **Bộ test hồi quy chuẩn hóa lâu dài `tests/film-core/`:** thuộc phạm vi Agent 4 (QA / Regression Suite); Agent 2 đã xác minh toàn bộ invariant bằng script tích hợp độc lập ngoài repo.
- **Lưu ý ranh giới sở hữu:** Không sửa bất kỳ tệp nào của Agent 1 (`Docs/Film/`, `TOOLS/film-core/contracts/`, `TOOLS/film-core/migrations/001_runtime.sql`, `scripts/verify.mjs`) hoặc Agent 3 (`postprod/`, `quality/`, `series/`, `doctor.mjs`, `PROJECTS/bruno-ep01-full-3min/`, `studio/`).

---

## 4. Bước tiếp theo đề xuất

1. Agent 4 viết và chạy bộ kiểm thử hồi quy chính thức `tests/film-core/runtime.test.cjs` + `tests/film-core/adapters/runtime-routing.test.cjs` + `cost-ledger` test phủ toàn bộ `RT-01..13`, `COST-01..04`, `OPS-01..03`.
2. Agent 13 (Independent Reviewer) đối chiếu diff toàn nhánh và chạy `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` trước khi hợp nhất.
3. Khi Chủ tịch Tony duyệt ngân sách pilot, chạy canary 1 profile (Lớp C) kiểm `RT-01`, `RT-08`, `RT-14` trên Chrome thực tế.

---

## 5. Phụ lục Khắc phục Vòng 2 (Wave 3 Remediation — Phản biện Agent 13)

- **Nguồn phản biện:** `PHAN-BIEN/PHAN_BIEN_V31_OFFLINE_VERIFIED.md` (`CRIT-03`, `MAJ-01`, `MAJ-03`, `MAJ-04`, `MIN-01`, `MIN-03`, `ADV-01`, `ADV-03`)
- **Trạng thái xác minh sau khắc phục:** `OFFLINE_VERIFIED` (chưa chạy live Chrome/Flow trả phí — `LIVE_NOT_RUN`)

### 5.1 Ma trận Đóng Finding Vòng 2

| Mã Finding | Hạng mục khắc phục chính | Tệp đã cập nhật | Bằng chứng kiểm chứng |
| --- | --- | --- | --- |
| **`CRIT-03` #1** | Tách `internalProjectId` (`default_project` làm FK DB) khỏi `providerProjectId` (`null` khi không truyền); `background.js` chỉ định tuyến tab Flow theo `providerProjectId` đã chuẩn hóa (`normalizeProviderProjectId`), tuyệt đối không mở `/project/default_project`. | `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js` | `verify_wave3_agent2.mjs` PASS (`batch.projectId === null`, `findOrOpenFlowTab('default_project')` tái dùng tab Flow hiện có, 0 tab `/project/default_project`). |
| **`CRIT-03` #2** | Lưu `batch.jobIds` và `requiredAssetsByShot` trên từng item trong hàng đợi `background.js`; nối vòng đời `processNext` gọi `/jobs/claim-lease` -> `/jobs/submit-grant` -> `/jobs/begin-submit` (trước khi bấm Generate) -> `/jobs/submit-result` kèm `X-Studio-Bridge-Token` (chỉ bỏ qua nhẹ khi offline hoặc không có `jobId`). | `TOOLS/ExtentionVideo/extension/background.js`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | `verify_wave3_agent2.mjs` VM probe xác nhận gọi đủ 4 endpoint `/jobs/*` đúng thứ tự kèm header `X-Studio-Bridge-Token`. |
| **`CRIT-03` #3** | Trong `submitScenesBatch`, đăng ký từng ảnh trong `referenceImages[i]` qua `assetService.registerAssetVersion` và truyền `required_assets` vào `jobService.createJob` để job có ảnh chưa pre-upload vào trạng thái `WAIT_ASSETS`. | `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | `verify_wave3_agent2.mjs` live bridge test xác nhận `job.status === 'WAIT_ASSETS'` và `required_assets.length === 1`. |
| **`CRIT-03` #4** | Đóng lỗ hổng bypass hold của `submit_job` trong `dispatchBridgeControl` (trả `429 ACCOUNT_HELD` đồng nhất trên cả HTTP `/command` và MCP `flow_bridge_control`); trong `background.js`, cài handler tường minh cho `health_ping`, `submit_job`, `reconcile_job` và fail-closed `cmdStatus = 'FAILED'`, `errorCode = 'UNSUPPORTED_COMMAND_ACTION'` cho mọi action lạ (cấm mặc định `SUCCEEDED`). | `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js` | `verify_wave3_agent2.mjs` PASS trên cả HTTP + MCP (`429 ACCOUNT_HELD`) và VM (`health_ping=SUCCEEDED`, action lạ=`FAILED / UNSUPPORTED_COMMAND_ACTION`). |
| **`CRIT-03` #5** | Đưa `/command-result`, `/heartbeat`, `/ack`, `/corpus`, `/state` vào `PROTECTED_BRIDGE_PATHS`; bổ sung `buildBridgeHeaders` trong `background.js` gắn `X-Studio-Bridge-Token` trên mọi lệnh gọi bridge; `reportAccountHoldToBridge` ghi hold cache fail-closed trước khi `POST /hold` và log lỗi tường minh khi thất bại. | `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js` | `verify_wave3_agent2.mjs` xác nhận `401` khi thiếu token trên đủ 5 endpoint mới, `200` khi có token, và `cachedAccountHolds` được lưu kể cả khi `/hold` trả `401`. |
| **`MAJ-01`** | Chuyển `PRAGMA synchronous = FULL;` trong `sqlite_engine.py`; chuẩn hóa `AccountHold` (`scope` enum + `status: 'PENDING_RECOVERY_CHECK'`), `CommandResult` (`recorded_at`, `profile_id`, `error_code` thuộc `RuntimeErrorCode` — bỏ `'COMMAND_TIMEOUT'`), `ProfileHeartbeat` (`worker_session_id`), và `SubmitGrant` (`grant_id`, `account_id`, `profile_id`, `provider_project_id`, `issued_at`, `expires_at`, `status: 'ISSUED'`) vượt 100% `validateV31Contract(...)`. | `TOOLS/film-core/runtime/sqlite_engine.py`, `account-policy.cjs`, `command-service.cjs`, `job-service.cjs` | `verify_wave3_agent2.mjs` xác nhận `integrityCheck().synchronous === 2` (`FULL`) và `validateV31Contract` = 0 lỗi cho `AccountHold` (active/expired/cleared), `CommandResult` (succeeded/timed_out), `ProfileHeartbeat`, `SubmitGrant`. |
| **`MAJ-03`** | Mặc định `strictV3 = true` cho `verifyPostprodReadyGate` & `flow-ctl.mjs postprod-check`; nâng cấp `probeVideoFile` kiểm bắt buộc audio stream (`MISSING_REQUIRED_AUDIO` -> `FAIL` exit `2`, trừ khi `audioPolicy: 'silent_intentional'`) + full-stream decode `ffmpeg -v error -xerror -i <file> -f null -` (`FULL_DECODE_FAILED` -> `FAIL` exit `2`, thiếu binary -> `BLOCKED` exit `4`); xuất chuẩn 4-state `verdict` (`PASS/FAIL/REVIEW/BLOCKED`) và `exit_code` (`0/2/3/4`). | `TOOLS/preprod-gate.cjs`, `TOOLS/flow-ctl.mjs` | `verify_wave3_agent2.mjs` dùng FFmpeg sinh MP4 thật xác nhận: clip thiếu audio -> `FAIL` exit `2` (cả hàm lẫn `flow-ctl.mjs`), `--audio-policy silent_intentional` -> `PASS` exit `0`, clip đủ audio + full decode -> `PASS` exit `0`; `H01` + `SEC06` + `PP-01..14` giữ 100% PASS. |
| **`MAJ-04` #1–#5 & `ADV-01`** | `#1`: loại `open_project`, `new_project`, `health_ping` khỏi điều kiện phải mở sẵn tab `reqProj`; `#2`/`ADV-01`: thay `includes(stem)` bằng `matchesUploadedOptionText` khớp ranh giới tên tệp (chặn `a.png` khớp `'đang'` và `pip.png` khớp `'pips_group.png'`); `#3`: theo dõi `clickedSubmit` trả `postSubmitUnknown: true` -> trạng thái `'unknown'` (không tự retry) + kiểm `checkAccountHold` trước fallback `fillPrompt`; `#4`: chặn giao command định danh `target_profile_id` cho poller `profile_id = null`; `#5`: sửa FIFO `if (!byProject[pid])` trong `getPendingBatchesFromDb`. | `TOOLS/ExtentionVideo/extension/background.js`, `TOOLS/film-core/runtime/command-service.cjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | `verify_wave3_agent2.mjs` PASS đủ 5/5 probe + `ADV-01`. |
| **`MIN-01`, `MIN-03`, `ADV-03`** | `MIN-01`: hỗ trợ đủ biến môi trường `FILM_CORE_PYTHON \| PYTHON_PATH \| PYTHON_BIN` và `FILM_RUNTIME_DB_PATH \| FILM_CORE_DB_PATH`; `MIN-03`: fail-closed `verifyShotAttachments` khi `exp.asset_id` có mà `att.asset_id` rỗng; `ADV-03`: cổng ephemeral khác `8765` mặc định lưu SQLite trong `os.tmpdir()/1studio-flow-bridge/` thay vì `.runtime_data/` trong repo; dựng lại MCPB parity `--check` PASS. | `TOOLS/film-core/runtime/db.cjs`, `asset-service.cjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `mcpb/server/flow-bridge.js`, `mcpb/manifest.json` | `verify_wave3_agent2.mjs` PASS; `build-mcpb.cjs --check` PASS (`build_id: mcpb-04678046f9be`, `errors: []`); `.runtime_data/` 0 file rác. |

### 5.2 Bảng SHA-256 & Kích thước Tệp Cập nhật (Wave 3)

| Tệp | Kích thước (bytes) | SHA-256 |
| --- | ---: | --- |
| `TOOLS/film-core/runtime/sqlite_engine.py` | 22,000 | `d84c03483d8d4b10934a4e7f6b3673551c3ed0e83c001af04100aff8f49e46df` |
| `TOOLS/film-core/runtime/db.cjs` | 24,635 | `0bf2c91518e07b1ff3ed18d35dad2e53879882ba4c786b3f9003ed5c793180e1` |
| `TOOLS/film-core/runtime/account-policy.cjs` | 19,126 | `e4a06fb2d44e7dfc4eaaf896e4c2b79f24a255737b1e43168b4effaba121c891` |
| `TOOLS/film-core/runtime/asset-service.cjs` | 19,556 | `56aee09fb01b31a5fe342049025a52fe0ed34a15ed0e401191eb8d746b074ce3` |
| `TOOLS/film-core/runtime/command-service.cjs` | 21,402 | `9c73a29b27445a3bd0e767dfdd5f0eec2abb1c49a2d618655ee6ecad80b0a2ca` |
| `TOOLS/film-core/runtime/job-service.cjs` | 41,956 | `729da26a107d76bce1354a25811ca4c2b9ddd99f91caeb424f9b7011dba382d9` |
| `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | 56,699 | `04678046f9be5f4c7d9ffec56f534c2183cd3395bbf0c62588164abe5aef3f97` |
| `TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` | 7,431 | `0431e6e8b8c11070778d9c5a155bc8c882026dbf843d028af0cdbd77aabea740` |
| `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` | 57,054 | `4f35c0304f4eb723f64ff5f236056248c6f590037f8d9de724e159b99fc440c5` |
| `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json` | 1,723 | `a944eee15e92fd0386bcd2ab59ea45f5dfe84fff70041e437a3b210bd9142628` |
| `TOOLS/ExtentionVideo/extension/background.js` | 127,748 | `0fa4dc0924c4ae103effd8ae211f28ed67b7bd7790049a5980606bd5d569dada` |
| `TOOLS/preprod-gate.cjs` | 33,958 | `c4a8cc06c14d6098309f4b54e3d0d56c130c325a83e5f0906eb327c7fdb9c11b` |
| `TOOLS/flow-ctl.mjs` | 16,550 | `c752f94dba02fda3f4fb85cf63ad6d52a8f0fddb4e1c8f93a7dc3af758626c66` |

### 5.3 Kết quả Thực thi Kiểm thử Sau Khắc phục (Wave 3)

1. `python -B -m py_compile` + `node --check` (10 tệp) + `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` + quét đường cứng `E:\1studio|E:\ProgramFile`: **PASS** (`ok: true`, `errors: []`, `build_id: mcpb-04678046f9be`, `0` đường cứng).
2. `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs`: **50/50 PASS, 0 FAIL** (`54.2s`).
3. `node --test tests/film-core/postprod_series_cost_ops.test.mjs`: **28/28 PASS, 0 FAIL** (`159.7s`).
4. Wave 3 Remediation Probe Suite (`verify_wave3_agent2.mjs` ngoài repo): **6/6 PASS, 0 FAIL** (`81.0s`).
5. `node --test tests/film-core/runtime.test.mjs`: **13/14 PASS, 1 FAIL** — **Xung đột liên-Agent cần Agent 4 đồng bộ 1 dòng:**
   - Tại `tests/film-core/runtime.test.mjs:607` (tệp thuộc quyền sở hữu độc quyền của Agent 4 — Agent 2 không được phép sửa), bài test `RT-03` đang assert `assert.equal(expiredHold.status, 'RECOVERY_CHECK_REQUIRED')` theo code Vòng 1.
   - Theo `MAJ-01` và schema chuẩn `TOOLS/film-core/contracts/runtime.schema.json:206`, enum `AccountHold.status` hợp lệ là `["ACTIVE", "PENDING_RECOVERY_CHECK", "CLEARED", "EXPIRED"]`; `account-policy.cjs` đã trả đúng `status: 'PENDING_RECOVERY_CHECK'` (kèm `recovery_check_required: true`, `db_status: 'PENDING_RECOVERY_CHECK'`) và vượt `validateV31Contract('AccountHold', expiredHold)` với 0 lỗi.
   - **Đề xuất điều phối:** Agent 4 cập nhật 1 dòng `tests/film-core/runtime.test.mjs:607` sang `'PENDING_RECOVERY_CHECK'` (và thêm assertion `validateV31Contract` cho `AccountHold`, `CommandResult`, `SubmitGrant`) để toàn bộ `runtime.test.mjs` đạt **14/14 PASS**.

---

## 6. Phụ lục Khắc phục Vòng 3 (Wave 5 Surgical Fix — `R2-CRIT-01`)

- **Finding đóng:** `R2-CRIT-01` (sai tên tham số `local_path` vs `filePath` trong `flow-bridge.js` khi gọi `assetService.registerAssetVersion` và nhánh `if (reg && reg.ok && reg.asset)` thiếu `else` fail-closed).
- **Khắc phục đã áp dụng:**
  1. `TOOLS/film-core/runtime/asset-service.cjs`: chấp nhận phòng thủ `filePath = filePath || local_path || null` (giữ `filePath` là tham số chuẩn chính) và tính SHA-256 + byte size thực trên đĩa.
  2. `TOOLS/ExtentionVideo/bridge/flow-bridge.js`: truyền đủ tham số chuẩn (`asset_id`, `project_id`, `purpose: 'reference'`, `filePath: refPath`, `relativePath`, `filename`, `media_type`) vào `assetService.registerAssetVersion(...)` **trước** khi chèn batch; **fail-closed** ném `BridgeAppError(400, ...)` nếu đăng ký asset thất bại (tuyệt đối không âm thầm rơi về `required_assets = []`); đồng thời trả `requiredAssetsByShot` ở cả cấp gốc và `batch.requiredAssetsByShot` (kể cả nhánh idempotent).
  3. Dựng lại gói MCPB bằng `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` và xác nhận `--check` đạt `ok: true`, `errors: []`, `build_id: mcpb-01a0df3e9d22`.

### 6.1 SHA-256 & Kích thước Tệp Cập nhật (Wave 5)

| Tệp | Kích thước (bytes) | SHA-256 |
| --- | ---: | --- |
| `TOOLS/film-core/runtime/asset-service.cjs` | 19,659 | `8b1386238c8cff937c723c975e9b3365758502376c793b40985b5a9ab2828d9f` |
| `TOOLS/ExtentionVideo/bridge/flow-bridge.js` | 58,040 | `01a0df3e9d2214d96e13c5865f8384102083161b3736bb15a71b764c8c58d84c` |
| `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` | 58,395 | `4588a6cd21f084f02e27d469c2413345feac98f4dd6ba605e1d0726b5f441a02` |
| `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json` | 1,723 | `995046fe4502d54b7c7c0434af6d7fe4a1c2425f913872dd706d1051ae937ff9` |

### 6.2 Bằng chứng Kiểm chứng (Wave 5 — `OFFLINE_VERIFIED`)

1. `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check`: **PASS** (`ok: true`, `build_id: mcpb-01a0df3e9d22`, `errors: []`).
2. Live probe `verify_r2_crit01.mjs` trên cả **canonical `flow-bridge.js`** và **packaged `mcpb/server/flow-bridge.js`** với tệp PNG thật:
   - `AssetService.registerAssetVersion` chấp nhận cả `filePath` lẫn `local_path` với đúng `sha256` và `media_type: 'image/png'`.
   - `POST /push` kèm `referenceImages: [[absRef]]` trả `HTTP 200`, `requiredAssetsByShot[0].length === 1` khớp đúng `sha256`, `GET /jobs/:id` xác nhận `job.status === 'WAIT_ASSETS'` và `job.required_assets.length === 1`.
   - `POST /push` kèm ảnh không tồn tại trả `HTTP 400` fail-closed.
3. Toàn bộ bộ kiểm thử chính thức:
   - `node --test tests/film-core/runtime.test.mjs TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs` -> **68/68 PASS, 0 FAIL** (`exit 0`, `278.2s`, bao gồm `RT-01..14`, `REDTEAM-RT-01..04`, `T01..25`, `K01..06`, `H01..03`, `RT01..07`, `SEC01..07`).


