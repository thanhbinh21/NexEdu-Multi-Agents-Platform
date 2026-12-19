import { ForbiddenException, Inject, Injectable, Optional, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { cancelOperatorTaskInputSchema, confirmOperatorTaskInputSchema, createCompanionConversationRequestSchema,
  createCompanionTextTurnRequestSchema, companionContextRefSchema, startOperatorTaskInputSchema,
  saveAgentWorkspaceDraftInputSchema, deleteAgentWorkspaceDraftInputSchema, type CompanionContextRef } from '@lms/types';
import { z } from 'zod';

const policySchema = z.object({
  mode: z.literal('INFERENCE_ONLY'),
  runId: z.string().trim().min(1).max(120),
  actorId: z.string().trim().min(1).max(160),
  requestIds: z.array(z.string().uuid()).min(1),
  taskIds: z.array(z.string().uuid()).max(1),
  ownerApply: z.literal(true).optional(),
  draftCancelRequestId: z.string().uuid().optional(),
  operatorMessages: z.array(z.object({ requestId: z.string().uuid(), text: z.string().trim().min(1).max(4000) }).strict()).max(1).optional(),
  companion: z.object({ createRequestId: z.string().uuid(), turnRequestIds: z.array(z.string().uuid()).min(1),
    turnInputs: z.array(createCompanionTextTurnRequestSchema).min(1).max(2).optional(),
    contextRefs: z.array(companionContextRefSchema).max(6).optional() }).strict().optional(),
  operatorReplies: z.array(z.object({ requestId: z.string().uuid(), answer: z.string().trim().min(1).max(4000) }).strict()).max(3).optional(),
  operatorAdmission: startOperatorTaskInputSchema.refine(input => input.kind === 'GOAL_TO_SKILLS').optional(),
  routes: z.array(z.object({ method: z.enum(['GET', 'POST', 'DELETE']),
    path: z.string().max(500).refine((path) => path.startsWith('/api/') || path === '/internal/learning-companion/attachment-authorization'),
  }).strict()).min(1),
}).strict();

type QualificationPolicy = z.infer<typeof policySchema>;
const qualificationManifestSchema = z.object({
  version: z.literal(1),
  draftOnlyIntegration: z.literal(true).optional(),
  runId: z.string().uuid(),
  mode: z.enum(['CHECK', 'LIVE']),
  scope: z.enum(['OPERATOR_ONLY', 'COMPANION_ONLY']).optional(),
  ownerApply: z.literal(true).optional(),
  operatorDialogue: z.object({ replies: z.array(z.object({ requestId: z.string().uuid(), answer: z.string().trim().min(1).max(4000) }).strict()).max(3),
    changedGoal: z.object({ requestId: z.string().uuid(), text: z.string().trim().min(1).max(4000) }).strict().optional() }).strict().optional(),
  draftCancel: z.object({ requestId: z.string().uuid() }).strict().optional(),
  actorId: z.string().trim().min(1).max(160),
  requestIds: z.object({
    conversationCreate: z.string().uuid(),
    companion: z.array(z.string().uuid()).min(1),
    operator: z.string().uuid(),
  }).strict(),
  admissions: z.object({ operator: startOperatorTaskInputSchema.optional(), conversation: createCompanionConversationRequestSchema.optional(),
    companion: z.tuple([createCompanionTextTurnRequestSchema, createCompanionTextTurnRequestSchema]).optional() }).strict().optional(),
  resources: z.object({ taskId: z.string().uuid().optional() }).passthrough().optional(),
}).passthrough();
export const AGENT_QUALIFICATION_POLICY = Symbol('AGENT_QUALIFICATION_POLICY');
type QualificationRequest = {
  method: string;
  path?: string;
  originalUrl?: string;
  headers: Record<string, unknown>;
  user?: { userId?: string };
  body?: unknown;
  query?: Record<string, unknown>;
};

@Injectable()
export class CompanionQualificationBindings {
  private readonly conversations = new Map<string, Set<string>>();

  constructor(@Inject(AGENT_QUALIFICATION_POLICY) private readonly policy: QualificationPolicy | undefined) {}

  recordConversation(actorId: string, requestId: string, conversationId: string): void {
    if (!this.policy?.companion || actorId !== this.policy.actorId || requestId !== this.policy.companion.createRequestId
      || !z.string().uuid().safeParse(conversationId).success) return;
    if (!this.conversations.has(conversationId)) this.conversations.set(conversationId, new Set());
  }

  recordTurn(actorId: string, conversationId: string, requestId: string, turnId: string): void {
    const turns = this.conversations.get(conversationId);
    if (!this.policy?.companion || actorId !== this.policy.actorId || !turns
      || !this.policy.companion.turnRequestIds.includes(requestId) || !z.string().uuid().safeParse(turnId).success) return;
    turns.add(turnId);
  }

  hasConversation(actorId: string, conversationId: string): boolean {
    return actorId === this.policy?.actorId && this.conversations.has(conversationId);
  }

  hasTurn(actorId: string, conversationId: string, turnId: string): boolean {
    return this.hasConversation(actorId, conversationId) && Boolean(this.conversations.get(conversationId)?.has(turnId));
  }
}

export function parseAgentQualificationPolicy(raw = process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON): QualificationPolicy | undefined {
  if (raw === undefined) return undefined;
  try {
    return policySchema.parse(JSON.parse(raw));
  } catch {
    throw new Error('Invalid Agent qualification policy');
  }
}

export function deriveLearningQualificationPolicy(rawManifest: string): QualificationPolicy {
  try {
    const manifest = qualificationManifestSchema.parse(JSON.parse(rawManifest));
    const companionOnly = manifest.scope === 'COMPANION_ONLY';
    const operatorOnly = manifest.scope === 'OPERATOR_ONLY';
    const taskId = deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator);
    const taskIds = companionOnly ? [] : [taskId];
    if (manifest.draftOnlyIntegration && (manifest.mode !== 'CHECK' || !operatorOnly || manifest.ownerApply
      || !manifest.operatorDialogue || !manifest.draftCancel || manifest.resources?.taskId !== taskId
      || manifest.admissions?.operator?.kind !== 'GOAL_TO_SKILLS')) {
      throw new Error('Invalid Learning qualification manifest');
    }
    if (manifest.ownerApply && (manifest.mode !== 'LIVE' || manifest.scope !== 'OPERATOR_ONLY'
      || !manifest.operatorDialogue || manifest.resources?.taskId !== taskId)) throw new Error('Invalid Learning qualification manifest');
    if (manifest.draftCancel && (manifest.mode !== 'LIVE' && !manifest.draftOnlyIntegration || !operatorOnly || !manifest.operatorDialogue || manifest.ownerApply
      || manifest.resources?.taskId !== taskId)) throw new Error('Invalid Learning qualification manifest');
    if (companionOnly && (manifest.operatorDialogue || manifest.ownerApply || manifest.draftCancel
      || !manifest.admissions?.conversation || !manifest.admissions.companion || manifest.admissions.operator)) {
      throw new Error('Invalid Learning qualification manifest');
    }
    if (operatorOnly && manifest.admissions && (!manifest.admissions.operator || manifest.admissions.conversation || manifest.admissions.companion)) {
      throw new Error('Invalid Learning qualification manifest');
    }
    if (manifest.admissions?.companion?.some(input => input.contextRefs?.some((ref: CompanionContextRef) => ref.kind === 'MY_ROADMAP' || ref.kind === 'LESSON'))) {
      throw new Error('Invalid Learning qualification manifest');
    }
    if (manifest.admissions?.conversation && manifest.admissions.conversation.requestId !== manifest.requestIds.conversationCreate
      || manifest.admissions?.companion?.some((input, index) => input.requestId !== manifest.requestIds.companion[index])
      || manifest.admissions?.operator && manifest.admissions.operator.requestId !== manifest.requestIds.operator) {
      throw new Error('Invalid Learning qualification manifest');
    }
    return policySchema.parse({
      mode: 'INFERENCE_ONLY',
      runId: manifest.runId,
      actorId: manifest.actorId,
      requestIds: [...(operatorOnly ? [manifest.requestIds.operator]
        : companionOnly ? [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion]
          : [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion, manifest.requestIds.operator]),
        ...(manifest.operatorDialogue?.replies.map(reply => reply.requestId) ?? []),
        ...(manifest.operatorDialogue?.changedGoal ? [manifest.operatorDialogue.changedGoal.requestId] : []),
        ...(manifest.draftCancel ? [manifest.draftCancel.requestId] : [])],
      ...(manifest.operatorDialogue ? { operatorReplies: manifest.operatorDialogue.replies } : {}),
      ...(manifest.admissions?.operator ? { operatorAdmission: manifest.admissions.operator } : {}),
      ...(manifest.operatorDialogue?.changedGoal ? { operatorMessages: [manifest.operatorDialogue.changedGoal] } : {}),
      taskIds,
      ...(manifest.ownerApply ? { ownerApply: true as const } : {}),
      ...(manifest.draftCancel ? { draftCancelRequestId: manifest.draftCancel.requestId } : {}),
      ...(!operatorOnly ? {
        companion: { createRequestId: manifest.requestIds.conversationCreate, turnRequestIds: manifest.requestIds.companion,
          ...(manifest.admissions?.companion ? { turnInputs: manifest.admissions.companion,
            contextRefs: manifest.admissions.companion.flatMap(turn => turn.contextRefs ?? []) } : {}) } } : {}),
      routes: [
        ...(!operatorOnly && !companionOnly ? [
          { method: 'GET', path: '/api/learning-companion/capabilities' },
          { method: 'POST', path: '/api/learning-companion/conversations' },
          ...(['GET', 'POST', 'DELETE'] as const).map(method => ({ method, path: '/api/agent-workspace/drafts/companion' })) ] : []),
        ...(companionOnly ? [
          { method: 'GET', path: '/api/learning-companion/capabilities' },
          { method: 'POST', path: '/api/learning-companion/conversations' },
          { method: 'GET', path: '/api/learning-companion/conversations' },
          ...(['GET', 'POST', 'DELETE'] as const).map(method => ({ method, path: '/api/agent-workspace/drafts/companion' })) ] : []),
        ...(!companionOnly ? [
          { method: 'GET', path: '/api/learning-operator/capabilities' },
          { method: 'POST', path: '/api/learning-operator/tasks' },
          { method: 'GET', path: '/api/learning-operator/tasks' },
          ...(['GET', 'POST', 'DELETE'] as const).map(method => ({ method, path: '/api/agent-workspace/drafts/operator' })),
          { method: 'GET', path: `/api/learning-operator/tasks/${taskId}` },
          ...(manifest.operatorDialogue ? [{ method: 'POST', path: `/api/learning-operator/tasks/${taskId}/input` }] : []),
          ...(manifest.operatorDialogue?.changedGoal ? [{ method: 'POST', path: `/api/learning-operator/tasks/${taskId}/messages` }] : []),
          { method: 'POST', path: `/api/learning-operator/tasks/${taskId}/confirm` },
          ...((manifest.ownerApply || manifest.draftCancel) ? [{ method: 'POST', path: `/api/learning-operator/tasks/${taskId}/cancel` }] : []),
        ] : []),
      ],
    });
  } catch {
    throw new Error('Invalid Learning qualification manifest');
  }
}

