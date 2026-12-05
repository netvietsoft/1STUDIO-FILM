# Phát Triển Phần Mềm, Kiến Trúc Codebase & DevOps Chuẩn Studio (7 Repos Cốt Lõi)

> **Các Kho Đã Chưng Cất Trực Tiếp:** `tailwindlabs/tailwindcss v4.3.5` (MIT) · `fastapi/fastapi` 2026 (MIT, kèm official `SKILL.md`) · `mobile-next/mobile-mcp v1.0.21` (Apache-2.0) · `fastlane/fastlane v2.242.0` (MIT) · `nektos/act v0.2.99` (MIT) · `Aider-AI/aider` (Apache-2.0) · `OpenHands/OpenHands v1.49.0` (MIT).

---

## 1. Frontend CSS Chuẩn Thương Mại — `tailwindlabs/tailwindcss` (`v4.3.5` · MIT)

- **Kiến trúc Oxide (Rust + TypeScript):** Bộ quét mã nguồn Rust (`@tailwindcss/oxide-*`) tự tôn trọng `.gitignore`, bỏ hoàn toàn cấu hình `content: [...]` thủ công và tăng tốc build cực mạnh.
- **Chuẩn cấu hình CSS-First cho mọi dự án `1STUDIO`:**
  - Dùng `@tailwindcss/vite` (cho Vite/React/Vue) hoặc `@tailwindcss/postcss`, khai báo `@import "tailwindcss";` + `@theme { --color-brand: ...; --radius-card: ...; }` ánh xạ trực tiếp 3 tầng Design Tokens (`primitive → semantic → component`) từ `DESIGN.md`.
  - Dùng `tw-animate-css` thay cho `tailwindcss-animate` cũ.
- **2 Bẫy Cần Nhớ Trên Windows & Mobile WebView:**
  1. **WebView Android cũ (API < 30 / LDPlayer bản cũ):** Tailwind v4 dùng CSS hiện đại (`@layer`, `@property`, `color-mix()`, `oklch()`). Khi đóng gói Capacitor/WebView cho thiết bị Android cũ, bắt buộc test thực tế trên LDPlayer 14 / Android WebView mới nhất.
  2. **Binary Rust theo OS:** Không copy chéo thư mục `node_modules` giữa Windows (`@tailwindcss/oxide-win32-x64-msvc`) và Linux/Docker/WSL — luôn cài mới theo đúng môi trường chạy.

---

## 2. Python AI & Media Backend Chuẩn 2026 — `fastapi/fastapi` (`MIT` · Python `>= 3.11`)

- **5 Tính Năng Mới Chuẩn 2026 Xác Minh Từ `pyproject.toml` & `fastapi/.agents/skills/fastapi/SKILL.md`:**
  1. **Native Server-Sent Events (`fastapi/sse.py`):** Hỗ trợ sẵn `EventSourceResponse` + `ServerSentEvent` với `async def` generator (`yield`) — lý tưởng cho stream tiến độ Agent, tiến độ render video AI & LoRA!
  2. **Native OpenTelemetry (`fastapi/telemetry/`):** `opentelemetry-api>=1.44.0` tích hợp thẳng trong lõi (`FASTAPI_OTEL_AUTO_CONFIGURE=true`) cho tracing sản xuất.
  3. **Phục Vụ SPA Frontend Chính Chủ (`app.frontend()`):** `app.frontend("/", directory="dist")` tự ưu tiên API trước rồi fallback SPA routing sạch sẽ (thay thế hoàn toàn các mẹo `StaticFiles` dễ vỡ).
  4. **Chống DoS Upload Tích Hợp (`max_body_size` & `form_limits`):** Giới hạn dựa trên số byte thực nhận (không bị lừa bởi header `Content-Length` giả) ở mức app/router/route — **BẮT BUỘC cấu hình cho mọi API upload ảnh/video/audio vì mặc định là `None` (vô hạn)!**
  5. **Chuẩn Typing & Tốc Độ Mới:** Dùng `Annotated[..., Depends(..., max_concurrency=...)]`, Pydantic v2 Rust serialization qua return type annotation (**`ORJSONResponse`/`UJSONResponse` đã deprecated!**), cấm dùng mặc định `...` ellipsis và `RootModel`.
