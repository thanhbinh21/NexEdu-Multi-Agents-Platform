import path from 'node:path';

export const MAX_CREATOR_APPLICATION_EVIDENCE_BYTES = 10 * 1024 * 1024;

const SUPPORTED_EVIDENCE_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function isSupportedCreatorEvidenceDescriptor(filename: string, mimeType: string, size: number): boolean {
  const extension = path.extname(filename.split(/[\\/]/).at(-1) || '').toLowerCase();
  return SUPPORTED_EVIDENCE_TYPES[extension] === mimeType.toLowerCase()
    && Number.isSafeInteger(size)
    && size > 0
    && size <= MAX_CREATOR_APPLICATION_EVIDENCE_BYTES;
}

export function hasPdfSignature(bytes: Buffer): boolean {
  return bytes.length >= 8 && bytes.length <= 100 * 1024 * 1024
    && bytes.subarray(0, 1_024).includes(Buffer.from('%PDF-'));
}

function hasOpenXmlWordDocument(bytes: Buffer): boolean {
  const minimumEndRecordSize = 22;
  const endRecordSearchStart = Math.max(0, bytes.length - 22 - 65_535);
  let endRecordOffset = -1;
  for (let offset = bytes.length - minimumEndRecordSize; offset >= endRecordSearchStart; offset -= 1) {
    if (bytes.readUInt32LE(offset) === 0x06054b50) {
      const commentLength = bytes.readUInt16LE(offset + 20);
      if (offset + minimumEndRecordSize + commentLength === bytes.length) {
        endRecordOffset = offset;
        break;
      }
    }
  }
  if (endRecordOffset < 0) return false;

  const entries = bytes.readUInt16LE(endRecordOffset + 10);
  const centralDirectorySize = bytes.readUInt32LE(endRecordOffset + 12);
  const centralDirectoryOffset = bytes.readUInt32LE(endRecordOffset + 16);
  if (entries < 2 || entries > 4_096 || centralDirectorySize === 0xffffffff
    || centralDirectoryOffset === 0xffffffff
    || centralDirectoryOffset + centralDirectorySize > endRecordOffset) return false;

  const names = new Set<string>();
  let offset = centralDirectoryOffset;
  const directoryEnd = centralDirectoryOffset + centralDirectorySize;
  for (let index = 0; index < entries; index += 1) {
    if (offset + 46 > directoryEnd || bytes.readUInt32LE(offset) !== 0x02014b50) return false;
    const flags = bytes.readUInt16LE(offset + 8);
    if (flags & 0x0001) return false;
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const entryEnd = offset + 46 + nameLength + extraLength + commentLength;
    if (entryEnd > directoryEnd) return false;
    names.add(bytes.toString('utf8', offset + 46, offset + 46 + nameLength));
    offset = entryEnd;
  }
  return offset === directoryEnd
    && names.has('[Content_Types].xml')
    && names.has('word/document.xml');
}

export function matchesCreatorEvidenceFileSignature(filename: string, mimeType: string, bytes: Buffer): boolean {
  if (!isSupportedCreatorEvidenceDescriptor(filename, mimeType, bytes.length)) return false;
  const extension = path.extname(filename.split(/[\\/]/).at(-1) || '').toLowerCase();
  if (extension === '.pdf') return hasPdfSignature(bytes);
  if (extension === '.doc') return bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  return hasOpenXmlWordDocument(bytes);
}
