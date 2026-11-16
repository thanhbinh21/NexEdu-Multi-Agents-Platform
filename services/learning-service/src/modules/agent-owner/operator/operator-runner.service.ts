import { operatorActorAllowed } from './operator-task.service.js';
import { randomUUID } from 'node:crypto';
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { logger } from '@lms/logger';
import { operatorDecisionSchema, type OperatorDecision, type OperatorTaskMessage, type ProviderDecisionResult } from '@lms/types';
import { AI_POLICY } from '../policies/ai-policy.js';
import type { LearningOperatorTask } from '../../../generated/prisma/index.js';
import { personalFingerprint } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { getPublicRoadmapCatalog } from '../../roadmap-knowledge/clients/course-roadmap-client.js';
import { operatorGreetingLanguage, OperatorProviderError } from './operator-provider.js';
import { OperatorTaskService, appendOperatorTaskMessage, maskOperatorGoal, operatorJson, operatorError, lockOperatorTask, assertOperatorLease, type OperatorLease, type TaskActor } from './operator-task.service.js';
import type { OperatorTools, OperatorToolContext } from './operator-tools.js';
import type { OperatorWriteBoundary } from './operator-write-boundary.js';

export interface DecisionProvider {
  decide(input: { reviewedGoal: string; checkpoint: unknown; toolSchemas: Record<string, unknown>[]; sourceRefs: string[]; policyVersion: string }, signal?: AbortSignal): Promise<ProviderDecisionResult>;
}
interface BudgetPort {
  reserveAttempt(lease: OperatorLease, requestId: string): Promise<{ id: string; shouldDispatch: boolean }>;
  settleAttempt(id: string, usage?: { inputTokens: number; outputTokens: number }, outcome?: 'NOT_DISPATCHED'): Promise<unknown>;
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
  workflowSelectionAttempted?: boolean;
  providerRetries?: number;
  projectId?: string;
  activeModel?: string;
  lastFailoverChain?: string[];
}
const retryableProviderFailure = (error: unknown) => {
  if (!(error instanceof OperatorProviderError)) return false;
  return ['PROVIDER_TIMEOUT', 'PROVIDER_NETWORK_ERROR', 'PROVIDER_RESPONSE_INVALID', 'INVALID_DECISION'].includes(error.code)
    || error.code === 'PROVIDER_HTTP_ERROR' && (error.httpStatus === 429 || (error.httpStatus ?? 0) >= 500
      || error.httpStatus === 400 && error.retryHint === 'REPAIR_TOOL_CALL');
};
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

