import { describe, expect, it, vi } from 'vitest';
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(),
  fetchInternalUsersBatch: vi.fn(async () => ({})),
}));
import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';
import { checkCreatorMutationEligibility, fetchInternalUsersBatch } from '../../src/infrastructure/clients/auth-client.js';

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

const creatorContributionDraft = {
  schemaVersion: 1,
  author: { kind: 'CREATOR' },
  scopeSummary: 'A standalone guide to request and response behavior.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT',
    evidenceReference: 'Creator attestation',
    hostingGranted: true,
    retainPublishedVersions: true,
    maintenanceAllowed: false,
    terms: 'Host this version while it remains available.',
  },
  relations: [],
};

describe('Creator goal pack draft lifecycle', () => {
  it('retires legacy draft creation and still blocks a revoked Creator from editing an existing draft', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockClear();
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' });
    const prisma: any = { $transaction: vi.fn() };
    const controller = new GoalPackController(prisma);
    const createResponse = response();
    const updateResponse = response();

    await controller.createCreatorDraft(request({ body: emptyDraft }), createResponse);
    await controller.updateCreatorDraft(request({
      method: 'PUT', params: { versionId: 'version-1' },
      body: { ...emptyDraft, expectedUpdatedAt: new Date().toISOString() },
    }), updateResponse);

    expect(createResponse.statusCode).toBe(410);
    expect(createResponse.body.message).toContain('/instructor/courses');
    expect(updateResponse.statusCode).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(checkCreatorMutationEligibility).toHaveBeenCalledTimes(1);
  });

  it('rejects a stale optimistic save with conflict and leaves units untouched', async () => {
    const updatedAt = new Date('2026-09-20T10:00:00.000Z');
    const events: string[] = [];
    const prisma: any = {
      $queryRaw: vi.fn(async (query: TemplateStringsArray) => { events.push(query.join('')); return []; }),
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => { events.push('version-read'); return { id: 'version-1', packId: 'pack-1', version: 1, status: 'DRAFT', ownerId: 'creator-a', updatedAt, pack: { id: 'pack-1', key: 'FOUNDATION_PACK', ownerId: 'creator-a' } }; }),
        updateMany: vi.fn(async () => { events.push('version-cas'); return { count: 0 }; }),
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
      $queryRaw: vi.fn().mockResolvedValue([]),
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

  it('requires saved maintenance consent before an Admin edits a Creator-owned draft', async () => {
    const persistedMetadata = {
      ...creatorContributionDraft,
      author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
    };
    const updatedAt = new Date('2026-10-03T10:00:00.000Z');
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'version-1', packId: 'pack-1', status: 'DRAFT', updatedAt, contributionMetadata: persistedMetadata,
          pack: { id: 'pack-1', key: 'CREATOR_PACK', ownerId: 'creator-a', isFoundation: false },
        }),
        updateMany: vi.fn(), findUniqueOrThrow: vi.fn(),
      },
      learningUnit: { deleteMany: vi.fn(), createMany: vi.fn() },
      goalLearningPack: { update: vi.fn() },
    };
    const prisma: any = { $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)) };
    const res = response();

    await new GoalPackController(prisma).updateCreatorDraft(request({
      method: 'PUT', params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-maintenance' },
      body: {
        ...emptyDraft, key: 'CREATOR_PACK',
        contributionMetadata: { ...creatorContributionDraft, rights: { ...creatorContributionDraft.rights, maintenanceAllowed: true } },
        expectedUpdatedAt: updatedAt.toISOString(),
      },
    }), res);

    expect(res.statusCode).toBe(403);
    expect(tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
    expect(tx.learningUnit.deleteMany).not.toHaveBeenCalled();
  });

  it('does not let Admin change Creator rights even when maintenance is allowed', async () => {
    const persistedMetadata = {
      ...creatorContributionDraft,
      author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
      rights: { ...creatorContributionDraft.rights, maintenanceAllowed: true },
    };
    const updatedAt = new Date('2026-10-03T10:00:00.000Z');
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'version-1', packId: 'pack-1', status: 'DRAFT', updatedAt, contributionMetadata: persistedMetadata,
          pack: { id: 'pack-1', key: 'CREATOR_PACK', ownerId: 'creator-a', isFoundation: false },
        }),
        updateMany: vi.fn(), findUniqueOrThrow: vi.fn(),
      },
      learningUnit: { deleteMany: vi.fn(), createMany: vi.fn() },
      goalLearningPack: { update: vi.fn() },
    };
    const prisma: any = { $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)) };
    const res = response();

    await new GoalPackController(prisma).updateCreatorDraft(request({
      method: 'PUT', params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-rights' },
      body: {
        ...emptyDraft, key: 'CREATOR_PACK',
        contributionMetadata: { ...creatorContributionDraft, rights: { ...persistedMetadata.rights, terms: 'Changed by Admin.' } },
        expectedUpdatedAt: updatedAt.toISOString(),
      },
    }), res);

    expect(res.statusCode).toBe(403);
    expect(tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
    expect(tx.learningUnit.deleteMany).not.toHaveBeenCalled();
  });

  it('allows a Creator owner to update rights for a future revision', async () => {
    const persistedMetadata = {
      ...creatorContributionDraft,
      author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
    };
    const updatedAt = new Date('2026-10-03T10:00:00.000Z');
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'version-1', packId: 'pack-1', status: 'DRAFT', updatedAt, contributionMetadata: persistedMetadata,
          pack: { id: 'pack-1', key: 'CREATOR_PACK', ownerId: 'creator-a', isFoundation: false },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'version-1', version: 1, status: 'DRAFT', ownerId: 'creator-a', updatedAt, _count: { units: 0 } }),
      },
      learningUnit: { deleteMany: vi.fn() },
      goalLearningPack: { update: vi.fn() },
    };
    const prisma: any = { $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)) };
    const res = response();

    await new GoalPackController(prisma).updateCreatorDraft(request({
      method: 'PUT', params: { versionId: 'version-1' },
      body: {
        ...emptyDraft, key: 'CREATOR_PACK',
        contributionMetadata: { ...creatorContributionDraft, rights: { ...creatorContributionDraft.rights, maintenanceAllowed: true } },
        expectedUpdatedAt: updatedAt.toISOString(),
      },
    }), res);

    expect(res.statusCode).toBe(200);
    expect(tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ contributionMetadata: expect.objectContaining({ rights: expect.objectContaining({ maintenanceAllowed: true }) }) }),
    }));
  });

  it('preserves the original authorship snapshot while an existing draft is edited by Admin', async () => {
    const original = {
      ...creatorContributionDraft,
      author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
      rights: { ...creatorContributionDraft.rights, maintenanceAllowed: true },
    };
    const prisma: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'version-1', packId: 'pack-1', version: 1, status: 'DRAFT', ownerId: 'creator-a', updatedAt: new Date(),
          contributionMetadata: original,
          pack: { id: 'pack-1', key: 'CREATOR_PACK', ownerId: 'creator-a', isFoundation: false },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Creator pack', description: null, status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: new Date(), _count: { units: 0 }, contributionMetadata: { ...original, scopeSummary: 'Updated by editorial administrator.' } }),
      },
      learningUnit: { deleteMany: vi.fn() },
      goalLearningPack: { update: vi.fn() },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(prisma)),
    };
    const res = response();

    await new GoalPackController(prisma).updateCreatorDraft(request({
      method: 'PUT',
      params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-edit' },
      user: { userId: 'admin-1', userRole: 'ADMIN' },
      body: { ...emptyDraft, key: 'CREATOR_PACK', contributionMetadata: { ...creatorContributionDraft, rights: original.rights, scopeSummary: 'Updated by editorial administrator.' }, expectedUpdatedAt: new Date().toISOString() },
    }), res);

    expect(res.statusCode).toBe(200);
    expect(prisma.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        contributionMetadata: expect.objectContaining({
          author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
          scopeSummary: 'Updated by editorial administrator.',
        }),
      }),
    }));
  });
});
