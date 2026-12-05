# KIẾN TRÚC HỆ THỐNG, MONOREPO, DATABASE DDL (33 BẢNG), API & DATA CONTRACTS (`V2.0`)

> **Phạm vi (`V2.0 — 113-Repo Unified Edition`):** Bản thiết kế kỹ thuật mức triển khai kết nối 1–1 toàn bộ **14 Phân hệ (`F01→F14`)**, **10 Phân hệ CMS (`M01→M10`)**, **86 Guardrails kỹ thuật (`ENG-ERR-01→86`)**, **Watchdog Daemon 7 Vai Trò (`127.0.0.1:4789`)**, **Thanh toán VN/Global** và **Deploy Zero-Trust 3-2-1**.

---

## 1. Sơ Đồ Kiến Trúc Tổng Thể (Hybrid Local-Cloud + Multi-Platform)

```mermaid
flowchart TB
    subgraph Clients["1. Client Surfaces (Multi-Platform — Tailwind v4 + 1-UI-Grid Icon + Sonner)"]
        WebStudio["Web Studio & Light-First CMS (/cms)<br/>Vue 3.5 / React 19 + shadcn v4 Base UI + @vue-flow/core"]
        Desktop["Desktop App (Windows / macOS)<br/>Electrobun + WebView2 + Win32 Job Object"]
        Companion["Mobile Companion (PWA 390px + Capacitor APK / Kotlin)<br/>Gate #1/#2/#3 Approval & HLS Preview"]
    end

    subgraph WatchdogPlane["1B. Windows Auto-Start Watchdog & 7-Role Router (127.0.0.1:4789)"]
        Watchdog["1StudioWatchdogDaemon (Task Scheduler)<br/>LLM Auto-Scanner · 7-Role Model Selector · Doing Journal · 3/hr Self-Heal"]
    end

    subgraph CoreServer["2. Core Backend Server (Bun 1.4+ / Express 5 / TS Strict — Zero-Trust Tunnel)"]
        API["REST API + SSE Live Progress + WebSocket<br/>Cloudflare Tunnel (Prod) · Dual-Bind 0.0.0.0/127.0.0.1 (LAN)"]
        AuthRBAC["Auth JWT / RBAC / Multi-Tenant / Supabase 6-Law RLS / Audit"]
        LegalGuard["@1studio/legal-guard (14 Hard Commercial & Security Rules)<br/>ship-safe Offline Gate · BOM & C2PA Generator"]
        AgentBrain["@1studio/agent-brain (7 Streamlined Roles)<br/>ViMax + Cold-Read + Blind Jury + Superpowers 3-Fix Breaker"]
        Compiler["@1studio/presets-engine + Prompt Compiler<br/>1,645 Presets + 115 FCML + qa4.ts + Safety Neutralizer"]
        Router["@1studio/provider-router + Dual Payments<br/>7-Dim Selector · Atomic Wallet · Paddle/LemonSqueezy + PayOS/SePay"]
        TimelineNLE["@1studio/timeline-engine + nle-exporters<br/>HyperFrames + OpenFilm Overrides + ACES 2.0 + CapCut/XML"]
        MediaEngine["HLS .m3u8 (206 Range) + R2 AWS4-HMAC-SHA256<br/>+ Local R2 Mirror + SHA-256 Dedupe"]
    end

    subgraph DataLayer["3. Persistence, Durable Queue & 3-2-1 Immutable Backup"]
        DB["SQLite WAL + Litestream (Studio)<br/>hoặc Supabase PostgreSQL 17 + RLS (SaaS) — 33 Tables"]
        Storage["Local ASCII Vault + Cloudflare R2 + Backblaze B2 (Object Lock)"]
    end

    subgraph ZeroApiKey["4A. 0-API-Key Studio Execution (Mặc Định Cho STUDIO_INTERNAL)"]
        LocalCLI["@1studio/local-cli-adapter<br/>gemini · claude · codex · ollama · gcloud ADC (stdio JSON)"]
        FlowBridge["Flow Extension Bridge (127.0.0.1:8765 — 1StudioFlowBridge)<br/>E:\1studio\TOOLS\ExtentionVideo (MV3 chrome.debugger + MCP)<br/>-> Google Flow / Veo 3 + FilmOS corpus.jsonl"]
        ChromeBridge["@1studio/browser-bridge (Visible Chrome :9222 127.0.0.1)<br/>Playwright connectOverCDP · Kling · Seedance · Higgsfield Web<br/>(Sequential 1-Job · PAUSED_NEEDS_HUMAN on 2FA/CAPTCHA)"]
    end

    subgraph CloudProviders["4B. Cloud BYOK Providers (Tùy Chọn / Chế Độ SaaS)"]
        CloudVid["Seedance 2.5 · MAGI-2 · Kling 4/3 · Veo 3.1<br/>Wan 3.0 · LTX 2.5 · FLUX 3 · Nano Banana 2"]
        CloudLLM["OpenRouter / Gemini / Claude / GPT<br/>Director · Isolated Cold-Read · Blind Jury"]
        CloudAud["Fish Audio · ElevenLabs · Remote RunPod GPU"]
    end

    subgraph LocalGPU["5. Local NVIDIA GPU Sidecars (Mode B Only — Strictly 127.0.0.1)"]
        Supervisor["Sidecar Supervisor + GPU Lease Scheduler<br/>1 Process = 1 GPU · Model Affinity · OOM Kill/Respawn"]
        Comfy["ComfyUI Headless :8188 & LightX2V :8190<br/>Wan 2.2 · LTX 2.5 · FLUX.2 Klein · SeedVR2 · FlashVSR+"]
        LoRA["ostris/ai-toolkit :8675 (DOP Enabled)"]
        LocalAud["ACE-Step 1.5 XL :8001 · CosyVoice3 / VieNeu-TTS :8002"]
        Local3D["TRELLIS.2 -> UniRig :8003 · Blender MCP v2.5 · DaVinci MCP"]
    end

    WebStudio --> API
    Desktop --> API
    Companion --> API
    WebStudio -.-> Watchdog
    Watchdog -.-> AgentBrain

    API --> AuthRBAC
    API --> LegalGuard
    API --> AgentBrain
    API --> Compiler
    API --> Router
    API --> TimelineNLE
    API --> MediaEngine

    Router --> DB
    MediaEngine --> Storage
    AgentBrain --> LocalCLI
    Router --> FlowBridge
    Router --> ChromeBridge
    Router --> CloudVid
    AgentBrain --> CloudLLM
    Router --> CloudAud

    Router --> Supervisor
    Supervisor --> Comfy
    Supervisor --> LoRA
    Supervisor --> LocalAud
    Supervisor --> Local3D
```

---

## 2. Cấu Trúc Thư Mục Monorepo Chuẩn (Kế Thừa `HBAI-Ltd/Toonflow-app` MIT)

