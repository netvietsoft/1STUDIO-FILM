# Cụm 3 — Agentic Skills, MCP Tooling & Kỷ Luật Kỹ Thuật Chuẩn Studio (6 Repos)

> **6 Kho Đã Chưng Cất Trực Tiếp:**
> 1. `obra/superpowers` (`332.878★`, MIT, **`v7.0.2`**, 15 skills — hỗ trợ sẵn `.antigravity-plugin/`)
> 2. `upstash/context7` (`65.893★`, MIT Client / Backend đóng, MCP **`v4.9.4`** + CLI `ctx7`)
> 3. `microsoft/playwright-mcp` (`40.528★`, Apache-2.0, **`v0.0.86`**, 72 tools, 56 flags)
> 4. `modelcontextprotocol/servers` (`92.544★`, MIT→Apache-2.0 + CC-BY-4.0, `v0.6.2`, 7 active reference servers)
> 5. `github/awesome-copilot` (`41.840★`, MIT, 469 skills, 226 agents, 196 instructions)
> 6. `sickn33/agentic-awesome-skills` (`50.838★`, `v21.9.0`, 3.266 skills — **Cảnh báo giấy phép hỗn hợp & nguồn đóng gói!**)

---

## 1. `obra/superpowers` (`v7.0.2`) — 4 Luật Thép Biến Agent Thành Kỹ Sư Hạng A

Với hơn **332.000 sao**, `Superpowers` là bộ kỷ luật thực thi kỹ thuật phần mềm mạnh nhất hiện nay — và đặc biệt đã tích hợp sẵn **`.antigravity-plugin/`** cùng tài liệu công cụ `references/antigravity-tools.md` cho môi trường của `1STUDIO`!

### 1.1. 15 Skills Cốt Lõi & 4 Luật Thép Bất Khả Xâm Phạm
1. **Luật Thép #1 — Design `<HARD-GATE>` (`brainstorming` → `writing-plans`):**
   - Cấm tuyệt đối viết code sản phẩm, tạo khung dự án hay cài dependency trước khi: khảo sát repo → hỏi làm rõ từng câu 1 → trình bày rõ 2–3 phương án kèm đánh đổi → lưu spec thiết kế (`docs/superpowers/specs/`) được kiểm tra bởi subagent `builder-check-prompt.md` → nhận phê duyệt → chuyển bắt buộc sang `writing-plans`.
   - Bản kế hoạch bắt buộc có **Global Constraints**, **Review Focus** (5 lỗi dễ sót từ spec), **Interfaces** (`Consumes` / `Produces` chính xác kiểu) và từng bước nhỏ `RED → Verify-RED → GREEN → Verify-GREEN → Commit`.
2. **Luật Thép #2 — TDD Triệt Để (`test-driven-development`):**
   - **`NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.`** Mọi dòng code lỡ viết trước khi có failing test **bắt buộc xóa sạch hoàn toàn** (không giữ làm tham khảo). Phải chạy toàn bộ test suite dự án chứ không chạy lẻ 1 file.
3. **Luật Thép #3 — Chữa Lỗi Có Hệ Thống & Phanh 3 Lần Sửa (`systematic-debugging`):**
   - **`NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST.`** Đi đủ 4 pha (Truy vết gốc rễ ngược dòng dữ liệu → So sánh mẫu chạy đúng → 1 giả thuyết + test biến đơn → Vá kèm regression test).
   - **3-Fix Architectural Breaker:** Nếu sửa tới lần thứ 3 vẫn hỏng → **DỪNG NGAY**, không thử lần 4; leo thang lên cấp kiến trúc để báo con người (khớp hoàn hảo với Loop Guard của `1Company`!).
4. **Luật Thép #4 — Không Báo Xong Khi Chưa Chạy Kiểm Chứng Mới (`verification-before-completion`):**
   - Quy trình 5 bước: `IDENTIFY → RUN FULL COMMAND → READ FULL OUTPUT/EXIT CODE → VERIFY → ONLY THEN CLAIM`. Cấm dùng từ mơ hồ (*"chắc là"*, *"có lẽ"*) và cấm tin báo cáo tự chấm của subagent mà không soi diff VCS.

