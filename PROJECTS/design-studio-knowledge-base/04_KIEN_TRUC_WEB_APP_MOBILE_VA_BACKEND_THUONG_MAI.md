# Cụm 4 — Kiến Trúc App Mobile Đa Nền Tảng & Backend SaaS Thương Mại (3 Repos)

> **3 Kho Đã Chưng Cất Trực Tiếp (100% Mở Sạch Thương Mại):**
> 1. `expo/expo` (`54.010★`, **MIT**, SDK `v55–v58`, 155 packages, React 19)
> 2. `ionic-team/capacitor` (`17.221★`, **MIT**, 0 third-party runtime dependencies trong core)
> 3. `supabase/supabase` (`115.866★`, **Apache-2.0**, Postgres 15/17, 7 dịch vụ cốt lõi, 18.462 files)

---

## 1. Ma Trận Chọn Kiến Trúc Mobile Cho `1STUDIO`: **Capacitor** vs **Expo** vs **Kotlin Compose**

| Tiêu chí thương mại | **`ionic-team/capacitor`** (Web-First Native Shell) | **`expo/expo`** (Universal React Native) | **Kotlin Jetpack Compose** *(Chuẩn Android nội bộ `1STUDIO`)* |
| :--- | :--- | :--- | :--- |
| **Cơ chế hiển thị** | OS WebView (`https://localhost` trên Android · `capacitor://localhost` trên iOS — **KHÔNG** chạy `file://`) | Widget hệ điều hành thật (React Native New Architecture: **Fabric + TurboModules + JSI**) | Native Android 100% (`Material 3`, `CameraX`, `Media3`, `Glance`) |
| **Tái sử dụng Web / HTML5 Game** | **95–100% tức thì** cho mọi Web Vite / React / Vue / Tailwind / `shadcn` / `Phaser 4` / `Three.js` | Phải viết lại UI theo RN (`View`/`Text`/NativeWind) hoặc nhúng cục bộ qua `@expo/dom-webview` (`'use dom'`) | Riêng biệt cho Android |
| **Mô hình thư mục `android/` & `ios/`** | **Sở hữu trực tiếp mã nguồn:** `android/` (Gradle) & `ios/` (SwiftPM `CapApp-SPM` / Pods) được commit và chỉnh tự do | **CNG (`npx expo prebuild`):** Sinh lại tự động `ios/` & `android/` từ `app.config.ts` + Config Plugins (nâng SDK cực nhàn!) | Sở hữu 100% dự án Android Studio |
| **Độ mượt 60/120fps & Native UX** | Tốt cho Dashboard/Companion/Game WebGL; danh sách rất dài hoặc cử chỉ phức tạp kém native thật | **Rất mượt (Native)** + hỗ trợ `expo-ui` (gọi thẳng component SwiftUI & Compose thật) | **Đỉnh cao Android** |
| **Build trên Windows + LDPlayer 14** | **Cực mượt 100% local** (`npx cap sync` + Gradle + `adb install`, không phụ thuộc cloud) | Android local chạy tốt (`expo run:android`); **iOS bắt buộc có macOS hoặc trả phí EAS Cloud Build** | **100% local Windows** (JDK 17 + Gradle + LDPlayer/AVD) |
| **Cập nhật OTA không qua Store** | Không có OTA miễn phí chính chủ (phải trả Appflow hoặc tự dựng Capgo) | **Có sẵn `expo-updates` + `@expo/fingerprint`** (ngăn đẩy nhầm JS vào binary sai phiên bản; có thể **tự host server OTA MIT miễn phí!**) | Qua Google Play In-App Updates |
| **Dùng khi nào tại `1STUDIO`?** | **#1 để đóng gói nhanh** Web Studio Companion (`F12`), PWA CMS, và toàn bộ **HTML5/Phaser/Canvas Games (`SOURCE/games/`)** thành APK bán trên Play Store! | **#1 cho Consumer Flagship App** cần ra mắt **đồng thời iOS + Android** có UX native mượt, đa nền tảng và cần đẩy bản vá OTA tức thì. | **#1 cho App Android chuyên sâu** (tái dựng/rebrand APK chuẩn `NextAI`, tích hợp sâu Play Billing, CameraX, Media3 Cast, AdMob). |

---

## 2. Chưng Cất Sâu `expo/expo` (`SDK v55–v58` · MIT)

