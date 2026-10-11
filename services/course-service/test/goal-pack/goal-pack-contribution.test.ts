import { describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchInternalUsersBatch: vi.fn(async () => ({ 'creator-1': { name: 'Creator One', username: 'creator-one' } })),
  fetchInternalInstructors: vi.fn(async () => []),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: ['creator-1'], candidateCount: 1, truncated: false })),
}));
vi.mock('../../src/lib/auth-client.js', () => authMock);

import { GoalPackController } from '../../src/goal-pack/goal-pack.controller.js';
import { creatorContributionContentHash } from '../../src/goal-pack/contribution-review.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

function sourceReference(useBasis?: string) {
  return {
    title: 'HTTP reference',
    uri: 'https://example.test/http',
    version: '2026-10',
    reviewedAt: '2026-10-01T00:00:00.000Z',
    ...(useBasis ? { useBasis } : {}),
  };
}

function unit() {
  return {
    key: 'UNIT_A', title: 'A useful unit', order: 0, conceptKey: 'concept-a',
    summary: 'A sufficiently detailed summary of the unit content.',
    mentalModel: 'A sufficiently detailed mental model of the concept.',
    examples: ['A concrete example.'], counterexamples: ['A concrete counterexample.'],
    misconceptions: ['A common misconception.'], tradeoffs: ['A meaningful tradeoff.'],
    verificationCues: ['A way to verify understanding.'], prerequisiteKeys: [],
    assessmentBlueprint: { claims: [], rubric: [] }, sourceReferences: [sourceReference('ORIGINAL_CREATOR_CONTENT')],
    freshnessAt: '2026-10-01T00:00:00.000Z', estimatedMinutes: 10,
  };
}

const creatorMetadata = {
  schemaVersion: 1,
  author: { kind: 'CREATOR' },
  scopeSummary: 'A standalone guide to HTTP behavior.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Creator attestation', hostingGranted: true,
    retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host this version while available.',
  },
  relations: [],
};

