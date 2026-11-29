import {
  Body,
  Controller,
  Get,
  Header,
  HttpException,
  HttpStatus,
  Optional,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';
import {
  readTraceId,
  InternalGuard,
  InternalScopes,
  ServicePurpose,
  ServiceScopes,
  ServiceTokenGuard,
  serviceBodyHash,
} from '@lms/nestjs-common';
import type { InternalScope } from '@lms/nestjs-common';
import type { OwnerAdmission } from '@lms/types';
import type { LearningOperatorTask } from '../generated/prisma/index.js';
import {
  AgentRuntimeError,
  safeAgentErrorMessage,
  safeAgentErrorReason,
  safeAgentStatusCode,
} from '../agent-core/agent-runtime.error.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { readCompanionRecoveryLocator } from '../learning-companion/companion-read-journal.js';
import { agentActorAllowed } from '../agent-core/policies/actor-policy.js';
import { developmentSession } from '../agent-core/policies/development-session.js';
import { browserLiveSession } from '../qualification/browser-live-session.js';
import {
  operatorError,
  OperatorTaskService,
  type CompanionTaskBinding,
  type TaskActor,
} from './operator-task.service.js';
import { operatorTaskView } from './operator-task-view.js';
import { RemoteOperatorWriteBoundary } from './remote-operator-write.boundary.js';

type OperatorRequest = {
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function actorFrom(req: OperatorRequest): TaskActor {
  const userId =
    (req.headers['x-user-id'] as string) ||
    ((req.body as Record<string, unknown>)?.actorId as string) ||
    '';
  const userRole = (req.headers['x-user-role'] as string) || 'learner';
  const traceId = readTraceId(req.headers);
  if (!userId) throw operatorError('UNAUTHENTICATED', 401);
  return { userId, userRole, traceId };
}

function mapError(error: unknown, traceId: string): never {
  if (error instanceof AgentRuntimeError) {
    const status = error.statusCode ?? safeAgentStatusCode(error.code);
    const reason = safeAgentErrorReason(error.code);
    throw new HttpException(
      {
        success: false,
        code: status,
        message: safeAgentErrorMessage(reason),
        data: { reason },
        trace_id: traceId,
      },
      status,
    );
  }
  const status = typeof (error as { status?: unknown })?.status === 'number'
    ? ((error as { status: number }).status)
    : HttpStatus.SERVICE_UNAVAILABLE;
  const rawCode = typeof (error as { code?: unknown })?.code === 'string'
    ? ((error as { code: string }).code)
    : 'UNAVAILABLE';
  const reason = safeAgentErrorReason(rawCode);
  throw new HttpException(
    {
      success: false,
      code: status,
      message: safeAgentErrorMessage(reason),
      data: { reason },
      trace_id: traceId,
    },
    status,
  );
}

@Controller('internal/learning-operator')
@UseGuards(ServiceTokenGuard, InternalGuard, AiUseGuard)
@InternalScopes('ai:operator:use')
export class OperatorController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: OperatorTaskService,
    private readonly boundary: RemoteOperatorWriteBoundary,
    @Optional() private readonly capabilitiesService?: AiCapabilityService,
  ) {}

  private async project(actor: TaskActor, task: LearningOperatorTask) {
    const id = task.id;
    const op = task.currentOperationId
      ? await this.prisma.learningOperatorOperation.findFirst({
          where: { id: task.currentOperationId, taskId: id, ownerId: actor.userId },
        })
      : null;
    const readback = op?.receiptKey
      ? await this.boundary.verify(actor, id, op.id).catch(() => undefined)
      : undefined;
    const policy = this.tasks.policy;
    const payload = record(task.payload) ? task.payload : {};
    const checkpoint = record(task.checkpoint) ? task.checkpoint : {};
    const pendingRequestId = typeof checkpoint.pendingAiRequestId === 'string' ? checkpoint.pendingAiRequestId : undefined;
    const attempt = await this.prisma.learningOperatorUsageAttempt.findFirst({ where: { taskId: id },
      orderBy: { attemptNumber: 'desc' }, select: { requestId: true, status: true, outcome: true,
        reservedUsdMicros: true, actualUsdMicros: true } });
    const requestId = pendingRequestId ?? attempt?.requestId;
    const currentAttempt = pendingRequestId && attempt?.requestId !== pendingRequestId ? undefined : attempt;
    const certainty = pendingRequestId && !currentAttempt ? 'UNKNOWN'
      : currentAttempt?.status === 'SETTLED' ? 'SENT'
        : currentAttempt?.status === 'FAILED' && currentAttempt.outcome === 'CENTRAL_REQUEST_FAILED'
          && currentAttempt.reservedUsdMicros === 0n && (currentAttempt.actualUsdMicros === null || currentAttempt.actualUsdMicros === 0n)
          ? 'NOT_SENT' : currentAttempt ? 'UNKNOWN' : 'NOT_SENT';
    const fixture =
      typeof payload.goal === 'string' &&
      policy.fixtureTextHashes?.includes(serviceBodyHash(payload.goal));
    const evaluation =
      policy.evaluationProfile && task.evalBatchId === policy.evaluationProfile.batchId;
    const linkedTurn = op && task.ownerId === actor.userId
      ? await this.prisma.learningCompanionTurn.findFirst({ where: {
          ownerId: actor.userId, conversation: { ownerId: actor.userId },
          input: { path: ['actionBinding', 'taskId'], equals: task.id },
        }, select: { id: true, conversationId: true, ownerId: true, input: true } })
      : null;
    const linkedInput = record(linkedTurn?.input) ? linkedTurn.input : undefined;
    const binding = record(linkedInput?.actionBinding) ? linkedInput.actionBinding : undefined;
    const origin = linkedTurn?.ownerId === actor.userId && linkedInput?.kind === 'ACTION_HANDOFF'
      && binding?.phase === 'BOUND' && binding.taskId === task.id && binding.operatorRequestId === task.requestId
      && (binding.taskRequestHash === undefined || binding.taskRequestHash === task.requestHash)
      ? { conversationId: linkedTurn.conversationId, turnId: linkedTurn.id } : undefined;
    return operatorTaskView(
      task,
      op,
      readback,
      Boolean(policy.enabled && agentActorAllowed(policy, actor.userId) && (fixture || evaluation)),
      { ...(requestId ? { requestId } : {}), certainty },
      origin,
    );
  }

  @Get('capabilities')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async capabilities(@Req() req: OperatorRequest) {
    const actor = actorFrom(req);
    await this.tasks.refreshRuntimePolicy(actor);
    const policy = this.tasks.policy as typeof this.tasks.policy & {
      profileVersion: string;
      manifestVersion: string;
      provider?: { id: string; model: string; termsVersion: string; disclosure: string };
      fallback?: { automatic: boolean; candidate: string; activation: string };
    };
    const evaluation = policy.evaluationProfile;
    const evaluationAllowed = !evaluation || evaluation.allowedActors.includes(actor.userId);
    const modeReady = evaluation?.mode === 'DETERMINISTIC' || policy.providerEnabled !== false;
    const backupConsentProfile = policy.enabled && agentActorAllowed(policy, actor.userId)
      ? await this.tasks.getBackupConsentProfile?.() : undefined;
    const browserAllowed = browserLiveSession()?.allows(actor.userId, undefined, 'OPERATOR') ?? true;
    const dev = developmentSession();
    const devAllowed = dev ? dev.allows(actor.userId, undefined, 'OPERATOR') : true;
    const baseEnabled = policy.enabled && agentActorAllowed(policy, actor.userId) && evaluationAllowed && modeReady
      && browserAllowed && devAllowed;
    const liveReadiness = baseEnabled && modeReady && evaluation?.mode !== 'DETERMINISTIC' && this.capabilitiesService
      ? await this.capabilitiesService.getAgentReadinessStatus('operator-decision', ['ai:operator:use'])
      : undefined;
    const effectiveEnabled = baseEnabled && (!liveReadiness || liveReadiness.availabilityState === 'INFERENCE_READY' || liveReadiness.availabilityState === 'CREATE_READY');
    const createAuthorized = policy.allowApply && (effectiveEnabled || Boolean(dev?.definition.operational && baseEnabled
      && liveReadiness?.availabilityReason === 'POOL_CAPACITY_UNAVAILABLE'));
    const devExpired = Boolean(dev && (dev.isStopped() || !dev.withinWindow()));
    const devExhausted = Boolean(dev && !devExpired && !dev.hasRemainingBudget());
    const availabilityState = !policy.enabled || !agentActorAllowed(policy, actor.userId) || !evaluationAllowed || !modeReady
      ? 'SAFE_OFF'
      : !browserAllowed || devExpired
        ? 'SESSION_EXPIRED'
        : devExhausted
          ? 'DEGRADED_CAPACITY'
          : !devAllowed
            ? 'SAFE_OFF'
            : liveReadiness
              ? (liveReadiness.availabilityState === 'INFERENCE_READY' && policy.allowApply ? 'CREATE_READY' : liveReadiness.availabilityState)
              : (policy.allowApply ? 'CREATE_READY' : 'INFERENCE_READY');
    const availabilityReason = !policy.enabled || !agentActorAllowed(policy, actor.userId) || !evaluationAllowed || !modeReady
      ? 'OPERATOR_DISABLED'
      : !browserAllowed || devExpired
        ? 'SESSION_EXPIRED'
        : devExhausted
          ? 'DEV_SESSION_CAP_REACHED'
          : !devAllowed
            ? 'ACTOR_NOT_ALLOWED'
            : liveReadiness && liveReadiness.availabilityState !== 'INFERENCE_READY' && liveReadiness.availabilityState !== 'CREATE_READY'
              ? liveReadiness.availabilityReason
              : policy.allowApply ? 'READY' : 'ALLOW_APPLY_DISABLED';
    return {
      success: true,
      code: HttpStatus.OK,
      message: 'Operator capabilities loaded',
      data: {
        enabled: effectiveEnabled,
        availabilityState,
        availabilityReason,
        createAuthorized,
        supportedKinds: ['GOAL_TO_SKILLS'],
        allowApply: policy.allowApply,
        providerEnabled: policy.providerEnabled ?? false,
        provider: policy.provider?.id ?? 'disabled',
        model: policy.providerEnabled ? policy.provider?.model ?? null : null,
        profileVersion: policy.profileVersion,
        policyVersion: policy.version,
        manifestVersion: policy.manifestVersion,
        termsVersion: policy.providerEnabled ? policy.provider?.termsVersion ?? null : evaluation?.mode === 'DETERMINISTIC' ? policy.version : null,
        disclosure: policy.providerEnabled ? policy.provider?.disclosure ?? null : evaluation?.mode === 'DETERMINISTIC'
          ? 'Chế độ kiểm thử kỹ thuật: chọn Skill theo quy tắc, không gửi mục tiêu đến AI provider.' : null,
        fallback: policy.fallback ?? { automatic: false, candidate: 'gemini', activation: 'EXPLICIT_PROFILE_AND_CONSENT_REQUIRED' },
        executionMode: evaluation?.mode ?? 'OPERATOR', ...(evaluation && evaluationAllowed ? { evalBatchId: evaluation.batchId } : {}),
        bounds: { skills: 3, calls: policy.maxCalls, tools: policy.maxTools, activeMs: policy.maxActiveMs },
        ...(backupConsentProfile ? { backupConsentProfile } : {}),
      },
      trace_id: actor.traceId,
    };
  }

  @Post('tasks')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async start(@Req() req: OperatorRequest, @Body() body: {
    input: { requestId: string; kind: string; goal?: string; consent?: unknown; sourceTaskId?: string };
    binding?: CompanionTaskBinding;
    rawAdmission: OwnerAdmission;
    preparedRequestHash?: string;
  }) {
    const actor = actorFrom(req);
    try {
      const task = await this.tasks.start(
        actor,
        body.input,
        body.binding,
        body.rawAdmission,
        body.preparedRequestHash,
      );
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.CREATED,
        message: 'Operator task started',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/admission')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async assertStartAvailable(@Req() req: OperatorRequest, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      await this.tasks.assertStartAvailable(actor, record(body) ? body.input : undefined);
      return { success: true, code: HttpStatus.OK, message: 'Operator admission available', data: { available: true }, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('tasks')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async getTasks(@Req() req: OperatorRequest, @Query() query: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const keys = Object.keys(query);
      if (keys.length === 1 && typeof query.requestId === 'string' && query.requestId) {
        const task = await this.tasks.getByRequestId(actor, query.requestId);
        const data = await this.project(actor, task);
        return {
          success: true,
          code: HttpStatus.OK,
          message: 'Operator task loaded',
          data,
          trace_id: actor.traceId,
        };
      }
      if (keys.every(key => ['active', 'cursor'].includes(key)) && query.active === 'true'
        && (query.cursor === undefined || typeof query.cursor === 'string')) {
        const data = await this.tasks.listActive(actor, query.cursor as string | undefined);
        return { success: true, code: HttpStatus.OK, message: 'Operator tasks loaded', data, trace_id: actor.traceId };
      }
      throw operatorError('INVALID_INPUT', 400);
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('tasks/:taskId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async getTask(@Param('taskId') taskId: string, @Req() req: OperatorRequest) {
    const actor = actorFrom(req);
    try {
      const parsedId = z.string().uuid().parse(taskId);
      const task = await this.tasks.get(actor, parsedId);
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator task loaded',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('tasks/:taskId/control-context')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async controlContext(@Param('taskId') taskId: string, @Req() req: OperatorRequest) {
    const actor = actorFrom(req);
    try {
      const id = z.string().uuid().parse(taskId);
      const task = await this.tasks.get(actor, id);
      const browser = browserLiveSession();
      if (browser && (!browser.allows(actor.userId, undefined, 'OPERATOR') || task.acceptedAt.getTime() < browser.startsAt)) {
        throw operatorError('OUTSIDE_SCOPE', 403);
      }
      const dev = developmentSession();
      if (dev?.definition.operational && (!dev.allows(actor.userId, undefined, 'OPERATOR') || task.acceptedAt.getTime() < dev.startsAt)) {
        throw operatorError('OUTSIDE_SCOPE', 403);
      }
      const controls = record(task.controls) ? task.controls : {};
      const ownerControlEpoch = controls.ownerControlEpoch;
      if (!Number.isSafeInteger(ownerControlEpoch) || Number(ownerControlEpoch) < 1) throw operatorError('INTEGRITY_FAILURE', 500);
      const operation = task.currentOperationId ? await this.prisma.learningOperatorOperation.findFirst({
        where: { id: task.currentOperationId, taskId: id, ownerId: actor.userId },
        select: { id: true, proposalRevision: true, status: true },
      }) : null;
      const child = record(controls.compositionChild) ? controls.compositionChild : undefined;
      const parent = child && typeof child.parentTurnId === 'string' ? await this.prisma.learningCompanionTurn.findFirst({
        where: { id: child.parentTurnId, ownerId: actor.userId }, select: { id: true, conversationId: true, usageJournal: true },
      }) : null;
      const locator = parent ? readCompanionRecoveryLocator(parent.usageJournal) : undefined;
      const compositionBinding = parent && locator?.originTurnId === parent.id && locator.childTaskId === task.id
        ? { parentTurnId: parent.id, conversationId: parent.conversationId } : undefined;
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator control context loaded',
        data: { taskId: task.id, revision: task.taskRevision, status: task.status, ownerControlEpoch,
          operationId: operation?.id ?? null, proposalRevision: operation?.proposalRevision ?? null, operationStatus: operation?.status ?? null,
          ...(compositionBinding ? { compositionBinding } : {}) },
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/input')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async input(@Param('taskId') taskId: string, @Req() req: OperatorRequest, @Body() body: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const requestId = typeof body.requestId === 'string' ? body.requestId : '';
      const task = await this.tasks.control(actor, taskId, requestId, body, 'input');
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator input received',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/messages')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async messages(@Param('taskId') taskId: string, @Req() req: OperatorRequest, @Body() body: { input: Record<string, unknown>; ownerAck?: unknown; invalidation?: unknown }) {
    const actor = actorFrom(req);
    try {
      const input = body.input || body as unknown as Record<string, unknown>;
      const requestId = typeof input.requestId === 'string' ? input.requestId : '';
      const task = await this.tasks.control(actor, taskId, requestId, input, 'message', body.ownerAck, body.invalidation);
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator message sent',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/recover')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async recover(@Param('taskId') taskId: string, @Req() req: OperatorRequest, @Body() body: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const result = await this.tasks.recover(actor, taskId, body,
        opId => this.boundary.reconcile(actor, taskId, opId),
        commandId => this.boundary.owner.receipt(taskId, commandId, { traceId: actor.traceId }));
      const data = await this.project(actor, result.task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator task recovered',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/proposal')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async proposal(@Param('taskId') taskId: string, @Req() req: OperatorRequest, @Body() body: { input: Record<string, unknown>; ownerAck?: unknown; invalidation?: unknown }) {
    const actor = actorFrom(req);
    try {
      const input = body.input || body as unknown as Record<string, unknown>;
      const requestId = typeof input.requestId === 'string' ? input.requestId : '';
      const task = await this.tasks.control(actor, taskId, requestId, input, 'proposal', body.ownerAck, body.invalidation);
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator proposal revised',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/confirm')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async confirm(
    @Param('taskId') taskId: string,
    @Req() req: OperatorRequest,
    @Body() body: { input: Record<string, unknown>; ownerAck?: unknown },
  ) {
    const actor = actorFrom(req);
    try {
      const input = body.input || body;
      const requestId = typeof input.requestId === 'string' ? input.requestId : '';
      const task = await this.tasks.control(actor, taskId, requestId, input, 'confirm', body.ownerAck);
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Operator task confirmed',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('tasks/:taskId/cancel')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  async cancel(
    @Param('taskId') taskId: string,
    @Req() req: OperatorRequest,
    @Body() body: { input: Record<string, unknown>; ownerAck?: unknown; invalidation?: unknown },
  ) {
    const actor = actorFrom(req);
    try {
      const input = body.input || body;
      const requestId = typeof input.requestId === 'string' ? input.requestId : '';
      const task = await this.tasks.control(actor, taskId, requestId, input, 'cancel', body.ownerAck, body.invalidation);
      const data = await this.project(actor, task);
      return {
        success: true,
        code: HttpStatus.OK,
        message: task.status === 'UNKNOWN' ? 'Yêu cầu dừng đã ghi nhận; kết quả thao tác đang được đối soát.'
          : task.status === 'CANCELLED' ? 'Đã hủy tác vụ Operator.' : 'Yêu cầu dừng đã được ghi nhận. Hãy kiểm tra kết quả thao tác.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }
}
