# ADR-002: Kiến Trúc `TOOLS/film-core/`, Chiến Lược SQLite Driver, Profile `FILM` (`U01`) & Kiểm Toán Diff `F01–F15` (`3c82add` → `67e1ce7`)

- **ADR ID:** `ADR-002`
- **Trạng thái:** **`PROPOSED / IMPLEMENTED & OFFLINE_VERIFIED (V3.1 U01–U18 + V3.1.1 F01–F14 + V3.2/V3.3 Hardening D01–D10, Vision/Audio QC, 3-Bus Mixer, Novel-to-Film Offline Pipeline & Studio Web UI; U19 live pilot & SHOT_005 paid retake = NOT_RUN; macos_support = NOT_TESTED; nle_import_status = XML_GENERATED_UNVERIFIED; root governance edits gated on Human Pin)`**
- **Ngày lập:** `2026-12-06` (`Asia/Ho_Chi_Minh`) · **Cập nhật V3.2/V3.3:** `2026-12-06`
- **Nhánh làm việc:** `feat/v32-v33-hardening-vision-studio-novel` (kế thừa từ `3461194` / `feat/v31-hardening-integration-f01-f14`)
- **Baseline đối chiếu:** `3c82add` → `67e1ce7` → `7b54ab8` → `3461194` (`V3.1.1`) → **`V3.2/V3.3 Hardening`**
- **Tác giả:** Agent 1 (V3.1 Architect & Contract Owner)
- **Kế thừa & liên kết:** [ADR-001](../Decisions/ADR-001-film-production-profile.md) · [FILM_RUNTIME.md](../Architecture/FILM_RUNTIME.md) · [FILM_PRODUCTION_SOP.md](../Workflows/FILM_PRODUCTION_SOP.md)

---

## 1. Bối Cảnh & Mục Tiêu Nâng Cấp V3.1

Tài liệu đặc tả V3.1 (`06/12/2026`) kiểm tra repo tại mốc `3c82add` và xác định 15 khoảng trống (`F01–F15`) cần đóng để đạt ba kết quả kinh doanh:
1. **QA đáng tin cậy:** Cảnh sai (ví dụ `SHOT_005` 6 Pips thay vì 5) bị phát hiện hoặc chuyển `REVIEW`, không bao giờ tự nhận `PASS`.
2. **Vận hành đúng dự án & khôi phục an toàn:** Mọi job gắn `project_id`, `provider_project_id`, `account_id`, `profile_id`, `generation_intent_id`; mất kết nối quanh thời điểm submit chuyển `UNKNOWN` và đối soát, không retry mù.
3. **Sản xuất nhiều tập có cấu hình & đo chi phí:** Thoát hardcode 25 shot / 3 hồi / đường dẫn cố định; đo được chi phí thực / phút phim đã duyệt qua 3 tập pilot (`EP01/EP02/EP03`).

Giữa mốc `3c82add` và `HEAD` hiện tại (`67e1ce7`), hai commit đã được hợp nhất trên nhánh `feat/sop-v3-filmos-runtime`:
- `65788f6`: Xây dựng 12 engine FilmOS SOP V3.0 (`TOOLS/FilmOS/runtime/`), 24 contract (`contracts-v3.schema.json`), 9 gates, Knowledge Factory (`TOOLS/film-knowledge/`), và vá một phần fail-open ở `TOOLS/preprod-gate.cjs` + `flow-bridge.js` (`43/43` tests PASS).
- `67e1ce7`: Loại bỏ toàn bộ wildcard CORS (`Access-Control-Allow-Origin: *`), thêm `X-Studio-Bridge-Token`, pin extension ID (`FLOW_ALLOWED_EXTENSION_IDS`), khóa SSRF host allowlist, khóa `strictV3` MoneyGate, và thêm `repo-security-scan.mjs` (`50/50` tests PASS).

Theo **Mục 8.3** của đặc tả V3.1, mọi phát hiện `F01–F15` **phải được đối chiếu lại với `HEAD` thực tế (`67e1ce7`)**, giữ nguyên các bản vá bảo mật/fail-closed đúng đã làm, và phân loại trung thực `FIXED_VERIFIED | STILL_PRESENT | CHANGED_NEEDS_REVIEW`.

---

## 2. Quyết Định Kiến Trúc Cốt Lõi