### 1.2. Cơ Chế Chạy Subagent Sống Sót Qua Context Compaction (`subagent-driven-development`)
- **Sổ cái bất tử (`progress.md` ledger trong `.superpowers/sdd/<plan>/`):** Lưu trạng thái từng task, tóm tắt implementer, diff gói bởi `review-package PLAN BASE HEAD` (không bao giờ dùng `HEAD~1`), giúp nối lại mạch ngay cả khi bị nén context!
- **Phân tầng model theo độ khó & Fix-Loop Cap 5 vòng:**
  - Giao việc mới cho subagent sạch có ràng buộc **no-subagents** (tránh đẻ nhánh review trùng); chia model nhẹ cho task cơ học 1–2 file, model mạnh cho kiến trúc & review cuối.
  - **Fix-Loop tối đa 5 vòng/task:** Vòng 1–3 gọi lại implementer cũ; **Vòng 4–5 ép đổi sang implementer mới chạy trên model cấp cao hơn**; quá vòng 5 thì controller ra phán quyết ghi rõ `Ruling:` vào sổ cái (cấm ỉm đi lỗi).
- **Chống nịnh bợ khi nhận review (`receiving-code-review`):** Cấm trả lời kiểu *"Bạn hoàn toàn đúng!"* — phải tự kiểm chứng ngược phản hồi với mã nguồn thực tế + kiểm tra YAGNI trước khi sửa.
- *Lưu ý:* Tắt logo telemetry trên visual-companion server bằng `SUPERPOWERS_DISABLE_TELEMETRY=1`.

---

## 2. `upstash/context7` (`v4.9.4`) — Triệt Tiêu Bệnh LLM Bịa API Thư Viện Cũ

- **Vấn đề giải quyết:** Các thư viện lớn (`shadcn v4`, `Tailwind v4`, `Phaser 4.3`, `React Three Fiber v9`, `Expo SDK 58`, `Supabase PG17`) thay đổi API liên tục; LLM dùng trí nhớ cũ sẽ viết code hỏng (`tailwindcss-animate`, `Phaser v3 preFX`, `R3F v8`).
- **Bộ công cụ MCP chính xác:**
  - **2 Tool ổn định:** `resolve-library-id` (chọn đúng `/org/project` dựa trên *Source Reputation* & *Benchmark Score* 0–100, tránh lấy nhầm fork rác) → **`query-docs`** *(thay thế tên cũ `get-library-docs`)* truyền đúng `version` đọc từ `package.json` và `language` ưu tiên. (Giới hạn tối đa 3 lượt gọi/câu hỏi.)
  - **6 Tool thử nghiệm (`--experimental`):** `grep-code`, `glob-code`, `read-code` (tối đa 200 dòng), `find-symbol` (tra trực tiếp mã nguồn Git tag thật khi docs thiếu!), **`get-upgrade-guide`** (so diff breaking changes giữa 2 version!), `submit-docs-feedback`.
  - **Chế độ CLI siêu nhẹ tiết kiệm token (`ctx7` v0.13.1):** `ctx7 library`, `ctx7 docs`, `ctx7 code`, `ctx7 get-upgrade-guide` — không phải gánh schema MCP thường trực.
- **Lưu ý Pháp lý & Chi phí (Rất quan trọng):**
  - Chỉ phần Client/MCP/CLI/SDK là **MIT**; **Backend API, bộ parse & crawl của Context7 là mã nguồn đóng độc quyền!**
  - **Hạn mức:** Free `$0` = **1.000 calls/tháng** (hết hạn mức vẫn tặng **20 calls/ngày**); Pro `$10/seat/tháng` = 2.000 calls + private repos (`$5/1M tokens`); Enterprise có gói **Self-Hosted On-Premise offline (`ctx7off.`)** chạy bằng Docker/K8s + Postgres/LanceDB + Ollama nội bộ.

---

## 3. `microsoft/playwright-mcp` (`v0.0.86`) — Tự Động Hóa Trình Duyệt Bằng Cây Accessibility

