import { describe, expect, it } from 'vitest';
import { courseHasStarted } from './course-learning-state';

describe('owned course learning state', () => {
  it('does not treat the enrollment fallback date as evidence of starting a course', () => {
    expect(courseHasStarted({ lastAccessedAt: '2026-10-01', lastLessonId: null, completedLessons: 0, progressPercent: 0 })).toBe(false);
  });
  it('recognizes a saved lesson position even before completion', () => {
    expect(courseHasStarted({ lastLessonId: 'lesson-1', completedLessons: 0, progressPercent: 0 })).toBe(true);
  });
  it('preserves completion evidence when the last lesson position is unavailable', () => {
    expect(courseHasStarted({ lastLessonId: null, completedLessons: 2, progressPercent: null })).toBe(true);
    expect(courseHasStarted({ lastLessonId: null, completedLessons: null, progressPercent: null })).toBe(false);
  });
});
