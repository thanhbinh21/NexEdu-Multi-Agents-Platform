import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';

const regradeMocks = vi.hoisted(() => ({ gradeAttempt: vi.fn() }));

// ─── Mock dependencies trước khi import module được test ─────────────────────

const mockFindMany = vi.fn();
const mockFindUnique = vi.fn();
const mockUpdate = vi.fn();
const mockTransaction = vi.fn();

vi.mock('../../src/prisma/prisma.service.js', () => ({
  PrismaService: vi.fn(),
}));

vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('../../src/modules/assessment/deterministic-grading.service.js', () => ({
  DeterministicGradingService: class {
    gradeAttempt = regradeMocks.gradeAttempt;
    constructor(_prisma: unknown) {}
  },
}));

vi.mock('@lms/types', () => ({
  createSuccessResponse: (data: unknown, msg = 'OK', traceId = '') => ({
    success: true, code: 200, message: msg, data, trace_id: traceId,
  }),
  createErrorResponse: (message: string, code = 500, traceId = '') => ({
    success: false, code, message, data: null, trace_id: traceId,
  }),
}));

// Top-level await — Vitest ESM
const { AssessmentService, QUIZ_PASS_SCORE } = await import('../../src/modules/assessment/assessment.service.js');

// ─── Fake prisma dùng chung ────────────────────────────────────────────────────

function makeFakePrisma() {
  return {
    assessmentSession: {
      findMany: mockFindMany,
      findUnique: mockFindUnique,
      findFirst: vi.fn(),
      update: mockUpdate,
    },
    $transaction: mockTransaction,
  } as unknown as ConstructorParameters<typeof AssessmentService>[0];
}

// Valid UUIDs for test fixtures
const SESSION_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = 'user-1';
const COURSE_ID = 'course-1';

// ─── Fixture factory ──────────────────────────────────────────────────────────

function makeSession(overrides: Record<string, unknown> = {}) {
  return {
    id: SESSION_ID,
    userId: USER_ID,
    courseId: COURSE_ID,
    lessonId: null,
    quizType: 'FINAL_COURSE',
    status: 'PENDING',
    questions: [],
    correctData: [
      { question: 'Q1', options: ['A', 'B', 'C', 'D'], correctIndex: 0, explanation: 'A' },
      { question: 'Q2', options: ['A', 'B', 'C', 'D'], correctIndex: 2, explanation: 'C' },
      { question: 'Q3', options: ['A', 'B', 'C', 'D'], correctIndex: 1, explanation: 'B' },
    ],
    totalQ: 3,
    score: null,
    correctQ: null,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30 min future
    submittedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

// ─── evaluateCourseFinalQuiz ──────────────────────────────────────────────────

describe('AssessmentService.evaluateCourseFinalQuiz', () => {
  let service: InstanceType<typeof AssessmentService>;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AssessmentService(makeFakePrisma());
  });

  it('returns passed=true when best score >= QUIZ_PASS_SCORE', async () => {
    mockFindMany.mockResolvedValue([{ score: 80 }, { score: 60 }]);

    const result = await service.evaluateCourseFinalQuiz('user-1', 'course-1');

    expect(result.passed).toBe(true);
    expect(result.bestScore).toBe(80);
    expect(result.attemptCount).toBe(2);
  });

  it('returns passed=false when best score < QUIZ_PASS_SCORE', async () => {
    mockFindMany.mockResolvedValue([{ score: QUIZ_PASS_SCORE - 1 }]);

    const result = await service.evaluateCourseFinalQuiz('user-1', 'course-1');

    expect(result.passed).toBe(false);
  });

  it('returns passed=false, bestScore=0, attemptCount=0 when no attempts exist', async () => {
    mockFindMany.mockResolvedValue([]);

    const result = await service.evaluateCourseFinalQuiz('user-1', 'course-1');

    expect(result.passed).toBe(false);
    expect(result.bestScore).toBe(0);
    expect(result.attemptCount).toBe(0);
  });

  it(`score exactly at threshold (${QUIZ_PASS_SCORE}) returns passed=true`, async () => {
    mockFindMany.mockResolvedValue([{ score: QUIZ_PASS_SCORE }]);

    const result = await service.evaluateCourseFinalQuiz('user-1', 'course-1');

    expect(result.passed).toBe(true);
  });

  it('queries only FINAL_COURSE + SUBMITTED sessions for correct user+course', async () => {
    mockFindMany.mockResolvedValue([]);

    await service.evaluateCourseFinalQuiz('user-99', 'course-99');

    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'user-99',
          courseId: 'course-99',
          quizType: 'FINAL_COURSE',
          status: 'SUBMITTED',
        }),
      }),
    );
  });
});

// ─── submitQuiz ───────────────────────────────────────────────────────────────

