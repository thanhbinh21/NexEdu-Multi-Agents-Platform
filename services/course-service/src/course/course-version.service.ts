import crypto from 'node:crypto';
import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { CoursePromise, CompletionPolicySnapshot, LessonCompletionRule, CourseOutcomeMapping } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hasUsableLessonContent, validateCompletionPolicy, validateCoursePromise } from './course-version.validator.js';
import { fetchInternalAssessmentVersion } from '../lib/learning-client.js';
import { fetchInternalMediaReadiness } from '../lib/media-client.js';

type LegacyLesson = {
  id: string;
  title: string;
  order: number;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  videoUrl: string | null;
  mediaAssetId?: string | null;
  content: string | null;
  duration: number;
  isFree: boolean;
  transcripts?: Array<{
    id: string;
    sourceType: string;
    contentKind: string;
    provider: string | null;
    language: string;
    status: string;
    reviewStatus: string;
    reviewedBy: string | null;
    reviewedAt: Date | null;
    fullText: string | null;
    segments: Prisma.JsonValue | null;
    durationSec: number | null;
    fileSizeMb: number | null;
    confidence: number | null;
    contentHash: string | null;
    videoHash: string | null;
    jobId: string | null;
    generatedAt: Date | null;
  }>;
};

type LegacyCourse = {
  id: string;
  instructorId: string;
  title: string;
  description: string | null;
  thumbnail: string | null;
  price: unknown;
  draftPrice?: unknown | null;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  chapters: Array<{
    id: string;
    title: string;
    order: number;
    lessons: LegacyLesson[];
  }>;
};

type ServingTranscript = {
  lessonKey: string;
  sourceType: string;
  contentKind: string;
  language: string;
  status: string;
  reviewStatus: string;
  fullText: string | null;
  segments: Prisma.JsonValue | null;
  durationSec: number | null;
};

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableJsonStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableJsonStringify(record[key])}`).join(',')}}`;
}

function servingTranscript(lessonId: string, transcript: NonNullable<LegacyLesson['transcripts']>[number]): ServingTranscript {
  return {
    lessonKey: `lesson:${lessonId}`,
    sourceType: transcript.sourceType,
    contentKind: transcript.contentKind,
    language: transcript.language,
    status: transcript.status,
    reviewStatus: transcript.reviewStatus,
    fullText: transcript.fullText,
    segments: transcript.segments,
    durationSec: transcript.durationSec,
  };
}

function sortServingTranscripts(transcripts: ServingTranscript[]): ServingTranscript[] {
  return [...transcripts].sort((left, right) => {
    const leftValue = stableJsonStringify(left);
    const rightValue = stableJsonStringify(right);
    return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
  });
}

function sameServingTranscripts(
  snapshotTranscripts: ServingTranscript[],
  version: { sections: Array<{ lessons: Array<{ id: string; stableLessonKey: string }> }> },
  transcriptRows: Array<Omit<ServingTranscript, 'lessonKey'> & { lessonVersionId: string | null }>,
): boolean {
  const lessonKeys = new Map(version.sections.flatMap((section) => section.lessons)
    .map((lesson) => [lesson.id, lesson.stableLessonKey]));
  const versionTranscripts = transcriptRows.flatMap((transcript) => {
    const lessonKey = transcript.lessonVersionId ? lessonKeys.get(transcript.lessonVersionId) : undefined;
    if (!lessonKey) return [];
    const { lessonVersionId: _lessonVersionId, ...content } = transcript;
    return [{ ...content, lessonKey }];
  });
  return stableJsonStringify(sortServingTranscripts(versionTranscripts))
    === stableJsonStringify(sortServingTranscripts(snapshotTranscripts));
}

export interface PublishCourseVersionInput {
  promise: CoursePromise;
  requiredAssessmentKeys?: string[];
  minPassScore?: number;
  outcomeMappings?: CourseOutcomeMapping[];
  thumbnail?: string;
  traceId?: string;
  definitionQuality?: 'NATIVE_V2' | 'LEGACY_PARTIAL';
  expectedSourceFingerprint?: string;
}

