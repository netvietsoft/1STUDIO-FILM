#!/usr/bin/env node
/**
 * NextAI Software & Game/App Reconstruction Toolkit (Zero-Dependency Node.js ESM)
 * Phuc vu truc tiep Standard V2.1.2 + Task.txt (Muc 2, 3, 4, 5, 8):
 *   - find-port [min=3002] [max=10000] : Quet cong trong cho Backend TS/Node (tranh :3001 cua AO).
 *   - sanitize <file> <brands_csv> [--write] : Lam sach brand cu -> NextAI & khoa Google AdMob Test Keys theo tung loai ad unit.
 *   - scan-ads <dir>                   : Quet ro ri Live AdMob ID (publisher != 3940256099942544).
 *   - scan-brand <dir> <brands_csv>    : Quet sot ten brand goc cho Agent 13.
 *   - health                           : Kiem tra suc khoe cong cu thuc te & TCP Samsung A50 (cam bao PASS gia).
 *   - self-test                        : Tu kiem thu cac ham loi cua toolkit.
 */

import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const WORKSPACE_ROOT = path.resolve(process.env.NEXTAI_WORKSPACE_ROOT || path.join(__dirname, ".."));

export const ADMOB_TEST_PUBLISHER = "3940256099942544";
export const ADMOB_TEST_KEYS = Object.freeze({
  APP_ID: "ca-app-pub-3940256099942544~3347511713",
  BANNER: "ca-app-pub-3940256099942544/6300978111",
  INTERSTITIAL: "ca-app-pub-3940256099942544/1033173712",
  REWARDED: "ca-app-pub-3940256099942544/5224354917",
  NATIVE: "ca-app-pub-3940256099942544/2247696110",
});

export const NEXTAI_IDENTIFIERS = Object.freeze([
  "next",
  "nextai",
  "next.ai",
  "nextai.solution",
  "nextai.technology",
  "nextai.global",
  "nextaiglobal",
  "nextaitechnology",
  "nextaisolution",
]);

const AVOID_PORTS = new Set([3001]); // Reserved by Orchestrator daemon
const IGNORED_DIRS = new Set([".git", "node_modules", "dist", "build", ".gradle", ".next", "worktrees", ".tmp"]);
const TEXT_EXTENSIONS = new Set([
  ".kt", ".kts", ".java", ".xml", ".gradle", ".properties", ".json", ".yaml", ".yml",
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".html", ".css", ".scss", ".md", ".txt", ".env", ".example", ".ps1", ".sh", ".bat",
]);

function canBindPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on("error", () => resolve(false));
    server.listen({ port, host: "127.0.0.1", exclusive: true }, () => {
      server.close(() => resolve(true));
    });
  });
}

/**
 * Quet cong trong thuc su co the bind trong dai 1000..10000 (mac dinh tu 3002 de tranh <1024 va :3001 cua AO).
 */
export async function findAvailablePort(startPort = 3002, endPort = 10000) {
  const min = Math.max(1000, Number(startPort) || 3002);
  const max = Math.min(10000, Number(endPort) || 10000);
  for (let port = min; port <= max; port += 1) {
    if (AVOID_PORTS.has(port)) continue;
    if (await canBindPort(port)) {
      return port;
    }
  }
  throw new Error(`No available port found in range ${min}..${max}`);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectAdUnitTestKey(lineContext) {
  const ctx = lineContext.toLowerCase();
  if (ctx.includes("banner")) return ADMOB_TEST_KEYS.BANNER;
  if (ctx.includes("reward")) return ADMOB_TEST_KEYS.REWARDED;
  if (ctx.includes("native")) return ADMOB_TEST_KEYS.NATIVE;
  return ADMOB_TEST_KEYS.INTERSTITIAL;
}

/**
 * Lam sach brand goc sang NextAI va thay moi AdMob ID sang dung loai Google Official Test Key.
 */
export function sanitizeCodeToNextAI(content, oldBrands = []) {
  let replacements = 0;
  let result = content;

  for (const rawBrand of oldBrands) {
    const brand = String(rawBrand || "").trim();
    if (!brand) continue;
    const regex = new RegExp(escapeRegExp(brand), "gi");
    result = result.replace(regex, () => {
      replacements += 1;
      return "nextai";
    });
  }

  // Replace AdMob App IDs (ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY)
  result = result.replace(/ca-app-pub-(\d{16})~(\d{10})/g, (match, pubId) => {
    if (pubId === ADMOB_TEST_PUBLISHER) return match;
    replacements += 1;
    return ADMOB_TEST_KEYS.APP_ID;
  });

  // Replace AdMob Ad Unit IDs line-by-line so Banner/Rewarded/Native/Interstitial map accurately
  const lines = result.split(/\r?\n/);
  const updatedLines = lines.map((line) =>
    line.replace(/ca-app-pub-(\d{16})\/(\d{10})/g, (match, pubId) => {
      if (pubId === ADMOB_TEST_PUBLISHER) return match;
      replacements += 1;
      return detectAdUnitTestKey(line);
    })
  );

  return {
    sanitizedContent: updatedLines.join("\n"),
    replacementsMade: replacements,
    appliedNamespace: "com.nextai.solution",
    admobMode: "GOOGLE_OFFICIAL_TEST_KEYS",
  };
}

export function scanAdsText(content, filePath = "<memory>") {
  const findings = [];
  const lines = content.split(/\r?\n/);
  const re = /ca-app-pub-(\d{16})([~/])(\d{10})/g;
  lines.forEach((line, idx) => {
    let m;
    while ((m = re.exec(line)) !== null) {
      if (m[1] !== ADMOB_TEST_PUBLISHER) {
        findings.push({
          file: filePath,
          line: idx + 1,
          match: m[0],
          reason: "Non-test AdMob ID detected (must use official Google test publisher 3940256099942544 in non-prod)",
        });
      }
    }
  });
  return findings;
}

function walkTextFiles(rootDir, out = []) {
  if (!fs.existsSync(rootDir)) return out;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      walkTextFiles(full, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (TEXT_EXTENSIONS.has(ext) || entry.name === ".clinerules") {
        out.push(full);
      }
    }
  }
  return out;
}

