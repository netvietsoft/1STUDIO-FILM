# MASTER SPEC CHỨC NĂNG CHI TIẾT TỚI "CON CHÁU CHÚT CHÍT" (`V2.0 — F01→F14 + M01→M10`)

> **Mục tiêu tài liệu (`V2.0 — 113-Repo Unified Edition`):** Đặc tả 100% không mơ hồ từng phân hệ, màn hình, panel, nút bấm, 18 loại Node, trạng thái chuyển đổi, quy tắc kiểm lỗi và luồng E2E của **`1STUDIO AI Film Engine` (`NextAI Film Studio`)** — hợp nhất trọn bộ kinh nghiệm & sổ lỗi từ 59 repo Phim AI + 54 repo Thiết kế/Icon/Bảo mật/Tự hành/Mobile/Game/Thanh toán/Deploy.
> **Hợp đồng Thiết kế & Icon toàn ứng dụng (Bắt buộc cho `F01→F14` & `M01→M10`):** Khóa **`DESIGN.md` (Stitch YAML)** + **`.interface-design/system.md`**; dùng **DUY NHẤT 1 bộ UI Icon** (`@tabler/icons` hoặc `lucide` đồng bộ lưới `24×24`, tách riêng **`simple-icons`** cho logo hãng thứ 3 — cấm trộn lưới/nét `ENG-ERR-60`, cấm `RemixIcon` làm logo, cấm `@expo/vector-icons` deprecated, cấm `Iconify` online); Toast chuẩn **`Sonner v2.0.8`**; Motion `< 300ms` qua `oil-motion-effect/spring.mjs` (0 `transition: all`, 0 `scale(0)`); vượt **`impeccable v4.13.1` (62 rule Rust, `0 FAIL`)**; đủ 6 trạng thái biên (Empty · Skeleton · Error+Retry · Offline · Permission · Long Text) và phân biệt rõ nhãn **`Verified`** vs **`AI Draft`** (`ENG-ERR-66`).

---

## PHẦN A — 14 PHÂN HỆ SẢN XUẤT PHIM, ĐIỀU PHỐI 7 VAI TRÒ & VẬN HÀNH (`F01 → F14`)

---

### `F01` — Trung Tâm Dự Án, Loạt Phim & Bảng Theo Dõi 3 Cổng Tự Hành (`Project & Series Hub`)

#### `F01.1` — Màn Hình Danh Sách Dự Án & Tạo Mới (`New Project Wizard`)
- **Giao diện:** Light-First (`#F8FAFC` canvas, `#FFFFFF` cards, hairline `1px #E2E8F0`), thanh lọc theo Loại hình / Trạng thái / Người tạo / Cổng đang chờ duyệt, ô tìm kiếm instant, sắp xếp theo ngày cập nhật & ngân sách đã dùng.
- **6 Mẫu Dự Án Chuẩn Hóa (`ProjectArchetype`) chọn 1 chạm khi bấm `+ Tạo Dự Án Mới`:**
  1. **`SHORT_FILM`** (Phim ngắn điện ảnh 1–15 phút — 1 tập, chuẩn 24fps `2.39:1` / `16:9`).
  2. **`MULTI_EPISODE_SERIES`** (Series nhiều tập — quản lý cây `Series → Season → Episode`, chia sẻ chung `Asset Vault` & Character LoRA).
  3. **`FEATURE_FILM_2H`** (Phim điện ảnh tự hành 90–120 phút — tự chia `3 Hồi → 8 Hồi phụ → 40–60 Scenes → 1.200–1.800 Shots`, bật bắt buộc chế độ `Batch Chunking` & `Novel2Video RAG`).
  4. **`ANIMATION_2D_3D`** (Hoạt hình 2D/Anime/3D Stylized — tự khóa Upscaler = `FlashVSR+`, Lip-sync = `InfiniteTalk`, cấm tuyệt đối `SeedVR2`/`LatentSync`/`ReActor`).
  5. **`SAAS_COMMERCIAL_PROMO`** (Quảng cáo sản phẩm/App/TVC — bật mặc định `HyperFrames` Motion Graphics + `124 Shot Cards` + Lock Logo/UI 100% bằng Code).
  6. **`FACELESS_SATELLITE`** (Video vệ tinh kéo traffic TikTok/Reels/Shorts `9:16` 30–90s — quy trình rút gọn 1-Click chạy qua bộ máy nội bộ tương thích `MoneyPrinterTurbo`/`Pixelle-Video`).
- **Thông số khóa ngay lúc tạo (`G0 — Brief Lock`):**
  - Tên dự án (tiếng Việt có dấu thoải mái; hệ thống tự sinh `slug` ASCII duy nhất cho thư mục đĩa & SEO).
  - Tỉ lệ khung hình (`16:9` · `9:16` · `2.39:1` · `4:3` · `1:1`), FPS chuẩn (`24` · `25` · `30` — khóa CFR từ đầu), Định dạng màu (`Rec.709` · `ACES 2.0 Cine`).
  - **Khóa Tài Chính (Financial Guard):** `Ngân sách trần ($ USD)` · `Ngưỡng cảnh báo (mặc định 80%)` · `Chế độ chạy (Draft-First 480p Bắt Buộc = ON)`.
  - **Khóa Bản Quyền (`LegalGuardMode`):** `COMMERCIAL_STRICT` (mặc định — chặn 100% weights NC/EU-Ban) hoặc `INTERNAL_RESEARCH_ONLY` (có cảnh báo đỏ toàn màn hình, khóa nút Export Thương mại).
  - **Khóa Sáng Tạo (`G0 Brief`):** `Kill Shot` (cảnh đắt giá nhất phải đạt 10/10), `Reference Visuals` (tối đa 6 ảnh moodboard), `Do-Not-Copy List` (những thứ cấm lặp từ phim tham khảo).

#### `F01.2` — Bảng Theo Dõi Tiến Độ Tự Hành 9 Giai Đoạn & 3 Cổng Duyệt (`Autonomous Pipeline Tracker`)
- Thanh tiến trình ngang gắn cố định đầu mỗi Dự án/Tập phim gồm 9 mốc `G0 → G8`, nổi bật 3 chốt chặn màu hổ phách (chờ duyệt) / xanh lục (đã duyệt):
  - **`[CỔNG #1: DUYỆT KỊCH BẢN & COLD-READ]`** (Sau `G1`)
  - **`[CỔNG #2: DUYỆT TÀI SẢN, STRESS-TEST & LORA]`** (Sau `G2`)
  - **`[CỔNG #3: DUYỆT PHIM FINAL, BLIND JURY & PHÁT HÀNH]`** (Sau `G8`)
- **Nút chế độ chạy tự hành (`Autonomous Run Toggle`):**
  - `Chế độ Thủ Công / Từng Bước` (Human-in-the-loop tại từng node).
  - `Chế độ Tự Hành Giữa Các Cổng (Auto-Pilot Between Gates)`: Agent tự chạy toàn bộ các bước giữa các cổng, dừng ngay trước Cổng #1 / #2 / #3 và gửi **Push Notification + Link QR** sang điện thoại Chủ tịch (Mobile Companion `F12`) để Chủ tịch bấm **Duyệt / Yêu cầu sửa / Tạm dừng** từ xa!
- **Đồng hồ Chi phí Thực thời (`Live Cost & Hardware Bar`):**
  - Hiển thị liên tục: `Đã chi $X.XX / Trần $Y.YY` · `Tiết kiệm nhờ Local GPU: $Z.ZZ` · `Hardware Mode: [Mode A Cloud | Mode B RTX 4090 24GB — 14.2/24GB VRAM]`.

---

### `F02` — Phòng Kịch Bản & Não Cốt Truyện Tự Hành (`Script Lab & Story Engine`)

#### `F02.1` — Nhập Ý Tưởng / Tiểu Thuyết Dài (`Idea & Novel Ingestor`)
- Hỗ trợ 3 đầu vào: (1) Brief 1 đoạn văn, (2) Dán kịch bản có sẵn (`.txt`, `.md`, `.fountain`, `.fdx`), (3) Upload tiểu thuyết/truyện dài (tối đa 500.000 từ) tự động lập chỉ mục **Novel2Video FAISS/Vector RAG** chia chương → hồi → cảnh (giữ mạch nhớ nhân vật và tình tiết suốt phim 2 tiếng không bao giờ quên cốt truyện).

