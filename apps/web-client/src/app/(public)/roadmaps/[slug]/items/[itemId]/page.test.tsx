import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const { getRoadmap, getRoadmapItem } = vi.hoisted(() => ({ getRoadmap: vi.fn(), getRoadmapItem: vi.fn() }));
vi.mock('@/app/actions/roadmap', () => ({ getRoadmap, getRoadmapItem }));
vi.mock('@/components/roadmap/learner/item-progress', () => ({ ItemProgress: () => null }));
vi.mock('@/components/roadmap/reader/roadmap-item-content', () => ({ RoadmapItemContent: () => null }));
vi.mock('@/components/roadmap/learner/roadmap-retry', () => ({ RoadmapRetry: () => null }));
vi.mock('@/components/shared/public-page', () => ({ PublicPageShell: ({ children }: { children: unknown }) => children, PublicState: () => null }));

import RoadmapItemPage from './page';
import { normalizeReturnIntent } from '@lms/types';

describe('public roadmap Item page', () => {
  beforeEach(() => {
    const items = ['first', 'second', 'target'].map(id => ({ id, title: id, summary: `${id} summary` }));
    const roadmap = {
      id: 'roadmap.sequence-test',
      slug: 'sequence-test',
      title: 'Sequence test',
      kind: 'SKILL_BASED',
      status: 'PREVIEW',
      groups: [{ id: 'stage', title: 'Stage', order: 0 }],
      branches: [],
      choiceSets: [],
      placements: [
        { id: 'p-first', itemId: 'first', groupId: 'stage', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'p-second', itemId: 'second', groupId: 'stage', order: 1, importance: 'REQUIRED', context: '' },
        { id: 'p-target', itemId: 'target', groupId: 'stage', order: 10, importance: 'REQUIRED', context: '' },
      ],
      relations: [{ id: 'r1', type: 'PREREQUISITE', fromPlacementId: 'p-second', toPlacementId: 'p-target', reason: 'Builds on the earlier topic.' }],
    };
    getRoadmap.mockResolvedValue({ success: true, data: { roadmap, items } });
    getRoadmapItem.mockResolvedValue({ success: true, data: { item: items[2], resources: [], sources: [], resourceMappings: [] } });
  });

  it('matches roadmap sequence numbering and advisory prerequisite language', async () => {
    const element = await RoadmapItemPage({
      params: Promise.resolve({ slug: 'sequence-test', itemId: 'target' }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('>#03</span>');
    expect(html).toContain('Nền tảng nên học trước');
    expect(html).toContain('Chủ đề tiếp nối');
    expect(html).not.toContain('Mở khóa chủ đề tiếp theo');
    expect(html).not.toContain('tiên quyết');
  });

  it('opens contextual AI with a validated return to the current Item and reader view', async () => {
    const element = await RoadmapItemPage({
      params: Promise.resolve({ slug: 'sequence-test', itemId: 'target' }),
      searchParams: Promise.resolve({ view: 'sections' }),
    });
    const html = renderToStaticMarkup(element);
    const href = html.match(/href="(\/ai\?[^"]+)"/)![1]!.replaceAll('&amp;', '&');
    expect(normalizeReturnIntent(href)).toBe(href);
    const params = new URL(href, 'https://nexedu.invalid').searchParams;
    expect(params.get('contextKind')).toBe('ITEM');
    expect(params.get('id')).toBe('target');
    expect(params.get('returnTo')).toBe('/roadmaps/sequence-test/items/target?view=sections');
  });
});
