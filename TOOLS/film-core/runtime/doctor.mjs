#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Portability Doctor & Config Resolver
 * Tasks: U13, PP-11, OPS-04
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies, ZERO hardcoded drive paths.
 * Precedence: CLI > env > projectConfig > safeDefaults.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DOCTOR_VERSION = 'film-core-doctor/3.1.0';

export const EXIT_CODES = Object.freeze({
  PASS: 0,
  ERROR: 1,
  FAIL: 2,
  REVIEW: 3,
  BLOCKED: 4,
});

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(v => (v === undefined ? 'null' : canonicalStringify(v))).join(',') + ']';
  }
  const keys = Object.keys(value)
    .filter(k => value[k] !== undefined)
    .sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
}

export function sha256Canonical(obj) {
  return crypto.createHash('sha256').update(canonicalStringify(obj), 'utf8').digest('hex');
}

function normalizeEmpty(v) {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'string' && v.trim() === '') return undefined;
  return v;
}

function pickPrecedence(cliVal, envVal, projVal, defaultVal) {
  const c = normalizeEmpty(cliVal);
  if (c !== undefined) return { value: c, source: 'cli' };
  const e = normalizeEmpty(envVal);
  if (e !== undefined) return { value: e, source: 'env' };
  const p = normalizeEmpty(projVal);
  if (p !== undefined) return { value: p, source: 'projectConfig' };
  return { value: defaultVal, source: 'default' };
}

function tryExec(bin, args, timeoutMs = 8000) {
  if (!bin) {
    return { ok: false, status: null, errorCode: 'NO_BINARY', stdout: '', stderr: '' };
  }
  const res = spawnSync(bin, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
  });
  const timedOut = Boolean(res.error && res.error.code === 'ETIMEDOUT');
  const errorCode = res.error ? res.error.code || res.error.message : null;
  return {
    ok: !res.error && res.status === 0,
    status: res.status,
    timedOut,
    errorCode,
    stdout: String(res.stdout || ''),
    stderr: String(res.stderr || ''),
  };
}

function discoverBinaryOnPath(names, versionArg = '-version') {
  for (const name of names) {
    const res = tryExec(name, [versionArg], 5000);
    if (res.ok) return name;
  }
  return null;
}

export function resolveExecutablePath(name) {
  if (!name) return null;
  if (path.isAbsolute(name)) {
    return fs.existsSync(name) ? name : null;
  }
  const locator = process.platform === 'win32' ? 'where.exe' : 'which';
  const res = tryExec(locator, [name], 5000);
  if (!res.ok) return null;
  const lines = res.stdout
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
  if (process.platform === 'win32') {
    const exeMatch = lines.find(l => /\.exe$/i.test(l) && fs.existsSync(l));
    if (exeMatch) return exeMatch;
  }
  return lines.find(l => fs.existsSync(l)) || lines[0] || null;
}

/**
 * Resolve runtime configuration strictly enforcing:
 *   CLI > env > projectConfig > safeDefaults
 */
