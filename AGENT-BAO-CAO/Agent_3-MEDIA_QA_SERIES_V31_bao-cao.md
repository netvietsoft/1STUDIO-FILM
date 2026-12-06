# BIÊN BẢN BÀN GIAO — AGENT 3 (V3.1 MEDIA, EDL/NLE, QA, DOCTOR & SERIES ENGINEER)

- **Vai trò:** Agent 3 — V3.1 Media, EDL/NLE, QA, Doctor & Series Engineer
- **Nhánh Git:** `feat/sop-v3-filmos-runtime` (Base commit: `67e1ce79faa1a3bf0b1e4401f23663203501e81a`)
- **Ngày lập báo cáo:** `2026-12-06`
- **Phạm vi nhiệm vụ:** `U03`, `U09`, `U10`, `U11`, `U12`, `U13`, `U14`, `U16`, `U18` — Đóng các lỗi `F01`, `F02`, `F10`, `F12`, `F13`, `F14`
- **Trạng thái triển khai thực tế (`implementation_status`):** **`OFFLINE_VERIFIED`** *(KHÔNG khai `PILOT_ACCEPTED` hay `NLE_VERIFIED` cho tới khi kiểm thử live/import NLE thật & duyệt master có bằng chứng con người)*
- **Ràng buộc tuân thủ:**
  - `0` gói npm bên ngoài — 100% Node.js v20 ESM (`.mjs`) thuần + Python 3.13 stdlib (kèm nhận diện NumPy tùy chọn).
  - `0` đường dẫn cố định (`E:\1studio`, `E:\ProgramFile`) và `0` hằng số `v1InternalJumpCuts=4` trong toàn bộ 15 file mã nguồn tạo mới/chỉnh sửa.
  - Không sửa bất kỳ file nào thuộc quyền sở hữu của Agent 1, Agent 2, `Tailieunangcap/`, nhánh `main`, hay `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`.

---

## 1. Danh Mục File Đã Tạo Mới & Chỉnh Sửa (Cập Nhật Round 2 / Wave 3 — Kèm SHA-256)

