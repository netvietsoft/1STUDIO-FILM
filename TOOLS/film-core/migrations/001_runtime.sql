-- 001_runtime.sql — 1STUDIO Film-Core V3.1 Authoritative SQLite Schema Migration
-- Single-host WAL-compatible DDL (SQLite 3.35+ / Python 3.13 sqlite3 3.50.4 / Node 22+ node:sqlite).
-- Idempotent: safe to run repeatedly; schema_migrations records version 1.
-- Authoritative Single Source of Truth: includes ALL runtime, finance, series, and QA columns
-- natively (zero side-band ALTER TABLE drift required on fresh databases).
-- Policy: Media binaries stay off-Git in external/configured artifact storage; DB stores
-- authoritative state, leases, holds, QA runs, approvals, releases, canon, and cost ledger.

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA busy_timeout = 5000;

-- 1. Schema migration tracking
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

-- 2. Provider accounts (quota & hold boundary — never use raw email as account_id)
CREATE TABLE IF NOT EXISTS accounts (
  account_id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  provider TEXT NOT NULL,
  max_concurrency INTEGER NOT NULL DEFAULT 1 CHECK (max_concurrency >= 1),
  min_spacing_sec INTEGER NOT NULL DEFAULT 45 CHECK (min_spacing_sec >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'held', 'disabled')),
  last_submit_at TEXT,
  metadata_json TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 3. Browser / worker profiles bound to an account (isolated per-profile heartbeat & routing)
CREATE TABLE IF NOT EXISTS profiles (
  profile_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  label TEXT DEFAULT '',
  worker_session_id TEXT,
  extension_version TEXT,
  current_tab_id INTEGER,
  current_project_id TEXT,
  current_provider_project_id TEXT,
  flow_tabs_json TEXT DEFAULT '[]',
  queue_summary_json TEXT,
  last_seen_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'busy', 'degraded', 'stale', 'offline')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 4. Internal film projects mapped cleanly to external provider_project_id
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

-- 5. Submission batches (grouping only — never treated as all-or-nothing success proof)
CREATE TABLE IF NOT EXISTS batches (
  batch_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  provider_project_id TEXT,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  episode_id TEXT,
  idempotency_key TEXT UNIQUE,
  payload_hash TEXT NOT NULL,
  mode TEXT DEFAULT 'video',
  aspect_ratio TEXT DEFAULT '16:9',
  label_prefix TEXT DEFAULT 'SHOT',
  delay_seconds INTEGER,
  auto_start INTEGER DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('CREATED', 'QUEUED', 'RUNNING', 'PARTIAL', 'COMPLETED', 'BLOCKED', 'CANCELLED')),
  total_jobs INTEGER DEFAULT 0,
  payload_json TEXT DEFAULT '{}',
  acked_at TEXT,
  acked_by_profile_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 6. Authoritative generation jobs with fencing epoch, lease, submit grant & UNKNOWN recovery
CREATE TABLE IF NOT EXISTS generation_jobs (
  job_id TEXT PRIMARY KEY,
  batch_id TEXT REFERENCES batches(batch_id),
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  provider_project_id TEXT,
  episode_id TEXT,
  shot_id TEXT NOT NULL,
  take_id TEXT NOT NULL,
  supersedes_take_id TEXT,
  generation_intent_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  profile_id TEXT,
  provider TEXT DEFAULT 'google-flow',
  mode TEXT DEFAULT 'video',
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
  worker_session_id TEXT,
  lease_epoch INTEGER NOT NULL DEFAULT 0 CHECK (lease_epoch >= 0),
  lease_expires_at TEXT,
  submit_grant_id TEXT,
  submit_grant_expires_at TEXT,
  payload_json TEXT NOT NULL,
  required_assets_json TEXT DEFAULT '[]',
  attachment_manifest_json TEXT,
  output_artifact_id TEXT,
  output_sha256 TEXT,
  evidence_ref TEXT,
  error_code TEXT,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  attempt_count INTEGER DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER DEFAULT 3 CHECK (max_attempts >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 7. Versioned reference assets (content-addressed by sha256, never matched by filename alone)
CREATE TABLE IF NOT EXISTS assets (
  asset_id TEXT NOT NULL,
  asset_revision INTEGER NOT NULL CHECK (asset_revision >= 1),
  project_id TEXT NOT NULL,
  entity_id TEXT,
  purpose TEXT,
  filename TEXT DEFAULT '',
  relative_path TEXT,
  sha256 TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  media_type TEXT NOT NULL,
  approval_id TEXT,
  supersedes_asset_id TEXT,
  metadata_json TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, asset_revision)
);

-- 8. Per-asset provider upload verification state scoped to (sha256, provider, account_id, provider_project_id)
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
  error_message TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (sha256, provider, account_id, provider_project_id)
);

-- 9. Durable command queue (eliminates shared lastInspect / transient memory races)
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
  acked_at TEXT,
  acked_by_profile_id TEXT,
  broadcast_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 10. Durable command results queried directly by command_id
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

