# Hướng Dẫn Vận Hành Profile `FILM` (`OPS-04`, V3.1/V3.2 Contracts & Novel-to-Film)

- **Phiên bản:** `V3.2/V3.3-hardening-novel-studio` · **Ngày cập nhật:** `2026-12-06` (`feat/v32-v33-hardening-vision-studio-novel`)
- **Nguyên tắc phân nhãn lệnh (U20):** Mọi lệnh và tệp dưới đây ghi rõ **`[EXISTING]`**, **`[NEW — IMPLEMENTED]`**, **`[NEW — OFFLINE_VERIFIED]`**, hoặc **`[NEW — SPEC_ONLY]`**. Đồng bộ 100% với `ADR-002-v31-film-core-and-sqlite.md` và `V31_BACKLOG_AND_MIGRATION_RUNBOOK.md`: `U01–U18`, siết tích hợp `V3.1.1 (F01–F14)`, và đợt **V3.2/V3.3 (`D01–D10`, Vision/Audio QC, 3-Bus Audio Mixer, Novel-to-Film Offline Pipeline & Studio Web UI)** ở phạm vi **`OFFLINE_VERIFIED`** (remote GitHub Actions CI tại `3461194` đã xanh trên Ubuntu FFmpeg `8.0.1`); **`U19` (Pilot 3 tập live) và `SHOT_005` paid retake vẫn là `SPEC_ONLY` / `NOT_RUN`**, **`macos_support: NOT_TESTED`**, và **`nle_import_status: XML_GENERATED_UNVERIFIED`**.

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

### 1.3. Lệnh & Module V3.1 / V3.2 / V3.3 (`[NEW — IMPLEMENTED]` / `[NEW — OFFLINE_VERIFIED]`)

