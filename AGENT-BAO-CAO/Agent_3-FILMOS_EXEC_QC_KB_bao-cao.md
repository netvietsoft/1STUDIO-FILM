# BÁO CÁO NGHIỆM THU AGENT 3 — FilmOS Execution, QC & Knowledge Distillation Factory MVP

- **Agent:** Agent 3 — FilmOS Execution, QC & Knowledge Factory Engineer
- **Branch:** `feat/sop-v3-filmos-runtime` (Base HEAD: `3c82add7bc109f3fe34e94d6eaf3e8986c5a63fd`)
- **Ngày hoàn tất:** `2026-12-05`
- **Phạm vi thực hiện:** Tasks **A05, A06, A07, A09** (`1STUDIO_FILM_PRODUCTION_SOP_V3.txt`) + **Knowledge Distillation Factory MVP** (`1STUDIO_FILM_KNOWLEDGE_DISTILLATION_FACTORY.txt`)
- **Trạng thái tuân thủ luật cứng:**
  - **0 external npm packages** — 100% Node.js v20.20.2 ESM built-ins (`node:fs`, `node:path`, `node:crypto`, `node:child_process`, `node:url`) + Python 3.13.17 stdlib `sqlite3` (WAL + FTS5).
  - **0 đường dẫn cứng máy cục bộ** (`HARDCODED_COUNT=0` trên toàn bộ 30 file code/registry).
  - **0 lệnh gen video trả phí**, **0 gọi Flow push/generate live**, **0 code vượt reCAPTCHA/anti-bot**.
  - **0 đụng chạm file của Agent 1 hoặc Agent 2** (`Docs/`, `runtime/contracts/`, `runtime/asset_registry/`, `runtime/world_state/`, `runtime/series_memory/`, `runtime/gates/`, `runtime/postprod/`).

---

## 1. Danh mục Module & Dữ liệu Đã Triển Khai (31 files)

### 1.1. Provider Capability Registry & Adapters (`TOOLS/FilmOS/runtime/adapters/`)
| File | Chức năng & Invariants đã khóa |
| :--- | :--- |
| `TOOLS/FilmOS/runtime/adapters/capability-registry.mjs` | `CapabilityRegistry` với 3 profile mặc định (`mock-deterministic-v1`, `google-flow-veo31-extension`, `local-ffmpeg-stub-v1`); `hasCapability()` tuyệt đối không ép `UNKNOWN`/`undefined` thành `true` (`CAPABILITY_UNKNOWN`); `rankProviders()` lọc Rights → Capabilities → Budget → Verified Metrics trước khi xếp hạng theo công thức SOP V3.0 `w_quality*quality + w_reliability*first_pass_rate - w_cost*normalized_cost - w_latency*normalized_latency`. |
| `TOOLS/FilmOS/runtime/adapters/mock-adapter.mjs` | `MockProviderAdapter` offline deterministic đủ 10 phương thức SOP V3.0 (`capabilities`, `health`, `estimate`, `prepare`, `submit`, `status`, `reconcile`, `cancel`, `fetchResult`, `normalizeError`) + fault injection cho `T05–T10`, `T15`, `T25` (`simulateTimeoutAfterSubmit`, `simulateRefMismatch`, `simulateHashMismatch`, `simulateRateLimit`, `simulateUnknownEstimate`, `simulateUnwantedBgm`) + durable ledger tùy chọn để test restart `T08`. |
| `TOOLS/FilmOS/runtime/adapters/flow-adapter.mjs` | `FlowBridgeAdapter` (Task A07) đủ 10 phương thức bọc `flow-bridge.js` v1.7.0 (`127.0.0.1:8765`, mặc định **`dryRun: true`**): `health()` kiểm tra `/health` + circuit-breaker `hold` (`BLOCKED`/`DEGRADED`); `prepare()` xác thực file ảnh thật trên đĩa + tính SHA-256 thật + ép `"no background music"` + sinh payload `preupload_assets` & `batchesByProject`; `submit()` khóa cứng nếu thiếu `money_gate_reservation_id` / `approval_id` hoặc `dryRun !== false`; `reconcile()` đối soát `/state` và `corpus.jsonl` trước khi cho retry. |
| `TOOLS/FilmOS/runtime/adapters/index.mjs` | Barrel export toàn bộ Registry & Adapters. |

