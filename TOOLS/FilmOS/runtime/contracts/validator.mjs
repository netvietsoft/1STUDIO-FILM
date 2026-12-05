/**
 * FilmOS SOP V3.0 — Canonical Hashing & 24-Contract Validator
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseCanonicalShotId } from './id-mapper.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SCHEMA_PATH = path.resolve(__dirname, '..', '..', 'Docs', 'Contracts', 'v3', 'contracts-v3.schema.json');

export const SHA256_RE = /^[a-f0-9]{64}$/;

export const FAILURE_CLASSES = Object.freeze([
  'FC_FACE_IDENTITY',
  'FC_ANATOMY_GLITCH',
  'FC_WARDROBE_DRIFT',
  'FC_ENVIRONMENT_DRIFT',
  'FC_MOTION_COLLAPSE',
  'FC_EXTRA_ENTITY',
  'FC_LIP_SYNC_MISMATCH',
  'FC_PROP_CONTINUITY',
  'FC_STORY_BEAT_MISSING',
  'FC_WRONG_SPEAKER',
  'FC_DIALOGUE_TRUNCATION',
  'FC_UNWANTED_BGM',
  'FC_AUDIO_CLIP',
  'FC_FRAME_FREEZE',
  'FC_CUT_DISCONTINUITY',
  'FC_WRONG_TAKE',
  'FC_MISSING_EVIDENCE',
  'FC_RIGHTS_UNKNOWN',
  'FC_RUNTIME_MISMATCH',
]);

export const GATE_VERDICTS = Object.freeze(['PASS', 'FAIL', 'REVIEW', 'BLOCKED']);

export const TAKE_STATES = Object.freeze([
  'DRAFT_REQUESTED',
  'RESERVED',
  'SUBMITTING',
  'SUBMITTED',
  'RUNNING',
  'RENDERED',
  'QC_REVIEW',
  'APPROVED',
  'REJECTED',
  'NEEDS_HUMAN',
  'UNKNOWN',
  'SUBMIT_UNKNOWN',
  'FAILED',
  'CANCELLED',
  'STALE',
]);

export const TASK_STATES = Object.freeze([
  'BACKLOG',
  'READY',
  'CLAIMED',
  'RUNNING',
  'REVIEW',
  'APPROVED',
  'DONE',
  'BLOCKED',
  'NEEDS_REVISION',
  'CANCELLED',
]);

export const RIGHTS_LAYERS = Object.freeze([
  'code',
  'weights',
  'training_data',
  'generated_output',
  'audio_music_voice',
  'ui_visual_asset',
  'trademark_likeness',
]);

export const RIGHTS_STATUSES = Object.freeze([
  'UNKNOWN',
  'RESEARCH_ONLY',
  'APPROVED_COMMERCIAL',
  'RESTRICTED',
  'EXPIRED',
  'REVOKED',
]);

export const CONTRACT_NAMES = Object.freeze([
  'ProjectBrief',
  'SeriesCanon',
  'CharacterAsset',
  'LocationAsset',
  'PropAsset',
  'ReferenceAssetV3',
  'ShotManifestV3',
  'WorldStateSnapshot',
  'RenderRequest',
  'ProviderCapability',
  'RenderJob',
  'Take',
  'QCResult',
  'GateResult',
  'Approval',
  'CostEvent',
  'Timeline',
  'ReleaseManifest',
  'FailureRecord',
  'ExperienceRecord',
  'SourceRecord',
  'EvidenceRecord',
  'KnowledgeClaim',
  'RightsRecord',
]);

let cachedSchemaBundle = null;

/**
 * Loads and caches the versioned V3 JSON Schema bundle from Docs/Contracts/v3/contracts-v3.schema.json.
 */
export function loadV3SchemaBundle(schemaPath = DEFAULT_SCHEMA_PATH) {
  if (schemaPath === DEFAULT_SCHEMA_PATH && cachedSchemaBundle) {
    return cachedSchemaBundle;
  }
  const raw = fs.readFileSync(schemaPath, 'utf8').replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw);
  if (schemaPath === DEFAULT_SCHEMA_PATH) {
    cachedSchemaBundle = parsed;
  }
  return parsed;
}

/**
 * Deterministic canonical JSON serialization with recursively sorted object keys.
 */
