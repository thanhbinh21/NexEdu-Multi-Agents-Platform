import crypto from 'node:crypto';
import { Controller, Get, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../../common/http.js';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/index.js';
import type { ApiResponse } from '@lms/types';
import { parseCreatorContentDocument } from '@lms/types';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../lib/prisma-errors.js';
import { checkCreatorMutationEligibility, fetchInternalInstructors, fetchInternalUsersBatch, fetchPublicCreators, resolveCreatorAvatar, type InternalInstructorUser } from '../../infrastructure/clients/auth-client.js';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { publicCourseCatalogWhere } from '../../course/public-course-visibility.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';

const listInstructorsQuerySchema = z.object({
  q: z.string().trim().max(160).optional(),
  sortBy: z.enum(['name', 'courses', 'rating', 'newest']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  expertise: z.string().trim().min(1).max(3000).optional(),
  verified: z.enum(['true']).optional(),
  hasPaths: z.enum(['true']).optional(),
});

const listCoursesQuerySchema = z.object({
  q: z.string().trim().optional(),
  sortBy: z.enum(['newest', 'popular', 'rating', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  creatorResourceKind: z.enum(['COURSE', 'CONTENT', 'SKILL']).optional(),
});

const httpUrlSchema = z.string().url().refine((value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}, 'URL must use http or https');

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
  creatorResourceKind?: string;
  versions?: Array<{ creatorContentDocument: unknown }>;
}) {
  let contentPresentation: { contentFormat?: 'VIDEO' | 'ARTICLE'; contentHasPdf?: boolean } = {};
  if (course.creatorResourceKind === 'CONTENT' && course.versions?.[0]) {
    try {
      const document = parseCreatorContentDocument(course.versions[0].creatorContentDocument);
      contentPresentation = {
        contentFormat: document.lesson.format,
        contentHasPdf: Boolean(document.attachments.length || (document.lesson.format === 'ARTICLE' && document.lesson.source.kind === 'PDF')),
      };
    } catch { /* Invalid published presentation metadata remains omitted. */ }
  }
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
    ...(course.creatorResourceKind ? { creatorResourceKind: course.creatorResourceKind } : {}),
    ...contentPresentation,
  };
}

export function publicCreatorProfileSearchWhere(q: string, expertiseIds: string[]): Prisma.InstructorProfileWhereInput {
  return q ? { OR: [
    { displayName: { contains: q, mode: 'insensitive' } },
    { headline: { contains: q, mode: 'insensitive' } },
    { bio: { contains: q, mode: 'insensitive' } },
    ...(expertiseIds.length ? [{ instructorId: { in: expertiseIds } }] : []),
  ] } : {};
}

type CreatorDirectoryCandidate = {
  id: string;
  creatorCredibility?: Pick<NonNullable<InternalInstructorUser['creatorCredibility']>, 'status' | 'expertise' | 'specialization'> | null;
};

function hasVerifiedCreatorCredibility(candidate: CreatorDirectoryCandidate): boolean {
  return candidate.creatorCredibility !== null && candidate.creatorCredibility !== undefined
    && ['REVIEWED', 'APPROVED'].includes(candidate.creatorCredibility.status);
}

function verifiedExpertiseValues(candidate: CreatorDirectoryCandidate): string[] {
  if (!hasVerifiedCreatorCredibility(candidate)) return [];
  const values = [candidate.creatorCredibility!.expertise, candidate.creatorCredibility!.specialization]
    .flatMap((value) => typeof value === 'string' ? [value.trim()] : [])
    .filter(Boolean);
  return [...new Map(values.map((value) => [value.toLocaleLowerCase(), value])).values()];
}

export function filterCreatorDirectoryIds(
  candidates: CreatorDirectoryCandidate[],
  filters: { expertise?: string; verified?: boolean } = {},
): string[] {
  const normalizedExpertise = filters.expertise?.trim().toLocaleLowerCase();
  return candidates.filter((candidate) => {
    const verified = hasVerifiedCreatorCredibility(candidate);
    if (filters.verified && !verified) return false;
    if (!normalizedExpertise) return true;
    return verified && verifiedExpertiseValues(candidate)
      .some((value) => value.toLocaleLowerCase() === normalizedExpertise);
  }).map((candidate) => candidate.id);
}

export function buildCreatorDirectoryFacets(
  candidates: CreatorDirectoryCandidate[],
  matchedCreatorIds: string[],
  hasPaths: number,
) {
  const candidatesById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const expertiseCounts = new Map<string, { value: string; count: number }>();
  let verified = 0;
  for (const creatorId of new Set(matchedCreatorIds)) {
    const candidate = candidatesById.get(creatorId);
    if (!candidate || !hasVerifiedCreatorCredibility(candidate)) continue;
    verified += 1;
    for (const value of verifiedExpertiseValues(candidate)) {
      const key = value.toLocaleLowerCase();
      const existing = expertiseCounts.get(key);
      if (existing) existing.count += 1;
      else expertiseCounts.set(key, { value, count: 1 });
    }
  }
  const expertise = [...expertiseCounts.values()].sort((left, right) =>
    left.value.localeCompare(right.value, undefined, { sensitivity: 'base' }) || left.value.localeCompare(right.value));
  return { expertise, verified, hasPaths };
}

export function creatorDirectoryFilterSql(q: string, ids: string[], expertiseIds: string[], hasPaths = false) {
  if (!ids.length) return Prisma.sql`FALSE`;
  const eligibleIds = Prisma.join(ids);
  const expertiseMatch = expertiseIds.length
    ? Prisma.sql` OR instructor_id IN (${Prisma.join(expertiseIds)})`
    : Prisma.empty;
  const pathFilter = hasPaths ? Prisma.sql` AND EXISTS (
    SELECT 1 FROM creator_learning_paths paths
    WHERE paths.creator_id = instructor_profiles.instructor_id
      AND paths.published_at IS NOT NULL AND paths.archived_at IS NULL
      AND paths.moderation_status = 'VISIBLE'
      AND paths.public_snapshot->>'schemaVersion' = '2'
  )` : Prisma.empty;
  if (!q) return Prisma.sql`instructor_id IN (${eligibleIds}) ${pathFilter}`;
  const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  return Prisma.sql`instructor_id IN (${eligibleIds}) AND (
    display_name ILIKE ${pattern} ESCAPE E'\\\\'
    OR headline ILIKE ${pattern} ESCAPE E'\\\\'
    OR bio ILIKE ${pattern} ESCAPE E'\\\\'
    ${expertiseMatch}
  ) ${pathFilter}`;
}

function unwrapSettled<T>(result: PromiseSettledResult<T>): T {
  if (result.status === 'rejected') throw result.reason;
  return result.value;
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
      const effectiveAvatar = resolveCreatorAvatar(user, profile.avatar);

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
      const { q, sortBy, page, limit, expertise, verified, hasPaths } = parsedQuery.data;

      const [projResult, instrResult] = await Promise.allSettled([
        fetchPublicCreators(traceId),
        fetchInternalInstructors(traceId),
      ]);
      const projection = unwrapSettled(projResult);
      if (!projection.available) return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hồ sơ người sáng tạo.', data: null, trace_id: traceId });
      const publicIds = new Set(projection.creatorIds);
      const instructors = unwrapSettled(instrResult).filter(instructor => publicIds.has(instructor.id));
      const sourceInstructorIds = instructors.map((instructor) => instructor.id);
      const expertiseMatches = q ? instructors
        .filter(({ creatorCredibility }) => creatorCredibility
          && ['REVIEWED', 'APPROVED'].includes(creatorCredibility.status)
          && [creatorCredibility.expertise, creatorCredibility.specialization]
            .some((value) => typeof value === 'string' && value.toLocaleLowerCase().includes(q.toLocaleLowerCase())))
        .map(({ id }) => id) : [];
      if (!sourceInstructorIds.length) {
        const response: ApiResponse<{
          items: unknown[];
          total: number;
          page: number;
          limit: number;
          facets: { expertise: Array<{ value: string; count: number }>; verified: number; hasPaths: number };
        }> = {
          success: true, code: 200, message: 'Danh sach giang vien',
          data: { items: [], total: 0, page, limit, facets: { expertise: [], verified: 0, hasPaths: 0 } }, trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      const activeInstructorIds = filterCreatorDirectoryIds(instructors, {
        expertise,
        verified: verified === 'true',
      });
      const activeInstructors = new Set(activeInstructorIds);
      const activeExpertiseMatches = expertiseMatches.filter((id) => activeInstructors.has(id));
      const profileFilter = creatorDirectoryFilterSql(q ?? '', activeInstructorIds, activeExpertiseMatches, hasPaths === 'true');
      const facetProfileFilter = creatorDirectoryFilterSql(q ?? '', sourceInstructorIds, expertiseMatches);
      const orderBy = sortBy === 'courses'
        ? Prisma.sql`course_count DESC, profile.instructor_id ASC`
        : sortBy === 'rating'
          ? Prisma.sql`average_rating DESC, profile.instructor_id ASC`
          : sortBy === 'newest'
            ? Prisma.sql`profile.created_at DESC, profile.instructor_id ASC`
            : Prisma.sql`profile.display_name ASC, profile.instructor_id ASC`;
      const offset = (page - 1) * limit;
      const [countRows, directoryRows] = await Promise.all([
        this.prisma.$queryRaw<Array<{ total: bigint; facet_instructor_ids: string[]; facet_has_paths: bigint }>>(Prisma.sql`
          WITH facet_profile AS (
            SELECT instructor_id
            FROM instructor_profiles
            WHERE ${facetProfileFilter}
          ), filtered_profile AS (
            SELECT instructor_id
            FROM instructor_profiles
            WHERE ${profileFilter}
          )
          SELECT
            (SELECT COUNT(*)::bigint FROM filtered_profile) AS total,
            ARRAY(SELECT instructor_id::text FROM facet_profile) AS facet_instructor_ids,
            (SELECT COUNT(*)::bigint
             FROM facet_profile AS matched_profile
             WHERE EXISTS (
               SELECT 1 FROM creator_learning_paths paths
               WHERE paths.creator_id = matched_profile.instructor_id
                 AND paths.published_at IS NOT NULL AND paths.archived_at IS NULL
                 AND paths.moderation_status = 'VISIBLE'
                 AND paths.public_snapshot->>'schemaVersion' = '2'
             )) AS facet_has_paths
        `),
        this.prisma.$queryRaw<Array<{
          id: string; instructor_id: string; slug: string; display_name: string;
          headline: string | null; bio: string | null; avatar: string | null;
          social_links: unknown; created_at: Date; updated_at: Date;
          course_count: bigint; content_count: bigint; path_count: bigint;
          average_rating: number; review_count: bigint;
        }>>(Prisma.sql`
          WITH profile AS (
            SELECT id, instructor_id, slug, display_name, headline, bio, avatar, social_links, created_at, updated_at
            FROM instructor_profiles
            WHERE ${profileFilter}
          ), course_stats AS (
            SELECT instructor_id,
              COUNT(*)::bigint AS course_count,
              COUNT(*) FILTER (WHERE creator_resource_kind = 'CONTENT')::bigint AS content_count,
              COALESCE(SUM(rating_count), 0)::bigint AS review_count,
              CASE WHEN SUM(rating_count) > 0
                THEN SUM(average_rating * rating_count) / SUM(rating_count)
                ELSE 0
              END AS average_rating
            FROM courses
            WHERE instructor_id IN (${Prisma.join(sourceInstructorIds)})
              AND creator_resource_kind = 'COURSE'
              AND status = 'PUBLISHED' AND discovery_status = 'VISIBLE'
              AND serving_status = 'AVAILABLE' AND sale_status = 'OPEN'
              AND slug NOT LIKE 'p2-published-price-acceptance-%'
              AND slug NOT LIKE 'm3-media-delivery-acceptance-%'
              AND slug <> 'foundation-runtime-publish-verification'
            GROUP BY instructor_id
          ), path_stats AS (
            SELECT creator_id, COUNT(*)::bigint AS path_count
            FROM creator_learning_paths
            WHERE creator_id IN (${Prisma.join(sourceInstructorIds)})
              AND published_at IS NOT NULL AND archived_at IS NULL
              AND moderation_status = 'VISIBLE'
              AND public_snapshot->>'schemaVersion' = '2'
            GROUP BY creator_id
          )
          SELECT profile.*, COALESCE(course_stats.course_count, 0)::bigint AS course_count,
            COALESCE(course_stats.content_count, 0)::bigint AS content_count,
            COALESCE(path_stats.path_count, 0)::bigint AS path_count,
            COALESCE(course_stats.average_rating, 0)::float8 AS average_rating,
            COALESCE(course_stats.review_count, 0)::bigint AS review_count
          FROM profile
          LEFT JOIN course_stats USING (instructor_id)
          LEFT JOIN path_stats ON path_stats.creator_id = profile.instructor_id
          ORDER BY ${orderBy}
          LIMIT ${limit} OFFSET ${offset}
        `),
      ]);

      const credibilityById = new Map(instructors.map((instructor) => [instructor.id, instructor.creatorCredibility ?? null]));
      const countRow = countRows[0];
      const total = Number(countRow?.total ?? 0n);
      const facets = buildCreatorDirectoryFacets(
        instructors,
        countRow?.facet_instructor_ids ?? [],
        Number(countRow?.facet_has_paths ?? 0n),
      );
      const paged = directoryRows.map((row) => ({
        id: row.id,
        instructorId: row.instructor_id,
        slug: row.slug,
        displayName: row.display_name,
        headline: row.headline,
        bio: row.bio,
        avatar: row.avatar,
        socialLinks: row.social_links,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        creatorCredibility: credibilityById.get(row.instructor_id) ?? null,
        courseCount: Number(row.course_count),
        contentCount: Number(row.content_count),
        pathCount: Number(row.path_count),
        averageRating: Number(Number(row.average_rating).toFixed(2)),
        reviewCount: Number(row.review_count),
      }));

      const response: ApiResponse<{
        items: typeof paged;
        total: number;
        page: number;
        limit: number;
        facets: typeof facets;
      }> = {
        success: true,
        code: 200,
        message: 'Danh sach giang vien',
        data: { items: paged, total, page, limit, facets },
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

      const { q, sortBy, page, limit, level, minPrice, maxPrice, creatorResourceKind } = parsedQuery.data;
      const projection = await fetchPublicCreators(traceId);
      if (!projection.available) return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hồ sơ người sáng tạo.', data: null, trace_id: traceId });
      if (!projection.creatorIds.includes(profile.instructorId)) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy hồ sơ công khai.', data: null, trace_id: traceId });
      const where: Prisma.CourseWhereInput = {
        instructorId: profile.instructorId,
        status: 'PUBLISHED',
        discoveryStatus: 'VISIBLE',
        servingStatus: 'AVAILABLE',
        saleStatus: 'OPEN',
        ...(creatorResourceKind ? { creatorResourceKind } : {}),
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
            creatorResourceKind: true,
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
            versions: { where: { status: 'PUBLISHED', creatorResourceKind: 'CONTENT' }, orderBy: { versionNumber: 'desc' }, take: 1, select: { creatorContentDocument: true } },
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

      const [projResult, instrResult, accountsResult] = await Promise.allSettled([
        fetchPublicCreators(traceId),
        fetchInternalInstructors(traceId),
        fetchInternalUsersBatch([profile.instructorId], traceId),
      ]);
      const projection = unwrapSettled(projResult);
      if (!projection.available) return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hồ sơ người sáng tạo.', data: null, trace_id: traceId });
      if (!projection.creatorIds.includes(profile.instructorId)) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy hồ sơ công khai.', data: null, trace_id: traceId });
      const creator = unwrapSettled(instrResult).find((item) => item.id === profile.instructorId);
      const accountUsers = unwrapSettled(accountsResult);
      const account = accountUsers[profile.instructorId];
      const accountAvatar = resolveCreatorAvatar(account, profile.avatar);
      const enrichedProfile = { ...profile, avatar: accountAvatar, creatorCredibility: creator?.creatorCredibility ?? null };

      const [courseStats, courses] = await this.prisma.$transaction([
        this.prisma.course.aggregate({
          where: { instructorId: profile.instructorId, status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN', ...publicCourseCatalogWhere() },
          _avg: { averageRating: true },
          _count: { id: true },
        }),
        this.prisma.course.findMany({
          where: { instructorId: profile.instructorId, status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN', ...publicCourseCatalogWhere() },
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
      const response: ApiResponse<{
        profile: typeof enrichedProfile;
        courseCount: number;
        averageRating: number;
        courses: Array<ReturnType<typeof mapCourseSummary>>;
      }> = {
        success: true,
        code: 200,
        message: 'Ho so giang vien',
        data: {
          profile: enrichedProfile,
          courseCount: courseStats._count.id,
          averageRating: Number((courseStats._avg.averageRating ?? 0).toFixed(2)),
          courses: courses.map(mapCourseSummary),
        },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getInstructorBySlug');
    }
  }
}
