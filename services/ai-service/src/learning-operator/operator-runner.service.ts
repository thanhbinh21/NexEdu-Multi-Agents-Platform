import { agentActorAllowed } from '../agent-core/policies/actor-policy.js';
import { randomUUID } from 'node:crypto';
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { operatorDecisionSchema, type OperatorDecision, type OperatorTaskMessage, type ProviderDecisionResult } from '@lms/types';
import { AI_POLICY } from '../agent-core/policies/ai-policy.js';
import type { LearningOperatorTask } from '../generated/prisma/index.js';
import { serviceBodyHash } from '@lms/nestjs-common';
import { operatorGreetingLanguage, OperatorProviderError, compactOperatorCheckpoint } from '../agent-core/tools/operator-provider-protocol.js';
import { deriveOperatorCapabilityRequestId } from './providers/ai-decision.provider.js';
import { OperatorTaskService, appendOperatorTaskMessage, maskOperatorGoal, operatorJson, operatorError, lockOperatorTask, assertOperatorLease, type OperatorLease, type TaskActor } from './operator-task.service.js';
import { stableOwnerCommandId, stableOwnerOperationId, type OperatorTools, type OperatorToolContext, type PendingOwnerPrepare } from './operator-tools.js';
import { OwnerDispatchNotStartedError, type RemoteOperatorWriteBoundary } from './remote-operator-write.boundary.js';
import type { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';

export interface DecisionProvider {
  decide(input: { actorId?: string; reviewedGoal: string; checkpoint: unknown; toolSchemas: Record<string, unknown>[]; sourceRefs: string[];
    policyVersion: string; requestId: string; taskId: string; taskRevision: number; profileVersion: string; termsVersion: string },
    signal?: AbortSignal): Promise<ProviderDecisionResult>;
  getUsageProjection?(requestId: string): Promise<{ attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
    generateDispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; dispatchCertainty?: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }>;
}
interface Checkpoint {
  context: OperatorToolContext;
  observations: { name: string; args?: Record<string, unknown>; observation: unknown }[];
  conversation?: { question: string; answer: string }[];
  lastAction?: string;
  repeated?: number;
  question?: string;
  consumedMessageId?: string;
  currentProposal?: { title?: string; skillRoadmapIds?: string[] };
  pendingOwnerPrepare?: PendingOwnerPrepare;
  pendingAiRequestId?: string;
  workflowSelectionAttempted?: boolean;
  providerRetries?: number;
  projectId?: string;
  activeModel?: string;
  lastFailoverChain?: string[];
}
// Provider retries belong to the central request journal; this worker never creates a second request after an unknown result.
const retryableProviderFailure = (_error: unknown) => false;
function waitFor(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(operatorError('STALE_TASK'));
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = () => { signal.removeEventListener('abort', abort); resolve(); };
    const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(operatorError('STALE_TASK')); };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}
const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
function safeToolArgs(args: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(args).map(([key, value]) => [key,
    typeof value === 'string' ? maskOperatorGoal(value).slice(0, 200)
      : Array.isArray(value) ? value.map(item => typeof item === 'string' ? maskOperatorGoal(item).slice(0, 200) : item) : value]));
}

