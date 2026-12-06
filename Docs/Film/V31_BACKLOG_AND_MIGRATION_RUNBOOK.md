# V3.1 Backlog (`U01–U20`), Migration & Rollback Runbook (`M0–M6`), Pilot 3 Tập & Công Thức BO Dashboard

- **Phiên bản tài liệu:** `V3.2/V3.3-hardening-novel-studio` · **Ngày cập nhật:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Commit nền kiểm toán:** `3c82add` → `67e1ce7` → `7b54ab8` → `3461194` (`V3.1.1`) → nhánh **`feat/v32-v33-hardening-vision-studio-novel`**
- **Chủ sở hữu:** Agent 1 (V3.2 Architect, Contracts, Preprod Unifier, Novel-to-Film & Documentation)
- **Nguyên tắc trung thực:** Mọi hạng mục phân tách rõ `implementation_status` (`SPEC_ONLY | IMPLEMENTED | OFFLINE_VERIFIED | LIVE_VERIFIED | PILOT_ACCEPTED`). Commit `3461194` đã chạy thật trên GitHub Actions Ubuntu CI (`runs/47632433799`, Node `20.20.2`/`24.22.3`, FFmpeg `8.0.1-3ubuntu2`: `91/91 film-core + 50/50 FilmOS` PASS), nhưng kiểm toán độc lập chỉ ra 10 hạng mục cần đóng (`D01–D10`, gồm lỗ `Q346-01`, lỗi `xfade` trên FFmpeg `7.1.5` Debian, và chưa có Novel-to-Film). Đợt nâng cấp **V3.2 / V3.3** trên nhánh này đóng `D01–D10`, bổ sung Vision/Audio QC, 3-Bus Audio Mixer, pipeline **Novel-to-Film offline** (`source-import`, `story-analyze`, `adaptation-plan`, `screenplay-compile`), và **V3.3 Studio Web UI** ở phạm vi **`OFFLINE_VERIFIED`**. **`U19` (Pilot 3 tập live) và `SHOT_005` paid retake vẫn là `SPEC_ONLY` / `NOT_RUN`**, **`macos_support: NOT_TESTED`**, và **`nle_import_status: XML_GENERATED_UNVERIFIED`**. Không cộng gộp bài test offline thành `LIVE_VERIFIED` hay `PILOT_ACCEPTED`.

---

## 1. Bảng Theo Dõi Backlog Triển Khai `U01–U20`

### Đợt A — Chặn kết quả sai (`P0`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U01** | Chuẩn hóa profile `FILM` và khóa baseline | `P0` | Architect (Agent 1) | Không | `OPS-04` | `OFFLINE_VERIFIED` | `ADR-002`, diff `F01–F15`, `scripts/verify.mjs --profile film` (`12/12 PASS`). Cập nhật tệp luật gốc (`AGENTS.md`/`README.md`/`.ai/project.yaml`) giữ nguyên chờ Human Pin (`ADR-001`). |
| **U02** | Contracts V3.1, 8 JSON Schema & Migration SQLite `001_runtime.sql` | `P0` | Architect + Runtime | `U01` | `OPS-01` | `OFFLINE_VERIFIED` | 8 schema Draft-07 + `contracts/index.mjs` (14 core + 8 extended error codes) + `001_runtime.sql` (đủ 22 bảng & toàn bộ cột runtime/finance bản địa, `PRAGMA synchronous = FULL`, WAL/FK/backup verified). |
| **U03** | Sửa fail-open của gate và tín hiệu hoàn thành | `P0` | Media Engineer (Agent 3) | `U02` | `PP-01..07`, `QA-01..05` | `OFFLINE_VERIFIED` *(V3.1.1)* | `media-validator.mjs` (giải mã pixel thực WebP/JPEG — `F14`), `local-post-produce-ep01-v2.mjs`, `release-gate.mjs`, `preprod-gate.cjs` mặc định fail-closed. |
| **U05** | Pin chính xác `project_id` / `provider_project_id` / `profile_id` / `tab` | `P0` | Runtime Engineer (Agent 2) | `U02` (tích hợp `U04`) | `RT-01`, `RT-13` | `OFFLINE_VERIFIED` *(V3.1.1)* | Sửa routing regex URL, bỏ `default_project` fallback, mở khóa `open_project`, pause fail-closed `BRIDGE_UNREACHABLE` trong extension (`F05`). |
| **U06** | Account hold chung xuyên entrypoint & điều tiết tốc độ | `P0` | Runtime Engineer (Agent 2) | `U02`, `U04` | `RT-02`, `RT-03`, `RT-13` | `OFFLINE_VERIFIED` *(V3.1.1)* | `account-policy.cjs` SQLite WAL + longest-hold-wins + `PENDING_RECOVERY_CHECK` + `max_concurrency` tính trên mọi active/unreconciled op (`LEASED`, `SUBMITTING`, `SUBMITTED`, `GENERATING`, `UNKNOWN` — `F08`). |
| **U07** | Pre-upload & attachment xác minh từng asset theo hash/revision | `P0` | Runtime Engineer (Agent 2) | `U02`, `U05` | `RT-08`, `RT-09`, `RT-13` | `OFFLINE_VERIFIED` *(V3.1.1)* | Pre-upload receipt xác minh (`POST /assets/upload-receipt` & `/command-result`) gọi `refreshAssetReadiness` chuyển `WAIT_ASSETS -> READY` (`F04`); tính byte-fingerprint refs trước batch idempotency (`F07`). |

