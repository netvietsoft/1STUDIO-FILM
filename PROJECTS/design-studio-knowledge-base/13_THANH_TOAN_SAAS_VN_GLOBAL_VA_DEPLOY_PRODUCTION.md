# Thanh Toán Thương Mại (Việt Nam & Quốc Tế), Triển Khai Production & Sao Lưu 3-2-1 Cho `1 Person Company`

> **Mục tiêu:** Mảnh ghép cuối cùng biến mọi phần mềm, Web SaaS, Mobile App và Game của **`1STUDIO` / `NextAI`** thành cỗ máy **thu tiền tự động 24/7 — chi phí hạ tầng siêu gọn ($15–$50/tháng vận hành 10+ sản phẩm) — 0 mở port ra internet — 0 mất dữ liệu khi sập VPS**.

---

## PHẦN 1 — KIẾN TRÚC THU TIỀN THƯƠNG MẠI (QUỐC TẾ & VIỆT NAM)

### 1.1. Chọn Đúng Cổng Thanh Toán Theo Thị Trường (Tránh Bẫy Thuế & Pháp Lý)

| Thị trường / Mô hình | Cổng chuẩn `1STUDIO` | Bản chất pháp lý | Khi nào chọn & Lưu ý vận hành |
| :--- | :--- | :--- | :--- |
| **Quốc tế — 1 Person SaaS (Mặc định ưu tiên!)** | **`Paddle`** hoặc **`Lemon Squeezy`** *(hoặc **`Polar.sh`** cho dev tools)* | **Merchant of Record (MoR)** — Cổng đứng tên bán hộ | **Cứu tinh cho 1 Person Company:** Cổng tự lo 100% thuế VAT/Sales Tax/GST tại Mỹ, EU, Anh, Úc và đứng ra xử lý tranh chấp thẻ/chargeback. Phí cao hơn Stripe ~2% nhưng tiết kiệm hàng chục nghìn đô kế toán thuế quốc tế! |
| **Quốc tế — Công ty đã có pháp nhân US/SG & doanh thu lớn** | **`Stripe Billing` + `Stripe Tax` + `Smart Retries`** | **Payment Processor** — Bạn tự chịu trách nhiệm thuế | Chi phí giao dịch thấp hơn, tùy biến proration/usage-based billing sâu nhất; bắt buộc cấu hình **Smart Retries & Dunning** (giữ lại 20–40% MRR rơi rụng do thẻ hết hạn!). |
| **Việt Nam — Thu tiền VND chuyển khoản tự động 24/7** | **`PayOS`** (Dynamic VietQR chính chủ) + **`SePay`** (Webhook biến động số dư ngân hàng) | Chuyển khoản nội địa NAPAS 24/7 (~0% phí!) | **BẮT BUỘC dùng Dynamic VietQR** khóa cứng *Số tiền + Mã đơn duy nhất* trong QR (cấm dùng QR tĩnh để khách gõ tay gây sai nội dung!). Kèm nút **"Đang chờ xác nhận / Kiểm tra lại"** polling dự phòng vì ngân hàng VN hay trễ webhook giờ cao điểm / Tết / nửa đêm. |
| **Mobile App (Android / iOS)** | **Google Play Billing Library (PBL mới nhất)** & **Apple StoreKit 2** *(hoặc bọc qua `RevenueCat`)* | In-App Purchase bắt buộc trên Store | Hàng số dùng trong app (VIP/Coin/Credits) bắt buộc qua IAP Store; giữ nguyên luật Gate `G08` dùng sandbox test keys lúc dev. |

