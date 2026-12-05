/**
 * FilmOS SOP V3.0 — 10-Tier Hierarchy ID Scheme & Deterministic Bidirectional Mapper
 * Matches TOOLS/FilmOS/Docs/Contracts/id-scheme.md (D-8B)
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

export const ORG_ID_RE = /^ORG_[A-Z0-9_-]+$/;
export const WS_ID_RE = /^WS_[A-Z0-9_-]+$/;
export const PRJ_ID_RE = /^PRJ_[A-Z0-9_-]+$/;
export const EP_ID_RE = /^EP\d{3}$/;
export const SQ_ID_RE = /^SQ\d{3}$/;
export const SC_ID_RE = /^SC\d{3}$/;
export const BT_ID_RE = /^BT\d{3}$/;
export const SH_ID_RE = /^SH\d{3}$/;
export const TK_ID_RE = /^TK\d{2}$/;
export const RND_ID_RE = /^RND_[a-f0-9]{16,64}$/;
export const AST_ID_RE = /^AST_[a-f0-9]{16,64}$/;
export const REF_ID_RE = /^REF_[A-Z0-9_-]+$/;

export const CANONICAL_SHOT_RE = /^EP\d{3}_SQ\d{3}_SC\d{3}_BT\d{3}_SH\d{3}$/;
export const CANONICAL_TAKE_RE = /^EP\d{3}_SQ\d{3}_SC\d{3}_BT\d{3}_SH\d{3}_TK\d{2}$/;
export const CONTINUITY_REF_RE = /^REF_EP\d{3}_SQ\d{3}_SC\d{3}_BT\d{3}_SH\d{3}_END$/;
export const LEGACY_SHOT_RE = /^SHOT_(\d{1,3})$/i;

export const ID_PATTERNS = Object.freeze({
  ORGANIZATION: ORG_ID_RE,
  WORKSPACE: WS_ID_RE,
  PROJECT: PRJ_ID_RE,
  EPISODE: EP_ID_RE,
  SEQUENCE: SQ_ID_RE,
  SCENE: SC_ID_RE,
  BEAT: BT_ID_RE,
  SHOT: SH_ID_RE,
  TAKE: TK_ID_RE,
  RENDER: RND_ID_RE,
  ASSET: AST_ID_RE,
  REFERENCE: REF_ID_RE,
  CANONICAL_SHOT: CANONICAL_SHOT_RE,
  CANONICAL_TAKE: CANONICAL_TAKE_RE,
  CONTINUITY_REF: CONTINUITY_REF_RE,
  LEGACY_SHOT: LEGACY_SHOT_RE,
});

function parseHierarchyIndex(value, name, max = 999) {
  if (typeof value === 'string') {
    const m = value.trim().match(/^(?:EP|SQ|SC|BT|SH|TK|SHOT_)?(\d+)$/i);
    if (!m) {
      throw new RangeError(`Invalid ${name} identifier: "${value}"`);
    }
    value = Number(m[1]);
  }
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new RangeError(`Invalid ${name} index "${value}": expected integer in 1..${max}`);
  }
  return value;
}

function pad3(n) {
  return String(n).padStart(3, '0');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Validates whether `value` matches a named ID pattern from `ID_PATTERNS`.
 */
export function isValidId(kind, value) {
  if (typeof value !== 'string') return false;
  const re = ID_PATTERNS[kind];
  if (!re) throw new Error(`Unknown ID kind: "${kind}"`);
  return re.test(value);
}

/**
 * Builds a canonical 5-part shot ID: EPxxx_SQxxx_SCxxx_BTxxx_SHxxx.
 */
export function formatCanonicalShotId({ episode = 1, sequence = 1, scene = 1, beat = 1, shot }) {
  const ep = parseHierarchyIndex(episode, 'episode', 999);
  const sq = parseHierarchyIndex(sequence, 'sequence', 999);
  const sc = parseHierarchyIndex(scene, 'scene', 999);
  const bt = parseHierarchyIndex(beat, 'beat', 999);
  const sh = parseHierarchyIndex(shot, 'shot', 999);
  return `EP${pad3(ep)}_SQ${pad3(sq)}_SC${pad3(sc)}_BT${pad3(bt)}_SH${pad3(sh)}`;
}

