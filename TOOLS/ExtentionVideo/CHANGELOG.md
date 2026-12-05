# Changelog

## [Unreleased]

### 2026-08-28 — v1.4.0: Ghi corpus JSONL + nút verdict đạt/hỏng (FilmOS TASK-001 — ngoại lệ freeze duy nhất đã duyệt, D-C1)
- **Bridge:** endpoint mới `POST /corpus` — append JSONL vào `FilmOS/Docs/superpowers/research/corpus/corpus.jsonl` (đổi bằng env `FLOW_CORPUS_PATH`); dedupe theo `event_id`, serialize append, `/health` thêm mục corpus. Validate chặt: event phải có `type` string — chặn rác vào ground-truth (bug bắt được bằng test: `{"events":"not-an-array"}` từng lọt thành dòng rác).
- **Extension background:** sự kiện corpus đệm BỀN trong `chrome.storage.local` (`corpusBuffer`, cap 500), flush theo alarm bridgePoll 30s + ngay sau enqueue — at-least-once, bridge tắt không mất sự kiện. Mỗi attempt gửi cảnh (kể cả retry — take ≠ test) ghi 1 dòng `generation` {ts, prompt nguyên văn, shot_label, status, account, batch}. Queue thêm `batchId` bền (epoch đổi mỗi lần ▶, batchId thì không). Handler mới `setVerdict`.
- **Popup:** cảnh đã gửi ✅ có nút 👍 Đạt / 👎 Hỏng (👎 hỏi lý do, Enter lưu, Escape hủy; badge bấm để đánh lại); draft lý do sống sót khi list re-render giữa lúc queue chạy.
- **Options:** trường "Nhãn tài khoản Veo" (`accountLabel`) ghi vào mỗi dòng corpus — đổi khi đổi tài khoản Google trên Flow.
- Test: `node --check` 4 file + **15/15 test chức năng bridge** trên port test 8799 (batch, dedupe flush lặp, object đơn, validate rác → 400, /push /pending /ack /health nguyên vẹn, restart-không-trùng-dòng, append-fail-không-nuốt-event).
- **Review đối kháng** (workflow 4 lăng kính × 3 skeptic; 57/70 agent verify bị giới hạn phiên nên phần chưa verify được thẩm định tay) — đã sửa hết:
  - 🔴 `corpusSeen` đánh dấu trước `appendFile` → một lần ghi fail (file bị khóa/hết đĩa) làm mất sự kiện vĩnh viễn → chỉ đánh dấu SAU khi append thành công.
  - 🟠 Gói `flow-bridge.mcpb` (đường cài chính thức) vẫn là bridge cũ không có `/corpus` → đồng bộ `mcpb/server/` + đóng gói lại (manifest 1.1.0). **Máy đã cài mcpb cũ cần cài lại file .mcpb mới.**
  - 🟡 Dedupe chỉ trong RAM → bridge restart đúng cửa sổ hẹp sinh dòng trùng → mồi `corpusSeen` từ 256KB cuối file khi khởi động.
  - Cảnh `submitting` mồ côi (worker chết giữa lúc gửi — có thể ĐÃ tốn credit) trước đây không để lại dấu vết → ghi dòng `status: "interrupted"` (cả đường dọn ở processNext lẫn 🔁 Thử lại).
  - `setVerdict` đảo thứ tự: ghi corpus TRƯỚC, cập nhật badge UI sau (ground-truth ưu tiên hơn UI).
  - Queue tạo trước v1.4.0 chưa có `batchId` → pin một lần trong ▶ Chạy (kẻo mỗi lần Tiếp tục đổi giá trị, corpus không join được).
  - Draft lý do 👎 khóa theo cả batch + itemId — queue bị thay bằng đợt mới thì draft cũ không bung nhầm lên cảnh cùng số thứ tự.

