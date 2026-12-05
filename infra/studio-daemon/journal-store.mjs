import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STATE_DIR = path.join(__dirname, 'state');
export const HISTORY_FILE = path.join(STATE_DIR, 'doing_history.jsonl');
export const ACTIVE_TASKS_FILE = path.join(STATE_DIR, 'active_tasks.json');
export const SELFHEAL_FILE = path.join(STATE_DIR, 'selfheal-budget.json');
export const COOLDOWN_FILE = path.join(STATE_DIR, 'quota-cooldown.json');
export const RESUME_DIR = path.join(STATE_DIR, 'resume-packets');

const SELF_HEAL_MAX_PER_HOUR = 3;
const SELF_HEAL_WINDOW_MS = 60 * 60 * 1000;
const STALE_HEARTBEAT_MS = 10 * 60 * 1000; // 10 minutes freeze threshold

export function ensureStateDirs() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.mkdirSync(RESUME_DIR, { recursive: true });
}

/**
 * Atomic write (tmp -> rename) prevents JSON corruption on sudden Windows power loss / BSOD.
 */
export function atomicWriteJson(filePath, data) {
  ensureStateDirs();
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const payload = JSON.stringify(data, null, 2) + '\n';
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, payload, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, filePath);
}

export function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function appendHistoryEvent(event) {
  ensureStateDirs();
  const record = {
    eventId: crypto.randomUUID(),
    ts: new Date().toISOString(),
    host: os.hostname(),
    pid: process.pid,
    ...event,
  };
  fs.appendFileSync(HISTORY_FILE, JSON.stringify(record) + '\n', 'utf8');
  return record;
}

export function readRecentHistory(limit = 50) {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  const lines = fs.readFileSync(HISTORY_FILE, 'utf8').split(/\r?\n/).filter(Boolean);
  return lines.slice(-limit).map((l) => {
    try { return JSON.parse(l); } catch { return { raw: l, corrupt: true }; }
  });
}

export function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number' || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

export function loadActiveTasks() {
  return readJsonSafe(ACTIVE_TASKS_FILE, {
    schemaVersion: '1.0.0',
    updatedAt: null,
    tasks: {},
  });
}

export function saveActiveTasks(store) {
  store.updatedAt = new Date().toISOString();
  atomicWriteJson(ACTIVE_TASKS_FILE, store);
  return store;
}

export function startOrUpdateTask({
  taskId,
  projectId,
  title,
  roleId,
  modelId,
  currentStep,
  pendingSteps = [],
  invariants = [],
  workspaceDir = '',
  ownerPid = process.pid,
}) {
  const store = loadActiveTasks();
  const existing = store.tasks[taskId];
  const now = new Date().toISOString();
  const task = {
    taskId,
    projectId: projectId || existing?.projectId || 'default',
    title: title || existing?.title || taskId,
    roleId: roleId || existing?.roleId || 'ceo-orchestrator',
    modelId: modelId || existing?.modelId || 'antigravity/gemini-4-neon',
    workspaceDir: workspaceDir || existing?.workspaceDir || 'E:\\1studio',
    status: 'IN_PROGRESS',
    ownerPid,
    startedAt: existing?.startedAt || now,
    lastHeartbeatAt: now,
    doneSteps: existing?.doneSteps || [],
    currentStep: currentStep || existing?.currentStep || 'Initializing task',
    pendingSteps: pendingSteps.length ? pendingSteps : (existing?.pendingSteps || []),
    invariants: invariants.length ? invariants : (existing?.invariants || []),
    filesTouched: existing?.filesTouched || [],
    recoveryCount: existing?.recoveryCount || 0,
  };
  store.tasks[taskId] = task;
  saveActiveTasks(store);
  appendHistoryEvent({
    eventType: existing ? 'CHECKPOINT_SAVED' : 'TASK_STARTED',
    taskId,
    roleId: task.roleId,
    modelId: task.modelId,
    currentStep: task.currentStep,
    pendingCount: task.pendingSteps.length,
  });
  return task;
}

