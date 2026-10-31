import { describe, expect, it } from 'vitest';
import {
  hasPdfSignature,
  isSupportedCreatorEvidenceDescriptor,
  matchesCreatorEvidenceFileSignature,
  MAX_CREATOR_APPLICATION_EVIDENCE_BYTES,
} from '../../src/upload/creator-evidence-file.js';

function makeZipWithEntries(names: string[]): Buffer {
  const localEntries: Buffer[] = [];
  const centralEntries: Buffer[] = [];
  let localOffset = 0;
  for (const name of names) {
    const filename = Buffer.from(name);
    const local = Buffer.alloc(30 + filename.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(filename.length, 26);
    filename.copy(local, 30);
    localEntries.push(local);

    const central = Buffer.alloc(46 + filename.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(filename.length, 28);
    central.writeUInt32LE(localOffset, 42);
    filename.copy(central, 46);
    centralEntries.push(central);
    localOffset += local.length;
  }

  const centralDirectory = Buffer.concat(centralEntries);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(names.length, 8);
  endRecord.writeUInt16LE(names.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localEntries, centralDirectory, endRecord]);
}

describe('Creator application evidence file validation', () => {
  it('validates the PDF signature independently for private Course documents', () => {
    expect(hasPdfSignature(Buffer.from('%PDF-1.7\n'))).toBe(true);
    expect(hasPdfSignature(Buffer.from('<html>not a PDF</html>'))).toBe(false);
  });

  it('accepts only supported document extensions, matching MIME types and files up to 10 MiB', () => {
    expect(isSupportedCreatorEvidenceDescriptor('cv.pdf', 'application/pdf', 12)).toBe(true);
    expect(isSupportedCreatorEvidenceDescriptor('certificate.doc', 'application/msword', 12)).toBe(true);
    expect(isSupportedCreatorEvidenceDescriptor('certificate.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 12)).toBe(true);
    expect(isSupportedCreatorEvidenceDescriptor('cv.pdf', 'application/msword', 12)).toBe(false);
    expect(isSupportedCreatorEvidenceDescriptor('cv.exe', 'application/pdf', 12)).toBe(false);
    expect(isSupportedCreatorEvidenceDescriptor('cv.pdf', 'application/pdf', MAX_CREATOR_APPLICATION_EVIDENCE_BYTES + 1)).toBe(false);
  });

  it('checks the file signature instead of trusting the supplied extension and MIME type', () => {
    expect(matchesCreatorEvidenceFileSignature('cv.pdf', 'application/pdf', Buffer.from('%PDF-1.7\n'))).toBe(true);
    expect(matchesCreatorEvidenceFileSignature('cv.pdf', 'application/pdf', Buffer.from('<html>not a PDF</html>'))).toBe(false);
    expect(matchesCreatorEvidenceFileSignature('cv.doc', 'application/msword', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toBe(true);
    expect(matchesCreatorEvidenceFileSignature('cv.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', makeZipWithEntries([
      '[Content_Types].xml', 'word/document.xml',
    ]))).toBe(true);
    expect(matchesCreatorEvidenceFileSignature('cv.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', makeZipWithEntries([
      'payload.bin',
    ]))).toBe(false);
  });
});
