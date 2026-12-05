# SECURITY & RIGHTS AUDIT — Kiểm Toán Bảo Mật, Bí Mật & Bản Quyền 7 Lớp (`3c82add`)

> **Task ID:** `A01` / `P0-09` · **Ngày kiểm toán:** `2026-12-05` · **Commit:** `3c82add` (nhánh `feat/sop-v3-filmos-runtime`)  
> **Chính sách Redaction Bắt Buộc:** Tuyệt đối KHÔNG sao chép địa chỉ IP thật, cổng ADB thật, mã pairing, cookie, token hay thông tin cá nhân vào tài liệu này hoặc bất kỳ log/prompt/corpus nào. Mọi giá trị nhạy cảm được che dạng `192.168.x.x:[REDACTED]`, `pairing [REDACTED]`, `code [REDACTED]`.

---

## 1. Phát Hiện Lộ Thông Tin Kết Nối Thiết Bị Trong Repo Công Khai (`CRITICAL / P0`)

Quét trực tiếp cây Git theo dõi tại commit `3c82add` phát hiện **3 vị trí** chứa thông tin kết nối/ghép nối Wireless ADB cho thiết bị kiểm thử Samsung A50 (mở rộng hơn so với báo cáo ban đầu chỉ nêu `README.md:13`):

| Mã phát hiện | Vị trí chính xác trong repo | Nội dung bị lộ (đã redact) | Mức độ | Trạng thái |
| :-: | :--- | :--- | :---: | :---: |
| **SEC-01A** | [README.md](../../README.md) dòng `13` | Thông tin thiết bị Samsung A50: `192.168.x.x:[REDACTED]`, `pairing [REDACTED]`, `code [REDACTED]` | **HIGH** | `CONFIRMED` |
| **SEC-01B** | [.ai/project.yaml](../../.ai/project.yaml) dòng `63–65` | Khai báo `adb_host: "192.168.x.x"`, `adb_connect_port: [REDACTED]`, `adb_pair_port: [REDACTED]` | **MEDIUM** | `CONFIRMED` |
| **SEC-01C** | `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat` dòng `2–4` | Lệnh `adb pair 192.168.x.x:[REDACTED] [REDACTED]` và `adb connect 192.168.x.x:[REDACTED]` viết cứng trong script được Git theo dõi | **HIGH** | `CONFIRMED` |

### Kế Hoạch Khắc Phục Có Kiểm Soát (Không Tự Ý Force-Rewrite Git History)
1. **Bước 1 — Thu hồi / Xoay vòng trên thiết bị thật (Chủ tịch Tony thực hiện):** Vào *Developer Options → Wireless debugging* trên Samsung A50 → tắt bật lại hoặc *Revoke USB/Wireless debugging authorizations* để vô hiệu hóa hoàn toàn mã pairing và phiên ghép nối cũ (nếu còn hiệu lực).
2. **Bước 2 — Làm sạch cây mã nguồn hiện hành (Sau khi Chủ tịch duyệt [ADR-001](../Decisions/ADR-001-film-production-profile.md) mục f):**
   - Thay thông tin cứng tại `README.md:13` và `.ai/project.yaml:63-65` bằng biến môi trường cục bộ (`.env.local` — đã nằm trong `.gitignore:32`) như `ADB_DEVICE_HOST`, `ADB_CONNECT_PORT`.
   - Chuyển `AUTO_RETRY_ADB_SAMSUNG_A50.bat` sang đọc biến môi trường / tham số dòng lệnh thay vì hardcode IP/port/code.
