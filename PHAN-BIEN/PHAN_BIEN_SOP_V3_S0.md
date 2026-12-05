# PHẢN BIỆN ĐỐI KHÁNG ĐỘC LẬP — SOP V3.0 SCALE GATE S0 (`Task A10`)

- **Kiểm định viên độc lập:** Agent 6 & Agent 13 (`Independent QA Tester & Red-Team Adversary Auditor`)
- **Nhánh kiểm định:** `feat/sop-v3-filmos-runtime` (Base HEAD: `3c82add`)
- **Ngày thẩm định:** `2026-12-05`
- **Chi phí thực tế:** **`$0` / `0 credits`** (100% kiểm thử offline, tuyệt đối không gọi gen video trả phí, không đụng `Tailieunangcap/`, không đụng `main`)
- **Tách bạch vai trò (Separation of Duties):** Agent 6/13 **KHÔNG sửa bất kỳ dòng production code nào**; toàn bộ lỗi tìm thấy được khóa thành test đỏ tái lập được trong [`TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`](../TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs) để Fixer/Orchestrator xử lý tận gốc.

---

## 1. PHÁN QUYẾT ĐỐI KHÁNG TỔNG THỂ (ROUND 1 → ROUND 2)

> **FINAL VERDICT (ROUND 2 RE-AUDIT): `VERIFIED_AND_ACCEPTED (SCALE GATE S0 PASS)`**
> - **Round 1 Verdict (Baseline):** `REJECTED_FOR_REMEDIATION` (34/34 standalone PASS, 7/7 Red-Team cross-engine/fail-open probes `RT01–RT07` FAIL).
> - **Round 2 Re-Audit (Verified):** **43 / 43 PASS (`EXIT=0`, `7.32s`)** với **SHA-256 tệp test bất biến `100%`** (`2f6bb3cc294081e77f65e514b47afe4b5b2dd075c5d9820ff7168da49612c3a1`, `0` byte bị sửa trong bộ test!), **8 / 8 lệnh CLI/Validator `EXIT=0`**, **0 hardcoded paths**, và **kiểm chứng trực tiếp từng dòng code đã vá**.
> - **Phạm vi phê duyệt:** Cấp dấu **`SCALE GATE S0 PASS (OFFLINE RUNTIME & GOVERNANCE)`** ($0 chi phí). Mọi bước mở rộng sang **`SCALE GATE S1` (paid pilot / live Flow bridge)** tiếp tục bị khóa cứng chờ **Chủ tịch Tony (`Human Pin`)** phê duyệt `ADR-001` và đóng các hạng mục S1 ghi rõ tại Mục 5.

| Phân khu kiểm định | Round 1 | Round 2 (Verified) | Trạng thái cuối |
| :--- | :---: | :---: | :---: |
| **Test File Integrity (`sop_v3_t01_t25.test.mjs`)** | `2f6bb3cc...12c3a1` | `2f6bb3cc...12c3a1` (**0 byte changed**) | **PASS (IMMUTABLE)** |
| **Part A — 25 bài test bắt buộc SOP V3.0 (`T01–T25`)** | 25 / 25 PASS | **25 / 25 PASS** | **PASS** |
| **Part B — Knowledge Factory & Bruno EP01 E2E (`K01–K06`)** | 6 / 6 PASS | **6 / 6 PASS** | **PASS** |
| **Part C — Hardening & Real Pilot Disk Audits (`H01–H03`)** | 3 / 3 PASS | **3 / 3 PASS** | **PASS** |
| **Part D — Red-Team Cross-Engine & Fail-Open Probes (`RT01–RT07`)** | 0 / 7 PASS (9 fail) | **7 / 7 PASS (`RT01–RT07` + `RT03a/b`)** | **PASS (FIXED)** |
| **CLI `filmos-ctl.mjs` (`status`, `validate-contracts`, `audit-pilots`, `daemon-reconcile`)** | 3 / 4 EXIT=0 (`audit-pilots` FAIL) | **4 / 4 EXIT=0 (`ok: true`)** | **PASS** |
| **Knowledge / Skill Sync / Project Memory / SQLite WAL + Live SSRF** | 3 / 3 EXIT=0 | **5 / 5 EXIT=0 (`SSRF_HOST_BLOCKED` verified)** | **PASS** |
| **Hardcoded Path Scan (`E:\1studio`, `E:\ProgramFile`, `file:///`, `D:\VAN-HANH`)** | 2 matches (`preprod-gate.cjs`) + 1 comment | **0 matches across all scanned production files** | **PASS** |