### 1.2. Reference Resolver & Prompt Compiler (`TOOLS/FilmOS/runtime/compiler/`)
| File | Chức năng & Invariants đã khóa |
| :--- | :--- |
| `TOOLS/FilmOS/runtime/compiler/reference-resolver.mjs` | `resolveShotReferences()` chỉ phân giải canonical `asset_id + version` (không quét thư mục tùy tiện), kiểm `status === 'approved'`, khớp `project_id`, quyền hợp lệ (chặn `UNKNOWN`/`EXPIRED`/`REVOKED`), SHA-256 hợp lệ, đủ `required_roles`, đối chiếu `max_ref_count`/`accepted_ref_roles`/`supported_modes`/`start_end_support` (vượt ngưỡng → `BLOCKED`, `CAPABILITY_EXCEEDED`/`UNSUPPORTED_CAPABILITY`, `fallback_silent_forbidden: true` — giải `T05`, tuyệt đối không rơi về T2V ngầm). Xuất `verifyReferenceReceipt()` phát hiện thiếu ref hoặc lệch hash (`REFERENCE_RECEIPT_MISMATCH` — giải `T06`). |
| `TOOLS/FilmOS/runtime/compiler/prompt-compiler.mjs` | `compileRenderRequest()` biên dịch `RenderRequest` bất biến (`Object.freeze`) với `input_manifest_sha256`, `approval_id: null`, `state: 'BLOCKED_PENDING_APPROVAL'` + `lintPrompt()` bắt buộc `"no background music"` cho shot video trừ khi có ADR phê duyệt tường minh. |
| `TOOLS/FilmOS/runtime/compiler/index.mjs` | Barrel export Compiler. |

### 1.3. Money Gate & Economics Calculator (`TOOLS/FilmOS/runtime/money_gate/`)
| File | Chức năng & Invariants đã khóa |
| :--- | :--- |
| `TOOLS/FilmOS/runtime/money_gate/economics.mjs` | `computeProjectEconomics()` cộng đủ 11 khoản chi phí thực `C_total` (gồm cả `C_labor`, `C_hardware_electricity`, `C_retake`); khi `approved_master_seconds <= 0` trả `cost_per_approved_minute: null` với `status: 'NO_APPROVED_MASTER'` (không chia cho footage lỗi); tính `cost_per_approved_shot`, `first_pass_yield`, `retake_rate`, `reuse_rate`, `throughput_approved_min_per_hour`. |
| `TOOLS/FilmOS/runtime/money_gate/index.mjs` | `MoneyGate` (Task A06) áp cho mọi entrypoint (`cli`, `http`, `queue`, `adapter`, `mcp`): công thức `remaining = authorized_cap - actual_confirmed_spend - outstanding_reservations`; chặn `T09` (thiếu/hết hạn/sai scope/sai provider/sai manifest_hash approval, estimate unknown, vượt `budget_limit`/cap, đạt `takeLimit`); chặn `T10` (`DRAFT_FORBIDDEN_IN_MASTER` khi `purpose === 'draft'` hoặc `allow_draft_t2v === true` đi vào `master`); `settleReservation()` hoàn chênh lệch không double-count; `holdUnknownReservation()` giữ nguyên khóa tiền suốt trạng thái `SUBMIT_UNKNOWN`. |

