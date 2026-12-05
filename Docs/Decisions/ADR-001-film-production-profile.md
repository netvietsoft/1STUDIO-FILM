# ADR-001: Chuẩn Hóa Profile `FILM_PRODUCTION`, Tương Thích `G0–G8 / STAGE 01–10`, Hòa Giải Money Gate & Quản Trị Canonical KB

- **ADR ID:** `ADR-001`
- **Trạng thái:** **`PROPOSED — AWAITING HUMAN PIN APPROVAL (Chủ tịch Tony)`**
- **Ngày đề xuất:** `2026-12-05`
- **Nhánh / Commit nền:** `feat/sop-v3-filmos-runtime` (`3c82add`)
- **Tác giả:** Agent 1 (Architect & Governance Auditor)
- **Người thẩm định bắt buộc:** Agent 13 (Adversary Auditor) · **Người ký phê duyệt tối cao:** Chủ tịch Tony (Human Pin)
- **Cam kết không tự sửa luật gốc:** Tài liệu này chỉ là **đề xuất kiến trúc**. Không một Agent nào được sửa `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `.ai/project.yaml` hay `scripts/verify.mjs` trước khi Chủ tịch Tony phê duyệt tường minh từng điều khoản `(a)–(f)`.

---

## 1. Bối Cảnh & Lý Do Cần ADR

Kiểm toán thực tế tại commit `3c82add` ([INVENTORY.md](../Knowledge/INVENTORY.md), [GAP_ANALYSIS.md](../Knowledge/GAP_ANALYSIS.md), [SECURITY_AND_RIGHTS_AUDIT.md](../Knowledge/SECURITY_AND_RIGHTS_AUDIT.md)) ghi nhận **6 xung đột quản trị và kỹ thuật** cần một quyết định kiến trúc chính thức để mở khóa triển khai `SOP V3.0` & `Knowledge Distillation Factory V1.0` mà không phá vỡ xưởng phần mềm/game hiện hữu:

1. **Xung đột phạm vi root:** `AGENTS.md:11`, `Docs/rules.md:8`, `README.md:5`, `PROJECT_MEMORY.md:6` và `.ai/project.yaml:9` quy định *"phạm vi duy nhất: Phần mềm & Tái dựng Game/App NextAI"*, trong khi repo đã chứa toàn bộ kho tri thức phim, `TOOLS/FilmOS`, `TOOLS/ExtentionVideo` và 2 dự án pilot Bruno.
2. **Xung đột hai tầng quy trình:** Skill `ai-film-director-1studio` định nghĩa `G0–G8` + 3 Cổng Duyệt, còn `SOP V3.0` định nghĩa `STAGE 01–10` + 9 máy kiểm định `Gate A–I`. Nếu không hợp nhất sẽ sinh 2 pipeline điều phối cạnh tranh.
3. **Xung đột `AF-ERR-87` vs `FilmOS Money Gate`:** `AF-ERR-87` yêu cầu *"mọi shot lỗi bắt buộc gen lại thay thế, cấm ghép thiếu"*, còn `TOOLS/FilmOS/Docs/rules.md` & `qc-failure-classes.md` yêu cầu *"cấm auto-retry lệnh gen video trả phí, người duyệt mọi lần chi tiền"*.
4. **Xung đột chất lượng của luật cũ `"Unsure = PASS"` (`D-6A`):** `TOOLS/FilmOS/Docs/Decisions/decision-log.md` (`D-6A`) và `qc-failure-classes.md:15` xếp trường hợp VLM không chắc chắn thành `PASS`, tạo rủi ro lọt lỗi ra bản dựng/phát hành nếu không có trạng thái chặn trung gian.
5. **Drift thật giữa Canonical KB và Skill Mirrors:** Tại `3c82add`, `.agents/` và `.claude/` đã lệch `2.200 B` ở `01`, lệch `13.396 B` ở `09` (thiếu 14 mã `AF-ERR-88..101`), thiếu `10_CHUNG_CAT_...md`, và `KB` chứa `49` liên kết URI file-scheme ổ đĩa Windows.
6. **Lộ thông tin kết nối thiết bị test trong repo công khai:** `README.md:13`, `.ai/project.yaml:63-65`, và `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat` chứa địa chỉ IP LAN/cổng/mã pairing ADB (đã redact ở báo cáo bảo mật).

---

## 2. Sáu Điều Khoản Quyết Định Đề Xuất (`(a) → (f)`)

### Điều khoản (a) — Bổ Sung Profile `FILM_PRODUCTION` Song Hành Với `SOFTWARE_ENGINEERING / RECONSTRUCTION`
- **Đề xuất:** Bổ sung profile độc lập **`FILM_PRODUCTION`** bên cạnh bộ profile hiện hữu (`CORE + PRODUCT + RECONSTRUCTION`) trong `.ai/project.yaml` và cập nhật đồng bộ `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md` **sau khi ADR-001 được phê duyệt**:
  - `SOFTWARE_ENGINEERING / RECONSTRUCTION` giữ nguyên 100% 28 Luật Cứng, thương hiệu NextAI, khóa AdMob Test Keys (`3940256099942544`), 10-Module CMS, Design Mode chống AI Slop, và 11/11 kiểm định trong `scripts/verify.mjs`.
  - `FILM_PRODUCTION` kế thừa toàn bộ luật bảo mật, cấm đẩy trực tiếp `main`, cấm Fake PASS, cấm sửa test làm xanh, Loop Guard, và kích hoạt bộ luật riêng: [FILM_PRODUCTION_SOP.md](../Workflows/FILM_PRODUCTION_SOP.md) + [FILM_RUNTIME.md](../Architecture/FILM_RUNTIME.md) + Money Gate + 7-Layer Rights Gate.
- **Bảo toàn `scripts/verify.mjs`:** Giữ nguyên `FORBIDDEN_LEGACY_FILES` và `FORBIDDEN_SCOPE_TOKENS` (tiếp tục chặn triệt để nhánh `video-reup / social-farm / anti_copyright_ffmpeg / 34-agent` cũ); `FILM_PRODUCTION` chỉ áp dụng cho **sản xuất phim IP nguyên bản có quyền sử dụng hợp lệ**, tuyệt đối không nới bất kỳ bộ lọc scope nào của `verify.mjs`.
- **Phân tách bộ nhớ lỗi:** Lỗi phần mềm giữ tiền tố `ERR-YYYYMMDD-NNN` trong `PROJECT_ERROR.md`; lỗi làm phim giữ `AF-ERR-xx` và `FailureRecord` trong sổ cái phim (crosswalk ánh xạ hai chiều, không đổi ID lịch sử).

### Điều khoản (b) — Hợp Nhất Ánh Xạ `G0–G8` ↔ `STAGE 01–10` + `Gate A–I`
- **Đề xuất:** Không tạo pipeline song song. Giữ `G0–G8` và 3 Cổng Duyệt của Skill `ai-film-director-1studio` làm khung sáng tạo thống nhất, mở rộng bằng 10 Stages và 9 máy kiểm định `Gate A–I` (mọi cổng trả đúng 4 trạng thái: `PASS | FAIL | REVIEW | BLOCKED` kèm `manifest_hash`, `policy_version`, `evidence_refs`):

| Giai đoạn SOP V3.0 | Tương thích Skill (`G0–G8`) | Cổng kiểm định máy | Cổng duyệt con người (Human Pin) |
| :--- | :---: | :---: | :--- |
| `STAGE 01` — Development & Brief Lock | `G0` | `Gate A (BRIEF)` | Duyệt Brief, Do-Not-Copy, Rights & Budget Cap |
| `STAGE 02` — Story Factory & Cold-Read | `G1` | `Gate B (SCRIPT)` | **Cổng Duyệt #1 (Story Lock)** |
| `STAGE 03` — Pre-Production 6-Pack Lock | `G2` | `Gate C (PREPROD)` | **Cổng Duyệt #2 (Asset Lock ký `manifest_sha256`)** |
| `STAGE 04` — Director, Blocking & Previs | `G3` | `Gate D (PREVIS)` | Duyệt Animatic & Continuity Plan |
| `STAGE 05` — Shot Compiler & Routing | `G4` | `Gate E (RENDER_READY)` | Duyệt `RenderRequest` & `Budget Reservation` |
| `STAGE 06` — Draft, Render & Retake | `G5–G6` | `Gate F (TAKE_APPROVED)` | Duyệt Take thắng cuộc / Duyệt Retake trả phí |
| `STAGE 07` — Cross-Shot Continuity & Assembly | `G6` | `Gate G (ASSEMBLY_READY)` | Xác nhận 100% shot `APPROVED`, 0 thiếu cảnh |
| `STAGE 08` — Post-Production & Master QC | `G7–G8` | `Gate H (MASTER)` | **Cổng Duyệt #3 (Full 1× Blind Playback & Master Hash)** |
| `STAGE 09` — Delivery & Commercial Release | `G8+` *(mở rộng)* | `Gate I (RELEASE)` | **Chữ ký phát hành thương mại** (cấm auto-publish) |
| `STAGE 10` — Experience Learning & Distillation | *(vòng học hậu kỳ)* | PR + Regression Gate | Duyệt phát hành phiên bản KB/Rule/Skill mới |

### Điều khoản (c) — Hòa Giải `AF-ERR-87` (Cấm Bỏ Shot) Với `Money Gate` (Cấm Tự Chi Tiền)
- **Đề xuất:** Chốt giao thức hai pha bất biến nhằm loại bỏ hoàn toàn mâu thuẫn giữa yêu cầu "đủ 100% shot" và yêu cầu "cấm auto-retry trả phí":
  1. **Pha Tự Động (0 Chi Phí — Auto-Detect & Propose):** Khi phát hiện shot thiếu, hỏng media, hoặc trượt QC (`Gate F/G`), hệ thống **bắt buộc CHẶN (`BLOCKED`) việc ghép hậu kỳ** (tuân thủ `AF-ERR-87`: tuyệt đối không bỏ shot, không tự sửa `expectedShots` để che lỗi). Đồng thời hệ thống tự chẩn đoán theo thang `L1–L7`, ưu tiên sửa 0 chi phí (`L1–L3`), và nếu cần gen lại thì tự tạo `RetakeProposal` (nêu rõ delta, model, ước tính chi phí, số lần thử) rồi đưa vào hàng đợi ở trạng thái `BLOCKED_PENDING_APPROVAL`.
  2. **Pha Thực Thi Trả Phí (Bắt Buộc Human Money Gate):** Mọi lệnh gọi provider trả phí hoặc tiêu quota — bao gồm cả lệnh retake bù shot thiếu — **chỉ được thực thi khi có `Approval` hợp lệ gắn `approver + project_id + shot_id/batch_hash + provider + budget_cap + expiry`**. Nếu hết ngân sách hoặc chưa được ký duyệt → dự án giữ nguyên trạng thái **`BLOCKED`** và báo lên Chủ tịch Tony (không bỏ shot để cho xong, không tự bấm gen trả phí, không retry mù).

### Điều khoản (d) — Bãi Bỏ Luật Cũ `"Unsure = PASS"` (`D-6A`) → Thay Bằng `REVIEW` (`REVIEW_REQUIRED`)
- **Đề xuất:** Chính thức thay thế quy tắc `"Unsure = PASS"` trong `TOOLS/FilmOS/Docs/Decisions/decision-log.md` (`D-6A`) và `qc-failure-classes.md:15` bằng trạng thái tường minh **`REVIEW`** (alias tương thích: `REVIEW_REQUIRED`):
  - **Không kích hoạt auto-retake** (bảo toàn mục tiêu ban đầu của `D-6A` là không gây retake oan tốn tiền).
  - **Chặn cứng assembly & release (`Gate G / H / I`)** cho đến khi người duyệt độc lập xem bằng chứng và ghi nhận verdict tường minh (`APPROVED` hoặc `REJECTED`).
  - `PASS` chỉ được cấp khi đầy đủ bằng chứng xác minh, không còn hard-fail, và tổng điểm rubric + mọi trục đạt ngưỡng.

### Điều khoản (e) — Canonical KB + Generated Skill Mirrors + Kiểm Tra SHA-256 Trong CI
- **Đề xuất:**
  1. Khóa `PROJECTS/ai-film-knowledge-base/` (`01..10`) là **Single Source of Truth (Canonical KB)**.
  2. Toàn bộ bản tham chiếu trong `.agents/skills/ai-film-director-1studio/references/` và `.claude/skills/ai-film-director-1studio/references/` chuyển sang **mirror sinh tự động** qua script `scripts/sync-kb-mirrors.mjs`, kèm file manifest chứa SHA-256 của từng tệp nguồn và tệp đích.
  3. Mở rộng kiểm tra CI / `scripts/verify.mjs` xác minh: (i) `.agents` == `.claude` toàn bộ cây skill (không chỉ `SKILL.md`), và (ii) SHA-256 của `references/01..10` khớp 100% với canonical KB (chấm dứt triệt để tình trạng drift `01`/`09`/`10` đã phát hiện ở `3c82add`).
  4. Chuyển toàn bộ `49` liên kết URI file-scheme ổ đĩa Windows trong KB sang đường dẫn tương đối (`relative links`) để đảm bảo tính di động đa máy. Không xóa thư mục mirror trước khi xác nhận harness loader không cần chúng.

### Điều khoản (f) — Khắc Phục Có Kiểm Soát Cho Lộ Thông Tin ADB (`README.md:13`, `.ai/project.yaml:63-65`, `.bat`)
- **Đề xuất:** Thực hiện theo đúng 4 bước kiểm soát tại [SECURITY_AND_RIGHTS_AUDIT.md](../Knowledge/SECURITY_AND_RIGHTS_AUDIT.md) §1:
  1. Chủ tịch Tony xoay vòng/thu hồi Wireless Debugging trên Samsung A50 trước tiên.
  2. Sau khi ADR-001 được duyệt, mở PR làm sạch các giá trị cứng ở `README.md:13`, `.ai/project.yaml:63-65` và `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat`, chuyển sang đọc biến môi trường từ `.env.local` (đã gitignore).
  3. Bổ sung bộ quét secret/endpoint tự động vào CI (`T20`).
  4. **KHÔNG tự ý chạy `git filter-repo` / `git push --force` viết lại lịch sử Git.** Nếu Chủ tịch yêu cầu xóa hẳn khỏi lịch sử commit công khai, sẽ lập RFC bảo trì riêng với chữ ký xác nhận độc lập.

---

## 3. Phương Án Bị Từ Chối (`Alternatives Rejected`)

| Phương án đã cân nhắc | Lý do từ chối |
| :--- | :--- |
| Tách sang một repository thứ hai cho mảng phim | Phá vỡ tái sử dụng `infra/studio-daemon/`, `ao` CLI, `PHAN-BIEN/`, `TOOLS/ExtentionVideo/` và nhân đôi chi phí bảo trì. |
| Xóa bỏ profile `SOFTWARE_ENGINEERING / RECONSTRUCTION` ở root | Vi phạm yêu cầu bảo toàn năng lực xưởng phần mềm/game hiện hữu và làm hỏng `scripts/verify.mjs`. |
| Cho phép Agent tự retry trả phí để luôn thỏa `AF-ERR-87` | Vi phạm nghiêm trọng nguyên tắc `Money Gate` & `Quality & Rights Before Money`, rủi ro đốt credit vô hạn khi provider lỗi. |
| Giữ nguyên `"Unsure = PASS"` với ghi chú nhắc người xem | Nguy hiểm trong tự động hóa: bất kỳ script nào lọc `verdict === 'PASS'` sẽ vô tình đưa take hỏng vào master/release. |
| Xóa ngay bản mirror trong `.agents/` và `.claude/` | Chưa kiểm chứng đầy đủ loader của mọi harness (Antigravity, Claude Code, Codex) có đọc symlink/relative ra ngoài thư mục skill hay không. |

---

## 4. Tác Động & Kế Hoạch Rollback

- **Tệp dự kiến sửa sau khi ADR-001 được phê duyệt (không sửa trong `A01`):** `.ai/project.yaml`, `AGENTS.md`, `Docs/rules.md`, `README.md`, `PROJECT_MEMORY.md`, `scripts/verify.mjs`, `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat`, `TOOLS/FilmOS/Docs/Decisions/decision-log.md`, `TOOLS/FilmOS/Docs/superpowers/research/qc-failure-classes.md`, và các file mirror trong `.agents/` + `.claude/`.
- **Rollback:** Mọi thay đổi đều thực hiện trên nhánh tính năng (`feat/sop-v3-filmos-runtime`) qua PR có review của Agent 13; nếu có bất kỳ hồi quy nào trên `scripts/verify.mjs`, chỉ cần `git revert` commit tương ứng để khôi phục 100% trạng thái `3c82add` mà không mất dữ liệu hay ảnh hưởng `main`.

---

## 5. Khung Ký Duyệt Của Chủ Tịch Tony (`Human Pin Sign-Off`)

| Điều khoản | Tóm tắt quyết định | Quyết định (`APPROVE / REJECT / REVISE`) | Ghi chú của Chủ tịch |
| :-: | :--- | :---: | :--- |
| **(a)** | Bổ sung profile `FILM_PRODUCTION` song hành `SOFTWARE_ENGINEERING / RECONSTRUCTION` | `PENDING` | |
| **(b)** | Hợp nhất `G0–G8` ↔ `STAGE 01–10` + `Gate A–I` | `PENDING` | |
| **(c)** | Hòa giải `AF-ERR-87` (chặn thiếu shot) + Money Gate (duyệt trước khi gen trả phí) | `PENDING` | |
| **(d)** | Bãi bỏ `"Unsure = PASS"` (`D-6A`) → `REVIEW` (chặn auto-retake & release) | `PENDING` | |
| **(e)** | Canonical KB + generated Skill mirrors + CI SHA-256 + bỏ 49 link file-scheme cứng | `PENDING` | |
| **(f)** | Xoay vòng ADB + redact `README.md:13`, `.ai/project.yaml`, `.bat` (không force-rewrite Git) | `PENDING` | |
