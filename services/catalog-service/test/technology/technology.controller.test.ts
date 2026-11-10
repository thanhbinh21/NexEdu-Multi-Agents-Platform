import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TechnologyController } from '../../src/modules/technology/technology.controller.js';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
}));

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => { result.statusCode = code; return result; });
  result.json = vi.fn((body: unknown) => { result.body = body; return body; });
  return result;
}

const payload = {
  slug: 'retry-update', title: 'Retry thay đổi trong API', summary: 'Một cập nhật có nguồn và tác động rõ ràng cho backend.',
  sourceName: 'Example docs', sourceUrl: 'https://example.com/retry-update', publishedAt: '2026-09-07T00:00:00.000Z',
  technologyKeys: ['retry'], goalKeys: ['backend'], conceptKeys: ['idempotency'], learningUnitIds: [],
  impactSummary: 'Giúp nhận diện side effect khi retry.', affectedAudience: 'Backend engineers', learningNeed: 'Hiểu idempotency boundary trước khi cấu hình retry.',
};

describe('TechnologyController', () => {
  let controller: TechnologyController;
  let prisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = { technologyOpportunity: { create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() }, technologySource: { findMany: vi.fn(), update: vi.fn() }, learningUnit: { count: vi.fn() }, goalLearningPackVersion: { findMany: vi.fn() } };
    controller = new TechnologyController(prisma, { refresh: vi.fn() } as any);
  });

  it('closes the public feed cache during module destruction', async () => {
    const close = vi.spyOn((controller as any).feedCache, 'close').mockResolvedValue(undefined);

    await controller.onModuleDestroy();

    expect(close).toHaveBeenCalledOnce();
  });

  it('creates a draft without making it public', async () => {
    prisma.technologyOpportunity.create.mockResolvedValue({ ...payload, id: 'opportunity-1', status: 'DRAFT', ownerId: 'creator-1' });
    const res = response();
    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(201);
    expect(prisma.technologyOpportunity.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'DRAFT', ownerId: 'creator-1' }) }));
  });

  it('blocks revoked Creator draft create and update before database access', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility)
      .mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' })
      .mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' });
    const createResponse = response();
    const updateResponse = response();

    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, createResponse);
    await controller.update({
      params: { id: 'opportunity-1' }, body: payload,
      user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {},
    } as any, updateResponse);

    expect(createResponse.statusCode).toBe(403);
    expect(updateResponse.statusCode).toBe(403);
    expect(prisma.technologyOpportunity.findUnique).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('allows an active pending Creator with no credential to create and edit private drafts', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility)
      .mockResolvedValueOnce({
        allowed: true,
        eligibility: {
          eligible: false, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED', credential: null,
          applicationStatus: 'pending', applicationId: 'application-1',
        },
      })
      .mockResolvedValueOnce({
        allowed: true,
        eligibility: {
          eligible: false, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED', credential: null,
          applicationStatus: 'pending', applicationId: 'application-1',
        },
      });
    prisma.technologyOpportunity.create.mockResolvedValue({ ...payload, id: 'opportunity-2', status: 'DRAFT', ownerId: 'creator-1' });
    prisma.technologyOpportunity.findUnique.mockResolvedValue({ ...payload, id: 'opportunity-2', status: 'DRAFT', ownerId: 'creator-1' });
    prisma.technologyOpportunity.update.mockResolvedValue({ ...payload, id: 'opportunity-2', status: 'DRAFT', ownerId: 'creator-1' });
    const createResponse = response();
    const updateResponse = response();

    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, createResponse);
    await controller.update({
      params: { id: 'opportunity-2' }, body: payload,
      user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {},
    } as any, updateResponse);

    expect(createResponse.statusCode).toBe(201);
    expect(updateResponse.statusCode).toBe(200);
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', expect.any(String));
    expect(checkCreatorMutationEligibility).toHaveBeenCalledTimes(2);
  });

  it('fails closed with 503 when eligibility service is unavailable', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    const res = response();

    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);

    expect(res.statusCode).toBe(503);
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
  });

  it('rejects publishing an opportunity with unpublished unit mapping', async () => {
    prisma.technologyOpportunity.findUnique.mockResolvedValue({ ...payload, id: 'opportunity-1', ownerId: 'creator-1', learningUnitIds: ['11111111-1111-4111-8111-111111111111'] });
    prisma.learningUnit.count.mockResolvedValue(0);
    const res = response();
    await controller.publish('opportunity-1', { user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(422);
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('rejects a pending Creator from publishing an otherwise valid opportunity', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation',
    });
    prisma.technologyOpportunity.findUnique.mockResolvedValue({ ...payload, id: 'opportunity-1', ownerId: 'creator-1', learningUnitIds: ['unit-1'] });
    prisma.learningUnit.count.mockResolvedValue(1);
    const res = response();

    await controller.publish('opportunity-1', { user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);

    expect(res.statusCode).toBe(403);
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('publishes an external reference without requiring a learning-unit mapping', async () => {
    prisma.technologyOpportunity.findUnique.mockResolvedValue({ ...payload, id: 'opportunity-1', ownerId: 'creator-1', learningUnitIds: [] });
    const res = response();
    prisma.technologyOpportunity.update.mockResolvedValue({ ...payload, id: 'opportunity-1', status: 'PUBLISHED', ownerId: 'creator-1' });
    await controller.publish('opportunity-1', { user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(prisma.learningUnit.count).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.update).toHaveBeenCalled();
  });

  it('propagates unavailable eligibility for publish and performs no write', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false,
      statusCode: 503,
      message: 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    prisma.technologyOpportunity.findUnique.mockResolvedValue({
      ...payload, id: 'opportunity-1', ownerId: 'creator-1', learningUnitIds: ['unit-1'],
    });
    prisma.learningUnit.count.mockResolvedValue(1);
    const res = response();

    try {
      await controller.publish('opportunity-1', { user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);

      expect(res.statusCode).toBe(503);
      expect(prisma.learningUnit.count).not.toHaveBeenCalled();
      expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
    } finally {
      vi.mocked(checkCreatorMutationEligibility).mockReset().mockResolvedValue({ allowed: true });
    }
  });

  it('allows removing optional Unit references from a published external reference', async () => {
    prisma.technologyOpportunity.findUnique.mockResolvedValue({
      ...payload, id: 'opportunity-1', ownerId: 'creator-1', status: 'PUBLISHED',
    });
    prisma.technologyOpportunity.update.mockResolvedValue({ ...payload, id: 'opportunity-1', status: 'PUBLISHED', ownerId: 'creator-1' });
    const res = response();

    await controller.update({
      params: { id: 'opportunity-1' }, body: { ...payload, learningUnitIds: [] },
      user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {},
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.learningUnit.count).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.update).toHaveBeenCalled();
  });

  it('rechecks Creator eligibility before changing published opportunity content', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility)
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({
        allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation',
      });
    prisma.technologyOpportunity.findUnique.mockResolvedValue({
      ...payload, id: 'opportunity-1', ownerId: 'creator-1', status: 'PUBLISHED',
      learningUnitIds: ['11111111-1111-4111-8111-111111111111'],
    });
    const res = response();

    await controller.update({
      params: { id: 'opportunity-1' },
      body: { ...payload, learningUnitIds: ['11111111-1111-4111-8111-111111111111'] },
      user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {},
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(prisma.learningUnit.count).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('propagates malformed eligibility as unavailable before editing a published opportunity', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility)
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({
        allowed: false,
        statusCode: 503,
        message: 'Creator eligibility response is unavailable; mutation remains blocked',
      });
    prisma.technologyOpportunity.findUnique.mockResolvedValue({
      ...payload, id: 'opportunity-1', ownerId: 'creator-1', status: 'PUBLISHED', learningUnitIds: ['11111111-1111-4111-8111-111111111111'],
    });
    prisma.learningUnit.count.mockResolvedValue(1);
    const res = response();

    try {
      await controller.update({
        params: { id: 'opportunity-1' }, body: { ...payload, learningUnitIds: ['11111111-1111-4111-8111-111111111111'] },
        user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {},
      } as any, res);

      expect(res.statusCode).toBe(503);
      expect(prisma.learningUnit.count).not.toHaveBeenCalled();
      expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
    } finally {
      vi.mocked(checkCreatorMutationEligibility).mockReset().mockResolvedValue({ allowed: true });
    }
  });

  it('rejects a published opportunity source that duplicates another published item', async () => {
    const unitId = '11111111-1111-4111-8111-111111111111';
    prisma.technologyOpportunity.findUnique.mockResolvedValue({
      ...payload, id: 'opportunity-1', ownerId: 'creator-1', status: 'PUBLISHED', learningUnitIds: [unitId],
    });
    prisma.learningUnit.count.mockResolvedValue(1);
    prisma.technologyOpportunity.findFirst.mockResolvedValue({ id: 'opportunity-2' });
    const res = response();

    await controller.update({
      params: { id: 'opportunity-1' }, body: { ...payload, learningUnitIds: [unitId] },
      user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {},
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(prisma.technologyOpportunity.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceUrl: payload.sourceUrl, status: 'PUBLISHED', NOT: { id: 'opportunity-1' } },
    }));
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('does not expose operation metadata on the public list', async () => {
    const recentDate = new Date(Date.now() - 60 * 60_000);
    prisma.technologyOpportunity.findMany.mockResolvedValue([{
      ...payload,
      id: 'opportunity-1',
      publishedAt: recentDate,
      status: 'PUBLISHED',
      itemType: 'ARTICLE',
      ownerId: 'creator-1',
      isHidden: false,
      significance: 'MEDIUM',
      lastFetchedAt: null,
      lastSeenAt: null,
      ingestionError: null,
      contentType: 'EDITORIAL',
      sourceKind: 'MANUAL',
      externalId: null,
      canonicalUrl: null,
      provenance: {},
      createdAt: new Date('2026-09-07T00:00:00.000Z'),
      updatedAt: new Date('2026-09-07T00:00:00.000Z'),
    }]);
    prisma.technologyOpportunity.findMany.mockResolvedValueOnce([{
      ...payload,
      id: 'opportunity-1', publishedAt: recentDate, status: 'PUBLISHED', itemType: 'ARTICLE', ownerId: 'creator-1', isHidden: false,
      significance: 'MEDIUM', lastFetchedAt: null, lastSeenAt: null, ingestionError: null, contentType: 'EDITORIAL',
      sourceKind: 'MANUAL', externalId: null, canonicalUrl: null, provenance: {},
      createdAt: new Date('2026-09-07T00:00:00.000Z'), updatedAt: new Date('2026-09-07T00:00:00.000Z'),
    }]).mockResolvedValueOnce([]);
    prisma.technologyOpportunity.count.mockResolvedValue(1);
    prisma.technologySource.findMany.mockResolvedValue([]);
    const res = response();
    await controller.list({ headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.items[0]).not.toHaveProperty('ownerId');
    expect(res.body.data.items[0]).not.toHaveProperty('status');
  });

  it('allows a pending Creator to save a private draft', async () => {
    const { checkCreatorMutationEligibility } = await import('../../src/infrastructure/clients/auth-client.js');
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: true,
      eligibility: {
        eligible: false, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED', credential: null,
        applicationStatus: 'pending', applicationId: 'application-1',
      },
    });
    prisma.technologyOpportunity.create.mockResolvedValue({ ...payload, id: 'opportunity-2', status: 'DRAFT', ownerId: 'creator-1' });
    const res = response();
    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(201);
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', expect.any(String));
  });

  it('loads separate bounded event and repository projections and returns source freshness', async () => {
    const now = new Date();
    const event = {
      ...payload,
      id: 'event-1', slug: 'event-1', publishedAt: new Date(now.getTime() - 60 * 60_000),
      status: 'PUBLISHED', ownerId: null, contentType: 'INGESTED', sourceKind: 'RSS', externalId: 'event-1',
      canonicalUrl: payload.sourceUrl, provenance: { sourceKey: 'news-a' }, lastFetchedAt: now,
      lastSeenAt: now, isHidden: false, ingestionError: null,
    };
    prisma.technologyOpportunity.findMany.mockImplementation(async ({ where }: any) =>
      where.itemType.in ? [] : [event]);
    prisma.technologySource.findMany.mockResolvedValue([{ lastSuccessAt: now, consecutiveFailures: 1 }]);
    const res = response();

    await controller.list({ headers: {}, query: {} } as any, res);

    expect(prisma.technologyOpportunity.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.technologyOpportunity.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ itemType: { notIn: ['REPOSITORY', 'TOOL'] }, publishedAt: expect.any(Object) }),
      take: 240,
    }));
    expect(prisma.technologyOpportunity.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ itemType: { in: ['REPOSITORY', 'TOOL'] }, lastSeenAt: expect.any(Object) }),
      take: 60,
    }));
    expect(res.body.data).toMatchObject({
      total: 1, limit: 10, windowDays: 7, stale: false,
      sourceStatus: { state: 'partial', enabledSources: 1, failedSources: 1, lastSuccessAt: now.toISOString() },
    });
  });

  it('rejects non-http source links', async () => {
    const res = response();
    await controller.create({ body: { ...payload, sourceUrl: 'javascript:alert(1)' }, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(400);
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
  });
});
