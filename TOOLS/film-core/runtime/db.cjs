'use strict';

/**
 * 1STUDIO Film Core V3.1 — Real SQLite WAL Store & Event Journal Wrapper (`db.cjs`)
 * Zero external npm packages: auto-detects `node:sqlite` (Node 22+) or uses Python 3.13
 * stdlib `sqlite3` (3.50.4 WAL mode, PRAGMA foreign_keys = ON, BEGIN IMMEDIATE,
 * sqlite3.Connection.backup() hot WAL backup & verified restore).
 *
 * Schema-aligned 100% with canonical `TOOLS/film-core/migrations/001_runtime.sql`.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ENGINE_PY = path.resolve(__dirname, 'sqlite_engine.py');
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '..', 'migrations');

const ERROR_CODES = Object.freeze({
  ACCOUNT_HELD: 'ACCOUNT_HELD',
  ACCOUNT_CONTEXT_MISMATCH: 'ACCOUNT_CONTEXT_MISMATCH',
  PROJECT_CONTEXT_MISMATCH: 'PROJECT_CONTEXT_MISMATCH',
  PROFILE_OFFLINE: 'PROFILE_OFFLINE',
  STALE_LEASE: 'STALE_LEASE',
  GRANT_EXPIRED: 'GRANT_EXPIRED',
  SUBMISSION_UNKNOWN: 'SUBMISSION_UNKNOWN',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  ASSET_NOT_READY: 'ASSET_NOT_READY',
  ASSET_REVISION_MISMATCH: 'ASSET_REVISION_MISMATCH',
  UNSUPPORTED_REF_COUNT: 'UNSUPPORTED_REF_COUNT',
  UPLOAD_TIMEOUT: 'UPLOAD_TIMEOUT',
  UNSUPPORTED_BATCH_UPLOAD: 'UNSUPPORTED_BATCH_UPLOAD',
  RATE_LIMITED: 'RATE_LIMITED',
  STORAGE_UNAVAILABLE: 'STORAGE_UNAVAILABLE',
  CONTRACT_VERSION_MISMATCH: 'CONTRACT_VERSION_MISMATCH',
  COOLDOWN_NOT_EXPIRED: 'COOLDOWN_NOT_EXPIRED',
  ILLEGAL_STATE_TRANSITION: 'ILLEGAL_STATE_TRANSITION',
  BUDGET_EXCEEDED: 'BUDGET_EXCEEDED',
  RECONCILE_REQUIRED_BEFORE_RELEASE: 'RECONCILE_REQUIRED_BEFORE_RELEASE',
});

const JOB_STATES = Object.freeze([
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

const UPLOAD_STATES = Object.freeze([
  'PENDING',
  'UPLOADING',
  'VERIFYING',
  'READY',
  'FAILED',
  'UNKNOWN',
  'REVIEW_REQUIRED',
]);

const COMMAND_STATUSES = Object.freeze([
  'PENDING',
  'RECEIVED',
  'SUCCEEDED',
  'FAILED',
  'UNKNOWN',
  'TIMED_OUT',
  'CANCELLED',
]);

const VALID_JOB_TRANSITIONS = Object.freeze({
  QUEUED: Object.freeze(['WAIT_ASSETS', 'READY', 'RETRYABLE', 'CANCELLED', 'BLOCKED']),
  WAIT_ASSETS: Object.freeze(['READY', 'RETRYABLE', 'CANCELLED', 'BLOCKED']),
  READY: Object.freeze(['LEASED', 'WAIT_ASSETS', 'RETRYABLE', 'CANCELLED', 'BLOCKED']),
  LEASED: Object.freeze(['SUBMITTING', 'READY', 'RETRYABLE', 'CANCELLED', 'BLOCKED']),
  SUBMITTING: Object.freeze(['SUBMITTED', 'UNKNOWN', 'BLOCKED']),
  SUBMITTED: Object.freeze(['GENERATING', 'OUTPUT_READY', 'UNKNOWN', 'BLOCKED']),
  GENERATING: Object.freeze(['OUTPUT_READY', 'UNKNOWN', 'BLOCKED']),
  OUTPUT_READY: Object.freeze(['BLOCKED']),
  UNKNOWN: Object.freeze(['SUBMITTED', 'GENERATING', 'OUTPUT_READY', 'REVIEW_REQUIRED', 'BLOCKED']),
  REVIEW_REQUIRED: Object.freeze(['SUBMITTED', 'GENERATING', 'OUTPUT_READY', 'CANCELLED', 'BLOCKED']),
  RETRYABLE: Object.freeze(['READY', 'WAIT_ASSETS', 'CANCELLED', 'BLOCKED']),
  CANCELLED: Object.freeze([]),
  BLOCKED: Object.freeze(['READY', 'WAIT_ASSETS', 'REVIEW_REQUIRED', 'CANCELLED']),
});

function canonicalSort(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalSort);
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) out[key] = canonicalSort(value[key]);
  }
  return out;
}

function canonicalJson(value) {
  return JSON.stringify(canonicalSort(value));
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function toIso(now = null) {
  if (!now) return new Date().toISOString();
  if (now instanceof Date) return now.toISOString();
  if (typeof now === 'number') return new Date(now).toISOString();
  return new Date(String(now)).toISOString();
}

function toMs(now = null) {
  if (!now) return Date.now();
  if (now instanceof Date) return now.getTime();
  if (typeof now === 'number') return now;
  return Date.parse(String(now));
}

function detectSqliteBackend() {
  try {
    const nodeSqlite = require('node:sqlite');
    if (nodeSqlite && typeof nodeSqlite.DatabaseSync === 'function') {
      return { backend: 'node-sqlite-detected-python-primary', nodeSqliteAvailable: true };
    }
  } catch {
    // Expected on Node 20
  }
  return { backend: 'python-sqlite3', nodeSqliteAvailable: false };
}

// Inline fallback DDL mirroring 001_runtime.sql (only used when migrationsDir has no .sql files).
const FALLBACK_RUNTIME_DDL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  account_id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  provider TEXT NOT NULL,
  max_concurrency INTEGER NOT NULL DEFAULT 1 CHECK (max_concurrency >= 1),
  min_spacing_sec INTEGER NOT NULL DEFAULT 45 CHECK (min_spacing_sec >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'held', 'disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  profile_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  worker_session_id TEXT,
  current_tab_id INTEGER,
  current_project_id TEXT,
  current_provider_project_id TEXT,
  queue_summary_json TEXT,
  last_seen_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'busy', 'degraded', 'stale', 'offline')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  project_id TEXT PRIMARY KEY,
  provider_project_id TEXT,
  series_id TEXT,
  episode_id TEXT,
  title TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived')),
  config_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS batches (
  batch_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  provider_project_id TEXT,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  idempotency_key TEXT UNIQUE,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CREATED', 'QUEUED', 'RUNNING', 'PARTIAL', 'COMPLETED', 'BLOCKED', 'CANCELLED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS generation_jobs (
  job_id TEXT PRIMARY KEY,
  batch_id TEXT REFERENCES batches(batch_id),
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  provider_project_id TEXT,
  episode_id TEXT,
  shot_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  generation_intent_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  profile_id TEXT,
  provider_operation_id TEXT,
  idempotency_key TEXT UNIQUE NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'QUEUED', 'WAIT_ASSETS', 'READY', 'LEASED', 'SUBMITTING',
    'SUBMITTED', 'GENERATING', 'OUTPUT_READY', 'UNKNOWN',
    'REVIEW_REQUIRED', 'RETRYABLE', 'CANCELLED', 'BLOCKED'
  )),
  previous_state TEXT,
  last_known_provider_state TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  lease_owner TEXT,
  lease_epoch INTEGER NOT NULL DEFAULT 0 CHECK (lease_epoch >= 0),
  lease_expires_at TEXT,
  submit_grant_id TEXT,
  submit_grant_expires_at TEXT,
  payload_json TEXT NOT NULL,
  attachment_manifest_json TEXT,
  output_artifact_id TEXT,
  error_code TEXT,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
  asset_id TEXT NOT NULL,
  asset_revision INTEGER NOT NULL CHECK (asset_revision >= 1),
  project_id TEXT NOT NULL,
  entity_id TEXT,
  purpose TEXT,
  relative_path TEXT,
  sha256 TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  media_type TEXT NOT NULL,
  approval_id TEXT,
  supersedes_asset_id TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, asset_revision)
);

CREATE TABLE IF NOT EXISTS asset_uploads (
  upload_id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  asset_revision INTEGER NOT NULL CHECK (asset_revision >= 1),
  sha256 TEXT NOT NULL,
  provider TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  provider_project_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'PENDING', 'UPLOADING', 'VERIFYING', 'READY', 'FAILED', 'UNKNOWN', 'REVIEW_REQUIRED'
  )),
  provider_asset_id TEXT,
  verification_level TEXT,
  evidence_locator TEXT,
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (sha256, provider, account_id, provider_project_id)
);

CREATE TABLE IF NOT EXISTS commands (
  command_id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  target_profile_id TEXT,
  target_account_id TEXT,
  target_project_id TEXT,
  idempotency_key TEXT UNIQUE,
  payload_hash TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'RECEIVED', 'SUCCEEDED', 'FAILED', 'UNKNOWN', 'TIMED_OUT', 'CANCELLED')),
  deadline_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS command_results (
  command_id TEXT PRIMARY KEY REFERENCES commands(command_id),
  profile_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('RECEIVED', 'SUCCEEDED', 'FAILED', 'UNKNOWN', 'TIMED_OUT')),
  result_json TEXT,
  error_code TEXT,
  error_message TEXT,
  evidence_ref TEXT,
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_holds (
  hold_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  scope TEXT NOT NULL DEFAULT 'account' CHECK (scope IN ('account', 'provider', 'project')),
  reason TEXT NOT NULL,
  policy_version TEXT NOT NULL DEFAULT 'v3.1',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK', 'CLEARED', 'EXPIRED')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  cleared_at TEXT,
  cleared_by TEXT,
  cleared_role TEXT,
  clear_reason TEXT,
  clear_evidence_ref TEXT
);

CREATE TABLE IF NOT EXISTS cost_events (
  cost_event_id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE,
  project_id TEXT NOT NULL,
  episode_id TEXT,
  shot_id TEXT,
  take_id TEXT,
  job_id TEXT,
  provider_operation_id TEXT,
  category TEXT NOT NULL,
  source_type TEXT NOT NULL,
  currency TEXT,
  credit_unit TEXT,
  estimate_amount REAL,
  actual_amount REAL,
  provider_credits_estimated REAL,
  provider_credits_actual REAL,
  price_source TEXT,
  usage_source TEXT,
  reconciliation_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (reconciliation_status IN (
    'PENDING', 'RESERVED', 'RECONCILED', 'ADJUSTED', 'RELEASED', 'UNKNOWN'
  )),
  allocation_method TEXT,
  evidence_id TEXT,
  adjustment_of_event_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS budget_policies (
  policy_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT,
  currency TEXT NOT NULL,
  hard_cap_amount REAL NOT NULL CHECK (hard_cap_amount >= 0),
  unknown_exposure_estimate REAL NOT NULL DEFAULT 1.0 CHECK (unknown_exposure_estimate >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  from_state TEXT,
  to_state TEXT,
  actor TEXT NOT NULL,
  reason TEXT,
  revision INTEGER,
  evidence_ref TEXT,
  payload_json TEXT,
  ts TEXT NOT NULL
);
`;

// Safe additive columns used by V3.1 runtime services on top of 001_runtime.sql
const ENSURE_COLUMNS = {
  accounts: [
    { name: 'last_submit_at', definition: 'TEXT' },
    { name: 'metadata_json', definition: "TEXT DEFAULT '{}'" },
  ],
  profiles: [
    { name: 'label', definition: "TEXT DEFAULT ''" },
    { name: 'extension_version', definition: 'TEXT' },
    { name: 'flow_tabs_json', definition: "TEXT DEFAULT '[]'" },
  ],
  batches: [
    { name: 'episode_id', definition: 'TEXT' },
    { name: 'mode', definition: "TEXT DEFAULT 'video'" },
    { name: 'aspect_ratio', definition: "TEXT DEFAULT '16:9'" },
    { name: 'label_prefix', definition: "TEXT DEFAULT 'SHOT'" },
    { name: 'delay_seconds', definition: 'INTEGER' },
    { name: 'auto_start', definition: 'INTEGER DEFAULT 0' },
    { name: 'total_jobs', definition: 'INTEGER DEFAULT 0' },
    { name: 'payload_json', definition: "TEXT DEFAULT '{}'" },
    { name: 'acked_at', definition: 'TEXT' },
    { name: 'acked_by_profile_id', definition: 'TEXT' },
  ],
  generation_jobs: [
    { name: 'supersedes_take_id', definition: 'TEXT' },
    { name: 'provider', definition: "TEXT DEFAULT 'google-flow'" },
    { name: 'mode', definition: "TEXT DEFAULT 'video'" },
    { name: 'required_assets_json', definition: "TEXT DEFAULT '[]'" },
    { name: 'worker_session_id', definition: 'TEXT' },
    { name: 'attempt_count', definition: 'INTEGER DEFAULT 0' },
    { name: 'max_attempts', definition: 'INTEGER DEFAULT 3' },
    { name: 'evidence_ref', definition: 'TEXT' },
    { name: 'output_sha256', definition: 'TEXT' },
  ],
  assets: [
    { name: 'filename', definition: "TEXT DEFAULT ''" },
    { name: 'metadata_json', definition: "TEXT DEFAULT '{}'" },
  ],
  asset_uploads: [
    { name: 'error_message', definition: 'TEXT' },
    { name: 'verified_at', definition: 'TEXT' },
  ],
  commands: [
    { name: 'acked_at', definition: 'TEXT' },
    { name: 'acked_by_profile_id', definition: 'TEXT' },
    { name: 'broadcast_until', definition: 'TEXT' },
  ],
  account_holds: [
    { name: 'retry_after_sec', definition: 'INTEGER' },
    { name: 'actor', definition: "TEXT DEFAULT 'system'" },
    { name: 'updated_at', definition: 'TEXT' },
  ],
  budget_policies: [
    { name: 'allocation_method', definition: "TEXT DEFAULT 'direct_v1'" },
    { name: 'policy_version', definition: "TEXT DEFAULT 'v3.1'" },
  ],
  cost_events: [
    { name: 'event_kind', definition: "TEXT DEFAULT 'RESERVATION'" },
    { name: 'unknown_exposure_amount', definition: 'REAL DEFAULT 0' },
    { name: 'effective_at', definition: 'TEXT' },
    { name: 'updated_at', definition: 'TEXT' },
  ],
};

const ENSURE_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_cost_events_parent ON cost_events(adjustment_of_event_id)',
  'CREATE INDEX IF NOT EXISTS idx_cost_events_scope_curr ON cost_events(project_id, episode_id, currency)',
];

const REQUIRED_TABLES = Object.freeze([
  'schema_migrations',
  'accounts',
  'projects',
  'profiles',
  'batches',
  'generation_jobs',
  'assets',
  'asset_uploads',
  'commands',
  'command_results',
  'account_holds',
  'events',
  'budget_policies',
  'cost_events',
]);

class StorageUnavailableError extends Error {
  constructor(message, cause = null) {
    super(message || 'SQLite storage unavailable');
    this.name = 'StorageUnavailableError';
    this.code = ERROR_CODES.STORAGE_UNAVAILABLE;
    this.retryable = true;
    if (cause) this.cause = cause;
  }
}

class FilmCoreDb {
  constructor({
    dbPath,
    migrationsDir = DEFAULT_MIGRATIONS_DIR,
    pythonBin = process.env.FILM_CORE_PYTHON || process.env.PYTHON_PATH || process.env.PYTHON_BIN || 'python',
    busyTimeoutMs = 5000,
    simulateStorageError = null,
  } = {}) {
    if (!dbPath) {
      throw new Error('FilmCoreDb requires dbPath');
    }
    this.dbPath = path.resolve(String(dbPath));
    this.migrationsDir = migrationsDir ? path.resolve(String(migrationsDir)) : DEFAULT_MIGRATIONS_DIR;
    this.pythonBin = pythonBin;
    this.busyTimeoutMs = Number(busyTimeoutMs) || 5000;
    this.simulateStorageError = simulateStorageError;
    this.backendInfo = detectSqliteBackend();
    this.migrated = false;
  }

  static open(opts) {
    const db = new FilmCoreDb(opts);
    db.migrate();
    return db;
  }

  _checkFaultInjection(opName) {
    if (!this.simulateStorageError) return;
    if (typeof this.simulateStorageError === 'function') {
      const injected = this.simulateStorageError(opName);
      if (injected) {
        throw new StorageUnavailableError(
          typeof injected === 'string' ? injected : `Simulated storage error on ${opName}`
        );
      }
      return;
    }
    if (this.simulateStorageError === true || this.simulateStorageError === opName) {
      throw new StorageUnavailableError(`Simulated storage error (${opName}): disk full or read-only`);
    }
    if (typeof this.simulateStorageError === 'object' && this.simulateStorageError.enabled) {
      const targetOps = this.simulateStorageError.ops;
      if (!targetOps || targetOps.includes(opName)) {
        throw new StorageUnavailableError(
          this.simulateStorageError.message || `Simulated storage error on ${opName}`
        );
      }
    }
  }

  _invokeEngine(payload) {
    this._checkFaultInjection(payload.op);
    let rawOut;
    try {
      rawOut = execFileSync(this.pythonBin, ['-B', ENGINE_PY], {
        input: JSON.stringify(payload),
        encoding: 'utf8',
        windowsHide: true,
        maxBuffer: 32 * 1024 * 1024,
      });
    } catch (err) {
      const msg = (err.stderr || err.message || 'sqlite_engine execution failed').toString().trim();
      throw new StorageUnavailableError(msg, err);
    }

    let parsed;
    try {
      parsed = JSON.parse(rawOut);
    } catch (err) {
      throw new StorageUnavailableError(`Invalid JSON from sqlite_engine: ${String(rawOut).slice(0, 200)}`, err);
    }

    if (!parsed.ok && parsed.code === ERROR_CODES.STORAGE_UNAVAILABLE) {
      throw new StorageUnavailableError(parsed.message || 'SQLite storage unavailable');
    }
    return parsed;
  }

  _loadMigrations() {
    const migrations = [];
    if (this.migrationsDir && fs.existsSync(this.migrationsDir)) {
      const files = fs
        .readdirSync(this.migrationsDir)
        .filter((f) => f.endsWith('.sql'))
        .sort();
      files.forEach((file, idx) => {
        const full = path.join(this.migrationsDir, file);
        const sql = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
        const match = file.match(/^(\d+)/);
        const version = match ? parseInt(match[1], 10) : idx + 1;
        migrations.push({
          version,
          name: file.replace(/\.sql$/i, ''),
          sql,
        });
      });
    }
    if (!migrations.length) {
      migrations.push({
        version: 1,
        name: '001_runtime_fallback',
        sql: FALLBACK_RUNTIME_DDL,
      });
    }
    return migrations;
  }

  migrate({ simulateMidTxError = false } = {}) {
    const migrations = this._loadMigrations();
    const res = this._invokeEngine({
      op: 'migrate',
      db_path: this.dbPath,
      migrations,
      ensure_sql: FALLBACK_RUNTIME_DDL,
      ensure_columns: ENSURE_COLUMNS,
      ensure_indexes: ENSURE_INDEXES,
      simulate_mid_tx_error: !!simulateMidTxError,
      busy_timeout_ms: this.busyTimeoutMs,
    });
    if (!res.ok) {
      const err = new Error(res.message || 'Migration failed');
      err.code = res.code || 'MIGRATION_FAILED';
      err.details = res;
      throw err;
    }
    const missingTables = REQUIRED_TABLES.filter((t) => !(res.tables || []).includes(t));
    if (missingTables.length) {
      const err = new Error(`Missing required runtime tables after migration: ${missingTables.join(', ')}`);
      err.code = 'SCHEMA_VALIDATION_FAILED';
      throw err;
    }
    this.migrated = true;
    return res;
  }

  tx(ops, { readOnly = false, simulateMidTxErrorAt = null } = {}) {
    return this._invokeEngine({
      op: 'tx',
      db_path: this.dbPath,
      ops,
      read_only: !!readOnly,
      simulate_mid_tx_error_at: simulateMidTxErrorAt,
      busy_timeout_ms: this.busyTimeoutMs,
    });
  }

  queryOne(sql, params = []) {
    const res = this.tx([{ sql, params, mode: 'one' }], { readOnly: true });
    if (!res.ok) {
      const err = new Error(res.message || 'queryOne failed');
      err.code = res.code;
      throw err;
    }
    return res.results[0];
  }

  queryAll(sql, params = []) {
    const res = this.tx([{ sql, params, mode: 'all' }], { readOnly: true });
    if (!res.ok) {
      const err = new Error(res.message || 'queryAll failed');
      err.code = res.code;
      throw err;
    }
    return res.results[0] || [];
  }

  run(sql, params = []) {
    const res = this.tx([{ sql, params, mode: 'run' }]);
    if (!res.ok) {
      const err = new Error(res.message || 'run failed');
      err.code = res.code;
      throw err;
    }
    return res.results[0];
  }

  backup(destPath, { manifestPath = null } = {}) {
    if (!destPath) throw new Error('backup(destPath) requires destPath');
    return this._invokeEngine({
      op: 'backup',
      db_path: this.dbPath,
      dest_path: path.resolve(String(destPath)),
      manifest_path: manifestPath ? path.resolve(String(manifestPath)) : null,
      busy_timeout_ms: this.busyTimeoutMs,
    });
  }

  restore(backupPath, targetPath = this.dbPath, { manifestPath = null } = {}) {
    if (!backupPath) throw new Error('restore(backupPath, targetPath) requires backupPath');
    return this._invokeEngine({
      op: 'restore',
      backup_path: path.resolve(String(backupPath)),
      target_path: path.resolve(String(targetPath)),
      manifest_path: manifestPath ? path.resolve(String(manifestPath)) : null,
      busy_timeout_ms: this.busyTimeoutMs,
    });
  }

  integrityCheck() {
    return this._invokeEngine({
      op: 'integrity',
      db_path: this.dbPath,
      busy_timeout_ms: this.busyTimeoutMs,
    });
  }

  buildLogEventOp({
    event_id = null,
    event_type,
    entity_type,
    entity_id,
    from_state = null,
    to_state = null,
    actor = 'system',
    reason = null,
    revision = null,
    evidence_ref = null,
    payload = {},
    now = null,
  }) {
    const id = event_id || `ev_${crypto.randomUUID()}`;
    const tsIso = toIso(now);
    return {
      event_id: id,
      op: {
        mode: 'run',
        sql: `
          INSERT INTO events (
            event_id, event_type, entity_type, entity_id,
            from_state, to_state, actor, reason,
            revision, evidence_ref, payload_json, ts
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        params: [
          id,
          String(event_type || 'EVENT'),
          String(entity_type || 'system'),
          String(entity_id || ''),
          from_state !== undefined && from_state !== null ? String(from_state) : null,
          to_state !== undefined && to_state !== null ? String(to_state) : null,
          String(actor || 'system'),
          reason !== undefined && reason !== null ? String(reason) : null,
          revision !== undefined && revision !== null ? Number(revision) : null,
          evidence_ref !== undefined && evidence_ref !== null ? String(evidence_ref) : null,
          JSON.stringify(payload || {}),
          tsIso,
        ],
      },
    };
  }

  logEvent(spec) {
    const built = this.buildLogEventOp(spec);
    const res = this.tx([built.op]);
    if (!res.ok) {
      const err = new Error(res.message || 'logEvent failed');
      err.code = res.code;
      throw err;
    }
    return { ok: true, event_id: built.event_id };
  }

  buildEnsureAccountOp(accountId, nowIso) {
    return {
      mode: 'run',
      sql: `
        INSERT OR IGNORE INTO accounts (
          account_id, label, provider, max_concurrency, min_spacing_sec, status, created_at, updated_at
        ) VALUES (?, ?, 'google-flow', 1, 45, 'active', ?, ?)
      `,
      params: [String(accountId), String(accountId), nowIso, nowIso],
    };
  }

  buildEnsureProjectOp(projectId, providerProjectId, _accountId, episodeId, nowIso) {
    return {
      mode: 'run',
      sql: `
        INSERT OR IGNORE INTO projects (
          project_id, provider_project_id, episode_id, title, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'active', ?, ?)
      `,
      params: [
        String(projectId),
        providerProjectId ? String(providerProjectId) : null,
        episodeId ? String(episodeId) : null,
        String(projectId),
        nowIso,
        nowIso,
      ],
    };
  }
}

module.exports = {
  FilmCoreDb,
  StorageUnavailableError,
  detectSqliteBackend,
  canonicalJson,
  sha256Hex,
  toIso,
  toMs,
  ERROR_CODES,
  JOB_STATES,
  UPLOAD_STATES,
  COMMAND_STATUSES,
  VALID_JOB_TRANSITIONS,
  REQUIRED_TABLES,
  FALLBACK_RUNTIME_DDL,
};
