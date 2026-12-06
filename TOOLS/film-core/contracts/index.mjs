/**
 * 1STUDIO Film-Core V3.1 — Unified Contracts, Canonical Hashing, Verdict Aggregation & Validator
 * Pure Node.js v20 ESM — Zero external dependencies.
 * 100% compatible with FilmOS SOP V3.0 contracts (TOOLS/FilmOS/Docs/Contracts/v3/contracts-v3.schema.json).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CONTRACT_VERSION = '3.1.0';
export const CANONICALIZATION_SCHEMA_VERSION = 'canon-json-v1';

export const VERDICTS = Object.freeze(['PASS', 'FAIL', 'REVIEW', 'BLOCKED']);

export const EXIT_CODES = Object.freeze({
  PASS: 0,
  INTERNAL_ERROR: 1,
  FAIL: 2,
  REVIEW: 3,
  BLOCKED: 4,
});

export const IMPLEMENTATION_STATUSES = Object.freeze([
  'SPEC_ONLY',
  'IMPLEMENTED',
  'OFFLINE_VERIFIED',
  'LIVE_VERIFIED',
  'PILOT_ACCEPTED',
]);

export const EXECUTION_STATUSES = Object.freeze([
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'ERROR',
]);

export const APPROVAL_STATUSES = Object.freeze([
  'IMPORTED_UNVERIFIED',
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'SUPERSEDED',
]);

export const JOB_STATUSES = Object.freeze([
  'QUEUED',
  'WAIT_ASSETS',
  'READY',
  'LEASED',
  'SUBMITTING',
  'SUBMITTED',
  'GENERATING',
  'OUTPUT_READY',
  'UNKNOWN',
  'REVIEW_REQUIRED',
  'RETRYABLE',
  'CANCELLED',
  'BLOCKED',
]);

// 14 core V3.1 Spec §3.11 standardized runtime error codes (length preserved at 14 for verify.mjs --profile film compatibility)
export const RUNTIME_ERROR_CODES = Object.freeze([
  'ACCOUNT_HELD',
  'ACCOUNT_CONTEXT_MISMATCH',
  'PROJECT_CONTEXT_MISMATCH',
  'PROFILE_OFFLINE',
  'STALE_LEASE',
  'SUBMISSION_UNKNOWN',
  'IDEMPOTENCY_CONFLICT',
  'ASSET_NOT_READY',
  'ASSET_REVISION_MISMATCH',
  'UPLOAD_TIMEOUT',
  'UNSUPPORTED_BATCH_UPLOAD',
  'RATE_LIMITED',
  'STORAGE_UNAVAILABLE',
  'CONTRACT_VERSION_MISMATCH',
]);

// 8 extended operational runtime error codes aligned 1:1 with runtime.schema.json ($defs.RuntimeErrorCode) & db.cjs
export const EXTENDED_RUNTIME_ERROR_CODES = Object.freeze([
  'COMMAND_TIMEOUT',
  'UNSUPPORTED_COMMAND_ACTION',
  'BUDGET_EXCEEDED',
  'ILLEGAL_STATE_TRANSITION',
  'COOLDOWN_NOT_EXPIRED',
  'RECONCILE_REQUIRED_BEFORE_RELEASE',
  'GRANT_EXPIRED',
  'UNSUPPORTED_REF_COUNT',
]);

export const ALL_RUNTIME_ERROR_CODES = Object.freeze([
  ...RUNTIME_ERROR_CODES,
  ...EXTENDED_RUNTIME_ERROR_CODES,
]);

export const VERDICT_PRECEDENCE = Object.freeze({
  FAIL: 4,
  BLOCKED: 3,
  REVIEW: 2,
  PASS: 1,
});

export const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

const PLACEHOLDER_TOKEN_RE = /<(?:computed-sha256|frame-id|actual-version|verified-reviewer-id|[a-z0-9_.: -]{2,48})>|\b(?:TODO|TBD|FIXME|PLACEHOLDER)\b/i;
const WINDOWS_ABS_PATH_RE = /^(?:[A-Za-z]:[\\/]|file:\/\/\/[A-Za-z]:\/)/;
const SIGNED_URL_PARAM_RE = /[?&](?:X-Amz-Signature|X-Goog-Signature|Signature|sig|token)=/i;

export const V31_SCHEMA_FILES = Object.freeze({
  'runtime': 'runtime.schema.json',
  'qa-result.v1': 'qa-result.v1.schema.json',
  'release-manifest.v1': 'release-manifest.v1.schema.json',
  'episode-v1': 'episode-v1.schema.json',
  'take-v1': 'take-v1.schema.json',
  'edl-v1': 'edl-v1.schema.json',
  'artifact-v1': 'artifact-v1.schema.json',
  'world-state-v1': 'world-state-v1.schema.json',
});

const CONTRACT_ALIASES = Object.freeze({
  'qa-result': { file: 'qa-result.v1' },
  'qa-result.v1': { file: 'qa-result.v1' },
  'qa-result.v1.schema.json': { file: 'qa-result.v1' },
  'QAResult': { file: 'qa-result.v1' },
  'release-manifest': { file: 'release-manifest.v1' },
  'release-manifest.v1': { file: 'release-manifest.v1' },
  'release-manifest.v1.schema.json': { file: 'release-manifest.v1' },
  'ReleaseManifestV31': { file: 'release-manifest.v1' },
  'episode': { file: 'episode-v1' },
  'episode-v1': { file: 'episode-v1' },
  'episode-v1.schema.json': { file: 'episode-v1' },
  'EpisodeManifest': { file: 'episode-v1' },
  'take': { file: 'take-v1' },
  'take-v1': { file: 'take-v1' },
  'take-v1.schema.json': { file: 'take-v1' },
  'TakeV1': { file: 'take-v1' },
  'edl': { file: 'edl-v1' },
  'edl-v1': { file: 'edl-v1' },
  'edl-v1.schema.json': { file: 'edl-v1' },
  'EDL': { file: 'edl-v1' },
  'artifact': { file: 'artifact-v1' },
  'artifact-v1': { file: 'artifact-v1' },
  'artifact-v1.schema.json': { file: 'artifact-v1' },
  'Artifact': { file: 'artifact-v1' },
  'world-state': { file: 'world-state-v1' },
  'world-state-v1': { file: 'world-state-v1' },
  'world-state-v1.schema.json': { file: 'world-state-v1' },
  'WorldState': { file: 'world-state-v1' },
  'JobSubmitRequest': { file: 'runtime', def: 'JobSubmitRequest' },
  'CommandRequest': { file: 'runtime', def: 'CommandRequest' },
  'CommandResult': { file: 'runtime', def: 'CommandResult' },
  'AccountHold': { file: 'runtime', def: 'AccountHold' },
  'ProfileHeartbeat': { file: 'runtime', def: 'ProfileHeartbeat' },
  'AssetUpload': { file: 'runtime', def: 'AssetUpload' },
  'SubmitGrant': { file: 'runtime', def: 'SubmitGrant' },
  'RuntimeErrorResponse': { file: 'runtime', def: 'RuntimeErrorResponse' },
  'RuntimeErrorCode': { file: 'runtime', def: 'RuntimeErrorCode' },
  'JobStatus': { file: 'runtime', def: 'JobStatus' },
});

const schemaCache = new Map();

/**
 * Loads and caches a V3.1 JSON Schema file from TOOLS/film-core/contracts/.
 */
