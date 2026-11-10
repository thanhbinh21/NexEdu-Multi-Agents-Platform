import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { withCourseDraftLock } from './course-authoring-command.js';
import { inferSourceType, validateLessonVideoSource } from '../domain/lesson-media-policy.js';

@Injectable()
export class LessonService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: { courseId: string; chapterId: string; data: any; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, chapterId, data, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const chapter = await tx.chapter.findFirst({ where: { id: chapterId, courseId, draftRemovedAt: null } });
      if (!chapter) throw new NotFoundException('Chapter not found in course');
      const last = await tx.lesson.findFirst({ where: { chapterId, draftRemovedAt: null }, orderBy: { order: 'desc' } });
      const created = await tx.lesson.create({
        data: {
          title: data.title, isFree: data.isFree, sourceType: data.sourceType,
          videoUrl: data.videoUrl ?? null, mediaAssetId: data.mediaAssetId ?? null,
          content: data.content?.trim() || null, order: (last?.order ?? -1) + 1, chapterId,
        },
      });
      await tx.course.update({
        where: { id: courseId },
        data: { totalLessons: { increment: 1 }, draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds },
      });
      return created;
    });
  }

  reorder(input: { courseId: string; chapterId: string; lessons: Array<{ id: string; order: number }>; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, chapterId, lessons, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const chapter = await tx.chapter.findFirst({ where: { id: chapterId, courseId, draftRemovedAt: null }, select: { id: true } });
      if (!chapter) throw new NotFoundException('Chapter not found in this Course');
      for (const item of lessons) {
        await tx.lesson.updateMany({ where: { id: item.id, chapterId, draftRemovedAt: null }, data: { order: item.order } });
      }
      await tx.course.update({
        where: { id: courseId }, data: { draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds },
      });
    });
  }

  update(input: { courseId: string; chapterId: string; lessonId: string; data: any; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, chapterId, lessonId, data, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const current = await tx.lesson.findFirst({
        where: { id: lessonId, chapterId, draftRemovedAt: null, chapter: { courseId } },
        include: { chapter: { select: { id: true, title: true, course: { select: { category: { select: { name: true } } } } } } },
      });
      if (!current) throw new NotFoundException('Lesson not found');
      const hasVideoField = Object.prototype.hasOwnProperty.call(data, 'videoUrl');
      const nextSourceType = data.sourceType ?? current.sourceType ?? inferSourceType(current.videoUrl);
      const nextVideoUrl = hasVideoField ? data.videoUrl : current.videoUrl;
      const sourceError = validateLessonVideoSource(nextSourceType, nextVideoUrl || undefined);
      if (sourceError) throw new BadRequestException(sourceError);
      const updated = await tx.lesson.update({ where: { id: lessonId, chapterId }, data });
      if (updated.mediaAssetId !== current.mediaAssetId || updated.sourceType !== current.sourceType || updated.videoUrl !== current.videoUrl) {
        await tx.lessonTranscript.updateMany({ where: { lessonId: current.id, lessonVersionId: null }, data: { status: 'STALE' } });
        await tx.transcriptJob.updateMany({
          where: { lessonId: current.id, status: { in: ['QUEUED', 'PROCESSING'] } },
          data: { status: 'STALE', phase: 'STALE', lastError: 'STALE_MEDIA', completedAt: new Date() },
        });
      }
      await tx.course.update({
        where: { id: courseId }, data: { draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds },
      });
      if (data.duration !== undefined) {
        const result = await tx.lesson.aggregate({ where: { chapter: { courseId }, draftRemovedAt: null }, _sum: { duration: true } });
        await tx.course.update({ where: { id: courseId }, data: { totalDuration: result._sum.duration || 0 } });
      }
      return updated;
    });
  }

  delete(input: { courseId: string; chapterId: string; lessonId: string; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, chapterId, lessonId, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const existing = await tx.lesson.findFirst({ where: { id: lessonId, chapterId, draftRemovedAt: null, chapter: { courseId } } });
      if (!existing) throw new NotFoundException('Lesson not found');
      await tx.lesson.update({ where: { id: lessonId }, data: { draftRemovedAt: new Date() } });
      await tx.course.update({
        where: { id: courseId },
        data: { totalLessons: { decrement: 1 }, draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds },
      });
    });
  }
}
