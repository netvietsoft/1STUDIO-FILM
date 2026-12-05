/**
 * FilmOS SOP V3.0 — Provider Capability Registry & Router Ranker (Task A05 / B01)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Rules:
 * - UNKNOWN / undefined / null capability is NEVER coerced to true.
 * - Ranking filters Rights -> Capabilities -> Budget -> Verified Metrics FIRST.
 * - Formula: score = w_quality*quality + w_reliability*first_pass_rate
 *                    - w_cost*normalized_cost - w_latency*normalized_latency
 */

export const UNKNOWN_VALUE = 'UNKNOWN';

const DISALLOWED_RIGHTS_ALWAYS = new Set(['UNKNOWN', 'REVOKED', 'EXPIRED', 'PROHIBITED']);
const COMMERCIAL_PRODUCTION_ALLOWED = new Set([
  'APPROVED_COMMERCIAL',
  'APPROVED_LOCAL',
  'OWNED_ORIGINAL'
]);

const DEFAULT_WEIGHTS = Object.freeze({
  w_quality: 0.40,
  w_reliability: 0.35,
  w_cost: 0.15,
  w_latency: 0.10
});

export const DEFAULT_CAPABILITY_PROFILES = Object.freeze([
  Object.freeze({
    provider_id: 'mock-deterministic-v1',
    model_id: 'mock-video-v1',
    version: '1.0.0',
    transport: 'offline_mock',
    verified_at: '2026-12-05T00:00:00Z',
    expires_at: '2027-12-05T00:00:00Z',
    supported_modes: ['I2V', 'T2V', 'start_end'],
    max_ref_count: 3,
    accepted_ref_roles: [
      'character_identity',
      'location',
      'prop',
      'start_frame',
      'target_end_frame'
    ],
    start_end_support: true,
    max_concurrency: 4,
    native_audio: true,
    seed_support: true,
    duration_options: [4, 5, 8, 10],
    aspect_ratios: ['16:9', '9:16', '1:1'],
    fps_options: [24, 30],
    price_basis: { unit: 'mock_credit', unit_cost: 0, currency: 'MOCK_CREDITS' },
    commercial_status: 'TEST_ONLY',
    license_terms_ref: 'INTERNAL-MOCK-TEST-ONLY',
    unsupported_features: [],
    metrics: {
      verified: true,
      support: 100,
      quality: 0.90,
      first_pass_rate: 0.95,
      normalized_cost: 0.0,
      normalized_latency: 0.01
    }
  }),
  Object.freeze({
    provider_id: 'google-flow-veo31-extension',
    model_id: 'veo-3.1-flow',
    version: '1.7.0',
    transport: 'executor_extension',
    upstream_tool: 'TOOLS/ExtentionVideo',
    verified_at: '2026-12-05T00:00:00Z',
    expires_at: '2027-06-05T00:00:00Z',
    supported_modes: ['I2V', 'T2V'],
    max_ref_count: 3,
    accepted_ref_roles: [
      'character_identity',
      'location',
      'prop',
      'start_frame'
    ],
    start_end_support: false,
    max_concurrency: 2,
    native_audio: true,
    seed_support: UNKNOWN_VALUE,
    duration_options: [8],
    aspect_ratios: ['16:9', '9:16', '1:1'],
    fps_options: [24],
    rate_limits: {
      min_submit_stagger_sec: 30,
      recommended_submit_stagger_sec: 45,
      cooldown_on_unusual_activity_sec: 3600
    },
    price_basis: { unit: 'subscription_credit', unit_cost: null, currency: 'UNKNOWN' },
    commercial_status: 'VERIFY_PROVIDER_TERMS',
    license_terms_ref: 'VERIFY-GOOGLE-FLOW-VEO-TERMS',
    unsupported_features: ['start_end', 'deterministic_seed', 'single_job_cancel'],
    metrics: {
      verified: false,
      support: 0,
      quality: null,
      first_pass_rate: null,
      normalized_cost: null,
      normalized_latency: null
    }
  }),
  Object.freeze({
    provider_id: 'local-ffmpeg-stub-v1',
    model_id: 'ffmpeg-animatic-v1',
    version: '1.0.0',
    transport: 'local_cli',
    verified_at: '2026-12-05T00:00:00Z',
    expires_at: '2027-12-05T00:00:00Z',
    supported_modes: ['animatic'],
    max_ref_count: 10,
    accepted_ref_roles: [
      'character_identity',
      'location',
      'prop',
      'start_frame',
      'target_end_frame',
      'shot_storyboard',
      'shot_composition',
      'lighting_reference',
      'color_reference',
      'style_reference'
    ],
    start_end_support: true,
    max_concurrency: 3,
    native_audio: true,
    seed_support: true,
    duration_options: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15],
    aspect_ratios: ['16:9', '9:16', '1:1'],
    fps_options: [24, 25, 30],
    price_basis: { unit: 'local_compute_hour', unit_cost: 0.05, currency: 'USD' },
    commercial_status: 'APPROVED_LOCAL',
    license_terms_ref: 'FFMPEG-LOCAL-CLI-PROCESS-BOUNDARY',
    unsupported_features: ['I2V', 'T2V'],
    metrics: {
      verified: true,
      support: 25,
      quality: 0.78,
      first_pass_rate: 1.0,
      normalized_cost: 0.02,
      normalized_latency: 0.05
    }
  })
]);

