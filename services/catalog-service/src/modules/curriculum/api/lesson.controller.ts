import crypto from 'node:crypto';
import { Controller, Delete, Get, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../../../common/http.js';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../../lib/prisma-errors.js';
import { fetchWithTimeout } from '../../../lib/http.js';
import { AuthGuard, internalHeaders, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { checkCreatorMutationEligibility, checkCurrentAccountAccess } from '../../../infrastructure/clients/auth-client.js';
import { LessonService } from '../application/lesson.service.js';
import { inferSourceType, validateLessonVideoSource } from '../domain/lesson-media-policy.js';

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly lessonService: LessonService = new LessonService(prisma),
  ) {}

  /** POST - Them bai hoc vao chuong */
  @Post('api/courses/:courseId/chapters/:chapterId/lessons')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async createLesson(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const validated = createLessonSchema.parse(req.body);
      const sourceError = validateLessonVideoSource(validated.sourceType, validated.videoUrl);
      if (sourceError) return res.status(400).json({ success: false, code: 400, message: sourceError, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      const lesson = await this.lessonService.create({ courseId: req.params.courseId, chapterId: req.params.chapterId, data: validated, expectedRevision, actor });
      return res.status(201).json({ success: true, code: 201, message: 'Lesson created successfully', data: lesson, trace_id: traceId } satisfies ApiResponse<typeof lesson>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const { lessons } = reorderLessonsSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      await this.lessonService.reorder({ courseId: req.params.courseId, chapterId: req.params.chapterId, lessons, expectedRevision, actor });
      return res.status(200).json({ success: true, code: 200, message: 'Lessons reordered successfully', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const validated = updateLessonSchema.parse(req.body);
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      const lesson = await this.lessonService.update({
        courseId: req.params.courseId, chapterId: req.params.chapterId, lessonId: req.params.lessonId,
        data: validated, expectedRevision, actor,
      });
      const lessonResponse = { ...lesson, sourceType: lesson.sourceType || inferSourceType(lesson.videoUrl) };
      return res.status(200).json({ success: true, code: 200, message: 'Lesson updated successfully', data: lessonResponse, trace_id: traceId } satisfies ApiResponse<typeof lessonResponse>);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, code: 400, message: err.issues[0].message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
    const actor = { userId: req.user?.userId || '', userRole: req.user?.userRole || '' };
    try {
      const blocked = await creatorMutationBlock(req, res, traceId);
      if (blocked) return blocked;
      const expectedRevision = typeof (req.body as Record<string, unknown>)?.expectedRevision === 'number'
        ? (req.body as Record<string, unknown>).expectedRevision as number
        : undefined;
      await this.lessonService.delete({ courseId: req.params.courseId, chapterId: req.params.chapterId, lessonId: req.params.lessonId, expectedRevision, actor });
      return res.status(200).json({ success: true, code: 200, message: 'Lesson deleted successfully', data: null, trace_id: traceId } satisfies ApiResponse<null>);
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

      const requiresEntitlement = version.creatorResourceKind === 'CONTENT' || !lesson.isFree;
      if (hasCurrentIdentity && (requiresEntitlement || version.course.servingStatus === 'UNAVAILABLE')) {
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
      if (requiresEntitlement && !isAdmin && !creatorPreview) {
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
