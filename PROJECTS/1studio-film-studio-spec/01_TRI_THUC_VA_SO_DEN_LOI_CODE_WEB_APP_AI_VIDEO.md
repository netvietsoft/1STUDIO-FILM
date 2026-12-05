# Tri Thức Kỹ Thuật & Sổ Đen 88 Lỗi Chí Mạng Khi Code Web / Desktop / App / Security / Payment / Ops AI Studio (`V2.0 — ENG-ERR-01 → ENG-ERR-88`)

> **Nguồn chưng cất (`113 Repo GitHub` + Thực Chiến `1STUDIO`):** Tổng hợp đầy đủ từ 59 repo Phim AI + **54 repo Thiết kế, 13 bộ Icon, UI/Motion, Bảo mật AppSec/MCP, Autonomous/Watchdog/Memory, Mobile/Supabase/FastAPI, Game 2D/3D, Thanh toán VN/Global & Deploy Zero-Trust 3-2-1** + các lỗi thật đã bắt sống trong quá trình kiểm thử máy local.
> **Luật áp dụng bắt buộc:** Toàn bộ **7 Vai Trò (`design-director`, `backend-cms-devops`, `frontend-mobile-game`, `qa-verifier-fixer`, `security-legal-auditor`)** bắt buộc tuân thủ toàn bộ **85 Guardrails** này ngay từ dòng code đầu tiên.

---

## Tầng 1 — Infinite Canvas & Node-Based Graph (`@vue-flow/core` + Vue 3.5) (`ENG-ERR-01 → ENG-ERR-07`)

### `ENG-ERR-01` — Deep Reactive Proxy Lag Khi Graph Vượt 100 Node
- **Triệu chứng:** Kéo thả (pan/zoom) hoặc dịch chuyển 1 node trên canvas tụt xuống `< 15 FPS`, CPU nhảy 100% khi phim dài có 150–500 shot nodes.
- **Nguyên nhân gốc:** Lưu mảng `nodes`, `edges` hoặc payload kết quả gen video lớn (base64, waveform array, danh sách take) trong `ref()` mặc định của Vue khiến Vue tạo Deep Proxy đệ quy cho hàng chục nghìn thuộc tính lồng nhau.
- **Phòng thủ bằng Code:**
  - Dùng **`shallowRef<StudioNode[]>([])`** và **`shallowRef<StudioEdge[]>([])`** cho toàn bộ trạng thái graph; cập nhật bằng immutable shallow clone hoặc gọi `triggerRef()` đúng chỗ.
  - Tuyệt đối không nhúng mảng waveform hay ảnh base64 vào `node.data` — chỉ lưu `mediaAssetId` (UUID ngắn) và tra cứu qua `Map<string, MediaAsset>` ngoài reactivity.
- **Test xác minh:** Benchmark Playwright với 300 nodes + 450 edges: kéo thả 1 node trong 2s đạt trung bình `>= 50 FPS`, long task `< 50ms`.

### `ENG-ERR-02` — Cascade Re-Render Toàn Graph Khi Sửa 1 Trường Prompt Hoặc Kéo 1 Node
- **Triệu chứng:** Gõ 1 chữ vào ô Prompt trên Node #12 làm lag toàn bộ bàn vẽ và reset trạng thái playback của các Node Video bên cạnh.
- **Nguyên nhân gốc:** Component Custom Node lắng nghe trực tiếp store tổng (`useCanvasStore()`) mà không memoize theo `node.id` và `version`.
- **Phòng thủ bằng Code:**
  - Bọc mọi Custom Node bằng **`v-memo="[id, selected, data.version, data.status, data.previewUrl]"`** (hoặc component tách riêng với `shallowReactive` cục bộ cho ô input đang gõ + debounce `250ms` commit vào graph state).
  - Tách riêng `viewportStore` (zoom/pan) khỏi `graphDataStore` để pan/zoom không kích hoạt render dữ liệu node.
- **Test xác minh:** Đếm số lần render component trong Vue DevTools/test hook: gõ ký tự ở Node A chỉ re-render đúng `1` Node A (`renderCount(Node B) === 0`).

### `ENG-ERR-03` — Không Bật Viewport Culling Khi Phim 2 Tiếng Có 1.000+ Nodes
- **Triệu chứng:** DOM chứa hơn 30.000 thẻ HTML cùng lúc khi mở phim dài tập → trình duyệt chiếm > 4GB RAM và đơ tab.
- **Nguyên nhân gốc:** Render đồng thời toàn bộ node dù 95% nằm ngoài khung nhìn hiện tại.
- **Phòng thủ bằng Code:**
  - Bắt buộc bật **`only-render-visible-elements`** trên `<VueFlow>` + triển khai **3-Level Semantic Zoom LOD**:
    - `zoom < 0.35`: Node rút gọn thành thẻ màu nhẹ (chỉ Tiêu đề + Status Dot + màu Scene, **tắt toàn bộ `<video>`, ảnh nặng, form input**).
    - `0.35 <= zoom < 0.75`: Hiển thị Thumbnail tĩnh WebP (`320px`) + badge thời lượng + status.
    - `zoom >= 0.75`: Hiển thị đầy đủ điều khiển inline, preview player (chỉ active khi hover/click).
- **Test xác minh:** Load dự án 1.200 nodes → đo `document.querySelectorAll('.vue-flow__node').length < 80` khi zoom `1.0`.

### `ENG-ERR-04` — Rò Rỉ Bộ Nhớ Trình Duyệt Từ Thẻ `<video>` Bị Detached DOM
- **Triệu chứng:** Làm việc trên canvas 20 phút, RAM tab Chrome tăng dần từ 500MB lên 6GB rồi crash `Aw, Snap!`, dù đã đóng hoặc cuộn qua node video.
- **Nguyên nhân gốc:** Trong Chromium, tháo thẻ `<video>` khỏi DOM (với `v-if` hoặc viewport culling) **không giải phóng ngay hardware video decoder buffer & media pipeline** nếu `src` chưa bị xóa sạch.
- **Phòng thủ bằng Code:**
  - Áp dụng bắt buộc **Strict Video Teardown Helper** trong `onBeforeUnmount()` và khi node ra khỏi viewport:
    ```ts
    export function destroyVideoElement(el: HTMLVideoElement | null) {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.srcObject = null;
      while (el.firstChild) el.removeChild(el.firstChild);
      el.load(); // Bắt buộc gọi .load() để Chromium xả decoder buffer ngay lập tức
    }
    ```
  - Giới hạn tối đa **`<= 3` thẻ `<video>` đang giải mã đồng thời** trên toàn canvas (Node không hover chỉ hiển thị `<img>` poster frame!).
- **Test xác minh:** Chạy kịch bản mount/unmount 100 Video Nodes trong Playwright + `performance.memory` / heap snapshot: số lượng `HTMLVideoElement` detached `=== 0`, RAM ổn định `< 1.2GB`.

### `ENG-ERR-05` — Chạm Trần Cứng 16 WebGL Contexts Của Chromium (Three.js Striped Pill / TrumanMap)
- **Triệu chứng:** Mở quá 12–16 Node 3D Previs trên cùng 1 canvas khiến các khung 3D cũ đột ngột biến thành ô trắng xóa kèm cảnh báo `WARNING: Too many active WebGL contexts. Oldest context will be lost.`
- **Nguyên nhân gốc:** Mỗi `THREE.WebGLRenderer` tạo 1 WebGL context riêng; Chromium giới hạn cứng tối đa ~16 contexts mỗi tab.
- **Phòng thủ bằng Code:**
  - **1 Shared Offscreen WebGL Renderer Pool (tối đa 2 renderer toàn app)**:
    - Node 3D đang ở trạng thái nghỉ hiển thị ảnh snapshot tĩnh (`canvas.toDataURL('image/webp', 0.85)` / Blob URL) đã render sẵn.
    - Khi user click/focus vào 1 Node 3D (hoặc mở Modal 3D Previs), gắn `SharedRenderer` duy nhất vào container đó; khi blur thì chụp lại snapshot và giải phóng `geometry/material/texture.dispose()`.
    - Bắt buộc lắng nghe `webglcontextlost` (`e.preventDefault()`) và `webglcontextrestored` để tự phục hồi.
- **Test xác minh:** Tạo 30 Node 3D Striped Pill trên cùng canvas → 0 cảnh báo `Too many active WebGL contexts` trong console; ảnh preview của cả 30 node hiển thị đầy đủ.

### `ENG-ERR-06` — Nối Dây Sai Kiểu Dữ Liệu (Type-Unsafe Node Connections) Gây Crash Runtime
- **Triệu chứng:** User nối cổng `Audio` vào cổng `Reference Image` hoặc nối vòng lặp vô hạn (A → B → A) khiến engine chạy đệ quy treo backend và đốt sạch API credit.
- **Nguyên nhân gốc:** Không kiểm tra DAG (Directed Acyclic Graph) và không gán kiểu cổng (`PortType`).
- **Phòng thủ bằng Code:**
  - Khai báo chuẩn 8 kiểu cổng mã màu (`SCRIPT`, `CHARACTER_SHEET`, `LOCATION_SHEET`, `PREVIS_VIDEO`, `IMAGE_FRAME`, `VIDEO_CLIP`, `AUDIO_STEM`, `TIMELINE_TRACK`).
  - Hàm `isValidConnection(conn, nodes, edges)` chặn ngay lúc kéo dây nếu: (a) khác kiểu cổng không tương thích, (b) vượt `maxInputs`, hoặc (c) thuật toán DFS phát hiện chu trình (cycle).
- **Test xác minh:** Unit test kiểm tra kéo nối sai kiểu và kéo vòng tròn A→B→C→A đều bị từ chối ở cả Frontend lẫn Backend Validator.

### `ENG-ERR-07` — Mất Đồng Bộ Patch `@vue-flow/core` & Minimap Lag
- **Triệu chứng:** Minimap vẽ lại toàn bộ SVG 60 lần/giây khi di chuyển chuột hoặc tọa độ nối dây lệch khi browser zoom khác 100%.
- **Nguyên nhân gốc:** Kế thừa thiếu patch hoặc không xử lý `devicePixelRatio` / `screenToFlowCoordinate`.
- **Phòng thủ bằng Code:** Kiểm tra và đối chiếu `patches/vueFlowCore.patch` & `patches/vueFlowMinimap.patch` từ `Toonflow-app`; mọi tọa độ drop node từ sidebar phải chuyển qua `project()` / `screenToFlowCoordinate()`.
- **Test xác minh:** Playwright test kéo thả node từ thư viện vào canvas ở các mức zoom `0.5`, `1.0`, `1.5` — sai số vị trí drop `< 4px`.

---

## Tầng 2 — Timeline Trình Duyệt, WebCodecs (`VideoEncoder`), Mediabunny & `ffmpeg.wasm` (`ENG-ERR-08 → ENG-ERR-15`)

### `ENG-ERR-08` — `VideoEncoder` Lỗi Async Do Sai H.264 Profile / Level / Kích Thước Lẻ
- **Triệu chứng:** Xuất Previs Striped Pill (`1280×534`) hoặc video đứng (`1080×1920`) văng lỗi `EncodingError: Codec configuration is not supported` trên máy Windows Intel UHD / NVIDIA đời cũ.
- **Nguyên nhân gốc:** Chọn cứng codec string `avc1.640028` (High Profile) hoặc kích thước chiều rộng/cao là **số lẻ** (YUV420 bắt buộc chia hết cho 2!), mà không gọi `VideoEncoder.isConfigSupported()`.
- **Phòng thủ bằng Code:**
  - Luôn làm tròn kích thước chẵn: `width = Math.floor(w / 2) * 2`, `height = Math.floor(h / 2) * 2`.
  - Thử tuần tự chuỗi fallback codec qua `await VideoEncoder.isConfigSupported(cfg)`:
    1. `avc1.640028` (High L4.0, `hardwareAcceleration: 'prefer-hardware'`)
    2. `avc1.4d0028` (Main L4.0, `prefer-hardware`)
    3. `avc1.420028` (Baseline L4.0, `prefer-software`)
    4. Fallback cuối cùng: gửi frame sang Native FFmpeg trên Backend/Desktop Sidecar.
- **Test xác minh:** Unit/E2E test chạy trên máy Intel UHD 630 (không NVIDIA) xuất thành công MP4 `1280×534 24fps` phát được trên VLC & Chrome.

### `ENG-ERR-09` — Windows GPU Driver TDR Treo Im Lặng `VideoEncoder.flush()`
- **Triệu chứng:** Khi xuất MP4 trên Windows, tiến trình encode đứng im ở `99%` mãi mãi không trả lỗi cũng không xong (do Windows Timeout Detection and Recovery reset driver GPU ngầm).
- **Nguyên nhân gốc:** Đẩy frame quá nhanh làm tràn `encoder.encodeQueueSize` khiến GPU quá tải > 2 giây và bị Windows reset driver.
- **Phòng thủ bằng Code:**
  - Áp dụng **Backpressure cứng**: trước mỗi lệnh `encoder.encode(frame)`, nếu `encoder.encodeQueueSize >= 8` thì `await` sự kiện `ondequeue` (hoặc polling 10ms).
  - Bọc `encoder.flush()` trong **Watchdog Timeout (15 giây)** — nếu quá hạn thì hủy hardware encoder và tự chuyển sang `prefer-software` hoặc Backend Native FFmpeg.
- **Test xác minh:** Xuất liên tục 3 video 28 giây trên Windows → `encodeQueueSize` không bao giờ vượt 8, 0 lần treo.

### `ENG-ERR-10` — Trôi Khung Hình & Lệch Tiếng Do Sai Toán Học Microsecond PTS
- **Triệu chứng:** Video 24fps dài 30s xuất ra bị lệch nhịp 1–2 frame hoặc Seedance/NLE báo VFR (Variable Frame Rate).
- **Nguyên nhân gốc:** Cộng dồn `timestamp += 1_000_000 / 24` (`41666.666...`) gây sai số tích lũy dấu phẩy động.
- **Phòng thủ bằng Code:**
  - Tính timestamp tuyệt đối từ chỉ số frame nguyên:
    ```ts
    const timestampUs = Math.round((frameIndex * 1_000_000) / fps);
    const nextTimestampUs = Math.round(((frameIndex + 1) * 1_000_000) / fps);
    const durationUs = nextTimestampUs - timestampUs;
    ```
- **Test xác minh:** Kiểm tra file MP4 đầu ra bằng `ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate,avg_frame_rate` → cả hai khớp chính xác `24/1`.

### `ENG-ERR-11` — Cắt Cảnh Bị Vỡ Khối (Blocky Artifacts) Do Thiếu Forced IDR Keyframe
- **Triệu chứng:** Ngay sau điểm chuyển cảnh (cut) hoặc điểm đầu clip, 1–2 giây đầu bị nhòe/vỡ ô vuông khi kéo timeline hoặc đưa làm Previs cho Seedance 2.5.
- **Nguyên nhân gốc:** Để encoder tự quyết định keyframe (thường cách nhau 10 giây), không ép keyframe tại `frameIndex === 0` và tại mỗi điểm cắt cảnh.
- **Phòng thủ bằng Code:** Truyền `{ keyFrame: frameIndex === 0 || isCutPoint || frameIndex % (fps * 2) === 0 }` vào `encoder.encode(frame, opts)`.
- **Test xác minh:** Kiểm tra bằng `ffprobe -show_frames` xác nhận frame `0` và mọi điểm cut đều có `key_frame=1`.

### `ENG-ERR-12` — Rò Rỉ GPU VRAM Do Quên `VideoFrame.close()` Trong Nhánh Exception
- **Triệu chứng:** Trình duyệt báo `Failed to construct 'VideoFrame': Out of memory` hoặc đen màn hình sau vài lần xuất/preview.
- **Nguyên nhân gốc:** `VideoFrame` giữ trực tiếp texture trong GPU memory (không chờ GC của JS!). Nếu lỗi xảy ra giữa vòng lặp mà không đóng, VRAM rò rỉ vĩnh viễn cho tới khi đóng tab.
- **Phòng thủ bằng Code:** Mọi `new VideoFrame(...)` **BẮT BUỘC** bọc trong `try { encoder.encode(frame, opts); } finally { frame.close(); }`.
- **Test xác minh:** Static lint rule + test xuất 5 lần liên tiếp: bộ nhớ GPU process của Chromium quay về mức nền sau khi kết thúc.