function cloneProfile(profile) {
  return JSON.parse(JSON.stringify(profile));
}

function isUnknown(val) {
  return (
    val === undefined ||
    val === null ||
    (typeof val === 'string' && val.trim().toUpperCase() === UNKNOWN_VALUE)
  );
}

/**
 * Strictly check whether a provider profile supports a capability.
 * UNKNOWN / undefined / null is NEVER coerced to true.
 */
export function hasCapability(profile, capabilityName, value = undefined) {
  if (!profile || typeof profile !== 'object') {
    return {
      supported: false,
      reason: 'PROVIDER_NOT_FOUND',
      capability: capabilityName,
      detail: 'Capability profile is missing or invalid'
    };
  }
  const cap = String(capabilityName || '').trim();
  if (!cap) {
    return {
      supported: false,
      reason: 'CAPABILITY_UNKNOWN',
      capability: cap,
      detail: 'Empty capability name'
    };
  }

  // Normalized special checks
  if (cap === 'mode' || cap === 'supported_modes') {
    const modes = profile.supported_modes;
    if (isUnknown(modes) || !Array.isArray(modes)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'supported_modes is unknown' };
    }
    if (value === undefined) {
      return { supported: modes.length > 0, reason: modes.length > 0 ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, value: modes };
    }
    if (isUnknown(value)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'Requested mode is unknown' };
    }
    const reqUpper = String(value).trim().toUpperCase();
    const ok = modes.some(m => String(m).trim().toUpperCase() === reqUpper);
    return {
      supported: ok,
      reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED',
      capability: cap,
      requested: value,
      allowed: modes
    };
  }

  if (cap === 'ref_role' || cap === 'accepted_ref_roles') {
    const roles = profile.accepted_ref_roles;
    if (isUnknown(roles) || !Array.isArray(roles)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'accepted_ref_roles is unknown' };
    }
    if (value === undefined) {
      return { supported: roles.length > 0, reason: roles.length > 0 ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, value: roles };
    }
    const ok = roles.includes(value);
    return {
      supported: ok,
      reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED',
      capability: cap,
      requested: value,
      allowed: roles
    };
  }

  if (cap === 'ref_count' || cap === 'max_ref_count') {
    const maxRefs = profile.max_ref_count;
    if (isUnknown(maxRefs) || typeof maxRefs !== 'number' || !Number.isFinite(maxRefs)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'max_ref_count is unknown' };
    }
    const requested = value === undefined ? 1 : Number(value);
    if (!Number.isFinite(requested) || requested < 0) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'Requested ref_count is invalid' };
    }
    const ok = requested <= maxRefs;
    return {
      supported: ok,
      reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_EXCEEDED',
      capability: cap,
      requested,
      max_allowed: maxRefs
    };
  }

  if (cap === 'duration' || cap === 'duration_options') {
    const opts = profile.duration_options;
    if (isUnknown(opts) || !Array.isArray(opts)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'duration_options is unknown' };
    }
    if (value === undefined) {
      return { supported: opts.length > 0, reason: opts.length > 0 ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, value: opts };
    }
    const ok = opts.includes(Number(value));
    return {
      supported: ok,
      reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED',
      capability: cap,
      requested: Number(value),
      allowed: opts
    };
  }

  if (cap === 'aspect_ratio' || cap === 'aspect_ratios') {
    const ratios = profile.aspect_ratios;
    if (isUnknown(ratios) || !Array.isArray(ratios)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'aspect_ratios is unknown' };
    }
    if (value === undefined) {
      return { supported: ratios.length > 0, reason: ratios.length > 0 ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, value: ratios };
    }
    const ok = ratios.includes(String(value));
    return {
      supported: ok,
      reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED',
      capability: cap,
      requested: value,
      allowed: ratios
    };
  }

  if (cap === 'concurrency' || cap === 'max_concurrency') {
    const maxConc = profile.max_concurrency;
    if (isUnknown(maxConc) || typeof maxConc !== 'number' || !Number.isFinite(maxConc)) {
      return { supported: false, reason: 'CAPABILITY_UNKNOWN', capability: cap, detail: 'max_concurrency is unknown' };
    }
    const requested = value === undefined ? 1 : Number(value);
    const ok = Number.isFinite(requested) && requested <= maxConc;
    return {
      supported: ok,
      reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_EXCEEDED',
      capability: cap,
      requested,
      max_allowed: maxConc
    };
  }

  // Generic capability property check — NEVER coerce UNKNOWN/undefined/null to true
  const raw = profile[cap];
  if (isUnknown(raw)) {
    return {
      supported: false,
      reason: 'CAPABILITY_UNKNOWN',
      capability: cap,
      detail: `Capability "${cap}" is UNKNOWN or undefined on provider "${profile.provider_id}"`
    };
  }
  if (typeof raw === 'boolean') {
    return {
      supported: raw === true,
      reason: raw === true ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED',
      capability: cap,
      value: raw
    };
  }
  if (Array.isArray(raw)) {
    if (value !== undefined) {
      const ok = raw.includes(value);
      return { supported: ok, reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, requested: value, allowed: raw };
    }
    return { supported: raw.length > 0, reason: raw.length > 0 ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, value: raw };
  }
  if (typeof raw === 'number' && value !== undefined) {
    const ok = Number(value) <= raw;
    return { supported: ok, reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_EXCEEDED', capability: cap, requested: Number(value), max_allowed: raw };
  }
  if (value !== undefined) {
    const ok = raw === value;
    return { supported: ok, reason: ok ? 'CAPABILITY_SUPPORTED' : 'CAPABILITY_UNSUPPORTED', capability: cap, requested: value, actual: raw };
  }
  return {
    supported: false,
    reason: 'CAPABILITY_UNKNOWN',
    capability: cap,
    detail: `Non-boolean capability "${cap}" requires explicit expected value`
  };
}