export function recordStepDone(taskId, { stepTitle, filesTouched = [], verificationNote = '', nextStep = null }) {
  const store = loadActiveTasks();
  const task = store.tasks[taskId];
  if (!task) throw new Error(`Task not found: ${taskId}`);
  const now = new Date().toISOString();
  task.doneSteps.push({
    stepTitle,
    completedAt: now,
    verificationNote,
    filesTouched,
  });
  for (const f of filesTouched) {
    if (!task.filesTouched.includes(f)) task.filesTouched.push(f);
  }
  if (nextStep) {
    task.currentStep = nextStep;
    task.pendingSteps = task.pendingSteps.filter((s) => s !== nextStep && s !== stepTitle);
  } else if (task.pendingSteps.length > 0) {
    task.currentStep = task.pendingSteps.shift();
  } else {
    task.currentStep = 'Awaiting final verification';
  }
  task.lastHeartbeatAt = now;
  task.ownerPid = process.pid;
  saveActiveTasks(store);
  appendHistoryEvent({
    eventType: 'STEP_DONE',
    taskId,
    roleId: task.roleId,
    stepTitle,
    nextStep: task.currentStep,
    verificationNote,
  });
  return task;
}

export function heartbeatTask(taskId, note = '') {
  const store = loadActiveTasks();
  const task = store.tasks[taskId];
  if (!task) return null;
  task.lastHeartbeatAt = new Date().toISOString();
  task.ownerPid = process.pid;
  saveActiveTasks(store);
  if (note) {
    appendHistoryEvent({ eventType: 'HEARTBEAT', taskId, note });
  }
  return task;
}

export function completeTask(taskId, summary = '') {
  const store = loadActiveTasks();
  const task = store.tasks[taskId];
  if (!task) throw new Error(`Task not found: ${taskId}`);
  task.status = 'COMPLETED';
  task.completedAt = new Date().toISOString();
  task.currentStep = null;
  task.summary = summary;
  saveActiveTasks(store);
  appendHistoryEvent({
    eventType: 'TASK_COMPLETED',
    taskId,
    roleId: task.roleId,
    summary,
    doneStepsCount: task.doneSteps.length,
  });
  return task;
}

/**
 * Bounded persistent self-heal budget (inspired by claude-mem stale-spawn-recovery.ts: max 3/hour).
 */
export function consumeSelfHealBudget(taskId) {
  const now = Date.now();
  const data = readJsonSafe(SELFHEAL_FILE, { events: {} });
  const list = (data.events[taskId] || []).filter((ts) => now - ts < SELF_HEAL_WINDOW_MS);
  if (list.length >= SELF_HEAL_MAX_PER_HOUR) {
    data.events[taskId] = list;
    atomicWriteJson(SELFHEAL_FILE, data);
    return { allowed: false, used: list.length, max: SELF_HEAL_MAX_PER_HOUR };
  }
  list.push(now);
  data.events[taskId] = list;
  atomicWriteJson(SELFHEAL_FILE, data);
  return { allowed: true, used: list.length, max: SELF_HEAL_MAX_PER_HOUR };
}

/**
 * Persistent provider quota cooldown (window persisted on disk; probe claim stays in-memory only).
 */
const inMemoryProbeClaims = new Set();

export function setProviderCooldown(providerModel, durationMs, reason = 'RATE_LIMIT') {
  const data = readJsonSafe(COOLDOWN_FILE, { cooldowns: {} });
  data.cooldowns[providerModel] = {
    until: Date.now() + durationMs,
    untilIso: new Date(Date.now() + durationMs).toISOString(),
    reason,
    setAt: new Date().toISOString(),
  };
  atomicWriteJson(COOLDOWN_FILE, data);
}

export function isProviderInCooldown(providerModel) {
  const data = readJsonSafe(COOLDOWN_FILE, { cooldowns: {} });
  const entry = data.cooldowns[providerModel];
  if (!entry) return false;
  if (Date.now() >= entry.until) {
    delete data.cooldowns[providerModel];
    atomicWriteJson(COOLDOWN_FILE, data);
    inMemoryProbeClaims.delete(providerModel);
    return false;
  }
  return true;
}

