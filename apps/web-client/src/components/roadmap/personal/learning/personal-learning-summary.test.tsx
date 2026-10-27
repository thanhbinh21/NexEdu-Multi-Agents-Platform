import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PersonalRoadmapView } from '@lms/types';
import { PersonalRoadmapWarnings, PersonalStageProgress } from './personal-learning-summary';

const view = {
  document: {
    groups: [{ id: 'first', title: 'First stage', order: 1 }, { id: 'second', title: 'Second stage', order: 0 }],
    placements: [
      { id: 'canonical.done', ref: { kind: 'CANONICAL', itemId: 'done' }, groupId: 'first', order: 0, context: 'Done' },
      { id: 'canonical.hidden', ref: { kind: 'CANONICAL', itemId: 'hidden' }, groupId: 'first', order: 1, context: 'Hidden', choiceMembership: { choiceSetId: 'choice', candidateId: 'no' } },
      { id: 'canonical.next', ref: { kind: 'CANONICAL', itemId: 'next' }, groupId: 'second', order: 2, context: 'Next', choiceMembership: { choiceSetId: 'choice', candidateId: 'yes' } },
      { id: 'private.unsupported', ref: { kind: 'PRIVATE', privateItemId: 'unsupported' }, groupId: 'second', order: 3, context: 'Unsupported' },
    ],
    choiceSets: [{ id: 'choice', candidates: [{ id: 'yes', kind: 'ITEM', placementId: 'canonical.next' }, { id: 'no', kind: 'ITEM', placementId: 'canonical.hidden' }] }],
    privateItems: [{ id: 'unsupported', title: 'Unsupported', purpose: 'UNSUPPORTED_SKILL' }],
  },
  progress: { statuses: { 'canonical.done': 'COMPLETED', 'canonical.hidden': 'COMPLETED', 'private.unsupported': 'COMPLETED' }, selectedChoices: { choice: 'yes' }, skippedPlacementIds: ['canonical.next'] },
} as unknown as PersonalRoadmapView;

describe('personal learning summaries', () => {
  it('shows stage counts in personalized order using selected learning Items without counting skips or unsupported nodes', () => {
    const before = JSON.stringify(view);
    const html = renderToStaticMarkup(<PersonalStageProgress view={view} />);
    expect(html.indexOf('Second stage')).toBeLessThan(html.indexOf('First stage'));
    expect(html).toContain('0/1 mục đã học');
    expect(html).toContain('1/1 mục đã học');
    expect(html).toContain('tuyến đã chọn');
    expect(html).toContain('Tiến độ tự báo cáo');
    expect(JSON.stringify(view)).toBe(before);
  });

  it('explains missing prerequisites and reverse order with Item titles while keeping learning available', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapWarnings document={view.document} warnings={[
      { reason: 'MISSING_PREREQUISITE', placementId: 'canonical.next', relatedId: 'foundation' },
      { reason: 'RELATION_REVERSES_ORDER', placementId: 'canonical.next', relatedId: 'canonical.done' },
    ]} items={[{ id: 'next', title: 'Next topic' }, { id: 'foundation', title: 'Foundation topic' }, { id: 'done', title: 'Done topic' }]} />);
    expect(html).toContain('Thiếu nền tảng trong lộ trình');
    expect(html).toContain('Foundation topic');
    expect(html).toContain('Next topic');
    expect(html).toContain('Thứ tự hiện tại ngược với quan hệ gợi ý');
    expect(html).toContain('Cảnh báo không chặn thứ tự học bạn chọn');
    expect(renderToStaticMarkup(<PersonalRoadmapWarnings document={view.document} warnings={[]} items={[]} />)).toBe('');
  });
});
