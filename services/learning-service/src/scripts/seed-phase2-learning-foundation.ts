import '../infrastructure/runtime/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();
const SPACED_RETRIEVAL_EXPERIMENT_KEY = 'SPACED_RETRIEVAL_V1';
const DELAYED_RECALL_WINDOW_DAYS = 28;

const taskSeeds = [
  {
    title: 'Thiết kế API cho một resource',
    goalId: 'FOUNDATION',
    brief: 'Viết một bản thiết kế API cho resource do bạn chọn, gồm endpoint, validation, lỗi và ví dụ request/response.',
    skillKeys: ['API_DESIGN', 'PRACTICAL_COMMUNICATION'],
    rubric: [
      { key: 'contract', label: 'API contract rõ ràng', weight: 40, description: 'Endpoint, input và output có thể implement.' },
      { key: 'errors', label: 'Error handling', weight: 30, description: 'Nêu được các lỗi và boundary quan trọng.' },
      { key: 'explanation', label: 'Giải thích trade-off', weight: 30, description: 'Bảo vệ được lựa chọn thiết kế.' },
    ],
    estimatedMinutes: 45,
  },
  {
    title: 'Xây service nhỏ có persistence',
    goalId: 'TECHNOLOGY_UPDATE',
    brief: 'Mô tả hoặc triển khai một service nhỏ đọc/ghi dữ liệu, kèm schema, idempotency và cách kiểm thử đường đi chính.',
    skillKeys: ['NODE_SERVICES', 'DATA_PERSISTENCE'],
    rubric: [
      { key: 'flow', label: 'Luồng nghiệp vụ', weight: 35, description: 'Luồng thành công và retry được mô tả.' },
      { key: 'data', label: 'Data boundary', weight: 35, description: 'Schema và ownership dữ liệu rõ ràng.' },
      { key: 'tests', label: 'Test strategy', weight: 30, description: 'Có acceptance evidence cho behavior chính.' },
    ],
    estimatedMinutes: 60,
  },
  {
    title: 'Trang web nhỏ có kiểm thử',
    goalId: 'INTERVIEW',
    brief: 'Tạo một trang web nhỏ hoặc bản thiết kế có interaction chính, sau đó ghi lại test case và lý do chọn cách triển khai.',
    skillKeys: ['REACT_UI', 'TESTING_QUALITY'],
    rubric: [
      { key: 'usability', label: 'Usability & accessibility', weight: 35, description: 'Luồng dùng được bằng keyboard và responsive.' },
      { key: 'implementation', label: 'Implementation quality', weight: 35, description: 'Component/state boundary dễ bảo trì.' },
      { key: 'verification', label: 'Verification evidence', weight: 30, description: 'Có test hoặc runtime evidence thuyết phục.' },
    ],
    estimatedMinutes: 50,
  },
];

async function main(): Promise<void> {
  const enrollments = await prisma.enrollment.findMany({ orderBy: { enrolledAt: 'asc' }, select: { userId: true, courseId: true }, distinct: ['courseId'] });
  for (const [index, seed] of taskSeeds.entries()) {
    const existing = await prisma.practicalTask.findFirst({ where: { title: seed.title }, select: { id: true } });
    const courseId = enrollments[index]?.courseId;
    const data = { ...seed, courseId, status: 'PUBLISHED', createdBy: 'inst-001', evidenceMapping: ['PRACTICAL_TASK', 'MANUAL_REVIEW'] };
    if (existing) await prisma.practicalTask.update({ where: { id: existing.id }, data });
    else await prisma.practicalTask.create({ data });
  }

  const users = await prisma.enrollment.findMany({ select: { userId: true }, distinct: ['userId'], orderBy: { userId: 'asc' } });
  for (const [userIndex, user] of users.entries()) {
    const arm = userIndex % 2 === 0 ? 'TREATMENT' : 'CONTROL';
    const assignedAt = new Date();
    const delayedRecallAt = new Date(assignedAt.getTime() + DELAYED_RECALL_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const assignment = await prisma.spacedReviewCohort.upsert({
      where: { experimentKey_userId: { experimentKey: SPACED_RETRIEVAL_EXPERIMENT_KEY, userId: user.userId } },
      update: {},
      create: {
        experimentKey: SPACED_RETRIEVAL_EXPERIMENT_KEY,
        userId: user.userId,
        arm,
        assignedAt,
        delayedRecallAt,
      },
    });
    await prisma.spacedReviewItem.upsert({
      where: { userId_sourceType_sourceId: { userId: user.userId, sourceType: 'ASSESSMENT', sourceId: 'phase2-javascript-core-1' } },
      update: {
        cohortId: assignment.id,
        skillKey: 'JAVASCRIPT_CORE',
        prompt: 'Khi nào nên dùng idempotency key trong một command API?',
        expectedAnswer: 'Khi command có thể được gửi lại và side effect phải xảy ra tối đa một lần.',
        ...(arm === 'CONTROL' ? { dueAt: assignment.delayedRecallAt } : {}),
      },
      create: {
        cohortId: assignment.id,
        userId: user.userId,
        skillKey: 'JAVASCRIPT_CORE',
        prompt: 'Khi nào nên dùng idempotency key trong một command API?',
        expectedAnswer: 'Khi command có thể được gửi lại và side effect phải xảy ra tối đa một lần.',
        sourceType: 'ASSESSMENT',
        sourceId: 'phase2-javascript-core-1',
        dueAt: arm === 'CONTROL' ? assignment.delayedRecallAt : assignment.assignedAt,
      },
    });
  }
  console.log(JSON.stringify({ practicalTasks: taskSeeds.length, usersWithReviewItem: users.length, spacedReviewExperiment: SPACED_RETRIEVAL_EXPERIMENT_KEY, treatmentUsers: Math.ceil(users.length / 2), controlUsers: Math.floor(users.length / 2), delayedRecallWindowDays: DELAYED_RECALL_WINDOW_DAYS }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
