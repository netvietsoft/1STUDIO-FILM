# BIÊN BẢN KÝ DUYỆT AGENT 1 — KIẾN TRÚC & HỢP ĐỒNG V3.1 (`Tasks U01, U02 & U20 Baseline`)

- **Người thực hiện:** Agent 1 (`V3.1 Architect & Contract Owner`)
- **Task IDs:** `U01` (FILM Profile & Baseline), `U02` (Unified V3.1 Contracts & Authoritative SQLite Migration), `U20` (Knowledge & Runbook Baseline)
- **Nhánh làm việc:** `feat/sop-v3-filmos-runtime` · **Baseline đối chiếu:** `3c82add` → **HEAD:** `67e1ce7`
- **Ngày lập báo cáo:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Chi phí thực tế đã phát sinh:** **`$0` / `0 credits`** (100% thiết kế kiến trúc, JSON Schema Draft-07, SQLite DDL, script verify và kiểm thử offline)
- **Mức trạng thái triển khai (`implementation_status`):** **`OFFLINE_VERIFIED`** *(cho U01 `verify --profile film` & U02 contracts/migration; KHÔNG tự công bố `LIVE_VERIFIED` hay `PILOT_ACCEPTED`)*

---

## 1. Danh Mục 15 Hiện Vật Đã Bàn Giao & Checksum SHA-256 Đã Xác Minh

