/**
 * FilmOS SOP V3.0 — Series Canon & Narrative Memory Engine
 * Manages the 10-section Series Bible, Canon Register, Open Threads,
 * Audience Knowledge Ledger (anti-spoiler), immutable Released Episode Snapshots,
 * and cross-episode STALE propagation (SOP V3 Section 7, T22).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import { computeSha256Json } from '../contracts/validator.mjs';

function deepClone(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function extractShotNumericOrder(shotId) {
  if (typeof shotId === 'number' && Number.isFinite(shotId)) return shotId;
  if (typeof shotId !== 'string') return null;
  const canonical = shotId.match(/SH(\d{3})$/i);
  if (canonical) return Number(canonical[1]);
  const legacy = shotId.match(/SHOT_(\d{1,3})$/i);
  if (legacy) return Number(legacy[1]);
  return null;
}

export const SERIES_BIBLE_SECTIONS = Object.freeze([
  'premise_and_tone',
  'world_bible',
  'cast_bible',
  'visual_and_audio_bible',
  'season_plan',
  'episode_plans',
  'canon_register',
  'open_threads',
  'audience_knowledge_ledger',
  'rights_registry',
]);

export class SeriesMemoryEngine {
  constructor({ series_id = 'SER_DEFAULT', project_id = 'PRJ_DEFAULT' } = {}) {
    this.series_id = series_id;
    this.project_id = project_id;
    this.canon_version = 1;

    // 10-section Series Bible (SOP V3 Section 7)
    this.series_bible = {
      premise_and_tone: {},
      world_bible: {},
      cast_bible: {},
      visual_and_audio_bible: {},
      season_plan: {},
      episode_plans: [],
      canon_register: [],
      open_threads: [],
      audience_knowledge_ledger: [],
      rights_registry: [],
    };

    // Direct aliases for ergonomic access
    this.canon_register = this.series_bible.canon_register;
    this.open_threads = this.series_bible.open_threads;
    this.audience_knowledge_ledger = this.series_bible.audience_knowledge_ledger;

    this.episodes = new Map(); // episodeId -> EpisodeRecord
    this.auditLog = [];
  }

  _audit(action, details) {
    const entry = {
      event_id: `SM_AUD_${this.auditLog.length + 1}`,
      timestamp: new Date().toISOString(),
      action,
      ...details,
    };
    this.auditLog.push(entry);
    return entry;
  }

  setSeriesBibleSection(sectionName, value) {
    if (!SERIES_BIBLE_SECTIONS.includes(sectionName)) {
      throw new TypeError(`Unknown series_bible section "${sectionName}". Expected one of: ${SERIES_BIBLE_SECTIONS.join(', ')}`);
    }
    this.series_bible[sectionName] = deepClone(value);
    if (sectionName === 'canon_register') this.canon_register = this.series_bible.canon_register;
    if (sectionName === 'open_threads') this.open_threads = this.series_bible.open_threads;
    if (sectionName === 'audience_knowledge_ledger') this.audience_knowledge_ledger = this.series_bible.audience_knowledge_ledger;
    this._audit('SET_BIBLE_SECTION', { section: sectionName });
  }

  getSeriesBible() {
    return deepClone(this.series_bible);
  }

  /**
   * Registers an episode in the series memory graph.
   * If status === 'RELEASED', immediately seals an immutable released_snapshot + snapshot_hash.
   */
  registerEpisode(epSpec) {
    const episodeId = epSpec?.episode_id || epSpec?.id;
    if (!episodeId) throw new TypeError('registerEpisode requires episode_id');

    const status = epSpec.status || 'DRAFT';
    if (!['DRAFT', 'IN_PRODUCTION', 'RELEASED'].includes(status)) {
      throw new TypeError(`Invalid episode status "${status}" (expected DRAFT|IN_PRODUCTION|RELEASED)`);
    }

    const epOrder = Number(epSpec.episode_order ?? this.episodes.size + 1);
    const dependsOn = new Set(Array.isArray(epSpec.depends_on) ? epSpec.depends_on : []);
    if (epSpec.previous_episode_id) dependsOn.add(epSpec.previous_episode_id);

    const record = {
      episode_id: episodeId,
      season_id: epSpec.season_id || 'S01',
      episode_order: epOrder,
      title: epSpec.title || episodeId,
      status,
      depends_on: Array.from(dependsOn),
      base_canon_snapshot_hash: epSpec.base_canon_snapshot_hash || null,
      canon_state: deepClone(epSpec.canon_state || {}),
      start_state: deepClone(epSpec.start_state || {}),
      end_state: deepClone(epSpec.end_state || {}),
      canon_version: epSpec.canon_version ?? 1,
      released_snapshot: null,
      snapshot_hash: null,
      canon_revisions: [],
      stale: false,
      stale_reasons: [],
    };

    if (status === 'RELEASED') {
      const snap = deepFreeze(deepClone({
        episode_id: record.episode_id,
        season_id: record.season_id,
        episode_order: record.episode_order,
        canon_version: record.canon_version,
        canon_state: record.canon_state,
        start_state: record.start_state,
        end_state: record.end_state,
        released_at: epSpec.released_at || new Date().toISOString(),
      }));
      record.released_snapshot = snap;
      record.snapshot_hash = computeSha256Json(snap);
    }

    this.episodes.set(episodeId, record);
    this._audit('REGISTER_EPISODE', {
      episode_id: episodeId,
      episode_order: epOrder,
      status,
      snapshot_hash: record.snapshot_hash,
    });
    return this.getEpisode(episodeId);
  }

  getEpisode(episodeId) {
    const ep = this.episodes.get(episodeId);
    if (!ep) return null;
    return {
      ...deepClone({
        ...ep,
        released_snapshot: ep.released_snapshot ? deepClone(ep.released_snapshot) : null,
      }),
    };
  }

  /**
   * Releases an episode and freezes its immutable released_snapshot + snapshot_hash.
   */
  releaseEpisode(episodeId, { masterHash = null, approvalId = null, releasedAt = new Date().toISOString() } = {}) {
    const ep = this.episodes.get(episodeId);
    if (!ep) {
      return { ok: false, code: 'EPISODE_NOT_FOUND', error: `Episode "${episodeId}" not found` };
    }
    if (ep.status === 'RELEASED' && ep.released_snapshot) {
      return {
        ok: false,
        code: 'ALREADY_RELEASED',
        episode_id: episodeId,
        snapshot_hash: ep.snapshot_hash,
      };
    }

    const snap = deepFreeze(deepClone({
      episode_id: ep.episode_id,
      season_id: ep.season_id,
      episode_order: ep.episode_order,
      canon_version: ep.canon_version,
      canon_state: ep.canon_state,
      start_state: ep.start_state,
      end_state: ep.end_state,
      master_hash: masterHash,
      approval_id: approvalId,
      released_at: releasedAt,
    }));

    ep.status = 'RELEASED';
    ep.released_snapshot = snap;
    ep.snapshot_hash = computeSha256Json(snap);
    ep.stale = false;

    this._audit('RELEASE_EPISODE', {
      episode_id: episodeId,
      snapshot_hash: ep.snapshot_hash,
      approval_id: approvalId,
    });

    return {
      ok: true,
      code: 'EPISODE_RELEASED',
      episode_id: episodeId,
      snapshot_hash: ep.snapshot_hash,
      released_snapshot: deepClone(snap),
    };
  }

  /**
   * Collects all downstream dependent episodes (direct via depends_on + implicit later episode_order
   * when part of the continuous chain) and partitions them into unreleased vs released.
   */
  _findDependentEpisodes(sourceEpisodeId) {
    const sourceEp = this.episodes.get(sourceEpisodeId);
    if (!sourceEp) return { unreleased: [], released: [] };

    const visited = new Set();
    const queue = [sourceEpisodeId];

    // Direct & transitive explicit dependencies + subsequent episodes in series order
    while (queue.length > 0) {
      const curId = queue.shift();
      for (const candidate of this.episodes.values()) {
        if (candidate.episode_id === sourceEpisodeId || visited.has(candidate.episode_id)) continue;
        const explicitDep = candidate.depends_on.includes(curId);
        const sequentialDep = curId === sourceEpisodeId
          && candidate.season_id === sourceEp.season_id
          && candidate.episode_order > sourceEp.episode_order;
        if (explicitDep || sequentialDep) {
          visited.add(candidate.episode_id);
          queue.push(candidate.episode_id);
        }
      }
    }

    const unreleased = [];
    const released = [];
    for (const epId of visited) {
      const ep = this.episodes.get(epId);
      if (!ep) continue;
      if (ep.status === 'RELEASED') released.push(epId);
      else unreleased.push(epId);
    }

    unreleased.sort();
    released.sort();
    return { unreleased, released };
  }

  /**
   * Updates canon for an episode (SOP V3 T22):
   * - If episode is ALREADY RELEASED:
   *   - Refuses silent mutation of released_snapshot!
   *   - Without `opts.asNewRevision`: returns `{ ok: false, code: 'RELEASED_SNAPSHOT_IMMUTABLE', snapshot_preserved: true, requires_revision_delta: true }`.
   *   - With `opts.asNewRevision === true`: preserves immutable released_snapshot intact, creates versioned `canon_revision`, and marks unreleased dependent episodes STALE.
   * - If episode is UNRELEASED (`DRAFT`/`IN_PRODUCTION`):
   *   - Applies canonDelta and marks all unreleased dependent downstream episodes STALE.
   */
  updateEpisodeCanon(episodeId, canonDelta, opts = {}) {
    const ep = this.episodes.get(episodeId);
    if (!ep) {
      return { ok: false, code: 'EPISODE_NOT_FOUND', error: `Episode "${episodeId}" not found` };
    }
    if (!canonDelta || typeof canonDelta !== 'object') {
      return { ok: false, code: 'INVALID_CANON_DELTA', error: 'canonDelta must be a non-null object' };
    }

    const reason = opts.reason || 'episode_canon_updated';
    const actor = opts.actor || 'writer';
    const updatedAt = new Date().toISOString();

    if (ep.status === 'RELEASED') {
      if (!opts.asNewRevision) {
        this._audit('RELEASED_CANON_MUTATION_BLOCKED', {
          episode_id: episodeId,
          snapshot_hash: ep.snapshot_hash,
          actor,
          reason,
        });
        return {
          ok: false,
          code: 'RELEASED_SNAPSHOT_IMMUTABLE',
          episode_id: episodeId,
          snapshot_preserved: true,
          snapshot_hash: ep.snapshot_hash,
          requires_revision_delta: true,
          invalidated_episodes: [],
        };
      }

      // Create explicit versioned canon_revision while keeping released_snapshot 100% immutable!
      const revNumber = ep.canon_revisions.length + 1;
      const revision = {
        revision_id: `${episodeId}_REV_${String(revNumber).padStart(2, '0')}`,
        revision_number: revNumber,
        base_snapshot_hash: ep.snapshot_hash,
        delta: deepClone(canonDelta),
        reason,
        actor,
        approved_by: opts.approved_by || null,
        created_at: updatedAt,
      };
      revision.revision_hash = computeSha256Json(revision);
      ep.canon_revisions.push(revision);

      // Append canon_register versioned record referencing the revision (never rewriting original snapshot)
      this.canon_version += 1;
      this.series_bible.canon_register.push({
        fact_id: `FACT_${episodeId}_REV${revNumber}`,
        source_episode_id: episodeId,
        revision_id: revision.revision_id,
        version: this.canon_version,
        delta: deepClone(canonDelta),
        recorded_at: updatedAt,
      });

      const { unreleased, released } = this._findDependentEpisodes(episodeId);
      for (const depId of unreleased) {
        const depEp = this.episodes.get(depId);
        depEp.stale = true;
        depEp.stale_reasons.push({
          source_episode_id: episodeId,
          revision_id: revision.revision_id,
          reason,
          invalidated_at: updatedAt,
        });
      }

      this._audit('CANON_REVISION_CREATED', {
        episode_id: episodeId,
        revision_id: revision.revision_id,
        snapshot_hash: ep.snapshot_hash,
        invalidated_episodes: unreleased,
        released_unaffected_episodes: released,
      });

      return {
        ok: true,
        code: 'CANON_REVISION_CREATED',
        episode_id: episodeId,
        snapshot_preserved: true,
        snapshot_hash: ep.snapshot_hash,
        revision: deepClone(revision),
        invalidated_episodes: unreleased,
        released_unaffected_episodes: released,
      };
    }

    // Unreleased episode (DRAFT or IN_PRODUCTION): mutate canon_state and propagate STALE downstream
    ep.canon_state = {
      ...ep.canon_state,
      ...deepClone(canonDelta),
    };
    if (canonDelta.end_state && typeof canonDelta.end_state === 'object') {
      ep.end_state = {
        ...ep.end_state,
        ...deepClone(canonDelta.end_state),
      };
    }
    ep.canon_version += 1;
    this.canon_version += 1;

    this.series_bible.canon_register.push({
      fact_id: `FACT_${episodeId}_V${ep.canon_version}`,
      source_episode_id: episodeId,
      version: ep.canon_version,
      delta: deepClone(canonDelta),
      recorded_at: updatedAt,
    });

    const { unreleased, released } = this._findDependentEpisodes(episodeId);
    for (const depId of unreleased) {
      const depEp = this.episodes.get(depId);
      depEp.stale = true;
      depEp.stale_reasons.push({
        source_episode_id: episodeId,
        source_canon_version: ep.canon_version,
        reason,
        invalidated_at: updatedAt,
      });
    }

    this._audit('UPDATE_EPISODE_CANON', {
      episode_id: episodeId,
      canon_version: ep.canon_version,
      invalidated_episodes: unreleased,
      released_unaffected_episodes: released,
    });

    return {
      ok: true,
      code: 'CANON_UPDATED',
      episode_id: episodeId,
      canon_version: ep.canon_version,
      invalidated_episodes: unreleased,
      released_unaffected_episodes: released,
    };
  }

  addOpenThread(thread) {
    if (!thread?.thread_id) throw new TypeError('addOpenThread requires thread_id');
    const record = {
      thread_id: thread.thread_id,
      title: thread.title || thread.thread_id,
      introduced_at: thread.introduced_at || null,
      owner: thread.owner || null,
      expected_payoff: thread.expected_payoff || null,
      status: thread.status || 'OPEN',
      dependencies: Array.isArray(thread.dependencies) ? [...thread.dependencies] : [],
      paid_off_at: thread.paid_off_at || null,
    };
    this.series_bible.open_threads.push(record);
    this._audit('ADD_OPEN_THREAD', { thread_id: record.thread_id });
    return deepClone(record);
  }

  resolveOpenThread(threadId, payoffEpisodeOrShot) {
    const t = this.series_bible.open_threads.find((item) => item.thread_id === threadId);
    if (!t) return { ok: false, code: 'THREAD_NOT_FOUND' };
    t.status = 'PAID_OFF';
    t.paid_off_at = payoffEpisodeOrShot;
    this._audit('RESOLVE_OPEN_THREAD', { thread_id: threadId, paid_off_at: payoffEpisodeOrShot });
    return { ok: true, thread: deepClone(t) };
  }

  /**
   * Records when a secret/fact is officially revealed to the audience.
   */
  recordAudienceReveal({ fact_id, revealed_episode_id, revealed_shot_id = null, episode_order = null, shot_order = null, summary = '' }) {
    if (!fact_id || !revealed_episode_id) {
      throw new TypeError('recordAudienceReveal requires fact_id and revealed_episode_id');
    }
    const ep = this.episodes.get(revealed_episode_id);
    const resolvedEpOrder = episode_order ?? ep?.episode_order ?? null;
    const resolvedShotOrder = shot_order ?? extractShotNumericOrder(revealed_shot_id);

    const entry = {
      fact_id,
      revealed_episode_id,
      revealed_shot_id,
      episode_order: resolvedEpOrder,
      shot_order: resolvedShotOrder,
      summary,
      recorded_at: new Date().toISOString(),
    };
    this.series_bible.audience_knowledge_ledger.push(entry);
    this._audit('RECORD_AUDIENCE_REVEAL', { fact_id, revealed_episode_id, revealed_shot_id });
    return deepClone(entry);
  }

  /**
   * Verifies that referencing/revealing `revealedFactId` at `(episodeId, shotId)` does NOT
   * spoil or rely on a secret before the audience actually knows it.
   */
  checkSpoilerLedger(episodeId, shotId, revealedFactId, opts = {}) {
    const entry = this.series_bible.audience_knowledge_ledger.find((e) => e.fact_id === revealedFactId);
    if (!entry) {
      return {
        ok: false,
        verdict: 'FAIL',
        code: 'FACT_NEVER_REVEALED_TO_AUDIENCE',
        fact_id: revealedFactId,
        episode_id: episodeId,
        shot_id: shotId,
        detail: `Fact "${revealedFactId}" is referenced before ever being recorded in audience_knowledge_ledger`,
      };
    }

    const curEp = this.episodes.get(episodeId);
    const curEpOrder = opts.episode_order ?? curEp?.episode_order ?? null;
    const curShotOrder = opts.shot_order ?? extractShotNumericOrder(shotId);

    if (entry.episode_order !== null && curEpOrder !== null) {
      if (curEpOrder < entry.episode_order) {
        return {
          ok: false,
          verdict: 'FAIL',
          code: 'PREMATURE_SPOILER_EPISODE',
          fact_id: revealedFactId,
          episode_id: episodeId,
          shot_id: shotId,
          expected_reveal: { episode_id: entry.revealed_episode_id, shot_id: entry.revealed_shot_id },
          detail: `Fact "${revealedFactId}" is not revealed until ${entry.revealed_episode_id} (order ${entry.episode_order}), cannot be referenced in ${episodeId} (order ${curEpOrder})`,
        };
      }
      if (curEpOrder === entry.episode_order && entry.shot_order !== null && curShotOrder !== null && curShotOrder < entry.shot_order) {
        return {
          ok: false,
          verdict: 'FAIL',
          code: 'PREMATURE_SPOILER_SHOT',
          fact_id: revealedFactId,
          episode_id: episodeId,
          shot_id: shotId,
          expected_reveal: { episode_id: entry.revealed_episode_id, shot_id: entry.revealed_shot_id },
          detail: `Fact "${revealedFactId}" is revealed at shot order ${entry.shot_order}, cannot be referenced at earlier shot order ${curShotOrder}`,
        };
      }
    }

    return {
      ok: true,
      verdict: 'PASS',
      code: 'AUDIENCE_KNOWLEDGE_VALID',
      fact_id: revealedFactId,
      episode_id: episodeId,
      shot_id: shotId,
      revealed_at: { episode_id: entry.revealed_episode_id, shot_id: entry.revealed_shot_id },
    };
  }

  /**
   * Checks cross-episode continuity between prevEpId's end_state (preferring immutable released_snapshot!)
   * and nextEpId's start_state, respecting approved time_jump / change reason.
   */
  checkContinuityAcrossEpisodes(prevEpId, nextEpId, { transition = null } = {}) {
    const prevEp = this.episodes.get(prevEpId);
    const nextEp = this.episodes.get(nextEpId);

    if (!prevEp || !nextEp) {
      return {
        ok: false,
        verdict: 'REVIEW',
        code: 'MISSING_EPISODE_STATE',
        violations: [],
        detail: `Episode not found: prev=${prevEpId} (${Boolean(prevEp)}), next=${nextEpId} (${Boolean(nextEp)})`,
      };
    }

    const violations = [];

    // Episode N must load approved released snapshot of Episode N-1 when prevEp is RELEASED
    if (prevEp.status === 'RELEASED' && nextEp.base_canon_snapshot_hash && nextEp.base_canon_snapshot_hash !== prevEp.snapshot_hash) {
      violations.push({
        failure_class: 'FC_CUT_DISCONTINUITY',
        field: 'base_canon_snapshot_hash',
        expected: prevEp.snapshot_hash,
        observed: nextEp.base_canon_snapshot_hash,
        severity: 'critical',
      });
    }

    if (nextEp.stale) {
      violations.push({
        failure_class: 'FC_MISSING_EVIDENCE',
        field: 'episode_stale',
        expected: false,
        observed: true,
        severity: 'major',
      });
    }

    const hasApprovedTimeJump = Boolean(
      transition
      && transition.type === 'time_jump'
      && transition.approved_change_reason
      && String(transition.approved_change_reason).trim()
    );

    const prevEnd = prevEp.released_snapshot?.end_state || prevEp.end_state || {};
    const nextStart = nextEp.start_state || {};

    if (!hasApprovedTimeJump) {
      if (prevEnd.location && nextStart.location && prevEnd.location !== nextStart.location) {
        violations.push({
          failure_class: 'FC_ENVIRONMENT_DRIFT',
          field: 'location',
          expected: prevEnd.location,
          observed: nextStart.location,
          severity: 'major',
        });
      }

      const prevProps = prevEnd.props || {};
      const nextProps = nextStart.props || {};
      for (const [pid, pVal] of Object.entries(prevProps)) {
        if (nextProps[pid] === undefined) continue;
        if (JSON.stringify(pVal) !== JSON.stringify(nextProps[pid])) {
          violations.push({
            failure_class: 'FC_PROP_CONTINUITY',
            entity_id: pid,
            field: 'prop_state',
            expected: pVal,
            observed: nextProps[pid],
            severity: 'critical',
          });
        }
      }

      const prevChars = prevEnd.characters || {};
      const nextChars = nextStart.characters || {};
      for (const [cid, cVal] of Object.entries(prevChars)) {
        if (nextChars[cid] === undefined) continue;
        if (cVal.design_version !== undefined && nextChars[cid].design_version !== undefined
            && cVal.design_version !== nextChars[cid].design_version) {
          violations.push({
            failure_class: 'FC_FACE_IDENTITY',
            entity_id: cid,
            field: 'design_version',
            expected: cVal.design_version,
            observed: nextChars[cid].design_version,
            severity: 'critical',
          });
        }
        if (cVal.costume !== undefined && nextChars[cid].costume !== undefined
            && cVal.costume !== nextChars[cid].costume) {
          violations.push({
            failure_class: 'FC_WARDROBE_DRIFT',
            entity_id: cid,
            field: 'costume',
            expected: cVal.costume,
            observed: nextChars[cid].costume,
            severity: 'major',
          });
        }
      }
    }

    const verdict = violations.length === 0 ? 'PASS' : 'FAIL';
    return {
      ok: verdict === 'PASS',
      verdict,
      prev_episode_id: prevEpId,
      next_episode_id: nextEpId,
      prev_snapshot_hash: prevEp.snapshot_hash,
      transition_applied: hasApprovedTimeJump ? transition : null,
      violations,
    };
  }
}
