# CLAUDE.md — Tool Adapter for Claude Code (`NextAI`)

File này chỉ là **tool-specific pointer** theo nguyên tắc không sao chép luật (Standard V2.1.2 mục 2–3). Mọi luật chuẩn nằm ở canonical docs:

1. **Bắt buộc đọc theo thứ tự trước khi hành động (TIER 0):**
   * [`CEO_CHARTER.md`](CEO_CHARTER.md) — Điều khoản ghi nhớ bắt buộc (Chủ tịch Tony / CEO `1 Person Company` / Watchdog 5 phút)
   * [`README.md`](README.md)
   * [`AGENTS.md`](AGENTS.md) — Canonical Runtime Law & 24 Luật Cứng
   * [`Docs/rules.md`](Docs/rules.md) — Quy chuẩn kỹ thuật, đặt tên, brand NextAI & AdMob Test Keys
   * [`PROJECT_ERROR.md`](PROJECT_ERROR.md) & [`ACQUIREMENTS.md`](ACQUIREMENTS.md)
   * [`.ai/project.yaml`](.ai/project.yaml), [`.ai/state.json`](.ai/state.json), [`.ai/locks.json`](.ai/locks.json)
2. **Nạp Skill adapter tương ứng từ `.claude/skills/` (đồng bộ `.agents/skills/`):**
   * Thiết kế UI/UX (Design Gate): `.claude/skills/design-mode/SKILL.md`
   * Phát triển phần mềm/tính năng mới: `.claude/skills/software-product-delivery/SKILL.md`
   * Tái dựng (Rea) Game/App theo `Task.txt`: `.claude/skills/game-app-reconstruction/SKILL.md`
   * Phản biện đối kháng (Agent 13): `.claude/skills/adversary-qa-gate/SKILL.md`
3. **Kỷ luật bắt buộc:** Luôn có `TASK ID` trước khi sửa file, kiểm tra `.ai/locks.json`, làm việc trên nhánh/Git Worktree riêng (không commit trực tiếp `main`), chạy `node scripts/verify.mjs` và test liên quan trước khi báo cáo qua `ao report`.
