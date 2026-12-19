import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import type { CreatorContentDocument } from '@lms/types';
import { cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { withCourseDraftLock } from '../../curriculum/application/course-authoring-command.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';

function primaryLessonData(document: CreatorContentDocument): Prisma.LessonUncheckedUpdateInput {
  const lesson = document.lesson;
  if (lesson.format === 'VIDEO') {
    return lesson.source.kind === 'YOUTUBE'
      ? { title: lesson.title, sourceType: 'YOUTUBE', videoUrl: lesson.source.url, mediaAssetId: null, content: null }
      : { title: lesson.title, sourceType: 'UPLOAD', videoUrl: null, mediaAssetId: lesson.source.mediaAssetId, content: null };
  }
  return {
    title: lesson.title,
    sourceType: 'UPLOAD',
    videoUrl: null,
    mediaAssetId: null,
    content: lesson.source.kind === 'TEXT' ? lesson.source.body : null,
  };
}

export async function syncCreatorContentPrimaryLesson(
  tx: Prisma.TransactionClient,
  courseId: string,
  document: CreatorContentDocument,
): Promise<CreatorContentDocument> {
  const primaryLessons = await tx.lesson.findMany({
    where: { draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null } },
    select: { id: true, title: true, sourceType: true, videoUrl: true, mediaAssetId: true, content: true },
  });
  if (primaryLessons.length !== 1) {
    throw new BadRequestException('Creator Content must contain exactly one primary lesson.');
  }
  const currentLesson = primaryLessons[0]!;
  const normalizedDocument: CreatorContentDocument = {
    ...document,
    lesson: { ...document.lesson, stableLessonKey: `lesson:${currentLesson.id}` },
  };
  const lessonData = primaryLessonData(normalizedDocument);
  const mediaSourceChanged = currentLesson.sourceType !== lessonData.sourceType
    || currentLesson.videoUrl !== (lessonData.videoUrl ?? null)
    || currentLesson.mediaAssetId !== (lessonData.mediaAssetId ?? null);
  const lessonContentChanged = currentLesson.title !== lessonData.title
    || currentLesson.sourceType !== lessonData.sourceType
    || currentLesson.videoUrl !== (lessonData.videoUrl ?? null)
    || currentLesson.mediaAssetId !== (lessonData.mediaAssetId ?? null)
    || currentLesson.content !== (lessonData.content ?? null);
  if (lessonContentChanged) {
    await tx.lesson.update({ where: { id: currentLesson.id }, data: lessonData });
  }
  if (mediaSourceChanged) {
    await tx.lessonTranscript.updateMany({
      where: { lessonId: currentLesson.id, lessonVersionId: null },
      data: { status: 'STALE' },
    });
    await tx.transcriptJob.updateMany({
      where: { lessonId: currentLesson.id, status: { in: ['QUEUED', 'PROCESSING'] } },
      data: { status: 'STALE', phase: 'STALE', lastError: 'STALE_MEDIA', completedAt: new Date() },
    });
  }
  return normalizedDocument;
}

@Injectable()
export class CourseManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async createCourse(input: { instructorId: string; validated: any }) {
    const { instructorId, validated } = input;
    const existingResult = (message: string, course: any) => ({ kind: 'result' as const, status: 200, message, course });
    const createdResult = async (message: string, course: any) => {
      await cacheInvalidatePattern('cache:courses:list:*');
      return { kind: 'result' as const, status: 201, message, course };
    };
    const conflict = (message: string) => ({ kind: 'conflict' as const, message });
    if (validated.creatorResourceKind === 'SKILL') {
      const id = validated.idempotencyKey!;
      const matches = (course: any) => course?.instructorId === instructorId && course.creatorResourceKind === 'SKILL'
        && course.title === validated.title && course.description === (validated.description ?? null)
        && Number(course.price) === validated.price;
      const existing = await this.prisma.course.findUnique({ where: { id } });
      if (existing) return matches(existing) ? existingResult('Skill draft already exists', existing) : conflict('Skill creation key is already used by another resource.');
      const slug = await this.generateUniqueSlug(validated.title);
      let course;
      try {
        course = await this.prisma.course.create({
          data: {
            id, title: validated.title, slug, description: validated.description, price: validated.price,
            level: validated.level, categoryId: validated.categoryId, instructorId, creatorResourceKind: 'SKILL',
            authoringDraft: {
              promise: {
                outcomes: [], targetLearners: [], prerequisites: [], workload: '',
                guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: '',
              },
              completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
              creatorComposition: { schemaVersion: 1, imports: [] },
            },
          },
        });
      } catch (error) {
        const replay = await this.prisma.course.findUnique({ where: { id } });
        if (replay && matches(replay)) return existingResult('Skill draft already exists', replay);
        if (replay) return conflict('Skill creation key is already used by another resource.');
        throw error;
      }
      return createdResult('Skill draft created successfully', course);
    }

