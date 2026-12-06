# BÁO CÁO NGHIỆM THU — AGENT 1 (V3.1.1 PORTABILITY, SECURITY SCANNER, CI & DOCUMENTATION)

- **Agent phụ trách:** Agent 1 — V3.1.1 Portability, Security Scanner, CI & Documentation Engineer
- **Nhánh làm việc:** `feat/v31-hardening-integration-f01-f14` (base commit: `7b54ab878b270b5a1ba5bc2799340acf2cd3a999`)
- **Ngày hoàn thành:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Phạm vi công bố (Scope Lock trung thực):** **`OFFLINE_VERIFIED`** (Windows host Node `v20.20.2` / Python `3.13.17` / SQLite `3.50.4` / FFmpeg `N-129410` + mô phỏng clean checkout `git init` & `git archive`). Workflow GitHub Actions Ubuntu CI đã cấu hình & kiểm chứng YAML tại `.github/workflows/film-core-ci.yml` (chờ chạy remote khi push); **`macos_support: NOT_TESTED`**; **`nle_import_status: XML_GENERATED_UNVERIFIED`**; **`U19` pilot 3 tập live & `SHOT_005` paid retake = `NOT_RUN`** (`$0` chi phí).
- **Tuân thủ quyền ghi độc quyền (`files_allowed`):** 100% chỉ chỉnh sửa/tạo mới đúng 7 tệp được cấp phép; **0** thay đổi trên `tests/`, `TOOLS/film-core/`, `TOOLS/ExtentionVideo/`, `TOOLS/FilmOS/tests/`, `AGENTS.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `main`; **0** gói npm ngoài; **0** đường dẫn ổ đĩa cứng trong code/CI.

---

## 1. Bảng Tệp Bàn Giao & SHA-256 Chính Xác

| # | Tệp (đường dẫn tương đối từ gốc repo) | Thao tác | Kích thước (bytes) | SHA-256 |
| :-: | :--- | :---: | ---: | :--- |
| 1 | `TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | Modified | `6684` | `041190d3ab2468dfd679e88c88e612243f2b99f44852ee1464d4dc624c6dcad9` |
| 2 | `.github/workflows/film-core-ci.yml` | Created | `2864` | `ef205f0c8b741afa5fa365c2f301b769238159728e97851dd623a0ed31faccee` |
| 3 | `scripts/audit-local-media.mjs` | Created | `16227` | `c4dc92ae36bf5116d0bf5d64ff61c400f433a40c1ee941feeea546cb966b2477` |
| 4 | `Docs/Film/ADR-002-v31-film-core-and-sqlite.md` | Modified | `26862` | `989d3556476921f629ab4e7052306320507d97440e07fffb37d3e378da6cffa4` |
| 5 | `Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md` | Modified | `23958` | `60fec749f753ea9b09e1efbb71b06b5be64230ba13a458abe86e104331a627b4` |
| 6 | `Docs/Film/FILM_PROFILE_OPERATIONS.md` | Modified | `17862` | `20bca4f38bcd40982bc4e566cbb762027cb4efd6a0ae14f38afb15f92031e3c1` |
| 7 | `AGENT-BAO-CAO/Agent_1-V311_CI_PORTABILITY_bao-cao.md` | Created | *(tệp này)* | *(tính ngay sau khi ghi)* |

---

## 2. Chi Tiết 4 Nhóm Hạng Mục Đã Triển Khai

### 2.1. Sửa lỗi `SEC01` trên Clean Git Checkout (`TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs`)
- **Nguyên nhân gốc (Báo cáo `7b54ab8` Mục 3 & `R13`):** `git check-ignore -q RESOURES/` trước đây nằm bên trong `if (fs.existsSync(resouresDir))`, khiến mọi clean Git checkout không có thư mục `RESOURES/` trên đĩa trả sai `resoures_dir_gitignored: false` dù `.gitignore` vẫn chứa `RESOURES/`.
- **Bản sửa:**
  - Tách và export hàm `isResouresDirGitignored(root)` gọi vô điều kiện `git check-ignore --no-index -q RESOURES/probe.json` bất kể `RESOURES/` có tồn tại trên đĩa hay không.
  - Phân biệt rõ exit status `1` của `git check-ignore` (xác nhận trong git worktree là **không** bị ignore → `false`) với lỗi ngoài git worktree (`status !== 1`), chỉ khi đó mới fallback phân tích các dòng `RESOURES/` và phủ định `!RESOURES/` trong `.gitignore`.
  - Giữ nguyên logic đếm `localCookieFilesCount` chỉ chạy khi `fs.existsSync(resouresDir)` đúng (`0` trên clean checkout, `6` trên máy tác giả).

