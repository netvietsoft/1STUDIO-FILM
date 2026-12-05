/**
 * FilmOS SOP V3.0 — Reference Resolver & Reference Receipt Verifier (Task A05)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Hard Rules:
 * - Resolves ONLY canonical asset_id + version from assetRegistry (never scans disk folders!).
 * - Enforces status === 'approved', matching project_id, valid rights (not UNKNOWN/EXPIRED/REVOKED),
 *   and valid SHA-256 hash.
 * - If required refs exceed max_ref_count or provider lacks required mode/role ->
 *   returns { ok: false, verdict: 'BLOCKED', code: 'CAPABILITY_EXCEEDED' | 'UNSUPPORTED_CAPABILITY',
 *   fallback_silent_forbidden: true } (NEVER silent T2V fallback — T05!).
 * - verifyReferenceReceipt catches any missing ref or hash mismatch (T06!).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { hasCapability } from '../adapters/capability-registry.mjs';

const SHA256_RE = /^[a-f0-9]{64}$/i;
const FORBIDDEN_RIGHTS = new Set(['UNKNOWN', 'EXPIRED', 'REVOKED', 'PROHIBITED', 'RESTRICTED']);

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function lookupAsset(assetRegistry, assetId, version = null, now = new Date()) {
  if (!assetRegistry || !assetId) return null;

  // Support Agent 2 AssetRegistry directly (.getApprovedAsset / .getAsset / .resolveApprovedAsset)
  if (typeof assetRegistry.getApprovedAsset === 'function' || typeof assetRegistry.getAsset === 'function') {
    if (typeof assetRegistry.getApprovedAsset === 'function') {
      const approved = assetRegistry.getApprovedAsset(assetId, version, { now });
      if (approved) return approved;
    }
    if (typeof assetRegistry.getAsset === 'function') {
      const raw = assetRegistry.getAsset(assetId, version);
      if (raw) return raw;
    }
    return null;
  }

  // Support custom AssetRegistry object with .resolve / .get
  if (typeof assetRegistry.resolve === 'function') {
    return assetRegistry.resolve(assetId, version);
  }
  if (typeof assetRegistry.get === 'function' && !(assetRegistry instanceof Map)) {
    return assetRegistry.get(assetId, version);
  }
  if (assetRegistry instanceof Map) {
    if (version !== null && version !== undefined) {
      const versioned = assetRegistry.get(`${assetId}@v${version}`) || assetRegistry.get(`${assetId}:${version}`);
      if (versioned) return versioned;
    }
    const direct = assetRegistry.get(assetId);
    if (direct && (version === null || version === undefined || Number(direct.version) === Number(version))) {
      return direct;
    }
    const matches = [];
    for (const v of assetRegistry.values()) {
      if (v && v.asset_id === assetId && (version === null || version === undefined || Number(v.version) === Number(version))) {
        matches.push(v);
      }
    }
    if (!matches.length) return null;
    if (version !== null && version !== undefined) return matches[0];
    const sorted = matches.sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
    return sorted.find(a => a.status === 'approved') || sorted[0];
  }
  if (Array.isArray(assetRegistry)) {
    const matches = assetRegistry.filter(a => a && a.asset_id === assetId);
    if (!matches.length) return null;
    if (version !== null && version !== undefined) {
      return matches.find(a => Number(a.version) === Number(version)) || null;
    }
    // Prefer latest approved version if version omitted, else highest version
    const sorted = [...matches].sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
    return sorted.find(a => a.status === 'approved') || sorted[0];
  }
  if (typeof assetRegistry === 'object') {
    const direct = assetRegistry[assetId];
    if (direct && (version === null || version === undefined || Number(direct.version) === Number(version))) {
      return direct;
    }
  }
  return null;
}

function parseAssetRefSpec(spec) {
  if (typeof spec === 'string') {
    const m = spec.match(/^(.+?)(?:@v?|:)(\d+)$/);
    if (m) return { asset_id: m[1], version: Number(m[2]), role: null };
    return { asset_id: spec, version: null, role: null };
  }
  if (spec && typeof spec === 'object') {
    return {
      asset_id: spec.asset_id || spec.id,
      version: spec.version !== undefined && spec.version !== null ? Number(spec.version) : null,
      role: spec.role || null
    };
  }
  return { asset_id: null, version: null, role: null };
}

function validateAssetRights(asset, { strictRights = false, purpose = 'draft', nowMs = Date.now() }) {
  const rawStatus =
    asset.rights_status !== undefined
      ? asset.rights_status
      : (asset.rights && typeof asset.rights === 'object' ? asset.rights.status : undefined);

  if (asset.rights === null || rawStatus === null || rawStatus === '') {
    return { ok: false, reason: 'RIGHTS_UNKNOWN' };
  }

  if (rawStatus !== undefined) {
    const norm = String(rawStatus).trim().toUpperCase();
    if (FORBIDDEN_RIGHTS.has(norm)) {
      return { ok: false, reason: `RIGHTS_${norm}` };
    }
    if ((purpose === 'master' || purpose === 'commercial') && norm === 'RESEARCH_ONLY') {
      return { ok: false, reason: 'RIGHTS_RESEARCH_ONLY_FORBIDDEN_IN_PRODUCTION' };
    }
  } else {
    // Rights omitted
    if (strictRights || purpose === 'master' || purpose === 'commercial' || asset.rights !== undefined) {
      return { ok: false, reason: 'RIGHTS_UNKNOWN' };
    }
  }

  const expiresAt = asset.rights?.expires_at || asset.rights_expires_at;
  if (expiresAt && Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) <= nowMs) {
    return { ok: false, reason: 'RIGHTS_EXPIRED' };
  }
  if (asset.rights?.revoked === true) {
    return { ok: false, reason: 'RIGHTS_REVOKED' };
  }
  if (asset.rights?.requires_consent === true && !asset.rights?.consent_ref) {
    return { ok: false, reason: 'RIGHTS_CONSENT_MISSING' };
  }

  return { ok: true, status: rawStatus || 'UNANNOTATED_DRAFT_ONLY' };
}

function inferRequiredMode(shotManifest, resolvedRoles) {
  const explicit = shotManifest?.mode || shotManifest?.routing?.requirements?.mode;
  if (explicit) {
    const upper = String(explicit).trim().toUpperCase();
    return upper === 'START_END' ? 'START_END' : upper;
  }
  if (resolvedRoles.includes('target_end_frame')) return 'START_END';
  if (resolvedRoles.length > 0) return 'I2V';
  return 'T2V';
}

export function resolveShotReferences({
  shotManifest,
  assetRegistry,
  capabilityProfile,
  purpose = 'draft',
  verifyFilesOnDisk = false,
  strictRights = false,
  now = new Date()
} = {}) {
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const violations = [];
  const warnings = [];

  if (!shotManifest || typeof shotManifest !== 'object') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'INVALID_SHOT_MANIFEST',
      fallback_silent_forbidden: true,
      violations: ['shotManifest is required']
    };
  }
  if (!capabilityProfile || typeof capabilityProfile !== 'object') {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'UNSUPPORTED_CAPABILITY',
      fallback_silent_forbidden: true,
      violations: ['capabilityProfile is required']
    };
  }

  const projectId = shotManifest.project_id;
  const refsSpec = shotManifest.references || {};
  const requiredRoles = Array.isArray(refsSpec.required_roles) ? [...refsSpec.required_roles] : [];

  // Collect canonical requested bindings ONLY from manifest fields (never scan disk!)
  const candidateSpecs = [];
  if (Array.isArray(refsSpec.bindings)) {
    for (const b of refsSpec.bindings) candidateSpecs.push(parseAssetRefSpec(b));
  }
  if (Array.isArray(refsSpec.pinned_assets)) {
    for (const p of refsSpec.pinned_assets) candidateSpecs.push(parseAssetRefSpec(p));
  }
  if (Array.isArray(refsSpec.preferred_assets)) {
    for (const p of refsSpec.preferred_assets) candidateSpecs.push(parseAssetRefSpec(p));
  }
  if (shotManifest.continuity?.previous_frame_asset) {
    candidateSpecs.push({
      ...parseAssetRefSpec(shotManifest.continuity.previous_frame_asset),
      role: 'continuity_previous_frame'
    });
  }

  // Deduplicate by asset_id + version while preserving order
  const seenKeys = new Set();
  const dedupedSpecs = [];
  for (const spec of candidateSpecs) {
    if (!spec.asset_id) continue;
    const key = `${spec.asset_id}@${spec.version ?? 'latest'}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    dedupedSpecs.push(spec);
  }

  const bindings = [];
  const expectedRefIds = [];
  const expectedRefHashes = {};
  const subjectVersionMap = new Map();

  for (const spec of dedupedSpecs) {
    const asset = lookupAsset(assetRegistry, spec.asset_id, spec.version, now);
    if (!asset) {
      violations.push({
        code: 'ASSET_NOT_FOUND',
        asset_id: spec.asset_id,
        version: spec.version,
        reason: `Canonical asset ${spec.asset_id}${spec.version ? `@v${spec.version}` : ''} not found in assetRegistry`
      });
      continue;
    }

    if (asset.status !== 'approved') {
      violations.push({
        code: 'ASSET_NOT_APPROVED',
        asset_id: asset.asset_id,
        status: asset.status,
        reason: `Asset ${asset.asset_id} has status="${asset.status}"; only "approved" assets are permitted`
      });
      continue;
    }

    if (projectId && asset.project_id !== projectId) {
      violations.push({
        code: 'ASSET_PROJECT_MISMATCH',
        asset_id: asset.asset_id,
        expected_project_id: projectId,
        actual_project_id: asset.project_id,
        reason: `Cross-project reference blocked: asset belongs to ${asset.project_id}, shot belongs to ${projectId}`
      });
      continue;
    }

    const rightsCheck = validateAssetRights(asset, { strictRights, purpose, nowMs });
    if (!rightsCheck.ok) {
      violations.push({
        code: rightsCheck.reason,
        asset_id: asset.asset_id,
        reason: `Rights gate blocked asset ${asset.asset_id}: ${rightsCheck.reason}`
      });
      continue;
    }
    if (rightsCheck.status === 'UNANNOTATED_DRAFT_ONLY') {
      warnings.push(`Asset ${asset.asset_id} lacks explicit rights_status annotation (draft-only tolerance)`);
    }

    const sha = asset.file?.sha256 || asset.sha256;
    if (!sha || !SHA256_RE.test(String(sha))) {
      violations.push({
        code: 'ASSET_HASH_INVALID',
        asset_id: asset.asset_id,
        reason: `Asset ${asset.asset_id} is missing a valid 64-hex SHA-256 hash`
      });
      continue;
    }

    if (verifyFilesOnDisk && asset.file?.path) {
      if (!fs.existsSync(asset.file.path)) {
        violations.push({
          code: 'ASSET_FILE_MISSING',
          asset_id: asset.asset_id,
          path: asset.file.path,
          reason: `Asset file missing on disk: ${asset.file.path}`
        });
        continue;
      }
      const diskSha = sha256File(asset.file.path);
      if (diskSha.toLowerCase() !== String(sha).toLowerCase()) {
        violations.push({
          code: 'ASSET_DISK_HASH_MISMATCH',
          asset_id: asset.asset_id,
          expected_sha256: sha,
          actual_sha256: diskSha,
          reason: `On-disk file SHA-256 differs from approved registry hash for ${asset.asset_id}`
        });
        continue;
      }
    }

    // Conflict check: same subject entity bound to two different incompatible versions
    if (Array.isArray(asset.subjects)) {
      for (const subj of asset.subjects) {
        const skey = `${subj.type}:${subj.id}:${asset.role}`;
        const prev = subjectVersionMap.get(skey);
        if (prev && prev.asset_id === asset.asset_id && prev.version !== asset.version) {
          violations.push({
            code: 'CONFLICTING_ASSET_VERSIONS',
            asset_id: asset.asset_id,
            versions: [prev.version, asset.version],
            reason: `Conflicting versions for ${skey}`
          });
        } else {
          subjectVersionMap.set(skey, { asset_id: asset.asset_id, version: asset.version });
        }
      }
    }

    const effectiveRole = spec.role || asset.role;
    bindings.push({
      asset_id: asset.asset_id,
      version: Number(asset.version || 1),
      role: effectiveRole,
      sha256: String(sha).toLowerCase(),
      file_path: asset.file?.path || null,
      mime_type: asset.file?.mime_type || null,
      rights_status: rightsCheck.status
    });
    expectedRefIds.push(asset.asset_id);
    expectedRefHashes[asset.asset_id] = String(sha).toLowerCase();
  }

  // Check all required roles are covered (e.g., T03 missing start_frame!)
  const boundRoles = new Set(bindings.map(b => b.role));
  const missingRoles = requiredRoles.filter(r => !boundRoles.has(r));
  for (const role of missingRoles) {
    violations.push({
      code: 'MISSING_REQUIRED_REFERENCE',
      role,
      reason: `Shot requires reference role "${role}" but no approved asset was resolved`
    });
  }

  if (violations.length > 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: violations[0].code,
      reason: violations.map(v => v.reason).join('; '),
      fallback_silent_forbidden: true,
      violations,
      warnings
    };
  }

  // Capability checks against capabilityProfile (NEVER silent T2V fallback — T05!)
  const resolvedRolesList = bindings.map(b => b.role);
  const mode = inferRequiredMode(shotManifest, resolvedRolesList);

  const modeCheck = hasCapability(capabilityProfile, 'mode', mode);
  if (!modeCheck.supported) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'UNSUPPORTED_CAPABILITY',
      reason: `Provider "${capabilityProfile.provider_id}" does not support required mode "${mode}" (${modeCheck.reason}); silent T2V fallback is forbidden`,
      fallback_silent_forbidden: true,
      capability_check: modeCheck,
      warnings
    };
  }

  if (resolvedRolesList.includes('target_end_frame') || mode === 'start_end') {
    const seCheck = hasCapability(capabilityProfile, 'start_end_support');
    if (!seCheck.supported) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'UNSUPPORTED_CAPABILITY',
        reason: `Provider "${capabilityProfile.provider_id}" does not support start_end / target_end_frame (${seCheck.reason}); silent downgrade is forbidden`,
        fallback_silent_forbidden: true,
        capability_check: seCheck,
        warnings
      };
    }
  }

  // Check ref count against max_ref_count (T05!)
  const countCheck = hasCapability(capabilityProfile, 'ref_count', bindings.length);
  if (!countCheck.supported) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: countCheck.reason === 'CAPABILITY_EXCEEDED' ? 'CAPABILITY_EXCEEDED' : 'UNSUPPORTED_CAPABILITY',
      reason: `Shot requires ${bindings.length} references, exceeding provider "${capabilityProfile.provider_id}" limit (${capabilityProfile.max_ref_count}); silent T2V fallback is forbidden`,
      fallback_silent_forbidden: true,
      capability_check: countCheck,
      warnings
    };
  }

  // Check each reference role is accepted by provider
  for (const b of bindings) {
    const roleCheck = hasCapability(capabilityProfile, 'ref_role', b.role);
    if (!roleCheck.supported) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'UNSUPPORTED_CAPABILITY',
        reason: `Provider "${capabilityProfile.provider_id}" does not accept reference role "${b.role}" (${roleCheck.reason}); silent omission is forbidden`,
        fallback_silent_forbidden: true,
        capability_check: roleCheck,
        warnings
      };
    }
  }

  return {
    ok: true,
    verdict: 'PASS',
    provider_profile_id: capabilityProfile.provider_id,
    mode,
    bindings,
    expected_ref_ids: expectedRefIds,
    expected_ref_hashes: expectedRefHashes,
    warnings
  };
}

/**
 * Verify provider reference receipt: expected vs applied ref IDs and hashes (T06).
 */
