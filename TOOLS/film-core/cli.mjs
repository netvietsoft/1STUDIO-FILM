#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.2 Unified CLI
 * Commands:
 *   doctor             Run portability & environment readiness doctor (--dry-run, --no-probe-encoders)
 *   validate-media     Validate image or video media fail-closed (--type image|video, --dialogue-required, ...)
 *   edl-compile        Compile frame-exact rational-FPS EDL (--manifest, --takes, --mode, --out)
 *   nle-export         Export FCP7 XMEML v4 + portable relink manifest (--edl, --stems, --target, --out-xml, --out-manifest)
 *   qa-run             Run unified technical & forensic detector (--master, --policy, --edl, --compare-baseline, --out)
 *   release-check      Run full release gate & anti-spoof approval check (--input, --policy, --out)
 *   vision-qa          Run V3.2 deterministic frame extraction & vision observer (--video, --backend, --out-dir, --out)
 *   audio-qa           Run V3.2 real FFT unwanted-BGM & optional Whisper audio analyzer (--input, --bgm-expected, --out)
 *   contact-sheet      Generate V3.2 Dynamic Divisor Tiling contact sheet (--video|--manifest|--frames, --out-image, --out-json)
 *   calibrate          Evaluate V3.2 corpus v2 calibration & 30/20 holdout metrics (--corpus, --out)
 *   source-import      Import Novel/Story TXT/MD/JSON into SourceWork + SourceSpans (--file|--text, --rights-status, --out)
 *   story-analyze      Build StoryGraph with characters, events & KnowledgeFacts (--input, --out)
 *   adaptation-plan    Build CLOSE/BALANCED/FREE AdaptationBrief & EpisodePlans (--story-graph, --mode, --episodes, --out)
 *   screenplay-compile Compile Fountain screenplay, ScenePlans & ShotPlans (--plan, --story-graph, --source, --episode, --out)
 *   source-rebase      Compute SHA-256 span rebase impact between source revisions (--old-source, --new-source, --bindings, --out)
 *   pipeline-start     Create a durable SQLite pipeline run (--db, --project, --episode, --type, --input, [--auto-run])
 *   pipeline-status    Inspect durable pipeline run & stage checkpoints (--db, --run)
 *   pipeline-list      List durable pipeline runs (--db, [--project], [--episode], [--status])
 *   pipeline-step      Execute one checkpointed stage of a pipeline run (--db, --run)
 *   pipeline-run       Run pipeline until pause, AWAITING_HUMAN_PIN, or terminal (--db, --run)
 *   pipeline-pause     Pause a durable pipeline run (--db, --run, [--reason])
 *   pipeline-resume    Resume a paused/awaiting pipeline run (--db, --run, [--auto-run])
 *   pipeline-retry     Retry a failed/blocked stage (--db, --run, [--stage])
 *   pipeline-cancel    Cancel a pipeline run (--db, --run, [--reason])
 *   pipeline-recover   Recover interrupted RUNNING steps after crash (--db)
 *   import-ep01        Import legacy EP01 as IMPORTED_UNVERIFIED (--project, --dry-run, --policy, --out)
 *   migrate            Run SQLite WAL schema migration (--db, --dry-run, --migrations-dir)
 *   backup             Hot WAL SQLite backup + SHA-256 manifest (--db, --out, --manifest)
 *   restore            Integrity-verified SQLite restore (--backup, --target, --manifest)
 *   cost-report        Episode/project cost & exposure report (--db, --project, --episode, --approved-seconds)
 *   dashboard          Operations & BO episode dashboard snapshot (--db, --project, --episode)
 *
 * Exit codes: 0=PASS, 2=FAIL, 3=REVIEW, 4=BLOCKED, 1=unexpected error/usage.
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO hardcoded drive paths.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES, runDoctor, resolveConfig } from './runtime/doctor.mjs';
import { validateImageMedia, validateVideoMedia } from './postprod/media-validator.mjs';
import { compileEdl } from './postprod/edl-compiler.mjs';
import { exportNlePackage } from './postprod/nle-export.mjs';
import { runTechnicalQa, runReleaseCheckFromFile } from './quality/cli.mjs';
import { observeVideoFrames } from './quality/vision/vision-observer.mjs';
import { loadCorpusV2, evaluateCalibrationCorpus, recordHumanVerdict } from './quality/calibration.mjs';
import {
  importSourceWork,
  analyzeStoryGraph,
  planAdaptation,
  compileScreenplayAndShots,
  computeSourceRebaseImpact,
} from './adaptation/index.mjs';
import { PipelineOrchestrator } from './orchestrator/index.mjs';
import { importLegacyEp01, SeriesManager } from './series/index.mjs';
import { CostLedgerService } from './finance/cost-ledger.mjs';

