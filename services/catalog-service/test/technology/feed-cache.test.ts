import { describe, expect, it, vi } from 'vitest';
import { TechnologyFeedCache, type TechnologyFeedCacheStore } from '../../src/modules/technology/technology-feed-cache.js';

describe('TechnologyFeedCache', () => {
  it('drains active stale refreshes and suppresses new ones after close starts', async () => {
    const cache = new TechnologyFeedCache<{ items: string[] }>();
    const key = 'feed:v1:latest';
    const nextKey = 'feed:v1:recommended';
    const start = new Date('2026-10-07T00:00:00.000Z');
    await cache.get(key, async () => ({ items: ['old'] }), start);
    await cache.get(nextKey, async () => ({ items: ['old-next'] }), start);
    let finishRefresh!: (value: { items: string[] }) => void;
    const refresh = vi.fn(() => new Promise<{ items: string[] }>((resolve) => { finishRefresh = resolve; }));

    const stale = await cache.get(key, refresh, new Date(start.getTime() + 16 * 60_000));
    let closed = false;
    const close = cache.close().then(() => { closed = true; });
    const nextRefresh = vi.fn().mockResolvedValue({ items: ['too-late'] });
    const staleDuringClose = await cache.get(nextKey, nextRefresh, new Date(start.getTime() + 17 * 60_000));

    expect(stale).toMatchObject({ value: { items: ['old'] }, stale: true });
    expect(refresh).toHaveBeenCalledOnce();
    expect(closed).toBe(false);
    expect(staleDuringClose).toMatchObject({ value: { items: ['old-next'] }, stale: true });
    expect(nextRefresh).not.toHaveBeenCalled();

    finishRefresh({ items: ['new'] });
    await close;
    expect(closed).toBe(true);
  });

  it('serves a fresh cached projection without querying the database again', async () => {
    const cache = new TechnologyFeedCache<{ items: string[] }>();
    const firstLoad = vi.fn().mockResolvedValue({ items: ['one'] });
    const secondLoad = vi.fn().mockResolvedValue({ items: ['two'] });
    const first = await cache.get('feed:v1:latest', firstLoad, new Date('2026-10-07T00:00:00.000Z'));
    const second = await cache.get('feed:v1:latest', secondLoad, new Date('2026-10-07T00:14:59.000Z'));

    expect(first).toMatchObject({ value: { items: ['one'] }, stale: false });
    expect(second).toMatchObject({ value: { items: ['one'] }, stale: false });
    expect(secondLoad).not.toHaveBeenCalled();
  });

  it('serves stale data while refreshing, then expires it after 24 hours without a fresh refresh', async () => {
    vi.useFakeTimers();
    const start = new Date('2026-10-07T00:00:00.000Z');
    vi.setSystemTime(start);
    try {
    const values = new Map<string, string>();
    const store: TechnologyFeedCacheStore = {
      get: async (key) => values.get(key) ?? null,
      setEx: async (key, _seconds, value) => { values.set(key, value); },
    };
    const cache = new TechnologyFeedCache<{ items: string[] }>(store);
    await cache.get('feed:v1:latest', async () => ({ items: ['old'] }));
    vi.setSystemTime(new Date(start.getTime() + 16 * 60_000));
    let resolveRefresh!: (value: { items: string[] }) => void;
    const refresh = vi.fn()
      .mockImplementationOnce(() => new Promise<{ items: string[] }>((resolve) => { resolveRefresh = resolve; }))
      .mockResolvedValue({ items: ['new'] });

    const stale = await cache.get('feed:v1:latest', refresh);

    expect(stale).toMatchObject({ value: { items: ['old'] }, stale: true });
    expect(refresh).toHaveBeenCalledOnce();
    resolveRefresh({ items: ['new'] });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    vi.setSystemTime(new Date(start.getTime() + 17 * 60_000));
    const refreshed = await cache.get('feed:v1:latest', refresh);
    expect(refreshed).toMatchObject({ value: { items: ['new'] }, stale: false });

    vi.setSystemTime(new Date(start.getTime() + 24 * 60 * 60_000 + 18 * 60_000));
    const expired = await cache.get('feed:v1:latest', refresh);
    expect(expired).toMatchObject({ value: { items: ['new'] }, stale: false });
    expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
