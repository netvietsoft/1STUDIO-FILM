#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1.1 — Dedicated Local-Media & Corpus Disk Audit Script
 *
 * Cleanly separates author-machine untracked media/corpus disk audits from
 * clean-checkout CI test suites (Đợt C #6):
 *   1. PROJECTS/flow-pilot-ep01/clips/*.mp4
 *   2. PROJECTS/bruno-ep01-full-3min/v2_master/clips/*.mp4 (+ v2_master/output/*.mp4)
 *   3. TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl
 *
 * Behavior:
 *   - Dynamically calls auditPilotEp01, auditBrunoV2Master, and loadAndJoinCorpus.
 *   - Reports local_media_mode ("POPULATED_LOCAL_DISK" | "CLEAN_GIT_CHECKOUT")
 *     and local_media_completeness ("ALL_PRESENT" | "PARTIAL" | "NONE") honestly.
 *   - Exits 0 (PASS) when all present local audits match invariants (and clean
 *     checkouts still fail closed as expected).
 *   - Exits 4 (BLOCKED) when --require-local-media is passed and any untracked
 *     local media/corpus dataset is missing on disk.
 *   - Exits 2 (FAIL) if any present local audit violates fail-closed expectations.
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO hardcoded drive paths.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const EXIT_CODES = Object.freeze({
  PASS: 0,
  ERROR: 1,
  FAIL: 2,
  REVIEW: 3,
  BLOCKED: 4,
});

function parseCliArgs(argv) {
  const opts = {
    requireLocalMedia: false,
    studioRoot: null,
    outPath: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--require-local-media') {
      opts.requireLocalMedia = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--studio-root' && argv[i + 1]) {
      opts.studioRoot = argv[++i];
    } else if (arg.startsWith('--studio-root=')) {
      opts.studioRoot = arg.slice('--studio-root='.length);
    } else if (arg === '--out' && argv[i + 1]) {
      opts.outPath = argv[++i];
    } else if (arg.startsWith('--out=')) {
      opts.outPath = arg.slice('--out='.length);
    }
  }
  return opts;
}

function resolveStudioRoot(explicitRoot = null) {
  if (explicitRoot) return path.resolve(explicitRoot);
  if (process.env.STUDIO_ROOT) return path.resolve(process.env.STUDIO_ROOT);
  return path.resolve(__dirname, '..');
}

function countMatchingFiles(dirPath, predicate) {
  if (!fs.existsSync(dirPath)) return 0;
  try {
    return fs.readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => entry.isFile() && predicate(entry.name))
      .length;
  } catch {
    return 0;
  }
}

export async function runLocalMediaAudit({
  studioRoot = null,
  requireLocalMedia = false,
} = {}) {
  const root = resolveStudioRoot(studioRoot);
  const codeRoot = path.resolve(__dirname, '..');

  const auditPilotsUrl = pathToFileURL(
    path.join(codeRoot, 'TOOLS', 'FilmOS', 'runtime', 'postprod', 'audit-pilots.mjs')
  ).href;
  const corpusJoinerUrl = pathToFileURL(
    path.join(codeRoot, 'TOOLS', 'FilmOS', 'runtime', 'learning', 'corpus-joiner.mjs')
  ).href;

  const [{ auditPilotEp01, auditBrunoV2Master }, { loadAndJoinCorpus }] = await Promise.all([
    import(auditPilotsUrl),
    import(corpusJoinerUrl),
  ]);

  // 1. Probe physical presence of the 3 gitignored/untracked local media & corpus datasets
  const pilotClipsRel = 'PROJECTS/flow-pilot-ep01/clips';
  const brunoClipsRel = 'PROJECTS/bruno-ep01-full-3min/v2_master/clips';
  const brunoMasterRel = 'PROJECTS/bruno-ep01-full-3min/v2_master/output/BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4';
  const corpusRel = 'TOOLS/FilmOS/Docs/superpowers/research/corpus/corpus.jsonl';

  const pilotClipsAbs = path.join(root, pilotClipsRel);
  const brunoClipsAbs = path.join(root, brunoClipsRel);
  const brunoMasterAbs = path.join(root, brunoMasterRel);
  const corpusAbs = path.join(root, corpusRel);

  const pilotMp4Count = countMatchingFiles(pilotClipsAbs, (n) => /\.mp4$/i.test(n));
  const brunoMp4Count = countMatchingFiles(brunoClipsAbs, (n) => /\.mp4$/i.test(n));
  const brunoMasterExists = fs.existsSync(brunoMasterAbs) && fs.statSync(brunoMasterAbs).size > 0;
  const corpusExists = fs.existsSync(corpusAbs) && fs.statSync(corpusAbs).size > 0;

  const hasPilotLocalMedia = pilotMp4Count > 0;
  const hasBrunoLocalMedia = brunoMp4Count > 0 || brunoMasterExists;
  const hasCorpusLocalFile = corpusExists;

  const presentDatasetCount = [hasPilotLocalMedia, hasBrunoLocalMedia, hasCorpusLocalFile]
    .filter(Boolean).length;

  const localMediaMode = presentDatasetCount > 0 ? 'POPULATED_LOCAL_DISK' : 'CLEAN_GIT_CHECKOUT';
  const localMediaCompleteness = presentDatasetCount === 3
    ? 'ALL_PRESENT'
    : presentDatasetCount === 0
      ? 'NONE'
      : 'PARTIAL';

  const assertionFailures = [];
  const missingRequiredDatasets = [];

  if (!hasPilotLocalMedia) missingRequiredDatasets.push(pilotClipsRel);
  if (!hasBrunoLocalMedia) missingRequiredDatasets.push(brunoClipsRel);
  if (!hasCorpusLocalFile) missingRequiredDatasets.push(corpusRel);

  // 2. Run auditPilotEp01 dynamically
  const pilotProjectExists = fs.existsSync(path.join(root, 'PROJECTS', 'flow-pilot-ep01'));
  const pilotRaw = auditPilotEp01(root);
  const pilotFailures = [];

  if (!pilotProjectExists) {
    pilotFailures.push('PROJECTS/flow-pilot-ep01 directory is missing from workspace root');
  } else {
    if (pilotRaw.v3_gate_verdict !== 'BLOCKED' || pilotRaw.v3_gate_blocked_as_expected !== true) {
      pilotFailures.push(`Expected flow-pilot-ep01 v3_gate_verdict=BLOCKED, got ${pilotRaw.v3_gate_verdict}`);
    }
    if (!Array.isArray(pilotRaw.v3_gate_failure_classes) || !pilotRaw.v3_gate_failure_classes.includes('FC_STORY_BEAT_MISSING')) {
      pilotFailures.push('Expected FC_STORY_BEAT_MISSING in flow-pilot-ep01 failure classes');
    }
    if (hasPilotLocalMedia) {
      const expectedMissing = ['SHOT_003', 'SHOT_004', 'SHOT_009'];
      const actualMissing = Array.isArray(pilotRaw.missing_shots) ? pilotRaw.missing_shots : [];
      if (JSON.stringify(actualMissing) !== JSON.stringify(expectedMissing)) {
        pilotFailures.push(
          `Expected populated flow-pilot-ep01 missing_shots=${JSON.stringify(expectedMissing)}, got ${JSON.stringify(actualMissing)}`
        );
      }
      if (pilotRaw.legacy_report?.stale_false_pass_flagged !== true) {
        pilotFailures.push('Expected legacy_report.stale_false_pass_flagged === true on flow-pilot-ep01');
      }
      if ((pilotRaw.ignored_stray_files?.length ?? 0) !== 7) {
        pilotFailures.push(
          `Expected 7 ignored stray files on populated flow-pilot-ep01, got ${pilotRaw.ignored_stray_files?.length ?? 0}`
        );
      }
    }
  }
  assertionFailures.push(...pilotFailures.map((msg) => `flow_pilot_ep01: ${msg}`));

  const pilotSummary = {
    project: 'flow-pilot-ep01',
    clips_dir_relative: pilotClipsRel,
    local_media_present: hasPilotLocalMedia,
    local_mp4_files_count: pilotMp4Count,
    expected_shots: pilotRaw.expected_shots ?? null,
    present_shots_count: Array.isArray(pilotRaw.present_shots) ? pilotRaw.present_shots.length : 0,
    missing_shots_count: Array.isArray(pilotRaw.missing_shots) ? pilotRaw.missing_shots.length : 0,
    missing_shots: Array.isArray(pilotRaw.missing_shots) ? pilotRaw.missing_shots : [],
    ignored_stray_files_count: Array.isArray(pilotRaw.ignored_stray_files) ? pilotRaw.ignored_stray_files.length : 0,
    legacy_stale_false_pass_flagged: pilotRaw.legacy_report?.stale_false_pass_flagged ?? null,
    v3_gate_verdict: pilotRaw.v3_gate_verdict ?? pilotRaw.verdict ?? 'BLOCKED',
    v3_gate_blocked_as_expected: Boolean(pilotRaw.v3_gate_blocked_as_expected),
    v3_gate_failure_classes: Array.isArray(pilotRaw.v3_gate_failure_classes) ? pilotRaw.v3_gate_failure_classes : [],
    audit_status: pilotFailures.length > 0
      ? 'AUDIT_ASSERTION_FAILED'
      : hasPilotLocalMedia
        ? 'VERIFIED_POPULATED'
        : 'VERIFIED_CLEAN_CHECKOUT',
    failures: pilotFailures,
  };

  // 3. Run auditBrunoV2Master dynamically
  const brunoProjectExists = fs.existsSync(path.join(root, 'PROJECTS', 'bruno-ep01-full-3min'));
  const brunoRaw = auditBrunoV2Master(root);
  const brunoFailures = [];

  if (!brunoProjectExists) {
    brunoFailures.push('PROJECTS/bruno-ep01-full-3min directory is missing from workspace root');
  } else {
    if ((brunoRaw.preprod_6pack_audit?.failed_images ?? 1) !== 0) {
      brunoFailures.push(
        `Expected 0 failed Pre-Prod 6-Pack JPEGs, got ${brunoRaw.preprod_6pack_audit?.failed_images}`
      );
    }
    if ((brunoRaw.preprod_6pack_audit?.valid_real_images ?? 0) < 26) {
      brunoFailures.push(
        `Expected >=26 valid decoded Pre-Prod 6-Pack JPEGs, got ${brunoRaw.preprod_6pack_audit?.valid_real_images}`
      );
    }
    if (brunoRaw.strict_v3_release_verdict !== 'BLOCKED') {
      brunoFailures.push(
        `Expected bruno-ep01-full-3min strict_v3_release_verdict=BLOCKED, got ${brunoRaw.strict_v3_release_verdict}`
      );
    }
    if ((brunoRaw.pending_v3_governance?.length ?? 0) < 4) {
      brunoFailures.push(
        `Expected >=4 pending V3 governance records, got ${brunoRaw.pending_v3_governance?.length ?? 0}`
      );
    }
    if (hasBrunoLocalMedia) {
      if (brunoRaw.v2_shots_audit?.expected_shots !== 25) {
        brunoFailures.push(`Expected 25 V2 shots, got ${brunoRaw.v2_shots_audit?.expected_shots}`);
      }
      if (brunoRaw.v2_shots_audit?.present_on_disk !== 25 || (brunoRaw.v2_shots_audit?.missing_shots?.length ?? 0) !== 0) {
        brunoFailures.push(
          `Expected 25/25 V2 shots on populated disk, got ${brunoRaw.v2_shots_audit?.present_on_disk}/25 (missing=${JSON.stringify(brunoRaw.v2_shots_audit?.missing_shots || [])})`
        );
      }
      if (brunoRaw.v2_master_audit?.master_exists !== true) {
        brunoFailures.push('Expected V2 master MP4 on populated disk');
      }
    }
  }
  assertionFailures.push(...brunoFailures.map((msg) => `bruno_v2_master: ${msg}`));

  const brunoSummary = {
    project: 'bruno-ep01-full-3min',
    clips_dir_relative: brunoClipsRel,
    master_mp4_relative: brunoMasterRel,
    local_media_present: hasBrunoLocalMedia,
    local_mp4_files_count: brunoMp4Count,
    preprod_6pack_audit: brunoRaw.preprod_6pack_audit ?? null,
    v2_shots_audit: brunoRaw.v2_shots_audit
      ? {
          expected_shots: brunoRaw.v2_shots_audit.expected_shots,
          present_on_disk: brunoRaw.v2_shots_audit.present_on_disk,
          missing_shots_count: brunoRaw.v2_shots_audit.missing_shots?.length ?? 0,
          queue_log_exists: brunoRaw.v2_shots_audit.queue_log_exists,
          queue_log_has_v3_sha256_bindings: brunoRaw.v2_shots_audit.queue_log_has_v3_sha256_bindings,
        }
      : null,
    v2_master_audit: brunoRaw.v2_master_audit
      ? {
          master_exists: brunoRaw.v2_master_audit.master_exists,
          master_sha256_prefix: brunoRaw.v2_master_audit.master_sha256
            ? brunoRaw.v2_master_audit.master_sha256.slice(0, 12)
            : null,
          duration_sec: brunoRaw.v2_master_audit.duration_sec,
          target_duration_sec: brunoRaw.v2_master_audit.target_duration_sec,
          runtime_delta_pct: brunoRaw.v2_master_audit.runtime_delta_pct,
        }
      : null,
    strict_v3_release_verdict: brunoRaw.strict_v3_release_verdict ?? brunoRaw.verdict ?? 'BLOCKED',
    pending_v3_governance_count: Array.isArray(brunoRaw.pending_v3_governance)
      ? brunoRaw.pending_v3_governance.length
      : 0,
    audit_status: brunoFailures.length > 0
      ? 'AUDIT_ASSERTION_FAILED'
      : hasBrunoLocalMedia
        ? 'VERIFIED_POPULATED'
        : 'VERIFIED_CLEAN_CHECKOUT',
    failures: brunoFailures,
  };

  // 4. Run loadAndJoinCorpus dynamically
  const corpusRaw = loadAndJoinCorpus(corpusAbs);
  const corpusFailures = [];

  if (hasCorpusLocalFile) {
    if (corpusRaw.ok !== true) {
      corpusFailures.push(`Expected corpus load ok=true, got code=${corpusRaw.code}`);
    } else {
      if (corpusRaw.parse.malformed_count !== 0) {
        corpusFailures.push(`Expected 0 malformed JSONL rows in corpus, got ${corpusRaw.parse.malformed_count}`);
      }
      if (corpusRaw.parse.total_lines <= 0) {
        corpusFailures.push(`Expected >0 lines in corpus.jsonl, got ${corpusRaw.parse.total_lines}`);
      }
    }
  } else if (corpusRaw.ok !== false || corpusRaw.code !== 'CORPUS_FILE_NOT_FOUND') {
    corpusFailures.push(
      `Expected CORPUS_FILE_NOT_FOUND on clean checkout without corpus.jsonl, got ok=${corpusRaw.ok} code=${corpusRaw.code}`
    );
  }
  assertionFailures.push(...corpusFailures.map((msg) => `research_corpus: ${msg}`));

  const corpusSummary = {
    corpus_path_relative: corpusRel,
    local_corpus_present: hasCorpusLocalFile,
    ok: corpusRaw.ok,
    code: corpusRaw.ok ? 'CORPUS_LOADED' : corpusRaw.code,
    parse: corpusRaw.ok
      ? {
          total_lines: corpusRaw.parse.total_lines,
          unique_events: corpusRaw.parse.unique_events,
          duplicates_skipped: corpusRaw.parse.duplicates_skipped,
          malformed_count: corpusRaw.parse.malformed_count,
        }
      : null,
    summary: corpusRaw.ok ? corpusRaw.summary : null,
    audit_status: corpusFailures.length > 0
      ? 'AUDIT_ASSERTION_FAILED'
      : hasCorpusLocalFile
        ? 'VERIFIED_POPULATED'
        : 'VERIFIED_CLEAN_CHECKOUT',
    failures: corpusFailures,
  };

  // 5. Final verdict & exit code aggregation (FAIL > BLOCKED > PASS)
  let verdict = 'PASS';
  let exitCode = EXIT_CODES.PASS;
  let code = localMediaMode === 'POPULATED_LOCAL_DISK'
    ? 'LOCAL_MEDIA_AUDITS_VERIFIED'
    : 'CLEAN_CHECKOUT_NO_LOCAL_MEDIA';

  if (assertionFailures.length > 0) {
    verdict = 'FAIL';
    exitCode = EXIT_CODES.FAIL;
    code = 'LOCAL_MEDIA_AUDIT_ASSERTION_FAILED';
  } else if (requireLocalMedia && localMediaCompleteness !== 'ALL_PRESENT') {
    verdict = 'BLOCKED';
    exitCode = EXIT_CODES.BLOCKED;
    code = 'LOCAL_MEDIA_REQUIRED_BUT_MISSING';
  }

  return {
    schema_version: '1.0.0',
    audit_type: 'local-media-and-corpus',
    audited_at: new Date().toISOString(),
    studio_root_basename: path.basename(root),
    local_media_mode: localMediaMode,
    local_media_completeness: localMediaCompleteness,
    require_local_media: Boolean(requireLocalMedia),
    missing_local_datasets: missingRequiredDatasets,
    ok: exitCode === EXIT_CODES.PASS,
    verdict,
    exit_code: exitCode,
    code,
    audits: {
      flow_pilot_ep01: pilotSummary,
      bruno_v2_master: brunoSummary,
      research_corpus: corpusSummary,
    },
    assertion_failures: assertionFailures,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/audit-local-media.mjs [options]',
        '',
        'Options:',
        '  --require-local-media   Exit 4 (BLOCKED) if any untracked local media/corpus dataset is absent on disk',
        '  --studio-root <dir>     Override workspace root directory (defaults to STUDIO_ROOT env or repo root)',
        '  --out <path>            Write JSON audit report to file',
        '  -h, --help              Show this help text',
      ].join('\n')
    );
    process.exit(0);
  }

  runLocalMediaAudit({
    studioRoot: opts.studioRoot,
    requireLocalMedia: opts.requireLocalMedia,
  })
    .then((report) => {
      const json = JSON.stringify(report, null, 2);
      if (opts.outPath) {
        const absOut = path.resolve(opts.outPath);
        fs.mkdirSync(path.dirname(absOut), { recursive: true });
        fs.writeFileSync(absOut, `${json}\n`, 'utf8');
      }
      console.log(json);
      process.exit(report.exit_code);
    })
    .catch((err) => {
      console.error(JSON.stringify({
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.ERROR,
        code: 'AUDIT_RUNTIME_ERROR',
        error: err?.message || String(err),
      }, null, 2));
      process.exit(EXIT_CODES.ERROR);
    });
}