### 2.1. Không gian lõi thống nhất `TOOLS/film-core/` (Single Core, Multiple Adapters)
- **Quyết định:** Tạo không gian lõi **`TOOLS/film-core/`** chạy cùng tiến trình trên một host (zero external npm packages, pure Node.js v20 ESM `.mjs` / CJS `.cjs` + Python 3 `sqlite3` bridge khi cần), gồm 8 phân hệ module:
  - `TOOLS/film-core/contracts/` — **`OFFLINE_VERIFIED`** (9 JSON Schema Draft-07 gồm 8 contract V3.1 + **`adaptation-v1.schema.json`** V3.2; `index.mjs` với `aggregateVerdicts` khóa **`D01` / `Q346-01`** — cấm check tự khai `policy_allows_na` và cấm che `FAIL`/`ERROR` bằng `applicability: false`, mã thoát `0/2/3/4/1`, 14 core `RUNTIME_ERROR_CODES` + 8 extended operational codes = 22 `ALL_RUNTIME_ERROR_CODES`).
  - `TOOLS/film-core/adaptation/` — **`OFFLINE_VERIFIED` (V3.2 Novel-to-Film Offline Foundation)** (`index.mjs`: `importSourceWork` fail-closed quyền `UNKNOWN`/`REVOKED`, `analyzeStoryGraph` tách `character_knowledge_at_story_time` vs `audience_knowledge_at_screen_order`, `planAdaptation` khóa chế độ `CLOSE | BALANCED | FREE`, `compileScreenplayAndShots` sinh Fountain + `ScenePlan`/`ShotPlan`/`AdaptationBinding`/`SourceCoverage`, `computeSourceRebaseImpact` chỉ đánh dấu `STALE` cảnh/shot chịu ảnh hưởng khi nguồn thay đổi).
  - `TOOLS/film-core/migrations/` — **`OFFLINE_VERIFIED`** (`001_runtime.sql` là Single Source of Truth gồm đủ 22 bảng, toàn bộ cột runtime/finance/series/QA bản địa — 0 cột vá ngầm side-band, FK, CHECK constraints, indexes, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`, `PRAGMA foreign_keys = ON`).
  - `TOOLS/film-core/runtime/` — **`OFFLINE_VERIFIED` (V3.1 + V3.1.1 `F04–F08` + V3.2 `D03`, `D05`, `D06`)** (Owner: Agent 2).
  - `TOOLS/film-core/quality/` — **`OFFLINE_VERIFIED` (V3.1 + V3.1.1 `F01–F03` + V3.2 `D01`, `D02` & Vision/Audio QC)**.
  - `TOOLS/film-core/postprod/` — **`OFFLINE_VERIFIED` (V3.1 + V3.1.1 `F10–F12`, `F14` + V3.2 `D07`, `D08`, `D09` 3-Bus Mixer; `nle_import_status: XML_GENERATED_UNVERIFIED`)**.
  - `TOOLS/film-core/series/` — **`OFFLINE_VERIFIED` (V3.1 + V3.1.1 `F13` + V3.2 `D10` atomic observation CAS)**.
  - `TOOLS/film-core/finance/` — **`OFFLINE_VERIFIED` (V3.1 + V3.1.1 `F09` + V3.2 `D04` unified settlement/reservation finality)**.
  - `TOOLS/preprod-gate.cjs` — **`OFFLINE_VERIFIED` (V3.2 `D07`)**: hợp nhất giải mã pixel ảnh thực (PNG CRC32 + `zlib.inflateSync` + scanline filters; WebP bắt buộc bitstream `VP8 `/`VP8L`/`ANMF` + FFmpeg 1-frame pixel decode; JPEG SOI/SOF/SOS/scan/EOI + FFmpeg 1-frame pixel decode; thiếu FFmpeg fail-closed `BLOCKED` / `toolMissing: true`), trả `FAIL` (`exit 2`, `PREPROD_INVALID_IMAGE_ASSET`) cho ảnh giả header.
  - `U19` (3-episode live pilot) & `SHOT_005` paid retake — **`SPEC_ONLY` / `NOT_RUN`**; `macos_support: NOT_TESTED`; `nle_import_status: XML_GENERATED_UNVERIFIED`.
- **Tương thích 100% với FilmOS V3.0:** `TOOLS/film-core/contracts/` tương thích ngược hoàn toàn với `TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json`:
  - Cùng 4 trạng thái verdict bất biến: `PASS | FAIL | REVIEW | BLOCKED` (`STALE` là metadata độ mới evidence, không bao giờ là verdict thứ 5).
  - Cùng hàm canonical JSON sorted-keys (`canonicalizeJson` + `computeCanonicalSha256` tạo ra SHA-256 khớp từng bit với `computeSha256Json` của V3.0).
  - Không sửa `TOOLS/FilmOS/` trong đợt U01/U02; giữ 50/50 test V3.0 nguyên vẹn.
- **Tương thích wrapper cũ:** Các entrypoint `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/flow-ctl.mjs`, `TOOLS/run-dual-turbo.mjs`, `TOOLS/preprod-gate.cjs` và assembler EP01 sẽ được nâng cấp thành adapter mỏng gọi `TOOLS/film-core/`; bản đóng gói `bridge/mcpb/server/flow-bridge.js` phải được build từ cùng nguồn chuẩn thay vì sao chép rời.

### 2.2. Chiến lược SQLite Driver & Backup An Toàn (Zero External npm Packages)
- **Thực trạng môi trường mục tiêu (đã đo trực tiếp trên host):**
  - Node.js: **`v20.20.2`** (chưa có module tích hợp `node:sqlite`, vốn chỉ xuất hiện thử nghiệm từ Node `v22.5.0+`).
  - Python: **`Python 3.13.17`** với thư viện chuẩn **`sqlite3` bản SQLite `3.50.4`** (hỗ trợ đầy đủ WAL, `PRAGMA foreign_keys = ON`, JSON1, FTS5, `RETURNING`, và API backup trực tuyến `conn.backup()`).
- **Quyết định driver (Dual-Path, Zero npm Dependencies):**
  1. **Môi trường Node 20.x hiện tại (Primary):** Dùng bộ điều hợp `TOOLS/film-core/runtime/` giao tiếp với **Python 3 `sqlite3` (`3.50.4`)** qua stdio/worker ngắn hạn với transaction nguyên tử (`BEGIN IMMEDIATE ... COMMIT`), `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`.
  2. **Môi trường Node 22.5+ (Forward-Compatible):** Khi nâng cấp runtime lên Node 22 LTS+, tầng DB adapter có thể phát hiện tự động `node:sqlite` (`DatabaseSync`) mà không đổi DDL `001_runtime.sql` hay API nghiệp vụ.
- **Quy chuẩn lưu trữ, Biến Môi Trường Chuẩn & Backup (Chống hỏng WAL):**
  - Tệp `runtime.sqlite` **BẮT BUỘC nằm ngoài Git** trong thư mục dữ liệu cục bộ cấu hình qua biến môi trường chuẩn (hỗ trợ đầy đủ alias đồng bộ với `FILM_PROFILE_OPERATIONS.md`):
    - **DB SQLite:** `FILM_RUNTIME_DB_PATH` (alias hỗ trợ: `FILM_CORE_DB_PATH`).
    - **Python 3 (`sqlite3`):** `PYTHON_PATH` (alias hỗ trợ: `PYTHON_BIN`, `FILM_CORE_PYTHON`).
    - **Thư mục lưu trữ/tạm:** `FILM_STORAGE_DIR` (alias hỗ trợ: `FILM_TEMP_DIR`).
    - **Bridge loopback:** `FLOW_BRIDGE_PORT` (mặc định `8765`), `FLOW_BRIDGE_TOKEN`, `FLOW_ALLOWED_EXTENSION_IDS`.
  - Tuyệt đối không đặt tệp SQLite đang hoạt động trên ổ mạng SMB/NFS.
  - Mọi thao tác backup trước migration (`M1`) **BẮT BUỘC dùng SQLite Online Backup API (`conn.backup(dst_conn)`)** hoặc `VACUUM INTO`, sau đó kiểm `PRAGMA integrity_check` và `PRAGMA foreign_key_check` trên bản restore. **Cấm sao chép đơn lẻ file `.sqlite` khi còn `-wal`/`-shm` đang mở.**
  - **Giới hạn phạm vi rõ ràng:** SQLite WAL chỉ đảm bảo nhất quán trên **một host đơn**. Nếu mở rộng nhiều host về sau, bắt buộc lập ADR kiến trúc mới (PostgreSQL / dịch vụ trung tâm); không dùng khóa file cục bộ cho đa host.

### 2.3. Chuẩn Hóa Profile `FILM` (`U01 / OPS-04`)
- **Quyết định:** Bổ sung chế độ `node scripts/verify.mjs --profile film` vào `scripts/verify.mjs` mà **giữ nguyên 100% hành vi mặc định** của `node scripts/verify.mjs` cho mảng Phần mềm / Tái dựng Game & App.
- **Kiểm định thực chất cho `FILM`:** Node 20+, FFmpeg/FFprobe thực thi được, Python 3 `sqlite3` nạp thành công `TOOLS/film-core/migrations/001_runtime.sql` (22 bảng), xác thực schema FilmOS V3.0 & `film-core` V3.1 (gồm test từ chối placeholder), sự hiện diện bridge/preprod-gate, quyền ghi local storage, `validate-kb.mjs`, `sync-skills.mjs --check`, `validate-project-memory.mjs`, và `repo-security-scan.mjs` (0 CRITICAL leaks, 0 cookie/SQLite trong Git).
- **Không false-fail bởi công cụ Android:** `--profile film` bỏ qua có giải trình (`skipped_non_film_checks`) các công cụ `ao`, `adb`, `android_sdk`.
- **Kỷ luật quản trị luật gốc:** Các tệp luật gốc (`AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `.ai/project.yaml`, `.ai/state.json`) **không bị sửa tự ý trong đợt này** và tiếp tục chờ chữ ký Human Pin của Chủ tịch Tony theo `ADR-001`.

