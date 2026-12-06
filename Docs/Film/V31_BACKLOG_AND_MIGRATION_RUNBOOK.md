# V3.1 Backlog (`U01–U20`), Migration & Rollback Runbook (`M0–M6`), Pilot 3 Tập & Công Thức BO Dashboard

- **Phiên bản tài liệu:** `V3.1.1-round2-remediation` · **Ngày cập nhật:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Commit nền kiểm toán:** `3c82add` → `HEAD 67e1ce7` (nhánh `feat/sop-v3-filmos-runtime`)
- **Chủ sở hữu:** Agent 1 (V3.1 Architect & Contract Owner)
- **Nguyên tắc trung thực:** Mọi hạng mục phân tách rõ `implementation_status` (`SPEC_ONLY | IMPLEMENTED | OFFLINE_VERIFIED | LIVE_VERIFIED | PILOT_ACCEPTED`). `U01–U18` đã triển khai ở Wave 2 và đang hoàn tất khắc phục Round 2 trước thẩm định lại của Agent 13 (`VERIFIED_OFFLINE_ACCEPTED`); **`U19` (Pilot 3 tập live) vẫn là `SPEC_ONLY` / `NOT_RUN`**, `macos_support: NOT_TESTED`, và `nle_import_status: XML_GENERATED_UNVERIFIED`. Không cộng gộp bài test offline thành `LIVE_VERIFIED` hay `PILOT_ACCEPTED`.

---

## 1. Bảng Theo Dõi Backlog Triển Khai `U01–U20`

### Đợt A — Chặn kết quả sai (`P0`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U01** | Chuẩn hóa profile `FILM` và khóa baseline | `P0` | Architect (Agent 1) | Không | `OPS-04` | `OFFLINE_VERIFIED` | `ADR-002`, diff `F01–F15`, `scripts/verify.mjs --profile film` (`12/12 PASS`). Cập nhật tệp luật gốc (`AGENTS.md`/`README.md`/`.ai/project.yaml`) giữ nguyên chờ Human Pin (`ADR-001`). |
| **U02** | Contracts V3.1, 8 JSON Schema & Migration SQLite `001_runtime.sql` | `P0` | Architect + Runtime | `U01` | `OPS-01` | `OFFLINE_VERIFIED` | 8 schema Draft-07 + `contracts/index.mjs` (14 core + 8 extended error codes) + `001_runtime.sql` (đủ 22 bảng & toàn bộ cột runtime/finance bản địa, `PRAGMA synchronous = FULL`, WAL/FK/backup verified). |
| **U03** | Sửa fail-open của gate và tín hiệu hoàn thành | `P0` | Media Engineer (Agent 3) | `U02` | `PP-01..07`, `QA-01..05` | `IMPLEMENTED` *(Round 2)* | `media-validator.mjs`, `local-post-produce-ep01-v2.mjs`, `release-gate.mjs`; đang chốt vá `CRIT-01`/`MAJ-02`/`MAJ-03` (`preprod-gate.cjs` mặc định & PNG zlib/CRC32) cho Agent 13 Round 2. |
| **U05** | Pin chính xác `project_id` / `provider_project_id` / `profile_id` / `tab` | `P0` | Runtime Engineer (Agent 2) | `U02` (tích hợp `U04`) | `RT-01`, `RT-13` | `IMPLEMENTED` *(Round 2)* | Đã sửa routing regex URL & queue metadata; đang chốt vá `CRIT-03`/`MAJ-04` (bỏ `default_project` fallback & mở khóa `open_project`) cho Agent 13 Round 2. |
| **U06** | Account hold chung xuyên entrypoint & điều tiết tốc độ | `P0` | Runtime Engineer (Agent 2) | `U02`, `U04` | `RT-02`, `RT-03`, `RT-13` | `IMPLEMENTED` *(Round 2)* | `account-policy.cjs` SQLite WAL + longest-hold-wins + role/audit clear; đang chốt đồng bộ enum `PENDING_RECOVERY_CHECK` & chặn hold cho `submit_job` (`CRIT-03`/`MAJ-01`). |
| **U07** | Pre-upload & attachment xác minh từng asset theo hash/revision | `P0` | Runtime Engineer (Agent 2) | `U02`, `U05` | `RT-08`, `RT-09`, `RT-13` | `IMPLEMENTED` *(Round 2)* | `asset-service.cjs` + `run-dual-turbo.mjs` dừng cứng `exit 2`; đang chốt đối chiếu SHA-256/`AssetService` & `required_assets` (`CRIT-03`/`MAJ-04`/`MIN-03`). |

