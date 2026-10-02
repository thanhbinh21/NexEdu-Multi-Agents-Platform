import { describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(),
}));
import { GoalPackController } from '../../src/goal-pack/goal-pack.controller.js';
import { checkCreatorMutationEligibility } from '../../src/lib/auth-client.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

function request(overrides: Record<string, unknown> = {}) {
  return {
    params: {},
    headers: { 'x-user-id': 'creator-a', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-draft' },
    query: {},
    method: 'POST',
    url: '/api/creator/goal-packs',
    ...overrides,
  } as any;
}

const emptyDraft = {
  key: 'FOUNDATION_PACK',
  title: 'Foundation pack',
  description: 'A draft pack',
  goalId: 'FOUNDATION',
  targetClaims: [],
  requirements: [],
  prerequisites: [],
  sourceReferences: [],
  units: [],
};

describe('Creator goal pack draft lifecycle', () => {
  it('allows a pending Creator with no credential to prepare a draft', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: true,
      eligibility: {
        eligible: false, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED', credential: null,
        applicationStatus: 'pending', applicationId: 'application-1',
      },
    });
    const version = {
      id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: 'A draft pack',
      status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: new Date(), _count: { units: 0 },
    };
    const tx: any = {
      goalLearningPack: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'pack-1', ownerId: 'creator-a' }),
        update: vi.fn().mockResolvedValue({ id: 'pack-1' }),
      },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue(version) },
    };
    const prisma: any = { $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)) };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({ body: emptyDraft }), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-a', 'CREATOR', 'trace-draft', { allowDraftPreparation: true });
  });

  it('blocks revoked Creator draft create and update before any database access', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockClear();
    vi.mocked(checkCreatorMutationEligibility)
      .mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' })
      .mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' });
    const prisma: any = { $transaction: vi.fn() };
    const controller = new GoalPackController(prisma);
    const createResponse = response();
    const updateResponse = response();

    await controller.createCreatorDraft(request({ body: emptyDraft }), createResponse);
    await controller.updateCreatorDraft(request({
      method: 'PUT', params: { versionId: 'version-1' },
      body: { ...emptyDraft, expectedUpdatedAt: new Date().toISOString() },
    }), updateResponse);

    expect(createResponse.statusCode).toBe(403);
    expect(updateResponse.statusCode).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(checkCreatorMutationEligibility).toHaveBeenCalledTimes(2);
  });

  it('fails closed with 503 when Creator eligibility is unavailable', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    const prisma: any = { $transaction: vi.fn() };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({ body: emptyDraft }), res);

    expect(res.statusCode).toBe(503);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('is idempotent for repeated create requests and does not create a second version', async () => {
    const now = new Date('2026-09-20T10:00:00.000Z');
    const version = {
      id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: 'A draft pack',
      status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: now, _count: { units: 0 },
    };
    const pack = { id: 'pack-1', key: 'FOUNDATION_PACK', title: 'Foundation pack', description: 'A draft pack', ownerId: 'creator-a', versions: [] as any[] };
    const prisma: any = {
      goalLearningPack: {
        findUnique: vi.fn(async () => ({ ...pack, versions: pack.versions })),
        create: vi.fn(async () => pack),
        update: vi.fn(async () => pack),
      },
      goalLearningPackVersion: {
        create: vi.fn(async () => version),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => {
        const result = await callback(prisma);
        if (pack.versions.length === 0) pack.versions.push(version);
        return result;
      },
    };
    const controller = new GoalPackController(prisma);

    const first = response();
    await controller.createCreatorDraft(request({ body: emptyDraft }), first);
    const second = response();
    await controller.createCreatorDraft(request({ body: emptyDraft }), second);

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.body.data.id).toBe('version-1');
    expect(prisma.goalLearningPackVersion.create).toHaveBeenCalledTimes(1);
  });

  it('creates the next draft version under the same owner pack after a published version', async () => {
    const publishedVersion = {
      id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: 'Published content',
      status: 'PUBLISHED', ownerId: 'creator-a', publishedAt: new Date('2026-09-20T10:00:00.000Z'), updatedAt: new Date(), _count: { units: 1 },
    };
    const nextDraft = {
      id: 'version-2', packId: 'pack-1', version: 2, goalId: 'FOUNDATION', title: 'Foundation pack revision', description: 'Revision',
      status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: new Date(), _count: { units: 1 },
    };
    const pack = {
      id: 'pack-1', key: 'FOUNDATION_PACK', title: 'Foundation pack', description: 'Published content', ownerId: 'creator-a',
      versions: [publishedVersion],
    };
    const prisma: any = {
      goalLearningPack: {
        findUnique: vi.fn(async () => pack),
        update: vi.fn(async () => pack),
      },
      goalLearningPackVersion: {
        create: vi.fn(async () => nextDraft),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.createCreatorDraft(request({ body: { ...emptyDraft, title: 'Foundation pack revision' } }), res);

    expect(res.statusCode).toBe(201);
    expect(res.body.data).toMatchObject({ id: 'version-2', version: 2, status: 'DRAFT' });
    expect(prisma.goalLearningPackVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ packId: 'pack-1', version: 2, title: 'Foundation pack revision' }),
    }));
    expect(prisma.goalLearningPack.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'pack-1' }, data: { title: 'Foundation pack revision', description: 'A draft pack' },
    }));
    expect(pack.versions).toEqual([publishedVersion]);
  });

  it('rejects a stale optimistic save with conflict and leaves units untouched', async () => {
    const updatedAt = new Date('2026-09-20T10:00:00.000Z');
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => ({ id: 'version-1', packId: 'pack-1', version: 1, status: 'DRAFT', ownerId: 'creator-a', updatedAt, pack: { id: 'pack-1', key: 'FOUNDATION_PACK', ownerId: 'creator-a' } })),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.updateCreatorDraft(request({
      method: 'PUT',
      url: '/api/creator/goal-pack-versions/version-1',
      params: { versionId: 'version-1' },
      body: { ...emptyDraft, expectedUpdatedAt: updatedAt.toISOString() },
    }), res);

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('tab khác');
  });

  it('blocks cross-owner reads and edits of a draft', async () => {
    const version = { id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: null, status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: new Date(), pack: { key: 'FOUNDATION_PACK', ownerId: 'creator-a' }, units: [] };
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn(async () => version) },
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.getCreatorDraft(request({ params: { versionId: 'version-1' }, headers: { 'x-user-id': 'creator-b', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-owner' } }), res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('pack của mình');
  });

  it('keeps a published version immutable', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => ({ id: 'version-1', packId: 'pack-1', version: 1, status: 'PUBLISHED', ownerId: 'creator-a', updatedAt: new Date(), pack: { id: 'pack-1', key: 'FOUNDATION_PACK', ownerId: 'creator-a' } })),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.updateCreatorDraft(request({ method: 'PUT', params: { versionId: 'version-1' }, body: { ...emptyDraft, expectedUpdatedAt: new Date().toISOString() } }), res);

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('immutable');
  });
});
