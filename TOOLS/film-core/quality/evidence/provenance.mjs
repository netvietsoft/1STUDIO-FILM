#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Evidence Provenance, Artifact Resolver & Stale Detector
 * Tasks: U09, U11, QA-02, QA-10, QA-11, PP-12, PP-13
 *
 * Pure Node.js v20+ ESM — ZERO external npm dependencies.
 * NOTE: STALE is evidence freshness metadata ('FRESH' | 'STALE'), NOT a 5th verdict!
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES, canonicalStringify, sha256Canonical } from '../../runtime/doctor.mjs';
import { sha256File } from '../../postprod/media-validator.mjs';

export const PROVENANCE_VERSION = 'film-core-provenance/3.1.0';
export const CANONICALIZATION_SCHEMA = 'rfc8785-lite-v1';

export { canonicalStringify, sha256Canonical, sha256File };

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function loadPolicyWithHash(policyPath) {
  const abs = path.resolve(String(policyPath));
  if (!fs.existsSync(abs)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'POLICY_NOT_FOUND',
      path: abs,
      policy: null,
      policy_hash: null,
    };
  }
  const policy = JSON.parse(fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, ''));
  return {
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    path: abs,
    policy,
    policy_version: policy.policy_version || policy.policy_id || 'unknown',
    policy_hash: sha256Canonical(policy),
  };
}

/**
 * Resolves external-to-Git media artifacts via relative paths or logical URIs
 * and cryptographically verifies SHA-256 checksums (PP-12, QA-02).
 * Expired, inaccessible, missing, or mismatched-hash artifacts return BLOCKED (exit 4).
 */
export class ArtifactResolver {
  constructor({
    rootDir = process.cwd(),
    cacheDir = null,
    uriHandlers = {},
    nowProvider = () => Date.now(),
  } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.cacheDir = cacheDir ? path.resolve(cacheDir) : null;
    this.uriHandlers = { ...uriHandlers };
    this.nowProvider = nowProvider;
  }

  resolve(artifactRef) {
    if (!artifactRef || typeof artifactRef !== 'object') {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'INVALID_ARTIFACT_REF',
        reason: 'Artifact reference object is required',
      };
    }

    const nowMs = this.nowProvider();
    const artifactId = artifactRef.artifact_id || artifactRef.id || 'unknown_artifact';
    const uri = artifactRef.logical_uri || artifactRef.uri || null;

