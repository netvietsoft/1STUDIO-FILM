# BIÊN BẢN KÝ DUYỆT AGENT 1 — KIẾN TRÚC & KIỂM TOÁN QUẢN TRỊ (`Task A01 / Distillation Phase 0`)

- **Người thực hiện:** Agent 1 (`Architect & Governance Auditor` · Station 1 / `architect-researcher`)
- **Task ID:** `A01` (`1STUDIO_FILM_PRODUCTION_SOP_V3.txt` §12) & `Phase 0` (`1STUDIO_FILM_KNOWLEDGE_DISTILLATION_FACTORY.txt` §16)
- **Nhánh làm việc:** `feat/sop-v3-filmos-runtime` · **Commit nền xác minh:** `3c82add`
- **Ngày lập báo cáo:** `2026-12-05`
- **Chi phí thực tế đã phát sinh:** **`$0` / `0 credits`** (100% kiểm toán read-only & lập tài liệu kiến trúc — không gọi provider trả phí, không sửa file luật gốc)
- **Trạng thái hoàn thành:** **`DONE (A01) — CHỜ AGENT 13 THẨM ĐỊNH ĐỘC LẬP & CHỦ TỊCH TONY PHÊ DUYỆT ADR-001`**

---

## 1. Danh Mục 8 Hiện Vật Đã Tạo & Checksum SHA-256 Đã Xác Minh