const require = createRequire(import.meta.url);
const { FilmCoreDb } = require('./runtime/db.cjs');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_STUDIO_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_POLICY_PATH = path.resolve(__dirname, 'quality', 'policies', 'pilot-1080p-v1.json');
const AUDIO_ANALYZER_PY = path.resolve(__dirname, 'quality', 'audio', 'audio-analyzer.py');
const CONTACT_SHEET_PY = path.resolve(__dirname, 'quality', 'evidence', 'contact-sheet.py');

function parseRationalFps(rawFps) {
  if (!rawFps) return { num: 24, den: 1 };
  const s = String(rawFps).trim();
  if (s.includes('/')) {
    const [n, d] = s.split('/').map((x) => Number(x.trim()));
    if (Number.isInteger(n) && Number.isInteger(d) && n > 0 && d > 0) return { num: n, den: d };
  }
  const num = Number(s);
  if (Number.isInteger(num) && num > 0) return { num, den: 1 };
  return { num: 24, den: 1 };
}

function runPythonJsonTool(pythonBin, scriptPath, scriptArgs, commandType, timeoutMs = 180000) {
  const res = spawnSync(pythonBin, ['-B', scriptPath, ...scriptArgs], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 50 * 1024 * 1024,
  });
  if (res.error) {
    return {
      schema_version: '1.0.0',
      command_type: commandType,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: res.error.code === 'ETIMEDOUT' ? 'TOOL_TIMEOUT' : 'TOOL_EXEC_FAILED',
      reason: res.error.message,
    };
  }
  try {
    const parsed = JSON.parse(String(res.stdout || '').trim());
    return {
      command_type: commandType,
      ...parsed,
      exit_code: Number.isInteger(parsed.exit_code)
        ? parsed.exit_code
        : EXIT_CODES[parsed.verdict] ?? EXIT_CODES.ERROR,
    };
  } catch (e) {
    return {
      schema_version: '1.0.0',
      command_type: commandType,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'TOOL_INVALID_JSON',
      reason: `${path.basename(scriptPath)} returned invalid JSON (exit ${res.status}): ${String(res.stderr || e.message).slice(0, 400)}`,
    };
  }
}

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

