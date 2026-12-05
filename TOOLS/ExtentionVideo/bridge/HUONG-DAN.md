# Kết nối Claude Desktop với Flow Extension — hướng dẫn cho mọi người

## Cách 1 — DỄ NHẤT: double-click file cài (khuyên dùng, không cần biết IT)

1. Double-click file **`flow-bridge.mcpb`** (trong thư mục này)
2. Claude Desktop mở hộp thoại → bấm **Install** (Cài đặt)
3. Xong! Vào **Settings → Extensions** sẽ thấy "Flow Bridge" với nút bật/tắt

> Không cần cài Node, không cần sửa file gì — Claude Desktop tự lo hết.
> Nếu double-click không mở Claude Desktop: mở Claude Desktop → Settings → Extensions → kéo thả file .mcpb vào.

## Cách 2 — double-click file setup.bat (máy đã có Node.js)

1. Double-click **`setup.bat`** → cửa sổ đen hiện "[OK] Da ghi cau hinh"
2. **Thoát hẳn Claude Desktop**: chuột phải icon Claude ở khay hệ thống (góc phải taskbar) → **Quit**
3. Mở lại Claude Desktop → Settings → Developer → thấy **flow-bridge**

## Cách dùng hằng ngày (sau khi cài 1 lần)

Mở Claude Desktop, chat bình thường:

> **"Soạn kịch bản 10 cảnh video quảng cáo giày thể thao, tông năng động, rồi gửi sang Flow extension"**

- Claude tự soạn 10 prompt và bấm gửi (tool `send_scenes_to_flow`)
- Icon extension trên Chrome hiện **số 10** màu xanh
- Mở Chrome → vào Google Flow → bấm icon extension → **▶ Chạy**
- Muốn khỏi bấm gì luôn: nói thêm *"và tự chạy luôn"* (hoặc bật "Tự Chạy khi nhận" trong Options của extension)

## Nếu không thấy kịch bản sang extension

1. Claude Desktop: Settings → Developer/Extensions → flow-bridge có đang chạy (running)?
2. Chrome: icon extension → popup → bấm nút **📥 Nhận kịch bản từ Claude Desktop**
3. Hỏi Claude: *"kiểm tra flow bridge status"* — Claude sẽ báo extension có đang kết nối không
