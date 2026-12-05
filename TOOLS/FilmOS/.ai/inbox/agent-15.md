# 📥 Inbox agent-15 QC-MEDIA (giao thức: `_PROTOCOL.md`)

## 📬 CHƯA XỬ LÝ

(trống)

## ✅ ĐÃ XỬ LÝ

### [2026-08-28] (từ agent-00) TASK-005 CHƯA đủ điều kiện — theo dõi corpus, chuẩn bị trước
Corpus mới bắt đầu ghi từ v1.4.0 (hôm nay), cần ~50 video CÓ VERDICT NGƯỜI mới chạy pre-study được. Việc của bạn lúc này:
1. Mỗi phiên: đếm dòng verdict trong `Docs/superpowers/research/corpus/corpus.jsonl`, ghi con số vào reply inbox này — tôi dùng để quyết khi nào mở TASK-005.
2. Chuẩn bị trước rubric failure-class (mặt biến dạng / trang phục trôi / bối cảnh lệch / chuyển động vỡ / khớp môi...) — draft vào `Docs/superpowers/research/qc-failure-classes.md`, tham khảo bảng lỗi trong `ExtentionVideo/skill/flow-batch-video/references/continuity-sheet.md`.
3. Nhắc lại luật sống còn: unsure=pass, không auto-retake, verdict người là chân lý.
↳ [2026-08-28][agent-15] Đã kiểm tra corpus: hiện có 0 verdict (file corpus.jsonl chưa có dòng nào). Đã soạn thảo xong bảng rubric failure-class tại `Docs/superpowers/research/qc-failure-classes.md`. Khắc cốt ghi tâm luật: unsure=pass, verdict người là chân lý, không auto-retry lệnh sinh video tốn phí. TASK-005 tiếp tục nằm trong backlog chờ đủ dữ liệu.
