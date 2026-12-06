# BIÊN BẢN KIỂM THỬ ĐỘC LẬP & HỒI QUY — AGENT 4 (V3.1 INDEPENDENT QA & REGRESSION ENGINEER)

- **Vai trò:** Agent 4 — V3.1 Independent QA & Regression Engineer
- **Nhánh Git:** `feat/sop-v3-filmos-runtime` (Workspace: `E:\1studio`)
- **Ngày lập báo cáo:** `2026-12-06`
- **Phạm vi kiểm thử:** Ma trận nghiệm thu **58 ca V3.1** (`RT-01..14`, `QA-01..16`, `PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04`) + **13 ca Khóa Hồi Quy Red-Team Round 2 & Round 3** (`REDTEAM-RT-01..05`, `REDTEAM-QA-01..04`, `REDTEAM-PP-01..04` — tổng **71 ca V3.1**) + Bộ hồi quy nền tảng **50 ca FilmOS V3.0 / Security** (`sop_v3_t01_t25.test.mjs`, `security_hardening.test.mjs`)
- **Trạng thái nghiệm thu thực tế (`implementation_status`):** **`OFFLINE_VERIFIED`** *(Round 3 Final Lock: **121 / 121 PASS, 0 FAIL, 0 SKIP** — đã đóng và khóa hồi quy toàn bộ `BUG-01`, `BUG-02`, `CRIT-01..03`, `MAJ-01..04`, `ADV-01..03`, `R2-CRIT-01`, `R2-CRIT-02`. Giữ nguyên phân loại trung thực: **CHƯA** đủ điều kiện `PILOT_ACCEPTED` hay `NLE_VERIFIED` do 5 hạng mục Class C / thủ công vẫn ở trạng thái `LIVE_NOT_RUN` / `MANUAL_NOT_RUN`)*
- **Môi trường kiểm thử thực tế:** Windows (`win32`), Node.js `v20.20.2`, Python `3.13.17`, FFmpeg/FFprobe `N-129410-g7deb6639f9-20261130`
- **Tuân thủ kỷ luật độc lập:**
  - `0` chỉnh sửa mã nguồn production (`TOOLS/`, `scripts/`, `Docs/`, `PROJECTS/`, `Tailieunangcap/`, `main`, `tests/film-core/fixtures/shot005-count/fixture.json`, `TOOLS/FilmOS/tests/*` giữ nguyên 100%).
  - `0` gói npm bên ngoài — 100% built-in Node.js v20 (`node:test`, `node:assert/strict`, `node:fs`, `node:path`, `node:os`, `node:crypto`, `node:child_process`, `node:http`, `node:net`, `node:vm`, `node:zlib`, `node:url`, `node:module`).
  - `0` lệnh tạo video trả phí / `0` cuộc gọi live Chrome Google Flow.
  - `0` hạ chuẩn assertion để che lỗi production: giữ nguyên kiểm định chặt ở Round 1 (`56/58 PASS, 2 FAIL`) và tăng cường thêm **11 khóa hồi quy Red-Team** ở Round 2 (**`69/69 PASS, 0 FAIL`**).
  - `0` file `.sqlite` hay thư mục tạm còn sót trong repo sau khi hoàn tất cả 2 bộ kiểm thử (`TOOLS/ExtentionVideo/bridge/.runtime_data/` hoàn toàn trống nhờ bản vá `ADV-03`).

---

## 0A. PHỤ LỤC ROUND 3 — WAVE 5 FINAL RED-TEAM LOCK & FULL RUN (`2026-12-06`)

Sau khi Agent 2 và Agent 3 hoàn tất bản vá đóng 2 lỗi tồn dư Round 2 (**`R2-CRIT-01`** và **`R2-CRIT-02`**), Agent 4 đã:
1. Cập nhật `QA-01` (`tests/film-core/quality.test.mjs`) để truyền xác thực ngoài băng (`FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof <sessionId>.<hmac>`) khi gọi `release-check` ở nhánh `PASS`/`FAIL`.
2. Bổ sung **`REDTEAM-QA-04`** (`R2-CRIT-02`) khóa chặt cả `TOOLS/film-core/quality/cli.mjs` lẫn `TOOLS/film-core/cli.mjs` chống JSON tự nhận `caller_identity` (`type: "human"` và `"human_session"`), `trustedAuthContext`, `auth_token_verified: true` hoặc HMAC sai → `exit 2 / FAIL / release_manifest: null / FORGED_HUMAN_APPROVAL`.
3. Bổ sung **`REDTEAM-RT-05`** (`R2-CRIT-01`) kiểm chứng thực thi live `mcpb/server/flow-bridge.js` `/push` đăng ký `referenceImages` thật → HTTP `200`, `requiredAssetsByShot[0].length === 1` khớp `sha256` thật, `GET /jobs/:id` ghi `status === 'WAIT_ASSETS'` và `required_assets.length === 1`; đường dẫn ref không tồn tại bị chặn fail-closed HTTP `400`.

### 0A.1. Kết Quả Thực Thi Round 3 (Authoritative Final — `121 / 121 PASS`)

| Bộ kiểm thử | Lệnh chạy | Pass / Total | Fail / Skip | Exit | Duration (`ms`) |
| --- | --- | :---: | :---: | :---: | ---: |
| **V3.1 58 Ca + 13 Ca Khóa Red-Team** (9 suites) | `node --test tests/film-core/runtime.test.mjs tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs` | **71 / 71** | `0 / 0` | `0` | `359,436.2869` |
| **FilmOS V3.0 & Security Regression** (5 suites) | `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs` | **50 / 50** | `0 / 0` | `0` | `47,943.3154` |
| **TỔNG CỘNG ROUND 3** | **14 suites** | **121 / 121 (100%)** | **`0 / 0`** | **`0`** | **`407,379.6023`** |

### 0A.2. Hai Ca Khóa Mới Round 3 & SHA-256 Cuối Cùng Của 3 File Kiểm Thử

| Mã Ca | Lỗi khóa | File kiểm thử | Kết quả | Duration (ms) | Bằng chứng xác minh |
| --- | --- | --- | :---: | ---: | --- |
| **`REDTEAM-QA-04`** | `R2-CRIT-02` | `tests/film-core/quality.test.mjs` | **PASS** | 6,569.45 | Cả `quality/cli.mjs` & `cli.mjs` từ chối JSON chứa `caller_identity` (`human` & `human_session`) + `trustedAuthContext` + `auth_token_verified: true` (không proof) và từ chối HMAC proof sai bằng `exit 2 / FAIL / release_manifest: null / FORGED_HUMAN_APPROVAL`. |
| **`REDTEAM-RT-05`** | `R2-CRIT-01` | `tests/film-core/runtime.test.mjs` | **PASS** | 10,156.60 | Live `mcpb/server/flow-bridge.js` `POST /push` với PNG hợp lệ trả `200`, `requiredAssetsByShot[0][0].sha256` khớp file thật, `GET /jobs/:id` là `WAIT_ASSETS` (`required_assets.length === 1`); ref không tồn tại bị chặn `400`. |

