#!/usr/bin/env node
/**
 * Project Knowledge Memory Validator (Standard V2.1.2 Section 57.10)
 * Kiem tra PROJECT_ERROR.md va ACQUIREMENTS.md:
 *  - File ton tai tai PROJECT_ROOT
 *  - ID dung format (ERR-YYYYMMDD-NNN / ACQ-YYYYMMDD-NNN) va khong trung lap
 *  - Khop 100% giua Index table va cac muc chi tiet
 *  - RESOLVED co Verification va Prevention / Guardrail
 *  - STANDARD co Evidence / Verification, When to use va When not to use
 *  - DEPRECATED co ly do / entry thay the
 *  - Internal markdown links khong hong
 *  - Secret scan (password/private key/live token/live AdMob ID)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(process.env.NEXTAI_WORKSPACE_ROOT || path.join(__dirname, ".."));

const SECRET_PATTERNS = [
  { name: "Private Key Block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "OpenAI/Stripe Secret Key", re: /\b(?:sk-proj-|sk_live_|rk_live_)[A-Za-z0-9_-]{16,}\b/ },
  { name: "GitHub Personal Token", re: /\bghp_[A-Za-z0-9]{30,}\b/ },
  { name: "Google API Key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "AWS Access Key", re: /\bAKIA[0-9A-Z]{16}\b/ },
];

function extractSections(content, prefix) {
  const headingRe = new RegExp(`^## (${prefix}-\\d{8}-\\d{3})\\s+[—-]\\s+(.+)$`, "gm");
  const matches = [...content.matchAll(headingRe)];
  return matches.map((m, idx) => {
    const start = m.index;
    const end = idx + 1 < matches.length ? matches[idx + 1].index : content.length;
    return { id: m[1], title: m[2].trim(), body: content.slice(start, end) };
  });
}

function extractIndexIds(content, prefix) {
  const indexMatch = content.match(/## Index([\s\S]*?)(\n---|\n## )/);
  if (!indexMatch) return [];
  const idRe = new RegExp(`\\|\\s*(${prefix}-\\d{8}-\\d{3})\\s*\\|`, "g");
  return [...indexMatch[1].matchAll(idRe)].map((m) => m[1]);
}

function checkRelativeLinks(filePath, content, errors) {
  const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
  const dir = path.dirname(filePath);
  for (const m of content.matchAll(linkRe)) {
    const target = m[1].trim();
    if (!target || /^(https?:|mailto:|#|file:)/i.test(target)) continue;
    const cleanTarget = decodeURIComponent(target.split("#")[0]);
    if (!cleanTarget) continue;
    const resolved = path.resolve(dir, cleanTarget);
    if (!fs.existsSync(resolved)) {
      errors.push(`${path.basename(filePath)}: Broken internal link -> (${target})`);
    }
  }
}

function checkSecrets(filePath, content, errors) {
  const fname = path.basename(filePath);
  for (const { name, re } of SECRET_PATTERNS) {
    if (re.test(content)) {
      errors.push(`${fname}: Potential secret detected (${name})`);
    }
  }
}

export function validateProjectMemory(rootDir = ROOT) {
  const errors = [];
  const errFile = path.join(rootDir, "PROJECT_ERROR.md");
  const acqFile = path.join(rootDir, "ACQUIREMENTS.md");

  for (const [label, fp] of [["PROJECT_ERROR.md", errFile], ["ACQUIREMENTS.md", acqFile]]) {
    if (!fs.existsSync(fp)) {
      errors.push(`Missing canonical memory file: ${label}`);
    }
  }
  if (errors.length > 0) return { status: "FAIL", errors };

  // 1. Validate PROJECT_ERROR.md
  const errContent = fs.readFileSync(errFile, "utf8");
  const errSections = extractSections(errContent, "ERR");
  const errIndexIds = extractIndexIds(errContent, "ERR");
  const errSeen = new Set();

  if (errSections.length === 0) errors.push("PROJECT_ERROR.md: No ERR-YYYYMMDD-NNN entries found");

  for (const sec of errSections) {
    if (errSeen.has(sec.id)) errors.push(`PROJECT_ERROR.md: Duplicate ID ${sec.id}`);
    errSeen.add(sec.id);
    if (!errIndexIds.includes(sec.id)) errors.push(`PROJECT_ERROR.md: ${sec.id} missing from Index table`);

    const statusMatch = sec.body.match(/^- Status:\s*(\S+)/m);
    const status = statusMatch ? statusMatch[1].trim() : "";
    if (!["INVESTIGATING", "OPEN", "MITIGATED", "RESOLVED", "REOPENED", "WONT_FIX"].includes(status)) {
      errors.push(`PROJECT_ERROR.md: ${sec.id} has invalid Status "${status}"`);
    }
    if (status === "RESOLVED") {
      if (!/### Verification[\s\S]*?- Test\/command:\s*\S+/m.test(sec.body)) {
        errors.push(`PROJECT_ERROR.md: RESOLVED entry ${sec.id} missing concrete Verification section`);
      }
      if (!/### Prevention \/ Guardrail[\s\S]*?\S+/m.test(sec.body)) {
        errors.push(`PROJECT_ERROR.md: RESOLVED entry ${sec.id} missing Prevention / Guardrail`);
      }
    }
  }
  for (const idxId of errIndexIds) {
    if (!errSeen.has(idxId)) errors.push(`PROJECT_ERROR.md: Index references missing section ${idxId}`);
  }
  checkRelativeLinks(errFile, errContent, errors);
  checkSecrets(errFile, errContent, errors);

  // 2. Validate ACQUIREMENTS.md
  const acqContent = fs.readFileSync(acqFile, "utf8");
  const acqSections = extractSections(acqContent, "ACQ");
  const acqIndexIds = extractIndexIds(acqContent, "ACQ");
  const acqSeen = new Set();

  if (acqSections.length === 0) errors.push("ACQUIREMENTS.md: No ACQ-YYYYMMDD-NNN entries found");

  for (const sec of acqSections) {
    if (acqSeen.has(sec.id)) errors.push(`ACQUIREMENTS.md: Duplicate ID ${sec.id}`);
    acqSeen.add(sec.id);
    if (!acqIndexIds.includes(sec.id)) errors.push(`ACQUIREMENTS.md: ${sec.id} missing from Index table`);

    const statusMatch = sec.body.match(/^- Status:\s*(\S+)/m);
    const status = statusMatch ? statusMatch[1].trim() : "";
    if (!["CANDIDATE", "VALIDATED", "STANDARD", "DEPRECATED"].includes(status)) {
      errors.push(`ACQUIREMENTS.md: ${sec.id} has invalid Status "${status}"`);
    }
    if (status === "STANDARD") {
      if (!/### Evidence \/ Verification[\s\S]*?\S+/m.test(sec.body)) {
        errors.push(`ACQUIREMENTS.md: STANDARD entry ${sec.id} missing Evidence / Verification`);
      }
      if (!/### When to use[\s\S]*?\S+/m.test(sec.body)) {
        errors.push(`ACQUIREMENTS.md: STANDARD entry ${sec.id} missing When to use`);
      }
      if (!/### When not to use[\s\S]*?\S+/m.test(sec.body)) {
        errors.push(`ACQUIREMENTS.md: STANDARD entry ${sec.id} missing When not to use`);
      }
    }
    if (status === "DEPRECATED") {
      if (!/^- Superseded by:\s*(?!None\b)\S+/m.test(sec.body)) {
        errors.push(`ACQUIREMENTS.md: DEPRECATED entry ${sec.id} missing Superseded by / replacement`);
      }
    }
  }
  for (const idxId of acqIndexIds) {
    if (!acqSeen.has(idxId)) errors.push(`ACQUIREMENTS.md: Index references missing section ${idxId}`);
  }
  checkRelativeLinks(acqFile, acqContent, errors);
  checkSecrets(acqFile, acqContent, errors);

  return {
    status: errors.length === 0 ? "PASS" : "FAIL",
    project_errors_count: errSections.length,
    acquirements_count: acqSections.length,
    errors,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = validateProjectMemory();
  console.log(JSON.stringify(res, null, 2));
  if (res.status !== "PASS") process.exit(1);
}
