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
  choices: {},
  summary: {
    requiredTotal: 10,
    requiredCompleted: 2,
    recommendedTotal: 2,
    recommendedCompleted: 1,
    optionalTotal: 0,
    optionalCompleted: 0,
    unresolvedRequiredChoices: [],
    percent: 25,
  },
};

const progress = (statuses: RoadmapProgressView['statuses']): RoadmapProgressView => ({
  roadmapId: entry.roadmapId,
  revision: 1,
  statuses,
  cursorItemId: entry.cursorItemId,
  choices: {},
  skippedPlacementIds: [],
  notes: {},
  evidenceType: 'SELF_REPORTED',
  affectsMastery: false,
});

describe('learner dashboard roadmap continuation', () => {
  it('renders recent cursor anchor and real completion progress without choice params', () => {
    const html = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[entry]} progressByRoadmap={{ [entry.roadmapId]: progress({}) }} />);

    expect(html).toContain('Vị trí đọc gần nhất');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('3/12');
    expect(html).toContain('25%');
    expect(html).toContain('item=http-api');
    expect(html).not.toContain('choice.');
  });

  it('keeps cursor anchor and shows progress when statuses exist', () => {
    const html = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[entry]} progressByRoadmap={{ [entry.roadmapId]: progress({ 'http-api': 'LEARNING' }) }} />);

    expect(html).toContain('Vị trí đọc gần nhất');
    expect(html).toContain('Tiếp tục đọc');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('item=http-api');
  });

  it('renders recently viewed state when no cursor item is saved', () => {
    const viewedOnly = { ...entry, cursorItemId: null, nextItemId: null };
    const html = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[viewedOnly]} progressByRoadmap={{ [entry.roadmapId]: progress({ sql: 'COMPLETED' }) }} />);

    expect(html).toContain('Đã xem gần đây');
    expect(html).toContain('Xem lộ trình');
  });

  it('offers roadmap discovery when history is empty and retry when history fails', () => {
    const emptyHtml = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[]} progressByRoadmap={{}} />);
    const failedHtml = renderToStaticMarkup(<RoadmapContinueLearningContent entries={[]} progressByRoadmap={{}} failed />);

    expect(emptyHtml).toContain('href="/roadmaps"');
    expect(failedHtml).toContain('role="alert"');
    expect(failedHtml).toContain('Tải lại lịch sử');
  });
});