| File kiểm thử (Round 3 Final) | Số ca | Dung lượng | SHA-256 (Full — Round 3) |
| --- | :---: | ---: | --- |
| `tests/film-core/runtime.test.mjs` | 19 (`RT-01..14` + `REDTEAM-RT-01..05`) | 76,773 B | `32D68A0AAFD497FF51F7544250D325B827458B309ADA62673D8CBA6B8118BD06` |
| `tests/film-core/quality.test.mjs` | 20 (`QA-01..16` + `REDTEAM-QA-01..04`) | 57,423 B | `30278AF365A7D3B841AE69F4C8B1D76F307EB7C4DB2D38B994553DB5F85FE766` |
| `tests/film-core/postprod_series_cost_ops.test.mjs` | 32 (`PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04` + `REDTEAM-PP-01..04`) | 72,130 B | `CAAEAA2F7950993A06CE703DCFFE2258AE7543A4E2B84204909D20D330A270BC` |

- **Xác minh sạch sẽ repo sau Round 3:** `TOOLS/ExtentionVideo/bridge/.runtime_data/` trống 100%; quét `.sqlite` đệ quy toàn `E:\1studio` xác nhận `0` file `.sqlite`/tạm do test sinh ra; `0` chỉnh sửa mã nguồn production.

---

## 0. PHỤ LỤC ROUND 2 — WAVE 4 RE-VERIFICATION & RED-TEAM REGRESSION LOCKS (`2026-12-06`)

Sau khi Agent 1, Agent 2 và Agent 3 hoàn tất Wave 3 Remediation đóng toàn bộ `4 CRITICAL`, `4 MAJOR`, `3 MINOR`, `BUG-01`, `BUG-02` và `ADV-01..03`, Agent 4 đã:
1. Đồng bộ `RT-03` sang trạng thái hợp đồng chuẩn `PENDING_RECOVERY_CHECK` (`recovery_check_required === true` + `validateV31Contract('AccountHold', expiredHold).ok === true`).
2. Bổ sung **11 ca Khóa Hồi Quy Red-Team (`REDTEAM-RT-01..04`, `REDTEAM-QA-01..03`, `REDTEAM-PP-01..04`)** vào 3 file kiểm thử mà **không hạ chuẩn** bất kỳ assertion nào (`QA-06` và `QA-16` giữ nguyên kiểm định chặt từ Round 1 và đã **PASS 100%**).
3. Tái thực thi đầy đủ cả 2 bộ kiểm thử và kiểm tra sạch sẽ repo (`0` file `.sqlite` thừa).

### 0.1. Kết Quả Thực Thi Round 2 (Authoritative — 100% PASS)

#### A. Bộ Kiểm Thử V3.1 + Red-Team Regression Locks (69 Ca, 9 Suites)

```powershell
node --test tests/film-core/runtime.test.mjs tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs
```

| Chỉ số | Kết quả thực tế Round 2 |
| --- | --- |
| **Tổng số ca kiểm thử (`tests`)** | **69** (9 suites: 58 ca V3.1 + 11 ca Khóa Red-Team) |
| **Đạt (`pass`)** | **69 / 69 (100%)** |
| **Thất bại (`fail`)** | **0** |
| **Bỏ qua / Hủy (`skipped / cancelled`)** | **0 / 0** |
| **Exit code** | **`0`** |
| **Tổng thời gian (`duration_ms`)** | **`185,794.0517 ms`** (~3m10s) |

Phân bổ & SHA-256 mới nhất (Round 2) của 3 file kiểm thử:

| File kiểm thử | Phạm vi ca | Pass / Total | Duration (`ms`) | Dung lượng | SHA-256 (Full — Round 2) |
| --- | --- | :---: | ---: | ---: | --- |
| `tests/film-core/runtime.test.mjs` | `RT-01..14` + `REDTEAM-RT-01..04` (18 ca) | **18 / 18** | `184,693.03` *(2 suites)* | 72,340 B | `45D2D879B0296A9FDBA62E40C1F337F4A5EA169AE85A00B0A75110531024B329` |
| `tests/film-core/quality.test.mjs` | `QA-01..16` + `REDTEAM-QA-01..03` (19 ca) | **19 / 19** | `51,714.93` *(2 suites)* | 52,306 B | `23A64BF00435E9F610C9AD640593845CE330D105B2BB89EDC4BC5CA05D0D9F02` |
| `tests/film-core/postprod_series_cost_ops.test.mjs` | `PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04` + `REDTEAM-PP-01..04` (32 ca) | **32 / 32** | `126,297.75` *(5 suites)* | 72,130 B | `CAAEAA2F7950993A06CE703DCFFE2258AE7543A4E2B84204909D20D330A270BC` |

#### B. Bộ Kiểm Thử Hồi Quy FilmOS V3.0 & Security (50 Ca, 5 Suites — 0 Hồi Quy)

```powershell
node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs
```

| Chỉ số | Kết quả thực tế Round 2 |
| --- | --- |
| **Tổng số ca (`tests`)** | **50** (5 suites: `SEC01–SEC07`, `T01–T25`, `K01–K06`, `H01–H03`, `RT01–RT07`) |
| **Đạt (`pass`)** | **50 / 50 (100%)** |
| **Thất bại / Bỏ qua (`fail / skipped`)** | **0 / 0** |
| **Exit code** | **`0`** |
| **Tổng thời gian (`duration_ms`)** | **`31,989.2381 ms`** (~36s) |

> **Tổng hợp cả 2 bộ kiểm thử Round 2:** **`119 / 119 PASS` (`0 FAIL`, `0 SKIP`)**.

### 0.2. Xác Nhận Đóng Triệt Để Các Lỗi Round 1 & 11 Ca Khóa Hồi Quy Red-Team

