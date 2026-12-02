import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import { cacheGet } from '@lms/cache';
import { withRetry } from '@lms/db-prisma';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { publicCourseCatalogWhere } from '../../../course/public-course-visibility.js';
import { fetchPublicCreators } from '../../../infrastructure/clients/auth-client.js';
import { CreatorSkillCompositionSchema, creatorAllowsDedicatedQa, type CourseSupportPromise, type CreatorContentSnapshot } from '@lms/types';

const SORT_MAP: Record<string, Prisma.CourseOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  title: { title: 'asc' },
  popular: { enrollmentCount: 'desc' },
  rating: { averageRating: 'desc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
};

export function publicCreatorResourceKind(value: unknown): 'COURSE' | 'CONTENT' | 'SKILL' | undefined {
  return value === 'COURSE' || value === 'CONTENT' || value === 'SKILL' ? value : undefined;
}

function buildCacheKey(params: Record<string, unknown>): string {
  const sorted = Object.keys(params).sort().reduce((acc: Record<string, unknown>, key) => {
    if (params[key] !== undefined && params[key] !== '') acc[key] = params[key];
    return acc;
  }, {});
  return `cache:courses:list:${crypto.createHash('md5').update(JSON.stringify(sorted)).digest('hex').slice(0, 12)}`;
}

function jsonRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function creatorContentFormat(value: unknown): 'VIDEO' | 'ARTICLE' | null {
  return value === 'VIDEO' || value === 'ARTICLE' ? value : null;
}

function creatorContentListMetadata(authoringDraft: unknown, publishedDocument: unknown): {
  contentFormat?: 'VIDEO' | 'ARTICLE';
  contentHasPdf: boolean;
} {
  const draft = jsonRecord(authoringDraft);
  const draftDocument = jsonRecord(draft?.creatorContentDocument);
  const draftLesson = jsonRecord(draftDocument?.lesson);
  const draftFormat = creatorContentFormat(draftLesson?.format)
    ?? creatorContentFormat(draft?.creatorContentFormat);
  const publishedLesson = draftFormat === null
    ? jsonRecord(jsonRecord(publishedDocument)?.lesson)
    : null;
  const contentFormat = draftFormat ?? creatorContentFormat(publishedLesson?.format);
  const primarySource = jsonRecord((draftFormat === null ? publishedLesson : draftLesson)?.source);

  return {
    ...(contentFormat === null ? {} : { contentFormat }),
    contentHasPdf: contentFormat === 'ARTICLE' && primarySource?.kind === 'PDF',
  };
}

