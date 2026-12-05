# Architecture Overview — FilmOS

Bản đầy đủ: `../superpowers/specs/filmos-v1-extracted.md` (V1.0 + PHỤ LỤC REVIEW 18 quyết định) và `filmos-reference-system-extracted.md`. Sơ đồ trực quan: `process-model.html` (mở bằng browser).

## 5 Lớp Kiến trúc (5 Layers)
1. **Control Plane:** Orchestrator (Bộ não agent-00) / DAG Engine / Quản lý ngân sách 2 loại tài nguyên (Quota Veo accounts & USD Provider API) / Money Gate.
2. **Creative:** Story → Character/World Canon → Screenplay → Shot Planning → Film DSL mang cờ `honored|aspirational`.
3. **Compile & Route:** Router v1 rule-based phân luồng shot theo capability data trong `provider-profiles/*.json`.
4. **Execution:** `ExecutorProvider` (Chrome extension MV3 trusted-input điều khiển N acc Veo/Flow) kết hợp `ApiProvider` (Seedance, Kling...).
5. **Post-Production & QC:** Human-in-the-loop QC → Retake delta (theo `take_limit`) → Edit/Voice → Master.

## Nguyên lý Cốt lõi
- **Continuity 2 lớp:** Declared (kịch bản/canon quy định) và Observed (QC duyệt mới commit).
- **Vòng lặp Corpus:** Pipeline thu thập `reference_usage` + video verdict từ hệ thống tiền thân (ExtentionVideo v1.4.0) và FilmOS để nuôi ngược router, prompt engine và QC scorer.
- **Hệ điều hành 16 AI Agents:** 10 active + 6 standby phối hợp chặt chẽ qua cơ chế Inbox/Tasks máy-đọc-được.

*(File này sẽ được cập nhật chi tiết theo bản V1.1 Hợp nhất sau khi TASK-003 nghiệm thu hoàn tất).*
