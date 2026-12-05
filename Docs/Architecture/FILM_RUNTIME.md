# FILM RUNTIME ARCHITECTURE — Kiến Trúc Hệ Điều Hành Phim AI `1STUDIO-FILM V3.0`

> **Trạng thái tài liệu:** Bản thiết kế kiến trúc chuẩn cho `A02–A10` & `B01–B06` (`SPEC_ONLY` tại commit `3c82add` — `TOOLS/FilmOS/runtime/` chưa có mã nguồn trên đĩa).  
> **Mục tiêu:** Thiết kế rõ kiến trúc hai mặt phẳng cách ly (`Knowledge Plane` ≠ `Production Plane`), 9 runtime engines trong `TOOLS/FilmOS/runtime/`, 22 hợp đồng dữ liệu có phiên bản, tầng lưu trữ chống mất điện WAL/Journal + chỉ mục SQLite WAL FTS5, và tái sử dụng trọn vẹn `infra/studio-daemon/`.

---

## 1. Kiến Trúc Hai Mặt Phẳng Cách Ly (`Knowledge Plane` vs `Production Plane`)

```mermaid
flowchart TD
    subgraph KP["KNOWLEDGE PLANE (Tri thức phổ quát - Có Provenance & Rights)"]
        SRC["Sources: GitHub / HF / Docs / Media (Tier S-E)"]
        RG["7-Layer Rights & Provenance Gate (UNKNOWN = BLOCKED)"]
        DIST["Distillation Pipeline (Extract -> Claims -> Verify -> Eval)"]
        KB["Canonical KB (PROJECTS/ai-film-knowledge-base/ + registry/*.jsonl)"]
        FTS["SQLite WAL + FTS5 Hybrid Retrieval Index (ACL + Approved Only)"]
        MIR["Generated Harness Mirrors (.agents/ & .claude/ + SHA-256 CI)"]
        SRC --> RG --> DIST --> KB
        KB --> FTS
        KB --> MIR
    end

    subgraph PP["PRODUCTION PLANE (Dữ liệu dự án cách ly theo Workspace/Project)"]
        BRIEF["Stage 01-04: Brief, Script, 6-Pack Assets, ShotManifest"]
        AREG["1. asset_registry (SHA-256 + Approval Hash)"]
        WST["2. world_state (STORY != EDIT != GEN + Expected/Observed)"]
        COMP["3. compiler (ReferenceResolver + PromptCompiler + Capability Check)"]
        MG["6. money_gate (Estimate + Reserve + Signed Approval)"]
        ADP["4. adapters (Mock / Hardened FlowBridge / 2nd Provider)"]
        JREG["5. job_registry (Durable Queue + Idempotency + Reconcile)"]
        QC["7. qc (5-Layer Q1-Q5 + 19 FC_* + REVIEW on Unsure)"]
        POST["Post-Prod & Delivery (Selected Take Only + NLE + Gate H/I)"]
        SER["8. series_memory (11-Tier Canon + Open Threads + Snapshots)"]
        LRN["9. learning (Corpus v2 + FailureRecord + ExperienceRecord)"]

        BRIEF --> AREG
        BRIEF --> WST
        AREG --> COMP
        WST --> COMP
        COMP --> MG --> JREG --> ADP
        ADP --> QC
        QC -->|"APPROVED"| WST
        QC -->|"APPROVED"| POST
        QC -->|"FAIL/REVIEW"| LRN
        WST --> SER
        POST --> LRN
    end

    subgraph OPS["CONTROL & RECOVERY PLANE (Tái sử dụng hạ tầng hiện hữu)"]
        WD["infra/studio-daemon/watchdog-daemon.mjs (127.0.0.1:4789)"]
        JRN["journal-store.mjs (Atomic Write + doing_history.jsonl)"]
        AO["OrchestratorInc/agent-orchestrator (ao CLI + 7 Roles)"]
        WD --- JRN
        WD --- AO
    end

    FTS -->|"Retrieve Approved Rules/Recipes/Capabilities (Read-Only)"| COMP
    FTS -->|"Retrieve Failure Rules"| QC
    LRN -->|"Sanitized + Rights-Cleared Abstract Lessons Only (PR + Review)"| DIST
    WD -.->|"5-min Lease / Reconcile / Daily Diff (0 Auto-Spend)"| JREG
    WD -.->|"Incremental Research Queue"| SRC
```

