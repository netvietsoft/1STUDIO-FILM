# Hồ sơ nhất quán (Continuity Sheet)

Lập TRƯỚC khi viết cảnh, mỗi khi kịch bản có nhân vật / bối cảnh / sản phẩm xuất hiện
ở ≥2 cảnh. Mục đích: tạo ra "cụm mô tả chuẩn" (anchor phrase) để copy NGUYÊN VĂN vào
mọi cảnh liên quan — Flow sinh từng cảnh độc lập, chỉ sự lặp lại nguyên văn mới giữ
được cùng khuôn mặt / trang phục / không gian.

## Mẫu hồ sơ (điền rồi hiển thị cho người dùng duyệt trước khi viết cảnh)

```yaml
nhân_vật:
  - id: A
    anchor: "a Vietnamese woman in her early 30s with a low bun, wearing a cream linen
             ao dai with jade earrings"   # ← cụm này copy nguyên văn vào mọi cảnh có cô ấy
    tính_cách_thể_hiện: điềm tĩnh, cử động chậm rãi
    cấm: đổi kiểu tóc, thêm phụ kiện, thay màu áo

bối_cảnh:
  - id: B1
    anchor: "a sunlit traditional Hoi An courtyard with yellow walls, wooden shutters
             and hanging silk lanterns"
    nguồn_sáng: nắng xiên buổi sáng
    cấm: vật thể hiện đại, biển hiệu chữ

sản_phẩm:
  - id: P
    anchor: "a matte black perfume bottle with a thin gold band"
    cấm: đổi tỉ lệ chai, thêm nhãn chữ
```

## Quy tắc dùng anchor

- Anchor 10–20 từ, đủ nhận dạng nhưng không nuốt hết ngân sách từ của cảnh (40–80 từ).
- Copy nguyên văn — KHÔNG diễn đạt lại, không rút gọn ("the woman" ❌).
- Trạng thái cuối cảnh trước nên khớp trạng thái đầu cảnh sau khi hai cảnh sẽ cắt liền
  (cô ấy cầm chai ở cuối cảnh 3 → cảnh 4 mở đầu vẫn đang cầm chai).

## Sửa lỗi nhất quán khi video ra sai

| Lỗi | Cách sửa |
|---|---|
| Khuôn mặt đổi giữa các cảnh | Giảm độ phức tạp hành động; anchor thêm chi tiết mặt (khoảng cách mắt, dáng mày); rút thời lượng cảnh |
| Trang phục/đạo cụ trôi | Nhắc lại đích danh trong "Maintain ..." ở cuối prompt |
| Bối cảnh lệch | Anchor bối cảnh chi tiết hơn (vật liệu, màu tường, nguồn sáng); tránh yêu cầu đổi góc quá gắt giữa 2 cảnh liền |
| Nhân vật thừa xuất hiện | Luôn giữ "no extra people" ở cuối; tả rõ "alone" trong hành động |
