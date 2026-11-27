import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveLocalStoragePath } from '../../src/storage/local.storage.js';

describe('resolveLocalStoragePath', () => {
  const uploadRoot = path.resolve('test-uploads');

  it('resolves a generated storage key below the upload root', () => {
    expect(resolveLocalStoragePath(uploadRoot, 'courses/course-1/video.mp4')).toBe(
      path.join(uploadRoot, 'courses', 'course-1', 'video.mp4'),
    );
  });

  it.each([
    '',
    '../private.txt',
    'courses/../../private.txt',
    '..\\private.txt',
    '/absolute/file.txt',
    'C:\\absolute\\file.txt',
    'courses/file.txt:stream',
    'courses//file.txt',
    'courses/./file.txt',
    'courses/file.txt\0ignored',
  ])('rejects unsafe storage key %j', (storageKey) => {
    expect(() => resolveLocalStoragePath(uploadRoot, storageKey)).toThrow(
      'Invalid local storage key',
    );
  });
});