### Quy Tắc Tường Lửa Giữa Hai Mặt Phẳng
1. **Chiều xuống (`Knowledge → Production`):** Chỉ truy xuất bản ghi ở trạng thái `APPROVED` / `VERIFIED_OFFICIAL`, lọc chặt theo `domain`, `medium`, `stage`, `provider/version`, `rights_status`, và `ACL`. Bản ghi `DRAFT`, `HYPOTHESIS`, `STALE`, `REVOKED` bị chặn mặc định.
2. **Chiều lên (`Production → Knowledge`):** Tài sản phim riêng (nhân vật, ảnh reference, giọng nói, video gốc, cookie/session, dữ liệu khách hàng) **tuyệt đối không tự chảy vào Knowledge Plane**. Chỉ bài học trừu tượng đã gỡ PII/secrets, sạch bản quyền và qua reviewer độc lập mới được đề xuất PR vào KB.

---

## 2. Chín Runtime Engines Trong `TOOLS/FilmOS/runtime/`

Tất cả 9 module viết bằng Node.js ESM/TypeScript strict (không phụ thuộc Redis/MySQL/R2 ở giai đoạn local), không hardcode đường dẫn `E:\1studio`, đọc `STUDIO_ROOT` & `ASSET_ROOT` từ cấu hình môi trường:

