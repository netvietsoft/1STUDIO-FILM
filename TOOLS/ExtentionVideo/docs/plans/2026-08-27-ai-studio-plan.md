# AI STUDIO — Plan triển khai

**Goal:** Nâng hệ "skill → bridge → extension → Flow" (đang chạy thật) thành studio đa dự án, đa tài khoản, có CMS quản trị tiến trình. Spec: `docs/specs/2026-08-27-ai-studio-design.md`.

**Tech:** Node 24 + Fastify + better-sqlite3 (WAL) · Vite + React SPA · extension vanilla MV3 (kế thừa) · MCP stdio shim.

## Global Constraints
- KHÔNG phá tương thích trong lúc xây: extension v1.3 + bridge cũ phải chạy được tới khi P3 xong (server giữ `/pending` `/ack` `/push`).
- Máy điền trusted-input trong extension (trustedFill + content.js) ĐÃ NGHIỆM THU — không sửa logic điền, chỉ thay nguồn queue.
- Server chỉ bind 127.0.0.1. Không lưu mật khẩu Google ở bất kỳ đâu.
- Mỗi phase xong: cập nhật CHANGELOG + TASKS, nghiệm thu thật trên Flow trước khi sang phase kế.

## Cấu trúc thư mục đích

```
ExtentionVideo/
├── studio/
│   ├── server/          # Fastify: db.js, schema.sql, scheduler.js, api/, mcp-shim.js
│   ├── admin/           # Vite React SPA → build vào studio/server/public
│   └── data/            # studio.db (gitignore), backups/
├── extension/           # v2.0 (executor mode + standalone fallback)
├── skill/
│   └── ai-studio/       # skill v3 (đổi tên từ flow-batch-video, thêm tools studio + chưng cất otherskill/2)
├── bridge/              # legacy — giữ nguyên tới khi P4 xong rồi đánh dấu deprecated
└── docs/specs|plans
```

---

### Phase 0 — Chưng cất otherskill/2 + chốt thiết kế ✅ điều kiện vào P1
- [x] Báo cáo agent 10 repo → `docs/specs/2026-08-27-otherskill2-distill.md` (TOP 10 + bảng phân bổ phase: draft-gate/budget vào P1, review-ui vào P2, alignment-check vào P3, judges/locks/acting/explainer vào P4 skill, registry+adapters vào P5, audio/ffmpeg/VO-first vào P6)
- [x] Chưng cất IdeoGlow (dự án production của chủ) → `docs/specs/2026-08-27-ideoglow-distill.md`: **stack chốt đề xuất = NestJS + TypeORM + SQLite + job_queue trong DB (không Redis/MySQL/R2)**; TOP 5 bê ngay (encrypt/decrypt + health credential, typed-error interceptor, capability matrix, entities video_job/scene + DetailedPromptObject 28-field, storage port + luồng 3 pha duyệt); 6 nhóm bài học tránh lặp
- [ ] Chủ dự án duyệt: (1) stack NestJS+SQLite như trên? (2) phạm vi đợt này P1–P4?
- [ ] (bổ sung từ chưng cất) Spec P1 thêm: bảng `lessons`, cột cost/status per-scene, bảng klass lỗi chuẩn hóa, budget ledger + trần phiên, `job_queue` lease/cooldown/idempotency

### Tài sản tái dùng từ IdeoGlow (tham chiếu khi làm P1–P4)
- P1: entities `video-generation-job`/`video-scene`/`video-script`/`media-asset`(rút gọn)/`prompts-preset`; `user-provider-keys.service` (encrypt/decrypt/resolveActiveKey/markUsage*); `flow-auth.error.ts` pattern; `image-provider.constants.ts` → capability video; `storage.port.ts` + adapter disk
- P2: UX video-generator (thao tác per-scene: retry/regen/prompt-preview/update-prompt/refresh-url; job-level copy/restart-failed/recompile) — làm lại bằng SSE
- P4: `detailed-prompt.interface.ts` (CharacterLockConfig 28 field) nhập vào skill v3 làm schema prompt object; trình tự 3 pha duyệt thành MCP flow create_project → approve
- Né: god-service 5190 dòng; /tmp hardcode; String.includes phân loại lỗi; refund+finalize cùng reservation; synchronize:true; seed chặn boot