export function loadV31Schema(schemaKey) {
  const normalized = String(schemaKey || '').trim();
  const filename = V31_SCHEMA_FILES[normalized] || (normalized.endsWith('.json') ? normalized : null);
  if (!filename) {
    throw new Error(`UNKNOWN_V31_SCHEMA: "${schemaKey}"`);
  }
  const absPath = path.join(__dirname, filename);
  if (schemaCache.has(absPath)) {
    return schemaCache.get(absPath);
  }
  const raw = fs.readFileSync(absPath, 'utf8').replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw);
  schemaCache.set(absPath, parsed);
  return parsed;
}

/**
 * Loads all 8 V3.1 JSON Schema files and returns a map of key -> parsed schema object.
 */
export function loadAllV31Schemas() {
  const out = {};
  for (const key of Object.keys(V31_SCHEMA_FILES)) {
    out[key] = loadV31Schema(key);
  }
  return out;
}

/**
 * Deterministic canonical JSON serialization with recursively sorted object keys.
 * Byte-compatible with FilmOS V3.0 canonicalizeJson().
 */
export function canonicalizeJson(obj) {
  if (obj === null || typeof obj === 'boolean') {
    return JSON.stringify(obj);
  }
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) {
      throw new TypeError(`Cannot canonicalize non-finite number: ${obj}`);
    }
    return JSON.stringify(Object.is(obj, -0) ? 0 : obj);
  }
  if (typeof obj === 'string') {
    return JSON.stringify(obj);
  }
  if (obj instanceof Date) {
    return JSON.stringify(obj.toISOString());
  }
  if (Array.isArray(obj)) {
    const items = obj.map((item) => (item === undefined ? 'null' : canonicalizeJson(item)));
    return `[${items.join(',')}]`;
  }
  if (typeof obj === 'object') {
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined && typeof obj[k] !== 'function' && typeof obj[k] !== 'symbol')
      .sort();
    const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

