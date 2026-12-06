#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Unified CLI
 * Commands:
 *   doctor           Run portability & environment readiness doctor (--dry-run, --no-probe-encoders)
 *   validate-media   Validate image or video media fail-closed (--type image|video, --dialogue-required, ...)
 *   edl-compile      Compile frame-exact rational-FPS EDL (--manifest, --takes, --mode, --out)
 *   nle-export       Export FCP7 XMEML v4 + portable relink manifest (--edl, --stems, --target, --out-xml, --out-manifest)
 *   qa-run           Run unified technical & forensic detector (--master, --policy, --edl, --compare-baseline, --out)
 *   release-check    Run full release gate & anti-spoof approval check (--input, --policy, --out)
 *   import-ep01      Import legacy EP01 as IMPORTED_UNVERIFIED (--project, --dry-run, --policy, --out)
 *   migrate          Run SQLite WAL schema migration (--db, --dry-run, --migrations-dir)
 *   backup           Hot WAL SQLite backup + SHA-256 manifest (--db, --out, --manifest)
 *   restore          Integrity-verified SQLite restore (--backup, --target, --manifest)
 *   cost-report      Episode/project cost & exposure report (--db, --project, --episode, --approved-seconds)
 *   dashboard        Operations & BO episode dashboard snapshot (--db, --project, --episode)
 *
 * Exit codes: 0=PASS, 2=FAIL, 3=REVIEW, 4=BLOCKED, 1=unexpected error/usage.
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO hardcoded drive paths.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES, runDoctor, resolveConfig } from './runtime/doctor.mjs';
import { validateImageMedia, validateVideoMedia } from './postprod/media-validator.mjs';
import { compileEdl } from './postprod/edl-compiler.mjs';
import { exportNlePackage } from './postprod/nle-export.mjs';
import { runTechnicalQa, runReleaseCheckFromFile } from './quality/cli.mjs';
import { importLegacyEp01, SeriesManager } from './series/index.mjs';
import { CostLedgerService } from './finance/cost-ledger.mjs';

const require = createRequire(import.meta.url);
const { FilmCoreDb } = require('./runtime/db.cjs');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_STUDIO_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_POLICY_PATH = path.resolve(__dirname, 'quality', 'policies', 'pilot-1080p-v1.json');

function parseCliArgs(argv) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const eqIdx = tok.indexOf('=');
      if (eqIdx !== -1) {
        flags[tok.slice(2, eqIdx)] = tok.slice(eqIdx + 1);
      } else {
        const key = tok.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(tok);
    }
  }
  return { command: positionals[0] || null, positionals: positionals.slice(1), flags };
}

function readJsonFile(p) {
  return JSON.parse(fs.readFileSync(path.resolve(p), 'utf8').replace(/^\uFEFF/, ''));
}

function writeOutIfRequested(outPath, payload) {
  if (!outPath) return;
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
}