### 2.2. GitHub Actions Offline CI Workflow (`.github/workflows/film-core-ci.yml`)
- **Triggers:** `push` (`main`, `feat/**`), `pull_request` (`main`), `workflow_dispatch`.
- **Bảo mật & nguyên tắc `$0`:** `permissions: { contents: read }`, `env: { FLOW_ENFORCE_MONEY_GATE: '1', CI_OFFLINE_ONLY: '1' }`, 0 secret / 0 API key trả phí, `concurrency` chống chạy chồng trên nhánh phát triển.
- **Môi trường chạy:** `ubuntu-latest`, Node matrix `['20', '24']`, Python `3.12`, `sudo apt-get update && sudo apt-get install -y ffmpeg`, bước kiểm chứng phiên bản `node`, `python3`, `sqlite3.sqlite_version`, `ffmpeg -version`, `ffprobe -version`.
- **Toàn bộ cổng & bộ test offline chạy tuần tự:**
  1. `node scripts/verify.mjs --profile film`
  2. `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check`
  3. `node TOOLS/film-knowledge/sync-skills.mjs --check`
  4. `node TOOLS/film-knowledge/validate-kb.mjs`
  5. `node scripts/validate-project-memory.mjs`
  6. `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs`
  7. `node TOOLS/film-core/cli.mjs doctor --dry-run --no-probe-encoders`
  8. `node --test tests/film-core/runtime.test.mjs tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs`
  9. `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs`
  10. `node scripts/audit-local-media.mjs` (xác nhận tách biệt clean-checkout trả `exit 0` & `CLEAN_GIT_CHECKOUT`).

### 2.3. Script Audit Media & Corpus Cục Bộ Riêng Biệt (`scripts/audit-local-media.mjs`)
- Tách sạch 3 tập dữ liệu untracked/gitignored của máy tác giả khỏi bộ test clean checkout:
  1. `PROJECTS/flow-pilot-ep01/clips/*.mp4`
  2. `PROJECTS/bruno-ep01-full-3min/v2_master/clips/*.mp4` (+ `v2_master/output/BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4`)
  3. `TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl`