/**
 * Computes deterministic lowercase hex SHA-256 over canonical sorted-keys JSON.
 * Pass `{ schemaVersion }` to compute a schema-version-pinned hash envelope,
 * or omit options for raw canonical JSON SHA-256 (100% compatible with FilmOS V3.0).
 */
export function computeCanonicalSha256(obj, options = {}) {
  const target = options && options.schemaVersion
    ? {
        canonicalization_version: options.canonicalizationVersion || CANONICALIZATION_SCHEMA_VERSION,
        schema_version: String(options.schemaVersion),
        payload: obj,
      }
    : obj;
  const canonical = canonicalizeJson(target);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Returns full versioned canonical digest metadata for provenance records.
 */
export function computeCanonicalDigest(obj, { schemaVersion = CONTRACT_VERSION } = {}) {
  const canonicalJson = canonicalizeJson(obj);
  const sha256 = crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
  return {
    canonicalization_version: CANONICALIZATION_SCHEMA_VERSION,
    schema_version: schemaVersion,
    sha256,
    byte_size: Buffer.byteLength(canonicalJson, 'utf8'),
  };
}

/**
 * Maps a canonical V3.1 gate/release verdict to its mandatory CLI exit code.
 * 0 = PASS, 2 = FAIL, 3 = REVIEW, 4 = BLOCKED, 1 = INTERNAL_ERROR (unexpected/invalid).
 */
export function exitCodeForVerdict(verdict) {
  switch (verdict) {
    case 'PASS':
      return EXIT_CODES.PASS;
    case 'FAIL':
      return EXIT_CODES.FAIL;
    case 'REVIEW':
      return EXIT_CODES.REVIEW;
    case 'BLOCKED':
      return EXIT_CODES.BLOCKED;
    default:
      return EXIT_CODES.INTERNAL_ERROR;
  }
}

function normalizeApplicability(check) {
  if (check && typeof check.applicability === 'object' && check.applicability !== null) {
    return {
      applicable: check.applicability.applicable !== false,
      reason: check.applicability.reason ?? check.applicability_reason ?? null,
      policyAllowsNa: Boolean(check.applicability.policy_allows_na ?? check.policy_allows_na),
    };
  }
  if (typeof check?.applicability === 'boolean') {
    return {
      applicable: check.applicability,
      reason: check.applicability_reason ?? null,
      policyAllowsNa: Boolean(check.policy_allows_na),
    };
  }
  return {
    applicable: true,
    reason: null,
    policyAllowsNa: false,
  };
}

function isCheckStale(check) {
  if (!check || typeof check !== 'object') return false;
  if (check.stale === true) return true;
  if (String(check.evidence_freshness || '').toUpperCase() === 'STALE') return true;
  if (String(check.freshness || '').toUpperCase() === 'STALE') return true;
  return false;
}

/**
 * Aggregates QA/gate check verdicts under strict V3.1 precedence:
 *   FAIL > BLOCKED > REVIEW > PASS
 *
 * Rules enforced:
 *  - Empty checks or missing requiredCheckIds -> BLOCKED (fail-closed).
 *  - execution_status === 'PENDING' | 'RUNNING' | 'ERROR' -> BLOCKED.
 *  - applicability === false requires non-empty applicability_reason AND policy_allows_na === true,
 *    otherwise escalates to BLOCKED (forbids silently skipping required gates).
 *  - STALE is evidence freshness metadata, NEVER a 5th verdict; stale evidence blocks release (BLOCKED)
 *    while preserving `evidence_freshness: 'STALE'` and `stale_checks[]`.
 *  - Preserves all child reason codes without masking.
 */
export function aggregateVerdicts(checks, options = {}) {
  const {
    requiredCheckIds = [],
    treatStaleAsBlocked = true,
  } = options;

  const reasonCodesSet = new Set();
  const staleChecks = [];
  const missingRequiredChecks = [];
  const notApplicableChecks = [];
  const childResults = [];
  const counts = { PASS: 0, FAIL: 0, REVIEW: 0, BLOCKED: 0, PENDING: 0, NOT_APPLICABLE: 0 };

  let aggregate = null;
  const escalate = (nextVerdict) => {
    if (!aggregate || VERDICT_PRECEDENCE[nextVerdict] > VERDICT_PRECEDENCE[aggregate]) {
      aggregate = nextVerdict;
    }
  };

  if (!Array.isArray(checks) || checks.length === 0) {
    reasonCodesSet.add('NO_CHECKS_PROVIDED');
    return {
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      precedence: 'FAIL > BLOCKED > REVIEW > PASS',
      counts,
      reason_codes: [...reasonCodesSet],
      evidence_freshness: 'FRESH',
      stale_checks: staleChecks,
      missing_required_checks: [...requiredCheckIds],
      not_applicable_checks: notApplicableChecks,
      child_results: childResults,
    };
  }

  const seenCheckIds = new Set();

  for (let i = 0; i < checks.length; i += 1) {
    const check = checks[i];
    const checkId = String(check?.check_id || check?.gate_id || `check_${i}`);
    seenCheckIds.add(checkId);

    const childReasons = Array.isArray(check?.reason_codes)
      ? check.reason_codes.map((r) => String(r)).filter(Boolean)
      : [];
    for (const rc of childReasons) reasonCodesSet.add(rc);

    const stale = isCheckStale(check);
    if (stale) {
      staleChecks.push(checkId);
      if (treatStaleAsBlocked) {
        reasonCodesSet.add(`STALE_EVIDENCE:${checkId}`);
      }
    }

    const app = normalizeApplicability(check);
    if (!app.applicable) {
      const hasReason = typeof app.reason === 'string' && app.reason.trim().length > 0;
      if (hasReason && app.policyAllowsNa) {
        counts.NOT_APPLICABLE += 1;
        notApplicableChecks.push({
          check_id: checkId,
          applicability_reason: app.reason.trim(),
          policy_allows_na: true,
        });
        childResults.push({
          check_id: checkId,
          execution_status: check?.execution_status || 'COMPLETED',
          verdict: null,
          applicable: false,
          applicability_reason: app.reason.trim(),
          evidence_freshness: stale ? 'STALE' : 'FRESH',
          reason_codes: childReasons,
        });
        continue;
      }
      const skipCode = !hasReason
        ? `INVALID_NA_MISSING_REASON:${checkId}`
        : `INVALID_NA_POLICY_FORBIDS_SKIP:${checkId}`;
      reasonCodesSet.add(skipCode);
      counts.BLOCKED += 1;
      escalate('BLOCKED');
      childResults.push({
        check_id: checkId,
        execution_status: check?.execution_status || 'ERROR',
        verdict: 'BLOCKED',
        applicable: false,
        evidence_freshness: stale ? 'STALE' : 'FRESH',
        reason_codes: [...childReasons, skipCode],
      });
      continue;
    }

    const execStatus = check?.execution_status ? String(check.execution_status).toUpperCase() : 'COMPLETED';
    if (execStatus === 'PENDING' || execStatus === 'RUNNING') {
      const code = `CHECK_${execStatus}:${checkId}`;
      reasonCodesSet.add(code);
      counts.PENDING += 1;
      counts.BLOCKED += 1;
      escalate('BLOCKED');
      childResults.push({
        check_id: checkId,
        execution_status: execStatus,
        verdict: 'BLOCKED',
        applicable: true,
        evidence_freshness: stale ? 'STALE' : 'FRESH',
        reason_codes: [...childReasons, code],
      });
      continue;
    }

    if (execStatus === 'ERROR') {
      const code = `CHECK_EXECUTION_ERROR:${checkId}`;
      reasonCodesSet.add(code);
      counts.BLOCKED += 1;
      escalate('BLOCKED');
      childResults.push({
        check_id: checkId,
        execution_status: execStatus,
        verdict: 'BLOCKED',
        applicable: true,
        evidence_freshness: stale ? 'STALE' : 'FRESH',
        reason_codes: [...childReasons, code],
      });
      continue;
    }

    const rawVerdict = check?.verdict;
    if (rawVerdict === 'STALE') {
      const code = `INVALID_VERDICT_STALE_IS_METADATA:${checkId}`;
      reasonCodesSet.add(code);
      staleChecks.push(checkId);
      counts.BLOCKED += 1;
      escalate('BLOCKED');
      childResults.push({
        check_id: checkId,
        execution_status: execStatus,
        verdict: 'BLOCKED',
        applicable: true,
        evidence_freshness: 'STALE',
        reason_codes: [...childReasons, code],
      });
      continue;
    }

    if (!VERDICTS.includes(rawVerdict)) {
      const code = `MISSING_OR_INVALID_VERDICT:${checkId}`;
      reasonCodesSet.add(code);
      counts.BLOCKED += 1;
      escalate('BLOCKED');
      childResults.push({
        check_id: checkId,
        execution_status: execStatus,
        verdict: 'BLOCKED',
        applicable: true,
        evidence_freshness: stale ? 'STALE' : 'FRESH',
        reason_codes: [...childReasons, code],
      });
      continue;
    }

    let effectiveVerdict = rawVerdict;
    if (stale && treatStaleAsBlocked && effectiveVerdict !== 'FAIL') {
      effectiveVerdict = 'BLOCKED';
    }

    counts[effectiveVerdict] += 1;
    escalate(effectiveVerdict);
    childResults.push({
      check_id: checkId,
      execution_status: execStatus,
      verdict: effectiveVerdict,
      raw_verdict: rawVerdict,
      applicable: true,
      evidence_freshness: stale ? 'STALE' : 'FRESH',
      reason_codes: childReasons,
    });
  }

  for (const reqId of requiredCheckIds) {
    if (!seenCheckIds.has(reqId)) {
      missingRequiredChecks.push(reqId);
      reasonCodesSet.add(`REQUIRED_CHECK_MISSING:${reqId}`);
      counts.BLOCKED += 1;
      escalate('BLOCKED');
    }
  }

  if (!aggregate) {
    reasonCodesSet.add('NO_APPLICABLE_CHECKS_EXECUTED');
    aggregate = 'BLOCKED';
  }

  return {
    verdict: aggregate,
    exit_code: exitCodeForVerdict(aggregate),
    precedence: 'FAIL > BLOCKED > REVIEW > PASS',
    counts,
    reason_codes: [...reasonCodesSet],
    evidence_freshness: staleChecks.length > 0 ? 'STALE' : 'FRESH',
    stale_checks: [...new Set(staleChecks)],
    missing_required_checks: missingRequiredChecks,
    not_applicable_checks: notApplicableChecks,
    child_results: childResults,
  };
}

// ===== JSON Schema Draft-07 & Placeholder Hygiene Validator =====

function matchesType(value, expectedType) {
  if (Array.isArray(expectedType)) {
    return expectedType.some((t) => matchesType(value, t));
  }
  switch (expectedType) {
    case 'null':
      return value === null;
    case 'boolean':
      return typeof value === 'boolean';
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'array':
      return Array.isArray(value);
    case 'object':
      return value !== null && typeof value === 'object' && !Array.isArray(value);
    default:
      return true;
  }
}

function resolveRef(node, rootSchema) {
  if (!node || !node.$ref) return node;
  const ref = node.$ref;
  if (ref.startsWith('#/$defs/')) {
    const key = ref.slice('#/$defs/'.length);
    const resolved = rootSchema?.$defs?.[key];
    if (!resolved) {
      throw new Error(`UNRESOLVED_SCHEMA_REF: ${ref}`);
    }
    return resolved;
  }
  throw new Error(`UNSUPPORTED_SCHEMA_REF: ${ref}`);
}

function validateNode(rawSchema, value, rootSchema, pointer, errors) {
  const schema = resolveRef(rawSchema, rootSchema);
  if (!schema || typeof schema !== 'object') return;

  if (schema.oneOf) {
    const matches = schema.oneOf.filter((branch) => {
      const subErrors = [];
      validateNode(branch, value, rootSchema, pointer, subErrors);
      return subErrors.length === 0;
    });
    if (matches.length === 0) {
      errors.push(`${pointer}: value does not match any allowed oneOf schema`);
    }
    return;
  }

  if (schema.anyOf) {
    const ok = schema.anyOf.some((branch) => {
      const subErrors = [];
      validateNode(branch, value, rootSchema, pointer, subErrors);
      return subErrors.length === 0;
    });
    if (!ok) {
      errors.push(`${pointer}: value does not match any allowed anyOf schema`);
    }
    return;
  }

  if (schema.allOf) {
    for (const branch of schema.allOf) {
      validateNode(branch, value, rootSchema, pointer, errors);
    }
  }

  if (schema.type !== undefined && !matchesType(value, schema.type)) {
    const expected = Array.isArray(schema.type) ? schema.type.join('|') : schema.type;
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    errors.push(`${pointer}: expected type ${expected}, got ${actual}`);
    return;
  }

  if (schema.enum !== undefined && !schema.enum.includes(value)) {
    errors.push(`${pointer}: value ${JSON.stringify(value)} is not in enum [${schema.enum.join(', ')}]`);
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${pointer}: string length ${value.length} < minLength ${schema.minLength}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${pointer}: string length ${value.length} > maxLength ${schema.maxLength}`);
    }
    if (schema.pattern !== undefined) {
      const re = new RegExp(schema.pattern);
      if (!re.test(value)) {
        errors.push(`${pointer}: string ${JSON.stringify(value)} failed pattern ${schema.pattern}`);
      }
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${pointer}: value ${value} < minimum ${schema.minimum}`);
    }
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      errors.push(`${pointer}: value ${value} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${pointer}: value ${value} > maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${pointer}: array length ${value.length} < minItems ${schema.minItems}`);
    }
    if (schema.items) {
      for (let i = 0; i < value.length; i += 1) {
        validateNode(schema.items, value[i], rootSchema, `${pointer}[${i}]`, errors);
      }
    }
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, reqKey) || value[reqKey] === undefined) {
          errors.push(`${pointer}: missing required property "${reqKey}"`);
        }
      }
    }
    if (schema.properties) {
      for (const [propKey, propSchema] of Object.entries(schema.properties)) {
        if (Object.prototype.hasOwnProperty.call(value, propKey) && value[propKey] !== undefined) {
          validateNode(propSchema, value[propKey], rootSchema, `${pointer}.${propKey}`, errors);
        }
      }
    }
  }
}