---

## 2. DANH MỤC PHÁT HIỆN ĐỐI KHÁNG (CRITICAL / MAJOR / MEDIUM)

### 2.1. Các lỗi `CRITICAL` (Bắt buộc sửa ngay — chặn ký S0)

#### `CRIT-01` [FAIL-OPEN QC BYPASS] `GATE_F_TAKE_APPROVED` trả `PASS` cho kết quả `REVIEW` và `FAIL (FC_UNWANTED_BGM)` từ `QCEngine`!
- **Vị trí code:**
  - [`TOOLS/FilmOS/runtime/qc/index.mjs`](../TOOLS/FilmOS/runtime/qc/index.mjs) (`L429–L455`): `QCEngine.evaluate()` xuất trường `verdict` và `verification_tier`, **KHÔNG xuất `decision` và `verdict_source`**.
  - [`TOOLS/FilmOS/runtime/gates/index.mjs`](../TOOLS/FilmOS/runtime/gates/index.mjs) (`L283–L304`): `GATE_F_TAKE_APPROVED` chỉ kiểm `qcResult.decision` và `findings.some(f => f.severity === 'critical')`.
  - [`TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json`](../TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json) (`L690–L749`): Schema `QCResult` bắt buộc `decision`, `verdict_source`, `created_at`.
- **Kịch bản khai thác / Fail-Open đã tái lập (`RT03a` & `RT03b`):**
  1. `QCEngine.evaluate({ uncertain: true })` trả `verdict: 'REVIEW'`, `findings: []`, `decision: undefined`. Khi truyền vào `evaluateGate('GATE_F_TAKE_APPROVED', { take: { state: 'APPROVED', ... }, qcResult })`, cổng F **FAIL-OPEN và trả `verdict: 'PASS'`**! (Vi phạm trực tiếp luật cấm `"Unsure = PASS"` / T18!)
  2. `QCEngine.evaluate({ audioAnalysis: { bgm_detected: true, bgm_confidence: 0.95 }, compiledPrompt: '... no background music' })` trả `verdict: 'FAIL'` với lỗi `FC_UNWANTED_BGM` (`severity: 'major'`, `hardFail: true`). Vì `GATE_F` chỉ kiểm `decision === 'FAIL'` hoặc `severity === 'critical'` (bỏ qua `hardFail === true` và `verdict === 'FAIL'`), cổng F **FAIL-OPEN và trả `verdict: 'PASS'`**!
- **Test đỏ khóa lỗi:** `RT03` (`RT03a` & `RT03b`) trong `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`.
- **Khuyến nghị sửa tận gốc:**
  1. Trong `qc/index.mjs`: xuất đồng thời `decision: verdict`, `verdict_source: tier`, `created_at: reviewedAt` (khớp 100% `QCResult` schema) bên cạnh `verdict` để giữ tương thích ngược.
  2. Trong `gates/index.mjs` (`GATE_F_TAKE_APPROVED`): fail-closed nếu `const qcVerdict = qcResult.decision || qcResult.verdict;` không thuộc `['PASS']`, đồng thời chặn mọi finding có `f.hardFail === true || f.hard_fail === true || f.severity === 'critical'`, và đọc `qcResult.verdict_source || qcResult.verification_tier`.

#### `CRIT-02` [CROSS-ENGINE BREAK] `resolveShotReferences` hỏng hoàn toàn (`ASSET_NOT_FOUND`) khi nhận trực tiếp instance `AssetRegistry` của Agent 2
- **Vị trí code:**
  - [`TOOLS/FilmOS/runtime/asset_registry/index.mjs`](../TOOLS/FilmOS/runtime/asset_registry/index.mjs) (`L309, L325, L401`): `AssetRegistry` cung cấp `.getAsset(id, ver)`, `.resolveApprovedAsset(id, ver)`, `.getApprovedAsset(id, ver)` (không có `.resolve()` hay `.get()`).
  - [`TOOLS/FilmOS/runtime/compiler/reference-resolver.mjs`](../TOOLS/FilmOS/runtime/compiler/reference-resolver.mjs) (`L26–L35`): `lookupAsset()` chỉ kiểm `assetRegistry.resolve` và `assetRegistry.get`, rơi xuống `assetRegistry[assetId]` → `undefined`!
