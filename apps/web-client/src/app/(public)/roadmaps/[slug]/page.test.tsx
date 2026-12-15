import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import type { Roadmap } from '@lms/types';

const { getRoadmap, getRoadmapCatalog } = vi.hoisted(() => ({ getRoadmap: vi.fn(), getRoadmapCatalog: vi.fn() }));
vi.mock('@/app/actions/roadmap', () => ({ getRoadmap, getRoadmapCatalog }));
vi.mock('@/components/roadmap/roadmap-journey', () => ({ RoadmapJourney: () => null }));
vi.mock('@/components/roadmap/roadmap-scope', () => ({ RoadmapScopeNotice: () => null }));
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  PublicState: () => null,
}));

import RoadmapPage from './page';

function roadmap(status: 'PREVIEW' | 'SUPPORTED') {
  return {
    id: `roadmap.${status.toLowerCase()}`,
    slug: 'sql',
    kind: 'SKILL_BASED',
    title: 'SQL',
    description: 'SQL roadmap',
    status,
    placements: [],
    branches: [],
    links: [],
  } as unknown as Roadmap;
}

describe('public roadmap detail status', () => {
  it('redirects a saved Vue link with its view before loading the retired catalog entry', async () => {
    await expect(RoadmapPage({
      params: Promise.resolve({ slug: 'frontend' }),
      searchParams: Promise.resolve({ 'choice.frontend.framework-track': 'track-vue', view: 'graph' }),
    })).rejects.toMatchObject({ digest: expect.stringContaining('/roadmaps/frontend-vue?view=graph') });
    expect(getRoadmap).not.toHaveBeenCalled();
  });

  it('hides technical status badges (PREVIEW and SUPPORTED) from public detail header', async () => {
    getRoadmap.mockResolvedValue({ success: true, data: { roadmap: roadmap('PREVIEW'), items: [] } });
    getRoadmapCatalog.mockResolvedValue({ success: true, data: { dataset: { roadmaps: [] } } });

    const element = await RoadmapPage({ params: Promise.resolve({ slug: 'sql' }), searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(html).not.toContain('Bản xem trước');
    expect(html).not.toContain('Đã hỗ trợ đầy đủ');

    getRoadmap.mockResolvedValue({ success: true, data: { roadmap: roadmap('SUPPORTED'), items: [] } });
    const supportedElement = await RoadmapPage({ params: Promise.resolve({ slug: 'sql' }), searchParams: Promise.resolve({}) });
    const supportedHtml = renderToStaticMarkup(supportedElement);

    expect(supportedHtml).not.toContain('Bản xem trước');
    expect(supportedHtml).not.toContain('Đã hỗ trợ đầy đủ');
  });
});
