import crypto from 'node:crypto';
import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import { type ApiResponse, type ContributionSupportEvidence, type GoalPackLifecycleDto } from '@lms/types';
import { PrismaService } from '../infrastructure/database/prisma.service.js';
import { logger } from '@lms/logger';
import { AuthGuard, InternalGuard, InternalScopes } from '@lms/nestjs-common';
import { replayEnrollmentCreatedEvent } from '../lib/kafka-consumer.js';
import { parseCreatorContributionMetadata } from '../modules/legacy-compat/goal-pack/contribution-metadata.js';
import { creatorContributionContentHash, validatedPublicContributionEditorialReview } from '../modules/legacy-compat/goal-pack/contribution-review.js';
import { InternalCourseQueryService } from '../modules/internal/application/internal-course-query.service.js';
import { TranscriptQueryService } from '../modules/transcription/application/transcript-query.service.js';
import { PreviewAccessService } from '../modules/transcription/application/preview-access.service.js';
import { TranscriptCommandService } from '../modules/transcription/application/transcript-command.service.js';
import { TechnologyContextQueryService } from '../modules/technology/application/technology-context-query.service.js';

@Controller()
export class InternalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseQueries: InternalCourseQueryService,
    private readonly transcriptQueries: TranscriptQueryService,
    private readonly previewAccess: PreviewAccessService,
    private readonly transcriptCommands: TranscriptCommandService,
    private readonly technologyContexts: TechnologyContextQueryService,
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
  @Get('internal/technology-opportunities/:id')
  @UseGuards(InternalGuard)
  async getTechnologyOpportunityInternal(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const data = await this.technologyContexts.findOpportunity(req.params.id);
    if (!data) return res.status(404).json({ success: false, code: 404, message: 'Technology opportunity not found', data: null, trace_id: traceId });
    return res.status(200).json({ success: true, code: 200, message: 'OK', data, trace_id: traceId });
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
  @Get('internal/goal-pack-versions/:id/lifecycle')
  @UseGuards(InternalGuard)
  async getGoalPackVersionLifecycle(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.id },
        select: { id: true, packId: true, title: true, version: true, status: true, withdrawalReason: true,
          changeSummary: true, replacementVersionId: true, pack: { select: { key: true } } },
      });
      if (!version) return res.status(404).json({ success: false, code: 404, message: 'Goal pack version not found', data: null, trace_id: traceId });
      if (!['DRAFT', 'PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(version.status)) return res.status(503).json({ success: false, code: 503, message: 'Unknown pack lifecycle', data: null, trace_id: traceId });
      const select = { id: true, title: true, version: true, status: true } as const;
      const recorded = version.replacementVersionId ? await this.prisma.goalLearningPackVersion.findFirst({
        where: { id: version.replacementVersionId, packId: version.packId }, select,
      }) : null;
      const replacement = ['WITHDRAWN', 'RETIRED'].includes(version.status)
        && version.replacementVersionId
        && recorded?.id !== version.id
        ? recorded
        : null;
      const data: GoalPackLifecycleDto = {
        id: version.id, packKey: version.pack.key, title: version.title, version: version.version, status: version.status as GoalPackLifecycleDto['status'],
        contentAvailable: ['PUBLISHED', 'RETIRED'].includes(version.status),
        reason: version.withdrawalReason?.trim() || version.changeSummary?.trim() || (version.status === 'WITHDRAWN' ? 'Nội dung đã được NexEdu rút khỏi phục vụ.' : version.status === 'RETIRED' ? 'Một phiên bản mới đã thay thế nội dung này.' : null),
        replacement: replacement ? {
          ...replacement,
          packKey: version.pack.key,
          status: replacement.status as GoalPackLifecycleDto['status'],
          contentAvailable: ['PUBLISHED', 'RETIRED'].includes(replacement.status),
        } : null,
      };
      return res.status(200).json({ success: true, code: 200, message: 'Goal pack lifecycle fetched', data, trace_id: traceId } satisfies ApiResponse<GoalPackLifecycleDto>);
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Course lifecycle unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/contribution-pack-versions/:id/support-evidence')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getContributionSupportEvidence(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const unitId = req.query.unitId;
    const userId = req.query.userId;
    const safeId = /^[A-Za-z0-9:_-]{1,160}$/;
    if (typeof unitId !== 'string' || !safeId.test(unitId) || typeof userId !== 'string' || !safeId.test(userId)
      || !safeId.test(req.params.id)) return res.status(400).json({ success: false, code: 400, message: 'Exact contribution context is invalid', data: null, trace_id: traceId });
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.id }, include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      if (!version || version.pack.isFoundation || !['DRAFT', 'PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(version.status)) {
        return res.status(404).json({ success: false, code: 404, message: 'Contribution revision not found', data: null, trace_id: traceId });
      }
      if (version.status === 'DRAFT' && version.pack.ownerId !== userId) return res.status(403).json({ success: false, code: 403, message: 'Private contribution context is not owned by the requester', data: null, trace_id: traceId });
      const unit = version.units.find(candidate => candidate.id === unitId);
      if (!unit || unit.courseId || unit.courseVersionId || unit.lessonVersionId) return res.status(409).json({ success: false, code: 409, message: 'Unit does not belong to this exact Course-free contribution revision', data: null, trace_id: traceId });
      const metadata = parseCreatorContributionMetadata(version.contributionMetadata);
        const data: ContributionSupportEvidence = {
          metadata,
        packVersionId: version.id, packKey: version.pack.key, version: version.version,
        title: version.title, status: version.status as ContributionSupportEvidence['status'], updatedAt: version.updatedAt.toISOString(),
        unitId: unit.id, unitKey: unit.key, unitTitle: unit.title, author: metadata?.author ?? null,
        contentHash: metadata ? creatorContributionContentHash(version) : null,
        contentAvailable: ['PUBLISHED', 'RETIRED'].includes(version.status),
      };
      return res.status(200).json({ success: true, code: 200, message: 'Exact contribution context verified', data, trace_id: traceId } satisfies ApiResponse<ContributionSupportEvidence>);
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Course contribution evidence is unavailable', data: null, trace_id: traceId });
    }
  }

  @Get('internal/goal-pack-versions/:id/snapshot')
  @UseGuards(InternalGuard)
  async getGoalPackVersionSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.id },
        include: {
          pack: { select: { key: true, title: true, isFoundation: true } },
          units: { orderBy: { order: 'asc' } },
        },
      });
      // Learning goals pin a pack version at activation time. A newer publish
      // retires the old version for discovery, but learners already on it must
      // still be able to finish. Explicit withdrawal is represented by a
      // missing/unsupported status and remains fail-closed.
      if (!version || !['PUBLISHED', 'RETIRED'].includes(version.status)) {
        return res.status(404).json({ success: false, code: 404, message: 'Available goal pack version not found', data: null, trace_id: traceId });
      }
      const contributionMetadata = parseCreatorContributionMetadata(version.contributionMetadata);
      const contributionReview = validatedPublicContributionEditorialReview(version);
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'OK',
        data: {
          id: version.id,
          packKey: version.pack.key,
          isFoundation: version.pack.isFoundation,
          title: version.title,
          description: version.description,
          goalId: version.goalId,
          version: version.version,
          status: version.status,
          publishedAt: version.publishedAt,
          targetClaims: version.targetClaims,
          requirements: version.requirements,
          prerequisites: version.prerequisites,
          sourceReferences: version.sourceReferences,
          contributionMetadata,
          contributionReview,
          units: version.units,
        },
        trace_id: traceId,
      });
    } catch {
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * GET /internal/courses/:id/curriculum
   */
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