function publicContributionVersion() {
  const metadata = {
    ...creatorMetadata,
    author: { kind: 'CREATOR' as const, id: 'creator-1', displayName: 'Creator One' },
    relations: [{ kind: 'ALTERNATIVE_EXPLANATION' as const, foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-unit-v6', rationale: 'Adds a request recovery explanation.' }],
  };
  const content = {
    id: 'pack-version-1',
    version: 1,
    pack: { key: 'CREATOR_HTTP_PACK', isFoundation: false },
    title: 'Creator HTTP pack',
    description: 'A standalone guide to request recovery.',
    goalId: 'FOUNDATION',
    targetClaims: [],
    requirements: [],
    prerequisites: [],
    sourceReferences: [{ ...sourceReference('REFERENCE_LINK_ONLY'), attribution: 'HTTP reference, linked only.' }],
    contributionMetadata: metadata,
    units: [{
      id: 'unit-v1',
      key: 'UNIT_A',
      title: 'A useful unit',
      order: 0,
      conceptKey: 'http.retry',
      summary: 'A sufficiently detailed summary of the unit content.',
      mentalModel: 'A sufficiently detailed mental model of the concept.',
      examples: ['A concrete example.'],
      counterexamples: ['A concrete counterexample.'],
      misconceptions: ['A common misconception.'],
      tradeoffs: ['A meaningful tradeoff.'],
      verificationCues: ['A way to verify understanding.'],
      prerequisiteKeys: [],
      assessmentBlueprint: { claims: [], rubric: [] },
      workedExample: null,
      practiceItems: [{ key: 'CHECK_1', prompt: 'Choose a response.', expectedAnswer: 'PRIVATE_EXPECTED_ANSWER' }],
      sourceReferences: [{ ...sourceReference('ORIGINAL_CREATOR_CONTENT'), attribution: 'Original Creator content.' }],
      freshnessAt: new Date('2026-10-01T00:00:00.000Z'),
      estimatedMinutes: 10,
      courseId: null,
      courseVersionId: null,
      lessonVersionId: null,
    }],
  };

  return {
    ...content,
    status: 'PUBLISHED',
    publishedAt: new Date('2026-10-01T00:00:00.000Z'),
    internalReview: {
      authority: 'NEXEDU_EDITORIAL',
      reviewerId: 'admin-private-id',
      reviewedAt: '2026-10-02T10:00:00.000Z',
      contentHash: creatorContributionContentHash(content),
      note: 'PRIVATE_EDITORIAL_NOTE',
      relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED', note: 'Private relation review note.' }],
    },
  };
}

const publicEditorialProof = {
  authority: 'NEXEDU_EDITORIAL',
  reviewedAt: '2026-10-02T10:00:00.000Z',
  relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' }],
};

function directDraftBody(contributionMetadata: unknown = creatorMetadata) {
  return {
    key: 'CREATOR_HTTP_PACK', title: 'Creator HTTP pack', goalId: 'FOUNDATION', targetClaims: ['HTTP semantics'],
    requirements: [], prerequisites: [], sourceReferences: [sourceReference('ORIGINAL_CREATOR_CONTENT')], units: [unit()],
    contributionMetadata,
  };
}

function mockPrisma(options: { authorName?: string | null; existing?: unknown } = {}) {
  const versionCreate = vi.fn().mockImplementation(async ({ data }: any) => ({
    id: 'pack-version-1',
    version: data.version,
    status: 'DRAFT',
    contributionMetadata: data.contributionMetadata,
  }));
  const tx: any = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    goalLearningPack: {
      findUnique: vi.fn().mockResolvedValue(options.existing ?? null),
      create: vi.fn().mockImplementation(async ({ data }) => ({ id: 'pack-1', ...data, isFoundation: false })),
      update: vi.fn().mockImplementation(async ({ data }) => ({ id: 'pack-1', ...data, isFoundation: false })),
    },
    goalLearningPackVersion: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: versionCreate,
    },
    courseVersion: { findMany: vi.fn().mockResolvedValue([]) },
  };
  return {
    tx,
    versionCreate,
    prisma: {
      goalLearningPack: { findUnique: vi.fn().mockResolvedValue(options.existing ?? null) },
      instructorProfile: {
        findUnique: vi.fn().mockResolvedValue(options.authorName ? { displayName: options.authorName } : null),
      },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    } as any,
  };
}