### 2.4. Phân Biệt Trạng Thái Triển Khai (`implementation_status`) & Mã Thoát CLI
- 5 mức trạng thái bắt buộc trong mọi báo cáo: `SPEC_ONLY` → `IMPLEMENTED` → `OFFLINE_VERIFIED` → `LIVE_VERIFIED` → `PILOT_ACCEPTED`.
- 4 trạng thái verdict duy nhất: `PASS | FAIL | REVIEW | BLOCKED`, thứ tự ưu tiên tổng hợp **`FAIL > BLOCKED > REVIEW > PASS`**.
- `STALE` chỉ là thuộc tính độ mới của bằng chứng (`evidence_freshness`), tuyệt đối không là verdict thứ 5; evidence bị stale chặn phát hành (`BLOCKED`).
- Check chưa chạy (`execution_status = PENDING`) có `verdict = null`; tổng hợp thiếu check bắt buộc trả `BLOCKED`.
- Check không áp dụng (`applicability = false`) chỉ hợp lệ khi được **policy + manifest authoritative** cho phép (`allowedNaCheckIds` trong `aggregateVerdicts`, bỏ qua hoàn toàn `policy_allows_na` tự khai từ request theo `D01` / `Q346-01`) **và** có `applicability_reason` khác rỗng; **một `verdict = FAIL` hoặc `execution_status = ERROR` không bao giờ bị che thành N/A (`FAIL_MASKED_AS_NA`)**, và N/A trái phép trả `BLOCKED` (`UNAUTHORIZED_NA_OVERRIDE`) mà không tính thỏa mãn `requiredCheckIds`.
- Mã thoát CLI chuẩn: `0 = PASS`, `2 = FAIL`, `3 = REVIEW`, `4 = BLOCKED`, `1 = INTERNAL_ERROR`.

---

## 3. Kiểm Toán Diff Đầy Đủ `F01–F15` (`3c82add` → `67e1ce7`, theo Mục 8.3)

