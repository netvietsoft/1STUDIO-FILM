'use strict';
/**
 * 1STUDIO Pre-Production 6-Pack Hard Gate (AF-ERR-85 / AF-ERR-86 / ENG-ERR-87)
 * Shared Single Source of Truth for flow-ctl.mjs & flow-bridge.js (MCP + HTTP).
 *
 * Enforces that NO full-episode Veo/Flow Video generation can bypass the 6 mandatory
 * Pre-Production Asset Packs:
 *   1. Characters: turnaround_360 + expressions + wardrobe_footwear_props
 *   2. Backgrounds (Multi-Angle): establishing_3_4 + reverse_180 + side_left_right + high_angle + detail_closeup + >=3 spatialAnchors
 *   3. Hero Props: assets/props/
 *   4. Lookdev & Lighting Sheets: assets/lookdev/
 *   5. Storyboard Start/End Keyframes: assets/keyframes/
 *   6. Voice Cast, Music Motif & Episode Runtime Lock (preprod_lock.json LOCKED)
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { execFileSync, spawnSync } = require('node:child_process');

const IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;
const MIN_IMAGE_BYTES = 5000;
const MIN_VIDEO_BYTES = 50_000;
const CHAR_SUBPACKS = ['turnaround_360', 'expressions', 'wardrobe_footwear_props'];
const BG_REQUIRED_ANGLES = ['establishing_3_4', 'reverse_180', 'side_left_right', 'high_angle', 'detail_closeup'];
const VERDICT_EXIT_CODES = Object.freeze({
  PASS: 0,
  FAIL: 2,
  REVIEW: 3,
  BLOCKED: 4,
});
const FFPROBE_CANDIDATES = [
  process.env.FFPROBE_PATH,
  process.env.FFMPEG_BIN_DIR ? path.join(process.env.FFMPEG_BIN_DIR, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe') : null,
  process.platform === 'win32' ? 'ffprobe.exe' : null,
  'ffprobe',
].filter(Boolean);
const FFMPEG_CANDIDATES = [
  process.env.FFMPEG_PATH,
  process.env.FFMPEG_BIN_DIR ? path.join(process.env.FFMPEG_BIN_DIR, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg') : null,
  process.platform === 'win32' ? 'ffmpeg.exe' : null,
  'ffmpeg',
].filter(Boolean);

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

// Standard IEEE 802.3 CRC32 table for real PNG chunk integrity verification (D07 / F14 parity with media-validator.mjs)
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

function expectedPngDecompressedLayout(width, height, bitDepth, colorType, interlace) {
  const channels = PNG_CHANNELS_BY_COLOR_TYPE[colorType];
  if (!channels) return null;
  if (interlace === 0) {
    const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
    return { total: height * (1 + rowBytes), passes: [{ rows: height, stride: 1 + rowBytes }] };
  }
  if (interlace === 1) {
    const passDefs = [
      [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8],
      [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
    ];
    let total = 0;
    const passes = [];
    for (const [x0, y0, dx, dy] of passDefs) {
      const pw = width > x0 ? Math.ceil((width - x0) / dx) : 0;
      const ph = height > y0 ? Math.ceil((height - y0) / dy) : 0;
      if (pw > 0 && ph > 0) {
        const stride = 1 + Math.ceil((pw * channels * bitDepth) / 8);
        total += ph * stride;
        passes.push({ rows: ph, stride });
      }
    }
    return { total, passes };
  }
  return null;
}

function resolveFfmpegCandidatesForDecode(opts = {}) {
  if (opts && opts.ffmpegBin) return [String(opts.ffmpegBin)];
  if (process.env.FFMPEG_PATH) return [String(process.env.FFMPEG_PATH)];
  return [
    process.env.FFMPEG_BIN_DIR
      ? path.join(process.env.FFMPEG_BIN_DIR, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
      : null,
    process.platform === 'win32' ? 'ffmpeg.exe' : null,
    'ffmpeg',
  ].filter(Boolean);
}

/**
 * Real 1-frame FFmpeg pixel decode for WebP/JPEG bitstreams (D07 / F14 parity with media-validator.mjs).
 * Fails closed (`toolMissing: true`, `verdict: 'BLOCKED'`) when FFmpeg is missing or unspawnable —
 * NEVER passes unverified or header-only WebP/JPEG files!
 */
