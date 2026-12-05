/**
 * FilmOS SOP V3.0 — 19 Canonical QC Failure Classes (FC_*)
 * Zero external dependencies — Pure Node.js v20 ESM.
 */

export const FAILURE_CLASSES = Object.freeze({
  FC_FACE_IDENTITY: Object.freeze({
    code: 'FC_FACE_IDENTITY',
    axis: 'identity',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 4,
    description: 'Character face/silhouette drifts from approved canonical anchor'
  }),
  FC_ANATOMY_GLITCH: Object.freeze({
    code: 'FC_ANATOMY_GLITCH',
    axis: 'motion_anatomy',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 4,
    description: 'Broken anatomy, extra digits/limbs, melting facial features'
  }),
  FC_WARDROBE_DRIFT: Object.freeze({
    code: 'FC_WARDROBE_DRIFT',
    axis: 'continuity',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 4,
    description: 'Costume, footwear, or accessory changes without approved story transition'
  }),
  FC_ENVIRONMENT_DRIFT: Object.freeze({
    code: 'FC_ENVIRONMENT_DRIFT',
    axis: 'continuity',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 4,
    description: 'Location geometry, spatial anchors, or lighting/time-of-day shifts unexpectedly'
  }),
  FC_MOTION_COLLAPSE: Object.freeze({
    code: 'FC_MOTION_COLLAPSE',
    axis: 'motion_anatomy',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 5,
    description: 'Non-physical morphing, severe temporal collapse, or uncontrollable camera drift'
  }),
  FC_EXTRA_ENTITY: Object.freeze({
    code: 'FC_EXTRA_ENTITY',
    axis: 'composition_look',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 3,
    description: 'Unwanted extra character/entity, ghost duplication, or wrong group headcount'
  }),
  FC_LIP_SYNC_MISMATCH: Object.freeze({
    code: 'FC_LIP_SYNC_MISMATCH',
    axis: 'audio_dialogue',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 3,
    description: 'Mouth motion does not match spoken dialogue cadence or remains closed during speech'
  }),
  FC_PROP_CONTINUITY: Object.freeze({
    code: 'FC_PROP_CONTINUITY',
    axis: 'continuity',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 4,
    description: 'Hero prop vanishes, duplicates, flips hands, or changes owner without approved beat'
  }),
  FC_STORY_BEAT_MISSING: Object.freeze({
    code: 'FC_STORY_BEAT_MISSING',
    axis: 'story_beat',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 5,
    description: 'Required narrative action or causal story beat omitted from rendered shot'
  }),
  FC_WRONG_SPEAKER: Object.freeze({
    code: 'FC_WRONG_SPEAKER',
    axis: 'audio_dialogue',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 4,
    description: 'Dialogue attributed to wrong character or wrong voice cast identity'
  }),
  FC_DIALOGUE_TRUNCATION: Object.freeze({
    code: 'FC_DIALOGUE_TRUNCATION',
    axis: 'audio_dialogue',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 2,
    description: 'Spoken line is cut off before completion at shot start or end boundary'
  }),
  FC_UNWANTED_BGM: Object.freeze({
    code: 'FC_UNWANTED_BGM',
    axis: 'audio_dialogue',
    severity: 'major',
    hardFail: true,
    defaultRetakeLevel: 2,
    description: 'Background music present in generated clip despite explicit no-background-music lock (T15)'
  }),
  FC_AUDIO_CLIP: Object.freeze({
    code: 'FC_AUDIO_CLIP',
    axis: 'audio_dialogue',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 2,
    description: 'Audio distortion, clipping above true-peak ceiling, or abrupt audio pop'
  }),
  FC_FRAME_FREEZE: Object.freeze({
    code: 'FC_FRAME_FREEZE',
    axis: 'pacing_edit',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 2,
    description: 'Frozen/duplicated frames, unintended black frames, or corrupt decode stream'
  }),
  FC_CUT_DISCONTINUITY: Object.freeze({
    code: 'FC_CUT_DISCONTINUITY',
    axis: 'pacing_edit',
    severity: 'major',
    hardFail: false,
    defaultRetakeLevel: 2,
    description: 'Unprompted internal jump-cut, 180-degree axis flip, or xfade ghosting'
  }),
  FC_WRONG_TAKE: Object.freeze({
    code: 'FC_WRONG_TAKE',
    axis: 'contract',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 1,
    description: 'Artifact does not match selected take ID, batch/project scope, or verified SHA-256 hash (T13/T25)'
  }),
  FC_MISSING_EVIDENCE: Object.freeze({
    code: 'FC_MISSING_EVIDENCE',
    axis: 'contract',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 1,
    description: 'Required approval, reference receipt, generation log, or QC evidence is absent (T06/T12)'
  }),
  FC_RIGHTS_UNKNOWN: Object.freeze({
    code: 'FC_RIGHTS_UNKNOWN',
    axis: 'contract',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 1,
    description: 'Asset, voice, music, model, or consent rights are UNKNOWN, EXPIRED, or REVOKED (T19)'
  }),
  FC_RUNTIME_MISMATCH: Object.freeze({
    code: 'FC_RUNTIME_MISMATCH',
    axis: 'pacing_edit',
    severity: 'critical',
    hardFail: true,
    defaultRetakeLevel: 1,
    description: 'Shot or master timeline duration falls outside approved tolerance window (T24)'
  })
});

export function getFailureClass(code) {
  return FAILURE_CLASSES[String(code || '')] || null;
}

export function isHardFailClass(code) {
  const fc = getFailureClass(code);
  return fc ? fc.hardFail === true : false;
}

export function listFailureClasses() {
  return Object.values(FAILURE_CLASSES);
}

export default FAILURE_CLASSES;
