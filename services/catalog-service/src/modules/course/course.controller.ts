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
  type ApiResponse,
  type CreatorContentSnapshot,
  type CreatorSkillImportResult,
} from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../prisma/prisma.service.js';
import { handlePrismaError } from '../../lib/prisma-errors.js';
import { withRetry } from '@lms/db-prisma';
import { cacheGet, cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';
import { fetchWithTimeout } from '../../lib/http.js';
import { AuthGuard, internalHeaders, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { CoursePromiseSchema, CourseOutcomeMappingSchema, CreatorContentSnapshotSchema, hasUsableLessonContent } from '../../course/course-version.validator.js';
import { CourseVersionService } from '../../course/course-version.service.js';
import { CreatorReviewService } from '../../course/creator-review.service.js';
import { checkCreatorMutationEligibility, fetchPublicCreators } from '../../lib/auth-client.js';
import { fetchInternalMediaReadiness } from '../../lib/media-client.js';
import { runCreatorWorkflowCommand, stableJsonStringify } from '../../course/creator-workflow-command.js';
import { withCourseDraftLock, computeEffectiveCourseMetadata, getDraftPreview } from '../../course/course-authoring-command.js';
import { CreatorSkillImportError, planCreatorSkillImport } from '../../course/creator-skill-composition.js';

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
  authoringDraft: z.record(z.unknown()).optional(),
  primaryLessonPatch: z.object({
    title: z.string().min(2).optional(),
    videoUrl: z.string().url().nullable().optional(),
    mediaAssetId: z.string().uuid().nullable().optional(),
    content: z.string().max(5000).nullable().optional(),
    isFree: z.boolean().optional(),
  }).optional(),
}).strict();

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
  if (value.idempotencyKey && value.format !== 'SINGLE_VIDEO' && !['SKILL', 'CONTENT'].includes(value.creatorResourceKind)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['idempotencyKey'], message: 'Idempotency keys are supported only for single-video, Skill, or Content creation' });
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
}).strict();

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

