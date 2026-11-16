import { randomUUID } from 'node:crypto';
import {
  createServiceAuthHeaders,
  fetchBounded,
  internalHeaders,
  selectServiceAuthKey,
} from '@lms/nestjs-common';
import {
  agentOwnedRoadmapReadQueryV1Schema,
  agentRoadmapDetailQueryV1Schema,
  agentRoadmapReadDetailRowV1Schema,
  agentReadPageV1Schema,
  agentRoadmapReadSummaryV1Schema,
  ownerAdmissionSchema,
  ownerCommandAckSchema,
  ownerConfirmRequestSchema,
  ownerControlAckSchema,
  ownerInvalidateRequestSchema,
  ownerDispatchResolutionSchema,
  ownerGrantAckSchema,
  ownerPreparedProposalSchema,
  ownerPrepareRequestSchema,
  ownerExecuteV2RequestSchema,
  ownerReadbackResultSchema,
  ownerReceiptResultSchema,
  ownerResolveContextResultSchema,
  ownerResolveContextRequestSchema,
  ownerWriterPermitAckSchema,
  ownerWriterPermitActivationRequestSchema,
  ownerWriterPermitRenewRequestSchema,
  ownerWriterPermitRevokeRequestSchema,
  personalRoadmapCloneProposalViewSchema,
  type AgentOwnedRoadmapReadQueryV1,
  type AgentRoadmapDetailQueryV1,
  type AgentRoadmapReadDetailRowV1,
  type AgentReadPageV1,
  type AgentRoadmapReadSummaryV1,
  type OwnerAdmission,
  type OwnerAdmissionRequest,
  type OwnerCommandAck,
  type OwnerConfirmRequest,
  type OwnerDispatchResolution,
  type OwnerDispatchResolutionRequest,
  type OwnerExecuteV2Request,
  type OwnerGrantAck,
  type OwnerInvalidateRequest,
  type OwnerPreparedProposal,
  type OwnerPrepareRequest,
  type OwnerReadbackResult,
  type OwnerReceiptResult,
  type OwnerResolveContextRequest,
  type OwnerResolveContextResult,
  type OwnerWriterPermitActivationRequest,
  type OwnerWriterPermitAck,
  type OwnerWriterPermitRenewRequest,
  type OwnerWriterPermitRevokeRequest,
} from '@lms/types';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { z } from 'zod';
import { logAgentDependencyReadFailure } from '../dependency-diagnostic.js';
import { isAiQualificationRuntime } from '../../process-role.js';
import { parseQualificationManifest } from '../../qualification/qualification-runtime.js';

const OWNER_TIMEOUT_MS = 8_000;
const CONTEXT_TIMEOUT_MS = 3_000;
const OWNER_RESPONSE_BYTES = 512 * 1024;
const cloneProposalCancellationSchema = z.object({
  status: z.enum(['ABSENT', 'CANCELLED', 'EXPIRED', 'CONFIRMED']),
  proposalId: z.string().uuid().optional(),
}).strict();

const roadmapSummarySchema = z.object({
  id: z.string().uuid(), title: z.string().min(1).max(200), status: z.enum(['ACTIVE', 'ARCHIVED']),
  revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), itemCount: z.number().int().min(0).max(100_000),
  updatedAt: z.string().datetime({ offset: true }),
}).strict();
const roadmapDetailSchema = z.object({
  id: z.string().uuid(), title: z.string().min(1).max(200), status: z.enum(['ACTIVE', 'ARCHIVED']),
  revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  groups: z.array(z.object({ title: z.string().min(1).max(200), order: z.number().int().nonnegative() }).strict()).max(500),
  items: z.array(z.object({
    itemId: z.string().regex(/^[a-z0-9][a-z0-9._-]{1,119}$/u), title: z.string().min(1).max(200),
    summary: z.string().max(4_000), groupTitle: z.string().min(1).max(200), order: z.number().int().nonnegative(),
    prerequisites: z.array(z.object({ itemId: z.string().regex(/^[a-z0-9][a-z0-9._-]{1,119}$/u), title: z.string().min(1).max(200) }).strict()).max(500),
  }).strict()).max(2_000),
}).strict();
export const agentOwnedRoadmapDetailEntryV1Schema = agentRoadmapReadDetailRowV1Schema;
export type AgentOwnedRoadmapDetailEntryV1 = AgentRoadmapReadDetailRowV1;

export class RemoteOwnerError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
    this.name = 'RemoteOwnerError';
  }
}