### 2026-08-27 (muộn) — Nạp FilmOS Reference System Spec v1.0 (user bổ sung)
- Trích `docs/updateFilmOS_Reference_System_Spec_v1.0.docx` → `docs/specs/filmos-reference-system-extracted.md`: schema ReferenceAsset (19 role, scope, version, pinned/priority/replaceable), Reference Registry (thư mục = physical, DB = nguồn sự thật), Selector pipeline (query→filter→rank→budget→bundle) + bảng ưu tiên theo loại shot, provider-profiles/*.json + compiler Veo/Seedance/Kling, **Shot Manifest v1** (contract trung tâm, có qc_contract + continuity must_preserve/must_not_change), import auto-classify + human confirm, learning loop reference_usage→corpus, AUTHORITY ORDER (Human Pin → Canon → ... → LLM), DB 8 bảng, checklist v1.
- **Đối chiếu với 18 quyết định review: khớp lớn** — spec đã tự hấp thụ 1A (profile riêng Google Flow UI/extension, "Veo compiler trước vì đang là pipeline sản xuất"), 2A (observed sau PASS ≠ storyboard dự kiến), 4A (schema versioned), 7A (capability là data + runtime_verified), T1/#9 (corpus learning), T2 (human pin đỉnh authority). **5 bổ sung cần cho v1.1**: scorer contract trong qc_contract; bảng provider_bindings (Kling element_id hết hạn 30 ngày); x_provider trong manifest; scope thêm sequence/beat (8B); ngưỡng 0.90/0.88 chờ pre-study.
- Xác nhận docx kiến trúc gốc (re-save 16:21) chưa tích hợp review — T3 đổi thành "soạn V1.1 HỢP NHẤT" (Reference System cho sẵn ~40% nội dung).

### 2026-08-27 (khuya) — FilmOS V1.0: đọc tầm nhìn + eng-review đầy đủ + chưng cất otherskill/3
- Trích `AI_Film_Factory_FilmOS_System_Architecture_V1.0.docx` (tầm nhìn của chủ dự án — hệ điều hành xưởng phim AI: Film DSL, 32 phòng ban, Continuity Engine, QC/Retake, 8 phase tới Enterprise) → `docs/specs/filmos-v1-extracted.md`.
- **Chạy /plan-eng-review trọn quy trình** (4 section + outside voice Claude subagent): 10 findings + 12 phát hiện outside voice → **18 quyết định đã chốt** ghi thành PHỤ LỤC REVIEW trong file trích xuất. Đinh nhất: FilmOS xây **GREENFIELD độc lập** (chủ dự án chọn 3B); hierarchy 10 tầng bắt buộc tường minh (8B); ExecutorProvider transport cho đường Veo-extension; Continuity 2 lớp declared/observed; DSL cờ honored/aspirational; QC v1 human-in-loop + pre-study 50 video; **Phase −1 đo kinh tế trên transport thật (quota ≠ tiền)**; lộ trình tái sắp (voice+edit vào vertical slice, Web Studio lùi sau); trang chung sống 2 hệ (freeze-line/cutover/kill-criteria); harvest corpus ngay.
- Chưng cất **14 repo otherskill/3** → báo cáo TOP 10 cho FilmOS (Task/GraphRun schema waoowaoo, failure-registry + MCP protocol dramaclaw, canvas view-layer LocalMiniDrama, pipeline manifest Open Montage, nhân vật xuyên tập ai-short-film, 调度图 super-director, 4 gate tiền-tiêu-tiền, backlot board, ports&adapters+25 guards).
- Sản xuất song song không gián đoạn: 3 batch 10 cảnh chạy xuyên suốt phiên review.

### 2026-08-27 (đêm) — P0b: chưng cất IdeoGlow (dự án production của chủ dự án) + chốt đề xuất stack
- Agent đọc sâu `D:\SetupC\Projects\Phim AI\IdeoGlow` (NestJS 11 + BullMQ + TypeORM/MySQL — nền tảng AI ảnh/video/TTS có pipeline làm phim 5 agent đã chạy thật với Veo/Flow) → `docs/specs/2026-08-27-ideoglow-distill.md`.
- **Đề xuất stack chốt: NestJS + TypeORM + SQLite (WAL) + job_queue trong DB — không Redis/MySQL/R2.** Entity IdeoGlow bê được ~80–85% cho projects/scenes; TOP 5 bê ngay: encrypt/decrypt AES-GCM + health credential, typed-error interceptor (FlowAuthError), capability matrix provider, DetailedPromptObject 28-field character-lock, storage port + luồng 3 pha có cửa duyệt.
- 6 nhóm bài học tránh lặp từ lỗi thật: queue chung mọi loại việc, String.includes phân loại lỗi, refund+finalize cùng reservation, config throw trong constructor + seed chặn boot 4m42s, /tmp hardcode không chạy Windows, schema default CURRENT_TIMESTAMP trên cột hạn.
- Spec AI Studio cập nhật mục Tech stack; plan P0 cập nhật tài sản tái dùng theo phase. Cài CodeGraph cho project (745 file, 8.9k symbol — index cả otherskill/ để tra cứu khi code Studio). Tạo `.gitignore`.

### 2026-08-27 (tối) — MỐC: pipeline end-to-end chạy thật + khởi động AI STUDIO
- **Nghiệm thu toàn tuyến với Claude Desktop thật:** batch "Rùa & Thỏ" 10 cảnh do skill soạn trong Claude Desktop → tool MCP → bridge → extension nhận → SHOT_001 đã điền + Generate trên Flow, 9 cảnh nối tiếp mỗi 90s. Skill v2 thể hiện đúng: công thức camera-first + continuity anchor lặp nguyên văn giữa các cảnh.
- **Gỡ nghẽn quyết định:** Claude Desktop bản Microsoft Store bị ảo hóa filesystem — app đọc config tại `%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\Claude\`, KHÔNG phải `%APPDATA%\Claude\` (mọi hướng dẫn chuẩn + setup.bat đều trượt). Phải chờ app thoát hẳn mới ghi (app ghi đè config lúc exit). Script: `scratchpad/fix_msstore_config.py`.
- **Khởi động AI STUDIO** (yêu cầu mở rộng: đa dự án song song, đa tài khoản Veo/Seedance..., CMS quản trị tiến trình): spec kiến trúc 4 tầng (biên kịch → điều hành → thi hành → hậu kỳ) tại `docs/specs/2026-08-27-ai-studio-design.md`, plan 7 phase tại `docs/plans/2026-08-27-ai-studio-plan.md`. Nguyên tắc: tiến hóa không đập bỏ (server kế thừa cổng + endpoint bridge), queue dời về server SQLite, account = Chrome profile, máy điền trusted-input giữ nguyên.
- Giải nén 10 repo skill trong `otherskill/2` — **P0 chưng cất HOÀN TẤT**: `docs/specs/2026-08-27-otherskill2-distill.md` (TOP 10: draft-gate + budget reservation; Prompt Alignment Check 6 bước chống bias; intended-vs-actual keyframe + an toàn ghi; script-judges 5 thẩm phán; bộ lock blocking CINEDANCE; nhánh explainer VO-first; kỷ luật hard-cut nối clip; reference budget + exclusion; learning loop LESSONS; model registry 3 tầng) — kèm bảng phân bổ vào P1–P6.

### 2026-08-27 (chiều, đợt 2) — Nâng cấp skill flow-batch-video lên v2
- **`references/director-styles.md` (mới):** 14 thấu kính phong cách đạo diễn (Spielberg → Bi Gan) dạng bảng gọn — camera / màu & sáng / chất cảnh — kèm quy tắc "chọn đúng 1 lens, không trộn" + ví dụ áp lens Villeneuve. Người dùng nói "phong cách Nolan" là skill tự áp.
- **`references/continuity-sheet.md` (mới):** hồ sơ nhất quán nhân vật/bối cảnh/sản phẩm — anchor phrase 10–20 từ copy nguyên văn giữa các cảnh, duyệt với người dùng trước khi viết, bảng sửa 4 lỗi nhất quán (mặt đổi, trang phục trôi, bối cảnh lệch, người thừa).
- **`scene-writing.md`:** thêm mục Âm thanh Veo 3 (ambient/nhạc/thoại, tối đa 1–2 lớp/cảnh) + Tỉ lệ khung theo nền tảng (9:16 dọc / 16:9 ngang — chỉnh trong Flow, viết bố cục cảnh theo khung).
- **SKILL.md:** Bước 1 gộp intake thành 1 tin nhắn (nền tảng/thời lượng → cadence, vibe + CTA, phong cách đạo diễn, ràng buộc, autoStart); Bước 4 ưu tiên tool `flow_bridge_status`; thêm **Bước 5 — Sửa cảnh hỏng** (phân biệt lỗi server Flow → retry, vs prompt xấu → QC + gửi lại đúng cảnh sửa).
- Zip đóng gói lại: 5 entries, 13KB.

### 2026-08-27 (chiều, đợt 1) — Bổ sung kỹ năng viết cảnh từ bộ agentic-video-skills (otherskill/)
Chưng cất `cinematic-director` + `ai-video-storyboard` (MIT) vào `skill/flow-batch-video/references/scene-writing.md`:
- **Visual Theme** 5 thành phần (màu/ánh sáng/ống kính/chất phim/chuyển động) khóa trước, lặp trong mọi prompt — nhất quán giữa cảnh > từng cảnh đẹp riêng.
- Công thức cảnh Veo: camera → chủ thể cụ thể → 1 hành động → môi trường phản ứng → **End with** → theme → no text/watermark/extra people; an toàn 1+1+1 (hành động/camera/môi trường).
- **Continuity anchor**: copy nguyên văn cụm mô tả nhân vật/bối cảnh giữa các cảnh.
- Bảng cadence nền tảng (TikTok 30s=6 cảnh Hook→Build→Payoff→CTA, ad 30s=6, Short 60s=12, explainer 90s=18...) + từ vựng quay phim + ví dụ đạt/không đạt + QC 7 bước chẩn video hỏng.
- SKILL.md bước 1 thêm hỏi nền tảng/thời lượng để suy số cảnh; bước 2 trỏ references; sự cố thêm mục "video ra sai/như slideshow". Zip đóng gói lại (3 entries).

### 2026-08-27 (sáng) — Đóng gói thành SKILL cho Claude (theo yêu cầu đổi hướng)
Thay vì user phải nhớ gọi tool MCP, đóng gói cả quy trình thành **Agent Skill** — add vào Claude là nói "tạo video về X" sẽ tự chạy đúng tiến trình:
- `skill/flow-batch-video/SKILL.md`: quy trình 4 bước (thu thập yêu cầu → viết scene prompts chuẩn Veo 6 yếu tố, mỗi cảnh tự đủ ngữ cảnh → chạy script gửi → xác nhận extension đã nhận) + bảng xử lý sự cố + fallback xuất JSON dán tay khi môi trường không truy cập được localhost (claude.ai web).
- `skill/flow-batch-video/scripts/send_to_flow.py`: POST /push tới bridge, `--status` xem /health, stdlib-only, ép UTF-8 cho console Windows (cp1252 từng crash khi in emoji).
- `skill/flow-batch-video.zip`: bản nén để upload vào Claude Desktop (Settings → Capabilities → Skills). LƯU Ý: phải nén bằng Python zipfile (separator `/`) — PowerShell `Compress-Archive` ghi path bằng `\` sai chuẩn zip, Claude báo "Zip file contains path with invalid characters".
- Test pass toàn tuyến đường skill: script push 1 cảnh → extension tự poll trong 30s → import → ack (`/health`: lastAck khớp). Đã dọn queue test.
- Kiến trúc cuối: **Skill (quy trình) + flow-bridge (vận chuyển, tự chạy cùng Claude Desktop qua MCP config) + Extension (thi hành trên Flow)** — MCP tool `send_scenes_to_flow` vẫn hoạt động song song cho ai muốn gọi trực tiếp.

### 2026-08-25 — Cài đặt bridge 1-click cho người không rành IT
- **`bridge/flow-bridge.mcpb`**: gói MCP Bundle chuẩn Anthropic — double-click là Claude Desktop tự cài vào mục Extensions (nút Install, bật/tắt trong Settings → Extensions, KHÔNG cần cài Node, không sửa JSON).
- **`bridge/setup.bat`**: phương án 2 — double-click tự merge config (giữ nguyên MCP server khác, tự backup), báo kết quả tiếng Việt, nhắc Quit hẳn app từ khay hệ thống. Đã test logic merge idempotent trên config thật.
- **`bridge/HUONG-DAN.md`**: hướng dẫn 1 trang cho người không rành IT (cài 1 lần + câu chat mẫu + xử lý sự cố).
- Ghi chú hiện trạng máy chủ dự án: config đã ghi sẵn nhưng Claude Desktop chưa relaunch nên panel "Local MCP servers" còn trống — bấm "Relaunch to update" hoặc Quit từ khay hệ thống rồi mở lại.

### 2026-08-24 (v1.3.0) — Cầu nối Claude Desktop tự động (MCP flow-bridge)
Khép kín luồng user mong muốn: **nhập ý tưởng trong App Claude Desktop → Claude soạn kịch bản → tự import vào extension → extension nhập vào Flow** (hết copy-dán tay).
- **`bridge/flow-bridge.js` (mới):** vừa là MCP server stdio cho Claude Desktop (tool `send_scenes_to_flow{prompts[], delaySeconds?, autoStart?}` + `flow_bridge_status`), vừa là HTTP server 127.0.0.1:8765 cho extension (GET /pending, POST /ack, POST /push cho script ngoài, GET /health). Không dependency. Port bận (2 cửa sổ Claude Desktop) → instance sau tự chuyển vai client forward qua /push.
- **Extension v1.3.0:** alarm `bridgePoll` 30s tự poll /pending → import thành queue (KHÔNG đè queue đang chạy — batch chờ ở bridge tới khi xong) → POST /ack → badge số cảnh trên icon; `autoStart:true` thì tự ▶ Chạy. Popup thêm nút **📥 Nhận kịch bản từ Claude Desktop** (kéo ngay không chờ poll). Options thêm mục bật/tắt + auto-start + địa chỉ bridge. host_permissions thêm `http://127.0.0.1/*`.
- **Đã cấu hình `%APPDATA%\Claude\claude_desktop_config.json`** trên máy (file trước đó chưa tồn tại) — cần KHỞI ĐỘNG LẠI Claude Desktop để nhận. Mẫu: `bridge/claude_desktop_config.example.json`.
- Test toàn tuyến (trừ khâu Claude Desktop cần restart): push 2 cảnh giả lập vào bridge → extension reload v1.3.0 → `bridgePull` import đúng SHOT_001/002 → ack sạch (`/health`: pending null, lastAck khớp).

### 2026-08-24 (v1.2.0) — TRUSTED INPUT qua chrome.debugger + NGHIỆM THU THÀNH CÔNG 2/2 cảnh
**Kết quả cuối: 2/2 cảnh SENT, 0 lỗi — video Veo thật được tạo trên Flow** (SHOT_001 render 14%→xong; SHOT_002 Flow nhận lệnh, job fail phía server Flow — loại lỗi ngẫu nhiên có nút retry, đúng loại "Tải lại chưa OK" của Flow Downloader V2). Test bằng popup THẬT đè trên trang (`chrome.action.openPopup()`), model Veo 3.1 Lite 720p x1.

Nguyên nhân gốc 3 vòng test fail trước và fix tương ứng:
1. **Composer Flow check `isTrusted`** — mọi event synthetic (execCommand/paste/InputEvent) từ content script bị bỏ qua, nút Generate không sáng. → **v1.2.0: chrome.debugger** (permission mới): background attach CDP vào tab, gõ bằng `Input.insertText` + click bằng `Input.dispatchMouseEvent` (trusted thật, không phân biệt được với gõ tay); content script chỉ TRINH SÁT (locateComposer/measureResidue/verifyComposer/locateSubmit/focusCheck/composerStatus); attach→điền→detach quanh mỗi cảnh (banner vàng chỉ hiện lúc đang điền); giữ fillPrompt synthetic làm fallback khi attach fail.
2. **Điền nhầm panel Agent** (gated, "Hướng dẫn cho tác nhân") thay vì composer chính — cả gõ tay cũng không gửi được trong panel đó. → Hướng dẫn sử dụng: đóng panel agent; composer chính ở đáy giữa màn hình, chip chế độ phải là Video (không phải "Tác nhân").
3. **Ctrl+A + Delete trusted trên composer có text làm CRASH React app của Flow** ("Application error: a client-side exception" — thủ phạm các màn hình đen/mất composer trước đây). → Clear bằng chính nút "Xoá câu lệnh" của Flow (locateComposer trả kèm tọa độ nút); phát hiện `PAGE_CRASHED` → tự `chrome.tabs.reload` rồi thử lại.

Ghi chú vận hành: cần chọn sẵn chế độ **Video + model (Veo 3.1 Lite) + số lượng x1** trong menu settings composer trước khi chạy hàng loạt — extension không tự đổi model (thiết kế: một lần cấu hình, chạy N cảnh).

### 2026-08-24 — Task 7: test E2E thật trên Google Flow (CDP + acc thật)
Môi trường: Chrome 147 profile riêng, extension load unpacked (Chrome 137+ đã bỏ `--load-extension`; flag `--disable-extensions-except` còn sót sẽ CHẶN cả extension load tay — không dùng), điều khiển bằng CDP thuần qua WebSocket (trang `chrome-extension://` không vào context Playwright; mở popup bằng `Target.createTarget` tầng browser).

**Kết quả: pipeline extension PASS 100%** trên UI agent mới của Flow ("Phiên không có tiêu đề"):
popup parse 2 prompt ✅ → queue ✅ → Start ✅ → content script tìm đúng ô contenteditable (bỏ qua ô search to hơn + textarea recaptcha ẩn) ✅ → clear text cảnh trước + điền + verify ✅ (SHOT_001 rồi SHOT_002 sau đúng 30s alarm) → tìm đúng nút `arrow_forward Tạo` (không dính `add_2 Tạo` đứng trước) ✅ → phát hiện nút `aria-disabled` → báo lỗi rõ, không click bừa ✅ → queue kết thúc sạch ✅.

**Blocker duy nhất (ngoài extension):** nút Tạo bị khóa Ở MỨC TÀI KHOẢN — gõ tay bằng trusted CDP input + nhấn Enter thật cũng không gửi được; trang chủ Flow hiện nút "Đăng ký". Acc test chưa có gói Google AI Pro/Ultra hoặc hết credits Flow. Cần acc có quyền tạo video để hoàn tất nghiệm thu.

**Fix rút từ test thật (content.js):**
- Placeholder Flow ("Bạn muốn tạo gì?") nằm NGAY TRONG `innerText` cùng nội dung → verify kiểu startsWith fail. Fix: `clearEditable` (selectAll+delete) trước khi điền, đo "phần dư placeholder" làm baseline; `valueMatches` chấp nhận residue.
- Ô search (`input`, 332×39) TO HƠN ô prompt (contenteditable 254×20) → bỏ so diện tích chéo loại, ưu tiên textarea > contenteditable > input.
- Thanh composer có `add_2 Tạo` đứng trước `arrow_forward Tạo` trong DOM → mỗi scope xét hết từ khóa MẠNH rồi mới tới YẾU.
- Screenshot/DOM của tab nền không tin được (đen, có lần mất cả composer) — khi test/vận hành nên để tab Flow foreground.

### 2026-08-22 (tối, đợt 2) — verify workflow xác nhận 15/15 fix đúng + sửa nốt đợt lỗi mới
Workflow verify (3 agent) xác nhận cả 15 lỗi cũ đã fix đúng, phát hiện thêm 1 major + 14 minor. Đã sửa:
- **content.js**: biên từ khóa coi `_` là ký tự trong từ — `arrow_forward` không còn trúng chevron `arrow_forward_ios`, `run` không trúng `run_circle` (major); hạ `submit` xuống từ khóa yếu (tránh nút "Submit feedback"); vòng leo 4 tầng cha dừng trước body (DOM nông không biến quét-gần thành quét-cả-trang); `valueMatches` chặt hơn — bắt node bị React remount tháo khỏi DOM (`isConnected`), bắt insertText append thừa đuôi, bắt cắt cụt (so cả chiều dài); selector sai cú pháp báo lỗi ngay thay vì poll 15s vô ích; console.warn selector chỉ 1 lần thay vì mỗi 300ms.
- **background.js**: processNext tách 3 pha — lock chỉ giữ lúc chọn cảnh và merge kết quả, KHÔNG giữ qua mở tab (~35s) + điền cảnh (~29s) → Dừng/Xóa phản hồi ngay; trạng thái bền `submitting` đánh dấu trước khi gửi — worker chết giữa chừng thì cảnh thành `error` kèm hướng dẫn kiểm tra, KHÔNG tự gửi lại (chống double-submit tốn credit); watchdog tạo trong lock trước `running:true`, alarm clear của Dừng/Xóa cũng vào trong lock (hết race clear-cũ đè create-mới); cờ `wakePending` chặn watchdog gọi chồng lúc alarm nextScene vừa tiêu; `testApiKey` từ chối key rỗng.
- **popup**: icon 🚀 cho cảnh đang gửi; nút 🔁 hiện cả khi có cảnh kẹt `submitting`; sửa text toast retry.

### 2026-08-22 (tối, đợt 1) — review workflow + sửa 15 lỗi được xác nhận (v1.1.0)
Workflow review 5 chiều + verify đối kháng xác nhận 15 lỗi thật (4 critical, 6 major, 5 minor). Đã sửa hết:
- **background.js viết lại**: epoch token + mutex `withLock` chống race đọc-sửa-ghi queue (Dừng/Xóa từng bị processNext đang bay ghi đè ngầm → queue "đội mồ sống dậy"); chặn double-click Chạy (từng gửi trùng cảnh, tốn credit Veo ×2); watchdog alarm định kỳ + `onStartup/onInstalled` reconcile (queue từng kẹt vĩnh viễn nếu worker chết giữa 2 alarm); validate `tabId` mỗi cảnh, tab bị đóng thì tự mở lại (từng đốt sạch các cảnh còn lại thành lỗi mỗi 90s); tab mở bằng `active:false` (tab focus từng đóng popup mất phản hồi); thêm action `retryErrors`.
- **content.js viết lại**: poll DOM có deadline (input 15s, nút 8s) thay vì query 1 phát; verify giá trị ô nhập NGAY TRƯỚC khi click (React revert từng làm gửi cảnh cũ/rỗng mà vẫn báo ✅); contenteditable so khớp nội dung thật thay vì "có gì đó trong ô"; matching nút 2 tầng — từ khóa yếu (create/tạo/play_arrow) chỉ match gần ô nhập, cả trang chỉ cho từ khóa mạnh (generate/arrow_forward/submit) theo biên từ (từng bấm nhầm "New project"/nút play video cũ rồi báo thành công); `isVisible` dùng `checkVisibility` bắt opacity tổ tiên + kiểm giao viewport; chặn chạy ngoài đúng path `/fx/*/tools/flow`.
- **manifest.json**: bỏ quyền `tabs` thừa (từng cấp quyền đọc URL mọi tab + cảnh báo "Read your browsing history"); thu scope content script + host về `https://labs.google/fx/*`; version 1.1.0.
- **options**: Test key dùng key/model ngay trong form, KHÔNG lưu trước khi test (key gõ sai từng đè mất key tốt); cảnh báo key lưu plaintext + khuyên tạo key riêng spend-limit thấp.
- **popup**: parser đồng bộ với background (JSON rỗng rơi xuống tầng 3, bỏ item không phải string, regex đánh số chặt hơn); nút điều khiển disable khi request đang bay; thêm nút 🔁 Thử lại lỗi; trạng thái "xong" tính theo số cảnh pending thay vì con trỏ index; clipboard có xử lý lỗi.

