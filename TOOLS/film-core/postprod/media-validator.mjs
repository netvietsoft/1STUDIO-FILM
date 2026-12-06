#!/usr/bin/env node
/**
 * 1STUDIO-FILM V3.1 Fail-Closed Media Validator
 * Tasks: U03, PP-01..06, PP-13
 *
 * Pure Node.js v20+ ESM — ZERO external npm packages, ZERO hardcoded paths.
 * Strictly separates:
 *   - PASS (exit 0): decoded & verified against policy
 *   - FAIL (exit 2): corrupt/fake media, below policy dimensions, mid-stream decode error, missing required dialogue audio
 *   - BLOCKED (exit 4): missing file, hash mismatch, missing ffprobe/ffmpeg binary, subprocess timeout
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { EXIT_CODES, canonicalStringify, sha256Canonical } from '../runtime/doctor.mjs';

export const VALIDATOR_VERSION = 'film-core-media-validator/3.1.0';

// Standard IEEE 802.3 CRC32 table for real PNG chunk integrity verification (MAJ-02 #5)
const PNG_CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc32(slice) {
  let crc = 0xffffffff;
  for (let i = 0; i < slice.length; i += 1) {
    crc = PNG_CRC32_TABLE[(crc ^ slice[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const PNG_CHANNELS_BY_COLOR_TYPE = Object.freeze({
  0: 1, // Grayscale
  2: 3, // Truecolor RGB
  3: 1, // Indexed-color (palette)
  4: 2, // Grayscale + Alpha
  6: 4, // Truecolor RGBA
});

function expectedPngDecompressedBytes(width, height, bitDepth, colorType, interlace) {
  const channels = PNG_CHANNELS_BY_COLOR_TYPE[colorType];
  if (!channels) return null;
  if (interlace === 0) {
    const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
    return { total: height * (1 + rowBytes), rowStride: 1 + rowBytes };
  }
  if (interlace === 1) {
    // Adam7 7-pass interlace exact decompressed length
    const passDefs = [
      [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8],
      [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
    ];
    let total = 0;
    for (const [x0, y0, dx, dy] of passDefs) {
      const pw = width > x0 ? Math.ceil((width - x0) / dx) : 0;
      const ph = height > y0 ? Math.ceil((height - y0) / dy) : 0;
      if (pw > 0 && ph > 0) {
        total += ph * (1 + Math.ceil((pw * channels * bitDepth) / 8));
      }
    }
    return { total, rowStride: null };
  }
  return null;
}

export function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(64 * 1024);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

export function parseRationalFps(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (/^\d+\/\d+$/.test(s)) {
    const [nStr, dStr] = s.split('/');
    const num = Number.parseInt(nStr, 10);
    const den = Number.parseInt(dStr, 10);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) return null;
    return { num, den, float: num / den, raw: s };
  }
  const f = Number(s);
  if (Number.isFinite(f) && f > 0) {
    return { num: Math.round(f * 1000), den: 1000, float: f, raw: s };
  }
  return null;
}

const FFMPEG_PROBE_CACHE = new Map();

function probeFfmpegForImageDecode(ffmpegBin, timeoutMs = 5000) {
  if (!ffmpegBin) {
    return { ok: false, code: 'TOOL_MISSING', timedOut: false, error: 'ffmpeg binary not configured' };
  }
  if (FFMPEG_PROBE_CACHE.has(ffmpegBin)) {
    return { ok: true, code: 'OK', timedOut: false };
  }
  const res = spawnSync(ffmpegBin, ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
  });
  if (res.error) {
    if (res.error.code === 'ETIMEDOUT') {
      return { ok: false, code: 'PROBE_TIMEOUT', timedOut: true, error: 'ETIMEDOUT' };
    }
    return { ok: false, code: 'TOOL_MISSING', timedOut: false, error: res.error.code || res.error.message };
  }
  if (res.status !== 0) {
    return { ok: false, code: 'TOOL_MISSING', timedOut: false, error: `exit_${res.status}` };
  }
  FFMPEG_PROBE_CACHE.set(ffmpegBin, true);
  return { ok: true, code: 'OK', timedOut: false };
}

/**
 * Execute a real 1-frame pixel decode through FFmpeg (-v error -xerror) so header-only or
 * corrupted WebP/JPEG bitstreams fail closed (F14, MAJ-04).
 * When FFmpeg is unavailable, ALWAYS fails closed with BLOCKED / TOOL_MISSING (exit 4) —
 * NEVER fails open to PASS/IMAGE_VALID!
 */
