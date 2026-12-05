# Corpus — ground-truth từ pipeline ExtentionVideo (TASK-001 · D-C1)

`corpus.jsonl` trong thư mục này do **flow-bridge** ghi (append-only, mỗi dòng 1 sự kiện JSON).
Nguồn phát sinh: extension "Claude to Flow" v1.4.0 — đệm sự kiện trong `chrome.storage.local`,
flush sang `POST http://127.0.0.1:8765/corpus` mỗi 30s (at-least-once; bridge dedupe theo `event_id`).
Đổi chỗ ghi: đặt env `FLOW_CORPUS_PATH` cho bridge (mặc định trỏ vào thư mục này, resolve tương đối từ `ExtentionVideo/bridge/`).

## Schema dòng

### `type: "generation"` — 1 dòng cho MỖI attempt gửi cảnh lên Flow (take ≠ test: retry là dòng mới)
```json
{
  "event_id": "q1756380000000-SHOT_001-1756380012345",
  "ts": "2026-08-28T10:00:12.345Z",
  "type": "generation",
  "batch": "q1756380000000",
  "shot_label": "SHOT_001",
  "prompt": "SHOT_001: A turtle walks... (đúng nguyên văn text đã gõ vào composer, gồm prefix nếu bật)",
  "status": "sent | error | interrupted",
  "error": "chỉ có khi status=error",
  "account": "nhãn tài khoản Veo (Options → accountLabel)",
  "provider": "veo-flow",
  "transport": "extension"
}
```

### `type: "verdict"` — người đánh 👍 Đạt / 👎 Hỏng trong popup (đánh lại = dòng mới, lấy dòng mới nhất theo `ts`)
```json
{
  "event_id": "q1756380000000-SHOT_001-verdict-1756380499000",
  "ts": "2026-08-28T10:08:19.000Z",
  "type": "verdict",
  "batch": "q1756380000000",
  "shot_label": "SHOT_001",
  "prompt": "prompt gốc của cảnh (không prefix)",
  "verdict": "pass | fail",
  "verdict_reason": "tùy chọn — chỉ khi fail và người dùng nhập",
  "account": "..."
}
```

`status: "interrupted"` = worker extension bị kill giữa lúc gửi — attempt CÓ THỂ đã vào Flow (tốn credit) nhưng kết quả không xác nhận được; khi đo kinh tế nên đếm riêng nhóm này.

## Quy tắc join
- 1 đợt kịch bản = 1 `batch` (bền qua Dừng/Tiếp tục; đổi khi tạo hàng đợi mới).
- Video file khớp theo `shot_label`: Flow Downloader V2 đặt tên `SHOT_XXX_4K.mp4` — corpus KHÔNG có video_url
  (Flow không lộ URL cho extension), ghép offline bằng nhãn + thời gian batch.
- Attempt cuối cùng theo `ts` của mỗi (batch, shot_label) là kết quả hiện hành; verdict mới nhất theo `ts` là verdict hiện hành.

## Ai dùng
- TASK-002 (đo kinh tế Phase −1): đếm attempt, fail-rate, throughput theo account.
- TASK-005 (pre-study QC scorer 50 video): cặp (video, verdict người) làm ground-truth precision/recall.
- FilmOS Router/DSL honored-flags: bằng chứng prompt nào ăn, provider tôn trọng field nào.
