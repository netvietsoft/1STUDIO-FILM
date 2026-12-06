# Biên Bản Bàn Giao — Agent 1 (V3.2 Architect, Contracts, Preprod Unifier & Novel-to-Film Adaptation Engineer)

- **Ngày ký:** `2026-12-06` (`Asia/Ho_Chi_Minh`)
- **Nhánh:** `feat/v32-v33-hardening-vision-studio-novel`
- **Cơ sở kiểm toán đối chiếu:** `1STUDIO_FILM_KIEM_TRA_V3_1_1_3461194_2026-12-06.txt` (Mục C, D `D01`/`D07`, E Novel-to-Film, G `Q346-01`, I `F14` Preprod)
- **Phạm vi xác minh trung thực (`implementation_status`):** **`OFFLINE_VERIFIED`** (0 external npm packages, 0 hardcoded drive paths, $0 paid calls; `U19` live pilot & `SHOT_005` paid retake = `NOT_RUN`; `macos_support` = `NOT_TESTED`; `nle_import_status` = `XML_GENERATED_UNVERIFIED`)

---

## 1. Danh Mục Tệp Sở Hữu & Mã Băm SHA-256 (Tuân Thủ 100% `files_allowed`)

| Tệp | Loại | Kích thước (bytes) | SHA-256 |
| :--- | :---: | ---: | :--- |
| `TOOLS/film-core/contracts/index.mjs` | Sửa (`D01` + `adaptation-v1`) | `41198` | `54647dc04b799580f33207bc6e577f13b0f9c119404724279cb54e87dc3d5933` |
| `TOOLS/film-core/contracts/adaptation-v1.schema.json` | Mới (Draft-07) | `28559` | `3e8bb87e3fdbe49a63737542e0e38d237592d315a7591d8ba3a5025a78a7aef9` |
| `TOOLS/film-core/adaptation/index.mjs` | Mới (Novel-to-Film ESM) | `60541` | `01aac10a7ed237b3d4808f7fb2a4dd613911cf3f5bdd304d8df6edee2a209a78` |
| `TOOLS/preprod-gate.cjs` | Sửa (`D07` / `F14`) | `60029` | `b1df9b97ea5d84be81fc57620fbda7f1860eb3077800f0911a07ed15323a7442` |
| `Docs/Film/ADR-002-v31-film-core-and-sqlite.md` | Sửa (Đồng bộ V3.2/V3.3) | `34476` | `411fa261daf42eebe2d4189d66265cb009718972289e916f82f1d20695c19c00` |
| `Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md` | Sửa (Đồng bộ `D01–D10`) | `28939` | `f612f6ee28faf6fab92d892fc749bc1529c8be649f85f8f733c7dc06845bf267` |
| `Docs/Film/FILM_PROFILE_OPERATIONS.md` | Sửa (FFmpeg 7/8 & V3.2 CLI) | `21392` | `ea45a03ff1e9c970aada7f1696d186f94a8a2a7bac21f4e57203ef0016d1fe31` |

---

## 2. Tóm Tắt Kỹ Thuật 4 Hạng Mục Đã Hoàn Thành