function scanPlaceholdersAndHashes(value, pointer, keyName, errors) {
  if (typeof value === 'string') {
    if (PLACEHOLDER_TOKEN_RE.test(value)) {
      errors.push(`${pointer}: placeholder string rejected (${JSON.stringify(value)})`);
    }
    if (
      keyName &&
      /(?:^|_)sha256$|(?:^|_)hash$/i.test(keyName) &&
      keyName !== 'parent_hashes' &&
      !SHA256_HEX_RE.test(value)
    ) {
      errors.push(`${pointer}: invalid SHA-256 hex digest (${JSON.stringify(value)})`);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const childKey = keyName === 'parent_hashes' ? 'parent_hash' : keyName;
      scanPlaceholdersAndHashes(value[i], `${pointer}[${i}]`, childKey, errors);
    }
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      scanPlaceholdersAndHashes(v, `${pointer}.${k}`, k, errors);
    }
  }
}

function validateDomainInvariants(resolvedFile, data, errors) {
  if (!data || typeof data !== 'object') return;

  if (resolvedFile === 'qa-result.v1') {
    const execStatus = data.execution_status;
    const app = normalizeApplicability(data);
    if (data.verdict === 'STALE') {
      errors.push('$.verdict: "STALE" is evidence freshness metadata, never a 5th verdict');
    }
    if (execStatus === 'PENDING' && data.verdict !== null) {
      errors.push('$.verdict: must be null when execution_status is PENDING');
    }
    if (execStatus === 'COMPLETED' && app.applicable && !VERDICTS.includes(data.verdict)) {
      errors.push('$.verdict: must be one of PASS|FAIL|REVIEW|BLOCKED when execution_status is COMPLETED and applicable');
    }
    if (!app.applicable) {
      if (typeof app.reason !== 'string' || app.reason.trim().length === 0) {
        errors.push('$.applicability_reason: non-empty reason required when applicability is false');
      }
      if (!app.policyAllowsNa) {
        errors.push('$.policy_allows_na: must be true when applicability is false (cannot silently skip required gates)');
      }
    }
    if (execStatus === 'COMPLETED' && data.verdict === 'PASS' && (!Array.isArray(data.evidence) || data.evidence.length === 0)) {
      errors.push('$.evidence: PASS verdict requires at least one concrete evidence record');
    }
  }

  if (resolvedFile === 'episode-v1') {
    if (typeof data.runtime_min_frames === 'number' && typeof data.runtime_max_frames === 'number') {
      if (data.runtime_max_frames < data.runtime_min_frames) {
        errors.push('$.runtime_max_frames: must be >= runtime_min_frames');
      }
    }
    if (Array.isArray(data.shots)) {
      data.shots.forEach((s, i) => {
        if (typeof s?.source_in_frames === 'number' && typeof s?.source_out_frames === 'number') {
          if (s.source_out_frames <= s.source_in_frames) {
            errors.push(`$.shots[${i}].source_out_frames: must be > source_in_frames`);
          }
        }
      });
    }
  }

  if (resolvedFile === 'edl-v1') {
    if (Array.isArray(data.shots)) {
      data.shots.forEach((s, i) => {
        if (typeof s?.source_in_frame === 'number' && typeof s?.source_out_frame === 'number') {
          if (s.source_out_frame <= s.source_in_frame) {
            errors.push(`$.shots[${i}].source_out_frame: must be > source_in_frame`);
          }
        }
        if (typeof s?.timeline_start_frame === 'number' && typeof s?.timeline_end_frame === 'number') {
          if (s.timeline_end_frame <= s.timeline_start_frame) {
            errors.push(`$.shots[${i}].timeline_end_frame: must be > timeline_start_frame`);
          }
        }
      });
    }
  }

  if (resolvedFile === 'artifact-v1') {
    if (typeof data.relative_path === 'string') {
      if (WINDOWS_ABS_PATH_RE.test(data.relative_path) || data.relative_path.startsWith('/') || data.relative_path.includes('..')) {
        errors.push(`$.relative_path: must be a clean relative path without drive letters or traversal (${JSON.stringify(data.relative_path)})`);
      }
    }
    if (typeof data.logical_uri === 'string') {
      if (WINDOWS_ABS_PATH_RE.test(data.logical_uri)) {
        errors.push(`$.logical_uri: hardcoded Windows/file-drive URI rejected (${JSON.stringify(data.logical_uri)})`);
      }
      if (SIGNED_URL_PARAM_RE.test(data.logical_uri)) {
        errors.push('$.logical_uri: expiring signed URL query parameters are forbidden in persisted artifact manifests');
      }
    }
  }

  if (resolvedFile === 'release-manifest.v1') {
    if (data.aggregate_verdict === 'PASS') {
      if (!Array.isArray(data.approval_ids) || data.approval_ids.length === 0) {
        errors.push('$.approval_ids: aggregate_verdict=PASS requires at least one verified approval_id');
      }
      if (Array.isArray(data.selected_take_snapshot)) {
        data.selected_take_snapshot.forEach((t, i) => {
          if (t?.approval_status !== 'APPROVED' || !t?.approval_event_id) {
            errors.push(`$.selected_take_snapshot[${i}]: aggregate_verdict=PASS requires every selected take to be APPROVED with an approval_event_id`);
          }
        });
      }
    }
  }
}

