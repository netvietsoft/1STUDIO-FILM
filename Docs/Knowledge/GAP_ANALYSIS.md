# GAP ANALYSIS — Phân Tích Khoảng Trống 6 Năng Lực Cốt Lõi & 10 Điểm Nghẽn P0

> **Task ID:** `A01` / `Phase 0` · **Baseline xác minh:** Commit `3c82add` (nhánh `feat/sop-v3-filmos-runtime`)  
> **Đối chiếu:** `Tailieunangcap/1STUDIO_FILM_PRODUCTION_SOP_V3.txt` & `1STUDIO_FILM_KNOWLEDGE_DISTILLATION_FACTORY.txt` so với mã nguồn và hiện vật thực tế trên đĩa.  
> **Nguyên tắc:** Không nhầm đặc tả (`SPEC_ONLY`) với năng lực đã kiểm thử (`IMPLEMENTED_TESTED`); không tính điểm 9/10 trước khi vượt cổng `S0–S5` và `T01–T25`.

---

## 1. Tổng Quan Khoảng Trống Trên 6 Năng Lực Cốt Lõi (`N1 → N6`)

| Mã | Năng lực cốt lõi | Đánh giá baseline (định tính) | Mục tiêu SOP V3.0 | Hiện trạng thực chứng tại `3c82add` | Trạng thái kỹ thuật | Khoảng trống cốt lõi cần lấp |
| :-: | :--- | :-: | :-: | :--- | :---: | :--- |
| **N1** | **Quy trình sản xuất phim** | `7.5/10` | `9.5/10` | Có quy trình `G0–G8` trong Skill, `preprod-gate.cjs` & Bruno V2 25/25 cảnh. Nhưng root `AGENTS.md`/`Docs/rules.md`/`README.md` vẫn cấm phạm vi ngoài Software/Game; `preprod-gate.cjs` bị lệch công thức runtime (`7.35` vs `7.5`) và fail-open ở log hậu kỳ. | `IMPLEMENTED_NOT_TESTED` | Chốt `ADR-001` cho profile `FILM_PRODUCTION`; nâng đủ 10 Stages (`STAGE 01–10`) + 9 máy kiểm định fail-closed (`Gate A–I`) trả `PASS/FAIL/REVIEW/BLOCKED` gắn `manifest_hash`. |
| **N2** | **Khả năng tích hợp công cụ** | `7.0/10` | `9.5/10` | `flow-bridge.js` (`v1.7.0`) đã hỗ trợ `referenceImages` (HTTP `/push`), `batchesByProject`, `preupload_assets`, circuit breaker. Tuy nhiên chỉ có **1** transport (Chrome extension Google Flow), MCP tool `send_scenes_to_flow` thiếu `referenceImages`/`projectId`, không có `IProviderAdapter` trung lập, không có `applied_ref_ids` receipt hay `reconcile()`. | `IMPLEMENTED_NOT_TESTED` | Xây `ReferenceResolver + PromptCompiler + ProviderAdapter` (`MockAdapter` + hardened `FlowBridgeAdapter` + 1 adapter hợp pháp thứ 2), `CapabilityProfile` versioned, `MoneyGate` ở executor cuối, và đóng lỗ hổng `ACAO: *` / SSRF trên `:8765`. |
| **N3** | **Khóa đồng nhất nhân vật thực tế** | `4.5/10` | `9.0/10` | Bruno V2 chứng minh đính kèm ảnh Ingredients giảm mạnh lỗi ngoại hình trên 1 tập (0% khăn cổ sai trên Pips, 100% đúng tay cầm đũa theo kiểm toán 24fps). **Nhưng vẫn là ghép thủ công JSON từng tập:** không có Character/Location/Prop Registry chuẩn ID bất biến, không có World State Engine (`expected` vs `observed`), không kiểm decode/hash/approval ảnh, chỉ có `6/25` keyframes. | `SPEC_ONLY` *(cho Engine)* / `IMPLEMENTED_NOT_TESTED` *(cho thủ công)* | Xây `asset_registry` + `world_state` (`STORY ≠ EDIT ≠ GEN ORDER`), kiểm semantic 6-pack + coverage theo entity/shot, 4-stress-test, tự đánh `STALE` khi đổi reference, và chuẩn hóa quay về canonical anchor chống drift tích lũy. |
| **N4** | **Tự động kiểm định chất lượng phim (QC)** | `4.0/10` | `9.0/10` | Có script Python pháp y 24fps cục bộ cho Bruno (`compare_v2_vs_v1.py`, `analyze_24fps_forensic.py`) và 7 mã `FC_*` trên giấy. **Nhưng `corpus.jsonl` chỉ có `68` generation và `0` human verdict**; rubric cũ còn giữ `"Unsure = PASS"`; `probeVideoFile` trả `ok: true` khi `ffprobe` hỏng; chưa có kiểm tra nhạc nền thật bằng audio classifier/stem. | `SPEC_ONLY` | Xây QC 5 tầng (`Q1–Q5`), mở rộng 19 mã `FC_*` + rubric 100 điểm, thay `"Unsure = PASS"` bằng `REVIEW`, thu ≥ 50 mẫu verdict người duyệt (30 calibration / 20 blind holdout chống leakage), và chạy xanh bộ `T01–T25`. |
| **N5** | **Sản xuất series dài tập** | `3.5/10` | `9.0/10` | Mới dừng ở 1 tập pilot (`EP01`). Chưa có cấu trúc 11 cấp (`Org → ... → Asset`), Series Bible 10 mục, Canon Register, Open Threads Tracker, Recap/Spoiler Ledger, immutable episode release snapshot, hay cơ chế kế thừa `end_state(EP N-1) → start_state(EP N)`. | `SPEC_ONLY` | Xây `series_memory` trên SQLite WAL + snapshot bất biến cho tập đã phát hành (`T22`), triển khai lộ trình Scale Gates `S0 → S1 → S2 → S3 → S4 (3 tập liên tục) → S5 (10 tập)`. |
| **N6** | **Sẵn sàng thương mại** | `4.0/10` | `9.0/10` | `Cost_per_approved_minute` hiện là **`UNKNOWN`** (không có `CostEvent` ledger); chưa có `rights-registry.jsonl` tách 7 lớp bản quyền; chưa có `ReleaseManifest` gắn hash + duyệt blind 1×; repo công khai còn lộ ADB pairing (`README.md:13`, `.ai/project.yaml:63-65`, `.bat`) và 49 đường dẫn URI file-scheme ổ đĩa Windows. | `SPEC_ONLY` | Xây Money Gate + Economics Ledger (tính cả điện/phần cứng/failed takes), 7-layer Rights Gate (`UNKNOWN` = BLOCKED), Delivery Package + Human Release Sign-off, khắc phục bảo mật có kiểm soát, revalidate 59 repo & 35+ HF weights. |