> **Lưu ý kiểm toán:** Bảng dưới đây phân loại **trung thực trên `HEAD 67e1ce7`** (trước khi các PR `U03..U18` được merge). Không có mục nào được ghi `FIXED_VERIFIED` nếu chỉ mới có mã thư viện offline mà chưa nối vào luồng chạy thật hoặc chưa có regression test đóng kín lỗi gốc.

| Mã | Mô tả vấn đề (Baseline `3c82add`) | Phân loại tại `67e1ce7` | Bằng chứng Diff thực tế (`3c82add..67e1ce7`) & Việc còn lại | Task đóng |
| :-: | :--- | :---: | :--- | :-: |
| **F01** | `SHOT_005` yêu cầu 5 Pips, ảnh V2 commit thấy 6 Pips; báo cáo cũ kết luận đạt tuyệt đối. | **`STILL_PRESENT`** | `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` & `FORENSIC_V2_VS_V1_COMPARISON.md` chưa thay đổi (`0` commit). FilmOS V3.0 đã thêm mã `FC_EXTRA_ENTITY` (`OFFLINE_VERIFIED` ở mức contract), chưa có fixture `shot005-count` và chưa thay take/duyệt lại `SHOT_005`. | `U10` |
| **F02** | `local-post-produce-ep01-v2.mjs` đặt `ok = decodeOk && duration >= 175`, gán `shotsVerified` từ số clip conform, exit 0 dù sai runtime. | **`STILL_PRESENT`** | `git log 3c82add..67e1ce7` trên `local-post-produce-ep01-v2.mjs` = `0` commit; còn nguyên lỗi ở `L572`, `L589`, `L625`. | `U03`, `U12` |
| **F03** | `TOOLS/preprod-gate.cjs` trả `ok: true` khi mọi `ffprobe` lỗi; thiếu log không bị chặn. | **`CHANGED_NEEDS_REVIEW`** | Commit `65788f6` đã sửa `probeVideoFile()` thành fail-closed (`L391-421`), thêm đọc mảng `batches` trong `flow_queue_log.json`, thêm `strictV3` chặn thiếu log & `selected_takes.json` (`OFFLINE_VERIFIED`). **Còn thiếu:** mode mặc định không `strictV3` vẫn cho qua khi thiếu log, chưa full-stream decode, chưa tách `BLOCKED` (exit 4) vs `FAIL` (exit 2), chưa kiểm mất audio bắt buộc. | `U03` |
| **F04** | Preprod gate chỉ kiểm đuôi file + dung lượng `>=5KB`, không giải mã ảnh/hash/coverage theo shot. | **`CHANGED_NEEDS_REVIEW`** | Commit `65788f6` đã thêm kiểm header nhị phân PNG/JPEG/WebP `hasValidImageBinaryHeader()` trong `TOOLS/preprod-gate.cjs:51-101` và xây `image-decoder.mjs` + `preprod-semantic.mjs` trong `TOOLS/FilmOS/runtime/`. **Còn thiếu:** `preprod-gate.cjs` chưa giải mã toàn bộ pixel, chưa đối chiếu hash & coverage ref per-shot trên manifest V3.1 mặc định. | `U03`, `U09` |
| **F05** | Batch mất `projectId` khi tạo queue trong `background.js`; `startQueue` chọn tab Flow đầu tiên. | **`STILL_PRESENT`** | `TOOLS/ExtentionVideo/extension/background.js` chưa thay đổi (`0` commit giữa `3c82add..67e1ce7`). | `U05` |
| **F06** | Account hold không đồng nhất giữa HTTP, MCP, popup, autostart, retry, watchdog, đa profile. | **`CHANGED_NEEDS_REVIEW`** | Commit `65788f6` đã bổ sung `readHoldState()` vào MCP `handleToolCall()` ở `TOOLS/ExtentionVideo/bridge/flow-bridge.js:550-553`. **Còn thiếu:** vẫn dùng file JSON rời thay vì bảng SQLite `account_holds` theo `account_id`, chưa chặn ở `background.js` (popup/autostart/watchdog) và `mcpb`, chưa có cooldown-guard/role/audit khi clear hold. | `U06` |
| **F07** | Pre-upload timeout / upload một phần vẫn trả `ok: true`; `run-dual-turbo.mjs` chỉ log rồi chạy tiếp. | **`STILL_PRESENT`** | `background.js` và `TOOLS/run-dual-turbo.mjs` đều `0` commit giữa `3c82add..67e1ce7`. | `U07` |
| **F08** | Bridge dùng một biến `extensionState` & `lastInspect` chung; hai profile ghi đè lẫn nhau. | **`STILL_PRESENT`** | `TOOLS/ExtentionVideo/bridge/flow-bridge.js:30,284,406-409,467` vẫn giữ `let extensionState = null` toàn cục; chưa có bảng `profiles` heartbeat và `command_results` theo `command_id`. | `U08` |
| **F09** | HTTP, MCP và bản đóng gói `mcpb/server/flow-bridge.js` lệch nhau; `mcpb` giữ code cũ riêng. | **`CHANGED_NEEDS_REVIEW`** | `flow-bridge.js` đã đồng bộ thêm `labels`, `referenceImages`, `projectId`, `approvalId`, `reservationId`, `strictV3` ở MCP; `mcpb` mới chỉ vá CORS (`67e1ce7`). `mcpb/server/flow-bridge.js` (250 dòng) vẫn thiếu hoàn toàn `hold`, `referenceImages`, `projectId`, `X-Studio-Bridge-Token` và chưa có script build từ source chuẩn. | `U08` |
| **F10** | Comparator V1/V2 khác resize/ngưỡng/cửa sổ mẫu; hardcode `v1InternalJumpCuts=4`; evidence không gắn hash master. | **`STILL_PRESENT`** | `compare_v2_vs_v1.py`, `analyze_24fps_forensic.py` và báo cáo forensic đều `0` commit giữa `3c82add..67e1ce7`. | `U11` |
| **F11** | Các yêu cầu SOP V3 (`selected_take_id`, fail-closed, policy/evidence, World State) chưa thực thi đủ trên đường chạy thật. | **`CHANGED_NEEDS_REVIEW`** | `65788f6` & `67e1ce7` đã triển khai 12 engine FilmOS V3.0 (`50/50` tests `OFFLINE_VERIFIED`), nhưng các đường chạy live (`flow-bridge.js`, `background.js`, `run-dual-turbo.mjs`, `local-post-produce-ep01-v2.mjs`) chưa gọi chung lõi `film-core` + SQLite. | `U02`–`U15` |
| **F12** | `BRUNO_EP01_V2_PREMIERE.xml` có overlap thiếu `<transitionitem>` và video cuối dừng ở frame `4540` vs sequence `4542`. | **`STILL_PRESENT`** | `local-post-produce-ep01-v2.mjs` và `BRUNO_EP01_V2_PREMIERE.xml` chưa đổi (`0` commit). | `U12` |
| **F13** | Đường dẫn máy cục bộ, 25 shot và điểm chia 3 hồi gắn cứng với máy chủ gốc và EP01. | **`CHANGED_NEEDS_REVIEW`** | `65788f6` đã bỏ đường dẫn cứng trong `flow-bridge.js`, `preprod-gate.cjs`, `flow-ctl.mjs`. **Còn tồn tại** trong `local-post-produce-ep01-v2.mjs` và `run-dual-turbo.mjs`. | `U12`, `U13` |
| **F14** | Voice lock chỉ là mô tả + boolean `voiceCastLocked`, chưa có bằng chứng kiểm định giọng xuyên tập. | **`STILL_PRESENT`** | Chưa có `voice_asset_id` / `lock_method=prompt_only` và luồng kiểm định audio/voice review. | `U10`, `U14` |
| **F15** | `README.md`, `AGENTS.md`, `.ai/project.yaml`, `.ai/state.json` chưa phản ánh profile film; `verify.mjs` đòi ADB/ao. | **`CHANGED_NEEDS_REVIEW`** | `ADR-001` đã lập đề xuất; **`scripts/verify.mjs --profile film`** (`OPS-04`) nay đã **IMPLEMENTED & OFFLINE_VERIFIED** (12/12 PASS không cần ADB/ao). Việc sửa 4 file luật gốc tiếp tục chờ ký duyệt Human Pin để không vi phạm luật bất khả xâm phạm. | `U01` |

