# ADR-002: Kiến Trúc `TOOLS/film-core/`, Chiến Lược SQLite Driver, Profile `FILM` (`U01`) & Kiểm Toán Diff `F01–F15` (`3c82add` → `67e1ce7`)

- **ADR ID:** `ADR-002`
- **Trạng thái:** **`PROPOSED / IMPLEMENTED & OFFLINE_VERIFIED (U01–U18 implemented; Round 2 remediation closing MAJ-01/MIN-01; U19 live pilot = SPEC_ONLY / NOT_RUN; root governance edits gated on Human Pin)`**
- **Ngày lập:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Nhánh làm việc:** `feat/sop-v3-filmos-runtime`
- **Baseline đối chiếu:** `3c82add7bc109f3fe34e94d6eaf3e8986c5a63fd` (`2026-12-05`) → **HEAD hiện hành:** `67e1ce7` (`2026-12-06`)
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
- **Quyết định:** Tạo không gian lõi **`TOOLS/film-core/`** chạy cùng tiến trình trên một host (zero external npm packages, pure Node.js v20 ESM `.mjs` / CJS `.cjs` + Python 3 `sqlite3` bridge khi cần), gồm 7 phân hệ module:
  - `TOOLS/film-core/contracts/` — **`OFFLINE_VERIFIED`** (8 JSON Schema Draft-07 + `index.mjs` validator, canonical SHA-256, verdict aggregator `FAIL > BLOCKED > REVIEW > PASS`, exit codes `0/2/3/4/1`, 14 core `RUNTIME_ERROR_CODES` + 8 extended operational codes = 22 `ALL_RUNTIME_ERROR_CODES` khớp `runtime.schema.json`).
  - `TOOLS/film-core/migrations/` — **`OFFLINE_VERIFIED`** (`001_runtime.sql` là Single Source of Truth gồm đủ 22 bảng, toàn bộ cột runtime/finance/series/QA bản địa — 0 cột vá ngầm side-band, FK, CHECK constraints, indexes, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`, `PRAGMA foreign_keys = ON`).
  - `TOOLS/film-core/runtime/` — **`IMPLEMENTED`** *(chờ xác nhận Round 2 sau vá `CRIT-03`/`MAJ-01`/`MAJ-04`)* (Owner: Agent 2 — `U04..U08`, `U13`, `U15`).
  - `TOOLS/film-core/quality/` — **`IMPLEMENTED`** *(chờ xác nhận Round 2 sau vá `CRIT-01`/`CRIT-02`/`CRIT-04`/`MAJ-02`)* (Owner: Agent 3 / Film QA — `U03`, `U09..U11`).
  - `TOOLS/film-core/postprod/` — **`IMPLEMENTED`** *(chờ xác nhận Round 2; `nle_import_status: XML_GENERATED_UNVERIFIED`)* (Owner: Agent 3 — `U03`, `U12`, `U13`).
  - `TOOLS/film-core/series/` — **`IMPLEMENTED`** *(chờ xác nhận Round 2)* (Owner: Agent 3 — `U14`, `U18`).
  - `TOOLS/film-core/finance/` — **`IMPLEMENTED`** *(chờ xác nhận Round 2)* (Owner: Agent 2 — `U15`).
  - `U19` (3-episode live pilot) — **`SPEC_ONLY` / `NOT_RUN`**; `macos_support: NOT_TESTED`; `nle_import_status: XML_GENERATED_UNVERIFIED`.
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
- Check không áp dụng (`applicability = false`) bắt buộc có `applicability_reason` khác rỗng **và** `policy_allows_na = true`; nếu không, tổng hợp chặn cứng `BLOCKED`.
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

- **Kiểm chứng ADR-002 / U01–U02:**
  1. `node --check TOOLS/film-core/contracts/index.mjs` và `node --check scripts/verify.mjs`.
  2. Nạp `TOOLS/film-core/migrations/001_runtime.sql` bằng Python `sqlite3` trên DB tạm (WAL + FK ON + nạp lặp 2 lần kiểm tính idempotent + `conn.backup()` kiểm restore + `PRAGMA integrity_check`).
  3. Chạy `node scripts/verify.mjs --profile film` đạt `PASS` (không fail vì thiếu `ao`/`adb`) và giữ nguyên hành vi mặc định `node scripts/verify.mjs`.
- **Rollback:** Toàn bộ thay đổi nằm trên nhánh `feat/sop-v3-filmos-runtime` trong thư mục mới `TOOLS/film-core/`, `Docs/Film/`, và nhánh `--profile film` cô lập trong `scripts/verify.mjs`; có thể `git revert` sạch sẽ không ảnh hưởng `TOOLS/FilmOS/` hay quy trình phần mềm mặc định.
