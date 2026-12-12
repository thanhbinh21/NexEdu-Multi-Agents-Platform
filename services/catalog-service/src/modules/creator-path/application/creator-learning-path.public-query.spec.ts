import { describe, expect, it, vi } from 'vitest';
import { CreatorLearningPathService } from './creator-learning-path.service.js';

describe('listPublicCardsPaginated', () => {
  it('filters and counts before loading only the requested page', async () => {
    const queryRaw = vi.fn()
      .mockResolvedValueOnce([{ all: 112n, free: 22n, paid: 90n }])
      .mockResolvedValueOnce([{ id: 'path-page-two' }]);
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new CreatorLearningPathService({
      $queryRaw: queryRaw,
      creatorLearningPath: { findMany },
    } as never, {} as never);

    const result = await service.listPublicCardsPaginated({ q: 'react', page: 2, limit: 12, creatorId: 'creator_1', price: 'paid', sortBy: 'price_asc' }, 'trace');

    expect(result).toEqual({ items: [], total: 90, page: 2, limit: 12, hasMore: true, priceCounts: { all: 112, free: 22, paid: 90 } });
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(String(queryRaw.mock.calls[0][0].sql)).toContain("public_snapshot->>'goal' ILIKE");
    expect(String(queryRaw.mock.calls[0][0].sql)).toContain('EXISTS');
    expect(String(queryRaw.mock.calls[0][0].sql)).toContain('instructor_profiles creator_profile');
    expect(queryRaw.mock.calls[0][0].values).toContain('%react%');
    expect(queryRaw.mock.calls[1][0].values).toContain(12);
    expect(String(queryRaw.mock.calls[1][0].sql)).toContain('listed_price > 0');
    expect(String(queryRaw.mock.calls[1][0].sql)).toContain('listed_price ASC NULLS LAST');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['path-page-two'] } } }));
  });
});


describe('Creator Path reader links', () => {
  it('opens historical owned learning through the reader rather than a retired Course product page', async () => {
    const learningOutcomes = ['Thiết kế luồng API an toàn'];
    const service = new CreatorLearningPathService({
      course: { findMany: vi.fn().mockResolvedValue([{
        id: 'historical-course', slug: 'old-course', title: 'Historical learning', price: 0,
        status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN', versions: [],
      }]) },
    } as never, {} as never);
    const document = {
      title: 'Preserved path', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      learningOutcomes,
      stages: [{ id: 'stage-1', title: 'Stage', entries: [{ id: 'entry-1', kind: 'COURSE', courseId: 'historical-course', context: '' }] }],
    };
    const result = await service['toPublicView']({
      id: 'path-1', slug: 'preserved-path', creatorId: 'creator-1', publicRevision: 1,
      publishedAt: new Date('2026-01-01T00:00:00Z'), publicFingerprint: 'unchanged',
    } as never, document as never);
    const entry = result.stages[0].entries[0];
    expect(entry.href).toBe('/learn/historical-course?returnTo=%2Fcreator-paths%2Fpreserved-path');
    expect(entry.availability).toBe('AVAILABLE');
    expect(result.id).toBe('path-1');
    expect(result.fingerprint).toBe('unchanged');
    expect((result as unknown as { learningOutcomes?: string[] }).learningOutcomes).toEqual(learningOutcomes);
  });
});