@Injectable()
export class CourseQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async listInstructorCourses(instructorId: string) {
    const courses = await withRetry(() => this.prisma.course.findMany({
      where: { instructorId, creatorDeletedAt: null },
      select: {
        id: true, title: true, slug: true, description: true, authoringDraft: true,
        creatorResourceKind: true, status: true, price: true,
        thumbnail: true, enrollmentCount: true, totalLessons: true, totalDuration: true,
        level: true, draftRevision: true, updatedAt: true, createdAt: true,
        _count: { select: { chapters: true } },
        reviewSubmissions: {
          orderBy: { createdAt: 'desc' }, take: 1,
          select: { id: true, status: true, reason: true, revision: true },
        },
        versions: {
          where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1,
          select: {
            id: true, versionNumber: true, outcomes: true, targetLearners: true, prerequisites: true,
            workload: true, workloadBreakdown: true, language: true, completionSummary: true,
            accessibilitySummary: true, completionPolicy: true, creatorContentDocument: true,
            sections: { orderBy: { order: 'asc' }, select: { lessons: { orderBy: { order: 'asc' }, select: { id: true, stableLessonKey: true, title: true } } } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }));
    return courses.map((course) => {
      const { versions, reviewSubmissions, ...summary } = course;
      const activeVersion = versions[0];
      const latestSubmission = reviewSubmissions?.[0] ?? null;
      const contentMetadata = summary.creatorResourceKind === 'CONTENT'
        ? creatorContentListMetadata(summary.authoringDraft, activeVersion?.creatorContentDocument)
        : null;
      return {
        ...this.serializeCourse(summary), ...(contentMetadata ?? {}), latestSubmission,
        reviewStatus: latestSubmission?.status ?? null,
        activeVersionId: activeVersion?.id ?? null,
        activeVersionNumber: activeVersion?.versionNumber ?? null,
        completionPolicy: activeVersion?.completionPolicy ?? null,
        promise: activeVersion ? {
          outcomes: activeVersion.outcomes, targetLearners: activeVersion.targetLearners,
          prerequisites: activeVersion.prerequisites, workload: activeVersion.workload,
          workloadBreakdown: activeVersion.workloadBreakdown, language: activeVersion.language,
          completionSummary: activeVersion.completionSummary, accessibilitySummary: activeVersion.accessibilitySummary,
        } : null,
        publishedVersionLessons: activeVersion?.sections.flatMap((section) => section.lessons) ?? [],
      };
    });
  }

  async getInstructorCourseById(courseId: string, instructorId: string) {
    const [course, publishedVersions] = await Promise.all([
      this.prisma.course.findUnique({
        where: { id: courseId, instructorId, creatorDeletedAt: null },
        include: {
          _count: { select: { chapters: true } },
          versions: { where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1 },
        },
      }),
      this.prisma.courseVersion.findMany({
        where: { courseId, publishedAt: { not: null } },
        orderBy: { versionNumber: 'desc' }, take: 50,
        select: {
          id: true, versionNumber: true, title: true, status: true, publishedAt: true,
          sections: {
            orderBy: { order: 'asc' },
            select: { lessons: { orderBy: { order: 'asc' }, select: { id: true, stableLessonKey: true, title: true } } },
          },
        },
      }),
    ]);
    if (!course) return null;
    const qaUsage = course.creatorResourceKind === 'CONTENT'
      ? await this.prisma.courseVersion.findMany({
        where: { course: { instructorId, creatorResourceKind: 'COURSE', creatorDeletedAt: null }, status: 'PUBLISHED', creatorComposition: { path: ['imports'], array_contains: [{ sourceKind: 'CONTENT', sourceSkillId: courseId }] } },
        orderBy: { versionNumber: 'desc' }, distinct: ['courseId'], take: 100,
        select: { courseId: true, title: true, versionNumber: true, completionPolicy: true, creatorContent: true, course: { select: { qaEnabled: true } } },
      }) : [];
    const activeVersion = course.versions[0];
    return {
      ...this.serializeCourse(course),
      authoringDraft: course.authoringDraft ?? null,
      qaUsage: qaUsage.map((version) => ({courseId:version.courseId,title:version.title,versionNumber:version.versionNumber,effectiveQaEnabled:version.course.qaEnabled ?? creatorAllowsDedicatedQa(version.creatorContent as CreatorContentSnapshot | null,(version.completionPolicy as {supportPromise?:CourseSupportPromise})?.supportPromise)})),
      publishedVersions: publishedVersions.map(({ sections, ...version }) => ({
        ...version,
        lessons: sections.flatMap((section) => section.lessons),
      })),
      activeVersionId: activeVersion?.id ?? null,
      activeVersionNumber: activeVersion?.versionNumber ?? null,
      completionPolicy: activeVersion?.completionPolicy ?? null,
      promise: activeVersion ? {
        outcomes: activeVersion.outcomes, targetLearners: activeVersion.targetLearners,
        prerequisites: activeVersion.prerequisites, workload: activeVersion.workload,
        workloadBreakdown: activeVersion.workloadBreakdown, language: activeVersion.language,
        completionSummary: activeVersion.completionSummary, accessibilitySummary: activeVersion.accessibilitySummary,
        supportPromise: (activeVersion.completionPolicy as any)?.supportPromise ?? null,
        instructorRelevanceStatement: (activeVersion.completionPolicy as any)?.instructorRelevanceStatement ?? null,
      } : null,
    };
  }

  private serializeCourse<T extends { price: unknown; draftPrice?: unknown; authoringDraft?: unknown }>(course: T) {
    const { price, draftPrice, authoringDraft: _authoringDraft, ...rest } = course;
    return {
      ...rest,
      price: Number(price),
      ...(draftPrice === undefined ? {} : { draftPrice: draftPrice === null ? null : Number(draftPrice) }),
    };
  }

  async getCourseBySlug(slug: string, traceId: string) {
    const course = await this.prisma.course.findFirst({
      where: { creatorResourceKind: 'COURSE', status: 'PUBLISHED', OR: [{ slug }, { id: slug }] },
      select: {
        id: true, slug: true, categoryId: true, instructorId: true, status: true,
        createdAt: true, updatedAt: true, averageRating: true, ratingCount: true,
        enrollmentCount: true, totalLessons: true, totalDuration: true,
        category: { select: { name: true, slug: true } },
        versions: {
          where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1,
          select: {
            id: true, versionNumber: true, title: true, description: true, thumbnail: true,
            price: true, level: true, outcomes: true, targetLearners: true, prerequisites: true,
            workload: true, workloadBreakdown: true, language: true, completionSummary: true,
            accessibilitySummary: true, completionPolicy: true, creatorContent: true,
            creatorResourceKind: true, creatorComposition: true,
            sections: {
              orderBy: { order: 'asc' },
              select: {
                id: true, title: true, order: true,
                lessons: {
                  orderBy: { order: 'asc' },
                  select: {
                    id: true, title: true, order: true, duration: true, isFree: true,
                    videoSource: true, type: true, isRequired: true, completionRule: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!course) return { kind: 'not-found' as const };

    const instructorProfile = await this.prisma.instructorProfile.findUnique({
      where: { instructorId: course.instructorId },
      select: { displayName: true, bio: true, avatar: true, slug: true },
    });
    const activeVersion = course.versions[0];
    if (!activeVersion) return { kind: 'version-unavailable' as const };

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
    const data = {
      id: course.id, slug: course.slug, categoryId: course.categoryId,
      instructorId: course.instructorId, status: course.status,
      createdAt: course.createdAt, updatedAt: course.updatedAt,
      averageRating: course.averageRating, ratingCount: course.ratingCount,
      enrollmentCount: course.enrollmentCount, totalLessons: course.totalLessons,
      totalDuration: course.totalDuration, category: course.category,
      title: activeVersion.title, description: activeVersion.description,
      thumbnail: activeVersion.thumbnail, price: Number(activeVersion.price),
      level: activeVersion.level, activeVersionId: activeVersion.id,
      activeVersionNumber: activeVersion.versionNumber,
      creatorResourceKind: activeVersion.creatorResourceKind, includedSkills,
      promise: {
        outcomes: activeVersion.outcomes, targetLearners: activeVersion.targetLearners,
        prerequisites: activeVersion.prerequisites, workload: activeVersion.workload,
        workloadBreakdown: activeVersion.workloadBreakdown, language: activeVersion.language,
        completionSummary: activeVersion.completionSummary,
        accessibilitySummary: activeVersion.accessibilitySummary,
        supportPromise: (activeVersion.completionPolicy as any)?.supportPromise ?? null,
        instructorRelevanceStatement: (activeVersion.completionPolicy as any)?.instructorRelevanceStatement ?? null,
      },
      completionPolicy: activeVersion.completionPolicy, creatorContent: publicCreatorContent,
      instructor: instructorProfile ? {
        id: course.instructorId, displayName: instructorProfile.displayName,
        bio: instructorProfile.bio, avatar: instructorProfile.avatar, slug: instructorProfile.slug,
      } : null,
      chapters: activeVersion.sections.map((section) => ({
        id: section.id, title: section.title, order: section.order, isPublished: true,
        lessons: section.lessons.map((lesson) => ({
          id: lesson.id, title: lesson.title, order: lesson.order, duration: lesson.duration,
          isFree: lesson.isFree, videoUrl: null, sourceType: lesson.videoSource ?? 'UPLOAD',
          type: lesson.type, isRequired: lesson.isRequired, completionRule: lesson.completionRule,
        })),
      })),
    };

    const relatedCreators = await fetchPublicCreators(traceId);
    const relatedCourses = relatedCreators.available && relatedCreators.creatorIds.length > 0
      ? await this.prisma.course.findMany({
          where: {
            status: 'PUBLISHED', discoveryStatus: 'VISIBLE', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
            instructorId: { in: relatedCreators.creatorIds }, ...publicCourseCatalogWhere(),
            id: { not: course.id }, categoryId: course.categoryId ?? undefined,
          },
          orderBy: [{ enrollmentCount: 'desc' }, { averageRating: 'desc' }], take: 8,
          select: {
            id: true, slug: true, title: true, thumbnail: true, price: true,
            averageRating: true, ratingCount: true, description: true, level: true,
            totalLessons: true, totalDuration: true,
          },
        })
      : [];

    return {
      kind: 'found' as const,
      data: {
        ...data,
        relatedCourses: relatedCourses.map((item) => ({ ...item, price: Number(item.price) })),
      },
    };
  }

  async listCourses(query: Record<string, unknown>) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 12));
    const skip = (page - 1) * limit;
    const q = ((query.q as string)?.trim() || '').slice(0, 160);
    const categorySlug = (query.category as string)?.trim() || '';
    const sortBy = (query.sortBy as string) || 'newest';
    const search = (query.search as string)?.trim() || '';
    const rating = query.rating !== undefined ? Number(query.rating) : undefined;
    const minPrice = query.minPrice !== undefined ? Number(query.minPrice) : undefined;
    const maxPrice = query.maxPrice !== undefined ? Number(query.maxPrice) : undefined;
    const minRating = query.minRating !== undefined ? Number(query.minRating) : undefined;
    const level = (query.level as string)?.toUpperCase() || '';
    const where: Prisma.CourseWhereInput = {
      status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN',
      ...publicCourseCatalogWhere(),
    };
    const keyword = q || search;
    const ratingFloor = minRating ?? rating;
    const effectiveMinPrice = minPrice !== undefined && !isNaN(minPrice) ? minPrice : undefined;
    const effectiveMaxPrice = maxPrice !== undefined && !isNaN(maxPrice) ? maxPrice : undefined;
    const effectiveMinRating = ratingFloor !== undefined && !isNaN(ratingFloor) ? ratingFloor : undefined;
    const effectiveLevel = level && ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(level) ? level : '';
    const priceFilter = query.price === 'free' ? 'free' : query.price === 'paid' ? 'paid' : '';
    const resourceKind = 'COURSE';
    const instructorId = typeof query.instructorId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(query.instructorId)
      ? query.instructorId
      : '';

    if (keyword) {
      const creators = await this.prisma.instructorProfile.findMany({
        where: { OR: [
          { displayName: { contains: keyword, mode: 'insensitive' } },
          { headline: { contains: keyword, mode: 'insensitive' } },
          { bio: { contains: keyword, mode: 'insensitive' } },
        ] },
        select: { instructorId: true },
      });
      where.OR = [
        { title: { contains: keyword, mode: 'insensitive' } },
        { description: { contains: keyword, mode: 'insensitive' } },
        ...(creators.length ? [{ instructorId: { in: creators.map(({ instructorId }) => instructorId) } }] : []),
      ];
    }
    if (categorySlug) where.category = { slug: categorySlug };
    if (effectiveMinPrice !== undefined) where.price = { ...(where.price as object), gte: effectiveMinPrice };
    if (effectiveMaxPrice !== undefined) where.price = { ...(where.price as object), lte: effectiveMaxPrice };
    if (effectiveMinRating !== undefined) where.averageRating = { gte: effectiveMinRating };
    if (effectiveLevel) where.level = effectiveLevel as any;
    if (priceFilter === 'free') where.price = { ...(where.price as object), equals: 0 };
    if (priceFilter === 'paid') where.price = { ...(where.price as object), gt: 0 };
    if (instructorId) where.instructorId = instructorId;

    const [categories, priceAgg] = await Promise.all([
      cacheGet('cache:categories:public-v2', () => this.prisma.category.findMany({
        include: { _count: { select: { courses: { where: { status: 'PUBLISHED', ...publicCourseCatalogWhere() } } } } },
        orderBy: { order: 'asc' },
      }), 600),
      cacheGet('cache:courses:price-range:public-v2', () => this.prisma.course.aggregate({
        where: { status: 'PUBLISHED', ...publicCourseCatalogWhere() }, _min: { price: true }, _max: { price: true },
      }), 600),
    ]);
    const listResult = await cacheGet(buildCacheKey({
      publicCatalogPolicy: 'course-only-v1', keyword, categorySlug, sortBy, resourceKind, instructorId, priceFilter,
      minPrice: effectiveMinPrice, maxPrice: effectiveMaxPrice, minRating: effectiveMinRating,
      level: effectiveLevel, page, limit,
    }), async () => {
      const [courses, total] = await withRetry(() => this.prisma.$transaction([
        this.prisma.course.findMany({
          where,
          select: {
            id: true, title: true, slug: true, creatorResourceKind: true, description: true,
            thumbnail: true, price: true, level: true, instructorId: true, totalLessons: true,
            totalDuration: true, createdAt: true, averageRating: true, ratingCount: true,
            enrollmentCount: true, category: { select: { name: true, slug: true } },
          },
          orderBy: SORT_MAP[sortBy] || SORT_MAP.newest, skip, take: limit,
        }),
        this.prisma.course.count({ where }),
      ]));
      return { courses, total };
    }, 180);

    const creatorIds = [...new Set(listResult.courses.map((course) => course.instructorId))];
    const creators = creatorIds.length ? await this.prisma.instructorProfile.findMany({
      where: { instructorId: { in: creatorIds } },
      select: { instructorId: true, displayName: true, slug: true },
    }) : [];
    const creatorsById = new Map(creators.map((creator) => [creator.instructorId, creator]));

    return {
      courses: listResult.courses.map((course) => {
        const creator = creatorsById.get(course.instructorId);
        return { ...course, creatorName: creator?.displayName ?? null, creatorSlug: creator?.slug ?? null, price: Number(course.price) };
      }),
      total: listResult.total, page, limit,
      filters: {
        categories: categories.map((category) => ({ slug: category.slug, name: category.name, courseCount: category._count.courses })),
        priceRange: { min: Number(priceAgg._min.price ?? 0), max: Number(priceAgg._max.price ?? 0) },
        levels: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'],
      },
    };
  }
}