| # | Thư mục runtime | Trách nhiệm lõi & Quy tắc bất biến | Task triển khai |
| :-: | :--- | :--- | :---: |
| **1** | `TOOLS/FilmOS/runtime/asset_registry/` | Quản trị 6-Pack tài sản tiền kỳ (`CharacterAsset`, `LocationAsset`, `PropAsset`, `ReferenceAsset`), giải mã ảnh thật (magic bytes + dimensions), content-addressed SHA-256, chữ ký `Approval` gắn `manifest_sha256`, quyền sử dụng 7 lớp, và đồ thị phụ thuộc để đánh dấu `STALE` khi đổi asset (`T01–T04, T17, T19`). | `A02, A04` |
| **2** | `TOOLS/FilmOS/runtime/world_state/` | Film World State & Continuity Engine: tách tuyệt đối **`STORY ORDER ≠ EDIT ORDER ≠ GENERATION ORDER`**; lưu tách biệt `expected_state` (kịch bản) và `observed_state` (take đã duyệt); chỉ commit `observed_state` khi take đạt `APPROVED`; chặn nối khung hình vô hạn gây drift tích lũy bằng quy tắc quay về canonical anchor (`T16, T17`). | `A03` |
| **3** | `TOOLS/FilmOS/runtime/compiler/` | `ReferenceResolver` + `ModelRouter` + `PromptCompiler`: giải mã canonical `asset_id + version + sha256` sang slot provider, đối chiếu `CapabilityProfile` (`honored_dsl_fields` vs `aspirational_dsl_fields`), **cấm silent T2V fallback (`T05`)**, ánh xạ tất định `EPxxx_SQxxx_SCxxx_BTxxx_SHxxx <-> SHOT_NNN`, xuất `expected_ref_ids` + `RenderRequest` bất biến. | `A05` |
| **4** | `TOOLS/FilmOS/runtime/adapters/` | Cài đặt giao diện chuẩn `IProviderAdapter` 10 phương thức: `capabilities()`, `health()`, `estimate()`, `prepare()`, `submit(req, idempotencyKey)`, `status()`, `reconcile(idempotencyKey, meta)`, `cancel()`, `fetchResult()`, `normalizeError()`. Gồm 3 adapter MVP: **`MockDeterministicAdapter`** (test offline `S0`), **`FlowBridgeAdapter`** (gia cố `flow-bridge.js` với Origin allowlist + token + receipt `applied_ref_ids`), và **Adapter hợp pháp thứ 2** (`B01`). | `A05, A07, B01` |
| **5** | `TOOLS/FilmOS/runtime/job_registry/` | Hàng đợi bền `at-least-once` trên SQLite WAL với per-account lease fencing, `idempotency_key`, tách rạch ròi dedupe-on-submission ≠ retake chủ đích, xử lý **`SUBMIT_UNKNOWN` → `reconcile()`** chống nộp trùng khi crash/timeout, tích hợp Disk Circuit Breaker `flow_generation_hold.json`, và `TakeRegistry` khóa duy nhất `(project_id, shot_id, take_id, output_sha256)` (`T07, T08, T13, T21, T25`). | `A06, A08` |
| **6** | `TOOLS/FilmOS/runtime/money_gate/` | Cổng tài chính bắt buộc tại **executor cuối cùng** (chặn mọi CLI, MCP, HTTP, queue): tính `estimate`, kiểm `Approval` (khớp `approver + project + scope + provider + cap + expiry + manifest_hash`), đặt chỗ ngân sách (`remaining = authorized_cap - actual_spend - outstanding_reservations`), chốt chi phí thực khi reconcile, cách ly `--allow-draft-t2v` khỏi master, và từ chối (`BLOCKED`) nếu thiếu giá hoặc thiếu ngân sách (`T09, T10`). | `A06` |
| **7** | `TOOLS/FilmOS/runtime/qc/` | Động cơ kiểm định 5 tầng `Q1–Q5`: `ffprobe`/`ffmpeg` decode toàn file **fail-closed**, adaptive frame sampling + `Dynamic Divisor Tiling`, bộ kiểm âm thanh/BGM độc lập (`T15`), 19 mã `FC_*`, rubric 100 điểm, quy tắc **`UNCERTAIN -> REVIEW`** (`T18`), kiểm chứng cross-shot continuity (`T16`), quản lý calibration version & vô hiệu hóa khi đổi model (`T23`), và intake verdict `HUMAN_VERIFIED`. | `A09` |
| **8** | `TOOLS/FilmOS/runtime/series_memory/` | Quản trị phả hệ 11 tầng (`Organization → Workspace → Series → Season → Episode → Sequence → Scene → Beat → Shot → Take → Asset`), Series Bible 10 mục, Canon Register có `effective_story_time`, Open Threads Tracker, Recap/Spoiler Ledger, tính `Reuse_rate`, và cơ chế **immutable released episode snapshot** (`T22`). | `B04` |
| **9** | `TOOLS/FilmOS/runtime/learning/` | Nối sự kiện `corpus.jsonl` v2 (append-only, dedupe `event_id`, bổ sung `take_id`, `provider_job_id`, `output_sha256`, `applied_ref_ids`, `selected_take`, `actual_charge`), `FailureRecord`, `ExperienceRecord`, tách mẫu `synthetic: true` khỏi lỗi thực, và cầu chưng cất có lọc quyền sang Knowledge Plane. | `A09, C02` |

---

## 3. Hai Mươi Hai Hợp Đồng Dữ Liệu (`22 Data Contracts`)

Kế thừa và mở rộng có phiên bản (`versioned extensions/sidecars`) trên 2 schema nền đang có tại [TOOLS/FilmOS/Docs/Contracts/shot-manifest.schema.json](../../TOOLS/FilmOS/Docs/Contracts/shot-manifest.schema.json) và [reference-asset.schema.json](../../TOOLS/FilmOS/Docs/Contracts/reference-asset.schema.json) — **không đập bỏ hợp đồng cũ**:

| # | Contract Name | Mặt phẳng | Vai trò & Trường khóa bắt buộc | Kế thừa / Mới |
| :-: | :--- | :---: | :--- | :---: |
| 1 | `ProjectBrief` | Production | `project_id`, thể loại, đối tượng, ngôn ngữ, deliverables, `target_duration_sec`, `budget_cap`, `do_not_copy_ref` | `NEW` |
| 2 | `SeriesCanon` | Production | `series_id`, `season_id`, `canon_version`, facts + `effective_story_time`, `open_threads[]`, `spoiler_ledger[]`, `released_snapshot_hash` | `NEW` |
| 3 | `CharacterAsset` | Production | `character_id` (`CHAR_*`), `design_version`, `immutable_traits`, `mutable_traits`, `allowed_variants`, `wardrobe_ids`, `voice_id`, `stress_test_status` | `NEW` |
| 4 | `LocationAsset` | Production | `location_id` (`LOC_*`), `layout_map_ref`, `angles[5]`, `spatial_anchors[>=3]`, `lighting_motivation`, `time_weather` | `NEW` |
| 5 | `PropAsset` | Production | `prop_id` (`PROP_*`), `scale_ref`, `default_owner`, `allowed_states[]`, `reference_ids[]` | `NEW` |
| 6 | `ReferenceAsset` | Production | Kế thừa `reference-asset.schema.json` v1 + sidecar `rights_id`, `approval_id`, `decoded_width/height`, `sha256` bắt buộc | `EXTEND` |
| 7 | `ShotManifest` | Production | Kế thừa `shot-manifest.schema.json` `1.1.0-draft` + `season_id`, `story_order`, `edit_order`, `gen_order`, `state_in_hash`, `expected_state_out_hash`, `flow_alias` | `EXTEND` |
| 8 | `WorldStateSnapshot` | Production | `snapshot_id`, `story_time`, `state_kind` (`expected \| observed`), `characters[]`, `props[]`, `location_state`, `spatial_axis`, `commit_take_id` | `NEW` |
| 9 | `RenderRequest` | Production | Immutable: `request_id`, `project_id`, `shot_id`, `take_id`, `manifest_sha256`, `reference_bindings[]`, `provider_profile_id`, `mode`, `purpose` (`draft \| master`), `idempotency_key`, `approval_id` | `NEW` |
| 10 | `ProviderCapability` | Knowledge/Prod | `provider_id`, `model_id`, `version`, `transport`, `supported_modes`, `max_ref_count`, `accepted_ref_roles`, `honored_dsl_fields`, `aspirational_dsl_fields`, `commercial_status`, `verified_at`, `expires_at` | `EXTEND` (`provider-interface.md`) |
| 11 | `RenderJob` | Production | `job_id`, `request_id`, `provider_job_id`, `account_id`, `lease_id`, `state` (`RESERVED..SUBMIT_UNKNOWN..RENDERED`), `expected_ref_ids`, `applied_ref_ids`, `submit_at`, `finish_at` | `NEW` |
| 12 | `Take` | Production | `take_id`, `shot_id`, `job_id`, `purpose`, `output_uri`, `output_sha256`, `state` (`DRAFT_REQUESTED..APPROVED/REJECTED/NEEDS_HUMAN/STALE`), `is_selected` (chỉ `true` khi `APPROVED`) | `NEW` |
| 13 | `QCResult` | Production | `qc_id`, `take_id`, `output_sha256`, `policy_version`, `scorer{model,version,prompt_version,calibrated_at}`, `checks[]`, `findings[{fc_code,severity,time_range,expected,observed}]`, `axis_scores`, `decision` (`PASS\|FAIL\|REVIEW\|BLOCKED`), `verdict_origin` (`AUTO_SUGGESTED\|HUMAN_VERIFIED\|TEST_VERIFIED`) | `EXTEND` (`qc-failure-classes.md`) |
| 14 | `GateResult` | Production | `gate_id` (`A..I`), `status`, `evidence_refs[]`, `reason_codes[]`, `reviewer`, `timestamp`, `manifest_hash`, `policy_version` | `NEW` |
| 15 | `Approval` | Production | `approval_id`, `approver_actor`, `scope`, `target_manifest_sha256`, `allowed_providers[]`, `budget_cap`, `currency`, `issued_at`, `expires_at`, `revoked_at` | `NEW` |
| 16 | `CostEvent` | Production | `cost_event_id`, `event_type` (`ESTIMATE\|RESERVE\|SETTLE\|RELEASE\|ALLOC_OVERHEAD`), `project_id`, `shot_id`, `take_id`, `job_id`, `amount`, `currency`, `quote_date`, `cost_category` | `NEW` |
| 17 | `Timeline` | Production | `timeline_id`, `episode_id`, `fps_timebase`, `segments[{shot_id,selected_take_id,output_sha256,in_sec,out_sec,transition_in,overlap_sec}]`, `planned_additions[]`, `computed_duration_sec`, `tolerance_pct` | `NEW` |
| 18 | `ReleaseManifest` | Production | `release_id`, `episode_id`, `master_uri`, `master_sha256`, `stems[]`, `subtitles[]`, `rights_cleared`, `ai_disclosure`, `human_approval_id`, `package_checksums`, `publish_receipt` | `NEW` |
| 19 | `FailureRecord` | Learning | `failure_id`, `af_err_id`, `fc_code`, `project/shot/take`, `expected`, `observed`, `root_cause_status`, `retake_ladder_level`, `cost_delta`, `prevent_rule_id`, `regression_test_id`, `synthetic` | `NEW` |
| 20 | `ExperienceRecord` | Learning | `exp_id`, `project_id`, `shot_pattern`, `provider/version`, `first_pass`, `cost_actual`, `qc_outcome`, `audience_metrics`, `sanitized_for_kb` | `NEW` |
| 21 | `SourceRecord` & `EvidenceRecord` | Knowledge | `source_id`, `source_tier` (`S..E`), `canonical_url`, `commit_sha`, `content_hash`, `rights_id`, `review_due_at`; `evidence_id`, `locator`, `observation`, `redaction_state` | `NEW` (`registry/sources.jsonl`, `evidence.jsonl`) |
| 22 | `KnowledgeRecord` & `RightsRecord` | Knowledge | `claim_id`, `version`, `claim_type` (`policy\|empirical\|theory\|hypothesis`), `conditions`, `exceptions`, `status` (`DRAFT..APPROVED\|REVOKED`); `rights_id`, 7 lớp bản quyền (`L1..L7`), `rights_status` (`UNKNOWN..REVOKED`) | `NEW` (`registry/claims.jsonl`, `rights-registry.jsonl`) |