const publishCourseSchema = z.object({
  commandId: z.string().min(1).optional(),
  submissionId: z.string().min(1).optional(),
  expectedRevision: z.number().int().min(0).optional(),
  expectedDraftRevision: z.number().int().min(0).optional(),
  completionMode: z.enum(['CONTENT_ONLY', 'ASSESSED']).optional(),
  thumbnail: z.string().url().optional(),
  promise: CoursePromiseSchema.optional(),
  requiredAssessmentKeys: z.array(z.string().min(1)).default([]),
  minPassScore: z.number().min(0).max(100).optional(),
  outcomeMappings: z.array(CourseOutcomeMappingSchema).optional(),
  expectedSourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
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

type CoursePublishPreflightDto = {
  ready: boolean;
  blockers: Array<{ code: string; message: string }>;
  sourceFingerprint?: string;
  lessonCount?: number;
  assessmentCount?: number;
  draftRevision?: number;
};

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

interface CourseCacheInvalidationOptions {
  includePriceRange?: boolean;
  includeCategories?: boolean;
}

async function invalidateCourseDiscoveryCaches(options: CourseCacheInvalidationOptions = {}): Promise<void> {
  const staticKeys: string[] = [];
  if (options.includePriceRange) {
    staticKeys.push('cache:courses:price-range', 'cache:courses:price-range:public-v1');
  }
  if (options.includeCategories) {
    staticKeys.push('cache:categories:all', 'cache:categories:public-v1');
  }

  await Promise.all([
    cacheInvalidatePattern('cache:courses:list:*'),
    ...(staticKeys.length > 0 ? [cacheInvalidate(...staticKeys)] : []),
  ]);
}

function buildCacheKey(prefix: string, params: Record<string, unknown>): string {
  const sorted = Object.keys(params).sort().reduce((acc: Record<string, unknown>, k) => {
    if (params[k] !== undefined && params[k] !== '') acc[k] = params[k];
    return acc;
  }, {});
  const hash = crypto.createHash('md5').update(JSON.stringify(sorted)).digest('hex').slice(0, 12);
  return `${prefix}:${hash}`;
}

import { publicCourseCatalogWhere } from '../../course/public-course-visibility.js';

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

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

interface PublishGuardState {
  hasThumbnail: boolean;
  hasAtLeastOneLesson: boolean;
  priceValidForPaidCourse: boolean;
  lessonCount: number;
  paidLessonCount: number;
  // ARTICLE lesson không có video và content rỗng → không có gì để học
  emptyArticleLessonTitles: string[];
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

const SORT_MAP: Record<string, Prisma.CourseOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  popular: { enrollmentCount: 'desc' },
  rating: { averageRating: 'desc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
};

@Controller()
export class CourseController {
  private readonly reviewService: CreatorReviewService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly courseVersionService: CourseVersionService,
    reviewService?: CreatorReviewService,
  ) {
    this.reviewService = reviewService ?? new CreatorReviewService(prisma);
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

  private async generateUniqueSlug(title: string, excludeId?: string): Promise<string> {
    const base = generateSlug(title);
    const existingSlugs = await this.prisma.course.findMany({
      where: {
        slug: {
          startsWith: base,
        },
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { slug: true },
    });

    const slugSet = new Set(existingSlugs.map((item) => item.slug));
    if (!slugSet.has(base)) {
      return base;
    }

    let counter = 1;
    while (slugSet.has(`${base}-${counter}`)) {
      counter += 1;
    }

    return `${base}-${counter}`;
  }

  private async computePublishGuard(
    courseId: string,
    thumbnail: string,
    price: number,
    courseContext?: { creatorResourceKind?: string; authoringDraft?: unknown },
  ): Promise<PublishGuardState> {
    const [lessonCount, paidLessonCount, articleLessons] = await this.prisma.$transaction([
      this.prisma.lesson.count({ where: { chapter: { courseId } } }),
      this.prisma.lesson.count({ where: { chapter: { courseId }, isFree: false } }),
      this.prisma.lesson.findMany({
        where: {
          chapter: { courseId },
          OR: [{ videoUrl: null }, { videoUrl: '' }],
        },
        select: { id: true, title: true, content: true, sourceType: true, mediaAssetId: true },
      }),
    ]);

    const authoringDraft = courseContext?.authoringDraft;
    const creatorContentDocument = courseContext?.creatorResourceKind === 'CONTENT'
      && typeof authoringDraft === 'object' && authoringDraft !== null
      ? CreatorContentDocumentSchema.safeParse((authoringDraft as Record<string, unknown>).creatorContentDocument)
      : null;
    const contentArticleHasUsablePrimarySource = creatorContentDocument?.success
      && creatorContentDocument.data.lesson.format === 'ARTICLE'
      ? (lessonId: string) => {
        const lesson = creatorContentDocument.data.lesson;
        if (lesson.stableLessonKey !== `lesson:${lessonId}`) return false;
        return lesson.source.kind === 'PDF'
          || (lesson.source.kind === 'TEXT' && hasUsableLessonContent(lesson.source.body));
      }
      : () => false;

    const hasThumbnail = Boolean(thumbnail.trim());
    const hasAtLeastOneLesson = lessonCount > 0;
    const priceValidForPaidCourse = paidLessonCount === 0 || price > 0;

    return {
      hasThumbnail,
      hasAtLeastOneLesson,
      priceValidForPaidCourse,
      lessonCount,
      paidLessonCount,
      emptyArticleLessonTitles: articleLessons.filter((lesson) => {
        if (lesson.sourceType === 'UPLOAD' && lesson.mediaAssetId) return false;
        if (contentArticleHasUsablePrimarySource(lesson.id)) return false;
        return !hasUsableLessonContent(lesson.content);
      }).map((lesson) => lesson.title),
    };
  }

  private async validateCourseBeforePublish(
    courseId: string,
    thumbnail: string,
    price: number,
    traceId: string,
    courseContext?: { creatorResourceKind?: string; authoringDraft?: unknown },
  ): Promise<ApiResponse<null> | null> {
    const guard = await this.computePublishGuard(courseId, thumbnail, price, courseContext);

    if (courseContext?.creatorResourceKind !== 'CONTENT' && !guard.hasThumbnail) {
      return {
        success: false,
        code: 400,
        message: 'Khong the xuat ban khi chua co thumbnail',
        data: null,
        trace_id: traceId,
      };
    }

    if (!guard.hasAtLeastOneLesson) {
      return {
        success: false,
        code: 400,
        message: 'Khong the xuat ban khi chua co bai hoc',
        data: null,
        trace_id: traceId,
      };
    }

    if (!guard.priceValidForPaidCourse) {
      return {
        success: false,
        code: 400,
        message: 'Khoa hoc co bai hoc tra phi thi gia phai lon hon 0',
        data: null,
        trace_id: traceId,
      };
    }

    // Chặn ARTICLE lesson không có video và không có content: Learner không có gì để học
    if (guard.emptyArticleLessonTitles.length > 0) {
      const titles = guard.emptyArticleLessonTitles.slice(0, 3).join(', ');
      const more = guard.emptyArticleLessonTitles.length > 3 ? ` và ${guard.emptyArticleLessonTitles.length - 3} bài khác` : '';
      return {
        success: false,
        code: 400,
        message: `Không thể xuất bản khi có bài học chưa có nội dung: ${titles}${more}. Thêm video hoặc nội dung văn bản trước khi xuất bản.`,
        data: null,
        trace_id: traceId,
      };
    }

    return null;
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
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
      const skip = (page - 1) * limit;

      const q = (req.query.q as string)?.trim() || '';
      const categorySlug = (req.query.category as string)?.trim() || '';
      const sortBy = (req.query.sortBy as string) || 'newest';
      const search = (req.query.search as string)?.trim() || '';
      const rating = req.query.rating !== undefined ? Number(req.query.rating) : undefined;
      const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : undefined;
      const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : undefined;
      const minRating = req.query.minRating !== undefined ? Number(req.query.minRating) : undefined;
      const level = (req.query.level as string)?.toUpperCase() || '';

      const where: Prisma.CourseWhereInput = { status: 'PUBLISHED', ...publicCourseCatalogWhere() };
      const keyword = q || search;
      const ratingFloor = minRating ?? rating;
      const effectiveMinPrice = minPrice !== undefined && !isNaN(minPrice) ? minPrice : undefined;
      const effectiveMaxPrice = maxPrice !== undefined && !isNaN(maxPrice) ? maxPrice : undefined;
      const effectiveMinRating = ratingFloor !== undefined && !isNaN(ratingFloor) ? ratingFloor : undefined;
      const effectiveLevel = level && ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(level) ? level : '';

      if (keyword) {
        where.OR = [
          { title: { contains: keyword, mode: 'insensitive' } },
          { description: { contains: keyword, mode: 'insensitive' } },
        ];
      }
      if (categorySlug) {
        where.category = { slug: categorySlug };
      }
      if (effectiveMinPrice !== undefined) {
        where.price = { ...(where.price as object), gte: effectiveMinPrice };
      }
      if (effectiveMaxPrice !== undefined) {
        where.price = { ...(where.price as object), lte: effectiveMaxPrice };
      }
      if (effectiveMinRating !== undefined) {
        where.averageRating = { gte: effectiveMinRating };
      }
      if (effectiveLevel) {
        where.level = effectiveLevel as any;
      }

      const orderBy = SORT_MAP[sortBy] || SORT_MAP.newest;

      const [categories, priceAgg] = await Promise.all([
        cacheGet(
          'cache:categories:public-v1',
          () => this.prisma.category.findMany({
            include: { _count: { select: { courses: { where: { status: 'PUBLISHED', ...publicCourseCatalogWhere() } } } } },
            orderBy: { order: 'asc' },
          }),
          600,
        ),
        cacheGet(
          'cache:courses:price-range:public-v1',
          () => this.prisma.course.aggregate({
            where: { status: 'PUBLISHED', ...publicCourseCatalogWhere() },
            _min: { price: true },
            _max: { price: true },
          }),
          600,
        ),
      ]);

      const listCacheKey = buildCacheKey('cache:courses:list', {
        publicCatalogPolicy: 'm1-fixture-exclusion-v2',
        keyword, categorySlug, sortBy, minPrice: effectiveMinPrice, maxPrice: effectiveMaxPrice,
        minRating: effectiveMinRating, level: effectiveLevel, page, limit,
      });

      const listResult = await cacheGet(
        listCacheKey,
        async () => {
          const [c, t] = await withRetry(() =>
            this.prisma.$transaction([
              this.prisma.course.findMany({
                where,
                select: {
                   id: true, title: true, slug: true, creatorResourceKind: true, description: true,
                  thumbnail: true, price: true, level: true, instructorId: true,
                  totalLessons: true, totalDuration: true, createdAt: true,
                  averageRating: true, ratingCount: true, enrollmentCount: true,
                  category: { select: { name: true, slug: true } },
                },
                orderBy,
                skip,
                take: limit,
              }),
              this.prisma.course.count({ where }),
            ])
          );
          return { courses: c, total: t };
        },
        180,
      );

      const { courses, total } = listResult;

      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Courses fetched successfully',
        data: {
          courses: courses.map(serializeCourse),
          total,
          page,
          limit,
          filters: {
            categories: categories.map((c) => ({
              slug: c.slug,
              name: c.name,
              courseCount: c._count.courses,
            })),
            priceRange: {
              min: Number(priceAgg._min.price ?? 0),
              max: Number(priceAgg._max.price ?? 0),
            },
            levels: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'],
          },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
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
          message: err.errors[0]?.message || 'Invalid review payload',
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
      const course = await this.prisma.course.findFirst({
        where: {
          status: 'PUBLISHED',
          OR: [{ slug: req.params.slug }, { id: req.params.slug }],
        },
        select: {
          id: true,
          slug: true,
          categoryId: true,
          instructorId: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          averageRating: true,
          ratingCount: true,
          enrollmentCount: true,
          totalLessons: true,
          totalDuration: true,
          category: { select: { name: true, slug: true } },
          versions: {
            where: { status: 'PUBLISHED' },
            orderBy: { versionNumber: 'desc' },
            take: 1,
            select: {
              id: true,
              versionNumber: true,
              title: true,
              description: true,
              thumbnail: true,
              price: true,
              level: true,
              outcomes: true,
              targetLearners: true,
              prerequisites: true,
              workload: true,
              workloadBreakdown: true,
              language: true,
              completionSummary: true,
              accessibilitySummary: true,
              completionPolicy: true,
              creatorContent: true,
              creatorResourceKind: true,
              creatorComposition: true,
              sections: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  title: true,
                  order: true,
                  lessons: {
                    orderBy: { order: 'asc' },
                    select: {
                      id: true,
                      title: true,
                      order: true,
                      duration: true,
                      isFree: true,
                      videoSource: true,
                      type: true,
                      isRequired: true,
                      completionRule: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const instructorProfile = await this.prisma.instructorProfile.findUnique({
        where: { instructorId: course.instructorId },
        select: { displayName: true, bio: true, avatar: true, slug: true },
      });

      const activeVersion = course.versions[0];
      if (!activeVersion) {
        return res.status(409).json({ success: false, code: 409, message: 'Published course version is unavailable', data: null, trace_id: traceId });
      }
      const creatorContent = activeVersion.creatorContent as CreatorContentSnapshot | null;
      const composition = CreatorSkillCompositionSchema.safeParse(activeVersion.creatorComposition);
      const includedSkills = composition.success ? composition.data.imports.map((entry) => ({
        title: entry.sourceSkillTitle,
        versionNumber: entry.sourceVersionNumber,
        lessonCount: entry.targetLessonKeys.length,
      })) : [];
      const publicCreatorContent = creatorContent ? {
        ...creatorContent,
        tips: Number(activeVersion.price) > 0 ? [] : creatorContent.tips,
        resources: creatorContent.resources.map(({ mediaAssetId: _mediaAssetId, ...resource }) => (
          Number(activeVersion.price) > 0
            ? { key: resource.key, title: resource.title, kind: resource.kind }
            : resource
        )),
      } : null;
      // A public course detail must be an explicit projection.  `course.versions`
      // contains authoring-only lesson fields (content, video URLs and media ids),
      // so never spread the Prisma record into this response.
      const sanitizedCourse = {
        id: course.id,
        slug: course.slug,
        categoryId: course.categoryId,
        instructorId: course.instructorId,
        status: course.status,
        createdAt: course.createdAt,
        updatedAt: course.updatedAt,
        averageRating: course.averageRating,
        ratingCount: course.ratingCount,
        enrollmentCount: course.enrollmentCount,
        totalLessons: course.totalLessons,
        totalDuration: course.totalDuration,
        category: course.category,
        title: activeVersion.title,
        description: activeVersion.description,
        thumbnail: activeVersion.thumbnail,
        price: Number(activeVersion.price),
        level: activeVersion.level,
        activeVersionId: activeVersion.id,
        activeVersionNumber: activeVersion.versionNumber,
        creatorResourceKind: activeVersion.creatorResourceKind,
        includedSkills,
        promise: {
          outcomes: activeVersion.outcomes,
          targetLearners: activeVersion.targetLearners,
          prerequisites: activeVersion.prerequisites,
          workload: activeVersion.workload,
          workloadBreakdown: activeVersion.workloadBreakdown,
          language: activeVersion.language,
          completionSummary: activeVersion.completionSummary,
          accessibilitySummary: activeVersion.accessibilitySummary,
          supportPromise: (activeVersion.completionPolicy as any)?.supportPromise ?? null,
          instructorRelevanceStatement: (activeVersion.completionPolicy as any)?.instructorRelevanceStatement ?? null,
        },
        completionPolicy: activeVersion.completionPolicy,
        creatorContent: publicCreatorContent,
        instructor: instructorProfile
          ? {
              id: course.instructorId,
              displayName: instructorProfile.displayName,
              bio: instructorProfile.bio,
              avatar: instructorProfile.avatar,
              slug: instructorProfile.slug,
            }
          : null,
        chapters: activeVersion.sections.map((section) => ({
          id: section.id,
          title: section.title,
          order: section.order,
          isPublished: true,
          lessons: section.lessons.map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            order: lesson.order,
            duration: lesson.duration,
            isFree: lesson.isFree,
            videoUrl: null,
            sourceType: lesson.videoSource ?? 'UPLOAD',
            type: lesson.type,
            isRequired: lesson.isRequired,
            completionRule: lesson.completionRule,
          })),
        })),
      };

      const relatedCreators = await fetchPublicCreators(traceId);
      const relatedCoursesRaw = relatedCreators.available && relatedCreators.creatorIds.length > 0 ? await this.prisma.course.findMany({
        where: {
          status: 'PUBLISHED',
          discoveryStatus: 'VISIBLE',
          saleStatus: 'OPEN',
          servingStatus: 'AVAILABLE',
          instructorId: { in: relatedCreators.creatorIds },
          ...publicCourseCatalogWhere(),
          id: { not: course.id },
          categoryId: course.categoryId ?? undefined,
        },
        orderBy: [{ enrollmentCount: 'desc' }, { averageRating: 'desc' }],
        take: 8,
        select: {
          id: true,
          slug: true,
          title: true,
          thumbnail: true,
          price: true,
          averageRating: true,
          ratingCount: true,
          description: true,
          level: true,
          totalLessons: true,
          totalDuration: true,
        },
      }) : [];

      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Course fetched successfully',
        data: { ...sanitizedCourse, relatedCourses: relatedCoursesRaw.map(serializeCourse) }, trace_id: traceId,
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
    const instructorId = req.user?.userId || '';
    try {
      const courses = await withRetry(() => this.prisma.course.findMany({
        where: { instructorId },
        select: {
          id: true, title: true, slug: true, creatorResourceKind: true, status: true, price: true,
          thumbnail: true, enrollmentCount: true, totalLessons: true,
          totalDuration: true, level: true, draftRevision: true,
          updatedAt: true, createdAt: true,
          _count: { select: { chapters: true } },
          reviewSubmissions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, status: true, reason: true, revision: true },
          },
          versions: {
            where: { status: 'PUBLISHED' },
            orderBy: { versionNumber: 'desc' },
            take: 1,
            select: {
              id: true,
              versionNumber: true,
              outcomes: true,
              targetLearners: true,
              prerequisites: true,
              workload: true,
              workloadBreakdown: true,
              language: true,
              completionSummary: true,
              accessibilitySummary: true,
              completionPolicy: true,
              sections: {
                orderBy: { order: 'asc' },
                select: { lessons: { orderBy: { order: 'asc' }, select: { id: true, stableLessonKey: true, title: true } } },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }));

      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Instructor courses fetched',
        data: courses.map((course) => {
          const { versions, reviewSubmissions, ...summary } = course;
          const activeVersion = versions[0];
          const latestSubmission = reviewSubmissions?.[0] ?? null;
          return {
            ...serializeCourse(summary),
            latestSubmission,
            reviewStatus: latestSubmission?.status ?? null,
            activeVersionId: activeVersion?.id ?? null,
            activeVersionNumber: activeVersion?.versionNumber ?? null,
            completionPolicy: activeVersion?.completionPolicy ?? null,
            promise: activeVersion ? {
              outcomes: activeVersion.outcomes,
              targetLearners: activeVersion.targetLearners,
              prerequisites: activeVersion.prerequisites,
              workload: activeVersion.workload,
              workloadBreakdown: activeVersion.workloadBreakdown,
              language: activeVersion.language,
              completionSummary: activeVersion.completionSummary,
              accessibilitySummary: activeVersion.accessibilitySummary,
            } : null,
            publishedVersionLessons: activeVersion?.sections.flatMap((section) => section.lessons) ?? [],
          };
        }), trace_id: traceId,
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
    const instructorId = req.user?.userId || '';
    const courseId = req.params.id;
    try {
      const [course, publishedVersions] = await Promise.all([
        this.prisma.course.findUnique({
          where: { id: courseId, instructorId },
          include: {
            _count: { select: { chapters: true } },
            versions: { where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1 },
          },
        }),
        this.prisma.courseVersion.findMany({
          where: { courseId, publishedAt: { not: null } },
          orderBy: { versionNumber: 'desc' },
          take: 50,
          select: { id: true, versionNumber: true, title: true, status: true, publishedAt: true },
        }),
      ]);

      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Course fetched',
        data: {
          ...serializeCourse(course),
          authoringDraft: course.authoringDraft ?? null,
          publishedVersions,
          activeVersionId: course.versions[0]?.id ?? null,
          activeVersionNumber: course.versions[0]?.versionNumber ?? null,
          completionPolicy: course.versions[0]?.completionPolicy ?? null,
          promise: course.versions[0] ? {
            outcomes: course.versions[0].outcomes,
            targetLearners: course.versions[0].targetLearners,
            prerequisites: course.versions[0].prerequisites,
            workload: course.versions[0].workload,
            workloadBreakdown: course.versions[0].workloadBreakdown,
            language: course.versions[0].language,
            completionSummary: course.versions[0].completionSummary,
            accessibilitySummary: course.versions[0].accessibilitySummary,
            supportPromise: (course.versions[0].completionPolicy as any)?.supportPromise ?? null,
            instructorRelevanceStatement: (course.versions[0].completionPolicy as any)?.instructorRelevanceStatement ?? null,
          } : null,
        }, trace_id: traceId,
      };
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
          message: err.errors[0]?.message || 'Du lieu khong hop le',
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
          message: err.errors[0]?.message || 'Du lieu khong hop le',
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
          message: err.errors[0]?.message || 'Du lieu khong hop le',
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
      const course = await this.prisma.course.findUnique({ where: { id: courseId } });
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

      const guard = await this.computePublishGuard(course.id, course.thumbnail ?? '', Number(course.draftPrice ?? course.price), course);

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
      const response: ApiResponse<CoursePublishPreflightDto> = {
        success: true,
        code: 200,
        message: 'Course publish preflight completed',
        data: { ready: false, blockers: [{ code, message }] },
        trace_id: traceId,
      };
      return res.status(httpCode).json(response);
    };

    try {
      const course = await this.prisma.course.findUnique({ where: { id: courseId } });
      if (!course) {
        const notFound: ApiResponse<null> = { success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId };
        return res.status(404).json(notFound);
      }
      if (course.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = { success: false, code: 403, message: 'Forbidden — not your course', data: null, trace_id: traceId };
        return res.status(403).json(forbidden);
      }
      const eligibility = await checkCreatorMutationEligibility(instructorId, userRole, traceId);
      if (!eligibility.allowed) {
        if (eligibility.statusCode === 503) {
          const unavailable: ApiResponse<null> = { success: false, code: 503, message: eligibility.message, data: null, trace_id: traceId };
          return res.status(503).json(unavailable);
        }
        return respondWithBlocker('CREATOR_REVIEW_REQUIRED', eligibility.message);
      }

      const payload = publishCourseSchema.parse(req.body ?? {});
      const basicValidationError = await this.validateCourseBeforePublish(
        course.id,
        payload.thumbnail?.trim() || course.thumbnail || '',
        Number(course.draftPrice ?? course.price),
        traceId,
        course,
      );
      if (basicValidationError) return respondWithBlocker('COURSE_CONTENT_NOT_READY', basicValidationError.message);

      if (!payload.promise) {
        return respondWithBlocker('COURSE_CONTENT_NOT_READY', 'promise is required for course publish preflight');
      }

      const result = await this.courseVersionService.preflight(course.id, {
        requirePaidCreatorQa: userRole.toUpperCase() === 'CREATOR' && course.creatorResourceKind === 'COURSE',
        promise: payload.promise,
        completionMode: payload.completionMode,
        requiredAssessmentKeys: payload.requiredAssessmentKeys,
        minPassScore: payload.minPassScore,
        outcomeMappings: payload.outcomeMappings,
        thumbnail: payload.thumbnail?.trim() || course.thumbnail || '',
        traceId,
      });
      const response: ApiResponse<CoursePublishPreflightDto> = {
        success: true,
        code: 200,
        message: 'Course publish preflight completed',
        data: { ...result, draftRevision: course.draftRevision, blockers: [] },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) return respondWithBlocker('PUBLISH_INPUT_INVALID', err.errors[0]?.message || 'Course publish input is invalid.');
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
      if (userRole === 'CREATOR' && validated.creatorResourceKind !== 'CONTENT') {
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

      if (validated.creatorResourceKind === 'SKILL') {
        const idempotencyKey = validated.idempotencyKey!;
        const matchesSkillRequest = (existing: any) => existing?.instructorId === instructorId
          && existing.creatorResourceKind === 'SKILL'
          && existing.title === validated.title
          && existing.description === (validated.description ?? null)
          && Number(existing.price) === validated.price;
        const existing = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
        if (existing) {
          if (!matchesSkillRequest(existing)) {
            return res.status(409).json({
              success: false, code: 409, message: 'Skill creation key is already used by another resource.', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          return res.status(200).json({
            success: true, code: 200, message: 'Skill draft already exists', data: serializeCourse(existing), trace_id: traceId,
          } satisfies ApiResponse<unknown>);
        }

        const slug = await this.generateUniqueSlug(validated.title);
        let course;
        try {
          course = await this.prisma.course.create({
            data: {
              id: idempotencyKey,
              title: validated.title,
              slug,
              description: validated.description,
              price: validated.price,
              level: validated.level,
              categoryId: validated.categoryId,
              instructorId,
              creatorResourceKind: 'SKILL',
              authoringDraft: {
                promise: {
                  outcomes: [], targetLearners: [], prerequisites: [], workload: '',
                  guidedLearningMinutes: null, optionalPracticeMinutes: null,
                  language: 'vi', completionSummary: '',
                },
                completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
                creatorComposition: { schemaVersion: 1, imports: [] },
              },
            },
          });
        } catch (error) {
          const replay = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
          if (replay && matchesSkillRequest(replay)) {
            return res.status(200).json({
              success: true, code: 200, message: 'Skill draft already exists', data: serializeCourse(replay), trace_id: traceId,
            } satisfies ApiResponse<unknown>);
          }
          if (replay) {
            return res.status(409).json({
              success: false, code: 409, message: 'Skill creation key is already used by another resource.', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          throw error;
        }
        await invalidateCourseDiscoveryCaches();
        return res.status(201).json({
          success: true, code: 201, message: 'Skill draft created successfully', data: serializeCourse(course), trace_id: traceId,
        } satisfies ApiResponse<unknown>);
      }

      if (validated.creatorResourceKind === 'CONTENT') {
        const idempotencyKey = validated.idempotencyKey!;
        const contentFormat = validated.contentFormat!;
        const matchesContentRequest = (existing: any) => {
          const authoringDraft = existing?.authoringDraft as Record<string, any> | null;
          return existing?.instructorId === instructorId
            && existing.creatorResourceKind === 'CONTENT'
            && existing.title === validated.title
            && existing.description === (validated.description ?? null)
            && Number(existing.price) === validated.price
            && authoringDraft?.creatorContentFormat === contentFormat;
        };
        const existing = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
        if (existing) {
          if (!matchesContentRequest(existing)) {
            return res.status(409).json({
              success: false, code: 409, message: 'Content creation key is already used by another resource.', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          return res.status(200).json({
            success: true, code: 200, message: 'Content draft already exists', data: serializeCourse(existing), trace_id: traceId,
          } satisfies ApiResponse<unknown>);
        }

        const slug = await this.generateUniqueSlug(validated.title);
        let course;
        try {
          course = await this.prisma.$transaction(async (tx) => {
            const created = await tx.course.create({
              data: {
                id: idempotencyKey,
                title: validated.title,
                slug,
                description: validated.description,
                price: validated.price,
                level: validated.level,
                categoryId: validated.categoryId,
                instructorId,
                creatorResourceKind: 'CONTENT',
              },
            });
            const chapter = await tx.chapter.create({
              data: { courseId: created.id, title: 'Nội dung chính', order: 0 },
            });
            await tx.lesson.create({
              data: {
                chapterId: chapter.id,
                title: validated.title,
                order: 0,
                sourceType: 'UPLOAD',
                content: null,
                isFree: validated.price === 0,
              },
            });
            const authoringDraft = {
              creatorContentFormat: contentFormat,
              promise: {
                outcomes: [], targetLearners: ['Người học quan tâm đến chủ đề này'], prerequisites: [], workload: 'Một bài học',
                guidedLearningMinutes: null, optionalPracticeMinutes: null,
                language: 'vi', completionSummary: 'Xem hoặc đọc bài học chính.',
              },
              completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
            };
            return tx.course.update({
              where: { id: created.id },
              data: { totalLessons: 1, authoringDraft: authoringDraft as Prisma.InputJsonValue },
            });
          });
        } catch (error) {
          const replay = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
          if (replay && matchesContentRequest(replay)) {
            return res.status(200).json({
              success: true, code: 200, message: 'Content draft already exists', data: serializeCourse(replay), trace_id: traceId,
            } satisfies ApiResponse<unknown>);
          }
          if (replay) {
            return res.status(409).json({
              success: false, code: 409, message: 'Content creation key is already used by another resource.', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          throw error;
        }
        await invalidateCourseDiscoveryCaches();
        return res.status(201).json({
          success: true, code: 201, message: 'Content draft created successfully', data: serializeCourse(course), trace_id: traceId,
        } satisfies ApiResponse<unknown>);
      }

      if (validated.format === 'SINGLE_VIDEO') {
        const idempotencyKey = validated.idempotencyKey!;
        const existing = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
        if (existing) {
          const authoringDraft = existing.authoringDraft as Record<string, any> | null;
          const isSameRequest = existing.instructorId === instructorId
            && existing.creatorResourceKind === 'COURSE'
            && existing.title === validated.title
            && existing.description === (validated.description ?? null)
            && Number(existing.draftPrice ?? existing.price) === validated.price
            && authoringDraft?.creatorContent?.format === 'SINGLE_VIDEO'
            && authoringDraft.creatorContent.primaryLessonKey?.startsWith('lesson:');
          if (!isSameRequest) {
            const conflict: ApiResponse<null> = {
              success: false, code: 409, message: 'Single-video creation key is already used by another draft.',
              data: null, trace_id: traceId,
            };
            return res.status(409).json(conflict);
          }
          const response: ApiResponse<unknown> = {
            success: true, code: 200, message: 'Single-video draft already exists',
            data: serializeCourse(existing), trace_id: traceId,
          };
          return res.status(200).json(response);
        }

        const slug = await this.generateUniqueSlug(validated.title);
        let course;
        try {
          course = await this.prisma.$transaction(async (tx) => {
            const created = await tx.course.create({
              data: {
                id: idempotencyKey,
                title: validated.title,
                slug,
                description: validated.description,
                price: validated.price,
                level: validated.level,
                categoryId: validated.categoryId,
                instructorId,
                creatorResourceKind: 'COURSE',
              },
            });
            const chapter = await tx.chapter.create({
              data: { courseId: created.id, title: 'Primary video', order: 0 },
            });
            const lesson = await tx.lesson.create({
              data: {
                chapterId: chapter.id,
                title: validated.title,
                order: 0,
                sourceType: 'UPLOAD',
                isFree: validated.price === 0,
              },
            });
            const creatorContent = {
              schemaVersion: 1,
              format: 'SINGLE_VIDEO',
              primaryLessonKey: `lesson:${lesson.id}`,
              tips: [],
              resources: [],
              sources: [],
              support: { mode: 'NONE' },
            };
            const authoringDraft = {
              promise: {
                outcomes: [], targetLearners: [], prerequisites: [], workload: '',
                guidedLearningMinutes: null, optionalPracticeMinutes: null,
                language: 'vi', completionSummary: '',
              },
              completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
              creatorContent,
            };
            return tx.course.update({
              where: { id: created.id },
              data: { totalLessons: 1, authoringDraft: authoringDraft as Prisma.InputJsonValue },
            });
          });
        } catch (error) {
          // Two requests can race after both observe the key as unused. Re-read the
          // committed row so a retry of the same command receives the same draft.
          const replay = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
          const authoringDraft = replay?.authoringDraft as Record<string, any> | null;
          if (replay?.instructorId === instructorId && replay.creatorResourceKind === 'COURSE' && replay.title === validated.title
            && replay.description === (validated.description ?? null)
            && Number(replay.draftPrice ?? replay.price) === validated.price
            && authoringDraft?.creatorContent?.format === 'SINGLE_VIDEO'
            && authoringDraft.creatorContent.primaryLessonKey?.startsWith('lesson:')) {
            const response: ApiResponse<unknown> = {
              success: true, code: 200, message: 'Single-video draft already exists',
              data: serializeCourse(replay), trace_id: traceId,
            };
            return res.status(200).json(response);
          }
          if (replay) {
            return res.status(409).json({ success: false, code: 409,
              message: 'Single-video creation key is already used by another draft.',
              data: null, trace_id: traceId } satisfies ApiResponse<null>);
          }
          throw error;
        }

        await invalidateCourseDiscoveryCaches();
        const response: ApiResponse<unknown> = {
          success: true, code: 201, message: 'Single-video draft created successfully',
          data: serializeCourse(course), trace_id: traceId,
        };
        return res.status(201).json(response);
      }

      const slug = await this.generateUniqueSlug(validated.title);

      const course = await this.prisma.course.create({
        data: {
          title: validated.title,
          slug,
          description: validated.description,
          price: validated.price,
          level: validated.level,
          categoryId: validated.categoryId,
          instructorId,
          creatorResourceKind: 'COURSE',
        },
      });

      const response: ApiResponse<unknown> = {
        success: true, code: 201, message: 'Course created successfully',
        data: serializeCourse(course), trace_id: traceId,
      };

      await invalidateCourseDiscoveryCaches();

      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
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
      const { expectedRevision, ...validatedChanges } = validated;

      // Direct publish via generic update is forbidden.
      if (validated.status === 'PUBLISHED') {
        const conflict: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Direct status change to PUBLISHED is forbidden. Please use POST /api/courses/:id/publish command.',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }

      const course = await this.prisma.course.findUnique({ where: { id: req.params.id } });
      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404, message: 'Khong tim thay khoa hoc', data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      // Archive and restore transitions require the reasoned moderation command.
      if (validated.status !== undefined && validated.status !== course.status) {
        return res.status(409).json({
          success: false, code: 409,
          message: 'Direct Course status changes are forbidden. Use the moderation lifecycle command.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403, message: 'Khong co quyen - khong phai khoa hoc cua ban', data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const { updated, publicPriceChanged, categoryChanged } = await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(tx, req.params.id, expectedRevision, { userId: instructorId, userRole });
        const current = locked.course;
        const currentCreatorContent = (current.authoringDraft as Record<string, any> | null)?.creatorContent;
        if (validated.authoringDraft && currentCreatorContent && !validated.authoringDraft.creatorContent) {
          throw new BadRequestException('Single-video format metadata must remain in every saved Creator draft.');
        }

        const isPreviouslyPublished = current.status === 'PUBLISHED' || ((await tx.courseVersion?.count({
          where: { courseId: current.id, publishedAt: { not: null } },
        })) ?? 0) > 0;
        let nextAuthoringDraft = current.authoringDraft ? { ...current.authoringDraft } : {};
        if (validated.authoringDraft) nextAuthoringDraft = { ...nextAuthoringDraft, ...validated.authoringDraft };
        const { price: requestedPrice, ...nonPriceChanges } = validatedChanges;
        if (isPreviouslyPublished) {
          const prevMetadata = nextAuthoringDraft.metadata && typeof nextAuthoringDraft.metadata === 'object'
            ? { ...(nextAuthoringDraft.metadata as Record<string, unknown>) }
            : {};
          nextAuthoringDraft.metadata = {
            ...prevMetadata,
            ...(validatedChanges.title !== undefined ? { title: validatedChanges.title } : {}),
            ...(validatedChanges.description !== undefined ? { description: validatedChanges.description } : {}),
            ...(validatedChanges.thumbnail !== undefined ? { thumbnail: validatedChanges.thumbnail } : {}),
            ...(validatedChanges.level !== undefined ? { level: validatedChanges.level } : {}),
            ...(validatedChanges.categoryId !== undefined ? { categoryId: validatedChanges.categoryId } : {}),
          };
        }
        const publicPriceChanged = !isPreviouslyPublished
          && requestedPrice !== undefined && Number(requestedPrice) !== current.price;
        const courseChanges: Prisma.CourseUncheckedUpdateInput = isPreviouslyPublished
          ? {
              ...(requestedPrice !== undefined ? { draftPrice: requestedPrice } : {}),
              authoringDraft: nextAuthoringDraft as unknown as Prisma.InputJsonValue,
              draftEditorIds: locked.editorIds,
            }
          : {
              ...nonPriceChanges,
              ...(requestedPrice === undefined ? {} : { price: requestedPrice }),
              authoringDraft: nextAuthoringDraft as Prisma.InputJsonValue,
              draftEditorIds: locked.editorIds,
            };
        const slug = !isPreviouslyPublished && validated.title && validated.title !== current.title
          ? await this.generateUniqueSlug(validated.title, current.id)
          : current.slug;
        const updated = await tx.course.update({
          where: { id: current.id },
          data: { ...courseChanges, ...(isPreviouslyPublished ? {} : { slug }), draftRevision: locked.nextRevision },
        });
        return {
          updated,
          publicPriceChanged,
          categoryChanged: !isPreviouslyPublished
            && validatedChanges.categoryId !== undefined && validatedChanges.categoryId !== current.categoryId,
        };
      });

      await invalidateCourseDiscoveryCaches({
        includePriceRange: publicPriceChanged,
        includeCategories: categoryChanged,
      });

      const response: ApiResponse<unknown> = {
        success: true, code: 200, message: 'Course updated successfully',
        data: { ...serializeCourse(updated), authoringDraft: updated.authoringDraft ?? null }, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      if (err instanceof HttpException) {
        const status = err.getStatus();
        return res.status(status).json({
          success: false, code: status, message: err.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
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
            const patch = validated.primaryLessonPatch;
            const primaryLessonKey = (nextAuthoringDraft.creatorContent as Record<string, any> | undefined)?.primaryLessonKey;
            const lessonId = primaryLessonKey && typeof primaryLessonKey === 'string' && primaryLessonKey.startsWith('lesson:')
              ? primaryLessonKey.slice('lesson:'.length)
              : null;
            if (lessonId) {
              await tx.lesson.update({
                where: { id: lessonId },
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
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId });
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

          const sourceVersion = await tx.courseVersion.findUnique({
            where: { id: command.sourceVersionId },
            include: {
              course: { select: { id: true, title: true, instructorId: true, creatorResourceKind: true, status: true } },
              sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } },
            },
          });
          if (!sourceVersion || sourceVersion.courseId !== command.sourceSkillId) {
            throw new CreatorSkillImportError('SKILL_VERSION_NOT_FOUND', 'Không tìm thấy phiên bản Skill đã chọn.', 404);
          }

          const source = {
            course: sourceVersion.course,
            version: {
              ...sourceVersion,
              price: Number(sourceVersion.price),
              sections: sourceVersion.sections.map((section) => ({
                ...section,
                lessons: section.lessons.map((lesson) => ({ ...lesson, duration: lesson.duration, isFree: lesson.isFree })),
              })),
            },
          };
          const chapters = await tx.chapter.findMany({
            where: { courseId, draftRemovedAt: null }, select: { id: true, order: true }, orderBy: { order: 'asc' },
          });
          const draftPrice = locked.course.draftPrice;
          const plan = planCreatorSkillImport({
            source,
            target: {
              courseId,
              instructorId: locked.course.instructorId,
              creatorResourceKind: locked.course.creatorResourceKind,
              price: locked.course.price,
              draftPrice,
              importedSkills: existingComposition.data.imports,
            },
            replaceExisting: command.replaceExisting,
            startingSectionOrder: chapters.length,
            createId: () => crypto.randomUUID(),
          });

          const sourceMediaLessons = sourceVersion.sections.flatMap((section) => section.lessons)
            .filter((lesson) => lesson.mediaAssetId)
            .map((lesson) => ({ mediaAssetId: lesson.mediaAssetId!, lessonId: lesson.stableLessonKey.replace(/^lesson:/, '') }));
          const mediaIds = [...new Set(plan.sections.flatMap((section) => section.lessons.flatMap((lesson) => lesson.mediaAssetId ? [lesson.mediaAssetId] : [])))];
          const mediaReadiness = await fetchInternalMediaReadiness(mediaIds, traceId);
          for (const mediaAssetId of mediaIds) {
            const media = mediaReadiness.get(mediaAssetId);
            const sourceBinding = sourceMediaLessons.find((item) => item.mediaAssetId === mediaAssetId);
            if (!media || !sourceBinding || media.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(media.status)
              || media.accessClass !== 'COURSE_CONTENT' || media.courseId !== command.sourceSkillId
              || media.lessonId !== sourceBinding.lessonId || media.uploaderId !== locked.course.instructorId) {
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
            nextComposition = nextComposition.filter((entry) => entry.sourceSkillId !== command.sourceSkillId);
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

          for (const [sectionIndex, sourceSection] of sourceVersion.sections.entries()) {
            const targetSection = plan.sections[sectionIndex];
            for (const [lessonIndex, sourceLesson] of sourceSection.lessons.entries()) {
              const sourceTranscripts = await tx.lessonTranscript.findMany({
                where: {
                  lessonVersionId: sourceLesson.id,
                  contentKind: 'VERBATIM_TRANSCRIPT',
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
              sourceSkillId: command.sourceSkillId,
              sourceVersionId: command.sourceVersionId,
              importedLessonCount: insertedSections.reduce((sum, section) => sum + section.lessons.length, 0),
              sections: insertedSections,
            },
            fromState: { revision: locked.currentRevision },
            toState: { revision: locked.nextRevision, sourceSkillId: command.sourceSkillId, sourceVersionId: command.sourceVersionId },
          };
        },
      );

      return res.status(200).json({
        success: true, code: 200, message: 'Skill snapshot added to Course draft', data: result, trace_id: traceId,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId });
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
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId });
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
          success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId,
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
          success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId,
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
      const course = await this.prisma.course.findUnique({ where: { id: req.params.id } });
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

      if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Khong co quyen - khong phai khoa hoc cua ban',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }
      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const creatorMaySelfPublish = userRole.toUpperCase() === 'CREATOR'
        && ['COURSE', 'SKILL', 'CONTENT'].includes(course.creatorResourceKind);

      if (creatorMaySelfPublish) {
        if (!payload.promise || !payload.expectedSourceFingerprint) {
          throw new BadRequestException('Run publish readiness and include its source fingerprint before publishing.');
        }

        const publishResult = await this.courseVersionService.publish(course.id, {
          requirePaidCreatorQa: course.creatorResourceKind === 'COURSE',
          promise: payload.promise,
          completionMode: payload.completionMode,
          requiredAssessmentKeys: payload.requiredAssessmentKeys,
          minPassScore: payload.minPassScore,
          outcomeMappings: payload.outcomeMappings,
          thumbnail: payload.thumbnail?.trim() || course.thumbnail || '',
          expectedSourceFingerprint: payload.expectedSourceFingerprint,
          traceId,
        });

        const publishedCourse = await this.prisma.course.findUnique({ where: { id: course.id } });
        if (!publishedCourse) throw new Error('Published course projection could not be reloaded');

        await invalidateCourseDiscoveryCaches({ includePriceRange: true, includeCategories: true });

        const response: ApiResponse<unknown> = {
          success: true,
          code: 200,
          message: 'Creator resource published successfully',
          data: {
            ...serializeCourse(publishedCourse),
            status: 'PUBLISHED',
            activeVersionId: (publishResult as any).id,
            activeVersionNumber: (publishResult as any).versionNumber,
            commandResult: publishResult,
          },
          trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      if (!payload.submissionId) {
        return res.status(403).json({
          success: false,
          code: 403,
          message:
            'Direct publication is available only to an eligible Creator publishing an owned Course or Skill; other resources require an approved review submission.',
          data: null,
          trace_id: traceId,
        });
      }

      const publishResult = await this.reviewService.publishApprovedSubmission(
        course.id,
        instructorId,
        userRole,
        {
          commandId: payload.commandId || crypto.randomUUID(),
          submissionId: payload.submissionId,
          expectedRevision: payload.expectedRevision,
          expectedDraftRevision: payload.expectedDraftRevision,
          expectedSourceFingerprint: payload.expectedSourceFingerprint,
        },
        traceId,
      );

      const publishedCourse = await this.prisma.course.findUnique({ where: { id: course.id } });
      if (!publishedCourse) throw new Error('Published course projection could not be reloaded');

      await invalidateCourseDiscoveryCaches({
        includePriceRange: true,
        includeCategories: true,
      });

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Course published successfully via approved review submission',
        data: {
          ...serializeCourse(publishedCourse),
          status: 'PUBLISHED',
          activeVersionId: (publishResult as any).publishedVersionId,
          activeVersionNumber: (publishResult as any).versionNumber,
          commandResult: publishResult,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.errors[0].message,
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
              course: { status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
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
          contentKind: 'VERBATIM_TRANSCRIPT',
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
          course: { status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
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
            contentKind: 'VERBATIM_TRANSCRIPT',
            status: 'READY',
            reviewStatus: 'APPROVED',
          },
          orderBy: { language: 'asc' },
          select: { language: true },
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
            contentKind: 'VERBATIM_TRANSCRIPT',
            status: 'READY',
            reviewStatus: 'APPROVED',
          },
          orderBy: [{ lessonVersionId: 'asc' }, { language: 'asc' }],
          select: { lessonVersionId: true, language: true },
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
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';
    try {
      const course = await this.prisma.course.findUnique({ where: { id: req.params.id } });
      if (!course) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404, message: 'Khong tim thay khoa hoc', data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }
      if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403, message: 'Khong co quyen - khong phai khoa hoc cua ban', data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }
      const blocked = await this.creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      if (course.status !== 'DRAFT') {
        const bad: ApiResponse<null> = {
          success: false, code: 409,
          message: 'Only never-published draft Courses can be deleted; use the lifecycle command to hide published content.',
          data: null, trace_id: traceId,
        };
        return res.status(409).json(bad);
      }

      const deletion = await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM courses WHERE id = ${req.params.id} FOR UPDATE`;
        if (locked.length !== 1) return 'NOT_FOUND' as const;

        const current = await tx.course.findUnique({
          where: { id: req.params.id },
          select: {
            id: true,
            instructorId: true,
            status: true,
            versions: { where: { publishedAt: { not: null } }, take: 1, select: { id: true } },
            enrollmentSignals: { take: 1, select: { id: true } },
            reviews: { take: 1, select: { id: true } },
            certificateTemplates: { take: 1, select: { id: true } },
            learningPathVersionItems: { take: 1, select: { id: true } },
            reviewSubmissions: { take: 1, select: { id: true } },
            workflowCommands: { take: 1, select: { id: true } },
          },
        });
        if (!current) return 'NOT_FOUND' as const;
        if (current.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') return 'FORBIDDEN' as const;
        if (current.status !== 'DRAFT'
          || (current.versions?.length ?? 0) > 0
          || (current.enrollmentSignals?.length ?? 0) > 0
          || (current.reviews?.length ?? 0) > 0
          || (current.certificateTemplates?.length ?? 0) > 0
          || (current.learningPathVersionItems?.length ?? 0) > 0
          || (current.reviewSubmissions?.length ?? 0) > 0
          || (current.workflowCommands?.length ?? 0) > 0) return 'RETAINED' as const;

        await tx.course.delete({ where: { id: req.params.id } });
        return 'DELETED' as const;
      });

      if (deletion === 'NOT_FOUND') {
        return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
      }
      if (deletion === 'FORBIDDEN') {
        return res.status(403).json({ success: false, code: 403, message: 'Course ownership changed; delete is forbidden', data: null, trace_id: traceId });
      }
      if (deletion === 'RETAINED') {
        return res.status(409).json({ success: false, code: 409, message: 'Course history or retained references prevent hard deletion', data: null, trace_id: traceId });
      }

      await invalidateCourseDiscoveryCaches();

      const response: ApiResponse<null> = {
        success: true, code: 200, message: 'Course deleted successfully', data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteCourse');
    }
  }
}
