# PROJECT_ERROR.md

> Canonical durable error memory của toàn dự án theo **Development Workspace Standard V2.1.2 (Mục 57.3 & 57.11)**.
> Mọi Agent BẮT BUỘC tra cứu file này trước khi lập kế hoạch hoặc sửa code để không lặp lại lỗi cũ.

## Index

| ID | Status | Severity | Component | Error signature | Updated | Owner |
|---|---|---|---|---|---|---|
| ERR-20261124-001 | RESOLVED | S1 HIGH | orchestrator/automations | `Another orchestrator is already active for this project` | 2026-11-24 | agent-0-orchestrator |
| ERR-20261124-002 | RESOLVED | S1 HIGH | testing/adb-watchdog | False PASS report when ADB device or tool is offline | 2026-11-24 | agent-13-auditor |
| ERR-20261124-003 | RESOLVED | S0 CRITICAL | mobile/ads-admob | Live AdMob/AdSense keys used in dev/test build on real device | 2026-11-24 | agent-9-security |
| ERR-20261124-004 | RESOLVED | S2 MEDIUM | workspace/worktree-scripts | Hardcoded `E:\1COMPANY\VAN-HANH` breaks Git Worktrees & nested paths | 2026-11-24 | agent-10-devops |
| ERR-20261125-005 | RESOLVED | S1 HIGH | backend/port-scanner | Windows dual-bind (`0.0.0.0` + `127.0.0.1`) port collision & stale elevated daemon routing | 2026-11-25 | agent-2-backend |
| ERR-20261125-006 | RESOLVED | S0 CRITICAL | mobile/android-runtime | Gson null-safety crash on Kotlin non-null defaults (`coverAsset`), missing `material-icons-extended`, PowerShell `>` UTF-16 PNG corruption | 2026-11-25 | agent-3-mobile |
| ERR-20261125-007 | RESOLVED | S1 HIGH | cms/ui-analytics-media | CMS `.nav-item { justify-content: space-between }` pushes labels right, icon clutter, shallow dashboard, missing HLS `.m3u8` & R2 delivery | 2026-11-25 | agent-13-auditor |
| ERR-20261126-008 | RESOLVED | S1 HIGH | web/ui-microcraft | Visual micro-craft regressions vs $10M+/mo apps (`6px` chunky bars, 10-button reader header, loud `0`-note pills, `390px` header right-edge clipping) | 2026-11-26 | agent-11-designer |
| ERR-20261126-009 | RESOLVED | S0 CRITICAL | web-cms/seo-auditor | Story detail modal instead of SEO `/novel/<slug>`, inline `<span class="tag-chip">` overflow, fake toggles, cramped `520px` CMS chapter drawer, static-only audit blindspot | 2026-11-26 | agent-13-auditor |
| ERR-20261126-010 | RESOLVED | S0 CRITICAL | web-android/responsive-payment | Mobile `390px` Reader title squashed (`V.. / C...`), `.para-block` 2-col gutter shifting prose left, `.rank-row` 4-col squeezed strip, Android M3 thick slider/stop-dot, `"Of\nf"` chip wrap, `"NextA..."` topbar truncation, missing in-reader Payment Wall on coin lock | 2026-11-26 | agent-13-auditor |
| ERR-20261127-011 | RESOLVED | S0 CRITICAL | android-web-growth/ui-anr-monetization | Translucent Compose `Surface` (`alpha < 1f`) + `shadowElevation > 0.dp` muddy grey box, raw `.clickable` square grey tap overlay, fixed-height icon+long-copy button collision (`"✏ Write Review (+5 Coins)"`), Main-Thread `BitmapFactory.decodeStream`/`loadSeedBundle` ANR risk & incomplete V2.9.0 free-user monetization/push/Stripe/legal/smart-rating loop | 2026-11-27 | agent-13-auditor |
| ERR-20261127-012 | RESOLVED | S1 HIGH | prototype-web-android/layout-i18n-hero | Prototype Studio `1440px` `.topbar` overflow, mixed VI/EN UI, cluttered Flash/Intro 2 (`Live UI Preview`, extra `Back`), Spotlight Hero CTA wrap + floating above cover bottom (`align-items: flex-start`), JUnit copy drift (`NextAiNovelCoreTest:912`) & destructive layout reset risk | 2026-11-27 | agent-13-auditor |
| ERR-20261127-013 | RESOLVED | S1 HIGH | cms-lint-adb/runtime-tooling | CMS `storyType` object interpolated as `[OBJECT OBJECT]`, `.row-actions` Delete button clipped on new `Language` column, Hallmark `sloplint.mjs` em-dash/6px-gap & combined multi-app false Rule 56, PowerShell 5.1 `adb exec-out >` UTF-16LE PNG corruption | 2026-11-27 | agent-13-auditor |
| ERR-20261128-014 | RESOLVED | S1 HIGH | android-compose/splash-rank-adb | Android Splash Coverflow `awaitAll()` cold-start placeholder stall (`28%`), Rank `#1` badge overlapping `"Free"` badge, Hallmark CSS `#000000`/negative margin & wireless ADB dynamic `transport_id` drift | 2026-11-28 | agent-13-auditor |
| ERR-20261128-015 | RESOLVED | S1 HIGH | store-assets/google-play-policy | Raw store screenshots exposing `AdMob Test Banner`, third-party romance covers, Samsung Edge Handle/system bars, Playwright RGBA alpha on 24-bit Play Console slots & Cover title wrap/orphan copy | 2026-11-28 | agent-13-auditor |
| ERR-20261202-017 | RESOLVED | S1 HIGH | android/hd-covers-copy | Blurry Android book covers (`inSampleSize = 4` + `RGB_565` + double-compressed `360×540`) & leftover explanatory/technical UI copy (`HLS · R2`, `Sandbox`, `AES-256-GCM`) | 2026-12-02 | ceo-1company |
| ERR-20261202-018 | RESOLVED | S1 HIGH | android-content/v33-commercial | 9 V3.3 commercial UX & content issues (dense paragraph ads/comments, Dark Theme button contrast loss, Reader snackbar overflow, narrow Rate dialog, opaque cover badges, redundant toasts, no audio auto-advance, YouTube channel intro/outro text+audio) | 2026-12-02 | ceo-1company |
| ERR-20261203-019 | RESOLVED | S1 HIGH | content-web-android/editorial-polish | Duplicate `"Chapter 1: Chương 1:"` mixed-locale heading, raw first-sentence chapter titles, 28-word hard-cut mid-sentence periods (`nhà. Mày.`, `sốc không. Thể`, `3,077` `,.`), ASR name/spelling drift (`Khí. Mạnh Hùng`, `Mạnh Hưng`, `bỏ tót`, `kim khắc`), mid-sentence `Dâu Dâu Audio` watermarks in `catalog_1000.json`, oversized Reader `h2` (`30px`) & stale `nextai_store.json` chapter cache shadowing updated shards | 2026-12-03 | ceo-1company |
| ERR-20261203-020 | RESOLVED | S1 HIGH | android-compose/v36-mobile-ux-vi-sync | Shared single Hero Banner across all menus, Discover right-edge overflow & secondary-tag genre leakage (`Ngôn Tình` showing Discover top 6), Material 3 default `ModalBottomSheet` top drag handle dash on 8 popups, raw ASCII `>` chevrons, missing Profile App Language picker + leftover English strings across Tags/Settings/Notifications/Reader/Aa/PaymentWall, unaccented Vietnamese search `0` hits, Story Detail double `navigationBarsPadding()` gap with MiniPlayer & unlocked landscape rotation | 2026-12-03 | ceo-1company |
| ERR-20261203-021 | RESOLVED | S1 HIGH | android-compose/v37-dreame-qa-polish | M3 non-clickable `Surface` swallowing outer `.cleanClickable` tap on Lucky Draw banner, missing `navigationBarsPadding()` on non-Home `SnackbarHost` & `RewardsScreen`, `"1 lu"` badge truncation, `+50%` badge touching `Nạp Xu` text, cross-language English recommendations inside VI `StoryDetailScreen` (`similarStories`) & Android 16 stale `uiautomator dump` XML reads | 2026-12-03 | ceo-1company |
| ERR-20261203-022 | RESOLVED | S0 CRITICAL | android-backend/chapter-unlock-stub-poison | System-wide locked chapter `"Connect online to load full cloud chapters."` stub cache poisoning across all `1,029` stories after paying coins/ad/fast-pass, 5 non-server local-only unlock paths, chapter ID format mismatch (`${id}_ch_${n}` vs `ch_${id}_${n}`), zero persistent disk cache after app restart, English Reader Paywall & faint `0.085f` menu gradients | 2026-12-03 | ceo-1company |
| ERR-20261203-023 | RESOLVED | S0 CRITICAL | fullstack/v372-code-review-swipe-security | Discover horizontal menu swipe white T-shaped gap (`scaleX/Y` page shrink + per-page gradient) & launch auto-jumping menus (dual `LaunchedEffect` pager ping-pong + 4.5s slide accent flash), `ReaderScreen` Ch. 2+ center-tap HUD freeze (`remember(chapterNumber)` stale closure), Android Lint `NewApi` Base64 API 24–25 crash + Audio `MediaPlayer.release()` Main-Thread ANR, Backend VIP/mission/account-takeover/test-DB-mutation flaws & Web/CMS XSS, `[OBJECT OBJECT]` Story Types, `641–960px` Tablet nav blackout, `390px` late CSS clobber & CMS `chapter_audio_1.wav` 404 | 2026-12-03 | ceo-1company |
| ERR-20261204-024 | RESOLVED | S0 CRITICAL | android-backend-web/bg-audio-silent-preload | Background audio goes silent while progress bar keeps ticking (missing `FOREGROUND_SERVICE_MEDIA_PLAYBACK` + `MediaSession` + `WAKE_LOCK`, `1150ms` prepare killer watchdog forcing silent `OFFLINE_TTS` fake ticker, zero local audio preloading before playback, 2-hop `.m3u8` overhead & Backend `/api/v1/audio/stream/:id` HTTP 404 on APK `${storyId}_ch_${n}` IDs) | 2026-12-04 | ceo-1company |
| ERR-20261204-025 | RESOLVED | S0 CRITICAL | android/android11-oom-192mb | `java.lang.OutOfMemoryError` hitting 192 MB default ART heap limit on 4GB RAM Android 11 (Samsung Galaxy A50s) when combining `50.3 MB` preloaded catalog (`1,036` stories / `7,494` free chapters), `ARGB_8888` cover bitmap cache (`2.16 MB`/cover) & `MediaPlayer`/Compose runtime | 2026-12-04 | ceo-1company |
| ERR-20261204-026 | RESOLVED | S1 HIGH | design-covers/reuse-overlap-devanagari | Reusing old catalog cover plates (`plate_55_cerulean_yacht.jpg` modern yacht on 1627 novel *La Nueva Atlántida*), top-left baked language badge colliding under Android `END` badge, and Pillow Devanagari matra inversion on Hindi covers | 2026-12-04 | ceo-1company |
| ERR-20261204-027 | RESOLVED | S1 HIGH | content-pipeline/multilang-yt-ingest-audio | Multi-language YouTube ingestion traps: Nepali channel `@bulbuleachyut` mislabeled `hi`, Hindi videos serving `[en-US] dubbed-auto` audio track, mid-chapter spoken promos (`Booktime`, `50k`, `Giang Tuệ Mẫn`, `Top Ngôn Tình`, `Hit that subscribe button`), `silero-vad` 3.39 GiB STFT OOM on multi-hour WAV & single-IP YouTube `403`/`429` burst rate-limit | 2026-12-04 | ceo-1company |
| ERR-20261205-028 | RESOLVED | S0 CRITICAL | ai-film/veo-flow-preprod-postprod | Jumping straight to Text-to-Video on Google Flow without Pre-Production 6-Pack Asset Lock, skipping/dropping failed shots (`SHOT_003/004/009`) during post-production without gen-log & shot-ID check, allowing BGM in video gen prompts instead of dialogue-only, jarring 8s/15s transitions & FFmpeg 8 `-vsync` removal | 2026-12-05 | ceo-1company |
| ERR-20261205-029 | RESOLVED | S1 HIGH | ai-film/forensic-24fps-continuity | 24fps Forensic Audit (`4,412` frames) of EP01: "Paper Pre-Prod" T2V without attaching Ingredients/Start-Frame causing cabin flips & accessory drift, crowd count instability (`5 -> 0/1/4/6/7`), unprompted internal jump-cuts in 8s clips (`MAD 6.2x`), hero prop amnesia/duplication/hand-flip, `0.25s xfade` in-scene ghosting (`-19.3%` sharpness), inter-shot exposure/warmth whiplash (`ΔLuma -31.85`, `ΔWarmth +22.61`), 180-degree axis flip & wardrobe noun collision (`"bandana"`) | 2026-12-05 | ceo-1company |
| ERR-20261205-030 | RESOLVED | S1 HIGH | ai-film/turbo-speed-qsv-ipv6 | 3-min V2 production took 89 min due to sequential single-profile `105s` delay + per-shot asset upload (`72m`) & 3× redundant CPU `libx264 medium` post-prod re-encodes (`16m 16s`); plus Windows IPv6 blackhole causing 25s+ timeouts on `yt-dlp` YouTube channel scraping without `--force-ipv4` | 2026-12-05 | ceo-1company |
| ERR-20261205-031 | RESOLVED | S0 CRITICAL | filmos/sop-v3-cross-engine-redteam | Cross-engine contract drift between multi-agent modules caused `GATE_F_TAKE_APPROVED` fail-open bypass (`verdict` vs `decision`, `hardFail` ignored), `AssetRegistry` lookup mismatch, `MoneyGate` `approver_id` rejection, `GATE_I_RELEASE` secret-scan skip when `publicMetadata` supplied, `filmos-ctl` CLI mismatch & `/download-url` missing SSRF allowlist (`RT01–RT07`) | 2026-12-05 | agent-13-auditor |
| ERR-20261206-032 | RESOLVED | S0 CRITICAL | film-core/v31-audit-and-redteam | Legacy V2 forensic false `10/10 PASS` on `SHOT_005` (6 Pips vs 5, `F01`), `F02–F15` fail-open bridge/extension/XML/hardcode flaws, plus Wave 2/Round 2 multi-agent Red-Team findings (`release-gate` `REJECTED`/STALE/anti-spoof CLI bypass, 5/5 cross-agent schema drift, `flow-bridge.js` `local_path` vs `filePath` silent `required_assets` drop, `default_project` deadlock, 31 side-band SQLite columns & PNG IDAT CRC/zlib bypass) | 2026-12-06 | agent-13-auditor |
| ERR-20261206-033 | RESOLVED | S0 CRITICAL | film-core/v311-integration-f01-f14-ci | External V3.1 audit at `7b54ab8` uncovered 14 cross-module integration gaps (`F01–F14`: CLI JSON policy override, unbound QA/take approval/missing master, self-asserted voice listening, `preupload` stuck in `WAIT_ASSETS`, offline bridge submit bypass, non-atomic batch+jobs, path-only batch idempotency, `SUBMITTED`/`UNKNOWN` concurrency omission, credits-only `ACTUAL` dropping money exposure & unlinked submit budget cap, FFmpeg concat skipping EDL transitions, conformed XML trim/hash drift, NLE failure returning PASS, in-RAM `SeriesManager` CAS overwrite, header-only WebP `VP8X` PASS) + 7 clean-checkout Linux portability failures + 6 Round 1 Red-Team bypasses (`CRIT-01..02`, `MAJ-01..04`) | 2026-12-06 | agent-13-auditor |
| ERR-20261206-034 | RESOLVED | S0 CRITICAL | film-core/v32-v33-d01-d10-redteam | External V3.1.1 audit at `3461194` uncovered 10 gaps (`D01–D10`: self-asserted N/A & FAIL-as-NA masking, per-take semantic QA/schema/provenance/EDL-drift/selected_take_id/take-bytes/actor-principal binding, missing `jobId` & legacy `QUEUED` batch, non-final `ACTUAL` closing reservation, `REVIEW_REQUIRED` slot leak, filename-only upload reuse, `preprod-gate.cjs` fake WebP/JPEG & `JPEG_MISSING_DQT`, FFmpeg 7.1.5 `xfade` `1/0` CFR error, unmixed 3-bus audio stems & enabled XML ref audio, non-atomic `recordObservedCandidate` & mutable episode revisions) + 8 Round 1–2 Red-Team findings (`RT-CRIT-01..04` Studio token bypass / `agent->human` & `defaultLoopbackSession` / `silent_intentional` dialogue override / `settlement_finality` fail-open; `RT-MAJ-01..03` & `RT-R2-MAJ-01`) | 2026-12-06 | agent-13-auditor |

---

## ERR-20261124-001 — Automation Cron bị kẹt vô hạn khi cấu hình `--kind orchestrator`

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `scripts/bootstrap_orchestrator.ps1` / `ao automation`
- Environment: Windows 11, `ao v0.15.3`, project `nextai-van-hanh`
- Version/Commit: `9d2a082` $\rightarrow$ fixed in V2.1.2 standardization
- First seen: 2026-11-23T00:30:00Z
- Last seen: 2026-11-24T09:36:39Z
- Resolved at: 2026-11-24T17:00:00+07:00
- Owner/Agent: `agent-0-orchestrator`
- Recurrence count: 12774
- Tags: `orchestrator`, `cron`, `automation`, `ao-cli`

### Summary
Hai lịch Cron định kỳ (`Ca sang`, `Ca toi`) thất bại liên tục mỗi 15 giây tổng cộng 12.774 lần vì cùng cấu hình `--kind orchestrator` trong khi phiên orchestrator tương tác `nextai-van-hanh-1` đang mở.

### Symptoms / Error signature
`level=ERROR msg="automations: poll failed" err="automation run ...: Another orchestrator is already active for this project"`

### Impact
Toàn bộ lịch kiểm tra tự động hằng ngày bị treo ở trạng thái `pending` và spam `daemon.log`.

### Minimal reproduction
1. Mở 1 phiên orchestrator trong project `nextai-van-hanh`.
2. Tạo automation bằng `ao automation create --kind orchestrator --cron ...`.
3. Chờ đến giờ trigger $\rightarrow$ daemon từ chối tạo orchestrator thứ 2.

### Expected behavior
Lịch tự động chạy độc lập theo đúng cron schedule trong worktree riêng mà không xung đột với phiên Orchestrator chính đang mở.

### Actual behavior
Automation run kẹt vô hạn với lỗi `Another orchestrator is already active for this project`.

### Root cause
CONFIRMED (FACT): `agent-orchestrator` chỉ cho phép tối đa **1 active session có role `orchestrator`** trên mỗi project. Việc tạo cron với `--kind orchestrator` luôn đụng phiên chính hoặc chính phiên cron chạy trước đó đang ở trạng thái `idle`.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Giữ nguyên `--kind orchestrator` và chỉ restart daemon | FAIL | Phiên `nextai-van-hanh-1` vẫn tồn tại ở trạng thái `idle` nên lịch tiếp tục bị chặn. |

### Resolution / Mitigation
1. Xóa 2 automation cũ dùng `--kind orchestrator`.
2. Sửa `scripts/bootstrap_orchestrator.ps1` để tạo mọi lịch định kỳ với `--kind worker` và chống trùng theo `displayName`.

### Verification
- Test/command: `ao automation list --project nextai-factory --json` và kiểm tra `daemon.log` sau khi chạy `bootstrap_orchestrator.ps1` 2 lần liên tiếp.
- Result: Tất cả automation mang `"kind": "worker"`, không còn lỗi `Another orchestrator is already active` trong `daemon.log`, chạy lại lần 2 không tạo trùng.
- Environment: Windows 11, `ao v0.15.3`.
- Regression/negative test: `node scripts/verify.mjs` kiểm tra `bootstrap_orchestrator.ps1` không chứa `--kind orchestrator`.

### Prevention / Guardrail
* `scripts/verify.mjs` tự động fail nếu `scripts/bootstrap_orchestrator.ps1` có chứa `--kind orchestrator`.
* Quy định bắt buộc trong `AGENTS.md` mục 6 và `ACQ-20261124-001`.

### Links
- Task/Bug: Workspace Standardization V2.1.2
- Files/Tests: `scripts/bootstrap_orchestrator.ps1`, `scripts/verify.mjs`
- PR/Commit: Current standardization commit on `main`
- Related ERR-ID: N/A
- Related ACQ-ID: `ACQ-20261124-001`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-0-orchestrator | Created entry from live `daemon.log` audit and verified `--kind worker` fix. |

---

## ERR-20261124-002 — Báo cáo PASS giả khi công cụ hoặc thiết bị ADB Samsung A50 offline

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `scripts/nextai-tools.mjs` / `PHAN-BIEN` Gate
- Environment: Windows 11, ADB Wireless `192.168.1.2:35977` (Samsung A50)
- Version/Commit: `9d2a082` $\rightarrow$ fixed in V2.1.2 standardization
- First seen: 2026-11-16T00:00:00+07:00
- Last seen: 2026-11-24T16:36:00+07:00
- Resolved at: 2026-11-24T17:00:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 2
- Tags: `adb`, `samsung-a50`, `watchdog`, `no-fake-pass`, `verification`

### Summary
Script cũ (`one_company_34_agents_runner.py`) hardcode 5 dòng `"PASS: ..."` cố định trong báo cáo QA kể cả khi chưa chạy test thật hoặc thiết bị Samsung A50 đang offline.

### Symptoms / Error signature
Báo cáo JSON ghi `checks_passed` dù TCP `192.168.1.2:35977` không phản hồi và chưa chạy build/test thật.

### Impact
Gây hiểu lầm trạng thái chất lượng sản phẩm, vi phạm Luật Cứng #15 và nguyên tắc không báo cáo láo của Standard V2.1.2.

### Minimal reproduction
Chạy script kiểm tra cũ khi Samsung A50 tắt Wireless Debugging hoặc chưa cài runtime tools $\rightarrow$ vẫn sinh báo cáo PASS cứng.

### Expected behavior
Mọi check công cụ và thiết bị phải kiểm tra thực tế (TCP connect / command exit code). Nếu thiết bị offline, ghi rõ `STANDBY_WAIT_WIFI_PAIR` hoặc `OFFLINE` và không bao giờ công bố đã test thiết bị thật.

### Actual behavior
Ghi sẵn chuỗi `PASS` cố định trong code sinh báo cáo.

### Root cause
CONFIRMED (FACT): Logic báo cáo trước đây là template tĩnh thay vì đọc kết quả từ thực thi kiểm chứng thực tế.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Ghi nhắc nhở bằng text trong `PROJECT_ERROR.md` nhưng vẫn giữ script cũ | FAIL | Script cũ vẫn tạo báo cáo cứng mỗi lần chạy. |

### Resolution / Mitigation
Loại bỏ hoàn toàn `one_company_34_agents_runner.py`; xây dựng `scripts/nextai-tools.mjs` và `scripts/verify.mjs` kiểm tra thực tế từng công cụ và cổng TCP Samsung A50, trả exit code thật.

### Verification
- Test/command: `node scripts/verify.mjs` và `node scripts/nextai-tools.mjs health`
- Result: Trả trạng thái thực tế của `git`, `node`, `adb`, `ao`, cổng trống Backend và trạng thái thực `ONLINE` / `STANDBY_WAIT_WIFI_PAIR` của Samsung A50.
- Environment: Windows 11, Node.js v20.20.2.
- Regression/negative test: `scripts/verify.mjs` fail nếu thiếu bất kỳ file canonical, schema lỗi JSON, hoặc phát hiện rò rỉ secret/Live AdMob key.

### Prevention / Guardrail
* Agent 13 (`PHAN-BIEN/`) yêu cầu bằng chứng log thực thi (`PROOF_*.md` / `PROOF_*.json`) cho mọi hạng mục `VERIFIED_AND_ACCEPTED`.
* Cấm hardcode chuỗi PASS không gắn với assertion thực.

### Links
- Task/Bug: Workspace Standardization V2.1.2
- Files/Tests: `scripts/nextai-tools.mjs`, `scripts/verify.mjs`, `PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md`
- PR/Commit: Current standardization commit on `main`
- Related ERR-ID: N/A
- Related ACQ-ID: `ACQ-20261124-003`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-13-auditor | Migrated from legacy `CONTEXT-WIKI/PROJECT_ERROR.md` (ERR-003) and enforced via `scripts/verify.mjs`. |

---

## ERR-20261124-003 — Rủi ro dính gậy tài khoản AdMob/AdSense khi gắn Live Key lúc dev/test

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `mobile/android`, `SOURCE/nextai_web_game_portal.html`, `scripts/nextai-tools.mjs`
- Environment: Android real device testing (Samsung A50) & local web preview
- Version/Commit: `9d2a082` $\rightarrow$ hardened in V2.1.2 standardization
- First seen: 2026-11-16T00:00:00+07:00
- Last seen: 2026-11-24T16:36:00+07:00
- Resolved at: 2026-11-24T17:00:00+07:00
- Owner/Agent: `agent-9-security`
- Recurrence count: 1
- Tags: `admob`, `adsense`, `security`, `invalid-traffic`, `task-4`

### Summary
Sử dụng Live Production AdMob/AdSense IDs trong bản build phát triển hoặc kiểm thử trên thiết bị thật Samsung A50 có thể kích hoạt cảnh báo Invalid Traffic và khóa tài khoản quảng cáo.

### Symptoms / Error signature
Chuỗi khớp regex `ca-app-pub-\d{16}[~/]\d{10}` khác publisher test chính thức `3940256099942544` xuất hiện trong source dev/test.

### Impact
Nguy cơ khóa tài khoản Google AdMob/AdSense vĩnh viễn.

### Minimal reproduction
Tái dựng source gốc còn sót `ca-app-pub-1234567890123456/...` rồi cài APK test lên Samsung A50.

### Expected behavior
100% mã AdMob trong mọi bản dev/test phải là Google Official Test Ad Unit IDs (`ca-app-pub-3940256099942544/...`). Chỉ thay Live Keys khi có Human Approval ghi trong `Tasksrequiring.md` / `KE-HOACH-CEO/ESCALATION_CHO_CHU_TICH.json`.

### Actual behavior
Tool cũ (`nextai_automation_tools.py`) chỉ đổi mọi Ad Unit ID sang cùng 1 mã Interstitial Test ID và không có scanner chặn CI/verify.

### Root cause
CONFIRMED (FACT): Thiếu automated scanner kiểm tra mọi file source/memory và thiếu phân loại từng loại Ad Unit (Banner/Interstitial/Rewarded/Native) khi sanitize.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Chỉ nhắc bằng lời trong prompt | FAIL | Dễ sót key ẩn trong XML/Manifest/JSON config của source decompile. |

### Resolution / Mitigation
1. Xây dựng `scripts/nextai-tools.mjs` hỗ trợ sanitize phân loại đúng App ID / Banner / Interstitial / Rewarded / Native về Google Test Keys và lệnh `scan-ads` quét toàn bộ thư mục.
2. Tích hợp kiểm tra Live AdMob key leak vào `scripts/validate-project-memory.mjs` và `scripts/verify.mjs`.

### Verification
- Test/command: `node scripts/nextai-tools.mjs self-test` và `node scripts/verify.mjs`
- Result: PASS — xác nhận đổi chính xác App ID, Banner, Interstitial, Rewarded, Native về Google Test IDs và báo lỗi ngay nếu phát hiện publisher ID khác `3940256099942544`.
- Environment: Windows 11, Node.js v20.20.2.
- Regression/negative test: Self-test trong `scripts/nextai-tools.mjs` chạy case âm tính với giả lập Live ID `ca-app-pub-1234567890123456/1122334455`.

### Prevention / Guardrail
* `scripts/verify.mjs` và Agent 9 (Security) + Agent 13 (Adversary Auditor) chặn merge nếu phát hiện non-test AdMob ID khi chưa có approval.

### Links
- Task/Bug: `Task.txt` Mục 4
- Files/Tests: `scripts/nextai-tools.mjs`, `scripts/validate-project-memory.mjs`, `Docs/rules.md`, `Tasksrequiring.md`
- PR/Commit: Current standardization commit on `main`
- Related ERR-ID: N/A
- Related ACQ-ID: `ACQ-20261124-002`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-9-security | Migrated from legacy ERR-004 and added automated scanner + ad-type-aware test key mapping. |

---

## ERR-20261124-004 — Ghi cứng đường dẫn `E:\1COMPANY\VAN-HANH` làm lỗi Git Worktree & thư mục lồng cấp

- Status: RESOLVED
- Severity: S2 MEDIUM
- Component/Module: `scripts/bootstrap_orchestrator.ps1`, `.bat` launchers
- Environment: Windows 11, workspace tại `E:\1COMPANY\1COMPANY\VAN-HANH` & `ao` Git Worktrees
- Version/Commit: `9d2a082` $\rightarrow$ fixed in V2.1.2 standardization
- First seen: 2026-11-22T22:11:00+07:00
- Last seen: 2026-11-24T16:36:00+07:00
- Resolved at: 2026-11-24T17:00:00+07:00
- Owner/Agent: `agent-10-devops`
- Recurrence count: 2
- Tags: `worktree`, `paths`, `windows`, `orchestrator`

### Summary
Các launcher `.bat`, script và hướng dẫn cũ ghi cứng đường dẫn `E:\1COMPANY\VAN-HANH` hoặc đường dẫn máy cũ `C:\Users\PC.DESKTOP-81LIH38\...`, khiến script lỗi không tìm thấy file khi repo nằm ở `E:\1COMPANY\1COMPANY\VAN-HANH` hoặc khi `ao` tạo Git Worktree tại `C:\Users\ADMIN\.ao\data\worktrees\...`.

### Symptoms / Error signature
`FileNotFoundError` hoặc không tìm thấy script khi chạy từ thư mục khác hoặc từ Worktree.

### Impact
Worker chạy trong Git Worktree không thể gọi script nội bộ một cách tin cậy.

### Minimal reproduction
Chạy launcher chứa đường dẫn cứng từ vị trí workspace khác `E:\1COMPANY\VAN-HANH`.

### Expected behavior
Mọi `.bat`, `.ps1`, `.mjs`, `.sh` tự động resolve workspace root từ vị trí script (`%~dp0`, `$PSScriptRoot`, `import.meta.url`) hoặc biến môi trường `NEXTAI_WORKSPACE_ROOT`.

### Actual behavior
Trỏ sai về thư mục không tồn tại.

### Root cause
CONFIRMED (FACT): Hardcode absolute path trong script vận hành thay vì resolve tương đối theo repo root.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Chỉ nhắc không hardcode trong `CLAUDE.md` mà không kiểm tra tự động | FAIL | Vẫn sót đường dẫn cứng trong `.bat` và `.py`. |

### Resolution / Mitigation
1. Chuyển toàn bộ launcher và script sang resolve động từ repo root.
2. Thêm check tự động trong `scripts/verify.mjs` chặn hardcode `E:\1COMPANY\VAN-HANH` hoặc `PC.DESKTOP-81LIH38` trong toàn bộ `scripts/` và `.bat`.

### Verification
- Test/command: `node scripts/verify.mjs`
- Result: PASS — 0 hardcode path trong scripts và launchers.
- Environment: Windows 11, Node.js v20.20.2.
- Regression/negative test: Automated regex check trong `scripts/verify.mjs`.

### Prevention / Guardrail
* `scripts/verify.mjs` chạy kiểm tra đường dẫn cứng trên mọi file code/script trước khi chốt commit.

### Links
- Task/Bug: Workspace Standardization V2.1.2
- Files/Tests: `KHOI_DONG_ORCHESTRATOR.bat`, `scripts/bootstrap_orchestrator.ps1`, `scripts/verify.mjs`
- PR/Commit: Current standardization commit on `main`
- Related ERR-ID: N/A
- Related ACQ-ID: `ACQ-20261124-001`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-24 | agent-10-devops | Resolved hardcoded paths and added static verification guard. |


---

## ERR-20261125-005 — Quét cổng Windows đơn giao diện (`127.0.0.1` only) gây đụng cổng `0.0.0.0` & nhầm lẫn Stale Elevated Daemon

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `Backend/src/config.ts` / `scripts/1company-orchestrate.mjs` (Gate G06)
- Environment: Windows 11, Node.js v20 LTS, đa tiến trình Backend & `ao` daemon (`:3001`)
- Version/Commit: NextAI Novel V2.0 $\rightarrow$ resolved in V2.2+ / hardened in 1Company V2.7.0
- First seen: 2026-11-25T08:00:00+07:00
- Last seen: 2026-11-25T14:30:00+07:00
- Resolved at: 2026-11-25T16:00:00+07:00
- Owner/Agent: `agent-2-backend`
- Recurrence count: 3
- Tags: `windows`, `ports`, `dual-bind`, `stale-daemon`, `backend`

### Summary
Trên Windows, việc chỉ probe cổng trống trên `127.0.0.1` (hoặc chỉ trên `0.0.0.0`) bỏ lọt tình trạng một tiến trình Node cũ (đặc biệt là stale elevated daemon chạy quyền Administrator) đang chiếm cổng ở giao diện kia, dẫn đến `EADDRINUSE` khi khởi chạy hoặc Playwright/trình duyệt bắn request nhầm vào server phiên bản cũ thiếu route mới.

### Symptoms / Error signature
`Error: listen EADDRINUSE: address already in use 0.0.0.0:3002` hoặc HTTP `404 Not Found` cho các endpoint mới vừa build vì cổng mục tiêu đang được phục vụ bởi tiến trình Node cũ chạy ngầm quyền nâng cao.

### Impact
Làm sập bước khởi động Backend hoặc khiến E2E test fail giả/pass giả trên phiên bản server lỗi thời.

