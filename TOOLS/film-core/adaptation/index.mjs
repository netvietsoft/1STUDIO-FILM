/**
 * 1STUDIO Film-Core V3.2 — Novel-to-Film Offline Adaptation Pipeline
 * Pure Node.js v20+ ESM — ZERO external npm packages, ZERO hardcoded paths, ZERO paid calls.
 *
 * Implements offline deterministic adaptation stages validated against `adaptation-v1.schema.json`:
 *   1. importSourceWork()          -> SourceWork + SourceRevision (SHA-256) + exact SourceSpans (fail-closed rights)
 *   2. analyzeStoryGraph()         -> Characters, aliases, assertions, events, KnowledgeFacts & span coverage
 *   3. planAdaptation()            -> CLOSE / BALANCED / FREE AdaptationBrief + SeasonPlan / EpisodePlans
 *   4. compileScreenplayAndShots() -> Fountain screenplay + ScenePlans + ShotPlans + AdaptationBindings + SourceCoverage
 *   5. computeSourceRebaseImpact() -> SHA-256 span diff marking ONLY affected scenes/shots STALE
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  EXIT_CODES,
  computeCanonicalSha256,
  validateV31Contract,
} from '../contracts/index.mjs';

export const ADAPTATION_ENGINE_VERSION = 'film-core-adaptation/3.2.0';

export const ALLOWED_SOURCE_RIGHTS_STATUSES = Object.freeze([
  'APPROVED_ORIGINAL',
  'APPROVED_LICENSED',
  'PUBLIC_DOMAIN',
]);

export const FIDELITY_MODES = Object.freeze(['CLOSE', 'BALANCED', 'FREE']);

export const ADAPTATION_ACTIONS = Object.freeze([
  'KEEP',
  'COMPRESS',
  'MERGE',
  'CUT',
  'REORDER',
  'ADD_BRIDGE',
]);

const CHAPTER_HEADING_RE =
  /^(?:#{1,3}\s+(.+)|(?:chương|chuong|phần|phan|hồi|hoi|chapter|part|act|prologue|epilogue)\b\s*[:.\-\dIVXLCDM]*\s*(.*))$/i;

const REVELATION_CUE_RE =
  /\b(?:bí mật|bi mat|sự thật|su that|phát hiện|phat hien|không hề biết|khong he biet|che giấu|che giau|tiết lộ|tiet lo|thú nhận|thu nhan|nhận ra|nhan ra|âm mưu|am muu|secret|truth|discovered|realized|unbeknownst|hidden|confessed|revealed|betrayed|clue|conspiracy)\b/i;

const DIALOGUE_VERB_RE =
  /(?:^|[\s,.;!?])([A-ZÀ-Ỹ][\p{L}'-]{1,24}(?:\s+[A-ZÀ-Ỹ][\p{L}'-]{1,24})?)\s+(?:nói|thì thầm|hỏi|đáp|hét lên|hét|bảo|quát|kêu|trả lời|gọi|thốt lên|said|whispered|asked|replied|shouted|murmured|exclaimed|answered|warned|spoke)\s*[:,]?\s*["""«]([^"""»]+)["""»]/iu;

const COLON_SPEAKER_RE = /^([A-ZÀ-Ỹ][\p{L}\s'-]{1,28})\s*:\s*["""«]?(.+?)["""»]?\s*$/u;

const QUOTE_RE = /["""«]([^"""»]{2,})["""»]/gu;

const STOP_NAMES = new Set([
  'chương', 'chuong', 'phần', 'phan', 'hồi', 'hoi', 'chapter', 'part', 'act', 'prologue', 'epilogue',
  'nhưng', 'khi', 'trong', 'sau', 'trước', 'một', 'những', 'các', 'nếu', 'tại', 'giữa', 'trên', 'dưới',
  'đêm', 'sáng', 'chiều', 'tối', 'bỗng', 'rồi', 'còn', 'đó', 'đây', 'không', 'chỉ', 'vẫn', 'cả', 'mọi',
  'the', 'when', 'after', 'before', 'while', 'then', 'there', 'here', 'this', 'that', 'these', 'those',
  'but', 'and', 'yet', 'for', 'with', 'from', 'into', 'onto', 'over', 'under', 'inside', 'outside',
  'he', 'she', 'they', 'it', 'we', 'you', 'his', 'her', 'their', 'our', 'night', 'morning', 'evening',
  'suddenly', 'finally', 'meanwhile', 'however', 'inside', 'outside',
]);

function sha256Utf8(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function slugifyId(input, fallback = 'item') {
  const cleaned = String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function normalizeText(raw) {
  return String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim();
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectTimeOfDay(text) {
  const s = String(text || '');
  if (/(?:đêm|nửa đêm|khuya|tối muộn|ánh trăng|night|midnight|moonlight|starlight)/i.test(s)) return 'NIGHT';
  if (/(?:bình minh|rạng sáng|sáng sớm|dawn|sunrise|daybreak)/i.test(s)) return 'DAWN';
  if (/(?:hoàng hôn|chiều tà|chạng vạng|dusk|sunset|twilight)/i.test(s)) return 'DUSK';
  return 'DAY';
}

function detectLocation(text, fallbackLocation = 'STORY LOCATION') {
  const s = String(text || '');
  const viMatch = s.match(
    /(?:tại|trong|ở|bên trong|trên|giữa)\s+((?:căn phòng|nhà kho|phòng thí nghiệm|trạm|cảng|ngôi làng|khu rừng|thư viện|quán|sân ga|ngôi nhà|lâu đài|hang động|con tàu|bờ biển|khu vườn|văn phòng|ngọn hải đăng|hải đăng|xưởng|nhà gỗ|phòng họp)[^.,;!?\n]{0,36})/iu
  );
  if (viMatch && viMatch[1]) {
    return viMatch[1].trim().replace(/\s+/g, ' ');
  }
  const enMatch = s.match(
    /(?:inside|in|at|by|on)\s+(?:the\s+)?((?:lighthouse|cabin|forest|clearing|harbor|harbour|library|laboratory|lab|station|village|castle|cave|ship|garden|office|workshop|warehouse|hall|tavern|tower|bridge|cellar|attic|kitchen|room)[^.,;!?\n]{0,30})/i
  );
  if (enMatch && enMatch[1]) {
    return enMatch[1].trim().replace(/\s+/g, ' ');
  }
  return fallbackLocation;
}

function formatSlugline(location, timeOfDay) {
  const loc = String(location || 'STORY LOCATION').trim();
  const isExterior = /(?:rừng|biển|cảng|sân ga|vườn|ngôi làng|đường|phố|núi|sông|forest|clearing|harbor|harbour|village|garden|bridge|beach|street|road|mountain|river|courtyard|cliff)/i.test(loc);
  const prefix = isExterior ? 'EXT.' : 'INT.';
  const cleanLoc = loc.toUpperCase().replace(/\s+/g, ' ');
  return `${prefix} ${cleanLoc} - ${timeOfDay || 'DAY'}`;
}

function parseJsonSourceToNormalized(rawObj, fallbackTitle, fallbackAuthor, fallbackLanguage) {
  const title = rawObj.title || fallbackTitle || 'Untitled Work';
  const author = rawObj.author || fallbackAuthor || 'Unknown Author';
  const language = rawObj.language || fallbackLanguage || 'vi';

  if (Array.isArray(rawObj.chapters) && rawObj.chapters.length > 0) {
    const blocks = [];
    for (let ci = 0; ci < rawObj.chapters.length; ci += 1) {
      const ch = rawObj.chapters[ci];
      const chTitle = String(ch?.title || `Chapter ${ci + 1}`).trim();
      blocks.push(`# ${chTitle}`);
      if (Array.isArray(ch?.paragraphs)) {
        for (const p of ch.paragraphs) {
          const clean = normalizeText(p);
          if (clean) blocks.push(clean);
        }
      } else if (typeof ch?.text === 'string') {
        const clean = normalizeText(ch.text);
        if (clean) blocks.push(clean);
      }
    }
    return { title, author, language, normalizedText: normalizeText(blocks.join('\n\n')) };
  }

  const rawText = typeof rawObj.text === 'string'
    ? rawObj.text
    : (typeof rawObj.content === 'string' ? rawObj.content : '');
  return { title, author, language, normalizedText: normalizeText(rawText) };
}

/**
 * Splits normalized UTF-8 text into deterministic chapters and paragraph SourceSpans
 * preserving EXACT char_start / char_end offsets into `normalizedText`.
 */
