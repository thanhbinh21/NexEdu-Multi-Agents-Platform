import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyRoadmapDataset } from '@lms/types';
import {
  getRoadmapCatalogSnapshot,
  getPublicRoadmapCatalog,
  getPublicRoadmapItem,
  invalidateRoadmapCatalogSnapshotCache,
} from '../../src/roadmap/course-roadmap-client.js';

describe('course-roadmap-client', () => {
  beforeEach(() => {
    invalidateRoadmapCatalogSnapshotCache();
    vi.restoreAllMocks();
  });

  it('coalesces concurrent snapshot requests but fetches the current snapshot on the next call', async () => {
    const firstDataset = emptyRoadmapDataset();
    firstDataset.id = 'first-publication';
    const secondDataset = emptyRoadmapDataset();
    secondDataset.id = 'second-publication';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: { dataset: firstDataset } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: { dataset: secondDataset } }) });
    vi.stubGlobal('fetch', fetchMock);

    // Call concurrently twice
    const [first, second] = await Promise.all([
      getRoadmapCatalogSnapshot(),
      getRoadmapCatalogSnapshot(),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.dataset.id).toBe(firstDataset.id);
    expect(second.dataset.id).toBe(firstDataset.id);

    const next = await getRoadmapCatalogSnapshot();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(next.dataset.id).toBe('second-publication');
  });

  it('rebuilds the public catalog projection from the latest snapshot on each call', async () => {
    const firstDataset = emptyRoadmapDataset();
    firstDataset.id = 'first-publication';
    const secondDataset = emptyRoadmapDataset();
    secondDataset.id = 'second-publication';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: { dataset: firstDataset } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: { dataset: secondDataset } }) });
    vi.stubGlobal('fetch', fetchMock);

    const first = await getPublicRoadmapCatalog();
    const second = await getPublicRoadmapCatalog();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(first.dataset.id).toBe(firstDataset.id);
    expect(second.dataset.id).toBe(secondDataset.id);
  });

  it('refreshes public item visibility and does not serve a stale item during Course outage', async () => {
    const itemData = {
      item: { id: 'item-1', slug: 'item-slug', title: 'Item 1' },
      resourceMappings: [],
      resources: [],
      sources: [],
    };

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: itemData }) })
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockRejectedValueOnce(new Error('Course unavailable'));
    vi.stubGlobal('fetch', fetchMock);

    const item = await getPublicRoadmapItem('item-1');
    expect(item?.item.id).toBe('item-1');

    const notFound = await getPublicRoadmapItem('item-1');
    expect(notFound).toBeNull();
    await expect(getPublicRoadmapItem('item-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