### Minimal reproduction
1. Khởi chạy 1 instance Backend cũ (hoặc tiến trình quyền Administrator) lắng nghe `0.0.0.0:3002`.
2. Gọi scanner chỉ kiểm tra `net.createServer().listen({ host: "127.0.0.1", port: 3002 })` rồi khởi chạy Backend mới trên `0.0.0.0:3002`.
3. Quan sát va chạm cổng hoặc trình duyệt `http://127.0.0.1:3002` nhận phản hồi từ tiến trình cũ.

### Expected behavior
Bộ quét cổng phải thử bind độc quyền (`exclusive: true`) trên **CẢ HAI** `0.0.0.0` và `127.0.0.1` trong dải `3002..10000` (tránh `:3001` của `ao` daemon), và endpoint `/api/v1/health` phải trả `pid`/`version`/`port` thực tế để test nhận diện đúng tiến trình vừa khởi động.

### Actual behavior
Probe 1 giao diện báo cổng rảnh giả, dẫn tới đụng cổng hoặc kiểm thử trên stale daemon cũ.

### Root cause
CONFIRMED (FACT): Windows TCP stack cho phép bind đồng thời `0.0.0.0:<port>` và `127.0.0.1:<port>` nếu không thiết lập `exclusive: true` và không kiểm tra cả hai giao diện; đồng thời tiến trình chạy quyền elevated không bị `Stop-Process` thường thu hồi nếu không chọn cổng động mới và kiểm tra danh tính qua `/api/v1/health`.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Hardcode cổng cố định `:3002` và thử `taskkill` bình thường | FAIL | Tiến trình stale elevated daemon từ phiên trước từ chối `Access Denied`, giữ cổng chết khiến server mới không chạy được. |
| Chỉ probe `127.0.0.1` mà không probe `0.0.0.0` | FAIL | Trên Windows vẫn phát sinh xung đột khi server thực tế bind `0.0.0.0`. |

### Resolution / Mitigation
1. Nâng cấp `Backend/src/config.ts` với cơ chế **dual-bind port probe** kiểm tra tuần tự cả `0.0.0.0` và `127.0.0.1` (`exclusive: true`) trong dải `3002..10000`.
2. Mọi script E2E tự spawn server trên cổng rảnh xác nhận kép và kiểm tra `/api/v1/health` trước khi chạy assertion.
3. Khóa tự động tại Gate `G06` trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs).

### Verification
- Test/command: `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` (Gate `G06`) và khởi chạy song song 2 instance Backend trên Windows 11.
- Result: Gate `G06` xác minh `Backend/src/config.ts` kiểm tra cả `0.0.0.0` và `127.0.0.1`; instance thứ 2 tự nhảy sang cổng kế tiếp sạch sẽ không đụng stale daemon.
- Environment: Windows 11, Node.js v20.20.2.
- Regression/negative test: Chiếm trước `0.0.0.0:3002` bằng socket giữ chỗ $\rightarrow$ scanner tự bỏ qua `:3002` và chọn `:3003`.

### Prevention / Guardrail
* Gate `G06` trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs) bắt buộc `Backend/src/config.ts` có cả `0.0.0.0` và `127.0.0.1`.
* Ghi chuẩn tái sử dụng trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 6.1).

### Links
- Task/Bug: NextAI Novel V2.0–V2.5 Backend Runtime Hardening
- Files/Tests: [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- PR/Commit: 1Company V2.7.0 Knowledge Distillation
- Related ERR-ID: `ERR-20261124-004`
- Related ACQ-ID: `ACQ-20261124-002`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Distilled Windows dual-bind & stale elevated daemon root cause into canonical `PROJECT_ERROR.md`. |

---

## ERR-20261125-006 — Android Gson Null-Safety Crash (`coverAsset`), Thiếu `material-icons-extended` & Hỏng PNG Do PowerShell `>` UTF-16

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `apps/android/` (Gson DTOs, Compose dependencies) & ADB screenshot tooling
- Environment: Windows 11, JDK 17, Android Gradle + Jetpack Compose, AVD / LDPlayer / Samsung A50
- Version/Commit: NextAI Novel V2.1–V2.4 $\rightarrow$ resolved & documented in 1Company V2.7.0
- First seen: 2026-11-25T10:15:00+07:00
- Last seen: 2026-11-25T19:40:00+07:00
- Resolved at: 2026-11-25T21:00:00+07:00
- Owner/Agent: `agent-3-mobile`
- Recurrence count: 3
- Tags: `android`, `kotlin`, `gson`, `compose`, `adb`, `powershell`, `png`

### Summary
Phát hiện 3 lỗi chí mạng lặp lại khi build và nghiệm thu ứng dụng Android trên Windows: (1) Gson dùng Java reflection bỏ qua giá trị mặc định non-null của Kotlin data class khiến trường `coverAsset` nhận `null` và crash runtime, (2) thiếu dependency `androidx.compose.material:material-icons-extended` làm vỡ compile khi dùng icon chuẩn, và (3) dùng PowerShell `adb exec-out screencap -p > screen.png` làm hỏng toàn bộ file PNG do PowerShell chuyển luồng stdout sang UTF-16LE + CRLF.

### Symptoms / Error signature
1. `java.lang.NullPointerException: Parameter specified as non-null is null` tại `coverAsset` khi deserialize JSON thiếu field.
2. `Unresolved reference: AutoStories / Headphones` trong Kotlin Compose khi build APK.
3. File `.png` chụp từ ADB mở lên báo `Invalid PNG signature` (header bị chuyển thành `FF FE` UTF-16 BOM).

### Impact
Ứng dụng Android crash ngay màn hình danh sách truyện, không biên dịch được bộ icon UI chuẩn và bằng chứng ảnh chụp màn hình nghiệm thu bị hỏng không thể rà soát bằng mắt.

### Minimal reproduction
1. Khai báo Kotlin DTO `data class StoryDto(val coverAsset: String = "")` và parse JSON `{ "id": "1", "title": "A" }` bằng Gson $\rightarrow$ `dto.coverAsset` mang giá trị `null` lúc runtime.
2. Gọi `Icons.Rounded.AutoStories` trong `build.gradle.kts` không có `material-icons-extended`.
3. Chạy `adb exec-out screencap -p > shot.png` trong PowerShell $\rightarrow$ file PNG bị hỏng chữ ký đầu file.

### Expected behavior
1. Mọi trường DTO deserialize bằng Gson khai báo nullable (`String? = null`) và map qua lớp domain an toàn (`.orEmpty()`).
2. `build.gradle.kts` khai báo sẵn `androidx.compose.material:material-icons-extended`.
3. Ảnh chụp màn hình Android luôn lấy nhị phân nguyên vẹn qua `adb shell screencap -p /sdcard/shot.png && adb pull /sdcard/shot.png`.

### Actual behavior
App Android crash `NullPointerException`, Gradle fail compile icon và file PNG nghiệm thu hỏng hoàn toàn.

### Root cause
CONFIRMED (FACT): (1) Gson khởi tạo instance qua `sun.misc.Unsafe`/reflection mà không gọi Kotlin constructor chứa default value; (2) Compose Material3 mặc định chỉ kèm `material-icons-core`; (3) Toán tử `>` trong Windows PowerShell xử lý pipeline như text stream và ghi UTF-16LE thay vì raw binary bytes.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Đặt giá trị mặc định `val coverAsset: String = ""` trong Kotlin data class mà vẫn dùng Gson trực tiếp | FAIL | Gson bỏ qua hoàn toàn Kotlin default parameter khi key vắng mặt trong JSON. |
| Dùng `adb exec-out screencap -p > screen.png` kèm `-Encoding Byte` sai cú pháp trên Windows PowerShell | FAIL | Redirect `>` vẫn can thiệp chuỗi/newline khiến header PNG `89 50 4E 47` bị biến dạng. |

### Resolution / Mitigation
1. Chuyển toàn bộ Gson DTO sang nullable + mapper `toDomain()` an toàn (`coverAsset.orEmpty()`, `tags.orEmpty()`), giữ khởi tạo `MobileAds` trên `Dispatchers.IO`.
2. Thêm bắt buộc `implementation("androidx.compose.material:material-icons-extended")` vào template `apps/android/app/build.gradle.kts`.
3. Chuẩn hóa lệnh chụp màn hình Android trên Windows chỉ dùng `adb shell screencap -p /sdcard/...` + `adb pull` + `adb shell rm`.

### Verification
- Test/command: `./gradlew testDebugUnitTest assembleDebug` và `adb shell screencap -p /sdcard/verify.png && adb pull /sdcard/verify.png` kiểm tra chữ ký PNG và đọc trực tiếp ảnh bằng `read_file`.
- Result: APK build sạch (`> 1MB`), 0 `NullPointerException` trên JSON thiếu `coverAsset`, ảnh PNG kéo qua `adb pull` hiển thị sắc nét 100%.
- Environment: Windows 11, JDK 17, Android SDK, ADB.
- Regression/negative test: Unit test parse JSON thiếu `coverAsset` bằng Gson $\rightarrow$ domain model nhận chuỗi rỗng an toàn, 0 crash.

### Prevention / Guardrail
* Gate `G07` trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs) kiểm tra APK artifact & startup ANR guard (`Dispatchers.IO`).
* Khóa quy trình Android DTO nullable + `material-icons-extended` + `adb pull` trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md) (Mục 6.2).

### Links
- Task/Bug: NextAI Novel Android V2.1–V2.6 Real Device QA
- Files/Tests: [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- PR/Commit: 1Company V2.7.0 Knowledge Distillation
- Related ERR-ID: `ERR-20261124-002`
- Related ACQ-ID: `ACQ-20261126-008`, `ACQ-20261126-009`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Recorded all 3 verified Android/PowerShell traps and binary-safe `adb pull` guardrail. |

---

## ERR-20261125-007 — Sidebar CMS Dạt Phải Do `justify-content: space-between`, Rác Icon, Dashboard Nông & Thiếu HLS `.m3u8` / R2 Audio Delivery

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `apps/web/cms.css`, `apps/web/cms.html`, `apps/web/cms.js`, `Backend/src/hls.ts`, `Backend/src/r2.ts`, `Backend/src/routes.ts`
- Environment: Web CMS & Node/TS Backend (NextAI Novel V2.2 $\rightarrow$ V2.5)
- Version/Commit: NextAI Novel V2.2 $\rightarrow$ fixed in 1Company V2.5.0 (`G11` & `G12`)
- First seen: 2026-11-25T15:00:00+07:00
- Last seen: 2026-11-25T17:30:00+07:00
- Resolved at: 2026-11-25T20:00:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 2
- Tags: `cms`, `css-alignment`, `icon-clutter`, `analytics`, `hls`, `cloudflare-r2`, `gate-g11`, `gate-g12`

### Summary
Bản CMS V2.2 vượt qua bộ audit 10 cổng cũ nhưng bị người dùng phát hiện ngay 4 lỗi thực tế: (1) `.nav-item { justify-content: space-between }` kèm `span[data-ico]` đẩy toàn bộ nhãn menu sidebar dạt sát mép phải, (2) icon trang trí lặp lại rối mắt ở sidebar và nút bảng, (3) Dashboard nông chỉ có vài thẻ KPI cơ bản thiếu phễu/retention/breakdown đa chiều, và (4) thiếu toàn bộ hạ tầng truyền phát audio HLS `.m3u8`, HTTP `206` Byte-Range và lưu trữ Cloudflare R2 + Local Mirror.

### Symptoms / Error signature
Nhãn menu CMS nằm lệch sát mép phải sidebar (`labelRect.left - itemRect.left > 80px`); `<nav class="sidebar-nav">` chứa `data-ico=`; Dashboard thiếu `funnel`, `retention`, `genreBreakdown`, `platformBreakdown`, `audioAnalytics`; Audio Player thiếu nút transport/buffer và không có endpoint `.m3u8` / `/api/v1/admin/r2/`.

### Impact
Giao diện quản trị trông thiếu chuyên nghiệp, lãnh đạo không có số liệu đa chiều để điều hành và không thể vận hành audio streaming quy mô production.

### Minimal reproduction
1. Mở `/cms` bản V2.2 ở `1440×900` $\rightarrow$ đo `getBoundingClientRect()` trên `.sidebar-nav .nav-item` thấy nhãn chữ dạt phải.
2. Mở Dashboard $\rightarrow$ chỉ có 6 KPI đơn lẻ và 1 chart doanh thu.
3. Kiểm tra `GET /api/v1/audio/stream/.../*.m3u8` và `/api/v1/admin/r2/*` $\rightarrow$ không tồn tại.

### Expected behavior
Sidebar CMS căn trái tuyệt đối (`justify-content: flex-start`, `labelRect.left - itemRect.left <= 24px`, 0 `data-ico=`); Dashboard hiển thị đủ 8 KPI + 5 chiều phân tích điều hành (`funnel`, `retention`, `genreBreakdown`, `platformBreakdown`, `audioAnalytics`); Backend phục vụ HLS `.m3u8` (`application/vnd.apple.mpegurl`) + HTTP `206` + Cloudflare R2 `AWS4-HMAC-SHA256` & Local Mirror + Full Audio Player UX.

### Actual behavior
Sidebar dạt phải, icon rối mắt, dashboard nông và audio chỉ là bản giả lập thiếu streaming/storage thật.

### Root cause
CONFIRMED (FACT): Bộ kiểm toán V2.2 chỉ grep từ khóa `olap`/`export` và không kiểm tra CSS `.nav-item`, không kiểm tra hình học DOM runtime bằng Playwright và chưa có cổng cứng cho Deep Analytics + HLS/R2.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Dựa vào 10 cổng audit V2.2 cũ (chỉ check có chữ `olap` và `export`) | FAIL | Báo 10/10 PASS giả dù giao diện CMS lệch căn rõ rệt và thiếu toàn bộ HLS/R2. |

### Resolution / Mitigation
1. Cấm `justify-content: space-between` trên `.nav-item`, khóa `justify-content: flex-start`, bỏ sạch `data-ico=` trong sidebar CMS.
2. Triển khai đủ 5 chiều analytics thật trên Backend & CMS Dashboard.
3. Xây dựng `Backend/src/hls.ts`, `Backend/src/r2.ts` (`AWS4-HMAC-SHA256` + Local Mirror), HTTP `206` range streaming, `r2StoragePanel` và Full Audio Player UX (6 transport + 3 progress controls).
4. Bổ sung 2 cổng cứng **`G11`** và **`G12`** trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs) cùng chuẩn trong [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md).

### Verification
- Test/command: `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` (Gates `G11` & `G12`) và Playwright assert `labelRect.left - itemRect.left <= 24` + HTTP `200 application/vnd.apple.mpegurl` + HTTP `206 Accept-Ranges`.
- Result: Đạt 100% PASS cả static gate lẫn đo bounding-box + soi ảnh chụp màn hình thật.
- Environment: Windows 11, Node.js v20 LTS, Playwright Chromium.
- Regression/negative test: Đưa `justify-content: space-between` vào `.nav-item` $\rightarrow$ Gate `G11` lập tức trả `REJECTED_NEEDS_REMEDIATION`.

### Prevention / Guardrail
* Gates `G11` & `G12` trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md) và [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md).

### Links
- Task/Bug: 1Company V2.5.0 CMS & Media Streaming Hardening
- Files/Tests: [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md)
- PR/Commit: 1Company V2.5.0 $\rightarrow$ V2.7.0
- Related ERR-ID: `ERR-20261126-008`, `ERR-20261126-009`
- Related ACQ-ID: `ACQ-20261126-006`, `ACQ-20261126-008`, `ACQ-20261126-009`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Captured V2.2->V2.5 CMS alignment, shallow analytics & HLS/R2 post-mortem permanently. |

---

## ERR-20261126-008 — Lỗi Micro-Craft Thị Giác So Với App $10M+/Tháng (Thanh Dày `6px`, Header Reader 10 Nút Nhiễu, Pill `0` Chói Mắt, Cắt Mép Phải Mobile `390px`)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `apps/web/styles.css`, `apps/web/index.html`, `apps/web/app.js`
- Environment: Desktop `1440×900` & Mobile `390×844` (Chromium / Mobile Safari)
- Version/Commit: NextAI Novel V2.5 $\rightarrow$ fixed in V2.6–V2.7
- First seen: 2026-11-26T07:30:00+07:00
- Last seen: 2026-11-26T09:00:00+07:00
- Resolved at: 2026-11-26T09:45:00+07:00
- Owner/Agent: `agent-11-designer`
- Recurrence count: 2
- Tags: `ui-craft`, `micro-craft`, `reader`, `mobile-390px`, `audio-scrubber`, `hairline`

### Summary
Khi đối chiếu trực diện từng pixel với các ứng dụng đọc/nghe doanh thu $10M+/tháng (Kindle, Webnovel, Substack, Spotify), giao diện Web V2.5 lộ 4 điểm thô mang dấu ấn AI-generated: (1) thanh tiến độ đọc & thanh tua audio dày cộm `6px` không có nút thumb kéo tròn, (2) header trình đọc nhồi tới 10 nút gây nhiễu mắt khi đọc truyện, (3) pill ghi chú/bình luận `0` vẫn tô đậm chói mắt dù rỗng, và (4) ở khung hình Mobile `390px`, các nút góc phải header bị cắt xén ra ngoài mép viewport.

### Symptoms / Error signature
1. Reading progress bar & audio bar đo được `height >= 6px`, thiếu circular thumb handle `12px`.
2. Reader topbar chứa >= 10 button/pill cạnh nhau làm đứt mạch đọc.
3. Pill `0 notes` nổi bật ngang hành động chính.
4. Trên viewport `390×844`, `btn.getBoundingClientRect().right > 390` (cắt mép phải dù `body.scrollWidth` bị `overflow: hidden` che giấu!).

### Impact
Giảm cảm giác tinh xảo sản phẩm cao cấp, gây mỏi mắt khi đọc dài và làm mất khả năng bấm nút góc phải trên điện thoại phổ thông `390px`.

### Minimal reproduction
1. Mở Web Reader ở `1440×900`: quan sát thanh tiến độ `6px` và header 10 nút + badge `0` đậm màu.
2. Chuyển viewport sang `390×844`: đo `getBoundingClientRect().right` cho mọi phần tử tương tác trong header $\rightarrow$ phát hiện nút ngoài biên `390px`.

### Expected behavior
Thanh đọc `2px` hairline + quiet footer; thanh tua audio `3px` resting / `4px` hover + `12px` circular thumb; trang đọc đóng khung editorial + right-margin dock gọn sạch; ẩn/làm dịu pill `0`; tỷ lệ bìa khóa `3:4`; Mobile `390px` đạt **0 right-edge clipping** (`rect.right <= 390`) kèm thanh điều hướng đáy 5 tab chuẩn mobile.

### Actual behavior
Thanh dày `6px` thô, header rối 10 nút, badge `0` ồn ào và header `390px` cắt mép phải.

### Root cause
CONFIRMED (FACT): Thiếu ma trận chuẩn thông số micro-craft theo pixel (`2px`, `3px/4px + 12px thumb`, `3:4`) và chỉ kiểm tra `document.documentElement.scrollWidth <= innerWidth` — điều bị vô hiệu hóa khi container cha đặt `overflow-x: hidden` che mất phần tử con bị cắt mép!

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Dùng `overflow-x: hidden` trên header để che tràn ngang `390px` | FAIL | `scrollWidth <= clientWidth` báo PASS giả nhưng nút góc phải bị cắt cụt không bấm được. |

### Resolution / Mitigation
1. Chuẩn hóa toàn bộ thông số micro-craft thành `ACQ-20261126-004` và ghi vào [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).
2. Cải tiến Reader với hairline `2px`, scrubber `3px/4px` + `12px` thumb, framed reading sheet + right-margin dock, quiet empty states và Mobile `390px` header zero-clipping + 5-tab bottom nav.
3. Thay kiểm tra `scrollWidth` đơn thuần bằng kiểm tra bounding-box `el.getBoundingClientRect().right <= window.innerWidth` cho mọi control hiển thị ở `390px`.

### Verification
- Test/command: Playwright kiểm tra kích thước hairline bar (`<= 3px`), audio scrubber + thumb, và `rect.right <= 390` cho mọi nút hiển thị tại viewport `390×844`, kết hợp mở xem trực tiếp PNG bằng `read_file`.
- Result: 0 phần tử cắt mép phải ở `390px`, hairline `2px` sắc nét, audio scrubber `3px/4px` + thumb `12px` đạt chuẩn đối thủ.
- Environment: Windows 11, Playwright Chromium (`1440×900` & `390×844`).
- Regression/negative test: Gắn thêm nút thừa vào mobile header $\rightarrow$ assertion `rect.right <= window.innerWidth` báo fail ngay lập tức.

### Prevention / Guardrail
* Chuẩn hóa thành `ACQ-20261126-004` trong [ACQUIREMENTS.md](ACQUIREMENTS.md) và Mục 1 của [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).
* Tích hợp bắt buộc kiểm tra `rect.right <= window.innerWidth` vào `ACQ-20261126-009` & [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md).

### Links
- Task/Bug: NextAI Novel V2.6 Competitor Micro-Craft Polish
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- PR/Commit: 1Company V2.7.0 Knowledge Distillation
- Related ERR-ID: `ERR-20261125-007`, `ERR-20261126-009`
- Related ACQ-ID: `ACQ-20261126-004`, `ACQ-20261126-009`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Distilled competitor visual micro-craft failures and `390px` right-edge clipping guardrail. |

---

## ERR-20261126-009 — Chi Tiết Truyện Mở Popup Modal Chết SEO, Lệch Hashtag `<span class="tag-chip">`, Switch Không Trượt, Drawer Soạn Chương `520px` Chật Hẹp & Điểm Mù Static-Only Auditor

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `Backend/src/routes.ts`, `Backend/src/store.ts`, `apps/web/index.html`, `apps/web/app.js`, `apps/web/styles.css`, `apps/web/cms.html`, `apps/web/cms.js`, `apps/web/cms.css`, `scripts/1company-orchestrate.mjs`
- Environment: Web App + Admin CMS + Node/TS Backend + Agent 13 Auditor
- Version/Commit: NextAI Novel V2.6 $\rightarrow$ resolved & locked in 1Company V2.7.0 (`G13` & `G14`)
- First seen: 2026-11-26T09:15:00+07:00
- Last seen: 2026-11-26T10:00:00+07:00
- Resolved at: 2026-11-26T10:15:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `seo-slug`, `zero-modal`, `tag-chip`, `toggle-switch`, `cms-studio`, `runtime-audit`, `gate-g13`, `gate-g14`

### Summary
Rà soát nghiệm thu trực tiếp của Chủ tịch trên bản V2.6 chỉ ra 5 lỗi kiến trúc & trải nghiệm cốt lõi bị bỏ lọt do kiểm toán chưa chạy thật bấm thật đủ sâu: (1) bấm truyện mở popup modal thay vì trang chi tiết nội tuyến có đường dẫn SEO `/novel/<slug>`, (2) `<span class="tag-chip">` dạng `inline` khiến nền pill vỡ và chữ hashtag lệch ra ngoài khung, (3) checkbox/toggle không trượt tactile chuẩn `role="switch"`, (4) chỉnh sửa chương trên CMS bị nhét vào drawer chật hẹp `520px` thay vì studio soạn thảo & audio toàn chiều rộng, và (5) Auditor dựa vào kiểm tra tĩnh nên không phát hiện lỗi DOM/click thực tế khi chạy trên trình duyệt.

### Symptoms / Error signature
1. Click story card mở modal overlay, URL giữ nguyên `/`, không có `/novel/<slug>`, `/sitemap.xml`, `/robots.txt`, `canonical`, `application/ld+json`.
2. `.tag-chip` dùng `display: inline` $\rightarrow$ chữ hashtag nhảy lệch ra ngoài viền pill khi xuống dòng.
3. Công tắc cài đặt/CMS dùng checkbox mặc định hoặc nút tĩnh không đổi `aria-checked` & không dịch chuyển thumb bằng `translateX`.
4. CMS thiếu quản trị riêng Story Types (`/api/v1/admin/story-types`) & Tags (`/api/v1/admin/tags`), trình sửa chương bị bóp trong drawer `520px` thiếu preview & audio URL preview.
5. Audit script cũ chỉ báo 12/12 PASS bằng grep tĩnh mà không bắt được các lỗi tương tác trên.

### Impact
Sản phẩm không thể lên top Google SEO (0 trang chi tiết index được), vỡ thẩm mỹ hashtag, biên tập viên không thể soạn chương dài thoải mái trên CMS và người dùng mất niềm tin vào báo cáo PASS hình thức.

### Minimal reproduction
1. Bấm một truyện trên trang chủ V2.6 $\rightarrow$ URL không đổi sang `/novel/<slug>`, F5 làm mất trang chi tiết.
2. Xem hàng hashtag dài trên card/chi tiết $\rightarrow$ `<span>` bị gãy dòng lệch khỏi nền pill.
3. Mở sửa chương trên `/cms` $\rightarrow$ bị kẹt trong drawer rộng `520px`.
4. Bấm toggle cài đặt $\rightarrow$ không có hoạt ảnh trượt `translateX` chuẩn `role="switch"`.

### Expected behavior
1. Bấm truyện điều hướng nội tuyến sang `/novel/<slug>` (`view-story-detail`, `history.pushState` + `popstate`, server inject `<title>`/`canonical`/OG/JSON-LD `Book`, có `/sitemap.xml` & `/robots.txt`, 0 popup modal cho thực thể chính).
2. `.tag-chip` bắt buộc `display: inline-flex; align-items: center; white-space: nowrap;` để chữ luôn nằm trọn trong pill.
3. Mọi toggle dùng real sliding `role="switch"` (`.cms-switch` & Web switch) với CSS `[aria-checked="true"]` + `translateX(...)`.
4. CMS có Full Taxonomy CRUD (`#taxonomySubTabs`: Categories + Story Types + Tags) và **Spacious Inline Chapter & Audio Studio (`#chapterStudioCard`, `min-height >= 380px`)** kèm `#chAudioUrlInput`, `#chAudioPreviewPlayer` và persist `audioUrl`/`hlsUrl`.
5. Auditor nâng cấp lên **14 Hard Gates (`G01..G14`)** kết hợp bắt buộc chạy thật, đo hình học DOM, click thật và xem ảnh PNG trực tiếp.

### Actual behavior
Popup modal phá SEO, hashtag tràn lệch, checkbox thô, chapter drawer `520px` chật chội và Auditor 12 cổng bỏ lọt.

### Root cause
CONFIRMED (FACT): Thiết kế ban đầu đi lối tắt SPA modal thay vì URL-first SEO routing, CSS `.tag-chip` để `display: inline`, CMS tái dùng side-drawer hẹp cho tác vụ viết dài và quy trình QA chưa khóa bắt buộc kiểm thử click thật + bounding-box cho từng control.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Nghiệm thu chỉ dựa vào 12 cổng static audit & smoke test mở trang chủ | FAIL | Không phát hiện modal thay vì `/novel/<slug>`, không phát hiện hashtag lệch pill, không kiểm tra kích thước khung soạn chương hay click thật trên switch. |

### Resolution / Mitigation
1. Nâng cấp [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs) lên **1Company V2.7.0 — 14 Hard Gates (`G01..G14`)**, bổ sung **Gate `G13`** (Inline SEO Slug, Zero-Popup Detail, `.tag-chip` `inline-flex`, `/sitemap.xml`, `/robots.txt`, JSON-LD, `canonical`) và **Gate `G14`** (Full Taxonomy CRUD Categories/Story Types/Tags, `#chapterStudioCard`, `#chAudioUrlInput`, `#chAudioPreviewPlayer`, `.cms-switch` `role="switch"`, `[aria-checked="true"]` + `translateX`).
2. Chưng cất toàn bộ chuẩn áp dụng cho mọi dự án tương lai vào [ACQUIREMENTS.md](ACQUIREMENTS.md) (`ACQ-20261126-004`..`009`) và [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).
3. Đồng bộ chuẩn 14 cổng vào [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md), và skill `adversary-qa-gate`.

### Verification
- Test/command: `node --check scripts/1company-orchestrate.mjs && node scripts/verify.mjs` kết hợp `node scripts/1company-orchestrate.mjs audit-gates <targetDir>` (14/14 PASS) và Playwright runtime geometry/real-click verification (`ACQ-20261126-009`).
- Result: Toàn bộ kiểm định cú pháp, Project Memory (`9 ERR`, `9 ACQ`), đồng bộ skill và 14-Gate Auditor sẵn sàng chặn đứng 100% lỗi tái diễn trên mọi dự án tương lai.
- Environment: Windows 11, Node.js v20 LTS, Playwright Chromium.
- Regression/negative test: Thiếu `/sitemap.xml`, `.tag-chip` thiếu `display: inline-flex`, thiếu `/api/v1/admin/story-types` hoặc thiếu `#chapterStudioCard`/sliding switch $\rightarrow$ `G13`/`G14` tự động REJECT.