---

## 2. Phân Tích Nguyên Nhân Gốc (`Root-Cause Breakdown`) Cho `P0-01 → P0-10`

### `P0-01` — Lệch Phạm Vi Điều Phối Tại Root Workspace
- **Hiện trạng (`IMPLEMENTED_TESTED` cho phần mềm, `SPEC_ONLY` cho phim):** `AGENTS.md:11`, `Docs/rules.md:8`, `README.md:5`, `PROJECT_MEMORY.md:6`, `.ai/project.yaml:9` đều khóa *"phạm vi duy nhất: Phần mềm & Tái dựng Game/App"*. Trong khi đó kho tri thức phim, `TOOLS/ExtentionVideo`, `TOOLS/FilmOS`, và 2 pilot Bruno đã nằm trong chính repo này.
- **Nguyên nhân gốc:** Kho `E:\1studio` thừa kế hiến pháp xưởng phần mềm `1Company V2.2.0` (`scripts/verify.mjs` cấm nhánh video reup/social farm cũ) nhưng chưa tạo profile `FILM_PRODUCTION` chính thức cho sản xuất phim IP nguyên bản.
- **Rủi ro:** Xung đột hiến pháp mỗi khi Agent vận hành dự án phim; nguy cơ phá vỡ kiểm tra `scripts/verify.mjs` của xưởng phần mềm nếu sửa bừa.
- **Giải pháp & Kiểm chứng:** Lập [ADR-001](../Decisions/ADR-001-film-production-profile.md) trình Chủ tịch Tony duyệt song hành 2 profile; không sửa file luật gốc trước khi có chữ ký duyệt.

