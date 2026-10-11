import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeNodeView, PublicDiscoveryV2Page } from '@lms/types';

const { getCatalog, getKnowledgeGraph } = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  getKnowledgeGraph: vi.fn(),
}));

vi.mock('@/app/actions/learning', () => ({ getPublicLearningPathCatalogAction: getCatalog }));
vi.mock('@/app/actions/knowledge-foundation', () => ({ getPublicKnowledgeGraph: getKnowledgeGraph }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & Record<string, unknown>) => <a href={href} {...props}>{children}</a>,
}));
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

import SearchPage from './page';

const unitNode: KnowledgeNodeView = {
  id: 'unit.sql',
  kind: 'UNIT',
  title: 'SQL basics',
  summary: 'Understand relational queries.',
  domains: [],
  technologies: ['SQL'],
  language: 'en',
  competency: [],
  status: 'PUBLISHED',
  revision: 2,
  graphRevision: 4,
  sources: [],
  relationships: [],
};

const discovery: PublicDiscoveryV2Page = {
  sourceVersion: 'course-public-discovery.catalog.v2',
  query: 'SQL',
  page: 2,
  limit: 20,
  total: 21,
  hasMore: true,
  unavailableKinds: [],
  capped: false,
  items: [
    { kind: 'UNIT', id: 'legacy-unit-1', versionId: 'v1', title: 'Legacy SQL unit', href: '/learning-packs/sql?versionId=v1', snippet: 'Legacy catalog result.', score: 1 },
    { kind: 'PATH', id: 'path-1', versionId: 'v2', title: 'SQL path', href: '/learning-packs/sql-path?versionId=v2', snippet: 'Path result.', score: 1 },
  ],
};

describe('search page knowledge and legacy result reconciliation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCatalog.mockResolvedValue({ success: true, data: [] });
    getKnowledgeGraph.mockResolvedValue({ success: true, data: { nodes: [unitNode], relationships: [], graphRevision: 4 } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: discovery }),
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows canonical Knowledge separately and preserves the current search in clear, pagination, and result return links', async () => {
    const html = renderToStaticMarkup(await SearchPage({
      searchParams: Promise.resolve({ q: 'SQL', kind: 'UNIT', technology: 'SQL', level: 'BEGINNER', page: '2' }),
    }));

    expect(getKnowledgeGraph).toHaveBeenCalledWith({ q: 'SQL' });
    expect(html).toContain('Kiến thức nền NexEdu');
    expect(html).toContain('Tìm trong kiến thức nền');
    expect(html).toMatch(/<option[^>]*value="UNIT"[^>]*>Học phần của lộ trình theo mục tiêu<\/option>/);
    expect(html).toContain('Học phần của lộ trình theo mục tiêu');
    expect(html).toContain('kiến thức chuẩn được hiển thị riêng ở phần trên.');

    const canonicalHref = html.match(/href="([^"]*)"[^>]*>Tìm trong kiến thức nền<\/a>/)?.[1];
    expect(canonicalHref).toBe('/knowledge?q=SQL');

    const clearHref = html.match(/href="([^"]*)"[^>]*>Xóa bộ lọc<\/a>/)?.[1];
    expect(clearHref).toBe('/search?q=SQL');

    const nextHref = html.match(/href="([^"]*)"[^>]*>Trang sau<\/a>/)?.[1]?.replaceAll('&amp;', '&');
    expect(new URL(nextHref!, 'https://nexedu.test').searchParams.get('technology')).toBe('SQL');
    expect(new URL(nextHref!, 'https://nexedu.test').searchParams.get('level')).toBe('BEGINNER');

    const knowledgeResultHref = html.match(/href="([^"]*)"[^>]*>Xem nội dung/)?.[1]?.replaceAll('&amp;', '&');
    const knowledgeReturnTo = new URL(knowledgeResultHref!, 'https://nexedu.test').searchParams.get('returnTo');
    expect(knowledgeReturnTo).toContain('/search?q=SQL');
    expect(knowledgeReturnTo).toContain('technology=SQL');
    expect(knowledgeReturnTo).toContain('level=BEGINNER');
  });
});
