#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.2 Real 3-Bus Audio Mixer & Sidechain Ducking Engine
 * Tasks: V32-03, D09 (AUD32-F10)
 *
 * Pure Node.js v20+ ESM + local FFmpeg — ZERO external npm dependencies, ZERO hardcoded paths.
 * Guarantees:
 * - Normalizes Bus1_Dialogue, Bus2_Ambience, and Bus3_Music to exact master sample count @ 48 kHz stereo PCM.
 * - Routes actual supplied WAV/audio stems through FFmpeg sidechaincompress (~ -8 dB ducking on Ambience & Music
 *   keyed by Dialogue), amix=inputs=3:normalize=0:duration=first, and broadcast loudnorm (I=-14, TP=-1.5, LRA=11).
 * - Writes pre-AAC sample-accurate FINAL_REFERENCE_MIX.wav matching exact target sample count
 *   (zero AAC encoder priming drift!), ready to be muxed directly into the MP4 master.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolveConfig } from '../runtime/doctor.mjs';
import { sha256File } from './media-validator.mjs';

export const AUDIO_MIXER_VERSION = 'film-core-audio-mixer/3.2.0';

function runFfmpeg(ffmpegBin, args, timeoutMs = 120000) {
  const res = spawnSync(ffmpegBin, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 50 * 1024 * 1024,
  });
  if (res.error) {
    throw new Error(`ffmpeg audio-mixer exec error (${res.error.code || res.error.message})`);
  }
  if (res.status !== 0) {
    throw new Error(`ffmpeg audio-mixer exited ${res.status}: ${String(res.stderr || '').slice(-1000)}`);
  }
  return res;
}

/**
 * Parse exact PCM sample frame count directly from a WAV RIFF header (zero subprocess overhead).
 */
export function probeWavSampleCount(wavPath) {
  try {
    const buf = fs.readFileSync(wavPath);
    if (buf.length < 44) return null;
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
      return null;
    }
    let offset = 12;
    let channels = null;
    let sampleRate = null;
    let bitsPerSample = null;
    let dataSize = null;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.toString('ascii', offset, offset + 4);
      const chunkSize = buf.readUInt32LE(offset + 4);
      const dataStart = offset + 8;
      if (chunkId === 'fmt ' && dataStart + 16 <= buf.length) {
        channels = buf.readUInt16LE(dataStart + 2);
        sampleRate = buf.readUInt32LE(dataStart + 4);
        bitsPerSample = buf.readUInt16LE(dataStart + 14);
      } else if (chunkId === 'data') {
        dataSize = chunkSize;
      }
      offset = dataStart + chunkSize + (chunkSize % 2);
    }
    if (!channels || !bitsPerSample || dataSize === null) return null;
    const bytesPerFrame = channels * (bitsPerSample / 8);
    if (bytesPerFrame <= 0) return null;
    return {
      sample_count: Math.floor(dataSize / bytesPerFrame),
      sample_rate: sampleRate,
      channels,
      bits_per_sample: bitsPerSample,
      data_bytes: dataSize,
    };
  } catch {
    return null;
  }
}

/**
 * Build deterministic FFmpeg 3-bus audio mix filter graph:
 *  - Exact sample trim/pad on all 3 buses (48000 Hz stereo)
 *  - Optional J/L-cut offset via adelay
 *  - Optional sidechaincompress (~ -8 dB ducking on Ambience & Music keyed by Dialogue)
 *  - amix=inputs=3:normalize=0:duration=first
 *  - loudnorm=I=-14:TP=-1.5:LRA=11 followed by exact sample-accurate post-trim
 */
