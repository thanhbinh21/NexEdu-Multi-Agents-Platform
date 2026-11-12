// Legacy compatibility seed. The canonical development source of truth is
// canonical-development.ts, invoked by scripts/development/dev-seed.mjs.
import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { PrismaClient as PaymentPrisma } from '../../services/payment-service/src/generated/prisma/index.js';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PREFIX = 'nexedu-demo';
const DEMO_PASSWORD = process.env.NEXEDU_DEMO_PASSWORD ?? '12345678';
const RESET_RUNTIME = process.argv.includes('--reset-runtime') || process.env.NEXEDU_SEED_RESET_RUNTIME === 'true';
const developmentTargets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning', 'payment']);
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
const paymentUrl = databaseUrl('payment');

if (!authUrl || !courseUrl || !learningUrl || !paymentUrl) {
  throw new Error('Missing auth/course/learning/payment database URLs for Core demo seed.');
}

const auth = new AuthPrisma({ datasources: { db: { url: authUrl } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: courseUrl } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: learningUrl } } }) as any;
const payment = new PaymentPrisma({ datasources: { db: { url: paymentUrl } } }) as any;

const day = (daysAgo: number, hours = 0) => new Date(Date.now() - (daysAgo * 24 + hours) * 60 * 60 * 1000);

async function upsertUser(input: { id: string; email: string; name: string; username: string; role: 'ADMIN' | 'CREATOR' | 'STUDENT' }, password: string) {
  return auth.user.upsert({
    where: { id: input.id },
    update: { email: input.email, name: input.name, username: input.username, role: input.role },
    create: { ...input, password, sourceType: 'CREDENTIALS', status: 'ACTIVE' },
  });
}

async function upsertDevelopmentCourse(input: { id: string; slug: string; title: string; price: number; instructorId: string; categoryId: string }) {
  const item = await course.course.upsert({
    where: { slug: input.slug },
    update: { title: input.title, price: input.price, instructorId: input.instructorId, categoryId: input.categoryId, description: 'Development course for the current NexEdu product.', ...(RESET_RUNTIME ? { status: 'PUBLISHED' } : {}) },
    create: { ...input, status: 'PUBLISHED', description: 'Development course for the current NexEdu product.', level: 'BEGINNER' },
  });
  const chapterId = `${item.id}-chapter-1`;
  const lessonId = `${item.id}-lesson-1`;
  await course.chapter.upsert({
    where: { id: chapterId },
    update: { title: 'Reliable workflow basics', order: 1, courseId: item.id, ...(RESET_RUNTIME ? { isPublished: true } : {}) },
    create: { id: chapterId, title: 'Reliable workflow basics', order: 1, isPublished: true, courseId: item.id },
  });
  const lesson = await course.lesson.upsert({
    where: { id: lessonId },
    update: { title: 'Make a command safe to retry', order: 1, content: 'A practical lesson about idempotency, retries and evidence.', duration: 300, isFree: true, chapterId, ...(RESET_RUNTIME ? { isPublished: true } : {}) },
    create: { id: lessonId, title: 'Make a command safe to retry', order: 1, content: 'A practical lesson about idempotency, retries and evidence.', duration: 300, isPublished: true, isFree: true, chapterId },
  });
  await course.course.update({ where: { id: item.id }, data: { totalLessons: 1, totalDuration: 300 } });
  return { ...item, lessonId: lesson.id };
}

async function upsertVersion(courseId: string, courseTitle: string, coursePrice: number, versionId: string, lessonId: string) {
  const stableLessonKey = `${PREFIX}:lesson-1`;
  const completionPolicy = {
    requiredAssessmentKeys: coursePrice > 0 ? [`${PREFIX}-assessment-version-1`] : [],
    requiredLessonKeys: [stableLessonKey],
  };
  const version = await course.courseVersion.upsert({
    where: { courseId_versionNumber: { courseId, versionNumber: 1 } },
    update: { title: courseTitle, price: coursePrice, sourceFingerprint: `${PREFIX}:${courseId}:v1`, publishedAt: day(21), completionPolicy, ...(RESET_RUNTIME ? { status: 'PUBLISHED' } : {}) },
    create: { id: versionId, courseId, versionNumber: 1, title: courseTitle, price: coursePrice, status: 'PUBLISHED', sourceFingerprint: `${PREFIX}:${courseId}:v1`, publishedAt: day(21), outcomes: ['Hoàn thành một learning action có evidence'], targetLearners: ['Backend developer'], prerequisites: [], completionPolicy },
  });
  const sectionId = `${version.id}-section-1`;
  await course.sectionVersion.upsert({
    where: { id: sectionId },
    update: { title: 'Reliable workflow basics', order: 1, stableSectionKey: `${PREFIX}:section-1`, courseVersionId: version.id },
    create: { id: sectionId, title: 'Reliable workflow basics', order: 1, stableSectionKey: `${PREFIX}:section-1`, courseVersionId: version.id },
  });
  await course.lessonVersion.upsert({
    where: { id: `${version.id}-lesson-1` },
    update: { title: 'Make a command safe to retry', order: 1, stableLessonKey, type: 'ARTICLE', content: 'Version-bound lesson about reliable command boundaries.', completionRule: { type: 'ACKNOWLEDGE' }, isRequired: true, isFree: true, sectionVersionId: sectionId },
    create: { id: `${version.id}-lesson-1`, title: 'Make a command safe to retry', order: 1, stableLessonKey, type: 'ARTICLE', content: 'Version-bound lesson about reliable command boundaries.', completionRule: { type: 'ACKNOWLEDGE' }, isRequired: true, isFree: true, sectionVersionId: sectionId },
  });
  return version;
}