describe('AssessmentService.submitQuiz', () => {
  let service: InstanceType<typeof AssessmentService>;

  function setupTx(sessionOverrides: Record<string, unknown> = {}) {
    const session = makeSession(sessionOverrides);
    mockTransaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        assessmentSession: {
          findUnique: vi.fn().mockResolvedValue(session),
          update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve({ ...session, ...data }),
          ),
        },
      };
      return fn(tx);
    });
    return session;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AssessmentService(makeFakePrisma());
  });

  it('throws 400 on missing sessionId', async () => {
    await expect(
      service.submitQuiz({ answers: [0, 1, 2] }, 'user-1', 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 400 when answers array has fewer than 3 items', async () => {
    setupTx({ totalQ: 3 });
    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 404 when session not found in DB', async () => {
    mockTransaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        assessmentSession: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() },
      }),
    );

    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0, 1, 2] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 403 when request user is not session owner', async () => {
    setupTx({ userId: 'other-user' });

    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0, 1, 2] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 409 when session is already SUBMITTED', async () => {
    setupTx({ status: 'SUBMITTED' });

    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0, 1, 2] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 410 when session status is EXPIRED', async () => {
    setupTx({ status: 'EXPIRED' });

    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0, 1, 2] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 410 when expiresAt has passed (clock-based expiry)', async () => {
    setupTx({ expiresAt: new Date(Date.now() - 1000) });

    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0, 1, 2] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('throws 400 when answer count does not match totalQ', async () => {
    setupTx({ totalQ: 3 });

    await expect(
      service.submitQuiz({ sessionId: SESSION_ID, answers: [0, 1] }, USER_ID, 'trace-1'),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('calculates 100% when all answers are correct', async () => {
    setupTx();

    const result = await service.submitQuiz(
      { sessionId: SESSION_ID, answers: [0, 2, 1] }, // Q1→0, Q2→2, Q3→1 (all match correctIndex)
      USER_ID,
      'trace-1',
    );

    expect(result.data.score).toBe(100);
    expect(result.data.passed).toBe(true);
    expect(result.data.correctQ).toBe(3);
  });

  it('calculates 0% when all answers are wrong', async () => {
    setupTx();

    const result = await service.submitQuiz(
      { sessionId: SESSION_ID, answers: [3, 3, 3] }, // all wrong
      USER_ID,
      'trace-1',
    );

    expect(result.data.score).toBe(0);
    expect(result.data.passed).toBe(false);
  });

  it('marks session status as SUBMITTED on successful submit', async () => {
    let capturedStatus: string | undefined;
    const session = makeSession();
    mockTransaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        assessmentSession: {
          findUnique: vi.fn().mockResolvedValue(session),
          update: vi.fn().mockImplementation(({ data }: { data: { status?: string } }) => {
            capturedStatus = data.status;
            return Promise.resolve({ ...session, ...data });
          }),
        },
      };
      return fn(tx);
    });

    await service.submitQuiz(
      { sessionId: SESSION_ID, answers: [0, 2, 1] },
      USER_ID,
      'trace-1',
    );

    expect(capturedStatus).toBe('SUBMITTED');
  });
});

// ─── getCourseQuizStatus ──────────────────────────────────────────────────────

describe('AssessmentService.getCourseQuizStatus', () => {
  let service: InstanceType<typeof AssessmentService>;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AssessmentService(makeFakePrisma());
  });

  it('returns passed=true and correct passedAt when best score passes threshold', async () => {
    const submittedAt = new Date('2026-08-15T10:00:00Z');
    mockFindMany.mockResolvedValue([{ id: 's1', score: 90, correctQ: 9, totalQ: 10, submittedAt }]);

    const result = await service.getCourseQuizStatus('course-1', 'user-1', 'trace-1');

    expect(result.data.passed).toBe(true);
    expect(result.data.bestScore).toBe(90);
    expect(result.data.attemptCount).toBe(1);
    expect(result.data.passedAt).toEqual(submittedAt);
  });

  it('returns passed=false and passedAt=null when score below threshold', async () => {
    mockFindMany.mockResolvedValue([
      { id: 's1', score: 40, correctQ: 4, totalQ: 10, submittedAt: new Date() },
    ]);

    const result = await service.getCourseQuizStatus('course-1', 'user-1', 'trace-1');

    expect(result.data.passed).toBe(false);
    expect(result.data.passedAt).toBe(null);
  });

  it('returns bestScore=0, attemptCount=0, passed=false when no sessions', async () => {
    mockFindMany.mockResolvedValue([]);

    const result = await service.getCourseQuizStatus('course-1', 'user-1', 'trace-1');

    expect(result.data.bestScore).toBe(0);
    expect(result.data.attemptCount).toBe(0);
    expect(result.data.passed).toBe(false);
  });
});

describe('AssessmentService.regradeAttemptInternal', () => {
  it('reconciles completion after recording an instructor regrade', async () => {
    vi.clearAllMocks();
    const attempt = {
      id: 'attempt-1',
      enrollmentId: 'enrollment-1',
      answers: [{ itemKey: 'Q1', selectedKey: 'A' }],
      assessmentVersion: { purpose: 'COURSE_FINAL' },
    };
    const prisma: any = {
      supportActionAudit: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
      assessmentAttempt: { findUnique: vi.fn().mockResolvedValue(attempt) },
    };
    const completionService = { reconcileEnrollment: vi.fn().mockResolvedValue({}) };
    const service = new AssessmentService(prisma, completionService as never);
    regradeMocks.gradeAttempt.mockResolvedValue({ id: 'decision-1', isPassed: false });

    await service.regradeAttemptInternal('attempt-1', 'trace-1', {
      actorId: 'admin-1', reason: 'Corrected rubric', idempotencyKey: 'regrade-attempt-1',
    });

    expect(completionService.reconcileEnrollment).toHaveBeenCalledWith('enrollment-1', 'trace-1');
    expect(prisma.supportActionAudit.create).toHaveBeenCalledTimes(1);
  });
});
