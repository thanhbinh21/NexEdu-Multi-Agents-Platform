export const MAX_PRIVATE_MEDIA_BYTES = 100 * 1024 * 1024;

export class InvalidByteRangeError extends Error {
  constructor() {
    super('Requested byte range is invalid or too large');
    this.name = 'InvalidByteRangeError';
  }
}

/** Normalize one HTTP byte range against the size recorded for the media asset. */
export function normalizeByteRange(
  rangeHeader: string | undefined,
  totalBytes: number,
): string | undefined {
  if (!rangeHeader) return undefined;
  if (!Number.isSafeInteger(totalBytes) || totalBytes <= 0 || totalBytes > MAX_PRIVATE_MEDIA_BYTES) {
    throw new InvalidByteRangeError();
  }

  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2])) throw new InvalidByteRangeError();

  let start: number;
  let end: number;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) throw new InvalidByteRangeError();
    start = Math.max(0, totalBytes - suffixLength);
    end = totalBytes - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : totalBytes - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= totalBytes || end < start) {
      throw new InvalidByteRangeError();
    }
    end = Math.min(end, totalBytes - 1);
  }

  if (end - start + 1 > MAX_PRIVATE_MEDIA_BYTES) throw new InvalidByteRangeError();
  return `bytes=${start}-${end}`;
}
