-- schema.sql — AI Studio Database Schema (SQLite)

CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'flow', -- flow | seedance | dreamina | ltx2
    status TEXT NOT NULL DEFAULT 'active', -- active | paused | cooldown
    credits_left INTEGER DEFAULT 100,
    daily_limit INTEGER DEFAULT 50,
    used_today INTEGER DEFAULT 0,
    cooldown_until TEXT,
    chrome_profile_hint TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'cinematic', -- cinematic | tiktok | shorts | ads
    aspect_ratio TEXT NOT NULL DEFAULT '16:9', -- 16:9 | 9:16
    director_lens TEXT, -- Nolan, Villeneuve, Wes Anderson, etc.
    visual_theme TEXT,
    continuity_anchors TEXT,
    status TEXT NOT NULL DEFAULT 'draft', -- draft | running | paused | completed
    account_pref TEXT DEFAULT 'any', -- any | account_id
    delay_seconds INTEGER DEFAULT 45,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS scenes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    label TEXT NOT NULL, -- SHOT_001, SHOT_002...
    prompt TEXT NOT NULL,
    audio_note TEXT,
    status TEXT NOT NULL DEFAULT 'queued', -- draft | queued | dispatched | submitting | sent | rendering | done | failed | skipped
    attempts INTEGER DEFAULT 0,
    last_error TEXT,
    video_url TEXT,
    account_id TEXT,
    verdict TEXT, -- passed | failed | null
    verdict_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    level TEXT NOT NULL DEFAULT 'info', -- info | warn | error | success
    project_id TEXT,
    scene_id TEXT,
    account_id TEXT,
    message TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS corpus_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    event_id TEXT UNIQUE,
    type TEXT NOT NULL,
    payload_json TEXT NOT NULL
);

-- Indices for fast querying
CREATE INDEX IF NOT EXISTS idx_scenes_project ON scenes(project_id, idx);
CREATE INDEX IF NOT EXISTS idx_scenes_status ON scenes(status);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts DESC);
CREATE INDEX IF NOT EXISTS idx_corpus_event_id ON corpus_events(event_id);

-- ======================================================================
-- 1STUDIO-FILM V3.1 Non-Destructive Ops Extension Tables (U16)
-- Supports selected takes, hash-bound artifacts, QA runs/checks,
-- anti-spoof approvals, account holds, and append-only cost ledger.
-- ======================================================================

