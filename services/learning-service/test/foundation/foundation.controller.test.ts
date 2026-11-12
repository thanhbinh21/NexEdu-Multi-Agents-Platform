import { beforeEach, describe, expect, it, vi } from 'vitest';
const authClientMock = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCatalogSelectionSnapshot: vi.fn(),
  getGoalLearningPackVersionSnapshot: vi.fn(),
  getGoalPackVersionLifecycle: vi.fn(),
  getLearningPathVersionSnapshot: vi.fn(),
  getCurrentSkillFrameworkSnapshot: vi.fn(),
}));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => authClientMock);
import { FoundationController, FoundationFeatureInterceptor } from '../../src/modules/roadmap-knowledge/foundation/foundation.controller.js';
import { getCatalogSelectionSnapshot, getGoalLearningPackVersionSnapshot, getGoalPackVersionLifecycle, getLearningPathVersionSnapshot } from '../../src/infrastructure/clients/course-client.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => {
    result.statusCode = code;
    return result;
  });
  result.json = vi.fn((body: unknown) => {
    result.body = body;
    return body;
  });
  return result;
}

function request(body: unknown, role = 'STUDENT', actorId = 'student-1') {
  return {
    headers: { 'x-trace-id': 'trace-foundation', 'x-idempotency-key': 'review-test-001' },
    params: {},
    query: {},
    body,
    method: 'POST',
    url: '/api/foundation',
    user: { userId: actorId, userRole: role },
  } as any;
}

function foundationPracticePack(status: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN' = 'PUBLISHED', isFoundation = true) {
  return {
    id: 'pack-v5', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', description: null,
    goalId: 'FOUNDATION', version: 5, status, isFoundation, publishedAt: '2026-09-30T00:00:00.000Z',
    targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [],
    units: [{ id: 'unit-v5', key: 'WEB_API_UI_STATES', courseId: null, courseVersionId: null, lessonVersionId: null, practiceItems: [{ key: 'STATE_CHECK' }] }],
  };
}

function foundationPracticeAttemptInput(overrides: Record<string, unknown> = {}) {
  return {
    packVersionId: 'pack-v5', unitId: 'unit-v5', unitKey: 'WEB_API_UI_STATES', practiceKey: 'STATE_CHECK',
    response: 'EMPTY', selfReportedCorrect: false, idempotencyKey: 'practice-attempt-001',
    ...overrides,
  };
}