function verifyImagePixelsViaFfmpeg(filePath, opts = {}) {
  const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : 15000;
  const candidates = resolveFfmpegCandidatesForDecode(opts);
  let lastExecError = null;

  for (const bin of candidates) {
    const probe = spawnSync(bin, ['-version'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: Math.min(timeoutMs, 5000),
    });
    if (probe.error) {
      lastExecError = probe.error.code || probe.error.message || 'ENOENT';
      if (probe.error.code === 'ETIMEDOUT') {
        return {
          ok: false,
          blocked: true,
          toolMissing: true,
          verdict: 'BLOCKED',
          code: 'PROBE_TIMEOUT',
          reason: `ffmpeg probe timed out (${bin})`,
        };
      }
      continue;
    }
    if (probe.status !== 0) {
      lastExecError = `exit_${probe.status}`;
      continue;
    }

    // Real 1-frame pixel decode (-v error -xerror -i <file> -frames:v 1 ...) verifying actual RGB pixel bytes
    const res = spawnSync(
      bin,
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
      return {
        ok: false,
        blocked: true,
        toolMissing: true,
        verdict: 'BLOCKED',
        code: isTimeout ? 'PROBE_TIMEOUT' : 'TOOL_MISSING',
        reason: `ffmpeg image decode exec error (${bin}): ${res.error.code || res.error.message}`,
      };
    }
    const errText = Buffer.isBuffer(res.stderr) ? res.stderr.toString('utf8').trim() : String(res.stderr || '').trim();
    const decodedBytes = Buffer.isBuffer(res.stdout) ? res.stdout.length : Buffer.byteLength(String(res.stdout || ''));
    if (res.status !== 0 || errText.length > 0 || decodedBytes < 12) {
      return {
        ok: false,
        blocked: false,
        toolMissing: false,
        verdict: 'FAIL',
        code: 'FFMPEG_IMAGE_DECODE_FAILED',
        reason: errText || `ffmpeg decoded ${decodedBytes} pixel bytes (expected >= 12, exit ${res.status})`,
      };
    }
    return { ok: true, blocked: false, toolMissing: false, verdict: 'PASS', decodedBytes };
  }

  return {
    ok: false,
    blocked: true,
    toolMissing: true,
    verdict: 'BLOCKED',
    code: 'TOOL_MISSING',
    reason: `ffmpeg unavailable for image pixel decode (${candidates.join(', ')}): ${lastExecError || 'ENOENT'}`,
  };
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
 * D07 / F14 Hardened Real Image Decoder (100% parity with TOOLS/film-core/postprod/media-validator.mjs):
 *  - PNG: magic + IHDR + IEEE 802.3 CRC32 on EVERY chunk + zlib.inflateSync(IDAT) + scanline length & filter bytes (0..4) + IEND.
 *  - WebP: RIFF/WEBP container + real VP8/VP8L/ANMF payload chunk (NEVER passes VP8X-only!) + 1-frame FFmpeg pixel decode.
 *  - JPEG: SOI (FF D8) + SOF + SOS (FF DA) + non-empty entropy scan bytes + EOI (FF D9) + 1-frame FFmpeg pixel decode.
 */
function decodeImageBinary(filePath, opts = {}) {
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch (e) {
    return {
      valid: false,
      blocked: true,
      toolMissing: false,
      verdict: 'BLOCKED',
      code: 'IMAGE_READ_ERROR',
      reason: e.message,
      format: null,
      width: 0,
      height: 0,
      byteSize: 0,
    };
  }
  const byteSize = buf.length;
  if (!buf || byteSize < 16) {
    return {
      valid: false,
      blocked: false,
      toolMissing: false,
      verdict: 'FAIL',
      code: 'IMAGE_TOO_SHORT',
      reason: `Image file too short (${byteSize} bytes)`,
      format: null,
      width: 0,
      height: 0,
      byteSize,
    };
  }

  // 1. PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR + CRC32 on every chunk + zlib.inflateSync(IDAT) + scanline filter check + IEND
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
    buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A
  ) {
    if (byteSize < 33) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_TRUNCATED', reason: 'PNG file truncated', format: 'png', width: 0, height: 0, byteSize };
    }
    const ihdrLen = buf.readUInt32BE(8);
    const ihdrType = buf.toString('ascii', 12, 16);
    if (ihdrLen !== 13 || ihdrType !== 'IHDR') {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_INVALID_IHDR', reason: 'PNG missing valid IHDR chunk', format: 'png', width: 0, height: 0, byteSize };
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
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_INVALID_HEADER_FIELDS', reason: 'PNG IHDR fields invalid', format: 'png', width, height, byteSize };
    }

    let offset = 8;
    const idatChunks = [];
    let hasIend = false;
    while (offset + 12 <= byteSize) {
      const len = buf.readUInt32BE(offset);
      const type = buf.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      const crcEnd = dataEnd + 4;
      if (crcEnd > byteSize) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_CHUNK_TRUNCATED', reason: `PNG chunk ${type} truncated`, format: 'png', width, height, byteSize };
      }
      const expectedCrc = buf.readUInt32BE(dataEnd);
      const actualCrc = pngCrc32(buf.subarray(offset + 4, dataEnd));
      if (actualCrc !== expectedCrc) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_INVALID_CRC', reason: `PNG chunk ${type} failed IEEE 802.3 CRC32`, format: 'png', width, height, byteSize };
      }
      if (type === 'IDAT') {
        idatChunks.push(buf.subarray(dataStart, dataEnd));
      }
      if (type === 'IEND') {
        if (len !== 0) {
          return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_INVALID_IEND', reason: 'PNG IEND chunk must be 0 bytes', format: 'png', width, height, byteSize };
        }
        hasIend = true;
        break;
      }
      offset = crcEnd;
    }

    if (idatChunks.length === 0 || !hasIend) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_MISSING_IDAT_OR_IEND', reason: 'PNG missing IDAT or IEND chunk', format: 'png', width, height, byteSize };
    }

    let rawPixels;
    try {
      rawPixels = zlib.inflateSync(Buffer.concat(idatChunks));
    } catch (e) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_IDAT_ZLIB_DECODE_FAILED', reason: `PNG IDAT zlib inflate failed: ${e.message}`, format: 'png', width, height, byteSize };
    }
    const layout = expectedPngDecompressedLayout(width, height, bitDepth, colorType, interlaceMethod);
    if (!layout || rawPixels.length !== layout.total) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_IDAT_LENGTH_MISMATCH', reason: `PNG decompressed length ${rawPixels.length} != expected ${layout ? layout.total : 'unknown'}`, format: 'png', width, height, byteSize };
    }
    let cursor = 0;
    for (const pass of layout.passes) {
      for (let y = 0; y < pass.rows; y += 1) {
        const filterByte = rawPixels[cursor];
        if (filterByte > 4) {
          return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'PNG_INVALID_SCANLINE_FILTER', reason: `PNG invalid scanline filter byte ${filterByte}`, format: 'png', width, height, byteSize };
        }
        cursor += pass.stride;
      }
    }
    return { valid: true, blocked: false, toolMissing: false, verdict: 'PASS', code: 'IMAGE_DECODED', reason: null, format: 'png', width, height, byteSize, pixelDecodeVerified: true };
  }

  // 2. JPEG: SOI (FF D8) + valid DQT (FF DB) + SOF + SOS (FF DA) + non-empty entropy scan bytes + EOI (FF D9) + real FFmpeg 1-frame pixel decode
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let offset = 2;
    let width = 0;
    let height = 0;
    let hasSof = false;
    let hasDqt = false;
    let hasSos = false;
    const sofMarkers = new Set([0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF]);

    while (offset + 2 <= byteSize) {
      if (buf[offset] !== 0xFF) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_CORRUPT_MARKER', reason: 'JPEG corrupt marker stream', format: 'jpeg', width, height, byteSize };
      }
      while (offset < byteSize && buf[offset] === 0xFF) offset += 1;
      if (offset >= byteSize) break;
      const marker = buf[offset];
      offset += 1;
      if (marker === 0xD9) break;
      if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) continue;
      if (offset + 2 > byteSize) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_TRUNCATED_SEGMENT', reason: 'JPEG truncated segment', format: 'jpeg', width, height, byteSize };
      }
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > byteSize) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_SEGMENT_LENGTH', reason: 'JPEG invalid segment length', format: 'jpeg', width, height, byteSize };
      }
      if (marker === 0xDB) {
        // DQT (Define Quantization Table, ITU-T T.81 B.2.4.1): 1+ valid 8-bit (64B) or 16-bit (128B) table before SOS
        const segEnd = offset + segLen;
        let qPos = offset + 2;
        let tablesInSeg = 0;
        while (qPos < segEnd) {
          const pqTq = buf[qPos];
          qPos += 1;
          const pq = pqTq >> 4;
          const tq = pqTq & 0x0F;
          if ((pq !== 0 && pq !== 1) || tq > 3) {
            return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_DQT', reason: `JPEG invalid DQT header (Pq=${pq}, Tq=${tq})`, format: 'jpeg', width, height, byteSize };
          }
          const tableBytes = pq === 0 ? 64 : 128;
          if (qPos + tableBytes > segEnd) {
            return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_DQT', reason: 'JPEG DQT table payload truncated', format: 'jpeg', width, height, byteSize };
          }
          // Quantization values must be strictly non-zero per ITU-T T.81 (rejects zeroed fake DQT segments)
          if (pq === 0) {
            for (let k = 0; k < 64; k += 1) {
              if (buf[qPos + k] === 0) {
                return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_DQT', reason: 'JPEG DQT table contains zero quantization value', format: 'jpeg', width, height, byteSize };
              }
            }
          } else {
            for (let k = 0; k < 64; k += 1) {
              if (buf.readUInt16BE(qPos + k * 2) === 0) {
                return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_DQT', reason: 'JPEG 16-bit DQT table contains zero quantization value', format: 'jpeg', width, height, byteSize };
              }
            }
          }
          qPos += tableBytes;
          tablesInSeg += 1;
        }
        if (tablesInSeg < 1) {
          return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_DQT', reason: 'JPEG DQT segment contains no quantization tables', format: 'jpeg', width, height, byteSize };
        }
        hasDqt = true;
      }
      if (sofMarkers.has(marker)) {
        if (segLen < 7) {
          return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INVALID_SOF', reason: 'JPEG invalid SOF segment', format: 'jpeg', width, height, byteSize };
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

    let eoiOffset = -1;
    for (let i = byteSize - 2; i >= Math.max(2, offset); i -= 1) {
      if (buf[i] === 0xFF && buf[i + 1] === 0xD9) {
        eoiOffset = i;
        break;
      }
    }
    if (!hasSof || !hasSos || eoiOffset < 0) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_INCOMPLETE_STRUCTURE', reason: 'JPEG missing SOF, SOS, or EOI marker', format: 'jpeg', width, height, byteSize };
    }
    if (eoiOffset <= offset) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_EMPTY_SCAN_DATA', reason: 'JPEG contains zero entropy scan bytes between SOS and EOI', format: 'jpeg', width, height, byteSize };
    }
    if (!hasDqt) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'JPEG_MISSING_DQT', reason: 'JPEG missing mandatory DQT (0xFFDB) quantization table marker before SOS', format: 'jpeg', width, height, byteSize };
    }

    const px = verifyImagePixelsViaFfmpeg(filePath, opts);
    if (!px.ok) {
      return {
        valid: false,
        blocked: Boolean(px.blocked),
        toolMissing: Boolean(px.toolMissing),
        verdict: px.blocked ? 'BLOCKED' : 'FAIL',
        code: px.blocked ? (px.code || 'TOOL_MISSING') : 'JPEG_DECODE_FAILED',
        reason: px.reason,
        format: 'jpeg',
        width,
        height,
        byteSize,
        pixelDecodeVerified: false,
      };
    }
    return { valid: true, blocked: false, toolMissing: false, verdict: 'PASS', code: 'IMAGE_DECODED', reason: null, format: 'jpeg', width, height, byteSize, pixelDecodeVerified: true };
  }

  // 3. WebP: RIFF <size> WEBP + real VP8 / VP8L / (VP8X + payload chunk) + real FFmpeg 1-frame pixel decode
  if (
    byteSize >= 20 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const riffSize = buf.readUInt32LE(4);
    const riffEnd = 8 + riffSize;
    if (riffSize < 12 || riffEnd > byteSize) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_TRUNCATED', reason: 'WebP RIFF container truncated', format: 'webp', width: 0, height: 0, byteSize };
    }

    const firstFourcc = buf.toString('ascii', 12, 16);
    const firstChunkSize = buf.readUInt32LE(16);
    const firstDataStart = 20;
    const firstDataEnd = firstDataStart + firstChunkSize;
    if (firstDataEnd > riffEnd) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_CHUNK_TRUNCATED', reason: 'WebP first chunk truncated', format: 'webp', width: 0, height: 0, byteSize };
    }

    let width = 0;
    let height = 0;

    if (firstFourcc === 'VP8 ' || firstFourcc === 'VP8L') {
      const chk = validateWebpImageChunk(buf, firstFourcc, firstDataStart, firstChunkSize, riffEnd);
      if (!chk.ok) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: chk.code, reason: `WebP bitstream invalid (${chk.code})`, format: 'webp', width: chk.width, height: chk.height, byteSize };
      }
      width = chk.width;
      height = chk.height;
    } else if (firstFourcc === 'VP8X') {
      if (firstChunkSize !== 10 || firstDataStart + 10 > riffEnd) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_VP8X_INVALID_HEADER', reason: 'WebP VP8X header must be 10 bytes', format: 'webp', width: 0, height: 0, byteSize };
      }
      width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      if (width <= 0 || height <= 0) {
        return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_ZERO_DIMENSIONS', reason: 'WebP zero dimensions', format: 'webp', width, height, byteSize };
      }

      let offset = firstDataEnd + (firstChunkSize & 1);
      let hasImagePayload = false;
      while (offset + 8 <= riffEnd) {
        const fourcc = buf.toString('ascii', offset, offset + 4);
        const cSize = buf.readUInt32LE(offset + 4);
        const cStart = offset + 8;
        const cEnd = cStart + cSize;
        if (cEnd > riffEnd) {
          return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_CHUNK_TRUNCATED', reason: `WebP chunk ${fourcc} truncated`, format: 'webp', width, height, byteSize };
        }
        if (fourcc === 'VP8 ' || fourcc === 'VP8L' || fourcc === 'ANMF') {
          const payCheck = validateWebpImageChunk(buf, fourcc, cStart, cSize, riffEnd);
          if (!payCheck.ok) {
            return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: payCheck.code, reason: `WebP ${fourcc} payload invalid (${payCheck.code})`, format: 'webp', width, height, byteSize };
          }
          hasImagePayload = true;
        }
        offset = cEnd + (cSize & 1);
      }

      if (!hasImagePayload) {
        return {
          valid: false,
          blocked: false,
          toolMissing: false,
          verdict: 'FAIL',
          code: 'WEBP_MISSING_BITSTREAM',
          reason: 'WebP VP8X container lacks an actual VP8, VP8L, or ANMF image payload chunk',
          format: 'webp',
          width,
          height,
          byteSize,
        };
      }
    } else {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_UNKNOWN_CHUNK', reason: `Unsupported WebP chunk "${firstFourcc}"`, format: 'webp', width: 0, height: 0, byteSize };
    }

    if (width <= 0 || height <= 0) {
      return { valid: false, blocked: false, toolMissing: false, verdict: 'FAIL', code: 'WEBP_ZERO_DIMENSIONS', reason: 'WebP zero dimensions', format: 'webp', width, height, byteSize };
    }

    const px = verifyImagePixelsViaFfmpeg(filePath, opts);
    if (!px.ok) {
      return {
        valid: false,
        blocked: Boolean(px.blocked),
        toolMissing: Boolean(px.toolMissing),
        verdict: px.blocked ? 'BLOCKED' : 'FAIL',
        code: px.blocked ? (px.code || 'TOOL_MISSING') : 'WEBP_DECODE_FAILED',
        reason: px.reason,
        format: 'webp',
        width,
        height,
        byteSize,
        pixelDecodeVerified: false,
      };
    }
    return { valid: true, blocked: false, toolMissing: false, verdict: 'PASS', code: 'IMAGE_DECODED', reason: null, format: 'webp', width, height, byteSize, pixelDecodeVerified: true };
  }

  return {
    valid: false,
    blocked: false,
    toolMissing: false,
    verdict: 'FAIL',
    code: 'INVALID_IMAGE_BINARY',
    reason: 'Unsupported or corrupted image binary format',
    format: null,
    width: 0,
    height: 0,
    byteSize,
  };
}

