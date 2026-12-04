# Docs/CAU_TRUC_THU_MUC.md — Bản Đồ Thư Mục Chuẩn (`VAN-HANH`)

Workspace áp dụng **Development Workspace Standard V2.1.2** với profile **`CORE + PRODUCT + RECONSTRUCTION`** (`design_gate: true`, `ai_data: false`). Theo quy tắc mục 1 của Standard, không tạo folder rỗng chỉ để giống template — các folder sản phẩm (`Backend/`, `apps/`, `reconstruction-input/`, `design/`) được khởi tạo khi tiếp nhận sản phẩm/task cụ thể.

```text
VAN-HANH/                                   # Git Repository Root (nhánh gốc: main)
├── README.md                               # Giới thiệu & hướng dẫn chạy nhanh
├── AGENTS.md                               # Canonical Runtime Law (TIER 0)
├── PROJECT_ERROR.md                        # Canonical Durable Error Memory (ERR-YYYYMMDD-NNN)
├── ACQUIREMENTS.md                         # Canonical Distilled Knowledge (ACQ-YYYYMMDD-NNN)
├── CLAUDE.md                               # Tool adapter pointer cho Claude Code
├── .clinerules                             # Tool adapter pointer cho Cline/Codex/Agy/Cursor
├── .gitignore                              # Loại trừ worktrees/, build, APK, secrets
├── .env.example                            # Mẫu biến môi trường (Test keys, dynamic port, ADB)
├── goals.md                                # Mục tiêu 3 trụ cột: Software, Reconstruction, QA
├── Task.txt                                # Đặc tả 10 yêu cầu tái dựng Game/App NextAI
├── UPDATETODOS.md                          # Bảng tiến độ tổng thể của Agent 0
├── Tasksrequiring.md                       # Danh sách key/cấu hình production chờ Chủ tịch điền
├── PROJECT_MEMORY.md                       # Bối cảnh vận hành hiện tại
├── TASK_LOG.md                             # Nhật ký tiến độ task
├── KHOI_DONG_ORCHESTRATOR.bat              # Launcher khởi động & đồng bộ `ao` CLI
├── HUONG_DAN_TICH_HOP_ORCHESTRATOR.md      # Hướng dẫn tích hợp `ao` CLI
├── DAC_TA_SU_DUNG_TU_A_DEN_Z.md            # Hướng dẫn vận hành hằng ngày A-Z
├── Development_Workspace_Standard_V2.1_Design_Gated 29-9-2026.txt  # Meta-Standard (TIER 2)
│
├── Docs/                                   # Tài liệu canonical dành cho con người & Agent
│   ├── rules.md                            # Luật kỹ thuật canonical (TIER 0)
│   ├── CAU_TRUC_THU_MUC.md                 # Tài liệu này
│   ├── Architecture/overview.md            # Kiến trúc Software & Reconstruction
│   ├── Agents/                             # Định nghĩa 14 vai trò chuẩn (Agent 0 -> Agent 13)
│   ├── Workflows/                          # development.md, design.md, reconstruction.md
│   ├── Design/DESIGN_SYSTEM.md             # Design System canonical NextAI
│   ├── Reconstruction/overview.md          # Quy chuẩn Reconstruction Phase 00-20 & Parity
│   └── Changelog/CHANGELOG.md              # Product Changelog
│
├── .ai/                                    # Trạng thái & governance machine-readable (v2.1.2)
│   ├── project.yaml                        # Cấu hình profile, stack, gates, NextAI rules
│   ├── agents.yaml                         # Quyền hạn 14 vai trò (writable/forbidden)
│   ├── state.json                          # Trạng thái vận hành (single-writer, revision)
│   ├── locks.json                          # File lock / lease / fencing_token
│   ├── schemas/                            # JSON Schemas chuẩn giao tiếp giữa Agent
│   └── reconstruction/ledger.json          # Sổ cái tiến độ tái dựng từng feature/game
│
├── .agents/ & .claude/                     # Thin tool adapters (KHÔNG sao chép canonical law)
│   ├── rules/                              # workspace-standard.md, design-gate.md
│   ├── agents/ui-designer/agent.md         # Map -> Docs/Agents/designer.md
│   └── skills/                             # design-mode, software-product-delivery,
│                                           # game-app-reconstruction, adversary-qa-gate
│
├── scripts/                                # Công cụ Node.js zero-dependency & PowerShell
│   ├── bootstrap_orchestrator.ps1          # Tích hợp `ao` (project, 4 Cues, 2 Cron --kind worker)
│   ├── verify.mjs / verify.sh              # Cổng kiểm định tự động toàn workspace
│   ├── validate-project-memory.mjs / .sh   # Validator PROJECT_ERROR.md & ACQUIREMENTS.md
│   └── nextai-tools.mjs                    # Port scanner 3002-10000, Brand/AdMob sanitizer, ADB health
│
├── KE-HOACH-CEO/                           # Kế hoạch, Spec & Escalation trình Chủ tịch Tony
├── NHIEM-VU/                               # Gói nhiệm vụ Agent 0 giao cho các Agent
├── AGENT-BAO-CAO/                          # Báo cáo `<Agent_X>-Name_<Bao-cao-so-x>`
├── PHAN-BIEN/                              # 6 Cổng Phản Biện Đối Kháng của Agent 13
│   ├── README_QUY_TRINH_PHAN_BIEN.md
│   └── SO-CAI-DOI-KHANG/                   # LEDGER_DOI_KHANG.json, AUDIT_SUMMARY.md
├── NHIEM-VU-LAM-LAI/                       # Đầu việc bị Agent 13 trả về + AUTO_RETRY_ADB_SAMSUNG_A50.bat
└── SOURCE/                                 # Cổng Web Game HTML5 & kho game riêng (`SOURCE/games/`)
```
