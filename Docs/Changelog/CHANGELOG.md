# CHANGELOG.md — NextAI Software & Game/App Reconstruction Workspace

> Product Changelog chuẩn theo **1Company V2.7.0** (trên nền **Development Workspace Standard V2.1.2**) & **FilmOS SOP V3.0 (Scale Gate S0)**.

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
