import crypto from 'node:crypto';
import { Controller, Delete, Get, NotFoundException, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { fetchWithTimeout } from '../lib/http.js';
import { queueAutoSttForLesson } from '../lib/transcript-jobs.js';
import { AuthGuard, internalHeaders, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { checkCreatorMutationEligibility, checkCurrentAccountAccess } from '../lib/auth-client.js';
import { withCourseDraftLock } from '../course/course-authoring-command.js';

// ─── Validation Schemas ───────────────────────────────────────────────────────

const createLessonSchema = z.object({
  title: z.string().min(2, 'Lesson title must be at least 2 characters'),
  isFree: z.boolean().default(false),
  sourceType: z.enum(['UPLOAD', 'YOUTUBE']).default('UPLOAD'),
  videoUrl: z.string().url('Invalid video URL').nullable().optional(),
  mediaAssetId: z.string().uuid('Invalid media asset ID').nullable().optional(),
  content: z.string().max(5000, 'Lesson content is too long').optional(),
});

const updateLessonSchema = z.object({
  title: z.string().min(2).optional(),
  videoUrl: z.string().url('Invalid video URL').nullable().optional(),
  mediaAssetId: z.string().uuid('Invalid media asset ID').nullable().optional(),
  sourceType: z.enum(['UPLOAD', 'YOUTUBE']).optional(),
  duration: z.number().int().min(0).optional(), // seconds
  isPublished: z.boolean().optional(),
  isFree: z.boolean().optional(),
  content: z.string().max(5000, 'Lesson content is too long').nullable().optional(),
});

const reorderLessonsSchema = z.object({
  lessons: z.array(
    z.object({
      id: z.string().uuid('Invalid lesson id'),
      order: z.number().int().min(0),
    })
  ).min(1, 'At least one lesson required to reorder'),
});

async function creatorMutationBlock(req: Request, res: Response, traceId: string): Promise<Response | null> {
  const userId = req.user?.userId || String(req.headers['x-user-id'] || '');
  const userRole = req.user?.userRole || String(req.headers['x-user-role'] || '');
  const decision = await checkCreatorMutationEligibility(userId, userRole, traceId);
  if (decision.allowed) return null;
  return res.status(decision.statusCode).json({ success: false, code: decision.statusCode, message: decision.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
}

function isYoutubeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('youtube.com') || parsed.hostname.includes('youtu.be');
  } catch {
    return false;
  }
}

function inferSourceType(videoUrl?: string | null): 'UPLOAD' | 'YOUTUBE' {
  return videoUrl && isYoutubeUrl(videoUrl) ? 'YOUTUBE' : 'UPLOAD';
}

function validateLessonVideoSource(sourceType: 'UPLOAD' | 'YOUTUBE', videoUrl?: string | null) {
  if (sourceType === 'YOUTUBE') {
    if (!videoUrl) {
      return 'YouTube lesson requires videoUrl';
    }
    if (!isYoutubeUrl(videoUrl)) {
      return 'YouTube lesson must use youtube.com or youtu.be URL';
    }
  }
  return null;
}

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');

async function checkEnrollment(userId: string, courseId: string, courseVersionId: string, traceId: string): Promise<boolean | null> {
  try {
    const res = await fetchWithTimeout(
      `${LEARNING_SERVICE_URL}/internal/enrollment/check?userId=${encodeURIComponent(userId)}&courseId=${encodeURIComponent(courseId)}&courseVersionId=${encodeURIComponent(courseVersionId)}`,
      {
        headers: {
          ...internalHeaders('course-service', traceId),
        },
      },
    );

    if (!res.ok) return null;
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const envelope = json as Record<string, unknown>;
    if (envelope.success !== true || envelope.code !== res.status || !envelope.data
      || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) return null;
    const data = envelope.data as Record<string, unknown>;
    if (typeof data.enrolled !== 'boolean'
      || (data.courseVersionId !== null && typeof data.courseVersionId !== 'string')
      || !['ACTIVE', 'NOT_ENROLLED', 'REVOKED', 'COURSE_VERSION_MISMATCH'].includes(String(data.reason))) return null;
    if (data.enrolled) return data.reason === 'ACTIVE' && data.courseVersionId === courseVersionId;
    return false;
  } catch (err) {
    logger.warn({ err, userId, courseId }, 'checkEnrollment failed — deny playback');
    return null;
  }
}

@Controller()
export class LessonController {
  constructor(private readonly prisma: PrismaService) {}

  /** POST - Them bai hoc vao chuong */
  @Post('api/courses/:courseId/chapters/:chapterId/lessons')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async createLesson(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = createLessonSchema.parse(req.body);
      const sourceError = validateLessonVideoSource(validated.sourceType, validated.videoUrl);
      if (sourceError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: sourceError, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }

      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;

      const lesson = await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(
          tx,
          req.params.courseId,
          expectedRevision,
          { userId: instructorId, userRole },
        );

        const chapter = await tx.chapter.findFirst({
          where: { id: req.params.chapterId, courseId: req.params.courseId, draftRemovedAt: null },
        });
        if (!chapter) {
          throw new NotFoundException('Chapter not found in course');
        }

        const lastLesson = await tx.lesson.findFirst({
          where: { chapterId: req.params.chapterId, draftRemovedAt: null },
          orderBy: { order: 'desc' },
        });
        const order = (lastLesson?.order ?? -1) + 1;

        const created = await tx.lesson.create({
          data: {
            title: validated.title,
            isFree: validated.isFree,
            sourceType: validated.sourceType,
            videoUrl: validated.videoUrl ?? null,
            mediaAssetId: validated.mediaAssetId ?? null,
            content: validated.content?.trim() || null,
            order,
            chapterId: req.params.chapterId,
          },
        });

        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            totalLessons: { increment: 1 },
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
          },
        });

        return created;
      });

      const response: ApiResponse<typeof lesson> = {
        success: true, code: 201, message: 'Lesson created successfully', data: lesson, trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }
      return handlePrismaError(err, res, traceId, 'createLesson');
    }
  }

  /** PUT - Sap xep lai bai hoc trong chuong */
  @Put('api/courses/:courseId/chapters/:chapterId/lessons/reorder')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async reorderLessons(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const { lessons } = reorderLessonsSchema.parse(req.body);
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

        const chapter = await tx.chapter.findFirst({
          where: { id: req.params.chapterId, courseId: req.params.courseId, draftRemovedAt: null },
          select: { id: true },
        });
        if (!chapter) throw new NotFoundException('Chapter not found in this Course');

        for (const item of lessons) {
          await tx.lesson.updateMany({
            where: { id: item.id, chapterId: req.params.chapterId, draftRemovedAt: null },
            data: { order: item.order },
          });
        }

        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
          },
        });
      });

      const response: ApiResponse<null> = {
        success: true, code: 200, message: 'Lessons reordered successfully', data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }
      return handlePrismaError(err, res, traceId, 'reorderLessons');
    }
  }

  /** PUT - Cap nhat bai hoc */
  @Put('api/courses/:courseId/chapters/:chapterId/lessons/:lessonId')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async updateLesson(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const instructorId = req.user?.userId || '';
    const userRole = req.user?.userRole || '';

    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;

      const validated = updateLessonSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;

      const { lesson, courseInfo, chapterTitle, categoryName } = await this.prisma.$transaction(async (tx) => {
        const locked = await withCourseDraftLock(
          tx,
          req.params.courseId,
          expectedRevision,
          { userId: instructorId, userRole },
        );

        const currentLesson = await tx.lesson.findFirst({
          where: { id: req.params.lessonId, chapterId: req.params.chapterId, draftRemovedAt: null },
          include: {
            chapter: {
              select: {
                id: true,
                title: true,
                course: {
                  select: {
                    category: { select: { name: true } },
                  },
                },
              },
            },
          },
        });

        if (!currentLesson) {
          throw new NotFoundException('Lesson not found');
        }

        const hasVideoField = Object.prototype.hasOwnProperty.call(validated, 'videoUrl');
        const nextSourceType = validated.sourceType ?? currentLesson.sourceType ?? inferSourceType(currentLesson.videoUrl);
        const nextVideoUrl = hasVideoField ? validated.videoUrl : currentLesson.videoUrl;
        const sourceError = validateLessonVideoSource(nextSourceType, nextVideoUrl || undefined);
        if (sourceError) {
          throw new z.ZodError([{ path: ['videoUrl'], message: sourceError, code: 'custom' }]);
        }

        const updated = await tx.lesson.update({
          where: { id: req.params.lessonId, chapterId: req.params.chapterId },
          data: validated,
        });

        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
          },
        });

        if (validated.duration !== undefined) {
          const result = await tx.lesson.aggregate({
            where: { chapter: { courseId: req.params.courseId }, draftRemovedAt: null },
            _sum: { duration: true },
          });
          await tx.course.update({
            where: { id: req.params.courseId },
            data: { totalDuration: result._sum.duration || 0 },
          });
        }

        return {
          lesson: updated,
          courseInfo: locked.course,
          chapterTitle: currentLesson.chapter?.title ?? null,
          categoryName: currentLesson.chapter?.course?.category?.name ?? null,
        };
      });

      await queueAutoSttForLesson({
        ...lesson,
        chapterTitle,
        courseTitle: courseInfo.title ?? null,
        courseDescription: courseInfo.description ?? null,
        courseLevel: courseInfo.level ?? null,
        courseCategory: categoryName,
      }, traceId);

      const lessonResponse = {
        ...lesson,
        sourceType: lesson.sourceType || inferSourceType(lesson.videoUrl),
      };

      const response: ApiResponse<typeof lessonResponse> = {
        success: true, code: 200, message: 'Lesson updated successfully', data: lessonResponse, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const response: ApiResponse<null> = { success: false, code: 400, message: err.errors[0].message, data: null, trace_id: traceId };
        return res.status(400).json(response);
      }
      return handlePrismaError(err, res, traceId, 'updateLesson');
    }
  }

  /** DELETE - Xoa bai hoc */
  @Delete('api/courses/:courseId/chapters/:chapterId/lessons/:lessonId')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async deleteLesson(@Req() req: Request, @Res() res: Response) {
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

        const existingLesson = await tx.lesson.findFirst({
          where: { id: req.params.lessonId, chapterId: req.params.chapterId, draftRemovedAt: null },
        });
        if (!existingLesson) {
          throw new NotFoundException('Lesson not found');
        }

        const removedAt = new Date();
        await tx.lesson.update({
          where: { id: req.params.lessonId },
          data: { draftRemovedAt: removedAt },
        });

        await tx.course.update({
          where: { id: req.params.courseId },
          data: {
            totalLessons: { decrement: 1 },
            draftRevision: locked.nextRevision,
            draftEditorIds: locked.editorIds,
          },
        });
      });

      const response: ApiResponse<null> = {
        success: true, code: 200, message: 'Lesson deleted successfully', data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteLesson');
    }
  }

  /** Playback reads immutable lesson content from the learner's pinned course version. */
  @Get('api/course-versions/:courseVersionId/lessons/:lessonVersionId/playback')
  async getLessonPlayback(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = ((req.headers['x-user-id'] as string) || '').trim();
    const { courseVersionId, lessonVersionId } = req.params;

    try {
      const lesson = await this.prisma.lessonVersion.findUnique({
        where: { id: lessonVersionId },
        include: { sectionVersion: { include: { courseVersion: { include: { course: { select: { instructorId: true, servingStatus: true } } } } } } },
      });

      if (!lesson) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const version = lesson.sectionVersion.courseVersion;
      const courseId = version.courseId;
      if (version.id !== courseVersionId || !['PUBLISHED', 'RETIRED'].includes(version.status)) {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403, message: 'Lesson is not available for playback', data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      if (!['AVAILABLE', 'UNAVAILABLE'].includes(version.course.servingStatus)) {
        return res.status(503).json({
          success: false, code: 503, message: 'Course serving status is unavailable', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      if (!lesson.videoUrl && !lesson.mediaAssetId) {
        const bad: ApiResponse<null> = {
          success: false, code: 400, message: 'Lesson has no video source', data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const actorRole = String(req.headers['x-user-role'] || '').trim().toUpperCase();
      const hasCurrentIdentity = userId.trim().length > 0;
      const isAdmin = hasCurrentIdentity && actorRole === 'ADMIN';
      const isCreatorOwner = hasCurrentIdentity && version.course.instructorId === userId && actorRole === 'CREATOR';
      let creatorPreview = false;

      if (hasCurrentIdentity && (!lesson.isFree || version.course.servingStatus === 'UNAVAILABLE')) {
        const account = await checkCurrentAccountAccess(userId, actorRole, traceId);
        if (!account.allowed) {
          return res.status(account.statusCode).json({
            success: false, code: account.statusCode, message: account.message, data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      if (version.course.servingStatus === 'UNAVAILABLE' && isCreatorOwner) {
        const eligibility = await checkCreatorMutationEligibility(userId, actorRole, traceId);
        if (!eligibility.allowed && eligibility.statusCode === 503) {
          return res.status(503).json({
            success: false, code: 503, message: eligibility.message, data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        creatorPreview = eligibility.allowed;
      }
      if (version.course.servingStatus === 'UNAVAILABLE' && !isAdmin && !creatorPreview) {
        return res.status(403).json({
          success: false, code: 403, message: 'Course content is unavailable for playback', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      let activeExactEnrollment = false;
      if (!lesson.isFree && !isAdmin && !creatorPreview) {
        if (!userId) {
          const unauthorized: ApiResponse<null> = {
            success: false, code: 401, message: 'Login required for paid lesson playback', data: null, trace_id: traceId,
          };
          return res.status(401).json(unauthorized);
        }

        const enrollment = await checkEnrollment(userId, courseId, courseVersionId, traceId);
        if (enrollment === null) {
          return res.status(503).json({
            success: false, code: 503, message: 'Course enrollment authorization is unavailable', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        activeExactEnrollment = enrollment;
        if (!activeExactEnrollment && isCreatorOwner) {
          const eligibility = await checkCreatorMutationEligibility(userId, actorRole, traceId);
          if (!eligibility.allowed && eligibility.statusCode === 503) {
            return res.status(503).json({
              success: false, code: 503, message: eligibility.message, data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          creatorPreview = eligibility.allowed;
        }
        if (!activeExactEnrollment && !creatorPreview) {
          const forbidden: ApiResponse<null> = {
            success: false, code: 403, message: 'You are not enrolled in this course', data: null, trace_id: traceId,
          };
          return res.status(403).json(forbidden);
        }
      }

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Playback URL fetched successfully',
        data: {
          lessonId: lesson.id,
          lessonVersionId: lesson.id,
          courseId,
          courseVersionId,
          videoUrl: lesson.videoUrl,
          mediaAssetId: lesson.mediaAssetId,
          sourceType: lesson.videoSource || inferSourceType(lesson.videoUrl),
          isFree: lesson.isFree,
          duration: lesson.duration,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getLessonPlayback');
    }
  }
}