/**
 * Legacy boolean wrapper delegating strictly to real pixel-verified decodeImageBinary() (D07 / F14).
 */
function hasValidImageBinaryHeader(filePath, opts = {}) {
  return decodeImageBinary(filePath, opts).valid === true;
}

function slugifyAscii(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';
}

function inspectPackImages(dirPath, packLabel, rootDir, decodeOpts = {}) {
  const validFiles = [];
  const invalidFiles = [];
  const blockedFiles = [];
  if (!fs.existsSync(dirPath)) return { validFiles, invalidFiles, blockedFiles };
  const stack = [dirPath];
  while (stack.length) {
    const cur = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && IMAGE_EXT_RE.test(ent.name)) {
        const relPath = rootDir ? path.relative(rootDir, full).replace(/\\/g, '/') : ent.name;
        let sz = 0;
        try { sz = fs.statSync(full).size; } catch (e) {
          blockedFiles.push({ pack: packLabel, file: full, relPath, verdict: 'BLOCKED', toolMissing: false, code: 'IMAGE_STAT_ERROR', reason: e.message });
          continue;
        }
        if (sz < MIN_IMAGE_BYTES) {
          invalidFiles.push({
            pack: packLabel,
            file: full,
            relPath,
            verdict: 'FAIL',
            code: 'IMAGE_TOO_SMALL_BYTES',
            reason: `Image byte size ${sz} < minimum ${MIN_IMAGE_BYTES}`,
            byteSize: sz,
          });
          continue;
        }
        const decoded = decodeImageBinary(full, decodeOpts);
        if (decoded.valid) {
          validFiles.push(full);
        } else if (decoded.blocked || decoded.toolMissing || decoded.verdict === 'BLOCKED') {
          blockedFiles.push({
            pack: packLabel,
            file: full,
            relPath,
            verdict: 'BLOCKED',
            toolMissing: Boolean(decoded.toolMissing),
            code: decoded.code || 'TOOL_MISSING',
            reason: decoded.reason || 'Image pixel decoder unavailable',
            format: decoded.format,
            byteSize: sz,
          });
        } else {
          invalidFiles.push({
            pack: packLabel,
            file: full,
            relPath,
            verdict: 'FAIL',
            code: decoded.code || 'INVALID_IMAGE_BINARY',
            reason: decoded.reason || `Image decode failed (${decoded.code})`,
            format: decoded.format,
            byteSize: sz,
          });
        }
      }
    }
  }
  return { validFiles, invalidFiles, blockedFiles };
}

