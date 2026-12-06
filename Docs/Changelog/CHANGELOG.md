# CHANGELOG.md — NextAI Software & Game/App Reconstruction Workspace

> Product Changelog chuẩn theo **1Company V2.7.0** (trên nền **Development Workspace Standard V2.1.2**) & **FilmOS SOP V3.0 (Scale Gate S0)**.

## 2026-12-06 — 1STUDIO-FILM V3.1.1 Hardening (`OFFLINE_VERIFIED` — Closing All 14 Integration Findings `F01–F14`, Clean-Checkout Portability, GitHub Actions CI & `141/141 PASS` Signed by Agent 13)
### Added
* **Offline CI & Local-Media Separation (Agent 1):** `.github/workflows/film-core-ci.yml` (`ubuntu-latest`, Node `20`/`24`, Python `3.12`, FFmpeg, `FLOW_ENFORCE_MONEY_GATE=1`, `contents: read`, `0` secrets) và `scripts/audit-local-media.mjs` tách riêng kiểm toán media/corpus cục bộ khỏi clean Git checkout.
* **Synchronous Dual-Runtime Cost Ledger Core (Agent 2):** `TOOLS/film-core/finance/cost-ledger-core.cjs` (tái xuất qua `cost-ledger.mjs`, tương thích đồng bộ cả Node 20 & Node 24) nối thẳng vào `JobService.requestSubmitGrant` + endpoint `POST /budget/policy`, `GET /budget/report`, `POST /assets/upload-receipt` trên `flow-bridge.js` & `mcpb/server/flow-bridge.js`.
* **20 New Hardening Regression Locks & Independent Audit Reports (Agents 4 & 13):** `V311-F01..F14` + `V311-R1-CRIT01/02` + `V311-R1-MAJ01..04` nâng tổng bộ kiểm thử lên **`141 / 141 PASS`** trên cả workspace lẫn 100% Clean Git Checkout; hồ sơ phản biện 2 vòng `PHAN-BIEN/PHAN_BIEN_V311_HARDENING.md` (`VERIFIED_OFFLINE_ACCEPTED`, `0 CRITICAL / 0 MAJOR / 0 technical MINOR`) và 5 biên bản đa Agent trong `AGENT-BAO-CAO/`.

### Changed
* **Release Gate, Quality CLI & Voice Auth (`F01–F03`):** Cấm `--input` JSON ghi đè `--policy` (`POLICY_OVERRIDE_FORBIDDEN`); khóa ràng buộc master/shot hash, bản ghi `takeApprovals` thật không trùng `approval_event_id`, và `policy_hash`/`policy_version`/`episode_id` trên master approval; gom duyệt nghe thoại (`semantic.mjs`) vào cơ chế `trustedAuthContext` + hash/revision âm thanh.
* **Runtime, Bridge, Extension & Finance (`F04–F09`):** Nối khép vòng `preupload_assets` có bằng chứng thật (`recordUploadState` -> `refreshJobsWaitingForAssets` `WAIT_ASSETS -> READY`, xóa tự bịa `evidence_locator`); dừng fail-closed `BRIDGE_UNREACHABLE` (`0` click) khi bridge mất kết nối (kể cả lệnh `submit_job`); gộp tạo batch + toàn bộ jobs + assets vào 1 transaction `BEGIN IMMEDIATE`; hash bytes ảnh ref trước batch idempotency; tính `SUBMITTED`/`UNKNOWN` vào `ACTIVE_CONCURRENCY_STATES`; giữ nguyên exposure tiền khi `ACTUAL` chỉ có credits và chặn `409 BUDGET_CURRENCY_POLICY_MISMATCH` / tái sử dụng reservation.
* **Postprod FFmpeg/NLE, Series CAS & Media Validation (`F10–F14`):** Thực thi FFmpeg `xfade`/`acrossfade` thật cho EDL transitions + báo cáo `bus_provenance`; hỗ trợ `nleSourceMode: 'conformed' | 'original'` khớp trim/total/SHA-256 + tổng hợp non-PASS khi NLE lỗi; thay `INSERT OR REPLACE` bằng SQLite `BEGIN IMMEDIATE` CAS trong `SeriesManager`; xác thực decode pixel WebP/JPEG bằng FFmpeg (fail-closed `BLOCKED / TOOL_MISSING` khi thiếu FFmpeg); sửa `repo-security-scan.mjs` (`git check-ignore --no-index`) và chuẩn hóa BT.709 `setparams`/`x264-params` trong test fixtures.
* **Project Memory:** Bổ sung `ERR-20261206-033` (`PROJECT_ERROR.md`) và `ACQ-20261206-035` (`ACQUIREMENTS.md`). *(Trạng thái trung thực: `OFFLINE_VERIFIED`; live pilot `U19`, NLE GUI import, macOS & lượt chạy GitHub Actions remote vẫn giữ tách biệt.)*

