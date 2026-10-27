import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapProgressView, RoadmapResumeEntry } from '@lms/types';
import { RoadmapContinue, RoadmapContinueContent } from './roadmap-continue';

vi.mock('@/lib/redux/hooks', () => ({ useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: { user: { id: 'learner', role: 'STUDENT' }, isLoading: false } }) }));

const entry: RoadmapResumeEntry = {
  roadmapId: 'roadmap.backend', slug: 'backend', title: 'Backend', updatedAt: '2026-10-14T10:00:00Z',
  cursorItemId: 'http-api', nextItemId: 'sql', choices: { track: 'java' },
  summary: { requiredTotal: 10, requiredCompleted: 0, recommendedTotal: 2, recommendedCompleted: 0,
    optionalTotal: 1, optionalCompleted: 0, unresolvedRequiredChoices: [], percent: 0 },
};
const progress = (statuses: RoadmapProgressView['statuses']): RoadmapProgressView => ({
  roadmapId: entry.roadmapId, revision: 1, statuses, cursorItemId: entry.cursorItemId, choices: entry.choices,
  skippedPlacementIds: [], notes: {}, evidenceType: 'SELF_REPORTED', affectsMastery: false,
});

describe('homepage roadmap continuation', () => {
  it('keeps SSR stable even when the client store already has an authenticated learner', () => {
    expect(renderToStaticMarkup(<RoadmapContinue />)).toBe('');
  });
  it('keeps a viewed roadmap distinct from learning and resumes its viewed cursor', () => {
    const html = renderToStaticMarkup(<RoadmapContinueContent entries={[entry]} progressByRoadmap={{ [entry.roadmapId]: progress({}) }} />);
    expect(html).toContain('Đã xem gần đây');
    expect(html).not.toContain('Đang học');
    expect(html).not.toContain('role="progressbar"');
    expect(html).toContain('item=http-api');
    expect(html).toContain('choice.track=java');
    expect(html).not.toContain('item=sql');
  });

  it('shows real zero completion when an Item is being learned, preserving the saved cursor action', () => {
    const html = renderToStaticMarkup(<RoadmapContinueContent entries={[entry]} progressByRoadmap={{ [entry.roadmapId]: progress({ 'http-api': 'LEARNING' }) }} />);
    expect(html).toContain('Đang học');
    expect(html).toContain('aria-valuenow="0"');
    expect(html).toContain('item=sql');
    expect(html).toContain('item=http-api');
  });

  it('does not invent an overall percentage while a required branch is unresolved', () => {
    const unresolved = { ...entry, summary: { ...entry.summary, requiredCompleted: 2, percent: null, unresolvedRequiredChoices: ['track'] } };
    const html = renderToStaticMarkup(<RoadmapContinueContent entries={[unresolved]} progressByRoadmap={{ [entry.roadmapId]: progress({ sql: 'COMPLETED' }) }} />);
    expect(html).toContain('2/10');
    expect(html).toContain('Chưa chọn đủ nhánh');
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toContain('20%');
  });

  it('bounds the homepage to the two most recent roadmaps and provides access to all history', () => {
    const old = { ...entry, roadmapId: 'old', slug: 'old', title: 'Older roadmap', updatedAt: '2026-10-10T10:00:00Z' };
    const recent = { ...entry, roadmapId: 'recent', slug: 'java', title: 'Java', updatedAt: '2026-10-15T10:00:00Z' };
    const html = renderToStaticMarkup(<RoadmapContinueContent entries={[old, entry, recent]} progressByRoadmap={{}} />);
    expect(html).not.toContain('Older roadmap');
    expect(html.indexOf('Java')).toBeLessThan(html.indexOf('Backend'));
    expect(html).toContain('Xem tất cả');
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('Tiến độ chưa tải được');
    expect(html).not.toContain('Đã xem gần đây');
  });

  it('offers discovery without learning claims when history is empty', () => {
    const html = renderToStaticMarkup(<RoadmapContinueContent entries={[]} progressByRoadmap={{}} />);
    expect(html).toContain('Khám phá lộ trình');
    expect(html).not.toContain('Đang học');
    expect(html).not.toContain('role="progressbar"');
  });
});
