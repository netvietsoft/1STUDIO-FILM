# Docs/Workflows/reconstruction.md — Quy Trình Tái Dựng ("Rea") Game & App (`Task.txt` + Standard V2.1.2)

> Hợp nhất 10 yêu cầu bắt buộc trong [`Task.txt`](../../Task.txt) với Pipeline **Phase 00–20** của **Development Workspace Standard V2.1.2 (Mục 36–46)**.

---

## 1. Cổng Ủy Quyền Bắt Buộc (Authorization Gate — Mục 36)
Trước khi chạy Phase 00, task reconstruction PHẢI có:
* `authorization_reference`: `owner | contract | license | written_approval | internal_project`
* `authorization_status`: `approved`
* `allowed_artifacts`, `allowed_operations`, `prohibited_operations`, `data_handling_policy`

Nếu thiếu hoặc hết hạn $\rightarrow$ chuyển `BLOCKED` và gửi `ao report --needs-input`. **Cấm** dùng pipeline để vượt DRM, access control, thanh toán, anti-abuse hoặc đánh cắp secrets/credentials.

## 2. Evidence Model — Luật Chống Suy Diễn Sai (Mục 37)
Mọi phát hiện phải phân loại chính xác 1 nhãn kèm `evidence_id` và `confidence`:
* **`OBSERVED`:** Trực tiếp thấy trong APK/decompile/manifest/resources/capture hợp lệ (`confidence` 0.95–1.00).
* **`INFERRED`:** Suy luận từ nhiều evidence; phải ghi rõ reasoning & `validation_needed`.
* **`NEW_DESIGN`:** Thiết kế mới chủ động bổ sung (ví dụ CMS quản trị, cải tiến bảo mật) — không được gán là hành vi của app gốc.

## 3. Pipeline 20 Phase tích hợp 10 Yêu cầu `Task.txt`

| Giai đoạn | Phase (Standard V2.1.2) | Đối chiếu `Task.txt` & Đầu ra bắt buộc |
|---|---|---|
| **1. Ingestion & Discovery** | `Phase 00` Source Ingestion $\rightarrow$ `Phase 05` Domain Discovery | Tiếp nhận APK/source vào `reconstruction-input/` (không sửa bản gốc), lập inventory checksum, callgraph, network, API Knowledge Graph, domain, code mapping 2 chiều (`source -> target`). |
| **2. Specs & Architecture** | `Phase 06` Behavior Spec $\rightarrow$ `Phase 10` OpenAPI Contract | Viết Behavior Spec Given/When/Then; thiết kế kiến trúc Android **Kotlin + Jetpack Compose** (`Task.txt` #1) và **Backend TypeScript + Node.js** (`Task.txt` #5); chốt Relational & OLAP Schema + `Docs/Contracts/openapi.yaml`. |
| **3. Brand, Ads & Assets** | Áp dụng xuyên suốt `Phase 11–13` | Xóa sạch 100% brand gốc sang hệ **NextAI** (`com.nextai.solution.*` — `Task.txt` #2–3); khóa cứng **Google AdMob Test Keys** (`Task.txt` #4); giữ nguyên thiết kế asset & tải đủ 100% asset còn thiếu từ nguồn hợp lệ (`Task.txt` #6–7). |
| **4. Full-Stack Build** | `Phase 11` Backend $\rightarrow$ `Phase 14` Infra | Dựng `Backend/` (API + CMS + seed data, quét cổng trống `3002..10000` qua `scripts/nextai-tools.mjs`); dựng Android Kotlin Compose tại `apps/android/<slug>/`; gom kho game tại `SOURCE/games/<slug>/` và nhúng vào `SOURCE/nextai_web_game_portal.html` (`Task.txt` #9–10). |
| **5. Test, Parity & Security** | `Phase 15` Integration $\rightarrow$ `Phase 19` Performance | Chạy unit/integration/parity test đo tách bạch (`behavior`, `ui`, `api`, `data`, `error`, `side_effect`); cài & test APK trên thiết bị thật **Samsung A50 (`192.168.1.2:35977`)** (`Task.txt` #8; nếu offline báo `STANDBY_WAIT_WIFI_PAIR` + `ao report --stuck`); chạy `node scripts/nextai-tools.mjs scan-brand` & `scan-ads`. |
| **6. Adversary Gate & Release** | `Phase 20` Deployment + Agent 13 | Nộp `PROOF_*` vào `PHAN-BIEN/BANG-CHUNG-XAC-MINH/` để **Agent 13** thẩm định qua 6 cổng và ghi `VERIFIED_AND_ACCEPTED` vào `LEDGER_DOI_KHANG.json` & `.ai/reconstruction/ledger.json`. Escalate Chủ tịch qua `Tasksrequiring.md` trước khi bật Live Keys / phát hành Store. |