export function verifyReferenceReceipt({
  expected_ref_ids = [],
  expected_hashes = null,
  expected_ref_hashes = null,
  applied_ref_ids = [],
  applied_hashes = null,
  applied_ref_hashes = null
} = {}) {
  const expIds = Array.isArray(expected_ref_ids) ? expected_ref_ids : [];
  const appIds = Array.isArray(applied_ref_ids) ? applied_ref_ids : [];
  const expHashes = expected_hashes || expected_ref_hashes || {};
  const appHashes = applied_hashes || applied_ref_hashes || {};

  const appSet = new Set(appIds);
  const expSet = new Set(expIds);

  const missingRefs = expIds.filter(id => !appSet.has(id));
  const unexpectedRefs = appIds.filter(id => !expSet.has(id));
  const mismatchedHashes = [];

  for (const id of expIds) {
    if (!appSet.has(id)) continue;
    const expHash = expHashes[id];
    const appHash = appHashes[id];
    if (expHash && (!appHash || String(expHash).toLowerCase() !== String(appHash).toLowerCase())) {
      mismatchedHashes.push({
        asset_id: id,
        expected_sha256: expHash,
        applied_sha256: appHash || null
      });
    }
  }

  if (missingRefs.length > 0 || mismatchedHashes.length > 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'REFERENCE_RECEIPT_MISMATCH',
      reason: `Reference receipt verification failed: ${missingRefs.length} missing ref(s), ${mismatchedHashes.length} mismatched hash(es)`,
      missing_refs: missingRefs,
      mismatched_hashes: mismatchedHashes,
      unexpected_refs: unexpectedRefs
    };
  }

  return {
    ok: true,
    verdict: 'PASS',
    code: 'REFERENCE_RECEIPT_VERIFIED',
    verified_count: expIds.length,
    missing_refs: [],
    mismatched_hashes: [],
    unexpected_refs: unexpectedRefs
  };
}
