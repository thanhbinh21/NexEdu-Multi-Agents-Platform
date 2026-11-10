import { describe, expect, it } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { planCourseChapterReorder } from '../../src/modules/curriculum/domain/course-chapter-order.js';

const composition = {
  schemaVersion: 1 as const,
  imports: [
    {
      sourceSkillId: 'skill-a',
      sourceSkillTitle: 'Skill A',
      sourceVersionId: 'version-a',
      sourceVersionNumber: 1,
      sourceFingerprint: 'fingerprint-a',
      targetSectionKeys: ['section:skill-a-1', 'section:skill-a-2'],
      targetLessonKeys: ['lesson:a-1', 'lesson:a-2'],
    },
    {
      sourceSkillId: 'skill-b',
      sourceSkillTitle: 'Skill B',
      sourceVersionId: 'version-b',
      sourceVersionNumber: 1,
      sourceFingerprint: 'fingerprint-b',
      targetSectionKeys: ['section:skill-b-1'],
      targetLessonKeys: ['lesson:b-1'],
    },
  ],
};

const chapters = [
  { id: 'manual-1', order: 0 },
  { id: 'skill-a-1', order: 1 },
  { id: 'skill-a-2', order: 2 },
  { id: 'manual-2', order: 3 },
  { id: 'skill-b-1', order: 4 },
];

describe('planCourseChapterReorder', () => {
  it('moves complete Skill chapter blocks among standalone Course chapters and reorders composition metadata', () => {
    const result = planCourseChapterReorder({
      chapters,
      orderedChapterIds: ['skill-b-1', 'manual-1', 'skill-a-1', 'skill-a-2', 'manual-2'],
      composition,
    });

    expect(result.chapterOrder).toEqual([
      { id: 'skill-b-1', order: 0 },
      { id: 'manual-1', order: 1 },
      { id: 'skill-a-1', order: 2 },
      { id: 'skill-a-2', order: 3 },
      { id: 'manual-2', order: 4 },
    ]);
    expect(result.composition.imports.map((entry) => entry.sourceSkillId)).toEqual(['skill-b', 'skill-a']);
  });

  it('rejects an order that splits an imported Skill block', () => {
    expect(() => planCourseChapterReorder({
      chapters,
      orderedChapterIds: ['manual-1', 'skill-a-1', 'manual-2', 'skill-a-2', 'skill-b-1'],
      composition,
    })).toThrow(ConflictException);
  });

  it('rejects stale chapter lists with missing or duplicate chapter IDs', () => {
    for (const orderedChapterIds of [
      ['manual-1', 'skill-a-1', 'skill-a-2', 'manual-2'],
      ['manual-1', 'skill-a-1', 'skill-a-2', 'manual-2', 'manual-2'],
    ]) {
      expect(() => planCourseChapterReorder({ chapters, orderedChapterIds, composition })).toThrow(ConflictException);
    }
  });

  it('rejects explicitly invalid composition metadata instead of treating it as an empty composition', () => {
    expect(() => planCourseChapterReorder({
      chapters,
      orderedChapterIds: chapters.map((chapter) => chapter.id),
      composition: null,
    })).toThrow(ConflictException);
  });

  it('repairs a legacy split block by keeping its chapters together from its first position', () => {
    const legacySplitChapters = [
      { id: 'manual-1', order: 0 },
      { id: 'skill-a-1', order: 1 },
      { id: 'manual-2', order: 2 },
      { id: 'skill-a-2', order: 3 },
      { id: 'skill-b-1', order: 4 },
    ];

    const result = planCourseChapterReorder({
      chapters: legacySplitChapters,
      orderedChapterIds: ['manual-1', 'skill-a-1', 'skill-a-2', 'manual-2', 'skill-b-1'],
      composition,
    });

    expect(result.chapterOrder.map((chapter) => chapter.id)).toEqual([
      'manual-1', 'skill-a-1', 'skill-a-2', 'manual-2', 'skill-b-1',
    ]);
  });
});