### 1.2. Kiến Trúc Sổ Cái & Webhook Thanh Toán Bất Khả Xâm Phạm (5 Luật Sắt)
1. **Verify chữ ký + Deduplication ở mức CSDL (`UNIQUE event_id`):** Mọi webhook từ Stripe (`evt_...`), Paddle, PayOS (`orderCode`), SePay (`transaction.id`) đều phải xác thực HMAC-SHA256 trên **raw body**, chèn `event_id` vào bảng `payment_webhook_events (event_id PRIMARY KEY)` trước khi cộng tiền/cấp VIP trong cùng 1 transaction SQL nguyên tử — nhận lặp 10 lần vẫn chỉ cộng đúng **1 lần**!
2. **Không bao giờ tin thứ tự đến của Webhook (`Out-of-Order Resilience`):** `invoice.payment_succeeded` có thể đến trước `customer.subscription.created`! Máy trạng thái phải so sánh `event_timestamp` / `version` để sự kiện cũ không bao giờ ghi đè trạng thái mới.
3. **Không tự viết toán học Proration thủ công:** Mọi nâng cấp/hạ gói giữa chu kỳ, đổi số ghế, cộng dồn ngày đều ủy quyền cho Subscription Engine của Paddle/Stripe; backend chỉ đồng bộ trạng thái thật từ webhook & API đối soát.
4. **Đối soát sổ cái hằng ngày (`Daily Reconciliation Cron`):** Chạy job đối chiếu tổng tiền nhận từ PayOS/SePay/Paddle/Stripe với tổng `TOPUP` trong `credit_ledger` mỗi đêm — lệch `!= 0` lập tức bắn cảnh báo!
5. **Bằng chứng chống Chargeback tự động (`Friendly Fraud Defense`):** Mọi giao dịch đều nối với `audit_logs` (IP đăng nhập, thời gian sử dụng, số shot/lệnh đã dùng) để xuất bộ hồ sơ bằng chứng PDF/JSON trong 1 click khi gặp khách gian lận đòi hoàn thẻ (thời hạn kháng nghị chỉ 7–14 ngày!).

---

## PHẦN 2 — KIẾN TRÚC DEPLOY PRODUCTION GIÁ RẺ & ZERO-TRUST CHO `1 PERSON COMPANY`

```text
[ Khách hàng Web / Mobile / API ]
          │ HTTPS (Edge TLS + WAF + DDoS Protection)
          ▼
[ Cloudflare Edge & Zero Trust Access Policy ]
          │ Outbound-only Encrypted Tunnel (0 port mở ra internet!)
          ▼
[ cloudflared Daemon trên VPS ($15–$40/tháng — Hetzner / DigitalOcean / VN VPS) ]
          ├─► [ Coolify / Dokploy Panel ]  (Khóa cứng 127.0.0.1 — chỉ vào qua Zero Trust SSO/OTP!)
          ├─► [ Web / API / CMS Containers ] (Docker bridge nội bộ, resource limits, non-root user)
          │         ├─► [ Option A: PostgreSQL 17 (chỉ mở mạng Docker nội bộ, 0 expose 5432) ]
          │         └─► [ Option B: SQLite WAL + Litestream Sidecar ] ──(WAL real-time)──► [ Cloudflare R2 ]
          └─► [ GlitchTip (Sentry OSS) + Uptime Kuma ] (Giám sát lỗi & uptime $0)
```

### 2.1. 5 Trụ Cột Triển Khai "Ngủ Ngon Cả Đêm" (`Sleep Well At Night`)
1. **Zero Open Ports với Cloudflare Tunnel (`cloudflared`) + Zero Trust Access:**
   - Tường lửa UFW khóa sạch mọi cổng vào trừ SSH (chỉ nhận key Ed25519, tắt password root + cài CrowdSec/Fail2ban).
   - Bảng điều khiển **Coolify / Dokploy** khóa cứng `127.0.0.1` và bọc sau **Cloudflare Zero Trust Access** (yêu cầu đăng nhập Google/GitHub/OTP mới thấy trang login) — tin tặc quét IP máy chủ thấy `0` dịch vụ!
2. **Chọn CSDL Theo Đúng Quy Mô (Không Phóng Đại Sớm):**
   - **Ứng dụng nội dung, Tool SaaS, CMS quy mô vừa:** **SQLite WAL + `Litestream` Sidecar → Cloudflare R2** (độ trễ đọc `< 1ms`, streaming backup liên tục từng giây lên R2 — sập VPS chỉ cần dựng máy mới chạy `litestream restore` mất `< 60 giây`, mất dữ liệu gần như 0!).
   - **SaaS Multi-Tenant ghi đồng thời lớn / Vector RAG:** **PostgreSQL 17 / Supabase Self-Host** nằm hoàn toàn trong mạng Docker nội bộ (`internal: true`, không mở port `5432` ra host).