### Prevention / Guardrail
* Gates `G13` & `G14` bắt buộc trong [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs).
* Giao thức kiểm định chạy thật — bấm thật — soi ảnh thật `ACQ-20261126-009` trong [ACQUIREMENTS.md](ACQUIREMENTS.md) và [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Links
- Task/Bug: 1Company V2.7.0 Full Distillation & 14-Gate Auditor Upgrade
- Files/Tests: [scripts/1company-orchestrate.mjs](scripts/1company-orchestrate.mjs), [Docs/Contracts/CMS_MINIMUM_STANDARD.md](Docs/Contracts/CMS_MINIMUM_STANDARD.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- PR/Commit: 1Company V2.7.0 Knowledge Distillation
- Related ERR-ID: `ERR-20261125-007`, `ERR-20261126-008`
- Related ACQ-ID: `ACQ-20261126-005`, `ACQ-20261126-006`, `ACQ-20261126-009`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Created canonical entry from V2.6->V2.7 Chairman acceptance review and enforced via Gates G13 & G14. |

---

## ERR-20261126-010 — Vỡ Bố Cục Mobile `390px` (Reader/Rankings), Thanh M3 Dày & Cắt Chữ Android, Thiếu In-Reader Payment Wall Khi Hết Coin

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `apps/web/styles.css`, `apps/web/app.js`, `apps/web/index.html`, `apps/android/` (Compose Reader/Home/Audio UI), `Backend/src/routes.ts`
- Environment: Web Mobile `390×844` (Chromium / Mobile Safari) & Android Real Device / Emulator (`360dp–412dp`, Material 3 Compose)
- Version/Commit: NextAI Novel V2.7 $\rightarrow$ resolved & codified in 1Company V2.8.0
- First seen: 2026-11-26T12:10:00+07:00
- Last seen: 2026-11-26T14:20:00+07:00
- Resolved at: 2026-11-26T14:40:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `mobile-390px`, `responsive`, `reader`, `rankings`, `android-compose`, `canvas-hairline`, `payment-wall`, `http-402`

### Summary
Kiểm thử trên thiết bị thật và ảnh chụp Mobile `390px` xuyên suốt toàn bộ các màn hình chính (bản V2.7) phát hiện 7 lỗi giao diện và chuyển đổi doanh thu nghiêm trọng bị bỏ lọt vì kiểm thử trước đó chỉ đo tràn header trang chủ: (1) tiêu đề trình đọc Web Mobile `390px` bị bóp nát thành `V.. / C...`, (2) `.para-block` dùng lưới 2 cột chừa rãnh comment đẩy toàn bộ văn bản truyện lệch sang trái, (3) `.rank-row` ép lưới 4 cột thành dải chữ dọc siêu hẹp khó đọc, (4) Android dùng Material 3 `LinearProgressIndicator` & `Slider` mặc định gây thanh dày cộm và chấm dừng stop-dot thô kệch, (5) chip ngắn trên Android bị gãy chữ đơn từ thành `"Of\nf"`, (6) topbar Android cắt chữ thương hiệu thành `"NextA..."`, và (7) khi người dùng bấm mở khóa chương trả phí nhưng không đủ Coin (`HTTP 402 INSUFFICIENT_COINS`), ứng dụng không mở ngay In-Reader Payment Wall để nạp coin và tự mở khóa chương.

### Symptoms / Error signature
1. Web Mobile `390px` Reader topbar: tiêu đề truyện/chương bị ép còn vài chục pixel hiển thị dạng `V.. / C...`.
2. Web Mobile `390px` Reader body: `.para-block` vẫn giữ grid 2 cột comment gutter nên đoạn văn bị đẩy lệch hẳn sang lề trái (lề trái/phải bất đối xứng rõ rệt).
3. Web Mobile `390px` Rankings: `.rank-row` dùng layout 4 cột ngang làm cột nội dung bị bóp thành dải chữ dọc hẹp (`colWidth < 180px`).
4. Android Compose Reader & Audio Player: thanh tiến độ đọc / thanh tua dùng M3 `LinearProgressIndicator` / `Slider` mặc định xuất hiện track dày kèm stop-dot thô kệch.
5. Android Compose filter/sleep-timer chips: nút 1 từ bị ép chiều rộng gãy dòng thành `"Of\nf"` (`chipHeight > 36px`).
6. Android Compose topbar: chữ thương hiệu bị cắt cụt thành `"NextA..."` do cụm icon hành động tranh chấp chiều ngang.
7. Mở khóa chương khi ví thiếu Coin (`HTTP 402 INSUFFICIENT_COINS`): chỉ báo lỗi rời rạc hoặc thiếu In-Reader Payment Wall cho phép chọn gói Coin/VIP và tự mở khóa chương ngay tại chỗ.

### Impact
Phá vỡ trải nghiệm đọc cốt lõi trên điện thoại `390px` (chiếm đa số lưu lượng người dùng), làm giao diện Android kém tinh xảo so với ứng dụng thương mại hàng đầu, và đánh mất trực tiếp điểm chuyển đổi doanh thu quan trọng nhất tại paywall mở khóa chương.

### Minimal reproduction
1. Mở Web App ở viewport `390×844` và đi lần lượt qua `Discover` $\rightarrow$ `Rankings` (quan sát `.rank-row` 4 cột bóp dọc) $\rightarrow$ `Story Detail` $\rightarrow$ `Reader` (quan sát title `V.. / C...` và `.para-block` lệch trái).
2. Mở chương trả phí khi số dư Coin bằng `0` và bấm mở khóa $\rightarrow$ Backend trả `HTTP 402 INSUFFICIENT_COINS` nhưng không bật In-Reader Recharge Sheet có gói Coin + VIP + Auto-Unlock.
3. Mở Android APK trên màn hình `360dp–412dp` $\rightarrow$ quan sát topbar `"NextA..."`, sleep-timer chip `"Of\nf"` và thanh M3 `LinearProgressIndicator`/`Slider` dày có stop-dot.

### Expected behavior
1. Mọi primary view trên Mobile `390px` (`Discover`, `Rankings`, `Story Detail`, `Reader`, `Paywall -> Payment Wall`) hiển thị sạch sẽ: tiêu đề Reader đọc rõ, `.para-block` 1 cột đối xứng lề ngang, `.rank-row` bố cục card hợp lý với cột nội dung `colWidth >= 180px`, mọi chip 1 từ không gãy dòng (`chipHeight <= 36px`).
2. Android Compose thay thế hoàn toàn M3 default `LinearProgressIndicator`/`Slider` bằng custom `Canvas` hairline bars (`2.dp` cho reading progress, `3.dp` + circular thumb cho audio scrubber), mọi chip đặt `maxLines = 1, softWrap = false`, topbar hiển thị trọn vẹn tên thương hiệu không cắt `"NextA..."`.
3. Khi gặp `HTTP 402 INSUFFICIENT_COINS`, cả Web và Android mở ngay **In-Reader Payment Wall (Recharge Sheet)** hiển thị 4 Coin Packs + lựa chọn VIP và tự động mở khóa (`Auto-Unlock`) chương đang chờ ngay sau khi thanh toán thành công.

### Actual behavior
Web Mobile `390px` vỡ bố cục ở `Rankings` & `Reader`; Android lộ thanh M3 dày có stop-dot, chip `"Of\nf"` và topbar `"NextA..."`; thiếu In-Reader Payment Wall khi hết coin.

### Root cause
CONFIRMED (FACT): (1) CSS desktop grid (`.para-block` 2 cột, `.rank-row` 4 cột, topbar nhiều cụm nút) không được refactor riêng cho breakpoint `<= 640px` và E2E trước đây chỉ kiểm tra tràn header ở màn hình `Discover` thay vì đo hình học từng view ở `390px`; (2) Android Compose tái dùng component M3 mặc định (tự vẽ track dày & stop-indicator từ M3 1.3+) và chia `Row` trọng số cố định không có `maxLines = 1, softWrap = false`; (3) Luồng unlock chương chưa gắn kết mã `HTTP 402 INSUFFICIENT_COINS` với modal/sheet nạp coin tại chỗ kèm state `pendingUnlockChapter`.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Chỉ kiểm tra `rect.right <= 390` cho header trên màn hình `Discover` | FAIL | Bỏ lọt hoàn toàn lỗi bóp cột ở `Rankings` (`.rank-row`), lỗi tiêu đề `V.. / C...` & lệch trái `.para-block` ở `Reader`, và thiếu luồng `Paywall -> Payment Wall`. |
| Chỉ chỉnh `height` trên M3 `LinearProgressIndicator` / `Slider` | FAIL | Material 3 vẫn render stop-dot và thumb padding mặc định, không đạt độ mảnh hairline `2.dp`/`3.dp` chuẩn app thương mại. |

### Resolution / Mitigation
1. Refactor responsive `<= 640px` trên Web: chuyển `.para-block` về 1 cột có lề trái/phải đối xứng, tái cấu trúc `.rank-row` khỏi grid 4 cột sang bố cục ngang gọn bảo đảm `colWidth >= 180px`, tinh giản Reader mobile topbar để tiêu đề hiển thị rõ không còn `V.. / C...`, và khóa `white-space: nowrap` cho mọi chip ngắn (`chipHeight <= 36px`).
2. Nâng cấp Android Compose: vẽ thanh tiến độ đọc (`2.dp`) và thanh tua audio (`3.dp` + thumb tròn) bằng custom `Canvas` không stop-dot; đặt `maxLines = 1, softWrap = false` + `LazyRow`/width đủ cho chip chống `"Of\nf"`; tối ưu mật độ nút topbar chống cắt `"NextA..."`.
3. Triển khai chuẩn **Frictionless In-Reader Coin Payment Wall & Retention Loop (`ACQ-20261126-010`)**: nối `HTTP 402 INSUFFICIENT_COINS` $\rightarrow$ In-Reader Recharge Sheet (4 Coin Packs + VIP alternative) $\rightarrow$ Auto-Unlock chương đang chờ.
4. Chuẩn hóa toàn bộ quy tắc thành Mục 8 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Verification
- Test/command: Playwright Mobile `390×844` multi-view geometry suite kiểm tra đủ 5 màn hình (`Discover`, `Rankings`, `Story Detail`, `Reader`, `Paywall -> Payment Wall`) kết hợp Android build + chụp ảnh thiết bị thật (`adb pull`) và `node scripts/verify.mjs`.
- Result: PASS — `colWidth >= 180px` trên mọi cột nội dung chính, `chipHeight <= 36px` (0 wrap đơn từ), lề ngang Reader đối xứng, Reader title không còn `V.. / C...`, Android `Canvas` hairline `2.dp`/`3.dp` sắc nét không `"Of\nf"`/`"NextA..."`, luồng `402 -> Payment Wall -> Auto-Unlock` chạy khép kín.
- Environment: Windows 11, Playwright Chromium (`390×844` & `1440×900`), Android Compose real device/emulator.
- Regression/negative test: Ép lại `.rank-row` 4 cột hoặc `.para-block` 2 cột ở `390px` $\rightarrow$ Playwright assertion `colWidth >= 180px` và symmetric margin lập tức báo FAIL; chặn Payment Wall khi trả `402` $\rightarrow$ E2E Paywall test báo FAIL.

### Prevention / Guardrail
* **Playwright Mobile `390px` Multi-View Mandatory Guardrail:** Bộ E2E BẮT BUỘC duyệt và assert ở viewport `390×844` trên **TẤT CẢ các primary views** (`Discover`, `Rankings`, `Story Detail`, `Reader`, `Paywall -> Payment Wall`), kiểm chứng:
  1. **Zero squeezed columns:** mọi cột nội dung chính (`.rank-row` info, card body, reader title) đạt `colWidth >= 180px` (không bóp thành dải dọc hay `V.. / C...`).
  2. **Zero single-word button/chip wraps:** mọi chip/nút ngắn đạt `chipHeight <= 36px` (chống `"Of\nf"`).
  3. **Symmetric Reader horizontal margins:** độ lệch lề trái/phải vùng chữ `.para-block`/`.reader-body` không vượt ngưỡng (`|leftMargin - rightMargin| <= 6px`, cấm 2-col comment gutter trên mobile).
  4. **In-Reader Payment Wall on `HTTP 402`:** bấm mở khóa chương khi thiếu coin phải mở ngay Recharge Sheet có 4 Coin Packs + VIP alternative và Auto-Unlock sau khi mua.
* **Android Native Hairline & Text Containment Guardrail:** Cấm dùng M3 default `LinearProgressIndicator` / `Slider` cho reading progress và audio scrubber; bắt buộc vẽ bằng `Canvas` hairline (`2.dp` / `3.dp`), mọi chip dùng `maxLines = 1, softWrap = false`, và chụp ảnh thật (`adb pull`) đối soát 0 cắt chữ topbar (`"NextA..."`).
* Ghi chuẩn vào `ACQ-20261126-010` trong [ACQUIREMENTS.md](ACQUIREMENTS.md) và Mục 8 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Links
- Task/Bug: NextAI Novel V2.8.0 Real-Device Mobile Responsive, Android Native Polish & In-Reader Payment Wall
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- PR/Commit: 1Company V2.8.0 Knowledge Base Update
- Related ERR-ID: `ERR-20261125-006`, `ERR-20261126-008`, `ERR-20261126-009`
- Related ACQ-ID: `ACQ-20261126-004`, `ACQ-20261126-009`, `ACQ-20261126-010`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-26 | agent-13-auditor | Recorded V2.8.0 real-device mobile 390px, Android Compose M3 hairline/text, and missing in-reader Payment Wall lessons with mandatory multi-view guardrails. |

---

## ERR-20261127-011 — Lỗi Bề Mặt Compose Mờ Đục (`alpha < 1f` + `shadowElevation`), Ô Xám `.clickable`, Nút Cố Định Đè Chữ, ANR Main-Thread (`BitmapFactory`/`loadSeedBundle`) & Thiếu Vòng Lặp Free-User Monetization/Retention

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `apps/android/` (Compose Payment Wall, Story Cards, Review CTA, `NovelLocalStore.kt`, `CoverBitmapCache`, Notification Scheduler, Smart Rating), `apps/web/` (Web-to-App Funnel, Stripe Checkout, `/privacy`, `/terms`, Sheen CTAs), `Backend/src/routes.ts`, `Backend/src/store.ts`
- Environment: Android Jetpack Compose (`360dp–412dp`, Material 3 / RenderNode), Web Desktop `1440×900` & Mobile `390×844`, Node.js v20 LTS Backend
- Version/Commit: NextAI Novel V2.8 $\rightarrow$ resolved & codified in 1Company V2.9.0
- First seen: 2026-11-27T00:30:00+07:00
- Last seen: 2026-11-27T02:10:00+07:00
- Resolved at: 2026-11-27T02:25:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `android-compose`, `opaque-surface`, `clean-click`, `button-truncation`, `anr-main-thread`, `dispatchers-io`, `rewarded-ad-ladder`, `push-reminders`, `stripe-checkout`, `legal-privacy-tos`, `smart-rating`

### Summary
Rà soát chuyên sâu chất lượng hiển thị Android Compose, hiệu năng Main-Thread và phễu tăng trưởng doanh thu bản V2.8 phát hiện 5 nhóm lỗi chí mạng ảnh hưởng trực tiếp tới thẩm mỹ ứng dụng, độ mượt chống ANR và tỷ lệ kiếm tiền từ nhóm người dùng miễn phí: (1) dùng `Surface` màu bán trong suốt (`alpha < 1f`) kết hợp `shadowElevation > 0.dp` tạo ra hình chữ nhật màu xám đục xấu xí bên trong thẻ Payment Wall đang chọn, (2) dùng `.clickable` thô không có `indication = null` hoặc không `.clip(RoundedCornerShape(...))` trước `.clickable` gây lớp phủ bấm hình vuông màu xám lem nhem trên card truyện & ảnh bìa, (3) nút hành động cố định chiều cao chứa đồng thời icon và chuỗi dài (`"✏ Write Review (+5 Coins)"`) gây cắt cụt dọc và đè chữ, (4) giải mã ảnh bìa JPEG (`BitmapFactory.decodeStream`) và parse JSON seed (`loadSeedBundle`) đồng bộ trên Main Thread gây giật khung hình và nguy cơ ANR, và (5) thiếu vòng lặp monetization/retention khép kín cho free-user (thang quảng cáo thưởng 10 bậc, xem quảng cáo nhân đôi `2×` điểm danh, lịch push 3 lần/ngày + nhắc đọc/nghe dang dở, phễu Web-to-App, thanh toán Web Stripe Checkout, trang Privacy Policy / Terms of Service và bộ định tuyến đánh giá thông minh 1–4★ góp ý nội bộ vs 5★ Play Store).

### Symptoms / Error signature
1. **Translucent `Surface` + `shadowElevation > 0.dp` muddy box:** Thẻ gói Coin đang chọn trong Payment Wall (`Surface(color = Accent.copy(alpha = 0.08f), shadowElevation = 2.dp)`) lộ mảng xám đục hình chữ nhật bên trong nền thẻ.
2. **Raw `.clickable` square grey overlay:** Khi chạm vào card truyện hoặc ảnh bìa bo góc, ripple mặc định vẽ ô vuông màu xám đè tràn khỏi bo góc (`Modifier.clickable { ... }` thiếu `indication = null` hoặc đặt trước `.clip(...)`).
3. **Fixed-height button collision:** Nút `"✏ Write Review (+5 Coins)"` (dùng ký tự emoji thô + copy quá dài trong chiều cao cố định) bị cắt nửa chữ theo chiều dọc hoặc tràn chồng lên icon.
4. **Main-Thread ANR / jank risk:** Gọi `BitmapFactory.decodeStream(...)` và `loadSeedBundle()` trực tiếp trong composition / `init` trên UI Thread làm khựng cuộn danh sách bìa và kéo dài thời gian cold-start (`Choreographer: Skipped frames` / rủi ro ANR `> 5s` trên máy cấu hình thấp).
5. **Incomplete free-user monetization & legal/rating loop:** Thiếu 10-tier rewarded ad ladder, thiếu nút `2×` check-in rewarded ad double, thiếu lịch nhắc push 3×/ngày + nhắc đọc/nghe dang dở, thiếu banner cài app Web-to-App, thiếu luồng Web Stripe Checkout, thiếu trang `/privacy` & `/terms`, và thiếu smart rating router tách riêng 1–4★ (form góp ý nội bộ) với 5★ (Play Store).

### Impact
Làm giao diện Android lộ khuyết điểm thị giác rõ rệt khi chạm hoặc chọn gói thanh toán, gây khựng/ANR trên thiết bị tầm trung, để thất thoát toàn bộ doanh thu quảng cáo/chuyển đổi từ 95%+ người dùng miễn phí, thiếu chứng từ pháp lý bắt buộc cho Google Play/Stripe/AdMob và tăng rủi ro bị đánh giá 1–3★ công khai trên Play Store.

### Minimal reproduction
1. Mở Android Payment Wall và chọn một Coin Pack có `Surface(color = Color.copy(alpha < 1f), shadowElevation = 2.dp)` $\rightarrow$ quan sát hình chữ nhật xám đục xuyên qua nền bán trong suốt.
2. Nhấn giữ một story card hoặc cover thumbnail có `.clickable` thô không clip bo góc $\rightarrow$ thấy mảng xám hình vuông cắt qua góc bo tròn.
3. Mở Story Detail xem nút `"✏ Write Review (+5 Coins)"` ở chiều rộng `360dp` $\rightarrow$ chữ bị ép/cắt dọc và dính sát icon.
4. Kiểm tra `NovelLocalStore.loadSeedBundle()` và hàm decode cover `BitmapFactory.decodeStream` $\rightarrow$ chạy trực tiếp trên Main Thread thay vì `withContext(Dispatchers.IO)`.
5. Rà soát Rewards / Web Header / Checkout / Footer / Profile $\rightarrow$ thiếu 10-tier rewarded ladder, 2× check-in double, lịch nhắc 3×/ngày, Web-to-App banner, Web Stripe checkout, `/privacy`, `/terms` và smart 1–4★ vs 5★ rating dialog.

### Expected behavior
1. Mọi Compose `Surface` có `shadowElevation > 0.dp` phải dùng màu nền **đục hoàn toàn (`alpha == 1f`)**; nếu cần nền tint nhẹ bán trong suốt thì khóa `shadowElevation = 0.dp` và nhấn viền bằng `BorderStroke`.
2. Mọi card truyện & ảnh bìa bo góc phải `.clip(RoundedCornerShape(...))` trước `.clickable(...)` hoặc dùng `clickable(interactionSource = ..., indication = null)` + hiệu ứng nhấn tinh gọn, 0 ô xám vuông lem góc.
3. Nút hành động dùng `heightIn(min = 44.dp)`, vector icon chuẩn (0 emoji `✏`), copy ngắn gọn (`"Write Review"`) kèm pill thưởng tách riêng (`"+5"`), đặt `maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis`.
4. Toàn bộ `BitmapFactory.decodeStream` (kèm LRU cache & `inSampleSize`) và `loadSeedBundle()` chạy bất đồng bộ trên `Dispatchers.IO` (`produceState` / `LaunchedEffect`), giải phóng hoàn toàn Main Thread.
5. Vòng lặp tăng trưởng V2.9.0 đầy đủ trên cả Backend, Web và Android: 10-tier rewarded ad ladder, 2× check-in ad double, 3×/ngày scheduled push + unfinished reading/audio reminders, Web-to-App install funnel, Web Stripe checkout, `/privacy` & `/terms`, glossy sheen CTAs và smart 1–4★ internal feedback vs 5★ Play Store rate routing.

### Actual behavior
Card Payment Wall lộ hộp xám đục; bấm card truyện hiện ô vuông xám; nút `"✏ Write Review (+5 Coins)"` cắt/đè chữ; decode JPEG và parse JSON seed chạy trên Main Thread; thiếu hoàn chỉnh vòng lặp kiếm tiền free-user, pháp lý và định tuyến đánh giá sao.

### Root cause
CONFIRMED (FACT):
1. Trong Android RenderNode/Compose, `shadowElevation > 0.dp` vẽ bóng đổ phía sau toàn bộ diện tích bề mặt; khi màu nền `Surface` có `alpha < 1f`, bóng xám bên dưới hắt xuyên qua nền tạo thành khối chữ nhật xám đục.
2. Modifier `.clickable` mặc định gắn `LocalIndication` trên toàn bộ hộp bao hình chữ nhật chưa clip; nếu không đặt `.clip(shape)` trước `.clickable` hoặc đặt `indication = null`, hiệu ứng ripple luôn tràn thành ô vuông xám.
3. Gộp cả icon, nhãn dài và chuỗi phần thưởng `(+5 Coins)` vào một nút chiều cao cứng làm thiếu không gian dọc/ngang ở màn hình `360dp`.
4. Gọi `assets.open(...).use { BitmapFactory.decodeStream(it) }` và `Gson().fromJson(...)` trong hàm đồng bộ trên UI thread tạo độ trễ blocking I/O trực tiếp trên Main Thread.
5. Bản V2.8 tập trung sửa Payment Wall trả phí (paying users) nhưng chưa chuẩn hóa vòng lặp tăng trưởng cho nhóm free-user, tuân thủ pháp lý Web/Play và phễu bảo vệ điểm đánh giá cửa hàng ứng dụng.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Giảm `shadowElevation` từ `4.dp` xuống `2.dp` nhưng vẫn giữ `color.copy(alpha = 0.08f)` trên `Surface` | FAIL | RenderNode vẫn vẽ bóng xám phía sau nền bán trong suốt nên khối xám đục bên trong thẻ vẫn hiện rõ. |
| Chỉ giảm cỡ chữ nút `"✏ Write Review (+5 Coins)"` trong hộp chiều cao cứng | FAIL | Vẫn vi phạm khả năng đọc (`< 11sp`), giữ emoji thô và vẫn vỡ dòng khi dịch ngôn ngữ dài hơn. |

### Resolution / Mitigation
1. **Opaque Elevated Surfaces:** Chuẩn hóa mọi thẻ chọn trong Payment Wall và elevated cards sang màu nền đục 100% (`alpha == 1f`, ví dụ `#FFF7F5` / `#FFFFFF`) hoặc đặt `shadowElevation = 0.dp` kết hợp `BorderStroke` sắc nét.
2. **Clean Clicks on Cards & Covers:** Áp dụng `.clip(RoundedCornerShape(...))` trước `.clickable(...)` hoặc `clickable(interactionSource = remember { MutableInteractionSource() }, indication = null)` trên toàn bộ story cards & cover thumbnails.
3. **Adaptive Action Buttons & Glossy Sheen CTAs:** Thay nút chiều cao cứng bằng `heightIn(min = 44.dp)`, bỏ emoji `✏`, rút gọn copy thành `"Write Review"` kèm badge `"+5"` riêng và áp dụng glossy sheen animation chuẩn trên các nút CTA chuyển đổi chính (Web CSS `transform` sweep 0 `transition: all` + Compose `drawWithContent`).
4. **ANR-Zero Async IO:** Chuyển 100% `BitmapFactory.decodeStream` (dùng `produceState` + `withContext(Dispatchers.IO)` + in-memory LRU cache) và `loadSeedBundle()` sang `Dispatchers.IO`.
5. **Complete V2.9.0 Growth, Monetization & Compliance Loop:** Triển khai đồng bộ 10-tier rewarded ad ladder, 2× check-in ad double, 3×/day scheduled push + unfinished reading/audio reminders, Web-to-App install banner/funnel, Web Stripe checkout (sandbox/test-safe, không hardcode secret), trang `/privacy` & `/terms`, và smart 1–4★ internal feedback vs 5★ Play Store rating router — chuẩn hóa thành `ACQ-20261127-011` và Mục 9 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Verification
- Test/command: `node scripts/verify.mjs`, Android Gradle `:app:testDebugUnitTest :app:assembleDebug` + kiểm tra tĩnh cấm `shadowElevation > 0.dp` đi kèm `alpha < 1f` và cấm `BitmapFactory.decodeStream`/`loadSeedBundle` trên Main Thread + Playwright E2E kiểm chứng 10-tier ad ladder, 2× check-in double, Web-to-App funnel, Web Stripe checkout, `/privacy`, `/terms` và smart 1–4★ vs 5★ rating router.
- Result: PASS — 0 mảng xám đục trong Payment Wall, 0 ô xám vuông khi chạm card/cover, 0 nút cắt/đè chữ, 100% cover decode & seed parse chạy trên `Dispatchers.IO`, toàn bộ luồng free-user monetization/legal/smart-rating hoạt động thông suốt và `verify.mjs` đạt 11/11 PASS.
- Environment: Windows 11, Node.js v20 LTS, JDK 17, Android Compose (`360dp–412dp`), Playwright Chromium (`1440×900` & `390×844`).
- Regression/negative test: Gắn lại `Surface(color = Accent.copy(alpha = 0.1f), shadowElevation = 2.dp)` hoặc gọi `BitmapFactory.decodeStream` trong `@Composable` không có `Dispatchers.IO` $\rightarrow$ bị chặn ngay ở bước code review & static/runtime audit theo `ACQ-20261127-011`.

### Prevention / Guardrail
* **Opaque Elevated Surface Guardrail:** Cấm tuyệt đối kết hợp `Surface` màu bán trong suốt (`alpha < 1f`) với `shadowElevation > 0.dp`; hoặc dùng nền đục 100% (`alpha == 1f`), hoặc đặt `shadowElevation = 0.dp` + `BorderStroke`.
* **Clean Click & Adaptive CTA Guardrail:** Mọi card/cover bắt buộc `.clip(shape)` trước `.clickable` hoặc dùng `indication = null`; mọi CTA có icon + thưởng dùng `heightIn(min = 44.dp)`, vector icon (0 emoji), copy ngắn + badge thưởng tách riêng.
* **ANR-Zero IO Guardrail:** 100% `BitmapFactory.decodeStream` và `loadSeedBundle` (JSON/file I/O) bắt buộc chạy trong `withContext(Dispatchers.IO)` — tuyệt đối không chặn UI thread.
* **V2.9.0 Growth & Legal Guardrail:** Mọi sản phẩm consumer Web + Android xuất xưởng phải tích hợp đầy đủ 10-tier rewarded ad ladder, 2× check-in ad double, 3×/day push + unfinished reading/audio reminders, Web-to-App funnel, Web Stripe checkout (khóa test/env, 0 secret hardcode), `/privacy` + `/terms` và smart 1–4★ vs 5★ rating router theo `ACQ-20261127-011` và Mục 9 trong [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md).

### Links
- Task/Bug: NextAI Novel V2.9.0 Free-User Monetization, Clean Compose Craft, ANR-Zero & Smart Rating
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md](PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- PR/Commit: 1Company V2.9.0 Knowledge Base Update
- Related ERR-ID: `ERR-20261125-006`, `ERR-20261126-008`, `ERR-20261126-010`
- Related ACQ-ID: `ACQ-20261126-004`, `ACQ-20261126-010`, `ACQ-20261127-011`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-27 | agent-13-auditor | Distilled V2.9.0 Compose translucent surface shadow, raw clickable overlay, fixed-height CTA truncation, Main-Thread IO ANR risk & free-user growth/legal/rating gaps into canonical memory. |

---

## ERR-20261127-012 — Prototype Studio Tràn Topbar `1440px`, Lẫn Ngôn Ngữ VI/EN, Flash/Intro 2 Rườm Rà, Hero CTA Lệch Đáy Bìa & Nguy Cơ Ghi Đè Layout User

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `prototype/nextai-visual-studio.html`, `Backend/data/ui_layout_override.json`, `apps/web/styles.css`, `apps/web/index.html`, `apps/web/app.js`, `apps/android/app/src/main/java/com/nextai/solution/novel/ui/screens/NextAiNovelScreens.kt`, `SplashAndIntroScreens.kt`, `core/i18n/AppLocalization.kt`, `NextAiNovelCoreTest.kt`
- Environment: Chromium `1440×900` & `360px` A07 Canvas, Web Desktop/Mobile, Android Compose v2.9.6 (`360dp`)
- Version/Commit: V2.9.5 (`0b8ae10`) → resolved across `a5fc322`, `5594c1b`, `fc1d522`, `288ab0c`, `9a014a4`
- First seen: 2026-11-27T11:20:00+07:00
- Last seen: 2026-11-27T20:10:00+07:00
- Resolved at: 2026-11-27T20:12:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `prototype-studio`, `topbar-overflow`, `i18n-consistency`, `flash-screen`, `intro-ux`, `hero-bottom-align`, `flexbox-stretch`, `compose-heightIn`, `non-destructive-state`

### Summary
Trong chuỗi xây dựng và tinh chỉnh V2.9.5 → V2.9.6 (Interactive Visual HTML Prototype Studio, Flash Screen, 2-step Intro và Spotlight Hero Card), phát sinh 5 lỗi bố cục & đồng bộ đa nền tảng: (1) `.topbar` của Prototype Studio lặp lại `#topScreenTabs` (đã có ở Left Sidebar) đẩy nút `#btnExport` và `#btnSaveServer` tràn ra ngoài mép phải `1440px`, (2) Prototype Studio bản đầu trộn lẫn tiếng Việt và tiếng Anh, để lộ thẻ debug trên Flash Screen (`Interactive Live Boot Loader & SDK Status`, `Splash Version`, `LIGHT EDITORIAL · DAYLIGHT PAPER`), để thẻ thừa `Live UI Preview` + nút `Back` thừa trên màn `Choose Language` và thiếu các màn hình Top/Rank, Short, Library, Tags, Full Audio, Store & Wallet, (3) Spotlight Hero Card đặt icon Play trong `Read Ch. 1` làm 2 nút `Read Ch. 1` + `+ Library` bị rớt xuống 2 hàng trên `360px`, đồng thời dùng `align-items: flex-start` khiến hàng nút bị treo lơ lửng phía trên đáy ảnh `Hero Book Cover`, (4) đổi copy nút `Choose Language` thành `Next` / `Tiếp theo` gây lệch assertion tại `NextAiNovelCoreTest.kt:912` và thiếu `import androidx.compose.foundation.layout.heightIn`, và (5) nguy cơ probe `DELETE /api/v1/prototype/layout` xóa mất chỉnh sửa người dùng đã lưu trong `Backend/data/ui_layout_override.json`.

### Symptoms / Error signature
1. Tại `1440×900`, `document.querySelector('.topbar').scrollWidth > 1440` và `#btnSaveServer.getBoundingClientRect().right > 1440`.
2. Trên màn hình Intro 2 & Flash Screen: tiêu đề dài dòng, lẫn tiếng Việt/Anh, thừa `spl-loader`/`spl-version`/`Live UI Preview` và thanh 2 nút `Intro 2 Sticky Bottom Action Row` (`Back` + `Get Started`) thay vì 1 nút `Next` duy nhất.
3. Trên Spotlight Hero Card (`360px`): `heroReadBtn.bottom < heroCover.bottom` (lơ lửng trên đáy bìa) hoặc `+ Library` xuống dòng 2.
4. Gradle báo `Unresolved reference 'heightIn'` và JUnit `NextAiNovelCoreTest.kt:912` fail do vẫn assert `"Start Reading"` / `"Bắt Đầu Đọc"`.

### Impact
Làm người dùng không thấy nút Export/Save trên màn hình laptop `1440px`, giao diện prototype thiếu đồng nhất khi chốt design với team, bố cục Spotlight Hero mất cân đối đường chân ảnh bìa, và có rủi ro mất dữ liệu layout đã kéo thả nếu chạy API reset phá hủy.

### Minimal reproduction
1. Mở `/prototype` ở `1440×900` với thanh `#topScreenTabs` đang hiển thị → kiểm tra `#btnSaveServer.getBoundingClientRect().right`.
2. Mở Spotlight Hero với `.hero-flex { align-items: flex-start }` và `Hero Book Cover` cao `162px` → đo `coverRect.bottom - readBtnRect.bottom`.
3. Chạy `:app:testDebugUnitTest` sau khi đổi `introStartReading` sang `"Next"` mà chưa cập nhật test.

### Expected behavior
1. `.topbar` có `overflowX == 0` tại `1440px` (`exportRight <= 1440` & `saveRight <= 1440`).
2. Toàn bộ 16 màn hình Prototype Studio đồng bộ 100% tiếng Anh (ngoại trừ tên bản địa trong danh sách 30 ngôn ngữ), Flash Screen chỉ gồm 1 khối sạch (Logo + tagline + 3 bìa quạt + thanh tải `3px`), Intro 2 tiêu đề ngắn gọn `Choose Language` (`Chọn ngôn ngữ`) và duy nhất 1 nút `Next` (`Tiếp theo`) rộng toàn phần.
3. `Read Ch. 1` (không icon Play) và `+ Library` nằm trên cùng 1 hàng `nowrap`, căn đáy bằng đúng đáy `Hero Book Cover` (`|coverBottom - readBottom| <= 1px`, `|coverBottom - saveBottom| <= 1px`) trên cả Studio, Web và Android.
4. Mọi nâng cấp schema `ui_layout_override.json` luôn merge không phá hủy, bảo toàn 100% chỉnh sửa đã lưu của người dùng.

### Actual behavior
Topbar bị đẩy tràn phải; Prototype Studio chỉ có 9 màn hình trộn ngôn ngữ và thừa block debug/preview/Back; nút Hero rớt dòng hoặc treo cao hơn đáy bìa; Gradle/JUnit fail trước khi đồng bộ import & assertion.

### Root cause
CONFIRMED (FACT):
1. Đặt trùng bộ chuyển màn hình ở cả Topbar lẫn Left Sidebar làm tổng chiều rộng vượt `1440px`.
2. Đổ trực tiếp widget chẩn đoán kỹ thuật lên màn Flash/Intro 2 thay vì giữ thiết kế tiêu dùng tối giản.
3. Container Hero dùng `align-items: flex-start` khiến cột nội dung chỉ cao bằng văn bản thay vì kéo giãn bằng chiều cao bìa (`162px`), nên nút không thể bám sát cạnh đáy bìa.
4. Quên cập nhật test string `NextAiNovelCoreTest.kt` và thiếu import `heightIn` khi đồng bộ sang Compose.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Thêm `margin-top` cứng (ví dụ `24px`) cho hàng nút Hero | FAIL | Khi user đổi cỡ chữ tiêu đề hoặc kéo chiều cao `Hero Book Cover` trong Studio, khoảng cách cứng bị lệch ngay lập tức thay vì luôn bằng đáy bìa. |

### Resolution / Mitigation
1. **Zero-Overflow Studio Topbar:** Ẩn `.topbar-screens-group` dưới `2120px` (vì đã có Left Sidebar 16 màn hình) và thu gọn phụ đề brand ở `<= 1480px` → `overflowX: 0`, `saveRight: 1428 <= 1440`.
2. **100% English 16-Screen Studio & Clean Flash/Intro 2:** Mở rộng đủ 16 màn hình đối chuẩn 32 ảnh tham chiếu (bổ sung `Rank`, `Short`, `Library`, `Tags`, `Audio Player`, `Store`, `Wallet`), bỏ sạch debug cards trên Flash & `Live UI Preview`/`Back` trên Intro 2, đồng bộ tiêu đề `Choose Language` (`Chọn ngôn ngữ`) + duy nhất nút `Next` (`Tiếp theo`) trên Studio, Web và Android.
3. **Pixel-Exact Hero Bottom Alignment:** Bỏ icon Play trên `Read Ch. 1`, khóa `flex-wrap: nowrap; gap: 6px`; trên Studio & Web dùng `align-items: stretch` cho khung Hero, `align-self: flex-start` cho ảnh bìa và `margin-top: auto` cho hàng nút; trên Android dùng `heightIn(min = 162.dp)` + `Arrangement.SpaceBetween` kèm `import androidx.compose.foundation.layout.heightIn`.
4. **Non-Destructive User Layout Merge & JUnit Sync:** Cập nhật `NextAiNovelCoreTest.kt` (`42/42` PASS) và bảo toàn nguyên vẹn override của user trong `Backend/data/ui_layout_override.json`.

### Verification
- Test/command: Playwright Chromium trên `http://127.0.0.1:5104/prototype` (`1440×900`) & Web (`1440×900` / `390×844`), Hallmark `sloplint.mjs`, Gradle `:app:testDebugUnitTest :app:assembleDebug`.
- Result: PASS — `16/16` màn hình Studio hiển thị 100% tiếng Anh với `64/64` ảnh thật load thành công, `0px` topbar overflow, `coverBottom == readBottom == saveBottom == 450px` (`0px` delta), Hallmark `0 FAIL / 0 WARN`, Android `42/42` JUnit PASS (`BUILD SUCCESSFUL`).
- Environment: Windows 11, Chromium Playwright, Node.js v20 LTS, JDK 17, Android Compose v2.9.6.
- Regression/negative test: Thay đổi chiều cao `Hero Book Cover` trong Inspector hoặc chạy lại trên `360px` → 2 nút `Read Ch. 1` & `+ Library` vẫn bám sát đáy bìa trên 1 hàng (`0px` lệch).

### Prevention / Guardrail
* **Zero Duplicate Nav in Topbar:** Không lặp lại danh sách tab đã có ở sidebar lên topbar ngang; luôn đo `rect.right <= viewportWidth` ở `1440px` cho mọi nút action bên phải.
* **Flex Stretch Bottom-Pin Pattern:** Muốn hàng nút luôn thẳng đáy ảnh bìa bất kể chiều cao bìa hay số dòng chữ, **bắt buộc** dùng `align-items: stretch` + `align-self: flex-start` (cover) + `margin-top: auto` (buttons) trên CSS và `heightIn(min = coverHeight)` + `Arrangement.SpaceBetween` trên Compose — cấm dùng `margin-top` số cứng.
* **Non-Destructive Layout Persistence:** Không chạy lệnh `DELETE /api/v1/prototype/layout` trong test trên dữ liệu thực; luôn merge bảo toàn override người dùng đã lưu.

### Links
- Task/Bug: NextAI Novel V2.9.5 & V2.9.6 Visual Prototype Studio, Flash/Intro 2 & Hero Bottom Alignment
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- PR/Commit: `0b8ae10`, `867040e`, `a5fc322`, `5594c1b`, `fc1d522`, `288ab0c`, `9a014a4`
- Related ERR-ID: `ERR-20261126-008`, `ERR-20261126-010`, `ERR-20261127-011`
- Related ACQ-ID: `ACQ-20261127-012`, `ACQ-20261127-013`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-27 | agent-13-auditor | Distilled V2.9.5–V2.9.6 Prototype Studio topbar overflow, 16-screen English sync, clean Flash/Intro 2, Hero 0px bottom-align pattern & non-destructive layout persistence. |

---

## ERR-20261127-013 — CMS `[OBJECT OBJECT]` Story Type Badge, Cắt Nút Delete, Bẫy Hallmark `sloplint.mjs` (Em-Dash / Gap `6px` / Chạy Gộp App) & Lỗi PowerShell `adb exec-out` UTF-16LE

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `apps/web/cms.js`, `apps/web/cms.html`, `apps/web/cms.css`, Hallmark `sloplint.mjs` workflow, PowerShell 5.1 ADB capture workflow
- Environment: Windows 11, PowerShell 5.1, Node.js v20 LTS, Chromium Playwright, Samsung Galaxy A07 (Android 16 Wireless ADB)
- Version/Commit: V2.9.6 (`e95e1ea`)
- First seen: 2026-11-27T14:00:00+07:00
- Last seen: 2026-11-27T15:50:00+07:00
- Resolved at: 2026-11-27T16:10:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `cms-table`, `object-object`, `hallmark-sloplint`, `4px-spacing`, `adb-wireless`, `powershell-utf16`

### Summary
Khi nâng cấp CMS M03/M04/M06 cho tính năng Content Language (`V2.9.6`) và kiểm thử thiết bị thật Samsung Galaxy A07 qua PowerShell 5.1, ghi nhận 4 lỗi kỹ thuật thực chiến: (1) hàm `getStoryTypeBadge(story)` ép chuỗi `String(story?.storyType)` khi trường `storyType` là object `{ id, code, name, badgeLabel }`, hiển thị `[OBJECT OBJECT]` trên bảng Stories, (2) thêm cột `Language` làm nhóm `.row-actions { flex-wrap: nowrap }` cắt mất nút `Delete` ở mép phải, (3) Hallmark `sloplint.mjs` báo lỗi Rule 19 do ký tự em-dash (`EN — English`) trong `<option>`, Rule 24b do `gap: 6px` lệch bội số `4px`, và báo lỗi giả Rule 56 khi truyền gộp cả 2 cặp SPA (`cms.html+cms.css` và `index.html+styles.css`) trong cùng 1 lệnh, (4) PowerShell 5.1 chuyển hướng `adb exec-out screencap -p > shot.png` sang UTF-16LE làm hỏng chữ ký file PNG, đồng thời phiên PowerShell mới tự ngắt kết nối wireless ADB.

### Symptoms / Error signature
1. Cột Type trong CMS M03 hiển thị chữ `[OBJECT OBJECT]` và nút `Delete` bị cắt mép phải bảng.
2. `sloplint.mjs` FAIL: Rule 19 (em-dash `—`), Rule 24b (`gap: 6px` not on 4px grid), và Rule 56 khi gom `.cms-topbar` + `.topbar` chung một lần quét.
3. Ảnh chụp bằng `adb exec-out screencap -p > shot.png` không mở được (header không phải `89 50 4E 47`) hoặc `adb devices` trả danh sách trống ở session mới.

### Impact
Làm hỏng giao diện quản trị CMS thật (lộ lỗi kiểu dữ liệu thô & không bấm được nút Xóa), làm lệch kết quả lint thiết kế và làm hỏng ảnh bằng chứng kiểm thử thiết bị thật.

### Minimal reproduction
1. Render bảng M03 Story Catalog với bản ghi có `storyType: { code: "novel", badgeLabel: "Novel" }` qua `String(story.storyType)`.
2. Đặt `<option>EN — English</option>` và `.row-actions { gap: 6px; flex-wrap: nowrap; }` rồi chạy `sloplint.mjs`.
3. Chạy `adb exec-out screencap -p > shot.png` trong Windows PowerShell 5.1.

### Expected behavior
1. Badge `storyType` hiển thị đúng `badgeLabel || name` (`Novel`, `Short`, `Audio`) và `.row-actions` tự xuống dòng gọn trong bảng (không cắt `Delete`).
2. Hallmark `sloplint.mjs` đạt `0 FAIL / 0 WARN` trên từng cặp ứng dụng độc lập (`index.html+styles.css` và `cms.html+cms.css`).
3. Ảnh chụp Android thật luôn là file PNG binary nguyên vẹn (`89 50 4E 47`) lấy qua `adb shell screencap -p /sdcard/shot.png` + `adb pull`.

### Actual behavior
CMS hiển thị `[OBJECT OBJECT]` và cắt nút `Delete`; `sloplint.mjs` báo FAIL; file ảnh chụp qua `>` trong PowerShell bị hỏng mã hóa.

### Root cause
CONFIRMED (FACT):
1. Không kiểm tra `typeof story.storyType === "object"` trước khi convert sang string; bảng thêm cột nhưng `.row-actions` vẫn khóa `nowrap`.
2. Chèn ký tự em-dash `—` trong label dropdown và giá trị `6px` ngoài thang `4px`; truyền gộp 2 app tách biệt vào cùng 1 lần chạy linter khiến linter tính cộng dồn header.
3. PowerShell 5.1 luôn re-encode mọi luồng redirection `>` thành text UTF-16LE thay vì giữ nguyên raw binary bytes.

### Failed attempts
| Attempt | Result | Why it failed |
|---|---|---|
| Chạy `node sloplint.mjs index.html styles.css cms.html cms.css` trong 1 lệnh | FAIL | Trộn 2 ứng dụng riêng biệt làm bộ đếm Rule 56 hiểu nhầm 1 trang có 2 topbar. |
| Dùng `adb exec-out screencap -p > out.png` trên PowerShell 5.1 | FAIL | PowerShell 5.1 ép đổi luồng nhị phân sang UTF-16LE phá nát header PNG. |

### Resolution / Mitigation
1. **Type-Safe CMS Badge & Wrapped Row Actions:** Sửa `getStoryTypeBadge()` ưu tiên `story.storyType.badgeLabel || story.storyType.name || story.storyType.code`; đổi `.row-actions` sang `flex-wrap: wrap; max-width: 200px; gap: var(--space-2);`.
2. **Clean Hallmark Compliance:** Đổi `EN — English` thành `EN (English)`, dùng chuẩn 4px scale (`var(--space-2)` = `8px`), và luôn chạy `sloplint.mjs` tách riêng từng cặp app (`index.html + styles.css` riêng, `cms.html + cms.css` riêng).
3. **Binary-Safe Wireless ADB Capture:** Luôn mở đầu lệnh thiết bị bằng `& adb start-server; Start-Sleep 1; & adb connect <ip:port>` và chụp ảnh bằng 2 bước `adb shell screencap -p /sdcard/shot.png` + `adb pull /sdcard/shot.png <localPath>` (tuyệt đối không dùng `exec-out >`).

### Verification
- Test/command: Playwright kiểm tra CMS `/cms` (`56_cms_v296_content_language.png`), Hallmark `sloplint.mjs` chạy riêng từng cặp Web & CMS, và `adb shell screencap` + `adb pull` trên Samsung Galaxy A07 thật.
- Result: PASS — 0 `[OBJECT OBJECT]`, nút `Delete` hiển thị đủ không bị cắt, Hallmark `0 FAIL / 0 WARN` trên cả Web lẫn CMS, ảnh chụp Galaxy A07 đọc rõ 100% (`CRASH=0 ANR=0`).
- Environment: Windows 11, PowerShell 5.1, Node.js v20 LTS, Samsung Galaxy A07 (Android 16).
- Regression/negative test: Chạy lại `sloplint.mjs` từng cặp sau chỉnh sửa và kiểm tra `storyType` dạng object lẫn string đều render đúng nhãn.

### Prevention / Guardrail
* **CMS Safe Object Formatter:** Mọi field có thể là object lồng nhau (`storyType`, `category`, `author`) phải có helper trích xuất `val?.badgeLabel || val?.name || val?.code || String(val)` — không bao giờ gọi `String(obj)` trực tiếp.
* **Per-App Hallmark Lint & 4px Grid:** Luôn chạy `sloplint.mjs` theo từng cặp HTML+CSS của từng app riêng; cấm em-dash `—` trong UI copy/option và giữ mọi khoảng cách đúng thang `4px`.
* **No Binary `>` in PowerShell 5.1:** Mọi lệnh chụp màn hình Android trên Windows bắt buộc dùng `adb shell screencap -p /sdcard/... && adb pull`.

### Links
- Task/Bug: NextAI Novel V2.9.6 CMS Content Language, Hallmark Lint & Galaxy A07 Verification
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md), [Docs/Design/DESIGN_SYSTEM.md](Docs/Design/DESIGN_SYSTEM.md)
- PR/Commit: `e95e1ea`, `9a014a4`
- Related ERR-ID: `ERR-20261125-006`, `ERR-20261126-009`
- Related ACQ-ID: `ACQ-20261126-006`, `ACQ-20261127-013`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-27 | agent-13-auditor | Distilled CMS object badge interpolation, row-actions clipping, per-app Hallmark lint rules & PowerShell 5.1 ADB binary capture rules. |

---

## ERR-20261128-014 — Android Splash Coverflow Treo Placeholder Do `awaitAll()`, Badge `#1` Đè `"Free"` Trên Rank & Trôi `transport_id` Wireless ADB

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `apps/android/.../ui/screens/SplashAndIntroScreens.kt`, `MainAppScaffold.kt`, `StudioParityScreens.kt`, `NovelViewModel.kt`, `apps/web/styles.css`
- Environment: Samsung Galaxy A07 (`SM_A075F`, `720×1600`), Samsung Galaxy A50s (`SM_A507FN`, `1080×2340`), Jetpack Compose, Windows PowerShell Wireless ADB
- Version/Commit: V2.9.6 (`33e4daa`, `7d4440b`) → resolved in V2.9.7 (`969c636`)
- First seen: 2026-11-27T22:55:00+07:00
- Last seen: 2026-11-27T23:05:00+07:00
- Resolved at: 2026-11-27T23:09:33+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `android-compose`, `coverflow`, `bitmap-decode`, `rgb-565`, `badge-overlap`, `hallmark-css`, `wireless-adb`

### Summary
Khi ghép trọn 16 màn hình Prototype Studio vào bản Android Compose (`969c636`) kèm Flash Coverflow trượt phải-sang-trái hiển thị 4–5 bìa sát mép màn hình, soi ảnh thật trên Galaxy A07 phát hiện 4 lỗi thực chiến: (1) `SplashCoverCoverflowCarousel` dùng `produceState` + `.awaitAll()` trên toàn bộ 8 ảnh JPEG ~1MB trong lúc cold-start đang chạy song song `MobileAds.initialize` + `loadSeedBundle()` làm cả 5 bìa đang hiển thị kẹt ở placeholder hồng (`87_a07_splash_all5_covers.png`), (2) `StudioRankedCompactRow` đặt badge xếp hạng `#1` ở góc trên-trái đè trực tiếp lên badge `"Free"` mặc định của `EditorialBookCover` (`76_a07_rank.png`), (3) `.splash-coverflow` trên Web dùng `#000000` trong `mask-image` và `margin-left: -34px` bị Hallmark `sloplint.mjs` gắn cờ, và (4) hardcode `adb -t 1` bị lỗi trên Windows mỗi khi ADB daemon khởi động lại và gán `transport_id` động qua mDNS.

### Symptoms / Error signature
1. `87_a07_splash_all5_covers.png`: Tại `28%` (`Loading AdMob Test SDK...`), cả 5 bìa sách ở Splash chỉ hiện nền gradient rỗng thay vì ảnh bìa thật.
2. `76_a07_rank.png`: Ô `#1` vàng đè lên nhãn `"Free"` xanh ở góc trên-trái ảnh bìa bảng xếp hạng.
3. `sloplint.mjs` cảnh báo raw hex `#000000` và negative margin trên `.splash-coverflow`.
4. `adb.exe: no device with transport id '1'` khi chạy giữa các phiên PowerShell mới.

### Root cause
CONFIRMED (FACT):
1. `.awaitAll()` chặn không cho `loadedCovers` cập nhật bất kỳ ảnh nào cho tới khi ảnh thứ 8 chậm nhất giải mã xong; đồng thời decode `ARGB_8888` tốn gấp đôi RAM/băng thông GPU so với `RGB_565` trên JPEG không alpha.
2. `EditorialBookCover` luôn vẽ corner badge `"Free"`/`"AI"` mà chưa có cờ tắt khi dùng trong ngữ cảnh thẻ đã có Rank badge ở cùng góc.
3. Chưa dùng CSS token `var(--ink-primary)` và `inset: 0; margin: auto;` cho phần tử định tâm Coverflow.
4. Wireless ADB mDNS gán lại `transport_id` mỗi lần `adb start-server` chạy trong phiên shell mới.

### Resolution / Mitigation
1. **Priority Non-Blocking Splash Coverflow (`RGB_565`):** Thêm `inPreferredConfig = Bitmap.Config.RGB_565` + `SPLASH_COVER_ASSETS` vào `CoverBitmapCache`; khởi chạy pre-warm ngay trong `NovelViewModel.init` trên `Dispatchers.IO`; thay `produceState` + `.awaitAll()` bằng `mutableStateMapOf<String, ImageBitmap>()` + `LaunchedEffect(Unit)` gọi từng `launch { CoverBitmapCache.loadAsync(...) }` (an toàn SnapshotStateMap trên Main) theo đúng thứ tự ưu tiên 5 bìa thấy trước (`cover_02`, `cover_01`, `cover_03`, `cover_08`, `cover_04`...).
2. **Clean Rank Badge Separation:** Thêm tham số `showCornerBadge: Boolean = true` cho `EditorialBookCover` và truyền `showCornerBadge = false` trong `StudioRankedCompactRow`.
3. **Hallmark CSS Cleanliness:** Thay `#000000` bằng `var(--ink-primary)` và thay negative `margin-left` bằng `inset: 0; margin: auto;` → `0 FAIL / 0 WARN`.
4. **Dynamic Multi-Device Wireless ADB:** Luôn chạy `adb start-server` + chờ mDNS settle (`2–4s`) rồi parse động `transport_id:(\d+)` theo `model:SM_A075F` / `model:SM_A507FN` từ `adb devices -l`.

### Verification
- Test/command: `E:\ProgramFile\gradle-8.9\bin\gradle.bat :app:testDebugUnitTest :app:assembleDebug --no-daemon`, cài đặt lên cả Galaxy A07 (`SM_A075F`) & Galaxy A50s (`SM_A507FN`), chụp & soi trực tiếp `88_a07_splash_t1.png`, `89_a07_splash_t2.png`, `84_a07_rank_clean.png`, và chạy `1company-orchestrate.mjs audit-gates`.
- Result: PASS — Cả 5 bìa Splash hiển thị sắc nét và trượt mượt R→L ngay từ `28%`, `#1` Rank sạch không đè `"Free"`, `CRASH_ANR_LINES=0`, `14/14` Hard Gates `VERIFIED_AND_ACCEPTED`.
- Environment: Windows 11, Gradle 8.9, JDK 17, Samsung Galaxy A07 & Galaxy A50s.

### Prevention / Guardrail
* **Never `awaitAll()` on Splash/Above-the-Fold Bitmaps:** Mọi carousel/lưới ảnh màn đầu phải pre-warm sớm trên `Dispatchers.IO` với `RGB_565` cho JPEG đục và cập nhật từng ảnh ngay khi xong vào `mutableStateMapOf` trên Main.
* **Mutual-Exclusion Corner Badges:** Mọi component bìa sách dùng lại cho bảng xếp hạng phải có tham số `showCornerBadge` để tắt badge góc khi thẻ cha đã gắn số thứ hạng `#1..#N`.
* **Dynamic ADB `transport_id`:** Không bao giờ hardcode `-t 1` trên Wireless ADB; luôn phân tích `adb devices -l` theo model máy.

### Links
- Task/Bug: NextAI Novel V2.9.7 Android 16-Screen Studio Parity (`969c636`)
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- PR/Commit: `fb8029b`, `33e4daa`, `7d4440b`, `969c636`
- Related ERR-ID: `ERR-20261127-011`, `ERR-20261127-013`
- Related ACQ-ID: `ACQ-20261128-014`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-28 | agent-13-auditor | Distilled Android Splash Coverflow non-blocking `RGB_565` preload, Rank badge collision fix & dynamic wireless ADB resolution. |

---

## ERR-20261128-015 — Bẫy Chính Sách & Chất Lượng Ảnh Google Play Store (AdMob Test Banner, Bìa Bên Thứ 3, Thanh Hệ Thống, PNG RGBA 32-Bit & Lệch Brand/Typo)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `store-assets/google-play-drama-novel/build_google_play_3sets.mjs`, `POLICY_COMPLIANCE_REPORT.md`, `preview-3-sets.html`
- Environment: Samsung Galaxy A50s (`1080×2340`), Gemini Banana (`image-generator`), Playwright Chromium, Python Pillow 13.0
- Version/Commit: V2.9.7 — Drama Novel Google Play 3-Set Store Creative Suite
- First seen: 2026-11-28T07:34:50+07:00
- Last seen: 2026-11-28T07:53:00+07:00
- Resolved at: 2026-11-28T07:57:44+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `google-play-policy`, `aso`, `store-assets`, `gemini-banana`, `playwright`, `pillow`, `rgb-24bit`, `screenshot-hygiene`

### Summary
Khi sản xuất 3 bộ ảnh chuẩn Google Play Store cho **Drama Novel** (`48` file PNG gồm Icon `512×512`, Cover `1024×500`, Mobile `1080×1920`, Tablet 10" `1920×1080` và Tablet 7" `1215×2160`), rà soát trực quan ảnh chụp thật và bản render đầu tiên phát hiện 5 bẫy có thể khiến Google Play từ chối hoặc giảm mạnh tỷ lệ chuyển đổi: (1) ảnh chụp trực tiếp trên app chưa bật VIP để lộ `"AdMob Test Banner · 3940256099942544"` / `"Nice job! This is a 468x60 test ad"`, icon thông báo bên thứ 3 (Messenger/TikTok), thanh điều hướng 3 nút Samsung và tay cầm Samsung Edge Panel (`x=0..14`), (2) một số mục Rank/Short chứa bìa truyện bản quyền bên thứ 3/bán thân nam (`Born Into Ruin`, `Tempting My Mafia Wife`, `Stalked by the Shortstop`) và TopBar hiển thị `"NextAI Novel"` lệch với tên listing `"Drama Novel"`, (3) Playwright xuất mặc định PNG 32-bit RGBA trong khi Play Console quy định **24-bit RGB không alpha** cho Cover & Screenshots (còn Icon `512×512` là 32-bit RGBA `≤ 1,024 KB`), (4) script ESM `.mjs` nằm ngoài `E:\1COMPANY` không tìm thấy `playwright` qua `import`, và (5) bản render đầu có Cover Bộ 3 bị rớt `"Drama / Novel"` xuống 2 dòng (`Libre Baskerville 58px`), nền hộp hài hòa brand Discover lệch `#FAF9F6` so với `#FFFFFF` của TopBar thật, từ lẻ cuối dòng (orphan word) trên subtitle, và status bar Sepia không khớp màu `#EDE3CF`.

### Symptoms / Error signature
1. `75_a07_discover.png`, `84_a07_rank_clean.png`, `77_a07_short.png` lộ `AdMob Test Banner`, icon TikTok/Messenger và bìa bên thứ 3.
2. `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'playwright'` khi chạy `.mjs` trong `E:\Decompiler\...`.
3. `set-3-warm-parchment/cover-1024x500.png` rớt 2 dòng; `01-discover` lộ hộp màu `#FAF9F6` nhạt trên nền `#FFFFFF`; các ảnh xuất thô từ Playwright mang kênh alpha `RGBA`.

### Root cause
CONFIRMED (FACT):
1. Chụp màn hình ở trạng thái free-user test mode chưa kích hoạt VIP và chưa lọc bỏ sách import bên thứ 3 trước khi chụp Store listing.
2. Node ESM giải quyết module theo cây thư mục cha của file script thay vì thư mục làm việc `E:\1COMPANY`.
3. Playwright `page.screenshot({ type: 'png' })` luôn ghi 32-bit RGBA và font chữ rộng như `Libre Baskerville` cần cỡ riêng + `white-space: nowrap` / `text-wrap: balance`.

### Resolution / Mitigation
1. **Clean VIP Full HD+ Capture Hygiene:** Kích hoạt VIP trên app đang chạy trên Galaxy A50s (`1080×2340`) trước khi chụp để **0 banner AdMob Test**; chỉ dùng truyện có bìa 100% nguyên bản Banana AI; cắt chính xác cửa sổ Compose (`y=84..2130`), xóa sạch dải Samsung Edge Panel (`x=0..16`) bằng cột pixel liền kề, và hài hòa TopBar Discover về **`Drama Novel`** trên nền chuẩn `#FFFFFF`.
2. **Dual-Engine Banana + Vector Typography:** Tạo 100% artwork Icon & Cover background **không chữ** bằng **Gemini Banana** (`image-generator`), sau đó dựng chữ sắc nét bằng Playwright Chromium (`createRequire('E:/1COMPANY/package.json')`) với `white-space: nowrap`, `text-wrap: balance`, ngắt dòng cân đối và màu status bar riêng theo từng màn (`#FFFFFF`, `#141418`, `#EDE3CF`).
3. **Automated Pillow 48/48 Play Console Spec Gate:** Chuyển toàn bộ Cover & Screenshots sang **24-bit RGB (no alpha)** + `optimize=True`, kiểm định tự động đủ `48/48` file (Icon `512×512` RGBA `≤ 1,024 KB`; Cover `1024×500`, Mobile `1080×1920`, Tablet 10" `1920×1080`, Tablet 7" `1215×2160` RGB `≤ 8 MB`) và rà soát trực quan lại bằng `read_file`.

### Verification
- Test/command: `node store-assets/google-play-drama-novel/build_google_play_3sets.mjs` + trình kiểm định Python Pillow trên cả 48 file PNG + soi trực tiếp 15 ảnh đại diện qua `read_file`.
- Result: PASS — `TOTAL_ASSETS_VERIFIED=48`, `GOOGLE_PLAY_SPECS_CHECK=100%_PASS`, 0 test ad banner, 0 bìa bản quyền bên thứ 3, 0 từ khóa cấm Policy, 0 lỗi rớt chữ/lệch màu TopBar.
- Environment: Windows 11, Samsung Galaxy A50s (`1080×2340`), Gemini Banana, Node.js v20, Playwright Chromium, Python Pillow 13.0.

### Prevention / Guardrail
* **Zero Test-Mode Leaks in Store Assets:** Mọi ảnh chụp app phục vụ Google Play bắt buộc ẩn hoàn toàn banner quảng cáo test (bật VIP/tắt test slot), xóa thông báo hệ thống & Edge handle, chỉ dùng artwork gốc và không bao giờ bịa tính năng hoặc dùng từ cấm (`#1`, `Best`, `Free`, `Download Now`, sao giả).
* **Mandatory 24-bit RGB Strip & Visual Re-Audit:** Mọi Cover/Screenshot xuất từ Playwright bắt buộc chạy bước Pillow `.convert('RGB')` kèm kiểm tra kích thước + soi trực quan ảnh cuối bằng `read_file` trước khi bàn giao.

### Links
- Task/Bug: Drama Novel Google Play 3-Set Store Listing Creative Suite
- Files/Tests: [ACQUIREMENTS.md](ACQUIREMENTS.md), [Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md](Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md)
- PR/Commit: V2.9.7 Store Listing & Memory Update
- Related ERR-ID: `ERR-20261124-003`, `ERR-20261127-013`
- Related ACQ-ID: `ACQ-20261128-015`

### Update history
| Time | Agent | Change |
|---|---|---|
| 2026-11-28 | agent-13-auditor | Distilled Google Play Store real-screenshot hygiene, 24-bit RGB validation & Gemini Banana + Playwright typography pipeline traps. |


---

## ERR-20261202-017 — Ảnh Thumbnail Bìa Truyện Bị Mờ Trên Android (`inSampleSize = 4` + `RGB_565` + Nén Kép `360×540`) & Chữ Giải Thích / Nhãn Kỹ Thuật Thừa Trên UI Thương Mại

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `apps/android/.../MainAppScaffold.kt` (`CoverBitmapCache`, `EditorialBookCover`), `SplashAndIntroScreens.kt`, `DetailAndReaderScreens.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `scripts/build_android_preloaded_bundle.py`
- Environment: Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`, `300 dpi`), Jetpack Compose
- Version/Commit: Drama Novel V3.1 $\rightarrow$ RESOLVED in V3.2 (`2026-12-02`)
- First seen: 2026-12-02T17:30:00+07:00
- Last seen: 2026-12-02T17:35:00+07:00
- Resolved at: 2026-12-02T18:10:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `android`, `bitmap`, `inSampleSize`, `ARGB_8888`, `FilterQuality`, `thumbnail-blur`, `commercial-ux`, `copy-hygiene`

