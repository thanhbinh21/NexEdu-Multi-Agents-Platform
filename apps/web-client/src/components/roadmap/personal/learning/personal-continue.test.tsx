import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PersonalRoadmapView } from '@lms/types';
import { PersonalContinue } from './personal-continue';

const view = (summary: Partial<PersonalRoadmapView['summary']> = {}) => ({
  id: 'plan', title: 'Lộ trình cá nhân', status: 'ACTIVE',
  document: { placements: [], privateItems: [], choiceSets: [], groups: [] },
  progress: { selectedChoices: {}, skippedPlacementIds: [] }, resolutions: [],
  summary: { requiredTotal: 2, requiredCompleted: 2, recommendedTotal: 2, recommendedCompleted: 0,
    optionalTotal: 0, optionalCompleted: 0, unresolvedRequiredChoices: [], percent: 100, ...summary },
}) as unknown as PersonalRoadmapView;

describe('personal learning progress', () => {
  it('labels the required percentage separately from recommended and optional completion', () => {
    const html = renderToStaticMarkup(<PersonalContinue view={view()} />);
    expect(html).toContain('2/2 mục bắt buộc (100%)');
    expect(html).toContain('Khuyến nghị: 0/2');
    expect(html).not.toContain('2/4 mục học (100%)');
    expect(html).not.toContain('Đã hoàn thành toàn bộ lộ trình');
  });

  it('does not invent a percentage or whole-plan completion while a required choice is unresolved', () => {
    const html = renderToStaticMarkup(<PersonalContinue view={view({ recommendedTotal: 0, percent: null, unresolvedRequiredChoices: ['track'] })} />);
    expect(html).not.toContain('aria-valuenow');
    expect(html).not.toContain('Đã hoàn thành toàn bộ lộ trình');
    expect(html).toContain('Chọn tuyến học');
  });
  it('shows full completion while keeping the saved completed item available to revisit', () => {
    const completedView = view({
      requiredTotal: 1,
      requiredCompleted: 1,
      recommendedTotal: 0,
      recommendedCompleted: 0,
      percent: 100,
    });
    completedView.document.placements = [{
      id: 'placement-1',
      ref: { kind: 'CANONICAL', itemId: 'item-1' },
      groupId: 'group-1',
      order: 0,
      importance: 'REQUIRED',
      context: 'Saved completed lesson',
    }];
    completedView.progress.cursorPlacementId = 'placement-1';
    completedView.progress.statuses = { 'placement-1': 'COMPLETED' };

    const html = renderToStaticMarkup(<PersonalContinue view={completedView} />);
    expect(html).toContain('\u0110\u00e3 ho\u00e0n th\u00e0nh to\u00e0n b\u1ed9 l\u1ed9 tr\u00ecnh');
    expect(html).toContain('/my-roadmaps/plan/items/placement-1');
  });

  it('does not claim whole-plan completion for an optional-only plan', () => {
    const html = renderToStaticMarkup(<PersonalContinue view={view({
      requiredTotal: 0,
      requiredCompleted: 0,
      recommendedTotal: 0,
      recommendedCompleted: 0,
      optionalTotal: 1,
      optionalCompleted: 1,
      percent: null,
    })} />);
    expect(html).not.toContain('\u0110\u00e3 ho\u00e0n th\u00e0nh to\u00e0n b\u1ed9 l\u1ed9 tr\u00ecnh');
  });
});