/**
 * Builds a canonical take ID: EPxxx_SQxxx_SCxxx_BTxxx_SHxxx_TKxx.
 */
export function formatCanonicalTakeId(canonicalShotId, takeNumber) {
  if (!CANONICAL_SHOT_RE.test(String(canonicalShotId || ''))) {
    throw new TypeError(`Invalid canonical shot ID: "${canonicalShotId}"`);
  }
  const tk = parseHierarchyIndex(takeNumber, 'take', 99);
  return `${canonicalShotId}_TK${pad2(tk)}`;
}

/**
 * Parses a canonical shot ID into structured hierarchy components.
 */
export function parseCanonicalShotId(canonicalId) {
  if (typeof canonicalId !== 'string' || !CANONICAL_SHOT_RE.test(canonicalId)) {
    throw new TypeError(`Invalid canonical shot ID: "${canonicalId}"`);
  }
  const m = canonicalId.match(/^EP(\d{3})_SQ(\d{3})_SC(\d{3})_BT(\d{3})_SH(\d{3})$/);
  return {
    canonical_id: canonicalId,
    episode_id: `EP${m[1]}`,
    sequence_id: `SQ${m[2]}`,
    scene_id: `SC${m[3]}`,
    beat_id: `BT${m[4]}`,
    shot_id: `SH${m[5]}`,
    episode: Number(m[1]),
    sequence: Number(m[2]),
    scene: Number(m[3]),
    beat: Number(m[4]),
    shot: Number(m[5]),
  };
}

/**
 * Parses a canonical take ID into structured hierarchy components.
 */
export function parseCanonicalTakeId(canonicalTakeId) {
  if (typeof canonicalTakeId !== 'string' || !CANONICAL_TAKE_RE.test(canonicalTakeId)) {
    throw new TypeError(`Invalid canonical take ID: "${canonicalTakeId}"`);
  }
  const shotPart = canonicalTakeId.slice(0, -5);
  const takeDigits = canonicalTakeId.slice(-2);
  return {
    ...parseCanonicalShotId(shotPart),
    canonical_shot_id: shotPart,
    canonical_take_id: canonicalTakeId,
    take_id: `TK${takeDigits}`,
    take: Number(takeDigits),
  };
}

/**
 * Deterministic mapper: legacy shot label (`SHOT_001`, `SH001`, or canonical ID)
 * -> Canonical Shot ID (`EP001_SQ001_SC001_BT001_SH001`).
 */
export function legacyShotToCanonical(shotLabel, { episode = 1, sequence = 1, scene = 1, beat = 1 } = {}) {
  if (typeof shotLabel !== 'string' || !shotLabel.trim()) {
    throw new TypeError(`Expected non-empty shot label string, got: ${JSON.stringify(shotLabel)}`);
  }
  const trimmed = shotLabel.trim();

  if (CANONICAL_SHOT_RE.test(trimmed)) {
    return trimmed;
  }

  let shotNum = null;
  const legacyMatch = trimmed.match(LEGACY_SHOT_RE);
  if (legacyMatch) {
    shotNum = Number(legacyMatch[1]);
  } else {
    const shMatch = trimmed.match(/^SH(\d{1,3})$/i);
    if (shMatch) {
      shotNum = Number(shMatch[1]);
    }
  }

  if (shotNum === null) {
    throw new TypeError(`Unrecognized legacy shot label: "${shotLabel}" (expected SHOT_NNN, SHNNN, or canonical ID)`);
  }

  return formatCanonicalShotId({ episode, sequence, scene, beat, shot: shotNum });
}

/**
 * Deterministic inverse mapper: Canonical Shot ID (`EP001_SQ001_SC001_BT001_SH003`)
 * -> Legacy alias (`SHOT_003`).
 */
export function canonicalToLegacyShot(canonicalId) {
  const parsed = parseCanonicalShotId(canonicalId);
  return `SHOT_${pad3(parsed.shot)}`;
}

