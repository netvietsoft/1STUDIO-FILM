# BÁO CÁO NGHIỆM THU — AGENT 4 (V3.1.1 INDEPENDENT QA, REGRESSION LOCK & CLEAN-CHECKOUT PROOF)

- **Agent phụ trách:** Agent 4 — V3.1.1 Independent QA, Regression Lock & Clean-Checkout Proof Engineer
- **Nhánh Git:** `feat/v31-hardening-integration-f01-f14` (base commit: `7b54ab878b270b5a1ba5bc2799340acf2cd3a999`)
- **Ngày hoàn thành:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Tài liệu kiểm định đối chiếu:** `1STUDIO_FILM_KIEM_TRA_V3_1_7b54ab8_2026-12-06.txt` (Mục 3, Mục 5 `F01–F14`, Mục 6) & biên bản bàn giao của Agent 1, Agent 2, Agent 3.
- **Môi trường kiểm chứng:** Windows host, Node.js `v20.20.2`, Python `3.13.17`, SQLite `3.50.4`, FFmpeg/FFprobe `N-129410-g7deb6639f9-20261130`.
- **Phạm vi công bố (Scope Lock trung thực):** **`OFFLINE_VERIFIED`** — **0** thay đổi mã nguồn production, **0** gói npm ngoài, **0** đường dẫn ổ đĩa cứng (`E:\`) mới, **0** lần gọi Google Flow trả phí (`$0`), **0** tệp `.sqlite` hoặc tạm thời bị để lại trong repo sau khi chạy toàn bộ test suite. (`macos_support: NOT_TESTED`, `nle_import_status: XML_GENERATED_UNVERIFIED`, `U19` live pilot & `SHOT_005` paid retake = `NOT_RUN`).

---

## 1. Bảng Tệp Bàn Giao (`files_allowed` Độc Quyền) & SHA-256

Tuân thủ 100% quyền ghi độc quyền (**0** chỉnh sửa production code):

| # | Tệp (đường dẫn tương đối từ gốc repo) | Thao tác | Kích thước (bytes) | SHA-256 | Hardcoded `E:\` mới |
| :-: | :--- | :---: | ---: | :--- | :-: |
| 1 | `tests/film-core/runtime.test.mjs` | Modified | `114603` | `995757f74eb0824fcba376c57a644d3f2b5f0c07028de9e373bc46629626d7cd` | `0` |
| 2 | `tests/film-core/quality.test.mjs` | Modified | `80886` | `7ef58a831a16d62ea08cbe649f44bd6a3c42b8afbd494d1227e7fb7fdc0a69e0` | `0` |
| 3 | `tests/film-core/postprod_series_cost_ops.test.mjs` | Modified | `103432` | `61f4c7c0f6a47ac5e05a70b308f067987f576c634a55730926f9fc27a4153056` | `0` |
| 4 | `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` | Modified | `108696` | `e743dff7cacb68487667a9da3ac3a30da346bd9869f0ce5cf163c0b2b5cb96ee` | `0` |
| 5 | `AGENT-BAO-CAO/Agent_4-V311_QA_bao-cao.md` | Created | *(tệp này)* | *(báo cáo nghiệm thu)* | `0` |

---

## 2. Kết Quả Kiểm Chứng Toàn Diện (Workspace vs. 100% Clean Git Checkout)

### 2.1. Tổng Hợp Số Liệu Test (KHÔNG nới lỏng bất kỳ assertion bảo mật nào)

| Môi trường kiểm chứng | Biến môi trường CI | Số bộ (Suites) | Tổng số Test | PASS | FAIL | SKIP | Thời lượng | Trạng thái Repo sau chạy |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | ---: | :--- |
| **Author Workspace** (`E:\1studio`, đủ media cục bộ) | `FLOW_ENFORCE_MONEY_GATE=1` | `17` | **`135`** | **`135`** | **`0`** | **`0`** | `90.13s` | **0** file `.sqlite` mới tạo bởi test |
| **Author Workspace** (`RT-02`, `RT-11`, `RT-12`) | Default env (`FLOW_ENFORCE_MONEY_GATE` unset) | `3` | `3` targeted | **`3`** | **`0`** | **`0`** | `13.0s` | Tương thích 2 chiều 100% |
| **100% Clean Git Checkout** (`os.tmpdir()`, chỉ 494 file tracked + V3.1.1, **0** `.mp4`, **0** `corpus.jsonl`, **0** `RESOURES/`, **0** `Tailieunangcap/`, **0** `.sqlite*`) | `FLOW_ENFORCE_MONEY_GATE=1`, `CI_OFFLINE_ONLY=1` | `17` | **`135`** | **`135`** | **`0`** | **`0`** | `77.95s` | `post_sqlite_files: []`, `git status`: `""` (sạch 100%) |

> **Phân bổ 135 tests (17 suites):**
> - `tests/film-core/runtime.test.mjs`: **25/25 PASS** (`RT-01..14`, `REDTEAM-RT-01..05`, `V311-F04..F09`)
> - `tests/film-core/quality.test.mjs`: **23/23 PASS** (`QA-01..16`, `REDTEAM-QA-01..04`, `V311-F01..F03`)
> - `tests/film-core/postprod_series_cost_ops.test.mjs`: **37/37 PASS** (`PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04`, `REDTEAM-PP-01..04`, `V311-F10..F14`)
> - `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`: **43/43 PASS** (`T01..T25`, `K01..K06`, `H01..H03`, `RT01..RT07` + 2 suite helpers = 43 tests)
> - `TOOLS/FilmOS/tests/security_hardening.test.mjs`: **7/7 PASS** (`SEC01..SEC07`)

### 2.2. Kết Quả Toàn Bộ 9 Cổng CI (Author Workspace & 100% Clean Git Checkout)

| # | Lệnh Cổng CI | Author Workspace Exit | Clean Git Checkout Exit | Kết quả đo trực tiếp (Clean Checkout) |
| :-: | :--- | :-: | :-: | :--- |
| 1 | `node scripts/verify.mjs --profile film` | `0` | **`0`** | `overall_status: "PASS"`, `12/12 passed`, `0 failed` |
| 2 | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | `0` | **`0`** | `ok: true`, `errors: []`, canonical SHA-256 khớp 100% |
| 3 | `node TOOLS/film-knowledge/sync-skills.mjs --check` | `0` | **`0`** | `status=IN_SYNC canonical=19 checks=29 drifted=0 missing=0` |
| 4 | `node TOOLS/film-knowledge/validate-kb.mjs` | `0` | **`0`** | `ok=true errors=0 warnings=0` |
| 5 | `node scripts/validate-project-memory.mjs` | `0` | **`0`** | `verdict: "PASS"` |
| 6 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | **`0`** | `ok: true`, `critical_count: 0`, `resoures_dir_gitignored: true` |
| 7 | `node TOOLS/film-core/cli.mjs doctor --dry-run --no-probe-encoders` | `0` | **`0`** | `verdict: "PASS"`, `mutations_performed: 0` |
| 8 | `node scripts/audit-local-media.mjs` | `0` (`POPULATED_LOCAL_DISK`) | **`0`** (`CLEAN_GIT_CHECKOUT`) | Clean checkout: `ok: true`, `verdict: "PASS"`, `26/26 JPEG valid`, 2 project fail-closed `BLOCKED` |
| 9 | `node scripts/audit-local-media.mjs --require-local-media` | `0` | **`4`** (`BLOCKED`) | Clean checkout trả đúng exit `4` (`BLOCKED`) khi thiếu media cục bộ |

---

## 3. Khắc Phục 7 Lỗi Clean-Checkout & Tương Thích CI (Phần A — ZERO Weakening)

| Hạng mục | Tệp cập nhật | Nguyên nhân gốc (Báo cáo `7b54ab8` Mục 3 & Advisory Agent 1/3) | Cập nhật đã kiểm chứng |
| :--- | :--- | :--- | :--- |
| **`QA-05` & `REDTEAM-QA-02`** | `tests/film-core/quality.test.mjs`, `tests/film-core/postprod_series_cost_ops.test.mjs` | Clip synthetic thiếu bitstream BT.709 signaling trên Linux FFmpeg 7.1.5 (`colour_primaries=2`, `transfer=2`). | Thêm đồng thời `-vf setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709`, `-colorspace/-color_primaries/-color_trc bt709`, và `-x264-params colorprim=bt709:transfer=bt709:colormatrix=bt709` trên mọi helper FFmpeg. |
| **`QA-01`, `QA-09`, `QA-15`, `QA-16`** | `tests/film-core/quality.test.mjs` | 4 positive-control cũ dựa vào shortcut `F02`/`F03` vừa bị khóa chặt bởi Agent 3. | Cung cấp đầy đủ provenance từng check (`episode_id`, `policy_hash`, `subject_hash`, `run_id`, `detector_version`), `approval_event_id` riêng từng take, file master thật trên `os.tmpdir()` khớp `sha256`, và trên `QA-09` tách rõ negative self-asserted (`REVIEW`) với positive verified `trustedAuthContext` + file audio thật (`PASS`). |
| **`RT-02`, `RT-11`, `RT-12`** | `tests/film-core/runtime.test.mjs` | `.github/workflows/film-core-ci.yml` bật `FLOW_ENFORCE_MONEY_GATE='1'` làm 3 ca `/push` video thiếu `approvalId`/`reservationId`. | Bổ sung `approvalId` + `reservationId` vào payload `/push` và MCP `send_scenes_to_flow` ở `RT-02`, `RT-11`, `RT-12`; đã kiểm PASS 100% ở cả default env lẫn `FLOW_ENFORCE_MONEY_GATE='1'`. |
| **`PP-04`** | `tests/film-core/postprod_series_cost_ops.test.mjs` | Kỳ vọng cứng 25 clip MP4 untracked trên đĩa tác giả (`exit 3`). | Kiểm chứng CẢ HAI: (a) synthetic temp-dir `--dry-run` (chứng minh `REVIEW` exit `3` khi có đủ clip & 0 approval, `BLOCKED` exit `4` khi thiếu clip), VÀ (b) kiểm động `PROJECTS/bruno-ep01-full-3min/` (`REVIEW` exit `3` khi đủ 25 clip trên máy tác giả; fail-closed `BLOCKED` exit `4` trên clean checkout). |
| **`T11`, `K05`, `H03`** | `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` | Khẳng định cứng 7/10 MP4, 7 stray files, 25/25 Bruno MP4s và `corpus.jsonl` 68 dòng untracked. | Giữ 100% synthetic & fail-closed assertions vô điều kiện (`BLOCKED`, `FC_STORY_BEAT_MISSING`, `stale_false_pass_flagged`, `26/26` JPEG tracked hợp lệ, quarantine multi-attempt, cộng thêm synthetic stray-file isolation check), đồng thời kiểm động số lượng MP4 cục bộ vs clean checkout và sinh 68-line clean corpus fixture trong `os.tmpdir()` khi clean checkout thiếu `corpus.jsonl`. |

---

## 4. Ma Trận 14 Khóa Hồi Quy Tích Hợp & Phản Chứng (`V311-F01` .. `V311-F14`)

Tất cả **14/14** bài kiểm thử mới bám sát đúng tái hiện lỗi Mục 5 báo cáo `7b54ab8` và đều **PASS 100%** ở cả Workspace lẫn Clean Git Checkout:

| ID | Mức độ | Tệp test | Kịch bản kiểm chứng & Khẳng định (Assertions) | Workspace | Clean Checkout |
| :-: | :-: | :--- | :--- | :-: | :-: |
| **`V311-F01`** | P1 | `tests/film-core/quality.test.mjs` | CLI repro trên CẢ `quality/cli.mjs` & `cli.mjs`: `--policy pilot-1080p-v1.json` + `--input` cố ghi đè `policy: { required_checks: ['custom'], require_human_master_approval: false }` & `policy_hash` sai -> exit `2`, `POLICY_OVERRIDE_FORBIDDEN`, `release_manifest: null`. | **PASS** | **PASS** |
| **`V311-F02`** | P1 | `tests/film-core/quality.test.mjs` | CLI repro với phiên HMAC hợp lệ ngoài băng: positive control exit `0`; mọi biến thể sai `episode_id`, sai `take_id`, sai `subject_hash`, sai `policy_hash`, thiếu `run_id`/`detector_version` freshness, URI master không tồn tại, thiếu `approval_event_id` của take, hoặc mượn master `approval_id` -> 8/8 bị chặn `BLOCKED` exit `4`, `release_manifest: null`. | **PASS** | **PASS** |
| **`V311-F03`** | P1 | `tests/film-core/quality.test.mjs` | `evaluateDialogueAndVoice`: self-asserted `{ listened: true, verdict: 'PASS', actor_type: 'human', auth_source: 'authenticated_human_session' }` -> giữ `REVIEW` exit `3` (`human_listening_verified: false`); sai `audio_sha256` hoặc thiếu file audio -> `REVIEW`; positive control với `trustedAuthContext` + file thật khớp SHA-256 -> `PASS`. | **PASS** | **PASS** |
| **`V311-F04`** | P1 | `tests/film-core/runtime.test.mjs` | `mcpb/server/flow-bridge.js` thật + SQLite tạm: `/push` ảnh PNG thật -> `WAIT_ASSETS` (chặn `claim-lease` `409 JOB_NOT_READY`) -> ghi nhận qua CẢ `POST /command-result` (`uploadedAssets`) LẪN `POST /assets/upload-receipt` -> `asset_uploads`=`READY` -> job chuyển `READY` -> `claim-lease` -> `submit-grant` -> `begin-submit` (`SUBMITTING`) thành công trọn luồng. | **PASS** | **PASS** |
| **`V311-F05`** | P1 | `tests/film-core/runtime.test.mjs` | Isolated VM chạy `background.js` `processNext` thật khi bridge mất kết nối ở `/jobs/claim-lease` VÀ ở `/jobs/begin-submit`: `providerSubmitCalls === 0`, `item.status === 'paused'`, `lastErrorCode === 'BRIDGE_UNREACHABLE'`, `queue.status === 'paused'`, `queue.running === false`. | **PASS** | **PASS** |
| **`V311-F06`** | P1 | `tests/film-core/runtime.test.mjs` | Fault injection `simulateMidBatchErrorAt: 6` sau job 1/2 -> `0` dòng `batches` & `0` dòng `generation_jobs` dở dang; retry cùng `idempotencyKey` thành công sạch `2/2` job; row batch dở legacy bị chặn `409 BATCH_INCOMPLETE_RECOVERY_REQUIRED`. | **PASS** | **PASS** |
| **`V311-F07`** | P2 | `tests/film-core/runtime.test.mjs` | Push PNG ref với `idempotencyKey` -> đổi byte PNG tại CÙNG đường dẫn -> re-push CÙNG `idempotencyKey` -> trả **`409 IDEMPOTENCY_CONFLICT`**; retake với key mới nhận `sha256` mới & `asset_revision: 2`. | **PASS** | **PASS** |
| **`V311-F08`** | P2 | `tests/film-core/runtime.test.mjs` | Account `max_concurrency=1, min_spacing_sec=0`: Job A ở `SUBMITTED` chặn Profile B (`RATE_LIMITED`), nhả khi sang `OUTPUT_READY`; Job B ở `UNKNOWN` tiếp tục chặn Profile A (`RATE_LIMITED`), chỉ nhả khi đối soát sang `REVIEW_REQUIRED`. | **PASS** | **PASS** |
| **`V311-F09`** | P1 | `tests/film-core/runtime.test.mjs` | (a) `CostLedgerService`: hard cap `$1.00`, reserve Job 1 `$0.80` -> ghi credits-only `ACTUAL` (`provider_credits_actual: 5, actual_amount: null`) -> Job 2 `$0.80` bị chặn `BUDGET_EXCEEDED`, báo cáo giữ `$0.80`; (b) Live `mcpb/server/flow-bridge.js`: `POST /budget/policy` (`$1.00`) -> Job 1 `submit-grant` (`$0.80`) cấp `budget_reservation_id` hợp schema -> Job 2 `submit-grant` (`$0.80`) bị chặn **`HTTP 402 BUDGET_EXCEEDED`**. | **PASS** | **PASS** |
| **`V311-F10`** | P1 | `tests/film-core/postprod_series_cost_ops.test.mjs` | FFmpeg thật 2 clip đỏ/xanh 72f (trim `12..60`) + 12f `cross_dissolve`: trích pixel RGB thật giữa đoạn dissolve (`f47`, `f48` pha tím `R>50 && B>50` giảm dần R / tăng dần B, KHÔNG hard cut); transition không hỗ trợ (`smoke_xfade`) bị chặn `BLOCKED / UNSUPPORTED_EDL_TRANSITION`; báo cáo trung thực `stems_separated: false` & `bus_provenance`. | **PASS** | **PASS** |
| **`V311-F11`** | P1 | `tests/film-core/postprod_series_cost_ops.test.mjs` | FFmpeg render chế độ `nleSourceMode: 'conformed'` (XML `<in>/<out>/<duration>` khớp số frame thực `ffprobe` của file conformed `0..48/54` & `6..54/54`, SHA-256 relink khớp 100% file conformed trên đĩa) & chế độ `'original'` (giữ trim `12..60` + hash gốc); `exportNlePackage` chặn `NLE_SOURCE_TRIM_OUT_OF_BOUNDS` & `NLE_SOURCE_HASH_MISMATCH`. | **PASS** | **PASS** |
| **`V311-F12`** | P1 | `tests/film-core/postprod_series_cost_ops.test.mjs` | FFmpeg render thật với `targetNle: 'invalid_target'` trả `ok: false`, `verdict: 'FAIL'`, `exit_code: 2`, `code: 'UNSUPPORTED_TARGET_NLE'`, `nle_package: null` (KHÔNG BAO GIỜ `PASS`). | **PASS** | **PASS** |
| **`V311-F13`** | P1 | `tests/film-core/postprod_series_cost_ops.test.mjs` | Hai `SeriesManager` độc lập trên cùng SQLite DB rev 1: A cập nhật `Title A` (`ok: true`, rev 2), B cập nhật `Title B` (`expected_revision: 1`) bị chặn `REVISION_CONFLICT` và tự nạp lại `Title A` rev 2, C đọc `Title A` rev 2 (cả episode & series canon); cộng thêm race 2 OS process đồng thời: đúng 1 winner + 1 `REVISION_CONFLICT`. | **PASS** | **PASS** |
| **`V311-F14`** | P2 | `tests/film-core/postprod_series_cost_ops.test.mjs` | Tệp 6.000 byte `RIFF/WEBP/VP8X` 64×64 không bitstream -> `FAIL` exit `2` (`WEBP_MISSING_BITSTREAM`); JPEG giả header-only -> `FAIL` exit `2`; WebP & JPEG thật do FFmpeg encode -> `PASS` (`pixel_decode_verified: true`). | **PASS** | **PASS** |

---

## 5. Vệ Sinh Kho Mã & Ranh Giới Trách Nhiệm

- **Kiểm tra `.sqlite` & file tạm:**
  - Trong clean checkout simulation sau khi chạy trọn 9 cổng + 135 tests: `post_sqlite_files: []` (**0** tệp `.sqlite`), `git status --short`: rỗng (**0** file rác/untracked).
  - Trên máy tác giả `E:\1studio`: **0** file `.sqlite` được tracked (`git ls-files` = 0); thư mục `TOOLS/ExtentionVideo/bridge/.runtime_data/` thuộc tiến trình MCP daemon đang chạy và được bảo vệ bởi `TOOLS/ExtentionVideo/bridge/.gitignore:2:.runtime_data/`. Không có bất kỳ file test tạm nào tồn đọng trong repo (mọi temp dir chạy trong `os.tmpdir()` và được xóa sạch trong `after()`/`finally`).
- **Tuyên bố trung thực:** Mọi kết luận ở trên là `OFFLINE_VERIFIED` trên hạ tầng kiểm thử cục bộ + mô phỏng clean checkout; chưa bao gồm chạy live Google Flow trả phí (`$0`), chưa import GUI thực tế trên Premiere/DaVinci Resolve, chưa test trên macOS (`macos_support: NOT_TESTED`), và chưa chạy remote GitHub Actions (workflow đã sẵn sàng tại `.github/workflows/film-core-ci.yml`).

---

**Ký xác nhận:** Agent 4 — V3.1.1 Independent QA, Regression Lock & Clean-Checkout Proof Engineer (`feat/v31-hardening-integration-f01-f14`, `2026-12-06`).


---

## 6. Phụ Lục Wave 3 Round 2 — Khóa Hồi Quy Phản Biện Agent 13 (`CRIT-01..02`, `MAJ-01..04`, `MIN-01..04`) & Tái Kiểm Chứng Clean Checkout (`141/141`)

- **Thời điểm hoàn tất Round 2:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Tuân thủ quyền ghi độc quyền:** **0** thay đổi mã nguồn production; chỉ cập nhật đúng 3 tệp test (`tests/film-core/{runtime,quality,postprod_series_cost_ops}.test.mjs`) + phụ lục báo cáo này; **0** đường dẫn `E:\` cứng mới; **0** gói npm ngoài; **0** lần gọi Flow trả phí.

### 6.1. SHA-256 Cập Nhật Round 2

| # | Tệp | Kích thước (bytes) | SHA-256 (Round 2) | Hardcoded `E:\` mới |
| :-: | :--- | ---: | :--- | :-: |
| 1 | `tests/film-core/runtime.test.mjs` | `136282` | `e8b53da10f9a35e3ce822272991fb93ef2651d4b2bb0392f22b75849d318a385` | `0` |
| 2 | `tests/film-core/quality.test.mjs` | `103140` | `25a489a8f45b130a1295146eb9255584206121869426d4a9b5a26160a8f6004c` | `0` |
| 3 | `tests/film-core/postprod_series_cost_ops.test.mjs` | `106744` | `98182af2d1129bdaac5d509572ec73b6429eda0f6bc0090d5068b3698e95b1e9` | `0` |
| 4 | `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` | `108696` | `e743dff7cacb68487667a9da3ac3a30da346bd9869f0ce5cf163c0b2b5cb96ee` | `0` |

### 6.2. Nâng Cấp 4 Positive-Control Fixtures (KHÔNG nới bảo mật)
- `tests/film-core/quality.test.mjs`:
  - `makeHumanApproval` bổ sung đầy đủ `episode_id`, `policy_version`, `policy_hash` (`MAJ-03`), thêm helper `makeTakeApproval(...)` gắn chặt `(approval_id, shot_id, take_id, subject_hash, episode_id, policy_version, policy_hash)` (`CRIT-02`).
  - Nâng cấp `QA-01`, `QA-15`, `QA-16`, và `V311-F02` cung cấp bản ghi `takeApprovals` thật và master approval chặt chẽ để không phụ thuộc bất kỳ shortcut cũ nào.

### 6.3. Ma Trận 6 Khóa Hồi Quy Vĩnh Viễn Round 2 (`V311-R1-*`)

| ID | Tệp test | Hạng mục khóa vĩnh viễn | Workspace | Clean Checkout |
| :-: | :--- | :--- | :-: | :-: |
| **`V311-R1-CRIT01`** | `tests/film-core/quality.test.mjs` | Gắn `shot_id`/`take_id` + bỏ `subject_hash` trên master-scoped checks (`technical.*`, `continuity.*`) kèm evidence master cũ, hoặc gắn `takeSha` cho `technical.decode`, hoặc `semantic.*` bỏ `subject_hash` kèm evidence sai -> `BLOCKED` exit `4`, `release_manifest: null`. | **PASS** | **PASS** |
| **`V311-R1-CRIT02`** | `tests/film-core/quality.test.mjs` | (a) Tự bịa `approval_event_id` với `takeApprovals: []` -> `BLOCKED`; (b) 2 shot dùng trùng `approval_event_id` -> `BLOCKED / DUPLICATE_TAKE_APPROVAL_EVENT_ID`; (c) `takeApproval` thiếu `take_id` tái sử dụng trên Shot 2 cùng bytes -> `BLOCKED / TAKE_APPROVAL_BINDING_MISMATCH`. | **PASS** | **PASS** |
| **`V311-R1-MAJ03`** | `tests/film-core/quality.test.mjs` | Master approval thiếu `policy_hash` / `policy_version` / `episode_id` -> `BLOCKED` exit `4` (`APPROVAL_MISSING_*`, `release_manifest: null`); `MIN-01` bỏ `revision` khi `expectedRevision: 2` -> `REVIEW` (`HUMAN_LISTENING_REVISION_MISMATCH`); `MIN-02` `cli.mjs release-check --base-dir` positive control PASS & xung đột `episodeManifest.policy_version` -> `FAIL / POLICY_OVERRIDE_FORBIDDEN`. | **PASS** | **PASS** |
| **`V311-R1-MAJ01`** | `tests/film-core/runtime.test.mjs` | Live bridge `/jobs/submit-grant` với `currency: "EUR"` trên project có cap `USD` -> `409 BUDGET_CURRENCY_POLICY_MISMATCH`; tái dùng reservation `job_id: null` / cross-job -> `409 RESERVATION_JOB_MISMATCH`; tái dùng reservation đã đóng `ACTUAL` -> `409 RESERVATION_ALREADY_CLOSED`; tái dùng reservation đã gắn grant job khác -> `409 RESERVATION_ALREADY_BOUND`. | **PASS** | **PASS** |
| **`V311-R1-MAJ02`** | `tests/film-core/runtime.test.mjs` | Live `mcpb/server/flow-bridge.js` `POST /command-result` legacy `result.ready: [pngB]` không có bằng chứng -> `VERIFICATION_EVIDENCE_REQUIRED` & job giữ `WAIT_ASSETS` (có `evidence_ref` thật mới sang `READY`); `MIN-03` batch `CREATED` dở -> `409 BATCH_INCOMPLETE_RECOVERY_REQUIRED`; `MIN-04` VM remote `submit_job` mang `jobId` chạy đủ `claim-lease -> submit-grant -> begin-submit` fail-closed (`0` click khi bridge unreachable hoặc bị từ chối `BUDGET_EXCEEDED`). | **PASS** | **PASS** |
| **`V311-R1-MAJ04`** | `tests/film-core/postprod_series_cost_ops.test.mjs` | `fake_vp8.webp` (`VP8 ` sync + garbage) & `fake_jpg.jpg` (`SOI+SOF0+SOS+garbage+EOI`) kiểm với `ffmpegBin: 'nonexistent_ffmpeg_12345'` -> `verdict: 'BLOCKED'`, `exit_code: 4`, `code: 'TOOL_MISSING'`, `pixel_decode_verified: false` (PNG thật vẫn `PASS` thuần Node.js). | **PASS** | **PASS** |

### 6.4. Kết Quả Tái Kiểm Chứng Round 2 (`FLOW_ENFORCE_MONEY_GATE='1'`)

| Môi trường | Cổng CI | Suites | Tổng Test | PASS | FAIL | SKIP | Thời lượng | Vệ sinh sau chạy |
| :--- | :---: | :-: | :-: | :-: | :-: | :-: | ---: | :--- |
| **Author Workspace** (`E:\1studio`) | **8/8 PASS** (exit `0`) | `19` | **`141`** | **`141`** | **`0`** | **`0`** | `90.73s` | 0 file `.sqlite` mới tạo bởi test |
| **100% Clean Git Checkout** (`os.tmpdir()`, 497 file, **0** `.mp4`, **0** `corpus.jsonl`, **0** `RESOURES/`, **0** `Tailieunangcap/`, **0** `.sqlite*`) | **9/9 PASS** (8 exit `0`, `--require-local-media` exit `4`) | `19` | **`141`** | **`141`** | **`0`** | **`0`** | `88.00s` | `post_sqlite_files: []`, `git status`: `""`, thư mục tạm đã xóa sạch |

> **Phân bổ 141 tests (19 suites):** `runtime.test.mjs` (**27/27**), `quality.test.mjs` (**26/26**), `postprod_series_cost_ops.test.mjs` (**38/38**), `sop_v3_t01_t25.test.mjs` (**43/43**), `security_hardening.test.mjs` (**7/7**).

**Trạng thái ký bàn giao Round 2:** `READY_FOR_AGENT13_FINAL_SIGNOFF` (`OFFLINE_VERIFIED`).