```text
E:\1studio\PROJECTS\1studio-film-studio\
├── AGENTS.md                           # Luật vận hành 1Company V2.7.0 cấp dự án
├── package.json                        # Bun workspace root
├── electrobun.config.ts                # Cấu hình build Desktop Windows/macOS
├── apps/
│   ├── web/                            # Web Studio (Infinite Canvas + 3D Previs + Timeline) & CMS (/cms)
│   │   ├── index.html                  # Studio & Public Showcase SPA entry
│   │   ├── styles.css                  # Light-First tokens + .cms-switch + .tag-chip inline-flex (0 transition:all)
│   │   ├── cms.html                    # 10-Module Production CMS (M01..M10, 0 data-ico= in sidebar)
│   │   ├── cms.css                     # CMS Light-First left-aligned (.nav-item justify-content: flex-start)
│   │   ├── cms.js                      # CMS controller (Analytics 5-dim, Taxonomy 3-tab, #chapterStudioCard, R2/HLS)
│   │   └── src/
│   │       ├── modules/
│   │       │   ├── project-hub/        # F01: Project Wizard, 6 Archetypes, 3-Gate Tracker
│   │       │   ├── script-lab/         # F02: Causal Editor, Audience Ledger, Cold-Read, Slideshow Gate
│   │       │   ├── asset-vault/        # F03: 3-Panel Sheet, 4-Stress-Test, Spatial Anchors, LoRA Factory UI
│   │       │   ├── canvas-flow/        # F04: @vue-flow/core shallowRef, v-memo, 3-LOD, 18 Custom Nodes N01..N18
│   │       │   ├── previs-studio/      # F05: Striped Pill 3D UI, trumanMap, Motion Previs, Blender Bridge
│   │       │   ├── prompt-studio/      # F06: 1,645 Optical Picker, FCML, qa4.py Live Linter
│   │       │   ├── audio-spine/        # F08: 3-Bus Mixer, 6-Button HLS Player, Beat-Sync, Fuzz Puppy
│   │       │   ├── timeline-color/     # F09: Multi-Track Timeline, HyperFrames 124 Cards, ACES 2.0 LUT & p1 Match
│   │       │   ├── export-qc/          # F10 & F11: 2-Pass Reviewer, Blind Jury UI, Legal BOM, 5-Format Export
│   │       │   └── sidecar-manager/    # F12: Hardware Telemetry Bar, Local GPU Sidecar Controls
│   │       └── utils/
│   │           ├── videoTeardown.ts    # ENG-ERR-04 strict <video> destructor & active pool (<=3)
│   │           └── webglPool.ts        # ENG-ERR-05 Shared Offscreen Three.js WebGL Pool (<=2)
│   ├── server/                         # Core Backend API (Bun + Express 5 + TS strict)
│   │   └── src/
│   │       ├── index.ts                # Dual dynamic port bootstrapper + Job Recovery Sweeper
│   │       ├── db/                     # SQLite WAL / PG adapter + migrations + single-writer queue
│   │       ├── routes/                 # Modular routers (studio, jobs, webhooks, mcp, admin CMS M01..M10, seo)
│   │       ├── hls.ts                  # Gate G12: HLS .m3u8 generator (#EXTM3U/#EXT-X-ENDLIST) + HTTP 206 Range
│   │       ├── r2.ts                   # Gate G12: Cloudflare R2 AWS4-HMAC-SHA256 + Local R2 Mirror fallback
│   │       ├── services/
│   │       │   ├── hardwareProfile.ts  # Auto-detect Mode A vs Mode B (nvidia-smi / VRAM tier)
│   │       │   ├── sidecarSupervisor.ts# GPU Lease Manager, Model Affinity Queue, OOM Kill & Respawn
│   │       │   ├── walletLedger.ts     # Atomic Pre-Auth HOLD -> CAPTURE / RELEASE SQL engine
│   │       │   ├── safeFetch.ts        # ENG-ERR-20 SSRF IP-range & magic-bytes firewall
│   │       │   └── modelDownloader.ts  # ENG-ERR-37 IPv4 Resume + .part + SHA-256 verifier
│   │       └── workers/                # Durable Render Queue, Webhook Ingest, Media Persist & FFprobe
│   ├── desktop/                        # Electrobun Desktop App (kế thừa Toonflow apps/desktop)
│   │   ├── native/
│   │   │   ├── sidecarSupervisor.cs    # ENG-ERR-24 Win32 Job Object JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
│   │   │   ├── checkRunning.cs         # Single-Instance Named Mutex
│   │   │   └── checkWebView2.cpp       # Evergreen WebView2 check
│   │   └── src/                        # Bootstrap, protocol launcher, updater, ASCII path validator
│   └── companion/                      # F12 Mobile Companion (PWA 390x844 + Android Wrapper)
│       ├── web/                        # Mobile-first Gate #1/#2/#3 Reviewer (zero right-edge clipping)
│       └── android/                    # Kotlin Compose wrapper (com.nextai.solution.filmstudio)
├── packages/                           # Clean Modular Core Packages (100% MIT / Apache-2.0)
│   ├── shared-schema/                  # Zod schemas, Node/Port types, Error codes, API DTOs
│   ├── legal-guard/                    # 9 Hard Commercial Rules, NC/EU-Ban weight blocker, C2PA BOM generator
│   ├── local-cli-adapter/              # ENG-ERR-58: LocalCliRunner (gemini/claude/codex/ollama/gcloud ADC, stdin/ANSI strip/Zod)
│   ├── browser-bridge/                 # ENG-ERR-51..57: CdpSessionManager (127.0.0.1:9222), Site Adapter JSON, Dual Download, Human Handoff
│   ├── camera-director/                # 22 Pure Three.js files (sirioberati MIT), 137 templates, WebCodecs+Mediabunny, qa4.ts
│   ├── presets-engine/                 # 1,645 presets + is_valid_combo() + 115 FCML + 26 prompt templates + Safety Neutralizer
│   ├── provider-router/                # 7-Dim Selector, Cloud BYOK Adapters, ComfyKit $param DSL, Workflow JSON Validator
│   ├── agent-brain/                    # ViMax (Camera Tree, 3-View, VLM BestImage, RAG) + Cold-Read + Blind Jury + 3-Strike
│   ├── timeline-engine/                # HyperFrames (Apache-2.0, WAAPI/CSS), 124 Shot Cards, OpenFilm Overrides & 3-Way Merge, ACES 2.0
│   ├── nle-exporters/                  # Premiere/Resolve xmeml v4, FCPXML 1.10, CapCut/JianYing v10 (1µs), DaVinci MCP bridge
│   ├── ffmpeg/                         # Native FFmpeg wrapper (CFR, yuv420p/bt709, 2-pass loudnorm, p1 black-floor match)
│   ├── multiTenant/                    # Kế thừa Toonflow multi-tenant workspace isolation
│   └── i18n/                           # Tiếng Việt (mặc định) + English + 20 ngôn ngữ
├── patches/                            # vueFlowCore.patch, vueFlowMinimap.patch
├── scripts/
│   ├── e2e-playwright.mjs              # Real-click + DOM Geometry + Mobile 390px + CMS 10-Module + HLS/R2 E2E
│   └── verify-spec-gates.mjs           # Kiểm tra nhanh toàn bộ 14/14 Gates + ENG-ERR guardrails
└── AGENT-BAO-CAO/                      # Biên bản ký duyệt độc lập của 6 Trạm Agent
```