> **Xác minh kỷ luật ghi file:** `0` sửa đổi vào `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, hay `TOOLS/FilmOS/runtime/`; `0` secret/IP/pairing code chưa redact; `0` đường dẫn URI file-scheme cứng; `0` liên kết tương đối bị hỏng.

| # | Đường dẫn hiện vật (Relative Link) | Bytes | Dòng | SHA-256 (Đã xác minh trực tiếp trên đĩa) | Vai trò |
| :-: | :--- | ---: | ---: | :--- | :--- |
| **1** | [Docs/Knowledge/INVENTORY.md](../Docs/Knowledge/INVENTORY.md) | `28.070` | `106` | `633f1f7c72be9498433dd9d6f134efad0e9b7eaed7f9d534d8f7cfc08a16f5f2` | Kiểm kê hiện trạng thực tế toàn repo tại `3c82add`, SHA-256 KB/Mirrors, thống kê `corpus.jsonl`, daemon & 2 pilot |
| **2** | [Docs/Knowledge/GAP_ANALYSIS.md](../Docs/Knowledge/GAP_ANALYSIS.md) | `18.351` | `98` | `dc9710b2a4c65ab19715d1507eda06845df44bf010b90f305dab796f6055c053` | Phân tích khoảng trống 6 năng lực (`N1–N6`), nguyên nhân gốc `P0-01..P0-10` và 9 phát hiện mới tại `3c82add` |
| **3** | [Docs/Knowledge/MASTER_PLAN_V3.md](../Docs/Knowledge/MASTER_PLAN_V3.md) | `22.912` | `143` | `80dc095238217ff1ff9d5b9c6ca459e38a8613992ec7ba3b9887c0fc51e51efe` | Backlog `P0 (A01–A10)` / `P1 (B01–B06)` / `P2 (C01–C04)`, đồ thị phụ thuộc, ánh xạ 7↔14↔16 vai trò, `T01–T25` & `S0–S5`, ngân sách mặc định `$0` |
| **4** | [Docs/Knowledge/SECURITY_AND_RIGHTS_AUDIT.md](../Docs/Knowledge/SECURITY_AND_RIGHTS_AUDIT.md) | `14.589` | `74` | `c9f807d5519da6d2df7677eb068d5a4f8d3bd85ca8926b37c530f62d8e3c74a5` | Kiểm toán bảo mật đã redact (`README.md:13`, `.ai/project.yaml`, `.bat`, `RESOURES/`, `flow-bridge.js` CORS/SSRF), bản quyền 7 lớp & backlog 59 repo/35+ HF |
| **5** | [Docs/Decisions/ADR-001-film-production-profile.md](../Docs/Decisions/ADR-001-film-production-profile.md) | `14.378` | `83` | `e4f45db6ac838681eb84eea2eeb0cf648b5d98a76ee2a5105d33af3ea4cb9a3e` | Đề xuất ADR-001 (6 điều khoản `a–f`) chờ Chủ tịch Tony ký duyệt |
| **6** | [Docs/Workflows/FILM_PRODUCTION_SOP.md](../Docs/Workflows/FILM_PRODUCTION_SOP.md) | `25.231` | `175` | `f2153b8328bd47aae168882c57385cc9c165b02607a31802e640615b0b4fcd46` | Quy trình vận hành chuẩn V3.0: 10 Stages, 9 Gates (`A–I`), 19 `FC_*`, Rubric 100 điểm, `L1–L7` + 2-strike, Economics & Runtime Math, `S0–S5` |
| **7** | [Docs/Architecture/FILM_RUNTIME.md](../Docs/Architecture/FILM_RUNTIME.md) | `19.239` | `142` | `354dd4d5083a724a7e56e55f166f8601663ad6495b95f442133dec03f1b8a5c8` | Kiến trúc Knowledge Plane ≠ Production Plane, 9 runtime engines, 22 data contracts, SQLite WAL + FTS5, tái sử dụng `infra/studio-daemon/` |
| **8** | `AGENT-BAO-CAO/Agent_1-ARCHITECT_SOP_V3_bao-cao.md` | *(tệp này)* | *(tệp này)* | *(tính sau khi lưu tệp)* | Biên bản ký duyệt Agent 1 & gói bàn giao sang Agents 2, 3, 13 |

---

## 2. Tóm Tắt Các Phát Hiện Baseline Đã Xác Minh Thực Tế Tại `3c82add`

1. **Tiến triển thực tế sau snapshot `f3ec90d` (4 commit `2d234f5..3c82add`):**
   - `PROJECTS/bruno-ep01-full-3min/` đã có `preprod_lock.json`, 25/25 clip V1 & V2 (V2 đính kèm ảnh Ingredients qua `Claude to Flow v1.6.17–v1.7.0`), Master V2 `189.25s` (`172.116.755 B` = `164.14 MB`, `1920×1080 24fps`, `-14.09 LUFS`, `DECODE_EXIT=0`, `h264_qsv` tăng tốc `3.02×` `322.92s` vs `976s`, Premiere `.xml` + 3 WAV stems). Trạng thái đánh giá: `IMPLEMENTED_NOT_TESTED` ở cấp SOP V3.0 vì chưa có blind human playback sign-off, chưa có `CostEvent` ledger (`Cost_per_approved_minute = UNKNOWN`), chỉ có `6/25` keyframes, và báo cáo `FORENSIC_V2_VS_V1_COMPARISON.md` vẫn giữ số dung lượng cũ `212.77 MB` trước bản QSV.
   - `PROJECTS/flow-pilot-ep01/output/post_production_report.json` xác nhận giữ nguyên bằng chứng lỗi lịch sử (`ok: true` với chỉ `7/10` shot, thiếu `SHOT_003, SHOT_004, SHOT_009`, `51.5s` vs `~80s`). Chạy thực tế `flow-ctl.mjs postprod-check --expected 10 --no-bridge-log --no-probe` đã chặn đúng (`exit=1`, `POSTPROD_MISSING_SHOTS_BLOCKED`).
2. **Ba lỗ hổng P0 Fail-Open xác minh trực tiếp trong `TOOLS/preprod-gate.cjs`:**
   - **Dòng `407`:** Không đọc được cấu trúc `{ batches: [{ queue: { items } }] }` của `flow_queue_log.json` thực tế — khi chạy `postprod-check` trên `bruno-ep01-full-3min`, lệnh trả `ok: true` với **`logSourcesChecked: []`**!
   - **Dòng `367`:** Chọn take lớn byte nhất (`sz > prev.size`) thay vì `selected_take_id` `APPROVED`.
   - **Dòng `308`:** `probeVideoFile` trả `{ ok: true, skippedProbe: true }` khi `ffprobe` lỗi/thiếu.
   - **Lệch công thức runtime:** `L64` tính `ceil(dur / 7.35) = 25`, còn `L227` kiểm `ceil(dur / 7.5) = 24`.
3. **Drift SHA-256 đã xảy ra thật giữa Canonical KB và Skill Mirrors:**
   - `.agents/skills/ai-film-director-1studio/SKILL.md` == `.claude/skills/ai-film-director-1studio/SKILL.md` (`sha256=72ecbf58ae72e1aa442c1e23e6b5976749f67c449a4116b4c0eeddeaf89f63ea`, `15.794 B`).
   - Nhưng `references/01` lệch `-2.200 B`, `references/09` lệch `-13.396 B` (dừng ở `AF-ERR-87`, thiếu **14 luật cứng `AF-ERR-88..101`**!), thiếu hoàn toàn `10_CHUNG_CAT_SOP_V3_FLOWKIT_VA_2_KENH_YOUTUBE.md`, và KB chứa `49` đường dẫn URI file-scheme ổ đĩa Windows.
4. **Thực trạng `corpus.jsonl` trên đĩa local:**
   - Tồn tại thật tại `TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl` (`68` dòng, `85.311 B`, `sha256=33f67dd274fa19bf76a05c444ef904229f0b9e7f86f5210ea33e7a53b37aca83`, gitignored tại `TOOLS/FilmOS/.gitignore:10`).
   - Toàn bộ **`68/68` dòng là `type: "generation"`** (`59 sent`, `9 error`, `0 interrupted`), **`0` dòng `type: "verdict"`**, **`0` dòng có `referenceImages` / `applied_ref_ids`**.
5. **Phát hiện bảo mật cần xử lý có kiểm soát (đã redact):**
   - Lộ kết nối/pairing ADB Samsung A50 tại 3 file theo dõi trong Git: `README.md:13`, `.ai/project.yaml:63-65`, `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat` (`192.168.x.x:[REDACTED]`, `pairing [REDACTED]`, `code [REDACTED]`).
   - `TOOLS/ExtentionVideo/bridge/flow-bridge.js:190` đặt `Access-Control-Allow-Origin: *` cùng `/read-file` & `/download-url` không domain allowlist (rủi ro CSRF/SSRF cục bộ) và MCP `send_scenes_to_flow` (`L426-485`) chưa truyền `referenceImages`/`projectId` và chưa đi qua Money Gate.
   - `RESOURES/` chứa 6 file cookie/storageState (đã gitignore, cần khóa cấm tuyệt đối khỏi RAG/KB/log).
6. **Xác nhận tài nguyên tái sử dụng:** `infra/studio-daemon/` (`watchdog-daemon.mjs` `:4789`, `journal-store.mjs`, `studio-roles.config.json` 7 vai trò) và `scripts/validate-project-memory.mjs` (`PASS: 29 ERR, 31 ACQ`) sẵn sàng tái sử dụng — không tạo daemon thứ hai.

---

## 3. Các Quyết Định Mở Cần Chủ Tịch Tony (`Human Pin`) Phê Duyệt

| # | Quyết định cần phê duyệt | Tham chiếu | Tác động nếu chưa duyệt |
| :-: | :--- | :--- | :--- |
| **1** | Phê duyệt **6 điều khoản `(a)–(f)` của `ADR-001`**: profile `FILM_PRODUCTION`, ánh xạ `G0–G8 ↔ STAGE 01–10`, hòa giải `AF-ERR-87` + Money Gate, bãi bỏ `"Unsure = PASS"` → `REVIEW`, Canonical KB + generated mirrors CI SHA-256, và lộ trình làm sạch thông tin ADB. | [ADR-001](../Docs/Decisions/ADR-001-film-production-profile.md) | Chưa được phép sửa `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `.ai/project.yaml`, `scripts/verify.mjs`. |
| **2** | Xoay vòng / thu hồi Wireless ADB Debugging trên Samsung A50 và xác nhận phương án xử lý (giữ lịch sử Git cũ hay lập RFC riêng để làm sạch lịch sử). | [SECURITY_AND_RIGHTS_AUDIT.md](../Docs/Knowledge/SECURITY_AND_RIGHTS_AUDIT.md) §1 | Giữ nguyên trạng thái cảnh báo `SEC-01` và cấm tự chạy `git push --force`. |
| **3** | Phê duyệt ngân sách thử nghiệm `S1` (chỉ trình sau khi `A02–A10` đạt **`S0 PASS 25/25` offline tests `T01–T25`**). | [MASTER_PLAN_V3.md](../Docs/Knowledge/MASTER_PLAN_V3.md) §3 & §6 | Giữ cứng ngân sách trả phí = **`$0`** cho toàn bộ pha `A02–A10`. |

