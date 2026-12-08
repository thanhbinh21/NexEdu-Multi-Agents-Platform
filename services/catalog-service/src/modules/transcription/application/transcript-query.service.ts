import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { buildLessonAiContext } from '../../../lib/lesson-ai-context.js';
import { checkLearnerEnrollmentVersion } from '../../../infrastructure/clients/learning-client.js';
import { canDeliverLearnerTranscript } from '../domain/transcript-entitlement.js';
import { computeContentHash, pickBestTranscript, pickBestCaptionTranscript, type LessonForAiContext, type TranscriptCandidate } from '../../../lib/transcript-context.js';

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
    course: { id: string; title: string; description: string | null; level: string; category: { name: string } | null };
  };
  transcripts: LessonTranscriptForContext[];
};

function buildLessonAiContextPayload(lesson: LessonAiContextRecord) {
  return buildLessonAiContext({
    id: lesson.id, title: lesson.title, content: lesson.content, videoUrl: lesson.videoUrl, sourceType: lesson.sourceType,
    duration: lesson.duration, courseId: lesson.chapter.course.id, chapterTitle: lesson.chapter.title,
    courseTitle: lesson.chapter.course.title, courseDescription: lesson.chapter.course.description,
    courseLevel: lesson.chapter.course.level, courseCategory: lesson.chapter.course.category?.name ?? null,
    transcripts: lesson.transcripts,
  });
}

