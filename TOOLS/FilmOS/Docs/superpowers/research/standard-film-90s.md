# THIẾT KẾ PHIM CHUẨN 90S (12 SHOT) — ĐO KINH TẾ & QUOTA PHASE −1
**Tài liệu nghiên cứu:** `Docs/superpowers/research/standard-film-90s.md`  
**Agent phụ trách:** `agent-13` (DIRECTOR / SHOT-PLANNER)  
**Mục tiêu quyết định:** `D-T1` (Đo kinh tế trên transport thật) & `D-M2` (Khảo sát khả dụng vi-VN)  
**Trạng thái:** DRAFT — DỪNG TẠI CỔNG TIỀN BẠC (MONEY GATE) CHỜ DUYỆT  

---

## 1. MỤC TIÊU & PHƯƠNG PHÁP ĐO (PHASE −1)

Bản thiết kế này phục vụ việc chạy thử nghiệm đo lường trên pipeline thật (Google Flow / Extension / Veo 3.1) nhằm trả lời 4 câu hỏi định lượng cốt lõi trước khi triển khai Phase 0:
1. **Quota & Chi phí:** 1 phim chuẩn 90s tốn bao nhiêu credit, bao nhiêu account, và chi phí tính ra tiền thật là bao nhiêu?
2. **Thời gian hoàn thành:** Thời gian sinh video, độ trễ hàng đợi, và tổng thời gian end-to-end cho 12 shot?
3. **Tỷ lệ lỗi (Fail-rate & Retake):** Tỷ lệ đạt (PASS) ở Take 1 là bao nhiêu %, cần bao nhiêu lần retake để có bản dựng hoàn chỉnh?
4. **Độ trôi tính liên tục (Continuity Drift):** Độ ổn định khuôn mặt, trang phục, màu sắc ánh sáng khi đi qua 12 shot đa dạng?

---

## 2. PHONG CÁCH ĐẠO DIỄN: LENS VILLENEUVE (`villeneuve`)

Toàn bộ 12 shot được thiết kế thống nhất theo lăng kính điện ảnh của đạo diễn **Denis Villeneuve**:
- **Bố cục (Framing):** Khung hình kỷ luật cao, bố cục hình học chặt chẽ (central framing hoặc quy tắc 1/3 cân xứng), tận dụng không gian âm (negative space) để tạo cảm giác cô đơn và hùng vĩ.
- **Chuyển động máy (Camera Motion):** Tĩnh tại (static) hoặc chuyển động cực kỳ chậm rãi, có chủ đích (slow deliberate push-in, subtle smooth panning, low-altitude tracking). Không lia máy giật cục hay rung lắc vô cớ.
- **Ánh sáng (Lighting & Atmosphere):** Ánh sáng tự nhiên có tính khối và thể tích (volumetric lighting), độ tương phản mềm có chiều sâu, kết hợp tương phản màu sắc rõ rệt (ánh nến/đèn lồng hổ phách ấm áp đối lập với ánh trăng xanh lạnh và sương mù mờ ảo).
- **Nhịp điệu (Cadence & Pacing):** Tiết tấu điềm tĩnh, tạo khoảng lặng cảm xúc và căng thẳng tinh tế (atmospheric tension) trước khi bộc lộ nút thắt.

---

## 3. CONTINUITY SHEET & IDENTITY ANCHORS (KHÓA DANH TÍNH)

Để đảm bảo continuity xuyên suốt 12 cảnh, các cụm mô tả dưới đây được **KHÓA NGUYÊN VĂN** và sẽ được tái sử dụng trong mọi prompt:

### 3.1 Nhân vật Nữ Chính (`CHAR_NU_CHINH_01`)
> **Anchor Text:** `A Vietnamese woman in her late 20s, elegant oval face, natural dark brown eyes, shoulder-length black hair tied in a loose low bun, wearing a crimson silk traditional áo dài with subtle gold embroidered collar, calm yet determined expression.`