> **Xác minh kỷ luật ghi file:** `0` sửa đổi vào `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `TOOLS/FilmOS/` hay tệp thuộc Agent 2 / Agent 3; `0` gói npm bên ngoài; `0` đường dẫn máy cục bộ cứng (`HARDCODED_PATH_SCAN_CLEAN`).

| # | Đường dẫn hiện vật (Relative Link) | Bytes | SHA-256 (Đã đo trực tiếp trên đĩa) | Vai trò |
| :-: | :--- | ---: | :--- | :--- |
| **1** | [TOOLS/film-core/contracts/runtime.schema.json](../TOOLS/film-core/contracts/runtime.schema.json) | `11.210` | `42a2c4247a321dec4418a5e0adac7f2d7e18276a310798cf148ff51078a0cd29` | Draft-07 schemas: `JobSubmitRequest`, `CommandRequest`, `CommandResult`, `AccountHold`, `ProfileHeartbeat`, `AssetUpload`, `SubmitGrant`, 14 `RuntimeErrorCode` |
| **2** | [TOOLS/film-core/contracts/qa-result.v1.schema.json](../TOOLS/film-core/contracts/qa-result.v1.schema.json) | `5.026` | `078a6ba37bf273daf227133f5f7990b3a3d8086c703be5e9305b0be6a15a003d` | Draft-07 schema QA check v1 (`execution_status`, 4-state `verdict`, `applicability` + reason, chống placeholder SHA-256/ID) |
| **3** | [TOOLS/film-core/contracts/release-manifest.v1.schema.json](../TOOLS/film-core/contracts/release-manifest.v1.schema.json) | `4.623` | `d632b8e49a8a0f34bc888fa2ef98226564473d367c5ce83037d3a590130fcf3b` | Draft-07 schema immutable release manifest (tương thích V3.0 `ReleaseManifest`) |
| **4** | [TOOLS/film-core/contracts/episode-v1.schema.json](../TOOLS/film-core/contracts/episode-v1.schema.json) | `7.773` | `e65b303ac3b6a4d8118c81bf8de0689a7ddd275593729dd70083db24d0e73707` | Draft-07 schema episode manifest đa cấu hình (rational FPS, integer frames, `expected_count_by_segment`, `audio_policy`) |
| **5** | [TOOLS/film-core/contracts/take-v1.schema.json](../TOOLS/film-core/contracts/take-v1.schema.json) | `3.746` | `897432b2c65b9e5da9683c642d8b528e8ff28b6f11deaec298d18af07a8b06fb` | Draft-07 schema take v1 (tách `technical_verdict`, `semantic_verdict`, `approval_status` gồm `IMPORTED_UNVERIFIED`) |
| **6** | [TOOLS/film-core/contracts/edl-v1.schema.json](../TOOLS/film-core/contracts/edl-v1.schema.json) | `4.862` | `acd0855f7d7bb4f5cbb4150c655966767aac54405a4e4c84bd403ca2938911b2` | Draft-07 schema frame-accurate EDL (rational FPS, half-open `[in,out)`, transitions + handles + `baked`, `audio_buses`) |
| **7** | [TOOLS/film-core/contracts/artifact-v1.schema.json](../TOOLS/film-core/contracts/artifact-v1.schema.json) | `2.332` | `9492e4dfde6d9b23fe93eb8d585fbe1bed806f151f533765c5a1804c38851258` | Draft-07 schema artifact off-Git (SHA-256, `logical_uri`, `relative_path`, cấm đường dẫn cứng & signed URL) |
| **8** | [TOOLS/film-core/contracts/world-state-v1.schema.json](../TOOLS/film-core/contracts/world-state-v1.schema.json) | `3.876` | `981c2bef7011fccb365cbfa8774fe16088616cb0765152f1db0d2767119148af` | Draft-07 schema World State có version (`optimistic_revision`, tách `declared_state` / `observed_candidates` / `approved_state`) |
| **9** | [TOOLS/film-core/contracts/index.mjs](../TOOLS/film-core/contracts/index.mjs) | `28.001` | `d16831fc58ab0c6a3e0245b6bf7a1186f5e4190ac548c082ac02af7f5c5498bb` | Pure Node 20 ESM helper: `VERDICTS`, `EXIT_CODES`, `IMPLEMENTATION_STATUSES`, `RUNTIME_ERROR_CODES`, `canonicalizeJson`, `computeCanonicalSha256`, `aggregateVerdicts`, `validateV31Contract`, `exitCodeForVerdict` |
| **10** | [TOOLS/film-core/migrations/001_runtime.sql](../TOOLS/film-core/migrations/001_runtime.sql) | `17.033` | `fdbddaa0b689766e0f89ac821ea352caba7c3a96f731da31810adef8f5e6fb34` | Authoritative SQLite DDL: WAL + `PRAGMA foreign_keys = ON`, đủ 22 bảng, CHECK constraints, indexes, idempotent `schema_migrations` |
| **11** | [scripts/verify.mjs](../scripts/verify.mjs) | `25.901` | `5d899a4ae948360b1987fa550381e29df9630bd7f0f5babba632e69c2c4d4f93` | Bổ sung `--profile film` (`OPS-04`, 12/12 PASS không yêu cầu ADB/`ao`), giữ nguyên 100% hành vi mặc định |
| **12** | [Docs/Film/ADR-002-v31-film-core-and-sqlite.md](../Docs/Film/ADR-002-v31-film-core-and-sqlite.md) | `18.412` | `b6eca894b084cbb7eb5d34c9d46b2fbb019fcb4519b8a6a07a301fbd8911238b` | ADR kiến trúc `TOOLS/film-core/`, chiến lược driver SQLite (Node 20 + Python 3.13 `sqlite3 3.50.4` WAL/`conn.backup()`), `U01`, và bảng đối chiếu `F01–F15` (`3c82add` → `67e1ce7`) |
| **13** | [Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md](../Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md) | `17.663` | `ffd3ecc483cd0f4a757bccf91d53d638b03d91a66c8fbf0354f39de12caa23a1` | Bảng theo dõi `U01–U20`, runbook migration & rollback `M0–M6`, kế hoạch pilot 3 tập (`EP01/EP02/EP03`) & công thức BO dashboard |
| **14** | [Docs/Film/FILM_PROFILE_OPERATIONS.md](../Docs/Film/FILM_PROFILE_OPERATIONS.md) | `9.705` | `55de8f3999043b0da90322bcf7168fb07d71b4d122fb6ada196c8e00b4786b32` | Hướng dẫn vận hành phân biệt `[EXISTING]` vs `[NEW]`, mã thoát `0/2/3/4/1`, biến môi trường, và tính di động OS (Windows primary; macOS/Linux `NOT_TESTED`) |
| **15** | `AGENT-BAO-CAO/Agent_1-ARCHITECT_V31_bao-cao.md` | *(tệp này)* | *(tính sau khi lưu)* | Biên bản ký duyệt Agent 1 cho đợt V3.1 Baseline |

---

## 2. Kết Quả Kiểm Thử Thực Tế Đã Chạy (`OFFLINE_VERIFIED`)

| # | Kiểm thử đã chạy | Kết quả | Chi tiết bằng chứng |
| :-: | :--- | :---: | :--- |
| **1** | `node --check TOOLS/film-core/contracts/index.mjs` & `node --check scripts/verify.mjs` | **PASS** | Exit `0`, không lỗi cú pháp ESM trên Node `v20.20.2`. |
| **2** | V3.1 Contract & Aggregator Self-Test (`validateV31Contract`, `aggregateVerdicts`, `computeCanonicalSha256`, `exitCodeForVerdict`) | **PASS** | `14/14` hợp đồng hợp lệ PASS; `4/4` test âm (placeholder `<computed-sha256>`/`<frame-id>`, `TODO`, signed URL, release chưa `APPROVED`) bị từ chối; `8/8` luật tổng hợp (`FAIL > BLOCKED > REVIEW > PASS`, thiếu check bắt buộc -> `BLOCKED`, `PENDING` -> `BLOCKED`, N/A không đủ lý do/policy -> `BLOCKED`, `STALE` là freshness metadata -> `BLOCKED`); SHA-256 canonical khớp từng bit với `TOOLS/FilmOS/runtime/contracts/validator.mjs`. |
| **3** | SQLite Migration Test (`TOOLS/film-core/migrations/001_runtime.sql` trên Python `3.13.17` / SQLite `3.50.4`) | **PASS** | Nạp lặp 2 lần (idempotent), `journal_mode=wal`, `foreign_keys=1`, `integrity_check=ok`, đủ `22/22` bảng, `schema_migrations=[(1,'001_runtime')]`, bắt đúng `FK_VIOLATION` / `STALE_VERDICT_REJECTED` / `IDEMPOTENCY_CONFLICT`, kiểm chứng `conn.backup()` online restore toàn vẹn. |
| **4** | `node scripts/verify.mjs --profile film` (`OPS-04`) | **PASS** | **`12/12` checks PASS, `0` failures** (Node `v20.20.2`, FFmpeg/FFprobe `N-129410`, Python `3.13.17` + SQLite `3.50.4` 22 bảng, V3.0 30 `$defs`, V3.1 8 schemas + helper, 3 runtime/bridge files, local storage writable, KB valid, Skill mirrors `IN_SYNC`, Project Memory valid, Repo Security Scan `0 CRITICAL` trên 397 file text; bỏ qua đúng `ao`/`adb`/`android_sdk`). |
| **5** | Quét đường dẫn cứng & kỷ luật không sửa file cấm | **PASS** | `0` đường dẫn máy cục bộ cứng; `git status` xác nhận `0` chỉnh sửa vào `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `TOOLS/FilmOS/`. |