/**
 * Validates data against a V3.1 contract schema AND rejects placeholders / invalid SHA-256 digests.
 * Accepts schema keys ('qa-result.v1', 'episode-v1', 'edl-v1', ...) or runtime $defs names
 * ('JobSubmitRequest', 'CommandRequest', 'AccountHold', 'SubmitGrant', ...).
 */
export function validateV31Contract(name, data) {
  const key = String(name || '').trim();
  let target = CONTRACT_ALIASES[key] || null;
  if (!target && key.startsWith('runtime.')) {
    target = { file: 'runtime', def: key.slice('runtime.'.length) };
  }
  if (!target) {
    return {
      ok: false,
      contract: key,
      version: CONTRACT_VERSION,
      errors: [`UNKNOWN_CONTRACT: "${key}" is not a registered V3.1 contract`],
    };
  }

  const rootSchema = loadV31Schema(target.file);
  const schemaNode = target.def ? rootSchema?.$defs?.[target.def] : rootSchema;
  if (!schemaNode) {
    return {
      ok: false,
      contract: key,
      version: CONTRACT_VERSION,
      errors: [`UNKNOWN_SCHEMA_DEF: "${target.def}" not found in ${target.file}`],
    };
  }

  const errors = [];
  validateNode(schemaNode, data, rootSchema, '$', errors);
  scanPlaceholdersAndHashes(data, '$', null, errors);
  if (!target.def) {
    validateDomainInvariants(target.file, data, errors);
  }

  return {
    ok: errors.length === 0,
    contract: target.def ? `${target.file}#/$defs/${target.def}` : target.file,
    version: rootSchema.version || CONTRACT_VERSION,
    errors,
  };
}
