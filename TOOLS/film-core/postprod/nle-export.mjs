#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 NLE XML Exporter & Portable Relink Package Builder
 * Tasks: U12, F12, PP-10, PP-12
 *
 * Guarantees:
 * - Sequence <duration> === final video <clipitem> <end> (0-frame drift, closing F12!)
 * - Emits REAL <transitionitem> elements for natively representable transitions
 *   (NEVER bare overlapping clips without <transitionitem>!)
 * - Unsupported effects are NEVER silently dropped: flagged in unsupported_effects[] with baked: true
 * - Exports all 4 audio stems metadata (Bus1_Dialogue, Bus2_Ambience, Bus3_Music, FINAL_REFERENCE_MIX.wav)
 *   explicitly recording gain_stage ('pre_duck' | 'post_duck') & dialogue_clean_verified (boolean)
 * - Portable relative paths + logical URIs in relink manifest (no hardcoded drive letters required)
 */
import fs from 'node:fs';
import path from 'node:path';
import { EXIT_CODES, sha256Canonical } from '../runtime/doctor.mjs';
import { sha256File } from './media-validator.mjs';
import { framesToSamples } from './edl-compiler.mjs';

export const NLE_EXPORTER_VERSION = 'film-core-nle-export/3.2.0';

const NATIVE_FCP7_TRANSITIONS = Object.freeze({
  dissolve: { name: 'Cross Dissolve', effectid: 'Cross Dissolve', category: 'Dissolve' },
  cross_dissolve: { name: 'Cross Dissolve', effectid: 'Cross Dissolve', category: 'Dissolve' },
  xfade: { name: 'Cross Dissolve', effectid: 'Cross Dissolve', category: 'Dissolve' },
  fade: { name: 'Cross Dissolve', effectid: 'Cross Dissolve', category: 'Dissolve' },
  dip_to_black: { name: 'Dip to Color Dissolve', effectid: 'Dip to Color Dissolve', category: 'Dissolve' },
  wipe: { name: 'Wipe', effectid: 'Wipe', category: 'Wipe' },
});

const SUPPORTED_TARGETS = new Set(['premiere_fcp7_v4', 'resolve_fcp7_v4']);

const REQUIRED_FOUR_STEMS = [
  { key: 'Bus1_Dialogue', defaultRole: 'dialogue', defaultGainStage: 'pre_duck', defaultCleanVerified: false },
  { key: 'Bus2_Ambience', defaultRole: 'ambience', defaultGainStage: 'pre_duck', defaultCleanVerified: false },
  { key: 'Bus3_Music', defaultRole: 'music', defaultGainStage: 'pre_duck', defaultCleanVerified: false },
  { key: 'FINAL_REFERENCE_MIX.wav', defaultRole: 'reference_mix', defaultGainStage: 'post_duck', defaultCleanVerified: false },
];

function xmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toPosixRelative(baseDir, targetPath) {
  if (!targetPath) return null;
  const rel = path.relative(baseDir, path.resolve(targetPath)).replace(/\\/g, '/');
  return rel;
}

function toPortablePathUrl(relativeOrUri, fallbackFilename) {
  if (relativeOrUri && /^[a-z]+:\/\//i.test(relativeOrUri)) {
    return relativeOrUri;
  }
  const clean = (relativeOrUri || fallbackFilename || 'media.bin').replace(/\\/g, '/').replace(/^\/+/, '');
  return `./${clean.split('/').map(encodeURIComponent).join('/')}`;
}

