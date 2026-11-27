import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { PrismaClient as PaymentPrisma } from '../../services/payment-service/src/generated/prisma/index.js';
import { PrismaClient as MediaPrisma } from '../../services/media-service/src/generated/prisma/index.js';
import { PrismaClient as NotificationPrisma } from '../../services/notification-service/src/generated/prisma/index.js';
import { CourseVersionService } from '../../services/catalog-service/src/modules/course/application/course-version.service.js';
import crypto from 'node:crypto';
import { CANONICAL_COURSES, type CatalogCourse } from './catalog.js';
import { buildCanonicalCompletionAssessmentItems, buildCanonicalOutcomeMappings, selectCourseCompletionAssessmentVersion } from './canonical-course-mapping.js';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities, synchronizeDevelopmentUser } from '../lib/development-identities.cjs';

loadDevelopmentIdentityEnv();
const reusableIdentities = resolveDevelopmentIdentities();
const PREFIX = 'nexedu-canonical';
const developmentTargets = resolveDevelopmentTargets();
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));
const DEMO_PASSWORD = process.env.NEXEDU_DEMO_PASSWORD || process.env.E2E_PASSWORD!;
const now = new Date('2026-09-22T09:00:00.000Z');
const day = (daysAgo: number, hours = 0) => new Date(now.getTime() - (daysAgo * 24 + hours) * 3600_000);

function databaseUrl(service: string): string {
  const target = targetByService.get(service);
  if (!target) throw new Error(`Missing verified development database target for ${service}-service`);
  return target.connectionString;
}

function client(service: string) {
  return { datasources: { db: { url: databaseUrl(service) } } };
}

const auth = new AuthPrisma(client('auth')) as any;
const course = new CoursePrisma(client('course')) as any;
const coursePublisher = new CourseVersionService(course as never);
const learning = new LearningPrisma(client('learning')) as any;
const payment = new PaymentPrisma(client('payment')) as any;
const media = new MediaPrisma(client('media')) as any;
const notification = new NotificationPrisma(client('notification')) as any;

