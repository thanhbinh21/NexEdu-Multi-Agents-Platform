import { describe, expect, it } from 'vitest';
import { compareSubmissionSnapshots } from './creator-submission-snapshot';

describe('frozen editorial comparison', () => {
  it('does not hide a changed assessment identity inside the completion policy', () => {
    expect(compareSubmissionSnapshots({ completionPolicy: { assessments: [{ id: 'assessment-a' }] } }, { completionPolicy: { assessments: [{ id: 'assessment-b' }] } }).map(change => change.field)).toEqual(['completionPolicy']);
  });
  it('compares submitted metadata and lesson bodies rather than the mutable Course', () => {
    const live = { title: 'Live', price: '0', sections: [{ id: 'old-section', sourceChapterId: 'chapter', title: 'Intro', order: 0, lessons: [{ id: 'old-lesson', sourceLessonId: 'lesson', title: 'Read', content: 'Old text', order: 0 }] }] };
    const frozen = { ...live, title: 'Reviewed', price: '100', sections: [{ ...live.sections[0], id: 'new-section', lessons: [{ ...live.sections[0].lessons[0], id: 'new-lesson', content: 'Reviewed text' }] }] };
    const changes = compareSubmissionSnapshots(live, frozen);
    expect(changes.map(change => change.field)).toEqual(['title', 'price', 'sections']);
    expect(changes.find(change => change.field === 'sections')?.after).toContain('Reviewed text');
  });

  it('ignores generated version IDs while retaining semantic resource and caption changes', () => {
    const live = { title: 'Same', sections: [{ id: 'v1-section', sourceChapterId: 'chapter', lessons: [{ id: 'v1-lesson', sourceLessonId: 'lesson', content: 'Same' }] }], creatorContent: { resources: [{ key: 'file', title: 'One' }] } };
    const same = { ...live, sections: [{ ...live.sections[0], id: 'v2-section', lessons: [{ ...live.sections[0].lessons[0], id: 'v2-lesson' }] }] };
    expect(compareSubmissionSnapshots(live, same)).toEqual([]);
    expect(compareSubmissionSnapshots(live, { ...same, creatorContent: { resources: [{ key: 'file', title: 'Two' }] } }).map(change => change.field)).toEqual(['creatorContent']);
  });
});