function resolveWeights(weights = {}) {
  const wq = Number(weights.w_quality ?? weights.quality ?? DEFAULT_WEIGHTS.w_quality);
  const wr = Number(weights.w_reliability ?? weights.reliability ?? DEFAULT_WEIGHTS.w_reliability);
  const wc = Number(weights.w_cost ?? weights.cost ?? DEFAULT_WEIGHTS.w_cost);
  const wl = Number(weights.w_latency ?? weights.latency ?? DEFAULT_WEIGHTS.w_latency);
  return {
    w_quality: Number.isFinite(wq) ? wq : DEFAULT_WEIGHTS.w_quality,
    w_reliability: Number.isFinite(wr) ? wr : DEFAULT_WEIGHTS.w_reliability,
    w_cost: Number.isFinite(wc) ? wc : DEFAULT_WEIGHTS.w_cost,
    w_latency: Number.isFinite(wl) ? wl : DEFAULT_WEIGHTS.w_latency
  };
}

/**
 * Filter rights, capabilities, budget, and verified metrics FIRST; then rank via SOP V3.0 formula.
 */
export function rankProviders(candidates, requirements = {}, weights = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const req = requirements || {};
  const w = resolveWeights(weights);
  const nowMs = req.now ? Date.parse(req.now) : Date.now();
  const requireVerifiedMetrics = req.requireVerifiedMetrics === true;
  const commercialRequired = req.commercialRequired === true;
  const allowedCommercial = Array.isArray(req.allowedCommercialStatuses)
    ? new Set(req.allowedCommercialStatuses)
    : null;

  const ranked = [];
  const rejected = [];

  for (const profile of list) {
    const pid = profile?.provider_id || 'UNKNOWN_PROVIDER';
    const reasons = [];

    if (!profile || typeof profile !== 'object') {
      rejected.push({ provider_id: pid, reasons: ['INVALID_PROFILE'] });
      continue;
    }

    // 1. Rights & Expiry filter
    const commStatus = String(profile.commercial_status || UNKNOWN_VALUE).toUpperCase();
    if (DISALLOWED_RIGHTS_ALWAYS.has(commStatus)) {
      reasons.push(`RIGHTS_BLOCKED:${commStatus}`);
    } else if (commercialRequired && !COMMERCIAL_PRODUCTION_ALLOWED.has(commStatus)) {
      reasons.push(`COMMERCIAL_STATUS_NOT_APPROVED:${commStatus}`);
    } else if (allowedCommercial && !allowedCommercial.has(commStatus)) {
      reasons.push(`COMMERCIAL_STATUS_DISALLOWED:${commStatus}`);
    }

    if (profile.expires_at && Number.isFinite(Date.parse(profile.expires_at))) {
      if (Date.parse(profile.expires_at) <= nowMs) {
        reasons.push('CAPABILITY_PROFILE_EXPIRED');
      }
    }

    // 2. Capability filters
    if (req.mode) {
      const check = hasCapability(profile, 'mode', req.mode);
      if (!check.supported) reasons.push(`MODE:${check.reason}:${req.mode}`);
    }
    if (req.requiredRefCount !== undefined) {
      const check = hasCapability(profile, 'ref_count', req.requiredRefCount);
      if (!check.supported) reasons.push(`REF_COUNT:${check.reason}:${req.requiredRefCount}`);
    }
    if (Array.isArray(req.requiredRefRoles)) {
      for (const role of req.requiredRefRoles) {
        const check = hasCapability(profile, 'ref_role', role);
        if (!check.supported) reasons.push(`REF_ROLE:${check.reason}:${role}`);
      }
    }
    if (req.startEndRequired === true) {
      const check = hasCapability(profile, 'start_end_support');
      if (!check.supported) reasons.push(`START_END:${check.reason}`);
    }
    if (req.nativeAudioRequired === true) {
      const check = hasCapability(profile, 'native_audio');
      if (!check.supported) reasons.push(`NATIVE_AUDIO:${check.reason}`);
    }
    if (req.durationSeconds !== undefined) {
      const check = hasCapability(profile, 'duration', req.durationSeconds);
      if (!check.supported) reasons.push(`DURATION:${check.reason}:${req.durationSeconds}`);
    }
    if (req.aspectRatio !== undefined) {
      const check = hasCapability(profile, 'aspect_ratio', req.aspectRatio);
      if (!check.supported) reasons.push(`ASPECT_RATIO:${check.reason}:${req.aspectRatio}`);
    }
    if (Array.isArray(req.requiredCapabilities)) {
      for (const capName of req.requiredCapabilities) {
        const check = hasCapability(profile, capName);
        if (!check.supported) reasons.push(`CAPABILITY:${capName}:${check.reason}`);
      }
    }

    // 3. Budget filter
    if (req.maxBudget !== undefined && Number.isFinite(Number(req.maxBudget))) {
      const estMap = req.estimatesByProvider || {};
      const est = estMap[pid] !== undefined ? estMap[pid] : profile.price_basis?.unit_cost;
      if (est === null || est === undefined || !Number.isFinite(Number(est))) {
        reasons.push('BUDGET_ESTIMATE_UNKNOWN');
      } else if (Number(est) > Number(req.maxBudget)) {
        reasons.push(`BUDGET_EXCEEDED:${est}>${req.maxBudget}`);
      }
    }

    // 4. Verified benchmark metrics gate
    const m = profile.metrics || {};
    const hasMetrics =
      m.verified === true &&
      Number.isFinite(Number(m.quality)) &&
      Number.isFinite(Number(m.first_pass_rate)) &&
      Number.isFinite(Number(m.normalized_cost)) &&
      Number.isFinite(Number(m.normalized_latency));

    if (requireVerifiedMetrics && !hasMetrics) {
      reasons.push('UNVERIFIED_BENCHMARK_METRICS');
    }

    if (reasons.length > 0) {
      rejected.push({ provider_id: pid, reasons });
      continue;
    }

    // 5. SOP V3.0 Ranking formula
    const quality = hasMetrics ? Number(m.quality) : 0;
    const firstPassRate = hasMetrics ? Number(m.first_pass_rate) : 0;
    const normalizedCost = hasMetrics ? Number(m.normalized_cost) : 1;
    const normalizedLatency = hasMetrics ? Number(m.normalized_latency) : 1;

    const score = Number(
      (
        w.w_quality * quality +
        w.w_reliability * firstPassRate -
        w.w_cost * normalizedCost -
        w.w_latency * normalizedLatency
      ).toFixed(6)
    );

    ranked.push({
      provider_id: pid,
      score,
      verified_metrics: hasMetrics,
      breakdown: {
        quality_term: Number((w.w_quality * quality).toFixed(6)),
        reliability_term: Number((w.w_reliability * firstPassRate).toFixed(6)),
        cost_penalty: Number((w.w_cost * normalizedCost).toFixed(6)),
        latency_penalty: Number((w.w_latency * normalizedLatency).toFixed(6))
      },
      profile: cloneProfile(profile)
    });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.provider_id.localeCompare(b.provider_id);
  });

  return {
    ok: ranked.length > 0,
    weights: w,
    ranked,
    rejected
  };
}

