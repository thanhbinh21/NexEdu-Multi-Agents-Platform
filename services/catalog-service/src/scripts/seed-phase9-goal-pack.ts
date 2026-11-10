import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();
const OWNER_ID = process.env.PHASE9_OWNER_ID || 'phase9-curator';

const sourceReferences = [
  {
    title: 'AWS Builders Library — Timeouts, retries, and backoff with jitter',
    uri: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
    version: 'retrieved-2026-09-06',
    reviewedAt: '2026-09-06T00:00:00.000Z',
  },
  {
    title: 'RFC 9110 — HTTP Semantics',
    uri: 'https://www.rfc-editor.org/rfc/rfc9110',
    version: '2022',
    reviewedAt: '2026-09-06T00:00:00.000Z',
  },
];

const units = [
  {
    key: 'RETRY_MENTAL_MODEL',
    title: 'Retry không phải là phục hồi miễn phí',
    order: 0,
    conceptKey: 'RETRY_REASONING',
    summary: 'Nhận diện khi retry làm tăng cơ hội thành công và khi nó khuếch đại tải hoặc che giấu lỗi gốc.',
    mentalModel: 'Một request thất bại tạo ra chi phí và trạng thái mới. Retry chỉ an toàn khi failure có khả năng tạm thời, operation có thể lặp an toàn và ngân sách retry được giới hạn.',
    examples: ['Timeout khi upstream quá tải nhưng request có idempotency key và backoff.', 'Retry một read request sau lỗi mạng tạm thời.'],
    counterexamples: ['Retry liên tục một request tạo charge khi chưa có idempotency boundary.', 'Retry ngay lập tức trong tight loop khi upstream đang overload.'],
    misconceptions: ['Mọi timeout đều có thể retry.', 'Tăng số lần retry luôn làm availability tốt hơn.'],
    tradeoffs: ['Retry có thể tăng success rate nhưng làm tăng latency và downstream load.', 'Backoff giảm thundering herd nhưng kéo dài thời gian hoàn tất.'],
    verificationCues: ['Xác định failure class và retry budget.', 'Kiểm tra operation có side effect và có idempotency boundary hay chưa.'],
    prerequisiteKeys: [],
    assessmentBlueprint: { claims: ['retry-classification'], rubric: [{ criterion: 'Failure classification', evidence: 'Giải thích được signal, budget và side effect.' }] },
    estimatedMinutes: 20,
  },
  {
    key: 'IDEMPOTENCY_BOUNDARY',
    title: 'Idempotency boundary cho operation có side effect',
    order: 1,
    conceptKey: 'IDEMPOTENCY',
    summary: 'Thiết kế boundary để cùng một intent không tạo ra side effect lặp khi client hoặc worker retry.',
    mentalModel: 'Idempotency key đại diện cho một intent ổn định. Server phải lưu và tái sử dụng kết quả hoặc trạng thái quyết định trong phạm vi phù hợp, thay vì đoán từ request timing.',
    examples: ['POST payment kèm idempotency key được lưu cùng kết quả cuối.', 'Consumer Kafka dùng event key và unique constraint để xử lý lặp an toàn.'],
    counterexamples: ['Dùng timestamp mới cho mỗi retry nên mỗi lần trở thành intent mới.', 'Chỉ deduplicate ở browser trong khi server vẫn tạo side effect.'],
    misconceptions: ['Idempotency đồng nghĩa với transaction phân tán.', 'Chỉ cần UUID là đủ mà không cần policy retention hoặc conflict behavior.'],
    tradeoffs: ['Lưu kết quả giúp retry deterministic nhưng cần retention và xử lý conflict.', 'Boundary hẹp giảm storage nhưng có thể không bao phủ toàn workflow.'],
    verificationCues: ['Kiểm tra cùng key trả cùng decision hoặc conflict rõ ràng.', 'Kiểm tra unique constraint và behavior khi payload khác với key cũ.'],
    prerequisiteKeys: ['RETRY_MENTAL_MODEL'],
    assessmentBlueprint: { claims: ['idempotency-boundary'], rubric: [{ criterion: 'Boundary design', evidence: 'Vẽ được request, key, persisted decision và retry path.' }] },
    estimatedMinutes: 25,
  },
  {
    key: 'ERROR_REASONING',
    title: 'Đọc lỗi và kiểm chứng retry behavior',
    order: 2,
    conceptKey: 'ERROR_REASONING',
    summary: 'Dùng evidence từ logs, status và trace để phân biệt lỗi cần retry, lỗi cần sửa input và lỗi cần dừng.',
    mentalModel: 'Error handling là một chuỗi quyết định có thể kiểm chứng: classify signal, chọn action, ghi lại decision và quan sát outcome; không coi message của exception là toàn bộ nguyên nhân.',
    examples: ['Phân biệt 429 với 400 bằng status, Retry-After và trace.', 'Kiểm tra retry count và downstream saturation trước khi tăng budget.'],
    counterexamples: ['Retry mọi 5xx vô hạn mà không có circuit hoặc deadline.', 'Sửa code theo error message mà không tái hiện request và dependency state.'],
    misconceptions: ['HTTP status tự nói đủ nguyên nhân.', 'Một retry thành công chứng minh thiết kế đã đúng.'],
    tradeoffs: ['Structured evidence tăng khả năng debug nhưng cần kỷ luật logging.', 'Circuit breaker bảo vệ downstream nhưng có thể tạm thời từ chối traffic hợp lệ.'],
    verificationCues: ['Trace được request qua retry attempts và decision reason.', 'Dùng failure injection hoặc replay để kiểm tra deadline, backoff và terminal error.'],
    prerequisiteKeys: ['IDEMPOTENCY_BOUNDARY'],
    assessmentBlueprint: { claims: ['error-verification-plan'], rubric: [{ criterion: 'Verification plan', evidence: 'Có scenario, expected signal, stopping rule và evidence source.' }] },
    estimatedMinutes: 25,
  },
];

