import crypto from 'node:crypto';
import { BadRequestException, ConflictException, Controller, Get, Post, Put, Delete, Req, Res, UseGuards, HttpException } from '@nestjs/common';
import type { Request, Response } from '../../common/http.js';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/index.js';
import {
  CreatorContractError,
  CreatorSkillCompositionSchema,
  CreatorSkillImportCommandSchema,
  CreatorContentDocumentSchema,
  parseCreatorContentDocument,
  type ApiResponse,
  type CreatorSkillImportResult,
} from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../lib/prisma-errors.js';
import { invalidateCourseDiscoveryCaches } from './application/course-cache.js';
import { fetchWithTimeout } from '../../lib/http.js';
import { AuthGuard, internalHeaders, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { CreatorContentSnapshotSchema } from '../curriculum/domain/course-version.validator.js';
import { CoursePublishService, type PublishGuardState } from './application/course-publish.service.js';
import { publishCourseSchema } from './application/course-publish.contract.js';
import { CourseVersionService } from './application/course-version.service.js';
import { CreatorReviewService } from './application/creator-review.service.js';
import { checkCreatorMutationEligibility } from '../../infrastructure/clients/auth-client.js';
import { fetchInternalMediaReadiness } from '../../infrastructure/clients/media-client.js';
import { runCreatorWorkflowCommand, stableJsonStringify } from '../creator-path/application/creator-workflow-command.js';
import { withCourseDraftLock, computeEffectiveCourseMetadata, getDraftPreview } from '../curriculum/application/course-authoring-command.js';
import { CreatorSkillImportError, planCreatorContentImport, planCreatorSkillImport } from './domain/creator-skill-composition.js';
import { CourseQueryService } from './application/course-query.service.js';
import { CourseManagementService, syncCreatorContentPrimaryLesson } from './application/course-management.service.js';

const draftFile = z.object({ mediaAssetId: z.string().uuid(), filename: z.string().max(200) }).strict();
const partialContentSchema = z.object({
  values: z.object({
    title: z.string().max(150), description: z.string().max(4000),
    level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']), language: z.string().max(20),
    format: z.enum(['VIDEO', 'ARTICLE']), articleSource: z.enum(['TEXT', 'PDF']),
    body: z.string().max(100000), pdf: draftFile.extend({ kind: z.literal('PDF').optional() }).nullable(),
    videoKind: z.enum(['MEDIA', 'YOUTUBE']), mediaAssetId: z.union([z.literal(''), z.string().uuid()]),
    youtubeUrl: z.string().max(2048),
    attachments: z.array(draftFile.extend({ title: z.string().max(200) })).max(10),
  }).strict(),
  practices: z.array(z.object({
    key: z.string().max(160), title: z.string().max(200), prompt: z.string().max(10000),
    successCriteria: z.array(z.string().max(12011)).max(12),
    starterMaterials: z.array(z.object({ title: z.string().max(200), mediaAssetId: z.string().uuid() }).strict()).max(5),
    hint: z.string().max(10000).optional(), solution: z.string().max(20000).optional(),
    order: z.number().int().min(0).max(49),
  }).strict()).max(50),
}).strict();

const draftSaveSchema = z.object({
  commandId: z.string().uuid('Invalid commandId'),
  expectedRevision: z.number().int().min(0).optional(),
  metadata: z.object({
    title: z.string().min(3).optional(),
    description: z.string().optional(),
    price: z.number().min(0).optional(),
    level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
    thumbnail: z.string().url().optional(),
    categoryId: z.string().min(1).nullable().optional(),
  }).optional(),
  authoringDraft: z.record(z.string(), z.unknown()).optional(),
  primaryLessonPatch: z.object({
    title: z.string().min(2).optional(),
    videoUrl: z.string().url().nullable().optional(),
    mediaAssetId: z.string().uuid().nullable().optional(),
    content: z.string().max(5000).nullable().optional(),
    isFree: z.boolean().optional(),
  }).optional(),
}).strict().superRefine((value, context) => {
  const partial = value.authoringDraft?.creatorContentPartial;
  const document = value.authoringDraft?.creatorContentDocument;
  if (partial !== undefined && (value.expectedRevision === undefined || document !== undefined
    || !partialContentSchema.safeParse(partial).success)) {
    context.addIssue({ code: 'custom', path: ['authoringDraft', 'creatorContentPartial'], message: 'Invalid Content draft' });
  }
  if (document === undefined) return;
  const parsed = CreatorContentDocumentSchema.safeParse(document);
  if (parsed.success) return;
  for (const issue of parsed.error.issues) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['authoringDraft', 'creatorContentDocument', ...issue.path],
      message: issue.message,
    });
  }
});

const draftArchiveSchema = z.object({
  commandId: z.string().uuid('Invalid commandId'),
  expectedRevision: z.number().int().min(0).optional(),
  reason: z.string().max(2000).optional(),
}).strict();

const draftRestoreSchema = z.object({
  commandId: z.string().uuid('Invalid commandId'),
  expectedRevision: z.number().int().min(0).optional(),
  reason: z.string().max(2000).optional(),
}).strict();

// Schema tao khoa hoc
const createCourseSchema = z.object({
  title: z.string().min(3, 'Tieu de toi thieu 3 ky tu'),
  description: z.string().optional(),
  price: z.number().min(0, 'Gia phai >= 0').default(0),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'),
  categoryId: z.string().min(1, 'Category khong hop le').optional(),
  creatorResourceKind: z.enum(['COURSE', 'SKILL', 'CONTENT']).default('COURSE'),
  format: z.literal('SINGLE_VIDEO').optional(),
  contentFormat: z.enum(['VIDEO', 'ARTICLE']).optional(),
  idempotencyKey: z.string().uuid().optional(),
}).strict().superRefine((value, context) => {
  if (value.format === 'SINGLE_VIDEO' && !value.idempotencyKey) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['idempotencyKey'], message: 'Single-video creation requires an idempotency key' });
  }
  if (value.format === 'SINGLE_VIDEO' && value.creatorResourceKind !== 'COURSE') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['creatorResourceKind'], message: 'Single-video content is a Course resource' });
  }
  if (value.creatorResourceKind === 'SKILL' && !value.idempotencyKey) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['idempotencyKey'], message: 'Skill creation requires an idempotency key' });
  }
  if (value.creatorResourceKind === 'CONTENT' && !value.idempotencyKey) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['idempotencyKey'], message: 'Content creation requires an idempotency key' });
  }
  if (value.creatorResourceKind === 'CONTENT' && !value.contentFormat) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['contentFormat'], message: 'Choose VIDEO or ARTICLE for new Content' });
  }
  if (value.creatorResourceKind !== 'CONTENT' && value.contentFormat) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['contentFormat'], message: 'contentFormat is only supported for Creator Content' });
  }
});

// Schema cap nhat khoa hoc
const courseAuthoringDraftSchema = z.object({
  creatorContentFormat: z.enum(['VIDEO', 'ARTICLE']).optional(),
  creatorContentDocument: CreatorContentDocumentSchema.optional(),
  promise: z.object({
    outcomes: z.array(z.string().max(1_000)).max(100),
    targetLearners: z.array(z.string().max(1_000)).max(100),
    prerequisites: z.array(z.string().max(1_000)).max(100),
    workload: z.string().max(2_000),
    guidedLearningMinutes: z.number().int().min(0).nullable(),
    optionalPracticeMinutes: z.number().int().min(0).nullable(),
    language: z.string().min(2).max(20),
    completionSummary: z.string().max(4_000),
    accessibilitySummary: z.string().max(2_000).optional(),
    supportPromise: z.object({
      hasDirectSupport: z.boolean(),
      supportedTypes: z.array(z.enum(['QA_QUESTION', 'PRACTICAL_REVIEW', 'COMMUNITY_DISCUSSION'])).optional(),
      expectedResponseWindowHours: z.number().int().min(1).nullable().optional(),
      supportTermsSummary: z.string().max(2_000).optional(),
      exclusions: z.array(z.string().max(500)).optional(),
    }).strict().nullable().optional(),
    instructorRelevanceStatement: z.string().max(2_000).nullable().optional(),
  }).strict(),
  completionPolicy: z.object({
    requiredAssessmentKeys: z.array(z.string().min(1).max(200)).max(100),
    outcomeMappings: z.array(z.object({
      outcome: z.string().max(1_000),
      lessonKeys: z.array(z.string().max(200)).max(100),
      assessmentVersionIds: z.array(z.string().max(200)).max(100),
      assessmentEvidence: z.array(z.object({
        assessmentVersionId: z.string().max(200),
        itemKeys: z.array(z.string().max(200)).max(200),
      }).strict()).max(100),
    }).strict()).max(100),
  }).strict(),
  creatorContent: CreatorContentSnapshotSchema.optional(),
}).strict().superRefine((value, context) => {
  if (!value.creatorContentDocument) return;
  if (!value.creatorContentFormat) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['creatorContentFormat'],
      message: 'Creator Content format is required when saving its document.',
    });
    return;
  }
  if (value.creatorContentDocument.lesson.format !== value.creatorContentFormat) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['creatorContentDocument', 'lesson', 'format'],
      message: 'Creator Content lesson format must match its selected format.',
    });
  }
});

const updateCourseSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  price: z.number().min(0).optional(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  thumbnail: z.string().url().optional(),
  categoryId: z.string().min(1, 'Category khong hop le').nullable().optional(),
  authoringDraft: courseAuthoringDraftSchema.optional(),
  expectedRevision: z.number().int().min(0).optional(),
}).superRefine((value, context) => {
  if (value.authoringDraft !== undefined && value.expectedRevision === undefined) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expectedRevision'],
      message: 'expectedRevision is required when saving Course authoring fields.',
    });
  }
});