### 1.4. Crash-Safe WAL Store & Durable Job/Take Registry (`TOOLS/FilmOS/runtime/job_registry/`)
| File | Chức năng & Invariants đã khóa |
| :--- | :--- |
| `TOOLS/FilmOS/runtime/job_registry/wal-store.mjs` | `CrashSafeWalStore`: `journal.jsonl` append-only mỗi dòng `{ seq, ts, tx_id, op, payload, sha256 }` gọi `fs.fsyncSync()`; checkpoint `snapshot.json` nguyên tử `tmp -> fsync -> rename`; `recover()` đọc snapshot hợp lệ, replay dòng đủ checksum, tự động cắt & cách ly dòng đuôi bị hỏng do mất điện giữa giao dịch vào `corrupted-tail.quarantine.jsonl` (giải `T21`) mà vẫn bảo toàn 100% giao dịch đã commit. |
| `TOOLS/FilmOS/runtime/job_registry/index.mjs` | `JobTakeRegistry`: đủ state machine Take + audit trail (`from`, `to`, `timestamp`, `actor`, `reason`, `artifact_hash`); lease fencing bằng monotonic `fence_token`; `submitWithIdempotency()` ghi `SUBMITTING` trước khi gọi adapter, timeout → `SUBMIT_UNKNOWN` + giữ `MoneyGate` reservation + chặn blind retry tới khi `reconcileJob()` xong (`T07`); phục hồi nguyên vẹn sau restart worker và chặn gửi trùng (`T08`); `selectTake()` chỉ chấp nhận take ở trạng thái `APPROVED` và khớp `output_sha256` (`T13`, `T25`). |

### 1.5. 5-Layer QC Engine, 19 `FC_*`, 100-Pt Rubric, Retake Ladder `L1–L7` & Calibration (`TOOLS/FilmOS/runtime/qc/`)
| File | Chức năng & Invariants đã khóa |
| :--- | :--- |
| `TOOLS/FilmOS/runtime/qc/failure-classes.mjs` | Đủ 19 mã lỗi `FC_*` chuẩn SOP V3.0 (`axis`, `severity`, `hardFail`, `defaultRetakeLevel`). |
| `TOOLS/FilmOS/runtime/qc/rubric.mjs` | Rubric 100 điểm (`15/20/20/15/10/10/10`); chuẩn hóa lại trọng số chỉ cho trục N/A có lý do (chặn N/A không lý do); Hard Fail phủ quyết điểm trung bình; `uncertain === true` hoặc độ tin cậy thấp → **`REVIEW`** (tuyệt đối không `PASS`, không auto-retake, không auto-release — giải `T18`); chỉ ứng viên `PASS` khi tổng `>= 85`, mọi trục `>= 70`, `0` hard fail và không `uncertain`. |
| `TOOLS/FilmOS/runtime/qc/retake-ladder.mjs` | Thang sửa `L1–L7`; luật dừng 2 lần cùng `failureClass` (`ESCALATE_STOP_REVIEW`, cấm reroll vô hạn); ngưỡng `takeLimit` (`ESCALATE_TAKE_LIMIT`); đánh dấu tường minh `paid: level >= 4` & `approval_required: level >= 4`. |
| `TOOLS/FilmOS/runtime/qc/calibration.mjs` | `CalibrationTracker` tính `precision`, `recall`, `f1`, `confusion_matrix { tp, fp, fn, tn }`, `support`, `abstain_rate`; `checkCalibrationValidity()` trả `RECALIBRATION_REQUIRED` + `auto_retake_allowed: false` ngay khi đổi `model` / `version` / `prompt_version` (`T23`); luôn khóa `autonomous_paid_spend_allowed: false`. |
| `TOOLS/FilmOS/runtime/qc/index.mjs` | `QCEngine` 5 tầng `Q1 Contract` → `Q2 Media` (hỗ trợ `ffprobe` thực + bắt lỗi nhạc nền thừa `FC_UNWANTED_BGM` cho `T15`) → `Q3 Semantic` → `Q4 Continuity` (`T16`) → `Q5 Creative/Commercial`, phân biệt rõ `AUTO_SUGGESTED`, `HUMAN_VERIFIED`, `TEST_VERIFIED`. |

### 1.6. Learning, Corpus Joiner & Failure Ledger (`TOOLS/FilmOS/runtime/learning/`)
| File | Chức năng & Invariants đã khóa |
| :--- | :--- |
| `TOOLS/FilmOS/runtime/learning/corpus-joiner.mjs` | Đọc `corpus.jsonl` append-only, chống trùng theo `event_id`, join generation+verdict theo khóa mạnh (`job_id`/`take_id`/`output_sha256`) hoặc `(batch, shot_label)` đơn trị; cách ly dòng legacy mơ hồ vào `quarantined[]` thay vì bịa nhãn. |
| `TOOLS/FilmOS/runtime/learning/failure-ledger.mjs` | Quản lý `FailureRecord` & `ExperienceRecord`; cô lập cứng `synthetic: true` khỏi metrics sản xuất; chỉ cho phép `RESOLVED` khi `regression_test_passed === true` VÀ `evidence_refs.length > 0`. |
| `TOOLS/FilmOS/runtime/learning/index.mjs` | Barrel export Learning. |

