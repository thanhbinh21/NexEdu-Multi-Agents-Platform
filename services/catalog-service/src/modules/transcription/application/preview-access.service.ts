import { Injectable } from '@nestjs/common';
import { logger } from '@lms/logger';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { fetchInternalMediaReadiness } from '../../../infrastructure/clients/media-client.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';

export type PreviewAccessResult = { statusCode: number; message: string; data: unknown | null };

@Injectable()
export class PreviewAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async verifyLessonPreview(id: string, traceId: string): Promise<PreviewAccessResult> {
    try {
      const lessonVersion = await this.prisma.lessonVersion.findUnique({
        where: { id },
        include: {
          sectionVersion: {
            include: {
              courseVersion: {
                include: { course: { select: { id: true, status: true, discoveryStatus: true, servingStatus: true } } },
              },
            },
          },
        },
      });
      if (lessonVersion) {
        const { courseVersion } = lessonVersion.sectionVersion;
        const { course } = courseVersion;
        const isCourseFree = Number(courseVersion.price ?? 0) === 0;
        const allowed = courseVersion.status === 'PUBLISHED' && course.status === 'PUBLISHED'
          && course.discoveryStatus === 'VISIBLE' && course.servingStatus === 'AVAILABLE'
          && Boolean(lessonVersion.isFree || isCourseFree);
        return allowed
          ? { statusCode: 200, message: 'Lesson preview authorized', data: { allowed: true, mediaAssetId: lessonVersion.mediaAssetId, type: lessonVersion.type, videoUrl: lessonVersion.videoUrl } }
          : { statusCode: 403, message: 'Lesson preview is not available', data: null };
      }
      const baseLesson = await this.prisma.lesson.findUnique({
        where: { id },
        include: {
          chapter: {
            include: { course: { select: { id: true, status: true, discoveryStatus: true, servingStatus: true, price: true } } },
          },
        },
      });
      if (baseLesson) {
        const { course } = baseLesson.chapter;
        const allowed = course.status === 'PUBLISHED' && course.discoveryStatus === 'VISIBLE'
          && course.servingStatus === 'AVAILABLE' && Boolean(baseLesson.isFree || Number(course.price ?? 0) === 0);
        return allowed
          ? { statusCode: 200, message: 'Lesson preview authorized', data: { allowed: true, mediaAssetId: null, type: baseLesson.sourceType === 'UPLOAD' || Boolean(baseLesson.videoUrl) ? 'VIDEO' : 'ARTICLE', videoUrl: baseLesson.videoUrl } }
          : { statusCode: 403, message: 'Lesson preview is not available', data: null };
      }
      return { statusCode: 404, message: 'Lesson not found', data: null };
    } catch {
      logger.error({ errorCode: 'LESSON_PREVIEW_UNAVAILABLE', id, traceId }, 'getLessonPreviewVerification failed');
      return { statusCode: 503, message: 'Preview verification unavailable', data: null };
    }
  }

  async getLessonPreviewCaptions(id: string, language: string, traceId: string): Promise<PreviewAccessResult> {
    try {
      const lessonVersion = await this.prisma.lessonVersion.findUnique({
        where: { id },
        include: {
          sectionVersion: {
            include: {
              courseVersion: {
                include: { course: { select: { status: true, discoveryStatus: true, servingStatus: true } } },
              },
            },
          },
        },
      });
      if (!lessonVersion) return { statusCode: 403, message: 'Captions preview is not available', data: null };
      const { courseVersion } = lessonVersion.sectionVersion;
      const { course } = courseVersion;
      const allowed = courseVersion.status === 'PUBLISHED' && course.status === 'PUBLISHED'
        && course.discoveryStatus === 'VISIBLE' && course.servingStatus === 'AVAILABLE'
        && Boolean(lessonVersion.isFree || Number(courseVersion.price ?? 0) === 0);
      if (!allowed) return { statusCode: 403, message: 'Captions preview is not available', data: null };
      const transcript = await this.prisma.lessonTranscript.findFirst({
        where: { lessonVersionId: id, language, contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] }, reviewStatus: 'APPROVED' },
        select: { fullText: true, segments: true, language: true },
      });
      return transcript
        ? { statusCode: 200, message: 'Captions fetched', data: transcript }
        : { statusCode: 404, message: 'Captions not found', data: null };
    } catch {
      logger.error({ errorCode: 'PREVIEW_CAPTIONS_UNAVAILABLE', id, language, traceId }, 'getLessonPreviewCaptions failed');
      return { statusCode: 503, message: 'Preview captions unavailable', data: null };
    }
  }

  async verifyResourcePreview(key: string, traceId: string): Promise<PreviewAccessResult> {
    try {
      const publishedVersions = await this.prisma.courseVersion.findMany({
        where: { status: 'PUBLISHED', course: { status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' } },
        select: { price: true, creatorContent: true },
      });
      for (const version of publishedVersions) {
        if (!version.creatorContent) continue;
        const parsed = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
        if (!parsed.success) continue;
        const resource = parsed.data.resources.find((item) => item.key === key);
        if (resource && Number(version.price ?? 0) === 0) {
          return { statusCode: 200, message: 'Resource preview authorized', data: { allowed: true, mediaAssetId: resource.mediaAssetId ?? null, kind: resource.kind, title: resource.title } };
        }
      }
      return { statusCode: 403, message: 'Resource preview is not available', data: null };
    } catch {
      logger.error({ errorCode: 'RESOURCE_PREVIEW_UNAVAILABLE', key, traceId }, 'getResourcePreviewVerification failed');
      return { statusCode: 503, message: 'Resource preview verification unavailable', data: null };
    }
  }

  async verifyExactFreePreview(versionId: string, selectorType: string, selectorId: string, traceId: string): Promise<PreviewAccessResult> {
    if (!['LESSON', 'RESOURCE'].includes(selectorType) || !selectorId) {
      return { statusCode: 400, message: 'A valid selectorType and selectorId are required', data: null };
    }
    try {
      const version = await this.prisma.courseVersion.findFirst({
        where: { id: versionId },
        select: {
          id: true, courseId: true, status: true, price: true, creatorContent: true,
          course: { select: { id: true, status: true, discoveryStatus: true, servingStatus: true, instructorId: true } },
        },
      });
      if (!version || version.courseId !== version.course.id) return { statusCode: 404, message: 'Course version not found', data: null };
      if (version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED'
        || version.course.discoveryStatus !== 'VISIBLE' || version.course.servingStatus !== 'AVAILABLE') {
        return { statusCode: 403, message: 'Free preview is not available', data: null };
      }

      let mediaAssetId: string | null = null;
      let mediaType: 'VIDEO' | 'DOCUMENT' | null = null;
      let expectedLessonId: string | null = null;
      if (selectorType === 'LESSON') {
        const lesson = await this.prisma.lessonVersion.findFirst({
          where: { id: selectorId, sectionVersion: { courseVersionId: version.id } },
          select: { id: true, stableLessonKey: true, type: true, mediaAssetId: true, isFree: true },
        });
        if (!lesson || !(lesson.isFree || Number(version.price) === 0)) return { statusCode: 403, message: 'Free preview is not available', data: null };
        expectedLessonId = lesson.stableLessonKey.startsWith('lesson:') ? lesson.stableLessonKey.slice('lesson:'.length) : null;
        if (lesson.mediaAssetId && lesson.type !== 'VIDEO') return { statusCode: 403, message: 'Free preview media is not available', data: null };
        mediaAssetId = lesson.mediaAssetId;
        mediaType = lesson.type === 'VIDEO' && mediaAssetId ? 'VIDEO' : null;
      } else {
        const manifest = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
        const resource = manifest.success ? manifest.data.resources.find((item) => item.key === selectorId) : null;
        if (!resource || Number(version.price) !== 0) return { statusCode: 403, message: 'Free preview is not available', data: null };
        mediaAssetId = resource.mediaAssetId ?? null;
        mediaType = mediaAssetId ? 'DOCUMENT' : null;
      }
      if (mediaAssetId && mediaType) {
        const readiness = await fetchInternalMediaReadiness([mediaAssetId], traceId);
        const media = readiness.get(mediaAssetId);
        if (!media || media.type !== mediaType || !['UPLOADED', 'PROCESSED'].includes(media.status)
          || media.accessClass !== 'COURSE_CONTENT' || media.courseId !== version.courseId
          || media.lessonId !== expectedLessonId || media.uploaderId !== version.course.instructorId) {
          return { statusCode: 403, message: 'Free preview media is not available', data: null };
        }
      }
      return {
        statusCode: 200,
        message: 'Exact free preview verified',
        data: {
          courseVersionId: version.id, courseId: version.courseId, selectorType, selectorId, access: 'FREE' as const,
          publicationStatus: version.status, servingStatus: version.course.servingStatus, mediaAssetId, mediaType,
        },
      };
    } catch {
      logger.warn({ errorCode: 'FREE_PREVIEW_PROOF_UNAVAILABLE', versionId, selectorType, selectorId, traceId }, 'Exact free preview proof unavailable');
      return { statusCode: 503, message: 'Free preview verification unavailable', data: null };
    }
  }

  async getExactFreePreviewCaptions(versionId: string, lessonVersionId: string, language: string, traceId: string): Promise<PreviewAccessResult> {
    try {
      const lesson = await this.prisma.lessonVersion.findFirst({
        where: {
          id: lessonVersionId,
          sectionVersion: {
            courseVersionId: versionId,
            courseVersion: { status: 'PUBLISHED', course: { status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' } },
          },
        },
        select: { id: true, isFree: true, sectionVersion: { select: { courseVersion: { select: { price: true } } } } },
      });
      if (!lesson || !(lesson.isFree || Number(lesson.sectionVersion.courseVersion.price) === 0)) {
        return { statusCode: 403, message: 'Captions preview is not available', data: null };
      }
      const transcript = await this.prisma.lessonTranscript.findFirst({
        where: { lessonVersionId: lesson.id, language, contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] }, status: 'READY', reviewStatus: 'APPROVED' },
        select: { fullText: true, segments: true, language: true },
      });
      if (!transcript) return { statusCode: 404, message: 'Captions not found', data: null };
      return { statusCode: 200, message: 'Captions fetched', data: { courseVersionId: versionId, lessonVersionId: lesson.id, ...transcript } };
    } catch {
      logger.warn({ errorCode: 'FREE_PREVIEW_CAPTIONS_UNAVAILABLE', versionId, lessonVersionId, language, traceId }, 'Exact free preview captions unavailable');
      return { statusCode: 503, message: 'Preview captions unavailable', data: null };
    }
  }
}
