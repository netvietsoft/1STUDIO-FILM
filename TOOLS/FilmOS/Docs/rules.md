# Docs/rules.md — Luật code FilmOS

## Stack & version (chốt qua eng-review + chưng cất IdeoGlow — đảo lại cần ADR)
- Backend: Node.js ≥ 24, NestJS 11, TypeORM, **SQLite WAL** (better-sqlite3 driver). KHÔNG Redis/BullMQ/MySQL/R2 ở giai đoạn local-first.
- Hàng đợi: bảng `job_queue` trong SQLite — lease per-account (`lease_id`, `leased_until`), `idempotency_key UNIQUE`, cooldown, atomic claim bằng 1 UPDATE.
- Frontend Studio: Vite + React SPA build tĩnh do server serve; realtime = SSE một kênh (không polling nhiều vòng).
- Executor Veo/Flow: Chrome extension MV3 trusted-input (chrome.debugger) — transport `ExecutorProvider`.
- Validate config MỘT LẦN ở main.ts, fail-fast liệt kê đủ biến thiếu; thiếu config của 1 tính năng → TẮT tính năng đó, không chết app.
- Migration từ commit đầu, `synchronize: false` vĩnh viễn. Seed chạy SAU listen() hoặc CLI riêng.
- Đường dẫn: luôn `path.join`/`os.tmpdir()` — cấm hardcode `/tmp` (bài học IdeoGlow chết trên Windows). Scripts npm dùng `cross-env`.

## Naming & style
- Biến/hàm: camelCase · Class/Component: PascalCase · Bảng/cột DB: snake_case · ID nghiệp vụ: `EP001_SC008_SH003` theo hierarchy.
- FK đặt tên TƯỜNG MINH snake_case qua `@JoinColumn` — không để naming strategy mặc định (bài học IdeoGlow 12/20 vs 8/20).
- Hàm logic phức tạp có JSDoc in/out. Comment chỉ ghi ràng buộc code không tự nói được.
- Cấm cột timestamp "hạn/kết thúc" có default CURRENT_TIMESTAMP (expires_at, finished_at... — bài học IdeoGlow).

## Error handling & logging
- Lỗi cross-boundary là CLASS có kiểu, phân loại bằng `instanceof` — CẤM phân loại bằng `String.includes` (bài học IdeoGlow "chạy đúng chỉ là trùng hợp").
- Bảng `klass` lỗi chuẩn: `cancelled|timeout|bad_args|asset_rejected|content_filtered|rate_limited|transient|not_found|validation|conflict|infra|budget_exceeded` (theo pai-pro).
- Log có timestamp + correlation id (task/job) + module + severity; cấm log secret/token/key.
- Retry idempotent: guard status trước finalize; ledger có `UNIQUE(job_id, attempt, kind)` — không bao giờ để refund+finalize cùng reservation.

## Provider & media (đặc thù FilmOS)
- Capability/pricing là DATA trong `provider-profiles/*.json` có `runtime_verified` — cấm hardcode giới hạn model trong business logic (guard CI sẽ chặn).
- Provider adapter bắt buộc có `statusBatch` + map ĐỦ mọi terminal state (kể cả FAILED — bài học poll vô hạn).
- Field DSL/manifest mang cờ `honored|aspirational` theo (provider, transport); Repair/Router chỉ được vặn field honored.
- Không auto-retry lệnh generate trả phí. Retake theo `take_limit` + minimal_delta.
- Reference: mọi ref gửi provider phải có role tường minh + exclusion rule; ảnh đa góc = nhiều file riêng, cấm 1 ảnh lưới.

## Test
- Schema-validate mọi artifact (JSON Schema/Zod). Golden scenario replay (assertion-based, không so byte). bench_runner regression cho QC gates + router rules. Concurrency test cho job_queue/lease. Mock providers cho E2E brief→master.
- Tester không sửa `src/**`. Không sửa test để làm xanh (chuẩn §14).

## Git
- Cấm thao tác trên main. Branch: `agent/<role>/TASK-xxx`. Khuyến nghị worktree.
- Commit: `[TASK-xxx][agent-role] type(scope): subject` + footer Tests/Lint/Typecheck.
- Cấm: push --force, reset --hard tự động, clean -fd tự động, xóa lịch sử.
