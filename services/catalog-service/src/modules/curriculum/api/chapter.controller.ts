import crypto from 'node:crypto';
import { Controller, Delete, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../../../common/http.js';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../../lib/prisma-errors.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { ChapterService } from '../application/chapter.service.js';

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
  constructor(prisma: PrismaService, private readonly chapterService: ChapterService = new ChapterService(prisma)) {}

  // Controller methods
  /** POST /api/courses/:courseId/chapters - Them chuong vao khoa hoc */
  @Post()
  async createChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const validated = createChapterSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      const chapter = await this.chapterService.create({ courseId: req.params.courseId, title: validated.title, expectedRevision, actor });
      return res.status(201).json({ success: true, code: 201, message: 'Chapter created successfully', data: chapter, trace_id: traceId } satisfies ApiResponse<typeof chapter>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return handlePrismaError(err, res, traceId, 'createChapter');
    }
  }

  /** PUT /api/courses/:courseId/chapters/reorder - Sap xep lai chuong */
  @Put('reorder')
  async reorderChapters(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const { chapters, expectedRevision } = reorderSchema.parse(req.body);
      await this.chapterService.reorder({ courseId: req.params.courseId, chapters, expectedRevision, actor });
      return res.status(200).json({ success: true, code: 200, message: 'Chapters reordered successfully', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return handlePrismaError(err, res, traceId, 'reorderChapters');
    }
  }

  /** PUT /api/courses/:courseId/chapters/:chapterId - Cap nhat chuong */
  @Put(':chapterId')
  async updateChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const validated = updateChapterSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      const chapter = await this.chapterService.update({ courseId: req.params.courseId, chapterId: req.params.chapterId, data: validated, expectedRevision, actor });
      return res.status(200).json({ success: true, code: 200, message: 'Chapter updated successfully', data: chapter, trace_id: traceId } satisfies ApiResponse<typeof chapter>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return handlePrismaError(err, res, traceId, 'updateChapter');
    }
  }

  /** DELETE /api/courses/:courseId/chapters/:chapterId - Xoa chuong */
  @Delete(':chapterId')
  async deleteChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      await this.chapterService.delete({ courseId: req.params.courseId, chapterId: req.params.chapterId, expectedRevision, actor });
      return res.status(200).json({ success: true, code: 200, message: 'Chapter deleted successfully', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteChapter');
    }
  }
}