export function scanDirectoryForLiveAds(targetDir) {
  const absDir = path.resolve(targetDir);
  const files = walkTextFiles(absDir);
  const findings = [];
  for (const file of files) {
    // Skip self-test fixtures inside scripts/nextai-tools.mjs and documented examples in PROJECT_ERROR.md
    const rel = path.relative(WORKSPACE_ROOT, file).replace(/\\/g, "/");
    if (rel === "scripts/nextai-tools.mjs" || rel === "PROJECT_ERROR.md") continue;
    const content = fs.readFileSync(file, "utf8");
    findings.push(...scanAdsText(content, rel));
  }
  return findings;
}

export function scanDirectoryForOldBrands(targetDir, oldBrands = []) {
  const absDir = path.resolve(targetDir);
  const brands = oldBrands.map((b) => b.trim()).filter(Boolean);
  if (brands.length === 0) return [];
  const files = walkTextFiles(absDir);
  const findings = [];
  const regexes = brands.map((b) => ({ brand: b, re: new RegExp(escapeRegExp(b), "i") }));
  for (const file of files) {
    const rel = path.relative(WORKSPACE_ROOT, file).replace(/\\/g, "/");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const { brand, re } of regexes) {
        if (re.test(line)) {
          findings.push({ file: rel, line: idx + 1, brand, snippet: line.trim().slice(0, 120) });
        }
      }
    });
  }
  return findings;
}