---

## 4. Lưu Trữ Chống Mất Điện (WAL/Journal), Chỉ Mục SQLite FTS5 & Kho Media Ngoài Git

### 4.1. Crash-Safe Persistence (`SQLite WAL` + Append-Only Journal — `T21`)
- **Production DB (mỗi workspace/project hoặc DB trung tâm local):** SQLite với cấu hình cứng:
  ```sql
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = FULL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  ```
- **Khóa toàn vẹn bắt buộc trong DB:**
  - `UNIQUE(project_id, shot_id, take_id, output_sha256)` chống ghi đè hoặc nhầm artifact.
  - `UNIQUE(idempotency_key)` trên bảng `render_jobs` chống submit trùng.
  - Partial unique index `UNIQUE(project_id, shot_id) WHERE is_selected = 1` đảm bảo mỗi shot chỉ có đúng **1** `selected_take_id` và ràng buộc `CHECK(is_selected = 0 OR state = 'APPROVED')`.
- **Append-Only Journal & Atomic Snapshots:** Tái sử dụng mẫu `atomicWriteJson` (`tmp → fsync → rename`) từ `infra/studio-daemon/journal-store.mjs` cho mọi manifest/lock xuất ra đĩa; mọi chuyển trạng thái job/cost/gate ghi dòng JSONL bất biến có `event_id` dedupe.

### 4.2. Chỉ Mục Tri Thức SQLite WAL `FTS5` (Knowledge Plane MVP)
- Đặt tại `PROJECTS/ai-film-knowledge-base/registry/kb_index.sqlite` (tái tạo hoàn toàn từ các file canonical `*.md`, `registry/*.jsonl`, `rules/*.yaml` — không commit file `.sqlite` nhị phân lên Git).
- Bảng ảo `FTS5` đánh chỉ mục `claim_id`, `domain`, `stage`, `medium`, `title`, `claim_text`, `conditions`, `exceptions`, nối khóa ngoại sang `sources`, `evidence`, `rights`.
- **Bộ lọc bắt buộc ở tầng truy vấn:** `WHERE status IN ('APPROVED','VERIFIED_OFFICIAL') AND rights_status != 'UNKNOWN' AND rights_status != 'REVOKED' AND acl_scope IN (:caller_scopes)`.
- **Vector index (pgvector/Qdrant):** Tùy chọn ở pha sau — chỉ bổ sung khi benchmark retrieval trên held-out eval chứng minh FTS5 + metadata filter chưa đủ độ chính xác.