- **Luật Chống Treo Event Loop:** Tuyệt đối không gọi I/O đồng bộ (DB driver sync, `requests`, `subprocess.run`) bên trong `async def` — với code đồng bộ, khai báo `def` thường để FastAPI tự chạy trên threadpool! Dùng `fastapi[standard-no-fastapi-cloud-cli]` nếu không dùng FastAPI Cloud CLI.
- **Tài sản sẵn dùng:** Em sẽ cài luôn official `fastapi/SKILL.md` (358 dòng chuẩn 2026) thành Global User Skill cho mọi Agent trên máy!

---

## 3. Tự Động Hóa & Kiểm Thử Mobile Thực Chiến — `mobile-next/mobile-mcp` (`v1.0.21` · Apache-2.0)

- **30+ Công Cụ MCP Chuyên Nghiệp Cho Trạm 5 (Mobile QA):**
  - Ưu tiên **Accessibility Tree** (`mobile_list_elements_on_screen` trả về `ref` gọn nhẹ) trước rồi mới fallback chụp ảnh/tọa độ cho game Canvas/WebGL.
  - Hỗ trợ cài/gỡ/mở/dọn dữ liệu app, `mobile_batch_commands`, quay video MP4, thu **`logcat`** và **báo cáo crash (`mobile_list_crashes`, `mobile_get_crash`)**, GPS, clipboard, xoay/gập màn hình.
  - Đã hỗ trợ agent **`mobilecli` trên giả lập Android `x86_64`** (từ v1.0.16) — chạy mượt trên **LDPlayer 14**, Android AVD và Samsung A50 qua USB trên Windows!
- **4 Quy Tắc Bắt Buộc Khi Cài Trên Máy `1STUDIO`:**
  1. **TẮT NGAY Telemetry Mặc Định (PostHog + Scarf):** Bắt buộc truyền biến môi trường **`DO_NOT_TRACK=1`** và **`MOBILEMCP_DISABLE_TELEMETRY=1`** trong `mcp_config.json` (vừa chặn gửi dữ liệu ra ngoài vừa ẩn tool quảng cáo `get_more_tools`!).
  2. **Tránh Xung Đột ADB Trên LDPlayer 14:** Luôn bật ADB Debugging trong LDPlayer, dùng duy nhất 1 bản `adb.exe` (`E:\AndroidSDK\platform-tools\adb.exe`) tránh bản `adb.exe` đi kèm LDPlayer đánh nhau làm reset ADB server.
  3. **Test Dấu Tiếng Việt:** Chế độ legacy `adb shell input text` từ chối ký tự có dấu — dùng chế độ mặc định `mobilecli` agent và test nhập tiếng Việt thật.
  4. **Chặn Upsell Cloud:** Nếu không thấy thiết bị local, tool sẽ gợi ý gọi Mobile Next Cloud trả phí — khóa luật cho Trạm 5 chỉ chạy thiết bị/giả lập local.

---

## 4. Tự Động Hóa CI/CD Local & Phát Hành Store — `nektos/act` (`v0.2.99`) & `fastlane` (`v2.242.0`)

### 4.1. `nektos/act` (`MIT` · Go) — Chạy Thử GitHub Actions Ngay Trên Máy Trước Khi Push
- Đọc thẳng `.github/workflows/*.yml`, phân tích qua `actionlint`, chạy song song các job cục bộ trong Docker (yêu cầu Docker Desktop trên Windows).
- **Lợi ích cho `1STUDIO`:** Kiểm tra ngay `lint`, `tsc --strict`, `vitest`, `ship-safe ci`, `Playwright`, `Gradle build` cục bộ trong vài chục giây thay vì chờ đợi và đốt phút CI cloud.
- **Lưu ý bẫy:** Ảnh mặc định `medium` thiếu một số tool so với GitHub `full` (18GB); không mô phỏng được OIDC `id-token` hay máy ảo macOS bên trong Docker Linux; luôn đưa file `.secrets` vào `.gitignore`!