### Summary
Khi kiểm tra trực tiếp trên máy thật Samsung Galaxy A07 (`SM-A075F`), Chủ tịch Tony phát hiện 2 lỗi trải nghiệm thương mại nghiêm trọng: (1) ảnh bìa thumbnail trong lưới 3 cột, danh sách và trình phát Audio bị mờ/bể nét rõ rệt dù ảnh gốc `600×900` rất sắc nét, và (2) nhiều màn hình còn dính đoạn văn giải thích thừa hoặc nhãn kỹ thuật/dev (`"100% thu âm người thật · Phát mượt chuẩn HLS .m3u8"`, `"HLS · R2 · EN"`, `"HLS…"`, `"Offline TTS"`, `"Sandbox verified checkout"`, `"AES-256-GCM"`, `"Server Verified"`, `"Fast Pass available"`, mô tả onboarding/settings dài dòng).

### Root cause
CONFIRMED (FACT):
1. **Nén kép & hạ phân giải 44.4 lần (Blurry Thumbnails):** `scripts/build_android_preloaded_bundle.py` thu nhỏ ảnh master `600×900` xuống `360×540 q78` (nén JPEG lần 2), sau đó `CoverBitmapCache.loadAsync` trong `MainAppScaffold.kt:2213` lại hardcode **`inSampleSize = 4`** kèm **`Bitmap.Config.RGB_565`**, bóp nát bìa sách xuống còn **`90 × 135` pixel (12,150 px, 16-bit)** rồi kéo giãn lên tới `450 px` trên màn hình 300 dpi! Ngoài ra các lệnh `Image(bitmap = ...)` chưa đặt `filterQuality = FilterQuality.High`.
2. **Dư thừa chữ giải thích / thuật ngữ kỹ thuật:** Nhiều banner giới thiệu tính năng, phụ đề onboarding/modal/settings và badge giao thức (`HLS · R2`, `Sandbox`, `AES-256-GCM`) từ giai đoạn dựng kỹ thuật còn sót lại trên giao diện người dùng cuối.

### Resolution / Mitigation
1. **Zero-Double-Compression Native `600×900` HD Cover Pipeline:**
   - Cập nhật `scripts/build_android_preloaded_bundle.py` copy nguyên bản `shutil.copy2` cả `996` ảnh bìa gốc `600×900` vào `assets/covers/bundle/` (0 thu nhỏ, 0 nén JPEG lại lần 2; tổng APK mới chỉ **`186.32 MB`**, thấp hơn rất nhiều giới hạn `< 500 MB`).
   - Nâng cấp `CoverBitmapCache` trong `MainAppScaffold.kt`: đọc kích thước trước (`inJustDecodeBounds = true`), giải mã **`inSampleSize = 1`** cho toàn bộ bìa `<= 1000px` (`600×900` = **540,000 px, nét hơn 44.4×** so với `90×135`), dùng **`Bitmap.Config.ARGB_8888`** 32-bit, nâng LRU cache lên **`64 MB`** (`sizeOf = w*h*4/1024`), và thêm **`filterQuality = FilterQuality.High`** trên mọi `Image(bitmap = ...)` (`EditorialBookCover`, `BundledCoverArtwork`, `SplashCoverCoverflowCarousel`, Hero backdrop).
2. **Commercial Copy Hygiene (Xóa sạch chữ giải thích & nhãn kỹ thuật):**
   - Gỡ bỏ banner giải thích dài trên trang Sách Nói, gỡ tagline Splash, gỡ phụ đề onboarding/language picker/settings, gỡ badge kỹ thuật `HLS · R2` / `HLS…` / `Offline TTS` khỏi Audio Player & Mini Player, gỡ `"Sandbox verified checkout"`, `"AES-256-GCM"`, `"Server Verified"`, `"Fast Pass available"`, mô tả dài tại Rewards/Store/Paywall/Rating/Empty states.

### Verification
- Test/command: `python scripts/build_android_preloaded_bundle.py` (`996` bìa HD, `151.81 MB` assets), `build_apk.ps1` (`49/49` JUnit PASS, APK `186.32 MB`), cài đặt & chạy tự động trên Samsung Galaxy A07 (`192.168.1.6:5555`) + soi trực tiếp ảnh chụp thực tế (`m_02_discover_en.png`, `m_03_swipe_audiobooks.png`, `m_06_real_voice_player.png`, `m_08_locked_paywall.png`, `m_14_discover_vi.png`, `m_15_vi_sach_noi.png`, `m_17_text_only_detail.png`).
- Result: PASS — Ảnh bìa sắc nét 100% ở mọi kích thước (lưới 3 cột, chi tiết truyện, Audio Player full screen), 0 chữ giải thích/nhãn kỹ thuật thừa, server coin unlock chuẩn `160 → 145`, `CRASH=0 ANR=0`.

### Prevention / Guardrail
* **Never Hardcode `inSampleSize = 4` on Already-Sized Book Covers:** Luôn kiểm tra `inJustDecodeBounds` trước; bìa `<= 1000px` giải mã `inSampleSize = 1`, `ARGB_8888`, `FilterQuality.High`, tuyệt đối không double-compress JPEG khi ngân sách APK còn rộng.
* **Commercial UI Copy Gate:** Cấm lộ thuật ngữ giao thức/dev (`HLS`, `R2`, `Sandbox`, `AES-256-GCM`, `Server Verified`, `Offline TTS`) và câu giải thích dài > 1 dòng trên UI consumer.

---

