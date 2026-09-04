import crypto from 'node:crypto';
import { Controller, Delete, Get, Patch, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import type { ApiResponse } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { logger } from '@lms/logger';
import { cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';

class PublishPreconditionError extends Error {}

async function invalidateCourseDiscoveryCachesForStatusChange(): Promise<void> {
  await Promise.all([
    cacheInvalidatePattern('cache:courses:list:*'),
    cacheInvalidate('cache:courses:price-range', 'cache:categories:all'),
  ]);
}

async function invalidateCourseDiscoveryCachesForRatingChange(): Promise<void> {
  await cacheInvalidatePattern('cache:courses:list:*');
}

type AdminCourse = Prisma.CourseGetPayload<{
  include: {
    category: { select: { name: true } };
    _count: { select: { chapters: true } };
  };
}>;

type AdminReview = Prisma.ReviewGetPayload<{
  include: {
    course: { select: { title: true } };
  };
}>;

@Controller('api/admin')
@Roles('admin')
@UseGuards(AuthGuard, RoleGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /api/admin/courses */
  @Get('courses')
  async listAdminCourses(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const skip = (page - 1) * limit;

      const status = req.query.status as string | undefined;
      const search = req.query.search as string | undefined;

      const where: Record<string, unknown> = {};
      if (status && ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) {
        where.status = status;
      }
      if (search) {
        where.title = { contains: search, mode: 'insensitive' };
      }

      const [courses, total]: [AdminCourse[], number] = await Promise.all([
        this.prisma.course.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            category: { select: { name: true } },
            _count: { select: { chapters: true } },
          },
        }),
        this.prisma.course.count({ where }),
      ]);

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Admin courses fetched',
        data: {
          courses: courses.map((c) => ({
            ...c,
            categoryName: c.category?.name ?? null,
            chapterCount: c._count.chapters,
          })),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listAdminCourses');
    }
  }

  /** PATCH /api/admin/courses/:id/status */
  @Patch('courses/:id/status')
  async updateCourseStatus(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;
      const { status, reason } = req.body as { status?: string; reason?: string };
      const normalizedReason = String(reason || '').trim();

      if (!status || !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Invalid status. Must be DRAFT, PUBLISHED or ARCHIVED',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      if (normalizedReason.length < 5 || normalizedReason.length > 1000) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'A moderation reason between 5 and 1000 characters is required',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const existing = await this.prisma.course.findUnique({ where: { id } });
      if (!existing) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const previousStatus = existing.status;
      if (previousStatus === status) {
        const response: ApiResponse<unknown> = {
          success: true,
          code: 200,
          message: `Course already in status ${status}`,
          data: existing,
          trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      const actorId = String(req.user?.userId || req.headers['x-user-id'] || 'unknown');
      const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || 'ADMIN').toUpperCase();

      const course = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        let reopenedVersion: { id: string; sections: Array<{ lessons: Array<{ isRequired: boolean; duration: number }> }> } | null = null;
        if (status === 'PUBLISHED') {
          reopenedVersion = await tx.courseVersion.findFirst({
            where: { courseId: id, status: { in: ['PUBLISHED', 'RETIRED'] } },
            orderBy: { versionNumber: 'desc' },
            include: { sections: { select: { lessons: { select: { isRequired: true, duration: true } } } } },
          });
          const requiredLessons = reopenedVersion?.sections.flatMap((section) => section.lessons).filter((lesson) => lesson.isRequired) ?? [];
          if (!reopenedVersion || requiredLessons.length === 0) {
            throw new PublishPreconditionError('No validated published course version is available; use the canonical publish workflow');
          }

          await tx.courseVersion.updateMany({
            where: { courseId: id, status: 'PUBLISHED', id: { not: reopenedVersion.id } },
            data: { status: 'RETIRED' },
          });
          await tx.courseVersion.update({ where: { id: reopenedVersion.id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
        }

        const updated = await tx.course.update({
          where: { id },
          data: { status: status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' },
        });
        if (status === 'PUBLISHED') {
          await tx.chapter.updateMany({
            where: { courseId: id },
            data: { isPublished: true },
          });
          await tx.lesson.updateMany({
            where: { chapter: { courseId: id } },
            data: { isPublished: true },
          });
        }
        await tx.courseModerationAction.create({
          data: {
            courseId: id,
            actorId,
            actorRole,
            fromStatus: previousStatus,
            toStatus: status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
            reason: normalizedReason,
            traceId,
          },
        });
        return updated;
      }, { isolationLevel: 'Serializable' });

      logger.info(
        { courseId: id, previousStatus, status, reopenedVersion: status === 'PUBLISHED' },
        'Admin updated course status',
      );

      await invalidateCourseDiscoveryCachesForStatusChange();

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: `Course status updated to ${status}`,
        data: course,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof PublishPreconditionError) {
        return res.status(409).json({ success: false, code: 409, message: err.message, data: null, trace_id: traceId });
      }
      return handlePrismaError(err, res, traceId, 'updateCourseStatus');
    }
  }

  /** GET /api/admin/courses/:id/moderation-history */
  @Get('courses/:id/moderation-history')
  async getCourseModerationHistory(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;
      const course = await this.prisma.course.findUnique({ where: { id }, select: { id: true } });
      if (!course) {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
      }
      const actions = await this.prisma.courseModerationAction.findMany({
        where: { courseId: id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Course moderation history fetched', data: actions, trace_id: traceId });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getCourseModerationHistory');
    }
  }

  /** GET /api/admin/reviews */
  @Get('reviews')
  async listAdminReviews(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const skip = (page - 1) * limit;

      const courseId = req.query.courseId as string | undefined;
      const isFlaggedParam = req.query.isFlagged as string | undefined;

      const where: Record<string, unknown> = {};
      if (courseId) where.courseId = courseId;
      if (isFlaggedParam === 'true') where.isFlagged = true;
      else if (isFlaggedParam === 'false') where.isFlagged = false;

      const [reviews, total]: [AdminReview[], number] = await Promise.all([
        this.prisma.review.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: { course: { select: { title: true } } },
        }),
        this.prisma.review.count({ where }),
      ]);

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Admin reviews fetched',
        data: {
          reviews: reviews.map((r) => ({
            ...r,
            courseTitle: r.course.title,
          })),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listAdminReviews');
    }
  }

  /** PATCH /api/admin/reviews/:id/flag */
  @Patch('reviews/:id/flag')
  async flagReview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;
      const { isFlagged } = req.body as { isFlagged?: boolean };

      if (typeof isFlagged !== 'boolean') {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'isFlagged must be a boolean',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const review = await this.prisma.review.update({
        where: { id },
        data: { isFlagged },
        select: { id: true, courseId: true, isFlagged: true },
      });

      const agg = await this.prisma.review.aggregate({
        where: { courseId: review.courseId, isFlagged: false },
        _avg: { rating: true },
        _count: { rating: true },
      });

      await this.prisma.course.update({
        where: { id: review.courseId },
        data: {
          averageRating: agg._avg.rating ?? 0,
          ratingCount: agg._count.rating,
        },
      });

      logger.info({ reviewId: id, isFlagged }, 'Admin toggled review flag');

      await invalidateCourseDiscoveryCachesForRatingChange();

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: isFlagged ? 'Review flagged' : 'Review unflagged',
        data: review,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'flagReview');
    }
  }

  /** DELETE /api/admin/reviews/:id */
  @Delete('reviews/:id')
  async deleteReview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;

      const review = await this.prisma.review.findUnique({ where: { id } });
      if (!review) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Review not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      await this.prisma.review.delete({ where: { id } });

      const agg = await this.prisma.review.aggregate({
        where: { courseId: review.courseId, isFlagged: false },
        _avg: { rating: true },
        _count: { rating: true },
      });

      await this.prisma.course.update({
        where: { id: review.courseId },
        data: {
          averageRating: agg._avg.rating ?? 0,
          ratingCount: agg._count.rating,
        },
      });

      logger.info({ reviewId: id, courseId: review.courseId }, 'Admin deleted review and recalculated rating');

      await invalidateCourseDiscoveryCachesForRatingChange();

      const response: ApiResponse<null> = {
        success: true,
        code: 200,
        message: 'Review deleted and course rating recalculated',
        data: null,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteReview');
    }
  }

  /** GET /api/admin/stats */
  @Get('stats')
  async getAdminStats(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const [
        totalCourses,
        coursesByStatus,
        totalEnrollments,
        totalReviews,
        flaggedReviews,
      ] = await Promise.all([
        this.prisma.course.count(),
        this.prisma.course.groupBy({ by: ['status'], _count: { id: true } }),
        this.prisma.enrollmentSignal.count(),
        this.prisma.review.count(),
        this.prisma.review.count({ where: { isFlagged: true } }),
      ]);

      const statusMap: Record<string, number> = {};
      for (const group of coursesByStatus) {
        statusMap[group.status] = group._count.id;
      }

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Admin stats fetched',
        data: {
          totalCourses,
          coursesByStatus: statusMap,
          totalEnrollments,
          totalReviews,
          flaggedReviews,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getAdminStats');
    }
  }
}
