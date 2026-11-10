import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { CourseVersionService } from '../../src/modules/course/application/course-version.service.js';
import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';
import * as learningClient from '../../src/infrastructure/clients/learning-client.js';

vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({ fetchInternalAssessmentVersion: vi.fn() }));

// Explicit opt-in: these tests create and remove only their own UUID fixtures.
describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Publishing with the development database', () => {
  const courseId = randomUUID();
  const packId = randomUUID();
  const lessonId = randomUUID();
  const assessmentVersionId = randomUUID();
  let prisma: PrismaService;
  const promise = { outcomes: ['Explain retry safety'], targetLearners: ['Developers'], prerequisites: [],
    workload: '20 minutes', language: 'en', completionSummary: 'Complete the required article' };

  beforeAll(async () => {
    await import('../../src/lib/load-env.js');
    const target = new URL(process.env.DATABASE_URL!);
    if (!['test', 'development'].includes(process.env.NODE_ENV ?? '') || /prod|production|shared|staging|main/i.test(`${target.hostname}${target.pathname}`)) {
      throw new Error('Database regression requires a verified development/test target');
    }
    prisma = new PrismaService();
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValue({
      id: assessmentVersionId, assessmentId: randomUUID(), courseId, status: 'PUBLISHED',
      purpose: 'COURSE_COMPLETION', passScore: 80, attemptLimit: 3, timeLimitSec: 1800, versionNumber: 1,
      itemKeys: ['Q1'],
    });
    await prisma.course.create({ data: {
      id: courseId, title: 'Publishing regression fixture', slug: `test-${courseId}`, instructorId: courseId,
      thumbnail: 'https://example.com/cover.jpg',
      chapters: { create: { title: 'Retry safety', lessons: { create: { id: lessonId, title: 'Article', content: 'Retry only idempotent operations.', isFree: true } } } },
    } });
  }, 30000);

  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.goalLearningPack.deleteMany({ where: { id: packId } });
      await prisma.course.deleteMany({ where: { id: courseId } });
    } finally { await prisma.$disconnect(); }
  }, 30000);

  it('rejects a blank republish and preserves the prior version', async () => {
    const publisher = new CourseVersionService(prisma);
    const outcomeMappings = [{ outcome: promise.outcomes[0], lessonKeys: [`lesson:${lessonId}`], assessmentVersionIds: [assessmentVersionId], assessmentEvidence: [{ assessmentVersionId, itemKeys: ['Q1'] }] }];
    const publishInput = { promise, outcomeMappings, requiredAssessmentKeys: [assessmentVersionId] };
    const published = await publisher.publish(courseId, publishInput);
    await prisma.lesson.update({ where: { id: lessonId }, data: { content: ' \n\t' } });
    await expect(publisher.publish(courseId, publishInput)).rejects.toThrow('requires text content before publish');
    const versions = await prisma.courseVersion.findMany({ where: { courseId } });
    expect(versions.map(({ id, status }) => ({ id, status }))).toEqual([{ id: published.id, status: 'PUBLISHED' }]);
    expect(Number((await prisma.course.findUniqueOrThrow({ where: { id: courseId } })).price)).toBe(Number(published.price));
  }, 30000);

  it('exposes course-bound unit metadata without protected content in public list and detail', async () => {
    await prisma.goalLearningPack.create({ data: {
      id: packId, key: packId, title: 'Pack fixture', ownerId: courseId,
      versions: { create: { version: 1, goalId: packId, title: 'Pack fixture', ownerId: courseId, status: 'PUBLISHED',
        units: { create: { key: 'RETRY', title: 'Retry safety', conceptKey: 'retry', summary: 'Public summary', mentalModel: 'Protected model', courseId } },
      } },
    } });
    const controller = new GoalPackController(prisma);
    const req: any = { headers: {}, params: { key: packId }, query: { goalId: packId } };
    for (const method of ['listPublicPacks', 'getPublicPack'] as const) {
      const res: any = { status: () => res, json: (body: unknown) => body };
      const body: any = await controller[method](req, res);
      expect(body.success).toBe(true);
      const pack = Array.isArray(body.data) ? body.data[0] : body.data;
      expect(pack.units).toHaveLength(1);
      expect(pack.units[0]).toMatchObject({ courseId, title: 'Retry safety', summary: 'Public summary' });
      expect(pack.units[0]).not.toHaveProperty('mentalModel');
      expect(pack.units[0]).not.toHaveProperty('assessmentBlueprint');
    }
  }, 30000);
});
