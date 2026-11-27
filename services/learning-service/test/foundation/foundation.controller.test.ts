import { beforeEach, describe, expect, it, vi } from 'vitest';
const authClientMock = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => authClientMock);
import { FoundationController, FoundationFeatureInterceptor } from '../../src/modules/roadmap-knowledge/foundation/foundation.controller.js';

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
      courseId: 'course-1',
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
      courseId: 'course-1',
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
      courseId: 'course-1',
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
        OR: expect.arrayContaining([
          expect.objectContaining({
            purpose: 'DELAYED_RECALL',
            dueAt: expect.objectContaining({ lte: expect.any(Date) }),
            attempts: { none: { attemptType: 'DELAYED_RECALL', isCorrect: true } },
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

});
