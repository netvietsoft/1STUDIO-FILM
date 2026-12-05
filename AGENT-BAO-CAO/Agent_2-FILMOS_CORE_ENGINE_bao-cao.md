# BÁO CÁO KÝ DUYỆT — AGENT 2 (FILMOS CORE ENGINE ENGINEER)

- **Branch:** `feat/sop-v3-filmos-runtime`
- **Phạm vi nhiệm vụ:** SOP V3.0 Tasks **A02, A03, A04, A08** (`1STUDIO_FILM_PRODUCTION_SOP_V3.txt`)
- **Runtime:** Pure Node.js v20.20.2 ESM (`.mjs`) — **0 external npm packages**, **0 hardcoded drive paths**
- **Backward Compatibility:** Giữ nguyên 100% `TOOLS/FilmOS/Docs/Contracts/shot-manifest.schema.json` và `reference-asset.schema.json` (không sửa file v1)
- **Trạng thái kiểm định cục bộ:** **PASS** (14/14 ESM `node --check`, 12/12 smoke tests, real disk audit chạy thực tế trên `flow-pilot-ep01` & `bruno-ep01-full-3min`)

---

## 1. Danh mục Artifact đã tạo (15 file Core + 1 Báo cáo)

| # | Relative Path | Size | SHA-256 (prefix 16) | Task SOP V3 |
|---|---|---|---|---|
| 1 | `TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json` | 42,697 B | `66a955ba75ba32ea` | A02 |
| 2 | `TOOLS/FilmOS/runtime/contracts/id-mapper.mjs` | 9,495 B | `e374acd9560a97c9` | A02 |
| 3 | `TOOLS/FilmOS/runtime/contracts/validator.mjs` | 19,261 B | `1cca0a7328c879d4` | A02 |
| 4 | `TOOLS/FilmOS/runtime/contracts/index.mjs` | 138 B | `4afec7cd9aba913c` | A02 |
| 5 | `TOOLS/FilmOS/runtime/asset_registry/image-decoder.mjs` | 11,428 B | `fbe720eb6816c3c9` | A02 / A04 |
| 6 | `TOOLS/FilmOS/runtime/asset_registry/rights-ledger.mjs` | 7,191 B | `71b77b6474139cf3` | A02 / A04 |
| 7 | `TOOLS/FilmOS/runtime/asset_registry/index.mjs` | 16,414 B | `e9369a9f9a7110ea` | A02 |
| 8 | `TOOLS/FilmOS/runtime/world_state/index.mjs` | 26,125 B | `1672ee829c69a865` | A03 |
| 9 | `TOOLS/FilmOS/runtime/series_memory/index.mjs` | 22,508 B | `9e2b6af22ff7c2b8` | A03 / B04 |
| 10 | `TOOLS/FilmOS/runtime/gates/secret-guard.mjs` | 4,615 B | `3f27ad4a632d357f` | A04 |
| 11 | `TOOLS/FilmOS/runtime/gates/runtime-math.mjs` | 5,020 B | `6cd615be186d7622` | A04 / A08 |
| 12 | `TOOLS/FilmOS/runtime/gates/preprod-semantic.mjs` | 24,289 B | `e649240d534186fb` | A04 |
| 13 | `TOOLS/FilmOS/runtime/gates/index.mjs` | 22,699 B | `083ddbaba7e14b67` | A04 |
| 14 | `TOOLS/FilmOS/runtime/postprod/index.mjs` | 21,927 B | `51b0d387b4ba3c37` | A08 |
| 15 | `TOOLS/FilmOS/runtime/postprod/audit-pilots.mjs` | 15,618 B | `76604e753aaf20ca` | A08 |

---

## 2. Exported APIs theo từng phân hệ

### 2.1. Versioned V3 Schema & Contracts (`TOOLS/FilmOS/Docs/Contracts/v3/` & `runtime/contracts/`)
- **`contracts-v3.schema.json`**: JSON Schema Draft-07 `$defs` đầy đủ **24 contracts**:
  `ProjectBrief`, `SeriesCanon`, `CharacterAsset`, `LocationAsset`, `PropAsset`, `ReferenceAssetV3`, `ShotManifestV3`, `WorldStateSnapshot`, `RenderRequest`, `ProviderCapability`, `RenderJob`, `Take`, `QCResult`, `GateResult`, `Approval`, `CostEvent`, `Timeline`, `ReleaseManifest`, `FailureRecord`, `ExperienceRecord`, `SourceRecord`, `EvidenceRecord`, `KnowledgeClaim`, `RightsRecord`.