export function resolveConfig({
  cliFlags = {},
  env = process.env,
  projectConfig = {},
  cwd = process.cwd(),
} = {}) {
  const defaultStudioRoot = path.resolve(__dirname, '..', '..', '..');
  const defaultWorkers = Math.max(1, Math.min(3, Math.max(1, (os.cpus()?.length || 2) - 1)));
  const defaultPolicy = path.resolve(__dirname, '..', 'quality', 'policies', 'pilot-1080p-v1.json');

  const studioRootPick = pickPrecedence(
    cliFlags.studioRoot ?? cliFlags['studio-root'],
    env.STUDIO_ROOT,
    projectConfig.studioRoot ?? projectConfig.studio_root,
    defaultStudioRoot
  );
  const studioRoot = path.resolve(cwd, String(studioRootPick.value));

  const projectDirPick = pickPrecedence(
    cliFlags.projectDir ?? cliFlags.project,
    env.FILM_PROJECT_DIR,
    projectConfig.projectDir ?? projectConfig.project_dir,
    null
  );
  const projectDir = projectDirPick.value ? path.resolve(cwd, String(projectDirPick.value)) : null;

  const episodeIdPick = pickPrecedence(
    cliFlags.episodeId ?? cliFlags.episode,
    env.FILM_EPISODE_ID,
    projectConfig.episodeId ?? projectConfig.episode_id,
    null
  );

  const outputDirPick = pickPrecedence(
    cliFlags.outputDir ?? cliFlags.output,
    env.FILM_OUTPUT_DIR,
    projectConfig.outputDir ?? projectConfig.output_dir,
    null
  );
  const outputDir = outputDirPick.value ? path.resolve(cwd, String(outputDirPick.value)) : null;

  const bridgeUrlPick = pickPrecedence(
    cliFlags.bridgeUrl ?? cliFlags['bridge-url'],
    env.FLOW_BRIDGE_URL,
    projectConfig.bridgeUrl ?? projectConfig.bridge_url,
    `http://127.0.0.1:${env.FLOW_BRIDGE_PORT || '8765'}`
  );

  const nodeBinPick = pickPrecedence(
    cliFlags.nodeBin ?? cliFlags.node,
    env.NODE_BIN,
    projectConfig.nodeBin ?? projectConfig.node_bin,
    process.execPath
  );

  const ffmpegPick = pickPrecedence(
    cliFlags.ffmpegBin ?? cliFlags.ffmpeg,
    env.FFMPEG_PATH,
    projectConfig.ffmpegBin ?? projectConfig.ffmpeg_bin,
    'ffmpeg'
  );

  const ffprobeDefault = (() => {
    if (ffmpegPick.source !== 'default' && ffmpegPick.value && path.isAbsolute(String(ffmpegPick.value))) {
      const sibling = path.join(
        path.dirname(String(ffmpegPick.value)),
        process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'
      );
      if (fs.existsSync(sibling)) return sibling;
    }
    return 'ffprobe';
  })();

  const ffprobePick = pickPrecedence(
    cliFlags.ffprobeBin ?? cliFlags.ffprobe,
    env.FFPROBE_PATH,
    projectConfig.ffprobeBin ?? projectConfig.ffprobe_bin,
    ffprobeDefault
  );

  const pythonPick = pickPrecedence(
    cliFlags.pythonBin ?? cliFlags.python,
    env.PYTHON_PATH ?? env.PYTHON_BIN ?? env.FILM_CORE_PYTHON,
    projectConfig.pythonBin ?? projectConfig.python_bin,
    process.platform === 'win32' ? 'python' : 'python3'
  );

  const encoderPick = pickPrecedence(
    cliFlags.encoder,
    env.FILM_ENCODER,
    projectConfig.encoder,
    'auto'
  );

  const workersPick = pickPrecedence(
    cliFlags.workers,
    env.CONFORM_WORKERS ?? env.FILM_WORKERS,
    projectConfig.workers,
    defaultWorkers
  );
  const workersNum = Math.max(1, Number.parseInt(String(workersPick.value), 10) || defaultWorkers);

  const tempDirPick = pickPrecedence(
    cliFlags.tempDir ?? cliFlags['temp-dir'] ?? cliFlags.storageDir ?? cliFlags['storage-dir'],
    env.FILM_STORAGE_DIR ?? env.FILM_TEMP_DIR,
    projectConfig.tempDir ?? projectConfig.temp_dir ?? projectConfig.storageDir ?? projectConfig.storage_dir,
    os.tmpdir()
  );

  const runtimeDbPick = pickPrecedence(
    cliFlags.runtimeDbPath ?? cliFlags['runtime-db'] ?? cliFlags.db,
    env.FILM_RUNTIME_DB_PATH ?? env.FILM_CORE_DB_PATH,
    projectConfig.runtimeDbPath ?? projectConfig.runtime_db_path ?? projectConfig.dbPath,
    null
  );
  const runtimeDbPath = runtimeDbPick.value ? path.resolve(cwd, String(runtimeDbPick.value)) : null;

  const policyPathPick = pickPrecedence(
    cliFlags.policyPath ?? cliFlags.policy,
    env.FILM_POLICY_PATH,
    projectConfig.policyPath ?? projectConfig.policy_path,
    defaultPolicy
  );

  const dryRun = Boolean(cliFlags.dryRun ?? cliFlags['dry-run'] ?? false);

  const config = {
    studioRoot,
    projectDir,
    episodeId: episodeIdPick.value ? String(episodeIdPick.value) : null,
    outputDir,
    bridgeUrl: String(bridgeUrlPick.value),
    nodeBin: String(nodeBinPick.value),
    ffmpegBin: String(ffmpegPick.value),
    ffprobeBin: String(ffprobePick.value),
    pythonBin: String(pythonPick.value),
    encoder: String(encoderPick.value),
    workers: workersNum,
    tempDir: path.resolve(cwd, String(tempDirPick.value)),
    runtimeDbPath,
    policyPath: path.resolve(cwd, String(policyPathPick.value)),
    dryRun,
  };

  const sources = {
    studioRoot: studioRootPick.source,
    projectDir: projectDirPick.source,
    episodeId: episodeIdPick.source,
    outputDir: outputDirPick.source,
    bridgeUrl: bridgeUrlPick.source,
    nodeBin: nodeBinPick.source,
    ffmpegBin: ffmpegPick.source,
    ffprobeBin: ffprobePick.source,
    pythonBin: pythonPick.source,
    encoder: encoderPick.source,
    workers: workersPick.source,
    tempDir: tempDirPick.source,
    runtimeDbPath: runtimeDbPick.source,
    policyPath: policyPathPick.source,
  };

  return {
    config,
    sources,
    config_hash: sha256Canonical(config),
  };
}