### `P0-02` — Trùng Lặp & Trôi Dạt Tri Thức Giữa Canonical KB Và Skill Mirrors
- **Hiện trạng (`IMPLEMENTED_NOT_TESTED` — ĐÃ XẢY RA DRIFT THẬT):** Khảo sát SHA-256 tại `3c82add` chứng minh `.agents/` và `.claude/` khớp nhau nhưng **lệch nặng so với `PROJECTS/ai-film-knowledge-base/`**:
  - `01_BO_TRI_THUC_CHUNG_LAM_PHIM_AI.md`: lệch `2.200 B` (thiếu phần Forensic 24fps).
  - `09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md`: lệch `13.396 B` (mirror dừng ở `AF-ERR-87`, thiếu **14 luật cứng `AF-ERR-88..101`**!).
  - `10_CHUNG_CAT_SOP_V3_FLOWKIT_VA_2_KENH_YOUTUBE.md`: không có trong mirrors.
  - Có **49** liên kết URI file-scheme ổ đĩa Windows viết cứng trong `PROJECTS/ai-film-knowledge-base/*.md`.
- **Nguyên nhân gốc:** Copy thủ công vào 3 nơi; `scripts/verify.mjs:195-217` chỉ so `SKILL.md` giữa `.agents` và `.claude`, hoàn toàn bỏ qua `references/` và bỏ qua canonical KB.
- **Giải pháp & Kiểm chứng:** Chốt KB là nguồn sự thật duy nhất (ADR-001 mục e), viết script `sync-kb-mirrors.mjs` sinh mirror + manifest SHA-256, thêm check CI bắt drift tức thì, đổi 49 link sang relative path.

### `P0-03` — Gate Tiền Kỳ (`preprod-gate.cjs`) Chỉ Kiểm Tồn Tại File, Thiếu Semantic & Approval Hash
- **Hiện trạng (`IMPLEMENTED_TESTED` ở mức cấu trúc file):** `TOOLS/preprod-gate.cjs:38-58, 138-256` chỉ kiểm thư mục có `>= 1` ảnh dung lượng `>= 5000 B` và `cfg.lockStatus === 'LOCKED'`.
- **Nguyên nhân gốc (4 lỗ hổng định lượng):**
  1. Không giải mã ảnh thật (1 file rác `5 KB` đổi đuôi `.png` vẫn qua — vi phạm `T02`).
  2. Không kiểm coverage theo từng shot/entity (`bruno-ep01-full-3min` chỉ có `6` keyframes cho `25` shot và `1` ảnh cho `5` props nhưng `preprod-check` vẫn PASS — vi phạm `T03`).
  3. Cờ `lockStatus: "LOCKED"` và chuỗi `approvedBy` có thể sửa tay trực tiếp trong JSON mà không có `Approval` record gắn `manifest_sha256` (vi phạm `T04`).
  4. **Lệch công thức runtime ngay trong cùng 1 file:** `initPreprodWorkspace` (`L64`) tính `Math.ceil(targetDurationSec / 7.35)` (`180s → 25`), nhưng `verifyPreprodGate` (`L227`) kiểm `Math.ceil(targetDur / 7.5)` (`180s → 24`).
- **Giải pháp & Kiểm chứng:** Nâng cấp thành **Gate C Semantic Preprod** trong `A04`, bắt buộc vượt `T01, T02, T03, T04, T17, T24`.