function verifyImagePixelsViaFfmpeg(filePath, { ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg', timeoutMs = 15000 } = {}) {
  const probe = probeFfmpegForImageDecode(ffmpegBin, Math.min(timeoutMs, 5000));
  if (!probe.ok) {
    return {
      checked: false,
      ok: false,
      blocked: true,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: probe.timedOut ? 'PROBE_TIMEOUT' : 'TOOL_MISSING',
      pixel_decode_verified: false,
      reason: `ffmpeg unavailable for image pixel decode (${ffmpegBin}): ${probe.error || probe.code}`,
    };
  }
  const res = spawnSync(
    ffmpegBin,
    [
      '-hide_banner',
      '-v', 'error',
      '-xerror',
      '-i', filePath,
      '-frames:v', '1',
      '-vf', 'scale=2:2,format=rgb24',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      'pipe:1',
    ],
    {
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 4 * 1024 * 1024,
    }
  );
  if (res.error) {
    const isTimeout = res.error.code === 'ETIMEDOUT';
    const isMissing = res.error.code === 'ENOENT';
    return {
      checked: false,
      ok: false,
      blocked: true,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: isTimeout ? 'PROBE_TIMEOUT' : (isMissing ? 'TOOL_MISSING' : 'DECODE_EXEC_ERROR'),
      pixel_decode_verified: false,
      reason: `ffmpeg image decode exec error: ${res.error.code || res.error.message}`,
    };
  }
  const errText = Buffer.isBuffer(res.stderr) ? res.stderr.toString('utf8').trim() : String(res.stderr || '').trim();
  const decodedBytes = Buffer.isBuffer(res.stdout) ? res.stdout.length : Buffer.byteLength(String(res.stdout || ''));
  if (res.status !== 0 || errText.length > 0 || decodedBytes < 12) {
    return {
      checked: true,
      ok: false,
      blocked: false,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      pixel_decode_verified: false,
      reason: errText || `ffmpeg decoded ${decodedBytes} pixel bytes (expected >= 12, exit ${res.status})`,
    };
  }
  return { checked: true, ok: true, blocked: false, pixel_decode_verified: true, decoded_bytes: decodedBytes };
}

function validateWebpImageChunk(buf, fourcc, dataStart, chunkSize, containerEnd) {
  const dataEnd = dataStart + chunkSize;
  if (dataEnd > containerEnd || dataEnd > buf.length) {
    return { ok: false, code: 'WEBP_CHUNK_TRUNCATED', width: 0, height: 0 };
  }
  if (fourcc === 'VP8 ') {
    if (chunkSize <= 10) {
      return { ok: false, code: 'WEBP_MISSING_BITSTREAM', width: 0, height: 0 };
    }
    // Bit 0 of frame tag must be 0 (keyframe) and bytes 3..5 must match VP8 start code 0x9D 0x01 0x2A
    if (
      (buf[dataStart] & 0x01) !== 0 ||
      buf[dataStart + 3] !== 0x9D ||
      buf[dataStart + 4] !== 0x01 ||
      buf[dataStart + 5] !== 0x2A
    ) {
      return { ok: false, code: 'WEBP_VP8_BAD_SYNC', width: 0, height: 0 };
    }
    const width = buf.readUInt16LE(dataStart + 6) & 0x3FFF;
    const height = buf.readUInt16LE(dataStart + 8) & 0x3FFF;
    if (width <= 0 || height <= 0) {
      return { ok: false, code: 'WEBP_ZERO_DIMENSIONS', width, height };
    }
    return { ok: true, width, height };
  }
  if (fourcc === 'VP8L') {
    if (chunkSize <= 5) {
      return { ok: false, code: 'WEBP_MISSING_BITSTREAM', width: 0, height: 0 };
    }
    if (buf[dataStart] !== 0x2F) {
      return { ok: false, code: 'WEBP_VP8L_BAD_SIG', width: 0, height: 0 };
    }
    const bits = buf.readUInt32LE(dataStart + 1);
    const width = (bits & 0x3FFF) + 1;
    const height = ((bits >> 14) & 0x3FFF) + 1;
    if (width <= 0 || height <= 0) {
      return { ok: false, code: 'WEBP_ZERO_DIMENSIONS', width, height };
    }
    return { ok: true, width, height };
  }
  if (fourcc === 'ANMF') {
    // ANMF header is 16 bytes followed by nested VP8 / VP8L / ALPH sub-chunks
    if (chunkSize <= 16) {
      return { ok: false, code: 'WEBP_MISSING_BITSTREAM', width: 0, height: 0 };
    }
    let subOff = dataStart + 16;
    let foundSubPayload = false;
    while (subOff + 8 <= dataEnd) {
      const subFourcc = buf.toString('ascii', subOff, subOff + 4);
      const subSize = buf.readUInt32LE(subOff + 4);
      const subDataStart = subOff + 8;
      const subDataEnd = subDataStart + subSize;
      if (subDataEnd > dataEnd) {
        return { ok: false, code: 'WEBP_CHUNK_TRUNCATED', width: 0, height: 0 };
      }
      if (subFourcc === 'VP8 ' || subFourcc === 'VP8L') {
        const subCheck = validateWebpImageChunk(buf, subFourcc, subDataStart, subSize, dataEnd);
        if (!subCheck.ok) return subCheck;
        foundSubPayload = true;
      }
      subOff = subDataEnd + (subSize & 1);
    }
    if (!foundSubPayload) {
      return { ok: false, code: 'WEBP_MISSING_BITSTREAM', width: 0, height: 0 };
    }
    return { ok: true, width: 0, height: 0 };
  }
  return { ok: false, code: 'WEBP_UNKNOWN_CHUNK', width: 0, height: 0 };
}

/**
 * Real binary + pixel decoder for PNG, JPEG, and WebP (F14).
 * - PNG: full CRC32 on every chunk + zlib.inflateSync(IDAT) + scanline filter check + IEND.
 * - JPEG: SOI/SOF/SOS/non-empty scan bytes/EOI + real 1-frame FFmpeg pixel decode.
 * - WebP: RIFF chunk walk verifying VP8/VP8L/ANMF bitstream payload (never trusting VP8X alone!)
 *   + real 1-frame FFmpeg pixel decode.
 */
export function decodeImageBinary(
  filePath,
  {
    ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg',
    verifyPixelsWithFfmpeg = true,
    timeoutMs = 15000,
  } = {}
) {
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const byte_size = buf.length;

  if (byte_size < 16) {
    return { valid: false, code: 'IMAGE_TOO_SHORT', sha256, byte_size, format: null, width: 0, height: 0 };
  }

  // 1. PNG: 89 50 4E 47 0D 0A 1A 0A + valid IHDR + CRC32 on every chunk + zlib.inflateSync(IDAT) + scanline check + IEND
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
    buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A
  ) {
    if (byte_size < 33) {
      return { valid: false, code: 'PNG_TRUNCATED', sha256, byte_size, format: 'png', width: 0, height: 0 };
    }
    const ihdrLen = buf.readUInt32BE(8);
    const ihdrType = buf.toString('ascii', 12, 16);
    if (ihdrLen !== 13 || ihdrType !== 'IHDR') {
      return { valid: false, code: 'PNG_INVALID_IHDR', sha256, byte_size, format: 'png', width: 0, height: 0 };
    }
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const bitDepth = buf[24];
    const colorType = buf[25];
    const compressionMethod = buf[26];
    const filterMethod = buf[27];
    const interlaceMethod = buf[28];
    const allowedDepthsByColor = {
      0: new Set([1, 2, 4, 8, 16]),
      2: new Set([8, 16]),
      3: new Set([1, 2, 4, 8]),
      4: new Set([8, 16]),
      6: new Set([8, 16]),
    };
    const allowedDepths = allowedDepthsByColor[colorType];
    if (
      width <= 0 ||
      height <= 0 ||
      !allowedDepths ||
      !allowedDepths.has(bitDepth) ||
      compressionMethod !== 0 ||
      filterMethod !== 0 ||
      (interlaceMethod !== 0 && interlaceMethod !== 1)
    ) {
      return { valid: false, code: 'PNG_INVALID_HEADER_FIELDS', sha256, byte_size, format: 'png', width, height };
    }
    let offset = 8;
    const idatChunks = [];
    let hasIend = false;
    while (offset + 12 <= byte_size) {
      const len = buf.readUInt32BE(offset);
      const type = buf.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      const crcEnd = dataEnd + 4;
      if (crcEnd > byte_size) {
        return { valid: false, code: 'PNG_CHUNK_TRUNCATED', sha256, byte_size, format: 'png', width, height };
      }
      // Verify CRC32 on EVERY PNG chunk (rejects fake/corrupted chunks even when chunk headers look valid!)
      const expectedCrc = buf.readUInt32BE(dataEnd);
      const actualCrc = pngCrc32(buf.subarray(offset + 4, dataEnd));
      if (actualCrc !== expectedCrc) {
        return { valid: false, code: 'PNG_INVALID_CRC', sha256, byte_size, format: 'png', width, height };
      }
      if (type === 'IDAT') {
        idatChunks.push(buf.subarray(dataStart, dataEnd));
      }
      if (type === 'IEND') {
        if (len !== 0) {
          return { valid: false, code: 'PNG_INVALID_IEND', sha256, byte_size, format: 'png', width, height };
        }
        hasIend = true;
        break;
      }
      offset = crcEnd;
    }
    if (idatChunks.length === 0 || !hasIend) {
      return { valid: false, code: 'PNG_MISSING_IDAT_OR_IEND', sha256, byte_size, format: 'png', width, height };
    }
    // Decompress concatenated IDAT stream with zlib.inflateSync & verify exact pixel byte count + scanline filters!
    let rawPixels;
    try {
      rawPixels = zlib.inflateSync(Buffer.concat(idatChunks));
    } catch {
      return { valid: false, code: 'PNG_IDAT_ZLIB_DECODE_FAILED', sha256, byte_size, format: 'png', width, height };
    }
    const expectedLayout = expectedPngDecompressedBytes(width, height, bitDepth, colorType, interlaceMethod);
    if (!expectedLayout || rawPixels.length !== expectedLayout.total) {
      return { valid: false, code: 'PNG_IDAT_LENGTH_MISMATCH', sha256, byte_size, format: 'png', width, height };
    }
    if (expectedLayout.rowStride !== null) {
      for (let y = 0; y < height; y += 1) {
        const filterByte = rawPixels[y * expectedLayout.rowStride];
        if (filterByte > 4) {
          return { valid: false, code: 'PNG_INVALID_SCANLINE_FILTER', sha256, byte_size, format: 'png', width, height };
        }
      }
    }
    return {
      valid: true,
      code: 'IMAGE_DECODED',
      sha256,
      byte_size,
      format: 'png',
      width,
      height,
      pixel_decode_verified: true,
    };
  }

  // 2. JPEG: FF D8 ... DQT (FF DB) ... SOF ... SOS (FF DA) + non-empty scan bytes ... EOI (FF D9) + real pixel decode (F14)
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let offset = 2;
    let width = 0;
    let height = 0;
    let hasSof = false;
    let hasSos = false;
    let hasDqt = false;
    const sofMarkers = new Set([0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF]);

    while (offset + 2 <= byte_size) {
      if (buf[offset] !== 0xFF) {
        return { valid: false, code: 'JPEG_CORRUPT_MARKER', sha256, byte_size, format: 'jpeg', width, height };
      }
      while (offset < byte_size && buf[offset] === 0xFF) offset += 1;
      if (offset >= byte_size) break;
      const marker = buf[offset];
      offset += 1;
      if (marker === 0xD9) break; // EOI before SOS
      if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) continue;
      if (offset + 2 > byte_size) {
        return { valid: false, code: 'JPEG_TRUNCATED_SEGMENT', sha256, byte_size, format: 'jpeg', width, height };
      }
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > byte_size) {
        return { valid: false, code: 'JPEG_INVALID_SEGMENT_LENGTH', sha256, byte_size, format: 'jpeg', width, height };
      }
      if (marker === 0xDB) {
        // DQT (Define Quantization Table, ITU-T T.81 B.2.4.1): 1+ valid 8-bit (64B) or 16-bit (128B) non-zero table before SOS
        const segEnd = offset + segLen;
        let qPos = offset + 2;
        let tablesInSeg = 0;
        while (qPos < segEnd) {
          const pqTq = buf[qPos];
          qPos += 1;
          const pq = pqTq >> 4;
          const tq = pqTq & 0x0F;
          if ((pq !== 0 && pq !== 1) || tq > 3) {
            return {
              valid: false,
              code: 'JPEG_INVALID_DQT',
              reason: `JPEG invalid DQT header (Pq=${pq}, Tq=${tq})`,
              sha256,
              byte_size,
              format: 'jpeg',
              width,
              height,
            };
          }
          const tableBytes = pq === 0 ? 64 : 128;
          if (qPos + tableBytes > segEnd) {
            return {
              valid: false,
              code: 'JPEG_INVALID_DQT',
              reason: 'JPEG DQT table payload truncated',
              sha256,
              byte_size,
              format: 'jpeg',
              width,
              height,
            };
          }
          if (pq === 0) {
            for (let k = 0; k < 64; k += 1) {
              if (buf[qPos + k] === 0) {
                return {
                  valid: false,
                  code: 'JPEG_INVALID_DQT',
                  reason: 'JPEG DQT table contains zero quantization value',
                  sha256,
                  byte_size,
                  format: 'jpeg',
                  width,
                  height,
                };
              }
            }
          } else {
            for (let k = 0; k < 64; k += 1) {
              if (buf.readUInt16BE(qPos + k * 2) === 0) {
                return {
                  valid: false,
                  code: 'JPEG_INVALID_DQT',
                  reason: 'JPEG 16-bit DQT table contains zero quantization value',
                  sha256,
                  byte_size,
                  format: 'jpeg',
                  width,
                  height,
                };
              }
            }
          }
          qPos += tableBytes;
          tablesInSeg += 1;
        }
        if (tablesInSeg < 1) {
          return {
            valid: false,
            code: 'JPEG_INVALID_DQT',
            reason: 'JPEG DQT segment contains no quantization tables',
            sha256,
            byte_size,
            format: 'jpeg',
            width,
            height,
          };
        }
        hasDqt = true;
      }
      if (sofMarkers.has(marker)) {
        if (segLen < 7) {
          return { valid: false, code: 'JPEG_INVALID_SOF', sha256, byte_size, format: 'jpeg', width, height };
        }
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
        hasSof = width > 0 && height > 0;
      }
      if (marker === 0xDA) {
        hasSos = true;
        offset += segLen;
        break;
      }
      offset += segLen;
    }

    // Verify EOI (FF D9) exists after SOS AND non-empty entropy scan bytes lie between SOS and EOI
    let eoiOffset = -1;
    for (let i = byte_size - 2; i >= Math.max(2, offset); i -= 1) {
      if (buf[i] === 0xFF && buf[i + 1] === 0xD9) {
        eoiOffset = i;
        break;
      }
    }
    if (!hasSof || !hasSos || eoiOffset < 0) {
      return { valid: false, code: 'JPEG_INCOMPLETE_STRUCTURE', sha256, byte_size, format: 'jpeg', width, height };
    }
    if (eoiOffset <= offset) {
      return { valid: false, code: 'JPEG_EMPTY_SCAN_DATA', sha256, byte_size, format: 'jpeg', width, height };
    }

    let pixelDecodeVerified = false;
    if (verifyPixelsWithFfmpeg !== false) {
      const px = verifyImagePixelsViaFfmpeg(filePath, { ffmpegBin, timeoutMs });
      if (!px.ok) {
        return {
          valid: false,
          blocked: Boolean(px.blocked),
          verdict: px.blocked ? 'BLOCKED' : 'FAIL',
          exit_code: px.blocked ? EXIT_CODES.BLOCKED : EXIT_CODES.FAIL,
          code: px.blocked ? (px.code || 'TOOL_MISSING') : (!hasDqt ? 'JPEG_MISSING_DQT' : 'JPEG_DECODE_FAILED'),
          reason: px.reason,
          sha256,
          byte_size,
          format: 'jpeg',
          width,
          height,
          pixel_decode_verified: false,
        };
      }
      pixelDecodeVerified = px.checked;
    }
    // Fail-closed against AVI-MJPEG default-table spoof (SOI + SOF0 + SOS + garbage + EOI without DQT 0xFFDB)
    if (!hasDqt) {
      return {
        valid: false,
        blocked: false,
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'JPEG_MISSING_DQT',
        reason: 'JPEG is missing required DQT (0xFFDB) quantization table marker before SOS',
        sha256,
        byte_size,
        format: 'jpeg',
        width,
        height,
        pixel_decode_verified: false,
      };
    }
    return {
      valid: true,
      code: 'IMAGE_DECODED',
      sha256,
      byte_size,
      format: 'jpeg',
      width,
      height,
      pixel_decode_verified: pixelDecodeVerified,
    };
  }

  // 3. WebP: RIFF <size> WEBP + real VP8 / VP8L / (VP8X + payload chunk) + real pixel decode (F14)
  if (
    byte_size >= 20 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const riffSize = buf.readUInt32LE(4);
    const riffEnd = 8 + riffSize;
    if (riffSize < 12 || riffEnd > byte_size) {
      return { valid: false, code: 'WEBP_TRUNCATED', sha256, byte_size, format: 'webp', width: 0, height: 0 };
    }

    const firstFourcc = buf.toString('ascii', 12, 16);
    const firstChunkSize = buf.readUInt32LE(16);
    const firstDataStart = 20;
    const firstDataEnd = firstDataStart + firstChunkSize;
    if (firstDataEnd > riffEnd) {
      return { valid: false, code: 'WEBP_CHUNK_TRUNCATED', sha256, byte_size, format: 'webp', width: 0, height: 0 };
    }

    let width = 0;
    let height = 0;

    if (firstFourcc === 'VP8 ' || firstFourcc === 'VP8L') {
      const chk = validateWebpImageChunk(buf, firstFourcc, firstDataStart, firstChunkSize, riffEnd);
      if (!chk.ok) {
        return { valid: false, code: chk.code, sha256, byte_size, format: 'webp', width: chk.width, height: chk.height };
      }
      width = chk.width;
      height = chk.height;
    } else if (firstFourcc === 'VP8X') {
      // VP8X header MUST be 10 bytes AND MUST be followed by an actual VP8 / VP8L / ANMF image payload chunk!
      if (firstChunkSize !== 10 || firstDataStart + 10 > riffEnd) {
        return { valid: false, code: 'WEBP_VP8X_INVALID_HEADER', sha256, byte_size, format: 'webp', width: 0, height: 0 };
      }
      width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      if (width <= 0 || height <= 0) {
        return { valid: false, code: 'WEBP_ZERO_DIMENSIONS', sha256, byte_size, format: 'webp', width, height };
      }

      let offset = firstDataEnd + (firstChunkSize & 1);
      let hasImagePayload = false;
      while (offset + 8 <= riffEnd) {
        const fourcc = buf.toString('ascii', offset, offset + 4);
        const cSize = buf.readUInt32LE(offset + 4);
        const cStart = offset + 8;
        const cEnd = cStart + cSize;
        if (cEnd > riffEnd) {
          return { valid: false, code: 'WEBP_CHUNK_TRUNCATED', sha256, byte_size, format: 'webp', width, height };
        }
        if (fourcc === 'VP8 ' || fourcc === 'VP8L' || fourcc === 'ANMF') {
          const payCheck = validateWebpImageChunk(buf, fourcc, cStart, cSize, riffEnd);
          if (!payCheck.ok) {
            return { valid: false, code: payCheck.code, sha256, byte_size, format: 'webp', width, height };
          }
          hasImagePayload = true;
        }
        offset = cEnd + (cSize & 1);
      }

      if (!hasImagePayload) {
        return {
          valid: false,
          code: 'WEBP_MISSING_BITSTREAM',
          reason: 'WebP VP8X container lacks an actual VP8, VP8L, or ANMF image payload chunk',
          sha256,
          byte_size,
          format: 'webp',
          width,
          height,
        };
      }
    } else {
      return { valid: false, code: 'WEBP_UNKNOWN_CHUNK', sha256, byte_size, format: 'webp', width: 0, height: 0 };
    }

    if (width <= 0 || height <= 0) {
      return { valid: false, code: 'WEBP_ZERO_DIMENSIONS', sha256, byte_size, format: 'webp', width, height };
    }

    let pixelDecodeVerified = false;
    if (verifyPixelsWithFfmpeg !== false) {
      const px = verifyImagePixelsViaFfmpeg(filePath, { ffmpegBin, timeoutMs });
      if (!px.ok) {
        return {
          valid: false,
          blocked: Boolean(px.blocked),
          verdict: px.blocked ? 'BLOCKED' : 'FAIL',
          exit_code: px.blocked ? EXIT_CODES.BLOCKED : EXIT_CODES.FAIL,
          code: px.blocked ? (px.code || 'TOOL_MISSING') : 'WEBP_DECODE_FAILED',
          reason: px.reason,
          sha256,
          byte_size,
          format: 'webp',
          width,
          height,
          pixel_decode_verified: false,
        };
      }
      pixelDecodeVerified = px.checked;
    }

    return {
      valid: true,
      code: 'IMAGE_DECODED',
      sha256,
      byte_size,
      format: 'webp',
      width,
      height,
      pixel_decode_verified: pixelDecodeVerified,
    };
  }

  return { valid: false, code: 'INVALID_IMAGE_BINARY', sha256, byte_size, format: null, width: 0, height: 0 };
}

