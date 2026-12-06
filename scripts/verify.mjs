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
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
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

function parseCliProfile(argv) {
  let profile = "default";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--profile" && argv[i + 1]) {
      profile = String(argv[++i]).trim().toLowerCase();
    } else if (arg.startsWith("--profile=")) {
      profile = String(arg.slice("--profile=".length)).trim().toLowerCase();
    }
  }
  return profile;
}

function probeBinary(candidates, args) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const proc = spawnSync(candidate, args, {
      encoding: "utf8",
      timeout: 6000,
      windowsHide: true,
      shell: process.platform === "win32" && !path.isAbsolute(candidate),
    });
    if (!proc.error && proc.status === 0) {
      const firstLine = (proc.stdout || proc.stderr || "").trim().split(/\r?\n/)[0] || "OK";
      return { ok: true, command: candidate, detail: firstLine.slice(0, 140) };
    }
  }
  return { ok: false, command: null, detail: `Not found in candidates: ${candidates.filter(Boolean).join(", ")}` };
}

function probePythonSqlite(migrationSqlPath) {
  const candidates = process.platform === "win32"
    ? [process.env.PYTHON_PATH, "python", "python3", "py"]
    : [process.env.PYTHON_PATH, "python3", "python"];

  const script = [
    "import sqlite3, json, sys",
    "sql_path = sys.argv[1] if len(sys.argv) > 1 else ''",
    "conn = sqlite3.connect(':memory:')",
    "conn.execute('PRAGMA foreign_keys = ON')",
    "tables = 0",
    "if sql_path:",
    "  with open(sql_path, 'r', encoding='utf-8') as f: conn.executescript(f.read())",
    "  tables = conn.execute(\"SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'\").fetchone()[0]",
    "print(json.dumps({'python': sys.version.split()[0], 'sqlite_version': sqlite3.sqlite_version, 'tables_loaded': tables}))",
  ].join("\n");

  for (const bin of candidates) {
    if (!bin) continue;
    const baseArgs = bin === "py" ? ["-3", "-c", script] : ["-c", script];
    if (migrationSqlPath) baseArgs.push(migrationSqlPath);
    const proc = spawnSync(bin, baseArgs, {
      encoding: "utf8",
      timeout: 8000,
      windowsHide: true,
    });
    if (!proc.error && proc.status === 0) {
      try {
        const parsed = JSON.parse((proc.stdout || "").trim());
        return { ok: true, command: bin, ...parsed };
      } catch (e) {
        return { ok: false, command: bin, detail: `JSON parse error: ${e.message}` };
      }
    }
  }
  return { ok: false, command: null, detail: "Python 3 with sqlite3 module not available" };
}

