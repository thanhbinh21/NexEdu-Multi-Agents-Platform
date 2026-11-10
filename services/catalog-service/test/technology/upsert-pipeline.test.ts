import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TechnologyIngestionService } from '../../src/modules/technology/technology-ingestion.service.js';

describe('Technology Ingestion Upsert Pipeline', () => {
  let service: TechnologyIngestionService;
  let prisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-07T12:00:00.000Z'));
    prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ key: 'technology-feed-v1' }]),
      $executeRaw: vi.fn().mockResolvedValue(1),
      technologySource: {
        findMany: vi.fn(),
        update: vi.fn(),
        upsert: vi.fn(),
      },
      technologyOpportunity: {
        findFirst: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
      },
    };
    service = new TechnologyIngestionService(prisma);
  });

  afterEach(() => vi.useRealTimers());

  it('inserts a new row when externalKey does not exist', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's1',
        key: 'github-nextjs',
        name: 'Next.js Releases',
        kind: 'GITHUB_RELEASE',
        endpoint: 'https://api.github.com/repos/vercel/next.js/releases',
        enabled: true,
        config: {},
      },
    ]);
    prisma.technologyOpportunity.findFirst.mockResolvedValue(null);

    // Mock fetchAllowed on service private method
    (service as any).fetchAllowed = vi.fn().mockResolvedValue({
      body: JSON.stringify([
        {
          tag_name: 'v15.0.0',
          name: 'Next.js 15.0.0',
          html_url: 'https://github.com/vercel/next.js/releases/tag/v15.0.0',
          body: 'Turbopack stable release',
          published_at: '2026-09-24T00:00:00Z',
        },
      ]),
    });

    const result = await service.refresh();

    expect(result.items).toBe(1);
    expect(prisma.technologyOpportunity.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          externalKey: 'github:release:github-nextjs:v15.0.0',
          itemType: 'LIBRARY_RELEASE',
          status: 'PUBLISHED',
        }),
      }),
    );
  });

  it('updates only lastSeenAt and metrics when contentHash is unchanged (no historical duplicate)', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's2',
        key: 'github-trending',
        name: 'GitHub Trending',
        kind: 'GITHUB_TRENDING',
        endpoint: 'https://api.github.com/search/repositories',
        enabled: true,
        config: {},
      },
    ]);

    const existingItem = {
      id: 'existing-repo-uuid',
      externalKey: 'github:repo:astral-sh/uv',
      canonicalUrl: 'https://github.com/astral-sh/uv',
      contentType: 'INGESTED',
      status: 'PUBLISHED',
      ownerId: null,
      isHidden: false,
      // Content hash matching current title and summary
      contentHash: 'f4d547f3b890ca5f590ff9359e0a0ee447b9bf2b988f5728a38ecaeaa771c504',
      stars: 30000,
      starsDelta24h: 300,
      forks: 1000,
    };
    prisma.technologyOpportunity.findFirst.mockResolvedValue(existingItem);

    (service as any).fetchAllowed = vi.fn().mockResolvedValue({
      body: JSON.stringify({
        items: [
          {
            full_name: 'astral-sh/uv',
            html_url: 'https://github.com/astral-sh/uv',
            description: 'Fast Python package manager',
            stargazers_count: 32000,
            forks_count: 1100,
            stars_today: 500,
            pushed_at: '2026-10-06T10:00:00Z',
          },
        ],
      }),
    });

    await service.refresh();

    // Verify existing row is updated in place with same id, without creating new row
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'existing-repo-uuid' },
      }),
    );
  });

  it('never restores a retention tombstone when its source reappears', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's-archived', key: 'github-nextjs', name: 'Next.js Releases', kind: 'GITHUB_RELEASE',
        endpoint: 'https://api.github.com/repos/vercel/next.js/releases', enabled: true, config: {},
      },
    ]);
    prisma.technologyOpportunity.findFirst.mockResolvedValue({
      id: 'archived-id', externalKey: 'github:release:github-nextjs:v15.0.0',
      canonicalUrl: 'https://github.com/vercel/next.js/releases/tag/v15.0.0',
      contentHash: 'old-content', contentType: 'INGESTED', status: 'ARCHIVED', ownerId: null,
    });
    (service as any).fetchAllowed = vi.fn().mockResolvedValue({
      body: JSON.stringify([{
        tag_name: 'v15.0.0', name: 'Next.js 15.0.0',
        html_url: 'https://github.com/vercel/next.js/releases/tag/v15.0.0',
        body: 'Turbopack stable release', published_at: '2026-09-24T00:00:00Z',
      }]),
    });

    const result = await service.refresh();

    expect(result.items).toBe(0);
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
  });

  it('continues ingestion when a single source fails (source isolation)', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's1',
        key: 'failing-source',
        name: 'Failing API',
        kind: 'GITHUB_RELEASE',
        endpoint: 'https://api.github.com/error',
        enabled: true,
        config: {},
      },
      {
        id: 's2',
        key: 'healthy-source',
        name: 'Healthy API',
        kind: 'GITHUB_RELEASE',
        endpoint: 'https://api.github.com/ok',
        enabled: true,
        config: {},
      },
    ]);

    (service as any).fetchAllowed = vi.fn()
      .mockRejectedValueOnce(new Error('Connection timed out'))
      .mockResolvedValueOnce({
        body: JSON.stringify([
          { tag_name: 'v1.0.0', name: 'v1.0.0', html_url: 'https://github.com/test/ok/releases/v1', published_at: '2026-09-24T00:00:00Z' },
        ]),
      });

    const result = await service.refresh();

    expect(result.failedSources).toContain('failing-source');
    expect(result.items).toBe(1);
    expect(prisma.technologySource.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's1' },
        data: expect.objectContaining({
          lastErrorCode: 'FETCH_ERROR',
        }),
      }),
    );
  });

  it('persists validators and treats HTTP 304 as a successful empty refresh', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's3', key: 'not-modified', name: 'Stable feed', kind: 'RSS', endpoint: 'https://feeds.feedburner.com/example',
        enabled: true, refreshIntervalMinutes: 60, consecutiveFailures: 0, config: { technologyKeys: ['Backend'] },
      },
    ]);
    (service as any).fetchAllowed = vi.fn().mockResolvedValue({ body: '', notModified: true, etag: 'etag-v2', lastModified: 'Tue, 06 Oct 2026 10:00:00 GMT' });

    const result = await service.refresh();

    expect(result).toMatchObject({ sources: 1, items: 0, failedSources: [], skipped: false });
    expect(prisma.technologySource.update).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: 's3' },
      data: expect.objectContaining({
        config: {
          technologyKeys: ['Backend'],
          _feedValidators: { etag: 'etag-v2', lastModified: 'Tue, 06 Oct 2026 10:00:00 GMT' },
        },
      }),
    }));
    expect(prisma.technologySource.update).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { id: 's3' },
      data: expect.objectContaining({ lastSuccessAt: expect.any(Date), consecutiveFailures: 0 }),
    }));
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
  });

  it('skips sources before their configured cadence is due', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's4', key: 'slow-source', name: 'Slow feed', kind: 'RSS', endpoint: 'https://feeds.feedburner.com/example',
        enabled: true, refreshIntervalMinutes: 360, lastFetchedAt: new Date(), consecutiveFailures: 0, config: {},
      },
    ]);
    (service as any).fetchAllowed = vi.fn();

    const result = await service.refresh();

    expect(result).toMatchObject({ sources: 0, items: 0, failedSources: [], skipped: false });
    expect((service as any).fetchAllowed).not.toHaveBeenCalled();
  });

  it('does not reimport candidates outside the 30-day admission window', async () => {
    prisma.technologySource.findMany.mockResolvedValue([
      {
        id: 's5', key: 'old-feed', name: 'Old feed', kind: 'GITHUB_RELEASE', endpoint: 'https://api.github.com/repos/test/old/releases',
        enabled: true, refreshIntervalMinutes: 1, config: {},
      },
    ]);
    (service as any).fetchAllowed = vi.fn().mockResolvedValue({
      body: JSON.stringify([{ tag_name: 'v1.0.0', name: 'Old release', html_url: 'https://github.com/test/old/releases/tag/v1', published_at: '2020-01-01T00:00:00Z' }]),
    });

    const result = await service.refresh();

    expect(result.items).toBe(0);
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
  });

  it('budgets recent events by event time and resources by observation time', async () => {
    const now = new Date('2026-10-07T12:00:00.000Z');
    prisma.technologyOpportunity.findMany.mockResolvedValue([
      { provenance: { sourceKey: 'rss-a' } },
      { provenance: { sourceKey: 'github-a' } },
      { provenance: { sourceKey: 'rss-a' } },
    ]);

    const budget = await (service as any).loadAdmissionBudget(now);

    expect(budget.total).toBe(3);
    expect(budget.bySource.get('rss-a')).toBe(2);
    expect(budget.bySource.get('github-a')).toBe(1);
    expect(prisma.technologyOpportunity.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: [
          { itemType: { in: ['REPOSITORY', 'TOOL'] }, lastSeenAt: { gte: new Date('2026-09-23T12:00:00.000Z'), lte: now } },
          { itemType: { notIn: ['REPOSITORY', 'TOOL'] }, publishedAt: { gte: new Date('2026-09-07T12:00:00.000Z'), lte: now } },
        ],
      }),
      take: 301,
    }));
  });
});
