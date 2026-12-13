import { Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { CreatorSkillCompositionSchema, parseCreatorContentDocument } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { CreatorResourceResolver, CreatorResourceResolverError } from '../../editorial-mapping/application/creator-resource-resolver.js';

export type InternalCourseQueryResult<T = unknown> = {
  statusCode: number;
  body: ApiResponse<T>;
};

type MediaCourseVersionReference = {
  courseId: string;
  courseVersionId: string;
  servingStatus: string;
  publicationStatus: string;
  isFree?: true;
  enrollmentOnly?: true;
};

function enrollmentOnlyMediaReference(reference: MediaCourseVersionReference): MediaCourseVersionReference {
  const enrollmentOnly = { ...reference, enrollmentOnly: true as const };
  delete enrollmentOnly.isFree;
  return enrollmentOnly;
}

function result<T>(statusCode: number, message: string, data: T | null, traceId: string): InternalCourseQueryResult<T> {
  return { statusCode, body: { success: statusCode < 400, code: statusCode, message, data, trace_id: traceId } };
}

function safeCreatorResourceSummary(value: string | undefined): string | null {
  if (!value) return null;
  const sanitized = value
    .replace(/\[[^\]]*\]\(\s*https?:\/\/[^)]+\)/gi, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
  return sanitized || null;
}

const COURSE_INTERNAL_SELECT = {
  id: true, title: true, slug: true, creatorResourceKind: true, price: true, status: true,
  saleStatus: true, servingStatus: true, instructorId: true, totalLessons: true,
  totalDuration: true, level: true, thumbnail: true, qaEnabled: true, qaConfigurationRevision: true,
  versions: {
    where: { status: 'PUBLISHED' as const },
    orderBy: { versionNumber: 'desc' as const },
    take: 1,
    select: { id: true, versionNumber: true },
  },
};

const COURSE_VERSION_INTERNAL_INCLUDE = {
  sections: { orderBy: { order: 'asc' as const }, include: { lessons: { orderBy: { order: 'asc' as const } } } },
};

const MAX_INTERNAL_BATCH_IDS = 200;

function parseBatchIdList(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_INTERNAL_BATCH_IDS) return null;
  const deduped = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 128) return null;
    deduped.add(trimmed);
  }
  return Array.from(deduped);
}

function projectInternalCourse(course: {
  price: { toNumber(): number };
  saleStatus: string;
  servingStatus: string;
  versions?: Array<{ id: string; versionNumber: number }>;
  [key: string]: unknown;
}) {
  if (!['OPEN', 'STOPPED'].includes(course.saleStatus)) {
    throw new Error('COURSE_SALE_STATUS_UNAVAILABLE');
  }
  if (!['AVAILABLE', 'UNAVAILABLE'].includes(course.servingStatus)) {
    throw new Error('COURSE_SERVING_STATUS_UNAVAILABLE');
  }
  const activeVersion = course.versions?.[0];
  return {
    ...course,
    price: course.price.toNumber(),
    saleStatus: course.saleStatus,
    servingStatus: course.servingStatus,
    activeVersionId: activeVersion?.id ?? null,
    activeVersionNumber: activeVersion?.versionNumber ?? null,
  };
}

