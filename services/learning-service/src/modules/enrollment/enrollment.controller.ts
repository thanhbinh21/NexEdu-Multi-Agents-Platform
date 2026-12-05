import { Controller, Get, Post, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../prisma/prisma.service.js';
import { getCourseById, getCourseVersionById, getCreatorPathPurchaseManifest } from '../../infrastructure/clients/course-client.js';
import { enqueueEnrollmentCreatedOutbox } from '../../infrastructure/messaging/outbox.js';
import { AuthGuard } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../../common/http.js';
import { recordLearningJourneyEvent } from '../measurement/learning-journey.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';

const COURSE_STATUS_VALUES = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const COURSE_VERSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function hasEnrollmentCourseSnapshot(course: unknown, courseId: string): course is {
  id: string;
  status: string;
  price: number;
  creatorResourceKind: 'COURSE' | 'SKILL' | 'CONTENT';
  activeVersionId: string | null;
  servingStatus?: 'AVAILABLE' | 'UNAVAILABLE';
} {
  if (!course || typeof course !== 'object' || Array.isArray(course)) return false;
  const value = course as Record<string, unknown>;
  return value.id === courseId
    && typeof value.status === 'string'
    && COURSE_STATUS_VALUES.has(value.status)
    && ['COURSE', 'SKILL', 'CONTENT'].includes(String(value.creatorResourceKind))
    && typeof value.price === 'number'
    && Number.isFinite(value.price)
    && value.price >= 0
    && (value.servingStatus === undefined || value.servingStatus === 'AVAILABLE' || value.servingStatus === 'UNAVAILABLE')
    && (value.activeVersionId === null
      || (typeof value.activeVersionId === 'string' && COURSE_VERSION_ID_PATTERN.test(value.activeVersionId)));
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard)
export class EnrollmentController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('api/courses/:courseId/enroll')
  async enrollCourse(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;

    try {
      // Lay thong tin khoa hoc tu course-service
      const course = await getCourseById(courseId, { throwOnUnavailable: true });
      if (!course) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy khóa học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (!hasEnrollmentCourseSnapshot(course, courseId)) {
        const response: ApiResponse<null> = {
          success: false,
          code: 503,
          message: 'Course response unavailable; retry enrollment',
          data: null,
          trace_id: traceId,
        };
        return res.status(503).json(response);
      }

      const reqBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const creatorPathId = reqBody.creatorPathId;
      let isCreatorPathTrial = false;
      // Free Content preview requires the public path's exact-version proof;
      // it grants only this Content and never registers or unlocks the path.
      if (creatorPathId !== undefined) {
        if (typeof creatorPathId !== 'string' || !COURSE_VERSION_ID_PATTERN.test(creatorPathId)
          || typeof reqBody.expectedCourseVersionId !== 'string' || !COURSE_VERSION_ID_PATTERN.test(reqBody.expectedCourseVersionId)) {
          return res.status(400).json({ success: false, code: 400, message: 'Thông tin bài học trong lộ trình không hợp lệ.', data: null, trace_id: traceId });
        }
        const manifest = await getCreatorPathPurchaseManifest(creatorPathId, { throwOnUnavailable: true });
        const content = manifest?.contents.find((entry) => entry.contentId === courseId);
        if (course.creatorResourceKind !== 'CONTENT' || !content?.available
          || (manifest?.priceVnd !== 0 && manifest?.trialContentId !== courseId)
          || content.courseVersionId !== reqBody.expectedCourseVersionId) {
          return res.status(403).json({ success: false, code: 403, message: 'Bài học không khả dụng miễn phí trong lộ trình này.', data: null, trace_id: traceId });
        }
        isCreatorPathTrial = manifest?.priceVnd !== 0;
      }

      if (course.creatorResourceKind !== 'COURSE' && creatorPathId === undefined) {
        const response: ApiResponse<null> = {
          success: false, code: 410, message: 'Chỉ khóa học được hỗ trợ ghi danh mới', data: null, trace_id: traceId,
        };
        return res.status(410).json(response);
      }

      if (course.status !== 'PUBLISHED') {
        const response: ApiResponse<null> = {
          success: false, code: 400, message: 'Khóa học chưa được phát hành', data: null, trace_id: traceId,
        };
        return res.status(400).json(response);
      }
      if (!course.activeVersionId) {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Khóa học chưa có phiên bản nội dung sẵn sàng để ghi danh',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      const expectedCourseVersionId = typeof reqBody.expectedCourseVersionId === 'string'
        ? reqBody.expectedCourseVersionId
        : undefined;

      if (expectedCourseVersionId !== undefined && !COURSE_VERSION_ID_PATTERN.test(expectedCourseVersionId)) {
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'expectedCourseVersionId không hợp lệ',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      if (expectedCourseVersionId !== undefined && course.activeVersionId !== expectedCourseVersionId) {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Phiên bản khóa học yêu cầu không khớp với phiên bản phát hành hiện tại',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      if (course.servingStatus === 'UNAVAILABLE') {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Khóa học tạm thời không sẵn sàng phục vụ',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      // Idempotent: check da enroll chua
      const existing = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      if (existing) {
        if (existing.revokedAt) {
          const response: ApiResponse<null> = {
            success: false,
            code: 409,
            message: 'Enrollment đã bị thu hồi — vui lòng liên hệ hỗ trợ để khôi phục quyền truy cập',
            data: null,
            trace_id: traceId,
          };
          return res.status(409).json(response);
        }
        const response: ApiResponse<null> = {
          success: true, code: 200, message: 'Bạn đã ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      // Chi cho phep enroll mien phi
      if (creatorPathId === undefined && course.price && course.price > 0) {
        const response: ApiResponse<null> = {
          success: false,
          code: 402,
          message: 'Khóa học có phí — vui lòng tạo đơn hàng qua /payment/api/orders',
          data: null,
          trace_id: traceId,
        };
        return res.status(402).json(response);
      }

      const orderId = `FREE-${randomUUID()}`;
      const courseVersionId = course.activeVersionId;
      const outbox = await this.prisma.$transaction(async (tx) => {
        const enrollment = await tx.enrollment.create({
          data: { userId, courseId, courseVersionId, orderId },
        });
        if (creatorPathId !== undefined) {
          await tx.enrollmentEntitlementSource.create({ data: {
            enrollmentId: enrollment.id, sourceType: 'PATH_TRIAL', sourceId: `${creatorPathId}:${userId}`,
            sourceLineId: courseId, courseVersionId,
          } });
        }

        if ((tx as any).learningJourneyEvent) {
          await recordLearningJourneyEvent(tx, {
            userId,
            eventType: 'ENROLLMENT_ACTIVATED',
            entityType: 'ENROLLMENT',
            entityId: enrollment.id,
            dedupeKey: `${enrollment.id}:ENROLLMENT_ACTIVATED`,
            occurredAt: enrollment.enrolledAt,
            metadata: { courseId, courseVersionId, orderId },
          });
        }

        // Enrollment va event phai atomic de downstream khong bi lech counter/notification.
        return enqueueEnrollmentCreatedOutbox(
          tx,
          {
            user_id: userId,
            course_id: courseId,
            course_version_id: courseVersionId,
            order_id: orderId,
            enrolled_at: enrollment.enrolledAt.toISOString(),
            ...(creatorPathId !== undefined ? { enrollment_kind: isCreatorPathTrial ? 'TRIAL' as const : 'FULL' as const } : {}),
          },
          traceId,
        );
      });
      if (outbox.created) {
        logger.info(
          { event: 'outbox.created', outboxId: outbox.id, topic: 'learning.enrollment.created', orderId },
          'outbox.created',
        );
      }
      const response: ApiResponse<null> = {
        success: true, code: 201, message: 'Ghi danh thành công', data: null, trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'enrollCourse failed');
      if (err instanceof ServiceUnavailableException) {
        const response: ApiResponse<null> = {
          success: false,
          code: 503,
          message: 'Course dependency unavailable; retry enrollment',
          data: null,
          trace_id: traceId,
        };
        return res.status(503).json(response);
      }
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/my-enrollments')
  async getMyEnrollments(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';

    try {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { userId },
        orderBy: { enrolledAt: 'desc' },
      });

      const enrollmentIds = enrollments.map((e) => e.id);
      const courseIds = enrollments.map((e) => e.courseId);

      const [progresses, evidences, completionDecisions, resumeStates] = await Promise.all([
        this.prisma.lessonProgress.findMany({
          where: { userId, courseId: { in: courseIds } },
          select: {
            courseId: true,
            lessonId: true,
            isCompleted: true,
            lastWatched: true,
            updatedAt: true,
          },
        }),
        this.prisma.lessonCompletionEvidence.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: {
            enrollmentId: true,
            lessonVersionId: true,
            stableLessonKey: true,
          },
        }),
        this.prisma.completionDecision.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          orderBy: { evaluatedAt: 'desc' },
        }),
        this.prisma.lessonResumeState?.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: {
            enrollmentId: true,
            lessonVersionId: true,
            stableLessonKey: true,
            positionSec: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
        }) ?? Promise.resolve([]),
      ]);

      // Tinh toan completedCount / watchedSeconds / lastAccessed per course (legacy fallback)
      const completedMap: Record<string, number> = {};
      const watchedSecondsMap: Record<string, number> = {};
      const lastWatchedMap: Record<string, Date> = {};
      const lastLessonMap: Record<string, string> = {};
      for (const p of progresses) {
        if (p.isCompleted) completedMap[p.courseId] = (completedMap[p.courseId] || 0) + 1;
        watchedSecondsMap[p.courseId] = (watchedSecondsMap[p.courseId] || 0) + (p.lastWatched || 0);
        const cur = lastWatchedMap[p.courseId];
        if (!cur || p.updatedAt > cur) {
          lastWatchedMap[p.courseId] = p.updatedAt;
          lastLessonMap[p.courseId] = p.lessonId;
        }
      }

      // A dependency outage is not an empty course. Missing 404s stay nullable so
      // the library can preserve the enrollment without inventing source data.
      const courseDetails: Record<string, any> = {};
      const versionDetails: Record<string, any> = {};
      await Promise.all([
        ...courseIds.map(async (id) => {
          const c = await getCourseById(id, { throwOnUnavailable: true });
          if (c) courseDetails[id] = c;
        }),
        ...enrollments.filter((e) => e.courseVersionId).map(async (e) => {
          const v = await getCourseVersionById(e.courseVersionId!, { throwOnUnavailable: true });
          if (v) versionDetails[e.courseVersionId!] = v;
        }),
      ]);
      const result = enrollments.map((e) => {
        const course = courseDetails[e.courseId] || null;
        const version = e.courseVersionId ? versionDetails[e.courseVersionId] : null;
        const isVersionedEnrollment = Boolean(e.courseVersionId);
        const curriculumAvailable = isVersionedEnrollment ? Boolean(version) : Boolean(course);

        let totalLessons: number | null = curriculumAvailable ? course?.totalLessons ?? 0 : null;
        let completedLessons: number | null = curriculumAvailable ? completedMap[e.courseId] || 0 : null;
        let requiredLessonCount: number | null = totalLessons;
        let completedRequiredLessonCount: number | null = completedLessons;
        const currentVersionLessonIds = version
          ? new Set<string>(version.sections.flatMap((section: { lessons: Array<{ id: string }> }) => section.lessons).map((lesson: { id: string }) => lesson.id))
          : new Set<string>();

        if (version && Array.isArray(version.completionPolicy?.requiredLessonKeys)) {
          const requiredKeys: string[] = version.completionPolicy.requiredLessonKeys;
          requiredLessonCount = requiredKeys.length;
          const completedSet = new Set(
            evidences
              .filter((ev) => ev.enrollmentId === e.id && currentVersionLessonIds.has(ev.lessonVersionId))
              .map((ev) => ev.stableLessonKey),
          );
          completedRequiredLessonCount = requiredKeys.filter((k) => completedSet.has(k)).length;
          totalLessons = requiredLessonCount;
          completedLessons = completedRequiredLessonCount;
        }

        const progressPercent = totalLessons === null || completedLessons === null
          ? null
          : totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
        const decision = completionDecisions.find((candidate) => (
          candidate.enrollmentId === e.id
          && (!e.courseVersionId || candidate.courseVersionId === e.courseVersionId)
        ));
        const versionedStates = version
          ? resumeStates.filter((state) => state.enrollmentId === e.id && currentVersionLessonIds.has(state.lessonVersionId))
          : isVersionedEnrollment
            ? resumeStates.filter((state) => state.enrollmentId === e.id)
            : [];
        const totalVersionedWatchedSeconds = versionedStates.reduce((total, state) => total + (state.positionSec || 0), 0);
        const latestVersionedState = versionedStates.reduce<typeof versionedStates[number] | null>(
          (latest, state) => (!latest || state.updatedAt > latest.updatedAt ? state : latest),
          null,
        );
        const totalWatchedSeconds = isVersionedEnrollment
          ? totalVersionedWatchedSeconds
          : watchedSecondsMap[e.courseId] || 0;
        const lastAccessedAt = isVersionedEnrollment
          ? latestVersionedState?.updatedAt || e.enrolledAt
          : lastWatchedMap[e.courseId] || e.enrolledAt;

        return {
          id: e.courseId,
          title: course?.title ?? version?.title ?? null,
          slug: course?.slug ?? null,
          thumbnail: course?.thumbnail ?? null,
          totalLessons,
          totalDuration: course?.totalDuration ?? null,
          level: course?.level ?? null,
          instructorId: course?.instructorId ?? null,
          creatorResourceKind: course?.creatorResourceKind ?? 'COURSE',
          enrolledAt: e.enrolledAt,
          enrollmentType: e.orderId?.startsWith('FREE-') ? 'FREE' : 'PAID',
          progressPercent: progressPercent === null ? null : Math.min(progressPercent, 100),
          completedLessons,
          totalWatchedSeconds,
          lastLessonId: isVersionedEnrollment
            ? latestVersionedState?.stableLessonKey.replace(/^lesson:/, '') || null
            : lastLessonMap[e.courseId] || null,
          primaryLessonId: course?.creatorResourceKind === 'CONTENT'
            ? version?.sections.flatMap((section: { lessons: Array<{ id: string }> }) => section.lessons)[0]?.id ?? null
            : null,
          lastAccessedAt,
          courseVersionId: e.courseVersionId ?? null,
          courseAvailability: course ? 'AVAILABLE' : 'UNAVAILABLE',
          curriculumAvailability: curriculumAvailable ? 'AVAILABLE' : 'UNAVAILABLE',
          accessStatus: e.revokedAt ? 'REVOKED' : curriculumAvailable ? 'ACTIVE' : 'UNAVAILABLE',
          requiredLessonCount,
          completedRequiredLessonCount,
          // Only a persisted CompletionDecision can claim completion eligibility.
          // Lesson evidence alone is progress, not proof that required assessments
          // and the version's complete policy have been satisfied.
          completionOutcome: decision?.outcome ?? 'IN_PROGRESS',
          missingRequirements: decision ? decision.missingRequirements : [],
        };
      });

      const response: ApiResponse<typeof result> = {
        success: true, code: 200, message: 'Danh sách khóa học đã ghi danh', data: result, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, traceId }, 'getMyEnrollments failed');
      if (err instanceof ServiceUnavailableException) {
        const response: ApiResponse<null> = {
          success: false,
          code: 503,
          message: 'Course dependency unavailable; retry the library',
          data: null,
          trace_id: traceId,
        };
        return res.status(503).json(response);
      }
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/courses/:courseId/enrollment-status')
  async checkEnrollmentStatus(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { courseVersionId: true, enrolledAt: true, revokedAt: true },
      });

      const status = !enrollment ? 'NOT_ENROLLED' : enrollment.revokedAt ? 'REVOKED' : 'ACTIVE';
      const response: ApiResponse<{
        status: typeof status;
        enrolled: boolean;
        enrolledAt: Date | null;
        courseVersionId: string | null;
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          status,
          enrolled: status === 'ACTIVE',
          enrolledAt: enrollment?.enrolledAt ?? null,
          courseVersionId: enrollment?.courseVersionId ?? null,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'checkEnrollmentStatus failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }
}
