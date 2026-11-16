import { CompanionContextError } from './companion-context.js';
import { Body, Controller, Delete, Get, Header, Param, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, canonicalRole, InternalGuard, InternalScopes } from '@lms/nestjs-common';
import { z } from 'zod';
import { revealCompanionPracticeRequestSchema, companionContextRefSchema, cancelCompanionTurnRequestSchema, completeCompanionAttachmentRequestSchema, createCompanionConversationRequestSchema, companionRoadmapActionRequestSchema, createCompanionTurnRequestSchema, initCompanionAttachmentRequestSchema } from '@lms/types';
import { AgentAccountGuard } from '../../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../../common/http.js';
import type { Request as NodeRequest } from 'express';
import { PersonalRoadmapError } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { operatorError, type TaskActor } from '../operator/operator-task.service.js';
import { CompanionService } from './companion.service.js';

@Controller('api/learning-companion')
@UseGuards(AuthGuard, AgentAccountGuard)
export class CompanionController {
  constructor(readonly companion: CompanionService) {}

  private actor(req: Request): TaskActor {
    const actor = {
      userId: req.user?.userId ?? readHeaderValue(req.headers['x-user-id']),
      userRole: canonicalRole(req.user?.userRole ?? readHeaderValue(req.headers['x-user-role'])),
      traceId: readHeaderValue(req.headers['x-trace-id']),
    };
    if (!actor.userId) throw operatorError('UNAUTHENTICATED', 401);
    if (actor.userRole !== 'learner') throw operatorError('OUTSIDE_SCOPE', 403);
    return actor;
  }

  private boundedBody(body: unknown) {
    let bytes = 0;
    try { bytes = Buffer.byteLength(JSON.stringify(body) ?? '', 'utf8'); }
    catch { throw operatorError('INVALID_INPUT', 400); }
    if (bytes > 16 * 1024) throw operatorError('INVALID_INPUT', 413);
    return body;
  }

  private async run(req: Request, res: Response, status: number, operation: (actor: TaskActor) => Promise<unknown>) {
    const trace = readHeaderValue(req.headers['x-trace-id']);
    try {
      const data = await operation(this.actor(req));
      return res.status(status).json({ success: true, code: status, message: 'Learning Companion request completed', data, trace_id: trace });
    } catch (error) {
      const code = error instanceof CompanionContextError ? error.status : error instanceof PersonalRoadmapError ? error.statusCode : error instanceof z.ZodError ? 400 : 503;
      const reason = error instanceof CompanionContextError ? error.code : error instanceof PersonalRoadmapError ? error.code : error instanceof z.ZodError ? 'INVALID_INPUT' : 'UNAVAILABLE';
      return res.status(code).json({ success: false, code, message: 'Learning Companion request could not be completed', data: { reason }, trace_id: trace });
    }
  }

