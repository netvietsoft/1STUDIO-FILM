---
name: flow-batch-video
description: Create multi-scene video scripts and send them automatically to the "Claude to Flow" Chrome extension for batch video generation on Google Flow (Veo). Use when the user wants to tạo video hàng loạt, soạn kịch bản video, gửi cảnh sang Flow, batch video Flow/Veo, or mentions SHOT_XXX scenes.
---

# Flow Batch Video & Pre-Production Asset Engine — 1STUDIO (`v1.5.0`)

> **LUẬT CỨNG KHÔNG ĐƯỢC VI PHẠM (`AF-ERR-83..95 / ENG-ERR-86..96`):**
> 1. **CẤM TUYỆT ĐỐI nhảy thẳng sang Text-to-Video (`--mode video`) khi chưa vượt BƯỚC 0 — CỔNG TIỀN KỲ 6 BỘ TÀI SẢN (`PRE-PRODUCTION ASSET LOCK`)!**
> 2. **CẤM "TIỀN KỲ GIẤY" (`AF-ERR-88`):** Ảnh Nhân vật/Background/Keyframe Tiền kỳ PHẢI được nạp làm **`Ingredients` / `Start Frame (I2V)`** trên Flow cho phim sản xuất dài — KHÔNG dùng Text-Only T2V cho cảnh nhiều nhân vật (`N ≥ 4`) hoặc nội thất nhiều đồ vật!
> 3. **Gen video CHỈ CÓ THOẠI, TUYỆT ĐỐI KHÔNG NHẠC NỀN (`no background music` bắt buộc trong 100% prompt video — code tự chặn nếu thiếu!).**
> 4. **Các shot bị lỗi trên Flow BẮT BUỘC PHẢI GEN LẠI THAY THẾ — NGHIÊM CẤM BỎ & NGHIÊM CẤM GHÉP THIẾU!**
> 5. **Trước khi hậu kỳ Local PHẢI chạy `flow-ctl.mjs postprod-check <project-dir>`**, cắt nội cảnh bằng **Cut-on-Action (0-frame) + J/L-Cut âm thanh** (chỉ dùng `xfade` cho cảnh có khói/chớp phép & `dissolve` khi đổi Hồi — diệt bóng ma `-19.3%` nét `AF-ERR-92`), bật **Auto Shot-Matching màu/sáng theo Hồi (`AF-ERR-93`)**, và chạy **Forensic 24 FPS** (`AF-ERR-90/91/94/95`) trước khi chốt Master!

Quy trình tự động 2 Pha trên Google Flow (`Nano Banana 2.1` Image + `Veo 3` Video):
- **Pha 1 (`--mode image` — Tiền kỳ Khóa Tài Sản):** Khởi tạo kho tiền kỳ bằng `flow-ctl.mjs preprod-init <project-dir>` → chạy batch sinh ảnh trên Google Flow (`Nano Banana 2.1`) hoặc `Banana AI` cho trọn bộ **6 Bộ Tài Sản Tiền Kỳ** → thu ảnh về kiểm duyệt & nạp làm **Ingredients (`Nhân vật` / `Cảnh` / `Thư viện`)** trên Flow → khóa `preprod_lock.json` (`status: "LOCKED"`).
- **Pha 2 (`--mode video` — Sản xuất Video Veo 3):** Chỉ mở khóa sau khi `flow-ctl.mjs preprod-check <project-dir>` trả về **`PASS`**! Gửi đúng quân số cảnh (`~7.35s` hiệu dụng/clip Veo 8s → **1 phút = 9 cảnh · 2 phút = 17 cảnh · 3 phút = 25 cảnh**), chia lô `≤ 5–6 cảnh/lô`, `delay >= 90s`, đối soát đủ `100%` clip (`rendered === expected`), sau đó biên tập hậu kỳ 3-Bus ở Local (`AF-ERR-83/84`).

## Bước 0 (BẮT BUỘC) — Khóa 6 Bộ Tài Sản Tiền Kỳ (`PRE-PRODUCTION ASSET LOCK`)

Trước khi bấm gen bất kỳ 1 giây video sản xuất nào, phải khởi tạo & hoàn thiện đủ **6 Bộ Tài Sản** trong `<project-dir>/assets/`:
```powershell
node E:\1studio\TOOLS\flow-ctl.mjs preprod-init "<project-dir>"
# Chạy Pha 1 gen ảnh tài sản trên Google Flow (Nano Banana 2.1 — tự đổi sang chế độ Image):
node E:\1studio\TOOLS\flow-ctl.mjs push --mode image --prefix ASSET --file asset_prompts.json --delay 45 --autostart
node E:\1studio\TOOLS\flow-ctl.mjs control harvest_images
# Kiểm tra cổng cứng trước khi được phép gen Video:
node E:\1studio\TOOLS\flow-ctl.mjs preprod-check "<project-dir>"
```