---

## 4. Gói Bàn Giao Chính Thức (`Handoff Packet`) Cho Agents 2, 3 Và 13

### 4.1. Bàn giao cho Agent 2 (Backend / FilmOS Runtime & Knowledge Storage)
- **Phạm vi nhiệm vụ:** `A02`, `A03`, `A06`, `A08`, `A09` (theo [MASTER_PLAN_V3.md](../Docs/Knowledge/MASTER_PLAN_V3.md) & [FILM_RUNTIME.md](../Docs/Architecture/FILM_RUNTIME.md)).
- **Trọng tâm kỹ thuật bắt buộc:**
  1. Dựng 22 Data Contracts có version (mở rộng `shot-manifest.schema.json` & `reference-asset.schema.json` không phá tương thích) + SQLite WAL (`PRAGMA journal_mode=WAL; synchronous=FULL; foreign_keys=ON`) + chỉ mục `FTS5` lọc `APPROVED` & `rights_status != UNKNOWN/REVOKED`.
  2. Xây `asset_registry/`, `world_state/` (`STORY ≠ EDIT ≠ GEN`, `expected` vs `observed`, `STALE` invalidation), `money_gate/` (executor cuối cùng, reservation ledger, cách ly draft), `job_registry/` (`SUBMIT_UNKNOWN` reconcile, `TakeRegistry` unique constraint), `qc/` (5 tầng `Q1–Q5`, 19 `FC_*`, `UNCERTAIN -> REVIEW`), và `learning/` (corpus v2 lineage).
  3. Đóng toàn bộ 3 lỗi fail-open ở `TOOLS/preprod-gate.cjs` (`L308`, `L367`, `L407`) và khóa bộ test offline `T07–T16, T18, T21, T23, T25`.