3. **Bước 3 — Khóa chặn tái diễn (Secret Scanner trong CI/`verify.mjs`):** Bổ sung regex chặn IP nội bộ + cổng pairing + chuỗi `adb pair ... <digits>` + token/cookie trước khi commit (`T20`).
4. **Bước 4 — Xử lý lịch sử Git (CHỈ KHI CÓ PHÊ DUYỆT RIÊNG):** Cấm tuyệt đối tự chạy `git filter-repo`, `BFG`, hay `git push --force`. Nếu repo công khai cần tẩy lịch sử commit cũ, Agent 10 lập RFC riêng trình Chủ tịch Tony ký duyệt thời điểm bảo trì và xoay khóa sau khi làm sạch.

---

## 2. Kiểm Toán Đường Dẫn Cookie & Phiên Đăng Nhập (`TOOLS/flow-ctl.mjs` & `RESOURES/`)

### Hiện Trạng Xác Minh Trên Đĩa
- `TOOLS/flow-ctl.mjs` dòng `38–39`, `62–113`, `328–354`: đọc file Netscape cookie tại `RESOURES/flow.google.com_cookies.txt` và xuất `RESOURES/flow.playwright.storageState.json` (chỉ in metadata số lượng/domain ra stdout, không in giá trị cookie).
- Thư mục `RESOURES/` trên máy local hiện chứa **6 file phiên/cookie** (chỉ kiểm metadata tên & kích thước, tuyệt đối không đọc nội dung):
  - `drive.google.com_cookies.txt`, `drive.playwright.storageState.json`
  - `flow.google.com_cookies.txt`, `flow.playwright.storageState.json`
  - `www.youtube.com_cookies.txt`, `www.youtube.com_cookies2.txt`
- **Trạng thái Git:** Đã được `.gitignore` dòng `43–45` (`RESOURES/`, `*cookies*.txt`, `*storageState*.json`) bảo vệ; xác minh `git check-ignore -v RESOURES/` khớp dòng `43`.

### Rủi Ro & Biện Pháp Gia Cố Bắt Buộc
1. **Cô lập tuyệt đối khỏi Knowledge Plane & RAG:** Mọi script ingest, indexer SQLite FTS5, prompt builder, corpus logger và báo cáo QA phải có hard deny-list cho `RESOURES/`, `*cookies*`, `*storageState*`, `.env*`.
2. **Hạn chế lưu cookie văn bản thuần:** Không mở rộng tính năng xuất cookie cho provider mới; ưu tiên dùng hồ sơ trình duyệt Chrome cách ly (`--user-data-dir` riêng nằm ngoài repo) và xoay vòng/xóa file cookie hết hạn định kỳ hằng tháng.
3. **Không dùng session/cookie trái quyền:** Cấm dùng cookie hoặc automation để vượt anti-bot, CAPTCHA, hạn mức (quota), hoặc giới hạn tải xuống của YouTube/Google Flow (tuân thủ nguyên tắc đã áp dụng đúng khi `yt-dlp` gặp cảnh báo anti-bot ở `KB 10`).

---

## 3. Kiểm Toán An Ninh Localhost Bridge & Watchdog (`CRITICAL / P0`)

### 3.1. `TOOLS/ExtentionVideo/bridge/flow-bridge.js` (`127.0.0.1:8765`)

