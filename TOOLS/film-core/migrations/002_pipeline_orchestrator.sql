-- =============================================================================
-- 1STUDIO Film Core V3.4 — Durable SQLite Pipeline Orchestrator Migration
-- File: TOOLS/film-core/migrations/002_pipeline_orchestrator.sql
-- Additive WAL migration (runs automatically after 001_runtime.sql -> 24 tables).
-- Zero external dependencies (SQLite 3.50+ WAL, PRAGMA foreign_keys = ON).
-- =============================================================================

-- 23. Durable pipeline runs with optimistic checkpoint CAS & pause/resume state
CREATE TABLE IF NOT EXISTS pipeline_runs (
  run_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  pipeline_type TEXT NOT NULL CHECK (pipeline_type IN (
    'novel_to_film_offline',
    'episode_postprod_qa',
    'full_film_pipeline'
  )),
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL CHECK (status IN (
    'QUEUED',
    'RUNNING',
    'PAUSED',
    'AWAITING_HUMAN_PIN',
    'BLOCKED',
    'FAILED',
    'COMPLETED',
    'CANCELLED'
  )),
  current_stage TEXT,
  stage_order_json TEXT NOT NULL,
  input_json TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  context_json TEXT NOT NULL DEFAULT '{}',
  checkpoint_version INTEGER NOT NULL DEFAULT 1 CHECK (checkpoint_version >= 1),
  pause_requested INTEGER NOT NULL DEFAULT 0 CHECK (pause_requested IN (0, 1)),
  last_error_code TEXT,
  last_error_message TEXT,
  created_by TEXT NOT NULL DEFAULT 'film-core-orchestrator',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  finished_at TEXT
);

-- 24. Per-stage durable checkpoints, attempt budgets & hashed stage outputs
CREATE TABLE IF NOT EXISTS pipeline_steps (
  step_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES pipeline_runs(run_id) ON DELETE CASCADE,
  stage_index INTEGER NOT NULL CHECK (stage_index >= 0),
  stage_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'PENDING',
    'RUNNING',
    'SUCCEEDED',
    'FAILED',
    'BLOCKED',
    'AWAITING_HUMAN_PIN',
    'SKIPPED',
    'CANCELLED'
  )),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
  idempotency_key TEXT NOT NULL,
  input_hash TEXT,
  output_json TEXT,
  output_hash TEXT,
  verdict TEXT CHECK (verdict IS NULL OR verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
  error_code TEXT,
  error_message TEXT,
  started_at TEXT,
  finished_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (run_id, stage_name)
);

-- ===== Indexes for crash recovery, dashboard status & stage checkpoint lookups =====

CREATE INDEX IF NOT EXISTS idx_pipeline_runs_status_updated ON pipeline_runs(status, updated_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_runs_project_episode ON pipeline_runs(project_id, episode_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_steps_run_stage ON pipeline_steps(run_id, stage_index);
CREATE INDEX IF NOT EXISTS idx_pipeline_steps_status ON pipeline_steps(status, updated_at);

-- Record migration version 2 idempotently
INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
VALUES (2, '002_pipeline_orchestrator', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