### 2.1. `D01` (`Q346-01` CRITICAL) — Khóa Quyền N/A & Chống Che `FAIL` (`TOOLS/film-core/contracts/index.mjs`)
- **Rule 1 (FAIL/ERROR bất khả xâm phạm):** Trước mọi nhánh đánh giá `applicability: false`, nếu `check.verdict === 'FAIL'` thì luôn ghi `FAIL` (`exit_code: 2`, `FAIL_MASKED_AS_NA`, `FAIL_MASKED_AS_NA:<check_id>`) và giữ nguyên toàn bộ `reason_codes` con; nếu `execution_status === 'ERROR'` hoặc `PENDING`/`RUNNING` hoặc verdict bất lợi (`BLOCKED`/`REVIEW`/`STALE`) thì luôn ghi `BLOCKED` (`ERROR_MASKED_AS_NA` / `PENDING_MASKED_AS_NA` / `ADVERSE_VERDICT_MASKED_AS_NA`), không bao giờ lọt vào `not_applicable_checks` hay `seenCheckIds`.
- **Rule 2 (Authoritative N/A ONLY):** `aggregateVerdicts(checks, options)` hỗ trợ `allowedNaCheckIds` (`Set` hoặc `Array`), `strictAuthoritativeNa`, và `trustCheckPolicyAllowsNa` (cùng helper `computeAllowedNaCheckIds(policy, episodeManifest)` chỉ mở `semantic.dialogue_and_voice` khi manifest authoritative khai `audio_policy === 'silent_intentional'`). Khi chế độ authoritative bật (`allowedNaCheckIds` được truyền, `strictAuthoritativeNa === true`, hoặc `trustCheckPolicyAllowsNa === false`), cờ `check.policy_allows_na` bị bỏ qua hoàn toàn; N/A trái phép trả `BLOCKED` với `'UNAUTHORIZED_NA_OVERRIDE'` và **không** được cộng vào `seenCheckIds` (vẫn hiện trong `missing_required_checks`). Đồng thời tương thích trọn vẹn với unit test standalone `QA-04`.
- **Rule 3 (Bảo toàn bằng chứng & lý do):** Trả đủ `blocking_reasons[]` và `unauthorized_na_checks[]` mà không cắt bớt bất kỳ mã lỗi con nào.
- **Đăng ký `adaptation-v1`:** Bổ sung `adaptation-v1.schema.json` vào `V31_SCHEMA_FILES` và các alias `adaptation-v1`, `source-work`, `story-graph`, `adaptation-brief`, `season-plan`, `episode-plan`, `screenplay-pack`, `rebase-impact`, giữ `RUNTIME_ERROR_CODES.length === 14` và tương thích 100% với `scripts/verify.mjs --profile film`.

### 2.2. `D07` (`F14` Preprod Gap) — Giải Mã Pixel Thực Trong `TOOLS/preprod-gate.cjs`
- Thay thế bộ kiểm tra header cũ bằng `decodeImageBinary()` chuẩn đồng nhất 1-1 với `TOOLS/film-core/postprod/media-validator.mjs`:
  - **PNG:** Kiểm magic + `IHDR` + **IEEE 802.3 CRC32 trên mọi chunk** + giải nén thật `zlib.inflateSync` toàn bộ `IDAT` ghép + kiểm chính xác độ dài byte pixel (cả non-interlaced và Adam7) + filter byte từng dòng (`0..4`) + `IEND`.
  - **WebP:** Kiểm container `RIFF/WEBP`, **bắt buộc có chunk bitstream ảnh thật** (`VP8 ` với keyframe + sync `0x9D 0x01 0x2A`, `VP8L` với `0x2F`, hoặc `ANMF` chứa sub-chunk `VP8 `/`VP8L` hợp lệ — tuyệt đối không cho qua `VP8X`-only) + giải mã 1 frame pixel thật bằng FFmpeg (`-v error -xerror -i <file> -frames:v 1 ...`).
  - **JPEG:** Kiểm `SOI (FF D8)`, `SOF`, `SOS (FF DA)` kèm entropy scan bytes khác rỗng, và `EOI (FF D9)` + giải mã 1 frame pixel thật bằng FFmpeg.
  - **Fail-closed khi thiếu FFmpeg:** Nếu không tìm thấy/không chạy được FFmpeg -> trả `valid: false`, `blocked: true`, `toolMissing: true`, `verdict: 'BLOCKED'` (`code: 'TOOL_MISSING'`), không bao giờ cho qua WebP/JPEG giả.
- `verifyPreprodGate()` thu thập `invalidImages[]` & `blockedImages[]` trên cả 5 gói ảnh: khi phát hiện ảnh giả/lỗi trả `ok: false`, `verdict: 'FAIL'`, `exit_code: 2`, `code: 'PREPROD_INVALID_IMAGE_ASSET'`.