export class CapabilityRegistry {
  constructor(initialProfiles = DEFAULT_CAPABILITY_PROFILES) {
    this._profiles = new Map();
    if (Array.isArray(initialProfiles)) {
      for (const p of initialProfiles) {
        if (p && p.provider_id) {
          this.register(p);
        }
      }
    }
  }

  register(profile) {
    if (!profile || typeof profile !== 'object' || !profile.provider_id) {
      throw new Error('CapabilityProfile requires a valid provider_id');
    }
    this._profiles.set(String(profile.provider_id), cloneProfile(profile));
    return this.get(profile.provider_id);
  }

  get(providerId) {
    const p = this._profiles.get(String(providerId || ''));
    return p ? cloneProfile(p) : null;
  }

  list() {
    return [...this._profiles.values()].map(cloneProfile);
  }

  remove(providerId) {
    return this._profiles.delete(String(providerId || ''));
  }

  hasCapability(providerOrId, capabilityName, value = undefined) {
    const profile =
      typeof providerOrId === 'string'
        ? this._profiles.get(providerOrId)
        : providerOrId;
    return hasCapability(profile, capabilityName, value);
  }

  rankProviders(candidates, requirements = {}, weights = {}) {
    let resolved;
    if (!candidates) {
      resolved = this.list();
    } else {
      resolved = candidates.map(c =>
        typeof c === 'string' ? this.get(c) || { provider_id: c, commercial_status: UNKNOWN_VALUE } : c
      );
    }
    return rankProviders(resolved, requirements, weights);
  }
}

export default CapabilityRegistry;
