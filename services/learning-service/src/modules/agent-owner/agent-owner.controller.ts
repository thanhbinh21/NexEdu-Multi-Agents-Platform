import { Body, Controller, Get, Header, HttpException, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import {
  ownerAdmissionRequestSchema,
  ownerConfirmRequestSchema,
  ownerDispatchResolutionRequestSchema,
  ownerExecuteV2RequestSchema,
  ownerInvalidateRequestSchema,
  ownerControlAckSchema,
  operatorTaskControlContextSchema,
  ownerPrepareRequestSchema,
  ownerResolveContextRequestSchema,
  ownerTaskLocatorSchema,
  agentOwnedRoadmapReadQueryV1Schema,
  agentRoadmapDetailQueryV1Schema,
  ownerWriterPermitActivationRequestSchema,
  ownerWriterPermitRenewRequestSchema,
  ownerWriterPermitRevokeRequestSchema,
  type ApiResponse,
} from '@lms/types';
import { InternalGuard, InternalScopes, RequireUserIntent, ServicePurpose, ServiceScopes, ServiceTokenGuard, type InternalScope, type VerifiedUserIntent } from '@lms/nestjs-common';
import { z } from 'zod';
import { PersonalRoadmapError } from '../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { operatorError, type TaskActor } from './operator/operator-boundary.js';
import { readHeaderValue, type Request, type Response } from '../../common/http.js';
import { AgentOwnerService } from './agent-owner.service.js';
import { AgentAiClient, createOwnerUserIntent } from './clients/ai-service-client.js';

type AgentOwnerRequest = Request & { userIntent?: VerifiedUserIntent };

@Controller('internal/agent-owner')
@UseGuards(InternalGuard, ServiceTokenGuard)
export class AgentOwnerController {
  private readonly ai = new AgentAiClient();
  constructor(private readonly owners: AgentOwnerService) {}

  @Post('tasks/:taskId/companion-cancel') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:invalidate') @ServicePurpose('agent-owner:invalidate') @InternalScopes('agent-owner:invalidate')
  cancelComposedChild(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, async () => {
      const input = z.object({ actorId: z.string().trim().min(1).max(160), parentTurnId: z.string().uuid(), conversationId: z.string().uuid(), requestId: z.string().uuid() }).strict().parse(this.boundedBody(raw));
      const id = z.string().uuid().parse(taskId);
      const context = operatorTaskControlContextSchema.parse(await this.ai.request({
        method: 'GET', path: `/internal/learning-operator/tasks/${id}/control-context`, requestId: input.requestId,
        purpose: 'ai:operator:use', scope: 'ai:operator:use',
        actor: { userId: input.actorId, userRole: 'learner', traceId: this.actor(req).traceId },
      }));
      if (context.taskId !== id || context.compositionBinding?.parentTurnId !== input.parentTurnId
        || context.compositionBinding.conversationId !== input.conversationId) throw operatorError('FORBIDDEN', 403);
      const prior = await this.owners.findCancellationReceipt({ userId: input.actorId, userRole: 'learner', traceId: this.actor(req).traceId }, id, input.requestId);
      if (prior) return prior;
      const invalidation = ownerInvalidateRequestSchema.parse({ taskId: id, requestId: input.requestId,
        expectedTaskRevision: context.revision, controlEpoch: context.ownerControlEpoch, action: 'CANCEL',
        ...(context.operationId && context.proposalRevision ? { operationId: context.operationId, proposalRevision: context.proposalRevision } : {}) });
      const intent = createOwnerUserIntent(input.actorId, id, input.requestId, 'agent-owner:invalidate', `/internal/agent-owner/tasks/${id}/invalidate`, invalidation);
      let ownerAck;
      try { ownerAck = ownerControlAckSchema.parse(await this.owners.invalidate(intent, invalidation)); }
      catch (error) {
        if (!(error instanceof PersonalRoadmapError) || error.code !== 'REQUEST_MISMATCH') throw error;
        const replay = await this.owners.findCancellationReceipt({ userId: input.actorId, userRole: 'learner', traceId: this.actor(req).traceId }, id, input.requestId);
        if (!replay) throw error;
        return replay;
      }
      if (ownerAck.taskId !== id || ownerAck.requestId !== input.requestId || ownerAck.action !== 'CANCEL'
        || ownerAck.expectedTaskRevision !== context.revision
        || ownerAck.controlEpoch !== (ownerAck.status === 'COMMITTED' ? context.ownerControlEpoch : context.ownerControlEpoch + 1)) throw operatorError('STALE_TASK', 409);
      return { ownerAck, invalidation };
    });
  }

  private actor(req: AgentOwnerRequest) { return { traceId: readHeaderValue(req.headers['x-trace-id']) }; }
  private intent(req: AgentOwnerRequest): VerifiedUserIntent {
    if (!req.userIntent) throw operatorError('UNAUTHENTICATED', 401);
    return req.userIntent;
  }
  private boundedBody(raw: unknown) {
    if (Buffer.byteLength(JSON.stringify(raw ?? null), 'utf8') > 65_536) throw operatorError('INVALID_INPUT', 413);
    return raw;
  }

  private async run<T>(req: AgentOwnerRequest, res: Response, status: number, operation: () => Promise<T>) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const data = await operation();
      const body: ApiResponse<T> = { success: true, code: status, message: 'Yêu cầu nội bộ đã hoàn tất.', data, trace_id: traceId };
      return res.status(status).json(body);
    } catch (error) {
      const code = error instanceof PersonalRoadmapError ? error.statusCode
        : error instanceof z.ZodError ? 400 : error instanceof HttpException ? error.getStatus() : 503;
      const reason = error instanceof PersonalRoadmapError ? error.code
        : error instanceof z.ZodError ? 'INVALID_INPUT'
          : error instanceof HttpException ? code === 401 ? 'UNAUTHENTICATED' : code === 403 ? 'FORBIDDEN' : 'UNAVAILABLE'
            : 'UNAVAILABLE';
      const body: ApiResponse<{ reason: string }> = {
        success: false, code, message: 'Yêu cầu nội bộ chưa thể hoàn tất; hãy kiểm tra trạng thái trước khi thử lại.',
        data: { reason }, trace_id: traceId,
      };
      return res.status(code).json(body);
    }
  }

  @Post('tasks/admit') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:admit') @ServicePurpose('agent-owner:admit') @InternalScopes('agent-owner:admit') @RequireUserIntent()
  admit(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 202, () => this.owners.admit(this.intent(req), ownerAdmissionRequestSchema.parse(this.boundedBody(raw))));
  }

  @Post('tasks/:taskId/prepare') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:prepare') @ServicePurpose('agent-owner:prepare') @InternalScopes('agent-owner:prepare')
  prepare(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerPrepareRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.prepare(this.actor(req), input);
    });
  }

  @Post('tasks/:taskId/confirm') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:confirm') @ServicePurpose('agent-owner:confirm') @InternalScopes('agent-owner:confirm') @RequireUserIntent()
  confirm(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerConfirmRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.confirm(this.intent(req), input);
    });
  }

  @Post('tasks/:taskId/execute') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:execute') @ServicePurpose('agent-owner:execute') @InternalScopes('agent-owner:execute')
  execute(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerExecuteV2RequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.execute(this.actor(req), input);
    });
  }

  @Post('tasks/:taskId/commands/:commandId/resolve-dispatch') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:execute') @ServicePurpose('agent-owner:execute') @InternalScopes('agent-owner:execute')
  resolveDispatch(@Param('taskId') taskId: string, @Param('commandId') commandId: string,
    @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerDispatchResolutionRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId || input.commandId !== commandId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.resolveDispatch(this.actor(req), input);
    });
  }

  @Post('tasks/:taskId/writer/activate') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:execute') @ServicePurpose('agent-owner:execute') @InternalScopes('agent-owner:execute')
  activateWriter(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerWriterPermitActivationRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.activateWriter(this.actor(req), input);
    });
  }

  @Post('tasks/:taskId/writer/renew') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:execute') @ServicePurpose('agent-owner:execute') @InternalScopes('agent-owner:execute')
  renewWriter(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerWriterPermitRenewRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.renewWriter(this.actor(req), input);
    });
  }

  @Post('tasks/:taskId/writer/revoke') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:execute') @ServicePurpose('agent-owner:execute') @InternalScopes('agent-owner:execute')
  revokeWriter(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerWriterPermitRevokeRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.revokeWriter(this.actor(req), input);
    });
  }

  @Get('tasks/:taskId/commands/:commandId') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:receipt') @ServicePurpose('agent-owner:receipt') @InternalScopes('agent-owner:receipt')
  receipt(@Param('taskId') taskId: string, @Param('commandId') commandId: string, @Req() req: AgentOwnerRequest, @Res() res: Response) {
    return this.run(req, res, 200, () => this.owners.receipt(this.actor(req), ownerTaskLocatorSchema.parse({ taskId, commandId })));
  }

  @Get('tasks/:taskId/commands/:commandId/readback') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:readback') @ServicePurpose('agent-owner:readback') @InternalScopes('agent-owner:readback')
  readback(@Param('taskId') taskId: string, @Param('commandId') commandId: string, @Req() req: AgentOwnerRequest, @Res() res: Response) {
    return this.run(req, res, 200, () => this.owners.readback(this.actor(req), ownerTaskLocatorSchema.parse({ taskId, commandId })));
  }

  @Post('tasks/:taskId/invalidate') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:invalidate') @ServicePurpose('agent-owner:invalidate') @InternalScopes('agent-owner:invalidate') @RequireUserIntent()
  invalidate(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerInvalidateRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.invalidate(this.intent(req), input);
    });
  }

  @Post('contexts/resolve') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context') @InternalScopes('agent-owner:context')
  resolveContext(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => this.owners.resolveContext(this.actor(req), ownerResolveContextRequestSchema.parse(this.boundedBody(raw))));
  }

  @Post('roadmaps/query') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context') @InternalScopes('agent-owner:context')
  queryRoadmaps(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    const input = z.object({ actorId: z.string().min(1).max(120), query: agentOwnedRoadmapReadQueryV1Schema.optional() }).strict().parse(this.boundedBody(raw));
    const actor: TaskActor = { userId: input.actorId, userRole: 'learner', traceId: readHeaderValue(req.headers['x-trace-id']) };
    return this.run(req, res, 200, () => this.owners.queryUserRoadmaps(actor, input.query));
  }

  @Post('roadmaps/detail') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context') @InternalScopes('agent-owner:context')
  getRoadmapDetail(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    const input = z.object({ actorId: z.string().min(1).max(120), roadmapId: z.string().uuid(), query: agentRoadmapDetailQueryV1Schema.optional() }).strict().parse(this.boundedBody(raw));
    const actor: TaskActor = { userId: input.actorId, userRole: 'learner', traceId: readHeaderValue(req.headers['x-trace-id']) };
    return this.run(req, res, 200, () => this.owners.getRoadmapDetail(actor, input.roadmapId, input.query));
  }

  @Post('roadmap-proposals/:turnId/read') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context') @InternalScopes('agent-owner:context')
  readRoadmapProposal(@Param('turnId') turnId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = z.object({ actorId: z.string().min(1).max(120) }).strict().parse(this.boundedBody(raw));
      const actor: TaskActor = { userId: input.actorId, userRole: 'learner', traceId: readHeaderValue(req.headers['x-trace-id']) };
      return this.owners.findCloneProposalForTurn(actor, z.string().uuid().parse(turnId));
    });
  }

  @Post('roadmap-proposals/:turnId/cancel') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:clone-cancel' as InternalScope) @ServicePurpose('agent-owner:clone-cancel') @InternalScopes('agent-owner:clone-cancel')
  cancelRoadmapProposal(@Param('turnId') turnId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    const input = z.object({ actorId: z.string().min(1).max(120), requestId: z.string().uuid() }).strict().parse(this.boundedBody(raw));
    const actor: TaskActor = { userId: input.actorId, userRole: 'learner', traceId: readHeaderValue(req.headers['x-trace-id']) };
    return this.run(req, res, 200, () => this.owners.cancelCloneProposalForTurn(actor, turnId, input.requestId));
  }
}