    // 0. Defense-in-depth (ADV-02): reject signed URL query params BEFORE touching local/cached files!
    const SIGNED_URL_PARAM_RE = /[?&](?:X-Amz-Signature|X-Goog-Signature|Signature|sig|token|Expires|X-Amz-Expires)=/i;
    if (typeof uri === 'string' && SIGNED_URL_PARAM_RE.test(uri)) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'ARTIFACT_SIGNED_URL_FORBIDDEN',
        artifact_id: artifactId,
        logical_uri: uri,
        reason: 'Expiring signed URL query parameters are forbidden in persisted artifact manifests',
      };
    }

    // 1. Check explicit expiration metadata (PP-12)
    if (artifactRef.expires_at) {
      const expMs = Date.parse(artifactRef.expires_at);
      if (!Number.isFinite(expMs) || expMs <= nowMs) {
        return {
          ok: false,
          verdict: 'BLOCKED',
          exit_code: EXIT_CODES.BLOCKED,
          code: 'ARTIFACT_URI_EXPIRED',
          artifact_id: artifactId,
          logical_uri: uri,
          expires_at: artifactRef.expires_at,
          reason: `Artifact URI expired at ${artifactRef.expires_at}`,
        };
      }
    }

    // 2. Check explicit access denial flags
    if (artifactRef.access_denied === true || artifactRef.accessible === false) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'ARTIFACT_ACCESS_DENIED',
        artifact_id: artifactId,
        logical_uri: uri,
        reason: artifactRef.access_reason || 'Artifact URI is inaccessible or unauthorized',
      };
    }

    // 3. Locate file on disk (relative_path -> local_path -> file:// URI -> custom URI handler -> cache)
    let resolvedPath = null;

    if (artifactRef.relative_path) {
      const candidate = path.resolve(this.rootDir, artifactRef.relative_path);
      if (fs.existsSync(candidate)) resolvedPath = candidate;
    }

    if (!resolvedPath && artifactRef.local_path) {
      const candidate = path.resolve(this.rootDir, artifactRef.local_path);
      if (fs.existsSync(candidate)) resolvedPath = candidate;
    }

    if (!resolvedPath && uri) {
      if (uri.startsWith('file://')) {
        try {
          const candidate = fileURLToPath(uri);
          if (fs.existsSync(candidate)) resolvedPath = candidate;
        } catch {
          return {
            ok: false,
            verdict: 'BLOCKED',
            exit_code: EXIT_CODES.BLOCKED,
            code: 'ARTIFACT_URI_INVALID',
            artifact_id: artifactId,
            logical_uri: uri,
            reason: `Malformed file URI: ${uri}`,
          };
        }
      } else {
        const schemeMatch = uri.match(/^([a-z][a-z0-9+.-]*):\/\//i);
        const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : null;
        if (scheme && typeof this.uriHandlers[scheme] === 'function') {
          try {
            const handled = this.uriHandlers[scheme](uri, artifactRef, { rootDir: this.rootDir, cacheDir: this.cacheDir });
            if (!handled || handled.ok === false) {
              return {
                ok: false,
                verdict: 'BLOCKED',
                exit_code: EXIT_CODES.BLOCKED,
                code: handled?.code || 'ARTIFACT_URI_UNREACHABLE',
                artifact_id: artifactId,
                logical_uri: uri,
                reason: handled?.reason || `URI handler failed for ${uri}`,
              };
            }
            if (handled.path && fs.existsSync(handled.path)) {
              resolvedPath = path.resolve(handled.path);
            }
          } catch (e) {
            return {
              ok: false,
              verdict: 'BLOCKED',
              exit_code: EXIT_CODES.BLOCKED,
              code: 'ARTIFACT_URI_HANDLER_ERROR',
              artifact_id: artifactId,
              logical_uri: uri,
              reason: e.message,
            };
          }
        } else if (scheme === 'http' || scheme === 'https' || scheme === 's3' || scheme === 'r2' || scheme === 'gs') {
          // Offline / unconfigured remote URI -> check cache by sha256, otherwise BLOCKED (never pretend available!)
          if (this.cacheDir && artifactRef.sha256) {
            const cached = path.join(this.cacheDir, artifactRef.sha256);
            if (fs.existsSync(cached)) resolvedPath = cached;
          }
          if (!resolvedPath) {
            return {
              ok: false,
              verdict: 'BLOCKED',
              exit_code: EXIT_CODES.BLOCKED,
              code: 'ARTIFACT_URI_INACCESSIBLE',
              artifact_id: artifactId,
              logical_uri: uri,
              reason: `Remote URI "${uri}" is not cached locally and no online fetch handler succeeded`,
            };
          }
        }
      }
    }

    if (!resolvedPath || !fs.existsSync(resolvedPath)) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'ARTIFACT_NOT_FOUND',
        artifact_id: artifactId,
        relative_path: artifactRef.relative_path || null,
        logical_uri: uri,
        reason: `Artifact bytes not found locally for ${artifactId}`,
      };
    }

    // 4. Verify SHA-256 checksum & optional byte_size
    const actualSha256 = sha256File(resolvedPath);
    const actualBytes = fs.statSync(resolvedPath).size;

    if (artifactRef.sha256 && actualSha256 !== artifactRef.sha256) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'ARTIFACT_HASH_MISMATCH',
        artifact_id: artifactId,
        resolved_path: resolvedPath,
        expected_sha256: artifactRef.sha256,
        actual_sha256: actualSha256,
        byte_size: actualBytes,
        reason: `Artifact ${artifactId} SHA-256 mismatch (expected ${artifactRef.sha256}, got ${actualSha256})`,
      };
    }

    if (Number.isInteger(artifactRef.byte_size) && actualBytes !== artifactRef.byte_size) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: 'ARTIFACT_SIZE_MISMATCH',
        artifact_id: artifactId,
        resolved_path: resolvedPath,
        expected_byte_size: artifactRef.byte_size,
        actual_byte_size: actualBytes,
        sha256: actualSha256,
        reason: `Artifact ${artifactId} byte_size mismatch (expected ${artifactRef.byte_size}, got ${actualBytes})`,
      };
    }

    return {
      ok: true,
      verdict: 'PASS',
      exit_code: EXIT_CODES.PASS,
      code: 'ARTIFACT_RESOLVED',
      artifact_id: artifactId,
      resolved_path: resolvedPath,
      relative_path: path.relative(this.rootDir, resolvedPath).replace(/\\/g, '/'),
      logical_uri: uri,
      sha256: actualSha256,
      byte_size: actualBytes,
    };
  }

  verifyManifest(artifacts = []) {
    const results = artifacts.map(ref => this.resolve(ref));
    const blocked = results.filter(r => !r.ok);
    const verdict = blocked.length === 0 ? 'PASS' : 'BLOCKED';
    return {
      ok: verdict === 'PASS',
      verdict,
      exit_code: EXIT_CODES[verdict],
      total: results.length,
      resolved_count: results.length - blocked.length,
      blocked_count: blocked.length,
      blocked,
      results,
    };
  }
}

