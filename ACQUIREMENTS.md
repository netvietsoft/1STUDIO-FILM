# ACQUIREMENTS.md

> Canonical distilled project knowledge của toàn dự án theo **Development Workspace Standard V2.1.2 (Mục 57.4 & 57.12)**.
> Chỉ lưu kiến thức, nguyên tắc và giải pháp đã kiểm chứng có giá trị tái sử dụng xuyên task.

## Index

| ID | Status | Category | Component | Summary | Updated | Owner |
|---|---|---|---|---|---|---|
| ACQ-20261124-001 | STANDARD | PROCESS | orchestrator/ao-cli | Cấu hình `ao` chuẩn Windows: `--kind worker` cho Cron, auto-detect harness (`agy`), check `state=="ready"` | 2026-11-24 | agent-0-orchestrator |
| ACQ-20261124-002 | STANDARD | ARCHITECTURE | nextai/reconstruction | Chuẩn hóa NextAI Brand + phân loại AdMob Test Keys + Backend port `3002..10000` tránh `:3001` của AO | 2026-11-24 | agent-1-architect |
| ACQ-20261124-003 | STANDARD | INFRASTRUCTURE | scripts/verification | Dùng Node.js (v20+) zero-dependency cho toàn bộ script verify/tools của workspace | 2026-11-24 | agent-10-devops |
| ACQ-20261126-004 | STANDARD | DESIGN | web/visual-microcraft | Ma trận Micro-Craft chuẩn app $10M+/tháng: hairline `2px`, scrubber `3px/4px` + `12px` thumb, framed reading sheet, cover `3:4`, mobile `390px` zero-clipping | 2026-11-26 | agent-11-designer |
| ACQ-20261126-005 | STANDARD | ARCHITECTURE | web-backend/seo-routing | Kiến trúc Inline SEO Slug (`/novel/:slug`, `/chapter-:n`, `/category/:slug`), server-injected meta/JSON-LD/canonical, `/sitemap.xml` & `pushState` — 0 popup modal | 2026-11-26 | agent-1-architect |
| ACQ-20261126-006 | STANDARD | ARCHITECTURE | cms/full-workspace | Chuẩn CMS Full-Workspace: sidebar căn trái 0 icon rác, Full Taxonomy CRUD (Categories + Story Types + Tags), Inline Chapter & Audio Studio (`>= 380px`), `role="switch"` trượt thật | 2026-11-26 | agent-2-backend |
| ACQ-20261126-007 | STANDARD | PERFORMANCE | backend/catalog-scale | High-Scale 1.000+ Catalog Engine: static seed JSON + `O(1)` lookup Maps (`byId`/`bySlug`/`byCategory`) + Delta-only `persist()` `< 8ms` + pagination | 2026-11-26 | agent-2-backend |
| ACQ-20261126-008 | STANDARD | INFRASTRUCTURE | backend-media/r2-hls | Cloudflare R2 (`AWS4-HMAC-SHA256`) + Local R2 Edge Mirror + Pure-Node RFC 8216 HLS `.m3u8` + HTTP `206` Range + Web Audio / Android MediaPlayer+TTS | 2026-11-26 | agent-2-backend |
| ACQ-20261126-009 | STANDARD | QA | testing/runtime-geometry | Giao thức kiểm định Runtime Geometry & Click thật bằng Playwright (`getBoundingClientRect()`, switch click, CRUD thật, soi ảnh PNG trực tiếp) | 2026-11-26 | agent-13-auditor |
| ACQ-20261126-010 | STANDARD | ARCHITECTURE | web-android/payment-retention | Frictionless In-Reader Coin Payment Wall (`HTTP 402 INSUFFICIENT_COINS` -> 4 Coin Packs + VIP -> Auto-Unlock) & Retention Loop (Author Profile/Follow, End-of-Chapter Gifting, Reading Milestones, 4-Tab Library) | 2026-11-26 | agent-13-auditor |
| ACQ-20261127-011 | STANDARD | ARCHITECTURE | android-web-growth/v2.9-standard | V2.9.0 Free-User Monetization (10-Tier Ad Ladder, 2× Check-In Ad Double, 3×/Day Push + Unfinished Reminders), Clean Click/Opaque Surface Craft, ANR-Zero IO, Sheen CTAs, Web-to-App/Stripe, Legal (`/privacy`, `/terms`) & Smart 1–4★ vs 5★ Rating Standard | 2026-11-27 | agent-13-auditor |
| ACQ-20261127-012 | STANDARD | ARCHITECTURE | ads-prototype/v2.9.5-standard | Real Google AdMob Test SDK (`play-services-ads:23.6.0`), Web AdSense Test (`ca-pub-3940256099942544`), In-Chapter Prose Native Ads (every 3 paragraphs, VIP-hidden) & Zero-CDN Interactive 16-Screen Visual HTML Prototype Studio (`/prototype` + atomic layout sync) | 2026-11-27 | agent-13-auditor |
| ACQ-20261127-013 | STANDARD | ARCHITECTURE | i18n-onboarding-ui/v2.9.6-standard | Ultra-Clean Flash Screen, 2-Step Onboarding (Favorite Genre Priority Cards + 30 World Languages `Choose Language` + single `Next`), Independent App UI vs Content/Audio Language, CMS Content Language & Pixel-Exact Hero Bottom Alignment (`0px` delta) | 2026-11-27 | agent-13-auditor |
| ACQ-20261128-014 | STANDARD | ARCHITECTURE | android-compose/studio-parity-v2.9.7 | Android 16-Screen Prototype Studio Parity (`StudioParityScreens.kt`, 5-tab nav, borderless Rank active text, `Rate us`), Priority Non-Blocking `RGB_565` Splash Coverflow (4–5 covers edge-to-edge R→L) & Dynamic Multi-Device Wireless ADB Deployment | 2026-11-28 | agent-13-auditor |
| ACQ-20261128-015 | STANDARD | DESIGN | store-assets/google-play-creative-pipeline | Google Play Policy-Compliant 3-Set Store Listing Creative Pipeline: Gemini Banana text-free Icons/Covers + VIP-Clean Full HD+ Real Device Captures + Playwright Vector Framing + Pillow 24-bit/32-bit Spec Gate (`48/48` PNGs) + Chairman Gallery | 2026-11-28 | agent-13-auditor |
| ACQ-20261202-017 | STANDARD | DESIGN | android/hd-cover-pipeline | Zero-double-compression `600×900` HD cover pipeline (`ARGB_8888`, `inSampleSize = 1`, `FilterQuality.High`) & minimalist commercial UI copy hygiene | 2026-12-02 | ceo-1company |
| ACQ-20261202-018 | STANDARD | ARCHITECTURE | android-content/v33-commercial | Adaptive Dark Theme tokens, word-count ads (`2,500w`) & comments (`>=300w`), edge-to-edge Rate dialog, bounded Reader snackbar, minimalist cover badges, audio auto-advance & SRT-guided `ffmpeg` audio cleaning | 2026-12-02 | ceo-1company |
| ACQ-20261202-019 | STANDARD | DESIGN | android/v34-discover-banner | Commercial Discover/Short/Rank layout: dedicated `1120×520` HD peeking Hero Banner Slider (`4.5s` auto-slide), enlarged portrait cards (`142×206dp` / `78×108dp` / `70×96dp`), cross-shelf dedup & floating Continue Reading bar | 2026-12-02 | ceo-1company |
| ACQ-20261202-020 | STANDARD | ARCHITECTURE | content-pipeline/yt-multipart-clean-review | Multi-channel YouTube multi-part series merging (playlist + ALL-CAPS + cumulative `P1+5` dedup), per-part pre-stitch audio/text ad-trimming (`json3` + `ffmpeg`), surgical boundary re-trim & DB Chairman Review Queue (`PENDING_REVIEW` + CMS M03 1-click approve) | 2026-12-03 | ceo-1company |
| ACQ-20261203-021 | STANDARD | ARCHITECTURE | content-reader/vietnamese-editorial-standard | Commercial Vietnamese Novel Editorial & Reader Standard: native-sentence ASR preservation, quote-parity spacing, full-book character-name harmonization, global best-match genre-gated thematic chapter titles, proportional Reader `h2` (`1.15×`), zero-login `/review` deck & `nextai_store.json` shadow-cache sync | 2026-12-03 | ceo-1company |
| ACQ-20261203-022 | STANDARD | DESIGN | android-compose/v36-mobile-ux-vi-standard | V3.6 Commercial Mobile UX & Full VI Sync Standard: Per-Menu `>= 7` Distinct Hero Banners, Primary-Genre-First 3×2 Zero-Overflow Grids + Snapping Trending Pager, Vector `SleekChevronRight`, Clean `dragHandle = null` Bottom Sheets, Profile App Language Picker + `LocalizedUiLabels` 100% VI Sync, Diacritic-Insensitive NFD Search & Hard Portrait Lock | 2026-12-03 | ceo-1company |
| ACQ-20261203-023 | STANDARD | ARCHITECTURE | android-compose/v37-dreame-motion-growth | V3.7 Dreame-Benchmarked Commercial Motion, Reader & Monetization Standard: 10fps Filmstrip Reverse-Engineering (`FX-01..FX-12`), Dynamic Ambient Header, Rotating Search Ticker, Launch Spotlight Popup, Non-Dimming Live `Aa` Sheet (`Scroll\|Slide`), In-Reader `+5 Xu` Reward Ring, Release-Only `FLAG_SECURE`, Metallic Gold Sheen VIP Card (`-33%`), 6-Pack `3×2` Store, Canvas Lucky Draw Wheel, Idempotent Giftcodes & My Coupons (`dragHandle = null`) | 2026-12-03 | ceo-1company |
| ACQ-20261203-024 | STANDARD | ARCHITECTURE | android-backend/v371-unlock-cache-ambient | V3.7.1 Bulletproof Multi-Method Chapter Unlock, Persistent Disk Cache & Vivid 3-Zone Live-Interpolated Menu Gradients Standard: `hasRealProse()` Anti-Stub Gate, Server-Authoritative `COIN\|FAST_PASS\|AD\|VIP\|BATCH` Unlock with Zero-Loss Guard & Self-Healing, Offline `unlocked_chapters_cache`, 100% VI Reader Paywall, `MenuAccentPalette` 3-Zone Cascade + Thumb-Tracked `lerp` & Directional Bottom-Tab `AnimatedContent` | 2026-12-03 | ceo-1company |
| ACQ-20261203-025 | STANDARD | ARCHITECTURE | fullstack/v372-hardening-zero-gap-motion | V3.7.2 Full-Stack Security Hardening, Zero-Gap Draw-Phase Pager Gradients, Race-Free Tab Sync, API 24-Safe Pure-Kotlin Crypto, ANR-Free Media Teardown & Cascade-Safe Responsive Web/CMS Standard | 2026-12-03 | ceo-1company |
| ACQ-20261204-026 | STANDARD | ARCHITECTURE | android-web-backend/v373-bg-audio-preload | V3.7.3 Bulletproof Background Audio Playback (`foregroundServiceType="mediaPlayback"` + `MediaSession` + `PARTIAL_WAKE_LOCK`), Preload-First LRU Disk/Blob Cache (`Ch. N` + `N+1..N+2` ahead of playback) & Zero-Fake-Tick Audio Telemetry Standard | 2026-12-04 | ceo-1company |
| ACQ-20261204-027 | STANDARD | PERFORMANCE | android/android11-oom-defense | Android 11+ Large-Catalog OOM Defense Standard: `android:largeHeap="true"`, `Bitmap.Config.RGB_565` JPEG Cover Decode (`-50%` RAM) + Adaptive `inSampleSize=2` on `<= 256MB` Heap + `MainActivity.onTrimMemory` LRU Eviction & Mandatory `dumpsys meminfo` 4GB Device Gate | 2026-12-04 | ceo-1company |
| ACQ-20261204-028 | STANDARD | DESIGN | design-covers/bespoke-multilang-directwrite | 100% Bespoke Multi-Language Book Cover Standard: Per-Story AI Artwork (Zero Recycled Plates), Top-Corner Overlay-Free Safe Zones (Zero `END`/🎧 Collision), Windows DirectWrite Shaping for Devanagari/Indic Scripts & `/review` `?v=` Cache-Busting | 2026-12-04 | ceo-1company |
| ACQ-20261204-029 | STANDARD | ARCHITECTURE | content-pipeline/multilang-1to1-continuity | Multi-Language Audiobook (`KO/ES/HI`) 1:1 Ingestion & Promo-Free Verification Standard: Transcript Language Forensic Gate, `ba[language^={lang}]` Anti-Auto-Dub Lock, 600s Chunked Whisper (`< 120 MB` RAM), Word-Level Mid-Ad Audio Excision, Full-Book `continuityReport` & Deep-Link `/review?batch=` Deck | 2026-12-04 | ceo-1company |
| ACQ-20261205-030 | STANDARD | PROCESS | ai-film/preprod-6pack-and-local-post | 1STUDIO AI Film Hard Standard: Mandatory 6-Pack Pre-Production Asset Lock (`preprod-gate.cjs`), Dialogue-Only Video Gen (`VIDEO_PROMPT_MUST_EXCLUDE_BGM` — no BGM in Flow prompts), Zero-Skip Failed-Shot Law (`postprod-check` verifying gen-log + 100% `SHOT_001..N` completeness before post-prod), Smooth 8s/15s Transitions & Continuous Local 3-Bus Music Score (`-fps_mode cfr`, `-8 dB` auto-ducking, `-14 LUFS`) | 2026-12-05 | ceo-1company |
| ACQ-20261205-031 | STANDARD | QA | ai-film/forensic-24fps-i2v-color | 24fps Forensic Video QA & Continuity Hard Standard (`AF-ERR-88..95 / ENG-ERR-89..96`): Ban "Paper Pre-Prod" (must attach `Ingredients / Start Frame I2V`), Lock Crowd Count & Hand/Prop/Axis-180, Single-Take 8s Prompt + `MAD > 3x` Cut-Detector, Zero Garment-Noun Collision, Replace In-Scene `0.25s xfade` Ghosting with Cut-on-Action (0-frame) + J/L-Cut Audio Bridge, and Auto Per-Act Luma/Warmth Shot-Matching Color Grade | 2026-12-05 | ceo-1company |
| ACQ-20261205-032 | STANDARD | PERFORMANCE | ai-film/v3-turbo-sop-flowkit | 1STUDIO V2.5 Turbo + SOP V3.0 & FlowKit/Creator Standard (`AF-ERR-96..101 / ENG-ERR-97..102`): `3.02×` faster post-prod (`h264_qsv`/`nvenc` + 3 workers + `-c copy` Hard Cuts + Premiere FCP7 `.xml` & 3 WAV stems), Dual-Profile Turbo (`batchesByProject` + `preupload_assets` multi-file CDP + `delay 45s` + `3600s` Account Circuit Breaker), SOP V3.0 Fail-Closed Gates (`UNCERTAIN -> REVIEW`, `selected_take_id`, 2-strike Retake Ladder `L1-L7`, `T01-T25`, `Cost_per_approved_minute`) & 3D Clay Pre-Vis / Shorts 4-Pillar SFX Sync | 2026-12-05 | ceo-1company |
| ACQ-20261205-033 | STANDARD | ARCHITECTURE | filmos/sop-v3-runtime-scale-s0 | `1STUDIO FilmOS SOP V3.0` Scale Gate S0 Foundation: 12 zero-dep runtime engines, 24 JSON Schema v3 contracts, 9 fail-closed gates (`GATE_A..I`), CrashSafe WAL + Idempotency + MoneyGate, 5-layer QC (19 `FC_*`, 100-pt Rubric, 2-strike `L1–L7`), Knowledge Factory SQLite WAL FTS5 + 3-mirror SHA-256 sync & 43/43 independent Red-Team verified offline suite (`T01–T25` + `K01–K06` + `H01–H03` + `RT01–RT07`) | 2026-12-05 | ceo-1company |
| ACQ-20261206-034 | STANDARD | ARCHITECTURE | film-core/v31-sqlite-qa-nle-series | `1STUDIO-FILM V3.1` Unified Single-Host `TOOLS/film-core/` (`OFFLINE_VERIFIED`, `121/121 PASS`): SQLite `3.50.4` WAL `PRAGMA synchronous=FULL` (22 bảng, `BEGIN IMMEDIATE`, `conn.backup()` hot backup/restore), 8 JSON Schema Draft-07 + `validateV31Contract`, Lease/SubmitGrant/`UNKNOWN` Reconcile/Account Hold xuyên HTTP+MCP+`mcpb`, Atomic Cost Ledger Hard-Cap (`null` unknown, tách currency/credit), Out-of-Band HMAC Anti-Spoof Release Gate, Real PNG CRC32+zlib & Full-Decode Media Validator, Rational-FPS EDL + `<transitionitem>` NLE XML (`0`-frame drift), Unified `technical.py` Detector, `SHOT_005` 6-Pips Regression Fixture, Versioned Series/WorldState & `verify.mjs --profile film` | 2026-12-06 | ceo-1company |
| ACQ-20261206-035 | STANDARD | ARCHITECTURE | film-core/v311-hardening-clean-ci | `1STUDIO-FILM V3.1.1` Cross-Module Integration Hardening & Clean-Checkout CI (`OFFLINE_VERIFIED`, `141/141 PASS` Workspace + Clean Git Checkout): Immutable CLI `--policy`, Strict Master/Shot QA & Per-Take Approval Provenance, Out-of-Band Voice Listening Auth, Verified `preupload -> WAIT_ASSETS -> READY` Receipts, Offline Bridge `BRIDGE_UNREACHABLE` Pause, Single-Tx Atomic Batch+Jobs & Byte-Fingerprinted Idempotency, `SUBMITTED`/`UNKNOWN` Concurrency Slots, Synchronous CJS/ESM `CostLedgerService` Hard-Cap Wired into `requestSubmitGrant` (Preserving Credits-Only Money Exposure), Real FFmpeg `xfade`/`acrossfade` Render + Rebased Conformed/Original NLE XML, Atomic SQLite `SeriesManager` CAS, Fail-Closed WebP/JPEG FFmpeg Pixel Decode & `.github/workflows/film-core-ci.yml` (`Node 20/24`) | 2026-12-06 | ceo-1company |
| ACQ-20261206-036 | STANDARD | ARCHITECTURE | film-core/v32-v33-vision-studio-novel | `1STUDIO-FILM V3.2 / V3.3` Full Fail-Closed Hardening (`D01–D10` + `JPEG_MISSING_DQT`), `$0` Vision/Audio/3-Bus/ContactSheet/Calibration, Novel-to-Film Pipeline & Light-First Web Studio Control Room (`OFFLINE_VERIFIED`, `174/174 PASS` Workspace + Clean Checkout, Agent 13 Round 3 `0 CRITICAL / 0 MAJOR`, Hallmark `sloplint 0 FAIL / 0 WARN`): 21 Unified CLI Commands, Authoritative Fail-Closed N/A + Full Schema/Per-Take/Take-Bytes/Principal Gate, Content-Addressed `__sha256_<12hex>` Upload Staging, Fail-Closed `settlement_finality` Allowlist, FFmpeg 7/8 CFR `xfade`, Real 3-Bus Sidechain Mixer + XML `<enabled>FALSE</enabled>`, Atomic Single-Tx Series CAS & Immutable Revisions, Dynamic Divisor Contact Sheets (`0` empty cells), Corpus v2 30/20 Calibration, Novel-to-Film `adaptation-v1` + Selective Rebase, and SQLite-Unified Light-First Web Studio with Out-of-Band HMAC + `X-Studio-CSRF` + Token Guard + Pinned Extension CORS | 2026-12-06 | ceo-1company |

---

## ACQ-20261124-001 — Chuẩn tích hợp `OrchestratorInc/agent-orchestrator` (`ao` v0.15.3) trên Windows

- Status: STANDARD
- Category: PROCESS
- Component/Module: `scripts/bootstrap_orchestrator.ps1` / `ao` CLI
- Created at: 2026-11-24
- Updated at: 2026-11-24
- Owner/Agent: `agent-0-orchestrator`
- Tags: `orchestrator`, `ao-cli`, `windows`, `cron`, `worktree`
- Supersedes: Legacy `CONTEXT-WIKI/ACQUIREMENTS.md` (`ACQ-001`)
- Superseded by: None

### Context / Problem
Khi tích hợp `agent-orchestrator` bản Windows cài tại thư mục tùy chọn (`E:\orchestrator`), script bootstrap mặc định gặp 4 lỗi thực tế: (1) không tìm thấy `resources\daemon\ao.exe`, (2) `ao status --json` trả `"state": "ready"` thay vì `"running"`, (3) project default agent là `claude-code` dù máy cài `agy`/`codex`, và (4) cron tạo bằng `--kind orchestrator` bị kẹt 12.774 lần do đụng phiên orchestrator đang mở.

### Distilled knowledge
1. Luôn dò `ao.exe` theo thứ tự: `PATH` $\rightarrow$ Desktop shortcut `Orchestrator.inc.lnk` $\rightarrow$ `E:\orchestrator\resources\daemon\ao.exe` $\rightarrow$ `%LOCALAPPDATA%\Programs\...`, rồi thêm thư mục chứa `ao.exe` vào User `PATH`.
2. Trạng thái khỏe của daemon trên `ao v0.15.3` là `"state": "ready"` (và `"ready": "ready"`).
3. Luôn gọi `ao agent ls --refresh --json` để chọn harness đã `authorized` (ví dụ `agy`) gán cho `--orchestrator-agent` và `--worker-agent`.
4. Mọi `ao automation create` chạy định kỳ **bắt buộc dùng `--kind worker`** và kiểm tra chống trùng theo trường `displayName` (không phải `name`).

### Current optimal solution
Thực thi tập trung qua [`scripts/bootstrap_orchestrator.ps1`](scripts/bootstrap_orchestrator.ps1) (idempotent, chạy nhiều lần không tạo trùng project/cue/automation).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Script cũ (`--kind orchestrator`, hardcode `%LOCALAPPDATA%`, mặc định `claude-code`) | Đơn giản lúc viết | Fail ngay trên Windows cài ổ E, kẹt cron vô hạn, không spawn được khi thiếu `claude` | DEPRECATED |
| Bootstrap chuẩn V2.1.2 (`--kind worker`, auto-detect shortcut & authorized harness) | Chạy mượt ngay trên mọi máy Windows, idempotent 100%, không kẹt cron | Cần giữ đồng bộ khi `ao` đổi schema CLI | STANDARD |

### When to use
Mọi lần khởi tạo mới hoặc đồng bộ lại project `VAN-HANH` với `agent-orchestrator` trên Windows.

### When not to use
Không dùng `--kind orchestrator` cho cron định kỳ; chỉ mở phiên `orchestrator` tương tác khi điều phối trực tiếp.

### Application checklist
- [x] `ao status --json` báo `"state": "ready"`.
- [x] `ao project get nextai-factory` có `worker.agent` & `orchestrator.agent` là harness đã `authorized`.
- [x] `ao automation list` có 100% automation dùng `"kind": "worker"`.
- [x] Chạy lại `bootstrap_orchestrator.ps1` lần 2 không sinh duplicate Cue hoặc Automation.

### Evidence / Verification
- Test/benchmark/metric: Live test trên Windows 11 với `ao v0.15.3`.
- Before: 12.774 lần `automations: poll failed` trong `daemon.log`.
- After: 0 lỗi poll automation, 4 Cues sạch, 2 Automations `--kind worker`, chạy idempotent lần 2 giữ nguyên số lượng.
- Environment/version: Windows 11, `ao version 0.15.3`.

### Limitations / Risks
* Nếu người dùng cài `Orchestrator` mới ở đường dẫn khác mà xóa shortcut Desktop, cần thêm thư mục `ao.exe` vào `PATH` thủ công hoặc truyền biến môi trường.
* Kết nối AO Mobile từ xa cần cài thêm `cloudflared` (hoặc cài qua UI Settings $\rightarrow$ Connect Mobile).

### Links
- Related ERR-ID: `ERR-20261124-001`, `ERR-20261124-004`
- Task/ADR: Workspace Standardization V2.1.2
- Files/Tests: `scripts/bootstrap_orchestrator.ps1`, `KHOI_DONG_ORCHESTRATOR.bat`, `scripts/verify.mjs`
- Issue/PR/Commit: Current standardization commit on `main`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-0-orchestrator | Created and verified as STANDARD after resolving ERR-20261124-001. |

---

## ACQ-20261124-002 — Chuẩn hóa NextAI Brand, phân loại AdMob Test Keys & cấp phát Port Backend `3002..10000`

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `scripts/nextai-tools.mjs` / `Backend/` / `apps/android/`
- Created at: 2026-11-24
- Updated at: 2026-11-24
- Owner/Agent: `agent-1-architect`
- Tags: `nextai`, `brand-sanitization`, `admob`, `backend-port`, `reconstruction`
- Supersedes: Legacy `nextai_automation_tools.py`
- Superseded by: None

### Context / Problem
Theo `Task.txt`, mọi app/game tái dựng phải xóa 100% brand gốc sang hệ `NextAI`, thay key quảng cáo sang Test Keys, và chạy Backend TypeScript + Node.js trên cổng trống trong dải `1000..10000`. Tuy nhiên: (1) cổng `< 1024` là privileged port, (2) cổng `:3001` đã bị `ao` daemon chiếm cố định, và (3) tool cũ thay mọi AdMob Ad Unit ID về chung 1 mã Interstitial Test ID gây lỗi test Banner/Rewarded/Native.

### Distilled knowledge
1. Dải quét cổng Backend mặc định đặt từ **`3002..10000`** (vẫn nằm trọn trong `1000..10000` của `Task.txt`, tránh privileged `< 1024` và tránh đụng `:3001` của Orchestrator daemon).
2. Khi sanitize mã AdMob, phân biệt rõ:
   * App ID (`~`) $\rightarrow$ `ca-app-pub-3940256099942544~3347511713`
   * Banner (`/` + ngữ cảnh banner) $\rightarrow$ `ca-app-pub-3940256099942544/6300978111`
   * Rewarded (`/` + ngữ cảnh reward) $\rightarrow$ `ca-app-pub-3940256099942544/5224354917`
   * Native (`/` + ngữ cảnh native) $\rightarrow$ `ca-app-pub-3940256099942544/2247696110`
   * Interstitial / fallback (`/`) $\rightarrow$ `ca-app-pub-3940256099942544/1033173712`

### Current optimal solution
Dùng `scripts/nextai-tools.mjs` cho cả quét cổng động (`find-port`), sanitize brand/AdMob (`sanitize`), và quét rò rỉ cho Agent 13 (`scan-brand`, `scan-ads`).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| `find_available_port(1000, 10000)` + thay 1 mã Interstitial chung | Code ngắn | Chọn port `:1000` (privileged), hỏng layout test Banner/Rewarded | DEPRECATED |
| Quét `3002..10000` + map đúng loại AdMob Test Unit + CI scanner | Không đụng AO `:3001`, test quảng cáo chính xác, chặn rò rỉ Live Key tự động | Cần cung cấp danh sách brand cũ khi chạy `scan-brand` | STANDARD |

### When to use
Mọi dự án dựng mới hoặc tái dựng Game/App Android + Backend TS/Node + Web Portal theo `Task.txt`.

### When not to use
Không tự động ghi đè Live Keys nếu Chủ tịch đã phát hành Approval Record chính thức cho bản release production.

### Application checklist
- [x] Package gốc đổi sang `com.nextai.solution.<slug>` (hoặc namespace chuẩn trong `Task.txt`).
- [x] Quét `node scripts/nextai-tools.mjs scan-ads <target-dir>` trả 0 Live Keys.
- [x] Backend khởi chạy bằng cổng động từ `findAvailablePort(3002, 10000)`.

### Evidence / Verification
- Test/benchmark/metric: `node scripts/nextai-tools.mjs self-test`
- Before: Port chọn `:1000`, Banner ID bị đổi thành Interstitial ID.
- After: Chọn cổng trống thực `>= 3002`, giữ đúng từng loại AdMob Test Unit ID.
- Environment/version: Windows 11, Node.js v20.20.2.

### Limitations / Risks
* Heuristic nhận diện loại AdMob unit dựa theo tên biến/dòng code xung quanh; nếu file obfuscate hoàn toàn tên biến, mặc định rơi về Interstitial Test ID và Agent 3/6 kiểm tra lại theo loại widget quảng cáo.

### Links
- Related ERR-ID: `ERR-20261124-003`
- Task/ADR: `Task.txt` Mục 2, 3, 4, 5
- Files/Tests: `scripts/nextai-tools.mjs`, `Docs/rules.md`, `Docs/Architecture/overview.md`
- Issue/PR/Commit: Current standardization commit on `main`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-1-architect | Created and validated via `scripts/nextai-tools.mjs self-test`. |

---

## ACQ-20261124-003 — Dùng Node.js (v20+) zero-dependency cho toàn bộ Workspace Tooling

- Status: STANDARD
- Category: INFRASTRUCTURE
- Component/Module: `scripts/verify.mjs`, `scripts/validate-project-memory.mjs`, `scripts/nextai-tools.mjs`
- Created at: 2026-11-24
- Updated at: 2026-11-24
- Owner/Agent: `agent-10-devops`
- Tags: `nodejs`, `tooling`, `zero-dependency`, `verification`
- Supersedes: Legacy Python scripts (`one_company_34_agents_runner.py`, `nextai_automation_tools.py`)
- Superseded by: None

### Context / Problem
Hệ thống này chỉ làm Phần mềm và Game/App Reconstruction (dùng Node.js/TypeScript cho Backend và Kotlin/Compose cho Android), không làm video reup (không cần FFmpeg/yt-dlp/Whisper). Trên máy vận hành hiện tại đã có sẵn `Node.js v20.20.2` nhưng không cài Python (lệnh `python` chỉ là Windows Store stub), khiến mọi script Python và Cue #4 đều chết ngay khi bấm.

### Distilled knowledge
Viết toàn bộ công cụ kiểm định workspace, validate `PROJECT_ERROR.md`/`ACQUIREMENTS.md`, quét cổng, sanitize brand/AdMob và kiểm tra sức khỏe ADB bằng **Node.js ESM thuần (`.mjs`, chỉ dùng built-in modules `fs`, `path`, `net`, `child_process`)** giúp chạy tức thì 100% không cần `npm install` hay Python runtime.

### Current optimal solution
Bộ 3 script thuần Node.js trong `scripts/` kèm wrapper `.sh` chuẩn Standard V2.1.2 (`scripts/verify.sh`, `scripts/validate-project-memory.sh`).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Script Python (`one_company_34_agents_runner.py`) | Quen thuộc cho pipeline AI video | Hỏng ngay trên máy không cài Python, trùng stack với Node.js Backend | DEPRECATED |
| Script Node.js ESM zero-dependency (`scripts/*.mjs`) | Chạy ngay trên Node.js sẵn có của Backend, nhanh, dễ tích hợp CI/Cue #4 | Yêu cầu Node.js >= 18 | STANDARD |

### When to use
Mọi automation script quản trị workspace, QA check, memory validation, port scanning và brand/ads scanning.

### When not to use
Chỉ dùng Python khi có bài toán ML/data đặc thù (profile `AI_DATA`, hiện đang `false` trong `.ai/project.yaml`).

### Application checklist
- [x] Chỉ import Node.js built-in modules (`node:fs`, `node:path`, `node:net`, `node:child_process`, `node:url`).
- [x] Chạy thành công `node scripts/verify.mjs` và `node scripts/validate-project-memory.mjs` không cần `npm install`.