const requirements = [
  {
    claimKey: 'retry-classification',
    description: 'Learner phân loại được failure có thể retry và failure không nên retry.',
    conceptKeys: ['RETRY_REASONING'],
    skillKeys: ['backend.retry'],
    unitKeys: ['RETRY_MENTAL_MODEL'],
    criteria: [
      { key: 'retry-classification-objective', source: 'OBJECTIVE' as const, itemKeys: ['RETRY_CLASSIFICATION_Q1'], minScore: 70 },
      { key: 'retry-classification-practical', source: 'PRACTICAL' as const, rubricKeys: ['RETRY_CLASSIFICATION_RUBRIC'], minScore: 70 },
      { key: 'retry-classification-retrieval', source: 'RETRIEVAL' as const, retrievalItemIds: ['RETRY_CLASSIFICATION_DELAYED'], minScore: 70 },
    ],
    verification: { requiresDelayedRecall: true },
    definitionVersion: 'v1',
  },
  {
    claimKey: 'idempotency-boundary',
    description: 'Learner giải thích được idempotency boundary và conflict behavior.',
    conceptKeys: ['IDEMPOTENCY'],
    skillKeys: ['backend.idempotency'],
    unitKeys: ['IDEMPOTENCY_BOUNDARY'],
    criteria: [
      { key: 'idempotency-boundary-objective', source: 'OBJECTIVE' as const, itemKeys: ['IDEMPOTENCY_BOUNDARY_Q1'], minScore: 70 },
      { key: 'idempotency-boundary-practical', source: 'PRACTICAL' as const, rubricKeys: ['IDEMPOTENCY_BOUNDARY_RUBRIC'], minScore: 70 },
      { key: 'idempotency-boundary-retrieval', source: 'RETRIEVAL' as const, retrievalItemIds: ['IDEMPOTENCY_BOUNDARY_DELAYED'], minScore: 70 },
    ],
    verification: { requiresDelayedRecall: true },
    definitionVersion: 'v1',
  },
  {
    claimKey: 'error-verification-plan',
    description: 'Learner lập được verification plan cho retry và terminal failure.',
    conceptKeys: ['ERROR_REASONING'],
    skillKeys: ['backend.error-reasoning'],
    unitKeys: ['ERROR_REASONING'],
    criteria: [
      { key: 'error-verification-objective', source: 'OBJECTIVE' as const, itemKeys: ['ERROR_VERIFICATION_Q1'], minScore: 70 },
      { key: 'error-verification-practical', source: 'PRACTICAL' as const, rubricKeys: ['ERROR_VERIFICATION_RUBRIC'], minScore: 70 },
      { key: 'error-verification-retrieval', source: 'RETRIEVAL' as const, retrievalItemIds: ['ERROR_VERIFICATION_DELAYED'], minScore: 70 },
    ],
    verification: { requiresDelayedRecall: true },
    definitionVersion: 'v1',
  },
];