## ERR-20261202-018 — 9 Lỗi UX Thương Mại & Rác Intro/Outro Kênh Trong Văn Bản + Audio (Đếm Đoạn Dày, Nút Mất Chữ Theme Tối, Tràn Snackbar Reader, Badge Che Bìa, Form Rate Hẹp, Audio Không Tự Chuyển Chương, Toast Thừa)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `AudiobookTtsEngine.kt`, `NextAiAdManager.kt`, `NextAiTheme.kt`, `NovelModels.kt`, `NovelViewModel.kt`, `DetailAndReaderScreens.kt`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `scripts/clean_channel_intros_v33.py`, `Backend/data/catalog_1000.json`, `Backend/public/cdn/audio/youtube/**/*.m4a`
- Environment: Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`), Jetpack Compose, Live Backend `:5104`
- Version/Commit: Drama Novel V3.2 $\rightarrow$ RESOLVED in V3.3 (`2026-12-02`)
- First seen: 2026-12-02T18:15:00+07:00
- Last seen: 2026-12-02T18:20:00+07:00
- Resolved at: 2026-12-02T19:07:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `android`, `dark-theme-contrast`, `word-count-ads`, `snackbar-insets`, `rate-dialog`, `cover-badges`, `audio-autoplay`, `silent-toasts`, `ffmpeg-audio-clean`, `content-hygiene`

### Summary
Qua phiên kiểm thử nghiệm thu trực tiếp của Chủ tịch Tony trên máy thật Samsung A07 (bản V3.2), phát hiện 9 lỗi ảnh hưởng trực tiếp tới cảm giác thương mại hoàn thiện: (1) phát xong audio 1 chương chưa khóa nhưng player dừng lại không tự nối sang chương tiếp theo, (2) chèn Native Ads theo số đoạn (`% 3 == 2`) và gắn icon comment lên mọi đoạn văn làm các truyện nhiều dòng ngắn như *Frozen Haven* (`206` từ / `14` đoạn) bị dày đặc ads và icon comment, (3) tiêu đề Sách Nói/Xem tất cả hiển thị số tổng `(285)`/`(231)` tạo cảm giác kho nội dung bị giới hạn, (4) `SmartRateAppDialog` dùng M3 `AlertDialog` mặc định bị hẹp, bo góc quá to và mất cân đối nút/chữ, (5) chuyển sang Theme Tối (`Night Dark`/`Crimson Dark`/`Reader Night`) làm hàng loạt nút/chip/giá coin hardcode màu nền sáng (`CoinAmberSoft`, `EditorialCrimsonSoft`, `0xFFFFFBF0`, `0xFFECFDF5`) hoặc chữ tối (`CoinAmberInk` `#92400E`) bị chìm mất chữ, (6) `Scaffold` đặt `contentWindowInsets = WindowInsets(0)` khiến `SnackbarHost` khi tặng quà cuối chương ở Reader toàn màn hình bị trượt xuống dưới thanh điều hướng Android, (7) badge `END` hộp cam & nút tai nghe tròn xanh trên lưới ảnh nhỏ che mất artwork bìa, (8) các thao tác đã rõ kết quả trực quan (đổi ngôn ngữ, lưu tủ sách, bookmark, bật/tắt auto-unlock, đổi sleep timer) vẫn bật thông báo snackbar gây phiền, và (9) dữ liệu truyện YouTube còn dính lời chào/giới thiệu kênh (`"Chào mừng bạn đến với Vả Mặt Audio..."`, `"Bạn đang nghe truyện tại Âu/ZoZo Audio, kênh chính thức duy nhất..."`, `"Dreamscape Media LLC"`) trong cả văn bản lẫn file âm thanh `.m4a`.

### Root cause
CONFIRMED (FACT):
1. `AudiobookTtsEngine` chưa bắn callback `onChapterCompleted` về `NovelViewModel` để kiểm tra chương kế tiếp.
2. `AdPlacementPolicy` dùng chỉ số đoạn văn (`paragraphIndex % 3`) thay vì đếm từ thực tế (`wordCount`).
3. `MainAppScaffold` đặt `contentWindowInsets = WindowInsets(0)` nhưng không gắn `navigationBarsPadding()` cho `SnackbarHost` khi vào màn hình Reader toàn màn hình (không có `bottomBar`).
4. 6 file màn hình Compose dùng trực tiếp hằng màu light-only (`CoinAmberSoft/Ink`, `EditorialCrimsonSoft/Hover`, `SuccessEmeraldSoft/Ink`) và `OutlinedButton` không chỉ định `contentColor` cho Dark Mode.
5. Dữ liệu crawl/Whisper từ audiobook YouTube giữ nguyên đoạn mở kênh 8–35 giây đầu `ch_01` và đoạn kêu gọi like/share/bản quyền cuối chương cuối.

### Resolution / Mitigation
1. **Seamless Audio Auto-Play:** Thêm `onChapterCompleted` vào `AudiobookTtsEngine` + hàm thuần `AudioPlayerMath.findNextUnlockedPlayableChapter(...)` + nối `audioAutoAdvanceIfUnlocked()` trong `NovelViewModel` (tự động phát tiếp chương chưa khóa có audio thật, dừng gọn tại chương khóa paywall).
2. **Word-Count Native Ads & Comment Spacing:** Bổ sung `AdPlacementPolicy.computeInChapterNativeAdIndices()` (**2.500 từ/ad**), `shouldShowEndOfChapterNativeAdByWords()` (`>= 400` từ), và `computeCommentBubbleIndices()` (cách nhau **≥300 từ**); áp dụng trực tiếp vào `ReaderScreen`.
3. **Remove Limiting Catalog Counts:** Gỡ bỏ hoàn toàn `(231)`, `(285)`, `(24 / 516)`, `Matching Stories (N)` khỏi `DiscoverAndCatalogScreens.kt` & `StudioParityScreens.kt`.
4. **Wide Edge-to-Edge `SmartRateAppDialog`:** Chuyển sang `Dialog(DialogProperties(usePlatformDefaultWidth = false))` kéo rộng `padding(horizontal = 12.dp)`, bo góc sắc `14.dp`, thanh 5 sao đều rộng, lưới nút 2×2 full-width cân đối và tương thích 100% Dark Mode.
5. **Global Dark-Theme Adaptive Semantic Palette + 4 Rich Author Gifts:** Thêm bộ helper `adaptiveAmber*/adaptiveEmerald*/adaptiveCrimson*` trong `NextAiTheme.kt`, thay thế trên cả 6 file màn hình Compose; bổ sung `AuthorGiftType.CAKE (50c)` thành bộ 4 quà đa sắc trên Canvas (`Coffee 10c`, `Rose 30c`, `Cake 50c`, `Crown 100c`).
6. **Bounded Reader Snackbar:** Bọc `SnackbarHost` trong `Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 14.dp, vertical = 10.dp))` + rút gọn thông báo quà tặng còn `"Sent Cake (-50c)"`.
7. **Minimalist White Cover Micro-Badges:** Thay hộp cam `END` & vòng tròn tai nghe trên `EditorialBookCover` bằng chữ trắng `END` mảnh có đổ bóng mềm + icon tai nghe trắng `11.dp` mảnh (có đổ bóng nhẹ, 0 nền đặc).
8. **Silent Routine Actions:** Gỡ bỏ toàn bộ toast/snackbar không cần thiết cho đổi ngôn ngữ UI/nội dung, yêu thích, bookmark, auto-unlock, tắt/bật nhắc nhở thường, đổi sleep timer và sync thành công.
9. **Surgical Text + Audio Channel Intro/Outro Cleaning:** Viết và chạy `scripts/clean_channel_intros_v33.py` + bộ lọc bản quyền `Dreamscape Media`: làm sạch **271 truyện văn bản** trong `catalog_1000.json` và dùng timestamp `.srt` chính xác tới mili-giây + `ffmpeg` (`afade=in/out`, AAC 96k `+faststart`) cắt chính xác **429 file `.m4a`** (`0` lỗi), cập nhật `audioDurationSec`, rebuild `nextai_catalog_preloaded.json.gz` và khởi động lại `Drama-Novel-Backend-5104`.

### Verification
- Test/command: `build_apk.ps1` (100% JUnit PASS gồm các test mới cho auto-play, 2500-word ads, 300-word comment spacing, 4 quà tặng; APK `203.74 MB < 500 MB`), kiểm tra live HTTP `:5104` cho `yt_vi_7d852f7dc0` (*Trà Xanh Đắc Tội...*) và `yt_vi_2708bd5f8f` (*Nữ Sát Thủ Và Trùm Mafia...*) xác nhận `hasJunk=false`, chạy E2E thật trên Samsung Galaxy A07 (`192.168.1.6:5555`) và soi trực quan 13 ảnh chụp màn hình qua `read_file`.
- Result: PASS 100% — `all_4_gifts_visible=true`, `cake_snackbar_bounds=[52,1436,668,1470]` (nằm trọn trên nav bar), `home_zero_audiobook_counts=true`, `silent_language_switch_no_toast=true`, `switched_to_night_dark=true`, `CRASH=0 ANR=0`.

### Prevention / Guardrail
* **Never Hardcode Light-Only Semantic Tokens in Compose Screens:** Luôn dùng `adaptiveAmber*/adaptiveEmerald*/adaptiveCrimson*` từ `NextAiTheme.kt` và khai báo rõ `contentColor` cho `OutlinedButton` để bảo đảm đạt chuẩn tương phản AAA ở cả Light, Sepia, Night Dark và Crimson Dark.
* **Word-Count Spacing Over Paragraph-Count Spacing:** Mọi mật độ quảng cáo và micro-icon trong trình đọc bắt buộc tính theo **số từ tích lũy** (`2.500` từ / Native Ad, `>= 300` từ / Comment bubble), không dùng `paragraphIndex % N`.
* **Mandatory Channel Intro/Outro Scrub (Text + Audio) on Ingest:** Mọi truyện/audiobook nhập từ nguồn bên ngoài phải chạy bộ lọc intro/outro theo mẫu + cắt audio theo `.srt` trước khi đóng gói vào catalog production.

### Links
- Related ACQ-ID: `ACQ-20261202-018`
- Files/Tests: `NextAiTheme.kt`, `NextAiAdManager.kt`, `AudiobookTtsEngine.kt`, `NovelViewModel.kt`, `DetailAndReaderScreens.kt`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `scripts/clean_channel_intros_v33.py`, `HlsAudioPlayerTest.kt`, `NextAiNovelCoreTest.kt`

---

## ERR-20261203-019 — Lặp Tiêu Đề `"Chapter 1: Chương 1:"`, Tiêu Đề Cắt Câu Đầu Chương, Ngắt Dấu Chấm Giữa Câu / Tách Tên Nhân Vật, Lỗi Chính Tả ASR, Watermark Ẩn Toàn DB, Cỡ Chữ Tiêu Đề Chương Quá To & Cache Cũ `nextai_store.json`

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `apps/web/app.js`, `apps/web/styles.css`, `Backend/src/routes.ts`, `DetailAndReaderScreens.kt`, `scripts/rebuild_clean_text_yt11.py`, `scripts/clean_entire_db_v35.py`, `Backend/data/catalog_1000.json`, `Backend/data/catalog_shards/*.json`, `Backend/data/nextai_store.json`
- Environment: Web Reader Desktop (`1280px`/`1440px`) & Mobile (`390px`), Android Compose, Live Backend `:5104` (`1.079` truyện / `26.008` chương)
- Version/Commit: Drama Novel V3.5 $\rightarrow$ RESOLVED in V3.5.1 (`2026-12-03`)
- First seen: 2026-12-03T09:35:00+07:00
- Last seen: 2026-12-03T10:20:00+07:00
- Resolved at: 2026-12-03T10:25:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `vietnamese-nlp`, `asr-cleanup`, `chapter-titles`, `proper-names`, `reader-typography`, `nextai-store-shadowing`, `watermark-scrubbing`

### Summary
Qua phiên duyệt thực tế của Chủ tịch Tony trên 3 đường dẫn truyện trực tiếp (`doi-em-thay-nhe`, `nghich-canh-doi-em`, `bi-mat-trong-dem-tan-hon`), phát hiện 7 lỗi biên tập & hiển thị cốt lõi ảnh hưởng tới chất lượng xuất bản thương mại: (1) tiêu đề hiển thị lặp song ngữ `"Chapter 1: Chương 1: ..."` trên truyện tiếng Việt, (2) tiêu đề chương lấy trực tiếp câu mở đầu bị cắt dở (`"Khí Mạnh Hùng quay người lại trên"`) thay vì tiêu đề ngắn gọn phản ánh nội dung chương, (3) bộ gom đoạn cũ không nhận dấu chấm đi kèm ngoặc đóng `."` nên cắt cứng ở mốc 28 từ gây ra `3.077` lỗi `,.` và dấu chấm đứt giữa câu/tên (`"nhà. Mày."`, `"sốc không. Thể"`, `"Khí. Mạnh Hùng"`), (4) lỗi chính tả/đồng âm YouTube ASR & trôi tên nhân vật giữa các chương (`sàn đấu bỏ tót`, `bẩm dập`, `uống nước trè`, `kim khắc. Kẻ giàu có`, `tử tốn`, `Mạnh Hùng` bị trôi thành `Mạnh Hưng`, `Tô Noãn` → `Tô Noã`), (5) kho cũ `catalog_1000.json` còn sót `34` chương dính watermark chèn giữa câu (`Râu Dâu Audio`, `Dâu Dâu Audio`, `MC Kim Thành`), (6) cỡ chữ tiêu đề chương trên Web Reader (`.reader-article h2 { font-size: var(--text-2xl) }` ~`30px`) và Android (`+4.5sp`) quá to so với chữ đọc `18px`, và (7) tệp lưu runtime `Backend/data/nextai_store.json` giữ bản sao chương cũ của các truyện từng thao tác review/CMS, che mất bản văn bản đã sửa mới trong `catalog_shards/*.json`.

### Root cause
CONFIRMED (FACT):
1. `ingest_yt_batch_11ch.py` lưu sẵn `"Chương X: "` vào `chapter.title` và copy 7–9 từ đầu chương làm tiêu đề; đồng thời `app.js`, SSR `routes.ts` và Android `DetailAndReaderScreens.kt` nối cứng `"Chapter X: "` không kiểm tra ngôn ngữ `vi`.
2. `cues_to_clean_paragraphs()` kiểm tra `w[-1] in ".!?…"` nên bỏ sót mọi câu thoại kết bằng `."` / `?"` / `!"`, kéo tràn bộ đếm 28 từ và chèn dấu chấm cưỡng bức giữa câu.
3. Khi chỉ cập nhật `reviewStatus` trên một truyện, `store.persist()` ghi cả bản sao story+chapters vào `Backend/data/nextai_store.json`; lần khởi động sau `hydrateDemoCatalog()` bỏ qua shard tĩnh cho ID đã tồn tại trong `nextai_store.json`.

### Resolution / Mitigation
1. **Localized Zero-Duplicate Chapter Headings & Balanced Reader Typography:** Thêm `stripChapterNumPrefix()` + `formatChapterHeading()` trên Web (`app.js`), SSR (`routes.ts`) và Android (`DetailAndReaderScreens.kt`); hạ cỡ tiêu đề chương xuống `clamp(1.16rem, 1.7vw, 1.3rem)` (`20.8px` vs `18px` body trên Web) và `bodyFontSp + 2.2f` trên Android.
2. **Native-Sentence Preservation & Quote-Parity Formatter:** Viết `scripts/rebuild_clean_text_yt11.py` biên dịch lại toàn bộ `871` chương từ `cues.json` cache — giữ nguyên 100% câu hoàn chỉnh có dấu của 31/33 bộ, nối biên chương đúng cuối câu và cân bằng khoảng trắng mở/đóng ngoặc kép theo tính chẵn lẻ.
3. **Full-DB Editorial Polisher (`scripts/clean_entire_db_v35.py`):** Chạy đồng loạt trên đủ **5 nguồn DB (`1.049` truyện gốc / `25.853` chương)**: (a) quét sạch `34` watermark ẩn (`Dâu Dâu Audio`, `Râu Dâu Audio`, `MC Kim Thành`) → `0` quảng cáo toàn DB, (b) đồng bộ **`3.500` tên nhân vật/địa danh** theo tên chuẩn chiếm ưu thế trong từng bộ (âm không dấu trùng tỷ lệ `>= 4:1`, gom sạch `Mạnh Hưng → Mạnh Hùng`), (c) nối **`6.358` dấu chấm tách tên/đứt câu** (`Khí. Mạnh Hùng`, `như. Lưu Bị`...) + sửa hơn 40 lỗi chính tả/ngữ cảnh ASR (`cái mác kẻ giàu có`, `từ tốn`, `sàn đấu bò tót`, `bầm dập`, `uống nước chè`, `size XXL`, `chó dại`, `Tô Noãn Noãn`...), và (d) phân bổ tiêu đề chương ngắn gọn 3–7 từ theo thuật toán **Global Best-Match + Genre-Gated** phản ánh đúng nội dung trọng tâm chương.
4. **Runtime Store Cache Sync:** Bảo toàn `reviewStatus`/`reviewNote` vào shard rồi dọn bản sao chương cũ của truyện tĩnh trong `Backend/data/nextai_store.json` trước khi restart `Drama-Novel-Backend-5104`.

### Verification
- Test/command: Playwright live trên `http://192.168.1.18:5104/en/novel/doi-em-thay-nhe-3ea161/chapter-1`, `nghich-canh-doi-em-c26984/chapter-1`, `bi-mat-trong-dem-tan-hon-c6605d/chapter-5`, soi ảnh thật qua `read_file`.
- Result: PASS — `h2FontSize = 20.8px` vs `pFontSize = 18px`, `0` lặp `Chapter 1: Chương 1:`, `0` watermark/promo toàn DB (`25.853` chương), `0` `,.`, tên `Mạnh Hùng` thống nhất 100%, câu thoại hoàn chỉnh đúng ngữ nghĩa và tiêu đề chương ngắn gọn đúng nội dung.

### Prevention / Guardrail
* **Never Hard-Cut Sentences by Word Count on Punctuated ASR:** Khi phụ đề đã có mật độ dấu câu `< 48` từ/dấu, cấm cắt cưỡng bức theo số từ và bắt buộc kiểm tra dấu kết câu kèm ngoặc đóng `[.!?…]["”’')]*$`.
* **Never Copy Opening Prose as Chapter Title:** Mọi tiêu đề chương phải được sinh từ nội dung toàn chương (3–7 từ, không chứa `Chương N:`, không lấy câu đầu chương), sử dụng phân bổ Global Best-Match có khóa thể loại.
* **Always Check `nextai_store.json` When Updating Static Shards:** Trước khi nghiệm thu cập nhật hàng loạt trong `catalog_1000.json` / `catalog_shards/*.json`, luôn đồng bộ `reviewStatus` vào shard và xóa bản sao chương cũ của truyện tĩnh trong `Backend/data/nextai_store.json`, sau đó xác minh trực tiếp trên trình duyệt thật.

### Links
- Related ACQ-ID: `ACQ-20261203-021`
- Files/Tests: `apps/web/app.js`, `apps/web/styles.css`, `Backend/src/routes.ts`, `DetailAndReaderScreens.kt`, `scripts/rebuild_clean_text_yt11.py`, `scripts/clean_entire_db_v35.py`

---

## ERR-20261203-020 — 8 Lỗi Mobile UX & Đồng Bộ Ngôn Ngữ V3.6 Trên Samsung A07 (Dùng Chung Hero Banner, Tràn Mép & Lẫn Thể Loại Khám Phá, Thanh Gạch Ngang M3 Trên 8 Popup, Ký Tự `>` Thô, Thiếu Đổi Ngôn Ngữ App Trong Hồ Sơ & Sót Tiếng Anh, Tìm Kiếm Không Dấu & Chưa Khóa Dọc)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `AndroidManifest.xml`, `MainActivity.kt`, `NovelModels.kt`, `AppLocalization.kt`, `NovelLocalStore.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `SplashAndIntroScreens.kt`
- Environment: Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`, density `300`), Jetpack Compose Material 3
- Version/Commit: Drama Novel V3.5.1 $\rightarrow$ RESOLVED in V3.6 (`2026-12-03`)
- First seen: 2026-12-03T11:30:00+07:00
- Last seen: 2026-12-03T12:42:00+07:00
- Resolved at: 2026-12-03T12:55:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `android-compose`, `modal-bottom-sheet-drag-handle`, `per-menu-hero-banner`, `discover-3x2-grid`, `vietnamese-i18n-sync`, `diacritic-search`, `portrait-lock`, `sleek-chevron`

### Summary
Qua phiên kiểm thử thực tế của Chủ tịch Tony và 2 vòng soi trực quan ảnh chụp trên máy thật Samsung Galaxy A07 (`720×1600`), phát hiện 8 lỗi UX/hiển thị cần xử lý triệt để: (1) tất cả các Menu đều dùng chung 1 tập Hero Banner thay vì mỗi Menu có Hero Banner riêng ít nhất 7 truyện, và trên thẻ banner tổng hợp, dải chấm trang đè sát đáy ảnh bìa phải; (2) mục Khám Phá có hàng `LazyRow` bị cắt nửa thẻ tràn mép phải màn hình `360dp`, số lượng truyện trên kệ thiếu cân đối, và tab `Ngôn Tình` bị lẫn 6 truyện top Discover (`Người Sói`/`Tổng Tài`) do lọc `categoryIds.contains(pageCatId)` ngang hàng với `primaryCategoryId`; (3) toàn bộ 8 `ModalBottomSheet` (Cài Đặt, Thông Báo, Ngôn Ngữ, Thể Loại, Hiển Thị Đọc `Aa`, Danh Sách Chương, Nạp Xu) hiện mặc định thanh gạch ngang xám ở đỉnh (`BottomSheetDefaults.DragHandle()`) gây thừa khoảng trống và thiếu tinh tế; (4) các liên kết xem thêm dùng ký tự ASCII thô `>` (`More >`, `Details >`, `>`) lệch trục, kém thẩm mỹ; (5) mục Hồ Sơ thiếu hàng chọn **Ngôn Ngữ Ứng Dụng**, đồng thời khi bật tiếng Việt vẫn còn sót tiếng Anh ở `Tags` (kèm lỗi thẻ cuối bị che bởi thanh 3 nút Android), `Cài Đặt` (chip theme thứ 4 `Crimson Dark` bị cắt mép phải + dòng `Gợi ý đọc tiếp` tiếng Anh), `Hộp Thư Thông Báo`, thanh `Continue Reading` nổi lộ truyện tiếng Anh khi xem tiếng Việt, chân trang Reader (`Ch. 1 / 20 · ~3 min left · Book 1%`) và popup `Aa` / `Chapters` / `Payment Wall`; (6) tìm kiếm tiếng Việt không dấu (`"Tan Hon"`) trả `0` kết quả; (7) màn Chi Tiết Truyện bị trống đáy dưới nút `Đọc Miễn Phí` khi Mini Audio Player bật do `navigationBarsPadding()` bị cộng 2 lần; và (8) chưa khóa cứng hướng màn hình dọc khi người dùng xoay ngang điện thoại.

### Root cause
CONFIRMED (FACT):
1. `HeroBannerCatalog.resolveSlides()` cũ chỉ trả tập `6` plate cố định theo ngôn ngữ, không sinh thêm slide riêng cho từng `pageCategoryId` và không nâng ảnh bìa cao hơn dải chấm trang trên thẻ editorial tổng hợp.
2. Material 3 `ModalBottomSheet` mặc định truyền `dragHandle = { BottomSheetDefaults.DragHandle() }` và chiếm ~32dp trên đỉnh mỗi popup nếu không truyền tường minh `dragHandle = null`.
3. `DiscoverScreen` dùng `LazyRow` cố định `142dp`/`284dp` khiến mép phải màn `360dp` bị cắt dở thẻ, và `pageFiltered` không ưu tiên `primaryCategoryId == pageCatId` trước thẻ phụ `categoryIds`.
4. `AppLocalization.kt` chưa có helper dịch tập trung cho tên thể loại, tên giao diện, nhắc nhở chưa đọc (`DailyReminderPolicy`), thông báo mặc định (`NovelLocalStore`), thẻ Tags và bảng `Aa` / `Payment Wall`.
5. `MainActivity` không khai báo `android:screenOrientation="portrait"` trong `AndroidManifest.xml` cũng như `ActivityInfo.SCREEN_ORIENTATION_PORTRAIT` khi khởi tạo.

### Resolution / Mitigation
1. **Per-Menu Hero Banners (`>= 7` Truyện Riêng Mỗi Menu):** Mở rộng `HeroBannerCatalog.resolveSlides(..., targetCount = 7)` trong `NovelModels.kt` và `HeroBannerSlideCarousel` trong `StudioParityScreens.kt` (nâng bìa `80×114dp` lệch trên `bottom = 22.dp` tách sạch 100% khỏi dải 7 chấm trang), đồng thời bổ sung Hero Banner riêng cho tab `Truyện Ngắn` trong `DiscoverAndCatalogScreens.kt`.
2. **Discover Cân Đối 3×2 Zero-Overflow & Chuẩn Thể Loại Chính:** Chuyển toàn bộ kệ Khám Phá (`Tuyển Chọn Nổi Bật`, `Sách Nói`, 12 kệ thể loại, `Hoàn Thành`) và `Truyện Ngắn Mới` sang lưới full-width cân đối **3 cột × 2 hàng (`6` truyện)** (`Modifier.weight(1f)`), nâng `TopRankedHotCarousel` sang `HorizontalPager` 2 trang khớp toàn chiều rộng (`#1–#3`, `#4–#6`), và ưu tiên tuyệt đối `primaryCategoryId == pageCatId` trước thẻ phụ trong `pageFiltered`.
3. **Bỏ Thanh Gạch Ngang Đầu Toàn Bộ 8 Popup (`dragHandle = null`):** Đặt `dragHandle = null`, `top = 12.dp` và kéo Tiêu đề + nút `X` gọn sát đỉnh trên đủ `8/8` `ModalBottomSheet` (`DetailAndReaderScreens.kt`, `MainAppScaffold.kt`, `RewardsStoreAndExtrasScreens.kt`, `SplashAndIntroScreens.kt`).
4. **Thay Toàn Bộ Ký Tự `>` Bằng Vector Chevron Cân Đối:** Xây dựng `SleekChevronRight` (`Icons.AutoMirrored.Filled.KeyboardArrowRight`) và `SectionActionLink` thay thế 100% `More >`, `Details >`, `View >`, `>` trên toàn app.
5. **Hồ Sơ Có Chọn Ngôn Ngữ Ứng Dụng & Đồng Bộ 100% Tiếng Việt:** Thêm hàng `Ngôn Ngữ Ứng Dụng` ngay trong `ProfileScreen` (mở `WorldLanguagePickerSheet`), xây dựng `LocalizedUiLabels` trong `AppLocalization.kt` (dịch đủ 12 thể loại, trạng thái, giao diện dùng `FlowRow` không cắt chip thứ 4, `Tags` kèm `.navigationBarsPadding()`, `Hộp Thư Thông Báo` + nhắc nhở thông minh, chân trang Reader, popup `Aa`, `Danh Sách Chương`, bình luận đoạn và `CoinPaymentWallSheet`), đồng thời lọc thanh nổi `Continue Reading` khớp `contentLanguage` đang chọn.
6. **Tìm Kiếm Không Dấu, Khít Đáy MiniPlayer & Khóa Cứng Dọc:** Bổ sung `foldSearchText()` (`Normalizer.Form.NFD` + `đ → d`), áp dụng `navigationBarsPadding()` có điều kiện (`!audio.isVisible`) trong `StoryDetailScreen`, và khóa cứng màn hình dọc 2 lớp (`AndroidManifest.xml` `android:screenOrientation="portrait"` + `MainActivity.kt` `requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT`).

### Verification
- Test/command: `build_apk.ps1` (`:app:testDebugUnitTest :app:assembleDebug --no-daemon`, gồm unit test mới `heroBannerCatalogProvidesAtLeastSevenUniqueSlidesPerMenuInFullCatalog`), `adb install -r app-debug.apk` (`205.56 MB`), chạy tự động `python scripts/qa_v36_samsung_a07.py` trên Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`) và soi trực quan toàn bộ **17 ảnh chụp thật** qua `read_file`.
- Result: PASS **6/6** nhóm kiểm thử tự động (`V36-01..V36-06`), `crashes=0`, `raw_gt_chevron=False`, `app_lang_row=True`, `settings_vi=True`, `tags_vi=True`, `Ngôn Tình` hiển thị 6/6 truyện thuần Ngôn Tình, dải 7 chấm trang tách sạch khỏi ảnh bìa banner, `0` thanh gạch ngang trên toàn bộ popup, `0` chuỗi tiếng Anh thừa trên toàn bộ màn VI, và khóa dọc giữ nguyên `720×1600` ngay cả khi kích `user_rotation=1`.

### Prevention / Guardrail
* **Always Set `dragHandle = null` on Editorial `ModalBottomSheet`:** Mọi popup dạng bottom sheet trên Android Compose phải tắt thanh gạch mặc định của M3 (`dragHandle = null`) và đặt hàng Tiêu đề + nút `X` gọn ở `top = 12.dp`.
* **Never Mix Secondary `categoryIds` Ahead of `primaryCategoryId` on Genre Tabs:** Tab thể loại phải luôn ưu tiên truyện có `primaryCategoryId == pageCatId` trước để tránh các thẻ phụ phổ biến (`cat_romance`) làm mọi menu bị trùng lặp top Discover.
* **No Raw ASCII `>` Chevrons & Mandatory Real-Device Screenshot Inspection for i18n:** Luôn dùng `SleekChevronRight` / `SectionActionLink` và soi trực quan ảnh chụp thật ở chế độ `VI` trên đủ các popup (Cài Đặt, Thông Báo, `Aa`, Tags, Reader footer) trước khi chốt bàn giao.

### Links
- Related ACQ-ID: `ACQ-20261203-022`
- Files/Tests: `AndroidManifest.xml`, `MainActivity.kt`, `NovelModels.kt`, `AppLocalization.kt`, `NovelLocalStore.kt`, `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `RewardsStoreAndExtrasScreens.kt`, `SplashAndIntroScreens.kt`, `NextAiNovelCoreTest.kt`, `scripts/qa_v36_samsung_a07.py`

---

## ERR-20261203-021 — 5 Lỗi Tinh Chỉnh Compose Thực Tế Khi Nâng Cấp V3.7 Trên Samsung A07 (M3 `Surface` Nuốt Click Ngoài, Snackbar & RewardsScreen Chạm Thanh 3 Nút Android, Cắt Nhãn `"1 lu"`, Chạm Badge `+50%` Trên `Nạp Xu`, Lẫn Truyện Anh Trong `Độc Giả Cũng Yêu Thích`)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `RewardsStoreAndExtrasScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `NovelViewModel.kt`, `scripts/qa_v37_final_verify_a07.py`
- Environment: Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`, thanh điều hướng 3 nút Android), Jetpack Compose Material 3
- Version/Commit: Drama Novel V3.7-rc1 $\rightarrow$ RESOLVED in V3.7 (`2026-12-03`)
- First seen: 2026-12-03T16:30:00+07:00
- Last seen: 2026-12-03T16:58:00+07:00
- Resolved at: 2026-12-03T17:17:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `material3-surface-onclick`, `navigation-bars-padding`, `badge-overlap`, `cross-language-similar-stories`, `uiautomator-stale-xml`, `android-16`

### Summary
Trong 2 vòng kiểm thử thực tế trên Samsung Galaxy A07 cho bản V3.7 (học hỏi chuẩn thương mại Dreame), việc mở soi trực tiếp từng ảnh chụp PNG phát hiện 5 lỗi thật mà compile/unit-test không thể thấy: (1) dùng overload `Surface(...)` không có tham số `onClick` kèm `.cleanClickable` bên ngoài khiến Material 3 `Surface` chặn sự kiện chạm trên thẻ banner `Vòng Quay May Mắn` khi chạm vào phần chữ; (2) trên các màn hình không có thanh bottom bar (`Rewards`, `Store`, `Search`, `StoryDetail`), `SnackbarHost` và đáy `RewardsScreen` thiếu `.navigationBarsPadding()` nên toast và thẻ cuối bị thanh điều hướng 3 nút Android đè lên; (3) nhãn `"1 lượt FREE"` đặt cùng hàng với `"Vòng Quay May Mắn"` và nút `"Quay Ngay"` bị bóp thành `"1 lu"`, đồng thời toast điểm danh còn sót tiếng Anh `"+15 Bonus Coins claimed!"`; (4) badge nổi `+50%` trên nút `Nạp Xu` trong `ProfileScreen` lệch sát xuống chạm đỉnh chữ `"u"`; và (5) mục `Độc Giả Cũng Yêu Thích` trong `StoryDetailScreen` chưa lọc `story.resolvedContentLanguage()` khiến truyện Việt hiển thị 3 gợi ý truyện tiếng Anh cùng nhãn `"Support"` / `"Readers Also Loved"` chưa Việt hóa. Ngoài ra, trên Android 16, gọi `uiautomator dump` liên tiếp không xóa file XML cũ dẫn tới đọc nhầm cây UI cũ khi `UiAutomationService` báo bận.

### Root cause
CONFIRMED (FACT):
1. Trong Jetpack Compose Material 3, overload `Surface(modifier = ...)` không có `onClick` gắn nội bộ `.pointerInput(Unit) {}` và container semantics, có thể chặn/nuốt sự kiện click gắn trên modifier ngoài khi có nút con tương tác bên trong.
2. `MainAppScaffold` trước đó chỉ cộng `.navigationBarsPadding()` cho `snackbarHost` khi `isFullScreenDest` (Reader/AudioPlayer), bỏ sót các màn phụ không có bottom bar (`Rewards`, `Store`, `Search`, `Detail`), và `RewardsScreen` chưa cộng `.navigationBarsPadding()` như `StoreScreen`.
3. `similarStories` trong `StoryDetailScreen` lọc trực tiếp trên `state.stories` mà không đối chiếu `it.resolvedContentLanguage().equals(story.resolvedContentLanguage(), ignoreCase = true)`.

### Resolution / Mitigation
1. **Dùng `Surface(onClick = ...)` Chuẩn M3:** Chuyển `rewards_lucky_draw_banner`, `MetallicGoldVipCard`, Floating Spotlight Orb `HOT` và Floating Rewards Pill `+15 Xu` sang overload `Surface(onClick = ...)` để mọi điểm chạm trên card đều kích hoạt 100% tin cậy.
2. **Bảo Vệ Đáy Hệ Thống (`navigationBarsPadding`):** Bật `.navigationBarsPadding()` cho `SnackbarHost` trên mọi màn hình `!showHomeChrome && !hasNonHomeBottomContent` và trên `Column` gốc của `RewardsScreen`.
3. **Tinh Chỉnh Nhãn, Badge & 100% VI Toast:** Tách badge `"1 lượt FREE"` lên dòng riêng trên tiêu đề `Vòng Quay May Mắn`; tăng `padding(top = 11.dp)` cho nút `Nạp Xu` + `offset(x = (-2).dp, y = 0.dp)` cho badge `+50%` để tách sạch chữ; Việt hóa toàn bộ toast trong `claimDailyCheckIn()`, `buySandboxCoinPack()`, `activateSandboxVip()` của `NovelViewModel.kt`.
4. **Lọc Truyện Tương Tự Cùng Ngôn Ngữ & Việt Hóa Chi Tiết:** Lọc `similarStories` theo `story.resolvedContentLanguage()` (truyện Việt chỉ đề xuất truyện Việt), đồng thời Việt hóa `Ủng Hộ ${story.authorName}`, `phiếu đề cử`, `Đề Cử (N)` và `Độc Giả Cũng Yêu Thích`.
5. **QA Zero-Stale XML Guard:** Trong `scripts/qa_v37_final_verify_a07.py`, luôn chạy `rm -f /sdcard/qa_v37_f.xml` trước mỗi lần `uiautomator dump --compressed` và chỉ đọc khi stdout xác nhận `dumped to:`, tránh tuyệt đối đọc nhầm XML màn cũ.

### Verification
- Test/command: `build_apk.ps1` (`:app:testDebugUnitTest :app:assembleDebug --no-daemon`, PASS 100%), `adb install -r -g app-debug.apk`, chạy `python scripts/qa_v37_final_verify_a07.py` trên Samsung Galaxy A07 và soi trực quan toàn bộ **22 ảnh PNG thật** trong `qa_v37_final/`.
- Result: PASS 100% — `0` app crash / `0` ANR, chạm `Vòng Quay May Mắn` mở và quay trúng `+10 Xu`/`+15 Xu` mượt mà, toast `"Đã nhận +15 Xu Thưởng!"` nổi sạch trên thanh 3 nút Android, badge `"1 lượt FREE"` và `+50%` sắc nét 0 cắt chữ/đè chữ, `Độc Giả Cũng Yêu Thích` hiển thị 3/3 truyện thuần Việt.

### Prevention / Guardrail
* **Always Use `Surface(onClick = ...)` for Interactive Cards:** Không bao giờ gắn `.cleanClickable` bên ngoài non-clickable `Surface` khi bên trong còn có button/interactive child; luôn dùng `Surface(onClick = ...)` hoặc đặt click trên `Box` bên trong.
* **Mandatory `navigationBarsPadding()` on Non-Home Destinations & Snackbar:** Mọi màn hình đích không có bottom navigation bar và `SnackbarHost` khi `!showHomeChrome` đều phải áp dụng `.navigationBarsPadding()`.
* **Same-Language Filter on All Cross-Recommendations:** Mọi danh sách gợi ý truyện tương tự (`similarStories`, `relatedStories`, Spotlight Popup) bắt buộc lọc theo `resolvedContentLanguage()` đang xem.

### Links
- Related ACQ-ID: `ACQ-20261203-023`
- Files/Tests: `RewardsStoreAndExtrasScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `NovelViewModel.kt`, `NextAiNovelCoreTest.kt`, `scripts/qa_v37_final_verify_a07.py`

