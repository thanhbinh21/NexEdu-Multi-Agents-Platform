import crypto from 'node:crypto';
import { Controller, Get, Post, Put, Delete, Req, Res, UseGuards, HttpException } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/index.js';
import type { ApiResponse, CreatorContentSnapshot } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { withRetry } from '@lms/db-prisma';
import { cacheGet, cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';
import { fetchWithTimeout } from '../lib/http.js';
import { AuthGuard, internalHeaders, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { CoursePromiseSchema, CourseOutcomeMappingSchema, CreatorContentSnapshotSchema, hasUsableLessonContent } from './course-version.validator.js';
import { CourseVersionService } from './course-version.service.js';
import { checkCreatorMutationEligibility, fetchPublicCreators } from '../lib/auth-client.js';

// Schema tao khoa hoc
const createCourseSchema = z.object({
  title: z.string().min(3, 'Tieu de toi thieu 3 ky tu'),
  description: z.string().optional(),
  price: z.number().min(0, 'Gia phai >= 0').default(0),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'),
  categoryId: z.string().min(1, 'Category khong hop le').optional(),
  format: z.literal('SINGLE_VIDEO').optional(),
  idempotencyKey: z.string().uuid().optional(),
}).strict().superRefine((value, context) => {
  if (value.format === 'SINGLE_VIDEO' && !value.idempotencyKey) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['idempotencyKey'], message: 'Single-video creation requires an idempotency key' });
  }
  if (value.format !== 'SINGLE_VIDEO' && value.idempotencyKey) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['format'], message: 'Idempotency keys are only supported for explicit single-video creation' });
  }
});

