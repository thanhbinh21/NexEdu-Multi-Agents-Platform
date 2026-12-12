import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROADMAP_DATASET } from '../../../../../data/canonical/dataset';
import { HeroLivingRoadmap } from './hero-living-roadmap';
import { toHeroRoadmapPreview } from './hero-roadmap-preview';

describe('homepage live Catalog preview', () => {
  it('projects only actual placed public items, in group order, with a bounded preview', () => {
    const roadmap = ROADMAP_DATASET.roadmaps.find(entry => entry.slug === 'backend')!;
    const preview = toHeroRoadmapPreview({ roadmap, items: ROADMAP_DATASET.items });
    expect(preview.topics.length).toBeGreaterThan(0);
    expect(preview.topics.length).toBeLessThanOrEqual(4);
    expect(preview.topicCount).toBe(roadmap.placements.length);
    for (const topic of preview.topics) {
      expect(roadmap.placements.some(placement => placement.itemId === topic.id)).toBe(true);
      expect(ROADMAP_DATASET.items.find(item => item.id === topic.id)?.summary).toBe(topic.summary);
    }
    expect(toHeroRoadmapPreview({ roadmap, items: [] }).topics).toEqual([]);
  });

  it('renders public source content and actual reader links without inventing learner progress', () => {
    const html = renderToStaticMarkup(<HeroLivingRoadmap tracks={[{
      id: 'backend', title: 'Backend', topicCount: 44,
      topics: [{ id: 'git', title: 'Cộng tác với Git', summary: 'Theo dõi thay đổi và cộng tác trên mã nguồn.', group: 'Nền tảng' }],
    }]} />);
    expect(html).toContain('Cộng tác với Git');
    expect(html).toContain('Theo dõi thay đổi và cộng tác trên mã nguồn.');
    expect(html).toContain('href="/roadmaps/backend/items/git"');
    expect(html).toContain('href="/roadmaps/backend"');
    expect(html).toContain('44 chủ đề');
    // Server-rendered controls must wait for hydration before accepting the first click.
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).not.toMatch(/Đạt chuẩn|Đã hoàn thành|%/);
  });

  it('provides a working Catalog fallback when no preview is available', () => {
    const html = renderToStaticMarkup(<HeroLivingRoadmap tracks={[]} />);
    expect(html).toContain('href="/roadmaps"');
    expect(html).not.toContain('44');
  });
});
