#!/usr/bin/env node
/**
 * 1STUDIO FilmOS SOP V3.0 — Repo-Wide Security & Hygiene Scanner
 * Scans all Git-tracked text files + checks untracked sensitive directories (e.g. RESOURES/)
 * without ever printing raw secret values (always redacted).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_STUDIO_ROOT = process.env.STUDIO_ROOT
  ? path.resolve(process.env.STUDIO_ROOT)
  : path.resolve(__dirname, '..', '..', '..', '..');

const BINARY_EXT_RE = /\.(png|jpe?g|webp|gif|mp4|mov|mkv|wav|mp3|m4a|flac|pdf|zip|7z|docx?|xlsx?|ico|woff2?|ttf|sqlite|sqlite-wal|sqlite-shm)$/i;

export const REPO_SECURITY_PATTERNS = Object.freeze([
  { id: 'OPENAI_API_KEY', severity: 'CRITICAL', re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g },
  { id: 'GOOGLE_API_KEY', severity: 'CRITICAL', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: 'GITHUB_PAT', severity: 'CRITICAL', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { id: 'SLACK_TOKEN', severity: 'CRITICAL', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { id: 'AWS_ACCESS_KEY', severity: 'CRITICAL', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: 'PRIVATE_KEY_HEADER', severity: 'CRITICAL', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
  { id: 'RAW_SESSION_COOKIE', severity: 'CRITICAL', re: /\b(?:SAPISID|__Secure-3PSID|__Secure-1PSID|__Secure-3PAPISID)=[^\s;"']{10,}/g },
  { id: 'LIVE_ADMOB_OR_ADSENSE_ID', severity: 'CRITICAL', re: /ca-app-pub-(?!3940256099942544|1234567890123456)\d{16}\/\d{10}|ca-pub-(?!3940256099942544|1234567890123456)\d{16}/g },
  { id: 'WILDCARD_CORS', severity: 'HIGH', re: /Access-Control-Allow-Origin['"]?\s*[,:]\s*['"]\*['"]/g },
  { id: 'ADB_DEVICE_PAIRING', severity: 'HIGH', re: /\b192\.168\.\d{1,3}\.\d{1,3}:\d{4,5}\b|\bpairing\s+\d{4,6}\b|\bcode\s+\d{6}\b/gi },
]);

function isSyntheticTestFixtureFile(relPath) {
  return (
    relPath.startsWith('TOOLS/FilmOS/tests/') ||
    relPath === 'TOOLS/FilmOS/runtime/gates/secret-guard.mjs' ||
    relPath === 'TOOLS/FilmOS/runtime/gates/repo-security-scan.mjs' ||
    relPath === 'scripts/nextai-tools.mjs'
  );
}

export function isResouresDirGitignored(root) {
  try {
    execFileSync('git', ['check-ignore', '--no-index', '-q', 'RESOURES/probe.json'], {
      cwd: root,
      windowsHide: true,
      stdio: 'ignore',
    });
    return true;
  } catch (err) {
    // Exit status 1 means git ran cleanly inside a worktree and confirmed the path is NOT ignored.
    if (err && err.status === 1) {
      return false;
    }
    // Fallback when git check-ignore cannot execute (e.g., outside a git worktree).
    const gitignorePath = path.join(root, '.gitignore');
    if (!fs.existsSync(gitignorePath)) return false;
    try {
      const lines = fs.readFileSync(gitignorePath, 'utf8').split(/\r?\n/);
      let ignored = false;
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        if (/^!\/?RESOURES(?:\/|\/\*|\/\*\*)?$/.test(line)) {
          ignored = false;
        } else if (/^\/?RESOURES(?:\/|\/\*|\/\*\*)?$/.test(line)) {
          ignored = true;
        }
      }
      return ignored;
    } catch {
      return false;
    }
  }
}

export function scanRepositorySecurity({ studioRoot = DEFAULT_STUDIO_ROOT } = {}) {
  const root = path.resolve(studioRoot);
  const trackedRaw = execFileSync('git', ['ls-files'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  const trackedFiles = trackedRaw.split(/\r?\n/).filter(Boolean);

  const findings = [];
  const testFixtureMatches = [];
  let filesScanned = 0;

  for (const rel of trackedFiles) {
    if (BINARY_EXT_RE.test(rel)) continue;
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) continue;
    let txt;
    try {
      txt = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    filesScanned += 1;
    const lines = txt.split(/\r?\n/);
    const isTestOrGuard = isSyntheticTestFixtureFile(rel);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const pat of REPO_SECURITY_PATTERNS) {
        pat.re.lastIndex = 0;
        if (pat.re.test(line)) {
          const entry = {
            rule_id: pat.id,
            severity: pat.severity,
            file: rel,
            line: i + 1,
            redacted: true,
          };
          if (isTestOrGuard) testFixtureMatches.push(entry);
          else findings.push(entry);
        }
      }
    }
  }

  // Verify sensitive untracked local folders (RESOURES/ cookies, corpus.jsonl, Tailieunangcap/) are NOT tracked in Git
  const trackedCookies = trackedFiles.filter((f) => /(?:^|\/)RESOURES\/|cookies\.txt$|storageState\.json$/i.test(f));
  const trackedCorpus = trackedFiles.filter((f) => /corpus\.jsonl$/i.test(f));
  const trackedSqlite = trackedFiles.filter((f) => /\.sqlite(?:-wal|-shm)?$/i.test(f));

  const resouresDir = path.join(root, 'RESOURES');
  let localCookieFilesCount = 0;
  if (fs.existsSync(resouresDir)) {
    try {
      localCookieFilesCount = fs.readdirSync(resouresDir).filter((n) => /cookie|storageState/i.test(n)).length;
    } catch { /* ignore */ }
  }
  const resouresIgnored = isResouresDirGitignored(root);

  const criticalFindings = findings.filter((f) => f.severity === 'CRITICAL');
  const highFindings = findings.filter((f) => f.severity === 'HIGH');

  return {
    ok: criticalFindings.length === 0 && trackedCookies.length === 0 && trackedSqlite.length === 0,
    scanned_at: new Date().toISOString(),
    studio_root: root,
    tracked_files_total: trackedFiles.length,
    text_files_scanned: filesScanned,
    critical_count: criticalFindings.length,
    high_count: highFindings.length,
    findings,
    ignored_test_or_guard_patterns: testFixtureMatches.length,
    git_tracking_hygiene: {
      tracked_cookie_files: trackedCookies,
      tracked_corpus_files: trackedCorpus,
      tracked_sqlite_files: trackedSqlite,
      local_resoures_cookie_files: localCookieFilesCount,
      resoures_dir_gitignored: resouresIgnored,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const report = scanRepositorySecurity();
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}
