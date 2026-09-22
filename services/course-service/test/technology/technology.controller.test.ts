import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TechnologyController } from '../../src/technology/technology.controller.js';

vi.mock('../../src/lib/auth-client.js', () => ({
  fetchCreatorEligibility: vi.fn(async () => ({ eligible: true, role: 'CREATOR', applicationStatus: 'approved', applicationId: 'application-1' })),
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

  it('creates a draft without making it public', async () => {
    prisma.technologyOpportunity.create.mockResolvedValue({ ...payload, id: 'opportunity-1', status: 'DRAFT', ownerId: 'creator-1' });
    const res = response();
    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(201);
    expect(prisma.technologyOpportunity.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'DRAFT', ownerId: 'creator-1' }) }));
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
    const { fetchCreatorEligibility } = await import('../../src/lib/auth-client.js');
    vi.mocked(fetchCreatorEligibility).mockResolvedValueOnce({ eligible: false, role: 'CREATOR', applicationStatus: 'pending', applicationId: 'application-1' });
    prisma.technologyOpportunity.findUnique.mockResolvedValue({ ...payload, id: 'opportunity-1', ownerId: 'creator-1', learningUnitIds: ['unit-1'] });
    prisma.learningUnit.count.mockResolvedValue(1);
    const res = response();

    await controller.publish('opportunity-1', { user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);

    expect(res.statusCode).toBe(403);
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('rejects publishing an opportunity without a learning-unit mapping', async () => {
    prisma.technologyOpportunity.findUnique.mockResolvedValue({ ...payload, id: 'opportunity-1', ownerId: 'creator-1', learningUnitIds: [] });
    const res = response();
    await controller.publish('opportunity-1', { user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(422);
    expect(prisma.learningUnit.count).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.update).not.toHaveBeenCalled();
  });

  it('does not expose operation metadata on the public list', async () => {
    prisma.technologyOpportunity.findMany.mockResolvedValue([{
      ...payload,
      id: 'opportunity-1',
      status: 'PUBLISHED',
      ownerId: 'creator-1',
      createdAt: new Date('2026-09-07T00:00:00.000Z'),
      updatedAt: new Date('2026-09-07T00:00:00.000Z'),
    }]);
    prisma.technologyOpportunity.count.mockResolvedValue(1);
    const res = response();
    await controller.list({ headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.items[0]).not.toHaveProperty('ownerId');
    expect(res.body.data.items[0]).not.toHaveProperty('status');
  });

  it('allows a pending Creator to save a private draft', async () => {
    const { fetchCreatorEligibility } = await import('../../src/lib/auth-client.js');
    vi.mocked(fetchCreatorEligibility).mockResolvedValueOnce({ eligible: false, role: 'CREATOR', applicationStatus: 'pending', applicationId: 'application-1' });
    prisma.technologyOpportunity.create.mockResolvedValue({ ...payload, id: 'opportunity-2', status: 'DRAFT', ownerId: 'creator-1' });
    const res = response();
    await controller.create({ body: payload, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(201);
    expect(fetchCreatorEligibility).not.toHaveBeenCalled();
  });

  it('rejects non-http source links', async () => {
    const res = response();
    await controller.create({ body: { ...payload, sourceUrl: 'javascript:alert(1)' }, user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(400);
    expect(prisma.technologyOpportunity.create).not.toHaveBeenCalled();
  });
});