3. **Chiến Lược Sao Lưu 3-2-1 Bắt Buộc (Có 1 Bản Bất Biến Chống Ransomware):**
   - **3 bản sao:** (1) Ổ NVMe sống trên VPS · (2) Streaming liên tục lên **Cloudflare R2** (`Litestream` hoặc `pg_dump` mã hóa GPG/age theo giờ) · (3) Snapshot hằng ngày đẩy sang kho thứ 2 khác nhà cung cấp (**Backblaze B2 / AWS S3**) bật **Object Lock / Versioning** (kể cả VPS bị hack lộ key R2 cũng không thể xóa sạch bản backup bất biến!).
   - **Diễn tập khôi phục định kỳ (`Quarterly Restore Drill`):** Bản backup chưa từng test restore = coi như chưa có backup!
4. **Gia Cố Docker Production (`Docker Hardening`):**
   - Tuyệt đối không mở `docker.sock` qua TCP và không mount `docker.sock` vào container web/agent.
   - Mọi `Dockerfile` chạy dưới user không phải root (`USER node` / `USER app`), bật `read_only: true` nếu có thể, và **bắt buộc đặt giới hạn `mem_limit` + `cpus`** trong `docker-compose.yml` để 1 container rò rỉ RAM không kéo sập cả VPS!
5. **Giám Sát & Báo Động $0:**
   - Dùng **Uptime Kuma** (hoặc Better Stack Free) gọi `/api/v1/health` 1 phút/lần báo Telegram/Email ngay khi rớt; dùng **GlitchTip** (tương thích Sentry SDK, tự host siêu nhẹ) + **FastAPI/Node OpenTelemetry** bắt lỗi production.

### 2.2. Bài Toán Chi Phí Hạ Tầng Siêu Gọn Cho `1STUDIO`
| Hạng mục | Phương án tối ưu | Chi phí / tháng |
| :--- | :--- | :---: |
| **VPS chạy Coolify/Dokploy + 5–10 App/CMS** | 1 VPS 4–8 vCPU, 16GB RAM, 160GB NVMe (Hetzner / VPS VN) | **`$15 – $30`** |
| **Lưu trữ Media/HLS + Backup chính** | **Cloudflare R2** (`0đ` phí băng thông egress! 10GB đầu free, sau đó `$0.015/GB`) | **`$0 – $10`** |
| **CDN + WAF + Tunnel + Zero Trust Access** | **Cloudflare Free Tier** (đủ 50 seats Zero Trust + Tunnel miễn phí!) | **`$0`** |
| **Backup bất biến thứ 2 (3-2-1)** | **Backblaze B2** (`$0.006/GB/tháng` + Object Lock) | **`$1 – $5`** |
| **Tổng cộng cho cả xưởng SaaS** | Chạy ổn định 10+ sản phẩm thương mại 24/7 | **`~$20 – $45 / tháng`** |

---

## PHẦN 3 — SỔ ĐEN 12 LỖI THANH TOÁN & TRIỂN KHAI PRODUCTION (`PAY-OPS-ERR-01 → PAY-OPS-ERR-12`)