#### `F02.2` — Trình Soạn Kịch Bản Nhân-Quả & Sổ Nhận Thức Khán Giả (`Causal Script Editor`)
- **Giao diện 2 cột rộng rãi (Spacious Inline — tuyệt đối không dùng popup hẹp):**
  - **Cột trái (65%):** Trình soạn thảo Scene-by-Scene chuẩn điện ảnh (`INT./EXT.`, Thời gian, Địa điểm, Hành động nhìn thấy được, Thoại kèm cảm xúc & nhịp ngắt, `[ENTRY_STATE]` & `[EXIT_STATE]` kế thừa liên tục giữa các cảnh để cấm lỗi Continuity).
  - **Cột phải (35% — Tab công cụ kiểm định đạo diễn):**
    1. **Tab `Audience-Knowledge Ledger`:** Bảng tự động trích xuất theo từng Scene: *(Khán giả đã biết gì? · Nhân vật A biết gì? · Chi tiết nào đang giấu? · Chi tiết nào vừa bị lộ lỗi logic?)*.
    2. **Tab `Causal & Logic Check`:** Nút `Chạy 2 Phép Thử Đạo Diễn`:
       - *Obvious Alternative Test:* Gắn cờ đỏ mọi hành động ngu ngơ vô lý khi nhân vật có lựa chọn hiển nhiên tốt hơn.
       - *Replacement Test:* Cảnh báo mọi cảnh có thể xóa đi mà không ảnh hưởng tới kết cục (cảnh thừa/lê thê).
    3. **Tab `Slideshow Risk Gate (6 Chiều)`:** Chấm điểm tự động 0–5 trên 6 tiêu chí: *(1) Tỉ lệ hình động vs thoại giải thích, (2) Biến đổi vật lý rõ nét, (3) Xung đột thị giác, (4) Nhịp cắt, (5) Độc lập hiểu được khi tắt tiếng, (6) Mật độ cảnh tĩnh*. Nếu điểm rủi ro Slideshow **`>= 4.0/5`** → **KHÓA nút chuyển sang Cổng #1**, bắt buộc viết lại hành động thị giác!

#### `F02.3` — Phiên Đọc Lạnh Độc Lập (`Isolated Cold-Read Panel` — Chống `ENG-ERR-40`)
- Nút **`Chạy Cold-Read Sạch (0 Ngữ Cảnh Tác Giả)`**:
  - Mở 1 phiên LLM hoàn toàn cô lập (`messages = [ColdReadRubric, RawScriptOnly]`, không gửi brief ý đồ, không gửi ghi chú đạo diễn).
  - Trả về 4 mục bắt buộc: *(1) Tóm tắt lại những gì người xem thực sự hiểu, (2) Điểm bị hiểu nhầm so với ý đồ gốc, (3) Điểm nhàm chán/tuột cảm xúc, (4) Phán quyết `PASS` / `REWRITE_NEEDED`*.
- **Nút Cổng Duyệt #1:** `Phê Duyệt Kịch Bản & Tự Động Rã Danh Sách Tài Sản (Assets) + Cây Cảnh (Shot List)` → tự động điền toàn bộ nhân vật, bối cảnh, đạo cụ sang `F03` và khung Scene/Shot sang Canvas `F04`.

---

### `F03` — Kho Tài Sản & Nhà Máy Đồng Nhất Nhân Vật / LoRA (`Asset Vault & Consistency Factory`)

#### `F03.1` — Quản Lý 4 Tầng Tài Sản (`4-Tier Asset Vault`)
- Chia 4 tab rõ ràng (kèm bộ lọc Global cấp Series dùng chung cho nhiều tập):
  1. **Nhân vật (`Characters`)**
  2. **Bối cảnh (`Locations`)**
  3. **Đạo cụ (`Props`)**
  4. **Giọng nói & Âm sắc (`Voices & Musical Motifs`)**

#### `F03.2` — Nhà Máy Tạo Bộ Nhân Vật Đầy Đủ 3 Gói Bắt Buộc (`Character Bible Factory` — Luật `AF-ERR-85` & `ENG-ERR-87`)
- Khi tạo/sinh **MỖI nhân vật**, hệ thống BẮT BUỘC mở đủ **3 gói ảnh gốc khóa danh tính** trước khi cho phép đưa vào sản xuất video:
  1. **Gói A — Bộ Hình Ảnh Xoay 360° (`360° Turnaround Sheet`):** Toàn thân nền trung tính đều sáng (**tay trống, 0 rim light, cấm tuyệt đối chữ `"studio"`**) đủ **4 góc chuẩn**: Chính diện (Front 0°) · Nghiêng 3/4 (45°) · Ngang (Side 90°) · Sau lưng (Back 180°), áp dụng quy trình 3-View tuần tự (`ViMax`) khóa tỷ lệ cơ thể.
  2. **Gói B — Bộ Ảnh Khuôn Mặt & Cảm Xúc (`Face & Expression Sheet`):** Cận mặt độ nét cao khóa cấu trúc mắt/mũi/xương hàm/răng qua **6–8 trạng thái cảm xúc** (*Bình thường/Neutral · Cười lộ răng · Ngạc nhiên · Tức giận · Hoảng hốt · Tự đắc · Buồn/Khóc · Nói há miệng*) để lip-sync và cận cảnh không bị trôi mặt.
  3. **Gói C — Bộ Quần Áo, Giày Dép & Phụ Kiện Đi Kèm (`Wardrobe, Footwear & Accessories Breakdown`):** Tách món (Knolling/Detail Sheet) rõ từng bộ trang phục, **giày dép**, mũ/khăn/túi và vật dụng đi kèm trên người nhân vật để AI không bao giờ tự đổi giày, mất khăn hay bịa thêm áo giữa 25 cảnh.
- **Bộ Kiểm Thử 4 Áp Lực (`4-Stress-Test` từ `Toonflow`):** Nút **`Chạy 4-Stress-Test`** kiểm độ giữ mặt (`Identity Similarity >= 0.85`); áp luật **`Failed-Image = Read-Only`** (khóa cứng nút "Dùng làm Reference" trên ảnh lỗi).
- **Kế Thừa Biến Thể (`Variant Inheritance`):** Nhân vật gốc (`Base Character`) đẻ ra biến thể (`Trang phục mưa`, `Bị thương vai trái`) lưu dạng **diff** kế thừa 100% DNA khuôn mặt & giọng nói.

#### `F03.3` — Bộ Bối Cảnh Đa Góc, Đa Chiều & Điểm Neo Không Gian (`Multi-Angle Background Bible`)
- Với **MỖI bối cảnh**, hệ thống BẮT BUỘC gen trước **trọn bộ các góc máy & các chiều của cùng 1 không gian** (không chỉ 1 tấm chính diện phẳng 2D!) để giữ cửa sổ, cây cối, đồ đạc và hướng nắng đồng nhất 100%:
  1. **Toàn cảnh rộng 3/4 (`Establishing 3/4`)** + đánh dấu tối thiểu **3 Điểm Neo Không Gian (`Spatial Anchors`)**.
  2. **Góc nhìn ngược 180° (`Reverse Angle 180°`)** khóa chuẩn trục máy khi đối thoại/rượt đuổi.
  3. **Góc ngang Trái / Phải (`Side Left & Right Profile`)** cho các cú máy tracking di chuyển.
  4. **Góc cao / Toàn cục (`High Angle / Top-Down`)** và **Cận cảnh khu vực hành động (`Detail Close-Up`)**.
- Tùy chọn nút **`Nâng Cấp Lên Bối Cảnh 3D`** → đẩy bộ góc bối cảnh sang nhánh `trumanMap` / `TRELLIS.2` để xoay camera tự do mọi góc 360°!

#### `F03.4` — Nhà Máy Huấn Luyện Character / Style LoRA 1 Nút Bấm (`1-Click LoRA Factory`)
- Tích hợp trực tiếp **`ostris/ai-toolkit` (`:8675`)** (Mode B Local GPU) hoặc đẩy lên Remote Cloud GPU Worker (Mode A):
  - **Bước 1:** Tự động gom 15–25 ảnh sạch từ Character Sheet + các góc biến thể (đã qua bộ lọc sắc nét & `Identity >= 0.88`), tự động tạo caption sạch có trigger token duy nhất (VD: `ohwx_minh`).
  - **Bước 2:** Chọn base model mục tiêu (`FLUX.2 Klein 4B` / `Z-Image-Turbo` / `Wan 2.2 I2V` / `LTX 2.5`) — **tự động bật cứng `DOP (Differential Output Preservation)`** chống lỗi chảy mặt/quên khái niệm gốc của model!
  - **Bước 3:** Hiển thị biểu đồ Loss & Ảnh mẫu (Sample Preview) sau mỗi 250 steps qua SSE real-time; cho phép chọn checkpoint đẹp nhất (`step_1000.safetensors`) và tự động đăng ký vào danh sách LoRA của nhân vật.
  - **Khóa Pháp Lý Nhân Dạng:** Nếu user upload ảnh mặt người thật → bắt buộc tích cam kết bản quyền hình ảnh và lưu `consent_record`.

#### `F03.5` — Cổng Duyệt #2 (`Gate #2 — PREPROD_ASSET_LOCK`, Chống `ENG-ERR-87`)
- Bảng tổng kiểm **6 Bộ Tài Sản Tiền Kỳ Bắt Buộc**: Xanh 100% chỉ khi: (1) Mọi nhân vật chính đủ **360° Turnaround + 6–8 Expressions + Wardrobe/Footwear/Accessories Sheet** và qua `4-Stress-Test`; (2) Mọi bối cảnh chính đủ **bộ Background đa góc (`Establishing 3/4`, `Reverse 180°`, `Side`, `High`, `Detail`) + `>= 3 Spatial Anchors`**; (3) Đủ **Hero Props Sheet**; (4) Đủ **Lookdev/Lighting Keyframe** theo hồi; (5) Có **Storyboard Start/End Keyframes** dùng Ingredients; (6) Mọi nhân vật nói có `Voice ID` & motif nhạc khóa sẵn. Bấm **`Khóa Asset Vault (PREPROD_ASSET_LOCK) & Mở Xưởng Sản Xuất Video`** — **nếu chưa xanh Gate #2, toàn bộ Node `N11` (Video Gen) và luồng Google Flow Video bị khóa cứng ở Backend (`422 PREPROD_ASSET_LOCK_REQUIRED`)!**

