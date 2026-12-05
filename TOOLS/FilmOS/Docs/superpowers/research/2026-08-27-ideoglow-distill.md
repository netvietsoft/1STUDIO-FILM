# P0b — Chưng cất IdeoGlow (dự án production của chính chủ) cho AI STUDIO

Ngày: 2026-08-27 · Nguồn: agent đọc `D:\SetupC\Projects\Phim AI\IdeoGlow` (NestJS 11 + BullMQ + TypeORM/MySQL + Next 15 — nền tảng sinh ảnh/video/TTS, có pipeline làm phim 5 agent đã chạy thật với Veo/Flow)

## KẾT LUẬN LỚN NHẤT — quyết định stack

**Studio Server nên là: NestJS + SQLite (WAL) + local disk + hàng đợi trong DB. KHÔNG Redis/BullMQ, KHÔNG MySQL, KHÔNG R2.**

Lý do: (1) chủ dự án quen NestJS; (2) tầng entity TypeORM của IdeoGlow bê được gần nguyên văn (`video_generation_job` ≈ projects khớp ~80%, `video_scene` ≈ scenes khớp ~85%); (3) BullMQ bắt buộc Redis — tool local 1 người dùng không cần, bảng `job_queue` + poller ~150 dòng còn cho được lease per-account, cooldown, idempotency, atomic claim mà IdeoGlow thiếu; (4) Fastify viết mới rẻ runtime ~30% nhưng đắt ~200% thời gian dev.

## TOP 5 BÊ ĐƯỢC NGAY (đường dẫn trong IdeoGlow)

1. **AES-256-GCM encrypt/decrypt + vòng đời health credential** — `apps/api/src/users/user-provider-keys.service.ts` (`encrypt` :307, `decrypt` :318, `resolveActiveKey` :259 tự-disable khi decrypt fail, `markUsageSuccess/Failure`). Nền bảng `accounts`; bỏ unique(user,provider), thêm `cooldown_until`.
2. **Typed error qua 1 axios interceptor** — `providers/flow-auth.error.ts` + `google-labs-sandbox.provider.ts:138` + worker phân loại `instanceof` và `return` không `throw` (spec kèm: `flow-token-expiry-design.md`). Studio: `AccountAuthError/QuotaError/BusyError` per-transport.
3. **Ma trận capability provider + model allowlist** — `generation/image-provider.constants.ts` (`IMAGE_PROVIDER_SUPPORTS`, allowlist theo source, `getImageProviderCapability`). Đổi thành capability video (ref_images/start_frame/end_frame/max_duration/aspect/max_res) cho Veo/Seedance/Dreamina. Sửa: đọc env qua ConfigService, không đọc lúc import.
4. **Schema + prompt object có schema** — entities `video-generation-job` (25 cột: characters json, project_images, approved/approved_at, retry_count, aspect_ratio...), `video-scene`, `video-script`; đặc biệt `interfaces/detailed-prompt.interface.ts` — **DetailedPromptObject với CharacterLockConfig 28 field** (kèm action_flow pre/main/post) = tài sản trí tuệ thật để giữ nhân vật nhất quán xuyên cảnh. `cinematic-prompt-builder.service.ts` bê cấu trúc nhưng VIẾT LẠI heuristic (bản gốc chỉ hiểu tiếng Anh; bug `inferGender` check 'he ' trước 'she ' → nữ luôn ra Male).
5. **Storage port 4-method + luồng 3 pha có cửa duyệt** — `storage/storage.port.ts` (adapter local disk ~40 dòng); trình tự `generateCharactersOnly → updateCharactersAndEnvironment → generatePromptsForJob → approveAndStartVideoGeneration` (đọc lấy trình tự, đừng copy — generation.service.ts 5190 dòng god-object).

## PIPELINE PHIM 5 AGENT (đã chạy thật — học UX, tránh code)

CreativeDirector (Gemini → script JSON + MasterPrompt) → CinematicPromptBuilder (28-field lock) → Cinematographer (Veo 4 chế độ: t2v / ref-images / start-image / start+end; poll 120 lần backoff 4s×1.25) → VoiceoverArtist (Edge TTS) → VideoEditor (ghép python/ffmpeg).

**UX đáng học nhất** (fe-sections-video-generator + ~50 endpoint): 3 lần bấm có cửa duyệt (characters sửa được → prompts → AWAITING_APPROVAL → start); thao tác từng cảnh (retry / regen audio / regen video / refresh-video-url khi URL Flow sắp hết TTL / prompt-preview / update-prompt / upload ref+start+frame images / chọn từ thư viện Flow); job-level copy/restart-failed/recompile/stop/logs.

## SỔ CÁI CREDIT (pattern đúng, thi công lỗi)

`reserve → finalize(diff adjust) → refund` append-only, số dư = SUM(delta). Studio đổi ngữ nghĩa thành `account_usage_ledger` đếm quota/ngày per-account. LỖI phải né: `balance_after` ghi cứng 0; retry BullMQ attempts:2 làm cùng reservationId **vừa refund vừa finalize** → sổ lệch vĩnh viễn. Fix: guard status trước finalize + `UNIQUE(job_id, attempt, kind)` trên ledger.

## BÀI HỌC TRÁNH LẶP (đã gây lỗi thật)

1. **Một queue cho mọi loại việc** — video 15 phút chiếm slot ảnh. Studio: queue tách theo TÀI NGUYÊN (mỗi account Veo concurrency 1; api N; ffmpeg = core/2) — concurrency là thuộc tính của account.
2. **Phân loại lỗi bằng `String.includes`** — spec của chính họ thừa nhận 401 rơi đúng nhánh "chỉ là trùng hợp". Studio: typed error + instanceof, không bọc lại.
3. **Validate config trong constructor service** — thiếu 1 biến R2 là cả app chết kể cả khi không dùng R2; seed chặn boot 4m42s; `synchronize:true` mọi môi trường. Studio: validate 1 lần ở main.ts fail-fast liệt kê đủ biến; thiếu config → TẮT tính năng đó; migration từ đầu; seed sau listen().
4. **Đường dẫn `/tmp/...` hardcode POSIX ~13 chỗ** → pipeline không chạy trên Windows (môi trường thật của chủ dự án!). Studio: `os.tmpdir()`/path.join từ ngày đầu + `cross-env` cho scripts.
5. Skip-logic tạo "file ma" (thấy audio_key thì set đường dẫn mà không download); 3 flag workflow restart/scriptOnly/continue đều TODO rơi về full-render; `batchCheckAsyncStatus` không bao giờ sinh FAILED → poll vô hạn; poll N+1 query từng scene; transaction MySQL mở suốt HTTP call ra ngoài; endpoint placeholder vẫn thu credit.
6. Schema: default `CURRENT_TIMESTAMP(6)` trên cột expires/finished (bản ghi mới trông như đã hết hạn); `video_scene` thiếu UNIQUE(job_id, scene_number); scene thiếu state RUNNING (phải hack metadata.regenerating); master_prompt lưu 3 nơi không version; FK đặt tên không nhất quán 12/20 snake_case vs 8/20 camelCase.

## QUYẾT ĐỊNH GIỮ TỪ IDEOGLOW

- Token/acc user hết hạn → **KHÔNG fallback sang credential khác** (tránh dồn quota + khóa acc Google) — spec flow-token-expiry đã chốt đúng.
- `video_provider` enum có sẵn (veo2/veo3/flow/sora) nhưng bị hardcode luôn dùng Flow — Studio làm thật qua capability matrix.
- FE 3 vòng poll độc lập (job 5s khi pending / scenes 5s / logs 3s) → Studio thay bằng SSE một kênh.
