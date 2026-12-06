'use strict';

/**
 * 1STUDIO Film Core V3.1 — Per-Asset Version, Upload & Attachment Verification (`asset-service.cjs`)
 * Implements U07 (RT-08, RT-09):
 *   - Computes real SHA-256 & byte size on disk.
 *   - Same asset_id (or filename) with DIFFERENT SHA-256 increments `asset_revision` (NEVER reuses stale hash!).
 *   - Enforces upload states: PENDING | UPLOADING | VERIFYING | READY | FAILED | UNKNOWN.
 *   - `verifyBatchReadiness` returns `ok: false, code: 'ASSET_NOT_READY'` unless 100% of required
 *     `{ asset_id, asset_revision, sha256 }` are strictly `READY` for `(provider, account_id, provider_project_id)`.
 *   - `verifyShotAttachments` blocks `UNSUPPORTED_REF_COUNT` when exceeding provider limit (NEVER silently slice(0,3)!)
 *     and blocks `ASSET_REVISION_MISMATCH` on any hash/revision discrepancy.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ERROR_CODES, UPLOAD_STATES, toIso } = require('./db.cjs');

const VALID_UPLOAD_STATE_SET = Object.freeze(new Set(UPLOAD_STATES));

function inferMediaType(filePathOrName) {
  const ext = path.extname(String(filePathOrName || '')).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.wav') return 'audio/wav';
  return 'application/octet-stream';
}

function hashFileSync(filePath) {
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return { sha256, byte_size: buf.length };
}

function evidenceLocatorHasShaProof(locator, shaClean) {
  if (!locator || !shaClean) return false;
  const low = String(locator).trim().toLowerCase();
  if (!low) return false;
  const prefix12 = shaClean.slice(0, 12);
  if (low.includes(prefix12)) return true;
  const explicitParam = low.match(/(?:sha256|sha|hash)[=:_/-]([a-f0-9]{8,64})/);
  if (explicitParam && shaClean.startsWith(explicitParam[1])) return true;
  return false;
}

function evidenceLocatorHasUploadOp(locator) {
  if (!locator) return false;
  return /(?:[?&#]|\/)(?:op|upload_op|upload_operation_id)=upop_[a-z0-9_-]{6,}/i.test(String(locator));
}

class AssetService {
  constructor(db) {
    if (!db) throw new Error('AssetService requires FilmCoreDb instance');
    this.db = db;
  }

  registerAssetVersion({
    asset_id = null,
    project_id,
    entity_id = null,
    purpose = 'reference',
    filePath = null,
    local_path = null,
    relativePath = null,
    filename = null,
    media_type = null,
    approval_id = null,
    sha256 = null,
    byte_size = null,
    metadata = {},
    actor = 'system',
    now = null,
  }) {
    if (!project_id || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    const projId = String(project_id).trim();
    const effectiveFilePath = filePath || local_path || null;

    let computedSha = sha256 ? String(sha256).trim().toLowerCase() : null;
    let computedBytes = byte_size != null ? Number(byte_size) : null;
    let resolvedFileName = filename ? String(filename).trim() : null;
    let resolvedRelPath = relativePath ? String(relativePath).trim() : '';

    if (effectiveFilePath) {
      const absPath = path.resolve(String(effectiveFilePath));
      if (!fs.existsSync(absPath)) {
        return {
          ok: false,
          status: 404,
          code: 'ASSET_FILE_NOT_FOUND',
          message: `Asset file not found: ${absPath}`,
        };
      }
      const hashed = hashFileSync(absPath);
      computedSha = hashed.sha256;
      computedBytes = hashed.byte_size;
      if (!resolvedFileName) resolvedFileName = path.basename(absPath);
      if (!resolvedRelPath) resolvedRelPath = resolvedFileName;
    }

    if (!computedSha || !/^[a-f0-9]{64}$/.test(computedSha)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_SHA256',
        message: 'Valid 64-char hex sha256 (or readable filePath) is required',
      };
    }

    if (!resolvedFileName) {
      resolvedFileName = resolvedRelPath ? path.basename(resolvedRelPath) : `${asset_id || 'asset'}.bin`;
    }

    // Derive deterministic asset_id from project_id + filename if caller omitted asset_id
    const resolvedAssetId = (asset_id && String(asset_id).trim()) || `${projId}:${resolvedFileName}`;
    const resolvedMediaType = media_type || inferMediaType(resolvedFileName);
    const nowIso = toIso(now);

    const latest = this.db.queryOne(
      `SELECT * FROM assets WHERE asset_id = ? ORDER BY asset_revision DESC LIMIT 1`,
      [resolvedAssetId]
    );

    if (latest && latest.sha256 === computedSha) {
      return {
        ok: true,
        idempotent: true,
        revision_incremented: false,
        asset: latest,
      };
    }

    const nextRevision = latest ? Number(latest.asset_revision) + 1 : 1;
    const assetVersionId = `${resolvedAssetId}@r${nextRevision}`;
    const supersedesId = latest ? `${latest.asset_id}@r${latest.asset_revision}` : null;

    const ev = this.db.buildLogEventOp({
      event_type: latest ? 'ASSET_REVISION_INCREMENTED' : 'ASSET_VERSION_REGISTERED',
      entity_type: 'asset',
      entity_id: assetVersionId,
      from_state: latest ? `${latest.asset_id}@r${latest.asset_revision}:${latest.sha256.slice(0, 12)}` : null,
      to_state: `${resolvedAssetId}@r${nextRevision}:${computedSha.slice(0, 12)}`,
      actor,
      reason: latest ? 'content_sha256_changed_new_revision' : 'initial_asset_registration',
      revision: nextRevision,
      payload: {
        asset_id: resolvedAssetId,
        asset_revision: nextRevision,
        filename: resolvedFileName,
        sha256: computedSha,
        byte_size: Number(computedBytes || 0),
        supersedes_asset_id: supersedesId,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      this.db.buildEnsureProjectOp(projId, null, null, null, nowIso),
      {
        mode: 'run',
        sql: `
          INSERT INTO assets (
            asset_id, asset_revision, project_id, entity_id,
            purpose, filename, relative_path, sha256, byte_size, media_type,
            approval_id, supersedes_asset_id, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        params: [
          resolvedAssetId,
          nextRevision,
          projId,
          entity_id ? String(entity_id) : null,
          String(purpose || 'reference'),
          resolvedFileName,
          resolvedRelPath,
          computedSha,
          Number(computedBytes || 0),
          resolvedMediaType,
          approval_id ? String(approval_id) : null,
          supersedesId,
          JSON.stringify(metadata || {}),
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM assets WHERE asset_id = ? AND asset_revision = ?',
        params: [resolvedAssetId, nextRevision],
      },
    ]);

    if (!txRes.ok) return txRes;
    return {
      ok: true,
      idempotent: false,
      revision_incremented: !!latest,
      previous_asset_version_id: supersedesId,
      asset: { ...txRes.results[3], asset_version_id: assetVersionId },
      event_id: ev.event_id,
    };
  }

  getAssetVersion(asset_id, asset_revision = null) {
    if (asset_revision != null) {
      return this.db.queryOne(
        'SELECT * FROM assets WHERE asset_id = ? AND asset_revision = ?',
        [String(asset_id), Number(asset_revision)]
      );
    }
    return this.db.queryOne(
      'SELECT * FROM assets WHERE asset_id = ? ORDER BY asset_revision DESC LIMIT 1',
      [String(asset_id)]
    );
  }

  /**
   * Look up a registered asset strictly by content hash (sha256) and/or asset_id/revision.
   * Never resolves by filename alone without a matching sha256 (preserves RT-09 content addressing).
   */
  findRegisteredAsset({ asset_id = null, asset_revision = null, sha256 = null, project_id = null } = {}) {
    const cleanId = asset_id ? String(asset_id).trim() : null;
    const cleanSha = sha256 ? String(sha256).trim().toLowerCase() : null;
    const cleanProj = project_id ? String(project_id).trim() : null;

    if (cleanId && asset_revision != null) {
      const row = this.getAssetVersion(cleanId, asset_revision);
      if (row && (!cleanSha || row.sha256 === cleanSha)) return row;
      return null;
    }
    if (cleanId && cleanSha) {
      return this.db.queryOne(
        'SELECT * FROM assets WHERE asset_id = ? AND sha256 = ? ORDER BY asset_revision DESC LIMIT 1',
        [cleanId, cleanSha]
      );
    }
    if (cleanSha && cleanProj) {
      const row = this.db.queryOne(
        'SELECT * FROM assets WHERE sha256 = ? AND project_id = ? ORDER BY asset_revision DESC LIMIT 1',
        [cleanSha, cleanProj]
      );
      if (row) return row;
    }
    if (cleanSha) {
      return this.db.queryOne(
        'SELECT * FROM assets WHERE sha256 = ? ORDER BY created_at DESC, asset_revision DESC LIMIT 1',
        [cleanSha]
      );
    }
    if (cleanId) {
      return this.getAssetVersion(cleanId, null);
    }
    return null;
  }

  /**
   * Read-only byte-fingerprint + SQLite op builder for atomic batch admission (F06/F07).
   * Computes real SHA-256 on disk and determines asset_revision WITHOUT mutating SQLite yet,
   * returning the exact INSERT + audit event ops to include inside the caller's atomic transaction.
   */
  prepareAssetVersionOps({
    asset_id = null,
    project_id,
    entity_id = null,
    purpose = 'reference',
    filePath = null,
    local_path = null,
    relativePath = null,
    filename = null,
    media_type = null,
    approval_id = null,
    sha256 = null,
    byte_size = null,
    metadata = {},
    actor = 'system',
    now = null,
    pendingByAssetId = null,
  }) {
    if (!project_id || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    const projId = String(project_id).trim();
    const effectiveFilePath = filePath || local_path || null;

    let computedSha = sha256 ? String(sha256).trim().toLowerCase() : null;
    let computedBytes = byte_size != null ? Number(byte_size) : null;
    let resolvedFileName = filename ? String(filename).trim() : null;
    let resolvedRelPath = relativePath ? String(relativePath).trim() : '';

    if (effectiveFilePath) {
      const absPath = path.resolve(String(effectiveFilePath));
      if (!fs.existsSync(absPath)) {
        return {
          ok: false,
          status: 404,
          code: 'ASSET_FILE_NOT_FOUND',
          message: `Asset file not found: ${absPath}`,
        };
      }
      const hashed = hashFileSync(absPath);
      computedSha = hashed.sha256;
      computedBytes = hashed.byte_size;
      if (!resolvedFileName) resolvedFileName = path.basename(absPath);
      if (!resolvedRelPath) resolvedRelPath = resolvedFileName;
    }

    if (!computedSha || !/^[a-f0-9]{64}$/.test(computedSha)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_SHA256',
        message: 'Valid 64-char hex sha256 (or readable filePath) is required',
      };
    }

    if (!resolvedFileName) {
      resolvedFileName = resolvedRelPath ? path.basename(resolvedRelPath) : `${asset_id || 'asset'}.bin`;
    }

    const resolvedAssetId = (asset_id && String(asset_id).trim()) || `${projId}:${resolvedFileName}`;
    const resolvedMediaType = media_type || inferMediaType(resolvedFileName);
    const nowIso = toIso(now);

    if (pendingByAssetId && pendingByAssetId.has(resolvedAssetId)) {
      const staged = pendingByAssetId.get(resolvedAssetId);
      if (staged.sha256 === computedSha) {
        return {
          ok: true,
          idempotent: true,
          revision_incremented: false,
          asset: staged,
          ops: [],
        };
      }
    }

    const latest =
      (pendingByAssetId && pendingByAssetId.get(resolvedAssetId)) ||
      this.db.queryOne(
        'SELECT * FROM assets WHERE asset_id = ? ORDER BY asset_revision DESC LIMIT 1',
        [resolvedAssetId]
      );

    if (latest && latest.sha256 === computedSha) {
      return {
        ok: true,
        idempotent: true,
        revision_incremented: false,
        asset: latest,
        ops: [],
      };
    }

    const nextRevision = latest ? Number(latest.asset_revision) + 1 : 1;
    const assetVersionId = `${resolvedAssetId}@r${nextRevision}`;
    const supersedesId = latest ? `${latest.asset_id}@r${latest.asset_revision}` : null;

    const ev = this.db.buildLogEventOp({
      event_type: latest ? 'ASSET_REVISION_INCREMENTED' : 'ASSET_VERSION_REGISTERED',
      entity_type: 'asset',
      entity_id: assetVersionId,
      from_state: latest ? `${latest.asset_id}@r${latest.asset_revision}:${latest.sha256.slice(0, 12)}` : null,
      to_state: `${resolvedAssetId}@r${nextRevision}:${computedSha.slice(0, 12)}`,
      actor,
      reason: latest ? 'content_sha256_changed_new_revision' : 'initial_asset_registration',
      revision: nextRevision,
      payload: {
        asset_id: resolvedAssetId,
        asset_revision: nextRevision,
        filename: resolvedFileName,
        sha256: computedSha,
        byte_size: Number(computedBytes || 0),
        supersedes_asset_id: supersedesId,
      },
      now: nowIso,
    });

    const assetRecord = {
      asset_id: resolvedAssetId,
      asset_revision: nextRevision,
      project_id: projId,
      entity_id: entity_id ? String(entity_id) : null,
      purpose: String(purpose || 'reference'),
      filename: resolvedFileName,
      relative_path: resolvedRelPath,
      sha256: computedSha,
      byte_size: Number(computedBytes || 0),
      media_type: resolvedMediaType,
      approval_id: approval_id ? String(approval_id) : null,
      supersedes_asset_id: supersedesId,
      asset_version_id: assetVersionId,
      created_at: nowIso,
    };

    if (pendingByAssetId) {
      pendingByAssetId.set(resolvedAssetId, assetRecord);
    }

    return {
      ok: true,
      idempotent: false,
      revision_incremented: !!latest,
      previous_asset_version_id: supersedesId,
      asset: assetRecord,
      event_id: ev.event_id,
      ops: [
        {
          mode: 'run',
          sql: `
            INSERT INTO assets (
              asset_id, asset_revision, project_id, entity_id,
              purpose, filename, relative_path, sha256, byte_size, media_type,
              approval_id, supersedes_asset_id, metadata_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          params: [
            resolvedAssetId,
            nextRevision,
            projId,
            entity_id ? String(entity_id) : null,
            String(purpose || 'reference'),
            resolvedFileName,
            resolvedRelPath,
            computedSha,
            Number(computedBytes || 0),
            resolvedMediaType,
            approval_id ? String(approval_id) : null,
            supersedesId,
            JSON.stringify(metadata || {}),
            nowIso,
          ],
        },
        ev.op,
      ],
    };
  }

  listReadySha256s({
    provider = 'google-flow',
    account_id,
    provider_project_id,
    sha256s = null,
  } = {}) {
    const prov = String(provider || 'google-flow');
    const acctId = String(account_id || '').trim();
    const provProjId = String(provider_project_id || '').trim();
    if (!acctId || !provProjId) return [];
    const rows = this.db.queryAll(
      `SELECT sha256 FROM asset_uploads
       WHERE provider = ? AND account_id = ? AND provider_project_id = ? AND status = 'READY'`,
      [prov, acctId, provProjId]
    );
    const readySet = new Set(rows.map((r) => String(r.sha256 || '').toLowerCase()).filter(Boolean));
    if (Array.isArray(sha256s) && sha256s.length > 0) {
      return sha256s
        .map((s) => String(s || '').trim().toLowerCase())
        .filter((s) => s && readySet.has(s));
    }
    return [...readySet];
  }

  recordUploadState({
    asset_id,
    asset_revision,
    sha256,
    provider = 'google-flow',
    account_id,
    provider_project_id,
    status,
    provider_asset_id = null,
    verification_level = null,
    evidence_locator = null,
    upload_operation_id = null,
    uploaded_bytes_verified = undefined,
    observed_sha256 = null,
    error_code = null,
    error_message = null,
    actor = 'system',
    now = null,
  }) {
    if (!asset_id || asset_revision == null || !sha256) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_ASSET_IDENTITY',
        message: 'asset_id, asset_revision, and sha256 are required',
      };
    }
    if (!account_id || !provider_project_id) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_UPLOAD_SCOPE',
        message: 'account_id and provider_project_id are required',
      };
    }
    const nextStatus = String(status || '').toUpperCase();
    if (!VALID_UPLOAD_STATE_SET.has(nextStatus)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_UPLOAD_STATE',
        message: `Invalid upload status "${status}"; must be one of: ${UPLOAD_STATES.join(', ')}`,
      };
    }

    const shaClean = String(sha256).trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(shaClean)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_SHA256',
        message: 'Valid 64-char hex sha256 is required',
      };
    }
    if (observed_sha256 != null && String(observed_sha256).trim() !== '') {
      const obsClean = String(observed_sha256).trim().toLowerCase();
      if (obsClean !== shaClean) {
        return {
          ok: false,
          status: 409,
          code: ERROR_CODES.ASSET_REVISION_MISMATCH,
          message: `Observed upload sha256=${obsClean} does not match expected sha256=${shaClean}`,
        };
      }
    }
    const revNum = Number(asset_revision);
    if (!Number.isInteger(revNum) || revNum < 1) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_ASSET_IDENTITY',
        message: 'asset_revision must be a positive integer >= 1',
      };
    }
    const prov = String(provider || 'google-flow');
    const acctId = String(account_id).trim();
    const provProjId = String(provider_project_id).trim();
    const nowIso = toIso(now);

    const cleanProviderAssetId =
      typeof provider_asset_id === 'string' && provider_asset_id.trim() ? provider_asset_id.trim() : null;
    const cleanUploadOpId =
      typeof upload_operation_id === 'string' && upload_operation_id.trim() ? upload_operation_id.trim() : null;
    const cleanEvidenceLocator =
      typeof evidence_locator === 'string' && evidence_locator.trim() ? evidence_locator.trim() : null;
    const rawLevel = verification_level ? String(verification_level).trim().toLowerCase() : '';

    // V3.2 D06 (R346-02): READY requires BOTH valid sha256 AND genuine byte-bound upload proof!
    // Rejects filename-only gallery receipts, uploaded_bytes_verified === false, and generic
    // dom://flow/<proj>/uploads/<filename>#cmd=... locators lacking provider_asset_id, upload_operation_id, or hash proof.
    if (nextStatus === 'READY') {
      if (!cleanProviderAssetId && !cleanEvidenceLocator && !cleanUploadOpId) {
        return {
          ok: false,
          status: 400,
          code: 'VERIFICATION_EVIDENCE_REQUIRED',
          message: 'Transitioning upload to READY requires provider_asset_id, upload_operation_id, or byte-bound evidence_locator',
        };
      }
      if (
        rawLevel === 'filename_only_unverified' ||
        rawLevel === 'filename_only' ||
        rawLevel === 'unverified' ||
        uploaded_bytes_verified === false
      ) {
        return {
          ok: false,
          status: 400,
          code: 'BYTE_VERIFICATION_REQUIRED',
          message:
            'Transitioning upload to READY requires byte-verified upload proof (filename_only_unverified / uploaded_bytes_verified=false rejected)',
        };
      }
      const hasHashBoundLocator = evidenceLocatorHasShaProof(cleanEvidenceLocator, shaClean);
      const hasOpBoundLocator = evidenceLocatorHasUploadOp(cleanEvidenceLocator);
      const hasByteBoundProof =
        Boolean(cleanProviderAssetId) ||
        ((Boolean(cleanUploadOpId) || hasHashBoundLocator || hasOpBoundLocator) &&
          uploaded_bytes_verified !== false);
      if (!hasByteBoundProof) {
        return {
          ok: false,
          status: 400,
          code: 'BYTE_VERIFICATION_REQUIRED',
          message:
            'Transitioning upload to READY requires provider_asset_id, upload_operation_id, or content-hashed evidence_locator bound to the asset sha256 (generic filename-only locators are rejected)',
        };
      }
    }

    const effectiveEvidenceLocator =
      cleanEvidenceLocator ||
      (cleanUploadOpId ? `upload_op://${encodeURIComponent(cleanUploadOpId)}?sha256=${shaClean.slice(0, 12)}` : null);

    const resolvedLevel =
      verification_level ||
      (nextStatus === 'READY'
        ? cleanProviderAssetId
          ? 'provider_id_verified'
          : cleanUploadOpId
            ? 'upload_op_byte_verified'
            : 'content_hash_verified'
        : 'unverified');

    const assetRow = this.getAssetVersion(asset_id, revNum);
    if (assetRow && assetRow.sha256 !== shaClean) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ASSET_REVISION_MISMATCH,
        message: `Registered ${asset_id}@r${revNum} has sha256=${assetRow.sha256}, not ${shaClean}`,
      };
    }

    // Match the exact UNIQUE(sha256, provider, account_id, provider_project_id) constraint
    const existing = this.db.queryOne(
      `SELECT * FROM asset_uploads
       WHERE sha256 = ? AND provider = ? AND account_id = ? AND provider_project_id = ?`,
      [shaClean, prov, acctId, provProjId]
    );

    const uploadId = existing ? existing.upload_id : `upl_${crypto.randomUUID()}`;
    const verifiedAt = nextStatus === 'READY' ? nowIso : existing ? existing.verified_at : null;

    const ev = this.db.buildLogEventOp({
      event_type: 'ASSET_UPLOAD_STATE_CHANGED',
      entity_type: 'asset_upload',
      entity_id: uploadId,
      from_state: existing ? existing.status : null,
      to_state: nextStatus,
      actor,
      reason: error_code || `upload_${nextStatus.toLowerCase()}`,
      revision: revNum,
      evidence_ref: effectiveEvidenceLocator || cleanProviderAssetId || null,
      payload: {
        asset_id: String(asset_id),
        asset_revision: revNum,
        sha256: shaClean,
        provider: prov,
        account_id: acctId,
        provider_project_id: provProjId,
        upload_operation_id: cleanUploadOpId,
        uploaded_bytes_verified: uploaded_bytes_verified !== undefined ? Boolean(uploaded_bytes_verified) : null,
        verification_level: resolvedLevel,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      this.db.buildEnsureAccountOp(acctId, nowIso),
      {
        mode: 'run',
        sql: `
          INSERT INTO asset_uploads (
            upload_id, asset_id, asset_revision, sha256,
            provider, account_id, provider_project_id, status, provider_asset_id,
            verification_level, evidence_locator, error_code, error_message,
            verified_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(sha256, provider, account_id, provider_project_id)
          DO UPDATE SET
            asset_id = excluded.asset_id,
            asset_revision = excluded.asset_revision,
            status = excluded.status,
            provider_asset_id = COALESCE(excluded.provider_asset_id, asset_uploads.provider_asset_id),
            verification_level = excluded.verification_level,
            evidence_locator = COALESCE(excluded.evidence_locator, asset_uploads.evidence_locator),
            error_code = excluded.error_code,
            error_message = excluded.error_message,
            verified_at = excluded.verified_at,
            updated_at = excluded.updated_at
        `,
        params: [
          uploadId,
          String(asset_id),
          revNum,
          shaClean,
          prov,
          acctId,
          provProjId,
          nextStatus,
          cleanProviderAssetId,
          resolvedLevel,
          effectiveEvidenceLocator,
          error_code ? String(error_code) : null,
          error_message ? String(error_message) : null,
          verifiedAt,
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: `SELECT * FROM asset_uploads
              WHERE sha256 = ? AND provider = ? AND account_id = ? AND provider_project_id = ?`,
        params: [shaClean, prov, acctId, provProjId],
      },
    ]);

    if (!txRes.ok) return txRes;
    return { ok: true, upload: txRes.results[3], event_id: ev.event_id };
  }

  verifyBatchReadiness({
    requiredAssets = null,
    required_assets = null,
    provider = 'google-flow',
    account_id,
    provider_project_id,
  }) {
    const reqList = Array.isArray(requiredAssets)
      ? requiredAssets
      : Array.isArray(required_assets)
        ? required_assets
        : [];
    if (reqList.length === 0) {
      return { ok: true, code: 'READY', ready: [], failed: [], unknown: [], missing: [] };
    }
    const prov = String(provider || 'google-flow');
    const acctId = String(account_id || '').trim();
    const provProjId = String(provider_project_id || '').trim();

    const ready = [];
    const failed = [];
    const unknown = [];
    const missing = [];

    for (const req of reqList) {
      const assetId = String(req.asset_id || '');
      let rev = req.asset_revision != null ? Number(req.asset_revision) : null;
      let sha = req.sha256 ? String(req.sha256).trim().toLowerCase() : null;

      if ((!sha || rev == null) && assetId) {
        const reg = this.getAssetVersion(assetId, rev);
        if (reg) {
          if (rev == null) rev = Number(reg.asset_revision);
          if (!sha) sha = reg.sha256;
        }
      }

      if (!assetId || rev == null || !sha || !acctId || !provProjId) {
        missing.push({
          asset_id: assetId,
          asset_revision: rev,
          sha256: sha,
          reason: 'INCOMPLETE_ASSET_SPEC_OR_SCOPE',
        });
        continue;
      }

      const exactUpload = this.db.queryOne(
        `SELECT * FROM asset_uploads
         WHERE asset_id = ? AND asset_revision = ? AND sha256 = ?
           AND provider = ? AND account_id = ? AND provider_project_id = ?`,
        [assetId, rev, sha, prov, acctId, provProjId]
      );

      if (exactUpload && exactUpload.status === 'READY') {
        ready.push({
          asset_id: assetId,
          asset_revision: rev,
          sha256: sha,
          upload_id: exactUpload.upload_id,
          provider_asset_id: exactUpload.provider_asset_id,
          verification_level: exactUpload.verification_level,
          evidence_locator: exactUpload.evidence_locator,
        });
      } else if (exactUpload && exactUpload.status === 'FAILED') {
        failed.push({
          asset_id: assetId,
          asset_revision: rev,
          sha256: sha,
          status: exactUpload.status,
          error_code: exactUpload.error_code,
          error_message: exactUpload.error_message,
        });
      } else if (exactUpload) {
        // PENDING, UPLOADING, VERIFYING, UNKNOWN -> NOT READY!
        unknown.push({
          asset_id: assetId,
          asset_revision: rev,
          sha256: sha,
          status: exactUpload.status,
          reason: `UPLOAD_STATUS_${exactUpload.status}`,
        });
      } else {
        // Check whether a stale revision/hash was uploaded for the same asset_id (RT-09!)
        const staleUpload = this.db.queryOne(
          `SELECT asset_revision, sha256, status FROM asset_uploads
           WHERE asset_id = ? AND provider = ? AND account_id = ? AND provider_project_id = ?
           ORDER BY asset_revision DESC LIMIT 1`,
          [assetId, prov, acctId, provProjId]
        );
        missing.push({
          asset_id: assetId,
          asset_revision: rev,
          sha256: sha,
          reason: staleUpload ? ERROR_CODES.ASSET_REVISION_MISMATCH : 'UPLOAD_MISSING',
          stale_upload_found: staleUpload || null,
        });
      }
    }

    const allReady =
      ready.length === reqList.length &&
      failed.length === 0 &&
      unknown.length === 0 &&
      missing.length === 0;

    if (!allReady) {
      return {
        ok: false,
        code: ERROR_CODES.ASSET_NOT_READY,
        retryable: true,
        ready,
        failed,
        unknown,
        missing,
        message: `Assets not ready: ${ready.length}/${reqList.length} READY (${failed.length} failed, ${unknown.length} unknown/in-progress, ${missing.length} missing/stale)`,
      };
    }

    return {
      ok: true,
      code: 'READY',
      ready,
      failed: [],
      unknown: [],
      missing: [],
    };
  }

  verifyShotAttachments({
    expectedAssets = [],
    attachedAssets = [],
    maxProviderRefs = 3,
  }) {
    const expected = Array.isArray(expectedAssets) ? expectedAssets : [];
    const attached = Array.isArray(attachedAssets) ? attachedAssets : [];
    const limit = Math.max(1, Number(maxProviderRefs) || 3);

    // NEVER silently slice(0, 3)! Explicitly block UNSUPPORTED_REF_COUNT!
    if (expected.length > limit) {
      return {
        ok: false,
        status: 400,
        code: ERROR_CODES.UNSUPPORTED_REF_COUNT,
        retryable: false,
        requested_count: expected.length,
        max_provider_refs: limit,
        message: `Shot requires ${expected.length} reference assets, exceeding provider limit of ${limit} (silent truncation is forbidden)`,
      };
    }

    if (attached.length !== expected.length) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ASSET_REVISION_MISMATCH,
        retryable: false,
        expected_count: expected.length,
        attached_count: attached.length,
        message: `Expected ${expected.length} attached reference assets, observed ${attached.length}`,
      };
    }

    const mismatches = [];
    for (let i = 0; i < expected.length; i += 1) {
      const exp = expected[i] || {};
      const att = attached[i] || {};
      const expSha = exp.sha256 ? String(exp.sha256).toLowerCase() : null;
      const attSha = att.sha256 ? String(att.sha256).toLowerCase() : null;

      if (exp.asset_id && String(exp.asset_id) !== String(att.asset_id || '')) {
        mismatches.push({ index: i, field: 'asset_id', expected: exp.asset_id, attached: att.asset_id ?? null });
      }
      if (exp.asset_revision != null && Number(exp.asset_revision) !== Number(att.asset_revision)) {
        mismatches.push({ index: i, field: 'asset_revision', expected: Number(exp.asset_revision), attached: att.asset_revision ?? null });
      }
      if (expSha && expSha !== attSha) {
        mismatches.push({ index: i, field: 'sha256', expected: expSha, attached: attSha });
      }
    }

    if (mismatches.length > 0) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.ASSET_REVISION_MISMATCH,
        retryable: false,
        mismatches,
        message: `Shot attachment verification failed with ${mismatches.length} mismatch(es)`,
      };
    }

    return {
      ok: true,
      verified_count: expected.length,
      attachment_manifest: expected.map((e, i) => ({
        index: i,
        asset_id: e.asset_id,
        asset_revision: e.asset_revision,
        sha256: e.sha256 ? String(e.sha256).toLowerCase() : null,
        provider_asset_id: (attached[i] && attached[i].provider_asset_id) || e.provider_asset_id || null,
      })),
    };
  }
}

module.exports = {
  AssetService,
  hashFileSync,
  inferMediaType,
};
