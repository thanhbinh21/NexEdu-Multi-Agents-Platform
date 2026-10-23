import { describe, expect, it } from 'vitest';
import { groupCourseChapters, moveCourseChapterGroup } from './course-chapter-order';

const composition = {
  schemaVersion: 1 as const,
  imports: [
    {
      sourceSkillId: 'skill-a', sourceSkillTitle: 'Skill A', sourceVersionId: 'version-a',
      sourceVersionNumber: 1, sourceFingerprint: 'fingerprint-a',
      targetSectionKeys: ['section:a-1', 'section:a-2'], targetLessonKeys: ['lesson:a-1'],
    },
  ],
};

const chapters = [
  { id: 'manual-1', title: 'Manual chapter' },
  { id: 'a-1', title: 'Skill A — Chapter 1' },
  { id: 'a-2', title: 'Skill A — Chapter 2' },
  { id: 'manual-2', title: 'Another manual chapter' },
];

describe('Course curriculum Skill ordering controls', () => {
  it('groups every imported Skill chapter as one movable unit', () => {
    const result = groupCourseChapters(chapters, composition);

    expect(result.isConsistent).toBe(true);
    expect(result.groups.map((group) => group.chapterIds)).toEqual([
      ['manual-1'], ['a-1', 'a-2'], ['manual-2'],
    ]);
    expect(result.groupByChapterId.get('a-2')).toMatchObject({
      sourceSkillId: 'skill-a', sourceSkillTitle: 'Skill A',
    });
  });

  it('moves a complete Skill block across manual chapters and never changes its inner order', () => {
    const result = groupCourseChapters(chapters, composition);

    expect(moveCourseChapterGroup(result.groups, 1, 1)).toEqual([
      'manual-1', 'manual-2', 'a-1', 'a-2',
    ]);
  });

  it('disables reorder controls when Skill metadata references missing chapters', () => {
    const result = groupCourseChapters(chapters, {
      ...composition,
      imports: [{ ...composition.imports[0], targetSectionKeys: ['section:a-1', 'section:missing'] }],
    });

    expect(result.isConsistent).toBe(false);
    expect(moveCourseChapterGroup(result.groups, 1, 1)).toBeNull();
  });
});
