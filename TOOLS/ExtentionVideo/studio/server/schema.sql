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
