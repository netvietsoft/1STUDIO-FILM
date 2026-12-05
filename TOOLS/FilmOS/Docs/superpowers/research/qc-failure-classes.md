# FilmOS — QC Media Failure Classes Rubric (V1.0)

> **Tài liệu chuẩn bị cho TASK-005 (Pre-study QC Scorer)**  
> **Tác giả:** `agent-15` (QC-MEDIA)  
> **Tham chiếu:** `Docs/Agents/agent-15-qc-media.md`, `Docs/rules.md` (MONEY GATE), `ExtentionVideo/skill/flow-batch-video/references/continuity-sheet.md`, Quyết định D-T2 / D-6A.

---

## 1. Nguyên tắc cốt lõi (Core Principles)

1. **MONEY GATE & Human-in-the-loop:**
   - QC v1 chỉ **GỢI Ý** điểm và cờ cảnh báo — verdict cuối cùng luôn thuộc về con người (HUMAN PIN).
   - **CẤM** kích hoạt auto-retake khi pre-study chưa đạt benchmark Precision/Recall được phê duyệt.
   - **CẤM** auto-retry lệnh sinh video trả phí trong mọi trường hợp.
2. **Luật an toàn chi phí: `Unsure = PASS`**
   - Nếu VLM Scorer phân vân hoặc độ tin cậy thấp, mặc định xếp loại `PASS` (đẩy sang người duyệt thủ công) để tránh retake oan làm lãng phí credit/ngân sách.
3. **Ground-Truth:**
   - Nhãn thật 100% lấy từ verdict của con người trong `Docs/superpowers/research/corpus/corpus.jsonl`.
4. **Cấu trúc dữ liệu kết quả QC (QCResult Schema):**
   - Bắt buộc chứa metadata: `scorer { model, prompt_version, calibrated_at }`.

---

## 2. Bảng phân loại lỗi (Failure Classes Taxonomy)

| Mã lỗi (Class ID) | Tên lỗi | Trục đánh giá (Axis) | Mô tả chi tiết & Dấu hiệu nhận biết | Mức độ nghiêm trọng (Severity) | Tiềm năng Auto-Retake (Post Pre-Study) |
|---|---|---|---|---|---|
| `FC_FACE_IDENTITY` | Trôi danh tính / Biến dạng khuôn mặt | Identity | Mặt nhân vật thay đổi cấu trúc so với anchor/cảnh trước, khoảng cách mắt/mũi/miệng biến dạng, đổi chủng tộc/tuổi. | Critical | Trung bình (Cần threshold cao ≥ 0.92) |
| `FC_ANATOMY_GLITCH` | Lỗi giải phẫu / Dị tật cơ thể | Motion / Anatomy | Tay 6 ngón, khớp tay chân gãy gập phi tự nhiên, khuôn mặt tan chảy hoặc nhân đôi mắt/miệng khi chuyển động. | Critical | Cao (Dễ nhận diện qua spatial anomaly) |
| `FC_WARDROBE_DRIFT` | Trôi trang phục & Đạo cụ | Continuity | Màu áo, kiểu tóc, phụ kiện (bông tai, nón) tự động thay đổi, biến mất hoặc xuất hiện đạo cụ lạ giữa các shot liền kề. | Major | Thấp (Cần cross-shot context) |
| `FC_ENVIRONMENT_DRIFT` | Lệch bối cảnh / Nguồn sáng | Continuity | Kiểu kiến trúc đổi khác anchor, nguồn sáng/thời điểm trong ngày nhảy đột ngột, xuất hiện vật thể ngoại lai (xe hơi trong bối cảnh cổ trang). | Major | Thấp (Cần cross-shot context) |
| `FC_MOTION_COLLAPSE` | Vỡ chuyển động / Morphing | Motion | Vật thể bị tan biến/biến hình (morphing) phi vật lý khi di chuyển nhanh, giật lag khung hình nặng, camera trôi mất kiểm soát. | Critical | Cao (Phát hiện optical flow glitch) |
| `FC_EXTRA_ENTITY` | Thực thể thừa (Ghosting / Extra People) | Composition | Xuất hiện người thừa/bóng ma phía sau dù prompt yêu cầu `alone`/`no extra people`, nhân vật bị phân thân. | Minor/Major | Trung bình |
| `FC_LIP_SYNC_MISMATCH` | Lệch khẩu hình / Khớp môi | Audio/Visual (P3+) | Khẩu hình nhân vật không khớp với nhịp thoại audio hoặc miệng không mở khi phát âm (áp dụng khi có thoại). | Major | Thấp (Phụ thuộc module Sync riêng) |

---

## 3. Quy trình đánh giá của VLM Scorer (Scoring Pipeline)

```mermaid
flowchart TD
    Video[Video Candidate / Take] --> Extract[Extract Keyframes & Motion Vectors]
    Extract --> PromptRef[Inject Anchor Continuity & Prompt Spec]
    PromptRef --> VLM[VLM Scorer Evaluation]
    VLM --> ScoreCalc[Calculate Confidence & Class Scores]
    ScoreCalc --> CheckThreshold{Confidence >= Threshold?}
    CheckThreshold -- Không chắc chắn (Unsure) --> Pass[Verdict: PASS - Unsure Flag]
    CheckThreshold -- Chắc chắn lỗi --> SuggestFail[Suggest: FAIL + Failure Class Code]
    Pass --> Human[Human Reviewer in Studio]
    SuggestFail --> Human
    Human --> FinalVerdict{Human Verdict}
    FinalVerdict -- Approved --> CommitObserved[Commit Continuity Observed]
    FinalVerdict -- Rejected --> HumanRetake[Human Triggers Retake with Delta]
```

---

## 4. Kế hoạch đo lường Pre-Study (TASK-005 Benchmark)

Khi `corpus.jsonl` thu thập đủ ≥ 50 video có verdict từ người:
1. **Dataset Split:**
   - 30 video: Hiệu chuẩn prompt & threshold cho VLM (Calibration Set).
   - 20 video: Đánh giá mù (Blind Test Set).
2. **Metrics bắt buộc theo từng Failure Class:**
   - **Precision:** TP / (TP + FP) (Đảm bảo khi báo lỗi thì 90%+ thực sự là lỗi, không gây retake oan).
   - **Recall:** TP / (TP + FN) (Tỉ lệ bắt được lỗi hỏng thực tế).
3. **Ngưỡng khuyến nghị ban đầu:**
   - Precision Target: ≥ 0.90
   - Recall Target: ≥ 0.85
   - Ngưỡng cho phép auto-retake: Chỉ mở cho các Failure Class đạt Precision ≥ 0.95 sau kiểm định.
