import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as intelligence from './personal-roadmap-intelligence';

type RecentEntry = { id: string; title: string; status: 'ACTIVE'; createdAt: string };
type RecentContentProps = { entries: RecentEntry[]; loading?: boolean; failed?: boolean; onRetry?: () => void };

const recentContent = (intelligence as unknown as { PersonalCareerRecentRoadmapsContent?: (props: RecentContentProps) => React.ReactNode })
  .PersonalCareerRecentRoadmapsContent;

describe('CV/JD recent roadmap sidebar', () => {
  it('shows saved owner links and creation dates without source text', () => {
    expect(recentContent).toBeTypeOf('function');
    const html = renderToStaticMarkup(recentContent!({ entries: [
      { id: 'plan-1', title: 'Roadmap — Backend — CV/JD — 05/12/2026', status: 'ACTIVE', createdAt: '2026-12-05T09:30:00.000Z' },
    ] }) as React.ReactElement);

    expect(html).toContain('Lộ trình gần đây');
    expect(html).toContain('href="/my-roadmaps/plan-1"');
    expect(html).toContain('Roadmap — Backend — CV/JD — 05/12/2026');
    expect(html).toContain('Ngày tạo');
    expect(html).not.toContain('sourceText');
  });

  it('distinguishes loading, empty, and retryable failure states', () => {
    expect(renderToStaticMarkup(recentContent!({ entries: [], loading: true }) as React.ReactElement)).toContain('role="status"');
    expect(renderToStaticMarkup(recentContent!({ entries: [] }) as React.ReactElement)).toContain('Chưa có My Roadmap từ CV/JD');
    const failed = renderToStaticMarkup(recentContent!({ entries: [], failed: true }) as React.ReactElement);
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('Thử lại');
  });
});