| Hạng mục | Đường dẫn tương đối | Dung lượng | SHA-256 (16 ký tự đầu) | Mục tiêu đóng |
| --- | --- | ---: | --- | --- |
| Doctor & Config Resolver | `TOOLS/film-core/runtime/doctor.mjs` | 21,625 B | `f6f57f4d73a1b2bd` | `U13`, `PP-11`, `OPS-04`, `MIN-01` |
| Fail-Closed Media Validator | `TOOLS/film-core/postprod/media-validator.mjs` | 28,983 B | `ca268dd41881e65c` | `U03`, `PP-01..06`, `PP-13`, `MAJ-02#5` |
| Rational-FPS EDL Compiler | `TOOLS/film-core/postprod/edl-compiler.mjs` | 27,681 B | `f930574da10b9141` | `U12`, `F12`, `PP-08..09`, `CRIT-02`, `MAJ-02#3,4` |
| NLE FCP7 XML Exporter | `TOOLS/film-core/postprod/nle-export.mjs` | 16,957 B | `c8d166afb5b90c58` | `U12`, `F12`, `PP-10`, `PP-12`, `CRIT-02` |
| Local Render Plan & Conform | `TOOLS/film-core/postprod/render.mjs` | 12,906 B | `dc85882cb771e856` | `U12`, `PP-08..10`, `SERIES-01` |
| Pilot 1080p Policy JSON | `TOOLS/film-core/quality/policies/pilot-1080p-v1.json` | 1,810 B | `386653b5841f4aea` | `U09..11`, `QA-03..04` |
| Evidence Provenance & Resolver | `TOOLS/film-core/quality/evidence/provenance.mjs` | 15,333 B | `0177b4926651802a` | `U09`, `U11`, `QA-10..11`, `PP-12..13`, `ADV-02` |
| Unified Technical Detector (Py) | `TOOLS/film-core/quality/checks/technical.py` | 40,701 B | `8da17100fb7d79a8` | `U11`, `F10`, `QA-03..05`, `QA-13..14`, `CRIT-02`, `MAJ-02#6` |
| Semantic QA Checks | `TOOLS/film-core/quality/checks/semantic.mjs` | 24,654 B | `cc1f902081229e3a` | `U10`, `F01`, `F14`, `QA-06..09`, `CRIT-02`, `MAJ-02#1` |
| Cross-Shot Continuity Check | `TOOLS/film-core/quality/checks/continuity.mjs` | 7,752 B | `4292de73a178c061` | `U10`, `U11`, `QA-08`, `QA-11`, `CRIT-02` |
| Release Gate & Anti-Spoof | `TOOLS/film-core/quality/release-gate.mjs` | 32,263 B | `aba1671e33634a17` | `U09..11`, `F02`, `QA-01..16`, `CRIT-01`, `R2-CRIT-02` |
| Quality Orchestrator CLI | `TOOLS/film-core/quality/cli.mjs` | 8,834 B | `ec5dd0301abb076b` | `U09..11`, `R2-CRIT-02` |
| Series & Legacy EP01 Importer | `TOOLS/film-core/series/index.mjs` | 51,078 B | `9e85cc9c762531f6` | `U14`, `U18`, `SERIES-01..06`, `CRIT-02`, `MAJ-02#7` |
| Unified V3.1 CLI | `TOOLS/film-core/cli.mjs` | 21,526 B | `0920e8e45d759187` | Unified CLI (`0/2/3/4/1`), `MIN-01`, `MIN-02`, `R2-CRIT-02` |
| Legacy EP01 Assembler (Fixed) | `PROJECTS/bruno-ep01-full-3min/v2_master/local-post-produce-ep01-v2.mjs` | 31,830 B | `96c8e608bcc392d1` | `U03`, `U12`, `F02`, `F12`, `F13` |
| Legacy Forensic Comparator (Fixed) | `PROJECTS/bruno-ep01-full-3min/v2_master/forensic_24fps/compare_v2_vs_v1.py` | 6,213 B | `3f0ffc15e7bc8c0a` | `U11`, `F10`, `F13` |
| Forensic Report V3.1 Addendum | `PROJECTS/bruno-ep01-full-3min/v2_master/forensic_24fps/FORENSIC_V2_VS_V1_COMPARISON.md` | 8,295 B | `765e3515dff617b4` | `F01`, `F10`, `F12`, `CRIT-04` |
| Minimal Ops Schema Extension | `TOOLS/ExtentionVideo/studio/server/schema.sql` | 10,189 B | `9ab4810f35cee8d2` | `U16`, `MAJ-01` |
| Golden Regression Fixture `F01` | `tests/film-core/fixtures/shot005-count/fixture.json` | 4,775 B | `3d6a7f0fed4b47e9` | `F01`, `QA-06`, `QA-07`, `CRIT-04` |

---

## 2. Kết Quả Kiểm Chứng Thực Tế Đã Chạy

### 2.1. Kiểm tra cú pháp & chuẩn hóa đường dẫn
- **`node --check`:** `13 / 13` file `.mjs` PASS (`exit 0`).
- **`python -m py_compile`:** `2 / 2` file `.py` (`technical.py`, `compare_v2_vs_v1.py`) PASS (`exit 0`).
- **Quét đường dẫn cứng & hằng số lỗi:** `0` lần xuất hiện `E:\1studio`, `E:\ProgramFile`, hoặc `v1InternalJumpCuts: 4` trên toàn bộ 15 file code.
- **Đối khớp Canonical JSON Hash liên ngôn ngữ (Node.js ↔ Python):**
  - `pilot-1080p-v1.json` Node `policy_hash`: `0b3a296c7a919d77354abf7b42cfd40296c11ce154855d075b6693a084c579a1`
  - `pilot-1080p-v1.json` Python `policy_hash`: `0b3a296c7a919d77354abf7b42cfd40296c11ce154855d075b6693a084c579a1`
  - *(Đã phát hiện và vá lỗi định dạng số thực `-14.0` vs `-14` giữa Python và JS ngay trong lượt chạy kiểm chứng.)*

### 2.2. Kết quả chạy CLI thực tế
1. **`node TOOLS/film-core/cli.mjs doctor`** → `verdict: "PASS"`, `exit_code: 0`:
   - `profile: "FILM"`, `android_adb_required: false`, `platform.os: "win32"`, `windows_support: "VERIFIED_ON_HOST"`, **`macos_support: "NOT_TESTED"`**.
   - Node `v20.20.2`, Python `3.13.17`, `sqlite3` `3.50.4`, `numpy_available: true`.
   - FFmpeg `N-129410-g7deb6639f9-20261130` & FFprobe phát hiện qua PATH; kiểm tra mã hóa thực 1 khung `lavfi color`: `h264_nvenc` thất bại thực (`Cannot load nvcuda.dll`), **`h264_qsv` PASS (encoded 1 frame)**, `libx264` PASS → chọn `h264_qsv`.
   - `tempDir` ghi được (`8.9 GB` trống), `345` font hệ thống, policy `pilot-1080p-v1` hợp lệ.