| Mã Ca Khóa / Defect | Ánh xạ Red-Team | File kiểm thử | Kết quả Round 2 | Duration (ms) | Bằng chứng đóng thực tế |
| --- | --- | --- | :---: | ---: | --- |
| **`QA-06` (`BUG-01`)** | `BUG-01` | `quality.test.mjs` | **PASS (CLOSED)** | 22.43 | `fixture.json:63,78` đã khớp 100% SHA-256 trên đĩa (`ee823c...5960a314198`) + 3 kiểm tra ngữ nghĩa `6 > 5` / `5 === 5` PASS. |
| **`QA-16` (`BUG-02`)** | `BUG-02`, `CRIT-02` | `quality.test.mjs` | **PASS (CLOSED)** | 255.70 | `evaluateReleaseGate()` xuất `ReleaseManifest` bất biến (`Object.isFrozen === true`) vượt qua `validateV31Contract('release-manifest', ...)` với `0` lỗi. |
| **`RT-03` (`MAJ-01`)** | `MAJ-01` | `runtime.test.mjs` | **PASS (CLOSED)** | 5,671.46 | Hold hết cooldown chuyển đúng chuẩn `status === 'PENDING_RECOVERY_CHECK'`, `recovery_check_required === true`, đạt `validateV31Contract('AccountHold', expiredHold).ok === true`. |
| **`REDTEAM-RT-01`** | `CRIT-02` | `runtime.test.mjs` | **PASS** | 3,780.28 | Toàn bộ 3 schema runtime của Agent 2 (`AccountHold` active & expired, `CommandResult`, `SubmitGrant`) đạt `validateV31Contract(...)` với `0` lỗi. |
| **`REDTEAM-RT-02`** | `CRIT-03`, `MAJ-04` | `runtime.test.mjs` | **PASS** | 17,651.24 | `submit_job` bị chặn `429 ACCOUNT_HELD` trên cả HTTP `/command` và MCP stdio `flow_bridge_control`; `/command-result` & `/heartbeat` ép `401 BRIDGE_AUTH_REQUIRED` khi thiếu/sai token; `/pending` ẩn danh không rò lệnh có `target_profile_id`; thứ tự FIFO batch được bảo toàn tuyệt đối. |
| **`REDTEAM-RT-03`** | `CRIT-03`, `MAJ-04`, `ADV-01` | `runtime.test.mjs` | **PASS** | 40.50 | `matchesUploadedOptionText` từ chối `a.png` vs `'b.png đang tải lên'` và `pip.png` vs `'pips_group.png'`; `open_project` qua `pullFromBridge` không deadlock và báo `SUCCEEDED`. |
| **`REDTEAM-RT-04`** | `MAJ-01` | `runtime.test.mjs` | **PASS** | 11,534.93 | SQLite DB mới khởi tạo chỉ bằng `001_runtime.sql` (không fallback) xác nhận `PRAGMA synchronous = 2 (FULL)`, chạy sạch `AccountPolicyService.setHold` và `CostLedgerService.reserveForJob`. |
| **`REDTEAM-QA-01`** | `CRIT-01` | `quality.test.mjs` | **PASS** | 7.60 | `decision: 'REJECTED'` phủ quyết `APPROVED` (`FAIL`, exit 2); `STALE` / `ERROR` / `applicability: false` không phép / `shots: []` chặn release (`BLOCKED`, exit 4); JSON tự nhận `actor_type: 'human'` thiếu `caller_identity` xác thực & chuỗi tiếng Việt `"Tony đã duyệt"` bị chặn `FORGED_HUMAN_APPROVAL` (exit 2). |
| **`REDTEAM-QA-02`** | `CRIT-02` | `quality.test.mjs` | **PASS** | 2,222.84 | Toàn bộ `QAResult` từ `evaluateCharacterCount`, `evaluatePropsAndTransform`, `evaluateDialogueAndVoice` (`silent_intentional`) và tất cả 7 check của `technical.py` đạt `validateV31Contract('qa-result', ...)` với `0` lỗi. |
| **`REDTEAM-QA-03`** | `MAJ-02`, `ADV-02` | `quality.test.mjs` | **PASS** | 11.04 | `observations: []` luôn trả `BLOCKED` (`MISSING_OBSERVATIONS`, exit 4) dù có `reviewVerdict: PASS`; `ArtifactResolver.resolve` chặn signed URL (`ARTIFACT_SIGNED_URL_FORBIDDEN`, exit 4) ngay cả khi file tồn tại sẵn trên đĩa & cacheDir. |
| **`REDTEAM-PP-01`** | `CRIT-02` | `postprod_series_cost_ops.test.mjs` | **PASS** | 30.08 | 3 schema Agent 3 (`Episode`, `WorldState`, `EDL`) đạt `validateV31Contract(...)` với `0` lỗi; `edl-compiler` xử lý chuẩn `source_in_frames`/`source_out_frames` và chuỗi `"1280x720"`. |
| **`REDTEAM-PP-02`** | `MAJ-02` | `postprod_series_cost_ops.test.mjs` | **PASS** | 4.51 | File PNG giả 6KB có `IHDR` + dữ liệu rác `0xAA` trong `IDAT` + CRC `0x00000000` bị chặn `FAIL` (exit 2). |
| **`REDTEAM-PP-03`** | `MAJ-02` | `postprod_series_cost_ops.test.mjs` | **PASS** | 47.92 | Tập phim trạng thái `RELEASED` bất biến (`RELEASED_EPISODE_IMMUTABLE`) và nâng cấp lên `RELEASED` không có phê duyệt xác thực bị chặn (`RELEASE_APPROVAL_REQUIRED`). |
| **`REDTEAM-PP-04`** | `MAJ-03` | `postprod_series_cost_ops.test.mjs` | **PASS** | 5,358.93 | `preprod-gate.cjs` `verifyPostprodReadyGate` mặc định (`strictV3=true`) fail-closed khi thiếu `selected_takes.json` (`BLOCKED`, exit 4) và khi MP4 thiếu audio thoại (`FAIL`, exit 2). |
| **Workspace Clean (`ADV-03`)** | `ADV-03` | Repo scan | **PASS (CLOSED)** | — | `TOOLS/ExtentionVideo/bridge/.runtime_data/` trống 100% sau khi chạy xong cả bộ 50 ca FilmOS lẫn bộ 69 ca V3.1; `0` file `.sqlite` do test sinh ra tồn tại trong `E:\1studio`. |

---

## 1. Lịch Sử Thực Thi Round 1 (Lưu Vết Kiểm Chứng Trước Khi Vá Wave 3)

### 1.1. Bộ Kiểm Thử Ma Trận 58 Ca V3.1 (Mới tạo bởi Agent 4)

```powershell
node --test tests/film-core/runtime.test.mjs tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs
```

| Chỉ số | Kết quả thực tế |
| --- | --- |
| **Tổng số ca kiểm thử (`tests`)** | **58** (6 suites) |
| **Đạt (`pass`)** | **56** |
| **Thất bại (`fail`)** | **2** (**`QA-06`** — `BUG-01`, **`QA-16`** — `BUG-02`; đều là lỗi thật trong fixture/production, không hạ chuẩn) |
| **Bỏ qua / Hủy (`skipped / cancelled`)** | **0 / 0** |
| **Exit code** | `1` (do 2 lỗi thật chưa vá) |
| **Tổng thời gian (`duration_ms`)** | **`181,844.5508 ms`** (~3m06s) |

Phân bổ theo từng file kiểm thử:

| File kiểm thử | Phạm vi ca | Pass / Total | Duration (`ms`) | Dung lượng | SHA-256 (Full) |
| --- | --- | :---: | ---: | ---: | --- |
| `tests/film-core/runtime.test.mjs` | `RT-01`..`RT-14` (14 ca) | **14 / 14** | `180,301.79` | 57,578 B | `F32013BCBB3121EB7020428B5BBEDECD228A081A42F6414E6A119E8272A932A9` |
| `tests/film-core/quality.test.mjs` | `QA-01`..`QA-16` (16 ca) | **14 / 16** (2 FAIL: `QA-06`, `QA-16`) | `57,988.45` | 42,097 B | `B91CAFA4D28CF9423832F2826D227EAFA5EC11CBD2A064C00C734741E739DBB3` |
| `tests/film-core/postprod_series_cost_ops.test.mjs` | `PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04` (28 ca) | **28 / 28** | `143,633.15` *(4 suites)* | 61,412 B | `6597302CE6DBBA79D812B412B92B096395A12239778B9EAB05420CDD8C96BE53` |

