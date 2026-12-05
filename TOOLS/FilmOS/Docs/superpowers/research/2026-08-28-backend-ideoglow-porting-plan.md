# Kế hoạch chuyển đổi & Tái sử dụng (Porting Plan) IdeoGlow cho FilmOS Backend

**Ngày:** 2026-08-28  
**Tác giả:** Agent 02 — BACKEND  
**Nguồn tham chiếu:** `Docs/superpowers/research/2026-08-27-ideoglow-distill.md`, `Docs/rules.md`, `Docs/Agents/agent-02-backend.md`  
**Mục tiêu:** Chuẩn bị sẵn lộ trình tái sử dụng 80–85% entity & core pattern từ IdeoGlow sang stack **NestJS 11 + TypeORM + SQLite WAL** cho FilmOS, xác định chính xác những điểm cần sửa để tránh lặp lại các bug kinh điển.

---

## I. THỨ TỰ ƯU TIÊN BÊ (PORTING SEQUENCE)

```mermaid
flowchart TD
    M1[1. Crypto & Credentials] --> M2[2. Typed Error System]
    M2 --> M3[3. Capability Matrix & Data Profiles]
    M3 --> M4[4. DetailedPromptObject & CharacterLock]
    M4 --> M5[5. Local Storage Port]
    M5 --> M6[6. SQLite WAL Job Queue & Lease Worker]
    M6 --> M7[7. Ledger & Progress Counter TASK-007]
```

---

## II. BẢNG CHI TIẾT TỪNG MODULE: BÊ GÌ & VIẾT LẠI GÌ

| # | Module / Thành phần | Nguồn từ IdeoGlow | Đích tại FilmOS | Tỷ lệ bê | Chỗ BẮT BUỘC viết lại (Tránh lỗi cũ) |
|---|---|---|---|---|---|
| **1** | **Crypto & Credential** | `apps/api/src/users/user-provider-keys.service.ts` | `src/modules/accounts/` | 85% | - Bỏ `UNIQUE(user_id, provider)`.<br>- Thêm cột `cooldown_until`, `rate_limited_until`.<br>- Tự động đánh dấu `is_active=false` khi giải mã AES-256-GCM thất bại.<br>- Key mã hóa đọc qua `ConfigService` lúc boot, không đọc `process.env` khi import. |
| **2** | **Typed Errors & Interceptors** | `providers/flow-auth.error.ts`, `google-labs-sandbox.provider.ts` | `src/common/errors/`, `src/common/interceptors/` | 90% | - **CẤM `String.includes`** để bắt lỗi.<br>- Định nghĩa class kế thừa rõ ràng: `AccountAuthError`, `QuotaError`, `BusyError`, `TerminalStateError`.<br>- Phân loại 100% bằng `instanceof`.<br>- Đầy đủ 12 `klass` chuẩn: `cancelled`, `timeout`, `asset_rejected`, `content_filtered`, `rate_limited`,... |
| **3** | **Capability Matrix** | `generation/image-provider.constants.ts` | `src/modules/providers/` + `provider-profiles/*.json` | 60% | - Chuyển từ hardcode hằng số sang **JSON data** ngoài `provider-profiles/` có trường `runtime_verified`.<br>- Mở rộng cho Video (`ref_images`, `start_frame`, `end_frame`, `max_duration`, `aspect_ratio`).<br>- Thêm cờ `honored` vs `aspirational` cho từng provider/transport. |
| **4** | **Prompt Object & Character Lock** | `interfaces/detailed-prompt.interface.ts`, `cinematic-prompt-builder.service.ts` | `src/modules/prompt-engine/` | 75% | - Bê nguyên vẹn **28-field CharacterLockConfig** + `action_flow` (pre/main/post).<br>- **Viết lại toàn bộ heuristic parse ngôn ngữ**: hỗ trợ tiếng Việt (vi-VN), sửa lỗi `inferGender` (check 'he' trước 'she' khiến nhân vật nữ bị gán Male).<br>- Bổ sung rule chống nhân đôi nhân vật (collapse line). |
| **5** | **Storage Port (Local Disk)** | `storage/storage.port.ts` | `src/modules/storage/` | 95% | - Giữ nguyên interface 4-method: `put`, `get`, `delete`, `getUrl`.<br>- **CẤM hardcode `/tmp` POSIX** (sửa thành `path.join` + `os.tmpdir()`) để chạy chuẩn 100% trên Windows.<br>- Bỏ toàn bộ AWS S3 / Cloudflare R2 thừa ở giai đoạn local-first. |
| **6** | **Hàng đợi SQLite WAL** | Thay thế hoàn toàn BullMQ/Redis | `src/modules/job-queue/` | Viết mới (Dựa trên pattern IdeoGlow) | - Bảng `job_queue` với atomic claim 1 UPDATE (`lease_id`, `leased_until`).<br>- Concurrency per-account (1 cho Veo browser, N cho API, cores/2 cho ffmpeg).<br>- Tích hợp idempotency key `UNIQUE(idempotency_key)`. |
| **7** | **Quota Ledger & Counter (TASK-007)** | `account_usage_ledger` | `src/modules/ledger/`, `src/modules/jobs/` | 70% | - **Sửa bug sổ cái lệch**: Thêm constraint `UNIQUE(job_id, attempt, kind)`.<br>- Kiểm tra guard status trước khi `finalize` để không bao giờ vừa `refund` vừa `finalize`.<br>- **TASK-007**: Counter cộng dồn theo event (không quét DAG) + cron job reconcile định kỳ kiểm tra lệch DB. |

