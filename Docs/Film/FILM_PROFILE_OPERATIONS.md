# Hướng Dẫn Vận Hành Profile `FILM` (`OPS-04` & V3.1 Contracts)

- **Phiên bản:** `V3.1.1-hardening-integration` · **Ngày cập nhật:** `2026-12-06` (`feat/v31-hardening-integration-f01-f14`)
- **Nguyên tắc phân nhãn lệnh (U20):** Mọi lệnh và tệp dưới đây ghi rõ **`[EXISTING]`**, **`[NEW — IMPLEMENTED]`**, **`[NEW — OFFLINE_VERIFIED]`**, hoặc **`[NEW — SPEC_ONLY]`**. Đồng bộ 100% với `ADR-002-v31-film-core-and-sqlite.md` và `V31_BACKLOG_AND_MIGRATION_RUNBOOK.md`: `U01–U18` + siết tích hợp **V3.1.1 (`F01–F14` hậu `7b54ab8`)** ở mức **`OFFLINE_VERIFIED`** (Windows host + mô phỏng clean checkout; workflow CI Ubuntu sẵn sàng tại `.github/workflows/film-core-ci.yml`); **`U19` (Pilot 3 tập live) và `SHOT_005` paid retake vẫn là `SPEC_ONLY` / `NOT_RUN`**, **`macos_support: NOT_TESTED`**, và **`nle_import_status: XML_GENERATED_UNVERIFIED`**.

---

## 1. Bảng Phân Loại Lệnh (`EXISTING` vs `NEW`)

### 1.1. Lệnh Kiểm Định & Quản Trị (`[EXISTING]` & `[NEW — IMPLEMENTED]`)

