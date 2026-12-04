# Docs/Reconstruction/overview.md — Tổng Quan Reconstruction Engine

Tài liệu tóm tắt vận hành nhanh cho nhánh **Tái dựng (Rea) Game & App** theo Standard V2.1.2 (Mục 36–46) và [`Task.txt`](../../Task.txt).

## 1. Quy tắc bất biến
1. **Không sửa bản gốc:** Mọi tệp APK, decompiled Java/Smali, manifest, resources đầu vào đặt trong `reconstruction-input/` ở chế độ chỉ đọc.
2. **Code Mapping 2 chiều:** Không dịch máy 1:1 theo tên class obfuscate (`a.b.c`). Luôn lập bản đồ theo trách nhiệm và hành vi (`source_artifact`, `source_symbol`, `observed_responsibility`, `target_module`, `mapping_type`, `evidence`, `confidence`).
3. **Phân tách 3 nhãn Evidence:** `OBSERVED` (có source reference + evidence_id), `INFERRED` (ghi rõ reasoning + validation_needed), `NEW_DESIGN` (thiết kế mới bổ sung).
4. **Sổ cái kép nhất quán:**
   * [`.ai/reconstruction/ledger.json`](../../.ai/reconstruction/ledger.json): Trạng thái tái dựng & parity score theo từng feature (`behavior`, `ui`, `api`, `data`, `error`, `side_effect`).
   * [`PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json`](../../PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json): Chứng nhận đối kháng độc lập của **Agent 13**.

## 2. Ngưỡng Parity Gate mặc định (`.ai/project.yaml`)
* `behavior_parity >= 0.95`
* `ui_parity >= 0.95`
* `api_parity == 1.00`
* `data_parity >= 0.98`
* `critical_features_must_pass == true`
* `max_unvalidated_inference_for_critical_feature == 0`

Không được công bố tỷ lệ % nếu chưa có test case cụ thể và mẫu số rõ ràng.