## 2026-12-06 — 1STUDIO-FILM V3.1 (`OFFLINE_VERIFIED` — Unified `TOOLS/film-core/`, SQLite WAL Runtime, Out-of-Band Anti-Spoof QA, Rational-FPS NLE XML, 121/121 Tests & Agent 13 Round 3 Sign-Off)
### Added
* **Contracts, SQLite Migration & FILM Profile (Agent 1):** `TOOLS/film-core/contracts/` (8 JSON Schema Draft-07 + `index.mjs` `validateV31Contract` & `aggregateVerdicts`), `TOOLS/film-core/migrations/001_runtime.sql` (22 bảng WAL, `PRAGMA synchronous = FULL`, đủ 40 cột tác nghiệp không phụ thuộc vá ngầm), `scripts/verify.mjs --profile film` (`12/12 PASS`, bỏ qua `ao`/`adb`/`android_sdk`), `Docs/Film/{ADR-002-v31-film-core-and-sqlite,V31_BACKLOG_AND_MIGRATION_RUNBOOK,FILM_PROFILE_OPERATIONS}.md`.
* **SQLite Runtime, Cost Ledger & MCPB Builder (Agent 2):** `TOOLS/film-core/runtime/{sqlite_engine.py,db.cjs,account-policy.cjs,job-service.cjs,reconcile.cjs,command-service.cjs,asset-service.cjs}`, `TOOLS/film-core/finance/cost-ledger.mjs` (append-only ledger + atomic `BEGIN IMMEDIATE` hard-cap chống race đa tiến trình OS), `TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` (build & `--check` parity `mcpb/server/flow-bridge.js` từ canonical).
* **Media QA, Rational-FPS EDL/NLE, Doctor & Series Engine (Agent 3):** `TOOLS/film-core/runtime/doctor.mjs`, `TOOLS/film-core/postprod/{media-validator,edl-compiler,nle-export,render}.mjs`, `TOOLS/film-core/quality/{policies/pilot-1080p-v1.json,evidence/provenance.mjs,checks/technical.py,checks/semantic.mjs,checks/continuity.mjs,release-gate.mjs,cli.mjs}`, `TOOLS/film-core/series/index.mjs`, `TOOLS/film-core/cli.mjs` (12 lệnh thống nhất, exit `0/2/3/4/1`), golden fixture `tests/film-core/fixtures/shot005-count/fixture.json`.
* **Independent QA Suite & 3-Round Adversarial Audit (Agents 4 & 13):** `tests/film-core/{runtime,quality,postprod_series_cost_ops}.test.mjs` (**71/71 PASS**: đủ 58 mã nghiệm thu V3.1 + 13 khóa Red-Team), `PHAN-BIEN/PHAN_BIEN_V31_OFFLINE_VERIFIED.md` (**`VERIFIED_OFFLINE_ACCEPTED`**, `0 CRITICAL / 0 MAJOR / 0 MINOR`), và biên bản ký đầy đủ của Agents 1, 2, 3, 4, 13 trong `AGENT-BAO-CAO/`.