### Đợt B — Luồng sản xuất phục hồi an toàn & QA nội dung (`P0`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U04** | Job store SQLite, lease/fencing, journal & `UNKNOWN` reconciliation | `P0` | Runtime Engineer (Agent 2) | `U02` | `RT-04..07`, `RT-12`, `OPS-02` | `OFFLINE_VERIFIED` *(V3.1.1)* | `db.cjs`, `sqlite_engine.py` (`synchronous = FULL`), `job-service.cjs`, `reconcile.cjs`; tạo batch + toàn bộ jobs nguyên tử 1 transaction (`F06`); nối atomic `CostLedgerService` reservation vào `requestSubmitGrant` (`F09`). |
| **U08** | `command_results` bền theo `command_id` & parity HTTP/MCP/`mcpb` | `P0` | Runtime Engineer (Agent 2) | `U04`, `U06`, `U07` | `RT-10`, `RT-11`, `RT-12` | `OFFLINE_VERIFIED` *(V3.1.1)* | `command-service.cjs` + `build-mcpb.cjs --check` PASS 100% SHA-256 + `PROTECTED_BRIDGE_PATHS` + `/assets/upload-receipt` & `/command-result` (`F04`, `F06`, `F07`). |
| **U09** | Selected take `APPROVED`, artifact manifest & provenance/approval | `P0` | Architect + Media (Agent 3) | `U02`, `U03` | `QA-02`, `QA-10..12`, `PP-04`, `PP-12..13`, `SERIES-06` | `OFFLINE_VERIFIED` *(V3.1.1)* | CLI `--policy` bất biến không nhận override từ JSON (`F01`); ràng buộc chặt QA provenance (`episode_id`, `take_id`, `subject_hash`, `policy_hash`, artifact đĩa thật, cấm mượn master approval cho take — `F02`). |
| **U10** | QA nội dung (semantic) & regression `SHOT_005` (6 Pips vs 5) | `P0` | Film QA (Agent 3 / 4) | `U09` | `QA-06..09`, `QA-15`, `QA-16` | `OFFLINE_VERIFIED` *(V3.1.1)* | `semantic.mjs` khóa cứng 6 Pips, sửa SHA-256 `key_005_pips_plot.jpg`, và khóa voice listening review bằng trusted session + audio/master hash (`F03`). **`SHOT_005` paid retake vẫn `NOT_RUN`**. |
| **U11** | Detector đo V1/V2 dùng chung & bằng chứng gắn SHA-256 | `P0` | Film QA + Media | `U03`, `U09` | `QA-10..11`, `QA-13..14`, `PP-13..14` | `OFFLINE_VERIFIED` *(V3.1.1)* | `technical.py`, `compare_v2_vs_v1.py` sạch `E:\` & hardcode baseline; fixture BT.709 gắn rõ `setparams`/`x264-params` tương thích FFmpeg `>=7.x` mà không nới policy. |

### Đợt C — Cấu hình đa tập, NLE chuẩn, tài chính & CI (`P1`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U12** | EDL frame nguyên / rational FPS, render & xuất NLE đồng nhất | `P1` | Media Engineer | `U09`, `U11` | `PP-08..10` | `OFFLINE_VERIFIED` *(V3.1.1)* | Render thật FFmpeg `xfade`/`acrossfade` + `bus_provenance` trung thực (`F10`); tường minh `nleSourceMode: 'conformed' \| 'original'` với trim & hash đồng nhất (`F11`); tổng hợp verdict fail-closed khi xuất NLE lỗi (`F12`). **`nle_import_status: XML_GENERATED_UNVERIFIED`**. |
| **U13** | Config phân tầng, `doctor.mjs` & tính di động đa máy | `P1` | Runtime + Media | `U02`, `U03` | `PP-11`, `OPS-04` | `OFFLINE_VERIFIED` *(V3.1.1)* | `doctor.mjs` (`mutations_performed: 0`, `macos_support: NOT_TESTED`), chuẩn hóa bảng biến môi trường + alias, công bố **Supported Toolchain Matrix (Đợt C #7)**, sửa `SEC01` clean-checkout trong `repo-security-scan.mjs`. |
| **U14** | Series canon, World State có version & dependency invalidation | `P1` | Architect + Film QA | `U09`, `U12` | `SERIES-01..06` | `OFFLINE_VERIFIED` *(V3.1.1)* | `series/index.mjs` nối SQLite `BEGIN IMMEDIATE` compare-and-swap (CAS) revision chặn ghi đè đa instance (`F13`) + khóa tập `RELEASED`. |
| **U15** | Cost ledger append-only, budget reservation & đối soát | `P1` | Runtime + BO Analyst | `U04`, `U09` | `COST-01..04`, `OPS-03` | `OFFLINE_VERIFIED` *(V3.1.1)* | `cost-ledger.mjs` bảo toàn monetary exposure khi `ACTUAL` chỉ có credits (`actual_amount=null`) và nối atomic reservation vào `requestSubmitGrant` (`F09`). |
| **U16** | Bảng vận hành tối thiểu (tích hợp Studio hiện có) | `P1` | Runtime/UI Engineer | `U08`, `U10`, `U15` | Role & artifact checks | `OFFLINE_VERIFIED` *(V3.1.1)* | `cli.mjs dashboard` & Studio SQLite hỗ trợ lọc `--project`/`--episode` và đủ counters `takes`/`releases`/`qa_runs`. |
| **U17** | CI kiểm thử offline & phát hành package có `build_id` / checksum | `P1` | QA / DevOps (Agent 1 + 4) | `U02` (liên tục) | Matrix offline/local | `OFFLINE_VERIFIED` *(V3.1.1)* | Workflow GitHub Actions offline `.github/workflows/film-core-ci.yml` (`ubuntu-latest`, Node `20`/`24`, Python `3.12`, FFmpeg, `permissions: contents: read`, `FLOW_ENFORCE_MONEY_GATE: '1'`), tách `scripts/audit-local-media.mjs` khỏi CI sạch (Đợt C #6/#8), và `build-mcpb.cjs --check`. *(Remote GitHub Actions run chờ push.)* |
| **U18** | Migration EP01 & rollback có kiểm chứng | `P1` | Runtime + Media | `U09`, `U12`, `U13`, `U17` | `OPS-01`, `OPS-02`, `SERIES-06`, `QA-10..12` | `OFFLINE_VERIFIED` | `cli.mjs import-ep01 --dry-run` (`IMPORTED_UNVERIFIED`, `auto_approved: false`) + `backup`/`restore` WAL `conn.backup()` kiểm chứng `integrity_check = ok`. |

### Đợt D — Chứng minh thương mại & đồng bộ tri thức (`P1`)
| Task | Tên hạng mục | Ưu tiên | Chủ trì | Phụ thuộc | Acceptance IDs | Trạng thái hiện tại | Ghi chú bàn giao |
| :-: | :--- | :-: | :--- | :--- | :--- | :---: | :--- |
| **U19** | Pilot 3 tập (`EP01`, `EP02`, `EP03`) & quyết định tăng công suất | `P1` | CEO-Orchestrator + Film QA | Đóng toàn bộ `P0` + `U12..U18` + `F01–F14` + CI xanh | Pilot DoD §7.3–7.5 | **`SPEC_ONLY` / `NOT_RUN`** | Chưa chạy generation live tốn credit và **chưa retake trả phí `SHOT_005`**; chờ phê duyệt ngân sách & Human Pin của Chủ tịch Tony. |
| **U20** | Đồng bộ kiến thức, sổ lỗi & tài liệu vận hành với kết quả thật | `P1` *(liên tục)* | Documentation + Independent Reviewer | Theo từng task | Mọi claim gắn evidence | `OFFLINE_VERIFIED` *(liên tục)* | Đồng bộ đầy đủ ma trận toolchain Đợt C #7, đóng kín `F01–F14` V3.1.1, tách `scripts/audit-local-media.mjs`, và khóa trung thực `OFFLINE_VERIFIED` / `macos_support: NOT_TESTED` / `nle_import_status: XML_GENERATED_UNVERIFIED` / `U19 & SHOT_005 retake: NOT_RUN`. |

---

## 1.5. Ma Trận Toolchain Hỗ Trợ (Đợt C #7) & Bảng Đóng Kín Siết Tích Hợp V3.1.1 (`F01–F14`)

### Supported Toolchain Matrix (Đợt C #7 — Cập Nhật Trung Thực Hậu Kiểm `3461194` & `D08`)
- **Node.js:** `>=20.x` — đã kiểm chứng thực tế trên Windows Node `v20.20.2` và GitHub Actions Linux CI Node `20.20.2` & `24.22.3` (`runs/47632433799`). Zero external npm packages.
- **Python 3:** `>=3.12` kèm thư viện chuẩn `sqlite3 >=3.35` — đã kiểm chứng trên Windows Python `3.13.17` (`SQLite 3.50.4`), kiểm thử độc lập Linux Python `3.12.16` (`SQLite 3.53.1`), và GitHub Actions Ubuntu CI Python `3.12.16`.
- **FFmpeg / FFprobe:** **`7.1.5+` và `8.x` (yêu cầu reassert constant-FPS trước `xfade` — `D08`)** — trên commit `3461194`, GitHub Actions Ubuntu (`FFmpeg 8.0.1-3ubuntu2`) PASS `141/141`, nhưng FFmpeg `7.1.5` Debian lỗi `Parsed_xfade_16` (`current rate of 1/0 is invalid`) do mất metadata frame rate sau `setpts`. Bản vá `D08` yêu cầu bảo toàn/reassert `fps=` sát `xfade` (cho cả `24/1`, `24000/1001` và chuỗi nhiều transition) đồng thời giữ nguyên `setparams` / `x264-params` BT.709 để không nới policy `technical.py`.

### Bảng Theo Dõi V3.2 / V3.3 Hardening (`D01–D10`), Vision/Audio QC, 3-Bus Mixer, Novel-to-Film & Studio Web UI
| Mã / Hạng mục | Ưu tiên | Phạm vi triển khai | Điều kiện nghiệm thu offline (`$0`) |
| :---: | :-: | :--- | :--- |
| **D01** | `P0` | `TOOLS/film-core/contracts/index.mjs` (`aggregateVerdicts`, `computeAllowedNaCheckIds`) + `quality/release-gate.mjs` | Request tự khai `applicability: false, policy_allows_na: true` bị chặn `BLOCKED` (`UNAUTHORIZED_NA_OVERRIDE`, không cộng vào `seenCheckIds`); `verdict: 'FAIL'` + `applicability: false` không bao giờ bị che (`FAIL`, `exit 2`, `FAIL_MASKED_AS_NA`); bảo toàn `blocking_reasons`. |
| **D02** | `P0` | `TOOLS/film-core/quality/release-gate.mjs` | Canonical `selected_take_id` ưu tiên (xung đột alias `take_id` trả `BLOCKED`), resolve bytes thật cho mọi selected take, validate schema mọi `QAResult`, phủ coverage theo từng take/subject, siết actor/scope/episode/policy trên take approval & provenance `priorQaRun`. |
| **D03** | `P0` | `TOOLS/ExtentionVideo/` + `runtime/` | Mọi `submit_job` (kể cả thiếu `jobId`) bắt buộc đi qua durable job/lease/grant; `/pending` chặn và quarantine legacy batch `QUEUED` thiếu jobs. |
| **D04** | `P0` | `TOOLS/film-core/finance/` + `runtime/job-service.cjs` | Một validator finality chung (`INCREMENTAL`/`CUMULATIVE`): `ACTUAL` `PENDING` không đóng reservation và không báo verified 100%; auto-reserve, explicit reserve và `beginSubmit` đều chặn reservation đã `RELEASE`/closed. |
| **D05** | `P0` | `TOOLS/film-core/runtime/{account-policy,reconcile,job-service}.cjs` | `UNKNOWN -> REVIEW_REQUIRED` với `evidence=[]` giữ nguyên capacity/exposure cho tới khi có bằng chứng terminal hoặc quyết định hợp lệ. |
| **D06** | `P1` | `TOOLS/ExtentionVideo/` + `runtime/asset-service.cjs` | Không dùng tên file cũ trong gallery để xác nhận hash ảnh mới; receipt `READY` gắn bằng chứng bytes/revision từ upload thật. |
| **D07** | `P1` | `TOOLS/preprod-gate.cjs` (hợp nhất chuẩn `postprod/media-validator.mjs`) | PNG kiểm CRC32 mọi chunk + `zlib.inflateSync` + scanline filter `0..4`; WebP yêu cầu bitstream `VP8 `/`VP8L`/`ANMF` + FFmpeg 1-frame pixel decode; JPEG SOI/SOF/SOS/scan/EOI + FFmpeg pixel decode; thiếu FFmpeg fail-closed `BLOCKED` (`toolMissing: true`). Fake 6KB `RIFF/WEBP/VP8X` ở 11 slot trả `FAIL` (`exit 2`, `PREPROD_INVALID_IMAGE_ASSET`), trong khi 26 JPEG thật của `bruno-ep01-full-3min` và `50/50` test FilmOS đều PASS. |
| **D08** | `P1` | `TOOLS/film-core/postprod/render.mjs` | Reassert constant-FPS sát `xfade` sau `setpts`, chạy xanh trên cả `24/1`, `24000/1001` và đa transition trên toolchain FFmpeg `7.1.5` & `8.x`. |
| **D09** | `P1` | `TOOLS/film-core/postprod/render.mjs` (3-Bus Audio Mixer) | Routing nhất quán 3 bus (`dialogue`, `ambience`, `music`) vào master/reference hoặc ghi nhãn phạm vi trung thực khi chỉ phục vụ dựng tay; xử lý padding/delay mẫu âm thanh. |
| **D10** | `P1` | `TOOLS/film-core/series/index.mjs` | Ghi `recordObservedCandidate` nguyên tử trong 1 transaction CAS cho episode + series; trả conflict khi revision không khớp; 2 process ghi đồng thời không mất observation. |
| **V3.2 Novel-to-Film** | `P1` | `contracts/adaptation-v1.schema.json`, `adaptation/index.mjs`, CLI `source-import` / `story-analyze` / `adaptation-plan` / `screenplay-compile` | Nhập TXT/MD/JSON (chặn rights `UNKNOWN`/`REVOKED`) → `StoryGraph` + `KnowledgeFact` tách tri thức nhân vật vs khán giả → `AdaptationBrief` (`CLOSE` chặn cut beat bắt buộc chưa duyệt, `BALANCED`/`FREE`) → Fountain + `ScenePlan`/`ShotPlan`/`AdaptationBinding`/`SourceCoverage` → `computeSourceRebaseImpact` chỉ đánh `STALE` cảnh/shot bị ảnh hưởng; 100% đầu ra PASS `validateV31Contract('adaptation-v1', ...)`. |
| **V3.2 Vision/Audio QC & V3.3 Studio UI** | `P1` | `TOOLS/film-core/quality/` + Studio Web UI cục bộ | Bộ detector hình/âm offline bổ sung và giao diện web vận hành cục bộ xem trạng thái project/episode/adaptation/QC (`OFFLINE_VERIFIED`; không tự chạy generation trả phí hay tự duyệt thay con người). |

### Bảng Đóng Kín 14 Lỗi Tích Hợp V3.1.1 (`F01–F14` hậu `7b54ab8`)
| Nhóm | Hạng mục đóng kín (Integration Hardening) | Điều kiện nghiệm thu offline |
| :---: | :--- | :--- |
| **`F01–F03`** | CLI `--policy` bất biến (không nhận `payload.policy` override); QA provenance bắt buộc khớp `episode_id`, `take_id`, `subject_hash`, `policy_hash`, giải quyết artifact tồn tại thật trên đĩa, cấm mượn master approval cho từng take; voice listening review yêu cầu trusted session + audio/master hash. | Mọi payload tự chế policy, QA sai tập/take/hash/policy, thiếu artifact/freshness hoặc tự khai `listened=true` đều bị chặn (`FAIL`/`BLOCKED`/`REVIEW`), 0 release manifest sai. |
| **`F04–F09`** | Pre-upload receipt xác minh (`POST /assets/upload-receipt` & `/command-result`) chuyển `WAIT_ASSETS -> READY`; extension pause fail-closed `BRIDGE_UNREACHABLE`; tạo batch + toàn bộ jobs trong 1 transaction nguyên tử; tính byte-fingerprint refs trước batch idempotency; `max_concurrency` đếm toàn bộ operation đang chạy/chưa đối soát (`LEASED`, `SUBMITTING`, `SUBMITTED`, `GENERATING`, `UNKNOWN`); credits-only `ACTUAL` giữ monetary exposure + nối atomic `CostLedgerService` reservation vào `requestSubmitGrant`. | Preupload thật đưa job lên `READY`; bridge mất kết nối dừng gửi; crash giữa batch không public batch rỗng; đổi bytes ảnh cùng đường dẫn trả `IDEMPOTENCY_CONFLICT`; job `SUBMITTED`/`UNKNOWN` vẫn chiếm slot; credits-only `ACTUAL` không làm phồng ngân sách khả dụng. |
| **`F10–F14`** | Render FFmpeg thực thi `xfade`/`acrossfade` thật + khai báo `bus_provenance` trung thực; hỗ trợ tường minh `nleSourceMode: 'conformed' \| 'original'` với trim & SHA-256 đồng bộ tệp giao; tổng hợp verdict render/NLE fail-closed; SQLite `BEGIN IMMEDIATE` CAS trên `SeriesManager`; giải mã pixel thực WebP/JPEG trong `media-validator.mjs`. | Master có pixel pha dissolve thật; relink SHA-256 và out-point khớp tệp; lỗi NLE luôn non-PASS; 2 `SeriesManager` cùng revision → đúng 1 thành công, 1 `REVISION_CONFLICT`; WebP VP8X rỗng pixel bị chặn. |
| **Đợt C #6–#8** | Sửa `SEC01` clean checkout (`git check-ignore --no-index -q RESOURES/probe.json` + `.gitignore` fallback); tạo `scripts/audit-local-media.mjs` tách audit media cục bộ ngoài Git (`POPULATED_LOCAL_DISK \| CLEAN_GIT_CHECKOUT`, `--require-local-media` exit `4`); tạo `.github/workflows/film-core-ci.yml` offline 100% không secret trả phí. | `repo-security-scan.mjs` PASS trên repo sạch không có thư mục `RESOURES/`; `audit-local-media.mjs` thoát `0` trên checkout sạch (và `4` với `--require-local-media`); workflow YAML hợp lệ schema GitHub Actions. |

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
