/**
 * FilmOS SOP V3.0 — Immutable Prompt Compiler & Linter (Task A05)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Compiles ShotManifest + WorldStateIn + ResolvedRefs + CapabilityProfile
 * into an immutable RenderRequest in state BLOCKED_PENDING_APPROVAL.
 * Enforces "no background music" on video shots unless explicitly overridden via approved ADR.
 */

import crypto from 'node:crypto';

const HAS_NO_MUSIC_RE = /\b(?:no|without|zero)\s+(?:background\s+|bg\s+)?music\b|\bno\s+bgm\b|\bno\s+soundtrack\b|\bkh[oô]ng\s+nh[aạ]c\s+n[eề]n\b/i;
const NEGATED_MUSIC_RE = /\b(?:no|without|zero)\s+(?:[\w-]+\s+){0,3}(?:music|bgm|soundtrack|score)\b/gi;
const POSITIVE_MUSIC_RE = /\b(?:background\s+music|upbeat\s+music|epic\s+music|cinematic\s+music|orchestral\s+score|playful\s+music|dramatic\s+score|soundtrack|bgm)\b/i;

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) {
      deepFreeze(v);
    }
  }
  return obj;
}

/**
 * Lint compiled prompt against SOP V3.0 video audio & safety rules.
 */
export function lintPrompt({
  prompt,
  mediaKind = 'video',
  adrAudioOverride = null
} = {}) {
  const text = String(prompt || '').trim();
  const violations = [];
  const warnings = [];

  if (!text) {
    violations.push({ code: 'EMPTY_PROMPT', reason: 'Compiled prompt is empty' });
  }

  const hasApprovedMusicOverride =
    adrAudioOverride &&
    adrAudioOverride.approved === true &&
    adrAudioOverride.allow_native_music === true &&
    typeof adrAudioOverride.adr_id === 'string' &&
    adrAudioOverride.adr_id.trim().length > 0;

  if (mediaKind === 'video' && !hasApprovedMusicOverride && text) {
    if (!HAS_NO_MUSIC_RE.test(text)) {
      violations.push({
        code: 'MISSING_NO_BGM_LOCK',
        reason: 'Video prompt must explicitly include "no background music" unless overridden by an approved ADR (AF-ERR-87)'
      });
    } else {
      const stripped = text.replace(NEGATED_MUSIC_RE, ' ');
      if (POSITIVE_MUSIC_RE.test(stripped)) {
        violations.push({
          code: 'POSITIVE_BGM_REQUESTED',
          reason: 'Video prompt contains positive background music / score instructions (AF-ERR-87)'
        });
      }
    }
  }

  if (text && !/single continuous|no internal cuts|unbroken/i.test(text) && mediaKind === 'video') {
    warnings.push('Prompt omits explicit single-take continuity lock (AF-ERR-90 advisory)');
  }

  return {
    ok: violations.length === 0,
    policy_version: 'SOP-V3.0',
    adr_override_id: hasApprovedMusicOverride ? adrAudioOverride.adr_id : null,
    violations,
    warnings,
    checked_at: new Date().toISOString()
  };
}

function buildCanonicalPrompt({ shotManifest, worldStateIn, resolvedRefs, adrAudioOverride }) {
  // If manifest already carries a pre-authored canonical prompt, preserve it while verifying locks
  if (typeof shotManifest.prompt === 'string' && shotManifest.prompt.trim()) {
    return shotManifest.prompt.trim();
  }

  const parts = [];
  const cam = shotManifest.camera || {};
  const camBits = [
    cam.shot_size,
    cam.angle,
    cam.movement?.type ? `${cam.movement.type} camera` : null,
    cam.lens_intent
  ].filter(Boolean);
  if (camBits.length) parts.push(`Camera: ${camBits.join(', ')}.`);

  const loc = shotManifest.location || worldStateIn?.location || null;
  if (loc) {
    const locDesc = [loc.id, loc.blocking_zone, loc.time].filter(Boolean).join(', ');
    parts.push(`Location: ${locDesc}.`);
  }

  const chars = Array.isArray(shotManifest.characters) ? shotManifest.characters : [];
  if (chars.length) {
    const charDesc = chars
      .map(c => `${c.id}${c.costume_id ? ` (${c.costume_id})` : ''}${c.role ? ` [${c.role}]` : ''}`)
      .join('; ');
    parts.push(`Characters: ${charDesc}.`);
  }

  const props = Array.isArray(shotManifest.props) ? shotManifest.props : (worldStateIn?.props || []);
  if (Array.isArray(props) && props.length) {
    const propDesc = props
      .map(p => `${p.id}(owner=${p.owner ?? 'none'}, state=${p.state ?? 'intact'})`)
      .join('; ');
    parts.push(`Props: ${propDesc}.`);
  }

  const actions = Array.isArray(shotManifest.blocking?.action) ? shotManifest.blocking.action : [];
  if (actions.length) {
    parts.push(`Action: ${actions.join(' ')}`);
  } else if (shotManifest.story?.beat) {
    parts.push(`Beat: ${shotManifest.story.beat}.`);
  }

  if (shotManifest.dialogue?.text) {
    const spk = shotManifest.dialogue.speaker || 'Speaker';
    parts.push(`Dialogue (${spk}): "${shotManifest.dialogue.text}"`);
  }

  if (shotManifest.visual?.style_id || shotManifest.visual?.color) {
    const vis = [shotManifest.visual.style_id, shotManifest.visual.color].filter(Boolean).join(', ');
    parts.push(`Look: ${vis}.`);
  }

  if (resolvedRefs?.expected_ref_ids?.length) {
    parts.push(`Locked references: ${resolvedRefs.expected_ref_ids.join(', ')}.`);
  }

  parts.push('Single continuous unbroken camera take, no internal cuts.');

  const hasApprovedMusicOverride =
    adrAudioOverride?.approved === true &&
    adrAudioOverride?.allow_native_music === true &&
    Boolean(adrAudioOverride?.adr_id);

  const ambience = shotManifest.audio?.ambience ? `${shotManifest.audio.ambience}, ` : '';
  if (hasApprovedMusicOverride) {
    parts.push(`Audio: ${ambience}${shotManifest.audio?.music_intent || 'ADR approved audio'}.`);
  } else {
    parts.push(`Audio: ${ambience}dialogue and clean foley only, no background music.`);
  }

  parts.push('No text, no subtitles, no watermark.');
  return parts.join(' ');
}

