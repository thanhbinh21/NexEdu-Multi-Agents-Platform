import crypto from 'node:crypto';
import '../infrastructure/runtime/load-env.js';
import { PrismaClient, type Prisma } from '../generated/prisma/index.js';
import { getCourseById, getCourseVersionById } from '../infrastructure/clients/course-client.js';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

type Counters = {
  enrollmentsScanned: number;
  enrollmentsPinnable: number;
  enrollmentsUpdated: number;
  resumeStatesCreated: number;
  completionEvidenceCreated: number;
  missingCourseVersion: number;
  unmappedLessons: number;
};

async function main() {
  const counters: Counters = {
    enrollmentsScanned: 0,
    enrollmentsPinnable: 0,
    enrollmentsUpdated: 0,
    resumeStatesCreated: 0,
    completionEvidenceCreated: 0,
    missingCourseVersion: 0,
    unmappedLessons: 0,
  };
  const enrollments = await prisma.enrollment.findMany({
    where: { courseVersionId: null },
    orderBy: { id: 'asc' },
  });
  counters.enrollmentsScanned = enrollments.length;

  for (const enrollment of enrollments) {
    const course = await getCourseById(enrollment.courseId);
    if (!course?.activeVersionId) {
      counters.missingCourseVersion++;
      continue;
    }
    const version = await getCourseVersionById(course.activeVersionId);
    if (!version || version.courseId !== enrollment.courseId) {
      counters.missingCourseVersion++;
      continue;
    }
    counters.enrollmentsPinnable++;
    const lessonByLegacyId = new Map(
      version.sections.flatMap((section) => section.lessons).map((lesson) => [
        lesson.stableLessonKey.replace(/^lesson:/, ''),
        lesson,
      ]),
    );
    const progressRows = await prisma.lessonProgress.findMany({
      where: { userId: enrollment.userId, courseId: enrollment.courseId },
    });
    const mapped = progressRows.flatMap((progress) => {
      const lesson = lessonByLegacyId.get(progress.lessonId);
      if (!lesson) {
        counters.unmappedLessons++;
        return [];
      }
      return [{ progress, lesson }];
    });

    if (!apply) {
      counters.resumeStatesCreated += mapped.length;
      counters.completionEvidenceCreated += mapped.filter(({ progress }) => progress.isCompleted).length;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.enrollment.updateMany({
        where: { id: enrollment.id, courseVersionId: null },
        data: { courseVersionId: version.id },
      });
      counters.enrollmentsUpdated += updated.count;
      for (const { progress, lesson } of mapped) {
        await tx.lessonResumeState.upsert({
          where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: lesson.id } },
          create: {
            enrollmentId: enrollment.id,
            lessonVersionId: lesson.id,
            stableLessonKey: lesson.stableLessonKey,
            positionSec: Math.max(0, Math.min(progress.lastWatched, lesson.duration)),
          },
          update: {},
        });
        counters.resumeStatesCreated++;
        if (progress.isCompleted) {
          const snapshot = {
            evidenceQuality: 'LEGACY_PARTIAL',
            source: 'LessonProgress',
            legacyProgressId: progress.id,
            lastWatched: progress.lastWatched,
          };
          await tx.lessonCompletionEvidence.upsert({
            where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: lesson.id } },
            create: {
              enrollmentId: enrollment.id,
              lessonVersionId: lesson.id,
              stableLessonKey: lesson.stableLessonKey,
              ruleType: 'LEGACY_COMPLETE',
              evidenceSnapshot: snapshot as Prisma.InputJsonValue,
              evidenceHash: crypto.createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
              completedAt: progress.updatedAt,
            },
            update: {},
          });
          counters.completionEvidenceCreated++;
        }
      }
      await tx.certificate.updateMany({
        where: { enrollmentId: enrollment.id, courseVersionId: { startsWith: 'legacy-unpinned:' } },
        data: { courseVersionId: version.id },
      });
      await tx.completionDecision.updateMany({
        where: { enrollmentId: enrollment.id, courseVersionId: { startsWith: 'legacy-unpinned:' } },
        data: { courseVersionId: version.id },
      });
    });
  }

  const checksum = crypto.createHash('sha256').update(JSON.stringify(counters)).digest('hex');
  process.stdout.write(`${JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', counters, checksum }, null, 2)}\n`);
}

main()
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
