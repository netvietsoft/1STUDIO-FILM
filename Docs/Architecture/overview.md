# Docs/Architecture/overview.md — Kiến Trúc Tổng Thể NextAI Software & Game/App Factory

## 1. Mô hình Kiến trúc Hợp nhất (Standard V2.1.2 Mục 35)
Mọi sản phẩm phần mềm mới và dự án tái dựng Game/App đều đi qua **một chuỗi quản trị duy nhất**:

```text
DEVELOPMENT WORKSPACE STANDARD V2.1.2
  Task ID / 14 Roles / Git Worktree / File Lock / Test / Review / Security / Agent 13 Gate
        │
        ├──► DESIGN GATE (nếu design_impact = LOW / MEDIUM / HIGH)
        │      Requirement -> UX/IA -> Prototype -> Visual QA -> Human Approval -> Freeze -> Frontend
        │
        ├──► RECONSTRUCTION ENGINE (nếu là tái dựng Game/App theo Task.txt)
        │      Authorization Gate -> APK/Source -> Evidence (OBSERVED/INFERRED/NEW_DESIGN)
        │      -> API/Domain/DB -> Brand Sanitization (NextAI) -> Parity Gate (Phase 00-20)
        │
        ▼
  DELIVERABLES (NextAI Ecosystem)
    ├── Android App/Game : apps/android/<slug>/ (Kotlin + Jetpack Compose + AdMob Test Keys)
    ├── Backend & CMS    : Backend/ (TypeScript + Node.js 20+, REST/OpenAPI, Relational & OLAP Schema)
    ├── Web Game Portal  : SOURCE/nextai_web_game_portal.html + SOURCE/games/<slug>/
    └── Real Device QA   : Samsung A50 (192.168.1.2:35977) + Agent 13 PHAN-BIEN Ledger
```

## 2. Kiến trúc từng Lớp Kỹ thuật
### 2.1. Mobile Client (Android Kotlin + Jetpack Compose)
* Kiến trúc **Clean Architecture + MVVM + UDF (Unidirectional Data Flow)** với Kotlin Coroutines/Flow.
* Mọi mã nguồn tái dựng phải đổi toàn bộ namespace về `com.nextai.solution.<app_slug>` (hoặc tập tên hợp lệ trong `Task.txt` mục 3).
* Lớp quảng cáo tách qua interface `AdsConfigProvider`, mặc định build dev/staging ép dùng Google Official Test IDs (`ERR-20261124-003`).

### 2.2. Backend & CMS (`Backend/`)
* **Stack:** TypeScript + Node.js 20+ (Express/Fastify/NestJS tùy ADR cụ thể của sản phẩm).
* **Cấu trúc tối thiểu:** `Backend/api/`, `Backend/feature/`, `Backend/services/`, `Backend/cms/`, `Backend/docs/` (kèm `openapi.yaml`, Relational schema + migration, OLAP analytics schema + seed data).
* **Dynamic Port Allocation (`Task.txt` #5 & `ACQ-20261124-002`):** Tự động dò cổng trống bằng `findAvailablePort(3002, 10000)` trong `scripts/nextai-tools.mjs` để không đụng cổng `:3001` của `Orchestrator` daemon và không dùng privileged ports `< 1024`.

### 2.3. HTML5 Web Game Portal (`SOURCE/`)
* Kho game tách riêng theo thư mục `SOURCE/games/<game-slug>/` (`Task.txt` #9).
* Cổng tổng hợp `SOURCE/nextai_web_game_portal.html` (`Task.txt` #10) tích hợp danh mục game HTML5, kết nối Backend API cổng động, và giữ slot AdSense ở chế độ `SAFE TEST MODE` cho đến khi Chủ tịch phê duyệt.

### 2.4. Asset Completeness & Legal Integrity (`Task.txt` #6–7)
* Giữ đúng thiết kế ảnh, âm thanh, hiệu ứng, icon.
* Tài nguyên thiếu chỉ được tải về từ nguồn CDN/R2/S3 nằm trong phạm vi `allowed_artifacts` của **Authorization Gate** và phải lập inventory checksum đầy đủ ở Phase 00.
