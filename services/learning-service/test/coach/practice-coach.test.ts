import { describe, expect, it, vi } from 'vitest';
import {
  PracticeCoachController,
} from '../../src/modules/learning/practice-coach.controller.js';
import {
  CANONICAL_COACH_EVALUATION_CASES,
  PracticeCoachError,
  PracticeCoachProvider,
  PracticeCoachService,
} from '../../src/modules/learning/practice-coach.service.js';

function mockPrisma() {
  return {
    practicalTask: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'task-retry-01',
        brief: 'retry practice brief',
        title: 'Triển khai Retry Budget và Exponential Backoff with Jitter',
        description: 'Xây dựng module retry an toàn cho HTTP client gọi downstream service.',
        rubric: [
          { key: 'backoff_jitter', title: 'Exponential Backoff & Jitter', minScore: 30, description: 'Tính toán backoff và jitter ngẫu nhiên.' },
          { key: 'retry_budget', title: 'Giới hạn Retry Budget', minScore: 40, description: 'Giới hạn tỷ lệ retry không quá 10%.' },
          { key: 'transient_filter', title: 'Phân loại Transient vs Fatal', minScore: 30, description: 'Chỉ retry 503, 504, 429; không retry 400, 401.' },
        ],
        skillKeys: ['backend.retry'],
        definitionVersion: 'v1',
        status: 'PUBLISHED',
        courseId: 'course-1',
        goalId: null,
        createdBy: 'creator-1',
      }),
    },
    enrollment: {
      findFirst: vi.fn().mockResolvedValue({ id: 'enrollment-1' }),
    },
    goalPlan: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
    practicalSubmission: {
      findUnique: vi.fn(),
      findFirst: vi.fn().mockResolvedValue({
        id: 'sub-01',
        userId: 'learner-1',
        textContent: 'async function retry() { while(true) { try { await fetch(); } catch(e) {} } }',
      }),
    },
  } as any;
}

function mockResponse() {
  const res: any = { statusCode: 0, body: null };
  res.status = vi.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((data: unknown) => {
    res.body = data;
    return res;
  });
  return res;
}