---

## 3. Thiết Kế Cơ Sở Dữ Liệu Hoàn Chỉnh (33 Bảng — SQLite WAL + Litestream & Supabase PostgreSQL 17 Tương Thích)

> **Quy tắc vận hành DB (`ENG-ERR-26`):** Chế độ Studio Nội bộ dùng SQLite WAL lưu tại `%LOCALAPPDATA%\1StudioFilm\data\studio.db` (100% ngoài OneDrive, `busy_timeout=5000`, Single-Writer `apps/server`). Chế độ SaaS Multi-Tenant chuyển thẳng sang PostgreSQL qua cùng tầng schema Drizzle ORM.

```sql
-- =========================================================================
-- NHÓM 1: MULTI-TENANT, AUTH, RBAC & VÍ CREDIT (M01, M07, M08, ENG-ERR-21)
-- =========================================================================

CREATE TABLE users (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,
  display_name      TEXT NOT NULL,
  role              TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','STUDIO_PRODUCER','EDITOR','MODERATOR','USER')),
  status            TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','BANNED','SUSPENDED')),
  vip_tier          TEXT NOT NULL DEFAULT 'FREE' CHECK (vip_tier IN ('FREE','CREATOR','STUDIO_PRO','ENTERPRISE')),
  vip_expires_at    TEXT,
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE workspaces (
  id                TEXT PRIMARY KEY,
  owner_user_id     TEXT NOT NULL REFERENCES users(id),
  name              TEXT NOT NULL,
  slug              TEXT NOT NULL UNIQUE,
  mode              TEXT NOT NULL DEFAULT 'STUDIO_INTERNAL' CHECK (mode IN ('STUDIO_INTERNAL','SAAS_TENANT')),
  legal_guard_mode  TEXT NOT NULL DEFAULT 'COMMERCIAL_STRICT' CHECK (legal_guard_mode IN ('COMMERCIAL_STRICT','INTERNAL_RESEARCH_ONLY')),
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE wallets (
  workspace_id      TEXT PRIMARY KEY REFERENCES workspaces(id),
  available_credits INTEGER NOT NULL DEFAULT 0 CHECK (available_credits >= 0),
  held_credits      INTEGER NOT NULL DEFAULT 0 CHECK (held_credits >= 0),
  lifetime_spent    INTEGER NOT NULL DEFAULT 0,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE credit_ledger (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT NOT NULL REFERENCES workspaces(id),
  job_id            TEXT,
  tx_type           TEXT NOT NULL CHECK (tx_type IN ('TOPUP','HOLD','CAPTURE','RELEASE','ADMIN_ADJUST','REFUND')),
  amount            INTEGER NOT NULL,
  balance_after     INTEGER NOT NULL,
  idempotency_key   TEXT UNIQUE,
  reason            TEXT NOT NULL,
  actor_user_id     TEXT REFERENCES users(id),
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT,
  actor_user_id     TEXT REFERENCES users(id),
  action            TEXT NOT NULL,
  target_type       TEXT NOT NULL,
  target_id         TEXT,
  diff_json         TEXT,
  ip_address        TEXT,
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- NHÓM 2: DỰ ÁN, TẬP PHIM, KỊCH BẢN & 3 CỔNG DUYỆT (F01, F02)
-- =========================================================================

CREATE TABLE projects (
  id                     TEXT PRIMARY KEY,
  workspace_id           TEXT NOT NULL REFERENCES workspaces(id),
  title                  TEXT NOT NULL,
  slug                   TEXT NOT NULL UNIQUE, -- ASCII slug cho SEO & thư mục đĩa
  archetype              TEXT NOT NULL CHECK (archetype IN ('SHORT_FILM','MULTI_EPISODE_SERIES','FEATURE_FILM_2H','ANIMATION_2D_3D','SAAS_COMMERCIAL_PROMO','FACELESS_SATELLITE')),
  aspect_ratio           TEXT NOT NULL DEFAULT '16:9',
  fps                    INTEGER NOT NULL DEFAULT 24 CHECK (fps IN (24,25,30)),
  color_space            TEXT NOT NULL DEFAULT 'ACES_2_0',
  budget_cap_usd         REAL NOT NULL DEFAULT 50.0,
  spent_usd              REAL NOT NULL DEFAULT 0.0,
  draft_first_enforced   INTEGER NOT NULL DEFAULT 1,
  autonomous_mode        TEXT NOT NULL DEFAULT 'MANUAL' CHECK (autonomous_mode IN ('MANUAL','AUTOPILOT_BETWEEN_GATES')),
  current_stage          TEXT NOT NULL DEFAULT 'G0' CHECK (current_stage IN ('G0','G1','G2','G3','G4','G5','G6','G7','G8','PUBLISHED')),
  gate1_status           TEXT NOT NULL DEFAULT 'PENDING' CHECK (gate1_status IN ('PENDING','WAITING_REVIEW','APPROVED','REJECTED')),
  gate2_status           TEXT NOT NULL DEFAULT 'PENDING' CHECK (gate2_status IN ('PENDING','WAITING_REVIEW','APPROVED','REJECTED')),
  gate3_status           TEXT NOT NULL DEFAULT 'PENDING' CHECK (gate3_status IN ('PENDING','WAITING_REVIEW','APPROVED','REJECTED')),
  brief_json             TEXT NOT NULL DEFAULT '{}', -- Kill Shot, Do-Not-Copy, Moodboard
  cover_asset_id         TEXT,
  is_public_showcase     INTEGER NOT NULL DEFAULT 0,
  is_featured            INTEGER NOT NULL DEFAULT 0,
  category_id            TEXT,
  story_type_id          TEXT,
  created_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE episodes (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  episode_number    INTEGER NOT NULL,
  title             TEXT NOT NULL,
  slug              TEXT NOT NULL,
  synopsis          TEXT,
  script_body       TEXT NOT NULL DEFAULT '',
  target_duration_s INTEGER NOT NULL DEFAULT 180,
  slideshow_score   REAL, -- < 4.0 để qua Gate
  cold_read_json    TEXT, -- Kết quả Cold-Read cô lập
  audio_url         TEXT, -- Gate G14: Direct audio URL cho preview/narration
  hls_url           TEXT, -- Gate G12 & G14: HLS .m3u8 master playlist
  is_paid           INTEGER NOT NULL DEFAULT 0,
  coin_price        INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'DRAFT',
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(project_id, episode_number)
);

CREATE TABLE audience_ledgers (
  id                TEXT PRIMARY KEY,
  episode_id        TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  scene_index       INTEGER NOT NULL,
  entry_state_json  TEXT NOT NULL, -- [ENTRY_STATE]
  exit_state_json   TEXT NOT NULL, -- [EXIT_STATE]
  audience_knows    TEXT NOT NULL,
  character_knows   TEXT NOT NULL,
  hidden_facts      TEXT NOT NULL,
  logic_flags_json  TEXT NOT NULL DEFAULT '[]' -- Obvious Alternative / Replacement Test alerts
);

-- =========================================================================
-- NHÓM 3: KHO TÀI SẢN 4 TẦNG, BIẾN THỂ & LORA FACTORY (F03)
-- =========================================================================

CREATE TABLE assets (
  id                              TEXT PRIMARY KEY,
  project_id                      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  asset_type                      TEXT NOT NULL CHECK (asset_type IN ('CHARACTER','LOCATION','PROP','LOOKDEV','VOICE','MUSIC_MOTIF')),
  name                            TEXT NOT NULL,
  mention_handle                  TEXT NOT NULL, -- VD: @Minh, @QuanCaPheCu
  description                     TEXT NOT NULL DEFAULT '',
  canonical_media_ids             TEXT NOT NULL DEFAULT '[]', -- Ảnh chuẩn chính / Hero Props / Lookdev
  turnaround_360_media_ids        TEXT NOT NULL DEFAULT '[]', -- ENG-ERR-87: Bộ ảnh xoay 360° (Front/3-4/Side/Back) cho CHARACTER
  expressions_media_ids           TEXT NOT NULL DEFAULT '[]', -- ENG-ERR-87: Bộ ảnh khuôn mặt & 6-8 cảm xúc cho CHARACTER
  wardrobe_footwear_props_ids     TEXT NOT NULL DEFAULT '[]', -- ENG-ERR-87: Bộ quần áo, giày dép, phụ kiện rời cho CHARACTER
  location_angles_json            TEXT NOT NULL DEFAULT '{}', -- ENG-ERR-87: {establishing_3_4, reverse_180, side_left_right, high_angle, detail_closeup} cho LOCATION
  spatial_anchors_json            TEXT NOT NULL DEFAULT '[]', -- >= 3 điểm neo không gian cho LOCATION
  stress_test_json                TEXT,                       -- Kết quả 4-Stress-Test (Khóc/Cười/Nói/Nghe máy)
  stress_test_passed              INTEGER NOT NULL DEFAULT 0,
  voice_config_json               TEXT,                       -- Engine (VieNeu/CosyVoice3/Fish) + Voice ID
  lora_path                       TEXT,                       -- Đường dẫn .safetensors đã duyệt
  lora_trigger_word               TEXT,
  consent_record_json             TEXT,                       -- Cam kết bản quyền khuôn mặt/giọng người thật
  is_locked                       INTEGER NOT NULL DEFAULT 0, -- Chỉ bật 1 sau khi đủ gói bắt buộc của loại asset này
  created_at                      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(project_id, mention_handle)
);

CREATE TABLE asset_variants (
  id                TEXT PRIMARY KEY,
  parent_asset_id   TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  variant_name      TEXT NOT NULL, -- VD: "Áo mưa rách vai"
  diff_prompt       TEXT NOT NULL, -- Kế thừa DNA bản gốc, chỉ lưu phần khác biệt
  media_ids_json    TEXT NOT NULL DEFAULT '[]',
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE lora_jobs (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT NOT NULL REFERENCES workspaces(id),
  asset_id          TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  target_base_model TEXT NOT NULL, -- flux2_klein_4b | wan22_i2v | ltx25 | z_image_turbo
  dop_enabled       INTEGER NOT NULL DEFAULT 1, -- Bắt buộc bật DOP chống chảy mặt
  dataset_dir       TEXT NOT NULL,
  steps_total       INTEGER NOT NULL DEFAULT 1500,
  steps_done        INTEGER NOT NULL DEFAULT 0,
  loss_history_json TEXT NOT NULL DEFAULT '[]',
  sample_images_json TEXT NOT NULL DEFAULT '[]',
  output_lora_path  TEXT,
  status            TEXT NOT NULL DEFAULT 'QUEUED',
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- NHÓM 4: INFINITE CANVAS GRAPH, SHOT, PROMPT VERSIONING & TAKES (F04..F07)
-- =========================================================================

CREATE TABLE canvas_graphs (
  id                TEXT PRIMARY KEY,
  episode_id        TEXT NOT NULL UNIQUE REFERENCES episodes(id) ON DELETE CASCADE,
  viewport_json     TEXT NOT NULL DEFAULT '{"x":0,"y":0,"zoom":1}',
  revision          INTEGER NOT NULL DEFAULT 1,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE canvas_nodes (
  id                TEXT PRIMARY KEY,
  graph_id          TEXT NOT NULL REFERENCES canvas_graphs(id) ON DELETE CASCADE,
  node_type         TEXT NOT NULL CHECK (node_type IN ('N01','N02','N03','N04','N05','N06','N07','N08','N09','N10','N11','N12','N13','N14','N15','N16','N17','N18')),
  label             TEXT NOT NULL,
  pos_x             REAL NOT NULL,
  pos_y             REAL NOT NULL,
  data_json         TEXT NOT NULL DEFAULT '{}', -- Nhẹ: chỉ chứa UUID media, KHÔNG chứa base64 (ENG-ERR-01)
  status            TEXT NOT NULL DEFAULT 'IDLE',
  version           INTEGER NOT NULL DEFAULT 1,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE canvas_edges (
  id                TEXT PRIMARY KEY,
  graph_id          TEXT NOT NULL REFERENCES canvas_graphs(id) ON DELETE CASCADE,
  source_node_id    TEXT NOT NULL REFERENCES canvas_nodes(id) ON DELETE CASCADE,
  source_port       TEXT NOT NULL,
  target_node_id    TEXT NOT NULL REFERENCES canvas_nodes(id) ON DELETE CASCADE,
  target_port       TEXT NOT NULL,
  port_type         TEXT NOT NULL
);

CREATE TABLE prompt_versions (
  id                TEXT PRIMARY KEY,
  node_id           TEXT NOT NULL REFERENCES canvas_nodes(id) ON DELETE CASCADE,
  version_num       INTEGER NOT NULL,
  raw_prompt        TEXT NOT NULL,
  compiled_prompt   TEXT NOT NULL,
  target_model      TEXT NOT NULL,
  diff_summary      TEXT NOT NULL, -- Tóm tắt thay đổi 1 dòng (Toonflow)
  qa4_report_json   TEXT,          -- Kết quả lint Q0..Q11 + 20-Taboo
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE media_files (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT NOT NULL REFERENCES workspaces(id),
  project_id        TEXT REFERENCES projects(id) ON DELETE SET NULL,
  sha256_hash       TEXT NOT NULL, -- Content-Addressable Deduplication
  media_kind        TEXT NOT NULL CHECK (media_kind IN ('IMAGE','VIDEO','AUDIO','HLS_PLAYLIST','LORA','LUT','NLE_EXPORT','THREE_PREVIS')),
  mime_type         TEXT NOT NULL,
  byte_size         INTEGER NOT NULL,
  local_ascii_path  TEXT NOT NULL, -- 100% ASCII path (ENG-ERR-27)
  r2_object_key     TEXT,          -- Cloudflare R2 key nếu đã sync
  hls_master_path   TEXT,          -- Đường dẫn .m3u8 (G12)
  width             INTEGER,
  height            INTEGER,
  duration_ms       INTEGER,
  fps               REAL,
  is_failed_readonly INTEGER NOT NULL DEFAULT 0, -- Luật Failed-Image = Read-Only!
  ffprobe_json      TEXT,
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_media_sha256 ON media_files(workspace_id, sha256_hash);

CREATE TABLE takes (
  id                TEXT PRIMARY KEY,
  node_id           TEXT NOT NULL REFERENCES canvas_nodes(id) ON DELETE CASCADE,
  job_id            TEXT NOT NULL,
  take_number       INTEGER NOT NULL,
  tier              TEXT NOT NULL CHECK (tier IN ('DRAFT_480P','FINAL_1080P','UPSCALE_4K')),
  media_file_id     TEXT REFERENCES media_files(id),
  provider_id       TEXT NOT NULL,
  model_id          TEXT NOT NULL,
  cost_usd          REAL NOT NULL DEFAULT 0,
  vlm_score         REAL,
  failure_symptom   TEXT,          -- Ghi triệu chứng phục vụ Luật 3 Cú Trượt
  fix_level         TEXT,          -- L1..L7
  is_selected       INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- NHÓM 5: DURABLE RENDER JOBS & WEBHOOK DEDUP (ENG-ERR-16..19)
-- =========================================================================

CREATE TABLE render_jobs (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT NOT NULL REFERENCES workspaces(id),
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  node_id           TEXT REFERENCES canvas_nodes(id) ON DELETE SET NULL,
  idempotency_key   TEXT NOT NULL,
  job_kind          TEXT NOT NULL CHECK (job_kind IN ('IMAGE','VIDEO','AUDIO_TTS','AUDIO_MUSIC','AUDIO_SFX','LIPSYNC','UPSCALE','VFX','PREVIS_BLENDER','HYPERFRAMES','MASTER_EXPORT')),
  provider_id       TEXT NOT NULL,
  model_id          TEXT NOT NULL,
  execution_target  TEXT NOT NULL CHECK (execution_target IN ('LOCAL_CLI','CHROME_CDP_ASSISTED','LOCAL_GPU','LOCAL_CPU','CLOUD_BYOK','REMOTE_GPU')),
  payload_json      TEXT NOT NULL,
  estimated_credits INTEGER NOT NULL DEFAULT 0,
  actual_credits    INTEGER NOT NULL DEFAULT 0,
  external_job_id   TEXT,
  status            TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PREAUTH_HELD','SUBMITTED','PROCESSING','PAUSED_NEEDS_HUMAN','DOWNLOADING','COMPLETED','FAILED','CANCELLED')),
  progress_pct      INTEGER NOT NULL DEFAULT 0,
  retry_count       INTEGER NOT NULL DEFAULT 0,
  error_code        TEXT,
  error_message     TEXT,
  result_media_id   TEXT REFERENCES media_files(id),
  confirmed_spend   INTEGER NOT NULL DEFAULT 0, -- _confirmed: true guard
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workspace_id, idempotency_key)
);
CREATE INDEX idx_jobs_recovery ON render_jobs(status, updated_at);

CREATE TABLE webhook_events (
  event_id          TEXT PRIMARY KEY, -- Deduplication key (ENG-ERR-17)
  provider_id       TEXT NOT NULL,
  signature_valid   INTEGER NOT NULL,
  payload_json      TEXT NOT NULL,
  processed_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE browser_bridge_adapters (
  id                TEXT PRIMARY KEY, -- VD: google_flow_veo3, kling_web, seedance_web, higgsfield_web
  display_name      TEXT NOT NULL,
  base_url          TEXT NOT NULL,
  selectors_json    TEXT NOT NULL,    -- ARIA/Role selectors + login/captcha detection rules (chỉnh nhanh 2 phút)
  min_delay_ms      INTEGER NOT NULL DEFAULT 12000,
  is_enabled        INTEGER NOT NULL DEFAULT 1,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- NHÓM 6: TIMELINE, HUMAN OVERRIDES, QC JURY & LEGAL AUDIT (F09..F11)
-- =========================================================================

CREATE TABLE timeline_manifests (
  episode_id        TEXT PRIMARY KEY REFERENCES episodes(id) ON DELETE CASCADE,
  base_manifest_json TEXT NOT NULL DEFAULT '{}', -- Do AI sinh
  aces_lut_id       TEXT,
  black_floor_p1    REAL,
  revision          INTEGER NOT NULL DEFAULT 1,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE timeline_overrides (
  id                TEXT PRIMARY KEY,
  episode_id        TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  target_path       TEXT NOT NULL, -- JSON Pointer (VD: /tracks/V1/clips/shot_14/trimInMs)
  value_json        TEXT NOT NULL,
  is_locked         INTEGER NOT NULL DEFAULT 1, -- Bảo vệ tuyệt đối khỏi AI ghi đè (ENG-ERR-38)
  updated_by        TEXT REFERENCES users(id),
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(episode_id, target_path)
);

CREATE TABLE qc_jury_reviews (
  id                TEXT PRIMARY KEY,
  episode_id        TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  review_kind       TEXT NOT NULL CHECK (review_kind IN ('COLD_READ','BLIND_JURY_R1','BLIND_JURY_R2','HUMAN_2PASS')),
  isolated_session  INTEGER NOT NULL DEFAULT 1, -- 0 lịch sử vòng trước
  scores_json       TEXT NOT NULL,
  overall_score     REAL,
  issues_json       TEXT NOT NULL DEFAULT '[]', -- Timecode-anchored defect pins
  verdict           TEXT NOT NULL CHECK (verdict IN ('PASS','FIX_REQUIRED','REJECT')),
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE license_audits (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  guard_mode        TEXT NOT NULL,
  bom_json          TEXT NOT NULL, -- Bill of Materials 100% model/weight/audio đã dùng
  violations_count  INTEGER NOT NULL DEFAULT 0,
  disclosure_json   TEXT NOT NULL, -- C2PA + YouTube/TikTok AI Disclosure checklist
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- NHÓM 7: 10-MODULE CMS TAXONOMY, MERCHANDISING, MODERATION & CONFIG (M05..M10)
-- =========================================================================

CREATE TABLE cms_categories (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE cms_story_types (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  is_active   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE cms_tags (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  usage_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cms_merchandising_slots (
  id          TEXT PRIMARY KEY,
  slot_key    TEXT NOT NULL UNIQUE, -- HERO_BANNER_1, FEATURED_TEMPLATES, RANKING_PIN
  title       TEXT NOT NULL,
  items_json  TEXT NOT NULL DEFAULT '[]',
  is_enabled  INTEGER NOT NULL DEFAULT 1,
  updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cms_moderation_reports (
  id          TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES users(id),
  target_type TEXT NOT NULL,
  target_id   TEXT NOT NULL,
  reason      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','DISMISSED')),
  resolution  TEXT,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE system_configs (
  config_key        TEXT PRIMARY KEY,
  value_encrypted   TEXT NOT NULL, -- Mã hóa AES-256-GCM cho secrets (ENG-ERR-23)
  is_secret         INTEGER NOT NULL DEFAULT 0,
  updated_by        TEXT REFERENCES users(id),
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================================
-- NHÓM 8: 7-ROLE DYNAMIC MODEL ROUTER, WATCHDOG JOURNAL & DUAL PAYMENTS (F13, F14, M08)
-- =========================================================================

CREATE TABLE studio_role_configs (
  role_id           TEXT PRIMARY KEY, -- ceo-orchestrator | architect-researcher | design-director | backend-cms-devops | frontend-mobile-game | qa-verifier-fixer | security-legal-auditor
  station           TEXT NOT NULL,
  title             TEXT NOT NULL,
  primary_model     TEXT NOT NULL,
  fallback_model    TEXT NOT NULL,
  thinking_level    TEXT NOT NULL DEFAULT 'high',
  skills_json       TEXT NOT NULL DEFAULT '[]',
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE watchdog_doing_journal (
  task_id           TEXT PRIMARY KEY,
  project_id        TEXT REFERENCES projects(id) ON DELETE SET NULL,
  role_id           TEXT NOT NULL,
  model_id          TEXT NOT NULL,
  owner_pid         INTEGER,
  status            TEXT NOT NULL CHECK (status IN ('IN_PROGRESS','READY_TO_RESUME','COMPLETED','NEEDS_HUMAN_CIRCUIT_OPEN')),
  done_steps_json   TEXT NOT NULL DEFAULT '[]',
  current_step      TEXT,
  pending_steps_json TEXT NOT NULL DEFAULT '[]',
  invariants_json   TEXT NOT NULL DEFAULT '[]',
  resume_packet_path TEXT,
  recovery_count    INTEGER NOT NULL DEFAULT 0,
  last_heartbeat_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payment_orders (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT NOT NULL REFERENCES workspaces(id),
  user_id           TEXT NOT NULL REFERENCES users(id),
  gateway           TEXT NOT NULL CHECK (gateway IN ('PADDLE','LEMONSQUEEZY','STRIPE','PAYOS_VIETQR','SEPAY_VIETQR','PLAY_BILLING','APP_STORE')),
  order_code        TEXT NOT NULL UNIQUE, -- Mã đơn khóa cứng trong Dynamic VietQR / Checkout
  currency          TEXT NOT NULL CHECK (currency IN ('VND','USD','EUR')),
  amount_minor      INTEGER NOT NULL,     -- VND nguyên hoặc USD cents
  credits_granted   INTEGER NOT NULL DEFAULT 0,
  vip_tier_granted  TEXT,
  status            TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','FAILED','REFUNDED','DISPUTED')),
  external_tx_id    TEXT,
  reconciled_at     TEXT,
  client_ip         TEXT,                 -- Phục vụ hồ sơ chống Chargeback (ENG-ERR-81)
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payment_webhook_events (
  event_id          TEXT PRIMARY KEY,     -- Deduplication khóa cứng chống cộng trùng tiền (ENG-ERR-78)
  gateway           TEXT NOT NULL,
  event_type        TEXT NOT NULL,
  event_timestamp   INTEGER NOT NULL,     -- Chống Out-of-Order ghi đè trạng thái mới bằng sự kiện cũ
  signature_valid   INTEGER NOT NULL,
  payload_json      TEXT NOT NULL,
  processed_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### 3.1. Chuẩn Bảo Mật Supabase PostgreSQL 17 RLS (`ENG-ERR-82` — Khi Bật Chế Độ SaaS)
```sql
-- Áp dụng bắt buộc cho 100% bảng trong schema public (ví dụ: projects & payment_orders)
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_projects_workspace_id ON projects(workspace_id);

