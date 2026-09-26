import { describe, expect, it } from 'vitest';
import { CANONICAL_COURSES } from '../../scripts/seed/catalog.js';
import { buildCanonicalOutcomeMappings } from '../../scripts/seed/canonical-course-mapping.js';

describe('canonical development catalog', () => {
  it('contains ten distinct, source-backed courses', () => {
    expect(CANONICAL_COURSES).toHaveLength(10);
    expect(new Set(CANONICAL_COURSES.map((course) => course.slug)).size).toBe(10);
    expect(new Set(CANONICAL_COURSES.map((course) => course.source.playlistUrl)).size).toBe(10);
  });

  it('gives every course meaningful curriculum and a real YouTube source', () => {
    for (const course of CANONICAL_COURSES) {
      expect(course.thumbnail).toMatch(/^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]+\/hqdefault\.jpg$/);
      expect(course.sections.length).toBeGreaterThanOrEqual(3);
      expect(course.sections.flatMap((section) => section.lessons).length).toBeGreaterThanOrEqual(8);
      expect(course.sections.flatMap((section) => section.lessons).some((lesson) => lesson.type === 'VIDEO')).toBe(true);
      expect(course.sections.flatMap((section) => section.lessons).some((lesson) => lesson.type === 'ARTICLE')).toBe(true);
      for (const lesson of course.sections.flatMap((section) => section.lessons)) {
        if (lesson.type === 'VIDEO') {
          expect(lesson.videoId).toMatch(/^[A-Za-z0-9_-]{11}$/);
          expect(lesson.videoUrl).toBe(`https://www.youtube.com/watch?v=${lesson.videoId}`);
        }
      }
    }
  });

  it('splits free and paid fixtures and records attribution', () => {
    expect(CANONICAL_COURSES.filter((course) => course.price === 0)).toHaveLength(5);
    expect(CANONICAL_COURSES.filter((course) => course.price > 0)).toHaveLength(5);
    expect(CANONICAL_COURSES.every((course) => course.source.attribution.length > 10 && course.source.author.length > 2 && course.source.captionSource.length > 2 && /^2026-\d{2}-\d{2}$/.test(course.source.reviewedAt))).toBe(true);
  });

  it('pins every native outcome to authored lesson content and a course-completion producer', () => {
    for (const course of CANONICAL_COURSES) {
      const lessonKeys = new Set(course.sections.flatMap((section) => section.lessons.map((lesson) => lesson.key)));
      const mappings = buildCanonicalOutcomeMappings({
        course,
        stableLessonKey: (key) => `lesson:${key}`,
        assessmentVersionId: 'course-completion-v1',
      });

      expect(mappings.map((mapping) => mapping.outcome)).toEqual(course.outcomes);
      expect(mappings.every((mapping) => mapping.lessonKeys.length > 0
        && mapping.lessonKeys.every((key) => lessonKeys.has(key.slice('lesson:'.length)))
        && mapping.assessmentVersionIds.length > 0)).toBe(true);
      expect(mappings.every((mapping) => mapping.assessmentVersionIds.length === 1
        && mapping.assessmentVersionIds[0] === 'course-completion-v1')).toBe(true);
    }
  });
});
