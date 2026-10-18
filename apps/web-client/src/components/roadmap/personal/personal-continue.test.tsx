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
});