### 1.2. Bộ Kiểm Thử Hồi Quy Nền Tảng FilmOS V3.0 & Security (0 Hồi Quy)

```powershell
node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs
```

| Chỉ số | Kết quả thực tế |
| --- | --- |
| **Tổng số ca (`tests`)** | **50** (5 suites: `SEC01–SEC07`, `T01–T25`, `K01–K06`, `H01–H03`, `RT01–RT07`) |
| **Đạt (`pass`)** | **50 / 50** |
| **Thất bại / Bỏ qua (`fail / skipped`)** | **0 / 0** |
| **Exit code** | `0` |
| **Tổng thời gian (`duration_ms`)** | **`58,812.9549 ms`** (~1m04s) |

---

## 2. Lỗi Thực Tế Phát Hiện Ở Round 1 (Đã Đóng Trong Wave 3 & Xác Nhận PASS Ở Round 2)

### BUG-01 [CRITICAL — CLOSED IN WAVE 3, VERIFIED PASS IN ROUND 2] — Sai SHA-256 trong Golden Regression Fixture `F01` (`QA-06`)

- **Ca thất bại:** `QA-06` (`tests/film-core/quality.test.mjs:469`, lỗi tại dòng `513`)
- **File lỗi (thuộc quyền sở hữu Agent 3):** `tests/film-core/fixtures/shot005-count/fixture.json` — dòng **63** và dòng **78**
- **Mô tả lỗi:**
  - File ảnh thực tế trên đĩa `PROJECTS/bruno-ep01-full-3min/assets/keyframes/key_005_pips_plot.jpg` (`788,667` bytes) có SHA-256 thực tế (đã xác minh độc lập bằng cả Node `crypto.createHash('sha256')` lẫn PowerShell `Get-FileHash`):
    - **Actual (on disk):** `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198`
    - **Committed (`fixture.json:63,78`):** `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e9c60a314198` *(lệch 2 ký tự hex `9c` thay vì `59` ở vị trí 53–54)*
  - Lưu ý: File còn lại `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` (`a27f3029e515e05b9905a8ca4251536fea4f1c5c607926e4fe4844792e0f596d`, `1,858,522` bytes) khớp 100% trên đĩa.
  - **Bằng chứng phân tách logic:** Trong cùng ca `QA-06`, toàn bộ 3 kiểm tra logic ngữ nghĩa `evaluateCharacterCount()` đều **ĐẠT** trước khi chạm lệnh kiểm tra hash trên đĩa:
    1. `6 Pips > 5` chưa xác nhận → `verdict: "REVIEW"`, `exit_code: 3` (KHÔNG BAO GIỜ `PASS`).
    2. `6 Pips > 5` đã xác nhận → `verdict: "FAIL"`, `exit_code: 2`, `reason_codes` chứa `CHARACTER_COUNT_EXCEEDED`.
    3. Positive control `5 === 5` → `verdict: "PASS"`, `exit_code: 0`.
- **Tác động:** Bất kỳ bộ kiểm chứng provenance chặt (`ArtifactResolver`) nào nạp `fixture.json` để xác thực đĩa đều sẽ từ chối với lỗi `ARTIFACT_HASH_MISMATCH`.
- **Lệnh tái hiện:**
  ```powershell
  node --test --test-name-pattern "QA-06" tests/film-core/quality.test.mjs
  ```
- **Trace lỗi nguyên văn:**
  ```text
  AssertionError [ERR_ASSERTION]: fixture.json SHA-256 mismatch for PROJECTS/bruno-ep01-full-3min/assets/keyframes/key_005_pips_plot.jpg
  + actual - expected
  + 'ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198'
  - 'ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e9c60a314198'
      at TestContext.<anonymous> (file:///E:/1studio/tests/film-core/quality.test.mjs:513:12)
  ```
- **Hướng khắc phục đề xuất (cho Agent 3):** Sửa `sha256` tại dòng 63 và dòng 78 của `tests/film-core/fixtures/shot005-count/fixture.json` thành `ee823c690fd5847158caf6be8d50dcd109c7d836b7d9da8948f3e5960a314198`.

---

### BUG-02 [CRITICAL — CLOSED IN WAVE 3, VERIFIED PASS IN ROUND 2] — Lệch Contract Schema giữa `release-gate.mjs` và `release-manifest.v1.schema.json` (`QA-16`)

- **Ca thất bại:** `QA-16` (`tests/film-core/quality.test.mjs:910`, lỗi tại dòng `956`)
- **File lỗi (lệch hợp đồng giữa Agent 3 và Agent 1):**
  - Producer: `TOOLS/film-core/quality/release-gate.mjs` (hàm `evaluateReleaseGate`, dòng **480–513**)
  - Canonical Schema: `TOOLS/film-core/contracts/release-manifest.v1.schema.json` (kiểm định bởi `validateV31Contract('release-manifest', ...)` trong `TOOLS/film-core/contracts/index.mjs`)
- **Mô tả lỗi:**
  - Khi đầy đủ điều kiện (`PASS` + `FRESH` + phê duyệt con người đã xác thực), `evaluateReleaseGate()` trả về đúng `aggregate_verdict: "PASS"`, `exit_code: 0`, `evidence_freshness: "FRESH"`, `publish_authorized: false`, và `Object.isFrozen(res.release_manifest) === true`.
  - **TUY NHIÊN**, object `res.release_manifest` xuất ra **không tuân thủ** hợp đồng chuẩn `release-manifest.v1.schema.json`, vi phạm **14 lỗi bắt buộc**:
    - **9 trường top-level bắt buộc bị thiếu** (do `release-gate.mjs` tự đặt tên khác):
      - Thiếu `manifest_revision`, `master_artifact_id`, `master_sha256`, `timeline_hash`, `gate_results`, `evidence_manifest_uri`, `source_commit`, `build_id`, `config_hash`
      - Thay vào đó `release-gate.mjs` xuất các trường không có trong schema chuẩn: `master_artifact.{artifact_id, sha256}`, `edl_hash`, `qa_check_summary`, `human_master_approval_ids`, `shot_counters`.
    - **4 trường bắt buộc trên phần tử `selected_take_snapshot[i]` bị thiếu + 1 lỗi invariant miền:**
      - Thiếu `take_id`, `artifact_id`, `sha256`, `approval_event_id`
      - Thay vào đó `release-gate.mjs` xuất `selected_take_id`, `artifact_sha256` và bỏ rơi `artifact_id`, `approval_event_id` → kích hoạt luôn lỗi invariant `aggregate_verdict=PASS requires every selected take to be APPROVED with an approval_event_id`.
- **Lệnh tái hiện:**
  ```powershell
  node --test --test-name-pattern "QA-16" tests/film-core/quality.test.mjs
  ```
