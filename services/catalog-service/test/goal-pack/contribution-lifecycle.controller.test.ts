import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
}));
import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';

const revisionAt = new Date('2026-10-03T10:00:00.000Z');
const sourceReferences = [{
  title: 'HTTP Semantics', uri: 'https://example.test/http', version: '2026-10',
  reviewedAt: '2026-10-03T10:00:00.000Z',
}];
const contributionMetadata = {
  schemaVersion: 1,
  author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
  scopeSummary: 'An optional explanation of request recovery.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Creator attestation', hostingGranted: true,
    retainPublishedVersions: true, maintenanceAllowed: true, terms: 'Retain published revisions with attribution.',
  },
  relations: [],
};
const unit = {
  id: 'unit-1', key: 'REQUEST_RECOVERY', title: 'Recovering a request', order: 0,
  conceptKey: 'request.recovery', summary: 'Choose a safe recovery action after a request fails.',
  mentalModel: 'A timeout leaves the server operation outcome unknown until checked.',
  examples: ['Check an idempotent request before repeating it.'],
  counterexamples: ['Do not blindly repeat a payment write.'],
  misconceptions: ['Every timeout means the server did not process the request.'],
  tradeoffs: ['Retries improve recovery but can duplicate non-idempotent work.'],
  verificationCues: ['Verify the operation outcome before retrying.'], prerequisiteKeys: [],
  assessmentBlueprint: { claims: [], rubric: [] }, workedExample: null, practiceItems: [], sourceReferences,
  freshnessAt: '2026-10-03T10:00:00.000Z', estimatedMinutes: 15,
  courseId: null, courseVersionId: null, lessonVersionId: null,
};

function contributionVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'contribution-v1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION',
    title: 'Request recovery explanation', description: 'An optional Creator contribution.',
    status: 'PUBLISHED', updatedAt: revisionAt, replacementVersionId: 'recorded-replacement-v4',
    withdrawalReason: null, lifecycleEvents: [], ownerId: 'creator-1', targetClaims: [], requirements: [],
    prerequisites: [], sourceReferences, contributionMetadata, internalReview: { authority: 'NEXEDU_EDITORIAL', contentHash: 'reviewed-hash' },
    pack: { id: 'pack-1', ownerId: 'creator-1', isFoundation: false }, units: [unit],
    ...overrides,
  };
}

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

function request(version: ReturnType<typeof contributionVersion>, action: 'withdraw' | 'restore', overrides: {
  actorId?: string; actorRole?: string; expectedUpdatedAt?: string; reason?: string; commandId?: string;
} = {}) {
  const actorId = overrides.actorId ?? 'creator-1';
  const actorRole = overrides.actorRole ?? 'CREATOR';
  return {
    params: { versionId: version.id },
    body: {
      expectedUpdatedAt: overrides.expectedUpdatedAt ?? version.updatedAt.toISOString(),
      reason: overrides.reason ?? `Request ${action} after rights review.`,
      commandId: overrides.commandId ?? `${action}-command-0001`,
    },
    headers: { 'x-user-id': actorId, 'x-user-role': actorRole, 'x-trace-id': `trace-${action}` },
  } as any;
}

function setup(version: ReturnType<typeof contributionVersion>, options: {
  replacement?: { id: string } | null; latestVersion?: number; priorDraft?: any;
} = {}) {
  const order: string[] = [];
  const tx: any = {
    $queryRaw: vi.fn(async () => { order.push('parent-lock'); return []; }),
    goalLearningPackVersion: {
      findUnique: vi.fn(async () => { order.push('version-read'); return version; }),
      findFirst: vi.fn(async (args: any) => {
        if (args.select?.id) { order.push('recorded-replacement-read'); return options.replacement ?? null; }
        if (args.where.id && args.where.packId) { order.push('prior-draft-read'); return options.priorDraft ?? null; }
        order.push('latest-version-read');
        return { version: options.latestVersion ?? 3 };
      }),
      updateMany: vi.fn(async (args: any) => {
        order.push('revision-cas');
        return version.updatedAt.getTime() === args.where.updatedAt.getTime() && version.status === args.where.status
          ? { count: 1 }
          : { count: 0 };
      }),
      create: vi.fn(async ({ data }: any) => { order.push('restore-draft-create'); return { ...data, updatedAt: revisionAt, status: 'DRAFT' }; }),
    },
  };
  const prisma: any = { $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)) };
  return { controller: new GoalPackController(prisma), prisma, tx, order };
}