2. **`node TOOLS/film-core/cli.mjs doctor --dry-run --no-probe-encoders`** → `verdict: "PASS"`, `exit_code: 0`, `dry_run: true`, `mutations_performed: 0`, `dry_run_no_mutation: true`.
3. **`node TOOLS/film-core/cli.mjs import-ep01 --dry-run`** → `verdict: "REVIEW"`, **`exit_code: 3`**, `dry_run: true`, `mutations_applied: 0`, `import_status: "IMPORTED_UNVERIFIED"`, `auto_approved: false`:
   - Đếm chính xác: `acts: 3`, `shots: 25`, `takes: 25`, `takes_approved: 0`, `takes_imported_unverified: 25`, `reference_assets: 18` (`18/18` có bytes), `clip_bytes_present: 25`.
   - Phát hiện trung thực `legacy_master_duration_sec: 189.25` nằm ngoài khoảng `[174.6, 185.4]` (`180s ±3%`) → gắn `RUNTIME_POLICY_MISMATCH_LEGACY` (`REVIEW`), đồng thời giữ `LEGACY_LOCK_NOT_AUTO_APPROVED`, `LEGACY_REPORT_OK_NOT_AUTO_APPROVED`, `VOICE_LOCK_PROMPT_ONLY_REQUIRES_HUMAN_LISTENING`.
4. **`node PROJECTS/bruno-ep01-full-3min/v2_master/local-post-produce-ep01-v2.mjs --dry-run`** → `verdict: "REVIEW"`, **`exit_code: 3`**, `shots_input_valid: 25`, `encoder_selected: "h264_qsv"`, `mutations_performed: 0`.
5. **Kiểm tra `TOOLS/ExtentionVideo/studio/server/schema.sql` trong SQLite (`:memory:`, chạy lặp 2 lần idempotent)** → `exit 0`, tạo đủ 12 bảng (`account_holds`, `accounts`, `approvals`, `artifacts`, `corpus_events`, `cost_events`, `events`, `projects`, `qa_checks`, `qa_runs`, `scenes`, `takes`).

### 2.3. Bộ kiểm thử hồi quy Offline & Synthetic FFmpeg (`20 / 20 PASS`)
Đã thực thi và xác nhận PASS cho toàn bộ 20 ca kiểm thử:
- `U13/PP-11/OPS-04`: Thứ tự ưu tiên cấu hình `CLI > env > projectConfig > safeDefaults`; `doctor --dry-run` 0 đột biến & `macos_support: NOT_TESTED`.
- `PP-01/PP-02/PP-03/PP-05/PP-06/PP-13`: Từ chối ảnh JPG giả 6KB (`FAIL`, exit `2`), ảnh PNG hợp lệ dưới kích thước tối thiểu (`FAIL`, exit `2`), MP4 giả 60KB (`FAIL`, exit `2`), thiếu `ffprobe` (`BLOCKED`, exit `4`), thiếu audio khi `dialogue_required=true` (`FAIL`, exit `2`) vs cho phép `silent_intentional` (`PASS`, exit `0`), phát hiện hỏng giữa stream bằng full decode (`FAIL`, exit `2`), cache vô hiệu hóa khi đổi 1 byte.
- `PP-08/PP-09/PP-10/SERIES-01`: `framesToSamples` chính xác cho `24/1` & `24000/1001`; `nle-export` đạt `frame_drift: 0`, phát sinh `<transitionitem>` thực & gắn `baked: true` + `unsupported_effects[]` cho hiệu ứng không hỗ trợ; biên dịch & render thành công fixture `EP02` 12 shot / 2 hồi.
- `QA-06/QA-07/QA-08/QA-09/F01/F14`: Xác minh trực quan `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` (6 Pips, `SHA-256: a27f3029e515e05b...`) và đối chứng dương `key_005_pips_plot.jpg` (5 Pips, `SHA-256: ee823c690fd58471...`); `6 > 5` không bao giờ trả `PASS` (`REVIEW` khi chưa xác nhận, `FAIL / CHARACTER_COUNT_EXCEEDED` khi xác nhận); cho phép che khuất hợp lệ `3/5` với `permitted_occlusion=2`; chặn nhân đôi đạo cụ và cho phép `magic_transform` khai báo; bắt thiếu từ phủ định và chặn `prompt_only` không có người nghe duyệt.
- `QA-10/QA-11/QA-12/QA-13/QA-15/QA-16/PP-12`: Chặn URI hết hạn (`BLOCKED`, exit `4`), phát hiện `STALE` khi đổi hash master/take, chặn giả mạo `actor_type: 'human'` / `'Tony approved'` (`FAIL / FORGED_HUMAN_APPROVAL`, exit `2`), yêu cầu người duyệt master pilot (`REVIEW`, exit `3`), xuất `ReleaseManifest` bất biến khi mọi cổng + duyệt người thật PASS (`exit 0`), `technical.py` phát hiện `INCOMPARABLE_CONFIG` khi khác `detector_version`/`policy_hash`.
- `SERIES-02..05` & `OPS-01`: Tách biệt `declared/observed/approved`, pin `canon_revision` cho `EP02`, tính `computeRetakeStateDiff` & `affected_shots`/`affected_episodes`, khóa lạc quan `REVISION_CONFLICT`, và rollback giao dịch sạch khi lỗi giữa chừng khi import EP01.

