import { describe, expect, it } from 'vitest';
import { hasUnpersistedLessonProgress } from '../../apps/web-client/src/lib/lesson-progress';

describe('lesson progress persistence', () => {
  it('does not persist an unchanged idle position', () => {
    expect(hasUnpersistedLessonProgress(0, 0)).toBe(false);
  });

  it('persists a changed whole-second position but ignores sub-second jitter', () => {
    expect(hasUnpersistedLessonProgress(6, 5)).toBe(true);
    expect(hasUnpersistedLessonProgress(5.9, 5)).toBe(false);
  });

  it('normalizes negative positions before deciding whether to sync', () => {
    expect(hasUnpersistedLessonProgress(-1, 0)).toBe(false);
  });
});