export function buildThreeBusFilterGraph({
  sampleRate = 48000,
  exactSamples,
  enableDucking = true,
  duckingThreshold = 0.025,
  duckingRatio = 2.6,
  duckingAmbienceRatio = 2.2,
  duckingAttackMs = 20,
  duckingReleaseMs = 250,
  targetLufs = -14.0,
  targetTruePeakDb = -1.5,
  targetLra = 11.0,
  enableLoudnorm = true,
  jCutOffsetMs = 0,
  lCutOffsetMs = 0,
} = {}) {
  const sr = Number(sampleRate) || 48000;
  const samples = Math.max(1, Math.round(Number(exactSamples)));
  const dlgDelay = Number(jCutOffsetMs) > 0 ? `,adelay=${Math.round(jCutOffsetMs)}|${Math.round(jCutOffsetMs)}` : '';
  const ambDelay = Number(lCutOffsetMs) > 0 ? `,adelay=${Math.round(lCutOffsetMs)}|${Math.round(lCutOffsetMs)}` : '';

  const parts = [
    `[0:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=stereo${dlgDelay},apad,atrim=start_sample=0:end_sample=${samples},asetpts=PTS-STARTPTS[dlg_in]`,
    `[1:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=stereo${ambDelay},apad,atrim=start_sample=0:end_sample=${samples},asetpts=PTS-STARTPTS[amb_in]`,
    `[2:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=start_sample=0:end_sample=${samples},asetpts=PTS-STARTPTS[mus_in]`,
  ];

  if (enableDucking !== false) {
    parts.push('[dlg_in]asplit=3[dlg_mix][dlg_sc_amb][dlg_sc_mus]');
    parts.push(
      `[amb_in][dlg_sc_amb]sidechaincompress=threshold=${duckingThreshold}:ratio=${duckingAmbienceRatio}:attack=${duckingAttackMs}:release=${duckingReleaseMs}:makeup=1[amb_ducked]`
    );
    parts.push(
      `[mus_in][dlg_sc_mus]sidechaincompress=threshold=${duckingThreshold}:ratio=${duckingRatio}:attack=${duckingAttackMs}:release=${duckingReleaseMs}:makeup=1[mus_ducked]`
    );
    parts.push('[dlg_mix][amb_ducked][mus_ducked]amix=inputs=3:normalize=0:duration=first[summed]');
  } else {
    parts.push('[dlg_in][amb_in][mus_in]amix=inputs=3:normalize=0:duration=first[summed]');
  }

  const normStage =
    enableLoudnorm !== false
      ? `loudnorm=I=${targetLufs}:TP=${targetTruePeakDb}:LRA=${targetLra},`
      : '';

  // Post-loudnorm resample + exact sample-count trim guarantees ZERO drift on FINAL_REFERENCE_MIX.wav
  parts.push(
    `[summed]${normStage}aresample=${sr},aformat=sample_fmts=s16:channel_layouts=stereo,apad,atrim=start_sample=0:end_sample=${samples},asetpts=PTS-STARTPTS[mix_out]`
  );

  return {
    filter_complex: parts.join(';'),
    output_pad: '[mix_out]',
    exact_samples: samples,
    exact_duration_sec: Number((samples / sr).toFixed(6)),
    sample_rate: sr,
    ducking_enabled: enableDucking !== false,
    loudnorm_enabled: enableLoudnorm !== false,
  };
}

/**
 * Normalize a single bus audio file (or generate exact-sample silence if absent) to stereo s16le WAV.
 */