describe('Goal pack contribution metadata entry points', () => {
  it('persists metadata through the legacy direct draft endpoint without dropping original Creator source basis', async () => {
    const { prisma, tx, versionCreate } = mockPrisma({ authorName: 'Creator One' });
    const res = response();

    await new GoalPackController(prisma).createPack({
      headers: { 'x-user-id': 'creator-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-direct-metadata' },
      params: {}, query: {}, method: 'POST', url: '/api/goal-packs', body: directDraftBody(),
    } as any, res);

    expect(res.statusCode).toBe(201);
    expect(tx.goalLearningPack.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ ownerId: 'creator-1' }),
    }));
    expect(versionCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        contributionMetadata: { ...creatorMetadata, author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' } },
        sourceReferences: [expect.objectContaining({ useBasis: 'ORIGINAL_CREATOR_CONTENT' })],
      }),
    }));
  });

  it('rejects forged identity and review state on the legacy direct draft endpoint before persistence', async () => {
    const { prisma, versionCreate } = mockPrisma();
    const res = response();

    await new GoalPackController(prisma).createPack({
      headers: { 'x-user-id': 'creator-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-forged-metadata' },
      params: {}, query: {}, method: 'POST', url: '/api/goal-packs',
      body: directDraftBody({ ...creatorMetadata, author: { kind: 'CREATOR', id: 'other', displayName: 'Other' }, internalReview: { status: 'ACCEPTED' } }),
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(versionCreate).not.toHaveBeenCalled();
  });

  it('returns 503 without persistence when the legacy direct endpoint cannot resolve Creator authorship', async () => {
    authMock.fetchInternalUsersBatch.mockResolvedValueOnce({});
    const { prisma, versionCreate } = mockPrisma();
    const res = response();

    await new GoalPackController(prisma).createPack({
      headers: { 'x-user-id': 'creator-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-missing-author' },
      params: {}, query: {}, method: 'POST', url: '/api/goal-packs', body: directDraftBody(),
    } as any, res);

    expect(res.statusCode).toBe(503);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(versionCreate).not.toHaveBeenCalled();
  });

  it('does not let Admin grant maintenance consent in a new Creator-owned revision', async () => {
    const persistedMetadata = {
      ...creatorMetadata,
      author: { kind: 'CREATOR' as const, id: 'creator-1', displayName: 'Creator One' },
    };
    const existing = {
      id: 'pack-1', ownerId: 'creator-1', isFoundation: false,
      versions: [{ status: 'PUBLISHED', contributionMetadata: persistedMetadata }],
    };
    const { prisma, tx, versionCreate } = mockPrisma({ existing });
    tx.goalLearningPackVersion.findFirst.mockResolvedValue({ version: 1, contributionMetadata: persistedMetadata });
    const res = response();

    await new GoalPackController(prisma).createPack({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-maintenance' },
      params: {}, query: {}, method: 'POST', url: '/api/goal-packs',
      body: directDraftBody({
        ...creatorMetadata,
        rights: { ...creatorMetadata.rights, maintenanceAllowed: true },
      }),
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(tx.goalLearningPack.update).not.toHaveBeenCalled();
    expect(versionCreate).not.toHaveBeenCalled();
  });

  it('rejects contribution metadata on the dedicated Admin Foundation create endpoint', async () => {
    const prisma: any = { $transaction: vi.fn() };
    const res = response();
    const controller = new GoalPackController(prisma);

    await controller.createAdminFoundationDraft({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-foundation-create-metadata' },
      user: { userId: 'admin-1', userRole: 'ADMIN' }, params: {}, query: {}, method: 'POST', url: '/api/admin/foundation-packs',
      body: { ...directDraftBody(), changeSummary: 'Create Foundation draft.', contributionMetadata: creatorMetadata },
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects contribution metadata on the dedicated Admin Foundation update endpoint', async () => {
    const prisma: any = { $transaction: vi.fn() };
    const res = response();
    const controller = new GoalPackController(prisma);

    await controller.updateAdminFoundationDraft({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-foundation-update-metadata' },
      user: { userId: 'admin-1', userRole: 'ADMIN' }, params: { versionId: 'foundation-draft-1' }, query: {}, method: 'PUT', url: '/api/admin/foundation-pack-versions/foundation-draft-1',
      body: { ...directDraftBody(), changeSummary: 'Update Foundation draft.', expectedUpdatedAt: new Date().toISOString(), contributionMetadata: creatorMetadata },
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('projects nullable contribution metadata on public Pack list and detail responses', async () => {
    const persistedMetadata = {
      ...creatorMetadata,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
    };
    const version = {
      id: 'pack-version-1',
      pack: { key: 'CREATOR_HTTP_PACK', isFoundation: false },
      title: 'Creator HTTP pack', description: 'A standalone guide', goalId: 'FOUNDATION', version: 1,
      publishedAt: new Date('2026-10-01T00:00:00.000Z'), targetClaims: ['HTTP semantics'], requirements: [], prerequisites: [],
      contributionMetadata: persistedMetadata,
      units: [],
    };
    const prisma: any = {
      goalLearningPackVersion: {
        findMany: vi.fn().mockResolvedValue([version]),
        findFirst: vi.fn().mockResolvedValue(version),
      },
    };
    const controller = new GoalPackController(prisma);
    const listResponse = response();
    const detailResponse = response();

    await controller.listPublishedPacks({ headers: { 'x-trace-id': 'trace-public-list' }, params: {}, query: {}, method: 'GET', url: '/api/goal-packs' } as any, listResponse);
    await controller.getPublishedPack({ headers: { 'x-trace-id': 'trace-public-detail' }, params: { key: 'CREATOR_HTTP_PACK' }, query: {}, method: 'GET', url: '/api/goal-packs/CREATOR_HTTP_PACK' } as any, detailResponse);

    expect(listResponse.body.data[0].contributionMetadata).toEqual(persistedMetadata);
    expect(listResponse.body.data[0].isFoundation).toBe(false);
    expect(detailResponse.body.data.contributionMetadata).toEqual(persistedMetadata);
  });

  it('projects only matching editorial proof on Pack reads and keeps practice answers out of Pack summaries', async () => {
    const version = publicContributionVersion();
    const prisma: any = {
      goalLearningPackVersion: {
        findMany: vi.fn().mockResolvedValue([version]),
        findFirst: vi.fn().mockResolvedValue(version),
      },
    };
    const controller = new GoalPackController(prisma);
    const responses = [response(), response(), response(), response()];

    await controller.listPublicPacks({ headers: {}, params: {}, query: {}, method: 'GET', url: '/api/public/goal-packs' } as any, responses[0]);
    await controller.getPublicPack({ headers: {}, params: { key: 'CREATOR_HTTP_PACK' }, query: {}, method: 'GET', url: '/api/public/goal-packs/CREATOR_HTTP_PACK' } as any, responses[1]);
    await controller.listPublishedPacks({ headers: {}, params: {}, query: {}, method: 'GET', url: '/api/goal-packs' } as any, responses[2]);
    await controller.getPublishedPack({ headers: {}, params: { key: 'CREATOR_HTTP_PACK' }, query: {}, method: 'GET', url: '/api/goal-packs/CREATOR_HTTP_PACK' } as any, responses[3]);

    for (const res of responses) {
      expect(res.statusCode).toBe(200);
      const projectedPack = Array.isArray(res.body.data) ? res.body.data[0] : res.body.data;
      expect(projectedPack.contributionReview).toMatchObject(publicEditorialProof);
      expect(projectedPack.contributionReview).not.toHaveProperty('reviewerId');
      expect(JSON.stringify(projectedPack)).not.toContain('PRIVATE_EDITORIAL_NOTE');
      expect(projectedPack.units[0]).not.toHaveProperty('practiceItems');
      expect(JSON.stringify(projectedPack.units)).not.toContain('PRIVATE_EXPECTED_ANSWER');
    }
  });

  it('projects contribution metadata on the anonymous discovery list and detail responses', async () => {
    const persistedMetadata = {
      ...creatorMetadata,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
    };
    const version = {
      id: 'pack-version-1',
      pack: { key: 'CREATOR_HTTP_PACK', isFoundation: false },
      title: 'Creator HTTP pack', description: 'A standalone guide', goalId: 'FOUNDATION', version: 1,
      status: 'PUBLISHED', publishedAt: new Date('2026-10-01T00:00:00.000Z'), targetClaims: ['HTTP semantics'],
      requirements: [], prerequisites: [], contributionMetadata: persistedMetadata, units: [],
    };
    const prisma: any = {
      goalLearningPackVersion: {
        findMany: vi.fn().mockResolvedValue([version]),
        findFirst: vi.fn().mockResolvedValue(version),
      },
    };
    const controller = new GoalPackController(prisma);
    const listResponse = response();
    const detailResponse = response();

    await controller.listPublicPacks({ headers: { 'x-trace-id': 'trace-anonymous-list' }, params: {}, query: {}, method: 'GET', url: '/api/public/goal-packs' } as any, listResponse);
    await controller.getPublicPack({ headers: { 'x-trace-id': 'trace-anonymous-detail' }, params: { key: 'CREATOR_HTTP_PACK' }, query: {}, method: 'GET', url: '/api/public/goal-packs/CREATOR_HTTP_PACK' } as any, detailResponse);

    expect(listResponse.body.data[0].contributionMetadata).toEqual(persistedMetadata);
    expect(detailResponse.body.data.contributionMetadata).toEqual(persistedMetadata);
  });

  it('keeps legacy public Packs readable with explicit null contribution metadata', async () => {
    const version = {
      id: 'legacy-version', pack: { key: 'LEGACY_PACK', isFoundation: false }, title: 'Legacy Pack', description: null,
      goalId: 'FOUNDATION', version: 1, publishedAt: null, targetClaims: [], requirements: [], prerequisites: [],
      contributionMetadata: null, units: [],
    };
    const prisma: any = {
      goalLearningPackVersion: { findMany: vi.fn().mockResolvedValue([version]) },
    };
    const res = response();

    await new GoalPackController(prisma).listPublishedPacks({ headers: {}, params: {}, query: {}, method: 'GET', url: '/api/goal-packs' } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data[0].contributionMetadata).toBeNull();
    expect(res.body.data[0].isFoundation).toBe(false);
  });

  it('includes Creator contribution portfolio for a zero-Course profile and filters quarantined Packs', async () => {
    const persistedMetadata = {
      ...creatorMetadata,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
    };
    const prisma: any = {
      instructorProfile: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'profile-1', instructorId: 'creator-1', slug: 'creator-one', displayName: 'Creator One',
          headline: null, bio: null, avatar: null, socialLinks: {}, createdAt: new Date(), updatedAt: new Date(),
        }),
      },
      course: {
        aggregate: vi.fn().mockReturnValue('course-stats-query'),
        findMany: vi.fn().mockReturnValue('course-list-query'),
      },
      goalLearningPackVersion: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'pack-v1', version: 1, goalId: 'FOUNDATION', title: 'Creator HTTP pack', description: 'A guide to safe request recovery.',
            publishedAt: new Date('2026-10-01T00:00:00.000Z'), targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [],
            contributionMetadata: persistedMetadata, pack: { key: 'CREATOR_HTTP_PACK' }, units: [],
            internalReview: {
              authority: 'NEXEDU_EDITORIAL', reviewerId: 'admin-private-id', reviewedAt: '2026-10-02T10:00:00.000Z',
              contentHash: creatorContributionContentHash({
                id: 'pack-v1', version: 1, pack: { key: 'CREATOR_HTTP_PACK' }, title: 'Creator HTTP pack', description: 'A guide to safe request recovery.',
                goalId: 'FOUNDATION', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [], contributionMetadata: persistedMetadata, units: [],
              }),
              note: 'PRIVATE_EDITORIAL_NOTE', relationDecisions: [],
            },
          },
          { id: 'quarantined-v1', version: 1, title: 'Quarantined fixture', publishedAt: new Date('2026-10-02T00:00:00.000Z'), contributionMetadata: null, pack: { key: 'P2_CREATOR_PUBLIC_HTTP_RETRY' } },
        ]),
      },
      $transaction: vi.fn().mockResolvedValue([
        { _count: { id: 0 }, _avg: { averageRating: null } },
        [],
      ]),
    };
    const res = response();

    const { InstructorController } = await import('../../src/instructor/instructor.controller.js');
    await new InstructorController(prisma).getInstructorBySlug({
      headers: { 'x-trace-id': 'trace-portfolio' }, params: { slug: 'creator-one' }, query: {}, method: 'GET', url: '/api/instructors/creator-one',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.courseCount).toBe(0);
    expect(res.body.data.contributions).toEqual([{
      versionId: 'pack-v1', key: 'CREATOR_HTTP_PACK', title: 'Creator HTTP pack', version: 1,
      publishedAt: '2026-10-01T00:00:00.000Z', metadata: persistedMetadata,
      review: {
        authority: 'NEXEDU_EDITORIAL',
        reviewedAt: '2026-10-02T10:00:00.000Z',
        contentHash: expect.any(String),
        relationDecisions: [],
      },
    }]);
    expect(res.body.data.contributions[0].review).not.toHaveProperty('reviewerId');
    expect(JSON.stringify(res.body.data.contributions)).not.toContain('PRIVATE_EDITORIAL_NOTE');
    expect(prisma.goalLearningPackVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'PUBLISHED',
        pack: expect.objectContaining({ ownerId: 'creator-1', isFoundation: false }),
        units: { none: { courseId: { not: null } } },
      }),
    }));
  });
});
