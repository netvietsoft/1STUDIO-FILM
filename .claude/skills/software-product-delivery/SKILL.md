---
name: software-product-delivery
description: Quy trình phát triển Phần mềm / Tính năng mới chuẩn 1Company V2.2.0 — 6 Trạm đa Agent độc lập, Market Benchmark, Design Mode chống AI Slop (Hallmark/Interface-Design/Impeccable), CMS 10 phân hệ, Playwright/DevTools và Agent 13 Audit 10 Cổng.
---

# Skill Adapter: Software Product Delivery (Standard V2.2.0)

Kích hoạt khi nhận yêu cầu xây dựng mới hoặc nâng cấp **Phần mềm (Web / Backend / CMS / Mobile / Desktop)**.

## Quy trình 6 Trạm Bắt Buộc
1. **Khởi tạo & Điều phối (Agent 0):** Đọc TIER 0, kiểm tra `PROJECT_ERROR.md` & `ACQUIREMENTS.md`, phân loại `design_impact`, chia việc qua `node scripts/1company-orchestrate.mjs spawn-pipeline` (`ao spawn` / subagent độc lập cho từng trạm — cấm tự làm trọn gói).
2. **Trạm 1 — Kiến trúc & Market Benchmark (Agent 1):** Chạy `.agents/skills/market-benchmark-and-parity/SKILL.md` (đánh giá tối thiểu 3 đối thủ thị trường + lập `Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md` & `.ai/benchmarks/benchmark-report.json`), viết SPEC/ADR/OpenAPI, nộp `AGENT-BAO-CAO/Agent_1-ARCHITECT_bao-cao-so-01.md`.
3. **Trạm 2 — Design Gate Chống AI Slop (Agent 11):** Chạy `.agents/skills/design-mode/SKILL.md` (nạp `hallmark`, `interface-design`, `impeccable`, `ui-ux-pro-max`, Light-First/Domain-Native, chạy `sloplint.mjs --render`, gen ảnh thiếu bằng Banana AI), nộp prototype & `AGENT-BAO-CAO/Agent_11-DESIGNER_bao-cao-so-01.md`. Nếu `MEDIUM`/`HIGH` → `ao report --needs-input`.
4. **Trạm 3 — Backend & Production CMS (Agent 2 & 5):** Implement API/DB/OLAP + nếu có CMS bắt buộc đạt 10/10 phân hệ theo `.agents/skills/production-cms-standard/SKILL.md`. Nộp `AGENT-BAO-CAO/Agent_2-BACKEND_CMS_bao-cao-so-01.md`.
5. **Trạm 4 — Frontend / Mobile (Agent 3):** Implement chính xác theo approved design tokens & API contracts. Nộp `AGENT-BAO-CAO/Agent_3-FRONTEND_MOBILE_bao-cao-so-01.md`.
6. **Trạm 5 — DevTools, Playwright E2E & Device QA (Agent 6 & 7):** Mở Chrome DevTools + chạy Playwright E2E (0 console error, 0 ảnh vỡ, 0 `NaN`/`undefined`, 0 overflow desktop/mobile) + chạy unit/integration/device test; lỗi do Agent 7 sửa root cause (cấm sửa test để xanh). Nộp `AGENT-BAO-CAO/Agent_6-TESTER_bao-cao-so-01.md`.
7. **Trạm 6 — Security & Adversary 10-Gate Audit (Agent 9 & 13):** Chạy `.agents/skills/adversary-qa-gate/SKILL.md` (`verify.mjs` + `audit-gates`), cập nhật `CHANGELOG.md`, `PROJECT_ERROR.md`, `ACQUIREMENTS.md`, rồi `ao report --done`.