### `P0-04` — Chưa Có Reference Compiler, Provider Adapter Trung Lập & Bằng Chứng `references_applied`
- **Hiện trạng (`IMPLEMENTED_NOT_TESTED` cục bộ ở HTTP Flow, `SPEC_ONLY` ở tầng kiến trúc):** Dù `0054da0` đã bổ sung `referenceImages` vào `flow-bridge.js:139-154` (HTTP `/push`), **5 lỗ hổng P0 vẫn còn nguyên**:
  1. MCP tool `send_scenes_to_flow` (`flow-bridge.js:426-485`) **không truyền `referenceImages` và `projectId`**.
  2. `scenes_ep01_v2_25shots.json` dùng đường dẫn Windows tuyệt đối (`E:\1studio\...`) thay vì canonical `asset_id + version + sha256`.
  3. Không có `CapabilityProfile` kiểm tra giới hạn số ảnh ref/vai trò của model → rủi ro bỏ ref âm thầm hoặc fallback về T2V (`T05`).
  4. Không có bằng chứng máy đọc `expected_ref_ids` vs `applied_ref_ids` (receipt) trong `corpus.jsonl` hay `RenderJob` (`0/68` dòng corpus có ref — `T06`).
  5. Không có `MockDeterministicAdapter` để kiểm thử offline trước khi tốn credit.
- **Giải pháp & Kiểm chứng:** Triển khai `compiler/` + `adapters/` trong `A05` & nâng `FlowBridgeAdapter` trong `A07`, kiểm thử `T05, T06`.

### `P0-05` — Thiếu Film World State / Continuity Engine & Shot/Take Registry
- **Hiện trạng (`SPEC_ONLY`):** `TOOLS/FilmOS/runtime/world_state/` chưa tồn tại. `shot-manifest.schema.json` mới ở bản `1.1.0-draft`, chưa gắn với `WorldStateSnapshot` hay `Take` registry.
- **Nguyên nhân gốc:** Pipeline hiện dùng file JSON phẳng (`scenes_*.json`) với tên alias `SHOT_001..025`, trộn lẫn thứ tự truyện/dựng/render, không lưu `state_in_hash` / `expected_state_out_hash` / `observed_state_out_hash`, và không tự đánh dấu `STALE` các shot phụ thuộc khi sửa nhân vật hoặc bối cảnh.
- **Giải pháp & Kiểm chứng:** Xây `asset_registry/` + `world_state/` (`A02`, `A03`), xác minh bằng `T16` (lệch đạo cụ/trạng thái giữa 2 shot) và `T17` (đổi reference → invalidate downstream).

### `P0-06` — Lỗ Hổng Fail-Open Nghiêm Trọng Tại Gate Hậu Kỳ (`verifyPostprodReadyGate`)
- **Hiện trạng (`IMPLEMENTED_TESTED` cho bắt file thiếu, nhưng FAIL-OPEN ở 3 điểm chí mạng):**
  1. **Không đọc được `flow_queue_log.json` thực tế (`TOOLS/preprod-gate.cjs:407`):** Code chỉ kiểm `Array.isArray(lj)`, `lj.items`, `lj.queue.items`, nhưng cả Bruno V1 (`489` dòng) và V2 (`383` dòng) đều ghi cấu trúc `{ updatedAt, batches: [{ queue: { items } }] }`. Kết quả chạy thực tế trên `bruno-ep01-full-3min`: `logSourcesChecked: []` mà vẫn trả `ok: true`!
  2. **Chọn take theo kích thước file lớn nhất (`TOOLS/preprod-gate.cjs:367`):** `if (!prev || sz > prev.size)` — nếu take lỗi (`REJECTED`) nặng byte hơn take `APPROVED`, hệ thống tự chọn nhầm take hỏng vào master (vi phạm `T13`).
  3. **`ffprobe` Fail-Open (`TOOLS/preprod-gate.cjs:308`):** Nếu mọi candidate `ffprobe` lỗi hoặc thiếu binary, hàm trả `{ ok: true, skippedProbe: true }` thay vì `BLOCKED`!
  4. **Không khóa `output_sha256` & lọc file ngoài timeline:** Chưa đối chiếu hash file thực với `selected_take_id` và `timeline_manifest.json` (`T14, T25`).
