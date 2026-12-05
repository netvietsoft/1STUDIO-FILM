# Decision Log — FilmOS

Quyết định đã chốt qua /plan-eng-review 27/08/2026 (4 section + outside voice cross-model). Chi tiết đầy đủ + bối cảnh: `Docs/superpowers/specs/filmos-v1-extracted.md` (PHỤ LỤC REVIEW). Đảo bất kỳ quyết định nào = tạo ADR mới trong `Docs/ADR/` có Context/Decision/Rejected/Impact.

| # | Quyết định | Ghi chú |
|---|---|---|
| D-3B | **FilmOS xây GREENFIELD độc lập** — không retrofit lên AI Studio/ExtentionVideo; pipeline cũ tiếp tục sản xuất | Chủ dự án chọn ngược khuyến nghị — ràng buộc thiết kế |
| D-1A | Provider Gateway 2 transport: `ApiProvider` + `ExecutorProvider` (browser/account-bound: không cancel, concurrency=1/acc, status best-effort) | Đường Veo-extension là provider hạng nhất |
| D-2A | Continuity state 2 lớp `declared` (từ DSL) + `observed` (Vision QC từ frame thật); lệch → violation; chỉ commit observed sau QC PASS | Khớp Reference System §2.7/§10 |
| D-4A | Film DSL: `dsl_version` semver + namespace `x_provider{}` escape hatch | Shot Manifest đã có `schema: filmos.shot.v1` |
| D-T3 | Mỗi field DSL mang cờ `honored\|aspirational` theo (provider, transport) từ bằng chứng A/B; Repair/Router CẤM vặn field aspirational | Chống "vặn núm chưa nối dây" |
| D-5A | Event taxonomy thêm `account.*`, `credential.*`, `executor.*`, `provider.degraded` | Payload chuẩn {account_id, provider, reason} |
| D-6A | QCResult mang `scorer{model, prompt_version, calibrated_at}` + golden eval cho scorer + luật unsure=pass | |
| D-T2 | **QC v1 = human-in-loop**: VLM gợi ý, người approve/retake 1-click; auto-retake mở per failure-class sau pre-study 50 video đạt precision/recall | |
| D-7A | Router v1 = rule-based (hard constraints + bảng ưu tiên theo shot type), log lý do; scoring formula là v2 khi có dữ liệu ledger | |
| D-8B | **Hierarchy 10 tầng BẮT BUỘC tường minh** (ORGANIZATION→…→TAKE), không tầng suy biến | Chủ dự án chọn — nhất quán tuyệt đối |
| D-9A | Test Strategy trong contract: schema-validate mọi artifact + golden replay + bench_runner cho gates + concurrency test + mock providers | |
| D-10A | Adapter bắt buộc `statusBatch` + map đủ terminal states; progress = counter cộng dồn + reconcile định kỳ | |
| D-T1 | **Phase −1 đo kinh tế trên transport thật** trước khi code: quota/phim, throughput, fail-rate; cost model tách quota-account ≠ money-API; retake trên acc subscription mặc định cần duyệt tay; **acceptance #1 = thay được pipeline hiện tại** | |
| D-T4 | Lộ trình tái sắp: P−1 đo → P0 khóa lõi nhỏ (ID/event/provider IF; DSL/QC để draft) → P1 slice CÓ voice+edit → P2 capability verify → P3 Continuity → P4+ Studio; mỗi phase có duration + kill-criteria | |
| D-T5 | Chung sống 2 hệ: pipeline cũ freeze bugfix-only (+ngoại lệ ghi corpus); cutover khi đạt acceptance #1 liên tục 2 tuần; có kill/pivot-criteria | |
| D-M1..4 | Skill=thin client qua MCP shim · Khảo sát vi-VN (TTS/lipsync/ASR) trong P−1 · Idempotency tách dedupe-on-submission ≠ retake chủ đích · Retention: take rejected giữ N ngày, approved giữ vĩnh viễn | |
| D-C1 | Harvest corpus JSONL ngay từ pipeline đang chạy (prompt, video, verdict người) — ground-truth cho scorer/router/DSL honored | TASK-001 |
| D-R5 | 5 bổ sung cho Reference System v1.1: scorer contract trong qc_contract; bảng `provider_bindings` (Kling element_id hết hạn 30 ngày); `x_provider` trong manifest; scope thêm sequence/beat; ngưỡng 0.90/0.88 chờ pre-study | Xem ĐỐI CHIẾU trong filmos-reference-system-extracted.md |