- **Tác động:** Mọi pipeline truyền trực tiếp `new AssetRegistry()` sang `resolveShotReferences()` đều thất bại 100% với `ASSET_NOT_FOUND`. Ngay cả khi lách bằng `assetRegistry.assets` (`Map`), khi không truyền `version`, vòng lặp `Map.values()` có thể trả nhầm bản `v1 draft` thay vì `v2 approved`.
- **Test đỏ khóa lỗi:** `RT02` trong `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`.
- **Khuyến nghị sửa tận gốc:** Trong `reference-resolver.mjs` (`lookupAsset`), hỗ trợ trực tiếp `assetRegistry.getApprovedAsset?.(assetId, version)` / `assetRegistry.getAsset?.(assetId, version)` (và bổ sung ưu tiên bản `approved` mới nhất khi tra `Map` mà `version == null`).

#### `CRIT-03` [BROKEN PRODUCTION CLI] `node TOOLS/FilmOS/runtime/filmos-ctl.mjs audit-pilots` luôn trả `ok: false` và thoát `EXIT=1`
- **Vị trí code:**
  - [`TOOLS/FilmOS/runtime/filmos-ctl.mjs`](../TOOLS/FilmOS/runtime/filmos-ctl.mjs) (`L141`): `ok: pilotEp01.v3_gate?.verdict === 'BLOCKED'`
  - [`TOOLS/FilmOS/runtime/postprod/audit-pilots.mjs`](../TOOLS/FilmOS/runtime/postprod/audit-pilots.mjs) (`L144–L149`): Trả về `v3_gate_verdict`, `v3_gate_blocked_as_expected`, và `v3_gate_result` — **không có khóa `v3_gate`**.
- **Tái lập trực tiếp:** `node TOOLS/FilmOS/runtime/filmos-ctl.mjs audit-pilots` → `"ok": false`, `EXIT=1`.
- **Test đỏ khóa lỗi:** `RT01` trong `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`.
- **Khuyến nghị sửa tận gốc:** Đổi `filmos-ctl.mjs:141` thành `ok: (pilotEp01.v3_gate_verdict || pilotEp01.v3_gate_result?.verdict) === 'BLOCKED'`.

---

### 2.2. Các lỗi `MAJOR` (Hợp đồng chéo, Watchdog sai số & Lỗ hổng bảo mật chưa đóng)

