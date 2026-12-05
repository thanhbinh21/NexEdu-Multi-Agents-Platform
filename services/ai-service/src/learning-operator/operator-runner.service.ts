import { isAgentPolicyEnabled } from '../agent-core/policies/actor-policy.js';
import { randomUUID } from 'node:crypto';
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { operatorDecisionSchema, ownerComposedRoadmapInputV3Schema, startOperatorTaskInputSchema, ownerPrepareRequestSchema,
  type OwnerComposedRoadmapInputV3, type OwnerPrepareRequest, type OperatorDecision, type OperatorTaskMessage, type ProviderDecisionResult } from '@lms/types';
import { AI_POLICY } from '../agent-core/policies/ai-policy.js';
import { Prisma, type LearningOperatorTask } from '../generated/prisma/index.js';
import { serviceBodyHash } from '@lms/nestjs-common';
import { operatorGreetingLanguage, OperatorProviderError, compactOperatorCheckpoint } from '../agent-core/tools/operator-provider-protocol.js';
import { deriveOperatorCapabilityRequestId } from './providers/ai-decision.provider.js';
import { deriveFallbackCapabilityRequestId, inferenceFallbackV1Schema, type InferenceFallbackV1 } from '../infrastructure/llm/inference-fallback.js';
import { OperatorTaskService, appendOperatorTaskMessage, maskOperatorGoal, operatorJson, operatorError, lockOperatorTask, assertOperatorLease,
  operatorTaskBudget, parseOperatorEditIntentInput, projectOperatorCheckpointSkills, projectOperatorRequirements, type OperatorLease, type TaskActor } from './operator-task.service.js';