---

## 3. Hạng Mục Chưa Chạy / Giới Hạn Còn Mở (Ghi Trung Thực)

1. **macOS Portability (`macos_support: NOT_TESTED`):** Máy hiện tại chạy Windows (`win32 x64`); chưa có bằng chứng chạy fixture trên macOS nên giữ nguyên `NOT_TESTED`.
2. **Import thực trên Premiere Pro / DaVinci Resolve (`nle_import_status: XML_GENERATED_UNVERIFIED`):** XML FCP7 v4 đã xác minh cấu trúc, `0`-frame drift và có `<transitionitem>`, nhưng chưa mở kiểm định thực trong giao diện Premiere/Resolve.
3. **Retake thực tế cho `SHOT_005` (`F01`):** Lỗi 6 Pips đã được thu hồi kết luận PASS, lập golden fixture và ghi nhận `FAIL — RETAKE REQUIRED`; chưa gọi sinh video trả phí để tạo take mới và chưa kiểm định temporal 8 giây trên clip retake.
4. **Quyết định thời lượng legacy EP01 (`189.25s` vs `180s ±3%`):** Đang ở trạng thái `REVIEW`, chờ quyết định nghiệp vụ (giữ brief 180s để dựng lại hay xác nhận policy thời lượng mới).

---

## 4. Phụ Lục Vá Lỗi Wave 3 / Round 2 (Đóng 100% Phát Hiện Của Agent 13 & Agent 4)

### 4.1. Bảng Đối Chiếu Khắc Phục Toàn Bộ Lỗi Thuộc Phạm Vi Agent 3