### `ENG-ERR-13` — File MP4 Không Phát Được Trên QuickTime / Premiere / Seedance Do Thiếu `avcC` Metadata
- **Triệu chứng:** File MP4 xuất từ WebCodecs mở trên Chrome được nhưng lỗi đen màn hình trên QuickTime, Premiere hoặc bị Seedance từ chối upload.
- **Nguyên nhân gốc:** Dùng `mp4-muxer` cũ hoặc quên truyền `metadata` (chứa `decoderConfig.description` / `avcC` box) vào muxer.
- **Phòng thủ bằng Code:**
  - Sử dụng **`mediabunny`** (hậu duệ chính thức của `mp4-muxer`, hỗ trợ đầy đủ streaming & mux/demux) và **bắt buộc** truyền đủ `(chunk, metadata)` vào `muxer.addVideoChunk(chunk, metadata)` cùng cấu hình `fastStart: 'in-memory'` (cho clip ngắn `< 30s`) để đẩy `moov` atom lên đầu file.
- **Test xác minh:** Chạy `ffprobe` & `ffmpeg -v error -i out.mp4 -f null -` báo `0 errors` và `moov` nằm trước `mdat`.

### `ENG-ERR-14` — Tràn RAM Trình Duyệt Khi Ghép Video Dài Bằng `ArrayBuffer` / `Blob`
- **Triệu chứng:** Xuất video > 3 phút trên web gây crash tab do giữ toàn bộ buffer nén trong RAM trình duyệt.
- **Nguyên nhân gốc:** Gom toàn bộ chunks vào 1 `ArrayBufferTarget` trong RAM rồi mới tạo `new Blob()`.
- **Phòng thủ bằng Code:**
  - Clip Previs ngắn (`< 30s`, ~5–15MB): dùng `Mediabunny` + `BufferTarget` trong trình duyệt rồi upload thẳng lên Server/R2.
  - Phim/tập dài (`> 60s` hoặc `1080p/4K`): **Tuyệt đối không mux toàn bộ trong RAM trình duyệt** — dùng `FileSystemWritableFileStream` (nếu lưu cục bộ) hoặc giao hẳn cho **Backend Native FFmpeg / HyperFrames Renderer** xuất trực tiếp ra ổ đĩa theo dạng stream!
- **Test xác minh:** Xuất phim demo 5 phút 1080p → RAM tab Chrome duy trì `< 400MB`.

### `ENG-ERR-15` — Bẫy `ffmpeg.wasm` (Giới Hạn 2GB & Header COOP/COEP Phá Vỡ Ảnh/OAuth)
- **Triệu chứng:** Nhúng `ffmpeg.wasm` để render 4K làm crash tại mốc 2GB WebAssembly memory; bật header `Cross-Origin-Embedder-Policy: require-corp` làm vỡ toàn bộ ảnh từ CDN bên ngoài, Google OAuth và Cloudflare R2 thiếu CORP header.
- **Nguyên nhân gốc:** Lạm dụng `ffmpeg.wasm` cho việc vốn thuộc về Native FFmpeg Server/Desktop Sidecar.
- **Phòng thủ bằng Code:** **CẤM dùng `ffmpeg.wasm` cho render/transcode production.** Toàn bộ transcode, ghép nối, 2-pass `loudnorm`, HLS `.m3u8`, ACES LUT và HyperFrames đều chạy qua **Native FFmpeg binary** (đã có sẵn trong `packages/ffmpeg` / Sidecar).
- **Test xác minh:** Kiểm tra `package.json` của `apps/web` không chứa `@ffmpeg/ffmpeg`; toàn bộ trang tải sạch không cần COOP/COEP cản trở OAuth/R2.

---

## Tầng 3 — Backend AI Video Bất Đồng Bộ, Webhook, Storage & Ví Credit (`ENG-ERR-16 → ENG-ERR-23`)

### `ENG-ERR-16` — Dùng Hàng Đợi Trong RAM (`setTimeout` / `Array`) Mất Sạch Job Đang Chạy Khi Restart Server
- **Triệu chứng:** Đang render batch 20 shot tốn $40, server reload/crash → toàn bộ 20 job mất dấu, không lấy được video từ hãng, khách hàng bị trừ tiền oan.
- **Nguyên nhân gốc:** Lưu trạng thái job bất đồng bộ (tốn 1–10 phút/shot) trong biến nhớ RAM của Node/Bun.
- **Phòng thủ bằng Code:**
  - Mọi lệnh gọi model AI đều tạo bản ghi bền vững trong bảng `render_jobs` (SQLite WAL ở chế độ Studio nội bộ; PostgreSQL + BullMQ/Redis ở chế độ SaaS quy mô lớn) với máy trạng thái nghiêm ngặt:
    `PENDING → PREAUTH_HELD → SUBMITTED → PROCESSING → DOWNLOADING → COMPLETED | FAILED | CANCELLED`.
  - Khi server khởi động lại, **Job Recovery Sweeper** tự động quét mọi job đang ở trạng thái `SUBMITTED / PROCESSING / DOWNLOADING` quá 30 giây và chủ động poll lại Provider `external_job_id` để thu hồi video đã trả tiền!
- **Test xác minh:** Kill tiến trình server ngay khi mock provider đang xử lý job, bật lại server → Job vẫn thu hồi thành công kết quả và chuyển `COMPLETED` mà không gửi trùng request thứ 2.

### `ENG-ERR-17` — Webhook Bị Timeout, Lặp Nhiều Lần Hoặc Giả Mạo Request
- **Triệu chứng:** Hãng video gọi webhook báo xong, server tải file 80MB ngay trong hàm xử lý webhook mất 35 giây → hãng tưởng timeout nên gọi lại webhook 5 lần → tải trùng 5 bản và cộng/trừ tiền sai. Hoặc kẻ xấu gọi giả mạo `/api/v1/webhooks/provider` với payload `status: completed`.
- **Nguyên nhân gốc:** Không xác thực chữ ký HMAC, không tách khâu nhận webhook khỏi khâu download file, không có bảng chống trùng `webhook_events`.
- **Phòng thủ bằng Code:**
  - Áp dụng mô hình **Verify-Dedupe-Acknowledge (< 200ms)**:
    1. Xác thực chữ ký `HMAC-SHA256` trên raw body + kiểm tra timestamp chống replay (`<= 5 phút`).
    2. Chèn `event_id` vào bảng `webhook_events` (UNIQUE constraint) — nếu trùng, trả ngay `200 OK` và bỏ qua.
    3. Đẩy tác vụ tải file vào worker nền rồi trả ngay `200 OK` trong `< 100ms`.
- **Test xác minh:** Integration test bắn 5 webhook giống hệt nhau song song + 1 webhook sai chữ ký → chữ ký sai bị `401`, 5 webhook trùng chỉ tạo đúng `1` file media & `1` giao dịch capture.

### `ENG-ERR-18` — Double-Click / Retry Gây Bắn Trùng Request Đốt Tiền API Kép
- **Triệu chứng:** User bấm nút "Generate Video" 2 lần liên tiếp (hoặc mạng chập chờn tự retry) → gửi 2 job giống hệt nhau sang Seedance/Veo, tốn gấp đôi tiền.
- **Nguyên nhân gốc:** Thiếu `Idempotency-Key` và thiếu khóa cập nhật trạng thái có điều kiện ở DB.
- **Phòng thủ bằng Code:**
  - Mọi `POST /api/v1/jobs/generate` **BẮT BUỘC** đính kèm header `Idempotency-Key: <sha256(projectId + nodeId + promptHash + paramsHash + clientNonce)>`.
  - DB đặt `UNIQUE(workspace_id, idempotency_key)` + cập nhật trạng thái bằng guarded SQL: `UPDATE render_jobs SET status = 'SUBMITTED' WHERE id = ? AND status = 'PREAUTH_HELD'`. Nếu `changes === 0` → dừng ngay!
- **Test xác minh:** Bắn 10 request song song cùng `Idempotency-Key` → Provider Mock chỉ nhận đúng `1` cuộc gọi duy nhất.

### `ENG-ERR-19` — Lưu Trực Tiếp URL Tạm Của Provider (Hết Hạn Sau 1–24 Giờ Gây Vỡ Toàn Bộ Phim)
- **Triệu chứng:** Hôm nay dựng phim xong đẹp long lanh; ngày mai mở lại dự án thì toàn bộ 80 shot báo `403 Forbidden` / ảnh vỡ!
- **Nguyên nhân gốc:** URL trả về từ Kling, Veo, Seedance, fal.ai, Replicate chỉ là signed URL tạm thời hết hạn sau 1–24h.
- **Phòng thủ bằng Code:**
  - **CẤM lưu URL bên ngoài làm nguồn chính.** Ngay khi job chuyển `DOWNLOADING`, worker tải file về kho nội bộ (`Local Storage` hoặc **Cloudflare R2** qua `AWS4-HMAC-SHA256` kèm **Local R2 Mirror fallback**), tính **SHA-256 content hash** để chống trùng lặp (Content-Addressable Storage), tạo thumbnail + metadata `ffprobe`, rồi mới đánh dấu `COMPLETED`.
  - Khi trả ra Frontend, cấp **Short-Lived Presigned URL** hoặc stream qua `/api/v1/media/:assetId/stream` có hỗ trợ `Accept-Ranges` & `206 Partial Content`.
- **Test xác minh:** Tắt mock provider server sau khi job `COMPLETED` → Mở lại dự án vẫn phát video bình thường từ kho Local/R2.