- Nạp động `auditPilotEp01`, `auditBrunoV2Master`, và `loadAndJoinCorpus` bằng `import()` theo đường dẫn tương đối (`0` đường dẫn `E:\`).
- Báo cáo tường minh `local_media_mode` (`"POPULATED_LOCAL_DISK" | "CLEAN_GIT_CHECKOUT"`) và `local_media_completeness` (`"ALL_PRESENT" | "PARTIAL" | "NONE"`), kèm đủ số lượng, `verdict`, `audit_status`.
- Mã thoát chuẩn:
  - `0` (`PASS`): toàn bộ audit hiện có đạt kỳ vọng (kể cả trên clean checkout, vẫn xác minh 26/26 JPEG tiền kỳ tracked hợp lệ và các cổng fail-closed `BLOCKED`).
  - `4` (`BLOCKED`): truyền `--require-local-media` khi thiếu bất kỳ dataset cục bộ nào trên đĩa.
  - `2` (`FAIL`): sai lệch/vi phạm bất biến fail-closed trên dữ liệu đang kiểm tra.

### 2.4. Cập Nhật Tài Liệu V3.1.1 (`Docs/Film/*.md`)
- Cập nhật đồng bộ 3 tài liệu `ADR-002-v31-film-core-and-sqlite.md`, `V31_BACKLOG_AND_MIGRATION_RUNBOOK.md`, và `FILM_PROFILE_OPERATIONS.md`:
  - Công bố rõ **Supported Toolchain Matrix (Đợt C #7)**: Node.js `>=20.x` (Windows `v20.20.2` đã kiểm; Ubuntu CI `20`/`24`), Python `>=3.12` (`sqlite3 >=3.35`), FFmpeg/FFprobe `>=7.x` với BT.709 color tagging qua `setparams`/`x264-params`.
  - Ghi nhận đầy đủ các đóng kín tích hợp **V3.1.1 (`F01–F14`)**: `F01–F03` (CLI `--policy` bất biến, QA provenance chặt & cấm mượn master approval, voice listening trusted session + audio hash), `F04–F09` (pre-upload verified receipts `/assets/upload-receipt` & `/command-result` chuyển `WAIT_ASSETS -> READY`, extension fail-closed `BRIDGE_UNREACHABLE`, atomic batch+jobs 1 transaction, byte-fingerprint refs trước idempotency, `max_concurrency` trên active+unreconciled ops `LEASED/SUBMITTING/SUBMITTED/GENERATING/UNKNOWN`, credits-only `ACTUAL` giữ money exposure + atomic `CostLedgerService` reservation vào `requestSubmitGrant`), `F10–F14` (FFmpeg `xfade`/`acrossfade` thật + `bus_provenance`, tường minh `nleSourceMode: 'conformed' | 'original'` khớp trim/hash, tổng hợp verdict render/NLE fail-closed, SQLite `BEGIN IMMEDIATE` CAS trên `SeriesManager`, WebP/JPEG pixel decode thật).
  - Bảo toàn nguyên vẹn ranh giới trung thực (`OFFLINE_VERIFIED`, Ubuntu CI workflow ready, `macos_support: NOT_TESTED`, `nle_import_status: XML_GENERATED_UNVERIFIED`, `U19` live pilot & `SHOT_005` paid retake = `NOT_RUN`).

---

## 3. Bằng Chứng Kiểm Chứng Thực Tế (Verification Outputs)

| # | Lệnh / Phép thử thực thi | Exit Code | Kết quả đo trực tiếp |
| :-: | :--- | :---: | :--- |
| 1 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | `ok: true`, `tracked_files_total: 488`, `text_files_scanned: 444`, `critical_count: 0`, `high_count: 20` (advisory), `tracked_cookie_files: []`, `tracked_sqlite_files: []`, `local_resoures_cookie_files: 6`, `resoures_dir_gitignored: true` |
| 2 | Probe `SEC01` trên 4 thư mục tạm sạch (clean `git init` có/không `RESOURES/`, không có thư mục `RESOURES/` trên đĩa + non-git fallback) | `0` | `{"sec01_verification":"PASS","clean_git_ignored":true,"clean_git_ok":true,"clean_git_unignored":false,"nongit_fallback_ignored":true,"nongit_fallback_unignored":false}` |
| 3 | `node --test TOOLS/FilmOS/tests/security_hardening.test.mjs` | `0` | `7/7 PASS`, `0 FAIL`, `0 SKIP` (`SEC01–SEC07`, `3311.8ms`) |
| 4 | `node scripts/audit-local-media.mjs` (máy tác giả) | `0` | `local_media_mode: "POPULATED_LOCAL_DISK"`, `local_media_completeness: "ALL_PRESENT"`, `verdict: "PASS"`, `flow_pilot_ep01: 14 mp4 / 7 present / missing [SHOT_003,SHOT_004,SHOT_009] / BLOCKED`, `bruno_v2_master: 26/26 JPEG valid / 25/25 V2 shots / master ea5ef68e24c6 / BLOCKED`, `research_corpus: 68 lines / 0 malformed` |
| 5 | `node scripts/audit-local-media.mjs --require-local-media` (máy tác giả) | `0` | `EXIT_REQUIRE_POPULATED=0` |
| 6 | Probe `scripts/audit-local-media.mjs` trên clean checkout `git archive HEAD` (không có `.mp4`/`.jsonl` untracked) | `0` / `4` | Mặc định: `exit 0`, `local_media_mode: "CLEAN_GIT_CHECKOUT"`, `verdict: "PASS"`, `26/26 JPEG valid`, cả 2 project `BLOCKED`; với `--require-local-media`: `exit 4`, `verdict: "BLOCKED"`, `missing_datasets: 3` |
| 7 | `node scripts/verify.mjs --profile film` | `0` | `overall_status: "PASS"`, `12/12 passed`, `0 failed` (Node `v20.20.2`, FFmpeg/FFprobe `N-129410`, Python `3.13.17` / SQLite `3.50.4` / `22` tables, KB/Skill/Memory/Security PASS) |
| 8 | Xác thực YAML `.github/workflows/film-core-ci.yml` bằng Python `PyYAML` | `0` | `{"yaml_valid": true, "parser": "PyYAML", "jobs": ["offline-gates-and-tests"], "steps_count": 15, "node_matrix": ["20", "24"]}`, 0 tab, 0 secret/API key |
| 9 | Kiểm tra cú pháp (`node --check`), zero hardcoded drive path & zero security pattern hits trên toàn bộ tệp Agent 1 | `0` | `CHECK_SCAN=0`, `CHECK_AUDIT=0`, `drive_path_check: "CLEAN"`, `security_pattern_hits_on_agent1_files: 0` |

---

## 4. Lưu Ý Tích Hợp Quan Trọng Cho Đợt Ghép CI (Cross-Agent Advisory)

Khi chạy thử sớm với `FLOW_ENFORCE_MONEY_GATE='1'` trên commit nền `7b54ab8`, phát hiện **3 ca trong `tests/film-core/runtime.test.mjs`** (ngoài `files_allowed` của Agent 1) gọi `POST /push` (`mode: 'video'`) mà chưa truyền `approvalId` + `reservationId` trong khi `spawnBridgeServer()` kế thừa toàn bộ `process.env`:
- `RT-02` (`tests/film-core/runtime.test.mjs:549-558`): nhận `400 MONEY_GATE_APPROVAL_REQUIRED` thay vì `429 ACCOUNT_HELD`.
- `RT-11` (`tests/film-core/runtime.test.mjs:1205-1215`): nhận `400 MONEY_GATE_APPROVAL_REQUIRED` thay vì `429 ACCOUNT_HELD`.
- `RT-12` (`tests/film-core/runtime.test.mjs:1297-1307`): nhận `400 MONEY_GATE_APPROVAL_REQUIRED` thay vì `200`.

**Khuyến nghị cho Agent sở hữu `tests/film-core/runtime.test.mjs` (Agent 2 / Agent 4):** Truyền `approvalId` và `reservationId` hợp lệ vào payload `/push` ở `RT-02`, `RT-11`, `RT-12` (hoặc cô lập `FLOW_ENFORCE_MONEY_GATE` có chủ đích trong helper test nếu kiểm nhánh không MoneyGate) để giữ nguyên `FLOW_ENFORCE_MONEY_GATE: '1'` fail-closed ở `.github/workflows/film-core-ci.yml` mà toàn bộ Suite 8 xanh 100% trên GitHub Actions.
