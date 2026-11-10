/** @deprecated Historical disposable fixture retained for evidence only. Tests own their fixtures now. */
import { PrismaClient as AuthPrisma } from '../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../services/learning-service/src/generated/prisma/index.js';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from './lib/development-targets.mjs';

/**
 * Fixture disposable cho Phase 22 runtime evidence.
 *
 * Không dùng mật khẩu mặc định và không ghi mật khẩu ra output. Chạy với:
 *   $env:PHASE22_DISPOSABLE_PASSWORD='...'; pnpm seed:phase22:disposable
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIX = 'phase22-disposable';
const CREATOR_EMAIL = `${PREFIX}-creator@example.test`;
const LEARNER_EMAIL = `${PREFIX}-learner@example.test`;
const PASSWORD = process.env.PHASE22_DISPOSABLE_PASSWORD;

if (!PASSWORD || PASSWORD.length < 12) {
  throw new Error('PHASE22_DISPOSABLE_PASSWORD is required and must contain at least 12 characters.');
}

const developmentTargets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning']);
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));

function readEnvFile(service: string, key: string): string | undefined {
  const serviceDirectory = service === 'course' ? 'catalog-service' : `${service}-service`;
  const filePath = path.join(ROOT, 'services', serviceDirectory, '.env');
  if (!fs.existsSync(filePath)) return undefined;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [candidate, ...rest] = trimmed.split('=');
    if (candidate !== key) continue;
    return rest.join('=').trim().replace(/^['"]|['"]$/g, '');
  }
  return undefined;
}

function withPoolLimit(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('connection_limit', '1');
    parsed.searchParams.set('pool_timeout', '30');
    return parsed.toString();
  } catch {
    return `${url}${url.includes('?') ? '&' : '?'}connection_limit=1&pool_timeout=30`;
  }
}

function databaseUrl(service: string): string | undefined {
  return withPoolLimit(
    targetByService.get(service)?.connectionString,
  );
}

const authUrl = databaseUrl('auth');
const courseUrl = databaseUrl('course');
const learningUrl = databaseUrl('learning');
if (!authUrl || !courseUrl || !learningUrl) throw new Error('Missing auth/course/learning database URLs.');

const auth = new AuthPrisma({ datasources: { db: { url: authUrl } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: courseUrl } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: learningUrl } } }) as any;

const ids = {
  creator: '22222222-2222-4222-8222-222222222221',
  learner: '22222222-2222-4222-8222-222222222222',
  instructorRequest: '22222222-2222-4222-8222-222222222223',
  course: '22222222-2222-4222-8222-222222222224',
  courseVersion: '22222222-2222-4222-8222-222222222225',
  sectionVersion: '22222222-2222-4222-8222-222222222226',
  lessonVersion: '22222222-2222-4222-8222-222222222227',
  assessment: 'phase22-disposable-assessment',
  assessmentVersion: 'phase22-disposable-assessment-v1',
  assessmentItem: 'phase22-disposable-assessment-item-q1',
  practical: 'phase22-disposable-practical',
  retrieval: 'phase22-disposable-retrieval-v1',
  pack: 'phase22-disposable-pack',
  publishedPackVersion: 'phase22-disposable-pack-v1',
  draftPackVersion: 'phase22-disposable-pack-v2',
  publishedUnit: 'phase22-disposable-unit-v1',
  draftUnit: 'phase22-disposable-unit-v2',
  opportunity: '22222222-2222-4222-8222-222222222228',
  enrollment: '22222222-2222-4222-8222-222222222229',
};

const now = new Date();
const sourceReferences = [{
  title: 'NexEdu Phase 22 disposable source',
  uri: 'https://example.com/nexedu/phase-22-disposable-source',
  version: '2026-09-20',
  reviewedAt: now.toISOString(),
}];
const courseSlug = `${PREFIX}-idempotent-workflows`;
const stableLessonKey = `${PREFIX}:lesson-1`;
const unitKey = 'IDEMPOTENT_RETRY_BOUNDARY';
const claimKey = 'explain-idempotency-boundary';

const requirements = [{
  claimKey,
  description: 'Giải thích được ranh giới idempotency khi retry một workflow phân tán.',
  conceptKeys: ['idempotency'],
  skillKeys: ['distributed-systems'],
  unitKeys: [unitKey],
  criteria: [
    { key: 'objective-q1', source: 'OBJECTIVE', producerVersionId: ids.assessmentVersion, minScore: 80, itemKeys: ['Q1'] },
    { key: 'practical-idempotency', source: 'PRACTICAL', producerVersionId: ids.practical, rubricKeys: ['boundary'] },
    { key: 'retrieval-idempotency', source: 'RETRIEVAL', producerVersionId: ids.retrieval, retrievalItemIds: [ids.retrieval] },
  ],
  verification: { requiresDelayedRecall: true },
  freshnessWindowDays: 365,
  definitionVersion: 'phase22-disposable-v1',
}];

function unitData(id: string) {
  return {
    id,
    key: unitKey,
    title: 'Thiết kế ranh giới idempotency cho retry',
    order: 0,
    conceptKey: 'idempotency',
    summary: 'Học cách đặt ranh giới idempotency để retry không tạo duplicate side effect.',
    mentalModel: 'Mỗi command cần một identity ổn định và một điểm commit có thể kiểm tra lại trước khi thực hiện side effect.',
    examples: ['Dùng idempotency key cho payment hoặc enrollment command.'],
    counterexamples: ['Tạo UUID mới ở mỗi lần retry rồi kỳ vọng downstream tự gộp request.'],
    misconceptions: ['Idempotency không có nghĩa là mọi thao tác đều không thể retry.'],
    tradeoffs: ['Cần lưu trạng thái key lâu hơn nhưng đổi lại retry an toàn và quan sát được.'],
    verificationCues: ['Có thể chỉ ra key, boundary, trạng thái commit và hành vi khi request lặp.'],
    prerequisiteKeys: [],
    assessmentBlueprint: {
      claims: [claimKey],
      rubric: [{ criterion: 'Xác định idempotency boundary', evidence: 'Mô tả được key và điểm commit khi retry.' }],
    },
    sourceReferences,
    freshnessAt: now,
    estimatedMinutes: 20,
    courseId: ids.course,
    courseVersionId: ids.courseVersion,
    lessonVersionId: ids.lessonVersion,
  };
}

async function seedAuth(passwordHash: string) {
  await auth.user.upsert({
    where: { id: ids.creator },
    update: { email: CREATOR_EMAIL, password: passwordHash, name: 'Phase 22 Disposable Creator', username: `${PREFIX}-creator`, role: 'CREATOR', status: 'ACTIVE', sourceType: 'CREDENTIALS' },
    create: { id: ids.creator, email: CREATOR_EMAIL, password: passwordHash, name: 'Phase 22 Disposable Creator', username: `${PREFIX}-creator`, role: 'CREATOR', status: 'ACTIVE', sourceType: 'CREDENTIALS' },
  });
  await auth.user.upsert({
    where: { id: ids.learner },
    update: { email: LEARNER_EMAIL, password: passwordHash, name: 'Phase 22 Disposable Learner', username: `${PREFIX}-learner`, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS' },
    create: { id: ids.learner, email: LEARNER_EMAIL, password: passwordHash, name: 'Phase 22 Disposable Learner', username: `${PREFIX}-learner`, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS' },
  });
  await auth.instructorRequest.upsert({
    where: { id: ids.instructorRequest },
    update: { userId: ids.creator, fullName: 'Phase 22 Disposable Creator', phone: '0900000022', email: CREATOR_EMAIL, expertise: 'Distributed systems', specialization: 'Reliable workflows', experienceYears: 5, currentJob: 'Local development fixture', bio: 'Disposable local creator fixture for Phase 22 runtime evidence.', courseTitle: 'Idempotent workflows', courseCategory: 'Engineering', courseDescription: 'Disposable course fixture.', status: 'approved', reviewedBy: ids.creator, reviewedAt: now },
    create: { id: ids.instructorRequest, userId: ids.creator, fullName: 'Phase 22 Disposable Creator', phone: '0900000022', email: CREATOR_EMAIL, expertise: 'Distributed systems', specialization: 'Reliable workflows', experienceYears: 5, currentJob: 'Local development fixture', bio: 'Disposable local creator fixture for Phase 22 runtime evidence.', courseTitle: 'Idempotent workflows', courseCategory: 'Engineering', courseDescription: 'Disposable course fixture.', status: 'approved', reviewedBy: ids.creator, reviewedAt: now },
  });
}

async function seedCourse() {
  await course.course.upsert({
    where: { id: ids.course },
    update: { title: 'Phase 22: Idempotent workflows', slug: courseSlug, description: 'Disposable course for Phase 22 runtime evidence.', price: 0, level: 'BEGINNER', status: 'PUBLISHED', instructorId: ids.creator, totalLessons: 1, totalDuration: 300 },
    create: { id: ids.course, title: 'Phase 22: Idempotent workflows', slug: courseSlug, description: 'Disposable course for Phase 22 runtime evidence.', price: 0, level: 'BEGINNER', status: 'PUBLISHED', instructorId: ids.creator, totalLessons: 1, totalDuration: 300 },
  });
  await course.courseVersion.upsert({
    where: { id: ids.courseVersion },
    update: { courseId: ids.course, versionNumber: 1, status: 'PUBLISHED', title: 'Phase 22: Idempotent workflows', description: 'Published disposable course version.', price: 0, level: 'BEGINNER', sourceFingerprint: `${PREFIX}:course-version-v1`, definitionQuality: 'NATIVE_V2', outcomes: ['Giải thích idempotency boundary'], targetLearners: ['Phase 22 learner'], prerequisites: [], workload: '20 minutes', language: 'vi', completionSummary: 'Hoàn thành learning unit fixture.', accessibilitySummary: 'Text-first fixture.', completionPolicy: { requiredLessonKeys: [stableLessonKey] }, publishedAt: now },
    create: { id: ids.courseVersion, courseId: ids.course, versionNumber: 1, status: 'PUBLISHED', title: 'Phase 22: Idempotent workflows', description: 'Published disposable course version.', price: 0, level: 'BEGINNER', sourceFingerprint: `${PREFIX}:course-version-v1`, definitionQuality: 'NATIVE_V2', outcomes: ['Giải thích idempotency boundary'], targetLearners: ['Phase 22 learner'], prerequisites: [], workload: '20 minutes', language: 'vi', completionSummary: 'Hoàn thành learning unit fixture.', accessibilitySummary: 'Text-first fixture.', completionPolicy: { requiredLessonKeys: [stableLessonKey] }, publishedAt: now },
  });
  await course.sectionVersion.upsert({
    where: { id: ids.sectionVersion },
    update: { courseVersionId: ids.courseVersion, stableSectionKey: `${PREFIX}:section-1`, title: 'Idempotency foundations', order: 0 },
    create: { id: ids.sectionVersion, courseVersionId: ids.courseVersion, stableSectionKey: `${PREFIX}:section-1`, title: 'Idempotency foundations', order: 0 },
  });
  await course.lessonVersion.upsert({
    where: { id: ids.lessonVersion },
    update: { sectionVersionId: ids.sectionVersion, stableLessonKey, title: 'Retry-safe command boundary', order: 0, type: 'ARTICLE', content: 'Text-first disposable lesson for Phase 22.', duration: 300, isRequired: true, isFree: true, completionRule: { type: 'ACKNOWLEDGE' } },
    create: { id: ids.lessonVersion, sectionVersionId: ids.sectionVersion, stableLessonKey, title: 'Retry-safe command boundary', order: 0, type: 'ARTICLE', content: 'Text-first disposable lesson for Phase 22.', duration: 300, isRequired: true, isFree: true, completionRule: { type: 'ACKNOWLEDGE' } },
  });
}

async function seedLearning() {
  await learning.assessment.upsert({ where: { id: ids.assessment }, update: { courseId: ids.course, scope: 'LESSON', lessonId: ids.lessonVersion }, create: { id: ids.assessment, courseId: ids.course, scope: 'LESSON', lessonId: ids.lessonVersion } });
  await learning.assessmentVersion.upsert({
    where: { id: ids.assessmentVersion },
    update: { assessmentId: ids.assessment, versionNumber: 1, status: 'PUBLISHED', purpose: 'KNOWLEDGE_CHECK', contentUnitKey: unitKey, conceptKeys: ['idempotency'], skillKeys: ['distributed-systems'], definitionVersion: 'phase22-disposable-v1', sourceReferences, title: 'Idempotency boundary check', description: 'Disposable objective assessment.', passScore: 80, attemptLimit: 3, retryDelaySec: 0, feedbackPolicy: 'ON_SUBMIT' },
    create: { id: ids.assessmentVersion, assessmentId: ids.assessment, versionNumber: 1, status: 'PUBLISHED', purpose: 'KNOWLEDGE_CHECK', contentUnitKey: unitKey, conceptKeys: ['idempotency'], skillKeys: ['distributed-systems'], definitionVersion: 'phase22-disposable-v1', sourceReferences, title: 'Idempotency boundary check', description: 'Disposable objective assessment.', passScore: 80, attemptLimit: 3, retryDelaySec: 0, feedbackPolicy: 'ON_SUBMIT' },
  });
  await learning.assessmentItemVersion.upsert({
    where: { id: ids.assessmentItem },
    update: { assessmentVersionId: ids.assessmentVersion, itemKey: 'Q1', order: 0, prompt: 'Điều gì cần ổn định qua các lần retry?', choices: [{ key: 'A', text: 'Idempotency key' }, { key: 'B', text: 'Random timestamp' }], correctKey: 'A', rationale: 'Key ổn định giúp downstream nhận diện request lặp.', points: 100 },
    create: { id: ids.assessmentItem, assessmentVersionId: ids.assessmentVersion, itemKey: 'Q1', order: 0, prompt: 'Điều gì cần ổn định qua các lần retry?', choices: [{ key: 'A', text: 'Idempotency key' }, { key: 'B', text: 'Random timestamp' }], correctKey: 'A', rationale: 'Key ổn định giúp downstream nhận diện request lặp.', points: 100 },
  });
  await learning.practicalTask.upsert({
    where: { id: ids.practical },
    update: { courseId: ids.course, goalId: 'FOUNDATION', title: 'Thiết kế retry-safe command', brief: 'Viết ngắn một thiết kế command có thể retry mà không tạo duplicate side effect.', skillKeys: ['distributed-systems'], rubric: [{ key: 'boundary', label: 'Idempotency boundary', description: 'Chỉ ra key và điểm commit.' }], evidenceMapping: [{ rubricKey: 'boundary', evidenceType: 'TEXT' }], definitionVersion: 'phase22-disposable-v1', rubricVersion: 'phase22-disposable-v1', estimatedMinutes: 15, status: 'PUBLISHED', createdBy: ids.creator },
    create: { id: ids.practical, courseId: ids.course, goalId: 'FOUNDATION', title: 'Thiết kế retry-safe command', brief: 'Viết ngắn một thiết kế command có thể retry mà không tạo duplicate side effect.', skillKeys: ['distributed-systems'], rubric: [{ key: 'boundary', label: 'Idempotency boundary', description: 'Chỉ ra key và điểm commit.' }], evidenceMapping: [{ rubricKey: 'boundary', evidenceType: 'TEXT' }], definitionVersion: 'phase22-disposable-v1', rubricVersion: 'phase22-disposable-v1', estimatedMinutes: 15, status: 'PUBLISHED', createdBy: ids.creator },
  });
  await learning.retrievalDefinition.upsert({
    where: { id: ids.retrieval },
    update: { key: `${PREFIX}-idempotency`, version: 'v1', goalId: 'FOUNDATION', claimKey, skillKey: 'distributed-systems', prompt: 'Vì sao idempotency key cần ổn định khi retry?', expectedAnswer: 'Để nhận diện request lặp và tránh duplicate side effect.', sourceType: 'GOAL_PACK', sourceId: ids.publishedPackVersion, itemVersion: 'v1', schedulerVersion: 'fixed-v2', gradingPolicyVersion: 'deterministic-v1', purpose: 'DELAYED_RECALL', status: 'PUBLISHED', createdBy: ids.creator },
    create: { id: ids.retrieval, key: `${PREFIX}-idempotency`, version: 'v1', goalId: 'FOUNDATION', claimKey, skillKey: 'distributed-systems', prompt: 'Vì sao idempotency key cần ổn định khi retry?', expectedAnswer: 'Để nhận diện request lặp và tránh duplicate side effect.', sourceType: 'GOAL_PACK', sourceId: ids.publishedPackVersion, itemVersion: 'v1', schedulerVersion: 'fixed-v2', gradingPolicyVersion: 'deterministic-v1', purpose: 'DELAYED_RECALL', status: 'PUBLISHED', createdBy: ids.creator },
  });
  await learning.enrollment.upsert({
    where: { id: ids.enrollment },
    update: { userId: ids.learner, courseId: ids.course, courseVersionId: ids.courseVersion, orderId: `${PREFIX}-free-enrollment`, revokedAt: null, revocationReason: null },
    create: { id: ids.enrollment, userId: ids.learner, courseId: ids.course, courseVersionId: ids.courseVersion, orderId: `${PREFIX}-free-enrollment` },
  });
}

async function seedPackAndOpportunity() {
  const packData = { key: 'PHASE22_DISPOSABLE_IDEMPOTENCY', title: 'Phase 22: Idempotency boundary', description: 'Disposable goal pack for Phase 22 runtime evidence.', ownerId: ids.creator };
  await course.goalLearningPack.upsert({ where: { id: ids.pack }, update: packData, create: { id: ids.pack, ...packData } });
  const versionData = { packId: ids.pack, version: 1, goalId: 'FOUNDATION', title: packData.title, description: packData.description, status: 'PUBLISHED', targetClaims: [claimKey], requirements, prerequisites: [], sourceReferences, ownerId: ids.creator, publishedAt: now };
  await course.goalLearningPackVersion.upsert({ where: { id: ids.publishedPackVersion }, update: versionData, create: { id: ids.publishedPackVersion, ...versionData } });
  const draftData = { packId: ids.pack, version: 2, goalId: 'FOUNDATION', title: `${packData.title} — draft UI publish`, description: packData.description, status: 'DRAFT', targetClaims: [claimKey], requirements, prerequisites: [], sourceReferences, ownerId: ids.creator, publishedAt: null };
  await course.goalLearningPackVersion.upsert({ where: { id: ids.draftPackVersion }, update: draftData, create: { id: ids.draftPackVersion, ...draftData } });
  await course.learningUnit.upsert({ where: { id: ids.publishedUnit }, update: { packVersionId: ids.publishedPackVersion, ...unitData(ids.publishedUnit) }, create: { packVersionId: ids.publishedPackVersion, ...unitData(ids.publishedUnit) } });
  await course.learningUnit.upsert({ where: { id: ids.draftUnit }, update: { packVersionId: ids.draftPackVersion, ...unitData(ids.draftUnit) }, create: { packVersionId: ids.draftPackVersion, ...unitData(ids.draftUnit) } });
  await course.technologyOpportunity.upsert({
    where: { id: ids.opportunity },
    update: { slug: `${PREFIX}-opportunity`, title: 'Retry cần idempotency boundary rõ ràng', summary: 'Một cập nhật disposable để kiểm chứng đường đi từ technology discovery đến learning unit.', sourceName: 'NexEdu Phase 22 fixture', sourceUrl: 'https://example.com/nexedu/phase-22-disposable-opportunity', publishedAt: now, technologyKeys: ['distributed-systems', 'reliability'], goalKeys: ['FOUNDATION'], conceptKeys: ['idempotency'], learningUnitIds: [ids.publishedUnit], impactSummary: 'Retry thiếu boundary có thể tạo duplicate side effect.', affectedAudience: 'Learner đang xây workflow phân tán.', learningNeed: 'Hiểu key, commit boundary và cách kiểm tra request lặp.', actionLabel: 'Đọc nguồn fixture', actionUrl: 'https://example.com/nexedu/phase-22-disposable-opportunity', editorialLabel: 'Phase 22 disposable', status: 'PUBLISHED', ownerId: ids.creator },
    create: { id: ids.opportunity, slug: `${PREFIX}-opportunity`, title: 'Retry cần idempotency boundary rõ ràng', summary: 'Một cập nhật disposable để kiểm chứng đường đi từ technology discovery đến learning unit.', sourceName: 'NexEdu Phase 22 fixture', sourceUrl: 'https://example.com/nexedu/phase-22-disposable-opportunity', publishedAt: now, technologyKeys: ['distributed-systems', 'reliability'], goalKeys: ['FOUNDATION'], conceptKeys: ['idempotency'], learningUnitIds: [ids.publishedUnit], impactSummary: 'Retry thiếu boundary có thể tạo duplicate side effect.', affectedAudience: 'Learner đang xây workflow phân tán.', learningNeed: 'Hiểu key, commit boundary và cách kiểm tra request lặp.', actionLabel: 'Đọc nguồn fixture', actionUrl: 'https://example.com/nexedu/phase-22-disposable-opportunity', editorialLabel: 'Phase 22 disposable', status: 'PUBLISHED', ownerId: ids.creator },
  });
}

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD!, 10);
  await seedAuth(passwordHash);
  await seedCourse();
  await seedLearning();
  await seedPackAndOpportunity();
  console.log(JSON.stringify({
    prefix: PREFIX,
    creatorEmail: CREATOR_EMAIL,
    learnerEmail: LEARNER_EMAIL,
    courseId: ids.course,
    publishedPackVersionId: ids.publishedPackVersion,
    draftPackVersionId: ids.draftPackVersion,
    publishedLearningUnitId: ids.publishedUnit,
    opportunityId: ids.opportunity,
    note: 'Password intentionally omitted from output. Use the PHASE22_DISPOSABLE_PASSWORD value supplied to this command.',
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]);
  });
