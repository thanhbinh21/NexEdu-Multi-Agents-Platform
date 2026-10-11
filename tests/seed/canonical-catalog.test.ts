import { describe, expect, it } from 'vitest';
import { CANONICAL_COURSES } from '../../scripts/seed/catalog.js';
import { buildCanonicalCompletionAssessmentItems, buildCanonicalOutcomeMappings } from '../../scripts/seed/canonical-course-mapping.js';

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
      const assessmentItems = buildCanonicalCompletionAssessmentItems(course);

      expect(mappings.map((mapping) => mapping.outcome)).toEqual(course.outcomes);
      expect(assessmentItems.slice(0, course.outcomes.length).map((item) => item.outcome)).toEqual(course.outcomes);
      expect(Object.keys(course.completionChecks)).toEqual(expect.arrayContaining(course.outcomes));
      expect(assessmentItems).toHaveLength(course.outcomes.length + (course.integrationCheck ? 1 : 0));
      expect(mappings.every((mapping) => mapping.lessonKeys.length > 0
        && mapping.lessonKeys.every((key) => lessonKeys.has(key.slice('lesson:'.length)))
        && mapping.assessmentVersionIds.length > 0)).toBe(true);
      expect(mappings.every((mapping) => mapping.assessmentVersionIds.length === 1
        && mapping.assessmentVersionIds[0] === 'course-completion-v1')).toBe(true);
      expect(mappings.every((mapping, index) => mapping.assessmentEvidence?.length === 1
        && mapping.assessmentEvidence[0].assessmentVersionId === 'course-completion-v1'
        && mapping.assessmentEvidence[0].itemKeys.join(',') === `Q${index + 1}${course.integrationCheck ? `,Q${course.outcomes.length + 1}` : ''}`)).toBe(true);
      for (const [index, outcome] of course.outcomes.entries()) {
        const evidenceItem = assessmentItems[index];
        const check = course.completionChecks[outcome];
        expect(evidenceItem?.outcome).toBe(outcome);
        expect(evidenceItem?.lessonKeys).toEqual(course.outcomeLessonKeys[outcome]);
        expect(evidenceItem?.criterion).toBe(check.criterion);
        expect(evidenceItem?.prompt).toBe(check.prompt);
        expect(evidenceItem?.choices).toEqual(check.choices);
        expect(new Set(evidenceItem?.choices.map((choice) => choice.key)).size).toBe(check.choices.length);
        expect(evidenceItem?.choices.some((choice) => choice.key === check.correctKey)).toBe(true);
        expect(evidenceItem?.rationale).toBe(check.rationale);
        expect(check.criterion.length).toBeGreaterThan(20);
        expect(check.prompt).not.toMatch(/artifact nào thể hiện outcome|lựa chọn nào phản ánh thực hành đúng/i);
      }
      if (course.integrationCheck) {
        const integrationItem = assessmentItems.at(-1)!;
        expect(integrationItem.itemKey).toBe(`Q${course.outcomes.length + 1}`);
        expect(integrationItem.outcome).toBe(course.outcomes.join(' + '));
        expect(integrationItem.lessonKeys).toEqual([...new Set(course.outcomes.flatMap((outcome) => course.outcomeLessonKeys[outcome]))]);
        expect(integrationItem.criterion).toBe(course.integrationCheck.criterion);
      }
    }
  });
});
