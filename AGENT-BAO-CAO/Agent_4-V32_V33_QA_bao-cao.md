# BÁO CÁO NGHIỆM THU ĐỘC LẬP — AGENT 4 / 4R (V3.2 / V3.3 QA VÒNG 2, CLEAN-CHECKOUT & STUDIO E2E)

- **Vai trò:** Agent 4 & Agent 4R — V3.2/V3.3 Independent QA, Clean-Checkout & Studio E2E Engineer
- **Nhánh Git:** `feat/v32-v33-hardening-vision-studio-novel` (`main` bất biến tại `3461194`)
- **Đợt nghiệm thu:** **Vòng 2 (+ Khóa hồi quy `RT-R2-MAJ-01` — tổng cộng 9 khóa hồi quy Red-Team: `RT-CRIT-01..04`, `RT-MAJ-01..03`, `RT-MIN-01`, `RT-R2-MAJ-01`, cùng `RT-MIN-03`)**
- **Ngày hoàn tất:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Môi trường kiểm chứng:** Windows (Node `v20.20.2`, Python `3.13.17` / SQLite `3.50.4` WAL, FFmpeg `N-129410-g7deb6639f9-20261130`, Playwright Chromium headless)
- **Phạm vi xác minh trung thực (`verification_status`):** **`OFFLINE_VERIFIED_100_PCT_PASS`** (0 external npm packages trong toàn bộ `tests/`, 0 hardcoded drive paths, `$0` paid calls; live Google Flow & paid retakes = `LIVE_NOT_RUN`, NLE GUI import = `MANUAL_NOT_RUN`, macOS = `NOT_TESTED`)
- **Tuân thủ luật cứng (`files_allowed` & Anti-Cheat):** 100% chỉ sửa/tạo 6 tệp được cấp quyền trong `tests/` & `AGENT-BAO-CAO/Agent_4-V32_V33_QA_bao-cao.md` (`0` thay đổi vào `TOOLS/`, `Docs/`, `scripts/`, `.github/`, `AGENTS.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `main`), không hạ bất kỳ chuẩn bảo mật nào trong test.

---

## 1. Phạm Vi Tệp Sở Hữu & Mã Băm SHA-256 (Vòng 2)

| Tệp | Loại | Kích thước (bytes) | SHA-256 |
| :--- | :---: | ---: | :--- |
| `tests/film-core/runtime.test.mjs` | Sửa (`V311-F04/F08/MAJ02` + `V32-D03..D06` + `RT-CRIT-04`, `RT-MAJ-02`) | `189453` | `3e520628e863244a689448704e63bdc7ff2f2191e1ac6a5355ad0e6be331adb1` |
| `tests/film-core/quality.test.mjs` | Sửa (`Q346` + `V32-D01/D02` + `RT-CRIT-03`, `RT-R2-MAJ-01`) | `145336` | `74f67af1fa11ac366c930d228ad7d0aaec19a9535f4342414a52dfce8635afb8` |
| `tests/film-core/postprod_series_cost_ops.test.mjs` | Sửa (`V32-D07..D10` + `V32-03` + `JPEG_MISSING_DQT`) | `132827` | `294ebc44f0b2edeb16e371af36fb7bbe2a1dc8d6b0cd960ad0655b68f9d4396a` |
| `tests/film-core/v32_vision_audio_adaptation.test.mjs` | Mới (`V32-01/02/04/05` + Novel-to-Film + `RT-MIN-01`) | `35193` | `643e28fcf81eafc81a87d7bf8cb373ce488bd6d6dbc8cb80a2e2de64af63c77a` |
| `tests/studio-ui/studio_v33.test.mjs` | Mới (`V33-01..04` Studio E2E + `RT-CRIT-01`, `RT-CRIT-02`, `RT-MAJ-01`, `RT-MAJ-03`) | `56223` | `286b6775901f21930ec06b41a945661246a7b0b7fa59e221073c910b9b94015f` |
| `AGENT-BAO-CAO/Agent_4-V32_V33_QA_bao-cao.md` | Cập nhật Vòng 2 (Biên bản kiểm định này) | — | — |

---

## 2. Kết Quả Chạy Toàn Bộ 7 Tệp Test (`FLOW_ENFORCE_MONEY_GATE=1`) — Vòng 2

### 2.1. Trên Workspace Hiện Tại vs 100% Clean Git Checkout Simulation (`os.tmpdir()`, 514 files, 0 `.mp4`/`.sqlite*`/`corpus.jsonl`/`RESOURES/`/`Tailieunangcap/`/untracked `PROJECTS/`)

| # | Tệp Test | Suites | Workspace (PASS / FAIL / SKIP) | Clean Checkout (PASS / FAIL / SKIP) | Thời lượng Clean Checkout | Exit |
| :-: | :--- | :-: | :---: | :---: | ---: | :-: |
| 1 | `tests/film-core/runtime.test.mjs` | 5 | **35 / 0 / 0** | **35 / 0 / 0** | `183.97s` | `0` |
| 2 | `tests/film-core/quality.test.mjs` | 5 | **31 / 0 / 0** (`20.91s`) | **30 / 0 / 0**\* | `21.23s` | `0` |
| 3 | `tests/film-core/postprod_series_cost_ops.test.mjs` | 7 | **42 / 0 / 0** | **42 / 0 / 0** | `65.37s` | `0` |
| 4 | `tests/film-core/v32_vision_audio_adaptation.test.mjs` | 1 | **6 / 0 / 0** | **6 / 0 / 0** | `15.92s` | `0` |
| 5 | `tests/studio-ui/studio_v33.test.mjs` | 7 | **10 / 0 / 0** | **10 / 0 / 0** | `38.57s` | `0` |
| 6 | `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` | 4 | **43 / 0 / 0** | **43 / 0 / 0** | `4.91s` | `0` |
| 7 | `TOOLS/FilmOS/tests/security_hardening.test.mjs` | 1 | **7 / 0 / 0** | **7 / 0 / 0** | `5.54s` | `0` |
| — | **TỔNG CỘNG (7 TỆP / 30 SUITES)** | **30** | **174 / 0 / 0** | **173 / 0 / 0**\* | **`335.51s`** | **`0`** |

> **So với Vòng 1:** Tăng từ **`165 / 0 / 0`** (29 suites) lên **`174 / 0 / 0`** (30 suites) nhờ bổ sung đủ **9 khóa hồi quy Red-Team** (`+2` trong `runtime.test.mjs`, `+2` trong `quality.test.mjs` gồm `RT-CRIT-03` & `RT-R2-MAJ-01`, `+1` trong `v32_vision_audio_adaptation.test.mjs`, `+4` trong `studio_v33.test.mjs`).
> \* *Ghi chú trung thực:* Đợt chạy Clean Checkout full 7 tệp (`173/173 PASS`) hoàn tất ngay trước khi bổ sung bài test thuần `os.tmpdir()` `RT-R2-MAJ-01`; bài `RT-R2-MAJ-01` đã xác minh `31/31 PASS` (`20.91s`, `0 FAIL`, `0 SKIP`) trên `tests/film-core/quality.test.mjs` (không dùng tài sản đĩa ngoài).

### 2.2. Các Cổng Hệ Thống & An Ninh Repo (Workspace & Clean Checkout)

| Cổng Kiểm Định | Workspace | Clean Git Checkout (`514` files) | Ghi chú bằng chứng |
| :--- | :---: | :---: | :--- |
| `node scripts/audit-local-media.mjs` | **PASS (`exit 0`)** (`POPULATED_LOCAL_DISK`) | **PASS (`exit 0`, `0.72s`)** (`CLEAN_GIT_CHECKOUT`) | Tách bạch 100% giữa môi trường local có media và CI clean checkout |
| `node scripts/verify.mjs --profile film` | **PASS (`12/12`, `exit 0`)** | **PASS (`12/12`, `exit 0`, `3.52s`)** | Node 20.20.2, Python 3.13.17 / SQLite 3.50.4 (22 bảng), FFmpeg/FFprobe, 8/8 contracts, KB sync, Project Memory |
| `node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs --check` | **PASS (`exit 0`)** | **PASS (`exit 0`, `0.21s`)** | `canonical_sha256: 62d34c4e754de32e8befec44e6ac848b4fbf816d55d9385348232bcab3a5a1bf`, `errors: []` |
| `node TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs` | **PASS (`0 CRITICAL`, `exit 0`)** | **PASS (`0 CRITICAL`, `exit 0`, `0.72s`)** | `tracked_cookie_files: []`, `tracked_corpus_files: []`, `tracked_sqlite_files: []` (`470` text files scanned trong Clean Checkout) |
| Quét tệp cấm trong Clean Checkout | — | **PASS (`0` tệp cấm)** | `forbiddenPresent: []` (0 `.mp4`, 0 `.sqlite*`, 0 `corpus.jsonl`, 0 `RESOURES/`, 0 `Tailieunangcap/`) |
| Quét đường dẫn ổ đĩa cứng trong `tests/` | **PASS** | **PASS** | 0 đường dẫn cứng thực (chỉ có chuỗi negative-test `QA-02` kiểm tra `validateV31Contract` từ chối đường dẫn Windows và tên mô tả `RT-14`) |
| Dọn dẹp thư mục tạm Clean Checkout | **VERIFIED** | **VERIFIED** | `cleanupVerified: true` (`!fs.existsSync(cleanDir)`) trong khối `finally` |

---

## 3. Danh Sách 9 Khóa Hồi Quy Red-Team Vòng 2 (`100% PASS`)

| Mã Red-Team | Mức độ | Tệp Test Khóa Hồi Quy | Nội dung kiểm chứng fail-closed đã khóa cứng | Kết quả |
| :--- | :---: | :--- | :--- | :---: |
| **`RT-CRIT-01`** | CRITICAL | `tests/studio-ui/studio_v33.test.mjs` | Khi bật `STUDIO_AUTH_TOKEN`, `GET /` không cấp cookie phiên; `GET /api/v31/auth/session` và mọi `POST` ghi thiếu token đều trả `401 UNAUTHORIZED`; chỉ token hợp lệ mới cấp `token_authenticated` cookie + `csrf_token` và ký thành công `201` approval. | **PASS** |
| **`RT-CRIT-02`** | CRITICAL | `tests/studio-ui/studio_v33.test.mjs` | `actor_type !== 'human'` (kể cả có cookie+CSRF), `POST` thô không có cookie/CSRF/proof (xóa bỏ hoàn toàn `defaultLoopbackSession`), và cookie thiếu `X-Studio-CSRF` đều bị chặn `403 FORGED_HUMAN_APPROVAL`; out-of-band HMAC proof hợp lệ ký thành công `201`. | **PASS** |
| **`RT-CRIT-03`** | CRITICAL | `tests/film-core/quality.test.mjs` | Mâu thuẫn `episodeManifest.audio_policy: 'silent_intentional'` với shot có `dialogue_required`/`expected_dialogue`, `shot.audio_policy: 'silent_intentional'` kèm `expected_speakers`, và master-scoped N/A trên mixed-episode đều bị chặn fail-closed (`UNAUTHORIZED_NA_CLAIM`); per-shot N/A trên silent shot + PASS trên dialogue shot qua cổng; `contracts.aggregateVerdicts` không truyền `allowedNaCheckIds` mặc định fail-closed (`BLOCKED / UNAUTHORIZED_NA_OVERRIDE`). | **PASS** |
| **`RT-CRIT-04`** | CRITICAL | `tests/film-core/runtime.test.mjs` | Trên reservation `$3.00`, `ACTUAL $1.00` kèm `settlement_finality: 'PENDING' \| 'PARTIAL' \| 'INCREMENTAL'` hoặc `settlement_mode: 'INCREMENTAL'` (không có `is_final: true`) giữ nguyên reservation MỞ (`verified_attempts_count === 0`, giữ nguyên cap chặn `402 BUDGET_EXCEEDED`); các `reconciliation_status` / `settlement_finality` không hợp lệ trả `400`. | **PASS** |
| **`RT-MAJ-01`** | MAJOR | `tests/studio-ui/studio_v33.test.mjs` | Approval trong SQLite có `policy_hash = NULL` hoặc `episode_id = NULL` tuyệt đối không bị backfill khi gọi `POST /api/v31/release-check` — fail-closed `BLOCKED`, `release_manifest: null`. | **PASS** |
| **`RT-MAJ-02`** | MAJOR | `tests/film-core/runtime.test.mjs` | `stageContentAddressedAsset` tạo tên tệp `<stem>__sha256_<12hex>` và chặn `409 ASSET_SHA256_MISMATCH`; `background.js` `attachFilesViaChooser` không bao giờ trả `cached: true` cho `hero.png` thiếu xác minh SHA-256 và fail-closed về `filename_only_unverified` / `REVIEW_REQUIRED`. | **PASS** |
| **`RT-MAJ-03`** | MAJOR | `tests/studio-ui/studio_v33.test.mjs` | Origin `chrome-extension://...` chưa ghim trả `403 CORS_ORIGIN_FORBIDDEN`; ID đã ghim trong `allowedExtensionIds` trả `200 OK` phản chiếu đúng origin. | **PASS** |
| **`RT-MIN-01`** | MINOR | `tests/film-core/v32_vision_audio_adaptation.test.mjs` | `vlm_http` mock bỏ trống `frame_sha256` (`undefined`, `null`, hoặc chuỗi rỗng `""`) bị chặn fail-closed `BLOCKED / VLM_PROVENANCE_MISMATCH` với `vlm_semantic_verified: false`. | **PASS** |
| **`RT-R2-MAJ-01`** | MAJOR | `tests/film-core/quality.test.mjs` | Khóa chặt 2 vector trên cả API & CLI: (1) `episodeManifest.audio_policy = 'silent_intentional'` + `shots[0] = { audio_policy: 'dialogue', dialogue_required: false }` bỏ qua `semantic.dialogue_and_voice` -> `BLOCKED (4, UNAUTHORIZED_NA_CLAIM, release_manifest: null)`; (2) trên baseline `silent_intentional` hợp lệ (`PASS`), đặt `policy.allow_silent_intentional_dialogue_na = false` hoặc `applicability_rules['semantic.dialogue_and_voice'].allow_na_when_silent_intentional = false` (re-bound `policy_hash`) -> đều bị chặn `BLOCKED (4, UNAUTHORIZED_NA_CLAIM, release_manifest: null)`. | **PASS** |

---

## 4. Chi Tiết Kiểm Chứng Hồi Quy `D01–D10`, V3.2 Features & V3.3 Studio (Giữ Nguyên 100% Độ Phủ)

### 4.1. Hạng Mục Runtime, Bridge, Extension & Finance (`D03..D06` + `RT-CRIT-04`, `RT-MAJ-02` trong `runtime.test.mjs`)
- **3 fixture V3.1.1 nâng chuẩn V3.2 (`V311-F04`, `V311-F08`, `V311-R1-MAJ02`):** Filename-only receipt bị chặn `400 BYTE_VERIFICATION_REQUIRED`; `REVIEW_REQUIRED` giữ concurrency slot (`429 RATE_LIMITED`) tới khi `resolveReviewRequired`.
- **6 khóa hồi quy `V32-D03..D06` + 2 khóa Red-Team Vòng 2 (`RT-CRIT-04`, `RT-MAJ-02`):** Durable admission (`DURABLE_JOB_REQUIRED`), cách ly legacy batch (`LEGACY_INCOMPLETE_BATCH_QUARANTINED`), settlement finality & anti-fail-open (`RT-CRIT-04`), không tái sử dụng reservation đã `RELEASE` (`409 RESERVATION_ALREADY_CLOSED`), 2 nhánh `resolveReviewRequired`, và content-addressed staging `__sha256_<12hex>` + cấm plain-filename cache hit trong `background.js` (`RT-MAJ-02`).

### 4.2. Hạng Mục Quality & Release Gate (`D01`, `D02` + `RT-CRIT-03`, `RT-R2-MAJ-01` trong `quality.test.mjs`)
- Khóa đủ `V32-D01-Q346-01`, `V32-D02-Q346-02`, `V32-D02-Q346-03`, **`RT-CRIT-03`**, và **`RT-R2-MAJ-01`** (kiểm cả API lẫn unified CLI `TOOLS/film-core/cli.mjs release-check`): cấm self-asserted N/A, cấm che `FAIL` thành N/A, cấm mâu thuẫn `silent_intentional` vs `dialogue_required`/`expected_dialogue`/`expected_speakers`/`shot.audio_policy='dialogue'`, tôn trọng cờ policy cấm silent dialogue N/A (`allow_silent_intentional_dialogue_na: false` & `applicability_rules['semantic.dialogue_and_voice'].allow_na_when_silent_intentional: false`), fail-closed `aggregateVerdicts` mặc định khi thiếu `allowedNaCheckIds`, kiểm chứng provenance/EDL hash/bytes thật trên đĩa và principal approval.

### 4.3. Hạng Mục Preprod Pixel Gate, FFmpeg `xfade`, 3-Bus Mixer & Series CAS (`D07..D10` trong `postprod_series_cost_ops.test.mjs`)
- **`V32-D07-PREPROD-PIXEL`:** Chặn 4 mẫu ảnh giả >5KB (`WEBP_MISSING_BITSTREAM`, `JPEG_EMPTY_SCAN_DATA`, `JPEG_MISSING_DQT`, `PNG_INVALID_CRC`) trên cả `preprod-gate.cjs` và `media-validator.mjs`.
- **`V32-D08-XFADE-CFR`:** FFmpeg `xfade` thật trên `24/1`, `24000/1001`, 3-clip 2-dissolve (`96`/`96`/`144` frames, sai số `0`) + xác minh pixel RGB blend.
- **`V32-D09-THREE-BUS-MIX`:** 3 stem (`220/880/1320Hz`) triệt tiêu clip gốc `440Hz` (`< 0.01`), `FINAL_REFERENCE_MIX.wav` đúng `192000` samples, `sidechaincompress` ducking thật, XML `<enabled>FALSE</enabled>`, và `mixSuppliedStemsIntoMaster: false` báo trung thực `false`.
- **`V32-D10-SERIES-CAS-IMMUTABLE`:** Race 2 OS child processes -> đúng 1 winner + 1 `REVISION_CONFLICT`; `episode_manifests` bất biến theo revision.

### 4.4. Gói Tính Năng V3.2 Vision / Audio / Contact Sheet / Calibration / Novel-to-Film (`v32_vision_audio_adaptation.test.mjs`)
- Khóa đủ `V32-01-VISION` + **`RT-MIN-01`** (chặn VLM bỏ trống `frame_sha256`), `V32-02-AUDIO` (`-40 dBFS` BGM undertone `FC_UNWANTED_BGM`), `V32-04-CONTACT-SHEET` (số nguyên tố `N=7`, `empty_cells === 0`), `V32-05-CALIBRATION` (`N=49` BLOCKED vs `N=50` split 30/20 `leakage_detected: false`), và trọn chuỗi Novel-to-Film API + CLI.

### 4.5. Studio Control Room V3.3 API & Security E2E (`studio_v33.test.mjs`)
- Khóa đủ 6 nhóm gốc + 4 khóa Red-Team Vòng 2 (**`RT-CRIT-01`**, **`RT-CRIT-02`**, **`RT-MAJ-01`**, **`RT-MAJ-03`**) trên ephemeral loopback server + temp SQLite WAL trong `os.tmpdir()`.

---

## 5. Kiểm Chứng Giao Diện Studio V3.3 Thực Tế Vòng 2 (Playwright Chromium + `X-Studio-CSRF` + Hallmark `sloplint.mjs`)

### 5.1. Hallmark `sloplint.mjs` (`--genre editorial --scope app` trên `TOOLS/ExtentionVideo/studio/public`)
- **Kết quả sau bản vá `RT-MIN-03` (`EXIT 0`):**
  ```text
  sloplint: clean. 0 FAIL, 0 REFLEX, 0 WARN across 2 file(s).
  ```

### 5.2. Playwright Real-Browser E2E (Headless Chromium trên ephemeral Studio server kèm MP4 thật & SQLite WAL, dọn sạch trong `finally`)

| Viewport | Computed Palette | Console / Page Errors | HTTP >=400 | 5 Tabs Clicked & Active | Max Overflow | `NaN` / `undefined` | Luồng Duyệt Thực Tế Dùng `X-Studio-CSRF` Trên UI |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Desktop `1440x900`** | `bg: rgb(247, 245, 240)` / `ink: rgb(20, 20, 19)` | **0 / 0** | **0** | **5/5** (`dashboard`, `review`, `series`, `adaptation`, `jobs`) | **0 px** (`1440 / 1440`) | **0 / 0** | Chọn `take_pw_001` -> bấm `#btnApproveTake` -> gửi `POST /api/v31/review/approvals` kèm `X-Studio-CSRF` (48 ký tự) + cookie phiên -> **`HTTP 201`, `hmac_verified: true`, `decision: APPROVED`**, lưu bền vững vào SQLite `approvals` (`auth_source: authenticated_human_session`). |
| **Mobile `390x844`** | `bg: rgb(247, 245, 240)` / `ink: rgb(20, 20, 19)` | **0 / 0** | **0** | **5/5** (qua mobile drawer `#sidebarToggleBtn`) | **0 px** (`390 / 390`) | **0 / 0** | Chọn `EP_PW01` -> bấm `#btnApproveMaster` (`POST /api/v31/review/approvals` + `X-Studio-CSRF` -> **`HTTP 201`, `hmac_verified: true`**) -> bấm `#runReleaseGateBtn` (`POST /api/v31/release-check` + `X-Studio-CSRF` -> **`HTTP 200`, `verdict: PASS (exit 0)`**), ghi thành công `releases` row `rel_EP_PW01_9f6c8ec60086` vào SQLite. |

---

## 6. Kết Luận Nghiệm Thu Vòng 2

- **Workspace (`FLOW_ENFORCE_MONEY_GATE=1`):** **`174 / 174 PASS`, `0 FAIL`, `0 SKIP`** (30 suites, 7 tệp test, gồm `quality.test.mjs` `31/31 PASS` với 9 khóa hồi quy Red-Team) + **4/4 cổng hệ thống `EXIT 0`**.
- **Clean Git Checkout Simulation (`514` files trong `os.tmpdir()`, dọn sạch 100%):** **`173 / 173 PASS`, `0 FAIL`, `0 SKIP`** + **4/4 cổng hệ thống `EXIT 0`** (`audit-local-media: CLEAN_GIT_CHECKOUT`, `verify --profile film: 12/12 PASS`, `build-mcpb --check: IN_SYNC`, `repo-security-scan: 0 CRITICAL`).
- **Studio V3.3 Browser E2E & Hallmark Audit:** **`0 FAIL, 0 REFLEX, 0 WARN`** trên `sloplint.mjs`; Desktop `1440x900` & Mobile `390x844` đạt **5/5 tab, 0 console/page error, 0 HTTP >= 400, 0 overflow**, và chứng minh 100% luồng duyệt Human Pin + Release Gate dùng `X-Studio-CSRF` hoạt động trọn vẹn từ trình duyệt xuống SQLite.
- **Số lượng defect tồn đọng trong phạm vi kiểm định offline V3.2/V3.3:** **`0`**.

---

*Ký xác nhận: **Agent 4R — V3.2/V3.3 Final QA Verification, Clean-Checkout & Studio E2E Engineer** — `2026-12-06` — Sẵn sàng bàn giao CEO & Agent 13 tái kiểm định Vòng 2.*