describe('FoundationController', () => {
  let prisma: any;
  let goalJourney: any;
  let controller: FoundationController;

  beforeEach(() => {
    vi.mocked(getCatalogSelectionSnapshot).mockReset();
    prisma = {
      goalPlan: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: 'resumed-plan', userId: 'student-1', status: 'ACTIVE' }),
        create: vi.fn().mockResolvedValue({ id: 'plan-1', userId: 'student-1', status: 'ACTIVE' }),
        findFirst: vi.fn(),
        findMany: vi.fn(),
      },
      learningJourneyEvent: {
        create: vi.fn().mockResolvedValue({ id: 'event-1' }),
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn(),
      },
      practicalTask: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn().mockResolvedValue({ id: 'task-1', status: 'DRAFT' }) },
      foundationPracticeAttempt: {
        findFirst: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({ id: 'foundation-attempt-1', attemptedAt: new Date('2026-10-01T00:00:00.000Z') }),
      },
      practicalSubmission: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue({ id: 'submission-1', status: 'APPROVED', score: 85 }),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      practicalReview: {
        create: vi.fn().mockResolvedValue({ id: 'review-1', reviewerId: 'instructor-1', score: 85, reviewVersion: 1, status: 'ACTIVE' }),
        update: vi.fn().mockResolvedValue({ id: 'review-0', status: 'SUPERSEDED' }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      masteryEvidence: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({ id: 'evidence-1' }),
      },
      spacedReviewItem: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn().mockResolvedValue({ id: 'review-1', lastCorrect: true }),
      },
      retrievalDefinition: { findMany: vi.fn() },
      spacedReviewAttempt: { create: vi.fn().mockResolvedValue({ id: 'attempt-1' }), findUnique: vi.fn() },
      enrollment: { findFirst: vi.fn().mockResolvedValue(null) },
      $executeRawUnsafe: vi.fn().mockResolvedValue(0),
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };
    goalJourney = { getCurrent: vi.fn() };
    authClientMock.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
    controller = new FoundationController(prisma, undefined, goalJourney);
  });

  it('saves a claimless catalog selection from the exact owner snapshot without pinning a legacy path or pack', async () => {
    const snapshot = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java-backend', catalogVersion: 1,
      title: 'Java Backend', mode: 'INTERVIEW', roleKey: 'java-backend', compositionHash: 'hash-catalog-v1',
      status: 'PUBLISHED', notice: null,
      modules: [{ key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], references: [{ packVersionId: 'foundation-v6', unitId: 'java-unit-1', unitKey: 'JAVA_TYPES' }], canStart: true }],
    };
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(snapshot as any);
    const input = {
      catalogSelection: { catalogVersionId: 'catalog-v1', mode: 'INTERVIEW', roleKey: 'java-backend', focus: 'ownership', focusModuleKey: 'java-basics' },
      expectedActivePlanId: null,
      idempotencyKey: 'catalog-save-001',
    };
    const res = response();

    await controller.saveGoal(request(input), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(hashtext($1))', 'student-1');
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledWith('catalog-v1', { throwOnUnavailable: true });
    expect(getGoalLearningPackVersionSnapshot).not.toHaveBeenCalled();
    expect(prisma.goalPlan.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      goalId: 'INTERVIEW', catalogSelection: { ...snapshot, focus: 'ownership', focusModuleKey: 'java-basics' },
    }) }));
    const saved = prisma.goalPlan.create.mock.calls[0]?.[0].data;
    expect(saved).not.toHaveProperty('packVersionId');
    expect(saved).not.toHaveProperty('pathVersionId');
    expect(saved).not.toHaveProperty('requirementHash');
    expect(saved).not.toHaveProperty('knowledgeStatePolicyVersion');
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
    expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      eventType: 'GOAL_SELECTED', dedupeKey: 'student-1:M3_GOAL:catalog-save-001',
    }) }));
  });

  it('rejects a focus module that is not actionable in the exact owner snapshot', async () => {
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java-backend', catalogVersion: 1,
      title: 'Java Backend', mode: 'KNOWLEDGE', compositionHash: 'hash-catalog-v1', status: 'PUBLISHED',
      modules: [{ key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], references: [{ packVersionId: 'foundation-v6', unitId: 'java-unit-1', unitKey: 'JAVA_TYPES' }], canStart: true }],
    } as any);
    const res = response();

    await controller.saveGoal(request({
      catalogSelection: { catalogVersionId: 'catalog-v1', mode: 'KNOWLEDGE', topicKey: 'java', focusModuleKey: 'forged-module' },
      expectedActivePlanId: null,
      idempotencyKey: 'catalog-invalid-focus-001',
    }), res);

    expect(res.statusCode).toBe(400);
    expect(prisma.goalPlan.create).not.toHaveBeenCalled();
  });

  it('returns the saved plan on a retry with the same catalog idempotency key', async () => {
    const snapshot = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java-backend', catalogVersion: 1,
      title: 'Java Backend', mode: 'KNOWLEDGE', topicKey: 'java', compositionHash: 'hash-catalog-v1',
      status: 'PUBLISHED', notice: null,
      modules: [{ key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], references: [{ packVersionId: 'foundation-v6', unitId: 'java-unit-1', unitKey: 'JAVA_TYPES' }], canStart: true }],
    };
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(snapshot as any);
    const input = {
      catalogSelection: { catalogVersionId: 'catalog-v1', mode: 'KNOWLEDGE', topicKey: 'java' },
      expectedActivePlanId: null,
      idempotencyKey: 'catalog-save-retry-001',
    };
    const first = response();
    await controller.saveGoal(request(input), first);
    expect(first.statusCode).toBe(201);

    const createdEvent = prisma.learningJourneyEvent.create.mock.calls[0]?.[0].data;
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1', userId: 'student-1', status: 'ACTIVE' });
    prisma.learningJourneyEvent.findUnique.mockResolvedValue({
      goalPlanId: 'plan-1', metadata: { payloadHash: createdEvent.metadata.payloadHash },
    });
    const retry = response();
    await controller.saveGoal(request(input), retry);

    expect(retry.statusCode).toBe(200);
    expect(retry.body.data).toEqual(expect.objectContaining({ id: 'plan-1' }));
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledTimes(1);
    expect(prisma.goalPlan.create).toHaveBeenCalledTimes(1);
  });

  it('rejects catalog selections without any actionable module', async () => {
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({
      schemaVersion: 1, catalogVersionId: 'catalog-empty', catalogKey: 'java-backend', catalogVersion: 1,
      title: 'Java Backend', mode: 'KNOWLEDGE', compositionHash: 'empty-hash', status: 'PUBLISHED', modules: [
        { key: 'planned', title: 'Planned', order: 0, prerequisites: [], references: [], canStart: false },
      ],
    } as any);
    const res = response();

    await controller.saveGoal(request({
      catalogSelection: { catalogVersionId: 'catalog-empty', mode: 'KNOWLEDGE' },
      expectedActivePlanId: null,
      idempotencyKey: 'catalog-empty-001',
    }), res);

    expect(res.statusCode).toBe(409);
    expect(prisma.goalPlan.create).not.toHaveBeenCalled();
  });

  it('rejects mixed catalog and legacy pins before resolving or saving a selection', async () => {
    const res = response();
    await controller.saveGoal(request({
      catalogSelection: { catalogVersionId: 'catalog-v1', mode: 'KNOWLEDGE', topicKey: 'java' },
      packVersionId: 'pack-v1',
    }), res);
    expect(res.statusCode).toBe(400);
    expect(getCatalogSelectionSnapshot).not.toHaveBeenCalled();
    expect(prisma.goalPlan.create).not.toHaveBeenCalled();
  });

  it('rejects catalog selection metadata outside the owner slug contract', async () => {
    const res = response();
    await controller.saveGoal(request({
      catalogSelection: { catalogVersionId: 'catalog-v1', mode: 'KNOWLEDGE', topicKey: 'java_topic' },
      expectedActivePlanId: null,
      idempotencyKey: 'catalog-invalid-topic-001',
    }), res);
    expect(res.statusCode).toBe(400);
    expect(getCatalogSelectionSnapshot).not.toHaveBeenCalled();
    expect(prisma.goalPlan.create).not.toHaveBeenCalled();
  });

  it('projects exact catalog lifecycle into history without a latest-version fallback', async () => {
    const saved = (catalogVersionId: string) => ({ schemaVersion: 1, catalogVersionId, catalogKey: 'java', catalogVersion: 1, title: 'Java', mode: 'KNOWLEDGE', compositionHash: `hash-${catalogVersionId}`, status: 'PUBLISHED', modules: [] });
    prisma.goalPlan.findMany.mockResolvedValue([
      { id: 'retired-plan', catalogSelection: saved('catalog-retired') },
      { id: 'withdrawn-plan', catalogSelection: saved('catalog-withdrawn') },
      { id: 'missing-plan', catalogSelection: saved('catalog-missing') },
    ]);
    vi.mocked(getCatalogSelectionSnapshot).mockImplementation(async (id) => id === 'catalog-missing' ? null : ({
      ...saved(id), status: id === 'catalog-retired' ? 'RETIRED' : 'WITHDRAWN', notice: id === 'catalog-withdrawn' ? 'Correction requested.' : null,
    } as any));
    const res = response();

    await controller.goalHistory(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'retired-plan', catalogLifecycle: expect.objectContaining({ status: 'RETIRED' }), resumeAllowed: true }),
      expect.objectContaining({ id: 'withdrawn-plan', catalogLifecycle: expect.objectContaining({ status: 'WITHDRAWN', notice: 'Correction requested.' }), resumeAllowed: false }),
      expect.objectContaining({ id: 'missing-plan', catalogLifecycle: expect.objectContaining({ status: 'MISSING' }), resumeAllowed: false }),
    ]));
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledTimes(3);
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledWith('catalog-missing', { throwOnUnavailable: true });
  });

  it('replays a prior catalog resume before consulting changed owner lifecycle', async () => {
    const selection = { schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1, title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'hash-v1', status: 'PUBLISHED', modules: [] };
    const target = { id: 'catalog-plan', userId: 'student-1', goalId: 'FOUNDATION', catalogSelection: selection, status: 'ARCHIVED' };
    prisma.goalPlan.findFirst.mockResolvedValue(target);
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({ ...selection, status: 'WITHDRAWN' } as any);
    prisma.learningJourneyEvent.findUnique.mockResolvedValue({
      goalPlanId: 'catalog-plan', metadata: { command: { expectedActivePlanId: null, idempotencyKey: 'resume-catalog-replay-001' } },
    });
    const req = request({ expectedActivePlanId: null, idempotencyKey: 'resume-catalog-replay-001' });
    req.params = { planId: 'catalog-plan' };
    const res = response();

    await controller.resumeGoal(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual(expect.objectContaining({ id: 'catalog-plan' }));
    expect(getCatalogSelectionSnapshot).not.toHaveBeenCalled();
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
    expect(prisma.learningJourneyEvent.create).not.toHaveBeenCalled();
  });

  it('does not resume a withdrawn catalog selection and retains the saved plan', async () => {
    const selection = { schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1, title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'hash-v1', status: 'PUBLISHED', modules: [] };
    const target = { id: 'catalog-plan', userId: 'student-1', goalId: 'FOUNDATION', catalogSelection: selection, status: 'ARCHIVED' };
    prisma.goalPlan.findFirst.mockResolvedValue(target);
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({ ...selection, status: 'WITHDRAWN', notice: 'Correction requested.' } as any);
    const req = request({ expectedActivePlanId: null, idempotencyKey: 'resume-catalog-001' });
    req.params = { planId: 'catalog-plan' };
    const res = response();

    await controller.resumeGoal(req, res);

    expect(res.statusCode).toBe(409);
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledWith('catalog-v1', { throwOnUnavailable: true });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
    expect(prisma.learningJourneyEvent.create).not.toHaveBeenCalled();
  });

  it('projects withdrawal reason and replacement and disables history resume', async () => {
    prisma.goalPlan.findMany.mockResolvedValue([
      { id: 'withdrawn-plan', userId: 'student-1', packVersionId: 'pack-v5', status: 'ARCHIVED' },
      { id: 'retired-plan', userId: 'student-1', packVersionId: 'pack-v4', status: 'ARCHIVED' },
      { id: 'missing-plan', userId: 'student-1', packVersionId: 'missing-version', status: 'ARCHIVED' },
    ]);
    vi.mocked(getGoalPackVersionLifecycle).mockImplementation(async (id) => id === 'missing-version' ? null : id === 'pack-v5'
      ? { id, packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', version: 5, status: 'WITHDRAWN', contentAvailable: false, reason: 'Correction requires a replacement.', replacement: { id: 'pack-v6', version: 6, title: 'Web/API Foundation', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', status: 'PUBLISHED', contentAvailable: true } }
      : { id, packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', version: 4, status: 'RETIRED', contentAvailable: true, reason: null, replacement: { id: 'pack-v6', version: 6, title: 'Web/API Foundation', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', status: 'PUBLISHED', contentAvailable: true } });
    const res = response();

    await controller.goalHistory(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'withdrawn-plan', resumeAllowed: false, packLifecycle: expect.objectContaining({ status: 'WITHDRAWN', reason: 'Correction requires a replacement.', replacement: expect.objectContaining({ id: 'pack-v6', version: 6 }) }) }),
      expect.objectContaining({ id: 'retired-plan', resumeAllowed: true, packLifecycle: expect.objectContaining({ status: 'RETIRED', contentAvailable: true }) }),
      expect.objectContaining({ id: 'missing-plan', resumeAllowed: false, packLifecycle: null }),
    ]));
    expect(prisma.goalPlan.findMany).toHaveBeenCalledWith({ where: { userId: 'student-1' }, orderBy: { updatedAt: 'desc' } });
  });

  it('keeps goal history unavailable during a lifecycle owner outage', async () => {
    prisma.goalPlan.findMany.mockResolvedValue([{ id: 'plan-1', userId: 'student-1', packVersionId: 'pack-v5' }]);
    vi.mocked(getGoalPackVersionLifecycle).mockRejectedValue(new Error('Course lifecycle unavailable'));
    const res = response();

    await controller.goalHistory(request(undefined), res);

    expect(res.statusCode).toBe(503);
    expect(res.body.message).toBe('Goal history unavailable; retry');
  });

  it('checks current lifecycle after acquiring the user lock and rejects a stale withdrawn resume', async () => {
    const order: string[] = [];
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'withdrawn-plan', userId: 'student-1', packVersionId: 'pack-v5', status: 'ARCHIVED' });
    prisma.$executeRawUnsafe.mockImplementation(async () => { order.push('lock'); return 0; });
    vi.mocked(getGoalPackVersionLifecycle).mockImplementation(async () => {
      order.push('lifecycle');
      return {
        id: 'pack-v5', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', version: 5,
        status: 'WITHDRAWN', contentAvailable: false, reason: 'Correction requires a replacement.',
        replacement: { id: 'pack-v6', version: 6, title: 'Web/API Foundation', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', status: 'PUBLISHED', contentAvailable: true },
      };
    });
    const req = request({ expectedActivePlanId: 'active-plan', idempotencyKey: 'resume-withdrawn-v5' });
    req.params = { planId: 'withdrawn-plan' };
    const res = response();

    await controller.resumeGoal(req, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('Correction requires a replacement.');
    expect(res.body.message).toContain('Web/API Foundation · v6');
    expect(order).toEqual(['lock', 'lifecycle']);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
    expect(getGoalLearningPackVersionSnapshot).not.toHaveBeenCalled();
  });

  it('allows an existing owner pin to resume a retired version', async () => {
    prisma.goalPlan.findFirst
      .mockResolvedValueOnce({ id: 'retired-plan', userId: 'student-1', packVersionId: 'pack-v5', status: 'ARCHIVED' })
      .mockResolvedValueOnce({ id: 'active-plan', userId: 'student-1', status: 'ACTIVE' });
    vi.mocked(getGoalPackVersionLifecycle).mockResolvedValue({
      id: 'pack-v5', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', version: 5,
      status: 'RETIRED', contentAvailable: true, reason: null,
      replacement: { id: 'pack-v6', version: 6, title: 'Web/API Foundation', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', status: 'PUBLISHED', contentAvailable: true },
    });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack('RETIRED') as any);
    const req = request({ expectedActivePlanId: 'active-plan', idempotencyKey: 'resume-retired-v5' });
    req.params = { planId: 'retired-plan' };
    const res = response();

    await controller.resumeGoal(req, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.goalPlan.updateMany).toHaveBeenCalledWith({ where: { userId: 'student-1', status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
    expect(prisma.goalPlan.update).toHaveBeenCalledWith({ where: { id: 'retired-plan' }, data: { status: 'ACTIVE' } });
    expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ goalPlanId: 'retired-plan', eventType: 'GOAL_RESUMED' }) }));
  });

  it('rejects resume when the owner snapshot does not match the pinned version ID', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-v5', userId: 'student-1', packVersionId: 'pack-v5', status: 'ARCHIVED' });
    vi.mocked(getGoalPackVersionLifecycle).mockResolvedValue({
      id: 'pack-v5', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', version: 5,
      status: 'PUBLISHED', contentAvailable: true, reason: null, replacement: null,
    });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({ ...foundationPracticePack(), id: 'other-version' } as any);
    const req = request({ expectedActivePlanId: null, idempotencyKey: 'resume-version-mismatch' });
    req.params = { planId: 'plan-v5' };
    const res = response();

    await controller.resumeGoal(req, res);

    expect(res.statusCode).toBe(409);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('lists creator-owned practical references without exposing learner submissions', async () => {
    prisma.practicalTask.findMany.mockResolvedValue([{ id: 'task-1', createdBy: 'creator-1', status: 'PUBLISHED', title: 'Retry exercise' }]);
    const res = response();

    await controller.listCreatorTasks(request(undefined, 'CREATOR', 'creator-1'), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual([{ id: 'task-1', createdBy: 'creator-1', status: 'PUBLISHED', title: 'Retry exercise' }]);
    expect(prisma.practicalTask.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { createdBy: 'creator-1' },
      select: expect.not.objectContaining({ submissions: expect.anything() }),
    }));
  });

  it('includes the exact pinned practical producer when listing learner tasks', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      requirementSnapshot: [{
        skillKeys: [],
        criteria: [{ source: 'PRACTICAL', producerVersionId: 'pinned-task-1' }],
      }],
    });
    prisma.practicalTask.findMany.mockResolvedValue([{ id: 'pinned-task-1', status: 'PUBLISHED' }]);
    const req = request(undefined);
    req.query = { goalId: 'TECHNOLOGY_UPDATE' };
    const res = response();

    await controller.listTasks(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual([{ id: 'pinned-task-1', status: 'PUBLISHED' }]);
    expect(prisma.practicalTask.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: 'PUBLISHED',
        goalId: 'TECHNOLOGY_UPDATE',
        OR: [{ id: { in: ['pinned-task-1'] } }],
      },
      include: { submissions: { where: { userId: 'student-1' }, orderBy: { attemptNumber: 'desc' }, take: 1 } },
    }));
  });

  it('adapts the legacy recommendation route from the canonical learning journey', async () => {
    const generatedAt = '2026-09-27T00:00:00.000Z';
    goalJourney.getCurrent.mockResolvedValue({
      status: 'READY',
      goalPlanId: 'plan-1',
      actionPolicyVersion: 'goal-action-v1',
      nextAction: {
        action: 'TAKE_KNOWLEDGE_CHECK',
        targetType: 'KNOWLEDGE_CHECK',
        targetId: 'check-v2',
        reasonCode: 'KNOWLEDGE_CHECK_REQUIRED',
        estimatedMinutes: 10,
        blockingClaimKeys: ['claim-1'],
        generatedAt,
      },
    });
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1', userId: 'student-1', goalId: 'FOUNDATION', status: 'ACTIVE' });
    const res = response();

    await controller.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(goalJourney.getCurrent).toHaveBeenCalledWith('student-1');
    expect(res.body.data).toMatchObject({
      action: 'TAKE_KNOWLEDGE_CHECK',
      targetType: 'KNOWLEDGE_CHECK',
      targetId: 'check-v2',
      reasonCode: 'KNOWLEDGE_CHECK_REQUIRED',
      blockingClaimKeys: ['claim-1'],
      policyVersion: 'goal-action-v1',
      generatedAt,
      goalPlan: { id: 'plan-1' },
    });
    expect(prisma.enrollment.findFirst).not.toHaveBeenCalled();
    expect(prisma.practicalSubmission.findFirst).not.toHaveBeenCalled();
    expect(prisma.spacedReviewItem.findFirst).not.toHaveBeenCalled();
  });

  it.each([
    {
      action: 'LEARN_UNIT',
      reasonCode: 'SELF_CHECK_TRY_FIRST',
      reason: 'Thử tự kiểm tra trước; đọc lại mô hình khi cần.',
    },
    {
      action: 'LEARN_UNIT',
      reasonCode: 'FOUNDATION_READ_FIRST',
      reason: 'Đọc mô hình và tự kiểm tra để tiếp tục.',
    },
    {
      action: 'LEARN_UNIT',
      reasonCode: 'SELF_CHECK_NEEDS_REVISIT',
      reason: 'Xem lại lời giải và thử lại phần cần ôn.',
    },
    {
      action: 'NO_ACTION',
      reasonCode: 'SELF_PRACTICE_RECORDED_NOT_MASTERY',
      reason: 'Đã đi qua lượt tự luyện. Bạn có thể đọc lại hoặc chọn nhu cầu khác; tự kiểm tra không tạo mastery hay VERIFIED.',
    },
    {
      action: 'BLOCKED',
      reasonCode: 'OUTSIDE_COVERAGE',
      reason: 'Trọng tâm này chưa có trong phạm vi gói. Chọn một outcome được hỗ trợ hoặc khám phá các lựa chọn có giới hạn.',
    },
  ] as const)('uses reasonCode-specific recommendation copy for $reasonCode', async ({ action, reasonCode, reason }) => {
    goalJourney.getCurrent.mockResolvedValue({
      status: 'READY',
      nextAction: {
        action,
        targetType: 'LEARNING_UNIT',
        targetId: 'unit-1',
        reasonCode,
        estimatedMinutes: 10,
        blockingClaimKeys: [],
        generatedAt: '2026-09-27T00:00:00.000Z',
      },
    });
    const res = response();

    await controller.nextRecommendation(request(undefined), res);

    expect(res.body.data).toMatchObject({ action, reasonCode, reason });
  });

  it('fails clearly when the canonical learning journey resolver is unavailable', async () => {
    const unavailableController = new FoundationController(prisma);
    const res = response();

    await unavailableController.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(503);
    expect(res.body.message).toBe('Learning journey capability is unavailable');
  });

  it('rejects a guided projection that changed goal during its owner read', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'expected-goal' });
    goalJourney.getCurrent.mockResolvedValue({ status: 'READY', goalPlanId: 'new-goal', packVersionId: 'pack-v6' });
    const req = request(undefined);
    req.query = { goalPlanId: 'expected-goal', packVersionId: 'pack-v6' };
    const res = response();
    await controller.currentLearningJourney(req, res);
    expect(res.statusCode).toBe(409);
    expect(res.body.data).toBeNull();
  });

  it('resolves a catalog journey for a Unit pack referenced by the active selection', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1,
      title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'catalog-hash', status: 'PUBLISHED',
      modules: [{ key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], canStart: true,
        references: [{ packVersionId: 'pack-v5', unitId: 'unit-v5', unitKey: 'WEB_API_UI_STATES' }] }],
    };
    prisma.goalPlan.findFirst.mockImplementation(async ({ where }: any) => where?.packVersionId ? null : ({
      id: 'catalog-plan', status: 'ACTIVE', packVersionId: null, catalogSelection: selection,
    }));
    goalJourney.getCurrent.mockResolvedValue({
      status: 'READY', mode: 'CATALOG_SELECTION', goalPlanId: 'catalog-plan', catalogSelection: selection,
      modules: [{ ...selection.modules[0], status: 'AVAILABLE', progression: 'NOT_STARTED', attempted: 0, totalAttempts: 5 }],
    });
    const req = request(undefined);
    req.query = { goalPlanId: 'catalog-plan', packVersionId: 'pack-v5' };
    const res = response();

    await controller.currentLearningJourney(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ mode: 'CATALOG_SELECTION', goalPlanId: 'catalog-plan' });
    expect(goalJourney.getCurrent).toHaveBeenCalledWith('student-1');
  });

  it('rejects a catalog journey request for a pack outside its active selection', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1,
      title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'catalog-hash', status: 'PUBLISHED', modules: [],
    };
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'catalog-plan', status: 'ACTIVE', packVersionId: null, catalogSelection: selection });
    goalJourney.getCurrent.mockResolvedValue({ status: 'READY', mode: 'CATALOG_SELECTION', goalPlanId: 'catalog-plan', catalogSelection: selection, modules: [] });
    const req = request(undefined);
    req.query = { goalPlanId: 'catalog-plan', packVersionId: 'unrelated-pack' };
    const res = response();

    await controller.currentLearningJourney(req, res);

    expect(res.statusCode).toBe(409);
  });

  it('preserves mastery evidence when the knowledge-state projection is ready', async () => {
    const verifiedAt = new Date('2026-09-22T10:00:00.000Z');
    prisma.masteryEvidence.findMany.mockResolvedValue([{
      id: 'evidence-1',
      userId: 'student-1',
      sourceType: 'PRACTICAL_TASK',
      skillKey: 'nexedu-demo.command-safety',
      score: 85,
      claimLevel: null,
      verifiedAt,
      createdAt: verifiedAt,
    }]);
    const readyController = new FoundationController(prisma, {
      getCurrent: vi.fn().mockResolvedValue({ status: 'READY', projections: [] }),
    } as any);
    const res = response();

    await readyController.getMastery(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.evidence).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'evidence-1', sourceType: 'PRACTICAL_TASK', verifiedAt }),
    ]));
    expect(res.body.data.bySkill).toEqual([
      { skillKey: 'nexedu-demo.command-safety', items: expect.any(Array) },
    ]);
    expect(prisma.masteryEvidence.findMany).toHaveBeenCalledWith({
      where: { userId: 'student-1' },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('does not infer mastery from unscoped evidence when published requirements are missing', async () => {
    prisma.masteryEvidence.findMany.mockResolvedValue([{
      id: 'legacy-evidence', skillKey: 'retry', sourceType: 'ASSESSMENT', score: 100,
      claimLevel: 4, verifiedAt: new Date(),
    }]);
    const scopedController = new FoundationController(prisma, {
      getCurrent: vi.fn().mockResolvedValue({ status: 'NEEDS_PUBLISHED_PACK', projections: [] }),
    } as any);
    const res = response();
    await scopedController.getMastery(request(undefined), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.evidence).toHaveLength(1);
    expect(res.body.data.projections).toEqual([]);
    expect(res.body.data.knowledgeState.status).toBe('NEEDS_PUBLISHED_PACK');
  });

  it('returns a non-ready skill-gap state without fabricating projections', async () => {
    const scopedController = new FoundationController(prisma, {
      getCurrent: vi.fn().mockResolvedValue({ status: 'NEEDS_PUBLISHED_PACK', goalPlanId: null, projections: [] }),
    } as any);
    const res = response();

    await scopedController.currentGaps(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      goalPlanId: null,
      projections: [],
      knowledgeState: { status: 'NEEDS_PUBLISHED_PACK' },
    });
  });

  it('archives the active goal and records a GOAL_SELECTED journey event atomically', async () => {
    const res = response();

    await controller.saveGoal(request({
      goalId: 'FOUNDATION',
      timeframe: 'THREE_MONTHS',
      experience: 'SOME_EXPERIENCE',
    }), res);

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(prisma.goalPlan.updateMany).toHaveBeenCalledWith({
      where: { userId: 'student-1', status: 'ACTIVE' },
      data: { status: 'ARCHIVED' },
    });
    expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ eventType: 'GOAL_SELECTED', goalPlanId: 'plan-1' }),
    }));
  });

  it('provisions a published retrieval definition idempotently without creating evidence', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-version-1', packKey: 'PACK', title: 'Pack', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: new Date().toISOString(),
      targetClaims: ['claim-a'], prerequisites: [], sourceReferences: [], units: [],
      requirements: [{ claimKey: 'claim-a', description: 'Claim', conceptKeys: [], skillKeys: ['backend.retry'], unitKeys: ['UNIT_A'], criteria: [{ key: 'claim-a.retrieval', source: 'RETRIEVAL', producerVersionId: 'retrieval-definition-1', retrievalItemIds: ['retrieval-definition-1'] }] }],
    });
    prisma.retrievalDefinition.findMany.mockResolvedValue([{ id: 'retrieval-definition-1', status: 'PUBLISHED', purpose: 'DELAYED_RECALL', skillKey: 'backend.retry', prompt: 'Explain the boundary', expectedAnswer: 'Use an explicit idempotency key.', itemVersion: 'v1', schedulerVersion: 'fixed-v2', gradingPolicyVersion: 'deterministic-v1' }]);
    const res = response();

    await controller.saveGoal(request({ goalId: 'FOUNDATION', timeframe: 'THREE_MONTHS', experience: 'SOME_EXPERIENCE', packVersionId: 'pack-version-1' }), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.spacedReviewItem.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_sourceType_sourceId: { userId: 'student-1', sourceType: 'GOAL_PACK_RETRIEVAL', sourceId: 'retrieval-definition-1' } },
      create: expect.objectContaining({ purpose: 'DELAYED_RECALL', outcomeItem: false, sourceId: 'retrieval-definition-1' }),
    }));
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
  });

  it('does not provision learner retrieval state when the pinned definition is withdrawn', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-version-1', packKey: 'PACK', title: 'Pack', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: new Date().toISOString(),
      targetClaims: ['claim-a'], prerequisites: [], sourceReferences: [], units: [],
      requirements: [{ claimKey: 'claim-a', description: 'Claim', conceptKeys: [], skillKeys: ['backend.retry'], unitKeys: ['UNIT_A'], criteria: [{ key: 'claim-a.retrieval', source: 'RETRIEVAL', producerVersionId: 'retrieval-definition-1', retrievalItemIds: ['retrieval-definition-1'] }] }],
    });
    prisma.retrievalDefinition.findMany.mockResolvedValue([{ id: 'retrieval-definition-1', status: 'WITHDRAWN', purpose: 'DELAYED_RECALL', skillKey: 'backend.retry', prompt: 'Explain the boundary', expectedAnswer: 'Use an explicit idempotency key.', itemVersion: 'v1', schedulerVersion: 'fixed-v2', gradingPolicyVersion: 'deterministic-v1' }]);
    const res = response();

    await controller.saveGoal(request({ goalId: 'FOUNDATION', timeframe: 'THREE_MONTHS', experience: 'SOME_EXPERIENCE', packVersionId: 'pack-version-1' }), res);

    expect(res.statusCode).toBe(409);
    expect(prisma.spacedReviewItem.upsert).not.toHaveBeenCalled();
  });

  it('returns a 503 envelope when the learning foundation safe-off flag is enabled', async () => {
    const previous = process.env.LEARNING_FOUNDATION_ENABLED;
    process.env.LEARNING_FOUNDATION_ENABLED = 'false';
    try {
      const res = response();
      const interceptor = new FoundationFeatureInterceptor();
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { 'x-trace-id': 'trace-safe-off' } }),
          getResponse: () => res,
        }),
      } as any;

      await (await import('rxjs')).firstValueFrom(interceptor.intercept(context, { handle: vi.fn() } as any));

      expect(res.statusCode).toBe(503);
      expect(res.body).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-safe-off' });
    } finally {
      if (previous === undefined) delete process.env.LEARNING_FOUNDATION_ENABLED;
      else process.env.LEARNING_FOUNDATION_ENABLED = previous;
    }
  });

  it.each([
    { label: 'an unsuccessful owner envelope', body: { success: false, code: 200, data: { id: 'student-1', status: 'ACTIVE' } } },
    { label: 'a missing owner envelope code', body: { success: true, data: { id: 'student-1', status: 'ACTIVE' } } },
    { label: 'a mismatched owner envelope code', body: { success: true, code: 403, data: { id: 'student-1', status: 'ACTIVE' } } },
    { label: 'a mismatched owner identity', body: { success: true, code: 200, data: { id: 'other-student', status: 'ACTIVE' } } },
    { label: 'an unknown owner status', body: { success: true, code: 200, data: { id: 'student-1', status: 'DELETED' } } },
    { label: 'a malformed owner status', body: { success: true, code: 200, data: { id: 'student-1', status: ['ACTIVE'] } } },
  ])('fails closed when Auth returns $label', async ({ body }) => {
    const { firstValueFrom, of } = await import('rxjs');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue(body),
    } as never);
    const res = response();
    const nextHandle = vi.fn(() => of('continued'));
    const interceptor = new FoundationFeatureInterceptor();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ ...request({}, 'LEARNER', 'student-1'), url: '/api/goal-plans/history' }),
        getResponse: () => res,
      }),
    } as any;

    try {
      await firstValueFrom(interceptor.intercept(context, { handle: nextHandle } as any));

      expect(res.statusCode).toBe(503);
      expect(res.body).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-foundation' });
      expect(nextHandle).not.toHaveBeenCalled();
      expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('x-trace-id')).toBe('trace-foundation');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it.each([
    { status: 'ACTIVE', code: null },
    { status: 'SUSPENDED', code: 403 },
    { status: 'BANNED', code: 403 },
  ])('accepts only active accounts for private Foundation routes ($status)', async ({ status, code }) => {
    const { firstValueFrom, of } = await import('rxjs');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ success: true, code: 200, data: { id: 'student-1', status } }),
    } as never);
    const res = response();
    const nextHandle = vi.fn(() => of('continued'));
    const interceptor = new FoundationFeatureInterceptor();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ ...request({}, 'LEARNER', 'student-1'), url: '/api/goal-plans/history' }),
        getResponse: () => res,
      }),
    } as any;

    try {
      await firstValueFrom(interceptor.intercept(context, { handle: nextHandle } as any));

      if (code === null) {
        expect(res.statusCode).toBe(0);
        expect(nextHandle).toHaveBeenCalledOnce();
      } else {
        expect(res.statusCode).toBe(code);
        expect(res.body).toMatchObject({ success: false, code, data: null, trace_id: 'trace-foundation' });
        expect(nextHandle).not.toHaveBeenCalled();
      }
      expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('/internal/users/student-1'), expect.objectContaining({
        headers: expect.any(Headers),
      }));
      expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('x-trace-id')).toBe('trace-foundation');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('does not persist arbitrary browser journey events', async () => {
    const res = response();

    await controller.recordJourneyEvent(request({
      eventType: 'FAKE_METRIC',
      entityType: 'ENROLLMENT',
      entityId: 'enrollment-1',
    }), res);

    expect(res.statusCode).toBe(410);
    expect(res.body).toMatchObject({ success: false, code: 410 });
    expect(prisma.learningJourneyEvent.create).not.toHaveBeenCalled();
  });

  it('turns an approved practical submission into mastery evidence for every mapped skill', async () => {
    prisma.practicalSubmission.findUnique.mockResolvedValue({
      id: 'submission-1',
      taskId: 'task-1',
      submissionUserId: 'student-1',
      task: {
        createdBy: 'instructor-1',
        skillKeys: ['web.html', 'web.css'],
        rubric: [
          { key: 'html', skillKey: 'web.html', weight: 1 },
          { key: 'css', skillKey: 'web.css', weight: 1 },
        ],
      },
      userId: 'student-1',
    });
    prisma.practicalReview.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'review-1', reviewerId: 'instructor-1', score: 85, reviewVersion: 1, status: 'ACTIVE', rubricResult: { html: { score: 85 }, css: { score: 85 } } },
      ]);
    const res = response();

    await controller.reviewSubmission(request({ score: 85, reviewNotes: 'Pass', rubricResult: { html: { score: 85 }, css: { score: 85 } } }, 'CREATOR', 'instructor-1'), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prisma.masteryEvidence.create).toHaveBeenCalledTimes(2);
    expect(prisma.masteryEvidence.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ skillKey: 'web.html', score: 85, sourceType: 'PRACTICAL_TASK', verifiedAt: null }),
    }));
  });

  it('records only the first practical submission event when a learner resubmits', async () => {
    prisma.practicalTask.findUnique.mockResolvedValue({ id: 'task-1', status: 'PUBLISHED', goalId: 'FOUNDATION' });
    prisma.practicalSubmission.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ attemptNumber: 1 });
    prisma.practicalSubmission.create
      .mockResolvedValueOnce({ id: 'submission-1', attemptNumber: 1 })
      .mockResolvedValueOnce({ id: 'submission-2', attemptNumber: 2 });
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1' });
    prisma.learningJourneyEvent.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'event-1' });

    const first = response();
    await controller.submitTask(request({ textContent: 'A sufficiently detailed practical submission for the task.' }), first);
    const second = response();
    await controller.submitTask(request({ textContent: 'A second sufficiently detailed practical submission for the task.' }), second);

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(prisma.learningJourneyEvent.create).toHaveBeenCalledTimes(1);
  });

  it('replays a practical submission for the same idempotency key without creating a second attempt', async () => {
    const prior = { id: 'submission-1', taskId: 'task-1', userId: 'student-1', attemptNumber: 1 };
    prisma.practicalTask.findUnique.mockResolvedValue({ id: 'task-1', status: 'PUBLISHED' });
    prisma.practicalSubmission.findUnique.mockResolvedValue(prior);

    const res = response();
    await controller.submitTask(request({ textContent: 'The same logical submission is retried safely.' }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual(prior);
    expect(prisma.practicalSubmission.create).not.toHaveBeenCalled();
  });

  it('pins task and rubric snapshots when a learner submits practical work', async () => {
    prisma.practicalTask.findUnique.mockResolvedValue({
      id: 'task-1',
      status: 'PUBLISHED',
      goalId: 'FOUNDATION',
      definitionVersion: 'task-v3',
      rubricVersion: 'rubric-v2',
      skillKeys: ['backend.retry'],
      rubric: [{ key: 'reasoning', skillKey: 'backend.retry', weight: 1, description: 'Explain the retry boundary' }],
    });
    prisma.practicalSubmission.findFirst.mockResolvedValue(null);
    prisma.practicalSubmission.create.mockResolvedValue({ id: 'submission-1', attemptNumber: 1 });
    prisma.goalPlan.findFirst.mockResolvedValue(null);
    prisma.learningJourneyEvent.findFirst.mockResolvedValue(null);

    const res = response();
    await controller.submitTask(request({ textContent: 'The retry key prevents duplicate side effects.' }), res);

    expect(prisma.practicalSubmission.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        taskDefinitionVersion: 'task-v3',
        rubricVersion: 'rubric-v2',
        skillKeysSnapshot: ['backend.retry'],
        rubricSnapshot: [{ key: 'reasoning', skillKey: 'backend.retry', weight: 1, description: 'Explain the retry boundary' }],
      }),
    }));
  });

  it('preserves historical independent decisions when the task owner reviews', async () => {
    prisma.practicalSubmission.findUnique.mockResolvedValue({
      id: 'submission-1',
      taskId: 'task-1',
      userId: 'student-1',
      status: 'SUBMITTED',
      task: { createdBy: 'instructor-1', skillKeys: ['web.html'] },
      reviews: [],
    });
    prisma.practicalReview.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { reviewerId: 'instructor-1', score: 80, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} },
        { reviewerId: 'admin-1', score: 85, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} },
      ]);

    const second = response();
    await controller.reviewSubmission(request({ score: 80, reviewNotes: 'Task owner review', rubricResult: {} }, 'CREATOR', 'instructor-1'), second);

    expect(prisma.practicalReview.create).toHaveBeenCalledTimes(1);
    expect(prisma.practicalReview.create).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ submissionId: 'submission-1', reviewerId: 'instructor-1', reviewVersion: 1 }),
    }));
    expect(prisma.practicalSubmission.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'APPROVED', score: 83 }),
    }));
    expect(second.body).toMatchObject({ success: true });
    expect(authClientMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('instructor-1', 'CREATOR', 'trace-foundation');
  });

  it('blocks Creator practical task creation after credential revoke before writing', async () => {
    const creatorRole = 'CREATOR';
    authClientMock.checkCreatorMutationEligibility.mockResolvedValueOnce({
      allowed: false,
      statusCode: 403,
      message: 'Creator account or credential is not eligible for mutation',
    });
    const res = response();

    await controller.createTask(request({
      title: 'Retry behavior task',
      brief: 'Explain a bounded retry policy with a concrete failure example.',
      skillKeys: ['backend.retry'],
      rubric: [{ key: 'reasoning', label: 'Reasoning', weight: 1, description: 'Explains the retry boundary' }],
    }, creatorRole, 'creator-1'), res);

    expect(res.statusCode).toBe(403);
    expect(prisma.practicalTask.create).not.toHaveBeenCalled();
    expect(authClientMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', creatorRole, 'trace-foundation');
  });

  it('fails closed on eligibility outage for Creator practical task creation', async () => {
    const creatorRole = 'CREATOR';
    authClientMock.checkCreatorMutationEligibility.mockResolvedValueOnce({
      allowed: false,
      statusCode: 503,
      message: 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    const res = response();

    await controller.createTask(request({
      title: 'Retry behavior task',
      brief: 'Explain a bounded retry policy with a concrete failure example.',
      skillKeys: ['backend.retry'],
      rubric: [{ key: 'reasoning', label: 'Reasoning', weight: 1, description: 'Explains the retry boundary' }],
    }, creatorRole, 'creator-1'), res);

    expect(res.statusCode).toBe(503);
    expect(prisma.practicalTask.create).not.toHaveBeenCalled();
  });

  it('creates a practical task when the Creator credential is active', async () => {
    const res = response();
    await controller.createTask(request({
      title: 'Retry behavior task',
      brief: 'Explain a bounded retry policy with a concrete failure example.',
      skillKeys: ['backend.retry'],
      rubric: [{ key: 'reasoning', label: 'Reasoning', weight: 1, description: 'Explains the retry boundary' }],
    }, 'CREATOR', 'creator-1'), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.practicalTask.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ title: 'Retry behavior task', createdBy: 'creator-1' }),
    }));
  });

  it.each([
    ['CREATOR', 403],
    ['CREATOR', 503],
  ] as const)('blocks %s practical review before write when eligibility returns %i', async (creatorRole, statusCode) => {
    authClientMock.checkCreatorMutationEligibility.mockResolvedValueOnce({
      allowed: false,
      statusCode,
      message: statusCode === 403
        ? 'Creator account or credential is not eligible for mutation'
        : 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    prisma.practicalSubmission.findUnique.mockResolvedValue({
      id: 'sub-1', taskId: 'task-1', userId: 'student-1', status: 'SUBMITTED',
      task: { createdBy: 'creator-1', skillKeys: ['backend.retry'], rubric: [] }, reviews: [],
    });
    const res = response();

    await controller.reviewSubmission(request({ score: 85, rubricResult: {} }, creatorRole, 'creator-1'), res);

    expect(res.statusCode).toBe(statusCode);
    expect(prisma.practicalReview.create).not.toHaveBeenCalled();
    expect(prisma.practicalSubmission.update).not.toHaveBeenCalled();
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
  });

  it('appends a reviewer correction and supersedes the previous decision', async () => {
    const submission = {
      id: 'submission-1', taskId: 'task-1', userId: 'student-1', status: 'SUBMITTED',
      task: { createdBy: 'instructor-1', skillKeys: [], rubric: [] }, reviews: [],
    };
    prisma.practicalSubmission.findUnique.mockResolvedValue(submission);
    prisma.practicalReview.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'review-1', reviewerId: 'instructor-1', score: 60, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} }])
      .mockResolvedValueOnce([{ id: 'review-1', reviewerId: 'instructor-1', score: 60, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} }])
      .mockResolvedValueOnce([{ id: 'review-2', reviewerId: 'instructor-1', score: 80, reviewVersion: 2, status: 'ACTIVE', rubricResult: {} }]);
    prisma.practicalReview.create.mockImplementation(async ({ data }: any) => ({ id: `review-${data.reviewVersion}`, ...data, status: 'ACTIVE' }));

    await controller.reviewSubmission(request({ score: 60, rubricResult: {} }, 'CREATOR', 'instructor-1'), response());
    const corrected = response();
    await controller.reviewSubmission(request({ score: 80, rubricResult: {} }, 'CREATOR', 'instructor-1'), corrected);

    expect(prisma.practicalReview.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ reviewVersion: 2, supersedesReviewId: 'review-1' }) }));
    expect(prisma.practicalReview.update).toHaveBeenCalledWith({ where: { id: 'review-1' }, data: { status: 'SUPERSEDED' } });
    expect(corrected.body).toMatchObject({ success: true, data: { status: 'APPROVED' } });
  });

  it('marks large reviewer disagreement as REVIEW_CONFLICT without creating mastery evidence', async () => {
    prisma.practicalSubmission.findUnique.mockResolvedValue({
      id: 'submission-conflict', taskId: 'task-1', userId: 'student-1', status: 'SUBMITTED',
      task: { createdBy: 'instructor-1', skillKeys: ['web.html'], rubric: [{ key: 'html', skillKey: 'web.html', weight: 1 }] }, reviews: [],
    });
    prisma.practicalReview.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'review-a', reviewerId: 'instructor-1', score: 95, reviewVersion: 1, status: 'ACTIVE', rubricResult: { html: { score: 95 } } },
        { id: 'review-b', reviewerId: 'admin-1', score: 40, reviewVersion: 1, status: 'ACTIVE', rubricResult: { html: { score: 40 } } },
      ]);

    const res = response();
    await controller.reviewSubmission(request({ score: 95, rubricResult: { html: { score: 95 } } }, 'CREATOR', 'instructor-1'), res);

    expect(res.body).toMatchObject({ success: true, data: { status: 'REVIEW_CONFLICT', agreementReady: false } });
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
  });

  it('returns reviewer disagreement metadata in the practical queue', async () => {
    prisma.practicalSubmission.findMany.mockResolvedValue([{
      id: 'submission-conflict',
      status: 'REVIEW_CONFLICT',
      task: { createdBy: 'instructor-1' },
      reviews: [
        { reviewerId: 'instructor-1', score: 95, reviewVersion: 1, status: 'ACTIVE', rubricResult: { html: { score: 95 } } },
        { reviewerId: 'admin-1', score: 40, reviewVersion: 1, status: 'ACTIVE', rubricResult: { html: { score: 40 } } },
      ],
    }]);

    const res = response();
    await controller.practicalReviewQueue(request({}, 'CREATOR', 'instructor-1'), res);

    expect(res.body).toMatchObject({ success: true, data: [{ reviewCount: 2, scoreSpread: 55, criterionSpread: 55 }] });
  });

  it('records a delayed-recall attempt without rescheduling it as training', async () => {
    prisma.spacedReviewItem.findFirst.mockResolvedValue({
      id: 'review-1',
      userId: 'student-1',
      expectedAnswer: 'remembered',
      intervalDays: 1,
      repetitions: 1,
      easeFactor: 2.5,
      cohort: { delayedRecallAt: new Date(Date.now() - 60_000) },
    });

    const res = response();
    await controller.answerReview(request({ isCorrect: false, response: 'remembered' }), res);

    expect(res.statusCode).toBe(200);
    expect(prisma.spacedReviewAttempt.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ itemId: 'review-1', attemptType: 'DELAYED_RECALL', isCorrect: true }),
    }));
    expect(prisma.spacedReviewItem.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'review-1' },
      data: expect.objectContaining({ lastCorrect: true }),
    }));
    expect(prisma.spacedReviewItem.update.mock.calls[0][0].data).not.toHaveProperty('repetitions');
    expect(res.body.data.grading).toMatchObject({ attemptType: 'DELAYED_RECALL', nextDueAt: null });
  });

  it('keeps completed delayed-recall items out of the retrieval queue', async () => {
    prisma.spacedReviewItem.findMany.mockResolvedValue([]);

    await controller.reviewQueue(request({}, 'STUDENT', 'student-1'), response());

    expect(prisma.spacedReviewItem.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({
                purpose: 'DELAYED_RECALL',
                dueAt: expect.objectContaining({ lte: expect.any(Date) }),
                attempts: { none: { attemptType: 'DELAYED_RECALL', isCorrect: true } },
              }),
            ]),
          }),
        ]),
      }),
    }));
  });

  it('schedules recovery 1 day later when delayed-recall attempt is incorrect', async () => {
    prisma.spacedReviewItem.findFirst.mockResolvedValue({
      id: 'delayed-review-1',
      userId: 'student-1',
      expectedAnswer: 'idempotency key',
      purpose: 'DELAYED_RECALL',
      intervalDays: 1,
      repetitions: 2,
      dueAt: new Date('2026-09-08T00:00:00.000Z'),
      cohort: null,
    });
    prisma.spacedReviewItem.update.mockResolvedValue({
      id: 'delayed-review-1',
      purpose: 'DELAYED_RECALL',
      lastCorrect: false,
    });

    const res = response();
    await controller.answerReview(request({ response: 'wrong answer' }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.grading).toMatchObject({
      isCorrect: false,
      attemptType: 'DELAYED_RECALL',
    });
    expect(prisma.spacedReviewItem.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'delayed-review-1' },
      data: expect.objectContaining({
        lastCorrect: false,
        repetitions: 0,
        intervalDays: 1,
        dueAt: expect.any(Date),
      }),
    }));
  });

  it('returns server feedback and stores retrieval policy snapshots', async () => {
    const dueAt = new Date('2026-09-08T00:00:00.000Z');
    prisma.spacedReviewItem.findFirst.mockResolvedValue({
      id: 'review-1',
      userId: 'student-1',
      expectedAnswer: 'idempotency key',
      purpose: 'TRAINING',
      itemVersion: 'item-v2',
      schedulerVersion: 'fixed-v2',
      gradingPolicyVersion: 'deterministic-v1',
      intervalDays: 1,
      repetitions: 0,
      easeFactor: 2.5,
      dueAt,
      cohort: null,
    });
    prisma.spacedReviewItem.update.mockResolvedValue({
      id: 'review-1',
      purpose: 'TRAINING',
      dueAt: new Date('2026-09-08T00:00:00.000Z'),
      lastCorrect: true,
    });

    const res = response();
    await controller.answerReview(request({ response: ' Idempotency   Key ' }), res);

    expect(res.body).toMatchObject({
      success: true,
      data: { grading: { isCorrect: true, serverGraded: true, attemptType: 'TRAINING', schedulerVersion: 'fixed-v2', replayed: false } },
    });
    expect(res.body.data.item).not.toHaveProperty('expectedAnswer');
    expect(prisma.spacedReviewAttempt.create).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ purpose: 'TRAINING', itemVersion: 'item-v2', schedulerVersion: 'fixed-v2', graderVersion: 'deterministic-v1', idempotencyKey: 'review-test-001' }),
    }));
  });

  it('replays an idempotent retrieval response without creating another attempt', async () => {
    prisma.spacedReviewItem.findFirst.mockResolvedValue({
      id: 'review-1',
      userId: 'student-1',
      expectedAnswer: 'idempotency key',
      purpose: 'TRAINING',
      schedulerVersion: 'fixed-v2',
      dueAt: new Date('2026-09-08T00:00:00.000Z'),
      cohort: null,
    });
    prisma.spacedReviewAttempt.findUnique.mockResolvedValue({
      id: 'attempt-1',
      itemId: 'review-1',
      userId: 'student-1',
      isCorrect: true,
      serverGraded: true,
      attemptType: 'TRAINING',
      graderVersion: 'deterministic-v1',
      schedulerVersion: 'fixed-v2',
    });

    const res = response();
    await controller.answerReview(request({ response: 'idempotency key' }), res);

    expect(res.body).toMatchObject({ success: true, data: { grading: { replayed: true, isCorrect: true } } });
    expect(prisma.spacedReviewAttempt.create).not.toHaveBeenCalled();
  });

  it('rejects a new retrieval response without an idempotency key', async () => {
    const req = request({ response: 'idempotency key' });
    delete req.headers['x-idempotency-key'];
    const res = response();

    await controller.answerReview(req, res);

    expect(res.body).toMatchObject({ success: false, code: 400 });
    expect(prisma.spacedReviewAttempt.create).not.toHaveBeenCalled();
  });

  it('does not trust browser correctness when deterministic grading cannot decide', async () => {
    prisma.spacedReviewItem.findFirst.mockResolvedValue({
      id: 'review-1',
      userId: 'student-1',
      expectedAnswer: 'idempotency key',
      intervalDays: 1,
      repetitions: 0,
      easeFactor: 2.5,
      cohort: null,
    });

    await controller.answerReview(request({ isCorrect: true, response: 'longer timeout' }), response());

    expect(prisma.spacedReviewAttempt.create).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ isCorrect: false, serverGraded: false }),
    }));
  });

  it('denies practical review when caller is a student with 403', async () => {
    const res = response();
    await controller.reviewSubmission(request({ score: 85, rubricResult: {} }, 'STUDENT', 'student-1'), res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('Yêu cầu quyền Creator hoặc Admin');
    expect(prisma.practicalReview.create).not.toHaveBeenCalled();
  });

  it('denies cross-owner practical review when creator does not own the task with 403', async () => {
    prisma.practicalSubmission.findUnique.mockResolvedValue({
      id: 'sub-1',
      taskId: 'task-1',
      task: { createdBy: 'creator-alpha' },
      reviews: [],
    });

    const res = response();
    // Caller is creator-beta trying to review creator-alpha's task
    await controller.reviewSubmission(request({ submissionId: 'sub-1', score: 85, rubricResult: {} }, 'CREATOR', 'creator-beta'), res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('Không có quyền review submission');
    expect(prisma.practicalReview.create).not.toHaveBeenCalled();
  });

  it('restricts admin to dispute coordination without changing practical reviews', async () => {
    prisma.practicalSubmission.findUnique.mockResolvedValue({
      id: 'sub-1',
      taskId: 'task-1',
      task: { createdBy: 'creator-alpha', skillKeys: ['backend.retry'] },
      reviews: [],
    });
    prisma.practicalReview.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ reviewerId: 'admin-super', score: 90, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} }]);

    const res = response();
    await controller.reviewSubmission(request({ submissionId: 'sub-1', score: 90, rubricResult: {} }, 'ADMIN', 'admin-super'), res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toBe('Admin only coordinates practical disputes');
    expect(prisma.practicalReview.create).not.toHaveBeenCalled();
    expect(prisma.practicalSubmission.update).not.toHaveBeenCalled();
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
  });

  it('denies listCreatorTasks when caller is not creator, instructor, or admin', async () => {
    const res = response();
    await controller.listCreatorTasks(request(undefined, 'STUDENT', 'student-1'), res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('Yêu cầu quyền Creator, Instructor hoặc Admin');
    expect(prisma.practicalTask.findMany).not.toHaveBeenCalled();
  });

  it('rejects goal plan when pinned pack does not match target goal with 400', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-sql', packKey: 'SQL', title: 'SQL', description: null,
      goalId: 'INTERVIEW', // Pack is for INTERVIEW
      version: 1, status: 'PUBLISHED', publishedAt: new Date().toISOString(),
      targetClaims: ['sql-c1'], prerequisites: [], sourceReferences: [], units: [], requirements: [{ claimKey: 'sql-c1', description: '', conceptKeys: [], skillKeys: [], unitKeys: [], criteria: [] }],
    });

    const res = response();
    // Student requests FOUNDATION but pins a pack with goalId INTERVIEW
    await controller.saveGoal(request({
      goalId: 'FOUNDATION',
      timeframe: 'THREE_MONTHS',
      experience: 'SOME_EXPERIENCE',
      packVersionId: 'pack-sql',
    }), res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('Goal plan phải pin published pack cùng goal');
    expect(prisma.goalPlan.create).not.toHaveBeenCalled();
  });

  it('allows a learner to restore a retired pack version found in their own goal history', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-old' });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-retired', packKey: 'async-recovery', title: 'Async recovery', description: null,
      goalId: 'TECHNOLOGY_UPDATE', version: 1, status: 'RETIRED', publishedAt: new Date().toISOString(),
      targetClaims: ['async-c1'], prerequisites: [], sourceReferences: [], units: [], requirements: [{ claimKey: 'async-c1', description: 'Async recovery', conceptKeys: [], skillKeys: [], unitKeys: [], criteria: [] }],
    });

    const res = response();
    await controller.saveGoal(request({
      goalId: 'TECHNOLOGY_UPDATE',
      timeframe: 'ONE_MONTH',
      experience: 'WORKING_DEVELOPER',
      weeklyBudgetMinutes: 180,
      packVersionId: 'pack-retired',
    }), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.goalPlan.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ packVersionId: 'pack-retired', experience: 'WORKING_DEVELOPER', weeklyBudgetMinutes: 180 }),
    }));
  });

  it('rejects retired pack pins that are absent from the learner goal history', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue(null);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-retired', packKey: 'async-recovery', title: 'Async recovery', description: null,
      goalId: 'TECHNOLOGY_UPDATE', version: 1, status: 'RETIRED', publishedAt: new Date().toISOString(),
      targetClaims: ['async-c1'], prerequisites: [], sourceReferences: [], units: [], requirements: [{ claimKey: 'async-c1', description: 'Async recovery', conceptKeys: [], skillKeys: [], unitKeys: [], criteria: [] }],
    });

    const res = response();
    await controller.saveGoal(request({ goalId: 'TECHNOLOGY_UPDATE', timeframe: 'FLEXIBLE', experience: 'BEGINNER', packVersionId: 'pack-retired' }), res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('retired pack');
    expect(prisma.goalPlan.create).not.toHaveBeenCalled();
  });

  it('handles goal switch cleanly by archiving existing active plan and creating new active plan', async () => {
    prisma.goalPlan.updateMany.mockResolvedValue({ count: 1 });
    prisma.goalPlan.create.mockResolvedValue({ id: 'plan-new', userId: 'student-1', goalId: 'INTERVIEW', status: 'ACTIVE' });

    const res = response();
    await controller.saveGoal(request({
      goalId: 'INTERVIEW',
      timeframe: 'THREE_MONTHS',
      experience: 'BEGINNER',
    }), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.goalPlan.updateMany).toHaveBeenCalledWith({
      where: { userId: 'student-1', status: 'ACTIVE' },
      data: { status: 'ARCHIVED' },
    });
    expect(prisma.goalPlan.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: 'student-1',
        goalId: 'INTERVIEW',
        timeframe: 'THREE_MONTHS',
      }),
    }));
    expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: 'student-1',
        goalPlanId: 'plan-new',
        eventType: 'GOAL_SELECTED',
      }),
    }));
  });

  it('saves a version-pinned Foundation self-check without creating mastery evidence', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack() as any);
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-v5' });

    const res = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput({ userId: 'student-victim' })), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.foundationPracticeAttempt.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'student-1', goalPlanId: 'plan-v5', packVersionId: 'pack-v5', unitId: 'unit-v5',
        unitKey: 'WEB_API_UI_STATES', practiceKey: 'STATE_CHECK', response: 'EMPTY', isCorrect: false,
      }),
    });
    expect(res.body.data).toMatchObject({ authority: 'SELF_REPORTED', affectsMastery: false, kind: 'SELF_CHECK' });
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
  });

  it('does not create a self-check attempt when the user lock fails', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack() as any);
    prisma.$executeRawUnsafe.mockRejectedValueOnce(new Error('user lock unavailable'));
    const res = response();

    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), res);

    expect(res.statusCode).toBe(500);
    expect(prisma.foundationPracticeAttempt.create).not.toHaveBeenCalled();
  });

  it('records catalog self-checks against exact referenced Units and the active catalog plan', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1,
      title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'catalog-hash', status: 'PUBLISHED',
      modules: [{ key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], canStart: true,
        references: [{ packVersionId: 'pack-v5', unitId: 'unit-v5', unitKey: 'WEB_API_UI_STATES' }] }],
    };
    const catalogPlan = { id: 'catalog-plan', userId: 'student-1', status: 'ACTIVE', packVersionId: null, catalogSelection: selection };
    prisma.goalPlan.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.packVersionId) return null;
      if (where?.id === 'catalog-plan' && !where?.status) return catalogPlan;
      if (where?.id === 'catalog-plan' && where?.status === 'ACTIVE') return catalogPlan;
      return null;
    });
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(selection as any);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack() as any);
    const res = response();

    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput({ goalPlanId: 'catalog-plan' })), res);

    expect(res.statusCode).toBe(201);
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledWith('catalog-v1', { throwOnUnavailable: true });
    expect(prisma.foundationPracticeAttempt.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'student-1', goalPlanId: 'catalog-plan', packVersionId: 'pack-v5', unitId: 'unit-v5', unitKey: 'WEB_API_UI_STATES',
    }) });
    expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
  });

  it('rejects a self-check outside the active catalog composition reference set', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1,
      title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'catalog-hash', status: 'PUBLISHED',
      modules: [{ key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], canStart: true,
        references: [{ packVersionId: 'different-pack', unitId: 'unit-other', unitKey: 'OTHER_UNIT' }] }],
    };
    const catalogPlan = { id: 'catalog-plan', userId: 'student-1', status: 'ACTIVE', packVersionId: null, catalogSelection: selection };
    prisma.goalPlan.findFirst.mockImplementation(async ({ where }: any) => where?.packVersionId ? null : where?.id === 'catalog-plan' ? catalogPlan : null);
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(selection as any);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack() as any);
    const res = response();

    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput({ goalPlanId: 'catalog-plan' })), res);

    expect(res.statusCode).toBe(400);
    expect(prisma.foundationPracticeAttempt.create).not.toHaveBeenCalled();
  });

  it('resolves legacy implicit goal association inside the user lock after a concurrent goal switch', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack() as any);
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'formerly-active' });
    const lockedFind = vi.fn().mockResolvedValue({ id: 'currently-active' });
    const lock = vi.fn().mockResolvedValue(1);
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => callback({ ...prisma, $executeRawUnsafe: lock, goalPlan: { ...prisma.goalPlan, findFirst: lockedFind } }));
    const res = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), res);
    expect(res.statusCode).toBe(201);
    expect(prisma.goalPlan.findFirst).not.toHaveBeenCalled();
    expect(lock.mock.invocationCallOrder[0]).toBeLessThan(lockedFind.mock.invocationCallOrder[0]);
    expect(prisma.foundationPracticeAttempt.create).toHaveBeenCalledWith({ data: expect.objectContaining({ goalPlanId: 'currently-active' }) });
  });

  it('rejects unrelated packs and unknown unit or practice references', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot)
      .mockResolvedValueOnce(foundationPracticePack('PUBLISHED', false) as any)
      .mockResolvedValueOnce(foundationPracticePack() as any)
      .mockResolvedValueOnce(foundationPracticePack() as any)
      // The owner snapshot excludes withdrawn versions; the client returns null.
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const unrelated = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), unrelated);
    expect(unrelated.statusCode).toBe(404);

    const unknownPractice = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput({ practiceKey: 'UNKNOWN_ITEM' })), unknownPractice);
    expect(unknownPractice.statusCode).toBe(400);

    const unknownUnit = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput({ unitId: 'other-unit' })), unknownUnit);
    expect(unknownUnit.statusCode).toBe(400);

    const withdrawn = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), withdrawn);
    expect(withdrawn.statusCode).toBe(409);

    const unavailable = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), unavailable);
    expect(unavailable.statusCode).toBe(409);
    expect(prisma.foundationPracticeAttempt.create).not.toHaveBeenCalled();
  });

  it('rejects new attempts on retired versions when the learner has no prior pin', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack('RETIRED') as any);
    prisma.goalPlan.findFirst.mockResolvedValue(null);

    const res = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), res);

    expect(res.statusCode).toBe(409);
    expect(prisma.goalPlan.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'student-1', goalId: 'FOUNDATION', packVersionId: 'pack-v5' },
    }));
    expect(prisma.foundationPracticeAttempt.create).not.toHaveBeenCalled();
  });

  it('rejects a late guided attempt when the active goal context has changed', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack() as any);
    prisma.goalPlan.findFirst.mockResolvedValue(null);
    const res = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput({ goalPlanId: 'archived-plan' })), res);
    expect(res.statusCode).toBe(409);
    expect(prisma.foundationPracticeAttempt.create).not.toHaveBeenCalled();
  });

  it('keeps a retired-version attempt attached to the learner’s historical goal pin', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(foundationPracticePack('RETIRED') as any);
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-v5-history' });

    const res = response();
    await controller.recordFoundationPracticeAttempt(request(foundationPracticeAttemptInput()), res);

    expect(res.statusCode).toBe(201);
    expect(prisma.foundationPracticeAttempt.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ goalPlanId: 'plan-v5-history', packVersionId: 'pack-v5' }),
    });
  });

  it('returns a matching prior attempt before checking whether its version is still served', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockClear();
    const input = foundationPracticeAttemptInput();
    prisma.foundationPracticeAttempt.findFirst.mockResolvedValue({
      id: 'existing-attempt', userId: 'student-1', packVersionId: 'pack-v5', unitId: 'unit-v5',
      unitKey: 'WEB_API_UI_STATES', practiceKey: 'STATE_CHECK', response: 'EMPTY', isCorrect: false,
      idempotencyKey: 'practice-attempt-001', attemptedAt: new Date('2026-09-30T00:00:00.000Z'),
    });

    const res = response();
    await controller.recordFoundationPracticeAttempt(request(input), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ id: 'existing-attempt', authority: 'SELF_REPORTED', affectsMastery: false });
    expect(getGoalLearningPackVersionSnapshot).not.toHaveBeenCalled();
    expect(prisma.foundationPracticeAttempt.create).not.toHaveBeenCalled();
  });

  it('lists only the signed-in learner’s self-check history', async () => {
    prisma.foundationPracticeAttempt.findMany.mockResolvedValue([{
      id: 'own-attempt', packVersionId: 'pack-v5', unitKey: 'WEB_API_UI_STATES', practiceKey: 'STATE_CHECK',
      response: 'EMPTY', isCorrect: false, attemptedAt: new Date('2026-09-30T00:00:00.000Z'),
    }]);
    const req = request(undefined);
    req.query = { userId: 'student-victim', attemptId: 'own-attempt', packVersionId: 'pack-v5', unitKey: 'WEB_API_UI_STATES' };

    const res = response();
    await controller.listFoundationPracticeAttempts(req, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.foundationPracticeAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'student-1', id: 'own-attempt', packVersionId: 'pack-v5', unitKey: 'WEB_API_UI_STATES' },
    }));
    expect(res.body.data).toMatchObject([{ id: 'own-attempt', authority: 'SELF_REPORTED', affectsMastery: false }]);
  });
});