/**
 * Validate image media against binary decoding, hash, byte-size, and policy minimum dimensions (PP-03).
 */
export function validateImageMedia(
  filePath,
  {
    minWidth = 64,
    minHeight = 64,
    minBytes = 100,
    expectedSha256 = null,
    policyVersion = 'pilot-1080p-v1',
    ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg',
    verifyPixelsWithFfmpeg = true,
    timeoutMs = 15000,
  } = {}
) {
  const absPath = path.resolve(String(filePath));
  if (!fs.existsSync(absPath)) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'image',
      file: absPath,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'FILE_NOT_FOUND',
      reason: `Image file does not exist: ${absPath}`,
    };
  }

  let decoded;
  try {
    decoded = decodeImageBinary(absPath, { ffmpegBin, verifyPixelsWithFfmpeg, timeoutMs });
  } catch (e) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'image',
      file: absPath,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'FILE_READ_ERROR',
      reason: e.message,
    };
  }

  if (expectedSha256 && decoded.sha256 !== expectedSha256) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'image',
      file: absPath,
      sha256: decoded.sha256,
      expected_sha256: expectedSha256,
      byte_size: decoded.byte_size,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'HASH_MISMATCH',
      reason: `Image SHA-256 mismatch (expected ${expectedSha256}, actual ${decoded.sha256})`,
    };
  }

  if (!decoded.valid) {
    const failVerdict = decoded.blocked || decoded.verdict === 'BLOCKED' ? 'BLOCKED' : 'FAIL';
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'image',
      file: absPath,
      sha256: decoded.sha256,
      byte_size: decoded.byte_size,
      format: decoded.format,
      width: decoded.width,
      height: decoded.height,
      pixel_decode_verified: false,
      verdict: failVerdict,
      exit_code: EXIT_CODES[failVerdict],
      code: decoded.code || 'INVALID_IMAGE_BINARY',
      reason: decoded.reason || `Binary image decode failed (${decoded.code})`,
    };
  }

  if (decoded.byte_size < minBytes) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'image',
      file: absPath,
      sha256: decoded.sha256,
      byte_size: decoded.byte_size,
      format: decoded.format,
      width: decoded.width,
      height: decoded.height,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'IMAGE_TOO_SMALL_BYTES',
      reason: `Image byte size ${decoded.byte_size} is below policy minimum ${minBytes}`,
    };
  }

  if (decoded.width < minWidth || decoded.height < minHeight) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'image',
      file: absPath,
      sha256: decoded.sha256,
      byte_size: decoded.byte_size,
      format: decoded.format,
      width: decoded.width,
      height: decoded.height,
      min_width: minWidth,
      min_height: minHeight,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'IMAGE_DIMENSIONS_BELOW_POLICY',
      reason: `Image ${decoded.width}x${decoded.height} is below policy minimum ${minWidth}x${minHeight}`,
    };
  }

  return {
    schema_version: '1.0.0',
    validator_version: VALIDATOR_VERSION,
    policy_version: policyVersion,
    media_type: 'image',
    file: absPath,
    sha256: decoded.sha256,
    byte_size: decoded.byte_size,
    format: decoded.format,
    width: decoded.width,
    height: decoded.height,
    pixel_decode_verified: Boolean(decoded.pixel_decode_verified),
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    code: 'IMAGE_VALID',
    reason: null,
  };
}

