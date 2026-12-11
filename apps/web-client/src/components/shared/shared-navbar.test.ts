import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getAiNavItemsForPath } from './shared-navbar';
import { AppShell } from '@/components/layout/AppShell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/redux/hooks', () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (selector: (state: unknown) => unknown) =>
    selector({ auth: { isAuthenticated: false, user: null } }),
}));
vi.mock('@/app/actions/auth', () => ({ logoutAction: vi.fn() }));
vi.mock('@/hooks/use-hydrated', () => ({ useHydrated: () => false }));
vi.mock('./notification-bell', () => ({ NotificationBell: () => null }));

describe('SharedNavbar AI entries and presentation scope', () => {
  it('keeps Unified AI available inside the Creator workspace', () => {
    expect(getAiNavItemsForPath('/creator/studio/courses').map(item => item.href)).toEqual([
      '/ai',
      '/my-roadmaps/intelligence',
    ]);
    expect(getAiNavItemsForPath('/creator-paths').map(item => item.href)).toEqual([
      '/ai',
      '/my-roadmaps/intelligence',
    ]);
  });

  it('keeps default shell and AI constrainedViewport isolated from discovery presentation', () => {
    const defaultHtml = renderToStaticMarkup(
      React.createElement(AppShell, null, React.createElement('div', null, 'Default')),
    );
    expect(defaultHtml).toContain('Trợ lý AI');
    expect(defaultHtml).toContain('max-w-7xl');
    expect(defaultHtml).not.toContain('max-w-[1400px]');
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
    expect(aiHtml).toContain('Trợ lý AI');
    expect(aiHtml).toContain('h-dvh max-h-dvh');
    expect(aiHtml).not.toContain('max-w-[1400px]');
    expect(aiHtml).not.toContain('<footer');
  });

  it('renders discovery navigation and aligned wider layout when opted in', () => {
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
