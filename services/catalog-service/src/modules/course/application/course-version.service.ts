import crypto from 'node:crypto';
import { selectDraftTranscripts } from '../../transcription/transcription-contract.js';
import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { CreatorSkillCompositionSchema, parseCreatorContentDocument, type CoursePromise, type CompletionPolicySnapshot, type CreatorContentDocument, type CreatorContentSnapshot, type CreatorSkillComposition, type LessonCompletionRule, type CourseOutcomeMapping } from '@lms/types';
import type { Prisma } from '../../../generated/prisma/index.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { hasUsableLessonContent, validateCompletionPolicy, validateCoursePromise, validateCreatorContent } from '../../curriculum/domain/course-version.validator.js';
import { fetchInternalAssessmentVersion } from '../../../infrastructure/clients/learning-client.js';
import { fetchInternalMediaReadiness } from '../../../infrastructure/clients/media-client.js';
import { assertCreatorContentNotDeleted, computeEffectiveCourseMetadata } from '../../curriculum/application/course-authoring-command.js';

type LegacyLesson = {
  id: string;
  title: string;
  order: number;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  videoUrl: string | null;
  mediaAssetId?: string | null;
  transcriptSelections?: unknown;
  content: string | null;
  duration: number;
  isFree: boolean;
  transcripts?: Array<{
    id: string;
    sourceType: string;
    contentKind: string;
    provider: string | null;
    mediaAssetId?: string | null;
    model?: string | null;
    parentTranscriptId?: string | null;
    language: string;
    sourceLanguage?: string | null;
    status: string;
    reviewStatus: string;
    reviewedBy: string | null;
    reviewedAt: Date | null;
    fullText: string | null;
    segments: Prisma.JsonValue | null;
    durationSec: number | null;
    durationExactSec?: number | null;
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
  creatorResourceKind?: string;
  categoryId?: string | null;
  title: string;
  description: string | null;
  thumbnail: string | null;
  price: unknown;
  draftPrice?: unknown | null;
  authoringDraft?: Prisma.JsonValue | null;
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
  /** Set only by the authenticated Creator publish/preflight route for Creator Courses. */
  requirePaidCreatorQa?: boolean;
  completionMode?: 'CONTENT_ONLY' | 'ASSESSED';
  promise: CoursePromise;
  requiredAssessmentKeys?: string[];
  minPassScore?: number;
  outcomeMappings?: CourseOutcomeMapping[];
  thumbnail?: string;
  traceId?: string;
  definitionQuality?: 'NATIVE_V2' | 'LEGACY_PARTIAL';
  expectedSourceFingerprint?: string;
  expectedDraftRevision?: number;
}

function courseCreatorContent(course: LegacyCourse): CreatorContentSnapshot | null {
  const authoringDraft = course.authoringDraft;
  if (!authoringDraft || typeof authoringDraft !== 'object' || Array.isArray(authoringDraft)) return null;
  const value = (authoringDraft as Record<string, unknown>).creatorContent;
  return value === null || value === undefined ? null : validateCreatorContent(value);
}

function courseCreatorComposition(course: LegacyCourse): CreatorSkillComposition | null {
  const authoringDraft = course.authoringDraft;
  if (!authoringDraft || typeof authoringDraft !== 'object' || Array.isArray(authoringDraft)) return null;
  const value = (authoringDraft as Record<string, unknown>).creatorComposition;
  if (value === null || value === undefined) return null;
  const parsed = CreatorSkillCompositionSchema.safeParse(value);
  if (!parsed.success) throw new UnprocessableEntityException('Course Skill composition provenance is invalid');
  return parsed.data;
}

function courseCreatorContentDocument(course: LegacyCourse): CreatorContentDocument | null {
  const draft = course.authoringDraft;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  const value = (draft as Record<string, unknown>).creatorContentDocument;
  if (value === null || value === undefined) return null;
  try {
    return parseCreatorContentDocument(value);
  } catch {
    throw new UnprocessableEntityException('Creator Content document is invalid');
  }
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
  const creatorContent = courseCreatorContent(course);
  const creatorComposition = courseCreatorComposition(course);
  const isCreatorContent = (course.creatorResourceKind ?? 'COURSE') === 'CONTENT';
  const importedArticleLessonKeys = new Set((creatorComposition?.imports ?? [])
    .filter((entry) => entry.sourceKind === 'CONTENT' && entry.sourceContentDocument?.lesson.format === 'ARTICLE')
    .flatMap((entry) => entry.targetLessonKeys));
  const rawAuthoringDraft =
    course.authoringDraft && typeof course.authoringDraft === 'object' && !Array.isArray(course.authoringDraft)
      ? (course.authoringDraft as Record<string, unknown>)
      : null;
  const effective = computeEffectiveCourseMetadata(
    {
      title: course.title,
      description: course.description,
      thumbnail: course.thumbnail,
      level: course.level,
      categoryId: (course as { categoryId?: string | null }).categoryId ?? null,
      price: Number(course.price ?? 0),
      draftPrice: course.draftPrice !== null && course.draftPrice !== undefined ? Number(course.draftPrice) : null,
      authoringDraft: rawAuthoringDraft,
    },
    (course as { status?: string }).status === 'PUBLISHED',
  );
  let creatorContentDocument = courseCreatorContentDocument(course);
  const contentOnly = input.completionMode === 'CONTENT_ONLY';
  if (contentOnly && Number(course.draftPrice ?? course.price) !== 0 && !creatorContent && !isCreatorContent) throw new UnprocessableEntityException('Content-first completion is only available for free courses');
  if (contentOnly && (input.requiredAssessmentKeys?.length || input.outcomeMappings?.some(mapping => mapping.assessmentVersionIds.length || mapping.assessmentEvidence?.length))) throw new UnprocessableEntityException('Content-first policy cannot declare required assessment evidence');
  if (creatorContent) {
    if (input.completionMode !== 'CONTENT_ONLY') throw new UnprocessableEntityException('Single-video content must use content-only completion');
    const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
    if (course.chapters.length !== 1 || lessons.length !== 1 || !isVideoLesson(lessons[0])) {
      throw new UnprocessableEntityException('Single-video content must contain exactly one primary VIDEO lesson');
    }
    if (creatorContent.primaryLessonKey !== `lesson:${lessons[0].id}`) {
      throw new UnprocessableEntityException('Single-video content must bind its primary video lesson');
    }
    if (Number(course.draftPrice ?? course.price) > 0
      && creatorContent.resources.some((resource) => resource.kind === 'FILE' && resource.uri)) {
      throw new UnprocessableEntityException('Paid file resources must use a private Course media asset, not a public URL');
    }
    if (Number(course.draftPrice ?? course.price) > 0 && lessons[0].sourceType !== 'UPLOAD') {
      throw new UnprocessableEntityException('Paid single-video content requires a private uploaded video');
    }
  }
  if (isCreatorContent) {
    const authoringDraft = course.authoringDraft && typeof course.authoringDraft === 'object' && !Array.isArray(course.authoringDraft)
      ? course.authoringDraft as Record<string, unknown>
      : null;
    if (authoringDraft?.creatorContentPartial) {
      throw new UnprocessableEntityException('Hoàn tất thông tin và nội dung bài học trước khi xuất bản.');
    }
    const contentFormat = authoringDraft?.creatorContentFormat;
    const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
    if (input.completionMode !== 'CONTENT_ONLY') {
      throw new UnprocessableEntityException('Creator Content must use content-only completion');
    }
    if (course.chapters.length !== 1 || lessons.length !== 1) {
      throw new UnprocessableEntityException('Creator Content must contain exactly one primary lesson');
    }
    if (contentFormat !== 'VIDEO' && contentFormat !== 'ARTICLE') {
      throw new UnprocessableEntityException('Creator Content format is missing or invalid');
    }
    const sourceLesson = lessons[0];
    if (!creatorContentDocument) {
      if (contentFormat === 'VIDEO') {
        const source = sourceLesson.sourceType === 'YOUTUBE' && sourceLesson.videoUrl
          ? { kind: 'YOUTUBE' as const, url: sourceLesson.videoUrl }
          : { kind: 'MEDIA' as const, mediaAssetId: sourceLesson.mediaAssetId ?? sourceLesson.videoUrl };
        if (source.kind === 'MEDIA' && !isUuid(source.mediaAssetId)) throw new UnprocessableEntityException('Video Content requires an uploaded or supported YouTube video');
        creatorContentDocument = parseCreatorContentDocument({
          title: effective.title,
          description: effective.description?.trim() || `Bài học ${effective.title}`,
          priceVnd: Number(course.draftPrice ?? course.price),
          lesson: { stableLessonKey: `lesson:${sourceLesson.id}`, title: sourceLesson.title, format: 'VIDEO', source },
          practice: [],
        });
      } else if (hasUsableLessonContent(sourceLesson.content)) {
        creatorContentDocument = parseCreatorContentDocument({
          title: effective.title,
          description: effective.description?.trim() || `Bài đọc ${effective.title}`,
          priceVnd: Number(course.draftPrice ?? course.price),
          lesson: { stableLessonKey: `lesson:${sourceLesson.id}`, title: sourceLesson.title, format: 'ARTICLE', source: { kind: 'TEXT', body: sourceLesson.content } },
          practice: [],
        });
      } else {
        throw new UnprocessableEntityException('Article Content requires readable text or a primary PDF');
      }
    }
    const refreshedDocument = parseCreatorContentDocument({
      ...creatorContentDocument,
      title: effective.title,
      description: effective.description?.trim() || creatorContentDocument.description,
      priceVnd: Number(course.draftPrice ?? course.price),
      lesson: { ...creatorContentDocument.lesson, stableLessonKey: `lesson:${sourceLesson.id}`, title: sourceLesson.title },
    });
    creatorContentDocument = refreshedDocument;
    const documentLesson = creatorContentDocument.lesson;
    const videoSourceMatches = documentLesson.format === 'VIDEO'
      && (documentLesson.source.kind === 'MEDIA'
        ? documentLesson.source.mediaAssetId === (sourceLesson.mediaAssetId ?? sourceLesson.videoUrl)
        : documentLesson.source.kind === 'YOUTUBE'
          && documentLesson.source.url === sourceLesson.videoUrl
          && sourceLesson.sourceType === 'YOUTUBE');
    const lessonMatchesContentFormat = contentFormat === 'VIDEO'
      ? documentLesson.format === 'VIDEO' && isVideoLesson(sourceLesson) && videoSourceMatches
      : documentLesson.format === 'ARTICLE' && !isVideoLesson(sourceLesson);
    if (!lessonMatchesContentFormat) {
      throw new UnprocessableEntityException('Creator Content primary lesson does not match its selected format and source');
    }
    if (contentFormat === 'VIDEO' && Number(course.draftPrice ?? course.price) > 0 && lessons[0].sourceType !== 'UPLOAD') {
      throw new UnprocessableEntityException('Paid video Content requires a private uploaded video');
    }
  }
  const promise = validateCoursePromise(input.promise, { allowEmptyOutcomes: Boolean(creatorContent) || isCreatorContent });
  const paidCreatorCourseRequiresQa = input.requirePaidCreatorQa === true
    && (course.creatorResourceKind ?? 'COURSE') === 'COURSE'
    && Number(course.draftPrice ?? course.price) > 0;
  const promiseIncludesQa = promise.supportPromise?.hasDirectSupport === true
    && promise.supportPromise.supportedTypes?.includes('QA_QUESTION') === true;
  if (paidCreatorCourseRequiresQa && !promiseIncludesQa) {
    throw new UnprocessableEntityException('Paid Creator courses must include Q&A support in the published CourseVersion');
  }
  if (creatorContent) {
    const creatorContentIncludesQa = creatorContent.support.mode === 'INCLUDED'
      && creatorContent.support.types?.includes('QA_QUESTION') === true;
    if (creatorContentIncludesQa !== promiseIncludesQa) {
      throw new UnprocessableEntityException('Single-video Q&A policy must match the Course support promise');
    }
  }
  const sections = course.chapters.map((chapter) => ({
    stableSectionKey: `section:${chapter.id}`,
    title: chapter.title,
    order: chapter.order,
    lessons: chapter.lessons.map((lesson) => {
      const type = isVideoLesson(lesson) ? 'VIDEO' as const : 'ARTICLE' as const;
      const contentDocumentProvidesArticle = (isCreatorContent && creatorContentDocument?.lesson.format === 'ARTICLE'
        && (creatorContentDocument.lesson.source.kind === 'PDF' || creatorContentDocument.lesson.source.kind === 'TEXT'))
        || importedArticleLessonKeys.has(`lesson:${lesson.id}`);
      if (type === 'ARTICLE' && !hasUsableLessonContent(lesson.content) && !contentDocumentProvidesArticle) {
        throw new UnprocessableEntityException(`Lesson ${lesson.id} requires text content before publish`);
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
        isFree: isCreatorContent ? false : creatorContent ? Number(course.draftPrice ?? course.price) === 0 : lesson.isFree,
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
          || (!contentOnly && (!unique(mapping.assessmentVersionIds)
          || mapping.assessmentVersionIds.some((id) => !input.requiredAssessmentKeys?.includes(id))
          || evidence.length === 0
          || !unique(evidence.map((entry) => entry.assessmentVersionId))
          || evidence.length !== mapping.assessmentVersionIds.length
          || mapping.assessmentVersionIds.some((id) => !evidence.some((entry) => entry.assessmentVersionId === id))
          || evidence.some((entry) => !unique(entry.itemKeys))));
      })) {
      throw new UnprocessableEntityException('Every outcome requires unique content and published assessment mappings');
    }
  }

  const completionPolicy: CompletionPolicySnapshot = validateCompletionPolicy({
    ...(input.completionMode ? { completionMode: input.completionMode } : {}),
    schemaVersion: creatorContent || isCreatorContent ? 2 : 1,
    ...(creatorContent || isCreatorContent ? { certificateEligible: false } : {}),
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
    creatorResourceKind: course.creatorResourceKind ?? 'COURSE',
    categoryId: effective.categoryId,
    title: effective.title,
    description: effective.description,
    thumbnail: input.thumbnail ?? effective.thumbnail,
    price: effective.price,
    level: effective.level as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED',
    promise,
    workloadBreakdown,
    completionPolicy,
    sections,
    ...(creatorComposition ? { creatorComposition } : {}),
    ...(creatorContent ? { creatorContent } : {}),
    ...(creatorContentDocument ? { creatorContentDocument } : {}),
  };

  const legacySourceFingerprint = crypto.createHash('sha256').update(JSON.stringify(definition)).digest('hex');
  const servingTranscripts = sortServingTranscripts(course.chapters.flatMap((chapter) => chapter.lessons.flatMap((lesson) =>
    selectDraftTranscripts(lesson, lesson.transcripts ?? [])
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
        versions: { orderBy: { versionNumber: 'desc' }, take: 1, select: { completionPolicy: true } },
        chapters: {
          where: { draftRemovedAt: null },
          orderBy: { order: 'asc' },
          include: {
            lessons: {
              where: { draftRemovedAt: null },
              orderBy: { order: 'asc' },
              include: {
                transcripts: {
                  where: {
                    lessonVersionId: null,
                    contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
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
    assertCreatorContentNotDeleted(course);
    const free = Number(course.draftPrice ?? course.price) === 0;
    const creatorContent = courseCreatorContent(course as LegacyCourse);
    const creatorComposition = courseCreatorComposition(course as LegacyCourse);
    const activeSectionKeys = new Set(course.chapters.map((chapter) => `section:${chapter.id}`));
    const activeLessonKeys = new Set(course.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => `lesson:${lesson.id}`)));
    const priorPolicy = course.versions?.[0]?.completionPolicy as unknown as { completionMode?: 'CONTENT_ONLY' | 'ASSESSED' } | undefined;
    if (creatorContent) {
      if (input.completionMode && input.completionMode !== 'CONTENT_ONLY') throw new UnprocessableEntityException('Single-video content must use content-only completion');
      if (input.requiredAssessmentKeys?.length || input.outcomeMappings?.some(mapping => mapping.assessmentVersionIds.length || mapping.assessmentEvidence?.length)) {
        throw new UnprocessableEntityException('Single-video content cannot declare assessment evidence');
      }
      input = { ...input, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] };
    } else if (!input.completionMode && free && (course.versions?.length === 0 || priorPolicy?.completionMode === 'CONTENT_ONLY') && !input.requiredAssessmentKeys?.length) {
      input = { ...input, completionMode: 'CONTENT_ONLY' };
    }

    const uploadLessons = course.chapters.flatMap((chapter) => chapter.lessons)
      .filter((lesson) => lesson.sourceType === 'UPLOAD' && isVideoLesson(lesson));
    const creatorContentDocument = courseCreatorContentDocument(course as LegacyCourse) ?? undefined;
    const contentDocumentMediaIds = creatorContentDocument
      ? [
          ...(creatorContentDocument.lesson.format === 'ARTICLE' && creatorContentDocument.lesson.source.kind === 'PDF'
            ? [creatorContentDocument.lesson.source.mediaAssetId] : []),
          ...creatorContentDocument.attachments.map((attachment) => attachment.mediaAssetId),
          ...creatorContentDocument.practice.flatMap((practice) => practice.starterMaterials.map((material) => material.mediaAssetId)),
        ]
      : [];
    const importedContentEntries = (creatorComposition?.imports ?? []).filter((entry) => entry.sourceKind === 'CONTENT' && entry.sourceContentDocument);
    const importedContentMediaIds = importedContentEntries.flatMap((entry) => {
      const document = entry.sourceContentDocument!;
      return [
        ...(document.lesson.source.kind === 'MEDIA' || document.lesson.source.kind === 'PDF' ? [document.lesson.source.mediaAssetId] : []),
        ...document.attachments.map((attachment) => attachment.mediaAssetId),
        ...document.practice.flatMap((practice) => practice.starterMaterials.map((material) => material.mediaAssetId)),
      ];
    });
    const resourceMediaIds = [
      ...(creatorContent?.resources.flatMap((resource) => resource.mediaAssetId ? [resource.mediaAssetId] : []) ?? []),
      ...contentDocumentMediaIds,
      ...importedContentMediaIds,
    ];
    if (new Set(resourceMediaIds).size !== resourceMediaIds.length) {
      throw new UnprocessableEntityException('Single-video resource media assets must be unique');
    }
    const assetIds = [...new Set([...uploadLessons.map(uploadMediaAssetId), ...resourceMediaIds])];
    if (assetIds.some((id) => !isUuid(id))) {
      throw new UnprocessableEntityException('Uploaded video lessons and Creator resources require valid media asset references');
    }
    const mediaReadiness = await fetchInternalMediaReadiness(assetIds as string[], input.traceId);
    const importedMediaBindings = new Map<string, { sourceSkillId: string; sourceLessonId: string }>();
    for (const entry of creatorComposition?.imports ?? []) {
      if (entry.sourceKind === 'CONTENT') {
        const document = entry.sourceContentDocument;
        if (!document || !Number.isSafeInteger(entry.sourceDraftRevision) || entry.sourceDraftRevision! < 0
          || crypto.createHash('sha256').update(stableJsonStringify(document)).digest('hex') !== entry.sourceFingerprint
          || entry.targetSectionKeys.some((key) => !activeSectionKeys.has(key))
          || entry.targetLessonKeys.some((key) => !activeLessonKeys.has(key))) {
          throw new UnprocessableEntityException('Imported private Content snapshot is invalid or its target was removed');
        }
        const mediaEntries = [
          ...(document.lesson.source.kind === 'MEDIA' || document.lesson.source.kind === 'PDF'
            ? [{ id: document.lesson.source.mediaAssetId, type: document.lesson.source.kind === 'MEDIA' ? 'VIDEO' : 'DOCUMENT', lessonId: document.lesson.source.kind === 'MEDIA' ? document.lesson.stableLessonKey.replace(/^lesson:/, '') : null }]
            : []),
          ...document.attachments.map((item) => ({ id: item.mediaAssetId, type: 'DOCUMENT', lessonId: null })),
          ...document.practice.flatMap((item) => item.starterMaterials.map((material) => ({ id: material.mediaAssetId, type: 'DOCUMENT', lessonId: null }))),
        ];
        for (const sourceMedia of mediaEntries) {
          const media = mediaReadiness.get(sourceMedia.id);
          if (!media || media.type !== sourceMedia.type || !['UPLOADED', 'PROCESSED'].includes(media.status)
            || media.accessClass !== 'COURSE_CONTENT' || media.courseId !== entry.sourceSkillId
            || media.uploaderId !== course.instructorId || (sourceMedia.lessonId && media.lessonId !== sourceMedia.lessonId)
            || (!sourceMedia.lessonId && media.lessonId !== null)) {
            throw new UnprocessableEntityException('Imported private Content media is no longer verifiable for this Creator');
          }
        }
        if (document.lesson.format === 'VIDEO' && document.lesson.source.kind === 'MEDIA') {
          importedMediaBindings.set(entry.targetLessonKeys[0]!, {
            sourceSkillId: entry.sourceSkillId,
            sourceLessonId: document.lesson.stableLessonKey.replace(/^lesson:/, ''),
          });
        }
        continue;
      }
      const sourceVersion = await this.prisma.courseVersion.findUnique({
        where: { id: entry.sourceVersionId },
        include: {
          course: { select: { id: true, instructorId: true, creatorResourceKind: true } },
          sections: {
            orderBy: { order: 'asc' },
            include: { lessons: { orderBy: { order: 'asc' }, select: { stableLessonKey: true, mediaAssetId: true } } },
          },
        },
      });
      const sourceLessons = sourceVersion?.sections.flatMap((section) => section.lessons) ?? [];
      if (!sourceVersion || sourceVersion.courseId !== entry.sourceSkillId
        || sourceVersion.course.creatorResourceKind !== 'SKILL'
        || sourceVersion.course.instructorId !== course.instructorId
        || !['PUBLISHED', 'RETIRED'].includes(sourceVersion.status)
        || sourceVersion.sourceFingerprint !== entry.sourceFingerprint
        || sourceLessons.length !== entry.targetLessonKeys.length
        || entry.targetSectionKeys.some((key) => !activeSectionKeys.has(key))
        || entry.targetLessonKeys.some((key) => !activeLessonKeys.has(key))) {
        throw new UnprocessableEntityException(`Imported Skill version ${entry.sourceVersionId} is no longer verifiable`);
      }
      sourceLessons.forEach((lesson, index) => {
        if (!lesson.mediaAssetId) return;
        importedMediaBindings.set(entry.targetLessonKeys[index], {
          sourceSkillId: entry.sourceSkillId,
          sourceLessonId: lesson.stableLessonKey.replace(/^lesson:/, ''),
        });
      });
    }
    for (const lesson of uploadLessons) {
      const mediaAssetId = uploadMediaAssetId(lesson);
      const media = mediaReadiness.get(mediaAssetId!);
      const directBinding = media?.courseId === course.id && media.lessonId === lesson.id;
      const importedBinding = importedMediaBindings.get(`lesson:${lesson.id}`);
      const importedAssetMatches = Boolean(importedBinding && media?.courseId === importedBinding.sourceSkillId
        && media.lessonId === importedBinding.sourceLessonId);
      if (!media || media.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(media.status)
        || media.accessClass !== 'COURSE_CONTENT' || media.uploaderId !== course.instructorId
        || (!directBinding && !importedAssetMatches)) {
        throw new UnprocessableEntityException(`Uploaded video for lesson ${lesson.id} is not ready for this course`);
      }
      lesson.transcripts = selectDraftTranscripts(lesson, lesson.transcripts).filter(transcript => !transcript.mediaAssetId
        || Boolean(media.contentSha256 && transcript.videoHash === media.contentSha256));
    }
    for (const mediaAssetId of contentDocumentMediaIds) {
      const media = mediaReadiness.get(mediaAssetId);
      if (!media || media.type !== 'DOCUMENT' || !['UPLOADED', 'PROCESSED'].includes(media.status)
        || media.accessClass !== 'COURSE_CONTENT' || media.courseId !== course.id || media.lessonId !== null
        || media.uploaderId !== course.instructorId) {
        throw new UnprocessableEntityException(`Creator Content document ${mediaAssetId} is not ready for this course`);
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
    const { course, snapshot } = await this.preparePublishSnapshot(courseId, input);
    const lessonCount = snapshot.sections.reduce((total, section) => total + section.lessons.length, 0);
    return {
      ready: true as const,
      draftRevision: course.draftRevision,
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
      const lockedCourse = await tx.$queryRaw<Array<{ id: string; creator_resource_kind: string; creator_deleted_at: Date | null; draft_revision: number }>>`SELECT id, creator_resource_kind, creator_deleted_at, draft_revision FROM courses WHERE id = ${courseId} FOR UPDATE`;
      if (lockedCourse.length !== 1) throw new NotFoundException('Course not found');
      assertCreatorContentNotDeleted({
        creatorResourceKind: lockedCourse[0].creator_resource_kind,
        creatorDeletedAt: lockedCourse[0].creator_deleted_at,
      });
      if (lockedCourse[0].draft_revision !== course.draftRevision
        || (input.expectedDraftRevision !== undefined && lockedCourse[0].draft_revision !== input.expectedDraftRevision)) {
        throw new ConflictException('Course draft changed after readiness check. Check publisher readiness again before publishing.');
      }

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
          creatorResourceKind: snapshot.creatorResourceKind,
          sourceFingerprint: snapshot.sourceFingerprint,
          definitionQuality: input.definitionQuality ?? 'NATIVE_V2',
          title: snapshot.title,
          categoryId: snapshot.categoryId,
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
          creatorComposition: (snapshot.creatorComposition as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
          creatorContent: (snapshot.creatorContent as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
          creatorContentDocument: (snapshot.creatorContentDocument as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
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
            for (const transcript of sourceLesson ? selectDraftTranscripts(sourceLesson, sourceLesson.transcripts ?? []) : []) {
              await tx.lessonTranscript.upsert({
                where: { id: `version-${lessonVersion.id}-${transcript.id}` },
                create: {
                  id: `version-${lessonVersion.id}-${transcript.id}`,
                  lessonId: legacyLessonId,
                  lessonVersionId: lessonVersion.id,
                  sourceType: transcript.sourceType,
                  contentKind: transcript.contentKind,
                  provider: transcript.provider,
                  mediaAssetId: transcript.mediaAssetId,
                  model: transcript.model,
                  parentTranscriptId: transcript.parentTranscriptId,
                  language: transcript.language,
                  sourceLanguage: transcript.sourceLanguage,
                  status: transcript.status,
                  reviewStatus: transcript.reviewStatus,
                  reviewedBy: transcript.reviewedBy,
                  reviewedAt: transcript.reviewedAt,
                  fullText: transcript.fullText,
                  segments: transcript.segments === null
                    ? undefined
                    : transcript.segments as Prisma.InputJsonValue,
                  durationSec: transcript.durationSec,
                  durationExactSec: transcript.durationExactSec,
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
