# AI STUDIO — Thiết kế nâng cấp từ "extension + bridge" lên xưởng sản xuất video

Ngày: 2026-08-27 · Trạng thái: **thiết kế — chờ duyệt trước khi code**
Nền tảng kế thừa (ĐANG CHẠY THẬT, đã nghiệm thu): skill flow-batch-video v2 → MCP flow-bridge → extension v1.3 (trusted input) → Google Flow/Veo. Batch "Rùa & Thỏ" 10 cảnh từ Claude Desktop đã chạy xuyên suốt 27/08.

## Bài toán

Quy mô mới: **nhiều dự án chạy song song, nhiều tài khoản** (nhiều acc Google/Flow-Veo, tương lai Seedance/Dreamina, LTX-2...), cần **CMS/web admin** thấy được tiến trình từng cảnh của từng dự án, ai đang render ở acc nào, credit còn bao nhiêu, cảnh nào hỏng cần retry. Kiến trúc hiện tại (queue nằm trong storage của 1 extension, bridge giữ 1 batch) không gánh được.

## Kiến trúc 4 tầng

```
┌─ TẦNG BIÊN KỊCH ─────────────────────────────────────────────┐
│ Claude Desktop + skill ai-studio (kịch bản, Visual Theme,    │
│ continuity, director lens) ──gọi──▶ MCP tools của Studio     │
└───────────────────────────┬──────────────────────────────────┘
┌─ TẦNG ĐIỀU HÀNH ──────────▼──────────────────────────────────┐
│ STUDIO SERVER (local, 1 tiến trình Node, cổng 8765)          │
│  • SQLite: accounts / projects / scenes / jobs / events      │
│  • Scheduler: phát cảnh cho executor theo account, credit,   │
│    nhịp delay, giới hạn ngày; retry policy                   │
│  • WEB ADMIN (CMS) serve tĩnh + SSE tiến trình realtime      │
│  • MCP stdio (Claude Desktop spawn shim → forward HTTP)      │
│  • Tương thích ngược /pending /ack (extension v1.3 cũ)       │
└───────┬──────────────────────────────┬───────────────────────┘
┌─ TẦNG THI HÀNH ▼─────────────┐  ┌────▼────────────────────────┐
│ Executor Flow/Veo:           │  │ Executor API (phase sau):   │
│ extension v2 × N Chrome      │  │ Seedance/Dreamina, LTX-2... │
│ profile = N tài khoản        │  │ gọi API chính thức bằng key │
│ (điền trusted, báo kết quả)  │  └─────────────────────────────┘
└───────┬──────────────────────┘
┌─ TẦNG HẬU KỲ ▼ (phase cuối) ─────────────────────────────────┐
│ Ingest video render xong → thư viện asset theo project →     │
│ voice-over/nhạc → assemble Remotion/FFmpeg → final cut       │
│ (chưng cất từ cinecraft/clipforge/vox-explainer)             │
└──────────────────────────────────────────────────────────────┘
```

## Nguyên tắc thiết kế

1. **Tiến hóa, không đập bỏ**: Studio Server kế thừa cổng 8765 và giữ endpoint `/pending` `/ack` — extension v1.3 hiện tại chạy tiếp trong lúc xây; migrate dần sang API mới.
2. **Local-first, 1 lệnh chạy**: toàn bộ studio = 1 tiến trình Node + 1 file SQLite. Không Docker, không cloud, không tài khoản thêm. Windows Task Scheduler auto-start (tùy chọn).
3. **Queue dời về server**: extension thôi tự quản hàng đợi — chỉ hỏi "cảnh kế tiếp cho account X?", điền, báo kết quả. Server là nguồn sự thật duy nhất → CMS thấy tất cả, đa dự án đa acc không giẫm nhau.
4. **Account = Chrome profile** (với Flow/Veo): mỗi acc Google 1 profile Chrome cài extension v2, Options trỏ server + accountId. Server không bao giờ giữ mật khẩu Google.
5. **Kịch bản là dữ liệu có cấu trúc**: project mang Visual Theme + continuity sheet; scene mang prompt + audio + trạng thái vòng đời đầy đủ.