CREATE TABLE IF NOT EXISTS artifacts (
    artifact_id TEXT PRIMARY KEY,
    project_id TEXT,
    episode_id TEXT,
    media_type TEXT NOT NULL, -- video | audio | image | edl | xml | report | release_manifest
    sha256 TEXT NOT NULL,
    byte_size INTEGER NOT NULL DEFAULT 0,
    logical_uri TEXT,
    relative_path TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS takes (
    take_id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    episode_id TEXT,
    shot_id TEXT NOT NULL,
    generation_attempt_id TEXT,
    generation_intent_id TEXT,
    provider_operation_id TEXT,
    artifact_id TEXT,
    sha256 TEXT,
    artifact_sha256 TEXT,
    media_probe_json TEXT,
    technical_verdict TEXT CHECK (technical_verdict IS NULL OR technical_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
    semantic_verdict TEXT CHECK (semantic_verdict IS NULL OR semantic_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
    approval_status TEXT NOT NULL DEFAULT 'IMPORTED_UNVERIFIED' CHECK (approval_status IN (
        'IMPORTED_UNVERIFIED', 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED'
    )),
    is_selected INTEGER NOT NULL DEFAULT 0,
    supersedes_take_id TEXT,
    approval_event_id TEXT,
    qc_revision INTEGER NOT NULL DEFAULT 0 CHECK (qc_revision >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(artifact_id) REFERENCES artifacts(artifact_id)
);

CREATE TABLE IF NOT EXISTS qa_runs (
    run_id TEXT PRIMARY KEY,
    project_id TEXT,
    episode_id TEXT NOT NULL,
    subject_type TEXT NOT NULL, -- take | master | episode | release
    subject_id TEXT NOT NULL,
    subject_hash TEXT,
    master_sha256 TEXT,
    edl_hash TEXT,
    policy_version TEXT NOT NULL,
    policy_hash TEXT NOT NULL,
    detector_version TEXT NOT NULL,
    aggregate_verdict TEXT NOT NULL CHECK (aggregate_verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
    freshness TEXT NOT NULL DEFAULT 'FRESH' CHECK (freshness IN ('FRESH', 'STALE')),
    evidence_json TEXT,
    provenance_json TEXT NOT NULL DEFAULT '{}',
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT
);

CREATE TABLE IF NOT EXISTS qa_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    episode_id TEXT NOT NULL,
    shot_id TEXT,
    take_id TEXT,
    check_id TEXT NOT NULL,
    execution_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (execution_status IN ('PENDING', 'RUNNING', 'COMPLETED', 'ERROR')),
    verdict TEXT CHECK (verdict IS NULL OR verdict IN ('PASS', 'FAIL', 'REVIEW', 'BLOCKED')),
    applicability INTEGER NOT NULL DEFAULT 1 CHECK (applicability IN (0, 1)),
    applicability_reason TEXT,
    reason_codes_json TEXT NOT NULL DEFAULT '[]',
    severity TEXT NOT NULL DEFAULT 'major' CHECK (severity IN ('critical', 'major', 'minor', 'info')),
    expected_json TEXT,
    observed_json TEXT,
    evidence_json TEXT NOT NULL DEFAULT '[]',
    detector_name TEXT,
    detector_version TEXT,
    policy_version TEXT,
    actor_type TEXT CHECK (actor_type IS NULL OR actor_type IN ('service', 'agent', 'human')),
    actor_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(run_id) REFERENCES qa_runs(run_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS approvals (
    approval_id TEXT PRIMARY KEY,
    subject_type TEXT NOT NULL, -- take | master | canon | release | reference_asset
    subject_id TEXT NOT NULL,
    subject_hash TEXT NOT NULL,
    policy_version TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED', 'REVOKED')),
    actor_type TEXT NOT NULL CHECK (actor_type IN ('human', 'service', 'agent')),
    actor_id TEXT NOT NULL,
    auth_source TEXT NOT NULL, -- authenticated_human_session | service_token | agent_cli
    session_id TEXT,
    reason TEXT,
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Aligned with TOOLS/film-core/migrations/001_runtime.sql (single authoritative enum contract)
CREATE TABLE IF NOT EXISTS account_holds (
    hold_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'account' CHECK (scope IN ('account', 'provider', 'project')),
    reason TEXT NOT NULL,
    retry_after_sec INTEGER CHECK (retry_after_sec IS NULL OR retry_after_sec >= 0),
    policy_version TEXT NOT NULL DEFAULT 'v3.1',
    actor TEXT DEFAULT 'system',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_RECOVERY_CHECK', 'CLEARED', 'EXPIRED')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT,
    updated_at TEXT,
    cleared_at TEXT,
    cleared_by TEXT,
    cleared_role TEXT,
    clear_reason TEXT,
    clear_evidence_ref TEXT
);

-- Aligned with TOOLS/film-core/migrations/001_runtime.sql (PK cost_event_id + reconciliation_status CHECK)
CREATE TABLE IF NOT EXISTS cost_events (
    cost_event_id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    project_id TEXT NOT NULL,
    episode_id TEXT,
    shot_id TEXT,
    take_id TEXT,
    job_id TEXT,
    generation_attempt_id TEXT,
    provider_operation_id TEXT,
    billing_identity TEXT,
    provider TEXT,
    category TEXT NOT NULL DEFAULT 'generation',
    source_type TEXT NOT NULL DEFAULT 'provider_api',
    event_kind TEXT DEFAULT 'RESERVATION' CHECK (event_kind IN ('RESERVATION', 'ACTUAL', 'ADJUSTMENT', 'REFUND', 'RELEASE')),
    currency TEXT,
    credit_unit TEXT,
    estimate_amount REAL, -- NULL when unknown (NEVER coerced to 0!)
    unknown_exposure_amount REAL DEFAULT 0,
    actual_amount REAL, -- NULL until reconciled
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
    effective_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_artifacts_sha256 ON artifacts(sha256);
CREATE INDEX IF NOT EXISTS idx_takes_episode_shot ON takes(episode_id, shot_id, is_selected);
CREATE INDEX IF NOT EXISTS idx_qa_runs_episode ON qa_runs(episode_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_qa_checks_run ON qa_checks(run_id, check_id);
CREATE INDEX IF NOT EXISTS idx_approvals_subject ON approvals(subject_type, subject_id, subject_hash);
CREATE INDEX IF NOT EXISTS idx_account_holds_account ON account_holds(account_id, status);
CREATE INDEX IF NOT EXISTS idx_cost_events_episode ON cost_events(episode_id, reconciliation_status);
