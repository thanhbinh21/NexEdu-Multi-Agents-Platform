import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapDetailView } from '@lms/types';
import { RoadmapJourney } from './roadmap-journey';

const { useRequiredLearner } = vi.hoisted(() => ({ useRequiredLearner: vi.fn() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/actions/roadmap', () => ({ getRoadmapItem: vi.fn() }));
vi.mock('./learner/roadmap-learner-provider', () => ({
  progressLabels: { NOT_STARTED: 'Chưa bắt đầu', LEARNING: 'Đang học', REVIEWED: 'Đã ôn', COMPLETED: 'Đã hoàn thành' },
  RoadmapLearnerProvider: ({ children }: { children: unknown }) => children,
  useRequiredLearner,
}));
vi.mock('./learner/learner-recovery', () => ({ LearnerRecovery: () => null }));

describe('public roadmap choices', () => {
  it('explains an unpublished required branch and blocks following without a real choice', () => {
    useRequiredLearner.mockReturnValue({
      progress: {
        roadmapId: 'roadmap.frontend', revision: 1, statuses: { 'html-basics': 'COMPLETED' },
        cursorItemId: 'html-basics', choices: {}, skippedPlacementIds: [], notes: {},
        evidenceType: 'SELF_REPORTED', affectsMastery: false,
      },
      phase: 'ready', busy: false, pendingEdit: null, drafts: new Map(), markDirty: vi.fn(),
    });
    const view = {
      roadmap: {
        id: 'roadmap.frontend',
        slug: 'frontend',
        title: 'Frontend',
        kind: 'ROLE_BASED',
        status: 'PREVIEW',
        groups: [{ id: 'common', title: 'Kiến thức chung', order: 0 }],
        branches: [],
        choiceSets: [{ id: 'framework-track', title: 'Chọn hướng framework', required: true, candidates: [] }],
        placements: [{ id: 'p-common', itemId: 'html-basics', groupId: 'common', order: 0, importance: 'REQUIRED', context: 'Common core' }],
        relations: [],
      },
      items: [{ id: 'html-basics', title: 'HTML cơ bản', summary: 'Nội dung chung.' }],
    } as unknown as RoadmapDetailView;
    const html = renderToStaticMarkup(<RoadmapJourney view={view} />);

    expect(html).toContain('Nhánh đang chuẩn bị/chưa công bố');
    expect(html).toContain('Bạn vẫn có thể đọc phần kiến thức chung');
    expect(html).toContain('HTML cơ bản');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*?Chọn theo học/);
    expect(html).not.toContain('Bản xem trước');
    expect(html).not.toContain('<progress');
    expect(html).not.toContain('Đã áp dụng toàn bộ lộ trình');
    expect(html).toContain('href="/ai?contextKind=PUBLIC_ROADMAP&amp;id=roadmap.frontend&amp;returnTo=%2Froadmaps%2Ffrontend"');
    expect(html).toContain('Hỏi AI về lộ trình');
  });

  it('hides PREVIEW labels from public branch choices', () => {
    useRequiredLearner.mockReturnValue({
      progress: null,
      phase: 'ready', busy: false, pendingEdit: null, drafts: new Map(), markDirty: vi.fn(),
    });
    const view = {
      roadmap: {
        id: 'roadmap.frontend', slug: 'frontend', title: 'Frontend', kind: 'ROLE_BASED', status: 'PREVIEW',
        groups: [{ id: 'common', title: 'Kiến thức chung', order: 0 }],
        branches: [
          { id: 'frontend.react', title: 'React', status: 'PREVIEW', scope: { inScope: ['React'], entryAssumptions: [] } },
          { id: 'frontend.vue', title: 'Vue', status: 'SUPPORTED', scope: { inScope: ['Vue'], entryAssumptions: [] } },
        ],
        choiceSets: [{
          id: 'framework-track', title: 'Chọn hướng framework', required: true,
          candidates: [
            { id: 'frontend.react', kind: 'BRANCH', branchId: 'frontend.react' },
            { id: 'frontend.vue', kind: 'BRANCH', branchId: 'frontend.vue' },
          ],
        }],
        placements: [{ id: 'p-common', itemId: 'html-basics', groupId: 'common', order: 0, importance: 'REQUIRED', context: 'Common core' }],
        relations: [],
      },
      items: [{ id: 'html-basics', title: 'HTML cơ bản', summary: 'Nội dung chung.' }],
    } as unknown as RoadmapDetailView;

    const html = renderToStaticMarkup(<RoadmapJourney view={view} />);

    expect(html).not.toContain('Bản xem trước');
    expect(html).toContain('React');
    expect(html).toContain('Vue');
    const skillHtml = renderToStaticMarkup(<RoadmapJourney view={{ ...view,
      roadmap: { ...view.roadmap, kind: 'SKILL_BASED' },
    } as unknown as RoadmapDetailView} />);
    expect(skillHtml).toContain('href="/ai?contextKind=SKILL_ROADMAP&amp;id=roadmap.frontend&amp;returnTo=%2Froadmaps%2Ffrontend"');
  });
});
