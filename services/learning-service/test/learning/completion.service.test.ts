import { beforeEach, describe, expect, it, vi } from 'vitest';

const getCourseVersionById = vi.fn();
vi.mock('../../src/lib/course-client.js', () => ({ getCourseVersionById }));
vi.mock('../../src/lib/auth-client.js', () => ({ getUserDisplayName: vi.fn().mockResolvedValue('Nguyễn Văn A') }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const { CompletionService } = await import('../../src/learning/completion.service.js');

function createPrismaMock() {
  const decisions: any[] = [];
  const certificates: any[] = [];
  const outbox: any[] = [];
  const tx: any = {
    completionDecision: {
      findUnique: vi.fn(async ({ where }: any) => decisions.find((item) => item.decisionFingerprint === where.decisionFingerprint) ?? null),
      create: vi.fn(async ({ data }: any) => {
        const value = { id: `decision-${decisions.length + 1}`, evaluatedAt: new Date('2026-08-20T00:00:00Z'), ...data };
        decisions.push(value);
        return value;
      }),
    },
    certificate: {
      findUnique: vi.fn(async ({ where }: any) => certificates.find((item) => item.completionDecisionId === where.completionDecisionId) ?? null),
      updateMany: vi.fn(async ({ where, data }: any) => {
        certificates.filter((item) => item.enrollmentId === where.enrollmentId && item.status === where.status).forEach((item) => Object.assign(item, data));
        return { count: certificates.length };
      }),
      create: vi.fn(async ({ data }: any) => {
        const value = { id: `certificate-${certificates.length + 1}`, issuedAt: new Date('2026-08-20T00:00:00Z'), ...data };
        certificates.push(value);
        return value;
      }),
    },
    outboxEvent: {
      findUnique: vi.fn(async ({ where }: any) => outbox.find((item) => item.dedupeKey === where.dedupeKey) ?? null),
      upsert: vi.fn(async ({ create }: any) => {
        const value = { id: `outbox-${outbox.length + 1}`, ...create };
        outbox.push(value);
        return value;
      }),
    },
  };
  return {
    decisions, certificates, outbox,
    enrollment: { findUnique: vi.fn() },
    lessonCompletionEvidence: { findMany: vi.fn() },
    assessmentAttempt: { findMany: vi.fn() },
    $transaction: vi.fn(async (callback: (client: any) => unknown) => callback(tx)),
    tx,
  };
}

describe('CompletionService.reconcileEnrollment', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: InstanceType<typeof CompletionService>;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.enrollment.findUnique.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111', userId: 'user-1',
      courseId: '22222222-2222-4222-8222-222222222222',
      courseVersionId: '33333333-3333-4333-8333-333333333333',
    });
    prisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      { lessonVersionId: 'lesson-version-a', stableLessonKey: 'lesson:a' },
      { lessonVersionId: 'lesson-version-b', stableLessonKey: 'lesson:b' },
    ]);
    prisma.assessmentAttempt.findMany.mockResolvedValue([]);
    getCourseVersionById.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      courseId: '22222222-2222-4222-8222-222222222222', title: 'Khóa học',
      completionPolicy: {
        schemaVersion: 1, evaluatorVersion: 'v2.0.0',
        requiredLessonKeys: ['lesson:a', 'lesson:b'], requiredAssessmentKeys: [],
      },
      sections: [{
        lessons: [
          { id: 'lesson-version-a', stableLessonKey: 'lesson:a' },
          { id: 'lesson-version-b', stableLessonKey: 'lesson:b' },
        ],
      }],
    });
    service = new CompletionService(prisma as never);
  });

  it('creates one decision, certificate and canonical outbox events when eligible', async () => {
    const result = await service.reconcileEnrollment('11111111-1111-4111-8111-111111111111', 'trace-1');

    expect(result.decision.outcome).toBe('COMPLETED');
    expect(result.certificate?.status).toBe('ISSUED');
    expect(prisma.outbox.map((event) => event.topic)).toEqual([
      'learning.completion.decided.v1', 'learning.certificate.issued.v1',
    ]);
  });

  it('is idempotent for the same policy and evidence', async () => {
    const first = await service.reconcileEnrollment('11111111-1111-4111-8111-111111111111', 'trace-1');
    const second = await service.reconcileEnrollment('11111111-1111-4111-8111-111111111111', 'trace-2');

    expect(second.decision.id).toBe(first.decision.id);
    expect(second.certificate?.id).toBe(first.certificate?.id);
    expect(prisma.tx.completionDecision.create).toHaveBeenCalledTimes(1);
    expect(prisma.tx.certificate.create).toHaveBeenCalledTimes(1);
  });

  it('ignores evidence from another pinned course version', async () => {
    prisma.lessonCompletionEvidence.findMany.mockResolvedValue([
      { lessonVersionId: 'lesson-version-a', stableLessonKey: 'lesson:a' },
      { lessonVersionId: 'old-lesson-version-a', stableLessonKey: 'lesson:a' },
    ]);

    await service.reconcileEnrollment('11111111-1111-4111-8111-111111111111');

    expect(prisma.tx.completionDecision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        outcome: 'INELIGIBLE',
        evidenceSummary: expect.objectContaining({ completedLessonKeys: ['lesson:a'] }),
      }),
    }));
  });
});