### 3.2 Nhân vật Nam Chính (`CHAR_NAM_CHINH_01`)
> **Anchor Text:** `A Vietnamese man in his early 30s, sharp defined jawline, focused dark eyes, short styled black hair with clean side part, wearing a matte black tailored high-collar coat over charcoal shirt, steady and solemn demeanor.`

### 3.3 Bối cảnh 1: Ngoại cảnh Sân cổ & Hành lang (`LOC_ANCIENT_COURTYARD_01`)
> **Anchor Text:** `An ancient stone courtyard surrounded by weathered brick pavilions and wooden pillars, wet mossy flagstones, misty evening atmosphere, subtle warm amber lanterns glowing in background.`

### 3.4 Bối cảnh 2: Nội cảnh Phòng thư họa (`LOC_STUDY_ROOM_01`)
> **Anchor Text:** `A dimly lit minimalist wooden study room, tall dark teak bookshelves, antique paper scroll desk, soft warm candlelight casting gentle volumetric shadows, rain visible outside lattice wooden window.`

### 3.5 Đạo cụ trung tâm (`PROP_JADE_PENDANT_01`)
> **Anchor Text:** `An antique hand-carved imperial green jade pendant with intricate dragon filigree and a delicate gold silk tassel.`

---

## 4. SHOT LIST 12 CẢNH (CHI TIẾT 90S)

