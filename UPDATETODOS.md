# UPDATETODOS.md — Bảng Theo Dõi Tiến Độ `1STUDIO` (Agent 0 CEO-Orchestrator)

> Cập nhật lần cuối: `2026-12-04` | Studio Root: `E:\1STUDIO` | Profile: `CORE + PRODUCT + RECONSTRUCTION` (`design_gate: true`) | Engine: **1Company V2.9.7 (14 Hard Gates)**

## 1. Hạ tầng Vận Hành, Tools & Tri Thức Đã Sẵn Sàng Tại `E:\1STUDIO`
- [x] Khởi tạo khung vận hành chuẩn **Development Workspace Standard V2.1.2 + 1Company V2.2.0/V2.9.7** sạch 100% (**0 code app cũ**).
- [x] Thừa kế đầy đủ bộ công cụ nội bộ không phụ thuộc (`scripts/1company-orchestrate.mjs`, `scripts/bootstrap_orchestrator.ps1`, `scripts/nextai-tools.mjs`, `scripts/validate-project-memory.mjs`, `scripts/verify.mjs`).
- [x] Thừa kế đồng bộ 1:1 toàn bộ 6 skills cốt lõi (`.agents/skills/` == `.claude/skills/`), 14 vai trò Agent (`.ai/agents.yaml`), 11 JSON Schemas (`.ai/schemas/`), Quy trình Phản biện 14 Cổng (`PHAN-BIEN/`), Chuẩn 10 phân hệ CMS (`Docs/Contracts/CMS_MINIMUM_STANDARD.md`), và Design System (`Docs/Design/DESIGN_SYSTEM.md`).
- [x] Thừa kế nguyên vẹn toàn bộ kho tri thức đã chưng cất: **`26 ERR`** ([`PROJECT_ERROR.md`](PROJECT_ERROR.md)), **`28 ACQ`** ([`ACQUIREMENTS.md`](ACQUIREMENTS.md)), và **13-section Engineering Playbook** ([`Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md`](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)).
- [x] Lập sổ tay tra cứu công cụ & dịch vụ toàn cục trên máy ([`TOOLS_AND_SERVICES.md`](TOOLS_AND_SERVICES.md)) và khởi tạo Git repo sạch `main` tại `E:\1STUDIO`.
- [x] Nghiệm thu kiểm định tự động trong `E:\1STUDIO`: `validate-project-memory.mjs` PASS (`26 ERR + 28 ACQ`) & `verify.mjs` PASS (`11/11`).

## 2. Dự Án Mới Đang Chờ Chỉ Đạo Khởi Tạo Từ Chủ tịch Tony
- [ ] **Intake Dự Án Mới #1:** Chủ tịch gửi ý tưởng / yêu cầu sản phẩm mới (hoặc đưa source/APK vào `reconstruction-input/`) → CEO khởi tạo bằng `node scripts/1company-orchestrate.mjs init-project "PROJECTS/<slug>" "<project-id>"` và kích hoạt **Pipeline 6 Trạm Độc Lập** (Trạm 1 Benchmark & Kiến trúc → Trạm 2 Thiết kế Design Gate → Trạm 3 Backend & 10-Module CMS → Trạm 4 Frontend/Mobile → Trạm 5 QA & Máy Thật → Trạm 6 Adversary Auditor 14 Cổng).
- [ ] *(Tùy chọn)* Chạy `KHOI_DONG_ORCHESTRATOR.bat` trong `E:\1STUDIO` khi muốn đăng ký dự án `1studio-factory` lên daemon `ao` (`127.0.0.1:3001`).