export class OperatorRunnerService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private cleanupTimer?: ReturnType<typeof setInterval>;
  private ticking = false;
  private stopping = false;
  private readonly aborts = new Map<string, AbortController>();
  private providerCooldownUntil = 0;
  constructor(readonly tasks: OperatorTaskService, readonly tools: OperatorTools, readonly provider: DecisionProvider,
    readonly boundary: OperatorWriteBoundary, readonly assertActive: (actor: TaskActor) => Promise<void>, readonly budget?: BudgetPort) {}

  onModuleInit() {
    void this.tasks.cleanupExpired().catch((err) => {
      console.warn('[OperatorRunner] Startup cleanup error:', err);
    });
    this.cleanupTimer = setInterval(() => {
      void this.tasks.cleanupExpired().catch((err) => {
        console.warn('[OperatorRunner] Periodic cleanup error:', err);
      });
    }, 900_000);
    this.cleanupTimer.unref();
    if (this.tasks.policy.enabled) {
      this.timer = setInterval(() => {
        void this.tick().catch((err) => {
          console.warn('[OperatorRunner] Tick error:', err);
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
  private async release(lease: OperatorLease, status: string, outcome?: unknown) {
    return this.tasks.updateLease(lease, { status, taskRevision: { increment: 1 }, ...(outcome ? { outcome: operatorJson(outcome) } : {}) }, true);
  }

  private async run(lease: OperatorLease) {
    const controller = new AbortController(); this.aborts.set(lease.taskId, controller);
    const heartbeat = setInterval(() => { void this.tasks.updateLease(lease, {}).catch(() => controller.abort()); }, 5000);
    const actor = this.actor(lease);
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
      if (!this.tasks.policy.enabled || !operatorActorAllowed(this.tasks.policy, actor.userId)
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
      const checkpoint: Checkpoint = task.checkpoint as unknown as Checkpoint ?? {
        context: { actorId: actor.userId, observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} }, observations: [],
      };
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
        await this.tasks.updateLease(lease, { decisionCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) });
        const attempt = this.budget ? await this.budget.reserveAttempt(lease, randomUUID()) : null;
        if (attempt && !attempt.shouldDispatch) throw operatorError('UNKNOWN_OUTCOME');
        let decision: OperatorDecision;
        let result: ProviderDecisionResult | undefined;
        let attemptSettled = false;
        try {
          const currentPayload = task.payload as Record<string, unknown> | null;
          if (!currentPayload) throw operatorError('EXPIRED');
          const remainingMs = this.tasks.policy.maxActiveMs - task.activeUsedMs - elapsed;
          const messages = storedMessages.slice(-16).map(message => ({ role: message.role, text: maskOperatorGoal(message.text) }));
          const conversation = (checkpoint.conversation ?? []).map(turn => ({
            question: maskOperatorGoal(turn.question), answer: maskOperatorGoal(turn.answer),
          })).filter(turn => !messages.some(message => message.role === 'assistant' && message.text === turn.question)
            || !messages.some(message => message.role === 'user' && message.text === turn.answer));
          const skills: Array<{ roadmapId: string; title: string; scopeRead: boolean }> = [];
          for (const skill of Object.values(checkpoint.context.observedSkills)) {
            const ref = skill.catalogRef;
            if (ref?.kind !== 'ROADMAP' || skills.some(row => row.roadmapId === ref.id)) continue;
            const title = typeof skill.label === 'string' ? maskOperatorGoal(skill.label).trim().slice(0, 120) : '';
            if (!title) continue;
            skills.push({ roadmapId: ref.id, title, scopeRead: checkpoint.context.readSkills.includes(ref.id) });
            if (skills.length === 8) break;
          }
          const currentProposal = checkpoint.currentProposal ? { ...checkpoint.currentProposal,
            ...(typeof checkpoint.currentProposal.title === 'string' ? { title: maskOperatorGoal(checkpoint.currentProposal.title) } : {}) } : undefined;
          result = await this.provider.decide({ reviewedGoal: maskOperatorGoal(String(currentPayload.goal)),
            checkpoint: { observations: checkpoint.observations.slice(-2), ...(conversation.length ? { conversation } : {}),
              messages, ...(skills.length ? { skills } : {}),
              currentProposal, projectId: checkpoint.projectId },
            toolSchemas: [{ name: 'search_skills' }, { name: 'read_skill' }, { name: 'read_item' }, { name: 'preview_skills' }],
            sourceRefs: checkpoint.context.observedRefs, policyVersion: task.policyVersion },
            AbortSignal.any([controller.signal, AbortSignal.timeout(Math.max(1, Math.min(AI_POLICY.geminiFunctionTimeoutMs, remainingMs)))]));
          const parsed = operatorDecisionSchema.safeParse(result.decision);
          if (!parsed.success) throw new OperatorProviderError('INVALID_DECISION', result.usage);
          decision = parsed.data;
          if (result.projectId) checkpoint.projectId = result.projectId;
          if (result.model) checkpoint.activeModel = result.model;
          if (result.failoverChain) checkpoint.lastFailoverChain = result.failoverChain;
          if (attempt) {
            const settlement = await this.budget!.settleAttempt(attempt.id, result.usage);
            attemptSettled = true;
            if (settlement !== 'SETTLED') throw operatorError('UNKNOWN_OUTCOME');
          }
        } catch (error) {
          if (error instanceof OperatorProviderError) logger.warn({ taskId: task.id, providerErrorCode: error.code,
            httpStatus: error.httpStatus, phase: error.phase, notDispatched: error.notDispatched }, 'Learning Operator provider attempt failed');
          if (attempt && !attemptSettled) {
            const notDispatched = error instanceof OperatorProviderError && error.notDispatched;
            const settlement = notDispatched
              ? await this.budget!.settleAttempt(attempt.id, { inputTokens: 0, outputTokens: 0 }, 'NOT_DISPATCHED')
              : await this.budget!.settleAttempt(attempt.id, (error as { usage?: { inputTokens: number; outputTokens: number } }).usage ?? result?.usage);
            attemptSettled = true;
            // UNKNOWN usage keeps its full reservation; an anomaly or unknown outcome must never dispatch again.
            if (settlement !== 'SETTLED') throw operatorError('UNKNOWN_OUTCOME');
          }
          if (controller.signal.aborted || !retryableProviderFailure(error) || (checkpoint.providerRetries ?? 0) >= 2) throw error;
          const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
          await this.assertActive(actor);
          this.assertProviderConsent(current);
          if (!this.tasks.policy.enabled || !operatorActorAllowed(this.tasks.policy, actor.userId)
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
        if (!this.tasks.policy.enabled || !operatorActorAllowed(this.tasks.policy, actor.userId)
          || current.manifestVersion !== this.tasks.policy.manifestVersion || current.policyVersion !== this.tasks.policy.version
          || current.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
        const fingerprint = personalFingerprint(decision);
        checkpoint.repeated = checkpoint.lastAction === fingerprint ? (checkpoint.repeated ?? 0) + 1 : 0;
        checkpoint.lastAction = fingerprint;
        if (checkpoint.repeated >= 2) { await this.release(lease, 'PARTIAL', { reason: 'NO_PROGRESS' }); return; }
        if (decision.kind === 'tool') {
          await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
          const observation = await this.tools.execute(checkpoint.context, decision);
          checkpoint.observations.push({ name: decision.name, args: decision.args, observation });
          // Persist tool observations before another decision; a crash never refreshes counters.
          await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
          if (current.executionMode === 'OPERATOR' && decision.name === 'preview_skills'
            && observation.status === 'data' && observation.candidateId && checkpoint.context.candidates[observation.candidateId]) {
            await this.present(actor, current, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] });
            return;
          }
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
      try { await this.release(lease, 'PARTIAL', { reason: (error as { code?: string }).code ?? 'UNAVAILABLE' }); } catch { /* Fenced worker. */ }
    } finally { clearInterval(heartbeat); this.aborts.delete(lease.taskId); }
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
      await this.tasks.updateLease(lease, { decisionCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) });
      const attempt = this.budget ? await this.budget.reserveAttempt(lease, randomUUID()) : null;
      if (attempt && !attempt.shouldDispatch) throw operatorError('UNKNOWN_OUTCOME');
      let decision: OperatorDecision;
      let attemptSettled = false;
      try {
        const result = await this.provider.decide({ reviewedGoal: goal, checkpoint: { observations: checkpoint.observations,
          conversation: checkpoint.conversation ?? [] }, toolSchemas: [{ name: 'preview_skills', args: { roadmapIds: 'observed Skill IDs only' } }],
          sourceRefs: checkpoint.context.observedRefs, policyVersion: task.policyVersion },
        AbortSignal.any([signal, AbortSignal.timeout(AI_POLICY.geminiFunctionTimeoutMs)]));
        if (attempt) {
          const settlement = await this.budget!.settleAttempt(attempt.id, result.usage);
          attemptSettled = true;
          if (settlement !== 'SETTLED') throw operatorError('UNKNOWN_OUTCOME');
        }
        decision = operatorDecisionSchema.parse(result.decision);
      } catch (error) {
        if (attempt && !attemptSettled) {
          const notDispatched = error instanceof OperatorProviderError && error.notDispatched;
          const settlement = notDispatched
            ? await this.budget!.settleAttempt(attempt.id, { inputTokens: 0, outputTokens: 0 }, 'NOT_DISPATCHED')
            : await this.budget!.settleAttempt(attempt.id, (error as { usage?: { inputTokens: number; outputTokens: number } }).usage);
          attemptSettled = true;
          if (settlement !== 'SETTLED') throw operatorError('UNKNOWN_OUTCOME');
        }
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
    const result = await this.tools.execute(checkpoint.context, decision);
    checkpoint.observations.push({ name: decision.name, args: decision.args, observation: result });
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
    const payload = task.payload as Record<string, unknown>;
    const correction = (Array.isArray(payload.answers) ? payload.answers : []).at(-1) as Record<string, unknown> | undefined;
    if (correction?.title && correction.title !== prepared.recipe.title
      || correction?.skillRoadmapIds && personalFingerprint(correction.skillRoadmapIds) !== personalFingerprint(prepared.recipe.skills.map(skill => skill.catalogRef?.id))) throw operatorError('STALE_PROPOSAL');
    if (task.executionMode === 'OPERATOR') checkpoint.question = 'Bạn muốn giữ phương án này hay góp ý để tôi điều chỉnh?';
    checkpoint.currentProposal = { title: prepared.recipe.title, skillRoadmapIds: prepared.recipe.skills.flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []) };
    await this.tasks.prisma.$transaction(async tx => {
      const current = await lockOperatorTask(tx, task.id); assertOperatorLease(current, lease);
      if (current.activeUsedMs + (current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0) >= this.tasks.policy.maxActiveMs) throw operatorError('QUOTA_EXCEEDED', 429);
      const revision = await tx.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
      const op = await tx.learningOperatorOperation.create({ data: { taskId: task.id, ownerId: actor.userId, proposalRevision: revision,
        kind: task.kind, payload: operatorJson(prepared.recipe), projection: operatorJson({ ...prepared.projection, reasonClaims: decision.reasonClaims }),
        recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
        documentHash: prepared.documentHash, initStateHash: prepared.initStateHash, commandId: prepared.recipe.commandId } });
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
    const result = await this.boundary.verify(actor, task.id, task.currentOperationId!);
    const complete = ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(result.kind);
    const payload = appendOperatorTaskMessage((task.payload ?? {}) as Record<string, unknown>, { id: randomUUID(), role: 'assistant',
      text: complete ? 'Lộ trình đã được lưu và xác minh trong My Roadmap.' : 'Tôi chưa thể xác minh an toàn kết quả lưu. Hãy kiểm tra trạng thái trước khi tiếp tục.',
      createdAt: new Date().toISOString() });
    await this.tasks.updateLease(lease, { status: complete ? 'COMPLETED' : 'PARTIAL', taskRevision: { increment: 1 },
      outcome: operatorJson(result), payload: operatorJson(payload) }, true);
  }

  private async prepareRevision(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint, correction: Record<string, unknown>) {
    const prior = await this.tasks.prisma.learningOperatorOperation.findFirst({ where: { taskId: task.id, ownerId: actor.userId, kind: 'GOAL_TO_SKILLS' }, orderBy: { proposalRevision: 'desc' } });
    const old = prior?.payload as { title?: string; skills?: { catalogRef?: { kind: string; id: string } }[] } | null;
    const ids = (correction.skillRoadmapIds ?? old?.skills?.flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : [])) as string[] | undefined;
    if (!ids?.length || ids.length > 3 || new Set(ids).size !== ids.length) throw operatorError('INVALID_INPUT', 400);
    const catalog = await getPublicRoadmapCatalog();
    const skills = ids.map(id => {
      const roadmap = catalog.dataset.roadmaps.find(row => row.id === id && row.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(row.status));
      if (!roadmap) throw operatorError('OUTSIDE_SCOPE');
      return { id: `skill.${personalFingerprint(id)}`, label: roadmap.title, priority: 'UNSPECIFIED' as const, catalogRef: { kind: 'ROADMAP' as const, id } };
    });
    const prepared = await this.boundary.owner.prepareSkillsCreate(actor.userId, { commandId: randomUUID(), skills,
      ...(typeof correction.title === 'string' ? { title: correction.title } : old?.title ? { title: old.title } : {}) });
    if (prepared.gaps.length) throw operatorError('OUTSIDE_SCOPE');
    const candidateId = randomUUID();
    checkpoint.context.candidates = { [candidateId]: prepared };
    checkpoint.context.observedRefs = [...new Set([...checkpoint.context.observedRefs,
      ...prepared.publicSources.roadmapIds.map(id => `ROADMAP:${id}`), ...prepared.publicSources.itemIds.map(id => `ITEM:${id}`)])];
    // Explicit learner edits use owner preparation, without claiming another model-selected tool path.
    await this.present(actor, task, lease, checkpoint, { kind: 'present', candidateId, reasonClaims: [] }, true);
  }

  private async prepareArchive(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease) {
    const sourceId = (task.payload as Record<string, unknown>)?.sourceTaskId;
    const source = await this.tasks.get(actor, String(sourceId));
    const original = source.currentOperationId ? await this.tasks.prisma.learningOperatorOperation.findUnique({ where: { id: source.currentOperationId } }) : null;
    if (!original?.planId || !original.receiptKey || original.status !== 'COMMITTED' || original.kind !== 'GOAL_TO_SKILLS') throw operatorError('OUTSIDE_SCOPE');
    if (!await this.boundary.owner.lookupPersonalReceipt(actor.userId, original.commandId, original.receiptKey)) throw operatorError('UNKNOWN_OUTCOME');
    const creationProof = original.proof as { title?: unknown; documentHash?: unknown; initStateHash?: unknown; progressRevision?: unknown } | null;
    if (!creationProof || typeof creationProof.title !== 'string' || typeof creationProof.documentHash !== 'string'
      || !/^[a-f0-9]{64}$/u.test(creationProof.documentHash) || typeof creationProof.initStateHash !== 'string'
      || !/^[a-f0-9]{64}$/u.test(creationProof.initStateHash) || typeof creationProof.progressRevision !== 'number'
      || !Number.isSafeInteger(creationProof.progressRevision) || creationProof.progressRevision < 0) throw operatorError('INTEGRITY_FAILURE');
    const current = await this.boundary.owner.readVerificationSnapshot(actor.userId, original.planId);
    if (current.status === 'ARCHIVED') { await this.release(lease, 'COMPLETED', { kind: 'APPLIED_THEN_CHANGED', reason: 'ALREADY_ARCHIVED', planId: current.planId }); return; }
    const recipe = { commandId: randomUUID(), expectedRevision: current.planRevision };
    const reviewedStateHash = personalFingerprint({ document: current.document, learningState: current.learningState, progressRevision: current.progressRevision });
    const projection = { planId: current.planId, title: current.title, revision: current.planRevision + 1, status: 'ARCHIVED', reviewedStateHash,
      changesSinceCreate: {
        documentChanged: personalFingerprint(current.document) !== creationProof.documentHash,
        localStateChanged: personalFingerprint(current.learningState) !== creationProof.initStateHash,
        learningProgressChanged: current.progressRevision !== creationProof.progressRevision,
        titleChanged: current.title !== creationProof.title,
      } };
    const effectiveHash = personalFingerprint({ planId: projection.planId, title: projection.title, revision: projection.revision,
      status: projection.status, reviewedStateHash: projection.reviewedStateHash });
    await this.tasks.prisma.$transaction(async tx => {
      const row = await lockOperatorTask(tx, task.id); assertOperatorLease(row, lease);
      const op = await tx.learningOperatorOperation.create({ data: { taskId: task.id, ownerId: actor.userId, proposalRevision: 1,
        kind: task.kind, planId: current.planId, payload: operatorJson(recipe), projection: operatorJson(projection), commandId: recipe.commandId,
        recipeHash: personalFingerprint(recipe), effectiveHash, sourceFingerprint: original.receiptKey!,
        documentHash: personalFingerprint(current.document), initStateHash: personalFingerprint(current.learningState) } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id } });
    });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }
}
