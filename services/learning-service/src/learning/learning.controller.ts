import { Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { getCourseById, getLessonById, getCourseCurriculum } from '../lib/course-client.js';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../common/http.js';

@Controller()
export class LearningController {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async computeCourseCompletion(userId: string, courseId: string, totalLessons: number) {
    const completedLessons = await this.prisma.lessonProgress.count({
      where: { userId, courseId, isCompleted: true },
    });

    const progressPercent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
    const isCompleted = totalLessons > 0 && completedLessons >= totalLessons;

    return { totalLessons, completedLessons, progressPercent, isCompleted };
  }

  private async issueCertificateIfEligible(params: {
    userId: string;
    courseId: string;
    enrollmentId: string;
    totalLessons: number;
  }) {
    const { userId, courseId, enrollmentId, totalLessons } = params;
    const completion = await this.computeCourseCompletion(userId, courseId, totalLessons);

    if (!completion.isCompleted) {
      return {
        issued: false,
        certificates: [],
        completion,
        reason: 'NOT_COMPLETED',
        quizResult: null,
      };
    }

    // Phase 1 preserves existing certificate reads but must not manufacture a
    // new certificate until the versioned CompletionDecision contract exists.
    return {
      issued: false,
      certificates: [],
      completion,
      reason: 'COMPLETION_DECISION_NOT_IMPLEMENTED',
      message: 'Certificate issuance is unavailable until completion evidence is implemented.',
      quizResult: null,
    };

  }

  // ─── Controllers ─────────────────────────────────────────────────────────────

  @Get('api/learn/:courseId')
  @UseGuards(AuthGuard)
  async getLearnData(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;

    try {
      const [enrollment, course] = await Promise.all([
        this.prisma.enrollment.findUnique({
          where: { userId_courseId: { userId, courseId } },
        }),
        getCourseById(courseId),
      ]);

      if (!course) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy khóa học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      const canPreviewAsOwnerOrAdmin = actorRole === 'ADMIN' || course.instructorId === userId;
      if (!enrollment && !canPreviewAsOwnerOrAdmin) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Bạn chưa được ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      // Curriculum may only be read after entitlement has been decided.
      const [curriculum, userProgresses] = await Promise.all([
        getCourseCurriculum(courseId),
        this.prisma.lessonProgress.findMany({
          where: { userId, courseId },
          select: {
            lessonId: true,
            isCompleted: true,
            lastWatched: true,
            updatedAt: true,
          },
        }),
      ]);

      const progressMap = new Map(userProgresses.map((p) => [p.lessonId, p]));
      const completedCount = userProgresses.filter((p) => p.isCompleted).length;
      const totalLessons = course.totalLessons || 0;
      const progressPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

      // Merging progress
      if (!curriculum) {
        const data = {
          course,
          enrolled: !!enrollment,
          chapters: [],
          progressPercent,
          completedLessons: completedCount,
          totalLessons,
        };
        const response: ApiResponse<typeof data> = {
          success: true, code: 200, message: 'OK', data, trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      const chapters = curriculum.map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        order: chapter.order,
        lessons: chapter.lessons.map((lesson) => {
          const lessonProgress = progressMap.get(lesson.id);
          let contentType: 'TEXT' | 'VIDEO' | 'YOUTUBE' | null = null;
          if (lesson.videoUrl) {
            contentType = lesson.sourceType === 'YOUTUBE' ? 'YOUTUBE' : 'VIDEO';
          } else if (lesson.content) {
            contentType = 'TEXT';
          }
          return {
            id: lesson.id,
            title: lesson.title,
            order: lesson.order,
            content: lesson.content,
            contentType,
            videoUrl: lesson.videoUrl,
            sourceType: lesson.sourceType,
            duration: lesson.duration,
            isFree: lesson.isFree,
            progress: lessonProgress
              ? {
                  lessonId: lesson.id,
                  isCompleted: lessonProgress.isCompleted,
                  lastWatched: lessonProgress.lastWatched,
                  updatedAt: lessonProgress.updatedAt,
                }
              : null,
          };
        }),
      }));

      const data = {
        course,
        enrolled: !!enrollment,
        chapters,
        progressPercent,
        completedLessons: completedCount,
        totalLessons,
      };

      const response: ApiResponse<typeof data> = {
        success: true, code: 200, message: 'OK', data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'getLearnData failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/courses/:courseId/progress')
  @UseGuards(AuthGuard)
  async getCourseProgress(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Bạn chưa ghi danh khóa học này',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const progressList = await this.prisma.lessonProgress.findMany({
        where: { userId, courseId },
        select: {
          lessonId: true,
          isCompleted: true,
          lastWatched: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: 'desc' },
      });

      const response: ApiResponse<typeof progressList> = {
        success: true,
        code: 200,
        message: 'OK',
        data: progressList,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'getCourseProgress failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Lỗi hệ thống',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post('api/lessons/:lessonId/complete')
  @UseGuards(AuthGuard)
  async completeLesson(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { lessonId } = req.params;

    try {
      // Lay thong tin lesson tu course-service
      const lesson = await getLessonById(lessonId);
      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy bài học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const { courseId } = lesson;

      // Verify enrollment
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Bạn chưa ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      // Upsert lesson progress
      const progress = await this.prisma.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: { userId, lessonId, courseId, enrollmentId: enrollment.id, isCompleted: true, lastWatched: 0 },
        update: { isCompleted: true },
      });

      // Lay course info de tinh toan completion
      const course = await getCourseById(courseId);
      const totalLessons = course?.totalLessons || 0;

      const certResult = await this.issueCertificateIfEligible({
        userId,
        courseId,
        enrollmentId: enrollment.id,
        totalLessons,
      });

      const response: ApiResponse<{
        progress: typeof progress;
        courseCompleted: boolean;
        progressPercent: number;
        certificate: any;
      }> = {
        success: true,
        code: 200,
        message: 'Hoàn thành bài học',
        data: {
          progress,
          courseCompleted: certResult.completion.isCompleted,
          progressPercent: certResult.completion.progressPercent,
          certificate: certResult.certificates[0] ?? null,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, lessonId, traceId }, 'completeLesson failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post('api/lessons/:lessonId/progress')
  @UseGuards(AuthGuard)
  async updateLessonProgress(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { lessonId } = req.params;
    const { lastWatched } = (req.body ?? {}) as { lastWatched?: number };

    try {
      const lesson = await getLessonById(lessonId);
      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy bài học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId: lesson.courseId } },
      });
      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Chưa ghi danh khóa học', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const progress = await this.prisma.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: { userId, lessonId, courseId: lesson.courseId, enrollmentId: enrollment.id, lastWatched: lastWatched || 0 },
        update: { lastWatched: lastWatched || 0 },
      });

      const response: ApiResponse<typeof progress> = {
        success: true, code: 200, message: 'Đã lưu tiến độ', data: progress, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, lessonId, traceId }, 'updateLessonProgress failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/certificates')
  @UseGuards(AuthGuard)
  async getMyCertificates(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';

    try {
      const certificates = await this.prisma.certificate.findMany({
        where: { userId },
        orderBy: { issuedAt: 'desc' },
      });

      // Lay course info cho tung chung chi (parallel, best-effort)
      const courseDetails: Record<string, any> = {};
      await Promise.allSettled(
        certificates.map(async (c) => {
          const course = await getCourseById(c.courseId);
          if (course) courseDetails[c.courseId] = course;
        }),
      );

      const result = certificates.map((c) => ({
        ...c,
        course: courseDetails[c.courseId] || { id: c.courseId },
      }));

      const response: ApiResponse<typeof result> = {
        success: true, code: 200, message: 'Danh sách chứng chỉ', data: result, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, traceId }, 'getMyCertificates failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/certificates/:certificateNumber')
  @UseGuards(AuthGuard)
  async getCertificateByNumber(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { certificateNumber } = req.params;

    try {
      const cert = await this.prisma.certificate.findFirst({
        where: { certificateNumber },
      });

      if (!cert) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy chứng chỉ', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (cert.userId !== userId) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const course = await getCourseById(cert.courseId);

      const response: ApiResponse<typeof cert & { course: typeof course }> = {
        success: true, code: 200, message: 'OK', data: { ...cert, course }, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, certificateNumber, traceId }, 'getCertificateByNumber failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  // ─── Internal APIs ─────────────────────────────────────────────────────────

  @Get('internal/enrollment/check')
  @UseGuards(InternalGuard)
  async internalCheckEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const { userId, courseId } = req.query;
    if (!userId || !courseId) {
      return res.status(400).json({ success: false, message: 'Missing userId or courseId' });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: userId as string, courseId: courseId as string } },
        select: { id: true },
      });

      return res.status(200).json({ success: true, data: { enrolled: !!enrollment } });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Internal error' });
    }
  }

  @Get('internal/courses/:courseId/completion')
  @UseGuards(InternalGuard)
  async internalGetCourseCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const { courseId } = req.params;
    const { userId } = req.query;

    if (!userId || !courseId) {
      return res.status(400).json({ success: false, message: 'Missing userId or courseId' });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: userId as string, courseId } },
        select: { id: true },
      });

      if (!enrollment) {
        return res.status(200).json({
          success: true,
          data: {
            enrolled: false,
            totalLessons: 0,
            completedLessons: 0,
            progressPercent: 0,
            completed: false,
          },
        });
      }

      const course = await getCourseById(courseId);
      const totalLessons = course?.totalLessons || 0;
      const completion = await this.computeCourseCompletion(userId as string, courseId, totalLessons);

      return res.status(200).json({
        success: true,
        data: {
          enrolled: true,
          ...completion,
          completed: completion.isCompleted,
        },
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Internal error' });
    }
  }

  @Get('internal/lessons/:lessonId/completion')
  @UseGuards(InternalGuard)
  async internalCheckLessonCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const { lessonId } = req.params;
    const { userId } = req.query;

    if (!userId || !lessonId) {
      return res.status(400).json({ success: false, message: 'Missing userId or lessonId' });
    }

    try {
      const progress = await this.prisma.lessonProgress.findUnique({
        where: { userId_lessonId: { userId: userId as string, lessonId } },
        select: { isCompleted: true },
      });

      return res.status(200).json({
        success: true,
        data: { isCompleted: progress?.isCompleted ?? false },
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Internal error' });
    }
  }
}