function listValidImages(dirPath, decodeOpts = {}) {
  return inspectPackImages(dirPath, 'images', null, decodeOpts).validFiles;
}

function initPreprodWorkspace(projectDir, opts = {}) {
  const absDir = path.resolve(projectDir);
  const title = opts.title || path.basename(absDir);
  const targetDurationSec = Math.max(30, Number(opts.targetDurationSec || 180));
  const expectedShots = Math.ceil(targetDurationSec / 7.35);
  const charIds = (Array.isArray(opts.characters) && opts.characters.length ? opts.characters : ['hero_01']).map(slugifyAscii);
  const bgIds = (Array.isArray(opts.backgrounds) && opts.backgrounds.length ? opts.backgrounds : ['location_01']).map(slugifyAscii);

  const dirs = [
    path.join(absDir, 'assets', 'props'),
    path.join(absDir, 'assets', 'lookdev'),
    path.join(absDir, 'assets', 'keyframes'),
    path.join(absDir, 'assets', 'audio_bible'),
    path.join(absDir, 'clips'),
    path.join(absDir, 'output'),
  ];
  for (const cid of charIds) {
    for (const sub of CHAR_SUBPACKS) {
      dirs.push(path.join(absDir, 'assets', 'characters', cid, sub));
    }
  }
  for (const bid of bgIds) {
    for (const ang of BG_REQUIRED_ANGLES) {
      dirs.push(path.join(absDir, 'assets', 'backgrounds', bid, ang));
    }
  }
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });

  const lockFile = path.join(absDir, 'preprod_lock.json');
  const doc = {
    schemaVersion: '1.0.0',
    standard: '1STUDIO_PREPROD_6_PACK_GATE (AF-ERR-85 / AF-ERR-86 / ENG-ERR-87)',
    episodeTitle: title,
    lockStatus: 'DRAFT',
    approvedBy: null,
    approvedAt: null,
    runtimePlan: {
      targetDurationSec,
      clipDurationSec: 8,
      effectiveClipSec: 7.35,
      expectedShots,
      minFlowDelaySec: 90,
      maxBatchSize: 6
    },
    characters: charIds.map(id => ({
      id,
      name: id,
      visualAnchor: '',
      voiceAnchor: '',
      requiredPacks: CHAR_SUBPACKS
    })),
    backgrounds: bgIds.map(id => ({
      id,
      name: id,
      spatialAnchors: [],
      requiredAngles: BG_REQUIRED_ANGLES
    })),
    props: [],
    lookdevActs: ['act1', 'act2', 'act3'],
    audioBible: {
      voiceCastLocked: false,
      musicMotifLocked: false,
      localPostProdOnly: true
    }
  };
  if (!fs.existsSync(lockFile) || opts.force) {
    fs.writeFileSync(lockFile, JSON.stringify(doc, null, 2), 'utf8');
  }
  return {
    ok: true,
    projectDir: absDir,
    lockFile,
    expectedShots,
    createdDirs: dirs.length,
    nextStep: `Gen đủ 6 Bộ Tài Sản Tiền Kỳ (--mode image / Banana AI) rồi chạy: node "${path.join(__dirname, 'flow-ctl.mjs')}" preprod-check "${absDir}"`
  };
}