---

## ERR-20261203-022 — Lỗi Hệ Thống Chương Khóa Bị Cụt 2 Dòng `"Connect online..."` Sau Khi Mua Xu/Mở Khóa Trên Toàn Bộ 1.029 Truyện & Gradient Chuyển Menu Quá Nhạt

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `NovelViewModel.kt`, `NovelModels.kt`, `NovelLocalStore.kt`, `NovelApiClient.kt`, `DetailAndReaderScreens.kt`, `Backend/src/routes.ts`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`
- Environment: Samsung Galaxy A07 (`SM-A075F`, Android 16, `720×1600`), Drama Novel V3.7 + Backend `:5104`
- Version/Commit: Drama Novel V3.7.0 $\rightarrow$ RESOLVED in V3.7.1 (`2026-12-03`)
- First seen: 2026-12-03T18:36:00+07:00
- Last seen: 2026-12-03T18:40:00+07:00
- Resolved at: 2026-12-03T19:11:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `chapter-unlock`, `stub-cache-poison`, `http-402`, `disk-cache`, `self-healing`, `reader-paywall-i18n`, `ambient-gradient`, `menu-animation`

### Summary
Khi Chủ tịch Tony mở **Chương 6** của **`Độc Chiếm Thanh Mai`** (`yt_vi_d9784c3783`) sau khi mua mất **15 Xu** (`160 → 145 Xu`) trên Samsung A07, toàn bộ chương chỉ hiện 2 đoạn cụt ngủn gồm mô tả truyện và dòng tiếng Anh `"Chapter 6 of Độc Chiếm Thanh Mai by Viễn Sơn Tử. Connect online to load full cloud chapters."` (`~0 phút · 100%`) dù trên Backend `:5104` chương này có đầy đủ **`7.969` ký tự** văn xuôi tiếng Việt sạch! Điều tra trực tiếp trên `nextai_novel_v2_prefs.xml` của máy A07 xác nhận đây là **lỗi hệ thống S0 ảnh hưởng toàn bộ ~17.000 chương khóa trên cả 1.029 truyện**, cùng lúc phát hiện Paywall trong Reader còn 100% tiếng Anh và chuyển màu gradient giữa các menu (`alpha = 0.085f` / `0.048f`) quá mờ không rõ rệt.

### Root cause
CONFIRMED (FACT) — 5 nguyên nhân liên hoàn:
1. **Đầu độc bộ nhớ tạm chương khóa (`Stub Cache Poisoning`, `NovelViewModel.kt:698-700, 2171-2215`):** Tất cả ~17.000 chương khóa chủ đích đóng gói `paragraphs = emptyList()` trong APK chống sao chép. Khi người dùng mở một chương **đang khóa**, `openReader()` lại gọi ngay `hydrateRemoteChapterIfNeeded()` $\rightarrow$ Backend trả đúng **`HTTP 402 Payment Required`** $\rightarrow$ nhánh `.ifEmpty` liền **nhồi vĩnh viễn** 2 dòng `[story.description, "Chapter N ... Connect online to load full cloud chapters."]` vào `chapter.paragraphs`! Từ đó `chapter.paragraphs.isNotEmpty()` trở thành `true`, làm cả `unlockChapterWithCoins()` (tưởng có sẵn chữ offline, trừ xu cục bộ mà không lên server) lẫn mọi lần tải lại sau (`if (existingChapter.paragraphs.isNotEmpty()) return`) **từ chối tải chữ thật vĩnh viễn**!
2. **5/6 đường mở khóa không gọi Backend & không tải chữ thật:** `unlockChapterWithTestAd()`, `useFastPassToUnlock()`, `batchUnlockChapters()`, Auto-Unlock trong `openReader()` và mở khóa sau `purchaseFromPaymentWall()`/`activateVipFromPaymentWall()` đều chỉ thêm `chapter.id` vào `SharedPreferences` cục bộ mà không gọi server unlock và không tải nội dung chương (chứng minh ngay trong `nextai_novel_v2_prefs.xml` trên A07: Ch. 6 mở qua Ad không có `verified_unlock_proofs_v300`).
3. **Lệch chuẩn ID chương & Không lưu Disk Cache:** APK dùng `${story.id}_ch_${n}` còn Backend dùng `ch_${story.id}_${n}`; đồng thời chữ tải về chỉ giữ trong RAM nên tắt app mở lại là mất sạch.
4. **Paywall Reader chưa Việt hóa (`DetailAndReaderScreens.kt:1679-1850`):** Toàn bộ nút mở khóa chương còn cứng tiếng Anh (`Unlock Chapter`, `Refill Coins`, `Use Free Fast Pass`, `Batch Unlock`, `Watch Ad`).
5. **Gradient menu quá nhạt (`0.085f`/`0.048f`) & thiếu màu riêng/animation mượt:** TopBar & SubTabs bị cắt bởi đường chia ngang, chưa phủ xuống nền Hero Banner, chưa có bảng màu riêng rõ nét cho từng Menu và chưa nội suy màu theo ngón tay khi vuốt `HorizontalPager`.

### Resolution / Mitigation
1. **Backend Multi-Method Authoritative Unlock (`Backend/src/routes.ts`):** Nâng cấp `POST /api/v1/story/:id/chapter/:n/unlock?type=COIN|AD|FAST_PASS|VIP` hỗ trợ đầy đủ cả `FAST_PASS` và `VIP`, luôn trả `chapter.paragraphs` đầy đủ + `wallet` + `unlockProof`, build & restart qua Scheduled Task `Drama-Novel-Backend-5104`.
2. **Xóa Sổ Triệt Để Stub Poisoning + Persistent Disk Cache + Self-Healing (`NovelModels.kt`, `NovelLocalStore.kt`, `NovelApiClient.kt`, `NovelViewModel.kt`, `DetailAndReaderScreens.kt`):**
   - Thêm `ChapterItem.hasRealProse()` (từ chối rỗng và mọi chuỗi `"Connect online to load full cloud chapters"`), xóa bỏ vĩnh viễn cơ chế tự sinh chuỗi stub vào `chapter.paragraphs`.
   - `openReader()` tuyệt đối KHÔNG gọi `hydrateRemoteChapterIfNeeded()` trên chương đang khóa; chỉ tải khi `isChapterUnlocked() == true && !hasRealProse()`, khớp đủ cả 3 dạng ID (`chapter.id`, `${storyId}_ch_${n}`, `ch_${storyId}_${n}`).
   - Lưu chương đã mở vào disk cache `files/unlocked_chapters_cache/${storyId}_ch_${n}.json` để đọc ngoại tuyến tức thì sau restart; tự động **tự phục hồi 0-Xu (Self-Healing)** cho các chương đã mở cục bộ trước V3.7.1 (cứu thẳng Ch. 6 trên máy Chủ tịch!).
   - Đồng bộ toàn bộ **6 đường mở khóa** (Coin, Fast Pass, Ad, Batch Unlock `batchUnlockChaptersAuthoritative`, Auto-Unlock, Payment Wall/VIP) qua server-authoritative với cơ chế **0 mất Xu / 0 mất Vé** khi lỗi mạng, hiển thị `EditorialThreeDotLoader` & thẻ `Tải Lại Nội Dung Chương` 100% VI/EN, đồng thời Việt hóa 100% thẻ Paywall Reader.
3. **Gradient 3 Tầng Rực Rỡ & Animation Chuyển Menu Sống Động (`MenuAccentPalette` trong `StudioParityScreens.kt`, `DiscoverAndCatalogScreens.kt`, `MainAppScaffold.kt`):**
   - Thiết lập bảng màu định danh riêng sắc nét cho từng Menu (`Sách Nói` `#059669`, `Ngôn Tình` `#E11D48`, `Người Sói` `#4F46E5`, `Tổng Tài` `#D97706`, `Huyền Huyễn` `#7C3AED`...) và 5 Tab đáy (`Tủ Sách` Teal, `Khám Phá` động theo menu/hero, `Truyện Ngắn` Violet, `Xếp Hạng` Gold, `Hồ Sơ` Indigo).
   - Phủ dải chuyển màu liền mạch 3 tầng (TopBar `0.36f→0.24f` → SubTabs `0.24f→0.15f` → nền trên Hero Banner `0.15f→0f`, bỏ đường cắt ngang, nút `D`/tab đang chọn/indicator lò xo/bottom nav pill đều hòa sắc), kết hợp nội suy màu thời gian thực theo ngón tay vuốt `lerp(pagerState.currentPageOffsetFraction)`, parallax `graphicsLayer` và `AnimatedContent` trượt hướng + icon nảy lò xo khi đổi Tab đáy.

### Verification
- Test/command: Bổ sung 2 JUnit test hồi quy (`chapterHasRealProseRejectsEmptyAndCloudStubPlaceholders`, `menuAccentPaletteProvidesDistinctSignatureColorsAcrossGenresAndTabs`), chạy `build_apk.ps1` (`:app:testDebugUnitTest :app:assembleDebug` BUILD SUCCESSFUL + 100% JUnit PASS), cài đặt lên Samsung Galaxy A07 và chạy bộ kiểm chứng Python UTF-8 thực tế + soi trực quan toàn bộ **17 ảnh PNG thật** trong `qa_v371/`.
- Result: PASS 100% — Chương 6 tự phục hồi đủ `~8 phút` (`10.446 bytes`), Chương 7 đủ `~8 phút` (`10.551 bytes`), Paywall Ch. 8 100% VI (`0` leak tiếng Anh), mở Ch. 8 bằng 15 Xu tải đủ `~8 phút` (`10.324 bytes`), mở Ch. 9 bằng Vé Đọc Nhanh tải đủ `~8 phút` (`10.512 bytes`), tắt hẳn app mở lại Ch. 8 đọc tức thì từ disk cache, `0` chuỗi `"Connect online"`, `0` crash, và 10/10 ảnh chuyển màu menu/tab rực rỡ sắc nét.

### Prevention / Guardrail
* **NEVER Write Placeholder/Error Strings into Domain Content Lists (`chapter.paragraphs`):** Trạng thái đang tải (`loadingChapterKey`) và lỗi tải (`chapterLoadErrorKey`) PHẢI tách riêng khỏi dữ liệu văn xuôi để không bao giờ đánh lừa kiểm tra `.isNotEmpty()` hay làm kẹt cache.
* **NEVER Hydrate Locked Chapters Before Unlock & Always Route All Unlock Methods Server-Authoritatively:** Mọi đường mở khóa (Coin, Fast Pass, Ad, Batch, Auto-Unlock, VIP) phải đồng bộ server, kiểm tra `hasRealProse()`, lưu disk cache bền vững và tuyệt đối không trừ tiền/vé khi mạng lỗi.
* **Use Python UTF-8 Binary Capture on Windows ADB QA:** Không dùng PowerShell 5.1 `adb exec-out > file.png` (gây hỏng UTF-16LE) hay so khớp chuỗi tiếng Việt không BOM trong `.ps1`.