function parseChaptersAndSpans(normalizedText, defaultChapterTitle) {
  const spans = [];
  const blockRe = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g;
  let chapterIndex = 0;
  let chapterTitle = defaultChapterTitle || 'Chapter 1';
  let paragraphIndex = 0;
  let match;

  while ((match = blockRe.exec(normalizedText)) !== null) {
    const rawBlock = match[0];
    const leadWs = rawBlock.length - rawBlock.trimStart().length;
    const trimmed = rawBlock.trim();
    if (!trimmed) continue;

    const charStart = match.index + leadWs;
    const charEnd = charStart + trimmed.length;

    const lines = trimmed.split('\n');
    const firstLine = lines[0].trim();
    const headingMatch = firstLine.match(CHAPTER_HEADING_RE);

    if (headingMatch && lines.length === 1) {
      chapterIndex += 1;
      chapterTitle = (headingMatch[1] || firstLine.replace(/^#+\s*/, '')).trim() || `Chapter ${chapterIndex}`;
      paragraphIndex = 0;
      continue;
    }

    if (headingMatch && lines.length > 1) {
      chapterIndex += 1;
      chapterTitle = (headingMatch[1] || firstLine.replace(/^#+\s*/, '')).trim() || `Chapter ${chapterIndex}`;
      paragraphIndex = 0;
      const bodyOffsetInTrimmed = trimmed.indexOf('\n') + 1;
      const bodyRaw = trimmed.slice(bodyOffsetInTrimmed);
      const bodyLeadWs = bodyRaw.length - bodyRaw.trimStart().length;
      const bodyText = bodyRaw.trim();
      if (bodyText) {
        paragraphIndex += 1;
        const bodyStart = charStart + bodyOffsetInTrimmed + bodyLeadWs;
        const bodyEnd = bodyStart + bodyText.length;
        spans.push({
          span_id: `sp_ch${String(chapterIndex).padStart(2, '0')}_p${String(paragraphIndex).padStart(3, '0')}`,
          chapter_index: chapterIndex,
          chapter_title: chapterTitle,
          paragraph_index: paragraphIndex,
          char_start: bodyStart,
          char_end: bodyEnd,
          text: bodyText,
          text_sha256: sha256Utf8(bodyText),
        });
      }
      continue;
    }

    if (chapterIndex === 0) {
      chapterIndex = 1;
      chapterTitle = defaultChapterTitle || 'Chapter 1';
      paragraphIndex = 0;
    }
    paragraphIndex += 1;
    spans.push({
      span_id: `sp_ch${String(chapterIndex).padStart(2, '0')}_p${String(paragraphIndex).padStart(3, '0')}`,
      chapter_index: chapterIndex,
      chapter_title: chapterTitle,
      paragraph_index: paragraphIndex,
      char_start: charStart,
      char_end: charEnd,
      text: trimmed,
      text_sha256: sha256Utf8(trimmed),
    });
  }

  return {
    chapterCount: Math.max(1, chapterIndex),
    spans,
  };
}

/**
 * 1. Import TXT / MD / JSON source narrative into SourceWork + SourceRevision + deterministic SourceSpans.
 * FAILS CLOSED if rightsStatus is UNKNOWN, REVOKED, or outside ALLOWED_SOURCE_RIGHTS_STATUSES!
 */
export function importSourceWork({
  filePath = null,
  text = null,
  title = null,
  author = null,
  language = 'vi',
  rightsStatus = 'APPROVED_ORIGINAL',
  rightsEvidence = null,
  sourceWorkId = null,
  revisionNumber = 1,
  createdAt = null,
} = {}) {
  const normalizedRights = String(rightsStatus || 'UNKNOWN').trim().toUpperCase();
  if (!ALLOWED_SOURCE_RIGHTS_STATUSES.includes(normalizedRights)) {
    const code = normalizedRights === 'REVOKED' ? 'SOURCE_RIGHTS_REVOKED' : 'SOURCE_RIGHTS_BLOCKED';
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code,
      rights_status: normalizedRights,
      reason: `Source work rights_status="${normalizedRights}" is not authorized for adaptation (allowed: ${ALLOWED_SOURCE_RIGHTS_STATUSES.join(', ')})`,
      source_work: null,
      source_revision: null,
      source_spans: [],
    };
  }

  let rawContent = null;
  let format = 'txt';
  let sourceLocator = null;
  let resolvedTitle = title;
  let resolvedAuthor = author || 'Original Author';
  let resolvedLanguage = language || 'vi';

  if (filePath) {
    const absPath = path.resolve(String(filePath));
    if (!fs.existsSync(absPath)) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'SOURCE_FILE_NOT_FOUND',
        reason: `Source work file not found: ${path.basename(absPath)}`,
        source_work: null,
        source_revision: null,
        source_spans: [],
      };
    }
    const ext = path.extname(absPath).toLowerCase();
    if (ext === '.md' || ext === '.markdown') format = 'md';
    else if (ext === '.json') format = 'json';
    else format = 'txt';
    rawContent = fs.readFileSync(absPath, 'utf8');
    sourceLocator = path.basename(absPath);
    if (!resolvedTitle) {
      resolvedTitle = path.basename(absPath, ext) || 'Untitled Work';
    }
  } else if (text !== null && text !== undefined) {
    if (typeof text === 'object') {
      format = 'json';
      rawContent = JSON.stringify(text);
    } else {
      rawContent = String(text);
      const trimmedProbe = rawContent.trim();
      if (trimmedProbe.startsWith('{') && trimmedProbe.endsWith('}')) {
        try {
          JSON.parse(trimmedProbe);
          format = 'json';
        } catch {
          format = /^#{1,3}\s+/m.test(trimmedProbe) ? 'md' : 'txt';
        }
      } else if (/^#{1,3}\s+/m.test(trimmedProbe)) {
        format = 'md';
      } else {
        format = 'txt';
      }
    }
  } else {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'SOURCE_INPUT_MISSING',
      reason: 'Either filePath or text must be provided to importSourceWork()',
      source_work: null,
      source_revision: null,
      source_spans: [],
    };
  }

  let normalizedText;
  if (format === 'json') {
    let parsedJson;
    try {
      parsedJson = JSON.parse(String(rawContent).replace(/^\uFEFF/, ''));
    } catch (e) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'SOURCE_JSON_PARSE_ERROR',
        reason: `Invalid JSON source work: ${e.message}`,
        source_work: null,
        source_revision: null,
        source_spans: [],
      };
    }
    const fromJson = parseJsonSourceToNormalized(parsedJson, resolvedTitle, resolvedAuthor, resolvedLanguage);
    resolvedTitle = fromJson.title;
    resolvedAuthor = fromJson.author;
    resolvedLanguage = fromJson.language;
    normalizedText = fromJson.normalizedText;
  } else {
    normalizedText = normalizeText(rawContent);
  }

  if (!normalizedText) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'EMPTY_SOURCE_TEXT',
      reason: 'Normalized source text is empty',
      source_work: null,
      source_revision: null,
      source_spans: [],
    };
  }

  resolvedTitle = String(resolvedTitle || 'Untitled Work').trim();
  resolvedAuthor = String(resolvedAuthor || 'Original Author').trim();
  const revNum = Number.isInteger(revisionNumber) && revisionNumber >= 1 ? revisionNumber : 1;
  const nowIso = createdAt || new Date().toISOString();

  const { chapterCount, spans } = parseChaptersAndSpans(normalizedText, resolvedTitle);
  if (spans.length === 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'NO_SOURCE_SPANS_EXTRACTED',
      reason: 'Source text contains only headings with zero narrative paragraph spans',
      source_work: null,
      source_revision: null,
      source_spans: [],
    };
  }

  const contentSha256 = sha256Utf8(normalizedText);
  const resolvedWorkId = sourceWorkId
    ? String(sourceWorkId).trim()
    : `sw_${slugifyId(resolvedTitle, 'work')}_${contentSha256.slice(0, 8)}`;
  const revisionId = `rev_${resolvedWorkId}_r${revNum}_${contentSha256.slice(0, 12)}`;

  const bundle = {
    schema_version: '1.0.0',
    contract_type: 'source_work',
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    source_work: {
      source_work_id: resolvedWorkId,
      title: resolvedTitle,
      author: resolvedAuthor,
      language: String(resolvedLanguage || 'vi'),
      format,
      rights_status: normalizedRights,
      rights_evidence: rightsEvidence ? String(rightsEvidence) : null,
      source_locator: sourceLocator,
      created_at: nowIso,
    },
    source_revision: {
      revision_id: revisionId,
      source_work_id: resolvedWorkId,
      revision_number: revNum,
      content_sha256: contentSha256,
      normalized_byte_size: Buffer.byteLength(normalizedText, 'utf8'),
      char_count: normalizedText.length,
      chapter_count: chapterCount,
      span_count: spans.length,
      created_at: nowIso,
    },
    source_spans: spans,
  };

  const validation = validateV31Contract('adaptation-v1', bundle);
  if (!validation.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'ADAPTATION_CONTRACT_INVALID',
      reason: validation.errors.join('; '),
      errors: validation.errors,
      source_work: null,
      source_revision: null,
      source_spans: [],
    };
  }

  return bundle;
}