---

## 3. Kiểm Thử Chưa Chạy & Giới Hạn Còn Mở

- **Chưa chạy (`NOT_RUN` / `SPEC_ONLY`):** Toàn bộ bài kiểm thử tích hợp runtime (`RT-01..14`, Agent 2), bài kiểm thử QA/Media/EDL/Series (`QA-01..16`, `PP-01..14`, `SERIES-01..06`, Agent 3), và pilot thực 3 tập (`U19`, cần ngân sách & Human Pin).
- **OS Portability:** Windows đã `OFFLINE_VERIFIED`; macOS và Linux đang ở trạng thái **`NOT_TESTED`** (chưa được công bố `SUPPORTED`).
- **Tóm tắt kiểm toán `F01–F15` tại `67e1ce7`:** `0` mục `FIXED_VERIFIED` hoàn toàn trên đường chạy thật; **`8` mục `STILL_PRESENT`** (`F01, F02, F05, F07, F08, F10, F12, F14`); **`7` mục `CHANGED_NEEDS_REVIEW`** (`F03, F04, F06, F09, F11, F13, F15` — đã có nền tảng/vá một phần ở `65788f6`/`67e1ce7`/đợt `U01–U02`, cần Agent 2 & Agent 3 hoàn thiện tích hợp).
- **Root governance files (`F15`):** Cập nhật `AGENTS.md`, `README.md`, `Docs/rules.md`, `.ai/project.yaml`, `.ai/state.json` tiếp tục chờ chữ ký Human Pin của Chủ tịch Tony theo `ADR-001` & `ADR-002`.