| Mã | Vị trí | Lỗ hổng xác nhận trực tiếp từ mã nguồn | Mức độ | Biện pháp gia cố (Task `A07`) |
| :-: | :--- | :--- | :---: | :--- |
| **SEC-02** | `flow-bridge.js:190` | `res.setHeader('Access-Control-Allow-Origin', '*')` cho phép **mọi trang web bất kỳ** mở trong trình duyệt gửi request cross-origin tới `127.0.0.1:8765` (CSRF cục bộ kích hoạt `/push`, `/command`, `/clear-hold`, hoặc đọc dữ liệu). | **CRITICAL** | Xóa `ACAO: *`. Chỉ cho phép `Origin` khớp đúng `chrome-extension://<PINNED_EXTENSION_ID>` (hoặc không có `Origin` cho CLI local) + bắt buộc header `X-Studio-Bridge-Token` sinh ngẫu nhiên mỗi phiên lưu với quyền file người dùng. |
| **SEC-03** | `flow-bridge.js:212-230` | Endpoint `GET /read-file?path=...` trả nội dung base64 của ảnh trong `PROJECTS/`. Khi kết hợp với `ACAO: *`, trang web độc hại có thể rò rỉ tài sản phim nội bộ. | **HIGH** | Bảo vệ bằng Origin allowlist + `X-Studio-Bridge-Token` + chỉ phục vụ asset nằm trong `asset_registry` đã phê duyệt (không nhận path tự do). |
| **SEC-04** | `flow-bridge.js:233-273` | Endpoint `POST /download-url` gọi `curl.exe` tới **mọi URL `https://` bất kỳ** không có domain allowlist (rủi ro SSRF / ghi file tùy ý vào `PROJECTS/`). | **HIGH** | Khóa chặt allowlist host hợp lệ (`*.googleusercontent.com`, `*.googlevideo.com`, `*.googleapis.com`, `storage.googleapis.com`), chặn dải IP private/loopback/metadata (`127.0.0.0/8`, `169.254.169.254`, `10.0.0.0/8`, `192.168.0.0/16`) và xác thực MIME/magic bytes trước khi lưu. |
| **SEC-05** | `flow-bridge.js:176, 291-293` | `/save-media` ghi thẳng vào hằng số `E:\1studio\PROJECTS\flow-pilot-ep01\clips` (hardcoded) và không kiểm chứng `project_id`/`take_id`. | **MEDIUM** | Bắt buộc truyền `project_id + shot_id + take_id` đã có reservation hợp lệ; dùng `ASSET_ROOT` cấu hình thay vì đường dẫn cứng. |
| **SEC-06** | `flow-bridge.js:426-485` | MCP tool `send_scenes_to_flow` thiếu `referenceImages`, `projectId`, và **không đi qua Money Gate** (cho phép gọi `autoStart: true` không cần `Approval` hash). | **HIGH** | Hợp nhất toàn bộ HTTP `/push` và MCP `send_scenes_to_flow` đi qua cùng lớp `MoneyGate.authorize()` và `ReferenceResolver`. |

### 3.2. `infra/studio-daemon/watchdog-daemon.mjs` (`127.0.0.1:4789`)
- Hiện bind đúng `127.0.0.1:4789` (không mở `0.0.0.0`), nhưng các endpoint mutating (`POST /api/v1/roles`, `/api/v1/recover`, `/api/v1/rescan`) chưa có CSRF token / kiểm tra `Origin`/`Host` (`Host` header check chống DNS rebinding). Cần bổ sung `Host === 127.0.0.1:4789` + CSRF token ở Task `A06`.

### 3.3. Lộ Cấu Trúc Máy Local (Hardcoded Windows Paths)
- Phát hiện **49** liên kết URI file-scheme ổ đĩa Windows trong `PROJECTS/ai-film-knowledge-base/*.md` và đường dẫn cứng `E:\1studio\...` / `E:\ProgramFile\...` trong `TOOLS/preprod-gate.cjs:26,134`, `TOOLS/run-dual-turbo.mjs:22-24`, `TOOLS/ExtentionVideo/bridge/flow-bridge.js:176`, `PROJECTS/flow-pilot-ep01/local-post-produce.mjs:21-27`, `PROJECTS/bruno-ep01-full-3min/v2_master/scenes_ep01_v2_25shots.json`.
- **Hành động:** Chuyển toàn bộ tài liệu dùng chung sang relative links; mọi code runtime mới tại `TOOLS/FilmOS/runtime/` bắt buộc dùng `ASSET_ROOT` / `STUDIO_ROOT` động từ env hoặc `path.resolve(__dirname, ...)`.

---

## 4. Kiến Trúc Phân Tách Bản Quyền 7 Lớp (`7-Layer Rights Governance`)