    if (validated.creatorResourceKind === 'CONTENT') {
      if (validated.price > 0) throw new BadRequestException('Content không có giá riêng. Hãy đặt giá trong lộ trình.');
      validated.price = 0;
      const id = validated.idempotencyKey!;
      const contentFormat = validated.contentFormat!;
      const matches = (course: any) => {
        const draft = course?.authoringDraft as Record<string, any> | null;
        return course?.instructorId === instructorId && course.creatorResourceKind === 'CONTENT'
          && course.title === validated.title && course.description === (validated.description ?? null)
          && Number(course.price) === validated.price && draft?.creatorContentFormat === contentFormat;
      };
      const existing = await this.prisma.course.findUnique({ where: { id } });
      if (existing) return matches(existing) ? existingResult('Content draft already exists', existing) : conflict('Content creation key is already used by another resource.');
      const slug = await this.generateUniqueSlug(validated.title);
      let course;
      try {
        course = await this.prisma.$transaction(async (tx) => {
          const created = await tx.course.create({
            data: {
              id, title: validated.title, slug, description: validated.description, price: validated.price,
              level: validated.level, categoryId: validated.categoryId, instructorId, creatorResourceKind: 'CONTENT',
            },
          });
          const chapter = await tx.chapter.create({ data: { courseId: created.id, title: 'Nội dung chính', order: 0 } });
          await tx.lesson.create({
            data: { chapterId: chapter.id, title: validated.title, order: 0, sourceType: 'UPLOAD', content: null, isFree: false },
          });
          const authoringDraft = {
            creatorContentFormat: contentFormat,
            promise: {
              outcomes: [], targetLearners: ['Người học quan tâm đến chủ đề này'], prerequisites: [], workload: 'Một bài học',
              guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: 'Xem hoặc đọc bài học chính.',
            },
            completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
          };
          return tx.course.update({ where: { id: created.id }, data: { totalLessons: 1, authoringDraft: authoringDraft as Prisma.InputJsonValue } });
        });
      } catch (error) {
        const replay = await this.prisma.course.findUnique({ where: { id } });
        if (replay && matches(replay)) return existingResult('Content draft already exists', replay);
        if (replay) return conflict('Content creation key is already used by another resource.');
        throw error;
      }
      return createdResult('Content draft created successfully', course);
    }