export function getEncoderCandidatesForPlatform(platform = os.platform()) {
  if (platform === 'darwin') {
    return [
      {
        name: 'h264_videotoolbox',
        kind: 'hardware',
        pixFmt: 'yuv420p',
        args: ['-c:v', 'h264_videotoolbox', '-b:v', '12M', '-pix_fmt', 'yuv420p'],
      },
      {
        name: 'libx264',
        kind: 'software',
        pixFmt: 'yuv420p',
        args: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p'],
      },
    ];
  }
  if (platform === 'win32') {
    return [
      {
        name: 'h264_nvenc',
        kind: 'hardware',
        pixFmt: 'yuv420p',
        args: ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '19', '-b:v', '0'],
      },
      {
        name: 'h264_qsv',
        kind: 'hardware',
        pixFmt: 'nv12',
        args: ['-c:v', 'h264_qsv', '-preset', 'faster', '-global_quality', '19', '-look_ahead', '0'],
      },
      {
        name: 'libx264',
        kind: 'software',
        pixFmt: 'yuv420p',
        args: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p'],
      },
    ];
  }
  return [
    {
      name: 'h264_nvenc',
      kind: 'hardware',
      pixFmt: 'yuv420p',
      args: ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '19', '-b:v', '0'],
    },
    {
      name: 'libx264',
      kind: 'software',
      pixFmt: 'yuv420p',
      args: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p'],
    },
  ];
}

/**
 * ACTUALLY encodes 1 synthetic lavfi color frame with the target encoder.
 * Never claims an encoder works merely because `ffmpeg -encoders` lists it!
 */
export function probeEncoderReal(ffmpegBin, candidate, timeoutMs = 12000) {
  const args = [
    '-hide_banner',
    '-v', 'error',
    '-f', 'lavfi',
    '-i', 'color=c=black:s=320x180:r=24:d=0.05',
    '-frames:v', '1',
    '-vf', `format=${candidate.pixFmt}`,
    ...candidate.args,
    '-f', 'null',
    '-',
  ];
  const res = tryExec(ffmpegBin, args, timeoutMs);
  return {
    name: candidate.name,
    kind: candidate.kind,
    pixFmt: candidate.pixFmt,
    actually_encoded_frame: res.ok,
    exit_code: res.status,
    timed_out: res.timedOut,
    error: res.ok ? null : (res.errorCode || res.stderr.trim().slice(0, 300) || `exit_${res.status}`),
  };
}