**Danh mục 6 Bộ Tài Sản bắt buộc đạt `PASS`:**
1. **Bộ Nhân vật (`assets/characters/<id>/` — cho TỪNG nhân vật):**
   - `turnaround_360/` — Bộ hình ảnh 360° (Chính diện · Nghiêng 3/4 · Ngang 90° · Sau lưng, nền trung tính, tay trống, 0 rim-light).
   - `expressions/` — Bộ ảnh khuôn mặt & cảm xúc (6–8 sắc thái: bình thường, cười lộ răng, ngạc nhiên, tức giận, hoảng hốt, tự đắc, buồn, đang nói).
   - `wardrobe_footwear_props/` — Bộ quần áo, giày dép & phụ kiện đi kèm tách món rõ ràng.
2. **Bộ Background đa góc & đa chiều (`assets/backgrounds/<id>/` — cho TỪNG bối cảnh):**
   - Đủ các góc của cùng 1 không gian: `establishing_3_4` (toàn cảnh 3/4 + ≥3 điểm neo) · `reverse_180` (góc ngược 180°) · `side_left_right` (ngang trái/phải) · `high_angle` (góc cao/top-down) · `detail_closeup` (cận cảnh khu vực hành động).
3. **Bộ Đạo cụ chính (`assets/props/`):** Từng đạo cụ quan trọng + ảnh so tỉ lệ.
4. **Lookdev & Ánh sáng theo hồi (`assets/lookdev/`):** Khóa bảng màu, chất liệu, giờ nắng từng hồi.
5. **Storyboard Start/End Keyframes (`assets/keyframes/`):** Ảnh khung mở đầu/kết thúc từng cảnh (dùng Ingredients từ Bộ 1–3) để duyệt trước khi đưa vào Veo 3 (`Ingredients-to-Video` / `Frames-to-Video`).
6. **Voice Cast & Music Motif Bible (`assets/audio_bible/` + `preprod_lock.json`):** Khóa mẫu giọng nhân vật, nhạc nền 3 hồi liên tục và chốt đúng số cảnh theo thời lượng mục tiêu.

*(Chú ý: Lệnh `flow-ctl.mjs push --mode video` sẽ **TỰ ĐỘNG CHẶN (`EXIT 1`)** nếu chưa có `--project <dir>` vượt qua `preprod-check`! Chỉ được dùng `--allow-draft-t2v --reason "..."` cho test kỹ thuật ngắn, **tuyệt đối không dùng** cho sản xuất tập phim hoàn chỉnh.)*

## Bước 1 — Thu thập yêu cầu (hỏi gọn trong MỘT tin nhắn)

Những gì đã có trong yêu cầu thì khỏi hỏi lại; thiếu thì hỏi 1 lần, chấp nhận trả lời ngắn:
1. **Ý tưởng video** (bắt buộc)
2. **Nền tảng + thời lượng** (TikTok 30s / quảng cáo / Short 60s...) → suy số cảnh theo bảng
   cadence trong `references/scene-writing.md` (mỗi cảnh Veo ≈ 5–8s); người dùng nói thẳng
   số cảnh thì dùng số đó (mặc định 10). Kèm nhắc: chỉnh tỉ lệ khung trong settings composer
   của Flow (9:16 dọc / 16:9 ngang) — extension không đổi được.
3. **Tông/vibe** (năng động, sang trọng, ấm áp...) + **CTA cuối video** nếu là quảng cáo
4. **Phong cách đạo diễn** (tùy chọn — có nêu tên thì đọc `references/director-styles.md`,
   chọn ĐÚNG 1 lens)
5. **Ràng buộc cứng** (logo, màu thương hiệu, cấm gì...)
6. **Tự chạy luôn?** (autoStart — mặc định KHÔNG: người dùng tự bấm ▶ trong popup)

## Bước 2 — Viết scene prompts