type Trace = { traceId: string };

function serviceKey(scope: string, purpose: string) {
  const key = selectServiceAuthKey(process.env.SERVICE_CLIENT_AUTH_KEYS, 'ai-service', 'learning-service', scope, purpose);
  if (!key) throw new RemoteOwnerError('UNAVAILABLE', 503);
  return key;
}

function errorCode(status: number, value: unknown): string {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const data = (value as Record<string, unknown>).data;
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      const reason = (data as Record<string, unknown>).reason;
      if (typeof reason === 'string' && /^[A-Z_]{2,40}$/u.test(reason)) return reason;
    }
  }
  return status === 404 ? 'NOT_FOUND' : status === 409 ? 'STALE_TASK' : 'UNAVAILABLE';
}

export class RemoteOwnerClient {
  private readonly baseUrl = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/u, '');

  private async request<T>(input: {
    method: 'GET' | 'POST'; path: string; requestId: string; purpose: string; scope: string;
    body?: unknown; traceId: string; signal?: AbortSignal; timeoutMs?: number; intentProof?: string;
  }, parse: (value: unknown) => T): Promise<T> {
    if (isAiQualificationRuntime() && input.method === 'POST') {
      const runtime = process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON;
      let actorId: string | undefined;
      let prepareTaskId: string | undefined;
      let ownerApplyTaskId: string | undefined;
      try {
        const parsed = parseQualificationManifest(runtime ?? '');
        actorId = parsed.actorId;
        const boundTaskId = deriveAgentTaskId(parsed.actorId, parsed.requestIds.operator);
        const draftIntegration = parsed.draftOnlyIntegration === true && parsed.mode === 'CHECK'
          && process.env.AI_QUALIFICATION_MODE === 'CHECK' && process.env.NEXEDU_OPERATOR_ALLOW_APPLY === 'false';
        if ((process.env.AI_QUALIFICATION_MODE === 'LIVE' && parsed.mode === 'LIVE' || draftIntegration)
          && parsed.scope === 'OPERATOR_ONLY' && parsed.operatorDialogue && parsed.admissions?.operator?.kind === 'GOAL_TO_SKILLS'
          && parsed.resources?.taskId === boundTaskId) {
          if (process.env.NEXEDU_OPERATOR_ALLOW_APPLY === 'false' || parsed.ownerApply === true
            && process.env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true') prepareTaskId = parsed.resources?.taskId;
          if (parsed.ownerApply === true && process.env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true') ownerApplyTaskId = parsed.resources?.taskId;
        }
      } catch { /* Qualification writes fail closed if the run scope is malformed. */ }
      const actorBody = z.object({ actorId: z.literal(actorId ?? '') });
      const contextSchema = input.path === '/internal/agent-owner/contexts/resolve' ? ownerResolveContextRequestSchema
        : input.path === '/internal/agent-owner/roadmaps/query' ? actorBody.extend({ query: agentOwnedRoadmapReadQueryV1Schema.optional() }).strict()
          : input.path === '/internal/agent-owner/roadmaps/detail' ? actorBody.extend({ roadmapId: z.string().uuid(), query: agentRoadmapDetailQueryV1Schema.optional() }).strict()
            : /^\/internal\/agent-owner\/roadmap-proposals\/[0-9a-f-]{36}\/read$/u.test(input.path)
              && z.string().uuid().safeParse(input.path.split('/')[4]).success ? actorBody.strict() : undefined;
      const context = contextSchema?.safeParse(input.body);
      const readContext = Boolean(actorId) && input.purpose === 'agent-owner:context' && input.scope === 'agent-owner:context'
        && z.string().uuid().safeParse(input.requestId).success && context?.success && context.data.actorId === actorId;
      const prepared = ownerPrepareRequestSchema.safeParse(input.body);
      const prepareDraft = Boolean(prepareTaskId) && input.purpose === 'agent-owner:prepare' && input.scope === 'agent-owner:prepare'
        && input.requestId === prepareTaskId && input.path === `/internal/agent-owner/tasks/${prepareTaskId}/prepare` && prepared.success
        && prepared.data.taskId === prepareTaskId && prepared.data.recipe.mode === 'SKILLS';
      const confirmed = ownerConfirmRequestSchema.safeParse(input.body);
      const confirmOwner = Boolean(ownerApplyTaskId) && input.purpose === 'agent-owner:confirm' && input.scope === 'agent-owner:confirm'
        && confirmed.success && confirmed.data.taskId === ownerApplyTaskId && confirmed.data.requestId === input.requestId
        && input.path === `/internal/agent-owner/tasks/${ownerApplyTaskId}/confirm`;
      const execute = ownerExecuteV2RequestSchema.safeParse(input.body);
      const executeOwner = Boolean(ownerApplyTaskId) && input.purpose === 'agent-owner:execute' && input.scope === 'agent-owner:execute'
        && execute.success && execute.data.taskId === ownerApplyTaskId && execute.data.commandId === input.requestId
        && input.path === `/internal/agent-owner/tasks/${ownerApplyTaskId}/execute`;
      const writerRoute = (['activate', 'renew', 'revoke'] as const).find(action =>
        input.path === `/internal/agent-owner/tasks/${ownerApplyTaskId}/writer/${action}`);
      const writerSchema = writerRoute === 'activate' ? ownerWriterPermitActivationRequestSchema
        : writerRoute === 'renew' ? ownerWriterPermitRenewRequestSchema
          : writerRoute === 'revoke' ? ownerWriterPermitRevokeRequestSchema : undefined;
      const writer = writerSchema?.safeParse(input.body);
      const writerOwner = Boolean(ownerApplyTaskId && writerRoute) && input.purpose === 'agent-owner:execute' && input.scope === 'agent-owner:execute'
        && writer?.success === true && writer.data.taskId === ownerApplyTaskId && writer.data.requestId === input.requestId;
      if (!readContext && !prepareDraft && !confirmOwner && !executeOwner && !writerOwner) throw new RemoteOwnerError('OUTSIDE_SCOPE', 403);
    }
    const operation = input.purpose === 'agent-owner:readback' ? 'OWNER_READBACK'
      : input.purpose === 'agent-owner:receipt' ? 'OWNER_RECEIPT' : 'OWNER_READ';
    const logReadFailure = (phase: 'FETCH' | 'RESPONSE' | 'PARSE' | 'SCHEMA', options: { httpStatus?: number; error?: unknown } = {}) => {
      if (input.method === 'GET') logAgentDependencyReadFailure({ owner: 'LEARNING', operation, phase,
        requestId: input.requestId, traceId: input.traceId, ...options });
    };
    const key = serviceKey(input.scope, input.purpose);
    const deadlineAt = Date.now() + (input.timeoutMs ?? OWNER_TIMEOUT_MS);
    const headers = {
      ...createServiceAuthHeaders(key, { method: input.method, path: input.path, body: input.body,
        requestId: input.requestId, purpose: input.purpose }),
      ...internalHeaders('ai-service', input.traceId),
      'content-type': 'application/json', 'x-trace-id': input.traceId,
      ...(input.intentProof ? { 'x-service-intent': input.intentProof } : {}),
    };
    let response: Response;
    try {
      response = await fetchBounded(`${this.baseUrl}${input.path}`, {
        method: input.method, headers, ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }), signal: input.signal,
      }, { deadlineAt, maxRequestBytes: 65_536, maxResponseBytes: OWNER_RESPONSE_BYTES });
    } catch (error) {
      logReadFailure('FETCH', { error });
      throw new RemoteOwnerError('UNAVAILABLE', 503);
    }
    let envelope: unknown;
    try { envelope = await response.json(); } catch (error) {
      logReadFailure('PARSE', { httpStatus: response.status, error });
      throw new RemoteOwnerError('UNAVAILABLE', response.status || 503);
    }
    if (!response.ok || !isOwnerEnvelope(envelope, response.status)) {
      logReadFailure('RESPONSE', { httpStatus: response.status });
      throw new RemoteOwnerError(errorCode(response.status, envelope), response.status || 503);
    }
    try { return parse(envelope.data); } catch (error) {
      logReadFailure('SCHEMA', { httpStatus: response.status, error });
      throw new RemoteOwnerError('INTEGRITY_FAILURE', 503);
    }
  }

  admit(input: OwnerAdmissionRequest, trace: Trace, userIntentProof: string) {
    const path = '/internal/agent-owner/tasks/admit';
    return this.request({ method: 'POST', path, requestId: input.requestId, purpose: 'agent-owner:admit', scope: 'agent-owner:admit',
      body: input, traceId: trace.traceId, intentProof: userIntentProof }, value => ownerAdmissionSchema.parse(value));
  }

  prepare(input: OwnerPrepareRequest, trace: Trace) {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/prepare`;
    return this.request({ method: 'POST', path, requestId: input.taskId, purpose: 'agent-owner:prepare', scope: 'agent-owner:prepare',
      body: input, traceId: trace.traceId }, value => ownerPreparedProposalSchema.parse(value));
  }

  confirm(input: OwnerConfirmRequest, trace: Trace, userIntentProof: string) {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/confirm`;
    return this.request({ method: 'POST', path, requestId: input.requestId, purpose: 'agent-owner:confirm', scope: 'agent-owner:confirm',
      body: input, traceId: trace.traceId, intentProof: userIntentProof }, value => ownerGrantAckSchema.parse(value));
  }

  execute(input: OwnerExecuteV2Request, trace: Trace) {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/execute`;
    return this.request({ method: 'POST', path, requestId: input.commandId, purpose: 'agent-owner:execute', scope: 'agent-owner:execute',
      body: input, traceId: trace.traceId }, value => ownerCommandAckSchema.parse(value));
  }

  resolveDispatch(input: OwnerDispatchResolutionRequest, trace: Trace): Promise<OwnerDispatchResolution> {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/commands/${encodeURIComponent(input.commandId)}/resolve-dispatch`;
    return this.request({ method: 'POST', path, requestId: input.commandId, purpose: 'agent-owner:execute', scope: 'agent-owner:execute',
      body: input, traceId: trace.traceId }, value => ownerDispatchResolutionSchema.parse(value));
  }

  activateWriter(input: OwnerWriterPermitActivationRequest, trace: Trace): Promise<OwnerWriterPermitAck> {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/writer/activate`;
    return this.request({ method: 'POST', path, requestId: input.requestId, purpose: 'agent-owner:execute', scope: 'agent-owner:execute',
      body: input, traceId: trace.traceId }, value => ownerWriterPermitAckSchema.parse(value));
  }

  renewWriter(input: OwnerWriterPermitRenewRequest, trace: Trace): Promise<OwnerWriterPermitAck> {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/writer/renew`;
    return this.request({ method: 'POST', path, requestId: input.requestId, purpose: 'agent-owner:execute', scope: 'agent-owner:execute',
      body: input, traceId: trace.traceId }, value => ownerWriterPermitAckSchema.parse(value));
  }

  revokeWriter(input: OwnerWriterPermitRevokeRequest, trace: Trace): Promise<OwnerWriterPermitAck> {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/writer/revoke`;
    return this.request({ method: 'POST', path, requestId: input.requestId, purpose: 'agent-owner:execute', scope: 'agent-owner:execute',
      body: input, traceId: trace.traceId }, value => ownerWriterPermitAckSchema.parse(value));
  }

  receipt(taskId: string, commandId: string, trace: Trace) {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(taskId)}/commands/${encodeURIComponent(commandId)}`;
    return this.request({ method: 'GET', path, requestId: taskId, purpose: 'agent-owner:receipt', scope: 'agent-owner:receipt',
      traceId: trace.traceId }, value => ownerReceiptResultSchema.parse(value));
  }

  readback(task: Trace, taskId: string, commandId: string) {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(taskId)}/commands/${encodeURIComponent(commandId)}/readback`;
    return this.request({ method: 'GET', path, requestId: taskId, purpose: 'agent-owner:readback', scope: 'agent-owner:readback',
      traceId: task.traceId }, value => ownerReadbackResultSchema.parse(value));
  }

  cancelCompositionChild(actorId: string, taskId: string, parentTurnId: string, conversationId: string, requestId: string, trace: Trace) {
    return this.request({ method: 'POST', path: `/internal/agent-owner/tasks/${encodeURIComponent(taskId)}/companion-cancel`,
      requestId, purpose: 'agent-owner:invalidate', scope: 'agent-owner:invalidate',
      body: { actorId, parentTurnId, conversationId, requestId }, traceId: trace.traceId }, value => {
      const result = z.object({ ownerAck: ownerControlAckSchema, invalidation: ownerInvalidateRequestSchema }).strict().parse(value);
      if (result.ownerAck.taskId !== taskId || result.invalidation.taskId !== taskId || result.ownerAck.requestId !== requestId
        || result.invalidation.requestId !== requestId || result.ownerAck.action !== 'CANCEL' || result.invalidation.action !== 'CANCEL') throw new RemoteOwnerError('INTEGRITY_FAILURE', 503);
      return result;
    });
  }

  invalidate(input: OwnerInvalidateRequest, trace: Trace, userIntentProof: string) {
    const path = `/internal/agent-owner/tasks/${encodeURIComponent(input.taskId)}/invalidate`;
    return this.request({ method: 'POST', path, requestId: input.requestId, purpose: 'agent-owner:invalidate', scope: 'agent-owner:invalidate',
      body: input, traceId: trace.traceId, intentProof: userIntentProof }, value => ownerControlAckSchema.parse(value));
  }

  resolveContext(input: OwnerResolveContextRequest, trace: Trace, signal?: AbortSignal) {
    const path = '/internal/agent-owner/contexts/resolve';
    return this.request({ method: 'POST', path, requestId: randomUUID(), purpose: 'agent-owner:context', scope: 'agent-owner:context',
      body: input, traceId: trace.traceId, signal, timeoutMs: CONTEXT_TIMEOUT_MS }, value => ownerResolveContextResultSchema.parse(value));
  }

  queryUserRoadmaps(actorId: string, trace: Trace, signal?: AbortSignal, query?: AgentOwnedRoadmapReadQueryV1) {
    const path = '/internal/agent-owner/roadmaps/query';
    const body = { actorId, ...(query ? { query: agentOwnedRoadmapReadQueryV1Schema.parse(query) } : {}) };
    return this.request({
      method: 'POST', path, requestId: randomUUID(), purpose: 'agent-owner:context', scope: 'agent-owner:context',
      body, traceId: trace.traceId, signal, timeoutMs: CONTEXT_TIMEOUT_MS,
    }, (value) => query
      ? agentReadPageV1Schema(agentRoadmapReadSummaryV1Schema).parse(value) as AgentReadPageV1<AgentRoadmapReadSummaryV1>
      : z.object({ roadmaps: z.array(roadmapSummarySchema) }).strict().parse(value));
  }

  getUserRoadmapDetail(actorId: string, roadmapId: string, trace: Trace, signal?: AbortSignal, query?: AgentRoadmapDetailQueryV1) {
    const path = '/internal/agent-owner/roadmaps/detail';
    const body = { actorId, roadmapId, ...(query ? { query: agentRoadmapDetailQueryV1Schema.parse(query) } : {}) };
    return this.request({
      method: 'POST', path, requestId: randomUUID(), purpose: 'agent-owner:context', scope: 'agent-owner:context',
      body, traceId: trace.traceId, signal, timeoutMs: CONTEXT_TIMEOUT_MS,
    }, (value) => query
      ? agentReadPageV1Schema(agentOwnedRoadmapDetailEntryV1Schema).parse(value)
      : roadmapDetailSchema.parse(value));
  }

  getUserRoadmapReadPage(actorId: string, roadmapId: string, trace: Trace, query: AgentRoadmapDetailQueryV1, signal?: AbortSignal)
    : Promise<AgentReadPageV1<AgentRoadmapReadDetailRowV1>> {
    return this.getUserRoadmapDetail(actorId, roadmapId, trace, signal, query) as Promise<AgentReadPageV1<AgentRoadmapReadDetailRowV1>>;
  }

  findCloneProposalForTurn(actorId: string, turnId: string, trace: Trace, signal?: AbortSignal) {
    const path = `/internal/agent-owner/roadmap-proposals/${encodeURIComponent(z.string().uuid().parse(turnId))}/read`;
    const body = { actorId: z.string().min(1).max(120).parse(actorId) };
    return this.request({ method: 'POST', path, requestId: randomUUID(), purpose: 'agent-owner:context', scope: 'agent-owner:context',
      body, traceId: trace.traceId, signal, timeoutMs: CONTEXT_TIMEOUT_MS },
    value => personalRoadmapCloneProposalViewSchema.nullable().parse(value));
  }

  cancelCloneProposalForTurn(actorId: string, turnId: string, requestId: string, trace: Trace) {
    const path = `/internal/agent-owner/roadmap-proposals/${encodeURIComponent(turnId)}/cancel`;
    const body = { actorId, requestId };
    return this.request({ method: 'POST', path, requestId, purpose: 'agent-owner:clone-cancel', scope: 'agent-owner:clone-cancel',
      body, traceId: trace.traceId }, value => cloneProposalCancellationSchema.parse(value));
  }
}

function isOwnerEnvelope(value: unknown, status: number): value is { success: true; code: number; data: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (value as Record<string, unknown>).success === true && (value as Record<string, unknown>).code === status
    && Object.prototype.hasOwnProperty.call(value, 'data');
}