async function main(): Promise<void> {
  const accessCourseSlug = process.env.PHASE9_ACCESS_COURSE_SLUG || 'phase7-pilot-free-course';
  const courseVersion = await prisma.courseVersion.findFirst({
    where: {
      status: 'PUBLISHED',
      course: { slug: accessCourseSlug, status: 'PUBLISHED', price: 0 },
    },
    orderBy: { versionNumber: 'desc' },
    include: { course: { select: { id: true, title: true } }, sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' }, take: 1 } } } },
  });
  if (!courseVersion) throw new Error(`No published free access course found for slug ${accessCourseSlug}; seed is intentionally fail-closed.`);

  const existing = await prisma.goalLearningPack.findUnique({ where: { key: 'GOAL_BACKEND_RETRY_REASONING' }, include: { versions: { include: { units: { select: { courseId: true, assessmentBlueprint: true } } } } } });
  const latestExisting = existing?.versions.slice().sort((a, b) => b.version - a.version)[0];
  const expectedClaimKeys = requirements.map((requirement) => requirement.claimKey);
  const hasStructuredRequirements = Boolean(
    latestExisting
      && latestExisting.units.every((unit) => unit.courseId === courseVersion.courseId)
      && JSON.stringify(latestExisting.targetClaims) === JSON.stringify(expectedClaimKeys)
      && latestExisting.units.every((unit) => expectedClaimKeys.some((claimKey) => (unit.assessmentBlueprint as { claims?: unknown[] })?.claims?.includes(claimKey)))
      && Array.isArray(latestExisting.requirements)
      && (latestExisting.requirements as Array<{ claimKey?: string; criteria?: Array<{ itemKeys?: string[]; rubricKeys?: string[]; retrievalItemIds?: string[] }> }>).every((requirement) => expectedClaimKeys.includes(requirement.claimKey || '') && Array.isArray(requirement.criteria) && requirement.criteria.every((criterion) => Boolean(criterion.itemKeys?.length || criterion.rubricKeys?.length || criterion.retrievalItemIds?.length))),
  );
  if (existing && hasStructuredRequirements) {
    console.log(JSON.stringify({ status: 'EXISTS', packId: existing.id, versions: existing.versions.map((version) => version.version) }));
    return;
  }

  const latestVersion = (latestExisting?.version ?? 0) + 1;
  const lessonVersionId = courseVersion.sections[0]?.lessons[0]?.id ?? null;
  if (existing) {
    const version = await prisma.goalLearningPackVersion.create({
      data: {
        packId: existing.id,
        version: latestVersion,
        goalId: 'FOUNDATION',
        title: 'Backend retry, idempotency and error reasoning',
        description: 'Key knowledge pack for backend reliability reasoning.',
        targetClaims: expectedClaimKeys,
        requirements,
        prerequisites: ['HTTP request/response and basic backend code knowledge.'],
        sourceReferences,
        ownerId: existing.ownerId,
        units: { create: units.map((unit) => ({ ...unit, sourceReferences, freshnessAt: new Date('2026-09-06T00:00:00.000Z'), courseId: courseVersion.courseId, courseVersionId: courseVersion.id, lessonVersionId })) },
      },
    });
    console.log(JSON.stringify({ status: 'CREATED_DRAFT_VERSION', packId: existing.id, versionId: version.id, version: latestVersion }));
    return;
  }
  const pack = await prisma.goalLearningPack.create({
    data: {
      key: 'GOAL_BACKEND_RETRY_REASONING',
      title: 'Backend retry, idempotency và error reasoning',
      description: 'Goal pack nền tảng giúp learner hiểu và kiểm chứng retry behavior trong hệ thống backend.',
      ownerId: OWNER_ID,
      versions: {
        create: {
          version: latestVersion,
          goalId: 'FOUNDATION',
          title: 'Backend retry, idempotency và error reasoning',
          description: 'Key knowledge pack cho backend reliability reasoning.',
          targetClaims: expectedClaimKeys,
          requirements,
          prerequisites: ['Đã biết HTTP request/response và đọc code backend cơ bản.'],
          sourceReferences,
          ownerId: OWNER_ID,
          units: {
            create: units.map((unit) => ({
              ...unit,
              sourceReferences,
              freshnessAt: new Date('2026-09-06T00:00:00.000Z'),
              courseId: courseVersion.courseId,
              courseVersionId: courseVersion.id,
              lessonVersionId,
            })),
          },
        },
      },
    },
  });
  console.log(JSON.stringify({ status: 'CREATED_DRAFT', packId: pack.id, courseId: courseVersion.courseId, courseTitle: courseVersion.course.title }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