**ĐỌC `references/scene-writing.md` trước khi viết** — quy tắc đầy đủ nằm ở đó.
Nhân vật/bối cảnh/sản phẩm xuất hiện ≥2 cảnh → lập hồ sơ theo `references/continuity-sheet.md`
và cho người dùng duyệt anchor TRƯỚC khi viết cảnh. Tóm tắt bắt buộc:
- **Chốt Visual Theme trước** (bảng màu, ánh sáng, ống kính, chất phim, ngôn ngữ chuyển động)
  và lặp lại nó trong MỌI prompt — nhất quán giữa các cảnh quan trọng hơn từng cảnh đẹp riêng.
- Mỗi cảnh: **tiếng Anh**, 40–80 từ, theo công thức: camera → chủ thể cụ thể → MỘT hành động
  chính → môi trường phản ứng nhẹ → **End with [điểm kết]** → Visual Theme → "No text, no
  watermark, no extra people".
- An toàn AI-video: 1 hành động + 1 hành vi camera + 1 chuyển động môi trường / cảnh.
- **Continuity anchor**: nhân vật/bối cảnh lặp lại → copy NGUYÊN VĂN cùng cụm mô tả vào mọi
  cảnh (Flow không nhớ cảnh trước; cấm "the same man", "continuing from...").
- Các cảnh theo mạch kể chuyện (Hook → Build → Payoff → CTA...), mỗi cảnh có chức năng rõ.
- KHÔNG đánh số trong nội dung prompt (extension tự gắn nhãn SHOT_XXX).

## Bước 3 — Gửi sang extension (thử theo ĐÚNG thứ tự này)

**3a. ƯU TIÊN — MCP tool `send_scenes_to_flow`** (server "flow-bridge"): nếu tool này có
trong danh sách tool khả dụng, GỌI NÓ với `{ prompts: [...], delaySeconds?, autoStart? }`.
Đây là đường duy nhất chắc chắn hoạt động trong Claude Desktop — MCP chạy ngay trên máy
người dùng. QUAN TRỌNG: sandbox chạy code của Claude KHÔNG truy cập được localhost của
máy người dùng, nên đừng thử script trước.

**3b. Fallback khi KHÔNG có tool MCP nhưng đang chạy trong môi trường local thật**
(hoặc điều khiển đầy đủ từ CLI `1STUDIO`):
```powershell
# Pha 1 — Gen ảnh Tiền kỳ (Nano Banana 2.1):
node E:\1studio\TOOLS\flow-ctl.mjs push --mode image --prefix ASSET --file asset_prompts.json --delay 45 --autostart
node E:\1studio\TOOLS\flow-ctl.mjs control harvest_images

# Cổng Khóa Tiền Kỳ (BẮT BUỘC PASS trước Pha 2):
node E:\1studio\TOOLS\flow-ctl.mjs preprod-check "<project-dir>"

# Pha 2 — Gen Video Veo 3 (khóa delay >= 90s chống khóa nút Generate, chia lô <= 6 cảnh):
node E:\1studio\TOOLS\flow-ctl.mjs push --mode video --project "<project-dir>" --file scenes.json --delay 90 --autostart
node E:\1studio\TOOLS\flow-ctl.mjs status
node E:\1studio\TOOLS\flow-ctl.mjs control start   # start | stop | retry_errors | clear | set_mode | harvest_images | harvest_videos
```
*(Hoặc dùng `python scripts/send_to_flow.py --file scenes.json [--delay 90] [--autostart]`.)*

**3c. Fallback cuối** (không có tool, không có môi trường local — ví dụ claude.ai web):
xuất JSON array trong code block và hướng dẫn người dùng: mở popup extension → dán vào ô
→ bấm "➕ Tạo hàng đợi từ kết quả dán".

Thành công (3a/3b) → báo người dùng: *"Đã gửi N cảnh. Mở Chrome (profile có extension),
icon extension hiện badge N — bấm popup rồi ▶ Chạy"* (nếu autoStart thì tự chạy, chỉ cần
Chrome mở + tab Flow đã đăng nhập).

## Bước 4 — Xác nhận đã nhận

Kiểm tra qua MCP tool `flow_bridge_status` (hoặc `python scripts/send_to_flow.py --status`):
- `pending: null` + `lastAck` = id vừa gửi → extension ĐÃ nhận, báo thành công.
- `pending` còn nguyên sau >40 giây → extension chưa poll: nhắc người dùng mở Chrome có extension, hoặc bấm nút 📥 trong popup.

## Bước 5 — Cổng Hậu Kỳ Bắt Buộc: Check Log Gen, Gen Bù 100% Shot Lỗi & Chuyển Cảnh Mượt (`AF-ERR-87 / ENG-ERR-88`)