const stableHash = (value: unknown) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const id = (name: string) => `${PREFIX}-${name}`;
const uuid = (name: string) => {
  const namespace = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex');
  const bytes = crypto.createHash('sha1').update(Buffer.concat([namespace, Buffer.from(`${PREFIX}:${name}`)])).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

async function upsertUser(input: { key: string; email: string; name: string; username: string | null; role: string; status?: string }) {
  const reusable = reusableIdentities.find((identity) => identity.id === id(input.key));
  return synchronizeDevelopmentUser(auth, {
    ...input,
    id: id(input.key),
    email: reusable?.email ?? input.email,
    name: reusable?.name ?? input.name,
    username: reusable ? reusable.username : input.username,
    avatar: reusable ? reusable.avatar : null,
  }, reusable?.password ?? DEMO_PASSWORD);
}

async function seedUsers() {
  const admin = await upsertUser({ key: 'admin', email: 'admin1@example.invalid', name: 'Nguyễn Thanh Bình', username: null, role: 'ADMIN' });
  const creators = await Promise.all([
    upsertUser({ key: 'creator', email: 'creator@nexedu.test', name: 'Trần Hoàng Nam', username: 'nexedu_creator', role: 'CREATOR' }),
    upsertUser({ key: 'creator-frontend', email: 'frontend.creator@nexedu.test', name: 'Nguyễn Minh Khôi', username: 'nexedu_frontend_creator', role: 'CREATOR' }),
    upsertUser({ key: 'creator-data', email: 'data.creator@nexedu.test', name: 'Trần Bảo An', username: 'nexedu_data_creator', role: 'CREATOR' }),
  ]);
  const learners = await Promise.all([
    upsertUser({ key: 'student-free', email: 'learner@nexedu.test', name: 'Nguyễn Minh Anh', username: 'nexedu_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-paid', email: 'paid.learner@nexedu.test', name: 'Võ Thảo Vy', username: 'nexedu_paid_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-refunded', email: 'refunded.learner@nexedu.test', name: 'Đặng Quốc Bảo', username: 'nexedu_refunded_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-new', email: 'new.learner@nexedu.test', name: 'Lê Thu Hà', username: 'nexedu_new_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-retry', email: 'retry.learner@nexedu.test', name: 'Phạm Anh Khoa', username: 'nexedu_retry_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-review', email: 'review.learner@nexedu.test', name: 'Đỗ Ngọc Mai', username: 'nexedu_review_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-goal', email: 'goal.learner@nexedu.test', name: 'Vũ Hải Nam', username: 'nexedu_goal_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-practice', email: 'practice.learner@nexedu.test', name: 'Hoàng Mỹ Linh', username: 'nexedu_practice_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-cert', email: 'cert.learner@nexedu.test', name: 'Ngô Gia An', username: 'nexedu_cert_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-analytics', email: 'analytics.learner@nexedu.test', name: 'Bùi Khánh An', username: 'nexedu_analytics_learner', role: 'STUDENT' }),
    upsertUser({ key: 'student-banned', email: 'banned.learner@nexedu.test', name: 'Tài khoản bị khóa (Demo)', username: 'nexedu_banned_learner', role: 'STUDENT', status: 'BANNED' }),
    upsertUser({ key: 'student-suspended', email: 'suspended.learner@nexedu.test', name: 'Tài khoản tạm ngưng (Demo)', username: 'nexedu_suspended_learner', role: 'STUDENT', status: 'SUSPENDED' }),
  ]);
  for (const [index, creator] of creators.entries()) {
    await course.instructorProfile.upsert({
      where: { instructorId: creator.id },
      update: { slug: `nexedu-${creator.username}`, displayName: creator.name, headline: 'Giảng viên chia sẻ kỹ năng lập trình NexEdu', bio: 'Giảng viên chia sẻ kiến thức lập trình thực chiến, thiết kế hệ thống và kiểm thử phần mềm.', avatar: null },
      create: { id: id(`instructor-profile-${index + 1}`), instructorId: creator.id, slug: `nexedu-${creator.username}`, displayName: creator.name, headline: 'Giảng viên chia sẻ kỹ năng lập trình NexEdu', bio: 'Giảng viên chia sẻ kiến thức lập trình thực chiến, thiết kế hệ thống và kiểm thử phần mềm.', avatar: null },
    });
  }
  await auth.instructorRequest.upsert({ where: { id: id('request-approved') }, update: { userId: creators[0].id, status: 'approved', reviewedBy: admin.id, reviewedAt: day(20) }, create: { id: id('request-approved'), userId: creators[0].id, fullName: creators[0].name, phone: '0900000001', email: creators[0].email, expertise: 'Kỹ thuật phần mềm Web', specialization: 'Frontend và Backend', experienceYears: 7, currentJob: 'Kỹ sư phần mềm chính', bio: 'Giảng viên hướng dẫn xây dựng ứng dụng web bền vững và kiểm thử tự động.', courseTitle: 'Kiến trúc Web hiện đại', courseCategory: 'Kỹ thuật phần mềm', courseDescription: 'Hồ sơ giảng viên đã được phê duyệt.', status: 'approved', reviewedBy: admin.id, reviewedAt: day(20) } });
  await auth.instructorRequest.upsert({ where: { id: id('request-pending') }, update: { userId: learners[3].id, status: 'pending', reviewedBy: null, reviewedAt: null, rejectionReason: null }, create: { id: id('request-pending'), userId: learners[3].id, fullName: learners[3].name, phone: '0900000002', email: learners[3].email, expertise: 'JavaScript', specialization: 'Phát triển Frontend', experienceYears: 3, currentJob: 'Lập trình viên Frontend', bio: 'Chia sẻ kinh nghiệm xây dựng giao diện React và tối ưu hiệu năng.', courseTitle: 'Thực hành JavaScript & DOM chuyên sâu', courseCategory: 'Frontend Web', courseDescription: 'Đề xuất khóa học thực hành JavaScript căn bản đến nâng cao.', status: 'pending' } });
  await auth.instructorRequest.upsert({ where: { id: id('request-rejected') }, update: { userId: learners[4].id, status: 'rejected', reviewedBy: admin.id, reviewedAt: day(8), rejectionReason: 'Cần bổ sung video giảng thử và đề cương chi tiết.' }, create: { id: id('request-rejected'), userId: learners[4].id, fullName: learners[4].name, phone: '0900000003', email: learners[4].email, expertise: 'Backend', specialization: 'Thiết kế API', experienceYears: 2, currentJob: 'Lập trình viên Backend', bio: 'Hướng dẫn thiết kế REST API và xử lý dữ liệu an toàn.', courseTitle: 'Thiết kế API cơ bản', courseCategory: 'Backend', courseDescription: 'Đề xuất khóa học nhập môn xây dựng API.', status: 'rejected', reviewedBy: admin.id, reviewedAt: day(8), rejectionReason: 'Cần bổ sung video giảng thử và đề cương chi tiết.' } });
  return { admin, creators, learners };
}

async function upsertCatalogCourse(definition: CatalogCourse, index: number, instructorId: string) {
  const categorySlug = `nexedu-${definition.category.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
  const existingCategory = await course.category.findFirst({
    where: { OR: [{ slug: categorySlug }, { name: definition.category }] },
  });
  const category = existingCategory
    ? await course.category.update({ where: { id: existingCategory.id }, data: { order: index + 1 } })
    : await course.category.create({ data: { id: id(`category-${index + 1}`), name: definition.category, slug: categorySlug, order: index + 1 } });
  const existing = await course.course.upsert({
    where: { slug: definition.slug },
    update: { title: definition.title, description: definition.description, thumbnail: definition.thumbnail, price: definition.price, level: definition.level, categoryId: category.id, instructorId, totalLessons: definition.sections.flatMap((section) => section.lessons).length, totalDuration: definition.sections.flatMap((section) => section.lessons).reduce((sum, lesson) => sum + lesson.duration, 0) },
    create: { id: uuid(`course-${index + 1}`), slug: definition.slug, title: definition.title, description: definition.description, thumbnail: definition.thumbnail, price: definition.price, level: definition.level, status: 'PUBLISHED', categoryId: category.id, instructorId, totalLessons: definition.sections.flatMap((section) => section.lessons).length, totalDuration: definition.sections.flatMap((section) => section.lessons).reduce((sum, lesson) => sum + lesson.duration, 0) },
  });
  const lessonRows: any[] = [];
  for (const [sectionIndex, section] of definition.sections.entries()) {
    const chapter = await course.chapter.upsert({ where: { id: id(`course-${index + 1}-chapter-${sectionIndex + 1}`) }, update: { title: section.title, order: sectionIndex + 1, isPublished: true, courseId: existing.id }, create: { id: id(`course-${index + 1}-chapter-${sectionIndex + 1}`), title: section.title, order: sectionIndex + 1, isPublished: true, courseId: existing.id } });
    for (const [lessonIndex, lesson] of section.lessons.entries()) {
      const row = await course.lesson.upsert({ where: { id: id(`course-${index + 1}-lesson-${lesson.key}`) }, update: { title: lesson.title, order: lessonIndex + 1, sourceType: lesson.type === 'VIDEO' ? 'YOUTUBE' : 'UPLOAD', videoUrl: lesson.videoUrl ?? null, content: lesson.content, duration: lesson.duration, isPublished: true, isFree: lesson.isFree ?? false, chapterId: chapter.id }, create: { id: id(`course-${index + 1}-lesson-${lesson.key}`), title: lesson.title, order: lessonIndex + 1, sourceType: lesson.type === 'VIDEO' ? 'YOUTUBE' : 'UPLOAD', videoUrl: lesson.videoUrl ?? null, content: lesson.content, duration: lesson.duration, isPublished: true, isFree: lesson.isFree ?? false, chapterId: chapter.id } });
      lessonRows.push({ ...lesson, row });
      if (lesson.type === 'VIDEO') {
        const transcriptId = id(`transcript-${lesson.key}`);
        await course.lessonTranscript.upsert({ where: { id: transcriptId }, update: { lessonId: row.id, sourceType: 'SUBTITLE_UPLOAD', contentKind: 'VERBATIM_TRANSCRIPT', provider: 'youtube_public_caption', language: 'vi', status: 'READY', reviewStatus: 'APPROVED', reviewedBy: instructorId, reviewedAt: day(2), fullText: `Bản transcript đã được review cho bài ${lesson.title}. Nội dung tập trung vào ${lesson.content}`, durationSec: lesson.duration, confidence: 0.94, videoHash: stableHash(lesson.videoUrl), contentHash: stableHash(lesson.content), generatedAt: day(3) }, create: { id: transcriptId, lessonId: row.id, sourceType: 'SUBTITLE_UPLOAD', contentKind: 'VERBATIM_TRANSCRIPT', provider: 'youtube_public_caption', language: 'vi', status: 'READY', reviewStatus: 'APPROVED', reviewedBy: instructorId, reviewedAt: day(2), fullText: `Bản transcript đã được review cho bài ${lesson.title}. Nội dung tập trung vào ${lesson.content}`, durationSec: lesson.duration, confidence: 0.94, videoHash: stableHash(lesson.videoUrl), contentHash: stableHash(lesson.content), generatedAt: day(3) } });
        await course.transcriptJob.upsert({ where: { id: id(`transcript-job-${lesson.key}`) }, update: { lessonId: row.id, sourceType: 'YOUTUBE', sourceUrl: lesson.videoUrl, provider: 'youtube_public_caption', status: 'COMPLETED', attempts: 1, completedAt: day(3) }, create: { id: id(`transcript-job-${lesson.key}`), lessonId: row.id, sourceType: 'YOUTUBE', sourceUrl: lesson.videoUrl, provider: 'youtube_public_caption', status: 'COMPLETED', attempts: 1, completedAt: day(3) } });
      }
    }
  }
  return { ...existing, lessonRows };
}

async function upsertPublishedVersion(definition: CatalogCourse, courseRow: any, index: number, assessmentVersions: Array<{ id: string; purpose: string }>) {
  const completionAssessment = selectCourseCompletionAssessmentVersion(assessmentVersions);
  const outcomeMappings = buildCanonicalOutcomeMappings({
    course: definition,
    stableLessonKey: (catalogLessonKey) => `lesson:${id('course-' + (index + 1) + '-lesson-' + catalogLessonKey)}`,
    assessmentVersionId: completionAssessment.id,
  });
  const mediaMinutes = Math.ceil(definition.sections.flatMap((section) => section.lessons).filter((lesson) => lesson.type === 'VIDEO').reduce((sum, lesson) => sum + lesson.duration, 0) / 60);
  const workload = `Media duration từ lesson video: ${mediaMinutes} phút; guided learning và optional practice chưa được ước tính.`;
  const completionSummary = 'Hoàn thành lessons bắt buộc và đạt assessment course-completion theo policy của version.';
  const accessibilitySummary = 'Video có transcript; bài đọc có cấu trúc heading.';

  // Use same publisher/readiness boundary as instructor publish. Learning owns
  // assessment readiness; Course owns snapshot creation and serving-version swap.
  return coursePublisher.publish(courseRow.id, {
    promise: {
      outcomes: definition.outcomes,
      targetLearners: definition.targetAudience,
      prerequisites: definition.requirements,
      workload,
      language: 'vi',
      completionSummary,
      accessibilitySummary,
    },
    requiredAssessmentKeys: [completionAssessment.id],
    minPassScore: 70,
    outcomeMappings,
    traceId: `${PREFIX}:publisher:${definition.slug}`,
    definitionQuality: 'NATIVE_V2',
  });
}

async function seedAssessments(definition: CatalogCourse, courseId: string, index: number, creatorId: string) {
  const completionItems = buildCanonicalCompletionAssessmentItems(definition);
  const versions: any[] = [];
  for (let assessmentIndex = 1; assessmentIndex <= 2; assessmentIndex += 1) {
    const assessmentId = id(`course-${index + 1}-assessment-${assessmentIndex}`);
    const assessment = await learning.assessment.upsert({ where: { id: assessmentId }, update: { courseId, scope: assessmentIndex === 2 ? 'FINAL_COURSE' : 'LESSON', lessonId: null }, create: { id: assessmentId, courseId, scope: assessmentIndex === 2 ? 'FINAL_COURSE' : 'LESSON', lessonId: null } });
    const versionId = id(`course-${index + 1}-assessment-${assessmentIndex}-v1`);
    const version = await learning.assessmentVersion.upsert({ where: { id: versionId }, update: { assessmentId: assessment.id, versionNumber: 1, status: 'PUBLISHED', purpose: assessmentIndex === 2 ? 'COURSE_COMPLETION' : 'KNOWLEDGE_CHECK', title: `${definition.title} — ${assessmentIndex === 2 ? 'Tổng kết' : 'Kiểm tra nền tảng'}`, description: `Assessment có deterministic grading cho ${definition.title}.`, passScore: 70, attemptLimit: 3, definitionVersion: `${PREFIX}-assessment-v1`, sourceReferences: [definition.source] }, create: { id: versionId, assessmentId: assessment.id, versionNumber: 1, status: 'PUBLISHED', purpose: assessmentIndex === 2 ? 'COURSE_COMPLETION' : 'KNOWLEDGE_CHECK', title: `${definition.title} — ${assessmentIndex === 2 ? 'Tổng kết' : 'Kiểm tra nền tảng'}`, description: `Assessment có deterministic grading cho ${definition.title}.`, passScore: 70, attemptLimit: 3, definitionVersion: `${PREFIX}-assessment-v1`, sourceReferences: [definition.source] } });
    const topics = definition.sections.flatMap((section) => section.lessons).slice((assessmentIndex - 1) * 4, assessmentIndex * 4);
    const itemCount = assessmentIndex === 2 ? completionItems.length : 4;
    for (let itemIndex = 0; itemIndex < itemCount; itemIndex += 1) {
      const item = topics[itemIndex] ?? definition.sections[0].lessons[0];
      const authored = assessmentIndex === 2 ? completionItems[itemIndex] : null;
      const itemKey = `Q${itemIndex + 1}`;
      await learning.assessmentItemVersion.upsert({
        where: { assessmentVersionId_itemKey: { assessmentVersionId: version.id, itemKey } },
        update: {
          order: itemIndex + 1,
          prompt: authored?.prompt ?? `Trong chủ đề “${item.title}”, lựa chọn nào phản ánh thực hành đúng?`,
          choices: authored?.choices ?? [{ key: 'A', text: 'Kiểm tra invariant và ghi lại evidence' }, { key: 'B', text: 'Bỏ qua lỗi để hoàn thành nhanh' }, { key: 'C', text: 'Dùng dữ liệu không liên quan' }],
          correctKey: authored?.correctKey ?? 'A',
          rationale: authored ? `${authored.criterion} ${authored.rationale}` : 'NexEdu ưu tiên hành vi có thể kiểm chứng.',
          points: 25,
        },
        create: {
          id: id(`course-${index + 1}-assessment-${assessmentIndex}-q${itemIndex + 1}`),
          assessmentVersionId: version.id,
          itemKey,
          order: itemIndex + 1,
          prompt: authored?.prompt ?? `Trong chủ đề “${item.title}”, lựa chọn nào phản ánh thực hành đúng?`,
          choices: authored?.choices ?? [{ key: 'A', text: 'Kiểm tra invariant và ghi lại evidence' }, { key: 'B', text: 'Bỏ qua lỗi để hoàn thành nhanh' }, { key: 'C', text: 'Dùng dữ liệu không liên quan' }],
          correctKey: authored?.correctKey ?? 'A',
          rationale: authored ? `${authored.criterion} ${authored.rationale}` : 'NexEdu ưu tiên hành vi có thể kiểm chứng.',
          points: 25,
        },
      });
    }
    versions.push(version);
  }
  const practical = await learning.practicalTask.upsert({ where: { id: id(`course-${index + 1}-practical`) }, update: { courseId, title: `Dự án thực hành: ${definition.title}`, brief: `Tạo một artifact nhỏ áp dụng ${definition.outcomes[0]}. Nộp mô tả input, quyết định thiết kế, output và checklist tự kiểm tra.`, skillKeys: [`nexedu.course.${definition.slug}`], rubric: [{ key: 'correctness', label: 'Đúng mục tiêu', skillKey: `nexedu.course.${definition.slug}`, weight: 50, description: 'Artifact chạy được và bám mục tiêu khóa học.' }, { key: 'evidence', label: 'Evidence rõ ràng', skillKey: `nexedu.course.${definition.slug}`, weight: 50, description: 'Có test, ảnh chụp hoặc log giải thích kết quả.' }], evidenceMapping: ['PRACTICAL_REVIEW'], definitionVersion: `${PREFIX}-practical-v1`, rubricVersion: `${PREFIX}-rubric-v1`, estimatedMinutes: 45, status: 'PUBLISHED', createdBy: creatorId }, create: { id: id(`course-${index + 1}-practical`), courseId, title: `Dự án thực hành: ${definition.title}`, brief: `Tạo một artifact nhỏ áp dụng ${definition.outcomes[0]}. Nộp mô tả input, quyết định thiết kế, output và checklist tự kiểm tra.`, skillKeys: [`nexedu.course.${definition.slug}`], rubric: [{ key: 'correctness', label: 'Đúng mục tiêu', skillKey: `nexedu.course.${definition.slug}`, weight: 50, description: 'Artifact chạy được và bám mục tiêu khóa học.' }, { key: 'evidence', label: 'Evidence rõ ràng', skillKey: `nexedu.course.${definition.slug}`, weight: 50, description: 'Có test, ảnh chụp hoặc log giải thích kết quả.' }], evidenceMapping: ['PRACTICAL_REVIEW'], definitionVersion: `${PREFIX}-practical-v1`, rubricVersion: `${PREFIX}-rubric-v1`, estimatedMinutes: 45, status: 'PUBLISHED', createdBy: creatorId } });
  const retrievalIds: string[] = [];
  for (const [retrievalIndex, purpose] of ['PERSONAL', 'TRAINING', 'DELAYED_RECALL'].entries()) {
    const retrieval = await learning.retrievalDefinition.upsert({ where: { key_version: { key: id(`course-${index + 1}-retrieval-${retrievalIndex + 1}`), version: 'v1' } }, update: { goalId: 'FOUNDATION', claimKey: `${definition.slug}.claim-${retrievalIndex + 1}`, skillKey: `nexedu.course.${definition.slug}`, prompt: `Hãy giải thích ngắn gọn: ${definition.outcomes[retrievalIndex % definition.outcomes.length]}`, expectedAnswer: definition.outcomes[retrievalIndex % definition.outcomes.length], purpose, status: 'PUBLISHED', createdBy: creatorId, sourceId: practical.id }, create: { id: id(`course-${index + 1}-retrieval-${retrievalIndex + 1}`), key: id(`course-${index + 1}-retrieval-${retrievalIndex + 1}`), version: 'v1', goalId: 'FOUNDATION', claimKey: `${definition.slug}.claim-${retrievalIndex + 1}`, skillKey: `nexedu.course.${definition.slug}`, prompt: `Hãy giải thích ngắn gọn: ${definition.outcomes[retrievalIndex % definition.outcomes.length]}`, expectedAnswer: definition.outcomes[retrievalIndex % definition.outcomes.length], purpose, status: 'PUBLISHED', createdBy: creatorId, sourceId: practical.id } });
    retrievalIds.push(retrieval.id);
  }
  return { versions, practical, retrievalIds };
}

async function upsertOrder(input: { key: string; userId: string; courseId: string; courseVersionId: string; instructorId: string; courseTitle: string; amount: number; status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED'; createdAt: Date; paidAt?: Date | null }) {
  const paymentCode = `${PREFIX.toUpperCase()}-${input.key}`;
  const orderId = uuid(`order-${input.key}`);
  const order = await payment.order.upsert({ where: { id: orderId }, update: { userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId, instructorId: input.instructorId, courseTitle: input.courseTitle, amount: input.amount, paymentMethod: 'SEPAY', paymentCode, status: input.status, paidAt: input.paidAt ?? null, expiresAt: input.status === 'PENDING' ? new Date(now.getTime() + 900_000) : null, failureReason: input.status === 'FAILED' ? 'DEVELOPMENT_PROVIDER_TIMEOUT' : null, traceId: `${PREFIX}:order:${input.key}` }, create: { id: orderId, userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId, instructorId: input.instructorId, courseTitle: input.courseTitle, amount: input.amount, currency: 'VND', status: input.status, paymentMethod: 'SEPAY', paymentCode, paymentQrUrl: input.status === 'PENDING' ? `https://vietqr.app/img?des=${paymentCode}` : null, paidAt: input.paidAt ?? null, expiresAt: input.status === 'PENDING' ? new Date(now.getTime() + 900_000) : null, failureReason: input.status === 'FAILED' ? 'DEVELOPMENT_PROVIDER_TIMEOUT' : null, traceId: `${PREFIX}:order:${input.key}`, createdAt: input.createdAt } });
  const events = [{ version: 1, type: 'ORDER_CREATED' }, { version: 2, type: input.status === 'PENDING' ? 'PAYMENT_INSTRUCTIONS_GENERATED' : input.status === 'COMPLETED' ? 'ORDER_COMPLETED' : input.status === 'REFUNDED' ? 'ORDER_REFUNDED' : input.status === 'FAILED' ? 'ORDER_FAILED' : 'ORDER_EXPIRED' }];
  for (const event of events) await payment.orderEvent.upsert({ where: { orderId_version: { orderId: order.id, version: event.version } }, update: { eventType: event.type, payload: { orderId: order.id, status: input.status, source: PREFIX }, metadata: { fixture: true }, occurredAt: input.createdAt }, create: { orderId: order.id, eventType: event.type, version: event.version, payload: { orderId: order.id, status: input.status, source: PREFIX }, metadata: { fixture: true }, occurredAt: input.createdAt } });
  if (input.status === 'COMPLETED') await payment.instructorEarning.upsert({ where: { orderId: order.id }, update: { instructorId: input.instructorId, courseId: input.courseId, grossAmount: input.amount, platformFee: input.amount * 0.3, netAmount: input.amount * 0.7, revenueSharePct: 0.7, platformFeePct: 0.3, status: 'AVAILABLE' }, create: { id: id(`earning-${input.key}`), orderId: order.id, instructorId: input.instructorId, courseId: input.courseId, grossAmount: input.amount, platformFee: input.amount * 0.3, netAmount: input.amount * 0.7, revenueSharePct: 0.7, platformFeePct: 0.3, status: 'AVAILABLE' } });
  return order;
}

async function upsertEnrollment(input: { key: string; userId: string; courseId: string; courseVersionId: string; orderId: string; enrolledAt: Date; revokedAt?: Date | null }) {
  return learning.enrollment.upsert({ where: { userId_courseId: { userId: input.userId, courseId: input.courseId } }, update: { courseVersionId: input.courseVersionId, orderId: input.orderId, enrolledAt: input.enrolledAt, revokedAt: input.revokedAt ?? null, revocationReason: input.revokedAt ? 'DEVELOPMENT_REFUND_SCENARIO' : null }, create: { id: uuid(input.key), userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId, orderId: input.orderId, enrolledAt: input.enrolledAt, revokedAt: input.revokedAt ?? null, revocationReason: input.revokedAt ? 'DEVELOPMENT_REFUND_SCENARIO' : null } });
}

async function seedLearningFixtures(courseRows: any[], versions: any[], assessments: any[], practicals: any[], retrievalIds: string[], learners: any[], admin: any, completedOrderId: string, refundedOrderId: string) {
  const freeEnrollment = await upsertEnrollment({ key: 'enrollment-free', userId: learners[0].id, courseId: courseRows[0].id, courseVersionId: versions[0].id, orderId: `FREE-${id('html-css')}`, enrolledAt: day(14) });
  const completedFreeEnrollment = await upsertEnrollment({ key: 'enrollment-free-completed', userId: learners[1].id, courseId: courseRows[0].id, courseVersionId: versions[0].id, orderId: `FREE-${id('html-css-cert')}`, enrolledAt: day(16) });
  const completedEnrollment = await upsertEnrollment({ key: 'enrollment-completed', userId: learners[1].id, courseId: courseRows[4].id, courseVersionId: versions[4].id, orderId: completedOrderId, enrolledAt: day(25) });
  await upsertEnrollment({ key: 'enrollment-revoked', userId: learners[2].id, courseId: courseRows[5].id, courseVersionId: versions[5].id, orderId: refundedOrderId, enrolledAt: day(20), revokedAt: day(8) });
  await upsertEnrollment({ key: 'enrollment-retry', userId: learners[4].id, courseId: courseRows[1].id, courseVersionId: versions[1].id, orderId: `FREE-${id('javascript')}`, enrolledAt: day(6) });
  const firstVersionLesson = versions[0].sections.flatMap((section: any) => section.lessons)[0];
  await learning.lessonProgress.upsert({ where: { userId_lessonId: { userId: learners[0].id, lessonId: id('course-1-lesson-html-css-overview') } }, update: { courseId: courseRows[0].id, enrollmentId: freeEnrollment.id, isCompleted: false, lastWatched: 420 }, create: { id: id('progress-free'), userId: learners[0].id, lessonId: id('course-1-lesson-html-css-overview'), courseId: courseRows[0].id, enrollmentId: freeEnrollment.id, isCompleted: false, lastWatched: 420 } });
  await learning.lessonResumeState.upsert({ where: { enrollmentId_lessonVersionId: { enrollmentId: freeEnrollment.id, lessonVersionId: firstVersionLesson.id } }, update: { stableLessonKey: firstVersionLesson.stableLessonKey, positionSec: 420, revision: 2 }, create: { id: id(`resume-free-${firstVersionLesson.id}`), enrollmentId: freeEnrollment.id, lessonVersionId: firstVersionLesson.id, stableLessonKey: firstVersionLesson.stableLessonKey, positionSec: 420, revision: 2 } });
  const completedLesson = versions[4].sections.flatMap((section: any) => section.lessons)[0];
  await learning.lessonCompletionEvidence.upsert({ where: { enrollmentId_lessonVersionId: { enrollmentId: completedEnrollment.id, lessonVersionId: completedLesson.id } }, update: { stableLessonKey: completedLesson.stableLessonKey, ruleType: 'WATCH_THRESHOLD', evidenceSnapshot: { thresholdPercent: 90, fixture: true }, evidenceHash: stableHash({ fixture: true, course: courseRows[4].id }) }, create: { id: id(`lesson-evidence-completed-${completedLesson.id}`), enrollmentId: completedEnrollment.id, lessonVersionId: completedLesson.id, stableLessonKey: completedLesson.stableLessonKey, ruleType: 'WATCH_THRESHOLD', evidenceSnapshot: { thresholdPercent: 90, fixture: true }, evidenceHash: stableHash({ fixture: true, course: courseRows[4].id }) } });
  const completedAssessment = assessments[4].versions[1];
  const completedItemCount = CANONICAL_COURSES[4].outcomes.length;
  const completedPoints = completedItemCount * 25;
  const completedItemResults = Array.from({ length: completedItemCount }, (_, index) => ({ itemKey: `Q${index + 1}`, isCorrect: true }));
  const completedAttempt = await learning.assessmentAttempt.upsert({ where: { enrollmentId_assessmentVersionId_attemptNumber: { enrollmentId: completedEnrollment.id, assessmentVersionId: completedAssessment.id, attemptNumber: 1 } }, update: { status: 'GRADED', scoreEarned: completedPoints, totalPoints: completedPoints, percentage: 100, isPassed: true, startedAt: day(21), submittedAt: day(20) }, create: { id: id('attempt-completed'), enrollmentId: completedEnrollment.id, assessmentVersionId: completedAssessment.id, attemptNumber: 1, status: 'GRADED', scoreEarned: completedPoints, totalPoints: completedPoints, percentage: 100, isPassed: true, startedAt: day(21), submittedAt: day(20) } });
  for (let index = 1; index <= completedItemCount; index += 1) await learning.attemptAnswer.upsert({ where: { attemptId_itemKey: { attemptId: completedAttempt.id, itemKey: `Q${index}` } }, update: { selectedKey: CANONICAL_COURSES[4].completionChecks[CANONICAL_COURSES[4].outcomes[index - 1]!].correctKey, revision: 1 }, create: { id: id(`answer-completed-${index}`), attemptId: completedAttempt.id, itemKey: `Q${index}`, selectedKey: CANONICAL_COURSES[4].completionChecks[CANONICAL_COURSES[4].outcomes[index - 1]!].correctKey } });
  await learning.gradingDecision.upsert({ where: { id: id('grading-completed') }, update: { attemptId: completedAttempt.id, totalPoints: completedPoints, scoreEarned: completedPoints, percentage: 100, isPassed: true, itemResults: { fixture: true, allCorrect: true } }, create: { id: id('grading-completed'), attemptId: completedAttempt.id, totalPoints: completedPoints, scoreEarned: completedPoints, percentage: 100, isPassed: true, itemResults: { fixture: true, allCorrect: true } } });
  await learning.objectiveAssessmentEvidence.upsert({ where: { gradingDecisionId: id('grading-completed') }, update: { userId: learners[1].id, attemptId: completedAttempt.id, assessmentVersionId: completedAssessment.id, purpose: 'COURSE_COMPLETION', status: 'ACTIVE', conceptKeys: ['nexedu.node-express-api'], skillKeys: ['nexedu.course.nexedu-node-express-api'], definitionVersion: `${PREFIX}-assessment-v1`, scoreEarned: completedPoints, totalPoints: completedPoints, percentage: 100, isPassed: true, provenance: { claimKeys: ['nexedu.node-express-api.api-boundary'], itemResults: completedItemResults } }, create: { id: id('objective-evidence-completed'), userId: learners[1].id, attemptId: completedAttempt.id, assessmentVersionId: completedAssessment.id, gradingDecisionId: id('grading-completed'), purpose: 'COURSE_COMPLETION', status: 'ACTIVE', conceptKeys: ['nexedu.node-express-api'], skillKeys: ['nexedu.course.nexedu-node-express-api'], definitionVersion: `${PREFIX}-assessment-v1`, scoreEarned: completedPoints, totalPoints: completedPoints, percentage: 100, isPassed: true, provenance: { claimKeys: ['nexedu.node-express-api.api-boundary'], itemResults: completedItemResults } } });
  const failedAttempt = await learning.assessmentAttempt.upsert({ where: { enrollmentId_assessmentVersionId_attemptNumber: { enrollmentId: freeEnrollment.id, assessmentVersionId: assessments[0].versions[0].id, attemptNumber: 1 } }, update: { status: 'GRADED', scoreEarned: 25, totalPoints: 100, percentage: 25, isPassed: false, startedAt: day(4), submittedAt: day(4, -1) }, create: { id: id('attempt-failed'), enrollmentId: freeEnrollment.id, assessmentVersionId: assessments[0].versions[0].id, attemptNumber: 1, status: 'GRADED', scoreEarned: 25, totalPoints: 100, percentage: 25, isPassed: false, startedAt: day(4), submittedAt: day(4, -1) } });
  const failedGrading = await learning.gradingDecision.upsert({ where: { id: id('grading-failed') }, update: { attemptId: failedAttempt.id, totalPoints: 100, scoreEarned: 25, percentage: 25, isPassed: false, itemResults: { fixture: true, allCorrect: false } }, create: { id: id('grading-failed'), attemptId: failedAttempt.id, totalPoints: 100, scoreEarned: 25, percentage: 25, isPassed: false, itemResults: { fixture: true, allCorrect: false } } });
  await learning.objectiveAssessmentEvidence.upsert({ where: { gradingDecisionId: failedGrading.id }, update: { userId: learners[0].id, attemptId: failedAttempt.id, assessmentVersionId: assessments[0].versions[0].id, purpose: 'KNOWLEDGE_CHECK', status: 'ACTIVE', conceptKeys: ['nexedu.html-css'], skillKeys: ['nexedu.course.nexedu-demo-free-course'], definitionVersion: `${PREFIX}-assessment-v1`, scoreEarned: 25, totalPoints: 100, percentage: 25, isPassed: false, provenance: { claimKeys: ['nexedu.html-css.layout'], itemResults: [{ itemKey: 'Q1', isCorrect: false }] } }, create: { id: id('objective-evidence-failed'), userId: learners[0].id, attemptId: failedAttempt.id, assessmentVersionId: assessments[0].versions[0].id, gradingDecisionId: failedGrading.id, purpose: 'KNOWLEDGE_CHECK', status: 'ACTIVE', conceptKeys: ['nexedu.html-css'], skillKeys: ['nexedu.course.nexedu-demo-free-course'], definitionVersion: `${PREFIX}-assessment-v1`, scoreEarned: 25, totalPoints: 100, percentage: 25, isPassed: false, provenance: { claimKeys: ['nexedu.html-css.layout'], itemResults: [{ itemKey: 'Q1', isCorrect: false }] } } });
  await learning.assessmentAttempt.upsert({ where: { enrollmentId_assessmentVersionId_attemptNumber: { enrollmentId: freeEnrollment.id, assessmentVersionId: assessments[0].versions[0].id, attemptNumber: 2 } }, update: { status: 'IN_PROGRESS', startedAt: day(2), scoreEarned: null, totalPoints: null, percentage: null, isPassed: null, submittedAt: null }, create: { id: id('attempt-retry'), enrollmentId: freeEnrollment.id, assessmentVersionId: assessments[0].versions[0].id, attemptNumber: 2, status: 'IN_PROGRESS', startedAt: day(2) } });
  const decision = await learning.completionDecision.upsert({ where: { decisionFingerprint: id('completion-paid') }, update: { enrollmentId: completedEnrollment.id, courseId: courseRows[4].id, courseVersionId: versions[4].id, outcome: 'COMPLETED', policySnapshot: { fixture: true, requiredAssessment: completedAssessment.id }, evidenceSummary: { lesson: 'PASS', assessment: 'PASS', practical: 'PASS' }, missingRequirements: [], evaluatedAt: day(18) }, create: { id: uuid('completion-paid'), enrollmentId: completedEnrollment.id, courseId: courseRows[4].id, courseVersionId: versions[4].id, outcome: 'COMPLETED', decisionFingerprint: id('completion-paid'), policySnapshot: { fixture: true, requiredAssessment: completedAssessment.id }, evidenceSummary: { lesson: 'PASS', assessment: 'PASS', practical: 'PASS' }, missingRequirements: [], evaluatedAt: day(18) } });
  await learning.certificate.upsert({ where: { id: id('certificate-paid') }, update: { userId: learners[1].id, courseId: courseRows[4].id, courseVersionId: versions[4].id, enrollmentId: completedEnrollment.id, completionDecisionId: decision.id, recipientName: learners[1].name, courseTitle: courseRows[4].title, status: 'ISSUED' }, create: { id: id('certificate-paid'), certificateNumber: 'NEXEDU-CANONICAL-0001', userId: learners[1].id, courseId: courseRows[4].id, courseVersionId: versions[4].id, enrollmentId: completedEnrollment.id, completionDecisionId: decision.id, status: 'ISSUED', recipientName: learners[1].name, courseTitle: courseRows[4].title, issuedAt: day(17), completedAt: day(17) } });
  const secondDecision = await learning.completionDecision.upsert({ where: { decisionFingerprint: id('completion-cert') }, update: { enrollmentId: completedFreeEnrollment.id, courseId: courseRows[0].id, courseVersionId: versions[0].id, outcome: 'COMPLETED', policySnapshot: { fixture: true }, evidenceSummary: { lesson: 'PASS' }, missingRequirements: [], evaluatedAt: day(10) }, create: { id: uuid('completion-cert'), enrollmentId: completedFreeEnrollment.id, courseId: courseRows[0].id, courseVersionId: versions[0].id, outcome: 'COMPLETED', decisionFingerprint: id('completion-cert'), policySnapshot: { fixture: true }, evidenceSummary: { lesson: 'PASS' }, missingRequirements: [], evaluatedAt: day(10) } });
  await learning.certificate.upsert({ where: { id: id('certificate-free') }, update: { userId: learners[1].id, courseId: courseRows[0].id, courseVersionId: versions[0].id, enrollmentId: completedFreeEnrollment.id, completionDecisionId: secondDecision.id, recipientName: learners[1].name, courseTitle: courseRows[0].title, status: 'ISSUED' }, create: { id: id('certificate-free'), certificateNumber: 'NEXEDU-CANONICAL-0002', userId: learners[1].id, courseId: courseRows[0].id, courseVersionId: versions[0].id, enrollmentId: completedFreeEnrollment.id, completionDecisionId: secondDecision.id, status: 'ISSUED', recipientName: learners[1].name, courseTitle: courseRows[0].title, issuedAt: day(9), completedAt: day(9) } });
  const submission = await learning.practicalSubmission.upsert({ where: { submissionIdempotencyKey: id('submission-paid') }, update: { taskId: practicals[4].id, userId: learners[1].id, status: 'REVIEWED', score: 92, reviewerId: admin.id, reviewNotes: 'Có test và giải thích trade-off.', reviewedAt: day(19) }, create: { id: id('submission-paid'), taskId: practicals[4].id, userId: learners[1].id, attemptNumber: 1, textContent: 'Artifact fullstack có test boundary và log trace.', taskDefinitionVersion: `${PREFIX}-practical-v1`, rubricVersion: `${PREFIX}-rubric-v1`, skillKeysSnapshot: [`nexedu.course.${CANONICAL_COURSES[4].slug}`], rubricSnapshot: practicals[4].rubric, status: 'REVIEWED', score: 92, reviewerId: admin.id, reviewNotes: 'Có test và giải thích trade-off.', reviewedAt: day(19), submissionIdempotencyKey: id('submission-paid') } });
  await learning.practicalReview.upsert({ where: { submissionId_reviewerId_reviewVersion: { submissionId: submission.id, reviewerId: admin.id, reviewVersion: 1 } }, update: { status: 'ACTIVE', score: 92, reviewNotes: 'Đạt rubric.', rubricResult: { correctness: 46, evidence: 46 }, reviewedAt: day(19) }, create: { id: id('review-paid'), submissionId: submission.id, reviewerId: admin.id, reviewVersion: 1, status: 'ACTIVE', score: 92, reviewNotes: 'Đạt rubric.', rubricResult: { correctness: 46, evidence: 46 }, reviewedAt: day(19) } });
  await learning.practicalSubmission.upsert({ where: { submissionIdempotencyKey: id('submission-revision') }, update: { taskId: practicals[1].id, userId: learners[5].id, status: 'NEEDS_REVISION', score: 45, reviewerId: admin.id, reviewNotes: 'Thiếu test failure path.', reviewedAt: day(2) }, create: { id: id('submission-revision'), taskId: practicals[1].id, userId: learners[5].id, attemptNumber: 1, textContent: 'Bản nộp đầu tiên cần bổ sung evidence.', taskDefinitionVersion: `${PREFIX}-practical-v1`, rubricVersion: `${PREFIX}-rubric-v1`, skillKeysSnapshot: [`nexedu.course.${CANONICAL_COURSES[1].slug}`], rubricSnapshot: practicals[1].rubric, status: 'NEEDS_REVISION', score: 45, reviewerId: admin.id, reviewNotes: 'Thiếu test failure path.', reviewedAt: day(2), submissionIdempotencyKey: id('submission-revision') } });
  for (const [index, retrievalId] of retrievalIds.slice(0, 4).entries()) {
    const item = await learning.spacedReviewItem.upsert({ where: { userId_sourceType_sourceId: { userId: learners[index].id, sourceType: 'RETRIEVAL_DEFINITION', sourceId: retrievalId } }, update: { purpose: index === 0 ? 'PERSONAL' : index === 1 ? 'TRAINING' : index === 2 ? 'DELAYED_RECALL' : 'OUTCOME', dueAt: index === 2 ? day(-1) : day(2), lastCorrect: index === 0 ? true : false, repetitions: index === 0 ? 2 : 0 }, create: { id: id(`review-item-${index + 1}`), userId: learners[index].id, skillKey: `nexedu.course.${CANONICAL_COURSES[index].slug}`, prompt: `Ôn tập retrieval cho ${CANONICAL_COURSES[index].title}`, expectedAnswer: CANONICAL_COURSES[index].outcomes[0], sourceType: 'RETRIEVAL_DEFINITION', sourceId: retrievalId, itemVersion: 'v1', schedulerVersion: 'fixed-v2', gradingPolicyVersion: 'deterministic-v1', purpose: index === 0 ? 'PERSONAL' : index === 1 ? 'TRAINING' : index === 2 ? 'DELAYED_RECALL' : 'OUTCOME', outcomeItem: index === 3, dueAt: index === 2 ? day(-1) : day(2), intervalDays: index === 0 ? 3 : 1, repetitions: index === 0 ? 2 : 0, lastCorrect: index === 0 ? true : false } });
    await learning.spacedReviewAttempt.upsert({ where: { id: id(`review-attempt-${index + 1}`) }, update: { itemId: item.id, userId: item.userId, purpose: item.purpose, isCorrect: index === 0, response: index === 0 ? 'Đã nêu đúng invariant và evidence.' : 'Cần ôn lại.', idempotencyKey: id(`review-attempt-${index + 1}`), reviewedAt: day(1) }, create: { id: id(`review-attempt-${index + 1}`), itemId: item.id, userId: item.userId, purpose: item.purpose, isCorrect: index === 0, response: index === 0 ? 'Đã nêu đúng invariant và evidence.' : 'Cần ôn lại.', idempotencyKey: id(`review-attempt-${index + 1}`), reviewedAt: day(1) } });
  }
  await learning.question.upsert({ where: { id: id('question-open') }, update: { courseId: courseRows[0].id, courseVersionId: versions[0].id, lessonId: id('course-1-lesson-html-css-overview'), enrollmentId: freeEnrollment.id, userId: learners[0].id, title: 'Làm sao resume video đúng version?', content: 'Tôi muốn hiểu position được pin theo LessonVersion như thế nào.', isAnswered: false, isHidden: false }, create: { id: id('question-open'), courseId: courseRows[0].id, courseVersionId: versions[0].id, lessonId: id('course-1-lesson-html-css-overview'), enrollmentId: freeEnrollment.id, userId: learners[0].id, title: 'Làm sao resume video đúng version?', content: 'Tôi muốn hiểu position được pin theo LessonVersion như thế nào.', isAnswered: false } });
  await learning.question.upsert({ where: { id: id('question-answered') }, update: { courseId: courseRows[4].id, courseVersionId: versions[4].id, lessonId: null, enrollmentId: completedEnrollment.id, userId: learners[1].id, title: 'Khi nào nên trả 422?', content: 'Câu hỏi về validation của REST API.', isAnswered: true, isHidden: false }, create: { id: id('question-answered'), courseId: courseRows[4].id, courseVersionId: versions[4].id, enrollmentId: completedEnrollment.id, userId: learners[1].id, title: 'Khi nào nên trả 422?', content: 'Câu hỏi về validation của REST API.', isAnswered: true } });
  await learning.answer.upsert({ where: { id: id('answer-answered') }, update: { questionId: id('question-answered'), enrollmentId: completedEnrollment.id, userId: admin.id, userRole: 'ADMIN', content: 'Dùng 422 khi payload hợp lệ về HTTP nhưng không đạt schema/domain validation.', isInstructor: true }, create: { id: id('answer-answered'), questionId: id('question-answered'), enrollmentId: completedEnrollment.id, userId: admin.id, userRole: 'ADMIN', content: 'Dùng 422 khi payload hợp lệ về HTTP nhưng không đạt schema/domain validation.', isInstructor: true } });
  await learning.learningJourneyEvent.createMany({ data: [{ userId: learners[0].id, eventType: 'ENROLLMENT_ACTIVATED', entityType: 'ENROLLMENT', entityId: freeEnrollment.id, dedupeKey: id('journey-free-enroll'), occurredAt: day(14), metadata: { fixture: true } }, { userId: learners[1].id, eventType: 'COURSE_COMPLETED', entityType: 'COMPLETION_DECISION', entityId: decision.id, dedupeKey: id('journey-completed'), occurredAt: day(17), metadata: { fixture: true } }, { userId: learners[4].id, eventType: 'PRACTICE_STARTED', entityType: 'ASSESSMENT_ATTEMPT', entityId: failedAttempt.id, dedupeKey: id('journey-retry'), occurredAt: day(3), metadata: { fixture: true } }] }).catch(() => undefined);
}

async function seedFoundationJourney(courseRows: any[], versions: any[], assessments: any[], practicals: any[], learners: any[], admin: any, creators: any[]) {
  const framework = await course.skillFramework.upsert({ where: { key: id('competency-framework') }, update: { name: 'NexEdu competency framework', description: 'Development-only competency vocabulary for goal, gap and mastery projections.', ownerId: admin.id }, create: { id: id('competency-framework'), key: id('competency-framework'), name: 'NexEdu competency framework', description: 'Development-only competency vocabulary for goal, gap and mastery projections.', ownerId: admin.id } });
  const frameworkVersion = await course.skillFrameworkVersion.upsert({ where: { frameworkId_version: { frameworkId: framework.id, version: 1 } }, update: { status: 'PUBLISHED', ownerId: admin.id, publishedAt: day(30) }, create: { id: id('competency-framework-v1'), frameworkId: framework.id, version: 1, status: 'PUBLISHED', ownerId: admin.id, publishedAt: day(30) } });
  const skills = [
    ['nexedu.web-foundations', 'Web foundations', 'HTML, CSS and browser fundamentals.'],
    ['nexedu.application-boundaries', 'Application boundaries', 'API, authentication and service boundary reasoning.'],
    ['nexedu.data-reasoning', 'Data reasoning', 'Relational modeling, query shape and safe migrations.'],
  ] as const;
  const skillRows: any[] = [];
  for (const [order, [key, name, description]] of skills.entries()) {
    const skill = await course.skillDefinition.upsert({ where: { frameworkVersionId_key: { frameworkVersionId: frameworkVersion.id, key } }, update: { name, description, order: order + 1 }, create: { id: id(`skill-${order + 1}`), frameworkVersionId: frameworkVersion.id, key, name, description, order: order + 1 } });
    skillRows.push(skill);
    for (const level of [0, 1, 2, 3, 4]) await course.skillLevelDescriptor.upsert({ where: { skillId_level: { skillId: skill.id, level } }, update: { label: ['Chưa quan sát', 'Nhận biết', 'Áp dụng có hướng dẫn', 'Áp dụng độc lập', 'Đánh giá và chuyển giao'][level], behavior: `Development descriptor level ${level} for ${name}.` }, create: { id: id(`skill-${order + 1}-level-${level}`), skillId: skill.id, level, label: ['Chưa quan sát', 'Nhận biết', 'Áp dụng có hướng dẫn', 'Áp dụng độc lập', 'Đánh giá và chuyển giao'][level], behavior: `Development descriptor level ${level} for ${name}.` } });
  }
  await course.skillAssociation.upsert({ where: { frameworkVersionId_fromSkillId_toSkillId_relationType: { frameworkVersionId: frameworkVersion.id, fromSkillId: skillRows[1].id, toSkillId: skillRows[0].id, relationType: 'REQUIRES' } }, update: {}, create: { id: id('skill-association-boundary'), frameworkVersionId: frameworkVersion.id, fromSkillId: skillRows[1].id, toSkillId: skillRows[0].id, relationType: 'REQUIRES' } });
  for (const [index, row] of courseRows.entries()) await course.courseSkillVersionMapping.upsert({ where: { courseId_skillDefinitionId_relationType: { courseId: row.id, skillDefinitionId: skillRows[index % skillRows.length].id, relationType: 'TEACHES' } }, update: { level: index % 2 ? 3 : 2, evidenceTypes: ['LESSON', 'ASSESSMENT', 'PRACTICAL_REVIEW'] }, create: { id: id(`course-skill-map-${index + 1}`), courseId: row.id, skillDefinitionId: skillRows[index % skillRows.length].id, relationType: 'TEACHES', level: index % 2 ? 3 : 2, evidenceTypes: ['LESSON', 'ASSESSMENT', 'PRACTICAL_REVIEW'] } });

  const journeyDefs = [
    { goalId: 'FOUNDATION', key: 'foundation', title: 'Nền tảng phát triển web', courseIndex: 0, skillKey: skills[0][0], learnerIndex: 3 },
    { goalId: 'INTERVIEW', key: 'interview', title: 'Ôn phỏng vấn backend', courseIndex: 4, skillKey: skills[1][0], learnerIndex: 6 },
    { goalId: 'TECHNOLOGY_UPDATE', key: 'technology-update', title: 'Cập nhật công nghệ frontend', courseIndex: 2, skillKey: skills[1][0], learnerIndex: 7 },
  ] as const;
  for (const definition of journeyDefs) {
    const courseOutcome = CANONICAL_COURSES[definition.courseIndex].outcomes[0]!;
    const outcomeMapping = (versions[definition.courseIndex].completionPolicy as { outcomeMappings?: Array<{ outcome: string; lessonKeys: string[] }> }).outcomeMappings?.find((mapping) => mapping.outcome === courseOutcome);
    const lessonVersion = versions[definition.courseIndex].sections.flatMap((section: any) => section.lessons).find((lesson: any) => lesson.stableLessonKey === outcomeMapping?.lessonKeys[0]);
    if (!outcomeMapping || !lessonVersion) throw new Error(`Canonical journey ${definition.key} cannot resolve Course outcome ${courseOutcome} to a pinned lesson version.`);
    const objectiveVersion = assessments[definition.courseIndex].versions.find((version: any) => version.purpose === 'KNOWLEDGE_CHECK');
    if (!objectiveVersion) throw new Error(`Canonical journey ${definition.key} requires a published KNOWLEDGE_CHECK producer.`);
    await learning.assessmentVersion.update({ where: { id: objectiveVersion.id }, data: { contentUnitKey: `${definition.key}-unit` } });
    const path = await course.learningPathVersion.upsert({ where: { pathKey_version: { pathKey: id(`path-${definition.key}`), version: 1 } }, update: { frameworkVersionId: frameworkVersion.id, goalId: definition.goalId, topicKey: definition.key, title: definition.title, description: `Lộ trình development cho mục tiêu ${definition.goalId}.`, status: 'PUBLISHED', ownerId: admin.id, publishedAt: day(15) }, create: { id: id(`path-${definition.key}-v1`), pathKey: id(`path-${definition.key}`), frameworkVersionId: frameworkVersion.id, version: 1, goalId: definition.goalId, topicKey: definition.key, title: definition.title, description: `Lộ trình development cho mục tiêu ${definition.goalId}.`, status: 'PUBLISHED', ownerId: admin.id, publishedAt: day(15) } });
    await course.learningPathVersionItem.upsert({ where: { pathVersionId_order: { pathVersionId: path.id, order: 1 } }, update: { courseId: courseRows[definition.courseIndex].id, courseVersionId: versions[definition.courseIndex].id, purpose: 'Build observable evidence for the selected goal.', skillKeys: [definition.skillKey], prerequisiteKeys: [], outcomes: [CANONICAL_COURSES[definition.courseIndex].outcomes[0]], evidenceMapping: ['LESSON', 'ASSESSMENT', 'PRACTICAL_REVIEW'], estimatedMinutes: 90 }, create: { id: id(`path-${definition.key}-item-1`), pathVersionId: path.id, courseId: courseRows[definition.courseIndex].id, courseVersionId: versions[definition.courseIndex].id, order: 1, purpose: 'Build observable evidence for the selected goal.', skillKeys: [definition.skillKey], prerequisiteKeys: [], outcomes: [CANONICAL_COURSES[definition.courseIndex].outcomes[0]], evidenceMapping: ['LESSON', 'ASSESSMENT', 'PRACTICAL_REVIEW'], estimatedMinutes: 90 } });
    const claimKey = `${definition.key}.claim`; const pack = await course.goalLearningPack.upsert({ where: { key: id(`pack-${definition.key}`) }, update: { title: definition.title, description: `Goal pack ${definition.goalId} dành cho development journey.`, ownerId: creators[definition.courseIndex % creators.length].id }, create: { id: id(`pack-${definition.key}`), key: id(`pack-${definition.key}`), title: definition.title, description: `Goal pack ${definition.goalId} dành cho development journey.`, ownerId: creators[definition.courseIndex % creators.length].id } });
    const requirement = {
      claimKey,
      courseOutcome,
      description: `Thể hiện năng lực ${definition.skillKey}.`,
      conceptKeys: [definition.skillKey],
      skillKeys: [definition.skillKey],
      unitKeys: [`${definition.key}-unit`],
      criteria: [
        { key: `${definition.key}.assessment`, source: 'OBJECTIVE', producerVersionId: objectiveVersion.id, itemKeys: ['Q1'], minScore: 70 },
        { key: `${definition.key}.practical`, source: 'PRACTICAL', producerVersionId: practicals[definition.courseIndex].id, rubricKeys: ['correctness'], minScore: 70 },
      ],
      verification: { requiresDelayedRecall: true },
      definitionVersion: `${PREFIX}-journey-v1`,
    };
    const sourceReferences = [{ title: 'NexEdu canonical development journey', uri: `https://nexedu.local/goals/${definition.key}`, version: '2026-09-22' }];
    const unit = {
      key: `${definition.key}-unit`,
      title: definition.title,
      order: 0,
      conceptKey: definition.skillKey,
      summary: `Unit tổng hợp cho ${definition.title}.`,
      mentalModel: 'Claim → evidence → next action.',
      examples: CANONICAL_COURSES[definition.courseIndex].outcomes,
      counterexamples: ['Bỏ qua provenance hoặc dùng kết quả không gắn source.'],
      misconceptions: ['Điểm số đơn lẻ luôn đủ để chứng minh mastery.'],
      tradeoffs: ['Học theo path cố định giúp so sánh nhưng không thay thế gap projection.'],
      verificationCues: ['Đối chiếu source, score và review state trước khi kết luận.'],
      prerequisiteKeys: [],
      assessmentBlueprint: { claims: [claimKey], rubric: [{ criterion: 'correctness', evidence: 'practical review' }] },
      sourceReferences,
      freshnessAt: day(3).toISOString(),
      estimatedMinutes: 90,
      courseId: courseRows[definition.courseIndex].id,
      courseVersionId: versions[definition.courseIndex].id,
      lessonVersionId: lessonVersion.id,
    };
    const seedFingerprint = stableHash({ goalId: definition.goalId, requirement, unit });
    const publishedVersions = await course.goalLearningPackVersion.findMany({
      where: { packId: pack.id, status: 'PUBLISHED' },
      orderBy: { version: 'desc' },
      include: { units: { select: { id: true } } },
    });
    let packVersion = publishedVersions.find((version: any) => String(version.id).startsWith(`${PREFIX}-`)
      && Array.isArray(version.requirements)
      && version.requirements.some((item: any) => item?.seedFingerprint === seedFingerprint));
    if (!packVersion) {
      await course.goalLearningPackVersion.deleteMany({ where: { packId: pack.id, id: { not: { startsWith: `${PREFIX}-` } } } });
      const latestVersion = await course.goalLearningPackVersion.findFirst({ where: { packId: pack.id }, orderBy: { version: 'desc' }, select: { version: true } });
      const nextVersion = (latestVersion?.version ?? 0) + 1;
      const createdVersion = await course.goalLearningPackVersion.create({
        data: {
          id: id(`pack-${definition.key}-v${nextVersion}`),
          packId: pack.id,
          version: nextVersion,
          goalId: definition.goalId,
          title: definition.title,
          description: `Goal pack ${definition.goalId} dành cho lộ trình học tập.`,
          status: 'PUBLISHED',
          publishedAt: day(15),
          targetClaims: [claimKey],
          requirements: [{ ...requirement, seedFingerprint }],
          prerequisites: [],
          sourceReferences,
          ownerId: pack.ownerId,
        },
      });
      await course.learningUnit.create({
        data: {
          packVersionId: createdVersion.id,
          key: unit.key,
          title: unit.title,
          order: unit.order,
          conceptKey: unit.conceptKey,
          summary: unit.summary,
          mentalModel: unit.mentalModel,
          examples: unit.examples,
          counterexamples: unit.counterexamples,
          misconceptions: unit.misconceptions,
          tradeoffs: unit.tradeoffs,
          verificationCues: unit.verificationCues,
          prerequisiteKeys: unit.prerequisiteKeys,
          assessmentBlueprint: unit.assessmentBlueprint,
          sourceReferences: unit.sourceReferences,
          freshnessAt: new Date(unit.freshnessAt),
          estimatedMinutes: unit.estimatedMinutes,
          courseId: unit.courseId,
          courseVersionId: unit.courseVersionId,
          lessonVersionId: unit.lessonVersionId,
        },
      });
      packVersion = await course.goalLearningPackVersion.findUniqueOrThrow({
        where: { id: createdVersion.id },
        include: { units: { select: { id: true } } },
      });
    }
    const learner = learners[definition.learnerIndex]; const plan = await learning.goalPlan.upsert({ where: { id: id(`goal-plan-${definition.key}`) }, update: { userId: learner.id, goalId: definition.goalId, timeframe: '8 tuần', experience: definition.goalId === 'FOUNDATION' ? 'BEGINNER' : 'INTERMEDIATE', topicKey: definition.key, targetOutcome: definition.title, weeklyBudgetMinutes: 180, implementationObstacle: 'Chưa duy trì được nhịp học ổn định.', implementationAction: 'Đặt 3 phiên học ngắn mỗi tuần.', pathVersionId: path.id, packVersionId: packVersion.id, requirementVersion: `${PREFIX}-journey-v1`, requirementHash: stableHash([requirement]), requirementSnapshot: [requirement], knowledgeStatePolicyVersion: 'claim-evidence-v1', policyVersion: 'gap-projection-v1', status: 'ACTIVE', activatedAt: day(6) }, create: { id: id(`goal-plan-${definition.key}`), userId: learner.id, goalId: definition.goalId, timeframe: '8 tuần', experience: definition.goalId === 'FOUNDATION' ? 'BEGINNER' : 'INTERMEDIATE', topicKey: definition.key, targetOutcome: definition.title, weeklyBudgetMinutes: 180, implementationObstacle: 'Chưa duy trì được nhịp học ổn định.', implementationAction: 'Đặt 3 phiên học ngắn mỗi tuần.', pathVersionId: path.id, packVersionId: packVersion.id, requirementVersion: `${PREFIX}-journey-v1`, requirementHash: stableHash([requirement]), requirementSnapshot: [requirement], knowledgeStatePolicyVersion: 'claim-evidence-v1', policyVersion: 'gap-projection-v1', status: 'ACTIVE', activatedAt: day(6) } });
    await learning.skillGapProjection.upsert({ where: { goalPlanId_skillKey_policyVersion: { goalPlanId: plan.id, skillKey: definition.skillKey, policyVersion: 'gap-projection-v1' } }, update: { userId: learner.id, requiredLevel: 3, observedLevel: definition.goalId === 'INTERVIEW' ? 3 : 1, confidence: definition.goalId === 'INTERVIEW' ? 'HIGH' : 'MEDIUM', gapStatus: definition.goalId === 'INTERVIEW' ? 'READY' : 'GAP', evidenceRefs: definition.goalId === 'INTERVIEW' ? [id('objective-evidence-completed')] : [id('objective-evidence-failed')], computedAt: day(1) }, create: { id: id(`skill-gap-${definition.key}`), goalPlanId: plan.id, userId: learner.id, skillKey: definition.skillKey, requiredLevel: 3, observedLevel: definition.goalId === 'INTERVIEW' ? 3 : 1, confidence: definition.goalId === 'INTERVIEW' ? 'HIGH' : 'MEDIUM', gapStatus: definition.goalId === 'INTERVIEW' ? 'READY' : 'GAP', evidenceRefs: definition.goalId === 'INTERVIEW' ? [id('objective-evidence-completed')] : [id('objective-evidence-failed')], policyVersion: 'gap-projection-v1', computedAt: day(1) } });
    await learning.knowledgeStateProjection.upsert({ where: { goalPlanId_claimKey_policyVersion_inputFingerprint: { goalPlanId: plan.id, claimKey, policyVersion: 'claim-evidence-v1', inputFingerprint: id(`knowledge-input-${definition.key}`) } }, update: {}, create: { id: id(`knowledge-${definition.key}`), goalPlanId: plan.id, userId: learner.id, claimKey, claimDescription: requirement.description, achievement: definition.goalId === 'INTERVIEW' ? 'ATTAINED' : 'BELOW', evidenceSufficiency: definition.goalId === 'INTERVIEW' ? 'SUFFICIENT' : 'INSUFFICIENT', freshness: 'CURRENT', state: definition.goalId === 'INTERVIEW' ? 'DEMONSTRATED' : 'UNKNOWN', confidence: definition.goalId === 'INTERVIEW' ? 'HIGH' : 'MEDIUM', evidenceRefs: definition.goalId === 'INTERVIEW' ? [id('objective-evidence-completed'), id('review-paid')] : [id('objective-evidence-failed')], excludedEvidence: [], reasonCodes: definition.goalId === 'INTERVIEW' ? ['PRACTICAL_REVIEW_PASS'] : ['ASSESSMENT_BELOW_THRESHOLD'], missingCriteria: definition.goalId === 'INTERVIEW' ? [] : [`${definition.key}.practical`], verified: definition.goalId === 'INTERVIEW', policyVersion: 'claim-evidence-v1', inputFingerprint: id(`knowledge-input-${definition.key}`), computedAt: day(1) } });
    await learning.learnerPathSnapshot.upsert({ where: { goalPlanId_pathVersionId: { goalPlanId: plan.id, pathVersionId: path.id } }, update: { userId: learner.id, pathVersion: 1, frameworkVersionId: frameworkVersion.id, snapshot: { pathId: path.id, courseVersionId: versions[definition.courseIndex].id, nextAction: definition.goalId === 'INTERVIEW' ? 'RETRIEVAL' : 'PRACTICE', fixture: true }, status: 'ACTIVE', computedAt: day(1) }, create: { id: id(`path-snapshot-${definition.key}`), goalPlanId: plan.id, userId: learner.id, pathVersionId: path.id, pathVersion: 1, frameworkVersionId: frameworkVersion.id, snapshot: { pathId: path.id, courseVersionId: versions[definition.courseIndex].id, nextAction: definition.goalId === 'INTERVIEW' ? 'RETRIEVAL' : 'PRACTICE', fixture: true }, status: 'ACTIVE', computedAt: day(1) } });
    await learning.recommendationSnapshot.upsert({ where: { id: id(`recommendation-${definition.key}`) }, update: { userId: learner.id, goalPlanId: plan.id, action: definition.goalId === 'INTERVIEW' ? 'START_RETRIEVAL' : 'START_PRACTICE', targetType: 'COURSE', targetId: versions[definition.courseIndex].id, reasonCode: definition.goalId === 'INTERVIEW' ? 'CLAIM_READY_FOR_RECALL' : 'BLOCKING_GAP', blockingSkillIds: definition.goalId === 'INTERVIEW' ? [] : [definition.skillKey], alternatives: [], policyVersion: 'recommendation-v1', definitionVersions: [`${PREFIX}-journey-v1`], generatedAt: day(1) }, create: { id: id(`recommendation-${definition.key}`), userId: learner.id, goalPlanId: plan.id, action: definition.goalId === 'INTERVIEW' ? 'START_RETRIEVAL' : 'START_PRACTICE', targetType: 'COURSE', targetId: versions[definition.courseIndex].id, reasonCode: definition.goalId === 'INTERVIEW' ? 'CLAIM_READY_FOR_RECALL' : 'BLOCKING_GAP', blockingSkillIds: definition.goalId === 'INTERVIEW' ? [] : [definition.skillKey], alternatives: [], policyVersion: 'recommendation-v1', definitionVersions: [`${PREFIX}-journey-v1`], generatedAt: day(1) } });
    await learning.learningJourneyEvent.upsert({ where: { dedupeKey: id(`goal-selected-${definition.key}`) }, update: { userId: learner.id, goalPlanId: plan.id, eventType: 'GOAL_SELECTED', entityType: 'GOAL_PLAN', entityId: plan.id, occurredAt: day(6), metadata: { fixture: true, goalId: definition.goalId } }, create: { id: id(`goal-selected-${definition.key}`), userId: learner.id, goalPlanId: plan.id, eventType: 'GOAL_SELECTED', entityType: 'GOAL_PLAN', entityId: plan.id, dedupeKey: id(`goal-selected-${definition.key}`), occurredAt: day(6), metadata: { fixture: true, goalId: definition.goalId } } });
  }
  const masteryCases = [
    { learner: learners[1], skillKey: 'nexedu.course.nexedu-node-express-api', task: practicals[4], score: 92, level: 4, sourceId: id('submission-paid'), sourceSubmissionId: id('submission-paid'), status: 'ACTIVE' },
    { learner: learners[0], skillKey: 'nexedu.course.nexedu-demo-free-course', task: practicals[0], score: 25, level: 1, sourceId: id('attempt-failed'), sourceSubmissionId: null, status: 'ACTIVE' },
  ];
  for (const item of masteryCases) await learning.masteryEvidence.upsert({ where: { userId_sourceType_sourceId_skillKey: { userId: item.learner.id, sourceType: 'PRACTICAL_TASK', sourceId: item.task.id, skillKey: item.skillKey } }, update: { score: item.score, claimLevel: item.level, evidenceLevel: item.level, confidence: item.level >= 4 ? 'HIGH' : 'LOW', policyVersion: 'claim-evidence-v1', evidenceHash: stableHash(item), evidence: { sourceId: item.sourceId, fixture: true, deterministic: true }, status: item.status, sourceTaskId: item.task.id, sourceSubmissionId: item.sourceSubmissionId, verifiedAt: item.level >= 4 ? day(1) : null }, create: { id: id(`mastery-evidence-${item.learner.username}`), userId: item.learner.id, skillKey: item.skillKey, sourceType: 'PRACTICAL_TASK', sourceId: item.task.id, score: item.score, claimLevel: item.level, evidenceLevel: item.level, confidence: item.level >= 4 ? 'HIGH' : 'LOW', policyVersion: 'claim-evidence-v1', evidenceHash: stableHash(item), evidence: { sourceId: item.sourceId, fixture: true, deterministic: true }, status: item.status, sourceTaskId: item.task.id, sourceSubmissionId: item.sourceSubmissionId, verifiedAt: item.level >= 4 ? day(1) : null } });
  for (const item of masteryCases) await learning.masteryProjection.upsert({ where: { userId_skillKey_policyVersion: { userId: item.learner.id, skillKey: item.skillKey, policyVersion: 'mastery-v1' } }, update: { state: item.level >= 4 ? 'MASTERED' : 'EMERGING', observedLevel: item.level, confidence: item.level >= 4 ? 'HIGH' : 'LOW', evidenceRefs: [item.task.id], computedAt: day(1) }, create: { id: id(`mastery-projection-${item.learner.username}`), userId: item.learner.id, skillKey: item.skillKey, state: item.level >= 4 ? 'MASTERED' : 'EMERGING', observedLevel: item.level, confidence: item.level >= 4 ? 'HIGH' : 'LOW', evidenceRefs: [item.task.id], policyVersion: 'mastery-v1', computedAt: day(1) } });
}

async function seedSupportAndOps(courseRows: any[], admin: any, learner: any, orders: any[]) {
  await auth.supportTicket.upsert({ where: { id: id('support-open') }, update: { userId: learner.id, courseId: courseRows[4].id, orderId: orders[0].id, subject: 'Thanh toán đang chờ xác nhận', description: 'Kiểm tra callback payment và hướng dẫn learner.', category: 'PAYMENT', status: 'OPEN', priority: 'HIGH' }, create: { id: id('support-open'), userId: learner.id, courseId: courseRows[4].id, orderId: orders[0].id, sourceRoute: '/dashboard/orders', traceId: id('trace-support-open'), subject: 'Thanh toán đang chờ xác nhận', description: 'Kiểm tra callback payment và hướng dẫn learner.', category: 'PAYMENT', status: 'OPEN', priority: 'HIGH' } });
  await auth.supportTicket.upsert({ where: { id: id('support-resolved') }, update: { userId: learner.id, subject: 'Không thấy chứng chỉ', description: 'Ticket đang được xử lý sau khi refresh entitlement.', category: 'COURSE', status: 'IN_PROGRESS', priority: 'NORMAL', closedAt: null }, create: { id: id('support-resolved'), userId: learner.id, subject: 'Không thấy chứng chỉ', description: 'Ticket đang được xử lý sau khi refresh entitlement.', category: 'COURSE', status: 'IN_PROGRESS', priority: 'NORMAL', closedAt: null } });
  await auth.supportTicketReply.upsert({ where: { id: id('support-reply') }, update: { ticketId: id('support-open'), authorId: admin.id, authorRole: 'ADMIN', message: 'Đã ghi nhận thông tin giao dịch; đang đối chiếu xác nhận từ cổng thanh toán.' }, create: { id: id('support-reply'), ticketId: id('support-open'), authorId: admin.id, authorRole: 'ADMIN', message: 'Đã ghi nhận thông tin giao dịch; đang đối chiếu xác nhận từ cổng thanh toán.' } });
  await auth.auditLog.upsert({ where: { id: id('audit-publish') }, update: { actorId: admin.id, actorRole: 'ADMIN', action: 'CANONICAL_SEED_PUBLISHED', resourceType: 'COURSE_CATALOG', resourceId: courseRows[0].id, payload: { courseCount: 10, fixture: true } }, create: { id: id('audit-publish'), actorId: admin.id, actorRole: 'ADMIN', action: 'CANONICAL_SEED_PUBLISHED', resourceType: 'COURSE_CATALOG', resourceId: courseRows[0].id, payload: { courseCount: 10, fixture: true } } });
  for (const [index, userId] of [learner.id, admin.id].entries()) await notification.notification.upsert({ where: { id: id(`notification-${index + 1}`) }, update: { userId, type: index === 0 ? 'PAYMENT_SUCCESS' : 'SYSTEM', channel: 'IN_APP', status: index === 0 ? 'MOCKED' : 'FAILED', title: index === 0 ? 'Thanh toán đã ghi nhận' : 'Transcript worker cần retry', body: index === 0 ? 'Order development đã hoàn tất.' : 'Provider đang safe-off; cần retry thủ công.', metadata: { fixture: true, safeOff: true }, eventId: id(`notification-event-${index + 1}`), readAt: index === 0 ? null : day(1) }, create: { id: id(`notification-${index + 1}`), userId, type: index === 0 ? 'PAYMENT_SUCCESS' : 'SYSTEM', channel: 'IN_APP', status: index === 0 ? 'MOCKED' : 'FAILED', title: index === 0 ? 'Thanh toán đã ghi nhận' : 'Transcript worker cần retry', body: index === 0 ? 'Order development đã hoàn tất.' : 'Provider đang safe-off; cần retry thủ công.', metadata: { fixture: true, safeOff: true }, eventId: id(`notification-event-${index + 1}`), readAt: index === 0 ? null : day(1) } });
}

async function seedMedia(courseRows: any[], creatorId: string) {
  for (const [index, courseRow] of courseRows.slice(0, 3).entries()) await media.mediaAsset.upsert({ where: { id: id(`media-${index + 1}`) }, update: { filename: `${courseRow.slug}-thumbnail.jpg`, storageKey: `development/${courseRow.slug}/thumbnail.jpg`, mimeType: 'image/jpeg', size: 182000 + index * 5000, type: 'IMAGE', status: index === 2 ? 'FAILED' : 'PROCESSED', accessClass: 'PUBLIC_CATALOG', uploaderId: creatorId, courseId: courseRow.id, url: courseRow.thumbnail }, create: { id: id(`media-${index + 1}`), filename: `${courseRow.slug}-thumbnail.jpg`, storageKey: `development/${courseRow.slug}/thumbnail.jpg`, mimeType: 'image/jpeg', size: 182000 + index * 5000, type: 'IMAGE', status: index === 2 ? 'FAILED' : 'PROCESSED', accessClass: 'PUBLIC_CATALOG', uploaderId: creatorId, courseId: courseRow.id, url: courseRow.thumbnail } });
}

async function seedDraftRecovery(courseRows: any[], creators: any[], admin: any, orders: any[]) {
  const draftCategory = await course.category.findFirst({ where: { slug: 'nexedu-frontend-web' } });
  const draft = await course.course.upsert({ where: { slug: 'nexedu-canonical-draft' }, update: { title: 'Bản nháp: Thiết kế API có thể quan sát', description: 'Bản nháp khóa học về logging, metrics và kiểm thử hợp đồng API.', thumbnail: 'https://i.ytimg.com/vi/CcSuYLjKW3g/hqdefault.jpg', price: 259000, level: 'INTERMEDIATE', status: 'DRAFT', categoryId: draftCategory?.id, instructorId: creators[1].id, totalLessons: 1, totalDuration: 600 }, create: { id: uuid('draft-course'), slug: 'nexedu-canonical-draft', title: 'Bản nháp: Thiết kế API có thể quan sát', description: 'Bản nháp khóa học về logging, metrics và kiểm thử hợp đồng API.', thumbnail: 'https://i.ytimg.com/vi/CcSuYLjKW3g/hqdefault.jpg', price: 259000, level: 'INTERMEDIATE', status: 'DRAFT', categoryId: draftCategory?.id, instructorId: creators[1].id, totalLessons: 1, totalDuration: 600 } });
  const draftChapter = await course.chapter.upsert({ where: { id: id('draft-chapter') }, update: { courseId: draft.id, title: 'Bản nháp API', order: 1, isPublished: false }, create: { id: id('draft-chapter'), courseId: draft.id, title: 'Bản nháp API', order: 1, isPublished: false } });
  await course.lesson.upsert({ where: { id: id('draft-lesson') }, update: { chapterId: draftChapter.id, title: 'Chuẩn bị phụ đề và tiêu chí đánh giá thực hành', order: 1, sourceType: 'YOUTUBE', videoUrl: 'https://www.youtube.com/watch?v=CcSuYLjKW3g', content: 'Bài học đang trong quá trình biên tập phụ đề và hoàn thiện nội dung.', duration: 600, isPublished: false, isFree: true }, create: { id: id('draft-lesson'), chapterId: draftChapter.id, title: 'Chuẩn bị phụ đề và tiêu chí đánh giá thực hành', order: 1, sourceType: 'YOUTUBE', videoUrl: 'https://www.youtube.com/watch?v=CcSuYLjKW3g', content: 'Bài học đang trong quá trình biên tập phụ đề và hoàn thiện nội dung.', duration: 600, isPublished: false, isFree: true } });
  const videoLesson = await course.lesson.findFirst({ where: { chapter: { courseId: courseRows[0].id }, sourceType: 'YOUTUBE' }, orderBy: { createdAt: 'asc' } });
  if (videoLesson) {
    for (const [status, reviewStatus] of [['PENDING', 'PENDING'], ['FAILED', 'REJECTED'], ['STALE', 'PENDING']] as const) await course.lessonTranscript.upsert({ where: { id: id(`transcript-${status.toLowerCase()}`) }, update: { lessonId: videoLesson.id, sourceType: 'YOUTUBE', provider: 'youtube_public_caption', status, reviewStatus, errorCode: status === 'FAILED' ? 'CAPTION_FETCH_FAILED' : null, errorMessage: status === 'FAILED' ? 'Không tải được phụ đề tự động; có thể thử lại.' : null }, create: { id: id(`transcript-${status.toLowerCase()}`), lessonId: videoLesson.id, sourceType: 'YOUTUBE', provider: 'youtube_public_caption', status, reviewStatus, errorCode: status === 'FAILED' ? 'CAPTION_FETCH_FAILED' : null, errorMessage: status === 'FAILED' ? 'Không tải được phụ đề tự động; có thể thử lại.' : null } });
    for (const status of ['FAILED', 'STALE']) await course.transcriptJob.upsert({ where: { id: id(`transcript-job-${status.toLowerCase()}`) }, update: { lessonId: videoLesson.id, sourceType: 'YOUTUBE', sourceUrl: videoLesson.videoUrl, provider: 'youtube_public_caption', status, attempts: 2, lastError: 'Tác vụ đồng bộ phụ đề đang chờ thử lại.' }, create: { id: id(`transcript-job-${status.toLowerCase()}`), lessonId: videoLesson.id, sourceType: 'YOUTUBE', sourceUrl: videoLesson.videoUrl, provider: 'youtube_public_caption', status, attempts: 2, lastError: 'Tác vụ đồng bộ phụ đề đang chờ thử lại.' } });
  }
  for (const [index, status] of ['FRESH', 'STALE', 'PENDING'].entries()) await course.contentFreshnessRecord.upsert({ where: { id: id(`freshness-${index + 1}`) }, update: { courseId: courseRows[index].id, lessonId: null, technologyVersion: 'web-platform-2026', lastReviewedAt: status === 'STALE' ? day(200) : day(3), ownerId: creators[index % creators.length].id, status, changeNote: status === 'STALE' ? 'Tài liệu nguồn đã lâu chưa rà soát; cần cập nhật.' : 'Đã đối chiếu tài liệu nguồn chuẩn.' }, create: { id: id(`freshness-${index + 1}`), courseId: courseRows[index].id, technologyVersion: 'web-platform-2026', lastReviewedAt: status === 'STALE' ? day(200) : day(3), ownerId: creators[index % creators.length].id, status, changeNote: status === 'STALE' ? 'Tài liệu nguồn đã lâu chưa rà soát; cần cập nhật.' : 'Đã đối chiếu tài liệu nguồn chuẩn.' } });
  await course.failedEvent.upsert({ where: { id: id('course-failed-event') }, update: { topic: 'course.transcript.refresh', originalKey: videoLesson?.id, payload: { fixture: true, status: 'FAILED' }, errorMessage: 'Dịch vụ phụ đề tạm thời gián đoạn; sự kiện đang chờ phát lại.', retryCount: 2, status: 'PENDING' }, create: { id: id('course-failed-event'), topic: 'course.transcript.refresh', originalKey: videoLesson?.id, payload: { fixture: true, status: 'FAILED' }, errorMessage: 'Dịch vụ phụ đề tạm thời gián đoạn; sự kiện đang chờ phát lại.', retryCount: 2, status: 'PENDING' } });
  await learning.failedEvent.upsert({ where: { id: id('learning-failed-event') }, update: { topic: 'learning.assessment.grade', eventId: id('learning-failed-event'), traceId: id('trace-learning-failed'), originalKey: id('attempt-failed'), payload: { fixture: true }, errorMessage: 'Sự kiện chấm điểm bị gián đoạn và đang chờ phát lại.', retryCount: 1, status: 'PENDING' }, create: { id: id('learning-failed-event'), topic: 'learning.assessment.grade', eventId: id('learning-failed-event'), traceId: id('trace-learning-failed'), originalKey: id('attempt-failed'), payload: { fixture: true }, errorMessage: 'Sự kiện chấm điểm bị gián đoạn và đang chờ phát lại.', retryCount: 1, status: 'PENDING' } });
  const earning = await payment.instructorEarning.findUnique({ where: { orderId: orders[1].id } });
  if (earning) {
    await payment.instructorPayoutProfile.upsert({ where: { instructorId: creators[0].id }, update: { bankName: 'Ngân hàng TMCP Kỹ Thương (Techcombank)', bankAccount: '0000000000', bankAccountMasked: '******0000', accountHolder: creators[0].name }, create: { id: id('payout-profile'), instructorId: creators[0].id, bankName: 'Ngân hàng TMCP Kỹ Thương (Techcombank)', bankAccount: '0000000000', bankAccountMasked: '******0000', accountHolder: creators[0].name } });
    const payout = await payment.payout.upsert({ where: { id: id('payout-pending') }, update: { instructorId: creators[0].id, amount: earning.netAmount, bankAccountMasked: '******0000', status: 'PENDING', adminNote: 'Yêu cầu rút tiền đang chờ Admin đối soát.' }, create: { id: id('payout-pending'), instructorId: creators[0].id, amount: earning.netAmount, bankAccountMasked: '******0000', status: 'PENDING', adminNote: 'Yêu cầu rút tiền đang chờ Admin đối soát.' } });
    await payment.payoutAllocation.upsert({ where: { payoutId_earningId: { payoutId: payout.id, earningId: earning.id } }, update: { amount: earning.netAmount }, create: { id: id('payout-allocation'), payoutId: payout.id, earningId: earning.id, amount: earning.netAmount } });
  }
  await auth.systemConfig.upsert({ where: { key: 'development-safe-off-providers' }, update: { value: { transcriptAutoStt: false, draftAssistance: false, practiceCoach: false, payoutCreation: false }, description: 'Development seed records provider safe-off state.', updatedBy: admin.id }, create: { id: id('safe-off-config'), key: 'development-safe-off-providers', value: { transcriptAutoStt: false, draftAssistance: false, practiceCoach: false, payoutCreation: false }, description: 'Development seed records provider safe-off state.', updatedBy: admin.id } });
}

async function main() {
  await verifyDevelopmentTargets(developmentTargets);
  const { admin, creators, learners } = await seedUsers();
  const courseRows: any[] = [];
  const versions: any[] = [];
  const assessments: any[] = [];
  const practicals: any[] = [];
  const retrievalIds: string[] = [];
  for (const [index, definition] of CANONICAL_COURSES.entries()) {
    const owner = creators[index % creators.length];
    const row = await upsertCatalogCourse(definition, index, owner.id);
    const producers = await seedAssessments(definition, row.id, index, owner.id);
    const version = await upsertPublishedVersion(definition, row, index, producers.versions);
    courseRows.push(row); versions.push(version); assessments.push(producers); practicals.push(producers.practical); retrievalIds.push(...producers.retrievalIds);
    await course.courseModerationAction.upsert({ where: { id: id(`moderation-${index + 1}`) }, update: { courseId: row.id, actorId: admin.id, actorRole: 'ADMIN', fromStatus: 'DRAFT', toStatus: 'PUBLISHED', reason: 'Canonical development content passed source and transcript checks.', traceId: id(`moderation-trace-${index + 1}`) }, create: { id: id(`moderation-${index + 1}`), courseId: row.id, actorId: admin.id, actorRole: 'ADMIN', fromStatus: 'DRAFT', toStatus: 'PUBLISHED', reason: 'Canonical development content passed source and transcript checks.', traceId: id(`moderation-trace-${index + 1}`) } });
  }
  const orders = await Promise.all([
    upsertOrder({ key: 'order-pending', userId: learners[0].id, courseId: courseRows[4].id, courseVersionId: versions[4].id, instructorId: courseRows[4].instructorId, courseTitle: courseRows[4].title, amount: Number(courseRows[4].price), status: 'PENDING', createdAt: day(1) }),
    upsertOrder({ key: 'order-completed', userId: learners[1].id, courseId: courseRows[4].id, courseVersionId: versions[4].id, instructorId: courseRows[4].instructorId, courseTitle: courseRows[4].title, amount: Number(courseRows[4].price), status: 'COMPLETED', createdAt: day(25), paidAt: day(24) }),
    upsertOrder({ key: 'order-refunded', userId: learners[2].id, courseId: courseRows[5].id, courseVersionId: versions[5].id, instructorId: courseRows[5].instructorId, courseTitle: courseRows[5].title, amount: Number(courseRows[5].price), status: 'REFUNDED', createdAt: day(18), paidAt: day(17) }),
    upsertOrder({ key: 'order-failed', userId: learners[3].id, courseId: courseRows[6].id, courseVersionId: versions[6].id, instructorId: courseRows[6].instructorId, courseTitle: courseRows[6].title, amount: Number(courseRows[6].price), status: 'FAILED', createdAt: day(5) }),
    upsertOrder({ key: 'order-expired', userId: learners[4].id, courseId: courseRows[7].id, courseVersionId: versions[7].id, instructorId: courseRows[7].instructorId, courseTitle: courseRows[7].title, amount: Number(courseRows[7].price), status: 'EXPIRED', createdAt: day(12) }),
  ]);
  await seedLearningFixtures(courseRows, versions, assessments, practicals, retrievalIds, learners, admin, orders[1].id, orders[2].id);
  const commerceFixtures = [
    { order: orders[1], enrollment: await learning.enrollment.findUnique({ where: { orderId: orders[1].id } }), userId: learners[1].id, courseId: courseRows[4].id, status: 'COMPLETED', revokedAt: null },
    { order: orders[2], enrollment: await learning.enrollment.findUnique({ where: { orderId: orders[2].id } }), userId: learners[2].id, courseId: courseRows[5].id, status: 'REFUNDED', revokedAt: day(8) },
  ];
  for (const fixture of commerceFixtures) {
    if (!fixture.enrollment || fixture.order.status !== fixture.status || fixture.order.userId !== fixture.userId || fixture.order.courseId !== fixture.courseId || fixture.order.courseVersionId !== fixture.enrollment.courseVersionId || fixture.enrollment.userId !== fixture.userId || fixture.enrollment.courseId !== fixture.courseId || fixture.enrollment.orderId !== fixture.order.id || String(fixture.enrollment.revokedAt) !== String(fixture.revokedAt)) {
      throw new Error(`Canonical ${fixture.status.toLowerCase()} order/enrollment fixture mismatch for ${fixture.order.id}`);
    }
  }
  await seedFoundationJourney(courseRows, versions, assessments, practicals, learners, admin, creators);
  await seedSupportAndOps(courseRows, admin, learners[0], orders);
  await seedMedia(courseRows, creators[0].id);
  await seedDraftRecovery(courseRows, creators, admin, orders);
  console.log(JSON.stringify({ seed: PREFIX, courses: courseRows.length, publishedVersions: versions.length, learners: learners.length, creators: creators.length, orders: orders.map((order) => `${order.id}:${order.status}`), safeOff: ['TRANSCRIPT_AUTO_STT', 'DRAFT_ASSISTANCE', 'PRACTICE_COACH', 'PAYOUT_CREATION'] }, null, 2));
}

main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`); process.exitCode = 1; }).finally(async () => { await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect(), payment.$disconnect(), media.$disconnect(), notification.$disconnect()]); });
