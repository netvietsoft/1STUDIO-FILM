import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { atomicWriteJson, STATE_DIR } from './journal-store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CATALOG_FILE = path.join(STATE_DIR, 'llm-catalog.json');

const CLI_CANDIDATES = [
  { id: 'antigravity', cmd: 'agy', kind: 'ai_agent', label: 'Antigravity CLI' },
  { id: 'codex', cmd: 'codex', kind: 'ai_agent', label: 'OpenAI Codex CLI' },
  { id: 'claude', cmd: 'claude', kind: 'ai_agent', label: 'Claude Code CLI' },
  { id: 'gemini', cmd: 'gemini', kind: 'ai_agent', label: 'Gemini CLI' },
  { id: 'copilot', cmd: 'copilot', kind: 'ai_agent', label: 'GitHub Copilot CLI' },
  { id: 'aider', cmd: 'aider', kind: 'ai_agent', label: 'Aider CLI' },
  { id: 'opencode', cmd: 'opencode', kind: 'ai_agent', label: 'OpenCode CLI' },
  { id: 'ollama', cmd: 'ollama', kind: 'local_llm', label: 'Ollama Local Server' },
  { id: 'node', cmd: 'node', kind: 'runtime', label: 'Node.js' },
  { id: 'bun', cmd: 'bun', kind: 'runtime', label: 'Bun' },
  { id: 'python', cmd: 'python', kind: 'runtime', label: 'Python' },
  { id: 'git', cmd: 'git', kind: 'tool', label: 'Git' },
  { id: 'adb', cmd: 'adb', kind: 'mobile_qa', label: 'Android ADB' },
  { id: 'ffmpeg', cmd: 'ffmpeg', kind: 'media', label: 'FFmpeg' },
  { id: 'docker', cmd: 'docker', kind: 'devops', label: 'Docker' },
  { id: 'act', cmd: 'act', kind: 'devops', label: 'nektos/act Local CI' },
  { id: 'fastlane', cmd: 'fastlane', kind: 'devops', label: 'Fastlane Release' },
];

// Baseline models exposed through authenticated local Paseo/Antigravity & Codex providers (0 API keys)
const KNOWN_PROVIDER_MODELS = {
  antigravity: [
    { id: 'antigravity/gemini-4-neon', label: 'Gemini 4 Neon', tier: 'flagship', thinking: ['low', 'medium', 'high', 'xhigh'], strengths: ['orchestration', 'design', 'multimodal', 'long-context'] },
    { id: 'antigravity/gemini-4-carbon', label: 'Gemini 4 Carbon', tier: 'fast', thinking: ['low', 'medium', 'high'], strengths: ['summarization', 'fast-triage', 'low-cost'] },
    { id: 'antigravity/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', tier: 'reasoning', thinking: ['low', 'medium', 'high', 'xhigh'], strengths: ['deep-analysis', 'research'] },
    { id: 'antigravity/claude-opus-5-5', label: 'Claude Opus 5.5', tier: 'flagship', thinking: ['low', 'medium', 'high'], strengths: ['architecture', 'security-audit', 'adversary-review', 'complex-spec'] },
    { id: 'antigravity/claude-sonnet-5-5', label: 'Claude Sonnet 5.5', tier: 'balanced', thinking: ['low', 'medium', 'high'], strengths: ['coding', 'qa-debugging', 'ui-craft', 'fast-iteration'] },
    { id: 'antigravity/gemini-pro-orchestrator-neon', label: 'Orchestrator (Neon)', tier: 'orchestrator', thinking: [], strengths: ['multi-agent-routing'] },
  ],
  codex: [
    { id: 'codex/gpt-6.2-astra', label: 'GPT-6.2 Astra', tier: 'flagship', thinking: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], strengths: ['backend-engineering', 'hard-bugs', 'security', 'refactoring'] },
    { id: 'codex/gpt-6.2-sol', label: 'GPT-6.2 Sol', tier: 'balanced', thinking: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], strengths: ['frontend-coding', 'daily-engineering', 'fast-edits'] },
    { id: 'codex/gpt-6.1-terra', label: 'GPT-6.1 Terra', tier: 'balanced', thinking: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], strengths: ['coding'] },
    { id: 'codex/gpt-6-luna', label: 'GPT-6 Luna', tier: 'fast', thinking: ['low', 'medium', 'high', 'xhigh', 'max'], strengths: ['summarization', 'lint-fixes', 'fast-cheap'] },
  ],
};

function which(cmd) {
  try {
    const tool = process.platform === 'win32' ? 'where.exe' : 'which';
    const out = execFileSync(tool, [cmd], { encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] });
    const first = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    return first || null;
  } catch {
    return null;
  }
}