async function upsertFoundation(input: {
  adminId: string;
  instructorId: string;
  freeCourseId: string;
  freeCourseVersionId: string;
  paidCourseId: string;
  paidCourseVersionId: string;
  freeStudentId: string;
}) {
  const framework = await course.skillFramework.upsert({
    where: { key: `${PREFIX}-competency-framework` },
    update: { name: 'Engineering Reliability Skills', description: 'Versioned skills for reliable software workflows.', ownerId: input.adminId },
    create: { id: `${PREFIX}-skill-framework`, key: `${PREFIX}-competency-framework`, name: 'Engineering Reliability Skills', description: 'Versioned skills for reliable software workflows.', ownerId: input.adminId },
  });
  const frameworkVersion = await course.skillFrameworkVersion.upsert({
    where: { frameworkId_version: { frameworkId: framework.id, version: 1 } },
    update: { status: 'PUBLISHED', ownerId: input.adminId, publishedAt: day(3) },
    create: { id: `${PREFIX}-skill-framework-v1`, frameworkId: framework.id, version: 1, status: 'PUBLISHED', ownerId: input.adminId, publishedAt: day(3) },
  });

  const skillDefinitions = await Promise.all([
    course.skillDefinition.upsert({
      where: { frameworkVersionId_key: { frameworkVersionId: frameworkVersion.id, key: `${PREFIX}.command-safety` } },
      update: { name: 'Command safety', description: 'Design a retry-safe command with explicit evidence.', order: 1 },
      create: { id: `${PREFIX}-skill-command-safety`, frameworkVersionId: frameworkVersion.id, key: `${PREFIX}.command-safety`, name: 'Command safety', description: 'Design a retry-safe command with explicit evidence.', order: 1 },
    }),
    course.skillDefinition.upsert({
      where: { frameworkVersionId_key: { frameworkVersionId: frameworkVersion.id, key: `${PREFIX}.distributed-workflow` } },
      update: { name: 'Distributed workflow reasoning', description: 'Explain failure boundaries and recovery in a distributed workflow.', order: 2 },
      create: { id: `${PREFIX}-skill-distributed-workflow`, frameworkVersionId: frameworkVersion.id, key: `${PREFIX}.distributed-workflow`, name: 'Distributed workflow reasoning', description: 'Explain failure boundaries and recovery in a distributed workflow.', order: 2 },
    }),
  ]);
  const skillByKey = new Map<string, any>(skillDefinitions.map((skill: any) => [skill.key, skill]));
  for (const skill of skillDefinitions) {
    for (const level of [0, 1, 2, 3, 4]) {
      await course.skillLevelDescriptor.upsert({
        where: { skillId_level: { skillId: skill.id, level } },
        update: { label: ['Not observed', 'Recognize and explain', 'Apply with guidance', 'Apply independently', 'Adapt, justify, review'][level], behavior: `Observed behavior for level ${level}.` },
        create: { id: `${skill.id}-level-${level}`, skillId: skill.id, level, label: ['Not observed', 'Recognize and explain', 'Apply with guidance', 'Apply independently', 'Adapt, justify, review'][level], behavior: `Observed behavior for level ${level}.` },
      });
    }
  }
  await course.skillAssociation.upsert({
    where: { frameworkVersionId_fromSkillId_toSkillId_relationType: { frameworkVersionId: frameworkVersion.id, fromSkillId: skillByKey.get(`${PREFIX}.distributed-workflow`)!.id, toSkillId: skillByKey.get(`${PREFIX}.command-safety`)!.id, relationType: 'REQUIRES' } },
    update: {},
    create: { id: `${PREFIX}-association-requires`, frameworkVersionId: frameworkVersion.id, fromSkillId: skillByKey.get(`${PREFIX}.distributed-workflow`)!.id, toSkillId: skillByKey.get(`${PREFIX}.command-safety`)!.id, relationType: 'REQUIRES' },
  });
  await Promise.all([
    course.courseSkillVersionMapping.upsert({
      where: { courseId_skillDefinitionId_relationType: { courseId: input.freeCourseId, skillDefinitionId: skillByKey.get(`${PREFIX}.command-safety`)!.id, relationType: 'TEACHES' } },
      update: { level: 2, evidenceTypes: ['LESSON', 'PRACTICAL_REVIEW'] },
      create: { id: `${PREFIX}-mapping-free-command-safety`, courseId: input.freeCourseId, skillDefinitionId: skillByKey.get(`${PREFIX}.command-safety`)!.id, relationType: 'TEACHES', level: 2, evidenceTypes: ['LESSON', 'PRACTICAL_REVIEW'] },
    }),
    course.courseSkillVersionMapping.upsert({
      where: { courseId_skillDefinitionId_relationType: { courseId: input.paidCourseId, skillDefinitionId: skillByKey.get(`${PREFIX}.distributed-workflow`)!.id, relationType: 'TEACHES' } },
      update: { level: 3, evidenceTypes: ['LESSON', 'ASSESSMENT', 'PRACTICAL_REVIEW'] },
      create: { id: `${PREFIX}-mapping-paid-distributed-workflow`, courseId: input.paidCourseId, skillDefinitionId: skillByKey.get(`${PREFIX}.distributed-workflow`)!.id, relationType: 'TEACHES', level: 3, evidenceTypes: ['LESSON', 'ASSESSMENT', 'PRACTICAL_REVIEW'] },
    }),
  ]);

  const path = await course.learningPathVersion.upsert({
    where: { pathKey_version: { pathKey: `${PREFIX}-foundation-path`, version: 1 } },
    update: { frameworkVersionId: frameworkVersion.id, goalId: 'FOUNDATION', topicKey: 'web-foundations', title: 'Reliable Workflow Foundations', description: 'A short path pinned to current skill and course versions.', status: 'PUBLISHED', ownerId: input.adminId, publishedAt: day(3) },
    create: { id: `${PREFIX}-foundation-path-v1`, pathKey: `${PREFIX}-foundation-path`, frameworkVersionId: frameworkVersion.id, version: 1, goalId: 'FOUNDATION', topicKey: 'web-foundations', title: 'Reliable Workflow Foundations', description: 'A short path pinned to current skill and course versions.', status: 'PUBLISHED', ownerId: input.adminId, publishedAt: day(3) },
  });
  const freePathItem = await course.learningPathVersionItem.upsert({
    where: { pathVersionId_order: { pathVersionId: path.id, order: 1 } },
    update: { courseId: input.freeCourseId, courseVersionId: input.freeCourseVersionId, purpose: 'Build the first observable command-safety behavior.', skillKeys: [`${PREFIX}.command-safety`], prerequisiteKeys: [], outcomes: ['Produce a retry-safe command explanation.'], evidenceMapping: ['PRACTICAL_REVIEW'], estimatedMinutes: 25 },
    create: { id: `${PREFIX}-foundation-path-item-1`, pathVersionId: path.id, courseId: input.freeCourseId, courseVersionId: input.freeCourseVersionId, order: 1, purpose: 'Build the first observable command-safety behavior.', skillKeys: [`${PREFIX}.command-safety`], prerequisiteKeys: [], outcomes: ['Produce a retry-safe command explanation.'], evidenceMapping: ['PRACTICAL_REVIEW'], estimatedMinutes: 25 },
  });
  await course.learningPathVersionItem.upsert({
    where: { pathVersionId_order: { pathVersionId: path.id, order: 2 } },
    update: { courseId: input.paidCourseId, courseVersionId: input.paidCourseVersionId, purpose: 'Transfer command safety into a distributed workflow.', skillKeys: [`${PREFIX}.distributed-workflow`], prerequisiteKeys: [`${PREFIX}.command-safety`], outcomes: ['Explain a recoverable distributed workflow.'], evidenceMapping: ['ASSESSMENT', 'PRACTICAL_REVIEW'], estimatedMinutes: 35 },
    create: { id: `${PREFIX}-foundation-path-item-2`, pathVersionId: path.id, courseId: input.paidCourseId, courseVersionId: input.paidCourseVersionId, order: 2, purpose: 'Transfer command safety into a distributed workflow.', skillKeys: [`${PREFIX}.distributed-workflow`], prerequisiteKeys: [`${PREFIX}.command-safety`], outcomes: ['Explain a recoverable distributed workflow.'], evidenceMapping: ['ASSESSMENT', 'PRACTICAL_REVIEW'], estimatedMinutes: 35 },
  });

  const task = await learning.practicalTask.upsert({
    where: { id: `${PREFIX}-practical-task` },
    update: { courseId: input.freeCourseId, pathItemId: freePathItem.id, goalId: 'FOUNDATION', title: 'Design a retry-safe command', brief: 'Describe the command boundary, its idempotency key, and the evidence you would capture after a retry.', skillKeys: [`${PREFIX}.command-safety`], rubric: [{ key: 'idempotency', label: 'Idempotency reasoning', skillKey: `${PREFIX}.command-safety`, weight: 100, description: 'Explains a concrete retry-safe command boundary.' }], evidenceMapping: ['claim:command-safety', 'evidence:reviewed-rubric'], estimatedMinutes: 20, status: 'PUBLISHED', createdBy: input.instructorId },
    create: { id: `${PREFIX}-practical-task`, courseId: input.freeCourseId, pathItemId: freePathItem.id, goalId: 'FOUNDATION', title: 'Design a retry-safe command', brief: 'Describe the command boundary, its idempotency key, and the evidence you would capture after a retry.', skillKeys: [`${PREFIX}.command-safety`], rubric: [{ key: 'idempotency', label: 'Idempotency reasoning', skillKey: `${PREFIX}.command-safety`, weight: 100, description: 'Explains a concrete retry-safe command boundary.' }], evidenceMapping: ['claim:command-safety', 'evidence:reviewed-rubric'], estimatedMinutes: 20, status: 'PUBLISHED', createdBy: input.instructorId },
  });
  await learning.spacedReviewItem.upsert({
    where: { userId_sourceType_sourceId: { userId: input.freeStudentId, sourceType: 'PRACTICAL_TASK', sourceId: task.id } },
    update: { skillKey: `${PREFIX}.command-safety`, prompt: 'What makes a command safe to retry?', expectedAnswer: 'An idempotency key', itemVersion: 'reliability-training-v1', schedulerVersion: 'fixed-v1', gradingPolicyVersion: 'deterministic-v1', outcomeItem: false, ...(RESET_RUNTIME ? { dueAt: new Date(Date.now() - 60_000), intervalDays: 1, repetitions: 0, lastCorrect: null, lastReviewedAt: null } : {}) },
    create: { id: `${PREFIX}-retrieval-item`, userId: input.freeStudentId, skillKey: `${PREFIX}.command-safety`, prompt: 'What makes a command safe to retry?', expectedAnswer: 'An idempotency key', sourceType: 'PRACTICAL_TASK', sourceId: task.id, itemVersion: 'reliability-training-v1', schedulerVersion: 'fixed-v1', gradingPolicyVersion: 'deterministic-v1', outcomeItem: false, dueAt: new Date(Date.now() - 60_000), intervalDays: 1, repetitions: 0 },
  });
  return { framework, frameworkVersion, path, task };
}