Mọi tài sản, mã nguồn, model và dữ liệu tại `1STUDIO-FILM` phải được kiểm toán tách biệt trên **7 lớp pháp lý độc lập** — không bao giờ suy diễn quyền thương mại từ lớp này sang lớp khác (ví dụ: repo code MIT ≠ weights được phép thương mại; quyền xem YouTube ≠ quyền train dataset):

| Lớp | Đối tượng kiểm soát | Rủi ro thường gặp | Trường bắt buộc trong `rights-registry.jsonl` |
| :-: | :--- | :--- | :--- |
| **L1** | **Code License** | Copy-left lây nhiễm (`AGPL-3.0`, `ELv2`, `GPL` in-process, `FSL-1.1`, không có `LICENSE`) | `code_license_id`, `isolation_mode` (`in_process \| out_of_process_ipc \| clean_room_only`), `commit_sha` |
| **L2** | **Model Weights License** | Weights Non-Commercial / Research-Only / hạn chế lãnh thổ (EU/UK/KR ban) / giới hạn doanh thu | `weights_revision`, `weights_license_id`, `commercial_threshold`, `territory_restrictions`, `watermark_required` |
| **L3** | **Training Dataset License** | Dữ liệu cào không rõ nguồn, kịch bản/phim/transcript có bản quyền bị đưa vào train/LoRA | `dataset_provenance`, `allowed_for_training` (`false` mặc định nếu không chứng minh), `leakage_checked` |
| **L4** | **Generated Output Terms** | Điều khoản gói SaaS (Free vs Pro/Enterprise) khác nhau về quyền sở hữu thương mại & lưu giữ dữ liệu | `provider_id`, `plan_tier`, `terms_snapshot_date`, `commercial_output_allowed`, `data_retention_policy` |
| **L5** | **Audio, Voice, Music & Likeness Consent** | Clone mặt/giọng người thật không có văn bản đồng ý; dùng nhạc có bản quyền; dữ liệu trẻ em | `consent_record_id`, `voice_music_license`, `expiry_date`, `attribution_required` |
| **L6** | **UI Assets, Fonts & Icons** | Font độc quyền, gói icon CC BY-SA lây nhiễm hoặc cấm dùng làm Logo (`RemixIcon §3.3`) | `asset_license_id`, `logo_use_allowed`, `attribution_text` |
| **L7** | **Trademark & Original IP (`Do-Not-Copy`)** | Tạo hình nhân vật, tên gọi, bối cảnh, câu thoại sao chép IP bên thứ ba | `ip_originality_check`, `do_not_copy_ref`, `legal_reviewer_id` |

### Quy Tắc Trạng Thái Quyền (`Rights Status State Machine`)
- 6 trạng thái hợp lệ: `UNKNOWN` · `RESEARCH_ONLY` · `APPROVED_COMMERCIAL` · `RESTRICTED` · `EXPIRED` · `REVOKED`.
- **LUẬT CỨNG (`T19`):**
  1. **`UNKNOWN` = BLOCKED tuyệt đối** khỏi sản xuất thương mại (Gate A, Gate E, Gate I), khỏi RAG production, và khỏi mọi dataset huấn luyện/fine-tuning.
  2. **`RESEARCH_ONLY` / `RESTRICTED`** (bao gồm toàn bộ video/transcript/frames trong `PROJECTS/fb-ai-filmmaking-distill/` và `PROJECTS/yt-ai-filmmaking-distill/`): chỉ được trích xuất nguyên lý trừu tượng có dẫn chứng và đánh nhãn nguồn; **cấm** dùng media/transcript gốc làm tài sản phim hoặc dataset training.
  3. **`REVOKED` / `EXPIRED`**: kích hoạt event chặn retrieval/render/export ngay lập tức và ghi audit log.
  4. **Prompt Injection Defense:** Mọi tài liệu bên ngoài (README GitHub, phụ đề video, phản hồi provider) được gắn nhãn **untrusted data** — tuyệt đối không được thực thi như chỉ thị hệ thống.