### Evidence / Verification
- Test/benchmark/metric: `node scripts/verify.mjs` exit code `0` dưới 1 giây trên Node.js v20.20.2.
- Before: `python SOURCE/scripts/one_company_34_agents_runner.py` báo lỗi `Python was not found`.
- After: `node scripts/verify.mjs` chạy tức thì, xác minh thật toàn bộ workspace và thiết bị.
- Environment/version: Windows 11, Node.js v20.20.2.

### Limitations / Risks
* Cần giữ tương thích ESM với Node.js 20 LTS trở lên.

### Links
- Related ERR-ID: `ERR-20261124-002`
- Task/ADR: Standard V2.1.2 Mục 1 & 57.10
- Files/Tests: `scripts/verify.mjs`, `scripts/validate-project-memory.mjs`, `scripts/nextai-tools.mjs`
- Issue/PR/Commit: Current standardization commit on `main`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-10-devops | Created and verified on Node.js v20.20.2. |


---

## ACQ-20261126-004 — Ma Trận Micro-Craft Thị Giác Chuẩn App $10M+/Tháng

- Status: STANDARD
- Category: DESIGN
- Component/Module: `apps/web/styles.css`, `apps/web/index.html`, `Docs/Design/DESIGN_SYSTEM.md`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-11-designer`
- Tags: `micro-craft`, `ui-ux`, `hairline`, `audio-scrubber`, `mobile-390px`, `editorial`
- Supersedes: None
- Superseded by: None

### Context / Problem
Ngay cả khi đã bỏ giao diện dark-mode AI slop sang Light-First, sản phẩm vẫn dễ lộ cảm giác nghiệp dư nếu không khóa các thông số pixel vi mô: thanh tiến độ/tua dày `6px` không có nút kéo, header trình đọc nhồi 10 nút gây nhiễu, pill đếm `0` nổi chói mắt, ảnh bìa sai tỷ lệ, và header Mobile `390px` bị cắt xén mép phải (`ERR-20261126-008`).

### Distilled knowledge
1. **Hairline Reading Progress Bar (`2px`):** Thanh tiến độ đọc cao đúng `2px` kết hợp quiet editorial footer hiển thị `%` & số chương bằng `tabular-nums`.
2. **Precision Audio Scrubber (`3px` resting / `4px` hover + `12px` circular thumb):** Track mảnh `3px`, nở nhẹ lên `4px` khi hover, đi kèm nút kéo tròn `12px` và thanh buffer riêng (`audioBufferBar`).
3. **Framed Editorial Reading Sheet + Right-Margin Dock:** Tách bề mặt đọc gọn gàng (`max-width: 680px–740px`, khoảng thở rộng), gom nhóm điều khiển đọc (TOC, Font, Theme, Audio, Bookmark) vào dock lề phải yên tĩnh thay vì nhồi 10 nút lên topbar.
4. **Quiet Empty Indicators & Locked `3:4` Cover Ratio:** Ẩn hoặc làm dịu badge khi giá trị = `0`; mọi ảnh bìa khóa `aspect-ratio: 3 / 4; object-fit: cover;` (100% ảnh raster thật, 0 SVG placeholder).
5. **Mobile `390px` Zero-Clipping Header + 5-Tab Bottom Nav:** Kiểm soát tuyệt đối `el.getBoundingClientRect().right <= window.innerWidth` cho mọi control hiển thị ở `390px`, kèm thanh điều hướng đáy 5 tab chạm chuẩn `>= 44×44px`.

### Current optimal solution
Áp dụng trực tiếp bảng thông số CSS & mẫu code trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 1) song song với [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Thanh `6px` mặc định, header 10 nút, dùng `overflow-x: hidden` che lỗi mobile | Dựng nhanh | Thô như template AI, cắt mất nút bên phải trên màn hình `390px` | DEPRECATED |
| Micro-Craft Matrix (`2px` hairline, `3px/4px` + `12px` thumb, `3:4` cover, `390px` zero-clipping) | Đạt độ tinh xảo ngang chuẩn Kindle/Substack/Spotify, 0 lỗi hiển thị trên điện thoại nhỏ | Cần đo bounding-box thật trong E2E | STANDARD |

### When to use
Mọi giao diện Consumer Web App, Reading/Editorial App, Media/Audio Player, E-Commerce và Mobile Web responsive `390px`.

### When not to use
Không ép khung đọc editorial `680px` lên các màn hình bảng dữ liệu rộng (Admin CMS Table/Analytics dùng layout full-width theo `ACQ-20261126-006`).

### Application checklist
- [x] Reading progress bar cao `2px` + quiet footer.
- [x] Audio scrubber `3px` resting / `4px` hover + `12px` circular thumb.
- [x] Cover card khóa tỷ lệ `3:4` bằng ảnh raster thật.
- [x] Badge/pill có giá trị `0` ở trạng thái quiet/ẩn.
- [x] Viewport `390×844` có 0 nút cắt mép phải (`rect.right <= 390`) và 5-tab bottom nav.

### Evidence / Verification
- Test/benchmark/metric: Đối chuẩn trực diện với app top doanh thu ($10M+/tháng) và đo Playwright bounding-box trên `1440×900` & `390×844` + rà soát PNG thật bằng mắt.
- Before: Thanh `6px`, 10 nút header reader, badge `0` chói mắt, header `390px` cắt nút góc phải.
- After: Hairline `2px`, scrubber `3px/4px` + `12px` thumb, framed reading sheet + right dock, 0 clipping ở `390px`.
- Environment/version: Chromium Desktop/Mobile, 1Company V2.7.0.

### Limitations / Risks
* Cần giữ nguyên luật cấm `transition: all` (Gate `G03`) khi viết animation cho thumb và hover scrubber.

### Links
- Related ERR-ID: `ERR-20261126-008`
- Task/ADR: NextAI Novel V2.6 Visual Craft Polish
- Files/Tests: [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- Issue/PR/Commit: 1Company V2.7.0 Knowledge Distillation

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Distilled competitor micro-craft matrix as factory-wide STANDARD. |

---

## ACQ-20261126-005 — Kiến Trúc Inline SEO Slug (FE + BE) — Zero Popup Modal Cho Thực Thể Chính

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `Backend/src/routes.ts`, `Backend/src/store.ts`, `apps/web/index.html`, `apps/web/app.js`, `apps/web/styles.css`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-1-architect`
- Tags: `seo`, `slug-routing`, `json-ld`, `sitemap`, `canonical`, `pushstate`, `zero-modal`, `gate-g13`
- Supersedes: None
- Superseded by: None

### Context / Problem
Mở trang chi tiết truyện/sản phẩm/bài viết bằng popup modal làm hỏng hoàn toàn SEO (Google không index được từng trang), làm gãy nút Back trình duyệt, không chia sẻ được link trực tiếp và dễ kéo theo lỗi tràn nội dung trên Mobile (`ERR-20261126-009`).

### Distilled knowledge
1. **Cây URL ngữ nghĩa sạch (Clean Slug Routes):** `/novel/:slug`, `/novel/:slug/chapter-:n`, `/category/:slug` (hoặc `/product/:slug`, `/article/:slug` tùy domain) — **TUYỆT ĐỐI KHÔNG** dùng popup modal cho thực thể nội dung chính.
2. **Tra cứu Slug `O(1)` phía Backend:** Lưu `slug` chuẩn hóa trên từng thực thể + duy trì Map `storyBySlug` / hàm `getStoryByIdOrSlug()` trong Store.
3. **Server-Side Meta Injection không cần SSR nặng:** Backend đọc template `index.html` và inject động `<title>`, `<meta name="description">`, `<link rel="canonical">`, thẻ Open Graph và `<script type="application/ld+json">` (`@type: "Book"` / `Product` / `Article`) ngay trên HTTP `200 text/html`.
4. **Dynamic Discovery Endpoints:** Backend tự sinh `/sitemap.xml` (liệt kê đầy đủ trang chủ, danh mục và mọi `/novel/:slug`) và `/robots.txt` trỏ tới sitemap.
5. **Client SPA Hydration mượt:** Frontend render inline view (`view-story-detail`), cập nhật URL bằng `history.pushState` và xử lý `popstate` để Back/Forward & F5 trực tiếp trên `/novel/:slug` hoạt động trơn tru; kèm `.tag-chip { display: inline-flex; }` chống tràn lệch hashtag.

### Current optimal solution
Áp dụng kiến trúc Inline SEO Slug trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 2), được khóa cứng bởi **Gate `G13`** trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Popup modal trên `/` không đổi URL | Viết nhanh ở giai đoạn prototype | 0 SEO index, F5 mất ngữ cảnh, không share được link, hỏng trải nghiệm Back trên mobile | DEPRECATED |
| Inline SEO Slug + Server Meta/JSON-LD Injection + `/sitemap.xml` + `pushState`/`popstate` | Index Google 100%, share link chuẩn OG preview, F5 & Back mượt, không cần Next.js nặng | Cần đồng bộ route matcher giữa FE và BE | STANDARD |

### When to use
Mọi ứng dụng Web có nội dung công khai cần SEO & chia sẻ liên kết (Truyện, Tin tức, E-Commerce, Khóa học, Directory, SaaS Marketing/Docs, Game Portal).

### When not to use
Các hộp thoại xác nhận ngắn mang tính thao tác nhất thời (Confirm Delete, Login Prompt, Quick Filter) vẫn có thể dùng dialog nhẹ — nhưng **không bao giờ** dùng modal cho trang chi tiết nội dung chính.

### Application checklist
- [x] Backend phục vụ `/novel/:slug`, `/sitemap.xml`, `/robots.txt` với `rel="canonical"` và `application/ld+json`.
- [x] Store hỗ trợ `slug` (`storyBySlug` / `getStoryByIdOrSlug`).
- [x] Frontend dùng `view-story-detail` + `history.pushState` (`/novel/...`) + `popstate`.
- [x] `.tag-chip` định nghĩa `display: inline-flex` trong `styles.css`.
- [x] Gate `G13` trả `PASS`.

### Evidence / Verification
- Test/benchmark/metric: Kiểm chứng qua `curl` / Playwright kiểm tra HTML thô tại `/novel/<slug>` (có đúng `<title>`, `rel="canonical"`, `application/ld+json`), HTTP `200` tại `/sitemap.xml` & `/robots.txt`, và E2E click card $\rightarrow$ đổi URL `/novel/<slug>` $\rightarrow$ F5 reload vẫn mở đúng trang chi tiết.
- Before: 100% truyện mở bằng modal trên `/`, 0 sitemap, 0 JSON-LD, hashtag tràn ngoài pill.
- After: 100% thực thể có URL `/novel/<slug>` chuẩn SEO, JSON-LD `Book`, sitemap tự động và hashtag gọn trong pill.
- Environment/version: Node.js v20 LTS + TypeScript + Playwright Chromium, 1Company V2.7.0.

### Limitations / Risks
* Khi đổi slug của thực thể đã xuất bản cần cân nhắc giữ map chuyển hướng `301` (redirect slug cũ $\rightarrow$ slug mới) để bảo toàn thứ hạng SEO.

### Links
- Related ERR-ID: `ERR-20261126-009`
- Task/ADR: 1Company V2.7.0 SEO & Zero-Popup Standard
- Files/Tests: [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- Issue/PR/Commit: 1Company V2.7.0 Knowledge Distillation

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Codified Inline SEO Slug architecture and enforced via Gate G13. |

---

## ACQ-20261126-006 — Chuẩn CMS Full-Workspace Thực Chiến (Full Taxonomy CRUD, Spacious Inline Chapter & Audio Studio, Sliding Switches)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `apps/web/cms.html`, `apps/web/cms.css`, `apps/web/cms.js`, `Backend/src/routes.ts`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-2-backend`
- Tags: `cms`, `full-crud`, `taxonomy`, `chapter-studio`, `toggle-switch`, `left-aligned`, `gate-g11`, `gate-g14`
- Supersedes: None
- Superseded by: None

### Context / Problem
CMS ở các bản đầu thường mắc 4 khiếm khuyết vận hành: (1) sidebar lệch căn phải & rác icon (`ERR-20261125-007`), (2) thiếu quản trị riêng cho Story Types và Tags, (3) trình soạn chương bị nhồi trong side-drawer `520px` quá chật không thể viết dài hay nghe thử audio, và (4) công tắc trạng thái dùng checkbox thô thiếu cảm giác bật/tắt trực quan (`ERR-20261126-009`).

### Distilled knowledge
1. **Clean Left-Aligned Typography (`G11`):** Nền Light-First (`#F8FAFC` / `#FFFFFF`), sidebar căn trái tuyệt đối (`justify-content: flex-start`, 0 `space-between`), 0 icon trang trí (`data-ico=`) trong `<nav class="sidebar-nav">` và nút bảng, Dashboard đủ 8 KPI + 5 chiều analytics (`funnel`, `retention`, `genreBreakdown`, `platformBreakdown`, `audioAnalytics`).
2. **Full 3-Layer Taxonomy CRUD (`G14`):** Tích hợp `#taxonomySubTabs` quản trị đầy đủ CRUD nối API thật cho **Categories** (`/api/v1/admin/categories`), **Story Types** (`/api/v1/admin/story-types`) và **Tags** (`/api/v1/admin/tags`).
3. **Full-Width Spacious Inline Chapter & Audio Studio (`#chapterStudioCard` — `G14`):** Thay thế hoàn toàn drawer `520px` bằng studio nội tuyến toàn chiều rộng có vùng soạn thảo `min-height >= 380px`, **Split Preview**, cài đặt Paywall/Coin, ô nhập link audio trực tiếp (`#chAudioUrlInput`), nút transcode HLS `.m3u8` / R2 upload, lưu bền vững `audioUrl` & `hlsUrl`, và trình nghe thử tại chỗ (`#chAudioPreviewPlayer`).
4. **Real Sliding `role="switch"` Toggles Everywhere (`G14`):** Mọi trạng thái bật/tắt trên CMS (`.cms-switch`) và Web App dùng nút `role="switch"` với `[aria-checked="true"]` dịch chuyển thumb thật bằng `transform: translateX(...)` (0 `transition: all`).

### Current optimal solution
Thực thi theo hợp đồng [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md) và hướng dẫn Mục 3 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), khóa cứng bằng Gates `G04`, `G11`, `G12`, `G14`.

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Side-drawer `520px` + chỉ có Category CRUD + checkbox mặc định | Ít layout hơn lúc dựng nhanh | Biên tập viên không viết được nội dung dài, không quản lý được Types/Tags, UX cứng nhắc | DEPRECATED |
| Full-Workspace CMS (`#chapterStudioCard >= 380px`, 3-layer `#taxonomySubTabs`, `.cms-switch` sliding) | Tác nghiệp nhanh như Linear/Ghost/Directus, nghe thử & transcode HLS ngay trong studio | Cần test E2E bấm thật mọi tab và switch | STANDARD |

### When to use
Mọi hệ thống Admin CMS cho nền tảng xuất bản nội dung, thương mại điện tử, học trực tuyến, SaaS hoặc Game Portal.

### When not to use
Không áp dụng layout viết dài `min-height >= 380px` cho các thực thể siêu nhỏ chỉ có 1–2 trường ngắn (ví dụ đổi tên 1 tag vẫn dùng inline row/form gọn).

### Application checklist
- [x] Sidebar căn trái (`labelRect.left - itemRect.left <= 24px`), 0 `data-ico=`.
- [x] Đủ 10/10 phân hệ CMS `M01..M10` + 5 chiều analytics thật.
- [x] Full CRUD cho Categories, Story Types (`/api/v1/admin/story-types`) và Tags (`/api/v1/admin/tags`) qua `#taxonomySubTabs`.
- [x] `#chapterStudioCard` rộng rãi (`min-height >= 380px`) kèm `#chAudioUrlInput`, `#chAudioPreviewPlayer` và persist `audioUrl`/`hlsUrl`.
- [x] `.cms-switch` (`role="switch"`) trượt thật bằng `[aria-checked="true"]` + `translateX`.

### Evidence / Verification
- Test/benchmark/metric: `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` (`G04`, `G11`, `G14` PASS) + Playwright bấm thật tạo/sửa/xóa trên cả 3 sub-tab Taxonomy, mở `#chapterStudioCard` kiểm tra kích thước khung soạn thảo, và bấm thật `.cms-switch` xác nhận `aria-checked` đảo trạng thái & lưu qua reload.
- Before: Drawer `520px` chật hẹp, thiếu Story Types & Tags CRUD, checkbox thô.
- After: Full-width studio `>= 380px` có split preview & audio preview, đủ 3 lớp taxonomy CRUD và sliding switches toàn hệ thống.
- Environment/version: Node.js v20 LTS, Playwright Chromium, 1Company V2.7.0.

### Limitations / Risks
* Cần giữ `role="switch"` hỗ trợ cả click chuột lẫn phím `Space`/`Enter` để đạt chuẩn Accessibility (WCAG/ARIA).

### Links
- Related ERR-ID: `ERR-20261125-007`, `ERR-20261126-009`
- Task/ADR: 1Company V2.7.0 Production CMS Standard
- Files/Tests: [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs)
- Issue/PR/Commit: 1Company V2.7.0 Knowledge Distillation

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Codified Full-Workspace CMS & Spacious Chapter Studio standard (Gate G14). |

---

## ACQ-20261126-007 — Kiến Trúc Catalog Quy Mô Lớn 1.000+ Thực Thể & Delta Persistence `< 8ms`

- Status: STANDARD
- Category: PERFORMANCE
- Component/Module: `Backend/src/store.ts`, `Backend/src/seed.ts`, `Backend/src/routes.ts`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-2-backend`
- Tags: `scale`, `catalog-1000`, `o1-index`, `delta-persistence`, `pagination`, `performance`
- Supersedes: None
- Superseded by: None

### Context / Problem
Khi nâng catalog từ vài chục mục demo lên quy mô thực tế **1.000+ truyện / hàng nghìn chương**, kiểu lưu trữ dump toàn bộ JSON mỗi lần ghi và duyệt tuyến tính `Array.find()` trên từng request gây chậm đĩa (`> 300ms/write`), tăng áp lực RAM/GC và làm treo UI Web/CMS/Android khi trả danh sách không phân trang.

### Distilled knowledge
1. **Static Seed JSON + Runtime Delta Split:** Tách biệt dữ liệu nền tĩnh (1.000+ mục seed) khỏi file delta runtime (`state-delta.json`), chỉ lưu các thay đổi thực tế (created/updated/deleted entities, user wallets, unlocks, comments, admin settings).
2. **`O(1)` Multi-Index Maps trên RAM:** Duy trì đồng bộ 3 chỉ mục `storyById`, `storyBySlug` và `storiesByCategory` để mọi thao tác đọc chi tiết theo ID/Slug hoặc lọc danh mục hoàn thành trong `< 1ms`.
3. **Delta-Only `persist()` `< 8ms` + Atomic Swap:** Chỉ serialize phần delta nhỏ gọn ra file tạm `.tmp` rồi `fs.renameSync` để vừa đạt độ trễ ghi `< 8ms` vừa chống hỏng dữ liệu khi mất điện/restart đột ngột.
4. **Zero-Copy Streaming & Server-Side Pagination:** Phục vụ ảnh bìa/media bằng `fs.createReadStream` (kèm `ETag`/`Cache-Control`); mọi endpoint danh sách cho Web, CMS và Android đều phân trang (`page`, `pageSize`, `total`, `totalPages`) + tìm kiếm/lọc phía server.

### Current optimal solution
Triển khai theo blueprint Mục 4 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Full-snapshot JSON write + `Array.find()` + trả toàn bộ list không phân trang | Viết nhanh khi chỉ có 12 item | Ghi đĩa chậm 300–1200ms khi đạt 1.000+ item, lag DOM trên Web/CMS/Android | DEPRECATED |
| Static Seed + `O(1)` Maps (`byId`/`bySlug`/`byCategory`) + Delta `persist()` `< 8ms` + Pagination | Khởi động nhanh, tra cứu `< 1ms`, ghi đĩa `< 8ms`, duyệt mượt 1.000+ mục trên cả Web/CMS/Android | Cần cập nhật đồng bộ Map khi CRUD | STANDARD |

### When to use
Mọi ứng dụng Content Catalog, E-Commerce, Game Library, CMS có từ hàng trăm đến hàng chục nghìn bản ghi chạy trên Node.js embedded store trước hoặc song song với DB quan hệ.

### When not to use
Với hệ thống đa node ghi đồng thời cao (`multi-writer cluster`), chuyển lớp Delta sang PostgreSQL/SQLite WAL nhưng vẫn giữ nguyên nguyên tắc chỉ mục `bySlug` và phân trang server-side.

### Application checklist
- [x] Dữ liệu seed 1.000+ mục tách riêng khỏi runtime delta file.
- [x] Có đủ chỉ mục `O(1)` `byId`, `bySlug`, `byCategory` luôn đồng bộ sau mỗi thao tác Create/Update/Delete.
- [x] Hàm `persist()` chỉ ghi delta với thời gian đo thực tế `< 8ms` và dùng atomic rename.
- [x] Web, CMS và Android đều gọi API có phân trang (`page`/`pageSize`/`total`).

### Evidence / Verification
- Test/benchmark/metric: Benchmark thực tế trên catalog 1.000+ truyện trong NextAI Novel V2.6/V2.7: đo thời gian `persist()` delta (`< 8ms`), tra cứu `/novel/:slug` (`< 1ms`), và duyệt phân trang trên Web/CMS/Android không lag.
- Before: Serialize full catalog gây khựng I/O khi tăng lên 1.000+ thực thể.
- After: Delta persistence `< 8ms`, O(1) lookup, phân trang mượt trên 3 nền tảng.
- Environment/version: Windows 11, Node.js v20 LTS.

### Limitations / Risks
* Cần chạy unit test đảm bảo sau khi Delete hoặc đổi `slug`/`categoryId`, cả 3 Map (`byId`, `bySlug`, `byCategory`) đều được làm sạch khóa cũ để tránh stale reference.

### Links
- Related ERR-ID: `ERR-20261126-009`
- Task/ADR: NextAI Novel V2.6 High-Scale 1,000+ Catalog Engine
- Files/Tests: [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- Issue/PR/Commit: 1Company V2.7.0 Knowledge Distillation

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Distilled 1,000+ catalog O(1) indexing and `< 8ms` delta persistence pattern. |

---

## ACQ-20261126-008 — Hạ Tầng Cloudflare R2 (`AWS4-HMAC-SHA256`) + Pure-Node RFC 8216 HLS `.m3u8` Chạy Được Cả Offline

- Status: STANDARD
- Category: INFRASTRUCTURE
- Component/Module: `Backend/src/r2.ts`, `Backend/src/hls.ts`, `Backend/src/routes.ts`, `apps/web/app.js`, `apps/android/`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-2-backend`
- Tags: `cloudflare-r2`, `sigv4`, `hls`, `m3u8`, `http-206`, `audio-streaming`, `offline-safe`, `gate-g12`
- Supersedes: None
- Superseded by: None

### Context / Problem
Các hệ thống Audio/Media thường gặp hai thái cực xấu: hoặc bỏ qua hẳn HLS/Object Storage vì sợ phụ thuộc FFmpeg/Cloudflare credentials lúc dev offline, hoặc gắn cứng SDK nặng làm gãy môi trường local & CI (`ERR-20261125-007`).

### Distilled knowledge
1. **Cloudflare R2 S3-Compatible Pure-Node (`AWS4-HMAC-SHA256`):** Dùng trực tiếp `node:crypto` ký AWS Signature V4 (`PUT`/`GET`/`HEAD`/`DELETE`/Presigned URL) mà không cần phụ thuộc bộ AWS SDK hàng chục MB.
2. **Offline-Safe Local R2 Edge Mirror:** Khi chưa có secret Cloudflare R2, hệ thống tự động vận hành trên Local R2 Mirror (đầy đủ cấu trúc bucket/object/sync status); khi Admin điền credentials trong `#r2StoragePanel` và bấm **Test Connection** $\rightarrow$ **Sync**, toàn bộ media chuyển sang Live R2 ngay lập tức không đổi kiến trúc.
3. **Pure-Node RFC 8216 HLS `.m3u8` Generator:** Sinh playlist chuẩn `#EXTM3U` / `#EXTINF` / `#EXT-X-ENDLIST` kèm phân đoạn audio, phục vụ đúng MIME `application/vnd.apple.mpegurl` và hỗ trợ **HTTP `206 Partial Content` (`Accept-Ranges: bytes`)** cho tua tức thì.
4. **Dual-Engine Client Playback:** Web dùng parser `.m3u8` + Web Audio API gapless playback với đủ 6 nút transport + 3 chỉ báo seek/buffer/load; Android dùng song song `MediaPlayer` (cho stream `hlsUrl`/`audioUrl` thật) và `TextToSpeech (TTS)` fallback khi chương chưa có audio thu âm.

### Current optimal solution
Áp dụng kiến trúc R2 + Pure-Node HLS trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 5) & [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md) (Luật 3), khóa cứng bằng **Gate `G12`**.

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Trả 1 file audio tĩnh thiếu `Range` / thiếu R2 / phụ thuộc FFmpeg ngoài | Đơn giản lúc đầu | Không tua được mượt, chết trên máy thiếu FFmpeg hoặc thiếu key R2, thiếu transport UI | DEPRECATED |
| Pure-Node `AWS4-HMAC-SHA256` R2 + Local Mirror + RFC 8216 HLS `.m3u8` + HTTP `206` + Dual Playback | Zero external binary, chạy offline 100%, bật Live R2 trong 1 click, tua tức thì HTTP `206` | Cần giữ chuẩn format segment đồng nhất khi chuyển sang live transcode | STANDARD |

### When to use
Mọi ứng dụng có phát Audio, Audiobook, Podcast, Voice Note, Nhạc nền hoặc lưu trữ Asset Media lớn cần CDN chi phí thấp (0 phí egress của Cloudflare R2).

### When not to use
Với livestream video bitrate cao thời gian thực (WebRTC/RTMP/4K multi-rendition), cần bổ sung Cloudflare Stream hoặc worker FFmpeg chuyên dụng thay vì pure-Node segmenter.

### Application checklist
- [x] `Backend/src/hls.ts` xuất `#EXTM3U`, `#EXTINF`, `#EXT-X-ENDLIST`.
- [x] `Backend/src/r2.ts` ký `AWS4-HMAC-SHA256` và có Local R2 Mirror fallback.
- [x] `Backend/src/routes.ts` trả `application/vnd.apple.mpegurl`, `Accept-Ranges` + HTTP `206`, và mở `/api/v1/admin/r2/*`, `/api/v1/admin/audio/transcode-hls`, `/api/v1/audio/stream/*`.
- [x] Web Audio Player có đủ 6 nút transport + 3 điều khiển seek/buffer/load + parser `.m3u8`.
- [x] CMS có `#r2StoragePanel` & UI upload/transcode HLS hoạt động thật.

### Evidence / Verification
- Test/benchmark/metric: Gate `G12` PASS + kiểm thử mạng thật trả HTTP `200` (`application/vnd.apple.mpegurl`) cho `.m3u8`, HTTP `206 Partial Content` cho `Range: bytes=0-1023`, và test bấm thật trên Web Audio Player + Android MediaPlayer/TTS.
- Before: Không có HLS `.m3u8`, không có HTTP `206`, không có R2 pipeline hay transport controls.
- After: Pipeline streaming & storage chạy thông suốt 100% ở cả chế độ Local Mirror lẫn Live Cloudflare R2.
- Environment/version: Windows 11, Node.js v20 LTS, Playwright Chromium, Android API 34.

### Limitations / Risks
* Không bao giờ lưu Cloudflare R2 Access/Secret Key trực tiếp vào git repo hay file memory; chỉ truyền qua biến môi trường hoặc lưu cấu hình runtime trong vùng `.gitignore`.

### Links
- Related ERR-ID: `ERR-20261125-007`
- Task/ADR: 1Company V2.5–V2.7 Media Streaming & R2 Delivery
- Files/Tests: [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs)
- Issue/PR/Commit: 1Company V2.7.0 Knowledge Distillation

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Distilled offline-safe R2 SigV4 + Pure-Node HLS pipeline as canonical STANDARD. |

---

## ACQ-20261126-009 — Giao Thức Kiểm Định Runtime Geometry & Click Thật (Chống Điểm Mù Static Audit)

- Status: STANDARD
- Category: QA
- Component/Module: `scripts/e2e-playwright.mjs`, `scripts/1company-orchestrate.mjs`, `PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-13-auditor`
- Tags: `qa`, `playwright`, `bounding-box`, `real-click`, `visual-review`, `anti-fake-pass`, `14-gates`
- Supersedes: None
- Superseded by: None

### Context / Problem
Trong cả hai sự cố V2.2 (`ERR-20261125-007`) và V2.6 (`ERR-20261126-008`, `ERR-20261126-009`), kiểm tra tĩnh bằng regex vẫn báo xanh trong khi người dùng mở sản phẩm thật thấy ngay lỗi lệch căn sidebar, nút mobile bị cắt mép, hashtag lệch ra ngoài pill, switch không bấm trượt được và khung sửa chương bị bóp chật.

### Distilled knowledge
**Không bao giờ nghiệm thu chỉ dựa trên regex tĩnh hay log text!** Mọi bản bàn giao bắt buộc vượt qua quy trình 3 tầng chạy thật — test thật:
1. **Tầng 1 — 14-Gate Hard Auditor (`G01..G14`):** Chạy `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` đạt `14/14 PASS`.
2. **Tầng 2 — Playwright Runtime Geometry & Real-Click Assertions:**
   - Đo `getBoundingClientRect()` mọi `.sidebar-nav .nav-item` trên `/cms`: assert `labelRect.left - itemRect.left <= 24px`.
   - Đo mọi `.tag-chip`: assert `getComputedStyle(el).display === "inline-flex"` và `el.scrollWidth <= el.clientWidth + 2`.
   - Đo hairline progress bar (`height <= 3px`) và audio scrubber + thumb.
   - Ở viewport Mobile `390×844`: đo `el.getBoundingClientRect().right <= window.innerWidth + 1` cho mọi nút/link hiển thị trong header (chống che lỗi bằng `overflow-x: hidden`).
   - Bấm thật card truyện $\rightarrow$ xác minh URL đổi thành `/novel/<slug>` & `#view-story-detail` hiển thị + F5 reload giữ nguyên trang.
   - Bấm thật `.cms-switch[role="switch"]` $\rightarrow$ xác minh `aria-checked` đảo giá trị & thumb dịch chuyển qua `transform` + persist sau reload.
   - Thao tác thật Full CRUD trên CMS (Categories, Story Types, Tags, Stories, `#chapterStudioCard` có kích thước khung soạn thảo rộng `width >= 600px, height >= 360px`, audio URL preview, HLS transcode, R2 test/sync).
3. **Tầng 3 — Visual Screenshot Inspection bằng mắt:** Chụp PNG thật cho Desktop `1440px`, Mobile `390px`, Story Detail `/novel/<slug>`, Reader + Audio Player, CMS Dashboard, CMS Chapter Studio và Android (`adb pull`), sau đó **bắt buộc mở đọc trực tiếp từng ảnh bằng `read_file`** để rà soát lỗi thị giác trước khi ký `VERIFIED_AND_ACCEPTED`.