- **Trace lỗi nguyên văn:**
  ```text
  AssertionError [ERR_ASSERTION]: ReleaseManifest emitted by release-gate.mjs failed validateV31Contract('release-manifest'):
  $: missing required property "manifest_revision"
  $: missing required property "master_artifact_id"
  $: missing required property "master_sha256"
  $: missing required property "timeline_hash"
  $: missing required property "gate_results"
  $: missing required property "evidence_manifest_uri"
  $: missing required property "source_commit"
  $: missing required property "build_id"
  $: missing required property "config_hash"
  $.selected_take_snapshot[0]: missing required property "take_id"
  $.selected_take_snapshot[0]: missing required property "artifact_id"
  $.selected_take_snapshot[0]: missing required property "sha256"
  $.selected_take_snapshot[0]: missing required property "approval_event_id"
  $.selected_take_snapshot[0]: aggregate_verdict=PASS requires every selected take to be APPROVED with an approval_event_id
  false !== true
      at TestContext.<anonymous> (file:///E:/1studio/tests/film-core/quality.test.mjs:956:12)
  ```
- **Hướng khắc phục đề xuất (cho Agent 3 / Agent 1):** Chuẩn hóa cấu trúc `release_manifest` trong `TOOLS/film-core/quality/release-gate.mjs:480-513` để xuất đúng toàn bộ trường bắt buộc của `release-manifest.v1.schema.json` và tự chạy `validateV31Contract('release-manifest', manifest)` làm post-condition trước khi trả `PASS`.

---

## 3. Phát Hiện Tư Vấn / Phòng Thủ Sâu (Advisory Findings — Non-Blocking)

| Mã | Mức độ | Vị trí (`file:line`) | Mô tả & Khuyến nghị |
| --- | :---: | --- | --- |
| **ADV-01** | Minor | `TOOLS/ExtentionVideo/extension/background.js:814-821` | Hàm `classifyFiles` dùng `t.includes(fn) \|\| t.includes(stem)` để khớp DOM text của Flow listbox. Nếu file ảnh có stem rất ngắn (ví dụ `a.png` → stem `a`), chuỗi trạng thái tiếng Việt như `"b.png đang tải lên"` chứa chữ `"a"` sẽ khớp nhầm vào `uTexts`, khiến `a.png` bị phân loại nhầm thành `unknown` thay vì `ready`. **Khuyến nghị:** chỉ khớp `stem` khi `stem.length >= 3` hoặc dùng ranh giới từ (`word boundary`) / ưu tiên khớp chính xác `fn`. |
| **ADV-02** | Minor | `TOOLS/film-core/quality/evidence/provenance.mjs:68-193` | `ArtifactResolver.resolve()` từ chối tốt `expires_at` quá hạn, `access_denied`, và signed URL từ xa chưa cache; đồng thời `validateV31Contract('artifact-v1', ...)` chặn tham số `X-Amz-Signature`/`token=`. Tuy nhiên, nếu một manifest chứa signed URL trong `logical_uri` **đồng thời** có bản local `relative_path`/`cacheDir` cùng hash, `ArtifactResolver.resolve()` chưa tự chặn regex `SIGNED_URL_PARAM_RE`. **Khuyến nghị:** thêm kiểm tra `SIGNED_URL_PARAM_RE` ngay đầu `ArtifactResolver.resolve()` để phòng thủ đa tầng. |
| **ADV-03** | Info | `TOOLS/FilmOS/tests/security_hardening.test.mjs` & `sop_v3_t01_t25.test.mjs` | Hai file test V3.0 nền tảng khi khởi chạy `flow-bridge.js` chưa truyền biến môi trường `FILM_CORE_DB_PATH` vào `os.tmpdir()`, nên để lại các file tạm `TOOLS/ExtentionVideo/bridge/.runtime_data/runtime_<port>.sqlite*` (đã được `.gitignore` che nhưng vẫn nằm trên đĩa). Agent 4 đã dọn sạch các file `.runtime_data/runtime_*.sqlite*` sinh ra từ lượt chạy hồi quy của chính mình; toàn bộ 3 file test V3.1 mới của Agent 4 cô lập 100% DB vào `os.tmpdir()`. |

---

## 4. Ma Trận Nghiệm Thu Đầy Đủ 58 Ca V3.1

### Quy ước phân loại kiểm chứng
- **`OFFLINE_VERIFIED`**: Toàn bộ yêu cầu của ca được kiểm chứng đầy đủ bằng thực thi thật offline/local (SQLite, HTTP/MCP stdio, Python/FFmpeg/FFprobe, VM harness, CLI đa tiến trình).
- **`OFFLINE_VERIFIED + LIVE_NOT_RUN`**: Toàn bộ bất biến thuật toán, contract, state machine và VM/dry-run được xác minh offline; phần tương tác live với Google Flow / Chrome thật chưa chạy (cấm chi phí & thao tác trình duyệt live trong bước này).
- **`OFFLINE_VERIFIED + MANUAL_NOT_RUN`**: Phần tạo artifact/gate kỹ thuật được xác minh offline; phần nhập GUI Premiere/DaVinci Resolve hoặc xem/nghe trực tiếp của Chủ tịch Tony chưa thực hiện.

### 4.1. Phân hệ Runtime, Bridge, MCPB & Extension (`RT-01` .. `RT-14`) — `tests/film-core/runtime.test.mjs`