| Shot ID | Hierarchy ID | Cỡ cảnh & Góc máy | Chuyển động máy | Bối cảnh & Ánh sáng | Nhân vật & Hành động (Blocking) | Reference Roles | Chiều đo thử nghiệm |
|---|---|---|---|---|---|---|---|
| **SH001** | `EP001_SQ001_SC001_BT001_SH001` | Extreme Wide (Đại cảnh) / High Angle | Slow Crane Down & Forward (Hạ máy chậm) | `LOC_ANCIENT_COURTYARD_01` · Đêm hoàng hôn, sương mù, đèn lồng hổ phách | Không có nhân vật · Sương mù lướt qua mái ngói rêu phong, lá vàng rơi | `location`, `style` | Khả năng render đại cảnh kiến trúc + sương khói |
| **SH002** | `EP001_SQ001_SC001_BT001_SH002` | Wide Shot (Toàn cảnh) / Eye Level | Slow Lateral Tracking Pan (Lia ngang chậm) | `LOC_ANCIENT_COURTYARD_01` · Mưa phùn nhẹ, ánh sáng tương phản hổ phách - lam | `CHAR_NU_CHINH_01` bước đi chậm rãi dọc hành lang gỗ, tà áo lụa đỏ chuyển động nhẹ | `character_identity`, `costume`, `location` | Giữ dáng toàn thân + trang phục chuyển động tự nhiên |
| **SH003** | `EP001_SQ001_SC001_BT001_SH003` | Medium Shot (Trung cảnh) / Slightly Low Angle | Slow Push-In (Đẩy tới chậm) | `LOC_ANCIENT_COURTYARD_01` · Cột gỗ cổ kính, đèn lồng rọi sáng một bên mặt | `CHAR_NU_CHINH_01` dừng bước, quay nhẹ người về phía nguồn sáng, tay khẽ giữ hộp gỗ | `character_identity`, `costume`, `continuity_previous_frame` | Giữ khuôn mặt góc nghiêng 3/4 + ánh sáng khối |
| **SH004** | `EP001_SQ001_SC001_BT001_SH004` | Close Up (Cận cảnh) / Eye Level | Static (Tĩnh hoàn toàn) | `LOC_ANCIENT_COURTYARD_01` · Hậu cảnh bokeh đèn lồng lung linh mờ ảo | `CHAR_NU_CHINH_01` ngước mắt nhìn lên, ánh mắt phản chiếu đốm sáng, cảm xúc xúc động | `character_identity`, `continuity_previous_frame` | Biểu cảm vi mô khuôn mặt (micro-expression) |
| **SH005** | `EP001_SQ001_SC001_BT001_SH005` | Macro Insert (Cận chi tiết đạo cụ) / Top-Down 45° | Slow Tilt Down (Nghiêng nhẹ xuống) | `LOC_ANCIENT_COURTYARD_01` · Bàn gỗ thô mộc dưới mái hiên | Bàn tay `CHAR_NU_CHINH_01` mở nắp hộp gỗ sơn mài, để lộ `PROP_JADE_PENDANT_01` xanh ngọc | `prop`, `costume` | Chi tiết ngón tay (Hand anatomy) + vân ngọc |
| **SH006** | `EP001_SQ001_SC002_BT001_SH006` | Wide Shot (Toàn cảnh nội) / Eye Level | Slow Drift Inward (Trôi chậm vào trong) | `LOC_STUDY_ROOM_01` · Ánh nến ấm áp, mưa rả rích ngoài cửa sổ | `CHAR_NAM_CHINH_01` đứng trầm ngâm cạnh khung cửa sổ mở, nhìn ra màn đêm | `character_identity`, `costume`, `location` | Chuyển đổi không gian nội thất + ánh sáng nến |
| **SH007** | `EP001_SQ001_SC002_BT001_SH007` | Medium Close Up (Trung cận) / Profile Angle | Slow Push-In (Tiến chậm) | `LOC_STUDY_ROOM_01` · Ánh sáng viền (rim light) từ nến rọi sống mũi | `CHAR_NAM_CHINH_01` từ từ quay đầu nhìn về phía cửa phòng, ánh mắt sắc bén | `character_identity`, `costume`, `continuity_previous_frame` | Góc nghiêng nam chính + tương phản ánh sáng gắt |
| **SH008** | `EP001_SQ001_SC002_BT001_SH008` | Two-Shot Medium (Trung cảnh 2 người) / Over-The-Shoulder | Static với độ sâu trường ảnh sâu | `LOC_STUDY_ROOM_01` · Cửa phòng mở, bóng nữ chính ngược sáng | `CHAR_NU_CHINH_01` xuất hiện tại ngưỡng cửa cầm ngọc bội, `CHAR_NAM_CHINH_01` xoay người đối diện | `character_identity` (cả 2), `location`, `prop` | Khả năng giữ 2 nhân vật cùng khung hình (Dual-character) |
| **SH009** | `EP001_SQ001_SC002_BT001_SH009` | Close Up (Cận cảnh phản ứng) / Eye Level | Slow Push-In (Đẩy tới nhanh hơn nhẹ) | `LOC_STUDY_ROOM_01` · Hậu cảnh kệ sách mờ | `CHAR_NAM_CHINH_01` nhìn thấy miếng ngọc bội, đồng tử co lại, nét mặt sững sờ nhận ra | `character_identity`, `continuity_previous_frame` | Biểu cảm bất ngờ tinh tế của nhân vật nam |
| **SH010** | `EP001_SQ001_SC002_BT001_SH010` | Insert Medium Close Up (Cận bàn tay tương tác) | Static | `LOC_STUDY_ROOM_01` · Ánh nến vàng ấm rọi trực tiếp | `CHAR_NAM_CHINH_01` đưa tay chạm vào dải tua vàng của `PROP_JADE_PENDANT_01` trên tay nữ chính | `prop`, `costume`, `character_identity` | Tương tác chạm tay 2 nhân vật (Physical contact) |
| **SH011** | `EP001_SQ001_SC002_BT001_SH011` | Two-Shot Close Up (Cận cảnh 2 người) / Eye Level | Slow Arc Orbit (Quay vòng cung 15 độ) | `LOC_STUDY_ROOM_01` · Ánh nến bập bùng tạo bóng đổ chuyển động | Cả hai nhìn sâu vào mắt nhau, khoảng cách gần, biểu cảm thấu hiểu và xúc động | `character_identity` (cả 2), `continuity_previous_frame` | Xoay camera quanh 2 khuôn mặt mà không méo dạng |
| **SH012** | `EP001_SQ001_SC002_BT001_SH012` | Extreme Wide Ending (Đại cảnh kết) / Pull-Back | Continuous Slow Pull-Back (Lùi dần ra xa) | Từ `LOC_STUDY_ROOM_01` lùi qua khung cửa sổ ra `LOC_ANCIENT_COURTYARD_01` | Căn phòng ấm áp thu nhỏ dần trong khung cửa sổ giữa trời đêm mưa phùn tĩnh mịch | `location`, `style` | Chuyển dịch không gian từ nội sang ngoại (Window pull-out) |

