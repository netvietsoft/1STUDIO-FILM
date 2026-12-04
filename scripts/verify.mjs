#!/usr/bin/env node
/**
 * NextAI Workspace Verification Gate (Standard V2.1.2)
 * Chay kiem dinh toan dien khong phu thuoc Python hay npm packages:
 *  1. Xac minh du bo file canonical CORE + PRODUCT + RECONSTRUCTION + Design Gate
 *  2. Xac minh cu phap JSON & schema_version "2.1.2" trong .ai/, KE-HOACH-CEO/, PHAN-BIEN/
 *  3. Xac minh pham vi sach 100% (chi lam Phan mem & Tai dung Game/App; khong con nhanh video reup/social farm)
 *  4. Xac minh dong bo 100% giua .agents/skills/ va .claude/skills/
 *  5. Xac minh bootstrap_orchestrator.ps1 dung --kind worker (chong ERR-20261124-001) & khong hardcode path (ERR-20261124-004)
 *  6. Chay validate-project-memory.mjs (PROJECT_ERROR.md & ACQUIREMENTS.md)
 *  7. Chay nextai-tools.mjs self-test & scan-ads (chong ro ri Live AdMob key)
 *  8. Bao cao trung thuc suc khoe moi truong & thiet bi Samsung A50 (chong ERR-20261124-002)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateProjectMemory } from "./validate-project-memory.mjs";
import {
  WORKSPACE_ROOT,
  checkEnvironmentHealth,
  runSelfTest,
  scanDirectoryForLiveAds,
} from "./nextai-tools.mjs";

const __filename = fileURLToPath(import.meta.url);
const ROOT = WORKSPACE_ROOT;

const REQUIRED_FILES = [
  "README.md",
  "AGENTS.md",
  "PROJECT_ERROR.md",
  "ACQUIREMENTS.md",
  "CLAUDE.md",
  ".clinerules",
  ".gitignore",
  ".env.example",
  "goals.md",
  "Task.txt",
  "UPDATETODOS.md",
  "Tasksrequiring.md",
  "PROJECT_MEMORY.md",
  "TASK_LOG.md",
  "KHOI_DONG_ORCHESTRATOR.bat",
  "HUONG_DAN_TICH_HOP_ORCHESTRATOR.md",
  "DAC_TA_SU_DUNG_TU_A_DEN_Z.md",
  "Docs/rules.md",
  "Docs/CAU_TRUC_THU_MUC.md",
  "Docs/Architecture/overview.md",
  "Docs/Agents/README.md",
  "Docs/Agents/designer.md",
  "Docs/Agents/adversary-auditor.md",
  "Docs/Workflows/development.md",
  "Docs/Workflows/design.md",
  "Docs/Workflows/reconstruction.md",
  "Docs/Workflows/benchmarking.md",
  "Docs/Contracts/CMS_MINIMUM_STANDARD.md",
  "Docs/Design/DESIGN_SYSTEM.md",
  "Docs/Reconstruction/overview.md",
  "Docs/Changelog/CHANGELOG.md",
  ".ai/project.yaml",
  ".ai/agents.yaml",
  ".ai/state.json",
  ".ai/locks.json",
  ".ai/reconstruction/ledger.json",
  ".agents/rules/workspace-standard.md",
  ".agents/rules/design-gate.md",
  ".agents/agents/ui-designer/agent.md",
  "PHAN-BIEN/README_QUY_TRINH_PHAN_BIEN.md",
  "PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json",
  "PHAN-BIEN/SO-CAI-DOI-KHANG/AUDIT_SUMMARY.md",
  "KE-HOACH-CEO/ESCALATION_CHO_CHU_TICH.json",
  "SOURCE/nextai_web_game_portal.html",
  "scripts/bootstrap_orchestrator.ps1",
  "scripts/1company-orchestrate.mjs",
  "scripts/nextai-tools.mjs",
  "scripts/validate-project-memory.mjs",
  "scripts/verify.mjs",
];

const FORBIDDEN_LEGACY_FILES = [
  "yeu_cau.txt",
  "DO_SMART_THINGS.bat",
  "TRUNG_TAM_CHI_HUY_1COMPANY.html",
  "CONTEXT-WIKI",
  "SOURCE/scripts/one_company_34_agents_runner.py",
  "SOURCE/scripts/nextai_automation_tools.py",
  ".agents/skills/content-monetization-factory",
  ".claude/skills/content-monetization-factory",
];

const FORBIDDEN_SCOPE_TOKENS = [
  "yt-dlp",
  "facebook_reels",
  "youtube_shorts",
  "anti_copyright_ffmpeg",
  "content-monetization-factory",
  "one_company_34_agents_runner",
];

function collectJsonFiles(dirRel, out = []) {
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return out;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const full = path.join(abs, entry.name);
    if (entry.isDirectory()) collectJsonFiles(path.join(dirRel, entry.name), out);
    else if (entry.name.endsWith(".json")) out.push(full);
  }
  return out;
}

function collectSkillFiles(baseRel) {
  const abs = path.join(ROOT, baseRel);
  const map = new Map();
  if (!fs.existsSync(abs)) return map;
  for (const dir of fs.readdirSync(abs, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const skillPath = path.join(abs, dir.name, "SKILL.md");
    if (fs.existsSync(skillPath)) {
      map.set(dir.name, fs.readFileSync(skillPath, "utf8"));
    }
  }
  return map;
}

async function runVerification() {
  const failures = [];
  const passed = [];

  // 1. Required canonical files
  const missing = REQUIRED_FILES.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  if (missing.length > 0) failures.push(`Missing canonical files: ${missing.join(", ")}`);
  else passed.push(`Canonical files present (${REQUIRED_FILES.length}/${REQUIRED_FILES.length})`);

  // 2. Forbidden legacy video-farm files removed
  const leftover = FORBIDDEN_LEGACY_FILES.filter((rel) => fs.existsSync(path.join(ROOT, rel)));
  if (leftover.length > 0) failures.push(`Legacy video-farm artifacts still present: ${leftover.join(", ")}`);
  else passed.push("Legacy video-farm / 34-agent files completely removed");

  // 3. JSON validity & schema_version check
  const jsonFiles = [
    ...collectJsonFiles(".ai"),
    ...collectJsonFiles("KE-HOACH-CEO"),
    ...collectJsonFiles("PHAN-BIEN"),
  ];
  let jsonOk = true;
  for (const jf of jsonFiles) {
    const rel = path.relative(ROOT, jf).replace(/\\/g, "/");
    try {
      const parsed = JSON.parse(fs.readFileSync(jf, "utf8"));
      const isSchema = rel.startsWith(".ai/schemas/");
      if (!isSchema && parsed.schema_version !== "2.1.2") {
        failures.push(`${rel}: expected schema_version "2.1.2", got "${parsed.schema_version}"`);
        jsonOk = false;
      }
    } catch (e) {
      failures.push(`${rel}: invalid JSON (${e.message})`);
      jsonOk = false;
    }
  }
  if (jsonOk) passed.push(`All ${jsonFiles.length} governance JSON & schema files valid (v2.1.2)`);

  // 4. Scope purity check in active rules/skills/scripts/docs
  const scopeScanTargets = [
    "README.md",
    "AGENTS.md",
    "CLAUDE.md",
    ".clinerules",
    "goals.md",
    "Docs/rules.md",
    "Docs/Architecture/overview.md",
    "Docs/Workflows/development.md",
    "Docs/Workflows/design.md",
    "Docs/Workflows/reconstruction.md",
    ".ai/project.yaml",
    ".ai/agents.yaml",
    "scripts/bootstrap_orchestrator.ps1",
    "SOURCE/nextai_web_game_portal.html",
  ];
  let scopeClean = true;
  for (const rel of scopeScanTargets) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, "utf8").toLowerCase();
    for (const token of FORBIDDEN_SCOPE_TOKENS) {
      if (text.includes(token)) {
        failures.push(`Scope pollution: "${token}" found in ${rel}`);
        scopeClean = false;
      }
    }
  }
  if (scopeClean) passed.push("Scope purity verified (100% Software & Game/App Reconstruction)");

  // 5. Skill adapter sync (.agents/skills == .claude/skills)
  const agentSkills = collectSkillFiles(".agents/skills");
  const claudeSkills = collectSkillFiles(".claude/skills");
  let skillsOk = true;
  if (agentSkills.size === 0) {
    failures.push("No skills found in .agents/skills/");
    skillsOk = false;
  }
  for (const [name, content] of agentSkills.entries()) {
    if (!claudeSkills.has(name)) {
      failures.push(`Skill "${name}" missing in .claude/skills/`);
      skillsOk = false;
    } else if (claudeSkills.get(name) !== content) {
      failures.push(`Skill "${name}" differs between .agents/skills/ and .claude/skills/`);
      skillsOk = false;
    }
  }
  for (const name of claudeSkills.keys()) {
    if (!agentSkills.has(name)) {
      failures.push(`Extra skill "${name}" in .claude/skills/ not in .agents/skills/`);
      skillsOk = false;
    }
  }
  if (skillsOk) passed.push(`Skills synchronized (.agents/skills == .claude/skills: ${[...agentSkills.keys()].join(", ")})`);

  // 6. Regression guardrails: ERR-20261124-001 (Cron --kind worker) & ERR-20261124-004 (no hardcoded paths)
  const bootstrapPath = path.join(ROOT, "scripts/bootstrap_orchestrator.ps1");
  if (fs.existsSync(bootstrapPath)) {
    const bs = fs.readFileSync(bootstrapPath, "utf8");
    if (/--kind\s+orchestrator/i.test(bs)) {
      failures.push("ERR-20261124-001 regression: scripts/bootstrap_orchestrator.ps1 still uses --kind orchestrator");
    } else if (!/--kind\s+worker/i.test(bs)) {
      failures.push("scripts/bootstrap_orchestrator.ps1 must set --kind worker for automations");
    } else {
      passed.push("ERR-20261124-001 guardrail PASS: Automations configured with --kind worker");
    }
  }

  const hardcodedCheckFiles = [
    "KHOI_DONG_ORCHESTRATOR.bat",
    "scripts/bootstrap_orchestrator.ps1",
    "scripts/nextai-tools.mjs",
    "scripts/validate-project-memory.mjs",
  ];
  let pathsClean = true;
  for (const rel of hardcodedCheckFiles) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, "utf8");
    if (/E:\\1COMPANY\\VAN-HANH|PC\.DESKTOP-81LIH38/i.test(text)) {
      failures.push(`ERR-20261124-004 regression: hardcoded legacy path found in ${rel}`);
      pathsClean = false;
    }
  }
  if (pathsClean) passed.push("ERR-20261124-004 guardrail PASS: Zero hardcoded legacy paths in scripts/launchers");

  // 7. Project Memory validation
  const mem = validateProjectMemory(ROOT);
  if (mem.status !== "PASS") {
    failures.push(...mem.errors.map((e) => `Memory validation: ${e}`));
  } else {
    passed.push(`Project Memory valid (${mem.project_errors_count} ERR entries, ${mem.acquirements_count} ACQ entries)`);
  }

  // 8. Live AdMob key scan & Toolkit self-test
  const liveAdFindings = scanDirectoryForLiveAds(ROOT);
  if (liveAdFindings.length > 0) {
    failures.push(...liveAdFindings.map((f) => `ERR-20261124-003 Live AdMob ID: ${f.file}:${f.line} (${f.match})`));
  } else {
    passed.push("ERR-20261124-003 guardrail PASS: 0 live AdMob keys in workspace");
  }

  try {
    const selfTestRes = await runSelfTest();
    passed.push(`nextai-tools self-test PASS (dynamic free Backend port: :${selfTestRes.free_port_verified})`);
  } catch (e) {
    failures.push(`nextai-tools self-test FAILED: ${e.message}`);
  }

  // 9. Honest real-environment health check (ERR-20261124-002)
  const envHealth = await checkEnvironmentHealth();
  const missingRequired = envHealth.checks.filter((c) => c.required && c.status !== "HEALTHY");
  if (missingRequired.length > 0) {
    failures.push(...missingRequired.map((c) => `Required tool unhealthy: ${c.tool} -> ${c.status} (${c.detail})`));
  } else {
    passed.push("Required toolchain healthy (git, node, ao, adb, dynamic port scanner)");
  }

  const summary = {
    verified_at: new Date().toISOString(),
    workspace_root: ROOT,
    overall_status: failures.length === 0 ? "PASS" : "FAIL",
    passed_count: passed.length,
    failed_count: failures.length,
    passed,
    failures,
    environment_health: envHealth.checks,
  };

  console.log(JSON.stringify(summary, null, 2));
  if (failures.length > 0) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runVerification().catch((err) => {
    console.error(`[VERIFY ERROR] ${err.message}`);
    process.exit(1);
  });
}
