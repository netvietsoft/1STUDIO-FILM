import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readJsonSafe,
  atomicWriteJson,
  loadActiveTasks,
  startOrUpdateTask,
  recordStepDone,
  completeTask,
  recoverInterruptedTasks,
  readRecentHistory,
} from './journal-store.mjs';
import { scanStudioEnvironment } from './scan-llms-and-agents.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROLES_FILE = path.join(__dirname, 'studio-roles.config.json');

const [, , cmd, ...args] = process.argv;

switch (cmd) {
  case 'scan': {
    const cat = await scanStudioEnvironment();
    console.log(JSON.stringify({
      scannedAt: cat.scannedAt,
      hardwareMode: cat.hardware.mode,
      ramGb: cat.totalRamGb,
      agents: cat.clis.filter((c) => c.kind === 'ai_agent' && c.available).map((c) => `${c.id} (${c.path})`),
      models: cat.models.filter((m) => m.available).map((m) => `${m.id} [${m.tier}]`),
      chromeCdpConnected: cat.chromeCdpBridge.connected,
      globalSkillsCount: cat.globalSkillsCount,
    }, null, 2));
    break;
  }
  case 'roles': {
    const cfg = readJsonSafe(ROLES_FILE, { roles: [] });
    for (const r of cfg.roles) {
      console.log(`${r.station.padEnd(10)} | ${r.id.padEnd(24)} | primary=${r.primaryModel} (${r.thinking}) | fallback=${r.fallbackModel}`);
    }
    break;
  }
  case 'set-model': {
    const [roleId, primaryModel, thinking, fallbackModel] = args;
    if (!roleId || !primaryModel) {
      console.error('Usage: node studio-ctl.mjs set-model <roleId> <provider/model> [thinking] [fallbackModel]');
      process.exit(1);
    }
    const cfg = readJsonSafe(ROLES_FILE, { roles: [] });
    const role = cfg.roles.find((r) => r.id === roleId);
    if (!role) {
      console.error(`Role not found: ${roleId}`);
      process.exit(1);
    }
    role.primaryModel = primaryModel;
    if (thinking) role.thinking = thinking;
    if (fallbackModel) role.fallbackModel = fallbackModel;
    atomicWriteJson(ROLES_FILE, cfg);
    console.log(`Updated ${roleId}: primary=${role.primaryModel} (${role.thinking}), fallback=${role.fallbackModel}`);
    break;
  }
  case 'recover': {
    const res = recoverInterruptedTasks();
    console.log(JSON.stringify(res, null, 2));
    break;
  }
  case 'journal': {
    console.log(JSON.stringify({ active: loadActiveTasks(), recent: readRecentHistory(20) }, null, 2));
    break;
  }
  case 'self-test': {
    // End-to-end crash-recovery verification test using a synthetic dead PID (999999)
    const testId = 'SELFTEST-CRASH-RECOVERY';
    startOrUpdateTask({
      taskId: testId,
      projectId: '1studio-verify',
      title: 'Simulate sudden power-loss mid-task',
      roleId: 'backend-cms-devops',
      modelId: 'codex/gpt-6.2-astra',
      currentStep: 'Implementing HLS .m3u8 endpoint',
      pendingSteps: ['Add Cloudflare R2 signing', 'Run Playwright E2E'],
      invariants: ['Zero secrets in logs', 'Bind strictly 127.0.0.1 for local daemons'],
      ownerPid: 999999, // guaranteed dead PID simulating sudden reboot
    });
    recordStepDone(testId, {
      stepTitle: 'Created 29 SQLite WAL tables',
      filesTouched: ['apps/server/src/db/schema.ts'],
      verificationNote: 'PRAGMA integrity_check = ok',
      nextStep: 'Implementing HLS .m3u8 endpoint',
    });
    // Force dead PID again after recordStepDone updated ownerPid to current process
    const store = loadActiveTasks();
    store.tasks[testId].ownerPid = 999999;
    atomicWriteJson(path.join(__dirname, 'state', 'active_tasks.json'), store);

    const rec = recoverInterruptedTasks();
    const hit = rec.recovered.find((t) => t.taskId === testId);
    if (!hit || !hit.resumePacketPath) {
      console.error('SELF-TEST FAILED: crash recovery did not detect dead PID task');
      process.exit(1);
    }
    completeTask(testId, 'Verified boot crash recovery & resume packet generation cleanly.');
    console.log(JSON.stringify({
      selfTest: 'PASS',
      detectedReason: hit.lastRecoveryReason,
      resumePacketPath: hit.resumePacketPath,
      doneStepsPreserved: hit.doneSteps.length,
      currentStepPreserved: hit.currentStep,
    }, null, 2));
    break;
  }
  default:
    console.log('Commands: scan | roles | set-model <role> <model> [thinking] [fallback] | recover | journal | self-test');
}
