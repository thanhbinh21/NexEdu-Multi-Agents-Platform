import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/layout/AppShell';
import { PublicPageShell } from './public-page';
import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';

const testState = vi.hoisted(() => ({
  mounted: false,
  auth: {
    isAuthenticated: false,
    isLoading: false,
    user: null as null | { id: string; name: string; email: string; role: string; avatar: null },
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/courses',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/lib/redux/hooks', () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: testState.auth }),
}));
vi.mock('@/app/actions/auth', () => ({ logoutAction: vi.fn() }));
vi.mock('@/hooks/use-hydrated', () => ({ useHydrated: () => testState.mounted }));
vi.mock('@/components/dashboard/dashboard-nav', () => ({
  DashboardNav: () => React.createElement('aside', null, 'Business navigation'),
}));
vi.mock('./notification-bell', () => ({ NotificationBell: () => null }));

beforeEach(() => {
  testState.mounted = false;
  testState.auth = { isAuthenticated: false, isLoading: false, user: null };
});

describe('SharedNavbar global presentation', () => {
  it('uses the homepage header in public and constrained shells', () => {
    const defaultHtml = renderToStaticMarkup(
      React.createElement(AppShell, null, React.createElement('div', null, 'Default')),
    );
    expect(defaultHtml).toContain('NexEdu AI');
    expect(defaultHtml).not.toContain('Trợ lý AI');
    expect(defaultHtml).toContain('max-w-[1400px]');
    expect(defaultHtml).toContain('Học kiến thức nền miễn phí theo lộ trình của NEXEDU.');
    expect(defaultHtml).toContain('Khám phá &amp; Chuyên sâu');

    const aiHtml = renderToStaticMarkup(
      React.createElement(
        AppShell,
        {
          constrainedViewport: true,
          withFooter: false,
          publicPresentation: 'discovery',
        },
        React.createElement('div', null, 'AI Workspace'),
      ),
    );
    expect(aiHtml).toContain('NexEdu AI');
    expect(aiHtml).not.toContain('Trợ lý AI');
    expect(aiHtml).toContain('max-w-[1400px]');
    expect(aiHtml).toContain('h-dvh max-h-dvh');
    expect(aiHtml).not.toContain('<footer');
  });

  it('uses the homepage header unchanged in public and learner shells', () => {
    testState.mounted = true;
    testState.auth = {
      isAuthenticated: true,
      isLoading: false,
      user: { id: 'student-1', name: 'Learner', email: 'learner@example.test', role: 'STUDENT', avatar: null },
    };

    const publicHtml = renderToStaticMarkup(
      React.createElement(PublicPageShell, null, React.createElement('div', null, 'Public')),
    );
    const learnerHtml = renderToStaticMarkup(
      React.createElement(LearnerWorkspaceShell, null, React.createElement('div', null, 'Learner')),
    );
    const publicHeader = publicHtml.match(/<header[\s\S]*?<\/header>/)?.[0];
    const learnerHeader = learnerHtml.match(/<header[\s\S]*?<\/header>/)?.[0];

    expect(learnerHeader).toBe(publicHeader);
    expect(publicHeader).toContain('NexEdu AI');
    expect(publicHeader).toContain('Không gian học tập');
    expect(learnerHeader).toMatch(/<a(?=[^>]*href="\/dashboard")(?=[^>]*aria-current="page")/);
    expect(publicHeader).toContain('href="/roadmaps"');
    expect(publicHeader).toContain('href="/creator-paths"');
    expect(publicHeader).toContain('href="/creators"');
    expect(publicHeader).toContain('max-w-[1400px]');
  });

  it('keeps discovery content layout available with the same global header', () => {
    const discoveryHtml = renderToStaticMarkup(
      React.createElement(
        AppShell,
        { publicPresentation: 'discovery' },
        React.createElement('div', null, 'Discovery'),
      ),
    );
    expect(discoveryHtml).toContain('href="/roadmaps"');
    expect(discoveryHtml).toContain('href="/creator-paths"');
    expect(discoveryHtml).toContain('href="/creators"');
    expect(discoveryHtml).toContain('NexEdu AI');
    expect(discoveryHtml).toContain('max-w-[1400px]');
  });
});