### Điểm bảo mật đã hoàn tất tốt giữa `3c82add` → `67e1ce7` (Cần giữ nguyên, không hồi quy)
- Đã loại bỏ toàn bộ `Access-Control-Allow-Origin: *` trên `flow-bridge.js`, `mcpb/server/flow-bridge.js`, `studio/server/index.js`.
- Đã thêm xác thực `X-Studio-Bridge-Token` (`crypto.timingSafeEqual`), pin `FLOW_ALLOWED_EXTENSION_IDS`, và allowlist host tải media chống SSRF.
- Đã có `TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` (0 CRITICAL leaks trên toàn bộ 397 file text theo dõi bởi Git) và đồng bộ 0 drift giữa Canonical KB và `.agents/`/`.claude/` mirrors (`sync-skills.mjs --check`).

---

## 4. Phương Án Bị Từ Chối & Đánh Đổi

| Phương án đã cân nhắc | Lý do từ chối |
| :--- | :--- |
| Thêm gói npm bên ngoài (`better-sqlite3`, `ajv`, `zod`) | Phá vỡ ràng buộc Zero External npm Dependencies và gây lỗi biên dịch native ABI trên máy Windows sạch không có C++ Build Tools. |
| Giả định Node 20 có sẵn `node:sqlite` | Sai sự thật kỹ thuật: máy chạy Node `v20.20.2` không có `node:sqlite`. Dùng Python 3.13 `sqlite3 3.50.4` là giải pháp có sẵn, được kiểm chứng thật. |
| Sao chép bản `flow-core` riêng vào `bridge/mcpb/` | Tái diễn lỗi phân mảnh `F09` khiến bản đóng gói mất guard hold/project/refs. |
| Tự sửa `AGENTS.md` / `README.md` / `.ai/project.yaml` trong U01 | Vi phạm nguyên tắc Human Pin của `ADR-001` và ranh giới quyền ghi Agent 1. Tách `scripts/verify.mjs --profile film` giải quyết ngay `OPS-04` mà vẫn tôn trọng luật gốc. |

---

## 5. Rollback & Kiểm Chứng Bắt Buộc

- **Kiểm chứng ADR-002 / U01–U02 & V3.1.1 Hardening:**
  1. `node --check TOOLS/film-core/contracts/index.mjs`, `node --check scripts/verify.mjs`, `node --check scripts/audit-local-media.mjs`.
  2. Nạp `TOOLS/film-core/migrations/001_runtime.sql` bằng Python `sqlite3` trên DB tạm (WAL + FK ON + nạp lặp 2 lần kiểm tính idempotent + `conn.backup()` kiểm restore + `PRAGMA integrity_check`).
  3. Chạy `node scripts/verify.mjs --profile film`, `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs`, `node scripts/audit-local-media.mjs`, và bộ test offline (`tests/film-core/*.test.mjs`, `TOOLS/FilmOS/tests/*.test.mjs`).
