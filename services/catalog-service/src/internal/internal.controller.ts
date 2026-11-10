import { writeLegacyTranscript } from '../transcription/legacy-transcript-write.js';
import { z } from 'zod';
import crypto from 'node:crypto';
import { Controller, Get, HttpException, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { parseCreatorContentDocument, type ApiResponse, type ContributionSupportEvidence, type GoalPackLifecycleDto } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { logger } from '@lms/logger';
import { Prisma } from '../generated/prisma/index.js';
import { AuthGuard, InternalGuard, InternalScopes } from '@lms/nestjs-common';
import {
  computeContentHash,
  pickBestTranscript,
  pickBestVerbatimTranscript,
  type LessonForAiContext,
  type TranscriptCandidate,
} from '../lib/transcript-context.js';
import { buildLessonAiContext } from '../lib/lesson-ai-context.js';
import { canDeliverLearnerTranscript } from './transcript-entitlement.js';
import { replayEnrollmentCreatedEvent } from '../lib/kafka-consumer.js';
import { parseCreatorContributionMetadata } from '../goal-pack/contribution-metadata.js';
import { creatorContributionContentHash, validatedPublicContributionEditorialReview } from '../goal-pack/contribution-review.js';
import { CreatorContentSnapshotSchema } from '../modules/curriculum/domain/course-version.validator.js';
import { fetchInternalMediaReadiness } from '../lib/media-client.js';
import { checkLearnerEnrollmentVersion } from '../lib/learning-client.js';
import { checkCreatorMutationEligibility } from '../lib/auth-client.js';
import { CreatorResourceResolver, CreatorResourceResolverError } from '../modules/editorial-mapping/application/creator-resource-resolver.js';

type LessonTranscriptForContext = TranscriptCandidate & {
  lessonId?: string;
  durationSec?: number | null;
  confidence?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  generatedAt?: Date | null;
  videoHash?: string | null;
  jobId?: string | null;
};

type LessonAiContextRecord = LessonForAiContext & {
  chapter: {
    title: string;
    course: {
      id: string;
      title: string;
      description: string | null;
      level: string;
      category: { name: string } | null;
    };
  };
  transcripts: LessonTranscriptForContext[];
};

function buildLessonAiContextPayload(lesson: LessonAiContextRecord) {
  return buildLessonAiContext({
    id: lesson.id,
    title: lesson.title,
    content: lesson.content,
    videoUrl: lesson.videoUrl,
    sourceType: lesson.sourceType,
    duration: lesson.duration,
    courseId: lesson.chapter.course.id,
    chapterTitle: lesson.chapter.title,
    courseTitle: lesson.chapter.course.title,
    courseDescription: lesson.chapter.course.description,
    courseLevel: lesson.chapter.course.level,
    courseCategory: lesson.chapter.course.category?.name ?? null,
    transcripts: lesson.transcripts,
  });
}

function parseSubtitleTime(value: string): number {
  const normalized = value.trim().replace(',', '.');
  const parts = normalized.split(':');
  if (parts.length < 2) return 0;

  const seconds = Number(parts.pop() || 0);
  const minutes = Number(parts.pop() || 0);
  const hours = Number(parts.pop() || 0);
  return Math.max(0, hours * 3600 + minutes * 60 + seconds);
}

function parseSubtitleContent(raw: string): { fullText: string; segments: Array<{ start: number; end: number; text: string }> } {
  const blocks = raw.replace(/\r/g, '').split(/\n\s*\n/);
  const segments: Array<{ start: number; end: number; text: string }> = [];
  const plainText: string[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .filter((line) => line !== 'WEBVTT' && !/^\d+$/.test(line));

    if (lines.length === 0) continue;

    const timeIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeIndex >= 0) {
      const [startRaw, endRaw] = lines[timeIndex].split('-->').map((value) => value.trim().split(/\s+/)[0]);
      const text = lines.slice(timeIndex + 1).join(' ').trim();
      if (text) {
        segments.push({ start: parseSubtitleTime(startRaw || '0'), end: parseSubtitleTime(endRaw || '0'), text });
        plainText.push(text);
      }
      continue;
    }

    const text = lines.join(' ').trim();
    if (text) plainText.push(text);
  }

  return { fullText: plainText.join(' ').trim(), segments };
}

