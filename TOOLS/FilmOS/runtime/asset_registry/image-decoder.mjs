/**
 * FilmOS SOP V3.0 — Real Binary Image Decoder (PNG / JPEG / WebP)
 * Defeats fake/corrupt/plain-text image files disguised by extension or file size (SOP V3 T02).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { computeSha256Buffer } from '../contracts/validator.mjs';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_VALID_BIT_DEPTHS = new Set([1, 2, 4, 8, 16]);
const PNG_VALID_COLOR_TYPES = new Set([0, 2, 3, 4, 6]);
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3,
  0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb,
  0xcd, 0xce, 0xcf,
]);

function parsePng(buf) {
  if (buf.length < 33) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'PNG buffer too short for IHDR + IEND' };
  }
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'Invalid PNG magic signature' };
  }

  const ihdrLen = buf.readUInt32BE(8);
  const ihdrType = buf.toString('ascii', 12, 16);
  if (ihdrType !== 'IHDR' || ihdrLen !== 13) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `First PNG chunk must be 13-byte IHDR, got ${ihdrType} (${ihdrLen})` };
  }

  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];

  if (width === 0 || height === 0 || !PNG_VALID_BIT_DEPTHS.has(bitDepth) || !PNG_VALID_COLOR_TYPES.has(colorType)) {
    return {
      ok: false,
      error: 'INVALID_IMAGE_BINARY',
      detail: `Invalid PNG IHDR metadata (w=${width}, h=${height}, bitDepth=${bitDepth}, colorType=${colorType})`,
    };
  }

  let offset = 8;
  let hasIdat = false;
  let hasIend = false;
  let chunkCount = 0;

  while (offset + 12 <= buf.length) {
    const chunkLen = buf.readUInt32BE(offset);
    const chunkType = buf.toString('ascii', offset + 4, offset + 8);
    if (!/^[A-Za-z]{4}$/.test(chunkType)) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Invalid PNG chunk type at offset ${offset}` };
    }
    const nextOffset = offset + 12 + chunkLen;
    if (nextOffset > buf.length) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Truncated PNG chunk ${chunkType} at offset ${offset}` };
    }
    chunkCount += 1;
    if (chunkType === 'IDAT') hasIdat = true;
    if (chunkType === 'IEND') {
      if (chunkLen !== 0) {
        return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'PNG IEND chunk must have 0 data length' };
      }
      hasIend = true;
      break;
    }
    offset = nextOffset;
  }

  if (!hasIend) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'PNG missing IEND terminator chunk' };
  }
  if (!hasIdat) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'PNG missing IDAT image data chunk' };
  }

  return {
    ok: true,
    format: 'png',
    mime: 'image/png',
    width,
    height,
    metadata: { bitDepth, colorType, chunkCount, hasIend: true },
  };
}

function parseJpeg(buf) {
  if (buf.length < 12 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'Missing JPEG SOI (FF D8)' };
  }

  let pos = 2;
  let width = 0;
  let height = 0;
  let sofMarker = null;
  let precision = null;
  let components = null;
  let hasEoi = false;

  while (pos < buf.length) {
    // Advance to next marker prefix 0xFF
    if (buf[pos] !== 0xff) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Unexpected non-marker byte 0x${buf[pos].toString(16)} at offset ${pos}` };
    }
    while (pos < buf.length && buf[pos] === 0xff) {
      pos += 1;
    }
    if (pos >= buf.length) break;

    const marker = buf[pos];
    pos += 1;

    if (marker === 0xd9) {
      hasEoi = true;
      break;
    }

    // Standalone markers without length field
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xd8) {
      continue;
    }

    if (pos + 2 > buf.length) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Truncated JPEG marker 0xFF${marker.toString(16)}` };
    }
    const segLen = buf.readUInt16BE(pos);
    if (segLen < 2 || pos + segLen > buf.length) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Invalid JPEG segment length ${segLen} for marker 0xFF${marker.toString(16)}` };
    }

    if (JPEG_SOF_MARKERS.has(marker)) {
      if (segLen < 8) {
        return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'JPEG SOF segment too short' };
      }
      precision = buf[pos + 2];
      height = buf.readUInt16BE(pos + 3);
      width = buf.readUInt16BE(pos + 5);
      components = buf[pos + 7];
      sofMarker = `SOF${marker - 0xc0}`;
    }

    pos += segLen;

    // Start of Scan (SOS): skip entropy-coded data until next non-stuffed marker
    if (marker === 0xda) {
      while (pos < buf.length - 1) {
        if (buf[pos] === 0xff) {
          const next = buf[pos + 1];
          if (next === 0x00) {
            pos += 2;
            continue;
          }
          if (next === 0xff) {
            pos += 1;
            continue;
          }
          if (next >= 0xd0 && next <= 0xd7) {
            pos += 2;
            continue;
          }
          // Found real marker (e.g. EOI 0xD9 or next progressive scan marker)
          break;
        }
        pos += 1;
      }
    }
  }

  if (!sofMarker || width === 0 || height === 0) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'JPEG missing valid SOF0/SOF1/SOF2 frame header' };
  }
  if (!hasEoi) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'JPEG missing EOI (FF D9) terminator' };
  }

  return {
    ok: true,
    format: 'jpeg',
    mime: 'image/jpeg',
    width,
    height,
    metadata: { sofMarker, precision, components, hasEoi: true },
  };
}

function parseWebp(buf) {
  if (buf.length < 20) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'WebP buffer too short' };
  }
  const riff = buf.toString('ascii', 0, 4);
  const webp = buf.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || webp !== 'WEBP') {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'Invalid RIFF/WEBP header' };
  }

  const riffSize = buf.readUInt32LE(4);
  if (riffSize < 12 || riffSize + 8 > buf.length) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Truncated WebP RIFF payload (declared ${riffSize + 8} bytes, got ${buf.length})` };
  }

  const chunkType = buf.toString('ascii', 12, 16);
  const chunkSize = buf.readUInt32LE(16);
  if (20 + chunkSize > buf.length) {
    return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Truncated WebP chunk ${chunkType}` };
  }

  if (chunkType === 'VP8 ') {
    if (buf.length < 30 || buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'Invalid WebP VP8 keyframe start code' };
    }
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    if (width === 0 || height === 0) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'WebP VP8 has zero dimensions' };
    }
    return { ok: true, format: 'webp', mime: 'image/webp', width, height, metadata: { codec: 'VP8' } };
  }

  if (chunkType === 'VP8L') {
    if (buf.length < 25 || buf[20] !== 0x2f) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'Invalid WebP VP8L lossless signature' };
    }
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { ok: true, format: 'webp', mime: 'image/webp', width, height, metadata: { codec: 'VP8L' } };
  }

  if (chunkType === 'VP8X') {
    if (buf.length < 30 || chunkSize < 10) {
      return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: 'Truncated WebP VP8X extended header' };
    }
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { ok: true, format: 'webp', mime: 'image/webp', width, height, metadata: { codec: 'VP8X' } };
  }

  return { ok: false, error: 'INVALID_IMAGE_BINARY', detail: `Unsupported or corrupt WebP chunk "${chunkType}"` };
}

/**
 * Decodes an in-memory image Buffer (PNG, JPEG, WebP) and validates structural integrity.
 */