async function runFilmProfileVerification() {
  const failures = [];
  const passed = [];
  const toolchain = {};

  // 1. Node.js 20+ check
  const nodeVersion = process.versions.node;
  const nodeMajor = Number(nodeVersion.split(".")[0]);
  toolchain.node = { version: `v${nodeVersion}`, ok: nodeMajor >= 20 };
  if (nodeMajor >= 20) {
    passed.push(`Node.js runtime healthy (v${nodeVersion} >= v20.0.0)`);
  } else {
    failures.push(`Node.js v20+ required for FILM profile, found v${nodeVersion}`);
  }

  // 2. FFmpeg & FFprobe availability (OPS-04 — portable env/PATH discovery, zero hardcoded repo paths)
  const ffmpegCandidates = [
    process.env.FFMPEG_PATH,
    process.env.FFMPEG_BIN_DIR ? path.join(process.env.FFMPEG_BIN_DIR, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg") : null,
    "ffmpeg",
  ];
  const ffprobeCandidates = [
    process.env.FFPROBE_PATH,
    process.env.FFMPEG_BIN_DIR ? path.join(process.env.FFMPEG_BIN_DIR, process.platform === "win32" ? "ffprobe.exe" : "ffprobe") : null,
    "ffprobe",
  ];
  const ffmpegRes = probeBinary(ffmpegCandidates, ["-version"]);
  const ffprobeRes = probeBinary(ffprobeCandidates, ["-version"]);
  toolchain.ffmpeg = ffmpegRes;
  toolchain.ffprobe = ffprobeRes;
  if (ffmpegRes.ok) passed.push(`FFmpeg available (${ffmpegRes.detail})`);
  else failures.push(`FFmpeg unavailable: ${ffmpegRes.detail}`);
  if (ffprobeRes.ok) passed.push(`FFprobe available (${ffprobeRes.detail})`);
  else failures.push(`FFprobe unavailable: ${ffprobeRes.detail}`);

  // 3. Python 3 sqlite3 + Authoritative 001_runtime.sql migration load test
  const migrationRel = "TOOLS/film-core/migrations/001_runtime.sql";
  const migrationAbs = path.join(ROOT, migrationRel);
  const hasMigration = fs.existsSync(migrationAbs);
  const pyRes = probePythonSqlite(hasMigration ? migrationAbs : "");
  toolchain.python_sqlite3 = pyRes;
  if (!hasMigration) {
    failures.push(`Missing authoritative SQLite migration: ${migrationRel}`);
  } else if (!pyRes.ok) {
    failures.push(`Python 3 sqlite3 unavailable or migration failed: ${pyRes.detail}`);
  } else if (pyRes.tables_loaded < 22) {
    failures.push(`SQLite migration loaded only ${pyRes.tables_loaded} tables (expected >= 22)`);
  } else {
    passed.push(`Python ${pyRes.python} + SQLite ${pyRes.sqlite_version} healthy (${migrationRel} loaded ${pyRes.tables_loaded} tables cleanly)`);
  }

  // 4. FilmOS V3.0 & film-core V3.1 Contract Schemas
  const v30SchemaRel = "TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json";
  const v30SchemaAbs = path.join(ROOT, v30SchemaRel);
  if (!fs.existsSync(v30SchemaAbs)) {
    failures.push(`Missing FilmOS V3.0 contract schema: ${v30SchemaRel}`);
  } else {
    try {
      const v30 = JSON.parse(fs.readFileSync(v30SchemaAbs, "utf8").replace(/^\uFEFF/, ""));
      const defCount = Object.keys(v30.$defs || {}).length;
      if (defCount < 24) {
        failures.push(`${v30SchemaRel}: expected >= 24 $defs, got ${defCount}`);
      } else {
        passed.push(`FilmOS V3.0 contracts schema valid (${defCount} $defs, v${v30.version || "3.0.0"})`);
      }
    } catch (e) {
      failures.push(`${v30SchemaRel}: invalid JSON (${e.message})`);
    }
  }

  const filmCoreSchemas = [
    "runtime.schema.json",
    "qa-result.v1.schema.json",
    "release-manifest.v1.schema.json",
    "episode-v1.schema.json",
    "take-v1.schema.json",
    "edl-v1.schema.json",
    "artifact-v1.schema.json",
    "world-state-v1.schema.json",
  ];
  let filmCoreSchemasOk = true;
  for (const schemaFile of filmCoreSchemas) {
    const abs = path.join(ROOT, "TOOLS", "film-core", "contracts", schemaFile);
    if (!fs.existsSync(abs)) {
      failures.push(`Missing film-core V3.1 schema: TOOLS/film-core/contracts/${schemaFile}`);
      filmCoreSchemasOk = false;
      continue;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(abs, "utf8").replace(/^\uFEFF/, ""));
      if (!parsed.$schema || !String(parsed.$schema).includes("draft-07")) {
        failures.push(`TOOLS/film-core/contracts/${schemaFile}: missing draft-07 $schema declaration`);
        filmCoreSchemasOk = false;
      }
    } catch (e) {
      failures.push(`TOOLS/film-core/contracts/${schemaFile}: invalid JSON (${e.message})`);
      filmCoreSchemasOk = false;
    }
  }
  const filmCoreIndexAbs = path.join(ROOT, "TOOLS", "film-core", "contracts", "index.mjs");
  if (!fs.existsSync(filmCoreIndexAbs)) {
    failures.push("Missing TOOLS/film-core/contracts/index.mjs");
    filmCoreSchemasOk = false;
  } else {
    try {
      const fc = await import(pathToFileURL(filmCoreIndexAbs).href);
      const placeholderProbe = fc.validateV31Contract("qa-result.v1", {
        run_id: "probe",
        episode_id: "EP01",
        shot_id: "SHOT_005",
        take_id: "take_1",
        check_id: "semantic.character_count",
        execution_status: "COMPLETED",
        verdict: "FAIL",
        applicability: true,
        reason_codes: ["CHARACTER_COUNT_EXCEEDED"],
        severity: "critical",
        evidence: [{ artifact_id: "<frame-id>", sha256: "<computed-sha256>" }],
        detector_name: "probe",
        detector_version: "1.0.0",
        policy_version: "pilot-v1",
        policy_hash: "a".repeat(64),
        started_at: "2026-12-06T00:00:00Z",
        finished_at: "2026-12-06T00:00:01Z",
        actor_type: "service",
        actor_id: "verify-probe",
      });
      if (placeholderProbe.ok) {
        failures.push("TOOLS/film-core/contracts/index.mjs failed placeholder rejection check");
        filmCoreSchemasOk = false;
      }
      if (!Array.isArray(fc.RUNTIME_ERROR_CODES) || fc.RUNTIME_ERROR_CODES.length !== 14) {
        failures.push(`Expected 14 RUNTIME_ERROR_CODES, got ${fc.RUNTIME_ERROR_CODES?.length}`);
        filmCoreSchemasOk = false;
      }
      if (fc.exitCodeForVerdict("PASS") !== 0 || fc.exitCodeForVerdict("FAIL") !== 2 || fc.exitCodeForVerdict("REVIEW") !== 3 || fc.exitCodeForVerdict("BLOCKED") !== 4) {
        failures.push("exitCodeForVerdict contract mismatch (expected PASS=0, FAIL=2, REVIEW=3, BLOCKED=4)");
        filmCoreSchemasOk = false;
      }
    } catch (e) {
      failures.push(`Failed loading TOOLS/film-core/contracts/index.mjs: ${e.message}`);
      filmCoreSchemasOk = false;
    }
  }
  if (filmCoreSchemasOk) {
    passed.push(`Film-Core V3.1 contracts valid (${filmCoreSchemas.length}/8 draft-07 schemas + index.mjs helper verified)`);
  }

  // 5. Required Film Runtime & Bridge entrypoints + writable storage check (OPS-04)
  const requiredFilmRuntime = [
    "TOOLS/preprod-gate.cjs",
    "TOOLS/flow-ctl.mjs",
    "TOOLS/ExtentionVideo/bridge/flow-bridge.js",
  ];
  const missingFilmFiles = requiredFilmRuntime.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  if (missingFilmFiles.length > 0) {
    failures.push(`Missing Film runtime/bridge files: ${missingFilmFiles.join(", ")}`);
  } else {
    passed.push(`Film runtime & bridge entrypoints present (${requiredFilmRuntime.length}/${requiredFilmRuntime.length})`);
  }

  const storageCheckDir = process.env.FILM_STORAGE_DIR ? path.resolve(process.env.FILM_STORAGE_DIR) : os.tmpdir();
  try {
    fs.mkdirSync(storageCheckDir, { recursive: true });
    const probeFile = path.join(storageCheckDir, `.1studio_film_verify_${process.pid}_${Date.now()}.tmp`);
    fs.writeFileSync(probeFile, "ok", "utf8");
    fs.unlinkSync(probeFile);
    toolchain.storage = { ok: true, dir: storageCheckDir };
    passed.push(`Local storage writable (${storageCheckDir})`);
  } catch (e) {
    toolchain.storage = { ok: false, dir: storageCheckDir, detail: e.message };
    failures.push(`Local storage not writable (${storageCheckDir}): ${e.message}`);
  }

  // 6. Canonical Film KB Validator
  const kbValidatorAbs = path.join(ROOT, "TOOLS", "film-knowledge", "validate-kb.mjs");
  if (!fs.existsSync(kbValidatorAbs)) {
    failures.push("Missing TOOLS/film-knowledge/validate-kb.mjs");
  } else {
    try {
      const { validateKnowledgeBase } = await import(pathToFileURL(kbValidatorAbs).href);
      const kbRes = validateKnowledgeBase({ kbDir: path.join(ROOT, "PROJECTS", "ai-film-knowledge-base") });
      if (!kbRes.ok) {
        failures.push(`KB validation FAILED (${kbRes.error_count} errors): ${kbRes.errors.slice(0, 3).map((e) => e.code).join(", ")}`);
      } else {
        passed.push(`Canonical Film KB valid (sources=${kbRes.counts.sources}, claims=${kbRes.counts.claims}, rules=${kbRes.counts.rules}, crosswalk=${kbRes.counts.crosswalk}, 0 errors)`);
      }
    } catch (e) {
      failures.push(`KB validator execution error: ${e.message}`);
    }
  }

  // 7. Skill Mirror Sync (.agents/skills == .claude/skills + KB references SHA-256)
  const syncSkillsAbs = path.join(ROOT, "TOOLS", "film-knowledge", "sync-skills.mjs");
  if (!fs.existsSync(syncSkillsAbs)) {
    failures.push("Missing TOOLS/film-knowledge/sync-skills.mjs");
  } else {
    try {
      const { checkSkillDrift } = await import(pathToFileURL(syncSkillsAbs).href);
      const syncRes = checkSkillDrift({ studioRoot: ROOT });
      if (!syncRes.ok) {
        failures.push(`Film KB/Skill mirror drift detected (drifted=${syncRes.drifted_count}, missing=${syncRes.missing_count})`);
      } else {
        passed.push(`Film KB & Skill mirrors IN_SYNC (canonical=${syncRes.canonical_files_count}, checks=${syncRes.mirror_checks_count}, 0 drift)`);
      }
    } catch (e) {
      failures.push(`Skill sync check error: ${e.message}`);
    }
  }

  // 8. Project Memory validation (PROJECT_ERROR.md & ACQUIREMENTS.md)
  const mem = validateProjectMemory(ROOT);
  if (mem.status !== "PASS") {
    failures.push(...mem.errors.map((e) => `Memory validation: ${e}`));
  } else {
    passed.push(`Project Memory valid (${mem.project_errors_count} ERR entries, ${mem.acquirements_count} ACQ entries)`);
  }

  // 9. Repo-Wide Security Scan (0 CRITICAL leaks, 0 tracked cookies/SQLite files)
  const secScannerAbs = path.join(ROOT, "TOOLS", "FilmOS", "runtime", "gates", "repo-security-scan.mjs");
  if (!fs.existsSync(secScannerAbs)) {
    failures.push("Missing TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs");
  } else {
    try {
      const { scanRepositorySecurity } = await import(pathToFileURL(secScannerAbs).href);
      const secRes = scanRepositorySecurity({ studioRoot: ROOT });
      if (!secRes.ok || secRes.critical_count > 0) {
        failures.push(
          `Repo security scan FAILED: critical=${secRes.critical_count}, tracked_cookies=${secRes.git_tracking_hygiene.tracked_cookie_files.length}, tracked_sqlite=${secRes.git_tracking_hygiene.tracked_sqlite_files.length}`
        );
      } else {
        passed.push(`Repo security scan PASS (0 CRITICAL leaks across ${secRes.text_files_scanned} tracked text files; 0 tracked cookies/SQLite; ${secRes.high_count} non-blocking HIGH advisory items)`);
      }
    } catch (e) {
      failures.push(`Repo security scan execution error: ${e.message}`);
    }
  }

  const summary = {
    profile: "film",
    verified_at: new Date().toISOString(),
    workspace_root: ROOT,
    overall_status: failures.length === 0 ? "PASS" : "FAIL",
    passed_count: passed.length,
    failed_count: failures.length,
    passed,
    failures,
    toolchain,
    skipped_non_film_checks: [
      { check: "ao", reason: "profile=film (OPS-04): Android/Software orchestrator CLI not required for Film production gate" },
      { check: "adb", reason: "profile=film (OPS-04): Android ADB not required when episode does not target Android" },
      { check: "android_sdk", reason: "profile=film (OPS-04): Android SDK not required for Film profile" },
    ],
  };

  console.log(JSON.stringify(summary, null, 2));
  if (failures.length > 0) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const cliProfile = parseCliProfile(process.argv.slice(2));
  let runner;
  if (cliProfile === "default" || cliProfile === "software" || cliProfile === "reconstruction") {
    runner = runVerification;
  } else if (cliProfile === "film" || cliProfile === "film_production") {
    runner = runFilmProfileVerification;
  } else {
    console.error(`[VERIFY ERROR] Unknown --profile "${cliProfile}". Supported profiles: default, software, film`);
    process.exit(1);
  }
  runner().catch((err) => {
    console.error(`[VERIFY ERROR] ${err.message}`);
    process.exit(1);
  });
}
