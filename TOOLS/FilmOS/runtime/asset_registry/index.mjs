/**
 * FilmOS SOP V3.0 — Immutable Versioned Asset Registry
 * Handles content-addressed registration, real image decode verification,
 * cryptographic approval binding, rights enforcement, and dependency tracking.
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  computeSha256File,
  computeSha256Json,
  validateContract,
} from '../contracts/validator.mjs';
import { decodeImageFile } from './image-decoder.mjs';
import { verifyAssetRights } from './rights-ledger.mjs';

export { decodeImageFile, decodeImageBuffer } from './image-decoder.mjs';
export { verifyAssetRights, RIGHTS_LAYERS, RIGHTS_STATUSES } from './rights-ledger.mjs';

function versionKey(assetId, version) {
  return `${assetId}@v${version}`;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function atomicWriteJson(filePath, data) {
  const abs = path.resolve(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const tmp = `${abs}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, abs);
}

export class AssetRegistry {
  /**
   * @param {object} [opts]
   * @param {string} [opts.rootDir] - Base directory used to resolve relative asset file paths
   * @param {string|null} [opts.storagePath] - Optional JSON persistence path (atomic writes)
   * @param {boolean} [opts.autoPersist=false]
   * @param {string[]|null} [opts.authorizedApprovers=null]
   */
  constructor({ rootDir = process.cwd(), storagePath = null, autoPersist = false, authorizedApprovers = null } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.storagePath = storagePath ? path.resolve(storagePath) : null;
    this.autoPersist = Boolean(autoPersist && this.storagePath);
    this.authorizedApprovers = Array.isArray(authorizedApprovers) ? new Set(authorizedApprovers) : null;

    this.assets = new Map();       // `${assetId}@v${version}` -> assetRecord
    this.versions = new Map();     // assetId -> number[] (sorted ascending)
    this.dependencies = new Map(); // assetId -> Set<shotId>
    this.auditLog = [];

    if (this.storagePath && fs.existsSync(this.storagePath)) {
      this.load();
    }
  }

  _resolveFilePath(filePath) {
    if (!filePath) return null;
    return path.isAbsolute(filePath) ? filePath : path.resolve(this.rootDir, filePath);
  }

  _recordAudit(action, details) {
    this.auditLog.push({
      id: `AUD_${this.auditLog.length + 1}`,
      timestamp: new Date().toISOString(),
      action,
      ...details,
    });
  }

  _maybePersist() {
    if (this.autoPersist && this.storagePath) {
      this.save();
    }
  }

  /**
   * Registers an immutable versioned asset.
   * - Validates contract (`ReferenceAssetV3`)
   * - Computes SHA-256 on disk if file exists (rejecting hash mismatch)
   * - Decodes real image binary if `asset_type === 'image'` (rejecting fake images)
   * - Enforces immutable version numbering (cannot overwrite existing version with different hash)
   */
  registerAsset(assetRecord, { allowSmallFixture = false, requireFileOnDisk = false } = {}) {
    if (!assetRecord || typeof assetRecord !== 'object') {
      return { ok: false, code: 'INVALID_ASSET_RECORD', errors: ['assetRecord must be an object'] };
    }

    const record = deepClone(assetRecord);
    if (!record.schema_version) record.schema_version = '3.0.0';

    const validation = validateContract('ReferenceAssetV3', record);
    if (!validation.ok) {
      return {
        ok: false,
        code: 'CONTRACT_VALIDATION_FAILED',
        errors: validation.errors,
        warnings: validation.warnings,
      };
    }

    const resolvedPath = this._resolveFilePath(record.file.path);
    const fileExists = Boolean(resolvedPath && fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile());

    if (!fileExists) {
      if (requireFileOnDisk) {
        return {
          ok: false,
          code: 'ASSET_FILE_NOT_FOUND',
          errors: [`Asset file does not exist on disk: ${resolvedPath}`],
        };
      }
      if (!record.file.sha256) {
        return {
          ok: false,
          code: 'MISSING_FILE_AND_HASH',
          errors: [`Asset file not found on disk (${resolvedPath}) and no file.sha256 provided`],
        };
      }
      record.file.decoded_verified = false;
    } else {
      const diskSha = computeSha256File(resolvedPath);
      if (record.file.sha256 && record.file.sha256 !== diskSha) {
        return {
          ok: false,
          code: 'FILE_HASH_MISMATCH',
          errors: [`Declared sha256 ${record.file.sha256} does not match disk sha256 ${diskSha}`],
        };
      }
      record.file.sha256 = diskSha;
      record.file.bytes = fs.statSync(resolvedPath).size;

      if (record.asset_type === 'image') {
        const decoded = decodeImageFile(resolvedPath, { allowSmallFixture });
        if (!decoded.ok) {
          return {
            ok: false,
            code: decoded.error || 'INVALID_IMAGE_BINARY',
            errors: [decoded.detail || `Image binary decode failed for ${record.file.path}`],
            decode_result: decoded,
          };
        }
        record.file.width = decoded.width;
        record.file.height = decoded.height;
        record.file.mime_type = decoded.mime;
        record.file.decoded_verified = true;
      }
    }

    const manifestHash = computeSha256Json({
      asset_id: record.asset_id,
      asset_type: record.asset_type,
      project_id: record.project_id,
      role: record.role,
      version: record.version,
      file_sha256: record.file.sha256,
    });
    record.manifest_hash = manifestHash;

    const key = versionKey(record.asset_id, record.version);
    const existing = this.assets.get(key);
    if (existing) {
      if (existing.file.sha256 === record.file.sha256 && existing.manifest_hash === record.manifest_hash) {
        return { ok: true, idempotent: true, code: 'ASSET_ALREADY_REGISTERED', asset: deepClone(existing) };
      }
      return {
        ok: false,
        code: 'IMMUTABLE_VERSION_CONFLICT',
        errors: [
          `Asset ${record.asset_id} v${record.version} already exists with sha256=${existing.file.sha256}; cannot overwrite with sha256=${record.file.sha256}`,
        ],
      };
    }

    this.assets.set(key, record);
    const vList = this.versions.get(record.asset_id) || [];
    vList.push(record.version);
    vList.sort((a, b) => a - b);
    this.versions.set(record.asset_id, vList);

    this._recordAudit('REGISTER_ASSET', {
      asset_id: record.asset_id,
      version: record.version,
      sha256: record.file.sha256,
      status: record.status,
    });
    this._maybePersist();

    return { ok: true, idempotent: false, code: 'ASSET_REGISTERED', asset: deepClone(record) };
  }

  /**
   * Approves a registered asset version ONLY after verifying cryptographic manifest_hash,
   * authorized approver_id, status === 'APPROVED', and non-expired expires_at.
   */
  approveAsset(assetId, version, approvalRecord, { now = new Date(), authorizedApprovers = null } = {}) {
    const key = versionKey(assetId, version);
    const asset = this.assets.get(key);
    if (!asset) {
      return { ok: false, code: 'ASSET_NOT_FOUND', errors: [`Asset ${key} is not registered`] };
    }

    if (asset.status === 'rejected' || asset.status === 'deprecated') {
      return {
        ok: false,
        code: 'ASSET_TERMINAL_STATUS',
        errors: [`Asset ${key} has status="${asset.status}" and cannot be approved in place; register a new version`],
      };
    }

    if (!approvalRecord || typeof approvalRecord !== 'object') {
      return { ok: false, code: 'MISSING_APPROVAL_RECORD', errors: ['approvalRecord is required'] };
    }

    // Match either the file sha256 or the canonical asset manifest_hash
    const hashMatches = approvalRecord.manifest_hash === asset.file.sha256
      || approvalRecord.manifest_hash === asset.manifest_hash;
    if (!hashMatches) {
      return {
        ok: false,
        code: 'APPROVAL_MANIFEST_HASH_MISMATCH',
        errors: [
          `approvalRecord.manifest_hash (${approvalRecord.manifest_hash}) does not match asset sha256 (${asset.file.sha256}) or manifest_hash (${asset.manifest_hash})`,
        ],
      };
    }

    const expectedHashForValidator = approvalRecord.manifest_hash;
    const val = validateContract('Approval', approvalRecord, {
      now,
      expectedManifestHash: expectedHashForValidator,
      requireApproved: true,
    });
    if (!val.ok) {
      const code = val.errors.some((e) => e.includes('APPROVAL_EXPIRED'))
        ? 'APPROVAL_EXPIRED'
        : 'INVALID_APPROVAL_RECORD';
      return { ok: false, code, errors: val.errors };
    }

    const allowedSet = authorizedApprovers
      ? new Set(authorizedApprovers)
      : this.authorizedApprovers;
    if (allowedSet && !allowedSet.has(approvalRecord.approver_id)) {
      return {
        ok: false,
        code: 'UNAUTHORIZED_APPROVER',
        errors: [`Approver "${approvalRecord.approver_id}" is not authorized`],
      };
    }

    asset.status = 'approved';
    asset.approved_by = approvalRecord.approver_id;
    asset.approval = deepClone(approvalRecord);

    this._recordAudit('APPROVE_ASSET', {
      asset_id: assetId,
      version,
      approval_id: approvalRecord.approval_id,
      approver_id: approvalRecord.approver_id,
      manifest_hash: approvalRecord.manifest_hash,
    });
    this._maybePersist();

    return { ok: true, code: 'ASSET_APPROVED', asset: deepClone(asset) };
  }

  /**
   * Marks an asset version rejected (kept as read-only evidence, never returned by getApprovedAsset).
   */
  rejectAsset(assetId, version, reason, reviewerId = 'qc') {
    const key = versionKey(assetId, version);
    const asset = this.assets.get(key);
    if (!asset) {
      return { ok: false, code: 'ASSET_NOT_FOUND', errors: [`Asset ${key} is not registered`] };
    }
    asset.status = 'rejected';
    asset.rejection_reason = String(reason || 'rejected');
    asset.rejected_by = reviewerId;
    this._recordAudit('REJECT_ASSET', { asset_id: assetId, version, reason: asset.rejection_reason, reviewer: reviewerId });
    this._maybePersist();
    return { ok: true, code: 'ASSET_REJECTED', asset: deepClone(asset) };
  }

  /**
   * Marks an asset version deprecated (kept for audit/rollback, never returned as production reference).
   */
  deprecateAsset(assetId, version, reason = 'superseded', actor = 'system') {
    const key = versionKey(assetId, version);
    const asset = this.assets.get(key);
    if (!asset) {
      return { ok: false, code: 'ASSET_NOT_FOUND', errors: [`Asset ${key} is not registered`] };
    }
    asset.status = 'deprecated';
    asset.deprecation_reason = reason;
    this._recordAudit('DEPRECATE_ASSET', { asset_id: assetId, version, reason, actor });
    this._maybePersist();
    return { ok: true, code: 'ASSET_DEPRECATED', asset: deepClone(asset) };
  }

  /**
   * Raw lookup for inspection/audit regardless of status.
   */
  getAsset(assetId, version = null) {
    const v = version ?? this.getLatestVersion(assetId);
    if (v === null) return null;
    const found = this.assets.get(versionKey(assetId, v));
    return found ? deepClone(found) : null;
  }

  getLatestVersion(assetId) {
    const vList = this.versions.get(assetId);
    if (!vList || vList.length === 0) return null;
    return vList[vList.length - 1];
  }

  /**
   * Detailed fail-closed resolver for production references.
   */
  resolveApprovedAsset(assetId, version = null, { usage = 'production', now = new Date() } = {}) {
    let targetVersion = version;
    if (targetVersion === null || targetVersion === undefined) {
      const vList = this.versions.get(assetId) || [];
      for (let i = vList.length - 1; i >= 0; i--) {
        const candidate = this.assets.get(versionKey(assetId, vList[i]));
        if (candidate && candidate.status === 'approved') {
          targetVersion = vList[i];
          break;
        }
      }
    }

    if (targetVersion === null || targetVersion === undefined) {
      return { ok: false, code: 'NO_APPROVED_VERSION', asset: null, reason: `No approved version found for ${assetId}` };
    }

    const asset = this.assets.get(versionKey(assetId, targetVersion));
    if (!asset) {
      return { ok: false, code: 'ASSET_NOT_FOUND', asset: null, reason: `Asset ${assetId}@v${targetVersion} not found` };
    }

    if (asset.status !== 'approved') {
      return {
        ok: false,
        code: 'ASSET_NOT_APPROVED',
        asset: null,
        reason: `Asset ${assetId}@v${targetVersion} has status="${asset.status}" (only approved assets allowed)`,
      };
    }

    // Verify approval expiry if cryptographic approval record is present
    if (asset.approval) {
      const appCheck = validateContract('Approval', asset.approval, {
        now,
        expectedManifestHash: asset.approval.manifest_hash,
        requireApproved: true,
      });
      if (!appCheck.ok) {
        return {
          ok: false,
          code: 'APPROVAL_INVALID_OR_EXPIRED',
          asset: null,
          reason: appCheck.errors.join('; '),
        };
      }
      const hashMatches = asset.approval.manifest_hash === asset.file.sha256
        || asset.approval.manifest_hash === asset.manifest_hash;
      if (!hashMatches) {
        return {
          ok: false,
          code: 'APPROVAL_MANIFEST_HASH_MISMATCH',
          asset: null,
          reason: 'Asset hash no longer matches approval manifest_hash',
        };
      }
    }

    // Verify 7-layer rights fail-closed
    const rightsCheck = verifyAssetRights(asset.rights, { usage, now });
    if (!rightsCheck.ok) {
      return {
        ok: false,
        code: 'ASSET_RIGHTS_BLOCKED',
        asset: null,
        reason: rightsCheck.reason_codes.join(', '),
        rights_check: rightsCheck,
      };
    }

    return { ok: true, code: 'APPROVED_ASSET_RESOLVED', asset: deepClone(asset), rights_check: rightsCheck };
  }

  /**
   * Returns an approved, rights-verified asset for production use, or null if draft/rejected/deprecated/blocked.
   */
  getApprovedAsset(assetId, version = null, opts = {}) {
    const res = this.resolveApprovedAsset(assetId, version, opts);
    return res.ok ? res.asset : null;
  }

  recordDependency(assetId, shotId) {
    if (!assetId || !shotId) {
      throw new TypeError('recordDependency requires both assetId and shotId');
    }
    if (!this.dependencies.has(assetId)) {
      this.dependencies.set(assetId, new Set());
    }
    this.dependencies.get(assetId).add(shotId);
    this._recordAudit('RECORD_DEPENDENCY', { asset_id: assetId, shot_id: shotId });
    this._maybePersist();
    return this.listDependencies(assetId);
  }

  listDependencies(assetId) {
    const set = this.dependencies.get(assetId);
    return set ? Array.from(set).sort() : [];
  }

  listAssets({ project_id = null, status = null, role = null } = {}) {
    const out = [];
    for (const asset of this.assets.values()) {
      if (project_id && asset.project_id !== project_id) continue;
      if (status && asset.status !== status) continue;
      if (role && asset.role !== role) continue;
      out.push(deepClone(asset));
    }
    return out;
  }

  save(targetPath = this.storagePath) {
    if (!targetPath) {
      throw new Error('No storagePath configured for AssetRegistry.save()');
    }
    const payload = {
      schema_version: '3.0.0',
      saved_at: new Date().toISOString(),
      assets: Array.from(this.assets.entries()),
      versions: Array.from(this.versions.entries()),
      dependencies: Array.from(this.dependencies.entries()).map(([k, set]) => [k, Array.from(set)]),
      auditLog: this.auditLog,
    };
    atomicWriteJson(targetPath, payload);
  }

  load(sourcePath = this.storagePath) {
    if (!sourcePath || !fs.existsSync(sourcePath)) return false;
    const raw = fs.readFileSync(sourcePath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    this.assets = new Map(parsed.assets || []);
    this.versions = new Map(parsed.versions || []);
    this.dependencies = new Map((parsed.dependencies || []).map(([k, arr]) => [k, new Set(arr)]));
    this.auditLog = Array.isArray(parsed.auditLog) ? parsed.auditLog : [];
    return true;
  }
}