## Tech stack (CẬP NHẬT 27/08 sau chưng cất IdeoGlow — xem `2026-08-27-ideoglow-distill.md`)

- **Server**: **NestJS 11 + TypeORM + SQLite (WAL) + local disk. KHÔNG Redis/BullMQ, KHÔNG MySQL, KHÔNG R2.**
  Lý do đổi từ đề xuất Fastify ban đầu: IdeoGlow (dự án production của chủ dự án, cùng domain) có tầng entity bê được gần nguyên văn (`video_generation_job`≈projects ~80%, `video_scene`≈scenes ~85%), cặp encrypt/decrypt credential, capability matrix, storage port, typed-error pattern — tái dùng nhanh hơn viết mới ~3×. Hàng đợi = bảng `job_queue` + poller (~150 dòng) thay BullMQ: được lease per-account + cooldown + idempotency + atomic claim mà không cần Redis (Redis Laragon 5.0 còn thấp hơn mức BullMQ yêu cầu).
  Kỷ luật bắt buộc (né lỗi IdeoGlow): validate config 1 lần ở main.ts fail-fast; thiếu config → tắt tính năng, không chết app; migration từ đầu, `synchronize:false`; seed sau listen(); path.join/os.tmpdir (không /tmp); cross-env; typed error + instanceof; queue tách theo account.
- **Web Admin**: Vite + React SPA (build tĩnh, server serve luôn), SSE một kênh thay 3 vòng poll kiểu IdeoGlow.
- **Extension v2**: giữ vanilla JS MV3 + chrome.debugger như hiện tại.
- **MCP shim**: script stdio mỏng forward vào HTTP server (pattern client-mode của flow-bridge đã chạy tốt).

## Schema SQLite (v1)

```sql
accounts(id, label, kind /*flow|seedance|dreamina|ltx2*/, status /*active|paused|cooldown*/,
         credits_left, daily_limit, used_today, cooldown_until, chrome_profile_hint, meta_json)
projects(id, name, platform /*tiktok|ads|short|...*/, aspect /*9:16|16:9*/,
         visual_theme_json, continuity_json, director_lens, status /*draft|running|paused|done*/,
         account_pref /*any|account_id*/, delay_seconds, created_at)
scenes(id, project_id, idx, label /*SHOT_001*/, prompt, audio_note,
       status /*draft|queued|dispatched|submitting|sent|rendering|done|failed|skipped*/,
       attempts, last_error, video_url, account_id, updated_at)
events(id, ts, level, project_id, scene_id, account_id, message)  -- log tiến trình cho CMS
```

## API chính (server)

```
# CMS + MCP dùng chung
POST /api/projects              tạo project (kèm scenes[])
GET  /api/projects, /api/projects/:id      (kèm tiến trình tổng hợp)
POST /api/projects/:id/scenes   thêm cảnh
POST /api/projects/:id/control  start|pause|retry-failed
PATCH /api/scenes/:id           sửa prompt / retry / skip
GET  /api/accounts, POST/PATCH /api/accounts/:id
GET  /api/events/stream         SSE realtime cho CMS

# Executor (extension v2 poll)
GET  /api/executor/next?account=ID   → {scene, delay} hoặc {empty}  (server chọn theo scheduler)
POST /api/executor/report            → {sceneId, outcome: sent|failed|rendering|done, error?, videoUrl?}

# Tương thích ngược v1.3 (giữ tới khi migrate xong)
GET /pending · POST /ack · POST /push (push tạo "quick project")
```

## Scheduler (điều phối)

- Mỗi account kind=flow chỉ nhận 1 cảnh tại 1 thời điểm; cách nhau `delay_seconds` của project (min 30s).
- Round-robin giữa projects đang `running` có cảnh `queued`; ưu tiên project theo thứ tự tạo hoặc pin.
- Trừ `used_today`/`credits_left` khi cảnh `sent`; account chạm `daily_limit` → `cooldown` tới 0h.
- Cảnh `failed` giữ nguyên chờ lệnh retry (CMS/MCP/skill), retry tự động tối đa 1 lần cho lỗi hạ tầng ("không kết nối được tab").
- Job mồ côi (`dispatched`/`submitting` quá 5 phút không có report) → `failed` kèm ghi chú kiểm tra tay — kế thừa ngữ nghĩa at-most-once của extension.

