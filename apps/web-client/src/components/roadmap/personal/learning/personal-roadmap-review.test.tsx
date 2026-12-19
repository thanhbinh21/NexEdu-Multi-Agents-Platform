import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PersonalRoadmapView, RoadmapItem } from '@lms/types';

vi.mock('@/components/ui/soft-select', () => ({
  SoftSelect: ({ options }: { options: Array<{ value: string; label: string }> }) => (
    <div>{options.map(option => <span key={option.value} data-value={option.value}>{option.label}</span>)}</div>
  ),
}));

import { PersonalRoadmapReview } from './personal-roadmap-review';

const view = {
  id: 'plan', document: { groups: [{ id: 'stage', title: 'Stage', order: 0 }],
    placements: [{ id: 'canonical.a', ref: { kind: 'CANONICAL', itemId: 'a' }, groupId: 'stage', order: 0, context: 'A' }],
    choiceSets: [], privateItems: [],
  }, progress: { statuses: { 'canonical.a': 'LEARNING' }, selectedChoices: {}, cursorPlacementId: 'canonical.a', progressRevision: 2 },
  resolutions: [{ itemId: 'a', state: 'AVAILABLE' }],
} as unknown as PersonalRoadmapView;
const item = { id: 'a', title: 'Original Item', provenance: { topic: 'Original topic' },
  content: { coreIdeas: [{ id: 'idea', title: 'Original idea', explanation: 'Canonical explanation' }],
    reviewQuestions: [{ id: 'q', prompt: 'Canonical prompt', answer: 'Canonical answer', explanation: 'Canonical rationale' }],
    examples: [{ title: 'Canonical example', explanation: 'Original example', code: 'const x = 1;', expectedResult: '1' }],
  },
} as unknown as RoadmapItem;

describe('read-only personal review', () => {
  it('lists nested review stages in the same parent-first order as learning', () => {
    const nested = { ...view, document: { ...view.document, groups: [
      { id: 'child', title: 'Child', order: 0, parentId: 'parent' },
      { id: 'parent', title: 'Parent', order: 0 },
      { id: 'root', title: 'Other root', order: 1 },
    ] } } as unknown as PersonalRoadmapView;
    const html = renderToStaticMarkup(<PersonalRoadmapReview view={nested} items={[item]} mode="questions" />);
    expect(html.indexOf('data-value="stage:parent"')).toBeLessThan(html.indexOf('data-value="stage:child"'));
    expect(html.indexOf('data-value="stage:child"')).toBeLessThan(html.indexOf('data-value="stage:root"'));
  });

  it('explains that self-review is not stored as learning evidence', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapReview view={view} items={[item]} mode="questions" />);
    expect(html).toContain('không lưu lượt tự ôn hay đánh giá năng lực');
  });

  it('keeps the canonical answer hidden initially with its exact Item Reader provenance', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapReview view={view} items={[item]} mode="questions" />);
    expect(html).toContain('Canonical prompt');
    expect(html).toContain('Mở đáp án');
    expect(html).not.toContain('Canonical answer');
    expect(html).toContain('/my-roadmaps/plan/items/canonical.a');
  });
  it('offers individual, question navigation, and non-repeating random question modes', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapReview view={view} items={[item]} mode="questions" />);
    expect(html).toContain('Từng câu');
    expect(html).toContain('Tất cả');
    expect(html).toContain('Ngẫu nhiên');
  });
  it('reuses canonical ideas and examples without synthesizing content', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapReview view={view} items={[item]} mode="knowledge" />);
    expect(html).toContain('Canonical explanation');
    expect(html).toContain('Canonical example');
    expect(html).toContain('const x = 1;');
  });
  it.each(['questions', 'knowledge'] as const)('does not declare %s empty while scoped content is still loading', mode => {
    const empty = { ...item, content: { ...item.content, coreIdeas: [], examples: [], reviewQuestions: [] } };
    const html = renderToStaticMarkup(<PersonalRoadmapReview view={view} items={[empty]} mode={mode} contentLoading />);
    expect(html).toContain('Đang tải Item trong phạm vi ôn tập');
    expect(html).not.toContain('Chưa có câu hỏi');
    expect(html).not.toContain('Chưa có kiến thức');
  });
});
