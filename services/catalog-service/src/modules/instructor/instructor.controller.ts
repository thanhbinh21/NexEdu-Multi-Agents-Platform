import crypto from 'node:crypto';
import { Controller, Get, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../../common/http.js';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/index.js';
import type { ApiResponse, PublicCreatorContributionSummary } from '@lms/types';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../lib/prisma-errors.js';
import { checkCreatorMutationEligibility, fetchInternalInstructors, fetchInternalUsersBatch, fetchPublicCreators } from '../../infrastructure/clients/auth-client.js';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { publicCourseCatalogWhere } from '../../course/public-course-visibility.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { isDevelopmentOnlyGoalPack } from '../legacy-compat/goal-pack/goal-pack-visibility.js';
import { parseCreatorContributionMetadata } from '../legacy-compat/goal-pack/contribution-metadata.js';
import { validatedPublicContributionEditorialReview } from '../legacy-compat/goal-pack/contribution-review.js';

const listInstructorsQuerySchema = z.object({
  q: z.string().trim().optional(),
  sortBy: z.enum(['name', 'courses', 'rating', 'newest']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const listCoursesQuerySchema = z.object({
  q: z.string().trim().optional(),
  sortBy: z.enum(['newest', 'popular', 'rating', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
});

const httpUrlSchema = z.string().url().refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'URL must use http or https');

const socialLinksSchema = z.object({
  website: httpUrlSchema.optional().or(z.literal('')),
  facebook: httpUrlSchema.optional().or(z.literal('')),
  youtube: httpUrlSchema.optional().or(z.literal('')),
  twitter: httpUrlSchema.optional().or(z.literal('')),
  linkedin: httpUrlSchema.optional().or(z.literal('')),
});

const instructorProfileSchema = z.object({
  displayName: z.string().trim().min(2, 'Ten hien thi toi thieu 2 ky tu').max(80, 'Ten hien thi toi da 80 ky tu'),
  headline: z.string().trim().max(160, 'Headline toi da 160 ky tu').optional().or(z.literal('')),
  bio: z.string().trim().max(3000, 'Gioi thieu toi da 3000 ky tu').optional().or(z.literal('')),
  avatar: httpUrlSchema.optional().or(z.literal('')),
  slug: z.string().trim().max(100, 'Slug toi da 100 ky tu').optional().or(z.literal('')),
  socialLinks: socialLinksSchema.optional(),
});

const COURSE_SORT_MAP: Record<string, Prisma.CourseOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  popular: { enrollmentCount: 'desc' },
  rating: { averageRating: 'desc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
};

function normalizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizeSocialLinks(input?: z.infer<typeof socialLinksSchema>) {
  const links = input || {};
  const cleaned: Record<string, string> = {};

  for (const [key, value] of Object.entries(links)) {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (trimmed) {
      cleaned[key] = trimmed;
    }
  }

  return cleaned;
}

function mapCourseSummary(course: {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  thumbnail: string | null;
  price: Prisma.Decimal;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  averageRating: number;
  ratingCount: number;
  enrollmentCount: number;
  createdAt: Date;
}) {
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: course.description,
    thumbnail: course.thumbnail,
    price: Number(course.price),
    level: course.level,
    averageRating: course.averageRating,
    ratingCount: course.ratingCount,
    enrollmentCount: course.enrollmentCount,
    createdAt: course.createdAt,
  };
}

@Controller('api/instructors')
export class InstructorController {
  constructor(private readonly prisma: PrismaService) {}

  private async generateUniqueInstructorSlug(baseSlug: string, excludeId?: string): Promise<string> {
    const base = normalizeSlug(baseSlug);
    if (!base) return base;

    const existing = await this.prisma.instructorProfile.findMany({
      where: {
        slug: { startsWith: base },
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { slug: true },
    });

    const slugSet = new Set(existing.map((item) => item.slug));
    if (!slugSet.has(base)) {
      return base;
    }

    let counter = 1;
    while (slugSet.has(`${base}-${counter}`)) {
      counter += 1;
    }

    return `${base}-${counter}`;
  }

  private async ensureInstructorProfile(instructorId: string) {
    const existing = await this.prisma.instructorProfile.findUnique({ where: { instructorId } });
    if (existing) return existing;

    const nameMap = await fetchInternalUsersBatch([instructorId]);
    const info = nameMap[instructorId];
    const displayName = info?.name || info?.username || `Giảng viên #${instructorId.slice(0, 8)}`;
    const fallbackSlug = `giang-vien-${instructorId.slice(0, 8)}`;
    const baseSlug = normalizeSlug(displayName) || fallbackSlug;
    const slug = baseSlug ? await this.generateUniqueInstructorSlug(baseSlug) : fallbackSlug;

    return this.prisma.instructorProfile.create({
      data: {
        instructorId,
        displayName,
        slug,
        socialLinks: {},
      },
    });
  }

  /**
   * GET /api/instructors/profile
   * Lay ho so cua giang vien hien tai
   */
  @Get('profile')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async getMyInstructorProfile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = req.user?.userId || '';

    try {
      const profile = await this.ensureInstructorProfile(userId);
      const userMap = await fetchInternalUsersBatch([userId], traceId);
      const user = userMap[userId];
      const effectiveAvatar = user?.avatar || (user && !user.avatarCustomized ? profile.avatar : null);

      const response: ApiResponse<typeof profile & { effectiveAvatar: string | null }> = {
        success: true,
        code: 200,
        message: 'Ho so giang vien',
        data: { ...profile, effectiveAvatar },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMyInstructorProfile');
    }
  }

  /**
   * PUT /api/instructors/profile
   * Cap nhat ho so giang vien
   */
  @Put('profile')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async updateMyInstructorProfile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = req.user?.userId || String(req.headers['x-user-id'] || '');
    const userRole = req.user?.userRole || String(req.headers['x-user-role'] || '');

    const parsedBody = instructorProfileSchema.safeParse(req.body);
    if (!parsedBody.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsedBody.error.issues[0]?.message || 'Du lieu khong hop le',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    const eligibility = await checkCreatorMutationEligibility(userId, userRole, traceId);
    if (!eligibility.allowed) {
      const response: ApiResponse<null> = {
        success: false,
        code: eligibility.statusCode,
        message: eligibility.message,
        data: null,
        trace_id: traceId,
      };
      return res.status(eligibility.statusCode).json(response);
    }

    try {
      const data = parsedBody.data;
      const existing = await this.prisma.instructorProfile.findUnique({ where: { instructorId: userId } });

      const requestedSlug = data.slug?.trim() || '';
      const normalizedSlug = requestedSlug ? normalizeSlug(requestedSlug) : '';

      let finalSlug = existing?.slug || '';
      if (normalizedSlug) {
        if (!existing || normalizedSlug !== existing.slug) {
          const conflict = await this.prisma.instructorProfile.findUnique({ where: { slug: normalizedSlug } });
          if (conflict) {
            const response: ApiResponse<null> = {
              success: false,
              code: 409,
              message: 'Slug da ton tai',
              data: null,
              trace_id: traceId,
            };
            return res.status(409).json(response);
          }
          finalSlug = normalizedSlug;
        }
      } else if (!existing) {
        const baseSlug = normalizeSlug(data.displayName) || `giang-vien-${userId.slice(0, 8)}`;
        finalSlug = await this.generateUniqueInstructorSlug(baseSlug);
      }

      const profile = await this.prisma.instructorProfile.upsert({
        where: { instructorId: userId },
        update: {
          displayName: data.displayName.trim(),
          headline: data.headline?.trim() || null,
          bio: data.bio?.trim() || null,
          ...(data.avatar !== undefined ? { avatar: data.avatar.trim() || null } : {}),
          slug: finalSlug || existing?.slug || `giang-vien-${userId.slice(0, 8)}`,
          socialLinks: sanitizeSocialLinks(data.socialLinks),
        },
        create: {
          instructorId: userId,
          displayName: data.displayName.trim(),
          headline: data.headline?.trim() || null,
          bio: data.bio?.trim() || null,
          avatar: data.avatar?.trim() || null,
          slug: finalSlug || `giang-vien-${userId.slice(0, 8)}`,
          socialLinks: sanitizeSocialLinks(data.socialLinks),
        },
      });

      const response: ApiResponse<typeof profile> = {
        success: true,
        code: 200,
        message: 'Cap nhat ho so thanh cong',
        data: profile,
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'updateMyInstructorProfile');
    }
  }

  /**
   * GET /api/instructors
   * Danh sach giang vien cong khai
   */
  @Get()
  async listInstructors(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    const parsedQuery = listInstructorsQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsedQuery.error.issues[0]?.message || 'Query khong hop le',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const { q, sortBy, page, limit } = parsedQuery.data;

      const projection = await fetchPublicCreators(traceId);
      if (!projection.available) return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hồ sơ người sáng tạo.', data: null, trace_id: traceId });
      const publicIds = new Set(projection.creatorIds);
      const instructors = (await fetchInternalInstructors(traceId)).filter(instructor => publicIds.has(instructor.id));
      const sourceInstructorIds = instructors.map((instructor) => instructor.id);
      const existingProfiles = sourceInstructorIds.length > 0
        ? await this.prisma.instructorProfile.findMany({
            where: { instructorId: { in: sourceInstructorIds } },
            select: {
              id: true,
              instructorId: true,
              slug: true,
              displayName: true,
              headline: true,
              bio: true,
              avatar: true,
              socialLinks: true,
              createdAt: true,
              updatedAt: true,
            },
          })
        : [];

      const profileMap = new Map(existingProfiles.map((profile) => [profile.instructorId, profile]));
      const missingInstructorIds = sourceInstructorIds.filter((id) => !profileMap.has(id));

      if (missingInstructorIds.length > 0) {
        void Promise.allSettled(missingInstructorIds.map((id) => this.ensureInstructorProfile(id)));
      }

      const profiles = instructors.map((instructor) => {
        const existingProfile = profileMap.get(instructor.id);
        if (existingProfile) {
          return { ...existingProfile, creatorCredibility: instructor.creatorCredibility ?? null };
        }

        const displayName = instructor.name || instructor.username || `Giảng viên #${instructor.id.slice(0, 8)}`;
        const slug = normalizeSlug(displayName) || `giang-vien-${instructor.id.slice(0, 8)}`;

        return {
          id: `fallback-${instructor.id}`,
          instructorId: instructor.id,
          slug,
          displayName,
          headline: null,
          bio: null,
          avatar: null,
          socialLinks: {},
          createdAt: new Date(),
          updatedAt: new Date(),
          creatorCredibility: instructor.creatorCredibility ?? null,
        };
      });

      const filteredProfiles = q
        ? profiles.filter((profile) =>
            [profile.displayName, profile.headline || ''].some((value) =>
              value.toLowerCase().includes(q.toLowerCase()),
            ),
          )
        : profiles;

      const instructorIds = filteredProfiles.map((profile) => profile.instructorId);
      const courseStats = instructorIds.length > 0
        ? await this.prisma.course.groupBy({
            by: ['instructorId'],
            where: { instructorId: { in: instructorIds }, status: 'PUBLISHED', ...publicCourseCatalogWhere() },
            _count: { _all: true },
            _avg: { averageRating: true },
          })
        : [];

      const statsMap = new Map(
        courseStats.map((stat) => [
          stat.instructorId,
          {
            courseCount: stat._count._all,
            averageRating: stat._avg.averageRating ?? 0,
          },
        ]),
      );

      const items = filteredProfiles.map((profile) => {
        const stats = statsMap.get(profile.instructorId) || { courseCount: 0, averageRating: 0 };
        return {
          ...profile,
          courseCount: stats.courseCount,
          averageRating: Number(stats.averageRating.toFixed(2)),
        };
      });

      items.sort((a, b) => {
        if (sortBy === 'courses') {
          return b.courseCount - a.courseCount;
        }
        if (sortBy === 'rating') {
          return b.averageRating - a.averageRating;
        }
        if (sortBy === 'newest') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        return a.displayName.localeCompare(b.displayName);
      });

      const total = items.length;
      const start = (page - 1) * limit;
      const paged = items.slice(start, start + limit);

      const response: ApiResponse<{
        items: typeof paged;
        total: number;
        page: number;
        limit: number;
      }> = {
        success: true,
        code: 200,
        message: 'Danh sach giang vien',
        data: { items: paged, total, page, limit },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listInstructors');
    }
  }

  /**
   * GET /api/instructors/:slug/courses
   * Danh sach khoa hoc cong khai cua giang vien
   */
  @Get(':slug/courses')
  async listInstructorCoursesBySlug(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const slug = (req.params.slug || '').trim().toLowerCase();

    if (!slug) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Slug khong hop le',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    const parsedQuery = listCoursesQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsedQuery.error.issues[0]?.message || 'Query khong hop le',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const profile = await this.prisma.instructorProfile.findUnique({
        where: { slug },
        select: { instructorId: true },
      });

      if (!profile) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Khong tim thay giang vien',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const { q, sortBy, page, limit, level, minPrice, maxPrice } = parsedQuery.data;
      const projection = await fetchPublicCreators(traceId);
      if (!projection.available) return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hồ sơ người sáng tạo.', data: null, trace_id: traceId });
      if (!projection.creatorIds.includes(profile.instructorId)) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy hồ sơ công khai.', data: null, trace_id: traceId });
      const where: Prisma.CourseWhereInput = {
        instructorId: profile.instructorId,
        status: 'PUBLISHED',
        ...publicCourseCatalogWhere(),
      };

      if (q) {
        where.OR = [
          { title: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ];
      }
      if (level) {
        where.level = level;
      }
      if (minPrice !== undefined || maxPrice !== undefined) {
        where.price = {
          ...(minPrice !== undefined ? { gte: minPrice } : {}),
          ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
        };
      }

      const [total, courses] = await this.prisma.$transaction([
        this.prisma.course.count({ where }),
        this.prisma.course.findMany({
          where,
          orderBy: COURSE_SORT_MAP[sortBy],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            thumbnail: true,
            price: true,
            level: true,
            averageRating: true,
            ratingCount: true,
            enrollmentCount: true,
            createdAt: true,
          },
        }),
      ]);

      const response: ApiResponse<{
        items: Array<ReturnType<typeof mapCourseSummary>>;
        total: number;
        page: number;
        limit: number;
      }> = {
        success: true,
        code: 200,
        message: 'Danh sach khoa hoc giang vien',
        data: {
          items: courses.map(mapCourseSummary),
          total,
          page,
          limit,
        },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listInstructorCoursesBySlug');
    }
  }

  /**
   * GET /api/instructors/:slug
   * Ho so giang vien cong khai
   */
  @Get(':slug')
  async getInstructorBySlug(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const slug = (req.params.slug || '').trim().toLowerCase();

    if (!slug) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Slug khong hop le',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const profile = await this.prisma.instructorProfile.findUnique({
        where: { slug },
        select: {
          id: true,
          instructorId: true,
          slug: true,
          displayName: true,
          headline: true,
          bio: true,
          avatar: true,
          socialLinks: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!profile) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Khong tim thay giang vien',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const projection = await fetchPublicCreators(traceId);
      if (!projection.available) return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hồ sơ người sáng tạo.', data: null, trace_id: traceId });
      if (!projection.creatorIds.includes(profile.instructorId)) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy hồ sơ công khai.', data: null, trace_id: traceId });
      const [creator, accountUsers] = await Promise.all([
        fetchInternalInstructors(traceId).then((items) => items.find((item) => item.id === profile.instructorId)),
        fetchInternalUsersBatch([profile.instructorId], traceId),
      ]);
      const account = accountUsers[profile.instructorId];
      const accountAvatar = account?.avatar || (account && !account.avatarCustomized ? profile.avatar : null);
      const enrichedProfile = { ...profile, avatar: accountAvatar, creatorCredibility: creator?.creatorCredibility ?? null };

      const [courseStats, courses] = await this.prisma.$transaction([
        this.prisma.course.aggregate({
          where: { instructorId: profile.instructorId, status: 'PUBLISHED', ...publicCourseCatalogWhere() },
          _avg: { averageRating: true },
          _count: { id: true },
        }),
        this.prisma.course.findMany({
          where: { instructorId: profile.instructorId, status: 'PUBLISHED', ...publicCourseCatalogWhere() },
          orderBy: { createdAt: 'desc' },
          take: 6,
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            thumbnail: true,
            price: true,
            level: true,
            averageRating: true,
            ratingCount: true,
            enrollmentCount: true,
            createdAt: true,
          },
        }),
      ]);
      const contributions: PublicCreatorContributionSummary[] = (await this.prisma.goalLearningPackVersion.findMany({
        where: {
          status: 'PUBLISHED',
          pack: { ownerId: profile.instructorId, isFoundation: false },
          units: { none: { courseId: { not: null } } },
        },
        orderBy: [{ publishedAt: 'desc' }, { version: 'desc' }],
        select: {
          id: true,
          version: true,
          goalId: true,
          title: true,
          description: true,
          targetClaims: true,
          requirements: true,
          prerequisites: true,
          sourceReferences: true,
          publishedAt: true,
          contributionMetadata: true,
          internalReview: true,
          pack: { select: { key: true } },
          units: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              key: true,
              title: true,
              order: true,
              conceptKey: true,
              summary: true,
              mentalModel: true,
              examples: true,
              counterexamples: true,
              misconceptions: true,
              tradeoffs: true,
              verificationCues: true,
              prerequisiteKeys: true,
              assessmentBlueprint: true,
              workedExample: true,
              practiceItems: true,
              sourceReferences: true,
              freshnessAt: true,
              estimatedMinutes: true,
              courseId: true,
              courseVersionId: true,
              lessonVersionId: true,
            },
          },
        },
      }))
        .filter((version) => !isDevelopmentOnlyGoalPack(version))
        .map((version) => ({
          versionId: version.id,
          key: version.pack.key,
          title: version.title,
          version: version.version,
          publishedAt: version.publishedAt?.toISOString() ?? null,
          metadata: parseCreatorContributionMetadata(version.contributionMetadata),
          review: validatedPublicContributionEditorialReview(version),
        }));

      const response: ApiResponse<{
        profile: typeof enrichedProfile;
        courseCount: number;
        averageRating: number;
        courses: Array<ReturnType<typeof mapCourseSummary>>;
        contributions: PublicCreatorContributionSummary[];
      }> = {
        success: true,
        code: 200,
        message: 'Ho so giang vien',
        data: {
          profile: enrichedProfile,
          courseCount: courseStats._count.id,
          averageRating: Number((courseStats._avg.averageRating ?? 0).toFixed(2)),
          courses: courses.map(mapCourseSummary),
          contributions,
        },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getInstructorBySlug');
    }
  }
}
