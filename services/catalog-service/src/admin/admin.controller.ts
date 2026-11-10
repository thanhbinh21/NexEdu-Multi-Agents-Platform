import crypto from 'node:crypto';
import { Controller, Delete, Get, HttpException, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import type { ApiResponse } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { z } from 'zod';
import { logger } from '@lms/logger';
import { cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { AuthGuard, RoleGuard, Roles, createGovernanceCommand, hashEvidence, GOVERNANCE_POLICY_VERSION } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { CreatorReviewService } from '../modules/course/application/creator-review.service.js';

const reviewSubmissionBodySchema = z.object({
  commandId: z.string().min(1),
  expectedRevision: z.number().int().min(0),
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  decision: z.enum(['APPROVE', 'REQUEST_CHANGES', 'REJECT']),
  reason: z.string().max(2000).optional(),
});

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
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
export class AdminController {
  private readonly reviewService: CreatorReviewService;

  constructor(
    private readonly prisma: PrismaService,
    reviewService?: CreatorReviewService,
  ) {
    this.reviewService = reviewService ?? new CreatorReviewService(prisma);
  }

  /** GET /api/admin/course-submissions */
  @Get('course-submissions')
  async listAdminCourseSubmissions(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const data = await this.reviewService.listAdminSubmissions({
        page: req.query.page as string | undefined,
        limit: req.query.limit as string | undefined,
        status: req.query.status as string | undefined,
        courseId: req.query.courseId as string | undefined,
        creatorId: req.query.creatorId as string | undefined,
        search: req.query.search as string | undefined,
      });
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Admin course submissions fetched',
        data,
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof HttpException) {
        return res.status(err.getStatus()).json({
          success: false, code: err.getStatus(), message: err.message, data: null, trace_id: traceId,
        });
      }
      return handlePrismaError(err, res, traceId, 'listAdminCourseSubmissions');
    }
  }

  /** GET /api/admin/course-submissions/:id */
  @Get('course-submissions/:id')
  async getAdminCourseSubmissionDetail(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const data = await this.reviewService.getAdminSubmissionDetail(req.params.id);
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Admin course submission detail fetched',
        data,
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof HttpException) {
        return res.status(err.getStatus()).json({
          success: false, code: err.getStatus(), message: err.message, data: null, trace_id: traceId,
        });
      }
      return handlePrismaError(err, res, traceId, 'getAdminCourseSubmissionDetail');
    }
  }

  /** POST /api/admin/course-submissions/:id/review */
  @Post('course-submissions/:id/review')
  async reviewAdminCourseSubmission(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const adminId = String(req.user?.userId || req.headers['x-user-id'] || '');
    try {
      const validated = reviewSubmissionBodySchema.parse(req.body);
      const data = await this.reviewService.reviewSubmission(
        req.params.id,
        adminId,
        validated,
        traceId,
      );
      return res.status(200).json({
        success: true,
        code: 200,
        message: `Course submission ${validated.decision.toLowerCase()} successful`,
        data,
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId,
        });
      }
      if (err instanceof HttpException) {
        return res.status(err.getStatus()).json({
          success: false, code: err.getStatus(), message: err.message, data: null, trace_id: traceId,
        });
      }
      return handlePrismaError(err, res, traceId, 'reviewAdminCourseSubmission');
    }
  }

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
      const { status, action, reason, commandId } = req.body as { status?: string; action?: string; reason?: string; commandId?: string };
      const normalizedReason = String(reason || '').trim();

      const requestedReinstate = action === 'REINSTATE';
      if (!requestedReinstate && status !== 'ARCHIVED') {
        const bad: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Admin chỉ được archive hoặc ẩn nội dung. Creator phải tự publish qua workflow canonical.',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(bad);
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

      if (requestedReinstate) {
        const publishedVersion = await this.prisma.courseVersion.findFirst({
          where: { courseId: id, status: 'PUBLISHED', publishedAt: { not: null } },
        });
        if (!publishedVersion) {
          const conflict: ApiResponse<null> = {
            success: false,
            code: 409,
            message: 'Khóa học chưa từng xuất bản phiên bản nào. Không thể reinstate bản nháp chưa duyệt.',
            data: null,
            trace_id: traceId,
          };
          return res.status(409).json(conflict);
        }
      }

      const previousStatus = existing.status;
      const nextStatus = requestedReinstate ? 'PUBLISHED' : 'ARCHIVED';
      const resolvedCommandId = String(commandId || `course-moderation:${id}:${requestedReinstate ? 'REINSTATE' : 'ARCHIVE'}:${traceId}`);
      const priorAction = await this.prisma.courseModerationAction.findUnique({ where: { commandId: resolvedCommandId } });
      if (priorAction) {
        const current = await this.prisma.course.findUnique({ where: { id } });
        return res.status(200).json({ success: true, code: 200, message: 'Course moderation command already applied', data: current, trace_id: traceId });
      }
      if (previousStatus === nextStatus && !requestedReinstate) {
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

      const command = createGovernanceCommand({
        commandId: resolvedCommandId,
        idempotencyKey: resolvedCommandId,
        command: requestedReinstate ? 'course.reinstate' : 'course.remove_from_discovery',
        actorId,
        actorRole,
        reason: normalizedReason,
        traceId,
        evidenceRefs: [`course:${id}`],
      });
      const course = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const updated = await tx.course.update({
          where: { id },
          data: requestedReinstate
            ? {
                status: 'PUBLISHED',
                discoveryStatus: 'VISIBLE',
                saleStatus: 'OPEN',
                servingStatus: 'AVAILABLE',
                moderationVersion: { increment: 1 },
                moderationReason: normalizedReason,
              }
            : {
                status: 'ARCHIVED',
                discoveryStatus: 'REMOVED',
                saleStatus: 'STOPPED',
                servingStatus: 'AVAILABLE',
                moderationVersion: { increment: 1 },
                moderationReason: normalizedReason,
              },
        });
        await tx.courseModerationAction.create({
          data: {
            courseId: id,
            actorId,
            actorRole,
            fromStatus: previousStatus,
            toStatus: nextStatus,
            reason: normalizedReason,
            commandId: command.commandId,
            action: requestedReinstate ? 'REINSTATE' : 'REMOVE_FROM_DISCOVERY',
            policyVersion: command.policyVersion,
            evidenceHash: hashEvidence({ courseId: id, previousStatus, nextStatus, reason: normalizedReason }),
            traceId,
          },
        });
        return updated;
      }, { isolationLevel: 'Serializable' });

      logger.info({ courseId: id, previousStatus, status: nextStatus }, 'Admin applied course moderation command');

      await invalidateCourseDiscoveryCachesForStatusChange();

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: requestedReinstate ? 'Course reinstated without changing learner pins' : 'Course removed from discovery and new sales',
        data: course,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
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
      const moderationStatus = req.query.status as string | undefined;

      const where: Record<string, unknown> = {};
      if (courseId) where.courseId = courseId;
      if (moderationStatus && ['VISIBLE', 'HIDDEN'].includes(moderationStatus)) {
        where.moderationStatus = moderationStatus;
      } else if (isFlaggedParam === 'true') {
        where.moderationStatus = 'HIDDEN';
      } else if (isFlaggedParam === 'false') {
        where.moderationStatus = 'VISIBLE';
      }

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
            moderationStatus: r.moderationStatus,
            moderationReason: r.moderationReason,
            moderationVersion: r.moderationVersion,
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
  @Patch(['reviews/:id/flag', 'reviews/:id/moderation'])
  async flagReview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;
      const body = req.body as { isFlagged?: boolean; action?: string; reason?: string; commandId?: string; idempotencyKey?: string };
      const isFlagged = typeof body.isFlagged === 'boolean'
        ? body.isFlagged
        : body.action === 'HIDE';

      if (typeof body.isFlagged !== 'boolean' && !['HIDE', 'REINSTATE'].includes(String(body.action || ''))) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'isFlagged must be a boolean',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const existing = await this.prisma.review.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, code: 404, message: 'Review not found', data: null, trace_id: traceId });
      const reason = String(body.reason || '').trim();
      if (reason.length < 5 || reason.length > 1000) {
        return res.status(400).json({ success: false, code: 400, message: 'A moderation reason between 5 and 1000 characters is required', data: null, trace_id: traceId });
      }
      const actorId = String(req.user?.userId || req.headers['x-user-id'] || 'unknown');
      const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || 'ADMIN').toUpperCase();
      const nextStatus = isFlagged ? 'HIDDEN' : 'VISIBLE';
      const commandId = String(body.commandId || body.idempotencyKey || `review-moderation:${id}:${nextStatus}:v${existing.moderationVersion}`);
      const duplicate = await this.prisma.reviewModerationAction.findUnique({ where: { commandId } });
      if (duplicate) return res.status(200).json({ success: true, code: 200, message: 'Review moderation command already applied', data: existing, trace_id: traceId });
      if (existing.moderationStatus === nextStatus) {
        return res.status(200).json({ success: true, code: 200, message: 'Review moderation state already applied', data: existing, trace_id: traceId });
      }
      const review = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.review.update({
          where: { id },
          data: { isFlagged, moderationStatus: nextStatus, moderationVersion: { increment: 1 }, moderationReason: reason, hiddenAt: isFlagged ? new Date() : null },
          select: { id: true, courseId: true, isFlagged: true, moderationStatus: true, moderationVersion: true },
        });
        await tx.reviewModerationAction.create({
          data: {
            reviewId: id,
            commandId,
            action: isFlagged ? 'HIDE' : 'REINSTATE',
            fromStatus: existing.moderationStatus,
            toStatus: nextStatus,
            actorId,
            actorRole,
            reason,
            policyVersion: GOVERNANCE_POLICY_VERSION,
            evidenceHash: hashEvidence({ reviewId: id, fromStatus: existing.moderationStatus, toStatus: nextStatus, reason }),
            traceId,
          },
        });
        return updated;
      });

      const agg = await this.prisma.review.aggregate({
        where: { courseId: review.courseId, moderationStatus: 'VISIBLE' },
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
      const response: ApiResponse<null> = {
        success: false,
        code: 410,
        message: 'Review history is append-only; use reversible moderation instead of deletion',
        data: null,
        trace_id: traceId,
      };
      return res.status(410).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteReview');
    }
  }

  @Get('reviews/:id/moderation-history')
  async getReviewModerationHistory(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const review = await this.prisma.review.findUnique({ where: { id: req.params.id }, select: { id: true } });
      if (!review) return res.status(404).json({ success: false, code: 404, message: 'Review not found', data: null, trace_id: traceId });
      const actions = await this.prisma.reviewModerationAction.findMany({ where: { reviewId: req.params.id }, orderBy: { createdAt: 'asc' } });
      return res.status(200).json({ success: true, code: 200, message: 'Review moderation history fetched', data: actions, trace_id: traceId });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getReviewModerationHistory');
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
        this.prisma.review.count({ where: { moderationStatus: 'HIDDEN' } }),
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
