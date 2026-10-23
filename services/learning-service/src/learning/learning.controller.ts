import { Controller, Get, Patch, Post, Put, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { creatorAllowsDedicatedQa } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { getCourseById, getLessonById, getCourseVersionById, type CourseVersionInfo } from '../lib/course-client.js';
import { checkCreatorMutationEligibility, getUsersBatch } from '../lib/auth-client.js';
import { AdminGuard, AuthGuard, InternalGuard, InternalScopes, hashEvidence } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../common/http.js';
import { CompletionService } from './completion.service.js';
import { computeEvidenceHash, validateLessonCompletionEvidence } from './lesson-evidence.js';
import { enqueueQaAnswerCreatedOutbox, enqueueQaQuestionCreatedOutbox } from '../lib/outbox.js';
import {
  deriveLearnerReportStatus,
  getLearnerAttention,
  matchesLearnerReportFilter,
  normalizeLearnerReportQuery,
} from './learner-report.js';
import { recordLearningJourneyEvent } from '../metrics/learning-journey.js';
import { getPaymentEntitlementEvidence, type PaymentEntitlementEvidence } from '../lib/payment-client.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

type RestoreEnrollmentRequest = {
  userId: string;
  courseId: string;
  courseVersionId: string;
  expectedRevokedAt: string;
  reason: string;
  idempotencyKey: string;
};

type RestoreEnrollmentEvidence =
  | { type: 'FREE_ORDER'; orderId: string; courseVersionPrice: number }
  | ({ type: 'PAYMENT' } & PaymentEntitlementEvidence);

class RestoreEnrollmentConflictError extends Error {}
class CourseFaqConflictError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
    && hour <= 23
    && minute <= 59
    && second <= 59
    && Number.isFinite(Date.parse(value));
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function matchesRestoreEnrollmentAudit(
  audit: unknown,
  actorId: string,
  request: RestoreEnrollmentRequest,
): audit is { result: Record<string, unknown> } {
  if (
    !isRecord(audit)
    || audit.action !== 'RESTORE_ENROLLMENT'
    || audit.resourceType !== 'ENROLLMENT'
    || audit.actorId !== actorId
    || !isRecord(audit.request)
    || !isRecord(audit.result)
    || audit.result.outcome !== 'RESTORED'
    || audit.result.userId !== request.userId
    || audit.result.courseId !== request.courseId
    || audit.result.courseVersionId !== request.courseVersionId
    || typeof audit.result.enrollmentId !== 'string'
    || audit.resourceId !== audit.result.enrollmentId
  ) {
    return false;
  }
  const stored = audit.request;
  const fields = Object.keys(request) as Array<keyof RestoreEnrollmentRequest>;
  return Object.keys(stored).length === fields.length
    && fields.every((field) => stored[field] === request[field]);
}

function isPrismaUniqueConflict(error: unknown): boolean {
  return isRecord(error) && error.code === 'P2002';
}

function isLegacyQaPolicy(version: CourseVersionInfo | null | undefined): boolean {
  return Boolean(version
    && (version.creatorContent === null || version.creatorContent === undefined)
    && (version.completionPolicy?.supportPromise === null || version.completionPolicy?.supportPromise === undefined));
}

function versionContainsLesson(version: CourseVersionInfo, lessonId: string): boolean {
  return version.sections.some((section) => section.lessons.some((lesson) =>
    lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
  ));
}

function maskPublicName(name: string | null): string | null {
  if (!name) return null;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ? `${parts[0][0]}***` : null;
  return `${parts[0]} ${parts.slice(1).map((part) => `${part[0]}.`).join(' ')}`;
}

@Controller()
export class LearningController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completionService: CompletionService,
  ) {}

  private async authorizeCourseFaqMutation(courseId: string, userId: string, userRole: string, traceId: string): Promise<{
    allowed: boolean;
    statusCode: number;
    message: string;
    isAdmin: boolean;
    course?: Awaited<ReturnType<typeof getCourseById>>;
  }> {
    if (userRole === 'ADMIN') return { allowed: true, statusCode: 200, message: 'Admin', isAdmin: true };
    if (userRole !== 'CREATOR') {
      return { allowed: false, statusCode: 403, message: 'Chỉ Creator sở hữu Course hoặc Admin được biên tập FAQ', isAdmin: false };
    }

    let course;
    try {
      course = await getCourseById(courseId, { throwOnUnavailable: true });
    } catch {
      return { allowed: false, statusCode: 503, message: 'Course owner is unavailable; retry FAQ editing', isAdmin: false };
    }
    if (!course) return { allowed: false, statusCode: 404, message: 'Course not found', isAdmin: false };
    if (course.instructorId !== userId) {
      return { allowed: false, statusCode: 403, message: 'Bạn không sở hữu Course này', isAdmin: false, course };
    }

    const eligibility = await checkCreatorMutationEligibility(userId, userRole, traceId);
    if (!eligibility.allowed) {
      return { allowed: false, statusCode: eligibility.statusCode, message: eligibility.message, isAdmin: false, course };
    }
    return { allowed: true, statusCode: 200, message: 'Owner', isAdmin: false, course };
  }

  private async resolveFaqCourseVersion(courseId: string, courseVersionId: string, traceId: string): Promise<{
    version?: CourseVersionInfo;
    error?: { statusCode: number; message: string };
  }> {
    let version: CourseVersionInfo | null;
    try {
      version = await getCourseVersionById(courseVersionId, { throwOnUnavailable: true });
    } catch {
      return { error: { statusCode: 503, message: 'CourseVersion owner is unavailable; retry FAQ editing' } };
    }
    if (!version || version.courseId !== courseId) {
      return { error: { statusCode: 404, message: 'CourseVersion not found' } };
    }
    return { version };
  }

  private async validateCourseFaqSource(params: {
    courseId: string;
    courseVersionId: string;
    sourceQuestionId?: string | null;
    sourceAnswerId?: string | null;
  }): Promise<boolean> {
    const { courseId, courseVersionId, sourceQuestionId, sourceAnswerId } = params;
    if (!sourceQuestionId && !sourceAnswerId) return true;
    if (!sourceQuestionId || !sourceAnswerId) return false;

    const question = await this.prisma.question.findFirst({
      where: {
        id: sourceQuestionId,
        courseId,
        courseVersionId,
        visibility: 'COURSE',
        isHidden: false,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!question) return false;
    const answer = await this.prisma.answer.findFirst({
      where: {
        id: sourceAnswerId,
        questionId: sourceQuestionId,
        isInstructor: true,
        isHidden: false,
        deletedAt: null,
      },
      select: { id: true },
    });
    return Boolean(answer);
  }

  private async annotateCourseFaqSources(faqs: Array<Record<string, any>>): Promise<Array<Record<string, any>>> {
    const sourcedFaqs = faqs.filter((faq) => faq.sourceQuestionId || faq.sourceAnswerId);
    if (sourcedFaqs.length === 0) return faqs.map((faq) => ({ ...faq, sourceAvailable: true }));
    const questionIds = Array.from(new Set(sourcedFaqs.flatMap((faq) => faq.sourceQuestionId ? [faq.sourceQuestionId] : [])));
    const answerIds = Array.from(new Set(sourcedFaqs.flatMap((faq) => faq.sourceAnswerId ? [faq.sourceAnswerId] : [])));
    const [questions, answers] = await Promise.all([
      this.prisma.question.findMany({
        where: { id: { in: questionIds }, visibility: 'COURSE', isHidden: false, deletedAt: null },
        select: { id: true, courseId: true, courseVersionId: true },
      }),
      this.prisma.answer.findMany({
        where: { id: { in: answerIds }, isInstructor: true, isHidden: false, deletedAt: null },
        select: { id: true, questionId: true },
      }),
    ]);
    const questionById = new Map(questions.map((question: any) => [question.id, question]));
    const answerById = new Map(answers.map((answer: any) => [answer.id, answer]));
    return faqs.map((faq) => {
      if (!faq.sourceQuestionId && !faq.sourceAnswerId) return { ...faq, sourceAvailable: true };
      const question = questionById.get(faq.sourceQuestionId);
      const answer = answerById.get(faq.sourceAnswerId);
      const sourceAvailable = Boolean(question && answer
        && question.courseId === faq.courseId
        && question.courseVersionId === faq.courseVersionId
        && answer.questionId === faq.sourceQuestionId);
      return { ...faq, sourceAvailable };
    });
  }

  private toCourseFaqDto(faq: Record<string, any>, editorView: boolean) {
    return {
      id: faq.id,
      courseId: faq.courseId,
      courseVersionId: faq.courseVersionId,
      lessonId: faq.lessonId ?? null,
      question: faq.question,
      answer: faq.answer,
      revision: faq.revision,
      displayOrder: faq.displayOrder,
      isPublished: faq.isPublished,
      isHidden: Boolean(faq.hiddenAt),
      updatedAt: faq.updatedAt instanceof Date ? faq.updatedAt.toISOString() : faq.updatedAt,
      ...(editorView ? {
        sourceAvailable: faq.sourceAvailable ?? true,
        sourceQuestionId: faq.sourceQuestionId ?? null,
        sourceAnswerId: faq.sourceAnswerId ?? null,
      } : {}),
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async issueCertificateIfEligible(params: {
    userId: string;
    courseId: string;
    enrollmentId: string;
    totalLessons: number;
    courseVersionId?: string | null;
  }) {
    const { enrollmentId, totalLessons, courseVersionId } = params;
    if (!courseVersionId) {
      return {
        issued: false,
        certificates: [],
        completion: { totalLessons, completedLessons: 0, progressPercent: 0, isCompleted: false },
        reason: 'ENROLLMENT_VERSION_NOT_PINNED',
        quizResult: null,
      };
    }
    const result = await this.completionService.reconcileEnrollment(enrollmentId);
    const evidence = result.decision.evidenceSummary as {
      completedLessonKeys?: string[];
    };
    const completedLessons = evidence.completedLessonKeys?.length ?? 0;
    const isCompleted = result.decision.outcome === 'COMPLETED';
    return {
      issued: Boolean(result.certificate),
      certificates: result.certificate ? [result.certificate] : [],
      completion: {
        totalLessons,
        completedLessons,
        progressPercent: totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0,
        isCompleted,
      },
      reason: isCompleted ? 'COMPLETED' : 'MISSING_REQUIREMENTS',
      quizResult: null,
      decision: result.decision,
    };
  }

  // ─── Controllers ─────────────────────────────────────────────────────────────

  @Get('api/learn/:courseId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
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
        getCourseById(courseId, { throwOnUnavailable: true }),
      ]);

      if (!course) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy khóa học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (course.servingStatus !== 'AVAILABLE' && course.servingStatus !== 'UNAVAILABLE') {
        throw new ServiceUnavailableException('Course serving status is unavailable');
      }

      const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      const hasActiveLearnerPin = Boolean(enrollment && !enrollment.revokedAt && enrollment.courseVersionId && course.servingStatus === 'AVAILABLE');
      let canPreviewAsOwnerOrAdmin = actorRole === 'ADMIN';
      if (!canPreviewAsOwnerOrAdmin
        && !hasActiveLearnerPin
        && course.instructorId === userId
        && actorRole === 'CREATOR') {
        const eligibility = await checkCreatorMutationEligibility(userId, actorRole, traceId);
        if (!eligibility.allowed && eligibility.statusCode === 503) {
          throw new ServiceUnavailableException(eligibility.message);
        }
        canPreviewAsOwnerOrAdmin = eligibility.allowed;
      }
      if (!enrollment && !canPreviewAsOwnerOrAdmin) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Bạn chưa được ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (enrollment?.revokedAt && !canPreviewAsOwnerOrAdmin) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Quyền truy cập khóa học đã bị thu hồi', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (!canPreviewAsOwnerOrAdmin && course.servingStatus === 'UNAVAILABLE') {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Course content is temporarily unavailable', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const versionId = enrollment?.courseVersionId ?? (canPreviewAsOwnerOrAdmin ? course.activeVersionId : null);
      if (!versionId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Khóa học chưa có CourseVersion khả dụng', data: null, trace_id: traceId,
        });
      }
      const version = await getCourseVersionById(versionId, { throwOnUnavailable: true });
      if (!version || version.courseId !== courseId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Không thể tải phiên bản đã ghi danh', data: null, trace_id: traceId,
        });
      }
      const [resumeStates, completionEvidence, latestDecision] = enrollment
        ? await Promise.all([
            this.prisma.lessonResumeState.findMany({ where: { enrollmentId: enrollment.id } }),
            this.prisma.lessonCompletionEvidence.findMany({ where: { enrollmentId: enrollment.id } }),
            this.prisma.completionDecision.findFirst({
              where: { enrollmentId: enrollment.id, courseVersionId: version.id },
              orderBy: { evaluatedAt: 'desc' },
            }),
          ])
        : [[], [], null];

      const versionLessons = version.sections.flatMap((section) => section.lessons);
      const versionLessonIds = new Set(versionLessons.map((lesson) => lesson.id));
      const requiredLessonKeys = new Set(version.completionPolicy.requiredLessonKeys);
      const currentEvidence = completionEvidence.filter((evidence) => versionLessonIds.has(evidence.lessonVersionId));
      const completedRequiredEvidence = currentEvidence.filter((evidence) => requiredLessonKeys.has(evidence.stableLessonKey));
      const resumeMap = new Map(
        resumeStates
          .filter((state) => versionLessonIds.has(state.lessonVersionId))
          .map((state) => [state.lessonVersionId, state]),
      );
      const evidenceMap = new Map(currentEvidence.map((evidence) => [evidence.lessonVersionId, evidence]));
      const completedCount = new Set(completedRequiredEvidence.map((evidence) => evidence.stableLessonKey)).size;
      const totalLessons = version.completionPolicy.requiredLessonKeys.length;
      const progressPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

      const chapters = version.sections.map((chapter) => ({
        id: chapter.id,
        stableSectionKey: chapter.stableSectionKey,
        title: chapter.title,
        order: chapter.order,
        lessons: chapter.lessons.map((lesson) => {
          const resume = resumeMap.get(lesson.id);
          const evidence = evidenceMap.get(lesson.id);
          const legacyLessonId = lesson.stableLessonKey.startsWith('lesson:')
            ? lesson.stableLessonKey.slice('lesson:'.length)
            : lesson.stableLessonKey;
          const contentType = lesson.type === 'ARTICLE'
            ? 'TEXT' as const
            : lesson.videoSource === 'YOUTUBE' ? 'YOUTUBE' as const : 'VIDEO' as const;
          return {
            id: legacyLessonId,
            lessonVersionId: lesson.id,
            stableLessonKey: lesson.stableLessonKey,
            title: lesson.title,
            order: lesson.order,
            content: lesson.content,
            contentType,
            mediaAssetId: lesson.mediaAssetId,
            videoUrl: lesson.videoUrl,
            sourceType: lesson.videoSource,
            duration: lesson.duration,
            isFree: lesson.isFree,
            isRequired: lesson.isRequired,
            completionRule: lesson.completionRule,
            progress: resume || evidence
              ? {
                  lessonId: legacyLessonId,
                  lessonVersionId: lesson.id,
                  isCompleted: Boolean(evidence),
                  lastWatched: resume?.positionSec ?? 0,
                  revision: resume?.revision ?? 0,
                  updatedAt: resume?.updatedAt ?? evidence?.completedAt,
                }
              : null,
          };
        }),
      }));

      const data = {
        course: {
          ...course,
          title: version.title,
          description: version.description,
          courseVersionId: version.id,
          courseVersionNumber: version.versionNumber,
          completionPolicy: version.completionPolicy,
          creatorContent: version.creatorContent ?? null,
        },
        enrolled: !!enrollment,
        chapters,
        progressPercent,
        completedLessons: completedCount,
        totalLessons,
        completionDecision: latestDecision
          ? {
              outcome: latestDecision.outcome,
              missingRequirements: latestDecision.missingRequirements,
              evaluatedAt: latestDecision.evaluatedAt,
            }
          : null,
      };

      const response: ApiResponse<typeof data> = {
        success: true, code: 200, message: 'OK', data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        logger.warn({ err, userId, courseId, traceId }, 'getLearnData owner dependency unavailable');
        const response: ApiResponse<null> = {
          success: false,
          code: 503,
          message: 'Course service is temporarily unavailable; retry the learning request',
          data: null,
          trace_id: traceId,
        };
        return res.status(503).json(response);
      }
      logger.error({ err, userId, courseId, traceId }, 'getLearnData failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/courses/:courseId/progress')
  @UseGuards(AuthGuard, ActiveAccountGuard)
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

      if (enrollment.revokedAt) {
        const response: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Quyền truy cập khóa học đã bị thu hồi',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const version = enrollment.courseVersionId ? await getCourseVersionById(enrollment.courseVersionId) : null;
      if (enrollment.courseVersionId && (!version || version.courseId !== courseId)) {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Không thể tải phiên bản đã ghi danh',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }
      const versionLessonIds = version
        ? new Set(version.sections.flatMap((section) => section.lessons).map((lesson) => lesson.id))
        : null;

      const [resumeStates, evidence, legacyProgress, latestDecision] = await Promise.all([
        this.prisma.lessonResumeState.findMany({
          where: { enrollmentId: enrollment.id },
          orderBy: { updatedAt: 'desc' },
        }),
        this.prisma.lessonCompletionEvidence.findMany({ where: { enrollmentId: enrollment.id } }),
        enrollment.courseVersionId
          ? Promise.resolve([])
          : this.prisma.lessonProgress.findMany({
              where: { userId, courseId },
              orderBy: { updatedAt: 'desc' },
            }),
        enrollment.courseVersionId
          ? this.prisma.completionDecision.findFirst({
              where: { enrollmentId: enrollment.id, courseVersionId: enrollment.courseVersionId },
              orderBy: { evaluatedAt: 'desc' },
              select: { outcome: true, missingRequirements: true, evaluatedAt: true },
            })
          : Promise.resolve(null),
      ]);
      const visibleResumeStates = versionLessonIds
        ? resumeStates.filter((state) => versionLessonIds.has(state.lessonVersionId))
        : [];
      const visibleEvidence = versionLessonIds
        ? evidence.filter((item) => versionLessonIds.has(item.lessonVersionId))
        : [];
      type ProgressRow = {
        lessonId: string;
        lessonVersionId?: string;
        stableLessonKey: string;
        isCompleted: boolean;
        lastWatched: number;
        revision: number;
        updatedAt: Date;
        source: 'LEGACY' | 'VERSIONED_RESUME' | 'VERSIONED_EVIDENCE';
      };
      const progressByLessonVersion = new Map<string, ProgressRow>();

      for (const state of visibleResumeStates) {
        progressByLessonVersion.set(state.lessonVersionId, {
          lessonId: state.stableLessonKey.replace(/^lesson:/, ''),
          lessonVersionId: state.lessonVersionId,
          stableLessonKey: state.stableLessonKey,
          isCompleted: false,
          lastWatched: state.positionSec,
          revision: state.revision,
          updatedAt: state.updatedAt,
          source: 'VERSIONED_RESUME',
        });
      }

      for (const item of visibleEvidence) {
        const existing = progressByLessonVersion.get(item.lessonVersionId);
        progressByLessonVersion.set(item.lessonVersionId, {
          lessonId: item.stableLessonKey.replace(/^lesson:/, ''),
          lessonVersionId: item.lessonVersionId,
          stableLessonKey: item.stableLessonKey,
          isCompleted: true,
          lastWatched: existing?.lastWatched ?? 0,
          revision: existing?.revision ?? 0,
          updatedAt: item.completedAt,
          source: 'VERSIONED_EVIDENCE',
        });
      }

      // Legacy rows are read-only transition data. They are exposed only for
      // unpinned enrollments and are explicitly labelled so consumers cannot
      // mistake them for version-bound evidence.
      if (!enrollment.courseVersionId) {
        for (const item of legacyProgress) {
          const key = `legacy:${item.lessonId}`;
          progressByLessonVersion.set(key, {
            lessonId: item.lessonId,
            stableLessonKey: `lesson:${item.lessonId}`,
            isCompleted: item.isCompleted,
            lastWatched: item.lastWatched,
            revision: 0,
            updatedAt: item.updatedAt,
            source: 'LEGACY',
          });
        }
      }

      const progressList = [...progressByLessonVersion.values()].sort(
        (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
      );

      const responseData = {
        lessons: progressList,
        completionDecision: latestDecision ?? null,
      };

      const response: ApiResponse<typeof responseData> = {
        success: true,
        code: 200,
        message: 'OK',
        data: responseData,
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
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async completeLesson(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { lessonId } = req.params;
    const body = (req.body ?? {}) as { courseId?: string; acknowledged?: boolean; mediaDurationSec?: number };

    try {
      const legacyLesson = body.courseId ? null : await getLessonById(lessonId);
      const courseId = body.courseId ?? legacyLesson?.courseId;
      if (!courseId) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy bài học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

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
      if (enrollment.revokedAt) {
        return res.status(403).json({
          success: false, code: 403, message: 'Quyền truy cập khóa học đã bị thu hồi', data: null, trace_id: traceId,
        });
      }
      if (!enrollment.courseVersionId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId,
        });
      }

      const version = await getCourseVersionById(enrollment.courseVersionId);
      const versionLesson = version?.sections.flatMap((section) => section.lessons).find((lesson) =>
        lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
      );
      if (!version || !versionLesson || version.courseId !== courseId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Bài học không thuộc phiên bản đã ghi danh', data: null, trace_id: traceId,
        });
      }

      const resume = await this.prisma.lessonResumeState.findUnique({
        where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
      });
      if (body.mediaDurationSec !== undefined && (
        typeof body.mediaDurationSec !== 'number'
        || !Number.isFinite(body.mediaDurationSec)
        || body.mediaDurationSec < 1
        || body.mediaDurationSec > 86_400
      )) {
        return res.status(400).json({
          success: false, code: 400, message: 'mediaDurationSec must be between 1 and 86400 seconds', data: null, trace_id: traceId,
        });
      }
      const evidenceDuration = body.mediaDurationSec !== undefined && versionLesson.type === 'VIDEO'
        ? Math.floor(body.mediaDurationSec)
        : versionLesson.duration;
      const evidencePayload = versionLesson.completionRule.type === 'WATCH_THRESHOLD'
        ? { watchedSeconds: resume?.positionSec ?? 0, totalDuration: evidenceDuration }
        : { acknowledged: body.acknowledged === true };
      const qualification = validateLessonCompletionEvidence(versionLesson.completionRule, evidencePayload);
      if (!qualification.isSatisfied) {
        return res.status(422).json({
          success: false, code: 422, message: qualification.reason ?? 'Completion evidence is insufficient', data: null, trace_id: traceId,
        });
      }

      const evidenceHash = computeEvidenceHash(
        enrollment.id,
        versionLesson.id,
        versionLesson.completionRule.type,
        evidencePayload,
      );
      const progressResult = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollment.id} FOR UPDATE`;
        const currentEnrollment = await tx.enrollment.findUnique({
          where: { id: enrollment.id },
          select: { revokedAt: true, courseVersionId: true },
        });
        if (!currentEnrollment || currentEnrollment.revokedAt) return { kind: 'FORBIDDEN' as const };
        if (currentEnrollment.courseVersionId !== version.id) return { kind: 'VERSION_CHANGED' as const };

        // A completion acknowledgement is itself learner progress. Persist a
        // resume row even when the learner never emitted a separate heartbeat
        // (for example, an article lesson completed with one click), so the
        // progress endpoint and resume state have the same source of truth.
        await tx.lessonResumeState.upsert({
          where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
          create: {
            enrollmentId: enrollment.id,
            lessonVersionId: versionLesson.id,
            stableLessonKey: versionLesson.stableLessonKey,
            positionSec: resume?.positionSec ?? 0,
            revision: 1,
          },
          update: { positionSec: resume?.positionSec ?? 0, revision: { increment: 1 } },
        });
        const existingEvidence = await tx.lessonCompletionEvidence.findUnique({
          where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
        });
        if (!existingEvidence) {
          await tx.lessonCompletionEvidence.create({
            data: {
              enrollmentId: enrollment.id,
              lessonVersionId: versionLesson.id,
              stableLessonKey: versionLesson.stableLessonKey,
              ruleType: versionLesson.completionRule.type,
              evidenceSnapshot: evidencePayload,
              evidenceHash,
            },
          });
        }
        const lessonProgress = await tx.lessonProgress.upsert({
          where: { userId_lessonId: { userId, lessonId } },
          create: { userId, lessonId, courseId, enrollmentId: enrollment.id, isCompleted: true, lastWatched: resume?.positionSec ?? 0 },
          update: { isCompleted: true, lastWatched: resume?.positionSec ?? 0 },
        });
        if ((tx as any).learningJourneyEvent) {
          const dayKey = new Date().toISOString().slice(0, 10);
          await recordLearningJourneyEvent(tx, {
            userId,
            eventType: 'LEARNING_DAY_ACTIVE',
            entityType: 'ENROLLMENT',
            entityId: enrollment.id,
            dedupeKey: `${enrollment.id}:LEARNING_DAY_ACTIVE:${dayKey}`,
            occurredAt: new Date(),
            metadata: { courseId, lessonId, dayKey },
          });
        }
        return { kind: 'COMPLETED' as const, progress: lessonProgress };
      });
      if (progressResult.kind === 'FORBIDDEN') {
        return res.status(403).json({ success: false, code: 403, message: 'Enrollment access has been revoked', data: null, trace_id: traceId });
      }
      if (progressResult.kind === 'VERSION_CHANGED') {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment course version changed', data: null, trace_id: traceId });
      }
      const progress = progressResult.progress;

      const totalLessons = version.sections.flatMap((section) => section.lessons).filter((lesson) => lesson.isRequired).length;

      const certResult = await this.issueCertificateIfEligible({
        userId,
        courseId,
        enrollmentId: enrollment.id,
        courseVersionId: enrollment.courseVersionId,
        totalLessons,
      });

      if (certResult.completion.isCompleted && (this.prisma as any).learningJourneyEvent) {
        await recordLearningJourneyEvent(this.prisma, {
          userId,
          eventType: 'COURSE_COMPLETED',
          entityType: 'ENROLLMENT',
          entityId: enrollment.id,
          dedupeKey: `${enrollment.id}:COURSE_COMPLETED`,
          metadata: { courseId },
        });
      }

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
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateLessonProgress(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { lessonId } = req.params;
    const { lastWatched, courseId: requestedCourseId, revision, mediaDurationSec } = (req.body ?? {}) as {
      lastWatched?: number;
      courseId?: string;
      revision?: number;
      mediaDurationSec?: number;
    };

    try {
      const legacyLesson = requestedCourseId ? null : await getLessonById(lessonId);
      const courseId = requestedCourseId ?? legacyLesson?.courseId;
      if (!courseId) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy bài học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Chưa ghi danh khóa học', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (enrollment.revokedAt) {
        return res.status(403).json({
          success: false, code: 403, message: 'Quyền truy cập khóa học đã bị thu hồi', data: null, trace_id: traceId,
        });
      }
      if (!enrollment.courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
      }
      const version = await getCourseVersionById(enrollment.courseVersionId);
      const versionLesson = version?.sections.flatMap((section) => section.lessons).find((lesson) =>
        lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
      );
      if (!version || !versionLesson || version.courseId !== courseId) {
        return res.status(409).json({ success: false, code: 409, message: 'Bài học không thuộc phiên bản đã ghi danh', data: null, trace_id: traceId });
      }
      if (mediaDurationSec !== undefined && (
        typeof mediaDurationSec !== 'number'
        || !Number.isFinite(mediaDurationSec)
        || mediaDurationSec < 1
        || mediaDurationSec > 86_400
      )) {
        return res.status(400).json({
          success: false, code: 400, message: 'mediaDurationSec must be between 1 and 86400 seconds', data: null, trace_id: traceId,
        });
      }
      const progressDuration = versionLesson.type === 'VIDEO' && mediaDurationSec !== undefined
        ? Math.floor(mediaDurationSec)
        : versionLesson.duration;
      const nextPosition = Math.min(
        Math.max(0, Number.isFinite(lastWatched) ? Math.floor(lastWatched ?? 0) : 0),
        Math.max(0, progressDuration),
      );
      const existingResume = await this.prisma.lessonResumeState.findUnique({
        where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
      });
      if (revision !== undefined && existingResume && revision !== existingResume.revision) {
        return res.status(409).json({ success: false, code: 409, message: 'Progress revision conflict', data: existingResume, trace_id: traceId });
      }

      const resumeState = await this.prisma.lessonResumeState.upsert({
        where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
        create: {
          enrollmentId: enrollment.id,
          lessonVersionId: versionLesson.id,
          stableLessonKey: versionLesson.stableLessonKey,
          positionSec: nextPosition,
          revision: 1,
        },
        update: { positionSec: nextPosition, revision: { increment: 1 } },
      });
      await this.prisma.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: { userId, lessonId, courseId, enrollmentId: enrollment.id, lastWatched: nextPosition },
        update: { lastWatched: nextPosition },
      });

      const response: ApiResponse<typeof resumeState> = {
        success: true, code: 200, message: 'Đã lưu tiến độ', data: resumeState, trace_id: traceId,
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
  @UseGuards(AuthGuard, ActiveAccountGuard)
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
        course: courseDetails[c.courseId] || {
          id: c.courseId,
          title: c.courseTitle || 'Khóa học hoàn thành',
        },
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
  @UseGuards(AuthGuard, ActiveAccountGuard)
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

  @Get('public/certificates/:certificateNumber/verify')
  async verifyCertificate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { certificateNumber } = req.params;
    try {
      const certificate = await this.prisma.certificate.findUnique({
        where: { certificateNumber },
        select: {
          certificateNumber: true,
          status: true,
          recipientName: true,
          courseId: true,
          courseVersionId: true,
          courseTitle: true,
          issuedAt: true,
          completedAt: true,
          revokedAt: true,
        },
      });
      if (!certificate) {
        return res.status(404).json({ success: false, code: 404, message: 'Certificate not found', data: null, trace_id: traceId });
      }
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Certificate verification result',
        data: { ...certificate, recipientName: maskPublicName(certificate.recipientName), valid: certificate.status === 'ISSUED' },
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, certificateNumber, traceId }, 'verifyCertificate failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('internal/certificates/:certificateNumber/revoke')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:certificate:revoke')
  async revokeCertificate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { certificateNumber } = req.params;
    const reason = String((req.body as { reason?: unknown } | undefined)?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ success: false, code: 400, message: 'A revoke reason is required', data: null, trace_id: traceId });
    }
    const existing = await this.prisma.certificate.findUnique({ where: { certificateNumber } });
    if (!existing) return res.status(404).json({ success: false, code: 404, message: 'Certificate not found', data: null, trace_id: traceId });
    if (existing.status === 'REVOKED') {
      return res.status(200).json({ success: true, code: 200, message: 'Certificate already revoked', data: existing, trace_id: traceId });
    }
    const certificate = await this.prisma.certificate.update({
      where: { certificateNumber },
      data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: reason },
    });
    return res.status(200).json({ success: true, code: 200, message: 'Certificate revoked', data: certificate, trace_id: traceId });
  }

  @Get('internal/enrollment/check')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:enrollment:check')
  async internalCheckEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId } = req.query;
    const requestedVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : undefined;
    if (!userId || !courseId) {
      return res.status(400).json({ success: false, code: 400, message: 'Missing userId or courseId', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: userId as string, courseId: courseId as string } },
        select: { id: true, courseVersionId: true, revokedAt: true },
      });
      const active = Boolean(enrollment && !enrollment.revokedAt);
      const versionMatches = !requestedVersionId || enrollment?.courseVersionId === requestedVersionId;
      const reason = !enrollment ? 'NOT_ENROLLED' : enrollment.revokedAt ? 'REVOKED' : !versionMatches ? 'COURSE_VERSION_MISMATCH' : 'ACTIVE';

      return res.status(200).json({ success: true, code: 200, message: 'Enrollment status fetched', data: { enrolled: active && versionMatches, courseVersionId: enrollment?.courseVersionId ?? null, reason }, trace_id: traceId });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal error', data: null, trace_id: traceId });
    }
  }

  @Get('internal/courses/:courseId/completion')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:completion:read')
  async internalGetCourseCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { courseId } = req.params;
    const { userId } = req.query;

    if (!userId || !courseId) {
      return res.status(400).json({ success: false, code: 400, message: 'Missing userId or courseId', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: userId as string, courseId } },
        select: { id: true, courseVersionId: true, revokedAt: true },
      });

      if (!enrollment) {
        return res.status(200).json({
          success: true, code: 200, message: 'Completion status fetched',
          data: {
            enrolled: false,
            totalLessons: 0,
            completedLessons: 0,
            progressPercent: 0,
            completed: false,
          },
          trace_id: traceId,
        });
      }

      const [latestDecision, completedLessons, version] = await Promise.all([
        this.prisma.completionDecision.findFirst({
          where: { enrollmentId: enrollment.id, courseVersionId: enrollment.courseVersionId ?? undefined },
          orderBy: { evaluatedAt: 'desc' },
        }),
        this.prisma.lessonCompletionEvidence.findMany({
          where: { enrollmentId: enrollment.id },
          select: { lessonVersionId: true, stableLessonKey: true },
        }),
        enrollment.courseVersionId ? getCourseVersionById(enrollment.courseVersionId) : null,
      ]);
      const totalLessons = version?.completionPolicy.requiredLessonKeys.length ?? 0;
      const versionLessonIds = new Set(version?.sections.flatMap((section) => section.lessons).map((lesson) => lesson.id) ?? []);
      const requiredLessonKeys = new Set(version?.completionPolicy.requiredLessonKeys ?? []);
      const completedRequiredLessons = new Set(
        completedLessons
          .filter((evidence) => versionLessonIds.has(evidence.lessonVersionId) && requiredLessonKeys.has(evidence.stableLessonKey))
          .map((evidence) => evidence.stableLessonKey),
      ).size;
      const progressPercent = totalLessons > 0 ? Math.min(100, Math.round((completedRequiredLessons / totalLessons) * 100)) : 0;

      return res.status(200).json({
        success: true, code: 200, message: 'Completion status fetched',
        data: {
          enrolled: !enrollment.revokedAt,
          accessStatus: enrollment.revokedAt ? 'REVOKED' : 'ACTIVE',
          totalLessons,
          completedLessons: completedRequiredLessons,
          progressPercent,
          completed: Boolean(!enrollment.revokedAt && enrollment.courseVersionId && latestDecision?.outcome === 'COMPLETED'),
          decision: latestDecision,
        },
        trace_id: traceId,
      });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal error', data: null, trace_id: traceId });
    }
  }

  @Get('internal/lessons/:lessonId/completion')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:completion:read')
  async internalCheckLessonCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { lessonId } = req.params;
    const { userId } = req.query;

    if (!userId || !lessonId) {
      return res.status(400).json({ success: false, code: 400, message: 'Missing userId or lessonId', data: null, trace_id: traceId });
    }

    try {
      const evidence = await this.prisma.lessonCompletionEvidence.findFirst({
        where: {
          enrollment: { userId: userId as string },
          OR: [
            { lessonVersionId: lessonId },
            { stableLessonKey: `lesson:${lessonId}` },
          ],
        },
        select: { id: true },
      });

      return res.status(200).json({
        success: true, code: 200, message: 'Lesson completion status fetched',
        data: { isCompleted: Boolean(evidence) },
        trace_id: traceId,
      });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal error', data: null, trace_id: traceId });
    }
  }

  // ─── 3 Bounded Support Casework APIs (P3-11) ────────────────────────────────

  /**
   * 1. Support Case 1: Reconcile Enrollment (paid-no-access)
   */
  @Get('api/admin/support/evidence')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getAdminSupportEvidence(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : '';
    if (!userId || !courseId) {
      return res.status(400).json({ success: false, code: 400, message: 'userId and courseId are required', data: null, trace_id: traceId });
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: {
        id: true, userId: true, courseId: true, courseVersionId: true, orderId: true, enrolledAt: true,
        revokedAt: true, revocationReason: true,
      },
    });
    if (!enrollment) {
      const snapshotHash = hashEvidence({ userId, courseId, enrollment: null });
      return res.status(200).json({
        success: true, code: 200, message: 'No enrollment evidence found',
        data: { enrollment: null, lessonEvidence: [], completionDecisions: [], certificates: [], attempts: [], supportActions: [], timeline: [], snapshotHash },
        trace_id: traceId,
      });
    }

    const [lessonEvidence, completionDecisions, certificates, attempts] = await Promise.all([
      this.prisma.lessonCompletionEvidence.findMany({
        where: { enrollmentId: enrollment.id },
        select: { id: true, lessonVersionId: true, stableLessonKey: true, ruleType: true, evidenceHash: true, completedAt: true },
        orderBy: { completedAt: 'asc' },
      }),
      this.prisma.completionDecision.findMany({
        where: { enrollmentId: enrollment.id },
        select: { id: true, courseVersionId: true, outcome: true, decisionFingerprint: true, missingRequirements: true, evaluatedAt: true },
        orderBy: { evaluatedAt: 'asc' },
      }),
      this.prisma.certificate.findMany({
        where: { enrollmentId: enrollment.id },
        select: { id: true, certificateNumber: true, status: true, completionDecisionId: true, issuedAt: true, revokedAt: true, revokeReason: true },
        orderBy: { issuedAt: 'asc' },
      }),
      this.prisma.assessmentAttempt.findMany({
        where: { enrollmentId: enrollment.id },
        select: {
          id: true, assessmentVersionId: true, attemptNumber: true, status: true, percentage: true, isPassed: true, startedAt: true, submittedAt: true,
          gradingDecisions: { select: { id: true, percentage: true, isPassed: true, gradedBy: true, supersedesDecisionId: true, gradedAt: true }, orderBy: { gradedAt: 'asc' } },
        },
        orderBy: { startedAt: 'asc' },
      }),
    ]);
    const supportActions = await this.prisma.supportActionAudit.findMany({
      where: {
        OR: [
          { resourceId: { in: [enrollment.id, ...attempts.map((attempt) => attempt.id)] } },
          { AND: [{ request: { path: ['userId'], equals: userId } }, { request: { path: ['courseId'], equals: courseId } }] },
        ],
      },
      select: { id: true, actorId: true, action: true, resourceType: true, resourceId: true, reason: true, idempotencyKey: true, result: true, traceId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    const timeline = [
      { type: 'ENROLLMENT_CREATED', occurredAt: enrollment.enrolledAt, resourceId: enrollment.id, summary: `Pinned ${enrollment.courseVersionId || 'UNPINNED'}` },
      ...lessonEvidence.map((item) => ({ type: 'LESSON_EVIDENCE', occurredAt: item.completedAt, resourceId: item.id, summary: item.stableLessonKey })),
      ...attempts.flatMap((attempt) => [
        { type: 'ASSESSMENT_STARTED', occurredAt: attempt.startedAt, resourceId: attempt.id, summary: `Attempt ${attempt.attemptNumber}` },
        ...attempt.gradingDecisions.map((decision) => ({ type: 'ASSESSMENT_GRADED', occurredAt: decision.gradedAt, resourceId: decision.id, summary: `${decision.percentage}% · ${decision.isPassed ? 'PASS' : 'FAIL'}` })),
      ]),
      ...completionDecisions.map((item) => ({ type: 'COMPLETION_DECIDED', occurredAt: item.evaluatedAt, resourceId: item.id, summary: item.outcome })),
      ...certificates.map((item) => ({ type: 'CERTIFICATE_ISSUED', occurredAt: item.issuedAt, resourceId: item.id, summary: `${item.certificateNumber} · ${item.status}` })),
      ...supportActions.map((item) => ({ type: 'SUPPORT_ACTION', occurredAt: item.createdAt, resourceId: item.id, summary: item.action })),
    ].sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime());
    const snapshotHash = hashEvidence({
      userId,
      courseId,
      enrollment,
      lessonEvidence,
      completionDecisions,
      certificates,
      attempts: attempts.map((attempt) => ({ id: attempt.id, status: attempt.status, submittedAt: attempt.submittedAt })),
    });

    return res.status(200).json({
      success: true, code: 200, message: 'Support evidence loaded',
      data: { enrollment, lessonEvidence, completionDecisions, certificates, attempts, supportActions, timeline, snapshotHash },
      trace_id: traceId,
    });
  }

  @Post('api/admin/support/reconcile-enrollment')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminReconcileEnrollment(@Req() req: Request) {
    const actorId = (req as Request & { userId?: string }).userId || '';
    req.body = { ...((req.body as Record<string, unknown>) || {}), actorId };
    return this.internalReconcileEnrollment(req);
  }

  /**
   * Restores an existing entitlement only when its exact revocation, pinned
   * version, and original free/payment evidence still match the support case.
   */
  @Post('api/admin/support/restore-enrollment')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminRestoreEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const actorId = (req as Request & { userId?: string }).userId || req.user?.userId || '';
    const body = (req.body ?? {}) as Partial<RestoreEnrollmentRequest>;
    const { userId, courseId, courseVersionId, expectedRevokedAt, reason, idempotencyKey } = body;

    if (
      typeof userId !== 'string' || !userId.trim()
      || typeof courseId !== 'string' || !courseId.trim()
      || typeof courseVersionId !== 'string' || !courseVersionId.trim()
      || typeof expectedRevokedAt !== 'string' || !isIsoDateTime(expectedRevokedAt)
      || typeof reason !== 'string' || reason.trim().length < 5 || reason.length > 1000
      || typeof idempotencyKey !== 'string' || !isUuid(idempotencyKey)
      || !actorId
    ) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, courseVersionId, expectedRevokedAt, reason and UUID idempotencyKey are required',
        data: null,
        trace_id: traceId,
      });
    }

    const request: RestoreEnrollmentRequest = {
      userId,
      courseId,
      courseVersionId,
      expectedRevokedAt,
      reason,
      idempotencyKey,
    };
    const expectedRevocationDate = new Date(expectedRevokedAt);

    const replayOrConflict = (audit: unknown) => matchesRestoreEnrollmentAudit(audit, actorId, request)
      ? res.status(200).json({
          success: true, code: 200, message: 'Enrollment restoration already applied',
          data: audit.result, trace_id: traceId,
        })
      : res.status(409).json({
          success: false, code: 409, message: 'Idempotency key was used for a different support request',
          data: null, trace_id: traceId,
        });

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) return replayOrConflict(priorAudit);

      const current = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: {
          id: true, userId: true, courseId: true, courseVersionId: true, orderId: true,
          enrolledAt: true, revokedAt: true, revocationReason: true,
        },
      });
      if (!current) {
        return res.status(404).json({ success: false, code: 404, message: 'Enrollment not found', data: null, trace_id: traceId });
      }
      if (
        current.courseVersionId !== courseVersionId
        || !current.revokedAt
        || current.revokedAt.getTime() !== expectedRevocationDate.getTime()
      ) {
        return res.status(409).json({
          success: false, code: 409, message: 'Enrollment version or revocation changed; reload the support case',
          data: null, trace_id: traceId,
        });
      }

      let version;
      try {
        version = await getCourseVersionById(courseVersionId, { throwOnUnavailable: true });
      } catch {
        return res.status(503).json({
          success: false, code: 503, message: 'Course version evidence unavailable', data: null, trace_id: traceId,
        });
      }
      if (!version || version.id !== courseVersionId || version.courseId !== courseId || !['PUBLISHED', 'RETIRED'].includes(version.status)) {
        return res.status(409).json({
          success: false, code: 409, message: 'Course version precondition failed', data: null, trace_id: traceId,
        });
      }
      const courseVersionPrice = (version as unknown as { price?: unknown }).price;
      if (typeof courseVersionPrice !== 'number' || !Number.isFinite(courseVersionPrice)) {
        return res.status(503).json({
          success: false, code: 503, message: 'Course version price evidence unavailable', data: null, trace_id: traceId,
        });
      }

      let evidence: RestoreEnrollmentEvidence;
      if (current.orderId.startsWith('FREE-')) {
        if (courseVersionPrice !== 0) {
          return res.status(409).json({
            success: false, code: 409, message: 'Free enrollment does not match the pinned version price', data: null, trace_id: traceId,
          });
        }
        evidence = { type: 'FREE_ORDER', orderId: current.orderId, courseVersionPrice };
      } else {
        const paymentEvidence = await getPaymentEntitlementEvidence({
          orderId: current.orderId, userId, courseId, courseVersionId, traceId,
        });
        if (!paymentEvidence.ok) {
          const status = paymentEvidence.status >= 500 ? 503 : 409;
          return res.status(status).json({
            success: false, code: status, message: paymentEvidence.message, data: null, trace_id: traceId,
          });
        }
        const payment = paymentEvidence.data;
        if (
          payment.orderId !== current.orderId
          || payment.userId !== userId
          || payment.courseId !== courseId
          || payment.courseVersionId !== courseVersionId
          || payment.status !== 'COMPLETED'
          || payment.authoritative !== true
          || typeof payment.evidenceHash !== 'string'
          || !payment.evidenceHash
        ) {
          return res.status(409).json({
            success: false, code: 409, message: 'Payment evidence does not match the original enrollment', data: null, trace_id: traceId,
          });
        }
        evidence = { type: 'PAYMENT', ...payment };
      }

      const originalRevocation = {
        revokedAt: current.revokedAt.toISOString(),
        reason: current.revocationReason,
      };
      const result = {
        enrollmentId: current.id,
        userId,
        courseId,
        courseVersionId,
        orderId: current.orderId,
        outcome: 'RESTORED',
        originalRevocation,
        evidence,
      };

      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.enrollment.updateMany({
          where: {
            id: current.id,
            userId,
            courseId,
            courseVersionId,
            revokedAt: expectedRevocationDate,
          },
          data: { revokedAt: null, revocationReason: null },
        });
        if (updated.count !== 1) throw new RestoreEnrollmentConflictError('Enrollment revocation changed');
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: 'RESTORE_ENROLLMENT',
            resourceType: 'ENROLLMENT',
            resourceId: current.id,
            reason: reason.trim(),
            idempotencyKey,
            traceId,
            request,
            result,
          },
        });
      });

      return res.status(200).json({ success: true, code: 200, message: 'Enrollment access restored', data: result, trace_id: traceId });
    } catch (err) {
      if (err instanceof RestoreEnrollmentConflictError || isPrismaUniqueConflict(err)) {
        try {
          const racedAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
          if (racedAudit) return replayOrConflict(racedAudit);
        } catch (auditError) {
          logger.error({ err: auditError, traceId }, 'Support restore enrollment replay check failed');
          return res.status(503).json({
            success: false, code: 503, message: 'Could not verify support command replay', data: null, trace_id: traceId,
          });
        }
        return res.status(409).json({
          success: false, code: 409, message: 'Enrollment changed during restoration; reload the support case',
          data: null, trace_id: traceId,
        });
      }
      logger.error({ err, traceId }, 'Support restore enrollment failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * Bounded development/operations command used when an entitlement must be
   * withdrawn. The command is deliberately separate from learner routes:
   * access is revoked by an authenticated Admin, recorded with a reason and
   * made idempotent through SupportActionAudit.
   */
  @Post('api/admin/support/revoke-enrollment')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminRevokeEnrollment(@Req() req: Request) {
    const actorId = (req as Request & { userId?: string }).userId || req.user?.userId || '';
    req.body = { ...((req.body as Record<string, unknown>) || {}), actorId };
    return this.internalRevokeEnrollment(req);
  }

  @Post('api/admin/support/reconcile-completion')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminReconcileCompletion(@Req() req: Request) {
    const actorId = (req as Request & { userId?: string }).userId || '';
    req.body = { ...((req.body as Record<string, unknown>) || {}), actorId };
    return this.internalReconcileCompletion(req);
  }

  @Post('internal/support/reconcile-enrollment')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:enrollment:reconcile')
  async internalReconcileEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId, orderId, courseVersionId, reason, actorId, idempotencyKey, expectedPaymentEvidenceHash } = (req.body ?? {}) as {
      userId?: string;
      courseId?: string;
      orderId?: string;
      courseVersionId?: string;
      reason?: string;
      actorId?: string;
      idempotencyKey?: string;
      expectedPaymentEvidenceHash?: string;
    };

    if (!userId || !courseId || !orderId || !courseVersionId || !actorId || !idempotencyKey || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, orderId, courseVersionId, actorId, idempotencyKey and reason are required',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) return res.status(200).json({ success: true, code: 200, message: 'Command already applied', data: priorAudit.result, trace_id: traceId });
      const version = await getCourseVersionById(courseVersionId);
      if (!version || version.courseId !== courseId) {
        return res.status(409).json({ success: false, code: 409, message: 'Course version precondition failed', data: null, trace_id: traceId });
      }
      const paymentEvidence = await getPaymentEntitlementEvidence({ orderId, userId, courseId, courseVersionId, traceId });
      if (!paymentEvidence.ok) {
        const status = paymentEvidence.status >= 500 ? 503 : 409;
        return res.status(status).json({ success: false, code: status, message: paymentEvidence.message, data: null, trace_id: traceId });
      }
      if (expectedPaymentEvidenceHash && expectedPaymentEvidenceHash !== paymentEvidence.data.evidenceHash) {
        return res.status(409).json({ success: false, code: 409, message: 'Payment evidence changed; reload the support case before retrying', data: null, trace_id: traceId });
      }
      const current = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
      if (current && current.courseVersionId !== courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Existing enrollment is pinned to a different version', data: null, trace_id: traceId });
      }
      const enrollment = await this.prisma.$transaction(async (tx) => {
        const resolved = current ?? await tx.enrollment.create({ data: { userId, courseId, courseVersionId, orderId } });
        await tx.supportActionAudit.create({
          data: {
            actorId, action: 'RECONCILE_ENROLLMENT', resourceType: 'ENROLLMENT', resourceId: resolved.id,
            reason: reason.trim(), idempotencyKey, traceId,
            request: { userId, courseId, orderId, courseVersionId, expectedPaymentEvidenceHash: expectedPaymentEvidenceHash || null, paymentEvidenceHash: paymentEvidence.data.evidenceHash },
            result: { enrollmentId: resolved.id, courseVersionId: resolved.courseVersionId, outcome: current ? 'ALREADY_RECONCILED' : 'CREATED', paymentEvidenceHash: paymentEvidence.data.evidenceHash },
          },
        });
        return resolved;
      });

      logger.info({ userId, courseId, orderId, traceId }, 'Support: Enrollment reconciled');

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Enrollment successfully reconciled',
        data: enrollment,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, userId, courseId, orderId, traceId }, 'Support reconcile enrollment failed');
      return res.status(500).json({
        success: false,
        code: 500,
        message: 'Internal Server Error',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Post('internal/support/revoke-enrollment')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:enrollment:revoke')
  async internalRevokeEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId, reason, actorId, idempotencyKey } = (req.body ?? {}) as {
      userId?: string;
      courseId?: string;
      reason?: string;
      actorId?: string;
      idempotencyKey?: string;
    };

    if (!userId || !courseId || !actorId || !idempotencyKey || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, actorId, idempotencyKey and reason are required',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) {
        return res.status(200).json({ success: true, code: 200, message: 'Command already applied', data: priorAudit.result, trace_id: traceId });
      }

      const current = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { id: true, userId: true, courseId: true, courseVersionId: true, revokedAt: true, revocationReason: true },
      });
      if (!current) {
        return res.status(404).json({ success: false, code: 404, message: 'Enrollment not found', data: null, trace_id: traceId });
      }

      const revokedAt = current.revokedAt ?? new Date();
      const result = {
        enrollmentId: current.id,
        userId: current.userId,
        courseId: current.courseId,
        courseVersionId: current.courseVersionId,
        outcome: current.revokedAt ? 'ALREADY_REVOKED' : 'REVOKED',
        revokedAt: revokedAt.toISOString(),
      };

      await this.prisma.$transaction(async (tx) => {
        if (!current.revokedAt) {
          await tx.enrollment.update({
            where: { id: current.id },
            data: { revokedAt, revocationReason: reason.trim() },
          });
          await tx.certificate.updateMany({
            where: { enrollmentId: current.id, status: 'ISSUED' },
            data: { status: 'REVOKED', revokedAt, revokeReason: reason.trim() },
          });
        }
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: 'REVOKE_ENROLLMENT',
            resourceType: 'ENROLLMENT',
            resourceId: current.id,
            reason: reason.trim(),
            idempotencyKey,
            traceId,
            request: { userId, courseId },
            result,
          },
        });
      });

      logger.info({ userId, courseId, actorId, traceId, outcome: result.outcome }, 'Support: Enrollment access revoked');
      return res.status(200).json({ success: true, code: 200, message: 'Enrollment access revoked', data: result, trace_id: traceId });
    } catch (err) {
      logger.error({ err, userId, courseId, actorId, traceId }, 'Support revoke enrollment failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * 2. Support Case 2: Re-evaluate Completion / Issue Certificate (eligible-no-cert)
   */
  @Post('internal/support/reconcile-completion')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:completion:reconcile')
  async internalReconcileCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId, reason, actorId, idempotencyKey } = (req.body ?? {}) as {
      userId?: string; courseId?: string; reason?: string; actorId?: string; idempotencyKey?: string;
    };

    if (!userId || !courseId || !actorId || !idempotencyKey || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, actorId, idempotencyKey and reason are required',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) return res.status(200).json({ success: true, code: 200, message: 'Command already applied', data: priorAudit.result, trace_id: traceId });
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      if (!enrollment) {
        return res.status(404).json({
          success: false,
          code: 404,
          message: 'Enrollment not found',
          data: null,
          trace_id: traceId,
        });
      }

      const course = await getCourseById(courseId);
      const totalLessons = course?.totalLessons || 0;

      const certResult = await this.issueCertificateIfEligible({
        userId,
        courseId,
        enrollmentId: enrollment.id,
        courseVersionId: enrollment.courseVersionId,
        totalLessons,
      });

      await this.prisma.supportActionAudit.create({
        data: {
          actorId, action: 'RECONCILE_COMPLETION', resourceType: 'ENROLLMENT', resourceId: enrollment.id,
          reason: reason.trim(), idempotencyKey, traceId,
          request: { userId, courseId },
          result: {
            outcome: certResult.decision?.outcome ?? certResult.reason,
            certificateNumber: certResult.certificates[0]?.certificateNumber ?? null,
          },
        },
      });

      logger.info({ userId, courseId, certResult, traceId }, 'Support: Completion re-evaluated');

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Completion re-evaluated successfully',
        data: certResult,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'Support reconcile completion failed');
      return res.status(500).json({
        success: false,
        code: 500,
        message: 'Internal Server Error',
        data: null,
        trace_id: traceId,
      });
    }
  }

  // ─── Instructor Learner Report & Gradebook (Phase 6) ─────────────────────────

  @Get('api/instructor/courses/:courseId/learners')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getInstructorCourseLearners(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId } = req.params;

    const reportQuery = normalizeLearnerReportQuery(req.query);
    const { page, pageSize } = reportQuery;
    const skip = (page - 1) * pageSize;
    const hasReportFilters = Boolean(reportQuery.search)
      || reportQuery.status !== 'all'
      || reportQuery.attention !== 'all'
      || reportQuery.inactiveDays !== 14;

    try {
      const course = await getCourseById(courseId);
      if (!course) {
        return res.status(404).json({ success: false, code: 404, message: 'Khóa học không tồn tại', data: null, trace_id: traceId });
      }

      if (userRole !== 'ADMIN' && course.instructorId !== userId) {
        return res.status(403).json({ success: false, code: 403, message: 'Chỉ giảng viên sở hữu khóa học mới có thể xem báo cáo học viên', data: null, trace_id: traceId });
      }

      const [rawTotalLearners, enrollments] = await Promise.all([
        hasReportFilters ? Promise.resolve(0) : this.prisma.enrollment.count({ where: { courseId } }),
        this.prisma.enrollment.findMany({
          where: { courseId },
          orderBy: { enrolledAt: 'desc' },
          ...(hasReportFilters ? {} : { skip, take: pageSize }),
        }),
      ]);

      const enrollmentIds = enrollments.map((e) => e.id);
      const userIds = enrollments.map((e) => e.userId);

      const [usersMap, evidences, completionDecisions, attempts, certificates, lastResumeStates] = await Promise.all([
        getUsersBatch(userIds),
        this.prisma.lessonCompletionEvidence.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, lessonVersionId: true, stableLessonKey: true, completedAt: true },
        }),
        this.prisma.completionDecision.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          orderBy: { evaluatedAt: 'desc' },
        }),
        this.prisma.assessmentAttempt.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, assessmentVersionId: true, percentage: true, isPassed: true, status: true, attemptNumber: true },
          orderBy: { attemptNumber: 'desc' },
        }),
        this.prisma.certificate.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, certificateNumber: true, status: true, issuedAt: true },
        }),
        this.prisma.lessonResumeState.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        }),
      ]);

      // Cache version info
      const versionIds = Array.from(new Set(enrollments.map((e) => e.courseVersionId).filter(Boolean))) as string[];
      const versionsMap: Record<string, any> = {};
      await Promise.all(
        versionIds.map(async (vid) => {
          const v = await getCourseVersionById(vid);
          if (v) versionsMap[vid] = v;
        }),
      );

      // Group evidences
      const evidenceMap: Record<string, { keys: Set<string>; lessonVersionIds: Set<string>; lastCompletedAt: Date | null }> = {};
      for (const ev of evidences) {
        if (!evidenceMap[ev.enrollmentId]) {
          evidenceMap[ev.enrollmentId] = { keys: new Set(), lessonVersionIds: new Set(), lastCompletedAt: null };
        }
        evidenceMap[ev.enrollmentId].keys.add(ev.stableLessonKey);
        evidenceMap[ev.enrollmentId].lessonVersionIds.add(ev.lessonVersionId);
        if (!evidenceMap[ev.enrollmentId].lastCompletedAt || ev.completedAt > evidenceMap[ev.enrollmentId].lastCompletedAt!) {
          evidenceMap[ev.enrollmentId].lastCompletedAt = ev.completedAt;
        }
      }

      // Group decisions
      const decisionMap: Record<string, any> = {};
      for (const dec of completionDecisions) {
        if (!decisionMap[dec.enrollmentId]) {
          decisionMap[dec.enrollmentId] = dec;
        }
      }

      // Group attempts
      const attemptsMap: Record<string, any[]> = {};
      for (const att of attempts) {
        if (!attemptsMap[att.enrollmentId]) attemptsMap[att.enrollmentId] = [];
        attemptsMap[att.enrollmentId].push(att);
      }

      // Group certificates
      const certMap: Record<string, any> = {};
      for (const cert of certificates) {
        if (!certMap[cert.enrollmentId]) certMap[cert.enrollmentId] = cert;
      }

      // Group last activity
      const activityMap: Record<string, Date> = {};
      for (const r of lastResumeStates) {
        if (!activityMap[r.enrollmentId] || r.updatedAt > activityMap[r.enrollmentId]) {
          activityMap[r.enrollmentId] = r.updatedAt;
        }
      }

      const now = new Date();
      const allLearners = enrollments.map((enrollment) => {
        const user = usersMap[enrollment.userId] || { name: 'Học viên', email: 'N/A' };
        const version = enrollment.courseVersionId ? versionsMap[enrollment.courseVersionId] : null;

        const requiredKeys = (version?.completionPolicy?.requiredLessonKeys || []) as string[];
        const totalRequiredLessons = requiredKeys.length || course.totalLessons || 0;

        const evGroup = evidenceMap[enrollment.id];
        const currentVersionLessonIds = version
          ? new Set(version.sections.flatMap((section: { lessons: Array<{ id: string }> }) => section.lessons).map((lesson: { id: string }) => lesson.id))
          : new Set<string>();
        const currentVersionEvidence = version
          ? evidences.filter((ev) => ev.enrollmentId === enrollment.id && currentVersionLessonIds.has(ev.lessonVersionId))
          : [];
        const completedLessons = evGroup && version
          ? requiredKeys.filter((key) => currentVersionEvidence.some((ev) => ev.stableLessonKey === key)).length
          : 0;
        const progressPercent = totalRequiredLessons > 0 ? Math.min(100, Math.round((completedLessons / totalRequiredLessons) * 100)) : 0;

        const candidateDecision = decisionMap[enrollment.id];
        const decision = candidateDecision && (
          !enrollment.courseVersionId || candidateDecision.courseVersionId === enrollment.courseVersionId
        ) ? candidateDecision : undefined;
        const cert = certMap[enrollment.id];
        const userAttempts = attemptsMap[enrollment.id] || [];
        const requiredAssessmentKeys = (version?.completionPolicy?.requiredAssessmentKeys || []) as string[];
        const passedAssessmentCount = userAttempts.filter((a) => a.isPassed && requiredAssessmentKeys.includes(a.assessmentVersionId)).length;

        const lastEvidenceAt = currentVersionEvidence.reduce<Date | null>(
          (latest, evidence) => (!latest || evidence.completedAt > latest ? evidence.completedAt : latest),
          null,
        );
        const lastActivityAt = activityMap[enrollment.id] || lastEvidenceAt || enrollment.enrolledAt;

        const reportRow = {
          enrollmentId: enrollment.id,
          userId: enrollment.userId,
          name: user.name,
          email: user.email,
          revokedAt: enrollment.revokedAt,
          courseVersionId: enrollment.courseVersionId,
          versionNumber: version?.versionNumber ?? null,
          enrolledAt: enrollment.enrolledAt,
          totalRequiredLessons,
          completedLessons,
          progressPercent,
          // Keep gradebook aligned with the canonical completion decision.
          // Full lesson progress alone must not imply a verified completion.
          completionOutcome: enrollment.revokedAt ? 'REVOKED' : decision?.outcome ?? 'IN_PROGRESS',
          passedAssessmentCount,
          requiredAssessmentCount: requiredAssessmentKeys.length,
          certificateNumber: cert?.certificateNumber ?? null,
          certificateStatus: cert?.status ?? null,
          lastActivityAt,
        };
        return {
          ...reportRow,
          status: deriveLearnerReportStatus(reportRow, now, reportQuery.inactiveDays),
          attention: getLearnerAttention(reportRow, now, reportQuery.inactiveDays),
        };
      });

      const filteredLearners = hasReportFilters
        ? allLearners.filter((learner) => matchesLearnerReportFilter(learner, reportQuery, now))
        : allLearners;
      const totalLearners = hasReportFilters ? filteredLearners.length : rawTotalLearners;
      const learners = hasReportFilters ? filteredLearners.slice(skip, skip + pageSize) : filteredLearners;

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Instructor learner report fetched',
        data: {
          courseId,
          courseTitle: course.title,
          totalLearners,
          page,
          pageSize,
          totalPages: Math.ceil(totalLearners / pageSize),
          filters: {
            search: reportQuery.search,
            status: reportQuery.status,
            attention: reportQuery.attention,
            inactiveDays: reportQuery.inactiveDays,
          },
          learners,
        },
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, courseId, traceId }, 'getInstructorCourseLearners failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  // ─── Q&A Endpoints (P3-09) ──────────────────────────────────────────────────

  private async enrichQaQuestionRows(questions: any[]) {
    if (questions.length === 0) return [];

    const userIds = Array.from(new Set(
      questions.flatMap((question) => [
        question.userId,
        ...(question.answers || []).map((answer: { userId: string }) => answer.userId),
      ]).filter(Boolean),
    ));
    const courseIds = Array.from(new Set(questions.map((question) => question.courseId).filter(Boolean)));
    const versionIds = Array.from(new Set(questions.map((question) => question.courseVersionId).filter(Boolean)));

    const [usersResult, courses, versions] = await Promise.all([
      userIds.length > 0 ? getUsersBatch(userIds) : {},
      Promise.all(courseIds.map(async (courseId) => [courseId, await getCourseById(courseId)] as const)),
      Promise.all(versionIds.map(async (versionId) => [versionId, await getCourseVersionById(versionId)] as const)),
    ]);
    const usersMap: Record<string, any> = usersResult as Record<string, any>;
    const courseMap = Object.fromEntries(courses);
    const versionMap = Object.fromEntries(versions);

    return questions.map((question) => {
      const version = question.courseVersionId ? versionMap[question.courseVersionId] : null;
      const lesson = version?.sections
        ?.flatMap((section: { lessons?: Array<{ id: string; stableLessonKey?: string; title?: string }> }) => section.lessons || [])
        .find((item: { id: string; stableLessonKey?: string }) =>
          item.id === question.lessonId || item.stableLessonKey === question.lessonId || item.stableLessonKey === `lesson:${question.lessonId}`,
        );
      const course = courseMap[question.courseId];

      return {
        ...question,
        userName: usersMap[question.userId]?.name || 'Học viên',
        userRole: usersMap[question.userId]?.role || 'STUDENT',
        courseTitle: course?.title || null,
        courseSlug: course?.slug || null,
        lessonTitle: lesson?.title || null,
        answers: (question.answers || []).map((answer: any) => {
          const userRole = usersMap[answer.userId]?.role || 'STUDENT';
          const isCreator = userRole === 'CREATOR' || userRole === 'ADMIN';
          return {
            ...answer,
            userName: usersMap[answer.userId]?.name || 'Người dùng',
            userRole,
            isCreator,
            isInstructor: isCreator,
          };
        }),
      };
    });
  }

  private presentQaAnswer(answer: any) {
    const isCreator = Boolean(answer.isInstructor) || answer.userRole === 'CREATOR' || answer.userRole === 'ADMIN';
    return { ...answer, isCreator, isInstructor: isCreator };
  }

  @Get('api/qa/my')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listMyQuestions(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const status = String(req.query.status || 'all').toLowerCase();
    const allowedStatuses = new Set(['all', 'open', 'answered']);

    if (!allowedStatuses.has(status)) {
      return res.status(400).json({ success: false, code: 400, message: 'Invalid Q&A status', data: null, trace_id: traceId });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const where: any = { userId, isHidden: false };
    if (status === 'open') where.answers = { none: {} };
    if (status === 'answered') where.answers = { some: { isHidden: false } };

    try {
      const [total, questions] = await Promise.all([
        this.prisma.question.count({ where }),
        this.prisma.question.findMany({
          where,
          include: { answers: { where: { isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' } } },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      const items = await this.enrichQaQuestionRows(questions);

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'My Q&A questions fetched',
        data: {
          items,
          status,
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, userId, traceId }, 'listMyQuestions failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Get('api/qa/:questionId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getQuestion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const questionId = req.params.questionId;

    try {
      const question = await this.prisma.question.findFirst({
        where: { id: questionId, visibility: 'COURSE', deletedAt: null },
        select: { id: true, courseId: true, courseVersionId: true, userId: true, isHidden: true },
      });
      if (!question || question.isHidden) {
        return res.status(404).json({ success: false, code: 404, message: 'Question not found', data: null, trace_id: traceId });
      }

      const isAdmin = userRole === 'ADMIN';
      const hasCreatorRole = userRole === 'CREATOR';
      const isThreadAuthor = question.userId === userId;
      let isCourseOwner = false;
      if (!isAdmin && hasCreatorRole && !isThreadAuthor && question.courseId) {
        let course;
        try {
          course = await getCourseById(question.courseId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry this thread', data: null, trace_id: traceId });
        }
        isCourseOwner = course?.instructorId === userId;
      }
      if (!isAdmin && !isCourseOwner && !isThreadAuthor) {
        if (!question.courseId) {
          return res.status(403).json({ success: false, code: 403, message: 'Bạn không có quyền xem thread Q&A này', data: null, trace_id: traceId });
        }
        const enrollment = await this.prisma.enrollment.findUnique({
          where: { userId_courseId: { userId, courseId: question.courseId } },
        });
        if (!enrollment || enrollment.revokedAt) {
          return res.status(403).json({ success: false, code: 403, message: 'Cần enrollment đang hiệu lực để xem thread Q&A này', data: null, trace_id: traceId });
        }
        if (question.courseVersionId) {
          if (enrollment.courseVersionId !== question.courseVersionId) {
            return res.status(403).json({ success: false, code: 403, message: 'Thread Q&A này thuộc CourseVersion khác', data: null, trace_id: traceId });
          }
        } else if (enrollment.courseVersionId) {
          let pinnedVersion: CourseVersionInfo | null;
          try {
            pinnedVersion = await getCourseVersionById(enrollment.courseVersionId, { throwOnUnavailable: true });
          } catch {
            return res.status(503).json({ success: false, code: 503, message: 'Support policy owner is unavailable; retry this thread', data: null, trace_id: traceId });
          }
          if (!pinnedVersion || pinnedVersion.courseId !== question.courseId) {
            return res.status(409).json({ success: false, code: 409, message: 'Pinned course version is unavailable', data: null, trace_id: traceId });
          }
          if (!isLegacyQaPolicy(pinnedVersion)) {
            return res.status(403).json({ success: false, code: 403, message: 'Thread Q&A không thuộc CourseVersion đã ghim', data: null, trace_id: traceId });
          }
        }
      }

      const questionWithAnswers = await this.prisma.question.findFirst({
        where: { id: questionId, visibility: 'COURSE', deletedAt: null },
        include: { answers: { where: { isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' } } },
      });
      if (!questionWithAnswers || questionWithAnswers.isHidden) {
        return res.status(404).json({ success: false, code: 404, message: 'Question not found', data: null, trace_id: traceId });
      }

      const [item] = await this.enrichQaQuestionRows([questionWithAnswers]);
      return res.status(200).json({ success: true, code: 200, message: 'Q&A question fetched', data: item, trace_id: traceId });
    } catch (err) {
      logger.error({ err, questionId, userId, traceId }, 'getQuestion failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Get('api/courses/:courseId/qa')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listQuestions(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;
    const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId : undefined;
    const requestedVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : undefined;
    const rawSearch = typeof req.query.q === 'string' ? req.query.q : '';
    const searchTerm = rawSearch.trim();
    if (searchTerm.length > 120) {
      return res.status(400).json({ success: false, code: 400, message: 'Từ khóa tìm kiếm tối đa 120 ký tự', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      const isEnrolled = Boolean(enrollment && !enrollment.revokedAt);
      const isAdmin = userRole === 'ADMIN';
      const hasCreatorRole = userRole === 'CREATOR';
      let isCourseOwner = false;
      if (!isAdmin && hasCreatorRole) {
        let course;
        try {
          course = await getCourseById(courseId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry this Q&A list', data: null, trace_id: traceId });
        }
        isCourseOwner = course?.instructorId === userId;
      }
      const canAccess = isEnrolled || isAdmin || isCourseOwner;

      if (!canAccess) {
        return res.status(403).json({
          success: false,
          code: 403,
          message: 'Bạn chưa ghi danh khóa học này để xem Q&A',
          data: null,
          trace_id: traceId,
        });
      }

      let pinnedVersion: CourseVersionInfo | null = null;
      let includesLegacyThreads = false;
      const isLearnerRead = isEnrolled && !isAdmin && !isCourseOwner;
      if (isLearnerRead && !enrollment?.courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
      }
      if (isLearnerRead && enrollment?.courseVersionId) {
        try {
          pinnedVersion = await getCourseVersionById(enrollment.courseVersionId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Support policy owner is unavailable; retry this Q&A list', data: null, trace_id: traceId });
        }
        if (!pinnedVersion || pinnedVersion.courseId !== courseId) {
          return res.status(409).json({ success: false, code: 409, message: 'Pinned course version is unavailable', data: null, trace_id: traceId });
        }
        if (!creatorAllowsDedicatedQa(pinnedVersion.creatorContent, pinnedVersion.completionPolicy?.supportPromise)
          && !isLegacyQaPolicy(pinnedVersion)) {
          return res.status(403).json({ success: false, code: 403, message: 'CourseVersion này không bao gồm Q&A', data: null, trace_id: traceId });
        }
        includesLegacyThreads = isLegacyQaPolicy(pinnedVersion);
        if (lessonId && !versionContainsLesson(pinnedVersion, lessonId)) {
          return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion đã ghim', data: null, trace_id: traceId });
        }
      }
      let selectedOwnerVersionId: string | undefined;
      if (!isLearnerRead && requestedVersionId) {
        let selectedVersion: CourseVersionInfo | null;
        try {
          selectedVersion = await getCourseVersionById(requestedVersionId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'CourseVersion owner is unavailable; retry this Q&A search', data: null, trace_id: traceId });
        }
        if (!selectedVersion || selectedVersion.courseId !== courseId) {
          return res.status(404).json({ success: false, code: 404, message: 'CourseVersion not found', data: null, trace_id: traceId });
        }
        selectedOwnerVersionId = selectedVersion.id;
        if (lessonId && !versionContainsLesson(selectedVersion, lessonId)) {
          return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion đã chọn', data: null, trace_id: traceId });
        }
      }

      const where: Record<string, unknown> = {
        courseId,
        visibility: 'COURSE',
        deletedAt: null,
        isHidden: false,
      };
      if (isLearnerRead && enrollment?.courseVersionId) {
        if (includesLegacyThreads) {
          where.AND = [{ OR: [{ courseVersionId: enrollment.courseVersionId }, { courseVersionId: null }] }];
        } else {
          where.courseVersionId = enrollment.courseVersionId;
        }
      } else if (isLearnerRead) {
        where.courseVersionId = null;
      } else if (selectedOwnerVersionId) {
        where.courseVersionId = selectedOwnerVersionId;
      }
      if (lessonId) where.lessonId = lessonId;
      if (searchTerm) {
        where.OR = [
          { title: { contains: searchTerm, mode: 'insensitive' } },
          { content: { contains: searchTerm, mode: 'insensitive' } },
        ];
      }
      if (req.query.unanswered === 'true') where.answers = { none: { isHidden: false, deletedAt: null } };

      const questions = await this.prisma.question.findMany({
        where,
        include: {
          answers: {
            where: { isHidden: false, deletedAt: null },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const questionUserIds = Array.from(
        new Set([
          ...questions.map((q) => q.userId),
          ...questions.flatMap((q) => q.answers.map((a) => a.userId)),
        ]),
      );

      const usersMap = await getUsersBatch(questionUserIds);

      const enrichedQuestions = questions.map((q) => ({
        ...q,
        userName: usersMap[q.userId]?.name || 'Học viên',
        userRole: usersMap[q.userId]?.role || 'STUDENT',
        answers: q.answers.map((a) => {
          const userRole = usersMap[a.userId]?.role || 'STUDENT';
          const isCreator = userRole === 'CREATOR' || userRole === 'ADMIN';
          return {
            ...a,
            userName: usersMap[a.userId]?.name || 'Người dùng',
            userRole,
            isCreator,
            isInstructor: isCreator,
          };
        }),
      }));

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Q&A questions fetched',
        data: enrichedQuestions,
        trace_id: traceId,
      });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/qa')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createQuestion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;
    const { title, content, lessonId, idempotencyKey } = (req.body ?? {}) as { title?: string; content?: string; lessonId?: string; idempotencyKey?: string };

    if (!title?.trim() || !content?.trim() || title.trim().length > 200 || content.trim().length > 5000
      || (idempotencyKey !== undefined && !isUuid(idempotencyKey))) {
      return res.status(400).json({ success: false, code: 400, message: 'Title and content are required', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      if (!enrollment || enrollment.revokedAt) {
        return res.status(403).json({ success: false, code: 403, message: 'Chỉ học viên ghi danh mới được đặt câu hỏi', data: null, trace_id: traceId });
      }

      if (!enrollment.courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
      }
      let version;
      try {
        version = await getCourseVersionById(enrollment.courseVersionId, { throwOnUnavailable: true });
      } catch {
        return res.status(503).json({ success: false, code: 503, message: 'Support policy owner is unavailable; retry this question', data: null, trace_id: traceId });
      }
      if (!version || version.courseId !== courseId) {
        return res.status(409).json({ success: false, code: 409, message: 'Pinned course version is unavailable', data: null, trace_id: traceId });
      }
      if (!creatorAllowsDedicatedQa(version.creatorContent, version.completionPolicy?.supportPromise)) {
        return res.status(403).json({ success: false, code: 403, message: 'Nội dung này không bao gồm Q&A riêng với Creator', data: null, trace_id: traceId });
      }
      if (lessonId) {
        const versionLesson = version?.sections.flatMap((section) => section.lessons).find((lesson) =>
          lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
        );
        if (!version || !versionLesson || version.courseId !== courseId) {
          return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc phiên bản khóa học đã ghi danh', data: null, trace_id: traceId });
        }
      }

      const normalizedTitle = title.trim();
      const normalizedContent = content.trim();
      if (idempotencyKey) {
        const existing = await this.prisma.question.findUnique({
          where: { userId_courseId_clientRequestId: { userId, courseId, clientRequestId: idempotencyKey } },
        });
        if (existing) {
          const matches = existing.courseVersionId === enrollment.courseVersionId
            && existing.lessonId === (lessonId ?? null)
            && existing.title === normalizedTitle
            && existing.content === normalizedContent;
          if (!matches) return res.status(409).json({ success: false, code: 409, message: 'Idempotency key was already used for a different question', data: null, trace_id: traceId });
          return res.status(200).json({ success: true, code: 200, message: 'Question request already completed', data: existing, trace_id: traceId });
        }
      }

      let course;
      try {
        course = await getCourseById(courseId, { throwOnUnavailable: true });
      } catch {
        return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry this question', data: null, trace_id: traceId });
      }
      if (!course) {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
      }

      const question = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollment.id} FOR UPDATE`;
        const current = await tx.enrollment.findUnique({ where: { id: enrollment.id } });
        if (!current || current.revokedAt || current.courseVersionId !== enrollment.courseVersionId) {
          throw new RestoreEnrollmentConflictError('Enrollment changed; reload before asking a question');
        }
        const created = await tx.question.create({
          data: {
            courseId,
            courseVersionId: enrollment.courseVersionId,
            lessonId,
            enrollmentId: enrollment.id,
            userId,
            title: normalizedTitle,
            content: normalizedContent,
            ...(idempotencyKey ? { clientRequestId: idempotencyKey } : {}),
            visibility: 'COURSE',
          },
        });
        await enqueueQaQuestionCreatedOutbox(tx, {
          question_id: created.id,
          actor_user_id: userId,
          recipient_user_id: course.instructorId,
          course_id: courseId,
          ...(enrollment.courseVersionId ? { course_version_id: enrollment.courseVersionId } : {}),
          ...(lessonId ? { lesson_id: lessonId } : {}),
          title: created.title,
          created_at: created.createdAt.toISOString(),
        }, traceId);
        return created;
      });

      return res.status(201).json({
        success: true,
        code: 201,
        message: 'Question created successfully',
        data: question,
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof RestoreEnrollmentConflictError) {
        return res.status(409).json({ success: false, code: 409, message: err.message, data: null, trace_id: traceId });
      }
      if (idempotencyKey && isPrismaUniqueConflict(err)) {
        try {
          const existing = await this.prisma.question.findUnique({
            where: { userId_courseId_clientRequestId: { userId, courseId, clientRequestId: idempotencyKey } },
          });
          if (existing && existing.courseVersionId === (await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } }))?.courseVersionId
            && existing.lessonId === (lessonId ?? null) && existing.title === title.trim() && existing.content === content.trim()) {
            return res.status(200).json({ success: true, code: 200, message: 'Question request already completed', data: existing, trace_id: traceId });
          }
          return res.status(409).json({ success: false, code: 409, message: 'Idempotency key was already used for a different question', data: null, trace_id: traceId });
        } catch (replayError) {
          logger.error({ err: replayError, traceId, courseId, userId }, 'Question idempotency replay lookup failed');
          return res.status(503).json({ success: false, code: 503, message: 'Could not verify question request retry', data: null, trace_id: traceId });
        }
      }
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/qa/:questionId/answers')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createAnswer(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || 'STUDENT').toUpperCase();
    const { courseId, questionId } = req.params;
    const { content, idempotencyKey } = (req.body ?? {}) as { content?: string; idempotencyKey?: string };

    if (!content?.trim() || content.trim().length > 5000 || (idempotencyKey !== undefined && !isUuid(idempotencyKey))) {
      return res.status(400).json({ success: false, code: 400, message: 'Answer content is required', data: null, trace_id: traceId });
    }

    try {
      const question = await this.prisma.question.findFirst({
        where: { id: questionId, courseId, visibility: 'COURSE', deletedAt: null },
      });

      if (!question || question.isHidden) {
        return res.status(404).json({ success: false, code: 404, message: 'Question not found', data: null, trace_id: traceId });
      }

      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      const hasCreatorRole = userRole === 'CREATOR';
      let course = null;
      if (hasCreatorRole) {
        try {
          course = await getCourseById(courseId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry this answer', data: null, trace_id: traceId });
        }
        if (!course) {
          return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
        }
        if (typeof course.instructorId !== 'string' || course.instructorId.trim().length === 0) {
          return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry this answer', data: null, trace_id: traceId });
        }
      }
      const canAnswerWithoutEnrollment = userRole === 'ADMIN' || course?.instructorId === userId;

      if ((!enrollment || enrollment.revokedAt) && !canAnswerWithoutEnrollment) {
        return res.status(403).json({ success: false, code: 403, message: 'Cần enrollment đang hiệu lực hoặc quyền Creator sở hữu Course để trả lời', data: null, trace_id: traceId });
      }

      if (canAnswerWithoutEnrollment && userRole !== 'ADMIN') {
        const eligibility = await checkCreatorMutationEligibility(userId, userRole, traceId);
        if (!eligibility.allowed) {
          return res.status(eligibility.statusCode).json({
            success: false,
            code: eligibility.statusCode,
            message: eligibility.message,
            data: null,
            trace_id: traceId,
          });
        }
      }

      if (
        question.courseVersionId &&
        !canAnswerWithoutEnrollment &&
        enrollment?.courseVersionId !== question.courseVersionId
      ) {
        return res.status(403).json({ success: false, code: 403, message: 'Thread Q&A này thuộc phiên bản khóa học khác', data: null, trace_id: traceId });
      }

      // Explicit threads are checked against their pinned version. Null-version
      // threads keep their legacy reply path only for legacy enrollments.
      if (question.courseVersionId) {
        let threadVersion;
        try { threadVersion = await getCourseVersionById(question.courseVersionId, { throwOnUnavailable: true }); }
        catch {
          return res.status(503).json({ success: false, code: 503, message: 'Support policy owner is unavailable; retry this answer', data: null, trace_id: traceId });
        }
        if (!threadVersion || threadVersion.courseId !== courseId) {
          return res.status(409).json({ success: false, code: 409, message: 'Thread course version is unavailable', data: null, trace_id: traceId });
        }
        if (!creatorAllowsDedicatedQa(threadVersion.creatorContent, threadVersion.completionPolicy?.supportPromise)) {
          return res.status(403).json({ success: false, code: 403, message: 'Nội dung này không bao gồm Q&A riêng với Creator', data: null, trace_id: traceId });
        }
      } else if (!canAnswerWithoutEnrollment && enrollment?.courseVersionId) {
        let pinnedVersion;
        try {
          pinnedVersion = await getCourseVersionById(enrollment.courseVersionId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Support policy owner is unavailable; retry this answer', data: null, trace_id: traceId });
        }
        if (!pinnedVersion || pinnedVersion.courseId !== courseId) {
          return res.status(409).json({ success: false, code: 409, message: 'Pinned course version is unavailable', data: null, trace_id: traceId });
        }
        if (!isLegacyQaPolicy(pinnedVersion)) {
          return res.status(403).json({ success: false, code: 403, message: 'Thread Q&A is only available to legacy enrollments', data: null, trace_id: traceId });
        }
      }
      const normalizedContent = content.trim();
      if (idempotencyKey) {
        const existing = await this.prisma.answer.findUnique({
          where: { userId_questionId_clientRequestId: { userId, questionId, clientRequestId: idempotencyKey } },
        });
        if (existing) {
          if (existing.content !== normalizedContent) return res.status(409).json({ success: false, code: 409, message: 'Idempotency key was already used for a different answer', data: null, trace_id: traceId });
          return res.status(200).json({ success: true, code: 200, message: 'Answer request already completed', data: this.presentQaAnswer(existing), trace_id: traceId });
        }
      }
      const answer = await this.prisma.$transaction(async (tx) => {
        if (!canAnswerWithoutEnrollment && enrollment) {
          await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollment.id} FOR UPDATE`;
          const current = await tx.enrollment.findUnique({ where: { id: enrollment.id } });
          if (!current || current.revokedAt || current.courseVersionId !== enrollment.courseVersionId) {
            throw new RestoreEnrollmentConflictError('Enrollment changed; reload before answering this question');
          }
        }
        const created = await tx.answer.create({
          data: {
            questionId,
            enrollmentId: enrollment?.id ?? null,
            userId,
            userRole,
            content: normalizedContent,
            isInstructor: canAnswerWithoutEnrollment,
            ...(idempotencyKey ? { clientRequestId: idempotencyKey } : {}),
          },
        });

        await tx.question.update({
          where: { id: questionId },
          data: { isAnswered: true },
        });

        if (canAnswerWithoutEnrollment && question.userId !== userId) {
          await enqueueQaAnswerCreatedOutbox(tx, {
            answer_id: created.id,
            question_id: question.id,
            actor_user_id: userId,
            recipient_user_id: question.userId,
            course_id: courseId,
            ...(question.courseVersionId ? { course_version_id: question.courseVersionId } : {}),
            ...(question.lessonId ? { lesson_id: question.lessonId } : {}),
            created_at: created.createdAt.toISOString(),
          }, traceId);
        }

        return created;
      });

      return res.status(201).json({
        success: true,
        code: 201,
        message: 'Answer created successfully',
        data: this.presentQaAnswer(answer),
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof RestoreEnrollmentConflictError) {
        return res.status(409).json({ success: false, code: 409, message: err.message, data: null, trace_id: traceId });
      }
      if (idempotencyKey && isPrismaUniqueConflict(err)) {
        try {
          const existing = await this.prisma.answer.findUnique({
            where: { userId_questionId_clientRequestId: { userId, questionId, clientRequestId: idempotencyKey } },
          });
          if (existing?.content === content.trim()) {
          return res.status(200).json({ success: true, code: 200, message: 'Answer request already completed', data: this.presentQaAnswer(existing), trace_id: traceId });
          }
          return res.status(409).json({ success: false, code: 409, message: 'Idempotency key was already used for a different answer', data: null, trace_id: traceId });
        } catch (replayError) {
          logger.error({ err: replayError, traceId, courseId, questionId, userId }, 'Answer idempotency replay lookup failed');
          return res.status(503).json({ success: false, code: 503, message: 'Could not verify answer request retry', data: null, trace_id: traceId });
        }
      }
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/qa/:questionId/moderate')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async moderateQuestion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'ADMIN') return res.status(403).json({ success: false, code: 403, message: 'Admin only', data: null, trace_id: traceId });
    const reason = String((req.body as { reason?: unknown } | undefined)?.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ success: false, code: 400, message: 'Moderation reason is required', data: null, trace_id: traceId });
    const updated = await this.prisma.question.updateMany({
      where: { id: req.params.questionId, courseId: req.params.courseId, visibility: 'COURSE', deletedAt: null },
      data: { isHidden: true, hiddenReason: reason },
    });
    if (updated.count === 0) return res.status(404).json({ success: false, code: 404, message: 'Question not found', data: null, trace_id: traceId });
    return res.status(200).json({ success: true, code: 200, message: 'Question hidden', data: { questionId: req.params.questionId, reason }, trace_id: traceId });
  }

  @Get('api/courses/:courseId/faqs')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listCourseFaqs(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId } = req.params;
    const requestedVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : undefined;
    const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId : undefined;

    try {
      const isAdmin = userRole === 'ADMIN';
      let isEditorView = isAdmin;
      let courseVersionId: string | undefined;
      let course: Awaited<ReturnType<typeof getCourseById>> = null;

      if (isAdmin) {
        courseVersionId = requestedVersionId;
      } else if (userRole === 'CREATOR') {
        try {
          course = await getCourseById(courseId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry FAQ list', data: null, trace_id: traceId });
        }
        if (!course) return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
        if (course.instructorId === userId) {
          isEditorView = true;
          courseVersionId = requestedVersionId || course.activeVersionId || undefined;
        }
      }

      if (!isEditorView) {
        const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
        if (!enrollment || enrollment.revokedAt) {
          return res.status(403).json({ success: false, code: 403, message: 'Cần enrollment đang hiệu lực để xem FAQ', data: null, trace_id: traceId });
        }
        if (!enrollment.courseVersionId) {
          return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
        }
        courseVersionId = enrollment.courseVersionId;
      }

      let faqVersion: CourseVersionInfo | null = null;
      if (courseVersionId) {
        const versionResult = await this.resolveFaqCourseVersion(courseId, courseVersionId, traceId);
        if (versionResult.error) {
          return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
        }
        faqVersion = versionResult.version ?? null;
        if (lessonId && faqVersion && !versionContainsLesson(faqVersion, lessonId)) {
          return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion đã chọn', data: null, trace_id: traceId });
        }
      } else if (!isAdmin) {
        return res.status(409).json({ success: false, code: 409, message: 'Course chưa có CourseVersion để đọc FAQ', data: null, trace_id: traceId });
      }

      const where: Record<string, unknown> = { courseId };
      if (courseVersionId) where.courseVersionId = courseVersionId;
      if (lessonId) where.lessonId = lessonId;
      if (!isEditorView) {
        where.isPublished = true;
        where.hiddenAt = null;
      }
      const faqs = await this.prisma.courseFaq.findMany({
        where,
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      });
      const withSourceStatus = await this.annotateCourseFaqSources(faqs);
      const visibleFaqs = isEditorView
        ? withSourceStatus
        : withSourceStatus.filter((faq) => faq.sourceAvailable && !faq.hiddenAt);
      return res.status(200).json({
        success: true, code: 200, message: 'Course FAQs fetched',
        data: visibleFaqs.map((faq) => this.toCourseFaqDto(faq, isEditorView)), trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, courseId, userId, traceId }, 'listCourseFaqs failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/faqs')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createCourseFaq(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const commandId = typeof body.commandId === 'string' ? body.commandId : '';
    const courseVersionId = typeof body.courseVersionId === 'string' ? body.courseVersionId : '';
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    const lessonId = typeof body.lessonId === 'string' && body.lessonId.trim() ? body.lessonId.trim() : null;
    const sourceQuestionId = typeof body.sourceQuestionId === 'string' && body.sourceQuestionId.trim() ? body.sourceQuestionId.trim() : null;
    const sourceAnswerId = typeof body.sourceAnswerId === 'string' && body.sourceAnswerId.trim() ? body.sourceAnswerId.trim() : null;

    if (!isUuid(commandId) || !courseVersionId || question.length < 5 || question.length > 2_000 || answer.length < 5 || answer.length > 10_000
      || (body.lessonId !== undefined && body.lessonId !== null && typeof body.lessonId !== 'string')
      || (body.sourceQuestionId !== undefined && body.sourceQuestionId !== null && typeof body.sourceQuestionId !== 'string')
      || (body.sourceAnswerId !== undefined && body.sourceAnswerId !== null && typeof body.sourceAnswerId !== 'string')) {
      return res.status(400).json({ success: false, code: 400, message: 'FAQ fields or commandId are invalid', data: null, trace_id: traceId });
    }
    if (Boolean(sourceQuestionId) !== Boolean(sourceAnswerId)) {
      return res.status(400).json({ success: false, code: 400, message: 'FAQ source question and answer must be selected together', data: null, trace_id: traceId });
    }

    const authorization = await this.authorizeCourseFaqMutation(courseId, userId, userRole, traceId);
    if (!authorization.allowed) {
      return res.status(authorization.statusCode).json({ success: false, code: authorization.statusCode, message: authorization.message, data: null, trace_id: traceId });
    }

    try {
      const versionResult = await this.resolveFaqCourseVersion(courseId, courseVersionId, traceId);
      if (versionResult.error) {
        return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
      }
      const version = versionResult.version!;
      if (lessonId && !versionContainsLesson(version, lessonId)) {
        return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion đã chọn', data: null, trace_id: traceId });
      }
      if (sourceQuestionId && !(await this.validateCourseFaqSource({ courseId, courseVersionId, sourceQuestionId, sourceAnswerId }))) {
        return res.status(409).json({ success: false, code: 409, message: 'Nguồn FAQ không còn hợp lệ trong CourseVersion này', data: null, trace_id: traceId });
      }

      const existing = await this.prisma.courseFaq.findUnique({ where: { clientRequestId: commandId } });
      if (existing) {
        const sameRequest = existing.courseId === courseId && existing.courseVersionId === courseVersionId
          && existing.createdById === userId && existing.question === question && existing.answer === answer
          && existing.lessonId === lessonId && existing.sourceQuestionId === sourceQuestionId && existing.sourceAnswerId === sourceAnswerId;
        if (!sameRequest) return res.status(409).json({ success: false, code: 409, message: 'commandId đã được dùng cho FAQ khác', data: null, trace_id: traceId });
        return res.status(200).json({ success: true, code: 200, message: 'FAQ draft already created', data: this.toCourseFaqDto(existing, true), trace_id: traceId });
      }

      const faq = await this.prisma.courseFaq.create({
        data: {
          courseId, courseVersionId, lessonId, question, answer,
          sourceQuestionId, sourceAnswerId,
          revision: 0, displayOrder: 0, isPublished: false, clientRequestId: commandId,
          createdById: userId, updatedById: userId,
        },
      });
      return res.status(201).json({ success: true, code: 201, message: 'FAQ draft created', data: this.toCourseFaqDto(faq, true), trace_id: traceId });
    } catch (err) {
      if (isPrismaUniqueConflict(err)) {
        const replay = await this.prisma.courseFaq.findUnique({ where: { clientRequestId: commandId } });
        if (replay && replay.courseId === courseId && replay.courseVersionId === courseVersionId && replay.createdById === userId
          && replay.question === question && replay.answer === answer && replay.lessonId === lessonId
          && replay.sourceQuestionId === sourceQuestionId && replay.sourceAnswerId === sourceAnswerId) {
          return res.status(200).json({ success: true, code: 200, message: 'FAQ draft already created', data: this.toCourseFaqDto(replay, true), trace_id: traceId });
        }
        return res.status(409).json({ success: false, code: 409, message: 'FAQ draft retry conflicts with an existing command', data: null, trace_id: traceId });
      }
      logger.error({ err, courseId, userId, traceId }, 'createCourseFaq failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Put('api/courses/:courseId/faqs/:faqId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateCourseFaq(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId, faqId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const expectedRevision = body.expectedRevision;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    const isPublished = body.isPublished;
    const displayOrder = body.displayOrder;

    if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0
      || question.length < 5 || question.length > 2_000 || answer.length < 5 || answer.length > 10_000
      || typeof isPublished !== 'boolean' || typeof displayOrder !== 'number' || !Number.isSafeInteger(displayOrder) || displayOrder < 0 || displayOrder > 100_000
      || (body.lessonId !== undefined && body.lessonId !== null && typeof body.lessonId !== 'string')) {
      return res.status(400).json({ success: false, code: 400, message: 'FAQ update fields are invalid', data: null, trace_id: traceId });
    }

    try {
      const faq = await this.prisma.courseFaq.findUnique({ where: { id: faqId } });
      if (!faq || faq.courseId !== courseId) return res.status(404).json({ success: false, code: 404, message: 'FAQ not found', data: null, trace_id: traceId });
      const authorization = await this.authorizeCourseFaqMutation(courseId, userId, userRole, traceId);
      if (!authorization.allowed) {
        return res.status(authorization.statusCode).json({ success: false, code: authorization.statusCode, message: authorization.message, data: null, trace_id: traceId });
      }
      if (faq.hiddenAt && !authorization.isAdmin) {
        return res.status(403).json({ success: false, code: 403, message: 'FAQ đang bị ẩn để kiểm duyệt', data: null, trace_id: traceId });
      }
      const versionResult = await this.resolveFaqCourseVersion(courseId, faq.courseVersionId, traceId);
      if (versionResult.error) {
        return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
      }
      const lessonId = Object.prototype.hasOwnProperty.call(body, 'lessonId')
        ? (typeof body.lessonId === 'string' && body.lessonId.trim() ? body.lessonId.trim() : null)
        : faq.lessonId;
      if (lessonId && !versionContainsLesson(versionResult.version!, lessonId)) {
        return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion FAQ này', data: null, trace_id: traceId });
      }
      const sourceQuestionId = Object.prototype.hasOwnProperty.call(body, 'sourceQuestionId')
        ? (typeof body.sourceQuestionId === 'string' && body.sourceQuestionId.trim() ? body.sourceQuestionId.trim() : null)
        : faq.sourceQuestionId;
      const sourceAnswerId = Object.prototype.hasOwnProperty.call(body, 'sourceAnswerId')
        ? (typeof body.sourceAnswerId === 'string' && body.sourceAnswerId.trim() ? body.sourceAnswerId.trim() : null)
        : faq.sourceAnswerId;
      if ((Object.prototype.hasOwnProperty.call(body, 'sourceQuestionId') && body.sourceQuestionId !== null && typeof body.sourceQuestionId !== 'string')
        || (Object.prototype.hasOwnProperty.call(body, 'sourceAnswerId') && body.sourceAnswerId !== null && typeof body.sourceAnswerId !== 'string')
        || Boolean(sourceQuestionId) !== Boolean(sourceAnswerId)) {
        return res.status(400).json({ success: false, code: 400, message: 'FAQ source fields are invalid', data: null, trace_id: traceId });
      }
      const sourceChanged = Object.prototype.hasOwnProperty.call(body, 'sourceQuestionId') || Object.prototype.hasOwnProperty.call(body, 'sourceAnswerId');
      if ((isPublished || sourceChanged) && sourceQuestionId
        && !(await this.validateCourseFaqSource({ courseId, courseVersionId: faq.courseVersionId, sourceQuestionId, sourceAnswerId }))) {
        return res.status(409).json({ success: false, code: 409, message: 'Nguồn FAQ đã bị ẩn, xóa hoặc không thuộc cùng CourseVersion', data: null, trace_id: traceId });
      }

      const now = new Date();
      const changed = await this.prisma.courseFaq.updateMany({
        where: { id: faqId, courseId, revision: expectedRevision },
        data: {
          question, answer, lessonId, sourceQuestionId, sourceAnswerId, displayOrder,
          isPublished,
          ...(isPublished ? { publishedById: userId, publishedAt: now } : {}),
          ...(authorization.isAdmin && faq.hiddenAt ? { hiddenById: null, hiddenAt: null, hiddenReason: null } : {}),
          updatedById: userId,
          revision: { increment: 1 },
        },
      });
      if (changed.count === 0) {
        return res.status(409).json({ success: false, code: 409, message: 'FAQ revision đã thay đổi. Hãy tải bản máy chủ để đối chiếu; nội dung đang sửa vẫn được giữ ở trình duyệt.', data: null, trace_id: traceId });
      }
      const updated = await this.prisma.courseFaq.findUnique({ where: { id: faqId } });
      if (!updated) return res.status(409).json({ success: false, code: 409, message: 'FAQ vừa thay đổi; hãy tải lại trước khi tiếp tục.', data: null, trace_id: traceId });
      return res.status(200).json({ success: true, code: 200, message: 'FAQ updated', data: this.toCourseFaqDto(updated, true), trace_id: traceId });
    } catch (err) {
      logger.error({ err, courseId, faqId, userId, traceId }, 'updateCourseFaq failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/faqs/:faqId/reports')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async reportCourseFaq(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId, faqId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
    if (reason.length < 3 || reason.length > 2_000 || !isUuid(idempotencyKey)) {
      return res.status(400).json({ success: false, code: 400, message: 'Lý do và idempotencyKey không hợp lệ', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
      if (!enrollment || enrollment.revokedAt) {
        return res.status(403).json({ success: false, code: 403, message: 'Cần enrollment đang hiệu lực để báo cáo FAQ', data: null, trace_id: traceId });
      }
      if (!enrollment.courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
      }
      const versionResult = await this.resolveFaqCourseVersion(courseId, enrollment.courseVersionId, traceId);
      if (versionResult.error) {
        return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
      }
      const faq = await this.prisma.courseFaq.findUnique({ where: { id: faqId } });
      if (!faq || faq.courseId !== courseId || faq.courseVersionId !== enrollment.courseVersionId || !faq.isPublished || faq.hiddenAt) {
        return res.status(404).json({ success: false, code: 404, message: 'FAQ not found', data: null, trace_id: traceId });
      }
      const [withSourceStatus] = await this.annotateCourseFaqSources([faq]);
      if (!withSourceStatus.sourceAvailable) {
        return res.status(404).json({ success: false, code: 404, message: 'FAQ source is unavailable', data: null, trace_id: traceId });
      }

      const duplicate = await this.prisma.courseFaqReport.findUnique({ where: { faqId_reporterId: { faqId, reporterId: userId } } });
      if (duplicate) {
        return res.status(200).json({ success: true, code: 200, message: 'FAQ report already recorded', data: { id: duplicate.id, status: duplicate.status }, trace_id: traceId });
      }
      const report = await this.prisma.courseFaqReport.create({
        data: { faqId, reporterId: userId, reason, idempotencyKey },
      });
      return res.status(201).json({ success: true, code: 201, message: 'FAQ report submitted', data: { id: report.id, status: report.status }, trace_id: traceId });
    } catch (err) {
      if (isPrismaUniqueConflict(err)) {
        const duplicate = await this.prisma.courseFaqReport.findUnique({ where: { faqId_reporterId: { faqId, reporterId: userId } } });
        if (duplicate) return res.status(200).json({ success: true, code: 200, message: 'FAQ report already recorded', data: { id: duplicate.id, status: duplicate.status }, trace_id: traceId });
      }
      logger.error({ err, courseId, faqId, userId, traceId }, 'reportCourseFaq failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Get('api/admin/course-faq-reports')
  @UseGuards(AuthGuard, ActiveAccountGuard, AdminGuard)
  async listCourseFaqReports(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const reports = await this.prisma.courseFaqReport.findMany({
        where: { status: 'OPEN' },
        include: { faq: { select: {
          id: true, courseId: true, courseVersionId: true, lessonId: true, question: true, answer: true,
          revision: true, displayOrder: true, isPublished: true, hiddenAt: true,
        } } },
        orderBy: { createdAt: 'asc' },
      });
      return res.status(200).json({
        success: true, code: 200, message: 'FAQ moderation reports fetched',
        data: reports.map((report: any) => ({
          id: report.id, faqId: report.faqId, reason: report.reason,
          status: report.status, createdAt: report.createdAt,
          faq: {
            id: report.faq.id, courseId: report.faq.courseId, courseVersionId: report.faq.courseVersionId,
            lessonId: report.faq.lessonId, question: report.faq.question, answer: report.faq.answer,
            revision: report.faq.revision, displayOrder: report.faq.displayOrder,
            isPublished: report.faq.isPublished, isHidden: Boolean(report.faq.hiddenAt),
          },
        })), trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, traceId }, 'listCourseFaqReports failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Patch('api/admin/course-faq-reports/:reportId')
  @UseGuards(AuthGuard, ActiveAccountGuard, AdminGuard)
  async resolveCourseFaqReport(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { reportId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = body.action;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const expectedRevision = typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined;
    if ((action !== 'HIDE' && action !== 'DISMISS') || reason.length < 3 || reason.length > 2_000
      || (action === 'HIDE' && (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0))) {
      return res.status(400).json({ success: false, code: 400, message: 'Moderation action, reason or revision is invalid', data: null, trace_id: traceId });
    }

    try {
      const report = await this.prisma.courseFaqReport.findUnique({ where: { id: reportId }, include: { faq: true } });
      if (!report || report.status !== 'OPEN') {
        return res.status(404).json({ success: false, code: 404, message: 'Open FAQ report not found', data: null, trace_id: traceId });
      }
      const result = await this.prisma.$transaction(async (tx) => {
        if (action === 'HIDE') {
          const hidden = await tx.courseFaq.updateMany({
            where: { id: report.faqId, revision: expectedRevision, hiddenAt: null },
            data: {
              isPublished: false, hiddenById: userId, hiddenAt: new Date(), hiddenReason: reason,
              updatedById: userId, revision: { increment: 1 },
            },
          });
          if (hidden.count === 0) throw new CourseFaqConflictError('FAQ revision changed or it was already moderated');
        }
        const updated = await tx.courseFaqReport.updateMany({
          where: { id: reportId, status: 'OPEN' },
          data: { status: action === 'HIDE' ? 'RESOLVED' : 'DISMISSED', resolvedById: userId, resolvedAt: new Date(), resolutionReason: reason },
        });
        if (updated.count === 0) throw new CourseFaqConflictError('FAQ report was already resolved');
        return { reportId, faqId: report.faqId, status: action === 'HIDE' ? 'RESOLVED' : 'DISMISSED' };
      });
      return res.status(200).json({ success: true, code: 200, message: 'FAQ report resolved', data: result, trace_id: traceId });
    } catch (err) {
      if (err instanceof CourseFaqConflictError) {
        return res.status(409).json({ success: false, code: 409, message: err.message, data: null, trace_id: traceId });
      }
      logger.error({ err, reportId, traceId }, 'resolveCourseFaqReport failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
}
