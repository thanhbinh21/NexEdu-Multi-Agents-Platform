import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROADMAP_DATASET } from '../../../../../../data/canonical/dataset';
import { RoadmapExplore } from './roadmap-explore';

describe('roadmap discovery filters', () => {
  it('clears only the search query while keeping the selected kind and domain', () => {
    const html = renderToStaticMarkup(
      <RoadmapExplore dataset={ROADMAP_DATASET} query="redis" kind="SKILL_BASED" domain="backend" />,
    );
    const clearLink = html.match(/<a\b[^>]*aria-label="Xóa từ khóa tìm kiếm"[^>]*>/)?.[0];

    expect(clearLink).toContain('href="/roadmaps?kind=SKILL_BASED&amp;domain=backend"');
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
  });
});