| ID | Mức độ | Vị trí (`File:Line`) | Mô tả lỗi & Tác động thực tế | Tái lập / Test ID |
| :--- | :---: | :--- | :--- | :---: |
| **`MAJ-01`** | **MAJOR** | `TOOLS/FilmOS/runtime/money_gate/index.mjs:170,298` vs `contracts-v3.schema.json:794` | `MoneyGate.authorizeAndReserve()` đòi `approval.approver` thay vì trường chuẩn `approval.approver_id` của hợp đồng `Approval` V3 → từ chối sai (`APPROVAL_MISSING`) mọi bản ghi `Approval` đạt chuẩn JSON Schema. | **`RT04`** (FAIL) |
| **`MAJ-02`** | **MAJOR** | `TOOLS/FilmOS/runtime/filmos-ctl.mjs:194` vs `runtime/learning/corpus-joiner.mjs:190-199` | `cmdDaemonReconcile()` đọc `corpus?.summary?.interrupted_count ?? 0` (luôn là `undefined` → `0`) thay vì `corpus?.summary?.generation_status_breakdown?.interrupted ?? 0` → Watchdog báo xanh giả (`ok: true`, `0`) ngay cả khi `corpus.jsonl` có submission `interrupted`! | **`RT05`** (FAIL) |
| **`MAJ-03`** | **MAJOR** | `TOOLS/FilmOS/runtime/gates/index.mjs:397` | `GATE_I_RELEASE` dùng `const publicPayload = context.publicMetadata !== undefined ? context.publicMetadata : release;` → nếu truyền kèm `publicMetadata` sạch, cổng I **bỏ qua không quét secret/PII nằm bên trong `releaseManifest`** (lọt khóa `sk-proj-...` với `verdict: 'PASS'`!). | **`RT06`** (FAIL) |
| **`MAJ-04`** | **MAJOR** | `TOOLS/FilmOS/runtime/compiler/prompt-compiler.mjs:266-290`, `compiler/reference-resolver.mjs:129`, `adapters/capability-registry.mjs:36` vs `contracts-v3.schema.json:495-594` | **Lệch hợp đồng `RenderRequest` & `ProviderCapability`:** `compileRenderRequest` phát `input_manifest_sha256` (thiếu `manifest_hash` & `idempotency_key`) khiến `validateContract('RenderRequest', req)` và `GATE_E_RENDER_READY` thất bại; `start_end` viết thường (schema đòi `START_END`); cả 3 profile mặc định trong `CapabilityRegistry` không vượt qua `validateContract('ProviderCapability', profile)`. | **`RT07`** (FAIL) |
| **`MAJ-05`** | **MAJOR (SECURITY)** | `TOOLS/ExtentionVideo/bridge/flow-bridge.js:178-200, 243-283, 476-503` | Dù đã bỏ wildcard `ACAO: *` (đạt `H02`), `flow-bridge.js` vẫn còn 4 lỗ hổng theo `SECURITY_AND_RIGHTS_AUDIT.md`: (1) MCP `send_scenes_to_flow` (`L488`, chế độ server) **không kiểm tra `readHoldState()` circuit-breaker**, chưa hỗ trợ `referenceImages`/`projectId` và chưa đi qua `MoneyGate`; (2) `/download-url` (`L250`) nhận mọi URL `https://` chưa giới hạn domain Google/Flow (rủi ro SSRF); (3) `ALLOWED_CORS_ORIGIN_RE` (`L178`) chấp nhận mọi Chrome extension bất kỳ + mọi cổng `localhost` mà chưa có `X-Studio-Bridge-Token`; (4) `/save-media` (`L176,301`) vẫn fallback mặc định vào `PROJECTS/flow-pilot-ep01/clips` không ràng `project_id`/`take_id`. | Code audit (xác minh trực tiếp) |
| **`MAJ-06`** | **MAJOR** | `TOOLS/preprod-gate.cjs:27, 196, 297` & `TOOLS/flow-ctl.mjs:4, 247` | (1) Còn sót 2 đường dẫn cứng máy cục bộ trong `TOOLS/preprod-gate.cjs` (`L27`: `E:\ProgramFile\ffmpeg\bin\ffprobe.exe`, `L196`: `E:\1studio\TOOLS\flow-ctl.mjs`) và comment `L4` trong `TOOLS/flow-ctl.mjs`; (2) `verifyPreprodGate()` (`L297`) vẫn chỉ kiểm `lockStatus === 'LOCKED'` (chưa kiểm cryptographic `Approval` như `preprod-semantic.mjs`); (3) `flow-ctl.mjs push` chưa nối `MoneyGate`. | Static scan + code audit |
| **`MAJ-07`** | **MAJOR** | `TOOLS/film-knowledge/validate-kb.mjs:41, 148-191` & `rights-registry.jsonl` vs `contracts-v3.schema.json:51-62` | (1) `validate-kb.mjs` chỉ quét prompt-injection & hardcoded-path trên 6 file `.jsonl`, **bỏ sót** `rules/film-rules.json` và `failures/af-err-crosswalk.json`, đồng thời regex `HARDCODED_LOCAL_PATH_RE` (`L41`) không bắt đường dẫn gạch chéo xuôi (`E:/1studio`) hay `E:\ProgramFile` / `D:\VAN-HANH`; (2) Tên 7 lớp bản quyền bị lệch giữa `rights-registry.jsonl` (`code_license`, `weights_license`, …) và `contracts-v3.schema.json` / `rights-ledger.mjs` (`code`, `weights`, …). | Static audit |

---

### 2.3. Các điểm `MEDIUM` (Cần gia cố cho độ chặt Production)

