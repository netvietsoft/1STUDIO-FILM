# AUDIO BIBLE — `BRUNO & THE PIPS — EP01 FULL 3 MIN` (Pack 6)

> **Luật Cứng `AF-ERR-83/84/87` & `ENG-ERR-86/88`:**
> - **100% clip Veo 3 gen ở chế độ CHỈ CÓ THOẠI + tiếng động tự nhiên nhẹ (`no background music`).**
> - **100% nhạc nền được dựng ở Hậu Kỳ Local (3-Bus Audio Spine)** để âm thanh & cảm xúc liền mạch qua toàn bộ 25 cảnh (`~183 giây`).

## 1. Voice Cast Bible (`Bus 1 — Dialogue`)
- **BRUNO:** `deep gruff playful male Vietnamese cartoon voice` — tốc độ vừa phải, ngữ điệu hài hước tự đắc rồi hốt hoảng; chuẩn hóa `-12 → -6 dBFS`, lọc `highpass=90Hz`, `lowpass=13500Hz`, micro-fade `0.10s/0.12s` chống click ở mỗi biên 8s.
- **THE PIPS (5 chú sóc xanh):** `squeaky mischievous high-pitched Vietnamese cartoon voices` — tinh nghịch, đồng thanh vui nhộn.

## 2. Continuous Room-Tone / Ambience (`Bus 2`)
- **Hồi 1 (`0s → 59s` — Cabin):** Tiếng gió nhẹ ngoài khung cửa gỗ + tiếng gỗ nhà ấm áp (`-34 dBFS`).
- **Hồi 2–3 (`59s → 183s` — Pine Clearing):** Tiếng rừng thông rì rào + chim hót xa dịu nhẹ (`-32 dBFS`), nối mượt với Hồi 1 qua `acrossfade 2.0s` đúng mốc chuyển cảnh `SHOT_008 → SHOT_009`.

## 3. Continuous 3-Act Cartoon Score (`Bus 3 — Local Post-Production Only`)
- **Hồi 1 (`SHOT_001 → SHOT_008`, `~0–59s`):** Giai điệu Pizzicato & Marimba ấm áp tinh nghịch `112 BPM` (C Major), chuyển mượt bằng `acrossfade 2.0s` khi ra ngoài rừng ở `SHOT_009`.
- **Hồi 2 (`SHOT_009 → SHOT_017`, `~59–125s`):** Nhịp rượt đuổi hoạt hình sôi động `136 BPM` (F Major → G Major) kèm tiếng nhảy tinh nghịch, liên tục xuyên suốt 9 cảnh không cắt bụp.
- **Hồi 3 (`SHOT_018 → SHOT_025`, `~125–183s`):** Nhịp cao trào phản đòn hài hước `142 BPM` chuyển êm sang khúc kết chiến thắng C Major ở `SHOT_024–025` và **giảm dần mượt (`fade-out 2.5s`)** trùng khớp `fade-to-black 1.2s`.
- **Auto-Ducking & Broadcast Master:** `sidechaincompress` tự hạ nhạc `-8 dB` (`attack 45ms`, `release 380ms`) mỗi khi có thoại `Bus 1`; đóng gói 2-pass FFmpeg `loudnorm` chuẩn **`-14.0 LUFS` / `-1.5 dBTP`**, `48 kHz` stereo AAC `256k`, `24fps CFR (-fps_mode cfr)`.
