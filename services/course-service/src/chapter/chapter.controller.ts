import crypto from 'node:crypto';
import { Controller, Delete, NotFoundException, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { z } from 'zod';
import { ConflictException } from '@nestjs/common';
import { CreatorSkillCompositionSchema, type ApiResponse } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { checkCreatorMutationEligibility } from '../lib/auth-client.js';
import { withCourseDraftLock } from '../course/course-authoring-command.js';
import { planCourseChapterReorder } from './course-chapter-order.js';

const createChapterSchema = z.object({
  title: z.string().min(2, 'Chapter title must be at least 2 characters'),
});

const updateChapterSchema = z.object({
  title: z.string().min(2).optional(),
  isPublished: z.boolean().optional(),
});

const reorderSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  // Chapter IDs are opaque database strings; legacy Course chapters are not
  // necessarily UUIDs. Membership in this Course is checked under the draft lock.
  chapters: z.array(z.object({ id: z.string().min(1).max(255), order: z.number().int().min(0) })),
}).strict().superRefine((value, context) => {
  if (new Set(value.chapters.map((chapter) => chapter.id)).size !== value.chapters.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Chapter order contains duplicate IDs.' });
  }
  if (value.chapters.some((chapter, index) => chapter.order !== index)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Chapter order must be a complete sequence starting at zero.' });
  }
});

async function creatorMutationBlock(req: Request, res: Response, traceId: string): Promise<Response | null> {
  const userId = req.user?.userId || String(req.headers['x-user-id'] || '');
  const userRole = req.user?.userRole || String(req.headers['x-user-role'] || '');
  const decision = await checkCreatorMutationEligibility(userId, userRole, traceId);
  if (decision.allowed) return null;
  return res.status(decision.statusCode).json({
    success: false,
    code: decision.statusCode,
    message: decision.message,
    data: null,
    trace_id: traceId,
  } satisfies ApiResponse<null>);
}

@Controller('api/courses/:courseId/chapters')
@Roles('creator', 'admin')
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
export class ChapterController {
  constructor(private readonly prisma: PrismaService) {}

  // Controller methods
  /** POST /api/courses/:courseId/chapters - Them chuong vao khoa hoc */
  @Post()
  async createChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = createChapterSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;

      const chapter = await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(
          tx,
          req.params.courseId,
          expectedRevision,
          { userId: instructorId, userRole },
        );

        const lastChapter = await tx.chapter.findFirst({
          where: { courseId: req.params.courseId, draftRemovedAt: null },
          orderBy: { order: 'desc' },
        });
        const order = (lastChapter?.order ?? -1) + 1;