export function decodeImageBuffer(buf, opts = {}) {
  const allowSmallFixture = opts.allowSmallFixture === true;
  const minWidth = opts.minWidth ?? 64;
  const minHeight = opts.minHeight ?? 64;

  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return {
      ok: false,
      error: 'INVALID_IMAGE_BINARY',
      detail: 'Empty or non-buffer image payload',
      format: null,
      mime: null,
      width: 0,
      height: 0,
      bytes: 0,
      sha256: null,
    };
  }

  const sha256 = computeSha256Buffer(buf);
  let parsed = null;

  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    parsed = parsePng(buf);
  } else if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    parsed = parseJpeg(buf);
  } else if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    parsed = parseWebp(buf);
  } else {
    return {
      ok: false,
      error: 'INVALID_IMAGE_BINARY',
      detail: 'Unrecognized binary header (expected real PNG, JPEG, or WebP)',
      format: null,
      mime: null,
      width: 0,
      height: 0,
      bytes: buf.length,
      sha256,
    };
  }

  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error || 'INVALID_IMAGE_BINARY',
      detail: parsed.detail,
      format: null,
      mime: null,
      width: 0,
      height: 0,
      bytes: buf.length,
      sha256,
    };
  }

  if (!allowSmallFixture && (parsed.width < minWidth || parsed.height < minHeight)) {
    return {
      ok: false,
      error: 'DIMENSIONS_TOO_SMALL',
      detail: `Image dimensions ${parsed.width}x${parsed.height} below minimum ${minWidth}x${minHeight}`,
      format: parsed.format,
      mime: parsed.mime,
      width: parsed.width,
      height: parsed.height,
      bytes: buf.length,
      sha256,
    };
  }

  return {
    ok: true,
    error: null,
    detail: null,
    format: parsed.format,
    mime: parsed.mime,
    width: parsed.width,
    height: parsed.height,
    bytes: buf.length,
    sha256,
    metadata: parsed.metadata,
  };
}

/**
 * Reads an image file from disk and performs real binary header & structure validation.
 */
export function decodeImageFile(filePath, opts = {}) {
  const absPath = path.resolve(String(filePath || ''));
  if (!filePath || !fs.existsSync(absPath)) {
    return {
      ok: false,
      error: 'FILE_NOT_FOUND',
      detail: `Image file not found: ${absPath}`,
      file: absPath,
      format: null,
      mime: null,
      width: 0,
      height: 0,
      bytes: 0,
      sha256: null,
    };
  }
  const stat = fs.statSync(absPath);
  if (!stat.isFile()) {
    return {
      ok: false,
      error: 'INVALID_IMAGE_BINARY',
      detail: `Path is not a file: ${absPath}`,
      file: absPath,
      format: null,
      mime: null,
      width: 0,
      height: 0,
      bytes: 0,
      sha256: null,
    };
  }
  const buf = fs.readFileSync(absPath);
  return {
    file: absPath,
    ...decodeImageBuffer(buf, opts),
  };
}