- **4 Trụ Cột Kiến Trúc Thương Mại:**
  1. **Expo Router (`expo-router` + `expo-server`):** Định tuyến theo thư mục thống nhất 1 codebase cho iOS + Android + Web, hỗ trợ Native Tabs, Deep Links (`native-intent`) và Web API Routes.
  2. **Continuous Native Generation (CNG):** Không bao giờ sửa tay rối rắm trong `ios/` và `android/`; mọi quyền, AdMob ID, splash, plugin native khai báo sạch trong `app.config.ts` → chạy `npx expo prebuild`. Dùng **`@expo/fingerprint`** băm cấu hình native làm `runtimeVersion` chống crash khi bắn OTA Update.
  3. **Expo Modules API (Swift & Kotlin DSL qua JSI):** Viết module native đồng bộ không qua cầu JSON cũ, kết hợp `@expo/dom-webview` để chuyển đổi dần từ Web sang Native mà không phải đập đi viết lại từ đầu.
  4. **Development Builds (`expo-dev-client`):** Thay thế Expo Go ngay khi dự án cần SDK native thương mại (AdMob, Google Play Billing, In-App Purchase, SQLite, C++).
- **Kinh Tế Thương Mại (MIT Local vs EAS Cloud):**
  - **100% miễn phí vĩnh viễn (MIT):** Toàn bộ 155 packages SDK, local build (`expo run:android/ios`), tự build trên GitHub Actions/Fastlane (`eas build --local`), và **tự host OTA Update Server** (`standalone-service.mdx`).
  - **EAS Cloud (Tùy chọn tiết kiệm thời gian build iOS từ máy Windows):** Free `$0` (15 Android + 15 iOS builds/tháng, 1.000 Update MAUs) · Starter `$19/tháng` ($45 build credit, 3.000 MAUs) · Production `$199/tháng` ($225 build credit, 50.000 MAUs). *Lưu ý:* Sau khi hết credit, mỗi lần build lẻ tốn ~$1 (Android Medium) đến ~$4 (iOS Large) và credit thừa không cộng dồn sang tháng sau.

---

## 3. Chưng Cất Sâu `ionic-team/capacitor` (`MIT`)

- **Cơ Chế Hoạt Động Cốt Lõi (0 Dependency Rác):**
  - Chạy `npx cap init` → `npx cap add android` → `npx cap sync` mỗi khi build xong thư mục `dist/` của Vite/React/Vue/Phaser.
  - Phục vụ web qua local interceptor server nội bộ (`https://localhost` Android / `capacitor://localhost` iOS), tự chuyển tuyến SPA về `/index.html` và chặn qua `/_capacitor_http_interceptor_` để **`CapacitorHttp` & `CapacitorCookies` vượt rào CORS sạch sẽ bằng HTTP native**.
  - **Chi tiết kỹ thuật quan trọng cần nhớ khi code plugin:** Giao thức cầu nối chỉ truyền **JSON** (`Blob`/binary phải mã hóa hoặc truyền qua path file); mọi lệnh plugin chạy trên hàng đợi tuần tự đơn luồng (`DispatchQueue` iOS / `HandlerThread` Android) và tự hủy khi đổi trang; lõi Android của Capacitor viết bằng Java (plugin thứ 3 viết Kotlin/Java đều được).
- **Hệ Sinh Thái Plugin Thương Mại:**
  - Sẵn trong lõi: `CapacitorCookies`, `CapacitorHttp`, `SystemBars`, `WebView`.
  - Chính chủ MIT (`capacitor-plugins`): Camera, Filesystem, PushNotifications, LocalNotifications, Haptics, Preferences, Share, App, StatusBar, Keyboard.
  - Cộng đồng (`capacitor-community`): **AdMob** (bắt buộc khóa test key `3940256099942544` lúc dev theo Gate `G08`), SQLite, Stripe, Media.

---

## 4. Chưng Cất Sâu `supabase/supabase` (`Apache-2.0` · Postgres 15/17)