function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function uploadMediaAssetId(lesson: LegacyLesson): string | null {
  return lesson.sourceType === 'UPLOAD' ? lesson.mediaAssetId ?? lesson.videoUrl ?? null : null;
}

function isVideoLesson(lesson: LegacyLesson): boolean {
  if (lesson.sourceType === 'YOUTUBE') return Boolean(lesson.videoUrl?.trim());
  return (lesson.mediaAssetId !== null && lesson.mediaAssetId !== undefined)
    || Boolean(lesson.videoUrl?.trim());
}

function lessonRule(lesson: LegacyLesson): LessonCompletionRule {
  if (!isVideoLesson(lesson) || lesson.sourceType === 'YOUTUBE') return { type: 'ACKNOWLEDGE' };
  return { type: 'WATCH_THRESHOLD', thresholdPercent: 80 };
}

export function buildPublishedSnapshot(course: LegacyCourse, input: PublishCourseVersionInput) {
  const promise = validateCoursePromise(input.promise);
  const allowLegacyIncompleteTranscript = input.definitionQuality === 'LEGACY_PARTIAL';
  const sections = course.chapters.map((chapter) => ({
    stableSectionKey: `section:${chapter.id}`,
    title: chapter.title,
    order: chapter.order,
    lessons: chapter.lessons.map((lesson) => {
      const type = isVideoLesson(lesson) ? 'VIDEO' as const : 'ARTICLE' as const;
      if (type === 'ARTICLE' && !hasUsableLessonContent(lesson.content)) {
        throw new UnprocessableEntityException(`Lesson ${lesson.id} requires text content before publish`);
      }
      if (type === 'VIDEO' && !(lesson.transcripts?.length) && !allowLegacyIncompleteTranscript) {
        throw new UnprocessableEntityException(`Lesson ${lesson.id} requires an approved verbatim transcript before publish`);
      }
      return {
        stableLessonKey: `lesson:${lesson.id}`,
        title: lesson.title,
        order: lesson.order,
        type,
        videoSource: type === 'VIDEO' ? lesson.sourceType : null,
        mediaAssetId: type === 'VIDEO' && lesson.sourceType === 'UPLOAD' ? uploadMediaAssetId(lesson) : null,
        videoUrl: type === 'VIDEO' && lesson.sourceType === 'YOUTUBE' ? lesson.videoUrl : null,
        content: lesson.content,
        duration: lesson.duration,
        isRequired: true,
        isFree: lesson.isFree,
        completionRule: lessonRule(lesson),
      };
    }),
  }));

  const requiredLessonKeys = sections.flatMap((section) => section.lessons)
    .filter((lesson) => lesson.isRequired)
    .map((lesson) => lesson.stableLessonKey);

  if (requiredLessonKeys.length === 0) {
    throw new UnprocessableEntityException('Course must contain at least one required lesson');
  }

  if (input.definitionQuality !== 'LEGACY_PARTIAL') {
    const mappings = input.outcomeMappings ?? [];
    const outcomes = new Set(promise.outcomes);
    const unique = (keys: string[]) => keys.length > 0 && new Set(keys).size === keys.length;
    if (outcomes.size !== promise.outcomes.length || mappings.length !== outcomes.size
      || new Set(mappings.map((mapping) => mapping.outcome)).size !== outcomes.size
      || mappings.some((mapping) => {
        const evidence = mapping.assessmentEvidence ?? [];
        return !outcomes.has(mapping.outcome)
          || !unique(mapping.lessonKeys) || mapping.lessonKeys.some((key) => !requiredLessonKeys.includes(key))
          || !unique(mapping.assessmentVersionIds)
          || mapping.assessmentVersionIds.some((id) => !input.requiredAssessmentKeys?.includes(id))
          || evidence.length === 0
          || !unique(evidence.map((entry) => entry.assessmentVersionId))
          || evidence.length !== mapping.assessmentVersionIds.length
          || mapping.assessmentVersionIds.some((id) => !evidence.some((entry) => entry.assessmentVersionId === id))
          || evidence.some((entry) => !unique(entry.itemKeys));
      })) {
      throw new UnprocessableEntityException('Every outcome requires unique content and published assessment mappings');
    }
  }

  const completionPolicy: CompletionPolicySnapshot = validateCompletionPolicy({
    schemaVersion: 1,
    evaluatorVersion: 'v2.0.0',
    requiredLessonKeys,
    requiredAssessmentKeys: input.requiredAssessmentKeys ?? [],
    minPassScore: input.minPassScore,
    outcomeMappings: input.outcomeMappings,
    supportPromise: promise.supportPromise ?? null,
    instructorRelevanceStatement: promise.instructorRelevanceStatement ?? null,
  });

  const guidedLearningMinutes = promise.guidedLearningMinutes ?? null;
  const optionalPracticeMinutes = promise.optionalPracticeMinutes ?? null;
  const workloadBreakdown = {
    mediaDurationSeconds: sections.flatMap((section) => section.lessons)
      .filter((lesson) => lesson.type === 'VIDEO')
      .reduce((total, lesson) => total + lesson.duration, 0),
    mediaDurationSource: 'LESSON_VERSION_VIDEO_DURATION_SUM' as const,
    guidedLearningMinutes,
    guidedLearningSource: guidedLearningMinutes === null ? 'UNKNOWN' as const : 'CREATOR_ESTIMATE' as const,
    optionalPracticeMinutes,
    optionalPracticeSource: optionalPracticeMinutes === null ? 'UNKNOWN' as const : 'CREATOR_ESTIMATE' as const,
  };

  const definition = {
    courseId: course.id,
    title: course.title,
    description: course.description,
    thumbnail: input.thumbnail ?? course.thumbnail,
    price: Number(course.draftPrice ?? course.price),
    level: course.level,
    promise,
    workloadBreakdown,
    completionPolicy,
    sections,
  };

  const legacySourceFingerprint = crypto.createHash('sha256').update(JSON.stringify(definition)).digest('hex');
  const servingTranscripts = sortServingTranscripts(course.chapters.flatMap((chapter) => chapter.lessons.flatMap((lesson) =>
    (lesson.transcripts ?? [])
      .filter((transcript) => transcript.contentKind === 'VERBATIM_TRANSCRIPT'
        && transcript.status === 'READY' && transcript.reviewStatus === 'APPROVED')
      .map((transcript) => servingTranscript(lesson.id, transcript)))));
  const sourceFingerprint = servingTranscripts.length === 0
    ? legacySourceFingerprint
    : crypto.createHash('sha256')
      .update(stableJsonStringify({ definition, transcripts: servingTranscripts }))
      .digest('hex');
  return { ...definition, sourceFingerprint, legacySourceFingerprint, servingTranscripts };
}