- **Rollback:** Toàn bộ thay đổi nằm trên nhánh phát triển (`feat/v31-hardening-integration-f01-f14`) trong `TOOLS/film-core/`, `.github/workflows/film-core-ci.yml`, `scripts/audit-local-media.mjs`, `Docs/Film/`, và nhánh `--profile film` cô lập trong `scripts/verify.mjs`; có thể `git revert` sạch sẽ không ảnh hưởng quy trình phần mềm mặc định.

---

## 6. Phụ Lục V3.1.1 — Ma Trận Toolchain Hỗ Trợ (Đợt C #7), Đóng 14 Lỗi Tích Hợp (`F01–F14` hậu `7b54ab8`) & Tính Tái Lập Git Sạch

> **Phân biệt phạm vi rõ ràng:** Mục 3 ở trên lưu trữ kiểm toán lịch sử `F01–F15` giữa `3c82add` → `67e1ce7`. Mục 6 dưới đây ghi nhận đợt siết tích hợp **V3.1.1** đóng 14 phát hiện tích hợp (`F01–F14`) và 7 ca tái lập Git sạch nêu trong báo cáo kiểm tra độc lập tại commit `7b54ab878b270b5a1ba5bc2799340acf2cd3a999` (`2026-12-06`).

### 6.1. Ma Trận Toolchain Hỗ Trợ Chính Thức (Đợt C #7)

| Thành phần | Yêu cầu tối thiểu | Môi trường Windows đã đo trực tiếp | Mục tiêu Linux CI (`.github/workflows/film-core-ci.yml`) | Ghi chú tương thích & portable |
| :--- | :---: | :--- | :--- | :--- |
| **Node.js** | **`>=20.x`** | `v20.20.2` (x64, zero external npm packages) | `ubuntu-latest` matrix **`20`**, **`24`** | Thuần ESM/CJS chuẩn Node (`node:test`, `node:crypto`, `node:http`); không phụ thuộc native addon. |
| **Python 3 + `sqlite3`** | **`>=3.12`** (`sqlite3 >=3.35`) | Python `3.13.17` (`SQLite 3.50.4`) | Python **`3.12`** (`sqlite3 >=3.35`; kiểm thử độc lập đã xác nhận `3.12.16` / SQLite `3.53.1`) | Yêu cầu `WAL`, `PRAGMA synchronous = FULL`, `PRAGMA foreign_keys = ON`, `BEGIN IMMEDIATE`, `conn.backup()`. |
| **FFmpeg / FFprobe** | **`7.1.5+ / 8.x`** *(yêu cầu reassert constant-FPS trước `xfade` — `D08`)* | FFmpeg `N-129410` (`libx264`, `aac`, `xfade`, `acrossfade`, `loudnorm`) | Remote CI đã chạy trên `3461194` (`ubuntu-latest`, FFmpeg `8.0.1-3ubuntu2`, Node `20.20.2`/`24.22.3`: `91/91 film-core + 50/50 FilmOS` PASS); kiểm độc lập Linux FFmpeg `7.1.5` lộ lỗi `Parsed_xfade_16` (`current rate of 1/0 is invalid`) nếu không reassert `fps=` sau `setpts` (`D08`). | Mọi fixture BT.709 gắn tường minh `setparams` / `x264-params` (`colorprim=bt709:transfer=bt709:colormatrix=bt709`), và mọi nhánh `xfade` phải bảo toàn/reassert constant-FPS (24fps, `24000/1001`, chuỗi nhiều transition) để tương thích đồng thời FFmpeg `7.1.5` và `8.x`. |

### 6.2. Tóm Tắt Đóng 14 Nhóm Lỗi Tích Hợp V3.1.1 (`F01–F14` hậu `7b54ab8`)

| Nhóm | Phạm vi module | Quyết định kiến trúc & cơ chế đóng kín V3.1.1 |
| :---: | :--- | :--- |
| **`F01–F03`** | `quality/cli.mjs`, `quality/release-gate.mjs`, `quality/checks/semantic.mjs` | **Khóa policy & provenance bất biến:** CLI `--policy` là nguồn tin cậy duy nhất (cấm JSON đầu vào ghi đè `payload.policy`); mọi QA check bắt buộc khớp `episode_id`, `take_id`, `subject_hash`, `policy_hash`, giải quyết artifact tồn tại thật trên đĩa kèm hash thực, thiếu bằng chứng freshness trả `BLOCKED`, tuyệt đối không mượn approval master làm approval từng take (`F02`); duyệt nghe thoại (`voice listening review`) yêu cầu phiên xác thực tin cậy gắn `audio/master hash` & revision (`F03`), giữ `REVIEW` nếu chỉ có trường tự khai. |
| **`F04–F09`** | `bridge/flow-bridge.js`, `extension/background.js`, `runtime/{job-service,account-policy}.cjs`, `finance/cost-ledger.mjs` | **Đóng kín chuỗi upload → admission → submit → ngân sách:** Pre-upload ghi receipt xác minh (`POST /assets/upload-receipt` & `/command-result`) cập nhật SQLite và chuyển `WAIT_ASSETS -> READY` (`F04`); extension bắt buộc pause fail-closed khi `BRIDGE_UNREACHABLE`, cấm fallback gửi job không có lease/grant/journal (`F05`); tạo batch và toàn bộ jobs trong một transaction nguyên tử duy nhất, không public batch dở (`F06`); tính byte-fingerprint SHA-256/revision của `referenceImages` trước bước idempotency để phát hiện `IDEMPOTENCY_CONFLICT` khi nội dung file đổi cùng đường dẫn (`F07`); `max_concurrency` định nghĩa rõ trên toàn bộ operation đang chạy hoặc chưa đối soát (`LEASED`, `SUBMITTING`, `SUBMITTED`, `GENERATING`, `UNKNOWN`) (`F08`); `ACTUAL` chỉ có credits (`actual_amount=null`) bảo toàn monetary exposure cho tới khi xác minh số tiền thực/zero-charge/release, và nối nguyên tử `CostLedgerService` reservation vào `requestSubmitGrant` (`F09`). |
| **`F10–F14`** | `postprod/{render,nle-export,media-validator}.mjs`, `series/index.mjs` | **Đồng nhất hậu kỳ, CAS DB & giải mã pixel thực:** Render master thực thi trực tiếp `xfade` / `acrossfade` từ EDL và xuất trường `bus_provenance` trung thực cho các audio stems (`F10`); hỗ trợ tường minh `nleSourceMode: 'conformed' \| 'original'` với trim & SHA-256 đồng bộ chính xác từng tệp giao (`F11`); tổng hợp verdict hậu kỳ fail-closed, lỗi xuất NLE không bao giờ trả `PASS` (`F12`); `SeriesManager` thực hiện compare-and-swap (CAS) revision ngay trong SQLite `BEGIN IMMEDIATE` chống ghi đè đa instance (`F13`); `media-validator.mjs` giải mã pixel thực cho WebP/JPEG, chặn mọi tệp chỉ có header VP8X rỗng bitstream (`F14`). |