export function resolveAgentQualificationPolicy(explicitRaw?: string, manifestRaw?: string): QualificationPolicy | undefined {
  if (manifestRaw === undefined) return parseAgentQualificationPolicy(explicitRaw);
  const derived = deriveLearningQualificationPolicy(manifestRaw);
  if (explicitRaw === undefined) return derived;
  const explicit = parseAgentQualificationPolicy(explicitRaw);
  const sort = <T extends string>(items: T[]) => [...items].sort();
  const comparable = (policy: QualificationPolicy) => JSON.stringify({
    ...policy,
    requestIds: sort(policy.requestIds),
    taskIds: sort(policy.taskIds),
    routes: policy.routes.map(({ method, path }) => `${method} ${path}`).sort(),
  });
  if (!explicit || comparable(explicit) !== comparable(derived)) {
    throw new Error('Conflicting Agent qualification policy and manifest');
  }
  return derived;
}

@Injectable()
export class AgentQualificationGuard implements CanActivate {
  constructor(
    @Inject(AGENT_QUALIFICATION_POLICY) private readonly policy: QualificationPolicy | undefined,
    @Optional() private readonly companionBindings?: CompanionQualificationBindings,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.policy) return true;
    const request = context.switchToHttp().getRequest<QualificationRequest>();
    const pathname = (request.path ?? new URL(request.originalUrl ?? '/', 'http://localhost').pathname).toLowerCase();
    const body = this.body(request.body);
    const actorCandidate = request.user?.userId ?? this.header(request.headers['x-user-id'])
      ?? (pathname === '/internal/learning-companion/attachment-authorization' ? body?.ownerId : undefined);
    const actorId = typeof actorCandidate === 'string' ? actorCandidate : undefined;
    const requestId = body?.requestId ?? this.body(body?.input)?.requestId ?? request.query?.requestId;
    const taskPath = pathname.match(/^\/api\/learning-operator\/tasks\/([0-9a-f-]{36})(?:\/|$)/iu);
    const taskId = taskPath?.[1] ?? (pathname === '/api/learning-operator/tasks' && actorId && typeof requestId === 'string'
      ? this.derivedTaskId(actorId, requestId) : undefined);
    const exactRoute = this.policy.routes.some((route) => route.method === request.method.toUpperCase() && route.path === pathname);
    const companionAllowed = this.companionAllowed(request.method.toUpperCase(), pathname, actorId, body, request.query);
    const confirmRoute = /\/confirm$/iu.test(pathname);
    const requestMatches = requestId === undefined && request.method.toUpperCase() === 'GET'
      || typeof requestId === 'string' && (this.policy.requestIds.includes(requestId) || this.policy.taskIds.includes(requestId));
    const taskScopedRoute = pathname === '/api/learning-operator/tasks'
      || pathname.startsWith('/api/learning-operator/tasks/');
    const activeTaskIndex = request.method.toUpperCase() === 'GET' && pathname === '/api/learning-operator/tasks'
      && request.query?.active === 'true' && Object.keys(request.query).every(key => ['active', 'cursor'].includes(key))
      && (request.query.cursor === undefined || typeof request.query.cursor === 'string' && request.query.cursor.length <= 256);
    const taskMatches = taskScopedRoute
      ? activeTaskIndex || Boolean(taskId && this.policy.taskIds.includes(taskId)) : true;
    const draftMode = pathname.match(/^\/api\/agent-workspace\/drafts\/(companion|operator)$/u)?.[1];
    const workspaceDraftAllowed = Boolean(draftMode && exactRoute && (
      request.method.toUpperCase() === 'GET' && Object.keys(request.query ?? {}).length === 0
      || request.method.toUpperCase() === 'POST' && (() => {
        const parsed = saveAgentWorkspaceDraftInputSchema.safeParse(body);
        return parsed.success && parsed.data.content.mode === draftMode.toUpperCase();
      })()
      || request.method.toUpperCase() === 'DELETE' && deleteAgentWorkspaceDraftInputSchema.safeParse(body).success
    ));
    const ownerMutationRoute = pathname.includes('/actions/roadmap');
    const ownerApplyConfirm = this.policy.ownerApply === true && request.method.toUpperCase() === 'POST'
      && pathname === `/api/learning-operator/tasks/${this.policy.taskIds[0]}/confirm`
      && confirmOperatorTaskInputSchema.safeParse(body).success && requestId === body?.requestId;
    const ownerApplyCancel = this.policy.ownerApply === true && request.method.toUpperCase() === 'POST'
      && pathname === `/api/learning-operator/tasks/${this.policy.taskIds[0]}/cancel`
      && cancelOperatorTaskInputSchema.safeParse(body).success && requestId === body?.requestId;
    const scopedTaskId = this.policy.taskIds[0];
    const draftOnlyCancel = Boolean(this.policy.draftCancelRequestId && scopedTaskId) && request.method.toUpperCase() === 'POST'
      && pathname === `/api/learning-operator/tasks/${scopedTaskId}/cancel`
      && cancelOperatorTaskInputSchema.safeParse(body).success && requestId === this.policy.draftCancelRequestId;
    const changedGoalMessage = this.policy.operatorMessages?.some(message => Boolean(scopedTaskId) && request.method.toUpperCase() === 'POST'
      && pathname === `/api/learning-operator/tasks/${scopedTaskId}/messages`
      && message.requestId === requestId && message.text === body?.text);
    const operatorAdmissionMatches = !this.policy.operatorAdmission
      || request.method.toUpperCase() !== 'POST' || pathname !== '/api/learning-operator/tasks'
      || (() => {
        const parsed = startOperatorTaskInputSchema.safeParse(body);
        return parsed.success && serviceBodyHash(parsed.data) === serviceBodyHash(this.policy.operatorAdmission);
      })();