  @Post('contexts/resolve') @Header('Cache-Control', 'private, no-store')
  resolveContexts(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 200, (actor) => this.companion.resolveContexts(actor,
      z.object({refs: z.array(companionContextRefSchema).min(1).max(3)}).strict().parse(this.boundedBody(body)).refs));
  }

  @Post('conversations/:conversationId/practice/:turnId/reveal') @Header('Cache-Control', 'private, no-store')
  revealPractice(@Param('conversationId') conversationId: string, @Param('turnId') turnId: string,
    @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 200, actor => this.companion.revealCompanionPractice(actor, conversationId, turnId,
      revealCompanionPracticeRequestSchema.parse(this.boundedBody(body))));
  }

  @Get('capabilities') @Header('Cache-Control', 'private, no-store')
  capabilities(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, async (actor) => this.companion.capabilities(actor));
  }

  @Get('conversations') @Header('Cache-Control', 'private, no-store')
  listConversations(@Query('cursor') cursor: string | undefined, @Query('limit') limit: string | undefined,
    @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, (actor) => this.companion.listConversations(actor, cursor, limit));
  }

  @Post('conversations') @Header('Cache-Control', 'private, no-store')
  createConversation(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 201, (actor) => this.companion.createConversation(actor,
      createCompanionConversationRequestSchema.parse(this.boundedBody(body))));
  }

  @Post('conversations/:conversationId/actions/roadmap') @Header('Cache-Control', 'private, no-store')
  prepareRoadmapAction(@Param('conversationId') conversationId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 202, (actor) => {
      const input = companionRoadmapActionRequestSchema.parse(this.boundedBody(body));
      return 'recovery' in input
        ? this.companion.recoverRoadmapAction(actor, conversationId, input)
        : this.companion.prepareRoadmapAction(actor, conversationId, input);
    });
  }

  @Get('conversations/:conversationId') @Header('Cache-Control', 'private, no-store')
  getConversation(@Param('conversationId') conversationId: string, @Query('cursor') cursor: string | undefined,
    @Query('limit') limit: string | undefined, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, (actor) => this.companion.getConversation(actor, conversationId, cursor, limit));
  }

  @Post('conversations/:conversationId/turns') @Header('Cache-Control', 'private, no-store')
  createTurn(@Param('conversationId') conversationId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 202, (actor) => this.companion.createTurn(actor, conversationId,
      createCompanionTurnRequestSchema.parse(this.boundedBody(body))));
  }

  @Post('conversations/:conversationId/attachments') @Header('Cache-Control', 'private, no-store')
  initializeAttachment(@Param('conversationId') conversationId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 201, actor => this.companion.initializeAttachment(actor, conversationId,
      initCompanionAttachmentRequestSchema.parse(this.boundedBody(body))));
  }

  @Put('conversations/:conversationId/attachments/:attachmentId/upload') @Header('Cache-Control', 'private, no-store')
  async uploadAttachment(@Param('conversationId') conversationId: string, @Param('attachmentId') attachmentId: string,
    @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, async actor => {
      const request = req as unknown as NodeRequest;
      const declaredHeader = request.headers['content-length'];
      const contentType = request.headers['content-type'];
      try {
        if (String(contentType ?? '').split(';', 1)[0] !== 'application/octet-stream') throw operatorError('INVALID_INPUT', 415);
        if (declaredHeader !== undefined && (!/^\d+$/u.test(String(declaredHeader)) || Number(declaredHeader) > 5 * 1024 * 1024)) {
          throw operatorError('INVALID_INPUT', 413);
        }
        const abortController = new AbortController();
        const abort = () => abortController.abort(new Error('Client upload aborted'));
        request.once('aborted', abort);
        if (request.aborted) abort();
        try { await this.companion.uploadAttachment(actor, conversationId, attachmentId, request, abortController.signal,
          declaredHeader === undefined ? undefined : Number(declaredHeader)); }
        finally { request.off('aborted', abort); }
      } catch (error) {
        if (!(error instanceof PersonalRoadmapError) || error.code !== 'UPLOAD_IN_PROGRESS') {
          await this.companion.revokeAttachment(actor, conversationId, attachmentId).catch(() => undefined);
        }
        throw error;
      }
      return { attachmentId, status: 'UPLOADED' };
    });
  }

  @Post('conversations/:conversationId/attachments/:attachmentId/complete') @Header('Cache-Control', 'private, no-store')
  completeAttachment(@Param('conversationId') conversationId: string, @Param('attachmentId') attachmentId: string,
    @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 200, async actor => {
      completeCompanionAttachmentRequestSchema.parse(this.boundedBody(body));
      return this.companion.completeAttachment(actor, conversationId, attachmentId);
    });
  }

  @Get('conversations/:conversationId/attachments/:attachmentId') @Header('Cache-Control', 'private, no-store')
  getAttachment(@Param('conversationId') conversationId: string, @Param('attachmentId') attachmentId: string,
    @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, actor => this.companion.getAttachment(actor, conversationId, attachmentId));
  }

  @Get('conversations/:conversationId/attachments/:attachmentId/content')
  async getAttachmentContent(@Param('conversationId') conversationId: string, @Param('attachmentId') attachmentId: string,
    @Req() req: Request, @Res() res: Response) {
    try {
      const content = await this.companion.getAttachmentContent(this.actor(req), conversationId, attachmentId);
      const response = res as any;
      return response.set('Cache-Control', 'private, no-store').set('X-Content-Type-Options', 'nosniff')
        .set('Content-Type', content.mimeType).status(200).send(content.bytes);
    } catch (error) {
      const status = error instanceof CompanionContextError ? error.status : error instanceof PersonalRoadmapError ? error.statusCode : error instanceof z.ZodError ? 400 : 503;
      return res.status(status).json({ success: false, code: status, message: 'Companion attachment unavailable', data: null,
        trace_id: readHeaderValue(req.headers['x-trace-id']) });
    }
  }

  @Delete('conversations/:conversationId/attachments/:attachmentId') @Header('Cache-Control', 'private, no-store')
  revokeAttachment(@Param('conversationId') conversationId: string, @Param('attachmentId') attachmentId: string,
    @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, actor => this.companion.revokeAttachment(actor, conversationId, attachmentId));
  }

  @Get('conversations/:conversationId/turns/:turnId') @Header('Cache-Control', 'private, no-store')
  getTurn(@Param('conversationId') conversationId: string, @Param('turnId') turnId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, (actor) => this.companion.getTurn(actor, conversationId, turnId));
  }

  @Post('conversations/:conversationId/turns/:turnId/cancel') @Header('Cache-Control', 'private, no-store')
  cancelTurn(@Param('conversationId') conversationId: string, @Param('turnId') turnId: string,
    @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 200, (actor) => this.companion.cancelTurn(actor, conversationId, turnId,
      cancelCompanionTurnRequestSchema.parse(this.boundedBody(body))));
  }

  @Delete('conversations/:conversationId') @Header('Cache-Control', 'private, no-store')
  deleteConversation(@Param('conversationId') conversationId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, (actor) => this.companion.deleteConversation(actor, conversationId));
  }

}

@Controller()
@UseGuards(InternalGuard)
export class CompanionAttachmentAuthorizationController {
  constructor(private readonly companion: CompanionService) {}

  @Post('internal/learning-companion/attachment-authorization')
  @InternalScopes('learning:companion-attachment:authorize')
  async authorizeAttachment(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const trace = readHeaderValue(req.headers['x-trace-id']);
    try {
      const input = z.object({
        ownerId: z.string().uuid(), conversationId: z.string().uuid(),
        requestId: z.string().uuid().optional(), attachmentId: z.string().uuid().optional(),
        operation: z.enum(['INIT', 'UPLOAD', 'READ', 'INFER']),
      }).strict().parse(body);
      if (req.internalCaller !== 'media-service') throw operatorError('OUTSIDE_SCOPE', 403);
      const data = await this.companion.authorizeAttachment(input);
      return res.status(200).json({ success: true, code: 200, message: 'Companion attachment authorization', data, trace_id: trace });
    } catch (error) {
      const status = error instanceof z.ZodError ? 400 : 403;
      return res.status(status).json({ success: false, code: status, message: 'Companion attachment authorization denied',
        data: { allowed: false }, trace_id: trace });
    }
  }
}
