#!/usr/bin/env node
/**
 * 1STUDIO FilmOS SOP V3.0 — Unified Runtime & Governance CLI
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Commands:
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs status
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs validate-contracts
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs audit-pilots
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs corpus-summary [--corpus <path>]
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs sync-skills [--check|--sync]
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs validate-kb
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs kb-build [--db <path>]
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs kb-search --query "..." [--scope production|research|all] [--domain <d>]
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs daemon-reconcile
 *   node TOOLS/FilmOS/runtime/filmos-ctl.mjs run-tests
 *
 * Safety invariant: This CLI NEVER submits paid video generation, NEVER bypasses Money Gate,
 * and NEVER modifies main branch or deletes existing production artifacts.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { FILMOS_RUNTIME_VERSION, FILMOS_ENGINES } from './index.mjs';
import { CONTRACT_NAMES, loadV3SchemaBundle } from './contracts/index.mjs';
import { auditPilotEp01, auditBrunoV2Master, resolveStudioRoot } from './postprod/audit-pilots.mjs';
import { FlowBridgeAdapter } from './adapters/flow-adapter.mjs';
import { CapabilityRegistry } from './adapters/capability-registry.mjs';
import { loadAndJoinCorpus } from './learning/corpus-joiner.mjs';
import { scanRepositorySecurity } from './gates/repo-security-scan.mjs';
import { checkSkillDrift, syncSkillMirrors } from '../../film-knowledge/sync-skills.mjs';
import { validateKnowledgeBase } from '../../film-knowledge/validate-kb.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = resolveStudioRoot();

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[k] = true;
      } else {
        flags[k] = next;
        i += 1;
      }
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function defaultCorpusPath() {
  return process.env.FLOW_CORPUS_PATH
    ? path.resolve(process.env.FLOW_CORPUS_PATH)
    : path.join(STUDIO_ROOT, 'TOOLS', 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl');
}

async function cmdStatus() {
  const schemaBundle = loadV3SchemaBundle();
  const defsCount = Object.keys(schemaBundle.$defs || {}).length;
  const kbCheck = validateKnowledgeBase({ studioRoot: STUDIO_ROOT });
  const skillDrift = checkSkillDrift({ studioRoot: STUDIO_ROOT });
  const corpusPath = defaultCorpusPath();
  const corpusInfo = fs.existsSync(corpusPath)
    ? loadAndJoinCorpus(corpusPath)
    : { ok: true, missing: true, total_lines: 0 };
  const capReg = new CapabilityRegistry();
  const flowAdapter = new FlowBridgeAdapter({ dryRun: true });
  let flowHealth = { status: 'OFFLINE', reason: 'NOT_CHECKED' };
  try {
    flowHealth = await flowAdapter.health();
  } catch (err) {
    flowHealth = { status: 'OFFLINE', reason: err.message };
  }

  return {
    ok: kbCheck.ok && skillDrift.ok,
    runtime_version: FILMOS_RUNTIME_VERSION,
    studio_root: STUDIO_ROOT,
    engines_loaded: FILMOS_ENGINES.length,
    engines: FILMOS_ENGINES,
    contracts_v3_defs: defsCount,
    registered_providers: capReg.list().map((p) => `${p.provider_id}/${p.model_id}`),
    kb_validation: {
      ok: kbCheck.ok,
      errors: kbCheck.errors?.length || 0,
      counts: kbCheck.counts || {},
    },
    skill_sync: {
      ok: skillDrift.ok,
      status: skillDrift.status,
      drifted_count: skillDrift.drifted_count,
      missing_count: skillDrift.missing_count,
    },
    local_corpus: {
      path: path.relative(STUDIO_ROOT, corpusPath).replace(/\\/g, '/'),
      exists: fs.existsSync(corpusPath),
      total_lines: corpusInfo.parse?.total_lines ?? corpusInfo.total_lines ?? 0,
      total_generations: corpusInfo.summary?.total_generations ?? 0,
      total_verdicts: corpusInfo.summary?.total_verdicts ?? 0,
      quarantined_count: corpusInfo.summary?.quarantined_count ?? 0,
    },
    flow_bridge_health: {
      status: flowHealth.status,
      provider_id: flowHealth.provider_id || 'google-flow-veo31-extension',
      extension_connected: !!flowHealth.extension_connected,
      extension_version: flowHealth.bridge?.extensionState?.version || null,
      hold: flowHealth.hold || null,
    },
    paid_generation_default: 'BLOCKED_REQUIRES_MONEY_GATE_AND_HUMAN_PIN',
  };
}

function cmdValidateContracts() {
  const bundle = loadV3SchemaBundle();
  const defs = Object.keys(bundle.$defs || {});
  const missing = CONTRACT_NAMES.filter((name) => !defs.includes(name));
  return {
    ok: missing.length === 0,
    schema_title: bundle.title,
    expected_contracts: CONTRACT_NAMES.length,
    defined_contracts: defs.length,
    missing_contracts: missing,
    contracts: defs,
  };
}

function cmdAuditPilots() {
  const pilotEp01 = auditPilotEp01(STUDIO_ROOT);
  const brunoV2 = auditBrunoV2Master(STUDIO_ROOT);
  return {
    ok: (pilotEp01.v3_gate_verdict || pilotEp01.v3_gate_result?.verdict) === 'BLOCKED',
    audited_at: new Date().toISOString(),
    flow_pilot_ep01: pilotEp01,
    bruno_ep01_v2_master: brunoV2,
  };
}

function cmdCorpusSummary(flags) {
  const target = flags.corpus ? path.resolve(flags.corpus) : defaultCorpusPath();
  if (!fs.existsSync(target)) {
    return { ok: false, error: 'CORPUS_FILE_NOT_FOUND', path: target };
  }
  return loadAndJoinCorpus(target);
}

function cmdKbPython(subcmd, flags) {
  const pyScript = path.join(STUDIO_ROOT, 'TOOLS', 'film-knowledge', 'kb_index.py');
  const args = [pyScript, subcmd];
  if (flags.db) args.push('--db', path.resolve(flags.db));
  if (flags.query) args.push('--query', String(flags.query));
  if (flags.scope) args.push('--scope', String(flags.scope));
  if (flags.domain) args.push('--domain', String(flags.domain));
  if (flags.limit) args.push('--limit', String(flags.limit));
  const stdout = execFileSync('python', args, {
    cwd: STUDIO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
  });
  return JSON.parse(stdout);
}

/**
 * Read-only reconciliation hook for existing infra/studio-daemon/ watchdog.
 * Does NOT start a second daemon, NEVER submits paid renders, NEVER mutates canon.
 */