function buildCharacterRegistry(sourceSpans, characterHints = []) {
  const byId = new Map();

  const registerChar = (canonicalName, aliases = [], role = 'supporting', explicitId = null) => {
    const cleanName = String(canonicalName || '').trim();
    if (!cleanName) return null;
    const cid = explicitId ? String(explicitId).trim() : `char_${slugifyId(cleanName, 'character')}`;
    if (!byId.has(cid)) {
      byId.set(cid, {
        character_id: cid,
        canonical_name: cleanName,
        aliases: new Set((Array.isArray(aliases) ? aliases : []).map((a) => String(a).trim()).filter((a) => a && a !== cleanName)),
        role: ['protagonist', 'supporting', 'antagonist', 'mentioned'].includes(role) ? role : 'supporting',
        explicit_role: Boolean(role && role !== 'supporting'),
        mention_span_ids: [],
      });
    } else {
      const existing = byId.get(cid);
      for (const a of Array.isArray(aliases) ? aliases : []) {
        const cleanA = String(a || '').trim();
        if (cleanA && cleanA !== existing.canonical_name) existing.aliases.add(cleanA);
      }
    }
    return byId.get(cid);
  };

  for (const hint of Array.isArray(characterHints) ? characterHints : []) {
    if (typeof hint === 'string') {
      registerChar(hint);
    } else if (hint && typeof hint === 'object') {
      registerChar(
        hint.canonical_name || hint.name,
        hint.aliases || [],
        hint.role || 'supporting',
        hint.character_id || null
      );
    }
  }

  // Deterministic heuristic extraction from dialogue speakers & recurring proper names
  const candidateCounts = new Map();
  for (const span of sourceSpans) {
    const text = String(span.text || '');
    const dMatch = text.match(DIALOGUE_VERB_RE);
    if (dMatch && dMatch[1]) {
      const name = dMatch[1].trim();
      if (!STOP_NAMES.has(name.toLowerCase())) {
        candidateCounts.set(name, (candidateCounts.get(name) || 0) + 3);
      }
    }
    const cMatch = text.match(COLON_SPEAKER_RE);
    if (cMatch && cMatch[1] && cMatch[1].length <= 24) {
      const name = cMatch[1].trim();
      if (!STOP_NAMES.has(name.toLowerCase())) {
        candidateCounts.set(name, (candidateCounts.get(name) || 0) + 3);
      }
    }
    // Mid-sentence capitalized words (Vietnamese/Latin proper names)
    const midCapRe = /(?<=[\s,;:\-(])[A-ZÀ-Ỹ][\p{Ll}'-]{2,18}(?:\s+[A-ZÀ-Ỹ][\p{Ll}'-]{2,18})?/gu;
    let m;
    while ((m = midCapRe.exec(text)) !== null) {
      const cand = m[0].trim();
      if (!STOP_NAMES.has(cand.toLowerCase())) {
        candidateCounts.set(cand, (candidateCounts.get(cand) || 0) + 1);
      }
    }
  }

  for (const [name, score] of candidateCounts.entries()) {
    if (score < 2) continue;
    // Skip if already an alias or canonical name of a hinted character
    const lower = name.toLowerCase();
    let matched = false;
    for (const ch of byId.values()) {
      if (ch.canonical_name.toLowerCase() === lower || Array.from(ch.aliases).some((a) => a.toLowerCase() === lower)) {
        matched = true;
        break;
      }
    }
    if (!matched) {
      registerChar(name);
    }
  }

  // Scan all spans for exact mentions (canonical name + aliases)
  for (const ch of byId.values()) {
    const terms = [ch.canonical_name, ...Array.from(ch.aliases)].filter(Boolean);
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${terms.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}_])`, 'iu');
    for (const span of sourceSpans) {
      if (pattern.test(span.text)) {
        ch.mention_span_ids.push(span.span_id);
      }
    }
  }

  const list = Array.from(byId.values()).sort((a, b) => b.mention_span_ids.length - a.mention_span_ids.length || a.character_id.localeCompare(b.character_id));
  if (list.length > 0 && !list.some((c) => c.role === 'protagonist')) {
    list[0].role = 'protagonist';
  }

  return list.map((c) => ({
    character_id: c.character_id,
    canonical_name: c.canonical_name,
    aliases: Array.from(c.aliases).sort(),
    role: c.role,
    first_appearance_span_id: c.mention_span_ids[0] || null,
    mention_span_ids: c.mention_span_ids,
  }));
}

function findCharacterByName(characters, rawName) {
  const norm = String(rawName || '').trim().toLowerCase();
  if (!norm) return null;
  for (const ch of characters) {
    if (ch.canonical_name.toLowerCase() === norm) return ch;
    if (ch.aliases.some((a) => a.toLowerCase() === norm)) return ch;
  }
  return null;
}

/**
 * 2. Deterministically analyzes SourceSpans into a StoryGraph with characters/aliases,
 * dialogue/action/revelation assertions, chronological StoryEvents, character-vs-audience
 * KnowledgeFacts, and 100% span coverage diagnostics.
 */
export function analyzeStoryGraph({
  sourceRevision = null,
  sourceSpans = null,
  source_revision = null,
  source_spans = null,
  sourceWork = null,
  characterHints = [],
  eventHints = [],
  knowledgeHints = [],
} = {}) {
  const rev = sourceRevision || source_revision;
  const spans = Array.isArray(sourceSpans) ? sourceSpans : (Array.isArray(source_spans) ? source_spans : []);

  if (!rev || !rev.revision_id || !rev.content_sha256 || spans.length === 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'INVALID_STORY_ANALYSIS_INPUT',
      reason: 'analyzeStoryGraph requires a valid sourceRevision and non-empty sourceSpans array',
    };
  }

  const sourceWorkId = rev.source_work_id || sourceWork?.source_work_id || 'sw_unknown';
  const characters = buildCharacterRegistry(spans, characterHints);
  const spanById = new Map(spans.map((s) => [s.span_id, s]));

  // Map span_id -> characters present
  const spanCharactersMap = new Map();
  for (const sp of spans) {
    const present = characters
      .filter((c) => c.mention_span_ids.includes(sp.span_id))
      .map((c) => c.character_id);
    spanCharactersMap.set(sp.span_id, present);
  }

  // Extract assertions per span in chronological story order
  const assertions = [];
  let assertionSeq = 0;
  let lastLocation = 'STORY LOCATION';

  const spanLocationMap = new Map();
  const spanTimeMap = new Map();
  const revelationSpans = [];

  for (let idx = 0; idx < spans.length; idx += 1) {
    const sp = spans[idx];
    const storyOrder = idx + 1;
    const text = sp.text;
    const presentChars = spanCharactersMap.get(sp.span_id) || [];

    const detectedLoc = detectLocation(text, lastLocation);
    lastLocation = detectedLoc;
    spanLocationMap.set(sp.span_id, detectedLoc);
    spanTimeMap.set(sp.span_id, detectTimeOfDay(text));

    // Dialogue extraction
    let foundDialogue = false;
    const dMatch = text.match(DIALOGUE_VERB_RE);
    if (dMatch) {
      foundDialogue = true;
      const speakerObj = findCharacterByName(characters, dMatch[1]);
      assertionSeq += 1;
      assertions.push({
        assertion_id: `asrt_${String(assertionSeq).padStart(4, '0')}`,
        assertion_type: 'dialogue',
        subject_character_id: speakerObj ? speakerObj.character_id : (presentChars[0] || null),
        speaker_name: speakerObj ? speakerObj.canonical_name : dMatch[1].trim(),
        dialogue_text: dMatch[2].trim(),
        summary: `${speakerObj ? speakerObj.canonical_name : dMatch[1].trim()}: "${dMatch[2].trim()}"`,
        source_span_id: sp.span_id,
        story_time_order: storyOrder,
      });
    } else {
      const cMatch = text.match(COLON_SPEAKER_RE);
      if (cMatch) {
        foundDialogue = true;
        const speakerObj = findCharacterByName(characters, cMatch[1]);
        assertionSeq += 1;
        assertions.push({
          assertion_id: `asrt_${String(assertionSeq).padStart(4, '0')}`,
          assertion_type: 'dialogue',
          subject_character_id: speakerObj ? speakerObj.character_id : (presentChars[0] || null),
          speaker_name: speakerObj ? speakerObj.canonical_name : cMatch[1].trim(),
          dialogue_text: cMatch[2].trim(),
          summary: `${speakerObj ? speakerObj.canonical_name : cMatch[1].trim()}: "${cMatch[2].trim()}"`,
          source_span_id: sp.span_id,
          story_time_order: storyOrder,
        });
      } else {
        const quotes = Array.from(text.matchAll(QUOTE_RE));
        for (const q of quotes) {
          const line = String(q[1] || '').trim();
          if (!line) continue;
          foundDialogue = true;
          const fallbackSpeaker = presentChars.length > 0
            ? characters.find((c) => c.character_id === presentChars[0])
            : null;
          assertionSeq += 1;
          assertions.push({
            assertion_id: `asrt_${String(assertionSeq).padStart(4, '0')}`,
            assertion_type: 'dialogue',
            subject_character_id: fallbackSpeaker ? fallbackSpeaker.character_id : null,
            speaker_name: fallbackSpeaker ? fallbackSpeaker.canonical_name : 'NARRATOR',
            dialogue_text: line,
            summary: `${fallbackSpeaker ? fallbackSpeaker.canonical_name : 'NARRATOR'}: "${line}"`,
            source_span_id: sp.span_id,
            story_time_order: storyOrder,
          });
        }
      }
    }

    // Revelation cue check
    const isRevelation = REVELATION_CUE_RE.test(text);
    if (isRevelation) {
      revelationSpans.push({ span: sp, storyOrder, presentChars });
      assertionSeq += 1;
      assertions.push({
        assertion_id: `asrt_${String(assertionSeq).padStart(4, '0')}`,
        assertion_type: 'revelation',
        subject_character_id: presentChars[0] || null,
        speaker_name: null,
        dialogue_text: null,
        summary: text.slice(0, 180),
        source_span_id: sp.span_id,
        story_time_order: storyOrder,
      });
    }

    // Action / setting beat assertion so every span has at least one structural assertion
    if (!foundDialogue || !isRevelation) {
      assertionSeq += 1;
      assertions.push({
        assertion_id: `asrt_${String(assertionSeq).padStart(4, '0')}`,
        assertion_type: sp.paragraph_index === 1 ? 'setting' : 'action',
        subject_character_id: presentChars[0] || null,
        speaker_name: null,
        dialogue_text: null,
        summary: text.slice(0, 180),
        source_span_id: sp.span_id,
        story_time_order: storyOrder,
      });
    }
  }

  // Build StoryEvents (honoring eventHints if provided, and ensuring uncovered spans are deterministically mapped)
  const events = [];
  const coveredSpanSet = new Set();

  if (Array.isArray(eventHints) && eventHints.length > 0) {
    for (let i = 0; i < eventHints.length; i += 1) {
      const eh = eventHints[i];
      const spIds = (Array.isArray(eh.source_span_ids) ? eh.source_span_ids : []).filter((id) => spanById.has(id));
      if (spIds.length === 0) continue;
      for (const sid of spIds) coveredSpanSet.add(sid);
      const firstSp = spanById.get(spIds[0]);
      const charIds = Array.isArray(eh.character_ids)
        ? eh.character_ids
        : Array.from(new Set(spIds.flatMap((sid) => spanCharactersMap.get(sid) || [])));
      events.push({
        event_id: eh.event_id || `ev_${String(i + 1).padStart(3, '0')}`,
        title: String(eh.title || `Beat ${i + 1}: ${firstSp.chapter_title}`).trim(),
        summary: String(eh.summary || firstSp.text.slice(0, 200)).trim(),
        story_time_order: Number.isInteger(eh.story_time_order) && eh.story_time_order >= 1 ? eh.story_time_order : i + 1,
        chapter_index: firstSp.chapter_index,
        location: eh.location || spanLocationMap.get(spIds[0]) || 'STORY LOCATION',
        time_of_day: eh.time_of_day || spanTimeMap.get(spIds[0]) || 'DAY',
        character_ids: charIds,
        source_span_ids: spIds,
        mandatory_beat: eh.mandatory_beat !== undefined ? Boolean(eh.mandatory_beat) : true,
        beat_weight: Number.isFinite(eh.beat_weight) && eh.beat_weight > 0 ? eh.beat_weight : spIds.length,
      });
    }
  }

  // Auto-generate deterministic events for all remaining spans (100% span coverage by default)
  let nextEventNum = events.length + 1;
  for (let idx = 0; idx < spans.length; idx += 1) {
    const sp = spans[idx];
    if (coveredSpanSet.has(sp.span_id)) continue;
    coveredSpanSet.add(sp.span_id);
    const presentChars = spanCharactersMap.get(sp.span_id) || [];
    const isChapterOpening = sp.paragraph_index === 1;
    const isFinalSpan = idx === spans.length - 1;
    const isRevelation = REVELATION_CUE_RE.test(sp.text);
    const hasHighTensionDialogue = /[!?]/.test(sp.text) && QUOTE_RE.test(sp.text);
    QUOTE_RE.lastIndex = 0;

    const firstSentence = sp.text.split(/(?<=[.!?])\s+/)[0] || sp.text;
    const cleanTitle = firstSentence.slice(0, 72).trim();

    events.push({
      event_id: `ev_${String(nextEventNum).padStart(3, '0')}`,
      title: cleanTitle.length >= 4 ? cleanTitle : `${sp.chapter_title} Beat ${sp.paragraph_index}`,
      summary: sp.text.slice(0, 240),
      story_time_order: idx + 1,
      chapter_index: sp.chapter_index,
      location: spanLocationMap.get(sp.span_id) || 'STORY LOCATION',
      time_of_day: spanTimeMap.get(sp.span_id) || 'DAY',
      character_ids: presentChars,
      source_span_ids: [sp.span_id],
      mandatory_beat: Boolean(isChapterOpening || isFinalSpan || isRevelation || hasHighTensionDialogue),
      beat_weight: Number(Math.max(1, sp.text.length / 120).toFixed(2)),
    });
    nextEventNum += 1;
  }

  events.sort((a, b) => a.story_time_order - b.story_time_order || a.event_id.localeCompare(b.event_id));
  const eventBySpanId = new Map();
  for (const ev of events) {
    for (const sid of ev.source_span_ids) {
      if (!eventBySpanId.has(sid)) eventBySpanId.set(sid, ev);
    }
  }

  // Build KnowledgeFacts separating character_knowledge_at_story_time vs audience_knowledge_at_screen_order
  const knowledgeFacts = [];
  if (Array.isArray(knowledgeHints) && knowledgeHints.length > 0) {
    for (let i = 0; i < knowledgeHints.length; i += 1) {
      const kh = knowledgeHints[i];
      const sid = kh.source_span_id || spans[0].span_id;
      const ev = eventBySpanId.get(sid) || events[0];
      knowledgeFacts.push({
        fact_id: kh.fact_id || `fact_${String(i + 1).padStart(3, '0')}`,
        fact_summary: String(kh.fact_summary || ev.summary).trim(),
        source_span_id: sid,
        story_time_order: Number.isInteger(kh.story_time_order) ? kh.story_time_order : ev.story_time_order,
        character_knowledge_at_story_time: Array.isArray(kh.character_knowledge_at_story_time)
          ? kh.character_knowledge_at_story_time
          : characters.map((c) => ({
              character_id: c.character_id,
              knows: (spanCharactersMap.get(sid) || []).includes(c.character_id),
              learned_at_story_time_order: (spanCharactersMap.get(sid) || []).includes(c.character_id) ? ev.story_time_order : null,
              source_span_id: (spanCharactersMap.get(sid) || []).includes(c.character_id) ? sid : null,
            })),
        audience_knowledge_at_screen_order: kh.audience_knowledge_at_screen_order || {
          revealed_at_screen_order: ev.story_time_order,
          disclosure_mode: 'synced',
          reveal_event_id: ev.event_id,
        },
      });
    }
  } else {
    const factSources = revelationSpans.length > 0
      ? revelationSpans
      : [{ span: spans[Math.min(1, spans.length - 1)], storyOrder: Math.min(2, spans.length), presentChars: spanCharactersMap.get(spans[Math.min(1, spans.length - 1)].span_id) || [] }];

    for (let i = 0; i < factSources.length; i += 1) {
      const src = factSources[i];
      const ev = eventBySpanId.get(src.span.span_id) || events[0];
      const presentSet = new Set(src.presentChars);
      const charKnowledge = characters.map((c) => {
        const knowsAtOrigin = presentSet.has(c.character_id);
        return {
          character_id: c.character_id,
          knows: knowsAtOrigin,
          learned_at_story_time_order: knowsAtOrigin ? src.storyOrder : null,
          source_span_id: knowsAtOrigin ? src.span.span_id : null,
        };
      });
      const hasUnawareCharacter = charKnowledge.some((ck) => !ck.knows);
      const explicitUnbeknownst = /(?:không hề biết|khong he biet|che giấu|che giau|unbeknownst|secret|hidden)/i.test(src.span.text);
      const disclosureMode = hasUnawareCharacter || explicitUnbeknownst ? 'dramatic_irony' : 'synced';

      knowledgeFacts.push({
        fact_id: `fact_${String(i + 1).padStart(3, '0')}`,
        fact_summary: src.span.text.slice(0, 200),
        source_span_id: src.span.span_id,
        story_time_order: src.storyOrder,
        character_knowledge_at_story_time: charKnowledge,
        audience_knowledge_at_screen_order: {
          revealed_at_screen_order: ev.story_time_order,
          disclosure_mode: disclosureMode,
          reveal_event_id: ev.event_id,
        },
      });
    }
  }

  const coveredSpanIds = spans.filter((s) => coveredSpanSet.has(s.span_id)).map((s) => s.span_id);
  const uncoveredSpanIds = spans.filter((s) => !coveredSpanSet.has(s.span_id)).map((s) => s.span_id);
  const sourceCoveragePct = Number(((coveredSpanIds.length / spans.length) * 100).toFixed(2));
  const spanDigests = spans.map((s) => ({ span_id: s.span_id, text_sha256: s.text_sha256 }));

  const graphBody = {
    schema_version: '1.0.0',
    contract_type: 'story_graph',
    story_graph_id: `sg_${sourceWorkId}_${rev.content_sha256.slice(0, 10)}`,
    source_work_id: sourceWorkId,
    source_revision_id: rev.revision_id,
    source_content_sha256: rev.content_sha256,
    characters,
    assertions,
    events,
    knowledge_facts: knowledgeFacts,
    covered_span_ids: coveredSpanIds,
    uncovered_span_ids: uncoveredSpanIds,
    source_coverage_pct: sourceCoveragePct,
    span_digests: spanDigests,
  };

  const graph = {
    ...graphBody,
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    graph_hash: computeCanonicalSha256(graphBody),
  };

  const validation = validateV31Contract('adaptation-v1', graph);
  if (!validation.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'STORY_GRAPH_CONTRACT_INVALID',
      reason: validation.errors.join('; '),
      errors: validation.errors,
    };
  }

  return graph;
}

function buildActBreaksForEvents(episodeEvents) {
  const n = episodeEvents.length;
  if (n <= 2) {
    return [
      { act_id: 'act_1', title: 'Act 1 — Setup & Turn', event_ids: episodeEvents.map((e) => e.event_id) },
    ];
  }
  const c1 = Math.max(1, Math.floor(n / 3));
  const c2 = Math.max(c1 + 1, Math.floor((2 * n) / 3));
  const acts = [
    { act_id: 'act_1', title: 'Act 1 — Setup', event_ids: episodeEvents.slice(0, c1).map((e) => e.event_id) },
    { act_id: 'act_2', title: 'Act 2 — Escalation', event_ids: episodeEvents.slice(c1, c2).map((e) => e.event_id) },
    { act_id: 'act_3', title: 'Act 3 — Climax & Resolution', event_ids: episodeEvents.slice(c2).map((e) => e.event_id) },
  ];
  return acts.filter((a) => a.event_ids.length > 0);
}

/**
 * 3. Plans multi-episode SeasonPlan / EpisodePlans & enforces CLOSE | BALANCED | FREE fidelity rules.
 * In CLOSE mode, any unapproved CUT targeting a mandatory story beat fails closed (`ok: false`, `verdict: 'BLOCKED'`).
 */
export function planAdaptation({
  storyGraph = null,
  fidelityMode = 'BALANCED',
  targetEpisodes = 3,
  targetEpisodeDurationSec = 180,
  decisions = [],
} = {}) {
  const mode = String(fidelityMode || 'BALANCED').trim().toUpperCase();
  if (!FIDELITY_MODES.includes(mode)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'INVALID_FIDELITY_MODE',
      reason: `Unsupported fidelityMode="${fidelityMode}" (allowed: ${FIDELITY_MODES.join(', ')})`,
    };
  }

  if (!storyGraph || !Array.isArray(storyGraph.events) || storyGraph.events.length === 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'INVALID_STORY_GRAPH',
      reason: 'planAdaptation requires a valid storyGraph with non-empty events',
    };
  }

  const eventsById = new Map(storyGraph.events.map((e) => [e.event_id, e]));
  const eventsBySpanId = new Map();
  for (const ev of storyGraph.events) {
    for (const sid of ev.source_span_ids) {
      if (!eventsBySpanId.has(sid)) eventsBySpanId.set(sid, []);
      eventsBySpanId.get(sid).push(ev);
    }
  }

  const blockedReasons = [];
  const unapprovedMandatoryCuts = [];
  const normalizedDecisions = [];
  const cutEventIds = new Set();
  const reorderedEventIds = [];
  const bridgeDecisions = [];

  for (let i = 0; i < (Array.isArray(decisions) ? decisions.length : 0); i += 1) {
    const raw = decisions[i] || {};
    const action = String(raw.action || 'KEEP').trim().toUpperCase();
    const decisionId = String(raw.decision_id || `dec_${String(i + 1).padStart(3, '0')}`).trim();
    const approvalStatus = String(raw.approval_status || 'DRAFT').trim().toUpperCase();
    const rationale = String(raw.rationale || '').trim() || `Deterministic ${action} adaptation decision`;
    const sourceSpanIds = Array.isArray(raw.source_span_ids) ? raw.source_span_ids.map(String) : [];

    // Resolve targeted events from explicit target_event_ids OR source_span_ids
    const targetEventSet = new Set(Array.isArray(raw.target_event_ids) ? raw.target_event_ids.map(String) : []);
    for (const sid of sourceSpanIds) {
      for (const ev of eventsBySpanId.get(sid) || []) {
        targetEventSet.add(ev.event_id);
      }
    }
    const targetEventIds = Array.from(targetEventSet);

    if (!ADAPTATION_ACTIONS.includes(action)) {
      blockedReasons.push(`INVALID_ADAPTATION_ACTION:${decisionId}:${action}`);
      continue;
    }

    const normDec = {
      decision_id: decisionId,
      action,
      source_span_ids: sourceSpanIds.length > 0
        ? sourceSpanIds
        : Array.from(new Set(targetEventIds.flatMap((eid) => eventsById.get(eid)?.source_span_ids || []))),
      target_event_ids: targetEventIds,
      rationale,
      approval_status: ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'].includes(approvalStatus) ? approvalStatus : 'DRAFT',
      approved_by: raw.approved_by ? String(raw.approved_by) : null,
    };
    normalizedDecisions.push(normDec);

    if (action === 'CUT') {
      if (normDec.approval_status === 'REJECTED') continue;
      for (const eid of targetEventIds) {
        const ev = eventsById.get(eid);
        if (!ev) continue;
        if (ev.mandatory_beat) {
          if (mode === 'CLOSE' && normDec.approval_status !== 'APPROVED') {
            unapprovedMandatoryCuts.push(eid);
            blockedReasons.push(`CLOSE_MODE_FORBIDS_UNAPPROVED_MANDATORY_CUT:${eid}:${decisionId}`);
          } else {
            cutEventIds.add(eid);
          }
        } else {
          cutEventIds.add(eid);
        }
      }
    } else if (action === 'REORDER' && normDec.approval_status !== 'REJECTED') {
      for (const eid of targetEventIds) {
        if (eventsById.has(eid) && !reorderedEventIds.includes(eid)) {
          reorderedEventIds.push(eid);
        }
      }
    } else if (action === 'ADD_BRIDGE' && normDec.approval_status !== 'REJECTED') {
      bridgeDecisions.push(normDec);
    }
  }

  // Ensure remaining active events (never allow cutting 100% of events!)
  const remainingEvents = storyGraph.events.filter((e) => !cutEventIds.has(e.event_id));
  if (remainingEvents.length === 0) {
    blockedReasons.push('ADAPTATION_CANNOT_CUT_ALL_EVENTS');
  }
  const activeEvents = remainingEvents.length > 0 ? remainingEvents : [...storyGraph.events];

  // Auto-record default KEEP decisions for active events not explicitly named by caller decisions
  const explicitlyCoveredEvents = new Set(normalizedDecisions.flatMap((d) => d.target_event_ids));
  let keepSeq = normalizedDecisions.length + 1;
  for (const ev of activeEvents) {
    if (!explicitlyCoveredEvents.has(ev.event_id)) {
      normalizedDecisions.push({
        decision_id: `dec_keep_${String(keepSeq).padStart(3, '0')}`,
        action: 'KEEP',
        source_span_ids: [...ev.source_span_ids],
        target_event_ids: [ev.event_id],
        rationale: ev.mandatory_beat
          ? 'Preserve mandatory narrative beat under fidelity policy'
          : 'Retain supporting narrative beat in episode flow',
        approval_status: 'APPROVED',
        approved_by: 'adaptation-planner',
      });
      keepSeq += 1;
    }
  }

  // Screen order: move explicitly REORDER-ed events ahead (or in declared order) while keeping story_time_order intact
  const screenOrderedEvents = [...activeEvents];
  if (reorderedEventIds.length > 0) {
    const reorderSet = new Set(reorderedEventIds);
    const front = reorderedEventIds.map((id) => activeEvents.find((e) => e.event_id === id)).filter(Boolean);
    const rest = activeEvents.filter((e) => !reorderSet.has(e.event_id));
    screenOrderedEvents.splice(0, screenOrderedEvents.length, ...front, ...rest);
  }

  // Partition events cleanly into multi-episode SeasonPlan
  const requestedEpisodes = Math.max(1, Math.floor(Number(targetEpisodes) || 1));
  const durationSec = Number(targetEpisodeDurationSec) > 0 ? Number(targetEpisodeDurationSec) : 180;
  const effectiveEpisodeCount = Math.min(requestedEpisodes, screenOrderedEvents.length);

  const episodePlans = [];
  for (let epIdx = 0; epIdx < effectiveEpisodeCount; epIdx += 1) {
    const startIdx = Math.floor((epIdx * screenOrderedEvents.length) / effectiveEpisodeCount);
    const endIdx = Math.floor(((epIdx + 1) * screenOrderedEvents.length) / effectiveEpisodeCount);
    const sliceScreen = screenOrderedEvents.slice(startIdx, Math.max(startIdx + 1, endIdx));
    const sliceStory = [...sliceScreen].sort((a, b) => a.story_time_order - b.story_time_order);

    const epNumber = epIdx + 1;
    const epId = `${storyGraph.source_work_id}_EP${String(epNumber).padStart(2, '0')}`;
    const spanIds = Array.from(new Set(sliceScreen.flatMap((e) => e.source_span_ids)));
    const mandatoryIds = sliceStory.filter((e) => e.mandatory_beat).map((e) => e.event_id);

    episodePlans.push({
      episode_number: epNumber,
      episode_id: epId,
      title: `Episode ${epNumber}: ${sliceScreen[0].title}`,
      target_duration_sec: durationSec,
      event_ids: sliceStory.map((e) => e.event_id),
      screen_order_event_ids: sliceScreen.map((e) => e.event_id),
      source_span_ids: spanIds,
      mandatory_event_ids: mandatoryIds,
      estimated_shot_count: Math.max(sliceScreen.length, Math.ceil(durationSec / 7.5)),
      act_breaks: buildActBreaksForEvents(sliceScreen),
    });
  }

  const seasonPlan = {
    season_plan_id: `sp_${storyGraph.source_work_id}_${mode.toLowerCase()}_${effectiveEpisodeCount}ep`,
    source_work_id: storyGraph.source_work_id,
    source_revision_id: storyGraph.source_revision_id,
    fidelity_mode: mode,
    target_episodes: effectiveEpisodeCount,
    target_episode_duration_sec: durationSec,
    episodes: episodePlans,
  };

  const fidelityOk = blockedReasons.length === 0;
  const fidelityAudit = {
    ok: fidelityOk,
    blocked_reasons: blockedReasons,
    unapproved_mandatory_cuts: unapprovedMandatoryCuts,
  };

  const briefBody = {
    schema_version: '1.0.0',
    contract_type: 'adaptation_brief',
    adaptation_brief_id: `ab_${storyGraph.source_work_id}_${mode.toLowerCase()}_${storyGraph.graph_hash.slice(0, 8)}`,
    source_work_id: storyGraph.source_work_id,
    source_revision_id: storyGraph.source_revision_id,
    story_graph_id: storyGraph.story_graph_id,
    story_graph_hash: storyGraph.graph_hash,
    fidelity_mode: mode,
    target_episodes: effectiveEpisodeCount,
    target_episode_duration_sec: durationSec,
    decisions: normalizedDecisions,
    season_plan: seasonPlan,
    episode_plans: episodePlans,
    fidelity_audit: fidelityAudit,
  };

  const brief = {
    ...briefBody,
    ok: fidelityOk,
    verdict: fidelityOk ? 'PASS' : 'BLOCKED',
    exit_code: fidelityOk ? EXIT_CODES.PASS : EXIT_CODES.BLOCKED,
    brief_hash: computeCanonicalSha256(briefBody),
  };

  const validation = validateV31Contract('adaptation-v1', brief);
  if (!validation.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'ADAPTATION_BRIEF_CONTRACT_INVALID',
      reason: validation.errors.join('; '),
      errors: validation.errors,
    };
  }

  return brief;
}

/**
 * 4. Compiles an approved AdaptationBrief + StoryGraph episode into standard Fountain screenplay text,
 * ScenePlans, EDL/Episode-ready ShotPlans, AdaptationBindings, and SourceCoverage diagnostics.
 */
export function compileScreenplayAndShots({
  adaptationPlan = null,
  storyGraph = null,
  sourceSpans = null,
  episodeNumber = 1,
  fps = { num: 24, den: 1 },
  defaultShotSec = 7.5,
} = {}) {
  if (!adaptationPlan || !storyGraph) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'MISSING_COMPILATION_INPUT',
      reason: 'compileScreenplayAndShots requires both adaptationPlan and storyGraph',
    };
  }

  if (adaptationPlan.ok === false || adaptationPlan.fidelity_audit?.ok === false) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'ADAPTATION_PLAN_BLOCKED',
      reason: 'Cannot compile screenplay from a BLOCKED adaptation plan (resolve fidelity violations first)',
      blocked_reasons: adaptationPlan.fidelity_audit?.blocked_reasons || [],
    };
  }

  const epList = Array.isArray(adaptationPlan.episode_plans)
    ? adaptationPlan.episode_plans
    : (Array.isArray(adaptationPlan.season_plan?.episodes) ? adaptationPlan.season_plan.episodes : []);
  const epPlan = epList.find((e) => e.episode_number === Number(episodeNumber));
  if (!epPlan) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'EPISODE_PLAN_NOT_FOUND',
      reason: `Episode ${episodeNumber} not found in adaptationPlan (${epList.length} episodes available)`,
    };
  }

  const fpsNum = Number.isInteger(fps?.num) && fps.num > 0 ? fps.num : 24;
  const fpsDen = Number.isInteger(fps?.den) && fps.den > 0 ? fps.den : 1;
  const shotSec = Number(defaultShotSec) > 0 ? Number(defaultShotSec) : 7.5;
  const baseShotFrames = Math.max(1, Math.round((shotSec * fpsNum) / fpsDen));

  const eventsById = new Map((storyGraph.events || []).map((e) => [e.event_id, e]));
  const charsById = new Map((storyGraph.characters || []).map((c) => [c.character_id, c]));
  const spanHashMap = new Map();
  for (const d of storyGraph.span_digests || []) {
    spanHashMap.set(d.span_id, d.text_sha256);
  }
  for (const sp of Array.isArray(sourceSpans) ? sourceSpans : []) {
    if (sp?.span_id && sp?.text_sha256) spanHashMap.set(sp.span_id, sp.text_sha256);
  }

  const assertionsBySpan = new Map();
  for (const asrt of storyGraph.assertions || []) {
    if (!assertionsBySpan.has(asrt.source_span_id)) assertionsBySpan.set(asrt.source_span_id, []);
    assertionsBySpan.get(asrt.source_span_id).push(asrt);
  }

  const decisionsByEvent = new Map();
  for (const dec of adaptationPlan.decisions || []) {
    for (const eid of dec.target_event_ids || []) {
      if (!decisionsByEvent.has(eid)) decisionsByEvent.set(eid, []);
      decisionsByEvent.get(eid).push(dec);
    }
  }

  const actByEvent = new Map();
  for (const act of epPlan.act_breaks || []) {
    for (const eid of act.event_ids || []) {
      actByEvent.set(eid, act.act_id);
    }
  }

  const scenePlans = [];
  const shotPlans = [];
  const adaptationBindings = [];
  const fountainLines = [
    `Title: ${epPlan.title}`,
    `Credit: Adapted from ${adaptationPlan.source_work_id} (${adaptationPlan.fidelity_mode} Mode)`,
    `Episode: ${epPlan.episode_id}`,
    `Source Revision: ${adaptationPlan.source_revision_id}`,
    '',
  ];

  let editOrder = 0;
  let totalFrames = 0;

  for (let scIdx = 0; scIdx < epPlan.screen_order_event_ids.length; scIdx += 1) {
    const eid = epPlan.screen_order_event_ids[scIdx];
    const ev = eventsById.get(eid);
    if (!ev) continue;

    const sceneNumber = scIdx + 1;
    const sceneId = `EP${String(epPlan.episode_number).padStart(2, '0')}_SC${String(sceneNumber).padStart(3, '0')}`;
    const actId = actByEvent.get(eid) || 'act_1';
    const location = ev.location || 'STORY LOCATION';
    const timeOfDay = ev.time_of_day || 'DAY';
    const slugline = formatSlugline(location, timeOfDay);

    const dialogueLines = [];
    for (const sid of ev.source_span_ids) {
      for (const asrt of assertionsBySpan.get(sid) || []) {
        if (asrt.assertion_type === 'dialogue' && asrt.dialogue_text) {
          dialogueLines.push({
            speaker: String(asrt.speaker_name || 'CHARACTER').trim().toUpperCase(),
            line: asrt.dialogue_text.trim(),
            source_span_id: sid,
          });
        }
      }
    }

    const evDecisions = decisionsByEvent.get(eid) || [];
    const primaryAction = evDecisions[0]?.action || 'KEEP';
    const bindingType =
      primaryAction === 'COMPRESS' ? 'COMPRESSED'
        : primaryAction === 'MERGE' ? 'MERGED'
          : primaryAction === 'REORDER' ? 'REORDERED'
            : primaryAction === 'ADD_BRIDGE' ? 'BRIDGE'
              : 'DIRECT';

    const spanHashes = ev.source_span_ids
      .map((sid) => ({ span_id: sid, text_sha256: spanHashMap.get(sid) || sha256Utf8(sid) }));

    // Fountain scene block
    fountainLines.push(slugline);
    fountainLines.push(`/* BINDING scene=${sceneId} event=${eid} spans=${ev.source_span_ids.join(',')} */`);
    fountainLines.push('');
    fountainLines.push(ev.summary);
    fountainLines.push('');
    for (const dl of dialogueLines) {
      fountainLines.push(dl.speaker);
      fountainLines.push(dl.line);
      fountainLines.push('');
    }

    const characterNames = (ev.character_ids || [])
      .map((cid) => charsById.get(cid)?.canonical_name || cid);

    // Emit 1 establishing/action shot + 1 dialogue coverage shot when dialogue is present
    const sceneShotDefs = [];
    if (dialogueLines.length === 0) {
      sceneShotDefs.push({
        kind: 'action',
        dialogueRequired: false,
        audioPolicy: 'ambience_only',
        speakers: [],
        dialogue: null,
        prompt: `${slugline}. ${ev.summary} Characters: ${characterNames.join(', ') || 'environment focus'}. Cinematic framing, natural ambience, no background music.`,
      });
    } else {
      sceneShotDefs.push({
        kind: 'establishing',
        dialogueRequired: false,
        audioPolicy: 'ambience_only',
        speakers: [],
        dialogue: null,
        prompt: `Establishing shot at ${location} (${timeOfDay}). ${ev.summary} Characters present: ${characterNames.join(', ') || 'cast'}. No background music.`,
      });
      for (const dl of dialogueLines) {
        sceneShotDefs.push({
          kind: 'dialogue',
          dialogueRequired: true,
          audioPolicy: 'dialogue',
          speakers: [dl.speaker.toLowerCase()],
          dialogue: dl.line,
          prompt: `Medium close-up on ${dl.speaker} at ${location} (${timeOfDay}), speaking: "${dl.line}". Clear dialogue audio only, no background music.`,
        });
      }
    }

    let sceneDurationSec = 0;
    for (let shIdx = 0; shIdx < sceneShotDefs.length; shIdx += 1) {
      editOrder += 1;
      const sDef = sceneShotDefs[shIdx];
      const shotId = `${sceneId}_SH${String(shIdx + 1).padStart(2, '0')}`;
      const durationFrames = baseShotFrames;
      const durationSec = Number(((durationFrames * fpsDen) / fpsNum).toFixed(4));
      totalFrames += durationFrames;
      sceneDurationSec += durationSec;

      shotPlans.push({
        shot_id: shotId,
        scene_id: sceneId,
        edit_order: editOrder,
        story_order: ev.story_time_order,
        fps_num: fpsNum,
        fps_den: fpsDen,
        source_in_frames: 0,
        source_out_frames: durationFrames,
        duration_frames: durationFrames,
        duration_sec: durationSec,
        dialogue_required: sDef.dialogueRequired,
        audio_policy: sDef.audioPolicy,
        expected_speakers: sDef.speakers,
        expected_dialogue: sDef.dialogue,
        expected_character_ids: [...(ev.character_ids || [])],
        visual_prompt_seed: sDef.prompt,
        source_span_ids: [...ev.source_span_ids],
        event_ids: [eid],
        status: 'FRESH',
      });

      adaptationBindings.push({
        binding_id: `bind_${shotId}`,
        episode_id: epPlan.episode_id,
        scene_id: sceneId,
        shot_id: shotId,
        event_ids: [eid],
        source_span_ids: [...ev.source_span_ids],
        source_span_hashes: spanHashes,
        decision_ids: evDecisions.map((d) => d.decision_id),
        binding_type: bindingType,
        status: 'FRESH',
      });
    }

    scenePlans.push({
      scene_id: sceneId,
      scene_number: sceneNumber,
      episode_id: epPlan.episode_id,
      act_id: actId,
      slugline,
      location,
      time_of_day: timeOfDay,
      screen_order: sceneNumber,
      story_time_order: ev.story_time_order,
      event_ids: [eid],
      source_span_ids: [...ev.source_span_ids],
      character_ids: [...(ev.character_ids || [])],
      dialogue_lines: dialogueLines,
      action_summary: ev.summary,
      estimated_duration_sec: Number(sceneDurationSec.toFixed(4)),
    });
  }

  // Coverage diagnostics for compiled episode pack
  const expectedSpans = Array.from(new Set(epPlan.source_span_ids || []));
  const coveredSpanSet = new Set(adaptationBindings.flatMap((b) => b.source_span_ids));
  const uncoveredSpanIds = expectedSpans.filter((sid) => !coveredSpanSet.has(sid));
  const coveredSpansCount = expectedSpans.length - uncoveredSpanIds.length;
  const spanCoveragePct = expectedSpans.length > 0
    ? Number(((coveredSpansCount / expectedSpans.length) * 100).toFixed(2))
    : 100;

  const mandatoryIds = Array.from(new Set(epPlan.mandatory_event_ids || []));
  const coveredEventSet = new Set(shotPlans.flatMap((s) => s.event_ids));
  const uncoveredMandatoryEventIds = mandatoryIds.filter((eid) => !coveredEventSet.has(eid));
  const mandatoryCoveredCount = mandatoryIds.length - uncoveredMandatoryEventIds.length;
  const mandatoryCoveragePct = mandatoryIds.length > 0
    ? Number(((mandatoryCoveredCount / mandatoryIds.length) * 100).toFixed(2))
    : 100;

  const packBody = {
    schema_version: '1.0.0',
    contract_type: 'screenplay_pack',
    screenplay_pack_id: `scp_${epPlan.episode_id}_${adaptationPlan.brief_hash.slice(0, 8)}`,
    episode_id: epPlan.episode_id,
    episode_number: epPlan.episode_number,
    source_work_id: adaptationPlan.source_work_id,
    source_revision_id: adaptationPlan.source_revision_id,
    adaptation_brief_id: adaptationPlan.adaptation_brief_id,
    fps_num: fpsNum,
    fps_den: fpsDen,
    total_frames: totalFrames,
    estimated_duration_sec: Number(((totalFrames * fpsDen) / fpsNum).toFixed(4)),
    fountain_text: fountainLines.join('\n').trim() + '\n',
    scene_plans: scenePlans,
    shot_plans: shotPlans,
    adaptation_bindings: adaptationBindings,
    source_coverage: {
      total_spans: expectedSpans.length,
      covered_spans: coveredSpansCount,
      uncovered_span_ids: uncoveredSpanIds,
      span_coverage_pct: spanCoveragePct,
      mandatory_beats_total: mandatoryIds.length,
      mandatory_beats_covered: mandatoryCoveredCount,
      mandatory_beats_covered_pct: mandatoryCoveragePct,
      uncovered_mandatory_event_ids: uncoveredMandatoryEventIds,
    },
  };

  const pack = {
    ...packBody,
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    pack_hash: computeCanonicalSha256(packBody),
  };

  const validation = validateV31Contract('adaptation-v1', pack);
  if (!validation.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'SCREENPLAY_PACK_CONTRACT_INVALID',
      reason: validation.errors.join('; '),
      errors: validation.errors,
    };
  }

  return pack;
}

/**
 * 5. Diffs old vs new SourceSpans by SHA-256 and marks ONLY affected scenes & shots STALE
 * without silently discarding unaffected scenes.
 */
export function computeSourceRebaseImpact({
  oldRevision = null,
  newRevision = null,
  oldSpans = [],
  newSpans = [],
  adaptationBindings = [],
} = {}) {
  if (!oldRevision || !newRevision || !oldRevision.content_sha256 || !newRevision.content_sha256) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'INVALID_REBASE_REVISIONS',
      reason: 'computeSourceRebaseImpact requires both oldRevision and newRevision with content_sha256',
    };
  }

  const oldMap = new Map((Array.isArray(oldSpans) ? oldSpans : []).map((s) => [s.span_id, s]));
  const newMap = new Map((Array.isArray(newSpans) ? newSpans : []).map((s) => [s.span_id, s]));

  const unchangedSpanIds = [];
  const changedSpanIds = [];
  const addedSpanIds = [];
  const removedSpanIds = [];

  for (const [sid, oldSp] of oldMap.entries()) {
    if (!newMap.has(sid)) {
      removedSpanIds.push(sid);
    } else if (newMap.get(sid).text_sha256 === oldSp.text_sha256) {
      unchangedSpanIds.push(sid);
    } else {
      changedSpanIds.push(sid);
    }
  }
  for (const sid of newMap.keys()) {
    if (!oldMap.has(sid)) {
      addedSpanIds.push(sid);
    }
  }

  const dirtySpanSet = new Set([...changedSpanIds, ...removedSpanIds]);
  const affectedSceneSet = new Set();
  const allSceneSet = new Set();
  const affectedShotSet = new Set();
  const unaffectedShotSet = new Set();
  const updatedBindings = [];

  for (const binding of Array.isArray(adaptationBindings) ? adaptationBindings : []) {
    if (!binding || !binding.shot_id) continue;
    allSceneSet.add(binding.scene_id);

    const boundSpanIds = Array.isArray(binding.source_span_ids) ? binding.source_span_ids : [];
    const boundHashMismatch = (Array.isArray(binding.source_span_hashes) ? binding.source_span_hashes : []).some((entry) => {
      const current = newMap.get(entry.span_id);
      return !current || current.text_sha256 !== entry.text_sha256;
    });
    const isDirty = boundSpanIds.some((sid) => dirtySpanSet.has(sid)) || boundHashMismatch;

    if (isDirty) {
      affectedSceneSet.add(binding.scene_id);
      affectedShotSet.add(binding.shot_id);
    } else {
      unaffectedShotSet.add(binding.shot_id);
    }

    updatedBindings.push({
      ...binding,
      status: isDirty ? 'STALE' : 'FRESH',
    });
  }

  const unaffectedSceneIds = Array.from(allSceneSet).filter((sc) => !affectedSceneSet.has(sc));
  const affectedSceneIds = Array.from(affectedSceneSet);
  const affectedShotIds = Array.from(affectedShotSet);
  const unaffectedShotIds = Array.from(unaffectedShotSet);

  let rebaseStatus = 'NO_IMPACT';
  if (changedSpanIds.length > 0 || addedSpanIds.length > 0 || removedSpanIds.length > 0) {
    if (updatedBindings.length > 0 && affectedShotIds.length === updatedBindings.length) {
      rebaseStatus = 'FULL_REBASE_REQUIRED';
    } else {
      rebaseStatus = 'PARTIAL_REBASE_REQUIRED';
    }
  }

  const impactBody = {
    schema_version: '1.0.0',
    contract_type: 'source_rebase_impact',
    source_work_id: newRevision.source_work_id || oldRevision.source_work_id || 'sw_unknown',
    old_revision_id: oldRevision.revision_id,
    new_revision_id: newRevision.revision_id,
    old_content_sha256: oldRevision.content_sha256,
    new_content_sha256: newRevision.content_sha256,
    unchanged_span_ids: unchangedSpanIds,
    changed_span_ids: changedSpanIds,
    added_span_ids: addedSpanIds,
    removed_span_ids: removedSpanIds,
    affected_scene_ids: affectedSceneIds,
    unaffected_scene_ids: unaffectedSceneIds,
    affected_shot_ids: affectedShotIds,
    unaffected_shot_ids: unaffectedShotIds,
    updated_bindings: updatedBindings,
    rebase_status: rebaseStatus,
  };

  const impact = {
    ...impactBody,
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    impact_hash: computeCanonicalSha256(impactBody),
  };

  const validation = validateV31Contract('adaptation-v1', impact);
  if (!validation.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'REBASE_IMPACT_CONTRACT_INVALID',
      reason: validation.errors.join('; '),
      errors: validation.errors,
    };
  }

  return impact;
}
