#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Versioned Series, World State & Legacy EP01 Migration
 * Tasks: U14, U18, SERIES-01..06, OPS-01, CRIT-02, MAJ-02 #7
 *
 * Pure Node.js v20+ ESM — ZERO external npm packages, ZERO hardcoded paths.
 * Guarantees:
 * - SERIES-01: Arbitrary shot counts & act structures; 100% episode-v1.schema.json compliant!
 * - SERIES-02: Strict separation of declared_state, observed_candidates, and approved_state; 100% world-state-v1.schema.json compliant!
 * - SERIES-03: Episode pins canon_revision / pinned_canon_revision; updating series canon does NOT mutate pinned episodes!
 * - SERIES-04: computeRetakeStateDiff identifies exact changed facts + affected downstream shots/episodes!
 * - SERIES-05: Optimistic concurrency locking (optimistic_revision) -> REVISION_CONFLICT, zero silent LWW!
 * - MAJ-02 #7: Forbids mutating RELEASED episodes, forbids promoting status='RELEASED' without verified approval,
 *   forbids mutating LOCKED/RELEASED canon without verified approval, and supports optional SQLite sync
 *   (series_canon & episode_manifests in 001_runtime.sql)!
 * - SERIES-06 / OPS-01: Legacy EP01 import preserves legacy_id, marks IMPORTED_UNVERIFIED (never auto-APPROVED),
 *   flags 189.25s vs 180s ±3% mismatch as REVIEW, writes ZERO mutations in dryRun=true, and rolls back cleanly on error.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES, canonicalStringify } from '../runtime/doctor.mjs';
import { computeCanonicalSha256, validateV31Contract } from '../contracts/index.mjs';
import { sha256File } from '../postprod/media-validator.mjs';
import { loadPolicyWithHash } from '../quality/evidence/provenance.mjs';
import { validateApprovalRecord } from '../quality/release-gate.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_POLICY_PATH = path.resolve(__dirname, '..', 'quality', 'policies', 'pilot-1080p-v1.json');
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '..', 'migrations');

export const SERIES_MANAGER_VERSION = 'film-core-series/3.2.0';

function flattenState(obj, prefix = '', out = {}) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    if (prefix) out[prefix] = obj;
    return out;
  }
  const keys = Object.keys(obj).sort();
  if (keys.length === 0 && prefix) {
    out[prefix] = {};
    return out;
  }
  for (const k of keys) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    const val = obj[k];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      flattenState(val, nextKey, out);
    } else {
      out[nextKey] = val;
    }
  }
  return out;
}

function normalizeResolutionString(res) {
  if (typeof res === 'string' && /^\d+x\d+$/i.test(res.trim())) {
    return res.trim().toLowerCase();
  }
  if (res && typeof res === 'object' && Number(res.width) > 0 && Number(res.height) > 0) {
    return `${Math.round(Number(res.width))}x${Math.round(Number(res.height))}`;
  }
  return '1920x1080';
}

function normalizeShotAudioPolicy(rawPolicy, dialogueRequired) {
  const s = String(rawPolicy || '').toLowerCase();
  if (s === 'dialogue' || s === 'ambience_only' || s === 'music_only' || s === 'silent_intentional') {
    return s;
  }
  return dialogueRequired === false ? 'ambience_only' : 'dialogue';
}

function normalizeTransitionSpec(tr) {
  if (tr === null) return null;
  if (!tr || typeof tr !== 'object') {
    return { type: 'hard_cut', duration_frames: 0 };
  }
  const raw = String(tr.type || 'hard_cut').toLowerCase();
  const typeMap = {
    hard_cut: 'hard_cut',
    cross_dissolve: 'cross_dissolve',
    dissolve: 'cross_dissolve',
    xfade: 'cross_dissolve',
    fade: 'cross_dissolve',
    dip_to_black: 'dip_to_black',
    fade_in: 'fade_in',
    fade_out: 'fade_out',
    wipe: 'wipe',
    baked: 'baked',
  };
  const canonicalType = typeMap[raw] || 'baked';
  return {
    type: canonicalType,
    duration_frames: Number.isInteger(tr.duration_frames) && tr.duration_frames >= 0 ? tr.duration_frames : 0,
    ...(Number.isInteger(tr.handles_required_frames) ? { handles_required_frames: tr.handles_required_frames } : {}),
    ...(canonicalType === 'baked' || tr.baked ? { baked: true } : {}),
  };
}

function normalizeEpisodeShots(rawShots) {
  const arr = Array.isArray(rawShots) ? rawShots : [];
  return arr.map((s, idx) => {
    const shotId = s?.shot_id || `SHOT_${String(idx + 1).padStart(3, '0')}`;
    const dialogueRequired = s?.dialogue_required !== undefined ? Boolean(s.dialogue_required) : true;
    const inFrames = Number.isInteger(s?.source_in_frames)
      ? s.source_in_frames
      : Number.isInteger(s?.source_in_frame)
        ? s.source_in_frame
        : 0;
    const outFrames = Number.isInteger(s?.source_out_frames)
      ? s.source_out_frames
      : Number.isInteger(s?.source_out_frame)
        ? s.source_out_frame
        : inFrames + 24;
    const safeIn = Math.max(0, inFrames);
    const safeOut = Math.max(safeIn + 1, outFrames);
    const occ = s?.permitted_occlusion;
    const normOcc =
      typeof occ === 'boolean' || (occ && typeof occ === 'object')
        ? occ
        : typeof occ === 'number'
          ? { max_occluded: occ }
          : false;

    return {
      ...structuredClone(s || {}),
      shot_id: shotId,
      edit_order: Number.isInteger(s?.edit_order) && s.edit_order >= 1 ? s.edit_order : idx + 1,
      selected_take_id: s?.selected_take_id ?? null,
      dialogue_required: dialogueRequired,
      audio_policy: normalizeShotAudioPolicy(s?.audio_policy, dialogueRequired),
      expected_speakers: Array.isArray(s?.expected_speakers) ? s.expected_speakers : [],
      expected_character_ids: Array.isArray(s?.expected_character_ids) ? s.expected_character_ids : [],
      expected_count_by_segment: Array.isArray(s?.expected_count_by_segment) ? s.expected_count_by_segment : [],
      permitted_occlusion: normOcc,
      wardrobe_version: s?.wardrobe_version ?? 'v1',
      prop_state_in: s?.prop_state_in && typeof s.prop_state_in === 'object' ? s.prop_state_in : {},
      prop_state_out: s?.prop_state_out && typeof s.prop_state_out === 'object' ? s.prop_state_out : {},
      reference_bundle_revision: s?.reference_bundle_revision ?? 1,
      source_in_frames: safeIn,
      source_out_frames: safeOut,
      source_in_frame: safeIn,
      source_out_frame: safeOut,
      transition_to_next: normalizeTransitionSpec(s?.transition_to_next),
    };
  });
}

function normalizeEpisodeActs(rawActs, normalizedShots) {
  const orderedIds = normalizedShots.map((s) => s.shot_id);
  if (!Array.isArray(rawActs) || rawActs.length === 0) {
    return [
      {
        act_id: 'act_1',
        title: 'Act 1',
        name: 'Act 1',
        shot_ids: orderedIds,
        lookdev_profile: null,
      },
    ];
  }
  return rawActs.map((a, idx) => {
    const actId = String(a?.act_id ?? a?.id ?? `act_${idx + 1}`);
    const title = String(a?.title || a?.name || actId);
    const shotIds =
      Array.isArray(a?.shot_ids) && a.shot_ids.length > 0
        ? a.shot_ids.map(String)
        : normalizedShots.filter((s) => String(s.act_id || '') === actId).map((s) => s.shot_id);
    return {
      act_id: actId,
      title,
      name: title,
      shot_ids: shotIds.length > 0 ? shotIds : orderedIds,
      lookdev_profile: a?.lookdev_profile ?? a?.lookdev ?? null,
    };
  });
}

/**
 * Compute exact state diff and affected downstream shots/episodes on a retake (SERIES-04).
 */
export function computeRetakeStateDiff(shotId, oldEndState = {}, newEndState = {}, dependencyGraph = {}) {
  const flatOld = flattenState(oldEndState || {});
  const flatNew = flattenState(newEndState || {});
  const allKeys = new Set([...Object.keys(flatOld), ...Object.keys(flatNew)]);

  const stateDiff = [];
  for (const key of Array.from(allKeys).sort()) {
    const hasOld = Object.prototype.hasOwnProperty.call(flatOld, key);
    const hasNew = Object.prototype.hasOwnProperty.call(flatNew, key);
    if (!hasOld && hasNew) {
      stateDiff.push({ key, change_type: 'ADDED', before: undefined, after: flatNew[key] });
    } else if (hasOld && !hasNew) {
      stateDiff.push({ key, change_type: 'REMOVED', before: flatOld[key], after: undefined });
    } else if (canonicalStringify(flatOld[key]) !== canonicalStringify(flatNew[key])) {
      stateDiff.push({ key, change_type: 'CHANGED', before: flatOld[key], after: flatNew[key] });
    }
  }

  const changedKeySet = new Set(stateDiff.map((d) => d.key));
  const releasedEpisodes = new Set(
    Array.isArray(dependencyGraph?.released_episodes) ? dependencyGraph.released_episodes : []
  );

  const adjacency = new Map();
  const addEdge = (from, to, meta = {}) => {
    if (!from || !to) return;
    if (!adjacency.has(from)) adjacency.set(from, []);
    adjacency.get(from).push({ to, ...meta });
  };

  if (Array.isArray(dependencyGraph)) {
    for (const e of dependencyGraph) addEdge(e.from, e.to, e);
  } else if (dependencyGraph && typeof dependencyGraph === 'object') {
    if (Array.isArray(dependencyGraph.edges)) {
      for (const e of dependencyGraph.edges) addEdge(e.from, e.to, e);
    } else {
      for (const [k, targets] of Object.entries(dependencyGraph)) {
        if (k === 'released_episodes' || k === 'episode_of') continue;
        if (Array.isArray(targets)) {
          for (const t of targets) {
            if (typeof t === 'string') addEdge(k, t, {});
            else if (t && typeof t === 'object') addEdge(k, t.to || t.shot_id || t.id, t);
          }
        }
      }
    }
  }

  const affectedShots = [];
  const affectedEpisodes = new Set();
  const releasedEpisodesImpacted = new Set();
  const visited = new Set([shotId]);

  if (stateDiff.length > 0) {
    const queue = [shotId];
    while (queue.length > 0) {
      const cur = queue.shift();
      const edges = adjacency.get(cur) || [];
      for (const edge of edges) {
        if (Array.isArray(edge.watched_keys) && edge.watched_keys.length > 0) {
          const matched = edge.watched_keys.some(
            (wk) => changedKeySet.has(wk) || Array.from(changedKeySet).some((ck) => ck.startsWith(`${wk}.`))
          );
          if (!matched) continue;
        }
        const target = edge.to;
        if (!target || visited.has(target)) continue;
        visited.add(target);
        affectedShots.push(target);

        let epId = edge.episode_id || dependencyGraph?.episode_of?.[target] || null;
        if (!epId && target.includes(':')) {
          epId = target.split(':')[0];
        }
        if (epId) {
          affectedEpisodes.add(epId);
          if (releasedEpisodes.has(epId)) {
            releasedEpisodesImpacted.add(epId);
          }
        }
        queue.push(target);
      }
    }
  }

  return {
    schema_version: '1.0.0',
    shot_id: shotId,
    has_state_change: stateDiff.length > 0,
    state_diff: stateDiff,
    affected_shots: affectedShots,
    affected_episodes: Array.from(affectedEpisodes),
    invalidation_scope: {
      draft_renders_invalidated: stateDiff.length > 0 && affectedShots.length > 0,
      released_episodes_auto_mutated: false,
      released_episodes_needing_new_revision: Array.from(releasedEpisodesImpacted),
      review_required: stateDiff.length > 0,
    },
  };
}

