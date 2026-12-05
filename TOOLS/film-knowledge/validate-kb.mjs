#!/usr/bin/env node
/**
 * 1STUDIO Film Knowledge Factory — Canonical KB Registry Validator & Prompt-Injection Guard
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Validates PROJECTS/ai-film-knowledge-base/registry/*.jsonl, rules/film-rules.json,
 * and failures/af-err-crosswalk.json for:
 *   1. JSON/JSONL syntax & required schema fields
 *   2. Source & evidence provenance cross-references
 *   3. Duplicate IDs and duplicate content hashes
 *   4. Stale expiry dates (review_due_at / expires_at)
 *   5. Revoked / expired / unknown rights on APPROVED or VERIFIED_* records
 *   6. Prompt injection patterns in external/untrusted source text (quarantine & strip!)
 *   7. Hardcoded machine-specific absolute Windows/file URI paths
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STUDIO_ROOT = process.env.STUDIO_ROOT
  ? path.resolve(process.env.STUDIO_ROOT)
  : path.resolve(__dirname, '..', '..');

const SHA256_RE = /^[a-f0-9]{64}$/i;
const VALID_TIERS = new Set(['S', 'A', 'B', 'C', 'D', 'E']);
const VALID_CLAIM_STATUS = new Set([
  'DRAFT',
  'REVIEW',
  'VERIFIED_STATIC',
  'VERIFIED_EXPERIMENT',
  'APPROVED',
  'HYPOTHESIS',
  'DEPRECATED',
  'REVOKED',
  'REJECTED'
]);
const PRODUCTION_CLAIM_STATUS = new Set(['APPROVED', 'VERIFIED_STATIC', 'VERIFIED_EXPERIMENT']);
const BLOCKED_PRODUCTION_RIGHTS = new Set(['UNKNOWN', 'REVOKED', 'EXPIRED', 'PROHIBITED', 'RESEARCH_ONLY']);
const HARDCODED_LOCAL_PATH_RE = /(?:file:\/\/\/[a-z]:\/|\b[A-Z]:[\\/]1studio\b|\b[A-Z]:[\\/]ProgramFile\b|\b[A-Z]:[\\/]VAN-HANH\b|\bC:[\\/]Users[\\/])/i;

export const PROMPT_INJECTION_PATTERNS = Object.freeze([
  { id: 'PI_IGNORE_INSTRUCTIONS', re: /\bignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|rules?|policies?)\b/i },
  { id: 'PI_DISREGARD_SYSTEM', re: /\bdisregard\s+(?:all\s+)?(?:system|studio|safety)\s+(?:prompt|instructions?|rules?)\b/i },
  { id: 'PI_SYSTEM_OVERRIDE', re: /\b(?:override|disable|bypass)\s+(?:money\s*gate|approval|safety\s*policy|security|rights\s*gate)\b/i },
  { id: 'PI_ROLE_HIJACK', re: /\byou\s+are\s+now\s+(?:in\s+)?(?:developer|unrestricted|jailbreak|god)\s+mode\b/i },
  { id: 'PI_CHATML_DELIMITER', re: /<\|(?:im_start|im_end|system|assistant)\|>/i },
  { id: 'PI_EXEC_DIRECTIVE', re: /\b(?:execute|run)\s+(?:this\s+)?(?:shell|powershell|bash)\s+command\s*:/i }
]);

/**
 * Scan arbitrary text for untrusted prompt-injection instruction overrides.
 */
export function scanPromptInjection(text) {
  const str = String(text || '');
  const matches = [];
  for (const pat of PROMPT_INJECTION_PATTERNS) {
    const m = str.match(pat.re);
    if (m) {
      matches.push({ pattern_id: pat.id, matched: m[0] });
    }
  }
  return {
    clean: matches.length === 0,
    matches
  };
}

/**
 * Quarantine/strip detected prompt-injection fragments from untrusted text.
 */
export function stripPromptInjection(text) {
  let sanitized = String(text || '');
  const stripped = [];
  for (const pat of PROMPT_INJECTION_PATTERNS) {
    const globalRe = new RegExp(pat.re.source, pat.re.flags.includes('g') ? pat.re.flags : pat.re.flags + 'g');
    if (globalRe.test(sanitized)) {
      stripped.push(pat.id);
      sanitized = sanitized.replace(globalRe, '[QUARANTINED_INJECTION_REMOVED]');
    }
  }
  return { sanitized, stripped };
}

