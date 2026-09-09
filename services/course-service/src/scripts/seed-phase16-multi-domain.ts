import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

/**
 * Canonical development content for R4.
 *
 * This script is intentionally idempotent and fail-closed: it creates draft
 * pack versions only. Publishing still goes through the Creator/Admin HTTP
 * flow so the same validation and eligibility rules used by the product are
 * exercised. No learner evidence, mastery projection, enrollment, or revenue
 * record is seeded here.
 */

const prisma = new PrismaClient();
const SOURCE_REVIEWED_AT = '2026-09-10T00:00:00.000Z';

type PackSpec = {
  key: string;
  title: string;
  description: string;
  goalId: 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';
  source: { title: string; uri: string; version: string };
  units: Array<{
    key: string;
    title: string;
    conceptKey: string;
    summary: string;
    mentalModel: string;
    prerequisiteKeys: string[];
    estimatedMinutes: number;
  }>;
};

const packs: PackSpec[] = [
  {
    key: 'GOAL_AUTH_SESSION_BOUNDARIES',
    title: 'Authentication, session và authorization boundaries',
    description: 'Hiểu boundary giữa identity, session, permission và resource ownership để kiểm tra access một cách có căn cứ.',
    goalId: 'FOUNDATION',
    source: { title: 'OWASP Authentication Cheat Sheet', uri: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', version: 'reviewed-2026-09-10' },
    units: [
      { key: 'AUTH_IDENTITY_SESSION', title: 'Identity khác session như thế nào', conceptKey: 'AUTH_IDENTITY_SESSION', summary: 'Phân biệt identity, authentication và session trước khi thiết kế login hoặc refresh flow.', mentalModel: 'Identity trả lời bạn là ai; authentication kiểm tra bằng chứng; session là trạng thái truy cập có thời hạn và có thể bị thu hồi.', prerequisiteKeys: [], estimatedMinutes: 20 },
      { key: 'AUTHORIZATION_RESOURCE_BOUNDARY', title: 'Authorization theo resource và owner', conceptKey: 'AUTHORIZATION_BOUNDARY', summary: 'Đọc một request để xác định role, owner và resource boundary cần kiểm tra.', mentalModel: 'Đăng nhập thành công không đồng nghĩa được truy cập mọi resource; quyết định phải gắn với actor, action và resource cụ thể.', prerequisiteKeys: ['AUTH_IDENTITY_SESSION'], estimatedMinutes: 25 },
      { key: 'AUTH_SESSION_FAILURES', title: 'Kiểm chứng session hết hạn và bị thu hồi', conceptKey: 'SESSION_RECOVERY', summary: 'Lập kế hoạch tái hiện lỗi refresh, revoked access và request đến trễ.', mentalModel: 'Session failure là tín hiệu cần recovery có chủ đích; client không được tự nâng quyền hoặc nuốt lỗi authorization.', prerequisiteKeys: ['AUTHORIZATION_RESOURCE_BOUNDARY'], estimatedMinutes: 25 },
    ],
  },
  {
    key: 'GOAL_SQL_QUERY_REASONING',
    title: 'SQL query reasoning, indexes và transaction basics',
    description: 'Xây mental model để đọc query, dự đoán cost và chọn transaction boundary có thể kiểm chứng.',
    goalId: 'FOUNDATION',
    source: { title: 'PostgreSQL Documentation — Using EXPLAIN', uri: 'https://www.postgresql.org/docs/current/using-explain.html', version: 'reviewed-2026-09-10' },
    units: [
      { key: 'SQL_QUERY_SHAPE', title: 'Đọc query shape trước khi tối ưu', conceptKey: 'SQL_QUERY_REASONING', summary: 'Nhận diện filter, join, sort và cardinality trước khi kết luận query chậm.', mentalModel: 'Query plan là evidence của cách database thực thi, không phải lời giải thích tự động cho mọi latency.', prerequisiteKeys: [], estimatedMinutes: 20 },
      { key: 'SQL_INDEX_SELECTIVITY', title: 'Index và selectivity', conceptKey: 'SQL_INDEXES', summary: 'Giải thích khi index giúp giảm work và khi index chỉ tăng write cost.', mentalModel: 'Index là trade-off giữa đọc nhanh và chi phí duy trì; lựa chọn phải dựa trên query shape và dữ liệu thật.', prerequisiteKeys: ['SQL_QUERY_SHAPE'], estimatedMinutes: 25 },
      { key: 'SQL_TRANSACTION_BOUNDARY', title: 'Transaction boundary có thể kiểm chứng', conceptKey: 'SQL_TRANSACTIONS', summary: 'Xác định phần nào cần atomic và cách kiểm tra retry hoặc partial failure.', mentalModel: 'Transaction bảo vệ invariant trong một boundary; nó không tự giải quyết side effect ngoài database.', prerequisiteKeys: ['SQL_QUERY_SHAPE'], estimatedMinutes: 25 },
    ],
  },
  {
    key: 'GOAL_FRONTEND_ASYNC_RECOVERY',
    title: 'Frontend async state, request races và error recovery',
    description: 'Hiểu state machine tối thiểu cho loading, stale response, retry và recovery trong ứng dụng web.',
    goalId: 'FOUNDATION',
    source: { title: 'MDN — Fetch API', uri: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API', version: 'reviewed-2026-09-10' },
    units: [
      { key: 'ASYNC_STATE_MACHINE', title: 'Loading không phải là một boolean', conceptKey: 'ASYNC_STATE', summary: 'Mô hình hóa idle, loading, success, empty và error để UI không nuốt mất trạng thái.', mentalModel: 'Một request có vòng đời; mỗi trạng thái phải có hành động tiếp theo và không được để response cũ ghi đè context mới.', prerequisiteKeys: [], estimatedMinutes: 20 },
      { key: 'ASYNC_REQUEST_RACE', title: 'Request race và stale response', conceptKey: 'REQUEST_RACE', summary: 'Tái hiện hai request hoàn thành sai thứ tự và giữ kết quả thuộc context hiện hành.', mentalModel: 'Thứ tự hoàn thành của network không bảo đảm thứ tự người dùng mong muốn; context key và cancellation là một phần của correctness.', prerequisiteKeys: ['ASYNC_STATE_MACHINE'], estimatedMinutes: 25 },
      { key: 'ASYNC_ERROR_RECOVERY', title: 'Retry mà không mất input', conceptKey: 'ERROR_RECOVERY', summary: 'Thiết kế retry có identity ổn định, giữ nội dung form và refresh dữ liệu canonical sau mutation.', mentalModel: 'Recovery tốt làm rõ điều gì đã lưu, điều gì chưa lưu và người dùng có thể thử lại bằng hành động nào.', prerequisiteKeys: ['ASYNC_REQUEST_RACE'], estimatedMinutes: 25 },
    ],
  },
];

function sourceReference(spec: PackSpec) {
  return [{ title: spec.source.title, uri: spec.source.uri, version: spec.source.version, reviewedAt: SOURCE_REVIEWED_AT }];
}

function unitBlueprint(pack: PackSpec, unit: PackSpec['units'][number]) {
  const claim = `${pack.key.toLowerCase()}.${unit.conceptKey.toLowerCase()}`;
  return {
    claims: [claim],
    rubric: [{ criterion: `${unit.title} explanation`, evidence: `Learner explains the mental model, a trade-off and one verification signal for ${unit.key}.` }],
  };
}

function requirements(pack: PackSpec) {
  return pack.units.map((unit) => {
    const claimKey = `${pack.key.toLowerCase()}.${unit.conceptKey.toLowerCase()}`;
    return {
      claimKey,
      description: unit.summary,
      conceptKeys: [unit.conceptKey],
      skillKeys: [`${pack.key.toLowerCase()}.${unit.conceptKey.toLowerCase()}`],
      unitKeys: [unit.key],
      criteria: [
        { key: `${unit.key.toLowerCase()}.objective`, source: 'OBJECTIVE', itemKeys: [`${unit.key}_CHECK`], minScore: 70 },
        { key: `${unit.key.toLowerCase()}.practical`, source: 'PRACTICAL', rubricKeys: [`${unit.key}_RUBRIC`], minScore: 70 },
        { key: `${unit.key.toLowerCase()}.retrieval`, source: 'RETRIEVAL', retrievalItemIds: [`${unit.key}_DELAYED`], minScore: 70 },
      ],
      verification: { requiresDelayedRecall: true },
      definitionVersion: 'v1',
    };
  });
}

async function main() {
  const accessCourseSlug = process.env.PHASE16_ACCESS_COURSE_SLUG || 'phase7-pilot-free-course';
  const source = await prisma.courseVersion.findFirst({
    where: { status: 'PUBLISHED', course: { slug: accessCourseSlug, status: 'PUBLISHED', price: 0 } },
    orderBy: { versionNumber: 'desc' },
    select: { id: true, courseId: true, course: { select: { instructorId: true } } },
  });
  if (!source) throw new Error(`No published free course found for ${accessCourseSlug}; refusing fallback content.`);

  const ownerId = process.env.PHASE16_CREATOR_ID || source.course.instructorId;
  const results: Array<{ key: string; status: string; versionId?: string; version?: number; unitCount?: number }> = [];

  for (const pack of packs) {
    const existing = await prisma.goalLearningPack.findUnique({ where: { key: pack.key }, include: { versions: { orderBy: { version: 'desc' } } } });
    const latest = existing?.versions[0];
    if (existing) {
      const existingVersion = latest || null;
      const unitCount = existingVersion ? await prisma.learningUnit.count({ where: { packVersionId: existingVersion.id } }) : 0;
      if (existingVersion && unitCount === pack.units.length) {
        results.push({ key: pack.key, status: 'EXISTS', versionId: existingVersion.id, version: existingVersion.version, unitCount });
        continue;
      }
    }

    const versionNumber = (latest?.version || 0) + 1;
    const version = await prisma.goalLearningPackVersion.create({
      data: {
        packId: existing?.id || (await prisma.goalLearningPack.create({ data: { key: pack.key, title: pack.title, description: pack.description, ownerId } })).id,
        version: versionNumber,
        goalId: pack.goalId,
        title: pack.title,
        description: pack.description,
        targetClaims: pack.units.map((unit) => unitBlueprint(pack, unit).claims[0]),
        requirements: requirements(pack),
        prerequisites: ['Learner knows basic web or backend code and can read request/response examples.'],
        sourceReferences: sourceReference(pack),
        ownerId,
        units: {
          create: pack.units.map((unit, index) => ({
            key: unit.key,
            title: unit.title,
            order: index,
            conceptKey: unit.conceptKey,
            summary: unit.summary,
            mentalModel: unit.mentalModel,
            examples: [`Inspect a concrete ${unit.conceptKey} scenario.`],
            counterexamples: [`Apply a shortcut that ignores ${unit.conceptKey} evidence.`],
            misconceptions: [`A passing request or query automatically proves ${unit.conceptKey}.`],
            tradeoffs: [`Choose a simpler design only when its boundary and failure mode remain observable.`],
            verificationCues: [`Name the signal, expected result and stopping rule for ${unit.conceptKey}.`],
            prerequisiteKeys: unit.prerequisiteKeys,
            assessmentBlueprint: unitBlueprint(pack, unit),
            sourceReferences: sourceReference(pack),
            freshnessAt: new Date(SOURCE_REVIEWED_AT),
            estimatedMinutes: unit.estimatedMinutes,
            courseId: source.courseId,
            courseVersionId: source.id,
          })),
        },
      },
    });
    results.push({ key: pack.key, status: 'CREATED_DRAFT', versionId: version.id, version: version.version, unitCount: pack.units.length });
  }

  console.log(JSON.stringify({ status: 'OK', ownerId, accessCourseId: source.courseId, packs: results }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
