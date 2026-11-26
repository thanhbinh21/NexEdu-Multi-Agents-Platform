import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapProgressView, RoadmapResumeEntry } from '@lms/types';
import { RoadmapContinueLearningContent } from './roadmap-continue-learning';

vi.mock('@/lib/redux/hooks', () => ({ useAppSelector: () => undefined }));

const entry: RoadmapResumeEntry = {
  roadmapId: 'roadmap.backend',
  slug: 'backend',
  title: 'Backend',
  updatedAt: '2026-10-14T10:00:00Z',
  cursorItemId: 'http-api',
  nextItemId: 'sql',
  choices: { track: 'java' },
  summary: {
    requiredTotal: 10,
    requiredCompleted: 0,
    recommendedTotal: 2,
    recommendedCompleted: 0,
    optionalTotal: 1,
    optionalCompleted: 0,
    unresolvedRequiredChoices: [],
    percent: 0,
  },
};

const progress = (statuses: RoadmapProgressView['statuses']): RoadmapProgressView => ({
  roadmapId: entry.roadmapId,
  revision: 1,
  statuses,
  cursorItemId: entry.cursorItemId,
  choices: entry.choices,
  skippedPlacementIds: [],
  notes: {},
  evidenceType: 'SELF_REPORTED',
  affectsMastery: false,
});

describe('learner dashboard roadmap continuation', () => {
  it('renders recent cursor anchor without progress percentage pressure', () => {
    const html = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[entry]} progressByRoadmap={{ [entry.roadmapId]: progress({}) }} />);

    expect(html).toContain('Vị trí đọc gần nhất');
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toContain('%');
    expect(html).toContain('item=http-api');
    expect(html).toContain('choice.track=java');
  });

  it('keeps cursor anchor and omits percentage bars even when statuses exist', () => {
    const html = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[entry]} progressByRoadmap={{ [entry.roadmapId]: progress({ 'http-api': 'LEARNING' }) }} />);

    expect(html).toContain('Vị trí đọc gần nhất');
    expect(html).toContain('Tiếp tục đọc');
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toContain('0%');
    expect(html).toContain('item=http-api');
  });

  it('links to roadmap without branch-percent nagging when choices are unresolved', () => {
    const unresolved = { ...entry, cursorItemId: null, nextItemId: null, summary: { ...entry.summary, requiredCompleted: 2, percent: null, unresolvedRequiredChoices: ['track'] } };
    const html = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[unresolved]} progressByRoadmap={{ [entry.roadmapId]: progress({ sql: 'COMPLETED' }) }} />);

    expect(html).toContain('Đã xem gần đây');
    expect(html).toContain('Xem lộ trình');
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toContain('2/10');
  });

  it('offers roadmap discovery when history is empty and retry when history fails', () => {
    const emptyHtml = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[]} progressByRoadmap={{}} />);
    const failedHtml = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[]} progressByRoadmap={{}} failed />);

    expect(emptyHtml).toContain('href="/roadmaps"');
    expect(failedHtml).toContain('role="alert"');
    expect(failedHtml).toContain('Tải lại lịch sử');
  });
});