### 1.7. Knowledge Distillation Factory MVP (`PROJECTS/ai-film-knowledge-base/` & `TOOLS/film-knowledge/`)
| File | Vai trò |
| :--- | :--- |
| `PROJECTS/ai-film-knowledge-base/registry/sources.jsonl` | 6 nguồn chuẩn phân bậc `Tier S / A / C / D` kèm SHA-256 & commit thật (`0c2b4984...`, `3c82add7...`, `0ff5b5e5...`). |
| `PROJECTS/ai-film-knowledge-base/registry/evidence.jsonl` | 8 bản ghi bằng chứng có locator tương đối & SHA-256 thật. |
| `PROJECTS/ai-film-knowledge-base/registry/claims.jsonl` | 12 mệnh đề nguyên tử (`APPROVED`, `VERIFIED_STATIC`, `VERIFIED_EXPERIMENT`, `DRAFT`, `HYPOTHESIS`) kèm exceptions & `test_ids`. |
| `PROJECTS/ai-film-knowledge-base/registry/model-capabilities.jsonl` | 4 thẻ năng lực model có version, `verified_at`, `expires_at` và đánh dấu `UNKNOWN` trung thực. |
| `PROJECTS/ai-film-knowledge-base/registry/tool-registry.jsonl` | 6 công cụ nội bộ/vendored kèm provenance, commit, license, restrictions. |
| `PROJECTS/ai-film-knowledge-base/registry/rights-registry.jsonl` | 6 bản ghi bản quyền tách đủ 7 lớp (`code`, `weights`, `training_data`, `generated_output_terms`, `audio`, `ui_asset`, `trademark`). |
| `PROJECTS/ai-film-knowledge-base/registry/.gitignore` | Ignore `.kb_index.sqlite`, `-wal`, `-shm` không đẩy file nhị phân index lên Git. |
| `PROJECTS/ai-film-knowledge-base/rules/film-rules.json` | 10 quy tắc machine-readable `FILM-RULE-CONT-001`..`010`. |
| `PROJECTS/ai-film-knowledge-base/failures/af-err-crosswalk.json` | Bảng ánh xạ đầy đủ 19 mã `AF-ERR-83`..`AF-ERR-101` → `FC_*` → `T01..T25` → `L1..L7` → Gate SOP V3.0. |
| `TOOLS/film-knowledge/sync-skills.mjs` | Tính manifest SHA-256 cho canonical KB (`01..09_*.md`) & canonical skill (`.agents/skills/ai-film-director-1studio/`), kiểm drift sang `.agents/`, `.claude/` & `--global-plugin` (`--check` CI fail exit 1 khi có drift; `--sync` đồng bộ & ghi manifest). |
| `TOOLS/film-knowledge/validate-kb.mjs` | Kiểm định schema, provenance, duplicate ID/hash, stale expiry, revoked/unknown rights, chống hardcoded local path, và quét/cách ly **prompt injection** (`scanPromptInjection`, `stripPromptInjection`). |
| `TOOLS/film-knowledge/kb_index.py` | Python 3.13 `sqlite3` chế độ **WAL + FTS5** (`build` & `search`); `--scope production` lọc cứng `status IN ('APPROVED','VERIFIED_STATIC','VERIFIED_EXPERIMENT')`, loại `UNKNOWN`/`REVOKED`/`EXPIRED`/`RESEARCH_ONLY` và bản ghi `is_stale=1`. |

---

## 2. Kết Quả Kiểm Thử & Chạy Thực Tế (Evidence)

