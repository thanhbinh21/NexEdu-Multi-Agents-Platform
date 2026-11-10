import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { TechnologyContextQueryService } from '../../src/modules/technology/application/technology-context-query.service.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => { result.statusCode = code; return result; });
  result.json = vi.fn((body: unknown) => { result.body = body; return result; });
  return result;
}

describe('internal Technology NEWS identity lookup', () => {
  let prisma: any;
  let controller: InternalController;

  beforeEach(() => {
    prisma = { technologyOpportunity: { findFirst: vi.fn() } };
    controller = new InternalController(prisma, undefined as never, undefined as never, undefined as never, undefined as never, new TechnologyContextQueryService(prisma));
  });

  it('returns an archived ingested identity without treating it as available', async () => {
    prisma.technologyOpportunity.findFirst.mockResolvedValue({
      id: 'news-id', slug: 'tech-example-old-news', title: 'Cập nhật công nghệ đã được lưu trữ',
      sourceUrl: 'https://example.org/news/old', contentType: 'INGESTED', status: 'ARCHIVED', isHidden: true,
    });
    const res = response();

    await controller.getTechnologyOpportunityInternal({ headers: {}, params: { id: 'news-id' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      id: 'news-id', slug: 'tech-example-old-news', status: 'ARCHIVED', archived: true,
      availableForNewContext: false, sourceUrl: 'https://example.org/news/old',
    });
    expect(prisma.technologyOpportunity.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'news-id', OR: [{ status: 'PUBLISHED', isHidden: false }, { status: 'ARCHIVED', contentType: 'INGESTED', ownerId: null }] },
    }));
  });

  it('returns not found for hidden non-archived rows', async () => {
    prisma.technologyOpportunity.findFirst.mockResolvedValue({
      id: 'hidden-id', slug: 'hidden', title: 'Hidden', sourceUrl: 'https://example.org', contentType: 'EDITORIAL', status: 'PUBLISHED', isHidden: true,
    });
    const res = response();

    await controller.getTechnologyOpportunityInternal({ headers: {}, params: { id: 'hidden-id' } } as any, res);

    expect(res.statusCode).toBe(404);
  });
});
