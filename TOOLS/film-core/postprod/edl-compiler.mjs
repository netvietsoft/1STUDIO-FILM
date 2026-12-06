#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Frame-Exact Rational-FPS EDL Compiler (100% edl-v1.schema.json compliant)
 * Tasks: U12, F12, PP-08, PP-09, PP-04, SERIES-01, CRIT-02, MAJ-02 #3 & #4
 *
 * Pure Node.js v20+ ESM — ZERO float accumulation drift, ZERO hardcoded shot counts or act cuts.
 * Accepts BOTH episode-v1 canonical fields (source_in_frames/source_out_frames, string resolution "WxH")
 * AND legacy singular/object fields (source_in_frame/source_out_frame, { width, height }).
 */
import { EXIT_CODES } from '../runtime/doctor.mjs';
import {
  computeCanonicalSha256,
  SHA256_HEX_RE,
  validateV31Contract,
} from '../contracts/index.mjs';

export const EDL_COMPILER_VERSION = 'film-core-edl-compiler/3.1.0';

const CANONICAL_TRANSITION_MAP = Object.freeze({
  hard_cut: { type: 'hard_cut', baked: false },
  cross_dissolve: { type: 'cross_dissolve', baked: false },
  dissolve: { type: 'cross_dissolve', baked: false },
  xfade: { type: 'cross_dissolve', baked: false },
  fade: { type: 'cross_dissolve', baked: false },
  dip_to_black: { type: 'dip_to_black', baked: false },
  fade_in: { type: 'fade_in', baked: false },
  fade_out: { type: 'fade_out', baked: false },
  wipe: { type: 'wipe', baked: false },
  baked: { type: 'baked', baked: true },
});

function normalizeTransitionType(rawType, explicitBaked = false) {
  const key = String(rawType || 'hard_cut').toLowerCase().trim();
  const mapped = CANONICAL_TRANSITION_MAP[key];
  if (mapped) {
    return {
      type: explicitBaked ? 'baked' : mapped.type,
      effect_name: explicitBaked ? (rawType || 'baked') : (key !== mapped.type ? key : null),
      baked: Boolean(explicitBaked || mapped.baked),
      unsupported: Boolean(explicitBaked || mapped.baked),
    };
  }
  // Custom / unsupported VFX transitions (e.g. smoke_xfade) map to canonical enum 'baked' + preserve effect_name!
  return {
    type: 'baked',
    effect_name: rawType,
    baked: true,
    unsupported: true,
  };
}

function normalizeAudioRoutingPolicy(rawPolicy, dialogueRequired) {
  const s = String(rawPolicy || '').toLowerCase();
  if (s === 'silent_intentional' || s === 'ambience_only' || s === 'music_only' || s === 'dialogue') {
    return s;
  }
  return dialogueRequired === false ? 'ambience_only' : 'dialogue';
}

export function parseResolutionSpec(resInput) {
  if (typeof resInput === 'string') {
    const m = resInput.trim().match(/^(\d+)x(\d+)$/i);
    if (m) {
      const width = Number.parseInt(m[1], 10);
      const height = Number.parseInt(m[2], 10);
      if (width > 0 && height > 0) return { width, height };
    }
  }
  if (resInput && typeof resInput === 'object') {
    const width = Number(resInput.width || 0);
    const height = Number(resInput.height || 0);
    if (Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0) {
      return { width, height };
    }
  }
  return { width: 1920, height: 1080 };
}

/**
 * Unified exact rational frame-to-sample conversion.
 * Works cleanly for 24/1, 24000/1001, 30000/1001, 25/1, etc.
 */
export function framesToSamples(frames, fpsNum, fpsDen, sampleRate = 48000) {
  const f = Number(frames);
  const num = Number(fpsNum);
  const den = Number(fpsDen);
  const sr = Number(sampleRate);
  if (!Number.isInteger(f) || f < 0) {
    throw new RangeError(`frames must be a non-negative integer (got ${frames})`);
  }
  if (!Number.isInteger(num) || num <= 0 || !Number.isInteger(den) || den <= 0) {
    throw new RangeError(`Invalid rational FPS ${fpsNum}/${fpsDen}`);
  }
  if (!Number.isInteger(sr) || sr <= 0) {
    throw new RangeError(`Invalid sampleRate ${sampleRate}`);
  }
  return Math.round((f * den * sr) / num);
}

