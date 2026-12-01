import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { LessonService } from '../../src/modules/curriculum/application/lesson.service.js';
import { CourseVersionService } from '../../src/modules/course/application/course-version.service.js';
import { CoursePublishService } from '../../src/modules/course/application/course-publish.service.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
}));

describe.runIf(process.env.NODE_ENV === 'development')('CourseVersionService.publish on the normal development Course database', () => {
  const db = new PrismaService();
  const courseId = crypto.randomUUID();
  const chapterId = crypto.randomUUID();
  const lessonId = crypto.randomUUID();
  const actor = { userId: crypto.randomUUID(), userRole: 'CREATOR' };
  const lessons = new LessonService(db);
  const service = new CourseVersionService(db);
  let fixtureCreated = false;
  const input = {
    definitionQuality: 'LEGACY_PARTIAL' as const,
    completionMode: 'CONTENT_ONLY' as const,
    requiredAssessmentKeys: [],
    outcomeMappings: [],
    promise: {
      outcomes: ['Read the example'], targetLearners: ['Developers'], prerequisites: [],
      workload: 'A short reading', language: 'en', completionSummary: 'Read the article.',
    },
  };

  beforeAll(async () => {
    const target = resolveDevelopmentTarget('course', { includeGenericOverrides: false });
    if (process.env.DATABASE_URL !== target.connectionString) throw new Error('Use the guarded Course Development database wrapper.');
    await verifyDevelopmentTarget(target);
    const [identity] = await db.$queryRaw<Array<{ database: string; schema: string }>>`SELECT current_database()::text AS database, current_schema()::text AS schema`;
    expect(identity).toEqual({ database: target.database, schema: target.schema });
    await db.course.create({ data: {
      id: courseId, title: 'Publish race fixture', slug: `publish-race-${courseId}`,
      instructorId: actor.userId, thumbnail: 'https://example.test/cover.png', creatorResourceKind: 'SKILL',
    } });
    fixtureCreated = true;
    await db.chapter.create({ data: { id: chapterId, courseId, title: 'Draft section' } });
    await db.lesson.create({ data: {
      id: lessonId, chapterId, title: 'Draft article', sourceType: 'UPLOAD',
      content: 'Before edit', isFree: true,
    } });
  });

  afterAll(async () => {
    if (!fixtureCreated) { await db.$disconnect(); return; }
    // This fixture has no enrollment, submission, receipt, or learner evidence references.
    console.info('Cleaning isolated publish-race fixture', { courseId, chapterId, lessonId });
    await db.course.deleteMany({ where: { id: courseId } });
    expect(await db.course.count({ where: { id: courseId } })).toBe(0);
    await db.$disconnect();
  });

  it('rejects the stale snapshot after an author edit commits, then publishes the fresh draft idempotently', async () => {
    const original = await service.publish(courseId, input);
    const findUnique = vi.spyOn(db.course, 'findUnique');
    const read = db.course.findUnique.bind(db.course);
    findUnique.mockImplementationOnce(async (args) => {
      const staleDraft = await read(args);
      await lessons.update({
        courseId, chapterId, lessonId, data: { content: 'After edit' }, actor,
      });
      return staleDraft;
    });

    await expect(service.publish(courseId, input)).rejects.toThrow('draft changed');
    expect(await db.courseVersion.count({ where: { courseId } })).toBe(1);
    expect(await db.courseVersion.findUniqueOrThrow({ where: { id: original.id } })).toMatchObject({ status: 'PUBLISHED', sourceFingerprint: original.sourceFingerprint });
    expect(await db.course.findUniqueOrThrow({ where: { id: courseId } })).toMatchObject({ status: 'PUBLISHED', draftRevision: 1 });
    findUnique.mockRestore();

    const published = await service.publish(courseId, input);
    expect(published.sections[0].lessons[0].content).toBe('After edit');
    expect(await service.publish(courseId, input)).toMatchObject({ id: published.id, sourceFingerprint: published.sourceFingerprint });
    expect(await db.courseVersion.count({ where: { courseId } })).toBe(2);
    expect(await db.lessonVersion.findFirstOrThrow({ where: { sectionVersion: { courseVersionId: original.id } } })).toMatchObject({ content: 'Before edit' });
  });

  it('fences stale thumbnail readiness through the Creator owner command while retaining the published pin', async () => {
    const workflow = new CoursePublishService(db, service, {} as never);
    const command = {
      ...input, outcomeMappings: [{ outcome: input.promise.outcomes[0], lessonKeys: [`lesson:${lessonId}`], assessmentVersionIds: [] }],
    };
    const readiness = await workflow.preflight({ courseId, instructorId: actor.userId, userRole: actor.userRole, payload: command, traceId: courseId });
    expect(readiness.kind).toBe('ready');
    if (readiness.kind !== 'ready') throw new Error('Fixture readiness failed');
    const oldVersion = await db.courseVersion.findFirstOrThrow({ where: { courseId, status: 'PUBLISHED' } });
    // Inject an independent committed edit into this run-owned draft between owner commands.
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM courses WHERE id = ${courseId} FOR UPDATE`;
      await tx.course.update({ where: { id: courseId }, data: { thumbnail: 'https://example.test/new-cover.png', draftRevision: { increment: 1 } } });
    });
    const stale = { ...command, thumbnail: 'https://example.test/cover.png', expectedSourceFingerprint: readiness.result.sourceFingerprint };
    await expect(workflow.publish(courseId, actor.userId, actor.userRole, { ...stale, expectedDraftRevision: readiness.draftRevision }, courseId)).rejects.toThrow('draft changed');
    await expect(workflow.publish(courseId, actor.userId, actor.userRole, stale, courseId)).rejects.toThrow('draft changed');
    expect(await db.courseVersion.findUniqueOrThrow({ where: { id: oldVersion.id } })).toMatchObject({ status: 'PUBLISHED', thumbnail: oldVersion.thumbnail, sourceFingerprint: oldVersion.sourceFingerprint });
    expect(await db.courseVersion.count({ where: { courseId } })).toBe(2);
  });
});