function normalizeLegacyAssetRef(rawPath, projectDir) {
  if (!rawPath) return { relative_path: null, resolved_path: null, bytes_present: false };
  const s = String(rawPath).replace(/\\/g, '/');
  const assetsIdx = s.toLowerCase().lastIndexOf('/assets/');
  let rel = null;
  if (assetsIdx !== -1) {
    rel = s.slice(assetsIdx + 1);
  } else if (!path.isAbsolute(rawPath) && !/^[a-z]:/i.test(s)) {
    rel = s.replace(/^\.\/+/, '');
  } else {
    rel = path.basename(s);
  }
  const absCandidate = path.resolve(projectDir, rel);
  const exists = fs.existsSync(absCandidate);
  return {
    relative_path: rel,
    resolved_path: exists ? absCandidate : null,
    bytes_present: exists,
    sha256: exists ? sha256File(absCandidate) : null,
    byte_size: exists ? fs.statSync(absCandidate).size : null,
  };
}

function buildWorldFacts({ declared_state = {}, approved_state = {}, validFrom = 'EP01:SHOT_001' }) {
  const facts = [];
  for (const [key, val] of Object.entries(declared_state || {})) {
    const [entityId, ...rest] = key.split('.');
    facts.push({
      fact_id: `fact_decl_${computeCanonicalSha256({ key, val }).slice(0, 12)}`,
      entity_id: entityId || null,
      attribute: rest.length ? rest.join('.') : key,
      value: val,
      valid_from: validFrom,
      valid_until: null,
      evidence_ref: 'manifest://declared_state',
      confidence: 1.0,
      authority: 'declared',
    });
  }
  for (const [key, rec] of Object.entries(approved_state || {})) {
    const [entityId, ...rest] = key.split('.');
    const isObj = rec && typeof rec === 'object' && Object.prototype.hasOwnProperty.call(rec, 'value');
    facts.push({
      fact_id: `fact_appr_${computeCanonicalSha256({ key, rec }).slice(0, 12)}`,
      entity_id: entityId || null,
      attribute: rest.length ? rest.join('.') : key,
      value: isObj ? rec.value : rec,
      valid_from: (isObj && rec.valid_from) || validFrom,
      valid_until: null,
      evidence_ref: (isObj && rec.evidence_ref) || 'canon://approved_state',
      confidence: 1.0,
      authority: isObj && rec.authority === 'human' ? 'human_override' : 'approved_canon',
    });
  }
  return facts;
}

export class SeriesManager {
  constructor({ storePath = null, db = null, dbPath = null } = {}) {
    const isSqliteStore = Boolean(
      db ||
        dbPath ||
        (typeof storePath === 'string' && /\.(?:sqlite|sqlite3|db)$/i.test(storePath))
    );
    this.storePath = !isSqliteStore && storePath ? path.resolve(storePath) : null;
    this.db = null;

    if (db) {
      this.db = db;
    } else if (isSqliteStore) {
      const targetDbPath = path.resolve(dbPath || storePath);
      const { FilmCoreDb } = require('../runtime/db.cjs');
      this.db = FilmCoreDb.open({ dbPath: targetDbPath, migrationsDir: DEFAULT_MIGRATIONS_DIR });
    }

    this.state = {
      schema_version: '1.0.0',
      series: {},
      episodes: {},
      episode_history: {},
      audit_log: [],
    };
    this._sqliteRawSeriesBible = new Map();
    this._sqliteRawEpisodeManifest = new Map();

    if (this.storePath && fs.existsSync(this.storePath)) {
      this.state = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
      if (!this.state.episode_history) this.state.episode_history = {};
    } else if (this.db) {
      this._hydrateFromSqlite();
    }
  }

  _hydrateFromSqlite() {
    if (!this.db) return;
    try {
      const nextSeries = {};
      const nextEpisodes = {};
      const nextEpisodeHistory = {};
      const nextRawSeriesBible = new Map();
      const nextRawEpisodeManifest = new Map();

      const canonRows = this.db.queryAll(
        'SELECT * FROM series_canon ORDER BY series_id ASC, canon_revision ASC',
        []
      );
      for (const r of canonRows) {
        const bible = JSON.parse(r.bible_json || '{}');
        const approvedState = JSON.parse(r.approved_state_json || '{}');
        if (!nextSeries[r.series_id]) {
          nextSeries[r.series_id] = {
            series_id: r.series_id,
            title: bible.title || r.series_id,
            owner: bible.owner || null,
            status: r.status || 'DRAFT',
            canon_revision: Number(r.canon_revision),
            optimistic_revision: Number(r.optimistic_revision || 1),
            observation_revision: Number(bible.observation_revision || 0),
            canon_history: [],
            declared_state: bible.declared_state || {},
            observed_candidates: bible.observed_candidates || [],
            approved_state: approvedState,
            transitions: bible.transitions || [],
            episode_ids: [],
            created_at: r.created_at,
            updated_at: r.updated_at,
          };
        }
        const s = nextSeries[r.series_id];
        const canonObj = bible.canon || bible;
        s.title = bible.title || s.title;
        s.owner = bible.owner ?? s.owner;
        s.canon_revision = Math.max(s.canon_revision, Number(r.canon_revision));
        s.optimistic_revision = Math.max(s.optimistic_revision, Number(r.optimistic_revision || 1));
        s.observation_revision = Number(bible.observation_revision ?? s.observation_revision ?? 0);
        s.status = r.status || s.status;
        s.declared_state = bible.declared_state || s.declared_state;
        s.observed_candidates = Array.isArray(bible.observed_candidates)
          ? bible.observed_candidates
          : s.observed_candidates;
        s.transitions = Array.isArray(bible.transitions) ? bible.transitions : s.transitions;
        s.approved_state = approvedState;
        s.updated_at = r.updated_at;
        s.canon_history.push({
          canon_revision: Number(r.canon_revision),
          canon: canonObj,
          canon_hash: computeCanonicalSha256(canonObj),
          status: r.status || 'DRAFT',
          approved_by: r.approved_by || null,
          created_at: r.created_at,
        });
        nextRawSeriesBible.set(r.series_id, r.bible_json);
      }

      const epRows = this.db.queryAll(
        'SELECT * FROM episode_manifests ORDER BY episode_id ASC, manifest_revision ASC',
        []
      );
      for (const er of epRows) {
        const ep = JSON.parse(er.manifest_json || '{}');
        ep.manifest_revision = Number(er.manifest_revision);
        ep.optimistic_revision = Number(ep.optimistic_revision ?? er.manifest_revision);
        ep.observation_revision = Number(ep.observation_revision ?? 0);
        ep.status = er.status || ep.status;
        if (!nextEpisodeHistory[er.episode_id]) nextEpisodeHistory[er.episode_id] = [];
        nextEpisodeHistory[er.episode_id].push(structuredClone(ep));
        nextEpisodes[er.episode_id] = ep;
        nextRawEpisodeManifest.set(er.episode_id, er.manifest_json);
        if (er.series_id && nextSeries[er.series_id]) {
          if (!nextSeries[er.series_id].episode_ids.includes(er.episode_id)) {
            nextSeries[er.series_id].episode_ids.push(er.episode_id);
          }
        }
      }

      this.state.series = nextSeries;
      this.state.episodes = nextEpisodes;
      this.state.episode_history = nextEpisodeHistory;
      this._sqliteRawSeriesBible = nextRawSeriesBible;
      this._sqliteRawEpisodeManifest = nextRawEpisodeManifest;
    } catch {
      // Non-fatal if tables are not yet initialized
    }
  }

  _buildSeriesBiblePayload(seriesRec) {
    const latest = seriesRec.canon_history[seriesRec.canon_history.length - 1];
    return {
      title: seriesRec.title,
      owner: seriesRec.owner,
      canon: latest?.canon || {},
      declared_state: seriesRec.declared_state || {},
      observed_candidates: seriesRec.observed_candidates || [],
      observation_revision: Number(seriesRec.observation_revision || 0),
      transitions: seriesRec.transitions || [],
    };
  }

