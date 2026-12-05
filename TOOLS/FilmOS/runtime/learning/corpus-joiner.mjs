/**
 * FilmOS SOP V3.0 — Append-Only Corpus Joiner & Ambiguity Quarantine (Task A09)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Rules:
 * - Dedupes events by event_id (at-least-once delivery tolerant).
 * - Joins generation + verdict ONLY by explicit job_id / take_id / output_sha256
 *   OR unambiguous (batch, shot_label) where exactly 1 generation matches.
 * - Quarantines ambiguous legacy rows (quarantined[]) instead of fabricating wrong labels!
 * - Preserves raw immutable events; never mutates source JSONL.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseCorpusText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const events = [];
  const malformed = [];
  const seenIds = new Set();
  let duplicatesSkipped = 0;
  let totalNonEmptyLines = 0;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    totalNonEmptyLines += 1;

    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch (err) {
      malformed.push({ line: i + 1, reason: `JSON_PARSE_ERROR: ${err.message}`, raw: trimmed.slice(0, 200) });
      continue;
    }

    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || typeof obj.type !== 'string') {
      malformed.push({ line: i + 1, reason: 'INVALID_EVENT_SHAPE_MISSING_TYPE', raw: trimmed.slice(0, 200) });
      continue;
    }

    if (typeof obj.event_id === 'string' && obj.event_id.length > 0) {
      if (seenIds.has(obj.event_id)) {
        duplicatesSkipped += 1;
        continue;
      }
      seenIds.add(obj.event_id);
    }

    events.push(obj);
  }

  return {
    total_lines: totalNonEmptyLines,
    unique_events: events.length,
    duplicates_skipped: duplicatesSkipped,
    malformed,
    events
  };
}

export function joinCorpusEvents(events = []) {
  const generations = [];
  const verdicts = [];
  const otherEvents = [];

  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    if (ev.type === 'generation') generations.push(ev);
    else if (ev.type === 'verdict') verdicts.push(ev);
    else otherEvents.push(ev);
  }

  // Index generations by strong keys and legacy composite key (batch + shot_label)
  const byJobId = new Map();
  const byTakeId = new Map();
  const byOutputHash = new Map();
  const byBatchShot = new Map();

  function addToBucket(map, key, val) {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(val);
  }

  for (const g of generations) {
    addToBucket(byJobId, g.job_id || g.provider_job_id, g);
    addToBucket(byTakeId, g.take_id, g);
    addToBucket(byOutputHash, g.output_sha256, g);
    if (g.batch && g.shot_label) {
      addToBucket(byBatchShot, `${g.batch}::${g.shot_label}`, g);
    }
  }

  const joined = [];
  const quarantined = [];
  const matchedGenEventIds = new Set();

  // Detect legacy duplicate (batch, shot_label) generations without explicit strong keys
  for (const [bucketKey, gens] of byBatchShot.entries()) {
    if (gens.length > 1) {
      const lackingStrongKeys = gens.filter(g => !g.job_id && !g.take_id && !g.output_sha256);
      if (lackingStrongKeys.length > 1) {
        quarantined.push({
          kind: 'AMBIGUOUS_LEGACY_GENERATIONS',
          key: bucketKey,
          count: lackingStrongKeys.length,
          reason: 'Multiple generation rows share (batch, shot_label) without job_id/take_id/output_sha256',
          event_ids: lackingStrongKeys.map(g => g.event_id || null)
        });
      }
    }
  }

  for (const v of verdicts) {
    let candidates = null;
    let joinMethod = null;

    if (v.job_id && byJobId.has(v.job_id)) {
      candidates = byJobId.get(v.job_id);
      joinMethod = 'job_id';
    } else if (v.provider_job_id && byJobId.has(v.provider_job_id)) {
      candidates = byJobId.get(v.provider_job_id);
      joinMethod = 'provider_job_id';
    } else if (v.take_id && byTakeId.has(v.take_id)) {
      candidates = byTakeId.get(v.take_id);
      joinMethod = 'take_id';
    } else if (v.output_sha256 && byOutputHash.has(v.output_sha256)) {
      candidates = byOutputHash.get(v.output_sha256);
      joinMethod = 'output_sha256';
    } else if (v.batch && v.shot_label && byBatchShot.has(`${v.batch}::${v.shot_label}`)) {
      candidates = byBatchShot.get(`${v.batch}::${v.shot_label}`);
      joinMethod = 'batch_shot_label';
    }

    if (!candidates || candidates.length === 0) {
      quarantined.push({
        kind: 'ORPHAN_VERDICT',
        reason: 'Verdict has no matching generation event by job_id/take_id/output_sha256 or (batch, shot_label)',
        verdict_event_id: v.event_id || null,
        verdict: v
      });
      continue;
    }

    if (candidates.length > 1) {
      quarantined.push({
        kind: 'AMBIGUOUS_VERDICT_JOIN',
        join_method: joinMethod,
        candidate_count: candidates.length,
        reason: `Verdict matched ${candidates.length} generations via ${joinMethod}; quarantined instead of guessing/fabricating labels`,
        verdict_event_id: v.event_id || null,
        candidate_event_ids: candidates.map(c => c.event_id || null)
      });
      continue;
    }

    const gen = candidates[0];
    if (gen.event_id) matchedGenEventIds.add(gen.event_id);
    joined.push({
      join_method: joinMethod,
      generation_event_id: gen.event_id || null,
      verdict_event_id: v.event_id || null,
      job_id: v.job_id || gen.job_id || gen.provider_job_id || null,
      take_id: v.take_id || gen.take_id || null,
      output_sha256: v.output_sha256 || gen.output_sha256 || null,
      batch: gen.batch || v.batch || null,
      shot_label: gen.shot_label || v.shot_label || null,
      provider: gen.provider || v.provider || null,
      generation_status: gen.status || null,
      human_verdict: v.verdict || v.human_verdict || null,
      failure_classes: v.failure_classes || [],
      reviewer_id: v.reviewer_id || null,
      generation: gen,
      verdict: v
    });
  }

  const unlabeledGenerations = generations.filter(g => !g.event_id || !matchedGenEventIds.has(g.event_id));
  const statusBreakdown = {};
  const batches = new Set();
  for (const g of generations) {
    const st = String(g.status || 'unknown');
    statusBreakdown[st] = (statusBreakdown[st] || 0) + 1;
    if (g.batch) batches.add(g.batch);
  }

  return {
    summary: {
      total_generations: generations.length,
      total_verdicts: verdicts.length,
      other_events: otherEvents.length,
      joined_count: joined.length,
      unlabeled_generations_count: unlabeledGenerations.length,
      quarantined_count: quarantined.length,
      distinct_batches: batches.size,
      generation_status_breakdown: statusBreakdown
    },
    joined,
    unlabeled_generations: unlabeledGenerations,
    quarantined
  };
}

export function loadAndJoinCorpus(filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return {
      ok: false,
      code: 'CORPUS_FILE_NOT_FOUND',
      path: resolved
    };
  }
  const parsed = parseCorpusText(fs.readFileSync(resolved, 'utf8'));
  const result = joinCorpusEvents(parsed.events);
  return {
    ok: true,
    path: resolved,
    parse: {
      total_lines: parsed.total_lines,
      unique_events: parsed.unique_events,
      duplicates_skipped: parsed.duplicates_skipped,
      malformed_count: parsed.malformed.length,
      malformed: parsed.malformed
    },
    ...result
  };
}

// CLI entrypoint when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node corpus-joiner.mjs <path-to-corpus.jsonl>');
    process.exit(2);
  }
  const res = loadAndJoinCorpus(target);
  if (!res.ok) {
    console.error(JSON.stringify(res, null, 2));
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        ok: res.ok,
        path: res.path,
        parse: {
          total_lines: res.parse.total_lines,
          unique_events: res.parse.unique_events,
          duplicates_skipped: res.parse.duplicates_skipped,
          malformed_count: res.parse.malformed_count
        },
        summary: res.summary,
        quarantined_preview: res.quarantined.slice(0, 5)
      },
      null,
      2
    )
  );
}