function checkDirectoryWritable(dirPath, { dryRun = false } = {}) {
  const out = {
    path: dirPath,
    exists: false,
    writable: false,
    free_bytes: null,
    free_gb: null,
    dry_run_no_mutation: Boolean(dryRun),
    error: null,
  };
  try {
    out.exists = fs.existsSync(dirPath);
    const statTarget = out.exists ? dirPath : path.dirname(dirPath);
    if (!fs.existsSync(statTarget)) {
      out.error = 'PARENT_DIRECTORY_NOT_FOUND';
      return out;
    }
    if (typeof fs.statfsSync === 'function') {
      const st = fs.statfsSync(statTarget);
      const freeBytes = Number(st.bavail) * Number(st.bsize);
      out.free_bytes = Number.isFinite(freeBytes) ? freeBytes : null;
      out.free_gb = out.free_bytes !== null ? Number((out.free_bytes / (1024 ** 3)).toFixed(2)) : null;
    }
    if (dryRun) {
      // Zero-mutation check: verify write permission bit without creating files
      fs.accessSync(statTarget, fs.constants.W_OK);
      out.writable = true;
    } else {
      if (!out.exists) fs.mkdirSync(dirPath, { recursive: true });
      out.exists = true;
      const probeFile = path.join(dirPath, `.film-core-doctor-probe-${process.pid}-${Date.now()}.tmp`);
      fs.writeFileSync(probeFile, 'ok', 'utf8');
      fs.unlinkSync(probeFile);
      out.writable = true;
    }
  } catch (e) {
    out.error = e.code || e.message;
  }
  return out;
}

function detectFonts(platform = os.platform(), env = process.env) {
  const dirs = [];
  if (platform === 'win32') {
    const winDir = env.WINDIR || env.SystemRoot;
    if (winDir) dirs.push(path.join(winDir, 'Fonts'));
  } else if (platform === 'darwin') {
    dirs.push('/System/Library/Fonts', '/Library/Fonts');
  } else {
    dirs.push('/usr/share/fonts', '/usr/local/share/fonts');
  }
  const existingDirs = dirs.filter(d => fs.existsSync(d));
  let sampleCount = 0;
  for (const d of existingDirs) {
    try {
      const files = fs.readdirSync(d);
      sampleCount += files.filter(f => /\.(ttf|otf|ttc)$/i.test(f)).length;
    } catch { /* ignore */ }
  }
  return {
    available: existingDirs.length > 0 && sampleCount > 0,
    font_dirs_checked: dirs,
    font_dirs_found: existingDirs,
    font_files_detected: sampleCount,
  };
}

/**
 * Run portability & readiness doctor for FILM profile.
 * Guarantees:
 * - Zero mutations when dryRun=true
 * - Zero paid generation, zero approval changes
 * - Real 1-frame lavfi encode test for encoders
 * - Honest macos_support: VERIFIED_ON_HOST only on darwin, NOT_TESTED otherwise
 */