1. **`MED-01` — `Take.state` enum drift (`SUBMIT_UNKNOWN` vs `UNKNOWN`):** `job_registry/index.mjs:37` dùng `'SUBMIT_UNKNOWN'` trong khi `contracts-v3.schema.json:674` và `contracts/validator.mjs:53` khai báo `'UNKNOWN'`. Cần bổ sung `'SUBMIT_UNKNOWN'` vào schema `Take` & `RenderJob` (hoặc ánh xạ chuẩn hóa).
2. **`MED-02` — `FailureRecord` field drift:** `learning/failure-ledger.mjs:78-106` dùng `class_id` & `regression_test_ids[]` trong khi `contracts-v3.schema.json:938-977` dùng `failure_class` & `regression_test_id`.
3. **`MED-03` — `JobTakeRegistry.submitWithIdempotency` rò rỉ reservation khi adapter trả lỗi dứt khoát (`FAILED`):** Tại `job_registry/index.mjs:475-488`, khi adapter từ chối ngay (`RATE_LIMITED` / `FAILED`, không phải `SUBMIT_UNKNOWN`), take chuyển sang `FAILED` nhưng reservation trên `MoneyGate` không được giải phóng tự động (gây treo `outstanding_reservations` và slot `active_concurrency`).
4. **`MED-04` — `preprod-semantic.mjs:375-392` Option B bỏ qua kiểm tra `role === 'start_frame'`:** Khác với Option A (`L344`), khi `shot.start_frame` truyền dạng `REF_...` hoặc `{ asset_id }`, hàm chỉ kiểm `getApprovedAsset(...)` mà không xác nhận `approved.role === 'start_frame'` hay `decoded_verified === true`.
5. **`MED-05` — `WorldStateEngine.checkCrossShotContinuity` bỏ qua đạo cụ biến mất hẳn:** Tại `world_state/index.mjs:506-508`, nếu prop `WAND` có mặt ở `prevOut` nhưng bị bỏ sót hoàn toàn khỏi `nextStart.props`, `if (!nextP) continue;` không cảnh báo (chỉ bắt khi `nextP` có mặt với owner/position/state khác).

---

## 3. KIỂM TOÁN BẢO MẬT, BẢN QUYỀN, VỆ SINH MÃ NGUỒN & PHẠM VI FILE