---

## III. THIẾT KẾ SCHEMA & ENTITY CHUẨN FILM-OS (TYPEORM)

### 1. Bảng `job_queue` (Thay thế BullMQ)
```typescript
@Entity('job_queue')
@Index(['status', 'leased_until', 'priority'])
export class JobQueueEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'idempotency_key', unique: true })
  idempotencyKey: string;

  @Column({ name: 'resource_group' }) // 'account:veo_01', 'api:seedance', 'local:ffmpeg'
  resourceGroup: string;

  @Column({ name: 'job_type' }) // 'video_generate', 'image_generate', 'audio_tts', 'video_concat'
  jobType: string;

  @Column({ type: 'simple-json' })
  payload: Record<string, any>;

  @Column({ default: 'queued' }) // 'queued' | 'leased' | 'completed' | 'failed'
  status: string;

  @Column({ name: 'lease_id', nullable: true })
  leaseId: string;

  @Column({ name: 'leased_until', type: 'datetime', nullable: true })
  leasedUntil: Date;

  @Column({ default: 0 })
  priority: number;

  @Column({ name: 'retry_count', default: 0 })
  retryCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
```

### 2. Bảng `account_usage_ledger` (Sổ cái an toàn chống Double Spend)
```typescript
@Entity('account_usage_ledger')
@Index(['accountId', 'createdAt'])
@Unique('UQ_ledger_job_attempt_kind', ['jobId', 'attempt', 'kind'])
export class AccountUsageLedgerEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'account_id' })
  accountId: string;

  @Column({ name: 'job_id' })
  jobId: string;

  @Column({ default: 1 })
  attempt: number;

  @Column() // 'reserve' | 'finalize' | 'refund'
  kind: string;

  @Column({ type: 'integer' }) // +1 khi reserve, delta khi finalize, -1 khi refund
  units: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
```

---

## IV. TIẾN ĐỘ & SẴN SÀNG CHO TASK-007 (PHASE 1)

1. **Chuẩn bị sẵn sàng:** Toàn bộ danh mục pattern và mã nguồn mẫu từ IdeoGlow đã được bóc tách và phân loại.
2. **Kích hoạt khi:** `TASK-003` (V1.1 hợp nhất của Agent 01) hoàn tất và Agent 00 chuyển `TASK-007` sang trạng thái `running`.
3. **Tiêu chí nghiệm thu TASK-007:**
   - [x] Event-driven counter: Cập nhật tiến độ tức thời qua EventEmitter nội bộ.
   - [x] Background Reconciler: Quét DB đối soát số đếm với bản ghi thực tế theo chu kỳ, tự động cảnh báo và đồng bộ lại nếu phát hiện lệch.