| Nhãn | Lệnh chạy (từ thư mục gốc repo) | Mục đích | Phạm vi / Ghi chú |
| :---: | :--- | :--- | :--- |
| `[NEW — IMPLEMENTED]` | `node scripts/verify.mjs --profile film` | Kiểm định cổng sức khỏe **Profile FILM (`OPS-04`)** | Kiểm Node 20+, FFmpeg/FFprobe, Python 3 `sqlite3` + nạp `001_runtime.sql` (22 bảng), schema V3.0 & V3.1 (gồm chống placeholder), bridge/preprod-gate, local storage, KB validator, skill mirror sync, `PROJECT_MEMORY`, và `repo-security-scan.mjs`. **Không yêu cầu `adb` / `ao` / Android SDK.** |
| `[EXISTING]` | `node scripts/verify.mjs` | Kiểm định mặc định **Software & Game/App Reconstruction** | Giữ nguyên 100% hành vi V2.1.2 (kiểm canonical files, AdMob test keys, `ao`, `adb`, Samsung A50 TCP). |
| `[EXISTING]` | `node TOOLS/film-knowledge/validate-kb.mjs` | Kiểm định Canonical Film KB (`registry/*.jsonl`, `rules`, `crosswalk`) | Chặn prompt injection, quyền `UNKNOWN/REVOKED`, đường dẫn cứng và ngày hết hạn stale. |
| `[EXISTING]` | `node TOOLS/film-knowledge/sync-skills.mjs --check` | Kiểm tra SHA-256 drift giữa Canonical KB và `.agents/` / `.claude/` mirrors | Thoát `0` khi `IN_SYNC` (`0 drifted, 0 missing`), thoát `1` khi có lệch. |
| `[NEW — OFFLINE_VERIFIED]` | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | Quét rò rỉ secret, wildcard CORS, cookie/SQLite bị track trong Git (`SEC01`) | Đã sửa `SEC01` clean-checkout: luôn kiểm `git check-ignore --no-index -q RESOURES/probe.json` (kèm fallback `.gitignore`) kể cả khi thư mục `RESOURES/` chưa tồn tại trên đĩa. |
| `[NEW — OFFLINE_VERIFIED]` | `node scripts/audit-local-media.mjs [--require-local-media]` | Tách biệt audit media/corpus cục bộ ngoài Git khỏi bộ test CI sạch (Đợt C #6) | Kiểm động `auditPilotEp01`, `auditBrunoV2Master`, `loadAndJoinCorpus` trên `PROJECTS/flow-pilot-ep01/clips/*.mp4`, `PROJECTS/bruno-ep01-full-3min/v2_master/clips/*.mp4`, `TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl`; báo `local_media_mode` (`POPULATED_LOCAL_DISK \| CLEAN_GIT_CHECKOUT`), thoát `0` khi đạt kỳ vọng và thoát `4` (`BLOCKED`) nếu có `--require-local-media` trên checkout sạch. |
| `[NEW — OFFLINE_VERIFIED]` | `.github/workflows/film-core-ci.yml` | GitHub Actions Offline CI Workflow (Đợt C #8) | Chạy trên `ubuntu-latest`, Node matrix `20`/`24`, Python `3.12`, FFmpeg/FFprobe, `permissions: contents: read`, `FLOW_ENFORCE_MONEY_GATE: '1'`, zero secret trả phí; chạy toàn bộ 9 cổng/suite offline + `audit-local-media.mjs`. |
| `[EXISTING]` | `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs` | Chạy bộ test offline FilmOS V3.0 & S1 Security (`50/50` tests) | 100% offline deterministic (`$0` chi phí). |
| `[NEW — OFFLINE_VERIFIED]` | `node --test tests/film-core/runtime.test.mjs tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs` | Chạy bộ test offline `film-core` V3.1 + V3.1.1 hardening | 100% offline deterministic (`$0` chi phí), chạy được trên cả máy tác giả và clean checkout. |
| `[EXISTING]` | `node scripts/validate-project-memory.mjs` | Xác thực định dạng `PROJECT_ERROR.md` & `ACQUIREMENTS.md` | Chống ghi đè sai chuẩn sổ lỗi và tri thức. |

### 1.2. Lệnh Vận Hành Pipeline Hiện Hữu (`[EXISTING]`)

| Nhãn | Lệnh chạy | Mục đích | Lưu ý an toàn V3.1 |
| :---: | :--- | :--- | :--- |
| `[EXISTING]` | `node TOOLS/flow-ctl.mjs status` | Xem trạng thái live của `flow-bridge` (`127.0.0.1:8765`) | Đặt `FLOW_BRIDGE_TOKEN` khi bật auth token cục bộ. |
| `[EXISTING]` | `node TOOLS/flow-ctl.mjs preprod-check <projectDir> --strict-v3` | Kiểm Cổng Tiền Kỳ 6 Bộ Tài Sản + Approval hash | Dùng `--strict-v3` để yêu cầu cryptographic Approval gắn `manifest_hash`. |
| `[EXISTING]` | `node TOOLS/flow-ctl.mjs postprod-check <projectDir> --strict-v3` | Kiểm Cổng Hậu Kỳ (`selected_takes.json` + SHA-256 + `ffprobe` + queue log) | Với `strict-v3`, cấm chọn file lớn nhất và fail-closed khi thiếu log. |
| `[EXISTING]` | `node TOOLS/FilmOS/runtime/filmos-ctl.mjs --help` | CLI quản trị FilmOS SOP V3.0 (MoneyGate, QC, WorldState, Contracts) | Chạy offline / local; chưa gắn trực tiếp vào `background.js`. |

### 1.3. Lệnh & Module V3.1 Mới Triển Khai (`[NEW — IMPLEMENTED]` / `[NEW — OFFLINE_VERIFIED]`)

| Nhãn | Đường dẫn / Lệnh | Chủ trì & Task | Trạng thái |
| :---: | :--- | :--- | :---: |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/contracts/` & `TOOLS/film-core/migrations/001_runtime.sql` | Agent 1 (`U02`) | `OFFLINE_VERIFIED` *(22 bảng bản địa + 22 runtime error codes)* |
| `[NEW — OFFLINE_VERIFIED]` | `node TOOLS/film-core/cli.mjs <doctor\|validate-media\|edl-compile\|nle-export\|qa-run\|release-check\|import-ep01\|migrate\|backup\|restore\|cost-report\|dashboard>` | Agent 2 + 3 (`U03..U18`) | `OFFLINE_VERIFIED` *(V3.1.1 Hardening `F01–F14`)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/runtime/doctor.mjs` | Agent 3 (`U13`) | `OFFLINE_VERIFIED` *(`macos_support: NOT_TESTED`)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/quality/{cli.mjs,release-gate.mjs}` & `checks/{technical.py,semantic.mjs,continuity.mjs}` | Agent 3 (`U09..U11`, `F01–F03`) | `OFFLINE_VERIFIED` *(CLI `--policy` bất biến, QA provenance chặt, voice listening session + audio hash)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/postprod/{media-validator,edl-compiler,nle-export,render}.mjs` | Agent 3 (`U03`, `U12`, `F10–F12`, `F14`) | `OFFLINE_VERIFIED` *(`xfade`/`acrossfade` thật, `nleSourceMode: 'conformed' \| 'original'`, WebP/JPEG pixel decode; `nle_import_status: XML_GENERATED_UNVERIFIED`)* |
| `[NEW — OFFLINE_VERIFIED]` | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | Agent 2 (`U08`, `F04–F08`) | `OFFLINE_VERIFIED` *(atomic batch+jobs, byte-fingerprint refs, `/assets/upload-receipt`, fail-closed `BRIDGE_UNREACHABLE`, `max_concurrency` trên active+unreconciled ops)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/finance/cost-ledger.mjs` | Agent 2 (`U15`, `F09`) | `OFFLINE_VERIFIED` *(credits-only `ACTUAL` giữ money exposure + atomic reservation nối vào `requestSubmitGrant`)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/series/index.mjs` | Agent 3 (`U14`, `U18`, `F13`) | `OFFLINE_VERIFIED` *(SQLite `BEGIN IMMEDIATE` CAS chống ghi đè đa instance)* |
| `[NEW — SPEC_ONLY]` | Pilot 3 tập live (`EP01/EP02/EP03`) & Retake trả phí `SHOT_005` | CEO + QA (`U19`) | **`SPEC_ONLY` / `NOT_RUN`** *(cấm đánh dấu `LIVE_VERIFIED` / `PILOT_ACCEPTED`)* |

---

## 2. Quy Ước Mã Thoát CLI & Tổng Hợp Verdict (`TOOLS/film-core/contracts/index.mjs`)

Mọi công cụ kiểm định chất lượng và release CLI thuộc `film-core` tuân thủ quy ước thống nhất sau (đã triển khai tại `TOOLS/film-core/contracts/index.mjs`):

| Verdict | Mã thoát CLI (`exitCodeForVerdict`) | Ý nghĩa nghiệp vụ | Hành động tự động được phép |
| :---: | :---: | :--- | :--- |
| **`PASS`** | **`0`** | Đủ toàn bộ check bắt buộc, có bằng chứng còn hiệu lực (`FRESH`), đạt policy và đủ approval. | Được phép tạo release manifest / bàn giao (không tự publish ra kênh ngoài). |
| **`FAIL`** | **`2`** | Có bằng chứng đáng tin vi phạm tiêu chí bắt buộc (hỏng media, sai số nhân vật, thiếu thoại bắt buộc, sai loudness/runtime theo policy đã khóa). | **Chặn cứng release**; không in `MASTER COMPLETE`; vẫn ghi `report.json` trước khi thoát. |
| **`REVIEW`** | **`3`** | Đủ dữ liệu nhưng kết luận bất định (occlusion, ASR thấp, cảnh pilot cần người duyệt, xung đột brief thời lượng chưa chốt). | **Chặn cứng release**, đưa vào hàng đợi con người kèm đúng frame/master hash; **không** auto-retake trả phí. |
| **`BLOCKED`** | **`4`** | Thiếu đầu vào/check bắt buộc, `execution_status = PENDING/ERROR`, sai SHA-256, `evidence_freshness = STALE`, thiếu công cụ `ffprobe`/detector, hoặc skip `applicability=false` trái policy. | **Chặn cứng release** đến khi khắc phục điều kiện nền và chạy lại check. |
| *(lỗi nội bộ)* | **`1`** | Exception / crash ngoài dự kiến hoặc verdict ngoài tập `{PASS, FAIL, REVIEW, BLOCKED}`. | Dừng ngay, tạo incident log, không coi là PASS hay bỏ qua bước. |

### Quy Tắc Bất Biến Khi Dùng Contracts V3.1
1. **Thứ tự ưu tiên tổng hợp:** **`FAIL > BLOCKED > REVIEW > PASS`**.
2. **`STALE` không phải verdict thứ 5:** Độ mới bằng chứng lưu tại `evidence_freshness: "FRESH" | "STALE"`; bằng chứng cũ khiến tổng hợp chuyển **`BLOCKED`** (`exit 4`) nếu không có kết luận `FAIL` mạnh hơn.
3. **Từ chối placeholder tuyệt đối:** `validateV31Contract()` tự động từ chối các chuỗi mẫu như `<computed-sha256>`, `<frame-id>`, `<actual-version>`, `<verified-reviewer-id>`, `TODO`, `TBD`, `PLACEHOLDER`, mã SHA-256 không đúng 64 ký tự hex thường, đường dẫn ổ đĩa tuyệt đối trong `relative_path`, và URL ký hết hạn (`X-Amz-Signature`, `Signature`, `token`).
4. **Không suy diễn release PASS từ exit `0` của bước trung gian:** Upload, conform hoặc decode trả `0` chỉ xác nhận bước đó chạy xong, không đồng nghĩa `shots_approved` hay `release_verdict = PASS`.

---

## 3. Biến Môi Trường Cấu Hình Di Động (Chuẩn Hóa Tên Chính & Alias — Zero Hardcoded Paths)

Thứ tự ưu tiên cấu hình V3.1: **`CLI flags > Environment variables > Project config > Safe defaults`**.

| Tên chuẩn (Canonical) | Alias được hỗ trợ trong code | Ý nghĩa | Giá trị mặc định an toàn |
| :--- | :--- | :--- | :--- |
| `STUDIO_ROOT` | `NEXTAI_WORKSPACE_ROOT` | Đường dẫn gốc workspace | Tự tính tương đối từ `import.meta.url` |
| `PYTHON_PATH` | `PYTHON_BIN`, `FILM_CORE_PYTHON` | Đường dẫn binary Python 3 có module `sqlite3` (`verify.mjs`, `doctor.mjs`, `db.cjs`) | `python` (Windows) / `python3` (POSIX) trên `PATH` |
| `FILM_RUNTIME_DB_PATH` | `FILM_CORE_DB_PATH` | Đường dẫn file `runtime.sqlite` ngoài Git (bắt buộc ổ đĩa cục bộ, cấm SMB/NAS; `flow-bridge.js`, `db.cjs`) | Cấu hình theo dự án ngoài repo |
| `FILM_STORAGE_DIR` | `FILM_TEMP_DIR` | Thư mục lưu artifact/tạm cục bộ ngoài Git (`verify.mjs`, `doctor.mjs`) | `os.tmpdir()` khi kiểm probe |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `FFMPEG_BIN_DIR` | Đường dẫn binary `ffmpeg` / `ffprobe` | Tìm trên `PATH` |
| `FILM_ENCODER` | *(không)* | Bộ mã hóa video ưu tiên (`auto`, `h264_qsv`, `h264_nvenc`, `libx264`) | `auto` (dò thực tế, fallback `libx264`) |
| `FILM_WORKERS` | `CONFORM_WORKERS` | Số worker song song khi conform hậu kỳ | Tự điều chỉnh theo số nhân CPU |
| `FILM_POLICY_PATH` | *(không)* | Tệp policy chất lượng versioned | `TOOLS/film-core/quality/policies/pilot-1080p-v1.json` |
| `FLOW_BRIDGE_PORT` | *(không)* | Cổng loopback của `flow-bridge` (`127.0.0.1`) | **`8765`** |
| `FLOW_BRIDGE_TOKEN` | *(không)* | Token xác thực header `X-Studio-Bridge-Token` cho các endpoint ghi | Thiết lập cục bộ (khuyến nghị bật) |
| `FLOW_ALLOWED_EXTENSION_IDS` | *(không)* | Danh sách extension ID được phép gọi bridge (cách nhau bằng dấu phẩy) | Rỗng (khuyến nghị pin trước pilot) |

---

## 4. Ma Trận Toolchain Hỗ Trợ (Đợt C #7), Tương Thích Hệ Điều Hành & Trạng Thái NLE

### 4.1. Supported Toolchain Matrix (Đợt C #7)
| Công cụ | Phiên bản hỗ trợ | Xác minh thực tế & Yêu cầu bắt buộc |
| :--- | :---: | :--- |
| **Node.js** | **`>=20.x`** | Đã kiểm chứng trên Windows Node `v20.20.2`; cấu hình CI Ubuntu Node matrix **`20`** & **`24`** trong `.github/workflows/film-core-ci.yml`. Zero external npm packages. |
| **Python 3 + `sqlite3`** | **`>=3.12`** (`sqlite3 >=3.35`) | Đã kiểm chứng trên Windows Python `3.13.17` (`SQLite 3.50.4`), kiểm thử độc lập Linux Python `3.12.16` (`SQLite 3.53.1`), và cấu hình CI Ubuntu Python `3.12`. Bắt buộc hỗ trợ WAL, `PRAGMA synchronous = FULL`, `BEGIN IMMEDIATE`, `conn.backup()`. |
| **FFmpeg / FFprobe** | **`>=7.x`** | Đã kiểm chứng trên Windows FFmpeg `N-129410` và kiểm thử độc lập Linux FFmpeg `7.1.5`. Mọi fixture BT.709 bắt buộc gắn tường minh `setparams` / `x264-params` (`colorprim=bt709:transfer=bt709:colormatrix=bt709`) để `ffprobe` đọc đủ metadata màu mà không nới policy `technical.py`. |

### 4.2. Khả Năng Tương Thích Hệ Điều Hành, CI & Trạng Thái NLE (Trung Thực Theo `U12` / `U13` / `U17`)

| Hạng mục / Hệ điều hành | Trạng thái kiểm chứng | Ghi chú kỹ thuật |
| :--- | :---: | :--- |
| **Windows (x64)** | **`OFFLINE_VERIFIED` (Primary)** | Đã kiểm chứng trực tiếp trên Node `v20.20.2`, Python `3.13.17` (`SQLite 3.50.4`), FFmpeg/FFprobe `N-129410` + mô phỏng clean checkout (`git init` / `git archive`). QSV/NVENC kiểm trực tiếp theo phần cứng qua `doctor.mjs`; `libx264` CPU là fallback an toàn. |
| **Linux (x64 / GitHub Actions CI)** | **`CI_WORKFLOW_READY` *(chờ chạy remote khi push)*** | Workflow offline `.github/workflows/film-core-ci.yml` đã cấu hình và xác thực YAML (`ubuntu-latest`, Node `20`/`24`, Python `3.12`, FFmpeg, `permissions: contents: read`, `FLOW_ENFORCE_MONEY_GATE: '1'`, zero secret trả phí). Tách biệt hoàn toàn audit media cục bộ qua `scripts/audit-local-media.mjs`. |
| **macOS (`macos_support`)** | **`NOT_TESTED`** | Không có máy macOS trong phạm vi xác minh hiện tại. Mã `film-core`, `verify.mjs --profile film`, `audit-local-media.mjs` tránh hardcode ổ đĩa Windows và hỗ trợ `PATH` POSIX, nhưng **chỉ được ghi `SUPPORTED` sau khi chạy thực tế bộ fixture `PP-11` trên macOS thật**. |
| **NLE Round-Trip (`nle_import_status`)** | **`XML_GENERATED_UNVERIFIED`** | `nle-export.mjs` & `render.mjs` đã đóng `F10–F12` (`xfade`/`acrossfade` thật, `bus_provenance` trung thực, `nleSourceMode: 'conformed' \| 'original'` khớp trim/hash, fail-closed khi NLE lỗi), nhưng **chưa có biên bản import trực tiếp vào Adobe Premiere Pro / DaVinci Resolve thật** nên giữ nguyên `XML_GENERATED_UNVERIFIED`. |
| **Live Pilot (`U19`) & `SHOT_005` Paid Retake** | **`NOT_RUN`** | Toàn bộ kiểm chứng hiện tại là `$0` offline; chưa chạy generation live tốn credit, chưa retake trả phí `SHOT_005`, chưa tuyên bố `LIVE_VERIFIED` hay `PILOT_ACCEPTED`. |

---

## 5. Ràng Buộc Vận Hành V3.1.1 Hardening (`F01–F14` — Không Được Bỏ Qua)

1. **Release Gate & Voice QA (`F01–F03`):** Luôn truyền `--policy` tin cậy trên CLI (`payload.policy` trong JSON không thể ghi đè); mọi QA result phải khớp `episode_id`, `take_id`, `subject_hash`, `policy_hash`, trỏ tới artifact tồn tại thật trên đĩa với SHA-256 hợp lệ; approval của master không thay thế approval từng take; duyệt nghe thoại bắt buộc có phiên xác thực tin cậy gắn hash audio/master.
2. **Runtime Bridge, Extension, Concurrency & Budget (`F04–F09`):** Pre-upload bắt buộc gửi receipt đã xác minh (`POST /assets/upload-receipt` & `/command-result`) để chuyển `WAIT_ASSETS -> READY`; extension pause fail-closed khi `BRIDGE_UNREACHABLE`; batch + jobs ghi nguyên tử 1 transaction; byte-fingerprint refs tính trước bước idempotency; `max_concurrency` áp dụng trên mọi operation đang chạy hoặc chưa đối soát (`LEASED`, `SUBMITTING`, `SUBMITTED`, `GENERATING`, `UNKNOWN`); `ACTUAL` chỉ có credits (`actual_amount=null`) không giải phóng monetary exposure, và `requestSubmitGrant` nối trực tiếp atomic reservation của `CostLedgerService`.
3. **Post-Prod, Series & Media Validation (`F10–F14`):** Chọn tường minh `nleSourceMode: 'conformed' | 'original'`; mọi lỗi NLE export đều chặn candidate verdict (không trả `PASS`); cập nhật `SeriesManager` thực thi CAS revision trong SQLite `BEGIN IMMEDIATE`; mọi ảnh WebP/JPEG đều qua giải mã pixel thực thay vì tin header VP8X/SOF.
