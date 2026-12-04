# Docs/Workflows/design.md — Design Gate Workflow (Standard V2.1.2 Mục 49–55)

## 1. Phân loại `design_impact`
Nếu không chắc `LOW` hay `MEDIUM`, **bắt buộc chọn `MEDIUM`**. Cấm tự hạ cấp để né gate.

| Mức độ | Phạm vi | Cổng bắt buộc |
|---|---|---|
| **`NONE`** | Không đổi UI/UX hay hành vi người dùng nhìn thấy (Backend/DB/CLI thuần) | Không cần Design Gate |
| **`LOW`** | Sửa text, icon, spacing nhỏ bám sát `DESIGN_SYSTEM.md`, không đổi flow | Lightweight Gate: Design System compliance + Visual QA + Reviewer |
| **`MEDIUM`** | Đổi component behavior, layout đáng kể, responsive, accessibility hoặc thêm state UI | Full Design Gate + Review + **Human Approval** + Implementation Visual QA |
| **`HIGH`** | Đổi navigation, user journey, IA, branding, conversion/payment/auth/privacy flow | Full Design Gate + Prototype + Visual QA + **Human Approval** + Design Freeze + Handoff |

## 2. Chuỗi 11 Phase (D00 $\rightarrow$ D10)
* **D00 — Design Intake:** Tạo `DESIGN-XXXX` trong `.ai/design/active/`, link `TASK ID` / `FEATURE ID`, xác định platform/viewport.
* **D01 — Discovery:** Inspect UI hiện tại, tokens trong [`Docs/Design/DESIGN_SYSTEM.md`](../Design/DESIGN_SYSTEM.md) và references trong `design/references/`. Không sửa production UI.
* **D02 — UX / IA:** Chốt user flow, phân cấp thông tin, primary/secondary action và đầy đủ 8 trạng thái UI (`hover/focus/active/disabled/loading/empty/error/success`).
* **D03 — Wireframe / High-Fidelity Design:** Thiết kế bám đúng requirement; tính năng đề xuất thêm phải gắn nhãn `NEW_DESIGN`.
* **D04 — Interactive Prototype:** Lưu artifact reviewable tại `design/prototypes/<DESIGN-ID>/` (mở xem bằng `ao preview` nếu cần).
* **D05 — Visual QA:** Kiểm tra spacing, alignment, typography, contrast, overflow, responsive desktop/tablet/mobile.
* **D06 — Human Review (Hard Gate):** Đổi `status = awaiting_approval`, gửi `ao report --needs-input` để Chủ tịch `APPROVE / REJECT / REQUEST_CHANGES`. **Agent không được tự duyệt.**
* **D07 — Design Freeze:** Khi `APPROVED`, đóng băng version vào `design/approved/<DESIGN-ID>-v<N>/`, cập nhật `.ai/design/approved/` và bàn giao handoff cho Agent 3 (Frontend/Mobile).
* **D08 — Production Implementation:** Agent 3 implement trong production code, giữ nguyên API/business contract.
* **D09 — Implementation Visual QA:** Chạy trên browser / thiết bị thật Samsung A50, chụp đối chiếu với approved design.
* **D10 — Design Parity Gate:** Xuất kết quả machine-readable (`design-result.schema.json`). `PASS` $\rightarrow$ sang Test/Review/Security/Agent 13; `FAIL` $\rightarrow$ tạo discrepancy/bug report cho Fixer/Frontend.