### 6.3. Tách Bạch Clean-Checkout CI, `SEC01` & Ranh Giới Trung Thực

- **Sửa `SEC01` trên clean checkout:** `TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` luôn chạy `git check-ignore --no-index -q RESOURES/probe.json` (kèm fallback đọc `.gitignore` khi ngoài git worktree) độc lập với sự tồn tại của thư mục `RESOURES/` trên đĩa.
- **Tách audit media cục bộ ngoài Git:** `scripts/audit-local-media.mjs` gom riêng 3 tập dữ liệu untracked (`PROJECTS/flow-pilot-ep01/clips/*.mp4`, `PROJECTS/bruno-ep01-full-3min/v2_master/clips/*.mp4`, `TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl`), báo trung thực `local_media_mode` (`POPULATED_LOCAL_DISK | CLEAN_GIT_CHECKOUT`), thoát `0` khi sạch/đạt kỳ vọng và thoát `4` (`BLOCKED`) nếu truyền `--require-local-media` trên checkout sạch.
- **Workflow CI offline thực tế:** `.github/workflows/film-core-ci.yml` (`ubuntu-latest`, Node `20`/`24`, Python `3.12`, FFmpeg, `permissions: contents: read`, `FLOW_ENFORCE_MONEY_GATE: '1'`, không secret/API trả phí). Tại commit `3461194`, remote GitHub Actions (`runs/47632433799`) đã chạy thật và xanh trên FFmpeg `8.0.1-3ubuntu2` (`91/91 film-core + 50/50 FilmOS` trên cả Node `20.20.2` và `24.22.3`).
- **Ranh giới công bố trung thực (Scope Lock bất biến):** Phạm vi xác minh hiện tại là **`OFFLINE_VERIFIED`** (và `REMOTE_CI_VERIFIED` ở commit `3461194` trên Ubuntu FFmpeg `8.0.1`); **`macos_support: NOT_TESTED`**; **`nle_import_status: XML_GENERATED_UNVERIFIED`**; **`U19` pilot 3 tập live & `SHOT_005` paid retake vẫn là `SPEC_ONLY` / `NOT_RUN`**.

---

## 7. Phụ Lục V3.2 / V3.3 — Đóng 10 Hạng Mục Hậu Kiểm `3461194` (`D01–D10`), Vision/Audio QC, 3-Bus Mixer, Novel-to-Film & Studio Web UI

Kiểm toán độc lập commit `3461194` (`2026-12-06`) ghi nhận tiến bộ thực của V3.1.1 đồng thời chỉ ra 10 hạng mục cần đóng (`D01–D10`, ưu tiên `P0` cho `D01–D05` và `P1` cho `D06–D10`) cùng khoảng trống chưa triển khai pipeline Novel-to-Film của đặc tả V3.2:

