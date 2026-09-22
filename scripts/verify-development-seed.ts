import { PrismaClient as AuthPrisma } from '../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../services/course-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../services/learning-service/src/generated/prisma/index.js';
import { PrismaClient as PaymentPrisma } from '../services/payment-service/src/generated/prisma/index.js';
import { PrismaClient as MediaPrisma } from '../services/media-service/src/generated/prisma/index.js';
import { PrismaClient as NotificationPrisma } from '../services/notification-service/src/generated/prisma/index.js';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
function env(service: string, key: string) {
  const actual = path.join(root, 'services', `${service}-service`, '.env');
  if (!fs.existsSync(actual)) return undefined;
  const line = fs.readFileSync(actual, 'utf8').split(/\r?\n/).find((value) => value.trim().startsWith(`${key}=`));
  return line?.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
}
function url(service: string) {
  const value = process.env[`DATABASE_URL_${service.toUpperCase()}`] || env(service, 'DIRECT_URL') || env(service, 'DATABASE_URL');
  if (!value) throw new Error(`Missing ${service} database URL`);
  return { datasources: { db: { url: value } } };
}

const auth = new AuthPrisma(url('auth')) as any;
const course = new CoursePrisma(url('course')) as any;
const learning = new LearningPrisma(url('learning')) as any;
const payment = new PaymentPrisma(url('payment')) as any;
const media = new MediaPrisma(url('media')) as any;
const notification = new NotificationPrisma(url('notification')) as any;
const fail = (message: string): never => { throw new Error(message); };

async function main() {
  const draft = await course.course.findUnique({ where: { slug: 'nexedu-canonical-draft' } });
  if (!draft || draft.status !== 'DRAFT') fail('Creator draft fixture is missing');
  const courses = await course.course.findMany({ where: { slug: { in: ['nexedu-demo-free-course', 'nexedu-javascript-foundations', 'nexedu-react-hooks', 'nexedu-typescript-modeling', 'nexedu-node-express-api', 'nexedu-fullstack-jwt', 'nexedu-postgresql-querying', 'nexedu-mysql-sql', 'nexedu-git-collaboration', 'nexedu-web-security'] } }, include: { versions: { orderBy: { versionNumber: 'desc' }, include: { sections: { include: { lessons: true } } } } } });
  if (courses.length !== 10) fail(`Expected 10 canonical courses, got ${courses.length}`);
  for (const item of courses) {
    const published = item.versions.filter((version: any) => version.status === 'PUBLISHED');
    if (published.length !== 1) fail(`${item.slug} must have exactly one published version`);
    const version = published[0];
    const lessons = version.sections.flatMap((section: any) => section.lessons);
    if (version.sections.length < 3 || lessons.length < 8) fail(`${item.slug} curriculum is too small`);
    if (!lessons.some((lesson: any) => lesson.type === 'VIDEO') || !lessons.some((lesson: any) => lesson.type === 'ARTICLE')) fail(`${item.slug} needs VIDEO and ARTICLE lessons`);
    if (lessons.some((lesson: any) => lesson.type === 'VIDEO' && !/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(lesson.videoUrl ?? ''))) fail(`${item.slug} contains a non-YouTube lesson URL`);
    const courseLessons = await course.lesson.findMany({ where: { chapter: { courseId: item.id }, sourceType: 'YOUTUBE' }, include: { transcripts: true } });
    if (courseLessons.some((lesson: any) => !lesson.transcripts.some((transcript: any) => transcript.status === 'READY' && transcript.reviewStatus === 'APPROVED'))) fail(`${item.slug} has an unapproved video transcript`);
  }
  const users = await auth.user.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  if (users.filter((user: any) => user.role === 'STUDENT').length < 12) fail('Learner fixtures are incomplete');
  if (users.filter((user: any) => user.role === 'INSTRUCTOR').length < 3) fail('Creator fixtures are incomplete');
  const orders = await payment.order.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  for (const status of ['PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED']) if (!orders.some((order: any) => order.status === status)) fail(`Missing order status ${status}`);
  const enrollments = await learning.enrollment.findMany({ where: { id: { startsWith: 'nexedu-canonical-' } } });
  if (enrollments.some((enrollment: any) => !enrollment.courseVersionId)) fail('Enrollment without pinned courseVersionId');
  const assessmentVersions = await learning.assessmentVersion.findMany({ where: { id: { startsWith: 'nexedu-canonical-' }, status: 'PUBLISHED' }, include: { items: true } });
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
  if ((await payment.outboxEvent.count({ where: { dedupeKey: 'nexedu-canonical-outbox-retry', status: 'FAILED' } })) !== 1) fail('Payment outbox recovery fixture is missing');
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
  console.log(JSON.stringify({ status: 'OK', courses: courses.length, draftCourses: 1, publishedVersions: courses.reduce((sum: number, item: any) => sum + item.versions.filter((version: any) => version.status === 'PUBLISHED').length, 0), publishedFingerprints: courses.map((item: any) => ({ slug: item.slug, fingerprint: item.versions.find((version: any) => version.status === 'PUBLISHED')?.sourceFingerprint })), learners: users.filter((user: any) => user.role === 'STUDENT').length, creators: users.filter((user: any) => user.role === 'INSTRUCTOR').length, orders: orders.length, enrollments: enrollments.length, assessmentVersions: assessmentVersions.length, attempts: attempts.length, practicalReviews: practicalReviews.length, retrievalItems: retrieval.length, certificates: certificates.length, goalPlans: goalPlans.length, goalPackVersions: goalPackVersions.length, paths: paths.length, skillGaps: gaps, knowledgeStates: knowledge, masteryEvidence: mastery, masteryProjections, recommendations, technologyOpportunities: opportunities }, null, 2));
}

main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`); process.exitCode = 1; }).finally(async () => { await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect(), payment.$disconnect(), media.$disconnect(), notification.$disconnect()]); });