### 2.3. Novel-to-Film Offline Pipeline (`TOOLS/film-core/contracts/adaptation-v1.schema.json` & `TOOLS/film-core/adaptation/index.mjs`)
- Draft-07 schema `adaptation-v1.schema.json` đầy đủ `$defs`: `SourceWork`, `SourceRevision`, `SourceSpan`, `SourceWorkBundle`, `StoryGraph` (characters/aliases, assertions, events, `KnowledgeFact` tách `character_knowledge_at_story_time` vs `audience_knowledge_at_screen_order`, `source_coverage_pct`), `AdaptationBrief`, `AdaptationDecision`, `SeasonPlan`, `EpisodePlan`, `ScreenplayPack` (`fountain_text`, `scene_plans`, `shot_plans`, `adaptation_bindings`, `source_coverage`), và `SourceRebaseImpact`.
- 5 hàm thuần Node 20+ ESM xuất từ `TOOLS/film-core/adaptation/index.mjs`:
  1. `importSourceWork()` — nhập TXT/MD/JSON thành `SourceWork` + `SourceRevision` (SHA-256 UTF-8 chuẩn hóa) + `SourceSpan[]` chính xác từng offset ký tự (`char_start`/`char_end`) và `text_sha256`; **fail-closed `BLOCKED` (`exit 4`) nếu `rightsStatus` là `UNKNOWN` hoặc `REVOKED`**.
  2. `analyzeStoryGraph()` — trích nhân vật/aliases, assertions (dialogue/action/setting/revelation), chuỗi sự kiện `story_time_order`, `KnowledgeFact` tách tri thức nhân vật theo thời gian truyện vs khán giả theo thứ tự màn hình, và kiểm độ phủ `source_coverage_pct`.
  3. `planAdaptation()` — cưỡng chế `CLOSE | BALANCED | FREE` (**chế độ `CLOSE` chặn `BLOCKED` mọi `CUT` chưa `APPROVED` trên mandatory beat**), chia `SeasonPlan` & `EpisodePlan[]` kèm hồi (act breaks).
  4. `compileScreenplayAndShots()` — biên dịch chuẩn Fountain, `scene_plans[]`, `shot_plans[]` (rational FPS frame nguyên, `dialogue_required`, `audio_policy`, `visual_prompt_seed` kèm `no background music`), `adaptation_bindings[]`, và `source_coverage`.
  5. `computeSourceRebaseImpact()` — so sánh SHA-256 giữa revision cũ & mới, chỉ đánh dấu `STALE` các cảnh/shot gắn với span thay đổi/xóa mà bảo toàn `FRESH` cho các cảnh không liên quan.
- 100% đầu ra tự kiểm định qua `validateV31Contract('adaptation-v1', ...)` với `0` lỗi.

### 2.4. Đồng Bộ Tài Liệu Trung Thực (`Docs/Film/*.md`)
- Cập nhật `ADR-002-v31-film-core-and-sqlite.md`, `V31_BACKLOG_AND_MIGRATION_RUNBOOK.md`, và `FILM_PROFILE_OPERATIONS.md` phản ánh trung thực `D01–D10`, V3.2 Vision/Audio QC + 3-Bus Mixer + Novel-to-Film CLI (`source-import`, `story-analyze`, `adaptation-plan`, `screenplay-compile`), V3.3 Studio Web UI, thực tế CI GitHub Actions `3461194` (`FFmpeg 8.0.1`) vs yêu cầu reassert constant-FPS cho `xfade` trên `FFmpeg 7.1.5` (`D08`), và giữ nguyên khóa trung thực (`U19`/`SHOT_005` retake `NOT_RUN`, `macos_support: NOT_TESTED`, `nle_import_status: XML_GENERATED_UNVERIFIED`).

---

## 3. Bằng Chứng Kiểm Chứng Thực Tế (`$0` Offline)