- **`id-mapper.mjs`**:
  - Constants: `ID_PATTERNS`, `ORG_ID_RE`, `WS_ID_RE`, `PRJ_ID_RE`, `EP_ID_RE`, `SQ_ID_RE`, `SC_ID_RE`, `BT_ID_RE`, `SH_ID_RE`, `TK_ID_RE`, `RND_ID_RE`, `AST_ID_RE`, `REF_ID_RE`, `CANONICAL_SHOT_RE`, `CANONICAL_TAKE_RE`, `CONTINUITY_REF_RE`, `LEGACY_SHOT_RE`.
  - Functions: `isValidId`, `formatCanonicalShotId`, `formatCanonicalTakeId`, `parseCanonicalShotId`, `parseCanonicalTakeId`, `legacyShotToCanonical`, `canonicalToLegacyShot`, `mapShotListWithUniqueCheck`.
- **`validator.mjs`**:
  - Constants: `SHA256_RE`, `FAILURE_CLASSES` (19 lớp `FC_*`), `GATE_VERDICTS`, `TAKE_STATES`, `TASK_STATES`, `RIGHTS_LAYERS`, `RIGHTS_STATUSES`, `CONTRACT_NAMES` (24 tên).
  - Functions: `loadV3SchemaBundle`, `canonicalizeJson`, `computeSha256Buffer`, `computeSha256String`, `computeSha256File`, `computeSha256Json`, `validateContract(typeName, data, opts)`.
- **`index.mjs`**: Re-export sạch toàn bộ `id-mapper.mjs` và `validator.mjs`.

### 2.2. Asset Registry, Binary Image Decoder & 7-Layer Rights (`runtime/asset_registry/`)
- **`image-decoder.mjs`**: `decodeImageBuffer(buf, opts)`, `decodeImageFile(filePath, opts)` — kiểm tra thật cấu trúc nhị phân PNG (signature + IHDR + IDAT + IEND), JPEG (SOI `FF D8` + SOF0/1/2 + EOI `FF D9`), WebP (`RIFF....WEBP` + VP8/VP8L/VP8X), ngưỡng tối thiểu `64x64` (trừ `allowSmallFixture: true`), trả `{ ok: false, error: 'INVALID_IMAGE_BINARY', mime: null, width: 0, height: 0 }` cho file giả 6KB random/text (`T02`).
- **`rights-ledger.mjs`**: `RIGHTS_LAYERS`, `RIGHTS_STATUSES`, `verifyAssetRights(rightsRecord, { usage, now, requiredLayers, territory })` — chặn fail-closed `UNKNOWN`, `EXPIRED`, `REVOKED`, thiếu `consent` cho giọng/mặt người thật, và chặn `RESEARCH_ONLY` trong `commercial`/`production` (`T19`).
- **`index.mjs`**: Class `AssetRegistry` với `registerAsset`, `approveAsset`, `rejectAsset`, `deprecateAsset`, `getAsset`, `getLatestVersion`, `resolveApprovedAsset`, `getApprovedAsset`, `recordDependency`, `listDependencies`, `listAssets`, `save` (atomic tmp+rename), `load`.

### 2.3. Film World State & Continuity Engine (`runtime/world_state/index.mjs`)
- Class `WorldStateEngine`:
  - `registerCharacter`, `registerLocation`, `registerProp`, `registerShot` (tách riêng `story_order`, `edit_order`, `generation_order`), `registerGate`, `getShot`, `getGate`, `getShotsByOrder('story'|'edit'|'generation')`.
  - `commitObservedState(shotId, takeRecord, observedState)`: chỉ cho phép commit khi `takeRecord.state === 'APPROVED'`; từ chối `REJECTED`/`DRAFT` với `{ ok: false, code: 'UNAPPROVED_TAKE_CANNOT_COMMIT_STATE' }`.
  - `checkCrossShotContinuity(prevShotId, nextShotId, observedOrPlannedStart, opts)`: kiểm tra character identity/count/costume, prop ownership/position/state (`T16`), location/lighting/time, screen direction/eyeline/axis; tôn trọng explicit approved transitions (`time_jump`, `flashback`, `scene_change`, `magic_transform` kèm `approved_change_reason`).
  - `invalidateOnAssetChange(assetId, newVersion, reason, opts)`: duyệt đồ thị phụ thuộc trực tiếp + bắc cầu (transitive BFS), đánh dấu `STALE` cho mọi shot & gate liên quan kèm audit log (`T17`), `auto_render_triggered: false`.