function main() {
  const { command, positionals, flags } = parseCliArgs(process.argv.slice(2));
  const { config } = resolveConfig({ cliFlags: flags });

  let result;

  switch (command) {
    case 'doctor': {
      result = runDoctor({
        studioRoot: flags['studio-root'] || config.studioRoot,
        outputDir: flags.output || config.outputDir,
        cliFlags: flags,
        probeEncoders: !flags['no-probe-encoders'],
        dryRun: Boolean(flags['dry-run']),
      });
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'validate-media': {
      const target = flags.file || positionals[0];
      if (!target) {
        result = {
          command_type: 'validate-media',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.ERROR,
          code: 'MISSING_FILE_ARG',
          usage: 'node TOOLS/film-core/cli.mjs validate-media <file> [--type image|video] [--dialogue-required] [--audio-policy ...]',
        };
        break;
      }
      const ext = path.extname(target).toLowerCase();
      const mediaType = flags.type || (['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? 'image' : 'video');
      if (mediaType === 'image') {
        result = {
          command_type: 'validate-media',
          ...validateImageMedia(target, {
            minWidth: flags['min-width'] ? Number(flags['min-width']) : 64,
            minHeight: flags['min-height'] ? Number(flags['min-height']) : 64,
            minBytes: flags['min-bytes'] ? Number(flags['min-bytes']) : 100,
            expectedSha256: flags['expected-sha256'] || null,
          }),
        };
      } else {
        result = {
          command_type: 'validate-media',
          ...validateVideoMedia(target, {
            ffprobeBin: flags.ffprobe || config.ffprobeBin,
            ffmpegBin: flags.ffmpeg || config.ffmpegBin,
            fullDecode: !flags['no-full-decode'],
            dialogueRequired: Boolean(flags['dialogue-required']),
            audioPolicy: flags['audio-policy'] || 'dialogue_required',
            timeoutMs: flags['timeout-ms'] ? Number(flags['timeout-ms']) : 15000,
            expectedSha256: flags['expected-sha256'] || null,
          }),
        };
      }
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'edl-compile': {
      if (!flags.manifest) {
        result = {
          command_type: 'edl-compile',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_MANIFEST_FLAG',
          usage: 'node TOOLS/film-core/cli.mjs edl-compile --manifest <episode.json> --takes <takes.json> [--mode release|draft_preview] [--out <edl.json>]',
        };
        break;
      }
      const manifest = readJsonFile(flags.manifest);
      const takes = flags.takes ? readJsonFile(flags.takes) : {};
      result = {
        command_type: 'edl-compile',
        ...compileEdl(manifest, takes, { mode: flags.mode || 'release' }),
      };
      if (result.ok && flags.out) {
        writeOutIfRequested(flags.out, result.edl);
      }
      break;
    }

    case 'nle-export': {
      if (!flags.edl) {
        result = {
          command_type: 'nle-export',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_EDL_FLAG',
          usage: 'node TOOLS/film-core/cli.mjs nle-export --edl <edl.json> [--stems <stems.json>] [--target premiere_fcp7_v4] --out-xml <out.xml> [--out-manifest <manifest.json>]',
        };
        break;
      }
      const edlDoc = readJsonFile(flags.edl);
      const edl = edlDoc.edl || edlDoc;
      const stems = flags.stems ? readJsonFile(flags.stems) : [];
      const outRes = exportNlePackage({
        edl,
        stems,
        targetNle: flags.target || 'premiere_fcp7_v4',
        outXmlPath: flags['out-xml'] || null,
        outManifestPath: flags['out-manifest'] || null,
        writeFiles: Boolean(flags['out-xml'] || flags['out-manifest']),
      });
      result = {
        command_type: 'nle-export',
        ok: outRes.ok,
        verdict: outRes.verdict,
        exit_code: outRes.exit_code,
        code: outRes.code,
        out_xml_path: outRes.out_xml_path,
        out_manifest_path: outRes.out_manifest_path,
        manifest: outRes.manifest,
      };
      break;
    }

    case 'qa-run': {
      result = runTechnicalQa({
        masterPath: flags.master || positionals[0] || null,
        policyPath: flags.policy || DEFAULT_POLICY_PATH,
        edlPath: flags.edl || null,
        compareBaseline: flags['compare-baseline'] || null,
        outPath: flags.out || null,
        runtimeMode: flags['runtime-mode'] || 'locked',
        skipLoudness: Boolean(flags['skip-loudness']),
        config,
      });
      break;
    }

    case 'release-check': {
      result = runReleaseCheckFromFile({
        inputPath: flags.input || positionals[0] || null,
        policyPath: flags.policy || DEFAULT_POLICY_PATH,
        outPath: flags.out || null,
        authSessionProof: flags['auth-session-proof'] || null,
        baseDir: flags['base-dir'] || null,
        studioRoot: flags['studio-root'] || null,
      });
      break;
    }

    case 'import-ep01': {
      const defaultEp01 = path.resolve(config.studioRoot || DEFAULT_STUDIO_ROOT, 'PROJECTS', 'bruno-ep01-full-3min');
      const projectDir = flags.project || positionals[0] || defaultEp01;
      const dryRun = Boolean(flags['dry-run']);
      const storePath = flags.store || null;
      const mgr = !dryRun && storePath ? new SeriesManager({ storePath }) : null;
      result = importLegacyEp01({
        projectDir,
        seriesId: flags.series || 'BRUNO_AND_THE_PIPS',
        episodeId: flags.episode || 'BRUNO_EP01',
        policyPath: flags.policy || DEFAULT_POLICY_PATH,
        dryRun,
        manager: mgr,
      });
      if (!dryRun && flags.out) {
        writeOutIfRequested(flags.out, result);
      }
      break;
    }

    case 'migrate': {
      const dbPath = flags.db || config.runtimeDbPath || process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH || positionals[0];
      if (!dbPath) {
        result = {
          command_type: 'migrate',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_DB_FLAG',
          usage: 'node TOOLS/film-core/cli.mjs migrate --db <runtime.sqlite> [--dry-run] [--migrations-dir <dir>]',
        };
        break;
      }
      const resolvedDb = path.resolve(String(dbPath));
      const migrationsDir = flags['migrations-dir']
        ? path.resolve(String(flags['migrations-dir']))
        : path.resolve(__dirname, 'migrations');
      if (flags['dry-run']) {
        const dbExists = fs.existsSync(resolvedDb);
        const beforeSha256 = dbExists
          ? crypto.createHash('sha256').update(fs.readFileSync(resolvedDb)).digest('hex')
          : null;
        const sqlFiles = fs.existsSync(migrationsDir)
          ? fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
          : [];
        result = {
          command_type: 'migrate',
          verdict: 'PASS',
          exit_code: EXIT_CODES.PASS,
          dry_run: true,
          mutations_performed: 0,
          db_path: resolvedDb,
          db_exists: dbExists,
          db_sha256_before: beforeSha256,
          migrations_dir: migrationsDir,
          migration_files_found: sqlFiles,
        };
      } else {
        const db = new FilmCoreDb({
          dbPath: resolvedDb,
          migrationsDir,
          pythonBin: flags.python || config.pythonBin,
        });
        const migRes = db.migrate();
        result = {
          command_type: 'migrate',
          verdict: migRes.ok ? 'PASS' : 'FAIL',
          exit_code: migRes.ok ? EXIT_CODES.PASS : EXIT_CODES.FAIL,
          dry_run: false,
          db_path: resolvedDb,
          ...migRes,
        };
      }
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'backup': {
      const dbPath = flags.db || config.runtimeDbPath || process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH;
      const outBackup = flags.out || flags.dest || positionals[0];
      if (!dbPath || !outBackup) {
        result = {
          command_type: 'backup',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_BACKUP_ARGS',
          usage: 'node TOOLS/film-core/cli.mjs backup --db <runtime.sqlite> --out <backup.sqlite> [--manifest <manifest.json>]',
        };
        break;
      }
      const db = new FilmCoreDb({
        dbPath: path.resolve(String(dbPath)),
        pythonBin: flags.python || config.pythonBin,
      });
      const bkRes = db.backup(path.resolve(String(outBackup)), {
        manifestPath: flags.manifest ? path.resolve(String(flags.manifest)) : null,
      });
      result = {
        command_type: 'backup',
        verdict: bkRes.ok ? 'PASS' : 'FAIL',
        exit_code: bkRes.ok ? EXIT_CODES.PASS : EXIT_CODES.FAIL,
        ...bkRes,
      };
      break;
    }

    case 'restore': {
      const backupPath = flags.backup || positionals[0];
      const targetPath = flags.target || flags.db || positionals[1];
      if (!backupPath || !targetPath) {
        result = {
          command_type: 'restore',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_RESTORE_ARGS',
          usage: 'node TOOLS/film-core/cli.mjs restore --backup <backup.sqlite> --target <target.sqlite> [--manifest <manifest.json>]',
        };
        break;
      }
      const db = new FilmCoreDb({
        dbPath: path.resolve(String(targetPath)),
        pythonBin: flags.python || config.pythonBin,
      });
      const rsRes = db.restore(path.resolve(String(backupPath)), path.resolve(String(targetPath)), {
        manifestPath: flags.manifest ? path.resolve(String(flags.manifest)) : null,
      });
      result = {
        command_type: 'restore',
        verdict: rsRes.ok ? 'PASS' : 'FAIL',
        exit_code: rsRes.ok ? EXIT_CODES.PASS : EXIT_CODES.FAIL,
        ...rsRes,
      };
      break;
    }

    case 'cost-report': {
      const dbPath = flags.db || config.runtimeDbPath || process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH;
      const projectId = flags.project;
      if (!dbPath || !projectId || !fs.existsSync(path.resolve(String(dbPath)))) {
        result = {
          command_type: 'cost-report',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_COST_REPORT_ARGS_OR_DB',
          usage: 'node TOOLS/film-core/cli.mjs cost-report --db <runtime.sqlite> --project <project_id> [--episode <episode_id>] [--approved-seconds <n>]',
        };
        break;
      }
      const db = new FilmCoreDb({
        dbPath: path.resolve(String(dbPath)),
        pythonBin: flags.python || config.pythonBin,
      });
      const ledger = new CostLedgerService(db);
      const report = ledger.getEpisodeCostReport({
        project_id: String(projectId),
        episode_id: flags.episode ? String(flags.episode) : null,
        approved_master_seconds: flags['approved-seconds'] ? Number(flags['approved-seconds']) : 0,
      });
      result = {
        command_type: 'cost-report',
        verdict: report.ok ? 'PASS' : 'FAIL',
        exit_code: report.ok ? EXIT_CODES.PASS : EXIT_CODES.FAIL,
        ...report,
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'dashboard': {
      const dbPath = flags.db || config.runtimeDbPath || process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH;
      if (!dbPath || !fs.existsSync(path.resolve(String(dbPath)))) {
        result = {
          command_type: 'dashboard',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_OR_UNINITIALIZED_DB',
          usage: 'node TOOLS/film-core/cli.mjs dashboard --db <runtime.sqlite> [--project <project_id>] [--episode <episode_id>]',
        };
        break;
      }
      const db = new FilmCoreDb({
        dbPath: path.resolve(String(dbPath)),
        pythonBin: flags.python || config.pythonBin,
      });
      const projectId = flags.project ? String(flags.project) : null;
      const episodeId = flags.episode ? String(flags.episode) : null;

      // Filter generation_jobs by BOTH project_id AND episode_id when provided (MIN-02)
      const jobFilters = [];
      const jobParams = [];
      if (projectId) {
        jobFilters.push('project_id = ?');
        jobParams.push(projectId);
      }
      if (episodeId) {
        jobFilters.push('episode_id = ?');
        jobParams.push(episodeId);
      }
      const jobWhere = jobFilters.length ? `WHERE ${jobFilters.join(' AND ')}` : '';
      const jobRows = db.queryAll(
        `SELECT status, COUNT(*) AS cnt FROM generation_jobs ${jobWhere} GROUP BY status`,
        jobParams
      );
      const jobsByState = {};
      for (const r of jobRows) jobsByState[r.status] = Number(r.cnt);

      const activeHolds = db.queryAll(
        "SELECT * FROM account_holds WHERE status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK') ORDER BY expires_at DESC",
        []
      );
      const profiles = db.queryAll(
        'SELECT profile_id, account_id, worker_session_id, current_project_id, status, last_seen_at FROM profiles ORDER BY profile_id ASC',
        []
      );

      // Filter review_queue by BOTH project_id AND episode_id (MIN-02)
      const rqFilters = ["status IN ('UNKNOWN', 'REVIEW_REQUIRED', 'BLOCKED')"];
      const rqParams = [];
      if (projectId) {
        rqFilters.push('project_id = ?');
        rqParams.push(projectId);
      }
      if (episodeId) {
        rqFilters.push('episode_id = ?');
        rqParams.push(episodeId);
      }
      const reviewQueue = db.queryAll(
        `SELECT job_id, project_id, episode_id, shot_id, status, error_code, updated_at FROM generation_jobs WHERE ${rqFilters.join(' AND ')} ORDER BY updated_at DESC LIMIT 50`,
        rqParams
      );

      // BO Counters: takes, releases, qa_runs (Spec §7.4 / MIN-02)
      const takeFilters = [];
      const takeParams = [];
      if (projectId) {
        takeFilters.push('project_id = ?');
        takeParams.push(projectId);
      }
      if (episodeId) {
        takeFilters.push('episode_id = ?');
        takeParams.push(episodeId);
      }
      const takeWhere = takeFilters.length ? `WHERE ${takeFilters.join(' AND ')}` : '';
      const takeRows = db.queryAll(
        `SELECT approval_status, COUNT(*) AS cnt FROM takes ${takeWhere} GROUP BY approval_status`,
        takeParams
      );
      const takesByApprovalStatus = {};
      let takesCount = 0;
      for (const r of takeRows) {
        const c = Number(r.cnt);
        takesByApprovalStatus[r.approval_status] = c;
        takesCount += c;
      }

      const relWhere = episodeId ? 'WHERE episode_id = ?' : '';
      const relParams = episodeId ? [episodeId] : [];
      const relCountRow = db.queryOne(`SELECT COUNT(*) AS cnt FROM releases ${relWhere}`, relParams);
      const releasesCount = Number(relCountRow?.cnt || 0);
      const latestRelease = db.queryOne(
        `SELECT release_id, episode_id, manifest_revision, master_artifact_id, master_sha256, aggregate_verdict, created_at FROM releases ${relWhere} ORDER BY created_at DESC LIMIT 1`,
        relParams
      );

      const qaWhere = episodeId ? 'WHERE episode_id = ?' : '';
      const qaParams = episodeId ? [episodeId] : [];
      const qaRows = db.queryAll(
        `SELECT aggregate_verdict, COUNT(*) AS cnt FROM qa_runs ${qaWhere} GROUP BY aggregate_verdict`,
        qaParams
      );
      const qaRunsByVerdict = {};
      let qaRunsCount = 0;
      for (const r of qaRows) {
        const c = Number(r.cnt);
        qaRunsByVerdict[r.aggregate_verdict] = c;
        qaRunsCount += c;
      }

      let costSummary = null;
      if (projectId) {
        const ledger = new CostLedgerService(db);
        costSummary = ledger.getEpisodeCostReport({
          project_id: projectId,
          episode_id: episodeId,
          approved_master_seconds: flags['approved-seconds'] ? Number(flags['approved-seconds']) : 0,
        });
      }
      result = {
        command_type: 'dashboard',
        verdict: 'PASS',
        exit_code: EXIT_CODES.PASS,
        db_path: path.resolve(String(dbPath)),
        project_id: projectId,
        episode_id: episodeId,
        jobs_by_state: jobsByState,
        takes_count: takesCount,
        takes_by_approval_status: takesByApprovalStatus,
        releases_count: releasesCount,
        latest_release: latestRelease || null,
        qa_runs_count: qaRunsCount,
        qa_runs_by_verdict: qaRunsByVerdict,
        active_holds_count: activeHolds.length,
        active_holds: activeHolds,
        profiles_count: profiles.length,
        profiles,
        review_queue_count: reviewQueue.length,
        review_queue: reviewQueue,
        cost_summary: costSummary,
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    default: {
      result = {
        schema_version: '1.0.0',
        command_type: 'help',
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.ERROR,
        code: 'UNKNOWN_OR_MISSING_COMMAND',
        commands: [
          'doctor',
          'validate-media',
          'edl-compile',
          'nle-export',
          'qa-run',
          'release-check',
          'import-ep01',
          'migrate',
          'backup',
          'restore',
          'cost-report',
          'dashboard',
        ],
        exit_code_contract: EXIT_CODES,
      };
    }
  }

  console.log(JSON.stringify(result, null, 2));
  process.exit(Number.isInteger(result.exit_code) ? result.exit_code : EXIT_CODES.ERROR);
}

try {
  main();
} catch (err) {
  console.log(
    JSON.stringify(
      {
        schema_version: '1.0.0',
        verdict: 'ERROR',
        exit_code: EXIT_CODES.ERROR,
        code: 'INTERNAL_UNEXPECTED_ERROR',
        error: err?.message || String(err),
      },
      null,
      2
    )
  );
  process.exit(EXIT_CODES.ERROR);
}