export function framesToSecondsRational(frames, fpsNum, fpsDen) {
  return Number(((frames * fpsDen) / fpsNum).toFixed(6));
}

export function parseRationalFpsSpec(episodeManifest) {
  if (
    Number.isInteger(episodeManifest?.fps_num) &&
    Number.isInteger(episodeManifest?.fps_den) &&
    episodeManifest.fps_num > 0 &&
    episodeManifest.fps_den > 0
  ) {
    return { fps_num: episodeManifest.fps_num, fps_den: episodeManifest.fps_den };
  }
  const fpsStr = episodeManifest?.fps;
  if (typeof fpsStr === 'string' && /^\d+\/\d+$/.test(fpsStr.trim())) {
    const [n, d] = fpsStr.trim().split('/').map((x) => Number.parseInt(x, 10));
    if (n > 0 && d > 0) return { fps_num: n, fps_den: d };
  }
  if (typeof fpsStr === 'number' && Number.isInteger(fpsStr) && fpsStr > 0) {
    return { fps_num: fpsStr, fps_den: 1 };
  }
  return { fps_num: 24, fps_den: 1 };
}

function lookupSelectedTake(selectedTakesMap, shot) {
  if (!selectedTakesMap) return null;
  const shotId = shot.shot_id;
  const takeId = shot.selected_take_id;
  if (selectedTakesMap instanceof Map) {
    if (takeId && selectedTakesMap.has(takeId)) return selectedTakesMap.get(takeId);
    if (shotId && selectedTakesMap.has(shotId)) return selectedTakesMap.get(shotId);
    return null;
  }
  if (typeof selectedTakesMap === 'object') {
    if (takeId && selectedTakesMap[takeId]) return selectedTakesMap[takeId];
    if (shotId && selectedTakesMap[shotId]) return selectedTakesMap[shotId];
  }
  return null;
}

function resolveActForShot(shot, shotIndex, actsSpec) {
  if (shot.act_id !== undefined && shot.act_id !== null) return String(shot.act_id);
  if (shot.act !== undefined && shot.act !== null) return String(shot.act);
  if (Array.isArray(actsSpec)) {
    for (const act of actsSpec) {
      if (Array.isArray(act.shot_ids) && act.shot_ids.includes(shot.shot_id)) {
        return String(act.act_id ?? act.id ?? act.title ?? act.name);
      }
      if (
        Number.isInteger(act.start_index) &&
        Number.isInteger(act.end_index) &&
        shotIndex >= act.start_index &&
        shotIndex <= act.end_index
      ) {
        return String(act.act_id ?? act.id ?? act.title ?? act.name);
      }
    }
  }
  return 'act_1';
}

function buildActMetaMap(actsSpec) {
  const map = new Map();
  if (!Array.isArray(actsSpec)) return map;
  for (const act of actsSpec) {
    const id = String(act.act_id ?? act.id ?? act.title ?? act.name);
    map.set(id, {
      act_id: id,
      name: act.title || act.name || id,
      lookdev: act.lookdev_profile || act.lookdev || null,
    });
  }
  return map;
}

/**
 * Compile a frame-exact canonical edl-v1 from an episode manifest and selected takes map.
 *
 * Options:
 * - mode: 'release' (default; requires APPROVED selected takes & SHA-256) | 'draft_preview'
 * - requireApproved: overrides mode check if explicitly boolean
 */