### 2.4. Series Canon & Narrative Memory (`runtime/series_memory/index.mjs`)
- Constants & Class: `SERIES_BIBLE_SECTIONS` (10 phần), `SeriesMemoryEngine`:
  - `setSeriesBibleSection`, `getSeriesBible`, `registerEpisode`, `getEpisode`, `releaseEpisode`.
  - `updateEpisodeCanon(episodeId, canonDelta, opts)`: bảo vệ tuyệt đối `released_snapshot` bất biến cho tập `RELEASED` (`RELEASED_SNAPSHOT_IMMUTABLE`), hỗ trợ `asNewRevision: true` tạo `canon_revision` mới mà giữ nguyên `snapshot_hash` gốc và mark `STALE` cho toàn bộ tập phụ thuộc chưa phát hành (`T22`).
  - `addOpenThread`, `resolveOpenThread`, `recordAudienceReveal`, `checkSpoilerLedger`, `checkContinuityAcrossEpisodes`.

### 2.5. Security Guard, Runtime Math, Semantic Pre-Prod & 9-Gate Engine (`runtime/gates/`)
- **`secret-guard.mjs`**: `scanAndRedactSecrets(payload)` — phát hiện & redact API keys (`sk-`, `AIza`, `ghp_`, `xoxb-`, `AKIA`), Bearer tokens, Cookie (`__Secure-`, `SID=`, `SAPISID=`), Private keys, PII email/phone, và chuỗi ADB/pairing cục bộ (`192.168.x.x:port`, `pairing ...`, `code 123456`) (`T20`).
- **`runtime-math.mjs`**: `computePlannedRuntime(timelineSegments, { targetDurationSec, tolerancePct, plannedAdditionsSec })` theo công thức `T_master = sum(usable_take_duration) - sum(video_overlap) + sum(planned_additions)` (`T24`).
- **`preprod-semantic.mjs`**: `CHAR_SUBPACKS`, `BG_REQUIRED_ANGLES`, `computePreprodManifestHash`, `verifyPreprodSemanticGate` — kiểm tra thực 6 Pack (decode ảnh nhị phân, anchors >= 3, 5 góc máy, start_frame bắt buộc theo shot `T03`, audio/rights/runtime, và Approval cryptographic hash + expiry `T04`).
- **`index.mjs`**: `GATE_DEFINITIONS`, `evaluateGate(gateId, context)`, `NineGateEngine` cho đủ 9 cổng `GATE_A_BRIEF` -> `GATE_I_RELEASE`.

### 2.6. Fail-Closed Post-Production Gate & Real Pilot Auditor (`runtime/postprod/`)
- **`index.mjs`**: `probeMediaFile`, `verifyPostprodAssemblyGate` — chặn thiếu shot (`T11`), chặn thiếu/corrupt/sai batch-project generation log (`T12`), chỉ chọn `selected_take_id` có `APPROVED` tuyệt đối không chọn theo dung lượng lớn hơn (`T13`), cô lập file thừa vào `ignored_stray_files` (`T14`), đối chiếu SHA-256 đĩa với cả `selectedTake` & `generationLog` (`T25`), kiểm toán runtime (`T24`).
- **`audit-pilots.mjs`**: `resolveStudioRoot`, `auditPilotEp01(studioRoot)`, `auditBrunoV2Master(studioRoot)`.

---

## 3. Kết quả Verification & Real Pilot Audit (Evidence thực tế)

### 3.1. Syntax, Schema & Hardcoded Path Scan
- `node --check` trên toàn bộ **14/14** file `.mjs`: **PASS (exit 0)**.
- `Select-String` quét hardcoded `E:\1studio` / `E:/1studio` trên toàn bộ 14 file runtime mới: **0 matches**.
- `contracts-v3.schema.json`: JSON hợp lệ, đủ **24/24** `$defs` hợp đồng SOP V3.0.