function normalizeMap(val) {
  if (!val) return {};
  if (val instanceof Map) return Object.fromEntries(val.entries());
  if (Array.isArray(val)) {
    const out = {};
    for (const item of val) {
      if (item && typeof item === 'object' && item.shot_id) {
        out[item.shot_id] = item.take_id || item.selected_take_id || item.sha256 || item;
      }
    }
    return out;
  }
  return typeof val === 'object' ? val : {};
}

/**
 * Evaluate evidence freshness against current artifact/take/policy hashes (QA-10, QA-11, PP-13).
 * Returns freshness: 'FRESH' | 'STALE' (metadata, NEVER a 5th verdict!).
 */
export function checkEvidenceFreshness(qaRun, currentHashes = {}) {
  const prev = (qaRun && typeof qaRun === 'object' && qaRun.provenance && typeof qaRun.provenance === 'object')
    ? { ...qaRun, ...qaRun.provenance }
    : (qaRun || {});
  const cur = currentHashes || {};

  const staleReasons = [];
  const invalidatedGroups = new Set();
  const changedShots = new Set();

  // 1. Master SHA-256 changed (even 1 byte -> QA-10 / PP-13)
  if (cur.master_sha256 && prev.master_sha256 && cur.master_sha256 !== prev.master_sha256) {
    staleReasons.push({
      code: 'MASTER_HASH_CHANGED',
      previous: prev.master_sha256,
      current: cur.master_sha256,
    });
    invalidatedGroups.add('technical');
    invalidatedGroups.add('master_approval');
  } else if (cur.master_sha256 && !prev.master_sha256) {
    staleReasons.push({
      code: 'MASTER_HASH_UNBOUND_IN_PRIOR_RUN',
      previous: null,
      current: cur.master_sha256,
    });
    invalidatedGroups.add('technical');
    invalidatedGroups.add('master_approval');
  }

  // 2. Selected take IDs swapped (QA-11)
  const prevTakes = normalizeMap(prev.selected_take_ids);
  const curTakes = normalizeMap(cur.selected_take_ids);
  const takeKeys = new Set([...Object.keys(prevTakes), ...Object.keys(curTakes)]);
  if (Object.keys(curTakes).length > 0 && takeKeys.size > 0) {
    for (const shotId of takeKeys) {
      if (canonicalStringify(prevTakes[shotId] ?? null) !== canonicalStringify(curTakes[shotId] ?? null)) {
        changedShots.add(shotId);
        staleReasons.push({
          code: 'SELECTED_TAKE_CHANGED',
          shot_id: shotId,
          previous: prevTakes[shotId] ?? null,
          current: curTakes[shotId] ?? null,
        });
        invalidatedGroups.add('edl');
        invalidatedGroups.add('technical');
        invalidatedGroups.add('semantic');
        invalidatedGroups.add('continuity');
        invalidatedGroups.add('master_approval');
      }
    }
  }

  // 3. Source clip hashes changed (PP-13)
  const prevClips = normalizeMap(prev.source_clip_hashes);
  const curClips = normalizeMap(cur.source_clip_hashes);
  if (Object.keys(curClips).length > 0) {
    const clipKeys = new Set([...Object.keys(prevClips), ...Object.keys(curClips)]);
    for (const k of clipKeys) {
      if (prevClips[k] !== curClips[k]) {
        changedShots.add(k);
        staleReasons.push({
          code: 'SOURCE_CLIP_HASH_CHANGED',
          key: k,
          previous: prevClips[k] ?? null,
          current: curClips[k] ?? null,
        });
        invalidatedGroups.add('render');
        invalidatedGroups.add('technical');
        invalidatedGroups.add('semantic');
        invalidatedGroups.add('master_approval');
      }
    }
  }

  // 4. Reference asset hashes changed
  const prevRefs = normalizeMap(prev.reference_hashes);
  const curRefs = normalizeMap(cur.reference_hashes);
  if (Object.keys(curRefs).length > 0) {
    const refKeys = new Set([...Object.keys(prevRefs), ...Object.keys(curRefs)]);
    for (const k of refKeys) {
      if (prevRefs[k] !== curRefs[k]) {
        staleReasons.push({
          code: 'REFERENCE_HASH_CHANGED',
          key: k,
          previous: prevRefs[k] ?? null,
          current: curRefs[k] ?? null,
        });
        invalidatedGroups.add('semantic');
        invalidatedGroups.add('continuity');
      }
    }
  }

  // 5. EDL / timeline hash changed
  const prevEdl = prev.edl_hash || prev.timeline_hash || null;
  const curEdl = cur.edl_hash || cur.timeline_hash || null;
  if (curEdl && prevEdl && curEdl !== prevEdl) {
    staleReasons.push({
      code: 'EDL_HASH_CHANGED',
      previous: prevEdl,
      current: curEdl,
    });
    invalidatedGroups.add('technical');
    invalidatedGroups.add('continuity');
    invalidatedGroups.add('master_approval');
  }

  // 6. Policy hash changed
  if (cur.policy_hash && prev.policy_hash && cur.policy_hash !== prev.policy_hash) {
    staleReasons.push({
      code: 'POLICY_HASH_CHANGED',
      previous: prev.policy_hash,
      current: cur.policy_hash,
    });
    invalidatedGroups.add('technical');
    invalidatedGroups.add('semantic');
    invalidatedGroups.add('master_approval');
  }

  // 7. Detector version changed
  if (cur.detector_version && prev.detector_version && cur.detector_version !== prev.detector_version) {
    staleReasons.push({
      code: 'DETECTOR_VERSION_CHANGED',
      previous: prev.detector_version,
      current: cur.detector_version,
    });
    invalidatedGroups.add('technical');
  }

  const isStale = staleReasons.length > 0;
  return {
    schema_version: '1.0.0',
    provenance_version: PROVENANCE_VERSION,
    freshness: isStale ? 'STALE' : 'FRESH',
    is_stale: isStale,
    stale_reasons: staleReasons,
    changed_shots: Array.from(changedShots),
    invalidated_check_groups: Array.from(invalidatedGroups),
  };
}
