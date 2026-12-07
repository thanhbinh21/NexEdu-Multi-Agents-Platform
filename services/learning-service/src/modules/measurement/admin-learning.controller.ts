import { Body, Controller, Get, Param, Patch, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard, UserId } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/index.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../common/http.js';
import { AdminAiOverviewClient, AdminAiOverviewClientError } from './admin-ai-overview.client.js';
import { LEARNING_JOURNEY_EVENT_TYPES } from './learning-journey.js';
import { getPublicRoadmapCatalog } from '../roadmap-knowledge/clients/course-roadmap-client.js';
import { stateAfterOfficialAnswerChange, type QaBusinessState } from '../learning/qa-lifecycle.js';

const MAX_SUMMARY_RANGE_DAYS = 366;
const activityTypes = LEARNING_JOURNEY_EVENT_TYPES.filter((type) => type !== 'ENROLLMENT_ACTIVATED');

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(160).optional(),
  status: z.string().trim().max(40).optional(),
  passed: z.enum(['true', 'false']).optional(),
  reportedOnly: z.enum(['true', 'false']).optional(),
});

const summaryRangeSchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
});

type ParsedSummaryRange =
  | { ok: true; hasRange: false }
  | { ok: true; hasRange: true; fromDate: Date; toDate: Date }
  | { ok: false };

function parseOptionalSummaryRange(query: Record<string, unknown>): ParsedSummaryRange {
  if (query.from === undefined && query.to === undefined) {
    return { ok: true, hasRange: false };
  }
  const parsed = summaryRangeSchema.safeParse({ from: query.from, to: query.to });
  if (!parsed.success) return { ok: false };
  const fromMs = Date.parse(parsed.data.from);
  const toMs = Date.parse(parsed.data.to);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs >= toMs || toMs - fromMs > MAX_SUMMARY_RANGE_DAYS * 86_400_000) {
    return { ok: false };
  }
  return { ok: true, hasRange: true, fromDate: new Date(fromMs), toDate: new Date(toMs) };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function countNonEmptyNotesInLearningState(document: unknown, learningState: unknown): number {
  if (!isPlainRecord(document) || !Array.isArray(document.placements) || !isPlainRecord(learningState) || !isPlainRecord(learningState.notes)) return 0;
  const placementIds = new Set(document.placements.flatMap((placement) =>
    isPlainRecord(placement) && typeof placement.id === 'string' ? [placement.id] : [],
  ));
  let count = 0;
  for (const [placementId, value] of Object.entries(learningState.notes)) {
    if (placementIds.has(placementId) && typeof value === 'string' && value.trim().length > 0) count += 1;
  }
  return count;
}

function countPersonalRoadmapNotes(rows: Array<{ document: unknown; learningState: unknown }>) {
  let personalRoadmapsWithNotesStock = 0;
  let totalPersonalNotesCount = 0;
  for (const row of rows) {
    const noteCount = countNonEmptyNotesInLearningState(row.document, row.learningState);
    if (noteCount > 0) {
      personalRoadmapsWithNotesStock += 1;
      totalPersonalNotesCount += noteCount;
    }
  }
  return { personalRoadmapsWithNotesStock, totalPersonalNotesCount };
}

function summarizePersonalRoadmapProgress(
  document: unknown,
  learningState: unknown,
  canonicalStatusByItemId: Map<string, string>,
) {
  const placements = isPlainRecord(document) && Array.isArray(document.placements) ? document.placements : [];
  const privateStatuses = isPlainRecord(learningState) && isPlainRecord(learningState.privateStatuses)
    ? learningState.privateStatuses
    : {};
  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  for (const placement of placements) {
    if (!isPlainRecord(placement) || !isPlainRecord(placement.ref)) continue;
    let status = 'NOT_STARTED';
    if (placement.ref.kind === 'CANONICAL' && typeof placement.ref.itemId === 'string') {
      status = canonicalStatusByItemId.get(placement.ref.itemId) ?? 'NOT_STARTED';
    } else if (placement.ref.kind === 'PRIVATE' && typeof placement.id === 'string') {
      const candidate = privateStatuses[placement.id];
      if (typeof candidate === 'string') status = candidate;
    }
    if (status === 'COMPLETED') completedCount += 1;
    else if (status === 'LEARNING' || status === 'REVIEWED') inProgressCount += 1;
    else notStartedCount += 1;
  }
  return {
    totalItems: placements.length,
    completedCount,
    inProgressCount,
    notStartedCount,
  };
}

