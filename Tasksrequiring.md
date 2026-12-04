# Tasksrequiring.md — Các Giá Trị Production Cần Chủ Tịch Bổ Sung Trước Release

> Theo **Development Workspace Standard V2.1.2 (Mục 4 — Agent 0)** và **`Task.txt` (Mục 4)**:
> Mọi giá trị bên dưới hiện đang dùng **giá trị DEMO / Google Official TEST Keys** để đảm bảo an toàn trong giai đoạn phát triển. Tuyệt đối không thay key thật nếu Chủ tịch chưa duyệt và điền vào hệ thống secret production (không commit secret vào Git!).

| Hạng mục | Giá trị Demo / Test hiện tại | Trạng thái | Ghi chú & Yêu cầu phê duyệt |
|---|---|---|---|
| **Package Name / Application ID** | `com.nextai.solution.<app_slug>` | `DEMO_READY` | Chủ tịch xác nhận package name chính thức trước khi build `.aab` phát hành Google Play. |
| **Google AdMob App ID** | `ca-app-pub-3940256099942544~3347511713` | `SAFE_TEST_KEY` | Chỉ thay bằng Live App ID sau khi hoàn tất test trên Samsung A50 & được duyệt Escalation. |
| **Google AdMob Banner ID** | `ca-app-pub-3940256099942544/6300978111` | `SAFE_TEST_KEY` | Khóa Test Key trong dev/staging (`ERR-20261124-003`). |
| **Google AdMob Interstitial ID** | `ca-app-pub-3940256099942544/1033173712` | `SAFE_TEST_KEY` | Khóa Test Key trong dev/staging. |
| **Google AdMob Rewarded ID** | `ca-app-pub-3940256099942544/5224354917` | `SAFE_TEST_KEY` | Khóa Test Key trong dev/staging. |
| **Google AdMob Native ID** | `ca-app-pub-3940256099942544/2247696110` | `SAFE_TEST_KEY` | Khóa Test Key trong dev/staging. |
| **Google AdSense Publisher / Slot ID** | `ADSENSE_TEST_MODE` | `SAFE_TEST_KEY` | Áp dụng cho `SOURCE/nextai_web_game_portal.html` và web product. |
| **Firebase (`google-services.json` / API Key)** | *(Chưa cấu hình — mock local)* | `WAITING_OWNER` | Điền khi sản phẩm cần Analytics/Push/Auth thật (nằm trong `.gitignore`). |
| **Android Release Keystore (`.jks`)** | *(Debug keystore mặc định)* | `WAITING_OWNER` | Không commit vào repo; quản lý qua secret vault/CI khi ký bản release. |
| **Cổng thanh toán / Subscription Pricing** | `DEMO_SANDBOX` | `WAITING_OWNER` | Chủ tịch quyết định giá gói, chu kỳ billing và nhà cung cấp (Google Play Billing / Stripe / VNPay). |
| **Authorization Reference (Reconstruction)** | *(Chờ hồ sơ từng App/Game)* | `REQUIRED_PER_APP` | Bắt buộc có `authorization_reference` hợp lệ trước khi chạy Phase 00–20 cho mỗi app/game tái dựng. |