- **Tại sao vượt trội cho QA & Chrome Bridge của `1STUDIO`:**
  - Mặc định dùng **`browser_snapshot`** (cây ARIA Accessibility có `target` ref ổn định + tùy chọn `--snapshot-boxes` lấy tọa độ `[box=x,y,width,height]`) và **`browser_find`** (tìm đúng node mục tiêu mà không đổ cả trang vào context) — **không cần model Vision, tiết kiệm 80–90% token và không trượt tọa độ theo DPI**.
  - Chế độ Vision (`--caps=vision`) chỉ bật riêng cho `<canvas>` / WebGL / Phaser / Three.js.
- **Khớp thẳng với chế độ `0-API-Key` Chrome của Chủ tịch Tony:**
  - Có sẵn 72 tools (24 core + `tabs` với `isolatedContext` + các capability `devtools`, `storage`, `network`, `testing`, `vision`, `pdf`) và **56 CLI flags**, đặc biệt là:
    - **`--cdp-endpoint http://127.0.0.1:9222`** và **`--extension`** (nối trực tiếp vào Chrome thật đã đăng nhập sẵn của người dùng!).
    - **`--isolated`** / `--user-data-dir <path>` (bắt buộc cho nhiều agent QA chạy song song vì thư mục profile mặc định bị khóa đơn tiến trình theo workspace!).
    - `--device` / `--mobile` (test responsive `390px` siêu tiết kiệm token), `--allowed-hosts` (chống DNS rebinding).
- **2 Khuyến Cáo Quan Trọng Từ Chính Microsoft:**
  1. **Tối ưu token:** Microsoft ghi rõ trong README rằng với agent code chạy cường độ cao, **`playwright-cli` (CLI + Skills)** tiết kiệm context hơn nạp 72 schema MCP; còn Playwright MCP mạnh nhất cho vòng khám phá tương tác liên tục và tự sửa test.
  2. **Cảnh báo An ninh Cứng:** *"Playwright MCP is **not** a security boundary."* Tool **`browser_run_code_unsafe`** chạy JS tùy ý trong tiến trình Node (= **RCE**!), còn `--allowed-origins`/`--secrets` chỉ là rào chắn tiện ích. Khi duyệt site không tin cậy phải chạy trong container Docker hoặc profile tách biệt.

---

## 4. `modelcontextprotocol/servers` (`v0.6.2`) — 7 MCP Reference Servers Chính Thức

- **Giải mã `NOASSERTION`:** Repo đang chuyển đổi giấy phép từ **MIT → Apache-2.0** (tài liệu **CC-BY-4.0**), **100% mở sạch thương mại**. Lưu ý README nêu rõ đây là **bản tham khảo giáo dục**, phải đánh giá bảo mật trước khi chạy production.
- **7 Server đang duy trì (`src/`, hỗ trợ `stdio` & `--transport streamable-http` trên `127.0.0.1:3001`):**
  1. `fetch` (Python): Chuyển HTML→Markdown qua Readability.js, giới hạn `5 MiB` chống zip-bomb, tuân thủ `robots.txt` và **ghim IP chống DNS rebinding / SSRF** (chặn `127.0.0.1`, RFC 1918, `169.254.169.254`).
  2. `filesystem` (TS, Node ≥24, 16 tools): Hỗ trợ `--read-only`, `--confine-roots`, chặn Windows NTFS Alternate Data Streams (`:stream`) và tên thiết bị cấm (`CON`/`NUL`). *Hạn chế Windows:* Node không neo được directory FD nên vẫn có cửa sổ TOCTOU junction nếu có tiến trình độc hại dùng chung thư mục.
  3. `git` (Python, 14 tools): Cực kỹ về bảo mật — bắt buộc `--repository` để nhốt phạm vi, bơm `GIT_CONFIG_COUNT` **vô hiệu hóa git hooks, fsmonitor, ext-diff, smudge/LFS** tránh RCE khi agent mở repo lạ!
  4. `memory` (TS, 9 tools): Đồ thị tri thức JSONL ghi nguyên tử kèm `.lock`. **Bẫy vận hành:** File mặc định nằm trong `node_modules` và sẽ **bị xóa sạch khi `npx`/npm update** → bắt buộc đặt biến `MEMORY_FILE_PATH` tuyệt đối!
  5. `sequentialthinking` (TS): Tư duy phân nhánh/chỉnh sửa giả thuyết (`MAX_THOUGHT_HISTORY=1000`). *Bẫy HTTP:* chia sẻ chung lịch sử toàn tiến trình giữa các client.
  6. `time` (Python): Chuẩn hóa IANA timezone & cảnh báo DST.
  7. `everything` (TS): Server kiểm thử tính năng giao thức MCP.
  *(13 server cũ như `postgres`, `sqlite`, `puppeteer`, `github`, `slack`, `brave-search` đã chuyển sang `servers-archived` — dùng bản chính chủ từng hãng thay thế.)*