function verifyPreprodGate(projectDir, opts = {}) {
  const missing = [];
  if (!projectDir) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: VERDICT_EXIT_CODES.BLOCKED,
      code: 'PREPROD_ASSET_LOCK_REQUIRED',
      missing: ['Thiếu --project <project-dir> chứa preprod_lock.json & 6 Bộ Tài Sản Tiền Kỳ (AF-ERR-85 / ENG-ERR-87).']
    };
  }
  const absDir = path.resolve(projectDir);
  const lockPath = fs.existsSync(absDir) && fs.statSync(absDir).isFile()
    ? absDir
    : path.join(absDir, 'preprod_lock.json');
  const rootDir = path.dirname(lockPath);

  if (!fs.existsSync(lockPath)) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: VERDICT_EXIT_CODES.BLOCKED,
      code: 'PREPROD_ASSET_LOCK_REQUIRED',
      projectDir: rootDir,
      missing: [`Không tìm thấy preprod_lock.json tại ${lockPath}. Chạy preprod-init trước!`]
    };
  }

  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(lockPath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: VERDICT_EXIT_CODES.BLOCKED,
      code: 'PREPROD_ASSET_LOCK_REQUIRED',
      projectDir: rootDir,
      missing: [`preprod_lock.json lỗi cú pháp JSON: ${e.message}`]
    };
  }

  const decodeOpts = {
    ffmpegBin: opts && opts.ffmpegBin ? opts.ffmpegBin : undefined,
    timeoutMs: opts && opts.timeoutMs ? opts.timeoutMs : undefined,
  };
  const invalidImages = [];
  const blockedImages = [];

  // Pack 1: Characters (360° + Expressions + Wardrobe/Footwear/Props)
  const chars = Array.isArray(cfg.characters) ? cfg.characters : [];
  if (!chars.length) missing.push('[Pack 1 - Characters] Chưa khai báo nhân vật nào trong preprod_lock.json.');
  const charStats = {};
  for (const ch of chars) {
    const cid = slugifyAscii(ch.id || ch.name);
    charStats[cid] = {};
    for (const sub of CHAR_SUBPACKS) {
      const subDir = path.join(rootDir, 'assets', 'characters', cid, sub);
      const scan = inspectPackImages(subDir, `Pack 1 - Character "${cid}"/${sub}`, rootDir, decodeOpts);
      invalidImages.push(...scan.invalidFiles);
      blockedImages.push(...scan.blockedFiles);
      charStats[cid][sub] = scan.validFiles.length;
      if (scan.validFiles.length < 1) {
        missing.push(`[Pack 1 - Character "${cid}"] Thiếu ảnh hợp lệ >= 5KB trong assets/characters/${cid}/${sub}/`);
      }
    }
  }

  // Pack 2: Backgrounds (Multi-Angle + >=3 Spatial Anchors)
  const bgs = Array.isArray(cfg.backgrounds) ? cfg.backgrounds : [];
  if (!bgs.length) missing.push('[Pack 2 - Backgrounds] Chưa khai báo bối cảnh (background) nào trong preprod_lock.json.');
  const bgStats = {};
  for (const bg of bgs) {
    const bid = slugifyAscii(bg.id || bg.name);
    bgStats[bid] = { angles: {}, spatialAnchors: Array.isArray(bg.spatialAnchors) ? bg.spatialAnchors.length : 0 };
    if (bgStats[bid].spatialAnchors < 3) {
      missing.push(`[Pack 2 - Background "${bid}"] Cần >= 3 spatialAnchors trong preprod_lock.json (hiện có ${bgStats[bid].spatialAnchors}).`);
    }
    for (const ang of BG_REQUIRED_ANGLES) {
      const angDir = path.join(rootDir, 'assets', 'backgrounds', bid, ang);
      const scan = inspectPackImages(angDir, `Pack 2 - Background "${bid}"/${ang}`, rootDir, decodeOpts);
      invalidImages.push(...scan.invalidFiles);
      blockedImages.push(...scan.blockedFiles);
      bgStats[bid].angles[ang] = scan.validFiles.length;
      if (scan.validFiles.length < 1) {
        missing.push(`[Pack 2 - Background "${bid}"] Thiếu ảnh hợp lệ góc máy "${ang}" tại assets/backgrounds/${bid}/${ang}/`);
      }
    }
  }

  // Pack 3: Hero Props
  const propScan = inspectPackImages(path.join(rootDir, 'assets', 'props'), 'Pack 3 - Hero Props', rootDir, decodeOpts);
  invalidImages.push(...propScan.invalidFiles);
  blockedImages.push(...propScan.blockedFiles);
  const propImgs = propScan.validFiles;
  if (propImgs.length < 1) missing.push('[Pack 3 - Hero Props] Thiếu ảnh đạo cụ chính hợp lệ trong assets/props/');

  // Pack 4: Lookdev & Lighting
  const lookdevScan = inspectPackImages(path.join(rootDir, 'assets', 'lookdev'), 'Pack 4 - Lookdev', rootDir, decodeOpts);
  invalidImages.push(...lookdevScan.invalidFiles);
  blockedImages.push(...lookdevScan.blockedFiles);
  const lookdevImgs = lookdevScan.validFiles;
  if (lookdevImgs.length < 1) missing.push('[Pack 4 - Lookdev] Thiếu ảnh Style/Lighting Lookdev hợp lệ trong assets/lookdev/');

  // Pack 5: Storyboard Start/End Keyframes
  const keyframeScan = inspectPackImages(path.join(rootDir, 'assets', 'keyframes'), 'Pack 5 - Storyboard Keyframes', rootDir, decodeOpts);
  invalidImages.push(...keyframeScan.invalidFiles);
  blockedImages.push(...keyframeScan.blockedFiles);
  const keyframeImgs = keyframeScan.validFiles;
  if (keyframeImgs.length < 1) missing.push('[Pack 5 - Storyboard Keyframes] Thiếu ảnh Keyframe mở đầu/kết thúc hợp lệ trong assets/keyframes/');

  // Pack 6: Audio Bible, Runtime Math & Approval Lock (unified effectiveClipSec=7.35 per SOP V3.0)
  const rp = cfg.runtimePlan || {};
  const targetDur = Number(rp.targetDurationSec || 0);
  const expShots = Number(rp.expectedShots || 0);
  const effClipSec = Number(rp.effectiveClipSec || 7.35);
  const minRequiredShots = targetDur > 0 && effClipSec > 0 ? Math.ceil(targetDur / effClipSec) : 1;
  if (targetDur <= 0 || expShots < minRequiredShots) {
    missing.push(`[Pack 6 - Runtime Plan] targetDurationSec=${targetDur}s yêu cầu tối thiểu ${minRequiredShots} shots 8s (hiện khai báo ${expShots}).`);
  }
  const ab = cfg.audioBible || {};
  if (!ab.voiceCastLocked) missing.push('[Pack 6 - Audio Bible] audioBible.voiceCastLocked chưa khóa (true).');
  if (!ab.musicMotifLocked) missing.push('[Pack 6 - Audio Bible] audioBible.musicMotifLocked chưa khóa (true).');
  if (cfg.lockStatus !== 'LOCKED') {
    missing.push(`[Pack 6 - Gate #2 Approval] preprod_lock.json có lockStatus="${cfg.lockStatus || 'DRAFT'}" — cần Chủ tịch duyệt & chuyển sang "LOCKED"!`);
  }

  // SOP V3.0 strictV3 cryptographic Approval check (approver_id, APPROVED, non-expired expires_at, exact manifest_hash)
  const manifestCore = {
    schemaVersion: cfg.schemaVersion || '1.0.0',
    episodeTitle: cfg.episodeTitle || '',
    runtimePlan: cfg.runtimePlan || {},
    characters: cfg.characters || [],
    backgrounds: cfg.backgrounds || [],
    props: cfg.props || [],
    lookdevActs: cfg.lookdevActs || [],
    audioBible: cfg.audioBible || {}
  };
  const computedManifestHash = crypto.createHash('sha256').update(JSON.stringify(manifestCore)).digest('hex');
  if (opts && opts.strictV3) {
    const approval = opts.approvalRecord || cfg.approval || null;
    const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
    const approver = approval && (approval.approver_id || approval.approver);
    if (!approval || typeof approval !== 'object' || !approval.approval_id || !approver) {
      missing.push('[SOP V3.0 strictV3 - Approval] Thiếu bản ghi cryptographic Approval hợp lệ (approval_id + approver_id)!');
    } else {
      if (String(approval.status || '').toUpperCase() !== 'APPROVED') {
        missing.push(`[SOP V3.0 strictV3 - Approval] Trạng thái approval="${approval.status}" khác APPROVED!`);
      }
      if (!approval.expires_at || !Number.isFinite(Date.parse(approval.expires_at)) || Date.parse(approval.expires_at) <= nowMs) {
        missing.push('[SOP V3.0 strictV3 - Approval] Approval thiếu expires_at hoặc đã hết hạn!');
      }
      const appHash = approval.manifest_hash || approval.input_manifest_sha256;
      if (!appHash || appHash !== computedManifestHash) {
        missing.push(`[SOP V3.0 strictV3 - Approval] manifest_hash không khớp (expected ${computedManifestHash.slice(0, 12)})!`);
      }
    }
  }

  if (invalidImages.length > 0) {
    for (const inv of invalidImages) {
      missing.push(`[${inv.pack}] Ảnh lỗi/giả mạo (${inv.code}): ${inv.relPath} — ${inv.reason}`);
    }
  }
  if (blockedImages.length > 0) {
    for (const blk of blockedImages) {
      missing.push(`[${blk.pack}] Không thể xác minh pixel ảnh (${blk.code}): ${blk.relPath} — ${blk.reason}`);
    }
  }

  const hasInvalidImages = invalidImages.length > 0;
  const hasBlockedImages = blockedImages.length > 0;
  const toolMissing = blockedImages.some((b) => b.toolMissing);
  const ok = missing.length === 0 && !hasInvalidImages && !hasBlockedImages;
  const verdict = ok ? 'PASS' : (hasInvalidImages ? 'FAIL' : 'BLOCKED');
  const code = ok
    ? 'PREPROD_LOCKED_PASS'
    : hasInvalidImages
      ? 'PREPROD_INVALID_IMAGE_ASSET'
      : hasBlockedImages
        ? 'PREPROD_IMAGE_DECODER_UNAVAILABLE'
        : 'PREPROD_ASSET_LOCK_REQUIRED';

  return {
    ok,
    verdict,
    exit_code: VERDICT_EXIT_CODES[verdict],
    code,
    toolMissing,
    projectDir: rootDir,
    lockStatus: cfg.lockStatus || 'DRAFT',
    manifestHash: computedManifestHash,
    strictV3: !!(opts && opts.strictV3),
    runtimePlan: { targetDurationSec: targetDur, expectedShots: expShots, minRequiredShots },
    summary: {
      characters: charStats,
      backgrounds: bgStats,
      propsImages: propImgs.length,
      lookdevImages: lookdevImgs.length,
      keyframeImages: keyframeImgs.length,
      invalidImageCount: invalidImages.length,
      blockedImageCount: blockedImages.length,
      voiceCastLocked: !!ab.voiceCastLocked,
      musicMotifLocked: !!ab.musicMotifLocked
    },
    invalidImages,
    blockedImages,
    missing
  };
}

