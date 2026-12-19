import { randomUUID } from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  AuthGuard,
  canonicalRole,
  deriveAgentTaskId,
  InternalGuard,
  InternalScopes,
  readTraceId,
  serviceBodyHash,
  type InternalScope,
} from '@lms/nestjs-common';
import {
  acceptResearchDelegationV1Schema,
  aiLearnerPreferenceConfirmV1Schema,
  aiLearnerPreferenceForgetV1Schema,
  aiPreferencesQuerySchema,
  aiProfileBatchSaveV2Schema,
  aiStudySessionCancelV1Schema,
  aiStudySessionFinishV2Schema,
  aiStudySessionHintV1Schema,
  aiStudySessionNextV2Schema,
  aiStudySessionResponseV1Schema,
  aiStudySessionRevealV1Schema,
  aiStudySessionStartRequestSchema,
  aiUnifiedCancelV1Schema,
  aiUnifiedDeleteV1Schema,
  aiUnifiedListQueryV1Schema,
  declineResearchDelegationV1Schema,
  researchTasksListQueryV1Schema,
  operatorTaskControlContextSchema as operatorControlContextSchema,
  cancelCompanionTurnRequestSchema,
  acceptCompanionAccountConsentRequestSchema,
  updateCompanionConversationConsentRequestSchema,
  companionContextRefsSchema,
  companionConversationQuerySchema,
  cancelOperatorTaskInputSchema,
  companionRoadmapActionRequestSchema,
  confirmOperatorTaskInputSchema,
  createCompanionConversationRequestSchema,
  createCompanionTurnRequestSchema,
  researchCancelInputV1Schema,
  startResearchInputV1Schema,
  recoverOperatorTaskInputSchema,
  respondOperatorTaskInputSchema,
  revealCompanionPracticeRequestSchema,
  reviseOperatorProposalInputSchema,
  sendOperatorMessageInputSchema,
  startOperatorTaskInputSchema,
  type ApiResponse,
  type OwnerAdmission,
  AGENT_RUNTIME_ERROR_MESSAGES,
  ownerControlAckSchema,
  ownerInvalidateRequestSchema,
  agentRuntimeErrorReasonSchema,
  aiPendingActionV1Schema,
  operatorTaskListSchema,
  companionConversationViewSchema,
  companionTurnViewSchema,
  personalRoadmapCloneProposalViewSchema,
  type AiPendingActionV1,
  type CompanionConversationView,
  type CompanionTurnView,
} from '@lms/types';
import { AgentAccountGuard } from '../../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../../common/http.js';
import { PersonalRoadmapError } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { AgentOwnerService } from '../agent-owner.service.js';
import { AgentAiClient, AgentAiClientError, createOwnerUserIntent as userIntentFor, type FacadeActor } from '../clients/ai-service-client.js';
import { AgentQualificationGuard, CompanionQualificationBindings } from './qualification-guard.js';

function actorFrom(req: Request): FacadeActor {
  const userId = req.user?.userId ?? readHeaderValue(req.headers['x-user-id']);
  const userRole = canonicalRole(req.user?.userRole ?? readHeaderValue(req.headers['x-user-role']));
  const traceId = readTraceId(req.headers);
  if (!userId) throw new HttpException({ success: false, code: 401, message: 'Unauthenticated', data: { reason: 'UNAUTHENTICATED' }, trace_id: traceId }, 401);
  return { userId, userRole, traceId };
}

function cancellationMessage(data: unknown): string {
  const status = typeof data === 'object' && data !== null ? (data as Record<string, unknown>).status : undefined;
  return status === 'UNKNOWN' ? 'Yêu cầu dừng đã ghi nhận; kết quả thao tác đang được đối soát.'
    : status === 'CANCELLED' ? 'Đã hủy tác vụ Operator.' : 'Yêu cầu dừng đã được ghi nhận. Hãy kiểm tra kết quả thao tác.';
}

