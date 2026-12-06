#!/usr/bin/env node
/**
 * 1STUDIO Film Knowledge Factory — Canonical Skill & KB Mirror Sync / Drift Checker
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Canonical Sources of Truth:
 *   1. PROJECTS/ai-film-knowledge-base/01_..09_*.md  -> mirrored into
 *      .agents/skills/ai-film-director-1studio/references/ AND
 *      .claude/skills/ai-film-director-1studio/references/
 *   2. .agents/skills/ai-film-director-1studio/{SKILL.md, assets/*, skill-only references/*}
 *      -> mirrored into .claude/skills/ai-film-director-1studio/
 *      (and optional global plugin dir via --global-plugin or env GLOBAL_SKILL_PLUGIN_DIR)
 *
 * Modes:
 *   --check  (default): CI gate — exits 0 if 0 drift, exits 1 if ANY mirror drifted or missing.
 *   --sync            : Copies canonical sources to mirrors and writes SHA-256 manifest JSON.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STUDIO_ROOT = process.env.STUDIO_ROOT
  ? path.resolve(process.env.STUDIO_ROOT)
  : path.resolve(__dirname, '..', '..');

const CANONICAL_KB_PREFIX_RE = /^(?:0[1-9]|[1-9]\d)_.*\.md$/i;
const TEXT_EXT_RE = /\.(?:md|txt|json|jsonl|ya?ml|mjs|cjs|js|ts|py|sh|ps1|css|html|xml|svg)$/i;

function sha256File(filePath) {
  const raw = fs.readFileSync(filePath);
  if (TEXT_EXT_RE.test(filePath)) {
    const normalized = raw.toString('utf8').replace(/\r\n/g, '\n');
    return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
  }
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function listFilesRecursive(baseDir) {
  if (!fs.existsSync(baseDir)) return [];
  const results = [];
  const stack = [baseDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    const entries = fs.readdirSync(cur, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile()) {
        results.push(full);
      }
    }
  }
  return results.sort();
}

function toPosixRel(rootDir, absPath) {
  return path.relative(rootDir, absPath).split(path.sep).join('/');
}

/**
 * Build the canonical mapping of every skill + KB reference file to its mirror targets.
 */
export function buildCanonicalSyncPlan({
  studioRoot = DEFAULT_STUDIO_ROOT,
  skillName = 'ai-film-director-1studio',
  globalPluginDir = process.env.GLOBAL_SKILL_PLUGIN_DIR || null
} = {}) {
  const root = path.resolve(studioRoot);
  const kbDir = path.join(root, 'PROJECTS', 'ai-film-knowledge-base');
  const agentsSkillDir = path.join(root, '.agents', 'skills', skillName);
  const claudeSkillDir = path.join(root, '.claude', 'skills', skillName);
  const globalSkillDir = globalPluginDir
    ? (fs.existsSync(path.join(globalPluginDir, 'SKILL.md'))
        ? path.resolve(globalPluginDir)
        : path.join(path.resolve(globalPluginDir), 'skills', skillName))
    : null;

  const entries = [];
  const kbDocNames = new Set();

  // 1. Canonical KB docs 01..09_*.md -> mirrored to .agents/references, .claude/references, optional global
  if (fs.existsSync(kbDir)) {
    const kbFiles = fs
      .readdirSync(kbDir, { withFileTypes: true })
      .filter(ent => ent.isFile() && CANONICAL_KB_PREFIX_RE.test(ent.name))
      .map(ent => ent.name)
      .sort();

    for (const fname of kbFiles) {
      kbDocNames.add(fname);
      const srcAbs = path.join(kbDir, fname);
      const targets = [
        { label: '.agents', path: path.join(agentsSkillDir, 'references', fname) },
        { label: '.claude', path: path.join(claudeSkillDir, 'references', fname) }
      ];
      if (globalSkillDir) {
        targets.push({ label: 'global-plugin', path: path.join(globalSkillDir, 'references', fname) });
      }
      entries.push({
        id: `kb/${fname}`,
        kind: 'canonical_kb_doc',
        canonical_rel: toPosixRel(root, srcAbs),
        canonical_abs: srcAbs,
        sha256: sha256File(srcAbs),
        bytes: fs.statSync(srcAbs).size,
        targets
      });
    }
  }

  // 2. Canonical Skill files in .agents/skills/<skillName> (excluding 01..09 KB refs which are owned by KB above)
  if (fs.existsSync(agentsSkillDir)) {
    const skillFiles = listFilesRecursive(agentsSkillDir);
    for (const srcAbs of skillFiles) {
      const relInsideSkill = path.relative(agentsSkillDir, srcAbs).split(path.sep).join('/');
      if (relInsideSkill.startsWith('references/')) {
        const refBase = path.basename(relInsideSkill);
        if (kbDocNames.has(refBase)) continue; // Canonical owner is PROJECTS/ai-film-knowledge-base/
      }
      const targets = [{ label: '.claude', path: path.join(claudeSkillDir, relInsideSkill) }];
      if (globalSkillDir) {
        targets.push({ label: 'global-plugin', path: path.join(globalSkillDir, relInsideSkill) });
      }
      entries.push({
        id: `skill/${relInsideSkill}`,
        kind: 'canonical_skill_file',
        canonical_rel: toPosixRel(root, srcAbs),
        canonical_abs: srcAbs,
        sha256: sha256File(srcAbs),
        bytes: fs.statSync(srcAbs).size,
        targets
      });
    }
  }

  return {
    studio_root: root,
    skill_name: skillName,
    global_plugin_dir: globalSkillDir,
    entries
  };
}

