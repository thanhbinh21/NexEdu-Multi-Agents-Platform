import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import type { Roadmap, RoadmapItem } from '@lms/types';

const { getRoadmap, getRoadmapCatalog } = vi.hoisted(() => ({ getRoadmap: vi.fn(), getRoadmapCatalog: vi.fn() }));
vi.mock('@/app/actions/roadmap', () => ({ getRoadmap, getRoadmapCatalog }));
vi.mock('@/components/roadmap/roadmap-journey', () => ({ RoadmapJourney: () => null }));
import { RoadmapScopeNotice } from '@/components/roadmap/roadmap-scope';
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  PublicState: () => null,
  PublicPageHeader: () => null,
}));

import RoadmapPage from './page';
import RoadmapsPage from '../page';

function roadmap(status: 'PREVIEW' | 'SUPPORTED') {
  return {
    id: `roadmap.${status.toLowerCase()}`,
    slug: 'sql',
    kind: 'SKILL_BASED',
    title: 'SQL',
    description: 'SQL roadmap',
    status,
    placements: [],
    scope: { inScope: ['SQL'], outcomes: [] },
    coverageManifest: { requirements: [] },
    branches: [],
    links: [],
  } as unknown as Roadmap;
}

describe('public roadmap detail status', () => {
  it('links home and marks the catalog current even when loading the catalog fails', async () => {
    getRoadmapCatalog.mockResolvedValue({ success: false });
    const html = renderToStaticMarkup(await RoadmapsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toMatch(/href="\/"[^>]*>Trang chủ<\/a>/);
    expect(html).toMatch(/<span aria-current="page"[^>]*>Lộ trình<\/span>/);
  });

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

    expect(html).toMatch(/href="\/roadmaps"[^>]*>Lộ trình<\/a>/);
    expect(html).toMatch(/<span aria-current="page"[^>]*>SQL<\/span>/);
    expect(html).not.toContain('Khám phá roadmap khác');
    expect(html).not.toContain('Bản xem trước');
    expect(html).not.toContain('Đã hỗ trợ đầy đủ');

    getRoadmap.mockResolvedValue({ success: true, data: { roadmap: roadmap('SUPPORTED'), items: [] } });
    const supportedElement = await RoadmapPage({ params: Promise.resolve({ slug: 'sql' }), searchParams: Promise.resolve({}) });
    const supportedHtml = renderToStaticMarkup(supportedElement);

    expect(supportedHtml).not.toContain('Bản xem trước');
    expect(supportedHtml).not.toContain('Đã hỗ trợ đầy đủ');
  });
});

describe('learner outcomes', () => {
  function render(descriptions: string[], itemIds: string[] = []) {
    const data = roadmap('SUPPORTED');
    data.scope.outcomes = descriptions.map((description, i) => ({ id: String(i), description }));
    data.placements = itemIds.map(itemId => ({ itemId, groupId: itemId })) as Roadmap['placements'];
    return renderToStaticMarkup(<RoadmapScopeNotice roadmap={data} items={[{
      title: 'Thiết kế bảng quan hệ',
    } as RoadmapItem]} />);
  }

  it('omits empty, technical and title-only summaries', () => {
    expect(render([])).toBe('');
    expect(render(['SQL', 'programming debugging', 'spring.security auth', 'java-runtime',
      'sql.joins', 'Dùng java-runtime', 'Thiết kế bảng quan hệ', 'Cấu trúc dữ liệu'])).toBe('');
  });

  it('deduplicates before limiting concise outcomes to six', () => {
    const html = render(['sql.joins', 'Viết truy vấn SQL.', '  viết  truy vấn SQL!',
      'Lọc dữ liệu với WHERE', 'Tạo bảng quan hệ', 'Tổng hợp dữ liệu theo nhóm',
      'Kết nối các bảng', 'Đọc kế hoạch truy vấn', 'Tạo chỉ mục cho bảng']);
    expect(html.match(/<li\b/g)).toHaveLength(6);
    expect(html).toContain('Đọc kế hoạch truy vấn');
    expect(html).not.toContain('Tạo chỉ mục');
    expect(html).not.toContain('sql.joins');
  });

  it('prefers a concise objective and skips missing or unrelated coverage', () => {
    const data = roadmap('SUPPORTED');
    data.scope.outcomes = [{ id: 'scope.query', description: 'Viết truy vấn SQL' }];
    data.placements = [{ itemId: 'sql', groupId: 'queries' }] as Roadmap['placements'];
    data.coverageManifest.requirements = [{
      importance: 'REQUIRED',
      outcomes: [
        { status: 'MISSING', description: 'Đọc chỉ mục', mappings: [{ itemId: 'sql' }] },
        { status: 'ACCEPTED', description: 'Tạo bảng mới', mappings: [{ itemId: 'other' }] },
        { status: 'ACCEPTED', description: 'Lọc dữ liệu với WHERE', mappings: [{ itemId: 'sql' }] },
      ],
    }] as Roadmap['coverageManifest']['requirements'];
    const html = renderToStaticMarkup(<RoadmapScopeNotice roadmap={data} items={[]} />);
    expect(html).toMatch(/Viết truy vấn SQL\..*Lọc dữ liệu với WHERE\./);
    expect(html.match(/<li\b/g)).toHaveLength(2);
  });

  it('uses only supported editorial summaries when scope has keys', () => {
    const html = render(['spring.mvc validation'], ['spring-boot-web', 'spring-security-jwt']);
    expect(html.match(/<li\b/g)).toHaveLength(2);
    expect(html).toContain('Spring Boot');
    expect(html).toContain('Spring Security');
    expect(html).not.toContain('PostgreSQL');
  });
});
