import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();
// The flagship pack is pinned to the published v5 contract after Phase 20
// readiness. Older versions remain historical and are never selected by this
// development seed.
const CANONICAL_PACK_VERSION = 5;

async function main() {
  const publishedPack = await prisma.goalLearningPackVersion.findFirst({
    where: { pack: { key: 'GOAL_BACKEND_RETRY_REASONING' }, status: 'PUBLISHED', version: CANONICAL_PACK_VERSION },
    include: { units: { orderBy: { order: 'asc' }, select: { id: true, key: true, courseId: true, courseVersionId: true, course: { select: { id: true, instructorId: true, status: true, price: true } }, courseVersion: { select: { id: true, status: true, courseId: true } } } } },
  });
  const sourceUnit = publishedPack?.units.find((unit) => unit.key === 'RETRY_MENTAL_MODEL');
  const sourceCourse = sourceUnit?.courseVersion && sourceUnit.course
    ? { id: sourceUnit.courseVersion.id, courseId: sourceUnit.course.id, course: { instructorId: sourceUnit.course.instructorId } }
    : null;
  if (!publishedPack || !sourceCourse) throw new Error(`Seed requires published pack version ${CANONICAL_PACK_VERSION} and an existing published course; no fallback or fake creator is created.`);

  const unitKeys = ['RETRY_MENTAL_MODEL', 'IDEMPOTENCY_BOUNDARY', 'ERROR_REASONING'];
  const learningUnits = await prisma.learningUnit.findMany({
    where: { packVersionId: publishedPack.id, key: { in: unitKeys } },
    orderBy: { order: 'asc' },
    select: { id: true, key: true },
  });
  if (learningUnits.length !== unitKeys.length) {
    throw new Error(`Seed requires the published retry pack units: ${unitKeys.join(', ')}`);
  }
  const ownerId = process.env.PHASE16_CREATOR_ID || sourceCourse.course.instructorId;
  const learningUnitIds = learningUnits.map((unit) => unit.id);

  const items = [
    {
      slug: 'retry-idempotency-boundary-update',
      title: 'Retry không an toàn khi request có side effect',
      summary: 'Một thay đổi trong workflow retry có thể khiến cùng một request ghi dữ liệu nhiều lần nếu hệ thống không giữ idempotency boundary rõ ràng.',
      sourceName: 'NexEdu knowledge note',
      sourceUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/409',
      publishedAt: new Date('2026-09-06T00:00:00.000Z'),
      technologyKeys: ['HTTP APIs', 'retry', 'idempotency'],
      goalKeys: ['backend-retry-idempotency'],
      conceptKeys: ['retry-classification', 'idempotency-boundary'],
      learningUnitIds,
      impactSummary: 'Relevant khi bạn xây API có side effect, payment hoặc queue consumer cần retry.',
      affectedAudience: 'Backend engineers và người review service reliability.',
      learningNeed: 'Phân biệt lỗi có thể retry, request có thể lặp và nơi cần idempotency key trước khi tăng retry count.',
      actionLabel: 'Đọc nguồn tham khảo',
      actionUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/409',
      editorialLabel: 'Biên tập chọn',
    },
  ];

  for (const item of items) {
    await prisma.technologyOpportunity.upsert({
      where: { slug: item.slug },
      update: { ...item, ownerId, status: 'PUBLISHED' },
      create: { ...item, ownerId, status: 'PUBLISHED' },
    });
  }

  console.log(JSON.stringify({ opportunities: items.length, ownerId, learningUnitIds: learningUnitIds.length }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