export class OperatorRunnerService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private cleanupTimer?: ReturnType<typeof setInterval>;
  private ticking = false;
  private stopping = false;
  private readonly aborts = new Map<string, AbortController>();
  private providerCooldownUntil = 0;
  constructor(readonly tasks: OperatorTaskService, readonly tools: OperatorTools, readonly provider: DecisionProvider,
    readonly boundary: RemoteOperatorWriteBoundary, readonly owner: RemoteOwnerClient,
    readonly assertActive: (actor: TaskActor) => Promise<void>) {}

  onModuleInit() {
    void this.tasks.cleanupExpired().catch(() => {
      console.warn('[AgentOperator] cleanup failed', { code: 'CLEANUP_FAILED' });
    });
    this.cleanupTimer = setInterval(() => {
      void this.tasks.cleanupExpired().catch(() => {
        console.warn('[AgentOperator] cleanup failed', { code: 'CLEANUP_FAILED' });
      });
    }, 900_000);
    this.cleanupTimer.unref();
    if (this.tasks.policy.enabled) {
      this.timer = setInterval(() => {
        void this.tick().catch(() => {
          console.warn('[AgentOperator] worker tick failed', { code: 'WORKER_TICK_FAILED' });
        });
      }, 1000);
      this.timer.unref();
    }
  }
  onModuleDestroy() { this.stopping = true; clearInterval(this.timer); clearInterval(this.cleanupTimer); for (const abort of this.aborts.values()) abort.abort(); }
  abort(taskId: string) { this.aborts.get(taskId)?.abort(); }

  async tick() {
    if (this.ticking || this.stopping) return;
    this.ticking = true;
    try {
      const active = new Set<Promise<void>>();
      while (!this.stopping) {
        while (!this.stopping && active.size < this.tasks.policy.maxSlots) {
          const lease = await this.tasks.claim();
          if (!lease) break;
          const running = this.run(lease).finally(() => active.delete(running));
          active.add(running);
        }
        if (!active.size) break;
        await Promise.race(active);
      }
      await Promise.all(active);
    } finally { this.ticking = false; }
  }

  private async waitForProviderCooldown(signal: AbortSignal, remainingMs: number) {
    const delay = this.providerCooldownUntil - Date.now();
    if (delay <= 0) return;
    if (delay >= remainingMs) throw operatorError('PROVIDER_RATE_LIMITED', 429);
    await waitFor(delay, signal);
  }

  private actor(lease: OperatorLease): TaskActor { return { userId: lease.ownerId, userRole: 'learner', traceId: '' }; }
  private async capabilityRequestId(task: LearningOperatorTask, checkpoint: Checkpoint) {
    if (checkpoint.pendingAiRequestId) return checkpoint.pendingAiRequestId;
    const attempts = await this.tasks.prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id } });
    return deriveOperatorCapabilityRequestId(task.id, Math.max(task.decisionCount + 1, attempts + 1));
  }
  private async release(lease: OperatorLease, status: string, outcome?: unknown) {
    return this.tasks.updateLease(lease, { status, taskRevision: { increment: 1 }, ...(outcome ? { outcome: operatorJson(outcome) } : {}) }, true);
  }

  private async run(lease: OperatorLease) {
    const controller = new AbortController(); this.aborts.set(lease.taskId, controller);
    const actor = this.actor(lease);
    let pendingOwnerPrepareInFlight = false;
    const heartbeat = setInterval(() => void this.tasks.updateLease(lease, {}).then(
      () => this.boundary.renewWriter(actor, lease).catch(() => controller.abort('OWNER_WRITER_RENEWAL_FAILED')),
      () => controller.abort('TASK_LEASE_RENEWAL_FAILED'),
    ), 5000);
    try {
      let task = await this.tasks.get(actor, lease.taskId);
      // Restart resolves durable proof before any new model or source action.
      if (task.currentOperationId) {
        const op = await this.tasks.prisma.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } });
        if (op?.status === 'COMMITTED' || op?.receiptKey) { await this.finishReadback(actor, task, lease); return; }
        if (task.status === 'VERIFYING' && op?.status === 'DRAFT') {
          await this.release(lease, 'WAITING_CONFIRMATION'); return;
        }
        if (task.status === 'VERIFYING' && op?.status === 'CONFIRMED') {
          await this.tasks.updateLease(lease, { status: 'APPLY_QUEUED' }); task = await this.tasks.get(actor, task.id);
        }
        if (task.status === 'VERIFYING' && (!op || ['UNKNOWN', 'APPLYING'].includes(op.status))) {
          await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return;
        }
      }
      await this.assertActive(actor);
      if (!this.tasks.policy.enabled || !agentActorAllowed(this.tasks.policy, actor.userId)
        || task.policyVersion !== this.tasks.policy.version || task.manifestVersion !== this.tasks.policy.manifestVersion
        || task.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
      const evaluation = this.tasks.policy.evaluationProfile;
      if (evaluation && !evaluation.allowedActors.includes(actor.userId)) throw operatorError('CONSENT_STALE');
      const activeMode = evaluation?.mode ?? 'OPERATOR';
      if (task.executionMode !== activeMode || (task.executionMode !== 'OPERATOR'
        && (task.evalBatchId !== evaluation?.batchId || task.evalBatchStartDay?.getTime() !== evaluation?.batchStartDay.getTime()
          || evaluation?.profileVersion !== task.profileVersion))) throw operatorError('CONSENT_STALE');
      if (task.status === 'APPLY_QUEUED') {
        if (!task.currentOperationId) throw operatorError('INTEGRITY_FAILURE');
        await this.boundary.execute(actor, task.id, task.currentOperationId, lease);
        await this.finishReadback(actor, task, lease); return;
      }
      if (task.kind === 'ARCHIVE_CREATED_PLAN') { await this.prepareArchive(actor, task, lease); return; }
      if ((task.payload as Record<string, unknown> | null)?.append) { await this.prepareAppend(actor, task, lease); return; }
      const checkpoint: Checkpoint = task.checkpoint as unknown as Checkpoint ?? {
        context: { actorId: actor.userId, taskId: task.id, traceId: actor.traceId, ownerControlEpoch: 1, nextProposalRevision: 1,
          observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} }, observations: [],
      };
      const taskControls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
        ? task.controls as Record<string, unknown> : {};
      const proposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
      checkpoint.context = { ...checkpoint.context, actorId: actor.userId, taskId: task.id, traceId: actor.traceId,
        ownerControlEpoch: Number(taskControls.ownerControlEpoch), nextProposalRevision: proposalRevision };
      if (checkpoint.pendingOwnerPrepare) {
        pendingOwnerPrepareInFlight = true;
        let observation: import('@lms/types').OperatorObservation;
        try {
          this.assertProviderConsent(task);
          observation = await this.tools.reconcilePendingPrepare(checkpoint.context, checkpoint.pendingOwnerPrepare);
        }
        catch { await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return; }
        if (observation.status !== 'data' || !observation.candidateId) {
          await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return;
        }
        checkpoint.observations.push({ name: 'preview_skills', args: safeToolArgs(checkpoint.pendingOwnerPrepare.args), observation });
        await this.present(actor, task, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] });
        pendingOwnerPrepareInFlight = false;
        return;
      }
      const payload = (task.payload ?? {}) as Record<string, unknown>;
      const storedMessages = Array.isArray(payload.messages) ? payload.messages.filter((row): row is OperatorTaskMessage =>
        typeof row === 'object' && row !== null && !Array.isArray(row) && typeof (row as OperatorTaskMessage).id === 'string'
          && ['user', 'assistant'].includes((row as OperatorTaskMessage).role) && typeof (row as OperatorTaskMessage).text === 'string') : [];
      const latestMessage = storedMessages.filter(message => message.role === 'user').at(-1);
      const newMessage = latestMessage && latestMessage.id !== checkpoint.consumedMessageId ? latestMessage : undefined;
      const answers = (payload.answers as Record<string, unknown>[] | undefined) ?? [];
      const emptyStoredList = (value: unknown) => value === undefined || Array.isArray(value) && value.length === 0;
      const freshInitialTask = task.kind === 'GOAL_TO_SKILLS' && task.executionMode === 'OPERATOR'
        && task.decisionCount === 0 && task.toolCount === 0 && !task.currentOperationId && task.checkpoint === null
        && emptyStoredList(payload.messages) && emptyStoredList(payload.answers)
        && Array.isArray(checkpoint.observations) && checkpoint.observations.length === 0;
      const greetingLanguage = freshInitialTask && typeof payload.goal === 'string' ? operatorGreetingLanguage(payload.goal) : undefined;
      if (greetingLanguage) {
        this.assertProviderConsent(task);
        const text = greetingLanguage === 'vi'
          ? 'NexEdu có thể giúp bạn tìm các Skill công nghệ công khai, xem phạm vi và chuẩn bị bản xem trước lộ trình. Bạn muốn bắt đầu với công nghệ hoặc mục tiêu nào?'
          : 'NexEdu can help you find public technology Skills, review their scope, and prepare a roadmap preview. What technology or goal would you like to start with?';
        const nextPayload = appendOperatorTaskMessage(payload, { id: randomUUID(), role: 'assistant', text, createdAt: new Date().toISOString() });
        await this.tasks.updateLease(lease, { payload: operatorJson(nextPayload), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true);
        return;
      }
      const correction = answers.at(-1);
      if (correction && ('title' in correction || 'skillRoadmapIds' in correction)) {
        await this.prepareRevision(actor, task, lease, checkpoint, correction); return;
      }
      const answer = newMessage?.text ?? answers.at(-1)?.answer;
      if (checkpoint.question && typeof answer === 'string') {
        checkpoint.conversation = [...(checkpoint.conversation ?? []), { question: checkpoint.question.slice(0, 500), answer: maskOperatorGoal(answer).slice(0, 4000) }].slice(-3);
        checkpoint.question = undefined;
        if (newMessage) checkpoint.consumedMessageId = newMessage.id;
        await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
      } else if (newMessage) {
        checkpoint.consumedMessageId = newMessage.id;
        await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
      }
      if (task.executionMode !== 'OPERATOR') { await this.runEvaluationBaseline(actor, task, lease, checkpoint, controller.signal); return; }
      while (!controller.signal.aborted) {
        task = await this.tasks.get(actor, task.id); assertOperatorLease(task, lease);
        let elapsed = task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0;
        if (task.decisionCount >= this.tasks.policy.maxCalls || task.toolCount >= this.tasks.policy.maxTools
          || task.activeUsedMs + elapsed >= this.tasks.policy.maxActiveMs) { await this.release(lease, 'PARTIAL', { reason: 'QUOTA_EXCEEDED' }); return; }
        await this.waitForProviderCooldown(controller.signal, this.tasks.policy.maxActiveMs - task.activeUsedMs - elapsed);
        task = await this.tasks.get(actor, task.id); assertOperatorLease(task, lease);
        elapsed = task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0;
        if (task.decisionCount >= this.tasks.policy.maxCalls || task.toolCount >= this.tasks.policy.maxTools
          || task.activeUsedMs + elapsed >= this.tasks.policy.maxActiveMs) { throw operatorError('PROVIDER_RATE_LIMITED', 429); }
        await this.assertActive(actor);
        this.assertProviderConsent(task);
        const requestWasPending = Boolean(checkpoint.pendingAiRequestId);
        const requestId = await this.capabilityRequestId(task, checkpoint);
        if (!checkpoint.pendingAiRequestId) {
          checkpoint.pendingAiRequestId = requestId;
          await this.tasks.updateLease(lease, { decisionCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) });
        }
        let decision: OperatorDecision;
        let result: ProviderDecisionResult | undefined;
        let attemptSettled = false;
        let providerCallStarted = false;
        try {
          await this.tasks.recordCapabilityRequest(lease, requestId, 'PENDING');
          const currentPayload = task.payload as Record<string, unknown> | null;
          if (!currentPayload) throw operatorError('EXPIRED');
          const remainingMs = this.tasks.policy.maxActiveMs - task.activeUsedMs - elapsed;
          const messages = storedMessages.slice(-16).map(message => ({ role: message.role, text: maskOperatorGoal(message.text) }));
          const conversation = (checkpoint.conversation ?? []).map(turn => ({
            question: maskOperatorGoal(turn.question), answer: maskOperatorGoal(turn.answer),
          })).filter(turn => !messages.some(message => message.role === 'assistant' && message.text === turn.question)
            || !messages.some(message => message.role === 'user' && message.text === turn.answer));
          const skills: Array<{ roadmapId: string; title: string; scopeRead: boolean; facts?: Record<string, unknown>;
            fingerprint?: string; sourceRefs: string[] }> = [];
          for (const skill of Object.values(checkpoint.context.observedSkills)) {
            const ref = skill.catalogRef;
            if (ref?.kind !== 'ROADMAP' || skills.some(row => row.roadmapId === ref.id)) continue;
            const title = typeof skill.label === 'string' ? maskOperatorGoal(skill.label).trim().slice(0, 120) : '';
            if (!title) continue;
            const read = [...checkpoint.observations].reverse().find(row => row.name === 'read_skill'
              && record(row.args) && row.args.roadmapId === ref.id && record(row.observation) && row.observation.status === 'data');
            const data = record(read?.observation) && record(read.observation.data) ? read.observation.data : undefined;
            const fingerprint = checkpoint.context.observedSkillSnapshots?.[ref.id];
            skills.push({ roadmapId: ref.id, title, scopeRead: checkpoint.context.readSkills.includes(ref.id),
              ...(data ? { facts: data } : {}), ...(fingerprint ? { fingerprint } : {}),
              sourceRefs: [`ROADMAP:${ref.id}`] });
            if (skills.length === 8) break;
          }
          const currentProposal = checkpoint.currentProposal ? { ...checkpoint.currentProposal,
            ...(typeof checkpoint.currentProposal.title === 'string' ? { title: maskOperatorGoal(checkpoint.currentProposal.title) } : {}) } : undefined;
          providerCallStarted = true;
          result = await this.provider.decide({ actorId: actor.userId, reviewedGoal: maskOperatorGoal(String(currentPayload.goal)),
            checkpoint: { observations: checkpoint.observations.slice(-2).map(row => ({ ...row,
              ...(record(row.args) ? { args: safeToolArgs(row.args) } : {}) })), ...(conversation.length ? { conversation } : {}),
              messages, ...(skills.length ? { skills } : {}),
              currentProposal, projectId: checkpoint.projectId },
            toolSchemas: [{ name: 'search_skills' }, { name: 'read_skill' }, { name: 'read_item' }, { name: 'preview_skills' }],
            sourceRefs: checkpoint.context.observedRefs, policyVersion: task.policyVersion, requestId, taskId: task.id,
            taskRevision: task.taskRevision, profileVersion: task.profileVersion,
            termsVersion: this.tasks.policy.provider?.termsVersion ?? AI_POLICY.operator.provider.termsVersion },
            AbortSignal.any([controller.signal, AbortSignal.timeout(Math.max(1, Math.min(AI_POLICY.geminiFunctionTimeoutMs, remainingMs)))]));
          let projection: Awaited<ReturnType<NonNullable<DecisionProvider['getUsageProjection']>>> | undefined;
          try { projection = await this.provider.getUsageProjection?.(requestId); } catch { /* Central journal is authoritative; task totals are a projection only. */ }
          await this.tasks.recordCapabilityRequest(lease, requestId, 'SETTLED', projection);
          const parsed = operatorDecisionSchema.safeParse(result.decision);
          if (!parsed.success) throw new OperatorProviderError('INVALID_DECISION', result.usage);
          decision = parsed.data;
          delete checkpoint.pendingAiRequestId;
          if (result.projectId) checkpoint.projectId = result.projectId;
          if (result.model) checkpoint.activeModel = result.model;
          if (result.failoverChain) checkpoint.lastFailoverChain = result.failoverChain;
        } catch (error) {
          let projection: Awaited<ReturnType<NonNullable<DecisionProvider['getUsageProjection']>>> | undefined;
          try { projection = await this.provider.getUsageProjection?.(requestId); } catch { /* Missing proof stays uncertain. */ }
          const definitelyNotSent = (projection?.dispatchCertainty ?? projection?.generateDispatchState) === 'NOT_SENT'
            || error instanceof OperatorProviderError && error.notDispatched
            || (!projection && !requestWasPending && !providerCallStarted);
          await this.tasks.recordCapabilityRequest(lease, requestId, definitelyNotSent ? 'FAILED' : 'UNKNOWN', projection).catch(() => undefined);
          if (error instanceof OperatorProviderError) console.warn('[AgentOperator] decision failed', { taskId: task.id, code: error.code });
          if (controller.signal.aborted || !retryableProviderFailure(error) || (checkpoint.providerRetries ?? 0) >= 2) throw error;
          const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
          await this.assertActive(actor);
          this.assertProviderConsent(current);
          if (!this.tasks.policy.enabled || !agentActorAllowed(this.tasks.policy, actor.userId)
            || current.policyVersion !== this.tasks.policy.version || current.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
          const currentElapsed = current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0;
          const remainingMs = this.tasks.policy.maxActiveMs - current.activeUsedMs - currentElapsed;
          const delay = (error as OperatorProviderError).retryAfterMs
            ?? Math.min(2000, 250 * (2 ** (checkpoint.providerRetries ?? 0)));
          if ((error as OperatorProviderError).httpStatus === 429) {
            this.providerCooldownUntil = Math.max(this.providerCooldownUntil, Date.now() + delay);
            if (delay >= remainingMs) throw operatorError('PROVIDER_RATE_LIMITED', 429);
          } else if (delay >= remainingMs) throw error;
          checkpoint.providerRetries = (checkpoint.providerRetries ?? 0) + 1;
          checkpoint.observations.push({ name: 'provider', observation: { status: 'retryable',
            reason: (error as OperatorProviderError).retryHint === 'REPAIR_TOOL_CALL' ? 'INVALID_TOOL_CALL' : (error as OperatorProviderError).code } });
          await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
          if ((error as OperatorProviderError).httpStatus !== 429) await waitFor(delay, controller.signal);
          continue;
        }
        const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
        await this.assertActive(actor);
        this.assertProviderConsent(current);
        if (!this.tasks.policy.enabled || !agentActorAllowed(this.tasks.policy, actor.userId)
          || current.manifestVersion !== this.tasks.policy.manifestVersion || current.policyVersion !== this.tasks.policy.version
          || current.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
        const fingerprint = serviceBodyHash(decision);
        checkpoint.repeated = checkpoint.lastAction === fingerprint ? (checkpoint.repeated ?? 0) + 1 : 0;
        checkpoint.lastAction = fingerprint;
        if (checkpoint.repeated >= 2) { await this.release(lease, 'PARTIAL', { reason: 'NO_PROGRESS' }); return; }
        const previousTool = checkpoint.observations.at(-1);
        const duplicateUnavailableRead = (checkpoint.repeated ?? 0) > 0 && decision.kind === 'tool' && decision.name !== 'preview_skills'
          && previousTool?.name === decision.name && record(previousTool.observation)
          && ['unavailable', 'retryable'].includes(String(previousTool.observation.status))
          && serviceBodyHash(safeToolArgs(decision.args)) === serviceBodyHash(record(previousTool.args) ? safeToolArgs(previousTool.args) : {});
        if (duplicateUnavailableRead) { await this.release(lease, 'PARTIAL', { reason: 'SOURCE_UNAVAILABLE' }); return; }
        if (decision.kind === 'tool') {
          await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
          const observation = await this.tools.execute(checkpoint.context, decision, async pending => {
            await this.tasks.updateLease(lease, { checkpoint: operatorJson({ ...checkpoint, pendingOwnerPrepare: pending }) });
            checkpoint.pendingOwnerPrepare = pending;
            pendingOwnerPrepareInFlight = true;
          });
          checkpoint.observations.push({ name: decision.name, args: safeToolArgs(decision.args), observation });
          // Persist tool observations before another decision; a crash never refreshes counters.
          if (decision.name === 'preview_skills' && checkpoint.pendingOwnerPrepare) {
            if (observation.status !== 'data' || !observation.candidateId) {
              await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return;
            }
            await this.present(actor, current, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] });
            pendingOwnerPrepareInFlight = false;
            return;
          }
          await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
        } else if (decision.kind === 'ask') {
          checkpoint.question = maskOperatorGoal(decision.question);
          const nextPayload = appendOperatorTaskMessage(current.payload as Record<string, unknown>, {
            id: randomUUID(), role: 'assistant', text: checkpoint.question, createdAt: new Date().toISOString(),
          });
          await this.tasks.updateLease(lease, { payload: operatorJson(nextPayload), checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
        } else if (decision.kind === 'reply') {
          checkpoint.question = undefined;
          const nextPayload = appendOperatorTaskMessage(current.payload as Record<string, unknown>, {
            id: randomUUID(), role: 'assistant', text: maskOperatorGoal(decision.text), createdAt: new Date().toISOString(),
          });
          await this.tasks.updateLease(lease, { payload: operatorJson(nextPayload), checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
        } else if (decision.kind === 'stop') { await this.release(lease, 'PARTIAL', { reason: decision.reason }); return; }
        else { await this.present(actor, current, lease, checkpoint, decision); return; }
      }
    } catch (error) {
      // Cancel/takeover already owns the row; an old worker cannot publish an error or outcome.
      try {
        if (error instanceof OwnerDispatchNotStartedError) {
          if (error.reconciliationPending) await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' });
          else {
            await waitFor(1000, controller.signal);
            await this.release(lease, 'APPLY_QUEUED');
          }
        } else {
          const code = (error as { code?: string }).code;
          const reason = pendingOwnerPrepareInFlight ? 'UNKNOWN_OUTCOME' : error instanceof OperatorProviderError && !error.notDispatched
            && ['LOCAL_QUOTA_DENIED', 'UNAVAILABLE'].includes(error.code) ? 'UNKNOWN_OUTCOME' : code ?? 'UNAVAILABLE';
          await this.release(lease, 'PARTIAL', { reason });
        }
      } catch { /* Fenced worker. */ }
    } finally {
      clearInterval(heartbeat);
      await this.boundary.revokeWriter(actor, lease).catch(() => undefined);
      this.aborts.delete(lease.taskId);
    }
  }

  private async runEvaluationBaseline(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint, signal: AbortSignal) {
    const payload = task.payload as Record<string, unknown> | null;
    if (!payload || typeof payload.goal !== 'string') throw operatorError('EXPIRED');
    const goal = payload.goal;
    const answers = Array.isArray(payload.answers) ? payload.answers as Record<string, unknown>[] : [];
    const answer = answers.at(-1)?.answer;
    const alreadySearched = checkpoint.observations.some(row => row.name === 'search_skills');
    if (!alreadySearched) {
      const terms = [...new Set(goal.match(/[\p{L}\p{N}+#.-]{2,}/gu) ?? [])].slice(0, 6);
      for (const query of terms) {
        if (signal.aborted) throw operatorError('STALE_TASK');
        const observation = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'search_skills', args: { query, page: 1, limit: 8 } });
        if (observation.status === 'unavailable') throw operatorError('UNAVAILABLE', 503);
      }
    }
    let roadmapIds = [...new Set(Object.values(checkpoint.context.observedSkills)
      .flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []))].slice(0, 3);
    if (!roadmapIds.length && typeof answer === 'string') {
      await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'search_skills', args: { query: answer, page: 1, limit: 8 } });
      roadmapIds = [...new Set(Object.values(checkpoint.context.observedSkills)
        .flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []))].slice(0, 3);
    }
    if (!roadmapIds.length) {
      checkpoint.question = 'I could not find a matching published Skill. Add a Skill title from the current catalog to continue.';
      await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
    }
    for (const roadmapId of roadmapIds) {
      const previous = checkpoint.observations.filter(row => row.name === 'read_skill'
        && (row.observation as { sourceRefs?: string[] }).sourceRefs?.includes(`ROADMAP:${roadmapId}`)).at(-1)?.observation as { status: string; nextPage?: number } | undefined;
      if (previous?.status === 'data' && previous.nextPage === undefined) continue;
      let page: number | undefined = previous?.nextPage ?? 1;
      while (page !== undefined) {
        const result = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'read_skill', args: { roadmapId, page } });
        if (result.status !== 'data') throw operatorError('UNAVAILABLE', 503);
        page = result.nextPage;
      }
    }

    let selected: string[];
    if (task.executionMode === 'DETERMINISTIC') {
      selected = roadmapIds.filter(id => {
        const skill = checkpoint.context.observedSkills[`skill.${id}`];
        const label = normalize(skill?.label ?? '');
        return (goal.match(/[\p{L}\p{N}+#.-]{2,}/gu) ?? []).some(term => normalize(term) === label);
      });
      if (!selected.length && typeof answer === 'string') selected = roadmapIds.filter(id => {
        const skill = checkpoint.context.observedSkills[`skill.${id}`];
        return normalize(skill?.label ?? '') === normalize(answer);
      });
      if (selected.length !== 1) {
        const choices = roadmapIds.map(id => checkpoint.context.observedSkills[`skill.${id}`]?.label ?? id).join(', ');
        checkpoint.question = `Choose the Skill that best matches your goal: ${choices}`;
        await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true);
        return;
      }
    } else {
      if (checkpoint.workflowSelectionAttempted) {
        selected = typeof answer === 'string' ? roadmapIds.filter(id => normalize(checkpoint.context.observedSkills[`skill.${id}`]?.label ?? '') === normalize(answer)) : [];
        if (selected.length !== 1) { await this.release(lease, 'PARTIAL', { reason: 'WORKFLOW_SELECTION_INCOMPLETE' }); return; }
      } else {
      const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
      if (current.decisionCount >= this.tasks.policy.maxCalls || current.activeUsedMs + (current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0) >= this.tasks.policy.maxActiveMs) {
        throw operatorError('QUOTA_EXCEEDED', 429);
      }
      this.assertProviderConsent(current);
      await this.assertActive(actor);
      checkpoint.workflowSelectionAttempted = true;
      const requestWasPending = Boolean(checkpoint.pendingAiRequestId);
      const requestId = await this.capabilityRequestId(task, checkpoint);
      if (!checkpoint.pendingAiRequestId) {
        checkpoint.pendingAiRequestId = requestId;
        await this.tasks.updateLease(lease, { decisionCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) });
      }
      let decision: OperatorDecision;
      let providerCallStarted = false;
      try {
        await this.tasks.recordCapabilityRequest(lease, requestId, 'PENDING');
        providerCallStarted = true;
        const result = await this.provider.decide({ actorId: actor.userId, reviewedGoal: goal, checkpoint: { observations: checkpoint.observations,
          conversation: checkpoint.conversation ?? [] }, toolSchemas: [{ name: 'preview_skills', args: { roadmapIds: 'observed Skill IDs only' } }],
          sourceRefs: checkpoint.context.observedRefs, policyVersion: task.policyVersion, requestId, taskId: task.id,
          taskRevision: task.taskRevision, profileVersion: task.profileVersion,
          termsVersion: this.tasks.policy.provider?.termsVersion ?? AI_POLICY.operator.provider.termsVersion },
        AbortSignal.any([signal, AbortSignal.timeout(AI_POLICY.geminiFunctionTimeoutMs)]));
        let projection: Awaited<ReturnType<NonNullable<DecisionProvider['getUsageProjection']>>> | undefined;
        try { projection = await this.provider.getUsageProjection?.(requestId); } catch { /* Central journal is authoritative; task totals are a projection only. */ }
        await this.tasks.recordCapabilityRequest(lease, requestId, 'SETTLED', projection);
        decision = operatorDecisionSchema.parse(result.decision);
        delete checkpoint.pendingAiRequestId;
      } catch (error) {
        let projection: Awaited<ReturnType<NonNullable<DecisionProvider['getUsageProjection']>>> | undefined;
        try { projection = await this.provider.getUsageProjection?.(requestId); } catch { /* Missing proof stays uncertain. */ }
        const definitelyNotSent = (projection?.dispatchCertainty ?? projection?.generateDispatchState) === 'NOT_SENT'
          || error instanceof OperatorProviderError && error.notDispatched
          || (!projection && !requestWasPending && !providerCallStarted);
        await this.tasks.recordCapabilityRequest(lease, requestId, definitelyNotSent ? 'FAILED' : 'UNKNOWN', projection).catch(() => undefined);
        if (error instanceof OperatorProviderError) console.warn('[AgentOperator] evaluation decision failed', { taskId: task.id, code: error.code });
        throw error;
      }
      await this.assertActive(actor);
      if (decision.kind === 'ask') {
        checkpoint.question = decision.question;
        await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
      }
      if (decision.kind !== 'tool' || decision.name !== 'preview_skills'
        || decision.args.roadmapIds.some(id => !roadmapIds.includes(id))) throw operatorError('OUTSIDE_SCOPE');
      selected = decision.args.roadmapIds;
      }
    }
    const preview = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: selected } });
    if (!preview.candidateId) throw operatorError('OUTSIDE_SCOPE');
    await this.present(actor, await this.tasks.get(actor, task.id), lease, checkpoint,
      { kind: 'present', candidateId: preview.candidateId, reasonClaims: [] });
  }

  private async evaluationTool(lease: OperatorLease, checkpoint: Checkpoint, decision: Extract<OperatorDecision, { kind: 'tool' }>) {
    const task = await this.tasks.get(this.actor(lease), lease.taskId); assertOperatorLease(task, lease);
    if (task.toolCount >= this.tasks.policy.maxTools || task.activeUsedMs
      + (task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0) >= this.tasks.policy.maxActiveMs) throw operatorError('QUOTA_EXCEEDED', 429);
    await this.assertActive(this.actor(lease));
    await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
    let result: import('@lms/types').OperatorObservation;
    try {
      result = await this.tools.execute(checkpoint.context, decision, async pending => {
        await this.tasks.updateLease(lease, { checkpoint: operatorJson({ ...checkpoint, pendingOwnerPrepare: pending }) });
        checkpoint.pendingOwnerPrepare = pending;
      });
    } catch {
      if (checkpoint.pendingOwnerPrepare) throw operatorError('UNKNOWN_OUTCOME');
      throw operatorError('UNAVAILABLE');
    }
    checkpoint.observations.push({ name: decision.name, args: safeToolArgs(decision.args), observation: result });
    if (decision.name === 'preview_skills' && checkpoint.pendingOwnerPrepare && result.status !== 'data') throw operatorError('UNKNOWN_OUTCOME');
    await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
    return result;
  }

  private assertProviderConsent(task: LearningOperatorTask) {
    const provider = this.tasks.policy.provider;
    if (this.tasks.policy.providerEnabled && (!provider?.termsVersion || !provider.profileVersion
      || task.consentVersion !== provider.termsVersion || task.profileVersion !== provider.profileVersion)) throw operatorError('CONSENT_STALE');
  }

  private async present(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint,
    decision: Extract<OperatorDecision, { kind: 'present' }>, consumeProposalCorrections = false) {
    const prepared = checkpoint.context.candidates[decision.candidateId];
    if (!prepared || decision.reasonClaims.some(claim => [...claim.sourceRefs, ...(claim.locators ?? [])]
      .some(ref => !checkpoint.context.observedRefs.includes(ref)))) throw operatorError('OUTSIDE_SCOPE');
    delete checkpoint.pendingOwnerPrepare;
    const payload = task.payload as Record<string, unknown>;
    const correction = (Array.isArray(payload.answers) ? payload.answers : []).at(-1) as Record<string, unknown> | undefined;
    if (correction?.title && correction.title !== prepared.recipe.title
      || correction?.skillRoadmapIds && serviceBodyHash(correction.skillRoadmapIds) !== serviceBodyHash(prepared.recipe.skills.map(skill => skill.catalogRef?.id))) throw operatorError('STALE_PROPOSAL');
    if (task.executionMode === 'OPERATOR') checkpoint.question = 'Bạn muốn giữ phương án này hay góp ý để tôi điều chỉnh?';
    checkpoint.currentProposal = { title: prepared.recipe.title, skillRoadmapIds: prepared.recipe.skills.flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []) };
    await this.tasks.prisma.$transaction(async tx => {
      const current = await lockOperatorTask(tx, task.id); assertOperatorLease(current, lease);
      if (current.activeUsedMs + (current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0) >= this.tasks.policy.maxActiveMs) throw operatorError('QUOTA_EXCEEDED', 429);
      const op = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id, ownerId: actor.userId, proposalRevision: prepared.proposalRevision,
        kind: task.kind, payload: operatorJson(prepared.recipe), projection: operatorJson({ ...prepared.projection, reasonClaims: decision.reasonClaims }),
        recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
        documentHash: prepared.documentHash, initStateHash: prepared.initStateHash, commandId: prepared.commandId } });
      const currentPayload = (current.payload ?? {}) as Record<string, unknown>;
      const nextPayload = appendOperatorTaskMessage(currentPayload, { id: randomUUID(), role: 'assistant',
        text: 'Mình đã chuẩn bị bản xem trước. Bạn có thể xem nội dung, xác nhận tạo lộ trình hoặc nhắn điều chỉnh.', createdAt: new Date().toISOString() });
      if (consumeProposalCorrections) {
        const answers: unknown[] = Array.isArray(nextPayload.answers) ? nextPayload.answers : [];
        const remaining = answers.filter((answer: unknown) => typeof answer !== 'object' || answer === null || Array.isArray(answer)
          || !('title' in answer) && !('skillRoadmapIds' in answer));
        if (remaining.length) nextPayload.answers = remaining;
        else delete nextPayload.answers;
      }
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id, checkpoint: operatorJson(checkpoint), payload: operatorJson(nextPayload) } });
    });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }

  private async finishReadback(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease) {
    const operationId = task.currentOperationId!;
    const evidence = await this.boundary.reconcile(actor, task.id, operationId);
    await this.tasks.finishOwnerOperation(actor, task.id, operationId, lease, evidence);
  }

  private async prepareRevision(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint, correction: Record<string, unknown>) {
    const prior = await this.tasks.prisma.learningOperatorOperation.findFirst({ where: { taskId: task.id, ownerId: actor.userId, kind: 'GOAL_TO_SKILLS' }, orderBy: { proposalRevision: 'desc' } });
    const old = prior?.payload as { title?: string; skills?: { catalogRef?: { kind: string; id: string } }[] } | null;
    const ids = (correction.skillRoadmapIds ?? old?.skills?.flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : [])) as string[] | undefined;
    if (!ids?.length || ids.length > 3 || new Set(ids).size !== ids.length) throw operatorError('INVALID_INPUT', 400);
    checkpoint.context.nextProposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
    const prepared = await this.tools.prepareSkills(checkpoint.context, ids,
      typeof correction.title === 'string' ? correction.title : old?.title);
    const candidateId = randomUUID();
    checkpoint.context.candidates = { [candidateId]: prepared };
    checkpoint.context.observedRefs = [...new Set([...checkpoint.context.observedRefs,
      ...prepared.publicSources.roadmapIds.map(id => `ROADMAP:${id}`), ...prepared.publicSources.itemIds.map(id => `ITEM:${id}`)])];
    // Explicit learner edits use owner preparation, without claiming another model-selected tool path.
    await this.present(actor, task, lease, checkpoint, { kind: 'present', candidateId, reasonClaims: [] }, true);
  }

  private async prepareAppend(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease) {
    const payload = task.payload as Record<string, unknown>;
    const append = payload.append as { planId: string; expectedRevision: number; skillRoadmapId: string };
    const controls = task.controls as Record<string, unknown>;
    const controlEpoch = Number(controls.ownerControlEpoch);
    if (!Number.isSafeInteger(controlEpoch) || controlEpoch < 1) throw operatorError('INTEGRITY_FAILURE', 500);
    const proposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
    const recipe = { commandId: stableOwnerCommandId(task.id, proposalRevision), mode: 'ADD_SKILL' as const, ...append };
    const prepared = await this.owner.prepare({ taskId: task.id, operationId: stableOwnerOperationId(task.id, proposalRevision),
      proposalRevision, expectedControlEpoch: controlEpoch, recipe }, { traceId: actor.traceId });
    if (prepared.preview.kind !== 'ADD_SKILL' || prepared.preview.planId !== append.planId
      || prepared.preview.revision !== append.expectedRevision || prepared.preview.skillRoadmapId !== append.skillRoadmapId) {
      throw operatorError('INTEGRITY_FAILURE', 500);
    }
    const projection = { title: prepared.preview.title, status: 'ACTIVE', revision: prepared.preview.revision + 1, append: prepared.preview };
    await this.tasks.prisma.$transaction(async tx => {
      const row = await lockOperatorTask(tx, task.id); assertOperatorLease(row, lease);
      const op = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id, ownerId: actor.userId,
        proposalRevision, kind: task.kind, planId: append.planId, payload: operatorJson(recipe), projection: operatorJson(projection),
        commandId: prepared.commandId, recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash,
        sourceFingerprint: prepared.sourceFingerprint, documentHash: prepared.documentHash, initStateHash: prepared.initStateHash } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id } });
    });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }

  private async prepareArchive(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease) {
    const sourceId = (task.payload as Record<string, unknown>)?.sourceTaskId;
    const source = await this.tasks.get(actor, String(sourceId));
    const original = source.currentOperationId ? await this.tasks.prisma.learningOperatorOperation.findUnique({ where: { id: source.currentOperationId } }) : null;
    if (!original?.receiptKey || original.status !== 'COMMITTED' || original.kind !== 'GOAL_TO_SKILLS') throw operatorError('OUTSIDE_SCOPE');
    const receipt = await this.owner.receipt(source.id, original.commandId, { traceId: actor.traceId });
    if (receipt.status !== 'COMMITTED' || !receipt.ack) throw operatorError('UNKNOWN_OUTCOME');
    const controlValue = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
      ? (task.controls as Record<string, unknown>).ownerControlEpoch : undefined;
    const controlEpoch = Number(controlValue);
    if (!Number.isSafeInteger(controlEpoch) || controlEpoch < 1) throw operatorError('INTEGRITY_FAILURE', 500);
    const proposalRevision = 1;
    const recipe = { commandId: stableOwnerCommandId(task.id, proposalRevision), mode: 'ARCHIVE' as const,
      planId: receipt.ack.planId, expectedRevision: receipt.ack.revision };
    const prepared = await this.owner.prepare({ taskId: task.id, operationId: stableOwnerOperationId(task.id, proposalRevision),
      proposalRevision, expectedControlEpoch: controlEpoch, recipe }, { traceId: actor.traceId });
    if (prepared.preview.kind !== 'ARCHIVE') throw operatorError('INTEGRITY_FAILURE', 500);
    const projection = { planId: prepared.preview.planId, title: prepared.preview.title, revision: prepared.preview.revision,
      status: 'ARCHIVED', changesSinceCreate: prepared.preview.changesSinceCreate };
    await this.tasks.prisma.$transaction(async tx => {
      const row = await lockOperatorTask(tx, task.id); assertOperatorLease(row, lease);
      const op = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id, ownerId: actor.userId,
        proposalRevision, kind: task.kind, planId: prepared.preview.kind === 'ARCHIVE' ? prepared.preview.planId : null,
        payload: operatorJson(recipe), projection: operatorJson(projection), commandId: prepared.commandId,
        recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
        documentHash: prepared.documentHash, initStateHash: prepared.initStateHash } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id } });
    });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }
}
