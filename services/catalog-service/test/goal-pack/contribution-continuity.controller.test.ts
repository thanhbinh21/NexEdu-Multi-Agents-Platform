import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(async () => ({ eligible: true, role: 'CREATOR', applicationStatus: 'approved', applicationId: 'application-1' })),
}));
vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({
  fetchGoalPackProducerPreflight: vi.fn(async () => ({ available: true, status: 'READY', blockers: [], resolved: { objective: [], practical: [], retrieval: [] } })),
}));

import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

const contributionMetadata = {
  schemaVersion: 1,
  author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
  scopeSummary: 'A standalone guide about safe request recovery.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Creator attestation', hostingGranted: true,
    retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host this published version.',
  },
  relations: [],
};

function contributionUnit(status: 'RETIRED' | 'WITHDRAWN', overrides: Record<string, unknown> = {}) {
  return {
    id: 'unit-v1', courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: 'pack-v1', key: 'REQUEST_RECOVERY', order: 0,
    title: 'Request recovery', conceptKey: 'request.recovery', summary: 'Identify whether a request can safely be repeated.',
    mentalModel: 'A timeout leaves the operation outcome unknown until it is verified.',
    examples: ['Retry an idempotent read after recovery.'], counterexamples: ['Do not retry a payment write blindly.'],
    misconceptions: ['Every timeout means the server did not execute the request.'], tradeoffs: ['Retries recover transient faults but can duplicate writes.'],
    verificationCues: ['Check the operation status before retrying.'], prerequisiteKeys: [], assessmentBlueprint: { claims: [], rubric: [] },
    workedExample: { input: 'request', expectedOutput: 'response', explanation: 'Verify the prior operation before retrying.' },
    practiceItems: [{ key: 'PRACTICE_1', prompt: 'What should be checked?', expectedAnswer: 'operation status' }],
    sourceReferences: [{ title: 'HTTP semantics', uri: 'https://example.com/http', version: '2026', reviewedAt: new Date('2026-10-03T00:00:00Z') }],
    freshnessAt: new Date('2026-10-03T00:00:00Z'), estimatedMinutes: 15,
    packVersion: {
      id: 'pack-v1', packId: 'pack-1', version: 1, status, goalId: 'FOUNDATION', targetClaims: [], requirements: [],
      replacementVersionId: 'pack-v2', withdrawalReason: 'A rights concern is being reviewed.', changeSummary: 'Superseded by an improved explanation.',
      contributionMetadata, pack: { key: 'CREATOR_REQUEST_GUIDE', title: 'Request recovery guide', isFoundation: false },
      ...overrides,
    },
  };
}

function req(unitId = 'unit-v1') {
  return { params: { unitId }, headers: { 'x-trace-id': 'trace-contribution-continuity' } } as any;
}