---

## 5. MONEY GATE: BẢNG DỰ TOÁN KINH TẾ (DRAFT)

> [!IMPORTANT]
> **QUY TẮC CỔNG TIỀN BẠC (MONEY GATE — CHUẨN §37):**  
> Mọi lệnh sinh video tiêu tốn quota/credit đều phải qua phê duyệt. Bản dự toán này **CHỈ LÀ ĐỀ XUẤT**, agent **TUYỆT ĐỐI KHÔNG TỰ BẤM CHẠY** cho đến khi chủ dự án xác nhận qua `agent-00`.

### 5.1 Dự toán Quota & Chi phí

| Hạng mục | Tham số cấu hình | Định mức / Shot | Tổng cộng 12 Shots | Ghi chú |
|---|---|---|---|---|
| **Model Transport** | Google Veo 3.1 Lite (Flow) | 10 credits / shot | **120 credits** (Take 1) | Chế độ chuẩn x1 |
| **Độ phân giải** | 1080p Cinematic (16:9) | — | — | Output gốc |
| **Thời lượng sinh** | ~7 - 8 giây / shot | — | **~90 giây master** | Ghép timeline |
| **Dự phòng Retake (25%)** | 3 shots retake | 10 credits / shot | **+30 credits** | Retake chọn lọc |
| **TỔNG DỰ TOÁN TỐI ĐA** | — | — | **150 credits** | Ngân sách trần Take 1 + Retake |

### 5.2 Điều kiện dừng & Cảnh báo an toàn
- **Không tự động retry:** Nếu 1 shot bị lỗi server/timeout, ghi nhận FAILED vào bảng đo, KHÔNG tự động bấm lại quá 1 lần.
- **Dừng đo khẩn cấp:** Nếu xuất hiện lỗi liên tiếp 3 shots do Google Flow rate-limit hoặc chặn account, lập tức dừng pipeline và báo cáo `agent-00`.

---

## 6. BẢNG ĐO LƯỜNG THỰC NGHIỆM TRỐNG (MEASUREMENT SHEET)

*(Bảng này sẽ được điền tự động bởi Corpus Logger và bổ sung chỉ số thủ công trong phiên đo thực tế)*

| Shot ID | Take | Model / Transport | Seed | Render Time (s) | Credit Flow | QC Auto Score | Human Verdict | Failure Class (nếu hỏng) | Ghi chú Thị giác & Continuity |
|---|---|---|---|---|---|---|---|---|---|
| `SH001` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH002` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH003` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH004` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH005` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH006` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH007` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH008` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH009` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH010` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH011` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |
| `SH012` | TK01 | Veo 3.1 Lite | | | | | [ ] PASS [ ] FAIL | | |

---

## 7. BƯỚC TIẾP THEO THEO QUY TRÌNH TỰ ĐỘNG
1. `agent-13` bàn giao Shot List sang `.ai/inbox/agent-14.md` để kỹ sư prompt hoàn thiện 12 prompt chi tiết.
2. `agent-14` hoàn thiện khảo sát khả dụng vi-VN (`vi-vn-survey.md`).
3. `agent-13` tổng hợp và báo cáo `agent-00` trình Chủ dự án duyệt ngân sách 120-150 credits tại **MONEY GATE**.