### Current optimal solution
Áp dụng song song **14-Gate Auditor** trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), quy trình phản biện tại [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md) và bộ code assertion mẫu trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 7).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Chỉ chạy static regex grep + smoke test HTTP `200` | Chạy nhanh trong 1 giây | Bỏ lọt 100% lỗi hình học CSS, lỗi cắt mép mobile, nút/switch chết và bố cục chật chội | DEPRECATED |
| 14 Hard Gates + Playwright Geometry/Real-Click + Visual `read_file` PNG Review | Bắt tận gốc lỗi DOM, click, network và pixel trước khi tới tay người dùng | Tốn thêm 30–60 giây chạy E2E & soi ảnh | STANDARD |

### When to use
Bắt buộc tại Trạm 5 (Agent 6 QA Tester) và Trạm 6 (Agent 13 Adversary Auditor) trước mọi lần đóng task, chốt milestone hoặc phát hành sản phẩm.

### When not to use
Không bỏ qua cho bất kỳ thay đổi UI, CMS, Routing, SEO hoặc Media nào (chỉ có thể bỏ qua bước Android device nếu dự án không có ứng dụng di động).

### Application checklist
- [x] `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` trả `14/14 PASS`.
- [x] Playwright kiểm tra bounding-box sidebar CMS, `.tag-chip`, hairline bar, Mobile `390px` zero-clipping, và kích thước `#chapterStudioCard`.
- [x] Playwright thực hiện click thật trên SEO slug navigation, sliding switches (`aria-checked`), Audio Player transport và Full CMS CRUD.
- [x] Toàn bộ ảnh chụp màn hình PNG thật đã được mở xem trực tiếp bằng `read_file` (Android chụp bằng `adb pull`).

### Evidence / Verification
- Test/benchmark/metric: Triển khai trực tiếp vào quy trình Agent 6 & Agent 13 cho 1Company V2.7.0, chặn 100% chuỗi lỗi `ERR-20261125-007`, `ERR-20261126-008`, `ERR-20261126-009`.
- Before: Báo PASS bằng static audit nhưng vẫn sót lỗi hiển thị và tương tác thật.
- After: Mọi lỗi hình học, click, routing, CMS CRUD và media đều bị chặn trước khi nghiệm thu.
- Environment/version: Windows 11, Node.js v20 LTS, Playwright Chromium, 1Company V2.7.0.

### Limitations / Risks
* Khi phát hiện ảnh PNG chụp ra có bất kỳ vết lệch nào, Agent 6/13 phải trả ngược về sửa triệt để rồi chụp lại và soi lại — không được biện minh "lỗi nhỏ bỏ qua".

### Links
- Related ERR-ID: `ERR-20261124-002`, `ERR-20261125-007`, `ERR-20261126-008`, `ERR-20261126-009`
- Task/ADR: 1Company V2.7.0 Real-Test Verification Protocol
- Files/Tests: [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs)
- Issue/PR/Commit: 1Company V2.7.0 Knowledge Distillation

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Established mandatory Runtime Geometry, Real-Click & Visual PNG Inspection protocol. |

---

## ACQ-20261126-010 — Chuẩn In-Reader Coin Payment Wall & Vòng Lặp Giữ Chân Không Ma Sát (V2.8.0)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `Backend/src/routes.ts`, `Backend/src/store.ts`, `apps/web/app.js`, `apps/web/index.html`, `apps/web/styles.css`, `apps/android/`
- Created at: 2026-11-26
- Updated at: 2026-11-26
- Owner/Agent: `agent-13-auditor`
- Tags: `monetization`, `payment-wall`, `http-402`, `auto-unlock`, `retention-loop`, `author-gifting`, `reading-milestones`, `4-tab-library`
- Supersedes: None
- Superseded by: None

### Context / Problem
Trên các nền tảng đọc truyện / nội dung trả phí theo chương (Webnovel, GoodNovel, Dreame, Radish), điểm rơi chuyển đổi cao nhất xảy ra đúng khoảnh khắc người đọc bấm sang chương khóa khi đang cao trào nhưng không đủ Coin. Nếu ứng dụng chỉ hiển thị thông báo lỗi hoặc đẩy người dùng thoát khỏi trình đọc sang trang ví riêng, tỷ lệ rớt chuyển đổi tăng vọt (`ERR-20261126-010`). Đồng thời, thiếu hệ sinh thái giữ chân (theo dõi tác giả, tặng quà cuối chương, mốc thưởng thời gian đọc, tủ sách 4 tab) khiến phiên đọc ngắn và không hình thành thói quen quay lại hằng ngày.

### Distilled knowledge
Thiết lập chuẩn **Frictionless In-Reader Coin Payment Wall & Retention Loop Standard** đồng bộ xuyên suốt Backend, Web (Desktop + Mobile `390px`) và Android Compose:
1. **Hợp đồng `HTTP 402 INSUFFICIENT_COINS` Chuẩn Hóa:**
   - Khi client gọi endpoint mở khóa chương nhưng ví không đủ Coin, Backend trả đúng mã trạng thái **`HTTP 402 Payment Required`** kèm JSON có cấu trúc: `error: "INSUFFICIENT_COINS"`, `requiredCoins`, `currentCoins`, `shortfall`, `storyId`, `chapterId`, `coinPacks` (4 gói) và `vipPlan`.
2. **In-Reader Recharge Sheet (Payment Wall Tại Chỗ) + Auto-Unlock:**
   - Client chặn phản hồi `402` ngay trong Reader (tuyệt đối không điều hướng rời khỏi chương đang đọc), lưu `pendingUnlockChapter` và bật ngay **In-Reader Recharge Sheet** với:
     - Hiển thị minh bạch số Coin cần / hiện có / còn thiếu.
     - **4 Coin Packs** phân bậc giá trị rõ ràng (ví dụ Starter, Popular/Best Value, Value Bulk, Super/Whale kèm % Bonus Coin).
     - **VIP Alternative Card** đặt ngay bên cạnh/bên dưới như lựa chọn tiết kiệm dài hạn (miễn/giảm phí chương + tắt quảng cáo).
   - Ngay sau khi giao dịch mua Coin Pack hoặc kích hoạt VIP thành công, client **tự động thực thi lại lệnh mở khóa (`Auto-Unlock`)** cho `pendingUnlockChapter`, đóng Payment Wall và mở liền mạch nội dung chương mà người dùng không phải thao tác thêm lần nào.
3. **Vòng Lặp Giữ Chân & Tăng ARPU (4 Trụ Cột Retention Loop):**
   - **Author Profile & Follow:** Trang/sheet hồ sơ tác giả hiển thị tiểu sử, danh sách tác phẩm, số người theo dõi và nút **Follow / Following** lưu bền vững qua API để nuôi kênh giữ chân theo tác giả.
   - **End-of-Chapter Author Gifting:** Khối **Tặng quà tác giả** ngay cuối mỗi chương (nhiều mức quà bằng Coin kèm bộ đếm/bảng vinh danh) tạo sink Coin tự nhiên và gắn kết cảm xúc người đọc với tác giả.
   - **Reading Time Milestones:** Bộ đếm thời gian đọc hằng ngày theo các mốc thưởng rõ ràng (ví dụ `5 phút`, `15 phút`, `30 phút`, `60 phút`) với nút **Claim Bonus Coins** thật giúp kéo dài thời lượng phiên và tạo thói quen mở app mỗi ngày.
   - **4-Tab Library:** Tủ sách chuẩn 4 tab riêng biệt (ví dụ *Reading / History*, *Bookmarks / Saved*, *Unlocked / Purchased*, *Following / Updates*) giúp người dùng quay lại mạch đọc, chương đã mua và tác giả theo dõi chỉ trong 1 chạm.

### Current optimal solution
Áp dụng trọn bộ đặc tả kiến trúc, hợp đồng `HTTP 402`, mẫu UI Payment Wall + 4 trụ cột Retention và kiểm thử Playwright Mobile `390px` tại Mục 8 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Báo lỗi toast thiếu coin hoặc chuyển hướng ra trang Ví ngoài Reader + thư viện 1 danh sách đơn | Code ban đầu nhanh | Đứt mạch cảm xúc đọc, rơi rớt người dùng trước khi thanh toán, thiếu lý do quay lại hằng ngày | DEPRECATED |
| `HTTP 402 INSUFFICIENT_COINS` $\rightarrow$ In-Reader Payment Wall (4 Coin Packs + VIP) $\rightarrow$ Auto-Unlock + 4 trụ cột Retention Loop | Giữ trọn mạch đọc, tối đa hóa tỷ lệ nạp Coin/VIP, tăng thời lượng phiên & D1/D7 retention theo chuẩn app $10M+/tháng | Cần quản lý chặt state `pendingUnlockChapter` và test E2E luồng thanh toán ở cả `1440px`, `390px` & Android | STANDARD |

### When to use
Mọi nền tảng nội dung số có mô hình Freemium / Micro-transaction / Subscription: Tiểu thuyết, Truyện tranh, Audiobook, Khóa học trả từng bài, Báo chí trả phí, Game/App có vật phẩm tiêu hao Coin/Gem.

### When not to use
Không áp dụng Payment Wall Coin hay Author Gifting cho phần mềm công cụ nội bộ (Internal Enterprise Tool / B2B Admin-only) không có người dùng cuối trả phí theo đơn vị nội dung.

### Application checklist
- [x] Backend trả `HTTP 402` với `code/error: "INSUFFICIENT_COINS"` kèm `requiredCoins`, `currentCoins`, `shortfall`.
- [x] In-Reader Recharge Sheet hiển thị đủ **4 Coin Packs** + **VIP alternative** ngay trong trình đọc (không đá văng khỏi Reader) trên cả Desktop, Mobile `390px` và Android.
- [x] Sau khi mua gói Coin hoặc VIP thành công, hệ thống tự động **Auto-Unlock** chương đang chờ và hiển thị nội dung chương tức thì.
- [x] Có đủ 4 trụ cột Retention Loop nối API thật: **Author Profile/Follow**, **End-of-Chapter Author Gifting**, **Reading Time Milestones** và **4-Tab Library**.
- [x] Đã kiểm chứng luồng `Paywall -> Payment Wall -> Purchase -> Auto-Unlock` bằng Playwright ở viewport `390×844` và trên Android Compose.

### Evidence / Verification
- Test/benchmark/metric: Kiểm thử End-to-End luồng ví `0 Coin` bấm mở khóa chương trả phí $\rightarrow$ xác nhận phản hồi `HTTP 402 INSUFFICIENT_COINS` $\rightarrow$ In-Reader Payment Wall bật lên hiển thị đủ 4 Coin Packs + VIP option $\rightarrow$ thực hiện nạp pack $\rightarrow$ xác nhận số dư cập nhật và chương tự động mở khóa (`Auto-Unlock`) thành công; đồng thời xác minh persist cho Author Follow, End-of-Chapter Gifting, Reading Milestones claim và chuyển đủ 4 tab Library trên Web (`1440px` + `390px`) & Android.
- Before: Thiếu In-Reader Payment Wall khi gặp `402`, người đọc phải thoát trình đọc tìm chỗ nạp coin, thiếu hệ sinh thái giữ chân tác giả/quà tặng/mốc đọc/tủ sách 4 tab.
- After: Trải nghiệm nạp Coin/VIP và mở khóa diễn ra khép kín trong 1 chạm ngay trong Reader cùng đầy đủ vòng lặp giữ chân chuẩn thương mại.
- Environment/version: Windows 11, Node.js v20 LTS, Playwright Chromium (`390×844` & `1440×900`), Android Compose, 1Company V2.8.0.

### Limitations / Risks
* Khi tích hợp cổng thanh toán thật (Google Play Billing, Stripe, VNPay, MoMo), luôn giữ nguyên cơ chế xác thực biên lai phía Backend (server-side receipt verification) trước khi cộng Coin và kích hoạt Auto-Unlock; tuyệt đối không tin tưởng lệnh cộng Coin từ phía client.

### Links
- Related ERR-ID: `ERR-20261126-010`
- Task/ADR: 1Company V2.8.0 Frictionless Payment Wall & Retention Loop Standard
- Files/Tests: [PROJECT_ERROR.md](PROJECT_ERROR.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md)
- Issue/PR/Commit: 1Company V2.8.0 Knowledge Base Update

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Codified Frictionless In-Reader Coin Payment Wall (`HTTP 402` -> 4 Packs + VIP -> Auto-Unlock) & 4-pillar Retention Loop as STANDARD. |

---

## ACQ-20261127-011 — Chuẩn V2.9.0 Free-User Monetization, Clean Click/Opaque Surface Craft, Sheen CTAs, Legal & Smart 1–4★ vs 5★ Rating

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `apps/android/` (Compose Surfaces/Cards/Buttons, `NovelLocalStore.kt`, `CoverBitmapCache`, WorkManager Push Reminders, Smart Rating Dialog), `apps/web/` (Sheen CTAs, Web-to-App Install Funnel, Stripe Checkout, `/privacy`, `/terms`), `Backend/src/routes.ts`, `Backend/src/store.ts`
- Created at: 2026-11-27
- Updated at: 2026-11-27
- Owner/Agent: `agent-13-auditor`
- Tags: `v2.9.0`, `free-user-monetization`, `rewarded-ad-ladder`, `check-in-2x`, `push-reminders`, `clean-click`, `opaque-surface`, `anr-zero`, `sheen-cta`, `web-to-app`, `stripe-checkout`, `legal-privacy-tos`, `smart-rating`
- Supersedes: None
- Superseded by: None

### Context / Problem
Trong các ứng dụng tiêu dùng freemium (Novel, Audiobook, Game, SaaS Mobile/Web), trên 90–95% người dùng ban đầu là **free-user** chưa nạp tiền ngay. Nếu sản phẩm chỉ tối ưu paywall trả phí (`ACQ-20261126-010`) mà thiếu động cơ kiếm tiền từ quảng cáo thưởng, lịch nhắc quay lại đa điểm, phễu chuyển lưu lượng Web sang App/Stripe, chứng từ pháp lý và cơ chế định tuyến đánh giá thông minh, dự án sẽ bỏ lỡ phần lớn LTV và rủi ro đánh giá thấp trên Play Store. Đồng thời, ở tầng kỹ thuật Android Compose, những chi tiết tưởng nhỏ như `Surface` bán trong suốt + `shadowElevation`, `.clickable` chưa clip bo góc, nút cố định chiều cao gộp icon+copy dài và decode ảnh/JSON trên Main Thread tạo cảm giác thiếu chỉn chu và nguy cơ ANR (`ERR-20261127-011`).

### Distilled knowledge
Thiết lập **V2.9.0 Free-User Monetization, Clean Click/Opaque Surface Craft, Sheen CTAs, Legal & Smart 1–4★ vs 5★ Rating Standard** làm chuẩn mặc định cho mọi dự án 1Company tương lai:

1. **Clean Click, Opaque Elevated Surface & Adaptive CTA Craft (Compose):**
   - **Opaque Elevated Surface Rule:** Mọi Compose `Surface` đặt `shadowElevation > 0.dp` **BẮT BUỘC** dùng màu nền đục 100% (`alpha == 1f`, ví dụ mã hex cứng `#FFF7F5` / `#FFFFFF` thay vì `Accent.copy(alpha = 0.08f)`). Khi cần tint bán trong suốt, đặt `shadowElevation = 0.dp` và nhấn bằng `BorderStroke`.
   - **Clean Click Rule:** Mọi card truyện, ảnh bìa hoặc khối bo góc bắt buộc gọi `.clip(RoundedCornerShape(...))` **trước** `.clickable(...)`, hoặc dùng `clickable(interactionSource = ..., indication = null)` kèm phản hồi nhấn sạch — tuyệt đối không để ripple vẽ ô xám vuông lem khỏi góc bo.
   - **Adaptive Button & Copy Budget:** Nút có icon và thưởng không dùng chiều cao cứng chật hẹp; đặt `heightIn(min = 44.dp)`, dùng Vector Icon (0 emoji thô như `✏`), giữ nhãn ngắn (`"Write Review"`) và tách phần thưởng thành pill riêng (`"+5"`), kèm `maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis`.
2. **ANR-Zero Main-Thread Protection (`Dispatchers.IO`):**
   - Toàn bộ thao tác giải mã ảnh (`BitmapFactory.decodeStream` kèm `inSampleSize` & LRU cache) và nạp/parse dữ liệu seed (`loadSeedBundle`) bắt buộc chạy bất đồng bộ trên **`Dispatchers.IO`** (`produceState` / `LaunchedEffect` + `withContext(Dispatchers.IO)`), giữ UI thread luôn rảnh cho render `60–120fps`.
3. **High-Converting Glossy Sheen CTAs (Web & Android):**
   - Các nút chuyển đổi mũi nhọn (VIP Upgrade, Best-Value Coin Pack, Claim Bonus, Unlock Chapter, Get App) áp dụng hiệu ứng **diagonal light-sheen sweep** mượt mà chu kỳ `3.2s–4s`: trên Web dùng `::after` + `@keyframes` dịch chuyển `transform: translateX(...)` (0 `transition: all`, tôn trọng `@media (prefers-reduced-motion: reduce)`); trên Android Compose dùng `rememberInfiniteTransition` + `Modifier.drawWithContent` vẽ vệt `Brush.linearGradient` chéo nhẹ.
4. **Free-User Monetization & Retention Engine:**
   - **10-Tier Rewarded Ad Ladder:** Thang xem quảng cáo thưởng 10 bậc mỗi ngày (`1/10 → 10/10`) trả Coin tăng dần + rương thưởng mốc (`Tier 3 / 6 / 10`), có chống replay/idempotency phía Backend và khóa Google Official Test Rewarded ID (`ca-app-pub-3940256099942544/5224354917`) trong mọi bản dev/test.
   - **2× Check-In Ad Double:** Ngay sau khi người dùng nhận thưởng điểm danh ngày, bật lựa chọn 1 chạm **"Watch Ad to 2× Coins"** nhân đôi Coin điểm danh qua callback quảng cáo thưởng đã xác thực.
   - **3×/Day Scheduled Push + Unfinished Reading/Audio Reminders:** Lập lịch thông báo 3 khung giờ vàng (Sáng `08:30`, Trưa `12:30`, Tối `20:30` qua Android `WorkManager` / Notification Channels + đồng bộ Backend Inbox) kết hợp nhắc thông minh khi người dùng còn chương đọc hoặc audiobook nghe dang dở (`progress < 95%`, quá `12h` chưa quay lại), luôn tôn trọng cài đặt opt-in và giờ nghỉ.
5. **Web-to-App Install Funnel, Web Stripe Checkout & Legal Compliance:**
   - **Web-to-App Install Funnel:** Smart install banner + nút **Get App** trên Web Mobile/Desktop dẫn mượt sang Google Play / tải APK kèm deep-link ngữ cảnh (`/novel/:slug`, `/chapter-:n`) và ưu đãi Coin khi đăng nhập App.
   - **Web Stripe Checkout:** Kênh thanh toán Coin Pack & VIP trực tiếp trên Web qua Stripe Checkout Session (`POST /api/v1/payments/stripe/checkout` + verify webhook signature + chế độ Sandbox/Test tự động khi chưa cấu hình biến môi trường `STRIPE_SECRET_KEY`, tuyệt đối không hardcode secret key) giúp tránh phí 30% chợ ứng dụng trên lưu lượng Web mà vẫn giữ **Auto-Unlock** tức thì.
   - **Legal Compliance (`/privacy`, `/terms`):** Xuất bản sẵn 2 trang pháp lý hoàn chỉnh **Privacy Policy** (`/privacy`) và **Terms of Service** (`/terms`), gắn liên kết rõ ràng ở Web Footer, Payment Wall/Checkout và Android Settings/Profile để vượt duyệt Google Play, AdMob và Stripe.
6. **Smart 1–4★ Internal Feedback vs 5★ Play Store Rating Router:**
   - Kích hoạt hộp thoại đánh giá đúng khoảnh khắc hài lòng (sau khi hoàn thành chuỗi đọc/nghe hoặc nhận mốc thưởng) với bộ chọn 5 sao:
     - **1–4★** $\rightarrow$ điều hướng **nội bộ** sang form góp ý chi tiết trong app (`POST /api/v1/feedback`, đồng bộ thẳng về bảng Moderation/Feedback trên Admin CMS) để đội ngũ xử lý nhanh lỗi sản phẩm.
     - **5★** $\rightarrow$ điều hướng sang **Google Play Store / In-App Review API** để chuyển hóa người dùng hài lòng thành điểm xếp hạng công khai.
     - *Lưu ý tuân thủ chính sách Play:* Không khóa hoặc ép thưởng Coin phụ thuộc vào việc phải chọn 5★ (mọi phần thưởng review phải trung lập hoặc tự nguyện không điều kiện số sao).

### Current optimal solution
Áp dụng trọn bộ pattern kỹ thuật, đoạn code Kotlin Compose/CSS mẫu, hợp đồng API và checklist nghiệm thu tại **Mục 9** trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Chỉ làm Paywall trả phí, dùng `Surface` bán trong suốt + shadow, `.clickable` thô, decode trên Main Thread, thiếu Legal & 1 nút Rate chung | Tiết kiệm thời gian ngắn hạn | Hỏng thẩm mỹ chọn gói/chạm card, rủi ro ANR, bỏ phí 95% free-user, không qua duyệt Play/Stripe, dễ hứng bão đánh giá 1–3★ công khai | DEPRECATED |
| Chuẩn V2.9.0 (Opaque Elevated Surface + Clean Click + `Dispatchers.IO` + Sheen CTAs + 10-Tier Ad Ladder + 2× Check-In + 3×/Day Push + Web-to-App/Stripe + Legal + Smart 1–4★ vs 5★ Router) | UI Compose sắc nét không vết gợn, 0 ANR, tối đa hóa ARPU từ cả free-user lẫn payer, sẵn sàng duyệt Play Store/Stripe/AdMob và bảo vệ rating 4.8★+ | Cần giữ đồng bộ chính sách Play (không ép 5★ lấy thưởng) và khóa chặt AdMob Test / Stripe Env | STANDARD |

### When to use
Mọi sản phẩm Consumer Mobile + Web Freemium của 1Company (Truyện/Audiobook, Game, EdTech, Media, Utility App, AI App) hướng tới xuất bản Google Play, kiếm tiền đa kênh (Ads + IAP + Web Stripe) và tăng trưởng dài hạn.

### When not to use
Không bật 10-tier rewarded ads, 2× check-in hay smart Play Store rating cho phần mềm quản trị nội bộ doanh nghiệp (B2B Internal Admin Tool) không có người dùng tiêu dùng miễn phí hoặc không phát hành trên Google Play; tuy nhiên **vẫn luôn áp dụng** 3 luật kỹ thuật cốt lõi (Opaque Elevated Surface, Clean Click và `Dispatchers.IO` ANR-Zero) cho mọi dự án Android Compose.

### Application checklist
- [x] 0 Compose `Surface` nào kết hợp màu bán trong suốt (`alpha < 1f`) với `shadowElevation > 0.dp`.
- [x] 100% story cards & cover thumbnails áp dụng `.clip(shape)` trước `.clickable(...)` hoặc `indication = null` (0 ô xám vuông khi chạm).
- [x] 100% nút hành động có icon + thưởng dùng `heightIn(min = 44.dp)`, vector icon (0 emoji `✏`), copy ngắn + pill thưởng riêng.
- [x] 100% `BitmapFactory.decodeStream` và `loadSeedBundle` chạy trên `Dispatchers.IO` (0 blocking I/O trên Main Thread).
- [x] Glossy Sheen CTAs hoạt động mượt trên Web (`transform` sweep, 0 `transition: all`, hỗ trợ `prefers-reduced-motion`) & Android Compose (`drawWithContent`).
- [x] Đầy đủ 10-tier rewarded ad ladder, 2× check-in ad double, 3×/ngày push reminders + nhắc đọc/nghe dang dở, Web-to-App install funnel, Web Stripe checkout (test/env-safe), `/privacy` + `/terms` và smart 1–4★ internal feedback vs 5★ Play Store routing.

### Evidence / Verification
- Test/benchmark/metric: Kiểm chứng tích hợp xuyên suốt Android Compose (`360dp–412dp`), Web (`1440×900` & `390×844`) và Backend Node/TS trên NextAI Novel V2.9.0; chạy `node scripts/verify.mjs` đạt `11/11 PASS` (0 live AdMob ID, 0 secret leak, 11/11 memory entries hợp lệ).
- Before: Card Payment Wall lộ hình chữ nhật xám đục, chạm card truyện hiện ô xám vuông, nút `"✏ Write Review (+5 Coins)"` cắt chữ, decode ảnh/seed chạy Main Thread, thiếu toàn bộ động cơ monetization/push cho free-user, thiếu Web-to-App/Stripe/Legal và smart rating.
- After: Bề mặt Compose sạch không vết bóng đục, chạm mượt không lem vuông, CTA Sheen sắc nét không cắt chữ, UI thread giải phóng khỏi I/O, khép kín toàn bộ phễu kiếm tiền free-user, pháp lý `/privacy` + `/terms` và bộ định tuyến đánh giá 1–4★ vs 5★.
- Environment/version: Windows 11, Node.js v20 LTS, JDK 17, Android Compose Material 3, Playwright Chromium, 1Company V2.9.0.

### Limitations / Risks
* Khi phát hành chính thức lên Google Play: (1) tuân thủ chính sách Google Play Review Policy — không ràng buộc thưởng Coin với việc chọn 5★, (2) giữ quyền thông báo Android 13+ (`POST_NOTIFICATIONS`) theo luồng xin phép có ngữ cảnh (soft-prompt) và cho phép tắt từng loại nhắc nhở trong Settings, (3) chỉ đưa Live Stripe / Live AdMob keys qua biến môi trường server / bản release có Human Approval trong `Tasksrequiring.md`.

