import { CompanionContextError } from './companion-context.js';
import { Body, Controller, Delete, Get, Header, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, canonicalRole } from '@lms/nestjs-common';
import { z } from 'zod';
import { revealCompanionPracticeRequestSchema, companionContextRefSchema, cancelCompanionTurnRequestSchema, createCompanionConversationRequestSchema, createCompanionRoadmapActionRequestSchema, createCompanionTurnRequestSchema } from '@lms/types';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../common/http.js';
import { PersonalRoadmapError } from '../roadmap/personal-roadmap-command.js';
import { operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { CompanionService } from './companion.service.js';

@Controller('api/learning-companion')
@UseGuards(AuthGuard, ActiveAccountGuard)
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
    return this.run(req, res, 202, (actor) => this.companion.prepareRoadmapAction(actor, conversationId,
      createCompanionRoadmapActionRequestSchema.parse(this.boundedBody(body))));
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
