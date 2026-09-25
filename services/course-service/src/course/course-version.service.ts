import crypto from 'node:crypto';
import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { CoursePromise, CompletionPolicySnapshot, LessonCompletionRule } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { validateCompletionPolicy, validateCoursePromise } from './course-version.validator.js';
import { fetchInternalAssessmentVersion } from '../lib/learning-client.js';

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
  title: string;
  description: string | null;
  thumbnail: string | null;
  price: unknown;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  chapters: Array<{
    id: string;
    title: string;
    order: number;
    lessons: LegacyLesson[];
  }>;
};

export interface PublishCourseVersionInput {
  promise: CoursePromise;
  requiredAssessmentKeys?: string[];
  minPassScore?: number;
  thumbnail?: string;
  definitionQuality?: 'NATIVE_V2' | 'LEGACY_PARTIAL';
}

function lessonRule(lesson: LegacyLesson): LessonCompletionRule {
  if (!lesson.videoUrl) return { type: 'ACKNOWLEDGE' };
  if (lesson.sourceType === 'YOUTUBE') return { type: 'ACKNOWLEDGE' };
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
      const type = lesson.videoUrl ? 'VIDEO' as const : 'ARTICLE' as const;
      if (type === 'ARTICLE' && !lesson.content?.trim()) {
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
        mediaAssetId: type === 'VIDEO' && lesson.sourceType === 'UPLOAD' ? lesson.mediaAssetId ?? lesson.videoUrl : null,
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

  const completionPolicy: CompletionPolicySnapshot = validateCompletionPolicy({
    schemaVersion: 1,
    evaluatorVersion: 'v2.0.0',
    requiredLessonKeys,
    requiredAssessmentKeys: input.requiredAssessmentKeys ?? [],
    minPassScore: input.minPassScore,
  });

  const definition = {
    courseId: course.id,
    title: course.title,
    description: course.description,
    thumbnail: input.thumbnail ?? course.thumbnail,
    price: Number(course.price),
    level: course.level,
    promise,
    completionPolicy,
    sections,
  };

  const sourceFingerprint = crypto.createHash('sha256').update(JSON.stringify(definition)).digest('hex');
  return { ...definition, sourceFingerprint };
}

@Injectable()
export class CourseVersionService {
  constructor(private readonly prisma: PrismaService) {}

  async publish(courseId: string, input: PublishCourseVersionInput) {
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

    if (input.requiredAssessmentKeys && input.requiredAssessmentKeys.length > 0) {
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
      }
    }

    const snapshot = buildPublishedSnapshot(course as LegacyCourse, input);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.courseVersion.findFirst({
        where: { courseId, sourceFingerprint: snapshot.sourceFingerprint },
        include: { sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } } },
      });
      if (existing?.status === 'PUBLISHED') return existing;

      await tx.courseVersion.updateMany({
        where: { courseId, status: 'PUBLISHED' },
        data: { status: 'RETIRED' },
      });

      if (existing) {
        return tx.courseVersion.update({
          where: { id: existing.id },
          data: { status: 'PUBLISHED', publishedAt: new Date() },
          include: { sections: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } } },
        });
      }

      const aggregate = await tx.courseVersion.aggregate({
        where: { courseId },
        _max: { versionNumber: true },
      });

      const version = await tx.courseVersion.create({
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

      await tx.course.update({
        where: { id: courseId },
        data: {
          status: 'PUBLISHED',
          thumbnail: snapshot.thumbnail,
          // Sync Course.price với snapshot price để listing và detail dùng cùng nguồn
          price: snapshot.price,
          totalLessons: snapshot.sections.reduce((total, section) => total + section.lessons.length, 0),
          totalDuration: snapshot.sections.flatMap((section) => section.lessons).reduce((total, lesson) => total + lesson.duration, 0),
        },
      });
      await tx.chapter.updateMany({ where: { courseId }, data: { isPublished: true } });
      await tx.lesson.updateMany({ where: { chapter: { courseId } }, data: { isPublished: true } });
      return version;
    }, { isolationLevel: 'Serializable' });
  }
}
