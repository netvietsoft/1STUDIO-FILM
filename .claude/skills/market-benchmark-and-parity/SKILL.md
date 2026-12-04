---
name: market-benchmark-and-parity
description: Quy trình bắt buộc đối chuẩn 1-1 với mã nguồn có sẵn (Source Parity >= 90%) VÀ so sánh đánh giá với tối thiểu 3 sản phẩm đối thủ đầu ngành trên thị trường trước khi thiết kế và trước khi phát hành.
---

# Skill Adapter: Market Benchmark & Source Parity (V2.2.0)

Kích hoạt bắt buộc ở **Trạm 1 (Agent 1 + Agent 11 trước khi thiết kế/code)** và **Trạm 6 (Agent 13 trước khi duyệt release)**.

## 1. Nạp Skills Phân Tích Thị Trường Đã Cài
- [`Docs/Workflows/benchmarking.md`](../../../Docs/Workflows/benchmarking.md)
- `E:\Skills\_antigravity_plugins\marketingskills\skills\competitor-profiling\SKILL.md`
- `E:\Skills\_antigravity_plugins\marketingagentskills\skills\competitive-intelligence\SKILL.md`
- `E:\Skills\_antigravity_plugins\marketingskills\skills\cro\SKILL.md` & `aso\SKILL.md`

## 2. Quy trình 3 Trục Bắt Buộc
1. **Trục A — Source Parity Inventory (với dự án tái dựng hoặc nâng cấp):**
   - Đọc toàn bộ mã nguồn/APK/report gốc trong `reconstruction-input/`.
   - Lập bảng so khớp 1-1 toàn bộ: Màn hình, Flow điều hướng, API Endpoints, Bảng DB, Cơ chế Monetization/Ads/Audio/AI/Games.
   - Đánh dấu từng mục `OBSERVED` + trạng thái `MATCHED | IMPROVED | MISSING | DEFERRED`. Mục tiêu bắt buộc: **`source_parity_score >= 90%`** và **`critical_missing_flows == 0`**.
2. **Trục B — Top 3–5 Market Competitors Teardown:**
   - Sử dụng `search_web` và kiến thức kiểm chứng thực tế để phân tích **ít nhất 3 sản phẩm dẫn đầu thị trường** trong cùng ngách (Web/App và Admin CMS).
   - Chấm điểm (1–10) có dẫn chứng cụ thể cho 6 tiêu chí: `Visual Craft & Light/Dark Balance`, `Core UX & First 60s`, `Feature & CMS Depth`, `Monetization & Retention`, `Responsive/Performance/A11y`, và `Điểm yếu đối thủ có thể đánh bại`.
3. **Trục C — Gap-to-Beat Action Plan:**
   - Liệt kê rõ ít nhất **5 chuẩn bắt buộc ngang bằng thị trường** và **3 điểm vượt trội hơn bản gốc/đối thủ**.
   - Khóa thành checklist nhiệm vụ giao cho Agent 11 (Designer), Agent 2 (Backend/CMS), Agent 3 (Frontend/Mobile).

## 3. Đầu ra Bắt Buộc (Bị `audit-gates` kiểm tra cứng)
- `Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md`
- `.ai/benchmarks/benchmark-report.json` (gồm `schema_version: "2.2.0"`, `source_parity_score`, `competitors` (>= 3), `must_match_items` (>= 5), `differentiators` (>= 3), `verified_by_agent_13`).
- Biên bản `AGENT-BAO-CAO/Agent_1-ARCHITECT_bao-cao-so-01.md`.