async function cmdDaemonReconcile() {
  const daemonStateDir = path.join(STUDIO_ROOT, 'infra', 'studio-daemon', 'state');
  const activeTasksFile = path.join(daemonStateDir, 'active_tasks.json');
  const activeTasks = fs.existsSync(activeTasksFile)
    ? JSON.parse(fs.readFileSync(activeTasksFile, 'utf8').replace(/^\uFEFF/, ''))
    : { tasks: {} };
  const kbCheck = validateKnowledgeBase({ studioRoot: STUDIO_ROOT });
  const skillDrift = checkSkillDrift({ studioRoot: STUDIO_ROOT });
  const capReg = new CapabilityRegistry();
  const now = new Date();
  const staleCapabilities = capReg
    .list()
    .filter((p) => p.expires_at && new Date(p.expires_at) < now)
    .map((p) => `${p.provider_id}/${p.model_id}`);

  const corpusPath = defaultCorpusPath();
  const corpus = fs.existsSync(corpusPath) ? loadAndJoinCorpus(corpusPath) : null;
  const interruptedCount =
    corpus?.summary?.generation_status_breakdown?.interrupted ??
    corpus?.summary?.interrupted_count ??
    0;

  return {
    ok: kbCheck.ok && skillDrift.ok && staleCapabilities.length === 0 && interruptedCount === 0,
    mode: 'READ_ONLY_RECONCILE',
    reconciled_at: now.toISOString(),
    studio_daemon_state_present: fs.existsSync(daemonStateDir),
    active_daemon_tasks: Object.keys(activeTasks.tasks || {}).length,
    kb_valid: kbCheck.ok,
    skill_mirrors_in_sync: skillDrift.ok,
    stale_capabilities: staleCapabilities,
    corpus_interrupted_unknown_submissions: interruptedCount,
    action_policy: 'NO_AUTO_PAID_RETRY — escalate unknown submissions and stale gates for Human Pin review',
  };
}

function cmdRunTests() {
  const suites = [
    path.join(STUDIO_ROOT, 'TOOLS', 'FilmOS', 'tests', 'sop_v3_t01_t25.test.mjs'),
    path.join(STUDIO_ROOT, 'TOOLS', 'FilmOS', 'tests', 'security_hardening.test.mjs'),
  ].filter((f) => fs.existsSync(f));
  if (!suites.length) {
    return { ok: false, error: 'TEST_SUITE_NOT_FOUND' };
  }
  const out = execFileSync(process.execPath, ['--test', ...suites], {
    cwd: STUDIO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 120000,
  });
  return { ok: true, output: out };
}

async function main() {
  const { pos, flags } = parseArgs(process.argv.slice(2));
  const cmd = pos[0] || 'status';
  let result;

  switch (cmd) {
    case 'status':
      result = await cmdStatus();
      break;
    case 'validate-contracts':
      result = cmdValidateContracts();
      break;
    case 'audit-pilots':
      result = cmdAuditPilots();
      break;
    case 'corpus-summary':
      result = cmdCorpusSummary(flags);
      break;
    case 'sync-skills':
      result = flags.sync
        ? syncSkillMirrors({ studioRoot: STUDIO_ROOT })
        : checkSkillDrift({ studioRoot: STUDIO_ROOT });
      break;
    case 'validate-kb':
      result = validateKnowledgeBase({ studioRoot: STUDIO_ROOT });
      break;
    case 'kb-build':
      result = cmdKbPython('build', flags);
      break;
    case 'kb-search':
      result = cmdKbPython('search', flags);
      break;
    case 'daemon-reconcile':
      result = await cmdDaemonReconcile();
      break;
    case 'security-scan':
      result = scanRepositorySecurity({ studioRoot: STUDIO_ROOT });
      break;
    case 'run-tests':
      result = cmdRunTests();
      if (result.output) process.stdout.write(result.output);
      process.exit(result.ok ? 0 : 1);
      return;
    default:
      console.error(`Unknown command: ${cmd}`);
      process.exit(2);
      return;
  }

  console.log(JSON.stringify(result, null, 2));
  if (result && result.ok === false) process.exit(1);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
  process.exit(1);
});