1. **`node scripts/verify.mjs --profile film`:** **`12/12 PASS`**, `0` failures (`exit 0`; Node `v20.20.2`, Python `3.13.17` / SQLite `3.50.4`, FFmpeg `N-129410`, 0 CRITICAL leaks across 453 tracked text files, KB & Skill mirrors `IN_SYNC`).
2. **`node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs TOOLS/FilmOS/tests/security_hardening.test.mjs`:** **`50/50 PASS`**, `0 FAIL`, `0 SKIP` (`exit 0`, 10.6s).
3. **`node --test --test-name-pattern='PP-07' tests/film-core/postprod_series_cost_ops.test.mjs`:** **`PASS`** (`exit 0`).
4. **`node --test --test-name-pattern='QA-02|QA-03|QA-04|QA-05|QA-06|QA-07|QA-08|QA-09' tests/film-core/quality.test.mjs`:** **`11/11 PASS`**, `0 FAIL` (`QA-02`, `QA-04` standalone N/A checks, `QA-09` đều xanh).
5. **Standalone Probes (`os.tmpdir()`, đã dọn sạch sau chạy):**
   - **`D01`:** Unauthorized `applicability: false, policy_allows_na: true` với `allowedNaCheckIds: []` -> `BLOCKED` (`exit_code: 4`, `'UNAUTHORIZED_NA_OVERRIDE'`, `missing_required_checks: ['semantic.character_count']`); `computeAllowedNaCheckIds({}, { audio_policy: 'silent_intentional' })` -> `PASS` (`NOT_APPLICABLE: 1`); `verdict: 'FAIL'` + `applicability: false` + `policy_allows_na: true` -> **`FAIL` (`exit_code: 2`, `'FAIL_MASKED_AS_NA'`)** kể cả khi check có mặt trong `allowedNaCheckIds`; `execution_status: 'ERROR'` + `applicability: false` -> `BLOCKED` (`exit_code: 4`, `'ERROR_MASKED_AS_NA'`).
   - **`D07`:** Fake 6,000-byte `RIFF/WEBP/VP8X` rỗng bitstream tại đủ 11 vị trí asset -> `verifyPreprodGate` trả `ok: false`, `verdict: 'FAIL'`, `exit_code: 2`, `code: 'PREPROD_INVALID_IMAGE_ASSET'`, `invalidImages.length === 11` (`WEBP_MISSING_BITSTREAM`); fake header-only JPEG -> `FAIL` (`JPEG_EMPTY_SCAN_DATA`); corrupt CRC PNG -> `FAIL` (`PNG_INVALID_CRC`); thiếu FFmpeg -> `BLOCKED` (`toolMissing: true`, `TOOL_MISSING`); **26/26 JPEG thật** trong `PROJECTS/bruno-ep01-full-3min/assets/` giải mã `valid: true, pixelDecodeVerified: true` và `verifyPreprodGate('PROJECTS/bruno-ep01-full-3min')` trả `PASS` (`PREPROD_LOCKED_PASS`).
   - **Novel-to-Film E2E:** Rights `UNKNOWN`/`REVOKED` -> `BLOCKED` (`exit 4`); truyện ngắn 2 chương (6 spans) kiểm exact char offsets + JSON import; `StoryGraph` độ phủ `100%` + `3` `KnowledgeFact`; `CLOSE` mode chặn unapproved `CUT` mandatory beat (`ok: false`, `verdict: 'BLOCKED'`, `exit 4`); `BALANCED` mode tách `2` tập; `compileScreenplayAndShots` sinh Fountain + `3` cảnh + `4` shot (`mandatory_beats_covered_pct: 100`); `computeSourceRebaseImpact` sửa 1 đoạn (`sp_ch01_p002`) đánh `STALE` duy nhất `EP01_SC002` (`EP01_SC002_SH01`, `EP01_SC002_SH02`) và giữ nguyên `FRESH` cho `EP01_SC001` & `EP01_SC003` (`rebase_status: 'PARTIAL_REBASE_REQUIRED'`); 100% đầu ra PASS `validateV31Contract('adaptation-v1', ...)` (`0` errors).
