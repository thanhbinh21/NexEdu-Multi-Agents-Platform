import crypto from 'node:crypto';
import { Controller, Delete, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { checkCreatorMutationEligibility } from '../lib/auth-client.js';

const createChapterSchema = z.object({
  title: z.string().min(2, 'Chapter title must be at least 2 characters'),
});

const updateChapterSchema = z.object({
  title: z.string().min(2).optional(),
  isPublished: z.boolean().optional(),
});

const reorderSchema = z.object({
  chapters: z.array(z.object({ id: z.string().uuid(), order: z.number().int().min(0) })),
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
@Roles('instructor', 'admin')
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
export class ChapterController {
  constructor(private readonly prisma: PrismaService) {}

  // Kiem tra quyen so huu khoa hoc, admin co the bypass
  private async verifyCourseOwnership(courseId: string, instructorId: string, userRole?: string) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) return { error: 'Course not found', status: 404 };
    if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
      return { error: 'Forbidden — not your course', status: 403 };
    }
    return { course };
  }

  /** POST /api/courses/:courseId/chapters - Them chuong vao khoa hoc */
  @Post()
  async createChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const { error, status } = await this.verifyCourseOwnership(req.params.courseId, instructorId, userRole);
      if (error) {
        const response: ApiResponse<null> = { success: false, code: status!, message: error, data: null, trace_id: traceId };
        return res.status(status!).json(response);
      }
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = createChapterSchema.parse(req.body);

      // Tu dong gan thu tu (them vao cuoi)
      const lastChapter = await this.prisma.chapter.findFirst({
        where: { courseId: req.params.courseId },
        orderBy: { order: 'desc' },
      });
      const order = (lastChapter?.order ?? -1) + 1;

      const chapter = await this.prisma.chapter.create({
        data: {
          title: validated.title,
          order,
          courseId: req.params.courseId,
        },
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

  /** PUT /api/courses/:courseId/chapters/:chapterId - Cap nhat chuong */
  @Put(':chapterId')
  async updateChapter(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const { error, status } = await this.verifyCourseOwnership(req.params.courseId, instructorId, userRole);
      if (error) {
        const response: ApiResponse<null> = { success: false, code: status!, message: error, data: null, trace_id: traceId };
        return res.status(status!).json(response);
      }
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = updateChapterSchema.parse(req.body);

      const chapter = await this.prisma.chapter.update({
        where: { id: req.params.chapterId, courseId: req.params.courseId },
        data: validated,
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
      const { error, status } = await this.verifyCourseOwnership(req.params.courseId, instructorId, userRole);
      if (error) {
        const response: ApiResponse<null> = { success: false, code: status!, message: error, data: null, trace_id: traceId };
        return res.status(status!).json(response);
      }
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      await this.prisma.chapter.delete({
        where: { id: req.params.chapterId, courseId: req.params.courseId },
      });

      const response: ApiResponse<null> = {
        success: true, code: 200, message: 'Chapter deleted successfully', data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteChapter');
    }
  }

  /** PUT /api/courses/:courseId/chapters/reorder - Sap xep lai chuong */
  @Put('reorder')
  async reorderChapters(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const { error, status } = await this.verifyCourseOwnership(req.params.courseId, instructorId, userRole);
      if (error) {
        const response: ApiResponse<null> = { success: false, code: status!, message: error, data: null, trace_id: traceId };
        return res.status(status!).json(response);
      }
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const { chapters } = reorderSchema.parse(req.body);

      // Cap nhat thu tu dong loat trong transaction
      await this.prisma.$transaction(
        chapters.map(({ id, order }) =>
          this.prisma.chapter.update({ where: { id, courseId: req.params.courseId }, data: { order } })
        )
      );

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
}
