# BÁO CÁO KIỂM TOÁN & PHÂN TÍCH CHUYÊN SÂU 3 REPO GITHUB AI FILM SKILLS

> **Phạm vi kiểm định:** Đọc trực tiếp toàn bộ mã nguồn, tài liệu kỹ năng (`SKILL.md`), file tham chiếu (`references/`), script tự động hóa và ví dụ thực chiến của cả 3 repo đã clone tại [`repos/`](file:///e:/1studio/PROJECTS/ai-film-knowledge-base/repos):
> 1. **`smixs/visual-skills`** (828⭐ · `875 KB` · CC BY 4.0)
> 2. **`62656456/ai-film-skills`** — *Open Film Skills* (172⭐ · `294 MB` tổng / chỉ `2.04 MB` runtime skills · Apache-2.0)
> 3. **`realaman90/ai-film-skills`** — *AI Film Studio v2.3.0* (11⭐ · `2.4 MB` · MIT/Vendored)

---

## 1. SO SÁNH TỔNG QUAN: 3 MẢNH GHÉP BỔ TRỢ HOÀN HẢO CHO `1STUDIO`

| Tiêu chí | `smixs/visual-skills` | `62656456/ai-film-skills` (*Open Film Skills*) | `realaman90/ai-film-skills` (*AI Film Studio v2.3.0*) |
| :--- | :--- | :--- | :--- |
| **Vai trò mạnh nhất** | **Lớp Dramaturgy + De-Slop + Cú pháp chuẩn từng Model** | **Lớp Xương sống Đạo diễn, Kịch bản, Asset & Toán học Máy quay** | **Lớp Runtime Tự động hóa API, QC Hội đồng mù & Hậu kỳ** |
| **Kiến trúc** | 2 skill gọn (`image` + `video`), Thin Router + Dual Output Gates | 22 module độc lập (21 phim + 1 web helper), cô lập giai đoạn chặt | 9 bước end-to-end (Python CLI + HyperFrames HTML/GSAP + FFmpeg) |
| **Kịch bản & Đạo diễn** | Murch Rule of Six, Details Law (3 sự kiện vật lý), 14-field Shot Card, 5 Anchors | 8-step Causality, Obvious-Alternative Test, Independent Cold-Read, 7 trụ cột lý thuyết điện ảnh, **115 cơ chế máy quay FCML** | 4 Cổng G0–G3, Audience-Knowledge Ledger, **5-Dial Camera Angles + Ban the Wrong Cousin**, vendored `DirectorSKILL` (**F1–F19 + L1–L7 Cost Ladder + 3-Strike Rule**) |
| **Model Gen Video phủ sóng** | **Seedance 2.5 vs 2.0**, **Kling 3.0/Turbo/Omni**, **Veo 3.1** (Prose + JSON) | **Cố ý trung lập model** (Master Prompt 6 module + bảng map cơ bản MJ/Jimeng/Kling/SD) | **FLUX 3 Video**, **Gemini Omni 1.1 Flash**, **Seedance 2.5/2.0**, **LTX 2.5/2.3**, **Veo 3.1** (kèm script API & bẫy thực tế từng hãng!) |
| **Model Ảnh & Giọng** | **Nano Banana 2/Lite/Pro**, **GPT Image 2.5 Flare/Sunburst** (thang 5 bậc), De-Slop 10 trục | Character 4-view, Scene 2-ảnh/3×3, Prop đếm linh kiện, 2D→Live-Action | **GPT Image 2.5**, **Seedream 5.0** (vượt lọc mặt Seedance), **Nano Banana 2**, **ElevenLabs** (`v3` timestamps + Music + SFX) |
| **Animation & 3D Previs** | Animatic Keyframes, Multi-Panel có gắn thời lượng (`3×3`/`3×4`/`4×4`), 3-View & Anime Card | **6 hệ chất liệu cách điệu** (len chọc, giấy cắt, gốm, nham thái...), **FCML 59 chiêu Anime/Đông họa**, **Blender Whitebox 3D Previs** | **HyperFrames** (thay Remotion: HTML+CSS+GSAP → Chrome → FFmpeg), Native HTML Product Canvas |
| **Điểm yếu / Rác cần lọc** | Không có script chạy thực tế; vài dòng cũ ở `veo.md`/`camera-lighting` chưa cập nhật audio Kling/Seedance; lẫn tiếng Nga ở `image/` | **`docs/` nặng 290,76 MB (98,8% repo!)**; 7 gói genre (`cyberpunk/epic/fantasy/horror/noir/romance/wuxia`) trùng 80% boilerplate; fight solver Blender mới hardcode 3 bài đánh | Script `.sh` viết cho macOS/Bash (cần port Windows); `master.sh` còn lỗi single-pass `loudnorm`; `veo.md` bị lặp banner; vendored bản cũ `visual-skills` |

---

## 2. KIỂM TOÁN CHI TIẾT TỪNG REPO (CÁI HAY NÊN NẠP vs CÁI CẦN LỌC)

### 2.1 Repo 1: `smixs/visual-skills` (Tác giả: Serge Shima — CC BY 4.0)
- **Tinh hoa độc quyền phải hấp thụ 100%:**
  1. **Dual Gate chống prompt rác:** Mọi shot phải qua **Six-Point Dramaturgy Check** (Scene Formula = `desire + obstacle + space geometry + controlled gaze + editing rhythm`; Three-Jobs Rule: đổi cảm xúc / đẩy hành động / tăng áp lực) + **Three-Detail Audit** (áp lực môi trường + 2–4 vi hành động cơ thể + neo âm thanh/motif). Cấm tuyệt đối `cinematic, masterpiece, epic, he is sad`.
  2. **Hệ thống `de-slop.md` (10 trục chống "làm đẹp mặc định" của AI):** Buộc khai báo sai khác ở **2 vị trí** (mô tả hình học + lệnh `Constraints`), thay tính từ bằng **Capture Pipeline thật** (`phone camera, auto HDR off`, `35mm colour negative lab scan`), bắt buộc có **≥3 khuyết điểm có địa chỉ cụ thể**, và cảnh báo **bẫy `quality: high` trên GPT Image 2.5** (làm ảnh chân dung bị sắc quá thành giả retouch — đời thực phải giữ `medium`!).
  3. **Vision Decomposer 6 đoạn (chuẩn hàn lâm điện ảnh):** Tách ảnh theo Bruce Block, Itten (7 tương phản màu), Arnheim, Mascelli, Zheleznyakov (tương phản quang học OVK, bộ lọc Pro-Mist/Fog) → tổng hợp prompt 6 mệnh đề chuẩn xác không tự bịa.
  4. **Cú pháp sắc lẻm cho từng model 2026:** Ký hiệu âm thanh 4 cặp của **Seedance 2.5** (`( )` nhạc, `< >` SFX, `{ }` thoại, `【 】` chữ), **Kling 3.0 P1–P4 Dialogue Protocol**, **Veo 3.1 JSON Schema** chống concept bleed, **Timed Storyboard Sheets** (`≤9s → 3×3`, `9–12s → 3×4`, `>12s → 4×4` kèm nhãn số & thời lượng nằm trong từng ô).
- **Cần chỉnh sửa khi nạp vào `1STUDIO`:**
  - Thống nhất lại thông tin lỗi thời ở `veo.md` (hiện Seedance 2.5, Kling 3.0 và FLUX 3 Video đều đã có native audio + lip-sync).
  - Xóa 2 chỗ dùng từ cấm `ultra-realistic`/`hyper-realistic` còn sót trong `creative-direction.md`.
  - Việt hóa phần hướng dẫn tiếng Nga trong nhóm `image/` (giữ nguyên prompt tiếng Anh).

### 2.2 Repo 2: `62656456/ai-film-skills` (*Open Film Skills* — Apache-2.0)
- **Cấu trúc thực tế (22 module = 21 phim + 1 web helper):**
  - **6 module lõi (~1,1 MB):** `director-agent`, `ai-storyboard-director` (v5.8.6 — *ngôi sao sáng nhất*, `845 KB`), `character-asset`, `scene-asset`, `prop-asset`, `produce-ai-video`.
  - **5 module chuyên sâu (~430 KB):** `ai-short-drama-production`, `hard-sci-fi-visual-director` (24 veto + 8 trục), `war-design`, `guofeng-visual-director`, `female-image-aesthetics` (ma trận chuyển 2D/Anime → Live-Action).
  - **7 gói genre mỏng (`~31 KB`/gói):** `cyberpunk`, `epic`, `fantasy`, `horror`, `noir`, `romance`, `wuxia` — kiểm tra MD5 xác nhận **trùng 100% file giao thức chung**, chỉ khác nhau mỗi file `genre-presets.md` (~4,3 KB/file).
  - **1 công cụ 3D previs (`experimental/whitebox-previs-executor`):** Biên dịch prompt/storyboard sang Blender Python headless xuất MP4 whitebox (`960×540 @ 24fps`) + cảnh báo xung đột vật lý ống kính/khoảng cách. *(Lưu ý: phần camera/blocking dùng được ngay; phần rigged fight IK hiện mới hardcode 3 bài đánh mẫu).*
  - **3 module loại bỏ với `1STUDIO`:** `web-design-director` (trùng với `hallmark`/`impeccable`/`ui-ux-pro-max`), `d-official-market-analysis` & `d-data-analysis-semantic-layer` (đặc thù thị trường nội địa TQ), và toàn bộ thư mục **`docs/` 290,76 MB**.
- **Tinh hoa độc quyền phải hấp thụ 100%:**
  1. **Bộ luật chống lỗi logic kịch bản:** *Obvious-Alternative Test* (quét mọi phương án hợp lý nhân vật có thể chọn để chống tình tiết ép buộc), *Supporting Character Replacement Test*, *Independent Cold-Read* (cô lập người đọc mới không được xem sổ tay tác giả), *2-layer AI-Executable Screenplay Compiler*.
  2. **Toán học quay phim & 4 tốc độ tách biệt:** Tách rạch ròi (1) tốc độ hành động trong thế giới, (2) tốc độ máy quay, (3) tốc độ phát (slow-mo/ramp), (4) mật độ cắt dựng; công thức tích có hướng kiểm tra trục 180° `(Bx-Ax)*(Cy-Ay)-(By-Ay)*(Cx-Ax)`; phân biệt chuẩn *Dolly vs Zoom*, *Truck vs Pan*, *Orbit vs Roll*, giới hạn cơ học của ống *90° PeriProbe*.
  3. **Kho 115 cơ chế máy quay FCML offline** (`assets/fcml-motion-library.json`): đặc biệt **59 kỹ thuật AI/CG & Anime/Đông họa** (`cat20–cat22`: biến hình xuyên không gian 2D↔3D, action time-slice, bám sát vũ khí, đảo góc sau dịch chuyển tức thời).
  4. **Luật Sắt "Ảnh Lỗi Chỉ Để Chẩn Đoán" (`Failed-Image = Read-Only Diagnostic`):** Tuyệt đối KHÔNG đưa ảnh lỗi (hoặc ảnh crop/upscale từ nó) làm tham chiếu vòng sau — phải viết lại prompt và sinh mới từ baseline sạch.
  5. **Nghiệm thu thành phẩm 2 lượt xem toàn phần (`produce-ai-video`):** Lượt 1 xem 1× không dừng tìm điểm đầu tiên làm gãy niềm tin khán giả; Lượt 2 soi từng cut/prop/trục/âm thanh theo 7 bậc ưu tiên sửa lỗi.

### 2.3 Repo 3: `realaman90/ai-film-skills` (*AI Film Studio v2.3.0*)
- **Tinh hoa độc quyền phải hấp thụ 100%:**
  1. **Thực chiến xương máu các Model Gen Video 2026–2027 (nhiều bẫy không tài liệu hãng nào ghi!):**
     - **Seedance 2.5 Face Filter:** Lọc theo ngưỡng độ giống ảnh chụp thật — chặn cả ảnh GPT Image, Nano Banana, thậm chí frame cắt từ chính Seedance; chỉ **Seedream 5.0 text-only** (chống glamour) hoặc T2V mới qua ổn định. Ngoài ra Seedance 2.5 tự đổi giọng khi lip-sync tiếng không phải tiếng Anh → giữ hình, đè lại giọng ElevenLabs sạch ở hậu kỳ!
     - **FLUX 3 Video:** `draft → enhance` tiết kiệm 2/3 chi phí, hỗ trợ 10 keyframe theo giây và `SHOT N / HARD CUT`; **bẫy chết người:** xuất độ phân giải bội số 32 (`1280×704`, `1920×1088`) bắt buộc conform, link hết hạn sau 1–2 giờ, và `draft_enhance` làm lệch mốc thoại/cut tới `0.6s` nên phải đo lại timing!
     - **Gemini Omni 1.1 Flash:** Nháp `360p ($0.03/s)` → chỉnh sửa đối thoại qua `--previous` → upscale 1080p/4K; lưu ý xuất hiện "người ma" sau ~4s nếu để cảnh tĩnh quá lâu.
     - **LTX 2.5 / 2.3:** `ltx-2-5-fast` 1080p/24fps **chỉ nhận thời lượng chẵn** (`6, 8, 10..20s`), trần 3 job song song; **bẫy từ khóa I2V:** cấm nhắc `"dust", "particles", "motes"` (gây rác kim tuyến) và `"reflections"` (nhân đôi người).
  2. **Hệ thống `DirectorSKILL` (vendored MIT):** Bảng mã **19 lỗi `F1–F19`** + cây chẩn đoán 60 giây + **Thang chi phí sửa lỗi `L1–L7`** + **Luật 3 Cú Trượt (Three-Strike Rule)** buộc đổi cấu trúc cảnh sau 3 take hỏng thay vì đốt tiền re-roll mù quáng + **Identity String 30–50 từ** có **1 dấu hiệu kiểm chứng cố định** (vết sẹo/nốt ruồi/răng mẻ làm mốc QA).
  3. **Quy trình Hậu kỳ & QA Hiện đại:**
     - **VO-First Word-Synced Pacing (`vo_words.py` + `make_spec.py`):** Căn thời lượng từng cảnh & chuyển động camera khớp chính xác đến từng chữ của voiceover ElevenLabs `/with-timestamps`.
     - **Blind Jury chống Neo điểm (`jury.py`):** Chấm mù 3 vai (Đạo diễn + Chiến lược thương hiệu + Motion Designer), chạy 2 lượt độc lập — phát hiện thực nghiệm rằng đưa điểm cũ vào làm AI bị neo cứng `7/10` suốt 6 vòng!
     - **HyperFrames (`HTML + CSS + GSAP → Chrome → FFmpeg`) thay thế Remotion:** Không cần bundler React/TS nặng nề, có sẵn `hyperframes check` kiểm tra layout/contrast trong 2 giây, cân màu tương đối theo **đáy đen `p1` (`p1 / mean / p99`)** để mọi clip từ các model khác nhau trông như cùng 1 cuộn phim!
     - **Continuous Wide Master Audio Rule:** Khi cắt xen cảnh toàn + cảnh cận đối thoại, luôn giữ track hình+tiếng cảnh toàn chạy liên tục, chỉ chèn **hình** cảnh cận theo timestamp Whisper để không bao giờ bị giật tiếng phòng (room tone).

---

## 3. ĐỀ XUẤT CÀI ĐẶT THÀNH ANTIGRAVITY SKILLS CHO XƯỞNG `E:\1STUDIO`

| Nhóm ưu tiên | Module / Thành phần chọn lọc | Dung lượng | Khuyến nghị hành động tại `1STUDIO` |
| :--- | :--- | :---: | :--- |
| **Gói Cốt lõi (Cài ngay)** | `smixs/visual-skills` (`video/` + `image/`) + 6 skill lõi `62656456` (`director-agent`, `ai-storyboard-director`, `character-asset`, `scene-asset`, `prop-asset`, `produce-ai-video`) | `~1,9 MB` | Tạo thành xương sống chuẩn hóa từ Kịch bản → Asset 4 góc → Storyboard + 115 FCML → Cú pháp từng Model → QC 2 lượt. |
| **Gói Runtime & QA (Port Windows)** | Các script Python từ `realaman90`: `analyze_reference.py`, `director_sheet.py`, `jury.py`, `pick_takes.py`, `vo_words.py`, `align_music.py`, `measure_ui.py` + khung `DirectorSKILL` (`F1–F19`, `L1–L7`) | `~350 KB` | Port các wrapper `.sh` sang PowerShell/Python, nâng `loudnorm` lên 2-pass và mặc định `ASSET_STORAGE=r2` chuẩn G12 của `1STUDIO`. |
| **Gói Chuyên đề (Nạp theo dự án)** | `hard-sci-fi-visual-director`, `war-design`, `guofeng-visual-director`, `female-image-aesthetics`, `ai-short-drama-production` + gom 7 file `genre-presets.md` vào 1 file tham chiếu duy nhất | `~460 KB` | Chỉ kích hoạt khi dự án đúng thể loại; **tuyệt đối không cài rời 7 gói genre trùng lặp**. |
| **Loại bỏ (Không cài)** | `62656456/docs/` (`290,76 MB`), `web-design-director`, `d-official-market-analysis`, `d-data-analysis-semantic-layer`, `realaman90/legacy/` (Remotion cũ), `realaman90/vendor/visual-skills/` (trùng) | Tiết kiệm `~292 MB` | Tránh phình context và xung đột với bộ skill thiết kế sẵn có của `1STUDIO`. |
