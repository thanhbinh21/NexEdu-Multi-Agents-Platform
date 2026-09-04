import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FoundationController, FoundationFeatureInterceptor } from '../../src/foundation/foundation.controller.js';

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
    headers: { 'x-trace-id': 'trace-foundation' },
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
      practicalTask: { findUnique: vi.fn() },
      practicalSubmission: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue({ id: 'submission-1', status: 'APPROVED', score: 85 }),
      },
      practicalReview: {
        upsert: vi.fn().mockResolvedValue({ id: 'review-1', reviewerId: 'instructor-1', score: 85 }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      masteryEvidence: { upsert: vi.fn().mockResolvedValue({ id: 'evidence-1' }) },
      spacedReviewItem: {
        findFirst: vi.fn(),
        update: vi.fn().mockResolvedValue({ id: 'review-1', lastCorrect: true }),
      },
      spacedReviewAttempt: { create: vi.fn().mockResolvedValue({ id: 'attempt-1' }) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };
    controller = new FoundationController(prisma);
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

  it('returns a 503 envelope when the Phase 7.2 safe-off flag is enabled', async () => {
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
    const res = response();

    await controller.reviewSubmission(request({ score: 85, reviewNotes: 'Pass', rubricResult: { html: { score: 85 }, css: { score: 85 } } }, 'INSTRUCTOR', 'instructor-1'), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prisma.masteryEvidence.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.masteryEvidence.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ skillKey: 'web.html', score: 85, sourceType: 'PRACTICAL_TASK' }),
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
      .mockResolvedValueOnce([{ reviewerId: 'instructor-1', score: 80 }])
      .mockResolvedValueOnce([
        { reviewerId: 'instructor-1', score: 80 },
        { reviewerId: 'admin-1', score: 85 },
      ]);

    await controller.reviewSubmission(request({ score: 80, reviewNotes: 'Instructor review', rubricResult: {} }, 'INSTRUCTOR', 'instructor-1'), response());
    const second = response();
    await controller.reviewSubmission(request({ score: 85, reviewNotes: 'Independent moderation review', rubricResult: {} }, 'ADMIN', 'admin-1'), second);

    expect(prisma.practicalReview.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.practicalReview.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { submissionId_reviewerId: { submissionId: 'submission-1', reviewerId: 'admin-1' } },
    }));
    expect(prisma.practicalSubmission.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'APPROVED', score: 83 }),
    }));
    expect(second.body).toMatchObject({ success: true });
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
  });

  it('derives retrieval correctness from the server-side answer rather than a browser flag', async () => {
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
      data: expect.objectContaining({ isCorrect: false, serverGraded: true }),
    }));
  });
});
