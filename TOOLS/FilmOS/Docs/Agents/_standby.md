# Agent STANDBY (03 Frontend · 04 Integration/API · 05 Payment · 09 Security · 10 DevOps · 11 Designer)

Các agent này CHƯA có việc ở phase hiện tại (Phase −1 đo kinh tế → P0 khóa lõi). Xem lộ trình D-T4 trong `Docs/Decisions/decision-log.md`.

## Khi nào được kích hoạt (agent-00 quyết, sửa `.ai/agents.yaml` + viết charter riêng)
| Agent | Kích hoạt khi | Việc đầu tiên dự kiến |
|---|---|---|
| 09 Security | P0 bắt đầu code | Soát credential encrypt AES-GCM, secret scan, review job_queue chống spoof |
| 04 Integration/API | P2 (ApiProvider) | Adapter Seedance/Kling theo provider-profiles + statusBatch |
| 10 DevOps | P1 chạy dài | Script chạy local + backup SQLite + log rotate |
| 03 Frontend + 11 Designer | P4+ (Web Studio — đã lùi theo D-T4) | Dashboard SSE + board sản xuất |
| 05 Payment | KHÔNG DÙNG | FilmOS không có thanh toán; kinh tế quota/tiền thuộc MONEY GATE (agent-00 + agent-15) |

## Luật cho agent standby
- KHÔNG nhận task, KHÔNG sửa file nào trong repo khi chưa được kích hoạt trong `.ai/agents.yaml`.
- Được đọc mọi docs để chuẩn bị. Muốn đề xuất việc → ghi vào `.ai/inbox/agent-00.md` cho Bộ não, kèm lý do.