| Hạng mục kiểm toán | Kết quả xác minh trực tiếp | Trạng thái |
| :--- | :--- | :---: |
| **Bảo toàn file luật & v1 schemas** (`AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `shot-manifest.schema.json`, `reference-asset.schema.json`, `Tailieunangcap/`, `main`) | `git status --porcelain` = rỗng trên toàn bộ file bảo vệ; nhánh hiện tại = `feat/sop-v3-filmos-runtime` | **PASS** |
| **Quét secret / cookie / ADB pairing thô** trên `TOOLS/FilmOS/runtime/**`, `TOOLS/film-knowledge/**`, `Docs/Knowledge/**`, `PROJECTS/ai-film-knowledge-base/registry/**` | `0` secret, `0` cookie, `0` ADB IP:port / pairing code chưa redact | **PASS** |
| **Quét đường dẫn cứng (`E:\1studio`, `file:///e:/`, `C:\Users\`, `E:\ProgramFile`)** | `0` match trong `TOOLS/FilmOS/runtime/**`, `TOOLS/film-knowledge/**` (trừ regex định nghĩa trong `validate-kb.mjs:41`), `PROJECTS/ai-film-knowledge-base/registry/**`. **Còn sót 2 chỗ trong `TOOLS/preprod-gate.cjs:27,196` & 1 comment `TOOLS/flow-ctl.mjs:4`** (`MAJ-06`). | **PARTIAL** |
| **Quét luật lỗi thời `"Unsure = PASS"` & `skippedProbe ok: true` & `ACAO: *`** | `0` trong runtime code mới (chỉ xuất hiện trong tài liệu lịch sử/audit). **Nhưng `CRIT-01` tạo ra lỗ hổng FAIL-OPEN tương đương tại `GATE_F_TAKE_APPROVED`!** | **FAIL (`CRIT-01`)** |
| **Kiểm toán trung thực Pilot trên đĩa (`flow-pilot-ep01` & `bruno-ep01-full-3min`)** | `flow-pilot-ep01` bị chặn đúng (`BLOCKED`, thiếu `SHOT_003/004/009`, bắt quả tang báo cáo cũ `stale_false_pass_flagged: true`, cô lập 7 file `RAW_001..007.mp4`). `bruno-ep01-full-3min` decode thật 26/26 JPEG, hash 25/25 clip, trung thực báo `strict_v3_release_verdict: BLOCKED` với 6 hồ sơ V3 còn chờ (không báo PASS giả). | **PASS** |
| **Zero external npm dependencies & Python 3.13 stdlib SQLite WAL** | Xác minh 100% Node.js v20 built-ins + Python 3.13 `sqlite3` `journal_mode=wal` + FTS5; `.kb_index.sqlite` và `__pycache__/*.pyc` được `.gitignore` che sạch. | **PASS** |

---

## 4. BẢNG TÁI THẨM ĐỊNH ROUND 2 — XÁC MINH ĐÓNG TỪNG LỖI (`CRIT-01..03`, `MAJ-01..07`, `MED-01..05`)

Agent 13 đã đọc trực tiếp từng dòng code production đã vá và chạy lại toàn bộ bằng chứng thực thi (không sửa 1 byte nào của `sop_v3_t01_t25.test.mjs`):

| ID | Mức độ | Bằng chứng code & runtime xác minh trực tiếp (Round 2) | Trạng thái |
| :---: | :---: | :--- | :---: |
| **`CRIT-01`** | **CRITICAL** | `qc/index.mjs:429-467` xuất `decision`, `verdict_source`, `created_at`, default `scorer`; `gates/index.mjs:290-307` kiểm `decision \|\| verdict`, chặn mọi `hardFail`/`hard_fail`/`critical`, fail-closed khi `!== 'PASS'`. **`RT03a` & `RT03b` PASS.** | **CLOSED (VERIFIED)** |
| **`CRIT-02`** | **CRITICAL** | `compiler/reference-resolver.mjs:29-40,58-68` hỗ trợ trực tiếp `AssetRegistry.getApprovedAsset()` / `getAsset()` và ưu tiên bản `approved` mới nhất trong `Map`. **`RT02` PASS.** | **CLOSED (VERIFIED)** |
| **`CRIT-03`** | **CRITICAL** | `filmos-ctl.mjs:141` sửa thành `(pilotEp01.v3_gate_verdict \|\| pilotEp01.v3_gate_result?.verdict) === 'BLOCKED'`. **`RT01` PASS & `filmos-ctl.mjs audit-pilots` EXIT=0 (`ok: true`).** | **CLOSED (VERIFIED)** |
| **`MAJ-01`** | **MAJOR** | `money_gate/index.mjs:170,230-231` chấp nhận `approval.approver_id \|\| approval.approver` và `request.manifest_hash \|\| request.input_manifest_sha256`. **`RT04` PASS.** | **CLOSED (VERIFIED)** |
| **`MAJ-02`** | **MAJOR** | `filmos-ctl.mjs:194-197` đọc `corpus?.summary?.generation_status_breakdown?.interrupted`. **`RT05` PASS.** | **CLOSED (VERIFIED)** |
| **`MAJ-03`** | **MAJOR** | `gates/index.mjs:406-410` quét secret/PII trên cả `{ releaseManifest, publicMetadata }`. **`RT06` PASS.** | **CLOSED (VERIFIED)** |
| **`MAJ-04`** | **MAJOR** | `compiler/prompt-compiler.mjs:246,266,274-276` xuất `manifest_hash`, `idempotency_key`, uppercase `mode`; `capability-registry.mjs:196-197` đối chiếu mode không phân biệt hoa/thường. **`RT07` PASS.** | **CLOSED (VERIFIED)** |
| **`MAJ-05`** | **MAJOR (SEC)** | `flow-bridge.js:178,252-255` chặn SSRF bằng `ALLOWED_DOWNLOAD_HOST_RE` (xác minh live HTTP `400 SSRF_HOST_BLOCKED` cho `169.254.169.254`); `L493-512` kiểm `readHoldState()` và truyền `referenceImages`/`projectId` trên MCP `send_scenes_to_flow`. *(Các hạng mục live-bridge còn lại như `X-Studio-Bridge-Token`, pinned extension ID, MoneyGate HTTP/MCP & schema properties ghi nhận trung thực cho S1.)* | **CLOSED FOR S0 (S1 TRACKED)** |
| **`MAJ-06`** | **MAJOR** | `TOOLS/preprod-gate.cjs:25-30,197` và `TOOLS/flow-ctl.mjs:4` đã bỏ sạch đường dẫn cứng `E:\1studio` & `E:\ProgramFile` (scan Round 2 = **0 matches**). | **CLOSED FOR S0 (S1 TRACKED)** |
| **`MAJ-07`** | **MAJOR** | `validate-kb.mjs:41,400-410,436-446` mở rộng regex path & quét `film-rules.json` + `af-err-crosswalk.json`; `rights-registry.jsonl` đồng bộ 7 lớp chuẩn (`code`, `weights`, `training_data`, `generated_output`, `audio_music_voice`, `ui_visual_asset`, `trademark_likeness`); `validate-kb.mjs` & `kb_index.py build/search` **PASS (`EXIT=0`)**. | **CLOSED (VERIFIED)** |
| **`MED-01`** | **MEDIUM** | `SUBMIT_UNKNOWN` đã bổ sung vào `contracts-v3.schema.json:675` & `contracts/validator.mjs:54`. | **CLOSED (VERIFIED)** |
| **`MED-02`** | **MEDIUM** | `learning/failure-ledger.mjs:86,100` xuất đồng thời `failure_class` & `regression_test_id`. *(Ghi chú nhỏ S1: `resolveFailure()` `L151-167` cập nhật mảng `regression_test_ids` nhưng chưa đồng bộ lại `regression_test_id` đơn lẻ khi trước đó là `null`.)* | **CLOSED (MINOR S1 NOTE)** |
| **`MED-03`** | **MEDIUM** | `job_registry/index.mjs:480-488` tự giải phóng `MoneyGate` reservation khi adapter từ chối dứt khoát (`FAILED`). | **CLOSED (VERIFIED)** |
| **`MED-04`** | **MEDIUM** | `gates/preprod-semantic.mjs:377,405` bắt buộc `approved.role === 'start_frame'` & giải mã thật. *(Ghi chú nhỏ S1: `L378,406` kiểm `approved.decoded_verified` thay vì `approved.file?.decoded_verified`, luôn rơi xuống nhánh `decodeImageFile()` nên vẫn fail-closed 100%.)* | **CLOSED (FAIL-CLOSED VERIFIED)** |
| **`MED-05`** | **MEDIUM** | `world_state/index.mjs:504-515` phát hiện `FC_PROP_CONTINUITY` khi prop biến mất khỏi `nextStart.props` tường minh. | **CLOSED (VERIFIED)** |

---

## 5. DANH MỤC TỒN ĐỌNG TRUNG THỰC CHO SCALE GATE S1 (KHÔNG CHẶN S0 OFFLINE)

1. **Chờ Human Pin (Chủ tịch Tony):** Phê duyệt 6 điều khoản `(a)–(f)` của [`ADR-001`](../Docs/Decisions/ADR-001-film-production-profile.md) trước khi chỉnh sửa file luật gốc (`AGENTS.md`, `Docs/rules.md`, `README.md`, `.ai/project.yaml`) và trước khi mở ngân sách thử nghiệm S1.
2. **S1 Live-Bridge Security Hardening (`flow-bridge.js` & `flow-ctl.mjs`):** Bổ sung `X-Studio-Bridge-Token`, khóa `chrome-extension://<PINNED_ID>`, khai báo `referenceImages`/`projectId` trong MCP `TOOLS[0].inputSchema`, buộc `MoneyGate` + `project_id`/`take_id` trên `/push`, `/save-media` và `flow-ctl.mjs push`, nâng `preprod-gate.cjs:verifyPreprodGate` lên kiểm cryptographic `Approval`.
3. **S1 Minor Polish:** Đồng bộ `regression_test_id` trong `FailureLedger.resolveFailure()` (`failure-ledger.mjs:156`) và đổi `approved.decoded_verified` → `approved.file?.decoded_verified` tại `preprod-semantic.mjs:378,406`.

---
*Ký ban hành Round 2 Sign-Off: **Agent 13 — Independent Red-Team Adversary Auditor** · Verdict: **`VERIFIED_AND_ACCEPTED (SCALE GATE S0 PASS)`** · Branch `feat/sop-v3-filmos-runtime` · `2026-12-05`.*