/**
 * Compile an immutable RenderRequest bound to resolved canonical references and worldStateIn.
 */
export function compileRenderRequest({
  shotManifest,
  worldStateIn = null,
  resolvedRefs,
  capabilityProfile,
  purpose = 'draft',
  takeId,
  projectId = null,
  adrAudioOverride = null,
  allowDraftT2v = false,
  mediaKind = 'video'
} = {}) {
  if (!shotManifest || typeof shotManifest !== 'object') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'INVALID_SHOT_MANIFEST',
      reason: 'shotManifest is required'
    };
  }
  if (!resolvedRefs || resolvedRefs.ok !== true) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: resolvedRefs?.code || 'UNRESOLVED_REFERENCES',
      reason: resolvedRefs?.reason || 'Reference resolution failed; cannot compile RenderRequest',
      fallback_silent_forbidden: true,
      details: resolvedRefs || null
    };
  }
  if (!capabilityProfile || !capabilityProfile.provider_id) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'INVALID_CAPABILITY_PROFILE',
      reason: 'capabilityProfile with provider_id is required'
    };
  }

  const effectiveProjectId = projectId || shotManifest.project_id;
  const shotId = shotManifest.id || shotManifest.shot_id;
  const effectiveTakeId = takeId || `TAKE_${shotId}_01`;
  const manifestRevision = Number(shotManifest.manifest_revision ?? shotManifest.revision ?? 1);
  const durationSeconds = Number(
    shotManifest.duration?.target_seconds ?? shotManifest.duration_seconds ?? 8
  );
  const aspectRatio = String(shotManifest.aspect_ratio || shotManifest.visual?.aspect_ratio || '16:9');
  const compiledPrompt = buildCanonicalPrompt({
    shotManifest,
    worldStateIn,
    resolvedRefs,
    adrAudioOverride
  });

  const promptLint = lintPrompt({
    prompt: compiledPrompt,
    mediaKind,
    adrAudioOverride
  });

  if (!promptLint.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'PROMPT_LINT_FAILED',
      reason: promptLint.violations.map(v => v.reason).join('; '),
      prompt_lint: promptLint
    };
  }

  const stateInId = worldStateIn?.state_id || worldStateIn?.id || null;
  const stateInHash = worldStateIn
    ? (worldStateIn.sha256 || sha256Hex(stableStringify(worldStateIn)))
    : null;

  const normalizedMode = String(resolvedRefs.mode || 'I2V').trim().toUpperCase();
  const manifestDigestInput = {
    project_id: effectiveProjectId,
    shot_id: shotId,
    take_id: effectiveTakeId,
    manifest_revision: manifestRevision,
    reference_bindings: resolvedRefs.bindings,
    expected_ref_ids: resolvedRefs.expected_ref_ids,
    expected_ref_hashes: resolvedRefs.expected_ref_hashes,
    state_in_id: stateInId,
    state_in_hash: stateInHash,
    provider_profile_id: capabilityProfile.provider_id,
    mode: normalizedMode,
    duration_seconds: durationSeconds,
    aspect_ratio: aspectRatio,
    purpose,
    compiled_prompt: compiledPrompt
  };
  const inputManifestSha256 = sha256Hex(stableStringify(manifestDigestInput));
  const requestId = `REQ_${inputManifestSha256.slice(0, 12).toUpperCase()}`;
  const idempotencyKey = `IDEM_${inputManifestSha256.slice(0, 16).toUpperCase()}`;

  const request = deepFreeze({
    request_id: requestId,
    project_id: effectiveProjectId,
    shot_id: shotId,
    take_id: effectiveTakeId,
    manifest_revision: manifestRevision,
    manifest_hash: inputManifestSha256,
    input_manifest_sha256: inputManifestSha256,
    idempotency_key: idempotencyKey,
    reference_bindings: resolvedRefs.bindings.map(b => ({ ...b })),
    expected_ref_ids: [...resolvedRefs.expected_ref_ids],
    expected_ref_hashes: { ...resolvedRefs.expected_ref_hashes },
    state_in_id: stateInId,
    state_in_hash: stateInHash,
    provider_profile_id: capabilityProfile.provider_id,
    mode: normalizedMode,
    duration_seconds: durationSeconds,
    aspect_ratio: aspectRatio,
    purpose,
    allow_draft_t2v: Boolean(allowDraftT2v),
    compiled_prompt: compiledPrompt,
    prompt_lint: promptLint,
    approval_id: null,
    money_gate_reservation_id: null,
    state: 'BLOCKED_PENDING_APPROVAL',
    compiled_at: new Date().toISOString()
  });

  return {
    ok: true,
    verdict: 'READY_FOR_APPROVAL',
    request
  };
}