| Nhãn | Đường dẫn / Lệnh | Chủ trì & Task | Trạng thái |
| :---: | :--- | :--- | :---: |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/contracts/` (9 schemas gồm `adaptation-v1.schema.json`) & `TOOLS/film-core/migrations/001_runtime.sql` | Agent 1 (`U02`, `D01`) | `OFFLINE_VERIFIED` *(22 bảng bản địa + 22 runtime error codes + khóa authoritative N/A & unmaskable FAIL)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/adaptation/index.mjs` & CLI Novel-to-Film (`source-import`, `story-analyze`, `adaptation-plan`, `screenplay-compile`) | Agent 1 + CLI (`V3.2 Novel-to-Film`) | `OFFLINE_VERIFIED` *(100% offline TXT/MD/JSON → StoryGraph/KnowledgeFact → CLOSE/BALANCED/FREE Brief → Fountain/ShotPlan/Bindings → SHA-256 Rebase Impact)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/preprod-gate.cjs` | Agent 1 (`U03`, `D07`) | `OFFLINE_VERIFIED` *(giải mã pixel thực PNG CRC32+zlib, WebP bitstream+FFmpeg, JPEG scan+FFmpeg; fail-closed khi thiếu FFmpeg)* |
| `[NEW — OFFLINE_VERIFIED]` | `node TOOLS/film-core/cli.mjs <doctor\|validate-media\|edl-compile\|nle-export\|qa-run\|release-check\|import-ep01\|migrate\|backup\|restore\|cost-report\|dashboard\|source-import\|story-analyze\|adaptation-plan\|screenplay-compile>` | Agent 1 + 2 + 3 (`U03..U18`, `V3.2`) | `OFFLINE_VERIFIED` *(V3.1.1 `F01–F14` + V3.2 `D01–D10` & Novel-to-Film CLI)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/runtime/doctor.mjs` | Agent 3 (`U13`) | `OFFLINE_VERIFIED` *(`macos_support: NOT_TESTED`)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/quality/{cli.mjs,release-gate.mjs}` & Vision/Audio QC (`checks/{technical.py,semantic.mjs,continuity.mjs}`) | Agent 3 (`U09..U11`, `F01–F03`, `D01`, `D02`, V3.2 QC) | `OFFLINE_VERIFIED` *(CLI `--policy` bất biến, authoritative N/A, QA provenance & per-take coverage, Vision/Audio QC offline)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/postprod/{media-validator,edl-compiler,nle-export,render}.mjs` | Agent 3 (`U03`, `U12`, `F10–F12`, `F14`, `D08`, `D09`) | `OFFLINE_VERIFIED` *(constant-FPS `xfade` cho FFmpeg `7.1.5` & `8.x`, 3-Bus Audio Mixer, `nleSourceMode: 'conformed' \| 'original'`, WebP/JPEG pixel decode; `nle_import_status: XML_GENERATED_UNVERIFIED`)* |
| `[NEW — OFFLINE_VERIFIED]` | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | Agent 2 (`U08`, `F04–F08`, `D03`, `D05`, `D06`) | `OFFLINE_VERIFIED` *(mọi submit qua durable job, receipt gắn bytes/revision, `REVIEW_REQUIRED` giữ slot khi `reconciled=false`, quarantine legacy batch `/pending`)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/finance/cost-ledger.mjs` | Agent 2 (`U15`, `F09`, `D04`) | `OFFLINE_VERIFIED` *(validator finality thống nhất `INCREMENTAL`/`CUMULATIVE`, chặn `ACTUAL PENDING` đóng exposure và chặn tái dùng reservation đã `RELEASE`)* |
| `[NEW — OFFLINE_VERIFIED]` | `TOOLS/film-core/series/index.mjs` | Agent 3 (`U14`, `U18`, `F13`, `D10`) | `OFFLINE_VERIFIED` *(SQLite `BEGIN IMMEDIATE` CAS cho cả `updateEpisode`, `updateSeriesCanon` và `recordObservedCandidate`)* |
| `[NEW — IMPLEMENTED]` | V3.3 Studio Web UI cục bộ (workbench duyệt episode / adaptation / QC) | UI / Runtime (`V3.3`) | `IMPLEMENTED / OFFLINE_VERIFIED` *(chỉ chạy loopback cục bộ, không mở generation trả phí tự động)* |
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

### Quy Tắc Bất Biến Khi Dùng Contracts V3.1 / V3.2
1. **Thứ tự ưu tiên tổng hợp:** **`FAIL > BLOCKED > REVIEW > PASS`**.
2. **`STALE` không phải verdict thứ 5:** Độ mới bằng chứng lưu tại `evidence_freshness: "FRESH" | "STALE"`; bằng chứng cũ khiến tổng hợp chuyển **`BLOCKED`** (`exit 4`) nếu không có kết luận `FAIL` mạnh hơn.
3. **Khóa quyền N/A & chống che `FAIL` (`D01` / `Q346-01`):** `aggregateVerdicts` chỉ cho phép `applicability: false` khi `check_id` nằm trong `allowedNaCheckIds` suy ra từ **policy + manifest đáng tin** (`computeAllowedNaCheckIds`) và có `applicability_reason` khác rỗng; bỏ qua hoàn toàn cờ `policy_allows_na` do request gửi lên. Một check có `verdict: "FAIL"` hoặc `execution_status: "ERROR"` **không bao giờ bị che thành N/A** (`FAIL_MASKED_AS_NA`, `ERROR_MASKED_AS_NA`); N/A trái phép trả `BLOCKED` (`UNAUTHORIZED_NA_OVERRIDE`) và không được tính trong `seenCheckIds`.
4. **Từ chối placeholder tuyệt đối:** `validateV31Contract()` tự động từ chối các chuỗi mẫu như `<computed-sha256>`, `<frame-id>`, `<actual-version>`, `<verified-reviewer-id>`, `TODO`, `TBD`, `PLACEHOLDER`, mã SHA-256 không đúng 64 ký tự hex thường, đường dẫn ổ đĩa tuyệt đối trong `relative_path`, URL ký hết hạn (`X-Amz-Signature`, `Signature`, `token`), và `SourceWork` mang quyền `UNKNOWN`/`REVOKED` trong `adaptation-v1`.
5. **Không suy diễn release PASS từ exit `0` của bước trung gian:** Upload, conform hoặc decode trả `0` chỉ xác nhận bước đó chạy xong, không đồng nghĩa `shots_approved` hay `release_verdict = PASS`.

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

### 4.1. Supported Toolchain Matrix (Đợt C #7 — Cập Nhật FFmpeg `7.1.5` & `8.x` theo `D08`)
| Công cụ | Phiên bản hỗ trợ | Xác minh thực tế & Yêu cầu bắt buộc |
| :--- | :---: | :--- |
| **Node.js** | **`>=20.x`** | Đã kiểm chứng trên Windows Node `v20.20.2` và GitHub Actions Linux CI Node **`20.20.2`** & **`24.22.3`** (`runs/47632433799`). Zero external npm packages. |
| **Python 3 + `sqlite3`** | **`>=3.12`** (`sqlite3 >=3.35`) | Đã kiểm chứng trên Windows Python `3.13.17` (`SQLite 3.50.4`), kiểm thử độc lập Linux Python `3.12.16` (`SQLite 3.53.1`), và GitHub Actions Ubuntu CI Python `3.12.16`. Bắt buộc hỗ trợ WAL, `PRAGMA synchronous = FULL`, `BEGIN IMMEDIATE`, `conn.backup()`. |
| **FFmpeg / FFprobe** | **`7.1.5+` và `8.x`** *(với `xfade` constant-FPS reassert — `D08`)* | Đã kiểm chứng trên Windows FFmpeg `N-129410` và GitHub Actions Ubuntu CI FFmpeg **`8.0.1-3ubuntu2`** (`91/91 film-core + 50/50 FilmOS` PASS tại commit `3461194`). **Lưu ý trung thực FFmpeg `7.1.5` Debian:** audit `3461194` chỉ ra `xfade` lỗi `current rate of 1/0 is invalid` khi không reassert `fps=` ngay sau `setpts`; nhánh V3.2 (`D08`) bắt buộc reassert constant-FPS sát `xfade` (cho cả `24/1`, `24000/1001` và đa transition) cùng gắn tường minh `setparams` / `x264-params` BT.709 để tương thích đồng thời `7.1.5` và `8.x` mà không nới policy `technical.py`. |

### 4.2. Khả Năng Tương Thích Hệ Điều Hành, CI & Trạng Thái NLE (Trung Thực Theo `U12` / `U13` / `U17` / V3.2)

| Hạng mục / Hệ điều hành | Trạng thái kiểm chứng | Ghi chú kỹ thuật |
| :--- | :---: | :--- |
| **Windows (x64)** | **`OFFLINE_VERIFIED` (Primary)** | Đã kiểm chứng trực tiếp trên Node `v20.20.2`, Python `3.13.17` (`SQLite 3.50.4`), FFmpeg/FFprobe `N-129410` + mô phỏng clean checkout. QSV/NVENC kiểm trực tiếp theo phần cứng qua `doctor.mjs`; `libx264` CPU là fallback an toàn. |
| **Linux (x64 / GitHub Actions CI)** | **`REMOTE_CI_VERIFIED` (`8.0.1`) / `D08_HARDENING` (`7.1.5`)** | Workflow offline `.github/workflows/film-core-ci.yml` đã chạy thật trên GitHub Actions tại commit `3461194` (`runs/47632433799`, `ubuntu-latest`, Node `20.20.2` & `24.22.3`, FFmpeg `8.0.1-3ubuntu2`: `91/91 film-core + 50/50 FilmOS` PASS). Hỗ trợ đầy đủ FFmpeg `7.1.5` đòi hỏi bản vá `D08` reassert constant-FPS trước `xfade` được kiểm chứng trực tiếp trên `7.1.5`. |
| **macOS (`macos_support`)** | **`NOT_TESTED`** | Không có máy macOS trong phạm vi xác minh hiện tại. Mã `film-core`, `verify.mjs --profile film`, `audit-local-media.mjs` tránh hardcode ổ đĩa Windows và hỗ trợ `PATH` POSIX, nhưng **tuyệt đối không ghi `SUPPORTED` trước khi chạy thực tế bộ fixture `PP-11` trên macOS thật**. |
| **NLE Round-Trip (`nle_import_status`)** | **`XML_GENERATED_UNVERIFIED`** | `nle-export.mjs` & `render.mjs` xuất XML khớp trim/hash (`nleSourceMode: 'conformed' \| 'original'`) và hợp đồng 3-Bus Audio Mixer (`D09`), nhưng **chưa có biên bản import trực tiếp vào Adobe Premiere Pro / DaVinci Resolve GUI thật** nên giữ nguyên `XML_GENERATED_UNVERIFIED` (không ghi `NLE_VERIFIED`). |
| **Live Pilot (`U19`) & `SHOT_005` Paid Retake** | **`NOT_RUN`** | Toàn bộ kiểm chứng hiện tại là `$0` offline; chưa chạy generation live tốn credit, chưa retake trả phí `SHOT_005`, chưa tuyên bố `LIVE_VERIFIED` hay `PILOT_ACCEPTED`. |

---

## 5. Ràng Buộc Vận Hành V3.1.1 (`F01–F14`) & V3.2 (`D01–D10`) — Không Được Bỏ Qua

1. **Release Gate, N/A Authority & Vision/Audio QC (`F01–F03`, `D01`, `D02`):** Luôn truyền `--policy` tin cậy trên CLI (`payload.policy` không thể ghi đè); quyền N/A suy ra hoàn toàn từ policy + manifest (`allowedNaCheckIds`, không tin `check.policy_allows_na`, không bao giờ che `FAIL`/`ERROR`); mọi `QAResult` được schema-validate, khớp `episode_id`/`take_id`/`subject_hash`/`policy_hash` và phủ đủ từng selected take; canonical `selected_take_id` ưu tiên (xung đột alias trả `BLOCKED`); mọi selected take phải resolve được bytes thật; duyệt nghe thoại bắt buộc có phiên xác thực tin cậy gắn hash audio/master.
2. **Runtime Bridge, Durable Submit, Concurrency & Finality Budget (`F04–F09`, `D03–D06`):** Mọi `submit_job` (kể cả legacy thiếu `jobId`) bắt buộc qua durable job/lease/grant (`D03`); pre-upload receipt phải chứng minh đúng bytes/revision chứ không dựa trên tên file cũ trong gallery (`D06`); `REVIEW_REQUIRED` giữ slot `max_concurrency` và exposure khi `reconciled=false` (`D05`); `ACTUAL` `PENDING` không đóng exposure và cả auto-reserve/explicit-reserve/`beginSubmit` dùng một validator reservation `OPEN` chung (`D04`); `/pending` quarantine legacy batch thiếu jobs (`D03`).
3. **Preprod Image Decode, Post-Prod 3-Bus Mixer, FFmpeg 7/8 & Series CAS (`F10–F14`, `D07–D10`):** `preprod-gate.cjs` dùng chung tiêu chuẩn giải mã pixel thực với `media-validator.mjs` (`D07`, trả `FAIL`/exit `2`/`PREPROD_INVALID_IMAGE_ASSET` cho ảnh giả header và `BLOCKED` nếu thiếu FFmpeg); `render.mjs` reassert constant-FPS sát `xfade` cho cả FFmpeg `7.1.5` & `8.x` (`D08`) và đồng nhất hợp đồng 3-Bus Audio Mixer (`D09`); `SeriesManager` thực thi CAS nguyên tử cho cả `updateEpisode`, `updateSeriesCanon` và `recordObservedCandidate` (`D10`).
4. **Novel-to-Film Offline Pipeline (`V3.2`):** Chặn cứng `rights_status` là `UNKNOWN`/`REVOKED` ngay tại `importSourceWork`; tách rõ `character_knowledge_at_story_time` vs `audience_knowledge_at_screen_order` trong `StoryGraph`; chế độ `CLOSE` chặn mọi quyết định `CUT` chưa `APPROVED` trên mandatory beat; mọi đầu ra phải đạt `validateV31Contract('adaptation-v1', ...)` (`0` errors); mọi cập nhật nguồn chạy `computeSourceRebaseImpact` để chỉ đánh dấu `STALE` các cảnh/shot chịu ảnh hưởng mà không xóa âm thầm phần không đổi.