export function compileEdl(episodeManifest, selectedTakesMap, opts = {}) {
  const mode = opts.mode || 'release';
  const requireApproved = typeof opts.requireApproved === 'boolean' ? opts.requireApproved : mode === 'release';

  const errors = [];
  if (!episodeManifest || typeof episodeManifest !== 'object') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'INVALID_MANIFEST',
      errors: [{ code: 'INVALID_MANIFEST', message: 'episodeManifest object is required' }],
      edl: null,
    };
  }

  const { fps_num, fps_den } = parseRationalFpsSpec(episodeManifest);
  const sampleRate =
    Number.isInteger(episodeManifest.audio_sample_rate) && [44100, 48000, 96000].includes(episodeManifest.audio_sample_rate)
      ? episodeManifest.audio_sample_rate
      : 48000;
  const resolution = parseResolutionSpec(episodeManifest.resolution);

  // Build ordered shots dynamically from ordered_shot_ids + shots (NO hardcoded 25 shots!)
  const rawShots = Array.isArray(episodeManifest.shots) ? episodeManifest.shots : [];
  const shotById = new Map();
  for (const s of rawShots) {
    if (s && s.shot_id) shotById.set(s.shot_id, s);
  }
  const orderedIds =
    Array.isArray(episodeManifest.ordered_shot_ids) && episodeManifest.ordered_shot_ids.length > 0
      ? episodeManifest.ordered_shot_ids
      : rawShots.map((s) => s.shot_id);

  if (!orderedIds.length) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'EMPTY_SHOT_LIST',
      errors: [{ code: 'EMPTY_SHOT_LIST', message: 'Episode manifest contains zero ordered shots' }],
      edl: null,
    };
  }

  const actMetaMap = buildActMetaMap(episodeManifest.acts);
  const preparedShots = [];
  let hasBlocked = false;
  let hasFail = false;

  for (let i = 0; i < orderedIds.length; i += 1) {
    const shotId = orderedIds[i];
    const shot = shotById.get(shotId);
    if (!shot) {
      hasBlocked = true;
      errors.push({
        code: 'MISSING_SHOT_DEFINITION',
        shot_id: shotId,
        message: `Ordered shot ${shotId} not found in manifest.shots`,
      });
      continue;
    }

    const take = lookupSelectedTake(selectedTakesMap, shot);
    if (!take) {
      hasBlocked = true;
      errors.push({
        code: 'MISSING_SELECTED_TAKE',
        shot_id: shotId,
        selected_take_id: shot.selected_take_id || null,
        message: `Selected take missing for shot ${shotId}`,
      });
      continue;
    }

    if (requireApproved && String(take.approval_status || '').toUpperCase() !== 'APPROVED') {
      hasBlocked = true;
      errors.push({
        code: 'SELECTED_TAKE_NOT_APPROVED',
        shot_id: shotId,
        take_id: take.take_id || shot.selected_take_id || null,
        approval_status: take.approval_status || 'UNVERIFIED',
        message: `Release EDL requires APPROVED take for ${shotId} (got ${take.approval_status || 'UNVERIFIED'})`,
      });
      continue;
    }

    // MAJ-02 #3 (FAIL-CLOSED): If shot.expected_sha256 is pinned, missing/null OR mismatched take.sha256 -> BLOCKED!
    const rawTakeSha = take.sha256 || take.artifact_sha256 || null;
    if (shot.expected_sha256) {
      if (!rawTakeSha) {
        hasBlocked = true;
        errors.push({
          code: 'TAKE_HASH_MISSING',
          shot_id: shotId,
          expected_sha256: shot.expected_sha256,
          actual_sha256: null,
          message: `Pinned expected_sha256 on ${shotId} requires non-null take.sha256`,
        });
        continue;
      }
      if (shot.expected_sha256 !== rawTakeSha) {
        hasBlocked = true;
        errors.push({
          code: 'TAKE_HASH_MISMATCH',
          shot_id: shotId,
          expected_sha256: shot.expected_sha256,
          actual_sha256: rawTakeSha,
          message: `Take SHA-256 mismatch for ${shotId}`,
        });
        continue;
      }
    }

    // Ensure canonical 64-hex source_artifact_sha256 (fail-closed in release mode when missing!)
    let sourceArtifactSha = rawTakeSha && SHA256_HEX_RE.test(String(rawTakeSha)) ? String(rawTakeSha) : null;
    if (!sourceArtifactSha) {
      if (mode === 'release') {
        hasBlocked = true;
        errors.push({
          code: 'MISSING_TAKE_SHA256',
          shot_id: shotId,
          take_id: take.take_id || shot.selected_take_id || null,
          message: `Release EDL requires valid 64-hex SHA-256 on take for ${shotId}`,
        });
        continue;
      }
      sourceArtifactSha = computeCanonicalSha256({
        draft_preview: true,
        shot_id: shotId,
        take_id: take.take_id || shot.selected_take_id || `${shotId}_take`,
      });
    }

    const sourceTotalFrames = Number.isInteger(take.source_total_frames)
      ? take.source_total_frames
      : Number.isInteger(take.total_frames)
        ? take.total_frames
        : Number.isInteger(shot.source_total_frames)
          ? shot.source_total_frames
          : null;

    if (!Number.isInteger(sourceTotalFrames) || sourceTotalFrames <= 0) {
      hasBlocked = true;
      errors.push({
        code: 'MISSING_SOURCE_FRAME_COUNT',
        shot_id: shotId,
        message: `Integer source_total_frames required for ${shotId}`,
      });
      continue;
    }

    // CRIT-02: Support BOTH episode-v1 plural (source_in_frames/source_out_frames) AND singular (source_in_frame/source_out_frame)!
    const sourceIn =
      shot.source_in_frames !== undefined
        ? shot.source_in_frames
        : shot.source_in_frame !== undefined
          ? shot.source_in_frame
          : take.source_in_frames !== undefined
            ? take.source_in_frames
            : take.source_in_frame ?? 0;

    const sourceOut =
      shot.source_out_frames !== undefined
        ? shot.source_out_frames
        : shot.source_out_frame !== undefined
          ? shot.source_out_frame
          : take.source_out_frames !== undefined
            ? take.source_out_frames
            : take.source_out_frame ?? sourceTotalFrames;

    if (!Number.isInteger(sourceIn) || !Number.isInteger(sourceOut)) {
      hasFail = true;
      errors.push({
        code: 'NON_INTEGER_FRAME_BOUNDARY',
        shot_id: shotId,
        source_in_frame: sourceIn,
        source_out_frame: sourceOut,
        message: `Frame boundaries must be exact integers for ${shotId}`,
      });
      continue;
    }

    if (sourceIn < 0 || sourceOut <= sourceIn || sourceOut > sourceTotalFrames) {
      hasFail = true;
      errors.push({
        code: 'EDL_TRIM_OUT_OF_BOUNDS',
        shot_id: shotId,
        source_in_frame: sourceIn,
        source_out_frame: sourceOut,
        source_total_frames: sourceTotalFrames,
        message: `Invalid half-open trim [${sourceIn}, ${sourceOut}) against source_total_frames=${sourceTotalFrames} on ${shotId}`,
      });
      continue;
    }

    const actId = resolveActForShot(shot, i, episodeManifest.acts);
    preparedShots.push({
      index: i,
      shot,
      take,
      shot_id: shotId,
      take_id: take.take_id || shot.selected_take_id || `${shotId}_take`,
      source_artifact_sha256: sourceArtifactSha,
      act_id: actId,
      source_total_frames: sourceTotalFrames,
      source_in_frame: sourceIn,
      source_out_frame: sourceOut,
      clip_frames: sourceOut - sourceIn,
      transition_to_next: shot.transition_to_next || { type: 'hard_cut', duration_frames: 0 },
    });
  }

  if (errors.length > 0) {
    const verdict = hasFail ? 'FAIL' : hasBlocked ? 'BLOCKED' : 'FAIL';
    return {
      ok: false,
      verdict,
      exit_code: EXIT_CODES[verdict],
      code: errors[0].code,
      errors,
      edl: null,
    };
  }

  // Timeline placement + Transition handle validation (PP-08, PP-09, MAJ-02 #4)
  const compiledShots = [];
  const transitions = [];
  const unsupportedEffects = [];
  let cursorFrame = 0;

  for (let i = 0; i < preparedShots.length; i += 1) {
    const cur = preparedShots[i];
    const prev = i > 0 ? preparedShots[i - 1] : null;
    const prevCompiled = i > 0 ? compiledShots[i - 1] : null;
    const prevTr = prev ? prev.transition_to_next || { type: 'hard_cut', duration_frames: 0 } : null;

    let timelineStart = cursorFrame;

    // MAJ-02 #4 + PP-09: Single video track clips MUST NEVER overlap!
    // Transitions consume source handles around non-overlapping cutFrame = prevCompiled.timeline_end_frame.
    if (cur.shot.timeline_start_frame !== undefined && cur.shot.timeline_start_frame !== null) {
      if (!Number.isInteger(cur.shot.timeline_start_frame) || cur.shot.timeline_start_frame < 0) {
        hasFail = true;
        errors.push({
          code: 'NON_INTEGER_TIMELINE_START',
          shot_id: cur.shot_id,
          timeline_start_frame: cur.shot.timeline_start_frame,
          message: `timeline_start_frame must be non-negative integer on ${cur.shot_id}`,
        });
      } else if (prevCompiled) {
        const delta = prevCompiled.timeline_end_frame - cur.shot.timeline_start_frame;
        if (delta > 0) {
          const declaredDur = Number.isInteger(prevTr?.duration_frames) ? prevTr.duration_frames : 0;
          const isOverlapWithTransition = prevTr && prevTr.type !== 'hard_cut' && declaredDur > 0;
          hasFail = true;
          errors.push({
            code: isOverlapWithTransition ? 'EDL_SINGLE_TRACK_CLIP_OVERLAP' : 'EDL_UNDECLARED_OVERLAP',
            from_shot_id: prev.shot_id,
            to_shot_id: cur.shot_id,
            overlap_frames: delta,
            declared_transition_frames: declaredDur,
            message: isOverlapWithTransition
              ? `Single-track clip overlap of ${delta} frames between ${prev.shot_id} and ${cur.shot_id} conflicts with handle-based ${prevTr.type} transition (omit overlapping timeline_start_frame)`
              : `Undeclared overlap of ${delta} frames between ${prev.shot_id} and ${cur.shot_id}`,
          });
        } else if (delta < 0 && !cur.shot.allow_gap) {
          hasFail = true;
          errors.push({
            code: 'EDL_UNINTENDED_GAP',
            from_shot_id: prev.shot_id,
            to_shot_id: cur.shot_id,
            gap_frames: -delta,
            message: `Unintended gap of ${-delta} frames between ${prev.shot_id} and ${cur.shot_id}`,
          });
        } else {
          timelineStart = cur.shot.timeline_start_frame;
        }
      } else if (cur.shot.timeline_start_frame > 0 && !cur.shot.allow_gap) {
        hasFail = true;
        errors.push({
          code: 'EDL_UNINTENDED_GAP',
          to_shot_id: cur.shot_id,
          gap_frames: cur.shot.timeline_start_frame,
          message: `Unintended leading gap of ${cur.shot.timeline_start_frame} frames before ${cur.shot_id}`,
        });
      }
    }

    // Validate transition from previous shot to current shot
    if (prev && prevTr && prevTr.type && prevTr.type !== 'hard_cut') {
      const durFrames = Number(prevTr.duration_frames ?? 0);
      if (!Number.isInteger(durFrames) || durFrames <= 0) {
        hasFail = true;
        errors.push({
          code: 'EDL_INVALID_TRANSITION_DURATION',
          from_shot_id: prev.shot_id,
          to_shot_id: cur.shot_id,
          transition_type: prevTr.type,
          duration_frames: prevTr.duration_frames,
          message: `Non-hard-cut transition ${prevTr.type} must have integer duration_frames > 0`,
        });
      } else {
        const alignment = prevTr.alignment || 'center';
        const tailHandle = Number.isInteger(prevTr.tail_handle_frames)
          ? prevTr.tail_handle_frames
          : Number.isInteger(prevTr.handles_required_frames)
            ? prevTr.handles_required_frames
            : Number.isInteger(prevTr.handle_frames)
              ? prevTr.handle_frames
              : alignment === 'start'
                ? durFrames
                : alignment === 'end'
                  ? 0
                  : Math.ceil(durFrames / 2);
        const headHandle = Number.isInteger(prevTr.head_handle_frames)
          ? prevTr.head_handle_frames
          : Number.isInteger(prevTr.handles_required_frames)
            ? prevTr.handles_required_frames
            : Number.isInteger(prevTr.handle_frames)
              ? prevTr.handle_frames
              : alignment === 'end'
                ? durFrames
                : alignment === 'start'
                  ? 0
                  : Math.floor(durFrames / 2);

        const outgoingHandleOk = prev.source_out_frame + tailHandle <= prev.source_total_frames;
        const incomingHandleOk = cur.source_in_frame - headHandle >= 0;
        const clipsLongEnough = durFrames < prev.clip_frames && durFrames < cur.clip_frames;

        if (!outgoingHandleOk || !incomingHandleOk || !clipsLongEnough) {
          hasFail = true;
          errors.push({
            code: 'EDL_HANDLE_INSUFFICIENT',
            from_shot_id: prev.shot_id,
            to_shot_id: cur.shot_id,
            transition_type: prevTr.type,
            duration_frames: durFrames,
            required_tail_handle: tailHandle,
            available_tail_handle: prev.source_total_frames - prev.source_out_frame,
            required_head_handle: headHandle,
            available_head_handle: cur.source_in_frame,
            outgoing_clip_frames: prev.clip_frames,
            incoming_clip_frames: cur.clip_frames,
            message: `Insufficient handles for ${prevTr.type} (${durFrames}f) between ${prev.shot_id} and ${cur.shot_id}`,
          });
        } else {
          const normTr = normalizeTransitionType(prevTr.type, Boolean(prevTr.baked));
          if (normTr.unsupported && normTr.effect_name) {
            unsupportedEffects.push(String(normTr.effect_name));
          }
          const cutFrame = prevCompiled.timeline_end_frame;
          const trStart = Math.max(0, cutFrame - headHandle);
          const trEnd = trStart + durFrames;
          transitions.push({
            transition_id: `tr_${String(transitions.length + 1).padStart(3, '0')}_${prev.shot_id}_to_${cur.shot_id}`,
            type: normTr.type,
            effect_name: prevTr.effect_name || normTr.effect_name || null,
            from_shot_id: prev.shot_id,
            to_shot_id: cur.shot_id,
            cut_frame: cutFrame,
            start_frame: trStart,
            end_frame: trEnd,
            duration_frames: durFrames,
            alignment,
            tail_handle_frames: tailHandle,
            head_handle_frames: headHandle,
            handles_required_frames: Math.max(tailHandle, headHandle),
            audio_start_sample: framesToSamples(trStart, fps_num, fps_den, sampleRate),
            audio_end_sample: framesToSamples(trEnd, fps_num, fps_den, sampleRate),
            baked: normTr.baked,
          });
        }
      }
    }

    const timelineEnd = timelineStart + cur.clip_frames;
    cursorFrame = timelineEnd;

    const audioStartSample = framesToSamples(timelineStart, fps_num, fps_den, sampleRate);
    const audioEndSample = framesToSamples(timelineEnd, fps_num, fps_den, sampleRate);
    const sourceInSamples = framesToSamples(cur.source_in_frame, fps_num, fps_den, sampleRate);
    const sourceOutSamples = framesToSamples(cur.source_out_frame, fps_num, fps_den, sampleRate);
    const dialogueRequired = cur.shot.dialogue_required !== undefined ? Boolean(cur.shot.dialogue_required) : true;
    const routingAudioPolicy = normalizeAudioRoutingPolicy(cur.shot.audio_policy, dialogueRequired);

    compiledShots.push({
      edit_index: i,
      shot_id: cur.shot_id,
      take_id: cur.take_id,
      act_id: cur.act_id,
      source_artifact_id: cur.take.artifact_id || null,
      artifact_id: cur.take.artifact_id || null,
      artifact_path: cur.take.artifact_path || cur.take.file || null,
      logical_uri: cur.take.logical_uri || null,
      source_artifact_sha256: cur.source_artifact_sha256,
      source_sha256: cur.source_artifact_sha256,
      approval_status: cur.take.approval_status || null,
      source_total_frames: cur.source_total_frames,
      source_in_frame: cur.source_in_frame,
      source_out_frame: cur.source_out_frame,
      duration_frames: cur.clip_frames,
      timeline_start_frame: timelineStart,
      timeline_end_frame: timelineEnd,
      timeline_start_sec: framesToSecondsRational(timelineStart, fps_num, fps_den),
      timeline_end_sec: framesToSecondsRational(timelineEnd, fps_num, fps_den),
      audio_start_sample: audioStartSample,
      audio_end_sample: audioEndSample,
      audio_duration_samples: audioEndSample - audioStartSample,
      dialogue_required: dialogueRequired,
      audio_policy: cur.shot.audio_policy || (dialogueRequired ? 'dialogue_required' : 'standard'),
      grade: cur.shot.grade && typeof cur.shot.grade === 'object' ? cur.shot.grade : null,
      audio_routing: {
        bus_id: cur.shot.audio_routing?.bus_id || 'bus_1_dialogue',
        bus: cur.shot.audio_routing?.bus || 'Bus1_Dialogue',
        audio_policy: routingAudioPolicy,
        gain_db: Number(cur.shot.audio_routing?.gain_db ?? 0),
        source_in_samples: sourceInSamples,
        source_out_samples: sourceOutSamples,
      },
    });
  }

  if (errors.length > 0) {
    return {
      ok: false,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: errors[0].code,
      errors,
      edl: null,
    };
  }

  // Derive exact Act boundaries dynamically from compiled shots
  const acts = [];
  for (const cs of compiledShots) {
    const last = acts[acts.length - 1];
    if (last && last.act_id === cs.act_id) {
      last.end_frame = cs.timeline_end_frame;
      last.end_sec = cs.timeline_end_sec;
      last.shot_ids.push(cs.shot_id);
      last.shot_count += 1;
    } else {
      const meta = actMetaMap.get(cs.act_id);
      acts.push({
        act_id: cs.act_id,
        name: meta?.name || cs.act_id,
        lookdev: meta?.lookdev || null,
        start_frame: cs.timeline_start_frame,
        end_frame: cs.timeline_end_frame,
        start_sec: cs.timeline_start_sec,
        end_sec: cs.timeline_end_sec,
        shot_ids: [cs.shot_id],
        shot_count: 1,
      });
    }
  }

  const totalFrames = compiledShots[compiledShots.length - 1].timeline_end_frame;
  const totalDurationSec = framesToSecondsRational(totalFrames, fps_num, fps_den);
  const totalAudioSamples = framesToSamples(totalFrames, fps_num, fps_den, sampleRate);

  const audioBuses = [
    {
      bus_id: 'bus_1_dialogue',
      name: 'Bus1_Dialogue',
      stage: 'pre_gain',
      sample_rate: sampleRate,
      channels: 2,
      is_clean_dialogue: false,
      artifact_sha256: null,
      mix_graph_version: 'v3.1',
    },
    {
      bus_id: 'bus_2_ambience',
      name: 'Bus2_Ambience',
      stage: 'pre_gain',
      sample_rate: sampleRate,
      channels: 2,
      is_clean_dialogue: false,
      artifact_sha256: null,
      mix_graph_version: 'v3.1',
    },
    {
      bus_id: 'bus_3_music',
      name: 'Bus3_Music',
      stage: 'post_ducking',
      sample_rate: sampleRate,
      channels: 2,
      is_clean_dialogue: false,
      artifact_sha256: null,
      mix_graph_version: 'v3.1',
    },
    {
      bus_id: 'bus_4_reference',
      name: 'FINAL_REFERENCE_MIX.wav',
      stage: 'final_reference',
      sample_rate: sampleRate,
      channels: 2,
      is_clean_dialogue: false,
      artifact_sha256: null,
      mix_graph_version: 'v3.1',
    },
  ];

  const edlBody = {
    schema_version: '1.0.0',
    compiler_version: EDL_COMPILER_VERSION,
    mode,
    series_id: episodeManifest.series_id || null,
    episode_id: episodeManifest.episode_id || 'UNKNOWN_EPISODE',
    title: episodeManifest.title || episodeManifest.episode_id || 'Untitled Episode',
    timeline_revision:
      Number.isInteger(episodeManifest.timeline_revision) && episodeManifest.timeline_revision >= 1
        ? episodeManifest.timeline_revision
        : Number.isInteger(episodeManifest.manifest_revision) && episodeManifest.manifest_revision >= 1
          ? episodeManifest.manifest_revision
          : 1,
    fps_num,
    fps_den,
    fps_label: `${fps_num}/${fps_den}`,
    resolution: {
      width: resolution.width,
      height: resolution.height,
    },
    audio_sample_rate: sampleRate,
    shot_count: compiledShots.length,
    total_frames: totalFrames,
    total_duration_sec: totalDurationSec,
    total_audio_samples: totalAudioSamples,
    acts,
    shots: compiledShots,
    transitions,
    audio_buses: audioBuses,
    unsupported_effects: unsupportedEffects,
  };

  const edlHash = computeCanonicalSha256(edlBody);
  const edl = { ...edlBody, edl_hash: edlHash };

  // Self-verify against canonical edl-v1.schema.json!
  const contractRes = validateV31Contract('edl', edl);
  if (!contractRes.ok) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'EDL_CONTRACT_VALIDATION_FAILED',
      errors: contractRes.errors.map((m) => ({ code: 'EDL_CONTRACT_VALIDATION_FAILED', message: m })),
      edl: null,
    };
  }

  return {
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    code: 'EDL_COMPILED',
    errors: [],
    edl,
  };
}
