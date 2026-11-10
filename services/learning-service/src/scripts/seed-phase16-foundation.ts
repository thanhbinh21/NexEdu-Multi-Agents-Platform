import '../infrastructure/runtime/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();
const CREATOR_ID = process.env.PHASE16_CREATOR_ID || 'phase7-pilot-instructor';
// The content container is pack v5, while producer definitions remain v1.
// These are separate version axes: changing the container must not make a
// compatible rubric/item look stale to the knowledge-state policy.
const PACK_VERSION = 5;
const PRODUCER_DEFINITION_VERSION = 'v1';

const taskSeeds = [
  {
    id: 'phase16-retry-classification-practical',
    title: 'Phân loại failure trước khi retry',
    brief: 'Đọc một request backend có timeout và side effect, sau đó giải thích failure class, retry budget và điều kiện để retry an toàn.',
    skillKey: 'backend.retry',
    rubricKey: 'RETRY_CLASSIFICATION_RUBRIC',
    label: 'Failure classification',
  },
  {
    id: 'phase16-idempotency-boundary-practical',
    title: 'Thiết kế idempotency boundary',
    brief: 'Mô tả request, idempotency key, persisted decision và conflict behavior cho một command có side effect.',
    skillKey: 'backend.idempotency',
    rubricKey: 'IDEMPOTENCY_BOUNDARY_RUBRIC',
    label: 'Boundary design',
  },
  {
    id: 'phase16-error-reasoning-practical',
    title: 'Lập kế hoạch kiểm chứng retry behavior',
    brief: 'Viết verification plan cho một retry workflow, gồm signal cần quan sát, stopping rule và evidence dùng để kết luận.',
    skillKey: 'backend.error-reasoning',
    rubricKey: 'ERROR_VERIFICATION_RUBRIC',
    label: 'Verification plan',
  },
] as const;

async function main(): Promise<void> {
  for (const seed of taskSeeds) {
    await prisma.practicalTask.upsert({
      where: { id: seed.id },
      update: {
        goalId: 'FOUNDATION',
        title: seed.title,
        brief: seed.brief,
        skillKeys: [seed.skillKey],
        rubric: [{ key: seed.rubricKey, label: seed.label, skillKey: seed.skillKey, weight: 100, description: `Criterion published cho ${seed.label.toLowerCase()}.` }],
        evidenceMapping: [`claim:${seed.rubricKey}`, 'PRACTICAL_REVIEW'],
        definitionVersion: PRODUCER_DEFINITION_VERSION,
        rubricVersion: PRODUCER_DEFINITION_VERSION,
        estimatedMinutes: 25,
        status: 'PUBLISHED',
        createdBy: CREATOR_ID,
      },
      create: {
        id: seed.id,
        goalId: 'FOUNDATION',
        title: seed.title,
        brief: seed.brief,
        skillKeys: [seed.skillKey],
        rubric: [{ key: seed.rubricKey, label: seed.label, skillKey: seed.skillKey, weight: 100, description: `Criterion published cho ${seed.label.toLowerCase()}.` }],
        evidenceMapping: [`claim:${seed.rubricKey}`, 'PRACTICAL_REVIEW'],
        definitionVersion: PRODUCER_DEFINITION_VERSION,
        rubricVersion: PRODUCER_DEFINITION_VERSION,
        estimatedMinutes: 25,
        status: 'PUBLISHED',
        createdBy: CREATOR_ID,
      },
    });
  }

  const learners = await prisma.enrollment.findMany({ select: { userId: true }, distinct: ['userId'] });
  const dueAt = new Date(Date.now() - 60_000);
  for (const learner of learners) {
    for (const [index, seed] of taskSeeds.entries()) {
      const sourceId = [`RETRY_CLASSIFICATION_DELAYED`, `IDEMPOTENCY_BOUNDARY_DELAYED`, `ERROR_VERIFICATION_DELAYED`][index];
      await prisma.spacedReviewItem.upsert({
        where: { userId_sourceType_sourceId: { userId: learner.userId, sourceType: 'ASSESSMENT', sourceId } },
        update: {
          skillKey: seed.skillKey,
          prompt: seed.title,
          expectedAnswer: 'Giải thích được boundary, evidence và điều kiện retry dựa trên claim.',
          itemVersion: PRODUCER_DEFINITION_VERSION,
          schedulerVersion: 'fixed-v2',
          gradingPolicyVersion: 'deterministic-v1',
          purpose: 'DELAYED_RECALL',
          outcomeItem: false,
          dueAt,
        },
        create: {
          userId: learner.userId,
          skillKey: seed.skillKey,
          prompt: seed.title,
          expectedAnswer: 'Giải thích được boundary, evidence và điều kiện retry dựa trên claim.',
          sourceType: 'ASSESSMENT',
          sourceId,
          itemVersion: PRODUCER_DEFINITION_VERSION,
          schedulerVersion: 'fixed-v2',
          gradingPolicyVersion: 'deterministic-v1',
          purpose: 'DELAYED_RECALL',
          outcomeItem: false,
          dueAt,
        },
      });
    }
  }

  console.log(JSON.stringify({ practicalTasks: taskSeeds.length, delayedRecallItems: learners.length * taskSeeds.length, learnerCount: learners.length, packVersion: `v${PACK_VERSION}`, producerDefinitionVersion: PRODUCER_DEFINITION_VERSION }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