---

### `F04` — Bàn Dựng Vô Cực Dạng Node (`Infinite Canvas Node Flow Workbench`)

> **Nền tảng kỹ thuật:** Fork từ `HBAI-Ltd/Toonflow-app` (MIT) (`@vue-flow/core` + Vue 3.5 + `shallowRef` + `v-memo` + `only-render-visible-elements` + 3-Level Zoom LOD + Strict Video Teardown + Shared WebGL Pool chống `ENG-ERR-01..07`).

#### `F04.1` — Thanh Công Cụ & Thao Tác Canvas
- **Cấu trúc màn hình:**
  - **Top Bar (48px):** Tên Dự án / Tập phim · Dropdown chuyển Scene nhanh · Công tắc `Chế độ Xem (Canvas | Grid Storyboard | Timeline)` · Nút `Auto-Layout (Dagre/ELK)` · Nút `Validate Graph` · Đồng hồ Chi phí & VRAM · Nút `Chạy Batch (≤ 4 jobs)`.
  - **Left Palette (240px, thu gọn được):** Kho 18 loại Node phân 5 nhóm (kéo thả trực tiếp vào canvas), danh sách Assets để kéo vào tự tạo Reference Node.
  - **Right Inspector Panel (340px, trượt êm không che canvas):** Thuộc tính chi tiết của Node đang chọn, lịch sử **Prompt Version 1-Line Diff** (học từ Toonflow — cho phép rollback 1 click mọi phiên bản prompt), kết quả chấm điểm `qa4.py` / `is_valid_combo()`, danh sách Takes (bản nháp/final đã gen).
  - **Bottom Mini-Bar:** Zoom slider (`15% → 200%`), nút Fit View, hiển thị mức LOD hiện tại, Minimap (có thể tắt bật), nút `Undo / Redo` (tối đa 50 bước).
- **Hệ thống `@mention` thông minh:** Trong mọi ô Prompt của Node, gõ `@` tự động bật menu gợi ý toàn bộ Nhân vật (`@Minh`), Bối cảnh (`@QuanCaPheCu`), Đạo cụ (`@DongHoCo`), Cú máy (`@DollyIn_Slow`) — tự động nối dây ngầm & bind ảnh tham chiếu sang đúng chuẩn API của model (VD: `<<<image_1>>>` cho Kling, `@Image1` cho Seedance 2.5, Reference Slots cho Veo 3.1)!

#### `F04.2` — Đặc Tả Chính Xác 18 Loại Node Chuẩn Hóa (`N01 → N18`)

| Mã | Tên Node | Nhóm | Cổng Vào (`Inputs`) | Cổng Ra (`Outputs`) | Chức Năng & Ràng Buộc Riêng |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **`N01`** | **Script / Scene Node** | Kịch bản | — | `SCRIPT` | Chứa nội dung Scene, `[ENTRY_STATE]`, `[EXIT_STATE]`, nút "Tách thành Shot Nodes". |
| **`N02`** | **Shot Blueprint Node** | Kịch bản | `SCRIPT`, `CHARACTER_SHEET[]`, `LOCATION_SHEET` | `SHOT_SPEC` | Khóa độ dài shot (`3s–15s`), bộ đệm `+1s`, mục tiêu diễn xuất, chọn mẫu 1 trong 26 Prompt Templates. |
| **`N03`** | **Character Ref Node** | Tài sản | — | `CHARACTER_SHEET` | Kéo từ Asset Vault; chọn biến thể trang phục + LoRA weight (`0.6–0.9`). |
| **`N04`** | **Location / Prop Ref Node** | Tài sản | — | `LOCATION_SHEET` | Chọn góc 3/4 + danh sách 3 Spatial Anchors; tự khóa hướng ánh sáng. |
| **`N05`** | **Optical Preset Node** | Đạo diễn | `SHOT_SPEC` | `OPTICAL_CONFIG` | Chọn từ **1.645 presets** (Camera Body, Lens, Film Stock, Lighting, Effects) + **115 FCML**; chạy thời gian thực `is_valid_combo()` chặn tổ hợp sai quang học. |
| **`N06`** | **Striped Pill 3D Previs Node** | Previs 0-Credit | `SHOT_SPEC`, `OPTICAL_CONFIG` | `PREVIS_VIDEO`, `IMAGE_FRAME` | Nhúng Pure Three.js (`sirioberati` **137 templates**); xuất MP4 `1280×534 24fps < 28.92s` bằng WebCodecs+Mediabunny, khóa tắt lưới `--marks`. |
| **`N07`** | **3D Stage / Blender Previs Node** | Previs 0-Credit | `LOCATION_SHEET`, `SHOT_SPEC` | `PREVIS_VIDEO`, `DEPTH_PASS`, `IMAGE_FRAME` | Chuyển đổi qua lại giữa `trumanMap` Three.js, `Motion Previs Studio` (video quay tay → pose/depth) và `Blender MCP v2.5` Headless (`TRELLIS.2→UniRig`). |
| **`N08`** | **Prompt Compiler & Linter Node** | Đạo diễn | `SHOT_SPEC`, `OPTICAL_CONFIG`, `CHARACTER_SHEET[]`, `LOCATION_SHEET` | `COMPILED_PROMPT` | Tự biên dịch prompt đúng cú pháp model đích + chạy live **`qa4.py` (`Q0–Q11`)** + **20-Taboo Blocker** + **Safety Neutralizer** + lưu Prompt Diff 1 dòng. |
| **`N09`** | **Keyframe / Still Image Gen Node** | Gen Hình | `COMPILED_PROMPT`, `CHARACTER_SHEET[]`, `LOCATION_SHEET`, `IMAGE_FRAME?` | `IMAGE_FRAME` | Gen ảnh Keyframe Đầu/Cuối (`Nano Banana 2`, `Seedream 5.5`, `FLUX 3 / Klein`, `Z-Image-Turbo`, `Soul 2.0`); áp buộc `de-slop` chống da nhựa; nút `Promote to First/Last Frame`. |
| **`N10`** | **Image Edit / Inpaint / Angle Node** | Gen Hình | `IMAGE_FRAME`, `COMPILED_PROMPT` | `IMAGE_FRAME` | Chỉnh sửa cục bộ (đổi góc máy, sửa tay 6 ngón, xóa vật thừa bằng `FLUX Kontext` / `Nano Banana Edit`), tôn trọng luật `Failed-Image = Read-Only`. |
| **`N11`** | **Video Gen Node (Multi-Model)** | Gen Video | `COMPILED_PROMPT`, `IMAGE_FRAME?` (Start/End), `PREVIS_VIDEO?`, `AUDIO_STEM?`, `CHARACTER_SHEET[]` | `VIDEO_CLIP` | **Trái tim sản xuất:** **BỊ KHÓA CỨNG cho tới khi `Gate #2 (PREPROD_ASSET_LOCK)` đã duyệt đủ 6 Bộ Tài Sản (`ENG-ERR-87`)!** **Bắt buộc khóa `Dialogue-Only / no background music`** trên 100% prompt video (`ENG-ERR-88` — nhạc nền chỉ ghép ở hậu kỳ!). Chọn model (`Seedance 2.5`, `MAGI-2`, `Kling 4/3`, `Veo 3.1`, `Wan 3.0/2.2`, `LTX 2.5`) hoặc **7-Dim Auto-Router**; ưu tiên **Ingredients-to-Video / Frames-to-Video** + `Gen Nháp 480p` trước → `Chốt 1080p`. Mọi shot lỗi **BẮT BUỘC gen lại thay thế — NGHIÊM CẤM BỎ/GHÉP THIẾU**! |
| **`N12`** | **Voice & Dialogue Node** | Âm thanh | `SCRIPT` | `AUDIO_STEM` | Sinh thoại tách lớp (`VieNeu-TTS-v3-Turbo` Việt, `Fun-CosyVoice3`, `Kokoro-82M`, `Fish Audio`, `ElevenLabs`); chỉnh tốc độ, cảm xúc, lấy thời lượng thực ép ngược lại `Shot Blueprint`. |
| **`N13`** | **Lip-Sync & Performance Node** | Âm thanh/VFX | `VIDEO_CLIP` (hoặc `IMAGE_FRAME`), `AUDIO_STEM` | `VIDEO_CLIP` | Tự động định tuyến: Anime/2D/3D/Người thật → **`InfiniteTalk`**; chỉnh biểu cảm nhẹ → **`LivePortrait` (vá MediaPipe)**; khóa tuyệt đối không cho chọn `LatentSync` trên Anime. |
| **`N14`** | **Music & Beat-Sync Node** | Âm thanh | `SCRIPT`, `TIMELINE_MARKERS?` | `AUDIO_STEM`, `BEAT_MAP` | Sinh nhạc gốc không bản quyền qua **`ACE-Step 1.5 XL`** (12 Stems tách rời + Series LoRA giữ motif), tự trích xuất **OLS 3-Band Beat Map** (Bass/Mid/High) để cắt cảnh theo nhịp! |
| **`N15`** | **SFX & Foley Node** | Âm thanh | `VIDEO_CLIP` | `AUDIO_STEM` | Sinh tiếng động đồng bộ cảnh bằng **`MOSS-SFX` / VLM + Thư viện CC0** (tự động chặn tuyệt đối `MMAudio` & `HunyuanVideo-Foley` khi `COMMERCIAL_STRICT`). Tích hợp nút **`Strip AI BGM (Fuzz Puppy)`** tách nhạc rác nếu clip AI lỡ dính nhạc. |
| **`N16`** | **VFX Cleanup & 4K Upscale Node** | Hậu kỳ | `VIDEO_CLIP` | `VIDEO_CLIP` | Xóa vật thừa (`Netflix VOID`), tách nền (`SAM3 + BiRefNet`), nâng cấp 4K thông minh: **Live-Action → `SeedVR2`**, **Anime/2D → `FlashVSR v1.1+`** (tự chặn dùng chéo!). |
| **`N17`** | **HyperFrames Code Overlay Node** | Hậu kỳ Code | `VIDEO_CLIP`, `AUDIO_STEM?`, `BEAT_MAP?` | `VIDEO_CLIP` | Lớp Code khóa 100% **Tiêu đề, Lower-Third, UI App, Logo, Phụ đề Karaoke/Cinematic** bằng HTML/CSS/JS + WAAPI (124 Shot Cards có sẵn) — AI không bao giờ phải vẽ chữ! |
| **`N18`** | **Master Merge & QC Gate Node** | Xuất bản | `VIDEO_CLIP[]`, `AUDIO_STEM[]` | `TIMELINE_TRACK` | Gom các nhánh shot vào Timeline tổng (`F09`), kích hoạt `Blind Jury QC`, `ACES 2.0 LUT` & xuất `MP4 Master` / `NLE Project` (`F10`). |

