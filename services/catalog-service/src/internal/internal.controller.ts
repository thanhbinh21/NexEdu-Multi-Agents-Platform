import crypto from 'node:crypto';
import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { type ApiResponse } from '@lms/types';
import { PrismaService } from '../infrastructure/database/prisma.service.js';
import { logger } from '@lms/logger';
import { AuthGuard, InternalGuard, InternalScopes } from '@lms/nestjs-common';
import { replayEnrollmentCreatedEvent } from '../lib/kafka-consumer.js';
import { InternalCourseQueryService } from '../modules/internal/application/internal-course-query.service.js';
import { TranscriptQueryService } from '../modules/transcription/application/transcript-query.service.js';
import { PreviewAccessService } from '../modules/transcription/application/preview-access.service.js';
import { TranscriptCommandService } from '../modules/transcription/application/transcript-command.service.js';

@Controller()
export class InternalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseQueries: InternalCourseQueryService,
    private readonly transcriptQueries: TranscriptQueryService,
    private readonly previewAccess: PreviewAccessService,
    private readonly transcriptCommands: TranscriptCommandService,
  ) {}

  @Post('internal/dlq/replay')
  @UseGuards(InternalGuard)
  async replayDlqEvent(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body as { consumerId?: unknown; topic?: unknown; event?: unknown };
    if (body?.consumerId !== 'course-service.enrollment-count' || body.topic !== 'learning.enrollment.created') {
      const response: ApiResponse<null> = { success: false, code: 400, message: 'Yêu cầu phát lại sự kiện chưa hợp lệ. Vui lòng kiểm tra thông tin yêu cầu và thử lại.', data: null, trace_id: traceId };
      return res.status(400).json(response);
    }
    try {
      await replayEnrollmentCreatedEvent(this.prisma, body.event);
      const response: ApiResponse<{ replayed: true }> = { success: true, code: 200, message: 'Đã phát lại sự kiện thành công.', data: { replayed: true }, trace_id: traceId };
      return res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'CATALOG_DLQ_REPLAY_FAILED', traceId, topic: body.topic }, 'Internal Course Service DLQ replay failed');
      const response: ApiResponse<null> = { success: false, code: 500, message: 'Không thể phát lại sự kiện lúc này. Vui lòng thử lại sau.', data: null, trace_id: traceId };
      return res.status(500).json(response);
    }
  }

  /**
   * POST /internal/courses/batch — hydrate multiple courses and published versions in one call.
   */
  @Post('internal/courses/batch')
  @UseGuards(InternalGuard)
  async getCoursesBatchInternal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      courseIds?: unknown;
      versionIds?: unknown;
    };
    const outcome = await this.courseQueries.getCoursesAndVersionsBatch(body, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }

  /**
   * POST /internal/creator-learning-paths/batch — hydrate multiple Creator Learning Paths metadata in one call.
   */
  @Post('internal/creator-learning-paths/batch')
  @UseGuards(InternalGuard)
  async getCreatorPathsBatchInternal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      pathIds?: unknown;
    };
    const outcome = await this.courseQueries.getCreatorPathsBatch(body, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }

  /**
   * GET /internal/courses/:id — tra ve thong tin toi thieu de tinh gia.
   */
  @Get('internal/courses/:id')
  @UseGuards(InternalGuard)
  async getCourseByIdInternal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.courseQueries.getCourseById(req.params.id, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }
  @Get('internal/courses/:id/creator-resources/:versionId')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getCreatorResourceManifest(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.courseQueries.getCreatorResourceManifest(req.params.id, req.params.versionId, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }
  /** Exact immutable lesson content for local Companion resolution; private provider use stays disabled. */
  @Get('internal/course-versions/:courseVersionId/lessons/:lessonVersionId/companion-context')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getLessonCompanionContext(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { courseVersionId, lessonVersionId } = req.params;
    try {
      const data = await this.transcriptQueries.getCompanionContext(courseVersionId, lessonVersionId);
      if (!data) return res.status(404).json({ success: false, code: 404, message: 'Lesson version not found', data: null, trace_id: traceId });
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Exact lesson context fetched',
        data,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'COMPANION_CONTEXT_UNAVAILABLE', courseVersionId, lessonVersionId, traceId }, 'getLessonCompanionContext failed');
      return res.status(503).json({ success: false, code: 503, message: 'Exact lesson context unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/course-versions/:id')
  @UseGuards(InternalGuard)
  async getCourseVersionInternal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.courseQueries.getCourseVersion(req.params.id, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }
  @Get('internal/course-versions/:id/resource-manifest')
  @UseGuards(InternalGuard)
  async getCourseVersionResourceManifest(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.courseQueries.getCourseVersionResourceManifest(req.params.id, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }
  @Get('internal/media-assets/:id/course-versions')
  @UseGuards(InternalGuard)
  async getCourseVersionsForMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.courseQueries.getCourseVersionsForMediaAsset(req.params.id, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }
  @Get('internal/lessons/:id/preview-verification')
  @UseGuards(InternalGuard)
  async getLessonPreviewVerification(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.previewAccess.verifyLessonPreview(req.params.id, traceId);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  /** Exact-version free selector proof consumed by Media before serving preview bytes. */
  @Get('internal/course-versions/:versionId/free-preview-proof')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getExactFreePreviewProof(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const versionId = req.params.versionId;
    const selectorType = String(req.query.selectorType ?? '').toUpperCase();
    const selectorId = String(req.query.selectorId ?? '');
    const outcome = await this.previewAccess.verifyExactFreePreview(versionId, selectorType, selectorId, traceId);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  @Get('internal/course-versions/:versionId/lessons/:lessonVersionId/free-preview-captions/:language')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getExactFreePreviewCaptions(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { versionId, lessonVersionId, language } = req.params;
    const outcome = await this.previewAccess.getExactFreePreviewCaptions(versionId, lessonVersionId, language, traceId);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  @Get('internal/lessons/:id/preview-captions/:language')
  @UseGuards(InternalGuard)
  async getLessonPreviewCaptions(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.previewAccess.getLessonPreviewCaptions(req.params.id, req.params.language, traceId);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  @Get('internal/resources/:key/preview-verification')
  @UseGuards(InternalGuard)
  async getResourcePreviewVerification(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.previewAccess.verifyResourcePreview(req.params.key, traceId);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  @Get('internal/courses/:id/curriculum')
  @UseGuards(InternalGuard)
  async getCourseCurriculumInternal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const outcome = await this.courseQueries.getCourseCurriculum(req.params.id, traceId);
    return res.status(outcome.statusCode).json(outcome.body);
  }
  @Get('internal/lessons/:id')
  @UseGuards(InternalGuard)
  async getLessonByIdInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const data = await this.transcriptQueries.getLessonSummary(req.params.id);
      if (!data) return res.status(404).json({ success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId });
      return res.status(200).json({ success: true, code: 200, message: 'OK', data, trace_id: traceId });
    } catch {
      logger.error({ errorCode: 'LESSON_CONTEXT_LOOKUP_FAILED', id: req.params.id, traceId }, 'getLessonByIdInternal failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
  /**
   * GET /internal/lessons/:id/ai-context-status
   */
  @Get('internal/lessons/:id/ai-context-status')
  @UseGuards(InternalGuard)
  async getLessonAiContextStatus(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const context = await this.transcriptQueries.getLessonContext(req.params.id);
      if (!context) return res.status(404).json({ success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId });
      return res.status(200).json({
        success: true, code: 200, message: 'OK',
        data: {
          available: context.available, resolution: context.resolution, sources: context.sources,
          transcriptStatus: context.verbatimTranscript?.status ?? null,
          contentLength: context.contentLength, fallbackUsed: context.fallbackUsed,
          processing: context.processing, failedAutoStt: context.failedAutoStt, reason: context.reason,
        },
        trace_id: traceId,
      });
    } catch {
      logger.error({ errorCode: 'LESSON_AI_CONTEXT_STATUS_UNAVAILABLE', id: req.params.id, traceId }, 'getLessonAiContextStatus failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
  async getLessonAiContext(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const context = await this.transcriptQueries.getLessonContext(req.params.id);
      if (!context) return res.status(404).json({ success: false, code: 404, message: 'Lesson not found', data: null, trace_id: traceId });
      return res.status(200).json({ success: true, code: 200, message: 'OK', data: context, trace_id: traceId });
    } catch {
      logger.error({ errorCode: 'LESSON_AI_CONTEXT_UNAVAILABLE', id: req.params.id, traceId }, 'getLessonAiContext failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
  /**
   * Helper shared implementation for getLessonTranscript
   */
  private async handleGetLessonTranscript(req: Request, res: Response, traceId: string, learnerDelivery = false, baseOnly = false): Promise<Response | void> {
    const id = req.params.id;
    try {
      const transcript = await this.transcriptQueries.getLessonTranscript(id, typeof req.query.lessonVersionId === 'string' ? req.query.lessonVersionId : undefined, learnerDelivery, baseOnly);
      if (!transcript) return res.status(404).json({ success: false, code: 404, message: 'Transcript not found', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return res.status(200).json({ success: true, code: 200, message: 'OK', data: transcript, trace_id: traceId });
    } catch {
      logger.error({ errorCode: 'LESSON_TRANSCRIPT_UNAVAILABLE', id, traceId }, 'getLessonTranscript failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }
  @Get('internal/lessons/:id/transcript')
  @UseGuards(InternalGuard)
  async getLessonTranscriptInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return this.handleGetLessonTranscript(req, res, traceId);
  }

  @Get('api/lessons/:id/transcript')
  @UseGuards(AuthGuard)
  async getLessonTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const outcome = await this.transcriptQueries.getTranscriptForActor(
        req.params.id, req.user?.userId || '', req.user?.userRole?.toLowerCase() || '',
        typeof req.query.lessonVersionId === 'string' ? req.query.lessonVersionId : null, traceId,
      );
      return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
    } catch {
      logger.error({ errorCode: 'LESSON_TRANSCRIPT_UNAVAILABLE', lessonId: req.params.id, traceId }, 'getLessonTranscript failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
  @Get('api/lessons/:id/transcripts')
  @UseGuards(AuthGuard)
  async getLessonTranscripts(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const outcome = await this.transcriptQueries.getApprovedLessonTranscripts(
      req.params.id,
      req.user?.userId || '',
      req.user?.userRole?.toLowerCase() || '',
      typeof req.query.lessonVersionId === 'string' ? req.query.lessonVersionId : null,
      traceId,
    );
    if (outcome.statusCode === 500) logger.error({ errorCode: 'LESSON_TRANSCRIPT_LIST_UNAVAILABLE', lessonId: req.params.id, traceId }, 'getLessonTranscripts failed');
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  /**
   * Helper shared implementation for createManualTranscript
   */
  private async handleCreateManualTranscript(req: Request, res: Response, traceId: string): Promise<Response | void> {
    const outcome = await this.transcriptCommands.createManual(req.params.id, req.user?.userId || '', req.user?.userRole || '', traceId, req.body);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  @Post('internal/lessons/:id/transcript/manual')
  @UseGuards(InternalGuard)
  async createManualTranscriptInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return this.handleCreateManualTranscript(req, res, traceId);
  }

  @Post('api/lessons/:id/transcript/manual')
  @UseGuards(AuthGuard)
  async createManualTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    return this.handleCreateManualTranscript(req, res, traceId);
  }

  /**
   * Helper shared implementation for createSubtitleTranscript
   */
  private async handleCreateSubtitleTranscript(req: Request, res: Response, traceId: string): Promise<Response | void> {
    const outcome = await this.transcriptCommands.createSubtitle(req.params.id, req.user?.userId || '', req.user?.userRole || '', traceId, req.body);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  @Post('internal/lessons/:id/transcript/subtitle')
  @UseGuards(InternalGuard)
  async createSubtitleTranscriptInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return this.handleCreateSubtitleTranscript(req, res, traceId);
  }

  @Post('api/lessons/:id/transcript/subtitle')
  @UseGuards(AuthGuard)
  async createSubtitleTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    return this.handleCreateSubtitleTranscript(req, res, traceId);
  }

  @Post('api/lessons/:id/transcript/review')
  @UseGuards(AuthGuard)
  async reviewTranscript(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const outcome = await this.transcriptCommands.review(req.params.id, req.user?.userId || '', req.user?.userRole?.toLowerCase() || '', traceId, req.body);
    return res.status(outcome.statusCode).json({ success: outcome.statusCode < 400, code: outcome.statusCode, message: outcome.message, data: outcome.data, trace_id: traceId });
  }
  /**
   * GET /internal/instructors/:instructorId/courses
   */
  @Get('internal/instructors/:instructorId/courses')
  @UseGuards(InternalGuard)
  async getInstructorCourseIdsInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { instructorId } = req.params;

    try {
      const courses = await this.prisma.course.findMany({
        where: { instructorId },
        select: {
          id: true, title: true, slug: true, creatorResourceKind: true, status: true, servingStatus: true,
          versions: { where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1, select: { id: true } },
        },
      });

      const data = {
        courseIds: courses.map((c) => c.id),
        courses: courses.map(({ versions, ...course }) => ({ ...course, activeVersionId: versions[0]?.id ?? null })),
      };

      const response: ApiResponse<typeof data> = {
        success: true, code: 200, message: 'OK', data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, instructorId }, 'getInstructorCourseIdsInternal error');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Internal Server Error', data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }
}