CREATE POLICY "tenant_isolation_select" ON projects
  FOR SELECT USING (
    workspace_id IN (SELECT id FROM workspaces WHERE owner_user_id = (SELECT auth.uid()))
  );

CREATE POLICY "tenant_isolation_write" ON projects
  FOR ALL
  USING (workspace_id IN (SELECT id FROM workspaces WHERE owner_user_id = (SELECT auth.uid())))
  WITH CHECK (workspace_id IN (SELECT id FROM workspaces WHERE owner_user_id = (SELECT auth.uid())));
-- Lưu ý: Bọc (SELECT auth.uid()) để Postgres initPlan cache 1 lần/query; mọi VIEW dùng WITH (security_invoker = on); cấm tin raw_user_meta_data!
```

---

## 4. Hợp Đồng API REST, SSE, WebSocket & MCP (`OpenAPI 3.1 Summary`)

### 4.1. System, Hardware, 0-API-Key Bridge & Sidecar Control
- `GET /api/v1/system/hardware-profile` → Trả `{ mode: 'MODE_A_CLOUD_CLI' | 'MODE_B_NVIDIA_GPU', gpus: [{ name, vramTotalMb, vramFreeMb, tempC }], sidecars: [{ id, port, status, loadedModel, cooldownSec }] }`.
- `GET /api/v1/system/llm-catalog` & `POST /api/v1/system/llm-catalog/rescan` → Đồng bộ trực tiếp với Watchdog `http://127.0.0.1:4789/api/v1/catalog` quét live CLI Agents, Ollama, LM Studio, GPU & Chrome CDP.
- `GET /api/v1/system/roles` & `PUT /api/v1/system/roles/:roleId/model` → Quản lý **7 Vai Trò Tinh Gọn** (`primaryModel`, `fallbackModel`, `thinking`, auto-failover `quota-cooldown.json`).
- `GET /api/v1/system/watchdog/journal` · `POST /api/v1/system/watchdog/recover` → Theo dõi `Doing/Done/Pending` và kích hoạt khôi phục `resume-packet-*.md` sau sự cố mất điện.
- `GET /api/v1/system/cli-providers` & `POST /api/v1/system/cli-providers/test` → Tự phát hiện & kiểm tra sống các CLI đã đăng nhập (`antigravity`, `codex`, `claude`, `gemini`, `ollama`, `gcloud`).
- `GET /api/v1/system/flow-bridge/health` & `POST /api/v1/system/flow-bridge/push` → Chuyển tiếp trực tiếp tới cầu nối sẵn **`http://127.0.0.1:8765`** (`E:\1studio\TOOLS\ExtentionVideo\bridge\flow-bridge.js`, Task Scheduler `1StudioFlowBridge`, ghi corpus về `E:\1studio\TOOLS\FilmOS\Docs\superpowers\research\corpus\corpus.jsonl`) để đẩy batch `SHOT_001..N` vào Google Flow/Veo 3 qua Chrome Extension MV3 (`chrome.debugger` trusted input).
- `POST /api/v1/system/chrome-bridge/launch` → Mở Chrome thật với cờ khóa cứng `127.0.0.1:9222` + `--user-data-dir="E:\1StudioData\chrome-profile"` (chỉ cho phép khi `APP_MODE === 'studio_internal'`, từ chối `403` trên SaaS).
- `GET /api/v1/system/chrome-bridge/status` → Trả trạng thái kết nối CDP, danh sách tab đã mở, trạng thái đăng nhập từng hãng (`READY | NOT_LOGGED_IN | PAUSED_NEEDS_HUMAN`).
- `POST /api/v1/system/chrome-bridge/jobs/:jobId/resume` → Chủ tịch bấm sau khi hoàn tất đăng nhập / 2FA / CAPTCHA trực tiếp trên cửa sổ Chrome để job tiếp tục chạy.
- `GET/PUT /api/v1/system/chrome-bridge/adapters/:adapterId` → Xem/cập nhật nhanh cấu hình ARIA/Role selector cho Google Flow / Kling / Seedance Web mà không cần build lại app.
- `POST /api/v1/system/sidecars/:id/start|stop|restart|unload-vram` → Điều khiển tiến trình sidecar qua Supervisor.
- `POST /api/v1/system/models/download` → Kích hoạt tải model Hugging Face (IPv4 resume + `.part` + SHA-256) kèm kiểm duyệt trước bằng `@1studio/legal-guard` (trả `403 LICENSE_BLOCKED` nếu nằm trong danh sách cấm NC/EU-Ban!).

