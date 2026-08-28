import { Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { getCourseById, getCourseVersionById } from '../lib/course-client.js';
import { enqueueEnrollmentCreatedOutbox } from '../lib/outbox.js';
import { AuthGuard } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../common/http.js';

@Controller()
@UseGuards(AuthGuard)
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
      const course = await getCourseById(courseId);
      if (!course) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy khóa học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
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

      // Idempotent: check da enroll chua
      const existing = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      if (existing) {
        const response: ApiResponse<null> = {
          success: true, code: 200, message: 'Bạn đã ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      // Chi cho phep enroll mien phi
      if (course.price && course.price > 0) {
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

        // Enrollment va event phai atomic de downstream khong bi lech counter/notification.
        return enqueueEnrollmentCreatedOutbox(
          tx,
          {
            user_id: userId,
            course_id: courseId,
            course_version_id: courseVersionId,
            order_id: orderId,
            enrolled_at: enrollment.enrolledAt.toISOString(),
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

      const [progresses, evidences, completionDecisions] = await Promise.all([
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
            stableLessonKey: true,
          },
        }),
        this.prisma.completionDecision.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          orderBy: { evaluatedAt: 'desc' },
        }),
      ]);

      // Map versioned evidence per enrollment
      const evidenceMap: Record<string, Set<string>> = {};
      for (const ev of evidences) {
        if (!evidenceMap[ev.enrollmentId]) {
          evidenceMap[ev.enrollmentId] = new Set();
        }
        evidenceMap[ev.enrollmentId].add(ev.stableLessonKey);
      }

      // Map latest completion decision per enrollment
      const decisionMap: Record<string, any> = {};
      for (const dec of completionDecisions) {
        if (!decisionMap[dec.enrollmentId]) {
          decisionMap[dec.enrollmentId] = dec;
        }
      }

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

      // Lay thong tin course va course-version tu course-service (parallel, best-effort)
      const courseDetails: Record<string, any> = {};
      const versionDetails: Record<string, any> = {};
      await Promise.allSettled([
        ...courseIds.map(async (id) => {
          const c = await getCourseById(id);
          if (c) courseDetails[id] = c;
        }),
        ...enrollments.filter((e) => e.courseVersionId).map(async (e) => {
          const v = await getCourseVersionById(e.courseVersionId!);
          if (v) versionDetails[e.courseVersionId!] = v;
        }),
      ]);

      const result = enrollments.map((e) => {
        const course = courseDetails[e.courseId] || {};
        const version = e.courseVersionId ? versionDetails[e.courseVersionId] : null;

        let totalLessons = course.totalLessons || 0;
        let completedLessons = completedMap[e.courseId] || 0;
        let requiredLessonCount = totalLessons;
        let completedRequiredLessonCount = completedLessons;

        if (version && Array.isArray(version.completionPolicy?.requiredLessonKeys)) {
          const requiredKeys: string[] = version.completionPolicy.requiredLessonKeys;
          requiredLessonCount = requiredKeys.length;
          const completedSet = evidenceMap[e.id] || new Set<string>();
          completedRequiredLessonCount = requiredKeys.filter((k) => completedSet.has(k)).length;
          totalLessons = requiredLessonCount;
          completedLessons = completedRequiredLessonCount;
        }

        const progressPercent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
        const decision = decisionMap[e.id];

        return {
          id: course.id || e.courseId,
          title: course.title || 'Khóa học',
          slug: course.slug || e.courseId,
          thumbnail: course.thumbnail || null,
          totalLessons,
          totalDuration: course.totalDuration || 0,
          level: course.level || 'BEGINNER',
          instructorId: course.instructorId || '',
          enrolledAt: e.enrolledAt,
          enrollmentType: e.orderId.startsWith('FREE-') ? 'FREE' : 'PAID',
          progressPercent: Math.min(progressPercent, 100),
          completedLessons,
          totalWatchedSeconds: watchedSecondsMap[e.courseId] || 0,
          lastLessonId: lastLessonMap[e.courseId] || null,
          lastAccessedAt: lastWatchedMap[e.courseId] || e.enrolledAt,
          courseVersionId: e.courseVersionId ?? null,
          requiredLessonCount,
          completedRequiredLessonCount,
          completionOutcome: decision ? decision.outcome : (completedRequiredLessonCount >= requiredLessonCount && requiredLessonCount > 0 ? 'ELIGIBLE' : 'IN_PROGRESS'),
          missingRequirements: decision ? decision.missingRequirements : [],
        };
      });

      const response: ApiResponse<typeof result> = {
        success: true, code: 200, message: 'Danh sách khóa học đã ghi danh', data: result, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, traceId }, 'getMyEnrollments failed');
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
      });

      const response: ApiResponse<{ enrolled: boolean; enrolledAt: Date | null }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { enrolled: !!enrollment, enrolledAt: enrollment?.enrolledAt ?? null },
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
