#!/usr/bin/env python3
"""update-todos.py — Sinh TODOS.md + cập nhật .ai/state.json từ .ai/tasks/ (nguồn sự thật).

Quy trình: xem Docs/Workflows/todos.md. Chạy sau MỌI thay đổi task:
    python scripts/update-todos.py

Không dependency ngoài stdlib (parser YAML tối giản đủ cho schema task phẳng).
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TASKS_DIR = os.path.join(ROOT, ".ai", "tasks")
AGENTS_FILE = os.path.join(ROOT, ".ai", "agents.yaml")
STATES = ["running", "review", "blocked", "ready", "backlog", "done"]
ICON = {"running": "🔵", "review": "🟣", "blocked": "🔴", "ready": "🟡", "backlog": "⚪", "done": "✅"}


def parse_agents(path):
    """Parser tối giản cho .ai/agents.yaml: list các block phẳng '- key: value'."""
    agents = []
    if not os.path.exists(path):
        return agents
    cur = None
    for raw in open(path, encoding="utf-8"):
        line = raw.rstrip("\n")
        if not line.strip() or line.strip().startswith("#"):
            continue
        m = re.match(r"^-\s+([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$", line)
        if m:
            cur = {m.group(1): m.group(2).strip().strip("'\"")}
            agents.append(cur)
        elif cur is not None:
            m2 = re.match(r"^\s+([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$", line)
            if m2:
                cur[m2.group(1)] = m2.group(2).strip().strip("'\"")
    return agents


def parse_task(path):
    """Parser YAML tối giản: key: value phẳng + list dạng '- item' (đủ cho schema task)."""
    t = {"_file": os.path.basename(path)}
    cur_list = None
    for raw in open(path, encoding="utf-8"):
        line = raw.rstrip("\n")
        if not line.strip() or line.strip().startswith("#"):
            continue
        m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$", line)
        if m:
            key, val = m.group(1), m.group(2).strip()
            if val in ("", "|", ">"):
                cur_list = key
                t[cur_list] = []
            else:
                cur_list = None
                if val.startswith("[") and val.endswith("]"):
                    inner = val[1:-1].strip()
                    t[key] = [x.strip().strip("'\"") for x in inner.split(",") if x.strip()] if inner else []
                else:
                    t[key] = val.strip("'\"")
        elif line.strip().startswith("- ") and cur_list:
            t[cur_list].append(line.strip()[2:].strip().strip("'\""))
    return t


def main():
    by_state = {}
    problems = []
    for state in STATES:
        d = os.path.join(TASKS_DIR, state)
        items = []
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if not f.endswith((".yaml", ".yml")):
                continue
            t = parse_task(os.path.join(d, f))
            t["_state"] = state
            items.append(t)
            # Kiểm tra luật (Docs/Workflows/todos.md)
            if state == "running" and t.get("owner") in (None, "", "null"):
                problems.append(f"{t.get('id', f)}: RUNNING nhưng không có owner")
            if state == "blocked" and not t.get("blocked_reason"):
                problems.append(f"{t.get('id', f)}: BLOCKED nhưng thiếu blocked_reason")
        by_state[state] = items

    agents = parse_agents(AGENTS_FILE)
    agent_ids = {a.get("id") for a in agents}
    active_ids = {a.get("id") for a in agents if a.get("status") == "active"}
    all_tasks = [t for v in by_state.values() for t in v]
    for t in all_tasks:
        own = t.get("owner")
        if own and own not in ("null", "") and agent_ids and own not in agent_ids:
            problems.append(f"{t.get('id')}: owner '{own}' không có trong .ai/agents.yaml")
        asg = t.get("assignee")
        if asg and agent_ids and asg not in agent_ids:
            problems.append(f"{t.get('id')}: assignee '{asg}' không có trong .ai/agents.yaml")
        elif asg and active_ids and asg not in active_ids:
            problems.append(f"{t.get('id')}: assignee '{asg}' đang STANDBY — kích hoạt trong agents.yaml trước")

    now = datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M")
    lines = [
        "# TODOS — FilmOS  \n",
        f"> ⚙️ SINH TỰ ĐỘNG từ `.ai/tasks/` lúc {now} — **cấm sửa tay**, xem `Docs/Workflows/todos.md`.\n",
    ]
    total = sum(len(v) for v in by_state.values())
    done_n = len(by_state["done"])
    lines.append(f"**Tiến độ: {done_n}/{total} done** · running {len(by_state['running'])} · review {len(by_state['review'])} · blocked {len(by_state['blocked'])} · ready {len(by_state['ready'])} · backlog {len(by_state['backlog'])}\n")
    if problems:
        lines.append("## ⚠️ Vi phạm luật trạng thái\n" + "\n".join(f"- {p}" for p in problems) + "\n")

    # Bảng đội hình agent (từ .ai/agents.yaml) — việc đang giữ (owner) + việc được gán (assignee)
    if agents:
        actives = [a for a in agents if a.get("status") == "active"]
        standby = [a for a in agents if a.get("status") != "active"]
        lines.append(f"## 👥 ĐỘI HÌNH AGENT ({len(actives)} active · {len(standby)} standby)\n")
        lines.append("| Agent | Vai trò | Đang giữ | Được gán (chưa xong) | Nội quy | Inbox |")
        lines.append("|---|---|---|---|---|---|")
        for a in actives:
            aid = a.get("id", "?")
            holding = ", ".join(f"{t.get('id')}·{t.get('_state')}" for t in all_tasks
                                if t.get("owner") == aid and t.get("_state") != "done") or "—"
            assigned = ", ".join(f"{t.get('id')}·{t.get('_state')}" for t in all_tasks
                                 if t.get("assignee") == aid and t.get("_state") != "done"
                                 and t.get("owner") != aid) or "—"
            lines.append(f"| **{aid}** | {a.get('name','?')} | {holding} | {assigned} | `{a.get('charter','—')}` | `{a.get('inbox','—')}` |")
        if standby:
            lines.append("")
            lines.append("Standby: " + ", ".join(f"{a.get('id')} ({a.get('name')})" for a in standby) + " — xem `Docs/Agents/_standby.md`.")
        lines.append("")

    for state in STATES:
        items = by_state[state]
        if not items:
            continue
        lines.append(f"## {ICON[state]} {state.upper()} ({len(items)})\n")
        lines.append("| ID | Việc | Ưu tiên | Phase | Owner | Gán cho | Phụ thuộc |")
        lines.append("|---|---|---|---|---|---|---|")
        for t in items:
            deps = ", ".join(t.get("dependencies", []) or []) or "—"
            owner = t.get("owner") or "—"
            if owner == "null":
                owner = "—"
            assignee = t.get("assignee") or "—"
            extra = f" · 🚫 {t['blocked_reason']}" if t.get("blocked_reason") else ""
            lines.append(f"| {t.get('id','?')} | {t.get('title','?')}{extra} | {t.get('priority','—')} | {t.get('phase','—')} | {owner} | {assignee} | {deps} |")
        lines.append("")
    open(os.path.join(ROOT, "TODOS.md"), "w", encoding="utf-8").write("\n".join(lines))

    # state.json
    state_path = os.path.join(ROOT, ".ai", "state.json")
    state = {}
    if os.path.exists(state_path):
        try:
            state = json.load(open(state_path, encoding="utf-8"))
        except Exception:
            state = {}
    state.update({
        "updated_at": now,
        "tasks": {s: len(by_state[s]) for s in STATES},
        "active_tasks": len(by_state["running"]) + len(by_state["review"]),
        "blocked_tasks": len(by_state["blocked"]),
        "rule_violations": problems,
    })
    state.setdefault("project_status", "phase_-1_measurement")
    json.dump(state, open(state_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    print(f"OK: TODOS.md ({total} task) + .ai/state.json cập nhật." + (f" ⚠️ {len(problems)} vi phạm!" if problems else ""))


if __name__ == "__main__":
    main()