---

## 5. `github/awesome-copilot` vs `sickn33/agentic-awesome-skills` — Khai Thác Đúng Cách, Không Rước Rủi Ro

### 5.1. `github/awesome-copilot` (`MIT` · 469 Skills · 226 Agents · 196 Instructions · 114 Plugins · 8 Hooks)
- Cấu trúc hiện đại (đã gom `prompts/` và `collections/` cũ về `skills/` & `plugins/`).
- **Những viên ngọc quý giá nhất nên lọc sang `1STUDIO`:**
  - **An ninh Agent & Chuỗi cung ứng:** `agent-owasp-compliance` (**OWASP Top 10 cho Ứng dụng Agentic 2026 — ASI01..ASI10**), `trojan-skill-hunter.agent.md` (săn prompt injection ẩn trong skill tải từ ngoài!), `mcp-security-audit`, `supabase-rls-policies`, `secrets-scanner` hook, `dependency-license-checker` hook.
  - **UI/Frontend/Kiến trúc:** `tailwind-v4-vite.instructions.md`, `tanstack-start-shadcn-tailwind.instructions.md`, `a11y.instructions.md`, `playwright-typescript.instructions.md`, `postgresql-code-review`, `api-breaking-change-detector`, `openapi-to-application-code`, `devils-advocate.agent.md`.

### 5.2. `sickn33/agentic-awesome-skills` (`v21.9.0` · **3.266 Skills** · 36.356 files) — **CHỈ NHẶT TAY, CẤM CÀI HÀNG LOẠT!**
- Đây là kho tổng hợp cộng đồng khổng lồ (326 Marketing/SEO, 319 Web/UI + 48 `design-it`, 278 DevOps, 244 Backend/DB, 224 AI/MCP, 214 Security, 164 QA, 111 GameDev/Media, 65 Mobile) — nhưng kiểm toán mã nguồn phơi bày **5 cảnh báo đỏ thương mại**:
  1. **Bẫy Giấy Phép Hỗn Hợp:** MIT gốc chỉ bọc phần tool; các skill bên trong giữ nguyên bản quyền gốc — **có dính `AGPL-3.0`** (`altorank`, `pilot-protocol`, `solidping`), **`FSL-1.1-ALv2`** (`vostride/agent-qa` — không phải OSS), và **`LicenseRef-Treg`** cấm chạy dịch vụ hosted!
  2. **Tài khoản npm đang bị khóa:** README cảnh báo đỏ *"npm publishing paused while the maintainer account is locked"* → **tuyệt đối không chạy `npx` không ghim phiên bản**; chỉ lấy trực tiếp từ kho Git local đã kiểm tra.
  3. **Lẫn skill rủi ro cao / bên thứ 3 thu phí:** Trộn lẫn skill gọi API trả phí ngoài, nội dung 18+ NSFW (`SpicyAPI`), tự gọi điện thoại (`PlaceCall`), tạo thẻ Visa ảo (`Agent Cards`), giao dịch crypto DEX.
  4. **Tràn ngữ cảnh phá hỏng Agent:** Cài hàng trăm/nghìn skill cùng lúc làm agent đơ hoặc cắt cụt lệnh trên Windows (chính repo phải viết tài liệu `agent-overload-recovery.md` & `windows-truncation-recovery.md`).
  5. **Đường dẫn non-ASCII trên Windows:** Có file tên chứa ký tự không phải ASCII làm vỡ script shell.
- **Quy tắc dùng tại `1STUDIO`:** Coi như mỏ quặng tham khảo — **chọn tay từng file `SKILL.md` lẻ**, đối chiếu giấy phép nguồn trong `docs/sources/sources.md`, quét bằng `trojan-skill-hunter` (xóa mọi script gọi endpoint lạ) trước khi đưa vào `.agents/skills/`.