    if (validated.format === 'SINGLE_VIDEO') {
      const id = validated.idempotencyKey!;
      const matches = (course: any) => {
        const draft = course?.authoringDraft as Record<string, any> | null;
        return course?.instructorId === instructorId && course.creatorResourceKind === 'COURSE'
          && course.title === validated.title && course.description === (validated.description ?? null)
          && Number(course.draftPrice ?? course.price) === validated.price
          && draft?.creatorContent?.format === 'SINGLE_VIDEO'
          && draft.creatorContent.primaryLessonKey?.startsWith('lesson:');
      };
      const existing = await this.prisma.course.findUnique({ where: { id } });
      if (existing) return matches(existing) ? existingResult('Single-video draft already exists', existing) : conflict('Single-video creation key is already used by another draft.');
      const slug = await this.generateUniqueSlug(validated.title);
      let course;
      try {
        course = await this.prisma.$transaction(async (tx) => {
          const created = await tx.course.create({
            data: {
              id, title: validated.title, slug, description: validated.description, price: validated.price,
              level: validated.level, categoryId: validated.categoryId, instructorId, creatorResourceKind: 'COURSE',
            },
          });
          const chapter = await tx.chapter.create({ data: { courseId: created.id, title: 'Primary video', order: 0 } });
          const lesson = await tx.lesson.create({
            data: { chapterId: chapter.id, title: validated.title, order: 0, sourceType: 'UPLOAD', isFree: validated.price === 0 },
          });
          const authoringDraft = {
            promise: {
              outcomes: [], targetLearners: [], prerequisites: [], workload: '',
              guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: '',
            },
            completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
            creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: `lesson:${lesson.id}`, tips: [], resources: [], sources: [], support: { mode: 'NONE' } },
          };
          return tx.course.update({ where: { id: created.id }, data: { totalLessons: 1, authoringDraft: authoringDraft as Prisma.InputJsonValue } });
        });
      } catch (error) {
        const replay = await this.prisma.course.findUnique({ where: { id } });
        if (replay && matches(replay)) return existingResult('Single-video draft already exists', replay);
        if (replay) return conflict('Single-video creation key is already used by another draft.');
        throw error;
      }
      return createdResult('Single-video draft created successfully', course);
    }

    const id = validated.idempotencyKey as string | undefined;
    const matches = (course: any) => course?.instructorId === instructorId && course.creatorResourceKind === 'COURSE'
      && course.title === validated.title && course.description === (validated.description ?? null)
      && Number(course.price) === validated.price && course.level === validated.level
      && course.categoryId === (validated.categoryId ?? null);
    if (id) {
      const existing = await this.prisma.course.findUnique({ where: { id } });
      if (existing) return matches(existing) ? existingResult('Course draft already exists', existing) : conflict('Course creation key is already used by another resource.');
    }
    const slug = await this.generateUniqueSlug(validated.title);
    let course;
    try {
      course = await this.prisma.course.create({
      data: {
        ...(id ? { id } : {}),
        title: validated.title, slug, description: validated.description, price: validated.price,
        level: validated.level, categoryId: validated.categoryId, instructorId, creatorResourceKind: 'COURSE',
      },
      });
    } catch (error) {
      if (!id) throw error;
      const replay = await this.prisma.course.findUnique({ where: { id } });
      if (replay && matches(replay)) return existingResult('Course draft already exists', replay);
      if (replay) return conflict('Course creation key is already used by another resource.');
      throw error;
    }
    return createdResult('Course created successfully', course);
  }

  async updateCourse(input: { courseId: string; instructorId: string; userRole: string; traceId: string; validated: any }) {
    const { courseId, instructorId, userRole, traceId, validated } = input;
    const { expectedRevision, ...validatedChanges } = validated;
    if (validated.status === 'PUBLISHED') return { kind: 'publish-forbidden' as const };

    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) return { kind: 'not-found' as const };
    if (validated.status !== undefined && validated.status !== course.status) return { kind: 'status-forbidden' as const };
    if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') return { kind: 'forbidden' as const };
    const eligibility = await checkCreatorMutationEligibility(instructorId, userRole, traceId);
    if (!eligibility.allowed) return { kind: 'creator-blocked' as const, statusCode: eligibility.statusCode, message: eligibility.message };

    const { updated, publicPriceChanged, categoryChanged } = await this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, { userId: instructorId, userRole });
      const current = locked.course;
      const currentCreatorContent = (current.authoringDraft as Record<string, any> | null)?.creatorContent;
      if (validated.authoringDraft && currentCreatorContent && !validated.authoringDraft.creatorContent) {
        throw new BadRequestException('Single-video format metadata must remain in every saved Creator draft.');
      }

      const isPreviouslyPublished = current.status === 'PUBLISHED' || ((await tx.courseVersion?.count({
        where: { courseId: current.id, publishedAt: { not: null } },
      })) ?? 0) > 0;
      let nextAuthoringDraft = current.authoringDraft ? { ...current.authoringDraft } : {};
      if (validated.authoringDraft) nextAuthoringDraft = { ...nextAuthoringDraft, ...validated.authoringDraft };
      const creatorContentDocument = current.creatorResourceKind === 'CONTENT'
        ? validated.authoringDraft?.creatorContentDocument as CreatorContentDocument | undefined
        : undefined;
      if (creatorContentDocument) {
        delete nextAuthoringDraft.creatorContentPartial;
        nextAuthoringDraft.creatorContentDocument = await syncCreatorContentPrimaryLesson(tx, courseId, creatorContentDocument);
      }
      const { price: requestedPrice, ...nonPriceChanges } = validatedChanges;
      if (isPreviouslyPublished) {
        const prevMetadata = nextAuthoringDraft.metadata && typeof nextAuthoringDraft.metadata === 'object'
          ? { ...(nextAuthoringDraft.metadata as Record<string, unknown>) }
          : {};
        nextAuthoringDraft.metadata = {
          ...prevMetadata,
          ...(validatedChanges.title !== undefined ? { title: validatedChanges.title } : {}),
          ...(validatedChanges.description !== undefined ? { description: validatedChanges.description } : {}),
          ...(validatedChanges.thumbnail !== undefined ? { thumbnail: validatedChanges.thumbnail } : {}),
          ...(validatedChanges.level !== undefined ? { level: validatedChanges.level } : {}),
          ...(validatedChanges.categoryId !== undefined ? { categoryId: validatedChanges.categoryId } : {}),
        };
      }
      const publicPriceChanged = !isPreviouslyPublished && requestedPrice !== undefined && Number(requestedPrice) !== current.price;
      const courseChanges: Prisma.CourseUncheckedUpdateInput = isPreviouslyPublished
        ? {
            ...(requestedPrice !== undefined ? { draftPrice: requestedPrice } : {}),
            authoringDraft: nextAuthoringDraft as unknown as Prisma.InputJsonValue,
            draftEditorIds: locked.editorIds,
          }
        : {
            ...nonPriceChanges,
            ...(requestedPrice === undefined ? {} : { price: requestedPrice }),
            authoringDraft: nextAuthoringDraft as Prisma.InputJsonValue,
            draftEditorIds: locked.editorIds,
          };
      const slug = !isPreviouslyPublished && validated.title && validated.title !== current.title
        ? await this.generateUniqueSlug(validated.title, current.id)
        : current.slug;
      const updated = await tx.course.update({
        where: { id: current.id },
        data: { ...courseChanges, ...(isPreviouslyPublished ? {} : { slug }), draftRevision: locked.nextRevision },
      });
      return {
        updated, publicPriceChanged,
        categoryChanged: !isPreviouslyPublished && validatedChanges.categoryId !== undefined && validatedChanges.categoryId !== current.categoryId,
      };
    });

    await Promise.all([
      cacheInvalidatePattern('cache:courses:list:*'),
      ...(publicPriceChanged ? [cacheInvalidate('cache:courses:price-range', 'cache:courses:price-range:public-v2')] : []),
      ...(categoryChanged ? [cacheInvalidate('cache:categories:all', 'cache:categories:public-v2')] : []),
    ]);
    return { kind: 'updated' as const, updated };
  }

  async deleteDraftCourse(input: { courseId: string; instructorId: string; userRole: string; traceId: string }) {
    const { courseId, instructorId, userRole, traceId } = input;
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) return { kind: 'not-found' as const };
    if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') return { kind: 'forbidden' as const };
    const eligibility = await checkCreatorMutationEligibility(instructorId, userRole, traceId);
    if (!eligibility.allowed) return { kind: 'creator-blocked' as const, statusCode: eligibility.statusCode, message: eligibility.message };
    const isCreatorContent = course.creatorResourceKind === 'CONTENT';
    if (isCreatorContent && course.instructorId !== instructorId) return { kind: 'forbidden' as const };
    if (isCreatorContent ? !['DRAFT', 'ARCHIVED'].includes(course.status) : course.status !== 'DRAFT') {
      return { kind: 'status-forbidden' as const };
    }

    const deletion = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM courses WHERE id = ${courseId} FOR UPDATE`;
      if (locked.length !== 1) return 'NOT_FOUND' as const;
      const current = await tx.course.findUnique({
        where: { id: courseId },
        select: {
          id: true, instructorId: true, status: true, creatorResourceKind: true, creatorDeletedAt: true,
          versions: { where: { publishedAt: { not: null } }, take: 1, select: { id: true } },
          enrollmentSignals: { take: 1, select: { id: true } },
          reviews: { take: 1, select: { id: true } },
          certificateTemplates: { take: 1, select: { id: true } },
          reviewSubmissions: { take: 1, select: { id: true } },
          workflowCommands: { take: 1, select: { id: true } },
        },
      });
      if (!current) return 'NOT_FOUND' as const;
      if (current.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') return 'FORBIDDEN' as const;
      if (current.creatorResourceKind === 'CONTENT') {
        if (current.instructorId !== instructorId) return 'FORBIDDEN' as const;
        if (current.status !== 'DRAFT' && current.status !== 'ARCHIVED') return 'STATUS_FORBIDDEN' as const;
        if (current.creatorDeletedAt != null) return 'CONTENT_DELETED' as const;
        await tx.course.update({ where: { id: courseId }, data: { creatorDeletedAt: new Date() } });
        return 'CONTENT_DELETED' as const;
      }
      if (current.status !== 'DRAFT') return 'STATUS_FORBIDDEN' as const;
      if (current.status !== 'DRAFT'
        || (current.versions?.length ?? 0) > 0 || (current.enrollmentSignals?.length ?? 0) > 0
        || (current.reviews?.length ?? 0) > 0 || (current.certificateTemplates?.length ?? 0) > 0
        || (current.reviewSubmissions?.length ?? 0) > 0
        || (current.workflowCommands?.length ?? 0) > 0) return 'RETAINED' as const;
      await tx.course.delete({ where: { id: courseId } });
      return 'DELETED' as const;
    });
    if (deletion === 'NOT_FOUND') return { kind: 'not-found-race' as const };
    if (deletion === 'FORBIDDEN') return { kind: 'ownership-changed' as const };
    if (deletion === 'STATUS_FORBIDDEN') return { kind: 'status-forbidden' as const };
    if (deletion === 'RETAINED') return { kind: 'retained' as const };
    await cacheInvalidatePattern('cache:courses:list:*');
    if (deletion === 'CONTENT_DELETED') return { kind: 'content-deleted' as const };
    return { kind: 'deleted' as const };
  }

  private async generateUniqueSlug(title: string, excludeId?: string): Promise<string> {
    const base = title.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');
    const existing = await this.prisma.course.findMany({
      where: { slug: { startsWith: base }, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { slug: true },
    });
    const slugs = new Set(existing.map((item) => item.slug));
    if (!slugs.has(base)) return base;
    let counter = 1;
    while (slugs.has(`${base}-${counter}`)) counter++;
    return `${base}-${counter}`;
  }

}
