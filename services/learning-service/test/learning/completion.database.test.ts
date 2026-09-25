import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { CompletionService } from '../../src/learning/completion.service.js';
import { getCourseVersionById } from '../../src/lib/course-client.js';

// Other owner services are external boundaries; score queries and reconciliation use real Prisma.
vi.mock('../../src/lib/course-client.js', () => ({ getCourseVersionById: vi.fn() }));
vi.mock('../../src/lib/auth-client.js', () => ({ getUserDisplayName: vi.fn().mockResolvedValue('Regression learner') }));

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Completion with the development database', () => {
  const enrollmentId = randomUUID();
  const assessmentId = randomUUID();
  const assessmentVersionId = randomUUID();
  const courseId = randomUUID();
  const courseVersionId = randomUUID();
  const userId = randomUUID();
  let prisma: PrismaService;

  beforeAll(async () => {
    await import('../../src/lib/load-env.js');
    const target = new URL(process.env.DATABASE_URL!);
    if (!['test', 'development'].includes(process.env.NODE_ENV ?? '') || /prod|production|shared|staging|main/i.test(`${target.hostname}${target.pathname}`)) {
      throw new Error('Database regression requires a verified development/test target');
    }
    prisma = new PrismaService();
    await prisma.enrollment.create({ data: { id: enrollmentId, userId, courseId, courseVersionId, orderId: `FREE-${enrollmentId}` } });
    await prisma.assessment.create({ data: { id: assessmentId, courseId, versions: { create: {
      id: assessmentVersionId, versionNumber: 1, title: 'Score boundary', status: 'PUBLISHED', passScore: 60,
    } } } });
    vi.mocked(getCourseVersionById).mockResolvedValue({ id: courseVersionId, courseId, title: 'Score policy', sections: [],
      completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v2.0.0', requiredLessonKeys: [], requiredAssessmentKeys: [assessmentVersionId], minPassScore: 90 },
    } as never);
  }, 30000);

  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.outboxEvent.deleteMany({ where: { eventKey: userId } });
      await prisma.certificate.deleteMany({ where: { enrollmentId } });
      await prisma.enrollment.deleteMany({ where: { id: enrollmentId } });
      await prisma.assessment.deleteMany({ where: { id: assessmentId } });
    } finally { await prisma.$disconnect(); }
  }, 30000);

  it('requires the Course threshold even when the assessment passed, including the exact boundary', async () => {
    const service = new CompletionService(prisma);
    const attempt = await prisma.assessmentAttempt.create({ data: {
      enrollmentId, assessmentVersionId, attemptNumber: 1, isPassed: true, percentage: 70,
    } });
    for (const score of [70, 89, 90, 91]) {
      await prisma.assessmentAttempt.update({ where: { id: attempt.id }, data: { percentage: score } });
      const result = await service.reconcileEnrollment(enrollmentId);
      expect(result.decision.outcome).toBe(score < 90 ? 'INELIGIBLE' : 'COMPLETED');
      if (score < 90) expect(result.certificate).toBeNull();
      else expect(result.certificate?.status).toBe('ISSUED');
    }
    expect(await prisma.certificate.count({ where: { enrollmentId } })).toBe(1);
  }, 30000);
});