### Phase 1 — Studio Server lõi (thay bridge)
- [ ] `studio/server`: schema.sql (accounts/projects/scenes/events) + db.js (better-sqlite3 WAL) + seed account mặc định từ extension hiện tại
- [ ] API projects/scenes/accounts/control + events (ghi log mọi chuyển trạng thái)
- [ ] Scheduler: chọn cảnh `queued` → `dispatched` theo account/delay/limit; quét mồ côi khi khởi động; reset used_today lúc 0h
- [ ] Endpoint executor: `GET /api/executor/next` + `POST /api/executor/report`
- [ ] Tương thích ngược: `/pending` (map từ scheduler cho account mặc định), `/ack`, `/push` (tạo quick project) — extension v1.3 chạy tiếp không sửa
- [ ] Nghiệm thu P1: chạy server thay bridge, extension v1.3 CŨ chạy 1 project 3 cảnh xuyên suốt; DB ghi đúng trạng thái

### Phase 2 — Web Admin (CMS)
- [ ] Khung Vite React + serve tĩnh từ server; SSE client
- [ ] Dashboard (projects đang chạy, accounts health, event stream)
- [ ] Project board: bảng SHOT trạng thái màu, sửa prompt inline, retry/skip, panel theme/continuity
- [ ] Accounts: CRUD, pause, daily limit
- [ ] Nghiệm thu P2: theo dõi 1 project chạy thật hoàn toàn qua CMS, retry 1 cảnh fail từ CMS

### Phase 3 — Extension v2 (executor đa tài khoản)
- [ ] Options: serverUrl + accountId + nút đăng ký account với server
- [ ] Thay nguồn queue: poll `/api/executor/next` → trustedFill (GIỮ NGUYÊN) → report; bỏ queue local (giữ chế độ standalone dán tay làm fallback)
- [ ] Theo dõi render best-effort trên trang Flow (tiến độ %, "Không thành công", videoUrl) → report `rendering|done|failed`
- [ ] Script tạo Chrome profile mới cho acc (`studio/scripts/new-flow-profile.ps1`)
- [ ] Nghiệm thu P3: 2 account (2 profile) chạy song song 2 project, CMS thấy đúng acc nào làm cảnh nào, không trùng cảnh
- [ ] Migrate xong → gỡ `/pending`/`/ack` khỏi server, đánh dấu bridge/ deprecated

### Phase 4 — MCP tools + skill ai-studio v3
- [ ] `studio/server/mcp-shim.js`: stdio ↔ HTTP; tools create_project/add_scenes/get_status/retry_scenes/list_projects/pause_project; cập nhật config MS-Store-aware (đường dẫn ảo hóa — bài học 27/08)
- [ ] Skill v3 `skill/ai-studio/`: kế thừa toàn bộ references v2 + chưng cất P0 (judge kịch bản, voice-over, adapter model); quy trình mới: soạn → create_project → theo dõi get_status → đề xuất retry
- [ ] Nghiệm thu P4: 1 câu chat trong Claude Desktop tạo project 6 cảnh vào studio đang bận 2 project khác; hỏi "tiến độ?" được trả lời từ get_status

### Phase 5 — Multi-model executors (khung)
- [ ] Khảo sát API Seedance/Dreamina/LTX-2 (giá, key, giới hạn) → chọn 1 làm mẫu
- [ ] Executor API trong server (kind mới) + adapter prompt theo chưng cất P0
- [ ] CMS: chọn model đích per project

### Phase 6 — Hậu kỳ (khung)
- [ ] Ingest video done → `studio/data/assets/<project>/SHOT_xxx.mp4` (tự tải hoặc bắt tay Flow Downloader V2)
- [ ] Voice-over/nhạc (chưng cất vox-explainer) + assemble Remotion/FFmpeg (chưng cất cinecraft film-assemble/film-cut)
- [ ] CMS: nút "Xuất bản nháp" ghép các cảnh done theo thứ tự