@Injectable()
export class CourseVersionService {
  constructor(private readonly prisma: PrismaService) {}

  private async preparePublishSnapshot(courseId: string, input: PublishCourseVersionInput) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        chapters: {
          orderBy: { order: 'asc' },
          include: {
            lessons: {
              orderBy: { order: 'asc' },
              include: {
                transcripts: {
                  where: {
                    lessonVersionId: null,
                    contentKind: 'VERBATIM_TRANSCRIPT',
                    status: 'READY',
                    reviewStatus: 'APPROVED',
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');

    const uploadLessons = course.chapters.flatMap((chapter) => chapter.lessons)
      .filter((lesson) => lesson.sourceType === 'UPLOAD' && isVideoLesson(lesson));
    const assetIds = uploadLessons.map(uploadMediaAssetId);
    if (assetIds.some((id) => !isUuid(id))) {
      throw new UnprocessableEntityException('Uploaded video lessons require a valid media asset reference');
    }
    const mediaReadiness = await fetchInternalMediaReadiness(assetIds as string[], input.traceId);
    for (const lesson of uploadLessons) {
      const mediaAssetId = uploadMediaAssetId(lesson);
      const media = mediaReadiness.get(mediaAssetId!);
      if (!media || media.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(media.status)
        || media.courseId !== course.id || media.lessonId !== lesson.id || media.uploaderId !== course.instructorId) {
        throw new UnprocessableEntityException(`Uploaded video for lesson ${lesson.id} is not ready for this course`);
      }
    }

    if (input.requiredAssessmentKeys && input.requiredAssessmentKeys.length > 0) {
      const assessmentsById = new Map<string, Awaited<ReturnType<typeof fetchInternalAssessmentVersion>>>();
      for (const assessmentVersionId of input.requiredAssessmentKeys) {
        const assessment = await fetchInternalAssessmentVersion(assessmentVersionId);
        if (!assessment) {
          throw new UnprocessableEntityException(
            `Required assessment version ${assessmentVersionId} does not exist in learning-service`,
          );
        }
        if (assessment.courseId !== courseId) {
          throw new UnprocessableEntityException(
            `Required assessment version ${assessmentVersionId} belongs to course ${assessment.courseId}, not ${courseId}`,
          );
        }
        if (assessment.status !== 'PUBLISHED') {
          throw new UnprocessableEntityException(
            `Required assessment version ${assessmentVersionId} must be PUBLISHED before course publish`,
          );
        }
        if (input.definitionQuality !== 'LEGACY_PARTIAL' && assessment.purpose !== 'COURSE_COMPLETION') {
          throw new UnprocessableEntityException(`Required assessment version ${assessmentVersionId} must produce course completion evidence`);
        }
        assessmentsById.set(assessmentVersionId, assessment);
      }
      if (input.definitionQuality !== 'LEGACY_PARTIAL') {
        for (const mapping of input.outcomeMappings ?? []) {
          for (const evidence of mapping.assessmentEvidence ?? []) {
            const assessment = assessmentsById.get(evidence.assessmentVersionId);
            const availableItems = new Set(assessment?.itemKeys ?? []);
            const missingItems = evidence.itemKeys.filter((key) => !availableItems.has(key));
            if (!assessment || missingItems.length > 0) {
              throw new UnprocessableEntityException(`Outcome "${mapping.outcome}" references missing assessment items: ${missingItems.join(', ') || evidence.itemKeys.join(', ')}`);
            }
          }
        }
      }
    }

    const snapshot = buildPublishedSnapshot(course as LegacyCourse, input);
    return { course, snapshot };
  }

  async preflight(courseId: string, input: PublishCourseVersionInput) {
    const { snapshot } = await this.preparePublishSnapshot(courseId, input);
    const lessonCount = snapshot.sections.reduce((total, section) => total + section.lessons.length, 0);
    return {
      ready: true as const,
      sourceFingerprint: snapshot.sourceFingerprint,
      lessonCount,
      assessmentCount: input.requiredAssessmentKeys?.length ?? 0,
    };
  }

  async publish(courseId: string, input: PublishCourseVersionInput) {
    const { course, snapshot } = await this.preparePublishSnapshot(courseId, input);
    if (input.expectedSourceFingerprint && input.expectedSourceFingerprint !== snapshot.sourceFingerprint) {
      throw new ConflictException('Course draft changed after readiness check. Check publisher readiness again before publishing.');
    }

    return this.prisma.$transaction(async (tx) => {
      let existing = await tx.courseVersion.findFirst({
        where: { courseId, sourceFingerprint: snapshot.sourceFingerprint },
        include: { sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } } },
      });
      if (!existing && snapshot.servingTranscripts.length > 0) {
        const currentlyServing = await tx.courseVersion.findFirst({
          where: { courseId, status: 'PUBLISHED' },
          include: { sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } } },
        });
        // The first transcript-aware publish after this fingerprint change must not
        // create a version when the legacy serving snapshot already has these captions.
        if (currentlyServing?.sourceFingerprint === snapshot.legacySourceFingerprint) {
          const lessonVersionIds = currentlyServing.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id));
          const currentlyServingTranscripts = await tx.lessonTranscript.findMany({
            where: { lessonVersionId: { in: lessonVersionIds } },
            select: {
              lessonVersionId: true,
              sourceType: true,
              contentKind: true,
              language: true,
              status: true,
              reviewStatus: true,
              fullText: true,
              segments: true,
              durationSec: true,
            },
          });
          if (sameServingTranscripts(snapshot.servingTranscripts, currentlyServing, currentlyServingTranscripts)) {
            existing = currentlyServing;
          }
        }
      }
      await tx.courseVersion.updateMany({
        where: { courseId, status: 'PUBLISHED', ...(existing ? { id: { not: existing.id } } : {}) },
        data: { status: 'RETIRED' },
      });

      let version = existing;
      if (existing) {
        if (existing.status !== 'PUBLISHED') {
          version = await tx.courseVersion.update({
            where: { id: existing.id },
            data: { status: 'PUBLISHED', publishedAt: new Date() },
            include: { sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } } },
          });
        }
      } else {
        const aggregate = await tx.courseVersion.aggregate({
          where: { courseId },
          _max: { versionNumber: true },
        });

        version = await tx.courseVersion.create({
        data: {
          courseId,
          versionNumber: (aggregate._max.versionNumber ?? 0) + 1,
          status: 'PUBLISHED',
          sourceFingerprint: snapshot.sourceFingerprint,
          definitionQuality: input.definitionQuality ?? 'NATIVE_V2',
          title: snapshot.title,
          description: snapshot.description,
          thumbnail: snapshot.thumbnail,
          price: snapshot.price,
          level: snapshot.level,
          outcomes: snapshot.promise.outcomes,
          targetLearners: snapshot.promise.targetLearners,
          prerequisites: snapshot.promise.prerequisites,
          workload: snapshot.promise.workload,
          workloadBreakdown: snapshot.workloadBreakdown as Prisma.InputJsonValue,
          language: snapshot.promise.language,
          completionSummary: snapshot.promise.completionSummary,
          accessibilitySummary: snapshot.promise.accessibilitySummary,
          completionPolicy: snapshot.completionPolicy as unknown as Prisma.InputJsonValue,
          publishedAt: new Date(),
          sections: {
            create: snapshot.sections.map((section) => ({
              stableSectionKey: section.stableSectionKey,
              title: section.title,
              order: section.order,
              lessons: {
                create: section.lessons.map((lesson) => ({
                  ...lesson,
                  completionRule: lesson.completionRule as unknown as Prisma.InputJsonValue,
                })),
              },
            })),
          },
        },
        include: { sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } } },
        });

        for (const section of version.sections) {
          for (const lessonVersion of section.lessons) {
            const legacyLessonId = lessonVersion.stableLessonKey.replace(/^lesson:/, '');
            const sourceLesson = course.chapters.flatMap((chapter) => chapter.lessons).find((lesson) => lesson.id === legacyLessonId);
            for (const transcript of sourceLesson?.transcripts ?? []) {
              await tx.lessonTranscript.upsert({
                where: { id: `version-${lessonVersion.id}-${transcript.id}` },
                create: {
                  id: `version-${lessonVersion.id}-${transcript.id}`,
                  lessonId: legacyLessonId,
                  lessonVersionId: lessonVersion.id,
                  sourceType: transcript.sourceType,
                  contentKind: transcript.contentKind,
                  provider: transcript.provider,
                  language: transcript.language,
                  status: transcript.status,
                  reviewStatus: transcript.reviewStatus,
                  reviewedBy: transcript.reviewedBy,
                  reviewedAt: transcript.reviewedAt,
                  fullText: transcript.fullText,
                  segments: transcript.segments === null
                    ? undefined
                    : transcript.segments as Prisma.InputJsonValue,
                  durationSec: transcript.durationSec,
                  fileSizeMb: transcript.fileSizeMb,
                  confidence: transcript.confidence,
                  contentHash: transcript.contentHash,
                  videoHash: transcript.videoHash,
                  jobId: transcript.jobId,
                  generatedAt: transcript.generatedAt,
                },
                update: {},
              });
            }
          }
        }
      }

      if (!version) throw new Error('Course publish did not produce a version');

      await tx.course.update({
        where: { id: courseId },
        data: {
          status: 'PUBLISHED',
          thumbnail: snapshot.thumbnail,
          // Sync Course.price với snapshot price để listing và detail dùng cùng nguồn
          price: snapshot.price,
          draftPrice: null,
          totalLessons: snapshot.sections.reduce((total, section) => total + section.lessons.length, 0),
          totalDuration: snapshot.workloadBreakdown.mediaDurationSeconds,
        },
      });
      await tx.chapter.updateMany({ where: { courseId }, data: { isPublished: true } });
      await tx.lesson.updateMany({ where: { chapter: { courseId } }, data: { isPublished: true } });
      return version;
    }, { isolationLevel: 'Serializable' });
  }
}