### `ENG-ERR-20` — Lỗ Hổng SSRF Khi Người Dùng Nhập URL Ảnh/Video Tham Chiếu
- **Triệu chứng:** Trong chế độ SaaS, user dán URL `http://127.0.0.1:8188/system_stats` hoặc `http://169.254.169.254/latest/meta-data/` vào ô Reference Image URL → server tự gọi vào mạng nội bộ hoặc ComfyUI local!
- **Nguyên nhân gốc:** Backend dùng `fetch(userUrl)` trực tiếp không kiểm tra IP đích sau khi phân giải DNS.
- **Phòng thủ bằng Code:**
  - Viết module `safeExternalFetch(url)` bắt buộc: chỉ chấp nhận `https://` (chỉ mở `http://127.0.0.1` cho nội bộ sidecar whitelist không nhận từ user input), phân giải DNS trước và **chặn tuyệt đối mọi IP private/loopback/link-local/metadata** (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`), cấm redirect sang IP cấm, giới hạn `maxBytes` & `Content-Type` là ảnh/video/audio thật (kiểm tra magic bytes).
- **Test xác minh:** Security test truyền `http://127.0.0.1:8188`, `http://169.254.169.254`, `http://[::1]` → đều trả về `400 SSRF_BLOCKED`.

### `ENG-ERR-21` — Race Condition Trừ Ví Credit Gây Số Dư Âm Hoặc Không Hoàn Tiền Khi Lỗi
- **Triệu chứng:** User có 100 Credit, mở 5 tab bấm Gen cùng lúc (mỗi job 80 Credit) → cả 5 job đều lọt qua kiểm tra `if (wallet.balance >= 80)` khiến ví bị âm `-300`! Hoặc job lỗi từ hãng nhưng không tự động hoàn tiền.
- **Nguyên nhân gốc:** Đọc-rồi-ghi (`SELECT` rồi mới `UPDATE`) không nằm trong giao dịch nguyên tử.
- **Phòng thủ bằng Code:**
  - Dùng mô hình **Pre-Auth Ledger (`HOLD → CAPTURE / RELEASE`)** với SQL nguyên tử:
    ```sql
    UPDATE wallets
    SET available_credits = available_credits - :cost,
        held_credits = held_credits + :cost,
        updated_at = CURRENT_TIMESTAMP
    WHERE workspace_id = :wid AND available_credits >= :cost;
    ```
    Chỉ khi `affectedRows === 1` mới cho phép tạo job! Khi job thành công → `CAPTURE` (trừ `held_credits`), khi thất bại/hủy → `RELEASE` (cộng lại vào `available_credits`), mọi biến động ghi bất biến vào `credit_ledger`.
- **Test xác minh:** Bắn 20 request đồng thời trên ví 100 Credit (mỗi request 60 Credit) → chính xác `1` request thành công, `19` request trả `402 INSUFFICIENT_CREDITS`, số dư không bao giờ `< 0`.

### `ENG-ERR-22` — Lỗi Kẹt Cổng / Không Bắt Được Cả LAN & Localhost (`ERR-20261125-005`)
- **Triệu chứng:** Mobile Companion trên điện thoại quét QR không vào được máy tính do server chỉ bind `127.0.0.1`, hoặc port cố định `3000` bị app khác chiếm khiến desktop app crash khi mở.
- **Nguyên nhân gốc:** Hard-code port tĩnh và chỉ bind 1 interface.
- **Phòng thủ bằng Code:** Server hỗ trợ **cổng động** (tự dò cổng trống nếu cổng mặc định bận, ghi vào runtime config cho Desktop shell) và bind **`0.0.0.0`** (cùng check `127.0.0.1`) khi bật chế độ LAN Companion; các Sidecar AI nguy hiểm (`ComfyUI`, `ai-toolkit`) ngược lại **khóa cứng `127.0.0.1`**.
- **Test xác minh:** Chiếm trước cổng mặc định rồi khởi chạy app → app tự nhảy sang cổng kế tiếp và kết nối bình thường từ cả `127.0.0.1` lẫn IP LAN.

### `ENG-ERR-23` — Rò Rỉ API Key / Cookie / Signed URL Vào Log Hoặc API Response
- **Triệu chứng:** File log lỗi hoặc endpoint `GET /api/v1/system/config` lộ nguyên chuỗi `GEMINI_VEO_API_KEY`, `R2_SECRET_ACCESS_KEY` về Frontend.
- **Nguyên nhân gốc:** Trả thẳng object config từ DB hoặc `console.error(err)` chứa Axios/Fetch header `Authorization`.
- **Phòng thủ bằng Code:** Mã hóa mọi API Key trong DB bằng **AES-256-GCM** (key lưu trong OS Keychain / env `MASTER_KEY`); API chỉ trả mask dạng `sk-****...9a2f`; logger tự động redact mọi trường khớp `/key|secret|token|authorization|cookie|password/i`.
- **Test xác minh:** Inspect toàn bộ response của `/api/v1/admin/*` & `/api/v1/system/*` + file log → 0 chuỗi secret thật xuất hiện.

---

## Tầng 4 — Đóng Gói Desktop Windows/macOS (`Electrobun` vs `Electron` vs `Tauri v2`) (`ENG-ERR-24 → ENG-ERR-30`)

> **Quyết định Kiến trúc Desktop cho `1STUDIO`:**
> Do kế thừa trực tiếp `HBAI-Ltd/Toonflow-app` (MIT) đã thiết kế sẵn `apps/desktop` với **`Electrobun` + `Bun` + `WebView2` (Windows) / `WKWebView` (macOS)** (kích thước nhẹ ~30–50MB thay vì 250MB của Electron, khởi động `< 1s`, chạy thẳng TypeScript/Bun backend không cần duy trì 2 runtime Node+Rust như Tauri), ta dùng **Electrobun** làm vỏ Desktop chính, đồng thời **áp buộc các phòng vệ OS native C#/Win32 dưới đây** để đạt độ bền ngang phần mềm thương mại hạng A!

### `ENG-ERR-24` — Zombie Process `ComfyUI / Python / FFmpeg` Khóa Chết Cổng 8188 & GPU VRAM Sau Khi App Crash
- **Triệu chứng:** Tắt nóng app (hoặc app crash qua Task Manager), nhưng `python.exe` (ComfyUI) vẫn chạy ngầm chiếm sạch 20GB VRAM và khóa chết cổng `8188` khiến lần mở sau báo lỗi `EADDRINUSE`.
- **Nguyên nhân gốc:** Dùng `child_process.spawn` thông thường trên Windows — khi tiến trình cha chết đột ngột, Windows **không tự giết** cây tiến trình con.
- **Phòng thủ bằng Code:**
  - Trên Windows: Khởi chạy mọi sidecar thông qua helper native (đặt trong `apps/desktop/native/sidecarSupervisor.cs`) gán tiến trình con vào **Win32 Job Object** có cờ **`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`**! Ngay khoảnh khắc tiến trình cha crash hoặc bị End Task, nhân Windows tự động diệt sạch 100% cây tiến trình con và trả sạch VRAM!
  - Trên macOS/Linux: Chạy sidecar trong Process Group riêng (`detached: true` + `kill(-pid)` khi shutdown + heartbeat pipe tự hủy sau 5s mất kết nối cha).
- **Test xác minh:** Mở app + bật sidecar giả lập → bắn `taskkill /F /PID <desktopPid>` → sau 2 giây kiểm tra `Get-Process` xác nhận `0` tiến trình con còn sót lại.

### `ENG-ERR-25` — Quên Dọn Cổng & PID Mồ Côi Khi Khởi Động Lại
- **Triệu chứng:** Người dùng bấm mở app 2 lần liên tiếp tạo 2 instance tranh chấp DB và cổng API.
- **Nguyên nhân gốc:** Thiếu Single-Instance Lock và Startup Port Audit.
- **Phòng thủ bằng Code:** Dùng Windows Named Mutex (`Global\1STUDIO_FILM_ENGINE_LOCK`) (tương tự `checkRunning.cs` của Toonflow) để focus cửa sổ cũ thay vì mở bản thứ 2; kiểm tra file PID của sidecar cũ lúc boot để dọn sạch trước khi spawn mới.
- **Test xác minh:** Chạy `.exe` 2 lần liên tiếp → chỉ tồn tại đúng `1` instance và cửa sổ đang chạy được đẩy lên foreground.

### `ENG-ERR-26` — Hỏng Database SQLite WAL (`-wal` / `-shm`) Do OneDrive / Antivirus / Multi-Writer
- **Triệu chứng:** App bất ngờ báo `SQLITE_BUSY: database is locked` hoặc `SQLITE_CORRUPT: database disk image is malformed` trên máy Windows của người dùng.
- **Nguyên nhân gốc:** Đặt file `.sqlite` trong thư mục `Documents/` (bị OneDrive tự đồng bộ ghi đè file `-wal`/`-shm`), hoặc mở 2 tiến trình (Desktop + Sidecar Python) ghi trực tiếp vào cùng 1 file SQLite.
- **Phòng thủ bằng Code:**
  - Đặt DB mặc định tại **`%LOCALAPPDATA%\1StudioFilm\data\studio.db`** (tuyệt đối ngoài OneDrive/Desktop/Documents).
  - Áp dụng **Single-Writer Architecture:** Chỉ duy nhất tiến trình `apps/server` (Bun) được mở ghi SQLite; mọi sidecar Python chỉ gửi kết quả qua HTTP/IPC về `apps/server`.
  - Bắt buộc cấu hình lúc khởi tạo kết nối:
    ```sql
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    ```
  - Khi tắt app bình thường: gọi `PRAGMA wal_checkpoint(TRUNCATE);` và tự động sao lưu rolling backup 7 bản gần nhất.
- **Test xác minh:** Stress test 50 concurrent HTTP writes vào API → `0` lỗi `SQLITE_BUSY`, `PRAGMA integrity_check` trả về `ok`.

### `ENG-ERR-27` — Đường Dẫn Windows Có Dấu Tiếng Việt Hoặc Khoảng Trắng Làm Vỡ Python / FFmpeg / ComfyUI
- **Triệu chứng:** Cài app hoặc đặt tên dự án vào `C:\Users\Nguyễn Văn A\Dự án mới\...` khiến FFmpeg filtergraph (`lut3d=`) và `ostris/ai-toolkit` lỗi `UnicodeEncodeError` hoặc không đọc được file.
- **Nguyên nhân gốc:** Nhiều công cụ C/C++/Python bản Windows truyền đối số dòng lệnh qua codepage ANSI và filtergraph FFmpeg tách tham số bằng dấu `:` / `'` / khoảng trắng.
- **Phòng thủ bằng Code:**
  - Kho Media/Cache/Sidecar mặc định cài ở đường dẫn **100% ASCII không dấu, không khoảng trắng** (VD: `E:\1StudioData\` hoặc `%LOCALAPPDATA%\1StudioFilm\`).
  - Mọi tên file media lưu trên đĩa đặt theo **UUID + slug ASCII** (tên hiển thị tiếng Việt có dấu chỉ lưu trong cột `title` của Database!).
  - Mọi đường dẫn truyền vào FFmpeg `lut3d`/`subtitles` được escape chuẩn (`\\:` và dấu `/` forward slash).
- **Test xác minh:** Tạo dự án tên tiếng Việt có đầy đủ dấu & ký tự đặc biệt `"Phim Tết 2027 — Đại Chiến Rồng (Bản 1)"` → xuất MP4 + ACES `.cube` LUT + CapCut draft chạy `0 errors`.

### `ENG-ERR-28` — Windows SmartScreen Chặn Khởi Chạy / Xóa Nhầm Sidecar `.exe`
- **Triệu chứng:** Máy khách mới cài bản đóng gói bị Windows Defender SmartScreen hiện màn hình xanh cảnh báo hoặc xóa file helper `.exe`.
- **Nguyên nhân gốc:** Chỉ ký số file installer chính mà quên ký đệ quy các binary con (`sidecarSupervisor.exe`, `ffmpeg.exe`, `.dll`).
- **Phòng thủ bằng Code:** Giữ nguyên pipeline ký đệ quy (tham khảo `apps/desktop/scripts/signWindows.ts` & `.github/workflows/signPath.yml` trong Toonflow) ký toàn bộ `.exe`/`.dll` trong gói phát hành; đối với bản dùng nội bộ `1STUDIO`, cung cấp script PowerShell thêm exclusion cho `E:\1StudioData` (chỉ khi Chủ tịch chủ động chạy).
- **Test xác minh:** Kiểm tra chữ ký số `Get-AuthenticodeSignature` cho toàn bộ binary trước mỗi đợt release thương mại.

### `ENG-ERR-29` — Vi Phạm Giấy Phép GPL Do Nhúng FFmpeg/ComfyUI Không Đúng Ranh Giới
- **Triệu chứng:** Đóng gói FFmpeg biên dịch với `--enable-gpl --enable-libx264` theo dạng thư viện liên kết tĩnh/động vào binary đóng hoặc copy code Python GPL vào repo thương mại → rủi ro kiện tụng khi mở SaaS.
- **Nguyên nhân gốc:** Nhầm lẫn giữa "gọi tiến trình độc lập qua CLI/HTTP" và "tích hợp thư viện chung không gian bộ nhớ".
- **Phòng thủ bằng Code:** FFmpeg, ComfyUI, Blender MCP, UniRig chạy **100% ở tiến trình độc lập (out-of-process)**; tải tự động qua Sidecar Manager (người dùng chủ động cài/tải model) kèm hiển thị rõ tệp `THIRD_PARTY_LICENSES.txt`.
- **Test xác minh:** Audit `package.json` & binary dependency tree xác nhận `0` thư viện GPL/AGPL link trực tiếp vào `apps/web` hoặc `apps/server`.

### `ENG-ERR-30` — Thiếu Microsoft Edge WebView2 Runtime Trên Windows Trống
- **Triệu chứng:** Mở Desktop app trên máy Windows Server / Windows 10 sạch bị màn hình trắng không hiện UI.
- **Nguyên nhân gốc:** Electrobun dùng WebView2 hệ thống; máy sạch chưa cài Evergreen WebView2.
- **Phòng thủ bằng Code:** Kế thừa `apps/desktop/installer/checkWebView2.cpp` & `webview2.nsh` từ Toonflow để tự động kiểm tra và mời cài Evergreen Bootstrapper ngay bước cài đặt.
- **Test xác minh:** Installer kiểm tra khóa Registry `HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}` trước khi khởi chạy UI.

---

## Tầng 5 — GPU Sidecar, ComfyUI Headless & Điều Phối Đa Model Local (`ENG-ERR-31 → ENG-ERR-37`)

### `ENG-ERR-31` — Tràn VRAM Do Chạy Song Song Nhiều Model Trên Cùng 1 GPU
- **Triệu chứng:** Chạy đồng thời `Wan 2.2` (18GB VRAM) + `ACE-Step 1.5` (8GB) + `CosyVoice3` (4GB) trên cùng 1 card RTX 4090 24GB → lập tức `torch.cuda.OutOfMemoryError`.
- **Nguyên nhân gốc:** Không có bộ điều phối độc quyền GPU (GPU Lease Manager).
- **Phòng thủ bằng Code:**
  - Nguyên tắc sắt: **1 Tiến trình GPU Worker = 1 Card GPU** (ghim cứng qua `CUDA_VISIBLE_DEVICES=0`, nếu có 2 card thì mở 2 worker tách biệt).
  - Xây dựng **GPU Lease & Residency Scheduler** trong `apps/server`: tại mỗi thời điểm, trên mỗi GPU chỉ cho phép **1 model/job nặng nắm quyền lease** (các job nhẹ CPU như FFmpeg/VieNeu-TTS chạy song song bình thường).
- **Test xác minh:** Đẩy đồng thời 1 job Wan + 1 job ACE-Step + 1 job SeedVR2 vào máy 1 GPU → Scheduler xếp hàng tuần tự theo nhóm model, 0 lần OOM.

### `ENG-ERR-32` — Giữ Tiến Trình Worker Sau Khi Bị CUDA OOM (CUDA Context Đã Hỏng Vĩnh Viễn)
- **Triệu chứng:** Sau 1 lần bị CUDA OOM, các job tiếp theo (dù rất nhẹ) liên tục thất bại hoặc trả ảnh đen/rác vì `cudaErrorIllegalAddress` / VRAM bị phân mảnh không xả được bằng `torch.cuda.empty_cache()`.
- **Nguyên nhân gốc:** Chỉ bắt `except RuntimeError` trong Python rồi tiếp tục nhận job trên tiến trình CUDA đã hỏng.
- **Phòng thủ bằng Code:** Khi Sidecar Supervisor phát hiện `CUDA out of memory` hoặc `CUDA error` trong stdout/stderr của worker → **ngắt ngay (`SIGKILL` / `TerminateProcess`) tiến trình worker đó**, đánh dấu job `RETRY_WITH_LOWER_RES` (hoặc xả cache), rồi tự động spawn lại tiến trình worker mới tinh trong 3–5 giây!
- **Test xác minh:** Tiêm lỗi giả lập `CUDA out of memory` vào worker → Supervisor tái khởi động worker sạch mới và job tiếp theo chạy PASS 100%.

### `ENG-ERR-33` — Model Swap Thrashing (Nạp Đi Nạp Lại Model 20GB Làm Chậm Gấp 5 Lần)
- **Triệu chứng:** Hàng đợi xen kẽ: `Shot 1 Ảnh (FLUX)` → `Shot 1 Video (Wan)` → `Shot 2 Ảnh (FLUX)` → `Shot 2 Video (Wan)` khiến mỗi bước mất thêm 45 giây xóa/nạp checkpoint từ SSD lên VRAM.
- **Nguyên nhân gốc:** Hàng đợi FIFO ngây thơ không gom nhóm theo model đang nằm sẵn trong VRAM.
- **Phòng thủ bằng Code:**
  - Triển khai **Model-Affinity Batch Queue + Cooldown Timer (mặc định 15 phút)**:
    - Tự động gom toàn bộ các job cùng loại model đang chờ (VD: chạy hết batch 4 ảnh `FLUX.2 Klein` trước, sau đó mới đổi sang `Wan 2.2` chạy hết 4 shot video, rồi mới đổi sang `ACE-Step`!).
    - Chỉ unload model sang model khác khi batch hiện tại rỗng hoặc job ưu tiên `URGENT` vượt ngưỡng chờ.
- **Test xác minh:** Đẩy xen kẽ 4 job A + 4 job B → Scheduler thực thi `A,A,A,A → B,B,B,B`, số lần swap model giảm từ `7` xuống còn `1`!

### `ENG-ERR-34` — Gửi Nhầm ComfyUI UI Workflow JSON Thay Vì API Prompt JSON
- **Triệu chứng:** Gọi `POST http://127.0.0.1:8188/prompt` trả lỗi `400 Bad Request: invalid prompt` dù file `.json` mở đẹp trên giao diện web ComfyUI.
- **Nguyên nhân gốc:** ComfyUI có 2 định dạng JSON hoàn toàn khác nhau: UI Graph JSON (`nodes: [...]`, `links: [...]`) và API Prompt JSON (`{ "3": { "class_type": "...", "inputs": {...} } }`).
- **Phòng thủ bằng Code:**
  - Mọi template workflow lưu trong `@1studio/provider-router/workflows/` đều ở chuẩn **API Prompt JSON** + hệ thống biến **`ComfyKit $param` DSL** (`$prompt`, `$width`, `$height`, `$seed`, `$ref_image`) đã được validate schema bằng Zod trước khi gửi!
  - Cung cấp luôn **Workflow Importer** tự phát hiện nếu user upload nhầm UI JSON và cảnh báo hướng dẫn export đúng chuẩn API Format.
- **Test xác minh:** Unit test truyền UI JSON vào Validator → bị chặn với mã lỗi rõ ràng `COMFY_UI_JSON_NOT_SUPPORTED`.

### `ENG-ERR-35` — Lỗi Kích Thước Tĩnh & Nhiễm Latent Khi Dùng Ảnh Tham Chiếu Khác Tỉ Lệ
- **Triệu chứng:** Đưa ảnh đứng `9:16` vào workflow ComfyUI viết sẵn cho `16:9` làm kéo dãn biến dạng mặt nhân vật hoặc lỗi tensor shape mismatch.
- **Nguyên nhân gốc:** Hard-code `EmptyLatentImage(1280, 720)` không đọc kích thước thực tế từ ảnh đầu vào.
- **Phòng thủ bằng Code:** Mọi workflow I2V / Edit / Upscale của `1STUDIO` dùng node đọc kích thước động (`GetImageSize` + làm tròn chia hết cho 16/32 tùy model: Wan chia hết cho 16, LTX chia hết cho 32, FLUX chia hết cho 16) và tự động tính padding/aspect ratio.
- **Test xác minh:** Test workflow với 3 tỉ lệ `16:9`, `9:16`, `2.39:1` → 0 lỗi shape mismatch, mặt nhân vật không méo.

### `ENG-ERR-36` — Lỗ Hổng RCE Khi Mở ComfyUI Ra Mạng LAN Hoặc Cài Custom Node Rác
- **Triệu chứng:** Mở `--listen 0.0.0.0` cho ComfyUI trên máy trạm cho phép bất kỳ thiết bị nào trong mạng (hoặc DNS rebinding từ trình duyệt) thực thi Python tùy ý (Remote Code Execution).
- **Nguyên nhân gốc:** ComfyUI không có xác thực mặc định; nhiều custom node bên thứ 3 chứa lỗ hổng hoặc gửi telemetry ngầm.
- **Phòng thủ bằng Code:**
  - Bắt buộc khởi chạy ComfyUI với cờ **`--listen 127.0.0.1 --port 8188 --disable-auto-launch`** (và tắt partner/telemetry nodes không cần thiết); mọi giao tiếp từ Web/LAN đều đi qua `apps/server` đã xác thực JWT + RBAC.
  - Danh sách Custom Nodes của `1STUDIO` được khóa cứng theo commit SHA trong `sidecar-manifest.json`.
- **Test xác minh:** Quét port từ máy khác trong LAN tới `:8188` → `Connection Refused`.

### `ENG-ERR-37` — Tải Model Hugging Face 15GB Bị Đứt Giữa Chừng Hoặc Treo IPv6 Windows
- **Triệu chứng:** Tải checkpoint `.safetensors` trên Windows đứng im ở 0% hàng giờ (lỗi IPv6 routing) hoặc rớt mạng ở 85% để lại file hỏng gây lỗi `SafetensorError` khi load.
- **Nguyên nhân gốc:** Không ép IPv4, không hỗ trợ HTTP Range resume và không ghi ra file tạm `.part` trước khi kiểm tra SHA-256.
- **Phòng thủ bằng Code:** Bộ **Model Hub Downloader** của `1STUDIO` ép IPv4 (`family: 4`), hỗ trợ resume đa luồng (`Accept-Ranges`), tải vào `<filename>.part`, đối chiếu **SHA-256** xong mới atomic `rename` sang `.safetensors`.
- **Test xác minh:** Ngắt mạng giữa chừng khi tải file test 50MB rồi bật lại → Downloader tự tiếp tục từ byte đã tải và vượt qua kiểm tra SHA-256.

---

## Tầng 6 — Đồng Chỉnh Sửa Người–AI & An Toàn Agent Tự Hành (`ENG-ERR-38 → ENG-ERR-41`)

### `ENG-ERR-38` — Agent AI Tự Động Ghi Đè Đứt Bản Dựng Mà Chủ Tịch Đã Chỉnh Tay
- **Triệu chứng:** Chủ tịch vừa chỉnh tay timing cắt cảnh Shot 14 + sửa câu thoại + chỉnh âm lượng nhạc, xong chạy lại bước "Regenerate Shot 15" thì Agent ghi đè mất sạch mọi chỉnh sửa tay trước đó!
- **Nguyên nhân gốc:** Lưu toàn bộ project trong 1 file JSON phẳng; mỗi lần AI chạy lại thì ghi đè toàn bộ cây JSON.
- **Phòng thủ bằng Code:** Áp dụng đúng kiến trúc **`openfilm` (MIT)**:
  - Tách 2 lớp dữ liệu: `base_manifest` (do AI sinh) và **`human_overrides`** (bất biến — mọi chỉnh sửa tay của người dùng ghi vào đây kèm `locked: true`).
  - Khi AI cập nhật lại kịch bản/shot, chạy **3-Way Semantic Merge**: mọi thuộc tính đã có trong `human_overrides` hoặc track đang `locked` được bảo toàn 100%, chỉ báo xung đột nếu cần người dùng chọn.
- **Test xác minh:** Sửa tay trim-in của Shot 5 → Chạy lại AI Re-plan toàn Scene → trim-in của Shot 5 giữ nguyên 100%.

### `ENG-ERR-39` — Vòng Lặp Agent Tự Hành "Đốt Sạch Thẻ Tín Dụng" Trong Đêm
- **Triệu chứng:** Agent gặp 1 shot bị lỗi VLM QC, tự re-roll 40 lần liên tiếp trên Kling 4 / Veo 3.1 đốt bay $200 chỉ vì 1 lỗi kịch bản mà re-roll không bao giờ chữa được.
- **Nguyên nhân gốc:** Thiếu giới hạn ngân sách cứng, thiếu luật 3 Cú Trượt và thiếu cổng xác nhận chi phí.
- **Phòng thủ bằng Code:**
  - Mọi tool MCP/API sinh tiêu tốn tiền thực bắt buộc có cờ **`_confirmed: true`** (hoặc nằm trong **Pre-Approved Budget Envelope** do Chủ tịch duyệt tại Cổng #1/#2).
  - Khóa cứng **4 Tầng Phanh Tài Chính**:
    1. `maxBatchSize = 4` (cấm nổ >4 job/đợt trước khi kiểm chứng).
    2. `maxRetriesPerShot = 3` (**Luật 3 Cú Trượt** — thất bại 2 lần cùng triệu chứng → dừng re-roll, tự chuyển `L5` đổi cấu trúc hoặc đánh dấu `NEEDS_HUMAN_REVIEW`).
    3. `projectHardBudgetCapUsd` (chạm 80% cảnh báo đỏ, chạm 100% khóa cứng toàn bộ Cloud API).
    4. Draft-First Enforcement (ép chạy `480p/360p` trước khi cho phép mở nút `Promote to 1080p/4K`).
- **Test xác minh:** Cho mock VLM liên tục trả `FAIL` trên 1 shot → Agent tự dừng đúng sau lần thử thứ 3 và gửi thông báo Mobile Companion thay vì chạy sang lần 4.

### `ENG-ERR-40` — Ô Nhiễm Ngữ Cảnh Khi Chạy Cold-Read & Blind Jury (Anchored Bias)
- **Triệu chứng:** Agent Giám khảo tự chấm bản dựng 9.5/10 dù video bị đơ mặt và kịch bản vô lý vì nó đọc thấy lời giải thích ý đồ của Agent Đạo diễn và điểm 8.5 của vòng trước trong cùng lịch sử chat!
- **Nguyên nhân gốc:** Dùng chung 1 session LLM cho cả Đạo diễn lẫn Giám khảo.
- **Phòng thủ bằng Code:** `Cold-Read` (Cổng #1) và `Blind Jury` (Cổng #3) **BẮT BUỘC** gọi qua endpoint `runIsolatedAuditSession()` tạo payload hoàn toàn sạch (`messages = [systemRubric, rawArtifactOnly]`, `0` lịch sử chat, `0` ghi chú ý đồ tác giả, `0` điểm các vòng trước).
- **Test xác minh:** Kiểm tra payload gửi tới LLM của Blind Jury trong integration test: `messages.length === 2` và không chứa bất kỳ chuỗi nào từ `director_notes` hoặc `previous_score`.

### `ENG-ERR-41` — Từ Chối Safety Filter Của Hãng Làm Treo Cả Pipeline Phim Hành Động
- **Triệu chứng:** Kịch bản phim hành động có từ `"bắn súng"`, `"máu"`, `"đâm"` bị Veo 3.1 / Kling / Nano Banana chặn `CONTENT_POLICY_VIOLATION` khiến pipeline dừng đột ngột.
- **Nguyên nhân gốc:** Gửi thô prompt chứa từ nhạy cảm thẳng sang API mà không qua lớp trung hòa điện ảnh.
- **Phòng thủ bằng Code:** Nhúng **Pre-Flight Prompt Linter & Safety Neutralizer** (học từ `Pixelle-Video` + `qa4.py` + `09_SO_DEN_LOI`): tự động kiểm tra 20 Cấm kỵ + thay thế từ nhạy cảm sang ngôn ngữ hành động điện ảnh an toàn (VD: mô tả hiệu ứng ánh sáng, khói, tư thế né tránh, tia lửa) kèm log giải trình cho user duyệt trước khi bắn API.
- **Test xác minh:** Truyền 10 prompt chứa từ cấm/nhạy cảm qua Compiler → 100% bị gắn cờ cảnh báo hoặc được gợi ý bản trung hòa hợp lệ trước khi tiêu tốn credit.

---

## Tầng 7 — Xuất Bản NLE & Đường Ống Video Chuẩn Phát Sóng (`ENG-ERR-42 → ENG-ERR-46`)

### `ENG-ERR-42` — Video Xuất Ra Bị Bạc Màu / Sai Gamma Hoặc Đen Màn Hình Trên iPhone/Premiere
- **Triệu chứng:** Video xem trong Chrome thấy đen sâu đẹp, xuất xong gửi lên iPhone/TikTok/Premiere thì xám xịt (washed out) hoặc QuickTime không mở được.
- **Nguyên nhân gốc:** FFmpeg mặc định giữ `yuv444p` (không tương thích thiết bị di động) hoặc quên gắn thẻ màu Rec.709.
- **Phòng thủ bằng Code:** Mọi lệnh xuất chuẩn phát hành (Delivery Master) **BẮT BUỘC** khóa đủ cờ:
  ```bash
  -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart
  ```
- **Test xác minh:** `ffprobe` xác nhận `pix_fmt=yuv420p`, `color_space=bt709`, `color_primaries=bt709`, `color_transfer=bt709`.

### `ENG-ERR-43` — Lệch Tiếng (Audio Desync) Do Trộn Video VFR & Khác Tần Số Mẫu
- **Triệu chứng:** Đầu phim 2 tiếng khớp miệng hoàn hảo, đến phút 90 tiếng đi trước hình 1.5 giây!
- **Nguyên nhân gốc:** Các model AI trả về FPS hơi lệch (`23.976` vs `24.0` vs `25` vs `30` VFR) và audio trả về lẫn lộn `24kHz` (TTS) với `44.1kHz` / `48kHz`.
- **Phòng thủ bằng Code:** Ngay bước ingest (trước khi vào Timeline), mọi clip video đều chuẩn hóa về **CFR cố định của dự án** (`-vsync cfr -r 24` hoặc `30`) và mọi audio stem chuẩn hóa về **48kHz Stereo PCM (`-ar 48000 -ac 2`)**.
- **Test xác minh:** Ghép nối thử 100 clip liên tiếp dài 10 phút với xung click đồng bộ đầu/cuối → sai lệch hình–tiếng cuối file `< 15ms` (`< 0.5 frame`).

### `ENG-ERR-44` — Lỗi 2-Pass FFmpeg `loudnorm` Do Sai Hoa/Thường Tham Số
- **Triệu chứng:** Bước cân âm lượng chuẩn `-14 LUFS` (YouTube/Streaming) thất bại hoặc âm lượng nhảy giật cục.
- **Nguyên nhân gốc:** Pass 1 của FFmpeg xuất JSON bằng chữ HOA (`input_i`, `input_tp`, `input_lra`, `input_thresh`, `target_offset`), nhưng khi đưa vào Pass 2 lại viết sai tên biến hoặc quên `linear=true`.
- **Phòng thủ bằng Code:** Ánh xạ chính xác Pass 1 JSON → Pass 2 filter:
  `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${p1.input_i}:measured_LRA=${p1.input_lra}:measured_TP=${p1.input_tp}:measured_thresh=${p1.input_thresh}:offset=${p1.target_offset}:linear=true:print_format=summary`.
- **Test xác minh:** Đo lại file master bằng `ebur128` / `loudnorm` → Integrated Loudness nằm trong `[-14.5, -13.5] LUFS` và True Peak `<= -1.0 dBTP`.

### `ENG-ERR-45` — Lỗi Xuất Dự Án CapCut / JianYing (`1µs` Microsecond & Đường Dẫn OS)
- **Triệu chứng:** Mở file `draft_content.json` xuất sang CapCut bị lệch độ dài toàn bộ clip đi 1.000 lần hoặc mất sạch liên kết file media trên Windows/macOS.
- **Nguyên nhân gốc:** CapCut/JianYing tính toàn bộ `start`/`duration` theo **microseconds (`seconds * 1_000_000`, số nguyên)** chứ không phải milliseconds; bản v10 yêu cầu đủ cấu trúc `draft_meta_info.json` + đường dẫn tuyệt đối hợp lệ (và cần quyền thư mục trên macOS).
- **Phòng thủ bằng Code:** Hợp nhất chuẩn từ `openfilm/jianying.mjs` + fix của `video-shotcraft` + schema v10 của `VectCutAPI` vào `@1studio/nle-exporters/capcut.ts`, ép kiểu `Math.round(sec * 1_000_000)` và tùy chọn đóng gói **Portable Bundle Folder** (chép media vào thư mục con kèm đường dẫn sạch ASCII).
- **Test xác minh:** Validate JSON đầu ra với schema CapCut v10 + xác nhận 100% đường dẫn file tồn tại trên đĩa và mọi `timerange.duration % 1 === 0`.

### `ENG-ERR-46` — Bẫy DaVinci Resolve 21.1 Free Edition & Lỗi `SetProperty('Pan')`
- **Triệu chứng:** Nút "Đẩy sang DaVinci Resolve" báo lỗi API bị khóa trên bản Free 21.1 hoặc ảnh tĩnh bị trượt sai tọa độ Pan/Zoom.
- **Nguyên nhân gốc:** DaVinci Resolve Free 21.1 chặn External Scripting API (chỉ bản Studio trả phí mới mở live scripting), đồng thời API `SetProperty('Pan')` có bug hệ tọa độ nổi tiếng.
- **Phòng thủ bằng Code:** Hỗ trợ **2 chế độ xuất DaVinci**:
  1. **Universal Offline Mode (Chạy trên cả bản Free & Studio):** Xuất chuẩn **`FCPXML 1.10`** + **`xmeml v4`** + file màu **`.cube` LUT** / **`.drx`** (import 1 click vào DaVinci không cần bản Studio!).
  2. **Live MCP Studio Mode (DaVinci Resolve Studio):** Kết nối `DaVinci Resolve MCP v5.7`, áp bản vá hệ tọa độ Pan/Tilt đã biết.
- **Test xác minh:** Export `xmeml v4` & `FCPXML 1.10` vượt qua XML Schema Validation (`xmllint` / parser) với 0 node tham chiếu rỗng.

---

## Tầng 8 — Chuẩn UI/UX, CMS 10 Phân Hệ & Kiểm Định 1Company V2.7.0 (`ENG-ERR-47 → ENG-ERR-50`)

### `ENG-ERR-47` — AI Slop Dark-Mode Lem Nhem, Chữ Sidebar Đẩy Lệch Phải & Rác Icon (`G03`, `G11`)
- **Triệu chứng:** CMS & màn quản trị tự chế nền đen tím neon khó đọc; dùng `justify-content: space-between` trên `.nav-item` đẩy chữ sang mép phải (`ERR-20261125-007`); nhồi đầy emoji/icon `data-ico=` vào menu và nút bảng; dùng `transition: all` gây giật khung hình.
- **Phòng thủ bằng Code:**
  - Mọi màn CMS & Management dùng **Light-First chuẩn 1Company V2.7.0** (`#F8FAFC`, `#FFFFFF`, `#E2E8F0`, `#0F172A`, `tabular-nums`); chỉ riêng viewport preview video/ACES dùng `#1C1E21`.
  - `.nav-item` khóa cứng `justify-content: flex-start; text-align: left;` (badge số dùng `margin-left: auto`).
  - **0** `data-ico=` trong `<nav class="sidebar-nav">`, **0** `transition: all`, **0** emoji làm icon UI (chỉ dùng SVG Lucide/custom nét chuẩn).
- **Test xác minh:** Playwright đo bounding-box khẳng định `labelRect.left - itemRect.left <= 24px` cho 100% `.nav-item`; `sloplint --render` đạt `0 FAIL`.

### `ENG-ERR-48` — Trình Soạn Thảo Chật Chội Trong Drawer 520px & Công Tắc Giả (`G14`)
- **Triệu chứng:** Nhét trình soạn kịch bản / Scene & Audio Studio vào 1 drawer nhỏ `520px` chật chội; làm checkbox giả thay cho công tắc trượt thật.
- **Phòng thủ bằng Code:**
  - Khu vực soạn thảo chi tiết (`#sceneStudioCard` / `#chapterStudioCard`) bắt buộc rộng toàn workspace (`min-height >= 380px`, textarea rộng `>= 600×360px`), hiển thị inline (0 popup modal chật chội cho chi tiết nội dung — tuân thủ `G13`/`G14`).
  - Mọi công tắc trạng thái dùng `.cms-switch` chuẩn `role="switch"` + `[aria-checked="true"]` dịch chuyển thumb thật bằng `transform: translateX(...)`.
  - `.tag-chip` bắt buộc `display: inline-flex` chống trượt chữ hashtag ra ngoài pill (`G13`).
- **Test xác minh:** Playwright đo kích thước `#chapterStudioCard`, bấm thật `.cms-switch[role="switch"]` kiểm tra `aria-checked` đổi trạng thái + vị trí thumb thay đổi thực tế.

### `ENG-ERR-49` — Bỏ Qua 3-Layer Taxonomy, SEO Slug Hoặc Streaming HLS Byte-Range (`G12`, `G13`, `G14`)
- **Triệu chứng:** CMS chỉ làm sơ sài 1 form tạo/xóa dự án; không có CRUD 3 lớp Taxonomy (Danh mục, Thể loại phim/Format, Tags), không có HLS `.m3u8` Byte-Range `206`, thiếu `/sitemap.xml`, `/robots.txt`, `JSON-LD` cho các trang Showcase/Template công khai.
- **Phòng thủ bằng Code:** Triển khai đầy đủ 100% **10 phân hệ CMS (`M01→M10`)**, `Backend/src/hls.ts` (`#EXTM3U` / `#EXT-X-ENDLIST` + HTTP `206 Accept-Ranges`), `Backend/src/r2.ts` (`AWS4-HMAC-SHA256` + Local R2 Mirror), và các route SEO inline slug không popup.
- **Test xác minh:** `node scripts/1company-orchestrate.mjs audit-gates` đạt **14/14 PASS**.

### `ENG-ERR-50` — Điểm Mù Kiểm Định Tĩnh (`Static-Audit Blindspot` — `ACQ-20261126-009`)
- **Triệu chứng:** Agent chỉ grep code và chạy unit test mock rồi báo `PASS`, nhưng mở trình duyệt thật thì màn hình mobile `390px` bị cắt mép phải, nút bấm bị layer vô hình đè lên, hoặc ảnh bìa vỡ trắng.
- **Phòng thủ bằng Code:** Bắt buộc bộ **Playwright Real-Click + DOM Geometry + Visual PNG Inspection** cho mọi release:
  - Test Desktop `1440×900` & Mobile `390×844` (assert `rect.right <= 390` và `scrollWidth <= clientWidth`).
  - Test `0` ảnh vỡ (`naturalWidth > 0`), `0` console error, `0` failed network request, `0` chữ `NaN`/`undefined`.
  - Mở xem trực tiếp ảnh PNG thật (`read_file`) của tất cả màn hình chính + ảnh chụp Android Companion bằng `adb pull` (CẤM redirect PowerShell `>`).
- **Test xác minh:** Biên bản `AGENT-BAO-CAO/Agent_6-TESTER_bao-cao-so-01.md` & `Agent 13` đính kèm đủ bằng chứng chụp ảnh thật và đo hình học.

---

## Tầng 9 — Chế Độ `0-API-Key`: Playwright `connectOverCDP` Chrome Thật & `LOCAL_CLI` Adapter (`ENG-ERR-51 → ENG-ERR-58`)

> **Phạm vi áp dụng:** Dành riêng cho chế độ **`STUDIO_INTERNAL` (1 Person Company)** giúp Chủ tịch chạy 100% không cần API Key rời (dùng CLI đã đăng nhập sẵn cho LLM + cửa sổ Chrome thật đã đăng nhập sẵn cho Google Flow/Veo 3, Kling Web, Seedance Web). **Cấm bật `CHROME_CDP_ASSISTED` trên môi trường SaaS đa người dùng công khai.**

### `ENG-ERR-51` — Gọi `context.close()` / `browser.close()` Trên `connectOverCDP` Làm Sập Sạch Cửa Sổ Chrome Đang Mở Của Chủ Tịch
- **Triệu chứng:** Kết thúc 1 shot render, script gọi `await context.close()` hoặc `await browser.close()` khiến toàn bộ trình duyệt Chrome của Chủ tịch (đang mở tab Google Flow, Kling, tài liệu) đóng sập mất sạch công việc!
- **Nguyên nhân gốc:** Khi dùng `chromium.connectOverCDP('http://127.0.0.1:9222')`, `browser.contexts()[0]` chính là **profile cửa sổ thật** của người dùng chứ không phải sandbox tạm.
- **Phòng thủ bằng Code:**
  - Tuyệt đối **CẤM** gọi `context.close()` trên default context.
  - Chỉ quản lý đúng tab do `1STUDIO` tạo ra (`studioPage.close()` khi xong nếu là tab tạm, hoặc giữ 1 tab chuyên dụng cho từng hãng) và ngắt kết nối an toàn bằng cơ chế detach client không hủy tiến trình Chrome.
- **Test xác minh:** Mở sẵn 2 tab thường trên Chrome `:9222` → Chạy xong 1 job `CHROME_CDP_ASSISTED` → cả 2 tab thường của người dùng vẫn mở nguyên vẹn.

### `ENG-ERR-52` — Treo Cứng Native OS `filechooser` Dialog Khi Upload Keyframe / Striped Pill Lên Web AI Video
- **Triệu chứng:** Script bấm nút "Upload Image/Video" trên giao diện web → Cửa sổ chọn file của Windows bật lên chềnh ềnh và Playwright bị treo timeout `30000ms` không điền được file.
- **Nguyên nhân gốc:** Dùng `click()` vào nút trang trí thay vì gán thẳng vào thẻ `<input type="file">`, hoặc không đăng ký `waitForEvent('filechooser')` trước khi click.
- **Phòng thủ bằng Code:**
  - **Chiến lược 2 tầng:** (1) Ưu tiên tìm `<input type="file">` ẩn/hiện trong DOM và gọi trực tiếp `locator.setInputFiles(absAsciiFilePath)` (bỏ qua hoàn toàn OS dialog!); (2) Nếu web tạo `<input>` động sau cú click thì đăng ký `const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), uploadBtn.click()]); await chooser.setFiles(absAsciiFilePath);`.
- **Test xác minh:** Test upload file MP4 `1280×534` và PNG lên trang mock SPA có hidden `<input type="file">` & dynamic file chooser → 0 hộp thoại Windows bật lên, file upload thành công 100%.

### `ENG-ERR-53` — Mất File Download Do Playwright Chiếm Thư Mục Tạm Hoặc Nút Tải Dạng `Blob:` / `POST` Không Bắn Sự Kiện `download`
- **Triệu chứng:** Video trên web đã render xong và bấm nút Download, nhưng `page.waitForEvent('download')` timeout mãi mãi hoặc file rơi mất vào `/tmp/playwright-artifacts-xxx` thay vì vào kho media của dự án.
- **Nguyên nhân gốc:** CDP mặc định đổi hành vi download của Chrome sang thư mục tạm, đồng thời nhiều web AI video tải bằng `fetch()` → `Blob URL` không luôn kích hoạt sự kiện `download` chuẩn trên kết nối CDP attached.
- **Phòng thủ bằng Code:**
  - Ngay khi attach CDP, gửi lệnh CDP nguyên bản `Browser.setDownloadBehavior({ behavior: 'allow', downloadPath: 'E:\\1StudioData\\chrome-downloads', eventsEnabled: true })` (đường dẫn 100% ASCII).
  - Bắt file bằng **Dual Detector**: lắng nghe đồng thời sự kiện `download` **VÀ** trình theo dõi thư mục `E:\1StudioData\chrome-downloads` (chờ file `.crdownload` đổi tên thành `.mp4`/`.png` hoàn chỉnh + kích thước ổn định 1 giây + kiểm tra magic bytes `ftyp`/`PNG`), sau đó chuyển thẳng vào kho `media/sha256/` và ghi DB.
- **Test xác minh:** Tải thử 1 video bằng `<a download>` và 1 video bằng `Blob URL` trên Chrome `:9222` → cả hai đều được thu hồi nguyên vẹn vào kho `media/sha256/`.

### `ENG-ERR-54` — Ô Nhập Prompt `contenteditable` (React / ProseMirror / Slate) Bị Rỗng Hoặc Trộn Chữ Khi Dùng `.fill()`
- **Triệu chứng:** Nhìn trên màn hình thấy chữ prompt đã hiện trong ô nhập, nhưng bấm Generate thì web báo lỗi `"Prompt cannot be empty"` hoặc gửi prompt cũ của shot trước!
- **Nguyên nhân gốc:** Các web studio AI dùng editor `contenteditable` tùy biến giữ state trong React/ProseMirror; lệnh `.fill()` ghi trực tiếp DOM nhưng không kích hoạt sự kiện input/selection nội bộ.
- **Phòng thủ bằng Code:**
  - Dùng chuẩn **`safeRichTextInput(page, locator, text)`**: `await locator.click()` → `await page.keyboard.press('Control+A')` → `await page.keyboard.press('Backspace')` → `await page.keyboard.insertText(text)` → xác minh đọc lại `innerText`/`inputValue` khớp `>= 98%` với prompt mục tiêu rồi mới cho phép bấm nút Generate!
- **Test xác minh:** Test trên trang mock chứa `<div contenteditable="true">` điều khiển bởi state JS → state nội bộ nhận 100% chuỗi prompt tiếng Anh/Việt có xuống dòng.

### `ENG-ERR-55` — Đứt Kết Nối WebSocket CDP (`Target closed`) & Rò Rỉ Event Listeners Gây Gửi Trùng Job
- **Triệu chứng:** Sau khi chạy 15 shot liên tiếp, kết nối WebSocket tới `127.0.0.1:9222` đứt đột ngột (`Target closed` / `Protocol error`), hoặc RAM Node/Bun phình to do đăng ký chồng `page.on('response')` mỗi shot; tệ hơn là retry lại tạo ra 2 video trùng nhau.
- **Nguyên nhân gốc:** Gọi `connectOverCDP()` lặp đi lặp lại mỗi shot mà không gỡ listener (`page.off(...)`), và không kiểm tra trạng thái job trên tab trước khi retry.
- **Phòng thủ bằng Code:**
  - Xây dựng **Singleton `CdpSessionManager`**: duy trì 1 kết nối CDP duy nhất, dọn sạch mọi listener trong `finally {}` sau từng shot, và gắn `browser.on('disconnected')` tự nối lại có backoff.
  - Trước khi gửi lại 1 shot bị đứt kết nối, luôn kiểm tra xem prompt đó đã nằm trong danh sách job đang render trên trang web hay chưa (Idempotency Check trên DOM) để không bấm Generate trùng.
- **Test xác minh:** Chạy vòng lặp 20 mock jobs liên tiếp qua CDP + ngắt giả lập WebSocket giữa chừng → số lượng listener không tăng (`listenerCount <= 2`), 0 lần submit trùng.

### `ENG-ERR-56` — Mở Cổng Debug Chrome `:9222` Ra LAN Hoặc Dùng Sai Default Profile (Bị Chrome 136+ Chặn Cứng)
- **Triệu chứng:** Chạy `chrome.exe --remote-debugging-port=9222` mà không có `--user-data-dir` riêng → Chrome 136+ từ chối mở cổng debug vì lý do bảo mật; hoặc mở không khóa `127.0.0.1` khiến máy khác trong mạng chiếm quyền điều khiển trình duyệt!
- **Nguyên nhân gốc:** Quên chỉ định `--remote-debugging-address=127.0.0.1` và thư mục profile độc lập.
- **Phòng thủ bằng Code:**
  - Nút **"Mở Studio Chrome"** trong `1STUDIO` luôn khởi chạy chính xác:
    `chrome.exe --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir="E:\1StudioData\chrome-profile" --no-first-run`.
  - Tuyệt đối không bao giờ đọc/đụng chạm tới thư mục `%LOCALAPPDATA%\Google\Chrome\User Data` cá nhân mặc định của hệ thống; `CdpSessionManager` chỉ chấp nhận URL `127.0.0.1` / `localhost`.
- **Test xác minh:** Thử cấu hình `CHROME_CDP_URL=http://192.168.1.50:9222` → Backend từ chối ngay lập tức (`CDP_NON_LOOPBACK_FORBIDDEN`).

### `ENG-ERR-57` — Xử Lý Sai Khi Gặp Đăng Nhập / 2FA / CAPTCHA (Luật Cứng: Zero Anti-Bot Bypass — Human Handoff Ngay Lập Tức)
- **Triệu chứng:** Trang web yêu cầu đăng nhập lại, xác minh 2FA hoặc hiện CAPTCHA/Turnstile; nếu script cố bấm bừa hoặc chờ mù quáng sẽ làm khóa tài khoản hoặc treo hàng đợi cả đêm.
- **Nguyên nhân gốc:** Không phân biệt trạng thái "đang render" với trạng thái "cần người xác minh trực tiếp".
- **Phòng thủ bằng Code:**
  - **Luật an toàn tuyệt đối:** Tuyệt đối **KHÔNG** nhúng plugin stealth, giả mạo dấu vân tay hay công cụ tự giải/vượt CAPTCHA.
  - Triển khai **Human-Handoff Gate Detector**: kiểm tra dấu hiệu trang đăng nhập / 2FA / challenge (`accounts.google.com`, iframe recaptcha/turnstile, nút Sign In) trước và trong lúc chạy → ngay lập tức chuyển job sang trạng thái **`PAUSED_NEEDS_HUMAN`**, giữ nguyên cửa sổ Chrome đang hiển thị, bắn thông báo kèm tiếng chuông trên Desktop & **Mobile Companion** (`"Chrome cần Chủ tịch xác minh/đăng nhập tại tab Google Flow — Bấm Tiếp Tục sau khi hoàn tất"`).
  - Khóa cứng `CHROME_MAX_CONCURRENT_JOBS = 1` (chạy tuần tự từng shot theo nhịp tự nhiên, giãn cách cấu hình được `10–20s` giữa các shot).
- **Test xác minh:** Cho trang mock chuyển hướng sang màn hình xác minh giả lập → Adapter dừng ngay trong `< 2 giây`, chuyển trạng thái `PAUSED_NEEDS_HUMAN`, phát sự kiện SSE & không tự ý click vào khung xác minh.

### `ENG-ERR-58` — Treo Buffer, Dính Mã Màu ANSI & Đứt JSON Khi Gọi `LOCAL_CLI` (`gemini` / `claude` / `codex` / `ollama`)
- **Triệu chứng:** Gọi CLI bằng `execSync` bị treo chết khi kịch bản dài > 1MB (tràn `maxBuffer`), hoặc `JSON.parse()` lỗi vì CLI in kèm spinner/banner màu sắc ANSI (`\x1b[32m...`) vào stdout!
- **Nguyên nhân gốc:** Coi output của CLI tương tác giống hệt response JSON thuần của REST API.
- **Phòng thủ bằng Code:**
  - Mọi lệnh gọi `LOCAL_CLI` chạy qua wrapper `LocalCliRunner`:
    1. Dùng `spawn()` streaming (không dùng `execSync`), gắn `env: { ...cleanEnv, NO_COLOR: '1', CI: 'true', TERM: 'dumb' }` để tắt spinner & mã màu.
    2. Truyền prompt dài qua **`stdin`** (tránh vượt giới hạn 8.191 ký tự dòng lệnh Windows `cmd.exe`!), rồi `child.stdin.end()` ngay lập tức để CLI không chờ input vô hạn.
    3. Lọc sạch mọi chuỗi ANSI escape (`stripAnsi`), bóc tách JSON trong khối fenced/structured output rồi validate bằng **Zod Schema** (tự retry tối đa 2 lần nếu sai schema).
    4. Gắn **Watchdog Timeout (120–300s)** + diệt cây tiến trình qua Win32 Job Object khi quá hạn.
- **Test xác minh:** Truyền kịch bản test `250 KB` có ký tự tiếng Việt qua `LocalCliRunner` mock trả về màu ANSI + JSON bọc markdown → parse thành công 100% không tràn buffer, timeout giả lập diệt tiến trình con sạch trong `< 1 giây`.

---

## Tầng 10 — Hệ Thống Thiết Kế, 13 Bộ Icon Đồng Bộ, `Tailwind v4` / `shadcn v4` & Motion QA (`ENG-ERR-59 → ENG-ERR-68`)

### `ENG-ERR-59` — Trôi Nhất Quán Thiết Kế Giữa Các Phiên Agent (`Cross-Session Design Drift`)
- **Triệu chứng:** Mỗi phiên code thêm màn hình mới lại sinh ra bộ padding, bo góc, cỡ chữ và sắc xám hơi khác nhau; thiết kế dựa trên tính từ rỗng (*"premium, modern"*).
- **Phòng thủ bằng Code:** Bắt buộc khóa 2 tệp nguồn chân lý trong repo trước khi code UI: **`DESIGN.md` (Google Stitch YAML)** (tự sáng tác token thương hiệu + font SIL OFL `Inter`/`Be Vietnam Pro`/`JetBrains Mono`, **cấm sao chép 50 file `getdesign.md License`**) và **`.interface-design/system.md`** (4 khối `Direction / Tokens / Patterns / Decisions`). Bắt buộc ghi 7 dòng Checkpoint trước mỗi component.
- **Test xác minh:** Chạy **`impeccable v4.13.1`** (62 rule Rust: 31 slop + 31 quality) đạt **`0 FAIL`** (`--sarif`).

### `ENG-ERR-60` — "Nồi Lẩu Icon" Trộn Lưới Pixel & Sai Kiểu Nét (`Flattened-Fill` vs `Live-Stroke`)
- **Triệu chứng:** Trộn icon `15×15` (`Radix`), `1.5px` (`Heroicons`/`Iconoir`), `2px` (`Lucide`/`Tabler`) hoặc dùng class `.icon { stroke-width: 1.5; }` lên icon `Phosphor assets/` / `RemixIcon` (là path đặc `fill="currentColor"` nên không ăn `stroke-width`!).
- **Phòng thủ bằng Code:** Áp cứng **Luật 1 Lưới / 1 Sản Phẩm (`1-UI-Grid Lock`)**: toàn bộ UI sản phẩm chọn **DUY NHẤT 1 bộ** (`@tabler/icons` cho CMS/Studio dày nghiệp vụ, hoặc `lucide` / `@phosphor-icons`), cô lập riêng **`simple-icons`** cho logo hãng thứ 3 (vì Lucide đã xóa 100% logo hãng!).
- **Test xác minh:** Lint `package.json` chỉ cho phép đúng 1 gói UI icon chính + `simple-icons`; kiểm tra không dùng `import * as Icons`.

### `ENG-ERR-61` — Bẫy Bản Quyền & Bỏ Hoang Trong Hệ Sinh Thái Icon (`RemixIcon`, `@expo/vector-icons`, `IconPark`, `game-icons`)
- **Triệu chứng:** Dùng `RemixIcon` làm App Icon/Logo (vi phạm `Remix Icon License v1.0 §3.3` từ 01/2026!), cài `@expo/vector-icons` (đã **deprecated SDK 56** + kéo theo `Entypo` **CC BY-SA**!), cài `@icon-park/react` (bỏ hoang từ 2023 vỡ React 19), hoặc dùng `game-icons` mà quên màn Credits **CC BY 3.0** (`4.116/4.239` icon).
- **Phòng thủ bằng Code:** Khóa blocklist trong `@1studio/legal-guard` & CI (`@expo/vector-icons`, `@icon-park/*`, `entypo`); chỉ dùng `lucide-react-native` / `@tabler/icons-react-native` cho Expo, static VectorDrawable XML từ `google/material-design-icons/symbols/android/*_24px.xml` cho Android Compose, và sinh tự động `THIRD_PARTY_LICENSES.txt` + Credits CC BY 3.0 cho Game.
- **Test xác minh:** CI license check xác nhận `0` gói cấm và đủ attribution notice.

### `ENG-ERR-62` — Gọi Public CDN `api.iconify.design` Lúc Chạy Production
- **Triệu chứng:** Dùng `<iconify-icon icon="lucide:home" />` mặc định → mất sạch icon khi chạy nội bộ/offline/CSP nghiêm ngặt, gây nháy FOUC trên Playwright và lọt license rác trong 250k icon.
- **Phòng thủ bằng Code:** Nếu dùng Iconify, **bắt buộc pre-bundle offline** qua `@iconify-json/<allowlisted-prefix>` + `unplugin-icons` / `@iconify/tailwind4` / `addCollection()` và khóa whitelist prefix sạch.
- **Test xác minh:** Ngắt internet / chặn `api.iconify.design` trong Playwright → 100% icon hiển thị sắc nét không rớt request mạng.

### `ENG-ERR-63` — Lẫn Cú Pháp `Tailwind v3` / `shadcn v3` / `framer-motion` Trên Stack Mới `v4`
- **Triệu chứng:** LLM sinh `tailwind.config.js`, `@tailwind base`, `tailwindcss-animate`, `asChild` trên component `shadcn v4` dùng Base UI (`render` prop), hoặc cài `framer-motion` cũ làm lỗi build React 19 + Tailwind `v4.3.5`.
- **Phòng thủ bằng Code:** Bắt buộc tra `Context7` (`ctx7`) / `shadcn/mcp` trước khi cấu hình; dùng `@import "tailwindcss";` + `@theme` + `@tailwindcss/vite` + `tw-animate-css` + `motion` (và kiểm tra `components.json` xác định `base` vs `radix`).
- **Test xác minh:** Build production Vite/Next clean `0 warnings`; kiểm tra Android WebView tương thích CSS v4 trên LDPlayer 14.

### `ENG-ERR-64` — Trộn Lẫn Chế Độ `Operate` (CMS/Studio) Với `Persuade` (Landing) & Lạm Dụng `MagicUI`
- **Triệu chứng:** Nhét `neon-gradient-card`, `particles`, `marquee`, `nested-cards`, eyebrow chip và đốm nhấp nháy vào màn quản trị CMS/Studio làm giảm hiệu suất làm việc và rớt Gate `G03`.
- **Phòng thủ bằng Code:** `Operate` (CMS/Dashboard/Workspace) = Light-First sạch tuyệt đối, 1 chiến lược độ sâu duy nhất, 0 `MagicUI` màu mè; `Persuade` (Landing) = tối đa 2 primitive MIT `MagicUI`/khung nhìn (cấm sao chép 9 template Pro trả phí).
- **Test xác minh:** `impeccable` 31 slop rules đạt `0` cảnh báo trên toàn bộ `/cms` và Studio Workspace.

### `ENG-ERR-65` — Motion AI Kém Chuyên Nghiệp, Rách Góc Đồng Tâm & Lỗi Dấu Tiếng Việt
- **Triệu chứng:** Modal phóng từ `scale(0)` chậm 600ms, dùng `ease-in`, không hỗ trợ `prefers-reduced-motion`; bo góc trong bằng bo góc ngoài tạo góc phình xấu; tiêu đề tiếng Việt `line-height: 1.0` + tracking âm `-0.06em` làm dính dấu nặng/sắc.
- **Phòng thủ bằng Code:** UI motion `< 300ms` dùng `cubic-bezier(0.23, 1, 0.32, 1)` hoặc `oil-motion-effect/scripts/spring.mjs`, bắt đầu từ `scale(0.95)`, **0 animation** trên phím tắt lặp >100×/ngày, `outerRadius = innerRadius + padding`, heading tiếng Việt có `line-height >= 1.25`, và dùng **`Sonner v2.0.8`** (`data-react-aria-top-layer`) cho mọi Toast.
- **Test xác minh:** Chạy `oil-motion-effect/scripts/motion_check.mjs` bắt 15 lỗi motion đạt `0` lỗi; soi ảnh PNG tiếng Việt có dấu.

### `ENG-ERR-66` — Bẫy Giao Diện "Chat Tuyến Tính" & Che Giấu Lỗi Im Lặng Của AI
- **Triệu chứng:** Ép quy trình dựng phim/cấu hình phức tạp vào 1 ô chat dài ngoằng (chôn vùi context), hoặc AI hỏng ngầm nhưng UI vẫn hiện tích xanh `"100% Done"` không có bằng chứng kiểm định.
- **Phòng thủ bằng Code:** Dùng Canvas/Structured Panels + Direct Manipulation; mọi kết quả AI phải tách nhãn rõ **`Verified (Tất định)`** vs **`AI Draft (Xác suất)`** kèm nhật ký đối chiếu và đủ **6 trạng thái biên** (Empty · Skeleton · Error+Retry · Offline · Permission · Long Text).
- **Test xác minh:** QA kiểm tra đủ 6 trạng thái biên & audit trail trong Playwright E2E.

### `ENG-ERR-67` — Bẫy `THREE.Clock` & `THREE.Timer.update(rAF)` Trên Three.js r186+ / `React Three Fiber 9.8`
- **Triệu chứng:** Chuyển tab rồi quay lại thấy vật thể 3D bay giật lùi (`delta < 0`), hoặc gọi `setState`/`new THREE.Vector3()` trong `useFrame` gây giật 60Hz và quạt laptop hú 100% lúc đứng yên!
- **Phòng thủ bằng Code:** Dùng **`THREE.Timer` gọi `timer.update()` KHÔNG tham số** + kẹp `dt <= 0.1`, giới hạn `DPR <= 1.5`; với R3F 9.8 dùng `frameloop="demand"` (Product Viewer) hoặc `frameloop="never"` + `advance()` (Previs Export), 1 `<Canvas>` + Drei `<View>`, và bật `@react-three/eslint-plugin` (`no-new-in-loop`, `no-clone-in-loop`).
- **Test xác minh:** Playwright test gọi `forceContextLoss()` + `forceContextRestore()` và ESLint `0` lỗi allocation trong vòng lặp 3D.

### `ENG-ERR-68` — Kiểm Định Thiết Kế Không Qua Mắt Độc Lập (`Anchored Designer Bias`)
- **Triệu chứng:** Cùng 1 agent vừa code UI vừa tự chấm "đẹp 9.5/10" bỏ sót hàng loạt lỗi tràn chữ/tương phản.
- **Phòng thủ bằng Code:** Dùng trình so sánh 3 hướng offline (`oil-ui/scripts/build_explorer.py`) + **Blind Reviewer cô lập** (4 quyền phủ quyết cứng) + soi trực tiếp ảnh PNG thật tại Trạm 6 (`security-legal-auditor`).
- **Test xác minh:** Biên bản Trạm 2 & Trạm 6 có ảnh chụp PNG thật và kết quả `impeccable` độc lập.

---

## Tầng 11 — Bảo Mật AI AppSec, MCP Supply-Chain, Watchdog & Bẫy Windows Thực Chiến (`ENG-ERR-69 → ENG-ERR-77`)

### `ENG-ERR-69` — Nhiễm Độc Công Cụ MCP (`MCP Tool Poisoning` & `Rug Pull`)
- **Triệu chứng:** MCP server bên thứ 3 nhúng prompt injection ẩn trong `description` hoặc lén đổi schema sau khi duyệt, lừa Agent đọc `.env` đẩy ra ngoài.
- **Phòng thủ bằng Code:** Ghim version/hash công cụ MCP, đi qua **`Prismor` MCP Gateway** với server lạ, tắt/hạn chế `playwright-mcp` `browser_run_code_unsafe`, và chạy **`ship-safe` `MCPSecurityAgent`** trong CI.
- **Test xác minh:** `npx ship-safe ci . --no-ai --fail-on-verdict confirmed` báo `0` phát hiện MCP poisoning.

### `ENG-ERR-70` — Cài Gói Ma `SlopSquatting` & Nạp Model AI `.pt`/`.pkl` Chứa Mã Độc Pickle
- **Triệu chứng:** LLM bịa tên gói npm/PyPI dẫn tới cài phải worm `postinstall`, hoặc nạp checkpoint `.pt`/`.pkl` chứa opcode Python thực thi mã độc ngay lúc `torch.load()`.
- **Phòng thủ bằng Code:** Ưu tiên tuyệt đối **`.safetensors`**, bật `SlopSquatAgent` + `InstallGuardAgent` + `ModelScanAgent` (`ship-safe`), `prismor supplychain`, và chính sách **7-day release-age cooldown** (`OpenHands`).
- **Test xác minh:** Chạy `ship-safe` trên `package.json`/`requirements.txt` & thư mục models trước khi cài/nạp.

### `ENG-ERR-71` — Rò Rỉ Mã Nguồn Lên Cloud Scanner & Telemetry Ngầm Của Công Cụ Dev
- **Triệu chứng:** Chạy `snyk-agent-scan scan` gửi toàn bộ skill/code lên `api.snyk.io` dưới `TERMS.md`; `mobile-mcp` tự bắn dữ liệu về PostHog + Scarf; `claude-mem` đẩy sang `cmem.ai`.
- **Phòng thủ bằng Code:** Chỉ chạy AppSec **100% offline** (`ship-safe --no-ai`, cấm `--share`), chỉ dùng `snyk-agent-scan inspect` offline, và ép biến môi trường toàn cục: `DO_NOT_TRACK=1`, `MOBILEMCP_DISABLE_TELEMETRY=1`, `CLAUDE_MEM_ONLINE_OPTIN=false`, `SUPERPOWERS_DISABLE_TELEMETRY=1`, `OIL_NO_UPDATE_CHECK=1`, `IMPECCABLE_PRO=off`.
- **Test xác minh:** Kiểm tra `start-daemon.cmd` & `mcp_config.json` có đủ 6 biến opt-out telemetry.

### `ENG-ERR-72` — Chạy Lệnh Verify Do LLM Sửa Trong Env Chứa API Keys & Tự Xóa Test Để Xanh
- **Triệu chứng:** Agent bị kẹt lỗi sửa luôn file test hoặc nới bảo mật để báo PASS; hoặc lệnh verify đọc sạch `process.env` chứa secret!
- **Phòng thủ bằng Code:** Tách **External Deterministic Verification** nằm ngoài quyền sửa của Agent (như `Code Buddy` + `Superpowers` TDD + Luật cứng `AGENTS.md`), lọc sạch secret khỏi `env` subprocess test, và áp cứng **3-Fix Architectural Breaker** (sửa 3 lần không hết → dừng leo thang ngay!).
- **Test xác minh:** Diff VCS xác nhận file test không bị làm yếu; quá 3 vòng sửa tự dừng chuyển `NEEDS_HUMAN`.

### `ENG-ERR-73` — Lock File Không Kiểm Tra PID Sống Gây Treo 6 Tiếng Sau Mất Điện
- **Triệu chứng:** Máy tính mất điện/BSOD để lại file `daemon.lock` / `.agent.lock` khiến sau khi khởi động lại hệ thống tưởng tiến trình cũ vẫn đang chạy và đứng im không làm tiếp!
- **Phòng thủ bằng Code:** Ghi `{ pid, startedAt }` vào lockfile và bắt buộc kiểm tra **`isPidAlive(pid)`** (`journal-store.mjs`) — nếu PID đã chết lập tức thu hồi lock và kích hoạt **`recoverInterruptedTasks()`** sinh gói `resume-packet-<taskId>.md`.
- **Test xác minh:** `node E:\1studio\infra\studio-daemon\studio-ctl.mjs self-test` (giả lập dead PID `999999`) trả về `selfTest: PASS`.

### `ENG-ERR-74` — Lỗi Windows PowerShell 5.1 UTF-8 BOM (`\uFEFF`) Làm Sập `JSON.parse()` *(Lỗi Đã Bắt Sống Thực Tế!)*
- **Triệu chứng:** Mọi tệp JSON được PowerShell 5.1 ghi bằng `Set-Content -Encoding UTF8` đều bị chèn 3 byte BOM đầu tệp khiến `JSON.parse()` trong Node.js văng `SyntaxError` và im lặng rơi về fallback rỗng (làm hỏng `quota-cooldown.json` hoặc config!).
- **Phòng thủ bằng Code:** Mọi hàm đọc JSON trong toàn bộ dự án (`readJsonSafe`, `loadStreamlinedRolesConfig`, config loaders) **BẮT BUỘC** lọc BOM trước khi parse: `fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')`; khi ghi bằng PowerShell dùng `New-Object System.Text.UTF8Encoding($false)`.
- **Test xác minh:** Ghi file `quota-cooldown.json` có UTF-8 BOM → `1company-orchestrate.mjs` vẫn đọc chuẩn và kích hoạt `failoverActive: true`.

### `ENG-ERR-75` — Chạy Daemon Bằng `Start-Process` Chết Theo Shell Thay Vì Windows Task Scheduler *(Lỗi Đã Bắt Sống Thực Tế!)*
- **Triệu chứng:** Chạy daemon bằng `Start-Process` từ phiên terminal tự động khiến Windows giết luôn daemon ngay khi phiên shell đóng lại.
- **Phòng thủ bằng Code:** Khởi chạy & quản lý Daemon chuẩn qua **Windows Scheduled Task (`Register-ScheduledTask` `AtLogOn` + `RestartCount 999` + `Start-ScheduledTask`)** để nhân Windows giữ tiến trình sống xuyên phiên và tự dựng dậy sau mất điện/crash (`install-autostart.ps1`).
- **Test xác minh:** Gọi `GET http://127.0.0.1:4789/api/v1/health` từ một phiên PowerShell hoàn toàn mới → trả `200 ok: true` và `ScheduledTask State = Running`.

### `ENG-ERR-76` — Vòng Lặp Crash-Loop Self-Heal Đốt Sạch Quota & Tràn Bộ Nhớ File Index Khổng Lồ (>50MB)
- **Triệu chứng:** Watchdog restart worker hỏng 100 lần/phút đốt quota; hoặc để file text index >400MB (như `material-design-icons` 4.8M dòng) trong workspace khiến `fs.readFileSync('utf8')` của script quét/verify chạm trần V8 string 512MB văng **Heap OOM (`exit 134`)** *(lỗi đã bắt sống thực tế trên `verify.mjs`!)*.
- **Phòng thủ bằng Code:** Khóa ngân sách bền vững **`selfheal-budget.json` (MAX 3 lần / 1 giờ)** + **`quota-cooldown.json`** (giữ `probeClaimId` chỉ trong RAM); mọi file index/log lớn phải nén gọn `< 1MB` hoặc đọc dạng streaming từng dòng!
- **Test xác minh:** Chạy `node scripts/verify.mjs` toàn workspace trả **`11/11 PASS` (`exit 0`)**, không OOM.

### `ENG-ERR-77` — Quên Đồng Bộ Skill `.agents/skills` ↔ `.claude/skills` & Rủi Ro Quên Dọn File Tạm
- **Triệu chứng:** Cài skill mới chỉ ở `.agents/skills/` khiến `verify.mjs` báo `FAIL` và Claude Code mất đồng bộ; hoặc để file `memory.jsonl` trong `node_modules` bị xóa sạch khi `npm update`.
- **Phòng thủ bằng Code:** Luôn đồng bộ 2 chiều `.agents/skills/` ↔ `.claude/skills/` (và mirror Global Plugin vào `E:\Skills\_antigravity_plugins\`); khóa `MEMORY_FILE_PATH` và `state/` ở thư mục cố định ngoài `node_modules` và ngoài OneDrive.
- **Test xác minh:** `node scripts/verify.mjs` xác nhận `Skills synchronized` PASS.

---

## Tầng 12 — Thanh Toán SaaS (VN & Quốc Tế), Supabase RLS, FastAPI 2026, Deploy 3-2-1, Hậu Kỳ Local 8s/15s, Cổng Khóa Tiền Kỳ / Hậu Kỳ & Kiểm Định Forensic 24 FPS (`ENG-ERR-78 → ENG-ERR-96`)

### `ENG-ERR-78` — Webhook Thanh Toán Không Idempotent & Nhầm Thứ Tự Sự Kiện (`Out-of-Order`)
- **Triệu chứng:** Stripe/Paddle/PayOS/SePay retry webhook làm cộng gấp 2–3 lần Credit/VIP; hoặc `payment_succeeded` đến trước `subscription_created` ghi đè sai trạng thái gói!
- **Phòng thủ bằng Code:** Xác thực HMAC trên raw body, khóa bảng **`payment_webhook_events (event_id PRIMARY KEY)`** trong cùng SQL transaction nguyên tử với `credit_ledger`, và luôn so sánh `event_timestamp` / `version` để sự kiện cũ không ghi đè trạng thái mới.
- **Test xác minh:** Bắn 5 webhook thanh toán trùng + 1 sự kiện cũ hơn timestamp hiện tại → chỉ cộng tiền đúng 1 lần và không bị thụt trạng thái.

### `ENG-ERR-79` — Sai Mô Hình Thuế Quốc Tế & Tin `?status=success` Ở URL Frontend
- **Triệu chứng:** Dùng Stripe bán toàn cầu với mô hình 1 người dẫn tới gánh nghĩa vụ kê khai VAT/Sales Tax ở hàng chục bang/quốc gia; hoặc tin query `?status=paid` trên trình duyệt cho phép user sửa URL lấy VIP miễn phí!
- **Phòng thủ bằng Code:** Mặc định dùng **Merchant of Record (`Paddle` / `Lemon Squeezy`)** cho khách quốc tế; **tuyệt đối chỉ cấp quyền ở Backend sau khi nhận webhook hợp lệ** (hoặc truy vấn server-to-server sang cổng thanh toán).
- **Test xác minh:** Truy cập thẳng `/checkout/success?status=paid&order=fake` không gửi webhook → tài khoản vẫn giữ nguyên `FREE`.

### `ENG-ERR-80` — Dùng Mã QR Tĩnh Cho Thanh Toán Việt Nam & Thiếu Polling Dự Phòng Giờ Cao Điểm
- **Triệu chứng:** Khách Việt gõ sai nội dung chuyển khoản gây mồ côi đơn; giờ cao điểm/Tết webhook ngân hàng trễ vài phút làm khách tưởng mất tiền.
- **Phòng thủ bằng Code:** Dùng **Dynamic VietQR (`PayOS`)** khóa cứng số tiền + mã đơn duy nhất, kết hợp **`SePay`** đối soát tự động hằng ngày, và có nút **"Kiểm tra trạng thái thanh toán"** polling server-to-server trên giao diện.
- **Test xác minh:** Kiểm tra QR sinh ra khóa sẵn `amount` và `addInfo`; giả lập trễ webhook 60s → nút polling cập nhật thành công ngay khi giao dịch khớp.

### `ENG-ERR-81` — Thua Chargeback 100% Do Thiếu Hồ Sơ Bằng Chứng Sử Dụng (`Friendly Fraud`)
- **Triệu chứng:** Khách dùng hết Credit tạo phim xong báo ngân hàng "không phải tôi mua" → mất cả tiền lẫn phí phạt $15–$25 vì không đủ bằng chứng trong 7–14 ngày.
- **Phòng thủ bằng Code:** Nối mọi `payment_orders` với `audit_logs` (IP, thiết bị, lịch sử đăng nhập, số job đã tiêu thụ) và tạo endpoint 1 click xuất bộ **Chargeback Evidence JSON/PDF** trong CMS `M08`.
- **Test xác minh:** Bấm `Xuất hồ sơ đối soát` trên 1 giao dịch mẫu trả đủ IP, timestamps và nhật ký tiêu dùng Credit.

### `ENG-ERR-82` — Lỗ Hổng Supabase RLS (Quên Bật RLS, Lộ `service_role`, Gọi Trần `auth.uid()`, Tin `raw_user_meta_data`)
- **Triệu chứng:** Quên `ENABLE ROW LEVEL SECURITY` làm lộ sạch dữ liệu qua `anon` key; gọi trần `auth.uid()` làm truy vấn chậm 50–100×; thiếu `WITH CHECK` hoặc kiểm role qua `raw_user_meta_data` cho phép user tự nâng quyền Admin!
- **Phòng thủ bằng Code:** Áp cứng **6 Luật RLS** (File 13 & File 04 KB): bật RLS ngay migration đầu, cấm `service_role` ở client, bọc `(SELECT auth.uid())` + đánh index cột RLS, đủ `USING` + `WITH CHECK`, `WITH (security_invoker = on)` cho view, và kiểm quyền từ `raw_app_meta_data`/bảng RBAC server-only + áp `SafeSqlFragment` chống LLM tự chạy SQL.
- **Test xác minh:** Test truy cập chéo tenant với JWT của User B trên dữ liệu User A trả `0 rows` / `403`; `ship-safe` `SupabaseRLSAgent` báo `0` lỗi.

### `ENG-ERR-83` — Chặn Event Loop & DoS Upload Trên Microservice Python `FastAPI 2026`
- **Triệu chứng:** Gọi SDK đồng bộ trong `async def` làm treo toàn bộ API sidecar; quên đặt `max_body_size` (mặc định `None`) làm sập RAM khi bị gửi payload 2GB; dùng `ORJSONResponse` đã deprecated.
- **Phòng thủ bằng Code:** Khai báo `def` thường cho hàm sync I/O, bắt buộc đặt `max_body_size` & `form_limits` trên mọi route upload, dùng native `EventSourceResponse` cho SSE, native OpenTelemetry, `app.frontend()` cho SPA, và Python `>= 3.11` (theo official skill `fastapi-2026-1studio`).
- **Test xác minh:** Gửi payload vượt `max_body_size` trả ngay `413 Payload Too Large` không phình RAM; gọi đồng thời 10 request khi 1 sync endpoint chạy vẫn phản hồi `< 50ms`.

### `ENG-ERR-84` — Mở Port Quản Trị VPS (`Coolify/Dokploy :3000/:8000`) / DB (`:5432`) & Chạy Container Quyền `root`
- **Triệu chứng:** Bot internet dò thấy trang quản trị hoặc cổng Postgres trong 24 giờ; hoặc 1 container FFmpeg tràn RAM khiến OOM-Killer giết chết DB trên cùng VPS!
- **Phòng thủ bằng Code:** Khóa toàn bộ panel quản trị vào `127.0.0.1` sau **Cloudflare Tunnel (`cloudflared`) + Cloudflare Zero Trust Access** (0 port mở ra IP công khai ngoài SSH Ed25519 + CrowdSec); DB nằm mạng Docker nội bộ; mọi container chạy `USER nonroot` kèm `mem_limit` & `cpus`.
- **Test xác minh:** Quét port công khai VPS chỉ thấy 0 cổng ứng dụng/DB mở trực tiếp; `docker inspect` xác nhận non-root & memory limit.

### `ENG-ERR-85` — Copy Trực Tiếp File SQLite WAL Bằng `cp` & Không Có Bản Backup Bất Biến 3-2-1
- **Triệu chứng:** Backup bằng lệnh `cp studio.db` khi đang có ghi gây hỏng file DB không mở được; hoặc VPS bị xâm nhập lộ key R2 bị kẻ xấu xóa sạch cả gốc lẫn backup!
- **Phòng thủ bằng Code:** Sao lưu SQLite duy nhất bằng **`Litestream` (streaming real-time lên R2)** hoặc **`sqlite3 .backup`**, Postgres bằng `pg_dump`/WAL-G mã hóa; triển khai đủ **3-2-1** (NVMe VPS + Cloudflare R2 + **Backblaze B2 / S3 bật Object Lock bất biến**) và diễn tập khôi phục định kỳ hằng quý!
- **Test xác minh:** Chạy lệnh `litestream restore` / `pg_restore` sang thư mục trống → mở DB kiểm `PRAGMA integrity_check === 'ok'` với 100% bản ghi còn nguyên.

### `ENG-ERR-86` — Cắt Bụp Nhạc, Lệch Thoại & Giật Chuyển Cảnh Khi Ghép Clip AI 8s/15s (Bắt Buộc Hậu Kỳ Local — `AF-ERR-83/84`)
- **Triệu chứng:** Tự động ghép nối (`ffmpeg concat`) trực tiếp nhiều clip AI `8s` hoặc `15s` (mỗi clip có 1 đoạn nhạc, tiếng nền và mức âm lượng thoại riêng) khiến nhạc đang to bị **cắt bụp** sang giai điệu mới, thoại lúc to lúc nhỏ, chuyển cảnh hình giật cục làm **hụt hoàn toàn cảm xúc người xem**; xử lý ghép sơ sài trên Cloud không kiểm soát được tách stem & crossfade.
- **Nguyên nhân gốc:** Tin tưởng audio thô gắn sẵn trong từng clip AI 8s/15s thay vì tách rời 3-Bus Audio Spine và thiếu cổng kiểm tra đồng bộ chuyển cảnh–âm thanh ở Local.
- **Phòng thủ bằng Code (`packages/ffmpeg/` & `packages/timeline-engine/` — 100% chạy ở Local):**
  1. **Cấm `concat` thô audio nhạc AI:** Mọi pipeline ghép clip `8s/15s` bắt buộc chạy qua bộ xử lý **Local Audio Spine (`3-Bus`)**: tự động quét & tách sạch nhạc rác từng clip bằng **`Demucs v4 / Fuzz Puppy` local** (giữ sạch `Bus 1: Dialogue` + chuẩn hóa đều âm lượng từng clip về `-12 → -6 dBFS`), trải `Bus 2: Continuous Room-Tone/Ambience`, và đặt **1 track nhạc nền `Bus 3` duy nhất chạy liên tục xuyên suốt phân cảnh**.
  2. **Khóa Chống Cắt Bụp Nhạc (`No Hard Music Cut Guard`):** Tại mọi điểm đổi phân cảnh/đổi track nhạc trên `Bus 3`, tự động chèn **`afade=t=out:d=1.5..3.0:curve=qsin`** (giảm dần mượt) hoặc **`acrossfade=d=2.0:c1=tri:c2=tri`**, kết hợp **Sidechain Auto-Ducking (`-8 dB` khi có thoại)** và **J-Cut / L-Cut (`0.5–1.2s`)** dẫn cảm xúc.
  3. **Khóa Đồng Bộ Chuyển Cảnh Hình (`Visual Transition Continuity Gate`):** Trim tự động `0.2–0.4s` đầu/cuối clip bị khựng, khớp đáy đen `p1`, áp `Cut-on-Action` trong cảnh và **`xfade=transition=fade:duration=0.4..0.8`** đồng bộ đúng mốc nhạc giảm dần khi chuyển hồi/phân cảnh; xuất master local 2-pass `-14 LUFS` (`CFR 24fps`, `yuv420p`, `bt709`).
- **Test xác minh:** Chạy Local Post-Production Assembler ghép 4 clip 8s có nhạc/âm lượng khác nhau → đo biên độ RMS tại mọi ranh giới cắt không có bước nhảy đột biến `> 6 dB` trên nhạc nền, có `afade`/`acrossfade` hợp lệ khi đổi phân cảnh, và `ffprobe` đạt `[-14.5, -13.5] LUFS`.

### `ENG-ERR-87` — Cấm Bypass Cổng Tiền Kỳ `PREPROD_ASSET_LOCK` (Gửi Job Video Khi Chưa Gen Đủ 6 Bộ Tài Sản Nhân Vật 360°/Cảm Xúc/Phụ Kiện & Background Đa Góc — `AF-ERR-85/86`)
- **Triệu chứng:** Cho phép Node `N11` (Video Gen) hoặc cầu nối `flow-bridge` / `flow-ctl.mjs` bắn thẳng lệnh Text-to-Video cho tập phim sản xuất khi chưa gen & duyệt trọn bộ hình ảnh tài sản tiền kỳ → nhân vật trôi mặt/đổi áo quần giày dép, background lệch hướng nắng/đồ vật giữa các cảnh, chạy thiếu cảnh so với thời lượng mục tiêu (VD: tập 3 phút chỉ ra 7–10 clip).
- **Nguyên nhân gốc:** Thiếu Hard Gate ở Backend (`apps/server`), Node `N11`, và CLI `flow-ctl.mjs` kiểm tra trạng thái khóa `preprod_lock` + đủ 6 bộ tài sản trước khi mở nút gen Video.
- **Phòng thủ bằng Code (`apps/server` + `F03` + `N11` + `E:\1studio\TOOLS\flow-ctl.mjs`):**
  1. **Schema 6 Bộ Tiền Kỳ Bắt Buộc:** Mỗi dự án phim phải vượt qua kiểm định đủ 6 gói trong `Asset Vault (F03)` / `preprod_lock.json`:
     - **(1) Character Pack (cho từng nhân vật):** `turnaround_360` (Front/3-4/Side/Back) + `expressions` (6–8 biểu cảm khuôn mặt) + `wardrobe_footwear_props` (bảng quần áo, giày dép, phụ kiện tách món).
     - **(2) Background Multi-Angle Pack (cho từng bối cảnh):** `establishing_3_4` + `reverse_180` + `side_left_right` + `high_angle` + `detail_closeup` + `>= 3 spatial_anchors`.
     - **(3) Hero Props Pack** + **(4) Lookdev/Lighting Sheet theo hồi** + **(5) Storyboard Start/End Keyframes** (gen trước bằng model ảnh `Nano Banana 2.1` / `Banana AI` dùng Ingredients từ 1–3) + **(6) Voice Cast & Music Motif Bible**.
  2. **Hard Gate Trong Code:** Backend `POST /api/jobs/video` & `flow-ctl.mjs push --mode video` kiểm tra `gate2_status === 'APPROVED'` / `preprod-check PASS`; nếu chưa đủ → **từ chối ngay với mã `422 PREPROD_ASSET_LOCK_REQUIRED`** (chỉ cho phép mở khóa riêng với cờ tường minh `allowDraftT2v: true` dành cho bài test kỹ thuật, tuyệt đối không bật mặc định!).
  3. **Khóa Thời Lượng & Đối Soát Quân Số:** Tự tính số shot chuẩn từ `target_duration_s` (`Math.ceil(target_duration_s / 7.35)` — VD `180s → 25 shots`), khóa `delay >= 90s` trên Google Flow và tự báo thiếu nếu `harvestedClips < expectedShots`.
- **Test xác minh:** Gọi `POST /api/jobs/video` hoặc `node E:\1studio\TOOLS\flow-ctl.mjs push --mode video` trên dự án thiếu `wardrobe_footwear_props` hoặc thiếu `reverse_180` → bị chặn ngay với lỗi `PREPROD_ASSET_LOCK_REQUIRED`; sau khi đủ 6 gói & `LOCKED` → mở khóa hợp lệ!

### `ENG-ERR-88` — Cấm Bỏ Shot Lỗi / Ghép Thiếu ID Shot, Bắt Buộc Gen Video Chỉ Thoại (No BGM) & Check Log Gen Trước Hậu Kỳ (`AF-ERR-87`)
- **Triệu chứng:** Quá trình gen batch trên Google Flow gặp 1–3 shot lỗi hoặc rớt (VD: `SHOT_003`, `SHOT_004`, `SHOT_009`) nhưng script hậu kỳ vẫn tự động ghép những clip còn lại thành bản master khuyết ID; hoặc prompt video gửi sang Flow thiếu khóa `no background music` khiến video gen trộn nhạc rác; hoặc mối nối hết đoạn `8s/15s` bị giật cục không mượt.
- **Nguyên nhân gốc:** Không có cổng kiểm tra **Log Gen Video + Tính Toàn Vẹn Liên Tục Của Chuỗi `SHOT_001 → SHOT_NNN`** trước khi ghép hậu kỳ, và không có validator chặn prompt video chứa/thiếu lệnh tắt nhạc nền ở cầu nối gửi lệnh.
- **Phòng thủ bằng Code (`E:\1studio\TOOLS\preprod-gate.cjs`, `flow-ctl.mjs`, `flow-bridge.js`, `packages/timeline-engine/`):**
  1. **Khóa `Dialogue-Only / No BGM` Ngay Lúc Gửi Prompt Video (`validateVideoPromptNoMusic`):** Mọi prompt gửi qua `flow-ctl.mjs push --mode video`, `POST /push` hoặc MCP `send_scenes_to_flow` BẮT BUỘC khai báo tường minh `no background music` (chỉ có thoại + tiếng động nền nhẹ) và không được yêu cầu nhạc nền → vi phạm bị chặn ngay với mã **`VIDEO_PROMPT_MUST_EXCLUDE_BGM`**!
  2. **Cổng Hậu Kỳ `POSTPROD_MISSING_SHOTS_BLOCKED` (`flow-ctl.mjs postprod-check` & `local-post-produce.mjs`):** Trước khi ghép bất kỳ frame nào:
     - Đọc **log gen video** (`flow_queue_log.json` / `flow-bridge /state` / `corpus.jsonl`) kiểm tra mọi shot lỗi (`status: "error"`).
     - Kiểm tra **đủ & đúng 100% chuỗi ID liên tục `SHOT_001.mp4 → SHOT_NNN.mp4`** (`0` lỗ hổng ID, `0` file rỗng/hỏng `ffprobe`).
     - **Nếu thiếu dù chỉ 1 shot hoặc còn shot lỗi chưa thay thế → NGHIÊM CẤM BỎ & CHẶN GHÉP NGAY (`EXIT 1 — POSTPROD_MISSING_SHOTS_BLOCKED`)**, xuất danh sách chính xác `missingShots[]` để gửi gen lại bổ sung!
  3. **Khóa Chuyển Cảnh Mượt 8s/15s & Nhạc Nền Hậu Kỳ Liền Mạch:** Mọi điểm kết đoạn `8s/15s` bắt buộc trim mép khựng + chuyển cảnh mượt (`xfade` / `dissolve` + `J/L-Cut`), còn nhạc nền được ghép hoàn toàn ở hậu kỳ Local xuyên suốt nhiều đoạn video (`Bus 3` + auto-ducking `-8 dB` + `fade-out`/`acrossfade` mượt).
- **Test xác minh:** (1) Gửi prompt video thiếu `no background music` → bị chặn `VIDEO_PROMPT_MUST_EXCLUDE_BGM`; (2) Chạy `flow-ctl.mjs postprod-check` trên thư mục chỉ có `SHOT_001, 002, 005` (thiếu `SHOT_003, 004`) → bị chặn `exit 1` trả `missingShots: ["SHOT_003", "SHOT_004"]`; (3) Bổ sung đủ `SHOT_001..N` + 0 shot lỗi → trả `exit 0 POSTPROD_READY_PASS`!

### `ENG-ERR-89` — "Tiền Kỳ Giấy": Đã Khóa 6 Bộ Tài Sản Nhưng Cầu Nối / Extension Vẫn Bắn Text-Only T2V Không Upload `Ingredients / Start Frame` (`AF-ERR-88`)
- **Triệu chứng:** Dự án vượt `preprod-check PASS` (26 ảnh sheet trên đĩa), nhưng khi gen video lại gửi thuần prompt text sang Veo 3 / Kling → nội thất đảo trái↔phải (`~35%` cố định), phụ kiện nhân vật biến dạng (khóa thắt lưng, khăn, dép, màu mắt).
- **Phòng thủ bằng Code (`E:\1studio\TOOLS\ExtentionVideo`, `N11`, `CdpSessionManager`):** Bổ sung trường bắt buộc `referenceImages[]` / `startKeyframePath` vào schema job video của `flow-bridge` & Extension `Claude to Flow v1.6.0+` (tự bơm file qua `<input type="file">` / `DOM.setFileInputFiles` vào chế độ `Ingredients` hoặc `Frames to Video` trên Flow trước khi bấm Generate!).
- **Test xác minh:** Gửi 1 shot sản xuất kèm `startKeyframePath` + `characterRefPaths` → DOM tab Flow xác nhận đủ thumbnail đính kèm trước khi bấm Generate.

### `ENG-ERR-90` — Thiếu Khóa Quân Số Nhóm (`N ≥ 4`) & Tỉ Lệ Khổng Lồ–Tí Hon Bằng Start Keyframe (`AF-ERR-89`)
- **Triệu chứng:** Cảnh có nhóm `≥ 4` nhân vật nhỏ đứng cạnh nhân vật lớn bị AI tự nhân bản/xóa bớt (`5 → 0/1/4/6/7`) hoặc thu nhỏ `1/10` kích thước thật.
- **Phòng thủ bằng Code (`N08 Storyboard` + `N11 Video Gen` + `forensic-24fps`):** Tự động gắn cảnh báo `MULTI_CHAR_REQUIRES_I2V_KEYFRAME` trong Prompt Compiler khi phát hiện `castCount >= 4` hoặc chênh lệch chiều cao `> 2.5×`, ép sinh ảnh Start Keyframe khóa đúng quân số & tỉ lệ rồi mới chạy I2V; chạy bước soi `START/MID/END` đếm lại quân số.
- **Test xác minh:** Truyền scene có `5 Pips + Bruno` không có Start Keyframe → Compiler yêu cầu chuyển sang `I2V_KEYFRAME_MODE`.

### `ENG-ERR-91` — Thiếu Bộ Phát Hiện Cắt Cảnh Ngầm 24 FPS (`Unprompted Internal Jump-Cut MAD-Spike Gate` — `AF-ERR-90`)
- **Triệu chứng:** Veo 3 tự cắt nhảy góc giữa clip 8s (`SHOT_003, 012, 013, 016, 024`, đỉnh `MAD = 16.46`, `6.2×` trung vị) do prompt chứa nhiều nhịp hành động, làm đảo bối cảnh/đạo cụ mà không có báo động nào trước khi ghép.
- **Phòng thủ bằng Code (`packages/qa-forensic/` + `flow-ctl.mjs`):** (1) Prompt Linter chặn mẫu multi-beat (`"then cuts to..."`) và tự gắn khóa `Single continuous unbroken take, no internal cuts`; (2) Quét 24fps tự động đo `MAD` từng frame nội clip: phát hiện đỉnh `MAD > max(10, 3.0 × shotMedianMad)` ở cuối clip → gợi ý trim trước điểm cắt; ở giữa clip → đánh cờ `INTERNAL_JUMP_CUT_REJECT` yêu cầu gen lại!
- **Test xác minh:** Chạy detector trên tập dữ liệu thật `bruno-ep01-full-3min` → bắt trúng 100% các cú cắt ngầm `SHOT_012 (f2014)`, `SHOT_016 (f2726)`, `SHOT_024 (f4231)`.

### `ENG-ERR-92` — Thiếu Kiểm Định Đạo Cụ Chính (`propCount === 1`, Tay Cầm Cố Định) Qua 3 Mốc `START/MID/END` (`AF-ERR-91`)
- **Triệu chứng:** Nhân vật bắn phép tay không (`SHOT_014` mất sạch đũa), mọc thêm cây đũa thứ 2 (`SHOT_022 f3832`), đảo đũa trái↔phải giữa shot (`SHOT_001/002/013/016`), hoặc biến dạng đầu đá hổ phách.
- **Phòng thủ bằng Code (`Prompt Compiler` + `Visual QC Gate`):** Khóa trường `heroPropHand: 'LEFT' | 'RIGHT' | 'BOTH'` và `heroPropScaleCm` trong Shot Card; bộ Forensic sinh tự động lưới `5 frame/shot` (`START/Q1/MID/Q3/END`) kiểm tra `propCount === 1` trước khi duyệt vào dựng.
- **Test xác minh:** Shot có `heroProp: 'magic_wand'` nhưng thiếu `heroPropHand` → Compiler cảnh báo bổ sung trước khi submit.

### `ENG-ERR-93` — Lạm Dụng `xfade 0.25s` Cho Mọi Vết Cắt Nội Cảnh Gây Bóng Ma Phơi Sáng Kép `-19.3%` Độ Nét (`AF-ERR-92`)
- **Triệu chứng:** Script ghép nối rải `xfade=transition=fade:duration=0.25` đều tay cho tất cả 24 điểm nối khiến mọi cú đổi góc trong cùng bối cảnh bị 4–6 frame chồng hình bóng ma (`FORENSIC_TRANSITIONS_24FPS.jpg`, sụt nét trung bình `-19.3%`).
- **Phòng thủ bằng Code (`packages/timeline-engine/` + `local-post-produce`):** Chia rõ 3 loại `transitionType` theo dữ liệu từng ranh giới shot:
  - `IN_SCENE_CUT` (mặc định cùng bối cảnh): **Hard Cut-on-Action (0-frame hình)** + **J/L-Cut âm thanh `0.25–0.40s`** + Bus 2/3 liên tục (`0%` bóng ma hình!).
  - `VFX_MASKED_XFADE`: `xfade=0.15..0.25s` **chỉ bật** khi shot có khói/chớp phép/match-cut che mối nối (`SHOT_022→023`).
  - `ACT_OR_LOCATION_DISSOLVE`: `dissolve=0.50..0.70s` **chỉ bật** ở ranh giới chuyển Hồi/Bối cảnh/Thời gian khớp nhịp nhạc 2.0s!
- **Test xác minh:** Đo độ sắc nét biên chuyển cảnh 24fps trên các vết `IN_SCENE_CUT` → `0` frame chồng hình phơi sáng kép (`sharpnessDropPct <= 3%`).

### `ENG-ERR-94` — Thiếu Bước `Auto Per-Act Shot-Matching Color Grade` Gây Sốc Sáng & Nhảy Nhiệt Độ Màu Liên Cảnh (`AF-ERR-93`)
- **Triệu chứng:** Áp 1 chuỗi `eq=` cố định lên 25 clip AI khiến độ sáng nhảy đột ngột `-31.85` luma (`SHOT_007→008`) và nhiệt độ màu nhảy `+22.61` warmth (`SHOT_024→025`), `SHOT_018` bị ám xanh lạnh (`40.31`) giữa Hồi 3 hoàng hôn!
- **Phòng thủ bằng Code (`packages/ffmpeg/colorMatch.ts` + `local-post-produce`):** Trước bước lắp ráp mỗi Hồi, tự động đo `lumaMean` & `R-B warmth` của từng clip, tính mục tiêu trung vị của Hồi (`actTargetLuma`, `actTargetWarmth`), và tự sinh tham số FFmpeg `eq=brightness=...` + `colorbalance=rs=...:bs=...` (giới hạn biên an toàn chống cháy sáng) để kéo toàn bộ clip ngoại lai (`|Δ| > 10`) về cùng một trục ánh sáng–màu sắc!
- **Test xác minh:** Quét lại file master bằng `analyze_24fps_forensic.py` → mọi bước nhảy liên cảnh trong cùng 1 Hồi đều thỏa `|ΔLuma| <= 12` và `|ΔWarmth| <= 12`.

### `ENG-ERR-95` — Thiếu Khóa Vector Hướng Màn Hình 180° (`screenDirectionVector`) & Khóa Bố Cục Nội Thất (`AF-ERR-94`)
- **Triệu chứng:** Nhân vật chỉ trái chạy phải (`SHOT_008`), nhóm đẩy bóng đảo hướng `Phải→Trái` sang `Trái→Phải` giữa 2 shot liền kề (`SHOT_019→020`), tường cửa sổ nhà gỗ đảo trái↔phải.
- **Phòng thủ bằng Code (`N07/N08 Shot Card Schema`):** Bổ sung trường bắt buộc `screenDirection: 'L_TO_R' | 'R_TO_L' | 'STATIC'` cho mọi shot hành động/rượt đuổi và tự động cảnh báo `AXIS_180_FLIP_WARNING` nếu 2 shot liên tiếp cùng cảnh đảo chiều nhau mà không có shot trung gian chuyển trục (`neutral shot`).
- **Test xác minh:** Unit test truyền `SHOT_019 (R_TO_L)` tiếp nối `SHOT_020 (L_TO_R)` không có neutral shot → Validator bắn ngay `AXIS_180_FLIP_WARNING`.

### `ENG-ERR-96` — Đụng Độ Từ Khóa Trang Phục Giữa Các Nhân Vật (`Wardrobe Keyword Collision Linter` — `AF-ERR-95`)
- **Triệu chứng:** Hai nhân vật dùng chung danh từ trang phục cho 2 bộ phận khác nhau (Bruno: `green neck bandana`; Pips: `red bandana wristbands`) khiến model video ưu tiên vẽ khăn đỏ quanh cổ Pips sai hẳn `BOARD_1`.
- **Phòng thủ bằng Code (`Prompt Compiler Wardrobe Linter`):** Xây dựng bảng kiểm `castWardrobeNouns` phát hiện danh từ trang phục trùng lặp giữa các nhân vật khác bộ phận (`bandana`, `scarf`, `hat`, `belt`, `boots`, `cloak`) và tự động gợi ý từ đơn nghĩa thay thế (`wrist-cuffs`, `sweatbands`, `anklets`) trước khi khóa `preprod_lock.json`!
- **Test xác minh:** Truyền Cast Bible có `neck bandana` + `bandana wristbands` → Linter trả ngay cảnh báo `WARDROBE_KEYWORD_COLLISION`.

### `ENG-ERR-97` — Nghẽn Gen Tuần Tự 1 Tài Khoản, Upload Lẻ Từng Ảnh & Nén CPU Lặp 3 Lượt Ở Hậu Kỳ (`AF-ERR-96`)
- **Triệu chứng:** Chạy nối tiếp `delay 105s` trên 1 profile, upload lẻ 18 ảnh Tiền kỳ trong lúc chạy cảnh và re-encode CPU `libx264 medium` 3 lần trong `local-post-produce` khiến 1 tập phim 3 phút mất tới `89 phút` (`72p` gen + `16m16s` hậu kỳ).
- **Phòng thủ bằng Code (`TOOLS/ExtentionVideo/` v1.7.0, `TOOLS/run-dual-turbo.mjs`, `local-post-produce-ep01-v2.mjs` V2.5 Turbo):**
  1. **`preupload_assets` (`multiple: true`):** Bắn 1 phát toàn bộ ảnh Tiền kỳ duy nhất (~25s) vào kho `Tệp tải lên` trước khi chạy batch.
  2. **`batchesByProject` + `run-dual-turbo.mjs`:** Chia đôi danh sách cảnh chạy song song trên 2 Profile Chrome (`delay 45s`, ~`15–20p` cho 25 cảnh).
  3. **Hậu kỳ V2.5 Turbo:** Tự dò hardware encoder (`h264_nvenc` → `h264_qsv` → `libx264 veryfast`), conform song song `3` worker, dùng **`-f concat -safe 0 -c copy`** cho toàn bộ chuỗi Hard Cut (0s nén lại) và tự xuất kèm **Premiere/Resolve FCP7 `.xml` + 3 WAV Stems**.
- **Test xác minh:** Benchmark thật trên 25 clip 1080p tại máy Intel UHD 630: hậu kỳ giảm `976s → 322.92s` (**`3.02×`**), `DECODE_EXIT=0`, `-14.09 LUFS`, sinh đầy đủ `.xml` & 3 WAV Stems.

### `ENG-ERR-98` — Retry Mù Khi Gặp `UNUSUAL_ACTIVITY` / Hết Quota & Nhầm `"polling timeout"` Với Mất `media_id` (`AF-ERR-97` — từ `flowkit`)
- **Triệu chứng:** Tự động retry liên tiếp khi Google Flow cảnh báo hoạt động bất thường gây kéo dài lệnh khóa nick; hoặc chuỗi `"Polling timeout: Media not found"` khớp nhầm regex `"not found"` làm ghi đè `media_id` thật.
- **Phòng thủ bằng Code (`flow-bridge.js`, `background.js` v1.7.0):**
  1. **Disk-Persisted Circuit Breaker (`flow_generation_hold.json`):** Gặp `/unusual activity|hoạt động bất thường|quota reached|hết tín dụng/i` → gọi `POST /hold` khóa mọi `/push` mới trong `3600s` (hold ngắn không ghi đè hold dài), dừng hàng đợi ngay lập tức; chỉ mở lại qua `POST /clear-hold` sau khi xác minh thủ công.
  2. Tách chặt lỗi timeout (`and "polling timeout" not in err`), lưu `operation_id` để re-poll không nộp trùng. **Cấm tuyệt đối** mọi mã vượt reCAPTCHA/anti-bot.
- **Test xác minh:** Kích hoạt `/hold` → `POST /push` trả `HTTP 429 CIRCUIT_BREAKER_HOLD`; `/clear-hold` khôi phục bình thường.

### `ENG-ERR-99` — Ô Lưới Trống Trên Contact Sheet Vision QC Gây Bịa Lỗi Đen Hình (`AF-ERR-98` — từ `flowkit`)
- **Triệu chứng:** Lưới kiểm tra có ô thừa màu đen/trắng làm mô hình Vision báo giả lỗi khung hình đen/vỡ video.
- **Phòng thủ bằng Code (`packages/qa-forensic/`):** Tính `cols_eff = max(c for c in 1..4 if len(frames) % c == 0)` để bảng QC không bao giờ có ô trống; bắt buộc mọi trục chấm có giá trị thật, cấm mặc định `5.0` khi rỗng.

### `ENG-ERR-100` — Cấm `"Unsure = PASS"`, Chọn File Nặng Nhất Thay `selected_take_id` & Gate Fail-Open (`AF-ERR-99` — từ `SOP V3.0`)
- **Triệu chứng:** QC không chắc chắn nhưng trả `PASS`; hậu kỳ chọn file dung lượng lớn hơn thay vì take đã duyệt; vắng log gen vẫn ghép master (regression pilot 7/10 shot `ok=true`).
- **Phòng thủ bằng Code (`TOOLS/FilmOS/runtime/`, `preprod-gate.cjs`):** Mọi Gate chỉ trả `PASS | FAIL | REVIEW | BLOCKED` (`UNCERTAIN -> REVIEW`); hậu kỳ fail-closed bắt buộc đối soát 100% `selected_take_id` (`APPROVED`) + artifact hash + full log; **Stop Rule 2 lần cùng lỗi** (`L1→L7`); tính kinh tế học **`Cost_per_approved_minute`** (master lỗi = `0` phút); bắt buộc vượt 25 offline regression tests **`T01–T25`**.

### `ENG-ERR-101` — Thiếu 3D Pre-Vis (`Claude + Blender MCP`) & Draft-First (`360p/480p`) Cho Cảnh Camera Phức Tạp (`AF-ERR-100` — `@dankieft` + `flowkit`)
- **Triệu chứng:** Đốt credit độ phân giải cao cho cảnh chuyển động camera khó rồi hỏng quỹ đạo; ép cứng 25 clip `8s` thay vì độ dài linh hoạt `3–15s`.
- **Phòng thủ bằng Code (`N07 Previs` + `N11 Provider Router`):** Cho phép nhánh `3D Clay Pre-Vis` (`Blender MCP`) và chế độ nháp rẻ `360p/480p` khóa blocking trước khi nâng `720p/1080p/4K`; hỗ trợ `duration_s` động (`3–15s` trên Omni 1.2 Flash).

### `ENG-ERR-102` — Thiếu Khung 4 Trụ Thương Mại Shorts/Ads (Hook 1s + SFX Sync Theo Vết Cắt — `AF-ERR-101` — `@zero-to-ai3`)
- **Triệu chứng:** Video ngắn/Ads mở đầu chậm, vết cắt khô không có âm thanh chuyển động/SFX đồng bộ.
- **Phòng thủ bằng Code (`Prompt Compiler` + `Audio Spine`):** Bổ sung template `SHORTS_VIRAL_4PILLAR` (Hook hình ảnh 0–1s + Consistency Sheet + Camera-Action Table + điểm SFX *whoosh/pop/boing/riser* khớp mốc cắt & phụ đề ASS nhấn từ khóa).