/**
 * Check SHA-256 drift across all mirrors without modifying any files.
 */
export function checkSkillDrift(options = {}) {
  const plan = buildCanonicalSyncPlan(options);
  const root = plan.studio_root;
  const drifted = [];
  const missing = [];
  let totalMirrorChecks = 0;

  for (const entry of plan.entries) {
    for (const target of entry.targets) {
      totalMirrorChecks += 1;
      const targetRel = toPosixRel(root, target.path);
      if (!fs.existsSync(target.path)) {
        missing.push({
          id: entry.id,
          mirror: target.label,
          canonical_rel: entry.canonical_rel,
          target_rel: targetRel,
          expected_sha256: entry.sha256,
          actual_sha256: null,
          reason: 'MIRROR_MISSING'
        });
        continue;
      }
      const actualSha = sha256File(target.path);
      if (actualSha !== entry.sha256) {
        drifted.push({
          id: entry.id,
          mirror: target.label,
          canonical_rel: entry.canonical_rel,
          target_rel: targetRel,
          expected_sha256: entry.sha256,
          actual_sha256: actualSha,
          reason: 'SHA256_DRIFT'
        });
      }
    }
  }

  const ok = drifted.length === 0 && missing.length === 0;
  return {
    ok,
    status: ok ? 'IN_SYNC' : 'DRIFT_DETECTED',
    checked_at: new Date().toISOString(),
    canonical_files_count: plan.entries.length,
    mirror_checks_count: totalMirrorChecks,
    drifted_count: drifted.length,
    missing_count: missing.length,
    drifted,
    missing,
    manifest: plan.entries.map(e => ({
      id: e.id,
      kind: e.kind,
      canonical_rel: e.canonical_rel,
      sha256: e.sha256,
      bytes: e.bytes
    }))
  };
}

/**
 * Sync canonical files to all mirrors and write deterministic SHA-256 manifest.
 */
export function syncSkillMirrors(options = {}) {
  const plan = buildCanonicalSyncPlan(options);
  const root = plan.studio_root;
  const copied = [];

  for (const entry of plan.entries) {
    const content = fs.readFileSync(entry.canonical_abs);
    for (const target of entry.targets) {
      const needsWrite = !fs.existsSync(target.path) || sha256File(target.path) !== entry.sha256;
      if (needsWrite) {
        fs.mkdirSync(path.dirname(target.path), { recursive: true });
        fs.writeFileSync(target.path, content);
        copied.push({
          id: entry.id,
          mirror: target.label,
          target_rel: toPosixRel(root, target.path),
          sha256: entry.sha256
        });
      }
    }
  }

  const verify = checkSkillDrift(options);
  const manifestPath = options.manifestPath
    ? path.resolve(options.manifestPath)
    : path.join(root, 'PROJECTS', 'ai-film-knowledge-base', 'registry', 'skill-sync-manifest.json');

  if (options.writeManifest !== false) {
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(
      manifestPath,
      JSON.stringify(
        {
          schema_version: '1.0.0',
          generated_at: verify.checked_at,
          skill_name: plan.skill_name,
          canonical_files_count: verify.canonical_files_count,
          files: verify.manifest
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
  }

  return {
    ok: verify.ok,
    copied_count: copied.length,
    copied,
    manifest_path: options.writeManifest !== false ? manifestPath : null,
    verify
  };
}

// ===== CLI =====
function parseArgs(argv) {
  const args = {
    mode: 'check',
    root: DEFAULT_STUDIO_ROOT,
    globalPlugin: process.env.GLOBAL_SKILL_PLUGIN_DIR || null,
    manifest: null,
    json: false
  };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--check') args.mode = 'check';
    else if (tok === '--sync') args.mode = 'sync';
    else if (tok === '--json') args.json = true;
    else if (tok === '--root' && argv[i + 1]) args.root = path.resolve(argv[++i]);
    else if (tok === '--global-plugin' && argv[i + 1]) args.globalPlugin = path.resolve(argv[++i]);
    else if (tok === '--manifest' && argv[i + 1]) args.manifest = path.resolve(argv[++i]);
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === 'sync') {
    const res = syncSkillMirrors({
      studioRoot: args.root,
      globalPluginDir: args.globalPlugin,
      manifestPath: args.manifest
    });
    if (args.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`[sync-skills] synced=${res.copied_count} verified_ok=${res.ok} canonical=${res.verify.canonical_files_count}`);
      if (res.manifest_path) console.log(`[sync-skills] manifest=${res.manifest_path}`);
    }
    process.exit(res.ok ? 0 : 1);
  } else {
    const res = checkSkillDrift({
      studioRoot: args.root,
      globalPluginDir: args.globalPlugin
    });
    if (args.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(
        `[sync-skills --check] status=${res.status} canonical=${res.canonical_files_count} checks=${res.mirror_checks_count} drifted=${res.drifted_count} missing=${res.missing_count}`
      );
      for (const d of [...res.drifted, ...res.missing]) {
        console.log(`  - [${d.reason}] (${d.mirror}) ${d.target_rel} != ${d.canonical_rel}`);
      }
    }
    process.exit(res.ok ? 0 : 1);
  }
}
