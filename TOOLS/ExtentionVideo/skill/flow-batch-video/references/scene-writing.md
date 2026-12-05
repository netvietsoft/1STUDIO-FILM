# Quy tắc viết scene prompts nâng cao (cho Google Flow / Veo)

Chưng cất từ cinematic-director + ai-video-storyboard (MIT, wangzhang-wu/agentic-video-skills),
tinh chỉnh cho Veo/Flow. Đọc file này TRƯỚC khi viết kịch bản nhiều cảnh.

## 1. Visual Theme — khóa TRƯỚC khi viết cảnh nào

Insight cốt lõi: **nhất quán hình ảnh giữa các cảnh quan trọng hơn từng cảnh đẹp riêng lẻ**.
6 clip đẹp mà lệch tông không ráp nổi thành 1 video; 6 clip vừa vừa nhưng đồng bộ thì ráp mượt.

Trước khi viết cảnh, chốt 5 dòng và LẶP LẠI chúng trong MỌI prompt:

- **Bảng màu**: 3–5 màu cụ thể (VD: warm amber, deep teal, cream white)
- **Ánh sáng**: golden hour / neon / overcast / cinematic rim light...
- **Ống kính**: shallow depth of field / deep focus / wide angle / macro
- **Chất phim**: clean digital / 16mm grain / anamorphic / 35mm
- **Ngôn ngữ chuyển động**: locked-off / slow dolly only / gimbal smooth / handheld

## 2. Công thức 1 cảnh (Veo text-to-video)

```
[Camera: cỡ cảnh + góc + chuyển động]. [Chủ thể CỤ THỂ với đặc điểm nhận dạng],
[MỘT hành động chính có nhịp độ và hướng]. [Môi trường phản ứng nhẹ].
End with [tư thế/bố cục kết rõ ràng]. [Visual Theme: màu + ánh sáng + ống kính + chất phim].
No text, no watermark, no extra people.
```

Quy tắc an toàn chống AI-video hỏng: **mỗi cảnh chỉ 1 hành động chính + 1 hành vi camera
+ 1 chuyển động môi trường**. Camera mặc định tĩnh hoặc push-in chậm; chỉ dùng động tác
camera phức tạp khi phục vụ câu chuyện. Luôn có "End with..." — thiếu điểm kết là lý do
phổ biến nhất khiến video ra vô hồn.

Chủ thể phải cụ thể: "a woman" → "a barista in her late 20s with wavy auburn hair,
wearing a denim apron". Cấm tính từ sáo rỗng: cinematic, masterpiece, high quality,
emotional, dramatic atmosphere — chúng không thay được chỉ dẫn cụ thể.

## 2b. Âm thanh (Veo 3 sinh audio đồng bộ)

Veo 3/3.1 tạo được tiếng động + nhạc nền + thoại. Thêm 1 câu audio cuối prompt khi cần:
- Tiếng môi trường: `Audio: gentle rain on tin roof, distant thunder.`
- Nhạc: `Audio: soft lo-fi piano, slow tempo.`
- Thoại (dùng dè — dễ lệch khẩu hình): `Audio: the woman whispers in Vietnamese: "Về nhà thôi."`
Mỗi cảnh tối đa 1–2 lớp âm thanh; đừng mô tả cả bản phối. Video quảng cáo thường chỉ cần
tiếng môi trường (nhạc lồng sau khi dựng).

## 2c. Tỉ lệ khung theo nền tảng

Extension KHÔNG đổi được tỉ lệ — người dùng chỉnh 1 lần trong settings composer của Flow
(chip cạnh model). Nhắc họ trước khi Chạy: TikTok/Reels/Shorts = **9:16**, YouTube ngang =
**16:9**, feed vuông = 1:1 (nếu Flow hỗ trợ). Nội dung cảnh cũng phải viết THEO khung dọc
hay ngang (khung dọc: bố cục dọc, chủ thể trung tâm, ít panorama).

## 3. Continuity anchor — nhân vật/bối cảnh lặp lại

Flow không nhớ cảnh trước. Nhân vật xuất hiện ở nhiều cảnh → viết MỘT cụm mô tả chuẩn
(khuôn mặt, tóc, trang phục, đạo cụ) rồi **copy nguyên văn** vào mọi cảnh có nhân vật đó.
Tương tự với bối cảnh chính. Đổi chữ = đổi người/đổi chỗ trong mắt model.
Kịch bản có nhân vật/bối cảnh lặp ≥2 cảnh → lập hồ sơ theo `continuity-sheet.md` trước,
đưa người dùng duyệt anchor rồi mới viết cảnh.

## 4. Cấu trúc câu chuyện theo thời lượng (mỗi cảnh Veo ≈ 5–8 giây)

| Mục tiêu | Số cảnh | Mạch |
|---|---|---|
| TikTok hook 15s | 3 | Hook → Ý chính → CTA |
| TikTok/Reel 30s | 6 | Hook (chặn lướt) → Build ×2 → Payoff ×2 → CTA |
| Quảng cáo 30s | 6 | Vấn đề → Sản phẩm là lời giải → Lợi ích ×2 → Bằng chứng → CTA |
| YouTube Short 60s | 12 | Hook → 3 hồi → CTA |
| Explainer 90s | 18 | Vấn đề → Giải pháp → Cách hoạt động → Kết quả → CTA |
| Brand story 60s | 10–12 | Không khí → hé lộ chậm → cao trào cảm xúc → logo |

Mỗi cảnh phải có CHỨC NĂNG kể chuyện (hook/bối cảnh/hành động/chi tiết/hé lộ/CTA) —
không sinh "nhiều cảnh đẹp ngẫu nhiên".

## 5. Từ vựng quay phim nên dùng

Cỡ cảnh: ECU (extreme close-up), CU, MS (medium shot), WS (wide shot), OTS
(over-the-shoulder), POV. Góc: low angle, high angle, bird's eye, Dutch angle.
Chuyển động: locked camera, slow push-in, dolly in/out, tracking shot, crane up,
handheld, rack focus.

## 6. Ví dụ đạt / không đạt

ĐẠT:
```
Low-angle medium close shot, locked camera with a very slow push-in. A man in a crimson
robe starts on one knee in a muddy rain-soaked street, one hand pressed against the wet
ground. He breathes heavily, then slowly lifts his head until one tired eye shows through
wet hair. Rain splashes in puddles around him, distant lightning briefly brightens the
street. End with him half-raised, still unstable. Warm amber and deep teal palette,
low-key lighting, shallow depth of field, 35mm film look. No text, no watermark, no extra people.
```

KHÔNG ĐẠT (mơ hồ, chồng hành động, không điểm kết):
```
Cinematic dark atmosphere, the man struggles in the rain and remembers his past while
the camera rotates and zooms dramatically, emotional, high quality, masterpiece.
```

## 7. QC khi video ra sai — chẩn theo thứ tự

1. Prompt chồng hành động → tách bớt, giữ 1 hành động chính
2. Hành động yếu (tư thế tĩnh, không ngụ ý chuyển động) → thêm động từ tiến trình
3. Thiếu điểm kết → thêm "End with..."
4. Camera phi logic (xoay+zoom+pan cùng lúc) → về locked/slow push-in
5. Mất nhất quán giữa cảnh → kiểm tra Visual Theme + continuity anchor có lặp đúng nguyên văn
6. Video như slideshow → thêm phản ứng môi trường + lý do camera chuyển động
7. Cảnh lỗi lẻ tẻ phía Flow (job "Không thành công") → retry trên card, không phải lỗi prompt