const createCourseSubmissionSchema = z.object({
  commandId: z.string().min(1, 'Invalid commandId'),
  expectedRevision: z.number().int().min(0),
  expectedSourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  publishInput: publishCourseSchema,
});

const withdrawCourseSubmissionSchema = z.object({
  commandId: z.string().min(1, 'Invalid commandId'),
  expectedRevision: z.number().int().min(0).optional(),
  reason: z.string().max(2000).optional(),
});

const certificateTemplateSchema = z.object({
  name: z.string().trim().min(2, 'Ten chung chi toi thieu 2 ky tu').max(120),
  description: z.string().trim().max(500).optional(),
  previewUrl: z.string().url('Preview URL khong hop le').optional(),
});

const updateCourseTemplatesSchema = z.object({
  templateIds: z.array(z.string().uuid('TemplateId khong hop le')).default([]),
});

const reviewBodySchema = z.object({
  rating: z.number().int().min(1, 'Rating toi thieu 1 sao').max(5, 'Rating toi da 5 sao'),
  comment: z.string().trim().max(1000, 'Comment toi da 1000 ky tu').optional(),
});

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');

function serializeCourse<T extends { price: unknown; draftPrice?: unknown; authoringDraft?: unknown }>(
  course: T,
): Omit<T, 'price' | 'draftPrice' | 'authoringDraft'> & { price: number; draftPrice?: number | null } {
  const { price, draftPrice, authoringDraft: _authoringDraft, ...rest } = course;
  return {
    ...rest,
    price: Number(price),
    ...(draftPrice === undefined ? {} : { draftPrice: draftPrice === null ? null : Number(draftPrice) }),
  };
}

function inferSourceType(videoUrl?: string | null): 'UPLOAD' | 'YOUTUBE' {
  if (!videoUrl) return 'UPLOAD';
  return videoUrl.includes('youtube.com') || videoUrl.includes('youtu.be') ? 'YOUTUBE' : 'UPLOAD';
}

interface RatingStatItem {
  rating: number;
  count: number;
}

type PrismaTransactionClient = Prisma.TransactionClient;

function buildReviewAuthor(userId: string) {
  return `Hoc vien #${userId.slice(0, 8)}`;
}