// Schema cap nhat khoa hoc
const courseAuthoringDraftSchema = z.object({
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
  completionMode: z.enum(['CONTENT_ONLY', 'ASSESSED']).optional(),
  thumbnail: z.string().url().optional(),
  promise: CoursePromiseSchema,
  requiredAssessmentKeys: z.array(z.string().min(1)).default([]),
  minPassScore: z.number().min(0).max(100).optional(),
  outcomeMappings: z.array(CourseOutcomeMappingSchema).optional(),
  expectedSourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

type CoursePublishPreflightDto = {
  ready: boolean;
  blockers: Array<{ code: string; message: string }>;
  sourceFingerprint?: string;
  lessonCount?: number;
  assessmentCount?: number;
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

import { publicCourseCatalogWhere } from './public-course-visibility.js';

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseVersionService: CourseVersionService,
  ) {}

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

  private async computePublishGuard(courseId: string, thumbnail: string, price: number): Promise<PublishGuardState> {
    const [lessonCount, paidLessonCount, articleLessons] = await this.prisma.$transaction([
      this.prisma.lesson.count({ where: { chapter: { courseId } } }),
      this.prisma.lesson.count({ where: { chapter: { courseId }, isFree: false } }),
      this.prisma.lesson.findMany({
        where: {
          chapter: { courseId },
          OR: [{ videoUrl: null }, { videoUrl: '' }],
        },
        select: { title: true, content: true, sourceType: true, mediaAssetId: true },
      }),
    ]);

    const hasThumbnail = Boolean(thumbnail.trim());
    const hasAtLeastOneLesson = lessonCount > 0;
    const priceValidForPaidCourse = paidLessonCount === 0 || price > 0;

    return {
      hasThumbnail,
      hasAtLeastOneLesson,
      priceValidForPaidCourse,
      lessonCount,
      paidLessonCount,
      emptyArticleLessonTitles: articleLessons.filter((lesson) =>
        !(lesson.sourceType === 'UPLOAD' && lesson.mediaAssetId) && !hasUsableLessonContent(lesson.content),
      ).map((lesson) => lesson.title),
    };
  }

  private async validateCourseBeforePublish(courseId: string, thumbnail: string, price: number, traceId: string): Promise<ApiResponse<null> | null> {
    const guard = await this.computePublishGuard(courseId, thumbnail, price);

    if (!guard.hasThumbnail) {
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
                  id: true, title: true, slug: true, description: true,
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
          id: true, title: true, slug: true, status: true, price: true,
          thumbnail: true, enrollmentCount: true, totalLessons: true,
          totalDuration: true, level: true,
          updatedAt: true, createdAt: true,
          _count: { select: { chapters: true } },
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
          const { versions, ...summary } = course;
          const activeVersion = versions[0];
          return {
            ...serializeCourse(summary),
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
      const course = await this.prisma.course.findUnique({
        where: { id: courseId, instructorId },
        include: {
          _count: { select: { chapters: true } },
          versions: { where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1 },
        },
      });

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
  @Roles('instructor', 'admin')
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
  @Roles('instructor', 'admin')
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
  @Roles('instructor', 'admin')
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
  @Roles('instructor', 'admin')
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
  @Roles('instructor', 'admin')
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
  @Roles('instructor', 'admin')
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
  @Roles('instructor', 'admin')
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

      const guard = await this.computePublishGuard(course.id, course.thumbnail ?? '', Number(course.draftPrice ?? course.price));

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
  @Roles('instructor', 'admin')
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
      );
      if (basicValidationError) return respondWithBlocker('COURSE_CONTENT_NOT_READY', basicValidationError.message);

      const result = await this.courseVersionService.preflight(course.id, {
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
        data: { ...result, blockers: [] },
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
  @Roles('instructor', 'admin')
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
            orderBy: { order: 'asc' },
            include: {
              lessons: {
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
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async createCourse(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const blocked = await this.creatorMutationBlock(req, res, traceId);
    if (blocked) return blocked;
    try {
      const validated = createCourseSchema.parse(req.body);
      if (validated.format === 'SINGLE_VIDEO') {
        const idempotencyKey = validated.idempotencyKey!;
        const existing = await this.prisma.course.findUnique({ where: { id: idempotencyKey } });
        if (existing) {
          const authoringDraft = existing.authoringDraft as Record<string, any> | null;
          const isSameRequest = existing.instructorId === instructorId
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
          if (replay?.instructorId === instructorId && replay.title === validated.title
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
  @Roles('instructor', 'admin')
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

      if (expectedRevision !== undefined && course.draftRevision !== expectedRevision) {
        const conflict: ApiResponse<unknown> = {
          success: false,
          code: 409,
          message: 'Bản nháp đã được cập nhật ở nơi khác. Tải bản mới nhất trước khi lưu lại.',
          data: { ...serializeCourse(course), authoringDraft: course.authoringDraft ?? null },
          trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }

      const currentCreatorContent = (course.authoringDraft as Record<string, any> | null)?.creatorContent;
      if (validated.authoringDraft && currentCreatorContent
        && !validated.authoringDraft.creatorContent) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: 'Single-video format metadata must remain in every saved Creator draft.',
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const { price: requestedPrice, ...nonPriceChanges } = validatedChanges;
      const publicPriceChanged = course.status !== 'PUBLISHED'
        && requestedPrice !== undefined && Number(requestedPrice) !== Number(course.price);
      // A published offer stays live until the publisher commits a new immutable
      // version. Keep its pending price separately so failed publish can be retried.
      const courseChanges = {
        ...nonPriceChanges,
        ...(requestedPrice === undefined
          ? {}
          : course.status === 'PUBLISHED'
            ? { draftPrice: requestedPrice }
            : { price: requestedPrice }),
      };

      let slug = course.slug;
      if (validated.title && validated.title !== course.title) {
        slug = await this.generateUniqueSlug(validated.title, course.id);
      }

      let updated;
      if (expectedRevision !== undefined) {
        const changed = await this.prisma.course.updateMany({
          where: { id: req.params.id, draftRevision: expectedRevision },
          data: { ...courseChanges, slug, draftRevision: { increment: 1 } },
        });
        if (changed.count !== 1) {
          const latest = await this.prisma.course.findUnique({ where: { id: req.params.id } });
          const conflict: ApiResponse<unknown> = {
            success: false,
            code: 409,
            message: 'Bản nháp đã được cập nhật ở nơi khác. Tải bản mới nhất trước khi lưu lại.',
            data: latest ? { ...serializeCourse(latest), authoringDraft: latest.authoringDraft ?? null } : null,
            trace_id: traceId,
          };
          return res.status(409).json(conflict);
        }
        updated = await this.prisma.course.findUniqueOrThrow({ where: { id: req.params.id } });
      } else {
        updated = await this.prisma.course.update({
          where: { id: req.params.id },
          data: { ...courseChanges, slug, draftRevision: { increment: 1 } },
        });
      }

      const categoryChanged = courseChanges.categoryId !== undefined && courseChanges.categoryId !== course.categoryId;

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
      return handlePrismaError(err, res, traceId, 'updateCourse');
    }
  }


  /** POST /api/courses/:id/publish - Xuat ban khoa hoc (chi owner/admin) */
  @Post('api/courses/:id/publish')
  @Roles('instructor', 'admin')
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

      // Creator accounts may prepare drafts before their first application is
      // approved, but every publish command must enforce the same eligibility
      // boundary as the generic course update path. Admin remains the
      // operational bypass for moderation/recovery workflows.


      const nextThumbnail = payload.thumbnail?.trim() || course.thumbnail || '';
      const nextPrice = Number(course.draftPrice ?? course.price);
      const publishValidationError = await this.validateCourseBeforePublish(course.id, nextThumbnail, nextPrice, traceId);
      if (publishValidationError) {
        return res.status(publishValidationError.code).json(publishValidationError);
      }

      const publishedVersion = await this.courseVersionService.publish(course.id, {
        promise: payload.promise,
        completionMode: payload.completionMode,
        requiredAssessmentKeys: payload.requiredAssessmentKeys,
        minPassScore: payload.minPassScore,
        outcomeMappings: payload.outcomeMappings,
        thumbnail: nextThumbnail,
        traceId,
        expectedSourceFingerprint: payload.expectedSourceFingerprint,
      });
      const publishedCourse = await this.prisma.course.findUnique({ where: { id: course.id } });
      if (!publishedCourse) throw new Error('Published course projection could not be reloaded');

      await invalidateCourseDiscoveryCaches({
        includePriceRange: true,
        includeCategories: true,
      });

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Course published successfully',
        data: {
          ...serializeCourse(publishedCourse),
          status: 'PUBLISHED',
          activeVersionId: publishedVersion.id,
          activeVersionNumber: publishedVersion.versionNumber,
          courseVersion: {
            ...publishedVersion,
            price: Number(publishedVersion.price),
          },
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

  /** DELETE /api/courses/:id - Xoa khoa hoc (chi DRAFT, admin duoc phep) */
  @Delete('api/courses/:id')
  @Roles('instructor', 'admin')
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
          },
        });
        if (!current) return 'NOT_FOUND' as const;
        if (current.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') return 'FORBIDDEN' as const;
        if (current.status !== 'DRAFT'
          || current.versions.length > 0
          || current.enrollmentSignals.length > 0
          || current.reviews.length > 0
          || current.certificateTemplates.length > 0
          || current.learningPathVersionItems.length > 0) return 'RETAINED' as const;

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