### 4.2. Studio Core (`F01 → F12`)
- `POST/GET/PATCH/DELETE /api/v1/projects` & `/api/v1/projects/:id/episodes`
- `POST /api/v1/episodes/:id/script/audit` → Chạy `Audience-Knowledge Ledger` + `Obvious Alternative` + `Replacement Test` + `Slideshow Risk Gate`.
- `POST /api/v1/episodes/:id/script/cold-read` → Chạy phiên đọc lạnh cô lập 100% (`ENG-ERR-40`).
- `POST /api/v1/projects/:id/gates/:gateNum/decide` → Duyệt/Từ chối Cổng `#1`, `#2`, `#3` (hỗ trợ cả Desktop lẫn Mobile Companion!).
- `POST /api/v1/projects/:id/assets` & `POST /api/v1/assets/:id/stress-test` & `POST /api/v1/assets/:id/lora-train`
- `GET/PUT /api/v1/episodes/:id/canvas` → Đọc/lưu graph (có `revision` optimistic lock + DAG cycle validation).
- `POST /api/v1/prompts/compile-and-lint` → Chạy `@1studio/presets-engine` (`is_valid_combo`) + `qa4.ts` (`Q0–Q11`) + 20-Taboo + Safety Neutralizer.
- `POST /api/v1/jobs/generate` *(Bắt buộc header `Idempotency-Key` + body `_confirmed: true` nếu tốn phí)* → Chạy Atomic Pre-Auth Wallet → Đẩy vào Durable Queue (tối đa `<= 4` batch/request).
- `GET /api/v1/jobs/stream` *(Server-Sent Events)* → Đẩy tiến độ `%`, trạng thái VRAM, preview LoRA real-time.
- `POST /api/v1/webhooks/:providerId` → Verify HMAC-SHA256 → Dedupe `webhook_events` → Ack `200 OK < 100ms` → Background Download & Persist.
- `GET/PUT /api/v1/episodes/:id/timeline` & `POST /api/v1/episodes/:id/timeline/overrides` & `POST /api/v1/episodes/:id/timeline/merge` → `openfilm` 3-Way Semantic Merge.
- `POST /api/v1/episodes/:id/export` → Chọn `MP4_MASTER` | `XMEML_V4` | `FCPXML_1_10` | `CAPCUT_V10` | `DAVINCI_LIVE_MCP`.
- `POST /api/v1/episodes/:id/qc/blind-jury` & `GET /api/v1/projects/:id/legal-bom`

