import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PersonalRoadmapView } from '@lms/types';
import { PersonalRoadmapContinueContent } from './personal-roadmap-continue';

const plan = (overrides: Partial<PersonalRoadmapView> = {}) => ({
  id: 'plan-1',
  title: 'Backend theo nhịp riêng',
  status: 'ACTIVE',
  revision: 1,
  sourceRoadmapId: null,
  document: { groups: [], placements: [], privateItems: [], choiceSets: [{ id: 'track', title: 'Nhánh', required: true, candidates: [] }] },
  createdAt: '2026-10-14T10:00:00Z',
  updatedAt: '2026-10-14T10:00:00Z',
  archivedAt: null,
  progress: { selectedChoices: {}, skippedPlacementIds: [] },
  summary: {
    requiredTotal: 1,
    requiredCompleted: 0,
    recommendedTotal: 0,
    recommendedCompleted: 0,
    optionalTotal: 0,
    optionalCompleted: 0,
    skippedRequired: 0,
    unavailableRequired: 0,
    unresolvedRequiredChoices: ['track'],
    percent: null,
  },
  warnings: [],
  resolutions: [],
  ...overrides,
}) as unknown as PersonalRoadmapView;

describe('learner dashboard personal roadmaps', () => {
  it('distinguishes loading from an empty list', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapContinueContent plans={[]} loading />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Đang tải lộ trình cá nhân');
    expect(html).not.toContain('Chưa có lộ trình cá nhân đang học');
  });

  it('shows saved plans without a next placement and explains unresolved progress', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapContinueContent plans={[plan()]} />);
    expect(html).toContain('Chọn nhánh học để xem tiến độ.');
    expect(html).toContain('Chọn nhánh hoặc chủ đề');
    expect(html).toContain('href="/my-roadmaps/plan-1"');
    expect(html).not.toContain('0%');
  });

  it('keeps partial successes visible and avoids claiming the list is empty', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapContinueContent plans={[plan()]} partialFailure />);
    expect(html).toContain('Một số lộ trình chưa tải được');
    expect(html).toContain('Backend theo nhịp riêng');
    expect(html).toContain('Tải lại');

    const noDetails = renderToStaticMarkup(<PersonalRoadmapContinueContent plans={[]} partialFailure />);
    expect(noDetails).not.toContain('Chưa có lộ trình cá nhân đang học');
    expect(noDetails).toContain('Chưa thể xác nhận các lộ trình đã lưu');
  });

  it('shows the empty state only after a successful empty response', () => {
    const html = renderToStaticMarkup(<PersonalRoadmapContinueContent plans={[]} />);
    expect(html).toContain('Chưa có lộ trình cá nhân đang học');
    expect(html).toContain('href="/my-roadmaps/new"');
  });
});