## MCP tools (tầng biên kịch gọi)

`create_project` (name, platform, scenes[], visual_theme, continuity, autoStart) · `add_scenes` ·
`get_status` (tổng hợp gọn cho Claude đọc) · `retry_scenes` (labels[]) · `list_projects` · `pause_project`

## Web Admin (CMS) — các màn hình

1. **Dashboard**: thẻ project đang chạy (% cảnh xong, acc đang dùng), sức khỏe accounts (credit/cooldown), dòng sự kiện realtime.
2. **Project board**: bảng SHOT — prompt (sửa inline), account, trạng thái màu, video link, nút retry/skip từng cảnh; panel Visual Theme + continuity của project.
3. **Accounts**: thêm/sửa/tạm dừng acc, đặt daily limit, xem credit ước tính, hướng dẫn mở Chrome profile tương ứng.
4. **Settings**: delay mặc định, retry policy, cổng, backup DB.

## Extension v2 — thay đổi so v1.3

- Options: `serverUrl` + `accountId` (+ nút "đăng ký account này với server").
- Vòng làm việc: poll `/api/executor/next?account=` (alarm 30s như cũ) → nhận 1 cảnh → trustedFill (giữ nguyên toàn bộ máy điền đã nghiệm thu) → report `sent|failed`.
- **Theo dõi render (mới, best-effort)**: content script quan sát card video trên Flow (tiến độ %/“Không thành công”) → report `rendering|done|failed` + videoUrl nếu lấy được → CMS hiển thị tận trạng thái render.
- Popup rút gọn thành bảng "việc account này đang làm" + nút pause account; quản trị dồn về CMS.
- Giữ chế độ standalone (dán tay) làm fallback khi không có server.

## Multi-account Veo — vận hành

- Mỗi acc Google: 1 shortcut Chrome `--user-data-dir=D:\FlowProfiles\acc-N` (script tạo sẵn), đăng nhập 1 lần, cài extension, đặt accountId.
- Server phát cảnh xen kẽ acc → N acc ≈ N× throughput, mỗi acc vẫn giữ nhịp delay riêng.
- Lưu ý banner debugger hiện trên từng cửa sổ profile khi điền — bình thường.

## Ngoài phạm vi (chưa làm ở đợt này)

- Executor Seedance/Dreamina/LTX-2 (phase 5 — cần khảo sát API/key từng nhà; kiến trúc executor đã chừa sẵn `kind`).
- Hậu kỳ assemble Remotion/FFmpeg + voice-over (phase 6 — chưng cất cinecraft/vox-explainer, chờ báo cáo agent).
- Tải video hàng loạt (Flow Downloader V2 của chủ dự án vẫn đảm nhiệm; ingest tự động để phase 6).
- Multi-user/phân quyền CMS (studio cá nhân, chạy localhost).

## Rủi ro & đối sách

| Rủi ro | Đối sách |
|---|---|
| Flow đổi DOM/flow UI | Toàn bộ selector logic đã dồn trong content.js + configurable; executor báo lỗi rõ, CMS thấy ngay cảnh nào nghẽn |
| N Chrome profile tốn RAM | Chạy 2–3 profile song song là đủ ăn credit ngày; CMS có nút pause account |
| Google nghi ngờ đa acc | Mỗi acc profile riêng biệt lâu dài (cookie thật), nhịp chậm như người dùng thật |
| SQLite khóa khi CMS + scheduler ghi đồng thời | better-sqlite3 WAL mode, transaction ngắn |
| Server chết giữa chừng | Scenes trạng thái bền trong DB; scheduler quét mồ côi lúc khởi động (giống watchdog extension) |

## Nghiệm thu tổng (định nghĩa "xong")

2 project chạy song song trên 2 account Flow thật: CMS hiển thị đúng tiến trình realtime từng cảnh của cả 2; Claude Desktop tạo project mới bằng 1 câu chat trong lúc 2 project kia đang chạy; 1 cảnh cố tình fail → thấy trên CMS, bấm retry thành công; restart server giữa chừng → không mất trạng thái, không gửi trùng cảnh.