async function fetchCanonicalCoverageSafe() {
  try {
    const catalog = await getPublicRoadmapCatalog();
    const roadmaps = catalog.dataset.roadmaps;
    const roleRoadmapsCount = roadmaps.filter((r) => r.kind === 'ROLE_BASED').length;
    const skillRoadmapsCount = roadmaps.filter((r) => r.kind === 'SKILL_BASED').length;
    return {
      available: true,
      publishedRoadmapsCount: roadmaps.length,
      roleRoadmapsCount,
      skillRoadmapsCount,
      publishedItemsCount: catalog.dataset.items.length,
    };
  } catch {
    return {
      available: false,
      publishedRoadmapsCount: 0,
      roleRoadmapsCount: 0,
      skillRoadmapsCount: 0,
      publishedItemsCount: 0,
    };
  }
}

@Controller('api/admin/learning')
@UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
export class AdminLearningController {
  constructor(private readonly prisma: PrismaService, private readonly aiOverview: AdminAiOverviewClient) {}

  @Get('summary')
  async getSummary(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const rangeResult = parseOptionalSummaryRange(req.query);
    if (!rangeResult.ok) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Khoảng thời gian chưa hợp lệ. Vui lòng chọn tối đa 366 ngày.',
        data: null,
        trace_id: traceId,
      });
    }
    const capturedAt = new Date();
    const dateFilter = rangeResult.hasRange ? { gte: rangeResult.fromDate, lt: rangeResult.toDate } : undefined;
    const observedTo = rangeResult.hasRange
      ? new Date(Math.min(rangeResult.toDate.getTime(), capturedAt.getTime()))
      : undefined;
    const hasObservedActivityWindow = !rangeResult.hasRange || (observedTo !== undefined && rangeResult.fromDate < observedTo);
    const observedDateFilter = rangeResult.hasRange && hasObservedActivityWindow && observedTo
      ? { gte: rangeResult.fromDate, lt: observedTo }
      : undefined;

    try {
      const [
        totalEnrollments,
        activeEnrollments,
        revokedEnrollments,
        activeEnrollmentsStock,
        completedCourses,
        totalCertificates,
        issuedCertificates,
        revokedCertificates,
        activePersonalRoadmaps,
        archivedPersonalRoadmaps,
        personalRoadmapsForNotes,
        totalAssessmentAttempts,
        passedAssessmentAttempts,
        roadmapItemProgressCount,
        uniqueActiveLearnersRows,
        canonicalCoverage,
      ] = await Promise.all([
        this.prisma.enrollment.count({ where: dateFilter ? { enrolledAt: dateFilter } : undefined }),
        this.prisma.enrollment.count({ where: { revokedAt: null, ...(dateFilter ? { enrolledAt: dateFilter } : {}) } }),
        this.prisma.enrollment.count({ where: { revokedAt: { not: null }, ...(dateFilter ? { enrolledAt: dateFilter } : {}) } }),
        this.prisma.enrollment.count({ where: { revokedAt: null } }),
        this.prisma.completionDecision.count({ where: { outcome: 'COMPLETED', ...(dateFilter ? { evaluatedAt: dateFilter } : {}) } }),
        this.prisma.certificate.count({ where: dateFilter ? { issuedAt: dateFilter } : undefined }),
        this.prisma.certificate.count({ where: { status: 'ISSUED', ...(dateFilter ? { issuedAt: dateFilter } : {}) } }),
        this.prisma.certificate.count({ where: { status: 'REVOKED', ...(dateFilter ? { issuedAt: dateFilter } : {}) } }),
        this.prisma.personalRoadmap.count({ where: { status: 'ACTIVE' } }),
        this.prisma.personalRoadmap.count({ where: { status: 'ARCHIVED' } }),
        this.prisma.personalRoadmap.findMany({ select: { document: true, learningState: true } }),
        this.prisma.assessmentAttempt.count({ where: dateFilter ? { startedAt: dateFilter } : undefined }),
        this.prisma.assessmentAttempt.count({ where: { isPassed: true, ...(dateFilter ? { startedAt: dateFilter } : {}) } }),
        this.prisma.roadmapItemProgress.count({ where: dateFilter ? { updatedAt: dateFilter } : undefined }),
        hasObservedActivityWindow
          ? this.prisma.learningJourneyEvent.findMany({
              where: {
                eventType: { in: activityTypes },
                ...(observedDateFilter ? { occurredAt: observedDateFilter } : {}),
              },
              distinct: ['userId'],
              select: { userId: true },
            })
          : Promise.resolve([]),
        fetchCanonicalCoverageSafe(),
      ]);

      const { personalRoadmapsWithNotesStock, totalPersonalNotesCount } = countPersonalRoadmapNotes(personalRoadmapsForNotes);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải tổng quan hoạt động học tập.',
        data: {
          totalEnrollments,
          newEnrollmentsInRange: totalEnrollments,
          activeEnrollments,
          activeEnrollmentsStock,
          revokedEnrollments,
          completedCourses,
          totalCertificates,
          issuedCertificates,
          revokedCertificates,
          activePersonalRoadmaps,
          archivedPersonalRoadmaps,
          personalRoadmapsWithNotesStock,
          totalPersonalNotesCount,
          totalAssessmentAttempts,
          passedAssessmentAttempts,
          roadmapItemProgressCount,
          uniqueActiveLearners: uniqueActiveLearnersRows.length,
          canonicalCoverage,
          range: rangeResult.hasRange
            ? { from: rangeResult.fromDate.toISOString(), to: rangeResult.toDate.toISOString() }
            : null,
          capturedAt: capturedAt.toISOString(),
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
    const { page, limit, search, status, reportedOnly } = parsed.data;
    const where: Record<string, unknown> = { deletedAt: null };
    if (reportedOnly === 'true') {
      where.reports = { some: {} };
    }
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
        await tx.$queryRaw`SELECT id FROM questions WHERE id = ${existing.questionId} FOR UPDATE`;
        const answer = await tx.answer.update({
          where: { id: answerId },
          data: { isHidden: hide, hiddenReason: hide ? parsed.data.reason : null },
        });
        const question = await tx.question.findUnique({ where: { id: existing.questionId } });
        if (question?.visibility === 'COURSE') {
          const count = await tx.answer.count({ where: { questionId: question.id, isOfficialAnswer: true, isHidden: false, deletedAt: null } });
          const state = stateAfterOfficialAnswerChange(question.state as QaBusinessState, count > 0);
          await tx.question.update({ where: { id: question.id }, data: { state, isAnswered: count > 0 } });
        }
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
        await tx.$queryRaw`SELECT id FROM questions WHERE id = ${id} FOR UPDATE`;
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

  @Get('learners')
  async listLearners(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = paginationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn danh sách người học chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }
    const { page, limit, search } = parsed.data;
    const escapedSearch = search ? `%${search.replace(/[\\%_]/g, '\\$&')}%` : null;
    const filterSql = escapedSearch
      ? Prisma.sql`WHERE user_id ILIKE ${escapedSearch} ESCAPE '\'`
      : Prisma.empty;

    try {
      const totalRows = await this.prisma.$queryRaw<Array<{ total: bigint }>>`
        WITH all_learners AS (
          SELECT user_id FROM enrollments
          UNION
          SELECT owner_id AS user_id FROM personal_roadmaps
          UNION
          SELECT user_id FROM roadmap_item_progress
        )
        SELECT COUNT(*)::bigint AS total
        FROM all_learners
        ${filterSql}
      `;
      const total = Number(totalRows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const skip = (page - 1) * limit;

      if (total === 0 || skip >= total) {
        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Đã tải danh sách tổng hợp theo người học.',
          data: {
            items: [],
            pagination: { page, limit, total, totalPages },
          },
          trace_id: traceId,
        });
      }

      const pageUsers = await this.prisma.$queryRaw<Array<{ userId: string; lastActivityAt: Date }>>`
        WITH all_activity AS (
          SELECT user_id, enrolled_at AS activity_at FROM enrollments
          UNION ALL
          SELECT owner_id AS user_id, updated_at AS activity_at FROM personal_roadmaps
          UNION ALL
          SELECT user_id, updated_at AS activity_at FROM roadmap_item_progress
        )
        SELECT user_id AS "userId", MAX(activity_at) AS "lastActivityAt"
        FROM all_activity
        ${filterSql}
        GROUP BY user_id
        ORDER BY MAX(activity_at) DESC, user_id ASC
        LIMIT ${limit} OFFSET ${skip}
      `;

      const userIds = pageUsers.map((row) => row.userId);
      const [enrollments, personalRoadmaps, roadmapProgressCounts] = await Promise.all([
        this.prisma.enrollment.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, revokedAt: true },
        }),
        this.prisma.personalRoadmap.findMany({
          where: { ownerId: { in: userIds } },
          select: { ownerId: true, status: true, document: true, learningState: true },
        }),
        this.prisma.roadmapItemProgress.groupBy({
          by: ['userId', 'status'],
          where: { userId: { in: userIds } },
          _count: { _all: true },
        }),
      ]);

      const enrollmentStats = new Map<string, { active: number; revoked: number; total: number }>();
      for (const row of enrollments) {
        const entry = enrollmentStats.get(row.userId) ?? { active: 0, revoked: 0, total: 0 };
        entry.total += 1;
        if (row.revokedAt) entry.revoked += 1;
        else entry.active += 1;
        enrollmentStats.set(row.userId, entry);
      }

      const roadmapStats = new Map<string, { total: number; active: number; archived: number; notesCount: number }>();
      for (const row of personalRoadmaps) {
        const entry = roadmapStats.get(row.ownerId) ?? { total: 0, active: 0, archived: 0, notesCount: 0 };
        entry.total += 1;
        if (row.status === 'ACTIVE') entry.active += 1;
        else if (row.status === 'ARCHIVED') entry.archived += 1;
        entry.notesCount += countNonEmptyNotesInLearningState(row.document, row.learningState);
        roadmapStats.set(row.ownerId, entry);
      }

      const progressStats = new Map<string, { completed: number; inProgress: number }>();
      for (const row of roadmapProgressCounts) {
        const entry = progressStats.get(row.userId) ?? { completed: 0, inProgress: 0 };
        const count = row._count._all;
        if (row.status === 'COMPLETED') entry.completed += count;
        else if (row.status === 'LEARNING' || row.status === 'REVIEWED') entry.inProgress += count;
        progressStats.set(row.userId, entry);
      }

      const items = pageUsers.map((user) => {
        const enr = enrollmentStats.get(user.userId) ?? { active: 0, revoked: 0, total: 0 };
        const rm = roadmapStats.get(user.userId) ?? { total: 0, active: 0, archived: 0, notesCount: 0 };
        const prog = progressStats.get(user.userId) ?? { completed: 0, inProgress: 0 };
        return {
          userId: user.userId,
          lastActivityAt: new Date(user.lastActivityAt).toISOString(),
          activeEnrollmentsCount: enr.active,
          revokedEnrollmentsCount: enr.revoked,
          totalEnrollmentsCount: enr.total,
          personalRoadmapsCount: rm.total,
          activePersonalRoadmapsCount: rm.active,
          archivedPersonalRoadmapsCount: rm.archived,
          completedRoadmapItemsCount: prog.completed,
          inProgressRoadmapItemsCount: prog.inProgress,
          personalNotesCount: rm.notesCount,
        };
      });

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách tổng hợp theo người học.',
        data: {
          items,
          pagination: { page, limit, total, totalPages },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_learners_unavailable', traceId }, 'Learning learners query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải danh sách người học. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('learners/:userId')
  async getLearnerDetail(@Param('userId') userId: string, @Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const cleanUserId = userId.trim();
    if (!cleanUserId || cleanUserId.length > 160) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Mã người học chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const [enrollments, personalRoadmaps, itemProgresses] = await Promise.all([
        this.prisma.enrollment.findMany({
          where: { userId: cleanUserId },
          orderBy: [{ enrolledAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            courseId: true,
            courseVersionId: true,
            enrolledAt: true,
            revokedAt: true,
            revocationReason: true,
            _count: { select: { lessonProgresses: true } },
          },
        }),
        this.prisma.personalRoadmap.findMany({
          where: { ownerId: cleanUserId },
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            title: true,
            sourceRoadmapId: true,
            status: true,
            revision: true,
            createdAt: true,
            updatedAt: true,
            archivedAt: true,
            document: true,
            learningState: true,
          },
        }),
        this.prisma.roadmapItemProgress.findMany({
          where: { userId: cleanUserId },
          select: { itemId: true, status: true, updatedAt: true },
        }),
      ]);

      const canonicalStatusByItemId = new Map(itemProgresses.map((row) => [row.itemId, row.status]));
      let completedCount = 0;
      let learningCount = 0;
      let reviewedCount = 0;
      for (const row of itemProgresses) {
        if (row.status === 'COMPLETED') completedCount += 1;
        else if (row.status === 'LEARNING') learningCount += 1;
        else if (row.status === 'REVIEWED') reviewedCount += 1;
      }

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải hồ sơ học tập của người học.',
        data: {
          userId: cleanUserId,
          enrollments: enrollments.map((row) => ({
            id: row.id,
            courseId: row.courseId,
            courseVersionId: row.courseVersionId,
            enrolledAt: new Date(row.enrolledAt).toISOString(),
            revokedAt: row.revokedAt ? new Date(row.revokedAt).toISOString() : null,
            revocationReason: row.revocationReason,
            lessonProgressesCount: row._count.lessonProgresses,
          })),
          personalRoadmaps: personalRoadmaps.map((plan) => ({
            id: plan.id,
            title: plan.title,
            sourceRoadmapId: plan.sourceRoadmapId,
            status: plan.status,
            revision: plan.revision,
            createdAt: new Date(plan.createdAt).toISOString(),
            updatedAt: new Date(plan.updatedAt).toISOString(),
            archivedAt: plan.archivedAt ? new Date(plan.archivedAt).toISOString() : null,
            notesCount: countNonEmptyNotesInLearningState(plan.document, plan.learningState),
            itemProgressSummary: summarizePersonalRoadmapProgress(plan.document, plan.learningState, canonicalStatusByItemId),
          })),
          roadmapItemProgressSummary: {
            completedCount,
            inProgressCount: learningCount + reviewedCount,
            learningCount,
            reviewedCount,
            totalTrackedCount: itemProgresses.length,
          },
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.learning_learner_detail_unavailable', traceId }, 'Learner detail query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải hồ sơ học tập của người học. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('ai-overview')
  async getAiOverview(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const data = await this.aiOverview.get({
        userId: req.user?.userId || readHeaderValue(req.headers['x-user-id']),
        userRole: req.user?.userRole || readHeaderValue(req.headers['x-user-role']),
        traceId,
      });
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Loaded AI and Agent overview.',
        data,
        trace_id: traceId,
      });
    } catch (error) {
      logger.warn({ event: 'admin.learning_ai_overview_unavailable', traceId }, 'AI overview query failed');
      const status = error instanceof AdminAiOverviewClientError && error.statusCode === 403 ? 403 : 503;
      return res.status(status).json({
        success: false,
        code: status,
        message: status === 403 ? 'Account cannot read the AI overview.' : 'AI overview is temporarily unavailable.',
        data: null,
        trace_id: traceId,
      });
    }
  }
}