| Mã lỗi | File đã sửa | Biện pháp khắc phục thực tế | Bằng chứng xác minh |
| --- | --- | --- | --- |
| **`CRIT-04` / `BUG-01`** | `tests/film-core/fixtures/shot005-count/fixture.json`, `FORENSIC_V2_VS_V1_COMPARISON.md` | Sửa typo 2 ký tự SHA-256 của `key_005_pips_plot.jpg` sang hash thực tế trên đĩa `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198`. | `ArtifactResolver.resolve(fixture.cases[1].artifact)` trả `ok: true`; **`QA-06` PASS**. |
| **`CRIT-01`** | `TOOLS/film-core/quality/release-gate.mjs` | Đóng đủ 4 lỗ hổng: (1) `decision === 'REJECTED'` phủ quyết tức thì (`FAIL` exit 2, `release_manifest: null`), không bao giờ bị che bởi `APPROVED` khác; (2) Ủy quyền tổng hợp sang `aggregateVerdicts` của `contracts/index.mjs` (mọi check `STALE`/`PENDING`/`RUNNING`/`ERROR` hoặc `applicability=false` trái policy đều khóa phát hành); (3) Chặn `shots.length === 0` (`EMPTY_EPISODE_SHOTS`) và lệch `ordered_shot_ids` (`ORDERED_SHOT_IDS_MISMATCH`); (4) Siết anti-spoof yêu cầu `caller_identity` người xác thực / `trustedAuthContext` + mở rộng regex chặn giả mạo tiếng Việt & tiếng Anh (`"Tony đã duyệt"`, `"Tony approved"`, ...). | 5/5 probe đỏ `CRIT-01` đều **PASS** (khóa kín); **`QA-01..16` 16/16 PASS**. |
| **`CRIT-02` / `BUG-02`** | `release-gate.mjs`, `edl-compiler.mjs`, `nle-export.mjs`, `technical.py`, `semantic.mjs`, `continuity.mjs`, `series/index.mjs` | Chuẩn hóa 100% đầu ra theo 5 lược đồ hợp đồng V3.1 và tự kiểm định bằng `validateV31Contract(...)`: `release-manifest.v1` (`0` lỗi), `edl-v1` (`0` lỗi, hỗ trợ cả `source_in_frames`/`source_out_frames` lẫn số ít và `resolution: "WxH"`), `qa-result.v1` (`0` lỗi trên toàn bộ `technical.py`, `semantic.mjs`, `continuity.mjs`, loại bỏ hoàn toàn `execution_status: "BLOCKED"`, `skip_loudness` phát `PENDING + verdict: null`, `silent_intentional` phát `applicability: false, policy_allows_na: true, verdict: null`), `episode-v1` (`0` lỗi), `world-state-v1` (`0` lỗi qua `getWorldState()`). | `validateV31Contract(...)` trả `{ ok: true, errors: [] }` trên **5 / 5 schema**; **`QA-16` PASS**. |
| **`MAJ-01`** (phần Studio Schema) | `TOOLS/ExtentionVideo/studio/server/schema.sql` | Đồng bộ 1 nguồn sự thật với `001_runtime.sql`: đổi `account_holds.status` sang `CHECK (status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK', 'CLEARED', 'EXPIRED'))`, đổi khóa chính `cost_events` sang `cost_event_id` + `idempotency_key UNIQUE` + `reconciliation_status` CHECK chuẩn, chuẩn hóa `qa_checks.execution_status` CHECK. | Chạy lặp 2 lần trong SQLite `:memory:` PASS; insert `COOLDOWN_EXPIRED_NEEDS_CHECK` bị `IntegrityError` từ chối, `PENDING_RECOVERY_CHECK` hợp lệ. |
| **`MAJ-02` #1** | `TOOLS/film-core/quality/checks/semantic.mjs` | `observations: []` (và `observedProps: []`) luôn trả `BLOCKED` (exit 4) kể cả khi truyền `reviewVerdict: { decision: 'PASS' }`. | Probe `MAJ-02_1` **PASS**. |
| **`MAJ-02` #2** | `TOOLS/film-core/quality/release-gate.mjs` | `computeTruthfulShotCounters` không còn mặc định `null`/`undefined` của `technical_verdict`/`semantic_verdict` thành `'PASS'`. | Probe `MAJ-02_2` (`shots_approved === 0`) **PASS**. |
| **`MAJ-02` #3 & #4** | `TOOLS/film-core/postprod/edl-compiler.mjs` | Chặn fail-closed `TAKE_HASH_MISSING` khi `shot.expected_sha256` đã ghim mà `take.sha256` rỗng/`null`; chặn tường minh chồng lấp `timeline_start_frame < prev.timeline_end_frame` trên cùng track video (`EDL_SINGLE_TRACK_CLIP_OVERLAP` / `FAIL`). | Probe `MAJ-02_3_4` **PASS**. |
| **`MAJ-02` #5** | `TOOLS/film-core/postprod/media-validator.mjs` | Bổ sung xác minh IEEE 802.3 CRC32 cho từng chunk PNG + giải nén thực `zlib.inflateSync` luồng `IDAT` + kiểm soát kích thước scanline & filter byte (`0..4`). | PNG giả 6KB (`IDAT` `0xAA`, CRC `0x00000000`) bị chặn `FAIL` exit `2` (**PASS**). |
| **`MAJ-02` #6** | `TOOLS/film-core/quality/checks/technical.py` | Bắt buộc fail-closed cho `color_space`, `color_primaries`, `color_trc` khi chính sách yêu cầu; giữ nguyên tính xác định tuyệt đối cho `QA-14` (`run_id` và mốc thời gian theo hash & `mtime`). | Clip thiếu tag màu bị chặn `FAIL` (`COLOR_*`); **`QA-05` & `QA-14` PASS**. |
| **`MAJ-02` #7** | `TOOLS/film-core/series/index.mjs` | Nối đồng bộ SQLite tùy chọn (`series_canon`, `episode_manifests`), khóa bất biến tập đã `RELEASED` (`RELEASED_EPISODE_IMMUTABLE`), cấm nâng trạng thái lên `RELEASED`/`LOCKED` hoặc sửa canon đã khóa mà thiếu phê duyệt xác thực (`RELEASE_APPROVAL_REQUIRED` / `CANON_APPROVAL_REQUIRED`). | Probe `MAJ-02_7` & `SERIES-01..06` **PASS**. |
| **`ADV-02`** | `TOOLS/film-core/quality/evidence/provenance.mjs` | Kiểm tra từ chối URL có chữ ký (`X-Amz-Signature`, `X-Goog-Signature`, `sig`, `token`, ...) **trước** khi phân giải `relative_path`/`local_path`/`cacheDir`. | Probe `ADV-02` (`BLOCKED`, exit `4`, `ARTIFACT_SIGNED_URL_FORBIDDEN`) **PASS**. |
| **`MIN-01`** | `TOOLS/film-core/runtime/doctor.mjs`, `TOOLS/film-core/cli.mjs` | Hỗ trợ đầy đủ bí danh biến môi trường chuẩn (`PYTHON_PATH` / `PYTHON_BIN` / `FILM_CORE_PYTHON`, `FILM_STORAGE_DIR` / `FILM_TEMP_DIR`, `FILM_RUNTIME_DB_PATH` / `FILM_CORE_DB_PATH`) và giữ nguyên mặc định `bridgeUrl` cổng `8765`. | Probe `MIN-01` & **`PP-11` PASS**. |
| **`MIN-02`** | `TOOLS/film-core/cli.mjs`, `AGENT-BAO-CAO/Agent_3-MEDIA_QA_SERIES_V31_bao-cao.md` | Lọc cả `--project` và `--episode` trên `generation_jobs` lẫn `review_queue`; bổ sung bộ đếm BO `takes_count`, `takes_by_approval_status`, `releases_count`, `latest_release`, `qa_runs_count`, `qa_runs_by_verdict`; cập nhật lại dung lượng & SHA-256 thực tế cho toàn bộ 19 file bàn giao. | Probe `MIN-02` & **`OPS-04` PASS**. |

