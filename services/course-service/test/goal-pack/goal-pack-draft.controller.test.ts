import { describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(),
  fetchInternalUsersBatch: vi.fn(async () => ({})),
}));
import { GoalPackController } from '../../src/goal-pack/goal-pack.controller.js';
import { checkCreatorMutationEligibility, fetchInternalUsersBatch } from '../../src/lib/auth-client.js';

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
      $queryRaw: vi.fn().mockResolvedValue([]),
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
    const events: string[] = [];
    const now = new Date('2026-09-20T10:00:00.000Z');
    const version = {
      id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: 'A draft pack',
      status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: now, _count: { units: 0 },
    };
    const pack = { id: 'pack-1', key: 'FOUNDATION_PACK', title: 'Foundation pack', description: 'A draft pack', ownerId: 'creator-a', versions: [] as any[] };
    const prisma: any = {
      $queryRaw: vi.fn(async (query: TemplateStringsArray) => { events.push(query.join('')); return []; }),
      goalLearningPack: {
        findUnique: vi.fn(async () => { events.push('parent-read'); return { ...pack, versions: pack.versions }; }),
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
    expect(events[0]).toContain('pg_advisory_xact_lock');
    expect(events[1]).toContain('FOR UPDATE');
    expect(events[2]).toBe('parent-read');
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
      $queryRaw: vi.fn().mockResolvedValue([]),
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

  it('binds Creator authorship from the saved profile and round-trips metadata on draft creation', async () => {
    const version = {
      id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Creator pack', description: null,
      status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: new Date(), _count: { units: 0 },
      contributionMetadata: { ...creatorContributionDraft, author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' } },
    };
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPack: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'pack-1', ownerId: 'creator-a', isFoundation: false }),
        update: vi.fn().mockResolvedValue({ id: 'pack-1' }),
      },
      goalLearningPackVersion: { create: vi.fn().mockResolvedValue(version) },
    };
    const prisma: any = {
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(null) },
      instructorProfile: { findUnique: vi.fn().mockResolvedValue({ displayName: 'Mai Nguyen' }) },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({ body: { ...emptyDraft, contributionMetadata: creatorContributionDraft } }), res);

    expect(res.statusCode).toBe(201);
    expect(tx.goalLearningPackVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        contributionMetadata: { ...creatorContributionDraft, author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' } },
      }),
    }));
    expect(res.body.data.contributionMetadata.author).toEqual({ kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' });
    expect(fetchInternalUsersBatch).not.toHaveBeenCalled();
  });

  it('rejects forged authorship or review fields before database writes', async () => {
    const prisma: any = { $transaction: vi.fn(), instructorProfile: { findUnique: vi.fn() } };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({ body: {
      ...emptyDraft,
      contributionMetadata: {
        ...creatorContributionDraft,
        author: { kind: 'CREATOR', id: 'creator-victim', displayName: 'Victim' },
        internalReview: { reviewerId: 'editor-1', contentHash: 'forged' },
      },
    } }), res);

    expect(res.statusCode).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.instructorProfile.findUnique).not.toHaveBeenCalled();
  });

  it('fails closed before writing when the Creator author snapshot is unavailable', async () => {
    vi.mocked(fetchInternalUsersBatch).mockResolvedValueOnce({});
    const prisma: any = {
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(null) },
      instructorProfile: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn(),
    };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({ body: { ...emptyDraft, contributionMetadata: creatorContributionDraft } }), res);

    expect(res.statusCode).toBe(503);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(fetchInternalUsersBatch).toHaveBeenCalledWith(['creator-a'], 'trace-draft');
  });

  it('assigns the platform identity to an Admin generic sample without marking it Foundation', async () => {
    const metadata = {
      ...creatorContributionDraft,
      author: { kind: 'PLATFORM' },
      rights: { ...creatorContributionDraft.rights, basis: 'ORIGINAL_PLATFORM_CONTENT' },
    };
    const version = {
      id: 'version-platform', packId: 'pack-platform', version: 1, goalId: 'FOUNDATION', title: 'Platform sample', description: null,
      status: 'DRAFT', ownerId: 'nexedu-foundation-platform', publishedAt: null, updatedAt: new Date(), _count: { units: 0 },
      contributionMetadata: { ...metadata, author: { kind: 'PLATFORM', id: 'nexedu-foundation-platform', displayName: 'NexEdu' } },
    };
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPack: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'pack-platform', ownerId: 'nexedu-foundation-platform', isFoundation: false }),
        update: vi.fn().mockResolvedValue({ id: 'pack-platform' }),
      },
      goalLearningPackVersion: { create: vi.fn().mockResolvedValue(version) },
    };
    const prisma: any = {
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-platform' },
      user: { userId: 'admin-1', userRole: 'ADMIN' },
      body: { ...emptyDraft, key: 'PLATFORM_SAMPLE', contributionMetadata: metadata },
    }), res);

    expect(res.statusCode).toBe(201);
    expect(tx.goalLearningPack.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ ownerId: 'nexedu-foundation-platform', isFoundation: false }),
    }));
    expect(tx.goalLearningPackVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        ownerId: 'nexedu-foundation-platform',
        contributionMetadata: { ...metadata, author: { kind: 'PLATFORM', id: 'nexedu-foundation-platform', displayName: 'NexEdu' } },
      }),
    }));
  });

  it('does not let Admin grant maintenance consent when creating a new Creator-owned draft', async () => {
    const persistedMetadata = {
      ...creatorContributionDraft,
      author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
    };
    const latest = { id: 'version-1', version: 1, status: 'PUBLISHED', contributionMetadata: persistedMetadata };
    const pack = { id: 'pack-1', key: 'CREATOR_PACK', ownerId: 'creator-a', isFoundation: false, versions: [latest] };
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(pack), create: vi.fn(), update: vi.fn() },
      goalLearningPackVersion: { create: vi.fn() },
    };
    const prisma: any = {
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(pack) },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-maintenance' },
      body: { ...emptyDraft, key: 'CREATOR_PACK', contributionMetadata: {
        ...creatorContributionDraft,
        rights: { ...creatorContributionDraft.rights, maintenanceAllowed: true },
      } },
    }), res);

    expect(res.statusCode).toBe(403);
    expect(tx.goalLearningPackVersion.create).not.toHaveBeenCalled();
    expect(tx.goalLearningPack.update).not.toHaveBeenCalled();
  });

  it('allows an Admin to prepare a Creator revision when saved maintenance consent is true and rights stay unchanged', async () => {
    const persistedMetadata = {
      ...creatorContributionDraft,
      author: { kind: 'CREATOR', id: 'creator-a', displayName: 'Mai Nguyen' },
      rights: { ...creatorContributionDraft.rights, maintenanceAllowed: true },
    };
    const latest = { id: 'version-1', version: 1, status: 'PUBLISHED', contributionMetadata: persistedMetadata };
    const pack = { id: 'pack-1', key: 'CREATOR_PACK', ownerId: 'creator-a', isFoundation: false, versions: [latest] };
    const newVersion = { id: 'version-2', packId: 'pack-1', version: 2, status: 'DRAFT', ownerId: 'creator-a', updatedAt: new Date(), _count: { units: 0 }, contributionMetadata: persistedMetadata };
    const tx: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(pack), update: vi.fn() },
      goalLearningPackVersion: { create: vi.fn().mockResolvedValue(newVersion) },
    };
    const prisma: any = {
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(pack) },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft(request({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-consent' },
      body: { ...emptyDraft, key: 'CREATOR_PACK', contributionMetadata: { ...creatorContributionDraft, rights: persistedMetadata.rights } },
    }), res);

    expect(res.statusCode).toBe(201);
    expect(tx.goalLearningPackVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ contributionMetadata: persistedMetadata, version: 2 }),
    }));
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