---

## 5. Backlog Tái Thẩm Định Nguồn Upstream (`59 Repo GitHub` + `35+ Hugging Face Weights`)

Hiện tại các tệp KB `05`, `06`, `08`, `10` ghi nhận kết quả kiểm toán trước đó (phân loại nhóm MIT/Apache-2.0 sạch, nhóm GPL phải cách ly tiến trình `127.0.0.1`, và danh sách cấm cứng như `MMAudio`, `FLUX.2-dev`, `Qwen-Image-2.1`, họ `Tencent Hunyuan`, `OpenMontage` AGPL, `waoowaoo` ELv2, và mã vượt anti-bot `hijack_bypass.js` của `crisng95/flowkit`). Tuy nhiên ở cấp độ quản trị kiểm chứng bằng máy tại `3c82add`:

- **Trạng thái hiện tại:** `UNKNOWN / REVALIDATION_REQUIRED` (chỉ có 2 repo vendored trong `TOOLS/UPSTREAM_SOURCES.md` được pin commit SHA: `ExtentionVideo@9d0f8f3` và `FilmOS@0c2b498`).
- **Backlog tái thẩm định (thuộc `A02` & `B05`, ưu tiên theo nhu cầu thực chiến — không cài bừa tất cả 35+ weights):**
  1. **Đợt 1 (Ưu tiên cao — phục vụ P0/P1 trực tiếp):** Pin commit SHA + snapshot `LICENSE` + kiểm chứng điều khoản thương mại hiện hành cho bộ stack dùng thực tế: Google Flow / Veo 3.1 (gói tài khoản đang dùng), FFmpeg (`out_of_process` LGPL/GPL build check), `Fun-CosyVoice3` / `VieNeu-TTS` / `ACE-Step 1.5 XL` (nếu tích hợp local audio), 1 provider video API/local thứ hai (`B01`), và bộ script trong `PROJECTS/fb-ai-filmmaking-distill/` + `yt-ai-filmmaking-distill/`.
  2. **Đợt 2 (Phục vụ Previs & Finishing P1):** Pin revision & kiểm `trust_remote_code` / định dạng an toàn (`.safetensors`, cấm nạp `.pt/.pkl` không kiểm duyệt) cho Blender MCP (`DISABLE_TELEMETRY=true`), `sirioberati` Three.js, `HyperFrames`, `OpenFilm`, `SeedVR2` / `FlashVSR+`.
  3. **Đợt 3 (Phục vụ P2 Web/LoRA):** Pin revision cho `HBAI-Ltd/Toonflow-app` (MIT), `ostris/ai-toolkit` (MIT) trước khi mở `C03/C04`.
  4. **Cơ chế hết hạn:** Mọi bản ghi trong `rights-registry.jsonl` và `model-capabilities.jsonl` phải có `verified_at` & `review_due_at` (tối đa 90 ngày hoặc ngay khi đổi provider/terms/region). Không bao giờ gắn nhãn *"100% sạch pháp lý"* nếu chưa hoàn tất đủ 7 lớp và có reviewer độc lập xác nhận.


---

## 6. Cập Nhật Dọn Dẹp Ổ Đĩa & Gia Cố Bảo Mật S1 (`2026-12-06`)

### 6.1. Dọn Dẹp An Toàn Tài Nguyên Nặng Đã Chưng Cất / Tạm Thời (`0` file Git bị ảnh hưởng)
Đã kiểm tra `git ls-files` xác nhận `tracked=0` trước khi xóa toàn bộ **13 thư mục rác/trung gian** đã chưng cất xong (giữ nguyên 100% file theo dõi trong Git, Pre-Prod 6-Pack `assets/`, toàn bộ clip & Master V1/V2 + Premiere XML + 3 WAV Stems, `forensic_audit_24fps/boards/`, `flow-pilot-ep01/clips/`, `corpus.jsonl`, phụ đề text `.srt/.json`, và `Tailieunangcap/`):