export function canonicalizeJson(value) {
  if (value === null || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError(`Cannot canonicalize non-finite number: ${value}`);
    }
    return JSON.stringify(value);
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => (item === undefined ? 'null' : canonicalizeJson(item)));
    return `[${items.join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined && typeof value[k] !== 'function' && typeof value[k] !== 'symbol')
      .sort();
    const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(value[k])}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

/**
 * Computes lowercase hex SHA-256 of a Buffer or Uint8Array.
 */
export function computeSha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Computes lowercase hex SHA-256 of a UTF-8 string.
 */
export function computeSha256String(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

/**
 * Computes lowercase hex SHA-256 of a file on disk using streaming chunks.
 */
export function computeSha256File(filePath) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`FILE_NOT_FOUND: Cannot hash missing file "${absPath}"`);
  }
  const stat = fs.statSync(absPath);
  if (!stat.isFile()) {
    throw new Error(`NOT_A_FILE: Cannot hash non-file "${absPath}"`);
  }
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(absPath, 'r');
  try {
    const buf = Buffer.allocUnsafe(65536);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

/**
 * Computes deterministic lowercase hex SHA-256 of canonical sorted-keys JSON.
 */
export function computeSha256Json(obj) {
  return computeSha256String(canonicalizeJson(obj));
}

function isIsoDateTime(value) {
  if (typeof value !== 'string' || value.length < 10) return false;
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) {
    return false;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

function matchesSchemaType(value, expectedType) {
  if (Array.isArray(expectedType)) {
    return expectedType.some((t) => matchesSchemaType(value, t));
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

function resolveRef(schemaNode, rootBundle) {
  if (!schemaNode || !schemaNode.$ref) return schemaNode;
  const ref = schemaNode.$ref;
  if (ref.startsWith('#/$defs/')) {
    const defKey = ref.slice('#/$defs/'.length);
    const resolved = rootBundle?.$defs?.[defKey];
    if (!resolved) {
      throw new Error(`Unresolved schema $ref: ${ref}`);
    }
    return resolved;
  }
  throw new Error(`Unsupported $ref format: ${ref}`);
}

function validateAgainstSchema(rawSchema, value, rootBundle, pointer, errors) {
  const schema = resolveRef(rawSchema, rootBundle);
  if (!schema || typeof schema !== 'object') return;

  if (schema.oneOf) {
    const branchValid = schema.oneOf.some((branch) => {
      const branchErrors = [];
      validateAgainstSchema(branch, value, rootBundle, pointer, branchErrors);
      return branchErrors.length === 0;
    });
    if (!branchValid) {
      errors.push(`${pointer}: value does not match any allowed oneOf schema`);
    }
    return;
  }

  if (schema.type !== undefined && !matchesSchemaType(value, schema.type)) {
    const expected = Array.isArray(schema.type) ? schema.type.join('|') : schema.type;
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    errors.push(`${pointer}: expected type ${expected}, got ${actual}`);
    return;
  }

  if (schema.enum !== undefined) {
    if (!schema.enum.includes(value)) {
      errors.push(`${pointer}: value ${JSON.stringify(value)} not in enum [${schema.enum.join(', ')}]`);
    }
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
        errors.push(`${pointer}: string ${JSON.stringify(value)} does not match pattern ${schema.pattern}`);
      }
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${pointer}: number ${value} < minimum ${schema.minimum}`);
    }
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      errors.push(`${pointer}: number ${value} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${pointer}: number ${value} > maximum ${schema.maximum}`);
    }
    if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) {
      errors.push(`${pointer}: number ${value} >= exclusiveMaximum ${schema.exclusiveMaximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${pointer}: array length ${value.length} < minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${pointer}: array length ${value.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.items) {
      for (let i = 0; i < value.length; i++) {
        validateAgainstSchema(schema.items, value[i], rootBundle, `${pointer}[${i}]`, errors);
      }
    }
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (value[reqKey] === undefined) {
          errors.push(`${pointer}.${reqKey}: missing required field`);
        }
      }
    }
    if (schema.properties) {
      for (const [propKey, propSchema] of Object.entries(schema.properties)) {
        if (value[propKey] !== undefined) {
          validateAgainstSchema(propSchema, value[propKey], rootBundle, `${pointer}.${propKey}`, errors);
        }
      }
    }
  }
}

function runSemanticChecks(typeName, data, opts, errors, warnings) {
  const nowMs = opts.now ? new Date(opts.now).getTime() : Date.now();

  if (typeName === 'Approval') {
    if (data.issued_at && !isIsoDateTime(data.issued_at)) {
      errors.push('$.issued_at: invalid ISO-8601 datetime');
    }
    if (data.expires_at && !isIsoDateTime(data.expires_at)) {
      errors.push('$.expires_at: invalid ISO-8601 datetime');
    }
    if (isIsoDateTime(data.issued_at) && isIsoDateTime(data.expires_at)) {
      const issuedMs = Date.parse(data.issued_at);
      const expiresMs = Date.parse(data.expires_at);
      if (expiresMs <= issuedMs) {
        errors.push('$.expires_at: expires_at must be strictly after issued_at');
      }
      if (expiresMs <= nowMs) {
        errors.push(`$.expires_at: APPROVAL_EXPIRED (expired at ${data.expires_at})`);
      }
    }
    if (opts.expectedManifestHash && data.manifest_hash !== opts.expectedManifestHash) {
      errors.push(`$.manifest_hash: APPROVAL_MANIFEST_HASH_MISMATCH (expected ${opts.expectedManifestHash}, got ${data.manifest_hash})`);
    }
    if (opts.requireApproved && data.status !== 'APPROVED') {
      errors.push(`$.status: expected APPROVED, got ${data.status}`);
    }
  }

  if (typeName === 'ShotManifestV3') {
    const dur = data.duration;
    if (dur && typeof dur.min_seconds === 'number' && typeof dur.target_seconds === 'number' && typeof dur.max_seconds === 'number') {
      if (dur.min_seconds > dur.target_seconds || dur.target_seconds > dur.max_seconds) {
        errors.push('$.duration: must satisfy min_seconds <= target_seconds <= max_seconds');
      }
    }
    if (typeof data.id === 'string' && data.hierarchy) {
      try {
        const parsed = parseCanonicalShotId(data.id);
        if (data.hierarchy.episode_id && data.hierarchy.episode_id !== parsed.episode_id) {
          errors.push(`$.hierarchy.episode_id: does not match canonical id (${parsed.episode_id})`);
        }
        if (data.hierarchy.shot_id && data.hierarchy.shot_id !== parsed.shot_id) {
          errors.push(`$.hierarchy.shot_id: does not match canonical id (${parsed.shot_id})`);
        }
      } catch {
        // Already reported by regex pattern validation
      }
    }
  }

  if (typeName === 'Take') {
    if (data.selected_for_master === true) {
      if (data.state !== 'APPROVED') {
        errors.push(`$.selected_for_master: only APPROVED takes may be selected for master (got state="${data.state}")`);
      }
      if (data.purpose === 'draft') {
        errors.push('$.purpose: draft takes cannot be selected_for_master');
      }
    }
    if (data.created_at && !isIsoDateTime(data.created_at)) {
      errors.push('$.created_at: invalid ISO-8601 datetime');
    }
  }

  if (typeName === 'GateResult') {
    if (data.timestamp && !isIsoDateTime(data.timestamp)) {
      errors.push('$.timestamp: invalid ISO-8601 datetime');
    }
    if (data.verdict === 'PASS' && (!Array.isArray(data.evidence_refs) || data.evidence_refs.length === 0)) {
      warnings.push('$.evidence_refs: PASS gate result should reference supporting evidence');
    }
    if (data.verdict === 'PASS' && data.stale === true) {
      errors.push('$.stale: a STALE gate result cannot carry verdict PASS');
    }
  }

  if (typeName === 'QCResult') {
    if (data.created_at && !isIsoDateTime(data.created_at)) {
      errors.push('$.created_at: invalid ISO-8601 datetime');
    }
    const hasCritical = Array.isArray(data.findings) && data.findings.some((f) => f?.severity === 'critical');
    if (hasCritical && data.decision === 'PASS') {
      errors.push('$.decision: QCResult with critical findings cannot have decision PASS');
    }
  }

  if (typeName === 'ProviderCapability') {
    if (data.verified_at && !isIsoDateTime(data.verified_at)) {
      errors.push('$.verified_at: invalid ISO-8601 datetime');
    }
    if (data.expires_at && !isIsoDateTime(data.expires_at)) {
      errors.push('$.expires_at: invalid ISO-8601 datetime');
    }
    if (isIsoDateTime(data.expires_at) && Date.parse(data.expires_at) <= nowMs) {
      warnings.push(`$.expires_at: provider capability expired at ${data.expires_at}`);
    }
  }

  if (typeName === 'RightsRecord') {
    if (data.layers && typeof data.layers === 'object') {
      for (const layerKey of Object.keys(data.layers)) {
        if (!RIGHTS_LAYERS.includes(layerKey)) {
          errors.push(`$.layers.${layerKey}: unknown rights layer (expected one of ${RIGHTS_LAYERS.join(', ')})`);
        } else {
          const layerVal = data.layers[layerKey];
          const layerStatus = typeof layerVal === 'string' ? layerVal : layerVal?.status;
          if (layerStatus && !RIGHTS_STATUSES.includes(layerStatus)) {
            errors.push(`$.layers.${layerKey}.status: invalid rights status "${layerStatus}"`);
          }
        }
      }
    }
    if (data.expires_at && !isIsoDateTime(data.expires_at)) {
      errors.push('$.expires_at: invalid ISO-8601 datetime');
    }
  }

  if (typeName === 'FailureRecord') {
    if (data.detected_at && !isIsoDateTime(data.detected_at)) {
      errors.push('$.detected_at: invalid ISO-8601 datetime');
    }
    if (data.status === 'RESOLVED') {
      if (data.root_cause_status !== 'verified') {
        errors.push('$.root_cause_status: RESOLVED failure requires root_cause_status="verified"');
      }
      if (!data.regression_test_id) {
        errors.push('$.regression_test_id: RESOLVED failure requires regression_test_id');
      }
    }
  }

  if (typeName === 'ExperienceRecord') {
    if (data.created_at && !isIsoDateTime(data.created_at)) {
      errors.push('$.created_at: invalid ISO-8601 datetime');
    }
    if (data.status === 'APPROVED' && !data.approval_id) {
      errors.push('$.approval_id: APPROVED experience record requires approval_id');
    }
    if (data.sample_size === 1) {
      warnings.push('$.sample_size: avoid causal generalization from a single sample (SOP V3 Stage 10)');
    }
  }

  if (typeName === 'Timeline') {
    if (Array.isArray(data.segments)) {
      const seenOrders = new Set();
      for (const seg of data.segments) {
        if (seenOrders.has(seg?.edit_order)) {
          errors.push(`$.segments: duplicate edit_order ${seg.edit_order}`);
        }
        seenOrders.add(seg?.edit_order);
      }
    }
  }

  if (typeName === 'SourceRecord') {
    if (data.retrieved_at && !isIsoDateTime(data.retrieved_at)) {
      errors.push('$.retrieved_at: invalid ISO-8601 datetime');
    }
  }

  if (typeName === 'EvidenceRecord') {
    if (data.captured_at && !isIsoDateTime(data.captured_at)) {
      errors.push('$.captured_at: invalid ISO-8601 datetime');
    }
  }

  if (typeName === 'KnowledgeClaim') {
    if (data.valid_from && !isIsoDateTime(data.valid_from)) {
      errors.push('$.valid_from: invalid ISO-8601 datetime');
    }
    if (data.expires_at && !isIsoDateTime(data.expires_at)) {
      errors.push('$.expires_at: invalid ISO-8601 datetime');
    }
  }

  if (typeName === 'ReferenceAssetV3' && data.approval) {
    const nestedErrors = [];
    runSemanticChecks('Approval', data.approval, {
      ...opts,
      expectedManifestHash: opts.expectedManifestHash || data.file?.sha256,
    }, nestedErrors, warnings);
    for (const e of nestedErrors) {
      errors.push(`$.approval${e.slice(1)}`);
    }
  }
}

/**
 * Validates any of the 24 SOP V3.0 contract objects against the versioned schema bundle
 * and fail-closed semantic rules.
 *
 * @param {string} typeName - One of the 24 CONTRACT_NAMES
 * @param {object} data - Payload to validate
 * @param {object} [opts] - { now, expectedManifestHash, requireApproved, schemaPath }
 * @returns {{ ok: boolean, type: string, errors: string[], warnings: string[] }}
 */
export function validateContract(typeName, data, opts = {}) {
  const errors = [];
  const warnings = [];

  if (!CONTRACT_NAMES.includes(typeName)) {
    return {
      ok: false,
      type: String(typeName),
      errors: [`UNKNOWN_CONTRACT_TYPE: "${typeName}" is not one of the 24 registered V3 contracts`],
      warnings: [],
    };
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return {
      ok: false,
      type: typeName,
      errors: [`$: expected object for contract ${typeName}`],
      warnings: [],
    };
  }

  const bundle = loadV3SchemaBundle(opts.schemaPath || DEFAULT_SCHEMA_PATH);
  const defSchema = bundle.$defs?.[typeName];
  if (!defSchema) {
    return {
      ok: false,
      type: typeName,
      errors: [`SCHEMA_DEFINITION_MISSING: $defs.${typeName} not found in contracts-v3.schema.json`],
      warnings: [],
    };
  }

  validateAgainstSchema(defSchema, data, bundle, '$', errors);
  runSemanticChecks(typeName, data, opts, errors, warnings);

  return {
    ok: errors.length === 0,
    type: typeName,
    errors,
    warnings,
  };
}