describe('Creator contribution lifecycle commands', () => {
  beforeEach(() => vi.clearAllMocks());

  it('withdraws the exact current revision under the Pack lock and preserves only the recorded replacement pointer', async () => {
    const version = contributionVersion();
    const replacement = { id: 'recorded-replacement-v4' };
    const s = setup(version, { replacement });
    const res = response();

    await (s.controller as any).withdrawCreatorPackVersion(request(version, 'withdraw'), res);

    expect(res.statusCode).toBe(200);
    expect(s.order).toEqual(['parent-lock', 'version-read', 'recorded-replacement-read', 'revision-cas']);
    expect(s.tx.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'recorded-replacement-v4', packId: 'pack-1' }, select: { id: true },
    });
    expect(s.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: version.id, status: 'PUBLISHED', updatedAt: revisionAt },
      data: expect.objectContaining({ status: 'WITHDRAWN', replacementVersionId: replacement.id }),
    }));
  });

  it('replays the same withdrawal command without a second write', async () => {
    const command = request(contributionVersion(), 'withdraw');
    const version = contributionVersion({
      status: 'WITHDRAWN', withdrawalReason: command.body.reason,
      lifecycleEvents: [{
        action: 'WITHDRAWN', commandId: command.body.commandId, actorId: 'creator-1', actorRole: 'CREATOR',
        expectedUpdatedAt: command.body.expectedUpdatedAt, reason: command.body.reason,
      }],
    });
    const s = setup(version);
    const res = response();

    await (s.controller as any).withdrawCreatorPackVersion(command, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ id: version.id, status: 'WITHDRAWN' });
    expect(s.tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['different reason', { reason: 'A different payload for the same command.' }, 'CREATOR', 'creator-1'],
    ['different expected revision', { expectedUpdatedAt: '2026-10-03T10:00:01.000Z' }, 'CREATOR', 'creator-1'],
    ['different actor', {}, 'ADMIN', 'admin-1'],
  ])('rejects a withdrawal replay with %s', async (_label, overrides, actorRole, actorId) => {
    const originalRequest = request(contributionVersion(), 'withdraw');
    const version = contributionVersion({
      status: 'WITHDRAWN',
      lifecycleEvents: [{
        action: 'WITHDRAWN', commandId: originalRequest.body.commandId, actorId: 'creator-1', actorRole: 'CREATOR',
        expectedUpdatedAt: originalRequest.body.expectedUpdatedAt, reason: originalRequest.body.reason,
      }],
    });
    const s = setup(version);
    const res = response();
    const replay = request(version, 'withdraw', {
      ...overrides, actorRole, actorId, commandId: originalRequest.body.commandId,
      ...(overrides.expectedUpdatedAt ? {} : { expectedUpdatedAt: originalRequest.body.expectedUpdatedAt }),
      ...(overrides.reason ? {} : { reason: originalRequest.body.reason }),
    });

    await (s.controller as any).withdrawCreatorPackVersion(replay, res);

    expect(res.statusCode).toBe(409);
    expect(s.tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
  });

  it('checks ownership before returning a matching withdrawal replay', async () => {
    const original = request(contributionVersion(), 'withdraw');
    const version = contributionVersion({
      status: 'WITHDRAWN',
      lifecycleEvents: [{
        action: 'WITHDRAWN', commandId: original.body.commandId, actorId: 'creator-1', actorRole: 'CREATOR',
        expectedUpdatedAt: original.body.expectedUpdatedAt, reason: original.body.reason,
      }],
    });
    const s = setup(version);
    const res = response();

    await (s.controller as any).withdrawCreatorPackVersion(request(version, 'withdraw', { actorId: 'creator-2', commandId: original.body.commandId, reason: original.body.reason }), res);

    expect(res.statusCode).toBe(403);
    expect(s.tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
  });

  it('restores from the exact source into a new draft, retaining author and rights while clearing review', async () => {
    const version = contributionVersion({ status: 'WITHDRAWN' });
    const s = setup(version, { latestVersion: 4 });
    const res = response();

    await (s.controller as any).restoreCreatorPackVersion(request(version, 'restore'), res);

    expect(res.statusCode).toBe(201);
    expect(s.order).toEqual(['parent-lock', 'version-read', 'latest-version-read', 'revision-cas', 'restore-draft-create']);
    const createData = s.tx.goalLearningPackVersion.create.mock.calls[0][0].data;
    expect(createData).toMatchObject({
      packId: version.packId, version: 5, ownerId: version.ownerId,
      contributionMetadata,
      internalReview: {},
      changeSummary: 'Restored from v1: Request restore after rights review.',
      lifecycleEvents: [expect.objectContaining({ action: 'RESTORE_DRAFT_CREATED', sourceVersionId: version.id })],
    });
    expect(createData.units.create).toHaveLength(1);
    expect(createData.units.create[0]).toMatchObject({ key: unit.key, title: unit.title, courseId: null, courseVersionId: null });
    expect(s.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: version.id, status: 'WITHDRAWN', updatedAt: revisionAt },
    }));
  });

  it('requires saved maintenance consent before an Admin restores a Creator version', async () => {
    const version = contributionVersion({
      status: 'WITHDRAWN',
      contributionMetadata: { ...contributionMetadata, rights: { ...contributionMetadata.rights, maintenanceAllowed: false } },
    });
    const s = setup(version, { latestVersion: 4 });
    const res = response();

    await (s.controller as any).restoreCreatorPackVersion(request(version, 'restore', { actorId: 'admin-1', actorRole: 'ADMIN' }), res);

    expect(res.statusCode).toBe(403);
    expect(s.tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
    expect(s.tx.goalLearningPackVersion.create).not.toHaveBeenCalled();
  });

  it('allows an Admin to restore an exact Creator revision with saved maintenance consent', async () => {
    const version = contributionVersion({ status: 'WITHDRAWN' });
    const s = setup(version, { latestVersion: 4 });
    const res = response();

    await (s.controller as any).restoreCreatorPackVersion(request(version, 'restore', { actorId: 'admin-1', actorRole: 'ADMIN' }), res);

    expect(res.statusCode).toBe(201);
    expect(s.tx.goalLearningPackVersion.create.mock.calls[0][0].data.contributionMetadata).toEqual(contributionMetadata);
  });

  it('replays restore to the original same-Pack draft without creating another revision', async () => {
    const originalRequest = request(contributionVersion({ status: 'WITHDRAWN' }), 'restore');
    const priorDraft = { id: 'restored-v2', packId: 'pack-1', version: 2, status: 'DRAFT', ownerId: 'creator-1' };
    const version = contributionVersion({
      status: 'WITHDRAWN',
      lifecycleEvents: [{
        action: 'RESTORE_DRAFT_CREATED', commandId: originalRequest.body.commandId, createdVersionId: priorDraft.id,
        actorId: 'creator-1', actorRole: 'CREATOR', expectedUpdatedAt: originalRequest.body.expectedUpdatedAt,
        reason: originalRequest.body.reason,
      }],
    });
    const s = setup(version, { priorDraft });
    const res = response();

    await (s.controller as any).restoreCreatorPackVersion(originalRequest, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.data).toMatchObject({ id: priorDraft.id, version: priorDraft.version, status: 'DRAFT' });
    expect(s.order).toEqual(['parent-lock', 'version-read', 'prior-draft-read']);
    expect(s.tx.goalLearningPackVersion.create).not.toHaveBeenCalled();
  });

  it('fails stale withdraw and restore CAS without changing state or creating a draft', async () => {
    const staleAt = new Date(revisionAt.getTime() + 1_000);
    const withdrawn = contributionVersion({ updatedAt: staleAt });
    const withdrawState = setup(withdrawn);
    const withdrawResponse = response();
    await (withdrawState.controller as any).withdrawCreatorPackVersion(request(withdrawn, 'withdraw', { expectedUpdatedAt: revisionAt.toISOString() }), withdrawResponse);

    const retired = contributionVersion({ status: 'RETIRED', updatedAt: staleAt });
    const restoreState = setup(retired);
    const restoreResponse = response();
    await (restoreState.controller as any).restoreCreatorPackVersion(request(retired, 'restore', { expectedUpdatedAt: revisionAt.toISOString() }), restoreResponse);

    expect(withdrawResponse.statusCode).toBe(409);
    expect(restoreResponse.statusCode).toBe(409);
    expect(withdrawState.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledTimes(1);
    expect(restoreState.tx.goalLearningPackVersion.create).not.toHaveBeenCalled();
  });
});
