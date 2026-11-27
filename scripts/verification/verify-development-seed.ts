import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { PrismaClient as PaymentPrisma } from '../../services/payment-service/src/generated/prisma/index.js';
import { PrismaClient as MediaPrisma } from '../../services/media-service/src/generated/prisma/index.js';
import { PrismaClient as NotificationPrisma } from '../../services/notification-service/src/generated/prisma/index.js';
import {
  CertificateIssuedSchema,
  CompletionDecidedSchema,
  EnrollmentCreatedSchema,
  PaymentOrderCompletedSchema,
  PaymentOrderRefundedSchema,
} from '@lms/kafka-client';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';

const developmentTargets = resolveDevelopmentTargets();
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));
function url(service: string) {
  const target = targetByService.get(service);
  if (!target) throw new Error(`Missing verified development database target for ${service}-service`);
  return { datasources: { db: { url: target.connectionString } } };
}

const auth = new AuthPrisma(url('auth')) as any;
const course = new CoursePrisma(url('course')) as any;
const learning = new LearningPrisma(url('learning')) as any;
const payment = new PaymentPrisma(url('payment')) as any;
const media = new MediaPrisma(url('media')) as any;
const notification = new NotificationPrisma(url('notification')) as any;
const fail = (message: string): never => { throw new Error(message); };