### Links
- Related ERR-ID: `ERR-20261124-003`, `ERR-20261125-006`, `ERR-20261126-010`, `ERR-20261127-011`
- Task/ADR: 1Company V2.9.0 Free-User Monetization, Clean Compose Craft & Smart Rating Standard
- Files/Tests: [PROJECT_ERROR.md](PROJECT_ERROR.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- Issue/PR/Commit: 1Company V2.9.0 Knowledge Base Update

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-27 | agent-13-auditor | Codified V2.9.0 Free-User Monetization, Clean Click/Opaque Surface Craft, ANR-Zero IO, Sheen CTAs, Web-to-App/Stripe, Legal & Smart 1–4★ vs 5★ Rating Standard. |

---

## ACQ-20261127-012 — Chuẩn Real Google AdMob/AdSense Test SDK, In-Chapter Prose Native Ads & Interactive 16-Screen Visual HTML Prototype Studio (V2.9.5)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `apps/android/` (`RealAdMobBannerView`, `RealAdMobNativeAdCard`, Interstitial/Rewarded), `apps/web/` (AdSense Test + In-Chapter Native Ads), `Backend/src/routes.ts` (`/api/v1/ads/config`, `/prototype`, `/api/v1/prototype/layout`), `prototype/nextai-visual-studio.html`
- Created at: 2026-11-27
- Updated at: 2026-11-27
- Owner/Agent: `agent-13-auditor`
- Tags: `admob-sdk`, `adsense-test`, `native-in-chapter-ads`, `prototype-studio`, `drag-resize`, `real-artwork`, `non-destructive-sync`, `v2.9.5`
- Supersedes: None
- Superseded by: None

### Context / Problem
Ở giai đoạn tăng RPM quảng cáo cho người dùng miễn phí và rút ngắn chu kỳ chỉnh sửa giao diện cùng Chủ tịch/Product Owner, có 2 nút thắt lớn: (1) banner quảng cáo đơn lẻ ngoài trang chủ có RPM thấp hơn nhiều so với quảng cáo Native xen kẽ tự nhiên trong luồng đọc (mỗi 3 đoạn văn) nhưng cần tích hợp SDK thật của Google ở chế độ Test an toàn tuyệt đối (0 live ID, 0 rò rỉ bộ nhớ `NativeAd`), và (2) việc tinh chỉnh pixel vị trí/kích thước/ảnh bìa/nút bấm qua lời mô tả tốn nhiều vòng lặp nếu thiếu một **Visual HTML Prototype Studio** tương tác kéo thả trực tiếp ngay trên trình duyệt mà vẫn đồng bộ nguyên vẹn về dự án.

### Distilled knowledge
1. **Real Google AdMob Test SDK (Android `play-services-ads:23.6.0`):**
   - Khóa cứng Google Official Test Publisher `3940256099942544`: Banner (`/6300978111`), Native (`/2247696110`), Interstitial (`/1033173712` mỗi 3 chương), Rewarded (`/5224354917`).
   - Mọi `RealAdMobNativeAdCard` **bắt buộc** gọi `ad.destroy()` trong `DisposableEffect { onDispose { ... } }` để không rò rỉ bộ nhớ khi cuộn chương dài.
   - Chèn In-Chapter Prose Native Ads tự nhiên mỗi `3` đoạn văn + End-of-Chapter Native + Discover In-Feed + Story Detail Native, và **ẩn 100%** khi user là VIP.
2. **Official Web Google AdSense Test (`ca-pub-3940256099942544`, `data-adtest="on"`):**
   - Triển khai 5 vị trí chuẩn (Top Banner `1000000001`, Discover In-Feed `1000000002`, Story Detail `1000000003`, In-Chapter In-Article mỗi 3 đoạn `1000000004`, End-of-Chapter `1000000005`), điều phối động từ `GET /api/v1/ads/config` để CMS có thể tinh chỉnh tần suất mà không cần build lại.
3. **Zero-CDN Interactive 16-Screen Visual HTML Prototype Studio (`prototype/nextai-visual-studio.html` & `/prototype`):**
   - Kiến trúc 1 file HTML tự chứa không phụ thuộc CDN ngoài, mở được cả qua HTTP (`/prototype`) lẫn offline (`file:///`) nhờ bộ phân giải ảnh hai chế độ `resolveRealAssetUrl()` (`/cdn/...` khi chạy HTTP và `../Backend/assets/...` khi mở file cục bộ) — 100% ảnh bìa raster thật (0 SVG placeholder).
   - Cung cấp đủ 16 màn hình sản phẩm (`splash`, `intro_genres`, `intro_language`, `discover`, `rank`, `short`, `library`, `tags`, `detail`, `reader`, `audio_player`, `store`, `payment_wall`, `rewards`, `wallet`, `settings`), hỗ trợ kéo thả đổi thứ tự block, kéo tay cầm thay đổi kích thước `W×H px` trực tiếp, chọn ảnh bìa/icon nút trong Inspector, Undo/Redo, auto-save `localStorage`, Export/Import JSON, và lưu nguyên tử về server qua `GET/PUT /api/v1/prototype/layout` (`Backend/data/ui_layout_override.json`).
   - Topbar Studio ẩn thanh tab màn hình trùng lặp ở `<= 2120px` để đảm bảo `0px` tràn ngang tại `1440px` (`Export` và `Save to Project` luôn nằm gọn trong màn hình); mọi cập nhật schema phải merge không phá hủy dữ liệu người dùng đã lưu.

### Current optimal solution
Áp dụng trọn bộ cấu trúc AdMob/AdSense Test SDK, công thức chèn In-Chapter Native Ads mỗi 3 đoạn và kiến trúc Zero-CDN Interactive Prototype Studio tại **Mục 10** trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Mock quảng cáo tĩnh bằng thẻ div/Compose giả & thiết kế UI qua ảnh tĩnh | Dựng nhanh ban đầu | Không kiểm chứng được SDK thật/lifecycle AdMob, khó duyệt bố cục tương tác nhanh cùng Chủ tịch | DEPRECATED |
| Real AdMob/AdSense Test SDK + In-Chapter Native (3p, VIP-hidden) + Zero-CDN 16-Screen Interactive Prototype Studio | Kiểm chứng thật SDK trên Galaxy A07 (`CRASH=0`), tối ưu RPM tự nhiên, rút ngắn 5× thời gian chốt UX trực quan với `0` mất mát layout | Cần tuân thủ khóa Test Publisher `3940256099942544` và merge không phá hủy `ui_layout_override.json` | STANDARD |

### When to use
Mọi ứng dụng/web nội dung freemium (Truyện, Tin tức, Podcast/Audio, Học tập, Giải trí) có quảng cáo đa vị trí và cần công cụ duyệt/tinh chỉnh layout trực quan đa màn hình trước hoặc song song khi build Web/Android.

### When not to use
Không chèn In-Chapter Native Ads vào sản phẩm B2B trả phí 100% hoặc giao diện quản trị nội bộ không chạy quảng cáo; vẫn có thể tái sử dụng Interactive Visual HTML Prototype Studio cho mọi loại sản phẩm.

### Application checklist
- [x] Android tích hợp `play-services-ads:23.6.0` khóa Test Publisher `3940256099942544` (`UNSAFE_ADMOB_COUNT == 0`) với `ad.destroy()` trong `DisposableEffect`.
- [x] Web tích hợp AdSense Test (`ca-pub-3940256099942544`, `data-adtest="on"`) qua `GET /api/v1/ads/config`, ẩn 100% với VIP.
- [x] Prototype Studio chạy 0-CDN, đủ 16 màn hình tiếng Anh, `64/64` ảnh thật qua `resolveRealAssetUrl()`, `0px` topbar overflow tại `1440px`, và sync không phá hủy qua `/api/v1/prototype/layout`.

### Evidence / Verification
- Test/benchmark/metric: Android `39/39` → `42/42` JUnit PASS + chạy thật trên Samsung Galaxy A07 (`CRASH=0 ANR=0`); Backend `56/56` → `60/60` PASS; Playwright Chromium kiểm định `16/16` màn hình Prototype Studio (`64/64` ảnh thật, `0` lỗi console/network, `overflowX: 0`, `saveRight: 1428 <= 1440`); `14/14` Hard Gates `VERIFIED_AND_ACCEPTED`.
- Before: Quảng cáo chỉ là card mock chưa gắn SDK thật, thiếu vị trí Native trong mạch đọc, và chưa có công cụ kéo thả chỉnh layout live.
- After: SDK AdMob/AdSense Test hoạt động thật xuyên suốt 5–6 vị trí (có In-Chapter 3p Native), và Prototype Studio 16 màn hình cho phép chỉnh từng pixel & lưu trực tiếp về Backend.
- Environment/version: Windows 11, Node.js v20 LTS, Android SDK + Samsung Galaxy A07 (Android 16), Playwright Chromium, 1Company V2.9.5–V2.9.6.

### Limitations / Risks
* Khi chuyển lên production: chỉ thay Test Publisher `3940256099942544` bằng Live AdMob/AdSense IDs trong nhánh release sau khi có Human Approval ghi nhận ở `Tasksrequiring.md`.

### Links
- Related ERR-ID: `ERR-20261124-003`, `ERR-20261127-012`
- Task/ADR: NextAI Novel V2.9.5 Real AdMob/AdSense Test SDK & Interactive Prototype Studio
- Files/Tests: [PROJECT_ERROR.md](PROJECT_ERROR.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- Issue/PR/Commit: `0b8ae10`, `867040e`, `fc1d522`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-27 | agent-13-auditor | Codified Real AdMob/AdSense Test SDK, In-Chapter Native Ads & 16-Screen Interactive Prototype Studio as STANDARD. |

---

## ACQ-20261127-013 — Chuẩn Flash Screen Sạch, Onboarding 2 Bước, Tách Bạch Ngôn Ngữ App vs Nội Dung/Audio, CMS Đa Ngôn Ngữ & Căn Đáy Nút Hero (`0px` Delta) (V2.9.6)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `Backend/src/store.ts`, `Backend/src/routes.ts`, `apps/web/` (`index.html`, `styles.css`, `app.js`, `cms.html`, `cms.css`, `cms.js`), `apps/android/` (`AppLocalization.kt`, `SplashAndIntroScreens.kt`, `NextAiNovelScreens.kt`), `prototype/nextai-visual-studio.html`
- Created at: 2026-11-27
- Updated at: 2026-11-27
- Owner/Agent: `agent-13-auditor`
- Tags: `flash-screen`, `onboarding-intro`, `genre-personalization`, `i18n-split`, `content-language`, `cms-multilang`, `sticky-audio-bar`, `hero-bottom-align`, `v2.9.6`
- Supersedes: None
- Superseded by: None

### Context / Problem
Khi đưa ứng dụng nội dung (Novel/Audiobook/Media) ra thị trường toàn cầu, người dùng rất thường muốn dùng **giao diện ứng dụng bằng tiếng Anh** (hoặc ngôn ngữ quen thuộc) nhưng đọc/nghe **truyện bằng tiếng Việt** (hoặc ngôn ngữ bản địa), đồng thời mong đợi ứng dụng hiểu ngay thể loại yêu thích ngay lần mở đầu tiên. Nếu gộp chung một biến ngôn ngữ duy nhất, màn Flash/Intro bị nhồi thông tin debug, thanh mini audio không dính cố định ở đáy màn hình, hoặc 2 nút CTA trong Spotlight Hero lệch đáy so với ảnh bìa (`ERR-20261127-012`, `ERR-20261127-013`), trải nghiệm sản phẩm sẽ kém chuyên nghiệp và mất tính cá nhân hóa.

### Distilled knowledge
1. **Ultra-Clean 1-Block Flash Screen:**
   - Chỉ giữ đúng 1 khối sạch: Logo thương hiệu + tagline ngắn + 3 bìa sách xòe quạt + thanh tải siêu mảnh `3px` ở đáy. Cấm đặt thẻ trạng thái SDK/debug, ghi chú phiên bản test hay badge nền màu rườm rà lên màn Flash.
2. **2-Step First-Run Onboarding (Priority Genres + Concise World Language Picker):**
   - **Bước 1 (Favorite Genre Cards):** Hiển thị thẻ thể loại dễ bấm chọn, lưu qua `POST /api/v1/users/categories`; Backend & App tự động đẩy truyện khớp thể loại yêu thích lên đầu các danh sách Discover/Featured/List, và cho phép Admin bật/tắt luồng này ngay tại CMS M06 (`prioritizeFavoriteGenres`, `introOnboardingEnabled`).
   - **Bước 2 (30 World Languages Picker):** Tiêu đề thật ngắn gọn (**`Choose Language`** / **`Chọn ngôn ngữ`**), bỏ thẻ `Live UI Preview` thừa, chỉ giữ **duy nhất 1 nút `Next`** (`Tiếp theo`) rộng toàn phần ở đáy (không thêm nút `Back` thừa).
3. **Decoupled App UI Language vs Content & Audio Language (Full-Stack + CMS):**
   - Tách độc lập 2 trường trạng thái qua `PATCH /api/v1/users/me/languages`:
     - **`uiLanguage` (App Language — 30 ngôn ngữ thế giới + 10 bộ từ điển `UI_I18N` / `AppStrings`):** Dịch toàn bộ menu, nhãn nút và giao diện cứng của app.
     - **`contentLanguage` (Content & Audio Language — `all`, `en`, `vi`, `es`, `id`, `zh-CN`, `ja`, `ko`, `fr`, `pt`, `th`):** Lọc danh mục truyện trả về từ Backend (`/api/v1/story/list`, `/discover`, `/featured`, `/top-trending`, `/latest`, `/search`) và định tuyến đúng giọng đọc HLS/TTS (`vi-VN`, `en-US`, v.v.) bất kể `uiLanguage` đang là gì.
   - **Admin CMS đa ngôn ngữ:** M03 Story Catalog có bộ lọc `#storyLangFilter`, cột `Language` và trường chọn `#sdContentLang` trong Create/Edit (kèm safe object formatter cho `storyType` và `.row-actions { flex-wrap: wrap; gap: var(--space-2); }`); M04 Chapter Audio có `#chAudioLangSelect` để gắn `audioLanguage` cho từng chương.
4. **1-Row Legal, Sticky Bottom `AudioMiniPlayerBar` & Pixel-Exact Hero Bottom Alignment:**
   - **Settings Legal Row:** Đặt `Privacy Policy` và `Terms of Service` trên cùng **1 hàng ngang** gọn gàng.
   - **Sticky Bottom AudioMiniPlayerBar (`3px` scrubber):** Web dùng `position: fixed; bottom: 0` (chừa padding-bottom hợp lý), Android dùng `Scaffold(bottomBar)` + `navigationBarsPadding()`.
   - **Spotlight Hero Bottom-Aligned Single-Row CTAs (`0px` delta):** Bỏ icon Play trên nút chính `Read Ch. 1`, khóa `Read Ch. 1` + `+ Library` trên **1 hàng duy nhất (`flex-wrap: nowrap`)**, và ghim đáy hàng nút thẳng khít với đáy `Hero Book Cover`:
     - **Web & Studio CSS:** Container Hero đặt `align-items: stretch`, ảnh bìa đặt `align-self: flex-start`, cột phải đặt `display: flex; flex-direction: column`, hàng nút đặt `margin-top: auto`.
     - **Android Compose:** Cột phải đặt `Modifier.weight(1f).heightIn(min = 162.dp)` với `verticalArrangement = Arrangement.SpaceBetween`.

### Current optimal solution
Áp dụng trọn bộ pattern kiến trúc, API contract và CSS/Compose chuẩn tại **Mục 10** trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Gộp 1 biến ngôn ngữ chung, bỏ qua onboarding chọn thể loại, đặt Hero `align-items: flex-start` + icon Play thừa | Ít mã nguồn hơn | Không phục vụ được user dùng UI tiếng Anh đọc truyện tiếng Việt; màn đầu thiếu cá nhân hóa; nút Hero rớt dòng hoặc treo lơ lửng lệch đáy ảnh bìa | DEPRECATED |
| Chuẩn V2.9.6 (Clean Flash + 2-Step Onboarding + Split `uiLanguage`/`contentLanguage` + CMS Multi-Lang + 1-Row Legal + Sticky Bottom Audio + Stretch Bottom-Aligned Hero) | Cá nhân hóa nội dung ngay từ phiên 1, hỗ trợ đa ngôn ngữ thực chiến trên toàn cầu, giao diện sạch tinh gọn và căn lề đáy `0px` đồng nhất 3 nền tảng | Cần giữ đồng bộ key dịch giữa Web, Android và JUnit assertions | STANDARD |

### When to use
Mọi sản phẩm đa ngôn ngữ & đa nội dung (Novel, Audiobook, Video/Short Drama, Podcast, Tin tức, E-Learning) phục vụ người dùng toàn cầu trên Web, Admin CMS và Android/iOS.

### When not to use
Không bắt buộc tách `contentLanguage` nếu sản phẩm là tiện ích nội bộ thuần 1 ngôn ngữ duy nhất không có kho nội dung đa ngôn ngữ; vẫn luôn áp dụng chuẩn **Clean Flash**, **1-Row Legal** và **Flex-Stretch Hero Bottom Alignment**.

### Application checklist
- [x] Flash Screen 1 khối sạch (0 thẻ debug/SDK/version/badge nền thừa).
- [x] Intro 1 (Favorite Genre Cards ưu tiên hiển thị & điều khiển được từ CMS M06) + Intro 2 (`Choose Language` / `Chọn ngôn ngữ`, 30 ngôn ngữ thế giới, duy nhất nút `Next` rộng toàn phần, 0 `Live UI Preview`).
- [x] Tách độc lập `uiLanguage` vs `contentLanguage` (`PATCH /api/v1/users/me/languages`) hoạt động thật (ví dụ UI English + truyện/TTS tiếng Việt `vi-VN`) và chỉnh được trong CMS M03/M04.
- [x] Privacy Policy & Terms of Service hiển thị cùng 1 hàng; `AudioMiniPlayerBar` (`3px` scrubber) dính cố định đáy màn hình.
- [x] `Read Ch. 1` (bỏ icon Play) & `+ Library` cùng 1 hàng và thẳng đáy `Hero Book Cover` (`0px` delta) trên Studio, Web và Android.
- [x] CMS 0 `[OBJECT OBJECT]`, 0 cắt nút `Delete`, Hallmark `sloplint.mjs` chạy riêng từng app đạt `0 FAIL / 0 WARN`.

### Evidence / Verification
- Test/benchmark/metric: Backend `60/60` PASS (`tsc` 0 errors); Hallmark `sloplint.mjs` `0 FAIL / 0 WARN` trên cả Web & CMS; Android `42/42` JUnit PASS (`UNSAFE_ADMOB_COUNT = 0`, Samsung Galaxy A07 live test `CRASH=0 ANR=0`); Playwright Chromium xác minh `coverBottom == readBottom == saveBottom == 450px` (`0px` delta) và `16/16` màn hình Studio PASS; `14/14` Hard Gates `VERIFIED_AND_ACCEPTED`.
- Before: Chưa có Flash/Intro 2 bước, chưa tách ngôn ngữ App vs Nội dung/Audio, CMS chưa có ngôn ngữ truyện, Privacy/Terms xếp 2 hàng, mini audio chưa sticky đáy, và nút Hero bị rớt dòng/lệch đáy bìa.
- After: Toàn bộ trải nghiệm V2.9.6 đồng bộ hoàn chỉnh xuyên suốt Backend, CMS, Web Reader, Android Compose và 16-Screen Prototype Studio với độ chính xác căn lề `0px`.
- Environment/version: Windows 11, Node.js v20 LTS, JDK 17, Android Compose v2.9.6, Samsung Galaxy A07 (Android 16), Playwright Chromium.

### Limitations / Risks
* Khi bổ sung thêm ngôn ngữ mới vào `UI_I18N` / `AppStrings`, luôn chạy kèm bộ kiểm thử JUnit (`NextAiNovelCoreTest`) và kiểm tra độ dài nút trên màn `360dp` để tránh cắt chữ.

### Links
- Related ERR-ID: `ERR-20261127-012`, `ERR-20261127-013`
- Task/ADR: NextAI Novel V2.9.6 Flash/Intro, Split i18n, CMS Multi-Language & Hero Bottom Alignment
- Files/Tests: [PROJECT_ERROR.md](PROJECT_ERROR.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- Issue/PR/Commit: `e95e1ea`, `5594c1b`, `fc1d522`, `288ab0c`, `9a014a4`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-27 | agent-13-auditor | Codified V2.9.6 Flash/Intro, independent App vs Content/Audio language, CMS multi-language, sticky audio bar & 0px Hero bottom alignment as STANDARD. |

---

## ACQ-20261128-014 — Chuẩn Ghép 16 Màn Hình Prototype Studio Vào Android Compose, Flash Coverflow `RGB_565` Tức Thì & Triển Khai Wireless ADB Đa Thiết Bị (V2.9.7)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `apps/android/.../ui/screens/StudioParityScreens.kt`, `SplashAndIntroScreens.kt`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `NovelViewModel.kt`
- Created at: 2026-11-28
- Updated at: 2026-11-28
- Owner/Agent: `agent-13-auditor`
- Tags: `android-compose`, `studio-parity`, `coverflow`, `rgb-565`, `non-blocking-io`, `rank-ui`, `wireless-adb`
- Supersedes: None
- Superseded by: None

### Context / Problem
Sau khi chốt bản thiết kế 16 màn hình trên Prototype Studio (`/prototype`), việc ghép đồng bộ 1:1 vào ứng dụng Android Compose thật thường vấp phải 3 thách thức: (1) file màn hình phình to khó bảo trì, (2) hiệu ứng Flash Coverflow hiển thị 4–5 bìa JPEG độ phân giải cao (~1MB/ảnh) dễ bị đứng placeholder lúc cold-start nếu chờ `awaitAll()` cùng lúc `MobileAds.initialize` đang chạy, và (3) đè badge góc trên thẻ xếp hạng `#1` / lệch tab điều hướng / lỗi cứng `adb -t 1` trên nhiều máy thật Samsung.

### Distilled knowledge
1. **Kiến trúc Module Hóa 16-Screen Parity (`StudioParityScreens.kt`):** Tách toàn bộ cụm màn hình và thành phần mở rộng từ Prototype Studio sang một module sạch độc lập (`DiscoverSubTabsBar`, `TopRankedHotCarousel`, `ShortPromoStripCard`, `StudioRankScreen`, `ShortStudioHeaderAndShowcase`, `TagsBrowseScreen`, `FullAudioPlayerScreen`, `WalletAndNewsScreen`, `SettingsSubscriptionAndWalletCards`, `RewardsStarterAndWeeklyCards`), giữ thứ tự 5 tab đáy chuẩn `Library | Discover | Short | Rank | Settings`, tab active trên Rank chỉ đổi chữ đỏ đậm không đóng khung nút màu, Settings rút gọn đánh giá thành **`Rate us`**, và truyền `showCornerBadge = false` vào `EditorialBookCover` khi hiển thị cạnh số xếp hạng `#1..#N`.
2. **Priority Non-Blocking Splash Coverflow (`RGB_565`):**
   - Với ảnh bìa `.jpg` không có kênh alpha, luôn đặt `BitmapFactory.Options().apply { inSampleSize = 4; inPreferredConfig = Bitmap.Config.RGB_565 }` để giảm **50% RAM** và tăng tốc decode/upload GPU.
   - Pre-warm danh sách `SPLASH_COVER_ASSETS` ngay trong `NovelViewModel.init` trên `Dispatchers.IO` theo thứ tự ưu tiên **5 bìa giữa thấy ngay lập tức** (`cover_02`, `cover_01`, `cover_03`, `cover_08`, `cover_04`, rồi mới tới `05..07`).
   - Trong `@Composable`, dùng `mutableStateMapOf<String, ImageBitmap>()` + `LaunchedEffect(Unit)` gọi từng `launch { CoverBitmapCache.loadAsync(...) }` (cập nhật SnapshotStateMap an toàn trên Main ngay khi từng ảnh xong — **tuyệt đối không dùng `.awaitAll()`**).
   - Hiệu ứng Coverflow chạy chậm (`32s` cycle), trượt đều từ phải sang trái (`Right-to-Left`), dãn sát 2 mép màn hình hiển thị đồng thời **4–5 tấm bìa** với bìa trung tâm phóng lớn nhất + viền crimson focus.
3. **Triển Khai & Kiểm Chứng Đa Máy Thật Wireless ADB:** Không hardcode `-t 1`; luôn `adb start-server`, chờ mDNS settle, parse động `transport_id:(\d+)` cho từng model thật (`SM_A075F` Galaxy A07, `SM_A507FN` Galaxy A50s), cài đặt song song, kiểm tra `CRASH_ANR_LINES=0` và chụp màn hình nhị phân an toàn qua `adb shell screencap -p /sdcard/... && adb pull`.

### Current optimal solution
Áp dụng kiến trúc tại [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 11.1).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Dồn code vào 1 file lớn + `produceState` chờ `.awaitAll()` 8 ảnh `ARGB_8888` + hardcode `adb -t 1` | Viết nhanh ban đầu | Đứng placeholder 5/5 bìa ở cold-start `28%`, badge `#1` đè `"Free"`, vỡ script ADB trên máy thật | DEPRECATED |
| Module `StudioParityScreens.kt` + Priority `RGB_565` non-blocking preload + `showCornerBadge` flag + dynamic Wireless ADB | Cả 5 bìa Splash bật nét tức thì ở `28%`, 16 màn hình khớp Studio 1:1, chạy ổn định 0 crash trên cả Galaxy A07 & A50s | Cần đồng bộ thứ tự `priorityOrder` khi đổi danh sách bìa Splash | STANDARD |

### When to use
Mọi đợt ghép thiết kế Prototype Studio vào ứng dụng Android Compose có Splash Coverflow, bảng xếp hạng đa cột, nhiều màn hình phụ (Tags, Full Audio, Wallet) và kiểm thử trực tiếp trên điện thoại Android thật.

### When not to use
Không dùng `Bitmap.Config.RGB_565` cho ảnh PNG có nền trong suốt (`alpha`); chỉ áp dụng `RGB_565` cho ảnh `.jpg`/bìa sách đục hoàn toàn.

### Application checklist
- [x] `StudioParityScreens.kt` triển khai đủ 16 màn hình đồng bộ Prototype Studio với 5 tab đáy chuẩn `Library | Discover | Short | Rank | Settings`.
- [x] `CoverBitmapCache` dùng `inSampleSize = 4` + `RGB_565` và pre-warm ưu tiên 5 bìa giữa ngay trong `NovelViewModel.init` (không dùng `.awaitAll()`).
- [x] Tab active trên Rank dùng chữ đậm đổi màu không khung nền; Settings dùng nhãn gọn `Rate us`; thẻ Rank tắt `showCornerBadge = false`.
- [x] Cài đặt & xác minh bằng ảnh thật trên Samsung Galaxy A07 & A50s (`CRASH_ANR_LINES = 0`, 5/5 bìa Splash nét & trượt mượt R→L).

### Evidence / Verification
- Test/benchmark/metric: `:app:testDebugUnitTest :app:assembleDebug` PASS (`31.2 MB` APK), `14/14` Hard Gates `VERIFIED_AND_ACCEPTED`, cài thành công trên cả **Samsung Galaxy A07 (`SM_A075F`)** và **Samsung Galaxy A50s (`SM_A507FN`)** với `CRASH_ANR_LINES = 0`; ảnh chụp thật `88_a07_splash_t1.png`, `89_a07_splash_t2.png`, `84_a07_rank_clean.png`, `75..86` xác nhận 100% đạt chuẩn.
- Before: Splash đứng placeholder ở `28%`, badge `#1` đè `"Free"`, Android còn thiếu các màn Tags/Full Audio/Wallet/Rank/Short mới của Prototype Studio.
- After: Trọn bộ 16 màn hình chạy mượt trên Android thật, 5 bìa Coverflow nét căng ngay từ frame đầu.
- Environment/version: Windows 11, Gradle 8.9, JDK 17, Jetpack Compose v2.9.7, Samsung Galaxy A07 & A50s.

### Limitations / Risks
* Khi ghép tiếp sang bản Web Reader, cần giữ cùng bảng màu, thứ tự tab và quy ước không khung màu cho Rank active tab để đảm bảo đồng nhất đa nền tảng.

### Links
- Related ERR-ID: `ERR-20261128-014`
- Task/ADR: NextAI Novel V2.9.7 Android 16-Screen Studio Parity (`969c636`)
- Files/Tests: [PROJECT_ERROR.md](PROJECT_ERROR.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- Issue/PR/Commit: `fb8029b`, `33e4daa`, `7d4440b`, `969c636`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-28 | agent-13-auditor | Codified Android 16-screen Studio parity, non-blocking `RGB_565` Splash Coverflow & multi-device Wireless ADB standard. |

---

## ACQ-20261128-015 — Quy Trình Thiết Kế 3 Bộ Ảnh Google Play Store Tuân Thủ Policy (Gemini Banana + Ảnh Chụp App Thật + Kiểm Chuẩn Play Console)

- Status: STANDARD
- Category: DESIGN
- Component/Module: `store-assets/google-play-drama-novel/`, `build_google_play_3sets.mjs`, `preview-3-sets.html`, `POLICY_COMPLIANCE_REPORT.md`
- Created at: 2026-11-28
- Updated at: 2026-11-28
- Owner/Agent: `agent-13-auditor`
- Tags: `google-play`, `aso`, `store-listing`, `gemini-banana`, `playwright`, `pillow`, `play-policy`, `mobile-tablet-screenshots`
- Supersedes: None
- Superseded by: None

### Context / Problem
Khi chuẩn bị bộ ảnh xuất bản lên Google Play Console (Icon `512×512`, Feature Graphic/Cover `1024×500`, Mobile Screenshots, Tablet 7" & 10" Screenshots), các nhóm thường vấp phải 4 sai lầm nghiêm trọng: (1) để AI tự vẽ giao diện giả hoặc bịa tính năng app không có (vi phạm Google Play Metadata/Deceptive Behavior Policy), (2) dùng ảnh chụp app còn dính banner AdMob Test (`3940256099942544`), thông báo hệ thống hoặc bìa bản quyền bên thứ 3, (3) đưa từ khóa cấm (`"#1"`, `"Best"`, `"Free"`, `"Download Now"`, sao giả) vào Icon/Cover/Caption, và (4) nộp sai định dạng alpha/kích thước Play Console (Cover/Screenshot có kênh alpha RGBA hoặc Tablet cạnh ngắn `< 1080px`).

### Distilled knowledge
Chuẩn hóa dây chuyền sản xuất **3 Bộ Ảnh Google Play Độc Lập Để Duyệt (48 PNG / 3 bộ)** tuân thủ 100% Google Play Policy:
1. **Kết Hợp Design Skills + Gemini Banana Không Chữ:**
   - Kích hoạt đồng bộ `aso` (specs & policy), `ui-ux-pro-max` (`search.py --design-system`), `banner-design`, `brand`, `image` để định hướng **3 concept khác biệt rõ rệt** (ví dụ: *Set 1 Daylight Editorial Velvet Crimson*, *Set 2 Nocturnal Midnight & Rose Gold*, *Set 3 Warm Romance Parchment*).
   - Gọi **Gemini Banana (`image-generator`)** sinh **100% artwork không chữ**:
     - **3 Icon `1:1` full-bleed square:** Tâm biểu tượng nằm gọn trong vùng an toàn ~66% (không bo góc sẵn, không viền trắng, không sticker/chữ vì Google Play tự cắt mặt nạ bo góc).
     - **3 Cover Background khổ ngang `16:9`/`2:1`:** Chừa **48% trái làm vùng không gian âm sạch** để phủ typography sắc nét, **52% phải là minh họa giàu chiều sâu, an toàn gia đình/teen**.
2. **Quy Trình Chụp Ảnh App Thật Siêu Sạch (Zero Fabricated Features):**
   - Bật **VIP / tắt toàn bộ slot AdMob Test** trên máy thật độ phân giải cao (Samsung Galaxy A50s `1080×2340 Full HD+`) trước khi chụp qua `adb shell screencap + pull`.
   - Chỉ chọn các màn hình có **100% tính năng thật đã chạy trong code** (Discover, Reader Paper/Night/Sepia, Built-In Audio Player, Story Detail, Genres, Tags, 30 Languages) và **100% bìa gốc Banana AI** (loại bỏ mọi bìa sách bên thứ 3).
   - Cắt đúng cửa sổ nội dung Compose (`y=84..2130`), xóa sạch dải Samsung Edge Panel (`x=0..16`), đồng màu status bar theo đúng từng màn (`#FFFFFF`, `#141418`, `#EDE3CF`), và hài hòa đúng tên app Play Console (ví dụ **Drama Novel**) trên thanh TopBar Discover.
3. **Kết Xuất Chuẩn Kích Thước & Đóng Gói Duyệt Chuyên Nghiệp:**
   - Render bằng **Playwright Chromium** (dùng `createRequire('E:/1COMPANY/package.json')` khi chạy script từ repo ngoài) với Google Fonts vector sắc nét, `white-space: nowrap` cho tên app trên Cover, `text-wrap: balance` chống từ lẻ cuối dòng.
   - **Tablet 10" (`1920×1080`, `16:9`):** Dựng bố cục **2 cột trong khung Tablet ngang** ghép 2 màn hình app thật liên quan (Discover+Detail, Light+Dark Reader, Reader+Audio, Tags+Languages) thay vì phóng giãn thô 1 màn hình điện thoại.
   - **Tablet 7" (`1215×2160`, `9:16`, cạnh ngắn `1215px ≥ 1080px`)** đạt chuẩn Featured Large Screen.
   - Chạy **Python Pillow Spec Gate** ép toàn bộ Cover & Screenshots về **24-bit RGB (no alpha)** (`≤ 8 MB`), giữ Icon **32-bit RGBA `512×512` (`≤ 1,024 KB`)**, rồi mở xem trực tiếp bằng `read_file` và xuất trang duyệt tương tác `preview-3-sets.html` + `POLICY_COMPLIANCE_REPORT.md`.

### Current optimal solution
Áp dụng trọn bộ dây chuyền & checklist kỹ thuật tại [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 11.2).

### Why better than previous approach
| Approach | Advantages | Disadvantages | Conclusion |
|---|---|---|---|
| Dùng AI vẽ cả UI điện thoại giả + text trực tiếp vào ảnh Cover/Icon | Tạo ảnh nhanh 1 bước | Bịa tính năng vi phạm Google Play Policy, sai chính tả AI, lệch độ phân giải/kênh màu, dễ bị từ chối khi review | DEPRECATED |
| Gemini Banana text-free art + Real VIP Full HD+ Device Captures + Playwright Vector Framing + Pillow 24-bit/32-bit Gate + 3-Set HTML Gallery | 100% đúng tính năng thật, chuẩn từng pixel Play Console (`48/48` PASS), typography sắc nét, dễ A/B test Store Listing Experiments | Cần thêm 1 bước bật VIP chụp máy thật & chạy script kiểm định Pillow | STANDARD |

### When to use
Mọi dự án Android/mobile trước khi xuất bản lên Google Play Console hoặc chạy Store Listing Experiments (hỗ trợ sẵn đúng 3 biến thể A/B test trên Play Console).

### When not to use
Không dùng quy trình screenshot khung dọc/ngang này cho Wear OS (`1:1`) hoặc Android TV (`1920×1080` TV UI không khung điện thoại) — các nền tảng đó cần bộ khung đặc thù riêng theo `google-play-specs.md`.

### Application checklist
- [x] Kích hoạt đầy đủ skills (`aso`, `ui-ux-pro-max`, `banner-design`, `brand`, `image`) và đối chiếu `google-play-specs.md`.
- [x] Sinh 3 Icon + 3 Cover background hoàn toàn không chữ bằng Gemini Banana (`image-generator`).
- [x] Chụp ảnh thật trên thiết bị Full HD+ đã tắt banner AdMob Test, xóa system bars/Edge handle, 0 bìa bản quyền bên thứ 3.
- [x] Xuất đủ 16 PNG/bộ × 3 bộ (`48` file): Icon `512×512` RGBA `≤ 1,024 KB`; Cover `1024×500`, Mobile `1080×1920` (×6), Tablet 10" `1920×1080` (×4), Tablet 7" `1215×2160` (×4) đều là 24-bit RGB không alpha.
- [x] Rà soát 0 từ cấm Policy (`#1`, `Best`, `Free`, `Download Now`, sao giả) + soi trực quan ảnh cuối bằng `read_file` + bàn giao `preview-3-sets.html`.

### Evidence / Verification
- Test/benchmark/metric: Hoàn thiện 3 bộ ảnh cho **Drama Novel** (`set-1-velvet-crimson`, `set-2-midnight-rosegold`, `set-3-warm-parchment`), trình kiểm định Pillow trả `TOTAL_ASSETS_VERIFIED=48` và `GOOGLE_PLAY_SPECS_CHECK=100%_PASS`; kiểm chứng trực quan 15 ảnh đại diện qua `read_file` đạt 0 lỗi cắt chữ/lệch màu/lộ test ad.
- Before: Chưa có bộ ảnh phát hành Google Play cho Drama Novel; ảnh chụp thô trước đó còn dính `AdMob Test Banner`, icon thông báo Samsung và bìa sách bên thứ 3.
- After: 3 bộ ảnh hoàn chỉnh 48 PNG đạt chuẩn Play Console sẵn sàng duyệt & upload trực tiếp.
- Environment/version: Windows 11, Samsung Galaxy A50s (`1080×2340`), Gemini Banana, Playwright Chromium, Python Pillow 13.0.

### Limitations / Risks
* Nếu Chủ tịch quyết định đổi tên app thật trong code Android sang **Drama Novel** và phát hành chính thức, cần đồng bộ đổi `app_name`, launcher icon (`mipmap-*`) theo bộ được duyệt và gỡ toàn bộ bìa sách bên thứ 3 trong seed trước khi build bản Release `.aab`.

### Links
- Related ERR-ID: `ERR-20261128-015`
- Task/ADR: Drama Novel Google Play 3-Set Store Listing Creative Suite
- Files/Tests: [PROJECT_ERROR.md](PROJECT_ERROR.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- Issue/PR/Commit: V2.9.7 Store Listing & Memory Update

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-28 | agent-13-auditor | Codified Google Play Policy-compliant 3-set creative asset pipeline (Gemini Banana + real device captures + Pillow spec lock) as STANDARD. |


---

## ACQ-20261202-017 — Chuẩn Pipeline Bìa Sách HD Không Nén Kép (`600×900 ARGB_8888 + FilterQuality.High`) & Tối Giản Chữ UI Thương Mại

- Status: STANDARD
- Category: DESIGN
- Component/Module: `scripts/build_android_preloaded_bundle.py`, `MainAppScaffold.kt` (`CoverBitmapCache`, `EditorialBookCover`), `SplashAndIntroScreens.kt`, `DetailAndReaderScreens.kt`, `StudioParityScreens.kt`
- Created at: 2026-12-02
- Updated at: 2026-12-02
- Owner/Agent: `ceo-1company`
- Tags: `android`, `hd-covers`, `bitmap-cache`, `argb-8888`, `filter-quality`, `zero-double-compression`, `clean-ui-copy`
- Supersedes: `ERR-20261202-017`
- Superseded by: None

### Distilled knowledge
1. **Zero-Double-Compression Asset Bundling:** Khi ảnh master bìa sách đã chuẩn kích thước `600×900` (~135 KB/bìa, ~138 MB cho 996 bìa), **copy nguyên bản (`shutil.copy2`)** vào Android `assets/` thay vì resize xuống `360×540` và nén JPEG lần 2 — giữ nguyên độ sắc nét của chữ tiêu đề nghệ thuật mà tổng APK vẫn gọn (`~186 MB << 500 MB`).
2. **Bounds-Aware HD Bitmap Decoder (`CoverBitmapCache`):**
   - Đọc `inJustDecodeBounds = true` trước khi giải mã: dùng `inSampleSize = 1` cho ảnh `<= 1000px` (chỉ hạ `inSampleSize = 2` nếu ảnh gốc `> 1000px`), dùng `Bitmap.Config.ARGB_8888` (không dùng `RGB_565` cho bìa có chữ/gradient sáng), LRU `64 MB` (`w * h * 4 / 1024`), và bắt buộc **`filterQuality = FilterQuality.High`** trên mọi `Image(bitmap = ...)`.
3. **Minimalist Commercial Copy Standard:** Giao diện người dùng cuối chỉ hiển thị nhãn hành động & dữ liệu cốt lõi; tuyệt đối không chèn banner giải thích tính năng dài dòng, phụ đề hướng dẫn thừa hay thuật ngữ hạ tầng (`HLS · R2`, `Sandbox`, `AES-256-GCM`, `Server Verified`, `Offline TTS`).

### When to use
Mọi ứng dụng Android/Compose nạp ảnh bìa sách, thẻ media, hoặc giao diện consumer có tiêu đề chữ tích hợp trên ảnh.

### When not to use
Không giữ nguyên `inSampleSize = 1` cho ảnh camera thô `4000×3000` (ảnh `> 1400px` cần downsample về mức phù hợp để tránh OOM).

### Evidence / Verification
- `build_android_preloaded_bundle.py` copy `996/996` ảnh bìa gốc `600×900` (`0` double-compress), `CoverBitmapCache` giải mã `inSampleSize = 1` (`ARGB_8888`, `FilterQuality.High`), xác minh sắc nét thực tế trên Samsung Galaxy A07 (`CRASH=0 ANR=0`).

---

## ACQ-20261202-018 — Chuẩn Thương Mại Hóa Reader/Audio/Dark-Mode & Dây Chuyền Làm Sạch Nội Dung Song Song (Văn Bản + `.m4a` Audio)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `NextAiTheme.kt`, `NextAiAdManager.kt`, `AudiobookTtsEngine.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `scripts/clean_channel_intros_v33.py`
- Created at: 2026-12-02
- Updated at: 2026-12-02
- Owner/Agent: `ceo-1company`
- Tags: `dark-theme-adaptive`, `word-count-spacing`, `wide-rate-dialog`, `minimalist-cover-badges`, `audio-autoplay`, `silent-ux`, `srt-ffmpeg-audio-trim`
- Supersedes: `ERR-20261202-018`
- Superseded by: None

### Distilled knowledge
1. **Adaptive Light/Dark Semantic Tokens (Chống Mất Chữ Theme Tối):**
   - Không bao giờ dùng trực tiếp màu nền sáng (`CoinAmberSoft`, `EditorialCrimsonSoft`, `SuccessEmeraldSoft`, `0xFFFFFBF0`) hay chữ tối (`CoinAmberInk`, `EditorialCrimsonHover`) trong Composable.
   - Bắt buộc gọi helper thích ứng theo `MaterialTheme.colorScheme.surface.luminance() < 0.25f` (`adaptiveAmberBg/Fg/Border()`, `adaptiveEmeraldBg/Fg/Border()`, `adaptiveCrimsonBg/Fg/Border()`) và set tường minh `contentColor` cho mọi `OutlinedButton` để đạt tương phản ≥ 7:1 trên cả 4 theme.
2. **Word-Count Native Ads & Comment Spacing (Chống Dày Rối Truyện Thoại Ngắn):**
   - Đặt Native Ads trong chương theo **số từ tích lũy (`2.500` từ)** kèm khoảng đệm cuối chương (`>= 350` từ) và chỉ hiện Native Ad cuối chương khi chương `>= 400` từ (ẩn 100% với VIP).
   - Đặt biểu tượng comment đoạn cách nhau tối thiểu **`300` từ** (luôn hiển thị nếu đoạn đã có bình luận thật của người dùng) để giữ trang đọc thoáng sạch như sách in.
3. **Full-Screen Reader Snackbar Inset Guard & Silent Obvious Actions:**
   - Khi `Scaffold` dùng `WindowInsets(0)` cho Reader toàn màn hình, bắt buộc bọc `SnackbarHost` trong `Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 14.dp, vertical = 10.dp))` để thông báo không bao giờ tràn xuống dưới thanh điều hướng 3 nút Android.
   - Chỉ bật toast/snackbar cho giao dịch Coin/Mở khóa/Tặng quà/Thưởng/Lỗi; im lặng hoàn toàn với thao tác đã đổi trực quan ngay trên màn hình (đổi ngôn ngữ, thích, bookmark, auto-unlock, đổi sleep timer).
4. **Wide Edge-to-Edge Dialogs, Minimalist Cover Badges & Uncapped Catalog Headers:**
   - Hộp thoại đánh giá (`SmartRateAppDialog`) dùng `Dialog(DialogProperties(usePlatformDefaultWidth = false))` kéo rộng sát 2 mép (`12.dp` margin), bo gọn `14.dp` với hàng sao và nút 2×2 cân đối thay cho `AlertDialog` hẹp.
   - Trên bìa lưới nhỏ, dùng chữ trắng mảnh (`END`/`FREE`/`HOT`) có `Shadow` nhẹ + icon tai nghe trắng `11.dp` không hộp đặc để không che mất ảnh bìa.
   - Không gắn số lượng tổng kho (`(285)`, `(231)`, `(24/516)`) lên tiêu đề mục truyện/sách nói để tránh tạo cảm giác thư viện bị giới hạn.
5. **Seamless Audio Auto-Play & SRT-Guided `ffmpeg` Audio Intro/Outro Cleaning:**
   - Nối `onChapterCompleted` của `AudiobookTtsEngine` với hàm thuần `findNextUnlockedPlayableChapter(...)` để nghe liền mạch qua các chương chưa khóa và dừng lịch sự tại chương khóa.
   - Làm sạch rác kênh giới thiệu/kết thúc trên **cả văn bản lẫn file `.m4a`**: nội suy chính xác giây kết thúc câu intro đầu `ch_01` và giây bắt đầu câu outro cuối chương cuối từ file phụ đề `.srt`, sau đó cắt bằng `ffmpeg` kèm `afade=in/out` (`120ms`/`180ms`) và cập nhật lại `audioDurationSec` + manifest chống cắt lặp.

### When to use
Mọi ứng dụng đọc truyện/sách nói thương mại hỗ trợ đa theme (Light/Sepia/Dark), kiếm tiền bằng Native Ads/Coin và nhập dữ liệu audio từ nguồn thu âm ngoài.

### When not to use
Không cắt tự động file `.m4a` khi chưa đối chiếu phụ đề `.srt` hoặc không có manifest chống cắt lặp.

### Evidence / Verification
- `scripts/clean_channel_intros_v33.py` làm sạch `271` truyện văn bản và `429/429` file `.m4a` (`0` lỗi), Android JUnit 100% PASS, Samsung Galaxy A07 V3.3 E2E + 13 ảnh chụp trực quan PASS (`CRASH=0 ANR=0`).

### Links
- Related ERR-ID: `ERR-20261202-018`

---

## ACQ-20261202-019 — Chuẩn Thiết Kế Discover/Short/Rank Cấp App $10M+/Tháng (Hero Banner Ngang `1120×520` Ló 2 Mép, Thẻ Bìa Lớn Thoáng Sạch & Thanh Nổi Continue Reading)

- Status: STANDARD
- Category: DESIGN
- Component/Module: `scripts/build_v34_hero_banners.py`, `NovelModels.kt` (`HeroBannerCatalog`), `StudioParityScreens.kt` (`HeroBannerSlideCarousel`, `TopRankedHotCarousel`, `ShortStudioHeaderAndShowcase`, `StudioRankScreen`), `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt` (`CoverBitmapCache`, Continue Reading Floating Bar)
- Created at: 2026-12-02
- Updated at: 2026-12-02
- Owner/Agent: `ceo-1company`
- Tags: `hero-banner-carousel`, `large-thumb-cards`, `nested-horizontal-pager`, `continue-reading-bar`, `short-daily-picks`, `visual-hierarchy`, `android-compose`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Dedicated Landscape Hero Banner Artwork (`1120×520` / `2.15:1`) — Không Cắt Bìa Dọc:**
   - Tuyệt đối không cắt/kéo giãn bìa dọc `600×900` làm banner ngang (sẽ cụt đầu nhân vật và chồng chữ). Sinh riêng plate `16:9` không chữ với chủ thể lệch trái 52% + khoảng trống thoáng phải 48% bằng Gemini Banana, rồi dàn chữ nghệ thuật (Palatino/Constantia đủ dấu tiếng Việt) ở `1120×520` (`q92`, `subsampling=0`), và nâng ngưỡng `CoverBitmapCache` lên `outWidth > 1400` để banner giải mã native `inSampleSize = 1` sắc nét tuyệt đối.
2. **Infinite Peeking `HeroBannerSlideCarousel` An Toàn Bên Trong Outer Category `HorizontalPager`:**
   - Dùng `HorizontalPager(pageCount = Int.MAX_VALUE)` khởi đầu giữa mảng với `contentPadding = PaddingValues(horizontal = 16.dp)` và `pageSpacing = 10.dp` để banner luôn ló 2 mép trái/phải, tự động trượt mỗi `4.5s` (tạm dừng khi `isScrollInProgress`), đồng thời hấp thụ hoàn toàn cử chỉ vuốt trên vùng banner mà không giành mất thao tác vuốt chuyển tab thể loại ở phần thân trang bên dưới.
   - Đẩy `HeroBannerSlideCarousel` lên **ngay dưới thanh tab danh mục** (dời thanh Check-In xuống dưới kệ Hero) để màn hình đầu tiên tạo ấn tượng thị giác lập tức.
3. **Tỷ Lệ Vàng Thẻ Bìa Lớn & Chống Trùng Kệ Liền Kề:**
   - **Hero Carousel (`Editor's Spotlight` / `New on Short`):** `142–146.dp × 206–208.dp` (`aspectRatio(0.69f–0.70f)`, hiển thị ~2.35 bìa/màn hình), chỉ hiện bìa HD + tiêu đề 2 dòng sạch sẽ (gỡ hộp rating góc dưới & dòng phụ views/genre thừa).
   - **Peeking 2-Column Ranked Shelf (`Trending Now`):** Bỏ hộp khung bọc ngoài để nội dung tràn mép thoáng (`284.dp`/cột ló cột #2), nâng bìa từ `42×56.dp` lên **`78×108.dp` (diện tích gấp 3.6×)** kèm tiêu đề `15.sp` + 2 dòng hook mô tả truyện.
   - **Short `Your Daily Picks`:** Hero `#1` (`100×138.dp` + trích đoạn mở đầu + dải tag) kết hợp hàng bìa đánh số `#2–#5` (`98×136.dp`) ngay dưới; **Rank:** sidebar gọn `78.dp`, số thứ hạng đặt riêng bên trái để bìa **`70×96.dp`** sạch 100%.
   - **Cross-Shelf Deduplication:** Luôn loại trừ ID truyện của kệ `Audiobooks` khỏi lưới `Must-Reads` liền kề và loại toàn bộ `dailyPicks` khỏi `Fan Favorite` để người dùng không bao giờ thấy 2 hàng liền nhau lặp cùng bộ sách.
4. **Floating Continue Reading Bar Trên Bottom Nav:**
   - Đặt thanh gọn `56.dp` ngay trên thanh điều hướng đáy trên các tab khám phá (khi `audio.isVisible == false`), gồm ảnh mini `34×46.dp` (`showAudioBadge = false`, `showCornerBadge = false`), tiêu đề + `"Read to chapter X"` / `"Đọc tiếp Chương X"`, nút pill tương phản cao (đen trên Light / trắng trên Dark) và nút `×` tắt theo phiên.

### When to use
Mọi ứng dụng đọc truyện, sách nói, giải trí hoặc nội dung số trên Mobile cần bố cục khám phá chuẩn thương mại cấp cao (Hero Banner trượt tự động + thẻ bìa lớn thoáng sạch + thanh tiếp tục đọc tức thì).

### When not to use
Không áp dụng ảnh banner `1120×520` khi chưa thiết kế plate ngang riêng có khoảng trống chữ (tránh cắt bìa dọc làm cụt đầu nhân vật).

### Evidence / Verification
- `scripts/build_v34_hero_banners.py` xuất `12/12` banner ngang HD `1120×520` (`1.89 MB`), `NextAiNovelCoreTest.heroBannerCatalogResolvesLanguageAudioAndGenreSlidesWithBundledAssets` PASS, `app-debug.apk` `203.74 MB < 500 MB`, xác minh trực quan **12 ảnh Android 16** (`EN`, `VI`, `Audiobooks`, `Short`, `Rank`, `Night Dark`, `CRASH=0`).

### Links
- Files: `scripts/build_v34_hero_banners.py`, `NovelModels.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt`

---

## ACQ-20261202-020 — Chuẩn Nhập Liệu Sách Nói YouTube Đa Kênh: Ghép Bộ Đa Tập Chính Xác, Cắt Quảng Cáo Trước Khi Ghép & Hàng Đợi Kiểm Duyệt DB/CMS

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `scripts/cluster_yt_batch_11ch.py`, `scripts/curate_yt_batch_11ch.py`, `scripts/ingest_yt_batch_11ch.py`, `scripts/surgical_retrim_yt11.py`, `scripts/render_yt11_covers.py`, `scripts/audit_and_publish_yt11.py`, `Backend/src/types.ts`, `Backend/src/store.ts`, `Backend/src/routes.ts`, `apps/web/cms.html`, `apps/web/cms.js`
- Created at: 2026-12-03
- Updated at: 2026-12-03
- Owner/Agent: `ceo-1company`
- Tags: `youtube-ingestion`, `multipart-merging`, `audio-ad-cleaning`, `json3-captions`, `cms-review-queue`, `catalog-shards`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Quy Tắc Gom Bộ Đa Tập Không Sai Lệch (Zero Orphan / Zero Overlap):**
   - Luôn truyền `--extractor-args "youtube:lang=vi"` khi quét kênh YouTube để tránh YouTube tự dịch tiêu đề sang tiếng Anh.
   - Kết hợp 4 chiến lược gom cụm theo đặc thù kênh: (a) **Playlist-first** cho kênh chỉ đặt tên tập (`TẬP 08:...` trên `@TrúcCơTuSĩ`), (b) **ALL-CAPS core title** cho kênh chèn tiền tố dài ở Tập 1 (`Siêu Phẩm Ngôn Tình - BÍ MẬT TRONG ĐÊM TÂN HÔN - Tập 1` trên `@audiongontinh7891`), (c) **Unnumbered Part-1 recovery** khi Tập 1 không ghi số nhưng Tập 2 ghi `Tập 2 Kết`, và (d) **Cumulative Span Dedup** cho kênh up tích lũy (`P1`, `P1+2`, ..., `P1+5` trên `@xoaichuastory` — chỉ giữ bản lớn nhất `P1+5` tránh lặp Tập 1 năm lần).
   - Bắt buộc xử lý dấu câu dính liền số tập (`!P1`, `!P2`), lọc bỏ video sai ngôn ngữ/không có dấu tiếng Việt, và yêu cầu chuỗi tập **liên tục bắt đầu từ Phần/Tập 1**.
2. **Cắt Quảng Cáo Từng Video TRƯỚC Khi Ghép & Chiến Lược Quét Biên Đúng:**
   - Khi ghép nhiều video thành 1 bộ, bắt buộc cắt intro/outro/mid-ad trên **từng tập riêng lẻ** bằng mốc thời gian `json3`/`vtt` + `ffmpeg` (`afade` 120ms/180ms, `44k` mono AAC) **trước khi `concat -c copy`** để không bao giờ còn đoạn chào kênh hoặc lời kêu gọi đăng ký nằm lơ lửng giữa Tập 1 → Tập 2 → Tập N.
   - Thuật toán cắt outro phải quét xuôi 130 giây cuối và cắt từ **mốc outro khớp SỚM NHẤT đến hết video** (không quét ngược dừng sớm ở câu chúc ngủ ngon). Luôn soi mẫu thực tế mọi kênh mới để bắt quảng cáo app/website đối thủ (ví dụ `3.3s–32.8s` promo *Website truyện Full Audio / link tải ứng dụng* trên `@xoaichuastory`, câu *về kênh gốc ủng hộ đội ngũ* trên `@TrucCoTuSi`, ASR *MC Kim Thành* trên `@TruyenNgonTinhHay3sOfficial`, và *nguồn truyenyy/dibook* trên `@LongNgaoThienAudio`).
   - Khi bổ sung rule lọc mới sau đợt nhập lớn, dùng `surgical_retrim_yt11.py` chỉ cắt lại đúng `ch_01.m4a` và `ch_LAST.m4a` từ `cues.json` cache (mất < 25 giây cho toàn kho thay vì mã hóa lại hàng trăm giờ audio).
3. **Đánh Dấu Kiểm Duyệt DB Độc Lập Với Dữ Liệu Người Dùng Cuối (Chairman Review Queue):**
   - Không bao giờ nhồi nhãn nội bộ hoặc tên kênh YouTube vào tiêu đề/tags hiển thị cho độc giả. Lưu siêu dữ liệu kiểm duyệt vào các trường chuyên biệt trên `StoryRecord`: `reviewStatus` (`PENDING_REVIEW` | `APPROVED` | `NEEDS_FIX`), `importBatch`, `sourceChannelHandle`, `sourceChannelName`, `mergedVideoCount`, `sourceVideoIds`, `cleaningReport`.
   - Xuất đợt nhập thành shard độc lập trong `Backend/data/catalog_shards/*.json` để `loadCatalog1000()` tự nạp mà không đụng kho cũ, đồng thời cung cấp bộ lọc **`⏳ Chờ duyệt (N)`**, badge nguồn/số video ghép và nút **`✓ Duyệt` / `⚠ Cần sửa`** (đơn lẻ & hàng loạt) ngay trên Admin CMS M03, giúp Chủ tịch kiểm duyệt trực tiếp trước khi đóng gói vào APK.

### When to use
Mọi đợt mở rộng kho truyện / sách nói từ YouTube hoặc nguồn audio đa tập cần ghép bộ tự động, làm sạch quảng cáo 2 lớp (audio + text) và cho phép duyệt trước trên CMS.

### When not to use
Không nạp trực tiếp video tổng hợp quá `12h` (YouTube không sinh phụ đề tự động `vi_auto`) hoặc các tập mồ côi thiếu Phần/Tập 1.

### Evidence / Verification
- Đợt `YT_11CH_20261202`: **33/33 bộ truyện** trên **11/11 kênh** (`26` bộ ghép đa tập `2..11` video, tổng **97 video -> 871 chương / 317,66 giờ audio thật**, `0` quảng cáo còn sót sau hậu kiểm, **33/33 bìa HD `600×900`** riêng biệt).
- Backend `:5104` khởi động qua `Drama-Novel-Backend-5104` (`storiesCount: 1079`, `chaptersCount: 26.008`), Playwright CMS M03 xác minh live **`⏳ Chờ duyệt (33)`**, `0` console errors, `0` broken images, vòng duyệt `33 -> 32 -> 33` lưu bền vững.

### Links
- Files: `Backend/data/catalog_shards/yt_batch_11ch_vi_review.json`, `Backend/data/yt_batch_11ch_audit_report.json`, `scripts/ingest_yt_batch_11ch.py`, `scripts/surgical_retrim_yt11.py`, `scripts/audit_and_publish_yt11.py`, `Backend/src/routes.ts`, `apps/web/cms.js`

---

## ACQ-20261203-021 — Chuẩn Biên Tập Văn Bản Tiếng Việt Toàn DB, Tiêu Đề Chương Theo Nội Dung, Đồng Bộ Tên Nhân Vật & Trình Đọc Cân Đối

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `scripts/rebuild_clean_text_yt11.py`, `scripts/clean_entire_db_v35.py`, `apps/web/review.html`, `apps/web/app.js`, `apps/web/styles.css`, `Backend/src/routes.ts`, `DetailAndReaderScreens.kt`
- Created at: 2026-12-03
- Updated at: 2026-12-03
- Owner/Agent: `ceo-1company`
- Tags: `vietnamese-editorial`, `thematic-chapter-titles`, `name-harmonization`, `quote-parity`, `reader-typography`, `chairman-review-deck`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Tiêu Đề Chương Chuẩn Xuất Bản (Ngắn Gọn, Mang Ý Chương, Zero Lặp Tiền Tố):**
   - Trong dữ liệu DB (`chapter.title`), **tuyệt đối không lưu tiền tố `Chương N:` / `Chapter N:`** và **không bao giờ cắt câu mở đầu chương làm tiêu đề**.
   - Dùng bộ phân bổ **Global Best-Match + Genre-Gated** (`assign_book_thematic_titles`) quét toàn văn từng chương trong một bộ truyện, gán tiêu đề ngắn 3–7 từ phản ánh đúng bối cảnh/xung đột trọng tâm nhất của chương đó (khóa thể loại để truyện ngôn tình không bị ghép nhầm tiêu đề chiến trường/tiên hiệp/tận thế từ một câu ví von).
   - Trên mọi tầng hiển thị (Web `app.js`, SSR `routes.ts`, Android `DetailAndReaderScreens.kt`), luôn gọi hàm chuẩn hóa cắt tiền tố lặp và chọn nhãn **`Chương N:`** cho truyện `vi` (kể cả khi user mở qua đường dẫn `/en/...`).
2. **Bảo Toàn Câu Hoàn Chỉnh, Cân Bằng Ngoặc Kép & Sửa Chính Tả/Ngữ Cảnh YouTube ASR:**
   - Nhận diện dấu kết câu chuẩn gồm cả ngoặc đóng `[.!?…]["”’')]*$`; với nguồn đã có dấu câu (`< 48` từ/dấu), **tuyệt đối không cắt cứng theo số từ**, đồng thời khớp điểm chuyển giữa các chương đúng cuối câu hoàn chỉnh để câu văn luôn trọn nghĩa.
   - Dùng bộ đếm chẵn/lẻ ngoặc kép (`balance_quotes_in_para`) để đảm bảo ngoặc mở có khoảng trắng trước & dính chữ sau (` "Thế...`), ngoặc đóng dính dấu câu trước & có khoảng trắng sau (`...mày." Ánh mắt...`).
   - Dọn triệt để mọi dấu chấm tách từ ngữ pháp treo (`như.`, `của.`, `với.`, `không.`...) và các lỗi phát âm/ngữ cảnh ASR đặc thù (`sàn đấu bò tót`, `bầm dập`, `uống nước chè`, `size XXL`, `chó dại`, `cái mác kẻ giàu có`, `từ tốn`, `tiếng sét`, `cột mốc`, `cú đấm`, `Tô Noãn Noãn`...), cùng watermark ẩn giữa câu (`Dâu Dâu Audio`, `Râu Dâu Audio`, `MC Kim Thành`).
3. **Đồng Bộ Tên Nhân Vật & Địa Danh Xuyên Suốt Toàn Bộ Truyện:**
   - Quét tần suất toàn bộ cụm tên riêng 2–3 âm tiết trong từng bộ truyện: nếu tồn tại biến thể sai thanh/dấu có chuỗi không dấu trùng khớp (ví dụ `Mạnh Hùng` 487 lần vs `Mạnh Hưng` 24 lần, tỷ lệ `>= 4:1`) hoặc sai 1 ký tự (`>= 8:1`), tự động đồng nhất về tên chuẩn của bộ truyện và nối lại mọi lỗi dấu chấm tách tên (`Khí. Mạnh Hùng` → `Khí Mạnh Hùng`, `Lưu. Bị` → `Lưu Bị`).
4. **Tỷ Lệ Cỡ Chữ Tiêu Đề Chương Cân Đối & Trang Review Tổng Hợp Không Cần Đăng Nhập:**
   - Tiêu đề chương trên Reader giữ tỷ lệ gọn **`~1.15×`** chữ đọc: Web `.reader-article h2 { font-size: clamp(1.16rem, 1.7vw, 1.3rem) }` (`20.8px` vs `18px`), Android `(bodyFontSp + 2.2f).sp`.
   - Cung cấp trang `/review` không cần đăng nhập (tối ưu điện thoại `390px` & máy tính `1440px`, trình phát audio 1 chạm có nút nhảy **25s cuối**, soi văn bản mở/nối/kết & duyệt lưu thẳng DB đồng bộ với CMS M03).
   - Khi chạy cập nhật dữ liệu hàng loạt lên các shard tĩnh, luôn đồng bộ trạng thái duyệt vào shard và dọn bản sao chương cũ trong `Backend/data/nextai_store.json` trước khi khởi động lại `Drama-Novel-Backend-5104`.

### When to use
Mọi quy trình làm sạch văn bản truyện/sách nói tiếng Việt từ YouTube ASR, nâng cấp kho dữ liệu quy mô hàng nghìn truyện và thiết kế trang đọc / trang duyệt nội dung nhanh.

### When not to use
Không áp dụng bộ gộp tên theo chuỗi không dấu với tỷ lệ thấp hơn `4:1` để tránh gộp nhầm 2 nhân vật thật khác nhau có tên gần giống (như `Minh Hùng` và `Minh Hưng` cùng là nhân vật chính).

### Evidence / Verification
- Toàn DB (`1.049` truyện gốc / `25.853` chương): `0` quảng cáo/watermark ẩn (`34` watermark trong `catalog_1000.json` đã sạch 100%), **`3.500` tên nhân vật/địa danh** được đồng nhất, **`6.358` lỗi dấu chấm đứt câu/tách tên** được nối sạch, **`905` tiêu đề chương** được chuẩn hóa ngắn gọn đúng ý chương.
- Live Playwright trên `http://192.168.1.18:5104` xác minh trực tiếp 3 chương mẫu (`doi-em-thay-nhe`, `nghich-canh-doi-em`, `bi-mat-trong-dem-tan-hon`), `h2FontSize = 20.8px` vs `pFontSize = 18px`, `0` lỗi console, `/review` tải đủ `33/33` bìa HD.

### Links
- Related ERR-ID: `ERR-20261203-019`
- Files: `scripts/rebuild_clean_text_yt11.py`, `scripts/clean_entire_db_v35.py`, `apps/web/review.html`, `apps/web/app.js`, `apps/web/styles.css`, `Backend/src/routes.ts`, `DetailAndReaderScreens.kt`

---

## ACQ-20261203-022 — Chuẩn Mobile UX Thương Mại V3.6: Hero Banner Riêng `>= 7` Truyện/Menu, Lưới Khám Phá 3×2 Không Tràn Mép, Popup Sạch Không Thanh Kéo, Đồng Bộ 100% Tiếng Việt & Khóa Cứng Dọc

- Status: STANDARD
- Category: DESIGN
- Component/Module: `NovelModels.kt`, `AppLocalization.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `SplashAndIntroScreens.kt`, `AndroidManifest.xml`, `MainActivity.kt`
- Created at: 2026-12-03
- Updated at: 2026-12-03
- Owner/Agent: `ceo-1company`
- Tags: `per-menu-hero-banner`, `zero-overflow-3x2`, `sleek-chevron`, `drag-handle-null`, `full-vi-sync`, `diacritic-search`, `portrait-lock`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Per-Menu Hero Banner (`>= 7` Truyện Riêng Biệt Cho Mọi Menu):**
   - `HeroBannerCatalog.resolveSlides(stories, contentLanguage, pageCategoryId, targetCount = 7)` phân giải danh sách tối thiểu **7 truyện riêng biệt khớp đúng từng Menu** (`Khám Phá`, `Sách Nói`, `Truyện Ngắn` và toàn bộ `12` thể loại), kết hợp mượt mà ảnh plate ngang thiết kế riêng `1120×520` với thẻ Hero ngang tổng hợp từ bìa HD `600×900` (nền mờ gradient màu thương hiệu + tiêu đề/hook/thể loại/đánh giá bên trái + bìa HD sắc nét `80×114dp` nâng cao tách hoàn toàn khỏi dải 7 chấm trang ở góc dưới phải).
2. **Bố Cục Khám Phá Cân Đối 3×2 Không Tràn Màn Hình & Chuẩn Thể Loại Chính:**
   - Trên màn hình mobile `360dp`/`720px`, thay các kệ `LazyRow` dễ bị cắt dở thẻ mép phải bằng **lưới 3 cột × 2 hàng (`6` truyện)** sử dụng `Modifier.weight(1f)` + `aspectRatio(0.69f)` để các thẻ luôn cân đối sát 2 lề, không bao giờ lòi hoặc cụt thẻ.
   - Kệ xếp hạng ngang `Thịnh Hành Hôm Nay` (`TopRankedHotCarousel`) chuyển sang `HorizontalPager` chụp trang toàn chiều rộng (`#1–#3` trang 1, `#4–#6` trang 2) kèm chấm chuyển trang.
   - Trên từng tab thể loại, `pageFiltered` luôn ưu tiên tuyệt đối `primaryCategoryId == pageCatId` trước các thẻ phụ trong `categoryIds` (chỉ đệm thêm thẻ phụ nếu số lượng truyện chính `< 18`) để mỗi menu thể hiện đúng cá tính riêng (ví dụ `Ngôn Tình` không bao giờ lặp top 6 `Người Sói`/`Tổng Tài` của `Khám Phá`).
3. **Popup Bottom Sheet Sạch (`dragHandle = null`) & Icon Mũi Tên Vector Cân Đối:**
   - Chuẩn hóa **100% `ModalBottomSheet`** trong ứng dụng bằng `dragHandle = null`, bo góc đỉnh `20.dp` và padding đỉnh gọn `12.dp` để Tiêu đề + nút `X` nằm sát đỉnh cân đối, loại bỏ triệt để thanh gạch ngang xám thừa mặc định của Material 3.
   - Chuẩn hóa `SleekChevronRight` (`Icons.AutoMirrored.Filled.KeyboardArrowRight`) và `SectionActionLink` cho toàn bộ nút `Thêm`, `Xem tất cả`, `Chi tiết`, hàng menu Hồ Sơ — cấm tuyệt đối ký tự ASCII `>` thô.
4. **Hồ Sơ Có Chọn Ngôn Ngữ Ứng Dụng & Đồng Bộ 100% Tiếng Việt (`LocalizedUiLabels`):**
   - Đặt mục **`Ngôn Ngữ Ứng Dụng`** trực tiếp trong màn **Hồ Sơ** ngay trên `Ngôn Ngữ Nội Dung` (mở `WorldLanguagePickerSheet` 30 ngôn ngữ thế giới), tách độc lập giao diện app và ngôn ngữ nội dung truyện.
   - Tập trung hóa toàn bộ nhãn động trong `LocalizedUiLabels` (`AppLocalization.kt`): 12 thể loại, trạng thái, giao diện (`FlowRow` chống cắt chip thứ 4), giấy đọc, cỡ chữ/kiểu chữ/giãn dòng `Aa`, `Hộp Thư Thông Báo` + `Gợi ý đọc tiếp`, `Thẻ & Thể Loại` (kèm `.navigationBarsPadding()`), chân trang Reader, `Danh Sách Chương`, bình luận đoạn và `CoinPaymentWallSheet`.
   - Lọc thanh nổi `Continue Reading` theo `contentLanguage` đang chọn để khi chuyển sang Tiếng Việt không bao giờ hiện truyện Tiếng Anh cũ.
5. **Tìm Kiếm Tiếng Việt Không Dấu, Khít Đáy MiniPlayer & Khóa Cứng Dọc 2 Lớp:**
   - Chuẩn hóa truy vấn tìm kiếm bằng `foldSearchText()` (`Normalizer.Form.NFD` + lọc dấu thanh + `đ → d`) để tìm kiếm không dấu (`"Bi Mat Trong Dem"`, `"Tan Hon"`) khớp tức thì.
   - Trên `StoryDetailScreen`, chỉ cộng `.navigationBarsPadding()` vào thanh đáy khi `!audio.isVisible` để không bao giờ tạo khe trống khi Mini Audio Player đang mở.
   - Khóa cứng bản dọc 2 lớp (`AndroidManifest.xml` `android:screenOrientation="portrait"` + `MainActivity.kt` `requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT`), kiểm định trực tiếp bằng `adb shell settings put system user_rotation 1` xác nhận khung hình giữ nguyên `720×1600`.

### When to use
Áp dụng làm chuẩn mặc định cho mọi màn hình mobile Android Jetpack Compose (khám phá nội dung, popup bottom sheet, đa ngôn ngữ EN/VI, tìm kiếm tiếng Việt và khóa hướng dọc) trên toàn bộ sản phẩm của nhà máy 1 Person Company.

### When not to use
Không áp dụng `android:screenOrientation="portrait"` cho các ứng dụng hoặc game thiết kế riêng cho chế độ màn hình ngang (Landscape/Tablet).

### Evidence / Verification
- `build_apk.ps1` (`:app:testDebugUnitTest :app:assembleDebug --no-daemon`, gồm unit test mới `heroBannerCatalogProvidesAtLeastSevenUniqueSlidesPerMenuInFullCatalog`) PASS 100%, APK `205.56 MB` (`1.029` truyện sạch + `1.029` bìa HD `600×900` + `12` banner `1120×520`).
- Kiểm thử tự động `scripts/qa_v36_samsung_a07.py` trên máy thật Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`): **6/6 PASS**, `0` crash / `0` ANR, xác minh trực quan toàn bộ **17 ảnh chụp màn hình thật** (`Discover`, `Trending`, `Sách Nói`, `Ngôn Tình`, `Người Sói`, `Tags`, `Truyện Ngắn`, `Xếp Hạng`, `Tủ Sách`, `Hồ Sơ`, `Popup Ngôn Ngữ`, `Popup Cài Đặt`, `Popup Thông Báo`, `Chi Tiết`, `Reader`, `Popup Aa`, `Khóa Dọc user_rotation=1`).

### Links
- Related ERR-ID: `ERR-20261203-020`
- Files: `AndroidManifest.xml`, `MainActivity.kt`, `NovelModels.kt`, `AppLocalization.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `SplashAndIntroScreens.kt`, `NextAiNovelCoreTest.kt`, `scripts/qa_v36_samsung_a07.py`

---

## ACQ-20261203-023 — Chuẩn Chuyển Động, Trình Đọc, Monetization & Vòng Lặp Tăng Trưởng Thương Mại V3.7 (Đối Chuẩn Trực Tiếp Dreame Trên Thiết Bị Thật)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `NovelModels.kt`, `NovelLocalStore.kt`, `MainActivity.kt`, `NovelViewModel.kt`, `MainAppScaffold.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `Docs/Benchmarks/dreame_capture_20261203/DREAME_MOTION_FLOW_BLUEPRINT.md`
- Created at: 2026-12-03
- Updated at: 2026-12-03
- Owner/Agent: `ceo-1company`
- Tags: `dreame-benchmark`, `ambient-header`, `non-dimming-aa-sheet`, `reader-reward-ring`, `release-flag-secure`, `lucky-draw-wheel`, `metallic-gold-vip`, `6pack-3x2-store`, `giftcode`, `coupons`, `launch-spotlight-popup`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Quy Trình Giải Phẫu Đối Thủ Bằng Video 10fps Filmstrip (`adb screenrecord` + FFmpeg):**
   - Để sao chép chính xác nhịp chuyển động, timing chuyển trang và cấu trúc popup của app thương mại top doanh thu (như Dreame `com.dreame.reader`), quay trực tiếp từng luồng trên máy thật (`adb shell screenrecord`), cắt filmstrip 10fps (`100ms/frame`) + xuất XML phân cấp UI rồi hệ thống hóa thành bảng đặc tả `FX-01..FX-12` trước khi viết code.
2. **Độ Sống Động Trang Chủ & Khám Phá (`FX-01`, `FX-02`, `FX-04`):**
   - **Dynamic Ambient Header Gradient (`FX-01`):** TopBar & dải sub-tabs dùng `animateColorAsState(tween(340))` đồng bộ nhẹ màu chủ đạo của slide Hero Banner đang hiển thị (alpha `0.085f` Light / `0.14f` Dark), tạo chiều sâu mà không lấn chữ.
   - **Rotating Hot-Keyword Search Ticker (`FX-04`):** Thanh tìm kiếm trượt dọc `AnimatedContent` mỗi `3.6s` xoay vòng từ khóa nóng & top truyện theo đúng `contentLanguage`.
   - **Đặc Quyền Người Mới (`Newcomer's Privilege`):** Đặt kệ 3 thẻ sáng rõ ngay dưới Hero Banner (khử trùng lặp hoàn toàn với kệ `Tuyển Chọn Nổi Bật` bên dưới).
   - **Launch Spotlight Promo Popup (`FX-02`):** Tự kích hoạt 1 lần/ngày ở phiên quay lại + nút nổi `★ HOT` có thể đóng, trình diễn truyện nổi bật nhất đúng ngôn ngữ kèm nút đóng tròn bán trong suốt phía dưới card; đi kèm pill thưởng `+15 Xu` tự ẩn ngay khi người dùng đã điểm danh.
3. **Trình Đọc Chuẩn Thương Mại (`FX-07`, `FX-08` & Release-Only `FLAG_SECURE`):**
   - **Non-Dimming Ultra-Compact `Aa` Sheet (`FX-08`):** `ModalBottomSheet` đặt `scrimColor = Color.Transparent` và `dragHandle = null` để khi người dùng chỉnh độ sáng, nền giấy (`Giấy Sáng / Sepia Ấm / Xanh Dịu / Ban Đêm`), cỡ chữ `[Aa- 18 Aa+]`, giãn dòng `[≡- 175% ≡+]`, kiểu chữ hoặc chế độ lật trang **`Cuộn Dọc (Scroll) | Lật Ngang (Slide)`**, trang văn bản phía sau **không bị phủ màn xám tối**, cho xem trước tức thì.
   - **In-Reader Live Reading Reward Ring (`FX-07`):** Vòng tròn tiến độ `Canvas` đếm thời gian đọc trực tiếp ở góc trên phải chương (`+5 Xu`, tối đa `6` lượt/ngày, `ReaderRewardRingPolicy`) kéo dài thời lượng phiên mà không làm gián đoạn đọc.
   - **Release-Only DRM (`FLAG_SECURE`):** Chỉ bật `WindowManager.LayoutParams.FLAG_SECURE` trong `MainActivity` khi `!BuildConfig.DEBUG && inReader` — bảo vệ bản quyền truyện trên bản Release Google Play trong khi giữ bản Debug QA chụp màn hình & tự động kiểm thử bình thường.
4. **Hệ Sinh Thái Monetization & Retention Vòng Khép Kín (`FX-11`):**
   - **Metallic Gold Sheen VIP Card (`MetallicGoldVipCard`, `FX-11`):** Gradient vàng ánh kim với vệt sáng quét chéo `drawWithContent` (`3400ms`, zero recomposition overhead), chữ nâu espresso đạt tương phản cao, badge đỏ `-33%`, giá gạch ngang + đơn giá theo ngày (`Chỉ ~$0.71/ngày`) dùng đồng nhất tại Profile & Store.
   - **Cửa Hàng 6 Gói `3×2` Minh Bạch:** Lưới 3 cột × 2 hàng (`+6%` → `+50%`), biểu tượng `🔥` trên gói phổ biến, dòng `Tổng nhận: 1,150 Xu = 500 Xu gốc + 650 Thưởng` ngay trên nút nạp chính, chuyển mượt `Cửa Hàng | Hội Viên` 100% Việt/Anh.
   - **Vòng Quay May Mắn 6 Ô (`LuckyDrawWheelDialog`), Giftcode & Phiếu Giảm Giá:** Vòng quay `Canvas` xoay mượt `2500ms` (`FastOutSlowInEasing`) đáp chuẩn tâm ô trúng thưởng (`1` lượt free + `4` lượt thưởng/ngày, `LuckyDrawWheelPolicy`); hệ thống đổi mã quà tặng idempotent (`GiftCodeRedeemPolicy`: `DRAMA2026`, `WELCOME100`, `VIPFREE`, `NEXTAI50`, `READNOW`) và danh sách `Phiếu Giảm Giá` (`CouponCatalog`) đều dùng `dragHandle = null`.
5. **Khám Phá Tìm Kiếm, Xếp Hạng & Tủ Sách Nâng Cấp:**
   - **Search Discovery:** Chế độ ô trống hiển thị `Gợi Ý Tìm Kiếm` 2 cột + nút `↻ Đổi mới` xoay cụm từ khóa + thẻ bảng xếp hạng ngang ánh gradient ló mép phải (`Top Truyện Hot`, `Sách Nói Được Nghe Nhiều`, `Truyện Đánh Giá Cao`) có huy chương Vàng/Bạc/Đồng `#1/#2/#3`.
   - **Rank & Library:** Xếp Hạng bổ sung bộ lọc chu kỳ `Hằng Ngày / Tuần / Tháng`, nút `?` Tiêu Chí Bảng Xếp Hạng và chỉ số nhiệt `🔥`; Tủ Sách chuyển sang lưới 3 cột có thanh tiến độ đọc `2.5dp` + nhãn `%` góc bìa và Sort Pills (`Mặc Định / Mới Cập Nhật / Tiến Độ`).

### When to use
Áp dụng làm khung chuẩn nâng cấp thương mại (Motion, Reader, Monetization, Growth & Competitor Benchmarking) cho mọi ứng dụng đọc truyện, sách nói, nội dung số và freemium mobile app của nhà máy 1 Person Company.

### When not to use
Không bật `FLAG_SECURE` trong bản Debug vì sẽ chặn công cụ chụp ảnh QA tự động (`screencap` trả ảnh đen).

### Evidence / Verification
- `build_apk.ps1` (`:app:testDebugUnitTest :app:assembleDebug --no-daemon`, gồm 3 bộ unit test mới cho `GiftCodeRedeemPolicy`, `LuckyDrawWheelPolicy`, `ReaderRewardRingPolicy` & `CouponCatalog`) PASS 100%, APK `205.56 MB`.
- Nghiệm thu thực tế trên **Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`)** qua `scripts/qa_v37_final_verify_a07.py`: `0` app crash / `0` ANR, khóa dọc `720×1600`, đã soi trực quan toàn bộ **22 ảnh PNG thật** xác nhận đầy đủ `FX-01`, `FX-02`, `FX-04`, `FX-07`, `FX-08`, `FX-11`, Search Discovery, Rank `?` & `🔥`, Library 3 cột `%`, Vòng Quay May Mắn cộng Xu thật, Giftcode `DRAMA2026 +50 Xu` (`185 → 235 Xu`), Phiếu Giảm Giá, Cửa Hàng 6 gói `3×2` & Hội Viên 100% VI, và Chi Tiết Truyện thuần Việt.

### Links
- Related ERR-ID: `ERR-20261203-021`
- Files: `NovelModels.kt`, `NovelLocalStore.kt`, `MainActivity.kt`, `NovelViewModel.kt`, `MainAppScaffold.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `NextAiNovelCoreTest.kt`, `Docs/Benchmarks/dreame_capture_20261203/DREAME_MOTION_FLOW_BLUEPRINT.md`, `scripts/qa_v37_final_verify_a07.py`

---

## ACQ-20261203-024 — Chuẩn Mở Khóa Chương Đa Phương Thức Chống Đầu Độc Stub, Bộ Nhớ Đệm Offline & Chuyển Màu Gradient 3 Tầng Nội Suy Thực Theo Menu (V3.7.1)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `Backend/src/routes.ts`, `NovelModels.kt`, `NovelLocalStore.kt`, `NovelApiClient.kt`, `NovelViewModel.kt`, `DetailAndReaderScreens.kt`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`
- Created at: 2026-12-03
- Updated at: 2026-12-03
- Owner/Agent: `ceo-1company`
- Tags: `anti-stub-gate`, `server-authoritative-unlock`, `disk-cache`, `self-healing`, `ambient-gradient-3zone`, `thumb-tracked-lerp`, `tab-transitions`, `python-adb-qa`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Nguyên Tắc Vàng Chống Đầu Độc Dữ Liệu Nội Dung Khóa (`Anti-Stub Prose Gate`):**
   - Trong mọi ứng dụng nội dung có bảo vệ chống sao chép (chương khóa để `paragraphs = emptyList()` trong gói cài đặt), **tuyệt đối KHÔNG bao giờ** ghi thông báo lỗi hay chuỗi giữ chỗ (`"Connect online to load..."`) vào danh sách nội dung miền `chapter.paragraphs`.
   - Tách hoàn toàn trạng thái UI (`loadingChapterKey`, `chapterLoadErrorKey`) và khóa kiểm tra bằng `ChapterItem.hasRealProse()` (vừa kiểm rỗng, vừa chặn mọi chuỗi stub).
   - `openReader()` chỉ gọi tải nội dung từ máy chủ khi `isChapterUnlocked() == true && !chapter.hasRealProse()`, tránh tuyệt đối việc gửi `GET` sớm vào chương đang khóa gây `HTTP 402`.
2. **Mở Khóa Đa Phương Thức Đồng Bộ Server + Lưu Máy Đọc Offline + Tự Phục Hồi (`Self-Healing`):**
   - Backend endpoint `POST /api/v1/story/:id/chapter/:n/unlock?type=COIN|AD|FAST_PASS|VIP` và `POST /api/v1/story/:id/chapters/batch-unlock` xử lý nguyên tử mọi phương thức mở khóa và trả trực tiếp mảng `chapter.paragraphs` + số dư ví xác thực + `unlockProof`.
   - Client hợp nhất 100% **6 đường mở khóa** (Xu, Vé Đọc Nhanh, Xem QC, Mở Gói Batch, Tự Động Mở, Nạp Xu/VIP tại Payment Wall) qua server với **cơ chế 0 mất Xu / 0 mất Vé** khi không kết nối được máy chủ; so khớp đa dạng ID (`chapter.id`, `${storyId}_ch_${n}`, `ch_${storyId}_${n}`).
   - Mọi chương đã mở thành công được lưu bền vững ra `files/unlocked_chapters_cache/${storyId}_ch_${n}.json` (`NovelLocalStore`) để đọc lại tức thì sau khi tắt mở app hoặc mất mạng; riêng các chương đã mở cục bộ từ bản cũ chưa có bản ghi server sẽ tự động **tự phục hồi 0-Xu** để tải trọn văn bản mà không thu phí lại người dùng.
3. **Hệ Thống Chuyển Màu Gradient 3 Tầng Liền Mạch & Animation Mượt Giữa Các Menu (`MenuAccentPalette`):**
   - Để người dùng cảm nhận rõ rệt bản sắc từng thể loại và sự mượt mà chuẩn app thương mại hàng đầu, không dùng alpha mờ `< 0.09f` bị cắt bởi `HorizontalDivider`; áp dụng dải chuyển màu liền mạch **3 tầng**:
     - **Tầng 1 (TopBar):** `0.36f → 0.28f → 0.24f` (Light) / `0.46f → 0.34f → 0.30f` (Dark), logo `"D"` và viền thanh tìm kiếm đồng điệu màu chủ đạo; tắt đường chia ngang trên `Discover`.
     - **Tầng 2 (SubTabs):** nối khít từ `0.24f → 0.15f` (Light) / `0.30f → 0.18f` (Dark), tab đang chọn có nền pill mềm + chữ hòa sắc đạt tương phản cao (`readableInkForAccent`) + thanh gạch dưới nảy lò xo (`animateDpAsState` + `spring`).
     - **Tầng 3 (Nền trên Hero Banner):** nối khít `0.15f → 0.065f → 0f` tan mịn vào nền giấy đọc, không khe hở trắng.
   - **Nội suy màu theo ngón tay (`Thumb-Tracked Color Lerp`) & Parallax:** Đọc trực tiếp `pagerState.currentPageOffsetFraction` để trộn mượt màu giữa 2 menu bằng `androidx.compose.ui.graphics.lerp` ngay trong lúc vuốt, kèm parallax `graphicsLayer` (`scale` + `alpha`) cho trang menu và slide banner.
   - **Chuyển Tab Đáy Sống Động:** Dùng `AnimatedContent` trượt ngang theo thứ tự tab (`slideInHorizontally` + `fadeIn` + `scaleIn`) kết hợp icon nảy lò xo (`spring(dampingRatio = 0.50f, stiffness = 500f)`) và dải veil chuyển sắc `26.dp` đầu trang cho từng tab (`Tủ Sách` Teal, `Truyện Ngắn` Violet, `Xếp Hạng` Gold, `Hồ Sơ` Indigo).

### When to use
Áp dụng bắt buộc cho mọi ứng dụng đọc truyện, sách nói, khóa học trả từng bài và ứng dụng đa danh mục (Discover + Tabs) có mô hình mở khóa theo chương/bài trên Android Jetpack Compose + Backend.

### When not to use
Không dùng bộ nhớ đệm văn bản thuần không mã hóa cho nội dung yêu cầu DRM cấp độ cao (Widevine/encrypted file storage) khi đã triển khai giải mã luồng theo phiên.

### Evidence / Verification
- `build_apk.ps1` (`:app:testDebugUnitTest :app:assembleDebug --no-daemon`, gồm 2 unit test hồi quy mới `chapterHasRealProseRejectsEmptyAndCloudStubPlaceholders` và `menuAccentPaletteProvidesDistinctSignatureColorsAcrossGenresAndTabs`) PASS 100%.
- Kiểm chứng trực tiếp trên **Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`)** bằng script Python UTF-8: Chương 6 của `Độc Chiếm Thanh Mai` tự phục hồi đầy đủ `~8 phút` (`10.446 bytes`), mở khóa mới Chương 8 bằng 15 Xu & Chương 9 bằng Vé Đọc Nhanh đều tải trọn văn bản tức thì (`10.3–10.5 KB`), khởi động lại lạnh đọc ngay từ disk cache (`0` chuỗi `"Connect online"`, `0` crash), và 10/10 ảnh chụp menu/tab thể hiện rõ rệt dải gradient 3 tầng sắc nét.

### Links
- Related ERR-ID: `ERR-20261203-022`
- Files: `Backend/src/routes.ts`, `NovelModels.kt`, `NovelLocalStore.kt`, `NovelApiClient.kt`, `NovelViewModel.kt`, `DetailAndReaderScreens.kt`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `NextAiNovelCoreTest.kt`

---

## ACQ-20261203-025 — Chuẩn Liền Khối Gradient Draw-Phase Cho `HorizontalPager`, Đồng Bộ Tab Không Tự Nhảy & Gia Cố Bảo Mật Toàn Trình Full-Stack (V3.7.2)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `ClientSecurityCrypto.kt`, `AudiobookTtsEngine.kt`, `Backend/src/*.ts`, `apps/web/{app.js,styles.css,cms.js,cms.html,review.html}`
- Created at: 2026-12-03
- Updated at: 2026-12-03
- Owner/Agent: `ceo-1company`
- Tags: `draw-phase-gradient`, `zero-gap-pager`, `race-free-pager-sync`, `pointerinput-closure`, `pure-kotlin-base64`, `anr-free-audio`, `backend-security`, `temp-store-tests`, `safe-url-xss`, `responsive-cascade`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Kiến Trúc Nền Gradient Liền Khối 0px Khe Trắng Khi Vuốt `HorizontalPager` (Draw-Phase Backdrop):**
   - Để dải chuyển màu 3 tầng (TopBar → SubTabs → Vùng trên Hero Banner) tuyệt đối liền khối như một tấm kính màu đồng nhất trong suốt quá trình kéo ngang giữa các menu — **KHÔNG** vẽ nền gradient bên trong từng trang con và **KHÔNG** dùng `scaleX/Y` thu nhỏ `LazyColumn` (sẽ tạo khoảng trắng hình chữ T giữa header và hai mép trang).
   - Thay vào đó: đặt **1 lớp nền Zone-3 tĩnh toàn chiều rộng dùng `.drawBehind`** nằm ngay phía sau `HorizontalPager`, đọc `MenuAccentPalette.liveDiscoverAccent.value` (cập nhật theo ngón tay vuốt trong `LaunchedEffect`/`snapshotFlow` hoặc Draw Phase), nối khít stop-alpha giữa Zone-1 TopBar (`.drawBehind`), Zone-2 SubTabs (`.drawBehind`), và Zone-3 Backdrop, trong khi `HorizontalPager` & `LazyColumn` giữ nền `Color.Transparent`. Kết quả: **0px khe trắng, 0 recomposition storm 120fps**.
2. **Đồng Bộ 2 Chiều `HorizontalPager` ↔ State Không Tự Nhảy Menu Khi Khởi Động (`Race-Free Pager Sync`):**
   - Chỉ lắng nghe cử chỉ vuốt người dùng qua `snapshotFlow { pagerState.settledPage }.distinctUntilChanged().drop(1)` (bỏ qua emit khởi tạo), chặn ping-pong bằng `programmaticTargetPage`, dùng `scrollToPage` không animation khi danh sách menu (`topMenuPages`) thay đổi cấu trúc trong lúc hydrate, truyền `state.selectedCategoryId` (single source of truth) cho `DiscoverSubTabsBar`, và tuyệt đối không đổi màu header theo chu kỳ auto-slide 4.5s của Hero Banner.
3. **An Toàn Vòng Đời Compose, Crypto API 24 & ANR-Zero Audio:**
   - Mọi `MutableState` được capture trong `.pointerInput(Unit)` (như `ReaderScreen` `showHud`) phải giữ 1 instance cố định (`remember { mutableStateOf(false) }`) và reset bằng `LaunchedEffect(keys)` — không bao giờ keyed `remember(chapterNumber)` làm closure Chương 1 trở thành stale trên Chương 2+.
   - Tách riêng composable cho mọi vòng lặp 1Hz (`ReaderRewardRingPill`, `RotatingSearchHintTicker`), cung cấp `SlimHairlineProgressBar(fractionProvider: () -> Float)` Draw-Phase, cô lập `audioState.map { it.isVisible }.distinctUntilChanged()` ở màn gốc, dùng pure-Kotlin RFC 4648 Base64 (tương thích 100% Android API 24–25 & JVM JUnit, 0 lỗi Lint `NewApi`), và đẩy toàn bộ `MediaPlayer.release()` / `TextToSpeech.shutdown()` sang background single-thread executor kèm `AudioFocus` & `ACTION_AUDIO_BECOMING_NOISY`.
4. **Hàng Rào Bảo Mật Backend + Web/CMS + Cách Ly Test Store:**
   - Backend luôn kiểm tra `isUserVip` ở `VIP` unlock, tách biệt `isTextUnlocked` vs `isAudioUnlocked`, dùng `Object.hasOwn()` chống prototype pollution (`toString`) trên bản đồ thưởng, chặn leo quyền `USER` JWT vào admin, dùng `fsyncSync` + `.bak` atomic persist, chặn `413` vượt giới hạn body, và cách ly 100% test suite sang file tạm `os.tmpdir()`.
   - Web/CMS/Review bắt buộc bọc mọi URL động qua `safeUrl()`/`safeCssUrl()`, tuyệt đối không đặt mật khẩu demo hardcode hoặc `<audio src>` chết vào DOM tĩnh, giải phóng `AudioContext.close()` khi đóng player, giữ thanh điều hướng Tablet (`641–960px`) hiển thị qua `.mobile-bottom-nav` và đặt các quy tắc responsive `<= 768px` / `<= 640px` ở cuối file CSS.

### When to use
Áp dụng làm chuẩn bắt buộc khi thiết kế mọi màn hình đa danh mục vuốt ngang (`HorizontalPager` + ambient gradient), trình đọc truyện/tài liệu có HUD tương tác, và mọi đợt tổng kiểm toán bảo mật/hiệu năng full-stack (Node/TS + Android Compose + Web/CMS).

### When not to use
Không áp dụng `drop(1)` cho `snapshotFlow { settledPage }` nếu ứng dụng chủ đích yêu cầu phát sự kiện analytics ngay ở trang đầu tiên lúc khởi tạo (khi đó tách riêng `LaunchedEffect(Unit)` cho analytics khởi tạo).

### Evidence / Verification
- Backend: `npm run build` (`tsc`) 0 lỗi, `npm test` **63/63 PASS** (`cmsPage5Ms: 6.36ms`), live Scheduled Task `Drama-Novel-Backend-5104` khỏe mạnh (`1.077` truyện, `26.005` chương).
- Android: `:app:compileDebugKotlin` **0 cảnh báo**, `:app:lintDebug` **0 lỗi**, `:app:testDebugUnitTest` **PASS 100%**, `:app:assembleDebug` thành công; ảnh chụp live emulator `32_MID_SWIPE_romance_to_billionaire.png` & `34_MID_SWIPE_billionaire_to_fantasy.png` chứng minh 0px khoảng trắng khi vuốt giữa các menu, `13_reader_ch2_hud.png` chứng minh HUD Chương 2 mở mượt, `FATAL EXCEPTION = 0`.
- Web/CMS/Review: Playwright live audit **12/12 PASS** (`1440px`, `768px`, `390px`, `/cms`, `/review`) với `0` console error, `0` page error và `0` HTTP 404.

### Links
- Related ERR-ID: `ERR-20261203-023`
- Files: `CODE_REVIEW_AUDIT_V372.md`, `Backend/src/*.ts`, `Backend/tests/api.test.mjs`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `ClientSecurityCrypto.kt`, `AudiobookTtsEngine.kt`, `apps/web/{app.js,styles.css,cms.html,cms.js,review.html}`

---

## ACQ-20261204-026 — Chuẩn Phát Audio Nền Không Mất Tiếng (`mediaPlayback` Foreground Service + `MediaSession`), Preload Trước Khi Phát & Chống Thanh Progress Chạy Ảo (V3.7.3)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `AudioPlaybackForegroundService.kt`, `AudioPreloadCache.kt`, `AudiobookTtsEngine.kt`, `NovelViewModel.kt`, `AndroidManifest.xml`, `Backend/src/routes.ts`, `apps/web/app.js`
- Created at: 2026-12-04
- Updated at: 2026-12-04
- Owner/Agent: `ceo-1company`
- Tags: `background-audio`, `foreground-service`, `media-session`, `wake-lock`, `audio-preload-cache`, `zero-fake-tick`, `web-media-session`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Kiến Trúc Phát Audio Nền Bất Tử Trên Android 12–16 / Samsung One UI (`AudioPlaybackForegroundService` + Process Singleton):**
   - Bắt buộc khai báo quyền `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK` và `<service android:foregroundServiceType="mediaPlayback" />`; đặt engine âm thanh ở singleton cấp tiến trình (`DramaNovelAudioRuntime`) thay vì tạo/hủy trong `ViewModel.onCleared()` để phát nền sống xuyên Activity pause, xoay màn hình và tắt màn hình.
   - Đồng bộ `MediaSession` (`PlaybackState`, `MediaMetadata`, callback `onPlay/onPause/onSkipToPrevious/onSkipToNext/onSeekTo/onStop`) + `PARTIAL_WAKE_LOCK` có trần thời gian an toàn (60 phút) + `mp.setWakeMode(PARTIAL_WAKE_LOCK)` và khử cập nhật thừa cho `NotificationManager` (chỉ post lại khi chữ ký trạng thái đổi, không spam 1Hz).
2. **Chiến Lược Preload-First Trước Khi Phát Đến (`AudioPreloadCache` 180 MB LRU + Web `blob:` Cache):**
   - Ưu tiên tuyệt đối đường dẫn tệp âm thanh trực tiếp (`.m4a/.mp3`) thay vì playlist 2-hop `.m3u8` bọc 1 đoạn.
   - Tải trước đa điểm: (a) mở `StoryDetail` hoặc `Reader` → tải sẵn ngay `Ch. đang xem` + `Ch. kế tiếp`; (b) khi bắt đầu phát `Ch. N` → tải ngầm đồng thời `Ch. N+1` và `Ch. N+2` (dừng sạch trước ranh giới Paywall chưa mở khóa) bằng tải chống trùng (`ConcurrentHashMap` in-flight), giới hạn `Semaphore(2)`, ghi nguyên tử `.tmp → final` và phát trực tiếp qua `FileInputStream(file).fd` (0ms buffer, miễn nhiễm hoàn toàn nghẽn mạng nền).
   - Trên Web (`apps/web/app.js`): dùng HTML5 `<audio>` + bộ đệm `webAudioPreloadCache` (`blob:` LRU 4 file có `URL.revokeObjectURL`) nạp ngay khi mở Reader & khi phát chương hiện tại, kết hợp `navigator.mediaSession` và tự chuyển chương khi `onended`.
3. **Kỷ Luật Telemetry Âm Thanh Thật (`Zero-Fake-Tick`):**
   - Tuyệt đối không dùng watchdog ngắn (~1s) tự giết `MediaPlayer.prepareAsync()` rồi rơi âm thầm về `OFFLINE_TTS` im lặng.
   - Vòng lặp cập nhật thanh tiến trình chỉ được tăng `positionSec` khi `MediaPlayer.isPlaying == true` (hoặc `UtteranceProgressListener.onStart()` xác nhận TTS đang phát tiếng thật). Khi luồng giọng đọc gặp sự cố mạng, dừng thanh tiến trình, hiển thị rõ `playbackError` và cho phép chạm Play thử lại.
   - Giữ `AudioFocus` và `ForegroundService` liền mạch xuyên bước tự chuyển chương (`onChapterCompleted` → chỉ nhả focus khi gọi `onQueueExhausted()`).

### When to use
Áp dụng làm chuẩn bắt buộc cho mọi ứng dụng sách nói, podcast, nghe nhạc, học ngoại ngữ chạy trên Android (API 24–36) và Web SPA cần phát nền ổn định, điều khiển khóa màn hình/tai nghe và chuyển bài/chương tức thì không bị hẫng tiếng.

### When not to use
Không cần tải trọn file `.m4a` vào RAM/disk nếu nguồn phát là livestream vô hạn (radio live không có `#EXT-X-ENDLIST`); khi đó dùng streaming tuần tự kèm `ForegroundService` + `PARTIAL_WAKE_LOCK`.

### Evidence / Verification
- Backend: `npm run build` (`tsc`) 0 lỗi, `npm test` **63/63 PASS**, live Scheduled Task `Drama-Novel-Backend-5104` trả HTTP 200 với đầy đủ `audioUrl` + `fallbackUrl` cho chuẩn ID APK `/api/v1/audio/stream/yt_en_7418ca70a9_ch_1`.
- Android: `:app:compileDebugKotlin` **0 cảnh báo**, `:app:lintDebug` **0 lỗi**, `:app:testDebugUnitTest` **PASS 100%** (bao gồm 2 JUnit test mới cho `AudioPreloadPolicy`); kiểm thử thực tế ADB trên `emulator-5554` xác nhận **2 file `.m4a` (24.5 MB)** đã preload sẵn TRƯỚC khi bấm Play, **3 file `.m4a` (36.7 MB)** khi đang nghe Ch. 1, giữ `AudioPlaybackForegroundService isForeground=true` + `MediaPlayer state:started mutedState:none 24000Hz` + `MediaSession PLAYING` tiến liên tục tới `00:57` ở màn Home và chuyển tức thì sang Chương 2 qua `cmd media_session dispatch next` dưới nền (`FATAL EXCEPTION = 0`).
- Web: Playwright live check **PASS 100%** (`pre_play_audio_fetches` tải `ch_01.m4a`, phát tức thì từ `blob:` cache, tự preload `ch_02.m4a`, `navigator.mediaSession.playbackState == "playing"`, `0` lỗi console/page/HTTP).

### Links
- Related ERR-ID: `ERR-20261204-024`
- Files: `AudioPlaybackForegroundService.kt`, `AudioPreloadCache.kt`, `AudiobookTtsEngine.kt`, `NovelViewModel.kt`, `NovelApiClient.kt`, `AndroidManifest.xml`, `MainAppScaffold.kt`, `StudioParityScreens.kt`, `HlsAudioPlayerTest.kt`, `Backend/src/routes.ts`, `apps/web/app.js`


---

## ACQ-20261204-027 — Chuẩn Phòng Thủ OOM Cho Ứng Dụng Android Nhúng Catalog Lớn Trên Máy 4GB / Android 11+

- Status: STANDARD
- Category: PERFORMANCE
- Component/Module: `AndroidManifest.xml`, `MainAppScaffold.kt` (`CoverBitmapCache`), `MainActivity.kt`
- Created at: 2026-12-04
- Updated at: 2026-12-04
- Owner/Agent: `ceo-1company`
- Tags: `android`, `oom-defense`, `large-heap`, `rgb-565`, `on-trim-memory`, `meminfo`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Bật `android:largeHeap="true"` khi app nhúng catalog offline `>= 500` đầu sách:** Máy Android 10–12 phổ thông (4GB RAM như Samsung Galaxy A50s) khóa ART heap mặc định ở `192 MB`; bật `largeHeap` mở trần hợp lệ lên `512 MB` giúp tránh vỡ heap đột ngột khi đổi ngôn ngữ/mở nhiều màn hình + `MediaPlayer`/Compose.
2. **Giải mã bìa JPEG bằng `Bitmap.Config.RGB_565` & `inSampleSize` thích ứng:** Ảnh bìa `.jpg`/`.jpeg` không có kênh alpha nên dùng `RGB_565` (`2 byte/px` thay vì `4 byte/px` `ARGB_8888`) tiết kiệm ngay **50% RAM ảnh** mà vẫn giữ độ nét trên màn hình `420dpi`; tự hạ `inSampleSize = 2` cho ảnh `>= 600px` trên máy có `maxMemory <= 256 MB` và tính đúng `sizeOf` trong `LruCache`.
3. **Bắt buộc gắn vòng đời `onTrimMemory` / `onLowMemory`:** Override trong `MainActivity` để `CoverBitmapCache.trimMemory(level)` tự cắt `1/3` khi `TRIM_MEMORY_UI_HIDDEN` và `evictAll()` khi `TRIM_MEMORY_RUNNING_LOW`.
4. **Cổng kiểm định RAM thực tế:** Luôn kiểm thử E2E kèm `adb shell dumpsys meminfo <pkg>` và Logcat Crash/OOM Gate trên ít nhất 1 máy 4GB Android 10–12.

### When to use
Áp dụng cho mọi app Android đọc truyện, sách nói, thương mại điện tử hoặc thư viện ảnh có dữ liệu preloaded lớn và lưới nhiều bìa ảnh độ phân giải cao.

### When not to use
Không dùng `RGB_565` cho ảnh `.png` cần nền trong suốt (alpha channel) hoặc gradient UI tinh tế cần 8-bit mỗi kênh (giữ `ARGB_8888` cho `.png`).

### Evidence / Verification
- Android build & tests: `:app:testDebugUnitTest` **63/63 PASS**, `:app:assembleDebug` **BUILD SUCCESSFUL** (`205.6 MB`).
- Kiểm thử thực tế trên **Samsung Galaxy A50s (`SM-A507FN`, Android 11, 4GB RAM)** qua `scripts/qa_v375_samsung_a50_e2e.py`: toàn trình 8 nhóm chức năng (chuyển `VI/KO/ES`, đọc truyện, phát audio nền, 5 tab đáy) đạt **`APP_FATALS_COUNT = 0`, `oom_hits = 0`**, đo `dumpsys meminfo` giữ ổn định `Java Heap = 242.7 MB` trong trần `512 MB`.

### Links
- Related ERR-ID: `ERR-20261204-025`
- Files: `AndroidManifest.xml`, `MainAppScaffold.kt`, `MainActivity.kt`, `scripts/qa_v375_samsung_a50_e2e.py`

---

## ACQ-20261204-028 — Chuẩn Sản Xuất Bìa Sách Độc Bản Đa Ngôn Ngữ (Bespoke AI Art, Vùng An Toàn Góc Trên & DirectWrite Devanagari)

- Status: STANDARD
- Category: DESIGN
- Component/Module: `scripts/render_yt_multilang_covers.py`, `scripts/render_hindi_covers_directwrite.ps1`, `apps/web/review.html`
- Created at: 2026-12-04
- Updated at: 2026-12-04
- Owner/Agent: `ceo-1company`
- Tags: `bespoke-covers`, `multilang-typography`, `directwrite`, `devanagari`, `safe-zone`, `cache-bust`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **100% Tranh Minh Họa Độc Bản (Zero Recycled Plates):** Mọi đầu sách nhập mới phải gen tranh riêng theo đúng bối cảnh, thời đại và nhân vật của truyện bằng `image-generator` (tỷ lệ `2:3`, không chữ trên nền, giữ 28% đáy tối dịu để đặt chữ tiêu đề), lưu vào `bespoke_plates/{storyId}.jpg` và ưu tiên tuyệt đối trên mọi plate dự phòng.
2. **Vùng An Toàn 2 Góc Trên (`120×60px`):** Cấm tuyệt đối in chữ/nhãn ngôn ngữ vào góc trên-trái và góc trên-phải của bìa sách `600×900`, vì UI Android & Web luôn phủ badge `END` / `#1` (góc trái) và icon 🎧 (góc phải) lên vùng này.
3. **Engine Chữ Chuẩn Theo Hệ Chữ:** Chữ Latin/Hàn (`ES/EN/VI/KO`) kết xuất sắc nét bằng font bản địa (`georgiab.ttf`, `malgunbd.ttf`); riêng hệ chữ phức hợp Indic (`HI` Devanagari, Thái, Ả Rập) **bắt buộc kết xuất qua Windows WPF DirectWrite (`Nirmala UI`)** hoặc HarfBuzz để không bao giờ bị đảo nguyên âm *matra*, và luôn soi kiểm định trực quan bằng `read_file`.
4. **Cache-Busting Trên Cổng Duyệt:** Đính tham số `?v=<timestamp>` trên thẻ `<img>` của `/review` (`review.html`) để khi thay bìa mới, trình duyệt hiển thị ngay ảnh mới mà không dính cache cũ.

### When to use
Áp dụng bắt buộc cho mọi đợt nhập sách mới (tiếng Việt, Anh, Hàn, Tây Ban Nha, Hindi và các ngôn ngữ mở rộng) cũng như khi làm mới ảnh bìa cho chiến dịch Store/Web/App.

### When not to use
Không áp dụng cho ảnh đại diện nhỏ hình vuông (`1:1`) của tác giả hoặc biểu tượng thể loại không có overlay góc.

### Evidence / Verification
- Đã sinh và duyệt trực quan **7/7 bìa độc bản KO/ES** (`ytml_es_07` tàu buồm gỗ thế kỷ 17 cập vịnh Bensalem, `ytml_es_06` phố đêm Gothic, `ytml_es_01` sa mạc Sahara, `ytml_ko_02` kiếm khách & tiểu Bạch Hổ, `ytml_ko_05` Morwick Farm, `ytml_ko_06` cầu kênh Saint Petersburg, `ytml_ko_07` viên Hồng Ngọc Xanh 221B Baker Street) + **7/7 bìa Hindi DirectWrite** (`ytml_hi_01..07`, xác minh trực quan chuẩn 100% dấu Devanagari).
- Ảnh chụp trực tiếp trên Samsung A50s (`04_a50_lang_ko_bespoke_books.png`, `05_a50_lang_es_bespoke_books.png`) xác nhận 0 lỗi đè nhãn `END` / 🎧, bìa sắc nét.

### Links
- Related ERR-ID: `ERR-20261204-026`
- Files: `scripts/render_yt_multilang_covers.py`, `scripts/render_hindi_covers_directwrite.ps1`, `apps/web/review.html`

---

## ACQ-20261204-029 — Chuẩn Pipeline Nhập Kho Audiobook Đa Ngôn Ngữ (`KO/ES/HI`) Khớp Text–Audio 1:1 & Kiểm Định Liền Mạch `continuityReport`

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `scripts/ingest_yt_multilang_15ch.py`, `scripts/publish_yt_multilang_15ch.py`, `scripts/apply_v374_final9_trims.py`, `Backend/src/routes.ts`, `apps/web/review.html`
- Created at: 2026-12-04
- Updated at: 2026-12-04
- Owner/Agent: `ceo-1company`
- Tags: `multilang-audiobook`, `whisper-chunked`, `continuity-report`, `promo-excision`, `review-deck`, `auto-dub-guard`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Sàng Lọc Kênh & Xác Minh Ngôn Ngữ Thực Trước Khi Tải:** Luôn đọc mẫu transcript đầu + cuối video để loại kênh sai ngôn ngữ (ví dụ `@bulbuleachyut` là tiếng Nepal dù YouTube gắn `hi`), kênh self-help phi hư cấu, video tóm tắt và truyện chưa hoàn kết / cliffhanger trước khi tốn băng thông tải audio.
2. **Tải Audio Đa Ngôn Ngữ An Toàn (`deno` EJS + Khóa Ngôn Ngữ Gốc + Chống Burst):**
   - Dùng `yt-dlp` kèm `deno` (`--js-runtimes deno:... --remote-components ejs:github`) và bộ lọc định dạng **`ba[language^={lang}]`** để tuyệt đối không tải nhầm track lồng tiếng Anh tự động (`[en-US] dubbed-auto`) trên video Hindi/ES/KO.
   - Bật pacing `--sleep-requests 2` và cơ chế resumable cache (`cache/{vid}/`) để tránh kích hoạt IP rate-limit (`HTTP 403/429`).
3. **Nhận Dạng Whisper Không Tràn RAM (`600s` Chunking) & Cắt Quảng Cáo Khớp 1:1 (Cả Đầu/Cuối Lẫn Giữa Chương):**
   - Với audio dài > 20 phút, cắt WAV theo từng lát `600s` với `vad_filter=False` (`< 120 MB` RAM/worker, triệt tiêu OOM `3.39 GiB` của `silero-vad`).
   - Sau vòng cắt tự động, mọi file thuộc nhóm `needs_review` và mọi mốc quảng cáo giữa chương phát hiện khi biên tập (như 6 đoạn `Booktime`, `50k`, `Giang Tuệ Mẫn`, `Top Ngôn Tình`, khoảng lặng đuôi > 30s) phải được định vị đến từng từ (`word_timestamps=True`), cắt ghép mượt bằng `acrossfade=d=0.06` rồi kiểm chứng lại bằng Whisper hậu cắt.
4. **Cổng Xuất Bản Bắt Buộc `continuityReport` & Cổng Duyệt `/review`:**
   - Chỉ cho xuất shard vào `Backend/data/catalog_shards/` những bộ đã biên tập 100% chương, có `continuityReport` (`isContinuous: true`, `isCompleted: true`, tuyến nhân vật, tóm tắt cốt truyện, bằng chứng kết thúc), tiêu đề chương bản địa súc tích không tiền tố thừa, `0` quảng cáo kênh còn sót và đồng bộ `ffprobe` từng chương `.m4a`.
   - Gắn `reviewStatus: "PENDING_REVIEW"`, `importBatch` riêng và hỗ trợ mở thẳng bằng deep-link `/review?batch=<BATCH_ID>` có tab `✓ Mạch truyện & Kết`.

### When to use
Áp dụng cho mọi đợt mở rộng kho sách nói đa ngôn ngữ từ nguồn YouTube/podcast hoặc các đợt tổng rà soát làm sạch quảng cáo trên kho audio hiện hữu.

### When not to use
Không dùng `whisper` phiên âm lại khi đã có bản thảo gốc chuẩn xuất bản khớp 100% giọng đọc phòng thu (khi đó chỉ cần forced alignment cho mốc thời gian chương).

### Evidence / Verification
- V3.7.4 toàn kho: `25.526` chương văn bản (`0` quảng cáo kênh) + **341/341 file audio = 100%** (`285` file cắt tổng `6.292,4s ≈ 104,9 phút`, `0` `needs_review`), hậu kiểm Whisper trên 4 file mẫu xác nhận 0 từ quảng cáo sót.
- Đợt 15 kênh đa ngôn ngữ (`YT_ML15_20261204`): **7/7 bộ Đợt 1 (`4 KO + 3 ES`, `125` chương / `991,5` phút)** vượt qua toàn bộ cổng kiểm định `publish_yt_multilang_15ch.py`, live trên `http://127.0.0.1:5104/review?batch=YT_ML15_20261204` (`npm test` **63/63 PASS**, 7/7 cover HTTP `200`, 125/125 `.m4a` HTTP `206`, 7/7 SEO reader HTTP `200`).

### Links
- Related ERR-ID: `ERR-20261204-027`
- Files: `scripts/ingest_yt_multilang_15ch.py`, `scripts/publish_yt_multilang_15ch.py`, `scripts/apply_v374_final9_trims.py`, `scripts/resume_yt_multilang_wave2.ps1`, `Backend/src/routes.ts`, `apps/web/review.html`

---

## ACQ-20261205-030 — Chuẩn Cứng Tiền Kỳ 6 Bộ Tài Sản (`PREPROD_ASSET_LOCK`), `Claude to Flow v1.5.0` 2 Pha & Hậu Kỳ Local 3-Bus Cho Phim AI 1STUDIO

- Status: STANDARD
- Category: PROCESS
- Component/Module: `TOOLS/preprod-gate.cjs`, `TOOLS/flow-ctl.mjs`, `TOOLS/ExtentionVideo/`, `PROJECTS/ai-film-knowledge-base/`, `PROJECTS/1studio-film-studio-spec/`
- Created at: 2026-12-05
- Updated at: 2026-12-05
- Owner/Agent: `ceo-1company`
- Tags: `ai-film`, `preprod-gate`, `character-360`, `expressions`, `wardrobe-props`, `multi-angle-background`, `google-flow`, `local-post-production`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Cổng Cứng 6 Bộ Tài Sản Tiền Kỳ (Bắt buộc trước mọi lượt gen Video sản xuất):**
   - **Bộ 1 — Nhân vật (`assets/characters/<id>/`):** Đủ 3 gói con cho TỪNG nhân vật: `turnaround_360/` (Chính diện · 3/4 · Ngang · Sau), `expressions/` (6–8 biểu cảm khuôn mặt), `wardrobe_footwear_props/` (bảng tách quần áo, giày dép & phụ kiện đi kèm).
   - **Bộ 2 — Background đa góc & đa chiều (`assets/backgrounds/<id>/`):** Đủ 5 góc cố định của cùng 1 không gian (`establishing_3_4`, `reverse_180`, `side_left_right`, `high_angle`, `detail_closeup`) + `>= 3 spatialAnchors`.
   - **Bộ 3–6:** `assets/props/` (Hero Props) · `assets/lookdev/` (Lookdev/Ánh sáng theo hồi) · `assets/keyframes/` (Storyboard Start/End Keyframes dùng Ingredients) · `assets/audio_bible/` + `preprod_lock.json` (`lockStatus: "LOCKED"`).
2. **Cưỡng Chế Tự Động Bằng Code (`preprod-gate.cjs` + `flow-ctl.mjs` + `flow-bridge.js`):**
   - Khởi tạo chuẩn bằng `node E:\1studio\TOOLS\flow-ctl.mjs preprod-init "<project-dir>" --duration 180`.
   - Pha 1 chạy `--mode image` (`Nano Banana 2.1` qua `Claude to Flow v1.5.0`, không gắn prefix văn bản vào prompt ảnh tránh `AF-ERR-12`) + `control harvest_images`.
   - Pha 2 (`--mode video` / MCP `send_scenes_to_flow`) **bị chặn cứng (`HTTP 400 / EXIT 1 PREPROD_ASSET_LOCK_REQUIRED`)** nếu chưa vượt `preprod-check`; công thức quân số Veo 8s: **3 phút = 25 cảnh**, chia lô `<= 6` cảnh, `delay >= 90s`, đối soát `rendered === expected`.
3. **Gen Video Chỉ Thoại Không Nhạc · Cấm Bỏ Shot Lỗi · Cổng Hậu Kỳ Local 3-Bus (`AF-ERR-83/84/87` & `ENG-ERR-86/88`):**
   - **Gen video CHỈ CÓ THOẠI, TUYỆT ĐỐI KHÔNG NHẠC NỀN:** `validateVideoPromptsNoMusic` trong `preprod-gate.cjs` chặn cứng (`VIDEO_PROMPT_MUST_EXCLUDE_BGM`) mọi prompt video thiếu `no background music` hoặc yêu cầu nhạc/BGM.
   - **Cấm bỏ shot lỗi & Cấm ghép thiếu (`postprod-check`):** Mọi shot bị lỗi trên Flow bắt buộc gen lại thay thế. Trước hậu kỳ, `flow-ctl.mjs postprod-check "<project-dir>"` (và `local-post-produce.mjs`) kiểm **log gen video** + kiểm **đủ đúng 100% chuỗi ID `SHOT_001 → SHOT_NNN`** — thiếu dù 1 shot lập tức chặn cứng (`POSTPROD_MISSING_SHOTS_BLOCKED`) và liệt kê `missingShots[]` để gửi gen lại bổ sung.
   - **Chuyển cảnh mượt 8s/15s & Nhạc nền xử lý 100% ở Hậu kỳ Local:** Cắt mép khựng `0.2–0.4s` + chuyển cảnh mượt (`Cut-on-Action` / `xfade` / `dissolve` + `J/L-Cut`) tại mọi điểm hết đoạn `8s` hoặc `15s`; ghép **1 nhạc nền liên tục (`Bus 3`)** xuyên suốt nhiều đoạn video để chuyển âm thanh & cảm xúc liền mạch (`sidechaincompress` auto-ducking `-8 dB`, `fade-out`/`acrossfade 1.5–3s`), xuất master `-fps_mode cfr` (FFmpeg 8), `24fps`, `yuv420p`, `bt709`, 2-pass `-14 LUFS`.

### When to use
Mọi dự án sản xuất tập phim ngắn, hoạt hình 2D/3D, anime, TVC hoặc series nhiều tập trên Google Flow (Veo 3 + Nano Banana 2.1), Seedance, Kling, LTX hay ComfyUI Local tại `1STUDIO`.

### When not to use
Chỉ được tạm bỏ qua bước khóa đầy đủ 6 bộ (bắt buộc khai báo tường minh `--allow-draft-t2v --reason "..."`) khi chạy bài test kỹ thuật kết nối/DOM ngắn 1 clip, tuyệt đối không áp dụng cho tập phim sản xuất bàn giao.

### Evidence / Verification
- E2E gate test: `preprod-check` trả `exit 1` khi thiếu tài sản, `flow-ctl.mjs push --mode video` & `POST http://127.0.0.1:8765/push` trả `PREPROD_ASSET_LOCK_REQUIRED`; sau khi đủ 6 bộ + `LOCKED` trả `exit 0 PREPROD_LOCKED_PASS`.
- Chrome extension live đã tự cập nhật và báo về bridge `version: 1.5.0`; SHA-256 của 3 bản mirror `ai-film-director-1studio` và 2 bản `flow-batch-video` trùng khớp 100%.

### Links
- Related ERR-ID: `ERR-20261205-028`
- Files: `TOOLS/preprod-gate.cjs`, `TOOLS/flow-ctl.mjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/manifest.json`, `PROJECTS/ai-film-knowledge-base/01_BO_TRI_THUC_CHUNG_LAM_PHIM_AI.md`, `PROJECTS/ai-film-knowledge-base/09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md`, `PROJECTS/1studio-film-studio-spec/01_TRI_THUC_VA_SO_DEN_LOI_CODE_WEB_APP_AI_VIDEO.md`

---

## ACQ-20261205-031 — Quy Chuẩn Kiểm Định Forensic 24 FPS, Diệt "Tiền Kỳ Giấy" (`I2V/Ingredients`), `Cut-on-Action` Chống Bóng Ma & Auto Shot-Matching Màu Cho Phim AI (`AF-ERR-88..95`)

- Status: STANDARD
- Category: QA
- Component/Module: `PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/analyze_24fps_forensic.py`, `PROJECTS/ai-film-knowledge-base/`, `PROJECTS/1studio-film-studio-spec/`, `TOOLS/ExtentionVideo/`
- Created at: 2026-12-05
- Updated at: 2026-12-05
- Owner/Agent: `ceo-1company`
- Tags: `ai-film`, `forensic-24fps`, `i2v-ingredients`, `cut-on-action`, `color-matching`, `mad-spike-gate`, `continuity-qa`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Diệt "Tiền Kỳ Giấy" (`AF-ERR-88 / ENG-ERR-89`):** Không bao giờ chỉ gen 6 bộ Tiền kỳ lưu trên đĩa rồi gửi prompt chữ trần (T2V) lên Veo/Kling/Seedance. Mọi shot sản xuất phải gắn ảnh **`Ingredients to Video` / `Start Frame (I2V)`** để khóa cứng khuôn mặt, phụ kiện, quân số nhóm (`N ≥ 4` — `AF-ERR-89`) và bố cục tường/cửa sổ nội thất (`AF-ERR-94`).
2. **Luật Prompt 1 Nhịp + Khóa Tay Cầm + 0 Đụng Độ Từ Khóa (`AF-ERR-90 / 91 / 94 / 95`):**
   - Mỗi clip 8s chỉ chứa **1 cú máy liền mạch** (`Single continuous unbroken take, no internal cuts, no scene changes`).
   - Ghi rõ tay cầm & kích thước đạo cụ cố định (`held firmly in RIGHT paw throughout`) + vector hướng màn hình (`LEFT → RIGHT`).
   - Cấm dùng chung danh từ trang phục cho 2 bộ phận khác nhau giữa các nhân vật (VD: dùng `red cloth wrist-cuffs` thay vì `red bandana wristbands` khi nhân vật khác đã có `green neck bandana`).
3. **Chuyển Cảnh Chuẩn Điện Ảnh Chống Bóng Ma (`AF-ERR-92 / ENG-ERR-93`) & Auto Per-Act Shot-Matching Grade (`AF-ERR-93 / ENG-ERR-94`):**
   - **Cắt nội cảnh đổi góc:** Dùng **Hard Cut-on-Action (0-frame hình)** + **J/L-Cut âm thanh `0.25–0.40s`** + Bus 2/3 liên tục (xóa sổ hoàn toàn 4–6 frame bóng ma `-19.3%` độ nét của `0.25s xfade`).
   - **Chỉ dùng `xfade 0.15–0.25s`** khi có khói/chớp phép che nối; **chỉ dùng `dissolve 0.5–0.7s`** tại ranh giới đổi Hồi/Bối cảnh/Thời gian.
   - Chạy bước **Auto Per-Act Luma & White-Balance Matching** trước khi nối để mọi vết cắt trong cùng Hồi thỏa `|ΔLuma| <= 12` và `|ΔWarmth| <= 12`.
4. **Cổng Kiểm Định Forensic 24 FPS Bắt Buộc:** Băm toàn bộ video master ở `24 fps`, chạy `analyze_24fps_forensic.py` đo trên 100% frame (`frozenRuns === 0`, phát hiện cắt cảnh ngầm `MAD > 3.0×` median, độ sụt nét biên chuyển cảnh, `ΔLuma/ΔWarmth`) và dựng lưới `5 frame/shot` (`START/Q1/MID/Q3/END`) soi trực tiếp bằng `read_file` đối chiếu với `BOARD_1/2` trước khi chốt phát hành!

### When to use
Bắt buộc áp dụng cho mọi tập phim ngắn, hoạt hình 2D/3D, anime, TVC hoặc series nhiều cảnh xuất từ Google Flow (Veo 3), Seedance, Kling, LTX hay ComfyUI trước khi bàn giao hoặc làm tiền đề nâng cấp sang bản V2.

### When not to use
Không cần chạy băm 24fps full-timeline trên bản test kỹ thuật đơn lẻ 1 clip 5–8 giây (chỉ cần soi 3 frame `START/MID/END` + `ffprobe`).

### Evidence / Verification
- Thực chứng trên `4.412` khung hình 24fps của `BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4`: bắt chính xác 0 frozen frames, 8 intra-shot anomalies (`SHOT_012 f2014 MAD=16.33 [6.2×]`, `SHOT_016 f2726 MAD=16.46`, `SHOT_024 f4231 MAD=15.56`), `-19.3%` bóng ma `xfade`, `ΔLuma=-31.85`, `ΔWarmth=+22.61`, mất đũa `SHOT_014`, nhân đôi đũa `SHOT_022`, và lỗi đụng độ từ khóa `"bandana"`.

### Links
- Related ERR-ID: `ERR-20261205-029`
- Files: `PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/FORENSIC_AUDIT_24FPS_EP01.md`, `PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/analyze_24fps_forensic.py`, `PROJECTS/ai-film-knowledge-base/09_SO_DEN_LOI_PHO_BIEN_CAN_TRANH_LAM_PHIM_AI.md`, `PROJECTS/1studio-film-studio-spec/01_TRI_THUC_VA_SO_DEN_LOI_CODE_WEB_APP_AI_VIDEO.md`

---

## ACQ-20261205-032 — Chuẩn Tăng Tốc V2.5 Turbo (`3.02×` Hậu Kỳ + Dual-Profile Flow), `SOP V3.0` Fail-Closed & Chưng Cất `flowkit` / `@dankieft` / `@zero-to-ai3` (`AF-ERR-96..101`)

- Status: STANDARD
- Category: PERFORMANCE
- Component/Module: `TOOLS/ExtentionVideo/` (`v1.7.0`), `TOOLS/run-dual-turbo.mjs`, `PROJECTS/bruno-ep01-full-3min/v2_master/local-post-produce-ep01-v2.mjs`, `PROJECTS/ai-film-knowledge-base/10_CHUNG_CAT_SOP_V3_FLOWKIT_VA_2_KENH_YOUTUBE.md`
- Created at: 2026-12-05
- Updated at: 2026-12-05
- Owner/Agent: `ceo-1company`
- Tags: `ai-film`, `turbo-pipeline`, `h264_qsv`, `dual-profile`, `preupload-assets`, `circuit-breaker`, `sop-v3`, `flowkit`, `premiere-xml`, `blender-previs`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Tăng tốc Hậu Kỳ Local `3.02×` + Xuất Hybrid Premiere/CapCut (`AF-ERR-96 / ENG-ERR-97`):** Tự dò phần cứng (`h264_nvenc` → `h264_qsv` trên Intel UHD 630 → `libx264 veryfast`), chạy `3` worker conform song song với fast input-seek (`-ss` trước `-i`), ghép toàn bộ đoạn Hard Cut bằng `-f concat -safe 0 -c copy` (0s nén lại), đồng thời tự sinh **FCP7 `.xml` (mở trực tiếp Adobe Premiere Pro / DaVinci Resolve)** + **3 file WAV Stems tách rời** (`Bus1_Dialogue`, `Bus2_Ambience`, `Bus3_Music3Act`).
2. **Tăng tốc Gen 25 Cảnh Trên Flow (`72p → ~15–20p`, `v1.7.0` + `run-dual-turbo.mjs`):**
   - `preupload_assets`: upload 1 phát cả 18 ảnh Tiền kỳ duy nhất qua `DOM.setFileInputFiles` (`multiple: true`, ~25s) trước khi vào hàng đợi.
   - `batchesByProject` + Dual-Profile Chrome: chia đôi danh sách cảnh chạy song song 2 Profile (`delay 45s`) không đè queue của nhau.
   - **Account-Safety Circuit Breaker (`AF-ERR-97`, từ `flowkit`):** Lưu `flow_generation_hold.json` khóa cứng submit `3600s` ngay khi gặp `UNUSUAL_ACTIVITY` / hết quota (cấm retry mù; cấm vượt reCAPTCHA/anti-bot).
3. **Chuẩn `SOP V3.0` + `Distillation Factory V1.0` (`Tailieunangcap` — `AF-ERR-98/99`):**
   - Tách `Knowledge Plane` ≠ `Production Plane`, thang tín nhiệm nguồn `S → E`, 7 lớp bản quyền tách biệt.
   - Mọi Gate (`Gate A → I`) chỉ trả `PASS | FAIL | REVIEW | BLOCKED` — **xóa bỏ `"Unsure = PASS"` → `REVIEW`**.
   - Hậu kỳ fail-closed ghép đúng `selected_take_id` (`APPROVED`, cấm chọn file nặng nhất), Stop Rule 2 lần cùng lỗi (`L1–L7`), Rubric 100 điểm (`>=85` & mọi trục `>=70`), kinh tế học `Cost_per_approved_minute`, World State Engine (`STORY ≠ EDIT ≠ GEN ORDER`), bộ 25 offline tests `T01–T25` và Contact Sheet `Dynamic Divisor Tiling` (0 ô trống).
4. **Pre-Vis 3D & Thương Mại Hóa Kênh (`@dankieft` + `@zero-to-ai3` — `AF-ERR-100/101`, `Tier D`):** Dùng `Claude + Blender MCP` 3D Clay Pre-Vis & Draft-First (`360p/480p`) + độ dài linh hoạt `3–15s` (Omni 1.2) trước khi render đắt; Shorts/Ads khóa 4 trụ: Hook 1 giây đầu, Consistency Sheet, bảng Camera-Action, và SFX Sync (*whoosh/pop/boing/riser*) đúng từng vết cắt.

### When to use
Mọi tập phim 3 phút trở lên, series nhiều tập, TVC và dây chuyền Shorts/Reels tại `1STUDIO` nhằm tối ưu chi phí/phút phim được duyệt (`Cost_per_approved_minute`) và rút thời gian sản xuất xuống `~25–30 phút/tập 3 phút`.

### When not to use
Không sử dụng các đoạn mã vượt reCAPTCHA/anti-bot (`hijack_bypass.js`) của bên thứ 3 — 1STUDIO tuyệt đối tuân thủ cơ chế phiên đăng nhập trình duyệt hợp lệ.

### Evidence / Verification
- Benchmark thực tế trên `BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4` (`Intel UHD Graphics 630`): hậu kỳ giảm từ **`976s (16m 16s)` → `322.92s (5m 23s)`** (`speedupFactor: 3.02`), `189.25s`, `1920×1080`, `24/1 CFR`, `-14.09 LUFS`, `-1.39 dBTP`, `DECODE_EXIT=0`, kèm `BRUNO_EP01_V2_PREMIERE.xml` + 3 WAV Stems.
- `run-dual-turbo.mjs --dry-run` chia sạch `13 + 12` cảnh trên 2 Profile Chrome (`estimatedGenMinutes: 11–18m`).

### Links
- Related ERR-ID: `ERR-20261205-030`
- Files: `PROJECTS/ai-film-knowledge-base/10_CHUNG_CAT_SOP_V3_FLOWKIT_VA_2_KENH_YOUTUBE.md`, `TOOLS/run-dual-turbo.mjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js`, `PROJECTS/bruno-ep01-full-3min/v2_master/local-post-produce-ep01-v2.mjs`


---

## ACQ-20261205-033 — Kiến Trúc `1STUDIO FilmOS SOP V3.0` (12 Runtime Engines, 24 Contracts V3, 9 Fail-Closed Gates, 43-Test Scale Gate S0 & Knowledge Factory WAL FTS5)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `TOOLS/FilmOS/runtime/`, `TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json`, `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`, `TOOLS/film-knowledge/`, `PROJECTS/ai-film-knowledge-base/registry/`, `Docs/Decisions/ADR-001-film-production-profile.md`, `Docs/Workflows/FILM_PRODUCTION_SOP.md`, `Docs/Architecture/FILM_RUNTIME.md`
- Created at: 2026-12-05
- Updated at: 2026-12-05
- Owner/Agent: `ceo-1company`
- Tags: `filmos`, `sop-v3`, `scale-gate-s0`, `fail-closed`, `world-state`, `money-gate`, `wal-recovery`, `qc-rubric`, `knowledge-factory`, `sqlite-wal-fts5`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Tách Bạch Hai Mặt Phẳng & 12 Module Runtime Zero-Dependency (`TOOLS/FilmOS/runtime/`):**
   - **Production Plane (10 Stages / 9 Fail-Closed Gates `GATE_A_BRIEF` → `GATE_I_RELEASE`):** `contracts` (24 JSON Schema v3 + canonical ID mapper `EPxxx_SQxxx_SCxxx_BTxxx_SHxxx`), `asset_registry` (giải mã binary PNG/JPEG/WebP thật + SHA-256 + 7-layer Rights Ledger), `world_state` (`STORY ≠ EDIT ≠ GENERATION ORDER`, `expected_state` vs `observed_state` chỉ commit từ `APPROVED`, cascade `STALE` không auto-render), `series_memory` (10-section Series Bible + immutable `RELEASED` snapshot), `gates` (Pre-Prod 6-Pack semantic + Runtime Math `±3%` + Secret/PII Guard), `adapters` (`CapabilityRegistry` cấm ép `UNKNOWN -> true` + `MockProviderAdapter` 10-method + `FlowBridgeAdapter` mặc định `dryRun: true`), `compiler` (`ReferenceResolver` cấm silent T2V fallback + `PromptCompiler`), `money_gate` (`remaining = cap - spend - reserved`, `Cost_per_approved_minute` trả `null` nếu chưa có master duyệt, cách ly draft khỏi master), `job_registry` (`CrashSafeWalStore` chịu mất điện giữa chừng + idempotency + `SUBMIT_UNKNOWN` reconcile), `qc` (5 tầng Q1–Q5 + 19 `FC_*` + Rubric 100 điểm + Retake Ladder `L1–L7` stop 2-strike + Calibration model-drift), `postprod` (fail-closed đúng `selected_take_id` `APPROVED` + đối soát disk SHA-256 + cô lập file thừa), `learning` (`corpus-joiner` dedupe + quarantine dòng mơ hồ, `FailureLedger` tách cứng `synthetic: true`).
   - **Knowledge Plane (`PROJECTS/ai-film-knowledge-base/registry/` + `TOOLS/film-knowledge/`):** 6 file JSONL chuẩn nguồn `S → E` & 7 lớp bản quyền (`sources`, `evidence`, `claims`, `model-capabilities`, `tool-registry`, `rights-registry`), `film-rules.json`, `af-err-crosswalk.json`, bộ kiểm tra `validate-kb.mjs` (chặn prompt-injection & đường dẫn cứng), `sync-skills.mjs` (đồng bộ SHA-256 cả 3 mirror `.agents/`, `.claude/`, global plugin), và `kb_index.py` (Python 3.13 SQLite WAL + FTS5 tách cứng `--scope production` loại bỏ `HYPOTHESIS`/`RESEARCH_ONLY`/`UNKNOWN`).
2. **Kỷ Luật Cổng Độc Lập & Kiểm Thử Tích Hợp Chéo (`43/43` Tests):**
   - Mọi bản nâng cấp `FilmOS` bắt buộc chạy `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` (`T01–T25` + `K01–K06` + `H01–H03` + `RT01–RT07`) và `node TOOLS/FilmOS/runtime/filmos-ctl.mjs status/validate-contracts/audit-pilots/daemon-reconcile` đạt `EXIT=0` trước khi xin duyệt lên Cổng Scale tiếp theo (`S0 → S1 → S2 → S3 → S4 → S5`).
   - Không sửa trực tiếp `main`, `AGENTS.md`, `Docs/rules.md` khi chưa có chữ ký Human Pin duyệt `ADR-001`.

### When to use
Mọi hoạt động sản xuất phim AI, series dài tập, kiểm toán pilot, nâng cấp adapter/provider và chưng cất tri thức mới trong `1STUDIO-FILM`.

### When not to use
Không tự động mở lệnh sinh video trả phí (S1+) nếu chưa có bản ghi `Approval` hợp lệ khớp `manifest_hash` và ngân sách được Chủ tịch phê duyệt.

### Evidence / Verification
- Đã được **Agent 6 & Agent 13 độc lập** tái thẩm định Vòng 2 ký **`VERIFIED_AND_ACCEPTED (SCALE GATE S0 PASS)`** tại `PHAN-BIEN/PHAN_BIEN_SOP_V3_S0.md`: **43/43 tests PASS (`EXIT=0`, `7.32s`, SHA-256 test bất biến)**, `filmos-ctl.mjs status/validate-contracts/audit-pilots/daemon-reconcile` `EXIT=0`, `sync-skills --check` `0 drift` trên 3 mirror (`48/48` checks), `kb_index.py` `journal_mode=wal` (`51` bản ghi / `47` production-eligible), live SSRF bị chặn `HTTP 400 SSRF_HOST_BLOCKED`, chi phí thực tế **`$0`**.

### Links
- Related ERR-ID: `ERR-20261205-031`
- Files: `TOOLS/FilmOS/runtime/filmos-ctl.mjs`, `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`, `PHAN-BIEN/PHAN_BIEN_SOP_V3_S0.md`, `Docs/Decisions/ADR-001-film-production-profile.md`, `Docs/Workflows/FILM_PRODUCTION_SOP.md`, `Docs/Architecture/FILM_RUNTIME.md`


---

## ACQ-20261206-034 — Kiến Trúc `1STUDIO-FILM V3.1` (`TOOLS/film-core/` SQLite WAL, Contracts V3.1, HTTP/MCP/`mcpb` Parity, Fail-Closed QA/Anti-Spoof, Rational-FPS NLE XML & Bộ 71 Test V3.1)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `TOOLS/film-core/`, `TOOLS/ExtentionVideo/bridge/`, `TOOLS/ExtentionVideo/extension/background.js`, `TOOLS/preprod-gate.cjs`, `scripts/verify.mjs`, `tests/film-core/`, `Docs/Film/`
- Created at: 2026-12-06
- Updated at: 2026-12-06
- Owner/Agent: `ceo-1company`
- Tags: `film-core`, `v3.1`, `sqlite-wal`, `contracts-v31`, `anti-spoof-hmac`, `mcpb-parity`, `rational-fps-edl`, `nle-xml`, `cost-ledger`, `offline-verified`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Lõi SQLite WAL Thật Không Phụ Thuộc npm (`TOOLS/film-core/migrations/001_runtime.sql` + `runtime/`):**
   - Dùng Python `3.13` stdlib `sqlite3 3.50.4` (`PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA synchronous = FULL`, `BEGIN IMMEDIATE`, `sqlite3.Connection.backup()` hot WAL backup + SHA-256 restore verification) tương thích Node `v20.20.2` (chưa có `node:sqlite`) và sẵn sàng nhận diện `node:sqlite` trên Node 22+.
   - Một nguồn chân lý duy nhất gồm 22 bảng (đủ 40 cột tác nghiệp trong `001_runtime.sql`, `0` cột vá ngầm ngoài migration): Job 13 trạng thái + `lease_epoch` fencing + `SubmitGrant` ngắn hạn + `UNKNOWN` reconciliation (`REVIEW_REQUIRED`, cấm tự trả về `READY`); `account_holds` dùng chung theo `account_id` (longest-hold-wins, `PENDING_RECOVERY_CHECK`, audit clearHold); `commands`/`command_results` bền theo `command_id` + per-`profile_id` heartbeat (chặn rò lệnh đích cho poller ẩn danh); `assets`/`asset_uploads` theo SHA-256 & `asset_revision`; và `CostLedgerService` nguyên tử khóa hard-cap chống race condition đa tiến trình OS (`estimate_amount: null` khi chưa rõ giá, tách biệt currency/credit, bảo toàn lịch sử khi refund/adjustment).
2. **Thống Nhất Bridge HTTP + MCP + `mcpb` & Chặn Nhầm Dự Án/Vượt Hold (`F05–F09`):**
   - `TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs` sinh trực tiếp `mcpb/server/flow-bridge.js` từ bản canonical `flow-bridge.js` kèm `build_id` + `canonical_sha256` (`--check` chặn lệch bản); cổng non-8765 tự cách ly DB trong `os.tmpdir()` (`0` tệp `.sqlite` rác trong repo).
   - Tách `projectId` nội bộ khỏi `providerProjectId` bên ngoài (xóa deadlock `/project/default_project`); `referenceImages` đăng ký fail-closed qua `AssetService` (`WAIT_ASSETS`); chặn hold đồng nhất cho cả `submit_job`/`start`/`retry_errors` trên HTTP và MCP; bảo vệ toàn bộ endpoint ghi bằng `X-Studio-Bridge-Token`; `background.js` nối vòng đời `/jobs/*`, khớp ảnh tải theo ranh giới tên tệp + SHA-256 và đánh dấu lỗi sau click Generate là `unknown` để chặn `retryErrors()` gửi trùng.
3. **QA Đáng Tin Cậy, Chống Giả Mạo Phê Duyệt Out-of-Band & Hậu Kỳ Rational-FPS NLE (`F01–F04`, `F10`, `F12–F15`):**
   - Toàn bộ 8 schema Draft-07 (`TOOLS/film-core/contracts/`) & `validateV31Contract()` + `aggregateVerdicts()` (`FAIL > BLOCKED > REVIEW > PASS`, exit `0/2/3/4/1`, `STALE` là freshness metadata) khóa chặt đầu ra của mọi module (`0` lỗi trên 5/5 schema Media/QA/Series & 3/3 schema Runtime).
   - `release-gate.mjs` + `quality/cli.mjs` chặn tuyệt đối `REJECTED` veto, `STALE`/`ERROR`/disallowed `N/A`, `shots: []`, và chứng thực phê duyệt người thật chỉ chấp nhận ngoài băng (`FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof` dùng `crypto.timingSafeEqual` hoặc phiên máy chủ đã xác thực, cấm tin `caller_identity` trong JSON `--input`).
   - `media-validator.mjs` kiểm PNG CRC32 + `zlib.inflateSync` scanline + full-stream FFmpeg decode (`-xerror`) + kiểm audio lời thoại; `preprod-gate.cjs` mặc định `strictV3 = true`; `edl-compiler.mjs` + `nle-export.mjs` tính toán khung hình/mẫu nguyên theo FPS hữu tỷ (`24/1`, `24000/1001` `<ntsc>TRUE</ntsc>`) với `<transitionitem>` thực và `0`-frame drift; `technical.py` dùng chung chuẩn cho so sánh V1/V2 (bỏ hardcode `v1InternalJumpCuts=4`); `series/index.mjs` tách `declared/observed/approved`, khóa bất biến tập `RELEASED`, nhập EP01 legacy là `IMPORTED_UNVERIFIED`; `scripts/verify.mjs --profile film` & `doctor.mjs` không đòi `adb`/`ao`.

### When to use
Mọi phiên chạy, phát triển, kiểm định, migration và pilot đa tập (`EP01/EP02/EP03`) của dây chuyền làm phim AI `1STUDIO-FILM`.

### When not to use
Không tuyên bố `PILOT_ACCEPTED`, `LIVE_VERIFIED`, `NLE_VERIFIED` hoặc `macOS SUPPORTED` chỉ từ bộ kiểm thử offline; phải qua live Canary/Pilot 3 tập (U19), mở kiểm XML trên Premiere/Resolve thật và kiểm định người thật trên master.

### Evidence / Verification
- **Agent 13 độc lập ký Round 3: `VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `0 MINOR`) tại `PHAN-BIEN/PHAN_BIEN_V31_OFFLINE_VERIFIED.md` và `AGENT-BAO-CAO/Agent_13-REVIEWER_V31_bao-cao.md`.
- **`121 / 121 PASS`** (`0 FAIL`, `0 SKIP`): `71 / 71 PASS` bộ `tests/film-core/{runtime,quality,postprod_series_cost_ops}.test.mjs` (đủ 58 mã nghiệm thu + 13 khóa Red-Team) và `50 / 50 PASS` bộ `TOOLS/FilmOS/tests/{sop_v3_t01_t25,security_hardening}.test.mjs` (`sop_v3_t01_t25.test.mjs` bất biến SHA-256 `2f6bb3cc...12c3a1`); `6/6` cổng quản trị/bảo mật PASS (`verify.mjs --profile film` 12/12, `build-mcpb.cjs --check`, `repo-security-scan.mjs` 0 CRITICAL, `validate-kb.mjs`, `sync-skills.mjs --check`, `validate-project-memory.mjs`).

### Links
- Related ERR-ID: `ERR-20261206-032`
- Files: `TOOLS/film-core/cli.mjs`, `TOOLS/film-core/migrations/001_runtime.sql`, `TOOLS/film-core/contracts/index.mjs`, `Docs/Film/ADR-002-v31-film-core-and-sqlite.md`, `Docs/Film/V31_BACKLOG_AND_MIGRATION_RUNBOOK.md`, `Docs/Film/FILM_PROFILE_OPERATIONS.md`, `PHAN-BIEN/PHAN_BIEN_V31_OFFLINE_VERIFIED.md`, `tests/film-core/runtime.test.mjs`, `tests/film-core/quality.test.mjs`, `tests/film-core/postprod_series_cost_ops.test.mjs`


---

## ACQ-20261206-035 — Chuẩn Khép Kín Ranh Giới Tích Hợp `1STUDIO-FILM V3.1.1` (`F01–F14` Hardening, Clean-Checkout Portability & GitHub Actions Offline CI)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `TOOLS/film-core/`, `TOOLS/ExtentionVideo/{bridge,extension}`, `TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs`, `.github/workflows/film-core-ci.yml`, `scripts/audit-local-media.mjs`, `tests/film-core/`
- Created at: 2026-12-06
- Updated at: 2026-12-06
- Owner/Agent: `ceo-1company`
- Tags: `film-core`, `v3.1.1`, `f01-f14`, `clean-checkout`, `github-actions-ci`, `sqlite-cas`, `xfade`, `nle-relink`, `budget-admission`, `anti-spoof`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Ràng Buộc Đầu-Cuối Cổng Phát Hành & Kiểm Định (`F01–F03` + `CRIT-01/02`, `MAJ-03`):**
   - CLI `release-check` chỉ tin bộ luật nạp từ `--policy` đã chốt (cấm override từ `--input` JSON -> `POLICY_OVERRIDE_FORBIDDEN`).
   - Mọi QA check cấp master (`technical.*`, `continuity.*`) bắt buộc khớp `masterSha` bất kể payload có gài `shot_id`/`take_id`; mọi selected take bắt buộc có bản ghi `takeApproval` thật khớp `(take_id, shot_id, subject_hash)` không trùng `approval_event_id`; master approval bắt buộc khóa đủ `(policy_hash, policy_version, episode_id)`; và duyệt nghe thoại (`semantic.mjs`) bắt buộc đi qua cùng xác thực `trustedAuthContext` + hash/revision âm thanh thật.
2. **Khép Vòng Trạng Thái Runtime, Bridge, Extension & Ngân Sách (`F04–F09` + `MAJ-01/02`):**
   - `preupload_assets` chỉ chuyển `asset_uploads` sang `READY` & nâng job `WAIT_ASSETS -> READY` (`refreshJobsWaitingForAssets`) khi có bằng chứng xác minh thật từ extension (`provider_asset_id`/`evidence_locator`/`tabUrl`/`evidence_ref`, cấm server tự bịa locator); mọi durable job & lệnh `submit_job` tạm dừng fail-closed (`BRIDGE_UNREACHABLE`, `0` click) nếu bridge mất kết nối.
   - Tạo batch + toàn bộ jobs + đăng ký assets chạy trong **1 transaction SQLite `BEGIN IMMEDIATE`** sau khi hash bytes từng ref theo đúng thứ tự (`409 IDEMPOTENCY_CONFLICT` khi đổi 1 byte hoặc đảo thứ tự); `ACTIVE_CONCURRENCY_STATES` tính đủ `LEASED`, `SUBMITTING`, `SUBMITTED`, `GENERATING`, `UNKNOWN`.
   - `CostLedgerService` (`cost-ledger-core.cjs` + ESM re-export `cost-ledger.mjs`) giữ nguyên exposure tiền khi `ACTUAL` chỉ có credits (`actual_amount: null`), đồng thời gắn nguyên tử vào `requestSubmitGrant` (chặn `409 BUDGET_CURRENCY_POLICY_MISMATCH`, cấm tái sử dụng reservation `job_id: null` hoặc đã đóng `ACTUAL`).
3. **Đồng Nhất Hậu Kỳ FFmpeg/NLE, SQLite CAS & Clean-Checkout CI (`F10–F14` + `MAJ-04` + Đợt C):**
   - `render.mjs` thực thi FFmpeg `xfade`/`acrossfade` thật theo `edl.transitions` (fail-closed `UNSUPPORTED_EDL_TRANSITION`), minh bạch `bus_provenance`, tách rõ `nleSourceMode: 'conformed' | 'original'` khớp 100% `in/out/total_frames/SHA-256`, và tổng hợp non-PASS khi NLE export lỗi.
   - `SeriesManager` dùng SQLite `BEGIN IMMEDIATE` CAS (`assert_sql` + `run_assert_changes`) chống ghi đè giữa 2 instance/2 tiến trình OS; `media-validator.mjs` decode pixel WebP/JPEG bằng FFmpeg và fail-closed `BLOCKED / TOOL_MISSING` khi thiếu FFmpeg.
   - Tách riêng `scripts/audit-local-media.mjs`, sửa `repo-security-scan.mjs` (`git check-ignore --no-index`), chuẩn hóa BT.709 `setparams`/`x264-params` trong test fixtures, và vận hành `.github/workflows/film-core-ci.yml` (`ubuntu-latest`, `Node 20/24`, `Python 3.12`, `FFmpeg`, `FLOW_ENFORCE_MONEY_GATE=1`).

### When to use
Mọi lần phát triển, kiểm thử CI, migration đa tập và chuẩn bị pilot live của `1STUDIO-FILM`.

### When not to use
Không thay thế cho pilot live 3 tập (`U19`), kiểm mở XML trong Premiere/Resolve thật (`XML_GENERATED_UNVERIFIED`), hoặc kiểm thử trên macOS thật (`NOT_TESTED`).

### Evidence / Verification
- **Agent 13 độc lập ký Round 2: `VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `0` technical `MINOR`) tại `PHAN-BIEN/PHAN_BIEN_V311_HARDENING.md` và `AGENT-BAO-CAO/Agent_13-V311_REVIEWER_bao-cao.md`.
- **`141 / 141 PASS` (`0 FAIL`, `0 SKIP`, `FLOW_ENFORCE_MONEY_GATE=1`)** trên CẢ workspace (`8/8` cổng CI PASS) LẪN mô phỏng **100% Clean Git Checkout** (`497` tệp, `0` `.mp4`, `0` `corpus.jsonl`, `0` `RESOURES/`, `0` `.sqlite*`, `9/9` cổng CI PASS).

### Links
- Related ERR-ID: `ERR-20261206-033`
- Files: `.github/workflows/film-core-ci.yml`, `scripts/audit-local-media.mjs`, `TOOLS/film-core/finance/cost-ledger-core.cjs`, `TOOLS/film-core/quality/release-gate.mjs`, `TOOLS/film-core/postprod/render.mjs`, `TOOLS/film-core/series/index.mjs`, `PHAN-BIEN/PHAN_BIEN_V311_HARDENING.md`, `AGENT-BAO-CAO/Agent_13-V311_REVIEWER_bao-cao.md`


---

## ACQ-20261206-036 — Nền Tảng `1STUDIO-FILM V3.2 / V3.3` (`D01–D10` Fail-Closed Hardening, `$0` Vision/Audio/3-Bus/ContactSheet/Calibration, Novel-to-Film Pipeline & Light-First Web Studio Control Room)

- Status: STANDARD
- Category: ARCHITECTURE
- Component/Module: `TOOLS/film-core/{contracts,quality,postprod,runtime,finance,series,adaptation,cli.mjs}`, `TOOLS/preprod-gate.cjs`, `TOOLS/ExtentionVideo/{bridge,extension,studio}`, `.github/workflows/film-core-ci.yml`, `tests/`
- Created at: 2026-12-06
- Updated at: 2026-12-06
- Owner/Agent: `ceo-1company`
- Tags: `film-core`, `v3.2`, `v3.3`, `d01-d10`, `vision-qa`, `audio-fft-bgm`, `3-bus-mixer`, `dynamic-divisor-tiling`, `calibration-v2`, `novel-to-film`, `web-studio-light-first`, `hmac-csrf`
- Supersedes: None
- Superseded by: None

### Distilled knowledge
1. **Khóa Fail-Closed Toàn Diện `D01–D10` (Release Gate, Runtime, Finance, Media & Series):**
   - **Authoritative N/A & Schema/Provenance (`D01`/`D02`):** `aggregateVerdicts` mặc định fail-closed (không tin `policy_allows_na: true` từ input); `deriveAuthoritativeAllowedNaChecks` chỉ mở N/A cho `semantic.dialogue_and_voice` khi policy cho phép (`5` cờ đồng bộ) và 0 shot khai thoại (`dialogue`, `dialogue_required`, `expected_dialogue`, `expected_speakers`, `dialogue_lines`); mọi `QAResult` bắt buộc qua `validateV31Contract('qa-result', ...)`, phủ semantic từng selected take, đủ `run_id`/`detector_version`, kiểm `edl_hash` drift, chặn xung đột `selected_take_id`/`take_id`, xác minh bytes thật của mọi take trên đĩa, và ép enum/principal/strict scope binding cho mọi take approval.
   - **Runtime, Content-Addressed Uploads & Settlement Finality (`D03–D06`):** Cấm `submit_job` thiếu `jobId` (`DURABLE_JOB_REQUIRED`) và tự cách ly legacy incomplete `QUEUED` batch (`BLOCKED`); `REVIEW_REQUIRED` giữ slot concurrency cho tới terminal (`OUTPUT_READY` hoặc `CANCEL_CONFIRMED_NOT_SUBMITTED`); stage ảnh upload content-addressed `<stem>__sha256_<12hex><ext>` + cấm plain-filename gallery cache hit trong `background.js` & `asset-service.cjs` (`400 BYTE_VERIFICATION_REQUIRED`); `CostLedgerService` ép allowlist `reconciliation_status` & `settlement_finality` fail-closed (`PENDING`/`PARTIAL`/`INCREMENTAL` luôn giữ mở reservation & `verified_attempts_count = 0`).
   - **Pixel Decode, FFmpeg 7/8 `xfade`, 3-Bus Mix & Atomic Series (`D07–D10`):** Cả `preprod-gate.cjs` và `media-validator.mjs` bắt buộc `DQT (0xFFDB)` chuẩn ITU-T T.81 B.2.4.1 + pixel decode FFmpeg (chặn giả WebP/JPEG/PNG); `render.mjs` đặt `fps=${fpsStr},settb=AVTB` SAU `setpts=PTS-STARTPTS` và sau mỗi `xfade`/`concat` để chạy xanh trên cả FFmpeg 7.1.5 Debian và FFmpeg 8.x; `audio-mixer.mjs` trộn thật 3 bus (`Dialogue`/`Ambience`/`Music`, sidechain ducking, `-14 LUFS`, exact-sample pre-AAC `FINAL_REFERENCE_MIX.wav` + XML `<enabled>FALSE</enabled>`); `SeriesManager` gom `recordObservedCandidate` vào 1 transaction `BEGIN IMMEDIATE` CAS và `INSERT` revision bất biến trong `updateEpisode`.
2. **Gói Tính Năng V3.2 `$0` Offline + Novel-to-Film Pipeline (21 Lệnh Unified CLI):**
   - `vision-qa` (`frame-extractor.py` + `vision-observer.mjs` với `local_deterministic` `$0` + pluggable `vlm_http` khóa chặt `frame_sha256` 64-hex), `audio-qa` (`audio-analyzer.py` real PCM + NumPy/pure-Python radix-2 FFT bắt `FC_UNWANTED_BGM`, optional local Whisper/subtitle-all tắt mặc định offline CI), `contact-sheet` (`contact-sheet.py` Dynamic Divisor Tiling `cols * rows === N`, `0` ô trống cho mọi `N`), `calibrate` (`calibration.mjs` corpus v2 gắn `(episode_id, shot_id, take_id, output_sha256)`, chia 30/20 chống rò rỉ, `calibration_ready = false` khi `N < 50`).
   - Novel-to-Film (`adaptation-v1.schema.json` + `adaptation/index.mjs`): `source-import` (chặn rights `UNKNOWN`/`REVOKED`), `story-analyze` (`StoryGraph` + tách `KnowledgeFact` nhân vật vs khán giả), `adaptation-plan` (`CLOSE` chặn unapproved `CUT` mandatory beat, `BALANCED`, `FREE`), `screenplay-compile` (Fountain + `ScenePlans` + `ShotPlans`), `source-rebase` (đánh `STALE` có chọn lọc theo SHA-256 span).
3. **Web Studio Control Room V3.3 Light-First Bảo Mật Chuẩn Production (`TOOLS/ExtentionVideo/studio/`):**
   - Hợp nhất trực tiếp vào `FilmCoreDb` SQLite WAL (25 bảng, 0 npm deps), 5 view Light-First Editorial (`sloplint: 0 FAIL, 0 REFLEX, 0 WARN`), không `defaultLoopbackSession`, bảo vệ `STUDIO_AUTH_TOKEN` trên cả `GET /` & `/api/v31/auth/session` (`401` + `token_authenticated`), yêu cầu `Cookie` + `X-Studio-CSRF` hoặc out-of-band HMAC `auth_session_proof`, chặn mọi `actor_type !== 'human'` (`403`), cấm override `policy` & `verifyArtifacts: false` (`403`), không backfill `NULL` DB approvals, media sandbox chống traversal & symlink/junction (`403`), và CORS ghim Chrome Extension ID (`STUDIO_ALLOWED_EXTENSION_IDS`).

### When to use
Mọi phiên vận hành, hậu kỳ, review đạo diễn, chuyển thể truyện sang phim và kiểm thử CI của `1STUDIO-FILM` từ V3.2/V3.3 trở đi.

### When not to use
Không tuyên bố `PILOT_ACCEPTED`, `LIVE_VERIFIED`, `NLE_VERIFIED` hoặc `macOS SUPPORTED` chỉ từ kiểm định offline; giữ tách biệt ranh giới với pilot live 3 tập (`U19`), mở kiểm XML thật trong Premiere/Resolve và kiểm thử macOS thật.

### Evidence / Verification
- **Agent 13 độc lập ký Round 3: `VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `1` advisory `MINOR` `RT-MIN-02`) tại `PHAN-BIEN/PHAN_BIEN_V32_V33_HARDENING.md` và `AGENT-BAO-CAO/Agent_13-V32_V33_REVIEWER_bao-cao.md`.
- **`174 / 174 PASS` (`30 suites`, `0 FAIL`, `0 SKIP`, `FLOW_ENFORCE_MONEY_GATE=1`)** trên CẢ Workspace lẫn **100% Clean Git Checkout Simulation** (514 tệp, 0 `.mp4`/`.sqlite*`/`corpus.jsonl`/`RESOURES/`/`Tailieunangcap/`), **Playwright Headless Chromium** Desktop `1440x900` & Mobile `390x844` (5/5 tabs, real `X-Studio-CSRF` Human Pin signing & Release Gate click, 0 errors, 0 overflow), **`sloplint: 0 FAIL, 0 REFLEX, 0 WARN`**, `8/8` cổng repo `EXIT 0`, chi phí **`$0`**.

### Links
- Related ERR-ID: `ERR-20261206-034`
- Files: `TOOLS/film-core/cli.mjs`, `TOOLS/film-core/contracts/adaptation-v1.schema.json`, `TOOLS/film-core/adaptation/index.mjs`, `TOOLS/film-core/quality/vision/vision-observer.mjs`, `TOOLS/film-core/quality/audio/audio-analyzer.py`, `TOOLS/film-core/quality/evidence/contact-sheet.py`, `TOOLS/film-core/quality/calibration.mjs`, `TOOLS/film-core/postprod/audio-mixer.mjs`, `TOOLS/ExtentionVideo/studio/server/index.js`, `PHAN-BIEN/PHAN_BIEN_V32_V33_HARDENING.md`, `AGENT-BAO-CAO/Agent_13-V32_V33_REVIEWER_bao-cao.md`