### 4.3. Media Streaming, HLS & SEO Public (`G12`, `G13`)
- `GET /api/v1/audio/stream/:mediaId` & `/api/v1/media/:mediaId/stream` → Hỗ trợ `Accept-Ranges: bytes` và HTTP `206 Partial Content`.
- `GET /api/v1/hls/:mediaId/master.m3u8` → `Content-Type: application/vnd.apple.mpegurl`, chứa `#EXTM3U` và `#EXT-X-ENDLIST`.
- `GET /showcase/:slug` (và `/novel/:slug` alias tương thích chuẩn gate) → Inline SEO SSR/hydration kèm `application/ld+json`, `rel="canonical"`, 0 popup modal.
- `GET /sitemap.xml` & `GET /robots.txt` → Động 100% từ danh sách Showcase/Templates công khai.

### 4.4. Admin CMS 10 Phân Hệ (`M01 → M10`, Gates `G04`, `G11`, `G12`, `G14`)
- `POST /api/v1/admin/auth/login` · `GET /api/v1/admin/audit-logs` (`M01`)
- `GET /api/v1/admin/analytics?range=7d|30d|all` → Trả đủ 8 KPI + `funnel`, `genreBreakdown`, `platformBreakdown`, `retention`, `audioAnalytics` + `GET /api/v1/admin/analytics/export?format=csv|json` (`M02`, `G11`)
- `GET/POST/PATCH/DELETE /api/v1/admin/projects` (Catalog CRUD + Bulk + SEO `slug`) (`M03`, `G13`)
- `PUT /api/v1/admin/episodes/:id/studio` & `POST /api/v1/admin/audio/transcode-hls` (Lưu bền vững `audioUrl` + `hlsUrl` cho `#chapterStudioCard`) (`M04`, `G12`, `G14`)
- Full 3-Layer Taxonomy CRUD (`M05`, `G14`):
  - `GET/POST/PATCH/DELETE /api/v1/admin/categories`
  - `GET/POST/PATCH/DELETE /api/v1/admin/story-types`
  - `GET/POST/PATCH/DELETE /api/v1/admin/tags`