### 3.2. Smoke Suite (`12/12 PASS`)
1. `[PASS]` Schema bundle loads all 24 contract defs & canonical JSON SHA-256 is key-order independent
2. `[PASS]` ID mapper bidirectional + rejects duplicate shot mappings
3. `[PASS]` `validateContract` enforces Approval expiry and `manifest_hash` binding
4. `[PASS]` Image decoder validates PNG/JPEG/WebP and rejects 6KB fake binaries (`T02`)
5. `[PASS]` 7-layer rights ledger blocks `UNKNOWN`, `EXPIRED`, `REVOKED`, `RESEARCH_ONLY` in commercial, and missing human consent (`T19`)
6. `[PASS]` `AssetRegistry` enforces immutable versions, cryptographic approval, and approved-only production reads
7. `[PASS]` `WorldStateEngine` enforces approved-take commits, catches `T16` wand drift, respects transitions, cascades `STALE` (`T17`)
8. `[PASS]` `SeriesMemoryEngine` preserves released snapshots, marks unreleased episodes `STALE` (`T22`), and catches spoilers
9. `[PASS]` Secret guard catches secrets/PII/ADB pairing (`T20`) and Runtime Math enforces tolerance (`T24`)
10. `[PASS]` Preprod Semantic Gate covers `T01`, `T02`, `T03`, `T04` and full PASS; Gate I enforces `T19` & `T20`
11. `[PASS]` Postprod Assembly Gate passes exact `T11`/`T12`/`T13`/`T14`/`T24`/`T25` checks
12. `[PASS]` `auditPilotEp01` blocks 7/10 pilot and `auditBrunoV2Master` decodes all 26/26 real images

### 3.3. Kết quả chạy thực tế `node TOOLS/FilmOS/runtime/postprod/audit-pilots.mjs`
- **`PROJECTS/flow-pilot-ep01`:**
  - `expected_shots: 10`, `present_shots: 7`, `missing_shots: ["SHOT_003", "SHOT_004", "SHOT_009"]`
  - `legacy_report_stale_false_pass: true` (đã bắt quả tang báo cáo cũ ghi `ok: true` với 7/10 shot & 51.5s/80s)
  - `v3_gate_verdict: "BLOCKED"` (`MISSING_OR_CORRUPT_GENERATION_LOG`, `MISSING_REQUIRED_SHOT`, `RUNTIME_OUT_OF_TOLERANCE`)
  - `ignored_stray_files`: cô lập thành công 7 file `clips/RAW_001.mp4` .. `clips/RAW_007.mp4`
- **`PROJECTS/bruno-ep01-full-3min` (V2 Master):**
  - **Đạt thực tế trên đĩa:**
    - 26/26 ảnh Pre-Prod 6-Pack giải mã nhị phân JPEG hợp lệ (0 ảnh giả/lỗi)
    - 25/25 clip V2 (`SHOT_001.mp4`..`SHOT_025.mp4`) tồn tại trên đĩa (>50KB) và tính đủ SHA-256
    - Master MP4 tồn tại (`sha256:ea5ef68e24c6...`, `189.25s`, `-14.09 LUFS / -1.39 dBTP`, `fullStreamDecodeOk: true`)
    - Contact sheet `QC_V2_MASTER_3MIN_12FRAMES.jpg` giải mã hợp lệ (`1920x810 jpeg`)
  - **Hồ sơ quản trị V3 còn thiếu (báo cáo trung thực, `strict_v3_release_verdict: "BLOCKED"`):**
    1. Thiếu cryptographic `Approval` record gắn `manifest_hash` + `expires_at` (`preprod_lock.json` chỉ có `lockStatus: "LOCKED"` cũ).
    2. `v2_master/flow_queue_log.json` chưa có `take_id` và `output_sha256` cho từng shot (phục vụ đối soát `T25`).
    3. Chưa có `selected_takes.json` chốt `selected_take_id` dạng `APPROVED`.
    4. Chưa có 7-layer `RightsRecord` ledger & `ReleaseManifest` (Gate I).
    5. Thời lượng `189.25s` so với mục tiêu `180s` (`+5.14%` > `3%`) cần revision đã duyệt hoặc điều chỉnh tolerance.
    6. Pack 5 có 6 act-anchor keyframes; mapping `start_frame` từng shot cho 25/25 shot cần bổ sung ở `ShotManifestV3`.

---

*Ký xác nhận: Agent 2 — FilmOS Core Engine Engineer (`feat/sop-v3-filmos-runtime`)*