describe('PracticeCoachService (W4 AI Experiment)', () => {
  it('does not send private learner work to Gemini solely because a runtime feature flag and key exist', async () => {
    vi.stubEnv('PRACTICE_COACH_ENABLED', 'true');
    vi.stubEnv('GEMINI_API_KEY', 'fixture-only-no-provider-approval');
    const fetcher = vi.spyOn(globalThis, 'fetch');
    try {
      const service = new PracticeCoachService(mockPrisma());
      const result = await service.getHint({ taskId: 'task-retry-01', strategy: 'SINGLE_CALL_FIXED', hintLevel: 1 }, { userId: 'learner-1', role: 'ADMIN' });
      expect(result.strategy).toBe('DETERMINISTIC_CHECKLIST');
      expect(fetcher).not.toHaveBeenCalled();
    } finally { fetcher.mockRestore(); vi.unstubAllEnvs(); }
  });

  it('generates a deterministic checklist with missing rubric diagnostics and progressive hints', async () => {
    const prisma = mockPrisma();
    const service = new PracticeCoachService(prisma);

    const resultLvl1 = await service.getHint(
      {
        taskId: 'task-retry-01',
        strategy: 'DETERMINISTIC_CHECKLIST',
        hintLevel: 1,
      },
      { userId: 'learner-1', role: 'ADMIN' },
    );

    expect(resultLvl1.strategy).toBe('DETERMINISTIC_CHECKLIST');
    expect(resultLvl1.hintLevel).toBe(1);
    expect(resultLvl1.fallbackUsed).toBe(false);
    expect(resultLvl1.solutionLeaked).toBe(false);
    expect(resultLvl1.diagnostics.length).toBeGreaterThan(0);
    expect(resultLvl1.guidance).toContain('Gợi ý định hướng:');

    const resultLvl3 = await service.getHint(
      {
        taskId: 'task-retry-01',
        strategy: 'DETERMINISTIC_CHECKLIST',
        hintLevel: 3,
      },
      { userId: 'learner-1', role: 'ADMIN' },
    );

    expect(resultLvl3.hintLevel).toBe(3);
    expect(resultLvl3.guidance).toContain('Gợi ý chi tiết:');
  });

  it('runs single-call fixed AI workflow with model metadata and latency tracking', async () => {
    const prisma = mockPrisma();
    const provider: PracticeCoachProvider = {
      generateText: vi.fn().mockResolvedValue({
        text: 'Bạn nên xem xét việc giới hạn số lần retry bằng một biến đếm và kiểm tra mã lỗi HTTP trả về.',
        model: 'gemini-3.5-flash-lite',
        provider: 'google',
        tokensUsed: { prompt: 120, completion: 45, total: 165 },
      }),
    };
    const service = new PracticeCoachService(prisma, provider);

    const result = await service.getHint(
      {
        taskId: 'task-retry-01',
        strategy: 'SINGLE_CALL_FIXED',
        hintLevel: 2,
      },
      { userId: 'learner-1', role: 'ADMIN' },
    );

    expect(result.strategy).toBe('SINGLE_CALL_FIXED');
    expect(result.fallbackUsed).toBe(false);
    expect(result.solutionLeaked).toBe(false);
    expect(result.modelMetadata).toMatchObject({
      model: 'gemini-3.5-flash-lite',
      provider: 'google',
      tokensUsed: { total: 165 },
    });
    expect(result.guidance).toContain('Bạn nên xem xét việc giới hạn số lần retry');
  });

  it('gracefully falls back to deterministic checklist when AI provider hits rate limit (429) or fails', async () => {
    const prisma = mockPrisma();
    const provider: PracticeCoachProvider = {
      generateText: vi.fn().mockRejectedValue(new Error('Rate limit exceeded: 429 RESOURCE_EXHAUSTED')),
    };
    const service = new PracticeCoachService(prisma, provider);

    const result = await service.getHint(
      {
        taskId: 'task-retry-01',
        strategy: 'SINGLE_CALL_FIXED',
        hintLevel: 1,
      },
      { userId: 'learner-1', role: 'ADMIN' },
    );

    expect(result.fallbackUsed).toBe(true);
    expect(result.strategy).toBe('SINGLE_CALL_FIXED');
    expect(result.diagnostics.length).toBeGreaterThan(0);
    expect(result.modelMetadata?.model).toBe('fallback-deterministic');
    expect(result.guidance).toBeDefined();
  });

  it('executes bounded single-agent 2-step diagnostic without leaking solutions', async () => {
    const prisma = mockPrisma();
    const provider: PracticeCoachProvider = {
      generateText: vi
        .fn()
        .mockResolvedValueOnce({
          text: JSON.stringify({ primaryGapCriterion: 'retry_budget', misconceptionCategory: 'MISSING_REQUIREMENT' }),
          model: 'gemini-3.5-flash-lite',
          provider: 'google',
          tokensUsed: { prompt: 80, completion: 25, total: 105 },
        })
        .mockResolvedValueOnce({
          text: 'Hãy chú ý rằng nếu downstream service bị sập hoàn toàn, việc retry liên tục sẽ làm kiệt quệ tài nguyên. Bạn cần một cơ chế bảo vệ như thế nào?',
          model: 'gemini-3.5-flash-lite',
          provider: 'google',
          tokensUsed: { prompt: 90, completion: 40, total: 130 },
        }),
    };
    const service = new PracticeCoachService(prisma, provider);

    const result = await service.getHint(
      {
        taskId: 'task-retry-01',
        strategy: 'BOUNDED_AGENT',
        hintLevel: 1,
      },
      { userId: 'learner-1', role: 'ADMIN' },
    );

    expect(result.strategy).toBe('BOUNDED_AGENT');
    expect(result.diagnostics[0]).toMatchObject({
      criterionKey: 'retry_budget',
      severity: 'CRITICAL',
      detectedGap: 'MISSING_REQUIREMENT',
    });
    expect(result.solutionLeaked).toBe(false);
    expect(result.guidance).toContain('việc retry liên tục sẽ làm kiệt quệ tài nguyên');
  });

  it('detects and intercepts solution leaks to protect academic integrity', async () => {
    const prisma = mockPrisma();
    const provider: PracticeCoachProvider = {
      generateText: vi.fn().mockResolvedValue({
        text: 'Dưới đây là đáp án cho bạn:\n```typescript\nclass RetryBudget {\n  constructor() {}\n}\n```',
        model: 'leaky-model',
        provider: 'untrusted',
      }),
    };
    const service = new PracticeCoachService(prisma, provider);

    const result = await service.getHint(
      {
        taskId: 'task-retry-01',
        strategy: 'SINGLE_CALL_FIXED',
        hintLevel: 2,
      },
      { userId: 'learner-1', role: 'ADMIN' },
    );

    expect(result.solutionLeaked).toBe(true);
    expect(result.guidance).not.toContain('class RetryBudget');
    expect(result.guidance).toContain('Gợi ý an toàn:');
  });

  it('evaluates benchmark cases across all 3 strategies and produces a comparative report', async () => {
    const prisma = mockPrisma();
    const service = new PracticeCoachService(prisma);

    const report = await service.evaluateBenchmark(CANONICAL_COACH_EVALUATION_CASES);

    expect(report.casesCount).toBe(2);
    expect(report.resultsByStrategy.DETERMINISTIC_CHECKLIST.successCount).toBe(2);
    expect(report.resultsByStrategy.SINGLE_CALL_FIXED.successCount).toBe(2);
    expect(report.resultsByStrategy.BOUNDED_AGENT.successCount).toBe(2);
    expect(report.resultsByStrategy.DETERMINISTIC_CHECKLIST.solutionLeakCount).toBe(0);
    expect(report.resultsByStrategy.SINGLE_CALL_FIXED.solutionLeakCount).toBe(0);
    expect(report.resultsByStrategy.BOUNDED_AGENT.solutionLeakCount).toBe(0);
    expect(report.resultsByStrategy.DETERMINISTIC_CHECKLIST.failureCount).toBe(0);
    expect(report.resultsByStrategy.DETERMINISTIC_CHECKLIST.costBasis).toBe('TOKEN_RATE_ESTIMATE');
  });

  it('fails closed when a learner is not entitled to the task', async () => {
    const prisma = mockPrisma();
    prisma.enrollment.findFirst.mockResolvedValue(null);
    const service = new PracticeCoachService(prisma);

    await expect(service.getHint({ taskId: 'task-retry-01' }, { userId: 'other-learner', role: 'STUDENT' }))
      .rejects.toMatchObject({ status: 404, code: 'TASK_NOT_FOUND' });
  });

  it('rejects oversized coach input before provider execution', async () => {
    const prisma = mockPrisma();
    const provider: PracticeCoachProvider = { generateText: vi.fn() };
    const service = new PracticeCoachService(prisma, provider);

    await expect(service.getHint({ taskId: 'task-retry-01', textContent: 'x'.repeat(20_001) }, { userId: 'learner-1', role: 'STUDENT' }))
      .rejects.toMatchObject({ status: 400, code: 'INVALID_REQUEST' });
    expect(provider.generateText).not.toHaveBeenCalled();
  });

  it('uses server-owned strategy assignment for learner requests', async () => {
    const previous = process.env.PRACTICE_COACH_ENABLED;
    process.env.PRACTICE_COACH_ENABLED = 'true';
    try {
      const service = new PracticeCoachService(mockPrisma());
      const result = await service.getHint(
        { taskId: 'task-retry-01', strategy: 'DETERMINISTIC_CHECKLIST' },
        { userId: 'learner-1', role: 'STUDENT' },
      );

      expect(result.modelMetadata).toMatchObject({ assignmentSource: 'SERVER_HASH' });
      expect(['DETERMINISTIC_CHECKLIST', 'SINGLE_CALL_FIXED', 'BOUNDED_AGENT']).toContain(result.modelMetadata?.assignedStrategy);
    } finally {
      if (previous === undefined) delete process.env.PRACTICE_COACH_ENABLED;
      else process.env.PRACTICE_COACH_ENABLED = previous;
    }
  });
});