async function main() {
  await verifyDevelopmentTargets(developmentTargets);
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const draft = await course.course.findUnique({ where: { slug: 'nexedu-canonical-draft' } });
  if (!draft || draft.status !== 'DRAFT' || !uuidPattern.test(draft.id)) fail('Creator draft fixture is missing or has an invalid Course ID');
  const courses = await course.course.findMany({ where: { slug: { in: ['nexedu-demo-free-course', 'nexedu-javascript-foundations', 'nexedu-react-hooks', 'nexedu-typescript-modeling', 'nexedu-node-express-api', 'nexedu-fullstack-jwt', 'nexedu-postgresql-querying', 'nexedu-mysql-sql', 'nexedu-git-collaboration', 'nexedu-web-security'] } }, include: { versions: { orderBy: { versionNumber: 'desc' }, include: { sections: { include: { lessons: true } } } } } });
  if (courses.length !== 10) fail(`Expected 10 canonical courses, got ${courses.length}`);
  const assessmentVersions = await learning.assessmentVersion.findMany({ where: { id: { startsWith: 'nexedu-canonical-' }, status: 'PUBLISHED' }, include: { items: true, assessment: { select: { courseId: true } } } });
  const assessmentById = new Map<string, any>(assessmentVersions.map((version: any) => [version.id, version]));
  for (const item of courses) {
    if (!uuidPattern.test(item.id)) fail(`${item.slug} has a non-UUID Course ID`);
    const published = item.versions.filter((version: any) => version.status === 'PUBLISHED');
    if (published.length !== 1) fail(`${item.slug} must have exactly one published version`);
    const version = published[0];
    if (!uuidPattern.test(version.id)) fail(`${item.slug} has a non-UUID CourseVersion ID`);
    const lessons = version.sections.flatMap((section: any) => section.lessons);
    if (version.sections.length < 3 || lessons.length < 8) fail(`${item.slug} curriculum is too small`);
    const policy = version.completionPolicy as { requiredAssessmentKeys?: unknown; outcomeMappings?: unknown };
    const outcomes = version.outcomes as string[];
    const outcomeMappings = Array.isArray(policy?.outcomeMappings) ? policy.outcomeMappings as Array<{ outcome?: unknown; lessonKeys?: unknown; assessmentVersionIds?: unknown }> : [];
    if (outcomeMappings.length !== outcomes.length
      || new Set(outcomeMappings.map((mapping) => mapping.outcome)).size !== outcomes.length
      || outcomes.some((outcome) => !outcomeMappings.some((mapping) => mapping.outcome === outcome))) {
      fail(`${item.slug} has incomplete outcome mappings`);
    }
    const publishedLessonKeys = new Set(lessons.map((lesson: any) => lesson.stableLessonKey));
    const requiredAssessmentKeys = Array.isArray(policy?.requiredAssessmentKeys) ? policy.requiredAssessmentKeys as string[] : [];
    if (requiredAssessmentKeys.length !== 1 || assessmentById.get(requiredAssessmentKeys[0])?.purpose !== 'COURSE_COMPLETION'
      || assessmentById.get(requiredAssessmentKeys[0])?.assessment?.courseId !== item.id) {
      fail(`${item.slug} must require only its published course-completion assessment`);
    }
    for (const mapping of outcomeMappings) {
      const mappedLessons = Array.isArray(mapping.lessonKeys) ? mapping.lessonKeys as string[] : [];
      const mappedAssessments = Array.isArray(mapping.assessmentVersionIds) ? mapping.assessmentVersionIds as string[] : [];
      if (mappedLessons.length === 0 || mappedLessons.some((key) => !publishedLessonKeys.has(key))
        || mappedAssessments.length !== 1 || mappedAssessments[0] !== requiredAssessmentKeys[0]) {
        fail(`${item.slug} has a dangling outcome content or producer mapping`);
      }
    }
    if (!lessons.some((lesson: any) => lesson.type === 'VIDEO') || !lessons.some((lesson: any) => lesson.type === 'ARTICLE')) fail(`${item.slug} needs VIDEO and ARTICLE lessons`);
    if (lessons.some((lesson: any) => lesson.type === 'VIDEO' && !/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(lesson.videoUrl ?? ''))) fail(`${item.slug} contains a non-YouTube lesson URL`);
    const courseLessons = await course.lesson.findMany({ where: { chapter: { courseId: item.id }, sourceType: 'YOUTUBE' }, include: { transcripts: true } });
    if (courseLessons.some((lesson: any) => !lesson.transcripts.some((transcript: any) => transcript.status === 'READY' && transcript.reviewStatus === 'APPROVED'))) fail(`${item.slug} has an unapproved video transcript`);
  }
  const users = await auth.user.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  if (users.filter((user: any) => user.role === 'STUDENT').length < 12) fail('Learner fixtures are incomplete');
  if (users.filter((user: any) => user.role === 'CREATOR').length < 3) fail('Creator fixtures are incomplete');
  const orders = await payment.order.findMany({ where: { traceId: { startsWith: 'nexedu-canonical:order:' } } });
  if (orders.some((order: any) => !uuidPattern.test(order.id) || !uuidPattern.test(order.courseId) || !uuidPattern.test(order.courseVersionId))) fail('Canonical order contains an invalid UUID reference');
  for (const status of ['PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED']) if (!orders.some((order: any) => order.status === status)) fail(`Missing order status ${status}`);
  const studentIds = users.filter((user: any) => user.role === 'STUDENT').map((user: any) => user.id);
  const enrollments = await learning.enrollment.findMany({ where: { userId: { in: studentIds } } });
  if (enrollments.some((enrollment: any) => !enrollment.courseVersionId || !uuidPattern.test(enrollment.id) || !uuidPattern.test(enrollment.courseId) || !uuidPattern.test(enrollment.courseVersionId))) fail('Enrollment has an invalid UUID or missing pinned courseVersionId');
  if (assessmentVersions.length < 20 || assessmentVersions.some((version: any) => version.items.length < 4)) fail('Assessment definitions/items are incomplete');
  const attempts = await learning.assessmentAttempt.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } }, include: { answers: true, gradingDecisions: true } });
  if (!attempts.some((attempt: any) => attempt.status === 'GRADED' && attempt.isPassed === true && attempt.answers.length >= 4 && attempt.gradingDecisions.length > 0)) fail('No deterministic passed attempt with answers/grading');
  if (!attempts.some((attempt: any) => attempt.status === 'GRADED' && attempt.isPassed === false) || !attempts.some((attempt: any) => attempt.status === 'IN_PROGRESS')) fail('Negative/retry assessment states missing');
  if ((await learning.objectiveAssessmentEvidence.count({ where: { id: { startsWith: 'nexedu-canonical-' }, status: 'ACTIVE' } })) < 2) fail('Objective assessment evidence is incomplete');
  const practicalReviews = await learning.practicalReview.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const revisions = await learning.practicalSubmission.count({ where: { id: 'nexedu-canonical-submission-revision', status: 'NEEDS_REVISION' } });
  if (!practicalReviews.length || revisions !== 1) fail('Practical review/revision fixtures are incomplete');
  const retrieval = await learning.spacedReviewItem.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  for (const purpose of ['PERSONAL', 'TRAINING', 'DELAYED_RECALL', 'OUTCOME']) if (!retrieval.some((item: any) => item.purpose === purpose)) fail(`Missing retrieval purpose ${purpose}`);
  const certificates = await learning.certificate.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } }, include: { enrollment: true } });
  if (certificates.length < 2 || certificates.some((certificate: any) => certificate.status !== 'ISSUED' || certificate.enrollment.courseId !== certificate.courseId || certificate.enrollment.courseVersionId !== certificate.courseVersionId || certificate.enrollment.userId !== certificate.userId)) fail('Certificate does not match its enrollment/version/user');
  if ((await media.mediaAsset.count({ where: { id: { startsWith: 'nexedu-canonical-' } } })) < 3) fail('Media fixtures are incomplete');
  if ((await notification.notification.count({ where: { id: { startsWith: 'nexedu-canonical-' } } })) < 2) fail('Notification fixtures are incomplete');
  if ((await course.failedEvent.count({ where: { id: 'nexedu-canonical-course-failed-event', status: 'PENDING' } })) !== 1) fail('Course recovery queue fixture is missing');
  if ((await learning.failedEvent.count({ where: { id: 'nexedu-canonical-learning-failed-event', status: 'PENDING' } })) !== 1) fail('Learning recovery queue fixture is missing');
  const paymentEvents = await payment.outboxEvent.findMany({ where: { topic: { in: ['payment.order.completed', 'payment.order.refunded.v1'] }, status: { in: ['PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED'] } }, select: { id: true, topic: true, dedupeKey: true, status: true, payload: true, payloadPrunedAt: true, publishedAt: true } });
  for (const event of paymentEvents) {
    if (event.payloadPrunedAt) {
      if (event.status !== 'PUBLISHED' || event.payload !== null || !event.publishedAt || !event.id || !event.dedupeKey) {
        fail('Pruned payment outbox event must retain its published metadata and have a JSON null payload');
      }
      continue;
    }
    const schema = event.topic === 'payment.order.completed' ? PaymentOrderCompletedSchema : PaymentOrderRefundedSchema;
    if (!schema.safeParse(event.payload).success) fail(`Publishable payment outbox event does not match ${event.topic} schema`);
  }
  const learningEvents = await learning.outboxEvent.findMany({ where: { topic: { in: ['learning.enrollment.created', 'learning.completion.decided.v1', 'learning.certificate.issued.v1'] }, status: { in: ['PENDING', 'PROCESSING', 'PUBLISHED'] } }, select: { topic: true, payload: true } });
  for (const event of learningEvents) {
    const schema = event.topic === 'learning.enrollment.created'
      ? EnrollmentCreatedSchema
      : event.topic === 'learning.completion.decided.v1'
        ? CompletionDecidedSchema
        : CertificateIssuedSchema;
    if (!schema.safeParse(event.payload).success) fail(`Publishable learning outbox event does not match ${event.topic} schema`);
  }
  if ((await payment.payout.count({ where: { id: 'nexedu-canonical-payout-pending', status: 'PENDING' } })) !== 1) fail('Payout review fixture is missing');
  const goalPlans = await learning.goalPlan.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const goalPackVersions = await course.goalLearningPackVersion.findMany({ where: { id: { startsWith: 'nexedu-canonical-' }, status: 'PUBLISHED' } });
  const paths = await course.learningPathVersion.findMany({ where: { pathKey: { startsWith: 'nexedu-canonical-' }, status: 'PUBLISHED' }, include: { items: true } });
  const gaps = await learning.skillGapProjection.count({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const knowledge = await learning.knowledgeStateProjection.count({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const mastery = await learning.masteryEvidence.count({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const masteryProjections = await learning.masteryProjection.count({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const recommendations = await learning.recommendationSnapshot.count({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  const opportunities = await course.technologyOpportunity.count({ where: { slug: { startsWith: 'canonical-' } } });
  if (goalPlans.length < 3 || goalPackVersions.length < 3 || paths.length < 3 || paths.some((path: any) => path.items.length < 1)) fail('Goal/path fixtures are incomplete');
  if (gaps < 3 || knowledge < 3 || mastery < 2 || masteryProjections < 2 || recommendations < 3) fail('Knowledge state/mastery/next-action fixtures are incomplete');
  if (opportunities < 4) fail('Technology discovery opportunities are incomplete');
  console.log(JSON.stringify({ status: 'OK', courses: courses.length, draftCourses: 1, publishedVersions: courses.reduce((sum: number, item: any) => sum + item.versions.filter((version: any) => version.status === 'PUBLISHED').length, 0), publishedFingerprints: courses.map((item: any) => ({ slug: item.slug, fingerprint: item.versions.find((version: any) => version.status === 'PUBLISHED')?.sourceFingerprint })), learners: users.filter((user: any) => user.role === 'STUDENT').length, creators: users.filter((user: any) => user.role === 'CREATOR').length, orders: orders.length, enrollments: enrollments.length, assessmentVersions: assessmentVersions.length, attempts: attempts.length, practicalReviews: practicalReviews.length, retrievalItems: retrieval.length, certificates: certificates.length, goalPlans: goalPlans.length, goalPackVersions: goalPackVersions.length, paths: paths.length, skillGaps: gaps, knowledgeStates: knowledge, masteryEvidence: mastery, masteryProjections, recommendations, technologyOpportunities: opportunities }, null, 2));
}

main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`); process.exitCode = 1; }).finally(async () => { await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect(), payment.$disconnect(), media.$disconnect(), notification.$disconnect()]); });