### 4.2. Bằng Chứng Kiểm Định Tổng Lực Wave 3
1. **Bộ kiểm thử chuẩn hóa của Agent 4 (`node --test tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs`):**
   - **Kết quả:** **`44 / 44 PASS`** (`0 FAIL`, `0 SKIP`, `exit 0`, thời gian `188.7s`) — không sửa bất kỳ dòng nào trong tệp test!
   - Chi tiết: `PP-01..14` (**14/14 PASS**), `SERIES-01..06` (**6/6 PASS**), `COST-01..04` (**4/4 PASS**), `OPS-01..04` (**4/4 PASS**), `QA-01..16` (**16/16 PASS** — bao gồm `QA-06` & `QA-16`).
2. **Bộ kiểm chứng đối kháng Wave 3 & 5-Schema `validateV31Contract` (`verify_wave3_agent3.mjs`):**
   - **Kết quả:** **`15 / 15 PASS`** (`0 FAIL`, `exit 0`) xác nhận `validateV31Contract` trả `{ ok: true, errors: [] }` trên cả 5 lược đồ (`release-manifest`, `edl`, `qa-result.v1`, `episode`, `world-state`), toàn bộ ca đối kháng `CRIT-01`/`CRIT-04`/`MAJ-02` #1–#7/`ADV-02`/`MIN-01`/`MIN-02`, và `0` đường dẫn ổ đĩa cố định.
3. **Kiểm tra cú pháp & lược đồ SQLite:** `node --check` 10/10 file `.mjs` PASS, `python -m py_compile` PASS, `studio/server/schema.sql` chạy lặp 2 lần `:memory:` PASS (`cost_events` có đủ 30 cột chuẩn `001_runtime.sql`).

---

## 5. Phụ Lục Vá Phẫu Thuật Wave 5 / Round 3 (`R2-CRIT-02` — Đóng Triệt Để CLI Anti-Spoof Bypass)

