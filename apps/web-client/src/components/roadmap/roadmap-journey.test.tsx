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

describe('public roadmap journey', () => {
  it('renders standalone roadmap without branch choices and links to AI and follow flow', () => {
    useRequiredLearner.mockReturnValue({
      progress: {
        roadmapId: 'roadmap.frontend-react', revision: 1, statuses: { 'html-basics': 'COMPLETED' },
        cursorItemId: 'html-basics', choices: {}, skippedPlacementIds: [], notes: {},
        evidenceType: 'SELF_REPORTED', affectsMastery: false,
      },
      phase: 'ready', busy: false, pendingEdit: null, drafts: new Map(), markDirty: vi.fn(),
    });
    const view = {
      roadmap: {
        id: 'roadmap.frontend-react',
        slug: 'frontend-react',
        title: 'Lập trình Frontend — React & Next.js',
        kind: 'ROLE_BASED',
        status: 'PREVIEW',
        groups: [{ id: 'common', title: 'Kiến thức chung', order: 0 }],
        branches: [],
        choiceSets: [],
        placements: [{ id: 'p-common', itemId: 'html-basics', groupId: 'common', order: 0, importance: 'REQUIRED', context: 'Common core' }],
        relations: [],
      },
      items: [{ id: 'html-basics', title: 'HTML cơ bản', summary: 'Nội dung chung.' }],
    } as unknown as RoadmapDetailView;
    const html = renderToStaticMarkup(<RoadmapJourney view={view} />);

    expect(html).toContain('HTML cơ bản');
    expect(html).toContain('href="/my-roadmaps/new?source=roadmap.frontend-react"');
    expect(html).not.toContain('Bản xem trước');
    expect(html).not.toContain('<progress');
    expect(html).not.toContain('Đã áp dụng toàn bộ lộ trình');
    expect(html).toContain('href="/ai?contextKind=PUBLIC_ROADMAP&amp;id=roadmap.frontend-react&amp;returnTo=%2Froadmaps%2Ffrontend-react"');
    expect(html).toContain('Hỏi AI về lộ trình');

    const skillHtml = renderToStaticMarkup(<RoadmapJourney view={{ ...view,
      roadmap: { ...view.roadmap, kind: 'SKILL_BASED' },
    } as unknown as RoadmapDetailView} />);
    expect(skillHtml).toContain('href="/ai?contextKind=SKILL_ROADMAP&amp;id=roadmap.frontend-react&amp;returnTo=%2Froadmaps%2Ffrontend-react"');
  });
});