### 2026-08-22 (chiều) — code Task 2–6
- `background.js` viết lại theo spec: settings từ storage, chế độ A (`setQueue`) + B (`generatePrompts`), prefix `SHOT_XXX:`, `findOrOpenFlowTab` chờ load + inject-retry content script, hàng đợi chạy bằng `chrome.alarms`, action `testApiKey`.
- `content.js`: điền React-safe (native value setter + dispatch input; contenteditable dùng `execCommand insertText`), selector từ Options với fallback tự dò (textarea to nhất), tìm nút Generate ưu tiên gần ô nhập, chờ nút hết disabled tối đa 5s, trả `{submitted, error}`.
- `options.html/js`: API key, chế độ mặc định A/B, model, 2 selector Flow, delay (min 30s), checkbox prefix SHOT, nút Test key.
- `popup.html/css/js`: 2 tab chế độ, nút Copy prompt mẫu (chế độ A), parser 3 tầng, bảng tiến độ SHOT (⏳/✅/❌ + lỗi từng dòng), Start/Dừng(Tiếp tục)/Xóa, stateless — đọc queue từ storage.
- Chạy workflow review 5 chiều (MV3 lifecycle, protocol, DOM automation, security, UX) + verify đối kháng.

### 2026-08-22 (sáng) — phân tích + thiết kế
- Phân tích yêu cầu từ `Idea.txt` + `cau truc.txt`, xem tham chiếu Flow Downloader V2 (đặt tên `SHOT_XXX_4K.mp4`).
- Viết spec: `docs/specs/2026-08-22-claude-flow-batch-design.md` — 2 chế độ nguồn prompt (dán tay từ Claude Desktop/Team, hoặc API trực tiếp), hàng đợi storage + alarms, điền React-safe, selector cấu hình được.
- Viết plan 7 task: `docs/plans/2026-08-22-claude-flow-batch-plan.md`.
- Nháp `extension/manifest.json` + `extension/background.js` (Task 1 — background cần review lại theo spec: thêm chế độ A, prefix SHOT, inject-retry).
