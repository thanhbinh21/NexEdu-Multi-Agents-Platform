import { Body, Controller, Get, Param, Patch, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard, UserId } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../common/http.js';

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(160).optional(),
  status: z.string().trim().max(40).optional(),
  passed: z.enum(['true', 'false']).optional(),
});

@Controller('api/admin/learning')
@UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
export class AdminLearningController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  async getSummary(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const rawFrom = typeof req.query.from === 'string' ? new Date(req.query.from) : null;
    const rawTo = typeof req.query.to === 'string' ? new Date(req.query.to) : null;
    const hasRange = Boolean(rawFrom && rawTo && !Number.isNaN(rawFrom.getTime()) && !Number.isNaN(rawTo.getTime()) && rawTo.getTime() > rawFrom.getTime());
    const dateFilter = hasRange ? { gte: rawFrom!, lt: rawTo! } : undefined;
    try {
      const [
        totalEnrollments,
        activeEnrollments,
        revokedEnrollments,
        completedCourses,
        totalCertificates,
        issuedCertificates,
        revokedCertificates,
        activePersonalRoadmaps,
        archivedPersonalRoadmaps,
        totalAssessmentAttempts,
        passedAssessmentAttempts,
        roadmapItemProgressCount,
        uniqueActiveLearnersRows,
      ] = await Promise.all([
        this.prisma.enrollment.count({ where: dateFilter ? { enrolledAt: dateFilter } : undefined }),
        this.prisma.enrollment.count({ where: { revokedAt: null, ...(dateFilter ? { enrolledAt: dateFilter } : {}) } }),
        this.prisma.enrollment.count({ where: { revokedAt: { not: null }, ...(dateFilter ? { enrolledAt: dateFilter } : {}) } }),
        this.prisma.completionDecision.count({ where: { outcome: 'COMPLETED', ...(dateFilter ? { decidedAt: dateFilter } : {}) } }),
        this.prisma.certificate.count({ where: dateFilter ? { issuedAt: dateFilter } : undefined }),
        this.prisma.certificate.count({ where: { status: 'ISSUED', ...(dateFilter ? { issuedAt: dateFilter } : {}) } }),
        this.prisma.certificate.count({ where: { status: 'REVOKED', ...(dateFilter ? { issuedAt: dateFilter } : {}) } }),
        this.prisma.personalRoadmap.count({ where: { status: 'ACTIVE' } }),
        this.prisma.personalRoadmap.count({ where: { status: 'ARCHIVED' } }),
        this.prisma.assessmentAttempt.count({ where: dateFilter ? { startedAt: dateFilter } : undefined }),
        this.prisma.assessmentAttempt.count({ where: { isPassed: true, ...(dateFilter ? { startedAt: dateFilter } : {}) } }),
        this.prisma.roadmapItemProgress.count({ where: dateFilter ? { updatedAt: dateFilter } : undefined }),
        this.prisma.lessonProgress.findMany({
          where: dateFilter ? { updatedAt: dateFilter } : undefined,
          distinct: ['userId'],
          select: { userId: true },
        }),
      ]);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải tổng quan hoạt động học tập.',
        data: {
          totalEnrollments,
          activeEnrollments,
          revokedEnrollments,
          completedCourses,
          totalCertificates,
          issuedCertificates,
          revokedCertificates,
          activePersonalRoadmaps,
          archivedPersonalRoadmaps,
          totalAssessmentAttempts,
          passedAssessmentAttempts,
          roadmapItemProgressCount,
          uniqueActiveLearners: uniqueActiveLearnersRows.length,
          range: hasRange ? { from: rawFrom!.toISOString(), to: rawTo!.toISOString() } : null,
          capturedAt: new Date().toISOString(),
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_summary_unavailable', traceId }, 'Learning admin summary failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải tổng quan học tập. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('enrollments')
  async listEnrollments(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = paginationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn ghi danh chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }
    const { page, limit, search, status } = parsed.data;
    const where: Record<string, unknown> = {};
    if (status === 'ACTIVE') where.revokedAt = null;
    else if (status === 'REVOKED') where.revokedAt = { not: null };
    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { userId: { contains: search, mode: 'insensitive' } },
        { courseId: { contains: search, mode: 'insensitive' } },
      ];
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.enrollment.findMany({
          where,
          orderBy: [{ enrolledAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            userId: true,
            courseId: true,
            courseVersionId: true,
            orderId: true,
            enrolledAt: true,
            revokedAt: true,
            revocationReason: true,
            _count: {
              select: {
                lessonProgresses: true,
                assessmentAttempts: true,
                certificates: true,
              },
            },
          },
        }),
        this.prisma.enrollment.count({ where }),
      ]);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách ghi danh.',
        data: {
          items,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_enrollments_unavailable', traceId }, 'Learning enrollments query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải danh sách ghi danh. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('enrollments/:id')
  async getEnrollmentDetail(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { id },
        include: {
          lessonProgresses: {
            orderBy: { updatedAt: 'desc' },
            take: 30,
            select: { id: true, lessonId: true, isCompleted: true, updatedAt: true },
          },
          assessmentAttempts: {
            orderBy: { startedAt: 'desc' },
            take: 20,
            select: { id: true, attemptNumber: true, status: true, percentage: true, isPassed: true, startedAt: true, submittedAt: true },
          },
          certificates: {
            orderBy: { issuedAt: 'desc' },
            select: { id: true, certificateNumber: true, status: true, issuedAt: true, revokedAt: true, revokeReason: true },
          },
        },
      });
      if (!enrollment) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy bản ghi danh.', data: null, trace_id: traceId });
      }
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải chi tiết ghi danh.',
        data: enrollment,
        trace_id: traceId,
      });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải chi tiết ghi danh.', data: null, trace_id: traceId });
    }
  }

  @Get('personal-roadmaps')
  async listPersonalRoadmaps(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = paginationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn My Roadmap chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }
    const { page, limit, search, status } = parsed.data;
    const where: Record<string, unknown> = {};
    if (status === 'ACTIVE' || status === 'ARCHIVED') where.status = status;
    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { ownerId: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
        { sourceRoadmapId: { contains: search, mode: 'insensitive' } },
      ];
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.personalRoadmap.findMany({
          where,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            ownerId: true,
            title: true,
            sourceRoadmapId: true,
            status: true,
            revision: true,
            createdAt: true,
            updatedAt: true,
            archivedAt: true,
          },
        }),
        this.prisma.personalRoadmap.count({ where }),
      ]);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách My Roadmap.',
        data: {
          items,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_roadmaps_unavailable', traceId }, 'Personal roadmaps query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải danh sách My Roadmap. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('assessments')
  async listAssessments(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = paginationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn đánh giá chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }
    const { page, limit, search, passed } = parsed.data;
    const where: Record<string, unknown> = {};
    if (passed === 'true') where.isPassed = true;
    else if (passed === 'false') where.isPassed = false;
    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { enrollmentId: { contains: search, mode: 'insensitive' } },
        { enrollment: { userId: { contains: search, mode: 'insensitive' } } },
        { enrollment: { courseId: { contains: search, mode: 'insensitive' } } },
      ];
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.assessmentAttempt.findMany({
          where,
          orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            enrollmentId: true,
            assessmentVersionId: true,
            attemptNumber: true,
            status: true,
            scoreEarned: true,
            totalPoints: true,
            percentage: true,
            isPassed: true,
            startedAt: true,
            submittedAt: true,
            enrollment: {
              select: {
                userId: true,
                courseId: true,
              },
            },
          },
        }),
        this.prisma.assessmentAttempt.count({ where }),
      ]);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách lượt đánh giá.',
        data: {
          items,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_assessments_unavailable', traceId }, 'Assessments query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải danh sách đánh giá. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('certificates')
  async listCertificates(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = paginationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn chứng chỉ chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }
    const { page, limit, search, status } = parsed.data;
    const where: Record<string, unknown> = {};
    if (status === 'ISSUED' || status === 'REVOKED') where.status = status;
    if (search) {
      where.OR = [
        { certificateNumber: { contains: search, mode: 'insensitive' } },
        { userId: { contains: search, mode: 'insensitive' } },
        { recipientName: { contains: search, mode: 'insensitive' } },
        { courseTitle: { contains: search, mode: 'insensitive' } },
      ];
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.certificate.findMany({
          where,
          orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            certificateNumber: true,
            certificateType: true,
            userId: true,
            courseId: true,
            creatorPathSlug: true,
            status: true,
            recipientName: true,
            courseTitle: true,
            issuedAt: true,
            revokedAt: true,
            revokeReason: true,
          },
        }),
        this.prisma.certificate.count({ where }),
      ]);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải sổ đăng ký chứng chỉ.',
        data: {
          items,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_certificates_unavailable', traceId }, 'Certificates query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải sổ chứng chỉ. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('qa')
  async listQaQuestions(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = paginationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn Hỏi đáp chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }
    const { page, limit, search, status } = parsed.data;
    const where: Record<string, unknown> = { deletedAt: null };
    if (status === 'VISIBLE') {
      where.isHidden = false;
      where.lockedAt = null;
    } else if (status === 'HIDDEN') {
      where.isHidden = true;
    } else if (status === 'LOCKED') {
      where.lockedAt = { not: null };
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } },
        { userId: { contains: search, mode: 'insensitive' } },
        { courseId: { contains: search, mode: 'insensitive' } },
      ];
    }

    try {
      const [rows, total] = await Promise.all([
        this.prisma.question.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            courseId: true,
            lessonId: true,
            userId: true,
            title: true,
            content: true,
            kind: true,
            visibility: true,
            isAnswered: true,
            isHidden: true,
            hiddenReason: true,
            lockedAt: true,
            lockedReason: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: { answers: true, reports: true },
            },
          },
        }),
        this.prisma.question.count({ where }),
      ]);

      const items = rows.map((row) => ({
        ...row,
        content: row.content.length > 240 ? `${row.content.slice(0, 240)}…` : row.content,
      }));

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách Hỏi đáp.',
        data: {
          items,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_qa_unavailable', traceId }, 'Q&A list query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải danh sách Hỏi đáp. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('qa/:id')
  async getQaDetail(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const question = await this.prisma.question.findUnique({
        where: { id },
        include: {
          answers: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              userId: true,
              userRole: true,
              content: true,
              isInstructor: true,
              isHidden: true,
              hiddenReason: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          moderationActions: {
            orderBy: { createdAt: 'desc' },
            take: 30,
          },
        },
      });
      if (!question || question.deletedAt) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu hỏi.', data: null, trace_id: traceId });
      }
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải chi tiết câu hỏi và trả lời.',
        data: { ...question, moderationHistory: question.moderationActions },
        trace_id: traceId,
      });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải chi tiết Hỏi đáp.', data: null, trace_id: traceId });
    }
  }

  @Patch('qa/answers/:answerId/moderate')
  async moderateQaAnswer(
    @Param('answerId') answerId: string,
    @Body() body: unknown,
    @UserId() adminId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = z.object({
      action: z.enum(['HIDE', 'UNHIDE']),
      reason: z.string().trim().min(5).max(500),
    }).safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, code: 400, message: 'Hành động hoặc lý do chưa hợp lệ (tối thiểu 5 ký tự).', data: null, trace_id: traceId });
    }
    try {
      const existing = await this.prisma.answer.findUnique({ where: { id: answerId }, select: { id: true, questionId: true, deletedAt: true } });
      if (!existing || existing.deletedAt) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu trả lời.', data: null, trace_id: traceId });
      }
      const hide = parsed.data.action === 'HIDE';
      const updated = await this.prisma.$transaction(async (tx) => {
        const answer = await tx.answer.update({
          where: { id: answerId },
          data: { isHidden: hide, hiddenReason: hide ? parsed.data.reason : null },
        });
        await tx.communityModerationAction.create({
          data: {
            questionId: existing.questionId,
            actorId: adminId,
            action: `ANSWER_${parsed.data.action}`,
            reason: parsed.data.reason,
          },
        });
        return answer;
      });
      return res.status(200).json({
        success: true,
        code: 200,
        message: hide ? 'Đã ẩn câu trả lời.' : 'Đã hiện lại câu trả lời.',
        data: updated,
        trace_id: traceId,
      });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể cập nhật kiểm duyệt câu trả lời.', data: null, trace_id: traceId });
    }
  }

  @Patch('qa/:id/moderate')
  async moderateQaQuestion(
    @Param('id') id: string,
    @Body() body: unknown,
    @UserId() adminId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const schema = z.object({
      action: z.enum(['HIDE', 'UNHIDE', 'LOCK', 'UNLOCK']),
      reason: z.string().trim().min(5).max(500),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Hành động hoặc lý do kiểm duyệt chưa hợp lệ (tối thiểu 5 ký tự).',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const existing = await this.prisma.question.findUnique({
        where: { id },
        select: { id: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt) {
        return res.status(404).json({
          success: false,
          code: 404,
          message: 'Không tìm thấy câu hỏi cần kiểm duyệt.',
          data: null,
          trace_id: traceId,
        });
      }

      const { action, reason } = parsed.data;
      const updateData: Record<string, unknown> = {};
      if (action === 'HIDE') {
        updateData.isHidden = true;
        updateData.hiddenReason = reason;
      } else if (action === 'UNHIDE') {
        updateData.isHidden = false;
        updateData.hiddenReason = null;
      } else if (action === 'LOCK') {
        updateData.lockedAt = new Date();
        updateData.lockedReason = reason;
      } else if (action === 'UNLOCK') {
        updateData.lockedAt = null;
        updateData.lockedReason = null;
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const question = await tx.question.update({
          where: { id },
          data: updateData,
          select: {
            id: true,
            courseId: true,
            lessonId: true,
            userId: true,
            title: true,
            content: true,
            kind: true,
            visibility: true,
            isAnswered: true,
            isHidden: true,
            hiddenReason: true,
            lockedAt: true,
            lockedReason: true,
            createdAt: true,
            updatedAt: true,
            _count: { select: { answers: true, reports: true } },
          },
        });

        await tx.communityModerationAction.create({
          data: {
            questionId: id,
            actorId: adminId,
            action,
            reason,
          },
        });

        return question;
      });

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã cập nhật trạng thái kiểm duyệt câu hỏi.',
        data: {
          ...updated,
          content: updated.content.length > 240 ? `${updated.content.slice(0, 240)}…` : updated.content,
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_qa_moderate_failed', traceId }, 'Q&A moderation failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể cập nhật kiểm duyệt câu hỏi. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('ai-overview')
  async getAiOverview(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const [
        totalOperatorTasks,
        activeOperatorTasks,
        completedOperatorTasks,
        failedOperatorTasks,
        totalUsageAttempts,
        unknownUsageAttempts,
        totalCompanionConversations,
        recentTasks,
        recentUsageRaw,
      ] = await Promise.all([
        this.prisma.learningOperatorTask.count(),
        this.prisma.learningOperatorTask.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } }),
        this.prisma.learningOperatorTask.count({ where: { status: 'COMPLETED' } }),
        this.prisma.learningOperatorTask.count({ where: { status: { in: ['FAILED', 'CANCELLED', 'HELD'] } } }),
        this.prisma.learningOperatorUsageAttempt.count(),
        this.prisma.learningOperatorUsageAttempt.count({ where: { status: 'UNKNOWN' } }),
        this.prisma.learningCompanionConversation.count(),
        this.prisma.learningOperatorTask.findMany({
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: 20,
          select: {
            id: true,
            ownerId: true,
            kind: true,
            status: true,
            executionMode: true,
            taskRevision: true,
            consentVersion: true,
            acceptedAt: true,
            updatedAt: true,
          },
        }),
        this.prisma.learningOperatorUsageAttempt.findMany({
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 20,
          select: {
            id: true,
            taskId: true,
            attemptNumber: true,
            profileVersion: true,
            status: true,
            outcome: true,
            reservedUsdMicros: true,
            actualUsdMicros: true,
            createdAt: true,
            settledAt: true,
          },
        }),
      ]);

      const recentUsage = recentUsageRaw.map((row) => ({
        ...row,
        reservedUsdMicros: row.reservedUsdMicros.toString(),
        actualUsdMicros: row.actualUsdMicros !== null ? row.actualUsdMicros.toString() : null,
      }));

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải tổng quan AI & Agents.',
        data: {
          totalOperatorTasks,
          activeOperatorTasks,
          completedOperatorTasks,
          failedOperatorTasks,
          totalUsageAttempts,
          unknownUsageAttempts,
          totalCompanionConversations,
          recentTasks,
          recentUsage,
          capturedAt: new Date().toISOString(),
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_ai_overview_unavailable', traceId }, 'AI overview query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải tổng quan AI & Agents. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }
}