function normalizeReviewComment(comment?: string) {
  if (!comment) return null;
  const trimmed = comment.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function recalculateCourseRating(courseId: string, tx: PrismaTransactionClient) {
  const aggregate = await tx.review.aggregate({
    where: { courseId, moderationStatus: 'VISIBLE' },
    _avg: { rating: true },
    _count: { rating: true },
  });

  await tx.course.update({
    where: { id: courseId },
    data: {
      averageRating: aggregate._avg.rating ?? 0,
      ratingCount: aggregate._count.rating,
    },
  });

  return {
    averageRating: aggregate._avg.rating ?? 0,
    ratingCount: aggregate._count.rating,
  };
}

async function getUserCourseCompletionState(userId: string, courseId: string, traceId: string) {
  try {
    const res = await fetchWithTimeout(
      `${LEARNING_SERVICE_URL}/internal/courses/${courseId}/completion?userId=${userId}`,
      {
        headers: {
          ...internalHeaders('course-service', traceId),
        },
      },
    );

    if (!res.ok) return null;

    const json = (await res.json()) as {
      data?: {
        enrolled: boolean;
        totalLessons: number;
        completedLessons: number;
        progressPercent: number;
        completed: boolean;
      };
    };

    return json?.data ?? null;
  } catch (err) {
    logger.warn({ err, userId, courseId }, 'getUserCourseCompletionState failed');
    return null;
  }
}

@Controller()
export class CourseController {
  private readonly reviewService: CreatorReviewService;
  private readonly coursePublishService: CoursePublishService;

  constructor(
    private readonly prisma: PrismaService,
    courseVersionService: CourseVersionService,
    reviewService?: CreatorReviewService,
    private readonly courseQueryService: CourseQueryService = new CourseQueryService(prisma),
    private readonly courseManagementService: CourseManagementService = new CourseManagementService(prisma),
    coursePublishService?: CoursePublishService,
  ) {
    this.reviewService = reviewService ?? new CreatorReviewService(prisma);
    this.coursePublishService = coursePublishService ?? new CoursePublishService(prisma, courseVersionService, this.reviewService);
  }

  @Put('api/courses/:id/qa-configuration')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateQaConfiguration(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = String(req.headers['x-trace-id'] || '');
    const actorId = req.user?.userId || '';
    const courseId = req.params.id;
    const parsed = z.object({ commandId: z.string().uuid(), enabled: z.boolean(), expectedRevision: z.number().int().nonnegative().max(2147483646) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({success:false,code:400,message:'Cài đặt hỏi đáp chưa hợp lệ.',data:null,trace_id:traceId});
    if (String(req.user?.userRole).toUpperCase() !== 'CREATOR') return res.status(403).json({success:false,code:403,message:'Bạn không có quyền thay đổi cài đặt hỏi đáp.',data:null,trace_id:traceId});
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;
    try {
      const owned = await this.prisma.course.findFirst({where:{id:courseId,instructorId:actorId,creatorResourceKind:'COURSE',creatorDeletedAt:null}});
      if (!owned) return res.status(404).json({success:false,code:404,message:'Không tìm thấy khóa học.',data:null,trace_id:traceId});
      const input = parsed.data;
      const data = await runCreatorWorkflowCommand(this.prisma, {
        actorId,commandId:input.commandId,operation:'SET_COURSE_QA_CONFIGURATION',subjectType:'COURSE',subjectId:courseId,courseId,payload:{enabled:input.enabled,expectedRevision:input.expectedRevision},traceId,
      }, async (tx) => {
        const current = await tx.course.findUniqueOrThrow({where:{id:courseId}});
        if(current.instructorId !== actorId || current.creatorResourceKind !== 'COURSE' || current.creatorDeletedAt) throw new ConflictException();
        if(current.qaConfigurationRevision !== input.expectedRevision) throw new ConflictException();
        const updated = await tx.course.update({where:{id:courseId},data:{qaEnabled:input.enabled,qaConfigurationRevision:{increment:1}}});
        return { result:{courseId,qaEnabled:updated.qaEnabled,qaConfigurationRevision:updated.qaConfigurationRevision},fromState:{qaEnabled:current.qaEnabled},toState:{qaEnabled:updated.qaEnabled} };
      });
      return res.status(200).json({success:true,code:200,message:'Đã lưu cài đặt hỏi đáp.',data,trace_id:traceId});
    } catch(error) {
      const code = error instanceof ConflictException ? 409 : 503;
      return res.status(code).json({success:false,code,message:code===409?'Cài đặt đã thay đổi. Hãy tải lại trước khi lưu.':'Chưa lưu được cài đặt hỏi đáp. Vui lòng thử lại.',data:null,trace_id:traceId});
    }
  }

  private async creatorMutationBlock(req: Request, res: Response, traceId: string): Promise<Response | null> {
    const userId = req.user?.userId || String(req.headers['x-user-id'] || '');
    const userRole = req.user?.userRole || String(req.headers['x-user-role'] || '');
    const decision = await checkCreatorMutationEligibility(userId, userRole, traceId);
    if (decision.allowed) return null;
    return res.status(decision.statusCode).json({
      success: false,
      code: decision.statusCode,
      message: decision.message,
      data: null,
      trace_id: traceId,
    } satisfies ApiResponse<null>);
  }

  private async buildCourseReviewStats(courseId: string): Promise<{
    averageRating: number;
    ratingCount: number;
    distribution: RatingStatItem[];
  }> {
    const [course, groupedRaw] = await this.prisma.$transaction([
      this.prisma.course.findUnique({
        where: { id: courseId },
        select: { averageRating: true, ratingCount: true },
      }),
      this.prisma.review.groupBy({
        by: ['rating'] as const,
        where: { courseId, moderationStatus: 'VISIBLE' },
        orderBy: { rating: 'desc' },
        _count: { _all: true },
      }),
    ]);

    const grouped = groupedRaw as Array<{ rating: number; _count: { _all: number } }>;
    const groupedMap = new Map<number, number>();
    for (const item of grouped) {
      groupedMap.set(item.rating, item._count._all);
    }

    const distribution: RatingStatItem[] = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: groupedMap.get(rating) ?? 0,
    }));

    return {
      averageRating: course?.averageRating ?? 0,
      ratingCount: course?.ratingCount ?? 0,
      distribution,
    };
  }

  /** GET /api/courses - Discovery endpoint with search, filter & sort */
  @Get('api/courses')
  async listCourses(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const data = await this.courseQueryService.listCourses(req.query as Record<string, unknown>);
      return res.status(200).json({ success: true, code: 200, message: 'Courses fetched successfully', data, trace_id: traceId });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listCourses');
    }
  }

  /** GET /api/courses/:courseId/reviews - Lay danh sach review cong khai */
  @Get('api/courses/:courseId/reviews')
  async listCourseReviews(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const courseId = req.params.courseId;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
      const skip = (page - 1) * limit;
      const sortBy = (req.query.sortBy as string) || 'newest';
      const search = (req.query.search as string) || '';
      const rating = Number(req.query.rating) || 0;

      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true, status: true },
      });

      if (!course || course.status !== 'PUBLISHED') {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const orderBy: Prisma.ReviewOrderByWithRelationInput =
        sortBy === 'highest'
          ? { rating: 'desc' }
          : sortBy === 'lowest'
            ? { rating: 'asc' }
            : { createdAt: 'desc' };

      const [reviews, total, stats] = await Promise.all([
        this.prisma.review.findMany({
          where: {
            courseId,
            moderationStatus: 'VISIBLE',
            ...(search
              ? { comment: { contains: search, mode: 'insensitive' } }
              : {}),
            ...(rating && rating >= 1 && rating <= 5 ? { rating } : {}),
          },
          orderBy,
          skip,
          take: limit,
          select: {
            id: true,
            userId: true,
            rating: true,
            comment: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        this.prisma.review.count({
          where: {
            courseId,
            moderationStatus: 'VISIBLE',
            ...(search
              ? { comment: { contains: search, mode: 'insensitive' } }
              : {}),
            ...(rating && rating >= 1 && rating <= 5 ? { rating } : {}),
          },
        }),
        this.buildCourseReviewStats(courseId),
      ]);

      const response: ApiResponse<{
        reviews: Array<{
          id: string;
          rating: number;
          comment: string | null;
          createdAt: Date;
          updatedAt: Date;
          author: string;
        }>;
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
        stats: {
          averageRating: number;
          ratingCount: number;
          distribution: RatingStatItem[];
        };
      }> = {
        success: true,
        code: 200,
        message: 'Course reviews fetched',
        data: {
          reviews: reviews.map((review) => ({
            id: review.id,
            rating: review.rating,
            comment: review.comment,
            createdAt: review.createdAt,
            updatedAt: review.updatedAt,
            author: buildReviewAuthor(review.userId),
          })),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
          stats,
        },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listCourseReviews');
    }
  }

  /** GET /api/courses/:courseId/reviews/stats - Lay thong ke review */
  @Get('api/courses/:courseId/reviews/stats')
  async getCourseReviewStats(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const courseId = req.params.courseId;
      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true, status: true },
      });

      if (!course || course.status !== 'PUBLISHED') {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const stats = await this.buildCourseReviewStats(courseId);

      const response: ApiResponse<typeof stats> = {
        success: true,
        code: 200,
        message: 'Course review stats fetched',
        data: stats,
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getCourseReviewStats');
    }
  }

  /** GET /api/courses/:courseId/reviews/me - Lay review cua user hien tai */
  @Get('api/courses/:courseId/reviews/me')
  @UseGuards(AuthGuard)
  async getMyCourseReview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const courseId = req.params.courseId;
      const userId = req.user?.userId || '';

      const review = await this.prisma.review.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse<typeof review> = {
        success: true,
        code: 200,
        message: 'My course review fetched',
        data: review,
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMyCourseReview');
    }
  }

  /** POST /api/courses/:courseId/reviews - Tao review 1 lan (yeu cau hoc xong khoa) */
  @Post('api/courses/:courseId/reviews')
  @UseGuards(AuthGuard)
  async upsertCourseReview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const courseId = req.params.courseId;
      const userId = req.user?.userId || '';
      const payload = reviewBodySchema.parse(req.body ?? {});

      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true, status: true },
      });

      if (!course || course.status !== 'PUBLISHED') {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const completionState = await getUserCourseCompletionState(userId, courseId, traceId);
      if (!completionState) {
        const badGateway: ApiResponse<null> = {
          success: false,
          code: 503,
          message: 'Khong the kiem tra tien do hoc tap. Vui long thu lai sau.',
          data: null,
          trace_id: traceId,
        };
        return res.status(503).json(badGateway);
      }

      if (!completionState.enrolled) {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Ban can ghi danh khoa hoc truoc khi danh gia',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const existedReview = await this.prisma.review.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { id: true },
      });

      if (existedReview) {
        const conflict: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Ban da gui danh gia cho khoa hoc nay',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }

      if (!completionState.completed) {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Chi co the danh gia sau khi hoan thanh 100% khoa hoc',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const comment = normalizeReviewComment(payload.comment);

      const result = await this.prisma.$transaction(async (tx) => {
        const review = await tx.review.create({
          data: {
            userId,
            courseId,
            rating: payload.rating,
            comment,
          },
        });

        const stats = await recalculateCourseRating(courseId, tx);
        return { review, stats };
      });

      const response: ApiResponse<{
        review: {
          id: string;
          rating: number;
          comment: string | null;
          createdAt: Date;
          updatedAt: Date;
        };
        stats: {
          averageRating: number;
          ratingCount: number;
        };
      }> = {
        success: true,
        code: 200,
        message: 'Course review saved',
        data: {
          review: {
            id: result.review.id,
            rating: result.review.rating,
            comment: result.review.comment,
            createdAt: result.review.createdAt,
            updatedAt: result.review.updatedAt,
          },
          stats: result.stats,
        },
        trace_id: traceId,
      };

      await invalidateCourseDiscoveryCaches();

      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.issues[0]?.message || 'Invalid review payload',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'upsertCourseReview');
    }
  }

  /** GET /api/courses/:slug - Chi tiet khoa hoc voi chuong trinh giang day */
  @Get('api/courses/:slug')
  async getCourseBySlug(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const result = await this.courseQueryService.getCourseBySlug(req.params.slug, traceId);
      if (result.kind === 'not-found') {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
      }
      if (result.kind === 'version-unavailable') {
        return res.status(409).json({ success: false, code: 409, message: 'Published course version is unavailable', data: null, trace_id: traceId });
      }
      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Course fetched successfully', data: result.data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getCourseBySlug');
    }
  }

  /** GET /api/instructor/courses - Lay danh sach khoa hoc cua giang vien */
  @Get('api/instructor/courses')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getInstructorCourses(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const courses = await this.courseQueryService.listInstructorCourses(req.user?.userId || '');
      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Instructor courses fetched', data: courses, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getInstructorCourses');
    }
  }

  /** GET /api/instructor/courses/:id - Lay chi tiet 1 khoa hoc cua giang vien */
  @Get('api/instructor/courses/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getInstructorCourseById(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const course = await this.courseQueryService.getInstructorCourseById(req.params.id, req.user?.userId || '');
      if (!course) {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      const response: ApiResponse<unknown> = { success: true, code: 200, message: 'Course fetched', data: course, trace_id: traceId };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getInstructorCourseById');
    }
  }

  /** GET /api/instructor/certificate-templates */
  @Get('api/instructor/certificate-templates')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async listInstructorCertificateTemplates(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';

    try {
      const templates = await this.prisma.certificateTemplate.findMany({
        where: { instructorId },
        orderBy: { createdAt: 'desc' },
      });

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Certificate templates fetched',
        data: templates,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listInstructorCertificateTemplates');
    }
  }

  /** POST /api/instructor/certificate-templates */
  @Post('api/instructor/certificate-templates')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async createInstructorCertificateTemplate(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;

    try {
      const payload = certificateTemplateSchema.parse(req.body);
      const created = await this.prisma.certificateTemplate.create({
        data: {
          instructorId,
          name: payload.name,
          description: payload.description,
          previewUrl: payload.previewUrl,
        },
      });

      const response: ApiResponse<unknown> = {
        success: true,
        code: 201,
        message: 'Certificate template created',
        data: created,
        trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.issues[0]?.message || 'Du lieu khong hop le',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'createInstructorCertificateTemplate');
    }
  }

  /** PUT /api/instructor/certificate-templates/:id */
  @Put('api/instructor/certificate-templates/:id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async updateInstructorCertificateTemplate(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const templateId = req.params.id;
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;

    try {
      const payload = certificateTemplateSchema.partial().parse(req.body);
      const template = await this.prisma.certificateTemplate.findUnique({ where: { id: templateId } });
      if (!template) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Khong tim thay template',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      if (template.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Khong co quyen cap nhat template',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const updated = await this.prisma.certificateTemplate.update({
        where: { id: template.id },
        data: {
          name: payload.name ?? template.name,
          description: payload.description ?? template.description,
          previewUrl: payload.previewUrl ?? template.previewUrl,
        },
      });

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Certificate template updated',
        data: updated,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.issues[0]?.message || 'Du lieu khong hop le',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'updateInstructorCertificateTemplate');
    }
  }

  /** DELETE /api/instructor/certificate-templates/:id */
  @Delete('api/instructor/certificate-templates/:id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async deleteInstructorCertificateTemplate(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const templateId = req.params.id;
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;

    try {
      const template = await this.prisma.certificateTemplate.findUnique({ where: { id: templateId } });
      if (!template) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Khong tim thay template',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      if (template.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Khong co quyen xoa template',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const usageCount = await this.prisma.courseCertificateTemplate.count({ where: { templateId } });
      if (usageCount > 0) {
        const conflict: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Template dang duoc gan vao khoa hoc',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }

      await this.prisma.certificateTemplate.delete({ where: { id: template.id } });
      const response: ApiResponse<null> = {
        success: true,
        code: 200,
        message: 'Template da duoc xoa',
        data: null,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteInstructorCertificateTemplate');
    }
  }

  /** GET /api/instructor/courses/:id/certificate-templates */
  @Get('api/instructor/courses/:id/certificate-templates')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async getCourseCertificateTemplates(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;

    try {
      const course = await this.prisma.course.findUnique({ where: { id: courseId } });
      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Khong tim thay khoa hoc',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      if (course.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Khong co quyen',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const links = await this.prisma.courseCertificateTemplate.findMany({
        where: { courseId },
        select: { templateId: true },
      });

      const response: ApiResponse<string[]> = {
        success: true,
        code: 200,
        message: 'Course certificate templates fetched',
        data: links.map((item) => item.templateId),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getCourseCertificateTemplates');
    }
  }

  /** PUT /api/instructor/courses/:id/certificate-templates */
  @Put('api/instructor/courses/:id/certificate-templates')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async updateCourseCertificateTemplates(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;

    try {
      const payload = updateCourseTemplatesSchema.parse(req.body);
      const course = await this.prisma.course.findUnique({ where: { id: courseId } });
      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Khong tim thay khoa hoc',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      if (course.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Khong co quyen',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      if (payload.templateIds.length > 0) {
        const ownedTemplates = await this.prisma.certificateTemplate.findMany({
          where: {
            id: { in: payload.templateIds },
            ...(userRole.toLowerCase() === 'admin' ? {} : { instructorId }),
          },
          select: { id: true },
        });

        if (ownedTemplates.length !== payload.templateIds.length) {
          const bad: ApiResponse<null> = {
            success: false,
            code: 400,
            message: 'Template khong hop le hoac khong thuoc so huu',
            data: null,
            trace_id: traceId,
          };
          return res.status(400).json(bad);
        }
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.courseCertificateTemplate.deleteMany({ where: { courseId } });

        if (payload.templateIds.length > 0) {
          await tx.courseCertificateTemplate.createMany({
            data: payload.templateIds.map((templateId) => ({
              courseId,
              templateId,
            })),
          });
        }
      });

      const response: ApiResponse<string[]> = {
        success: true,
        code: 200,
        message: 'Course certificate templates updated',
        data: payload.templateIds,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.issues[0]?.message || 'Du lieu khong hop le',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'updateCourseCertificateTemplates');
    }
  }

  /** GET /api/instructor/courses/:id/publish-guard */
  @Get('api/instructor/courses/:id/publish-guard')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async getCoursePublishGuard(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;

    try {
      const guard = await this.coursePublishService.getGuard(courseId, instructorId, userRole);

      const response: ApiResponse<PublishGuardState> = {
        success: true,
        code: 200,
        message: 'Publish guard fetched',
        data: guard,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getCoursePublishGuard');
    }
  }

  /** POST /api/instructor/courses/:id/publish-preflight - same read-only validators as publish */
  @Post('api/instructor/courses/:id/publish-preflight')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async preflightCoursePublish(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;
    const respondWithBlocker = (code: string, message: string, httpCode = 200) => {
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Course publish preflight completed',
        data: { ready: false, blockers: [{ code, message }] },
        trace_id: traceId,
      };
      return res.status(httpCode).json(response);
    };

    try {
      const result = await this.coursePublishService.preflight({ courseId, instructorId, userRole, payload: req.body, traceId });
      if (result.kind === 'failure') {
        return res.status(result.statusCode).json({ success: false, code: result.statusCode, message: result.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      if (result.kind === 'blocker') return respondWithBlocker(result.code, result.message, result.statusCode ?? 200);
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Course publish preflight completed',
        data: { ...result.result, draftRevision: result.draftRevision, blockers: [] },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) return respondWithBlocker('PUBLISH_INPUT_INVALID', err.issues[0]?.message || 'Course publish input is invalid.');
      if (err instanceof HttpException) return respondWithBlocker('PUBLISH_CONTRACT_INVALID', err.message);
      return handlePrismaError(err, res, traceId, 'preflightCoursePublish');
    }
  }

  /** GET /api/courses/:id/curriculum - Lay curriculum cho giang vien/admin theo courseId */
  @Get('api/courses/:id/curriculum')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async getCourseCurriculum(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const course = await this.prisma.course.findUnique({
        where: { id: req.params.id },
        include: {
          chapters: {
            where: { draftRemovedAt: null },
            orderBy: { order: 'asc' },
            include: {
              lessons: {
                where: { draftRemovedAt: null },
                orderBy: { order: 'asc' },
              },
            },
          },
        },
      });

      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Forbidden — not your course',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const courseWithSourceType = {
        ...serializeCourse(course),
        chapters: course.chapters.map((chapter) => ({
          ...chapter,
          lessons: chapter.lessons.map((lesson) => ({
            ...lesson,
            sourceType: inferSourceType(lesson.videoUrl),
          })),
        })),
      };

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Course curriculum fetched',
        data: courseWithSourceType,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getCourseCurriculum');
    }
  }

  /** POST /api/courses - Tao khoa hoc moi */
  @Post('api/courses')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async createCourse(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;
    try {
      const validated = createCourseSchema.parse(req.body);
      const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (userRole === 'CREATOR' && validated.creatorResourceKind === 'COURSE' && !validated.idempotencyKey) {
        return res.status(400).json({
          success: false, code: 400, message: 'Mã tạo khóa học bị thiếu. Hãy thử lại.', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (userRole === 'CREATOR' && validated.creatorResourceKind === 'SKILL') {
        return res.status(403).json({
          success: false, code: 403,
          message: 'Creator chỉ tạo Content mới. Course và Skill đã có vẫn có thể mở để chỉnh sửa.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (['SKILL', 'CONTENT'].includes(validated.creatorResourceKind) && userRole !== 'CREATOR') {
        return res.status(403).json({
          success: false, code: 403, message: 'Chỉ tài khoản Creator được tạo Skill hoặc Content Creator.', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const result = await this.courseManagementService.createCourse({ instructorId, validated });
      if (result.kind === 'conflict') {
        return res.status(409).json({ success: false, code: 409, message: result.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return res.status(result.status).json({
        success: true, code: result.status, message: result.message, data: serializeCourse(result.course), trace_id: traceId,
      } satisfies ApiResponse<unknown>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return handlePrismaError(err, res, traceId, 'createCourse');
    }
  }

  /** PUT /api/courses/:id - Cap nhat khoa hoc */
  @Put('api/courses/:id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async updateCourse(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    try {
      const validated = updateCourseSchema.parse(req.body);
      const result = await this.courseManagementService.updateCourse({
        courseId: req.params.id, instructorId, userRole, traceId, validated,
      });
      if (result.kind === 'publish-forbidden') {
        return res.status(409).json({
          success: false, code: 409,
          message: 'Direct status change to PUBLISHED is forbidden. Please use POST /api/courses/:id/publish command.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (result.kind === 'not-found') {
        return res.status(404).json({ success: false, code: 404, message: 'Khong tim thay khoa hoc', data: null, trace_id: traceId });
      }
      if (result.kind === 'status-forbidden') {
        return res.status(409).json({
          success: false, code: 409,
          message: 'Direct Course status changes are forbidden. Use the moderation lifecycle command.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (result.kind === 'forbidden') {
        return res.status(403).json({
          success: false, code: 403, message: 'Khong co quyen - khong phai khoa hoc cua ban', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (result.kind === 'creator-blocked') {
        return res.status(result.statusCode).json({
          success: false, code: result.statusCode, message: result.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Course updated successfully',
        data: { ...serializeCourse(result.updated), authoringDraft: result.updated.authoringDraft ?? null }, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (err instanceof HttpException) {
        const status = err.getStatus();
        return res.status(status).json({ success: false, code: status, message: err.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return handlePrismaError(err, res, traceId, 'updateCourse');
    }
  }

  /** POST /api/instructor/courses/:id/draft-save - Luu ban nhap nguyen tu (CAS + Receipt) */
  @Post('api/instructor/courses/:id/draft-save')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async saveInstructorCourseDraft(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;

    try {
      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = draftSaveSchema.parse(req.body);
      const partial = validated.authoringDraft?.creatorContentPartial;
      const values = partial === undefined ? null : partialContentSchema.parse(partial).values;
      const full = validated.authoringDraft?.creatorContentDocument;
      const lesson = full === undefined ? null : parseCreatorContentDocument(full).lesson;
      const videoId = lesson?.format === 'VIDEO' && lesson.source.kind === 'MEDIA' ? lesson.source.mediaAssetId
        : values?.format === 'VIDEO' && values.videoKind === 'MEDIA' ? values.mediaAssetId : null;
      if (videoId) {
        const asset = (await fetchInternalMediaReadiness([videoId], traceId)).get(videoId);
        if (!asset || asset.type !== 'VIDEO' || asset.courseId !== courseId || asset.uploaderId !== instructorId
          || !asset.lessonId || !['UPLOADED', 'PROCESSED'].includes(asset.status)
          || !await this.prisma.lesson.findFirst({ where: {
            id: asset.lessonId, draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null },
          }, select: { id: true } })) {
          throw new BadRequestException('Video không thuộc bài học hoặc chưa sẵn sàng.');
        }
      }
      const commandContext = {
        actorId: instructorId,
        commandId: validated.commandId,
        operation: 'DRAFT_SAVE',
        subjectType: 'COURSE',
        subjectId: courseId,
        courseId,
        payload: req.body as Record<string, unknown>,
        traceId,
      };

      const commandResult = await runCreatorWorkflowCommand(
        this.prisma,
        commandContext,
        async (tx) => {
          const locked = await withCourseDraftLock(tx, courseId, validated.expectedRevision, {
            userId: instructorId,
            userRole,
          });

          const isPreviouslyPublished = locked.course.status === 'PUBLISHED' || (await tx.courseVersion.count({
            where: { courseId, publishedAt: { not: null } },
          })) > 0;

          const prevAuthoringDraft = locked.course.authoringDraft ?? {};
          const currentComposition = prevAuthoringDraft.creatorComposition;
          const requestedComposition = validated.authoringDraft?.creatorComposition;
          if (requestedComposition !== undefined
            && stableJsonStringify(requestedComposition) !== stableJsonStringify(currentComposition)) {
            throw new BadRequestException('Skill composition can only be changed through the verified Skill import command.');
          }
          let nextAuthoringDraft = {
            ...prevAuthoringDraft,
            ...(validated.authoringDraft ?? {}),
          };
          if (values) {
            if (locked.course.creatorResourceKind !== 'CONTENT' || nextAuthoringDraft.creatorContentFormat !== values.format) {
              throw new BadRequestException('Invalid Content draft');
            }
            delete nextAuthoringDraft.creatorContentDocument;
            if (values.format === 'VIDEO' && values.videoKind === 'MEDIA' && values.mediaAssetId) {
              await syncCreatorContentPrimaryLesson(tx, courseId, {
                title: values.title, description: values.description, attachments: [], practice: [],
                lesson: { stableLessonKey: '', title: validated.metadata?.title ?? locked.course.title,
                  format: 'VIDEO', source: { kind: 'MEDIA', mediaAssetId: values.mediaAssetId } },
              });
            }
          }
          const requestedContentDocument = validated.authoringDraft?.creatorContentDocument;
          if (locked.course.creatorResourceKind === 'CONTENT' && requestedContentDocument !== undefined) {
            const contentDocument = parseCreatorContentDocument(requestedContentDocument);
            if (nextAuthoringDraft.creatorContentFormat !== contentDocument.lesson.format) {
              throw new BadRequestException('Creator Content lesson format must match its selected format.');
            }
            delete nextAuthoringDraft.creatorContentPartial;
            nextAuthoringDraft.creatorContentDocument = await syncCreatorContentPrimaryLesson(tx, courseId, contentDocument);
          }

          let draftPrice = locked.course.draftPrice;
          let regularPrice = locked.course.price;

          if (validated.metadata) {
            const meta = validated.metadata;
            if (meta.price !== undefined) {
              if (isPreviouslyPublished) {
                draftPrice = meta.price;
              } else {
                regularPrice = meta.price;
              }
            }

            if (isPreviouslyPublished) {
              const prevMeta = (nextAuthoringDraft.metadata && typeof nextAuthoringDraft.metadata === 'object')
                ? (nextAuthoringDraft.metadata as Record<string, unknown>)
                : {};
              nextAuthoringDraft.metadata = {
                ...prevMeta,
                ...(meta.title !== undefined ? { title: meta.title } : {}),
                ...(meta.description !== undefined ? { description: meta.description } : {}),
                ...(meta.thumbnail !== undefined ? { thumbnail: meta.thumbnail } : {}),
                ...(meta.level !== undefined ? { level: meta.level } : {}),
                ...(meta.categoryId !== undefined ? { categoryId: meta.categoryId } : {}),
              };
            }
          }

          if (validated.primaryLessonPatch) {
            if (locked.course.creatorResourceKind === 'CONTENT') throw new BadRequestException('Invalid Content patch');
            const patch = validated.primaryLessonPatch;
            const primaryLessonKey = (nextAuthoringDraft.creatorContent as Record<string, any> | undefined)?.primaryLessonKey;
            const lessonId = primaryLessonKey && typeof primaryLessonKey === 'string' && primaryLessonKey.startsWith('lesson:')
              ? primaryLessonKey.slice('lesson:'.length)
              : null;
            if (lessonId) {
              await tx.lesson.update({
                where: { id: lessonId, chapter: { courseId } },
                data: {
                  ...(patch.title !== undefined ? { title: patch.title } : {}),
                  ...(patch.videoUrl !== undefined ? { videoUrl: patch.videoUrl } : {}),
                  ...(patch.mediaAssetId !== undefined ? { mediaAssetId: patch.mediaAssetId } : {}),
                  ...(patch.content !== undefined ? { content: patch.content?.trim() || null } : {}),
                  ...(patch.isFree !== undefined ? { isFree: patch.isFree } : {}),
                },
              });
            }
          }

          const updateData: Prisma.CourseUpdateInput = {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
            authoringDraft: nextAuthoringDraft as Prisma.InputJsonValue,
            draftPrice,
            ...(isPreviouslyPublished ? {} : {
              ...(validated.metadata?.title !== undefined ? { title: validated.metadata.title } : {}),
              ...(validated.metadata?.description !== undefined ? { description: validated.metadata.description } : {}),
              ...(validated.metadata?.thumbnail !== undefined ? { thumbnail: validated.metadata.thumbnail } : {}),
              ...(validated.metadata?.level !== undefined ? { level: validated.metadata.level } : {}),
              ...(validated.metadata?.categoryId !== undefined ? { categoryId: validated.metadata.categoryId } : {}),
              price: regularPrice,
            }),
          };

          const updatedCourse = await tx.course.update({
            where: { id: courseId },
            data: updateData,
          });

          const effective = computeEffectiveCourseMetadata(
            {
              title: updatedCourse.title,
              description: updatedCourse.description,
              thumbnail: updatedCourse.thumbnail,
              level: updatedCourse.level,
              categoryId: updatedCourse.categoryId,
              price: Number(updatedCourse.price),
              draftPrice: updatedCourse.draftPrice === null ? null : Number(updatedCourse.draftPrice),
              authoringDraft: nextAuthoringDraft,
            },
            isPreviouslyPublished,
          );

          const resData = {
            courseId,
            draftRevision: locked.nextRevision,
            effectiveMetadata: effective,
            authoringDraft: nextAuthoringDraft,
          };

          return {
            result: resData,
            fromState: { revision: locked.currentRevision },
            toState: { revision: locked.nextRevision },
          };
        },
      );

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Draft saved successfully',
        data: commandResult,
        trace_id: traceId,
      } satisfies ApiResponse<typeof commandResult>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId });
      }
      return handlePrismaError(err, res, traceId, 'saveInstructorCourseDraft');
    }
  }

  /** POST /api/instructor/courses/:id/skill-imports - Import immutable Skill content into a Course draft. */
  @Post('api/instructor/courses/:id/skill-imports')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async importCreatorSkillIntoCourse(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = String(req.user?.userId || req.headers['x-user-id'] || '');
    const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || '');
    const courseId = req.params.id;

    try {
      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      if (actorRole.toUpperCase() !== 'CREATOR') {
        return res.status(403).json({
          success: false, code: 403, message: 'Chỉ tài khoản Creator được ghép Skill vào Course.', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const command = CreatorSkillImportCommandSchema.parse(req.body);
      const sourceId = command.sourceKind === 'CONTENT' ? command.sourceContentId : command.sourceSkillId;
      const sourceVersionId = command.sourceKind === 'CONTENT' ? command.sourceContentId : command.sourceVersionId;
      const payload = { ...command };
      const result = await runCreatorWorkflowCommand<CreatorSkillImportResult>(
        this.prisma,
        {
          actorId,
          commandId: command.commandId,
          operation: 'IMPORT_SKILL_SNAPSHOT',
          subjectType: 'COURSE',
          subjectId: courseId,
          courseId,
          payload,
          traceId,
        },
        async (tx) => {
          const locked = await withCourseDraftLock(tx, courseId, command.expectedRevision, { userId: actorId, userRole: actorRole });
          const currentDraft = locked.course.authoringDraft ?? {};
          const existingComposition = CreatorSkillCompositionSchema.safeParse(
            currentDraft.creatorComposition ?? { schemaVersion: 1, imports: [] },
          );
          if (!existingComposition.success) {
            throw new ConflictException('Course Skill composition metadata is invalid; reload the latest draft before importing.');
          }

          let sourceVersion: any = null;
          let contentSource: { id: string; title: string; instructorId: string; draftRevision: number; sourceFingerprint: string; document: ReturnType<typeof parseCreatorContentDocument> } | null = null;
          if (command.sourceKind === 'CONTENT') {
            const sourceCourse = await tx.course.findUnique({ where: { id: command.sourceContentId } });
            const sourceDraft = sourceCourse?.authoringDraft && typeof sourceCourse.authoringDraft === 'object'
              ? sourceCourse.authoringDraft as Record<string, unknown> : {};
            const parsedDocument = CreatorContentDocumentSchema.safeParse(sourceDraft.creatorContentDocument);
            if (!sourceCourse || sourceCourse.creatorResourceKind !== 'CONTENT' || sourceCourse.creatorDeletedAt != null || sourceCourse.status === 'ARCHIVED'
              || sourceCourse.instructorId !== locked.course.instructorId || !parsedDocument.success) {
              throw new CreatorSkillImportError('CONTENT_SOURCE_UNAVAILABLE', 'Khong tim thay noi dung da luu cua cung Creator.', 404);
            }
            if (sourceCourse.draftRevision !== command.expectedSourceRevision) {
              throw new ConflictException('Noi dung nguon vua thay doi. Hay tai lai truoc khi cap nhat.');
            }
            contentSource = {
              id: sourceCourse.id, title: sourceCourse.title, instructorId: sourceCourse.instructorId,
              draftRevision: sourceCourse.draftRevision,
              sourceFingerprint: crypto.createHash('sha256').update(stableJsonStringify(parsedDocument.data)).digest('hex'),
              document: parsedDocument.data,
            };
          } else {
            sourceVersion = await tx.courseVersion.findUnique({
              where: { id: command.sourceVersionId },
              include: {
                course: { select: { id: true, title: true, instructorId: true, creatorResourceKind: true, status: true } },
                sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } },
              },
            });
            if (!sourceVersion || sourceVersion.courseId !== command.sourceSkillId) {
              throw new CreatorSkillImportError('SKILL_VERSION_NOT_FOUND', 'Không tìm thấy Skill đã chọn.', 404);
            }
          }

          const source = sourceVersion ? {
            course: sourceVersion.course,
            version: {
              ...sourceVersion,
              price: Number(sourceVersion.price),
              sections: sourceVersion.sections.map((section: any) => ({
                ...section,
                lessons: section.lessons.map((lesson: any) => ({ ...lesson, duration: lesson.duration, isFree: lesson.isFree })),
              })),
            },
          } : null;
          const chapters = await tx.chapter.findMany({
            where: { courseId, draftRemovedAt: null }, select: { id: true, order: true }, orderBy: { order: 'asc' },
          });
          const draftPrice = locked.course.draftPrice;
          const plan = command.sourceKind === 'CONTENT' && contentSource
            ? planCreatorContentImport({
              source: contentSource,
              target: {
                instructorId: locked.course.instructorId, creatorResourceKind: locked.course.creatorResourceKind,
                price: locked.course.price, draftPrice: locked.course.draftPrice, importedSkills: existingComposition.data.imports,
              },
              replaceExisting: command.replaceExisting, startingSectionOrder: chapters.length, createId: () => crypto.randomUUID(),
            })
            : planCreatorSkillImport({
              source: source!,
              target: {
                courseId, instructorId: locked.course.instructorId, creatorResourceKind: locked.course.creatorResourceKind,
                price: locked.course.price, draftPrice, importedSkills: existingComposition.data.imports,
              },
              replaceExisting: command.replaceExisting, startingSectionOrder: chapters.length, createId: () => crypto.randomUUID(),
            });

          const sourceMediaLessons: Array<{ mediaAssetId: string; lessonId: string }> = (sourceVersion?.sections ?? []).flatMap((section: any) => section.lessons)
            .filter((lesson: any) => lesson.mediaAssetId)
            .map((lesson: any) => ({ mediaAssetId: lesson.mediaAssetId!, lessonId: lesson.stableLessonKey.replace(/^lesson:/, '') }));
          const contentDocument = contentSource?.document;
          if (contentDocument?.lesson.format === 'VIDEO' && contentDocument.lesson.source.kind === 'MEDIA') {
            sourceMediaLessons.push({ mediaAssetId: contentDocument.lesson.source.mediaAssetId, lessonId: contentDocument.lesson.stableLessonKey.replace(/^lesson:/, '') });
          }
          const importedDocumentMediaIds = contentDocument ? [
            ...(contentDocument.lesson.source.kind === 'MEDIA' || contentDocument.lesson.source.kind === 'PDF' ? [contentDocument.lesson.source.mediaAssetId] : []),
            ...contentDocument.attachments.map((attachment) => attachment.mediaAssetId),
            ...contentDocument.practice.flatMap((practice) => practice.starterMaterials.map((material) => material.mediaAssetId)),
          ] : [];
          const mediaIds = [...new Set([
            ...plan.sections.flatMap((section) => section.lessons.flatMap((lesson) => lesson.mediaAssetId ? [lesson.mediaAssetId] : [])),
            ...importedDocumentMediaIds,
          ])];
          const mediaReadiness = await fetchInternalMediaReadiness(mediaIds, traceId);
          for (const mediaAssetId of mediaIds) {
            const media = mediaReadiness.get(mediaAssetId);
            const sourceBinding = sourceMediaLessons.find((item: { mediaAssetId: string; lessonId: string }) => item.mediaAssetId === mediaAssetId);
            const isContentMedia = Boolean(contentSource && importedDocumentMediaIds.includes(mediaAssetId));
            const isPrimaryVideo = Boolean(contentDocument?.lesson.format === 'VIDEO'
              && contentDocument.lesson.source.kind === 'MEDIA' && contentDocument.lesson.source.mediaAssetId === mediaAssetId);
            const expectedType = isPrimaryVideo ? 'VIDEO' : 'DOCUMENT';
            if (!media || !['UPLOADED', 'PROCESSED'].includes(media.status) || media.accessClass !== 'COURSE_CONTENT'
              || media.courseId !== sourceId || media.uploaderId !== locked.course.instructorId
              || (isContentMedia
                ? media.type !== expectedType || (isPrimaryVideo && media.lessonId !== sourceBinding?.lessonId)
                : !sourceBinding || media.type !== 'VIDEO' || media.lessonId !== sourceBinding.lessonId)) {
              throw new CreatorSkillImportError('SKILL_MEDIA_BINDING_INVALID', 'Video của Skill chưa được Media xác minh cho Creator này.', 422);
            }
          }

          let nextComposition = existingComposition.data.imports;
          if (plan.replacedSectionKeys.length > 0) {
            const oldIds = plan.replacedSectionKeys.map((key) => key.replace(/^section:/, ''));
            // A Creator may have edited or removed part of an imported snapshot.
            // Explicit replacement removes any remaining tagged sections and
            // replaces the composition atomically.
            await tx.chapter.deleteMany({ where: { id: { in: oldIds }, courseId } });
            nextComposition = nextComposition.filter((entry) => entry.sourceSkillId !== sourceId);
          }

          const remainingChapters = await tx.chapter.findMany({ where: { courseId, draftRemovedAt: null }, select: { order: true } });
          const startingOrder = remainingChapters.reduce((max, item) => Math.max(max, item.order), -1) + 1;
          const insertedSections: CreatorSkillImportResult['sections'] = [];
          for (const [sectionIndex, section] of plan.sections.entries()) {
            const order = startingOrder + sectionIndex;
            await tx.chapter.create({ data: { id: section.id, courseId, title: section.title, order } });
            const insertedLessons: CreatorSkillImportResult['sections'][number]['lessons'] = [];
            for (const lesson of section.lessons) {
              await tx.lesson.create({
                data: {
                  id: lesson.id,
                  chapterId: section.id,
                  title: lesson.title,
                  order: lesson.order,
                  duration: lesson.duration,
                  sourceType: lesson.sourceType,
                  videoUrl: lesson.videoUrl,
                  mediaAssetId: lesson.mediaAssetId,
                  content: lesson.content,
                  isFree: lesson.isFree,
                },
              });
              insertedLessons.push({ ...lesson });
            }
            insertedSections.push({ id: section.id, title: section.title, order, lessons: insertedLessons });
          }

          for (const [sectionIndex, sourceSection] of (sourceVersion?.sections ?? []).entries()) {
            const targetSection = plan.sections[sectionIndex];
            for (const [lessonIndex, sourceLesson] of sourceSection.lessons.entries()) {
              const sourceTranscripts = await tx.lessonTranscript.findMany({
                where: {
                  lessonVersionId: sourceLesson.id,
                  contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
                  status: 'READY',
                  reviewStatus: 'APPROVED',
                },
              });
              const targetLesson = targetSection.lessons[lessonIndex];
              const importedTranscriptSelections: Record<string, string> = {};
              for (const transcript of sourceTranscripts) {
                const importedTranscript = await tx.lessonTranscript.create({
                  data: {
                    lessonId: targetLesson.id,
                    sourceType: transcript.sourceType,
                    contentKind: transcript.contentKind,
                    provider: transcript.provider,
                    model: transcript.model,
                    mediaAssetId: targetLesson.mediaAssetId,
                    parentTranscriptId: transcript.id,
                    jobId: transcript.jobId,
                    language: transcript.language,
                    sourceLanguage: transcript.sourceLanguage,
                    status: transcript.status,
                    reviewStatus: transcript.reviewStatus,
                    reviewedBy: transcript.reviewedBy,
                    reviewedAt: transcript.reviewedAt,
                    fullText: transcript.fullText,
                    segments: transcript.segments === null ? undefined : transcript.segments as Prisma.InputJsonValue,
                    durationSec: transcript.durationSec,
                    durationExactSec: transcript.durationExactSec,
                    fileSizeMb: transcript.fileSizeMb,
                    confidence: transcript.confidence,
                    contentHash: transcript.contentHash,
                    videoHash: transcript.videoHash,
                    generatedAt: transcript.generatedAt,
                  },
                });
                importedTranscriptSelections[transcript.language] = importedTranscript.id;
              }
              if (Object.keys(importedTranscriptSelections).length) await tx.lesson.update({ where: { id: targetLesson.id }, data: { transcriptSelections: importedTranscriptSelections } });
            }
          }

          nextComposition = [...nextComposition, plan.compositionEntry];
          const creatorComposition = CreatorSkillCompositionSchema.parse({ schemaVersion: 1, imports: nextComposition });
          const nextAuthoringDraft = { ...currentDraft, creatorComposition };
          const lessonTotals = await tx.lesson.aggregate({
            where: { draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null } },
            _count: { _all: true },
            _sum: { duration: true },
          });
          const updated = await tx.course.update({
            where: { id: courseId },
            data: {
              draftRevision: locked.nextRevision,
              draftEditorIds: locked.editorIds,
              authoringDraft: nextAuthoringDraft as unknown as Prisma.InputJsonValue,
              totalLessons: lessonTotals._count._all,
              totalDuration: lessonTotals._sum.duration ?? 0,
            },
          });
          return {
            result: {
              courseId,
              draftRevision: updated.draftRevision,
              sourceSkillId: sourceId,
              sourceVersionId,
              importedLessonCount: insertedSections.reduce((sum, section) => sum + section.lessons.length, 0),
              sections: insertedSections,
            },
            fromState: { revision: locked.currentRevision },
            toState: { revision: locked.nextRevision, sourceSkillId: sourceId, sourceVersionId },
          };
        },
      );

      return res.status(200).json({
        success: true, code: 200, message: 'Skill snapshot added to Course draft', data: result, trace_id: traceId,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      if (err instanceof CreatorContractError) {
        return res.status(400).json({ success: false, code: 400, message: err.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      if (err instanceof CreatorSkillImportError) {
        return res.status(err.statusCode).json({ success: false, code: err.statusCode, message: err.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      if (err instanceof HttpException) {
        return res.status(err.getStatus()).json({ success: false, code: err.getStatus(), message: err.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return handlePrismaError(err, res, traceId, 'importCreatorSkillIntoCourse');
    }
  }

  /** POST /api/instructor/courses/:id/draft-archive - Luu tru ban nhap chua tung xuat ban */
  @Post('api/instructor/courses/:id/draft-archive')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async archiveInstructorCourseDraft(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;

    try {
      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = draftArchiveSchema.parse(req.body);
      const commandContext = {
        actorId: instructorId,
        commandId: validated.commandId,
        operation: 'DRAFT_ARCHIVE',
        subjectType: 'COURSE',
        subjectId: courseId,
        courseId,
        payload: req.body as Record<string, unknown>,
        reason: validated.reason,
        traceId,
      };

      const commandResult = await runCreatorWorkflowCommand(
        this.prisma,
        commandContext,
        async (tx) => {
          const locked = await withCourseDraftLock(tx, courseId, validated.expectedRevision, {
            userId: instructorId,
            userRole,
          });

          const publishedCount = await tx.courseVersion.count({
            where: { courseId, publishedAt: { not: null } },
          });
          if (publishedCount > 0 || locked.course.status === 'PUBLISHED') {
            throw new HttpException(
              'Only never-published draft Courses can be draft-archived; use the admin moderation command to hide published content.',
              409,
            );
          }

          if (locked.course.status === 'ARCHIVED') {
            return {
              result: { courseId, status: 'ARCHIVED', draftRevision: locked.currentRevision },
              fromState: { status: 'ARCHIVED', revision: locked.currentRevision },
              toState: { status: 'ARCHIVED', revision: locked.currentRevision },
            };
          }

          await tx.course.update({
            where: { id: courseId },
            data: {
              status: 'ARCHIVED',
              draftRevision: locked.nextRevision,
              draftEditorIds: locked.editorIds,
            },
          });

          return {
            result: { courseId, status: 'ARCHIVED', draftRevision: locked.nextRevision },
            fromState: { status: locked.course.status, revision: locked.currentRevision },
            toState: { status: 'ARCHIVED', revision: locked.nextRevision },
          };
        },
      );

      return res.status(200).json({
        success: true, code: 200, message: 'Draft archived successfully', data: commandResult, trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId });
      }
      return handlePrismaError(err, res, traceId, 'archiveInstructorCourseDraft');
    }
  }

  /** POST /api/instructor/courses/:id/draft-restore - Khoi phuc ban nhap luu tru */
  @Post('api/instructor/courses/:id/draft-restore')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async restoreInstructorCourseDraft(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;

    try {
      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = draftRestoreSchema.parse(req.body);
      const commandContext = {
        actorId: instructorId,
        commandId: validated.commandId,
        operation: 'DRAFT_RESTORE',
        subjectType: 'COURSE',
        subjectId: courseId,
        courseId,
        payload: req.body as Record<string, unknown>,
        reason: validated.reason,
        traceId,
      };

      const commandResult = await runCreatorWorkflowCommand(
        this.prisma,
        commandContext,
        async (tx) => {
          const locked = await withCourseDraftLock(tx, courseId, validated.expectedRevision, {
            userId: instructorId,
            userRole,
          });

          const publishedCount = await tx.courseVersion.count({
            where: { courseId, publishedAt: { not: null } },
          });
          if (publishedCount > 0) {
            throw new HttpException(
              'Only never-published archived Courses can be draft-restored; use the admin moderation command to reinstate published content.',
              409,
            );
          }

          if (locked.course.status === 'DRAFT') {
            return {
              result: { courseId, status: 'DRAFT', draftRevision: locked.currentRevision },
              fromState: { status: 'DRAFT', revision: locked.currentRevision },
              toState: { status: 'DRAFT', revision: locked.currentRevision },
            };
          }

          await tx.course.update({
            where: { id: courseId },
            data: {
              status: 'DRAFT',
              draftRevision: locked.nextRevision,
              draftEditorIds: locked.editorIds,
            },
          });

          return {
            result: { courseId, status: 'DRAFT', draftRevision: locked.nextRevision },
            fromState: { status: locked.course.status, revision: locked.currentRevision },
            toState: { status: 'DRAFT', revision: locked.nextRevision },
          };
        },
      );

      return res.status(200).json({
        success: true, code: 200, message: 'Draft restored successfully', data: commandResult, trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId });
      }
      return handlePrismaError(err, res, traceId, 'restoreInstructorCourseDraft');
    }
  }

  /** GET /api/instructor/courses/:id/preview - Private draft preview */
  @Get('api/instructor/courses/:id/preview')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async getInstructorCoursePreview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;
    const expectedRevision = req.query.draftRevision !== undefined && !isNaN(Number(req.query.draftRevision))
      ? Number(req.query.draftRevision)
      : undefined;

    try {
      const preview = await getDraftPreview(
        this.prisma,
        { userId: instructorId, userRole },
        courseId,
        expectedRevision,
      );
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Draft preview generated successfully',
        data: preview,
        trace_id: traceId,
      });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getInstructorCoursePreview');
    }
  }

  /** GET /api/instructor/courses/:id/workflow - Chi tiet trang thai workflow & submissions */
  @Get('api/instructor/courses/:id/workflow')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async getInstructorCourseWorkflow(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    const courseId = req.params.id;

    try {
      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: {
          id: true,
          title: true,
          status: true,
          instructorId: true,
          draftRevision: true,
          draftEditorIds: true,
          versions: {
            where: { publishedAt: { not: null } },
            orderBy: { versionNumber: 'desc' },
            take: 1,
            select: { id: true, versionNumber: true, publishedAt: true, title: true },
          },
          reviewSubmissions: {
            orderBy: { createdAt: 'desc' },
            take: 20,
            select: {
              id: true,
              courseVersionId: true,
              submittedBy: true,
              editorIds: true,
              draftRevision: true,
              revision: true,
              status: true,
              reason: true,
              reviewedBy: true,
              reviewedAt: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          workflowCommands: {
            orderBy: { createdAt: 'desc' },
            take: 20,
            select: {
              id: true,
              commandId: true,
              operation: true,
              subjectType: true,
              subjectId: true,
              actorId: true,
              createdAt: true,
            },
          },
        },
      });

      if (!course) {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
      }

      if (course.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
        return res.status(403).json({ success: false, code: 403, message: 'Forbidden — not your course', data: null, trace_id: traceId });
      }

      const activeSubmission = course.reviewSubmissions.find(s => ['SUBMITTED', 'APPROVED'].includes(s.status)) || null;

      const data = {
        courseId: course.id,
        draftRevision: course.draftRevision,
        status: course.status,
        activeSubmission,
        publishedVersion: course.versions[0] || null,
        submissions: course.reviewSubmissions,
        recentCommands: course.workflowCommands,
      };

      return res.status(200).json({
        success: true, code: 200, message: 'Course workflow state fetched', data, trace_id: traceId,
      });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getInstructorCourseWorkflow');
    }
  }

  /** POST /api/instructor/courses/:id/submissions - Gui ban nhap de xet duyet */
  @Post('api/instructor/courses/:id/submissions')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async submitCourseForReview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = String(req.user?.userId || req.headers['x-user-id'] || '');
    const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || '');
    try {
      const validated = createCourseSubmissionSchema.parse(req.body);
      const data = await this.reviewService.createSubmission(
        req.params.id,
        actorId,
        actorRole,
        validated as any,
        traceId,
      );
      return res.status(201).json({
        success: true,
        code: 201,
        message: 'Course draft submitted for review successfully',
        data,
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId,
        });
      }
      if (err instanceof HttpException) {
        return res.status(err.getStatus()).json({
          success: false, code: err.getStatus(), message: err.message, data: null, trace_id: traceId,
        });
      }
      return handlePrismaError(err, res, traceId, 'submitCourseForReview');
    }
  }

  /** POST /api/instructor/submissions/:id/withdraw - Rut ban gui xet duyet */
  @Post('api/instructor/submissions/:id/withdraw')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async withdrawCourseSubmission(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = String(req.user?.userId || req.headers['x-user-id'] || '');
    const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || '');
    try {
      const validated = withdrawCourseSubmissionSchema.parse(req.body);
      const data = await this.reviewService.withdrawSubmission(
        req.params.id,
        actorId,
        actorRole,
        validated,
        traceId,
      );
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Course submission withdrawn successfully',
        data,
        trace_id: traceId,
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId,
        });
      }
      if (err instanceof HttpException) {
        return res.status(err.getStatus()).json({
          success: false, code: err.getStatus(), message: err.message, data: null, trace_id: traceId,
        });
      }
      return handlePrismaError(err, res, traceId, 'withdrawCourseSubmission');
    }
  }

  /** POST /api/courses/:id/publish - Xuat ban khoa hoc (chi owner/admin) */
  @Post('api/courses/:id/publish')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async publishCourse(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const payload = publishCourseSchema.parse(req.body ?? {});
      const result = await this.coursePublishService.publish(req.params.id, instructorId, userRole, payload, traceId, {
        userId: req.user?.userId || String(req.headers['x-user-id'] || ''),
        userRole: req.user?.userRole || String(req.headers['x-user-role'] || ''),
      });
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: result.message,
        data: result.data,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.issues[0].message,
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      if (err instanceof HttpException) {
        const status = err.getStatus();
        const response: ApiResponse<null> = {
          success: false, code: status, message: err.message, data: null, trace_id: traceId,
        };
        return res.status(status).json(response);
      }
      return handlePrismaError(err, res, traceId, 'publishCourse');
    }
  }

  /** Public, exact-version delivery descriptor for one explicitly free lesson. */
  @Get('api/public/course-versions/:versionId/lessons/:lessonVersionId/free-preview')
  async getExactFreeLessonPreview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const { versionId, lessonVersionId } = req.params;
    try {
      const lesson = await this.prisma.lessonVersion.findFirst({
        where: {
          id: lessonVersionId,
          sectionVersion: {
            courseVersionId: versionId,
            courseVersion: {
              id: versionId,
              status: 'PUBLISHED',
              course: { creatorResourceKind: 'COURSE', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
            },
          },
        },
        include: {
          sectionVersion: {
            include: {
              courseVersion: {
                include: { course: { select: { id: true, slug: true, title: true } } },
              },
            },
          },
        },
      });
      if (!lesson) {
        return res.status(404).json({ success: false, code: 404, message: 'Free lesson preview not found', data: null, trace_id: traceId });
      }
      const version = lesson.sectionVersion.courseVersion;
      if (!(lesson.isFree || Number(version.price) === 0)) {
        return res.status(403).json({ success: false, code: 403, message: 'Lesson is not available for free preview', data: null, trace_id: traceId });
      }
      const captions = await this.prisma.lessonTranscript.findMany({
        where: {
          lessonVersionId: lesson.id,
          contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
          status: 'READY',
          reviewStatus: 'APPROVED',
        },
        orderBy: { language: 'asc' },
        select: { language: true, fullText: true, segments: true, contentHash: true },
      });
      const data = {
        courseVersionId: version.id,
        course: version.course,
        lesson: {
          id: lesson.id,
          title: lesson.title,
          type: lesson.type,
          content: lesson.type === 'ARTICLE' ? lesson.content : null,
          duration: lesson.duration,
        },
        media: lesson.type === 'VIDEO' && lesson.mediaAssetId
          ? { mediaAssetId: lesson.mediaAssetId, href: `/media/api/public/preview/course-versions/${version.id}/lessons/${lesson.id}` }
          : lesson.type === 'VIDEO' && lesson.videoUrl
            ? { href: lesson.videoUrl }
            : null,
        captions,
      };
      return res.status(200).json({ success: true, code: 200, message: 'Free lesson preview fetched', data, trace_id: traceId });
    } catch (error) {
      logger.warn({ error, versionId, lessonVersionId, traceId }, 'Exact free lesson preview unavailable');
      return res.status(503).json({ success: false, code: 503, message: 'Free lesson preview unavailable', data: null, trace_id: traceId });
    }
  }

  /** Exact-version public selector delivery for a free lesson, section, or Course-free resource. */
  @Get('api/public/course-versions/:versionId/free-preview')
  async getExactFreeSelectorPreview(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const { versionId } = req.params;
    const selectors = [
      ['LESSON', req.query.lessonVersionId],
      ['SECTION', req.query.sectionVersionId],
      ['RESOURCE', req.query.resourceKey],
    ].filter(([, value]) => typeof value === 'string' && value.length > 0) as Array<[string, string]>;
    if (selectors.length !== 1) {
      return res.status(400).json({ success: false, code: 400, message: 'Provide exactly one lessonVersionId, sectionVersionId, or resourceKey', data: null, trace_id: traceId });
    }
    const [selectorType, selectorId] = selectors[0];
    try {
      const version = await this.prisma.courseVersion.findFirst({
        where: {
          id: versionId,
          status: 'PUBLISHED',
          course: { creatorResourceKind: 'COURSE', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
        },
        include: { course: { select: { id: true, slug: true, title: true } } },
      });
      if (!version) {
        return res.status(404).json({ success: false, code: 404, message: 'Free preview not found', data: null, trace_id: traceId });
      }
      let selection: Record<string, unknown>;
      if (selectorType === 'LESSON') {
        const lesson = await this.prisma.lessonVersion.findFirst({
          where: { id: selectorId, sectionVersion: { courseVersionId: version.id } },
          include: { sectionVersion: { select: { id: true, title: true } } },
        });
        if (!lesson || !(lesson.isFree || Number(version.price) === 0)) {
          return res.status(403).json({ success: false, code: 403, message: 'Free preview is not available', data: null, trace_id: traceId });
        }
        const transcripts = await this.prisma.lessonTranscript.findMany({
          where: {
            lessonVersionId: lesson.id,
            contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
            status: 'READY',
            reviewStatus: 'APPROVED',
          },
          orderBy: { language: 'asc' },
          select: { language: true, sourceLanguage: true },
        });
        selection = {
          selectorType,
          selectorId: lesson.id,
          sectionVersionId: lesson.sectionVersion.id,
          sectionTitle: lesson.sectionVersion.title,
          lesson: {
            id: lesson.id,
            title: lesson.title,
            type: lesson.type,
            content: lesson.type === 'ARTICLE' ? lesson.content : null,
            duration: lesson.duration,
            captions: transcripts.map((transcript) => ({
              language: transcript.language,
              sourceLanguage: transcript.sourceLanguage,
              label: transcript.language.toUpperCase(),
              src: `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/lessons/${encodeURIComponent(lesson.id)}/captions/${encodeURIComponent(transcript.language)}`,
            })),
          },
          media: lesson.type === 'VIDEO' && lesson.mediaAssetId
            ? { mediaAssetId: lesson.mediaAssetId, href: `/media/api/public/preview/course-versions/${version.id}/lessons/${lesson.id}` }
            : lesson.type === 'VIDEO' && lesson.videoUrl ? { href: lesson.videoUrl } : null,
        };
      } else if (selectorType === 'SECTION') {
        const section = await this.prisma.sectionVersion.findFirst({
          where: { id: selectorId, courseVersionId: version.id },
          include: { lessons: { orderBy: { order: 'asc' } } },
        });
        if (!section) return res.status(404).json({ success: false, code: 404, message: 'Free section preview not found', data: null, trace_id: traceId });
        const lessons = section.lessons.filter((lesson) => lesson.isFree || Number(version.price) === 0);
        const transcripts = lessons.length > 0 ? await this.prisma.lessonTranscript.findMany({
          where: {
            lessonVersionId: { in: lessons.map((lesson) => lesson.id) },
            contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
            status: 'READY',
            reviewStatus: 'APPROVED',
          },
          orderBy: [{ lessonVersionId: 'asc' }, { language: 'asc' }],
          select: { lessonVersionId: true, language: true, sourceLanguage: true },
        }) : [];
        const captionsByLesson = new Map<string, typeof transcripts>();
        for (const transcript of transcripts) {
          if (!transcript.lessonVersionId) continue;
          const lessonTranscripts = captionsByLesson.get(transcript.lessonVersionId) ?? [];
          lessonTranscripts.push(transcript);
          captionsByLesson.set(transcript.lessonVersionId, lessonTranscripts);
        }
        selection = {
          selectorType,
          selectorId: section.id,
          section: { id: section.id, title: section.title },
          lessons: lessons.map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            type: lesson.type,
            content: lesson.type === 'ARTICLE' ? lesson.content : null,
            duration: lesson.duration,
            captions: (captionsByLesson.get(lesson.id) ?? []).map((transcript) => ({
              language: transcript.language,
              sourceLanguage: transcript.sourceLanguage,
              label: transcript.language.toUpperCase(),
              src: `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/lessons/${encodeURIComponent(lesson.id)}/captions/${encodeURIComponent(transcript.language)}`,
            })),
            media: lesson.type === 'VIDEO' && lesson.mediaAssetId
              ? { mediaAssetId: lesson.mediaAssetId, href: `/media/api/public/preview/course-versions/${version.id}/lessons/${lesson.id}` }
              : lesson.type === 'VIDEO' && lesson.videoUrl ? { href: lesson.videoUrl } : null,
          })),
        };
      } else {
        if (Number(version.price) !== 0) {
          return res.status(403).json({ success: false, code: 403, message: 'Course resources are not available for free preview', data: null, trace_id: traceId });
        }
        const manifest = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
        const resource = manifest.success ? manifest.data.resources.find((item) => item.key === selectorId) : null;
        if (!resource) return res.status(404).json({ success: false, code: 404, message: 'Free resource preview not found', data: null, trace_id: traceId });
        selection = {
          selectorType,
          selectorId: resource.key,
          resource: { key: resource.key, title: resource.title, kind: resource.kind, description: resource.description ?? null },
          media: resource.mediaAssetId
            ? { mediaAssetId: resource.mediaAssetId, href: `/media/api/public/preview/course-versions/${version.id}/resources/${encodeURIComponent(resource.key)}` }
            : { href: resource.uri },
        };
      }
      const data = { courseVersionId: version.id, course: version.course, ...selection };
      return res.status(200).json({ success: true, code: 200, message: 'Free preview fetched', data, trace_id: traceId });
    } catch (error) {
      logger.warn({ error, versionId, selectorType, selectorId, traceId }, 'Exact free selector preview unavailable');
      return res.status(503).json({ success: false, code: 503, message: 'Free preview unavailable', data: null, trace_id: traceId });
    }
  }

  /** DELETE /api/courses/:id - Xoa khoa hoc (chi DRAFT, admin duoc phep) */
  @Delete('api/courses/:id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async deleteCourse(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const result = await this.courseManagementService.deleteDraftCourse({
        courseId: req.params.id,
        instructorId: req.user?.userId || '',
        userRole: req.user?.userRole || '',
        traceId,
      });
      if (result.kind === 'not-found') {
        return res.status(404).json({ success: false, code: 404, message: 'Khong tim thay khoa hoc', data: null, trace_id: traceId });
      }
      if (result.kind === 'forbidden') {
        return res.status(403).json({ success: false, code: 403, message: 'Khong co quyen - khong phai khoa hoc cua ban', data: null, trace_id: traceId });
      }
      if (result.kind === 'creator-blocked') {
        return res.status(result.statusCode).json({
          success: false, code: result.statusCode, message: result.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (result.kind === 'status-forbidden') {
        return res.status(409).json({
          success: false, code: 409,
          message: 'Nội dung không ở trạng thái được phép xóa.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (result.kind === 'content-deleted') {
        return res.status(200).json({
          success: true, code: 200,
          message: 'Nội dung đã được ẩn khỏi danh sách; lịch sử học vẫn được giữ nguyên.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (result.kind === 'not-found-race') {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
      }
      if (result.kind === 'ownership-changed') {
        return res.status(403).json({ success: false, code: 403, message: 'Course ownership changed; delete is forbidden', data: null, trace_id: traceId });
      }
      if (result.kind === 'retained') {
        return res.status(409).json({ success: false, code: 409, message: 'Course history or retained references prevent hard deletion', data: null, trace_id: traceId });
      }
      return res.status(200).json({
        success: true, code: 200, message: 'Đã xóa khóa học thành công.', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteCourse');
    }
  }
}
