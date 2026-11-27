import { describe, expect, it } from 'vitest';
import {
  isSupportedCompanionImageDescriptor,
  parseCompanionImageDimensions,
  matchesCompanionImageFileSignature,
  MAX_COMPANION_IMAGE_BYTES,
} from '../../src/upload/companion-image-file.js';

describe('Companion Image File Validation (C4-01)', () => {
  // Minimal valid 1x1 PNG buffer
  const samplePng1x1 = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG signature
    0x00, 0x00, 0x00, 0x0d, // IHDR length
    0x49, 0x48, 0x44, 0x52, // IHDR chunk type
    0x00, 0x00, 0x00, 0x01, // width: 1
    0x00, 0x00, 0x00, 0x01, // height: 1
    0x08, 0x06, 0x00, 0x00, 0x00,
    0x1f, 0x15, 0xc4, 0x89, // CRC
  ]);

  // Minimal JPEG with SOF0 (width 100, height 50)
  const sampleJpeg100x50 = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
    0x00, 0x01, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x32, 0x00, 0x64, 0x03, 0x01, 0x22,
    0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
  ]);

  it('validates descriptor correctly', () => {
    expect(isSupportedCompanionImageDescriptor('code.png', 'image/png', 1024)).toBe(true);
    expect(isSupportedCompanionImageDescriptor('screenshot.jpg', 'image/jpeg', 2048)).toBe(true);
    expect(isSupportedCompanionImageDescriptor('diagram.webp', 'image/webp', 4096)).toBe(true);

    // Rejects unsupported extensions or MIME types
    expect(isSupportedCompanionImageDescriptor('vector.svg', 'image/svg+xml', 1024)).toBe(false);
    expect(isSupportedCompanionImageDescriptor('animation.gif', 'image/gif', 1024)).toBe(false);
    expect(isSupportedCompanionImageDescriptor('doc.pdf', 'application/pdf', 1024)).toBe(false);

    // Rejects MIME/extension mismatch
    expect(isSupportedCompanionImageDescriptor('code.png', 'image/jpeg', 1024)).toBe(false);

    // Rejects oversized file (> 5 MiB)
    expect(isSupportedCompanionImageDescriptor('huge.png', 'image/png', MAX_COMPANION_IMAGE_BYTES + 1)).toBe(false);
    expect(isSupportedCompanionImageDescriptor('zero.png', 'image/png', 0)).toBe(false);
    expect(isSupportedCompanionImageDescriptor('neg.png', 'image/png', -1)).toBe(false);
  });

  it('parses PNG dimensions and matches file signature', () => {
    const dimensions = parseCompanionImageDimensions(samplePng1x1);
    expect(dimensions).toEqual({ width: 1, height: 1, mimeType: 'image/png' });
    expect(matchesCompanionImageFileSignature('code.png', 'image/png', samplePng1x1)).toBe(true);
    expect(matchesCompanionImageFileSignature('code.png', 'image/jpeg', samplePng1x1)).toBe(false);
  });

  it('parses JPEG dimensions and matches file signature', () => {
    const dimensions = parseCompanionImageDimensions(sampleJpeg100x50);
    expect(dimensions).toEqual({ width: 100, height: 50, mimeType: 'image/jpeg' });
    expect(matchesCompanionImageFileSignature('photo.jpg', 'image/jpeg', sampleJpeg100x50)).toBe(true);
  });

  it('rejects GIF, SVG, and truncated bytes', () => {
    const gifBytes = Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9');
    expect(parseCompanionImageDimensions(gifBytes)).toBeNull();

    const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>');
    expect(parseCompanionImageDimensions(svgBytes)).toBeNull();

    const truncated = Buffer.from([0x89, 0x50, 0x4e]);
    expect(parseCompanionImageDimensions(truncated)).toBeNull();
  });
});