### Links
- Related ACQ-ID: `ACQ-20261203-024`
- Files/Tests: `Backend/src/routes.ts`, `NovelModels.kt`, `NovelLocalStore.kt`, `NovelApiClient.kt`, `NovelViewModel.kt`, `DetailAndReaderScreens.kt`, `MainAppScaffold.kt`, `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `NextAiNovelCoreTest.kt`

---

## ERR-20261203-023 — Khoảng Trắng Chữ T Khi Vuốt Menu + Tự Nhảy Menu Khi Mở App + Lỗi Toàn Trình S0/S1 Qua Tổng Kiểm Toán Code Review V3.7.2

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `DiscoverAndCatalogScreens.kt`, `StudioParityScreens.kt`, `MainAppScaffold.kt`, `DetailAndReaderScreens.kt`, `ClientSecurityCrypto.kt`, `AudiobookTtsEngine.kt`, `NovelViewModel.kt`, `NovelApiClient.kt`, `Backend/src/{routes,store,security,stripe,media,r2,hls}.ts`, `apps/web/{app.js,styles.css,index.html,cms.html,cms.js,cms.css,review.html}`
- Environment: Full-Stack Drama Novel (`Worktree1`, Backend `:5104`, Android API 24–36, Web Desktop `1440px` / Tablet `768px` / Mobile `390px`, Admin CMS & Review Deck)
- Version/Commit: Drama Novel V3.7.1 $\rightarrow$ RESOLVED in V3.7.2 (`2026-12-03`)
- First seen: 2026-12-03T22:18:00+07:00
- Last seen: 2026-12-03T22:25:00+07:00
- Resolved at: 2026-12-04T00:18:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `horizontal-pager-white-gap`, `menu-auto-jump`, `draw-phase-gradient`, `reader-hud-ch2`, `android-lint-zero`, `backend-security`, `cms-object-object`, `tablet-nav-blackout`, `css-cascade`

### Summary
Qua phản hồi trực tiếp của Chủ tịch Tony kèm ảnh chụp thật (`uploaded_media_1796311439613.jpg`) và đợt tổng kiểm toán 4 chiều toàn bộ mã nguồn (`CODE_REVIEW_AUDIT_V372.md`), phát hiện hàng loạt lỗi S0/S1 cốt lõi trên cả 3 tầng:
1. **Khoảng trắng chữ T chói mắt khi vuốt ngang menu Android** & **Menu tự nhảy liên tục như bị click khi mới mở app**.
2. **`ReaderScreen` kẹt hoàn toàn thao tác chạm giữa màn hình mở HUD từ Chương 2 trở đi**, `ClientSecurityCrypto` dùng `java.util.Base64` (crash `NewApi` trên Android API 24–25), `AudiobookTtsEngine` gọi `MediaPlayer.release()`/`TTS.shutdown()` trên Main Thread gây ANR, cùng 8 lỗi Android Lint.
3. **Backend S0 bảo mật & kinh tế:** `VIP` unlock không kiểm tra `isUserVip`, `missionRewardMap` không dùng `Object.hasOwn` (cho phép prototype `toString` + vô hạn xu), `getOrCreateUser` cho chiếm tài khoản qua `u.id`, `USER` JWT leo quyền admin, tách thiếu `isTextUnlocked`/`isAudioUnlocked`, và `api.test.mjs` sửa trực tiếp DB thật `nextai_store.json`.
4. **Web Reader & Admin CMS:** `cms.html` gắn cứng mật khẩu `NextAI@2026` và `<audio src="/cdn/audio/chapter_audio_1.wav">` gây HTTP 404, `cms.js` render `[OBJECT OBJECT]` ở Story Types và thiếu `groupName` Tags / mất pinned ID ngoài top-50 ở Home Layout, `styles.css` tắt hoàn toàn nav trên Tablet `641–960px` và có block `20B`/`20K` đứng sau `@media (max-width: 640px)` đè hỏng bố cục `390px`.

### Root cause
CONFIRMED (FACT):
1. **Khoảng trắng chữ T khi vuốt ngang menu:** `DiscoverAndCatalogScreens.kt` vừa áp `.graphicsLayer { scaleX/Y = 1f - pageSwipeOffset * 0.025f }` co nhỏ toàn bộ `LazyColumn` (tạo khe hở ngang dưới SubTabs và khe dọc giữa 2 trang) vừa tô nền Zone-3 bên trong từng trang bị co nhỏ đó.
2. **Menu tự nhảy khi mở app:** Hai `LaunchedEffect(pagerState.settledPage, topMenuPages)` và `LaunchedEffect(state.selectedCategoryId, topMenuPages)` đối nghịch nhau khi `topMenuPages` rebuild lúc hydrate danh mục; `DiscoverSubTabsBar` nhận `pagerState.currentPage` tạm thời thay vì `state.selectedCategoryId`; cộng thêm auto-slide banner 4.5s mutate màu header khiến màn hình giật màu liên tục.
3. **`ReaderScreen` Ch. 2+ kẹt HUD:** `var showHud by remember(story.id, chapter.chapterNumber) { mutableStateOf(false) }` tạo `MutableState` mới khi sang Chương 2 trong khi `.pointerInput(Unit)` vẫn giữ closure tham chiếu `MutableState` cũ của Chương 1.
4. **Backend/Web/CMS:** Thiếu hàng rào kiểm soát đầu vào (`Object.hasOwn`, `safeUrl`/`safeCssUrl`, `readRawBody` cap), test chạy trực tiếp lên store live thay vì `os.tmpdir()`, và thứ tự `@media` CSS bị ghi đè bởi block thêm sau.

### Resolution / Mitigation
1. **Android Seamless Draw-Phase Menu Backdrop & Race-Free Pager Sync:** Gỡ bỏ hoàn toàn `scaleX/Y` co trang và nền đặc trên `HorizontalPager`/`LazyColumn`; đặt 1 tấm nền Zone-3 tĩnh toàn màn hình dùng Draw-Phase `.drawBehind` (`MenuAccentPalette.liveDiscoverAccent`) phía sau `HorizontalPager`, nối khít alpha với Zone-2 (`DiscoverSubTabsBar`) & Zone-1 (`MainAppScaffold` TopBar) -> **0px khoảng trắng**, **0 recomposition khi vuốt 120fps**. Thay thế dual `LaunchedEffect` bằng `snapshotFlow { settledPage }.distinctUntilChanged().drop(1)` + `programmaticTargetPage` guard + silent `scrollToPage` khi `topMenuPages` thay đổi cấu trúc.
2. **Android Core, Security, ANR, Compose & Lint 0-Error:** Đổi `showHud` sang `remember { mutableStateOf(false) }` + `LaunchedEffect(story.id, chapter.chapterNumber) { showHud = false }`; viết pure-Kotlin RFC 4648 Base64 trong `ClientSecurityCrypto.kt`; chuyển `MediaPlayer`/`TTS` teardown sang background single-thread executor + thêm `AudioFocus`/`ACTION_AUDIO_BECOMING_NOISY`; tách `ReaderRewardRingPill`, `RotatingSearchHintTicker`, `SlimHairlineProgressBar` Draw-Phase, `CoverBitmapCache.rememberCoverBitmap`, Android 13+ `POST_NOTIFICATIONS`, gỡ double `statusBarsPadding()` & Việt hóa nốt 100% dialog/màn phụ.
3. **Backend Hardening & Temp-Store Test Isolation:** Vá toàn bộ 9 tệp `Backend/src/*.ts` (`isUserVip`, `isTextUnlocked`/`isAudioUnlocked`, `Object.hasOwn`, `fsyncSync`+`.bak`, `413` body cap, `realpathSync`, strict `Range`, `stripe/confirm` & `webhook` prod guards, xóa fallback `chapter_audio_1.wav` khỏi `store.ts`) và cách ly `tests/api.test.mjs` sang store tạm trong `os.tmpdir()`.
4. **Web/CMS/Review Security & Responsive Fix:** Thêm `safeUrl()`/`safeCssUrl()`, gỡ mật khẩu hardcode & audio 404 khỏi `cms.html`/`cms.js`, vá `[OBJECT OBJECT]` Story Types & `groupName` Tags & `layoutPreservedIds` Home Layout, đồng bộ `+100% First-Recharge`, giải phóng `AudioContext`, hiện `.mobile-bottom-nav` ở `@media (max-width: 960px)` và đưa responsive override Mobile `640px`/`768px` xuống cuối `styles.css`.

### Verification
- Test/command: `npm run build` (`tsc`) + `npm test` (`Backend/tests/api.test.mjs`), `gradle :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon`, `node --check` trên `apps/web/{app,cms,icons}.js`, Playwright live audit `qa_web_v372.cjs` (`1440px`/`768px`/`390px`/`/cms`/`/review`) và kiểm chứng thực tế trên Android emulator `SM_S9280` (`qa_android_v372.py` + `qa_android_outer_swipe.py`).
- Result: PASS 100% — Backend `tsc` 0 lỗi, `npm test` **63/63 PASS** (`cmsPage5Ms: 6.36ms`), Scheduled Task `Drama-Novel-Backend-5104` `/healthz` OK (`1.077` truyện, `26.005` chương); Android `:app:compileDebugKotlin` **0 cảnh báo**, `:app:lintDebug` **0 lỗi** (từ 8 lỗi), JUnit **PASS 100%**, ảnh chụp giữa nhịp vuốt `32_MID_SWIPE_romance_to_billionaire.png` & `34_MID_SWIPE_billionaire_to_fantasy.png` chứng minh 0px khoảng trắng chữ T, menu không tự nhảy lúc khởi động, `13_reader_ch2_hud.png` mở HUD Chương 2 sạch sẽ, `FATAL EXCEPTION = 0`; Playwright **12/12 PASS** (`0` console error, `0` page error, `0` HTTP 404).

### Prevention / Guardrail
* **NEVER Scale Pager Pages Over an Opaque Background:** Muốn có nền gradient liền khối xuyên các trang `HorizontalPager`, luôn vẽ **1 lớp nền Draw-Phase (`.drawBehind`) đứng yên phía sau `HorizontalPager`**, giữ trang & `LazyColumn` trong suốt và không thu nhỏ `scaleX/Y` kéo mép trang tách khỏi header.
* **NEVER Key a `MutableState` Used Inside `.pointerInput(Unit)`:** Hoặc giữ `remember { mutableStateOf(...) }` ổn định + reset bằng `LaunchedEffect(keys)`, hoặc truyền `keys` vào `.pointerInput(keys)` (và dùng `rememberUpdatedState` cho mọi callback trong `pointerInput`).
* **ALWAYS Isolate Backend Tests Onto `os.tmpdir()` & Keep Mobile `@media` Rules Last in CSS:** Test tự động tuyệt đối không ghi đè file DB production; các block desktop mới thêm vào cuối `styles.css` bắt buộc phải đặt trước hoặc có quy tắc mobile/tablet tương ứng đặt sau cùng.

### Links
- Related ACQ-ID: `ACQ-20261203-025`
- Files/Tests: `CODE_REVIEW_AUDIT_V372.md`, `Backend/src/*.ts`, `Backend/tests/api.test.mjs`, `apps/android/app/src/main/java/com/nextai/solution/novel/**`, `apps/android/app/src/test/java/com/nextai/solution/novel/V3SecurityAndLocaleTest.kt`, `apps/web/{app.js,styles.css,index.html,cms.html,cms.js,cms.css,review.html}`

---

## ERR-20261204-024 — Phát Audio Dưới Nền Không Có Tiếng Trong Khi Thanh Progress Vẫn Chạy & Chưa Preload Audio Trước Khi Phát Đến (V3.7.3)

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `AudioPlaybackForegroundService.kt`, `AudioPreloadCache.kt`, `AudiobookTtsEngine.kt`, `NovelViewModel.kt`, `NovelApiClient.kt`, `AndroidManifest.xml`, `MainAppScaffold.kt`, `StudioParityScreens.kt`, `Backend/src/routes.ts`, `apps/web/app.js`
- Environment: Android 12–16 (Samsung One UI / Emulator `SM_S9280`), Backend `:5104`, Web Reader (`apps/web/app.js`)
- Version/Commit: Drama Novel V3.7.2 $\rightarrow$ RESOLVED in V3.7.3 (`2026-12-04`)
- First seen: 2026-12-04T07:05:00+07:00
- Last seen: 2026-12-04T07:10:00+07:00
- Resolved at: 2026-12-04T07:46:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `background-audio`, `foreground-service-media-playback`, `audio-preload`, `silent-progress-bar`, `media-session`, `wake-lock`, `web-media-session`

### Summary
Chủ tịch Tony báo cáo lỗi nghiêm trọng trải nghiệm Sách Nói: khi đưa ứng dụng chạy nền (hoặc tắt màn hình), **thanh tiến trình (progress bar) vẫn chạy nhưng hoàn toàn không phát ra tiếng**, đồng thời audio chưa được tải sẵn (preload) trước khi người nghe chạm tới chương đó.

### Root cause
CONFIRMED (FACT):
1. **Thiếu `ForegroundService (mediaPlayback)` + `MediaSession` + `WAKE_LOCK`:** `AndroidManifest.xml` không khai báo bất kỳ `FOREGROUND_SERVICE_MEDIA_PLAYBACK` hay `WAKE_LOCK` nào và `AudiobookTtsEngine` gắn trực tiếp vào vòng đời `NovelViewModel`. Khi ẩn app/tắt màn hình trên Android 12–16 / Samsung One UI, hệ điều hành lập tức hạn chế socket mạng nền và tạm treo/cắt tiếng `MediaPlayer`/`TextToSpeech`.
2. **Watchdog `1.150ms` quá ngắn + Ticker giả của `OFFLINE_TTS`:** `AudiobookTtsEngine` cũ tự hủy `MediaPlayer.prepareAsync()` chỉ sau `1.150ms` (không đủ tải `.m4a` nhiều MB hoặc mở kết nối dưới nền) rồi rơi sang `OFFLINE_TTS`; vòng lặp `startProgressTicker()` của `OFFLINE_TTS` lại tăng `ttsPositionFloat += 0.25f` **vô điều kiện** bất kể `TextToSpeech` chưa sẵn sàng, bị chặn ở nền hay đang im lặng — gây ra đúng triệu chứng *"thanh process vẫn chạy nhưng audio ko có tiếng"*.
3. **Không có cơ chế Disk Preload & thừa 2-hop `.m3u8`:** Live Backend phục vụ trực tiếp file `.m4a` (`2–12 MB/chương`), nhưng Android trước đó ưu tiên `.m3u8` (tốn thêm 2 request `master.m3u8` → `index.m3u8`) và không bao giờ preload trước chương đang xem hay `Ch. N+1`, `Ch. N+2` xuống disk cache.
4. **Lệch chuẩn Chapter ID trên `/api/v1/audio/stream/:chapterId`:** APK gửi `yt_en_7418ca70a9_ch_1` trong khi Backend chỉ tìm `ch_yt_en_7418ca70a9_1`, trả về HTTP `404` và thiếu trường `audioUrl` cạnh `fallbackUrl`.

### Resolution / Mitigation
1. **Android Foreground Media Service (`AudioPlaybackForegroundService.kt` + `AndroidManifest.xml`):** Thêm quyền `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK`, khai báo `AudioPlaybackForegroundService` (`foregroundServiceType="mediaPlayback"`), đưa `AudiobookTtsEngine` lên singleton cấp tiến trình `DramaNovelAudioRuntime`, tích hợp `MediaSession` (`PlaybackState` + `MediaMetadata` + callback khóa màn hình/tai nghe) và `PARTIAL_WAKE_LOCK` (trần 60 phút), khử spam `NotificationManager` bằng chữ ký trạng thái.
2. **Preload-First Disk Cache (`AudioPreloadCache.kt` + `AudiobookTtsEngine.kt` + `NovelViewModel.kt`):** Xây dựng cache LRU `180 MB` tại `cacheDir/audio_preload_v373/` (tải tối đa 2 luồng song song, ghi atomic `.tmp → final`, ưu tiên file `.m4a` trực tiếp qua `AudioPreloadPolicy.selectPreferredUrls`). Tự động preload Ch. 1 + Ch. 2 khi mở `StoryDetail`/`Reader`, và preload trước 2 chương kế tiếp chưa khóa (`Ch. N+1`, `Ch. N+2`) ngay khi phát Ch. N; `MediaPlayer` phát trực tiếp từ local `FileDescriptor` + `mp.setWakeMode(PARTIAL_WAKE_LOCK)`.
3. **Diệt Triệt Để Thanh Progress Chạy Ảo:** Bỏ watchdog `1.150ms`, thay bằng preload local `6.5s` + streaming fallback `15s`; `startProgressTicker()` chỉ tăng tiến trình khi `MediaPlayer.isPlaying == true` (hoặc `UtteranceProgressListener` xác nhận TTS đang đọc thật); lỗi stream hiển thị `playbackError` rõ ràng trên `AudioMiniPlayerBar` & `FullAudioPlayerScreen` (chạm Play để thử lại); giữ `AudioFocus` + `ForegroundService` xuyên chuyển chương tự động.
4. **Backend & Web Audio Preload:** Cập nhật `GET /api/v1/audio/stream/:chapterId` hỗ trợ fallback ID `${storyId}_ch_${n}` và trả cả `audioUrl` + `fallbackUrl`; bổ sung `webAudioPreloadCache` (`blob:` LRU 4 file), preload khi mở Reader & khi đang nghe, tự chuyển chương và `navigator.mediaSession` trong `apps/web/app.js`.

### Verification
- Test/command: Backend `npm run build` + `npm test` + restart Scheduled Task `Drama-Novel-Backend-5104` + kiểm chứng `GET /api/v1/audio/stream/yt_en_7418ca70a9_ch_1`; Android `gradle :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon` (gồm 2 JUnit test mới cho `AudioPreloadPolicy`); kiểm thử live ADB trên `emulator-5554` (`verify_bg_audio_v373.py` + `cmd media_session dispatch next`); và Playwright Web (`verify_web_audio_v373.py`).
- Result: PASS 100% — Backend `tsc` 0 lỗi, `npm test` **63/63 PASS**, `/api/v1/audio/stream/yt_en_7418ca70a9_ch_1` trả **HTTP 200** với `audioUrl` `.m4a`; Android `compileDebugKotlin` **0 cảnh báo**, `lintDebug` **0 lỗi**, JUnit **PASS 100%**; live ADB chứng minh preload sẵn **2 file `.m4a` (`12.2 MB + 12.3 MB`) TRƯỚC khi bấm Play**, **3 file `.m4a` (`36.7 MB`)** khi đang nghe Ch. 1, khi về Home (`KEYCODE_HOME`) vẫn giữ `AudioPlaybackForegroundService isForeground=true`, `AudioPlaybackConfiguration type:MediaPlayer state:started mutedState:none sampleRate=24000`, `MediaSession PLAYING` tăng đều từ `00:09 → 00:15 → 00:21 → 00:57`, `dispatch next` dưới nền chuyển tức thì sang `Chương 2: Ký Ức Nơi Nghĩa Trang` (`state=PLAYING(3)`), `FATAL EXCEPTION = 0`; Playwright Web **PASS 100%** (`pre_play_audio_fetches` tải `ch_01.m4a`, phát tức thì qua `blob:` URL, tự preload `ch_02.m4a`, `MediaSession playing`, `0` console/page/HTTP error).

### Prevention / Guardrail
* **NEVER Advance Audio Progress Bars Without Confirmed Native Playback:** `MediaPlayer` chỉ được cập nhật `positionSec` khi `mp.isPlaying == true`; `TextToSpeech` chỉ được nhích tiến trình khi `UtteranceProgressListener.onStart()` đã xác nhận đang phát âm thanh thật.
* **ALWAYS Use `foregroundServiceType="mediaPlayback"` + Preload-First Local Cache for Mobile Audiobooks:** Mọi trình phát âm thanh chạy nền trên Android 12+ bắt buộc chạy cùng `ForegroundService`, `MediaSession`, `PARTIAL_WAKE_LOCK`, singleton cấp tiến trình và disk preload tối thiểu `Ch. N` + `Ch. N+1..N+2` trước khi phát đến.
* **NEVER Leave Short `1s` Watchdogs on Streaming Prepare:** Không hủy `MediaPlayer.prepareAsync()` sau ~1s trên kết nối mạng thực hoặc đẩy âm thầm về TTS khi truyện có giọng đọc thật; luôn tải đĩa trước và báo lỗi cho phép thử lại khi mất mạng.

### Links
- Related ACQ-ID: `ACQ-20261204-026`
- Files/Tests: `AudioPlaybackForegroundService.kt`, `AudioPreloadCache.kt`, `AudiobookTtsEngine.kt`, `NovelViewModel.kt`, `NovelApiClient.kt`, `AndroidManifest.xml`, `MainAppScaffold.kt`, `StudioParityScreens.kt`, `HlsAudioPlayerTest.kt`, `Backend/src/routes.ts`, `apps/web/app.js`


---

## ERR-20261204-025 — Crash `OutOfMemoryError` chạm trần heap 192 MB trên Android 11 (Samsung Galaxy A50s 4GB RAM)

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `apps/android/app/src/main/AndroidManifest.xml`, `MainAppScaffold.kt` (`CoverBitmapCache`), `MainActivity.kt`
- Environment: Samsung Galaxy A50s (`SM-A507FN`, Android 11 API 30, 4GB RAM, `1080×2340`, default ART heap cap `201,326,592 bytes = 192 MB`)
- Version/Commit: Drama Novel V3.7.5 (`2026-12-04`)
- First seen: 2026-12-04T15:55:16+07:00
- Last seen: 2026-12-04T15:55:16+07:00
- Resolved at: 2026-12-04T16:15:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `android`, `oom`, `memory`, `android-11`, `samsung-a50s`, `bitmap-rgb565`, `large-heap`

### Summary
Khi chạy kiểm thử tự động E2E toàn trình trên máy thật Samsung Galaxy A50s (Android 11), app `com.nextai.solution.novel` bị crash `OutOfMemoryError` lúc chuyển đổi nhiều ngôn ngữ nội dung (`VI → KO → ES → VI`) kết hợp đọc truyện và phát audio nền. Nguyên nhân do máy Android 11 4GB RAM giới hạn ART heap mặc định ở `192 MB`, trong khi bundle preloaded `50.32 MB` JSON (`1.036` truyện / `7.494` chương văn bản miễn phí ≈ `125 MB` JVM objects) cộng `CoverBitmapCache` giải mã JPEG bằng `ARGB_8888` (`2.16 MB`/ảnh) và `ExoPlayer`/Compose chạm ~`195–242 MB`.

### Symptoms / Error signature
`FATAL EXCEPTION: main | Process: com.nextai.solution.novel | java.lang.OutOfMemoryError: Failed to allocate a 80 byte allocation with 146392 free bytes and 142KB until OOM, target footprint 201326592, growth limit 201326592`

### Root cause
1. `AndroidManifest.xml` không khai báo `android:largeHeap="true"`, nên Android 11 áp trần cứng `192 MB` bất kể máy có 4GB RAM.
2. `CoverBitmapCache` giải mã mọi ảnh bìa JPEG mờ đục bằng `Bitmap.Config.ARGB_8888` (4 byte/px thay vì 2 byte/px `RGB_565`) ở độ phân giải gốc `600×900` và không có hook `onTrimMemory()`/`onLowMemory()` để giải phóng cache khi hệ điều hành báo áp lực RAM.

### Fix applied
1. Thêm `android:largeHeap="true"` vào `<application>` trong `AndroidManifest.xml` (nâng trần heap hợp lệ trên Samsung A50s từ `192 MB` lên `512 MB`).
2. Nâng cấp `CoverBitmapCache` (`MainAppScaffold.kt`): giải mã bìa `.jpg`/`.jpeg` bằng `Bitmap.Config.RGB_565` (giảm 50% RAM ngay lập tức, 0 khác biệt thị giác trên ảnh JPEG không có kênh alpha), tự hạ `inSampleSize = 2` cho ảnh `>= 600px` nếu `maxMemory <= 256 MB`, tính chính xác `sizeOf` theo `2 byte/px` và bổ sung hàm `trimMemory(level)`.
3. Override `onTrimMemory(level)` và `onLowMemory()` trong `MainActivity.kt` gọi `CoverBitmapCache.trimMemory(level)`.

### Verification
- Test/command: `powershell -ExecutionPolicy Bypass -File E:\Decompiler\APP\Novel\Worktree1\apps\android\build_apk.ps1` + cài đặt và chạy lại toàn trình `python E:\Decompiler\APP\Novel\Worktree1\scripts\qa_v375_samsung_a50_e2e.py adb-R58MA581ZZA-n4XnSK._adb-tls-connect._tcp` + đo `adb shell dumpsys meminfo com.nextai.solution.novel`
- Result: `63/63` Kotlin JUnit PASS; Samsung Galaxy A50s chạy toàn trình 8 nhóm chức năng (mở app, vuốt ngang, đổi ngôn ngữ `VI/KO/ES`, tìm kiếm, đọc Ch.1→Ch.2, phát audio nền + notification, 5 tab đáy + Ví Xu) với **`APP_FATALS_COUNT = 0`, `oom_hits = 0`**, `Java Heap = 242.7 MB` vận hành thoải mái trong trần `512 MB`.

### Prevention / Guardrail
1. Mọi ứng dụng Android nhúng catalog offline `>= 500` đầu sách bắt buộc bật `android:largeHeap="true"`, giải mã ảnh bìa JPEG bằng `RGB_565` và gắn `onTrimMemory` xả cache.
2. Luôn chạy kiểm thử E2E kết hợp logcat crash gate + `dumpsys meminfo` trên ít nhất 1 máy tầm trung Android 10–12 (heap mặc định 192 MB) ngoài máy đời mới Android 15–16.

---

## ERR-20261204-026 — Tái sử dụng nền bìa cũ, đè nhãn góc trên-trái dưới badge `END` & đảo dấu Devanagari trên bìa Hindi

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `scripts/render_yt_multilang_covers.py`, `scripts/render_hindi_covers_directwrite.ps1`, `apps/web/review.html`
- Environment: Windows 11, Python Pillow 13.0.0, Drama Novel Android/Web Review UI
- Version/Commit: Drama Novel V3.7.5 (`2026-12-04`)
- First seen: 2026-12-04T10:35:00+07:00
- Last seen: 2026-12-04T15:55:00+07:00
- Resolved at: 2026-12-04T16:12:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 3
- Tags: `covers`, `bespoke-art`, `devanagari`, `directwrite`, `badge-overlap`, `cache-bust`

### Summary
Ba lỗi thị giác liên tiếp bị bắt trong đợt làm bìa đa ngôn ngữ `KO/ES/HI`: (1) Pillow vẽ chữ Devanagari tiếng Hindi không bật HarfBuzz làm đảo ngược vị trí nguyên âm ngắn `ि` (*matra*); (2) `render_yt_multilang_covers.py` tái sử dụng plate cũ (`plate_55_cerulean_yacht.jpg` du thuyền hiện đại cho tiểu thuyết thế kỷ 17 *La Nueva Atlántida*), bị Chủ tịch Tony phát hiện ngay trên `/review`; (3) Nhãn ngôn ngữ in cứng ở góc trên-trái (`한국어 오디오북`, `AUDIOLIBRO ES`) bị badge `END` của app Android đè lên trên lưới 3 cột.

### Symptoms / Error signature
Bìa `#1 La Nueva Atlántida` hiện hình du thuyền hiện đại từ truyện ngôn tình cũ; bìa Hindi bị đảo chữ `ि`; ảnh chụp Android A50s lộ viền nhãn ngôn ngữ bị badge `END` cắt ngang ở góc trên-trái; trình duyệt giữ cache ảnh bìa cũ trên `/review`.

### Root cause
Script dàn trang ưu tiên bảng ánh xạ `BOOK_PLATES` trỏ vào kho plate cũ thay vì yêu cầu bắt buộc tranh độc bản mới; vẽ chữ phức hợp Indic bằng Pillow thiếu shaping engine; và thiết kế thêm badge góc trên-trái trùng vùng overlay UI của app (`END` + 🎧).

### Fix applied
1. Chuyển toàn bộ kết xuất chữ Devanagari (Hindi) sang Windows WPF **DirectWrite** (`Nirmala UI`) qua `scripts/render_hindi_covers_directwrite.ps1` và duyệt ảnh trực quan `ytml_hi_01.jpg` xác nhận đúng 100% dấu Devanagari.
2. Sinh mới **7/7 bức tranh minh họa độc bản** đúng sát cốt truyện từng tác phẩm bằng `image-generator` (`bespoke_plates/ytml_*.jpg`), nâng cấp `render_yt_multilang_covers.py` ưu tiên tuyệt đối `bespoke_plates/{storyId}.*`.
3. Xóa sạch nhãn ngôn ngữ in cứng ở góc trên-trái để 2 góc trên thoáng hoàn toàn cho badge `END` và icon 🎧 của app; thêm query `?v=<timestamp>` cache-busting trong `apps/web/review.html`.

### Verification
- Test/command: `python E:\Decompiler\APP\Novel\Worktree1\scripts\render_yt_multilang_covers.py ytml_es_07,ytml_es_06,ytml_es_01,ytml_ko_02,ytml_ko_05,ytml_ko_06,ytml_ko_07` + soi trực quan 7 file `ytml_*.jpg`, `ytml_hi_01.jpg` và ảnh chụp thật trên Samsung A50s (`04_a50_lang_ko_bespoke_books.png`, `05_a50_lang_es_bespoke_books.png`)
- Result: 7/7 bìa KO/ES độc bản khớp tuyệt đối cốt truyện, 0 đè nhãn góc trên trên Android & Web, bìa Hindi chuẩn 100% dấu Devanagari.

### Prevention / Guardrail
1. **Luật Bìa Độc Bản:** Mọi bộ truyện nhập mới **bắt buộc gen tranh minh họa mới 100%** theo đúng bối cảnh/thời đại tác phẩm, cấm tái sử dụng plate cũ từ truyện khác.
2. **Luật Vùng An Toàn 2 Góc Trên:** Tuyệt đối không in chữ/badge vào `120×60px` góc trên-trái và trên-phải của ảnh bìa `600×900` (dành riêng cho overlay `END`, `#1`, 🎧 của app).
3. **Luật Chữ Phức Hợp (Indic/Arabic/Thai):** Luôn dùng DirectWrite/HarfBuzz/Playwright thay vì Pillow thô và bắt buộc soi ảnh trực quan bằng `read_file`.

---

## ERR-20261204-027 — Bẫy nguồn đa ngôn ngữ YouTube (Nhầm Nepali thành Hindi, Auto-Dub tiếng Anh, Promo ẩn giữa chương, `silero-vad` OOM & IP 403/429)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `scripts/ingest_yt_multilang_15ch.py`, `scripts/trim_promos_audio_v374.py`, `scripts/apply_v374_final9_trims.py`
- Environment: Windows 11, Python 3.13, `yt-dlp 2026.11.23`, `deno 2.9.8`, `faster-whisper-base` CPU `int8`
- Version/Commit: Drama Novel V3.7.4 – V3.7.5 (`2026-12-04`)
- First seen: 2026-12-04T09:40:00+07:00
- Last seen: 2026-12-04T13:15:00+07:00
- Resolved at: 2026-12-04T13:16:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 4
- Tags: `youtube`, `multilang`, `nepali-vs-hindi`, `auto-dub`, `whisper`, `promo-trim`, `rate-limit`

### Summary
Khi nhập kho mở rộng 15 kênh KO/ES/HI và quét lọc V3.7.4 toàn kho audio (`341` file), xuất hiện 5 bẫy dữ liệu/kỹ thuật thực tế: (1) kênh `@bulbuleachyut` bị YouTube gắn nhãn `hi-orig` nhưng thực chất là **100% tiếng Nepal (`ne`)**; (2) video tiếng Hindi (ví dụ `rA6KJ-rbWAg`) đặt track `139-0` là **`[en-US] dubbed-auto`** khiến tải mặc định dễ lấy nhầm tiếng Anh; (3) truyền file WAV dài 3 giờ vào `faster-whisper` bật `vad_filter=True` gây `silero-vad` cấp phát `3.39 GiB` float64 STFT dẫn tới OOM; (4) nhiều quảng cáo tài trợ nằm **giữa chương** (`Booktime` trên `@AubiblioNarraciones`, `Giang Tuệ Mẫn`, `Top Ngôn Tình`, `Tantor Audio`, `50k`) lọt qua bước cắt đầu/cuối tự động; (5) quét 2.069 video + tải nhanh 7 audiobook dài từ 1 IP gây YouTube rate-limit tạm thời (`HTTP 403`/`429`).

### Symptoms / Error signature
`Unable to allocate 3.39 GiB` trong `silero-vad`; `139-0 [en-US] dubbed-auto` trên video Hindi; `25` file `needs_review` trong V3.7.4 còn 9 file chứa quảng cáo nói; `HTTP Error 403: Forbidden` / `HTTP Error 429` sau lượt tải burst.

### Root cause
Tin vào nhãn ngôn ngữ/format mặc định của YouTube mà không kiểm định transcript + khóa `[language^={lang}]`; chạy VAD trên toàn file WAV dài thay vì cắt lát 10 phút; chỉ dựa vào đối khớp text-anchor ở ngưỡng điểm cố định thay vì quét trực tiếp từ khóa quảng cáo bằng Whisper word-timestamp trên nhóm `needs_review`.

### Fix applied
1. Xác minh ngôn ngữ trực tiếp từ transcript & tác giả -> loại sạch `@bulbuleachyut` (Nepali), 2 kênh self-help ES và 11 bộ kết lửng trước khi nhập DB.
2. Nâng cấp `ingest_yt_multilang_15ch.py`: cắt lát Whisper thành từng đoạn `600s` (`vad_filter=False`, `< 120 MB` RAM/worker), cài `deno 2.9.8` + `--remote-components ejs:github`, khóa chặt định dạng `ba[language^={lang}]` chống lồng tiếng Anh tự động và thêm `--sleep-requests 2` tránh burst IP; tạo sẵn `scripts/resume_yt_multilang_wave2.ps1` cho Đợt 2 Hindi.
3. Quét trực tiếp Whisper word-level trên toàn bộ 25 file `needs_review` của V3.7.4 và cắt mượt 9/9 file còn quảng cáo nói (`apply_v374_final9_trims.py`), kết hợp biên tập viên subagent bắt và cắt trọn 6 đoạn `Booktime` + khoảng lặng 112s/33.8s trên Đợt 1 KO/ES.

### Verification
- Test/command: `python E:\Decompiler\APP\Novel\Worktree1\scripts\apply_v374_final9_trims.py` + `python E:\Decompiler\APP\Novel\Worktree1\scripts\publish_yt_multilang_15ch.py --sync-db` + kiểm chứng Whisper hậu cắt trên 4 file mẫu & `npm test`
- Result: V3.7.4 đạt **341/341 file = 100%** (`285` file cắt tổng `6.292,4s ≈ 104,9 phút`, `0` `needs_review`, `0` từ quảng cáo sót lại khi quét Whisper hậu cắt); Đợt 1 KO/ES đạt **7/7 bộ / 125 chương** `auditResidualMatchesCount = 0`, `npm test` **63/63 PASS**.

### Prevention / Guardrail
1. Luôn khóa định dạng `ba[language^={lang}]` khi tải YouTube đa ngôn ngữ và xác minh ngôn ngữ thực từ mẫu transcript đầu/cuối trước khi đưa kênh vào danh sách nhập.
2. Khi chạy `faster-whisper` trên audio dài `> 20 phút`, luôn xử lý theo lát `600s` (`vad_filter=False`) để khóa RAM `< 120 MB`/worker.
3. Mọi mục `needs_review` trong pipeline cắt audio bắt buộc qua vòng quét Whisper trực tiếp word-timestamp + hậu kiểm Whisper sau cắt trước khi chốt `100% DONE`.

---

## ERR-20261205-028 — Nhảy Cóc Sang Text-to-Video Trên Google Flow (Thiếu Tiền Kỳ 6 Bộ Tài Sản), Cắt Thời Lượng & Rớt Cảnh Batch `60s` (`AF-ERR-83..86 / ENG-ERR-86..87`)

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `TOOLS/preprod-gate.cjs`, `TOOLS/flow-ctl.mjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/` (`v1.5.0`), `PROJECTS/ai-film-knowledge-base/`, `PROJECTS/1studio-film-studio-spec/`
- Environment: Windows 11, Google Flow (`Nano Banana 2.1` + `Veo 3`), Node.js v20+, FFmpeg 8 (`-fps_mode cfr`)
- Version/Commit: 1STUDIO AI Film Engine V2.0 + `Claude to Flow v1.5.0` (`2026-12-05`)
- First seen: 2026-12-05T13:30:00+07:00
- Last seen: 2026-12-05T15:12:00+07:00
- Resolved at: 2026-12-05T15:25:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `ai-film`, `google-flow`, `veo-3`, `pre-production-gate`, `character-360`, `multi-angle-background`, `local-post-production`, `ffmpeg8`

### Summary
Trong lượt chạy thử đầu tiên trên Google Flow (`flow-pilot-ep01`), hệ thống đi tắt thẳng sang Text-to-Video (`10` cảnh rút gọn thay vì `25` cảnh cho tập `3` phút) với `delay 60s`, bỏ qua hoàn toàn bước Tiền kỳ gen **6 Bộ Tài Sản Gốc** (Nhân vật 360° + Khuôn mặt cảm xúc + Quần áo/Giày dép/Phụ kiện rời + Background đa góc đa chiều + Hero Props + Lookdev + Start/End Keyframes + Voice/Music Bible), dẫn đến rớt 3 shot (`SHOT_003/004` rớt trên Flow, `SHOT_009` lỗi nút Generate bị khóa sau 5s) và chỉ xuất được `7` clip (`51.5s`). Đồng thời ghi nhận thêm lỗi hậu kỳ ghép thô clip `8s/15s` bị cắt bụp nhạc và FFmpeg 8 bỏ `-vsync cfr`.

### Symptoms / Error signature
`Nút Generate vẫn bị khóa (disabled) sau 5s`; `totalFound: 7` trên dự án gửi `10` cảnh; thiếu toàn bộ thư mục tài sản tiền kỳ (`turnaround_360`, `expressions`, `wardrobe_footwear_props`, `backgrounds/*/angles`); `Unrecognized option 'vsync'` trên FFmpeg 8.

### Root cause
Thiếu Cổng Khóa Tiền Kỳ cưỡng chế bằng code (`PREPROD_ASSET_LOCK`) trong `flow-ctl.mjs` và `flow-bridge.js`, extension `Claude to Flow v1.4.12` chỉ hỗ trợ chế độ `Video` mà chưa có chế độ `Image` (`Nano Banana 2.1`) để chạy batch tài sản tiền kỳ trước.

### Resolution / Mitigation
1. Ghi cứng `Cấm Kỵ #22`, `AF-ERR-85`, `AF-ERR-86`, `Mục 8.6`, `ENG-ERR-87` vào toàn bộ Bộ Tri Thức Phim AI, Master Spec V2.0 (5 file), 3 bản mirror skill `ai-film-director-1studio` và 2 bản skill `flow-batch-video`.
2. Xây dựng module cổng cứng dùng chung `E:\1studio\TOOLS\preprod-gate.cjs` và gắn trực tiếp vào `flow-ctl.mjs` (`preprod-init` / `preprod-check` / chặn cứng `push --mode video` với mã `PREPROD_ASSET_LOCK_REQUIRED`) và `flow-bridge.js` (cả HTTP `/push` lẫn MCP `send_scenes_to_flow`).
3. Nâng cấp `Claude to Flow` lên **`v1.5.0`**: hỗ trợ tự động chuyển 2 chế độ **`image` (`Nano Banana 2.1`)** và **`video` (`Veo 3`)**, bổ sung lệnh `set_mode` và `harvest_images` để chạy trọn quy trình Tiền kỳ ảnh trước khi gen Video; nâng chuẩn hậu kỳ Local 3-Bus (`-fps_mode cfr`, 2-pass `-14 LUFS`, sidechain auto-ducking `-8 dB`).

### Verification
- Test/command: `node --check` 5 file JS/MJS/CJS + E2E test `flow-ctl.mjs preprod-init` / `preprod-check` / `push --mode video` + live HTTP `POST http://127.0.0.1:8765/push` + xác nhận extension live `v1.5.0`.
- Result: `preprod-check` thiếu tài sản trả `exit 1`; `push --mode video` bị chặn `exit 1` (CLI) và `HTTP 400 PREPROD_ASSET_LOCK_REQUIRED` (bridge live); đủ 6 bộ + `LOCKED` trả `exit 0 PREPROD_LOCKED_PASS` (`180s -> 25 shots`); extension live báo `version: 1.5.0`.

### Prevention / Guardrail
* Mọi lệnh `flow-ctl.mjs push --mode video` và MCP `send_scenes_to_flow (mode="video")` tự động chặn cứng nếu: (1) thiếu `"no background music"` (`VIDEO_PROMPT_MUST_EXCLUDE_BGM` — gen video **chỉ có thoại, không nhạc nền**), hoặc (2) chưa vượt `preprod-check` đủ 6 bộ tài sản và `lockStatus: "LOCKED"` (`PREPROD_ASSET_LOCK_REQUIRED`).
* Trước khi biên tập hậu kỳ Local, bắt buộc chạy `flow-ctl.mjs postprod-check "<project-dir>"` (đã nhúng thẳng vào `local-post-produce.mjs`): **check log gen video + check đủ 100% ID `SHOT_001 → SHOT_NNN`** — mọi shot lỗi trên Flow bắt buộc gen lại thay thế, **nghiêm cấm bỏ và ghép thiếu** (`POSTPROD_MISSING_SHOTS_BLOCKED`); chuyển cảnh cuối mọi đoạn 8s/15s phải mượt mà và nhạc nền ghép 100% ở hậu kỳ Local liền mạch cảm xúc.
* Related ACQ-ID: `ACQ-20261205-030`

---

## ERR-20261205-029 — Trôi Nhất Quán Nhân Vật/Bối Cảnh Do "Tiền Kỳ Giấy" (T2V Không Kèm Ảnh Ref), Loạn Quân Số, Cắt Cảnh Ngầm 8s, Bóng Ma `xfade 0.25s` & Sốc Màu Liên Cảnh (`AF-ERR-88..95 / ENG-ERR-89..96`)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/`, `PROJECTS/ai-film-knowledge-base/`, `PROJECTS/1studio-film-studio-spec/`, `TOOLS/ExtentionVideo/`
- Environment: Windows 11, Google Flow Veo 3 (`1280x720` → `1920x1080` 24fps CFR), FFmpeg 8, Python 3.13 + NumPy
- Version/Commit: 1STUDIO AI Film Engine V2.0 + `BRUNO & THE PIPS EP01 Full 3-Min Forensic 24fps Audit` (`2026-12-05`)
- First seen: 2026-12-05T18:25:00+07:00
- Last seen: 2026-12-05T18:35:00+07:00
- Resolved at: 2026-12-05T18:45:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `ai-film`, `forensic-24fps`, `i2v-ingredients`, `character-drift`, `count-instability`, `internal-jump-cut`, `xfade-ghosting`, `color-matching`, `axis-180`, `wardrobe-collision`

### Summary
Khi băm toàn bộ bản Master 3 phút `BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4` thành **`4.412` khung hình (`24 fps`)**, chạy đo định lượng từng frame và soi trực tiếp toàn bộ `25/25` cảnh (`125` frame nội cảnh + `36` frame biên chuyển cảnh + `12` frame đột biến đối chiếu với `BOARD_1/2`), phát hiện 8 nhóm lỗi nhất quán & hậu kỳ có thật: (1) **"Tiền Kỳ Giấy"** — đã gen khóa đủ 26 sheet Tiền kỳ trên đĩa nhưng vẫn gửi Text-Only T2V sang Veo 3 không kèm ảnh `Ingredients / Start Frame` làm nội thất Cabin đảo trái↔phải (`~35%` cố định) và phụ kiện Bruno/Pips trôi thiết kế; (2) **Loạn quân số nhóm `N ≥ 4` & sụp tỉ lệ** (`5 Pips` nhảy `0/1/4/6/7`, thu nhỏ cỡ chuột `1/10` ở `SHOT_012/014`); (3) **AI tự cắt cảnh ngầm trong 8s** (`SHOT_003, 012 [MAD 6.2×], 013, 016 [MAD 3.3×], 024 [MAD 2.9×]`); (4) **Mất/nhân bản/đảo tay đạo cụ** (`SHOT_014` mất hẳn đũa, `SHOT_022` mọc 2 đũa, `001/002/013/016` đảo tay cầm); (5) **Bóng ma phơi sáng kép do rải `0.25s xfade` lên mọi vết cắt nội cảnh** (`-19.3%` độ nét, 4–6 frame chồng hình kiểu PowerPoint); (6) **Sốc sáng/nhiệt độ màu liên cảnh** (`ΔLuma = -31.85` ở `007→008`, `ΔWarmth = +22.61` ở `024→025`, `SHOT_018` ám lạnh `40.31`); (7) **Đảo trục 180°** (`SHOT_008` chỉ trái chạy phải, `SHOT_019→020` đảo chiều đẩy bóng); và (8) **Đụng độ từ khóa trang phục** (`"red bandana wristbands"` → bị từ `"bandana"` ép thành khăn đỏ quanh cổ trên 6 cảnh!).

### Symptoms / Error signature
`avgInSceneXfadeSharpnessDropPct = 19.3%`; `SHOT_012 f2014 MAD=16.33 (6.19x)`; `SHOT_016 f2726 MAD=16.46 (3.28x)`; `SHOT_024 f4231 MAD=15.56 (2.91x)`; `SHOT_007->008 lumaJump=-31.85`; `SHOT_024->025 warmthJump=+22.61`; `SHOT_014` thiếu đũa phép; `SHOT_005 f0800` thành 6 Pips; `SHOT_014 f2306` thành 7 Pips tí hon.

### Root cause
CONFIRMED (FACT): (1) Chưa nạp trực tiếp ảnh Tiền kỳ (`BOARD_1/2/3`, `keyframes/`) làm `Ingredients / Start Frame` khi bấm Generate trên Google Flow; (2) Prompt 8s nhồi đa nhịp hành động & dùng trùng danh từ `"bandana"` giữa 2 nhân vật; (3) Hậu kỳ dùng `0.25s xfade` đồng loạt cho mọi vết cắt nội cảnh và áp 1 filter `eq=` tĩnh mà thiếu Auto Per-Act Shot-Matching Color Grade.

### Resolution / Mitigation
1. Lập báo cáo kiểm toán đầy đủ theo từng số frame `f0001..f4412` tại `PROJECTS/bruno-ep01-full-3min/forensic_audit_24fps/FORENSIC_AUDIT_24FPS_EP01.md` kèm 7 bảng ảnh proof & bộ công cụ tái sử dụng `analyze_24fps_forensic.py`.
2. Chưng cất & khóa cứng đồng bộ 8 mã lỗi mới **`AF-ERR-88 → AF-ERR-95`**, 3 Cấm Kỵ `#24–#26`, `Mục 8.7` vào Kho Tri Thức Phim AI (`09_SO_DEN_LOI`, `01_BO_TRI_THUC`, `README`), **`ENG-ERR-89 → ENG-ERR-96`** vào Master Spec V2.0 (`01_TRI_THUC`, `00_README`), cùng toàn bộ mirror skills `ai-film-director-1studio` và `flow-batch-video`.
3. Định tuyến nâng cấp kỹ thuật ngay cho V2: `Claude to Flow v1.6.0` (auto-attach `referenceImages[]`), chuyển vết cắt nội cảnh sang `Hard Cut-on-Action (0-frame) + J/L-Cut`, bật Auto Per-Act Color Matching và nhúng 24fps Forensic Gate.

### Verification
- Test/command: `python E:\1studio\PROJECTS\bruno-ep01-full-3min\forensic_audit_24fps\analyze_24fps_forensic.py` + soi trực tiếp 7 bảng Forensic (`125` shot frames + `36` 24fps boundary frames + `12` spike frames + `BOARD_1/2`) + `node scripts/validate-project-memory.mjs`.
- Result: Toàn bộ `4.412` frames @ 24fps được phân tích (`0` frozen frames, `8` intra-shot anomalies, toàn bộ 8 nhóm lệch sai đã xác minh bằng số frame chính xác) và chưng cất đồng bộ 100% vào hệ thống `1STUDIO`.

### Prevention / Guardrail
* Áp cứng 8 luật `AF-ERR-88 → AF-ERR-95` / `ENG-ERR-89 → ENG-ERR-96` và quy chuẩn kiểm định 24fps `ACQ-20261205-031` cho mọi tập phim sản xuất kế tiếp.
* Related ACQ-ID: `ACQ-20261205-031`

---

## ERR-20261205-030 — Tắc Nghẽn Tốc Độ 89 Phút (Gen Tuần Tự 105s + Nén CPU Lặp 3 Lần) & Treo IPv6 Khi Quét Kênh YouTube (`AF-ERR-96..101 / ENG-ERR-97..102`)

- Status: RESOLVED
- Severity: S1 HIGH
- Component/Module: `TOOLS/ExtentionVideo/` (`v1.7.0`), `TOOLS/run-dual-turbo.mjs`, `PROJECTS/bruno-ep01-full-3min/v2_master/local-post-produce-ep01-v2.mjs`, `PROJECTS/yt-ai-filmmaking-distill/fetch_channels.py`
- Environment: Windows 11, Intel UHD Graphics 630 (`h264_qsv`), FFmpeg 8, Node.js 20, Python 3.13, Chrome Dual Profiles
- Version/Commit: 1STUDIO V2.5 Turbo + SOP V3.0 / FlowKit Distillation (`2026-12-05`)
- First seen: 2026-12-05T20:18:00+07:00
- Last seen: 2026-12-05T22:28:00+07:00
- Resolved at: 2026-12-05T22:35:00+07:00
- Owner/Agent: `ceo-1company`
- Recurrence count: 1
- Tags: `ai-film`, `performance`, `h264_qsv`, `dual-profile-turbo`, `preupload-assets`, `circuit-breaker`, `ipv4-yt-dlp`, `premiere-xml`

### Summary
Phân tích thời gian chạy tập V2 3 phút 09 giây (`89 phút` tổng) chỉ ra 4 nút thắt: (1) chạy tuần tự 1 profile `delay 105s` (`~44p`), (2) hậu kỳ nén lặp 3 lần bằng CPU `libx264 medium` (`16m 16s = 976s`), (3) chia 5 lô nhỏ + chờ dư giữa lô (`~15p`), (4) upload lẻ 18 ảnh Tiền kỳ trong từng cảnh (`~11p`). Ngoài ra khi quét kênh YouTube bằng `yt-dlp` mà thiếu `--force-ipv4`, Windows rơi vào hố đen IPv6 gây timeout 25–30s mỗi kết nối.

### Symptoms / Error signature
Total 3-min V2 turnaround `89 min` (`71m 54s` gen + `16m 16s` CPU post-prod); `subprocess.TimeoutExpired` on `yt-dlp` without `--force-ipv4`.

### Root cause
CONFIRMED (FACT): Chưa bật Intel Quick Sync (`h264_qsv`), chưa dùng `-f concat -c copy` cho đoạn Hard Cut Hồi 1 & 2, chưa hỗ trợ `batchesByProject` + `preupload_assets` (`multiple: true`) để chạy song song 2 Profile Chrome, và chưa truyền `--force-ipv4` cho `yt-dlp`.

### Resolution / Mitigation
1. Nâng cấp hậu kỳ lên **V2.5 Turbo** (`local-post-produce-ep01-v2.mjs`): tự dò `h264_nvenc` / `h264_qsv` (Intel UHD 630), conform song song 3 worker, `-f concat -safe 0 -c copy` cho đoạn Hard Cut và tự xuất kèm **Adobe Premiere/DaVinci Resolve FCP7 `.xml` + 3 WAV Stems**.
2. Nâng cấp **`Claude to Flow v1.7.0`** + `flow-bridge.js` + `TOOLS/run-dual-turbo.mjs`: bổ sung `preupload_assets` (1 phát upload toàn bộ ảnh Tiền kỳ `multiple: true`), `batchesByProject` cho chạy song song 2 Profile Chrome (`delay 45s`, dự kiến `~11–18p` cho 25 cảnh) và Disk Circuit Breaker (`flow_generation_hold.json`, chưng cất từ `crisng95/flowkit`).
3. Bắt buộc `--force-ipv4` cho `yt-dlp` (quét sạch 47 video `@dankieft` + `@zero-to-ai3` chỉ trong `6 giây`) và chưng cất toàn bộ `Tailieunangcap` (`Factory V1.0` + `SOP V3.0`), `flowkit`, `@dankieft`, `@zero-to-ai3` vào `10_CHUNG_CAT_SOP_V3_FLOWKIT_VA_2_KENH_YOUTUBE.md` + `AF-ERR-96..101` / `ENG-ERR-97..102`.

### Verification
- Test/command: Benchmark thực tế `node local-post-produce-ep01-v2.mjs` trên 25 clip V2 + `node --check` 3 file v1.7.0 + `node TOOLS/run-dual-turbo.mjs --dry-run` + `node scripts/validate-project-memory.mjs`.
- Result: Hậu kỳ 3 phút giảm từ **`976s (16m 16s)` → `322.92s (5m 23s)`** (**nhanh gấp `3.02×`**), `DECODE_EXIT=0`, `-14.09 LUFS`, `1920×1080 24/1 CFR`, xuất đủ `BRUNO_EP01_V2_PREMIERE.xml` + 3 WAV Stems; `run-dual-turbo.mjs --dry-run` tách sạch `13 + 12` cảnh ước tính `~11–18p`.