- `GET/PUT /api/v1/admin/merchandising` (`M06`)
- `GET /api/v1/admin/users` · `POST /api/v1/admin/users/:id/wallet-adjust` · `PATCH /api/v1/admin/users/:id/vip` (`M07`)
- `GET/POST/PATCH /api/v1/admin/plans` · `GET /api/v1/admin/billing/reconcile` · `GET /api/v1/admin/billing/chargeback-evidence/:orderId` (`M08`, `F14`)
- `POST /api/v1/payments/vietqr/create` · `GET /api/v1/payments/vietqr/:orderCode/status` (PayOS Dynamic VietQR + Polling dự phòng) · `POST /api/v1/payments/mor/checkout` (Paddle / LemonSqueezy) · `POST /api/v1/webhooks/payos|sepay|paddle|stripe` (HMAC + `payment_webhook_events` idempotency) (`F14`)
- `GET/PATCH /api/v1/admin/moderation/reports` · `GET /api/v1/admin/legal/audits` · `POST /api/v1/admin/security/ship-safe-scan` (`M09`)
- `GET/DELETE /api/v1/admin/media` · `POST /api/v1/admin/media/purge-orphans` · `GET/PUT/POST /api/v1/admin/r2/config|test|sync` · `GET/POST /api/v1/admin/backups/status|trigger` (3-2-1 Litestream/R2/B2) · `GET/PUT /api/v1/admin/config` (`M10`, `G12`, `F14`)

