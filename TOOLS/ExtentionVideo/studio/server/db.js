// db.js — SQLite Database interface using built-in node:sqlite (Node 22+)
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'studio.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign keys
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Initialize schema
const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
db.exec(schemaSql);

// Seed default account if empty
const countStmt = db.prepare('SELECT COUNT(*) as count FROM accounts');
const count = countStmt.get().count;
if (count === 0) {
  const seedAccount = db.prepare(`
    INSERT INTO accounts (id, label, kind, status, credits_left, daily_limit, used_today, chrome_profile_hint)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  seedAccount.run('acc-default', 'Tài khoản Flow #1 (Mặc định)', 'flow', 'active', 100, 50, 0, 'Default Profile');
  console.log('[DB] Đã khởi tạo tài khoản mặc định acc-default.');
}

// Helper methods
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.all(...params);
}

function queryOne(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.get(...params);
}

function run(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.run(...params);
}

function logEvent(level, message, projectId = null, sceneId = null, accountId = null) {
  const stmt = db.prepare(`
    INSERT INTO events (level, message, project_id, scene_id, account_id, ts)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `);
  return stmt.run(level, message, projectId, sceneId, accountId);
}

module.exports = {
  db,
  queryAll,
  queryOne,
  run,
  logEvent,
  DB_PATH
};
