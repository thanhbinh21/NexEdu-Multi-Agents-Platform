import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/course-client.js', () => ({
  getGoalLearningPackVersionSnapshot: vi.fn(),
  getLearningPathVersionSnapshot: vi.fn(),
  getCurrentSkillFrameworkSnapshot: vi.fn(),
}));
import { FoundationController } from '../../src/foundation/foundation.controller.js';
import { GoalJourneyService } from '../../src/foundation/goal-journey.service.js';
import { getGoalLearningPackVersionSnapshot } from '../../src/lib/course-client.js';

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

function request(body: unknown, role = 'STUDENT', actorId = 'learner-1', headers: Record<string, string> = {}) {
  return {
    headers: {
      'x-trace-id': 'trace-formative',
      'x-idempotency-key': 'idemp-formative-001',
      ...headers,
    },
    params: {},
    query: {},
    body,
    method: 'POST',
    url: '/api/foundation',
    user: { userId: actorId, userRole: role },
  } as any;
}

describe('W3 Formative Study Rehearsal — Tri-Role Verification', () => {
  let prisma: any;
  let knowledgeState: any;
  let goalJourneyService: GoalJourneyService;
  let controller: FoundationController;

  const mockPackSnapshot = {
    id: 'pack-backend-v1',
    packKey: 'GOAL_BACKEND_RETRY_REASONING',
    title: 'Nền tảng Retry và Reliability cho Backend',
    description: 'Retry budget, idempotency key và dead-letter queue reasoning',
    goalId: 'FOUNDATION',
    version: 1,
    status: 'PUBLISHED',
    publishedAt: '2026-09-07T00:00:00Z',
    targetClaims: ['retry_budget_model', 'idempotency_boundary'],
    prerequisites: [],
    sourceReferences: [],
    requirements: [
      {
        claimKey: 'retry_budget_model',
        description: 'Mô hình retry budget và exponential backoff with jitter',
        conceptKeys: ['retry_budget'],
        skillKeys: ['retry_budget_model'],
        unitKeys: ['RETRY_BUDGET_BACKOFF_JITTER'],
        criteria: [
          { key: 'retry.obj', source: 'OBJECTIVE' },
          { key: 'retry.prac', source: 'PRACTICAL', producerVersionId: 'task-retry-01' },
        ],
        verification: { requiresDelayedRecall: true },
      },
    ],
    units: [
      {
        id: 'unit-retry-1',
        key: 'RETRY_BUDGET_BACKOFF_JITTER',
        title: 'Retry Budget và Exponential Backoff with Jitter',
        order: 1,
        conceptKey: 'retry_budget',
        prerequisiteKeys: [],
        estimatedMinutes: 25,
        courseId: 'course-backend-retry',
        courseVersionId: 'cv-retry-1',
        freshnessAt: '2026-09-01T00:00:00Z',
        courseVersion: { status: 'PUBLISHED' },
      },
    ],
  };

  beforeEach(() => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockReset();

    prisma = {
      goalPlan: {
        findFirst: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn().mockResolvedValue({
          id: 'plan-study-001',
          userId: 'learner-1',
          goalId: 'FOUNDATION',
          packVersionId: 'pack-backend-v1',
          status: 'ACTIVE',
          requirementVersion: 'pack:pack-backend-v1:v1',
          requirementHash: 'hash-pack-backend',
          requirementSnapshot: mockPackSnapshot.requirements,
          policyVersion: 'fixed-curated-v1',
        }),
      },
      learningJourneyEvent: {
        create: vi.fn().mockResolvedValue({ id: 'event-1' }),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          { courseId: 'course-backend-retry', courseVersionId: 'cv-retry-1' },
        ]),
      },
      practicalTask: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
      },
      practicalSubmission: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      practicalReview: {
        create: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      masteryEvidence: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({ id: 'evidence-1' }),
      },
      spacedReviewItem: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn(),
        update: vi.fn(),
      },
      retrievalDefinition: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      assessmentVersion: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };

    knowledgeState = {
      getCurrent: vi.fn().mockResolvedValue({
        status: 'READY',
        revision: 'state-rev-formative',
        projections: [],
      }),
    };

    goalJourneyService = new GoalJourneyService(prisma, knowledgeState);
    controller = new FoundationController(prisma, goalJourneyService);
  });

  describe('1. Learner Journey: Select Goal, Start Practice, Receive Revision Feedback, and Progress', () => {
    it('allows learner to select study goal pack and initializes active journey', async () => {
      vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(mockPackSnapshot as any);

      const req = request({
        goalId: 'FOUNDATION',
        timeframe: 'THREE_MONTHS',
        experience: 'BEGINNER',
        topicKey: 'BACKEND_RELIABILITY',
        targetOutcome: 'Master retry budgets and distributed idempotency',
        weeklyBudgetMinutes: 120,
        packVersionId: 'pack-backend-v1',
      }, 'STUDENT', 'learner-1');

      const res = response();
      await controller.saveGoal(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('plan-study-001');

      // Verify learning journey event recorded
      expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          userId: 'learner-1',
          eventType: 'GOAL_SELECTED',
        }),
      }));
    });

    it('recommends START_PRACTICE when learner has unmet practical criterion and active task is available', async () => {
      prisma.goalPlan.findFirst.mockResolvedValue({
        id: 'plan-study-001',
        userId: 'learner-1',
        goalId: 'FOUNDATION',
        packVersionId: 'pack-backend-v1',
        requirementVersion: 'pack:pack-backend-v1:v1',
        requirementHash: 'hash-pack-backend',
        status: 'ACTIVE',
        policyVersion: 'fixed-curated-v1',
      });
      vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(mockPackSnapshot as any);

      // Practical task exists and has not been submitted yet
      prisma.practicalTask.findFirst.mockResolvedValue({
        id: 'task-retry-01',
        estimatedMinutes: 30,
      });

      const journey = await goalJourneyService.getCurrent('learner-1');

      expect(journey.status).toBe('READY');
      expect(journey.nextAction).toMatchObject({
        action: 'START_PRACTICE',
        targetType: 'PRACTICAL_TASK',
        targetId: 'task-retry-01',
        reasonCode: 'PRACTICE_REQUIRED',
      });
    });

    it('allows learner to submit practical task and records FIRST_PRACTICE_SUBMITTED', async () => {
      prisma.practicalTask.findUnique.mockResolvedValue({
        id: 'task-retry-01',
        status: 'PUBLISHED',
        goalId: 'FOUNDATION',
        definitionVersion: 'def-v1',
        rubricVersion: 'rubric-v1',
        skillKeys: ['retry_budget_model'],
        rubric: [
          { key: 'backoff_jitter', label: 'Exponential backoff with full jitter', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
          { key: 'budget_limit', label: 'Retry budget exhaustion guard', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
        ],
      });
      prisma.practicalSubmission.findUnique.mockResolvedValue(null);
      prisma.practicalSubmission.findFirst.mockResolvedValue(null);
      prisma.practicalSubmission.create = vi.fn().mockResolvedValue({
        id: 'sub-attempt-1',
        taskId: 'task-retry-01',
        userId: 'learner-1',
        attemptNumber: 1,
        status: 'SUBMITTED',
      });

      const req = request({
        linkUrl: 'https://github.com/learner/retry-impl',
        textContent: 'Implemented exponential backoff with full jitter and retry budget cap.',
      }, 'STUDENT', 'learner-1', { 'x-idempotency-key': 'idemp-sub-attempt-1' });
      req.params = { taskId: 'task-retry-01' };

      const res = response();
      await controller.submitTask(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('sub-attempt-1');
      expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'FIRST_PRACTICE_SUBMITTED',
          entityId: 'task-retry-01',
        }),
      }));
    });

    it('steers learner directly to REVISE_PRACTICE when submission needs revision after Creator feedback', async () => {
      prisma.goalPlan.findFirst.mockResolvedValue({
        id: 'plan-study-001',
        userId: 'learner-1',
        goalId: 'FOUNDATION',
        packVersionId: 'pack-backend-v1',
        requirementVersion: 'pack:pack-backend-v1:v1',
        requirementHash: 'hash-pack-backend',
        status: 'ACTIVE',
        policyVersion: 'fixed-curated-v1',
      });
      vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(mockPackSnapshot as any);

      // Submission was reviewed with NEEDS_REVISION
      prisma.practicalSubmission.findFirst.mockResolvedValue({
        id: 'sub-attempt-1',
        userId: 'learner-1',
        status: 'NEEDS_REVISION',
        task: { estimatedMinutes: 20 },
      });

      const journey = await goalJourneyService.getCurrent('learner-1');

      expect(journey.status).toBe('READY');
      expect(journey.nextAction).toMatchObject({
        action: 'REVISE_PRACTICE',
        targetType: 'PRACTICAL_SUBMISSION',
        targetId: 'sub-attempt-1',
        reasonCode: 'REVISION_REQUIRED',
      });
    });
  });

  describe('2. Creator Workflow: Task Management, Submissions Queue, and 2-Round Review', () => {
    it('scopes creator task queries strictly to tasks created by that creator', async () => {
      prisma.practicalTask.findMany.mockResolvedValue([
        { id: 'task-retry-01', title: 'Retry task', createdBy: 'creator-1', status: 'PUBLISHED' },
      ]);

      const req = request(undefined, 'CREATOR', 'creator-1');
      const res = response();

      await controller.listCreatorTasks(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(prisma.practicalTask.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ createdBy: 'creator-1' }),
      }));
    });

    it('Round 1: Creator evaluates rubric and marks NEEDS_REVISION when score is below threshold', async () => {
      const task = {
        id: 'task-retry-01',
        createdBy: 'creator-1',
        skillKeys: ['retry_budget_model'],
        rubric: [
          { key: 'backoff_jitter', label: 'Exponential backoff with full jitter', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
          { key: 'budget_limit', label: 'Retry budget exhaustion guard', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
        ],
      };

      prisma.practicalSubmission.findUnique.mockResolvedValue({
        id: 'sub-attempt-1',
        userId: 'learner-1',
        taskId: 'task-retry-01',
        task,
        reviews: [],
      });

      prisma.practicalReview.create.mockResolvedValue({
        id: 'rev-01',
        submissionId: 'sub-attempt-1',
        reviewerId: 'creator-1',
        reviewVersion: 1,
        score: 55,
        status: 'ACTIVE',
      });

      prisma.practicalReview.findMany.mockResolvedValue([
        { id: 'rev-01', reviewerId: 'creator-1', score: 55, reviewVersion: 1, rubricResult: { backoff_jitter: { score: 35 }, budget_limit: { score: 20 } }, status: 'ACTIVE' },
      ]);

      prisma.practicalSubmission.update.mockResolvedValue({
        id: 'sub-attempt-1',
        status: 'NEEDS_REVISION',
        score: 55,
      });

      const req = request({
        score: 55,
        reviewNotes: 'Full jitter calculation is correct, but retry budget depletion is not guarded against thunderous herd.',
        rubricResult: {
          backoff_jitter: { score: 35, notes: 'Correct jitter formula' },
          budget_limit: { score: 20, notes: 'Missing rate-limited retry budget token bucket' },
        },
      }, 'CREATOR', 'creator-1');
      req.params = { submissionId: 'sub-attempt-1' };

      const res = response();
      await controller.reviewSubmission(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(prisma.practicalSubmission.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          status: 'NEEDS_REVISION',
          score: 55,
        }),
      }));
      // When NEEDS_REVISION, no active mastery evidence is granted
      expect(prisma.masteryEvidence.create).not.toHaveBeenCalled();
    });

    it('Round 2: Creator evaluates revised attempt and marks APPROVED, generating active mastery evidence', async () => {
      const task = {
        id: 'task-retry-01',
        createdBy: 'creator-1',
        skillKeys: ['retry_budget_model'],
        rubric: [
          { key: 'backoff_jitter', label: 'Exponential backoff with full jitter', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
          { key: 'budget_limit', label: 'Retry budget exhaustion guard', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
        ],
      };

      prisma.practicalSubmission.findUnique.mockResolvedValue({
        id: 'sub-attempt-2',
        userId: 'learner-1',
        taskId: 'task-retry-01',
        task,
        skillKeysSnapshot: ['retry_budget_model'],
        rubricSnapshot: task.rubric,
        reviews: [],
      });

      prisma.practicalReview.create.mockResolvedValue({
        id: 'rev-02',
        submissionId: 'sub-attempt-2',
        reviewerId: 'creator-1',
        reviewVersion: 1,
        score: 90,
        status: 'ACTIVE',
      });

      prisma.practicalReview.findMany.mockResolvedValue([
        { id: 'rev-02', reviewerId: 'creator-1', score: 90, reviewVersion: 1, rubricResult: { backoff_jitter: { score: 45 }, budget_limit: { score: 45 } }, status: 'ACTIVE' },
      ]);

      prisma.practicalSubmission.update.mockResolvedValue({
        id: 'sub-attempt-2',
        status: 'APPROVED',
        score: 90,
      });

      const req = request({
        score: 90,
        reviewNotes: 'Excellent revision! Token bucket budget cap prevents cascading failure.',
        rubricResult: {
          backoff_jitter: { score: 45, notes: 'Full jitter verified' },
          budget_limit: { score: 45, notes: 'Token bucket guard robustly tested' },
        },
      }, 'CREATOR', 'creator-1');
      req.params = { submissionId: 'sub-attempt-2' };

      const res = response();
      await controller.reviewSubmission(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(prisma.practicalSubmission.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          status: 'APPROVED',
          score: 90,
        }),
      }));
      // Active mastery evidence is created for retry_budget_model
      expect(prisma.masteryEvidence.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          userId: 'learner-1',
          skillKey: 'retry_budget_model',
          status: 'ACTIVE',
          sourceType: 'PRACTICAL_TASK',
        }),
      }));
    });
  });

  describe('3. Admin Support: Cross-Creator Moderation and Conflict Mediation', () => {
    it('allows Admin to review a submission even when task was created by a different creator', async () => {
      const task = {
        id: 'task-retry-01',
        createdBy: 'creator-different', // authored by another creator
        skillKeys: ['retry_budget_model'],
        rubric: [
          { key: 'backoff_jitter', label: 'Exponential backoff with full jitter', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
          { key: 'budget_limit', label: 'Retry budget exhaustion guard', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
        ],
      };

      prisma.practicalSubmission.findUnique.mockResolvedValue({
        id: 'sub-disputed',
        userId: 'learner-1',
        taskId: 'task-retry-01',
        task,
        skillKeysSnapshot: ['retry_budget_model'],
        rubricSnapshot: task.rubric,
        reviews: [],
      });

      prisma.practicalReview.create.mockResolvedValue({
        id: 'rev-admin-support',
        submissionId: 'sub-disputed',
        reviewerId: 'admin-support-1',
        reviewVersion: 1,
        score: 80,
        status: 'ACTIVE',
      });

      prisma.practicalReview.findMany.mockResolvedValue([
        { id: 'rev-admin-support', reviewerId: 'admin-support-1', score: 80, reviewVersion: 1, rubricResult: { backoff_jitter: { score: 40 }, budget_limit: { score: 40 } }, status: 'ACTIVE' },
      ]);

      prisma.practicalSubmission.update.mockResolvedValue({
        id: 'sub-disputed',
        status: 'APPROVED',
        score: 80,
      });

      // Admin calling review
      const req = request({
        score: 80,
        reviewNotes: 'Admin mediation: verified requirements meet specification threshold.',
        rubricResult: {
          backoff_jitter: { score: 40 },
          budget_limit: { score: 40 },
        },
      }, 'ADMIN', 'admin-support-1');
      req.params = { submissionId: 'sub-disputed' };

      const res = response();
      await controller.reviewSubmission(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(prisma.practicalSubmission.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          status: 'APPROVED',
          score: 80,
        }),
      }));
    });

    it('flags REVIEW_CONFLICT when two reviews diverge significantly (> 20 points spread)', async () => {
      const task = {
        id: 'task-retry-01',
        createdBy: 'creator-1',
        skillKeys: ['retry_budget_model'],
        rubric: [
          { key: 'backoff_jitter', label: 'Exponential backoff with full jitter', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
          { key: 'budget_limit', label: 'Retry budget exhaustion guard', maxScore: 50, weight: 1, skillKey: 'retry_budget_model' },
        ],
      };

      prisma.practicalSubmission.findUnique.mockResolvedValue({
        id: 'sub-divergent',
        userId: 'learner-1',
        taskId: 'task-retry-01',
        task,
        reviews: [],
      });

      prisma.practicalReview.create.mockResolvedValue({
        id: 'rev-second',
        submissionId: 'sub-divergent',
        reviewerId: 'creator-2',
        reviewVersion: 1,
        score: 40,
        status: 'ACTIVE',
      });

      // Two active reviews: Review 1 scored 90, Review 2 scored 40 (spread = 50 > 20!)
      prisma.practicalReview.findMany.mockResolvedValue([
        { id: 'rev-first', reviewerId: 'creator-1', score: 90, reviewVersion: 1, rubricResult: { backoff_jitter: { score: 45 }, budget_limit: { score: 45 } }, status: 'ACTIVE' },
        { id: 'rev-second', reviewerId: 'creator-2', score: 40, reviewVersion: 1, rubricResult: { backoff_jitter: { score: 20 }, budget_limit: { score: 20 } }, status: 'ACTIVE' },
      ]);

      prisma.practicalSubmission.update.mockResolvedValue({
        id: 'sub-divergent',
        status: 'REVIEW_CONFLICT',
        score: 65,
      });

      const req = request({
        score: 40,
        reviewNotes: 'Second review disputes the jitter implementation safety.',
        rubricResult: {
          backoff_jitter: { score: 20 },
          budget_limit: { score: 20 },
        },
      }, 'ADMIN', 'admin-user');
      req.params = { submissionId: 'sub-divergent' };

      const res = response();
      await controller.reviewSubmission(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(prisma.practicalSubmission.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          status: 'REVIEW_CONFLICT',
        }),
      }));
    });
  });
});