### Prevention / Guardrail
* Luôn chạy hậu kỳ bằng encoder phần cứng (`h264_qsv`/`h264_nvenc`) + `-c copy` Hard Cuts; gen phim 3 phút dùng `run-dual-turbo.mjs --preupload --delay 45`; mọi lệnh `yt-dlp` / `curl` trên Windows bắt buộc thêm `--force-ipv4` / `-4`.
* Related ACQ-ID: `ACQ-20261205-032`


---

## ERR-20261205-031 — Lỗi Ghép Nối Chéo Đa Agent Gây Fail-Open Ở `GATE_F_TAKE_APPROVED`, Lệch Hợp Đồng `AssetRegistry`/`Approval`/`RenderRequest` & Lọt Secret Khi Truyền Kèm `publicMetadata` (`SOP V3.0 S0 Red-Team RT01–RT07`)

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `TOOLS/FilmOS/runtime/qc/index.mjs`, `TOOLS/FilmOS/runtime/gates/index.mjs`, `TOOLS/FilmOS/runtime/compiler/reference-resolver.mjs`, `TOOLS/FilmOS/runtime/compiler/prompt-compiler.mjs`, `TOOLS/FilmOS/runtime/money_gate/index.mjs`, `TOOLS/FilmOS/runtime/filmos-ctl.mjs`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/preprod-gate.cjs`, `TOOLS/film-knowledge/validate-kb.mjs`
- Environment: Windows 11, Node.js v20.20.2 ESM (zero npm deps), Python 3.13.17 SQLite WAL FTS5
- Version/Commit: Branch `feat/sop-v3-filmos-runtime` (`2026-12-05`)
- First seen: 2026-12-05T23:20:00+07:00
- Last seen: 2026-12-05T23:34:00+07:00
- Resolved at: 2026-12-05T23:41:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 1
- Tags: `filmos`, `sop-v3`, `fail-open-qc`, `cross-engine-contract`, `red-team`, `ssrf`, `secret-scan`, `scale-gate-s0`

### Summary
Khi dựng hệ thống `FilmOS SOP V3.0` bằng cơ chế đa Agent song song (Agent 1/2/3), từng module chạy đơn lẻ đạt `34/34` test (`T01–T25`, `K01–K06`, `H01–H03`). Tuy nhiên khi **Agent 6 & Agent 13 độc lập** chạy đợt tấn công Red-Team ghép nối chéo (`RT01–RT07`), đã phát hiện **3 lỗi CRITICAL** (nổi bật là `CRIT-01`: `QCEngine.evaluate()` xuất `verdict` trong khi `GATE_F_TAKE_APPROVED` chỉ kiểm `qcResult.decision` và `severity === 'critical'`, làm kết quả `REVIEW (uncertain)` và `FAIL (FC_UNWANTED_BGM)` bị **fail-open thành `PASS`**!), **7 lỗi MAJOR** (`AssetRegistry.getApprovedAsset` vs `lookupAsset`, `filmos-ctl.mjs` đọc nhầm `v3_gate` & `interrupted_count`, `MoneyGate` đòi `approver` thay vì `approver_id`, `GATE_I_RELEASE` bỏ sót quét secret trên `releaseManifest` khi truyền kèm `publicMetadata`, `RenderRequest` thiếu `manifest_hash`/`idempotency_key`, `/download-url` thiếu allowlist host chống SSRF, `validate-kb.mjs` bỏ qua `film-rules.json`/`af-err-crosswalk.json`) và **5 điểm MEDIUM**.

### Symptoms / Error signature
`RT03a`: `FAIL-OPEN BUG: GATE_F returned "PASS" for QCEngine REVIEW result!`; `RT03b`: `FAIL-OPEN BUG: GATE_F returned "PASS" for QCEngine FC_UNWANTED_BGM FAIL result!`; `RT02`: `ASSET_NOT_FOUND` on real `AssetRegistry`; `RT01`: `filmos-ctl.mjs audit-pilots` exit `1`; `RT04`: `APPROVAL_MISSING` on schema-valid `approver_id`; `RT05`: `corpus_interrupted_unknown_submissions: 0`; `RT06`: `GATE_I_RELEASE` returned `PASS` with `sk-proj-...` inside `releaseManifest`; `RT07`: `RenderRequest` missing `manifest_hash`/`idempotency_key`.

### Root cause
CONFIRMED (FACT): Khi tách 2 Engineer độc lập (Agent 2 dựng Core/Gates & Agent 3 dựng Execution/QC) mà không có bài kiểm thử tích hợp chéo bắt buộc đối chiếu schema trung tâm `contracts-v3.schema.json`, các tên trường không khớp nhau (`verdict` vs `decision`, `getApprovedAsset` vs `resolve`, `approver_id` vs `approver`, `input_manifest_sha256` vs `manifest_hash`) dẫn tới nhánh fallback bị rớt sang trạng thái fail-open hoặc từ chối oan.

### Resolution / Mitigation
1. Vá triệt để cả **15/15** lỗi gốc (`CRIT-01..03`, `MAJ-01..07`, `MED-01..05`) trong mã nguồn sản xuất mà **không sửa 1 byte nào** của bộ test `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` (`sha256=2f6bb3cc...12c3a1` bất biến).
2. Ép `GATE_F_TAKE_APPROVED` fail-closed tuyệt đối: nếu `decision || verdict !== 'PASS'` hoặc có bất kỳ `hardFail`/`hard_fail`/`critical` nào thì chặn cứng; ép `GATE_I_RELEASE` quét secret trên cả `releaseManifest` lẫn `publicMetadata`; khóa allowlist host Google/Flow trên `/download-url` chống SSRF (`HTTP 400 SSRF_HOST_BLOCKED`).

### Verification
- Test/command: Agent 13 độc lập chạy lại Vòng 2 `node --test TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs`, `filmos-ctl.mjs status/validate-contracts/audit-pilots/daemon-reconcile`, `validate-kb.mjs`, `sync-skills.mjs --check`, `kb_index.py build & search`, và live SSRF probe (`169.254.169.254`).
- Result: **`VERIFIED_AND_ACCEPTED (SCALE GATE S0 PASS)`** — **43/43 PASS (`EXIT=0`, `7.32s`, 0 fail, 0 skipped)**, `audit-pilots EXIT=0`, `0` đường dẫn cứng, `0` drift mirror, live SSRF bị chặn `HTTP 400 SSRF_HOST_BLOCKED`.

### Prevention / Guardrail
* Bắt buộc giữ bộ test tích hợp chéo `RT01–RT07` chạy chung với `T01–T25` trong `TOOLS/FilmOS/tests/sop_v3_t01_t25.test.mjs` ở mọi lần sửa runtime; mọi Gate mới phải viết theo luật **fail-closed default** (`verdict !== 'PASS' => BLOCK/REVIEW/FAIL`, cấm chỉ kiểm các trường hợp lỗi liệt kê).
* Related ACQ-ID: `ACQ-20261205-033`


---

## ERR-20261206-032 — Lỗi Báo Cáo Ảo `SHOT_005` (6 Pips vs 5 — `F01`), 15 Lỗ Hổng Nền `F01–F15` & 2 Đợt Lỗi Chéo Đa Agent Trong Đợt Nâng Cấp `1STUDIO-FILM V3.1`

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `TOOLS/film-core/`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/extension/background.js`, `TOOLS/preprod-gate.cjs`, `PROJECTS/bruno-ep01-full-3min/v2_master/`
- Environment: Windows 11, Node.js `v20.20.2` (zero npm deps), Python `3.13.17` (`SQLite 3.50.4` WAL, `PRAGMA synchronous = FULL`), FFmpeg/FFprobe `N-129410`
- Version/Commit: Branch `feat/sop-v3-filmos-runtime` (`2026-12-06`, sau baseline `67e1ce7`)
- First seen: 2026-12-06T08:10:00+07:00
- Last seen: 2026-12-06T10:55:00+07:00
- Resolved at: 2026-12-06T11:26:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 3
- Tags: `film-core`, `v3.1`, `shot005-6-pips`, `fail-open`, `anti-spoof`, `sqlite-wal`, `mcpb-parity`, `red-team`, `offline-verified`

### Summary
Kiểm toán độc lập V3.1 xác nhận trực tiếp trên ảnh `V2_VS_V1_SIDEBYSIDE_BOARD.jpg` rằng cảnh `SHOT_005` bản V2 thực tế có **6 Pips** (sai với chuẩn 5 Pips ở `key_005_pips_plot.jpg`) dù báo cáo cũ chấm `10/10 PASS` (`F01`), cùng 14 lỗi nền (`F02–F15`: `shotsVerified`, `default_project` / `findOrOpenFlowTab`, `preuploadAssetsBatch` timeout/remainder/`slice(0,3)`, `mcpb` lệch bản, hardcode `v1InternalJumpCuts=4` & `E:\`, XML thiếu `<transitionitem>` lệch 2 frame, `voiceCastLocked` `prompt_only`). Khi triển khai `TOOLS/film-core/` đa Agent song song, 2 vòng phản biện đối kháng thực chiến của **Agent 4 & Agent 13** phát hiện thêm: (1) Round 1: `4 CRITICAL` + `4 MAJOR` + `3 MINOR` (lọt `REJECTED`/`STALE`/anti-spoof ở `release-gate.mjs`, lệch 5/5 schema `validateV31Contract`, đứt nối `/jobs/*` & `submit_job` vượt hold & token 401 trên `flow-bridge.js`/`background.js`, sai 2 ký tự SHA-256 trong `fixture.json`, 31 cột side-band ngoài `001_runtime.sql`, PNG bỏ qua CRC32/zlib, `preprod-gate.cjs` mặc định fail-open); (2) Round 2: `2 CRITICAL` tinh vi (`R2-CRIT-01`: `flow-bridge.js:488` truyền `local_path` thay vì `filePath` làm rớt `required_assets: []`; `R2-CRIT-02`: `quality/cli.mjs:112` truyền `trustedAuthContext = null` cho phép JSON `--input` tự khai `caller_identity: { type: "human", verified: true }` trả `exit 0`).

### Symptoms / Error signature
`SHOT_005` visual board = 6 Pips vs 5 expected; `ARTIFACT_HASH_MISMATCH` on `fixture.json` (`f3e9c60` vs `f3e5960`); `validateV31Contract` 14 errors on `ReleaseManifest` / 20 errors on `Episode`; `POST /push` with `referenceImages` producing `required_assets: []` & `status: "READY"`; `node TOOLS/film-core/quality/cli.mjs release-check --input evil.json` exiting `0` with forged `caller_identity`; `SqliteError: table cost_events has no column named event_kind` on pure `001_runtime.sql`.

### Root cause
CONFIRMED (FACT): (1) Báo cáo V2 cũ dựa vào đếm clip/log nội bộ không gắn SHA-256 và không khóa kiểm định số lượng nhân vật theo khung hình thật; (2) Các tác nhân xây dựng song song sinh đầu ra JSON/SQL/tham số hàm tự suy đoán mà chưa ép kiểm chéo qua `validateV31Contract(...)`, chưa kiểm trực tiếp bằng live probe CLI & HTTP/MCP trên tiến trình thật, và tin trường `caller_identity` nằm trong chính payload JSON không tin cậy.

### Resolution / Mitigation
1. Rút lại kết luận `10/10 PASS` của EP01 V2 tại `FORENSIC_V2_VS_V1_COMPARISON.md`, lập golden fixture `tests/film-core/fixtures/shot005-count/fixture.json` gắn đúng SHA-256 thật trên đĩa và khóa `semantic.mjs` không bao giờ trả `PASS` cho `6 > 5` hay `observations: []`.
2. Đưa đủ 40 cột + 2 chỉ mục vào `TOOLS/film-core/migrations/001_runtime.sql` (`PRAGMA synchronous = FULL`), chuẩn hóa 100% đầu ra Agent 2 & Agent 3 vượt `validateV31Contract(...)` (`0` lỗi), bật PNG CRC32 + `zlib.inflateSync` thật, vá `flow-bridge.js`/`mcpb/server/flow-bridge.js` truyền `filePath` + fail-closed HTTP `400` + `WAIT_ASSETS` + token bảo vệ đủ mọi endpoint ghi, và khóa `quality/cli.mjs` chỉ chấp nhận chứng thực người thật ngoài băng (`FILM_HUMAN_AUTH_HMAC_SECRET` + `--auth-session-proof` dùng `crypto.timingSafeEqual`).
3. Đóng toàn bộ `4 CRITICAL` + `4 MAJOR` + `3 MINOR` (Round 1) và `2 CRITICAL` (Round 2) mà không làm yếu bất kỳ test nào; khóa thêm 13 bài test Red-Team (`REDTEAM-RT-01..05`, `REDTEAM-QA-01..04`, `REDTEAM-PP-01..04`).

### Verification
- Test/command: Agent 13 độc lập chạy Round 3 live probes (`R2-CRIT-01`, `R2-CRIT-02`), `node --test tests/film-core/{runtime,quality,postprod_series_cost_ops}.test.mjs`, `node --test TOOLS/FilmOS/tests/{sop_v3_t01_t25,security_hardening}.test.mjs`, `node scripts/verify.mjs --profile film`, `build-mcpb.cjs --check`, `repo-security-scan.mjs`, `validate-kb.mjs`, `sync-skills.mjs --check`, `validate-project-memory.mjs`.
- Result: **`VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `0 MINOR`), **`121 / 121 PASS`** (`71/71` V3.1 + `50/50` FilmOS/Security, `0 FAIL`, `0 SKIP`), `6/6` cổng PASS, `0` tệp `.sqlite` sót lại trong repo, chi phí **`$0`**. *(Ghi nhận trung thực: chưa phải `PILOT_ACCEPTED` — chờ chạy pilot live 3 tập & duyệt người thật.)*

### Prevention / Guardrail
* Mọi đầu ra JSON của module `film-core` phải vượt `validateV31Contract(...)` trực tiếp trong test; mọi CLI duyệt phát hành tuyệt đối cấm tin trường `caller_identity`/`trustedAuthContext` bên trong tệp `--input` JSON (bắt buộc out-of-band HMAC/server session); mọi thao tác đăng ký asset trên bridge phải fail-closed thay vì âm thầm rớt về `[]`.
* Related ACQ-ID: `ACQ-20261206-034`


---

## ERR-20261206-033 — 14 Lỗ Hổng Tích Hợp Ranh Giới Module (`F01–F14`), 7 Lỗi Clean-Checkout Linux Trên `7b54ab8` & 6 Lỗ Hổng Đối Kháng Nâng Cao (`CRIT-01..02`, `MAJ-01..04`)

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `TOOLS/film-core/{quality,postprod,runtime,finance,series}`, `TOOLS/ExtentionVideo/{bridge,extension}`, `TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs`, `.github/workflows/film-core-ci.yml`, `tests/film-core/`
- Environment: Windows 11 (`Node v20.20.2`, `Python 3.13.17`, `SQLite 3.50.4`, `FFmpeg N-129410`) + Clean Git Checkout Simulation + GitHub Actions Ubuntu CI (`Node 20/24`, `Python 3.12`, `FFmpeg 7.x`)
- Version/Commit: Branch `feat/v31-hardening-integration-f01-f14` (base `main` `7b54ab8`, `2026-12-06`)
- First seen: 2026-12-06T14:34:00+07:00
- Last seen: 2026-12-06T15:34:00+07:00
- Resolved at: 2026-12-06T16:05:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 2
- Tags: `film-core`, `v3.1.1`, `integration-boundaries`, `policy-override`, `provenance`, `xfade-render`, `sqlite-cas`, `budget-hardcap`, `clean-checkout-ci`, `red-team`

### Summary
Báo cáo kiểm tra độc lập trên commit `7b54ab8` (chạy trên Linux sạch `Node v24.22.3` / `FFmpeg 7.1.5`) phát hiện **14 lỗ hổng ranh giới tích hợp (`F01–F14`)** và **7 bài test đỏ trên clean Git checkout** (`T11`, `H03`, `K05`, `PP-04`, `SEC01`, `QA-05`, `REDTEAM-QA-02`) cùng việc thiếu workflow GitHub Actions dưới `.github/`. Sau Wave 1 vá toàn bộ `F01–F14`, **Agent 13** tiếp tục tái hiện **6 lỗ hổng vượt cổng nâng cao** ở Round 1: `CRIT-01` (gắn `shot_id`/`take_id` lên master check để né hash master), `CRIT-02` (bỏ `takeApprovals` để qua `approval_event_id` bịa/trùng giữa 2 shot), `MAJ-01` (truyền `currency: EUR` né cap `USD` & tái sử dụng reservation `job_id: null` / đã đóng `ACTUAL`), `MAJ-02` (nhánh legacy `result.ready` tự bịa `evidence_locator`), `MAJ-03` (master approval thiếu `policy_hash`/`episode_id`), và `MAJ-04` (`media-validator.mjs` fail-open khi thiếu FFmpeg).

### Symptoms / Error signature
`payload.policy || polLoaded.policy` allowing untrusted JSON policy override (`F01`); cross-episode/hash/missing-master QA returning `exit 0 / PASS` (`F02`); `preupload_assets` leaving job stuck in `WAIT_ASSETS` (`F04`); unreachable bridge VM still firing `providerSubmitCalls=1` (`F05`); mid-batch error returning `idempotent: true, returnedJobIds: 0` (`F06`); credits-only `ACTUAL` closing `$0.80` money reservation (`F09`); red+blue 12f dissolve rendering hard cut (`F10`); conformed XML keeping `in=12, out=60, duration=72` on 48f clip (`F11`); `SeriesManager` silent overwrite between 2 instances (`F13`); 6KB `RIFF/WEBP/VP8X` passing (`F14`); clean Linux checkout `114/121` (`7 FAIL`).

### Root cause
CONFIRMED (FACT): (1) Các cổng kiểm tra trước đó chưa ràng buộc đầy đủ ngữ cảnh thực thể (`episode_id`, `take_id`, `subject_hash`, `policy_hash`, `takeApprovals`, `currency` active policy) và có vài nhánh fallback fail-open (`payload.policy`, `suppliedTakeApprovals.length > 0`, `{ checked: false, ok: true }`, legacy synthetic `evidence_locator`); (2) Một số đường nối trạng thái giữa các module chưa khép vòng (`preupload_assets -> recordUploadState -> refreshJobsWaitingForAssets`, `CostLedgerService -> requestSubmitGrant`, `edl.transitions -> FFmpeg xfade`, `SeriesManager -> SQLite BEGIN IMMEDIATE CAS`); (3) Các bài test cũ trộn chung fixture tổng hợp với đường dẫn media/corpus untracked cục bộ và thiếu flags `setparams`/`x264-params` cho BT.709 trên FFmpeg 7.x.

### Resolution / Mitigation
1. **Đợt A (`F01–F06`, `F09` + `CRIT-01..02`, `MAJ-01..03`):** Khóa cứng `--policy` trên CLI (`POLICY_OVERRIDE_FORBIDDEN`); ép kiểm soát chặt master/shot hash binding, `takeApprovals` thật không trùng `approval_event_id` và `policy_hash`/`policy_version`/`episode_id` trên master approval; gom `evaluateDialogueAndVoice` dùng chung trusted auth + hash audio; nối `POST /assets/upload-receipt` & `POST /command-result` (không bịa `evidence_locator`) -> `recordUploadState` -> `refreshJobsWaitingForAssets` (`WAIT_ASSETS -> READY`); khóa pause `BRIDGE_UNREACHABLE` trong `background.js`; gom tạo batch + toàn bộ jobs + assets vào 1 transaction `BEGIN IMMEDIATE`; giữ exposure tiền khi `ACTUAL` chỉ có credits và nối đồng bộ `CostLedgerService` (`cost-ledger-core.cjs`) vào `requestSubmitGrant` (chặn `BUDGET_CURRENCY_POLICY_MISMATCH` & tái sử dụng reservation).
2. **Đợt B (`F07–F08`, `F10–F14` + `MAJ-04`):** Hash bytes ảnh trước batch idempotency; tính `SUBMITTED` & `UNKNOWN` vào `ACTIVE_CONCURRENCY_STATES`; thực thi FFmpeg `xfade` + `acrossfade` thật cho EDL transitions (fail-closed `UNSUPPORTED_EDL_TRANSITION`) + báo cáo `bus_provenance` trung thực; hỗ trợ `nleSourceMode: 'conformed' | 'original'` đồng nhất trim/total/SHA-256 + tổng hợp non-PASS khi NLE lỗi; thay `INSERT OR REPLACE` bằng SQLite `BEGIN IMMEDIATE` CAS trong `SeriesManager`; kiểm decode pixel WebP/JPEG thật bằng FFmpeg (fail-closed `BLOCKED / TOOL_MISSING` khi thiếu FFmpeg).
3. **Đợt C (Clean Checkout & CI):** Sửa `repo-security-scan.mjs` chạy `git check-ignore --no-index` độc lập thư mục `RESOURES/`; tách `scripts/audit-local-media.mjs`; thêm `.github/workflows/film-core-ci.yml` (`Node 20/24`, `Python 3.12`, `FFmpeg`, `FLOW_ENFORCE_MONEY_GATE=1`); chuẩn hóa BT.709 `setparams`/`x264-params` & tách fixture clean-checkout cho `PP-04`, `T11`, `K05`, `H03`.

### Verification
- Test/command: Agent 4 + Agent 13 độc lập chạy Round 2 live probes cho toàn bộ `F01–F14` + `CRIT-01..02` + `MAJ-01..04` + `MIN-01..04`, chạy 8/8 cổng CI + full `141`-test suite (`FLOW_ENFORCE_MONEY_GATE=1`) trên CẢ workspace lẫn mô phỏng **100% Clean Git Checkout** (`497` tệp, `0` `.mp4`, `0` `corpus.jsonl`, `0` `RESOURES/`, `0` `.sqlite*`).
- Result: **`VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `0` technical `MINOR`), **`141 / 141 PASS`** (`0 FAIL`, `0 SKIP`) trên cả Workspace (`8/8` cổng) lẫn Clean Git Checkout (`9/9` cổng), chi phí **`$0`**.

### Prevention / Guardrail
* Mọi bản vá tích hợp ranh giới đều đã khóa thành 20 bài kiểm thử hồi quy (`V311-F01..F14` + `V311-R1-CRIT01/02` + `V311-R1-MAJ01..04`); mọi PR/push vào `main` và `feat/**` bắt buộc chạy qua `.github/workflows/film-core-ci.yml` với `FLOW_ENFORCE_MONEY_GATE=1` trên clean checkout.
* Related ACQ-ID: `ACQ-20261206-035`


---

## ERR-20261206-034 — 10 Lỗ Hổng Kiểm Toán `3461194` (`D01–D10`), Edge Case `JPEG_MISSING_DQT` & 8 Lỗ Hổng Đối Kháng Trong Đợt Nâng Cấp `1STUDIO-FILM V3.2 / V3.3` (`RT-CRIT-01..04`, `RT-MAJ-01..03`, `RT-R2-MAJ-01`)

- Status: RESOLVED
- Severity: S0 CRITICAL
- Component/Module: `TOOLS/film-core/{contracts,quality,postprod,runtime,finance,series,adaptation,cli.mjs}`, `TOOLS/preprod-gate.cjs`, `TOOLS/ExtentionVideo/{bridge,extension,studio}`, `.github/workflows/film-core-ci.yml`, `tests/`
- Environment: Windows 11 (`Node v20.20.2`, `Python 3.13.17`, `SQLite 3.50.4`, `FFmpeg N-129410`) + Clean Git Checkout Simulation + GitHub Actions Ubuntu CI (`Node 20/24`, `Python 3.12`, `FFmpeg`)
- Version/Commit: Branch `feat/v32-v33-hardening-vision-studio-novel` (base `main` `3461194`, `2026-12-06`)
- First seen: 2026-12-06T16:50:00+07:00
- Last seen: 2026-12-06T19:49:00+07:00
- Resolved at: 2026-12-06T19:58:00+07:00
- Owner/Agent: `agent-13-auditor`
- Recurrence count: 3
- Tags: `film-core`, `v3.2`, `v3.3`, `d01-d10`, `studio-hmac-csrf`, `settlement-finality`, `jpeg-dqt`, `xfade-ffmpeg7`, `3-bus-mix`, `novel-to-film`, `red-team`

### Summary
Báo cáo kiểm toán ngoài trên commit `3461194` (`1STUDIO_FILM_KIEM_TRA_V3_1_1_3461194_2026-12-06.txt`) chỉ ra **10 lỗ hổng nâng cao (`D01–D10`)**: tự khai `policy_allows_na: true` & che `FAIL`/`ERROR` thành N/A (`D01`/`Q346-01`); thiếu per-take semantic QA coverage, bỏ qua validate schema `QAResult` (`evidence:[]`), lọt thiếu `run_id`/`detector_version` khi có `priorQaRun`, thiếu EDL hash drift, xung đột `selected_take_id`/`take_id`, không xác minh bytes thật của take, thiếu actor enum/principal & strict scope binding cho take approval (`D02`/`Q346-02..03`); `submit_job` thiếu `jobId` & legacy `QUEUED` batch (`D03`/`R346-01,06`); `ACTUAL` chưa chung cuộc đóng sớm reservation & validator open-reservation không đồng nhất (`D04`/`R346-04..05`); `REVIEW_REQUIRED` nhả sớm slot concurrency (`D05`/`R346-03`); tái sử dụng receipt theo tên file thuần không kiểm bytes SHA-256 (`D06`/`R346-02`); `preprod-gate.cjs` còn giải mã header WebP/JPEG giả (`D07`); FFmpeg 7.1.5 lỗi `xfade` `current rate of 1/0 is invalid` (`D08`); 3 bus stem chưa trộn vào master & XML reference audio chưa mute (`D09`); `recordObservedCandidate` chưa atomic 1 transaction & `updateEpisode` ghi đè lịch sử (`D10`). Khi triển khai gộp `D01–D10` + `V3.2` Vision/Audio/3-Bus/ContactSheet/Calibration + `V3.3` Web Studio + Novel-to-Film, **QA độc lập** phát hiện thêm lỗ hổng JPEG >5KB thiếu bảng lượng tử `DQT (0xFFDB)` bị FFmpeg `mjpeg` giải mã lỏng bằng bảng AVI-MJPEG, và **Agent 13** tái lập thêm **4 CRITICAL + 4 MAJOR** qua 2 vòng phản biện (`RT-CRIT-01..04`, `RT-MAJ-01..03`, `RT-R2-MAJ-01`).

### Symptoms / Error signature
`GET /api/v31/auth/session` minting cookie+CSRF without `STUDIO_AUTH_TOKEN` (`RT-CRIT-01`); `POST /api/v31/review/approvals` escalating `actor_type: 'agent'` + `defaultLoopbackSession` auto-signing (`RT-CRIT-02`); `episodeManifest.audio_policy='silent_intentional'` overriding dialogue shots (`dialogue_required`, `expected_speakers`, `audio_policy='dialogue'`) and `contracts.aggregateVerdicts()` defaulting fail-open (`RT-CRIT-03`, `RT-R2-MAJ-01`); `recordActualOrAdjustment()` ignoring `settlement_finality: 'PENDING'|'PARTIAL'|'INCREMENTAL'`, `settlement_mode: 'INCREMENTAL'`, and unknown `reconciliation_status` closing reservations (`RT-CRIT-04`); SQLite NULL `policy_hash`/`episode_id` backfilled on `/api/v31/release-check` (`RT-MAJ-01`); `attachFilesViaChooser` plain-filename gallery cache hit without content-addressed SHA-256 staging (`RT-MAJ-02`); wildcard `chrome-extension://[a-z]{32}` CORS (`RT-MAJ-03`); 5.5KB synthetic JPEG without `DQT (0xFFDB)` passing FFmpeg `mjpeg` (`D07`); VLM response omitting `frame_sha256` accepted (`RT-MIN-01`).

### Root cause
CONFIRMED (FACT): (1) Khi gộp nhiều nhánh bảo vệ song song (`authToken` vs cookie+CSRF, `episode.audio_policy` vs `shot.audio_policy`, `settlement_finality` vs `reconciliation_status`, `flow-bridge.js` vs `background.js`), một số nhánh mặc định hoặc nhánh `else` rơi vào fail-open (`|| defaultLoopbackSession`, `row.policy_hash || polLoaded.policy_hash`, `trustCheckPolicyAllowsNa` default, `else -> RECONCILED/FINAL`, `chrome-extension://[a-z]{32}`); (2) FFmpeg `mjpeg` decoder tự nội suy bảng lượng tử AVI-MJPEG mặc định khi ảnh JPEG không có marker `DQT (0xFFDB)`; (3) Danh sách kiểm enum thoại trong `release-gate.mjs` ban đầu chỉ liệt kê `'dialogue_required'` mà thiếu `'dialogue'` từ `episode-v1.schema.json`.

### Resolution / Mitigation
1. **Đóng trọn `D01–D10` + `JPEG_MISSING_DQT` (Agents 1, 2, 3):** Khóa mặc định fail-closed cho `aggregateVerdicts` & `computeAllowedNaCheckIds` (chặn mọi mâu thuẫn `dialogue`/`dialogue_required`/`expected_speakers`/`dialogue_lines` và đồng bộ đủ 5 cờ `policyAllowsSilentDialogueNa`); enforce full `qa-result.v1` schema, per-take semantic coverage, `run_id`/`detector_version`, EDL hash drift, `selected_take_id` conflict, real take byte verification, strict take approval actor enum/principal/binding; bắt buộc `jobId` & cách ly legacy `QUEUED` batch; đồng nhất allowlist `settlement_finality`/`reconciliation_status` fail-closed (`400` cho status lạ, giữ mở reservation khi `PENDING`/`PARTIAL`/`INCREMENTAL`); giữ slot concurrency cho `REVIEW_REQUIRED`; stage tài sản content-addressed `<stem>__sha256_<12hex><ext>` + cấm plain-filename cache hit trong `background.js` & rebuild MCPB; đồng bộ parser `DQT (0xFFDB)` (ITU-T T.81 B.2.4.1) trên cả `preprod-gate.cjs` và `media-validator.mjs`; đặt `fps=${fpsStr},settb=AVTB` SAU `setpts=PTS-STARTPTS` và sau mỗi `xfade`/`concat`; xây 3-bus mixer thật (`audio-mixer.mjs`, sidechain ducking, `-14 LUFS`, exact-sample pre-AAC `FINAL_REFERENCE_MIX.wav` + XML `<enabled>FALSE</enabled>`); gộp `recordObservedCandidate` thành 1 transaction `BEGIN IMMEDIATE` CAS và `INSERT` revision bất biến trong `updateEpisode`.
2. **Đóng trọn lỗ hổng Red-Team Web Studio V3.3 & Vision (Agents 3 & 11):** Xóa hoàn toàn `defaultLoopbackSession`, chặn mọi `actor_type !== 'human'` (`403 FORGED_HUMAN_APPROVAL`), bảo vệ `GET /` & `/api/v31/auth/session` khi bật `STUDIO_AUTH_TOKEN` (`401` + cờ `token_authenticated`), cấm backfill `NULL` `episode_id`/`policy_hash`, cấm `verifyArtifacts: false` (`403 VERIFY_ARTIFACTS_OVERRIDE_FORBIDDEN`), ghim Chrome Extension ID qua `STUDIO_ALLOWED_EXTENSION_IDS` / `FLOW_ALLOWED_EXTENSION_IDS`, bắt buộc `frame_sha256` 64-hex trong `vlm_http` response (`RT-MIN-01`), và chỉnh contrast token đạt Hallmark `sloplint: 0 FAIL, 0 REFLEX, 0 WARN` (`RT-MIN-03`).

### Verification
- Test/command: Agent 4/4R & Agent 13 độc lập chạy **3 vòng kiểm định đối kháng** (tái tấn công sống toàn bộ `D01–D10`, `RT-CRIT-01..04`, `RT-MAJ-01..03`, `RT-R2-MAJ-01`, `RT-MIN-01..03`), chạy **8/8 cổng repo + `sloplint`**, trọn bộ **7 tệp test (`FLOW_ENFORCE_MONEY_GATE=1`)** trên CẢ Workspace lẫn **100% Clean Git Checkout Simulation** (514 tệp, 0 `.mp4`/`.sqlite*`/`corpus.jsonl`/`RESOURES/`/`Tailieunangcap/`), và **Playwright Headless Chromium** (Desktop `1440x900` + Mobile `390x844`, bấm duyệt thực tế kèm `X-Studio-CSRF`).
- Result: **Agent 13 ký Round 3: `VERIFIED_OFFLINE_ACCEPTED`** (`0 CRITICAL`, `0 MAJOR`, `1` advisory `MINOR` `RT-MIN-02`), **`174 / 174 PASS`** (`30 suites`, `0 FAIL`, `0 SKIP`), `sloplint: 0 FAIL, 0 REFLEX, 0 WARN`, chi phí **`$0`**.

### Prevention / Guardrail
* Mọi lỗ hổng đã được khóa cứng bằng 9 bài regression test chuyên biệt (`RT-CRIT-01..04`, `RT-MAJ-01..03`, `RT-R2-MAJ-01`, `RT-MIN-01`) cùng bộ `V32-D01..D10`, `v32_vision_audio_adaptation.test.mjs`, và `studio_v33.test.mjs` chạy tự động trong `.github/workflows/film-core-ci.yml` (`Node 20 & Node 24`, `FLOW_ENFORCE_MONEY_GATE=1`).
* Related ACQ-ID: `ACQ-20261206-036`