### 4.2. Bàn giao cho Agent 3 (Tool Integration / Compiler / Flow Adapter & Mirror Sync)
- **Phạm vi nhiệm vụ:** `A04`, `A05`, `A07` + script đồng bộ Canonical KB → Mirrors (`scripts/sync-kb-mirrors.mjs`, thực thi cập nhật mirrors sau khi ADR-001 mục e được duyệt).
- **Trọng tâm kỹ thuật bắt buộc:**
  1. Nâng Gate C (`A04`): giải mã ảnh thật, kiểm SHA-256, coverage per entity/shot, xác thực `Approval` gắn `manifest_sha256`, thống nhất công thức `T_master` (xóa lệch `7.35` vs `7.5`) — vượt `T01–T04, T17, T24`.
  2. Xây `compiler/` (`ReferenceResolver`, `PromptCompiler`, `CapabilityProfile`, ánh xạ `EPxxx..SHxxx <-> SHOT_NNN`, cấm silent T2V) + `MockDeterministicAdapter` — vượt `T05, T06`.
  3. Gia cố `TOOLS/ExtentionVideo/bridge/flow-bridge.js` & `TOOLS/flow-ctl.mjs` & `TOOLS/run-dual-turbo.mjs` (`A07`): thay `ACAO: *` bằng Origin allowlist + `X-Studio-Bridge-Token`, khóa domain allowlist cho `/download-url`, mở `referenceImages`/`projectId` trên MCP `send_scenes_to_flow`, trả receipt `applied_ref_ids`, nối `MoneyGate`, bỏ toàn bộ đường dẫn cứng `E:\1studio\...`.

### 4.3. Bàn giao cho Agent 13 (Adversary Auditor / Red Team)
- **Yêu cầu thẩm định độc lập đối với `A01`:**
  1. Kiểm tra `git diff` xác nhận `0` file gốc bị sửa trái phép (`AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `Tailieunangcap/`, `TOOLS/FilmOS/runtime/`).
  2. Kiểm tra 8 hiện vật tạo ra: khớp SHA-256, `0` secret thô chưa redact, `0` đường dẫn URI file-scheme cứng, `0` broken relative links, mọi claim phân biệt rạch ròi `IMPLEMENTED_TESTED | IMPLEMENTED_NOT_TESTED | SPEC_ONLY | UNKNOWN`.
  3. Thẩm định tính nhất quán pháp lý & bảo mật của `ADR-001` trước khi trình Chủ tịch Tony ký duyệt, và tiếp nhận kiểm định cổng `S0` (`T01–T25`) ở cuối `A10`.

---

*Ký xác nhận: **Agent 1 — Architect & Governance Auditor (`1STUDIO-FILM`)** · Commit nền `3c82add` · Chi phí `$0`.*