### 4.1. 7 Dịch Vụ Cốt Lõi Trong 1 Stack (Sẵn Sàng Cho SaaS Multi-Tenant `NextAI`)
1. **PostgreSQL 15 / 17:** CSDL quan hệ chuẩn công nghiệp tích hợp sẵn **`pgvector`** (cho RAG/Semantic Search!), `postgis`, `pg_cron` (lịch định kỳ SQL), `pg_net` (gọi webhook từ DB), `pg_graphql`, Trigger & Stored Procedure.
2. **GoTrue (`supabase/auth`):** JWT hoàn chỉnh (Email/Password, Google/Apple/GitHub OAuth, SAML SSO, MFA TOTP, Passkeys, Anonymous User chuyển đổi sang user thật, Auth Hooks, và hỗ trợ **OAuth 2.1 / MCP Auth Server**!).
3. **PostgREST:** Tự sinh API REST trực tiếp từ bảng/view/RPC của Postgres, tự ánh xạ JWT claims vào **Row Level Security (RLS)** không cần viết trăm file boilerplate CRUD.
4. **Realtime (Elixir):** WebSocket siêu nhẹ hỗ trợ 3 chế độ: CDC biến động DB (`postgres_changes`), Broadcast độ trễ thấp (chat/con trỏ đồng chỉnh sửa), và Presence (ai đang online).
5. **Storage:** API lưu trữ đối tượng tương thích S3, gắn thẳng với **Cloudflare R2** (`docker-compose.s3.yml`) hoặc **RustFS nội bộ** (`docker-compose.rustfs.yml`), bảo vệ từng file bằng chính RLS trên bảng `storage.objects`.
6. **Edge Functions (Deno):** Serverless TypeScript/WASM chạy webhook thanh toán, AI inference, background tasks.
7. **Studio + `postgres-meta` + Cổng API Mới (`Envoy`):** Trong `docker/` hiện đã có đầy đủ cấu hình nâng cấp **Postgres 17**, **Supavisor / PgBouncer**, **Kong** hoặc **Envoy Gateway** (`docker-compose.envoy.yml`), cùng Caddy/Nginx.
   - **Điểm sáng kỹ thuật đáng học cho `1STUDIO`:** Gói `@supabase/pg-meta` khóa an ninh SQL ở mức **kiểu TypeScript lúc biên dịch (`SafeSqlFragment` vs `UntrustedSqlFragment`)** — mọi câu SQL do LLM sinh ra hoặc đến từ URL đều bị gán `Untrusted`, trình biên dịch **cấm tiệt** tự chạy nếu chưa qua cú click xác nhận của con người!

### 4.2. Tự Host (`Apache-2.0`) vs Supabase Cloud — Bài Toán Chi Phí Thương Mại
| Tiêu chí | **Supabase Cloud** | **Self-Hosted Docker / VPS (`Apache-2.0`)** |
| :--- | :--- | :--- |
| **Chi phí phần mềm** | Free `$0` *(cảnh báo: **tự ngủ đông sau 7 ngày không truy cập!**, 500MB DB)* · Pro `$25/tháng` (8GB DB, 100GB Storage, 100k MAUs, backup 7 ngày, bật mặc định Spend Cap) · Team `$599/tháng` (SOC 2, SSO, RBAC). | **$0 tiền license vĩnh viễn** — chỉ trả tiền VPS/Server (`$15–$40/tháng` RAM ≥ 8GB) + **Cloudflare R2** (0 phí băng thông egress!). |
| **Khi nào chọn?** | MVP thương mại nhanh, cần PITR/HA tự động, không muốn tốn công trực Ops. | Hệ thống nội bộ `1STUDIO`, sản phẩm có lượng media/egress lớn (như Phim AI/Audio HLS), hoặc yêu cầu dữ liệu nằm 100% tại server riêng! *(Lưu ý: 1 stack Compose chỉ quản lý 1 project; cần tự thiết lập backup `pg_dump`/WAL-G & xoay vòng JWT key bằng `docker/utils/rotate-new-api-keys.sh`.)* |

### 4.3. 6 Luật Thép Bảo Mật RLS Khi Dùng Supabase Production
1. **Bật `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` cho 100% bảng trong schema `public`** ngay lúc tạo migration (quên bật RLS = lộ sạch toàn bộ dữ liệu cho bất kỳ ai có `anon` key!).
2. **Tuyệt đối không đưa `service_role` key ra Frontend / Mobile APK** (`service_role` bỏ qua 100% RLS).
3. **Bọc `(SELECT auth.uid())` trong policy RLS** thay vì gọi trần `auth.uid()` để Postgres cache theo dạng `initPlan` 1 lần/query thay vì gọi lại cho từng dòng (tăng tốc 10–100× trên bảng triệu dòng!) và luôn **đánh index cho các cột dùng trong điều kiện RLS** (`workspace_id`, `user_id`).
4. **Cẩn trọng với `VIEW` và hàm `SECURITY DEFINER`:** Trên Postgres 15+, mọi view truy vấn từ client phải khai báo `WITH (security_invoker = on)` để tôn trọng RLS của người gọi.
5. **Viết đủ cả `USING` (cho `SELECT/UPDATE/DELETE`) lẫn `WITH CHECK` (cho `INSERT/UPDATE`)** — thiếu `WITH CHECK` cho phép kẻ xấu sửa `user_id` của bản ghi sang tài khoản người khác!
6. **Không tin `raw_user_meta_data` trong RLS** (vì user tự sửa được qua API Auth!) — chỉ dùng `raw_app_meta_data` hoặc bảng phân quyền riêng do server/admin ghi.