function validateVideoPromptsNoMusic(prompts) {
  const arr = Array.isArray(prompts) ? prompts : [];
  const violations = [];
  const hasNoMusicRe = /\b(?:no|without|zero)\s+(?:background\s+|bg\s+)?music\b|\bno\s+bgm\b|\bno\s+soundtrack\b|\bkh[oô]ng\s+nh[aạ]c\s+n[eề]n\b/i;
  const negatedMusicRe = /\b(?:no|without|zero)\s+(?:[\w-]+\s+){0,3}(?:music|bgm|soundtrack|score)\b/gi;
  const positiveMusicRe = /\b(?:background\s+music|upbeat\s+music|epic\s+music|cinematic\s+music|orchestral\s+score|playful\s+music|dramatic\s+score|soundtrack|bgm)\b/i;

  for (let i = 0; i < arr.length; i++) {
    const p = String(arr[i] || '').trim();
    const label = `SHOT_${String(i + 1).padStart(3, '0')}`;
    if (!hasNoMusicRe.test(p)) {
      violations.push({
        index: i,
        shotLabel: label,
        reason: 'Thiếu khóa bắt buộc "no background music" — Luật 1STUDIO: gen video CHỈ CÓ THOẠI, TUYỆT ĐỐI KHÔNG NHẠC NỀN (nhạc nền ghép ở hậu kỳ local)!'
      });
      continue;
    }
    const stripped = p.replace(negatedMusicRe, ' ');
    if (positiveMusicRe.test(stripped)) {
      violations.push({
        index: i,
        shotLabel: label,
        reason: 'Prompt video vẫn yêu cầu nhạc nền (music/score/soundtrack/bgm) — phải xóa khỏi prompt video và chuyển sang hậu kỳ Local!'
      });
    }
  }
  return {
    ok: violations.length === 0,
    code: violations.length === 0 ? 'DIALOGUE_ONLY_PASS' : 'VIDEO_PROMPT_MUST_EXCLUDE_BGM',
    checked: arr.length,
    violations
  };
}

function probeVideoFile(filePath, opts = {}) {
  const audioPolicy = String(opts.audioPolicy || 'dialogue_required').trim().toLowerCase();
  const isSilentIntentional = audioPolicy === 'silent_intentional' || opts.dialogueRequired === false;
  const runFullDecode = opts.fullDecode !== false;

  let ffprobeFound = false;
  let ffprobeErr = null;
  let probeJson = null;

  for (const bin of FFPROBE_CANDIDATES) {
    try {
      const out = execFileSync(bin, [
        '-v', 'error',
        '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,channels,sample_rate',
        '-of', 'json',
        filePath
      ], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
      ffprobeFound = true;
      probeJson = JSON.parse(out);
      break;
    } catch (e) {
      // ENOENT means binary not installed; any non-zero exit from an installed ffprobe means corrupt/invalid media!
      if (e && e.code !== 'ENOENT') {
        ffprobeFound = true;
        ffprobeErr = (e.stderr && String(e.stderr).trim()) || e.message || 'FFPROBE_DECODE_FAILED';
        break;
      }
    }
  }

  if (!ffprobeFound) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      code: 'FFPROBE_BINARY_NOT_FOUND',
      durationSec: null,
      skippedProbe: true,
      reason: 'FFPROBE_BINARY_NOT_FOUND'
    };
  }
  if (!probeJson) {
    return {
      ok: false,
      verdict: 'FAIL',
      code: 'FFPROBE_DECODE_FAILED',
      durationSec: 0,
      width: 0,
      height: 0,
      hasVideo: false,
      hasAudio: false,
      reason: ffprobeErr || 'FFPROBE_DECODE_FAILED'
    };
  }

  const streams = Array.isArray(probeJson.streams) ? probeJson.streams : [];
  const v = streams.find(s => s.codec_type === 'video');
  const a = streams.find(s => s.codec_type === 'audio');
  const dur = Number(probeJson.format?.duration || 0);
  const durRounded = Number(dur.toFixed(2));

  if (!v || !Number.isFinite(dur) || dur < 1.5) {
    return {
      ok: false,
      verdict: 'FAIL',
      code: 'INVALID_VIDEO_STREAM',
      durationSec: durRounded,
      width: v?.width || 0,
      height: v?.height || 0,
      hasVideo: !!v,
      hasAudio: !!a,
      reason: !v ? 'INVALID_VIDEO_STREAM: Không có luồng video hợp lệ' : `CLIP_TOO_SHORT: thời lượng ${durRounded}s < 1.5s`
    };
  }

  // MAJ-03: Enforce audio stream presence unless explicitly marked silent_intentional!
  if (!isSilentIntentional && !a) {
    return {
      ok: false,
      verdict: 'FAIL',
      code: 'MISSING_REQUIRED_AUDIO',
      durationSec: durRounded,
      width: v.width || 0,
      height: v.height || 0,
      hasVideo: true,
      hasAudio: false,
      reason: 'MISSING_REQUIRED_AUDIO: Clip thiếu luồng audio/thoại bắt buộc (chỉ được phép im lặng khi khai báo audioPolicy="silent_intentional")'
    };
  }

  // MAJ-03: Full-stream decode check via ffmpeg -v error -xerror -i <file> -f null -
  if (runFullDecode) {
    let ffmpegFound = false;
    let ffmpegErr = null;
    for (const bin of FFMPEG_CANDIDATES) {
      try {
        execFileSync(bin, [
          '-v', 'error',
          '-xerror',
          '-i', filePath,
          '-f', 'null',
          '-'
        ], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
        ffmpegFound = true;
        ffmpegErr = null;
        break;
      } catch (e) {
        if (e && e.code !== 'ENOENT') {
          ffmpegFound = true;
          ffmpegErr = (e.stderr && String(e.stderr).trim()) || e.message || 'FULL_DECODE_FAILED';
          break;
        }
      }
    }
    if (!ffmpegFound) {
      return {
        ok: false,
        verdict: 'BLOCKED',
        code: 'FFMPEG_BINARY_NOT_FOUND',
        durationSec: durRounded,
        width: v.width || 0,
        height: v.height || 0,
        hasVideo: true,
        hasAudio: !!a,
        reason: 'FFMPEG_BINARY_NOT_FOUND'
      };
    }
    if (ffmpegErr) {
      return {
        ok: false,
        verdict: 'FAIL',
        code: 'FULL_DECODE_FAILED',
        durationSec: durRounded,
        width: v.width || 0,
        height: v.height || 0,
        hasVideo: true,
        hasAudio: !!a,
        fullDecodeVerified: false,
        reason: `FULL_DECODE_FAILED: ${ffmpegErr.slice(0, 240)}`
      };
    }
  }

  return {
    ok: true,
    verdict: 'PASS',
    code: 'MEDIA_PROBE_PASS',
    durationSec: durRounded,
    width: v.width || 0,
    height: v.height || 0,
    hasVideo: true,
    hasAudio: !!a,
    fullDecodeVerified: runFullDecode
  };
}