- **Giải pháp & Kiểm chứng:** Xây `TakeRegistry` + nâng cấp Gate G/H fail-closed trong `A08`, kiểm thử `T11, T12, T13, T14, T24, T25`.

### `P0-07` — Thiếu Money Gate Tại Executor Cuối, Idempotency & Chống Submit Trùng
- **Hiện trạng (`SPEC_ONLY`):** `TOOLS/flow-ctl.mjs`, `TOOLS/run-dual-turbo.mjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js` hoàn toàn **không có kiểm soát ngân sách, cost estimation, reservation, hay approval hash**.
- **Nguyên nhân gốc:**
  - `run-dual-turbo.mjs:112` mặc định gắn `--autostart` đẩy thẳng sang Chrome mà không qua cổng duyệt tiền.
  - `--allow-draft-t2v` chỉ kiểm có flag `--reason` (chuỗi tùy ý), không kiểm quyền người gọi, không gắn tag cách ly draft khỏi master (`T10`).
  - Xung đột chưa hòa giải giữa `AF-ERR-87` (bắt buộc bù mọi shot thiếu) với `FilmOS Money Gate` (cấm auto-retry trả phí).
  - Thiếu `idempotency_key` bền trên đĩa + trạng thái `SUBMIT_UNKNOWN` + quy trình `reconcile()` khi mất mạng/crash (`T07, T08`).
- **Giải pháp & Kiểm chứng:** Hòa giải trong `ADR-001` mục c; xây `money_gate/` + `job_registry/` trong `A06`, áp dụng tại mọi entrypoint (CLI, MCP, HTTP, queue), kiểm thử `T07, T08, T09, T10, T21`.

### `P0-08` — Thiếu Corpus Có Nhãn Verdict Người Duyệt & Kiểm Thử Hiệu Chuẩn QC
- **Hiện trạng (`IMPLEMENTED_NOT_TESTED` cho log gen, `SPEC_ONLY` cho QC calibration):** `corpus.jsonl` trên đĩa có `68` sự kiện `generation` nhưng **`0` sự kiện `verdict`**, `0` trường `take_id` / `output_sha256` / `applied_ref_ids`.
- **Nguyên nhân gốc:** Extension chỉ ghi sự kiện gửi prompt; chưa có luồng ghi nhận `HUMAN_VERIFIED` verdict gắn trực tiếp với `(project_id, shot_id, take_id, output_sha256)`; rubric FilmOS cũ (`qc-failure-classes.md:15`) còn quy định `"Unsure = PASS"` tạo rủi ro lọt lỗi ra phát hành.
- **Giải pháp & Kiểm chứng:** Bãi bỏ `"Unsure = PASS"` → `REVIEW` (`ADR-001` mục d); nâng schema corpus v2, xây `qc/` & `learning/` (`A09`), kiểm thử `T15, T18, T23`.

### `P0-09` — Lỗ Hổng Bảo Mật Công Khai, Localhost Bridge & Quản Trị Bản Quyền 7 Lớp
- **Hiện trạng (`UNKNOWN` về pháp lý upstream, lỗ hổng bảo mật đã xác nhận):**
  - Lộ thông tin kết nối/pairing ADB Samsung A50 tại `README.md:13`, `.ai/project.yaml:63-65`, `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat` (đã redact).
  - `flow-bridge.js:190` bật `Access-Control-Allow-Origin: *` kết hợp `/read-file` và `/download-url` (SSRF + cross-origin trigger từ bất kỳ tab trình duyệt nào).
  - 6 file cookie/storageState nằm trong `RESOURES/` (tuy đã gitignore nhưng cần chính sách bảo vệ tuyệt đối không lọt vào prompt/RAG/log).
  - Chưa có `rights-registry.jsonl` tách 7 lớp bản quyền và cơ chế chặn cứng `UNKNOWN` ở Gate A/E/I (`T19, T20`).
- **Giải pháp & Kiểm chứng:** Chi tiết tại [SECURITY_AND_RIGHTS_AUDIT.md](SECURITY_AND_RIGHTS_AUDIT.md); xử lý từng bước có phê duyệt qua `ADR-001` mục f và `A02/A07/B05`.

