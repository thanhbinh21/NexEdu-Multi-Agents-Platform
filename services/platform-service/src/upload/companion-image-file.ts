import path from 'node:path';

export const MAX_COMPANION_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MiB
export const MAX_COMPANION_IMAGE_DIMENSION = 8192; // 8192px
export const MAX_COMPANION_IMAGE_PIXELS = 20_000_000; // 20 MP

export const SUPPORTED_COMPANION_IMAGE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function isSupportedCompanionImageDescriptor(filename: string, mimeType: string, size: number): boolean {
  const extension = path.extname(filename.split(/[\\/]/).at(-1) || '').toLowerCase();
  return (
    SUPPORTED_COMPANION_IMAGE_TYPES[extension] === mimeType.toLowerCase() &&
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= MAX_COMPANION_IMAGE_BYTES
  );
}

export type ParsedImageDimensions = {
  width: number;
  height: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
};

/**
 * Pure-buffer dimension parser for JPEG, PNG, and static WebP images.
 * Does not invoke external binary decoders and rejects animated WebP, SVG, and GIF.
 */
export function parseCompanionImageDimensions(bytes: Buffer): ParsedImageDimensions | null {
  if (bytes.length < 16) return null;

  // 1. PNG Check
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    if (bytes.length < 24) return null;
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (isValidDimensions(width, height)) {
      return { width, height, mimeType: 'image/png' };
    }
    return null;
  }

  // 2. JPEG Check
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let offset = 2;
    while (offset < bytes.length - 8) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = bytes[offset + 1];
      // Skip fill bytes and non-delimiting markers
      if (marker === 0xff || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) {
        // End of image or Start of scan reached without SOF
        break;
      }
      const length = bytes.readUInt16BE(offset + 2);
      // SOF markers: SOF0 (0xC0), SOF1 (0xC1), SOF2 (0xC2), SOF3 (0xC3), SOF5-SOF7, SOF9-SOF11, SOF13-SOF15
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 7 < bytes.length) {
          const height = bytes.readUInt16BE(offset + 5);
          const width = bytes.readUInt16BE(offset + 7);
          if (isValidDimensions(width, height)) {
            return { width, height, mimeType: 'image/jpeg' };
          }
        }
        return null;
      }
      offset += 2 + length;
    }
  }

  // 3. WebP Check
  if (
    bytes.length >= 30 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunkType = bytes.subarray(12, 16).toString('ascii');

    // VP8 (lossy static)
    if (chunkType === 'VP8 ') {
      // 23..25 is start code 0x9d, 0x01, 0x2a
      if (bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
        const width = bytes.readUInt16LE(26) & 0x3fff;
        const height = bytes.readUInt16LE(28) & 0x3fff;
        if (isValidDimensions(width, height)) {
          return { width, height, mimeType: 'image/webp' };
        }
      }
    }

    // VP8L (lossless static)
    if (chunkType === 'VP8L') {
      if (bytes[20] === 0x2f) {
        const b1 = bytes[21]!;
        const b2 = bytes[22]!;
        const b3 = bytes[23]!;
        const b4 = bytes[24]!;
        const width = 1 + (b1 | ((b2 & 0x3f) << 8));
        const height = 1 + (((b2 >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10)));
        if (isValidDimensions(width, height)) {
          return { width, height, mimeType: 'image/webp' };
        }
      }
    }

    // VP8X (extended WebP)
    if (chunkType === 'VP8X') {
      const flags = bytes[20]!;
      const isAnimation = (flags & 0x02) !== 0;
      if (isAnimation) {
        // Reject animated WebP per Plan 4 policy
        return null;
      }
      const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
      const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
      if (isValidDimensions(width, height)) {
        return { width, height, mimeType: 'image/webp' };
      }
    }
  }

  return null;
}

function isValidDimensions(width: number, height: number): boolean {
  return (
    Number.isSafeInteger(width) &&
    Number.isSafeInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= MAX_COMPANION_IMAGE_DIMENSION &&
    height <= MAX_COMPANION_IMAGE_DIMENSION &&
    width * height <= MAX_COMPANION_IMAGE_PIXELS
  );
}

export function matchesCompanionImageFileSignature(filename: string, mimeType: string, bytes: Buffer): boolean {
  if (!isSupportedCompanionImageDescriptor(filename, mimeType, bytes.length)) return false;
  const parsed = parseCompanionImageDimensions(bytes);
  return parsed !== null && parsed.mimeType === mimeType.toLowerCase();
}
