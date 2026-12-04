# Design Gate Adapter (`.agents/rules/design-gate.md`)

> Thin tool adapter theo **Development Workspace Standard V2.1.2 (Mục 53B)**.

1. Khi task thay đổi UI/UX (`design_impact` là `LOW`, `MEDIUM`, hoặc `HIGH`), bắt buộc đọc:
   * [`Docs/Workflows/design.md`](../../Docs/Workflows/design.md)
   * [`Docs/Design/DESIGN_SYSTEM.md`](../../Docs/Design/DESIGN_SYSTEM.md)
   * [`Docs/Agents/designer.md`](../../Docs/Agents/designer.md)
2. Với `MEDIUM` và `HIGH`, **KHÔNG được implement production UI** khi chưa có Human Approval record hợp lệ trong `.ai/design/approved/`.
3. Không được tự coi câu trả lời nội bộ của model là Human Approval. Trình duyệt bằng `ao report --needs-input`.