- **NGHIÊM CẤM BỎ SHOT LỖI VÀ GHÉP THIẾU!** Sau khi thu clip về `<project-dir>/clips/`, **BẮT BUỘC** chạy cổng kiểm tra trước khi biên tập hậu kỳ:
  ```powershell
  node E:\1studio\TOOLS\flow-ctl.mjs postprod-check "<project-dir>"
  ```
- Cổng này kiểm tra đồng thời:
  1. **Check log gen video** (`flow-bridge /state` / `flow_queue_log.json` / `corpus.jsonl`) xem còn shot nào `error` hoặc chưa chạy xong không.
  2. **Check đủ & đúng 100% chuỗi ID `SHOT_001.mp4 → SHOT_NNN.mp4`** (`0` lỗ hổng ID, `0` file hỏng). Nếu thiếu dù chỉ 1 shot (VD: `SHOT_003`, `SHOT_004`, `SHOT_009`) → **BẮT BUỘC bấm 🔁 Thử lại / gửi gen lại bổ sung đúng các ID thiếu cho đến khi `postprod-check` trả `PASS`!**
- **Quy chuẩn hậu kỳ Local & Kiểm định Forensic 24 FPS (khi `postprod-check PASS`):**
  - Video gen đã sạch nhạc (`no background music`, chỉ thoại) → chuẩn hóa thoại đều mức (`Bus 1`), lót Room-Tone (`Bus 2`), và **ghép nhạc nền 100% ở hậu kỳ (`Bus 3`)** liên tục xuyên suốt nhiều đoạn video (auto-ducking `-8 dB`, `fade-out`/`acrossfade 1.5–3s` mượt khi đổi cảm xúc).
  - **Chuyển cảnh chuẩn điện ảnh & Cân màu theo Hồi (`AF-ERR-92 / AF-ERR-93`):** Trim mép khựng `0.20s` → dùng **Hard Cut-on-Action (0-frame hình) + J/L-Cut âm thanh `0.25–0.40s`** cho các vết cắt đổi góc cùng bối cảnh (tránh bóng ma phơi sáng kép `-19.3%` của `xfade 0.25s`), chỉ dùng `xfade` khi có khói/chớp phép và `dissolve 0.5–0.7s` khi đổi Hồi; áp **Auto Per-Act Luma & White-Balance Matching** giữ `|ΔLuma| <= 12`, `|ΔWarmth| <= 12`.
  - **Cổng Forensic 24 FPS (`AF-ERR-88..95`):** Băm 24fps quét `MAD spike > 3.0×` (bắt cắt cảnh ngầm `AF-ERR-90`), soi `5 frame/shot` kiểm đếm quân số (`AF-ERR-89`), tay cầm & `propCount === 1` (`AF-ERR-91`), trục hướng 180° (`AF-ERR-94`) và không trùng danh từ trang phục (`AF-ERR-95`)!
- **Sửa cảnh hỏng nội dung (sai hình / như slideshow):** Chẩn theo mục 7 của `references/scene-writing.md`, viết lại ĐÚNG CẢNH ĐÓ (giữ nguyên Visual Theme + anchor + `no background music`) và gen thay thế đúng ID đó.

## Xử lý sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| Script báo không kết nối được :8765 | Bridge chưa chạy. Nó tự khởi động ngầm cùng Windows qua Scheduled Task `1StudioFlowBridge`; hoặc chạy tay: `node E:\1studio\TOOLS\ExtentionVideo\bridge\flow-bridge.js` |
| Extension không nhận sau 40s | Chrome chưa mở / extension chưa bật "Tự nhận" trong Options / bấm 📥 trong popup |
| Cảnh báo lỗi "Nút Generate bị khóa" trong popup | Trên Flow: đóng panel "Tác nhân", chọn chế độ Video + model Veo trong settings composer, kiểm tra còn tín dụng |
| Video ra sai/xấu/như slideshow | Chẩn theo mục 7 của `references/scene-writing.md` (chồng hành động, thiếu điểm kết, mất Visual Theme...) rồi viết lại cảnh đó và gửi lại |

## Bối cảnh kỹ thuật (chỉ đọc khi cần)

Extension nguồn: `E:\1studio\TOOLS\ExtentionVideo\extension` (load unpacked, Chrome).
Extension điền prompt vào Flow bằng trusted input (chrome.debugger) — banner vàng
"đang debug" hiện thoáng qua mỗi cảnh là bình thường. Delay giữa 2 cảnh tối thiểu 30
giây. Queue bền qua restart; cảnh lỗi bấm 🔁 Thử lại trong popup.
