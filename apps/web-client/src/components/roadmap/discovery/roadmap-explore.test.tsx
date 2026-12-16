import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROADMAP_DATASET } from '../../../../../../data/canonical/dataset';
import { RoadmapExplore } from './roadmap-explore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe('roadmap discovery filters', () => {
  it('places the existing query and filter fields inside the Roadmap hero', () => {
    const html = renderToStaticMarkup(
      <RoadmapExplore dataset={ROADMAP_DATASET} query="redis" kind="SKILL_BASED" domain="backend" sort="topics_desc" />,
    );
    const hero = html.match(/<section\b[^>]*aria-labelledby="roadmap-explore-title"[\s\S]*?<\/section>/)?.[0];

    expect(hero).toContain('Khám phá');
    expect(hero).toContain('Roadmap');
    expect(hero).toMatch(/id="roadmap-search"[^>]*name="q"[^>]*value="redis"/);
    expect(hero).toContain('name="kind" value="SKILL_BASED"');
    expect(hero).toContain('name="domain" value="backend"');
    expect(hero).toContain('name="sort" value="topics_desc"');
    expect((html.match(/id="roadmap-search"/g) ?? []).length).toBe(1);
  });

  it('clears only the search query while keeping the selected kind, domain, and sort', () => {
    const html = renderToStaticMarkup(
      <RoadmapExplore dataset={ROADMAP_DATASET} query="redis" kind="SKILL_BASED" domain="backend" sort="topics_desc" />,
    );
    const clearLink = html.match(/<a\b[^>]*aria-label="Xóa từ khóa tìm kiếm"[^>]*>/)?.[0];

    expect(clearLink).toContain('href="/roadmaps?kind=SKILL_BASED&amp;domain=backend&amp;sort=topics_desc"');
    expect(clearLink).not.toContain('q=redis');
  });

  it('hides technical status badges and renders editorial starter section with independent group pagination', () => {
    const html = renderToStaticMarkup(<RoadmapExplore dataset={ROADMAP_DATASET} />);

    expect(html).not.toContain('Bản xem trước');
    expect(html).not.toContain('Đã hỗ trợ đầy đủ');
    expect(html).toContain('Lộ trình gợi ý bắt đầu');
    expect(html).toContain('roleAll=1');
    expect(html).toContain('skillAll=1');
    expect(html).toContain('Xem nhanh');
    expect(html).toContain('Nhiều chủ đề nhất');
    expect(html).toContain('Ít chủ đề nhất');
  });

  it('hides editorial starter section and preserves sort across pagination when topic sorting is active', () => {
    const html = renderToStaticMarkup(
      <RoadmapExplore dataset={ROADMAP_DATASET} sort="topics_desc" rolePage={2} />,
    );

    expect(html).not.toContain('Lộ trình gợi ý bắt đầu');
    expect(html).toContain('sort=topics_desc');
    expect(html).toContain('name="sort" value="topics_desc"');
  });

  it('preserves kind, domain, and sort when a no-results suggestion changes the query', () => {
    const html = renderToStaticMarkup(
      <RoadmapExplore
        dataset={ROADMAP_DATASET}
        query="no-roadmap-matches-this-query"
        kind="ROLE_BASED"
        domain="backend"
        sort="topics_desc"
      />,
    );
    const backendSuggestion = html.match(/<a\b[^>]*href="([^"]+)"[^>]*>Backend<\/a>/)?.[1];

    expect(backendSuggestion).toBe('/roadmaps?q=Backend&amp;kind=ROLE_BASED&amp;domain=backend&amp;sort=topics_desc');
  });
});