/**
 * Deterministic validation cache keyed by { sha256, decoder_version, policy_version, ... }.
 * Changing even 1 byte of the media invalidates cache automatically (PP-13).
 */
export class MediaValidationCache {
  constructor(initialEntries = null) {
    this._map = new Map();
    if (initialEntries && typeof initialEntries === 'object') {
      for (const [k, v] of Object.entries(initialEntries)) {
        this._map.set(k, v);
      }
    }
  }

  static makeKey({ sha256, decoder_version, policy_version, full_decode = true, dialogue_required = false, audio_policy = 'dialogue_required' }) {
    return sha256Canonical({
      sha256,
      decoder_version,
      policy_version,
      full_decode: Boolean(full_decode),
      dialogue_required: Boolean(dialogue_required),
      audio_policy: String(audio_policy),
    });
  }

  get(key) {
    return this._map.has(key) ? structuredClone(this._map.get(key)) : null;
  }

  set(key, value) {
    this._map.set(key, structuredClone(value));
  }

  size() {
    return this._map.size;
  }

  toJSON() {
    return Object.fromEntries(this._map.entries());
  }
}

function probeBinaryVersion(bin, timeoutMs = 5000) {
  if (!bin) return { ok: false, code: 'TOOL_MISSING', version: null, timedOut: false };
  const res = spawnSync(bin, ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
  });
  if (res.error) {
    if (res.error.code === 'ETIMEDOUT') {
      return { ok: false, code: 'PROBE_TIMEOUT', version: null, timedOut: true };
    }
    return { ok: false, code: 'TOOL_MISSING', version: null, timedOut: false, error: res.error.code || res.error.message };
  }
  if (res.status !== 0) {
    return { ok: false, code: 'TOOL_MISSING', version: null, timedOut: false, error: `exit_${res.status}` };
  }
  const line = String(res.stdout || '').split(/\r?\n/)[0].trim();
  return { ok: true, code: 'OK', version: line || 'unknown', timedOut: false };
}