async function upsertOrder(input: { id: string; userId: string; courseId: string; courseVersionId: string; instructorId: string; courseTitle: string; amount: number; status: 'PENDING' | 'COMPLETED' | 'REFUNDED'; createdAt: Date; paidAt?: Date | null }) {
  const paymentCode = `${PREFIX.toUpperCase()}-${input.id}`;
  const order = await payment.order.upsert({
    where: { id: input.id },
    update: { userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId, instructorId: input.instructorId, courseTitle: input.courseTitle, amount: input.amount, paymentMethod: 'SEPAY', paymentCode, traceId: `${PREFIX}:order:${input.id}`, ...(RESET_RUNTIME ? { status: input.status, paidAt: input.paidAt ?? null, expiresAt: input.status === 'PENDING' ? new Date(Date.now() + 15 * 60 * 1000) : null } : {}) },
    create: { id: input.id, userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId, instructorId: input.instructorId, courseTitle: input.courseTitle, amount: input.amount, currency: 'VND', status: input.status, paymentMethod: 'SEPAY', paymentCode, paymentQrUrl: input.status === 'PENDING' ? `https://vietqr.app/img?des=${paymentCode}` : null, paidAt: input.paidAt ?? null, expiresAt: input.status === 'PENDING' ? new Date(Date.now() + 15 * 60 * 1000) : null, traceId: `${PREFIX}:order:${input.id}`, createdAt: input.createdAt },
  });
  const finalEvent = input.status === 'PENDING' ? 'PAYMENT_INSTRUCTIONS_GENERATED' : input.status === 'COMPLETED' ? 'ORDER_COMPLETED' : 'ORDER_REFUNDED';
  await payment.orderEvent.upsert({
    where: { orderId_version: { orderId: order.id, version: 1 } },
    update: { eventType: 'ORDER_CREATED', payload: { orderId: order.id, status: 'PENDING' }, metadata: { source: PREFIX }, occurredAt: input.createdAt },
    create: { orderId: order.id, eventType: 'ORDER_CREATED', version: 1, payload: { orderId: order.id, status: 'PENDING' }, metadata: { source: PREFIX }, occurredAt: input.createdAt },
  });
  await payment.orderEvent.upsert({
    where: { orderId_version: { orderId: order.id, version: 2 } },
    update: { eventType: finalEvent, payload: { orderId: order.id, status: input.status }, metadata: { source: PREFIX }, occurredAt: input.paidAt ?? input.createdAt },
    create: { orderId: order.id, eventType: finalEvent, version: 2, payload: { orderId: order.id, status: input.status }, metadata: { source: PREFIX }, occurredAt: input.paidAt ?? input.createdAt },
  });
  return order;
}

