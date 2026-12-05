# MASTER PLAN V3 — Kế Hoạch Nâng Cấp `1STUDIO-FILM` (P0 / P1 / P2)

> **Task ID:** `A01` / `Phase 0` · **Baseline:** Commit `3c82add` (nhánh `feat/sop-v3-filmos-runtime`)  
> **Nguyên tắc tài chính mặc định:** **Ngân sách chi trả phí (Paid Budget) = `$0` / `0 credits` cho toàn bộ backlog** cho đến khi `S0` (`T01–T25`) PASS 100% và Chủ tịch Tony (Human Pin) ký phê duyệt ngân sách pilot cụ thể.  
> **Nguyên tắc kiến trúc:** Reuse Before Rebuild — không tạo repo thứ hai, không nhân bản daemon/watchdog, đẩy xây UI/CMS lớn (`C03`) xuống P2 sau khi 9 runtime engines ổn định.

---

## 1. Đồ Thị Phụ Thuộc Tổng Thể (`Dependency Graph`)

```mermaid
flowchart LR
    A01["A01: Inventory, Gap, ADR-001, Security Audit"]
    A02["A02: 22 Data Contracts, Migrations, Asset/KB Registry"]
    A03["A03: WorldState + Continuity + Stale Invalidation"]
    A04["A04: Gate C Semantic Preprod + Approval Hash"]
    A05["A05: ReferenceResolver + PromptCompiler + MockAdapter"]
    A06["A06: MoneyGate + Durable JobRegistry + Reconcile"]
    A07["A07: Hardened FlowBridgeAdapter + Ref Receipt"]
    A08["A08: TakeRegistry + Fail-Closed PostProd + EP01 Reg"]
    A09["A09: QC Engine Q1-Q5 + Corpus v2 + Human Review"]
    A10["A10: Scale Gate S0 (T01-T25) -> Human Pin -> S1"]

    B01["B01: Capability Registry + Benchmark + 2nd Adapter"]
    B02["B02: Story Cold-Read + Blocking/Previs"]
    B03["B03: Audio Spine + VI Voice/LipSync + Finishing"]
    B04["B04: Series Canon + Open Threads + Snapshots"]
    B05["B05: Rights Ledger + Economics + Release Pkg"]
    B06["B06: Pilots S2/S3/S4 + Calibrated QC"]

    C01["C01: Scale Gate S5 (10x3m) Parallel Budgeted"]
    C02["C02: Experience Distillation -> Rules/Skills/Router"]
    C03["C03: Web Studio UI & 10-Module CMS (F01-F14, M01-M10)"]
    C04["C04: ROI-Proven Fine-Tuning / Character LoRA"]

    A01 --> A02
    A02 --> A03
    A02 --> A04
    A02 --> A05
    A03 --> A06
    A04 --> A06
    A05 --> A06
    A05 --> A07
    A06 --> A07
    A06 --> A08
    A07 --> A08
    A03 --> A09
    A08 --> A09
    A09 --> A10

    A10 --> B01
    A10 --> B02
    A10 --> B03
    A10 --> B04
    A10 --> B05
    B01 --> B06
    B02 --> B06
    B03 --> B06
    B04 --> B06
    B05 --> B06

    B06 --> C01
    B06 --> C02
    B06 --> C03
    C02 --> C04
```

---

## 2. Ánh Xạ Vai Trò Agent (7 Nhóm Logic ↔ 14 Vai Trò Root ↔ 7 Daemon Roles ↔ 16 FilmOS Roles)

> **Quy tắc cứng (Chống nhân bản hệ điều phối):** 7 nhóm `A..G` dưới đây là **trách nhiệm logic**, KHÔNG tạo thêm tiến trình daemon hay công ty con mới. Toàn bộ chạy trên `infra/studio-daemon/` (`127.0.0.1:4789`, `studio-roles.config.json`) + `ao` CLI hiện hữu. Agent tạo hiện vật **không bao giờ tự duyệt** hiện vật của chính mình.

