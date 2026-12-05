/**
 * FilmOS SOP V3.0 — Film World State & Cross-Shot Continuity Engine
 * Separates story_order / edit_order / generation_order, enforces approved-take-only
 * observed state commits, checks cross-shot continuity with approved transition rules,
 * and propagates STALE invalidation through the asset->shot->gate dependency graph
 * without ever triggering auto-render (SOP V3 Section 5.4-5.6, T16, T17).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import { computeSha256Json } from '../contracts/validator.mjs';

function deepClone(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

const VALID_TRANSITION_TYPES = new Set([
  'time_jump',
  'flashback',
  'scene_change',
  'magic_transform',
]);

function normalizeCharactersMap(rawChars) {
  const out = {};
  if (!rawChars) return out;
  if (Array.isArray(rawChars)) {
    for (const ch of rawChars) {
      if (!ch) continue;
      const id = ch.id || ch.character_id;
      if (id) out[id] = ch;
    }
    return out;
  }
  if (typeof rawChars === 'object') {
    for (const [k, v] of Object.entries(rawChars)) {
      out[k] = typeof v === 'object' && v !== null ? { id: k, ...v } : { id: k, state: v };
    }
  }
  return out;
}

function normalizePropsMap(rawProps) {
  const out = {};
  if (!rawProps) return out;
  if (Array.isArray(rawProps)) {
    for (const pr of rawProps) {
      if (!pr) continue;
      const id = pr.id || pr.prop_id;
      if (id) out[id] = pr;
    }
    return out;
  }
  if (typeof rawProps === 'object') {
    for (const [k, v] of Object.entries(rawProps)) {
      out[k] = typeof v === 'object' && v !== null ? { id: k, ...v } : { id: k, state: v };
    }
  }
  return out;
}

function resolveApprovedTransition(nextShot, nextStart, opts = {}) {
  const candidate = opts.transition
    || nextStart?.transition
    || nextShot?.transition
    || (opts.transition_type ? { type: opts.transition_type, approved_change_reason: opts.approved_change_reason } : null)
    || (nextShot?.transition_type ? { type: nextShot.transition_type, approved_change_reason: nextShot.allowed_change_reason } : null);

  const reason = candidate?.approved_change_reason
    || candidate?.reason
    || opts.approved_change_reason
    || nextShot?.allowed_change_reason
    || null;

  if (!candidate || !candidate.type) {
    return null;
  }

  const type = String(candidate.type).toLowerCase();
  if (!VALID_TRANSITION_TYPES.has(type)) {
    return null;
  }

  if (!reason || !String(reason).trim()) {
    return null;
  }

  return {
    type,
    approved_change_reason: String(reason).trim(),
    affected_entities: Array.isArray(candidate.affected_entities) ? candidate.affected_entities : null,
  };
}

export class WorldStateEngine {
  constructor({ project_id = null } = {}) {
    this.project_id = project_id;
    this.characters = new Map();        // charId -> CharacterAsset-like canonical record
    this.locations = new Map();         // locId -> LocationAsset-like canonical record
    this.props = new Map();             // propId -> PropAsset-like canonical record
    this.shots = new Map();             // shotId -> shot state record
    this.assetDependencies = new Map(); // assetId -> Set<shotId>
    this.shotDownstream = new Map();    // prevShotId -> Set<nextShotId>
    this.gates = new Map();             // gateId -> { gate_id, status, asset_ids: Set, shot_ids: Set, stale_reasons: [] }
    this.auditLog = [];
  }

  _audit(action, details) {
    const entry = {
      event_id: `WS_AUD_${this.auditLog.length + 1}`,
      timestamp: new Date().toISOString(),
      action,
      ...details,
    };
    this.auditLog.push(entry);
    return entry;
  }

  registerCharacter(characterDef) {
    const id = characterDef?.character_id || characterDef?.id;
    if (!id) throw new TypeError('registerCharacter requires character_id or id');
    const record = {
      id,
      character_id: id,
      name: characterDef.name || id,
      design_version: characterDef.design_version ?? 1,
      immutable_traits: deepClone(characterDef.immutable_traits || []),
      mutable_traits: deepClone(characterDef.mutable_traits || []),
      allowed_variants: deepClone(characterDef.allowed_variants || []),
      default_wardrobe: characterDef.default_wardrobe || null,
      voice_id: characterDef.voice_id || null,
      reference_bundle: deepClone(characterDef.reference_bundle || []),
    };
    this.characters.set(id, record);
    this._audit('REGISTER_CHARACTER', { character_id: id, design_version: record.design_version });
    return deepClone(record);
  }

  registerLocation(locationDef) {
    const id = locationDef?.location_id || locationDef?.id;
    if (!id) throw new TypeError('registerLocation requires location_id or id');
    const record = {
      id,
      location_id: id,
      name: locationDef.name || id,
      design_version: locationDef.design_version ?? 1,
      anchors: deepClone(locationDef.anchors || locationDef.spatial_anchors || []),
      zones: deepClone(locationDef.zones || []),
      geometry: deepClone(locationDef.geometry || {}),
      default_lighting: deepClone(locationDef.default_lighting || null),
      reference_bundle: deepClone(locationDef.reference_bundle || []),
    };
    this.locations.set(id, record);
    this._audit('REGISTER_LOCATION', { location_id: id, anchors_count: record.anchors.length });
    return deepClone(record);
  }

  registerProp(propDef) {
    const id = propDef?.prop_id || propDef?.id;
    if (!id) throw new TypeError('registerProp requires prop_id or id');
    const record = {
      id,
      prop_id: id,
      name: propDef.name || id,
      design_version: propDef.design_version ?? 1,
      owner: propDef.owner ?? propDef.default_owner ?? null,
      position: propDef.position ?? propDef.default_position ?? null,
      state: propDef.state ?? propDef.default_state ?? 'intact',
      allowed_states: deepClone(propDef.allowed_states || []),
      reference_bundle: deepClone(propDef.reference_bundle || []),
    };
    this.props.set(id, record);
    this._audit('REGISTER_PROP', { prop_id: id, owner: record.owner, position: record.position, state: record.state });
    return deepClone(record);
  }

  /**
   * Registers a shot with explicit story_order, edit_order, generation_order,
   * expected_state_in, expected_state_out, predecessor/successor links, and asset dependencies.
   */
  registerShot(shotSpec) {
    const shotId = shotSpec?.shot_id || shotSpec?.id;
    if (!shotId) throw new TypeError('registerShot requires shot_id or id');

    const expectedIn = deepClone(shotSpec.expected_state_in || {});
    const expectedOut = deepClone(shotSpec.expected_state_out || {});
    const depAssetIds = new Set();

    for (const aid of (shotSpec.asset_ids || shotSpec.reference_asset_ids || [])) {
      if (aid) depAssetIds.add(aid);
    }
    for (const binding of (shotSpec.reference_bindings || [])) {
      if (binding?.asset_id) depAssetIds.add(binding.asset_id);
    }

    const record = {
      shot_id: shotId,
      story_order: Number(shotSpec.story_order ?? this.shots.size + 1),
      edit_order: Number(shotSpec.edit_order ?? shotSpec.story_order ?? this.shots.size + 1),
      generation_order: Number(shotSpec.generation_order ?? shotSpec.story_order ?? this.shots.size + 1),
      predecessor_shot_id: shotSpec.predecessor_shot_id || null,
      successor_shot_id: shotSpec.successor_shot_id || null,
      depends_on_shots: Array.isArray(shotSpec.depends_on_shots) ? [...shotSpec.depends_on_shots] : [],
      expected_state_in: expectedIn,
      expected_state_out: expectedOut,
      observed_state_out: null,
      state_in_hash: computeSha256Json(expectedIn),
      expected_state_out_hash: computeSha256Json(expectedOut),
      observed_state_out_hash: null,
      committed_take_id: null,
      continuity_constraints: deepClone(shotSpec.continuity_constraints || []),
      transition: deepClone(shotSpec.transition || null),
      transition_type: shotSpec.transition_type || shotSpec.transition?.type || null,
      allowed_change_reason: shotSpec.allowed_change_reason || shotSpec.transition?.approved_change_reason || null,
      asset_ids: Array.from(depAssetIds),
      status: 'ACTIVE',
      stale_reasons: [],
    };

    this.shots.set(shotId, record);

    // Wire asset -> shot dependencies
    for (const aid of depAssetIds) {
      if (!this.assetDependencies.has(aid)) this.assetDependencies.set(aid, new Set());
      this.assetDependencies.get(aid).add(shotId);
    }

    // Wire shot -> downstream shot graph
    const upstreamShots = new Set(record.depends_on_shots);
    if (record.predecessor_shot_id) upstreamShots.add(record.predecessor_shot_id);
    for (const upId of upstreamShots) {
      if (!this.shotDownstream.has(upId)) this.shotDownstream.set(upId, new Set());
      this.shotDownstream.get(upId).add(shotId);
    }
    if (record.successor_shot_id) {
      if (!this.shotDownstream.has(shotId)) this.shotDownstream.set(shotId, new Set());
      this.shotDownstream.get(shotId).add(record.successor_shot_id);
    }

    this._audit('REGISTER_SHOT', {
      shot_id: shotId,
      story_order: record.story_order,
      edit_order: record.edit_order,
      generation_order: record.generation_order,
      asset_count: record.asset_ids.length,
    });

    return deepClone(record);
  }

  /**
   * Registers a gate and its dependencies on assets and/or shots so STALE propagation marks it.
   */
  registerGate(gateId, { assetIds = [], shotIds = [], status = 'PASS' } = {}) {
    if (!gateId) throw new TypeError('registerGate requires gateId');
    const existing = this.gates.get(gateId);
    const record = existing || {
      gate_id: gateId,
      status,
      asset_ids: new Set(),
      shot_ids: new Set(),
      stale_reasons: [],
    };
    record.status = status;
    for (const a of assetIds) record.asset_ids.add(a);
    for (const s of shotIds) record.shot_ids.add(s);
    this.gates.set(gateId, record);
    return {
      gate_id: record.gate_id,
      status: record.status,
      asset_ids: Array.from(record.asset_ids),
      shot_ids: Array.from(record.shot_ids),
      stale_reasons: deepClone(record.stale_reasons),
    };
  }

  getShot(shotId) {
    const s = this.shots.get(shotId);
    return s ? deepClone(s) : null;
  }

  getGate(gateId) {
    const g = this.gates.get(gateId);
    if (!g) return null;
    return {
      gate_id: g.gate_id,
      status: g.status,
      asset_ids: Array.from(g.asset_ids),
      shot_ids: Array.from(g.shot_ids),
      stale_reasons: deepClone(g.stale_reasons),
    };
  }

  /**
   * Returns shots sorted by 'story' | 'edit' | 'generation' order (demonstrating decoupled timelines).
   */
  getShotsByOrder(orderType = 'story') {
    const fieldMap = {
      story: 'story_order',
      edit: 'edit_order',
      generation: 'generation_order',
    };
    const field = fieldMap[orderType];
    if (!field) throw new TypeError(`Invalid orderType "${orderType}" (expected story|edit|generation)`);
    return Array.from(this.shots.values())
      .sort((a, b) => (a[field] - b[field]) || a.shot_id.localeCompare(b.shot_id))
      .map((s) => deepClone(s));
  }

  /**
   * Commits observed_state_out for a shot ONLY when takeRecord.state === 'APPROVED'.
   * Never mutates expected_state_out. Rejects DRAFT/REJECTED/RENDERED/QC_REVIEW takes!
   */
  commitObservedState(shotId, takeRecord, observedState) {
    const shot = this.shots.get(shotId);
    if (!shot) {
      return {
        ok: false,
        code: 'SHOT_NOT_FOUND',
        shot_id: shotId,
        error: `Shot "${shotId}" is not registered in WorldStateEngine`,
      };
    }

    const takeState = takeRecord?.state || takeRecord?.status || null;
    if (!takeRecord || takeState !== 'APPROVED') {
      this._audit('COMMIT_OBSERVED_REJECTED', {
        shot_id: shotId,
        take_id: takeRecord?.take_id || null,
        take_state: takeState,
        code: 'UNAPPROVED_TAKE_CANNOT_COMMIT_STATE',
      });
      return {
        ok: false,
        code: 'UNAPPROVED_TAKE_CANNOT_COMMIT_STATE',
        shot_id: shotId,
        take_id: takeRecord?.take_id || null,
        take_state: takeState,
        error: `Only APPROVED takes may commit observed_state_out (got state="${takeState}")`,
      };
    }

    if (takeRecord.shot_id && takeRecord.shot_id !== shotId) {
      return {
        ok: false,
        code: 'TAKE_SHOT_MISMATCH',
        shot_id: shotId,
        take_id: takeRecord.take_id || null,
        error: `Take belongs to shot "${takeRecord.shot_id}", not "${shotId}"`,
      };
    }

    if (!observedState || typeof observedState !== 'object') {
      return {
        ok: false,
        code: 'INVALID_OBSERVED_STATE',
        shot_id: shotId,
        error: 'observedState must be a non-null object',
      };
    }

    const cloned = deepClone(observedState);
    const hash = computeSha256Json(cloned);
    shot.observed_state_out = cloned;
    shot.observed_state_out_hash = hash;
    shot.committed_take_id = takeRecord.take_id || null;

    this._audit('COMMIT_OBSERVED_STATE', {
      shot_id: shotId,
      take_id: shot.committed_take_id,
      observed_state_out_hash: hash,
    });

    return {
      ok: true,
      code: 'OBSERVED_STATE_COMMITTED',
      shot_id: shotId,
      take_id: shot.committed_take_id,
      observed_state_out_hash: hash,
    };
  }

  /**
   * Compares previous shot output state (prefers committed observed_state_out, falls back to expected_state_out)
   * against next shot's observed or planned start state across characters, props, location/lighting, and camera/eyeline.
   * Respects approved explicit transitions (time_jump, flashback, scene_change, magic_transform with approved_change_reason).
   */
  checkCrossShotContinuity(prevShotId, nextShotId, observedOrPlannedStart = null, opts = {}) {
    const prevShot = this.shots.get(prevShotId);
    const nextShot = this.shots.get(nextShotId);

    if (!prevShot) {
      return {
        verdict: 'REVIEW',
        baseline_source: null,
        prev_shot_id: prevShotId,
        next_shot_id: nextShotId,
        transition_applied: null,
        reason_codes: ['PREVIOUS_SHOT_NOT_FOUND'],
        violations: [],
      };
    }

    const baselineSource = prevShot.observed_state_out ? 'observed' : 'expected';
    const prevOut = prevShot.observed_state_out || prevShot.expected_state_out;
    const nextStart = observedOrPlannedStart || nextShot?.expected_state_in || null;

    if (!prevOut || !nextStart) {
      return {
        verdict: 'REVIEW',
        baseline_source: baselineSource,
        prev_shot_id: prevShotId,
        next_shot_id: nextShotId,
        transition_applied: null,
        reason_codes: ['INCOMPLETE_STATE_EVIDENCE'],
        violations: [],
      };
    }

    const transition = resolveApprovedTransition(nextShot, nextStart, opts);
    const tType = transition?.type || null;
    const affectedSet = transition?.affected_entities ? new Set(transition.affected_entities) : null;

    const isEntityMagicExempt = (entityId) =>
      tType === 'magic_transform' && (!affectedSet || affectedSet.has(entityId));

    const exemptEnvironment = tType === 'scene_change' || tType === 'time_jump' || tType === 'flashback';
    const exemptLightingTime = tType === 'scene_change' || tType === 'time_jump' || tType === 'flashback';
    const exemptWardrobe = tType === 'time_jump' || tType === 'flashback';
    const exemptPropPosition = tType === 'time_jump' || tType === 'flashback';
    const exemptCameraAxis = tType === 'scene_change' || tType === 'time_jump' || tType === 'flashback';
    const exemptCharacterCount = tType === 'scene_change' || tType === 'time_jump' || tType === 'flashback';

    const violations = [];
    const addViolation = (failure_class, entity_id, field, expected, observed, severity = 'major') => {
      violations.push({ failure_class, entity_id, field, expected, observed, severity });
    };

    // 1. Characters: identity, count, costume/wardrobe, canonical immutable traits
    const prevChars = normalizeCharactersMap(prevOut.characters);
    const nextChars = normalizeCharactersMap(nextStart.characters);
    const prevCharIds = Object.keys(prevChars);
    const nextCharIds = Object.keys(nextChars);

    if (!exemptCharacterCount && prevCharIds.length > 0 && nextCharIds.length > 0) {
      for (const cid of nextCharIds) {
        if (!prevChars[cid] && !isEntityMagicExempt(cid)) {
          addViolation('FC_EXTRA_ENTITY', cid, 'presence', 'absent', 'present', 'major');
        }
      }
      if (prevOut.character_count !== undefined && nextStart.character_count !== undefined
          && prevOut.character_count !== nextStart.character_count) {
        addViolation('FC_EXTRA_ENTITY', 'scene_cast', 'character_count', prevOut.character_count, nextStart.character_count, 'major');
      }
    }

    for (const cid of nextCharIds) {
      const nextC = nextChars[cid];
      const prevC = prevChars[cid];
      const canonC = this.characters.get(cid);

      // Character count for group entities (e.g. THE_PIPS count = 5)
      if (prevC && prevC.count !== undefined && nextC.count !== undefined && prevC.count !== nextC.count) {
        if (!isEntityMagicExempt(cid) && !exemptCharacterCount) {
          addViolation('FC_EXTRA_ENTITY', cid, 'count', prevC.count, nextC.count, 'critical');
        }
      }

      // Identity / design_version / form
      if (prevC && prevC.identity_hash && nextC.identity_hash && prevC.identity_hash !== nextC.identity_hash) {
        if (!isEntityMagicExempt(cid)) {
          addViolation('FC_FACE_IDENTITY', cid, 'identity_hash', prevC.identity_hash, nextC.identity_hash, 'critical');
        }
      }
      if (prevC && prevC.design_version !== undefined && nextC.design_version !== undefined && prevC.design_version !== nextC.design_version) {
        if (!isEntityMagicExempt(cid)) {
          addViolation('FC_FACE_IDENTITY', cid, 'design_version', prevC.design_version, nextC.design_version, 'critical');
        }
      }
      if (prevC && prevC.form && nextC.form && prevC.form !== nextC.form) {
        if (!isEntityMagicExempt(cid)) {
          addViolation('FC_FACE_IDENTITY', cid, 'form', prevC.form, nextC.form, 'critical');
        }
      }

      // Canonical immutable trait overrides (e.g. fur color altered without magic_transform)
      if (canonC && nextC.immutable_overrides && Object.keys(nextC.immutable_overrides).length > 0) {
        if (!isEntityMagicExempt(cid)) {
          addViolation('FC_FACE_IDENTITY', cid, 'immutable_traits', canonC.immutable_traits, nextC.immutable_overrides, 'critical');
        }
      }

      // Costume / wardrobe drift
      const prevCostume = prevC?.costume ?? prevC?.wardrobe;
      const nextCostume = nextC?.costume ?? nextC?.wardrobe;
      if (prevCostume !== undefined && nextCostume !== undefined && prevCostume !== nextCostume) {
        if (!exemptWardrobe && !isEntityMagicExempt(cid)) {
          addViolation('FC_WARDROBE_DRIFT', cid, 'costume', prevCostume, nextCostume, 'major');
        }
      }
    }

    // 2. Props: ownership, position, state (SOP V3 T16 + MED-05: detect vanished props when nextStart.props is explicitly present!)
    const prevProps = normalizePropsMap(prevOut.props);
    const nextPropsProvided = nextStart.props !== undefined && nextStart.props !== null;
    const nextProps = normalizePropsMap(nextStart.props);

    for (const [pid, prevP] of Object.entries(prevProps)) {
      const nextP = nextProps[pid];
      if (exemptPropPosition || isEntityMagicExempt(pid)) continue;
      if (!nextP) {
        if (nextPropsProvided) {
          addViolation('FC_PROP_CONTINUITY', pid, 'presence', prevP.position || prevP.owner || 'present', 'missing_from_next_start', 'major');
        }
        continue;
      }

      if (prevP.owner !== undefined && nextP.owner !== undefined && prevP.owner !== nextP.owner) {
        addViolation('FC_PROP_CONTINUITY', pid, 'owner', prevP.owner, nextP.owner, 'critical');
      }
      if (prevP.position !== undefined && nextP.position !== undefined && prevP.position !== nextP.position) {
        addViolation('FC_PROP_CONTINUITY', pid, 'position', prevP.position, nextP.position, 'critical');
      }
      if (prevP.state !== undefined && nextP.state !== undefined && prevP.state !== nextP.state) {
        addViolation('FC_PROP_CONTINUITY', pid, 'state', prevP.state, nextP.state, 'major');
      }
    }

    // 3. Location / Lighting / Time / Weather
    const prevLocId = typeof prevOut.location === 'string' ? prevOut.location : prevOut.location?.id;
    const nextLocId = typeof nextStart.location === 'string' ? nextStart.location : nextStart.location?.id;
    if (!exemptEnvironment && prevLocId && nextLocId && prevLocId !== nextLocId) {
      addViolation('FC_ENVIRONMENT_DRIFT', nextLocId, 'location', prevLocId, nextLocId, 'major');
    }

    const prevLight = typeof prevOut.lighting === 'string' ? prevOut.lighting : prevOut.lighting?.mood || prevOut.lighting?.key_direction;
    const nextLight = typeof nextStart.lighting === 'string' ? nextStart.lighting : nextStart.lighting?.mood || nextStart.lighting?.key_direction;
    if (!exemptLightingTime && prevLight && nextLight && prevLight !== nextLight) {
      addViolation('FC_ENVIRONMENT_DRIFT', nextLocId || 'environment', 'lighting', prevLight, nextLight, 'major');
    }

    const prevTime = prevOut.time || prevOut.location?.time;
    const nextTime = nextStart.time || nextStart.location?.time;
    if (!exemptLightingTime && prevTime && nextTime && prevTime !== nextTime) {
      addViolation('FC_ENVIRONMENT_DRIFT', nextLocId || 'environment', 'time', prevTime, nextTime, 'major');
    }

    // 4. Screen direction / Eyeline / 180-degree Axis
    const prevCam = prevOut.camera || {};
    const nextCam = nextStart.camera || {};
    const prevDir = prevOut.screen_direction ?? prevCam.screen_direction;
    const nextDir = nextStart.screen_direction ?? nextCam.screen_direction;
    if (!exemptCameraAxis && prevDir && nextDir && prevDir !== nextDir) {
      addViolation('FC_CUT_DISCONTINUITY', nextShotId, 'screen_direction', prevDir, nextDir, 'major');
    }

    const prevEye = prevOut.eyeline ?? prevCam.eyeline;
    const nextEye = nextStart.eyeline ?? nextCam.eyeline;
    if (!exemptCameraAxis && prevEye && nextEye && prevEye !== nextEye) {
      addViolation('FC_CUT_DISCONTINUITY', nextShotId, 'eyeline', prevEye, nextEye, 'major');
    }

    const prevAxis = prevOut.axis_side ?? prevCam.axis_side;
    const nextAxis = nextStart.axis_side ?? nextCam.axis_side;
    if (!exemptCameraAxis && prevAxis && nextAxis && prevAxis !== nextAxis) {
      addViolation('FC_CUT_DISCONTINUITY', nextShotId, 'axis_side', prevAxis, nextAxis, 'major');
    }

    let verdict = 'PASS';
    if (violations.some((v) => v.severity === 'critical' || v.severity === 'major')) {
      verdict = 'FAIL';
    } else if (violations.length > 0 || opts.uncertain === true) {
      verdict = 'REVIEW';
    }

    return {
      verdict,
      ok: verdict === 'PASS',
      baseline_source: baselineSource,
      prev_shot_id: prevShotId,
      next_shot_id: nextShotId,
      transition_applied: transition,
      violations,
    };
  }

  /**
   * Dependency Graph & STALE Invalidation (SOP V3 Section 5.6, T17).
   * Finds every direct AND transitive downstream shot + linked gate depending on `assetId`
   * and marks them STALE with an audit log entry. NEVER triggers auto-render!
   */
  invalidateOnAssetChange(assetId, newVersion, reason = 'asset_version_changed', { actor = 'system' } = {}) {
    if (!assetId) throw new TypeError('invalidateOnAssetChange requires assetId');

    const invalidatedAt = new Date().toISOString();
    const directShots = Array.from(this.assetDependencies.get(assetId) || []).sort();
    const visited = new Map(); // shotId -> depth (0 = direct, >=1 = transitive)
    const queue = [];

    for (const sid of directShots) {
      visited.set(sid, 0);
      queue.push({ shotId: sid, depth: 0 });
    }

    while (queue.length > 0) {
      const { shotId, depth } = queue.shift();
      const downstream = this.shotDownstream.get(shotId);
      if (!downstream) continue;
      for (const nextId of downstream) {
        if (!visited.has(nextId)) {
          visited.set(nextId, depth + 1);
          queue.push({ shotId: nextId, depth: depth + 1 });
        }
      }
    }

    const transitiveShots = [];
    const invalidatedShots = [];

    for (const [sid, depth] of visited.entries()) {
      const shot = this.shots.get(sid);
      if (!shot) continue;
      shot.status = 'STALE';
      shot.stale_reasons.push({
        asset_id: assetId,
        new_version: newVersion,
        reason,
        depth,
        invalidated_at: invalidatedAt,
      });
      invalidatedShots.push(sid);
      if (depth > 0) transitiveShots.push(sid);
    }

    invalidatedShots.sort();
    transitiveShots.sort();

    // Mark affected gates STALE
    const invalidatedShotSet = new Set(invalidatedShots);
    const invalidatedGates = [];
    for (const gate of this.gates.values()) {
      const dependsOnAsset = gate.asset_ids.has(assetId);
      const dependsOnInvalidatedShot = Array.from(gate.shot_ids).some((sid) => invalidatedShotSet.has(sid));
      if (dependsOnAsset || dependsOnInvalidatedShot) {
        gate.status = 'STALE';
        gate.stale_reasons.push({
          asset_id: assetId,
          new_version: newVersion,
          reason,
          invalidated_at: invalidatedAt,
        });
        invalidatedGates.push(gate.gate_id);
      }
    }
    invalidatedGates.sort();

    const auditEntry = this._audit('INVALIDATE_ON_ASSET_CHANGE', {
      actor,
      asset_id: assetId,
      new_version: newVersion,
      reason,
      direct_shots: directShots,
      transitive_shots: transitiveShots,
      invalidated_shots: invalidatedShots,
      invalidated_gates: invalidatedGates,
      auto_render_triggered: false,
    });

    return {
      ok: true,
      asset_id: assetId,
      new_version: newVersion,
      reason,
      invalidated_at: invalidatedAt,
      auto_render_triggered: false,
      direct_shots: directShots,
      transitive_shots: transitiveShots,
      invalidated_shots: invalidatedShots,
      invalidated_gates: invalidatedGates,
      audit_event_id: auditEntry.event_id,
    };
  }
}