@Injectable()
export class InternalCourseQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly creatorResourceResolver: CreatorResourceResolver,
  ) {}

  async getCourseById(id: string, traceId: string): Promise<InternalCourseQueryResult> {
    try {
      const course = await this.prisma.course.findUnique({
        where: { id },
        select: COURSE_INTERNAL_SELECT,
      });
      if (!course) return result(404, 'Course not found', null, traceId);
      if (!['OPEN', 'STOPPED'].includes(course.saleStatus)) return result(503, 'Course sale status is unavailable', null, traceId);
      if (!['AVAILABLE', 'UNAVAILABLE'].includes(course.servingStatus)) return result(503, 'Course serving status is unavailable', null, traceId);
      return result(200, 'OK', projectInternalCourse(course), traceId);
    } catch (err) {
      logger.error({ err, id }, 'getCourseByIdInternal error');
      return result(500, 'Internal Server Error', null, traceId);
    }
  }

  async getCoursesAndVersionsBatch(
    input: { courseIds?: unknown; versionIds?: unknown },
    traceId: string,
  ): Promise<InternalCourseQueryResult> {
    const courseIds = parseBatchIdList(input.courseIds);
    const versionIds = parseBatchIdList(input.versionIds);
    if (!courseIds || !versionIds) {
      return result(400, 'Invalid batch lookup parameters', null, traceId);
    }
    if (courseIds.length === 0 && versionIds.length === 0) {
      return result(200, 'OK', { courses: [], versions: [] }, traceId);
    }

    try {
      const [rawCourses, rawVersions] = await Promise.all([
        courseIds.length > 0
          ? this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: COURSE_INTERNAL_SELECT })
          : Promise.resolve([]),
        versionIds.length > 0
          ? this.prisma.courseVersion.findMany({
              where: { id: { in: versionIds }, status: { not: 'DRAFT' } },
              include: COURSE_VERSION_INTERNAL_INCLUDE,
            })
          : Promise.resolve([]),
      ]);

      const courses = rawCourses.map((course) => projectInternalCourse(course));
      const versions = rawVersions.map((version) => ({ ...version, price: Number(version.price) }));
      return result(200, 'OK', { courses, versions }, traceId);
    } catch (err) {
      if (err instanceof Error && (err.message === 'COURSE_SALE_STATUS_UNAVAILABLE' || err.message === 'COURSE_SERVING_STATUS_UNAVAILABLE')) {
        return result(503, 'Course lifecycle status is unavailable', null, traceId);
      }
      logger.error({ err, traceId }, 'getCoursesAndVersionsBatch error');
      return result(500, 'Internal Server Error', null, traceId);
    }
  }

  async getCreatorPathsBatch(
    input: { pathIds?: unknown },
    traceId: string,
  ): Promise<InternalCourseQueryResult> {
    const pathIds = parseBatchIdList(input.pathIds);
    if (!pathIds) {
      return result(400, 'Invalid batch lookup parameters', null, traceId);
    }
    if (pathIds.length === 0) {
      return result(200, 'OK', { paths: [] }, traceId);
    }

    try {
      const rows = await this.prisma.creatorLearningPath.findMany({
        where: { id: { in: pathIds } },
        select: {
          id: true,
          slug: true,
          status: true,
          creatorId: true,
          publicSnapshot: true,
          draftDocument: true,
        },
      });

      const isPlainObject = (value: unknown): value is Record<string, unknown> =>
        typeof value === 'object' && value !== null && !Array.isArray(value);

      const pickString = (...values: unknown[]): string | null => {
        for (const value of values) {
          if (typeof value === 'string') {
            const trimmed = value.trim();
            if (trimmed.length > 0) return trimmed;
          }
        }
        return null;
      };

      const pickThumbnailUrl = (...values: unknown[]): string | null => {
        for (const value of values) {
          if (typeof value === 'string') {
            const trimmed = value.trim();
            if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
              return trimmed.slice(0, 1000);
            }
          }
        }
        return null;
      };

      const pickPositiveNumber = (...values: unknown[]): number | null => {
        for (const value of values) {
          if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
            return value;
          }
        }
        return null;
      };

      const paths = rows.map((row) => {
        const pub = isPlainObject(row.publicSnapshot) ? row.publicSnapshot : {};
        const draft = isPlainObject(row.draftDocument) ? row.draftDocument : {};
        const title = pickString(pub.title, draft.title) ?? row.slug;
        const rawDescription = pickString(pub.description, draft.description);
        const description = rawDescription ? safeCreatorResourceSummary(rawDescription) : null;
        const thumbnailUrl = pickThumbnailUrl(pub.thumbnailUrl, row.status === 'DRAFT' ? draft.thumbnailUrl : null);
        const estimatedHours = pickPositiveNumber(pub.estimatedHours, draft.estimatedHours);
        const learningMode = pickString(pub.learningMode, draft.learningMode) ?? 'FREE';

        return {
          id: row.id,
          creatorId: row.creatorId,
          slug: row.slug,
          title,
          description,
          thumbnailUrl,
          estimatedHours,
          learningMode,
          status: row.status,
        };
      });

      return result(200, 'OK', { paths }, traceId);
    } catch (err) {
      logger.error({ err, traceId }, 'getCreatorPathsBatch error');
      return result(500, 'Internal Server Error', null, traceId);
    }
  }

  async getCreatorResourceManifest(courseId: string, versionId: string, traceId: string): Promise<InternalCourseQueryResult> {
    try {
      const version = await this.prisma.courseVersion.findFirst({
        where: { id: versionId, courseId, status: { in: ['PUBLISHED', 'RETIRED'] } },
        select: {
          id: true, versionNumber: true, status: true, price: true, title: true, creatorContent: true,
          course: { select: { id: true, slug: true, instructorId: true, status: true, discoveryStatus: true, saleStatus: true, servingStatus: true } },
        },
      });
      if (!version?.course) return result(404, 'Published Course version not found', null, traceId);
      const { course } = version;
      if (!['PUBLISHED', 'RETIRED'].includes(version.status)
        || !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(course.status)
        || !['VISIBLE', 'REMOVED'].includes(course.discoveryStatus)
        || !['OPEN', 'STOPPED'].includes(course.saleStatus)
        || !['AVAILABLE', 'UNAVAILABLE'].includes(course.servingStatus)) {
        return result(503, 'Course resource lifecycle is unavailable', null, traceId);
      }
      if (version.creatorContent === null || version.creatorContent === undefined) {
        return result(409, 'Course version does not support Creator resources', null, traceId);
      }
      const rawPrice = version.price as unknown;
      if (rawPrice === null || rawPrice === undefined || typeof rawPrice === 'boolean'
        || (typeof rawPrice === 'string' && rawPrice.trim().length === 0)
        || !Number.isFinite(Number(rawPrice)) || Number(rawPrice) < 0) {
        return result(503, 'Course resource manifest is unavailable', null, traceId);
      }
      const parsed = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      if (!parsed.success) return result(503, 'Course resource manifest is unavailable', null, traceId);

      const currentPublished = version.status === 'PUBLISHED'
        ? await this.prisma.courseVersion.findFirst({ where: { courseId, status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, select: { id: true } })
        : null;
      const courseCanServe = course.servingStatus === 'AVAILABLE';
      const currentOffer = version.status === 'PUBLISHED' && currentPublished?.id === version.id
        && course.status === 'PUBLISHED' && course.discoveryStatus === 'VISIBLE'
        && course.saleStatus === 'OPEN' && courseCanServe;
      let creatorEligible = false;
      let eligibilityUnavailable = false;
      if (currentOffer) {
        const eligibility = await checkCreatorMutationEligibility(course.instructorId, 'CREATOR', traceId);
        creatorEligible = eligibility.allowed;
        eligibilityUnavailable = !eligibility.allowed && eligibility.statusCode === 503;
      }
      return result(200, 'Course resource manifest fetched', {
        courseId: course.id,
        slug: course.slug,
        title: version.title,
        courseVersionId: version.id,
        versionNumber: version.versionNumber,
        publicationStatus: version.status as 'PUBLISHED' | 'RETIRED',
        saleStatus: course.saleStatus as 'OPEN' | 'STOPPED',
        servingStatus: course.servingStatus as 'AVAILABLE' | 'UNAVAILABLE',
        discoveryStatus: course.discoveryStatus as 'VISIBLE' | 'REMOVED',
        price: Number(version.price),
        access: Number(version.price) === 0 ? 'FREE' as const : 'ENROLLMENT_REQUIRED' as const,
        newSelectable: currentOffer && creatorEligible,
        retainedDeliverable: courseCanServe,
        selectionReason: !currentOffer
          ? courseCanServe ? 'VERSION_NOT_CURRENT_OR_OFFER_CLOSED' : 'COURSE_UNAVAILABLE'
          : eligibilityUnavailable ? 'CREATOR_AUTH_UNAVAILABLE' : creatorEligible ? null : 'CREATOR_INELIGIBLE',
        resources: parsed.data.resources.map((resource) => ({
          resourceKey: resource.key, kind: resource.kind, title: resource.title,
          summary: safeCreatorResourceSummary(resource.description),
        })),
      }, traceId);
    } catch (error) {
      logger.warn({ error, courseId, versionId, traceId }, 'Course resource manifest unavailable');
      return result(503, 'Course resource manifest is temporarily unavailable', null, traceId);
    }
  }

  async getCourseVersion(id: string, traceId: string): Promise<InternalCourseQueryResult> {
    try {
      const version = await this.prisma.courseVersion.findUnique({
        where: { id },
        include: COURSE_VERSION_INTERNAL_INCLUDE,
      });
      if (!version || version.status === 'DRAFT') return result(404, 'Course version not found', null, traceId);
      return result(200, 'OK', { ...version, price: Number(version.price) }, traceId);
    } catch (err) {
      logger.error({ err, id }, 'getCourseVersionInternal error');
      return result(500, 'Internal Server Error', null, traceId);
    }
  }

  async getCourseVersionResourceManifest(id: string, traceId: string): Promise<InternalCourseQueryResult> {
    try {
      const manifest = await this.creatorResourceResolver.buildGenericManifest(id, traceId);
      return result(200, 'Course version resource manifest fetched', manifest, traceId);
    } catch (err) {
      if (err instanceof CreatorResourceResolverError) return result(err.statusCode, err.message, null, traceId);
      logger.error({ err, id }, 'getCourseVersionResourceManifest error');
      return result(503, 'Course version resource manifest unavailable', null, traceId);
    }
  }

  async getCourseVersionsForMediaAsset(mediaAssetId: string, traceId: string): Promise<InternalCourseQueryResult> {
    const versions = await this.prisma.lessonVersion.findMany({
      where: { mediaAssetId, sectionVersion: { courseVersion: { status: { in: ['PUBLISHED', 'RETIRED'] } } } },
      select: { isFree: true, sectionVersion: { select: { courseVersion: { select: { id: true, courseId: true, status: true, course: { select: { servingStatus: true } } } } } } },
    });
    const byVersionId = new Map<string, MediaCourseVersionReference>(versions.map(({ isFree, sectionVersion }) => {
      const version = sectionVersion.courseVersion;
      return [version.id, {
        courseId: version.courseId, courseVersionId: version.id, servingStatus: version.course.servingStatus,
        publicationStatus: version.status, ...(isFree ? { isFree: true } : {}),
      }] as const;
    }));
    const resourceVersions = await this.prisma.courseVersion.findMany({
      where: { status: { in: ['PUBLISHED', 'RETIRED'] }, creatorContent: { path: ['resources'], array_contains: [{ mediaAssetId }] } },
      select: { id: true, courseId: true, status: true, creatorContent: true, course: { select: { servingStatus: true } } },
    });
    for (const version of resourceVersions) {
      const manifest = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      if (manifest.success && manifest.data.resources.some((resource) => resource.mediaAssetId === mediaAssetId)) {
        byVersionId.set(version.id, { courseId: version.courseId, courseVersionId: version.id, servingStatus: version.course.servingStatus, publicationStatus: version.status });
      }
    }
    const contentVersions = await this.prisma.courseVersion.findMany({
      where: {
        creatorResourceKind: 'CONTENT', status: { in: ['PUBLISHED', 'RETIRED'] },
        OR: [
          { creatorContentDocument: { path: ['lesson', 'source', 'mediaAssetId'], equals: mediaAssetId } },
          { creatorContentDocument: { path: ['attachments'], array_contains: [{ mediaAssetId }] } },
          { creatorContentDocument: { path: ['practice'], array_contains: [{ starterMaterials: [{ mediaAssetId }] }] } },
        ],
      },
      select: { id: true, courseId: true, status: true, versionNumber: true, price: true, creatorContentDocument: true, course: { select: { servingStatus: true } } },
    });
    const directAttachmentVersionIds = new Set<string>();
    const publishedAttachmentCandidates = new Map<string, { courseId: string; stableLessonKey: string }>();
    for (const version of contentVersions) {
      let document;
      try { document = parseCreatorContentDocument(version.creatorContentDocument); }
      catch { continue; }
      const lessonSourceId = document.lesson.source.kind === 'PDF' || document.lesson.source.kind === 'MEDIA'
        ? document.lesson.source.mediaAssetId
        : null;
      const attachmentMediaIds = document.attachments.map((attachment) => attachment.mediaAssetId);
      const practiceSourceIds = document.practice.flatMap((practice) => practice.starterMaterials.map((material) => material.mediaAssetId));
      if (lessonSourceId !== mediaAssetId && !attachmentMediaIds.includes(mediaAssetId) && !practiceSourceIds.includes(mediaAssetId)) continue;
      const isSupplementaryAttachment = (attachmentMediaIds.includes(mediaAssetId) || practiceSourceIds.includes(mediaAssetId))
        && lessonSourceId !== mediaAssetId;
      if (isSupplementaryAttachment) {
        directAttachmentVersionIds.add(version.id);
        if (version.status === 'PUBLISHED') {
          publishedAttachmentCandidates.set(version.id, { courseId: version.courseId, stableLessonKey: document.lesson.stableLessonKey });
        }
      }
      byVersionId.set(version.id, {
        courseId: version.courseId, courseVersionId: version.id, servingStatus: version.course.servingStatus,
        publicationStatus: version.status, ...(Number(version.price) === 0 ? { isFree: true } : {}),
      });
    }
    const importedContentVersions = await this.prisma.courseVersion.findMany({
      where: {
        status: { in: ['PUBLISHED', 'RETIRED'] },
        OR: [
          { creatorComposition: { path: ['imports'], array_contains: [{ sourceKind: 'CONTENT', sourceContentDocument: { lesson: { source: { mediaAssetId } } } }] } },
          { creatorComposition: { path: ['imports'], array_contains: [{ sourceKind: 'CONTENT', sourceContentDocument: { attachments: [{ mediaAssetId }] } }] } },
          { creatorComposition: { path: ['imports'], array_contains: [{ sourceKind: 'CONTENT', sourceContentDocument: { practice: [{ starterMaterials: [{ mediaAssetId }] }] } }] } },
        ],
      },
      select: { id: true, courseId: true, status: true, creatorComposition: true, course: { select: { servingStatus: true } } },
    });
    for (const version of importedContentVersions ?? []) {
      const composition = CreatorSkillCompositionSchema.safeParse(version.creatorComposition);
      const includesMedia = composition.success && composition.data.imports.some((entry) => {
        if (entry.sourceKind !== 'CONTENT' || !entry.sourceContentDocument) return false;
        const document = entry.sourceContentDocument;
        const mediaIds = [
          ...(document.lesson.source.kind === 'MEDIA' || document.lesson.source.kind === 'PDF' ? [document.lesson.source.mediaAssetId] : []),
          ...document.attachments.map((item) => item.mediaAssetId),
          ...document.practice.flatMap((item) => item.starterMaterials.map((material) => material.mediaAssetId)),
        ];
        return mediaIds.includes(mediaAssetId);
      });
      if (includesMedia) {
        byVersionId.set(version.id, {
          courseId: version.courseId, courseVersionId: version.id, servingStatus: version.course.servingStatus,
          publicationStatus: version.status,
        });
      }
    }

    // Supplementary Content attachments always require a learner entitlement, including
    // free Content. Reapply after all legacy/imported mappings so they cannot restore isFree.
    for (const versionId of directAttachmentVersionIds) {
      const reference = byVersionId.get(versionId);
      if (reference) byVersionId.set(versionId, enrollmentOnlyMediaReference(reference));
    }

    const candidateCourseIds = [...new Set([...publishedAttachmentCandidates.values()].map(({ courseId }) => courseId))];
    if (candidateCourseIds.length > 0) {
      const currentContentCourses = await this.prisma.course.findMany({
        where: { id: { in: candidateCourseIds }, creatorResourceKind: 'CONTENT' },
        select: {
          id: true, creatorResourceKind: true, creatorDeletedAt: true, status: true, servingStatus: true,
          versions: {
            where: { creatorResourceKind: 'CONTENT', status: 'PUBLISHED' },
            orderBy: { versionNumber: 'desc' }, take: 1,
            select: { id: true, versionNumber: true },
          },
        },
      });
      const latestAttachmentsByCourse = new Map<string, { courseVersionId: string; versionNumber: number; stableLessonKey: string }>();
      for (const course of currentContentCourses) {
        const latestVersion = course.versions[0];
        if (course.creatorResourceKind !== 'CONTENT' || course.creatorDeletedAt !== null
          || course.status !== 'PUBLISHED' || course.servingStatus !== 'AVAILABLE' || !latestVersion) continue;
        const candidate = publishedAttachmentCandidates.get(latestVersion.id);
        if (!candidate || candidate.courseId !== course.id || !Number.isSafeInteger(latestVersion.versionNumber)) continue;
        latestAttachmentsByCourse.set(course.id, {
          courseVersionId: latestVersion.id,
          versionNumber: latestVersion.versionNumber,
          stableLessonKey: candidate.stableLessonKey,
        });
      }

      const latestAttachments = [...latestAttachmentsByCourse.entries()];
      if (latestAttachments.length > 0) {
        const priorVersions = await this.prisma.courseVersion.findMany({
          where: {
            creatorResourceKind: 'CONTENT', status: { in: ['PUBLISHED', 'RETIRED'] },
            OR: latestAttachments.map(([courseId, latest]) => ({
              courseId,
              creatorContentDocument: { path: ['lesson', 'stableLessonKey'], equals: latest.stableLessonKey },
            })),
          },
          select: {
            id: true, courseId: true, status: true, versionNumber: true, creatorContentDocument: true,
            course: { select: { servingStatus: true } },
          },
        });
        for (const version of priorVersions) {
          const latest = latestAttachmentsByCourse.get(version.courseId);
          if (!latest || !['PUBLISHED', 'RETIRED'].includes(version.status)
            || !Number.isSafeInteger(version.versionNumber) || version.versionNumber >= latest.versionNumber) continue;
          let document;
          try { document = parseCreatorContentDocument(version.creatorContentDocument); }
          catch { continue; }
          if (document.lesson.stableLessonKey !== latest.stableLessonKey) continue;
          const lessonSourceId = document.lesson.source.kind === 'PDF' || document.lesson.source.kind === 'MEDIA'
            ? document.lesson.source.mediaAssetId
            : null;
          const practiceSourceIds = document.practice.flatMap((practice) => practice.starterMaterials.map((material) => material.mediaAssetId));
          if (lessonSourceId === mediaAssetId || practiceSourceIds.includes(mediaAssetId)) continue;
          byVersionId.set(version.id, enrollmentOnlyMediaReference({
            courseId: version.courseId,
            courseVersionId: version.id,
            servingStatus: version.course.servingStatus,
            publicationStatus: version.status,
          }));
        }
      }
    }
    return result(200, 'Media course versions fetched', { versions: [...byVersionId.values()] }, traceId);
  }

  async getCourseCurriculum(id: string, traceId: string): Promise<InternalCourseQueryResult> {
    try {
      const course = await this.prisma.course.findUnique({
        where: { id },
        select: {
          id: true, title: true, description: true, level: true, category: { select: { name: true } }, instructorId: true,
          chapters: {
            where: { lessons: { some: { isPublished: true } } }, orderBy: { order: 'asc' },
            select: { id: true, title: true, order: true, lessons: { where: { isPublished: true }, orderBy: { order: 'asc' }, select: { id: true, title: true, order: true, content: true, videoUrl: true, sourceType: true, duration: true, isFree: true } } },
          },
        },
      });
      if (!course) return result(404, 'Course not found', null, traceId);
      return result(200, 'OK', {
        id: course.id, title: course.title, description: course.description, level: course.level,
        category: course.category?.name || '', instructorId: course.instructorId, curriculum: course.chapters,
      }, traceId);
    } catch (err) {
      logger.error({ err, id }, 'getCourseCurriculumInternal error');
      return result(500, 'Internal Server Error', null, traceId);
    }
  }
}