- `PROJECTS/yt-ai-filmmaking-distill/{frames_24fps, videos, audio, scenes}`: **`8,637.96 MB`**
- `PROJECTS/fb-ai-filmmaking-distill/{frames_24fps, videos, audio, scenes}`: **`6,418.36 MB`**
- `PROJECTS/bruno-ep01-full-3min/{post_work, v2_master/post_work, forensic_audit_24fps/frames_24fps}`: **`2,055.38 MB`**
- `PROJECTS/flow-pilot-ep01/post_work`: **`162.77 MB`**
- `PROJECTS/ai-film-knowledge-base/repos` (4 repo clone đã chưng cất xong, đồng thời xóa luôn file `flowkit/hijack_bypass.js` không dùng ra khỏi đĩa): **`603.29 MB`**
- **Tổng giải phóng:** **`17,877.75 MB` (`17.46 GB` dữ liệu file; dung lượng trống ổ `E:` tăng từ `242.019 GB` $\rightarrow$ `260.093 GB`, tức `+18.074 GB` thực tế)**.

### 6.2. Kết Quả Kiểm Toán & Gia Cố Bảo Mật (`TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs`)
- **Quét toàn bộ `439` file theo dõi Git (`395` file text):** **`0` CRITICAL** (`0` OpenAI/Google/GitHub/Slack/AWS key, `0` Private Key, `0` cookie/sqlite bị track, `0` Live AdMob ID thật, `RESOURES/` xác nhận `gitignored: true`).
- **Đóng 100% lỗ hổng `WILDCARD_CORS` trong mã thực thi (`SEC-02`):** Đã vá sạch cả 3 server local (`TOOLS/ExtentionVideo/bridge/flow-bridge.js`, `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js`, `TOOLS/ExtentionVideo/studio/server/index.js`) — `0` hit wildcard CORS trong toàn bộ file code.
- **Hoàn tất 4 mục gia cố Live-Bridge S1 (`SEC01–SEC07` PASS):**
  1. `X-Studio-Bridge-Token` (`FLOW_BRIDGE_TOKEN`, so sánh timing-safe `crypto.timingSafeEqual`, trả `HTTP 401 BRIDGE_AUTH_REQUIRED`).
  2. Pin Chrome extension ID (`FLOW_ALLOWED_EXTENSION_IDS`, trả `HTTP 403 CORS_ORIGIN_FORBIDDEN` với extension ngoài danh sách).
  3. Chống SSRF tại `/download-url` (`ALLOWED_DOWNLOAD_HOST_RE`, đã test live chặn `169.254.169.254`, `evil.attacker.example`, `localhost` với `HTTP 400 SSRF_HOST_BLOCKED`).
  4. Chế độ chặt `--strict-v3` / `FLOW_ENFORCE_MONEY_GATE=1` / `FLOW_STRICT_SAVE_DIR=1`: bắt buộc `approvalId` + `reservationId` tại `/push`, `flow-ctl.mjs push` và MCP `send_scenes_to_flow` (đã mở rộng đủ `inputSchema`), bắt buộc `saveDir` tại `/save-media`, và kiểm cryptographic `Approval` (hash + expiry) trong `preprod-gate.cjs:verifyPreprodGate`.
- **Tồn đọng chờ Human Pin (`ADR-001` mục f):** Còn các chuỗi ADB pairing thiết bị Samsung A50 cục bộ trong tài liệu/script nền (`README.md:13`, `.ai/project.yaml:63-65`, `NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat`, `Task.txt`, `goals.md`, `Docs/`, `PROJECT_ERROR.md`, `ACQUIREMENTS.md`) — giữ nguyên không sửa lõi cho tới khi Chủ tịch duyệt `ADR-001` và xoay vòng pairing trên máy Samsung A50.
