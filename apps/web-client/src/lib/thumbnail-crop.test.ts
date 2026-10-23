import { describe, expect, it } from 'vitest';
import { thumbnailCrop } from './thumbnail-crop';

describe('thumbnail source crop', () => {
  it('lets a portrait image keep either its top or bottom without stretching', () => {
    const top = thumbnailCrop(720, 1280, 1, 50, 0);
    const bottom = thumbnailCrop(720, 1280, 1, 50, 100);
    expect(top).toMatchObject({ x: 0, y: 0, width: 720, height: 405, sufficient: true });
    expect(bottom.y + bottom.height).toBe(1280);
  });
  it('checks source resolution after zoom, so exporting a larger canvas cannot hide a tiny crop', () => {
    expect(thumbnailCrop(32, 32).sufficient).toBe(false);
    expect(thumbnailCrop(1280, 720, 2).sufficient).toBe(true);
    expect(thumbnailCrop(1280, 720, 3).sufficient).toBe(false);
    expect(() => thumbnailCrop(0, 720)).toThrow();
  });
});