-- 11. Account-wide holds shared across all profiles and entrypoints (HTTP/MCP/popup/watchdog)
CREATE TABLE IF NOT EXISTS account_holds (
  hold_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(account_id),
  scope TEXT NOT NULL DEFAULT 'account' CHECK (scope IN ('account', 'provider', 'project')),
  reason TEXT NOT NULL,
  retry_after_sec INTEGER CHECK (retry_after_sec IS NULL OR retry_after_sec >= 0),
  policy_version TEXT NOT NULL DEFAULT 'v3.1',
  actor TEXT DEFAULT 'system',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK', 'CLEARED', 'EXPIRED')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT,
  cleared_at TEXT,
  cleared_by TEXT,
  cleared_role TEXT,
  clear_reason TEXT,
  clear_evidence_ref TEXT
);

-- 12. Portable artifact registry (bytes stored outside Git; linked via SHA-256)
CREATE TABLE IF NOT EXISTS artifacts (
  artifact_id TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  media_type TEXT NOT NULL,
  logical_uri TEXT,
  relative_path TEXT,
  metadata_json TEXT,
  producing_run TEXT,
  parent_hashes_json TEXT,
  retention TEXT,
  access_policy TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 13. Takes separating technical/semantic verdicts from explicit approval_status
CREATE TABLE IF NOT EXISTS takes (
  take_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT,
  shot_id TEXT NOT NULL,
  generation_attempt_id TEXT,
  generation_intent_id TEXT,
  provider_operation_id TEXT,
  artifact_id TEXT REFERENCES artifacts(artifact_id),
  sha256 TEXT,
  media_probe_json TEXT,
  qc_revision INTEGER NOT NULL DEFAULT 0 CHECK (qc_revision >= 0),
  technical_verdict TEXT CHECK (technical_verdict IS NULL OR technical_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
  semantic_verdict TEXT CHECK (semantic_verdict IS NULL OR semantic_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
  approval_status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (approval_status IN (
    'IMPORTED_UNVERIFIED', 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED'
  )),
  approval_event_id TEXT,
  supersedes_take_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 14. QA evaluation runs pinned to subject_hash, policy_hash & detector_version
CREATE TABLE IF NOT EXISTS qa_runs (
  run_id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  policy_hash TEXT NOT NULL,
  detector_version TEXT NOT NULL,
  aggregate_verdict TEXT NOT NULL CHECK (aggregate_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
  evidence_json TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL
);

-- 15. Granular QA checks with execution_status, 4-state verdict (never STALE), and applicability proof
CREATE TABLE IF NOT EXISTS qa_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES qa_runs(run_id),
  episode_id TEXT NOT NULL,
  shot_id TEXT,
  take_id TEXT,
  check_id TEXT NOT NULL,
  execution_status TEXT NOT NULL CHECK (execution_status IN ('PENDING', 'RUNNING', 'COMPLETED', 'ERROR')),
  verdict TEXT CHECK (verdict IS NULL OR verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
  applicability INTEGER NOT NULL DEFAULT 1 CHECK (applicability IN (0, 1)),
  applicability_reason TEXT,
  reason_codes_json TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'major', 'minor', 'info')),
  expected_json TEXT,
  observed_json TEXT,
  evidence_json TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('human', 'agent', 'service')),
  actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 16. Authenticated approvals bound cryptographically to subject_hash
CREATE TABLE IF NOT EXISTS approvals (
  approval_id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('human', 'agent', 'service')),
  actor_id TEXT NOT NULL,
  auth_source TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED', 'REVOKED')),
  reason TEXT,
  policy_version TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

-- 17. Immutable episode releases
CREATE TABLE IF NOT EXISTS releases (
  release_id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL,
  manifest_revision INTEGER NOT NULL CHECK (manifest_revision >= 1),
  master_artifact_id TEXT NOT NULL REFERENCES artifacts(artifact_id),
  master_sha256 TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  aggregate_verdict TEXT NOT NULL CHECK (aggregate_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
  selected_take_snapshot_json TEXT NOT NULL,
  approval_ids_json TEXT NOT NULL,
  source_commit TEXT,
  created_at TEXT NOT NULL
);

-- 18. Append-only cost & credit reconciliation ledger (unknown cost is NULL, never 0)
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
  event_kind TEXT DEFAULT 'RESERVATION' CHECK (event_kind IN ('RESERVATION', 'ACTUAL', 'ADJUSTMENT', 'REFUND', 'RELEASE')),
  currency TEXT,
  credit_unit TEXT,
  estimate_amount REAL,
  unknown_exposure_amount REAL DEFAULT 0,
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
  effective_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

-- 19. Episode / project hard-cap budget policies
CREATE TABLE IF NOT EXISTS budget_policies (
  policy_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  episode_id TEXT,
  currency TEXT NOT NULL,
  hard_cap_amount REAL NOT NULL CHECK (hard_cap_amount >= 0),
  unknown_exposure_estimate REAL NOT NULL DEFAULT 1.0 CHECK (unknown_exposure_estimate >= 0),
  allocation_method TEXT DEFAULT 'direct_v1',
  policy_version TEXT DEFAULT 'v3.1',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 20. Versioned series canon with optimistic locking
CREATE TABLE IF NOT EXISTS series_canon (
  series_id TEXT NOT NULL,
  canon_revision INTEGER NOT NULL CHECK (canon_revision >= 1),
  optimistic_revision INTEGER NOT NULL DEFAULT 1 CHECK (optimistic_revision >= 1),
  bible_json TEXT NOT NULL,
  approved_state_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'LOCKED', 'RELEASED', 'SUPERSEDED')),
  approved_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (series_id, canon_revision)
);

-- 21. Versioned episode manifests pinning canon_revision
CREATE TABLE IF NOT EXISTS episode_manifests (
  episode_id TEXT NOT NULL,
  manifest_revision INTEGER NOT NULL CHECK (manifest_revision >= 1),
  series_id TEXT,
  pinned_canon_revision INTEGER,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'IMPORTED_UNVERIFIED', 'LOCKED', 'RELEASED', 'SUPERSEDED')),
  manifest_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (episode_id, manifest_revision)
);

-- 22. Append-only audit & state transition event log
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

-- ===== Indexes for concurrency, reconciliation, provenance & BO dashboards =====

CREATE INDEX IF NOT EXISTS idx_profiles_account_status ON profiles(account_id, status);
CREATE INDEX IF NOT EXISTS idx_profiles_last_seen ON profiles(last_seen_at);

CREATE INDEX IF NOT EXISTS idx_projects_provider_id ON projects(provider_project_id);
CREATE INDEX IF NOT EXISTS idx_projects_series_episode ON projects(series_id, episode_id);

CREATE INDEX IF NOT EXISTS idx_batches_project_status ON batches(project_id, status);
CREATE INDEX IF NOT EXISTS idx_batches_account ON batches(account_id);

CREATE INDEX IF NOT EXISTS idx_jobs_status_account ON generation_jobs(status, account_id);
CREATE INDEX IF NOT EXISTS idx_jobs_project_shot ON generation_jobs(project_id, episode_id, shot_id);
CREATE INDEX IF NOT EXISTS idx_jobs_provider_op ON generation_jobs(provider_operation_id);
CREATE INDEX IF NOT EXISTS idx_jobs_lease ON generation_jobs(status, lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_jobs_intent ON generation_jobs(generation_intent_id);

CREATE INDEX IF NOT EXISTS idx_assets_project_sha ON assets(project_id, sha256);
CREATE INDEX IF NOT EXISTS idx_asset_uploads_lookup ON asset_uploads(account_id, provider_project_id, status);
CREATE INDEX IF NOT EXISTS idx_asset_uploads_asset ON asset_uploads(asset_id, asset_revision);

CREATE INDEX IF NOT EXISTS idx_commands_target_status ON commands(target_profile_id, status, deadline_at);
CREATE INDEX IF NOT EXISTS idx_commands_project ON commands(target_project_id, status);

CREATE INDEX IF NOT EXISTS idx_account_holds_active ON account_holds(account_id, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_artifacts_sha256 ON artifacts(sha256);

CREATE INDEX IF NOT EXISTS idx_takes_shot_approval ON takes(project_id, episode_id, shot_id, approval_status);
CREATE INDEX IF NOT EXISTS idx_takes_sha256 ON takes(sha256);

CREATE INDEX IF NOT EXISTS idx_qa_runs_episode_hash ON qa_runs(episode_id, subject_hash);
CREATE INDEX IF NOT EXISTS idx_qa_checks_run ON qa_checks(run_id, check_id);
CREATE INDEX IF NOT EXISTS idx_qa_checks_shot_take ON qa_checks(episode_id, shot_id, take_id);

CREATE INDEX IF NOT EXISTS idx_approvals_subject ON approvals(subject_type, subject_id, subject_hash);

CREATE INDEX IF NOT EXISTS idx_releases_episode_rev ON releases(episode_id, manifest_revision);

CREATE INDEX IF NOT EXISTS idx_cost_events_project_episode ON cost_events(project_id, episode_id, reconciliation_status);
CREATE INDEX IF NOT EXISTS idx_cost_events_job ON cost_events(job_id);
CREATE INDEX IF NOT EXISTS idx_cost_events_op ON cost_events(provider_operation_id);
CREATE INDEX IF NOT EXISTS idx_cost_events_parent ON cost_events(adjustment_of_event_id);
CREATE INDEX IF NOT EXISTS idx_cost_events_scope_curr ON cost_events(project_id, episode_id, currency);

CREATE INDEX IF NOT EXISTS idx_budget_policies_active ON budget_policies(project_id, episode_id, active);

CREATE INDEX IF NOT EXISTS idx_episode_manifests_series ON episode_manifests(series_id, pinned_canon_revision);

CREATE INDEX IF NOT EXISTS idx_events_entity_ts ON events(entity_type, entity_id, ts);
CREATE INDEX IF NOT EXISTS idx_events_type_ts ON events(event_type, ts);

-- Record migration version 1 idempotently
INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
VALUES (1, '001_runtime', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