function normalizeStems(stemsInput, edl, baseDir) {
  const provided = Array.isArray(stemsInput) ? stemsInput : [];
  const byNormName = new Map();
  for (const st of provided) {
    if (!st || !st.name) continue;
    byNormName.set(String(st.name).toLowerCase(), st);
    if (st.role) byNormName.set(String(st.role).toLowerCase(), st);
  }

  const totalSamples = framesToSamples(edl.total_frames, edl.fps_num, edl.fps_den, edl.audio_sample_rate);
  const normalized = [];
  const missingStems = [];

  for (const req of REQUIRED_FOUR_STEMS) {
    const match =
      byNormName.get(req.key.toLowerCase()) ||
      byNormName.get(req.defaultRole.toLowerCase()) ||
      provided.find(s => String(s?.name || '').toLowerCase().includes(req.defaultRole)) ||
      null;

    if (!match) {
      missingStems.push(req.key);
      normalized.push({
        name: req.key,
        role: req.defaultRole,
        present: false,
        file: null,
        relative_path: null,
        logical_uri: `artifact://episodes/${edl.episode_id}/stems/${req.key}`,
        sha256: null,
        sample_rate: edl.audio_sample_rate,
        channels: 2,
        total_samples: totalSamples,
        gain_stage: req.defaultGainStage,
        dialogue_clean_verified: false,
      });
      continue;
    }

    const absFile = match.file ? path.resolve(match.file) : null;
    const existsOnDisk = Boolean(absFile && fs.existsSync(absFile));
    const computedSha = match.sha256 || (existsOnDisk ? sha256File(absFile) : null);
    const relPath = match.relative_path || (absFile ? toPosixRelative(baseDir, absFile) : `stems/${path.basename(match.name)}`);
    const gainStage = match.gain_stage === 'post_duck' ? 'post_duck' : 'pre_duck';

    normalized.push({
      name: match.name || req.key,
      role: match.role || req.defaultRole,
      present: true,
      bytes_on_disk: existsOnDisk,
      file: absFile,
      relative_path: relPath,
      logical_uri: match.logical_uri || `artifact://episodes/${edl.episode_id}/stems/${path.basename(relPath)}`,
      sha256: computedSha,
      sample_rate: Number(match.sample_rate || edl.audio_sample_rate),
      channels: Number(match.channels || 2),
      total_samples: Number(match.total_samples || totalSamples),
      gain_stage: gainStage,
      dialogue_clean_verified: Boolean(match.dialogue_clean_verified === true),
      provenance: match.provenance || null,
    });
  }

  // Append any extra custom stems not in the standard 4
  const seenFiles = new Set(normalized.map(s => s.name.toLowerCase()));
  for (const st of provided) {
    if (!st || !st.name || seenFiles.has(st.name.toLowerCase())) continue;
    const absFile = st.file ? path.resolve(st.file) : null;
    const existsOnDisk = Boolean(absFile && fs.existsSync(absFile));
    normalized.push({
      name: st.name,
      role: st.role || 'auxiliary',
      present: true,
      bytes_on_disk: existsOnDisk,
      file: absFile,
      relative_path: st.relative_path || (absFile ? toPosixRelative(baseDir, absFile) : `stems/${st.name}`),
      logical_uri: st.logical_uri || `artifact://episodes/${edl.episode_id}/stems/${st.name}`,
      sha256: st.sha256 || (existsOnDisk ? sha256File(absFile) : null),
      sample_rate: Number(st.sample_rate || edl.audio_sample_rate),
      channels: Number(st.channels || 2),
      total_samples: Number(st.total_samples || totalSamples),
      gain_stage: st.gain_stage === 'post_duck' ? 'post_duck' : 'pre_duck',
      dialogue_clean_verified: Boolean(st.dialogue_clean_verified === true),
    });
  }

  return { stems: normalized, missingStems };
}

/**
 * Export FCP7 XMEML v4 + portable relink manifest from a compiled EDL.
 */