async function main() {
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
        trustedServicePrincipals: flags['trusted-service-principals']
          ? String(flags['trusted-service-principals']).split(',').map((s) => s.trim()).filter(Boolean)
          : null,
        dbPath: flags['db-path'] || flags.db || null,
        cacheDir: flags['cache-dir'] || null,
        baseDir: flags['base-dir'] || null,
        studioRoot: flags['studio-root'] || null,
      });
      break;
    }

    case 'vision-qa': {
      const videoPath = flags.video || flags.input || positionals[0] || null;
      if (!videoPath) {
        result = {
          command_type: 'vision-qa',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_VIDEO_ARG',
          usage: 'node TOOLS/film-core/cli.mjs vision-qa --video <file> [--backend local_deterministic|vlm_http] [--out-dir <dir>] [--fps 1] [--max-frames 12] [--dry-run] [--out <json>]',
        };
        break;
      }
      const shotManifest = flags.manifest
        ? readJsonFile(flags.manifest)
        : (flags['shot-id'] ? { shot_id: String(flags['shot-id']), take_id: flags['take-id'] ? String(flags['take-id']) : null } : null);
      const goldenAnnotations = flags.golden ? readJsonFile(flags.golden) : null;
      const vlmConfig = flags['dry-run'] || flags['vlm-endpoint'] || flags['vlm-model']
        ? {
            dryRun: Boolean(flags['dry-run']),
            endpoint: flags['vlm-endpoint'] || undefined,
            model: flags['vlm-model'] || undefined,
          }
        : null;
      result = {
        command_type: 'vision-qa',
        ...(await observeVideoFrames({
          videoPath,
          shotManifest,
          outDir: flags['out-dir'] || null,
          backend: flags.backend || 'local_deterministic',
          fps: flags.fps ? Number(flags.fps) : 1.0,
          maxFrames: flags['max-frames'] ? Number(flags['max-frames']) : 12,
          madPeaks: flags['mad-peaks'] ? Number(flags['mad-peaks']) : 3,
          format: flags.format || 'png',
          goldenAnnotations,
          vlmConfig,
          config,
        })),
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'audio-qa': {
      const inputPath = flags.input || flags.file || positionals[0] || null;
      if (!inputPath) {
        result = {
          command_type: 'audio-qa',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_AUDIO_INPUT',
          usage: 'node TOOLS/film-core/cli.mjs audio-qa --input <file> [--bgm-expected true|false] [--enable-whisper] [--whisper-language auto] [--out <json>]',
        };
        break;
      }
      const pyArgs = ['--input', path.resolve(String(inputPath))];
      if (flags['bgm-expected'] !== undefined) {
        pyArgs.push('--bgm-expected', String(flags['bgm-expected']));
      }
      if (flags['enable-whisper']) {
        pyArgs.push('--enable-whisper');
      }
      if (flags['whisper-language']) {
        pyArgs.push('--whisper-language', String(flags['whisper-language']));
      }
      if (flags.ffmpeg || config.ffmpegBin) {
        pyArgs.push('--ffmpeg', String(flags.ffmpeg || config.ffmpegBin));
      }
      if (flags.ffprobe || config.ffprobeBin) {
        pyArgs.push('--ffprobe', String(flags.ffprobe || config.ffprobeBin));
      }
      if (flags.out) {
        pyArgs.push('--out', path.resolve(String(flags.out)));
      }
      result = runPythonJsonTool(flags.python || config.pythonBin, AUDIO_ANALYZER_PY, pyArgs, 'audio-qa');
      break;
    }

    case 'contact-sheet': {
      const outImage = flags['out-image'] || flags.out || null;
      const hasInput = Boolean(flags.video || flags.manifest || flags.frames || positionals[0]);
      if (!outImage || !hasInput) {
        result = {
          command_type: 'contact-sheet',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_CONTACT_SHEET_ARGS',
          usage: 'node TOOLS/film-core/cli.mjs contact-sheet (--video <mp4> | --manifest <frames.json> | --frames <p1,p2>) --out-image <sheet.jpg|png> [--out-json <meta.json>]',
        };
        break;
      }
      const pyArgs = ['--out-image', path.resolve(String(outImage))];
      if (flags.manifest) {
        pyArgs.push('--manifest', path.resolve(String(flags.manifest)));
      } else if (flags.frames) {
        const frameList = String(flags.frames).split(',').map((f) => path.resolve(f.trim())).filter(Boolean);
        pyArgs.push('--frames', ...frameList);
      } else {
        pyArgs.push('--video', path.resolve(String(flags.video || positionals[0])));
      }
      if (flags['out-json']) pyArgs.push('--out-json', path.resolve(String(flags['out-json'])));
      if (flags['shot-id']) pyArgs.push('--shot-id', String(flags['shot-id']));
      if (flags['take-id']) pyArgs.push('--take-id', String(flags['take-id']));
      if (flags['cell-width']) pyArgs.push('--cell-width', String(flags['cell-width']));
      if (flags['cell-height']) pyArgs.push('--cell-height', String(flags['cell-height']));
      if (flags.fps) pyArgs.push('--fps', String(flags.fps));
      if (flags['max-frames']) pyArgs.push('--max-frames', String(flags['max-frames']));
      if (flags.ffmpeg || config.ffmpegBin) pyArgs.push('--ffmpeg', String(flags.ffmpeg || config.ffmpegBin));
      if (flags.ffprobe || config.ffprobeBin) pyArgs.push('--ffprobe', String(flags.ffprobe || config.ffprobeBin));
      result = runPythonJsonTool(flags.python || config.pythonBin, CONTACT_SHEET_PY, pyArgs, 'contact-sheet');
      break;
    }

    case 'calibrate': {
      const corpusPath = flags.corpus || positionals[0] || null;
      if (!corpusPath) {
        result = {
          command_type: 'calibrate',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_CORPUS_ARG',
          usage: 'node TOOLS/film-core/cli.mjs calibrate --corpus <corpus-v2.jsonl> [--record <verdict.json>] [--min-samples 50] [--out <report.json>]',
        };
        break;
      }
      if (flags.record) {
        const recObj = readJsonFile(flags.record);
        const recRes = recordHumanVerdict(corpusPath, recObj);
        if (!recRes.ok) {
          result = { command_type: 'calibrate', ...recRes };
          writeOutIfRequested(flags.out, result);
          break;
        }
      }
      const loaded = loadCorpusV2(corpusPath);
      if (!loaded.ok && loaded.code === 'CORPUS_NOT_FOUND') {
        result = {
          command_type: 'calibrate',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: loaded.code,
          path: loaded.path,
          calibration_ready: false,
          coverage_n: 0,
        };
        writeOutIfRequested(flags.out, result);
        break;
      }
      const evalRes = evaluateCalibrationCorpus(loaded.records, {
        minSamples: flags['min-samples'] ? Number(flags['min-samples']) : 50,
        calibrationTarget: flags['calibration-target'] ? Number(flags['calibration-target']) : 30,
        holdoutTarget: flags['holdout-target'] ? Number(flags['holdout-target']) : 20,
        maxFalsePassRate: flags['max-false-pass-rate'] ? Number(flags['max-false-pass-rate']) : 0.05,
        seed: flags.seed ? String(flags.seed) : 'film-core-corpus-v2',
      });
      if (loaded.invalid_lines.length > 0) {
        evalRes.verdict = 'BLOCKED';
        evalRes.exit_code = EXIT_CODES.BLOCKED;
        evalRes.calibration_ready = false;
        evalRes.invalid_lines = loaded.invalid_lines;
        if (!evalRes.reason_codes.includes('CORPUS_HAS_INVALID_LINES')) {
          evalRes.reason_codes.push('CORPUS_HAS_INVALID_LINES');
        }
      }
      result = {
        command_type: 'calibrate',
        corpus_path: loaded.path,
        ...evalRes,
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'source-import': {
      const filePath = flags.file || flags.input || positionals[0] || null;
      const inlineText = flags.text || null;
      if (!filePath && !inlineText) {
        result = {
          command_type: 'source-import',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_SOURCE_INPUT',
          usage: 'node TOOLS/film-core/cli.mjs source-import (--file <novel.txt|md|json> | --text "...") [--title "..."] [--author "..."] [--language vi|en] [--rights-status APPROVED_ORIGINAL] [--out <source.json>]',
        };
        break;
      }
      result = {
        command_type: 'source-import',
        ...importSourceWork({
          filePath: filePath ? path.resolve(String(filePath)) : null,
          text: inlineText,
          title: flags.title || null,
          author: flags.author || null,
          language: flags.language || 'vi',
          rightsStatus: flags['rights-status'] || 'APPROVED_ORIGINAL',
          rightsEvidence: flags['rights-evidence'] || null,
          sourceWorkId: flags['source-work-id'] || null,
          revisionNumber: flags.revision ? Number(flags.revision) : 1,
        }),
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'story-analyze': {
      const inputPath = flags.input || flags.source || positionals[0] || null;
      if (!inputPath) {
        result = {
          command_type: 'story-analyze',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_STORY_INPUT',
          usage: 'node TOOLS/film-core/cli.mjs story-analyze --input <source-import.json> [--out <story-graph.json>]',
        };
        break;
      }
      const src = readJsonFile(inputPath);
      result = {
        command_type: 'story-analyze',
        ...analyzeStoryGraph({
          sourceRevision: src.source_revision || src.sourceRevision || null,
          sourceSpans: src.source_spans || src.sourceSpans || null,
          sourceWork: src.source_work || src.sourceWork || null,
          characterHints: src.character_hints || [],
          eventHints: src.event_hints || [],
          knowledgeHints: src.knowledge_hints || [],
        }),
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'adaptation-plan': {
      const sgPath = flags['story-graph'] || flags.input || positionals[0] || null;
      if (!sgPath) {
        result = {
          command_type: 'adaptation-plan',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_STORY_GRAPH_ARG',
          usage: 'node TOOLS/film-core/cli.mjs adaptation-plan --story-graph <story-graph.json> [--mode CLOSE|BALANCED|FREE] [--episodes 3] [--decisions <decisions.json>] [--out <plan.json>]',
        };
        break;
      }
      const sgDoc = readJsonFile(sgPath);
      const decisions = flags.decisions ? readJsonFile(flags.decisions) : [];
      result = {
        command_type: 'adaptation-plan',
        ...planAdaptation({
          storyGraph: sgDoc.story_graph || sgDoc,
          fidelityMode: String(flags.mode || flags['fidelity-mode'] || 'BALANCED').toUpperCase(),
          targetEpisodes: flags.episodes || flags['target-episodes'] ? Number(flags.episodes || flags['target-episodes']) : 3,
          targetEpisodeDurationSec: flags.duration ? Number(flags.duration) : 180,
          decisions: Array.isArray(decisions) ? decisions : (decisions.decisions || []),
        }),
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'screenplay-compile': {
      const planPath = flags.plan || flags['adaptation-plan'] || positionals[0] || null;
      const sgPath = flags['story-graph'] || null;
      const srcPath = flags.source || null;
      if (!planPath || !sgPath) {
        result = {
          command_type: 'screenplay-compile',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_SCREENPLAY_COMPILE_ARGS',
          usage: 'node TOOLS/film-core/cli.mjs screenplay-compile --plan <plan.json> --story-graph <story-graph.json> [--source <source-import.json>] [--episode 1] [--fps 24/1] [--out <pack.json>] [--out-fountain <ep01.fountain>]',
        };
        break;
      }
      const planDoc = readJsonFile(planPath);
      const sgDoc = readJsonFile(sgPath);
      const srcDoc = srcPath ? readJsonFile(srcPath) : null;
      result = {
        command_type: 'screenplay-compile',
        ...compileScreenplayAndShots({
          adaptationPlan: planDoc,
          storyGraph: sgDoc.story_graph || sgDoc,
          sourceSpans: srcDoc ? (srcDoc.source_spans || srcDoc.sourceSpans || []) : [],
          episodeNumber: flags.episode || flags['episode-number'] ? Number(flags.episode || flags['episode-number']) : 1,
          fps: parseRationalFps(flags.fps),
          defaultShotSec: flags['shot-sec'] ? Number(flags['shot-sec']) : 7.5,
        }),
      };
      writeOutIfRequested(flags.out, result);
      if (flags['out-fountain'] && result.ok && typeof result.fountain_text === 'string') {
        fs.mkdirSync(path.dirname(path.resolve(flags['out-fountain'])), { recursive: true });
        fs.writeFileSync(flags['out-fountain'], result.fountain_text, 'utf8');
      }
      break;
    }

    case 'source-rebase': {
      const oldPath = flags['old-source'] || null;
      const newPath = flags['new-source'] || null;
      const bindingsPath = flags.bindings || flags.screenplay || null;
      if (!oldPath || !newPath || !bindingsPath) {
        result = {
          command_type: 'source-rebase',
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_SOURCE_REBASE_ARGS',
          usage: 'node TOOLS/film-core/cli.mjs source-rebase --old-source <rev1.json> --new-source <rev2.json> --bindings <screenplay-pack.json> [--out <rebase.json>]',
        };
        break;
      }
      const oldDoc = readJsonFile(oldPath);
      const newDoc = readJsonFile(newPath);
      const bindDoc = readJsonFile(bindingsPath);
      result = {
        command_type: 'source-rebase',
        ...computeSourceRebaseImpact({
          oldRevision: oldDoc.source_revision || oldDoc.sourceRevision || null,
          newRevision: newDoc.source_revision || newDoc.sourceRevision || null,
          oldSpans: oldDoc.source_spans || oldDoc.sourceSpans || [],
          newSpans: newDoc.source_spans || newDoc.sourceSpans || [],
          adaptationBindings: Array.isArray(bindDoc) ? bindDoc : (bindDoc.adaptation_bindings || []),
        }),
      };
      writeOutIfRequested(flags.out, result);
      break;
    }

    case 'pipeline-start':
    case 'pipeline-status':
    case 'pipeline-list':
    case 'pipeline-step':
    case 'pipeline-run':
    case 'pipeline-pause':
    case 'pipeline-resume':
    case 'pipeline-retry':
    case 'pipeline-cancel':
    case 'pipeline-recover': {
      const dbPath = flags.db || config.runtimeDbPath || process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH;
      if (!dbPath) {
        result = {
          command_type: command,
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'MISSING_DB_FLAG',
          usage: `node TOOLS/film-core/cli.mjs ${command} --db <runtime.sqlite> ...`,
        };
        break;
      }
      const orch = new PipelineOrchestrator({
        dbPath: path.resolve(String(dbPath)),
        policyPath: flags.policy ? path.resolve(String(flags.policy)) : DEFAULT_POLICY_PATH,
        studioRoot: flags['studio-root'] || config.studioRoot || DEFAULT_STUDIO_ROOT,
        workRoot: flags['work-root'] ? path.resolve(String(flags['work-root'])) : null,
        config,
      });

      const mapPipelineExit = (resObj) => {
        if (!resObj) return EXIT_CODES.ERROR;
        if (Number.isInteger(resObj.exit_code)) return resObj.exit_code;
        const st = String(resObj.run?.status || resObj.status || '').toUpperCase();
        if (!resObj.ok) {
          if (resObj.status === 403 || resObj.status === 409) return EXIT_CODES.FAIL;
          if (st === 'BLOCKED') return EXIT_CODES.BLOCKED;
          if (st === 'AWAITING_HUMAN_PIN') return EXIT_CODES.REVIEW;
          return EXIT_CODES.FAIL;
        }
        if (st === 'AWAITING_HUMAN_PIN') return EXIT_CODES.REVIEW;
        if (st === 'BLOCKED') return EXIT_CODES.BLOCKED;
        if (st === 'FAILED') return EXIT_CODES.FAIL;
        return EXIT_CODES.PASS;
      };

      const runId = flags.run || flags['run-id'] || positionals[0] || null;
      let opRes;
      if (command === 'pipeline-start') {
        const projectId = flags.project || null;
        const episodeId = flags.episode || null;
        const pipelineType = flags.type || flags['pipeline-type'] || null;
        if (!projectId || !episodeId || !pipelineType) {
          result = {
            command_type: command,
            verdict: 'BLOCKED',
            exit_code: EXIT_CODES.BLOCKED,
            code: 'MISSING_PIPELINE_START_ARGS',
            usage: 'node TOOLS/film-core/cli.mjs pipeline-start --db <runtime.sqlite> --project <id> --episode <id> --type <novel_to_film_offline|episode_postprod_qa|full_film_pipeline> [--input <input.json>] [--idempotency-key <key>] [--auto-run]',
          };
          break;
        }
        const inputObj = flags.input ? readJsonFile(flags.input) : {};
        opRes = orch.createPipelineRun({
          run_id: flags.run || flags['run-id'] || null,
          project_id: String(projectId),
          episode_id: String(episodeId),
          pipeline_type: String(pipelineType),
          idempotency_key: flags['idempotency-key'] ? String(flags['idempotency-key']) : null,
          input: inputObj,
          max_attempts: flags['max-attempts'] ? Number(flags['max-attempts']) : 3,
          actor: flags.actor ? String(flags.actor) : 'cli-orchestrator',
        });
        if (opRes.ok && flags['auto-run']) {
          const ran = await orch.runUntilPause(opRes.run.run_id);
          opRes = { ...ran, idempotent: Boolean(opRes.idempotent) };
        }
      } else if (command === 'pipeline-list') {
        const runs = orch.listPipelineRuns({
          project_id: flags.project ? String(flags.project) : null,
          episode_id: flags.episode ? String(flags.episode) : null,
          status: flags.status ? String(flags.status).toUpperCase() : null,
          pipeline_type: flags.type ? String(flags.type) : null,
          limit: flags.limit ? Number(flags.limit) : 50,
        });
        opRes = { ok: true, count: runs.length, runs };
      } else if (command === 'pipeline-recover') {
        opRes = orch.recoverInterruptedRuns({
          actor: flags.actor ? String(flags.actor) : 'cli-recovery',
        });
      } else {
        if (!runId) {
          result = {
            command_type: command,
            verdict: 'BLOCKED',
            exit_code: EXIT_CODES.BLOCKED,
            code: 'MISSING_RUN_ID',
            usage: `node TOOLS/film-core/cli.mjs ${command} --db <runtime.sqlite> --run <run_id>`,
          };
          break;
        }
        if (command === 'pipeline-status') {
          const loaded = orch.getPipelineRun(String(runId));
          opRes = loaded
            ? { ok: true, ...loaded }
            : { ok: false, status: 404, code: 'PIPELINE_RUN_NOT_FOUND', message: `Pipeline run not found: ${runId}` };
        } else if (command === 'pipeline-step') {
          opRes = await orch.stepPipeline(String(runId));
        } else if (command === 'pipeline-run') {
          opRes = await orch.runUntilPause(String(runId));
        } else if (command === 'pipeline-pause') {
          opRes = orch.pausePipeline(String(runId), {
            actor: flags.actor ? String(flags.actor) : 'operator',
            reason: flags.reason ? String(flags.reason) : 'pause_requested',
          });
        } else if (command === 'pipeline-resume') {
          opRes = orch.resumePipeline(String(runId), {
            actor: flags.actor ? String(flags.actor) : 'operator',
          });
          if (opRes.ok && flags['auto-run']) {
            opRes = await orch.runUntilPause(String(runId));
          }
        } else if (command === 'pipeline-retry') {
          opRes = orch.retryFailedStep(String(runId), {
            stage_name: flags.stage ? String(flags.stage) : null,
            actor: flags.actor ? String(flags.actor) : 'operator',
            reason: flags.reason ? String(flags.reason) : 'manual_retry',
          });
        } else if (command === 'pipeline-cancel') {
          opRes = orch.cancelPipeline(String(runId), {
            actor: flags.actor ? String(flags.actor) : 'operator',
            reason: flags.reason ? String(flags.reason) : 'cancelled',
          });
        }
      }
      const exitCode = mapPipelineExit(opRes);
      const verdict =
        exitCode === EXIT_CODES.PASS
          ? 'PASS'
          : exitCode === EXIT_CODES.REVIEW
            ? 'REVIEW'
            : exitCode === EXIT_CODES.BLOCKED
              ? 'BLOCKED'
              : 'FAIL';
      result = {
        command_type: command,
        verdict,
        exit_code: exitCode,
        ...opRes,
      };
      writeOutIfRequested(flags.out, result);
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
          'vision-qa',
          'audio-qa',
          'contact-sheet',
          'calibrate',
          'source-import',
          'story-analyze',
          'adaptation-plan',
          'screenplay-compile',
          'source-rebase',
          'pipeline-start',
          'pipeline-status',
          'pipeline-list',
          'pipeline-step',
          'pipeline-run',
          'pipeline-pause',
          'pipeline-resume',
          'pipeline-retry',
          'pipeline-cancel',
          'pipeline-recover',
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

main().catch((err) => {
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
});
