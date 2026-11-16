import { ServiceUnavailableException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyRoadmapDataset } from '@lms/types';
import {
  getRoadmapCatalogSnapshot,
  getPublicRoadmapCatalog,
  getPublicRoadmapItem,
  invalidateRoadmapCatalogSnapshotCache,
} from '../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js';

describe('course-roadmap-client', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  beforeEach(() => {
    invalidateRoadmapCatalogSnapshotCache();
    vi.restoreAllMocks();
  });

  it('fails a shared snapshot whose response body exceeds its bounded deadline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start() {} })));
    const result = getRoadmapCatalogSnapshot().catch(error => error);
    await vi.advanceTimersByTimeAsync(5_001);
    expect(await result).toBeInstanceOf(ServiceUnavailableException);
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

  it('aborts one catalog waiter without cancelling a shared request still used by another caller', async () => {
    const data = emptyRoadmapDataset();
    let resolveFetch!: (response: unknown) => void;
    let fetchSignal!: AbortSignal;
    const fetchMock = vi.fn((_url: unknown, options: { signal: AbortSignal }) => {
      fetchSignal = options.signal;
      return new Promise((resolve) => { resolveFetch = resolve; });
    });
    vi.stubGlobal('fetch', fetchMock);
    const firstController = new AbortController();
    const first = getPublicRoadmapCatalog(firstController.signal);
    const second = getPublicRoadmapCatalog();
    firstController.abort();

    await expect(first).rejects.toBeDefined();
    expect(fetchSignal.aborted).toBe(false);
    resolveFetch({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: { dataset: data } }) });
    await expect(second).resolves.toMatchObject({ dataset: { id: data.id } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('aborts the Course request when the only catalog waiter cancels', async () => {
    let fetchSignal!: AbortSignal;
    vi.stubGlobal('fetch', vi.fn((_url: unknown, options: { signal: AbortSignal }) => {
      fetchSignal = options.signal;
      return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
    }));
    const controller = new AbortController();
    const pending = getPublicRoadmapCatalog(controller.signal);
    await Promise.resolve();
    controller.abort();

    await expect(pending).rejects.toBeDefined();
    expect(fetchSignal.aborted).toBe(true);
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
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