function detectNvidiaGpu() {
  try {
    const out = execFileSync(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,memory.free,temperature.gpu', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    if (!out) return { mode: 'MODE_A_CLOUD_CLI', gpus: [] };
    const gpus = out.split(/\r?\n/).filter(Boolean).map((line) => {
      const [name, totalMb, freeMb, tempC] = line.split(',').map((s) => s.trim());
      return { name, vramTotalMb: Number(totalMb) || 0, vramFreeMb: Number(freeMb) || 0, tempC: Number(tempC) || 0 };
    });
    const maxVram = Math.max(0, ...gpus.map((g) => g.vramTotalMb));
    return {
      mode: maxVram >= 8000 ? 'MODE_B_NVIDIA_GPU' : 'MODE_A_CLOUD_CLI',
      gpus,
    };
  } catch {
    return { mode: 'MODE_A_CLOUD_CLI', gpus: [] };
  }
}

async function probeJsonEndpoint(url, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function detectGlobalSkills() {
  const pluginRoots = [];
  const cfgPath = path.join(os.homedir(), '.gemini', 'config', 'plugins.json');
  try {
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      for (const e of cfg.entries || []) {
        if (e.path) pluginRoots.push(e.path);
      }
    }
  } catch { /* ignore */ }
  const found = [];
  for (const root of [...pluginRoots, path.join(os.homedir(), '.gemini', 'config', 'skills'), 'E:\\1studio\\.agents\\skills']) {
    if (!fs.existsSync(root)) continue;
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) found.push({ name: entry.name, root });
      }
    } catch { /* ignore */ }
  }
  return found;
}

export async function scanStudioEnvironment() {
  const detectedClis = CLI_CANDIDATES.map((c) => {
    const binPath = which(c.cmd);
    return { ...c, available: Boolean(binPath), path: binPath };
  });

  const cliMap = Object.fromEntries(detectedClis.map((c) => [c.id, c]));
  const models = [];

  for (const [providerId, list] of Object.entries(KNOWN_PROVIDER_MODELS)) {
    const cliReady = Boolean(cliMap[providerId]?.available);
    for (const m of list) {
      models.push({
        ...m,
        provider: providerId,
        available: cliReady,
        source: cliReady ? 'cli_authenticated_zero_api_key' : 'cli_not_installed',
      });
    }
  }

  // Live probe Ollama (127.0.0.1:11434) & LM Studio (127.0.0.1:1234)
  const ollama = await probeJsonEndpoint('http://127.0.0.1:11434/api/tags');
  if (ollama?.models?.length) {
    for (const om of ollama.models) {
      models.push({
        id: `ollama/${om.name}`,
        label: `Ollama: ${om.name}`,
        provider: 'ollama',
        tier: 'local',
        thinking: [],
        strengths: ['offline', 'zero-cost', 'privacy'],
        available: true,
        source: 'local_ollama_live',
      });
    }
  }

  const lmstudio = await probeJsonEndpoint('http://127.0.0.1:1234/v1/models');
  if (lmstudio?.data?.length) {
    for (const lm of lmstudio.data) {
      models.push({
        id: `lmstudio/${lm.id}`,
        label: `LM Studio: ${lm.id}`,
        provider: 'lmstudio',
        tier: 'local',
        thinking: [],
        strengths: ['offline', 'zero-cost', 'privacy'],
        available: true,
        source: 'local_lmstudio_live',
      });
    }
  }

  // Probe Chrome CDP Assisted Bridge (:9222) & ExtentionVideo Flow Bridge (:8765)
  const chromeCdp = await probeJsonEndpoint('http://127.0.0.1:9222/json/version');
  const flowBridge = await probeJsonEndpoint('http://127.0.0.1:8765/health');

  const hardware = detectNvidiaGpu();
  const catalog = {
    scannedAt: new Date().toISOString(),
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    cpuCount: os.cpus().length,
    totalRamGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    hardware,
    chromeCdpBridge: {
      url: 'http://127.0.0.1:9222',
      connected: Boolean(chromeCdp),
      browser: chromeCdp?.Browser || null,
    },
    flowExtensionBridge: {
      url: 'http://127.0.0.1:8765',
      toolPath: 'E:\\1studio\\TOOLS\\ExtentionVideo',
      filmosPath: 'E:\\1studio\\TOOLS\\FilmOS',
      connected: Boolean(flowBridge?.ok),
      extensionLastPoll: flowBridge?.extensionLastPoll || null,
      lastAck: flowBridge?.lastAck || null,
      corpusPath: flowBridge?.corpus?.path || null,
    },
    clis: detectedClis,
    availableAgentsCount: detectedClis.filter((c) => c.kind === 'ai_agent' && c.available).length,
    availableModelsCount: models.filter((m) => m.available).length,
    models,
    globalSkillsCount: detectGlobalSkills().length,
  };

  atomicWriteJson(CATALOG_FILE, catalog);
  return catalog;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const res = await scanStudioEnvironment();
  console.log(JSON.stringify({
    scannedAt: res.scannedAt,
    hardwareMode: res.hardware.mode,
    ramGb: res.totalRamGb,
    availableAgents: res.clis.filter((c) => c.kind === 'ai_agent' && c.available).map((c) => c.id),
    availableModelsCount: res.availableModelsCount,
    availableModels: res.models.filter((m) => m.available).map((m) => m.id),
    chromeCdpConnected: res.chromeCdpBridge.connected,
    globalSkillsCount: res.globalSkillsCount,
  }, null, 2));
}