/**
 * Maps an entire shot list (strings or descriptor objects) deterministically and
 * rejects any duplicate canonical ID or duplicate legacy alias.
 */
export function mapShotListWithUniqueCheck(shots, defaults = {}) {
  if (!Array.isArray(shots)) {
    return {
      ok: false,
      code: 'INVALID_SHOT_LIST',
      errors: ['shots must be an array'],
      duplicates: [],
      mappings: [],
      byCanonical: {},
      byLegacy: {},
    };
  }

  const base = {
    episode: defaults.episode ?? 1,
    sequence: defaults.sequence ?? 1,
    scene: defaults.scene ?? 1,
    beat: defaults.beat ?? 1,
  };

  const mappings = [];
  const byCanonical = {};
  const byLegacy = {};
  const seenCanonical = new Map();
  const seenLegacy = new Map();
  const duplicates = [];
  const errors = [];

  for (let i = 0; i < shots.length; i++) {
    const entry = shots[i];
    const rawLabel = typeof entry === 'string'
      ? entry
      : (entry?.canonical_id || entry?.id || entry?.label || entry?.shot_id || entry?.shotLabel);

    const ctx = typeof entry === 'object' && entry !== null
      ? {
          episode: entry.episode ?? entry.episode_id ?? base.episode,
          sequence: entry.sequence ?? entry.sequence_id ?? base.sequence,
          scene: entry.scene ?? entry.scene_id ?? base.scene,
          beat: entry.beat ?? entry.beat_id ?? base.beat,
        }
      : base;

    let canonical;
    let legacy;
    try {
      canonical = legacyShotToCanonical(String(rawLabel ?? ''), ctx);
      legacy = canonicalToLegacyShot(canonical);
    } catch (err) {
      errors.push(`Index ${i}: ${err.message}`);
      continue;
    }

    if (seenCanonical.has(canonical)) {
      const firstIndex = seenCanonical.get(canonical);
      duplicates.push({
        type: 'canonical',
        value: canonical,
        legacy,
        first_index: firstIndex,
        duplicate_index: i,
      });
      errors.push(`Duplicate canonical shot mapping "${canonical}" at index ${i} (first seen at ${firstIndex})`);
    } else {
      seenCanonical.set(canonical, i);
    }

    const legacyScopeKey = `${parseCanonicalShotId(canonical).episode_id}:${legacy}`;
    if (seenLegacy.has(legacyScopeKey)) {
      const firstIndex = seenLegacy.get(legacyScopeKey);
      if (firstIndex !== seenCanonical.get(canonical)) {
        duplicates.push({
          type: 'legacy',
          value: legacy,
          canonical,
          first_index: firstIndex,
          duplicate_index: i,
        });
        errors.push(`Duplicate legacy alias "${legacy}" in ${parseCanonicalShotId(canonical).episode_id} at index ${i} (first seen at ${firstIndex})`);
      }
    } else {
      seenLegacy.set(legacyScopeKey, i);
    }

    const record = {
      index: i,
      input: rawLabel,
      canonical_id: canonical,
      legacy_alias: legacy,
      parts: parseCanonicalShotId(canonical),
    };
    mappings.push(record);
    if (!byCanonical[canonical]) byCanonical[canonical] = record;
    if (!byLegacy[legacy]) byLegacy[legacy] = record;
  }

  if (duplicates.length > 0) {
    return {
      ok: false,
      code: 'DUPLICATE_SHOT_MAPPING',
      count: mappings.length,
      errors,
      duplicates,
      mappings,
      byCanonical,
      byLegacy,
    };
  }

  if (errors.length > 0) {
    return {
      ok: false,
      code: 'INVALID_SHOT_LABEL',
      count: mappings.length,
      errors,
      duplicates: [],
      mappings,
      byCanonical,
      byLegacy,
    };
  }

  return {
    ok: true,
    code: 'SHOT_MAPPING_OK',
    count: mappings.length,
    errors: [],
    duplicates: [],
    mappings,
    byCanonical,
    byLegacy,
  };
}
