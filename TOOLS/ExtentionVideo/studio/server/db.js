'use strict';

/**
 * 1STUDIO Film Core V3.3 — Unified SQLite WAL Database Driver (`studio/server/db.js`)
 *
 * Replaces Node 22-only `node:sqlite` with portable `TOOLS/film-core/runtime/db.cjs`
 * (`FilmCoreDb` over Python 3.13 stdlib `sqlite3` WAL mode, `PRAGMA synchronous = FULL`,
 * `PRAGMA foreign_keys = ON`).
 *
 * Runs canonical `TOOLS/film-core/migrations/001_runtime.sql` (22 tables) AND ensures
 * studio legacy & V3.3 extension tables (`scenes`, `corpus_events`, `director_overrides`)
 * exist idempotently on ONE unified SQLite database.
 *
 * Default DB path lives outside Git in `os.tmpdir()` unless overridden via
 * `FILM_RUNTIME_DB_PATH` or `FILM_CORE_DB_PATH`.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function resolveToolsRoot(startDir) {
  let cur = path.resolve(startDir);
  for (let i = 0; i < 8; i += 1) {
    if (
      fs.existsSync(path.join(cur, 'film-core', 'runtime', 'db.cjs')) &&
      fs.existsSync(path.join(cur, 'film-core', 'migrations', '001_runtime.sql'))
    ) {
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return path.resolve(startDir, '..', '..', '..');
}

const TOOLS_ROOT = resolveToolsRoot(__dirname);
const STUDIO_ROOT = path.resolve(TOOLS_ROOT, '..');
const MIGRATIONS_DIR = path.join(TOOLS_ROOT, 'film-core', 'migrations');

const {
  FilmCoreDb,
  StorageUnavailableError,
  ERROR_CODES,
  JOB_STATES,
  canonicalJson,
  sha256Hex,
  toIso,
  toMs,
} = require(path.join(TOOLS_ROOT, 'film-core', 'runtime', 'db.cjs'));

function resolveDefaultDbPath() {
  const envPath = process.env.FILM_RUNTIME_DB_PATH || process.env.FILM_CORE_DB_PATH;
  if (envPath && String(envPath).trim()) {
    return path.resolve(String(envPath).trim());
  }
  return path.join(os.tmpdir(), '1studio-studio', 'runtime.sqlite');
}

const STUDIO_EXTENSION_STATEMENTS = Object.freeze([
  `CREATE TABLE IF NOT EXISTS scenes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    label TEXT NOT NULL,
    prompt TEXT NOT NULL,
    audio_note TEXT,
    status TEXT NOT NULL DEFAULT 'queued',
    attempts INTEGER DEFAULT 0,
    last_error TEXT,
    video_url TEXT,
    account_id TEXT,
    verdict TEXT,
    verdict_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS corpus_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    event_id TEXT UNIQUE,
    type TEXT NOT NULL,
    payload_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS director_overrides (
    override_id TEXT PRIMARY KEY,
    series_id TEXT,
    episode_id TEXT NOT NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('shot', 'track', 'fact', 'audio_bus', 'take')),
    target_id TEXT NOT NULL,
    locked INTEGER NOT NULL DEFAULT 1 CHECK (locked IN (0, 1)),
    locked_by TEXT NOT NULL,
    reason TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (episode_id, target_type, target_id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_scenes_project ON scenes(project_id, idx)',
  'CREATE INDEX IF NOT EXISTS idx_scenes_status ON scenes(status)',
  'CREATE INDEX IF NOT EXISTS idx_corpus_event_id ON corpus_events(event_id)',
  'CREATE INDEX IF NOT EXISTS idx_director_overrides_ep ON director_overrides(episode_id, target_type, target_id)',
]);

const EXTRA_TABLE_COLUMNS = Object.freeze({
  approvals: [
    { name: 'episode_id', definition: 'TEXT' },
    { name: 'policy_hash', definition: 'TEXT' },
    { name: 'session_id', definition: 'TEXT' },
    { name: 'hmac_proof', definition: 'TEXT' },
    { name: 'shot_id', definition: 'TEXT' },
    { name: 'scope', definition: 'TEXT' },
  ],
  takes: [
    { name: 'is_selected', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
});

function ensureStudioSchema(filmDb, { seedDefaultAccount = true } = {}) {
  const ddlOps = STUDIO_EXTENSION_STATEMENTS.map((sql) => ({ mode: 'run', sql, params: [] }));
  const ddlRes = filmDb.tx(ddlOps);
  if (!ddlRes.ok) {
    const err = new Error(ddlRes.message || 'Failed to apply studio extension DDL');
    err.code = ddlRes.code || 'STUDIO_SCHEMA_ERROR';
    throw err;
  }

  for (const [tableName, columns] of Object.entries(EXTRA_TABLE_COLUMNS)) {
    const infoRows = filmDb.queryAll(`PRAGMA table_info("${tableName}")`, []);
    const present = new Set(infoRows.map((r) => r.name));
    const alterOps = [];
    for (const col of columns) {
      if (!present.has(col.name)) {
        alterOps.push({
          mode: 'run',
          sql: `ALTER TABLE "${tableName}" ADD COLUMN "${col.name}" ${col.definition}`,
          params: [],
        });
      }
    }
    if (alterOps.length > 0) {
      const altRes = filmDb.tx(alterOps);
      if (!altRes.ok) {
        const err = new Error(altRes.message || `Failed to extend ${tableName} columns`);
        err.code = altRes.code || 'STUDIO_ALTER_ERROR';
        throw err;
      }
    }
  }

  if (seedDefaultAccount) {
    const countRow = filmDb.queryOne('SELECT COUNT(*) AS cnt FROM accounts', []);
    if (!countRow || Number(countRow.cnt) === 0) {
      const nowIso = toIso();
      const meta = JSON.stringify({
        kind: 'flow',
        credits_left: 100,
        daily_limit: 50,
        used_today: 0,
        chrome_profile_hint: 'Default Profile',
      });
      filmDb.run(
        `INSERT OR IGNORE INTO accounts (
          account_id, label, provider, max_concurrency, min_spacing_sec, status, metadata_json, created_at, updated_at
        ) VALUES (?, ?, ?, 1, 45, 'active', ?, ?, ?)`,
        ['acc-default', 'Flow Account #1 (Default)', 'google-flow', meta, nowIso, nowIso]
      );
    }
  }
}

function createStudioDbHelpers(filmDb) {
  function queryAll(sql, params = []) {
    return filmDb.queryAll(sql, params);
  }

  function queryOne(sql, params = []) {
    return filmDb.queryOne(sql, params);
  }

  function run(sql, params = []) {
    return filmDb.run(sql, params);
  }

  function tx(ops, opts) {
    return filmDb.tx(ops, opts);
  }

  function logEvent(levelOrSpec, message = '', projectId = null, sceneId = null, accountId = null) {
    if (levelOrSpec && typeof levelOrSpec === 'object') {
      return filmDb.logEvent(levelOrSpec);
    }
    const level = String(levelOrSpec || 'info').toLowerCase();
    const entityType = sceneId ? 'scene' : projectId ? 'project' : accountId ? 'account' : 'studio';
    const entityId = String(sceneId || projectId || accountId || 'studio');
    return filmDb.logEvent({
      event_type: `STUDIO_${level.toUpperCase()}`,
      entity_type: entityType,
      entity_id: entityId,
      actor: 'studio_server',
      reason: String(message || ''),
      payload: {
        level,
        message: String(message || ''),
        project_id: projectId || null,
        scene_id: sceneId || null,
        account_id: accountId || null,
      },
    });
  }

  return {
    db: filmDb,
    filmDb,
    dbPath: filmDb.dbPath,
    queryAll,
    queryOne,
    run,
    tx,
    logEvent,
  };
}

function openStudioDb({
  dbPath = null,
  migrationsDir = MIGRATIONS_DIR,
  seedDefaultAccount = true,
  busyTimeoutMs = 5000,
} = {}) {
  const resolvedPath = dbPath ? path.resolve(String(dbPath)) : resolveDefaultDbPath();
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  const filmDb = new FilmCoreDb({
    dbPath: resolvedPath,
    migrationsDir,
    busyTimeoutMs,
  });
  const migrationResult = filmDb.migrate();
  ensureStudioSchema(filmDb, { seedDefaultAccount });
  const helpers = createStudioDbHelpers(filmDb);
  return {
    ...helpers,
    migrationResult,
  };
}

let _defaultHandle = null;

function getDefaultDb() {
  if (!_defaultHandle) {
    _defaultHandle = openStudioDb({ dbPath: resolveDefaultDbPath() });
  }
  return _defaultHandle;
}

function queryAll(sql, params = []) {
  return getDefaultDb().queryAll(sql, params);
}

function queryOne(sql, params = []) {
  return getDefaultDb().queryOne(sql, params);
}

function run(sql, params = []) {
  return getDefaultDb().run(sql, params);
}

function tx(ops, opts) {
  return getDefaultDb().tx(ops, opts);
}

function logEvent(levelOrSpec, message, projectId, sceneId, accountId) {
  return getDefaultDb().logEvent(levelOrSpec, message, projectId, sceneId, accountId);
}

module.exports = {
  openStudioDb,
  getDefaultDb,
  ensureStudioSchema,
  resolveDefaultDbPath,
  resolveToolsRoot,
  queryAll,
  queryOne,
  run,
  tx,
  logEvent,
  get db() {
    return getDefaultDb().filmDb;
  },
  get DB_PATH() {
    return _defaultHandle ? _defaultHandle.dbPath : resolveDefaultDbPath();
  },
  TOOLS_ROOT,
  STUDIO_ROOT,
  MIGRATIONS_DIR,
  FilmCoreDb,
  StorageUnavailableError,
  ERROR_CODES,
  JOB_STATES,
  canonicalJson,
  sha256Hex,
  toIso,
  toMs,
};
