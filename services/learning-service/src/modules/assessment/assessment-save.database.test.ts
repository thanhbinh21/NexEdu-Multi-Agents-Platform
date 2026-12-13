import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../../scripts/lib/development-targets.mjs';
import { AssessmentAttemptService } from './assessment-attempt.service.js';
import { DeterministicGradingService } from './deterministic-grading.service.js';

it.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('preserves the accepted answer on a stale revision in PostgreSQL', async () => {
  await verifyDevelopmentTarget(resolveDevelopmentTarget('learning', { env: { ...process.env, NODE_ENV: 'development' } }));
  const db = new PrismaService();
  const rollback = new Error('ROLLBACK_ASSESSMENT_FIXTURE');
  try {
    await expect(db.$transaction(async tx => {
      const userId = randomUUID();
      const courseId = randomUUID();
      const enrollment = await tx.enrollment.create({ data: { userId, courseId } });
      const version = await tx.assessmentVersion.create({ data: {
        assessment: { create: { courseId } }, title: 'Revision check', versionNumber: 1, status: 'PUBLISHED',
        items: { create: { itemKey: 'Q1', prompt: 'Select', correctKey: 'A', choices: [{ key: 'A' }, { key: 'B' }] } },
      } });
      const attempt = await tx.assessmentAttempt.create({ data: {
        enrollmentId: enrollment.id, assessmentVersionId: version.id, attemptNumber: 1, status: 'IN_PROGRESS',
      } });
      // Run service writes inside the fixture transaction so no attempt survives the test.
      const fixture = {
        $transaction: (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
      } as unknown as PrismaService;
      const grader = new DeterministicGradingService(fixture);
      const service = new AssessmentAttemptService(fixture, grader, {} as never);
      const save = (selectedKey: string, revision: number) =>
        service.saveAnswer(userId, attempt.id, { itemKey: 'Q1', selectedKey, revision });
      await save('A', 0);
      await save('B', 1);
      await expect(save('A', 1)).rejects.toMatchObject({ status: 409 });
      expect(await tx.attemptAnswer.findMany({ where: { attemptId: attempt.id } }))
        .toEqual([expect.objectContaining({ selectedKey: 'B', revision: 2 })]);
      await tx.assessmentAttempt.update({ where: { id: attempt.id }, data: { status: 'SUBMITTED', submittedAt: new Date() } });
      const grade = await grader.gradeAttempt(attempt.id, [{ itemKey: 'Q1', selectedKey: 'A' }]);
      expect(grade.percentage).toBe(0);
      expect((await grader.gradeAttempt(attempt.id, [])).id).toBe(grade.id);
      expect(await tx.gradingDecision.count({ where: { attemptId: attempt.id } })).toBe(1);
      await expect(save('A', 2)).rejects.toMatchObject({ status: 409 });
      throw rollback;
    }, { timeout: 20000 })).rejects.toBe(rollback);
  } finally {
    await db.$disconnect();
  }
}, 30000);