function detectExpectedShots(rootDir, explicitExpected) {
  if (Number.isFinite(explicitExpected) && explicitExpected > 0) return { count: Math.floor(explicitExpected), source: 'cli_expected' };
  const lockPath = path.join(rootDir, 'preprod_lock.json');
  if (fs.existsSync(lockPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(lockPath, 'utf8').replace(/^\uFEFF/, ''));
      const n = Number(cfg?.runtimePlan?.expectedShots || 0);
      if (n > 0) return { count: n, source: 'preprod_lock.json' };
    } catch { /* ignore */ }
  }
  try {
    const sceneFiles = fs.readdirSync(rootDir).filter(f => /^scenes.*\.json$/i.test(f)).sort();
    for (const sf of sceneFiles) {
      const parsed = JSON.parse(fs.readFileSync(path.join(rootDir, sf), 'utf8').replace(/^\uFEFF/, ''));
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prompts) ? parsed.prompts : []);
      if (arr.length > 0) return { count: arr.length, source: sf };
    }
  } catch { /* ignore */ }
  return { count: 0, source: 'unknown' };
}

function verifyPostprodReadyGate(projectDir, opts = {}) {
  // MAJ-03: strictV3 is ON by default (opt out explicitly only via strictV3: false)
  const strictV3 = opts.strictV3 !== undefined ? Boolean(opts.strictV3) : true;
  if (!projectDir) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: VERDICT_EXIT_CODES.BLOCKED,
      strictV3,
      code: 'POSTPROD_MISSING_SHOTS_BLOCKED',
      missingShots: [],
      errors: ['Thiếu đường dẫn dự án <project-dir> để kiểm tra log gen & đủ 100% ID shot trước hậu kỳ!']
    };
  }
  const absDir = path.resolve(projectDir);
  const clipsDir = path.join(absDir, 'clips');
  const exp = detectExpectedShots(absDir, opts.expectedShots ? Number(opts.expectedShots) : undefined);
  const errors = [];
  if (exp.count <= 0) {
    return {
      ok: false,
      verdict: 'BLOCKED',
      exit_code: VERDICT_EXIT_CODES.BLOCKED,
      strictV3,
      code: 'POSTPROD_MISSING_SHOTS_BLOCKED',
      projectDir: absDir,
      expectedShots: 0,
      missingShots: [],
      errors: ['Không tìm thấy tổng số shot kỳ vọng (preprod_lock.json hoặc scenes*.json hoặc --expected N).']
    };
  }

  // 1. Quét file SHOT_001.mp4 -> SHOT_NNN.mp4 trong clips/ (ưu tiên selected_takes.json APPROVED theo SOP V3.0/V3.1!)
  const selectedTakeMap = new Map();
  const selectedTakesPath = path.join(absDir, 'selected_takes.json');
  let hasSelectedTakesRegistry = false;
  let blockedMissingPrereq = false;
  if (fs.existsSync(selectedTakesPath)) {
    try {
      const rawSel = JSON.parse(fs.readFileSync(selectedTakesPath, 'utf8').replace(/^\uFEFF/, ''));
      const selArr = Array.isArray(rawSel) ? rawSel : (Array.isArray(rawSel?.takes) ? rawSel.takes : (Array.isArray(rawSel?.selected_takes) ? rawSel.selected_takes : []));
      hasSelectedTakesRegistry = true;
      for (const t of selArr) {
        if (!t || (t.state !== 'APPROVED' && t.status !== 'APPROVED')) continue;
        const lbl = String(t.legacy_alias || t.shot_label || '').toUpperCase();
        if (!/^SHOT_\d{3}$/.test(lbl)) continue;
        const relPath = t.artifact_path || t.file;
        const absClip = relPath ? path.resolve(absDir, relPath) : null;
        if (absClip && fs.existsSync(absClip)) {
          selectedTakeMap.set(lbl, {
            file: absClip,
            name: path.basename(absClip),
            size: fs.statSync(absClip).size,
            takeId: t.take_id || t.selected_take_id || null,
            expectedSha256: t.output_sha256 || null,
            audioPolicy: t.audio_policy || (t.dialogue_required === false ? 'silent_intentional' : null),
            dialogueRequired: t.dialogue_required,
            selectionMode: 'APPROVED_SELECTED_TAKE'
          });
        }
      }
    } catch (e) {
      errors.push(`selected_takes.json lỗi cú pháp JSON: ${e.message}`);
      blockedMissingPrereq = true;
    }
  } else if (strictV3) {
    errors.push('[SOP V3.0 strictV3] Thiếu selected_takes.json (cấm chọn take bằng dung lượng lớn nhất).');
    blockedMissingPrereq = true;
  }

  const foundMap = new Map();
  if (hasSelectedTakesRegistry) {
    for (const [lbl, rec] of selectedTakeMap.entries()) foundMap.set(lbl, rec);
  } else if (fs.existsSync(clipsDir)) {
    for (const f of fs.readdirSync(clipsDir)) {
      const m = f.match(/^SHOT_(\d{3})(?:_v\d+)?\.mp4$/i);
      if (!m) continue;
      const full = path.join(clipsDir, f);
      let sz = 0;
      try { sz = fs.statSync(full).size; } catch { continue; }
      const label = `SHOT_${m[1]}`;
      // Deterministic lexical tie-break on canonical filename (prefer exact SHOT_NNN.mp4 over unverified variants)
      const prev = foundMap.get(label);
      const isExact = f.toUpperCase() === `${label}.MP4`;
      if (!prev || (isExact && prev.name.toUpperCase() !== `${label}.MP4`)) {
        foundMap.set(label, { file: full, name: f, size: sz, selectionMode: 'LEGACY_FILENAME_FALLBACK' });
      }
    }
  } else {
    errors.push(`Không tồn tại thư mục clips/: ${clipsDir}`);
    blockedMissingPrereq = true;
  }

  const missingShots = [];
  const corruptShots = [];
  const verifiedShots = [];
  let blockedByToolchain = false;

  for (let i = 1; i <= exp.count; i++) {
    const label = `SHOT_${String(i).padStart(3, '0')}`;
    const rec = foundMap.get(label);
    if (!rec || rec.size < MIN_VIDEO_BYTES) {
      missingShots.push(label);
      continue;
    }
    if (rec.expectedSha256) {
      const actualSha = sha256File(rec.file);
      if (actualSha !== rec.expectedSha256) {
        corruptShots.push({
          label,
          file: rec.name,
          verdict: 'FAIL',
          code: 'OUTPUT_SHA256_MISMATCH',
          reason: `SHA-256 mismatch (expected ${rec.expectedSha256.slice(0, 12)}, got ${actualSha.slice(0, 12)})`
        });
        continue;
      }
    }
    if (opts.probeMedia !== false) {
      const shotAudioPolicy = rec.audioPolicy || opts.audioPolicy || 'dialogue_required';
      const shotDialogueRequired = rec.dialogueRequired !== undefined ? rec.dialogueRequired : opts.dialogueRequired;
      const pr = probeVideoFile(rec.file, {
        audioPolicy: shotAudioPolicy,
        dialogueRequired: shotDialogueRequired,
        fullDecode: opts.fullDecode !== false
      });
      if (!pr.ok) {
        if (pr.verdict === 'BLOCKED') blockedByToolchain = true;
        corruptShots.push({
          label,
          file: rec.name,
          verdict: pr.verdict || 'FAIL',
          code: pr.code || 'MEDIA_PROBE_FAILED',
          hasAudio: pr.hasAudio,
          reason: pr.reason || 'ffprobe/ffmpeg không đọc được luồng video/audio hợp lệ hoặc thời lượng < 1.5s'
        });
        continue;
      }
      verifiedShots.push({
        label,
        file: rec.name,
        bytes: rec.size,
        durationSec: pr.durationSec,
        resolution: pr.width ? `${pr.width}x${pr.height}` : null,
        hasAudio: !!pr.hasAudio,
        fullDecodeVerified: !!pr.fullDecodeVerified,
        selectionMode: rec.selectionMode
      });
    } else {
      verifiedShots.push({ label, file: rec.name, bytes: rec.size, selectionMode: rec.selectionMode });
    }
  }

  // 2. Check log gen video (từ flow-bridge /state truyền vào hoặc flow_queue_log.json trong project — hỗ trợ cả mảng batches!)
  const queueItems = [];
  const logSources = [];
  if (opts.bridgeState && opts.bridgeState.queue && Array.isArray(opts.bridgeState.queue.items)) {
    queueItems.push(...opts.bridgeState.queue.items);
    logSources.push('flow-bridge:/state');
  }
  const localLogPath = path.join(absDir, 'flow_queue_log.json');
  if (fs.existsSync(localLogPath)) {
    try {
      const lj = JSON.parse(fs.readFileSync(localLogPath, 'utf8').replace(/^\uFEFF/, ''));
      let items = [];
      if (Array.isArray(lj)) {
        items = lj;
      } else if (Array.isArray(lj?.items)) {
        items = lj.items;
      } else if (Array.isArray(lj?.queue?.items)) {
        items = lj.queue.items;
      } else if (Array.isArray(lj?.batches)) {
        for (const b of lj.batches) {
          if (Array.isArray(b?.queue?.items)) items.push(...b.queue.items);
          else if (Array.isArray(b?.items)) items.push(...b.items);
        }
      }
      if (items.length) {
        queueItems.push(...items);
        logSources.push('flow_queue_log.json');
      } else if (strictV3) {
        errors.push('[SOP V3.0 strictV3] flow_queue_log.json không có bản ghi queue items hợp lệ.');
        blockedMissingPrereq = true;
      }
    } catch (e) {
      errors.push(`flow_queue_log.json bị hỏng/không đọc được JSON: ${e.message}`);
      blockedMissingPrereq = true;
    }
  }
  if (strictV3 && logSources.length === 0) {
    errors.push('[SOP V3.0 strictV3] Thiếu log gen video (flow-bridge:/state hoặc flow_queue_log.json) — fail closed.');
    blockedMissingPrereq = true;
  }

  const verifiedSet = new Set(verifiedShots.map(v => v.label));
  const unresolvedLogErrors = [];
  const seenErrLabels = new Set();
  for (const it of queueItems) {
    const lbl = String(it.label || '').toUpperCase();
    if (!/^SHOT_\d{3}$/.test(lbl)) continue;
    const isBadStatus = it.status === 'error' || it.status === 'pending' || it.status === 'submitting' || it.status === 'unknown';
    if (isBadStatus && !verifiedSet.has(lbl) && !seenErrLabels.has(lbl)) {
      seenErrLabels.add(lbl);
      unresolvedLogErrors.push({ label: lbl, status: it.status, error: it.error || 'Chưa hoàn tất / lỗi khi gen trên Flow' });
    }
  }

  // 3. Check prompt video trong scenes*.json phải tuân thủ "no background music" (chỉ thoại)
  let promptAudioAudit = { ok: true, checked: 0, violations: [] };
  try {
    const sceneFiles = fs.readdirSync(absDir).filter(f => /^scenes.*\.json$/i.test(f)).sort();
    if (sceneFiles.length) {
      const parsed = JSON.parse(fs.readFileSync(path.join(absDir, sceneFiles[0]), 'utf8').replace(/^\uFEFF/, ''));
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prompts) ? parsed.prompts : []);
      if (arr.length) promptAudioAudit = validateVideoPromptsNoMusic(arr);
    }
  } catch { /* ignore */ }

  if (missingShots.length) {
    errors.push(`NGHIÊM CẤM GHÉP THIẾU (${missingShots.length}/${exp.count} shot bị thiếu): ${missingShots.join(', ')} — BẮT BUỘC gửi gen lại bổ sung đủ 100% trước khi hậu kỳ!`);
  }
  if (corruptShots.length) {
    errors.push(`Có ${corruptShots.length} shot lỗi/hỏng file: ${corruptShots.map(c => `${c.label}${c.code ? `(${c.code})` : ''}`).join(', ')} — BẮT BUỘC gen lại thay thế!`);
  }
  if (unresolvedLogErrors.length) {
    errors.push(`Log gen video còn ${unresolvedLogErrors.length} shot lỗi chưa có file thay thế: ${unresolvedLogErrors.map(e => e.label).join(', ')}`);
  }
  if (!promptAudioAudit.ok) {
    errors.push(`Phát hiện ${promptAudioAudit.violations.length} prompt video thiếu khóa "no background music" (vi phạm luật gen chỉ thoại không nhạc nền).`);
  }

  const ok = errors.length === 0 && missingShots.length === 0 && corruptShots.length === 0 && unresolvedLogErrors.length === 0;
  const hasHardFail = corruptShots.some(c => c.verdict !== 'BLOCKED') || !promptAudioAudit.ok;
  const hasReviewOnly = !ok && !hasHardFail && !blockedMissingPrereq && !blockedByToolchain && missingShots.length === 0 &&
    unresolvedLogErrors.length > 0 && unresolvedLogErrors.every(e => e.status === 'unknown');
  const verdict = ok
    ? 'PASS'
    : hasHardFail
      ? 'FAIL'
      : hasReviewOnly
        ? 'REVIEW'
        : 'BLOCKED';
  const exitCode = VERDICT_EXIT_CODES[verdict];

  return {
    ok,
    verdict,
    exit_code: exitCode,
    strictV3,
    code: ok
      ? 'POSTPROD_READY_PASS'
      : verdict === 'FAIL'
        ? 'POSTPROD_MEDIA_QUALITY_FAIL'
        : verdict === 'REVIEW'
          ? 'POSTPROD_REVIEW_REQUIRED'
          : 'POSTPROD_MISSING_SHOTS_BLOCKED',
    law: '1STUDIO Hard Law AF-ERR-83/84/87 & ENG-ERR-86/88',
    projectDir: absDir,
    expectedShots: exp.count,
    expectedSource: exp.source,
    verifiedCount: verifiedShots.length,
    verifiedShots,
    missingShots,
    corruptShots,
    logSourcesChecked: logSources,
    unresolvedLogErrors,
    promptDialogueOnlyPass: promptAudioAudit.ok,
    postprodRequirements: {
      noSkipOrDropFailedShots: true,
      dialogueOnlyVideoGen: true,
      smoothTransitions8s15s: 'Trim 0.20-0.40s stiff edges + xfade/dissolve/Cut-on-Action + J/L-Cut',
      continuousLocalMusic: 'Bus 3 continuous score across multiple clips + -8dB auto-ducking + smooth fade-out/acrossfade (1.5-3.0s) + 2-pass -14 LUFS'
    },
    errors
  };
}

module.exports = {
  CHAR_SUBPACKS,
  BG_REQUIRED_ANGLES,
  VERDICT_EXIT_CODES,
  decodeImageBinary,
  hasValidImageBinaryHeader,
  initPreprodWorkspace,
  verifyPreprodGate,
  validateVideoPromptsNoMusic,
  probeVideoFile,
  verifyPostprodReadyGate
};