async function upsertEnrollment(input: { id: string; userId: string; courseId: string; courseVersionId: string; orderId: string; enrolledAt: Date; revokedAt?: Date | null }) {
  const enrollment = await learning.enrollment.upsert({
    where: { userId_courseId: { userId: input.userId, courseId: input.courseId } },
    update: { courseVersionId: input.courseVersionId, orderId: input.orderId, enrolledAt: input.enrolledAt, ...(RESET_RUNTIME ? { revokedAt: input.revokedAt ?? null, revocationReason: input.revokedAt ? 'DEVELOPMENT_REFUND_SCENARIO' : null } : {}) },
    create: { id: input.id, userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId, orderId: input.orderId, enrolledAt: input.enrolledAt, revokedAt: input.revokedAt ?? null, revocationReason: input.revokedAt ? 'DEVELOPMENT_REFUND_SCENARIO' : null },
  });
  await course.enrollmentSignal.upsert({
    where: { orderId: input.orderId },
    update: { userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId },
    create: { orderId: input.orderId, userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId },
  });
  return enrollment;
}

async function upsertJourneyEvent(input: { userId: string; eventType: 'ENROLLMENT_ACTIVATED' | 'PRACTICE_STARTED' | 'PRACTICE_SUBMITTED' | 'COURSE_COMPLETED' | 'LEARNING_DAY_ACTIVE'; entityType: string; entityId: string; dedupeKey: string; occurredAt: Date; metadata: Record<string, unknown> }) {
  return learning.learningJourneyEvent.upsert({
    where: { dedupeKey: input.dedupeKey },
    update: { userId: input.userId, eventType: input.eventType, entityType: input.entityType, entityId: input.entityId, occurredAt: input.occurredAt, metadata: input.metadata },
    create: input,
  });
}