- **Phạm vi sửa:** `TOOLS/film-core/quality/cli.mjs` (`resolveOutOfBandCliAuthContext`, `runReleaseCheckFromFile`), `TOOLS/film-core/quality/release-gate.mjs` (`validateApprovalRecord`, `evaluateReleaseGate`), `TOOLS/film-core/cli.mjs` (`release-check`).
- **Khắc phục thực tế:**
  1. `runReleaseCheckFromFile` **KHÔNG BAO GIỜ** truyền `trustedAuthContext: null` nữa; luôn tạo `trustedAuthContext` ngoài băng từ tiến trình CLI (`{ type: 'unverified_cli_or_agent', verified: false, source: 'cli_process', pid: process.pid, host: os.hostname() }`) và khóa `allowInlineHumanSession: false`. Tuyệt đối không đọc `trustedAuthContext`, `caller_identity`, hay `auth_token_verified` từ tệp JSON `--input` không tin cậy.
  2. Chỉ cho phép xác thực phiên người qua kênh ngoài băng: (a) programmatic in-memory `trustedAuthContext` có `verified: true` từ server đã xác thực, hoặc (b) chữ ký HMAC-SHA256 ngoài băng qua biến môi trường máy chủ `FILM_HUMAN_AUTH_HMAC_SECRET` (>= 16 ký tự) đối chiếu `--auth-session-proof <session_id>.<hmac_hex>` bằng `crypto.timingSafeEqual`.
  3. Trong `release-gate.mjs`: khi có `trustedAuthContext`, bỏ qua hoàn toàn `approval.caller_identity` trong JSON; khi gọi programmatic không có `trustedAuthContext`, loại bỏ `approval.auth_token_verified` và từ chối `caller_identity.type === 'human'` (chỉ giữ tương thích chặt `type === 'human_session'` khớp `session_id` không rỗng ở cả 2 phía cho unit harness `QA-16`).
- **Bằng chứng xác minh live (`task-284` — `6 / 6` PASS, exit `0`):**
  - `node TOOLS/film-core/quality/cli.mjs release-check --input evil_human.json` (`caller_identity: { type: "human", verified: true }` + chèn giả `trustedAuthContext` ở root JSON) → **`exit 2`, `verdict: "FAIL"`, `release_manifest: null`, `FORGED_HUMAN_APPROVAL`**.
  - `node TOOLS/film-core/cli.mjs release-check --input evil_human.json` → **`exit 2`, `verdict: "FAIL"`, `release_manifest: null`, `FORGED_HUMAN_APPROVAL`**.
  - `quality/cli.mjs` và `cli.mjs` với `evil_human_session.json` (`caller_identity: { type: "human_session", verified: true }`) → cả 2 đều **`exit 2`, `verdict: "FAIL"`, `release_manifest: null`, `FORGED_HUMAN_APPROVAL`**.
  - Đối chứng dương ngoài băng (`FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof` hợp lệ) → **`exit 0`, `verdict: "PASS"`, `has_manifest: true`**; chữ ký sai → **`exit 2`, `verdict: "FAIL"`, `release_manifest: null`**.
- **Kết quả chạy lại bộ kiểm thử Agent 4 (`task-285`):** **`50 / 51 PASS`** (`postprod_series_cost_ops.test.mjs` **32 / 32 PASS**, `quality.test.mjs` **18 / 19 PASS**, bao gồm `QA-02..16` và `REDTEAM-QA-01..03` đều PASS). Ca duy nhất chưa xanh là `QA-01:231-237` trong `tests/film-core/quality.test.mjs` (thuộc quyền Agent 4) vì ca test cũ tự gửi `makeHumanApproval` nhúng trong JSON `--input` tới `quality/cli.mjs release-check` mà không truyền chứng thực ngoài băng — đúng chính lỗ hổng `R2-CRIT-02` vừa khóa kín. Agent 3 không sửa tệp test của Agent 4 và không hạ chuẩn bảo mật; đã báo cáo CEO để Agent 4 cập nhật `QA-01:225-237` truyền `FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof` và bổ sung test khóa `R2-CRIT-02`.

---

**Ký xác nhận Round 3 / Wave 5:** Agent 3 (`V3.1 Media, EDL/NLE, QA, Doctor & Series Engineer`) — `2026-12-06`