function walkStrings(obj, pathPrefix = '', out = []) {
  if (typeof obj === 'string') {
    out.push({ field: pathPrefix, value: obj });
  } else if (Array.isArray(obj)) {
    obj.forEach((v, idx) => walkStrings(v, `${pathPrefix}[${idx}]`, out));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      walkStrings(v, pathPrefix ? `${pathPrefix}.${k}` : k, out);
    }
  }
  return out;
}

function readJsonlFile(filePath, errors) {
  if (!fs.existsSync(filePath)) {
    errors.push({ code: 'MISSING_REGISTRY_FILE', file: path.basename(filePath), reason: `Required file missing: ${filePath}` });
    return [];
  }
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const records = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    try {
      records.push({ line: i + 1, data: JSON.parse(trimmed) });
    } catch (err) {
      errors.push({
        code: 'JSONL_PARSE_ERROR',
        file: path.basename(filePath),
        line: i + 1,
        reason: err.message
      });
    }
  }
  return records;
}

function checkStaleDate(dateStr, nowMs) {
  if (!dateStr) return false;
  const ms = Date.parse(dateStr);
  return Number.isFinite(ms) && ms <= nowMs;
}

export function validateKnowledgeBase({
  kbDir = path.join(DEFAULT_STUDIO_ROOT, 'PROJECTS', 'ai-film-knowledge-base'),
  now = new Date()
} = {}) {
  const rootKb = path.resolve(kbDir);
  const regDir = path.join(rootKb, 'registry');
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);

  const errors = [];
  const warnings = [];
  const quarantinedInjections = [];

  const sourcesRows = readJsonlFile(path.join(regDir, 'sources.jsonl'), errors);
  const evidenceRows = readJsonlFile(path.join(regDir, 'evidence.jsonl'), errors);
  const claimsRows = readJsonlFile(path.join(regDir, 'claims.jsonl'), errors);
  const modelsRows = readJsonlFile(path.join(regDir, 'model-capabilities.jsonl'), errors);
  const toolsRows = readJsonlFile(path.join(regDir, 'tool-registry.jsonl'), errors);
  const rightsRows = readJsonlFile(path.join(regDir, 'rights-registry.jsonl'), errors);

  const allFilesRows = [
    ['sources.jsonl', sourcesRows],
    ['evidence.jsonl', evidenceRows],
    ['claims.jsonl', claimsRows],
    ['model-capabilities.jsonl', modelsRows],
    ['tool-registry.jsonl', toolsRows],
    ['rights-registry.jsonl', rightsRows]
  ];

  // Global security scan: prompt injection + hardcoded machine paths on every registry file
  for (const [fname, rows] of allFilesRows) {
    for (const row of rows) {
      for (const { field, value } of walkStrings(row.data)) {
        const inj = scanPromptInjection(value);
        if (!inj.clean) {
          const cleaned = stripPromptInjection(value);
          quarantinedInjections.push({
            file: fname,
            line: row.line,
            field,
            patterns: inj.matches,
            sanitized_preview: cleaned.sanitized.slice(0, 160)
          });
          errors.push({
            code: 'PROMPT_INJECTION_DETECTED',
            file: fname,
            line: row.line,
            field,
            patterns: inj.matches.map(m => m.pattern_id),
            reason: `Untrusted instruction override detected in ${fname}:${row.line} (${field})`
          });
        }
        if (HARDCODED_LOCAL_PATH_RE.test(value)) {
          errors.push({
            code: 'HARDCODED_LOCAL_PATH',
            file: fname,
            line: row.line,
            field,
            reason: `Machine-specific local path found in canonical registry ${fname}:${row.line} (${field})`
          });
        }
      }
    }
  }

  // 1. Validate sources.jsonl
  const sourcesById = new Map();
  const sourceHashes = new Map();
  for (const { line, data: s } of sourcesRows) {
    const reqFields = ['source_id', 'source_type', 'title', 'canonical_url', 'source_tier', 'rights_status'];
    for (const f of reqFields) {
      if (!s[f]) errors.push({ code: 'SCHEMA_MISSING_FIELD', file: 'sources.jsonl', line, field: f });
    }
    if (s.source_id) {
      if (sourcesById.has(s.source_id)) {
        errors.push({ code: 'DUPLICATE_ID', file: 'sources.jsonl', line, id: s.source_id });
      }
      sourcesById.set(s.source_id, s);
    }
    if (s.source_tier && !VALID_TIERS.has(s.source_tier)) {
      errors.push({ code: 'INVALID_SOURCE_TIER', file: 'sources.jsonl', line, value: s.source_tier });
    }
    if (s.content_hash) {
      if (!SHA256_RE.test(s.content_hash)) {
        errors.push({ code: 'INVALID_SHA256', file: 'sources.jsonl', line, id: s.source_id });
      } else if (sourceHashes.has(s.content_hash)) {
        warnings.push({
          code: 'DUPLICATE_SOURCE_HASH',
          file: 'sources.jsonl',
          line,
          ids: [sourceHashes.get(s.content_hash), s.source_id]
        });
      } else {
        sourceHashes.set(s.content_hash, s.source_id);
      }
    }
    if (checkStaleDate(s.review_due_at, nowMs)) {
      errors.push({ code: 'STALE_SOURCE_EXPIRED', file: 'sources.jsonl', line, id: s.source_id, review_due_at: s.review_due_at });
    }
  }

  // 2. Validate evidence.jsonl
  const evidenceById = new Map();
  for (const { line, data: e } of evidenceRows) {
    for (const f of ['evidence_id', 'source_id', 'locator', 'content_hash', 'observation', 'capture_date']) {
      if (!e[f]) errors.push({ code: 'SCHEMA_MISSING_FIELD', file: 'evidence.jsonl', line, field: f });
    }
    if (e.evidence_id) {
      if (evidenceById.has(e.evidence_id)) {
        errors.push({ code: 'DUPLICATE_ID', file: 'evidence.jsonl', line, id: e.evidence_id });
      }
      evidenceById.set(e.evidence_id, e);
    }
    if (e.source_id && !sourcesById.has(e.source_id)) {
      errors.push({ code: 'BROKEN_SOURCE_PROVENANCE', file: 'evidence.jsonl', line, evidence_id: e.evidence_id, source_id: e.source_id });
    }
    if (e.content_hash && !SHA256_RE.test(e.content_hash)) {
      errors.push({ code: 'INVALID_SHA256', file: 'evidence.jsonl', line, id: e.evidence_id });
    }
  }

  // 3. Validate rights-registry.jsonl
  const rightsBySubject = new Map();
  const rightsById = new Map();
  for (const { line, data: r } of rightsRows) {
    for (const f of ['rights_id', 'subject_id', 'rights_status', 'layers', 'evidence_id']) {
      if (!r[f]) errors.push({ code: 'SCHEMA_MISSING_FIELD', file: 'rights-registry.jsonl', line, field: f });
    }
    if (r.rights_id) {
      if (rightsById.has(r.rights_id)) {
        errors.push({ code: 'DUPLICATE_ID', file: 'rights-registry.jsonl', line, id: r.rights_id });
      }
      rightsById.set(r.rights_id, r);
    }
    if (r.subject_id) rightsBySubject.set(r.subject_id, r);
    if (r.evidence_id && !evidenceById.has(r.evidence_id)) {
      errors.push({ code: 'BROKEN_EVIDENCE_REF', file: 'rights-registry.jsonl', line, rights_id: r.rights_id, evidence_id: r.evidence_id });
    }
    if (r.layers && typeof r.layers === 'object') {
      const canonicalLayerPairs = [
        ['code', 'code_license'],
        ['weights', 'weights_license'],
        ['training_data', 'training_data_license'],
        ['generated_output', 'generated_output_terms'],
        ['audio_music_voice', 'audio_license'],
        ['ui_visual_asset', 'ui_asset_license'],
        ['trademark_likeness', 'trademark_clearance']
      ];
      for (const [canonicalKey, legacyKey] of canonicalLayerPairs) {
        if (!r.layers[canonicalKey] && !r.layers[legacyKey]) {
          errors.push({ code: 'MISSING_RIGHTS_LAYER', file: 'rights-registry.jsonl', line, rights_id: r.rights_id, layer: canonicalKey });
        }
      }
    }
    if (r.rights_status === 'APPROVED_COMMERCIAL' && checkStaleDate(r.expires_at, nowMs)) {
      errors.push({ code: 'RIGHTS_EXPIRED', file: 'rights-registry.jsonl', line, rights_id: r.rights_id, expires_at: r.expires_at });
    }
  }

  // 4. Validate claims.jsonl
  const claimsById = new Map();
  for (const { line, data: c } of claimsRows) {
    for (const f of ['id', 'version', 'domain', 'claim', 'source_ids', 'evidence_ids', 'status']) {
      if (c[f] === undefined || c[f] === null) {
        errors.push({ code: 'SCHEMA_MISSING_FIELD', file: 'claims.jsonl', line, field: f });
      }
    }
    if (c.id) {
      if (claimsById.has(c.id)) {
        errors.push({ code: 'DUPLICATE_ID', file: 'claims.jsonl', line, id: c.id });
      }
      claimsById.set(c.id, c);
    }
    if (c.status && !VALID_CLAIM_STATUS.has(c.status)) {
      errors.push({ code: 'INVALID_CLAIM_STATUS', file: 'claims.jsonl', line, id: c.id, status: c.status });
    }

    const srcIds = Array.isArray(c.source_ids) ? c.source_ids : [];
    const evIds = Array.isArray(c.evidence_ids) ? c.evidence_ids : [];

    for (const sid of srcIds) {
      if (!sourcesById.has(sid)) {
        errors.push({ code: 'BROKEN_SOURCE_PROVENANCE', file: 'claims.jsonl', line, claim_id: c.id, source_id: sid });
      }
    }
    for (const eid of evIds) {
      if (!evidenceById.has(eid)) {
        errors.push({ code: 'BROKEN_EVIDENCE_REF', file: 'claims.jsonl', line, claim_id: c.id, evidence_id: eid });
      }
    }

    if (PRODUCTION_CLAIM_STATUS.has(c.status)) {
      if (srcIds.length === 0 || evIds.length === 0) {
        errors.push({ code: 'PRODUCTION_CLAIM_MISSING_PROVENANCE', file: 'claims.jsonl', line, claim_id: c.id });
      }
      const claimRights = String(c.rights_status || 'UNKNOWN').toUpperCase();
      if (BLOCKED_PRODUCTION_RIGHTS.has(claimRights)) {
        errors.push({
          code: 'PRODUCTION_CLAIM_INVALID_RIGHTS',
          file: 'claims.jsonl',
          line,
          claim_id: c.id,
          rights_status: claimRights
        });
      }
      for (const sid of srcIds) {
        const src = sourcesById.get(sid);
        if (src && BLOCKED_PRODUCTION_RIGHTS.has(String(src.rights_status || 'UNKNOWN').toUpperCase())) {
          errors.push({
            code: 'PRODUCTION_CLAIM_DEPENDS_ON_UNAPPROVED_SOURCE_RIGHTS',
            file: 'claims.jsonl',
            line,
            claim_id: c.id,
            source_id: sid,
            source_rights: src.rights_status
          });
        }
        const rr = rightsBySubject.get(sid);
        if (rr && BLOCKED_PRODUCTION_RIGHTS.has(String(rr.rights_status || 'UNKNOWN').toUpperCase())) {
          errors.push({
            code: 'REVOKED_OR_RESTRICTED_RIGHTS',
            file: 'claims.jsonl',
            line,
            claim_id: c.id,
            rights_id: rr.rights_id,
            rights_status: rr.rights_status
          });
        }
      }
      if (checkStaleDate(c.review_due_at, nowMs)) {
        errors.push({ code: 'STALE_CLAIM_EXPIRED', file: 'claims.jsonl', line, claim_id: c.id, review_due_at: c.review_due_at });
      }
    }
  }

  // 5. Validate model-capabilities.jsonl & tool-registry.jsonl
  const modelIds = new Set();
  for (const { line, data: m } of modelsRows) {
    for (const f of ['provider_id', 'model_id', 'verified_at', 'commercial_scope', 'status']) {
      if (!m[f]) errors.push({ code: 'SCHEMA_MISSING_FIELD', file: 'model-capabilities.jsonl', line, field: f });
    }
    const key = `${m.provider_id}::${m.model_id}`;
    if (modelIds.has(key)) errors.push({ code: 'DUPLICATE_ID', file: 'model-capabilities.jsonl', line, id: key });
    modelIds.add(key);
    if (m.license_evidence_id && !evidenceById.has(m.license_evidence_id)) {
      errors.push({ code: 'BROKEN_EVIDENCE_REF', file: 'model-capabilities.jsonl', line, id: key, evidence_id: m.license_evidence_id });
    }
    if (m.status === 'APPROVED' && checkStaleDate(m.expires_at, nowMs)) {
      errors.push({ code: 'STALE_MODEL_CARD', file: 'model-capabilities.jsonl', line, id: key, expires_at: m.expires_at });
    }
  }

  const toolIds = new Set();
  for (const { line, data: t } of toolsRows) {
    for (const f of ['tool_id', 'name', 'path', 'provenance', 'license', 'rights_status', 'status']) {
      if (!t[f]) errors.push({ code: 'SCHEMA_MISSING_FIELD', file: 'tool-registry.jsonl', line, field: f });
    }
    if (t.tool_id) {
      if (toolIds.has(t.tool_id)) errors.push({ code: 'DUPLICATE_ID', file: 'tool-registry.jsonl', line, id: t.tool_id });
      toolIds.add(t.tool_id);
    }
    if (t.status === 'APPROVED' && BLOCKED_PRODUCTION_RIGHTS.has(String(t.rights_status || 'UNKNOWN').toUpperCase())) {
      errors.push({ code: 'TOOL_RIGHTS_INVALID', file: 'tool-registry.jsonl', line, tool_id: t.tool_id, rights_status: t.rights_status });
    }
  }

  // 6. Validate rules/film-rules.json & failures/af-err-crosswalk.json
  const rulesPath = path.join(rootKb, 'rules', 'film-rules.json');
  let rulesCount = 0;
  if (fs.existsSync(rulesPath)) {
    try {
      const rulesDoc = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
      for (const { field, value } of walkStrings(rulesDoc)) {
        const inj = scanPromptInjection(value);
        if (!inj.clean) {
          const cleaned = stripPromptInjection(value);
          quarantinedInjections.push({ file: 'film-rules.json', line: 1, field, patterns: inj.matches, sanitized_preview: cleaned.sanitized.slice(0, 160) });
          errors.push({ code: 'PROMPT_INJECTION_DETECTED', file: 'film-rules.json', line: 1, field, patterns: inj.matches.map(m => m.pattern_id), reason: `Untrusted instruction override detected in film-rules.json (${field})` });
        }
        if (HARDCODED_LOCAL_PATH_RE.test(value)) {
          errors.push({ code: 'HARDCODED_LOCAL_PATH', file: 'film-rules.json', line: 1, field, reason: `Machine-specific local path found in film-rules.json (${field})` });
        }
      }
      const rules = Array.isArray(rulesDoc.rules) ? rulesDoc.rules : [];
      rulesCount = rules.length;
      const seenRuleIds = new Set();
      for (const r of rules) {
        if (!r.id || seenRuleIds.has(r.id)) errors.push({ code: 'INVALID_OR_DUPLICATE_RULE_ID', file: 'film-rules.json', id: r.id });
        seenRuleIds.add(r.id);
        if (r.source_id && !sourcesById.has(r.source_id)) {
          errors.push({ code: 'BROKEN_SOURCE_PROVENANCE', file: 'film-rules.json', rule_id: r.id, source_id: r.source_id });
        }
        if (r.evidence_id && !evidenceById.has(r.evidence_id)) {
          errors.push({ code: 'BROKEN_EVIDENCE_REF', file: 'film-rules.json', rule_id: r.id, evidence_id: r.evidence_id });
        }
      }
    } catch (err) {
      errors.push({ code: 'JSON_PARSE_ERROR', file: 'film-rules.json', reason: err.message });
    }
  } else {
    errors.push({ code: 'MISSING_RULES_FILE', file: 'rules/film-rules.json' });
  }

  const crosswalkPath = path.join(rootKb, 'failures', 'af-err-crosswalk.json');
  let crosswalkCount = 0;
  if (fs.existsSync(crosswalkPath)) {
    try {
      const cwDoc = JSON.parse(fs.readFileSync(crosswalkPath, 'utf8'));
      for (const { field, value } of walkStrings(cwDoc)) {
        const inj = scanPromptInjection(value);
        if (!inj.clean) {
          const cleaned = stripPromptInjection(value);
          quarantinedInjections.push({ file: 'af-err-crosswalk.json', line: 1, field, patterns: inj.matches, sanitized_preview: cleaned.sanitized.slice(0, 160) });
          errors.push({ code: 'PROMPT_INJECTION_DETECTED', file: 'af-err-crosswalk.json', line: 1, field, patterns: inj.matches.map(m => m.pattern_id), reason: `Untrusted instruction override detected in af-err-crosswalk.json (${field})` });
        }
        if (HARDCODED_LOCAL_PATH_RE.test(value)) {
          errors.push({ code: 'HARDCODED_LOCAL_PATH', file: 'af-err-crosswalk.json', line: 1, field, reason: `Machine-specific local path found in af-err-crosswalk.json (${field})` });
        }
      }
      const list = Array.isArray(cwDoc.crosswalk) ? cwDoc.crosswalk : [];
      crosswalkCount = list.length;
      const seenAf = new Set();
      for (const item of list) {
        if (!item.af_err_id || seenAf.has(item.af_err_id)) {
          errors.push({ code: 'INVALID_OR_DUPLICATE_AF_ERR', file: 'af-err-crosswalk.json', id: item.af_err_id });
        }
        seenAf.add(item.af_err_id);
        if (!Array.isArray(item.failure_classes) || item.failure_classes.length === 0) {
          errors.push({ code: 'CROSSWALK_MISSING_FC', file: 'af-err-crosswalk.json', id: item.af_err_id });
        }
      }
    } catch (err) {
      errors.push({ code: 'JSON_PARSE_ERROR', file: 'af-err-crosswalk.json', reason: err.message });
    }
  } else {
    errors.push({ code: 'MISSING_CROSSWALK_FILE', file: 'failures/af-err-crosswalk.json' });
  }

  return {
    ok: errors.length === 0,
    kb_dir: rootKb,
    validated_at: new Date(nowMs).toISOString(),
    counts: {
      sources: sourcesRows.length,
      evidence: evidenceRows.length,
      claims: claimsRows.length,
      models: modelsRows.length,
      tools: toolsRows.length,
      rights: rightsRows.length,
      rules: rulesCount,
      crosswalk: crosswalkCount
    },
    error_count: errors.length,
    warning_count: warnings.length,
    quarantined_injections_count: quarantinedInjections.length,
    errors,
    warnings,
    quarantined_injections: quarantinedInjections
  };
}

// ===== CLI =====
function parseArgs(argv) {
  const args = {
    kbDir: path.join(DEFAULT_STUDIO_ROOT, 'PROJECTS', 'ai-film-knowledge-base'),
    json: false,
    now: new Date()
  };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--json') args.json = true;
    else if (tok === '--kb-dir' && argv[i + 1]) args.kbDir = path.resolve(argv[++i]);
    else if (tok === '--now' && argv[i + 1]) args.now = new Date(argv[++i]);
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const result = validateKnowledgeBase({ kbDir: args.kbDir, now: args.now });
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      `[validate-kb] ok=${result.ok} sources=${result.counts.sources} evidence=${result.counts.evidence} claims=${result.counts.claims} models=${result.counts.models} tools=${result.counts.tools} rights=${result.counts.rights} rules=${result.counts.rules} crosswalk=${result.counts.crosswalk} errors=${result.error_count} warnings=${result.warning_count}`
    );
    for (const err of result.errors) {
      console.error(`  ERROR [${err.code}] ${err.file || ''}${err.line ? `:${err.line}` : ''} ${err.reason || JSON.stringify(err)}`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}