@Controller()
export class InternalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly creatorResourceResolver: CreatorResourceResolver,
  ) {}

  @Post('internal/dlq/replay')
  @UseGuards(InternalGuard)
  async replayDlqEvent(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body as { consumerId?: unknown; topic?: unknown; event?: unknown };
    if (body?.consumerId !== 'course-service.enrollment-count' || body.topic !== 'learning.enrollment.created') {
      const response: ApiResponse<null> = { success: false, code: 400, message: 'Yêu cầu phát lại sự kiện chưa hợp lệ. Vui lòng kiểm tra thông tin yêu cầu và thử lại.', data: null, trace_id: traceId };
      return res.status(400).json(response);
    }
    try {
      await replayEnrollmentCreatedEvent(this.prisma, body.event);
      const response: ApiResponse<{ replayed: true }> = { success: true, code: 200, message: 'Đã phát lại sự kiện thành công.', data: { replayed: true }, trace_id: traceId };
      return res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'CATALOG_DLQ_REPLAY_FAILED', traceId, topic: body.topic }, 'Internal Course Service DLQ replay failed');
      const response: ApiResponse<null> = { success: false, code: 500, message: 'Không thể phát lại sự kiện lúc này. Vui lòng thử lại sau.', data: null, trace_id: traceId };
      return res.status(500).json(response);
    }
  }

  /**
   * GET /internal/courses/:id — tra ve thong tin toi thieu de tinh gia.
   */
  @Get('internal/courses/:id')
  @UseGuards(InternalGuard)
  async getCourseByIdInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;

    try {
      const course = await this.prisma.course.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          slug: true,
          creatorResourceKind: true,
          price: true,
          status: true,
          saleStatus: true,
          servingStatus: true,
          instructorId: true,
          totalLessons: true,
          totalDuration: true,
          level: true,
          thumbnail: true,
          versions: {
            where: { status: 'PUBLISHED' },
            orderBy: { versionNumber: 'desc' },
            take: 1,
            select: { id: true, versionNumber: true },
          },
        },
      });

      if (!course) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (!['OPEN', 'STOPPED'].includes(course.saleStatus)) {
        const unavailable: ApiResponse<null> = {
          success: false, code: 503, message: 'Course sale status is unavailable', data: null, trace_id: traceId,
        };
        return res.status(503).json(unavailable);
      }
      if (!['AVAILABLE', 'UNAVAILABLE'].includes(course.servingStatus)) {
        const unavailable: ApiResponse<null> = {
          success: false, code: 503, message: 'Course serving status is unavailable', data: null, trace_id: traceId,
        };
        return res.status(503).json(unavailable);
      }

      const activeVersion = course.versions?.[0];
      const serializedCourse = {
        ...course,
        price: course.price.toNumber(),
        saleStatus: course.saleStatus,
        servingStatus: course.servingStatus,
        activeVersionId: activeVersion?.id ?? null,
        activeVersionNumber: activeVersion?.versionNumber ?? null,
      };

      const response: ApiResponse<typeof serializedCourse> = {
        success: true,
        code: 200,
        message: 'OK',
        data: serializedCourse,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getCourseByIdInternal error');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal Server Error',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  /**
   * Exact-version, sanitized Creator metadata for optional Learning path refs.
   * This projection never grants access or exposes resource bodies.
   */
  @Get('internal/courses/:id/creator-resources/:versionId')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getCreatorResourceManifest(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id: courseId, versionId } = req.params;
    try {
      const version = await this.prisma.courseVersion.findFirst({
        where: { id: versionId, courseId, status: { in: ['PUBLISHED', 'RETIRED'] } },
        select: {
          id: true, versionNumber: true, status: true, price: true, title: true, creatorContent: true,
          course: { select: {
            id: true, slug: true, instructorId: true, status: true,
            discoveryStatus: true, saleStatus: true, servingStatus: true,
          } },
        },
      });
      if (!version?.course) {
        return res.status(404).json({ success: false, code: 404, message: 'Published Course version not found', data: null, trace_id: traceId });
      }
      const { course } = version;
      if (!['PUBLISHED', 'RETIRED'].includes(version.status)
        || !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(course.status)
        || !['VISIBLE', 'REMOVED'].includes(course.discoveryStatus)
        || !['OPEN', 'STOPPED'].includes(course.saleStatus)
        || !['AVAILABLE', 'UNAVAILABLE'].includes(course.servingStatus)) {
        return res.status(503).json({ success: false, code: 503, message: 'Course resource lifecycle is unavailable', data: null, trace_id: traceId });
      }
      if (version.creatorContent === null || version.creatorContent === undefined) {
        return res.status(409).json({ success: false, code: 409, message: 'Course version does not support Creator resources', data: null, trace_id: traceId });
      }
      const rawPrice = version.price as unknown;
      if (rawPrice === null || rawPrice === undefined || typeof rawPrice === 'boolean'
        || (typeof rawPrice === 'string' && rawPrice.trim().length === 0)
        || !Number.isFinite(Number(rawPrice)) || Number(rawPrice) < 0) {
        return res.status(503).json({ success: false, code: 503, message: 'Course resource manifest is unavailable', data: null, trace_id: traceId });
      }
      const parsed = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      if (!parsed.success) {
        return res.status(503).json({ success: false, code: 503, message: 'Course resource manifest is unavailable', data: null, trace_id: traceId });
      }

      const currentPublished = version.status === 'PUBLISHED'
        ? await this.prisma.courseVersion.findFirst({
            where: { courseId, status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, select: { id: true },
          })
        : null;
      const courseCanServe = course.servingStatus === 'AVAILABLE';
      const currentOffer = version.status === 'PUBLISHED'
        && currentPublished?.id === version.id
        && course.status === 'PUBLISHED'
        && course.discoveryStatus === 'VISIBLE'
        && course.saleStatus === 'OPEN'
        && courseCanServe;
      let creatorEligible = false;
      let eligibilityUnavailable = false;
      if (currentOffer) {
        const eligibility = await checkCreatorMutationEligibility(course.instructorId, 'CREATOR', traceId);
        creatorEligible = eligibility.allowed;
        eligibilityUnavailable = !eligibility.allowed && eligibility.statusCode === 503;
      }

      const data = {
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
          resourceKey: resource.key,
          kind: resource.kind,
          title: resource.title,
          summary: safeCreatorResourceSummary(resource.description),
        })),
      };
      return res.status(200).json({ success: true, code: 200, message: 'Course resource manifest fetched', data, trace_id: traceId });
    } catch (error) {
      logger.warn({ error, courseId, versionId, traceId }, 'Course resource manifest unavailable');
      return res.status(503).json({ success: false, code: 503, message: 'Course resource manifest is temporarily unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/technology-opportunities/:id')
  @UseGuards(InternalGuard)
  async getTechnologyOpportunityInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const row = await this.prisma.technologyOpportunity.findFirst({
      where: {
        id: req.params.id,
        OR: [
          { status: 'PUBLISHED', isHidden: false },
          { status: 'ARCHIVED', contentType: 'INGESTED', ownerId: null },
        ],
      },
      select: { id: true, slug: true, title: true, sourceUrl: true, contentType: true, status: true, isHidden: true },
    });
    if (!row) return res.status(404).json({ success: false, code: 404, message: 'Technology opportunity not found', data: null, trace_id: traceId });
    const archived = row.status === 'ARCHIVED';
    if (!archived && (row.status !== 'PUBLISHED' || row.isHidden)) {
      return res.status(404).json({ success: false, code: 404, message: 'Technology opportunity not found', data: null, trace_id: traceId });
    }
    return res.status(200).json({
      success: true,
      code: 200,
      message: 'OK',
      data: { id: row.id, slug: row.slug, title: row.title, sourceUrl: row.sourceUrl, contentType: row.contentType, status: row.status, archived, availableForNewContext: !archived },
      trace_id: traceId,
    });
  }

  /** Exact immutable lesson content for local Companion resolution; private provider use stays disabled. */
  @Get('internal/course-versions/:courseVersionId/lessons/:lessonVersionId/companion-context')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getLessonCompanionContext(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { courseVersionId, lessonVersionId } = req.params;
    try {
      const lesson = await this.prisma.lessonVersion.findFirst({
        where: {
          id: lessonVersionId,
          sectionVersion: {
            courseVersionId,
            courseVersion: { status: { in: ['PUBLISHED', 'RETIRED'] }, course: { servingStatus: 'AVAILABLE' } },
          },
        },
        select: {
          id: true, stableLessonKey: true, title: true, type: true, content: true,
          sectionVersion: { select: { courseVersionId: true, courseVersion: { select: { courseId: true } } } },
        },
      });
      if (!lesson) return res.status(404).json({ success: false, code: 404, message: 'Lesson version not found', data: null, trace_id: traceId });

      let fragments: Array<{ locator: string; text: string; sourceKind: 'ARTICLE' | 'APPROVED_TRANSCRIPT'; artifactId: string; contentHash: string }> = [];
      if (lesson.type === 'ARTICLE' && lesson.content?.trim()) {
        fragments = [{ locator: 'article:body', text: lesson.content.slice(0, 4000), sourceKind: 'ARTICLE', artifactId: lesson.id, contentHash: computeContentHash(lesson.content) }];
      } else if (lesson.type === 'VIDEO') {
        const transcript = await this.prisma.lessonTranscript.findFirst({
          where: {
            lessonVersionId: lesson.id,
            contentKind: 'VERBATIM_TRANSCRIPT',
            status: 'READY',
            reviewStatus: 'APPROVED',
            sourceType: { not: 'AUTO_CONTEXT' },
            fullText: { not: null },
          },
          orderBy: [{ reviewedAt: 'desc' }, { createdAt: 'desc' }],
          select: { id: true, fullText: true, contentHash: true },
        });
        if (transcript?.fullText?.trim()) {
          fragments = [{
            locator: `transcript:${transcript.id}`,
            text: transcript.fullText.slice(0, 4000),
            sourceKind: 'APPROVED_TRANSCRIPT',
            artifactId: transcript.id,
            contentHash: transcript.contentHash || computeContentHash(transcript.fullText),
          }];
        }
      }

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Exact lesson context fetched',
        data: {
          courseId: lesson.sectionVersion.courseVersion.courseId,
          courseVersionId: lesson.sectionVersion.courseVersionId,
          lessonVersionId: lesson.id,
          stableLessonKey: lesson.stableLessonKey,
          title: lesson.title,
          kind: lesson.type,
          contentHash: computeContentHash(fragments.map((fragment) => fragment.contentHash).join('\n')),
          fragments,
          providerUse: { eligible: false, basisIds: [] },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, courseVersionId, lessonVersionId, traceId }, 'getLessonCompanionContext error');
      return res.status(503).json({ success: false, code: 503, message: 'Exact lesson context unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/course-versions/:id')
  @UseGuards(InternalGuard)
  async getCourseVersionInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;
    try {
      const version = await this.prisma.courseVersion.findUnique({
        where: { id },
        include: {
          sections: {
            orderBy: { order: 'asc' },
            include: { lessons: { orderBy: { order: 'asc' } } },
          },
        },
      });
      if (!version || version.status === 'DRAFT') {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Course version not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { ...version, price: Number(version.price) },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getCourseVersionInternal error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('internal/course-versions/:id/resource-manifest')
  @UseGuards(InternalGuard)
  async getCourseVersionResourceManifest(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;
    try {
      const manifest = await this.creatorResourceResolver.buildGenericManifest(id, traceId);
      const response: ApiResponse<typeof manifest> = {
        success: true,
        code: 200,
        message: 'Course version resource manifest fetched',
        data: manifest,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err: any) {
      if (err instanceof CreatorResourceResolverError) {
        const response: ApiResponse<null> = {
          success: false,
          code: err.statusCode,
          message: err.message,
          data: null,
          trace_id: traceId,
        };
        return res.status(err.statusCode).json(response);
      }
      logger.error({ err, id }, 'getCourseVersionResourceManifest error');
      const response: ApiResponse<null> = {
        success: false,
        code: 503,
        message: 'Course version resource manifest unavailable',
        data: null,
        trace_id: traceId,
      };
      return res.status(503).json(response);
    }
  }

  @Get('internal/media-assets/:id/course-versions')
  @UseGuards(InternalGuard)
  async getCourseVersionsForMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const versions = await this.prisma.lessonVersion.findMany({
      where: {
        mediaAssetId: req.params.id,
        sectionVersion: { courseVersion: { status: { in: ['PUBLISHED', 'RETIRED'] } } },
      },
      select: {
        isFree: true,
        sectionVersion: {
          select: { courseVersion: { select: {
            id: true,
            courseId: true,
            status: true,
            course: { select: { servingStatus: true } },
          } } },
        },
      },
    });
    const byVersionId = new Map(versions.map(({ isFree, sectionVersion }) => {
      const version = sectionVersion.courseVersion;
      return [version.id, {
        courseId: version.courseId,
        courseVersionId: version.id,
        servingStatus: version.course.servingStatus,
        publicationStatus: version.status,
        ...(isFree ? { isFree: true } : {}),
      }] as const;
    }));
    const resourceVersions = await this.prisma.courseVersion.findMany({
      where: {
        status: { in: ['PUBLISHED', 'RETIRED'] },
        creatorContent: { path: ['resources'], array_contains: [{ mediaAssetId: req.params.id }] },
      },
      select: { id: true, courseId: true, status: true, creatorContent: true, course: { select: { servingStatus: true } } },
    });
    for (const version of resourceVersions) {
      const manifest = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      if (manifest.success && manifest.data.resources.some((resource) => resource.mediaAssetId === req.params.id)) {
        byVersionId.set(version.id, {
          courseId: version.courseId,
          courseVersionId: version.id,
          servingStatus: version.course.servingStatus,
          publicationStatus: version.status,
        });
      }
    }
    const contentVersions = await this.prisma.courseVersion.findMany({
      where: {
        creatorResourceKind: 'CONTENT',
        status: { in: ['PUBLISHED', 'RETIRED'] },
        OR: [
          { creatorContentDocument: { path: ['lesson', 'source', 'mediaAssetId'], equals: req.params.id } },
          { creatorContentDocument: { path: ['attachments'], array_contains: [{ mediaAssetId: req.params.id }] } },
          { creatorContentDocument: { path: ['practice'], array_contains: [{ starterMaterials: [{ mediaAssetId: req.params.id }] }] } },
        ],
      },
      select: { id: true, courseId: true, status: true, price: true, creatorContentDocument: true, course: { select: { servingStatus: true } } },
    });
    for (const version of contentVersions) {
      let document;
      try {
        document = parseCreatorContentDocument(version.creatorContentDocument);
      } catch {
        continue;
      }
      const lessonSourceId = document.lesson.format === 'ARTICLE' && document.lesson.source.kind === 'PDF'
        ? document.lesson.source.mediaAssetId
        : null;
      const attachmentMediaIds = document.attachments.map((attachment) => attachment.mediaAssetId);
      const practiceSourceIds = document.practice.flatMap((practice) => practice.starterMaterials.map((material) => material.mediaAssetId));
      if (lessonSourceId !== req.params.id && !attachmentMediaIds.includes(req.params.id) && !practiceSourceIds.includes(req.params.id)) continue;
      byVersionId.set(version.id, {
        courseId: version.courseId,
        courseVersionId: version.id,
        servingStatus: version.course.servingStatus,
        publicationStatus: version.status,
        ...(Number(version.price) === 0 ? { isFree: true } : {}),
      });
    }
    return res.status(200).json({
      success: true, code: 200, message: 'Media course versions fetched',
      data: { versions: [...byVersionId.values()] }, trace_id: traceId,
    });
  }

  @Get('internal/lessons/:id/preview-verification')
  @UseGuards(InternalGuard)
  async getLessonPreviewVerification(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;
    try {
      const lessonVersion = await this.prisma.lessonVersion.findUnique({
        where: { id },
        include: {
          sectionVersion: {
            include: {
              courseVersion: {
                include: {
                  course: {
                    select: {
                      id: true,
                      status: true,
                      discoveryStatus: true,
                      servingStatus: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (lessonVersion) {
        const { courseVersion } = lessonVersion.sectionVersion;
        const { course } = courseVersion;
        const isCourseFree = Number(courseVersion.price ?? 0) === 0;
        const isAllowed =
          courseVersion.status === 'PUBLISHED' &&
          course.status === 'PUBLISHED' &&
          course.discoveryStatus === 'VISIBLE' &&
          course.servingStatus === 'AVAILABLE' &&
          Boolean(lessonVersion.isFree || isCourseFree);

        if (!isAllowed) {
          return res.status(403).json({
            success: false,
            code: 403,
            message: 'Lesson preview is not available',
            data: null,
            trace_id: traceId,
          });
        }

        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Lesson preview authorized',
          data: {
            allowed: true,
            mediaAssetId: lessonVersion.mediaAssetId,
            type: lessonVersion.type,
            videoUrl: lessonVersion.videoUrl,
          },
          trace_id: traceId,
        });
      }

      const baseLesson = await this.prisma.lesson.findUnique({
        where: { id },
        include: {
          chapter: {
            include: {
              course: {
                select: {
                  id: true,
                  status: true,
                  discoveryStatus: true,
                  servingStatus: true,
                  price: true,
                },
              },
            },
          },
        },
      });

      if (baseLesson) {
        const { course } = baseLesson.chapter;
        const isCourseFree = Number(course.price ?? 0) === 0;
        const isAllowed =
          course.status === 'PUBLISHED' &&
          course.discoveryStatus === 'VISIBLE' &&
          course.servingStatus === 'AVAILABLE' &&
          Boolean(baseLesson.isFree || isCourseFree);

        if (!isAllowed) {
          return res.status(403).json({
            success: false,
            code: 403,
            message: 'Lesson preview is not available',
            data: null,
            trace_id: traceId,
          });
        }

        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Lesson preview authorized',
          data: {
            allowed: true,
            mediaAssetId: null,
            type: baseLesson.sourceType === 'UPLOAD' || Boolean(baseLesson.videoUrl) ? 'VIDEO' : 'ARTICLE',
            videoUrl: baseLesson.videoUrl,
          },
          trace_id: traceId,
        });
      }

      return res.status(404).json({
        success: false,
        code: 404,
        message: 'Lesson not found',
        data: null,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, id }, 'getLessonPreviewVerification error');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Preview verification unavailable',
        data: null,
        trace_id: traceId,
      });
    }
  }

  /** Exact-version free selector proof consumed by Media before serving preview bytes. */
  @Get('internal/course-versions/:versionId/free-preview-proof')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getExactFreePreviewProof(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { versionId } = req.params;
    const selectorType = String(req.query.selectorType ?? '').toUpperCase();
    const selectorId = String(req.query.selectorId ?? '');
    if (!['LESSON', 'RESOURCE'].includes(selectorType) || !selectorId) {
      return res.status(400).json({ success: false, code: 400, message: 'A valid selectorType and selectorId are required', data: null, trace_id: traceId });
    }
    try {
      const version = await this.prisma.courseVersion.findFirst({
        where: { id: versionId },
        select: {
          id: true, courseId: true, status: true, price: true, creatorContent: true,
          course: { select: { id: true, status: true, discoveryStatus: true, servingStatus: true, instructorId: true } },
        },
      });
      if (!version || version.courseId !== version.course.id) {
        return res.status(404).json({ success: false, code: 404, message: 'Course version not found', data: null, trace_id: traceId });
      }
      if (version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED'
        || version.course.discoveryStatus !== 'VISIBLE' || version.course.servingStatus !== 'AVAILABLE') {
        return res.status(403).json({ success: false, code: 403, message: 'Free preview is not available', data: null, trace_id: traceId });
      }

      let mediaAssetId: string | null = null;
      let mediaType: 'VIDEO' | 'DOCUMENT' | null = null;
      let expectedLessonId: string | null = null;
      if (selectorType === 'LESSON') {
        const lesson = await this.prisma.lessonVersion.findFirst({
          where: { id: selectorId, sectionVersion: { courseVersionId: version.id } },
          select: { id: true, stableLessonKey: true, type: true, mediaAssetId: true, isFree: true },
        });
        if (!lesson || !(lesson.isFree || Number(version.price) === 0)) {
          return res.status(403).json({ success: false, code: 403, message: 'Free preview is not available', data: null, trace_id: traceId });
        }
        expectedLessonId = lesson.stableLessonKey.startsWith('lesson:')
          ? lesson.stableLessonKey.slice('lesson:'.length)
          : null;
        if (lesson.mediaAssetId && lesson.type !== 'VIDEO') {
          return res.status(403).json({ success: false, code: 403, message: 'Free preview media is not available', data: null, trace_id: traceId });
        }
        mediaAssetId = lesson.mediaAssetId;
        mediaType = lesson.type === 'VIDEO' && mediaAssetId ? 'VIDEO' : null;
      } else {
        const manifest = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
        const resource = manifest.success ? manifest.data.resources.find((item) => item.key === selectorId) : null;
        if (!resource || Number(version.price) !== 0) {
          return res.status(403).json({ success: false, code: 403, message: 'Free preview is not available', data: null, trace_id: traceId });
        }
        mediaAssetId = resource.mediaAssetId ?? null;
        mediaType = mediaAssetId ? 'DOCUMENT' : null;
      }
      if (mediaAssetId && mediaType) {
        const readiness = await fetchInternalMediaReadiness([mediaAssetId], traceId);
        const media = readiness.get(mediaAssetId);
        if (!media || media.type !== mediaType || !['UPLOADED', 'PROCESSED'].includes(media.status)
          || media.accessClass !== 'COURSE_CONTENT' || media.courseId !== version.courseId
          || media.lessonId !== expectedLessonId || media.uploaderId !== version.course.instructorId) {
          return res.status(403).json({ success: false, code: 403, message: 'Free preview media is not available', data: null, trace_id: traceId });
        }
      }
      const data = {
        courseVersionId: version.id,
        courseId: version.courseId,
        selectorType,
        selectorId,
        access: 'FREE' as const,
        publicationStatus: version.status,
        servingStatus: version.course.servingStatus,
        mediaAssetId,
        mediaType,
      };
      return res.status(200).json({ success: true, code: 200, message: 'Exact free preview verified', data, trace_id: traceId });
    } catch (error) {
      logger.warn({ error, versionId, selectorType, selectorId, traceId }, 'Exact free preview proof unavailable');
      return res.status(503).json({ success: false, code: 503, message: 'Free preview verification unavailable', data: null, trace_id: traceId });
    }
  }

  /** Approved captions bound to one exact published CourseVersion and LessonVersion. */
  @Get('internal/course-versions/:versionId/lessons/:lessonVersionId/free-preview-captions/:language')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getExactFreePreviewCaptions(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { versionId, lessonVersionId, language } = req.params;
    try {
      const lesson = await this.prisma.lessonVersion.findFirst({
        where: {
          id: lessonVersionId,
          sectionVersion: {
            courseVersionId: versionId,
            courseVersion: {
              status: 'PUBLISHED',
              course: { status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
            },
          },
        },
        select: { id: true, isFree: true, sectionVersion: { select: { courseVersion: { select: { price: true } } } } },
      });
      if (!lesson || !(lesson.isFree || Number(lesson.sectionVersion.courseVersion.price) === 0)) {
        return res.status(403).json({ success: false, code: 403, message: 'Captions preview is not available', data: null, trace_id: traceId });
      }
      const transcript = await this.prisma.lessonTranscript.findFirst({
        where: { lessonVersionId: lesson.id, language, contentKind: 'VERBATIM_TRANSCRIPT', status: 'READY', reviewStatus: 'APPROVED' },
        select: { fullText: true, segments: true, language: true },
      });
      if (!transcript) {
        return res.status(404).json({ success: false, code: 404, message: 'Captions not found', data: null, trace_id: traceId });
      }
      return res.status(200).json({ success: true, code: 200, message: 'Captions fetched', data: { courseVersionId: versionId, lessonVersionId: lesson.id, ...transcript }, trace_id: traceId });
    } catch (error) {
      logger.warn({ error, versionId, lessonVersionId, language, traceId }, 'Exact free preview captions unavailable');
      return res.status(503).json({ success: false, code: 503, message: 'Preview captions unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/lessons/:id/preview-captions/:language')
  @UseGuards(InternalGuard)
  async getLessonPreviewCaptions(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id, language } = req.params;
    try {
      const lessonVersion = await this.prisma.lessonVersion.findUnique({
        where: { id },
        include: {
          sectionVersion: {
            include: {
              courseVersion: {
                include: {
                  course: {
                    select: {
                      status: true,
                      discoveryStatus: true,
                      servingStatus: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      let isAllowed = false;
      if (lessonVersion) {
        const { courseVersion } = lessonVersion.sectionVersion;
        const { course } = courseVersion;
        const isCourseFree = Number(courseVersion.price ?? 0) === 0;
        isAllowed =
          courseVersion.status === 'PUBLISHED' &&
          course.status === 'PUBLISHED' &&
          course.discoveryStatus === 'VISIBLE' &&
          course.servingStatus === 'AVAILABLE' &&
          Boolean(lessonVersion.isFree || isCourseFree);
      }

      if (!isAllowed) {
        return res.status(403).json({
          success: false,
          code: 403,
          message: 'Captions preview is not available',
          data: null,
          trace_id: traceId,
        });
      }

      const transcript = await this.prisma.lessonTranscript.findFirst({
        where: {
          lessonVersionId: id,
          language,
          contentKind: 'VERBATIM_TRANSCRIPT',
          reviewStatus: 'APPROVED',
        },
        select: {
          fullText: true,
          segments: true,
          language: true,
        },
      });

      if (!transcript) {
        return res.status(404).json({
          success: false,
          code: 404,
          message: 'Captions not found',
          data: null,
          trace_id: traceId,
        });
      }

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Captions fetched',
        data: transcript,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, id, language }, 'getLessonPreviewCaptions error');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Preview captions unavailable',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('internal/resources/:key/preview-verification')
  @UseGuards(InternalGuard)
  async getResourcePreviewVerification(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { key } = req.params;
    try {
      const publishedVersions = await this.prisma.courseVersion.findMany({
        where: {
          status: 'PUBLISHED',
          course: {
            status: 'PUBLISHED',
            discoveryStatus: 'VISIBLE',
            servingStatus: 'AVAILABLE',
          },
        },
        select: {
          price: true,
          creatorContent: true,
        },
      });

      for (const pv of publishedVersions) {
        if (!pv.creatorContent) continue;
        const parsed = CreatorContentSnapshotSchema.safeParse(pv.creatorContent);
        if (!parsed.success) continue;
        const found = parsed.data.resources.find((r) => r.key === key);
        if (found) {
          const isCourseFree = Number(pv.price ?? 0) === 0;
          if (isCourseFree) {
            return res.status(200).json({
              success: true,
              code: 200,
              message: 'Resource preview authorized',
              data: {
                allowed: true,
                mediaAssetId: found.mediaAssetId ?? null,
                kind: found.kind,
                title: found.title,
              },
              trace_id: traceId,
            });
          }
        }
      }

      return res.status(403).json({
        success: false,
        code: 403,
        message: 'Resource preview is not available',
        data: null,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, key }, 'getResourcePreviewVerification error');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Resource preview verification unavailable',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Get('internal/goal-pack-versions/:id/lifecycle')
  @UseGuards(InternalGuard)
  async getGoalPackVersionLifecycle(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.id },
        select: { id: true, packId: true, title: true, version: true, status: true, withdrawalReason: true,
          changeSummary: true, replacementVersionId: true, pack: { select: { key: true } } },
      });
      if (!version) return res.status(404).json({ success: false, code: 404, message: 'Goal pack version not found', data: null, trace_id: traceId });
      if (!['DRAFT', 'PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(version.status)) return res.status(503).json({ success: false, code: 503, message: 'Unknown pack lifecycle', data: null, trace_id: traceId });
      const select = { id: true, title: true, version: true, status: true } as const;
      const recorded = version.replacementVersionId ? await this.prisma.goalLearningPackVersion.findFirst({
        where: { id: version.replacementVersionId, packId: version.packId }, select,
      }) : null;
      const replacement = ['WITHDRAWN', 'RETIRED'].includes(version.status)
        && version.replacementVersionId
        && recorded?.id !== version.id
        ? recorded
        : null;
      const data: GoalPackLifecycleDto = {
        id: version.id, packKey: version.pack.key, title: version.title, version: version.version, status: version.status as GoalPackLifecycleDto['status'],
        contentAvailable: ['PUBLISHED', 'RETIRED'].includes(version.status),
        reason: version.withdrawalReason?.trim() || version.changeSummary?.trim() || (version.status === 'WITHDRAWN' ? 'Nội dung đã được NexEdu rút khỏi phục vụ.' : version.status === 'RETIRED' ? 'Một phiên bản mới đã thay thế nội dung này.' : null),
        replacement: replacement ? {
          ...replacement,
          packKey: version.pack.key,
          status: replacement.status as GoalPackLifecycleDto['status'],
          contentAvailable: ['PUBLISHED', 'RETIRED'].includes(replacement.status),
        } : null,
      };
      return res.status(200).json({ success: true, code: 200, message: 'Goal pack lifecycle fetched', data, trace_id: traceId } satisfies ApiResponse<GoalPackLifecycleDto>);
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Course lifecycle unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/contribution-pack-versions/:id/support-evidence')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getContributionSupportEvidence(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const unitId = req.query.unitId;
    const userId = req.query.userId;
    const safeId = /^[A-Za-z0-9:_-]{1,160}$/;
    if (typeof unitId !== 'string' || !safeId.test(unitId) || typeof userId !== 'string' || !safeId.test(userId)
      || !safeId.test(req.params.id)) return res.status(400).json({ success: false, code: 400, message: 'Exact contribution context is invalid', data: null, trace_id: traceId });
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.id }, include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      if (!version || version.pack.isFoundation || !['DRAFT', 'PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(version.status)) {
        return res.status(404).json({ success: false, code: 404, message: 'Contribution revision not found', data: null, trace_id: traceId });
      }
      if (version.status === 'DRAFT' && version.pack.ownerId !== userId) return res.status(403).json({ success: false, code: 403, message: 'Private contribution context is not owned by the requester', data: null, trace_id: traceId });
      const unit = version.units.find(candidate => candidate.id === unitId);
      if (!unit || unit.courseId || unit.courseVersionId || unit.lessonVersionId) return res.status(409).json({ success: false, code: 409, message: 'Unit does not belong to this exact Course-free contribution revision', data: null, trace_id: traceId });
      const metadata = parseCreatorContributionMetadata(version.contributionMetadata);
        const data: ContributionSupportEvidence = {
          metadata,
        packVersionId: version.id, packKey: version.pack.key, version: version.version,
        title: version.title, status: version.status as ContributionSupportEvidence['status'], updatedAt: version.updatedAt.toISOString(),
        unitId: unit.id, unitKey: unit.key, unitTitle: unit.title, author: metadata?.author ?? null,
        contentHash: metadata ? creatorContributionContentHash(version) : null,
        contentAvailable: ['PUBLISHED', 'RETIRED'].includes(version.status),
      };
      return res.status(200).json({ success: true, code: 200, message: 'Exact contribution context verified', data, trace_id: traceId } satisfies ApiResponse<ContributionSupportEvidence>);
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Course contribution evidence is unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/goal-pack-versions/:id/snapshot')
  @UseGuards(InternalGuard)
  async getGoalPackVersionSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.id },
        include: {
          pack: { select: { key: true, title: true, isFoundation: true } },
          units: { orderBy: { order: 'asc' } },
        },
      });
      // Learning goals pin a pack version at activation time. A newer publish
      // retires the old version for discovery, but learners already on it must
      // still be able to finish. Explicit withdrawal is represented by a
      // missing/unsupported status and remains fail-closed.
      if (!version || !['PUBLISHED', 'RETIRED'].includes(version.status)) {
        return res.status(404).json({ success: false, code: 404, message: 'Available goal pack version not found', data: null, trace_id: traceId });
      }
      const contributionMetadata = parseCreatorContributionMetadata(version.contributionMetadata);
      const contributionReview = validatedPublicContributionEditorialReview(version);
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'OK',
        data: {
          id: version.id,
          packKey: version.pack.key,
          isFoundation: version.pack.isFoundation,
          title: version.title,
          description: version.description,
          goalId: version.goalId,
          version: version.version,
          status: version.status,
          publishedAt: version.publishedAt,
          targetClaims: version.targetClaims,
          requirements: version.requirements,
          prerequisites: version.prerequisites,
          sourceReferences: version.sourceReferences,
          contributionMetadata,
          contributionReview,
          units: version.units,
        },
        trace_id: traceId,
      });
    } catch {
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * GET /internal/courses/:id/curriculum
   */
  @Get('internal/courses/:id/curriculum')
  @UseGuards(InternalGuard)
  async getCourseCurriculumInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;

    try {
      const course = await this.prisma.course.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          description: true,
          level: true,
          category: { select: { name: true } },
          instructorId: true,
          chapters: {
            where: { lessons: { some: { isPublished: true } } },
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              order: true,
              lessons: {
                where: { isPublished: true },
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  title: true,
                  order: true,
                  content: true,
                  videoUrl: true,
                  sourceType: true,
                  duration: true,
                  isFree: true,
                },
              },
            },
          },
        },
      });

      if (!course) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Course not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<{
        id: string;
        title: string;
        description: string | null;
        level: string;
        category: string;
        instructorId: string;
        instructorName?: string;
        curriculum: typeof course.chapters;
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          id: course.id,
          title: course.title,
          description: course.description,
          level: course.level,
          category: course.category?.name || '',
          instructorId: course.instructorId,
          curriculum: course.chapters,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getCourseCurriculumInternal error');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal Server Error',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  /**
   * GET /internal/lessons/:id
   */
  @Get('internal/lessons/:id')
  @UseGuards(InternalGuard)
  async getLessonByIdInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;

    try {
      const lesson = await this.prisma.lesson.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          content: true,
          videoUrl: true,
          sourceType: true,
          duration: true,
          isFree: true,
          chapter: {
            select: { id: true, courseId: true },
          },
        },
      });

      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Lesson not found', data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const data = {
        id: lesson.id,
        title: lesson.title,
        content: lesson.content,
        videoUrl: lesson.videoUrl,
        sourceType: lesson.sourceType,
        duration: lesson.duration,
        isFree: lesson.isFree,
        chapterId: lesson.chapter.id,
        courseId: lesson.chapter.courseId,
      };

      const response: ApiResponse<typeof data> = {
        success: true, code: 200, message: 'OK', data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getLessonByIdInternal error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  /**
   * GET /internal/lessons/:id/ai-context-status
   */
  @Get('internal/lessons/:id/ai-context-status')
  @UseGuards(InternalGuard)
  async getLessonAiContextStatus(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;

    try {
      const lesson = await this.prisma.lesson.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          content: true,
          videoUrl: true,
          sourceType: true,
          duration: true,
          chapter: {
            select: {
              title: true,
              course: {
                select: { id: true, title: true, description: true, level: true, category: { select: { name: true } } },
              },
            },
          },
          transcripts: {
            orderBy: { updatedAt: 'desc' },
            take: 10,
            select: {
              id: true,
              lessonId: true,
              sourceType: true,
              contentKind: true,
              status: true,
              fullText: true,
              segments: true,
              language: true,
              contentHash: true,
              durationSec: true,
              confidence: true,
              errorCode: true,
              errorMessage: true,
              generatedAt: true,
              videoHash: true,
              jobId: true,
              updatedAt: true,
            },
          },
        },
      });

      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const context = buildLessonAiContextPayload(lesson);

      const response: ApiResponse<{
        available: boolean;
        resolution: 'VERBATIM_TRANSCRIPT' | 'CONTEXT_FALLBACK' | 'NONE';
        sources: Array<{
          kind: string;
          provenance: string;
          qualityState: string;
          artifactId?: string;
          contentHash?: string;
          language?: string | null;
        }>;
        transcriptStatus: string | null;
        contentLength?: number;
        fallbackUsed?: boolean;
        processing?: boolean;
        failedAutoStt?: boolean;
        reason?: string;
      }> = {
        success: true, code: 200, message: 'OK',
        data: {
          available: context.available,
          resolution: context.resolution,
          sources: context.sources,
          // Kept for internal status callers; null means no verbatim transcript
          // was selected and must not be read as a caption/transcript state.
          transcriptStatus: context.verbatimTranscript?.status ?? null,
          contentLength: context.contentLength,
          fallbackUsed: context.fallbackUsed,
          processing: context.processing,
          failedAutoStt: context.failedAutoStt,
          reason: context.reason,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getLessonAiContextStatus error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  /**
   * GET /internal/lessons/:id/ai-context
   */
  @Get('internal/lessons/:id/ai-context')
  @UseGuards(InternalGuard)
  async getLessonAiContext(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { id } = req.params;

    try {
      const lesson = await this.prisma.lesson.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          content: true,
          videoUrl: true,
          sourceType: true,
          duration: true,
          chapter: {
            select: {
              title: true,
              course: {
                select: { id: true, title: true, description: true, level: true, category: { select: { name: true } } },
              },
            },
          },
          transcripts: {
            orderBy: { updatedAt: 'desc' },
            take: 10,
            select: {
              id: true,
              lessonId: true,
              sourceType: true,
              contentKind: true,
              status: true,
              fullText: true,
              segments: true,
              language: true,
              contentHash: true,
              durationSec: true,
              confidence: true,
              errorCode: true,
              errorMessage: true,
              generatedAt: true,
              videoHash: true,
              jobId: true,
              updatedAt: true,
            },
          },
        },
      });

      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const context = buildLessonAiContextPayload(lesson);
      const response: ApiResponse<typeof context> = {
        success: true, code: 200, message: 'OK', data: context, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getLessonAiContext error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  /**
   * Helper shared implementation for getLessonTranscript
   */
  private async handleGetLessonTranscript(
    req: Request,
    res: Response,
    traceId: string,
    learnerDelivery = false,
    baseOnly = false,
  ): Promise<Response | void> {
    const { id } = req.params;
    try {
      const transcripts = await this.prisma.lessonTranscript.findMany({
        where: {
          lessonId: id,
          ...(learnerDelivery && typeof req.query.lessonVersionId === 'string'
            ? { lessonVersionId: req.query.lessonVersionId }
            : baseOnly ? { lessonVersionId: null } : {}),
        },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          lessonId: true,
          sourceType: true,
          contentKind: true,
          status: true,
          reviewStatus: true,
          reviewedAt: true,
          lessonVersionId: true,
          fullText: true,
          segments: true,
          language: true,
          durationSec: true,
          confidence: true,
          errorCode: true,
          errorMessage: true,
          generatedAt: true,
          videoHash: true,
          jobId: true,
          updatedAt: true,
        },
      });
      const transcript = learnerDelivery
        ? pickBestVerbatimTranscript(transcripts)
        : pickBestTranscript(transcripts);

      if (!transcript) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Transcript not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<typeof transcript> = {
        success: true, code: 200, message: 'OK', data: transcript, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getLessonTranscript error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('internal/lessons/:id/transcript')
  @UseGuards(InternalGuard)
  async getLessonTranscriptInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return this.handleGetLessonTranscript(req, res, traceId);
  }

  @Get('api/lessons/:id/transcript')
  @UseGuards(AuthGuard)
  async getLessonTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = req.user?.userId || '';
    const userRole = req.user?.userRole?.toLowerCase() || '';
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: req.params.id },
      select: { chapter: { select: { course: { select: { id: true, instructorId: true } } } } },
    });
    if (!lesson) {
      return res.status(404).json({ success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId });
    }
    const course = lesson.chapter.course;
    const privileged = userRole === 'admin' || course.instructorId === userId;
    const requestedVersionId = typeof req.query.lessonVersionId === 'string' ? req.query.lessonVersionId : null;
    if (!privileged && !requestedVersionId) {
      return res.status(400).json({ success: false, code: 400, message: 'lessonVersionId is required', data: null, trace_id: traceId });
    }
    const pinnedLesson = requestedVersionId
      ? await this.prisma.lessonVersion.findUnique({
          where: { id: requestedVersionId },
          select: { stableLessonKey: true, sectionVersion: { select: { courseVersionId: true, courseVersion: { select: { courseId: true } } } } },
        })
      : null;
    if (requestedVersionId && (!pinnedLesson
      || pinnedLesson.stableLessonKey !== `lesson:${req.params.id}`
      || pinnedLesson.sectionVersion.courseVersion.courseId !== course.id)) {
      return res.status(404).json({ success: false, code: 404, message: 'Lesson version not found', data: null, trace_id: traceId });
    }
    const localEntitlement = !privileged && requestedVersionId
      ? await canDeliverLearnerTranscript(this.prisma, {
          userId,
          courseId: course.id,
          lessonId: req.params.id,
          lessonVersionId: requestedVersionId,
        })
      : false;
    const learningEntitlement = !privileged && requestedVersionId && pinnedLesson && !localEntitlement
      ? await checkLearnerEnrollmentVersion({
          userId,
          courseId: course.id,
          courseVersionId: pinnedLesson.sectionVersion.courseVersionId,
        }, traceId)
      : false;
    const entitled = privileged || localEntitlement || learningEntitlement === true;
    if (!entitled) {
      return res.status(403).json({ success: false, code: 403, message: 'Enrollment is required', data: null, trace_id: traceId });
    }
    return this.handleGetLessonTranscript(req, res, traceId, !privileged, privileged);
  }

  @Get('api/lessons/:id/transcripts')
  @UseGuards(AuthGuard)
  async getLessonTranscripts(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = req.user?.userId || '';
    const userRole = req.user?.userRole?.toLowerCase() || '';
    const lessonId = req.params.id;
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { chapter: { select: { course: { select: { id: true, instructorId: true } } } } },
    });
    if (!lesson) {
      return res.status(404).json({ success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId });
    }

    const course = lesson.chapter.course;
    const privileged = userRole === 'admin' || course.instructorId === userId;
    const requestedVersionId = typeof req.query.lessonVersionId === 'string' ? req.query.lessonVersionId : null;
    if (!privileged && !requestedVersionId) {
      return res.status(400).json({ success: false, code: 400, message: 'lessonVersionId is required', data: null, trace_id: traceId });
    }
    try {
      const pinnedLesson = requestedVersionId
        ? await this.prisma.lessonVersion.findUnique({
            where: { id: requestedVersionId },
            select: { stableLessonKey: true, mediaAssetId: true, sectionVersion: { select: { courseVersionId: true, courseVersion: { select: { courseId: true } } } } },
          })
        : null;
      if (requestedVersionId && (!pinnedLesson
        || pinnedLesson.stableLessonKey !== `lesson:${lessonId}`
        || pinnedLesson.sectionVersion.courseVersion.courseId !== course.id)) {
        return res.status(404).json({ success: false, code: 404, message: 'Lesson version not found', data: null, trace_id: traceId });
      }

      const localEntitlement = !privileged && requestedVersionId
        ? await canDeliverLearnerTranscript(this.prisma, {
            userId,
            courseId: course.id,
            lessonId,
            lessonVersionId: requestedVersionId,
          })
        : false;
      const learningEntitlement = !privileged && requestedVersionId && pinnedLesson && !localEntitlement
        ? await checkLearnerEnrollmentVersion({
            userId,
            courseId: course.id,
            courseVersionId: pinnedLesson.sectionVersion.courseVersionId,
          }, traceId)
        : false;
      if (!privileged && !localEntitlement && learningEntitlement !== true) {
        return res.status(403).json({ success: false, code: 403, message: 'Enrollment is required', data: null, trace_id: traceId });
      }

      const rows = await this.prisma.lessonTranscript.findMany({
        where: {
          lessonId,
          ...(requestedVersionId
            ? {
                OR: [
                  { lessonVersionId: requestedVersionId },
                  ...(pinnedLesson?.mediaAssetId ? [{ mediaAssetId: pinnedLesson.mediaAssetId }] : []),
                ],
              }
            : { lessonVersionId: null }),
          contentKind: 'VERBATIM_TRANSCRIPT',
          status: 'READY',
          reviewStatus: 'APPROVED',
          fullText: { not: null },
        },
        orderBy: [{ language: 'asc' }, { updatedAt: 'desc' }],
        select: {
          id: true,
          sourceType: true,
          contentKind: true,
          status: true,
          reviewStatus: true,
          fullText: true,
          segments: true,
          language: true,
          lessonVersionId: true,
          mediaAssetId: true,
          updatedAt: true,
        },
      });
      const exactRows = rows.filter((row) => row.lessonVersionId === requestedVersionId);
      const sameMediaRows = pinnedLesson?.mediaAssetId
        ? rows.filter((row) => row.lessonVersionId !== requestedVersionId && row.mediaAssetId === pinnedLesson.mediaAssetId)
        : [];
      const languages = [...new Set([...exactRows, ...sameMediaRows].map((row) => row.language))];
      const transcripts = languages.flatMap((language) => {
        const exactTranscript = pickBestVerbatimTranscript(exactRows.filter((row) => row.language === language));
        const transcript = exactTranscript
          ?? pickBestVerbatimTranscript(sameMediaRows.filter((row) => row.language === language));
        return transcript && transcript.fullText
          ? [{ id: transcript.id, lessonVersionId: transcript.lessonVersionId, language, fullText: transcript.fullText, segments: transcript.segments }]
          : [];
      });
      return res.status(200).json({ success: true, code: 200, message: 'Approved transcripts fetched', data: transcripts, trace_id: traceId });
    } catch (error) {
      logger.error({ error, lessonId, requestedVersionId, traceId }, 'getLessonTranscripts error');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * Helper shared implementation for createManualTranscript
   */
  private async handleCreateManualTranscript(req: Request, res: Response, traceId: string): Promise<Response | void> {
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole;
    const { id } = req.params;

    try {
      const { fullText, segments, language } = z.object({
        fullText: z.string().trim().min(1).max(500_000),
        segments: z.array(z.object({ start: z.number().finite().min(0), end: z.number().finite().positive(), text: z.string().trim().min(1).max(2000) }).strict().refine(s => s.end > s.start)).max(10_000).optional(),
        language: z.string().regex(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/).max(35).optional(),
      }).passthrough().parse(req.body);

      if (!fullText || fullText.trim().length === 0) {
        const response: ApiResponse<null> = {
          success: false, code: 400, message: 'Transcript cannot be empty', data: null, trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      const lesson = await this.prisma.lesson.findUnique({
        where: { id },
        select: { id: true, chapter: { select: { course: { select: { instructorId: true } } } } },
      });

      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (lesson.chapter.course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const legacyCommand = z.object({ commandId: z.string().uuid().optional(), expectedRevision: z.number().int().nonnegative().optional() }).passthrough().parse(req.body);
      const transcript = await writeLegacyTranscript(this.prisma, { userId: instructorId, userRole: userRole || '', traceId }, id, { ...legacyCommand, operation: 'LEGACY_TRANSCRIPT_MANUAL', payload: req.body as Record<string, unknown> }, tx => tx.lessonTranscript.upsert({
        where: { id: `manual-${id}` },
        create: {
          id: `manual-${id}`,
          lessonId: id,
          sourceType: 'MANUAL',
          contentKind: 'VERBATIM_TRANSCRIPT',
          provider: 'manual',
          language: language || 'vi',
          status: 'READY',
          reviewStatus: 'PENDING',
          reviewedBy: null,
          reviewedAt: null,
          fullText,
          contentHash: computeContentHash(fullText),
          segments: segments === undefined ? Prisma.JsonNull : segments as Prisma.InputJsonValue,
          generatedAt: new Date(),
        },
        update: {
          sourceType: 'MANUAL',
          contentKind: 'VERBATIM_TRANSCRIPT',
          provider: 'manual',
          language: language || 'vi',
          status: 'READY',
          reviewStatus: 'PENDING',
          reviewedBy: null,
          reviewedAt: null,
          fullText,
          contentHash: computeContentHash(fullText),
          segments: segments === undefined ? Prisma.JsonNull : segments as Prisma.InputJsonValue,
          generatedAt: new Date(),
        },
      }));

      logger.info({ lessonId: id, instructorId, traceId }, 'Manual transcript created');

      const response: ApiResponse<typeof transcript> = {
        success: true, code: 201, message: 'Manual transcript saved', data: transcript, trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof HttpException || err instanceof z.ZodError) {
        const code = err instanceof HttpException ? err.getStatus() : 400;
        return res.status(code).json({ success: false, code, message: err instanceof z.ZodError ? 'Invalid transcript input' : err.message, data: null, trace_id: traceId });
      }
      logger.error({ lessonId: id }, 'createManualTranscript error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post('internal/lessons/:id/transcript/manual')
  @UseGuards(InternalGuard)
  async createManualTranscriptInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return this.handleCreateManualTranscript(req, res, traceId);
  }

  @Post('api/lessons/:id/transcript/manual')
  @UseGuards(AuthGuard)
  async createManualTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    return this.handleCreateManualTranscript(req, res, traceId);
  }

  /**
   * Helper shared implementation for createSubtitleTranscript
   */
  private async handleCreateSubtitleTranscript(req: Request, res: Response, traceId: string): Promise<Response | void> {
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole;
    const { id } = req.params;

    try {
      const { subtitleText, fullText, language, fileName } = z.object({
        subtitleText: z.string().max(1_000_000).optional(), fullText: z.string().max(1_000_000).optional(),
        language: z.string().regex(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/).max(35).optional(), fileName: z.string().max(255).optional(),
      }).passthrough().parse(req.body);
      const rawSubtitle = (subtitleText ?? fullText ?? '').trim();

      if (!rawSubtitle) {
        const response: ApiResponse<null> = {
          success: false, code: 400, message: 'Subtitle content cannot be empty', data: null, trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      const lesson = await this.prisma.lesson.findUnique({
        where: { id },
        select: { id: true, chapter: { select: { course: { select: { instructorId: true } } } } },
      });

      if (!lesson) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (lesson.chapter.course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const parsed = parseSubtitleContent(rawSubtitle);
      if (!parsed.fullText) {
        const response: ApiResponse<null> = {
          success: false, code: 400, message: 'Subtitle has no readable text', data: null, trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      const legacyCommand = z.object({ commandId: z.string().uuid().optional(), expectedRevision: z.number().int().nonnegative().optional() }).passthrough().parse(req.body);
      const transcript = await writeLegacyTranscript(this.prisma, { userId: instructorId, userRole: userRole || '', traceId }, id, { ...legacyCommand, operation: 'LEGACY_TRANSCRIPT_SUBTITLE', payload: req.body as Record<string, unknown> }, tx => tx.lessonTranscript.upsert({
        where: { id: `subtitle-${id}` },
        create: {
          id: `subtitle-${id}`,
          lessonId: id,
          sourceType: 'SUBTITLE_UPLOAD',
          contentKind: 'VERBATIM_TRANSCRIPT',
          provider: fileName ? `subtitle-upload:${fileName}` : 'subtitle-upload',
          language: language || 'vi',
          status: 'READY',
          reviewStatus: 'PENDING',
          reviewedBy: null,
          reviewedAt: null,
          fullText: parsed.fullText,
          segments: parsed.segments as Prisma.InputJsonValue,
          contentHash: computeContentHash(parsed.fullText),
          generatedAt: new Date(),
        },
        update: {
          sourceType: 'SUBTITLE_UPLOAD',
          contentKind: 'VERBATIM_TRANSCRIPT',
          provider: fileName ? `subtitle-upload:${fileName}` : 'subtitle-upload',
          language: language || 'vi',
          status: 'READY',
          reviewStatus: 'PENDING',
          reviewedBy: null,
          reviewedAt: null,
          fullText: parsed.fullText,
          segments: parsed.segments as Prisma.InputJsonValue,
          contentHash: computeContentHash(parsed.fullText),
          errorCode: null,
          errorMessage: null,
          generatedAt: new Date(),
        },
      }));

      logger.info({ lessonId: id, instructorId, traceId }, 'Subtitle transcript created');

      const response: ApiResponse<typeof transcript> = {
        success: true, code: 201, message: 'Subtitle transcript saved', data: transcript, trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof HttpException || err instanceof z.ZodError) {
        const code = err instanceof HttpException ? err.getStatus() : 400;
        return res.status(code).json({ success: false, code, message: err instanceof z.ZodError ? 'Invalid transcript input' : err.message, data: null, trace_id: traceId });
      }
      logger.error({ lessonId: id }, 'createSubtitleTranscript error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post('internal/lessons/:id/transcript/subtitle')
  @UseGuards(InternalGuard)
  async createSubtitleTranscriptInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return this.handleCreateSubtitleTranscript(req, res, traceId);
  }

  @Post('api/lessons/:id/transcript/subtitle')
  @UseGuards(AuthGuard)
  async createSubtitleTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    return this.handleCreateSubtitleTranscript(req, res, traceId);
  }

  @Post('api/lessons/:id/transcript/review')
  @UseGuards(AuthGuard)
  async reviewTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const reviewerId = req.user?.userId || '';
    const userRole = req.user?.userRole?.toLowerCase() || '';
    const { id } = req.params;
    const { transcriptId, decision } = req.body as { transcriptId?: string; decision?: string };
    if (!transcriptId || !['APPROVED', 'REJECTED'].includes(decision || '')) {
      return res.status(400).json({ success: false, code: 400, message: 'transcriptId and APPROVED|REJECTED decision are required', data: null, trace_id: traceId });
    }
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      select: { chapter: { select: { course: { select: { instructorId: true } } } } },
    });
    if (!lesson) return res.status(404).json({ success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId });
    if (userRole !== 'admin' && lesson.chapter.course.instructorId !== reviewerId) {
      return res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId });
    }
    const transcript = await this.prisma.lessonTranscript.findFirst({ where: { id: transcriptId, lessonId: id, lessonVersionId: null } });
    if (!transcript || transcript.contentKind !== 'VERBATIM_TRANSCRIPT' || transcript.status !== 'READY') {
      return res.status(409).json({ success: false, code: 409, message: 'Only ready verbatim transcripts can be reviewed', data: null, trace_id: traceId });
    }
    const legacyCommand = z.object({ commandId: z.string().uuid().optional(), expectedRevision: z.number().int().nonnegative().optional() }).passthrough().parse(req.body);
    const updated = await writeLegacyTranscript(this.prisma, { userId: reviewerId, userRole, traceId }, id, { ...legacyCommand, operation: 'LEGACY_TRANSCRIPT_REVIEW', payload: req.body as Record<string, unknown> }, tx => tx.lessonTranscript.update({
      where: { id: transcript.id },
      data: { reviewStatus: decision!, reviewedBy: reviewerId, reviewedAt: new Date() },
    }));
    return res.status(200).json({ success: true, code: 200, message: `Transcript ${decision?.toLowerCase()}`, data: updated, trace_id: traceId });
  }

  /**
   * GET /internal/instructors/:instructorId/courses
   */
  @Get('internal/instructors/:instructorId/courses')
  @UseGuards(InternalGuard)
  async getInstructorCourseIdsInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { instructorId } = req.params;

    try {
      const courses = await this.prisma.course.findMany({
        where: { instructorId },
        select: {
          id: true, title: true, slug: true, creatorResourceKind: true, status: true, servingStatus: true,
          versions: { where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1, select: { id: true } },
        },
      });

      const data = {
        courseIds: courses.map((c) => c.id),
        courses: courses.map(({ versions, ...course }) => ({ ...course, activeVersionId: versions[0]?.id ?? null })),
      };

      const response: ApiResponse<typeof data> = {
        success: true, code: 200, message: 'OK', data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, instructorId }, 'getInstructorCourseIdsInternal error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }
}

function safeCreatorResourceSummary(value: string | undefined): string | null {
  if (!value) return null;
  const summary = value
    .replace(/\[[^\]]*\]\(\s*https?:\/\/[^)]+\)/gi, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
  return summary || null;
}
