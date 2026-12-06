# BÁO CÁO NGHIỆM THU — AGENT 3 (V3.1.1 Quality, Postprod, Media & Series Hardening)

- **Agent:** Agent 3 — V3.1.1 Quality, Postprod, Media & Series Hardening Engineer
- **Ngày:** 2026-12-06 (Asia/Ho_Chi_Minh)
- **Nhánh:** `feat/v31-hardening-integration-f01-f14`
- **Phạm vi xử lý:** `F01`, `F02`, `F03`, `F10`, `F11`, `F12`, `F13`, `F14` (theo báo cáo `1STUDIO_FILM_KIEM_TRA_V3_1_7b54ab8_2026-12-06.txt` Mục 5, 6, 8 `R5–R7`, `R9–R12`)
- **Ràng buộc tuân thủ:** 0 external npm packages, 0 hardcoded `E:\` paths, 0 paid video generation, chỉ chỉnh sửa đúng 7 file source được cấp phép + file báo cáo này.

---

## 1. Tóm tắt Khắc phục 8 Lỗi (`F01`, `F02`, `F03`, `F10`, `F11`, `F12`, `F13`, `F14`)

### F01 — Chặn Input JSON Override Policy trên CLI (`TOOLS/film-core/quality/cli.mjs`)
- Loại bỏ hoàn toàn `payload.policy || polLoaded.policy`; luôn cưỡng chế `policy: polLoaded.policy` đọc từ file `--policy` (hoặc mặc định `pilot-1080p-v1.json`).
- Kiểm tra fail-closed ngay trước khi gọi `evaluateReleaseGate`:
  - Nếu `--input` JSON chứa `policy` khác canonical SHA-256 với `polLoaded.policy_hash` → trả ngay `verdict: 'FAIL'`, `exit_code: 2`, `code: 'POLICY_OVERRIDE_FORBIDDEN'`, `release_manifest: null`.
  - Nếu `--input` chứa `policy_hash` / `policyHash` hoặc `episodeManifest.policy_hash` lệch `polLoaded.policy_hash` → `FAIL` (exit `2`, `POLICY_HASH_MISMATCH`, `release_manifest: null`).
  - Nếu `--input` chứa `policy_version` / `policyVersion` lệch `polLoaded.policy_version` → `FAIL` (exit `2`, `POLICY_OVERRIDE_FORBIDDEN`, `release_manifest: null`).
- Luôn truyền `verifyArtifacts: true`, `baseDir`, và `studioRoot` từ `runReleaseCheckFromFile` vào `evaluateReleaseGate`.

### F02 — Ràng buộc Đầy đủ QA Provenance, Artifact Bytes & Per-Take Approval (`TOOLS/film-core/quality/release-gate.mjs`)
- **Strict QA Object Binding:** Mọi check trong `qaChecks` đều bị kiểm tra:
  - `episode_id` bắt buộc tồn tại và khớp tuyệt đối `episodeManifest.episode_id` (`QA_EPISODE_MISMATCH` → `BLOCKED`).
  - `policy_hash` bắt buộc hợp lệ 64-hex và khớp trusted `policyHash`, cùng `policy_version` nếu có (`QA_POLICY_MISMATCH` → `BLOCKED`).
  - Master-level checks (không có `shot_id`/`take_id`): `subject_hash`/`artifact_sha256` (hoặc `evidence[].sha256` khi không có explicit subject hash) phải khớp `masterArtifact.sha256` (`QA_SUBJECT_HASH_MISMATCH` → `BLOCKED`).
  - Shot/Take-level checks (có `shot_id` hoặc `take_id`): phải khớp đúng `selectedTake.take_id` trong `episodeManifest` và khớp `selectedTake.sha256` nếu có hash (`QA_TAKE_MISMATCH` → `BLOCKED`).
- **Freshness Provenance Fail-Closed:** Không còn mặc định `evidence_freshness = 'FRESH'`. Nếu thiếu cặp `priorQaRun` + `currentProvenance` VÀ không có đủ provenance xác minh trên từng QA check (`episode_id`, `policy_hash`, target hash/take, `detector_version`, `run_id`) → `evidence_freshness: 'STALE'`, `verdict: 'BLOCKED'`, `MISSING_FRESHNESS_PROVENANCE` / `STALE_QA_EVIDENCE`, `release_manifest: null`.
- **Real Artifact Resolution (`ArtifactResolver`):** Khi `verifyArtifacts === true` (mặc định qua CLI) hoặc `masterArtifact` có locator (`relative_path`, `local_path`, `logical_uri`, `artifact_uri`, `uri`, `file`), giải quyết bytes thật trên đĩa qua `ArtifactResolver` và kiểm tra SHA-256 thực; URI không tồn tại → `MASTER_ARTIFACT_UNRESOLVED`, sai hash → `ARTIFACT_HASH_MISMATCH` (`BLOCKED`, `release_manifest: null`). Cũng kiểm tra mọi selected take có locator trên đĩa.
- **Cấm mượn Master Approval cho Take:** Xóa bỏ hoàn toàn `fallbackApprovalId`. Mọi selected take `APPROVED` phải có `approval_event_id` riêng (`MISSING_TAKE_APPROVAL_EVENT_ID`), bị chặn nếu trùng `approval_id` của master (`TAKE_APPROVAL_BORROWED_MASTER_ID`), và đối chiếu chặt chẽ với `takeApprovals` / take-scoped `approvals` nếu được cung cấp (`TAKE_APPROVAL_BINDING_MISMATCH`).
- **Master Approval Binding:** `validateApprovalRecord` kiểm tra thêm `expectedPolicyHash` và `expectedEpisodeId` bên cạnh `expectedSubjectHash` (`subject_hash` / `target_hash`) và `expectedPolicyVersion`.

### F03 — Xác thực Trusted Human Session & Audio Hash cho Duyệt Nghe Thoại (`TOOLS/film-core/quality/checks/semantic.mjs`)
- `evaluateDialogueAndVoice` dùng chung `validateApprovalRecord` từ `../release-gate.mjs` với `allowInlineHumanSession: false`.
- Yêu cầu đồng thời:
  1. `trustedAuthContext` đã xác thực (`verified === true`) khớp `session_id` (tuyệt đối không tin các trường tự khai inline `actor_type: 'human'` + `auth_source: 'authenticated_human_session'`).
  2. Ràng buộc `audio_sha256` / `master_sha256` / `subject_hash` (và revision nếu có) với audio đang đánh giá; nếu có `audioPath`, kiểm tra file tồn tại trên đĩa và `sha256File(audioPath)` khớp tuyệt đối.
- Thiếu session xác thực hoặc thiếu/sai audio hash/bytes → giữ `verdict: 'REVIEW'`, `exit_code: 3`, `human_listening_verified: false` (không bao giờ trả `PASS`).

### F10 — Thực thi EDL Transition Thật & Trung thực Provenance Audio Buses (`TOOLS/film-core/postprod/render.mjs`)
- Kiểm tra `edl.transitions` trước khi render:
  - Các transition được hỗ trợ (`cut`/`hard_cut`, `cross_dissolve`/`dissolve`/`xfade`/`fade`, `fade_to_black`/`dip_to_black`): conform từng clip **kèm đúng pre/post handle frames** (`trim=start_frame:end_frame` & `atrim=start_sample:end_sample`), sau đó dựng đồ thị FFmpeg `filter_complex` với `xfade=transition=fade|fadeblack:duration=<durSec>:offset=<offsetSec>` và `acrossfade=d=<durSec>:c1=tri:c2=tri`, xuất đủ chính xác `edl.total_frames` và pixels pha trộn thật.
  - Bất kỳ transition không hỗ trợ nào (ví dụ `smoke_xfade`, `wipe`, `baked: true`) → fail-closed ngay `verdict: 'BLOCKED'`, `exit_code: 4`, `code: 'UNSUPPORTED_EDL_TRANSITION'`, `ok: false`.
- **Audio Bus Provenance trung thực:** Hỗ trợ `audioStems` đầu vào nếu có stem tách thật; khi không có stem riêng cho Ambience/Music, khai báo tường minh `stems_separated: false` và:
  - `Bus1_Dialogue: 'extracted_from_master_unseparated'`
  - `Bus2_Ambience: 'generated_silence_placeholder_no_stem'`
  - `Bus3_Music: 'generated_silence_placeholder_no_stem'`
  - `FINAL_REFERENCE_MIX: 'extracted_from_master_reference_mix'`

### F11 — Đồng nhất Source Path / Trim / Total Frames / Hash giữa Render, NLE XML & Relink Manifest (`TOOLS/film-core/postprod/render.mjs`, `TOOLS/film-core/postprod/nle-export.mjs`)
- Hỗ trợ tường minh `nleSourceMode = 'conformed' | 'original'` (mặc định `'conformed'`):
  - `'conformed'`: probe frame count thật bằng `ffprobe` và tính SHA-256 thật của từng file conformed trên đĩa; rebase `source_in_frame = pre_handle_frames`, `source_out_frame = pre_handle_frames + duration_frames`, `source_total_frames = conformed_total_frames`, `source_artifact_sha256 = conformed_sha256`. Đảm bảo `0 <= in < out <= total`, đủ handle, và relink hash khớp 100% file conformed trên đĩa.
  - `'original'`: giữ nguyên `artifact_path`, `source_in_frame`, `source_out_frame`, `source_total_frames`, và `source_artifact_sha256` gốc.
- Trong `nle-export.mjs`, bổ sung kiểm tra fail-closed trước khi xuất XML:
  - Bounds & handle check → `FAIL` (exit `2`, `NLE_SOURCE_TRIM_OUT_OF_BOUNDS`).
  - Hash check đối chiếu `artifact_path` trên đĩa với `source_artifact_sha256`/`source_sha256` (`verifySourceHashes !== false`) → `FAIL` (exit `2`, `NLE_SOURCE_HASH_MISMATCH`).

### F12 — Tổng hợp Verdict Fail-Closed trong `render.mjs` (`TOOLS/film-core/postprod/render.mjs`)
- Thay biểu thức lỗi `masterValidation.verdict === 'PASS' && nleRes.ok ? 'PASS' : (masterValidation.verdict || 'FAIL')` bằng `aggregateVerdicts([masterVerdict, nleVerdict])` theo thứ tự ưu tiên chặt `FAIL > BLOCKED > REVIEW > PASS`.
- Khi `nleRes.ok === false` (ví dụ `targetNle: 'invalid_target'`), `conformAndRenderLocal` trả `ok: false`, `verdict: 'FAIL'`, `exit_code: 2`, `code: 'UNSUPPORTED_TARGET_NLE'`, `nle_package: null`.

### F13 — Atomic SQLite `BEGIN IMMEDIATE` Compare-And-Swap (`TOOLS/film-core/series/index.mjs`)
- Xóa bỏ hoàn toàn `INSERT OR REPLACE` trong `SeriesManager`.
- Chuyển `updateEpisode`, `updateSeriesCanon`, `promoteCandidateToApproved`, `createSeries`, và `createEpisode` sang giao dịch SQLite `BEGIN IMMEDIATE` nguyên tử qua `this.db.tx([...])`:
  - Sử dụng `mode: 'assert_sql'` (với cột `AS ok`, `actual_revision`, `actual_status`) + `mode: 'run_assert_changes'` (`expected_changes: 1`) trong CÙNG 1 transaction:
    - `updateEpisode`: kiểm `episode_manifests` khớp `manifest_revision = expected_revision` (và `status != 'RELEASED'`) rồi `UPDATE ... SET manifest_revision = ? ... WHERE episode_id = ? AND manifest_revision = ?`.
    - `updateSeriesCanon`: kiểm `series_canon` khớp `canon_revision` & `optimistic_revision` rồi `INSERT INTO series_canon` (giữ nguyên lịch sử canon và chặn race).
    - `promoteCandidateToApproved`: kiểm `series_canon` khớp `optimistic_revision` rồi `UPDATE ... WHERE series_id = ? AND canon_revision = ? AND optimistic_revision = ?`.
- Khi `assert_sql` hoặc `run_assert_changes` fail (do instance khác hoặc OS process khác đã cập nhật SQLite), lập tức re-hydrate `this.state` sạch từ SQLite (đặt lại map tránh nhân đôi `canon_history`) và trả `{ ok: false, code: 'REVISION_CONFLICT', expected_revision, actual_revision }`.

### F14 — Giải mã Bitstream & Pixels Thật cho WebP và JPEG (`TOOLS/film-core/postprod/media-validator.mjs`)
- **WebP:** Kiểm tra kích thước RIFF container, duyệt toàn bộ chunks; **không bao giờ** trả `valid: true` chỉ từ `VP8X`. Bắt buộc phải có chunk payload ảnh thật (`VP8 ` với keyframe + sync `0x9D 0x01 0x2A`, `VP8L` với signature `0x2F`, hoặc `ANMF` chứa sub-chunk `VP8 `/`VP8L` hợp lệ) — thiếu sẽ fail-closed `WEBP_MISSING_BITSTREAM` (exit `2`).
- **JPEG:** Kiểm tra `SOI` (`FF D8`), `SOF`, `SOS` (`FF DA`), dữ liệu scan không rỗng giữa `SOS` và `EOI` (`JPEG_EMPTY_SCAN_DATA`), và `EOI` (`FF D9`).
- **Real 1-frame Pixel Decode via FFmpeg:** Chạy `ffmpeg -hide_banner -v error -xerror -i <file> -frames:v 1 -vf scale=2:2,format=rgb24 -f rawvideo -pix_fmt rgb24 pipe:1` xác nhận giải mã được pixel thật cho cả WebP và JPEG; lỗi decode trả `FAIL` (exit `2`, `WEBP_DECODE_FAILED` / `JPEG_DECODE_FAILED`).

---

## 2. SHA-256 Toàn vẹn Các File Đã Chỉnh sửa (0 Hardcoded `E:\`)

| File | SHA-256 | Hardcoded `E:\` / `E:/` |
| --- | --- | --- |
| `TOOLS/film-core/quality/cli.mjs` | `ad6cf610135fd386deff9fb9e395b750dd6427d2e385edc18a5a474dc5072a27` | 0 |
| `TOOLS/film-core/quality/release-gate.mjs` | `65cbdfd42261a5793ddb13e9cea79dae79225bddb51935e5076868af73e01da5` | 0 |
| `TOOLS/film-core/quality/checks/semantic.mjs` | `57158ac641883824f4c6353a6aaa5151186045f28fc325d7fffa684a727a4b69` | 0 |
| `TOOLS/film-core/postprod/render.mjs` | `605df60e0a7f83130721379c1ffb7fe94785a76343bd0fd69cfd2289b127cf3c` | 0 |
| `TOOLS/film-core/postprod/nle-export.mjs` | `4c7c4439108634adb4b0cedb781ded8ad91e66fbae7eeb748235b46b73558cbd` | 0 |
| `TOOLS/film-core/postprod/media-validator.mjs` | `b50c3fe4bd190685496d8b905e30551d92995ce37798b15e7bab4695fe9ba88d` | 0 |
| `TOOLS/film-core/series/index.mjs` | `8203910b574cd75353423a70fa1fac4eed9c5535eb28795e1f23a4a4d4d73e6b` | 0 |

---

## 3. Bằng chứng Kiểm thử Độc lập (`os.tmpdir()`, dọn sạch sau khi chạy)

Tất cả 8/8 nhóm lỗi đã được chạy xác minh trực tiếp bằng FFmpeg 2026-11-30, Node.js v20.20.2 và Python 3.13.17 SQLite WAL:

```json
{
  "ok": true,
  "all_8_findings_verified": true,
  "summary": {
    "F01": {
      "status": "PASS",
      "quality_cli_exit": 2,
      "film_core_cli_exit": 2,
      "code": "POLICY_OVERRIDE_FORBIDDEN",
      "release_manifest": null
    },
    "F02": {
      "status": "PASS",
      "positive_cli_exit": 0,
      "blocked_cases_verified": [
        "QA_EPISODE_MISMATCH",
        "QA_POLICY_MISMATCH",
        "QA_SUBJECT_HASH_MISMATCH",
        "QA_TAKE_MISMATCH",
        "MISSING_FRESHNESS_PROVENANCE",
        "MASTER_ARTIFACT_UNRESOLVED",
        "MISSING_TAKE_APPROVAL_EVENT_ID",
        "TAKE_APPROVAL_BORROWED_MASTER_ID"
      ]
    },
    "F03": {
      "status": "PASS",
      "self_asserted_verdict": "REVIEW",
      "wrong_hash_verdict": "REVIEW",
      "missing_audio_verdict": "REVIEW",
      "verified_session_verdict": "PASS"
    },
    "F10": {
      "status": "PASS",
      "nb_frames": 96,
      "pixels": {
        "f10": [251, 0, 0],
        "f44": [208, 0, 36],
        "f47": [145, 0, 103],
        "f48": [125, 0, 124],
        "f50": [83, 0, 167],
        "f80": [0, 0, 252]
      },
      "unsupported_transition_code": "UNSUPPORTED_EDL_TRANSITION",
      "stems_separated": false,
      "bus_provenance": {
        "Bus1_Dialogue": "extracted_from_master_unseparated",
        "Bus2_Ambience": "generated_silence_placeholder_no_stem",
        "Bus3_Music": "generated_silence_placeholder_no_stem",
        "FINAL_REFERENCE_MIX": "extracted_from_master_reference_mix"
      }
    },
    "F11": {
      "status": "PASS",
      "conformed_clip0": { "in": 0, "out": 48, "total": 54, "hash_matched": true },
      "conformed_clip1": { "in": 6, "out": 54, "total": 54, "hash_matched": true },
      "original_mode_verified": true,
      "out_of_bounds_code": "NLE_SOURCE_TRIM_OUT_OF_BOUNDS",
      "hash_mismatch_code": "NLE_SOURCE_HASH_MISMATCH"
    },
    "F12": {
      "status": "PASS",
      "invalid_target_verdict": "FAIL",
      "invalid_target_exit": 2,
      "invalid_target_code": "UNSUPPORTED_TARGET_NLE",
      "nle_package": null
    },
    "F13": {
      "status": "PASS",
      "two_instance_episode": { "a_ok": true, "b_code": "REVISION_CONFLICT", "c_title": "Title A", "c_rev": 2 },
      "two_instance_canon": { "a_ok": true, "b_code": "REVISION_CONFLICT" },
      "two_process_race": [
        { "who": "P1", "ok": true, "code": null, "rev": 3 },
        { "who": "P2", "ok": false, "code": "REVISION_CONFLICT", "rev": 3 }
      ]
    },
    "F14": {
      "status": "PASS",
      "fake_vp8x_code": "WEBP_MISSING_BITSTREAM",
      "fake_vp8_garbage_code": "WEBP_DECODE_FAILED",
      "fake_jpg_code": "JPEG_DECODE_FAILED",
      "real_webp_verdict": "PASS",
      "real_webp_alpha_verdict": "PASS",
      "real_jpg_verdict": "PASS"
    }
  }
}
```

---

## 4. Kết quả Bộ Test Hiện có & Bàn giao Chính xác cho Agent 4 (`tests/film-core/`)

Chạy lệnh:
```powershell
node --test tests/film-core/quality.test.mjs tests/film-core/postprod_series_cost_ops.test.mjs
```
- **`tests/film-core/postprod_series_cost_ops.test.mjs`:** **32/32 PASS** (PP-01..14, SERIES-01..06, COST-01..04, OPS-01..04, REDTEAM-PP-01..04).
- **`tests/film-core/quality.test.mjs`:** **16/20 PASS** (bao gồm **4/4 REDTEAM-QA-01..04 PASS**). **4 test cũ không đạt vì fixture test cũ phụ thuộc vào chính lỗ hổng `F02`/`F03` vừa đóng** (Agent 3 không chỉnh sửa `tests/` theo đúng quyền sở hữu, bàn giao chính xác từng dòng cho Agent 4):

| Test | Vị trí dòng trong `tests/film-core/quality.test.mjs` | Lỗi cũ mà fixture đang phụ thuộc | Hướng cập nhật cho Agent 4 (KHÔNG nới bảo mật) |
| --- | --- | --- | --- |
| `QA-01` | L66–75 (`makeFullPassQaChecks`), L217–277 (`rPass`, `rReview`), assert L254 | (1) `makeFullPassQaChecks` thiếu `episode_id`, `policy_hash`, `subject_hash`/`evidence`, `run_id`, `detector_version` (`F02`); (2) `baseEpisode.shots[0]` thiếu `approval_event_id` (mượn master approval, `F02`); (3) `masterArtifact` không có file thật trên đĩa khi chạy CLI (`verifyArtifacts: true`, `F02`). | Tạo file master thật trong `tmpDir`, gắn `relative_path` / `local_path` + `sha256File(...)`; thêm `approval_event_id: 'apr_take_001'` cho shot; bổ sung `episode_id`, `policy_hash`, `subject_hash`, `run_id`, `detector_version` vào `makeFullPassQaChecks`. |
| `QA-09` | L683–696 (`humanListened`), assert L696 | `humanListeningReview` tự khai `{ actor_type: 'human', auth_source: 'authenticated_human_session' }` mà không có `trustedAuthContext`, `session_id`, hay `audio_sha256`/`audioPath` (chính lỗ hổng `F03`). | Tách 2 case rõ ràng: (a) self-asserted không có `trustedAuthContext` / `audio_sha256` phải giữ `REVIEW` (exit 3, `human_listening_verified: false`); (b) case có `trustedAuthContext: { type: 'human_session', verified: true, session_id }`, `audioPath` thật trên đĩa & `audio_sha256` khớp mới trả `PASS`. |
| `QA-15` | L909–930, assert L925 | Dùng `makeFullPassQaChecks` thiếu `episode_id`/`policy_hash`/`subject_hash`/`run_id`/`detector_version`, shot thiếu `approval_event_id` và thiếu provenance freshness (`F02`), nên bị chặn `BLOCKED` trước khi tới bước `REVIEW` thiếu human master approval. | Cung cấp `approval_event_id` trên shot + QA checks đầy đủ provenance (`episode_id`, `policy_hash`, `subject_hash`, `run_id`, `detector_version`) để cô lập duy nhất thiếu human master approval → `REVIEW` (exit 3). |
| `QA-16` | L932–983, assert L968 | (1) Dùng `makeFullPassQaChecks` thiếu `episode_id`/`policy_hash`/`subject_hash`/`run_id`/`detector_version` (`F02`); (2) `masterArtifact.logical_uri: 'artifact://episodes/BRUNO_EP01/master/final.mp4'` không trỏ file thật tồn tại trên đĩa (`F02`). | Ghi file master thật vào `tmpDir`, trỏ `local_path` (hoặc `relative_path` + `baseDir: tmpDir`) với `sha256File(...)` thật, và dùng QA checks đầy đủ provenance khớp `BRUNO_EP01`, `policy_hash`, `masterSha`/`takeSha`. |

---

**Ký xác nhận:** Agent 3 — V3.1.1 Quality, Postprod, Media & Series Hardening Engineer (`feat/v31-hardening-integration-f01-f14`).


---

## 5. Phụ lục Khắc phục Wave 3 (Round 2 Adversarial Remediation — `CRIT-01`, `CRIT-02`, `MAJ-03`, `MAJ-04`, `MIN-01`, `MIN-02`)

- **Căn cứ phản biện:** `PHAN-BIEN/PHAN_BIEN_V311_HARDENING.md` (Agent 13, Mục 4 & 5)
- **Ngày hoàn tất:** 2026-12-06 (Asia/Ho_Chi_Minh)

### 5.1. Các lỗ hổng đã đóng kín 100%
1. **`CRIT-01` (`TOOLS/film-core/quality/release-gate.mjs`):**
   - Bổ sung `isShotScopedCheckId(checkId)` (`semantic.*`, `shot.*`, `take.*`). Mọi check cấp master (`technical.*`, `continuity.*`, hoặc bất kỳ check nào không thuộc nhóm shot-scoped) **luôn bắt buộc** xác minh `masterSha` trên cả `explicitSubjectHash` (nếu có) và `evidence[].sha256` — gắn `shot_id`/`take_id` không bao giờ vượt qua được ràng buộc master hash.
   - Mọi check cấp shot/take (`semantic.*` có `shot_id`/`take_id`) **luôn bắt buộc** khớp `shotEntry.sha` (kiểm `explicitSubjectHash === shotEntry.sha` + không có evidence artifact hash lệch; nếu bỏ trống `explicitSubjectHash` thì bắt buộc `evidenceShas.length > 0` và mọi evidence hash phải khớp `shotEntry.sha`, không bao giờ bỏ qua kiểm hash).
2. **`CRIT-02` (`TOOLS/film-core/quality/release-gate.mjs`):**
   - Xóa bỏ nhánh bỏ qua `if (suppliedTakeApprovals.length > 0)`. Khi `policy.pilot_rules?.require_approved_selected_takes !== false`, **luôn bắt buộc** có bản ghi take approval hợp lệ trong `takeApprovals` / `approvals` cho từng `approval_event_id` của mọi selected take.
   - Yêu cầu bản ghi take approval phải hợp lệ (`APPROVED`, không forged/expired), có `take_id` **không rỗng** khớp `t.take_id`, `shot_id` khớp `t.shot_id` (nếu có), và `subject_hash` khớp 64-hex `t.sha256`.
   - Cấm 2 shot/take khác nhau tái sử dụng chung `approval_event_id` (`DUPLICATE_TAKE_APPROVAL_EVENT_ID`, `BLOCKED`, exit `4`).
3. **`MAJ-03` (`TOOLS/film-core/quality/release-gate.mjs`):**
   - Thêm cờ `requireStrictBinding = false` vào `validateApprovalRecord`; `evaluateReleaseGate` luôn truyền `requireStrictBinding: true` cho mọi master approval.
   - Thiếu bất kỳ trường nào trong 3 trường `episode_id`, `policy_version`, `policy_hash` (hoặc sai giá trị) trả ngay `BLOCKED` (`APPROVAL_MISSING_EPISODE_ID`, `APPROVAL_MISSING_POLICY_VERSION`, `APPROVAL_MISSING_POLICY_HASH`), `release_manifest: null`, exit `4`.
4. **`MAJ-04` (`TOOLS/film-core/postprod/media-validator.mjs`):**
   - `verifyImagePixelsViaFfmpeg` (WebP & JPEG) fail-closed khi `ffmpegBin` không khả dụng (`ENOENT`/lỗi probe/timeout): trả `verdict: 'BLOCKED'`, `exit_code: 4`, `code: 'TOOL_MISSING'` (hoặc `'PROBE_TIMEOUT'`), `pixel_decode_verified: false` — đồng nhất với `validateVideoMedia`, không bao giờ fail-open sang `PASS / IMAGE_VALID`.
   - PNG vẫn giải mã thuần Node.js (CRC32 + `zlib.inflateSync` + scanline filter), hoạt động không phụ thuộc FFmpeg.
5. **`MIN-01` (`TOOLS/film-core/quality/checks/semantic.mjs`):**
   - Khi `targetRevision !== null` (VD `expectedRevision: 2`), yêu cầu `reviewRevision !== null && String(reviewRevision) === String(targetRevision)` — bỏ trống `revision` trên review bị giữ `REVIEW` (`HUMAN_LISTENING_REVISION_MISMATCH`, exit `3`).
6. **`MIN-02` (`TOOLS/film-core/cli.mjs`, `TOOLS/film-core/quality/cli.mjs`):**
   - `cli.mjs release-check` chuyển tiếp đầy đủ `--base-dir` và `--studio-root` sang `runReleaseCheckFromFile`.
   - `quality/cli.mjs` kiểm tra thêm `epManifest.policy_version` xung đột và trả tường minh `POLICY_OVERRIDE_FORBIDDEN` (exit `2`, `release_manifest: null`).

### 5.2. SHA-256 Cập nhật Wave 3 (0 Hardcoded `E:\`)

| File | SHA-256 (Wave 3) | Hardcoded `E:\` / `E:/` |
| --- | --- | --- |
| `TOOLS/film-core/quality/release-gate.mjs` | `d14bad908e08a14e04ab953ec2ee60173bfcf687edea32c47d6d76a4113207e3` | 0 |
| `TOOLS/film-core/quality/checks/semantic.mjs` | `edce92814e6aeb5cded8e91b6295b53d5d5f09398e95b67f835ff6745dc9f23f` | 0 |
| `TOOLS/film-core/quality/cli.mjs` | `a9dd8275d5525ec9664d4ba7a88605a0dab1ddb6ecd4ff399dea807e70070a42` | 0 |
| `TOOLS/film-core/cli.mjs` | `f0ba34ccb7d3905f74a8be078e695802d5649242abcd5c3b160934e7912bd367` | 0 |
| `TOOLS/film-core/postprod/media-validator.mjs` | `f638a22fff8a930aabce561b946ce6104f20e447184a3f11c52028aebc36a02f` | 0 |

### 5.3. Bằng chứng Exploit Probe Wave 3 & Hồi quy Wave 1
- **Wave 3 Exploit Probes (`verify_wave3_exploits.mjs`, `os.tmpdir()` dọn sạch):** `wave3_all_6_verified: true`
  - `CRIT-01`: spoof 9 checks (gắn `shot_id`/`take_id`, bỏ `subject_hash`, `evidence` trỏ master cũ) → `BLOCKED` (exit `4`, `manifest_null: true`); `technical.decode` mang `takeSha` → `BLOCKED` (exit `4`); `semantic.*` bỏ `subject_hash` + evidence sai → `BLOCKED` (exit `4`).
  - `CRIT-02`: (v1) tự bịa `approval_event_id` không có `takeApprovals` → `BLOCKED` (`TAKE_APPROVAL_BINDING_MISMATCH`, exit `4`); (v2) 2 shot trùng `approval_event_id` → `BLOCKED` (`DUPLICATE_TAKE_APPROVAL_EVENT_ID`, exit `4`); (v3) `takeApproval` thiếu `take_id` + sai `shot_id` cùng bytes → `BLOCKED` (`TAKE_APPROVAL_BINDING_MISMATCH`, exit `4`).
  - `MAJ-03`: xóa riêng lẻ hoặc xóa cả 3 trường `policy_hash`/`policy_version`/`episode_id` trên master approval → `BLOCKED` (exit `4`: `APPROVAL_MISSING_POLICY_HASH`, `APPROVAL_MISSING_POLICY_VERSION`, `APPROVAL_MISSING_EPISODE_ID`, `release_manifest: null`).
  - `MAJ-04`: `fake_vp8.webp` và `fake_jpg.jpg` với `ffmpegBin: 'nonexistent_ffmpeg_12345'` → `BLOCKED` (exit `4`, `TOOL_MISSING`, `pixel_decode_verified: false`); PNG thật vẫn `PASS` (exit `0`) không cần FFmpeg.
  - `MIN-01`: bỏ `revision` khi `expectedRevision: 2` → `REVIEW` (`HUMAN_LISTENING_REVISION_MISMATCH`, exit `3`).
  - `MIN-02`: `cli.mjs release-check --base-dir <mediaDir>` positive control → `PASS` (exit `0`, `master_artifact_verified: true`); `episodeManifest.policy_version` xung đột → `FAIL` (exit `2`, `POLICY_OVERRIDE_FORBIDDEN`, `release_manifest: null`).
- **Wave 1 Regression (`verify_f01_f14.mjs`):** `all_8_findings_verified: true` (0 hồi quy).
- **Test Suites hiện có:**
  - `tests/film-core/postprod_series_cost_ops.test.mjs`: **37/37 PASS** (`0 FAIL`).
  - `tests/film-core/quality.test.mjs`: **19/23 PASS**; đúng **4 positive-control fixture cũ cần Agent 4 bổ sung `takeApprovals` thật & `policy_hash`/`episode_id` trên `makeHumanApproval`** (KHÔNG nới bảo mật):
    1. `makeHumanApproval` (`tests/film-core/quality.test.mjs:90-104`): bổ sung `policy_hash` & `episode_id` (`MAJ-03`).
    2. `QA-01` (`tests/film-core/quality.test.mjs:280-335`, assert L291): truyền `episode_id: 'EP01'`, `policy_hash` trên `humanApr` (`MAJ-03`) + cung cấp bản ghi `takeApprovals` cho `apr_take_qa01_001` (`take_id: 'TK1'`, `shot_id: 'SHOT_001'`, `subject_hash: sha256Hex('tk1')`) (`CRIT-02`).
    3. `QA-15` (`tests/film-core/quality.test.mjs:994-1032`, assert L1027): cung cấp bản ghi `takeApprovals` cho `apr_take_qa15_001` (`take_id: 'TK01'`, `shot_id: 'SHOT_001'`, `subject_hash: sha256Hex('s1')`) (`CRIT-02`) để cô lập thiếu human master approval → `REVIEW`.
    4. `QA-16` (`tests/film-core/quality.test.mjs:1034-1085`, assert L1077): truyền `episode_id: 'BRUNO_EP01'`, `policy_hash` trên master approval (`MAJ-03`) + bản ghi `takeApprovals` cho `apr_take_shot001` (`take_id: 'TK01'`, `shot_id: 'SHOT_001'`, `subject_hash: takeSha`) (`CRIT-02`).
    5. `V311-F02` (`tests/film-core/quality.test.mjs:1574-1620`, assert L1617): thêm bản ghi `takeApprovals` cho `apr_f02_take_001` (`take_id: 'TK_F02_01'`, `shot_id: 'SHOT_001'`, `subject_hash: takeSha`) (`CRIT-02`).
