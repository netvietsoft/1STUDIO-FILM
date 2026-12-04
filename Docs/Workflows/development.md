# Docs/Workflows/development.md — Quy Trình Phát Triển Phần Mềm & Sửa Lỗi (Standard V2.1.2)

## 1. Luồng phát triển Feature chuẩn (Mục 5 & 25)
1. **Intake & Classification (Agent 0):** Phân tích yêu cầu, kiểm tra xung đột kiến trúc, phân loại `design_impact` (`NONE | LOW | MEDIUM | HIGH`).
2. **Design Gate (nếu UI/UX impact):** Chạy [`Docs/Workflows/design.md`](design.md) trước khi mở khóa nhánh Frontend/Mobile UI. Nhánh Backend/API/DB thuần túy có thể chạy song song nếu contract đã rõ.
3. **Architecture & Spec (Agent 1):** Lập Architecture/Spec, viết ADR trong `Docs/ADR/` nếu có quyết định kiến trúc mới, chốt OpenAPI contract.
4. **Task Graph & Lock (Agent 0):** Tạo Task record machine-readable (có `TASK ID`, `mode`, `files_allowed`, `acceptance_criteria`, `max_fix_cycles: 5`), cấp lease/lock trong `.ai/locks.json`, tách nhánh/Git Worktree qua `ao spawn`.
5. **Implementation (Agent 2/3/4/5):** Triển khai đúng scope trên worktree riêng; tra cứu `PROJECT_ERROR.md` & `ACQUIREMENTS.md` trước khi code.
6. **Antigravity Verification Loop (Agent 6 & Agent 7):**
   * Chạy Build $\rightarrow$ Lint $\rightarrow$ TypeCheck $\rightarrow$ Unit/Integration/E2E Test $\rightarrow$ Visual QA (nếu UI).
   * Nếu FAIL: Agent 6 tạo `bug_report.json` + `bug_report.md` $\rightarrow$ Agent 7 sửa production code (cấm sửa test) $\rightarrow$ Test lại.
   * **Loop Guard:** Tối đa `max_fix_cycles: 5` (hoặc 3 lần kẹt cùng root cause) $\rightarrow$ chuyển `BLOCKED`, gửi `ao report --stuck`.
7. **Review, Security & Agent 13 Gate:** Agent 8 (`APPROVED`) $\rightarrow$ Agent 9 (Security & AdMob Test Key scan) $\rightarrow$ Agent 13 (`PHAN-BIEN/`) $\rightarrow$ `node scripts/verify.mjs`.
8. **Merge & Project Knowledge Loop:** Merge vào `main`, cập nhật `.ai/state.json`, `Docs/Changelog/CHANGELOG.md`, `UPDATETODOS.md`, `.ai/handoffs/`, và cập nhật `PROJECT_ERROR.md` / `ACQUIREMENTS.md` trong cùng commit nếu có bài học tái sử dụng.

## 2. Luồng Bug Fix (Mục 26)
`BUG` $\rightarrow$ Search `PROJECT_ERROR.md` & `ACQUIREMENTS.md` $\rightarrow$ Agent 6 reproduce + tạo `bug_report.json` $\rightarrow$ Agent 0 tạo `TASK-BUG-XXX` $\rightarrow$ Agent 7 sửa production code $\rightarrow$ Chạy failing test + regression test $\rightarrow$ Agent 8/9 Review $\rightarrow$ Cập nhật `PROJECT_ERROR.md` (tăng `recurrence_count` nếu cùng root cause, tạo `ERR-ID` mới nếu khác root cause) + chưng cất `ACQUIREMENTS.md` nếu tái sử dụng được.

## 3. Quality Gate Matrix (Mục 19)
Mọi gate không áp dụng phải ghi `not_required` kèm lý do rõ ràng (cấm tự đánh `skipped`):
* `READ_ONLY_AUDIT / RESEARCH`: Evidence + source traceability.
* `DOCS_ONLY`: Link check + consistency + secret scan (`node scripts/verify.mjs`).
* `CODE / IMPLEMENTATION`: Build + Lint + TypeCheck + Unit + Security + Reviewer + Agent 13 Gate.
* `DATABASE`: Migration + rollback strategy + seed/validation + integration test.
* `UI_LOW`: Design System compliance + Visual QA + Reviewer.
* `UI_MEDIUM / HIGH`: Full Design Gate + Human Approval + Implementation Visual QA + Accessibility.