        const newChapter = await tx.chapter.create({
          data: {
            title: validated.title,
            order,
            courseId: req.params.courseId,
          },
        });

        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
          },
        });

        return newChapter;
      });

      const response: ApiResponse<typeof chapter> = {
        success: true, code: 201, message: 'Chapter created successfully', data: chapter, trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }
      return handlePrismaError(err, res, traceId, 'createChapter');
    }
  }

  /** PUT /api/courses/:courseId/chapters/reorder - Sap xep lai chuong */
  @Put('reorder')
  async reorderChapters(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const { chapters, expectedRevision } = reorderSchema.parse(req.body);

      await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(
          tx,
          req.params.courseId,
          expectedRevision,
          { userId: instructorId, userRole },
        );

        const activeChapters = await tx.chapter.findMany({
          where: { courseId: req.params.courseId, draftRemovedAt: null },
          select: { id: true, order: true },
          orderBy: { order: 'asc' },
        });
        const currentDraft = locked.course.authoringDraft ?? {};
        const currentComposition = locked.course.creatorResourceKind === 'COURSE'
          ? currentDraft.creatorComposition
          : undefined;
        const plan = planCourseChapterReorder({
          chapters: activeChapters,
          orderedChapterIds: chapters.map((chapter) => chapter.id),
          composition: currentComposition,
        });

        for (const item of plan.chapterOrder) {
          const updated = await tx.chapter.updateMany({
            where: { id: item.id, courseId: req.params.courseId, draftRemovedAt: null },
            data: { order: item.order },
          });
          if (updated.count !== 1) {
            throw new ConflictException('Course chapters changed while saving their order. Reload the latest draft and try again.');
          }
        }

        const nextDraft = locked.course.creatorResourceKind === 'COURSE'
          && ('creatorComposition' in currentDraft || plan.composition.imports.length > 0)
          ? { ...currentDraft, creatorComposition: plan.composition }
          : undefined;
        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
            ...(nextDraft ? { authoringDraft: nextDraft as unknown as Prisma.InputJsonValue } : {}),
          },
        });
      });

      const response: ApiResponse<null> = {
        success: true, code: 200, message: 'Chapters reordered successfully', data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }
      return handlePrismaError(err, res, traceId, 'reorderChapters');
    }
  }

  /** PUT /api/courses/:courseId/chapters/:chapterId - Cap nhat chuong */
  @Put(':chapterId')
  async updateChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = updateChapterSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;

      const chapter = await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(
          tx,
          req.params.courseId,
          expectedRevision,
          { userId: instructorId, userRole },
        );

        const existingChapter = await tx.chapter.findFirst({
          where: { id: req.params.chapterId, courseId: req.params.courseId, draftRemovedAt: null },
        });
        if (!existingChapter) {
          throw new NotFoundException('Chapter not found');
        }

        const updated = await tx.chapter.update({
          where: { id: req.params.chapterId, courseId: req.params.courseId },
          data: validated,
        });

        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
          },
        });

        return updated;
      });

      const response: ApiResponse<typeof chapter> = {
        success: true, code: 200, message: 'Chapter updated successfully', data: chapter, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }
      return handlePrismaError(err, res, traceId, 'updateChapter');
    }
  }

  /** DELETE /api/courses/:courseId/chapters/:chapterId - Xoa chuong */
  @Delete(':chapterId')
  async deleteChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;

      await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(
          tx,
          req.params.courseId,
          expectedRevision,
          { userId: instructorId, userRole },
        );

        const existingChapter = await tx.chapter.findFirst({
          where: { id: req.params.chapterId, courseId: req.params.courseId, draftRemovedAt: null },
        });
        if (!existingChapter) {
          throw new NotFoundException('Chapter not found');
        }

        const currentDraft = locked.course.authoringDraft ?? {};
        const rawComposition = (currentDraft as Record<string, unknown>).creatorComposition;
        const parsedComposition = CreatorSkillCompositionSchema.safeParse(rawComposition ?? { schemaVersion: 1, imports: [] });
        if (!parsedComposition.success) {
          throw new ConflictException('Course Skill composition metadata is invalid; reload the latest draft before removing content.');
        }
        const owningImport = parsedComposition.data.imports.find((entry) => entry.targetSectionKeys
          .some((key) => key === `section:${req.params.chapterId}`));
        const sectionIds = owningImport
          ? owningImport.targetSectionKeys.map((key) => key.replace(/^section:/, ''))
          : [req.params.chapterId];
        const activeSections = await tx.chapter.findMany({
          where: { id: { in: sectionIds }, courseId: req.params.courseId, draftRemovedAt: null },
          select: { id: true },
        });

        const removedAt = new Date();
        await tx.chapter.updateMany({
          where: { id: { in: activeSections.map((section) => section.id) }, courseId: req.params.courseId, draftRemovedAt: null },
          data: { draftRemovedAt: removedAt },
        });
        await tx.lesson.updateMany({
          where: { chapterId: { in: activeSections.map((section) => section.id) }, draftRemovedAt: null },
          data: { draftRemovedAt: removedAt },
        });
        const nextComposition = owningImport
          ? { schemaVersion: 1 as const, imports: parsedComposition.data.imports.filter((entry) => entry.sourceSkillId !== owningImport.sourceSkillId) }
          : parsedComposition.data;
        const lessonTotals = await tx.lesson.aggregate({
          where: { draftRemovedAt: null, chapter: { courseId: req.params.courseId, draftRemovedAt: null } },
          _count: { _all: true },
          _sum: { duration: true },
        });
        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
            authoringDraft: {
              ...currentDraft,
              creatorComposition: nextComposition,
            } as unknown as Prisma.InputJsonValue,
            totalLessons: lessonTotals._count._all,
            totalDuration: lessonTotals._sum.duration ?? 0,
          },
        });
      });

      const response: ApiResponse<null> = {
        success: true, code: 200, message: 'Chapter deleted successfully', data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteChapter');
    }
  }
}