export function generateResumePacket(task) {
  ensureStateDirs();
  const filePath = path.join(RESUME_DIR, `resume-${task.taskId.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`);
  const doneBlock = task.doneSteps.length
    ? task.doneSteps.map((s, i) => `${i + 1}. [DONE ${s.completedAt}] ${s.stepTitle}${s.verificationNote ? ` — ${s.verificationNote}` : ''}`).join('\n')
    : '- (Chưa có bước nào hoàn tất trước sự cố)';
  const pendingBlock = task.pendingSteps.length
    ? task.pendingSteps.map((s, i) => `${i + 1}. [PENDING] ${s}`).join('\n')
    : '- (Chưa liệt kê bước tiếp theo)';
  const invBlock = task.invariants.length
    ? task.invariants.map((inv) => `- ${inv}`).join('\n')
    : '- Tuân thủ AGENTS.md (1Company V2.7.0), không sửa test để làm xanh, không lộ secret.';

  const md = `# 1STUDIO CRASH-RECOVERY RESUME PACKET — \`${task.taskId}\`

> **Tự động khởi tạo bởi Watchdog sau sự cố mất điện / treo tiến trình lúc:** \`${new Date().toISOString()}\`
> **Mục tiêu:** Tiếp tục chính xác từ điểm đang làm dở — **KHÔNG lặp lại các bước đã xong, KHÔNG mất ngữ cảnh!**

## 1. Thông Tin Phiên & Vai Trò
- **Project:** \`${task.projectId}\` | **Workspace:** \`${task.workspaceDir}\`
- **Task:** ${task.title}
- **Vai trò phụ trách:** \`${task.roleId}\` | **Model đang gán:** \`${task.modelId}\`
- **Số lần phục hồi:** ${task.recoveryCount}

## 2. Việc ĐÃ LÀM XONG (Không Làm Lại!)
${doneBlock}

## 3. Việc ĐANG LÀM DỞ Ngay Trước Khi Ngắt (Tiếp Tục Tại Đây)
- **Current Step:** **${task.currentStep}**
- **Files đã chạm:** ${task.filesTouched.length ? task.filesTouched.join(', ') : '(chưa ghi nhận)'}
- **Heartbeat cuối:** \`${task.lastHeartbeatAt}\`

## 4. Việc SẼ LÀM TIẾP Theo Thứ Tự
${pendingBlock}

## 5. Luật Bất Biến Bắt Buộc Ghi Nhớ (Chống Context Drift)
${invBlock}
`;
  fs.writeFileSync(filePath, md, 'utf8');
  return filePath;
}

/**
 * Detect tasks abandoned by sudden power loss, BSOD, or frozen processes and build recovery packets.
 */
export function recoverInterruptedTasks({ staleMs = STALE_HEARTBEAT_MS } = {}) {
  const store = loadActiveTasks();
  const now = Date.now();
  const recovered = [];
  const haltedByBudget = [];

  for (const task of Object.values(store.tasks)) {
    if (task.status !== 'IN_PROGRESS') continue;
    const pidDead = !isPidAlive(task.ownerPid);
    const lastHb = Date.parse(task.lastHeartbeatAt || 0) || 0;
    const hbStale = now - lastHb > staleMs;

    if (!pidDead && !hbStale) continue;

    const reason = pidDead ? `OWNER_PID_DEAD(${task.ownerPid})` : `HEARTBEAT_STALE(${Math.round((now - lastHb) / 1000)}s)`;
    const budget = consumeSelfHealBudget(task.taskId);

    if (!budget.allowed) {
      task.status = 'NEEDS_HUMAN_CIRCUIT_OPEN';
      task.lastRecoveryReason = `${reason} — exceeded self-heal budget (${budget.used}/${budget.max}/hr)`;
      appendHistoryEvent({
        eventType: 'SELF_HEAL_CIRCUIT_OPEN',
        taskId: task.taskId,
        reason: task.lastRecoveryReason,
      });
      haltedByBudget.push(task);
      continue;
    }

    task.recoveryCount = (task.recoveryCount || 0) + 1;
    task.status = 'READY_TO_RESUME';
    task.lastRecoveryReason = reason;
    task.resumePacketPath = generateResumePacket(task);
    appendHistoryEvent({
      eventType: 'INTERRUPTED_BY_CRASH_RECOVERED',
      taskId: task.taskId,
      roleId: task.roleId,
      modelId: task.modelId,
      reason,
      resumePacketPath: task.resumePacketPath,
      recoveryCount: task.recoveryCount,
    });
    recovered.push(task);
  }

  if (recovered.length || haltedByBudget.length) {
    saveActiveTasks(store);
  }
  return { recovered, haltedByBudget, checkedAt: new Date().toISOString() };
}