export function exportNlePackage({
  edl,
  stems = [],
  masterRef = null,
  targetNle = 'premiere_fcp7_v4',
  outXmlPath = null,
  outManifestPath = null,
  packageRoot = null,
  writeFiles = true,
  verifySourceHashes = true,
  stemsSeparated = null,
  stemsMixedIntoMaster = null,
  masterStemsEquivalent = null,
  busProvenance = null,
} = {}) {
  if (!edl || !Array.isArray(edl.shots) || edl.shots.length === 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'INVALID_EDL',
      reason: 'Valid compiled EDL with >= 1 shots is required',
    };
  }

  if (!SUPPORTED_TARGETS.has(targetNle)) {
    return {
      ok: false,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'UNSUPPORTED_TARGET_NLE',
      reason: `Unsupported targetNle "${targetNle}". Supported: ${Array.from(SUPPORTED_TARGETS).join(', ')}`,
    };
  }

  const baseDir = packageRoot
    ? path.resolve(packageRoot)
    : (outXmlPath ? path.dirname(path.resolve(outXmlPath)) : process.cwd());

  const lastShot = edl.shots[edl.shots.length - 1];
  const frameDrift = edl.total_frames - lastShot.timeline_end_frame;
  if (frameDrift !== 0) {
    return {
      ok: false,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'EDL_SEQUENCE_FRAME_DRIFT',
      frame_drift: frameDrift,
      reason: `EDL total_frames (${edl.total_frames}) does not match final clip end (${lastShot.timeline_end_frame})`,
    };
  }

  // FCP7 timebase & NTSC flag: 24000/1001 -> timebase=24, ntsc=TRUE; 24/1 -> timebase=24, ntsc=FALSE
  const isNtsc = edl.fps_den === 1001;
  const timebase = isNtsc ? Math.round(edl.fps_num / 1000) : Math.round(edl.fps_num / edl.fps_den);
  const ntscTag = isNtsc ? 'TRUE' : 'FALSE';
  const width = edl.resolution?.width || 1920;
  const height = edl.resolution?.height || 1080;

  // Map transitions by outgoing & incoming shot_id
  const transitionAfterShot = new Map();
  const transitionBeforeShot = new Map();
  for (const tr of (edl.transitions || [])) {
    if (tr?.from_shot_id) transitionAfterShot.set(tr.from_shot_id, tr);
    if (tr?.to_shot_id) transitionBeforeShot.set(tr.to_shot_id, tr);
  }

  // F11 (FAIL-CLOSED): Validate every clip's source trim bounds, transition handle headroom,
  // and on-disk source SHA-256 hash BEFORE emitting XML or relink manifest!
  for (let i = 0; i < edl.shots.length; i += 1) {
    const s = edl.shots[i];
    const srcIn = Number.isInteger(s.source_in_frame) ? s.source_in_frame : s.source_in_frames;
    const srcOut = Number.isInteger(s.source_out_frame) ? s.source_out_frame : s.source_out_frames;
    const srcTotal = s.source_total_frames;

    if (
      !Number.isInteger(srcIn) ||
      !Number.isInteger(srcOut) ||
      srcIn < 0 ||
      srcOut <= srcIn ||
      (Number.isInteger(srcTotal) && srcTotal > 0 && srcOut > srcTotal)
    ) {
      return {
        ok: false,
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'NLE_SOURCE_TRIM_OUT_OF_BOUNDS',
        shot_id: s.shot_id,
        source_in_frame: srcIn,
        source_out_frame: srcOut,
        source_total_frames: srcTotal,
        reason: `NLE clip "${s.shot_id}" source trim [${srcIn}, ${srcOut}) is out of bounds for source_total_frames=${srcTotal}`,
      };
    }

    const trIn = transitionBeforeShot.get(s.shot_id);
    if (trIn && trIn.duration_frames > 0) {
      const reqHead = Math.max(0, trIn.cut_frame - trIn.start_frame);
      if (srcIn < reqHead) {
        return {
          ok: false,
          verdict: 'FAIL',
          exit_code: EXIT_CODES.FAIL,
          code: 'NLE_SOURCE_TRIM_OUT_OF_BOUNDS',
          shot_id: s.shot_id,
          source_in_frame: srcIn,
          required_head_handle: reqHead,
          reason: `NLE clip "${s.shot_id}" source_in_frame (${srcIn}) lacks required head handle (${reqHead}f) for transition ${trIn.transition_id || trIn.type}`,
        };
      }
    }

    const trOut = transitionAfterShot.get(s.shot_id);
    if (trOut && trOut.duration_frames > 0 && Number.isInteger(srcTotal) && srcTotal > 0) {
      const reqTail = Math.max(0, trOut.end_frame - trOut.cut_frame);
      if (srcOut + reqTail > srcTotal) {
        return {
          ok: false,
          verdict: 'FAIL',
          exit_code: EXIT_CODES.FAIL,
          code: 'NLE_SOURCE_TRIM_OUT_OF_BOUNDS',
          shot_id: s.shot_id,
          source_out_frame: srcOut,
          source_total_frames: srcTotal,
          required_tail_handle: reqTail,
          reason: `NLE clip "${s.shot_id}" source_out_frame (${srcOut}) + tail handle (${reqTail}f) exceeds source_total_frames (${srcTotal})`,
        };
      }
    }

    if (verifySourceHashes !== false && s.artifact_path) {
      const expectedHash = s.source_artifact_sha256 || s.source_sha256 || null;
      const absArt = path.resolve(String(s.artifact_path));
      if (expectedHash && fs.existsSync(absArt)) {
        const actualHash = sha256File(absArt);
        if (actualHash !== expectedHash) {
          return {
            ok: false,
            verdict: 'FAIL',
            exit_code: EXIT_CODES.FAIL,
            code: 'NLE_SOURCE_HASH_MISMATCH',
            shot_id: s.shot_id,
            artifact_path: absArt,
            expected_sha256: expectedHash,
            actual_sha256: actualHash,
            reason: `NLE clip "${s.shot_id}" hash mismatch against referenced file on disk (expected ${expectedHash}, actual ${actualHash})`,
          };
        }
      }
    }
  }

  const videoTrackNodes = [];
  const unsupportedEffects = [];
  const relinkEntries = [];
  let bakedRequired = false;
  let emittedTransitionItems = 0;

  for (let i = 0; i < edl.shots.length; i += 1) {
    const s = edl.shots[i];
    const clipId = `clip_v_${i + 1}`;
    const fileId = `file_v_${i + 1}`;
    const fileName = s.artifact_path ? path.basename(s.artifact_path) : `${s.shot_id}.mov`;
    const relPath = s.artifact_path ? toPosixRelative(baseDir, s.artifact_path) : `media/${fileName}`;
    const logicalUri = s.logical_uri || `artifact://episodes/${edl.episode_id}/takes/${s.take_id}/${fileName}`;
    const pathUrl = toPortablePathUrl(relPath, fileName);
    const clipSha = s.source_artifact_sha256 || s.source_sha256 || null;

    relinkEntries.push({
      id: fileId,
      kind: 'video_take',
      shot_id: s.shot_id,
      take_id: s.take_id,
      relative_path: relPath,
      logical_uri: logicalUri,
      sha256: clipSha,
      source_in_frame: s.source_in_frame,
      source_out_frame: s.source_out_frame,
      source_total_frames: s.source_total_frames,
    });

    videoTrackNodes.push(`          <clipitem id="${xmlEsc(clipId)}">
            <name>${xmlEsc(s.shot_id)}</name>
            <duration>${s.source_total_frames}</duration>
            <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
            <start>${s.timeline_start_frame}</start>
            <end>${s.timeline_end_frame}</end>
            <in>${s.source_in_frame}</in>
            <out>${s.source_out_frame}</out>
            <file id="${xmlEsc(fileId)}">
              <name>${xmlEsc(fileName)}</name>
              <pathurl>${xmlEsc(pathUrl)}</pathurl>
              <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
              <duration>${s.source_total_frames}</duration>
              <media>
                <video>
                  <samplecharacteristics>
                    <width>${width}</width>
                    <height>${height}</height>
                  </samplecharacteristics>
                </video>
              </media>
            </file>
          </clipitem>`);

    const tr = transitionAfterShot.get(s.shot_id);
    if (tr && tr.duration_frames > 0) {
      const nativeSpec = !tr.baked ? NATIVE_FCP7_TRANSITIONS[String(tr.type).toLowerCase()] : null;
      if (nativeSpec) {
        emittedTransitionItems += 1;
        videoTrackNodes.push(`          <transitionitem>
            <start>${tr.start_frame}</start>
            <end>${tr.end_frame}</end>
            <alignment>${xmlEsc(tr.alignment || 'center')}</alignment>
            <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
            <effect>
              <name>${xmlEsc(nativeSpec.name)}</name>
              <effectid>${xmlEsc(nativeSpec.effectid)}</effectid>
              <effectcategory>${xmlEsc(nativeSpec.category)}</effectcategory>
              <effecttype>transition</effecttype>
              <mediatype>video</mediatype>
            </effect>
          </transitionitem>`);
      } else {
        bakedRequired = true;
        unsupportedEffects.push({
          transition_id: tr.transition_id,
          from_shot_id: tr.from_shot_id,
          to_shot_id: tr.to_shot_id,
          type: tr.effect_name || tr.type,
          canonical_type: tr.type,
          effect_name: tr.effect_name || tr.type,
          duration_frames: tr.duration_frames,
          start_frame: tr.start_frame,
          end_frame: tr.end_frame,
          baked: true,
          reason: tr.baked
            ? `Transition "${tr.effect_name || tr.type}" is marked baked=true (not natively representable in ${targetNle})`
            : `Transition type "${tr.effect_name || tr.type}" is not natively representable in ${targetNle}; pre-baked transition segment required`,
        });
      }
    }
  }

  const { stems: normalizedStems, missingStems } = normalizeStems(stems, edl, baseDir);
  const audioTrackNodes = [];

  // D09: When bus stems (Bus1_Dialogue / Bus2_Ambience / Bus3_Music) are present alongside
  // FINAL_REFERENCE_MIX.wav, emit <enabled>FALSE</enabled> on the reference track so Premiere Pro /
  // DaVinci Resolve NEVER play double audio!
  const hasBusStemsPresent = normalizedStems.some(
    (s) =>
      s.present &&
      (s.role === 'dialogue' ||
        s.role === 'ambience' ||
        s.role === 'music' ||
        /^Bus[123]_/i.test(String(s.name || '')))
  );

  for (let idx = 0; idx < normalizedStems.length; idx += 1) {
    const st = normalizedStems[idx];
    if (!st.present) continue;
    const clipId = `clip_a_${idx + 1}`;
    const fileId = `file_a_${idx + 1}`;
    const fileName = st.relative_path ? path.basename(st.relative_path) : `${st.name}.wav`;
    const pathUrl = toPortablePathUrl(st.relative_path, fileName);
    const isReferenceMixTrack =
      st.role === 'reference_mix' || /FINAL_REFERENCE_MIX/i.test(String(st.name || ''));
    const disableReferenceTrack = Boolean(isReferenceMixTrack && hasBusStemsPresent);

    relinkEntries.push({
      id: fileId,
      kind: 'audio_stem',
      name: st.name,
      role: st.role,
      enabled_in_nle: !disableReferenceTrack,
      gain_stage: st.gain_stage,
      dialogue_clean_verified: st.dialogue_clean_verified,
      provenance: st.provenance || null,
      relative_path: st.relative_path,
      logical_uri: st.logical_uri,
      sha256: st.sha256,
    });

    const trackEnabledXml = disableReferenceTrack ? '\n          <enabled>FALSE</enabled>' : '';
    const clipEnabledXml = disableReferenceTrack ? '\n            <enabled>FALSE</enabled>' : '';

    audioTrackNodes.push(`        <track>${trackEnabledXml}
          <clipitem id="${xmlEsc(clipId)}">
            <name>${xmlEsc(st.name)}</name>${clipEnabledXml}
            <duration>${edl.total_frames}</duration>
            <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
            <start>0</start>
            <end>${edl.total_frames}</end>
            <in>0</in>
            <out>${edl.total_frames}</out>
            <file id="${xmlEsc(fileId)}">
              <name>${xmlEsc(fileName)}</name>
              <pathurl>${xmlEsc(pathUrl)}</pathurl>
              <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
              <duration>${edl.total_frames}</duration>
              <media>
                <audio>
                  <samplecharacteristics>
                    <depth>16</depth>
                    <samplerate>${st.sample_rate}</samplerate>
                  </samplecharacteristics>
                  <channelcount>${st.channels}</channelcount>
                </audio>
              </media>
            </file>
          </clipitem>
        </track>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <sequence id="seq_${xmlEsc(edl.episode_id)}">
    <name>${xmlEsc(edl.title || edl.episode_id)}</name>
    <duration>${edl.total_frames}</duration>
    <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
    <media>
      <video>
        <format>
          <samplecharacteristics>
            <width>${width}</width>
            <height>${height}</height>
            <rate><timebase>${timebase}</timebase><ntsc>${ntscTag}</ntsc></rate>
          </samplecharacteristics>
        </format>
        <track>
${videoTrackNodes.join('\n')}
        </track>
      </video>
      <audio>
        <numOutputChannels>2</numOutputChannels>
${audioTrackNodes.join('\n')}
      </audio>
    </media>
  </sequence>
</xmeml>
`;

  const masterRefMeta = masterRef
    ? {
        relative_path: masterRef.file ? toPosixRelative(baseDir, masterRef.file) : (masterRef.relative_path || null),
        logical_uri: masterRef.logical_uri || `artifact://episodes/${edl.episode_id}/master/${path.basename(masterRef.file || 'master.mp4')}`,
        sha256: masterRef.sha256 || (masterRef.file && fs.existsSync(masterRef.file) ? sha256File(masterRef.file) : null),
      }
    : null;

  const manifest = {
    schema_version: '1.0.0',
    exporter_version: NLE_EXPORTER_VERSION,
    target_nle: targetNle,
    nle_source_mode: edl.nle_source_mode || null,
    nle_import_status: 'XML_GENERATED_UNVERIFIED',
    episode_id: edl.episode_id,
    edl_hash: edl.edl_hash,
    fps_num: edl.fps_num,
    fps_den: edl.fps_den,
    sequence_duration_frames: edl.total_frames,
    final_clip_end_frame: lastShot.timeline_end_frame,
    frame_drift: 0,
    shot_count: edl.shots.length,
    transitions_total: (edl.transitions || []).length,
    transition_items_emitted: emittedTransitionItems,
    baked: bakedRequired,
    unsupported_effects: unsupportedEffects,
    stems: normalizedStems,
    stems_separated: stemsSeparated,
    stems_mixed_into_master: stemsMixedIntoMaster,
    master_stems_equivalent: masterStemsEquivalent,
    reference_track_disabled_in_xml: hasBusStemsPresent && normalizedStems.some((s) => s.present && s.role === 'reference_mix'),
    bus_provenance: busProvenance,
    missing_standard_stems: missingStems,
    master_reference: masterRefMeta,
    relink_manifest: relinkEntries,
    xml_relative_path: outXmlPath ? toPosixRelative(baseDir, outXmlPath) : null,
    exported_at: new Date().toISOString(),
  };
  manifest.manifest_hash = sha256Canonical({ ...manifest, exported_at: undefined });

  if (writeFiles) {
    if (outXmlPath) {
      fs.mkdirSync(path.dirname(path.resolve(outXmlPath)), { recursive: true });
      fs.writeFileSync(outXmlPath, xml, 'utf8');
    }
    if (outManifestPath) {
      fs.mkdirSync(path.dirname(path.resolve(outManifestPath)), { recursive: true });
      fs.writeFileSync(outManifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    }
  }

  return {
    ok: true,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    code: 'NLE_EXPORTED',
    xml,
    manifest,
    out_xml_path: outXmlPath ? path.resolve(outXmlPath) : null,
    out_manifest_path: outManifestPath ? path.resolve(outManifestPath) : null,
  };
}
