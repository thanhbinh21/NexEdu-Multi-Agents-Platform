import { Injectable } from '@nestjs/common';
import {
  type CreatorAvailability,
  type CreatorResourcePublicView,
  type CreatorResourceSelector,
  type CourseVersionResourceManifest,
  creatorResourceId,
  creatorSelectorKey,
  normalizeCreatorResourceSelector,
} from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';

export interface CreatorResourcePreviewLesson {
  lessonVersionId: string;
  type: string;
  title: string;
  articleContent?: string;
  mediaDeliveryPath?: string;
  captions?: Array<{ language: string; label: string; src: string }>;
}

export interface CreatorResourcePreviewItem {
  resourceKey: string;
  title: string;
  kind: string;
  deliveryPath?: string;
}

export interface CreatorResourcePreviewDescriptor {
  selector: CreatorResourceSelector;
  available: boolean;
  lessons: CreatorResourcePreviewLesson[];
  resources: CreatorResourcePreviewItem[];
}

export interface CreatorResourceResolutionResult {
  publicView: CreatorResourcePublicView;
  preview: CreatorResourcePreviewDescriptor;
  retainedDeliverable: boolean;
}

export class CreatorResourceResolverError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) {
    super(message ? `${code}: ${message}` : code);
  }
}

export function sanitizeArticlePreview(content: unknown): string {
  if (typeof content !== 'string') return '';
  return content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/javascript:[^"']+/gi, '')
    .trim()
    .slice(0, 5000);
}

@Injectable()
export class CreatorResourceResolver {
  constructor(private readonly prisma: PrismaService) {}

  async resolveCreatorResource(
    rawSelector: unknown,
    options: { mode: 'DISCOVERY' | 'RETAINED' | 'PREVIEW'; rightsSummary?: string },
    traceId?: string,
  ): Promise<CreatorResourceResolutionResult> {
    const selector = normalizeCreatorResourceSelector(rawSelector);
    const version = await this.prisma.courseVersion.findUnique({
      where: { id: selector.courseVersionId },
      include: {
        course: {
          select: {
            id: true,
            slug: true,
            title: true,
            level: true,
            instructorId: true,
            status: true,
            discoveryStatus: true,
            saleStatus: true,
            servingStatus: true,
          },
        },
        sections: {
          orderBy: { order: 'asc' },
          include: {
            lessons: {
              orderBy: { order: 'asc' },
              select: {
                id: true,
                title: true,
                type: true,
                isFree: true,
                content: true,
              },
            },
          },
        },
      },
    });

    if (!version || !version.course) {
      throw new CreatorResourceResolverError('VERSION_NOT_FOUND', 404, 'Course version not found');
    }

    const { course } = version;
    const priceVnd = Number(version.price ?? 0);
    const isCourseFree = priceVnd === 0;

    // Resolve target details based on selector kind
    let targetTitle = '';
    let targetIsFree = isCourseFree;
    let targetLesson: (typeof version.sections)[0]['lessons'][0] | null = null;
    let targetSection: (typeof version.sections)[0] | null = null;
    let targetResource: { key: string; kind: string; title: string; isFree?: boolean; mediaAssetId?: string; uri?: string } | null = null;

    if (selector.kind === 'LESSON') {
      for (const sec of version.sections) {
        const found = sec.lessons.find((l) => l.id === selector.lessonVersionId);
        if (found) {
          targetLesson = found;
          targetSection = sec;
          targetTitle = found.title;
          targetIsFree = Boolean(found.isFree || isCourseFree);
          break;
        }
      }
      if (!targetLesson) {
        throw new CreatorResourceResolverError('LESSON_NOT_FOUND', 404, 'Lesson not found in CourseVersion');
      }
    } else if (selector.kind === 'SECTION') {
      const found = version.sections.find((s) => s.id === selector.sectionVersionId);
      if (!found) {
        throw new CreatorResourceResolverError('SECTION_NOT_FOUND', 404, 'Section not found in CourseVersion');
      }
      targetSection = found;
      targetTitle = found.title;
      targetIsFree = isCourseFree || found.lessons.some((l) => l.isFree);
    } else if (selector.kind === 'RESOURCE') {
      if (!version.creatorContent) {
        throw new CreatorResourceResolverError('RESOURCE_NOT_FOUND', 404, 'Creator content snapshot not found');
      }
      const parsed = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      if (!parsed.success) {
        throw new CreatorResourceResolverError('RESOURCE_NOT_FOUND', 404, 'Invalid creator content snapshot');
      }
      const found = parsed.data.resources.find((r) => r.key === selector.resourceKey);
      if (!found) {
        throw new CreatorResourceResolverError('RESOURCE_NOT_FOUND', 404, 'Resource key not found in snapshot');
      }
      targetResource = found;
      targetTitle = found.title;
      targetIsFree = isCourseFree;
    }

    const sKey = creatorSelectorKey(selector);
    const resourceId = creatorResourceId(sKey);

    // Fetch creator profile
    const profile = await this.prisma.instructorProfile.findUnique({
      where: { instructorId: course.instructorId },
      select: { displayName: true },
    });
    const creatorName = profile?.displayName || 'Creator';

    // Availability derivation
    let availability: CreatorAvailability = 'AVAILABLE';
    let retainedDeliverable = course.servingStatus === 'AVAILABLE';

    if (options.mode === 'DISCOVERY' || options.mode === 'PREVIEW') {
      if (version.status !== 'PUBLISHED') {
        availability = 'WITHDRAWN';
      } else if (course.status !== 'PUBLISHED' || course.discoveryStatus !== 'VISIBLE') {
        availability = 'WITHDRAWN';
      } else if (course.servingStatus !== 'AVAILABLE') {
        availability = 'SERVING_UNAVAILABLE';
      } else if (course.saleStatus === 'STOPPED' && !isCourseFree) {
        availability = 'SALE_STOPPED';
      } else {
        const eligibility = await checkCreatorMutationEligibility(course.instructorId, 'CREATOR', traceId);
        if (!eligibility.allowed) {
          if (eligibility.statusCode === 503) {
            availability = 'UNVERIFIED';
          } else {
            availability = 'WITHDRAWN';
          }
        }
      }
    } else if (options.mode === 'RETAINED') {
      if (version.status !== 'PUBLISHED' && version.status !== 'RETIRED') {
        availability = 'HISTORICAL_UNAVAILABLE';
        retainedDeliverable = false;
      } else if (course.servingStatus !== 'AVAILABLE') {
        availability = 'SERVING_UNAVAILABLE';
        retainedDeliverable = false;
      } else if (course.saleStatus === 'STOPPED') {
        availability = 'SALE_STOPPED';
      }
    }

    // Preview availability calculation
    let previewAvailable = false;
    if (availability === 'AVAILABLE' || availability === 'SALE_STOPPED') {
      if (targetIsFree) {
        previewAvailable = true;
      } else if (selector.kind === 'LESSON') {
        previewAvailable = Boolean(targetLesson?.isFree);
      } else if (selector.kind === 'SECTION') {
        previewAvailable = targetSection ? targetSection.lessons.some((l) => l.isFree) : false;
      } else if (selector.kind === 'RESOURCE') {
        previewAvailable = false;
      }
    }

    const accessTier: 'FREE' | 'PREMIUM' = targetIsFree ? 'FREE' : 'PREMIUM';

    const publicView: CreatorResourcePublicView = {
      resourceId,
      courseId: course.id,
      courseSlug: course.slug,
      creatorId: course.instructorId,
      creatorName,
      selector,
      title: targetTitle,
      language: version.language || 'vi',
      level: course.level || 'INTERMEDIATE',
      priceVnd,
      accessTier,
      availability,
      previewAvailable,
      sourceTitle: version.title || course.title,
      rightsSummary: options.rightsSummary || 'Original author instructor rights granted for NexEdu.',
    };

    // Build sanitized preview descriptor
    const previewLessons: CreatorResourcePreviewLesson[] = [];
    const previewResources: CreatorResourcePreviewItem[] = [];

    if (previewAvailable) {
      if (selector.kind === 'LESSON' && targetLesson) {
        if (targetLesson.isFree || isCourseFree) {
          const transcripts = await this.prisma.lessonTranscript?.findMany?.({
            where: {
              lessonVersionId: targetLesson.id,
              contentKind: 'VERBATIM_TRANSCRIPT',
              reviewStatus: 'APPROVED',
            },
            select: { language: true },
          }) ?? [];
          const captions = transcripts.map((t) => ({
            language: t.language,
            label: t.language.toUpperCase(),
            src: `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/lessons/${encodeURIComponent(targetLesson.id)}/captions/${encodeURIComponent(t.language)}`,
          }));

          previewLessons.push({
            lessonVersionId: targetLesson.id,
            type: targetLesson.type,
            title: targetLesson.title,
            articleContent: targetLesson.type === 'ARTICLE' ? sanitizeArticlePreview(targetLesson.content) : undefined,
            mediaDeliveryPath: targetLesson.type === 'VIDEO' ? `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/lessons/${encodeURIComponent(targetLesson.id)}` : undefined,
            captions: captions.length > 0 ? captions : undefined,
          });
        }
      } else if (selector.kind === 'SECTION' && targetSection) {
        for (const l of targetSection.lessons) {
          if (l.isFree || isCourseFree) {
            const transcripts = await this.prisma.lessonTranscript?.findMany?.({
              where: {
                lessonVersionId: l.id,
                contentKind: 'VERBATIM_TRANSCRIPT',
                reviewStatus: 'APPROVED',
              },
              select: { language: true },
            }) ?? [];
            const captions = transcripts.map((t) => ({
              language: t.language,
              label: t.language.toUpperCase(),
              src: `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/lessons/${encodeURIComponent(l.id)}/captions/${encodeURIComponent(t.language)}`,
            }));

            previewLessons.push({
              lessonVersionId: l.id,
              type: l.type,
              title: l.title,
              articleContent: l.type === 'ARTICLE' ? sanitizeArticlePreview(l.content) : undefined,
              mediaDeliveryPath: l.type === 'VIDEO' ? `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/lessons/${encodeURIComponent(l.id)}` : undefined,
              captions: captions.length > 0 ? captions : undefined,
            });
          }
        }
      } else if (selector.kind === 'RESOURCE' && targetResource) {
        if (isCourseFree) {
          previewResources.push({
            resourceKey: targetResource.key,
            title: targetResource.title,
            kind: targetResource.kind,
            ...(targetResource.mediaAssetId
              ? { deliveryPath: `/media/api/public/preview/course-versions/${encodeURIComponent(version.id)}/resources/${encodeURIComponent(targetResource.key)}` }
              : targetResource.uri ? { deliveryPath: targetResource.uri } : {}),
          });
        }
      }
    }

    const preview: CreatorResourcePreviewDescriptor = {
      selector,
      available: previewAvailable && (previewLessons.length > 0 || previewResources.length > 0),
      lessons: previewLessons,
      resources: previewResources,
    };

    return {
      publicView,
      preview,
      retainedDeliverable,
    };
  }

  async buildGenericManifest(versionId: string, traceId?: string): Promise<CourseVersionResourceManifest> {
    const version = await this.prisma.courseVersion.findUnique({
      where: { id: versionId },
      include: {
        course: {
          select: {
            id: true,
            slug: true,
            instructorId: true,
            status: true,
            saleStatus: true,
            servingStatus: true,
            discoveryStatus: true,
          },
        },
        sections: {
          orderBy: { order: 'asc' },
          include: {
            lessons: {
              orderBy: { order: 'asc' },
              select: { id: true, type: true, isFree: true, title: true },
            },
          },
        },
      },
    });

    if (!version || version.status === 'DRAFT' || !version.course) {
      throw new CreatorResourceResolverError('VERSION_NOT_FOUND', 404, 'Course version not found or not published');
    }

    const { course } = version;
    const courseCanServe = course.servingStatus === 'AVAILABLE';

    const currentPublished =
      version.status === 'PUBLISHED'
        ? await this.prisma.courseVersion.findFirst({
            where: { courseId: version.courseId, status: 'PUBLISHED' },
            orderBy: { versionNumber: 'desc' },
            select: { id: true },
          })
        : null;

    const currentOffer =
      version.status === 'PUBLISHED' &&
      currentPublished?.id === version.id &&
      course.status === 'PUBLISHED' &&
      course.discoveryStatus === 'VISIBLE' &&
      course.saleStatus === 'OPEN' &&
      courseCanServe;

    let creatorEligible = false;
    let eligibilityUnavailable = false;
    if (currentOffer) {
      const eligibility = await checkCreatorMutationEligibility(course.instructorId, 'CREATOR', traceId);
      creatorEligible = eligibility.allowed;
      eligibilityUnavailable = !eligibility.allowed && eligibility.statusCode === 503;
    }

    const newSelectable = currentOffer && creatorEligible;
    const retainedDeliverable = courseCanServe;
    const selectionReason = !currentOffer
      ? courseCanServe
        ? 'VERSION_NOT_CURRENT_OR_OFFER_CLOSED'
        : 'COURSE_UNAVAILABLE'
      : eligibilityUnavailable
        ? 'CREATOR_AUTH_UNAVAILABLE'
        : creatorEligible
          ? null
          : 'CREATOR_INELIGIBLE';

    const sections = version.sections.map((sec) => ({
      sectionVersionId: sec.id,
      lessonVersionIds: sec.lessons.map((l) => l.id),
    }));

    const isCourseFree = Number(version.price ?? 0) === 0;
    const lessons = version.sections.flatMap((sec) =>
      sec.lessons.map((l) => ({
        lessonVersionId: l.id,
        sectionVersionId: sec.id,
        type: l.type,
        isFree: Boolean(l.isFree || isCourseFree),
      })),
    );

    let resources: Array<{ resourceKey: string; kind: string; title: string }> = [];
    if (version.creatorContent) {
      const parsed = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      if (parsed.success) {
        resources = parsed.data.resources.map((r) => ({
          resourceKey: r.key,
          kind: r.kind,
          title: r.title,
        }));
      }
    }

    return {
      courseId: version.courseId,
      courseVersionId: version.id,
      versionNumber: version.versionNumber,
      publicationStatus: version.status,
      publishedAt: version.publishedAt?.toISOString?.() ?? null,
      slug: course.slug,
      priceVnd: Number(version.price ?? 0),
      saleStatus: course.saleStatus,
      servingStatus: course.servingStatus,
      discoveryStatus: course.discoveryStatus,
      newSelectable,
      retainedDeliverable,
      selectionReason,
      sections,
      lessons,
      resources,
    };
  }
}
