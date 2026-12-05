import { describe, expect, it } from 'vitest';
import { matchPracticeSource } from './creator-practice-source.js';

function version(id: string, stableKey = 'lesson:stable', status = 'PUBLISHED') {
  return {
    id, courseId: 'content-1', status,
    creatorContentDocument: {
      title: 'A lesson', description: 'An example lesson.', priceVnd: 0,
      lesson: { stableLessonKey: stableKey, title: 'A lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Reading.' } },
      attachments: [], practice: [{ key: 'practice:one', title: 'An exercise', prompt: 'Explain the result.', successCriteria: ['Explain clearly.'], starterMaterials: [], order: 0 }],
    },
    sections: [{ lessons: [{ id: `${id}-lesson`, stableLessonKey: stableKey }] }],
  } as any;
}

describe('published Creator practice source', () => {
  it('matches the latest published practice to an older enrollment without replacing its lesson', () => {
    const pinned = version('v1', 'lesson:stable', 'RETIRED');
    const latest = version('v3');
    expect(matchPracticeSource(pinned, latest)).toMatchObject({ courseVersionId: 'v3', lessonVersionId: 'v3-lesson' });
    expect(pinned.sections[0].lessons[0].id).toBe('v1-lesson');
  });

  it('rejects drafts, another Content and a different stable lesson', () => {
    const pinned = version('v1');
    expect(matchPracticeSource(pinned, version('v2', 'lesson:stable', 'DRAFT'))).toBeNull();
    expect(matchPracticeSource(pinned, { ...version('v2'), courseId: 'other-content' })).toBeNull();
    expect(matchPracticeSource(pinned, version('v2', 'lesson:other'))).toBeNull();
  });
});
