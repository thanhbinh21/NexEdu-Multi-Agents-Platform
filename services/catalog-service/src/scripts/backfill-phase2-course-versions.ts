import crypto from 'node:crypto';
import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/database/prisma.service.js';
import { CourseVersionService } from '../modules/course/application/course-version.service.js';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

async function main() {
  const courses = await prisma.course.findMany({
    where: { status: 'PUBLISHED', versions: { none: {} } },
    orderBy: { id: 'asc' },
    select: { id: true, title: true, description: true, totalLessons: true },
  });
  const counters = {
    scanned: courses.length,
    eligible: 0,
    created: 0,
    quarantined: 0,
    enrollmentSignalsScanned: 0,
    enrollmentSignalsPinnable: 0,
    enrollmentSignalsPinned: 0,
  };
  const quarantined: Array<{ courseId: string; reason: string }> = [];
  const publisher = new CourseVersionService(prisma as unknown as PrismaService);

  for (const course of courses) {
    if (course.totalLessons < 1) {
      counters.quarantined++;
      quarantined.push({ courseId: course.id, reason: 'NO_REQUIRED_LESSON' });
      continue;
    }
    counters.eligible++;
    if (!apply) continue;
    try {
      await publisher.publish(course.id, {
        definitionQuality: 'LEGACY_PARTIAL',
        promise: {
          outcomes: [`Hoàn thành nội dung đã công bố của ${course.title}`],
          targetLearners: ['Học viên của khóa học legacy'],
          prerequisites: [],
          workload: 'Chưa được xác minh từ dữ liệu legacy',
          language: 'vi',
          completionSummary: 'Hoàn thành tất cả bài học bắt buộc trong phiên bản legacy.',
          accessibilitySummary: 'Chưa được xác minh; cần instructor review trước lần publish tiếp theo.',
        },
      });
      counters.created++;
    } catch (error) {
      counters.quarantined++;
      quarantined.push({ courseId: course.id, reason: error instanceof Error ? error.message : String(error) });
    }
  }

  const unpinnedSignals = await prisma.enrollmentSignal.findMany({
    where: { courseVersionId: null },
    select: { id: true, courseId: true },
  });
  counters.enrollmentSignalsScanned = unpinnedSignals.length;
  const activeVersions = await prisma.courseVersion.findMany({
    where: {
      status: 'PUBLISHED',
      courseId: { in: [...new Set(unpinnedSignals.map((signal) => signal.courseId))] },
    },
    select: { id: true, courseId: true },
  });
  const versionByCourse = new Map(activeVersions.map((version) => [version.courseId, version.id]));
  counters.enrollmentSignalsPinnable = unpinnedSignals.filter((signal) => versionByCourse.has(signal.courseId)).length;
  if (apply) {
    for (const [courseId, courseVersionId] of versionByCourse) {
      const updated = await prisma.enrollmentSignal.updateMany({
        where: { courseId, courseVersionId: null },
        data: { courseVersionId },
      });
      counters.enrollmentSignalsPinned += updated.count;
    }
  }
  const checksum = crypto.createHash('sha256').update(JSON.stringify({ counters, quarantined })).digest('hex');
  process.stdout.write(`${JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', counters, quarantined, checksum }, null, 2)}\n`);
}

main()
  .catch((error) => { process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`); process.exitCode = 1; })
  .finally(async () => prisma.$disconnect());