| Case ID | Phân loại | Kết quả | Duration (ms) | Tóm tắt bằng chứng kiểm thử |
| --- | --- | :---: | ---: | --- |
| **RT-01** | `OFFLINE_VERIFIED` + `LIVE_NOT_RUN` | **PASS** | 17,248.35 | VM harness `background.js`: trích xuất exact project ID từ URL, cô lập Project A vs Project B trên 2 tab, URL lạ không fallback sang tab Flow đầu tiên, trả `PROJECT_CONTEXT_MISMATCH`. *(Live Chrome Flow: `LIVE_NOT_RUN`)* |
| **RT-02** | `OFFLINE_VERIFIED` | **PASS** | 25,220.87 | Account hold chung giữa 2 profile chặn admission, lease và HTTP `POST /push` trên `flow-bridge.js` cổng động trả `429 ACCOUNT_HELD`. |
| **RT-03** | `OFFLINE_VERIFIED` | **PASS** *(Round 2)* | 5,671.46 | Longest-hold-wins (30m + 5m giữ 30m), clear sớm bị chặn `COOLDOWN_NOT_EXPIRED`, hết cooldown chuyển chuẩn `PENDING_RECOVERY_CHECK` (`recovery_check_required=true` + đạt `validateV31Contract('AccountHold', ...)`), clear hợp lệ cần `role + reason + evidence_ref` và ghi audit log. |
| **RT-04** | `OFFLINE_VERIFIED` | **PASS** | 2,052.97 | `createJob` trùng `idempotency_key` + payload được dedupe; đổi `model` trả `409 IDEMPOTENCY_CONFLICT`; nhảy trạng thái trái phép `QUEUED/READY -> OUTPUT_READY` bị chặn `ILLEGAL_STATE_TRANSITION`. |
| **RT-05** | `OFFLINE_VERIFIED` | **PASS** | 20,022.16 | Đua `claimLease` giữa 2 worker chỉ 1 thắng; lease hết hạn bị worker mới chiếm ở `epoch+1` → worker cũ `beginSubmit` bị chặn `STALE_LEASE`; `SubmitGrant` hết hạn bị chặn `GRANT_EXPIRED`. |
| **RT-06** | `OFFLINE_VERIFIED` | **PASS** | 14,558.11 | Crash/timeout khi `SUBMITTING` chuyển sang `UNKNOWN` (tuyệt đối không về `READY`); reconcile bằng `provider_operation_id` duy nhất + project + window nối thành công; chứng cứ mơ hồ → `REVIEW_REQUIRED`. |
| **RT-07** | `OFFLINE_VERIFIED` | **PASS** | 1,760.71 | Tiêm lỗi `simulateStorageError` trả fail-closed `STORAGE_UNAVAILABLE`, không trả `PASS` và bảo toàn nguyên vẹn dữ liệu trước đó. |
| **RT-08** | `OFFLINE_VERIFIED` + `LIVE_NOT_RUN` | **PASS** | 17,004.04 | `AssetService.verifyBatchReadiness` chặn `ASSET_NOT_READY` trên asset pending/failed; `background.js` `preuploadAssetsBatch` tải tuần tự đủ file còn lại ở chế độ single-file `<input>` và fail-closed `UPLOAD_TIMEOUT`. *(Live Flow upload: `LIVE_NOT_RUN`; xem `ADV-01`)* |
| **RT-09** | `OFFLINE_VERIFIED` | **PASS** | 4,305.83 | Đổi nội dung file tăng `asset_revision` (không tái dùng hash cũ), `verifyShotAttachments` chặn `ASSET_REVISION_MISMATCH` và chặn `>3` refs bằng `UNSUPPORTED_REF_COUNT` (0 `slice(0,3)` âm thầm). |
| **RT-10** | `OFFLINE_VERIFIED` | **PASS** | 14,693.47 | `CommandService` bền vững theo `command_id`, `ACK -> RECEIVED`, heartbeat cô lập từng profile (`is_stale` độc lập, không ghi đè toàn cục), sống sót sau khi khởi động lại bridge trên cùng `runtime.sqlite`. |
| **RT-11** | `OFFLINE_VERIFIED` | **PASS** | 4,298.19 | `build-mcpb.cjs --check` PASS (`ok: true`, khớp `canonical_sha256` & `build_id`) và tiến trình thật `mcpb/server/flow-bridge.js` ép cùng luật `ACCOUNT_HELD` + xác thực token trên cả HTTP `/push` lẫn MCP stdio `send_scenes_to_flow`. |
| **RT-12** | `OFFLINE_VERIFIED` | **PASS** | 20,551.90 | Retake tạo mới `generation_intent_id` + `take_id` và giữ nguyên lịch sử; khởi động lại bridge bảo toàn đủ `commands`, `command_results`, `generation_jobs`, `account_holds`. |
| **RT-13** | `OFFLINE_VERIFIED` | **PASS** | 26,427.79 | Giới hạn cấp tài khoản `max_concurrency = 1` & `min_spacing_sec` có hiệu lực xuyên 2 profile chung 1 `account_id`, kết hợp kiểm chứng `withUiLock` tuần tự trong `background.js`. |
| **RT-14** | `OFFLINE_VERIFIED` + `LIVE_NOT_RUN` | **PASS** | 242.53 | `run-dual-turbo.mjs --dry-run` thoát `0` với `estimated_only_not_measured: true` và `0` đường dẫn cứng `E:\`. *(Chạy live 25-shot Flow thật: `LIVE_NOT_RUN`)* |

### 4.2. Phân hệ Quality, Provenance, Semantic & Release Gate (`QA-01` .. `QA-16`) — `tests/film-core/quality.test.mjs`

| Case ID | Phân loại | Kết quả | Duration (ms) | Tóm tắt bằng chứng kiểm thử |
| --- | --- | :---: | ---: | --- |
| **QA-01** | `OFFLINE_VERIFIED` | **PASS** | 7,243.04 | Thứ tự ưu tiên verdict `FAIL > BLOCKED > REVIEW > PASS`, `PENDING`/`ERROR` → `BLOCKED`, `STALE` chỉ là metadata freshness, CLI exit codes đúng chuẩn `0 / 2 / 3 / 4 / 1`. |
| **QA-02** | `OFFLINE_VERIFIED` | **PASS** | 21.38 | `validateV31Contract` chặn `<computed-sha256>`, `<frame-id>`, `TODO`, SHA-256 sai, đường dẫn Windows tuyệt đối trong `relative_path`, và signed URL (`X-Amz-Signature`, `token=`). |
| **QA-03** | `OFFLINE_VERIFIED` | **PASS** | 22,445.06 | Nạp `pilot-1080p-v1.json`, `policy_hash` canonical khớp 100% giữa Node (`provenance.mjs`) và Python (`technical.py`), clip sai runtime ngoài ngưỡng policy bị `FAIL`. |
| **QA-04** | `OFFLINE_VERIFIED` | **PASS** | 7,827.33 | Kiểm tra tính áp dụng (`applicability=false` thiếu lý do/chính sách → `BLOCKED`), kiểm tra bắt buộc vs tùy chọn và sai khớp profile → `FAIL`. |
| **QA-05** | `OFFLINE_VERIFIED` | **PASS** | 9,310.55 | Chạy thật `technical.py` trên clip FFmpeg 1080p/24fps/-14 LUFS tổng hợp → xuất `QAResult` `PASS` (`exit 0`) có đủ `subject_hash`, `policy_hash`, `detector_version` thật. |
| **QA-06** | `OFFLINE_VERIFIED` | **PASS** *(Round 2; Round 1 FAIL `BUG-01` → CLOSED)* | 22.43 | Logic `evaluateCharacterCount` đạt (`6 > 5` chưa duyệt = `REVIEW`, đã duyệt = `FAIL/CHARACTER_COUNT_EXCEEDED`, positive control `5 === 5` = `PASS`), cả `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` lẫn `key_005_pips_plot.jpg` khớp 100% SHA-256 trên đĩa sau bản vá Wave 3. |
| **QA-07** | `OFFLINE_VERIFIED` | **PASS** | 1.77 | Che khuất cho phép (`3/5` thấy với `permitted_occlusion=2`): không tracking → `REVIEW` (không báo `FAIL` giả), có tracking → `PASS`; thiếu quá mức không phép (`2/5`) → `FAIL`. |
| **QA-08** | `OFFLINE_VERIFIED` | **PASS** | 3.99 | Bắt trùng lặp đạo cụ (`FAIL`), cho phép biến hình đã khai báo (`magic_transform`), `continuity.mjs` bắt trôi đạo cụ/trang phục không khai báo giữa các shot. |
| **QA-09** | `OFFLINE_VERIFIED` | **PASS** | 3.92 | Bắt mất từ phủ định bắt buộc trong lời thoại (`FAIL`) và khóa giọng `prompt_only` (`F14`) chặn `PASS` khi chưa có duyệt nghe của con người (`REVIEW`). |
| **QA-10** | `OFFLINE_VERIFIED` | **PASS** | 1.99 | Đổi 1 byte hash của master/artifact đánh dấu kết quả QA cũ là `STALE` → `release-gate` trả `BLOCKED` (`exit 4`). |
| **QA-11** | `OFFLINE_VERIFIED` | **PASS** | 0.91 | Đổi `take_id` hoặc `take_sha256` đã chọn làm mất hiệu lực phê duyệt continuity/master → `BLOCKED` (`exit 4`). |
| **QA-12** | `OFFLINE_VERIFIED` | **PASS** | 4.43 | Chống giả mạo: chuỗi `"Tony approved"` hoặc `actor_type: "human"` không qua phiên xác thực human/server bị chặn `FAIL / FORGED_HUMAN_APPROVAL` (`exit 2`). |
| **QA-13** | `OFFLINE_VERIFIED` | **PASS** | 1,926.22 | `technical.py --compare-baseline` gắn cờ `INCOMPARABLE_CONFIG` khi lệch `detector_version` hoặc `policy_hash`; quét code thực thi có `0` hằng số `v1InternalJumpCuts=4`. |
| **QA-14** | `OFFLINE_VERIFIED` | **PASS** | 9,174.89 | Tính tất định: chạy `technical.py` 2 lần trên cùng clip tổng hợp cho ra bộ chỉ số và verdict giống hệt nhau. |
| **QA-15** | `OFFLINE_VERIFIED` + `MANUAL_NOT_RUN` | **PASS** | 2.17 | Cổng duyệt master pilot bắt buộc có phê duyệt con người đã xác thực (`REVIEW`, `exit 3` khi thiếu). *(Xem/duyệt thực tế bởi Chủ tịch Tony: `MANUAL_NOT_RUN`)* |
| **QA-16** | `OFFLINE_VERIFIED` | **PASS** *(Round 2; Round 1 FAIL `BUG-02` → CLOSED)* | 255.70 | `evaluateReleaseGate()` trả `PASS`, `exit 0`, `FRESH`, `Object.isFrozen === true`, và `res.release_manifest` vượt qua `validateV31Contract('release-manifest', ...)` với `0` lỗi sau bản vá Wave 3. |

### 4.3. Phân hệ Post-Production, Media, EDL, NLE & Portability (`PP-01` .. `PP-14`) — `tests/film-core/postprod_series_cost_ops.test.mjs`

| Case ID | Phân loại | Kết quả | Duration (ms) | Tóm tắt bằng chứng kiểm thử |
| --- | --- | :---: | ---: | --- |
| **PP-01** | `OFFLINE_VERIFIED` | **PASS** | 111.97 | Chặn file `.jpg` giả 6KB (sai magic/cắt cụt) với `FAIL` (`exit 2`) và PNG hợp lệ dưới ngưỡng `minWidth`/`minHeight` với `FAIL` (`exit 2`). |
| **PP-02** | `OFFLINE_VERIFIED` | **PASS** | 1,635.02 | Chặn file `.mp4` giả 60KB bằng `FAIL` (`exit 2`). |
| **PP-03** | `OFFLINE_VERIFIED` | **PASS** | 12.12 | Thiếu hoặc sai binary `ffprobe` trả fail-closed `BLOCKED` (`exit 4`), không bao giờ trả `PASS`. |
| **PP-04** | `OFFLINE_VERIFIED` | **PASS** | 34,456.12 | `local-post-produce-ep01-v2.mjs --dry-run` trả `REVIEW` (`exit 3`, `0` ghi sửa), và từ chối take chưa duyệt bằng `BLOCKED` (`exit 4`) thay vì phát `shotsVerified` giả. |
| **PP-05** | `OFFLINE_VERIFIED` | **PASS** | 4,528.57 | Video không có luồng âm thanh khi `dialogueRequired=true` → `FAIL` (`exit 2`); khi `audioPolicy="silent_intentional"` → `PASS` (`exit 0`). |
| **PP-06** | `OFFLINE_VERIFIED` | **PASS** | 2,550.98 | MP4 hỏng giữa luồng (header `moov` hợp lệ, byte `mdat` hỏng) bị bắt bởi giải mã toàn luồng (`full-stream decode`) → `FAIL` (`exit 2`). |
| **PP-07** | `OFFLINE_VERIFIED` | **PASS** | 255.38 | `preprod-gate.cjs --strict-v3` chặn thiếu hoặc sửa đổi chữ ký/hash phê duyệt mật mã và thông qua fixture hợp lệ. |
| **PP-08** | `OFFLINE_VERIFIED` | **PASS** | 10.70 | Trình biên dịch EDL tỉ lệ hữu tỉ (`24/1` và `24000/1001` NTSC) tính chính xác số khung nguyên & audio samples với `0` drift. |
| **PP-09** | `OFFLINE_VERIFIED` | **PASS** | 5.97 | Kiểm tra transition handles: thiếu độ dài handle fail-closed; đủ handle biên dịch đúng toán học chồng lấn. |
| **PP-10** | `OFFLINE_VERIFIED` + `MANUAL_NOT_RUN` | **PASS** | 46.65 | `nle-export.mjs` xuất XML FCP7 XMEML v4 hợp chuẩn với `<transitionitem>` thật, `frame_drift=0`, ghi nhận `unsupported_effects[]` cần bake. *(Nhập GUI Premiere Pro / DaVinci Resolve thật: `MANUAL_NOT_RUN`)* |
| **PP-11** | `OFFLINE_VERIFIED` | **PASS** | 2,629.67 | `doctor.mjs` tuân thủ thứ tự ưu tiên `CLI > ENV > projectConfig > safeDefaults`, `--dry-run` `0` thay đổi, default `bridgeUrl`, `android_adb_required=false`, `macos_support="NOT_TESTED"`. |
| **PP-12** | `OFFLINE_VERIFIED` | **PASS** | 21.22 | URI artifact bên ngoài chứa tham số signed URL (`X-Amz-Signature`) hoặc `expires_at` quá hạn bị chặn `BLOCKED` (`exit 4`). *(Xem thêm `ADV-02`)* |
| **PP-13** | `OFFLINE_VERIFIED` | **PASS** | 1,351.67 | Đổi 1 byte file media vô hiệu hóa cache/probe ngay lập tức (bắt `SHA-256 mismatch`). |
| **PP-14** | `OFFLINE_VERIFIED` | **PASS** | 5,218.60 | Render cục bộ thật bằng FFmpeg qua `render.mjs` trên clip tổng hợp tạo ra master khớp chính xác số khung và thời lượng EDL đã biên dịch. |

### 4.4. Phân hệ Series, World State & Migration (`SERIES-01` .. `SERIES-06`) — `tests/film-core/postprod_series_cost_ops.test.mjs`

| Case ID | Phân loại | Kết quả | Duration (ms) | Tóm tắt bằng chứng kiểm thử |
| --- | --- | :---: | ---: | --- |
| **SERIES-01** | `OFFLINE_VERIFIED` | **PASS** | 18,956.90 | Fixture cấu hình `EP02` (12 shot, 2 hồi, khác EP01) biên dịch EDL, xuất NLE XML và render cục bộ sạch sẽ mà không sửa 1 dòng code nào. |
| **SERIES-02** | `OFFLINE_VERIFIED` | **PASS** | 13.66 | World State cô lập 3 lớp `declared_state`, `observed_candidates`, `approved_state` (quan sát trôi lệch không bao giờ tự ghi đè canon đã duyệt). |
| **SERIES-03** | `OFFLINE_VERIFIED` | **PASS** | 14.18 | `EP02` ghim `canon_revision` từ `EP01` và giữ nguyên snapshot đã ghim ngay cả khi series canon tiến lên phiên bản mới hơn. |
| **SERIES-04** | `OFFLINE_VERIFIED` | **PASS** | 2.43 | `computeRetakeStateDiff` chỉ ra chính xác danh sách facts thay đổi, `affected_shots` và `affected_episodes` phía hạ nguồn. |
| **SERIES-05** | `OFFLINE_VERIFIED` | **PASS** | 1.20 | Optimistic locking từ chối cập nhật với revision cũ bằng lỗi `REVISION_CONFLICT`. |
| **SERIES-06** | `OFFLINE_VERIFIED` | **PASS** | 1,213.01 | `importLegacyEp01 --dry-run` nhập đúng 25 shots / 3 acts / 18 refs ở trạng thái `IMPORTED_UNVERIFIED` (`REVIEW`, `exit 3`, ghi nhận lệch thời lượng `189.25s`) và rollback sạch khi lỗi giữa chừng. |

### 4.5. Phân hệ Cost Ledger & Budget Policy (`COST-01` .. `COST-04`) — `tests/film-core/postprod_series_cost_ops.test.mjs`

| Case ID | Phân loại | Kết quả | Duration (ms) | Tóm tắt bằng chứng kiểm thử |
| --- | --- | :---: | ---: | --- |
| **COST-01** | `OFFLINE_VERIFIED` | **PASS** | 3,540.00 | Giá provider chưa rõ lưu `estimate_amount: null` (KHÔNG BAO GIỜ `0`), áp dụng trần thận trọng `unknown_exposure_estimate`, `cost_per_approved_minute: null` khi chưa có giây nào được duyệt. |
| **COST-02** | `OFFLINE_VERIFIED` | **PASS** | 3,336.89 | Retry trùng `idempotency_key` không ghi phí hai lần; retake với key/take mới ghi nhận riêng biệt đầy đủ. |
| **COST-03** | `OFFLINE_VERIFIED` | **PASS** | 3,802.08 | Tách sổ riêng cho `USD` vs `VND` và `veo_credits` vs `kling_credits` (`0` trộn lẫn tiền tệ/credit). |
| **COST-04** | `OFFLINE_VERIFIED` | **PASS** | 3,918.61 | Hóa đơn thực tế về muộn, điều chỉnh và hoàn tiền âm giữ nguyên dòng `RESERVATION` gốc bất biến và cộng đúng `actual_verified_by_currency` ròng. |

### 4.6. Phân hệ Operations, Migration, Concurrency & Profile (`OPS-01` .. `OPS-04`) — `tests/film-core/postprod_series_cost_ops.test.mjs`

| Case ID | Phân loại | Kết quả | Duration (ms) | Tóm tắt bằng chứng kiểm thử |
| --- | --- | :---: | ---: | --- |
| **OPS-01** | `OFFLINE_VERIFIED` | **PASS** | 14,677.10 | `cli.mjs migrate --dry-run` (`0` ghi sửa), `migrate` thật, tiêm lỗi `simulateMidTxErrorAt` rollback sạch, hot WAL backup và khôi phục kèm kiểm tra toàn vẹn `PRAGMA integrity_check`. |
| **OPS-02** | `OFFLINE_VERIFIED` | **PASS** | 22,198.53 | An toàn rollback khi `UNKNOWN`: không reset `UNKNOWN -> READY`, chặn `releaseReservation` trong khi còn mơ hồ, `resolveReviewRequired` bắt buộc quyết định rõ `LINK_EXISTING` hoặc `CREATE_NEW_INTENT`. |
| **OPS-03** | `OFFLINE_VERIFIED` | **PASS** | 5,556.15 | Đua đồng thời **2 tiến trình OS độc lập** tranh `$1.00` cuối cùng của hard cap → đúng **1 tiến trình thắng + 1 tiến trình nhận `BUDGET_EXCEEDED`**. |
| **OPS-04** | `OFFLINE_VERIFIED` | **PASS** | 13,557.15 | `scripts/verify.mjs --profile film` thoát `0` (`PASS`, bỏ qua `ao`/`adb`/`android_sdk`) VÀ `cli.mjs dashboard` + `cost-report` thoát `0` trên SQLite DB đã migrate. |

---

## 5. Tổng Hợp Các Hạng Mục Class C / Thủ Công (`LIVE_NOT_RUN` & `MANUAL_NOT_RUN`)

Theo quy tắc phân loại trung thực V3.1, 5 ca dưới đây đã vượt qua 100% kiểm chứng offline/local, **nhưng** phần thực địa/thủ công tương ứng vẫn ở trạng thái chưa chạy và **chưa được phép khai báo `PILOT_ACCEPTED` / `NLE_VERIFIED`**:

1. **`RT-01` (`LIVE_NOT_RUN`):** Chạy thực tế trên Chrome đa tab Google Flow thật.
2. **`RT-08` (`LIVE_NOT_RUN`):** Pre-upload thật lên DOM tải file thực tế của Google Flow.
3. **`RT-14` (`LIVE_NOT_RUN`):** Chạy live thực địa 25 shot trên 2 profile Chrome Flow thật.
4. **`PP-10` (`MANUAL_NOT_RUN`):** Import trực tiếp file FCP7 XMEML v4 vào giao diện Adobe Premiere Pro & DaVinci Resolve thật.
5. **`QA-15` (`MANUAL_NOT_RUN`):** Chủ tịch Tony tự xem/nghe bản master pilot cuối cùng và ký duyệt phê duyệt thật.

---

## 6. Xác Minh Sạch Sẽ Workspace & Quyền Sở Hữu File

- **Các file duy nhất do Agent 4 tạo/sửa (4/4 đúng phạm vi cho phép):**
  1. `E:\1studio\tests\film-core\runtime.test.mjs`
  2. `E:\1studio\tests\film-core\quality.test.mjs`
  3. `E:\1studio\tests\film-core\postprod_series_cost_ops.test.mjs`
  4. `E:\1studio\AGENT-BAO-CAO\Agent_4-QA_V31_bao-cao.md`
- **Kiểm tra không sửa mã production:** Đã xác minh qua `git status --short` — toàn bộ thay đổi trên `TOOLS/`, `PROJECTS/`, `scripts/`, `Docs/`, `tests/film-core/fixtures/shot005-count/fixture.json` đều nguyên trạng từ Agent 1/2/3 trước khi Agent 4 bắt đầu (`0` chỉnh sửa của Agent 4).
- **Kiểm tra sạch `.sqlite` / file tạm trong repo:** Quét đệ quy toàn bộ `E:\1studio` xác nhận `0` file `.sqlite`, `.sqlite-wal`, `.sqlite-shm` hay thư mục tạm do bộ test tạo ra còn sót lại trong repo (file duy nhất tồn tại là chỉ mục có sẵn `PROJECTS/ai-film-knowledge-base/registry/.kb_index.sqlite`). Lượt chạy hoàn chỉnh cuối cùng của 3 file test V3.1 cũng đã tự xóa sạch toàn bộ thư mục tạm trong `os.tmpdir()` qua `after()`.