/**
 * Fail-Closed Video Validator (PP-01, PP-02, PP-05, PP-06, PP-13).
 */
export function validateVideoMedia(
  filePath,
  {
    ffprobeBin = process.env.FFPROBE_PATH || 'ffprobe',
    ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg',
    fullDecode = true,
    dialogueRequired = false,
    audioPolicy = 'dialogue_required',
    timeoutMs = 15000,
    minDurationSec = 0.05,
    expectedSha256 = null,
    cache = null,
    policyVersion = 'pilot-1080p-v1',
  } = {}
) {
  const absPath = path.resolve(String(filePath));
  if (!fs.existsSync(absPath)) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'FILE_NOT_FOUND',
      reason: `Video file does not exist: ${absPath}`,
    };
  }

  const stat = fs.statSync(absPath);
  const sha256 = sha256File(absPath);

  if (expectedSha256 && sha256 !== expectedSha256) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      expected_sha256: expectedSha256,
      byte_size: stat.size,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: 'HASH_MISMATCH',
      reason: `Video SHA-256 mismatch (expected ${expectedSha256}, actual ${sha256})`,
    };
  }

  // Tool availability check (PP-02): missing binary -> BLOCKED (exit 4)
  const ffprobeVer = probeBinaryVersion(ffprobeBin, Math.min(timeoutMs, 5000));
  if (!ffprobeVer.ok) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      byte_size: stat.size,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: ffprobeVer.timedOut ? 'PROBE_TIMEOUT' : 'TOOL_MISSING',
      reason: `ffprobe unavailable (${ffprobeBin}): ${ffprobeVer.error || ffprobeVer.code}`,
    };
  }

  let ffmpegVer = { ok: true, version: 'not_invoked' };
  if (fullDecode) {
    ffmpegVer = probeBinaryVersion(ffmpegBin, Math.min(timeoutMs, 5000));
    if (!ffmpegVer.ok) {
      return {
        schema_version: '1.0.0',
        validator_version: VALIDATOR_VERSION,
        policy_version: policyVersion,
        media_type: 'video',
        file: absPath,
        sha256,
        byte_size: stat.size,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: ffmpegVer.timedOut ? 'PROBE_TIMEOUT' : 'TOOL_MISSING',
        reason: `ffmpeg unavailable (${ffmpegBin}): ${ffmpegVer.error || ffmpegVer.code}`,
      };
    }
  }

  const decoderVersion = `${VALIDATOR_VERSION}|ffprobe:${ffprobeVer.version}|ffmpeg:${ffmpegVer.version}`;
  const cacheKey = MediaValidationCache.makeKey({
    sha256,
    decoder_version: decoderVersion,
    policy_version: policyVersion,
    full_decode: fullDecode,
    dialogue_required: dialogueRequired,
    audio_policy: audioPolicy,
  });

  if (cache && typeof cache.get === 'function') {
    const cached = cache.get(cacheKey);
    if (cached) {
      return { ...cached, file: absPath, cache_hit: true, cache_key: cacheKey };
    }
  }

  // Step 1: ffprobe container & stream metadata
  const probeRes = spawnSync(
    ffprobeBin,
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', absPath],
    {
      encoding: 'utf8',
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 20 * 1024 * 1024,
    }
  );

  if (probeRes.error) {
    const isTimeout = probeRes.error.code === 'ETIMEDOUT';
    const isMissing = probeRes.error.code === 'ENOENT';
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      decoder_version: decoderVersion,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      byte_size: stat.size,
      verdict: 'BLOCKED',
      exit_code: EXIT_CODES.BLOCKED,
      code: isTimeout ? 'PROBE_TIMEOUT' : (isMissing ? 'TOOL_MISSING' : 'PROBE_EXEC_ERROR'),
      reason: `ffprobe failed to execute: ${probeRes.error.code || probeRes.error.message}`,
      cache_hit: false,
    };
  }

  if (probeRes.status !== 0) {
    const failObj = {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      decoder_version: decoderVersion,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      byte_size: stat.size,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'INVALID_MEDIA',
      reason: `ffprobe rejected media (exit ${probeRes.status}): ${String(probeRes.stderr || '').trim().slice(0, 400)}`,
      cache_hit: false,
      cache_key: cacheKey,
    };
    if (cache && typeof cache.set === 'function') cache.set(cacheKey, failObj);
    return failObj;
  }

  let parsed;
  try {
    parsed = JSON.parse(probeRes.stdout || '{}');
  } catch (e) {
    return {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      decoder_version: decoderVersion,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      byte_size: stat.size,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'INVALID_MEDIA',
      reason: `ffprobe returned unparseable JSON: ${e.message}`,
      cache_hit: false,
    };
  }

  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const vStream = streams.find(s => s.codec_type === 'video') || null;
  const aStream = streams.find(s => s.codec_type === 'audio') || null;
  const durationSec = Number.parseFloat(parsed.format?.duration || vStream?.duration || '0');

  if (!vStream || !vStream.width || !vStream.height || !Number.isFinite(durationSec) || durationSec < minDurationSec) {
    const failObj = {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      decoder_version: decoderVersion,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      byte_size: stat.size,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'INVALID_MEDIA',
      reason: !vStream
        ? 'No video stream found in media container'
        : `Invalid video geometry/duration (${vStream.width}x${vStream.height}, ${durationSec}s < ${minDurationSec}s)`,
      cache_hit: false,
      cache_key: cacheKey,
    };
    if (cache && typeof cache.set === 'function') cache.set(cacheKey, failObj);
    return failObj;
  }

  const rFps = parseRationalFps(vStream.r_frame_rate);
  const avgFps = parseRationalFps(vStream.avg_frame_rate);
  const probeSummary = {
    format_name: parsed.format?.format_name || null,
    duration_sec: Number(durationSec.toFixed(6)),
    video_codec: vStream.codec_name || null,
    width: Number(vStream.width),
    height: Number(vStream.height),
    r_frame_rate: vStream.r_frame_rate || null,
    avg_frame_rate: vStream.avg_frame_rate || null,
    fps_rational: rFps,
    avg_fps_rational: avgFps,
    nb_frames: vStream.nb_frames ? Number.parseInt(vStream.nb_frames, 10) : null,
    pix_fmt: vStream.pix_fmt || null,
    color_space: vStream.color_space || null,
    color_primaries: vStream.color_primaries || null,
    color_transfer: vStream.color_transfer || null,
    has_audio: Boolean(aStream),
    audio_codec: aStream?.codec_name || null,
    audio_sample_rate: aStream?.sample_rate ? Number.parseInt(aStream.sample_rate, 10) : null,
    audio_channels: aStream?.channels ? Number.parseInt(aStream.channels, 10) : null,
    audio_channel_layout: aStream?.channel_layout || null,
    audio_bit_rate: aStream?.bit_rate ? Number.parseInt(aStream.bit_rate, 10) : null,
  };

  // Step 2: Audio stream presence check (PP-05)
  if (dialogueRequired && audioPolicy !== 'silent_intentional' && !probeSummary.has_audio) {
    const failObj = {
      schema_version: '1.0.0',
      validator_version: VALIDATOR_VERSION,
      decoder_version: decoderVersion,
      policy_version: policyVersion,
      media_type: 'video',
      file: absPath,
      sha256,
      byte_size: stat.size,
      probe: probeSummary,
      audio_policy: audioPolicy,
      dialogue_required: true,
      verdict: 'FAIL',
      exit_code: EXIT_CODES.FAIL,
      code: 'MISSING_REQUIRED_AUDIO',
      reason: 'Shot declares dialogue_required=true without silent_intentional policy, but video contains no audio stream',
      cache_hit: false,
      cache_key: cacheKey,
    };
    if (cache && typeof cache.set === 'function') cache.set(cacheKey, failObj);
    return failObj;
  }

  // Step 3: Full-stream decode catching mid-stream corruption (PP-06)
  let fullDecodeOk = null;
  if (fullDecode) {
    const decRes = spawnSync(
      ffmpegBin,
      ['-hide_banner', '-v', 'error', '-xerror', '-i', absPath, '-f', 'null', '-'],
      {
        encoding: 'utf8',
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 20 * 1024 * 1024,
      }
    );
    if (decRes.error) {
      const isTimeout = decRes.error.code === 'ETIMEDOUT';
      const isMissing = decRes.error.code === 'ENOENT';
      return {
        schema_version: '1.0.0',
        validator_version: VALIDATOR_VERSION,
        decoder_version: decoderVersion,
        policy_version: policyVersion,
        media_type: 'video',
        file: absPath,
        sha256,
        byte_size: stat.size,
        probe: probeSummary,
        verdict: 'BLOCKED',
        exit_code: EXIT_CODES.BLOCKED,
        code: isTimeout ? 'PROBE_TIMEOUT' : (isMissing ? 'TOOL_MISSING' : 'DECODE_EXEC_ERROR'),
        reason: `ffmpeg full decode failed to execute: ${decRes.error.code || decRes.error.message}`,
        cache_hit: false,
      };
    }
    const errText = String(decRes.stderr || '').trim();
    if (decRes.status !== 0 || errText.length > 0) {
      const failObj = {
        schema_version: '1.0.0',
        validator_version: VALIDATOR_VERSION,
        decoder_version: decoderVersion,
        policy_version: policyVersion,
        media_type: 'video',
        file: absPath,
        sha256,
        byte_size: stat.size,
        probe: probeSummary,
        full_decode_ok: false,
        verdict: 'FAIL',
        exit_code: EXIT_CODES.FAIL,
        code: 'FULL_DECODE_FAILED',
        reason: `Full stream decode detected corruption (exit ${decRes.status}): ${errText.slice(0, 500)}`,
        cache_hit: false,
        cache_key: cacheKey,
      };
      if (cache && typeof cache.set === 'function') cache.set(cacheKey, failObj);
      return failObj;
    }
    fullDecodeOk = true;
  }

  const passObj = {
    schema_version: '1.0.0',
    validator_version: VALIDATOR_VERSION,
    decoder_version: decoderVersion,
    policy_version: policyVersion,
    media_type: 'video',
    file: absPath,
    sha256,
    byte_size: stat.size,
    probe: probeSummary,
    audio_policy: audioPolicy,
    dialogue_required: Boolean(dialogueRequired),
    full_decode_checked: Boolean(fullDecode),
    full_decode_ok: fullDecodeOk,
    verdict: 'PASS',
    exit_code: EXIT_CODES.PASS,
    code: 'VIDEO_VALID',
    reason: null,
    cache_hit: false,
    cache_key: cacheKey,
  };
  if (cache && typeof cache.set === 'function') cache.set(cacheKey, passObj);
  return passObj;
}

export { canonicalStringify };