---

### `F05` — Xưởng Tiền Kỳ 3D 0-Credit (`4-Branch Zero-Credit Previs Studio`)

Mở full-screen hoặc mở trực tiếp từ Node `N06`/`N07`:
1. **Nhánh 1 — Striped Pill Camera Director (`@1studio/camera-director` — Pure Three.js):**
   - Tìm kiếm tức thì trong **137 mẫu cú máy điện ảnh** (`10-seedance-137-camera-catalog.md`) phân theo 12 nhóm (Dolly, Orbit, Crane, Handheld, Whip-Pan, Bullet-Time, Rack Focus, POV...).
   - Thanh chỉnh thời gian thực: `Duration (3s–28.0s — cảnh báo đỏ nếu > 28.92s!)`, `Focal Length (14mm–200mm)`, `Số nhân vật Striped Pill (1–5)`, `Tọa độ quỹ đạo Keyframe Bezier`, `Tắt cứng lưới --marks` trước khi xuất.
   - Bấm **`Xuất Previs MP4 (0 Credit)`** → Render bằng WebCodecs + Mediabunny chuẩn `1280×534 24fps CFR` trong `< 5 giây`, tự lưu vào Asset & gắn thẳng vào Node `N11`!
2. **Nhánh 2 — 3D Stage & Blocking (`trumanMap`):**
   - Đặt phòng, đạo cụ, nguồn sáng chính (Key/Fill/Rim) và di chuyển camera tự do trong không gian 3D để lấy **First Frame / Depth Pass / Canny Pass**.
3. **Nhánh 3 — Video-to-Control (`Motion Previs Studio` MCP):**
   - Cho phép Chủ tịch/nhân sự dùng điện thoại tự quay 5 giây diễn xuất/múa võ/cầm sản phẩm → tự trích xuất khung xương OpenPose / Depth / Optical Flow làm xương điều khiển cho `Wan 2.2` / `Kling` / `Seedance`!
4. **Nhánh 4 — Blender Headless & 3D Asset Factory (`TRELLIS.2 → UniRig → Blender MCP v2.5`):**
   - Dành cho 20% cảnh hành động/VFX phức tạp: nhập 1 ảnh đạo cụ/nhân vật → `TRELLIS.2` dựng mesh 3D sạch → `UniRig` gắn xương tự động → đẩy vào Blender Headless render pass màu + depth + normal map (mặc định `DISABLE_TELEMETRY=true`).

---

### `F06` — Trình Biên Dịch Prompt & Động Cơ Quang Học (`Prompt Compiler & Optical Engine`)

- **Thư viện 1.645 Quang học + 115 FCML (`@1studio/presets-engine`):**
  - Giao diện chọn 4 cột trực quan: `Máy quay & Cảm biến` · `Ống kính & Tiêu cự` · `Ánh sáng & Thời tiết` · `Chuyển động FCML`.
  - **Hàm khóa logic `is_valid_combo()`:** Nếu chọn `Ống kính Anamorphic 40mm` thì tự ẩn/gạch bỏ các lựa chọn mâu thuẫn (VD: `Fisheye Distortion` hoặc `iPhone Vertical Selfie`); tự dịch tổ hợp sang mô tả vật lý ánh sáng chuẩn xác thay vì từ sáo rỗng.
- **Bộ Chấm Lỗi Trước Khi Bắn API (`Pre-Flight Gate` — chạy tự động trong `< 50ms`):**
  1. **Kiểm tra 20 Cấm Kỵ (từ `09_SO_DEN_LOI`):**
     - Từ rác: `8K, masterpiece, stunning, hyperrealistic, photorealistic, award-winning` → tự tô đỏ & nút `Xóa 1 chạm`.
     - Sai quy tắc từng model:
       - `Seedance 2.5`: chặn `"tripod"`, `"no crane"`, `"very still"`, `"frozen"`, dấu ngoặc đơn `(...)`, video ref `>= 28.92s`; tự chạy **12 luật `qa4.py` (`Q0–Q11`)**.
       - `Nano Banana 2`: ép cỡ chữ HOA `1K`/`2K`/`4K`, chặn ghi thông số ống kính `50mm/f2.8`.
       - `Kling 4/3`: chặn từ `"no"` trong Negative Prompt.
       - `LTX 2.5`: chặn `"dust"`, `"particles"`, `"motes"`, `"reflections"`, ép thời lượng **CHẴN** ở 1080p/24fps.
       - `GPT Image 2.5`: khóa `quality: medium` cho chân dung chống da nhựa quá sắc.
       - `Mọi Video Model`: tự tiêm `no background music, clean ambient foley only` vào nhánh audio và kiểm tra cấm vẽ chữ `> 3 ký tự`.
  2. **Safety Neutralizer:** Phát hiện từ khóa nhạy cảm (bạo lực, máu me, bản quyền thương hiệu) và đề xuất câu diễn đạt điện ảnh an toàn tương đương.

---

### `F07` — Bộ Định Tuyến Thực Thi Lai 3 Chế Độ: `0-API-Key (CLI + Chrome CDP)` · Local GPU · Cloud BYOK (`Hybrid Execution Router`)

