/**
 * FilmOS SOP V3.0 — 7-Layer Commercial Rights & Consent Ledger
 * Enforces fail-closed legal/IP gate (SOP V3 Section 8.2, T19).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import { RIGHTS_LAYERS, RIGHTS_STATUSES } from '../contracts/validator.mjs';

export { RIGHTS_LAYERS, RIGHTS_STATUSES };

const COMMERCIAL_USAGES = new Set(['commercial', 'production', 'release', 'publish', 'client_work']);

function normalizeLayerEntry(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    return { status: raw };
  }
  if (typeof raw === 'object') {
    return raw;
  }
  return null;
}

/**
 * Verifies a 7-layer RightsRecord fail-closed against the requested usage and current time.
 *
 * @param {object} rightsRecord
 * @param {object} [opts]
 * @param {'production'|'commercial'|'research'|'internal_test'|'draft'} [opts.usage='production']
 * @param {Date|string|number} [opts.now=new Date()]
 * @param {string[]|null} [opts.requiredLayers=null]
 * @param {string|null} [opts.territory=null]
 */
export function verifyAssetRights(rightsRecord, {
  usage = 'production',
  now = new Date(),
  requiredLayers = null,
  territory = null,
} = {}) {
  const checkedAt = new Date(now);
  const nowMs = checkedAt.getTime();
  const isCommercialUse = COMMERCIAL_USAGES.has(String(usage || 'production').toLowerCase());

  const violations = [];
  const reasonCodes = [];
  const checkedLayers = {};

  if (!rightsRecord || typeof rightsRecord !== 'object') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      failure_class: 'FC_RIGHTS_UNKNOWN',
      reason_codes: ['MISSING_RIGHTS_RECORD'],
      violations: [{ layer: 'global', code: 'MISSING_RIGHTS_RECORD', detail: 'Asset has no RightsRecord attached' }],
      checked_layers: checkedLayers,
      checked_at: checkedAt.toISOString(),
    };
  }

  const pushViolation = (layer, code, detail) => {
    violations.push({ layer, code, detail });
    if (!reasonCodes.includes(code)) reasonCodes.push(code);
  };

  // 1. Provenance checks
  if (!rightsRecord.source || !String(rightsRecord.source).trim()) {
    pushViolation('global', 'MISSING_RIGHTS_SOURCE', 'RightsRecord missing provenance source');
  }
  if (!rightsRecord.license || !String(rightsRecord.license).trim()) {
    pushViolation('global', 'MISSING_RIGHTS_LICENSE', 'RightsRecord missing license declaration');
  }

  // 2. Helper to evaluate a status + expiry at either global or layer scope
  const evaluateStatus = (scope, status, expiresAt, extra = {}) => {
    if (!status || !RIGHTS_STATUSES.includes(status)) {
      pushViolation(scope, 'RIGHTS_STATUS_INVALID', `Invalid or missing rights status "${status}"`);
      return;
    }
    if (status === 'UNKNOWN') {
      pushViolation(scope, 'RIGHTS_UNKNOWN', `Rights status is UNKNOWN on ${scope}`);
      return;
    }
    if (status === 'REVOKED') {
      pushViolation(scope, 'RIGHTS_REVOKED', `Rights have been REVOKED on ${scope}`);
      return;
    }
    if (status === 'EXPIRED') {
      pushViolation(scope, 'RIGHTS_EXPIRED', `Rights status is EXPIRED on ${scope}`);
      return;
    }
    if (expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (!Number.isFinite(expMs)) {
        pushViolation(scope, 'INVALID_RIGHTS_EXPIRY', `Unparseable expires_at "${expiresAt}" on ${scope}`);
      } else if (expMs <= nowMs) {
        pushViolation(scope, 'RIGHTS_EXPIRED', `Rights expired at ${expiresAt} on ${scope}`);
      }
    }
    if (status === 'RESEARCH_ONLY' && isCommercialUse) {
      pushViolation(scope, 'RESEARCH_ONLY_IN_COMMERCIAL', `RESEARCH_ONLY asset cannot be used for "${usage}" on ${scope}`);
    }
    if (status === 'RESTRICTED' && isCommercialUse) {
      const allowed = Array.isArray(extra.allowed_uses)
        ? extra.allowed_uses
        : (Array.isArray(rightsRecord.allowed_uses) ? rightsRecord.allowed_uses : []);
      if (!allowed.includes(usage) && !allowed.includes('commercial')) {
        pushViolation(scope, 'RIGHTS_RESTRICTED', `RESTRICTED rights on ${scope} do not authorize usage="${usage}"`);
      }
    }
  };

  evaluateStatus('global', rightsRecord.status, rightsRecord.expires_at, rightsRecord);

  // 3. Evaluate 7-layer breakdown
  const layersObj = rightsRecord.layers && typeof rightsRecord.layers === 'object' ? rightsRecord.layers : {};
  const layersToCheck = Array.isArray(requiredLayers) && requiredLayers.length > 0
    ? requiredLayers
    : Object.keys(layersObj);

  for (const layerName of Object.keys(layersObj)) {
    if (!RIGHTS_LAYERS.includes(layerName)) {
      pushViolation(layerName, 'UNKNOWN_RIGHTS_LAYER', `Unrecognized rights layer "${layerName}"`);
    }
  }

  for (const layerName of layersToCheck) {
    const entry = normalizeLayerEntry(layersObj[layerName]);
    if (!entry) {
      checkedLayers[layerName] = 'MISSING';
      pushViolation(layerName, 'MISSING_REQUIRED_RIGHTS_LAYER', `Required rights layer "${layerName}" is missing`);
      continue;
    }
    checkedLayers[layerName] = entry.status || 'UNKNOWN';
    evaluateStatus(layerName, entry.status, entry.expires_at, entry);

    if (entry.human_subject === true) {
      const c = entry.consent || rightsRecord.consent;
      if (!c || c.granted !== true || !c.evidence_ref) {
        pushViolation(layerName, 'MISSING_HUMAN_CONSENT', `Human subject on layer "${layerName}" requires signed consent with evidence_ref`);
      } else if (c.expires_at && Date.parse(c.expires_at) <= nowMs) {
        pushViolation(layerName, 'HUMAN_CONSENT_EXPIRED', `Human consent expired at ${c.expires_at} on layer "${layerName}"`);
      }
    }
  }

  // 4. Global human voice / face likeness consent check
  if (rightsRecord.contains_human_voice === true || rightsRecord.contains_human_likeness === true) {
    const c = rightsRecord.consent;
    if (!c || c.granted !== true || !c.evidence_ref) {
      pushViolation(
        rightsRecord.contains_human_likeness ? 'trademark_likeness' : 'audio_music_voice',
        'MISSING_HUMAN_CONSENT',
        'Asset uses human voice/likeness without verified consent (granted=true + evidence_ref)'
      );
    } else if (c.expires_at && Date.parse(c.expires_at) <= nowMs) {
      pushViolation(
        rightsRecord.contains_human_likeness ? 'trademark_likeness' : 'audio_music_voice',
        'HUMAN_CONSENT_EXPIRED',
        `Human consent expired at ${c.expires_at}`
      );
    }
  }

  // 5. Territory check
  if (territory && Array.isArray(rightsRecord.allowed_territories) && rightsRecord.allowed_territories.length > 0) {
    const normalizedAllowed = rightsRecord.allowed_territories.map((t) => String(t).toUpperCase());
    if (!normalizedAllowed.includes('WORLDWIDE') && !normalizedAllowed.includes(String(territory).toUpperCase())) {
      pushViolation('global', 'TERRITORY_NOT_AUTHORIZED', `Territory "${territory}" not in allowed_territories`);
    }
  }

  const ok = violations.length === 0;
  return {
    ok,
    verdict: ok ? 'PASS' : 'BLOCKED',
    failure_class: ok ? null : 'FC_RIGHTS_UNKNOWN',
    reason_codes: ok ? ['RIGHTS_VERIFIED'] : reasonCodes,
    violations,
    checked_layers: checkedLayers,
    usage,
    checked_at: checkedAt.toISOString(),
  };
}