1. **`PAY-OPS-ERR-01` — Không Khóa Idempotency Trên Webhook Thanh Toán:** Cổng retry webhook gây cộng gấp đôi/gấp ba số dư Coin/Credit cho 1 lần chuyển khoản. *Phòng thủ:* Bảng `payment_webhook_events (event_id PRIMARY KEY)` + SQL transaction nguyên tử.
2. **`PAY-OPS-ERR-02` — Tự Bán SaaS Toàn Cầu Qua Stripe Mà Bỏ Quên Thuế VAT/Sales Tax Quốc Tế:** Gặp rủi ro truy thu thuế EU/US. *Phòng thủ:* Dùng **Merchant of Record (`Paddle` / `Lemon Squeezy`)** cho giai đoạn 1 Person Company.
3. **`PAY-OPS-ERR-03` — Dùng Mã QR Tĩnh Cho Thanh Toán Việt Nam:** Khách gõ sai 1 ký tự mã đơn hoặc sai số tiền → phải đối soát tay hàng giờ. *Phòng thủ:* Dùng **Dynamic VietQR (`PayOS`)** khóa sẵn số tiền & nội dung + kèm đối soát `SePay` và nút polling dự phòng.
4. **`PAY-OPS-ERR-04` — Tin Trạng Thái Thanh Toán Từ URL Redirect Frontend (`?status=success`):** Khách tự sửa URL trình duyệt để lấy VIP miễn phí! *Phòng thủ:* Chỉ cấp quyền khi **Backend nhận webhook đã verify chữ ký HMAC** (hoặc tự gọi API cổng xác nhận server-to-server).
5. **`PAY-OPS-ERR-05` — Quên Lưu Dấu Vết Sử Dụng Chống Chargeback:** Thua 100% tranh chấp thẻ tín dụng (mất cả tiền hàng lẫn phí phạt $15–$25/vụ). *Phòng thủ:* Liên kết `transaction_id` với `audit_logs` IP/Usage xuất báo cáo tức thì.
6. **`PAY-OPS-ERR-06` — Để Hở Port Quản Trị Coolify/Dokploy (`:3000/:8000`) Hoặc Port Postgres (`:5432`) Ra IP Công Khai:** Bị bot quét & chiếm quyền máy chủ trong vòng 24 giờ! *Phòng thủ:* Khóa `127.0.0.1` + **Cloudflare Tunnel + Zero Trust Access**; DB nằm mạng Docker nội bộ.
7. **`PAY-OPS-ERR-07` — Copy File SQLite Sống Bằng `cp` Khi Đang Chạy WAL:** Tạo ra bản backup bị hỏng cấu trúc không mở được khi cần cứu hộ! *Phòng thủ:* Chỉ sao lưu SQLite bằng **`Litestream`** hoặc lệnh online **`sqlite3 studio.db ".backup backup.db"`**.
8. **`PAY-OPS-ERR-08` — Backup Lưu Chung 1 Ổ Đĩa VPS Hoặc Không Bật Object Lock:** Cháy VPS hoặc bị lộ key R2 là mất trắng cả gốc lẫn backup. *Phòng thủ:* Đủ **3-2-1** (VPS + R2 + Backblaze B2 bật Object Lock bất biến).
9. **`PAY-OPS-ERR-09` — Container Chạy Quyền `root` & Không Đặt `mem_limit`:** 1 tiến trình FFmpeg/Node rò rỉ RAM kéo OOM-Killer giết chết Postgres trên cùng VPS! *Phòng thủ:* `USER nonroot` + giới hạn `mem_limit` & `cpus` cho mọi service.
10. **`PAY-OPS-ERR-10` — Quên `unattended-upgrades` & Không Test Restore Backup:** Lỗ hổng nhân Linux tồn tại hàng năm và đến ngày sự cố mới phát hiện file backup 0 byte! *Phòng thủ:* Bật cập nhật bảo mật tự động + chạy test restore mỗi quý.
11. **`PAY-OPS-ERR-11` — Phục Vụ Video/Audio Nặng Trực Tiếp Qua Server VPS/Origin Thay Vì Cloudflare R2 + Cache:** Đốt sạch băng thông VPS và làm treo API khi có 100 người xem cùng lúc. *Phòng thủ:* Đẩy toàn bộ HLS `.m3u8` / ảnh / video qua **Cloudflare R2 (`0đ` egress)** + CDN Cache.
12. **`PAY-OPS-ERR-12` — Bỏ Quên Dunning & Grace Period Cho Subscription:** Mất oan 25–35% doanh thu gia hạn chỉ vì thẻ khách tạm hết hạn hoặc thiếu tiền tại thời điểm trừ tự động. *Phòng thủ:* Bật Smart Retries + cảnh báo trong app + 3–7 ngày ân hạn trước khi hạ cấp tài khoản.