### 4.2. `fastlane/fastlane` (`MIT` · Ruby) — Tự Động Phát Hành Google Play & App Store
- Gồm 14 công cụ chuyên biệt:
  - **Android (`supply` + `screengrab`):** Tự đẩy `.aab`, quản lý staged rollout (5% → 20% → 100%), cập nhật mô tả/ảnh chụp đa ngôn ngữ lên Google Play Console qua Service Account JSON (**lưu ý:** bản đầu tiên của app vẫn phải upload tay 1 lần trên Play Console thì API mới mở!).
  - **iOS (`match` + `gym` + `pilot` + `deliver` + `snapshot`):** Đồng bộ chứng chỉ mã hóa qua Git/S3, build IPA, đẩy TestFlight & App Store (**bắt buộc chạy trên macOS / macOS GitHub Runner** và dùng **App Store Connect API Key `.p8`**, cấm dùng mật khẩu vì hết hạn 2FA!).
- *Mẹo cho Windows `1STUDIO`:* Vì chuỗi gem Ruby (`ox`/`mini_magick`) dễ lỗi trên Windows gốc, hãy chạy `fastlane supply` qua **GitHub Actions Ubuntu Runner** hoặc **WSL**!

---

## 5. Kỹ Nghệ Codebase Cỡ Lớn Từ `Aider` (`Apache-2.0`) & `OpenHands` (`MIT`)

1. **Bản Đồ Codebase Bằng Đồ Thị (`Tree-sitter + PageRank RepoMap` từ `Aider`):** Thay vì nhồi 50 file vào context gây loãng và đắt, dùng Tree-sitter bóc symbol + chạy PageRank ưu tiên các file liên quan trực tiếp (cache đĩa `.aider.tags.cache.v4`) để LLM luôn nhìn thấy toàn bộ chữ ký hàm toàn dự án chỉ trong vài nghìn token!
2. **Mô Hình Tách 3 Model (`Architect + Editor + Weak` từ `Aider`):**
   - **Architect (Model suy luận mạnh nhất — VD: `claude-opus-5-5` / `gemini-4-neon` xhigh / `gpt-6.2-astra`):** Nghĩ kiến trúc và đưa ra giải pháp tự do không bị bó định dạng diff.
   - **Editor (Model code nhanh chuẩn — VD: `claude-sonnet-5-5` / `gpt-6.2-sol`):** Nhận giải pháp trong phiên sạch không lịch sử thừa và áp dụng bản vá chính xác vào từng file.
   - **Weak (Model rẻ nhanh — VD: `gemini-4-carbon` / `gpt-6-luna`):** Lo tóm tắt lịch sử đệ quy, viết commit message và phân loại tác vụ!
3. **Giao Thức Khôi Phục Mất Mạng & Sự Kiện (`SeqCursor` & `ACP` từ `OpenHands v1.49.0`):**
   - Ghi lịch sử sự kiện bền vững ra đĩa tách khỏi sandbox chạy tạm; khi kết nối lại dùng `SeqCursor` chịu lỗ hổng thứ tự (ngăn 1 gói lỗi làm kẹt cả luồng replay).
   - Dùng **Agent-Client Protocol (ACP)** để điều phối thống nhất nhiều CLI Agent (`Antigravity`, `Codex`, `Claude`, `Gemini`) trên cùng 1 bảng điều khiển và áp quy tắc **7-day dependency release-age cooldown** chống tấn công chuỗi cung ứng npm/PyPI!