---

## 4. Gói Bàn Giao Sang Wave 2 (Agents 2, 3 & 13)

1. **Agent 2 (Runtime & Finance Engineer — `U04..U08`, `U15`):** Dùng ngay `TOOLS/film-core/migrations/001_runtime.sql` và `TOOLS/film-core/contracts/index.mjs` (`validateV31Contract`, `RUNTIME_ERROR_CODES`, `computeCanonicalSha256`) làm hợp đồng duy nhất cho `TOOLS/film-core/runtime/` (`db`, `job-service`, `command-service`, `asset-service`, `account-policy`, `reconcile`), `TOOLS/film-core/finance/cost-ledger`, `background.js`, `flow-bridge.js`, và build script `mcpb`.
2. **Agent 3 (Media, QA & Series Engineer — `U03`, `U09..U14`):** Dùng ngay `qa-result.v1`, `release-manifest.v1`, `episode-v1`, `take-v1`, `edl-v1`, `artifact-v1`, `world-state-v1`, `aggregateVerdicts()` và `exitCodeForVerdict()` cho `TOOLS/film-core/quality/`, `postprod/`, `series/`, và fixture hồi quy `SHOT_005`.
3. **Agent 13 (Independent Adversary Auditor):** Thẩm định `U01`, `U02`, `U20` baseline qua `node scripts/verify.mjs --profile film`, kiểm chứng `0` file cấm bị sửa và đối chiếu phân loại `F01–F15` trong `ADR-002`.

---

## 5. PHỤ LỤC KHẮC PHỤC ROUND 2 (`Wave 3 Remediation — MAJ-01 & MIN-01`)