import { safeAgentErrorReason } from '../agent-core/agent-runtime.error.js';
import { stableOwnerCommandId, stableOwnerOperationId, type OperatorTools, type OperatorToolContext, type PendingOwnerPrepare, type RemotePreparedEdit } from './operator-tools.js';
import { OwnerDispatchNotStartedError, type RemoteOperatorWriteBoundary } from './remote-operator-write.boundary.js';
import { RemoteOwnerError, type RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import { canRunAiInlinePumps, isAiQualificationRuntime, resolveAiProcessRole } from '../config.js';
import type { QualificationCallBudget } from '../capabilities/qualification-call-budget.js';
import type { AiQualificationRuntimeConfig } from '../qualification/qualification-runtime.js';

export interface DecisionProvider {
  decide(input: { actorId?: string; reviewedGoal: string; checkpoint: unknown; toolSchemas: Record<string, unknown>[]; sourceRefs: string[];
    backupConsent?: { accepted: true; profileVersion: string; termsVersion: string };
    policyVersion: string; requestId: string; taskId: string; taskRevision: number; profileVersion: string; termsVersion: string;
    traceId?: string; deadlineAt?: string },
    signal?: AbortSignal): Promise<ProviderDecisionResult>;
  getUsageProjection?(requestId: string): Promise<{ attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
    generateDispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; dispatchCertainty?: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }>;
  getBackupConsentProfile?(): Promise<{ profileVersion: string; termsVersion: string; disclosure: string } | undefined>;
}
interface Checkpoint {
  inferenceFallback?: InferenceFallbackV1;
  context: OperatorToolContext;
  observations: { name: string; args?: Record<string, unknown>; observation: unknown }[];
  conversation?: { question: string; answer: string }[];
  lastAction?: string;
  repeated?: number;
  question?: string;
  consumedMessageId?: string;
  currentProposal?: { title?: string; skillRoadmapIds?: string[]; skillLabels?: string[]; proposalRevision?: number; excludedCanonicalItemIds?: string[];
    sourceFingerprints?: Record<string, string> };
  reviewedGoal?: string;
  pendingOwnerPrepare?: PendingOwnerPrepare;
  ownerReadSlotsReserved?: number;
  editToolReserved?: boolean;
  pendingAiRequestId?: string;
  workflowSelectionAttempted?: boolean;
  workflowClarificationUsed?: boolean;
  clarificationCount?: number;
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
const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/đ/gu, 'd').trim();

function recordClarification(checkpoint: Checkpoint, question: string): boolean {
  const count = checkpoint.clarificationCount ?? Math.max(checkpoint.conversation?.length ?? 0,
    checkpoint.workflowClarificationUsed === true ? 1 : 0);
  if (count >= 3 || checkpoint.conversation?.some(turn => normalize(turn.question) === normalize(question))) return false;
  checkpoint.clarificationCount = count + 1;
  checkpoint.question = question;
  return true;
}
const operatorSearchStopwords = new Set(`i want to learn study build create make small a an the for in on with from my app application website program programming coding code software technology tech hour hours week weeks month months day days during within over and or of about three each every contact email which skill prepare per can spend time web data general development developer hoc minh toi muon tim hieu lo trinh trong gio tuan thang ngay moi bat dau dau mot voi de cac cong nghe ky nang lap nhung chua ro nen chon hay du lieu`.split(' '));
export const operatorSearchTerms = (value: string) => [...new Set((value.match(/[\p{L}\p{N}+#.-]{2,}/gu) ?? [])
  .map(term => term.replace(/^[#+.-]+|[#+.-]+$/gu, ''))
  .filter(term => !!term && !operatorSearchStopwords.has(normalize(term))
    && !/^\d+(?:h|hr|hrs|hour|hours|w|wk|wks|week|weeks|d|day|days|mo|month|months)$/iu.test(term)))].slice(0, 6);
export function operatorSearchQueries(goal: string, answer: string | undefined, searched: readonly string[]): string[] {
  const query = (answer && operatorSearchTerms(answer).length ? answer : goal).trim().replace(/\s+/gu, ' ').slice(0, 200);
  return query.length >= 2 && !searched.includes(query) ? [query] : [];
}
export function orderedOperatorSearchIds(searchResults: readonly (readonly string[])[], prioritizeLatest: boolean): string[] {
  const orderedResults = prioritizeLatest ? [...searchResults].reverse() : searchResults;
  return [...new Set(orderedResults.flat())];
}
export function explicitOperatorRenameTitle(feedback: string, skillLabels?: readonly string[]): string | undefined {
  const command = /^(?:(?:hãy|vui lòng|please)\s+)?(?:(?:chỉ\s+)?đổi\s+(?:tên|tiêu đề)(?:\s+(?:lộ trình|đề xuất|bản xem trước)(?:\s+này)?)?\s+thành|(?:đặt\s+(?:lại\s+)?(?:tên|tiêu đề))(?:\s+(?:lộ trình|đề xuất)(?:\s+này)?)?\s+thành|(?:only\s+)?rename(?:\s+(?:this|the|my)\s+(?:roadmap|plan|proposal))?\s+to)\s+(?:"([^"\r\n]+)"|“([^”\r\n]+)”)(.*)$/iu.exec(feedback.trim());
  if (!command) return undefined;
  const title = (command[1] ?? command[2])?.trim();
  const scope = command[3]?.trim().replace(/^[.!]\s*|[.!]$/gu, '') ?? '';
  if (scope) {
    const strictKeep = /^(?:(?:chỉ\s+)?đổi\s+(?:tên|tiêu đề)(?:,?\s*(?:và\s+)?giữ nguyên(?:\s+(?:nội dung|các))?(?:\s+(?:nội dung\s+và\s+)?(?:Skill|kỹ năng)(?:\s+(?:đang chọn|hiện tại))?)?)?|(?:và\s+)?giữ nguyên(?:\s+(?:nội dung|các))?(?:\s+(?:nội dung\s+và\s+)?(?:Skill|kỹ năng)(?:\s+(?:đang chọn|hiện tại))?)?|(?:only\s+)?rename(?:,?\s*keep(?:\s+the)?\s+current\s+skills)?|keep(?:\s+the)?\s+current\s+skills)$/iu.test(scope);
    const matchesKnownKeep = Boolean(skillLabels?.length)
      && /^(?:,?\s*(?:và|and)\s+|,?\s*)?(?:giữ nguyên|keep)\b/iu.test(scope)
      && !operatorFeedbackNeedsCatalogSearch(feedback, skillLabels!);
    if (!strictKeep && !matchesKnownKeep) return undefined;
  }
  return title && title.length <= 200 ? title : undefined;
}
const operatorNonSearchRefineWords = new Set(`doi dat lai ten lo trinh nay de xuat ban xem truoc thanh chi giu nguyen noi dung va cac ky nang hien tai dang chon ngan gon hon cho nguoi moi bat dau co ban nang cao tap trung uu tien tieu rename name title plan roadmap proposal current same skills skill keep only shorter concise focus beginner intermediate advanced simple clean please hay vui long`.split(' '));
export function operatorFeedbackNeedsCatalogSearch(feedback: string, skillLabels: readonly string[]): boolean {
  const outsideQuotes = feedback.replace(/"[^"\r\n]+"|“[^”\r\n]+”/gu, ' ');
  const normalized = normalize(outsideQuotes);
  if (!normalized) return false;
  if (/\b(?:thay|them|bot|xoa|bo|doi\s+(?:skill|ky nang|mon|chu de|cong nghe|sang|qua)|hoc\s+them|chuyen\s+sang|replace|swap|add|remove|drop|switch\s+to|change\s+(?:skill|skills|topic|tech|technology))\b/iu.test(normalized)) {
    return true;
  }
  const knownSkillTerms = new Set(skillLabels.flatMap(label => operatorSearchTerms(label).map(term => normalize(term))));
  const terms = (outsideQuotes.match(/[\p{L}\p{N}+#.-]{2,}/gu) ?? [])
    .map(term => normalize(term.replace(/^[#+.-]+|[#+.-]+$/gu, '')))
    .filter(term => !!term && !operatorSearchStopwords.has(term));
  return terms.some(term => !knownSkillTerms.has(term) && !operatorNonSearchRefineWords.has(term));
}
export function operatorNoMatchResponse(goal: string, answer?: string) {
  const needsClarification = answer === undefined || operatorSearchTerms(goal).length === 0 && operatorSearchTerms(answer).length === 0;
  return { needsClarification, message: needsClarification
    ? 'Bạn muốn học công nghệ nào hoặc muốn làm được việc gì? Cho mình biết nền tảng và thời gian bạn có để tìm Skill phù hợp.'
    : 'Hiện chưa tìm thấy Skill phù hợp trong Catalog công khai. Bạn có thể thử một công nghệ khác đang có Skill.' };
}
export function operatorTechnologyCompatible(goal: string, title: string, answer = ''): boolean {
  const goalText = normalize(goal);
  const answerText = normalize(answer);
  const titleText = normalize(title);
  const has = (text: string, technology: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${technology}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
  const goalJava = has(goalText, 'java');
  const goalJavaScript = has(goalText, 'javascript');
  const answerJava = has(answerText, 'java');
  const answerJavaScript = has(answerText, 'javascript');
  const titleJava = has(titleText, 'java');
  const titleJavaScript = has(titleText, 'javascript');
  const requireJava = goalJava && !goalJavaScript || !goalJava && !goalJavaScript && answerJava && !answerJavaScript;
  const requireJavaScript = goalJavaScript && !goalJava || !goalJava && !goalJavaScript && answerJavaScript && !answerJava;
  return !(requireJava && titleJavaScript && !titleJava)
    && !(requireJavaScript && titleJava && !titleJavaScript);
}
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
  private currentTick?: Promise<void>;
  private readonly aborts = new Map<string, AbortController>();
  private providerCooldownUntil = 0;
  constructor(readonly tasks: OperatorTaskService, readonly tools: OperatorTools, readonly provider: DecisionProvider,
    readonly boundary: RemoteOperatorWriteBoundary, readonly owner: RemoteOwnerClient,
    readonly assertActive: (actor: TaskActor) => Promise<void>, readonly qualificationBudget?: QualificationCallBudget,
    readonly qualificationRuntime?: AiQualificationRuntimeConfig) {}

  onModuleInit() {
    if (isAiQualificationRuntime() || process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON !== undefined) return;
    void this.tasks.cleanupExpired().catch(() => {
      console.warn('[AgentOperator] cleanup failed', { code: 'CLEANUP_FAILED' });
    });
    this.cleanupTimer = setInterval(() => {
      void this.tasks.cleanupExpired().catch(() => {
        console.warn('[AgentOperator] cleanup failed', { code: 'CLEANUP_FAILED' });
      });
    }, 900_000);
    this.cleanupTimer.unref();
    if (this.tasks.policy.enabled && canRunAiInlinePumps(resolveAiProcessRole())) {
      this.timer = setInterval(() => {
        void this.tick().catch(() => {
          console.warn('[AgentOperator] worker tick failed', { code: 'WORKER_TICK_FAILED' });
        });
      }, 1000);
      this.timer.unref();
    }
  }
  beginDrain() {
    this.stopping = true;
    clearInterval(this.timer);
    clearInterval(this.cleanupTimer);
    for (const abort of this.aborts.values()) abort.abort();
  }
  async onModuleDestroy() {
    this.beginDrain();
    await this.currentTick;
  }
  abort(taskId: string) { this.aborts.get(taskId)?.abort(); }
  runClaimed(lease: OperatorLease, signal: AbortSignal): Promise<void> { return this.run(lease, signal); }

  async tick() {
    if (this.ticking || this.stopping) return;
    this.ticking = true;
    const currentTick = this.runTick();
    this.currentTick = currentTick;
    try { await currentTick; } finally {
      this.ticking = false;
      if (this.currentTick === currentTick) this.currentTick = undefined;
    }
  }

  private async runTick() {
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
  }

  private async waitForProviderCooldown(signal: AbortSignal, remainingMs: number) {
    const delay = this.providerCooldownUntil - Date.now();
    if (delay <= 0) return;
    if (delay >= remainingMs) throw operatorError('PROVIDER_RATE_LIMITED', 429);
    await waitFor(delay, signal);
  }

  private actor(lease: OperatorLease): TaskActor { return { userId: lease.ownerId, userRole: 'learner', traceId: lease.traceId ?? '' }; }
  private budget(task: LearningOperatorTask) {
    const controls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
      ? task.controls as Record<string, unknown> : {};
    const budget = operatorTaskBudget(this.tasks.policy, controls.compositionChild);
    return this.qualificationBudget?.operatorBudget(budget) ?? budget;
  }
  private async reserveOwnerRead(lease: OperatorLease, checkpoint: Checkpoint) {
    const current = await this.tasks.get(this.actor(lease), lease.taskId); assertOperatorLease(current, lease);
    const budget = this.budget(current);
    const elapsed = current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0;
    const used = checkpoint.ownerReadSlotsReserved ?? 0;
    if (used >= budget.readSlots || current.activeUsedMs + elapsed >= budget.activeMs) throw operatorError('QUOTA_EXCEEDED', 429);
    checkpoint.ownerReadSlotsReserved = used + 1;
    await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
  }
  private async capabilityRequestId(task: LearningOperatorTask, checkpoint: Checkpoint) {
    if (checkpoint.pendingAiRequestId) return checkpoint.pendingAiRequestId;
    if (checkpoint.inferenceFallback) {
      const id = deriveFallbackCapabilityRequestId('OPERATOR', task.id, 'DECIDE', task.decisionCount + 1);
      checkpoint.inferenceFallback = inferenceFallbackV1Schema.parse({ ...checkpoint.inferenceFallback,
        activeRequestId: id, state: 'RUNNING', backupRequestIds: [...checkpoint.inferenceFallback.backupRequestIds, id] });
      return id;
    }
    const attempts = await this.tasks.prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id } });
    return deriveOperatorCapabilityRequestId(task.id, Math.max(task.decisionCount + 1, attempts + 1));
  }

  private backupConsent(task: LearningOperatorTask, checkpoint: Checkpoint) {
    if (!inferenceFallbackV1Schema.safeParse(checkpoint.inferenceFallback).success) return undefined;
    const payload = record(task.payload) ? task.payload : undefined;
    const grant = payload && record(payload.backupConsent) ? payload.backupConsent : undefined;
    if (!grant || grant.accepted !== true || typeof grant.profileVersion !== 'string' || typeof grant.termsVersion !== 'string') {
      throw operatorError('CONSENT_STALE');
    }
    return { accepted: true as const, profileVersion: grant.profileVersion, termsVersion: grant.termsVersion };
  }

  private assertInferenceWinner(current: LearningOperatorTask, checkpoint: Checkpoint, requestId?: string) {
    const stored = record(current.checkpoint) ? current.checkpoint : undefined;
    const active = inferenceFallbackV1Schema.safeParse(stored?.inferenceFallback);
    if (active.success && (!checkpoint.inferenceFallback
      || checkpoint.inferenceFallback.backupRootRequestId !== active.data.backupRootRequestId
      || requestId && active.data.activeRequestId !== requestId)) throw operatorError('STALE_TASK');
    if (checkpoint.inferenceFallback && !active.success) throw operatorError('INTEGRITY_FAILURE');
  }

  private async restartInference(actor: TaskActor, lease: OperatorLease, checkpoint: Checkpoint, sourceRequestId: string, signal: AbortSignal) {
    if (signal.aborted || checkpoint.inferenceFallback || !this.provider.getBackupConsentProfile) return false;
    const profile = await this.provider.getBackupConsentProfile();
    if (!profile) return false;
    const claim = await this.tasks.claimInferenceFallback(lease, sourceRequestId, profile);
    if (!claim) return false;
    lease.inferenceFallbackRootRequestId = claim.backupRootRequestId;
    const current = await this.tasks.get(actor, lease.taskId); assertOperatorLease(current, lease);
    const stored = current.checkpoint as unknown as Checkpoint;
    await this.runEvaluationBaseline(actor, current, lease, stored, signal);
    return true;
  }
  private assertEvaluationDecisionBudget(task: LearningOperatorTask, checkpoint: Checkpoint) {
    const budget = this.budget(task);
    const claim = inferenceFallbackV1Schema.safeParse(checkpoint.inferenceFallback);
    const stored = record(task.checkpoint) ? inferenceFallbackV1Schema.safeParse(task.checkpoint.inferenceFallback) : undefined;
    const reservedBackup = claim.success && stored?.success && claim.data.backupRootRequestId === stored.data.backupRootRequestId
      && checkpoint.pendingAiRequestId === stored.data.activeRequestId && claim.data.activeRequestId === stored.data.activeRequestId;
    if (task.decisionCount > budget.generationSlots || task.decisionCount === budget.generationSlots && !reservedBackup
      || task.activeUsedMs + (task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0) >= budget.activeMs) {
      throw operatorError('QUOTA_EXCEEDED', 429);
    }
  }
  private async release(lease: OperatorLease, status: string, outcome?: unknown, checkpoint?: Checkpoint) {
    return this.tasks.updateLease(lease, { status, taskRevision: { increment: 1 }, ...(outcome ? { outcome: operatorJson(outcome) } : {}), ...(checkpoint !== undefined ? { checkpoint: operatorJson(checkpoint) } : {}) }, true);
  }

  private async run(claimedLease: OperatorLease, parentSignal?: AbortSignal) {
    const lease: OperatorLease = { ...claimedLease };
    const controller = new AbortController();
    const abortFromParent = () => controller.abort(parentSignal?.reason ?? new Error('Aborted'));
    if (parentSignal?.aborted) abortFromParent();
    else parentSignal?.addEventListener('abort', abortFromParent, { once: true });
    this.aborts.set(lease.taskId, controller);
    const actor = this.actor(lease);
    let pendingOwnerPrepareInFlight = false;
    const heartbeat = setInterval(() => void this.tasks.updateLease(lease, {}).then(
      () => this.boundary.renewWriter(actor, lease).catch(() => controller.abort('OWNER_WRITER_RENEWAL_FAILED')),
      () => controller.abort('TASK_LEASE_RENEWAL_FAILED'),
    ), 5000);
    try {
      let task = await this.tasks.get(actor, lease.taskId);
      const storedCheckpoint = record(task.checkpoint) ? task.checkpoint : undefined;
      const fallbackValue = storedCheckpoint?.inferenceFallback;
      const storedFallback = fallbackValue === undefined ? undefined : inferenceFallbackV1Schema.safeParse(fallbackValue);
      if (fallbackValue !== undefined && !storedFallback?.success) throw operatorError('INTEGRITY_FAILURE', 500);
      const storedRoot = storedFallback?.success ? storedFallback.data.backupRootRequestId : undefined;
      if (lease.inferenceFallbackRootRequestId !== undefined && lease.inferenceFallbackRootRequestId !== storedRoot) {
        throw operatorError('STALE_TASK');
      }
      lease.inferenceFallbackRootRequestId = storedRoot;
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
      if (!this.tasks.policy.enabled || !isAgentPolicyEnabled(this.tasks.policy)
        || task.policyVersion !== this.tasks.policy.version || task.manifestVersion !== this.tasks.policy.manifestVersion
        || task.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
      const evaluation = this.tasks.policy.evaluationProfile;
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
      if ((task.payload as Record<string, unknown> | null)?.compositionDraft
        && !(task.checkpoint && record(task.checkpoint) && task.checkpoint.pendingOwnerPrepare)) {
        await this.prepareComposedRoadmap(actor, task, lease); return;
      }
      const checkpoint: Checkpoint = task.checkpoint as unknown as Checkpoint ?? {
        context: { actorId: actor.userId, taskId: task.id, traceId: actor.traceId, ownerControlEpoch: 1, nextProposalRevision: 1,
          observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} }, observations: [],
      };
      const taskControls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
        ? task.controls as Record<string, unknown> : {};
      const proposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
      checkpoint.context = { ...checkpoint.context, actorId: actor.userId, taskId: task.id, traceId: actor.traceId || checkpoint.context.traceId,
        ownerControlEpoch: Number(taskControls.ownerControlEpoch), nextProposalRevision: proposalRevision,
        ...(Array.isArray(taskControls.ownerEditOperations) ? { ownerEditOperations: taskControls.ownerEditOperations as OperatorToolContext['ownerEditOperations'] } : {}) };
      const payload = (task.payload ?? {}) as Record<string, unknown>;
      const parsedTaskInput = startOperatorTaskInputSchema.safeParse(payload);
      const directRecipeForRecovery = parsedTaskInput.success && parsedTaskInput.data.kind === 'EDIT_OWNED_ROADMAP'
        && 'recipe' in parsedTaskInput.data ? parsedTaskInput.data.recipe : undefined;
      if (directRecipeForRecovery && 'schemaVersion' in directRecipeForRecovery) {
        const exactTarget = { planId: directRecipeForRecovery.planId, expectedRevision: directRecipeForRecovery.expectedRevision };
        if (checkpoint.context.editTarget && (checkpoint.context.editTarget.planId !== exactTarget.planId
          || checkpoint.context.editTarget.expectedRevision !== exactTarget.expectedRevision)) throw operatorError('INTEGRITY_FAILURE', 500);
        checkpoint.context.editTarget = exactTarget;
      }
      if (checkpoint.pendingOwnerPrepare) {
        pendingOwnerPrepareInFlight = true;
        const pendingMode = checkpoint.pendingOwnerPrepare.request.recipe.mode;
        if (pendingMode === 'COMPOSED_ROADMAP') {
          await this.prepareComposedRoadmap(actor, task, lease, checkpoint.pendingOwnerPrepare.request.recipe);
          pendingOwnerPrepareInFlight = false;
          return;
        }
        if (pendingMode === 'REMOVE_PLACEMENTS' || pendingMode === 'RENAME_TITLE' || pendingMode === 'REORDER_PLACEMENTS'
          || pendingMode === 'ITEM_ADD' || pendingMode === 'ITEM_REMOVE' || pendingMode === 'ITEM_UPDATE' || pendingMode === 'ITEM_REORDER'
          || pendingMode === 'EDIT_COMPOSED_STRUCTURE') {
          let prepared: RemotePreparedEdit;
          try { prepared = await this.tools.reconcilePendingEdit(checkpoint.context, checkpoint.pendingOwnerPrepare, directRecipeForRecovery,
            pendingMode.startsWith('ITEM_') || pendingMode === 'EDIT_COMPOSED_STRUCTURE' ? () => this.reserveOwnerRead(lease, checkpoint) : undefined); }
          catch { await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return; }
          await this.presentEdit(actor, task, lease, checkpoint, prepared);
          pendingOwnerPrepareInFlight = false;
          return;
        }
        let observation: import('@lms/types').OperatorObservation;
        try {
          this.assertProviderConsent(task);
          observation = await this.tools.reconcilePendingPrepare(checkpoint.context, checkpoint.pendingOwnerPrepare);
        }
        catch { await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return; }
        if (observation.status !== 'data' || !observation.candidateId) {
          await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }); return;
        }
        const manual = checkpoint.pendingOwnerPrepare.origin === 'MANUAL';
        if (!manual) checkpoint.observations.push({ name: 'preview_skills', args: safeToolArgs(checkpoint.pendingOwnerPrepare.args), observation });
        await this.present(actor, task, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] }, manual);
        pendingOwnerPrepareInFlight = false;
        return;
      }
      if (task.kind === 'EDIT_OWNED_ROADMAP') {
        const input = startOperatorTaskInputSchema.safeParse(payload);
        if (!input.success || input.data.kind !== 'EDIT_OWNED_ROADMAP'
          || serviceBodyHash(input.data.operations) !== serviceBodyHash(checkpoint.context.ownerEditOperations ?? [])
          ) throw operatorError('INTEGRITY_FAILURE', 500);
        const editIntentInput = parseOperatorEditIntentInput(input.data);
        if ('recipe' in input.data) {
          if (!checkpoint.context.ownerEditOperations?.includes(input.data.recipe.mode)) throw operatorError('INTEGRITY_FAILURE', 500);
          if (!checkpoint.editToolReserved) {
          const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
          const budget = this.budget(current);
          const elapsed = current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0;
          if (current.toolCount >= budget.toolSlots || current.activeUsedMs + elapsed >= budget.activeMs) throw operatorError('QUOTA_EXCEEDED', 429);
          checkpoint.editToolReserved = true;
          await this.tasks.updateLease(lease, { toolCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) });
        }
          const prepared = await this.tools.prepareEditRecipe(checkpoint.context, input.data.recipe,
          async pending => {
            pendingOwnerPrepareInFlight = true;
            checkpoint.pendingOwnerPrepare = pending;
            await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
          }, 'schemaVersion' in input.data.recipe ? () => this.reserveOwnerRead(lease, checkpoint) : undefined);
          await this.presentEdit(actor, await this.tasks.get(actor, task.id), lease, checkpoint, prepared);
          pendingOwnerPrepareInFlight = false;
          return;
        }
        if (!editIntentInput) throw operatorError('INTEGRITY_FAILURE', 500);
        checkpoint.context.editTarget = editIntentInput.target;
        checkpoint.context.editIntentGoal = editIntentInput.goal;
        const cached = checkpoint.context.observedOwnedRoadmaps?.[editIntentInput.target.planId];
        const alreadyObserved = cached?.complete && cached.revision === editIntentInput.target.expectedRevision
          && checkpoint.observations.some(row => row.name === 'read_owned_roadmap' && record(row.args)
            && row.args.planId === editIntentInput.target.planId && row.args.expectedRevision === editIntentInput.target.expectedRevision);
        if (!alreadyObserved) {
          const observation = await this.tools.readOwnedEditTarget(checkpoint.context, editIntentInput.target,
            () => this.reserveOwnerRead(lease, checkpoint));
          if (observation.status !== 'data') throw operatorError('SOURCE_UNAVAILABLE', 503);
          checkpoint.observations.push({ name: 'read_owned_roadmap', args: editIntentInput.target, observation });
          await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
        }
      }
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
        recordClarification(checkpoint, text);
        await this.tasks.updateLease(lease, { payload: operatorJson(nextPayload), checkpoint: operatorJson(checkpoint),
          status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true);
        return;
      }
      const correction = answers.at(-1);
      const persistOwnerPrepare = async (pending: PendingOwnerPrepare) => {
        checkpoint.pendingOwnerPrepare = pending;
        await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
        pendingOwnerPrepareInFlight = true;
      };
      if (correction && ('title' in correction || 'skillRoadmapIds' in correction || 'compositionDraft' in correction)) {
        await this.prepareRevision(actor, task, lease, checkpoint, correction, persistOwnerPrepare);
        return;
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
      if (task.kind === 'GOAL_TO_SKILLS') {
        const prior = checkpoint.currentProposal;
        const title = task.executionMode === 'OPERATOR' && checkpoint.reviewedGoal === latestMessage?.text
          && !checkpoint.pendingAiRequestId && !checkpoint.workflowSelectionAttempted && latestMessage
          ? explicitOperatorRenameTitle(latestMessage.text, prior?.skillLabels) : undefined;
        if (title && prior?.skillRoadmapIds?.length) {
          this.assertProviderConsent(task);
          await this.assertActive(actor);
          const budget = this.budget(task);
          const elapsed = task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0;
          if (task.toolCount >= budget.toolSlots || task.activeUsedMs + elapsed >= budget.activeMs) throw operatorError('QUOTA_EXCEEDED', 429);
          await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
          const args = { roadmapIds: prior.skillRoadmapIds, title };
          const observation = await this.tools.prepareSkills(checkpoint.context, args.roadmapIds, title, persistOwnerPrepare,
            prior.sourceFingerprints ?? {}, prior.excludedCanonicalItemIds);
          if (observation.status === 'needs-input') throw operatorError('STALE_PROPOSAL');
          if (observation.status !== 'data' || !observation.candidateId) throw operatorError('UNKNOWN_OUTCOME');
          checkpoint.observations.push({ name: 'preview_skills', args: safeToolArgs(args), observation });
          await this.present(actor, task, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] });
          return;
        }
        await this.runEvaluationBaseline(actor, task, lease, checkpoint, controller.signal);
        return;
      }
      while (!controller.signal.aborted) {
        task = await this.tasks.get(actor, task.id); assertOperatorLease(task, lease);
        const budget = this.budget(task);
        let elapsed = task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0;
        if (task.decisionCount >= budget.generationSlots || task.toolCount >= budget.toolSlots
          || task.activeUsedMs + elapsed >= budget.activeMs) { await this.release(lease, 'PARTIAL', { reason: 'QUOTA_EXCEEDED' }); return; }
        await this.waitForProviderCooldown(controller.signal, budget.activeMs - task.activeUsedMs - elapsed);
        task = await this.tasks.get(actor, task.id); assertOperatorLease(task, lease);
        const refreshedBudget = this.budget(task);
        elapsed = task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0;
        if (task.decisionCount >= refreshedBudget.generationSlots || task.toolCount >= refreshedBudget.toolSlots
          || task.activeUsedMs + elapsed >= refreshedBudget.activeMs) { throw operatorError('PROVIDER_RATE_LIMITED', 429); }
        await this.assertActive(actor);
        this.assertProviderConsent(task);
        const requestWasPending = Boolean(checkpoint.pendingAiRequestId);
        const requestId = await this.capabilityRequestId(task, checkpoint);
        if (!checkpoint.pendingAiRequestId) {
          checkpoint.pendingAiRequestId = requestId;
          await this.tasks.updateLease(lease, { decisionCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) }, false, 15_000);
        }
        let decision: OperatorDecision;
        let result: ProviderDecisionResult | undefined;
        let attemptSettled = false;
        let providerCallStarted = false;
        try {
          await this.tasks.recordCapabilityRequest(lease, requestId, 'PENDING');
          const currentPayload = task.payload as Record<string, unknown> | null;
          if (!currentPayload) throw operatorError('EXPIRED');
          const parsedTaskInput = startOperatorTaskInputSchema.safeParse(currentPayload);
          const editIntent = task.kind === 'EDIT_OWNED_ROADMAP' && parsedTaskInput.success
            && parsedTaskInput.data.kind === 'EDIT_OWNED_ROADMAP' && 'goal' in parsedTaskInput.data;
          const ownerEditRead = checkpoint.observations.find(row => row.name === 'read_owned_roadmap' && record(row.observation)
            && record(row.observation.data));
          const ownerReadObservation = ownerEditRead && record(ownerEditRead.observation) ? ownerEditRead.observation : undefined;
          const ownerReadData = ownerReadObservation && record(ownerReadObservation.data) ? ownerReadObservation.data : undefined;
          const ownerReadArgs = ownerEditRead && record(ownerEditRead.args) ? ownerEditRead.args : undefined;
          const validOwnerEditRead = !!ownerReadData && !!ownerReadArgs && ownerReadData.kind === 'OWNED_ROADMAP_EDIT_TARGET'
            && typeof ownerReadArgs.planId === 'string' && Number.isSafeInteger(ownerReadArgs.expectedRevision)
            && ownerReadObservation && Array.isArray(ownerReadObservation.sourceRefs) && ownerReadObservation.sourceRefs.length === 1
            && ownerReadObservation.sourceRefs[0] === `MY_ROADMAP:${ownerReadArgs.planId}`
            && ownerReadData.planId === ownerReadArgs.planId && ownerReadData.revision === ownerReadArgs.expectedRevision
            && checkpoint.context.observedRefs.includes(`MY_ROADMAP:${ownerReadArgs.planId}`)
            && ownerReadObservation.status === 'data' && ownerReadObservation.truncated === (ownerReadData.complete !== true);
          const completeOwnerEditRead = validOwnerEditRead && ownerReadData.complete === true;
          const editToolSchemas = (checkpoint.context.ownerEditOperations ?? []).flatMap(operation =>
            operation === 'REMOVE_PLACEMENTS' && completeOwnerEditRead ? [{ name: 'prepare_remove_placements' }]
              : operation === 'RENAME_TITLE' && validOwnerEditRead ? [{ name: 'prepare_rename_title' }]
                : operation === 'REORDER_PLACEMENTS' && completeOwnerEditRead ? [{ name: 'prepare_reorder_placements' }] : []);
          const responseToolSchemas = [...(editIntent ? [] : [{ name: 'present_candidate' }]),
            { name: 'ask_user' }, { name: 'reply_to_user' }, { name: 'stop_operator' }];
          const toolSchemas = editIntent
            ? [...editToolSchemas, ...responseToolSchemas]
            : [{ name: 'search_skills' }, { name: 'read_skill' }, { name: 'read_item' }, { name: 'preview_skills' }, ...responseToolSchemas];
          const remainingMs = refreshedBudget.activeMs - task.activeUsedMs - elapsed;
          const deadlineAt = new Date(Date.now() + Math.max(1, Math.min(AI_POLICY.geminiFunctionTimeoutMs, remainingMs))).toISOString();
          const messages = storedMessages.slice(-16).map(message => ({ role: message.role, text: maskOperatorGoal(message.text) }));
          const conversation = (checkpoint.conversation ?? []).map(turn => ({
            question: maskOperatorGoal(turn.question), answer: maskOperatorGoal(turn.answer),
          })).filter(turn => !messages.some(message => message.role === 'assistant' && message.text === turn.question)
            || !messages.some(message => message.role === 'user' && message.text === turn.answer));
          const skills = projectOperatorCheckpointSkills(checkpoint as unknown as {
            context: Record<string, unknown>; observations: unknown[];
          });
          const currentProposal = checkpoint.currentProposal ? { ...checkpoint.currentProposal,
            ...(typeof checkpoint.currentProposal.title === 'string' ? { title: maskOperatorGoal(checkpoint.currentProposal.title) } : {}) } : undefined;
          const requirements = task.kind === 'GOAL_TO_SKILLS' ? projectOperatorRequirements(task) : undefined;
          providerCallStarted = true;
          result = await this.provider.decide({ actorId: actor.userId,
            reviewedGoal: requirements?.originalGoal ?? maskOperatorGoal(String(currentPayload.goal)),
            checkpoint: { observations: checkpoint.observations.slice(-2).map(row => ({ ...row,
              ...(record(row.args) ? { args: safeToolArgs(row.args) } : {}) })), ...(conversation.length ? { conversation } : {}),
              messages, ...(requirements ? { requirements } : {}), ...(skills.length ? { skills } : {}),
              currentProposal, projectId: checkpoint.projectId },
            toolSchemas,
            sourceRefs: checkpoint.context.observedRefs, policyVersion: task.policyVersion, requestId, taskId: task.id,
            taskRevision: task.taskRevision, profileVersion: task.profileVersion,
            termsVersion: this.tasks.policy.provider?.termsVersion ?? AI_POLICY.operator.provider.termsVersion,
            traceId: checkpoint.context.traceId, deadlineAt },
            AbortSignal.any([controller.signal, AbortSignal.timeout(Math.max(1, Date.parse(deadlineAt) - Date.now()))]));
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
          if (error instanceof OperatorProviderError) console.warn('[AgentOperator] decision failed', { taskId: task.id, code: safeAgentErrorReason(error.code) });
          if (isAiQualificationRuntime() || controller.signal.aborted || !retryableProviderFailure(error)
            || (checkpoint.providerRetries ?? 0) >= 2) throw error;
          const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
          await this.assertActive(actor);
          this.assertProviderConsent(current);
          if (!this.tasks.policy.enabled || !isAgentPolicyEnabled(this.tasks.policy)
            || current.policyVersion !== this.tasks.policy.version || current.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
          const currentElapsed = current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0;
          const remainingMs = this.budget(current).activeMs - current.activeUsedMs - currentElapsed;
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
        if (!this.tasks.policy.enabled || !isAgentPolicyEnabled(this.tasks.policy)
          || current.manifestVersion !== this.tasks.policy.manifestVersion || current.policyVersion !== this.tasks.policy.version
          || current.profileVersion !== this.tasks.policy.profileVersion) throw operatorError('CONSENT_STALE');
        const fingerprint = serviceBodyHash(decision);
        checkpoint.repeated = checkpoint.lastAction === fingerprint ? (checkpoint.repeated ?? 0) + 1 : 0;
        checkpoint.lastAction = fingerprint;
        if (checkpoint.repeated >= 2) { await this.release(lease, 'PARTIAL', { reason: 'NO_PROGRESS' }, checkpoint); return; }
        const previousTool = checkpoint.observations.at(-1);
        const duplicateUnavailableRead = (checkpoint.repeated ?? 0) > 0 && decision.kind === 'tool' && decision.name !== 'preview_skills'
          && previousTool?.name === decision.name && record(previousTool.observation)
          && ['unavailable', 'retryable'].includes(String(previousTool.observation.status))
          && serviceBodyHash(safeToolArgs(decision.args)) === serviceBodyHash(record(previousTool.args) ? safeToolArgs(previousTool.args) : {});
        if (duplicateUnavailableRead) { await this.release(lease, 'PARTIAL', { reason: 'SOURCE_UNAVAILABLE' }, checkpoint); return; }
        if (decision.kind === 'tool') {
          await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
          const observation = await this.tools.execute(checkpoint.context, decision, async pending => {
            await this.tasks.updateLease(lease, { checkpoint: operatorJson({ ...checkpoint, pendingOwnerPrepare: pending }) });
            checkpoint.pendingOwnerPrepare = pending;
            pendingOwnerPrepareInFlight = true;
          }, () => this.reserveOwnerRead(lease, checkpoint));
          checkpoint.observations.push({ name: decision.name, args: safeToolArgs(decision.args), observation });
          // Persist tool observations before another decision; a crash never refreshes counters.
          if (decision.name === 'preview_skills' && checkpoint.pendingOwnerPrepare) {
            if (observation.status !== 'data' || !observation.candidateId) {
              await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }, checkpoint); return;
            }
            await this.present(actor, current, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] });
            pendingOwnerPrepareInFlight = false;
            return;
          }
          if (decision.name === 'prepare_remove_placements' || decision.name === 'prepare_rename_title'
            || decision.name === 'prepare_reorder_placements') {
            if (observation.status !== 'data' || !observation.candidateId) {
              if (checkpoint.pendingOwnerPrepare) { await this.release(lease, 'PARTIAL', { reason: 'UNKNOWN_OUTCOME' }, checkpoint); return; }
            } else {
              const prepared = checkpoint.context.editCandidates?.[observation.candidateId];
              if (!prepared) throw operatorError('INTEGRITY_FAILURE', 500);
              await this.presentEdit(actor, current, lease, checkpoint, prepared);
              pendingOwnerPrepareInFlight = false;
              return;
            }
          }
          await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
        } else if (decision.kind === 'ask') {
          const question = maskOperatorGoal(decision.question);
          if (!recordClarification(checkpoint, question)) {
            await this.release(lease, 'PARTIAL', { reason: 'WORKFLOW_SELECTION_INCOMPLETE' }, checkpoint); return;
          }
          const nextPayload = appendOperatorTaskMessage(current.payload as Record<string, unknown>, {
            id: randomUUID(), role: 'assistant', text: question, createdAt: new Date().toISOString(),
          }, { optional: true });
          await this.tasks.updateLease(lease, { payload: operatorJson(nextPayload), checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
        } else if (decision.kind === 'reply') {
          checkpoint.question = undefined;
          const nextPayload = appendOperatorTaskMessage(current.payload as Record<string, unknown>, {
            id: randomUUID(), role: 'assistant', text: maskOperatorGoal(decision.text), createdAt: new Date().toISOString(),
          });
          await this.tasks.updateLease(lease, { payload: operatorJson(nextPayload), checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
        } else if (decision.kind === 'stop') { await this.release(lease, 'PARTIAL', { reason: decision.reason }, checkpoint); return; }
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
            && ['LOCAL_QUOTA_DENIED', 'PROVIDER_HTTP_ERROR', 'UNAVAILABLE'].includes(error.code) ? 'UNKNOWN_OUTCOME' : safeAgentErrorReason(code ?? 'UNAVAILABLE');
          await this.release(lease, 'PARTIAL', { reason });
        }
      } catch { /* Fenced worker. */ }
    } finally {
      clearInterval(heartbeat);
      await this.boundary.revokeWriter(actor, lease).catch(() => undefined);
      parentSignal?.removeEventListener('abort', abortFromParent);
      this.aborts.delete(lease.taskId);
    }
  }

  private async runEvaluationBaseline(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint, signal: AbortSignal) {
    const payload = task.payload as Record<string, unknown> | null;
    if (!payload || typeof payload.goal !== 'string') throw operatorError('EXPIRED');
    const answers = Array.isArray(payload.answers) ? payload.answers as Record<string, unknown>[] : [];
    const answer = checkpoint.conversation?.at(-1)?.answer ?? answers.at(-1)?.answer;
    const requirements = projectOperatorRequirements(task);
    const goal = checkpoint.reviewedGoal ?? requirements.originalGoal;
    if (checkpoint.workflowSelectionAttempted && checkpoint.workflowClarificationUsed === undefined && typeof answer === 'string') {
      checkpoint.workflowClarificationUsed = true;
    }
    const searched = new Set(checkpoint.observations.filter(row => row.name === 'search_skills' && typeof row.args?.query === 'string'
      && (!record(row.observation) || row.observation.status !== 'unavailable'))
      .map(row => row.args!.query as string));
    const searchAnswer = typeof answer === 'string'
      ? checkpoint.reviewedGoal && answer !== goal ? `${goal} ${answer}` : answer : undefined;
    const hasRetainedFingerprints = Boolean(checkpoint.currentProposal?.skillRoadmapIds?.length
      && checkpoint.currentProposal.sourceFingerprints
      && Object.keys(checkpoint.currentProposal.sourceFingerprints).length > 0);
    const skipCatalogSearchForRefinement = hasRetainedFingerprints
      && !operatorFeedbackNeedsCatalogSearch(goal, checkpoint.currentProposal?.skillLabels ?? []);
    const queries = skipCatalogSearchForRefinement ? [] : operatorSearchQueries(goal, searchAnswer, [...searched]);
    const preferredSkillIds = !checkpoint.currentProposal && Array.isArray(payload.selectedSkillRoadmapIds)
      ? payload.selectedSkillRoadmapIds.filter((id): id is string => typeof id === 'string') : [];
    const priorSelectedIds = checkpoint.currentProposal?.skillRoadmapIds ?? preferredSkillIds;
    const withReadCache = typeof this.tools.withReadSnapshotCache === 'function'
      ? <T>(fn: () => Promise<T>) => this.tools.withReadSnapshotCache(fn)
      : <T>(fn: () => Promise<T>) => fn();
    const readOutcome = await withReadCache(async () => {
    let retainedSkillsRevalidated = false;
    for (const query of queries) {
      if (signal.aborted) throw operatorError('STALE_TASK');
      const observation = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'search_skills', args: { query, page: 1, limit: 8 } },
        priorSelectedIds.length && !retainedSkillsRevalidated ? { roadmapIds: priorSelectedIds,
          expectedFingerprints: checkpoint.currentProposal?.sourceFingerprints } : undefined);
      if (observation.status === 'unavailable') throw operatorError('UNAVAILABLE', 503);
      if (priorSelectedIds.length && !retainedSkillsRevalidated) retainedSkillsRevalidated = true;
      searched.add(query);
    }
    if (priorSelectedIds.length && !retainedSkillsRevalidated && typeof this.tools.revalidateSelectedSkills === 'function') {
      const current = await this.tasks.get(actor, task.id);
      assertOperatorLease(current, lease);
      if (current.toolCount >= this.budget(current).toolSlots) throw operatorError('QUOTA_EXCEEDED', 429);
      await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
      const observation = await this.tools.revalidateSelectedSkills(checkpoint.context, priorSelectedIds,
        checkpoint.currentProposal?.sourceFingerprints);
      checkpoint.observations.push({ name: 'revalidate_selected_skills', observation });
      await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
      if (observation.status === 'needs-input') throw operatorError('STALE_PROPOSAL');
      if (observation.status !== 'data') throw operatorError('SOURCE_UNAVAILABLE', 503);
    }
    const rejected = new Set<string>();
    for (const [id, skill] of Object.entries(checkpoint.context.observedSkills)) {
      if (skill.catalogRef?.kind === 'ROADMAP' && !priorSelectedIds.includes(skill.catalogRef.id)
        && !operatorTechnologyCompatible(goal, skill.label,
        typeof answer === 'string' ? answer : '')) {
        rejected.add(skill.catalogRef.id);
        delete checkpoint.context.observedSkills[id];
        delete checkpoint.context.observedSkillSnapshots?.[skill.catalogRef.id];
      }
    }
    if (rejected.size) {
      checkpoint.context.observedRefs = checkpoint.context.observedRefs.filter(ref => !ref.startsWith('ROADMAP:') || !rejected.has(ref.slice(8)));
      checkpoint.observations = checkpoint.observations.map(row => {
        if (row.name !== 'search_skills' || !record(row.observation)) return row;
        const observation = row.observation as Record<string, unknown>;
        const data = record(observation.data) ? observation.data : undefined;
        if (!data || !Array.isArray(data.results)) return row;
        const results = data.results.filter(result => !record(result) || typeof result.roadmapId !== 'string' || !rejected.has(result.roadmapId));
        return { ...row, observation: { ...observation, data: { ...data, results },
          sourceRefs: Array.isArray(observation.sourceRefs) ? observation.sourceRefs.filter(ref => typeof ref !== 'string'
            || !ref.startsWith('ROADMAP:') || !rejected.has(ref.slice(8))) : observation.sourceRefs } };
      });
    }
    const observedRoadmapIds = new Set(Object.values(checkpoint.context.observedSkills)
      .flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []));
    const searchObservations = checkpoint.observations.filter(row => row.name === 'search_skills');
    const searchResultGroups = checkpoint.observations.filter(row => row.name === 'search_skills' && record(row.observation)
      && row.observation.status === 'data' && record(row.observation.data) && Array.isArray(row.observation.data.results))
      .map(row => (row.observation as { data: { results: unknown[] } }).data.results
        .flatMap(result => record(result) && typeof result.roadmapId === 'string' ? [result.roadmapId] : []));
    const orderedSearchIds = orderedOperatorSearchIds(searchResultGroups,
      checkpoint.workflowSelectionAttempted === true && checkpoint.workflowClarificationUsed === true);
    const availableRoadmapIds = [...new Set([...priorSelectedIds,
      ...(searchObservations.length ? orderedSearchIds : [...observedRoadmapIds])])]
      .filter(id => observedRoadmapIds.has(id) && checkpoint.context.observedRefs.includes(`ROADMAP:${id}`));
    const currentTask = await this.tasks.get(actor, task.id);
    assertOperatorLease(currentTask, lease);
    const remainingToolSlots = this.budget(currentTask).toolSlots - currentTask.toolCount;
    if (remainingToolSlots <= 0 && availableRoadmapIds.length) throw operatorError('QUOTA_EXCEEDED', 429);
    const candidateLimit = Math.min(3, Math.max(1, remainingToolSlots - 1));
    let remainingReads = Math.max(0, remainingToolSlots - 1);
    const roadmapIds: string[] = [];
    for (const roadmapId of availableRoadmapIds) {
      const previous = checkpoint.observations.filter(row => row.name === 'read_skill' && row.args?.roadmapId === roadmapId
        && record(row.observation)).at(-1)?.observation as { status?: string; nextPage?: number } | undefined;
      const alreadyRead = (previous?.status === 'data' && previous.nextPage === undefined)
        || (checkpoint.context.readSkills.includes(roadmapId) && Boolean(checkpoint.context.observedSkillItems?.[roadmapId]?.length));
      if (roadmapIds.length < candidateLimit && (alreadyRead || remainingReads > 0)) {
        roadmapIds.push(roadmapId);
        if (!alreadyRead) remainingReads--;
      }
      if (roadmapIds.length === candidateLimit) break;
    }
    if (!roadmapIds.length && availableRoadmapIds.length) throw operatorError('QUOTA_EXCEEDED', 429);
    if (priorSelectedIds.some(id => !roadmapIds.includes(id))) throw operatorError('QUOTA_EXCEEDED', 429);
    if (!roadmapIds.length) {
      const { needsClarification, message: question } = operatorNoMatchResponse(goal, typeof answer === 'string' ? answer : undefined);
      const currentPayload = task.payload as Record<string, unknown>;
      const payloadWithMessage = appendOperatorTaskMessage(currentPayload, { id: randomUUID(), role: 'assistant', text: question,
        createdAt: new Date().toISOString() }, { optional: true });
      if (needsClarification && !checkpoint.workflowClarificationUsed && recordClarification(checkpoint, question)) {
        checkpoint.workflowClarificationUsed = true;
        await this.tasks.updateLease(lease, { payload: operatorJson(payloadWithMessage), checkpoint: operatorJson(checkpoint),
          status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true);
      } else {
        await this.tasks.updateLease(lease, { payload: operatorJson(payloadWithMessage), checkpoint: operatorJson(checkpoint) });
        await this.release(lease, 'PARTIAL', { reason: needsClarification ? 'INVALID_INPUT' : 'NO_MATCHING_SKILL' });
      }
      return undefined;
    }
    for (const roadmapId of roadmapIds) {
      const previous = checkpoint.observations.filter(row => row.name === 'read_skill'
        && (row.observation as { sourceRefs?: string[] }).sourceRefs?.includes(`ROADMAP:${roadmapId}`)).at(-1)?.observation as { status: string; nextPage?: number } | undefined;
      const revalidatedFullScope = checkpoint.context.readSkills.includes(roadmapId) && Boolean(checkpoint.context.observedSkillItems?.[roadmapId]?.length);
      if (revalidatedFullScope || (previous?.status === 'data' && previous.nextPage === undefined)) continue;
      let page: number | undefined = previous?.nextPage ?? 1;
      while (page !== undefined) {
        const readTask = await this.tasks.get(actor, task.id);
        assertOperatorLease(readTask, lease);
        if (readTask.toolCount >= this.budget(readTask).toolSlots - 1) throw operatorError('QUOTA_EXCEEDED', 429);
        const result = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'read_skill', args: { roadmapId, page } });
        if (result.status !== 'data') throw operatorError('UNAVAILABLE', 503);
        page = result.nextPage;
      }
    }
    return { roadmapIds };
    });
    if (!readOutcome) return;
    const { roadmapIds } = readOutcome;

    let selected: string[] | undefined;
    let proposalTitle: string | undefined;
    let excludedCanonicalItemIds: string[] | undefined;
    const exactAnswer = typeof answer === 'string' ? roadmapIds.filter(id =>
      normalize(checkpoint.context.observedSkills[`skill.${id}`]?.label ?? '') === normalize(answer)) : [];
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
        if (!recordClarification(checkpoint, `Choose the Skill that best matches your goal: ${choices}`)) {
          await this.release(lease, 'PARTIAL', { reason: 'WORKFLOW_SELECTION_INCOMPLETE' }, checkpoint);
          return;
        }
        await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint), status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true);
        return;
      }
    } else {
      if (checkpoint.workflowSelectionAttempted && checkpoint.workflowClarificationUsed) {
        if (exactAnswer.length === 1) {
          selected = exactAnswer;
          const preview = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'preview_skills', args: { roadmapIds: selected } });
          if (!preview.candidateId) throw operatorError('OUTSIDE_SCOPE');
          await this.present(actor, await this.tasks.get(actor, task.id), lease, checkpoint,
            { kind: 'present', candidateId: preview.candidateId, reasonClaims: [] });
          return;
        }
        checkpoint.workflowSelectionAttempted = false;
      }
      if (!checkpoint.workflowSelectionAttempted) {
      const current = await this.tasks.get(actor, task.id); assertOperatorLease(current, lease);
      const budget = this.budget(current);
      this.assertEvaluationDecisionBudget(current, checkpoint);
      this.assertProviderConsent(current);
      await this.assertActive(actor);
      checkpoint.workflowSelectionAttempted = true;
      const requestWasPending = Boolean(checkpoint.pendingAiRequestId);
      const requestId = await this.capabilityRequestId(task, checkpoint);
      if (!checkpoint.pendingAiRequestId) {
        checkpoint.pendingAiRequestId = requestId;
        await this.tasks.updateLease(lease, { decisionCount: { increment: 1 }, checkpoint: operatorJson(checkpoint) }, false, 15_000);
      }
      let decision: OperatorDecision;
      let providerCallStarted = false;
      try {
        await this.tasks.recordCapabilityRequest(lease, requestId, 'PENDING');
        providerCallStarted = true;
        const remainingMs = budget.activeMs - current.activeUsedMs
          - (current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0);
        const primaryWithBackup = !checkpoint.inferenceFallback && record(current.payload) && current.payload.backupConsent !== undefined;
        const deadlineAt = new Date(Date.now() + Math.max(1, Math.min(AI_POLICY.geminiFunctionTimeoutMs,
          primaryWithBackup ? Math.floor(Math.max(0, remainingMs - 2_000) / 2) : remainingMs))).toISOString();
        const arm = this.qualificationRuntime?.manifest.qualificationArm;
        const latestObservations = [...checkpoint.observations].reverse();
        const revalidation = latestObservations.find(row => row.name === 'revalidate_selected_skills'
          && record(row.observation) && row.observation.status === 'data')?.observation;
        const revalidatedSkills = record(revalidation) && record(revalidation.data) && Array.isArray(revalidation.data.results)
          ? revalidation.data.results : [];
        const rawSkills = roadmapIds.flatMap(roadmapId => {
          const skill = Object.values(checkpoint.context.observedSkills).find(row => row.catalogRef?.kind === 'ROADMAP'
            && row.catalogRef.id === roadmapId);
          const ref = `ROADMAP:${roadmapId}`;
          if (!skill || !checkpoint.context.observedRefs.includes(ref)) return [];
          const title = typeof skill.label === 'string' ? maskOperatorGoal(skill.label).trim().slice(0, 120) : '';
          if (!title) return [];
          const read = latestObservations.find(row => row.name === 'read_skill'
            && row.args?.roadmapId === roadmapId && record(row.observation) && row.observation.status === 'data');
          const revalidated = revalidatedSkills.find(row => record(row) && row.roadmapId === roadmapId);
          const facts = record(read?.observation) && record(read.observation.data) ? read.observation.data
            : record(revalidated) && record(revalidated.facts) ? revalidated.facts : undefined;
          return [{ roadmapId, title, scopeRead: checkpoint.context.readSkills.includes(roadmapId),
            ...(facts ? { facts } : {}),
            ...(checkpoint.context.observedSkillSnapshots?.[roadmapId]
              ? { fingerprint: checkpoint.context.observedSkillSnapshots[roadmapId] } : {}), sourceRefs: [ref] }];
        });
        const skills = arm === undefined || arm === 'P' || arm === 'PQ' ? rawSkills : [];
        const priorSelectedIds = checkpoint.currentProposal?.skillRoadmapIds ?? [];
        const currentProposal = checkpoint.currentProposal ? {
          title: maskOperatorGoal(checkpoint.currentProposal?.title ?? ''), skillRoadmapIds: priorSelectedIds,
          excludedCanonicalItemIds: checkpoint.currentProposal.excludedCanonicalItemIds,
        } : undefined;
        const result = await this.provider.decide({ actorId: actor.userId, reviewedGoal: requirements.originalGoal,
          ...(checkpoint.inferenceFallback ? { backupConsent: this.backupConsent(current, checkpoint) } : {}), checkpoint: { observations: checkpoint.observations,
          conversation: checkpoint.conversation ?? [], ...(currentProposal ? { currentProposal } : {}), requirements,
          ...(preferredSkillIds.length ? { selectedSkillRoadmapIds: preferredSkillIds } : {}),
          ...(skills.length ? { skills } : {}) }, toolSchemas: [
            { name: 'preview_skills', args: { roadmapIds: 'observed Skill IDs only' } },
            ...(checkpoint.workflowClarificationUsed ? [] : [{ name: 'ask_user' }]),
          ],
          sourceRefs: checkpoint.context.observedRefs, policyVersion: task.policyVersion, requestId, taskId: task.id,
          taskRevision: task.taskRevision, profileVersion: task.profileVersion,
          termsVersion: this.tasks.policy.provider?.termsVersion ?? AI_POLICY.operator.provider.termsVersion,
          traceId: checkpoint.context.traceId, deadlineAt },
        AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, Date.parse(deadlineAt) - Date.now()))]));
        const committed = await this.tasks.get(actor, task.id); assertOperatorLease(committed, lease);
        this.assertInferenceWinner(committed, checkpoint, requestId);
        let projection: Awaited<ReturnType<NonNullable<DecisionProvider['getUsageProjection']>>> | undefined;
        try { projection = await this.provider.getUsageProjection?.(requestId); } catch { /* Central journal is authoritative; task totals are a projection only. */ }
        await this.tasks.recordCapabilityRequest(lease, requestId, 'SETTLED', projection);
        decision = operatorDecisionSchema.parse(result.decision);
        if (checkpoint.inferenceFallback) checkpoint.inferenceFallback.state = 'COMPLETED';
        delete checkpoint.pendingAiRequestId;
      } catch (error) {
        let projection: Awaited<ReturnType<NonNullable<DecisionProvider['getUsageProjection']>>> | undefined;
        try { projection = await this.provider.getUsageProjection?.(requestId); } catch { /* Missing proof stays uncertain. */ }
        const definitelyNotSent = (projection?.dispatchCertainty ?? projection?.generateDispatchState) === 'NOT_SENT'
          || error instanceof OperatorProviderError && error.notDispatched
          || (!projection && !requestWasPending && !providerCallStarted);
        await this.tasks.recordCapabilityRequest(lease, requestId, definitelyNotSent ? 'FAILED' : 'UNKNOWN', projection).catch(() => undefined);
        if (await this.restartInference(actor, lease, checkpoint, requestId, signal)) return;
        if (error instanceof OperatorProviderError) console.warn('[AgentOperator] evaluation decision failed', { taskId: task.id, code: error.code });
        throw error;
      }
      await this.assertActive(actor);
      if (decision.kind === 'ask') {
        if (checkpoint.workflowClarificationUsed || !recordClarification(checkpoint, decision.question)) {
          await this.release(lease, 'PARTIAL', { reason: 'WORKFLOW_SELECTION_INCOMPLETE' }, checkpoint); return;
        }
        checkpoint.workflowClarificationUsed = true;
        const currentTask = await this.tasks.get(actor, task.id);
        assertOperatorLease(currentTask, lease);
        const payload = appendOperatorTaskMessage(record(currentTask.payload) ? currentTask.payload : {}, {
          id: randomUUID(), role: 'assistant', text: decision.question, createdAt: new Date().toISOString(),
        }, { optional: true });
        await this.tasks.updateLease(lease, { payload: operatorJson(payload), checkpoint: operatorJson(checkpoint),
          status: 'WAITING_INPUT', taskRevision: { increment: 1 } }, true); return;
      }
      if (decision.kind !== 'tool' || decision.name !== 'preview_skills'
        || decision.args.roadmapIds.some(id => !roadmapIds.includes(id))) throw operatorError('OUTSIDE_SCOPE');
      selected = decision.args.roadmapIds;
      proposalTitle = decision.args.title;
      excludedCanonicalItemIds = decision.args.excludedCanonicalItemIds;
      }
    }
    if (!selected?.length) throw operatorError('WORKFLOW_SELECTION_INCOMPLETE');
    const preview = await this.evaluationTool(lease, checkpoint, { kind: 'tool', name: 'preview_skills',
      args: { roadmapIds: selected, ...(proposalTitle ? { title: proposalTitle } : {}),
        ...(excludedCanonicalItemIds?.length ? { excludedCanonicalItemIds } : {}) } });
    if (!preview.candidateId) throw operatorError('OUTSIDE_SCOPE');
    await this.present(actor, await this.tasks.get(actor, task.id), lease, checkpoint,
      { kind: 'present', candidateId: preview.candidateId, reasonClaims: [] });
  }

  private async evaluationTool(lease: OperatorLease, checkpoint: Checkpoint, decision: Extract<OperatorDecision, { kind: 'tool' }>,
    retainedSkills?: { roadmapIds: string[]; expectedFingerprints?: Record<string, string> }) {
    const task = await this.tasks.get(this.actor(lease), lease.taskId); assertOperatorLease(task, lease);
    const budget = this.budget(task);
    if (task.toolCount >= budget.toolSlots || task.activeUsedMs
      + (task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0) >= budget.activeMs) throw operatorError('QUOTA_EXCEEDED', 429);
    await this.assertActive(this.actor(lease));
    await this.tasks.updateLease(lease, { toolCount: { increment: 1 } });
    let result: import('@lms/types').OperatorObservation;
    let revalidation: import('@lms/types').OperatorObservation | undefined;
    try {
      if (retainedSkills && decision.name === 'search_skills') {
        const combined = await this.tools.searchAndRevalidateSelectedSkills(checkpoint.context, decision,
          retainedSkills.roadmapIds, retainedSkills.expectedFingerprints);
        result = combined.search;
        revalidation = combined.revalidation;
      } else {
        result = await this.tools.execute(checkpoint.context, decision, async pending => {
          await this.tasks.updateLease(lease, { checkpoint: operatorJson({ ...checkpoint, pendingOwnerPrepare: pending }) });
          checkpoint.pendingOwnerPrepare = pending;
        });
      }
    } catch {
      if (checkpoint.pendingOwnerPrepare) throw operatorError('UNKNOWN_OUTCOME');
      throw operatorError('UNAVAILABLE');
    }
    if (revalidation) {
      checkpoint.observations.push({ name: 'revalidate_selected_skills', observation: revalidation });
      await this.tasks.updateLease(lease, { checkpoint: operatorJson(checkpoint) });
      if (revalidation.status === 'needs-input') throw operatorError('STALE_PROPOSAL');
      if (revalidation.status !== 'data') throw operatorError('SOURCE_UNAVAILABLE', 503);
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
    const skillRoadmapIds = prepared.recipe.skills.flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []);
    checkpoint.currentProposal = { title: prepared.recipe.title, proposalRevision: prepared.proposalRevision, skillRoadmapIds,
      ...(prepared.recipe.excludedCanonicalItemIds?.length ? { excludedCanonicalItemIds: prepared.recipe.excludedCanonicalItemIds } : {}),
      sourceFingerprints: Object.fromEntries(skillRoadmapIds.flatMap(id => {
        const fingerprint = checkpoint.context.observedSkillSnapshots?.[id];
        return fingerprint ? [[id, fingerprint]] : [];
      })) };
    await this.tasks.prisma.$transaction(async tx => {
      const current = await lockOperatorTask(tx, task.id); assertOperatorLease(current, lease);
      this.assertInferenceWinner(current, checkpoint);
      if (current.activeUsedMs + (current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0) >= this.budget(current).activeMs) throw operatorError('QUOTA_EXCEEDED', 429);
      const op = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id, ownerId: actor.userId, proposalRevision: prepared.proposalRevision,
        kind: task.kind, payload: operatorJson(prepared.recipe), projection: operatorJson({ ...prepared.projection, reasonClaims: decision.reasonClaims }),
        recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
        documentHash: prepared.documentHash, initStateHash: prepared.initStateHash, commandId: prepared.commandId } });
      const currentPayload = (current.payload ?? {}) as Record<string, unknown>;
      const nextPayload = { ...appendOperatorTaskMessage(currentPayload, { id: randomUUID(), role: 'assistant',
        text: 'Mình đã chuẩn bị các Skill liên quan có trong Catalog. Hãy kiểm tra phạm vi từng Skill; đề xuất này chưa lập lịch học theo tuần. Bạn có thể xác nhận tạo lộ trình hoặc nhắn điều chỉnh.', createdAt: new Date().toISOString() }, { optional: true }) };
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

  private async presentEdit(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint,
    prepared: RemotePreparedEdit) {
    if (task.kind !== 'EDIT_OWNED_ROADMAP') throw operatorError('INTEGRITY_FAILURE', 500);
    let sourceRefs: string[];
    let projection: Record<string, unknown>;
    if (prepared.preview.kind === 'EDIT_COMPOSED_STRUCTURE') {
      if (prepared.recipe.mode !== 'EDIT_COMPOSED_STRUCTURE'
        || prepared.preview.planId !== prepared.recipe.planId
        || prepared.preview.sourceRevision !== prepared.recipe.expectedRevision) {
        throw operatorError('INTEGRITY_FAILURE', 500);
      }
      sourceRefs = [`MY_ROADMAP:${prepared.preview.planId}`];
      projection = {
        title: prepared.preview.title,
        status: 'ACTIVE',
        revision: prepared.preview.sourceRevision,
        structureEdit: prepared.preview,
      };
    } else {
      if (prepared.preview.operation.kind !== prepared.recipe.mode
        || prepared.preview.planId !== prepared.recipe.planId || prepared.preview.revision !== prepared.recipe.expectedRevision) {
        throw operatorError('INTEGRITY_FAILURE', 500);
      }
      sourceRefs = [`MY_ROADMAP:${prepared.preview.planId}`,
        ...(prepared.recipe.mode === 'ITEM_ADD' ? [`ROADMAP:${prepared.recipe.sourceRoadmapId}`, `ITEM:${prepared.recipe.itemId}`] : [])];
      projection = { title: prepared.preview.title, status: prepared.preview.status,
        revision: prepared.preview.revision, edit: prepared.preview };
    }
    delete checkpoint.pendingOwnerPrepare;
    checkpoint.observations.push({ name: prepared.recipe.mode, observation: {
      status: 'data', sourceRefs, truncated: false,
    } });
    await this.tasks.prisma.$transaction(async tx => {
      const current = await lockOperatorTask(tx, task.id); assertOperatorLease(current, lease);
      if (current.kind !== 'EDIT_OWNED_ROADMAP') throw operatorError('INTEGRITY_FAILURE', 500);
      if (current.activeUsedMs + (current.segmentStartedAt ? Date.now() - current.segmentStartedAt.getTime() : 0) >= this.budget(current).activeMs) {
        throw operatorError('QUOTA_EXCEEDED', 429);
      }
      const operation = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id,
        ownerId: actor.userId, proposalRevision: prepared.proposalRevision, kind: task.kind, planId: prepared.preview.planId,
        payload: operatorJson(prepared.recipe), projection: operatorJson(projection), recipeHash: prepared.recipeHash,
        effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
        documentHash: prepared.documentHash, initStateHash: prepared.initStateHash, commandId: prepared.commandId } });
      const currentPayload = (current.payload ?? {}) as Record<string, unknown>;
      const nextPayload = appendOperatorTaskMessage(currentPayload, { id: randomUUID(), role: 'assistant',
        text: 'Đã chuẩn bị bản xem trước thao tác trên My Roadmap. Hãy kiểm tra các thay đổi trước khi xác nhận.',
        createdAt: new Date().toISOString() }, { optional: true });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: operation.id,
        checkpoint: operatorJson(checkpoint), payload: operatorJson(nextPayload) } });
    });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }

  private async finishReadback(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease) {
    const operationId = task.currentOperationId!;
    const evidence = await this.boundary.reconcile(actor, task.id, operationId);
    await this.tasks.finishOwnerOperation(actor, task.id, operationId, lease, evidence);
  }

  private async prepareComposedRoadmap(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease,
    draftOverride?: Record<string, unknown>) {
    const payload = (task.payload ?? {}) as Record<string, unknown>;
    const rawDraft = draftOverride ?? payload.compositionDraft;
    const draft = ownerComposedRoadmapInputV3Schema.parse(rawDraft);
    const controls = (task.controls ?? {}) as Record<string, unknown>;
    const controlEpoch = Number(controls.ownerControlEpoch);
    if (!Number.isSafeInteger(controlEpoch) || controlEpoch < 1) throw operatorError('INTEGRITY_FAILURE', 500);
    const proposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
    const recipe = { commandId: stableOwnerCommandId(task.id, proposalRevision), ...draft };
    const prepared = await this.prepareNativeDelta(actor, task, lease, {
      taskId: task.id,
      operationId: stableOwnerOperationId(task.id, proposalRevision),
      proposalRevision,
      expectedControlEpoch: controlEpoch,
      recipe,
    });
    if (prepared.preview.kind !== 'COMPOSED_ROADMAP') throw operatorError('UNKNOWN_OUTCOME');
    const projection = {
      title: prepared.preview.title,
      status: 'ACTIVE',
      revision: 1,
      document: prepared.preview.document,
      composition: prepared.preview,
    };
    const preview = prepared.preview;
    await this.tasks.prisma.$transaction(async tx => {
      const row = await lockOperatorTask(tx, task.id); assertOperatorLease(row, lease);
      const op = await tx.learningOperatorOperation.create({ data: {
        id: prepared.operationId, taskId: task.id, ownerId: actor.userId,
        proposalRevision, kind: task.kind, payload: operatorJson(recipe), projection: operatorJson(projection),
        commandId: prepared.commandId, recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash,
        sourceFingerprint: prepared.sourceFingerprint, documentHash: prepared.documentHash, initStateHash: prepared.initStateHash,
      } });
      const currentPayload = (row.payload ?? {}) as Record<string, unknown>;
      const nextPayload = {
        ...appendOperatorTaskMessage(currentPayload, {
          id: randomUUID(),
          role: 'assistant',
          text: `Đã chuẩn bị bản xem trước lộ trình "${preview.title}" (${preview.coverage.includedItems} mục từ ${preview.coverage.sourceRoadmapCount} lộ trình công khai). Hãy kiểm tra từng giai đoạn trước khi xác nhận lưu.`,
          createdAt: new Date().toISOString(),
        }, { optional: true }),
      };
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: {
        currentOperationId: op.id,
        checkpoint: Prisma.DbNull,
        payload: operatorJson(nextPayload),
      } });
    }).catch(() => { throw operatorError('UNKNOWN_OUTCOME'); });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }

  private async prepareRevision(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, checkpoint: Checkpoint,
    correction: Record<string, unknown>, persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>) {
    if ('compositionDraft' in correction && correction.compositionDraft) {
      await this.prepareComposedRoadmap(actor, task, lease, correction.compositionDraft as Record<string, unknown>);
      return;
    }
    const prior = await this.tasks.prisma.learningOperatorOperation.findFirst({ where: { taskId: task.id, ownerId: actor.userId, kind: 'GOAL_TO_SKILLS' }, orderBy: { proposalRevision: 'desc' } });
    const oldPayload = prior?.payload as Record<string, unknown> | null;
    if (oldPayload?.mode === 'COMPOSED_ROADMAP') {
      const { commandId: _ignored, ...rest } = oldPayload;
      const revisedDraft = {
        ...rest,
        ...(typeof correction.title === 'string' && correction.title.trim() ? { title: correction.title.trim() } : {}),
      };
      await this.prepareComposedRoadmap(actor, task, lease, revisedDraft);
      return;
    }
    const old = prior?.payload as { title?: string; excludedCanonicalItemIds?: string[]; skills?: { catalogRef?: { kind: string; id: string } }[] } | null;
    const oldIds = old?.skills?.flatMap(skill => skill.catalogRef?.kind === 'ROADMAP' ? [skill.catalogRef.id] : []) ?? [];
    const ids = (correction.skillRoadmapIds ?? oldIds) as string[];
    if (!ids?.length || ids.length > 3 || new Set(ids).size !== ids.length) throw operatorError('INVALID_INPUT', 400);
    checkpoint.context.nextProposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
    const excluded = ids.length === oldIds.length && ids.every(id => oldIds.includes(id)) ? old?.excludedCanonicalItemIds : undefined;
    const observation = await this.tools.prepareSkills(checkpoint.context, ids,
      typeof correction.title === 'string' ? correction.title : old?.title, persistOwnerPrepare, undefined, excluded);
    if (observation.status !== 'data' || !observation.candidateId) throw operatorError('UNKNOWN_OUTCOME');
    // Explicit learner edits use owner preparation, without claiming another model-selected tool path.
    await this.present(actor, task, lease, checkpoint, { kind: 'present', candidateId: observation.candidateId, reasonClaims: [] }, true);
  }

  private async prepareAppend(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease) {
    const payload = task.payload as Record<string, unknown>;
    const append = payload.append as { planId: string; expectedRevision: number; skillRoadmapId: string };
    const controls = task.controls as Record<string, unknown>;
    const controlEpoch = Number(controls.ownerControlEpoch);
    if (!Number.isSafeInteger(controlEpoch) || controlEpoch < 1) throw operatorError('INTEGRITY_FAILURE', 500);
    const proposalRevision = await this.tasks.prisma.learningOperatorOperation.count({ where: { taskId: task.id } }) + 1;
    const recipe = { commandId: stableOwnerCommandId(task.id, proposalRevision), mode: 'ADD_SKILL' as const, ...append };
    const prepared = await this.prepareNativeDelta(actor, task, lease, { taskId: task.id,
      operationId: stableOwnerOperationId(task.id, proposalRevision), proposalRevision, expectedControlEpoch: controlEpoch, recipe });
    if (prepared.preview.kind !== 'ADD_SKILL' || prepared.preview.planId !== append.planId
      || prepared.preview.revision !== append.expectedRevision || prepared.preview.skillRoadmapId !== append.skillRoadmapId) {
      throw operatorError('UNKNOWN_OUTCOME');
    }
    const projection = { title: prepared.preview.title, status: 'ACTIVE', revision: prepared.preview.revision + 1, append: prepared.preview };
    await this.tasks.prisma.$transaction(async tx => {
      const row = await lockOperatorTask(tx, task.id); assertOperatorLease(row, lease);
      const op = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id, ownerId: actor.userId,
        proposalRevision, kind: task.kind, planId: append.planId, payload: operatorJson(recipe), projection: operatorJson(projection),
        commandId: prepared.commandId, recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash,
        sourceFingerprint: prepared.sourceFingerprint, documentHash: prepared.documentHash, initStateHash: prepared.initStateHash } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id, checkpoint: Prisma.DbNull } });
    }).catch(() => { throw operatorError('UNKNOWN_OUTCOME'); });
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
    const prepared = await this.prepareNativeDelta(actor, task, lease, { taskId: task.id,
      operationId: stableOwnerOperationId(task.id, proposalRevision), proposalRevision, expectedControlEpoch: controlEpoch, recipe });
    if (prepared.preview.kind !== 'ARCHIVE' || prepared.preview.planId !== recipe.planId
      || prepared.preview.revision !== recipe.expectedRevision) throw operatorError('UNKNOWN_OUTCOME');
    const projection = { planId: prepared.preview.planId, title: prepared.preview.title, revision: prepared.preview.revision,
      status: 'ARCHIVED', changesSinceCreate: prepared.preview.changesSinceCreate };
    await this.tasks.prisma.$transaction(async tx => {
      const row = await lockOperatorTask(tx, task.id); assertOperatorLease(row, lease);
      const op = await tx.learningOperatorOperation.create({ data: { id: prepared.operationId, taskId: task.id, ownerId: actor.userId,
        proposalRevision, kind: task.kind, planId: prepared.preview.kind === 'ARCHIVE' ? prepared.preview.planId : null,
        payload: operatorJson(recipe), projection: operatorJson(projection), commandId: prepared.commandId,
        recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash, sourceFingerprint: prepared.sourceFingerprint,
        documentHash: prepared.documentHash, initStateHash: prepared.initStateHash } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: op.id, checkpoint: Prisma.DbNull } });
    }).catch(() => { throw operatorError('UNKNOWN_OUTCOME'); });
    await this.release(lease, 'WAITING_CONFIRMATION');
  }

  private async prepareNativeDelta(actor: TaskActor, task: LearningOperatorTask, lease: OperatorLease, input: OwnerPrepareRequest) {
    const request = ownerPrepareRequestSchema.parse(input);
    const requestHash = serviceBodyHash(request);
    const checkpoint = record(task.checkpoint) ? task.checkpoint : {};
    const pending = checkpoint.pendingOwnerPrepare;
    if (pending !== undefined) {
      if (!record(pending) || pending.requestHash !== requestHash || serviceBodyHash(pending.request) !== requestHash) {
        throw operatorError('UNKNOWN_OUTCOME');
      }
    } else {
      await this.tasks.updateLease(lease, { checkpoint: operatorJson({ ...checkpoint, pendingOwnerPrepare: { request, requestHash } }) });
    }
    let prepared: Awaited<ReturnType<RemoteOwnerClient['prepare']>>;
    try { prepared = await this.owner.prepare(request, { traceId: actor.traceId }); }
    catch (error) {
      if (pending === undefined && request.recipe.mode === 'ADD_SKILL' && error instanceof RemoteOwnerError
        && error.status === 409 && error.code === 'ALREADY_PRESENT') {
        await this.tasks.updateLease(lease, { checkpoint: Prisma.DbNull });
        throw error;
      }
      throw operatorError('UNKNOWN_OUTCOME');
    }
    if (prepared.taskId !== request.taskId || prepared.operationId !== request.operationId
      || prepared.proposalRevision !== request.proposalRevision || prepared.controlEpoch !== request.expectedControlEpoch
      || prepared.commandId !== request.recipe.commandId || prepared.recipeHash !== serviceBodyHash(request.recipe)) {
      throw operatorError('UNKNOWN_OUTCOME');
    }
    return prepared;
  }
}