### 4.3. Bố Cục Lưu Trữ Media Ngoài Git (`ASSET_ROOT`)
File nặng (video, khung hình 24fps, audio WAV, weights, private corpus) tuyệt đối không commit vào Git; lưu theo cấu trúc tương đối dưới biến cấu hình `ASSET_ROOT`:
```text
${ASSET_ROOT}/
  source_assets/      # Tài sản đầu vào đã kiểm quyền
  generated_assets/   # 6-Pack ảnh tiền kỳ & keyframes (đánh địa chỉ SHA-256)
  render_outputs/     # Toàn bộ raw takes (cả REJECTED làm evidence read-only)
  selected_takes/     # Symlink/bản sao bất biến của các take APPROVED
  masters/            # Mezzanine, master 1080p/4K, stems, NLE XML
  qc_evidence/        # Contact sheets Dynamic Divisor, frame crops, audio plots
  private_corpus/     # Corpus thực nghiệm & dữ liệu dự án có ACL
  backups/            # Bản sao lưu SQLite WAL + manifests có checksum
```

---

## 5. Tái Sử Dụng `infra/studio-daemon/` — Không Nhân Bản Watchdog

Thay vì tạo tiến trình giám sát thứ hai, toàn bộ nhịp vận hành tự động của `1STUDIO-FILM` cắm trực tiếp vào [infra/studio-daemon/watchdog-daemon.mjs](../../infra/studio-daemon/watchdog-daemon.mjs) (`127.0.0.1:4789`), [journal-store.mjs](../../infra/studio-daemon/journal-store.mjs), và lịch `ao automation --kind worker`:

| Nhịp chạy | Tác vụ được phép tự động (Read-Only / An Toàn) | Hành vi BỊ CẤM tuyệt đối |
| :--- | :--- | :--- |
| **Mỗi 5 phút** *(đã có sẵn `heartbeatIntervalMs: 300000`)* | Quét lease quá hạn, heartbeat `Flow Bridge :8765`, reconcile job `SUBMIT_UNKNOWN` với provider, phục hồi task read-only bị gián đoạn, ghi resume packet. | Cấm tự submit lệnh render trả phí, cấm retry mù khi đang có circuit breaker hold. |
| **Hằng ngày** | Quét diff nguồn tri thức ưu tiên được phép, quét sự cố mới trong `corpus.jsonl` / `FailureRecord`, kiểm tra `review_due_at` của `ProviderCapability` & `RightsRecord`, xếp vào hàng đợi nghiên cứu. | Cấm tự xuất bản tri thức vào KB `APPROVED`, cấm cào nguồn bị chặn anti-bot/DRM. |
| **Hằng tuần** | Chạy full regression `T01–T25` + kiểm tra SHA-256 mirror drift + tổng hợp Pareto lỗi & `Cost_per_approved_minute`, tạo PR đề xuất release phiên bản KB mới. | Cấm tự merge vào `main` hoặc tự hạ ngưỡng QC/gate. |
| **Hằng tháng** | Kiểm toán hết hạn bản quyền (`rights-registry.jsonl`), diễn tập sao lưu & khôi phục (`backup/restore drill`) SQLite WAL, đánh giá lại model thay thế. | Cấm tự mua gói cước/GPU/license mới. |
| **Event-driven** | Khi đổi model version (`T23`), đổi reference (`T17`), thu hồi quyền (`REVOKED`), chạm ngưỡng ngân sách, hoặc 2-strike fail → lập tức chuyển trạng thái `STALE/BLOCKED` và tạo thông báo escalate lên Chủ tịch Tony. | Cấm im lặng bỏ qua cảnh báo hoặc ghi đè snapshot tập đã phát hành (`T22`). |