| Lệnh kiểm tra | Kết quả thực tế | Trạng thái |
| :--- | :--- | :---: |
| `node --check` (21 files `.mjs`) + `python -m py_compile kb_index.py` | `TOTAL_FILES_VERIFIED=30 FAILURES=0`, `HARDCODED_COUNT=0` | **PASS** |
| `node TOOLS/film-knowledge/validate-kb.mjs` | `ok=true sources=6 evidence=8 claims=12 models=4 tools=6 rights=6 rules=10 crosswalk=19 errors=0 warnings=0` (`EXIT=0`) | **PASS** |
| `python TOOLS/film-knowledge/kb_index.py build` | `ok=true`, `journal_mode="wal"`, `total_records=51`, `production_eligible_records=47` (`EXIT=0`) | **PASS** |
| `python TOOLS/film-knowledge/kb_index.py search --query "background music" --scope production` | Trả 3 kết quả hợp lệ (`FILM-K-0006`, `FILM-RULE-CONT-004`, `CROSSWALK::AF-ERR-83`), đều `production_eligible: true` (`EXIT=0`) | **PASS** |
| `python TOOLS/film-knowledge/kb_index.py search --query "Blender 360p" --scope production` vs `--scope research` | `--scope production` loại bỏ hoàn toàn `FILM-K-0010` (`HYPOTHESIS` + `RESEARCH_ONLY`); `--scope research` tìm thấy `FILM-K-0010` gắn nhãn `production_eligible: false` (`EXIT=0`) | **PASS** |
| `node TOOLS/film-knowledge/sync-skills.mjs --check` | **Phát hiện drift thật trong repo** (`status=DRIFT_DETECTED canonical=18 checks=27 drifted=4 missing=0`, `EXIT=1`): `01_BO_TRI_THUC_CHUNG_LAM_PHIM_AI.md` và `09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md` tại `.agents/` và `.claude/` đang cũ hơn bản canonical tại `PROJECTS/ai-film-knowledge-base/`. (Đã kiểm thử `--sync` trên sandbox cô lập: `drifted=0` sau sync.) | **VERIFIED (REAL DRIFT DETECTED)** |
| `node TOOLS/FilmOS/runtime/learning/corpus-joiner.mjs TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl` | `ok=true`, `total_lines=68`, `unique_events=68`, `duplicates_skipped=0`, `malformed_count=0`, `total_generations=68` (`sent: 59`, `error: 9`), `total_verdicts=0`, `distinct_batches=14`, `quarantined_count=0` (`EXIT=0`) | **PASS** |
| Offline Verification Suite (`verify_agent3.mjs` — 9 bộ kiểm thử tích hợp) | `ALL 9 SMOKE VERIFICATION SUITES PASSED!` (bao phủ `CapabilityRegistry`, `T05`, `T06`, `T07`, `T08`, `T09`, `T10`, `T13`, `T15`, `T16`, `T18`, `T19`, `T21`, `T23`, `T25`, `FlowBridgeAdapter`, `FailureLedger`, prompt-injection guard, sandbox `sync-skills`) | **PASS** |

---

## 3. Lưu Ý Bàn Giao Cho Agent 4 (QA) & Điều Phối Viên
1. **Skill Mirror Drift thật cần lệnh đồng bộ sau khi duyệt:** `sync-skills.mjs --check` đang báo đúng 4 file mirror bị lệch hash (`01_*.md` và `09_*.md` trong `.agents/` và `.claude/`). Agent 3 cố ý giữ nguyên không ghi đè `.agents/` và `.claude/` để chờ Điều phối viên / Agent tích hợp quyết định chạy `node TOOLS/film-knowledge/sync-skills.mjs --sync`.
2. **Tích hợp mở với Agent 2:** `resolveShotReferences` chấp nhận `assetRegistry` dạng `Map`, mảng, plain object, hoặc class có `.resolve(id, version)` / `.get(id, version)`; `QCEngine`, `JobTakeRegistry`, `MoneyGate`, `MockProviderAdapter`, và `FlowBridgeAdapter` đều dùng dependency injection sạch để Agent 4 chạy bộ regression đầy đủ `T01–T25`.

---
**Ký xác nhận:** `Agent 3 — FilmOS Execution, QC & Knowledge Factory Engineer` (`2026-12-05`)