- **Cơ sở khắc phục:** Phản biện Round 1 của Agent 13 ([PHAN_BIEN_V31_OFFLINE_VERIFIED.md](../PHAN-BIEN/PHAN_BIEN_V31_OFFLINE_VERIFIED.md))
- **Phạm vi sửa tuyệt đối (`files_allowed`):** Chỉ chỉnh sửa 7 tệp độc quyền của Agent 1 (`0` chỉnh sửa tệp của Agent 2, Agent 3, `tests/`, `scripts/verify.mjs`, `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `TOOLS/FilmOS/`).
- **Chi phí thực tế Round 2:** **`$0` / `0 credits`**.

### 5.1. Tóm Tắt Các Khắc Phục Đã Đóng

1. **`MAJ-01` — Đưa toàn bộ cột & index bổ sung vào `TOOLS/film-core/migrations/001_runtime.sql`:**
   - Đã đưa **đủ 40 cột bổ sung** (toàn bộ `ENSURE_COLUMNS` của `db.cjs` + các cột mà `account-policy.cjs`, `cost-ledger.mjs`, `job-service.cjs`, `command-service.cjs`, `asset-service.cjs`, `flow-bridge.js` đọc/ghi — gồm `accounts.last_submit_at`, `accounts.metadata_json`, `profiles.{label,extension_version,flow_tabs_json}`, `batches.{episode_id,mode,aspect_ratio,label_prefix,delay_seconds,auto_start,total_jobs,payload_json,acked_at,acked_by_profile_id}`, `generation_jobs.{supersedes_take_id,provider,mode,required_assets_json,worker_session_id,attempt_count,max_attempts,evidence_ref,output_sha256}`, `assets.{filename,metadata_json}`, `asset_uploads.{error_message,verified_at}`, `commands.{acked_at,acked_by_profile_id,broadcast_until}`, `account_holds.{retry_after_sec,actor,updated_at}`, `budget_policies.{allocation_method,policy_version}`, `cost_events.{event_kind,unknown_exposure_amount,effective_at,updated_at}`) và **2 index** (`idx_cost_events_parent`, `idx_cost_events_scope_curr`) vào bản địa `001_runtime.sql` cùng `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`.
   - Kiểm chứng DB SQLite mới tinh khởi tạo **CHỈ từ `001_runtime.sql`** (không dùng `ENSURE_COLUMNS` fallback) trên Python `3.13.17` / SQLite `3.50.4`: `22/22` bảng, `40/40` cột bản địa, `2/2` index, `journal_mode=wal`, `synchronous=FULL (2)`, `foreign_keys=1`, `foreign_key_check=0 violations`, `integrity_check=ok`, chặn đúng `BAD_EVENT_KIND`/`BAD_HOLD_STATUS`/`FK_VIOLATION`, và `conn.backup()` restore toàn vẹn (`FRESH_001_RUNTIME_SQL_VERIFIED`).
2. **`MAJ-01` — Đồng bộ `RuntimeErrorCode`, `CommandResult`, `AccountHold`, `SubmitGrant` (`runtime.schema.json` & `contracts/index.mjs`):**
   - Bổ sung 8 mã lỗi vận hành mở rộng (`COMMAND_TIMEOUT`, `UNSUPPORTED_COMMAND_ACTION`, `BUDGET_EXCEEDED`, `ILLEGAL_STATE_TRANSITION`, `COOLDOWN_NOT_EXPIRED`, `RECONCILE_REQUIRED_BEFORE_RELEASE`, `GRANT_EXPIRED`, `UNSUPPORTED_REF_COUNT`) vào `runtime.schema.json` (`$defs.RuntimeErrorCode`, tổng 22 mã) và xuất `EXTENDED_RUNTIME_ERROR_CODES` (8 mã) + `ALL_RUNTIME_ERROR_CODES` (22 mã) trong `TOOLS/film-core/contracts/index.mjs` (giữ nguyên `RUNTIME_ERROR_CODES` = 14 mã gốc Spec §3.11 để tương thích 100% với `scripts/verify.mjs --profile film`).
   - Đồng bộ rõ `CommandRequest.action` (thêm `start|stop|retry_errors|clear|reload_tab|reload`), `CommandResult` (chấp nhận `error_code: "COMMAND_TIMEOUT"` + metadata từ `getCommand`), `AccountHold` (giữ enum chuẩn `PENDING_RECOVERY_CHECK` và từ chối `RECOVERY_CHECK_REQUIRED`), `SubmitGrant` (`provider_project_id: string|null` cùng alias tùy chọn).
3. **`MIN-01` & `MIN-02` — Đồng bộ biến môi trường + alias, trạng thái `U01–U19`, và cập nhật byte/SHA-256:**
   - Thống nhất bảng biến môi trường chuẩn kèm alias trên cả `Docs/Film/FILM_PROFILE_OPERATIONS.md` và `Docs/Film/ADR-002-v31-film-core-and-sqlite.md`: `PYTHON_PATH` (`PYTHON_BIN`, `FILM_CORE_PYTHON`), `FILM_RUNTIME_DB_PATH` (`FILM_CORE_DB_PATH`), `FILM_STORAGE_DIR` (`FILM_TEMP_DIR`), `FLOW_BRIDGE_PORT` (mặc định `8765`).
   - Đồng bộ nhất quán trạng thái `U01–U18` (`IMPLEMENTED` / `OFFLINE_VERIFIED`) trên cả 3 tài liệu `Docs/Film/*.md`, đồng thời giữ trung thực tuyệt đối **`U19`: `SPEC_ONLY` / `NOT_RUN`**, **`macos_support: NOT_TESTED`**, và **`nle_import_status: XML_GENERATED_UNVERIFIED`**.

### 5.2. Kích Thước & SHA-256 Cập Nhật Sau Round 2 Remediation

| Đường dẫn tệp đã cập nhật | Bytes | SHA-256 (Đã đo trực tiếp trên đĩa) |
| :--- | ---: | :--- |
| [TOOLS/film-core/migrations/001_runtime.sql](../TOOLS/film-core/migrations/001_runtime.sql) | `18.756` | `2ab10d2c56c082267d3a751a0050a8cca8d74a3f6deee1919b9e800ec0005780` |
| [TOOLS/film-core/contracts/runtime.schema.json](../TOOLS/film-core/contracts/runtime.schema.json) | `12.909` | `16d6236e76ce980c3b3f6718412f463ac54bf41647f814e06326ea95e9cdfe2d` |
| [TOOLS/film-core/contracts/index.mjs](../TOOLS/film-core/contracts/index.mjs) | `28.649` | `7798a6f2671199c06e80fc2daeab9657b0ebb572f502776ae23d680252650afa` |
| [Docs/Film/ADR-002-v31-film-core-and-sqlite.md](../Docs/Film/ADR-002-v31-film-core-and-sqlite.md) | `19.772` | `2cd8d237269a87697a3af27a555c1da946d4c19fee8708ac48b6605d1294b0d4` |
| [Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md](../Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md) | `18.955` | `b169cdddf32ce35f7a2dcf812ef401b83a7ac9e6188951ad3b2125309eeda217` |
| [Docs/Film/FILM_PROFILE_OPERATIONS.md](../Docs/Film/FILM_PROFILE_OPERATIONS.md) | `11.946` | `010601d0440f683ba80bd4aa0539b3a0e64697ca37e1ff74215ae6dab3b3f3ea` |

### 5.3. Bằng Chứng Kiểm Chứng Round 2

- **Fresh `001_runtime.sql` SQLite Test (Python `3.13.17` / SQLite `3.50.4`, 0 `ENSURE_COLUMNS`):** `FRESH_001_RUNTIME_SQL_VERIFIED` (`tables_count: 22`, `native_columns_verified: 40`, `native_indexes_verified: 2`, `journal_mode: wal`, `synchronous: FULL (2)`, `foreign_keys: 1`, `foreign_key_check_violations: 0`, `integrity_check: ok`, `online_backup_restore_ok: true`).
- **Round 2 Contracts Self-Test & `node --check`:** `ROUND2_CONTRACTS_SELFTEST_PASS` (`14` core + `8` extended = `22` error codes, `CommandResult`/`AccountHold`/`SubmitGrant`/`CommandRequest` PASS; non-canonical `RECOVERY_CHECK_REQUIRED` rejected).
- **`node scripts/verify.mjs --profile film`:** **`PASS` (`12/12` passed, `0` failures, exit `0`)**.
- **Hardcoded Path Scan:** `0` matches across all updated files.

---

*Ký xác nhận: **Agent 1 — V3.1 Architect & Contract Owner (`1STUDIO-FILM`)** · Nhánh `feat/sop-v3-filmos-runtime` · Round 2 Remediation · Chi phí `$0`.*