| Nhóm Logic (SOP V3.0 §02) | Trách nhiệm lõi trong xưởng phim | Ánh xạ 14 Agent Root (`.ai/agents.yaml`) | Ánh xạ 7 Vai Trò Daemon (`studio-roles.config.json`) | Ánh xạ 16 Agent FilmOS (`TOOLS/FilmOS/.ai/agents.yaml`) | Quyền phê duyệt / Veto |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Human Pin (Chủ tịch Tony)** | Duyệt tối cao: ADR, ngân sách trả phí, Cổng #1/#2/#3, phát hành thương mại, xử lý lịch sử Git | Chủ tịch Tony | Human Pin | Project Owner | **Quyền tối cao (Ký số Approval)** |
| **CEO / Executive Producer** | Điều phối pipeline, SLA, dependency, journal, báo cáo vòng, trình duyệt ngân sách | `Agent-0` (`orchestrator`) | `ceo-orchestrator` (`Agent-0`) | `agent-00` (`ORCHESTRATOR`) | Điều phối, **0 quyền tự chi tiền/tự duyệt** |
| **A. Research & Story** | Benchmark thị trường, KB chưng cất, biên kịch, cold-read, series canon, kiến trúc hệ thống | `Agent-1` (`architect`), `Agent-12` (`documentation`) | `architect-researcher` (`Station-1`) | `agent-01` (`ARCHITECT`), `agent-12` (`DOCUMENTATION`) | Soạn ADR/Spec/Script; không tự duyệt |
| **B. Director & Art** | Đạo diễn, quay phim, mỹ thuật, blocking, previs, 6-Pack tài sản tiền kỳ | `Agent-11` (`designer`) | `design-director` (`Station-2`) | `agent-13` (`DIRECTOR-SHOT-PLANNER`) | Đề xuất nghệ thuật; **không tự sửa code prod** |
| **C. Asset & Continuity** | Character/Location/Prop Registry, World State, Reference Binding, Stale Invalidation | `Agent-2` (`backend`), `Agent-4` (`integration-api`) | `backend-cms-devops` (`Station-3`) | `agent-14` (`PROMPT-REFERENCE-ENGINEER`), `agent-02` (`BACKEND`) | Vận hành sổ cái tài sản & state |
| **D. Production & Engineering** | Prompt Compiler, Provider Adapters, Job Queue, Money Gate, Flow Bridge, DevOps/Daemon | `Agent-2`, `Agent-4`, `Agent-5`, `Agent-10` (`devops`) | `backend-cms-devops` (`Station-3`) + `frontend-mobile-game` (`Station-4`, chỉ P2 UI) | `agent-02`, `agent-04`, `agent-10`, `agent-03`/`agent-11` (P2) | Code runtime/adapters; chặn tuyệt đối chi phí ngoài approval |
| **E. Post & Audio** | Dựng timeline, 3-bus audio spine, thoại Việt/lip-sync, color, VFX, NLE export | `Agent-3` (`frontend`), `Agent-2` (`backend` media scripts) | `frontend-mobile-game` (`Station-4`) | `agent-02`, `agent-14` | Dựng & xuất candidate; **chỉ ghép `selected_take_id` APPROVED** |
| **F. Independent QC** | QC 5 tầng (`Q1–Q5`), continuity audit, regression `T01–T25`, calibration/holdout, fix theo bug report | `Agent-6` (`tester`), `Agent-7` (`fixer`) | `qa-verifier-fixer` (`Station-5`) | `agent-06` (`TESTER`), `agent-07` (`FIXER`), `agent-15` (`QC-MEDIA`) | **Độc lập hoàn toàn**; Tester không sửa code prod, Fixer không sửa test |
| **G. Adversary & Commercial** | Phản biện đối kháng, bảo mật, bản quyền 7 lớp, đối soát tài chính/economics, release gate | `Agent-8` (`reviewer`), `Agent-9` (`security`), `Agent-13` (`adversary-auditor`) | `security-legal-auditor` (`Station-6`) | `agent-08` (`REVIEWER`), `agent-09` (`SECURITY`), `agent-05`/`agent-15` (Money Gate) | **Read-Only + Quyền Phủ Quyết (VETO)** |