### `P0-10` — Chưa Có Bộ Kiểm Thử Offline `T01–T25` & Regression Pilot Trước Khi Xin Ngân Sách Render
- **Hiện trạng (`SPEC_ONLY`):** Toàn bộ `25` ca kiểm thử offline `T01–T25` và cổng `S0` chưa có test runner tự động nào trong `TOOLS/FilmOS/tests/`.
- **Nguyên nhân gốc:** Các đợt trước chạy kiểm tra ad-hoc theo từng script rời trên pilot thật thay vì khóa bộ regression tự động với `MockDeterministicAdapter`.
- **Giải pháp & Kiểm chứng:** Toàn bộ `A02–A09` phải viết test song hành; `A10` chạy trọn gói `S0` (`T01–T25` 100% PASS, `$0` chi phí) và trình báo cáo phản biện độc lập trước khi xin phê duyệt ngân sách cho `S1`.

---

## 3. Ma Trận Chéo Các Phát Hiện Mới Tại `3c82add` (Chưa Có Trong Khảo Sát `f3ec90d`)

| # | Phát hiện mới tại `3c82add` | Vị trí chính xác | Mức độ | Task xử lý |
| :-: | :--- | :--- | :---: | :---: |
| 1 | `verifyPostprodReadyGate` bỏ qua `flow_queue_log.json` dạng `batches[].queue.items` | `TOOLS/preprod-gate.cjs:407` | **P0 Critical** | `A08` |
| 2 | `probeVideoFile` trả `ok: true` khi `ffprobe` lỗi/thiếu | `TOOLS/preprod-gate.cjs:308` | **P0 Critical** | `A08` |
| 3 | Drift thật giữa KB `01`, `09` (`-14 AF-ERR`), `10` và Skill mirrors | `PROJECTS/ai-film-knowledge-base/` vs `.agents/` & `.claude/` | **P0 High** | `A02` |
| 4 | Lộ thông tin ADB không chỉ ở `README.md:13` mà cả `.ai/project.yaml:63-65` & `.bat` | `.ai/project.yaml`, `NHIEM-VU-LAM-LAI/` | **P0 High** | `A01/ADR-001` |
| 5 | `flow-bridge.js` mở `ACAO: *` cùng `/read-file` & `/download-url` không allowlist | `TOOLS/ExtentionVideo/bridge/flow-bridge.js:190-273` | **P0 Critical** | `A07` |
| 6 | MCP `send_scenes_to_flow` thiếu `referenceImages` & `projectId` dù HTTP `/push` đã có | `TOOLS/ExtentionVideo/bridge/flow-bridge.js:426-485` | **P0 High** | `A07` |
| 7 | `corpus.jsonl` tồn tại local (`68` dòng) nhưng `0` verdict và `0` reference receipt | `TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl` | **P0 High** | `A09` |
| 8 | `run-dual-turbo.mjs` hardcode đường dẫn Windows & mặc định `--autostart` không qua Money Gate | `TOOLS/run-dual-turbo.mjs:22-24, 112` | **P0 High** | `A06/A07` |
| 9 | Báo cáo `FORENSIC_V2_VS_V1_COMPARISON.md` ghi size `212.77 MB` chưa cập nhật sau bản QSV (`164.14 MB`) | `PROJECTS/bruno-ep01-full-3min/v2_master/forensic_24fps/` | **P2 Low** | `A10` |

---

## 4. Liên Kết Điều Hướng
- Kiểm kê gốc: [INVENTORY.md](INVENTORY.md)
- Kế hoạch triển khai & Backlog: [MASTER_PLAN_V3.md](MASTER_PLAN_V3.md)
- Kiểm toán bảo mật & bản quyền: [SECURITY_AND_RIGHTS_AUDIT.md](SECURITY_AND_RIGHTS_AUDIT.md)
- Đề xuất ADR-001: [../Decisions/ADR-001-film-production-profile.md](../Decisions/ADR-001-film-production-profile.md)