### Đợt B — Luồng sản xuất phục hồi an toàn & QA nội dung (`P0`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U04** | Job store SQLite, lease/fencing, journal & `UNKNOWN` reconciliation | `P0` | Runtime Engineer (Agent 2) | `U02` | `RT-04..07`, `RT-12`, `OPS-02` | `IMPLEMENTED` *(Round 2)* | `db.cjs`, `sqlite_engine.py`, `job-service.cjs`, `reconcile.cjs`; đang nối dây `background.js` với `/jobs/*` và `PRAGMA synchronous = FULL` (`CRIT-03`/`MAJ-01`). |
| **U08** | `command_results` bền theo `command_id` & parity HTTP/MCP/`mcpb` | `P0` | Runtime Engineer (Agent 2) | `U04`, `U06`, `U07` | `RT-10`, `RT-11`, `RT-12` | `IMPLEMENTED` *(Round 2)* | `command-service.cjs` + `build-mcpb.cjs --check` PASS 100% SHA-256; đang chốt `recorded_at`, lọc poller ẩn danh & `PROTECTED_BRIDGE_PATHS` (`CRIT-03`/`MAJ-01`/`MAJ-04`). |
| **U09** | Selected take `APPROVED`, artifact manifest & provenance/approval | `P0` | Architect + Media (Agent 3) | `U02`, `U03` | `QA-02`, `QA-10..12`, `PP-04`, `PP-12..13`, `SERIES-06` | `IMPLEMENTED` *(Round 2)* | `provenance.mjs` + `release-gate.mjs`; đang chốt anti-spoof, `REJECTED` override, và khớp 100% `release-manifest.v1` (`CRIT-01`/`CRIT-02`). |
| **U10** | QA nội dung (semantic) & regression `SHOT_005` (6 Pips vs 5) | `P0` | Film QA (Agent 3 / 4) | `U09` | `QA-06..09`, `QA-15`, `QA-16` | `IMPLEMENTED` *(Round 2)* | `semantic.mjs` khóa cứng 6 Pips; đang chốt sửa SHA-256 `key_005_pips_plot.jpg` (`CRIT-04`), chặn `observations: []` & khớp `qa-result.v1` (`CRIT-02`/`MAJ-02`). |
| **U11** | Detector đo V1/V2 dùng chung & bằng chứng gắn SHA-256 | `P0` | Film QA + Media | `U03`, `U09` | `QA-10..11`, `QA-13..14`, `PP-13..14` | `IMPLEMENTED` *(Round 2)* | `technical.py`, `compare_v2_vs_v1.py` sạch `E:\` & hardcode baseline; đang chốt kiểm `color_primaries`/`color_trc` & `PENDING => verdict: null` (`CRIT-02`/`MAJ-02`). |

### Đợt C — Cấu hình đa tập, NLE chuẩn, tài chính & CI (`P1`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U12** | EDL frame nguyên / rational FPS, render & xuất NLE đồng nhất | `P1` | Media Engineer | `U09`, `U11` | `PP-08..10` | `IMPLEMENTED` *(Round 2)* | `edl-compiler.mjs`, `nle-export.mjs`, `render.mjs`; đang chốt khớp `episode-v1`/`edl-v1` (`CRIT-02`/`MAJ-02`). **`nle_import_status: XML_GENERATED_UNVERIFIED`** (chưa import Premiere/Resolve thật). |
| **U13** | Config phân tầng, `doctor.mjs` & tính di động đa máy | `P1` | Runtime + Media | `U02`, `U03` | `PP-11`, `OPS-04` | `OFFLINE_VERIFIED` | `doctor.mjs` (`mutations_performed: 0`, `macos_support: NOT_TESTED`), chuẩn hóa bảng biến môi trường + alias (`MIN-01`). |
| **U14** | Series canon, World State có version & dependency invalidation | `P1` | Architect + Film QA | `U09`, `U12` | `SERIES-01..06` | `IMPLEMENTED` *(Round 2)* | `series/index.mjs`; đang chốt khớp `episode-v1`/`world-state-v1`, khóa tập `RELEASED` & nối SQLite (`CRIT-02`/`MAJ-02`). |
| **U15** | Cost ledger append-only, budget reservation & đối soát | `P1` | Runtime + BO Analyst | `U04`, `U09` | `COST-01..04`, `OPS-03` | `OFFLINE_VERIFIED` | `cost-ledger.mjs` (`BEGIN IMMEDIATE` hard cap, unknown=`null`, tách currency/credits) + toàn bộ cột `cost_events`/`budget_policies` đã đưa bản địa vào `001_runtime.sql` (`MAJ-01`). |
| **U16** | Bảng vận hành tối thiểu (tích hợp Studio hiện có) | `P1` | Runtime/UI Engineer | `U08`, `U10`, `U15` | Role & artifact checks | `IMPLEMENTED` *(Round 2)* | `cli.mjs dashboard` & Studio SQLite; đang hoàn thiện lọc `--project`/`--episode` và counters `takes`/`releases`/`qa_runs` (`MIN-02`). |
| **U17** | CI kiểm thử offline & phát hành package có `build_id` / checksum | `P1` | QA / DevOps | `U02` (liên tục) | Matrix offline/local | `IMPLEMENTED` *(Round 2)* | Bộ test offline `tests/film-core/*.test.mjs` + `build-mcpb.cjs --check` (`build_id`, SHA-256); mở rộng khóa toàn bộ ca red-team ở Round 2. |
| **U18** | Migration EP01 & rollback có kiểm chứng | `P1` | Runtime + Media | `U09`, `U12`, `U13`, `U17` | `OPS-01`, `OPS-02`, `SERIES-06`, `QA-10..12` | `OFFLINE_VERIFIED` | `cli.mjs import-ep01 --dry-run` (`exit 3`, `IMPORTED_UNVERIFIED`, `auto_approved: false`) + `backup`/`restore` WAL `conn.backup()` kiểm chứng `integrity_check = ok`. |

### Đợt D — Chứng minh thương mại & đồng bộ tri thức (`P1`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U19** | Pilot 3 tập (`EP01`, `EP02`, `EP03`) & quyết định tăng công suất | `P1` | CEO-Orchestrator + Film QA | Đóng toàn bộ `P0` + `U12..U18` + `VERIFIED_OFFLINE_ACCEPTED` | Pilot DoD §7.3–7.5 | **`SPEC_ONLY` / `NOT_RUN`** | Chưa chạy generation live tốn credit; chờ Agent 13 Round 2 PASS và phê duyệt ngân sách/Human Pin. |
| **U20** | Đồng bộ kiến thức, sổ lỗi & tài liệu vận hành với kết quả thật | `P1` *(liên tục)* | Documentation + Independent Reviewer | Theo từng task | Mọi claim gắn evidence | `OFFLINE_VERIFIED` *(liên tục)* | Đã đồng bộ biến môi trường + alias (`MIN-01`), bảng trạng thái `U01–U19`, và dấu trung thực `macos_support: NOT_TESTED` / `nle_import_status: XML_GENERATED_UNVERIFIED`. |

---

## 2. Quy Trình Migration & Rollback Theo Checkpoint (`M0 → M6`)

### 2.1. Sáu Checkpoint Migration Bắt Buộc

| Mốc | Tên checkpoint | Hành động bắt buộc | Điều kiện chuyển tiếp (Exit Gate) |
| :-: | :--- | :--- | :--- |
| **M0** | **Khảo sát (Inventory)** | Ghi `source_commit`, phiên bản extension/bridge, vị trí `runtime.sqlite` & thư mục artifact ngoài Git; đối chiếu diff so với `3c82add`; liệt kê đầy đủ tệp media thiếu bytes cục bộ. | Có biên bản khảo sát kèm hash manifest và danh mục missing-bytes. |
| **M1** | **Sao lưu nhất quán (Consistent Backup)** | Sao lưu DB bằng SQLite Online Backup API (`conn.backup()` hoặc `VACUUM INTO`) — **cấm copy rời file `.sqlite` khi còn WAL**. Lưu manifest/SHA-256 của bản backup và **test restore sang thư mục tạm** (`PRAGMA integrity_check = ok`). Không xóa dữ liệu legacy. | Restore kiểm chứng thành công (`OPS-01`), checksum backup đã lưu. |
| **M2** | **Import Dry-Run** | Chạy công cụ import trên EP01 legacy (`scenes`, `preprod_lock.json`, `flow_queue_log.json`, reports) ở chế độ `--dry-run`: báo số lượng `series/episode/shot/take/asset` dự kiến tạo và lỗi mapping; **0 thay đổi ghi xuống DB**. | Xác minh SHA-256 file DB trước và sau dry-run bằng nhau tuyệt đối (`OPS-01`). |
| **M3** | **Import Thực (Transactional)** | Chạy import trong transaction có version; bảo toàn `legacy_id` (`SHOT_001..SHOT_025`); mọi take/manifest legacy nhập vào có `approval_status = IMPORTED_UNVERIFIED`; log thiếu giữ `provenance_missing`. Kiểm thử ngắt giữa transaction để xác nhận rollback không tạo import dở dang. | Đủ bản ghi ánh xạ, 0 auto-approval, transaction rollback sạch (`OPS-01`, `SERIES-06`). |
| **M4** | **Shadow QA (Không gửi generation mới)** | Chạy bộ validator V3.1 trên artifact hiện có của EP01, so sánh trực tiếp report cũ vs report mới trên cùng input hash. Xử lý rõ xung đột thời lượng `189.25s` vs policy khởi tạo `180s ±3%` (`174.6–185.4s`) bằng quyết định xác nhận hoặc dựng lại — **cấm tự nới ngưỡng hay chèn/cắt filler**. | Có bảng sai khác có bằng chứng, 0 double-submit job trả phí. |
| **M5** | **Canary (1 Episode · 1 Profile · 1 Account)** | Bật runtime SQLite mới cho 1 episode, 1 profile, 1 account trong ngân sách đã duyệt; xác minh tab pinning, hold, upload từng asset, lease/fencing và `UNKNOWN` recovery. Chỉ mở profile thứ 2 sau khi canary đạt kiểm chứng (vẫn giữ hạn mức theo `account_id`). | Đạt kiểm chứng `RT-01..13` trên phiên hợp lệ. |
| **M6** | **Pilot 3 Tập (`EP01/EP02/EP03`)** | Sản xuất và bàn giao đủ 3 tập theo kế hoạch §3; chốt bảng chỉ số BO §4 để quyết định nâng công suất. | Đủ 7 tiêu chí `PILOT_ACCEPTED` (§7.5 đặc tả V3.1). |

### 2.2. Quy Trình Rollback An Toàn (`OPS-02`)

Khi cần lùi phiên bản trong quá trình triển khai:
1. **Ngừng cấp phát mới ngay lập tức:** Dừng cấp `SubmitGrant` mới và dừng claim job mới từ hàng đợi `READY` (không hủy/xóa job đang ở `SUBMITTED` hoặc `GENERATING`).
2. **Bảo toàn đối soát cho `SUBMITTING / UNKNOWN`:** Giữ nguyên các bản ghi `generation_jobs` ở trạng thái `SUBMITTING` / `UNKNOWN` và checkpoint journal của extension. **Tuyệt đối không đánh hàng loạt job `UNKNOWN` về `READY` để gửi lại.**
3. **Chặn binary không tương thích schema:** So sánh `schema_migrations.version` với phiên bản tối thiểu mà binary cũ đọc được. Nếu không tương thích, trả `CONTRACT_VERSION_MISMATCH` rõ ràng; **cấm hạ schema phá dữ liệu**.
4. **Khôi phục có kiểm soát:** Nếu buộc phải lùi schema, thực hiện restore từ bản backup nhất quán của `M1` vào đường dẫn mới, giữ bản DB lỗi làm bằng chứng đối soát `provider_operation_id` và cost ledger, và lập báo cáo nêu rõ các QA run / approval nào bị mất hiệu lực (`STALE`) cần thẩm định lại.

---

## 3. Kế Hoạch Pilot 3 Tập (`EP01`, `EP02`, `EP03`)

| Tập | Mục tiêu chứng minh | Yêu cầu cấu hình & kiểm định bắt buộc | Tiêu chí chặn tăng sản lượng |
| :-: | :--- | :--- | :--- |
| **EP01 (Sửa lỗi)** | Đóng lỗi thật đã quan sát tại `3c82add` | Import legacy có hash (`IMPORTED_UNVERIFIED`); sửa/thay take và duyệt lại `SHOT_005` (đúng 5 Pips); chốt policy thời lượng (giữ brief `180s ±3%` hoặc xác nhận policy mới rõ ràng); kiểm âm/giọng; xuất gói NLE + 3 stems + reference master; đủ duyệt master theo hash. | Không còn cảnh sai số lượng nhân vật lọt qua; 100% shot trỏ tới `selected_take_id` `APPROVED` có hash khớp. |
| **EP02 (Đa cấu hình)** | Chứng minh thoát hardcode EP01 | Khai báo số shot **khác 25** và cấu trúc hồi **khác 3 hồi EP01**; pin `canon_revision` đã duyệt từ EP01; tái dùng character/voice/location assets theo revision mà không sửa mã nguồn renderer/EDL. | Nếu phải sửa code để đổi số shot hoặc đường dẫn → **KHÔNG ĐẠT** năng lực series cấu hình. |
| **EP03 (Continuity & Recovery)** | Chứng minh bền vững liên tập | Kế thừa World State đã duyệt từ EP02; thực hiện 1 retake cố ý làm đổi state để xác minh state diff & dependency invalidation; kiểm 1 kịch bản recovery có kiểm soát (không cố ý phá job trả phí quan trọng). | Không gửi trùng từ trạng thái `UNKNOWN`; state diff & invalidation chính xác; đủ số liệu chi phí/thời gian. |

### Bộ Tiêu Chí Bắt Buộc Để Đạt `PILOT_ACCEPTED`
1. Toàn bộ hạng mục `P0` đóng kèm bằng chứng chạy thật.
2. `0` shot giao nhầm project hoặc gắn nhầm take; `0` lệnh gửi trùng do retry mù `UNKNOWN`.
3. `0` lỗi semantic critical đã xác nhận lọt qua release; `0` required gate `FAIL/BLOCKED/REVIEW` bị report tổng hợp bỏ qua.
4. `100%` shot bàn giao trỏ tới selected take `APPROVED` có hash và approval còn hiệu lực.
5. Bộ kiểm thử `58` mã nghiệm thu (`RT-01..14`, `QA-01..16`, `PP-01..14`, `SERIES-01..06`, `COST-01..04`, `OPS-01..04`) phân loại tường minh `offline / live / manual` (mục chưa chạy ghi rõ `NOT_RUN`, không gộp vào PASS).
6. Backup & rollback đã kiểm chứng bằng phục hồi thực tế.
7. Bảng chi phí, thời gian và danh mục giới hạn còn mở đã trình Business Owner (Chủ tịch Tony).

---

## 4. Công Thức Dashboard Phục Vụ Business Owner (Mục 7.4)

Mỗi tập phim trên bảng điều hành tối thiểu hiển thị: `planned_shots`, `submitted_jobs`, `output_ready_takes`, `approved_shots`, `pending_review`, `rejected_takes`, `master_verdict`, `account_holds`, `actual_cost_verified`, `outstanding_estimates_exposure`, `human_review_minutes`, `delivery_status`.

| Chỉ số | Công thức chuẩn | Quy tắc chống báo cáo sai |
| :--- | :--- | :--- |
| **Approved Minutes** | $\sum \text{duration\_min}(\text{approved\_release\_versions})$ (mỗi phiên bản bàn giao tính đúng 1 lần) | **Không** cộng dồn các take bị loại hoặc bản preview `DRAFT`. |
| **Cost per Approved Minute** | $\dfrac{\text{allocated\_cost}(\text{scope})}{\text{approved\_minutes}(\text{scope})}$ | Khi $\text{approved\_minutes} = 0$ → trả `null` / `NOT_AVAILABLE`. Báo tách 3 cột: **(1) Tiền thực đã xác minh**, **(2) Tổng ước tính gồm exposure chờ đối soát**, **(3) Chi phí quản trị** (subscription + compute + công người theo phương pháp phân bổ có version). Giá chưa biết là `null`, **cấm thay bằng `0`**, **cấm cộng chéo credit khác provider/currency**. |
| **First-Pass Acceptance** | $\dfrac{\text{shots\_approved\_on\_first\_take}}{\text{shots\_with\_first\_take\_decision}}$ | Báo riêng số shot chưa có quyết định (`pending_first_take`); **không** loại shot khó ra khỏi mẫu; **không** tính `shots_submitted` hay `shots_conformed` là đạt chất lượng. |
| **Retake Rate** | $\dfrac{\text{shots\_requiring\_intentional\_retake}}{\text{shots\_with\_decision}}$ | Tách rạch ròi 3 loại: (a) retry mạng trước submit, (b) retake sáng tạo có chủ ý (`generation_intent_id` mới), (c) duplicate ngoài ý muốn. |
| **Throughput** | $\dfrac{\text{approved\_minutes}}{\text{wall\_clock\_hours}(\text{scope})}$ | Tách riêng tốc độ tạo cảnh, tốc độ hậu kỳ và tổng thời gian brief → master duyệt. **Cấm** cộng gộp thời gian song song của 2 profile để thổi phồng tốc độ. |
| **False Pass Rate** | $\dfrac{\text{samples\_detector\_PASS\_but\_independent\_FAIL}}{\text{samples\_independently\_reviewed}}$ | Công bố rõ cỡ mẫu `N` và coverage; không suy diễn thành "0 lỗi trên toàn bộ phim". |

### Mẫu Báo Cáo Tiến Độ 5 Câu Cho Chủ Tịch Tony (Mục 7.7)
1. Hạng mục nào đã có code và test chứng minh (`OFFLINE_VERIFIED` / `LIVE_VERIFIED`)?
2. Hạng mục nào còn `SPEC_ONLY` / `NOT_RUN` / `BLOCKED`, vì sao?
3. Có cảnh/đợt render nào bị QA từ chối và đã sửa bằng cách nào?
4. Đã dùng bao nhiêu tiền/credit thực, còn bao nhiêu exposure chưa đối soát?
5. Quyết định cụ thể tiếp theo là gì, bằng chứng (path + SHA-256) nằm ở đâu?