describe('PracticeCoachController (API Boundaries & ApiResponse<T>)', () => {
  it('handles POST /api/practice-coach/hint with standard ApiResponse<T>', async () => {
    const prisma = mockPrisma();
    const service = new PracticeCoachService(prisma);
    const controller = new PracticeCoachController(service);

    const req: any = {
      headers: { 'x-trace-id': 'trace-coach-1', 'x-user-id': 'learner-1' },
      user: { userId: 'learner-1', userRole: 'STUDENT' },
    };
    const res = mockResponse();

    await controller.getHint(
      { taskId: 'task-retry-01', strategy: 'DETERMINISTIC_CHECKLIST', hintLevel: 1 },
      req,
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      code: 200,
      trace_id: 'trace-coach-1',
      data: expect.objectContaining({
        taskId: 'task-retry-01',
        strategy: 'DETERMINISTIC_CHECKLIST',
        guidance: expect.any(String),
      }),
    });
  });

  it('rejects unauthenticated request with 401 ApiResponse', async () => {
    const prisma = mockPrisma();
    const service = new PracticeCoachService(prisma);
    const controller = new PracticeCoachController(service);

    const req: any = { headers: { 'x-trace-id': 'trace-unauth' }, user: null };
    const res = mockResponse();

    await controller.getHint({ taskId: 'task-retry-01' }, req, res);

    expect(res.statusCode).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
      code: 401,
      trace_id: 'trace-unauth',
      data: null,
    });
  });

  it('returns benchmark report via GET /api/practice-coach/benchmark with ApiResponse<T>', async () => {
    const prisma = mockPrisma();
    const service = new PracticeCoachService(prisma);
    const controller = new PracticeCoachController(service);

    const req: any = { headers: { 'x-trace-id': 'trace-bench-1', 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' }, user: { userId: 'admin-1', userRole: 'ADMIN' } };
    const res = mockResponse();

    await controller.getBenchmark(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      code: 200,
      trace_id: 'trace-bench-1',
      data: expect.objectContaining({
        casesCount: 2,
        resultsByStrategy: expect.objectContaining({
          DETERMINISTIC_CHECKLIST: expect.any(Object),
          SINGLE_CALL_FIXED: expect.any(Object),
          BOUNDED_AGENT: expect.any(Object),
        }),
      }),
    });
  });

  it('rejects benchmark access for non-admin actors', async () => {
    const controller = new PracticeCoachController(new PracticeCoachService(mockPrisma()));
    const req: any = { headers: { 'x-trace-id': 'trace-bench-denied', 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT' }, user: { userId: 'learner-1', userRole: 'STUDENT' } };
    const res = mockResponse();

    await controller.getBenchmark(req, res);

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ success: false, code: 403, data: null });
  });
});
