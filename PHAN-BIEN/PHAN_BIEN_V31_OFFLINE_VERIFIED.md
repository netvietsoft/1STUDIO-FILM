# PHẢN BIỆN ĐỐI KHÁNG ĐỘC LẬP — 1STUDIO FILM PRODUCTION ENGINE V3.1 (ROUND 1 → ROUND 2 → ROUND 3 FINAL SIGN-OFF)

- **Kiểm định viên độc lập:** Agent 13 (`V3.1 Independent Adversary Red-Team Auditor`)
- **Nhánh kiểm định:** `feat/sop-v3-filmos-runtime` (Base HEAD: `67e1ce79faa1a3bf0b1e4401f23663203501e81a`)
- **Ngày thẩm định:** Round 1: `2026-12-06` · Round 2 (Wave 4): `2026-12-06` · **Round 3 Final Sign-Off (Wave 5): `2026-12-06`**
- **Tài liệu chuẩn đối chiếu:** `1STUDIO_FILM_TAI_LIEU_NANG_CAP_TIEP_V3_1_2026-12-06.txt` (`1,064` dòng — đọc 100%)
- **Chi phí thực tế:** **`$0` / `0 credits`** (100% kiểm định offline, read-only probes trong `os.tmpdir()` tự dọn sạch)
- **Tách bạch nhiệm vụ (Separation of Duties):** **0 dòng production code và 0 dòng test file bị Agent 13 chỉnh sửa** xuyên suốt cả 3 vòng thẩm định. Chỉ cập nhật 2 tệp báo cáo được phép: tệp này và [`AGENT-BAO-CAO/Agent_13-REVIEWER_V31_bao-cao.md`](../AGENT-BAO-CAO/Agent_13-REVIEWER_V31_bao-cao.md).

---

## 0. PHÁN QUYẾT CUỐI CÙNG — ROUND 3 FINAL SIGN-OFF (WAVE 5 — `2026-12-06`)

> **FINAL VERDICT (ROUND 3 SIGN-OFF): `VERIFIED_OFFLINE_ACCEPTED` (`0 CRITICAL`, `0 MAJOR`, `0 MINOR`)**
> - **Đóng triệt để toàn bộ chuỗi phản biện 3 vòng:**
>   - Round 1: `NEEDS_REMEDIATION` (`4 CRITICAL`, `4 MAJOR`, `3 MINOR`).
>   - Round 2: `NEEDS_REMEDIATION` (`9/11` nhóm đóng hoàn toàn; bắt thêm `2` lỗi `CRITICAL` phẫu thuật `R2-CRIT-01` & `R2-CRIT-02`).
>   - **Round 3 (Verified Live):** Cả **`R2-CRIT-01`** (live `mcpb/server/flow-bridge.js` `/push` kèm ảnh thật → `WAIT_ASSETS`, `required_assets.length === 1`, khớp SHA-256 đĩa; thiếu file trả HTTP `400 REFERENCE_FILE_NOT_FOUND`) và **`R2-CRIT-02`** (cả `quality/cli.mjs` & `cli.mjs` chặn toàn bộ JSON giả mạo `caller_identity`/`trustedAuthContext`/`auth_token_verified` & chữ ký HMAC hỏng/lệch session với `exit 2, FAIL, FORGED_HUMAN_APPROVAL, release_manifest: null`, đồng thời vượt qua đúng `exit 0, PASS` khi có `FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof` hợp lệ) đều **ĐÃ ĐÓNG 100%**.
> - **Bằng chứng xác minh độc lập cuối cùng (xem Mục 9):** **`121 / 121` bài test tự động PASS** (`71/71` `tests/film-core/*.test.mjs` gồm `REDTEAM-RT-05` & `REDTEAM-QA-04` + `50/50` FilmOS/Security, `0 FAIL, 0 SKIP`), **`6 / 6` cổng quản trị `EXIT=0`** (`build-mcpb.cjs --check` khớp 100% SHA-256 `01a0df3e...d84c`, `verify.mjs --profile film` `12/12 PASS`), **`0` tệp `.sqlite` tồn dư trong repo**, SHA-256 `sop_v3_t01_t25.test.mjs` bất biến 100% (`2f6bb3cc...12c3a1`), và **`0` tuyên bố gian dối**.
> - **Ranh giới trung thực bắt buộc (Scope Lock):** Dấu **`VERIFIED_OFFLINE_ACCEPTED`** **CHỈ** xác nhận mức **`OFFLINE_VERIFIED`** (`$0` chi phí). **KHÔNG** tuyên bố `PILOT_ACCEPTED`, `LIVE_VERIFIED`, `NLE_VERIFIED`, hay `macOS SUPPORTED` (`U19: SPEC_ONLY / NOT_RUN`, `macos_support: NOT_TESTED`, `nle_import_status: XML_GENERATED_UNVERIFIED`).

---

## 1. PHÁN QUYẾT ĐỐI KHÁNG TỔNG THỂ (ROUND 1)

> **ROUND 1 VERDICT: `NEEDS_REMEDIATION` (TỪ CHỐI CẤP DẤU `VERIFIED_OFFLINE_ACCEPTED`)**
> - **Thống kê phát hiện đã chứng minh bằng chạy thật (Read-Only Red-Team Probes):**
>   - **`CRITICAL`: `4` nhóm lỗi chí mạng** (`CRIT-01` → `CRIT-04`) — gồm lỗ hổng **fail-open** tại `release-gate.mjs` (lọt `REJECTED`, `STALE`, `ERROR`, `N/A` không hợp lệ, `shots: []`, giả mạo phê duyệt người dùng), **đứt gãy hợp đồng 5/5 schema** giữa Agent 1 và Agent 3 (kèm lỗi mất `source_in_frames`/`resolution` trong `edl-compiler.mjs`), **đứt gãy nối dây Extension ↔ SQLite Runtime + bế tắc định tuyến `default_project` + vượt rào Hold + lỗi Auth Token 401** giữa `flow-bridge.js` và `background.js`, và **sai lệch SHA-256 ngay trong Golden Fixture `SHOT_005`**.
>   - **`MAJOR`: `4` nhóm lỗi nghiêm trọng** (`MAJ-01` → `MAJ-04`) — gồm **lệch hợp đồng Agent 2 + 31 cột vá ngầm thiếu trong `001_runtime.sql` + `PRAGMA synchronous = NORMAL`**, cụm lỗi fail-open ở `semantic.mjs`/`release-gate.mjs`/`edl-compiler.mjs`/`media-validator.mjs`/`technical.py`/`series/index.mjs`, **`TOOLS/preprod-gate.cjs` bị bỏ quên ở entrypoint mặc định**, và 5 lỗi logic vận hành trong `background.js`/`command-service.cjs`/`flow-bridge.js`.
>   - **`MINOR`: `3` nhóm lỗi cần hoàn thiện** (`MIN-01` → `MIN-03`) — lệch biến môi trường & trạng thái `SPEC_ONLY` trong `Docs/Film/*.md`, thiếu bộ lọc & chỉ số BO trong `cli.mjs dashboard`, và vài edge-case nhỏ.
> - **Điều kiện cấp `VERIFIED_OFFLINE_ACCEPTED` ở Round 2:** Bắt buộc đóng **`0 CRITICAL` và `0 MAJOR`** (đồng thời khóa toàn bộ kịch bản red-team dưới đây bằng unit/integration test tự động mà không sửa tệp test bất biến `sop_v3_t01_t25.test.mjs`).

---

## 2. XÁC MINH QUẢN TRỊ & TÍNH TOÀN VẸN TỆP CẤM (`GOVERNANCE & INTEGRITY`)

### 2.1. Kiểm tra Git & Tệp Cấm Sửa
- **Nhánh & Commit:** `feat/sop-v3-filmos-runtime` @ `67e1ce79faa1a3bf0b1e4401f23663203501e81a` (`0` thay đổi trên `main`).
- **Tệp theo dõi (`git diff --name-only 67e1ce7`, đúng 11 tệp):**
  `FORENSIC_V2_VS_V1_COMPARISON.md`, `compare_v2_vs_v1.py`, `local-post-produce-ep01-v2.mjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json`, `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js`, `TOOLS/ExtentionVideo/studio/server/schema.sql`, `TOOLS/flow-ctl.mjs`, `TOOLS/run-dual-turbo.mjs`, `scripts/verify.mjs`.
