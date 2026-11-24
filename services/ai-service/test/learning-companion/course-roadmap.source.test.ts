import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROADMAP_DATASET } from '../../../../data/canonical/dataset.js';
import { publicRoadmapDataset } from '../../../../packages/types/src/roadmap.js';
import { CoursePublicClient } from '../../src/integrations/course/course-public.client.js';
import {
  clearPublicRoadmapCatalogCache,
  getPublicRoadmapCatalog,
  getPublicRoadmapItem,
} from '../../src/learning-companion/course-roadmap.source.js';

describe('course-roadmap.source catalog caching', () => {
  afterEach(() => {
    clearPublicRoadmapCatalogCache();
    vi.restoreAllMocks();
  });

  it('coalesces concurrent and immediate getPublicRoadmapCatalog and getPublicRoadmapItem calls to one snapshot fetch while honoring fresh bypass', async () => {
    const dataset = publicRoadmapDataset(ROADMAP_DATASET);
    const sampleItems = dataset.items.slice(0, 3);
    expect(sampleItems.length).toBeGreaterThan(1);

    const spy = vi.spyOn(CoursePublicClient.prototype, 'getAgentSnapshot').mockResolvedValue({
      dataset,
      fingerprint: 'a'.repeat(64),
    } as never);

    const [catalog, ...views] = await Promise.all([
      getPublicRoadmapCatalog(new AbortController().signal),
      ...sampleItems.map((item) => getPublicRoadmapItem(item.id, new AbortController().signal)),
    ]);

    expect(catalog.dataset.items.length).toBeGreaterThan(0);
    expect(views.every((view, index) => view?.item.id === sampleItems[index]!.id)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);

    await getPublicRoadmapCatalog(new AbortController().signal, { fresh: true });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