describe('Creator contribution continuity reads', () => {
  it.each([
    ['public', 'getPublicLearningUnit'],
    ['authenticated', 'getLearningUnit'],
  ] as const)('%s withdrawn Unit returns a body-free continuity tombstone', async (_audience, methodName) => {
    const unit = { ...contributionUnit('WITHDRAWN'), courseId: 'course-1', courseVersionId: 'course-version-1' };
    const prisma: any = {
      learningUnit: {
        findFirst: vi.fn().mockResolvedValueOnce(unit).mockResolvedValueOnce({ id: 'unit-v2', key: 'REQUEST_RECOVERY', title: 'Request recovery, reviewed' }),
      },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue({ id: 'pack-v2', version: 2, status: 'PUBLISHED' }) },
    };
    const res = response();

    await new GoalPackController(prisma)[methodName](req() as any, res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      kind: 'CONTINUITY_NOTICE', id: 'unit-v1', packVersionId: 'pack-v1', key: 'REQUEST_RECOVERY', title: 'Request recovery',
      continuityNotice: {
        status: 'WITHDRAWN', contentAvailable: false, reason: 'A rights concern is being reviewed.',
        replacement: {
          unitId: 'unit-v2', key: 'REQUEST_RECOVERY', title: 'Request recovery, reviewed', version: 2,
          href: '/learn/unit/unit-v2', status: 'PUBLISHED', contentAvailable: true, packVersionId: 'pack-v2',
        },
      },
    });
    for (const field of ['summary', 'mentalModel', 'examples', 'counterexamples', 'workedExample', 'practiceItems', 'sourceReferences']) {
      expect(res.body.data).not.toHaveProperty(field);
    }
    expect(res.body.data.pack.contributionMetadata.author).toEqual(contributionMetadata.author);
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'pack-v2', packId: 'pack-1' }, select: { id: true, version: true, status: true },
    });
  });

  it.each([
    ['public', 'getPublicLearningUnit'],
    ['authenticated', 'getLearningUnit'],
  ] as const)('%s retired Creator Unit remains readable with only its recorded same-pack replacement', async (_audience, methodName) => {
    const unit = contributionUnit('RETIRED');
    const prisma: any = {
      learningUnit: {
        findFirst: vi.fn().mockResolvedValueOnce(unit).mockResolvedValueOnce({ id: 'unit-v2', key: 'REQUEST_RECOVERY', title: 'Request recovery, reviewed' }),
      },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue({ id: 'pack-v2', version: 2, status: 'PUBLISHED' }) },
    };
    const res = response();

    await new GoalPackController(prisma)[methodName](req() as any, res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.kind).toBe('LEARNING_UNIT');
    expect(res.body.data.mentalModel).toBe(unit.mentalModel);
    expect(res.body.data.examples).toEqual(unit.examples);
    expect(res.body.data.practiceItems).toHaveLength(1);
    expect(res.body.data.continuityNotice).toMatchObject({ status: 'RETIRED', contentAvailable: true, replacement: { unitId: 'unit-v2', href: '/learn/unit/unit-v2' } });
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'pack-v2', packId: 'pack-1' }, select: { id: true, version: true, status: true },
    });
  });

  it('does not infer a replacement when the recorded replacement is missing or belongs to another pack', async () => {
    const unit = contributionUnit('WITHDRAWN', { replacementVersionId: 'other-pack-v2' });
    const prisma: any = {
      learningUnit: { findFirst: vi.fn().mockResolvedValueOnce(unit) },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const res = response();

    await new GoalPackController(prisma).getPublicLearningUnit(req() as any, res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.kind).toBe('CONTINUITY_NOTICE');
    expect(res.body.data.continuityNotice.replacement).toBeNull();
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-pack-v2', packId: 'pack-1' }, select: { id: true, version: true, status: true },
    });
    expect(prisma.learningUnit.findFirst).toHaveBeenCalledOnce();
  });

  it('does not link a recorded replacement that has also been withdrawn', async () => {
    const unit = contributionUnit('WITHDRAWN');
    const prisma: any = {
      learningUnit: { findFirst: vi.fn().mockResolvedValueOnce(unit).mockResolvedValueOnce({ id: 'unit-v2', key: unit.key, title: 'Withdrawn replacement' }) },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue({ id: 'pack-v2', version: 2, status: 'WITHDRAWN' }) },
    };
    const res = response();
    await new GoalPackController(prisma).getPublicLearningUnit(req() as any, res as any);
    expect(res.body.data.continuityNotice.replacement).toMatchObject({ status: 'WITHDRAWN', contentAvailable: false, href: null });
    expect(res.body.data).not.toHaveProperty('mentalModel');
  });

  it('serves an exact retired public Creator Pack while key-only reads remain published-only', async () => {
    const retiredVersion = {
      id: 'pack-v1', packId: 'pack-1', version: 1, status: 'RETIRED', goalId: 'FOUNDATION', title: 'Request recovery guide',
      description: 'A standalone contribution.', publishedAt: new Date('2026-10-01T00:00:00Z'), targetClaims: [], requirements: [], prerequisites: [],
      sourceReferences: [], contributionMetadata, internalReview: {}, pack: { key: 'CREATOR_REQUEST_GUIDE', isFoundation: false }, units: [],
    };
    const exactPrisma: any = { goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue(retiredVersion) } };
    const exactResponse = response();
    await new GoalPackController(exactPrisma).getPublicPack({ params: { key: 'CREATOR_REQUEST_GUIDE' }, query: { versionId: 'pack-v1' }, headers: {} } as any, exactResponse);

    expect(exactResponse.statusCode).toBe(200);
    expect(exactResponse.body.data).toMatchObject({ versionId: 'pack-v1', status: 'RETIRED', version: 1 });
    expect(exactPrisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: { in: ['PUBLISHED', 'RETIRED'] }, id: 'pack-v1', pack: { key: 'CREATOR_REQUEST_GUIDE' } },
    }));

    const keyOnlyPrisma: any = { goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue(null) } };
    const keyOnlyResponse = response();
    await new GoalPackController(keyOnlyPrisma).getPublicPack({ params: { key: 'CREATOR_REQUEST_GUIDE' }, query: {}, headers: {} } as any, keyOnlyResponse);

    expect(keyOnlyResponse.statusCode).toBe(404);
    expect(keyOnlyPrisma.goalLearningPackVersion.findFirst).toHaveBeenCalledOnce();

    expect(keyOnlyPrisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'PUBLISHED', pack: { key: 'CREATOR_REQUEST_GUIDE' } },
    }));

    const listPrisma: any = { goalLearningPackVersion: { findMany: vi.fn().mockResolvedValue([]) } };
    const listResponse = response();
    await new GoalPackController(listPrisma).listPublicPacks({ query: {}, headers: {} } as any, listResponse);

    expect(listResponse.body.data).toEqual([]);
    expect(listPrisma.goalLearningPackVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'PUBLISHED' },
    }));
  });

  it('returns only metadata for public and authenticated exact withdrawn Creator Pack tombstones', async () => {
    const withdrawnVersion = {
      id: 'pack-v1', packId: 'pack-1', version: 1, status: 'WITHDRAWN', goalId: 'FOUNDATION', title: 'Request recovery guide',
      description: 'WITHDRAWN_DESCRIPTION_MUST_NOT_LEAK', publishedAt: new Date('2026-10-01T00:00:00Z'), targetClaims: ['WITHDRAWN_CLAIM_MUST_NOT_LEAK'],
      requirements: [], prerequisites: ['WITHDRAWN_PREREQUISITE_MUST_NOT_LEAK'], sourceReferences: [{ uri: 'https://example.com/private-source' }],
      withdrawalReason: 'Rights review requested.', replacementVersionId: 'pack-v2', contributionMetadata, pack: { key: 'CREATOR_REQUEST_GUIDE', isFoundation: false },
    };
    const publicPrisma: any = {
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(withdrawnVersion) },
    };
    const publicResponse = response();
    await new GoalPackController(publicPrisma).getPublicPack({ params: { key: 'CREATOR_REQUEST_GUIDE' }, query: { versionId: 'pack-v1' }, headers: {} } as any, publicResponse);

    expect(publicResponse.statusCode).toBe(200);
    expect(publicResponse.body.data).toMatchObject({
      status: 'WITHDRAWN', versionId: 'pack-v1', key: 'CREATOR_REQUEST_GUIDE', title: 'Request recovery guide',
      description: null, version: 1, notice: 'Rights review requested.', replacementVersionId: 'pack-v2', contributionMetadata: { author: contributionMetadata.author },
      targetClaims: [], prerequisites: [], units: [],
    });
    expect(JSON.stringify(publicResponse.body.data)).not.toContain('WITHDRAWN_DESCRIPTION_MUST_NOT_LEAK');
    expect(JSON.stringify(publicResponse.body.data)).not.toContain('WITHDRAWN_CLAIM_MUST_NOT_LEAK');
    expect(JSON.stringify(publicResponse.body.data)).not.toContain('WITHDRAWN_PREREQUISITE_MUST_NOT_LEAK');
    expect(JSON.stringify(publicResponse.body.data)).not.toContain('private-source');

    const authPrisma: any = { goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(withdrawnVersion) } };
    const authResponse = response();
    await new GoalPackController(authPrisma).getPublishedPack({ params: { key: 'CREATOR_REQUEST_GUIDE' }, query: { versionId: 'pack-v1' }, headers: {} } as any, authResponse);

    expect(authResponse.statusCode).toBe(200);
    expect(authResponse.body.data).toMatchObject({ status: 'WITHDRAWN', versionId: 'pack-v1', contributionMetadata: { author: contributionMetadata.author }, units: [] });
    expect(JSON.stringify(authResponse.body.data)).not.toContain('WITHDRAWN_DESCRIPTION_MUST_NOT_LEAK');
    expect(JSON.stringify(authResponse.body.data)).not.toContain('private-source');
  });
});