function checkTcpConnect(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function checkCommand(label, cmd, args, required = true) {
  const proc = spawnSync(cmd, args, { encoding: "utf8", timeout: 4000, shell: process.platform === "win32" });
  const ok = !proc.error && proc.status === 0;
  const output = (proc.stdout || proc.stderr || "").trim().split(/\r?\n/)[0] || (proc.error ? proc.error.message : "N/A");
  return {
    tool: label,
    required,
    status: ok ? "HEALTHY" : required ? "MISSING_OR_OFFLINE" : "OPTIONAL_NOT_INSTALLED",
    detail: output.slice(0, 100),
  };
}

export async function checkEnvironmentHealth() {
  const checks = [
    checkCommand("Git VCS (Worktree support)", "git", ["--version"], true),
    checkCommand("Node.js Runtime (Backend & Tooling)", "node", ["-v"], true),
    checkCommand("Orchestrator CLI (ao)", "ao", ["--version"], true),
    checkCommand("Android ADB", "adb", ["version"], true),
    checkCommand("Java / JDK (Android Gradle builds)", "java", ["-version"], false),
    checkCommand("Cloudflared (AO Mobile remote access)", "cloudflared", ["--version"], false),
  ];

  const freePort = await findAvailablePort(3002, 10000);
  checks.push({
    tool: "Backend Dynamic Port Scanner (3002-10000)",
    required: true,
    status: "HEALTHY",
    detail: `Available port ready: :${freePort} (avoids AO daemon :3001)`,
  });

  const adbHost = process.env.ADB_DEVICE_HOST || "192.168.1.2";
  const adbPort = Number(process.env.ADB_CONNECT_PORT || 35977);
  const adbOnline = await checkTcpConnect(adbHost, adbPort, 400);
  checks.push({
    tool: `Real Device ADB (SAMSUNG A50 - ${adbHost}:${adbPort})`,
    required: false,
    status: adbOnline ? "ONLINE" : "STANDBY_WAIT_WIFI_PAIR",
    detail: adbOnline
      ? "Wireless ADB port reachable"
      : "Standby: enable Wireless Debugging on Samsung A50 and run NHIEM-VU-LAM-LAI/AUTO_RETRY_ADB_SAMSUNG_A50.bat",
  });

  return { checked_at: new Date().toISOString(), workspace_root: WORKSPACE_ROOT, selected_backend_port: freePort, checks };
}

export async function runSelfTest() {
  const port = await findAvailablePort(3002, 10000);
  if (port < 3002 || port > 10000 || port === 3001) {
    throw new Error(`Invalid port selected: ${port}`);
  }

  const dirtySample = [
    "package com.oldvendor.supergame",
    "// Original Studio: OldVendor Games",
    'const val ADMOB_APP_ID = "ca-app-pub-1234567890123456~9876543210"',
    'const val BANNER_AD_UNIT = "ca-app-pub-1234567890123456/1111111111"',
    'const val INTERSTITIAL_AD_UNIT = "ca-app-pub-1234567890123456/2222222222"',
    'const val REWARDED_AD_UNIT = "ca-app-pub-1234567890123456/3333333333"',
    'const val NATIVE_AD_UNIT = "ca-app-pub-1234567890123456/4444444444"',
  ].join("\n");

  const preScan = scanAdsText(dirtySample, "fixture");
  if (preScan.length !== 5) {
    throw new Error(`Expected 5 live AdMob IDs in fixture, found ${preScan.length}`);
  }

  const sanitized = sanitizeCodeToNextAI(dirtySample, ["oldvendor", "supergame"]);
  const postScan = scanAdsText(sanitized.sanitizedContent, "fixture");
  if (postScan.length !== 0) {
    throw new Error(`Expected 0 live AdMob IDs after sanitize, found ${postScan.length}`);
  }
  if (!sanitized.sanitizedContent.includes(ADMOB_TEST_KEYS.APP_ID)) throw new Error("Missing Test App ID");
  if (!sanitized.sanitizedContent.includes(ADMOB_TEST_KEYS.BANNER)) throw new Error("Missing Test Banner ID");
  if (!sanitized.sanitizedContent.includes(ADMOB_TEST_KEYS.INTERSTITIAL)) throw new Error("Missing Test Interstitial ID");
  if (!sanitized.sanitizedContent.includes(ADMOB_TEST_KEYS.REWARDED)) throw new Error("Missing Test Rewarded ID");
  if (!sanitized.sanitizedContent.includes(ADMOB_TEST_KEYS.NATIVE)) throw new Error("Missing Test Native ID");
  if (/oldvendor|supergame/i.test(sanitized.sanitizedContent)) throw new Error("Old brand leaked after sanitize");

  return {
    status: "PASS",
    free_port_verified: port,
    admob_unit_types_verified: ["APP_ID", "BANNER", "INTERSTITIAL", "REWARDED", "NATIVE"],
    replacements_made: sanitized.replacementsMade,
  };
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const [cmd, arg1, arg2, arg3] = process.argv.slice(2);
  (async () => {
    switch (cmd) {
      case "find-port": {
        const port = await findAvailablePort(arg1 || 3002, arg2 || 10000);
        console.log(port);
        break;
      }
      case "health": {
        const report = await checkEnvironmentHealth();
        console.log(JSON.stringify(report, null, 2));
        break;
      }
      case "sanitize": {
        if (!arg1) throw new Error("Usage: node scripts/nextai-tools.mjs sanitize <file> <brand1,brand2> [--write]");
        const brands = (arg2 || "").split(",").filter(Boolean);
        const raw = fs.readFileSync(arg1, "utf8");
        const res = sanitizeCodeToNextAI(raw, brands);
        if (arg3 === "--write") {
          fs.writeFileSync(arg1, res.sanitizedContent, "utf8");
        }
        console.log(JSON.stringify({ file: arg1, written: arg3 === "--write", replacementsMade: res.replacementsMade }, null, 2));
        break;
      }
      case "scan-ads": {
        const findings = scanDirectoryForLiveAds(arg1 || WORKSPACE_ROOT);
        console.log(JSON.stringify({ status: findings.length === 0 ? "PASS" : "FAIL", findings }, null, 2));
        if (findings.length > 0) process.exit(1);
        break;
      }
      case "scan-brand": {
        if (!arg1 || !arg2) throw new Error("Usage: node scripts/nextai-tools.mjs scan-brand <dir> <brand1,brand2>");
        const findings = scanDirectoryForOldBrands(arg1, arg2.split(","));
        console.log(JSON.stringify({ status: findings.length === 0 ? "PASS" : "FAIL", findings }, null, 2));
        if (findings.length > 0) process.exit(1);
        break;
      }
      case "self-test": {
        const res = await runSelfTest();
        console.log(JSON.stringify(res, null, 2));
        break;
      }
      default: {
        console.log("Usage: node scripts/nextai-tools.mjs <find-port|health|sanitize|scan-ads|scan-brand|self-test>");
        process.exit(1);
      }
    }
  })().catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