- **Hỗ Trợ 3 Chế Độ Chạy Linh Hoạt (Chuyển Đổi 1 Chạm, Mặc Định `0-API-Key` Cho Studio Nội Bộ):**
  1. **`LOCAL_CLI` Mode (0 API Key cho toàn bộ tầng LLM 7 Vai Trò — Đạo diễn / Kịch bản / Cold-Read / Blind Jury / Prompt Linter):**
     - Tự động quét và kết nối các CLI chính hãng đã đăng nhập trên máy (`antigravity`, `codex`, `claude`, `gemini`, `ollama`, `gcloud auth application-default`) qua `LocalCliRunner` (`stdin` streaming + `NO_COLOR=1` + lọc ANSI + Zod validation, chống `ENG-ERR-58`) và đồng bộ 1–1 với cấu hình **7 Vai Trò Chọn Model Động (`F13`)**.
     - Hỗ trợ **Auto-Failover `quota-cooldown.json`** (`ENG-ERR-74` BOM-safe): tự đổi mượt sang `fallbackModel` khi `primaryModel` dính rate-limit/quota (lỗi `AUTH_ERROR` thì dừng báo rõ thay vì im lặng).
  2. **`CHROME_CDP_ASSISTED` Mode — Dual Chrome Bridge (0 API Key cho Web Video/Image Studio — Chỉ mở ở `STUDIO_INTERNAL`):**
     - **Nhánh 2A — Ưu tiên cho Google Flow / Veo 3 (`ExtentionVideo` + `FilmOS` — Đóng Gói Sẵn Tại `E:\1studio\TOOLS\`):**
       - Sử dụng cầu nối sẵn **`E:\1studio\TOOLS\ExtentionVideo\bridge\flow-bridge.js`** (chạy ngầm 24/7 qua Windows Scheduled Task `1StudioFlowBridge` trên **`http://127.0.0.1:8765`** + đã đăng ký global MCP **`flow-bridge`** với 2 tool `send_scenes_to_flow` & `flow_bridge_status`, tự chuyển `httpMode='client'` khi nhiều Agent cùng gọi).
       - Chrome MV3 Extension **`"Claude to Flow"`** (`E:\1studio\TOOLS\ExtentionVideo\extension`, load unpacked) điền prompt bằng **`chrome.debugger` trusted input** (vượt triệt để kiểm tra `isTrusted` của Google Flow mà DOM event giả hay bị bỏ qua), có queue bền qua `chrome.storage.local` + `chrome.alarms` watchdog chống tụt batch, gắn nhãn **`SHOT_001..N`** khớp tải `SHOT_XXX_4K.mp4`, và tự đẩy sự kiện generation/verdict về ground-truth corpus tại **`E:\1studio\TOOLS\FilmOS\Docs\superpowers\research\corpus\corpus.jsonl`** (`POST /corpus` idempotent theo `event_id`).
       - Skill toàn cục đi kèm **`flow-batch-video`** (nằm trong plugin `1studio-ai-film-director`) đã khóa sẵn continuity-sheet, director-styles và scene-writing chuẩn Veo.
     - **Nhánh 2B — Đa nền tảng mở rộng cho Kling Web · Seedance / Dreamina Web · Higgsfield Web · Runway Web (Playwright CDP `:9222`):**
       - Kết nối **cửa sổ Chrome hiển thị thật** của Chủ tịch qua `http://127.0.0.1:9222` (`--user-data-dir="E:\1StudioData\chrome-profile"`, tách biệt hoàn toàn profile cá nhân — chống `ENG-ERR-56`) sử dụng **`microsoft/playwright-mcp` (`--cdp-endpoint`) ARIA Accessibility Snapshot** kết hợp Playwright `connectOverCDP` (tắt `browser_run_code_unsafe` chống RCE `ENG-ERR-69`).
       - Hỗ trợ bộ **Site Adapter Config** dạng JSON (dùng **ARIA/Role Selector + Semantic Accessibility Snapshot** kiểu Chrome DevTools MCP để bền vững khi web đổi CSS, chỉnh sửa nhanh trong 2 phút không cần build lại code).
     - **Bảng Điều Khiển `Studio Chrome Bridge Panel`:**
       - Đèn trạng thái sống cho cả **`Flow Bridge :8765`** (`EXT POLLING / ONLINE / STANDBY` + nút gửi batch `POST /push` + xem `corpus.jsonl`) lẫn nút 1 chạm **`Mở Studio Chrome (:9222)`** + trạng thái từng tab đã đăng nhập (`READY` / `NOT_LOGGED_IN` / `PAUSED_NEEDS_HUMAN`).
       - Luồng chạy tuần tự nhịp tự nhiên (`CHROME_MAX_CONCURRENT_JOBS = 1`, giãn cách tối thiểu `>= 30s` trên Flow / `10–20s` trên CDP): tự focus ô `contenteditable` (`safeRichTextInput` / `chrome.debugger` trusted input — `ENG-ERR-54`) → tự gán file Keyframe / Striped Pill MP4 (`setInputFiles` — `ENG-ERR-52`) → bấm Generate → theo dõi hoàn tất → thu hồi file tải về bằng **Dual Detector** (`Browser.setDownloadBehavior` + theo dõi `.crdownload` — `ENG-ERR-53`) → lưu vào `media/sha256/`.
       - **Chốt Bàn Giao Cho Người (`PAUSED_NEEDS_HUMAN` — Chống `ENG-ERR-57`):** Tuyệt đối **0 stealth, 0 vượt CAPTCHA**. Ngay khi phát hiện trang yêu cầu đăng nhập lại, 2FA hoặc CAPTCHA/Turnstile → lập tức tạm dừng job, giữ nguyên cửa sổ Chrome đang mở, gửi cảnh báo sang Desktop + Mobile Companion; sau khi Chủ tịch thao tác xong trực tiếp trên Chrome thì bấm nút **`Tôi đã xác minh — Tiếp tục`**.
  3. **`LOCAL_GPU` & `CLOUD_BYOK / Vertex ADC` Mode:**
     - Tự động ưu tiên Local NVIDIA GPU Sidecar (`ComfyUI`, `LightX2V`, `ACE-Step`, `CosyVoice3`, `VieNeu-TTS`, `SeedVR2`, `FlashVSR+`) khi phát hiện card rời Mode B; hỗ trợ bổ sung Cloud BYOK API hoặc Google Vertex AI ADC (`gcloud auth application-default login`) bất cứ khi nào cần chạy song song tốc độ cao hoặc bật chế độ SaaS đa người dùng.

- **Bộ Chọn Model Thông Minh 7 Chiều (`7-Dim Provider Selector` — Clean-Room):**
  - Người dùng có thể **Chọn thủ công** HOẶC bật **`Auto-Select Smart Mode`**, hệ thống tự chấm 7 chiều: *(1) Loại cảnh (Thoại / Hành động / Anime / Sản phẩm / Phong cảnh), (2) Cần giữ mặt chặt hay không, (3) Có Previs Video / Start-End Frame không, (4) Độ dài yêu cầu, (5) Hardware & Auth Profile hiện tại (`LOCAL_GPU` / `CHROME_CDP_ASSISTED` / `LOCAL_CLI` / `CLOUD_BYOK`), (6) Giới hạn ngân sách còn lại, (7) Cờ Legal `COMMERCIAL_STRICT`*.
  - Bảng định tuyến chuẩn mặc định:
    - *Nháp tốc độ / thử góc (Draft 480p):* Local `Wan 2.2` / `LTX 2.5` (nếu Mode B) hoặc `CHROME_CDP_ASSISTED` (Flow/Kling/Seedance Web) / `Seedance 2.5 Fast` (Mode A).
    - *Cảnh 3D Previs Control & Đa Tham Chiếu:* `Seedance 2.5` (`@Image` + `@Video` Striped Pill — qua Chrome CDP hoặc API).
    - *Cảnh Độc Thoại / Lip-Sync Tự Nhiên / Physics Cao:* `Veo 3.1` (qua Google Flow Chrome CDP / Vertex ADC / API) hoặc `Kling 4` hoặc `MAGI-2`.
    - *Cảnh Anime / Hoạt Hình:* `Seedance 2.5` / `Wan 3.0` + `FlashVSR+` 4K.
    - *Ảnh Keyframe Hero:* `Nano Banana 2` / `Seedream 5.5` / `FLUX 3` / Local `FLUX.2 Klein` + LoRA.
- **Quản Lý Hàng Đợi & Chi Phí (`Job Queue Drawer`):**
  - Hiển thị tiến độ từng job (SSE live), trạng thái đặc biệt `PAUSED_NEEDS_HUMAN` (kèm nút nhảy thẳng tới tab Chrome), thời gian ước tính, chi phí Pre-Auth (`HOLD`), nút `Hủy Job (Release Credit)`, nút `So sánh 4 Takes song song (Quad-View Compare)`.
  - Tự động **Download & Persist về Kho Local / Cloudflare R2** ngay khi hoàn tất (`ENG-ERR-19`, `ENG-ERR-53`).

---

### `F08` — Xưởng Âm Thanh Tách Lớp & Nhịp Điệu (`Audio Spine Studio`)

- **3 Đường Âm Thanh Tách Biệt Bắt Buộc (`3-Bus Architecture`):**
  - `Bus 1 — Dialogue (Thoại)`: `-12 đến -6 dBFS`, ưu tiên rõ lời, hỗ trợ **Tiếng Việt chuẩn giọng Bắc/Trung/Nam (`VieNeu-TTS-v3-Turbo`)**, đa ngôn ngữ cảm xúc cao (`Fun-CosyVoice3`), siêu nhẹ CPU (`Kokoro-82M`), Cloud (`Fish Audio` / `ElevenLabs`). Cho phép gán thời gian nghỉ (pause ms), nhấn trọng âm, nghe thử tức thì trên 6 nút transport chuẩn Gate `G12`.
  - `Bus 2 — SFX & Ambience (Tiếng động & Không gian)`: Sinh từ video bằng `MOSS-SFX` hoặc tìm tự động trong thư viện **CC0 Foley** theo mô tả VLM của cảnh.
  - `Bus 3 — Music & Stems (Nhạc nền)`: Sinh bằng **`ACE-Step 1.5 XL`** (trả về tách riêng Stems: `Drums / Bass / Melody / Vocals / Strings` — cho phép tắt riêng Vocal khi nhân vật đang nói, và huấn luyện **Series Music LoRA** để toàn bộ 20 tập phim dùng chung 1 giai điệu chủ đạo!).
- **Tiện Ích Độc Quyền & Cổng Hậu Kỳ Local Cho Clip AI 8s/15s (`ENG-ERR-86`, `ENG-ERR-88`, `AF-ERR-83/84/87`):**
  - **`Dialogue-Only Video Gen + Local Music Spine`:** 100% video gen trên Flow/Veo **chỉ có thoại, không nhạc nền** (`no background music`); toàn bộ **nhạc nền được xử lý 100% ở hậu kỳ Local** ghép hợp lý chạy liên tục qua nhiều đoạn video để chuyển âm thanh & cảm xúc liền mạch (`100% Local Post-Production First`).
  - **`Strip Dirty AI Audio (Demucs / Fuzz Puppy)`:** Tự động tách sạch nhạc nền rác rời rạc dính trong từng clip AI `8s` / `15s`, chuẩn hóa đồng đều âm lượng thoại (`Bus 1`) giữa mọi clip, và trải lớp **Room-Tone / Ambience (`Bus 2`)** xuyên suốt chống khoảng lặng chết.
  - **`No Hard-Cut Music Guard (Nhạc Liên Tục & Giảm Dần Qua Phân Cảnh)`:** Khóa 1 bản nhạc nền `Bus 3` chạy liên tục qua các mối nối 8s/15s trong cùng cảnh; khi chuyển phân cảnh/hồi bắt buộc tự chèn **Fade-Out giảm dần (`1.5–3.0s`)** hoặc **`acrossfade` mượt (`2.0s`)** + **J-Cut/L-Cut (`0.5–1.2s`)** — **CẤM cắt bụp khi nhạc đang to làm hụt cảm xúc!**
  - **`OLS 3-Band Beat-Sync Auto-Cut`:** Phân tích đường sóng Bass/Mid/High của track nhạc → tự đặt các điểm Marker nhịp trống lên Timeline `F09` để tự động snap điểm cắt cảnh đúng nhịp!
  - **`Auto-Ducking & 2-Pass -14 LUFS Master`:** Tự nén nhạc `-8 dB` (`attack 50ms / release 400ms`) mỗi khi có tín hiệu trên `Bus 1 (Dialogue)` và chuẩn hóa đầu ra bằng 2-Pass FFmpeg `loudnorm` (`ENG-ERR-44`).

---

### `F09` — Timeline Đa Lớp, Motion Graphics Bằng Code & Chấm Màu ACES 2.0 (`Timeline & Color Studio`)

- **Giao Diện Viewport + Multi-Track:**
  - Viewport xem trước dùng nền **Neutral Reference Gray `#1C1E21`** (chuẩn chấm màu không sai lệch mắt), thanh điều khiển đủ 6 nút Transport + Timecode `HH:MM:SS:FF` (`tabular-nums`) + nút `A/B Split Wipe` (so sánh trước/sau màu LUT hoặc trước/sau 4K Upscale).
  - **6 Lớp Track mặc định:**
    - `V3 — HyperFrames Code Overlays` (Chữ, Tiêu đề, Lower-Third, UI App, Phụ đề — render bằng HTML/CSS/WAAPI sắc nét 4K).
    - `V2 — B-Roll / VFX / Cutaways`
    - `V1 — Main Video Shots` (hiển thị dạng Filmstrip + badge trạng thái Draft/Final + biểu tượng Khóa `🔒` nếu người dùng đã chỉnh tay).
    - `A1 — Dialogue` · `A2 — SFX/Foley` · `A3 — Music Stems` (vẽ waveform thật, hiển thị Beat Markers).
- **Cơ Chế Đồng Chỉnh Sửa Người–AI (`openfilm` Overrides + 3-Way Semantic Merge — chống `ENG-ERR-38`):**
  - Mọi thao tác cắt, kéo dài, dịch vị trí, đổi volume, khóa track của người dùng được lưu vào `timeline_overrides` (bất biến).
  - Khi Agent AI sinh lại 1 cảnh hoặc cập nhật thoại, hệ thống chỉ ghép phần chưa bị khóa; nếu đụng phần người dùng đã chỉnh tay → hiện hộp thoại `Diff Resolver` cho chọn `Giữ bản của tôi` hoặc `Nhận bản mới của AI`.
- **Thư Viện `124 Shot Cards` & `FIXED vs Exposed Inspector` (`HyperFrames`):**
  - Chọn 1 mẫu đồ họa chữ/bảng biểu/quảng cáo từ 124 mẫu chuẩn; panel bên phải chỉ mở ra các tham số **`Exposed`** (Tiêu đề, Phụ đề, Màu thương hiệu, Logo PNG, Thời lượng) trong khi khóa cứng layout **`FIXED`** để AI hoặc nhân viên không bao giờ làm vỡ thiết kế!
- **Phòng Chấm Màu ACES 2.0, Cân Đáy Đen `p1` & Cổng Kiểm Tra Chuyển Cảnh Đồng Bộ (`Visual Transition Gate — ENG-ERR-86`):**
  - Áp dụng **24 camera `.ctf` transforms** + **21 `.cube` LUTs** điện ảnh (từ `openfilm`).
  - Nút **`Auto-Match Black Floor (p1)`**: Tự đo phân vị tối `p1` (percentile 1%) và độ sáng trung bình của toàn bộ các shot trong cùng 1 Scene (vì AI hay sinh shot 1 tối sâu, shot 2 xám nhạt) và tự động cân khớp 100% độ đen & cân bằng trắng đồng nhất!
  - **Cổng Kiểm Tra Log Gen, Đủ 100% ID Shot & Chuyển Cảnh Mượt 8s/15s (`Post-Production Completeness & Smooth Transition Gate — ENG-ERR-86 / ENG-ERR-88`):**
    1. **Cổng Check Log & Đủ ID Shot (`BẮT BUỘC` trước khi dựng):** Kiểm tra tự động log gen video + đối chiếu từng ID liên tục `SHOT_001 → SHOT_NNN`. Nếu phát hiện bất kỳ shot lỗi chưa thay thế hoặc thiếu ID nào → **CHẶN CỨNG GHÉP HẬU KỲ (`POSTPROD_MISSING_SHOTS_BLOCKED`)**, bắt buộc gửi gen lại bổ sung đủ 100%, **nghiêm cấm bỏ shot và ghép thiếu!**
    2. **Chuyển cảnh mượt mà khi hết mọi đoạn 8s / 15s:** Tự động trim `0.2–0.4s` phần đầu/cuối bị cứng, kiểm **Cut-on-Action** + **J-Cut/L-Cut** + **chuyển cảnh mềm (`xfade`/`dissolve` mượt `0.25–0.8s`) đồng bộ chính xác với nhạc nền hậu kỳ liền mạch**!

---

### `F10` — Hậu Kỳ VFX 4K & Xuất Bản 1-Click Sang NLE (`VFX Finishing & NLE Export`)

- **Bảng Chuẩn Hóa VFX Tự Động (chạy hàng loạt trên toàn tập hoặc từng shot chọn):**
  - `Tự chọn Upscaler theo thể loại`: Live-Action → `SeedVR2 4K`, Anime/2D → `FlashVSR v1.1+ 4K`.
  - `Xóa vật thừa thông minh`: Khoanh mask nhanh trên frame → gửi `Netflix VOID` xóa sạch logo/dây điện/lỗi thừa theo chuyển động.
  - `Tách nền Green-Screen ảo`: `SAM3 + BiRefNet` xuất Alpha Matte sạch ghép vào bối cảnh mới.
- **Hộp Thoại Xuất Bản 5 Định Dạng (`Export Master Dialog`):**
  1. **MP4 Master Phát Hành (YouTube / Cinema / TikTok):** Chọn preset `4K UHD 24fps` · `1080p Full HD` · `Vertical 9:16 1080×1920`, tự động khóa `yuv420p`, `bt709`, `CFR`, `2-pass -14 LUFS`, `+faststart`, xuất kèm file phụ đề `.srt`/`.vtt` và gói HLS `.m3u8` (nếu đẩy lên CMS/R2).
  2. **Premiere Pro / DaVinci Resolve (`xmeml v4` XML):** Xuất đầy đủ cuts, audio tracks, markers, kèm thư mục media ASCII sạch.
  3. **Final Cut Pro / DaVinci Resolve Free (`FCPXML 1.10` + `.cube` LUT / `.drx`):** Mở ngon 100% trên cả DaVinci Resolve bản Free 21.1 không bị khóa API (`ENG-ERR-46`).
  4. **DaVinci Resolve Studio Live Push (`MCP v5.7`):** 1 bấm đẩy thẳng timeline đang mở sang DaVinci Studio đang chạy trên máy trạm.
  5. **CapCut / JianYing Native Draft (`v10 Portable Bundle`):** Sinh trọn bộ `draft_content.json` + `draft_meta_info.json` chuẩn microsecond `1µs` (`ENG-ERR-45`) — mở thẳng trên CapCut Desktop Windows/macOS để chỉnh sửa cuối nếu cần!

---

### `F11` — Hội Đồng Chấm Mù, Kiểm Duyệt Pháp Lý & Xuất Bản Đa Kênh (`Blind Jury QC, Legal & Publish`)

- **Trạm Nghiệm Thu 2 Lượt Playback Bắt Buộc (`2-Pass Review Player`):**
  - Hệ thống ghi nhận log xem thực tế (`playback_pass_count`):
    - **Lượt 1 (Mắt Đạo Diễn — Có Tiếng):** Xem 1× không tua, bấm phím `M` đánh dấu tức thì mọi lỗi hình/tiếng/nhịp tại đúng timecode (tự sinh thẻ lỗi gắn vào đúng Shot Node trên Canvas).
    - **Lượt 2 (Kiểm Định Chữ & Thị Giác — Tắt Tiếng):** Tự động mute kiểm tra xem mạch kể hình ảnh có tự hiểu được không và soi kỹ lỗi chính tả/phụ đề/nhảy màu.
- **Hội Đồng Chấm Mù 2 Vòng (`2-Round Blind Jury` — Chống `ENG-ERR-40`):**
  - Trích xuất khung hình chính + transcript + audio metrics gửi vào 2 phiên LLM/VLM độc lập (Vòng 1 chấm thô → sửa lỗi theo `L1–L7` → Vòng 2 chấm lại **không được biết điểm Vòng 1**).
  - Bảng điểm 6 tiêu chí (Nhất quán nhân vật · Mạch nhân-quả · Nhịp dựng · Chất lượng hình/da · Âm thanh/Lip-sync · Tính điện ảnh) phải đạt trung bình `>= 8.0/10` và không tiêu chí nào `< 6.5` mới mở đèn xanh Cổng #3.
- **Tường Lửa Pháp Lý & Chứng Chỉ Phát Hành (`Legal & Disclosure Certificate`):**
  - Tự động quét toàn bộ cây tài sản & lịch sử gen của dự án → in bảng **Bill of Materials (BOM) Pháp Lý**: liệt kê 100% model, LoRA, nhạc, SFX đã dùng và xác nhận `0` tài sản Non-Commercial / EU-Ban / AGPL.
  - Tự sinh **Checklist Khai Báo AI 2026** (nhắc bật tick `Altered/Synthetic Content` trên YouTube Studio / TikTok nếu chứa cảnh tả thực) và gắn metadata **C2PA** tùy chọn.
- **Cổng Duyệt #3 & Phân Phối Vệ Tinh:** Bấm **`Phê Duyệt Phát Hành Chính Thức`** → Tùy chọn đẩy cắt 5–10 clip dọc `9:16` highlight tự động cho kênh vệ tinh (`TikTok/Reels/Shorts`).

---

### `F12` — Giao Hàng Đa Nền Tảng: Web + Desktop App + Mobile Companion (`Cross-Platform Delivery`)

1. **Web Studio (`apps/web`):** Chạy trên Chrome/Edge/Safari, truy cập qua trình duyệt hoặc triển khai SaaS đa người dùng.
2. **Desktop Studio App (`apps/desktop` — Electrobun Windows/macOS):**
   - Khởi động `< 1s`, tích hợp **Sidecar Manager UI** (xem trạng thái, bật/tắt, cập nhật, tải model có thanh tiến độ IPv4 resume + SHA-256 cho `ComfyUI`, `LightX2V`, `ai-toolkit`, `ACE-Step`, `CosyVoice3`, `VieNeu-TTS`, `Blender MCP`, `TRELLIS.2`) + **Nút 1 chạm `Mở Studio Chrome (:9222)`** & bảng theo dõi `LOCAL_CLI` (`gemini` / `claude` / `codex` / `ollama`).
   - Tự bảo vệ chống zombie process bằng Win32 Job Object (`ENG-ERR-24`), không bao giờ đóng cửa sổ Chrome của người dùng khi detach (`ENG-ERR-51`), lưu DB an toàn ngoài OneDrive (`ENG-ERR-26`).
3. **Mobile Companion Reviewer (`apps/companion` — PWA `390×844` + APK bọc chuẩn `Capacitor` / Kotlin Compose):**
   - **Kiến trúc đóng gói Mobile chuẩn `1STUDIO`:**
     - **Bọc nhanh Web Companion & Game HTML5 (`SOURCE/games/`):** Dùng **`ionic-team/capacitor` (MIT)** (`https://localhost`, `CapacitorHttp` chống CORS, build Gradle local 100% trên Windows → kiểm thử tự động trên **LDPlayer 14 / AVD** bằng **`@mobilenext/mobile-mcp v1.0.21`** với `DO_NOT_TRACK=1` & `MOBILEMCP_DISABLE_TELEMETRY=1`, chụp ảnh bằng `adb pull`).
     - **Consumer App iOS+Android Native (nếu mở rộng sản phẩm thương mại đại chúng):** Dùng **`expo/expo` (MIT, SDK v55–58, CNG + `@expo/fingerprint`)** với `lucide-react-native` / `@tabler/icons-react-native` (**CẤM `@expo/vector-icons`**).
     - **App Android chuyên sâu:** Kotlin Jetpack Compose (`com.nextai.solution.filmstudio`) dùng VectorDrawable XML tĩnh từ `google/material-design-icons/symbols/android/*_24px.xml`.
   - **Trải nghiệm cho Chủ tịch Tony khi ra khỏi văn phòng:** Quét QR LAN hoặc đăng nhập đám mây · Inbox Cổng Duyệt #1/#2/#3 (stream HLS `.m3u8`) · 3 nút lớn thao tác 1 tay (`DUYỆT & CHẠY TIẾP` · `GHI CHÚ SỬA` · `TẠM DỪNG NGÂN SÁCH`) · Cảnh báo real-time khi chạm 80% ngân sách, Luật 3 Cú Trượt, `PAUSED_NEEDS_HUMAN` (Chrome CDP), hoặc Watchdog vừa phục hồi 1 task sau sự cố mất điện!

---

### `F13` — Trung Tâm Điều Phối 7 Vai Trò, Tự Quét LLM & Watchdog Chống Mất Context (`Studio Command Center — Integrated with :4789 Daemon`)

> **Tích hợp trực tiếp với hạ tầng đang chạy sống tại [`E:/1studio/infra/studio-daemon/`](file:///E:/1studio/infra/studio-daemon/watchdog-daemon.mjs) (`http://127.0.0.1:4789/`, Windows Scheduled Task `1StudioWatchdogDaemon`).**

#### `F13.1` — Máy Quét LLM, AI Agent & Phần Cứng Tự Động (`Auto-Scanner Panel`)
- Nút **`Quét lại hệ thống ngay`** gọi `POST /api/v1/system/llm-catalog/rescan`:
  - Tự động phát hiện mọi AI CLI trên PATH (`antigravity`, `codex`, `claude`, `gemini`, `copilot`, `aider`, `opencode`), Local LLM Server (`Ollama :11434`, `LM Studio :1234`), kết nối Chrome CDP (`:9222`), GPU NVIDIA/VRAM (`MODE_A_CLOUD_CLI` vs `MODE_B_NVIDIA_GPU`), và số Global Skills hiện có.
  - Hiển thị trạng thái `LIVE` / `IN_COOLDOWN` (kèm đồng hồ đếm ngược thời gian hết cooldown) / `NOT_INSTALLED`.

#### `F13.2` — Bảng Chọn AI Model Cho 7 Vai Trò Tinh Gọn (`7-Role Model Selector Matrix`)
- Hiển thị bảng quản trị Light-First cho **7 Vai Trò Sắc Bén** (thay thế hoàn toàn mô hình 14–34 agent cồng kềnh, ánh xạ 1–1 với `Agent-0` + `Station 1..6` trong [`1company-orchestrate.mjs`](file:///e:/1studio/scripts/1company-orchestrate.mjs)):
  1. `ceo-orchestrator` (`Agent-0`) · 2. `architect-researcher` (`Station-1`) · 3. `design-director` (`Station-2`) · 4. `backend-cms-devops` (`Station-3`) · 5. `frontend-mobile-game` (`Station-4`) · 6. `qa-verifier-fixer` (`Station-5`) · 7. `security-legal-auditor` (`Station-6`) + cấu hình riêng `weakSummarizer` (model rẻ/nhanh tóm tắt lịch sử & commit).
- Cho phép Chủ tịch đổi ngay trên UI (hoặc CLI `studio-ctl.mjs set-model`): **`Primary Model`** · **`Fallback Model`** · **`Thinking Level (low/medium/high/xhigh)`** → lưu nguyên tử xuống `studio-roles.config.json` (UTF-8 không BOM) và áp dụng tức thì cho lượt chạy kế tiếp không cần khởi động lại app!

#### `F13.3` — Nhật Ký `Doing / Done / Pending` & Khôi Phục Sau Mất Điện (`Crash-Safe Recovery Viewer`)
- Hiển thị live toàn bộ `active_tasks.json` + lịch sử `doing_history.jsonl` (mỗi task ghi rõ: *Các bước đã xong + bằng chứng · Bước đang làm dở + PID sở hữu · Các bước còn lại · Luật bất biến chống trôi ngữ cảnh*).
- Hiển thị đồng hồ ngân sách tự chữa lỗi **`Self-Heal Budget (X / 3 lần trong 1 giờ)`** và danh sách **`Resume Packets (resume-*.md)`** sinh tự động ngay sau khi Windows bật lại từ mất điện/BSOD/đơ máy → nút 1 chạm **`Khôi phục & Làm tiếp từ điểm dừng`**.

---

### `F14` — Cổng Thu Tiền Thương Mại Đa Thị Trường (`Global MoR + Vietnam Dynamic VietQR`) & Vận Hành Zero-Trust 3-2-1

#### `F14.1` — Thu Tiền Quốc Tế & Việt Nam Tích Hợp (`Dual Payment Checkout`)
- **Nhánh Quốc tế (`USD/EUR` — Mặc định cho `1 Person Company`):** Tích hợp **Merchant of Record (`Paddle` / `Lemon Squeezy`)** tự xử lý 100% thuế VAT/Sales Tax toàn cầu & chống tranh chấp thẻ (tùy chọn mở rộng **`Stripe Billing + Smart Retries`** khi công ty có pháp nhân US/SG).
- **Nhánh Việt Nam (`VND` 24/7 ~0% phí):** Tích hợp **`PayOS` Dynamic VietQR** (khóa cứng số tiền + mã đơn duy nhất trong ảnh QR, cấm QR tĩnh `ENG-ERR-80`) kết hợp **`SePay`** đối soát tự động biến động số dư + nút **"Kiểm tra trạng thái thanh toán"** polling dự phòng giờ cao điểm/Tết.
- **Bảo Vệ Giao Dịch & Chargeback:** 100% webhook xác thực HMAC-SHA256 trên raw body + bảng chống trùng `payment_webhook_events (event_id PRIMARY KEY)` + chống đảo thứ tự timestamp (`ENG-ERR-78`); nút **`Xuất hồ sơ chống Chargeback (PDF/JSON)`** nối trực tiếp `payment_orders` với `audit_logs` IP/nhật ký sử dụng (`ENG-ERR-81`).

#### `F14.2` — Bảng Giám Sát Hạ Tầng Zero-Trust & Sao Lưu 3-2-1 (`Production Ops Panel` trong `M10`)
- Hiển thị trạng thái **Cloudflare Tunnel (`cloudflared`)** & Zero-Trust Access (xác nhận `0` port quản trị/DB mở công khai), trạng thái **Litestream SQLite WAL → Cloudflare R2** (hoặc Postgres 17 `pg_dump`/WAL-G) và **Bản sao lưu bất biến thứ 2 (`Backblaze B2 / S3 Object Lock`)** kèm nút **`Chạy Backup Ngay`** & nhật ký **Quarterly Restore Drill** (`ENG-ERR-84..85`).

---

## PHẦN B — 10 PHÂN HỆ CMS QUẢN TRỊ & THƯƠNG MẠI CHUẨN 1COMPANY V2.7.0 (`M01 → M10`)

> **Bắt buộc tuân thủ 100%** [`production-cms-standard`](file:///e:/1studio/.agents/skills/production-cms-standard/SKILL.md) và [`adversary-qa-gate`](file:///e:/1studio/.agents/skills/adversary-qa-gate/SKILL.md) (Gates `G03`, `G04`, `G11`, `G12`, `G13`, `G14`).
> **Giao diện `/cms`:** **Light-First tuyệt đối** (`#F8FAFC` canvas, `#FFFFFF` sidebar `248px` & cards, `#E2E8F0` borders, `#0F172A` ink, `tabular-nums`, `.nav-item` căn trái `justify-content: flex-start`, 0 `data-ico=`, 0 `transition: all`, công tắc trượt thật `.cms-switch[role="switch"]`).

| Mã | Tên Phân Hệ CMS | Chức Năng Chi Tiết & Ánh Xạ Vào Hệ Sinh Thái Phim AI (`1STUDIO`) | Cổng 1Company |
| :---: | :--- | :--- | :---: |
| **`M01`** | **Admin Auth, RBAC & Audit Log** | Đăng nhập/xuất JWT + Refresh Token; 4 vai trò (`SUPER_ADMIN`, `STUDIO_PRODUCER`, `EDITOR`, `MODERATOR`); toàn bộ thao tác thay đổi cấu hình, ví credit, ban user, xóa dự án, đổi trạng thái pháp lý tự động ghi bất biến vào `audit_logs` (có bộ lọc theo user/action/thời gian). | `G04`, `G06` |
| **`M02`** | **Dashboard & Deep Multi-Dimensional Analytics** | **8 KPI điều hành** (Tổng Dự án, Tổng Shot đã gen, Chi phí API thực, Tiết kiệm Local GPU, Doanh thu Credit/VIP, Tỷ lệ Pass Blind Jury, Active Users, Storage R2/Local); bộ lọc `7d / 30d / All`; biểu đồ đa chỉ số; đủ **5 chiều phân tích thật từ API**: `funnel` (Brief→G1→G2→G3→Export), `genreBreakdown` (Short/Series/Anime/TVC/Faceless), `platformBreakdown` (Web/Desktop/Companion/VIP), `retention` (Cohort D1/D7/D30), `audioAnalytics` (TTS/Music/HLS streaming hits); bảng Top Projects & **Export CSV + JSON** (0 `NaN`/`undefined`). | `G04`, `G11` |
| **`M03`** | **Project, Template & Film Catalog Full CRUD + SEO Slugs** | Quản lý danh mục Dự án công khai / Showcase Phim mẫu / Gói Template 124 Shot Cards & 137 Camera Templates: Thumbnail ảnh thật (0 SVG placeholder), Search, Multi-filter, Sort, Pagination tốc độ `< 8ms` (O(1) Map index cho 1.000+ bản ghi), Full Edit kèm **SEO `slug` nội tuyến** (tự phục vụ `/showcase/<slug>`, `/sitemap.xml`, `/robots.txt`, `JSON-LD`, `rel="canonical"` — **CẤM popup modal** khi mở chi tiết), công tắc trượt `.cms-switch` (Featured / Banner / Free / Public), Delete có xác nhận, Bulk Actions. | `G04`, `G13` |
| **`M04`** | **Spacious Inline Scene, Prompt & Audio Studio (`#chapterStudioCard`)** | Không gian soạn & biên tập Scene/Episode/Template **toàn chiều rộng workspace** (`min-height >= 380px`, textarea `>= 600×360px`, **CẤM drawer chật `520px`**): Split Preview kịch bản/prompt, Paywall sliding switch (dùng cho template/tập phim trả phí), giá Credit, ô **Direct Audio/Video URL (`#chAudioUrlInput`)**, nút **Upload & Transcode HLS `.m3u8`** (lưu bền vững `audioUrl` + `hlsUrl`), và trình **nghe thử trực tiếp (`#chAudioPreviewPlayer`)** đủ 6 nút transport. | `G04`, `G12`, `G14` |
| **`M05`** | **Full 3-Layer Taxonomy CRUD (`#taxonomySubTabs`)** | 3 sub-tab nối API CRUD thật 100%: (1) **Categories** (`/api/v1/admin/categories` — VD: Điện ảnh, Hoạt hình, Quảng cáo, MV), (2) **Film Formats / Story Types** (`/api/v1/admin/story-types` — VD: Phim 2 tiếng, Series, Shorts, SaaS Promo), (3) **Tags** (`/api/v1/admin/tags` — dùng `.tag-chip` `display: inline-flex` chống trượt chữ ra ngoài pill). | `G04`, `G13`, `G14` |
| **`M06`** | **Merchandising, Showcase & Template Storefront Layout** | Quản lý Hero Banners, Featured Film Showcases, Ranking Pinning, các dải Template nổi bật (Striped Pill Packs, ACES LUT Packs, HyperFrames Shot Card Packs) hiển thị trên trang chủ Studio/SaaS. | `G04` |
| **`M07`** | **Users, Workspaces, Credit Wallets & VIP CRM** | Tìm/lọc người dùng & workspace (`multiTenant`), xem lịch sử dự án & sổ cái `credit_ledger`, **Cộng/Trừ Credit thủ công kèm lý do bắt buộc** (ghi audit log + nguyên tử SQL), Cấp/Gia hạn/Thu hồi gói Studio Pro/Enterprise, Ban/Unban tài khoản. | `G04`, `G06` |
| **`M08`** | **Monetization, Dual Payments (VN/Global), Pricing & Chargeback Defense (`F14`)** | CRUD gói VIP & gói nạp Credit; bảng **Đơn giá Provider vs Giá bán Credit**; tích hợp **Paddle/LemonSqueezy MoR** (Quốc tế) + **PayOS/SePay Dynamic VietQR** (Việt Nam) với webhook idempotency (`payment_webhook_events`), đối soát tự động hằng ngày, Dunning Smart Retries & nút 1 chạm **Xuất hồ sơ chống Chargeback** (`ENG-ERR-78..81`). | `G04`, `G06` |
| **`M09`** | **Moderation, Legal License Guard & AppSec Center** | Kiểm duyệt bình luận/báo cáo cộng đồng (`OPEN → RESOLVED / DISMISSED`); **Trung tâm Giám sát Bản quyền & An ninh**: xem cảnh báo chặn 14 Luật pháp lý (`@1studio/legal-guard`), kết quả quét offline `ship-safe --no-ai` & `Prismor` MCP, xem nhật ký `consent_record` clone mặt/giọng nói. | `G04`, `G09` |
| **`M10`** | **Media Library, Cloudflare R2, HLS, Backup 3-2-1 & System Config (`F13` + `F14`)** | Gallery ảnh/video/audio/LoRA/HLS + **Zero-Orphan Purge**; **`r2StoragePanel`** (`AWS4-HMAC-SHA256` + Local R2 Mirror); kiểm tra HLS `.m3u8` (`206 Accept-Ranges`); bảng **Backup 3-2-1 (Litestream/Postgres → R2 + B2 Object Lock)** & **7-Role Watchdog Status**; API Keys mã hóa AES-256-GCM; khóa cứng AdMob Test Keys (`3940256099942544`) & Feature Flags bằng `.cms-switch` thật. | `G04`, `G08`, `G12`, `G14` |