export function handleFacadeError(error: unknown, traceId: string): never {
  if (error instanceof HttpException) throw error;
  if (error instanceof AgentAiClientError) {
    const parsedReason = agentRuntimeErrorReasonSchema.safeParse(error.code);
    const reason = parsedReason.success ? parsedReason.data : 'UNAVAILABLE';
    throw new HttpException(
      {
        success: false,
        code: error.statusCode,
        message: AGENT_RUNTIME_ERROR_MESSAGES[reason].message,
        data: { reason },
        trace_id: traceId,
      },
      error.statusCode,
    );
  }
  if (error instanceof PersonalRoadmapError) {
    const parsedReason = agentRuntimeErrorReasonSchema.safeParse(error.code);
    const reason = parsedReason.success ? parsedReason.data : 'UNAVAILABLE';
    throw new HttpException(
      {
        success: false,
        code: error.statusCode,
        message: AGENT_RUNTIME_ERROR_MESSAGES[reason].message,
        data: { reason },
        trace_id: traceId,
      },
      error.statusCode,
    );
  }
  if (error instanceof z.ZodError) {
    throw new HttpException(
      {
        success: false,
        code: HttpStatus.BAD_REQUEST,
        message: 'Yêu cầu không đúng định dạng.',
        data: { reason: 'INVALID_INPUT' },
        trace_id: traceId,
      },
      HttpStatus.BAD_REQUEST,
    );
  }
  throw new HttpException(
    {
      success: false,
      code: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Dịch vụ Agent hiện chưa sẵn sàng.',
      data: { reason: 'UNAVAILABLE' },
      trace_id: traceId,
    },
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}

@Controller('api/learning-operator')
@UseGuards(AuthGuard, AgentAccountGuard, AgentQualificationGuard)
export class LearningOperatorFacadeController {
  constructor(
    private readonly ai: AgentAiClient,
    private readonly owners: AgentOwnerService,
  ) {}

  private async controlContext(actor: FacadeActor, taskId: string) {
    return operatorControlContextSchema.parse(await this.ai.request({
      method: 'GET', path: `/internal/learning-operator/tasks/${encodeURIComponent(taskId)}/control-context`,
      requestId: taskId, purpose: 'ai:operator:use', scope: 'ai:operator:use', actor,
    }));
  }

  private async invalidateProposal(actor: FacadeActor, taskId: string,
    input: { requestId: string; expectedTaskRevision: number }, action: 'FEEDBACK' | 'NEW_PROPOSAL') {
    const context = await this.controlContext(actor, taskId);
    if (context.revision !== input.expectedTaskRevision || !context.operationId || !context.proposalRevision || context.operationStatus !== 'DRAFT') return {};
    const invalidation = ownerInvalidateRequestSchema.parse({ taskId, requestId: input.requestId, expectedTaskRevision: input.expectedTaskRevision,
      operationId: context.operationId, proposalRevision: context.proposalRevision, action, controlEpoch: context.ownerControlEpoch });
    const intent = userIntentFor(actor.userId, taskId, input.requestId, 'agent-owner:invalidate',
      `/internal/agent-owner/tasks/${taskId}/invalidate`, invalidation);
    const ownerAck = ownerControlAckSchema.parse(await this.owners.invalidate(intent, invalidation));
    if (ownerAck.status !== 'INVALIDATED' || ownerAck.controlEpoch !== context.ownerControlEpoch + 1
      || ownerAck.requestId !== input.requestId || ownerAck.action !== action || ownerAck.expectedTaskRevision !== input.expectedTaskRevision) {
      throw new PersonalRoadmapError('STALE_PROPOSAL', 409, 'Đề xuất đã thay đổi. Hãy tải lại trạng thái trước khi tiếp tục.');
    }
    return { ownerAck, invalidation };
  }

  @Get('capabilities')
  @Header('Cache-Control', 'private, no-store')
  async capabilities(@Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const raw = await this.ai.request<Record<string, unknown>>({
        method: 'GET',
        path: '/internal/learning-operator/capabilities',
        requestId: randomUUID(),
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        actor,
      });
      const ownerPolicyAllowApply = this.owners.policy?.allowApply === true;
      const grantAvailable = this.owners.hasDevelopmentCreateAllowance
        ? await this.owners.hasDevelopmentCreateAllowance(actor.userId)
        : true;
      const aiAllowApply = raw?.allowApply === true;
      const developmentGrant = this.owners.policy?.developmentCreateGrant;
      const operationalCreate = developmentGrant?.operational === true && raw?.createAuthorized === true;
      const allowApply = (raw?.enabled === true || operationalCreate) && aiAllowApply && ownerPolicyAllowApply && grantAvailable;
      const now = Date.now();
      const nativeOperations: readonly string[] = !allowApply ? [] : developmentGrant && Date.parse(developmentGrant.startsAt) <= now
        && (developmentGrant.expiresAt === null || now < Date.parse(developmentGrant.expiresAt))
        ? developmentGrant.operationalOwnerActions?.operations ?? developmentGrant.nativeOperations ?? []
        : this.owners.policy?.productionOperations ?? [];
      const rawState = typeof raw?.availabilityState === 'string' ? raw.availabilityState : undefined;
      const availabilityState = allowApply
        ? (rawState ?? 'CREATE_READY')
        : rawState === 'CREATE_READY'
          ? 'INFERENCE_READY'
          : (rawState ?? (raw?.enabled === true ? 'INFERENCE_READY' : 'SAFE_OFF'));
      const data = {
        ...raw,
        allowApply,
        supportedKinds: ['GOAL_TO_SKILLS',
          ...(nativeOperations.some(operation => ['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS',
            'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE'].includes(operation))
            ? ['EDIT_OWNED_ROADMAP'] : []), ...(nativeOperations.includes('ARCHIVE') ? ['ARCHIVE_CREATED_PLAN'] : [])],
        createAuthorized: allowApply && (operationalCreate || raw?.enabled === true && availabilityState === 'CREATE_READY'),
        availabilityState,
        ...(rawState === 'CREATE_READY' && !allowApply
          ? { availabilityReason: ownerPolicyAllowApply ? 'CREATE_GRANT_EXHAUSTED_OR_UNAVAILABLE' : 'ALLOW_APPLY_DISABLED' }
          : {}),
      };
      return res.status(200).json({ success: true, code: 200, message: 'Operator capabilities loaded', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks')
  @Header('Cache-Control', 'private, no-store')
  async start(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = startOperatorTaskInputSchema.parse(body);
      const taskId = deriveAgentTaskId(actor.userId, input.requestId);
      const admissionPayload = input.kind === 'EDIT_OWNED_ROADMAP'
        ? {
            taskId, requestId: input.requestId, requestHash: serviceBodyHash(input),
            kind: 'EDIT_OWNED_ROADMAP' as const, operations: input.operations,
            profileVersion: input.consent.profileVersion, consent: input.consent,
          }
        : input.kind === 'GOAL_TO_SKILLS'
        ? {
            taskId,
            requestId: input.requestId,
            requestHash: serviceBodyHash(input),
            kind: 'GOAL_TO_SKILLS' as const,
            profileVersion: input.consent.profileVersion,
            consent: input.consent,
            ...(input.append ? { nativeOperation: 'APPEND' as const, targetPlanId: input.append.planId } : {}),
            ...(input.selectedSkillRoadmapIds ? { selectedSkillRoadmapIds: input.selectedSkillRoadmapIds } : {}),
          }
        : {
            taskId,
            requestId: input.requestId,
            requestHash: serviceBodyHash(input),
            kind: 'ARCHIVE_CREATED_PLAN' as const,
            sourceTaskId: input.sourceTaskId,
          };
      if (input.kind !== 'ARCHIVE_CREATED_PLAN') {
        await this.ai.request({
          method: 'POST',
          path: '/internal/learning-operator/tasks/admission',
          requestId: input.requestId,
          purpose: 'ai:operator:use',
          scope: 'ai:operator:use',
          body: { input },
          actor,
        });
      }
      const intent = userIntentFor(actor.userId, taskId, input.requestId, 'agent-owner:admit', '/internal/agent-owner/tasks/admit', admissionPayload);
      const admission = await this.owners.admit(intent, admissionPayload);
      const data = await this.ai.request({
        method: 'POST',
        path: '/internal/learning-operator/tasks',
        requestId: input.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: { input, rawAdmission: admission },
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Operator task started', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('tasks')
  @Header('Cache-Control', 'private, no-store')
  async getTasks(@Req() req: Request, @Res() res: Response, @Query() query: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const keys = Object.keys(query);
      if (keys.length === 1 && typeof query.requestId === 'string' && query.requestId) {
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-operator/tasks?requestId=${encodeURIComponent(query.requestId)}`,
        requestId: query.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Operator task loaded', data, trace_id: actor.traceId });
      }
      if (keys.every(key => ['active', 'cursor'].includes(key)) && query.active === 'true'
        && (query.cursor === undefined || typeof query.cursor === 'string')) {
        const cursor = query.cursor;
        const path = `/internal/learning-operator/tasks?active=true${typeof cursor === 'string' ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
        const raw = await this.ai.request({ method: 'GET', path, requestId: randomUUID(), purpose: 'ai:operator:use', scope: 'ai:operator:use', actor });
        const data = operatorTaskListSchema.parse(raw);
        return res.status(200).json({ success: true, code: 200, message: 'Operator tasks loaded', data, trace_id: actor.traceId });
      }
      throw new z.ZodError([]);
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('tasks/:taskId')
  @Header('Cache-Control', 'private, no-store')
  async getTask(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}`,
        requestId: parsedId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Operator task loaded', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/input')
  @Header('Cache-Control', 'private, no-store')
  async input(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const parsedBody = respondOperatorTaskInputSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/input`,
        requestId: parsedBody.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: parsedBody,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Operator input received', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/messages')
  @Header('Cache-Control', 'private, no-store')
  async messages(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const parsedBody = sendOperatorMessageInputSchema.parse(body);
      const ownerControl = await this.invalidateProposal(actor, parsedId, parsedBody, 'FEEDBACK');
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/messages`,
        timeoutMs: 30_000,
        requestId: parsedBody.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: { input: parsedBody, ...ownerControl },
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Operator message sent', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/recover')
  @Header('Cache-Control', 'private, no-store')
  async recover(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const parsedBody = recoverOperatorTaskInputSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/recover`,
        requestId: parsedBody.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: parsedBody,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Operator task recovered', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/proposal')
  @Header('Cache-Control', 'private, no-store')
  async proposal(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const parsedBody = reviseOperatorProposalInputSchema.parse(body);
      const ownerControl = await this.invalidateProposal(actor, parsedId, parsedBody, 'NEW_PROPOSAL');
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/proposal`,
        requestId: parsedBody.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: { input: parsedBody, ...ownerControl },
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Operator proposal revised', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/confirm')
  @Header('Cache-Control', 'private, no-store')
  async confirm(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const parsedBody = confirmOperatorTaskInputSchema.parse(body);
      const context = await this.controlContext(actor, parsedId);
      if (context.operationId !== parsedBody.operationId || context.proposalRevision !== parsedBody.proposalRevision
        || !['DRAFT', 'CONFIRMED', 'COMMITTED'].includes(context.operationStatus ?? '')
        || context.operationStatus === 'DRAFT' && context.revision !== parsedBody.expectedTaskRevision) {
        throw new PersonalRoadmapError('STALE_PROPOSAL', 409, 'Đề xuất đã thay đổi. Hãy tải lại trạng thái trước khi xác nhận.');
      }
      const controlEpoch = context.ownerControlEpoch;
      const confirmInput = { ...parsedBody, taskId: parsedId, controlEpoch };
      const intent = userIntentFor(actor.userId, parsedId, parsedBody.requestId, 'agent-owner:confirm', `/internal/agent-owner/tasks/${parsedId}/confirm`, confirmInput);
      const ownerAck = await this.owners.confirm(intent, confirmInput);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/confirm`,
        requestId: parsedBody.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: { input: parsedBody, ownerAck },
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Operator task confirmed', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/cancel')
  @Header('Cache-Control', 'private, no-store')
  async cancel(@Param('taskId') taskId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const parsedBody = cancelOperatorTaskInputSchema.parse(body);
      let prior: Awaited<ReturnType<AgentOwnerService['findCancellationReceipt']>> | null = null;
      try { prior = await this.owners.findCancellationReceipt(actor, parsedId, parsedBody.requestId); }
      catch (error) {
        if (!(error instanceof PersonalRoadmapError) || error.code !== 'NOT_FOUND') throw error;
      }
      if (prior) {
        if (prior.invalidation.expectedTaskRevision !== parsedBody.expectedTaskRevision) {
          throw new PersonalRoadmapError('REQUEST_MISMATCH', 409, 'Yêu cầu dừng đã thay đổi. Hãy tải lại trạng thái trước khi tiếp tục.');
        }
        const data = await this.ai.request({ method: 'POST', path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/cancel`,
          requestId: parsedBody.requestId, purpose: 'ai:operator:use', scope: 'ai:operator:use',
          body: { input: parsedBody, ownerAck: prior.ownerAck, invalidation: prior.invalidation }, actor });
        return res.status(200).json({ success: true, code: 200, message: cancellationMessage(data), data, trace_id: actor.traceId });
      }
      const context = await this.controlContext(actor, parsedId);
      if (context.revision !== parsedBody.expectedTaskRevision) {
        const data = await this.ai.request({ method: 'POST', path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/cancel`,
          requestId: parsedBody.requestId, purpose: 'ai:operator:use', scope: 'ai:operator:use', body: { input: parsedBody }, actor });
        return res.status(200).json({ success: true, code: 200, message: cancellationMessage(data), data, trace_id: actor.traceId });
      }
      const controlEpoch = context.ownerControlEpoch;
      const cancelInput = { ...parsedBody, taskId: parsedId, controlEpoch, action: 'CANCEL' as const };
      const invalidation = ownerInvalidateRequestSchema.parse(cancelInput);
      const intent = userIntentFor(actor.userId, parsedId, parsedBody.requestId, 'agent-owner:invalidate', `/internal/agent-owner/tasks/${parsedId}/invalidate`, cancelInput);
      const ownerAck = ownerControlAckSchema.parse(await this.owners.invalidate(intent, invalidation));
      if (ownerAck.requestId !== parsedBody.requestId || ownerAck.action !== 'CANCEL'
        || ownerAck.expectedTaskRevision !== parsedBody.expectedTaskRevision
        || ownerAck.controlEpoch !== (ownerAck.status === 'COMMITTED' ? controlEpoch : controlEpoch + 1)) {
        throw new PersonalRoadmapError('STALE_TASK', 409, 'Tác vụ đã thay đổi. Hãy tải lại rồi thử lại.');
      }
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-operator/tasks/${encodeURIComponent(parsedId)}/cancel`,
        requestId: parsedBody.requestId,
        purpose: 'ai:operator:use',
        scope: 'ai:operator:use',
        body: { input: parsedBody, ownerAck, invalidation },
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: cancellationMessage(data), data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }
}

const unifiedListQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.union([z.number(), z.string().regex(/^\d+$/u).transform(Number)]).optional(),
  conversationId: z.string().uuid().optional(),
  kind: z.string().optional(),
  status: z.string().optional(),
  includeActivity: z.union([z.boolean(), z.enum(['true', 'false']).transform((value) => value === 'true')]).optional(),
}).strict();

export function buildUnifiedQueryString(rawQuery: Record<string, unknown> | undefined): string {
  const parsed = aiUnifiedListQueryV1Schema.parse({
    schemaVersion: 1,
    ...unifiedListQuerySchema.parse(rawQuery ?? {}),
  });
  const params = new URLSearchParams();
  if (parsed.cursor) params.set('cursor', parsed.cursor);
  if (parsed.limit !== undefined) params.set('limit', String(parsed.limit));
  if (parsed.conversationId) params.set('conversationId', parsed.conversationId);
  if (parsed.kind) params.set('kind', parsed.kind);
  if (parsed.status) params.set('status', parsed.status);
  if (parsed.includeActivity !== undefined) params.set('includeActivity', String(parsed.includeActivity));
  return params.toString() ? `?${params.toString()}` : '';
}

@Controller('api/learning-companion')
@UseGuards(AuthGuard, AgentAccountGuard, AgentQualificationGuard)
export class LearningCompanionFacadeController {
  constructor(
    private readonly ai: AgentAiClient,
    private readonly owners: AgentOwnerService,
    private readonly qualification?: CompanionQualificationBindings,
  ) {}

  private async projectNativeClonePendingAction(actor: FacadeActor, conversationId: string, turn: CompanionTurnView): Promise<CompanionTurnView> {
    try {
      const ownerView = await this.owners.findCloneProposalForTurn(actor, turn.turnId);
      if (!ownerView) return turn;
      const parsed = personalRoadmapCloneProposalViewSchema.safeParse(ownerView);
      if (!parsed.success) return turn;
      const proposal = parsed.data;
      if (proposal.originatingTurnId !== turn.turnId || !proposal.sourceRoadmapId || !proposal.sourceFingerprint) return turn;

      const targetRefs: AiPendingActionV1['targetRefs'] = [
        { kind: 'PUBLIC_ROADMAP', id: proposal.sourceRoadmapId, fingerprint: proposal.sourceFingerprint },
      ];
      let state: AiPendingActionV1['state'];
      let commandId: string | undefined;
      let verification: AiPendingActionV1['verification'];
      if (proposal.status === 'READY' && proposal.previewStatus === 'CURRENT' && proposal.preview) {
        state = 'WAITING_CONFIRMATION';
      } else if (proposal.status === 'CONFIRMED' && proposal.receipt.status === 'COMMITTED') {
        state = proposal.readback?.kind === 'COMPLETE' ? 'COMPLETED'
          : proposal.readback?.kind === 'APPLIED_THEN_CHANGED' ? 'PARTIAL' : 'UNKNOWN';
        commandId = proposal.receipt.ack.commandId;
        targetRefs.push({ kind: 'MY_ROADMAP', id: proposal.receipt.ack.planId, revision: proposal.receipt.ack.revision });
        verification = { status: state === 'COMPLETED' ? 'VERIFIED' : state === 'PARTIAL' ? 'APPLIED_THEN_CHANGED' : 'APPLIED_UNVERIFIED',
          receiptRef: proposal.receipt.ack.commandId, appliedRevision: proposal.receipt.ack.revision };
      } else if (proposal.status === 'CANCELLED') {
        state = 'CANCELLED';
      } else if (proposal.status === 'EXPIRED') {
        state = 'EXPIRED';
      } else {
        state = 'UNKNOWN';
        verification = { status: 'UNKNOWN' };
      }
      const pendingAction = aiPendingActionV1Schema.safeParse({
        version: 1, lane: 'NATIVE_CLONE', operation: 'CLONE', origin: { conversationId, turnId: turn.turnId },
        targetRefs, expiresAt: proposal.expiresAt, state, proposalId: proposal.proposalId, proposalRequestId: turn.turnId,
        sourceRoadmapId: proposal.sourceRoadmapId, sourceFingerprint: proposal.sourceFingerprint,
        ...(proposal.preview?.previewHash ? { previewHash: proposal.preview.previewHash } : {}),
        ...(commandId ? { commandId } : {}), ...(verification ? { verification } : {}),
      });
      return pendingAction.success ? companionTurnViewSchema.parse({ ...turn, pendingAction: pendingAction.data }) : turn;
    } catch {
      // Keep the AI turn available when the Owner is temporarily unavailable. Omission does not mean no proposal exists.
      return turn;
    }
  }

  private async projectConversationCloneActions(actor: FacadeActor, conversation: CompanionConversationView): Promise<CompanionConversationView> {
    const turns = await Promise.all(conversation.turns.map((turn) => this.projectNativeClonePendingAction(actor, conversation.conversationId, turn)));
    return companionConversationViewSchema.parse({ ...conversation, turns });
  }

  @Post('contexts/resolve')
  @Header('Cache-Control', 'private, no-store')
  async resolveContexts(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = z.object({ refs: companionContextRefsSchema }).strict().parse(body);
      const data = await this.ai.request({ method: 'POST', path: '/internal/learning-companion/contexts/resolve',
        requestId: randomUUID(), purpose: 'ai:companion:use', scope: 'ai:companion:use', body: input, actor });
      return res.status(200).json({ success: true, code: 200, message: 'Đã kiểm tra nguồn học tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('consent')
  @Header('Cache-Control', 'private, no-store')
  async acceptAccountConsent(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = acceptCompanionAccountConsentRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: '/internal/learning-companion/consent',
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã lưu xác nhận sử dụng NexEdu AI cho tài khoản.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Delete('consent')
  @Header('Cache-Control', 'private, no-store')
  async revokeAccountConsent(@Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const data = await this.ai.request({
        method: 'DELETE',
        path: '/internal/learning-companion/consent',
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã thu hồi đồng ý sử dụng NexEdu AI.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('capabilities')
  @Header('Cache-Control', 'private, no-store')
  async capabilities(@Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const data = await this.ai.request({
        method: 'GET',
        path: '/internal/learning-companion/capabilities',
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Companion capabilities loaded', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('research/capabilities')
  @Header('Cache-Control', 'private, no-store')
  async researchCapabilities(@Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const data = await this.ai.request({
        method: 'GET',
        path: '/internal/learning-companion/research/capabilities',
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải thông tin hỗ trợ nghiên cứu công nghệ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations')
  @Header('Cache-Control', 'private, no-store')
  async listConversations(
    @Req() req: Request,
    @Res() res: Response,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const query = new URLSearchParams();
      if (cursor) query.set('cursor', cursor);
      if (limit) query.set('limit', limit);
      const queryStr = query.toString() ? `?${query.toString()}` : '';
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations${queryStr}`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Companion conversations listed', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations')
  @Header('Cache-Control', 'private, no-store')
  async createConversation(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = createCompanionConversationRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: '/internal/learning-companion/conversations',
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      const conversationId = typeof data === 'object' && data !== null && 'conversationId' in data
        ? (data as { conversationId?: unknown }).conversationId : undefined;
      if (typeof conversationId === 'string') this.qualification?.recordConversation(actor.userId, input.requestId, conversationId);
      return res.status(201).json({ success: true, code: 201, message: 'Companion conversation created', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId')
  @Header('Cache-Control', 'private, no-store')
  async getConversation(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(conversationId);
      const query = new URLSearchParams();
      if (cursor) query.set('cursor', cursor);
      if (limit) query.set('limit', limit);
      const queryStr = query.toString() ? `?${query.toString()}` : '';
      const raw = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedId)}${queryStr}`,
        requestId: parsedId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      const parsed = companionConversationViewSchema.safeParse(raw);
      const data = parsed.success ? await this.projectConversationCloneActions(actor, parsed.data) : raw;
      return res.status(200).json({ success: true, code: 200, message: 'Companion conversation loaded', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Delete('conversations/:conversationId')
  @Header('Cache-Control', 'private, no-store')
  async deleteConversation(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(conversationId);
      const data = await this.ai.request({
        method: 'DELETE',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedId)}`,
        requestId: parsedId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Companion conversation deleted', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/consent')
  @Header('Cache-Control', 'private, no-store')
  async updateConversationConsent(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(conversationId);
      const input = updateCompanionConversationConsentRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedId)}/consent`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã cập nhật phạm vi đồng ý cho hội thoại.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/turns')
  @Header('Cache-Control', 'private, no-store')
  async createTurn(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(conversationId);
      const input = createCompanionTurnRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedId)}/turns`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      const turnId = typeof data === 'object' && data !== null && 'turnId' in data ? (data as { turnId?: unknown }).turnId : undefined;
      if (typeof turnId === 'string') this.qualification?.recordTurn(actor.userId, parsedId, input.requestId, turnId);
      return res.status(202).json({ success: true, code: 202, message: 'Companion turn created', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/turns')
  @Header('Cache-Control', 'private, no-store')
  async getTurnByRequest(@Param('conversationId') conversationId: string, @Req() req: Request, @Res() res: Response, @Query() query: unknown) {
    const actor = actorFrom(req);
    try {
      const id = z.string().uuid().parse(conversationId);
      const { requestId } = z.object({ requestId: z.string().uuid() }).strict().parse(query);
      const data = await this.ai.request({ method: 'GET', path: `/internal/learning-companion/conversations/${id}/turns?requestId=${requestId}`,
        requestId, purpose: 'ai:companion:use', scope: 'ai:companion:use', actor });
      const turnId = typeof data === 'object' && data !== null && 'turnId' in data ? data.turnId : undefined;
      if (typeof turnId === 'string') this.qualification?.recordTurn(actor.userId, id, requestId, turnId);
      return res.status(200).json({ success: true, code: 200, message: 'Đã tìm thấy câu hỏi.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/turns/:turnId')
  @Header('Cache-Control', 'private, no-store')
  async getTurn(
    @Param('conversationId') conversationId: string,
    @Param('turnId') turnId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTurnId = z.string().uuid().parse(turnId);
      const raw = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/turns/${encodeURIComponent(parsedTurnId)}`,
        requestId: parsedTurnId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      const parsed = companionTurnViewSchema.safeParse(raw);
      const data = parsed.success ? await this.projectNativeClonePendingAction(actor, parsedConvId, parsed.data) : raw;
      return res.status(200).json({ success: true, code: 200, message: 'Companion turn loaded', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/turns/:turnId/cancel')
  @Header('Cache-Control', 'private, no-store')
  async cancelTurn(
    @Param('conversationId') conversationId: string,
    @Param('turnId') turnId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTurnId = z.string().uuid().parse(turnId);
      const input = cancelCompanionTurnRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/turns/${encodeURIComponent(parsedTurnId)}/cancel`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Companion turn cancelled', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('research/tasks')
  @Header('Cache-Control', 'private, no-store')
  async startStandaloneResearch(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = startResearchInputV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: '/internal/learning-research/tasks',
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã tiếp nhận yêu cầu nghiên cứu công nghệ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('research/tasks')
  @Header('Cache-Control', 'private, no-store')
  async listStandaloneResearch(
    @Req() req: Request,
    @Res() res: Response,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedQuery = researchTasksListQueryV1Schema.parse(rawQuery ?? {});
      const params = new URLSearchParams();
      if (parsedQuery.cursor) params.set('cursor', parsedQuery.cursor);
      if (parsedQuery.scope) params.set('scope', parsedQuery.scope);
      if (parsedQuery.limit !== undefined) params.set('limit', String(parsedQuery.limit));
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-research/tasks${query}`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách nghiên cứu công nghệ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/delegations')
  @Header('Cache-Control', 'private, no-store')
  async listDelegations(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Query('cursor') cursor?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const params = new URLSearchParams();
      if (typeof cursor === 'string' && cursor.length > 512) throw new z.ZodError([]);
      if (typeof cursor === 'string' && cursor.length > 0) {
        params.set('cursor', cursor);
      }
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/delegations${query}`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách đề xuất nghiên cứu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/delegations/:delegationId/accept')
  @Header('Cache-Control', 'private, no-store')
  async acceptDelegation(
    @Param('conversationId') conversationId: string,
    @Param('delegationId') delegationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedDelId = z.string().uuid().parse(delegationId);
      const input = acceptResearchDelegationV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/delegations/${encodeURIComponent(parsedDelId)}/accept`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã tiếp nhận yêu cầu nghiên cứu sâu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/delegations/:delegationId/decline')
  @Header('Cache-Control', 'private, no-store')
  async declineDelegation(
    @Param('conversationId') conversationId: string,
    @Param('delegationId') delegationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedDelId = z.string().uuid().parse(delegationId);
      const input = declineResearchDelegationV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/delegations/${encodeURIComponent(parsedDelId)}/decline`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã cập nhật trạng thái từ chối đề xuất nghiên cứu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('research/tasks/:researchTaskId/report.pdf')
  async getStandaloneResearchPdf(
    @Param('researchTaskId') researchTaskId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedTaskId = z.string().uuid().parse(researchTaskId);
      const pdf = await this.ai.requestBinary({
        method: 'GET',
        path: `/internal/learning-research/tasks/${encodeURIComponent(parsedTaskId)}/report.pdf`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      const binaryRes = res as unknown as {
        setHeader(name: string, value: string): unknown;
        status(code: number): { send(body: Buffer): unknown };
      };
      binaryRes.setHeader('Content-Type', 'application/pdf');
      binaryRes.setHeader('Cache-Control', 'private, no-store');
      binaryRes.setHeader('X-Content-Type-Options', 'nosniff');
      binaryRes.setHeader(
        'Content-Disposition',
        pdf.contentDisposition ?? `attachment; filename="nexedu-research-${parsedTaskId.slice(0, 8)}.pdf"`,
      );
      return binaryRes.status(200).send(pdf.buffer);
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('research/tasks/:researchTaskId')
  @Header('Cache-Control', 'private, no-store')
  async getStandaloneResearch(
    @Param('researchTaskId') researchTaskId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedTaskId = z.string().uuid().parse(researchTaskId);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-research/tasks/${encodeURIComponent(parsedTaskId)}`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải trạng thái nghiên cứu công nghệ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('research/tasks/:researchTaskId/cancel')
  @Header('Cache-Control', 'private, no-store')
  async cancelStandaloneResearch(
    @Param('researchTaskId') researchTaskId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedTaskId = z.string().uuid().parse(researchTaskId);
      const input = researchCancelInputV1Schema.parse(body ?? {});
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-research/tasks/${encodeURIComponent(parsedTaskId)}/cancel`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã cập nhật trạng thái dừng nghiên cứu công nghệ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/research')
  @Header('Cache-Control', 'private, no-store')
  async startResearch(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const input = startResearchInputV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/research`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã tiếp nhận yêu cầu nghiên cứu sâu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/research')
  @Header('Cache-Control', 'private, no-store')
  async listResearch(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Query('cursor') cursor?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedQuery = companionConversationQuerySchema.parse(cursor === undefined ? {} : { cursor });
      const query = parsedQuery.cursor ? `?cursor=${encodeURIComponent(parsedQuery.cursor)}` : '';
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/research${query}`,
        requestId: parsedConvId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách nghiên cứu sâu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/research/:researchTaskId/report.pdf')
  async getResearchPdf(
    @Param('conversationId') conversationId: string,
    @Param('researchTaskId') researchTaskId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTaskId = z.string().uuid().parse(researchTaskId);
      const pdf = await this.ai.requestBinary({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/research/${encodeURIComponent(parsedTaskId)}/report.pdf`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      const binaryRes = res as unknown as {
        setHeader(name: string, value: string): unknown;
        status(code: number): { send(body: Buffer): unknown };
      };
      binaryRes.setHeader('Content-Type', 'application/pdf');
      binaryRes.setHeader('Cache-Control', 'private, no-store');
      binaryRes.setHeader('X-Content-Type-Options', 'nosniff');
      binaryRes.setHeader(
        'Content-Disposition',
        pdf.contentDisposition ?? `attachment; filename="nexedu-research-${parsedTaskId.slice(0, 8)}.pdf"`,
      );
      return binaryRes.status(200).send(pdf.buffer);
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/research/:researchTaskId')
  @Header('Cache-Control', 'private, no-store')
  async getResearch(
    @Param('conversationId') conversationId: string,
    @Param('researchTaskId') researchTaskId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTaskId = z.string().uuid().parse(researchTaskId);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/research/${encodeURIComponent(parsedTaskId)}`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải kết quả nghiên cứu sâu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/research/:researchTaskId/cancel')
  @Header('Cache-Control', 'private, no-store')
  async cancelResearch(
    @Param('conversationId') conversationId: string,
    @Param('researchTaskId') researchTaskId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTaskId = z.string().uuid().parse(researchTaskId);
      const input = researchCancelInputV1Schema.parse(body ?? {});
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/research/${encodeURIComponent(parsedTaskId)}/cancel`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã cập nhật trạng thái dừng nghiên cứu sâu.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/actions/roadmap')
  @Header('Cache-Control', 'private, no-store')
  async roadmapAction(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const input = companionRoadmapActionRequestSchema.parse(body);
      type Selection = import('@lms/types').SelectComposedActionResultV1;
      type PreparedAction = Extract<Selection['action'], { lane: 'OPERATOR' }>['prepared'] & {
        append?: { planId: string };
        selectedSkillRoadmapIds?: string[];
        kind?: 'GOAL_TO_SKILLS' | 'EDIT_OWNED_ROADMAP';
        operations?: import('@lms/types').OwnerRoadmapActionOperation[];
      };
      let selectedPreparation: PreparedAction | undefined;
      let composition: unknown;
      if ('action' in input && input.action === 'SELECT_COMPOSED_ACTION') {
        const data = await this.ai.request<Selection>({
          method: 'POST',
          path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/actions/roadmap/select`,
          requestId: input.requestId,
          purpose: 'ai:companion:use', scope: 'ai:companion:use', body: input, actor,
        });
        if (data.action.lane === 'NATIVE_CLONE') {
          return res.status(200).json({ success: true, code: 200,
            message: 'Đã chọn lộ trình. Hãy kiểm tra và xác nhận thay đổi.', data, trace_id: actor.traceId });
        }
        selectedPreparation = data.action.prepared;
        composition = data.composition;
      }
      // Step 1: Prepare action turn on AI Service
      const prep = selectedPreparation ?? await this.ai.request<PreparedAction | { conversationId: string; turnId: string; taskId: string; revision: number }>({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/actions/roadmap/${'recovery' in input ? 'recover' : 'prepare'}`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      if (!('taskRequestHash' in prep)) {
        return res.status(202).json({ success: true, code: 202, message: 'Đã khôi phục yêu cầu tạo lộ trình.', data: prep, trace_id: actor.traceId });
      }

      const selectedSkillRoadmapIds = prep.selectedSkillRoadmapIds
        ?? ('selectedSkillRoadmapIds' in input ? input.selectedSkillRoadmapIds : undefined);
      const append = 'append' in input ? input.append : undefined;
      const appendTargetPlanId = prep.append?.planId ?? append?.planId
        ?? ('operation' in input && input.operation === 'APPEND' && 'destination' in input ? input.destination?.planId : undefined);
      // Step 2: Admit task fence on Learning Owner
      const admissionPayload = prep.kind === 'EDIT_OWNED_ROADMAP' && prep.operations?.length
        ? {
            taskId: prep.taskId,
            requestId: prep.requestId,
            requestHash: prep.taskRequestHash,
            kind: 'EDIT_OWNED_ROADMAP' as const,
            operations: prep.operations,
            profileVersion: prep.consent.profileVersion,
            consent: {
              termsVersion: prep.consent.termsVersion,
              profileVersion: prep.consent.profileVersion,
              accepted: true as const,
            },
          }
        : {
            taskId: prep.taskId,
            requestId: prep.requestId,
            requestHash: prep.taskRequestHash,
            kind: 'GOAL_TO_SKILLS' as const,
            profileVersion: prep.consent.profileVersion,
            consent: {
              termsVersion: prep.consent.termsVersion,
              profileVersion: prep.consent.profileVersion,
              accepted: true as const,
            },
            ...(appendTargetPlanId ? { nativeOperation: 'APPEND' as const, targetPlanId: appendTargetPlanId } : {}),
            ...(selectedSkillRoadmapIds?.length ? { selectedSkillRoadmapIds } : {}),
          };
      const intent = userIntentFor(actor.userId, prep.taskId, prep.requestId, 'agent-owner:admit', '/internal/agent-owner/tasks/admit', admissionPayload);
      const admission = await this.owners.admit(intent, admissionPayload);

      // Step 3: Bind admitted action on AI Service
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/actions/roadmap/bind`,
        requestId: prep.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: { requestId: prep.requestId, rawAdmission: admission },
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã chuẩn bị thay đổi. Hãy kiểm tra và xác nhận.',
        data: composition && selectedPreparation ? { composition, action: { lane: 'OPERATOR', prepared: selectedPreparation } } : data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/practice/:turnId/reveal')
  @Header('Cache-Control', 'private, no-store')
  async revealPractice(
    @Param('conversationId') conversationId: string,
    @Param('turnId') turnId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTurnId = z.string().uuid().parse(turnId);
      const input = revealCompanionPracticeRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/practice/${encodeURIComponent(parsedTurnId)}/reveal`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Companion practice revealed', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  async getUnifiedHistory(@Req() req: Request, @Res() res: Response, @Query() rawQuery: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const query = buildUnifiedQueryString(rawQuery);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/history${query}`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải lịch sử NexEdu AI.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('tasks')
  @Header('Cache-Control', 'private, no-store')
  async getUnifiedTasks(@Req() req: Request, @Res() res: Response, @Query() rawQuery: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const query = buildUnifiedQueryString(rawQuery);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/tasks${query}`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách tác vụ NexEdu AI.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions')
  @Header('Cache-Control', 'private, no-store')
  async startStudySession(
    @Param('conversationId') conversationId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const input = aiStudySessionStartRequestSchema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã bắt đầu phiên ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/sessions/:sessionId')
  @Header('Cache-Control', 'private, no-store')
  async getStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}`,
        requestId: parsedSessionId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải phiên ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/responses')
  @Header('Cache-Control', 'private, no-store')
  async respondStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const input = aiStudySessionResponseV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}/responses`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã ghi nhận câu trả lời ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/hints')
  @Header('Cache-Control', 'private, no-store')
  async hintStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const input = aiStudySessionHintV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}/hints`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã gửi yêu cầu gợi ý.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/reveal')
  @Header('Cache-Control', 'private, no-store')
  async revealStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const input = aiStudySessionRevealV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}/reveal`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã gửi yêu cầu xem giải thích.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/next')
  @Header('Cache-Control', 'private, no-store')
  async nextStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const input = aiStudySessionNextV2Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}/next`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã chuyển sang câu tiếp theo.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/finish')
  @Header('Cache-Control', 'private, no-store')
  async finishStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const input = aiStudySessionFinishV2Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}/finish`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(202).json({ success: true, code: 202, message: 'Đã yêu cầu tổng kết phiên ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/cancel')
  @Header('Cache-Control', 'private, no-store')
  async cancelStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedSessionId = z.string().uuid().parse(sessionId);
      const input = aiStudySessionCancelV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/sessions/${encodeURIComponent(parsedSessionId)}/cancel`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã dừng phiên ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/tasks/:taskId')
  @Header('Cache-Control', 'private, no-store')
  async getUnifiedTask(
    @Param('conversationId') conversationId: string,
    @Param('taskId') taskId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTaskId = z.string().uuid().parse(taskId);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/tasks/${encodeURIComponent(parsedTaskId)}`,
        requestId: parsedTaskId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải trạng thái tác vụ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/tasks/:taskId/cancel')
  @Header('Cache-Control', 'private, no-store')
  async cancelUnifiedTask(
    @Param('conversationId') conversationId: string,
    @Param('taskId') taskId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedTaskId = z.string().uuid().parse(taskId);
      const input = aiUnifiedCancelV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/tasks/${encodeURIComponent(parsedTaskId)}/cancel`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã cập nhật yêu cầu hủy tác vụ.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/artifacts/:artifactId')
  @Header('Cache-Control', 'private, no-store')
  async getUnifiedArtifact(
    @Param('conversationId') conversationId: string,
    @Param('artifactId') artifactId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedArtifactId = z.string().uuid().parse(artifactId);
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/artifacts/${encodeURIComponent(parsedArtifactId)}`,
        requestId: parsedArtifactId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải kết quả học tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Delete('conversations/:conversationId/artifacts/:artifactId')
  @Header('Cache-Control', 'private, no-store')
  async deleteUnifiedArtifact(
    @Param('conversationId') conversationId: string,
    @Param('artifactId') artifactId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedConvId = z.string().uuid().parse(conversationId);
      const parsedArtifactId = z.string().uuid().parse(artifactId);
      const input = aiUnifiedDeleteV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'DELETE',
        path: `/internal/learning-companion/conversations/${encodeURIComponent(parsedConvId)}/artifacts/${encodeURIComponent(parsedArtifactId)}`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã xóa kết quả học tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('memories')
  @Header('Cache-Control', 'private, no-store')
  async getMemories(@Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/memories`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải ghi nhận ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Delete('memories/:memoryId')
  @Header('Cache-Control', 'private, no-store')
  async forgetMemory(
    @Param('memoryId') memoryId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedMemoryId = z.string().uuid().parse(memoryId);
      const input = aiLearnerPreferenceForgetV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'DELETE',
        path: `/internal/learning-companion/memories/${encodeURIComponent(parsedMemoryId)}`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã xóa ghi nhận ôn tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Get('preferences')
  @Header('Cache-Control', 'private, no-store')
  async getPreferences(@Req() req: Request, @Res() res: Response) {
    const actor = actorFrom(req);
    try {
      const query = aiPreferencesQuerySchema.parse(req.query ?? {});
      const suffix = query.schemaVersion ? `?schemaVersion=${query.schemaVersion}` : '';
      const data = await this.ai.request({
        method: 'GET',
        path: `/internal/learning-companion/preferences${suffix}`,
        requestId: randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải tùy chọn học tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Post('preferences')
  @Header('Cache-Control', 'private, no-store')
  async confirmPreference(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = body && typeof body === 'object' && (body as { schemaVersion?: unknown }).schemaVersion === 2
        ? aiProfileBatchSaveV2Schema.parse(body)
        : aiLearnerPreferenceConfirmV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'POST',
        path: '/internal/learning-companion/preferences',
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã lưu tùy chọn học tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }

  @Delete('preferences/:preferenceId')
  @Header('Cache-Control', 'private, no-store')
  async forgetPreference(
    @Param('preferenceId') preferenceId: string,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const parsedPrefId = z.string().uuid().parse(preferenceId);
      const input = aiLearnerPreferenceForgetV1Schema.parse(body);
      const data = await this.ai.request({
        method: 'DELETE',
        path: `/internal/learning-companion/preferences/${encodeURIComponent(parsedPrefId)}`,
        requestId: input.requestId,
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã xóa tùy chọn học tập.', data, trace_id: actor.traceId });
    } catch (error) {
      return handleFacadeError(error, actor.traceId);
    }
  }
}

@Controller('internal/learning-companion')
@UseGuards(InternalGuard, AgentQualificationGuard)
export class CompanionAttachmentAuthorizationController {
  constructor(private readonly ai: AgentAiClient) {}

  @Post('attachment-authorization')
  @InternalScopes('learning:companion-attachment:authorize' as InternalScope)
  async authorizeAttachment(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    const trace = readTraceId(req.headers);
    try {
      const input = z.object({
        ownerId: z.string().uuid(),
        conversationId: z.string().uuid(),
        requestId: z.string().uuid().optional(),
        attachmentId: z.string().uuid().optional(),
        operation: z.enum(['INIT', 'UPLOAD', 'READ', 'INFER']),
      }).strict().parse(body);
      const actor: FacadeActor = { userId: input.ownerId, userRole: 'learner', traceId: trace };
      const data = await this.ai.request({
        method: 'POST',
        path: '/internal/learning-companion/attachment-authorization',
        requestId: input.requestId ?? randomUUID(),
        purpose: 'ai:companion:use',
        scope: 'ai:companion:use',
        body: input,
        actor,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Companion attachment authorization', data, trace_id: trace });
    } catch (error) {
      return res.status(403).json({ success: false, code: 403, message: 'Companion attachment authorization denied', data: { allowed: false }, trace_id: trace });
    }
  }
}