| Mã | Nhóm phát hiện (`3461194`) | Kiến trúc khắc phục V3.2 / V3.3 |
| :-: | :--- | :--- |
| **D01** | `Q346-01` (CRITICAL): Request tự khai `policy_allows_na=true` bỏ required checks & che `FAIL` thành `PASS`. | `TOOLS/film-core/contracts/index.mjs`: `aggregateVerdicts` nhận `allowedNaCheckIds` authoritative từ policy + manifest (`computeAllowedNaCheckIds`), bỏ qua hoàn toàn `check.policy_allows_na` khi chế độ authoritative bật; `FAIL` và `ERROR` kiểm trước mọi nhánh N/A (`FAIL_MASKED_AS_NA`, `ERROR_MASKED_AS_NA`); N/A trái phép trả `BLOCKED` (`UNAUTHORIZED_NA_OVERRIDE`) và không cộng vào `seenCheckIds`; bảo toàn đủ `blocking_reasons`. |
| **D02** | `Q346-02/03` (HIGH): Thiếu coverage QA theo từng selected take, bỏ qua schema validation QAResult, alias `take_id` đè `selected_take_id`, take không resolve bytes, approval take thiếu actor/scope binding. | `TOOLS/film-core/quality/release-gate.mjs`: ưu tiên canonical `selected_take_id` (xung đột alias trả `BLOCKED`), bắt buộc resolve bytes/registry từng selected take, validate schema mọi `QAResult` trước aggregation, kiểm coverage theo `(check_id, subject_scope, shot_id/take_id)`, siết actor/scope/episode/policy/QC revision cho take approval và binding `priorQaRun`. |
| **D03** | `R346-01/06` (P1/P2): Remote `submit_job` thiếu `jobId` bỏ qua lifecycle/budget; `/pending` giao legacy batch `QUEUED` thiếu jobs. | `TOOLS/ExtentionVideo/` + `runtime/`: mọi submit trả phí bắt buộc có durable job/lease/grant trước khi click; chặn/quarantine legacy batch dở ngay tại `/pending` và startup recovery. |
| **D04** | `R346-04/05` (P1): `ACTUAL` trạng thái `PENDING` đóng toàn bộ reservation và báo verified 100%; auto-reserve tái dùng reservation đã `RELEASE` và `beginSubmit` không chặn. | `TOOLS/film-core/finance/` + `runtime/job-service.cjs`: dùng chung 1 validator finality (`INCREMENTAL`/`CUMULATIVE`, chỉ đóng exposure khi `FINAL`/verified) và kiểm reservation `OPEN` đúng scope/intent nguyên tử tại cả explicit, auto-reserve và `beginSubmit`. |
| **D05** | `R346-03` (P1): `UNKNOWN -> REVIEW_REQUIRED` với `evidence=[]` nhả slot `max_concurrency` dù `reconciled=false`. | `TOOLS/film-core/runtime/{account-policy,reconcile,job-service}.cjs`: giữ slot & exposure cho `REVIEW_REQUIRED`/`BLOCKED` khi `may_have_submitted` chưa có bằng chứng terminal hoặc quyết định hợp lệ. |
| **D06** | `R346-02` (P1): Tên ảnh cũ trong gallery gắn requested SHA-256 của ảnh mới thành receipt `READY`. | `TOOLS/ExtentionVideo/` + `runtime/asset-service.cjs`: không sao chép requested SHA làm observed SHA chỉ theo filename; yêu cầu chứng cứ revision/bytes gắn operation upload thật. |
| **D07** | `F14` Preprod Gap (P1): `preprod-gate.cjs` dùng header-only validator nên 6KB fake `RIFF/WEBP/VP8X` vẫn `PASS`. | `TOOLS/preprod-gate.cjs`: đồng nhất giải mã thực (PNG IEEE 802.3 CRC32 + `zlib.inflateSync` + scanline filter `0..4`; WebP yêu cầu bitstream `VP8 `/`VP8L`/`ANMF` + FFmpeg 1-frame pixel decode; JPEG SOI/SOF/SOS/scan/EOI + FFmpeg 1-frame pixel decode; thiếu FFmpeg fail-closed `toolMissing: true` / `BLOCKED`). Ảnh giả trả `ok: false`, `verdict: 'FAIL'`, `exit_code: 2`, `code: 'PREPROD_INVALID_IMAGE_ASSET'`. |
| **D08** | FFmpeg `7.1.5` `xfade` lỗi `current rate of 1/0 is invalid` (P1). | `TOOLS/film-core/postprod/render.mjs`: reassert constant-FPS (`fps=...`) sát `xfade` sau `setpts`, hỗ trợ cả `24/1`, `24000/1001` và chuỗi nhiều transition; công bố trung thực yêu cầu toolchain FFmpeg `7.1.5` + `8.x`. |
| **D09** | Supplied stems không đồng bộ bản mix master/reference & lệch sample padding (P1). | `TOOLS/film-core/postprod/render.mjs`: hợp đồng 3-Bus Audio Mixer (`dialogue`, `ambience`, `music`) routing nhất quán vào master/reference hoặc gắn nhãn phạm vi trung thực khi dựng tay, kiểm soát delay/padding mẫu âm thanh. |
| **D10** | `recordObservedCandidate` mất dữ liệu & lệch series/episode khi 2 process ghi đồng thời (P1). | `TOOLS/film-core/series/index.mjs`: ghi observation nguyên tử trong 1 transaction có CAS revision cho cả episode + series, trả conflict khi revision lệch và chỉ cập nhật cache sau commit. |
| **V3.2 Novel-to-Film** | Audit §E: chưa có module/contract/CLI chuyển thể tiểu thuyết. | `TOOLS/film-core/contracts/adaptation-v1.schema.json` + `TOOLS/film-core/adaptation/index.mjs` + lệnh CLI V3.2 (`source-import`, `story-analyze`, `adaptation-plan`, `screenplay-compile`): pipeline offline 100% deterministic (`SourceWork` → `StoryGraph` + `KnowledgeFact` → `AdaptationBrief` `CLOSE/BALANCED/FREE` → Fountain `ScreenplayPack` + `ShotPlan` + `AdaptationBinding` → `SourceRebaseImpact`). |
| **V3.2 QC & V3.3 Studio** | Mở rộng kiểm định hình/âm & giao diện vận hành cục bộ. | Vision/Audio QC offline detectors (khung hình, độ trôi màu/bố cục, kiểm âm 3-bus) và V3.3 Studio Web UI cục bộ phục vụ duyệt take/timeline/adaptation offline (**không** tự chạy generation trả phí hay tự phát hành). |
