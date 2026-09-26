import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/course-client.js', () => ({
  getGoalLearningPackVersionSnapshot: vi.fn(),
  getLearningPathVersionSnapshot: vi.fn(),
  getCurrentSkillFrameworkSnapshot: vi.fn(),
}));
import { FoundationController, FoundationFeatureInterceptor } from '../../src/foundation/foundation.controller.js';
import { getGoalLearningPackVersionSnapshot, getLearningPathVersionSnapshot } from '../../src/lib/course-client.js';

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

describe('FoundationController', () => {
  let prisma: any;
  let controller: FoundationController;

  beforeEach(() => {
    prisma = {
      goalPlan: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn().mockResolvedValue({ id: 'plan-1', userId: 'student-1', status: 'ACTIVE' }),
        findFirst: vi.fn(),
      },
      learningJourneyEvent: {
        create: vi.fn().mockResolvedValue({ id: 'event-1' }),
        findFirst: vi.fn(),
      },
      practicalTask: { findUnique: vi.fn(), findMany: vi.fn() },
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
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };
    controller = new FoundationController(prisma);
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

  it('does not recommend a stale revision after a later approved attempt exists', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1', status: 'ACTIVE' });
    prisma.spacedReviewItem.findFirst.mockResolvedValue(null);
    prisma.practicalSubmission.findFirst.mockResolvedValue(null);
    const res = response();

    await controller.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(prisma.practicalSubmission.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        userId: 'student-1',
        status: 'NEEDS_REVISION',
        task: {
          submissions: {
            none: {
              userId: 'student-1',
              status: { in: ['SUBMITTED', 'APPROVED', 'UNDER_REVIEW'] },
            },
          },
        },
      },
    }));
  });

  it('scopes due retrieval recommendations to the active goal producers', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-1',
      status: 'ACTIVE',
      requirementSnapshot: [{
        criteria: [{ source: 'RETRIEVAL', producerVersionId: 'retrieval-v1' }],
      }],
    });
    prisma.spacedReviewItem.findFirst.mockResolvedValue(null);
    prisma.practicalSubmission.findFirst.mockResolvedValue(null);
    const res = response();

    await controller.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(prisma.spacedReviewItem.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        userId: 'student-1',
        purpose: 'DELAYED_RECALL',
        sourceId: { in: ['retrieval-v1'] },
      }),
    }));
  });

  it('does not recommend an unrelated enrollment as RESUME_UNIT for a pinned goal pack', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-1',
      status: 'ACTIVE',
      packVersionId: 'pack-version-1',
      requirementSnapshot: [],
    });
    prisma.practicalSubmission.findFirst.mockResolvedValue(null);
    prisma.enrollment.findFirst.mockResolvedValue({ courseId: 'unrelated-course', id: 'enrollment-1' });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-version-1', packKey: 'FOUNDATION', title: 'Foundation', description: null,
      goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: null,
      targetClaims: [], prerequisites: [], sourceReferences: [], requirements: [],
      units: [{ id: 'unit-1', courseId: 'goal-course' }],
    });
    const res = response();

    await controller.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.action).not.toBe('RESUME_UNIT');
  });

  it('recommends a matching enrollment as RESUME_UNIT for a pinned goal path', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-1',
      status: 'ACTIVE',
      pathVersionId: 'path-version-1',
      requirementSnapshot: [],
    });
    prisma.practicalSubmission.findFirst.mockResolvedValue(null);
    prisma.enrollment.findFirst.mockResolvedValue({ courseId: 'goal-course', id: 'enrollment-1' });
    vi.mocked(getLearningPathVersionSnapshot).mockResolvedValue({
      id: 'path-version-1', pathKey: 'FOUNDATION', version: 1, goalId: 'FOUNDATION',
      topicKey: null, status: 'PUBLISHED', frameworkVersionId: 'framework-1', frameworkVersion: 1,
      items: [{
        id: 'path-item-1', courseId: 'goal-course', courseVersionId: null, order: 1,
        purpose: 'FOUNDATION', skillKeys: [], prerequisiteKeys: [], outcomes: [],
        evidenceMapping: [], estimatedMinutes: 20, courseVersion: null,
      }],
    });
    const res = response();

    await controller.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ action: 'RESUME_UNIT', targetId: 'goal-course' });
  });

  it('returns no learning action after the active goal is achieved', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1', status: 'ACTIVE', requirementSnapshot: [] });
    prisma.practicalSubmission.findFirst.mockResolvedValue(null);
    prisma.enrollment.findFirst.mockResolvedValue({ courseId: 'course-1', id: 'enrollment-1' });
    const achievedController = new FoundationController(prisma, undefined, {
      getCurrent: vi.fn().mockResolvedValue({ nextAction: { action: 'GOAL_ACHIEVED' } }),
    } as any);
    const res = response();

    await achievedController.nextRecommendation(request(undefined), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ action: 'NO_ACTION', reasonCode: 'NO_ELIGIBLE_ACTION' });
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

    await controller.reviewSubmission(request({ score: 85, reviewNotes: 'Pass', rubricResult: { html: { score: 85 }, css: { score: 85 } } }, 'INSTRUCTOR', 'instructor-1'), res);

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

  it('keeps independent reviewer decisions and exposes agreement-ready review state', async () => {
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
      .mockResolvedValueOnce([{ reviewerId: 'instructor-1', score: 80, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { reviewerId: 'instructor-1', score: 80, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} },
        { reviewerId: 'admin-1', score: 85, reviewVersion: 1, status: 'ACTIVE', rubricResult: {} },
      ]);

    await controller.reviewSubmission(request({ score: 80, reviewNotes: 'Instructor review', rubricResult: {} }, 'INSTRUCTOR', 'instructor-1'), response());
    const second = response();
    await controller.reviewSubmission(request({ score: 85, reviewNotes: 'Independent moderation review', rubricResult: {} }, 'ADMIN', 'admin-1'), second);

    expect(prisma.practicalReview.create).toHaveBeenCalledTimes(2);
    expect(prisma.practicalReview.create).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ submissionId: 'submission-1', reviewerId: 'admin-1', reviewVersion: 1 }),
    }));
    expect(prisma.practicalSubmission.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'APPROVED', score: 83 }),
    }));
    expect(second.body).toMatchObject({ success: true });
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

    await controller.reviewSubmission(request({ score: 60, rubricResult: {} }, 'INSTRUCTOR', 'instructor-1'), response());
    const corrected = response();
    await controller.reviewSubmission(request({ score: 80, rubricResult: {} }, 'INSTRUCTOR', 'instructor-1'), corrected);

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
    await controller.reviewSubmission(request({ score: 40, rubricResult: { html: { score: 40 } } }, 'ADMIN', 'admin-1'), res);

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
    await controller.practicalReviewQueue(request({}, 'INSTRUCTOR', 'instructor-1'), res);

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
    expect(res.body.message).toContain('Yêu cầu quyền Creator, Instructor hoặc Admin');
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

  it('allows admin to review practical submission across any creator task', async () => {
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

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prisma.practicalReview.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ reviewerId: 'admin-super' }),
    }));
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
});
