# 1STUDIO TOOLS — Upstream Sources & Packaging Manifest

Toàn bộ công cụ trong thư mục này đã được gom về `E:\1studio\TOOLS\` và gỡ bỏ thư mục `.git` lồng nhau (vendored clean) để khi đóng gói hoặc `git push` lên server **không bao giờ bị rỗng thư mục / mất file**.

| Thư mục | Nguồn GitHub gốc | Commit đã đồng bộ | Vai trò |
| :--- | :--- | :--- | :--- |
| `ExtentionVideo/` | https://github.com/netvietsoft/ExtentionVideo | `9d0f8f34452b3f6dbb6c6eca0f562f2227d3a3cc` (9d0f8f3 2026-12-03 17:05:54 +0700 Initial commit: Claude -> Flow Batch Video Extension, MCP Bridge, Skill & AI Studio) | Chrome Extension MV3 `Claude to Flow` (`extension/`) + Cầu nối MCP/HTTP `bridge/flow-bridge.js` (`127.0.0.1:8765`) |
| `FilmOS/` | https://github.com/netvietsoft/FilmOS | `0c2b49840328f529c430a4cd883aa8fe45b7b7d1` (0c2b498 2026-08-29 07:32:40 +0700 [TASK-003][agent-01] fix(specs): address all 29 review findings in V1.1 unified spec and core contracts) | Đặc tả AI Film Factory & kho ground-truth `Docs/superpowers/research/corpus/corpus.jsonl` |

## Khởi động ngầm (0 cửa sổ đen) sau khi kéo về máy mới / server Windows
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "E:\1studio\TOOLS\ensure-flow-bridge.ps1" -Action install-autostart
```