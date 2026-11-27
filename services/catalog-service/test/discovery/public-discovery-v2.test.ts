import { describe, expect, it, vi } from 'vitest';
import { PublicDiscoveryV2Service } from '../../src/modules/discovery/application/public-discovery-v2.service.js';

function page(overrides: Record<string, unknown> = {}) {
  return {
    query: 'Java',
    kindFilter: null,
    page: 1,
    limit: 20,
    total: 3,
    pageCount: 1,
    hasMore: false,
    sourceVersion: 'course-public-discovery.lexical.v1',
    items: [
      { kind: 'CREATOR', id: 'creator-1', versionId: null, title: 'Java Creator', href: '/instructors/java', snippet: 'Java', score: 10_000 },
      { kind: 'COURSE', id: 'course-2', versionId: 'version-2', title: 'Java Basics', href: '/courses/java-2', snippet: 'Java', score: 7_000 },
      { kind: 'COURSE', id: 'course-1', versionId: 'version-1', title: 'Java', href: '/courses/java-1', snippet: 'Java', score: 10_000 },
    ],
    coverage: {
      byKind: {
        COURSE: { scanned: 2, candidateCount: 2, capped: false },
        CREATOR: { scanned: 1, candidateCount: 1, capped: false },
      },
      unavailableKinds: [],
    },
    ...overrides,
  };
}

describe('current Course and Creator discovery v2', () => {
  it('ranks Courses before Creator profiles and keeps the public v2 envelope', async () => {
    const discovery = { search: vi.fn().mockResolvedValue(page()) };
    const service = new PublicDiscoveryV2Service(discovery as any, {} as any);

    const result = await service.search({ query: 'Java', page: 1, limit: 20 });

    expect(discovery.search).toHaveBeenCalledWith({ query: 'Java', kind: undefined, page: 1, limit: 1_000, traceId: undefined });
    expect(result.items.map(({ kind, id }) => `${kind}:${id}`)).toEqual([
      'COURSE:course-1', 'COURSE:course-2', 'CREATOR:creator-1',
    ]);
    expect(result).toMatchObject({ sourceVersion: 'course-public-discovery.catalog.v2', query: 'Java', total: 3, hasMore: false });
  });

  it('keeps exact Course version filters and retains Creator results', async () => {
    const discovery = { search: vi.fn().mockResolvedValue(page()) };
    const findMany = vi.fn().mockResolvedValue([{ id: 'version-2' }]);
    const service = new PublicDiscoveryV2Service(discovery as any, { courseVersion: { findMany } } as any);

    const result = await service.search({ query: 'Java', level: 'INTERMEDIATE', price: 'PAID', page: 1, limit: 20 });

    expect(findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['version-2', 'version-1'] },
        level: 'INTERMEDIATE',
        price: { gt: 0 },
      },
      select: { id: true },
    });
    expect(result.items.map(({ kind, id }) => `${kind}:${id}`)).toEqual(['COURSE:course-2', 'CREATOR:creator-1']);
  });

  it('keeps Creator availability and candidate coverage in the v2 status fields', async () => {
    const discovery = { search: vi.fn().mockResolvedValue(page({
      coverage: {
        byKind: {
          COURSE: { scanned: 500, candidateCount: 520, capped: true },
          CREATOR: { scanned: 1, candidateCount: 1, capped: false },
        },
        unavailableKinds: [{ kind: 'CREATOR', reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' }],
      },
      hasMore: true,
    })) };
    const service = new PublicDiscoveryV2Service(discovery as any, {} as any);

    const result = await service.search({ query: '', page: 2, limit: 20 });

    expect(result.unavailableKinds).toEqual(['CREATOR']);
    expect(result.capped).toBe(true);
    expect(result.hasMore).toBe(false);
  });
});