async function main(): Promise<void> {
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const admin = await upsertUser({ id: `${PREFIX}-admin`, email: 'admin@nexedu.test', name: 'NexEdu Admin', username: 'nexedu_admin', role: 'ADMIN' }, password);
  const instructor = await upsertUser({ id: `${PREFIX}-instructor`, email: 'creator@nexedu.test', name: 'NexEdu Creator', username: 'nexedu_creator', role: 'CREATOR' }, password);
  const freeStudent = await upsertUser({ id: `${PREFIX}-student-free`, email: 'learner@nexedu.test', name: 'NexEdu Learner', username: 'nexedu_learner', role: 'STUDENT' }, password);
  const paidStudent = await upsertUser({ id: `${PREFIX}-student-paid`, email: 'paid.learner@nexedu.test', name: 'NexEdu Paid Learner', username: 'nexedu_paid_learner', role: 'STUDENT' }, password);
  const refundedStudent = await upsertUser({ id: `${PREFIX}-student-refunded`, email: 'refunded.learner@nexedu.test', name: 'NexEdu Refunded Learner', username: 'nexedu_refunded_learner', role: 'STUDENT' }, password);

  const category = await course.category.upsert({ where: { slug: `${PREFIX}-category` }, update: { name: 'Backend Reliability', order: 99 }, create: { id: `${PREFIX}-category`, name: 'Backend Reliability', slug: `${PREFIX}-category`, order: 99 } });
  const freeCourse = await upsertDevelopmentCourse({ id: `${PREFIX}-free-course`, slug: `${PREFIX}-free-course`, title: 'Retry-Safe Backend Foundations', price: 0, instructorId: instructor.id, categoryId: category.id });
  const paidCourse = await upsertDevelopmentCourse({ id: `${PREFIX}-paid-course`, slug: `${PREFIX}-paid-course`, title: 'Distributed Workflow Recovery', price: 490000, instructorId: instructor.id, categoryId: category.id });
  const freeVersion = await upsertVersion(freeCourse.id, freeCourse.title, 0, `${PREFIX}-free-version-1`, freeCourse.lessonId);
  const paidVersion = await upsertVersion(paidCourse.id, paidCourse.title, 490000, `${PREFIX}-paid-version-1`, paidCourse.lessonId);
  const foundation = await upsertFoundation({ adminId: admin.id, instructorId: instructor.id, freeCourseId: freeCourse.id, freeCourseVersionId: freeVersion.id, paidCourseId: paidCourse.id, paidCourseVersionId: paidVersion.id, freeStudentId: freeStudent.id });
  const foundationPack = await course.goalLearningPack.upsert({
    where: { key: `${PREFIX}-foundation-pack` },
    update: {
      title: 'Backend Reliability Foundations',
      description: 'Published development pack for the Foundation goal-to-next-action journey.',
      ownerId: instructor.id,
    },
    create: {
      id: `${PREFIX}-foundation-pack`,
      key: `${PREFIX}-foundation-pack`,
      title: 'Backend Reliability Foundations',
      description: 'Published development pack for the Foundation goal-to-next-action journey.',
      ownerId: instructor.id,
    },
  });
  const foundationPackVersion = await course.goalLearningPackVersion.upsert({
    where: { id: `${PREFIX}-foundation-pack-v1` },
    update: {
      packId: foundationPack.id,
      version: 1,
      goalId: 'FOUNDATION',
      title: 'Backend Reliability Foundations',
      description: 'Published development pack for the Foundation goal-to-next-action journey.',
      status: 'PUBLISHED',
      targetClaims: [`${PREFIX}.command-safety`],
      requirements: [{
        claimKey: `${PREFIX}.command-safety`,
        description: 'Explain a retry-safe command with reviewable evidence.',
        conceptKeys: [`${PREFIX}.command-safety`],
        skillKeys: [`${PREFIX}.command-safety`],
        unitKeys: [],
        criteria: [{ key: 'command-safety.practical', source: 'PRACTICAL', producerVersionId: foundation.task.id, rubricKeys: ['idempotency'], minScore: 70 }],
        verification: { requiresDelayedRecall: false },
        definitionVersion: `${PREFIX}-foundation-v1`,
      }],
      prerequisites: [],
      sourceReferences: [{ title: 'NexEdu Backend Reliability Foundations', uri: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/', version: 'reviewed-2026-09-22' }],
      ownerId: instructor.id,
      publishedAt: new Date(),
    },
    create: {
      id: `${PREFIX}-foundation-pack-v1`,
      packId: foundationPack.id,
      version: 1,
      goalId: 'FOUNDATION',
      title: 'Backend Reliability Foundations',
      description: 'Published development pack for the Foundation goal-to-next-action journey.',
      status: 'PUBLISHED',
      targetClaims: [`${PREFIX}.command-safety`],
      requirements: [{
        claimKey: `${PREFIX}.command-safety`,
        description: 'Explain a retry-safe command with reviewable evidence.',
        conceptKeys: [`${PREFIX}.command-safety`],
        skillKeys: [`${PREFIX}.command-safety`],
        unitKeys: [],
        criteria: [{ key: 'command-safety.practical', source: 'PRACTICAL', producerVersionId: foundation.task.id, rubricKeys: ['idempotency'], minScore: 70 }],
        verification: { requiresDelayedRecall: false },
        definitionVersion: `${PREFIX}-foundation-v1`,
      }],
      prerequisites: [],
      sourceReferences: [{ title: 'NexEdu Backend Reliability Foundations', uri: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/', version: 'reviewed-2026-09-22' }],
      ownerId: instructor.id,
      publishedAt: new Date(),
    },
  });

  const pendingOrder = await upsertOrder({ id: `${PREFIX}-order-pending`, userId: freeStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, instructorId: instructor.id, courseTitle: paidCourse.title, amount: 490000, status: 'PENDING', createdAt: day(1) });
  const paidPendingOrder = await upsertOrder({ id: `${PREFIX}-order-paid-pending`, userId: paidStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, instructorId: instructor.id, courseTitle: paidCourse.title, amount: 490000, status: 'PENDING', createdAt: day(3) });
  const completedOrder = await upsertOrder({ id: `${PREFIX}-order-completed`, userId: paidStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, instructorId: instructor.id, courseTitle: paidCourse.title, amount: 490000, status: 'COMPLETED', createdAt: day(20), paidAt: day(19) });
  const refundedOrder = await upsertOrder({ id: `${PREFIX}-order-refunded`, userId: refundedStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, instructorId: instructor.id, courseTitle: paidCourse.title, amount: 490000, status: 'REFUNDED', createdAt: day(18), paidAt: day(17) });

  const freeEnrollment = await upsertEnrollment({ id: `${PREFIX}-enrollment-free`, userId: freeStudent.id, courseId: freeCourse.id, courseVersionId: freeVersion.id, orderId: `FREE-${PREFIX}-free`, enrolledAt: day(2) });
  const paidEnrollment = await upsertEnrollment({ id: `${PREFIX}-enrollment-paid`, userId: paidStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, orderId: completedOrder.id, enrolledAt: day(20) });
  const refundedEnrollment = await upsertEnrollment({ id: `${PREFIX}-enrollment-refunded`, userId: refundedStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, orderId: refundedOrder.id, enrolledAt: day(17), revokedAt: day(10) });

  await learning.lessonProgress.upsert({ where: { userId_lessonId: { userId: freeStudent.id, lessonId: freeCourse.lessonId } }, update: { courseId: freeCourse.id, enrollmentId: freeEnrollment.id, ...(RESET_RUNTIME ? { isCompleted: false, lastWatched: 120 } : {}) }, create: { userId: freeStudent.id, lessonId: freeCourse.lessonId, courseId: freeCourse.id, enrollmentId: freeEnrollment.id, isCompleted: false, lastWatched: 120 } });
  await learning.lessonProgress.upsert({ where: { userId_lessonId: { userId: paidStudent.id, lessonId: paidCourse.lessonId } }, update: { courseId: paidCourse.id, enrollmentId: paidEnrollment.id, ...(RESET_RUNTIME ? { isCompleted: true, lastWatched: 300 } : {}) }, create: { userId: paidStudent.id, lessonId: paidCourse.lessonId, courseId: paidCourse.id, enrollmentId: paidEnrollment.id, isCompleted: true, lastWatched: 300 } });
  const assessment = await learning.assessment.upsert({ where: { id: `${PREFIX}-assessment` }, update: { courseId: paidCourse.id, scope: 'FINAL_COURSE', lessonId: null }, create: { id: `${PREFIX}-assessment`, courseId: paidCourse.id, scope: 'FINAL_COURSE' } });
  const assessmentVersion = await learning.assessmentVersion.upsert({ where: { id: `${PREFIX}-assessment-version-1` }, update: { assessmentId: assessment.id, versionNumber: 1, title: 'Retry Safety Check', passScore: 80, attemptLimit: 3, ...(RESET_RUNTIME ? { status: 'PUBLISHED' } : {}) }, create: { id: `${PREFIX}-assessment-version-1`, assessmentId: assessment.id, versionNumber: 1, status: 'PUBLISHED', title: 'Retry Safety Check', passScore: 80, attemptLimit: 3 } });
  await learning.assessmentItemVersion.upsert({ where: { assessmentVersionId_itemKey: { assessmentVersionId: assessmentVersion.id, itemKey: 'Q1' } }, update: { order: 1, prompt: 'What makes a command retry-safe?', choices: [{ key: 'A', text: 'An idempotency key' }, { key: 'B', text: 'A longer timeout' }], correctKey: 'A', points: 100 }, create: { assessmentVersionId: assessmentVersion.id, itemKey: 'Q1', order: 1, prompt: 'What makes a command retry-safe?', choices: [{ key: 'A', text: 'An idempotency key' }, { key: 'B', text: 'A longer timeout' }], correctKey: 'A', points: 100 } });
  if (RESET_RUNTIME) await learning.assessmentAttempt.deleteMany({ where: { enrollmentId: paidEnrollment.id, assessmentVersionId: assessmentVersion.id, attemptNumber: { gt: 1 } } });
  await learning.assessmentAttempt.upsert({ where: { enrollmentId_assessmentVersionId_attemptNumber: { enrollmentId: paidEnrollment.id, assessmentVersionId: assessmentVersion.id, attemptNumber: 1 } }, update: { ...(RESET_RUNTIME ? { status: 'GRADED', scoreEarned: 100, totalPoints: 100, percentage: 100, isPassed: true, startedAt: day(19, 2), submittedAt: day(19) } : {}) }, create: { id: `${PREFIX}-assessment-attempt-1`, enrollmentId: paidEnrollment.id, assessmentVersionId: assessmentVersion.id, attemptNumber: 1, status: 'GRADED', scoreEarned: 100, totalPoints: 100, percentage: 100, isPassed: true, startedAt: day(19, 2), submittedAt: day(19) } });
  const decision = await learning.completionDecision.upsert({ where: { decisionFingerprint: `${PREFIX}:completion` }, update: { enrollmentId: paidEnrollment.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, ...(RESET_RUNTIME ? { outcome: 'COMPLETED', policySnapshot: { source: PREFIX }, evidenceSummary: { assessment: 'PASS' }, missingRequirements: [], evaluatedAt: day(18) } : {}) }, create: { id: `${PREFIX}-completion-decision`, enrollmentId: paidEnrollment.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, outcome: 'COMPLETED', decisionFingerprint: `${PREFIX}:completion`, policySnapshot: { source: PREFIX }, evidenceSummary: { assessment: 'PASS' }, missingRequirements: [], evaluatedAt: day(18) } });
  await learning.certificate.upsert({ where: { completionDecisionId: decision.id }, update: { userId: paidStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, enrollmentId: paidEnrollment.id, recipientName: paidStudent.name, courseTitle: paidCourse.title, ...(RESET_RUNTIME ? { status: 'ISSUED' } : {}) }, create: { id: `${PREFIX}-certificate`, certificateNumber: 'NEXEDU-RELIABILITY-0001', userId: paidStudent.id, courseId: paidCourse.id, courseVersionId: paidVersion.id, enrollmentId: paidEnrollment.id, completionDecisionId: decision.id, status: 'ISSUED', recipientName: paidStudent.name, courseTitle: paidCourse.title, issuedAt: day(18), completedAt: day(18) } });

  await upsertJourneyEvent({ userId: freeStudent.id, eventType: 'ENROLLMENT_ACTIVATED', entityType: 'ENROLLMENT', entityId: freeEnrollment.id, dedupeKey: `${freeEnrollment.id}:ENROLLMENT_ACTIVATED`, occurredAt: day(2, -1), metadata: { courseId: freeCourse.id } });
  await upsertJourneyEvent({ userId: paidStudent.id, eventType: 'ENROLLMENT_ACTIVATED', entityType: 'ENROLLMENT', entityId: paidEnrollment.id, dedupeKey: `${paidEnrollment.id}:ENROLLMENT_ACTIVATED`, occurredAt: day(20, -1), metadata: { courseId: paidCourse.id } });
  await upsertJourneyEvent({ userId: paidStudent.id, eventType: 'PRACTICE_STARTED', entityType: 'ASSESSMENT_ATTEMPT', entityId: `${PREFIX}-assessment-attempt-1`, dedupeKey: `${PREFIX}:PRACTICE_STARTED`, occurredAt: day(19, 2), metadata: { enrollmentId: paidEnrollment.id, courseId: paidCourse.id, requiresAssessment: true } });
  await upsertJourneyEvent({ userId: paidStudent.id, eventType: 'PRACTICE_SUBMITTED', entityType: 'ASSESSMENT_ATTEMPT', entityId: `${PREFIX}-assessment-attempt-1`, dedupeKey: `${PREFIX}:PRACTICE_SUBMITTED`, occurredAt: day(19), metadata: { enrollmentId: paidEnrollment.id } });
  await upsertJourneyEvent({ userId: paidStudent.id, eventType: 'COURSE_COMPLETED', entityType: 'COMPLETION_DECISION', entityId: decision.id, dedupeKey: `${decision.id}:COURSE_COMPLETED`, occurredAt: day(18), metadata: { enrollmentId: paidEnrollment.id, courseId: paidCourse.id } });
  await upsertJourneyEvent({ userId: paidStudent.id, eventType: 'LEARNING_DAY_ACTIVE', entityType: 'ENROLLMENT', entityId: paidEnrollment.id, dedupeKey: `${paidEnrollment.id}:LEARNING_DAY_ACTIVE:13`, occurredAt: day(7, 1), metadata: { enrollmentId: paidEnrollment.id, activity: 'assessment' } });

  if (RESET_RUNTIME) await learning.answer.deleteMany({ where: { id: `${PREFIX}-answer` } });
  await learning.question.upsert({ where: { id: `${PREFIX}-question` }, update: { courseId: freeCourse.id, courseVersionId: freeVersion.id, lessonId: freeCourse.lessonId, enrollmentId: freeEnrollment.id, userId: freeStudent.id, title: 'How should I resume this lesson?', content: 'Question about resuming a lesson with saved progress.', ...(RESET_RUNTIME ? { isAnswered: false, isHidden: false } : {}) }, create: { id: `${PREFIX}-question`, courseId: freeCourse.id, courseVersionId: freeVersion.id, lessonId: freeCourse.lessonId, enrollmentId: freeEnrollment.id, userId: freeStudent.id, title: 'How should I resume this lesson?', content: 'Question about resuming a lesson with saved progress.', isAnswered: false } });

  await auth.supportTicket.upsert({ where: { id: `${PREFIX}-support-payment` }, update: { userId: freeStudent.id, courseId: paidCourse.id, orderId: pendingOrder.id, sourceRoute: `/dashboard/orders?orderId=${pendingOrder.id}`, traceId: `${PREFIX}:support:payment`, subject: 'Payment needs context', description: 'Support case linked to a pending order.', category: 'PAYMENT', priority: 'HIGH', ...(RESET_RUNTIME ? { status: 'OPEN', closedAt: null } : {}) }, create: { id: `${PREFIX}-support-payment`, userId: freeStudent.id, courseId: paidCourse.id, orderId: pendingOrder.id, sourceRoute: `/dashboard/orders?orderId=${pendingOrder.id}`, traceId: `${PREFIX}:support:payment`, subject: 'Payment needs context', description: 'Support case linked to a pending order.', category: 'PAYMENT', priority: 'HIGH', status: 'OPEN' } });
  await auth.supportTicketReply.upsert({ where: { id: `${PREFIX}-support-reply` }, update: { ticketId: `${PREFIX}-support-payment`, authorId: admin.id, authorRole: 'ADMIN', message: 'Admin can resolve this case from the stored order context.' }, create: { id: `${PREFIX}-support-reply`, ticketId: `${PREFIX}-support-payment`, authorId: admin.id, authorRole: 'ADMIN', message: 'Admin can resolve this case from the stored order context.' } });

  await course.courseModerationAction.upsert({ where: { id: `${PREFIX}-moderation-publish` }, update: { courseId: paidCourse.id, actorId: admin.id, actorRole: 'ADMIN', fromStatus: 'DRAFT', toStatus: 'PUBLISHED', reason: 'Course passed the publish checklist.', traceId: `${PREFIX}:moderation:publish` }, create: { id: `${PREFIX}-moderation-publish`, courseId: paidCourse.id, actorId: admin.id, actorRole: 'ADMIN', fromStatus: 'DRAFT', toStatus: 'PUBLISHED', reason: 'Course passed the publish checklist.', traceId: `${PREFIX}:moderation:publish` } });

  console.log(JSON.stringify({ prefix: PREFIX, users: 5, courses: 2, versionedAssessments: 1, foundation: { frameworkVersion: foundation.frameworkVersion.id, pathVersion: foundation.path.id, practicalTask: foundation.task.id, retrievalItem: `${PREFIX}-retrieval-item`, foundationPackVersion: foundationPackVersion.id }, orders: { pending: pendingOrder.id, paidPending: paidPendingOrder.id, completed: completedOrder.id, refunded: refundedOrder.id }, enrollments: { free: freeEnrollment.id, completed: paidEnrollment.id, revoked: refundedEnrollment.id }, qnaQuestion: `${PREFIX}-question`, supportTicket: `${PREFIX}-support-payment` }));
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}).finally(async () => {
  await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect(), payment.$disconnect()]);
});