@Injectable()
export class TranscriptQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async getLessonSummary(id: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      select: {
        id: true, title: true, content: true, videoUrl: true, sourceType: true, duration: true, isFree: true,
        chapter: { select: { id: true, courseId: true } },
      },
    });
    return lesson ? {
      id: lesson.id, title: lesson.title, content: lesson.content, videoUrl: lesson.videoUrl,
      sourceType: lesson.sourceType, duration: lesson.duration, isFree: lesson.isFree,
      chapterId: lesson.chapter.id, courseId: lesson.chapter.courseId,
    } : null;
  }

  async getLessonContext(id: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      select: {
        id: true, title: true, content: true, videoUrl: true, sourceType: true, duration: true,
        chapter: { select: { title: true, course: { select: { id: true, title: true, description: true, level: true, category: { select: { name: true } } } } } },
        transcripts: {
          orderBy: { updatedAt: 'desc' }, take: 10,
          select: {
            id: true, lessonId: true, sourceType: true, contentKind: true, status: true, fullText: true, segments: true,
            language: true, contentHash: true, durationSec: true, confidence: true, errorCode: true, errorMessage: true,
            generatedAt: true, videoHash: true, jobId: true, updatedAt: true,
          },
        },
      },
    });
    return lesson ? buildLessonAiContextPayload(lesson) : null;
  }

  async getCompanionContext(courseVersionId: string, lessonVersionId: string) {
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
    if (!lesson) return null;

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

    return {
      courseId: lesson.sectionVersion.courseVersion.courseId,
      courseVersionId: lesson.sectionVersion.courseVersionId,
      lessonVersionId: lesson.id,
      stableLessonKey: lesson.stableLessonKey,
      title: lesson.title,
      kind: lesson.type,
      contentHash: computeContentHash(fragments.map((fragment) => fragment.contentHash).join('\n')),
      fragments,
      providerUse: { eligible: false, basisIds: [] },
    };
  }

  async getLessonTranscript(lessonId: string, lessonVersionId: string | undefined, learnerDelivery: boolean, baseOnly: boolean) {
    const transcripts = await this.prisma.lessonTranscript.findMany({
      where: {
        lessonId,
        ...(learnerDelivery && lessonVersionId ? { lessonVersionId } : baseOnly ? { lessonVersionId: null } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: {
        id: true, lessonId: true, sourceType: true, contentKind: true, status: true, reviewStatus: true, reviewedAt: true,
        lessonVersionId: true, fullText: true, segments: true, language: true, sourceLanguage: true, durationSec: true, confidence: true,
        errorCode: true, errorMessage: true, generatedAt: true, videoHash: true, jobId: true, updatedAt: true,
      },
    });
    return learnerDelivery ? pickBestCaptionTranscript(transcripts) : pickBestTranscript(transcripts);
  }

  async getApprovedLessonTranscripts(lessonId: string, userId: string, userRole: string, requestedVersionId: string | null, traceId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { chapter: { select: { course: { select: { id: true, instructorId: true } } } } },
    });
    if (!lesson) return { statusCode: 404, message: 'Lesson not found', data: null };
    const course = lesson.chapter.course;
    const privileged = userRole === 'admin' || course.instructorId === userId;
    if (!privileged && !requestedVersionId) return { statusCode: 400, message: 'lessonVersionId is required', data: null };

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
        return { statusCode: 404, message: 'Lesson version not found', data: null };
      }

      const localEntitlement = !privileged && requestedVersionId
        ? await canDeliverLearnerTranscript(this.prisma, { userId, courseId: course.id, lessonId, lessonVersionId: requestedVersionId })
        : false;
      const learningEntitlement = !privileged && requestedVersionId && pinnedLesson && !localEntitlement
        ? await checkLearnerEnrollmentVersion({ userId, courseId: course.id, courseVersionId: pinnedLesson.sectionVersion.courseVersionId }, traceId)
        : false;
      if (!privileged && !localEntitlement && learningEntitlement !== true) {
        return { statusCode: 403, message: 'Enrollment is required', data: null };
      }

      const rows = await this.prisma.lessonTranscript.findMany({
        where: {
          lessonId,
          ...(requestedVersionId ? {
            OR: [
              { lessonVersionId: requestedVersionId },
              ...(pinnedLesson?.mediaAssetId ? [{ mediaAssetId: pinnedLesson.mediaAssetId }] : []),
            ],
          } : { lessonVersionId: null }),
          contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] }, status: 'READY', reviewStatus: 'APPROVED', fullText: { not: null },
        },
        orderBy: [{ language: 'asc' }, { updatedAt: 'desc' }],
        select: {
          id: true, sourceType: true, contentKind: true, status: true, reviewStatus: true, fullText: true, segments: true,
          language: true, sourceLanguage: true, lessonVersionId: true, mediaAssetId: true, updatedAt: true,
        },
      });
      const exactRows = rows.filter((row) => row.lessonVersionId === requestedVersionId);
      const sameMediaRows = pinnedLesson?.mediaAssetId
        ? rows.filter((row) => row.lessonVersionId !== requestedVersionId && row.mediaAssetId === pinnedLesson.mediaAssetId
          && row.contentKind === 'VERBATIM_TRANSCRIPT')
        : [];
      const languages = [...new Set([...exactRows, ...sameMediaRows].map((row) => row.language))];
      const transcripts = languages.flatMap((language) => {
        const exact = pickBestCaptionTranscript(exactRows.filter((row) => row.language === language));
        const transcript = exact ?? pickBestCaptionTranscript(sameMediaRows.filter((row) => row.language === language));
        return transcript?.fullText
          ? [{ id: transcript.id, lessonVersionId: transcript.lessonVersionId, language, sourceLanguage: transcript.sourceLanguage, contentKind: transcript.contentKind, fullText: transcript.fullText, segments: transcript.segments }]
          : [];
      });
      return { statusCode: 200, message: 'Approved transcripts fetched', data: transcripts };
    } catch {
      return { statusCode: 500, message: 'Internal Server Error', data: null };
    }
  }

  async getTranscriptForActor(lessonId: string, userId: string, userRole: string, requestedVersionId: string | null, traceId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { chapter: { select: { course: { select: { id: true, instructorId: true } } } } },
    });
    if (!lesson) return { statusCode: 404, message: 'Lesson not found', data: null };
    const course = lesson.chapter.course;
    const privileged = userRole === 'admin' || course.instructorId === userId;
    if (!privileged && !requestedVersionId) return { statusCode: 400, message: 'lessonVersionId is required', data: null };
    const pinnedLesson = requestedVersionId
      ? await this.prisma.lessonVersion.findUnique({
          where: { id: requestedVersionId },
          select: { stableLessonKey: true, sectionVersion: { select: { courseVersionId: true, courseVersion: { select: { courseId: true } } } } },
        })
      : null;
    if (requestedVersionId && (!pinnedLesson || pinnedLesson.stableLessonKey !== `lesson:${lessonId}`
      || pinnedLesson.sectionVersion.courseVersion.courseId !== course.id)) {
      return { statusCode: 404, message: 'Lesson version not found', data: null };
    }
    const localEntitlement = !privileged && requestedVersionId
      ? await canDeliverLearnerTranscript(this.prisma, { userId, courseId: course.id, lessonId, lessonVersionId: requestedVersionId })
      : false;
    const learningEntitlement = !privileged && requestedVersionId && pinnedLesson && !localEntitlement
      ? await checkLearnerEnrollmentVersion({ userId, courseId: course.id, courseVersionId: pinnedLesson.sectionVersion.courseVersionId }, traceId)
      : false;
    if (!privileged && !localEntitlement && learningEntitlement !== true) return { statusCode: 403, message: 'Enrollment is required', data: null };
    const transcript = await this.getLessonTranscript(lessonId, requestedVersionId ?? undefined, !privileged, privileged);
    return transcript
      ? { statusCode: 200, message: 'OK', data: transcript }
      : { statusCode: 404, message: 'Transcript not found', data: null };
  }
}
