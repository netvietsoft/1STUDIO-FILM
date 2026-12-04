# HƯỚNG DẪN TÍCH HỢP & VẬN HÀNH `OrchestratorInc/agent-orchestrator` (`VAN-HANH`)

Workspace `VAN-HANH` được chuẩn hóa theo **Development Workspace Standard V2.1.2** (`CORE + PRODUCT + RECONSTRUCTION`, `design_gate: true`) dành riêng cho **Phát triển Phần mềm & Tái dựng (Rea) Game/App** theo [`Task.txt`](Task.txt).

---

## BƯỚC 1: Kiểm tra ứng dụng `Orchestrator` Desktop & CLI (`ao`)
* Ứng dụng Desktop cài tại `E:\orchestrator` (`agent-orchestrator.exe` + `resources\daemon\ao.exe`).
* Không cần clone hay chỉnh sửa mã nguồn của `OrchestratorInc/agent-orchestrator`.

## BƯỚC 2: Đồng bộ Dự án, 4 Cues & 2 Lịch Tự Hành (`--kind worker`)
Nhấp đúp [`KHOI_DONG_ORCHESTRATOR.bat`](KHOI_DONG_ORCHESTRATOR.bat) (hoặc chạy `powershell -ExecutionPolicy Bypass -File scripts/bootstrap_orchestrator.ps1`). Script tự động:
1. Tìm `ao.exe`, thêm vào User `PATH` và đảm bảo daemon ở trạng thái `"state": "ready"`.
2. Đăng ký Git repo `VAN-HANH` với Project ID **`nextai-factory`**, nhánh gốc `main`, nạp canonical law [`AGENTS.md`](AGENTS.md), tự chọn AI harness đã authorized (`agy` / `claude-code` / `codex`).
3. Nạp **4 Project Cues chuẩn Phần mềm & Game/App**:
   1. `1. Phat trien Phan mem / Tinh nang moi (Standard V2.1.2)`
   2. `2. Tai dung (Rea) Game/App sang NextAI (Task.txt + Phase 00-20)`
   3. `3. Phan bien doi khang & Kiem dinh QA (Agent 13 - PHAN-BIEN)`
   4. `4. Kiem tra Workspace & Project Memory (Node.js)` $\rightarrow$ `node scripts/verify.mjs`
4. Nạp **2 Lịch Tự Hành (`Asia/Ho_Chi_Minh`) chạy ở chế độ `--kind worker`** (tránh xung đột với phiên Orchestrator chính — xem `ERR-20261124-001`):
   * **`08:00` sáng:** `Ca sang 08:00 - Quet Task & Kiem tra Workspace`
   * **`20:30` tối:** `Ca toi 20:30 - Kiem dinh Agent 13 & Tong ket`

## BƯỚC 3: Kết nối Điện Thoại (`AO Mobile`) *(Tùy chọn)*
1. Nếu muốn nhận Push Notification và duyệt từ xa qua điện thoại, cài thêm `cloudflared` (hoặc cài trực tiếp qua **Orchestrator Desktop $\rightarrow$ Settings $\rightarrow$ Connect Mobile**).
2. Quét mã QR bằng app **AO Mobile** để duyệt Design Gate, Escalation, hoặc thay Live AdMob/AdSense Keys.

## CÁCH GIAO VIỆC HẰNG NGÀY
* **Làm phần mềm / tính năng mới:** Mở phiên Orchestrator trong dự án `nextai-factory` $\rightarrow$ bấm **Cue #1** và nhập yêu cầu sản phẩm.
* **Tái dựng (Rea) Game / App:** Đặt source/APK đầu vào vào `reconstruction-input/<ten-app>/` (kèm `authorization_reference`) $\rightarrow$ bấm **Cue #2** và chỉ rõ thư mục đầu vào.
* **Kiểm toán Agent 13 / Kiểm tra nhanh:** Bấm **Cue #3** (đối kháng 6 cổng) hoặc **Cue #4** (`node scripts/verify.mjs`).