export function normalizeAudioBusToExactSamples({
  ffmpegBin = null,
  inputPath = null,
  outputWavPath,
  sampleRate = 48000,
  exactSamples,
  timeoutMs = 120000,
} = {}) {
  const bin = ffmpegBin || resolveConfig().config.ffmpegBin;
  const sr = Number(sampleRate) || 48000;
  const samples = Math.max(1, Math.round(Number(exactSamples)));
  const durSecStr = ((samples + sr) / sr).toFixed(6);
  const absOut = path.resolve(outputWavPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const hasInput = Boolean(inputPath && fs.existsSync(path.resolve(String(inputPath))));
  if (hasInput) {
    runFfmpeg(
      bin,
      [
        '-y', '-v', 'error',
        '-i', path.resolve(String(inputPath)),
        '-vn',
        '-af', `aresample=${sr},aformat=sample_fmts=s16:channel_layouts=stereo,apad,atrim=start_sample=0:end_sample=${samples},asetpts=PTS-STARTPTS`,
        '-c:a', 'pcm_s16le',
        '-ar', String(sr),
        '-ac', '2',
        absOut,
      ],
      timeoutMs
    );
  } else {
    runFfmpeg(
      bin,
      [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-t', durSecStr, '-i', `anullsrc=channel_layout=stereo:sample_rate=${sr}`,
        '-af', `atrim=start_sample=0:end_sample=${samples},asetpts=PTS-STARTPTS`,
        '-c:a', 'pcm_s16le',
        '-ar', String(sr),
        '-ac', '2',
        absOut,
      ],
      timeoutMs
    );
  }

  const probed = probeWavSampleCount(absOut);
  return {
    file: absOut,
    from_input: hasInput,
    sha256: sha256File(absOut),
    sample_count: probed?.sample_count ?? samples,
    sample_rate: probed?.sample_rate ?? sr,
    channels: probed?.channels ?? 2,
  };
}

/**
 * Execute real 3-bus audio mix (Dialogue + Ambience + Music -> pre-AAC sample-accurate FINAL_REFERENCE_MIX.wav).
 */
export function mixThreeBusAudio({
  ffmpegBin = null,
  dialoguePath = null,
  ambiencePath = null,
  musicPath = null,
  masterDurationSec = null,
  sampleRate = 48000,
  targetSamples = null,
  outputReferenceWavPath,
  outputBusDir = null,
  stemOutputPaths = null,
  enableDucking = true,
  duckingThreshold = 0.025,
  duckingRatio = 2.6,
  duckingAmbienceRatio = 2.2,
  duckingAttackMs = 20,
  duckingReleaseMs = 250,
  targetLufs = -14.0,
  targetTruePeakDb = -1.5,
  targetLra = 11.0,
  enableLoudnorm = true,
  jCutOffsetMs = 0,
  lCutOffsetMs = 0,
  timeoutMs = 120000,
} = {}) {
  const bin = ffmpegBin || resolveConfig().config.ffmpegBin;
  const sr = Number(sampleRate) || 48000;
  const exactSamples =
    Number.isInteger(targetSamples) && targetSamples > 0
      ? targetSamples
      : Math.max(1, Math.round(Number(masterDurationSec || 0) * sr));

  if (!outputReferenceWavPath) {
    throw new Error('outputReferenceWavPath is required');
  }
  const absRefOut = path.resolve(outputReferenceWavPath);
  const busDir = outputBusDir ? path.resolve(outputBusDir) : path.dirname(absRefOut);
  fs.mkdirSync(busDir, { recursive: true });
  fs.mkdirSync(path.dirname(absRefOut), { recursive: true });

  const outDlgPath = stemOutputPaths?.Bus1_Dialogue
    ? path.resolve(stemOutputPaths.Bus1_Dialogue)
    : path.join(busDir, 'Bus1_Dialogue.wav');
  const outAmbPath = stemOutputPaths?.Bus2_Ambience
    ? path.resolve(stemOutputPaths.Bus2_Ambience)
    : path.join(busDir, 'Bus2_Ambience.wav');
  const outMusPath = stemOutputPaths?.Bus3_Music
    ? path.resolve(stemOutputPaths.Bus3_Music)
    : path.join(busDir, 'Bus3_Music.wav');

  // 1. Normalize each bus to exact master sample count @ 48 kHz stereo PCM
  const dlgNorm = normalizeAudioBusToExactSamples({
    ffmpegBin: bin,
    inputPath: dialoguePath,
    outputWavPath: outDlgPath,
    sampleRate: sr,
    exactSamples,
    timeoutMs,
  });
  const ambNorm = normalizeAudioBusToExactSamples({
    ffmpegBin: bin,
    inputPath: ambiencePath,
    outputWavPath: outAmbPath,
    sampleRate: sr,
    exactSamples,
    timeoutMs,
  });
  const musNorm = normalizeAudioBusToExactSamples({
    ffmpegBin: bin,
    inputPath: musicPath,
    outputWavPath: outMusPath,
    sampleRate: sr,
    exactSamples,
    timeoutMs,
  });

  // 2. Mix all 3 normalized buses through sidechaincompress + amix + loudnorm -> pre-AAC FINAL_REFERENCE_MIX.wav
  const graph = buildThreeBusFilterGraph({
    sampleRate: sr,
    exactSamples,
    enableDucking,
    duckingThreshold,
    duckingRatio,
    duckingAmbienceRatio,
    duckingAttackMs,
    duckingReleaseMs,
    targetLufs,
    targetTruePeakDb,
    targetLra,
    enableLoudnorm,
    jCutOffsetMs,
    lCutOffsetMs,
  });

  runFfmpeg(
    bin,
    [
      '-y', '-v', 'error',
      '-i', dlgNorm.file,
      '-i', ambNorm.file,
      '-i', musNorm.file,
      '-filter_complex', graph.filter_complex,
      '-map', graph.output_pad,
      '-c:a', 'pcm_s16le',
      '-ar', String(sr),
      '-ac', '2',
      absRefOut,
    ],
    timeoutMs
  );

  const refProbed = probeWavSampleCount(absRefOut);
  const refSampleCount = refProbed?.sample_count ?? null;

  return {
    ok: true,
    mixer_version: AUDIO_MIXER_VERSION,
    sample_rate: sr,
    target_samples: exactSamples,
    exact_duration_sec: graph.exact_duration_sec,
    ducking_enabled: graph.ducking_enabled,
    loudnorm_enabled: graph.loudnorm_enabled,
    loudnorm_target: { I: targetLufs, TP: targetTruePeakDb, LRA: targetLra },
    filter_complex: graph.filter_complex,
    buses: {
      Bus1_Dialogue: dlgNorm,
      Bus2_Ambience: ambNorm,
      Bus3_Music: musNorm,
    },
    reference_mix: {
      file: absRefOut,
      sha256: sha256File(absRefOut),
      sample_count: refSampleCount,
      sample_exact: refSampleCount === exactSamples,
      sample_rate: refProbed?.sample_rate ?? sr,
      channels: refProbed?.channels ?? 2,
    },
  };
}