### 4.5. Chuẩn Microservice Python AI Sidecar (`FastAPI 2026` — `ENG-ERR-83`)
- Mọi dịch vụ phụ trợ Python (`ACE-Step`, `CosyVoice3`, `VieNeu-TTS`, `TRELLIS.2`, `LoRA Wrapper`) tuân thủ `fastapi-2026-1studio`: Python `>= 3.11`, **bắt buộc** set `max_body_size` & `form_limits` trên mọi endpoint upload media, dùng native `EventSourceResponse` cho tiến độ SSE, bật `FASTAPI_OTEL_AUTO_CONFIGURE=true`, dùng `def` thường cho hàm sync I/O/PyTorch (không chặn asyncio event loop), và cấm `ORJSONResponse` đã deprecated.

---

## 5. Hợp Đồng TypeScript Cốt Lõi (Để Mọi Agent Code Khớp 100%)

### 5.1. Provider Adapter Interface (`packages/provider-router/src/types.ts`)
```ts
export type ProviderLicenseTier =
  | 'LOCAL_CLI_AUTHENTICATED'  // 0-API-Key: gemini / claude / codex / ollama / gcloud ADC
  | 'CHROME_CDP_INTERNAL_ONLY' // 0-API-Key: Chrome thật :9222 (CHỈ bật khi STUDIO_INTERNAL, cấm SaaS!)
  | 'COMMERCIAL_API'           // API trả phí chính hãng (Veo 3.1, Seedance 2.5, Kling 4, MAGI-2, FLUX 3...)
  | 'APACHE_MIT_LOCAL'         // Weights mở thương mại 100% (Wan 2.2, FLUX.2 Klein, ACE-Step 1.5, CosyVoice3, VieNeu-TTS...)
  | 'LTX_COMMUNITY_10M'        // Miễn phí < $10M/năm, cấm tắt watermark, cấm cạnh tranh LTX Studio
  | 'BLOCKED_NC_OR_EU_BAN';    // BỊ CHẶN CỨNG bởi @1studio/legal-guard khi COMMERCIAL_STRICT

export interface BrowserSiteAdapterConfig {
  id: 'google_flow_veo3' | 'kling_web' | 'seedance_web' | 'higgsfield_web' | string;
  baseUrl: string;
  promptInputRoleOrSelector: string;  // Ưu tiên ARIA role / placeholder
  fileInputSelector: string;          // Ưu tiên trực tiếp input[type="file"] (ENG-ERR-52)
  generateButtonRoleOrName: string;
  downloadButtonRoleOrName: string;
  humanVerificationUrlPatterns: string[]; // VD: ['accounts.google.com', 'challenge'] -> PAUSED_NEEDS_HUMAN
  minCooldownBetweenJobsMs: number;   // Mặc định 12000ms nhịp tự nhiên
}

export interface VideoGenerationRequest {
  idempotencyKey: string;
  projectId: string;
  nodeId: string;
  tier: 'DRAFT_480P' | 'FINAL_1080P';
  prompt: string;
  negativePrompt?: string;
  durationSec: number;
  aspectRatio: '16:9' | '9:16' | '2.39:1' | '4:3' | '1:1';
  fps: 24 | 25 | 30;
  startFrameAssetId?: string;
  endFrameAssetId?: string;
  previsVideoAssetId?: string;    // Striped Pill MP4 (< 28.92s)
  referenceAssetIds?: string[];   // Character / Location sheets
  audioStemAssetId?: string;
  loraWeights?: Array<{ path: string; strength: number; trigger: string }>;
  seed?: number;
  _confirmed: boolean;            // Bắt buộc true nếu estimatedCostUsd > 0
}

export interface ProviderAdapter {
  readonly id: string;
  readonly licenseTier: ProviderLicenseTier;
  readonly capabilities: {
    supportsPrevisVideo: boolean;
    supportsStartEndFrame: boolean;
    supportsNativeAudio: boolean;
    supportsLoRA: boolean;
    maxDurationSec: number;
    requiresEvenDurationAt1080p?: boolean;
    maxReferenceVideoSec?: number; // VD: 28.92 cho Seedance 2.5
  };
  estimateCostUsd(req: VideoGenerationRequest): number;
  validateRequest(req: VideoGenerationRequest): { ok: boolean; errors: string[] };
  submit(req: VideoGenerationRequest): Promise<{ externalJobId: string }>;
  poll(externalJobId: string): Promise<{
    status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
    progressPct: number;
    temporaryMediaUrl?: string;
    errorCode?: string;
    errorMessage?: string;
  }>;
  cancel?(externalJobId: string): Promise<void>;
}
```

### 5.2. Hợp Đồng Typed Node Graph (`packages/shared-schema/src/canvas.ts`)
```ts
export type PortType =
  | 'SCRIPT'
  | 'SHOT_SPEC'
  | 'CHARACTER_SHEET'
  | 'LOCATION_SHEET'
  | 'OPTICAL_CONFIG'
  | 'PREVIS_VIDEO'
  | 'DEPTH_PASS'
  | 'COMPILED_PROMPT'
  | 'IMAGE_FRAME'
  | 'VIDEO_CLIP'
  | 'AUDIO_STEM'
  | 'BEAT_MAP'
  | 'TIMELINE_TRACK';

export interface StudioNode {
  id: string;
  type: 'N01'|'N02'|'N03'|'N04'|'N05'|'N06'|'N07'|'N08'|'N09'|'N10'|'N11'|'N12'|'N13'|'N14'|'N15'|'N16'|'N17'|'N18';
  position: { x: number; y: number };
  data: {
    label: string;
    version: number;
    status: 'IDLE' | 'LINT_ERROR' | 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'NEEDS_HUMAN';
    previewAssetId?: string;  // UUID ngắn — CẤM lưu base64 trong node (ENG-ERR-01)
    selectedTakeId?: string;
    retryCount?: number;      // Phục vụ Luật 3 Cú Trượt
    params: Record<string, unknown>;
  };
}
```

### 5.3. Chuẩn Lưu Trữ & Đồng Bộ Cloudflare R2 + Local Mirror (`Gate G12`)
- **Cấu trúc đường dẫn vật lý 100% ASCII (`ENG-ERR-27`):**
  ```text
  <DATA_ROOT>/                      # Mặc định: E:\1StudioData\ hoặc %LOCALAPPDATA%\1StudioFilm\
  ├── data/studio.db                # SQLite WAL (+ studio.db-wal / -shm — ngoài OneDrive!)
  ├── backups/studio_YYYYMMDD.db    # Rolling 7 bản tự động
  ├── media/sha256/<2-char>/<hash>.<ext>   # Content-Addressable Storage (0 file trùng)
  ├── hls/<mediaId>/master.m3u8     # Segment .ts + #EXTM3U / #EXT-X-ENDLIST
  ├── r2-mirror/                    # Local R2 Mirror fallback khi chạy offline/chưa điền R2 key
  ├── loras/<projectSlug>/<assetSlug>.safetensors
  └── exports/<projectSlug>/<episodeSlug>_<timestamp>/  # MP4 + xmeml + FCPXML + CapCut Draft
  ```
- **Chữ ký R2:** Dùng `AWS4-HMAC-SHA256` nguyên bản (không phụ thuộc SDK nặng lỗi phiên bản), hỗ trợ nút **Test Connection** & **Sync All Media to R2** trong `M10`.