  _insertSeriesToSqlite(seriesRec) {
    if (!this.db || !seriesRec) return { ok: true };
    const latest = seriesRec.canon_history[seriesRec.canon_history.length - 1];
    const bibleJson = JSON.stringify(this._buildSeriesBiblePayload(seriesRec));
    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok FROM series_canon WHERE series_id = ?`,
        params: [seriesRec.series_id],
        fail_code: 'SERIES_ALREADY_EXISTS',
        fail_message: `Series ${seriesRec.series_id} already exists in SQLite`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        sql: `INSERT INTO series_canon
          (series_id, canon_revision, optimistic_revision, bible_json, approved_state_json, status, approved_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          seriesRec.series_id,
          seriesRec.canon_revision,
          seriesRec.optimistic_revision,
          bibleJson,
          JSON.stringify(seriesRec.approved_state || {}),
          seriesRec.status || 'DRAFT',
          latest?.approved_by || null,
          latest?.created_at || seriesRec.created_at,
          seriesRec.updated_at,
        ],
        fail_code: 'SERIES_ALREADY_EXISTS',
      },
    ]);
    if (txRes.ok) {
      this._sqliteRawSeriesBible.set(seriesRec.series_id, bibleJson);
    }
    return txRes;
  }

  _insertEpisodeToSqlite(ep) {
    if (!this.db || !ep) return { ok: true };
    const allowedStatuses = new Set(['DRAFT', 'IMPORTED_UNVERIFIED', 'LOCKED', 'RELEASED', 'SUPERSEDED']);
    const dbStatus = allowedStatuses.has(ep.status) ? ep.status : 'DRAFT';
    const manifestJson = JSON.stringify(ep);
    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok FROM episode_manifests WHERE episode_id = ?`,
        params: [ep.episode_id],
        fail_code: 'EPISODE_ALREADY_EXISTS',
        fail_message: `Episode ${ep.episode_id} already exists in SQLite`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        sql: `INSERT INTO episode_manifests
          (episode_id, manifest_revision, series_id, pinned_canon_revision, status, manifest_hash, manifest_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          ep.episode_id,
          ep.manifest_revision,
          ep.series_id,
          ep.canon_revision ?? ep.pinned_canon_revision ?? 1,
          dbStatus,
          ep.manifest_hash,
          manifestJson,
          ep.created_at,
          ep.updated_at,
        ],
        fail_code: 'EPISODE_ALREADY_EXISTS',
      },
    ]);
    if (txRes.ok) {
      this._sqliteRawEpisodeManifest.set(ep.episode_id, manifestJson);
    }
    return txRes;
  }

  /**
   * D10 (Immutable Episode Revision History + Atomic SQLite CAS):
   * Asserts MAX(manifest_revision) === expectedRevision & status !== 'RELEASED' inside BEGIN IMMEDIATE,
   * then INSERTS a brand new revision row (episode_id, next_revision, ...) so rev 1 history is preserved immutably!
   */
  _casUpdateEpisodeInSqlite(nextEp, expectedRevision) {
    if (!this.db || !nextEp) return { ok: true };
    const allowedStatuses = new Set(['DRAFT', 'IMPORTED_UNVERIFIED', 'LOCKED', 'RELEASED', 'SUPERSEDED']);
    const dbStatus = allowedStatuses.has(nextEp.status) ? nextEp.status : 'DRAFT';
    const manifestJson = JSON.stringify(nextEp);
    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE
            WHEN COUNT(*) = 1
              AND (SELECT MAX(manifest_revision) FROM episode_manifests WHERE episode_id = ?) = ?
              AND (SELECT status FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1) != 'RELEASED'
            THEN 1 ELSE 0
          END AS ok,
          (SELECT MAX(manifest_revision) FROM episode_manifests WHERE episode_id = ?) AS actual_revision,
          (SELECT status FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1) AS actual_status
          FROM episode_manifests
          WHERE episode_id = ? AND manifest_revision = ?`,
        params: [
          nextEp.episode_id,
          expectedRevision,
          nextEp.episode_id,
          nextEp.episode_id,
          nextEp.episode_id,
          nextEp.episode_id,
          expectedRevision,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Atomic CAS conflict on episode ${nextEp.episode_id} at expected revision ${expectedRevision}`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        sql: `INSERT INTO episode_manifests
          (episode_id, manifest_revision, series_id, pinned_canon_revision, status, manifest_hash, manifest_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          nextEp.episode_id,
          nextEp.manifest_revision,
          nextEp.series_id,
          nextEp.canon_revision ?? nextEp.pinned_canon_revision ?? 1,
          dbStatus,
          nextEp.manifest_hash,
          manifestJson,
          nextEp.created_at || nextEp.updated_at,
          nextEp.updated_at,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Concurrent modification on episode ${nextEp.episode_id}`,
      },
    ]);
    if (txRes.ok) {
      this._sqliteRawEpisodeManifest.set(nextEp.episode_id, manifestJson);
    }
    return txRes;
  }

  _casUpdateSeriesCanonInSqlite(nextSeries, expectedCanonRevision, expectedOptimisticRevision) {
    if (!this.db || !nextSeries) return { ok: true };
    const latest = nextSeries.canon_history[nextSeries.canon_history.length - 1];
    const bibleJson = JSON.stringify(this._buildSeriesBiblePayload(nextSeries));
    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE
            WHEN COUNT(*) = 1
              AND (SELECT MAX(canon_revision) FROM series_canon WHERE series_id = ?) = ?
              AND (SELECT MAX(optimistic_revision) FROM series_canon WHERE series_id = ?) = ?
            THEN 1 ELSE 0
          END AS ok,
          (SELECT MAX(optimistic_revision) FROM series_canon WHERE series_id = ?) AS actual_revision,
          (SELECT MAX(canon_revision) FROM series_canon WHERE series_id = ?) AS actual_canon_revision
          FROM series_canon
          WHERE series_id = ? AND canon_revision = ? AND optimistic_revision = ?`,
        params: [
          nextSeries.series_id,
          expectedCanonRevision,
          nextSeries.series_id,
          expectedOptimisticRevision,
          nextSeries.series_id,
          nextSeries.series_id,
          nextSeries.series_id,
          expectedCanonRevision,
          expectedOptimisticRevision,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Atomic CAS conflict on series ${nextSeries.series_id} at expected revision ${expectedOptimisticRevision}`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        sql: `INSERT INTO series_canon
          (series_id, canon_revision, optimistic_revision, bible_json, approved_state_json, status, approved_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          nextSeries.series_id,
          nextSeries.canon_revision,
          nextSeries.optimistic_revision,
          bibleJson,
          JSON.stringify(nextSeries.approved_state || {}),
          nextSeries.status || 'DRAFT',
          latest?.approved_by || null,
          latest?.created_at || nextSeries.created_at,
          nextSeries.updated_at,
        ],
        fail_code: 'REVISION_CONFLICT',
      },
    ]);
    if (txRes.ok) {
      this._sqliteRawSeriesBible.set(nextSeries.series_id, bibleJson);
    }
    return txRes;
  }

  _casPromoteSeriesInSqlite(nextSeries, expectedCanonRevision, expectedOptimisticRevision) {
    if (!this.db || !nextSeries) return { ok: true };
    const bibleJson = JSON.stringify(this._buildSeriesBiblePayload(nextSeries));
    const txRes = this.db.tx([
      {
        mode: 'assert_sql',
        sql: `SELECT CASE
            WHEN COUNT(*) = 1
              AND (SELECT MAX(optimistic_revision) FROM series_canon WHERE series_id = ?) = ?
            THEN 1 ELSE 0
          END AS ok,
          (SELECT MAX(optimistic_revision) FROM series_canon WHERE series_id = ?) AS actual_revision
          FROM series_canon
          WHERE series_id = ? AND canon_revision = ? AND optimistic_revision = ?`,
        params: [
          nextSeries.series_id,
          expectedOptimisticRevision,
          nextSeries.series_id,
          nextSeries.series_id,
          expectedCanonRevision,
          expectedOptimisticRevision,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Atomic CAS conflict on series ${nextSeries.series_id} at expected revision ${expectedOptimisticRevision}`,
      },
      {
        mode: 'run_assert_changes',
        expected_changes: 1,
        sql: `UPDATE series_canon
          SET optimistic_revision = ?, bible_json = ?, approved_state_json = ?, status = ?, updated_at = ?
          WHERE series_id = ? AND canon_revision = ? AND optimistic_revision = ?`,
        params: [
          nextSeries.optimistic_revision,
          bibleJson,
          JSON.stringify(nextSeries.approved_state || {}),
          nextSeries.status || 'DRAFT',
          nextSeries.updated_at,
          nextSeries.series_id,
          expectedCanonRevision,
          expectedOptimisticRevision,
        ],
        fail_code: 'REVISION_CONFLICT',
      },
    ]);
    if (txRes.ok) {
      this._sqliteRawSeriesBible.set(nextSeries.series_id, bibleJson);
    }
    return txRes;
  }

  /**
   * D10 (Atomic Observation CAS in ONE SINGLE BEGIN IMMEDIATE Transaction):
   * Atomically asserts BOTH series_canon (canon_revision, optimistic_revision, bible_json)
   * AND episode_manifests (MAX(manifest_revision), status != 'RELEASED', manifest_json)
   * and updates BOTH tables in the same SQLite transaction with run_assert_changes!
   * Prevents lost updates AND prevents episode/series state divergence under 2-process concurrency!
   */
  _casRecordObservationInSqlite({
    nextSeries,
    expectedCanonRevision,
    expectedSeriesOptimisticRevision,
    expectedSeriesBibleJson,
    nextEp = null,
    expectedEpisodeRevision = null,
    expectedEpisodeManifestJson = null,
  }) {
    if (!this.db || !nextSeries) return { ok: true };
    const nextBibleJson = JSON.stringify(this._buildSeriesBiblePayload(nextSeries));
    const nextManifestJson = nextEp ? JSON.stringify(nextEp) : null;

    const ops = [
      {
        mode: 'assert_sql',
        sql: `SELECT CASE
            WHEN COUNT(*) = 1
              AND (SELECT MAX(canon_revision) FROM series_canon WHERE series_id = ?) = ?
              AND (SELECT MAX(optimistic_revision) FROM series_canon WHERE series_id = ?) = ?
            THEN 1 ELSE 0
          END AS ok,
          (SELECT MAX(canon_revision) FROM series_canon WHERE series_id = ?) AS actual_canon_revision,
          (SELECT MAX(optimistic_revision) FROM series_canon WHERE series_id = ?) AS actual_series_revision
          FROM series_canon
          WHERE series_id = ? AND canon_revision = ? AND optimistic_revision = ? AND bible_json = ?`,
        params: [
          nextSeries.series_id,
          expectedCanonRevision,
          nextSeries.series_id,
          expectedSeriesOptimisticRevision,
          nextSeries.series_id,
          nextSeries.series_id,
          nextSeries.series_id,
          expectedCanonRevision,
          expectedSeriesOptimisticRevision,
          expectedSeriesBibleJson,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Atomic observation CAS conflict on series ${nextSeries.series_id} at canon_revision ${expectedCanonRevision}`,
      },
    ];

    if (nextEp) {
      ops.push({
        mode: 'assert_sql',
        sql: `SELECT CASE
            WHEN COUNT(*) = 1
              AND (SELECT MAX(manifest_revision) FROM episode_manifests WHERE episode_id = ?) = ?
              AND (SELECT status FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1) != 'RELEASED'
            THEN 1 ELSE 0
          END AS ok,
          (SELECT MAX(manifest_revision) FROM episode_manifests WHERE episode_id = ?) AS actual_episode_revision,
          (SELECT status FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1) AS actual_episode_status
          FROM episode_manifests
          WHERE episode_id = ? AND manifest_revision = ? AND manifest_json = ?`,
        params: [
          nextEp.episode_id,
          expectedEpisodeRevision,
          nextEp.episode_id,
          nextEp.episode_id,
          nextEp.episode_id,
          nextEp.episode_id,
          expectedEpisodeRevision,
          expectedEpisodeManifestJson,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Atomic observation CAS conflict on episode ${nextEp.episode_id} at manifest_revision ${expectedEpisodeRevision}`,
      });
      ops.push({
        mode: 'run_assert_changes',
        expected_changes: 1,
        sql: `UPDATE episode_manifests
          SET manifest_json = ?, updated_at = ?
          WHERE episode_id = ? AND manifest_revision = ? AND manifest_json = ?`,
        params: [
          nextManifestJson,
          nextEp.updated_at,
          nextEp.episode_id,
          expectedEpisodeRevision,
          expectedEpisodeManifestJson,
        ],
        fail_code: 'REVISION_CONFLICT',
        fail_message: `Concurrent observation modification on episode ${nextEp.episode_id}`,
      });
    }

    ops.push({
      mode: 'run_assert_changes',
      expected_changes: 1,
      sql: `UPDATE series_canon
        SET bible_json = ?, updated_at = ?
        WHERE series_id = ? AND canon_revision = ? AND optimistic_revision = ? AND bible_json = ?`,
      params: [
        nextBibleJson,
        nextSeries.updated_at,
        nextSeries.series_id,
        expectedCanonRevision,
        expectedSeriesOptimisticRevision,
        expectedSeriesBibleJson,
      ],
      fail_code: 'REVISION_CONFLICT',
      fail_message: `Concurrent observation modification on series ${nextSeries.series_id}`,
    });

    const txRes = this.db.tx(ops);
    if (txRes.ok) {
      this._sqliteRawSeriesBible.set(nextSeries.series_id, nextBibleJson);
      if (nextEp) {
        this._sqliteRawEpisodeManifest.set(nextEp.episode_id, nextManifestJson);
      }
    }
    return txRes;
  }

  _updateSeriesMetadataInSqlite(seriesRec) {
    if (!this.db || !seriesRec) return { ok: true };
    const bibleJson = JSON.stringify(this._buildSeriesBiblePayload(seriesRec));
    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `UPDATE series_canon
          SET bible_json = ?, updated_at = ?
          WHERE series_id = ? AND canon_revision = ?`,
        params: [
          bibleJson,
          seriesRec.updated_at,
          seriesRec.series_id,
          seriesRec.canon_revision,
        ],
      },
    ]);
    if (txRes.ok) {
      this._sqliteRawSeriesBible.set(seriesRec.series_id, bibleJson);
    }
    return txRes;
  }

  _persist() {
    if (!this.storePath) return;
    fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
    const tmp = `${this.storePath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.storePath);
  }

  snapshot() {
    return structuredClone(this.state);
  }

  restoreSnapshot(snap) {
    this.state = structuredClone(snap);
    this._persist();
  }

  createSeries({
    series_id,
    title = null,
    owner = null,
    status = 'DRAFT',
    initial_canon = {},
    declared_state = {},
    approved_state = {},
  }) {
    if (!series_id) throw new Error('series_id is required');
    if (this.state.series[series_id]) {
      return { ok: false, code: 'SERIES_ALREADY_EXISTS', series_id };
    }
    const nowIso = new Date().toISOString();
    const canonCopy = structuredClone(initial_canon);
    const rec = {
      series_id,
      title: title || series_id,
      owner,
      status: ['DRAFT', 'LOCKED', 'RELEASED', 'SUPERSEDED'].includes(status) ? status : 'DRAFT',
      canon_revision: 1,
      optimistic_revision: 1,
      observation_revision: 0,
      canon_history: [
        {
          canon_revision: 1,
          canon: canonCopy,
          canon_hash: computeCanonicalSha256(canonCopy),
          status: ['DRAFT', 'LOCKED', 'RELEASED', 'SUPERSEDED'].includes(status) ? status : 'DRAFT',
          approved_by: null,
          created_at: nowIso,
        },
      ],
      declared_state: structuredClone(declared_state),
      observed_candidates: [],
      approved_state: structuredClone(approved_state),
      transitions: [],
      episode_ids: [],
      created_at: nowIso,
      updated_at: nowIso,
    };
    if (this.db) {
      const ins = this._insertSeriesToSqlite(rec);
      if (!ins.ok) {
        this._hydrateFromSqlite();
        return { ok: false, code: ins.code || 'SERIES_ALREADY_EXISTS', series_id };
      }
    }
    this.state.series[series_id] = rec;
    this._persist();
    return { ok: true, series: structuredClone(rec) };
  }

  getSeries(series_id) {
    const s = this.state.series[series_id];
    return s ? structuredClone(s) : null;
  }

  /**
   * Create an episode conforming 100% to episode-v1.schema.json (SERIES-01, CRIT-02),
   * pinning canon_revision so later canon updates do NOT silently mutate this episode (SERIES-03).
   */
  createEpisode({
    series_id,
    episode_id,
    title = null,
    acts = [],
    shots = [],
    fps_num = 24,
    fps_den = 1,
    resolution = '1920x1080',
    audio_sample_rate = 48000,
    target_duration_sec = null,
    tolerance_pct = 0.03,
    runtime_min_frames = null,
    runtime_max_frames = null,
    delivery_profile = 'pilot-1080p-v1',
    budget_policy_id = 'default_pilot_budget_v1',
    pin_canon_revision = null,
    status = 'DRAFT',
    legacy_id = null,
    declared_state = {},
  }) {
    const series = this.state.series[series_id];
    if (!series) {
      return { ok: false, code: 'SERIES_NOT_FOUND', series_id };
    }
    if (this.state.episodes[episode_id]) {
      return { ok: false, code: 'EPISODE_ALREADY_EXISTS', episode_id };
    }

    const targetRev = pin_canon_revision ?? series.canon_revision;
    const canonEntry = series.canon_history.find((h) => h.canon_revision === targetRev);
    if (!canonEntry) {
      return { ok: false, code: 'CANON_REVISION_NOT_FOUND', series_id, canon_revision: targetRev };
    }

    const normalizedShots = normalizeEpisodeShots(shots);
    if (normalizedShots.length === 0) {
      return { ok: false, code: 'EMPTY_SHOT_LIST', episode_id };
    }
    const orderedShotIds = normalizedShots.map((s) => s.shot_id);
    const normalizedActs = normalizeEpisodeActs(acts, normalizedShots);
    const resolutionStr = normalizeResolutionString(resolution);

    const plannedFrames = normalizedShots.reduce(
      (acc, s) => acc + Math.max(1, s.source_out_frames - s.source_in_frames),
      0
    );
    const computedTargetSec =
      typeof target_duration_sec === 'number' && target_duration_sec > 0
        ? target_duration_sec
        : Math.max(0.1, Number(((plannedFrames * fps_den) / fps_num).toFixed(3)));
    const safeTol = typeof tolerance_pct === 'number' && tolerance_pct >= 0 && tolerance_pct <= 0.5 ? tolerance_pct : 0.03;
    const expectedFrames = Math.max(1, Math.round((computedTargetSec * fps_num) / fps_den));
    const minFrames =
      Number.isInteger(runtime_min_frames) && runtime_min_frames >= 1
        ? runtime_min_frames
        : Math.max(1, Math.floor(expectedFrames * (1 - safeTol)));
    const maxFrames =
      Number.isInteger(runtime_max_frames) && runtime_max_frames >= minFrames
        ? runtime_max_frames
        : Math.max(minFrames, Math.ceil(expectedFrames * (1 + safeTol)));

    const nowIso = new Date().toISOString();
    const safeStatus = ['DRAFT', 'IMPORTED_UNVERIFIED', 'LOCKED', 'RELEASED', 'SUPERSEDED'].includes(status)
      ? status
      : 'DRAFT';

    const epCore = {
      schema_version: '1.0.0',
      series_id,
      episode_id,
      legacy_id,
      title: title || episode_id,
      status: safeStatus,
      optimistic_revision: 1,
      manifest_revision: 1,
      observation_revision: 0,
      canon_revision: canonEntry.canon_revision,
      pinned_canon_revision: canonEntry.canon_revision,
      pinned_canon_hash: canonEntry.canon_hash,
      pinned_canon_snapshot: structuredClone(canonEntry.canon),
      fps_num,
      fps_den,
      resolution: resolutionStr,
      audio_sample_rate: [44100, 48000, 96000].includes(audio_sample_rate) ? audio_sample_rate : 48000,
      target_duration_sec: computedTargetSec,
      tolerance_pct: safeTol,
      runtime_min_frames: minFrames,
      runtime_max_frames: maxFrames,
      delivery_profile,
      budget_policy_id: budget_policy_id || 'default_pilot_budget_v1',
      acts: normalizedActs,
      ordered_shot_ids: orderedShotIds,
      shots: normalizedShots,
      declared_state: structuredClone(declared_state),
      observed_candidates: [],
      approved_state: structuredClone(series.approved_state),
      transitions: [],
      created_at: nowIso,
      updated_at: nowIso,
    };

    const manifestHash = computeCanonicalSha256({
      episode_id: epCore.episode_id,
      canon_revision: epCore.canon_revision,
      fps_num: epCore.fps_num,
      fps_den: epCore.fps_den,
      resolution: epCore.resolution,
      acts: epCore.acts,
      ordered_shot_ids: epCore.ordered_shot_ids,
      shots: epCore.shots,
    });
    const ep = { ...epCore, manifest_hash: manifestHash };

    const contractRes = validateV31Contract('episode', ep);
    if (!contractRes.ok) {
      return { ok: false, code: 'EPISODE_CONTRACT_INVALID', errors: contractRes.errors };
    }

    if (this.db) {
      const ins = this._insertEpisodeToSqlite(ep);
      if (!ins.ok) {
        this._hydrateFromSqlite();
        return { ok: false, code: ins.code || 'EPISODE_ALREADY_EXISTS', episode_id };
      }
    }
    this.state.episodes[episode_id] = ep;
    if (!this.state.episode_history) this.state.episode_history = {};
    this.state.episode_history[episode_id] = [structuredClone(ep)];
    series.episode_ids.push(episode_id);
    series.updated_at = nowIso;
    this._updateSeriesMetadataInSqlite(series);
    this._persist();
    return { ok: true, episode: structuredClone(ep) };
  }

  getEpisode(episode_id) {
    if (this.db) {
      const latestRow = this.db.queryOne(
        'SELECT * FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision DESC LIMIT 1',
        [episode_id]
      );
      if (latestRow) {
        const ep = JSON.parse(latestRow.manifest_json || '{}');
        ep.manifest_revision = Number(latestRow.manifest_revision);
        ep.optimistic_revision = Number(ep.optimistic_revision ?? latestRow.manifest_revision);
        ep.observation_revision = Number(ep.observation_revision ?? 0);
        ep.status = latestRow.status || ep.status;
        return ep;
      }
      return null;
    }
    const ep = this.state.episodes[episode_id];
    return ep ? structuredClone(ep) : null;
  }

  /**
   * Return full immutable revision history for an episode (D10), ordered by manifest_revision ASC.
   */
  getEpisodeHistory(episode_id) {
    if (this.db) {
      const rows = this.db.queryAll(
        'SELECT * FROM episode_manifests WHERE episode_id = ? ORDER BY manifest_revision ASC',
        [episode_id]
      );
      return rows.map((er) => {
        const ep = JSON.parse(er.manifest_json || '{}');
        ep.manifest_revision = Number(er.manifest_revision);
        ep.optimistic_revision = Number(ep.optimistic_revision ?? er.manifest_revision);
        ep.status = er.status || ep.status;
        return ep;
      });
    }
    const hist = this.state.episode_history?.[episode_id];
    if (Array.isArray(hist)) return structuredClone(hist);
    const ep = this.state.episodes[episode_id];
    return ep ? [structuredClone(ep)] : [];
  }

  /**
   * Return canonical world-state-v1 document passing validateV31Contract('world-state', ...) with 0 errors!
   */
  getWorldState(episode_id) {
    const ep = this.state.episodes[episode_id];
    if (!ep) return null;
    const series = this.state.series[ep.series_id];
    const nowIso = ep.updated_at || new Date().toISOString();
    const declaredState = { ...(series?.declared_state || {}), ...(ep.declared_state || {}) };
    const approvedState = { ...(series?.approved_state || {}), ...(ep.approved_state || {}) };
    const observedCandidates = (ep.observed_candidates || []).map((c) => ({
      candidate_id: c.candidate_id,
      shot_id: c.shot_id || ep.ordered_shot_ids[0] || 'SHOT_001',
      take_id: c.take_id || 'unassigned_take',
      observed_changes: c.observed_changes || { [c.fact_key || 'observation']: c.observed_value },
      evidence_ref: c.evidence_ref || 'evidence://unattached',
      status: ['PENDING_REVIEW', 'PROMOTED_TO_APPROVED', 'REJECTED_DRIFT'].includes(c.status)
        ? c.status
        : 'PENDING_REVIEW',
      observed_at: c.observed_at || c.recorded_at || nowIso,
    }));
    const facts = buildWorldFacts({
      declared_state: declaredState,
      approved_state: approvedState,
      validFrom: `${ep.episode_id}:${ep.ordered_shot_ids[0] || 'SHOT_001'}`,
    });
    const transitions = Array.isArray(ep.transitions) ? structuredClone(ep.transitions) : [];

    const wsBody = {
      schema_version: '1.0.0',
      series_id: ep.series_id,
      episode_id: ep.episode_id,
      canon_revision: ep.canon_revision ?? ep.pinned_canon_revision ?? 1,
      optimistic_revision: ep.optimistic_revision ?? 1,
      declared_state: declaredState,
      observed_candidates: observedCandidates,
      approved_state: approvedState,
      facts,
      transitions,
      updated_at: nowIso,
    };
    return {
      ...wsBody,
      state_hash: computeCanonicalSha256(wsBody),
    };
  }

  /**
   * Returns the pinned canon snapshot for an episode (SERIES-03: never silently drifts to latest canon!).
   */
  getEpisodeEffectiveCanon(episode_id) {
    const ep = this.state.episodes[episode_id];
    if (!ep) return null;
    return {
      episode_id: ep.episode_id,
      canon_revision: ep.canon_revision ?? ep.pinned_canon_revision,
      pinned_canon_revision: ep.pinned_canon_revision,
      pinned_canon_hash: ep.pinned_canon_hash,
      canon: structuredClone(ep.pinned_canon_snapshot),
    };
  }

  /**
   * Record an observed candidate from QC (e.g. costume color drift).
   * STRICT RULE (SERIES-02, D10):
   * - NEVER auto-mutates approved_state or canon!
   * - Executes episode + series updates inside ONE SINGLE ATOMIC SQLite BEGIN IMMEDIATE CAS transaction!
   * - Updates in-memory state ONLY AFTER SQLite commit succeeds; on CAS failure, re-hydrates from SQLite
   *   and returns { ok: false, code: 'REVISION_CONFLICT', ... } (zero lost updates, zero episode/series split!).
   */
  recordObservedCandidate({
    series_id,
    episode_id = null,
    shot_id = null,
    take_id = null,
    fact_key,
    observed_value,
    evidence_ref = null,
    detector_id = 'unknown_detector',
    confidence = null,
    expected_series_revision = null,
    expected_episode_revision = null,
    expected_observation_revision = null,
  }) {
    if (this.db && (!this.state.series[series_id] || (episode_id && !this.state.episodes[episode_id]))) {
      this._hydrateFromSqlite();
    }
    const series = this.state.series[series_id];
    if (!series) return { ok: false, code: 'SERIES_NOT_FOUND', series_id };

    const ep = episode_id ? this.state.episodes[episode_id] : null;
    if (episode_id && !ep) {
      return { ok: false, code: 'EPISODE_NOT_FOUND', episode_id };
    }
    if (ep && ep.status === 'RELEASED') {
      return {
        ok: false,
        code: 'RELEASED_EPISODE_IMMUTABLE',
        episode_id,
        status: 'RELEASED',
        message: `Episode ${episode_id} is RELEASED and immutable`,
      };
    }

    if (
      expected_series_revision !== null &&
      expected_series_revision !== undefined &&
      expected_series_revision !== series.optimistic_revision
    ) {
      return {
        ok: false,
        code: 'REVISION_CONFLICT',
        series_id,
        episode_id,
        expected_series_revision,
        actual_series_revision: series.optimistic_revision,
        message: `Series optimistic revision conflict on ${series_id}: expected ${expected_series_revision}, actual ${series.optimistic_revision}`,
      };
    }
    if (
      ep &&
      expected_episode_revision !== null &&
      expected_episode_revision !== undefined &&
      expected_episode_revision !== ep.manifest_revision
    ) {
      return {
        ok: false,
        code: 'REVISION_CONFLICT',
        series_id,
        episode_id,
        expected_episode_revision,
        actual_episode_revision: ep.manifest_revision,
        message: `Episode revision conflict on ${episode_id}: expected ${expected_episode_revision}, actual ${ep.manifest_revision}`,
      };
    }
    if (
      expected_observation_revision !== null &&
      expected_observation_revision !== undefined &&
      expected_observation_revision !== Number(series.observation_revision || 0)
    ) {
      return {
        ok: false,
        code: 'REVISION_CONFLICT',
        series_id,
        episode_id,
        expected_observation_revision,
        actual_observation_revision: Number(series.observation_revision || 0),
        message: `Observation revision conflict on ${series_id}: expected ${expected_observation_revision}, actual ${Number(series.observation_revision || 0)}`,
      };
    }

    const nowIso = new Date().toISOString();
    const candidate = {
      candidate_id: `obs_${crypto.randomUUID().slice(0, 12)}`,
      series_id,
      episode_id,
      shot_id: shot_id || 'SHOT_001',
      take_id: take_id || 'unassigned_take',
      fact_key,
      observed_value: structuredClone(observed_value),
      observed_changes: { [fact_key || 'observation']: structuredClone(observed_value) },
      evidence_ref: evidence_ref || 'evidence://qc_observation',
      detector_id,
      confidence,
      status: 'PENDING_REVIEW',
      auto_promoted: false,
      observed_at: nowIso,
      recorded_at: nowIso,
    };

    const nextSeries = structuredClone(series);
    nextSeries.observed_candidates.push(candidate);
    nextSeries.observation_revision = Number(nextSeries.observation_revision || 0) + 1;
    nextSeries.updated_at = nowIso;

    let nextEp = null;
    if (ep) {
      nextEp = structuredClone(ep);
      nextEp.observed_candidates.push(structuredClone(candidate));
      nextEp.observation_revision = Number(nextEp.observation_revision || 0) + 1;
      nextEp.updated_at = nowIso;
    }

    if (this.db) {
      const expectedSeriesBibleJson =
        this._sqliteRawSeriesBible.get(series_id) ??
        JSON.stringify(this._buildSeriesBiblePayload(series));
      const expectedEpisodeManifestJson = nextEp
        ? (this._sqliteRawEpisodeManifest.get(episode_id) ?? JSON.stringify(ep))
        : null;

      const casRes = this._casRecordObservationInSqlite({
        nextSeries,
        expectedCanonRevision: series.canon_revision,
        expectedSeriesOptimisticRevision: series.optimistic_revision,
        expectedSeriesBibleJson,
        nextEp,
        expectedEpisodeRevision: ep ? ep.manifest_revision : null,
        expectedEpisodeManifestJson,
      });
      if (!casRes.ok) {
        this._hydrateFromSqlite();
        const reloadedEp = episode_id ? this.state.episodes[episode_id] : null;
        const reloadedSeries = this.state.series[series_id] || null;
        if (
          casRes.details?.actual_episode_status === 'RELEASED' ||
          reloadedEp?.status === 'RELEASED'
        ) {
          return {
            ok: false,
            code: 'RELEASED_EPISODE_IMMUTABLE',
            series_id,
            episode_id,
            status: 'RELEASED',
            message: `Episode ${episode_id} is RELEASED and immutable`,
          };
        }
        return {
          ok: false,
          code: 'REVISION_CONFLICT',
          series_id,
          episode_id,
          expected_canon_revision: series.canon_revision,
          actual_canon_revision: Number(casRes.details?.actual_canon_revision ?? reloadedSeries?.canon_revision),
          expected_series_revision: series.optimistic_revision,
          actual_series_revision: Number(casRes.details?.actual_series_revision ?? reloadedSeries?.optimistic_revision),
          expected_episode_revision: ep ? ep.manifest_revision : null,
          actual_episode_revision: ep ? Number(casRes.details?.actual_episode_revision ?? reloadedEp?.manifest_revision) : null,
          expected_observation_revision: Number(series.observation_revision || 0),
          actual_observation_revision: Number(reloadedSeries?.observation_revision || 0),
          message: `Atomic SQLite CAS conflict recording observation on series ${series_id}${episode_id ? ` / episode ${episode_id}` : ''}`,
        };
      }
    }

    // Update in-memory state ONLY AFTER SQLite commit succeeds!
    this.state.series[series_id] = nextSeries;
    if (nextEp) {
      this.state.episodes[episode_id] = nextEp;
      if (Array.isArray(this.state.episode_history?.[episode_id]) && this.state.episode_history[episode_id].length > 0) {
        this.state.episode_history[episode_id][this.state.episode_history[episode_id].length - 1] = structuredClone(nextEp);
      }
    }
    this._persist();
    return {
      ok: true,
      candidate: structuredClone(candidate),
      approved_state_mutated: false,
      observation_revision: nextSeries.observation_revision,
      series_canon_revision: nextSeries.canon_revision,
      episode_manifest_revision: nextEp ? nextEp.manifest_revision : null,
    };
  }

  /**
   * Promote an observed candidate into approved_state ONLY with valid approval & optimistic revision check (SERIES-02, SERIES-05).
   */
  promoteCandidateToApproved({
    series_id,
    candidate_id,
    expected_revision,
    approval,
    trustedAuthContext = null,
    verifiedSessionIds = null,
  }) {
    const series = this.state.series[series_id];
    if (!series) return { ok: false, code: 'SERIES_NOT_FOUND', series_id };

    if (expected_revision !== series.optimistic_revision) {
      return {
        ok: false,
        code: 'REVISION_CONFLICT',
        expected_revision,
        actual_revision: series.optimistic_revision,
        message: `Optimistic lock conflict on series ${series_id}: expected rev ${expected_revision}, actual ${series.optimistic_revision}`,
      };
    }

    const cand = series.observed_candidates.find((c) => c.candidate_id === candidate_id);
    if (!cand) return { ok: false, code: 'CANDIDATE_NOT_FOUND', candidate_id };

    const aprCheck = validateApprovalRecord(approval, { trustedAuthContext, verifiedSessionIds });
    if (!aprCheck.valid) {
      return {
        ok: false,
        code: aprCheck.code,
        forged: aprCheck.forged,
        reason: aprCheck.reason,
        audit_event: aprCheck.audit_event || null,
      };
    }

    const nowIso = new Date().toISOString();
    const expectedCanonRev = series.canon_revision;
    const nextSeries = structuredClone(series);
    const nextCand = nextSeries.observed_candidates.find((c) => c.candidate_id === candidate_id);
    nextSeries.approved_state[cand.fact_key] = {
      value: structuredClone(cand.observed_value),
      authority: aprCheck.actor_type,
      approved_by: aprCheck.actor_id,
      approval_id: aprCheck.approval_id,
      evidence_ref: cand.evidence_ref,
      valid_from: nowIso,
    };
    if (nextCand) nextCand.status = 'PROMOTED_TO_APPROVED';
    nextSeries.optimistic_revision += 1;
    nextSeries.updated_at = nowIso;

    if (this.db) {
      const casRes = this._casPromoteSeriesInSqlite(nextSeries, expectedCanonRev, expected_revision);
      if (!casRes.ok) {
        this._hydrateFromSqlite();
        const actualRev = Number(
          casRes.details?.actual_revision ?? this.state.series[series_id]?.optimistic_revision
        );
        return {
          ok: false,
          code: 'REVISION_CONFLICT',
          series_id,
          expected_revision,
          actual_revision: actualRev,
          message: `Atomic SQLite CAS conflict on series ${series_id}: expected rev ${expected_revision}, actual ${actualRev}`,
        };
      }
    }

    this.state.series[series_id] = nextSeries;
    this._persist();
    return {
      ok: true,
      optimistic_revision: nextSeries.optimistic_revision,
      approved_state: structuredClone(nextSeries.approved_state),
    };
  }

  /**
   * Lock a series canon revision with mandatory verified approval (MAJ-02 #7).
   */
  lockSeriesCanon({
    series_id,
    expected_revision,
    approval,
    trustedAuthContext = null,
    verifiedSessionIds = null,
  }) {
    return this.updateSeriesCanon({
      series_id,
      patch: {},
      expected_revision,
      approval,
      target_status: 'LOCKED',
      require_approval: true,
      trustedAuthContext,
      verifiedSessionIds,
    });
  }

  /**
   * Update series canon with optimistic locking (SERIES-03, SERIES-05, MAJ-02 #7).
   * - Requires verified approval whenever series is LOCKED/RELEASED, target_status is LOCKED/RELEASED,
   *   require_approval is true, or an approval object is supplied!
   * - On an unapproved DRAFT series without approval, only creates a DRAFT unapproved revision
   *   (canon_approved: false, approved_state untouched, pinned episodes untouched).
   */
  updateSeriesCanon({
    series_id,
    patch,
    expected_revision,
    approval = null,
    target_status = null,
    require_approval = false,
    trustedAuthContext = null,
    verifiedSessionIds = null,
    actor = 'agent',
  }) {
    const series = this.state.series[series_id];
    if (!series) return { ok: false, code: 'SERIES_NOT_FOUND', series_id };

    if (expected_revision !== series.optimistic_revision) {
      return {
        ok: false,
        code: 'REVISION_CONFLICT',
        expected_revision,
        actual_revision: series.optimistic_revision,
        message: `Optimistic lock conflict on series ${series_id}: expected rev ${expected_revision}, actual ${series.optimistic_revision}`,
      };
    }

    const mustHaveApproval =
      Boolean(require_approval) ||
      series.status === 'LOCKED' ||
      series.status === 'RELEASED' ||
      target_status === 'LOCKED' ||
      target_status === 'RELEASED';

    let verifiedApproval = null;
    if (approval || mustHaveApproval) {
      const aprCheck = validateApprovalRecord(approval, { trustedAuthContext, verifiedSessionIds });
      if (!aprCheck.valid) {
        return {
          ok: false,
          code: aprCheck.forged ? aprCheck.code : 'CANON_APPROVAL_REQUIRED',
          forged: Boolean(aprCheck.forged),
          reason: aprCheck.reason,
          audit_event: aprCheck.audit_event || null,
        };
      }
      verifiedApproval = aprCheck;
    }

    const nowIso = new Date().toISOString();
    const expectedCanonRev = series.canon_revision;
    const nextSeries = structuredClone(series);
    const latest = nextSeries.canon_history[nextSeries.canon_history.length - 1];
    const nextCanon = { ...structuredClone(latest.canon), ...structuredClone(patch || {}) };
    const nextCanonRev = nextSeries.canon_revision + 1;
    const nextStatus = verifiedApproval
      ? target_status || (nextSeries.status === 'DRAFT' ? 'LOCKED' : nextSeries.status)
      : 'DRAFT';

    nextSeries.canon_revision = nextCanonRev;
    nextSeries.optimistic_revision += 1;
    nextSeries.status = nextStatus;
    nextSeries.canon_history.push({
      canon_revision: nextCanonRev,
      canon: nextCanon,
      canon_hash: computeCanonicalSha256(nextCanon),
      status: nextStatus,
      approved_by: verifiedApproval ? verifiedApproval.actor_id : null,
      approval_id: verifiedApproval ? verifiedApproval.approval_id : null,
      actor,
      created_at: nowIso,
    });
    nextSeries.updated_at = nowIso;

    if (this.db) {
      const casRes = this._casUpdateSeriesCanonInSqlite(nextSeries, expectedCanonRev, expected_revision);
      if (!casRes.ok) {
        this._hydrateFromSqlite();
        const actualRev = Number(
          casRes.details?.actual_revision ?? this.state.series[series_id]?.optimistic_revision
        );
        return {
          ok: false,
          code: 'REVISION_CONFLICT',
          series_id,
          expected_revision,
          actual_revision: actualRev,
          message: `Atomic SQLite CAS conflict on series ${series_id}: expected rev ${expected_revision}, actual ${actualRev}`,
        };
      }
    }

    this.state.series[series_id] = nextSeries;
    this._persist();

    return {
      ok: true,
      series_id,
      status: nextStatus,
      canon_approved: Boolean(verifiedApproval),
      canon_revision: nextCanonRev,
      optimistic_revision: nextSeries.optimistic_revision,
      pinned_episodes_mutated: 0,
    };
  }

  /**
   * Update episode fields with strict optimistic concurrency locking & RELEASED immutability (SERIES-05, MAJ-02 #7).
   * - Forbids mutating any episode whose status is already 'RELEASED' (RELEASED_EPISODE_IMMUTABLE).
   * - Forbids promoting status to 'RELEASED' without verified approval (RELEASE_APPROVAL_REQUIRED / FORGED_HUMAN_APPROVAL).
   */
  updateEpisode({
    episode_id,
    patch,
    expected_revision,
    approval = null,
    trustedAuthContext = null,
    verifiedSessionIds = null,
    actor = 'agent',
  }) {
    const ep = this.state.episodes[episode_id];
    if (!ep) return { ok: false, code: 'EPISODE_NOT_FOUND', episode_id };

    // MAJ-02 #7: Released episodes are strictly immutable! Create a new revision/episode instead.
    if (ep.status === 'RELEASED') {
      return {
        ok: false,
        code: 'RELEASED_EPISODE_IMMUTABLE',
        episode_id,
        status: 'RELEASED',
        message: `Episode ${episode_id} is RELEASED and immutable; create a new revision instead`,
      };
    }

    if (expected_revision !== ep.optimistic_revision) {
      return {
        ok: false,
        code: 'REVISION_CONFLICT',
        episode_id,
        expected_revision,
        actual_revision: ep.optimistic_revision,
        message: `Optimistic lock conflict on episode ${episode_id}: expected rev ${expected_revision}, actual ${ep.optimistic_revision}`,
      };
    }

    // MAJ-02 #7: Promoting an episode to RELEASED or LOCKED requires verified approval!
    const targetStatus = patch && Object.prototype.hasOwnProperty.call(patch, 'status')
      ? String(patch.status || '').toUpperCase()
      : null;
    if (targetStatus === 'RELEASED' || targetStatus === 'LOCKED') {
      const aprCheck = validateApprovalRecord(approval, { trustedAuthContext, verifiedSessionIds });
      if (!aprCheck.valid) {
        return {
          ok: false,
          code: aprCheck.forged ? aprCheck.code : 'RELEASE_APPROVAL_REQUIRED',
          forged: Boolean(aprCheck.forged),
          episode_id,
          target_status: targetStatus,
          reason: aprCheck.reason,
          audit_event: aprCheck.audit_event || null,
        };
      }
    }

    const nextEp = structuredClone(ep);
    const allowedFields = [
      'title',
      'acts',
      'shots',
      'ordered_shot_ids',
      'declared_state',
      'delivery_profile',
      'budget_policy_id',
      'status',
    ];
    for (const k of allowedFields) {
      if (patch && Object.prototype.hasOwnProperty.call(patch, k)) {
        if (k === 'shots') {
          nextEp.shots = normalizeEpisodeShots(patch.shots);
          nextEp.ordered_shot_ids = nextEp.shots.map((s) => s.shot_id);
        } else if (k === 'acts') {
          nextEp.acts = normalizeEpisodeActs(patch.acts, nextEp.shots);
        } else {
          nextEp[k] = structuredClone(patch[k]);
        }
      }
    }

    const nowIso = new Date().toISOString();
    nextEp.optimistic_revision += 1;
    nextEp.manifest_revision += 1;
    nextEp.updated_at = nowIso;
    nextEp.manifest_hash = computeCanonicalSha256({
      episode_id: nextEp.episode_id,
      canon_revision: nextEp.canon_revision,
      fps_num: nextEp.fps_num,
      fps_den: nextEp.fps_den,
      resolution: nextEp.resolution,
      acts: nextEp.acts,
      ordered_shot_ids: nextEp.ordered_shot_ids,
      shots: nextEp.shots,
    });

    // F13: Atomic SQLite BEGIN IMMEDIATE Compare-And-Swap (ZERO blind INSERT OR REPLACE!)
    if (this.db) {
      const casRes = this._casUpdateEpisodeInSqlite(nextEp, expected_revision);
      if (!casRes.ok) {
        this._hydrateFromSqlite();
        const actualRev = Number(
          casRes.details?.actual_revision ?? this.state.episodes[episode_id]?.optimistic_revision
        );
        const actualStatus = casRes.details?.actual_status || this.state.episodes[episode_id]?.status;
        if (actualStatus === 'RELEASED' && actualRev === expected_revision) {
          return {
            ok: false,
            code: 'RELEASED_EPISODE_IMMUTABLE',
            episode_id,
            status: 'RELEASED',
            message: `Episode ${episode_id} is RELEASED and immutable; create a new revision instead`,
          };
        }
        return {
          ok: false,
          code: 'REVISION_CONFLICT',
          episode_id,
          expected_revision,
          actual_revision: actualRev,
          message: `Atomic SQLite CAS conflict on episode ${episode_id}: expected rev ${expected_revision}, actual ${actualRev}`,
        };
      }
    }

    this.state.episodes[episode_id] = nextEp;
    if (!this.state.episode_history) this.state.episode_history = {};
    if (!Array.isArray(this.state.episode_history[episode_id])) {
      this.state.episode_history[episode_id] = [structuredClone(ep)];
    }
    this.state.episode_history[episode_id].push(structuredClone(nextEp));
    this.state.audit_log.push({
      event: 'EPISODE_UPDATED',
      episode_id,
      actor,
      optimistic_revision: nextEp.optimistic_revision,
      timestamp: nowIso,
    });
    this._persist();

    return {
      ok: true,
      episode_id,
      optimistic_revision: nextEp.optimistic_revision,
      manifest_revision: nextEp.manifest_revision,
      episode: structuredClone(nextEp),
    };
  }

  computeRetakeStateDiff(shotId, oldEndState, newEndState, dependencyGraph) {
    return computeRetakeStateDiff(shotId, oldEndState, newEndState, dependencyGraph);
  }

  importLegacyEp01(opts = {}) {
    return importLegacyEp01({ ...opts, manager: this });
  }
}

/**
 * Import Legacy EP01 project artifacts as IMPORTED_UNVERIFIED (SERIES-06, OPS-01).
 */
export function importLegacyEp01({
  projectDir,
  seriesId = 'BRUNO_AND_THE_PIPS',
  episodeId = 'BRUNO_EP01',
  policyPath = DEFAULT_POLICY_PATH,
  dryRun = false,
  manager = null,
  injectMidTransactionError = false,
} = {}) {
  const absProjectDir = path.resolve(String(projectDir));
  if (!fs.existsSync(absProjectDir)) {
    return {
      schema_version: '1.0.0',
      command_type: 'import-ep01',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'PROJECT_DIR_NOT_FOUND',
      project_dir: absProjectDir,
      dry_run: Boolean(dryRun),
      mutations_applied: 0,
    };
  }

  const polLoaded = loadPolicyWithHash(policyPath);
  if (!polLoaded.ok) {
    return {
      schema_version: '1.0.0',
      command_type: 'import-ep01',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: polLoaded.code,
      dry_run: Boolean(dryRun),
      mutations_applied: 0,
    };
  }
  const policy = polLoaded.policy;

  const preprodLockPath = path.join(absProjectDir, 'preprod_lock.json');
  const v2ScenesPath = path.join(absProjectDir, 'v2_master', 'scenes_ep01_v2_25shots.json');
  const fallbackScenesPath = path.join(absProjectDir, 'scenes_ep01_25shots.json');
  const scenesPath = fs.existsSync(v2ScenesPath) ? v2ScenesPath : fallbackScenesPath;
  const reportPath = path.join(absProjectDir, 'v2_master', 'output', 'v2_post_production_report.json');

  const missingInputs = [];
  if (!fs.existsSync(preprodLockPath)) missingInputs.push('preprod_lock.json');
  if (!fs.existsSync(scenesPath)) missingInputs.push('v2_master/scenes_ep01_v2_25shots.json');
  if (missingInputs.length > 0) {
    return {
      schema_version: '1.0.0',
      command_type: 'import-ep01',
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'LEGACY_INPUTS_MISSING',
      missing_inputs: missingInputs,
      dry_run: Boolean(dryRun),
      mutations_applied: 0,
    };
  }

  const preprodLock = JSON.parse(fs.readFileSync(preprodLockPath, 'utf8').replace(/^\uFEFF/, ''));
  const scenesDoc = JSON.parse(fs.readFileSync(scenesPath, 'utf8').replace(/^\uFEFF/, ''));
  const reportDoc = fs.existsSync(reportPath)
    ? JSON.parse(fs.readFileSync(reportPath, 'utf8').replace(/^\uFEFF/, ''))
    : null;

  const rawScenes = Array.isArray(scenesDoc.scenes) ? scenesDoc.scenes : [];
  const reportClipsByShot = new Map();
  if (reportDoc && Array.isArray(reportDoc.clipsUsed)) {
    for (const c of reportDoc.clipsUsed) {
      if (c && c.shotNum) {
        reportClipsByShot.set(`SHOT_${String(c.shotNum).padStart(3, '0')}`, c);
      }
    }
  }

  const refAssetMap = new Map();
  const importedShots = [];
  const importedTakes = [];
  const actsById = new Map();

  for (let i = 0; i < rawScenes.length; i += 1) {
    const sc = rawScenes[i];
    const legacyShotId = sc.label || `SHOT_${String(i + 1).padStart(3, '0')}`;
    const actNum = sc.act ?? 1;
    const actId = `act_${actNum}`;

    if (!actsById.has(actId)) {
      actsById.set(actId, { act_id: actId, title: `Act ${actNum}`, name: `Act ${actNum}`, shot_ids: [] });
    }
    actsById.get(actId).shot_ids.push(legacyShotId);

    const shotRefIds = [];
    for (const rawRef of Array.isArray(sc.refs) ? sc.refs : []) {
      const norm = normalizeLegacyAssetRef(rawRef, absProjectDir);
      const assetKey = norm.relative_path || rawRef;
      if (!refAssetMap.has(assetKey)) {
        const assetId = `ref_${crypto.createHash('sha256').update(assetKey).digest('hex').slice(0, 10)}`;
        refAssetMap.set(assetKey, {
          asset_id: assetId,
          legacy_id: rawRef,
          relative_path: norm.relative_path,
          bytes_present: norm.bytes_present,
          sha256: norm.sha256,
          byte_size: norm.byte_size,
          approval_status: 'IMPORTED_UNVERIFIED',
          auto_approved: false,
        });
      }
      shotRefIds.push(refAssetMap.get(assetKey).asset_id);
    }

    const repClip = reportClipsByShot.get(legacyShotId) || null;
    const clipFileCandidate = path.join(absProjectDir, 'v2_master', 'clips', `${legacyShotId}.mp4`);
    const clipExists = fs.existsSync(clipFileCandidate);
    const takeId = `take_legacy_${episodeId}_${legacyShotId}_v2`;

    const takeRec = {
      take_id: takeId,
      legacy_id: `${legacyShotId}.mp4`,
      shot_id: legacyShotId,
      approval_status: 'IMPORTED_UNVERIFIED',
      auto_approved: false,
      bytes_present: clipExists,
      relative_path: `v2_master/clips/${legacyShotId}.mp4`,
      sha256: clipExists ? sha256File(clipFileCandidate) : null,
      reported_trimmed_dur_sec: repClip?.trimmedDurSec ?? null,
      provenance_status: clipExists ? 'IMPORTED_BYTES_PRESENT_UNVERIFIED' : 'PROVENANCE_MISSING_EXTERNAL_BYTES',
    };
    importedTakes.push(takeRec);

    const trimmedFrames = repClip?.trimmedDurSec ? Math.max(24, Math.round(repClip.trimmedDurSec * 24)) : 183;
    importedShots.push({
      shot_id: legacyShotId,
      legacy_id: legacyShotId,
      act_id: actId,
      edit_order: i + 1,
      selected_take_id: takeId,
      approval_status: 'IMPORTED_UNVERIFIED',
      transition_in: sc.transitionIn || 'IN_SCENE_CUT',
      dialogue_required: true,
      audio_policy: 'dialogue',
      source_in_frames: 0,
      source_out_frames: trimmedFrames,
      reference_asset_ids: shotRefIds,
      prompt: sc.prompt || '',
    });
  }

  const legacyMasterDurationSec = reportDoc?.masterMetadata?.durationSec ?? null;
  const targetSec = Number(policy.runtime?.target_duration_sec ?? 180.0);
  const tolPct = Number(policy.runtime?.tolerance_pct ?? 0.03);
  const minSec = Number(policy.runtime?.min_duration_sec ?? Number((targetSec * (1 - tolPct)).toFixed(3)));
  const maxSec = Number(policy.runtime?.max_duration_sec ?? Number((targetSec * (1 + tolPct)).toFixed(3)));

  const runtimeMismatch =
    legacyMasterDurationSec !== null && (legacyMasterDurationSec < minSec || legacyMasterDurationSec > maxSec);

  const reviewFindings = [];
  if (runtimeMismatch) {
    reviewFindings.push({
      code: 'RUNTIME_POLICY_MISMATCH_LEGACY',
      verdict: 'REVIEW',
      message: `Legacy EP01 master duration ${legacyMasterDurationSec}s lies outside pilot policy ${targetSec}s +/-${Math.round(tolPct * 100)}% ([${minSec}s, ${maxSec}s]); requires explicit brief/policy decision (do not auto-loosen threshold or silently trim).`,
      observed_duration_sec: legacyMasterDurationSec,
      policy_range_sec: [minSec, maxSec],
    });
  }
  if (preprodLock.lockStatus === 'LOCKED') {
    reviewFindings.push({
      code: 'LEGACY_LOCK_NOT_AUTO_APPROVED',
      verdict: 'REVIEW',
      message: 'Legacy preprod_lock.json lockStatus="LOCKED" was NOT promoted to V3.1 APPROVED; all imported assets/takes remain IMPORTED_UNVERIFIED.',
    });
  }
  if (reportDoc?.ok === true) {
    reviewFindings.push({
      code: 'LEGACY_REPORT_OK_NOT_AUTO_APPROVED',
      verdict: 'REVIEW',
      message: 'Legacy v2_post_production_report.json ok=true was NOT promoted to V3.1 release PASS.',
    });
  }
  if (preprodLock.audioBible?.voiceCastLocked === true) {
    reviewFindings.push({
      code: 'VOICE_LOCK_PROMPT_ONLY_REQUIRES_HUMAN_LISTENING',
      verdict: 'REVIEW',
      message: 'Legacy audioBible.voiceCastLocked=true lacks voice_asset_id; imported as lock_method="prompt_only" requiring human listening review (F14).',
    });
  }

  const importedAssets = Array.from(refAssetMap.values());
  const importedActs = Array.from(actsById.values());
  const importedBundle = {
    series: {
      series_id: seriesId,
      title: preprodLock.episodeTitle || seriesId,
      initial_canon: {
        characters: preprodLock.characters || [],
        backgrounds: preprodLock.backgrounds || [],
        props: preprodLock.props || [],
        voice_lock_method: 'prompt_only',
        legacy_preprod_lock_sha256: sha256File(preprodLockPath),
      },
    },
    episode: {
      series_id: seriesId,
      episode_id: episodeId,
      legacy_id: path.basename(absProjectDir),
      title: scenesDoc.title || preprodLock.episodeTitle || episodeId,
      status: 'IMPORTED_UNVERIFIED',
      auto_approved: false,
      acts: importedActs,
      shots: importedShots,
      takes: importedTakes,
      reference_assets: importedAssets,
      legacy_metadata: {
        preprod_lock_status: preprodLock.lockStatus || null,
        preprod_lock_sha256: sha256File(preprodLockPath),
        scenes_sha256: sha256File(scenesPath),
        report_sha256: reportDoc ? sha256File(reportPath) : null,
        legacy_report_ok: reportDoc?.ok ?? null,
        legacy_master_duration_sec: legacyMasterDurationSec,
        legacy_shots_verified_field_deprecated: reportDoc?.shotsVerified ?? null,
      },
    },
  };

  let mutationsApplied = 0;
  if (!dryRun && manager) {
    const snap = manager.snapshot();
    try {
      if (!manager.getSeries(seriesId)) {
        const sr = manager.createSeries(importedBundle.series);
        if (!sr.ok) throw new Error(`createSeries failed: ${sr.code}`);
        mutationsApplied += 1;
      }
      if (injectMidTransactionError) {
        throw new Error('INJECTED_MID_TRANSACTION_FAILURE');
      }
      const er = manager.createEpisode({
        series_id: seriesId,
        episode_id: episodeId,
        legacy_id: importedBundle.episode.legacy_id,
        title: importedBundle.episode.title,
        acts: importedActs,
        shots: importedShots,
        target_duration_sec: targetSec,
        tolerance_pct: tolPct,
        status: 'IMPORTED_UNVERIFIED',
        declared_state: {
          legacy_import: true,
          import_status: 'IMPORTED_UNVERIFIED',
          runtime_policy_mismatch: runtimeMismatch,
        },
      });
      if (!er.ok) throw new Error(`createEpisode failed: ${er.code}`);
      mutationsApplied += 1;
    } catch (e) {
      manager.restoreSnapshot(snap);
      return {
        schema_version: '1.0.0',
        command_type: 'import-ep01',
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'IMPORT_TRANSACTION_ROLLED_BACK',
        reason: e.message,
        dry_run: false,
        rolled_back: true,
        mutations_applied: 0,
      };
    }
  }

  const verdict = 'REVIEW';
  return {
    schema_version: '1.0.0',
    command_type: 'import-ep01',
    series_manager_version: SERIES_MANAGER_VERSION,
    verdict,
    exit_code: EXIT_CODES[verdict],
    code: runtimeMismatch ? 'IMPORTED_UNVERIFIED_RUNTIME_REVIEW' : 'IMPORTED_UNVERIFIED_REVIEW',
    dry_run: Boolean(dryRun),
    mutations_applied: dryRun ? 0 : mutationsApplied,
    import_status: 'IMPORTED_UNVERIFIED',
    auto_approved: false,
    policy_version: polLoaded.policy_version,
    policy_hash: polLoaded.policy_hash,
    project_dir: absProjectDir,
    counts: {
      series: 1,
      episodes: 1,
      acts: importedActs.length,
      shots: importedShots.length,
      takes: importedTakes.length,
      takes_approved: 0,
      takes_imported_unverified: importedTakes.length,
      reference_assets: importedAssets.length,
      reference_assets_bytes_present: importedAssets.filter((a) => a.bytes_present).length,
      clip_bytes_present: importedTakes.filter((t) => t.bytes_present).length,
    },
    runtime_policy_check: {
      legacy_master_duration_sec: legacyMasterDurationSec,
      policy_target_duration_sec: targetSec,
      policy_tolerance_pct: tolPct,
      policy_range_sec: [minSec, maxSec],
      within_policy: !runtimeMismatch,
      verdict: runtimeMismatch ? 'REVIEW' : 'PASS',
    },
    review_findings: reviewFindings,
    imported_manifest: importedBundle,
  };
}