### Changed
* **Hardened Bridge, Extension & Legacy Gates (`F01–F15`):** Đính chính công khai lỗi 6 Pips `SHOT_005` trong `FORENSIC_V2_VS_V1_COMPARISON.md`; dọn 100% đường dẫn cứng `E:\` và hằng số `v1InternalJumpCuts=4` trong `compare_v2_vs_v1.py`, `local-post-produce-ep01-v2.mjs`, `run-dual-turbo.mjs`; tách `providerProjectId` khỏi `default_project`, nối vòng đời `/jobs/*` & `WAIT_ASSETS`, khóa hold chung cho `submit_job` trên cả HTTP & MCP, bảo vệ toàn bộ endpoint ghi bằng `X-Studio-Bridge-Token`; bật mặc định `strictV3 = true` + kiểm audio/full-decode trên `TOOLS/preprod-gate.cjs` và `TOOLS/flow-ctl.mjs`; khóa anti-spoof out-of-band HMAC (`FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof`) trên `quality/cli.mjs` & `release-gate.mjs`.
* **Project Memory:** Bổ sung `ERR-20261206-032` (`PROJECT_ERROR.md`) và `ACQ-20261206-034` (`ACQUIREMENTS.md`). *(Trạng thái trung thực: `OFFLINE_VERIFIED`, chưa tuyên bố `PILOT_ACCEPTED` / `LIVE_VERIFIED` / `NLE_VERIFIED` / `macOS SUPPORTED`.)*

## 2026-12-05 — FilmOS AI Film Production OS V3.0 (Scale Gate S0 PASS — 12 Runtime Engines, 24 Contracts, 43/43 Offline & Red-Team Tests, Knowledge Factory WAL FTS5)
### Added
* **Governance & Architecture (Agent 1):** `Docs/Decisions/ADR-001-film-production-profile.md` (`PROPOSED — AWAITING HUMAN PIN`), `Docs/Workflows/FILM_PRODUCTION_SOP.md`, `Docs/Architecture/FILM_RUNTIME.md`, `Docs/Knowledge/INVENTORY.md`, `Docs/Knowledge/GAP_ANALYSIS.md`, `Docs/Knowledge/MASTER_PLAN_V3.md`, `Docs/Knowledge/SECURITY_AND_RIGHTS_AUDIT.md`.
* **FilmOS V3.0 Zero-Dependency Runtime (`TOOLS/FilmOS/runtime/` — Agents 2 & 3):** 12 module hoàn chỉnh (`contracts`, `asset_registry` với giải mã PNG/JPEG/WebP thật + 7-layer rights, `world_state` + STALE cascade, `series_memory`, `gates` 9 cổng fail-closed + secret guard + runtime math, `postprod` chọn đúng `selected_take_id` `APPROVED` + `audit-pilots.mjs`, `adapters` CapabilityRegistry + MockAdapter + compliant FlowBridgeAdapter, `compiler` ReferenceResolver + PromptCompiler, `money_gate` + Economics `Cost_per_approved_minute`, `job_registry` CrashSafeWalStore + Idempotency + Reconcile, `qc` 5 tầng + 19 `FC_*` + Rubric 100đ + Retake Ladder `L1–L7` 2-strike + Calibration, `learning` Corpus Joiner + Failure Ledger) cùng 24 JSON Schema v3 (`TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json`) và CLI thống nhất `TOOLS/FilmOS/runtime/filmos-ctl.mjs`.
* **Knowledge Distillation Factory MVP:** Canonical registries (`PROJECTS/ai-film-knowledge-base/registry/*.jsonl`), `rules/film-rules.json`, `failures/af-err-crosswalk.json`, `TOOLS/film-knowledge/sync-skills.mjs`, `validate-kb.mjs` (prompt-injection & hardcoded-path guard), và `kb_index.py` (Python 3.13 SQLite WAL + FTS5).
* **Independent QA & Red-Team Verification (Agent 6 & Agent 13):** `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` (**43/43 PASS**: `T01–T25` + `K01–K06` + `H01–H03` + `RT01–RT07`), `PHAN-BIEN/PHAN_BIEN_SOP_V3_S0.md` (`VERIFIED_AND_ACCEPTED — SCALE GATE S0 PASS`) và 4 biên bản đa Agent trong `AGENT-BAO-CAO/`.

### Changed
* **Hardened Existing Tools:** Vá 4 lỗi fail-open ở `TOOLS/preprod-gate.cjs` (real image binary decode, đồng bộ công thức `7.35s`, fail-closed `ffprobe`, parse định dạng `{ batches: [{ queue: { items } }] }` + ưu tiên `selected_takes.json` `APPROVED` + `--strict-v3`), bỏ đường dẫn cứng ở `preprod-gate.cjs` & `flow-ctl.mjs`, siết CORS allowlist + MCP circuit-breaker + SSRF domain allowlist trên `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, và đồng bộ `0 drift` 19 file KB/Skill trên cả 3 mirror.
* **Project Memory:** Bổ sung `ERR-20261205-031` (`PROJECT_ERROR.md`) và `ACQ-20261205-033` (`ACQUIREMENTS.md`).

## 2026-11-26 — Upgrade to 1Company V2.7.0 (Full Knowledge Distillation Playbook + 14-Gate Hard Auditor `G01..G14`)
### Added
* `Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`: Sổ tay kiến thức kỹ thuật chưng cất có thể áp dụng trực tiếp vào mọi dự án mới (Visual Micro-Craft Matrix, Inline SEO Slug Architecture, Full-Workspace CMS Standard, 1.000+ Catalog O(1) & Delta Persistence `< 8ms`, Offline-Safe Cloudflare R2 SigV4 + Pure-Node HLS `.m3u8`, Windows/Android Traps, và 14-Gate Runtime Geometry & Real-Click Verification Protocol).
* `PROJECT_ERROR.md`: Bổ sung 5 bài học lỗi thực chiến `ERR-20261125-005` → `ERR-20261126-009` (tổng 9 mục `ERR`).
* `ACQUIREMENTS.md`: Bổ sung 6 chuẩn kiến trúc chưng cất `ACQ-20261126-004` → `ACQ-20261126-009` (tổng 9 mục `ACQ`).
* `scripts/1company-orchestrate.mjs`: Bổ sung **Gate `G13`** (Inline SEO Slug `/novel/`, `/sitemap.xml`, `/robots.txt`, JSON-LD, `canonical`, `storyBySlug`/`getStoryByIdOrSlug`, `view-story-detail`, `history.pushState`, `.tag-chip { display: inline-flex }`) và **Gate `G14`** (`/api/v1/admin/story-types` & `/api/v1/admin/tags` CRUD, chapter `audioUrl`/`hlsUrl`, `#chapterStudioCard`, `#chAudioUrlInput`, `#chAudioPreviewPlayer`, `#taxonomySubTabs`, `.cms-switch` `role="switch"`, `[aria-checked="true"]` + `translateX`), nâng tổng chuẩn kiểm định lên **14/14 Hard Gates** và tự động mirror `DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md` khi `init-project`.

### Changed
* `Docs/Contracts/CMS_MINIMUM_STANDARD.md`, `PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md`, `.agents/skills/adversary-qa-gate/SKILL.md`, `.claude/skills/adversary-qa-gate/SKILL.md`, `.agents/skills/production-cms-standard/SKILL.md`, `.claude/skills/production-cms-standard/SKILL.md`, `PROJECT_MEMORY.md`: Đồng bộ 100% lên chuẩn **1Company V2.7.0 (14/14 Hard Gates + Runtime Geometry & Real-Click Verification)**.

## 2026-11-25 — Upgrade to 1Company V2.2.0 (Enforced 6-Station Multi-Agent Engine, Anti-AI-Slop Design Gate, 10-Module CMS Standard & Source/Market Benchmarking)
### Added
* `scripts/1company-orchestrate.mjs`: CLI điều phối chuẩn 1Company (`init-project`, `spawn-pipeline` 6 trạm độc lập qua `ao spawn`, và `audit-gates` kiểm định cứng 10/10 cổng).
* `Docs/Contracts/CMS_MINIMUM_STANDARD.md` & skill `production-cms-standard`: Khóa chuẩn tối thiểu 10 phân hệ quản trị CMS thực chiến (`M01..M10`).
* `Docs/Workflows/benchmarking.md` & skill `market-benchmark-and-parity`: Bắt buộc đối chuẩn 3 trục (Source Parity >=90% + tối thiểu 3 đối thủ thị trường + Gap-to-Beat) trước thiết kế và trước phát hành.
* 2 Project Cues mới (Cue #5 & #6) trong `scripts/bootstrap_orchestrator.ps1` và dự án `nextai-factory`.

### Changed
* `Docs/Design/DESIGN_SYSTEM.md` & skill `design-mode`: Xóa bỏ mặc định dark-mode lem nhem; chuyển sang **Light-First / Domain-Native**, bắt buộc nạp 4 Design Skills đã cài (`hallmark` + `sloplint --render`, `interface-design`, `impeccable`, `ui-ux-pro-max`) và Banana AI Image cho mọi ảnh thiếu/vỡ.
* `AGENTS.md`, `Docs/rules.md`, `game-app-reconstruction`, `software-product-delivery`, `adversary-qa-gate`, `scripts/verify.mjs`: Khóa Luật #25–#28 chống Single-Agent Collapse và nâng Agent 13 lên 10 cổng phản biện cứng.

## 2026-11-24 — Standardization to Development Workspace Standard V2.1.2 (Software & Game/App Only)
### Added
* Hệ thống tài liệu canonical đầy đủ theo Standard V2.1.2 (`README.md`, `Docs/rules.md`, `Docs/CAU_TRUC_THU_MUC.md`, `Docs/Architecture/overview.md`, `Docs/Agents/*`, `Docs/Workflows/*`, `Docs/Design/DESIGN_SYSTEM.md`, `Docs/Reconstruction/overview.md`).
* Hạ tầng governance machine-readable tại `.ai/` (`project.yaml`, `agents.yaml`, `state.json`, `locks.json`, `schemas/*`, `reconstruction/ledger.json` — `schema_version: "2.1.2"`).
* Bộ nhớ bền vững chuẩn mẫu mục 57 tại root: `PROJECT_ERROR.md` (`ERR-20261124-001`..`004`), `ACQUIREMENTS.md` (`ACQ-20261124-001`..`003`), cùng `UPDATETODOS.md`, `Tasksrequiring.md`, `PROJECT_MEMORY.md`, `TASK_LOG.md`, `.env.example`.
* Cổng phản biện đối kháng Agent 13 tại `PHAN-BIEN/` (`README_QUY_TRINH_PHAN_BIEN.md`, `SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json`, `AUDIT_SUMMARY.md`).
* Bộ công cụ Node.js zero-dependency chạy trực tiếp trên Node 20+: `scripts/verify.mjs` (+ `.sh`), `scripts/validate-project-memory.mjs` (+ `.sh`), `scripts/nextai-tools.mjs`.
* Thin tool adapters chuẩn tại `.agents/` và `.claude/` (`design-mode`, `software-product-delivery`, `game-app-reconstruction`, `adversary-qa-gate`).

### Changed
* Tập trung 100% phạm vi workspace vào **Phát triển Phần mềm & Tái dựng (Rea) Game/App** theo `Task.txt` và Standard V2.1.2 (14 vai trò chuẩn Agent 0 $\rightarrow$ Agent 13).
* Sửa `scripts/bootstrap_orchestrator.ps1`: đổi 2 lịch Cron từ `--kind orchestrator` sang `--kind worker` (chấm dứt hoàn toàn lỗi kẹt 12.774 lần `ERR-20261124-001`), cập nhật 4 Project Cues chuẩn Software/Game/App, nhận diện `ao.exe` linh hoạt và tự chọn harness `agy`.
* Nâng cấp `scripts/nextai-tools.mjs`: quét cổng trống Backend từ `3002..10000` (tránh `:3001` của `ao` daemon) và map chính xác từng loại Google AdMob Test Unit ID.
* Dọn sạch `SOURCE/nextai_web_game_portal.html` theo đúng phạm vi Web Game Portal NextAI.

### Removed
* Loại bỏ toàn bộ nhánh Video Reup / Social Media / Friends 34-Agent không thuộc phạm vi (`yeu_cau.txt`, `DO_SMART_THINGS.bat`, `TRUNG_TAM_CHI_HUY_1COMPANY.html`, `CONTEXT-WIKI/`, `content-monetization-factory`, `one_company_34_agents_runner.py`, `nextai_automation_tools.py`, và các JSON/inbox mẫu cũ).

## 2026-11-19 — Initial Bootstrap
### Added
* Khởi tạo repository `VAN-HANH` ban đầu và tích hợp tài liệu Meta-Standard V2.1.2 + `Task.txt`.
