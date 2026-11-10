import { ConflictException, NotFoundException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import { CreatorSkillCompositionSchema } from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { withCourseDraftLock } from './course-authoring-command.js';
import { planCourseChapterReorder } from '../domain/course-chapter-order.js';

@Injectable()
export class ChapterService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: { courseId: string; title: string; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, title, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const lastChapter = await tx.chapter.findFirst({
        where: { courseId, draftRemovedAt: null }, orderBy: { order: 'desc' },
      });
      const chapter = await tx.chapter.create({
        data: { title, order: (lastChapter?.order ?? -1) + 1, courseId },
      });
      await tx.course.update({
        where: { id: courseId }, data: { draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds },
      });
      return chapter;
    });
  }

  reorder(input: { courseId: string; expectedRevision: number; chapters: Array<{ id: string; order: number }>; actor: { userId: string; userRole: string } }) {
    const { courseId, expectedRevision, chapters, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const activeChapters = await tx.chapter.findMany({
        where: { courseId, draftRemovedAt: null }, select: { id: true, order: true }, orderBy: { order: 'asc' },
      });
      const currentDraft = locked.course.authoringDraft ?? {};
      const currentComposition = locked.course.creatorResourceKind === 'COURSE' ? currentDraft.creatorComposition : undefined;
      const plan = planCourseChapterReorder({
        chapters: activeChapters, orderedChapterIds: chapters.map(({ id }) => id), composition: currentComposition,
      });
      for (const item of plan.chapterOrder) {
        const updated = await tx.chapter.updateMany({
          where: { id: item.id, courseId, draftRemovedAt: null }, data: { order: item.order },
        });
        if (updated.count !== 1) throw new ConflictException('Course chapters changed while saving their order. Reload the latest draft and try again.');
      }
      const nextDraft = locked.course.creatorResourceKind === 'COURSE'
        && ('creatorComposition' in currentDraft || plan.composition.imports.length > 0)
        ? { ...currentDraft, creatorComposition: plan.composition }
        : undefined;
      await tx.course.update({
        where: { id: courseId },
        data: {
          draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds,
          ...(nextDraft ? { authoringDraft: nextDraft as unknown as Prisma.InputJsonValue } : {}),
        },
      });
    });
  }

  update(input: { courseId: string; chapterId: string; data: Prisma.ChapterUpdateInput; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, chapterId, data, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const existing = await tx.chapter.findFirst({ where: { id: chapterId, courseId, draftRemovedAt: null } });
      if (!existing) throw new NotFoundException('Chapter not found');
      const updated = await tx.chapter.update({ where: { id: chapterId, courseId }, data });
      await tx.course.update({
        where: { id: courseId }, data: { draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds },
      });
      return updated;
    });
  }

  delete(input: { courseId: string; chapterId: string; expectedRevision?: number; actor: { userId: string; userRole: string } }) {
    const { courseId, chapterId, expectedRevision, actor } = input;
    return this.prisma.$transaction(async (tx) => {
      const locked = await withCourseDraftLock(tx, courseId, expectedRevision, actor);
      const existing = await tx.chapter.findFirst({ where: { id: chapterId, courseId, draftRemovedAt: null } });
      if (!existing) throw new NotFoundException('Chapter not found');
      const currentDraft = locked.course.authoringDraft ?? {};
      const parsed = CreatorSkillCompositionSchema.safeParse((currentDraft as Record<string, unknown>).creatorComposition ?? { schemaVersion: 1, imports: [] });
      if (!parsed.success) throw new ConflictException('Course Skill composition metadata is invalid; reload the latest draft before removing content.');
      const owningImport = parsed.data.imports.find((entry) => entry.targetSectionKeys.includes(`section:${chapterId}`));
      const sectionIds = owningImport ? owningImport.targetSectionKeys.map((key) => key.replace(/^section:/, '')) : [chapterId];
      const activeSections = await tx.chapter.findMany({
        where: { id: { in: sectionIds }, courseId, draftRemovedAt: null }, select: { id: true },
      });
      const removedAt = new Date();
      await tx.chapter.updateMany({
        where: { id: { in: activeSections.map(({ id }) => id) }, courseId, draftRemovedAt: null }, data: { draftRemovedAt: removedAt },
      });
      await tx.lesson.updateMany({
        where: { chapterId: { in: activeSections.map(({ id }) => id) }, draftRemovedAt: null }, data: { draftRemovedAt: removedAt },
      });
      const nextComposition = owningImport
        ? { schemaVersion: 1 as const, imports: parsed.data.imports.filter((entry) => entry.sourceSkillId !== owningImport.sourceSkillId) }
        : parsed.data;
      const totals = await tx.lesson.aggregate({
        where: { draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null } }, _count: { _all: true }, _sum: { duration: true },
      });
      await tx.course.update({
        where: { id: courseId },
        data: {
          draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds,
          authoringDraft: { ...currentDraft, creatorComposition: nextComposition } as unknown as Prisma.InputJsonValue,
          totalLessons: totals._count._all, totalDuration: totals._sum.duration ?? 0,
        },
      });
    });
  }
}