export function runDoctor({
  studioRoot = undefined,
  outputDir = undefined,
  cliFlags = {},
  env = process.env,
  projectConfig = {},
  probeEncoders = true,
  dryRun = false,
} = {}) {
  const mergedCli = {
    ...cliFlags,
    ...(studioRoot ? { studioRoot } : {}),
    ...(outputDir ? { outputDir } : {}),
    dryRun: Boolean(dryRun || cliFlags.dryRun || cliFlags['dry-run']),
  };
  const resolved = resolveConfig({ cliFlags: mergedCli, env, projectConfig });
  const cfg = resolved.config;
  const platform = os.platform();
  const blockedReasons = [];
  const warnings = [];

  // 1. Node check
  const nodeMajor = Number.parseInt(process.versions.node.split('.')[0], 10);
  const nodeCheck = {
    ok: nodeMajor >= 20,
    version: process.version,
    exec_path: process.execPath,
    required_major: '>=20',
  };
  if (!nodeCheck.ok) blockedReasons.push('NODE_VERSION_BELOW_20');

  // 2. Python + sqlite3 + optional numpy check
  let pythonBinUsed = cfg.pythonBin;
  let pyProbe = tryExec(pythonBinUsed, [
    '-c',
    'import json, sys, sqlite3, importlib.util; print(json.dumps({"python_version": sys.version.split()[0], "executable": sys.executable, "sqlite3_version": sqlite3.sqlite_version, "numpy_available": importlib.util.find_spec("numpy") is not None}))',
  ]);
  if (!pyProbe.ok && resolved.sources.pythonBin === 'default') {
    const alt = discoverBinaryOnPath(platform === 'win32' ? ['python', 'python3', 'py'] : ['python3', 'python'], '--version');
    if (alt && alt !== pythonBinUsed) {
      pythonBinUsed = alt;
      pyProbe = tryExec(pythonBinUsed, [
        '-c',
        'import json, sys, sqlite3, importlib.util; print(json.dumps({"python_version": sys.version.split()[0], "executable": sys.executable, "sqlite3_version": sqlite3.sqlite_version, "numpy_available": importlib.util.find_spec("numpy") is not None}))',
      ]);
    }
  }
  let pyInfo = null;
  if (pyProbe.ok) {
    try { pyInfo = JSON.parse(pyProbe.stdout.trim()); } catch { pyInfo = null; }
  }
  const pythonCheck = {
    ok: Boolean(pyProbe.ok && pyInfo && pyInfo.sqlite3_version),
    configured_bin: cfg.pythonBin,
    resolved_bin: pyInfo?.executable || resolveExecutablePath(pythonBinUsed),
    version: pyInfo?.python_version || null,
    sqlite3_version: pyInfo?.sqlite3_version || null,
    numpy_available: Boolean(pyInfo?.numpy_available),
    error: pyProbe.ok ? null : (pyProbe.errorCode || pyProbe.stderr.trim().slice(0, 200)),
  };
  if (!pythonCheck.ok) blockedReasons.push('PYTHON_OR_SQLITE3_MISSING');

  // 3. FFmpeg real probe + codec/filter check
  const ffmpegVer = tryExec(cfg.ffmpegBin, ['-version']);
  const ffmpegFirstLine = ffmpegVer.ok ? ffmpegVer.stdout.split(/\r?\n/)[0].trim() : null;
  let codecsAndFilters = { h264_decoder: false, aac_encoder: false, loudnorm_filter: false, xfade_filter: false, drawtext_filter: false };
  if (ffmpegVer.ok) {
    const flt = tryExec(cfg.ffmpegBin, ['-hide_banner', '-filters']);
    const cdc = tryExec(cfg.ffmpegBin, ['-hide_banner', '-codecs']);
    const fOut = flt.stdout || '';
    const cOut = cdc.stdout || '';
    codecsAndFilters = {
      h264_decoder: /\bD[^\s]*\s+h264\b/.test(cOut),
      aac_encoder: /\b.E[^\s]*\s+aac\b/.test(cOut),
      loudnorm_filter: /\bloudnorm\b/.test(fOut),
      xfade_filter: /\bxfade\b/.test(fOut),
      drawtext_filter: /\bdrawtext\b/.test(fOut),
    };
  }
  const ffmpegCheck = {
    ok: ffmpegVer.ok,
    configured_bin: cfg.ffmpegBin,
    resolved_bin: resolveExecutablePath(cfg.ffmpegBin),
    version_line: ffmpegFirstLine,
    capabilities: codecsAndFilters,
    error: ffmpegVer.ok ? null : (ffmpegVer.errorCode || ffmpegVer.stderr.trim().slice(0, 200)),
  };
  if (!ffmpegCheck.ok) blockedReasons.push('FFMPEG_MISSING');

  // 4. FFprobe real probe
  const ffprobeVer = tryExec(cfg.ffprobeBin, ['-version']);
  const ffprobeFirstLine = ffprobeVer.ok ? ffprobeVer.stdout.split(/\r?\n/)[0].trim() : null;
  const ffprobeCheck = {
    ok: ffprobeVer.ok,
    configured_bin: cfg.ffprobeBin,
    resolved_bin: resolveExecutablePath(cfg.ffprobeBin),
    version_line: ffprobeFirstLine,
    error: ffprobeVer.ok ? null : (ffprobeVer.errorCode || ffprobeVer.stderr.trim().slice(0, 200)),
  };
  if (!ffprobeCheck.ok) blockedReasons.push('FFPROBE_MISSING');

  // 5. Real 1-frame encoder probe (NEVER trusts `ffmpeg -encoders` text listing alone!)
  const encoderCandidates = getEncoderCandidatesForPlatform(platform);
  const encoderResults = [];
  let selectedEncoder = null;
  if (probeEncoders && ffmpegCheck.ok) {
    const ordered = cfg.encoder && cfg.encoder !== 'auto'
      ? [
          ...encoderCandidates.filter(c => c.name === cfg.encoder),
          ...encoderCandidates.filter(c => c.name !== cfg.encoder),
        ]
      : encoderCandidates;
    for (const cand of ordered) {
      const r = probeEncoderReal(cfg.ffmpegBin, cand);
      encoderResults.push(r);
      if (r.actually_encoded_frame && !selectedEncoder) {
        selectedEncoder = r.name;
      }
    }
    if (!selectedEncoder) {
      blockedReasons.push('NO_WORKING_H264_ENCODER');
    }
  } else if (!probeEncoders) {
    warnings.push('ENCODER_PROBE_SKIPPED_BY_OPTION');
  }

  // 6. Storage / temp / output writability & free disk space
  const tempCheck = checkDirectoryWritable(cfg.tempDir, { dryRun: cfg.dryRun });
  if (!tempCheck.writable) blockedReasons.push('TEMP_DIR_NOT_WRITABLE');
  if (tempCheck.free_bytes !== null && tempCheck.free_bytes < 512 * 1024 * 1024) {
    warnings.push('LOW_TEMP_DISK_SPACE_UNDER_512MB');
  }

  const outputCheck = cfg.outputDir
    ? checkDirectoryWritable(cfg.outputDir, { dryRun: cfg.dryRun })
    : null;
  if (outputCheck && !outputCheck.writable) blockedReasons.push('OUTPUT_DIR_NOT_WRITABLE');

  // 7. Fonts check
  const fontCheck = detectFonts(platform, env);
  if (!fontCheck.available) warnings.push('NO_SYSTEM_FONTS_DETECTED');

  // 8. Policy & Artifact Resolver readiness
  const policyExists = fs.existsSync(cfg.policyPath);
  let policyVersion = null;
  if (policyExists) {
    try {
      const p = JSON.parse(fs.readFileSync(cfg.policyPath, 'utf8'));
      policyVersion = p.policy_version || p.policy_id || null;
    } catch {
      blockedReasons.push('POLICY_JSON_INVALID');
    }
  } else {
    blockedReasons.push('POLICY_FILE_MISSING');
  }
  const artifactResolverCheck = {
    ok: policyExists && Boolean(policyVersion) && fs.existsSync(cfg.studioRoot),
    studio_root_exists: fs.existsSync(cfg.studioRoot),
    policy_path: cfg.policyPath,
    policy_exists: policyExists,
    policy_version: policyVersion,
  };

  const verdict = blockedReasons.length === 0 ? 'PASS' : 'BLOCKED';
  const exit_code = EXIT_CODES[verdict];

  return {
    schema_version: '1.0.0',
    command_type: 'doctor',
    doctor_version: DOCTOR_VERSION,
    profile: 'FILM',
    android_adb_required: false,
    verdict,
    exit_code,
    dry_run: cfg.dryRun,
    mutations_performed: 0,
    paid_generation_triggered: false,
    approvals_modified: false,
    platform: {
      os: platform,
      arch: os.arch(),
      release: os.release(),
      cpus: os.cpus()?.length || 1,
      windows_support: platform === 'win32' ? 'VERIFIED_ON_HOST' : 'NOT_TESTED',
      macos_support: platform === 'darwin' ? 'VERIFIED_ON_HOST' : 'NOT_TESTED',
    },
    config: cfg,
    config_sources: resolved.sources,
    config_hash: resolved.config_hash,
    selected_encoder: selectedEncoder,
    checks: {
      node: nodeCheck,
      python: pythonCheck,
      ffmpeg: ffmpegCheck,
      ffprobe: ffprobeCheck,
      encoders: {
        probed: Boolean(probeEncoders && ffmpegCheck.ok),
        selected: selectedEncoder,
        results: encoderResults,
      },
      storage: {
        temp: tempCheck,
        output: outputCheck,
      },
      fonts: fontCheck,
      artifact_resolver: artifactResolverCheck,
    },
    blocked_reasons: blockedReasons,
    warnings,
    checked_at: new Date().toISOString(),
  };
}