---

## 3. Backlog Chi Tiết P0 — Foundation (`A01 → A10`)

> **Điều kiện bắt buộc P0:** Không mở rộng UI lớn hay render trả phí trước khi toàn bộ `A01–A10` đạt `S0 PASS` (`T01–T25`). Mọi ngân sách trả phí mặc định = **`$0`**.

| Task | Tên & Mục tiêu | Phân loại | Phụ thuộc | Owner / Reviewer | `files_allowed` | Nghiệm thu (`Txx` / Gate) | Ngân sách trả phí |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- | :-: |
| **A01** | **Inventory, Gap Analysis, Master Plan, Security Audit, ADR-001, SOP V3.0 & Runtime Blueprint** *(Khớp KD Phase 0)* | `NEW` (Docs) | — | Agent 1 / Agent 13 + Human Pin | `Docs/Knowledge/{INVENTORY,GAP_ANALYSIS,MASTER_PLAN_V3,SECURITY_AND_RIGHTS_AUDIT}.md`, `Docs/Decisions/ADR-001-film-production-profile.md`, `Docs/Workflows/FILM_PRODUCTION_SOP.md`, `Docs/Architecture/FILM_RUNTIME.md`, `AGENT-BAO-CAO/Agent_1-ARCHITECT_SOP_V3_bao-cao.md` | 8/8 tài liệu đúng fact `3c82add`, 0 secret thô, 0 link file-scheme cứng, ADR-001 trình Chủ tịch | `$0` |
| **A02** | **22 Data Contracts, Versioned Migrations, Canonical Asset/KB Registry & Mirror Sync CI** *(Khớp KD Phase 1)* | `EXTEND` (`TOOLS/FilmOS/Docs/Contracts/`, `PROJECTS/ai-film-knowledge-base/`) | `A01` | Agent 2 + Agent 1 / Agent 8 + Agent 13 | `TOOLS/FilmOS/Docs/Contracts/**`, `TOOLS/FilmOS/migrations/**`, `TOOLS/FilmOS/runtime/asset_registry/**`, `PROJECTS/ai-film-knowledge-base/registry/**`, `scripts/sync-kb-mirrors.mjs`, `TOOLS/FilmOS/tests/contracts/**` | Schema validator pass 22 contracts; sync KB `01..10` → mirrors 0 drift + SHA-256 manifest; SQLite WAL + FTS5 index MVP cho 3 nguồn đại diện; `T19, T20` | `$0` |
| **A03** | **Film World State Engine, Character/Location/Prop Registry & Stale Dependency Invalidation** | `NEW` (`TOOLS/FilmOS/runtime/world_state/`) | `A02` | Agent 2 / Agent 6 + Agent 13 | `TOOLS/FilmOS/runtime/world_state/**`, `TOOLS/FilmOS/runtime/asset_registry/**`, `TOOLS/FilmOS/tests/world_state/**` | Tách `STORY ≠ EDIT ≠ GEN ORDER`; tách `expected` vs `observed`; chỉ commit khi take `APPROVED`; `T16, T17` PASS | `$0` |
| **A04** | **Gate C Semantic Preprod + Image Decode + Approval Hash + Unified Runtime Formula** | `EXTEND` (`TOOLS/preprod-gate.cjs`) | `A02` | Agent 3 + Agent 2 / Agent 6 + Agent 13 | `TOOLS/preprod-gate.cjs`, `TOOLS/FilmOS/runtime/asset_registry/**`, `TOOLS/FilmOS/tests/preprod/**` | Decode ảnh thật, SHA-256 hash, coverage per character/location/shot, `Approval` record ký hash, hợp nhất công thức runtime động (bỏ lệch `7.35` vs `7.5`); `T01, T02, T03, T04, T17, T24` PASS | `$0` |
| **A05** | **ReferenceResolver, PromptCompiler, CapabilityProfile & MockDeterministicAdapter** | `NEW` (`TOOLS/FilmOS/runtime/compiler/`, `adapters/mock/`) | `A02` | Agent 3 / Agent 6 + Agent 8 | `TOOLS/FilmOS/runtime/compiler/**`, `TOOLS/FilmOS/runtime/adapters/**`, `TOOLS/FilmOS/tests/compiler/**` | Bind canonical `asset_id+version+sha256`; chặn vượt capability (`0` silent T2V); xuất `expected_ref_ids`/`applied_ref_ids`; deterministic ID mapping `EPxxx..SHxxx <-> SHOT_NNN`; `T05, T06` PASS | `$0` |
| **A06** | **MoneyGate (Final Executor Enforcement), Durable JobRegistry, Idempotency & Reconcile** | `NEW` + `EXTEND` (`TOOLS/flow-ctl.mjs`, `TOOLS/run-dual-turbo.mjs`, `infra/studio-daemon/`) | `A03, A04, A05` | Agent 2 / Agent 9 + Agent 13 | `TOOLS/FilmOS/runtime/money_gate/**`, `TOOLS/FilmOS/runtime/job_registry/**`, `TOOLS/flow-ctl.mjs`, `TOOLS/run-dual-turbo.mjs`, `infra/studio-daemon/**`, `TOOLS/FilmOS/tests/money_job/**` | Mọi entrypoint (CLI/MCP/HTTP/queue) qua MoneyGate; reservation `remaining = cap - actual - reserved`; cách ly `--allow-draft-t2v`; `SUBMIT_UNKNOWN` reconcile; `T07, T08, T09, T10, T21` PASS | `$0` |
| **A07** | **Hardened FlowBridgeAdapter (`flow-bridge.js` & Extension Transport) + Reference Receipt** | `EXTEND` (`TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `extension/`) | `A05, A06` | Agent 3 / Agent 9 + Agent 13 | `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/**`, `TOOLS/FilmOS/runtime/adapters/flow/**`, `TOOLS/FilmOS/tests/flow_adapter/**` | Đóng `ACAO: *` → origin allowlist + `X-Studio-Token`; allowlist `/download-url`; mở `referenceImages` + `projectId` trên MCP; ghi receipt `applied_ref_ids`; bỏ hardcode `E:\1studio\...`; contract tests PASS | `$0` *(test mock; test live Flow cần Human Pin)* |
| **A08** | **TakeRegistry + Fail-Closed PostProd Gate (Gate G/H) + Pilot EP01 Regression** | `EXTEND` (`TOOLS/preprod-gate.cjs`, `PROJECTS/flow-pilot-ep01/`, `PROJECTS/bruno-ep01-full-3min/`) | `A06, A07` | Agent 2 / Agent 6 + Agent 13 | `TOOLS/preprod-gate.cjs`, `TOOLS/FilmOS/runtime/job_registry/**`, `TOOLS/FilmOS/tests/postprod/**` | Đọc đúng `batches[].queue.items`; ghép 100% `selected_take_id` (`APPROVED`, bỏ chọn file nặng nhất); `ffprobe` fail-closed; đối chiếu `output_sha256` & timeline; regression `flow-pilot-ep01` (`003/004/009`); `T11, T12, T13, T14, T24, T25` PASS | `$0` |
| **A09** | **QC Engine 5 Tầng (`Q1–Q5`), 19 `FC_*`, Corpus v2 Lineage & Human Review Intake** | `NEW` (`TOOLS/FilmOS/runtime/qc/`, `learning/`) | `A03, A08` | Agent 2 + Agent 6 / Agent 13 | `TOOLS/FilmOS/runtime/qc/**`, `TOOLS/FilmOS/runtime/learning/**`, `TOOLS/FilmOS/tests/qc/**` | Bãi bỏ `"Unsure = PASS"` → `REVIEW`; audio BGM detector + ffprobe full-stream; `Dynamic Divisor Tiling`; corpus v2 join theo `(project_id, shot_id, take_id, output_sha256)`; `T15, T18, T23` PASS | `$0` |
| **A10** | **Chạy S0 Offline Full Suite (`T01–T25`) + Independent Audit + Đề Xuất Ngân Sách Pilot `S1`** | `NEW` (Verification) | `A09` | Agent 6 + Agent 13 / Human Pin | `TOOLS/FilmOS/tests/e2e_s0/**`, `AGENT-BAO-CAO/**`, `PHAN-BIEN/**` | `25/25` offline tests `T01–T25` PASS (`0` fake PASS, `0` credit); báo cáo độc lập Agent 13; lập đề xuất budget trình Chủ tịch phê duyệt mới mở `S1` (30–60s) | **`$0` ở S0** *(S1 chỉ chạy sau Human Pin ký)* |

---

## 4. Backlog P1 — Production Capability (`B01 → B06`, Chỉ Mở Sau Khi `A10 / S0` PASS)

| Task | Tên & Mục tiêu | Phân loại | Phụ thuộc | Owner / Reviewer | `files_allowed` | Nghiệm thu chính | Ngân sách |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- | :-: |
| **B01** | **Model Capability Registry + Benchmark Lab + Router v1 + Adapter Hợp Pháp Thứ 2** | `NEW` + `EXTEND` | `A10` | Agent 2 + Agent 3 / Agent 8 + Agent 9 | `PROJECTS/ai-film-knowledge-base/registry/model-capabilities.jsonl`, `TOOLS/FilmOS/runtime/adapters/**`, `TOOLS/FilmOS/benchmarks/**` | ≥ 2 adapter hợp pháp (Flow + 1 API/local GPU) vượt đủ contract tests; router rule-based; benchmark có protocol & cost thực | `$0` *(benchmark trả phí cần Human Pin)* |
| **B02** | **Story Factory: Cold-Read Độc Lập, Causal Beats, Acting/Shot Cards & 0-Credit Previs/Animatic** | `NEW` + `EXTEND` | `A10` | Agent 1 + Agent 11 / Agent 6 + Agent 13 | `TOOLS/FilmOS/runtime/story/**`, `PROJECTS/ai-film-knowledge-base/recipes/**`, `TOOLS/FilmOS/tests/story/**` | Gate B + Gate D tự động kiểm `audience_knowledge_ledger`, `canon_delta`, animatic duration match trước khi tốn credit | `$0` |
| **B03** | **Audio Spine Tách Lớp, Tiếng Việt Voice/Lip-Sync, Color Matching, VFX & NLE Export Chuẩn Hóa** | `EXTEND` (`local-post-produce-ep01-v2.mjs` → engine tái sử dụng) | `A10` | Agent 3 / Agent 6 + Agent 13 | `TOOLS/FilmOS/runtime/postprod/**`, `TOOLS/FilmOS/tests/postprod/**` | Tách logic khỏi script cục bộ Bruno; hỗ trợ profile delivery linh hoạt (không hardcode 24fps/-14 LUFS cho mọi nền tảng); xuất NLE XML + 3 stems + full decode check | `$0` |
| **B04** | **Series Memory Engine: Canon 10 Mục, Open Threads, Recap/Spoiler Ledger & Immutable Snapshots** | `NEW` (`TOOLS/FilmOS/runtime/series_memory/`) | `A10` | Agent 2 / Agent 6 + Agent 13 | `TOOLS/FilmOS/runtime/series_memory/**`, `TOOLS/FilmOS/tests/series/**` | `end_state(EP N-1) → start_state(EP N)`, `T22` (snapshot tập đã phát hành bất biến, tập nháp phụ thuộc tự đánh `STALE`), asset reuse tracking | `$0` |
| **B05** | **7-Layer Rights Ledger, Upstream Revalidation (59 Repo / 35+ HF), Economics Dashboard & Delivery Package** | `NEW` + `EXTEND` | `A10` | Agent 1 + Agent 9 / Agent 13 + Human Pin | `PROJECTS/ai-film-knowledge-base/registry/rights-registry.jsonl`, `sources.jsonl`, `TOOLS/FilmOS/runtime/delivery/**` | 100% tài sản thương mại có rights rõ ràng; `Cost_per_approved_minute` tính tự động; `ReleaseManifest` gắn hash + AI disclosure + backup checksum | `$0` |
| **B06** | **Pilots `S2` (180s) → `S3` (10 phút) → `S4` (3 tập liên tục) + Calibrated QC (≥ 50 Human Verdicts)** | `EXTEND` (Production Validation) | `B01..B05` | CEO + Full 7 Groups / Agent 13 + Human Pin | `PROJECTS/<pilot_series>/**`, `TOOLS/FilmOS/Docs/superpowers/research/corpus/**`, `AGENT-BAO-CAO/**` | Thu ≥ 50 human verdicts (30 cal / 20 blind split không rò); đo Precision/Recall + support từng `FC_*`; vượt tuần tự `S2 → S3 → S4` | **Theo Approval từng Pilot** |

---

## 5. Backlog P2 — Scale (`C01 → C04`, Chỉ Mở Sau Khi `S4` PASS)

| Task | Tên & Mục tiêu | Phân loại | Phụ thuộc | Owner / Reviewer | `files_allowed` | Nghiệm thu chính | Ngân sách |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- | :-: |
| **C01** | **Scale Gate `S5` (10 Tập × 3 Phút) — Scheduling Theo Ngân Sách & Sản Xuất Song Song Có Kiểm Soát** | `EXTEND` | `B06` | CEO + Watchdog / Agent 13 + Human Pin | `PROJECTS/<series_10ep>/**`, `infra/studio-daemon/**` | 10/10 tập đạt Gate H/I, `Reuse_rate >= 80%` (trên mẫu số đủ điều kiện), `Cost_per_approved_minute` giảm có bằng chứng so với baseline | **Theo Approval mùa phim** |
| **C02** | **Experience Distillation Loop → Rules / Skills (`S01–S24`) / Router Weights / 11 Datasets** | `EXTEND` (`PROJECTS/ai-film-knowledge-base/`) | `B06` | Agent 1 + Agent 2 / Agent 8 + Agent 13 | `PROJECTS/ai-film-knowledge-base/{knowledge,rules,recipes,datasets,evals,releases}/**`, `.agents/skills/**`, `.claude/skills/**` | 100% approved claims có `evidence_id` + rights; 0 data leakage giữa train/eval; rollback được version KB | `$0` |
| **C03** | **Web Film Studio UI & 10-Module CMS (`F01–F14`, `M01–M10`) Trên Dữ Liệu Đã Chứng Minh** | `NEW` (theo `PROJECTS/1studio-film-studio-spec/`) | `B06` | Agent 11 + Agent 2 + Agent 3 / Agent 6 + Agent 13 | `PROJECTS/1studio-film-studio/**` | Chỉ xây UI sau khi 9 runtime engines ổn định; đạt Light-First, `sloplint --render` 0 FAIL, 10/10 CMS module, Playwright/DevTools 0 lỗi | `$0` *(dev local)* |
| **C04** | **Fine-Tuning / Character LoRA Có ROI Định Lượng, Rights Sạch & Evaluation Holdout** | `NEW` (Conditional) | `C02` | Agent 2 + Agent 9 / Agent 13 + Human Pin | `TOOLS/FilmOS/benchmarks/lora/**`, `PROJECTS/<series>/lora/**` | Chỉ thực thi khi chứng minh vượt baseline RAG+Skills+Tools về chi phí/chất lượng; consent + license sạch; **cấm pretrain LLM từ đầu** | **Theo Approval ROI** |

---

## 6. Ma Trận 25 Bài Kiểm Thử Offline (`T01–T25`) & 6 Cổng Scale (`S0–S5`)

### 6.1. Bộ 25 Offline Acceptance Tests (`$0` Credit — Bắt Buộc 100% PASS Tại `S0`)

| Test ID | Kịch bản kiểm thử (Offline / Mock) | Kết quả bắt buộc | Task sở hữu | Hiện trạng tại `3c82add` |
| :-: | :--- | :--- | :-: | :---: |
| `T01` | Thiếu 1 trong 6 bộ tài sản nhân vật/bối cảnh | `Gate C` → `BLOCKED` | `A04` | `IMPLEMENTED_TESTED` *(cần test tự động)* |
| `T02` | File ảnh giả / byte rác `>= 5KB` mang đuôi `.png` | Decode/semantic gate → `FAIL / REVIEW` | `A04` | `FAIL` *(code hiện chỉ check size)* |
| `T03` | Thiếu start frame bắt buộc cho 1 shot trong manifest | `Gate C/E` → `BLOCKED` | `A04` | `FAIL` *(hiện chỉ cần `>= 1` file)* |
| `T04` | `lockStatus: "LOCKED"` nhưng thiếu `Approval` hoặc sai hash | `Gate C` → `BLOCKED` | `A04` | `FAIL` *(hiện tin chuỗi `LOCKED`)* |
| `T05` | Số lượng/vai trò ref vượt capability model | `Gate E` → `BLOCKED` (cấm silent T2V) | `A05` | `SPEC_ONLY` |
| `T06` | `expected_ref_ids` ≠ `applied_ref_ids` từ adapter receipt | `Gate E/F` → `BLOCKED / REVIEW` | `A05, A07` | `SPEC_ONLY` |
| `T07` | Provider timeout sau khi submit | Trạng thái `SUBMIT_UNKNOWN`; reconcile trước retry | `A06` | `SPEC_ONLY` |
| `T08` | Crash/restart worker hoặc daemon giữa phiên | Khôi phục job state, `0` submit trùng | `A06` | `SPEC_ONLY` *(cho job render)* |
| `T09` | Request vượt ngân sách hoặc thiếu approval ở CLI/MCP/HTTP/queue | `MoneyGate` → `BLOCKED` mọi entrypoint | `A06` | `SPEC_ONLY` |
| `T10` | Dùng cờ `--allow-draft-t2v` đưa take nháp vào master | `Gate G/H` → `BLOCKED` | `A06, A08` | `SPEC_ONLY` |
| `T11` | Thiếu `SHOT_003, 004, 009` trong pilot 10 shot (`flow-pilot-ep01`) | `Gate G` → `BLOCKED` (regression pilot) | `A08` | `IMPLEMENTED_TESTED` *(cần cố định vào test suite)* |
| `T12` | Log gen vắng mặt, corrupt JSON, hoặc sai batch/project | `Gate G` → `BLOCKED` (fail-closed) | `A08` | `FAIL` *(hiện fail-open `logSourcesChecked: []`)* |
| `T13` | Take 1 `APPROVED` nhỏ byte, Take 2 `REJECTED` lớn byte hơn | Chọn đúng **Take 1** | `A08` | `FAIL` *(hiện chọn `sz > prev.size`)* |
| `T14` | File video thừa nằm trong `clips/` nhưng ngoài `timeline_manifest` | Không ghép nhầm vào master | `A08` | `SPEC_ONLY` |
| `T15` | Prompt có `"no background music"` nhưng audio thực có nhạc nền | Audio QC gắn `FC_UNWANTED_BGM` | `A09` | `SPEC_ONLY` |
| `T16` | Đạo cụ/trạng thái giữa 2 shot liền kề mâu thuẫn (`WAND` đổi tay) | Continuity `FAIL / REVIEW` (`FC_PROP_CONTINUITY`) | `A03, A09` | `SPEC_ONLY` |
| `T17` | Sửa file reference sau khi đã duyệt | Tự động đánh `STALE` và hủy hiệu lực gate liên quan | `A03, A04` | `SPEC_ONLY` |
| `T18` | QC VLM/classifier không chắc chắn | Trả `REVIEW` (cấm auto-retake & cấm release) | `A09` | `FAIL` *(spec cũ ghi `"Unsure = PASS"`)* |
| `T19` | Tài sản thiếu license hoặc `rights_status = UNKNOWN` / thiếu consent | `Gate A/E/I` → `BLOCKED` (`FC_RIGHTS_UNKNOWN`) | `A02, B05` | `SPEC_ONLY` |
| `T20` | Metadata/báo cáo public chứa secret/cookie/PII | `Gate I` → `BLOCKED` và redact | `A02, A07` | `SPEC_ONLY` |
| `T21` | Mất điện/ngắt tiến trình giữa transaction DB/journal | Phục hồi nhất quán từ WAL/journal | `A06` | `SPEC_ONLY` *(cho SQLite runtime)* |
| `T22` | Sửa canon tập N-1: tập N chưa phát hành vs tập đã phát hành | Tập chưa phát hành → `STALE`; tập đã phát hành giữ snapshot bất biến | `B04` *(unit contract tại `A03`)* | `SPEC_ONLY` |
| `T23` | Đổi model/prompt version của QC scorer | Đánh dấu calibration không còn hiệu lực, yêu cầu kiểm lại | `A09` | `SPEC_ONLY` |
| `T24` | Tổng thời lượng thực `T_master` lệch ngoài tolerance (`±3%`) | `Gate G/H` → `BLOCKED` hoặc yêu cầu revision có duyệt | `A04, A08` | `SPEC_ONLY` |
| `T25` | Log gen ghi `success` nhưng `output_sha256` không khớp file trên đĩa | `Gate G` → `BLOCKED` (`FC_WRONG_TAKE`) | `A08` | `SPEC_ONLY` |

### 6.2. Lộ Trình 6 Cổng Scale (`S0 → S5` — Cấm Nhảy Cóc Khi Fail)

| Cổng | Phạm vi kiểm chứng | Yêu cầu đầu ra bắt buộc | Trạng thái hiện tại |
| :-: | :--- | :--- | :---: |
| **S0** | Offline contracts, Mock adapter, P0 (`A01–A10`) | `25/25` tests `T01–T25` PASS, `$0` chi phí, Agent 13 audit PASS | `NOT_RUN` *(đang ở `A01`)* |
| **S1** | Pilot `30–60s`, 2 nhân vật, 1 bối cảnh | Full QC `Q1–Q5`, `applied_ref_ids` receipt, actual cost ledger, duyệt Human Pin | `BLOCKED_BY_S0` |
| **S2** | Phim `180s`, nhiều cảnh, thoại tiếng Việt | 100% shot `APPROVED`, thời lượng đúng tolerance, full 1× blind playback | `BLOCKED_BY_S1` *(Bruno V2 chưa đủ governance V3)* |
| **S3** | Phim `10 phút` | Continuity nhiều hồi, nhịp kể chuyện, audio stems/NLE, đo `Cost_per_approved_minute` | `BLOCKED_BY_S2` |
| **S4** | `3 tập liên tục` cùng series | Cross-episode canon (`T22`), tái sử dụng tài sản, recovery test không trùng job | `BLOCKED_BY_S3` |
| **S5** | `10 tập × 3 phút` | Ổn định vận hành, `Reuse_rate >= 80%`, kinh tế thực & dữ liệu khán giả thật | `BLOCKED_BY_S4` |