    const requestRunId = this.header(request.headers['x-agent-qualification-run-id']);
    if (requestRunId !== undefined && requestRunId !== this.policy.runId
      || actorId !== this.policy.actorId || !(companionAllowed ?? exactRoute) || (companionAllowed === undefined && !requestMatches && !ownerApplyConfirm && !ownerApplyCancel && !draftOnlyCancel && !changedGoalMessage && !workspaceDraftAllowed) || !taskMatches
      || !operatorAdmissionMatches
      || confirmRoute && !ownerApplyConfirm || ownerMutationRoute
      || pathname.endsWith('/input') && this.policy.operatorReplies
        && !this.policy.operatorReplies.some(reply => reply.requestId === requestId && reply.answer === body?.answer)) {
      throw new ForbiddenException('Yêu cầu không nằm trong phạm vi phiên xử lý hiện tại.');
    }
    if (pathname.endsWith('/messages') && this.policy.operatorMessages && !changedGoalMessage) {
      throw new ForbiddenException('Yêu cầu không nằm trong phạm vi phiên xử lý hiện tại.');
    }
    return true;
  }

  recordConversation(actorId: string, requestId: string, conversationId: string): void {
    this.companionBindings?.recordConversation(actorId, requestId, conversationId);
  }

  recordTurn(actorId: string, conversationId: string, requestId: string, turnId: string): void {
    this.companionBindings?.recordTurn(actorId, conversationId, requestId, turnId);
  }

  private companionAllowed(method: string, pathname: string, actorId: string | undefined, body: Record<string, unknown> | undefined,
    query: Record<string, unknown> | undefined): boolean | undefined {
    if (!this.policy?.companion || !pathname.startsWith('/api/learning-companion/')) return undefined;
    if (pathname === '/api/learning-companion/capabilities') return undefined;
    if (method === 'GET' && pathname === '/api/learning-companion/conversations'
      && this.policy.routes.some(route => route.method === method && route.path === pathname)) return undefined;
    const createPath = pathname === '/api/learning-companion/conversations';
    if (method === 'POST' && createPath) return actorId === this.policy.actorId && body?.requestId === this.policy.companion.createRequestId;
    const conversation = pathname.match(/^\/api\/learning-companion\/conversations\/([0-9a-f-]{36})$/iu)?.[1];
    if (method === 'GET' && conversation) return Boolean(this.companionBindings?.hasConversation(actorId ?? '', conversation));
    const turnAdmission = pathname.match(/^\/api\/learning-companion\/conversations\/([0-9a-f-]{36})\/turns$/iu);
    if (method === 'GET' && turnAdmission) {
      return actorId === this.policy.actorId && Boolean(this.companionBindings?.hasConversation(actorId, turnAdmission[1]!))
        && typeof query?.requestId === 'string' && Object.keys(query).length === 1
        && this.policy.companion.turnRequestIds.includes(query.requestId);
    }
    if (method === 'POST' && turnAdmission) {
      const parsed = createCompanionTextTurnRequestSchema.safeParse(body);
      const expected = this.policy.companion.turnInputs?.find(input => input.requestId === body?.requestId);
      return actorId === this.policy.actorId && Boolean(this.companionBindings?.hasConversation(actorId, turnAdmission[1]!))
        && Boolean(parsed.success && (this.policy.companion.turnInputs
          ? expected && JSON.stringify(parsed.data) === JSON.stringify(expected)
          : this.policy.companion.turnRequestIds.includes(String(body?.requestId))));
    }
    const turnRead = pathname.match(/^\/api\/learning-companion\/conversations\/([0-9a-f-]{36})\/turns\/([0-9a-f-]{36})$/iu);
    if (method === 'GET' && turnRead) return Boolean(this.companionBindings?.hasTurn(actorId ?? '', turnRead[1]!, turnRead[2]!));
    return false;
  }

  private header(value: unknown): string | undefined {
    return Array.isArray(value) ? this.header(value[0]) : typeof value === 'string' ? value : undefined;
  }

  private body(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  }

  private derivedTaskId(actorId: string, requestId: string): string | undefined {
    try { return deriveAgentTaskId(actorId, requestId); } catch { return undefined; }
  }
}
