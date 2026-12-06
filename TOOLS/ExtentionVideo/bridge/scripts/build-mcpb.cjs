#!/usr/bin/env node
'use strict';

/**
 * 1STUDIO Film Core V3.1 — MCPB Parity Builder (`build-mcpb.cjs`)
 * Implements F09 / RT-11:
 *   - Generates `TOOLS/ExtentionVideo/bridge/mcpb/server/flow-bridge.js` directly from canonical
 *     `TOOLS/ExtentionVideo/bridge/flow-bridge.js` (zero manual copy-paste drift!).
 *   - Stamps `build_id`, `source_commit`, `canonical_sha256`, and synchronized `tools` metadata
 *     into `TOOLS/ExtentionVideo/bridge/mcpb/manifest.json`.
 *   - Supports `--check` mode for CI/contract verification (exits 0 iff 100% parity, else 1).
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const BRIDGE_DIR = path.resolve(__dirname, '..');
const STUDIO_ROOT = path.resolve(BRIDGE_DIR, '..', '..', '..');
const CANONICAL_BRIDGE = path.join(BRIDGE_DIR, 'flow-bridge.js');
const MCPB_DIR = path.join(BRIDGE_DIR, 'mcpb');
const TARGET_BRIDGE = path.join(MCPB_DIR, 'server', 'flow-bridge.js');
const TARGET_MANIFEST = path.join(MCPB_DIR, 'manifest.json');

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function getSourceCommit() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: STUDIO_ROOT,
      encoding: 'utf8',
      windowsHide: true,
    }).trim();
  } catch {
    return 'unknown';
  }
}

function normalizeEol(text) {
  return String(text || '').replace(/\r\n/g, '\n');
}

function buildGeneratedSource(canonicalRaw, meta) {
  const clean = normalizeEol(canonicalRaw);
  const lines = clean.split('\n');
  const shebang = lines[0].startsWith('#!') ? lines.shift() + '\n' : '';
  const banner = [
    `// AUTO-GENERATED FROM canonical bridge/flow-bridge.js by scripts/build-mcpb.cjs`,
    `// DO NOT EDIT DIRECTLY — run: node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs`,
    `// canonical_sha256=${meta.canonical_sha256}`,
    `// source_commit=${meta.source_commit}`,
    `// build_id=${meta.build_id}`,
    '',
  ].join('\n');

  // Rewrite any direct 2-level bridge fallback path to 4-level mcpb/server fallback cleanly
  const body = lines
    .join('\n')
    .replace(
      "return path.resolve(startDir, '..', '..');",
      "return path.resolve(startDir, '..', '..', '..', '..');"
    );

  return shebang + banner + body;
}

function extractBodyWithoutGeneratedBanner(generatedRaw) {
  const clean = normalizeEol(generatedRaw);
  const lines = clean.split('\n');
  const out = [];
  for (const line of lines) {
    if (
      line.startsWith('// AUTO-GENERATED FROM canonical bridge/flow-bridge.js') ||
      line.startsWith('// DO NOT EDIT DIRECTLY — run: node TOOLS/ExtentionVideo/bridge/scripts/build-mcpb.cjs') ||
      line.startsWith('// canonical_sha256=') ||
      line.startsWith('// source_commit=') ||
      line.startsWith('// build_id=')
    ) {
      continue;
    }
    out.push(line);
  }
  return out
    .join('\n')
    .replace(
      "return path.resolve(startDir, '..', '..', '..', '..');",
      "return path.resolve(startDir, '..', '..');"
    )
    .replace(/^#!.*\n\n/, m => m.slice(0, -1));
}

function main() {
  const checkOnly = process.argv.includes('--check');
  if (!fs.existsSync(CANONICAL_BRIDGE)) {
    console.error(`[build-mcpb] Missing canonical bridge: ${CANONICAL_BRIDGE}`);
    process.exit(1);
  }

  const canonicalRaw = fs.readFileSync(CANONICAL_BRIDGE, 'utf8');
  const canonicalNorm = normalizeEol(canonicalRaw);
  const canonicalHash = sha256(canonicalNorm);
  const sourceCommit = getSourceCommit();
  const buildId = `mcpb-${canonicalHash.slice(0, 12)}`;

  // Load TOOLS dynamically from canonical bridge so manifest.json stays in exact parity
  const canonicalMod = require(CANONICAL_BRIDGE);
  const toolsSummary = (canonicalMod.TOOLS || []).map(t => ({
    name: t.name,
    description: t.description,
  }));

  if (checkOnly) {
    const errors = [];
    if (!fs.existsSync(TARGET_BRIDGE)) {
      errors.push(`Missing generated server file: ${TARGET_BRIDGE}`);
    } else {
      const targetRaw = fs.readFileSync(TARGET_BRIDGE, 'utf8');
      const stripped = extractBodyWithoutGeneratedBanner(targetRaw);
      if (sha256(stripped) !== canonicalHash) {
        errors.push(`Generated server/flow-bridge.js drifted from canonical flow-bridge.js (expected ${canonicalHash})`);
      }
      if (!targetRaw.includes(`canonical_sha256=${canonicalHash}`)) {
        errors.push(`Generated server/flow-bridge.js banner sha256 does not match ${canonicalHash}`);
      }
    }

    if (!fs.existsSync(TARGET_MANIFEST)) {
      errors.push(`Missing manifest: ${TARGET_MANIFEST}`);
    } else {
      const manifest = JSON.parse(fs.readFileSync(TARGET_MANIFEST, 'utf8'));
      if (manifest.canonical_sha256 !== canonicalHash) {
        errors.push(`manifest.json canonical_sha256 mismatch (got ${manifest.canonical_sha256}, expected ${canonicalHash})`);
      }
      const manifestToolNames = (manifest.tools || []).map(t => t.name).sort();
      const canonicalToolNames = toolsSummary.map(t => t.name).sort();
      if (JSON.stringify(manifestToolNames) !== JSON.stringify(canonicalToolNames)) {
        errors.push(`manifest.json tools mismatch: ${JSON.stringify(manifestToolNames)} vs ${JSON.stringify(canonicalToolNames)}`);
      }
    }

    const report = {
      ok: errors.length === 0,
      mode: 'check',
      canonical_sha256: canonicalHash,
      source_commit: sourceCommit,
      build_id: buildId,
      errors,
    };
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.ok ? 0 : 1);
  }

  fs.mkdirSync(path.dirname(TARGET_BRIDGE), { recursive: true });
  const generated = buildGeneratedSource(canonicalRaw, {
    canonical_sha256: canonicalHash,
    source_commit: sourceCommit,
    build_id: buildId,
  });
  fs.writeFileSync(TARGET_BRIDGE, generated, 'utf8');

  let existingManifest = {};
  if (fs.existsSync(TARGET_MANIFEST)) {
    try {
      existingManifest = JSON.parse(fs.readFileSync(TARGET_MANIFEST, 'utf8'));
    } catch {
      existingManifest = {};
    }
  }

  const nextManifest = {
    ...existingManifest,
    manifest_version: existingManifest.manifest_version || '0.2',
    dxt_version: existingManifest.dxt_version || '0.1',
    name: existingManifest.name || 'flow-bridge',
    display_name: existingManifest.display_name || 'Flow Bridge — Claude → Google Flow (V3.1)',
    version: canonicalMod.CONTRACT_VERSION || '3.1.0',
    contract_version: canonicalMod.CONTRACT_VERSION || '3.1.0',
    build_id: buildId,
    source_commit: sourceCommit,
    canonical_sha256: canonicalHash,
    generated_at: new Date().toISOString(),
    server: existingManifest.server || {
      type: 'node',
      entry_point: 'server/flow-bridge.js',
      mcp_config: {
        command: 'node',
        args: ['${__dirname}/server/flow-bridge.js'],
      },
    },
    tools: toolsSummary,
  };
  fs.writeFileSync(TARGET_MANIFEST, JSON.stringify(nextManifest, null, 2) + '\n', 'utf8');

  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: 'build',
        canonical: CANONICAL_BRIDGE,
        target: TARGET_BRIDGE,
        manifest: TARGET_MANIFEST,
        build_id: buildId,
        source_commit: sourceCommit,
        canonical_sha256: canonicalHash,
        tools: toolsSummary.map(t => t.name),
      },
      null,
      2
    )
  );
}

main();