- **Tệp cấm sửa — Xác minh `0` chỉnh sửa:** `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `main`, và [`TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`](../TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs).
- **SHA-256 `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`:**
  `2f6bb3cc294081e77f65e514b47afe4b5b2dd075c5d9820ff7168da49612c3a1` — **KHỚP TUYỆT ĐỐI 100%** (không đổi 1 byte nào so với bản khóa S0).

### 2.2. Bảng Kết Quả Chạy Thực Tế Các Cổng Kiểm Định (`Read-Only`)

| # | Lệnh kiểm định chạy trực tiếp | Exit Code | Kết quả thực tế quan sát | Đánh giá |
| :-: | :--- | :---: | :--- | :---: |
| 1 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | `ok: true`, `critical_count: 0`, `high_count: 20` (advisory), `tracked_cookie_files: []`, `tracked_sqlite_files: []` | **PASS** |
| 2 | `node scripts/verify.mjs --profile film` | `0` | `overall_status: "PASS"`, `12/12` passed, `0` fail (`ao`/`adb`/`android_sdk` bỏ qua đúng chuẩn `OPS-04`) | **PASS** |
| 3 | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | `0` | `ok: true`, `canonical_sha256: "5dcb309d567de93a81cd28275e6591fa77812db8e9134f8e53fc3193d8e259a5"`, `build_id: "mcpb-5dcb309d567d"`, `errors: []` | **PASS** |
| 4 | `node TOOLS/film-knowledge/validate-kb.mjs` | `0` | `ok=true sources=6 evidence=8 claims=12 models=4 tools=6 rights=6 rules=10 crosswalk=19 errors=0 warnings=0` | **PASS** |
| 5 | `node TOOLS/film-knowledge/sync-skills.mjs --check` | `0` | `status=IN_SYNC canonical=19 checks=29 drifted=0 missing=0` | **PASS** |
| 6 | `node scripts/validate-project-memory.mjs` | `0` | `status: "PASS"`, `30 ERR`, `32 ACQ`, `errors: []` | **PASS** |
| 7 | `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs` | `0` | `50/50 PASS`, `0 FAIL` | **PASS** |
| 8 | `node TOOLS/film-core/cli.mjs doctor --dry-run --no-probe-encoders` | `0` | `verdict: "PASS"`, `macos_support: "NOT_TESTED"`, `mutations_performed: 0` | **PASS** |
| 9 | `node TOOLS/film-core/cli.mjs import-ep01 --dry-run` | `3` | `verdict: "REVIEW"`, `import_status: "IMPORTED_UNVERIFIED"`, `auto_approved: false`, `takes_approved: 0` | **PASS** |
| 10 | `node TOOLS/film-core/cli.mjs migrate/dashboard/cost-report/backup/restore` (DB tạm) | `0` | SQLite 3.50.4 WAL, `integrity_check: "ok"`, `foreign_key_violations: []` | **PASS** |

> **Nhận xét đối kháng quan trọng:** Tất cả 10 lệnh trên đều ra `EXIT=0` **nhưng vẫn bỏ lọt 4 lỗi CRITICAL và 4 lỗi MAJOR** vì chưa có bài kiểm tra khớp nối chéo hợp đồng (`validateV31Contract`), chưa kiểm tra các ca biên đối kháng (forged/rejected/stale approval, PNG IDAT giả, `default_project`, hold bypass trên `submit_job`, `001_runtime.sql` thuần không qua side-band `ENSURE_COLUMNS`), và chưa kiểm tra entrypoint mặc định của `preprod-gate.cjs`.

---

## 3. MA TRẬN KIỂM ĐỊNH ĐỐI KHÁNG `F01–F15` (SPEC V3.1 §1.2)

| Mã | Lỗi nền tảng (Spec V3.1) | Trạng thái Round 1 | Bằng chứng đối kháng (`file:line` & kết quả probe thực tế) | Liên kết lỗi |
| :-: | :--- | :---: | :--- | :---: |
| **`F01`** | Forensic cũ chấm `10/10 PASS` dù `SHOT_005` có 6 Pips; báo cáo tự mãn | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `FORENSIC_V2_VS_V1_COMPARISON.md` đã rút lại 10/10 PASS; `semantic.mjs:96-152` khóa cứng không cho override 6 Pips thành `PASS`. **TUY NHIÊN:** (1) `tests/film-core/fixtures/shot005-count/fixture.json:63,78` & `FORENSIC_V2_VS_V1_COMPARISON.md:51` ghi sai SHA-256 ảnh `key_005_pips_plot.jpg` (`f3e9c60` thay vì `f3e5960`) khiến `ArtifactResolver` chặn `ARTIFACT_HASH_MISMATCH`; (2) `semantic.mjs:86` vẫn fail-open thành `PASS` khi `observations: []` + `reviewVerdict: PASS`! | `CRIT-04`, `MAJ-02` |
| **`F02`** | `FORENSIC_V2_VS_V1_COMPARISON.md` tự viết `"Tony approved"` & hardcode `v1InternalJumpCuts=4`, `E:\` | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `compare_v2_vs_v1.py` sạch `E:\` và `v1InternalJumpCuts=4`, gọi `technical.py` & gắn cờ `INCOMPARABLE_CONFIG`; `FORENSIC_V2_VS_V1_COMPARISON.md` không còn claim giả. **TUY NHIÊN:** `release-gate.mjs:82-94` (anti-spoof guard) vẫn bị lách dễ dàng bằng JSON tự điền `auth_source: "authenticated_human_session"` + `session_id` giả HOẶC chuỗi tiếng Việt `"Tony đã duyệt"` với `actor_type: "agent"`! | `CRIT-01` |
| **`F03`** | Hậu kỳ chỉ báo `shotsVerified` / đếm clip, không kiểm chất lượng ngữ nghĩa, không phát hiện mất âm thanh | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `local-post-produce-ep01-v2.mjs` đã bỏ `shotsVerified`, sạch `E:\`, không `exit 0` khi non-PASS; `media-validator.mjs` bắt clip 0-byte & thiếu audio. **TUY NHIÊN:** (1) `TOOLS/preprod-gate.cjs` (entrypoint mặc định `flow-ctl.mjs postprod-check`) chưa được cập nhật (`ok: true` khi thiếu audio, thiếu log, chưa strict decode); (2) `release-gate.mjs:226-230` mặc định `null` verdict thành `'PASS'` trong `computeTruthfulShotCounters`! | `MAJ-02`, `MAJ-03` |
| **`F04`** | Đánh tráo `PASS`/`FAIL`/`REVIEW`/`BLOCKED`; `exit 0` khi chưa đạt | **`STILL_PRESENT` (TẠI `release-gate.mjs` & `preprod-gate.cjs`)** | `release-gate.mjs` trả **`PASS` (`exit 0`)** cho: (a) bản ghi `decision: "REJECTED"` đi cùng `APPROVED`; (b) QA check có `evidence_freshness: "STALE"`, `execution_status: "ERROR"`, hoặc `applicability: false` mà `policy_allows_na: false`; (c) episode rỗng `shots: []`. Ngoài ra `semantic.mjs:400-411` biến `silent_intentional` (`applicability: false`) thành `verdict: "PASS"` trái Luật §2.4; `technical.py:640-644` phát `PENDING + BLOCKED`. | `CRIT-01`, `CRIT-02`, `MAJ-03` |
| **`F05`** | Mất `projectId`, `accountId` ở `replaceQueue`; `findOrOpenFlowTab` chọn nhầm tab | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `background.js:1977-1991` đã lưu `projectId`/`providerProjectId`/`accountId` trên queue và sửa regex URL. **TUY NHIÊN:** `flow-bridge.js:295,388` gán mặc định `projectId = 'default_project'` (`providerProjectId: null`) khiến `background.js:1961-1968` lấy `targetBatchProj = 'default_project'` → bỏ qua mọi tab Flow khi auto-poll và mở URL không tồn tại `/project/default_project` khi kéo tay! Ngoài ra `open_project` bị deadlock tại `background.js:1536-1544`. | `CRIT-03`, `MAJ-04` |
| **`F06`** | `preuploadAssetsBatch` trả `ok: true` khi timeout, rớt batch dư (`N % batchSize === 1`), âm thầm `slice(0,3)` | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | Đã sửa timeout trả `ok: false`, sửa chia batch dư không rớt file cuối, bỏ `slice(0,3)` âm thầm, `run-dual-turbo.mjs` dừng cứng `exit 2` khi preupload lỗi. **TUY NHIÊN:** (1) `background.js:814-822,521` khớp ảnh đã tải bằng chuỗi con tên tệp (`t.includes(fn) \|\| t.includes(stem)`), không đối chiếu SHA-256/`AssetService` → trùng sai `pip.png` vs `pips_group.png` và tái dùng nhầm ảnh cũ khi sửa nội dung cùng tên (`RT-09`); (2) `flow-bridge.js:462-480` không truyền `referenceImages` vào `required_assets` của `generation_jobs`! | `CRIT-03`, `MAJ-04` |
| **`F07`** | Trạng thái cầu nối phân mảnh RAM + JSON; thiếu Lease, SubmitGrant, Reconcile, Hold chung | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `flow-bridge.js` & `runtime/{db,job-service,account-policy,command-service,reconcile}.cjs` đã xây SQLite WAL + API `/jobs/*`. **TUY NHIÊN:** (1) `background.js` **KHÔNG BAO GIỜ gọi** `/jobs/claim-lease`, `/jobs/submit-grant`, `/jobs/begin-submit`, `/jobs/submit-result` → hai máy trạng thái tách rời hoàn toàn (`generation_jobs` kẹt ở `READY` vĩnh viễn); (2) `submit_job` vượt rào account hold (`flow-bridge.js:529`); (3) `background.js:1137` gọi `POST /hold` thiếu token → HTTP 401 bị nuốt lỗi; (4) `background.js:1128-1146,2206` đưa lỗi sau click Generate thành `error` rồi `retryErrors()` gửi lại → nguy cơ double-submit (`RT-06`). | `CRIT-03`, `MAJ-01`, `MAJ-04` |
| **`F08`** | Bất đồng bộ `flow-bridge.js` và `mcpb/server/flow-bridge.js`; 2 bộ chính sách HTTP vs MCP | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `build-mcpb.cjs --check` PASS 100% SHA-256 giống hệt nhau; HTTP `/push`, `/command` và MCP `send_scenes_to_flow`, `flow_bridge_control` gọi chung `submitScenesBatch` & `dispatchBridgeControl`. **TUY NHIÊN:** `dispatchBridgeControl` để lọt hold cho `submit_job` trên cả 2 đường; các endpoint ghi (`/command-result`, `/heartbeat`, `/ack`, `/corpus`, `/state`) không nằm trong `PROTECTED_BRIDGE_PATHS` khi bật `FLOW_BRIDGE_TOKEN`; `getPendingBatchesFromDb` (`L574-576`) ghi đè batch LIFO thay vì FIFO. | `CRIT-03`, `MAJ-04` |
| **`F09`** | Thiếu kiểm tra lỗi giải mã khung hình đầy đủ & thiếu xác thực đầu ra media | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `media-validator.mjs` chặn tốt MP4 0-byte, cắt giữa luồng (`-xerror`), thiếu `ffprobe` (`BLOCKED`, exit 4), thiếu audio lời thoại (`FAIL`). **TUY NHIÊN:** `decodeImageBinary` (`media-validator.mjs:56-202`) chỉ đọc khung chunk `IHDR`/`IDAT`/`IEND` của PNG mà **không kiểm CRC32 và không giải nén zlib** → PNG rác 6KB có `IDAT` toàn byte `0xAA` và CRC `0x00000000` vẫn lọt `verdict: "PASS"`! | `MAJ-02` |
| **`F10`** | Chắp vá hậu kỳ thủ công, không có EDL chuẩn, không xuất NLE XML (Premiere/Resolve) | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `nle-export.mjs` hoạt động tốt (`24000/1001` → `<ntsc>TRUE</ntsc>`, escape `& < > " '`, 0-frame drift, gắn `baked: true` cho hiệu ứng không hỗ trợ). **TUY NHIÊN:** `edl-compiler.mjs` (1) lỗi 4+ trường trước `edl-v1.schema.json`; (2) đọc sai khóa `source_in_frame`/`source_out_frame` và object `resolution` so với `episode-v1.schema.json` (`source_in_frames`/`source_out_frames`, string `"1280x720"`) → âm thầm bỏ trim & sập `EDL_HANDLE_INSUFFICIENT`; (3) bỏ qua kiểm SHA-256 khi `take.sha256` bị `null` (`L200`); (4) chồng lấp timeline khi có `timeline_start_frame` + `cross_dissolve` (`L310-324`). | `CRIT-02`, `MAJ-02` |
| **`F11`** | Thiếu bộ quản lý Series / Episode / WorldState & nhập liệu EP01 chưa minh bạch | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `import-ep01` gắn đúng `IMPORTED_UNVERIFIED`, `auto_approved: false`, `takes_approved: 0`, thoát mã `3` (`REVIEW`). **TUY NHIÊN:** (1) `SeriesManager` chỉ ghi tệp JSON, **không nối với bảng `series_canon`/`episode_manifests` của `001_runtime.sql`**; (2) JSON xuất ra hỏng `episode-v1` (20 lỗi) và `world-state-v1` (4 lỗi); (3) `updateEpisode` (`L526-575`) cho phép sửa tập đã `RELEASED` và tự nâng `status: 'RELEASED'` không qua approval; `updateSeriesCanon` (`L486`) cho phép sửa canon không cần approval. | `CRIT-02`, `MAJ-02` |
| **`F12`** | Thiếu sổ cái chi phí nguyên tử, ngân sách tách tiền tệ/credit, ghi `0` cho chi phí không biết | **`PARTIALLY_FIXED_NEEDS_REMEDIATION`** | `cost-ledger.mjs` tách đúng `currency_totals` vs `credit_totals`, trả `null` khi không biết giá, khóa ngân sách nguyên tử qua `BEGIN IMMEDIATE`. **TUY NHIÊN:** `cost-ledger.mjs` ghi vào các cột `event_kind`, `reservation_key`, `amount_usd`, `credit_units`, `unit_price_source`... **KHÔNG TỒN TẠI trong `001_runtime.sql`** (chỉ tồn tại nhờ vá ngầm `ENSURE_COLUMNS` trong `db.cjs`) — chạy trên DB khởi tạo chuẩn từ `001_runtime.sql` sập ngay `no column named event_kind`! | `MAJ-01` |
| **`F13`** | Lệch profile xác minh (Android/ADB chặn luồng phim) & thiếu Doctor chẩn đoán môi trường | **`FIXED_OFFLINE_VERIFIED`** *(lưu ý `MIN-01`)* | `scripts/verify.mjs --profile film` PASS 12/12, bỏ qua sạch `ao`/`adb`/`android_sdk`; `doctor.mjs` không tự cài gói (`mutations_performed: 0`), gắn nhãn `macos_support: "NOT_TESTED"`. Chỉ còn lệch tên biến môi trường giữa `FILM_PROFILE_OPERATIONS.md` và code (`MIN-01`). | `MIN-01` |
| **`F14`** | Chưa chuẩn hóa hợp đồng chéo giữa Runtime, Quality, Postprod, Series | **`STILL_PRESENT` (ĐỨT GÃY CHÉO NGHIÊM TRỌNG)** | 5/5 đầu ra JSON của Agent 3 (`ReleaseManifest`, `EDL`, `QAResult`, `Episode`, `WorldState`) và 3 đầu ra của Agent 2 (`AccountHold` hết hạn, `CommandResult`, `SubmitGrant`) đều **FAIL `validateV31Contract(...)`** của Agent 1! Schema `001_runtime.sql`, `db.cjs:ENSURE_COLUMNS`, và `studio/server/schema.sql` lệch nhau 31 cột + 3 tên enum khác nhau cho cùng 1 trạng thái hold. | `CRIT-02`, `MAJ-01` |
| **`F15`** | Tuyên bố sai sự thật về `PILOT_ACCEPTED`, `LIVE_VERIFIED`, `NLE_VERIFIED`, `macOS SUPPORTED` | **`FIXED_OFFLINE_VERIFIED`** *(lưu ý `MIN-01`/`MIN-02`)* | Quét toàn bộ `Docs/Film/*.md`, `FORENSIC_V2_VS_V1_COMPARISON.md`, `doctor.mjs`, `run-dual-turbo.mjs`: **0 tuyên bố gian dối**. `run-dual-turbo.mjs` gắn rõ `estimated_only_not_measured: true`; `doctor.mjs` báo `macos_support: "NOT_TESTED"`. Chỉ còn độ trễ đồng bộ trạng thái `SPEC_ONLY` vs `IMPLEMENTED` giữa `ADR-002`/`V31_BACKLOG_AND_MIGRATION_RUNBOOK.md` và `FILM_PROFILE_OPERATIONS.md`. | `MIN-01`, `MIN-02` |

---

## 4. KIỂM ĐỊNH ĐƯỜNG RÁP HỢP ĐỒNG CHÉO GIỮA CÁC AGENT (`CROSS-AGENT CONTRACT SEAMS`)

### 4.1. Thử nghiệm `validateV31Contract(...)` (Agent 1) trên đầu ra thật của Agent 2 & Agent 3

Chạy trực tiếp qua Node read-only bằng [`TOOLS/film-core/contracts/index.mjs`](../TOOLS/film-core/contracts/index.mjs):

| Đối tượng kiểm tra | Nguồn phát sinh (Agent) | Schema đối chiếu (Agent 1) | Kết quả `validateV31Contract` | Chi tiết lỗi chính |
| :--- | :--- | :--- | :---: | :--- |
| **`ReleaseManifest`** | `quality/release-gate.mjs:481-512` (Agent 3) | `release-manifest.v1` | **FAIL (`14` lỗi)** | Thiếu `manifest_revision`, `master_artifact_id`, `master_sha256`, `timeline_hash`, `gate_results`, `evidence_manifest_uri`, `source_commit`, `build_id`, `config_hash`; `selected_take_snapshot[*]` dùng `selected_take_id`/`artifact_sha256` thay vì `take_id`/`artifact_id`/`sha256`/`approval_event_id`. |
| **`EDL`** | `postprod/edl-compiler.mjs:427-531` (Agent 3) | `edl-v1` | **FAIL (`4+` lỗi)** | Thiếu `audio_buses`; đặt tên `source_sha256` thay vì `source_artifact_sha256`; `transitions[*]` thiếu `handles_required_frames`. Đồng thời đọc sai khóa `episode-v1` (`source_in_frame` thay vì `source_in_frames`, object `resolution` thay vì string `"1280x720"`). |
| **`QAResult`** | `semantic.mjs`, `continuity.mjs`, `technical.py`, `release-gate.mjs` (Agent 3) | `qa-result.v1` | **FAIL (`10+` lỗi)** | Phát `execution_status: "BLOCKED"` (cấm bởi schema & SQL CHECK `PENDING\|RUNNING\|COMPLETED\|ERROR`); `technical.py:640-644` phát `PENDING + verdict: "BLOCKED"` (vi phạm bất biến `PENDING => verdict: null`); thiếu `run_id`, `episode_id`, `take_id`, `applicability`, `severity`, `policy_hash`, `actor_type`, `actor_id`, `evidence[*].sha256`. |
| **`Episode`** | `series/index.mjs:303-338` (Agent 3) | `episode-v1` | **FAIL (`20` lỗi)** | Thiếu `canon_revision`, `target_duration_sec`, `tolerance_pct`, `runtime_min_frames`, `runtime_max_frames`, `budget_policy_id`; xuất `resolution` dạng object thay vì chuỗi `"WxH"`. |
| **`WorldState`** | `series/index.mjs` (Agent 3) | `world-state-v1` | **FAIL (`4` lỗi)** | Thiếu các trường bắt buộc định nghĩa trong `world-state-v1.schema.json`. |
| **`AccountHold` (hết hạn)** | `runtime/account-policy.cjs:298,330` (Agent 2) | `runtime.schema.json` (`AccountHold`) | **FAIL** | Xuất `status: "RECOVERY_CHECK_REQUIRED"` thay vì enum chuẩn `PENDING_RECOVERY_CHECK` (trong khi `studio/server/schema.sql:177` lại dùng tên thứ 3 `COOLDOWN_EXPIRED_NEEDS_CHECK`!). |
| **`CommandResult`** | `runtime/command-service.cjs:346-386` (Agent 2) | `runtime.schema.json` (`CommandResult`) | **FAIL** | Thiếu `recorded_at`; phát `error_code: "COMMAND_TIMEOUT"` không nằm trong `RuntimeErrorCode`. |
| **`SubmitGrant`** | `runtime/job-service.cjs:899-908` (Agent 2) | `runtime.schema.json` (`SubmitGrant`) | **FAIL** | Trả `submit_grant_id`/`submit_grant_expires_at` thay vì `grant_id`/`expires_at`; thiếu `account_id`, `profile_id`, `issued_at`. |

### 4.2. Độ lệch Schema SQL (`001_runtime.sql` vs `db.cjs:ENSURE_COLUMNS` vs `studio/server/schema.sql`)
- Khởi tạo SQLite trực tiếp từ [`TOOLS/film-core/migrations/001_runtime.sql`](../TOOLS/film-core/migrations/001_runtime.sql) rồi gọi `CostLedgerService.reserveForJob` hoặc `AccountPolicyService.setHold` → **SẬP NGAY** (`SqliteError: table cost_events has no column named event_kind`, `table account_holds has no column named retry_after_sec`).
- Nguyên nhân: [`TOOLS/film-core/runtime/db.cjs:368-429`](../TOOLS/film-core/runtime/db.cjs#L368-L429) tự chạy `ALTER TABLE` thêm **31 cột không đánh phiên bản migration** (`ENSURE_COLUMNS`) ngoài `001_runtime.sql`.
- Đồng thời [`TOOLS/ExtentionVideo/studio/server/schema.sql`](../TOOLS/ExtentionVideo/studio/server/schema.sql) lệch hoàn toàn khóa chính & enum với `001_runtime.sql` (`cost_events.event_id` vs `cost_event_id`, `COOLDOWN_EXPIRED_NEEDS_CHECK` vs `PENDING_RECOVERY_CHECK`).
- [`TOOLS/film-core/runtime/sqlite_engine.py:156,226`](../TOOLS/film-core/runtime/sqlite_engine.py#L156) cấu hình `PRAGMA synchronous = NORMAL`, trái với cam kết `PRAGMA synchronous = FULL` trong [`001_runtime.sql:9`](../TOOLS/film-core/migrations/001_runtime.sql#L9) và [`Docs/Film/ADR-002-sqlite-runtime-and-cli-engine.md:50`](../Docs/Film/ADR-002-sqlite-runtime-and-cli-engine.md#L50).

---

## 5. DANH MỤC PHÁT HIỆN XẾP HẠNG (`CRITICAL` / `MAJOR` / `MINOR`)

### 5.1. Nhóm `CRITICAL` — Chặn Tuyệt Đối Việc Ký Duyệt (`4` nhóm)

#### `CRIT-01` [FAIL-OPEN SECURITY & RELEASE GATE] 4 lỗ hổng bỏ lọt bản phát hành sai tại `release-gate.mjs`
- **Chủ sở hữu:** Agent 3 (`TOOLS/film-core/quality/release-gate.mjs`)
- **Vị trí code:**
  - [`TOOLS/film-core/quality/release-gate.mjs:82-94`](../TOOLS/film-core/quality/release-gate.mjs#L82-L94) (Anti-Spoof Guard)
  - [`TOOLS/film-core/quality/release-gate.mjs:335-376`](../TOOLS/film-core/quality/release-gate.mjs#L335-L376) (Empty `shots: []` & thiếu đối chiếu `ordered_shot_ids`)
  - [`TOOLS/film-core/quality/release-gate.mjs:380-408,474`](../TOOLS/film-core/quality/release-gate.mjs#L380-L408) (Bỏ qua `STALE`, `ERROR`, `N/A` không được policy cho phép)
  - [`TOOLS/film-core/quality/release-gate.mjs:421-449`](../TOOLS/film-core/quality/release-gate.mjs#L421-L449) (Đánh rơi bản ghi `decision: "REJECTED"`)
- **Bằng chứng tái lập trực tiếp (Read-Only Node Probe):**
  ```js
  // 1. Bản ghi REJECTED đi kèm APPROVED -> vẫn trả verdict: "PASS", exit_code: 0, has_manifest: true!
  // 2. QA check có { verdict: 'PASS', evidence_freshness: 'STALE', stale: true } hoặc { execution_status: 'ERROR', verdict: 'PASS' }
  //    hoặc { applicability: false, policy_allows_na: false, verdict: 'PASS' } -> vẫn trả verdict: "PASS", exit_code: 0!
  // 3. episodeManifest: { episode_id: 'EP01', shots: [] } -> verdict: "PASS", selected_take_snapshot.length === 0!
  // 4. Giả mạo phê duyệt:
  //    (a) { actor_type: 'human', actor_id: 'tony', auth_source: 'authenticated_human_session', session_id: 'forged_by_agent', decision: 'APPROVED' }
  //        -> valid: true, is_authenticated_human: true (mặc dù real_caller_identity.type === 'unverified_cli_or_agent'!)
  //    (b) { actor_type: 'agent', actor_id: 'bot', reason: 'Tony đã duyệt bản này', decision: 'APPROVED' }
  //        -> lọt regex /tony\s+approved/i -> valid: true, forged: false!
  ```
- **Hành vi kỳ vọng (Spec V3.1 §2.4, §5.2 `QA-12/14/15/16`):**
  - Bất kỳ approval nào có `decision === 'REJECTED'` phải lập tức ép kết quả **`FAIL`** (không thể bị bản ghi `APPROVED` khác lấn át).
  - Phải sử dụng trực tiếp bộ tổng hợp chuẩn `aggregateVerdicts` của Agent 1 ([`contracts/index.mjs`](../TOOLS/film-core/contracts/index.mjs)) để chặn cứng mọi check `STALE`, `ERROR`, `PENDING`, `RUNNING`, hoặc `applicability: false` mà `policy_allows_na !== true`.
  - Chặn `BLOCKED` nếu `shots.length === 0` hoặc `ordered_shot_ids` không khớp chính xác danh sách `shots`.
  - Anti-spoof guard KHÔNG được tin trường JSON tự khai (`auth_source`/`session_id`) từ CLI/agent chưa xác thực; phải xác minh chữ ký/HMAC hoặc bản ghi phiên xác thực từ trust store máy chủ (đối chiếu `real_caller_identity`, không chỉ `approval.caller_identity`), đồng thời mở rộng chặn tiếng Việt/Anh (`tony\s*(đã\s*duyệt|duyệt|approved|ok|signed)`).

---

#### `CRIT-02` [CROSS-AGENT CONTRACT BREAK + SILENT CORRUPTION] Đầu ra Agent 3 thất bại 5/5 schema V3.1 & `edl-compiler.mjs` làm hỏng trim/độ phân giải
- **Chủ sở hữu:** Agent 3 (chủ trì) phối hợp Agent 1 (chốt contract nếu có điều chỉnh)
- **Vị trí code:**
  - [`TOOLS/film-core/postprod/edl-compiler.mjs:228-229,427-531`](../TOOLS/film-core/postprod/edl-compiler.mjs#L228-L229) vs [`TOOLS/film-core/contracts/episode-v1.schema.json:88-89,177`](../TOOLS/film-core/contracts/episode-v1.schema.json#L88-L89) & [`edl-v1.schema.json`](../TOOLS/film-core/contracts/edl-v1.schema.json)
  - [`TOOLS/film-core/quality/release-gate.mjs:481-512`](../TOOLS/film-core/quality/release-gate.mjs#L481-L512) vs [`release-manifest.v1.schema.json`](../TOOLS/film-core/contracts/release-manifest.v1.schema.json)
  - [`TOOLS/film-core/quality/checks/semantic.mjs:89,133,254,400-411,426`](../TOOLS/film-core/quality/checks/semantic.mjs#L400-L411), [`continuity.mjs:143`](../TOOLS/film-core/quality/checks/continuity.mjs#L143), [`technical.py:544,571,640-644,656,691`](../TOOLS/film-core/quality/checks/technical.py#L640-L644), [`release-gate.mjs:298,323,360,370,441`](../TOOLS/film-core/quality/release-gate.mjs#L360) vs [`qa-result.v1.schema.json`](../TOOLS/film-core/contracts/qa-result.v1.schema.json)
  - [`TOOLS/film-core/series/index.mjs:303-338`](../TOOLS/film-core/series/index.mjs#L303-L338) vs [`episode-v1.schema.json`](../TOOLS/film-core/contracts/episode-v1.schema.json) & [`world-state-v1.schema.json`](../TOOLS/film-core/contracts/world-state-v1.schema.json)
- **Bằng chứng tái lập trực tiếp:**
  - Truyền một `episode-v1` hợp lệ 100% theo schema của Agent 1 (`source_in_frames: 12`, `source_out_frames: 108`, `resolution: "1280x720"`) vào `compileEdl(...)` → `edl-compiler.mjs:228-229` chỉ đọc số ít `source_in_frame`/`source_out_frame`, nên **âm thầm vứt bỏ điểm cắt trim** về `[0, sourceTotalFrames)`, đặt lại độ phân giải thành `1920x1080`, và **sập ngay với lỗi `EDL_HANDLE_INSUFFICIENT`**!
  - `validateV31Contract('release-manifest.v1', manifest)` trả **14 lỗi**; `validateV31Contract('episode-v1', ep)` trả **20 lỗi**; `validateV31Contract('edl-v1', edl)` trả **4+ lỗi**; `validateV31Contract('world-state-v1', ws)` trả **4 lỗi**; mọi `QAResult` phát `execution_status: "BLOCKED"` hoặc `PENDING + verdict: "BLOCKED"` đều vi phạm `qa-result.v1` và ràng buộc SQL `CHECK` tại `001_runtime.sql:256`.
  - `semantic.mjs:400-411` (`silent_intentional`) trả `applicability: false, verdict: "PASS"` không có `policy_allows_na: true` — bị chính `aggregateVerdicts` của Agent 1 bác bỏ (`BLOCKED / INVALID_NA_POLICY_FORBIDS_SKIP`).
- **Yêu cầu vá:** Chuẩn hóa 100% đầu ra của Agent 3 vượt qua `validateV31Contract(...)` trước khi trả kết quả (và chạy `validateV31Contract` trực tiếp trong CI/test); hỗ trợ chuẩn tên trường `episode-v1` (`source_in_frames`/`source_out_frames`, chuỗi `"WxH"`), thay `execution_status: "BLOCKED"` bằng `COMPLETED` (hoặc `ERROR` khi lỗi công cụ) và `PENDING => verdict: null`; sửa `silent_intentional` trả `applicability: false, policy_allows_na: true, verdict: null` (hoặc `NOT_APPLICABLE` theo đúng hợp đồng §2.4).

---

#### `CRIT-03` [RUNTIME DISCONNECT + ROUTING DEADLOCK + HOLD & AUTH BYPASS] Cầu nối Extension ↔ SQLite bị đứt dây, kẹt `default_project`, vượt rào Hold & vỡ Auth Token 401
- **Chủ sở hữu:** Agent 2 (`TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js`, đồng bộ `mcpb/server/flow-bridge.js`)
- **Vị trí code:**
  - [`TOOLS/ExtentionVideo/bridge/flow-bridge.js:295-296,388-390`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L295-L296) + [`TOOLS/ExtentionVideo/extension/background.js:1961-1968,2104-2109`](../TOOLS/ExtentionVideo/extension/background.js#L1961-L1968) (Deadlock `default_project`)
  - [`TOOLS/ExtentionVideo/bridge/flow-bridge.js:398,462-485`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L462-L485) + [`TOOLS/ExtentionVideo/extension/background.js`](../TOOLS/ExtentionVideo/extension/background.js) (Không dùng `jobIds`/lease/submit-grant/begin-submit/submit-result; rơi `required_assets`)
  - [`TOOLS/ExtentionVideo/bridge/flow-bridge.js:529`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L529) + [`TOOLS/ExtentionVideo/extension/background.js:1553-1940`](../TOOLS/ExtentionVideo/extension/background.js#L1553-L1570) (`submit_job` vượt rào Hold & báo `SUCCEEDED` giả)
  - [`TOOLS/ExtentionVideo/bridge/flow-bridge.js:170-184`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L170-L184) + [`TOOLS/ExtentionVideo/extension/background.js:1137,1779,1890`](../TOOLS/ExtentionVideo/extension/background.js#L1137) (Auth Token 401 nuốt lỗi trên `/hold` & hở endpoint ghi)
- **Bằng chứng tái lập trực tiếp (Read-Only Probe chạy `flow-bridge.js` thực tế):**
  1. **Deadlock `default_project`:** Đẩy batch không truyền `projectId` → `flow-bridge.js:295,388` gán `batchPayload.projectId = 'default_project'`, `providerProjectId = null`. `background.js:1961` tính `targetBatchProj = batch.providerProjectId || batch.projectId` = `'default_project'` → không khớp bất kỳ tab Flow thật nào (`skip_batch_wrong_project_profile` mãi mãi ở auto-poll) và khi kéo thủ công sẽ mở URL sai `https://flow.google.com/project/default_project`!
  2. **2 máy trạng thái không nối nhau:** `flow-bridge.js` tạo các bản ghi trong bảng SQLite `generation_jobs` và gửi `batch.jobIds`, nhưng `background.js` **không lưu `jobIds` và không có 1 lời gọi nào tới `/jobs/claim-lease`, `/jobs/submit-grant`, `/jobs/begin-submit`, `/jobs/submit-result`**. Toàn bộ job SQLite đứng mãi ở `READY`, `accounts.last_submit_at` và `max_concurrency` xuyên profile không bao giờ cập nhật khi extension chạy.
  3. **Bỏ quên `required_assets`:** Đẩy batch kèm `referenceImages: ["a.jpg"]` → `flow-bridge.js:462-480` gọi `jobService.createJob(...)` KHÔNG truyền `required_assets`, nên job lập tức vào `READY` với `required_assets: []` thay vì `WAIT_ASSETS`.
  4. **`submit_job` vượt rào Hold & báo `SUCCEEDED` giả:** Khi tài khoản đang bị `ACCOUNT_HELD`, gọi `POST /command` (hoặc MCP `flow_bridge_control`) với `{ action: "submit_job", targetAccountId: "acct_1" }` → trả **`HTTP 200 ok: true` (`BYPASSED_HOLD: true`)** vì `L529` chỉ chặn `start` và `retry_errors`! Tệ hơn, `background.js:1553` khởi tạo `cmdStatus = 'SUCCEEDED'` và không có nhánh xử lý `submit_job`/`reconcile_job`/`health_ping` nên trả giả `SUCCEEDED, result: null`.
  5. **Hỏng Auth Token khi bật `FLOW_BRIDGE_TOKEN`:**
     - `background.js:1137` gọi `POST /hold` không gửi header `X-Studio-Bridge-Token` → nhận **`HTTP 401`** (đã chứng minh live!) rồi nuốt lỗi bằng `.catch(() => {})` → làm tê liệt hoàn toàn circuit-breaker hold xuyên profile!
     - Ngược lại, `/command-result`, `/heartbeat`, `/ack`, `/corpus`, `/state` không có trong `PROTECTED_BRIDGE_PATHS` → tiến trình nội bộ không có token vẫn gọi `POST /command-result` ghi đè trạng thái lệnh thành `SUCCEEDED` (`HTTP 200`, đã chứng minh live!).
- **Yêu cầu vá:**
  - Tách bạch `internalProjectId` vs `providerProjectId` trong `batchPayload` (`background.js:1961` chỉ định tuyến Flow tab theo `providerProjectId`, tuyệt đối không fallback sang `'default_project'`).
  - Nối `background.js` với `batch.jobIds` và đầy đủ vòng đời `/jobs/claim-lease` → `/jobs/submit-grant` → `/jobs/begin-submit` → `/jobs/submit-result`; truyền `required_assets` vào `createJob` khi có `referenceImages`.
  - Chặn `accountPolicy.getActiveHold` cho cả `submit_job` (và mọi lệnh sinh video); trong `background.js` trả `FAILED / UNSUPPORTED_COMMAND_ACTION` cho lệnh chưa được hỗ trợ thay vì mặc định `SUCCEEDED`, hoặc cài đủ handler cho `submit_job`/`reconcile_job`/`health_ping`.
  - Thêm toàn bộ endpoint ghi (`/command-result`, `/heartbeat`, `/ack`, `/corpus`, `/state`) vào `PROTECTED_BRIDGE_PATHS` và cấu hình `background.js` gửi `X-Studio-Bridge-Token` (đọc từ `chrome.storage.local` cấu hình bridge) trên mọi request có xác thực + chạy lại `build-mcpb.cjs` để đồng bộ `mcpb/server/flow-bridge.js`.

---

#### `CRIT-04` [CORRUPTED GOLDEN REGRESSION FIXTURE] Sai SHA-256 trong bộ test hồi quy vàng `SHOT_005` (6 Pips)
- **Chủ sở hữu:** Agent 3
- **Vị trí code:**
  - [`tests/film-core/fixtures/shot005-count/fixture.json:63,78`](../tests/film-core/fixtures/shot005-count/fixture.json#L63)
  - [`PROJECTS/bruno-ep01-full-3min/v2_master/forensic_24fps/FORENSIC_V2_VS_V1_COMPARISON.md:51`](../PROJECTS/bruno-ep01-full-3min/v2_master/forensic_24fps/FORENSIC_V2_VS_V1_COMPARISON.md#L51)
- **Bằng chứng tái lập trực tiếp:**
  - SHA-256 thực tế trên đĩa của [`PROJECTS/bruno-ep01-full-3min/assets/keyframes/key_005_pips_plot.jpg`](../PROJECTS/bruno-ep01-full-3min/assets/keyframes/key_005_pips_plot.jpg):
    `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198`
  - SHA-256 ghi trong `fixture.json:63,78` & `FORENSIC_V2_VS_V1_COMPARISON.md:51`:
    `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e9c60a314198` (sai 2 ký tự `9c` thay vì `59`).
  - Gọi trực tiếp `ArtifactResolver.resolve(fixture.cases[1].artifact)` trả ngay **`{ ok: false, verdict: "BLOCKED", code: "ARTIFACT_HASH_MISMATCH" }`** — làm vô hiệu hóa bài kiểm tra chứng dương thật trên đĩa của `SHOT_005`! *(Lưu ý: `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` khớp đúng `a27f3029...0f596d`.)*
- **Yêu cầu vá:** Cập nhật đúng SHA-256 `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198` tại cả 2 tệp trên và thêm bài test đọc trực tiếp `fixture.json` qua `ArtifactResolver.resolve(...)` để bảo đảm 0 lệch hash.

---

### 5.2. Nhóm `MAJOR` — Bắt Buộc Sửa Trước Khi Chấp Thuận (`4` nhóm)

#### `MAJ-01` [RUNTIME CONTRACT & MIGRATION DRIFT] Lệch hợp đồng Agent 2, thiếu 31 cột trong `001_runtime.sql`, `PRAGMA synchronous = NORMAL`
- **Chủ sở hữu:** Agent 1 & Agent 2 (phối hợp đồng bộ schema chuẩn duy nhất)
- **Vị trí code:**
  - [`TOOLS/film-core/runtime/account-policy.cjs:298,330`](../TOOLS/film-core/runtime/account-policy.cjs#L298) (`RECOVERY_CHECK_REQUIRED` ≠ `PENDING_RECOVERY_CHECK`) & [`TOOLS/ExtentionVideo/studio/server/schema.sql:177`](../TOOLS/ExtentionVideo/studio/server/schema.sql#L177) (`COOLDOWN_EXPIRED_NEEDS_CHECK`, `cost_events.event_id`)
  - [`TOOLS/film-core/runtime/command-service.cjs:346,359,364-386`](../TOOLS/film-core/runtime/command-service.cjs#L346-L386) (thiếu `recorded_at`, `COMMAND_TIMEOUT` ngoài `RuntimeErrorCode`)
  - [`TOOLS/film-core/runtime/job-service.cjs:899-908`](../TOOLS/film-core/runtime/job-service.cjs#L899-L908) (`submit_grant_id`/`submit_grant_expires_at` ≠ `grant_id`/`expires_at`, thiếu `account_id`/`profile_id`/`issued_at`)
  - [`TOOLS/film-core/migrations/001_runtime.sql`](../TOOLS/film-core/migrations/001_runtime.sql) vs [`TOOLS/film-core/runtime/db.cjs:368-429`](../TOOLS/film-core/runtime/db.cjs#L368-L429) (`ENSURE_COLUMNS` 31 cột vá ngầm)
  - [`TOOLS/film-core/runtime/sqlite_engine.py:156,226`](../TOOLS/film-core/runtime/sqlite_engine.py#L156) (`PRAGMA synchronous = NORMAL` trái `001_runtime.sql:9` & `ADR-002:50`)
- **Bằng chứng tái lập:**
  - Khởi tạo SQLite thuần bằng `001_runtime.sql` rồi gọi `CostLedgerService.reserveForJob` → `SqliteError: table cost_events has no column named event_kind`; gọi `AccountPolicyService.setHold` → `SqliteError: table account_holds has no column named retry_after_sec`.
  - Chạy `validateV31Contract` trên `AccountHold` (hết hạn), `CommandResult`, và `SubmitGrant` → cả 3 đều FAIL.
- **Yêu cầu vá:** Đưa toàn bộ 31 cột vào migration có phiên bản chính thức (`001_runtime.sql` hoặc `002_runtime_v31_columns.sql`), đồng bộ `studio/server/schema.sql` thành 1 nguồn sự thật duy nhất (hoặc deprecate rõ), thống nhất enum `PENDING_RECOVERY_CHECK`, khớp 100% đầu ra `AccountHold`/`CommandResult`/`SubmitGrant` với `runtime.schema.json`, và đổi `sqlite_engine.py` sang `PRAGMA synchronous = FULL`.

---

#### `MAJ-02` [MULTI-MODULE FAIL-OPEN & INVARIANT GAPS] 7 lỗi fail-open / mất bất biến trong Quality, Postprod & Series
- **Chủ sở hữu:** Agent 3
- **Vị trí code & Bằng chứng tái lập trực tiếp:**
  1. [`TOOLS/film-core/quality/checks/semantic.mjs:86`](../TOOLS/film-core/quality/checks/semantic.mjs#L86): `evaluateCharacterCount({ observations: [], reviewVerdict: { decision: 'PASS' } })` bỏ qua guard rỗng và trả **`verdict: "PASS", exit_code: 0, evidence: []`**.
  2. [`TOOLS/film-core/quality/release-gate.mjs:226-230`](../TOOLS/film-core/quality/release-gate.mjs#L226-L230): `computeTruthfulShotCounters` mặc định `null` `technical_verdict`/`semantic_verdict` thành `'PASS'`, đếm sai shot chưa kiểm định vào `shots_approved: 1`.
  3. [`TOOLS/film-core/postprod/edl-compiler.mjs:200`](../TOOLS/film-core/postprod/edl-compiler.mjs#L200): `if (shot.expected_sha256 && take.sha256 && ...)` — khi `shot.expected_sha256` đã ghim nhưng `take.sha256` là `null`, trình biên dịch âm thầm trả **`PASS` (`exit 0`)** thay vì `BLOCKED`!
  4. [`TOOLS/film-core/postprod/edl-compiler.mjs:310-324,397-422`](../TOOLS/film-core/postprod/edl-compiler.mjs#L310-L324): Khi cung cấp `timeline_start_frame` tường minh kèm `cross_dissolve`, EDL sinh 2 clip chồng lấp `[0, 100]` và `[84, 164]` trên cùng 1 track với `<transitionitem>` lệch `[92, 108]`.
  5. [`TOOLS/film-core/postprod/media-validator.mjs:56-202`](../TOOLS/film-core/postprod/media-validator.mjs#L56-L202): `decodeImageBinary` chỉ kiểm cấu trúc chunk PNG, không xác minh CRC32 hay giải nén zlib — PNG giả 6,057 byte có `IDAT` toàn byte `0xAA` và CRC `0x00000000` trả **`verdict: "PASS", exit_code: 0, code: "IMAGE_VALID"`**!
  6. [`TOOLS/film-core/quality/checks/technical.py:587`](../TOOLS/film-core/quality/checks/technical.py#L587): `if vpol.get("color_space") and p["color_space"] and ...` bỏ qua khi `color_space` là `null`, và hoàn toàn không kiểm `color_primaries`/`color_trc` đã khai báo trong [`pilot-1080p-v1.json:14-15`](../TOOLS/film-core/quality/policies/pilot-1080p-v1.json#L14-L15).
  7. [`TOOLS/film-core/series/index.mjs:486,526-575`](../TOOLS/film-core/series/index.mjs#L486): `SeriesManager` chỉ lưu tệp JSON (chưa nối SQLite `series_canon`/`episode_manifests`); `updateEpisode` cho phép sửa tập đã `RELEASED` và tự đặt `status: 'RELEASED'` không qua approval; `updateSeriesCanon` cho phép `approval` bỏ trống.
- **Yêu cầu vá:** Khóa fail-closed tất cả 7 điểm trên (đặc biệt giải nén thật PNG bằng `zlib.inflateSync` + kiểm CRC32 hoặc `ffprobe`/`PIL`; chặn `null` hash/verdict/color metadata; khóa bất biến tập `RELEASED` và nối `SeriesManager` vào SQLite runtime).

---

#### `MAJ-03` [LEGACY ENTRYPOINT FAIL-OPEN] `TOOLS/preprod-gate.cjs` bị bỏ quên ở luồng mặc định (`F03` / `F04` / `U03`)
- **Chủ sở hữu:** Agent 2 / Agent 3 (đồng bộ entrypoint CLI `flow-ctl.mjs postprod-check`)
- **Vị trí code:** [`TOOLS/preprod-gate.cjs`](../TOOLS/preprod-gate.cjs) (`0` thay đổi trong V3.1) & [`TOOLS/flow-ctl.mjs`](../TOOLS/flow-ctl.mjs)
- **Bằng chứng tái lập trực tiếp:**
  - Chạy `verifyPostprodReadyGate(projDir, { strictV3: false })` (chế độ mặc định khi gọi `flow-ctl.mjs postprod-check` không có `--strict-v3`) trên thư mục chỉ chứa 1 tệp MP4 không có luồng âm thanh (406,247 byte), không có `selected_takes.json`, và không có log → trả ngay **`{ ok: true, code: "POSTPROD_READY_PASS", logSourcesChecked: [] }`**!
  - `probeVideoFile` trong `preprod-gate.cjs` không gọi `media-validator.mjs` (không giải mã đầy đủ `-xerror`, không kiểm audio lời thoại), và vẫn trả boolean `ok` thay vì hệ 4 phán quyết (`PASS`/`FAIL`/`REVIEW`/`BLOCKED`) với exit code `0/2/3/4`.
- **Yêu cầu vá:** Chuyển `strictV3: true` thành mặc định (hoặc ủy quyền thẳng `verifyPostprodReadyGate` sang `media-validator.mjs` + `release-gate.mjs` trả chuẩn 4 phán quyết & mã thoát `0/2/3/4`, giữ tương thích bộ test bất biến `sop_v3_t01_t25.test.mjs` — chú ý không phá `H01`!).

---

#### `MAJ-04` [EXTENSION & BRIDGE LOGIC DEFECTS] 5 lỗi điều khiển vận hành (`open_project` deadlock, khớp ảnh theo chuỗi con, double-submit, rò lệnh ẩn danh, LIFO batch)
- **Chủ sở hữu:** Agent 2
- **Vị trí code:**
  1. [`TOOLS/ExtentionVideo/extension/background.js:1536-1544`](../TOOLS/ExtentionVideo/extension/background.js#L1536-L1544): `open_project` nằm trong `needsTab` và bị `L1542` loại (`skip_tab_cmd_wrong_project_profile`) nếu tab project đó **chưa mở sẵn** → lệnh `open_project` bị khóa chết cho đến khi timeout!
  2. [`TOOLS/ExtentionVideo/extension/background.js:521,814-822`](../TOOLS/ExtentionVideo/extension/background.js#L521): `preuploadAssetsBatch` & `attachFilesViaChooser` tái dùng ảnh đã upload bằng `t.includes(fn) || t.includes(stem)` mà không đối chiếu SHA-256 / `AssetService` → khớp nhầm `pip.png` với `pips_group.png` và tái dùng nhầm ảnh cũ khi sửa nội dung cùng tên (`RT-09`).
  3. [`TOOLS/ExtentionVideo/extension/background.js:1128-1146,1279-1289,2206`](../TOOLS/ExtentionVideo/extension/background.js#L1128-L1146): Lỗi hoặc cảnh báo `ACCOUNT_HELD` xảy ra **sau khi đã bấm nút Generate** (`L1128`) gắn trạng thái `error` thay vì `unknown`, sau đó `retryErrors()` (`L2206`) đặt lại thành `pending` → nguy cơ gửi trùng mất tiền (`RT-06`). Ngoài ra nhánh fallback `fillPrompt` (`L1279`) không kiểm lại `checkAccountHold`.
  4. [`TOOLS/film-core/runtime/command-service.cjs:407`](../TOOLS/film-core/runtime/command-service.cjs#L407): `if (r.target_profile_id && profile_id && ...)` — khi client gọi `/pending` mà không truyền `profile_id`, lệnh gắn đích `target_profile_id` vẫn bị rò ra cho poller ẩn danh!
  5. [`TOOLS/ExtentionVideo/bridge/flow-bridge.js:574-576`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L574-L576): `byProject[r.provider_project_id] = payload` trong vòng lặp `ORDER BY created_at ASC` ghi đè batch cũ bằng batch mới nhất (LIFO thay vì FIFO).
- **Yêu cầu vá:** Loại `open_project` và `new_project` khỏi điều kiện phải khớp sẵn tab `reqProj`; tích hợp `AssetService` đối chiếu `(provider_project_id, asset_id, asset_revision, sha256)`; đổi trạng thái lỗi sau click submit thành `unknown` (chặn `retryErrors` tự động cho tới khi reconcile); khóa chặt `if (r.target_profile_id && r.target_profile_id !== profile_id) continue;` tại `command-service.cjs:407`; giữ phần tử đầu tiên `if (!byProject[pid]) byProject[pid] = payload;` để đảm bảo FIFO.

---

### 5.3. Nhóm `MINOR` — Hoàn Thiện Đồng Bộ (`3` nhóm)

#### `MIN-01` [DOCS & ENV VAR DRIFT] Lệch tên biến môi trường và trạng thái `SPEC_ONLY` trong `Docs/Film/*.md`
- **Chủ sở hữu:** Agent 1 & Agent 3
- **Vị trí:**
  - [`Docs/Film/FILM_PROFILE_OPERATIONS.md:73-75`](../Docs/Film/FILM_PROFILE_OPERATIONS.md#L73-L75) ghi `PYTHON_PATH`, `FILM_RUNTIME_DB_PATH`, `FILM_STORAGE_DIR`, trong khi [`doctor.mjs:197,219`](../TOOLS/film-core/runtime/doctor.mjs#L197) đọc `PYTHON_BIN`/`FILM_TEMP_DIR`, [`db.cjs:467`](../TOOLS/film-core/runtime/db.cjs#L467) đọc `FILM_CORE_PYTHON`, và [`flow-bridge.js:62`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L62) đọc `FILM_CORE_DB_PATH`.
  - [`Docs/Film/ADR-002-sqlite-runtime-and-cli-engine.md:34-38`](../Docs/Film/ADR-002-sqlite-runtime-and-cli-engine.md#L34-L38) và [`Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md:17-45`](../Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md#L17-L45) vẫn gắn nhãn `SPEC_ONLY` cho `U03–U18` và toàn bộ module đã triển khai, mâu thuẫn với `FILM_PROFILE_OPERATIONS.md:31-41` (`IMPLEMENTED`).
- **Yêu cầu vá:** Thống nhất 1 bảng biến môi trường chuẩn (hỗ trợ alias nếu cần) và cập nhật trạng thái nhất quán trên cả 3 tài liệu `Docs/Film/*.md`.

#### `MIN-02` [CLI DASHBOARD & REPORT DRIFT] `cli.mjs dashboard` thiếu bộ lọc/chỉ số BO & lệch kích thước tệp trong báo cáo Agent 1/3
- **Chủ sở hữu:** Agent 3 & Agent 1
- **Vị trí:** [`TOOLS/film-core/cli.mjs:405-446`](../TOOLS/film-core/cli.mjs#L405-L446) bỏ qua `--episode` khi truy vấn `generation_jobs`, bỏ qua cả `--project` và `--episode` ở `reviewQueue`, và thiếu bộ đếm `takes`/`releases`/`qa_runs` theo Spec §7.4. Ngoài ra báo cáo `Agent_1` và `Agent_3` ghi kích thước cũ của `cli.mjs` (`9,444 B` vs `18,395 B`), `doctor.mjs` (`20,992 B` vs `21,021 B`), `FILM_PROFILE_OPERATIONS.md` (`9,705 B` vs `10,015 B`) do chỉnh sửa tích hợp sau khi viết báo cáo.
- **Yêu cầu vá:** Bổ sung đủ lọc `--project`/`--episode` và counters `takes`/`releases`/`qa_runs` trong `dashboard`; cập nhật lại hash/byte thực tế trong báo cáo nghiệm thu Round 2.

#### `MIN-03` [MINOR GUARD EDGE-CASE] Kiểm tra `asset_id` tùy chọn trong `asset-service.cjs`
- **Chủ sở hữu:** Agent 2
- **Vị trí:** [`TOOLS/film-core/runtime/asset-service.cjs:533`](../TOOLS/film-core/runtime/asset-service.cjs#L533) — `if (exp.asset_id && att.asset_id && ...)` sẽ bỏ qua kiểm `asset_id` nếu `att.asset_id` bị bỏ trống (chỉ được chặn gián tiếp nếu `exp.sha256` hoặc `exp.asset_revision` được đặt). Nên fail-closed `if (exp.asset_id && exp.asset_id !== att.asset_id)`.
- *(Ghi nhận thêm: `local-post-produce-ep01-v2.mjs` vẫn giữ hằng tên riêng `SCENES_MANIFEST_PATH` (`L78`) & `BRUNO_EP01_V2` (`L361,613`) — chấp nhận được với tư cách wrapper riêng cho EP01 vì core đa tập đã tách sang `TOOLS/film-core/postprod/render.mjs`.)*

---

## 6. CÁC HẠNG MỤC ĐẠT CHUẨN ĐÃ XÁC MINH THỰC TẾ (GHI NHẬN CÔNG TÂM)

1. **Khóa hồi quy `SHOT_005` (6 Pips — `QA-06`):** `semantic.mjs:evaluateCharacterCount` không thể bị ép thành `PASS` ngay cả khi truyền `reviewVerdict: { decision: 'PASS' }` (trả `REVIEW` khi chưa xác nhận người, `FAIL / CHARACTER_COUNT_EXCEEDED` khi đã xác nhận); `FORENSIC_V2_VS_V1_COMPARISON.md` đã rút lại công khai tuyên bố 10/10 PASS cũ.
2. **Xuất NLE XML (`nle-export.mjs`):** Xử lý đúng `24000/1001` (`<ntsc>TRUE</ntsc>` + `<timebase>24</timebase>`), escape hoàn hảo `& < > " '` (`unescaped_amp: false`), sinh `<transitionitem>` thật, giữ sai lệch `0` frame, gắn cờ `baked: true` cho hiệu ứng không hỗ trợ.
3. **Sổ cái chi phí & Sao lưu SQLite (`cost-ledger.mjs`, `sqlite_engine.py`):** SQLite 3.50.4 WAL thật, khóa ngân sách nguyên tử qua `BEGIN IMMEDIATE`, `null` (không bao giờ `0`) cho ước lượng không rõ nguồn giá, tách bạch currency/credits, `conn.backup()` + khôi phục kèm `PRAGMA integrity_check` & `foreign_key_check`.
4. **Tính trung thực tài liệu & an toàn hạ tầng:** 0 tuyên bố gian dối `PILOT_ACCEPTED` / `LIVE_VERIFIED` / `NLE_VERIFIED` / `macOS SUPPORTED`; `build-mcpb.cjs --check` khớp 100% SHA-256; 0 wildcard CORS; `compare_v2_vs_v1.py` và `run-dual-turbo.mjs` sạch 100% đường dẫn cứng `E:\`; `50/50` bài test FilmOS & `12/12` kiểm tra `verify.mjs --profile film` đều PASS; 0 tệp cấm bị động chạm.

---

## 7. ĐIỀU KIỆN ĐỂ AGENT 13 CẤP DẤU `VERIFIED_OFFLINE_ACCEPTED` Ở ROUND 2

1. Đóng triệt để **4/4 `CRITICAL`** (`CRIT-01` → `CRIT-04`) và **4/4 `MAJOR`** (`MAJ-01` → `MAJ-04`).
2. 100% đầu ra thực tế của Agent 2 (`AccountHold`, `CommandResult`, `SubmitGrant`) và Agent 3 (`ReleaseManifest`, `EDL`, `QAResult`, `Episode`, `WorldState`) phải **PASS `validateV31Contract(...)`** với `0` lỗi.
3. Khởi tạo SQLite thuần từ các tệp `TOOLS/film-core/migrations/*.sql` (không dựa vào vá ngầm không đánh phiên bản) phải chạy thông suốt toàn bộ dịch vụ `runtime/*`, `finance/*`, `series/*` với `PRAGMA synchronous = FULL`.
4. Toàn bộ 10 lệnh cổng kiểm định mục 2.2 (bao gồm `sop_v3_t01_t25.test.mjs` nguyên vẹn SHA-256 `2f6bb3cc...12c3a1`) + bộ kiểm thử mới `tests/film-core/*.test.mjs` phủ đủ các kịch bản Red-Team trên đều đạt `PASS` (`$0` chi phí).

---
*Ký tên thẩm định Round 1: **Agent 13 — V3.1 Independent Adversary Red-Team Auditor** · Verdict: **`NEEDS_REMEDIATION`** (`4 CRITICAL`, `4 MAJOR`, `3 MINOR`) · `2026-12-06`.*

---

## 8. TÁI KIỂM ĐỊNH ĐỘC LẬP ROUND 2 (WAVE 4 — `2026-12-06`)

### 8.1. Xác Minh Quản Trị, Sạch Kho & Bộ Kiểm Thử Tự Động (Round 2)

| # | Cổng kiểm định / Bộ test chạy độc lập | Exit | Kết quả xác minh trực tiếp (Round 2) | Trạng thái |
| :-: | :--- | :---: | :--- | :---: |
| 1 | Toàn vẹn tệp cấm & `sop_v3_t01_t25.test.mjs` SHA-256 | `0` | `0` sửa trên `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `main`; SHA-256 giữ nguyên `2f6bb3cc294081e77f65e514b47afe4b5b2dd075c5d9820ff7168da49612c3a1` | **PASS** |
| 2 | Quét tệp `.sqlite`/`.sqlite3`/`.db`/`.wal`/`.shm` tồn dư trong repo | `0` | **`0` tệp** tại `TOOLS/ExtentionVideo/bridge/.runtime_data/`, `TOOLS/film-core/`, `tests/` | **PASS** |
| 3 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | `ok: true`, `critical_count: 0`, `tracked_cookie_files: []`, `tracked_sqlite_files: []` | **PASS** |
| 4 | `node scripts/verify.mjs --profile film` | `0` | `overall_status: "PASS"`, `12/12` passed, `0` fail (`ao`/`adb`/`android_sdk` skip đúng `OPS-04`) | **PASS** |
| 5 | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | `0` | `ok: true`, `canonical_sha256: "04678046f9be5f4c7d9ffec56f534c2183cd3395bbf0c62588164abe5aef3f97"`, `build_id: "mcpb-04678046f9be"`, `errors: []` | **PASS** |
| 6 | `validate-kb.mjs` + `sync-skills.mjs --check` + `validate-project-memory.mjs` | `0` | `0` lỗi KB, `IN_SYNC (0 drifted, 0 missing)`, `30 ERR / 32 ACQ PASS` | **PASS** |
| 7 | `node --test tests/film-core/{runtime,quality,postprod_series_cost_ops}.test.mjs` | `0` | **`69 / 69 PASS`**, `0 FAIL`, `0 SKIP` (`9` suites, `302.6s`) | **PASS** |
| 8 | `node --test TOOLS/FilmOS/tests/{sop_v3_t01_t25,security_hardening}.test.mjs` | `0` | **`50 / 50 PASS`**, `0 FAIL`, `0 SKIP` (`5` suites, `32.0s`) — Tổng **`119 / 119 PASS`** | **PASS** |
| 9 | Quét tuyên bố gian dối (`Docs/Film/*.md`, `AGENT-BAO-CAO/*V31*.md`, `FORENSIC_V2_VS_V1_COMPARISON.md`) | `0` | **`0` tuyên bố sai**; mọi tài liệu giữ rõ `U19: SPEC_ONLY / NOT_RUN`, `macos_support: NOT_TESTED`, `nle_import_status: XML_GENERATED_UNVERIFIED` | **PASS** |

---

### 8.2. Ma Trận Đóng Lỗi Round 1 → Round 2 (`Live Read-Only Re-Probes`)

| Mã Round 1 | Kết quả Round 2 | Bằng chứng probe thực tế độc lập của Agent 13 |
| :---: | :---: | :--- |
| **`CRIT-01`** | **`PARTIAL — CÒN R2-CRIT-02`** | Đã đóng `4/5` nhánh: `REJECTED+APPROVED` → `FAIL (exit 2, manifest=null)`; `STALE`/`ERROR`/disallowed `N/A`/`shots:[]` → `BLOCKED (exit 4)`; forged JSON không có `caller_identity` & tiếng Việt `"Tony đã duyệt bản này"` → `FAIL (FORGED_HUMAN_APPROVAL)`. **Vẫn hở tại CLI (`R2-CRIT-02`)**: `quality/cli.mjs release-check --input` chấp nhận `"caller_identity": { "type": "human", "verified": true }` tự khai trong JSON và trả `PASS (exit 0)`! |
| **`CRIT-02`** | **`CLOSED_VERIFIED`** | Cả **5/5** đầu ra Agent 3 PASS `validateV31Contract` với `0` lỗi: `ReleaseManifest`, `EDL` (hỗ trợ đúng `source_in_frames: 12`, `source_out_frames: 108`, chuỗi `"1280x720"` → `{ width: 1280, height: 720 }`), `QAResult` (`semantic.mjs`, `continuity.mjs`, `6/6` check từ `technical.py`), `Episode`, `WorldState`. |
| **`CRIT-03`** | **`PARTIAL — CÒN R2-CRIT-01`** | Đã đóng `4/5` nhánh: `pushNoProj` trả `batch.projectId: null, providerProjectId: null` (hết deadlock `default_project`); `background.js` gọi đủ `/jobs/claim-lease`, `/jobs/submit-grant`, `/jobs/begin-submit`, `/jobs/submit-result`, gửi `X-Studio-Bridge-Token`, xử lý `submit_job`/`reconcile_job`/`health_ping` & `UNSUPPORTED_COMMAND_ACTION`; `submit_job` bị chặn `ACCOUNT_HELD` đồng nhất cả HTTP (`429`) và MCP `mcpb/server/flow-bridge.js` (`isError: true`); `/command-result`, `/heartbeat`, `/hold` đều trả `401` khi thiếu token. **Vẫn hỏng nhánh #3 (`R2-CRIT-01`)**: `/push` kèm `referenceImages` truyền `local_path` thay vì `filePath` tới `assetService.registerAssetVersion` và nuốt lỗi `INVALID_SHA256`, làm rơi sạch `required_assets: []`! |
| **`CRIT-04`** | **`CLOSED_VERIFIED`** | SHA-256 trên đĩa `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198` khớp 100% trong cả `fixture.json` và `FORENSIC_V2_VS_V1_COMPARISON.md`; `ArtifactResolver.resolve()` trả `ok: true (ARTIFACT_RESOLVED)` và chặn URL ký `ARTIFACT_SIGNED_URL_FORBIDDEN`. |
| **`MAJ-01`** | **`CLOSED_VERIFIED`** | DB khởi tạo **thuần từ `001_runtime.sql`** (`runMigrations: false`, KHÔNG dùng `ENSURE_COLUMNS`): `40/40` cột tồn tại bản địa (`missing: []`), `PRAGMA synchronous = 2 (FULL)` ở cả SQL và `sqlite_engine.py`, `AccountPolicyService.setHold` + `CostLedgerService.reserveForJob` chạy sạch; `AccountHold` (active & expired `PENDING_RECOVERY_CHECK`), `CommandResult` (có `recorded_at`), `SubmitGrant` cả 3 PASS `validateV31Contract` với `0` lỗi; `studio/server/schema.sql` đã đồng bộ `PENDING_RECOVERY_CHECK` & `cost_event_id`. |
| **`MAJ-02`** | **`CLOSED_VERIFIED`** | Đóng đủ **7/7** mục: (1) `observations: []` + `reviewVerdict: PASS` → `BLOCKED (exit 4)`; (2) `computeTruthfulShotCounters` với `null` verdict → `shots_approved: 0`; (3) `take.sha256: null` với `expected_sha256` → `BLOCKED (TAKE_HASH_MISSING)`; (4) `timeline_start_frame` chồng lấp → `FAIL (EDL_UNDECLARED_OVERLAP)`; (5) PNG giả CRC `0` → `PNG_INVALID_CRC` **và** PNG có **CRC32 hợp lệ + IDAT zlib rác `0xAA`** → `PNG_IDAT_ZLIB_DECODE_FAILED`; (6) `technical.py` thiếu metadata màu → `FAIL` (`VIDEO_COLORSPACE_MISMATCH`, `VIDEO_COLOR_PRIMARIES_MISMATCH`, `VIDEO_COLOR_TRC_MISMATCH`); (7) `SeriesManager` lưu/tải lại từ SQLite thật (`reloaded_ep_exists: true`), chặn nâng `RELEASED` thiếu duyệt (`RELEASE_APPROVAL_REQUIRED`), chặn sửa tập `RELEASED` (`RELEASED_EPISODE_IMMUTABLE`), chặn sửa canon `LOCKED` thiếu duyệt (`CANON_APPROVAL_REQUIRED`). |
| **`MAJ-03`** | **`CLOSED_VERIFIED`** | `TOOLS/preprod-gate.cjs` `verifyPostprodReadyGate` trên clip MP4 câm không có `selected_takes.json`/log chặn fail-closed ở cả chế độ mặc định và `{ strictV3: false }`: `ok: false, verdict: "FAIL", exit_code: 2, code: "POSTPROD_MEDIA_QUALITY_FAIL"` (và `BLOCKED`, `exit_code: 4` khi thiếu manifest) mà vẫn giữ `50/50` FilmOS tests (`H01`) PASS. |
| **`MAJ-04`** | **`CLOSED_VERIFIED`** | Đóng đủ **5/5** mục: (1) `open_project` đã bỏ khỏi `needsTab` & `requiresExistingProjectTab`; (2) `matchesUploadedOptionText` chạy trực tiếp trong VM: `pip.png` vs `pips_group.png` = `false`, `a.png` vs `character_a.png` = `false`, `pip.png` khớp đúng = `true`; (3) Lỗi / `ACCOUNT_HELD` sau bấm Generate đặt `postSubmitUnknown: true` → `'unknown'`, nhánh fallback `fillPrompt` kiểm lại cả `checkAccountHold` & `verifyTabMatchesProject` & `performBeginSubmit`; (4) `getPendingCommandForProfile({ profile_id: null })` → `anon_leaked: false`, `profA_seen: true`; (5) `batchesByProject` trả đúng `"FIRST_FIFO keyframe"` (FIFO). |
| **`MIN-01`** | **`CLOSED_VERIFIED`** | `doctor.mjs:197,219,226` hỗ trợ đủ `PYTHON_PATH ?? PYTHON_BIN ?? FILM_CORE_PYTHON`, `FILM_STORAGE_DIR ?? FILM_TEMP_DIR`, `FILM_RUNTIME_DB_PATH ?? FILM_CORE_DB_PATH`; `flow-bridge.js:62` hỗ trợ `FILM_RUNTIME_DB_PATH \|\| FILM_CORE_DB_PATH`; cả 3 tài liệu `Docs/Film/*.md` đồng bộ trạng thái & biến môi trường. |
| **`MIN-02`** | **`CLOSED_VERIFIED`** | `cli.mjs dashboard --project proj_1 --episode EP01` trả `exit: 0`, lọc cả `generation_jobs` & `review_queue` theo cả `project_id` + `episode_id`, xuất đủ `takes_count`, `takes_by_approval_status`, `releases_count`, `latest_release`, `qa_runs_count`, `qa_runs_by_verdict`. |
| **`MIN-03`** | **`CLOSED_VERIFIED`** | `asset-service.cjs:533` đã đổi sang fail-closed `if (exp.asset_id && String(exp.asset_id) !== String(att.asset_id \|\| ''))`. |

---

### 8.3. Chi Tiết 2 Lỗi `CRITICAL` Tồn Dư Chặn Cấp Dấu Round 2 (`R2-CRIT-01` & `R2-CRIT-02`)

#### `R2-CRIT-01` [FAIL-OPEN SILENT DROP OF `referenceImages` — Tồn dư `CRIT-03 #3`]
- **Chủ sở hữu:** Agent 2 (`TOOLS/ExtentionVideo/bridge/flow-bridge.js` & `mcpb/server/flow-bridge.js` + `asset-service.cjs`)
- **Vị trí code:**
  - [`TOOLS/ExtentionVideo/bridge/flow-bridge.js:488-504`](../TOOLS/ExtentionVideo/bridge/flow-bridge.js#L488-L504) (và bản mirror [`mcpb/server/flow-bridge.js:488-504`](../TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js#L488-L504))
  - [`TOOLS/film-core/runtime/asset-service.cjs:44-94`](../TOOLS/film-core/runtime/asset-service.cjs#L44-L94)
- **Nguyên nhân gốc & Bằng chứng chạy live (`task-251`):**
  - `flow-bridge.js:488-494` gọi:
    ```js
    const reg = assetService.registerAssetVersion({
      asset_id: assetId,
      local_path: refPath,   // <-- SAI TÊN THAM SỐ! asset-service.cjs:49 đọc `filePath`!
      kind: 'reference_image',
      project_id: prepared.projectId,
      now: nowIso,
    });
    if (reg && reg.ok && reg.asset) { requiredAssets.push(...); } // <-- KHÔNG CÓ `else`, NUỐT LỖI ÂM THẦM!
    ```
  - Vì `filePath` là `null` và `sha256` là `null`, `assetService.registerAssetVersion` trả `{ ok: false, status: 400, code: 'INVALID_SHA256' }`. `flow-bridge.js:495` bỏ qua lỗi này!
  - Kết quả đo trực tiếp khi `POST /push` kèm ảnh thật `referenceImages: [[path.resolve('PROJECTS/bruno-ep01-full-3min/assets/keyframes/key_005_pips_plot.jpg')]]`:
    ```json
    {
      "pushWithRefs_status": 200,
      "pushWithRefs_reqAssetsByShot": [[]],
      "refJob_status": "READY",
      "refJob_required_assets": []
    }
    ```
  - **Tác động:** 100% batch đẩy kèm ảnh tham chiếu qua HTTP `/push` và MCP `send_scenes_to_flow` bị rơi sạch `required_assets`, vượt qua cổng `WAIT_ASSETS`, và làm mất toàn bộ xác minh đính kèm SHA-256/revision (`RT-08`/`RT-09`/`U07`) tại `/jobs/begin-submit`.
- **Yêu cầu vá phẫu thuật:**
  1. Tại `flow-bridge.js:488-504`: đổi `local_path: refPath` thành `filePath: refPath, relativePath: relNorm, purpose: 'reference'`, VÀ **fail-closed** (`if (!reg || !reg.ok || !reg.asset) throw new BridgeAppError(reg?.status || 400, reg?.code || 'ASSET_REGISTRATION_FAILED', reg?.message || 'Failed to register reference asset');`).
  2. (Phòng thủ thêm) Hỗ trợ `filePath = filePath || local_path` trong `asset-service.cjs:49`.
  3. Chạy `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` và xác minh `--check` PASS.
  4. Khóa bằng test trong `tests/film-core/runtime.test.mjs`: `POST /push` với ảnh thật → khẳng định `requiredAssetsByShot[0].length === 1`, job SQLite có `status === 'WAIT_ASSETS'` và `required_assets.length === 1` kèm `sha256` khớp đĩa!

#### `R2-CRIT-02` [CLI ANTI-SPOOF BYPASS VIA SELF-ASSERTED `caller_identity` — Tồn dư `CRIT-01 #4`]
- **Chủ sở hữu:** Agent 3 (`TOOLS/film-core/quality/cli.mjs` & `TOOLS/film-core/quality/release-gate.mjs`)
- **Vị trí code:**
  - [`TOOLS/film-core/quality/cli.mjs:112-121`](../TOOLS/film-core/quality/cli.mjs#L112-L121) (`runReleaseCheckFromFile`)
  - [`TOOLS/film-core/quality/release-gate.mjs:95-105,130-156`](../TOOLS/film-core/quality/release-gate.mjs#L95-L105)
- **Nguyên nhân gốc & Bằng chứng chạy live (`task-199`):**
  - `runReleaseCheckFromFile` đọc tệp JSON không tin cậy từ `--input` rồi gọi `evaluateReleaseGate(...)` **không truyền `trustedAuthContext` hay `verifiedSessionIds`**.
  - Khi `trustedAuthContext` là `null`, `release-gate.mjs:96,134` lấy trực tiếp `approval.caller_identity` nằm **bên trong tệp JSON không tin cậy** đó và chấp nhận `caller_identity.verified !== false`!
  - Chạy trực tiếp: `node TOOLS/film-core/quality/cli.mjs release-check --input evil_release.json` với `approvals[0]` chứa `"caller_identity": { "type": "human", "verified": true, "session_id": "forged_cli_sess" }`:
    ```json
    {
      "exit": 0,
      "verdict": "PASS",
      "has_manifest": true,
      "reason_codes": []
    }
    ```
  - **Tác động:** Mọi agent hoặc tiến trình không xác thực có quyền chạy CLI chỉ cần chèn `"caller_identity": { "type": "human", "verified": true, "session_id": "anything" }` vào tệp JSON `--input` là qua mặt hoàn toàn `QA-12` Anti-Spoof Guard và phát hành `ReleaseManifest` hợp lệ (`exit 0`).
- **Yêu cầu vá phẫu thuật:**
  1. Trong `TOOLS/film-core/quality/cli.mjs:112-121` (`runReleaseCheckFromFile`): **LUÔN** truyền `trustedAuthContext` xác định từ tiến trình CLI/host thực tế (mặc định `{ type: 'unverified_cli_or_agent', verified: false, pid: process.pid, host: os.hostname() }`, tuyệt đối không để `null`!), chỉ cấp `verified: true` khi xác thực ngoài băng (ví dụ đối chiếu phiên đã xác thực trong SQLite DB / chữ ký HMAC từ biến môi trường host — **tuyệt đối không lấy từ JSON `--input`**).
  2. Giữ tương thích với test đơn vị programmatic gọi `evaluateReleaseGate` trực tiếp (hoặc chuyển test dùng `trustedAuthContext`), đồng thời khóa test CLI trong `tests/film-core/quality.test.mjs`: chạy `quality/cli.mjs release-check --input` với JSON tự khai `caller_identity: { type: "human", verified: true }` phải trả **`verdict: "FAIL"`, `exit_code: 2`, `FORGED_HUMAN_APPROVAL`, `release_manifest: null`**!

---
*Ký tên thẩm định Round 2: **Agent 13 — V3.1 Independent Adversary Red-Team Auditor** · Verdict: **`NEEDS_REMEDIATION`** (`2` surgical residual `CRITICAL`, `0 MAJOR`, `0 MINOR`) · `2026-12-06`.*

---

## 9. TÁI KIỂM ĐỊNH CHỐT PHÊ DUYỆT ROUND 3 (WAVE 5 FINAL SIGN-OFF — `2026-12-06`)

### 9.1. Bằng Chứng Chạy Live Độc Lập Đóng Triệt Để `R2-CRIT-01` & `R2-CRIT-02`

#### 1. Xác minh sống `R2-CRIT-01` trên `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js`
- Khởi chạy trực tiếp `mcpb/server/flow-bridge.js` trên cổng tạm `19811` với DB SQLite cô lập trong `os.tmpdir()` + `FLOW_BRIDGE_TOKEN`:
  - `POST /push` với ảnh thật `referenceImages: [[PROJECTS/bruno-ep01-full-3min/assets/keyframes/key_005_pips_plot.jpg]]`:
    - `push_status: 200`
    - `requiredAssetsByShot[0].length === 1`, khớp chính xác SHA-256 đĩa (`ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198`).
    - `GET /jobs/:id` trả `HTTP 200`, **`status: "WAIT_ASSETS"`**, **`required_assets.length === 1`**, khớp chính xác SHA-256 đĩa.
  - `POST /push` với tệp ảnh không tồn tại trong `PROJECTS/`:
    - Fail-closed ngay với **`HTTP 400`**, `code: "REFERENCE_FILE_NOT_FOUND"` (không tạo job rỗng).
  - `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check`:
    - `ok: true`, `canonical_sha256: "01a0df3e9d2214d96e13c5865f8384102083161b3736bb15a71b764c8c58d84c"`, `build_id: "mcpb-01a0df3e9d22"`, `errors: []`.
- **Trạng thái `R2-CRIT-01` (`CRIT-03 #3`):** **`CLOSED_VERIFIED`** (đã khóa hồi quy bởi `REDTEAM-RT-05`).

#### 2. Xác minh sống `R2-CRIT-02` trên CẢ `TOOLS/film-core/quality/cli.mjs` VÀ `TOOLS/film-core/cli.mjs`
- Chạy trực tiếp 9 kịch bản tấn công & đối chứng dương qua CLI `release-check --input`:
  - Tệp JSON độc hại chứa `caller_identity: { type: "human", verified: true }` + tiêm `trustedAuthContext` + `verifiedSessionIds` + `auth_token_verified: true` (không có bằng chứng ngoài băng):
    - `quality/cli.mjs release-check`: **`exit: 2`, `verdict: "FAIL"`, `has_manifest: false`, `FORGED_HUMAN_APPROVAL`**.
    - `film-core/cli.mjs release-check`: **`exit: 2`, `verdict: "FAIL"`, `has_manifest: false`, `FORGED_HUMAN_APPROVAL`**.
  - Tệp JSON độc hại chứa `caller_identity: { type: "human_session", verified: true }` + tiêm `trustedAuthContext`:
    - Cả `quality/cli.mjs` và `film-core/cli.mjs`: **`exit: 2`, `verdict: "FAIL"`, `has_manifest: false`, `FORGED_HUMAN_APPROVAL`**.
  - Bằng chứng HMAC hợp lệ ngoài băng (`FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof <sessionId>.<hmac_sha256>`):
    - Cả `quality/cli.mjs` và `film-core/cli.mjs`: **`exit: 0`, `verdict: "PASS"`, `has_manifest: true`, `reason_codes: []`**.
  - Bằng chứng HMAC bị sửa đổi (tampered signature) HOẶC chữ ký HMAC hợp lệ nhưng lệch `session_id` (`other_sess`):
    - Cả `quality/cli.mjs` và `film-core/cli.mjs`: **`exit: 2`, `verdict: "FAIL"`, `has_manifest: false`, `FORGED_HUMAN_APPROVAL`**.
- **Trạng thái `R2-CRIT-02` (`CRIT-01 #4`):** **`CLOSED_VERIFIED`** (đã khóa hồi quy bởi `REDTEAM-QA-04`).

---

### 9.2. Bảng Xác Minh Tổng Thể Cổng Quản Trị & `121 / 121` Kiểm Thử (Round 3 Final)

| # | Cổng kiểm định / Bộ kiểm thử chạy độc lập ở Round 3 | Exit | Kết quả xác minh trực tiếp | Trạng thái |
| :-: | :--- | :---: | :--- | :---: |
| 1 | Toàn vẹn tệp cấm & SHA-256 `sop_v3_t01_t25.test.mjs` | `0` | `0` sửa trên `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `main`; SHA-256 bất biến `2f6bb3cc294081e77f65e514b47afe4b5b2dd075c5d9820ff7168da49612c3a1` | **PASS** |
| 2 | `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | `0` | `ok: true`, `critical_count: 0`, `tracked_cookie_files: []`, `tracked_sqlite_files: []` | **PASS** |
| 3 | `node scripts/verify.mjs --profile film` | `0` | `overall_status: "PASS"`, `12/12` passed, `0` failures (`ao`/`adb`/`android_sdk` skip đúng `OPS-04`) | **PASS** |
| 4 | `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | `0` | `ok: true`, `canonical_sha256: "01a0df3e9d2214d96e13c5865f8384102083161b3736bb15a71b764c8c58d84c"`, `build_id: "mcpb-01a0df3e9d22"`, `errors: []` | **PASS** |
| 5 | `validate-kb.mjs` + `sync-skills.mjs --check` + `validate-project-memory.mjs` | `0` | `0` lỗi KB, `IN_SYNC (0 drifted, 0 missing)`, `30 ERR / 32 ACQ PASS` | **PASS** |
| 6 | `node --test tests/film-core/{runtime,quality,postprod_series_cost_ops}.test.mjs` | `0` | **`71 / 71 PASS`**, `0 FAIL`, `0 SKIP` (`9` suites, `414.1s`, gồm `REDTEAM-RT-05` & `REDTEAM-QA-04`) | **PASS** |
| 7 | `node --test TOOLS/FilmOS/tests/{sop_v3_t01_t25,security_hardening}.test.mjs` | `0` | **`50 / 50 PASS`**, `0 FAIL`, `0 SKIP` (`5` suites, `46.6s`) — **TỔNG `121 / 121 PASS`** | **PASS** |
| 8 | Quét hậu kiểm tệp `.sqlite`/`.wal`/`.shm` tồn dư trong repo | `0` | **`0` tệp tồn dư** tại `TOOLS/ExtentionVideo/bridge`, `TOOLS/film-core`, `tests` | **PASS** |

---

### 9.3. Chữ Ký Chấp Thuận Cuối Cùng (`VERIFIED_OFFLINE_ACCEPTED`)

Toàn bộ **`11 / 11` nhóm phát hiện Round 1** (`CRIT-01..04`, `MAJ-01..04`, `MIN-01..03`) và **`2 / 2` lỗi `CRITICAL` tồn dư Round 2** (`R2-CRIT-01`, `R2-CRIT-02`) đã được đóng hoàn toàn, khóa hồi quy trong `121 / 121` bài kiểm thử tự động, và tái xác minh trực tiếp bằng live read-only probes độc lập của Agent 13 (`0 CRITICAL`, `0 MAJOR`, `0 MINOR`, `$0` chi phí).

- **Phán quyết chính thức Round 3:** **`VERIFIED_OFFLINE_ACCEPTED`**
- **Giới hạn tuyên bố trung thực:** Phán quyết này xác nhận mức **`OFFLINE_VERIFIED`** cho `U01–U18` + `U20`. **KHÔNG** tuyên bố `PILOT_ACCEPTED`, `LIVE_VERIFIED`, `NLE_VERIFIED`, hay `macOS SUPPORTED` — mọi bước sang Pilot 3 tập live (`U19`), kiểm chứng import NLE thật (Premiere Pro / DaVinci Resolve), chạy thực tế trên macOS, và sửa tệp luật gốc vẫn chờ **Chủ tịch Tony (`Human Pin`)**.

---
*Ký xác nhận Round 3 Final Sign-Off: **Agent 13 — V3.1 Independent Adversary Red-Team Auditor** · Verdict: **`VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `0 MINOR`, `121/121 PASS`, `$0` spend) · `2026-12-06`.*
