import { serviceBodyHash } from '@lms/nestjs-common';
import {
  agentCompositionV1Schema,
  companionReadViewV1Schema,
  type AgentCompositionV1,
  type CompanionReadViewV1,
  type SelectComposedActionV1,
} from '@lms/types';

type CompositionOrigin = { conversationId: string; turnId: string; conversationRevision: number };
type ProviderPhase = { attemptId: string; phase: 'COUNT_TOKENS' | 'GENERATE'; state: 'SENT' | 'UNKNOWN' };
type ProviderRequestRef = Pick<AgentCompositionV1['requestRefs'][number], 'turnId' | 'requestId' | 'phase'>;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export function createAgentComposition(origin: CompositionOrigin): AgentCompositionV1 {
  return agentCompositionV1Schema.parse({
    version: 1,
    id: origin.turnId,
    revision: 1,
    activeStartedAt: Date.now(),
    status: 'RUNNING',
    origin,
    steps: [
      { id: 'read', kind: 'READ', state: 'RUNNING', observationRefs: [], selectedRefs: [] },
      { id: 'choose', kind: 'CHOOSE', state: 'WAITING_INPUT', dependsOn: 'read', observationRefs: [], selectedRefs: [] },
      { id: 'prepare', kind: 'PREPARE', state: 'QUEUED', dependsOn: 'choose', observationRefs: [], selectedRefs: [] },
      { id: 'confirm', kind: 'AWAIT_CONFIRMATION', state: 'QUEUED', dependsOn: 'prepare', observationRefs: [], selectedRefs: [] },
      { id: 'verify', kind: 'VERIFY', state: 'QUEUED', dependsOn: 'confirm', observationRefs: [], selectedRefs: [] },
      { id: 'report', kind: 'REPORT', state: 'QUEUED', dependsOn: 'verify', observationRefs: [], selectedRefs: [] },
    ],
    budget: { generationSlotsReserved: 0, generationsUsed: 0, countTokensDispatched: 0, generationUnknown: 0,
      readsUsed: 0, toolsUsed: 0, activeUsedMs: 0 },
    requestRefs: [],
    providerUsageRefs: [],
    providerUsageReconciled: false,
    readCallIds: [],
    toolCallIds: [],
    childUsageRefs: [],
  });
}

export function displayedCompositionFingerprint(view: CompanionReadViewV1): string {
  return serviceBodyHash(companionReadViewV1Schema.parse(view));
}

export function reserveCompositionGeneration(composition: AgentCompositionV1,
  ref: ProviderRequestRef): AgentCompositionV1 | undefined {
  const existing = composition.requestRefs.find((item) => item.turnId === ref.turnId
    && item.requestId === ref.requestId && item.phase === ref.phase);
  if (existing) return composition;
  if (composition.budget.generationSlotsReserved >= 8 || composition.requestRefs.length >= 24
    || compositionActiveBudgetRemaining(composition) <= 0) return undefined;
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
    requestRefs: [...composition.requestRefs, { ...ref, dispatchState: 'NOT_SENT' }],
    budget: { ...composition.budget, generationSlotsReserved: composition.budget.generationSlotsReserved + 1 } });
}

export function recordCompositionGeneration(composition: AgentCompositionV1, requestId: string,
  dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN'): AgentCompositionV1 {
  const requestRefs = composition.requestRefs.map((ref) => ref.requestId !== requestId ? ref : {
    ...ref,
    dispatchState: ref.dispatchState === 'SENT' || dispatchState === 'SENT' ? 'SENT' as const
      : ref.dispatchState === 'UNKNOWN' || dispatchState === 'UNKNOWN' ? 'UNKNOWN' as const : 'NOT_SENT' as const,
  });
  return compositionWithProviderUsage(composition, { requestRefs, revision: composition.revision + 1 });
}

export function reconcileCompositionProviderPhases(composition: AgentCompositionV1,
  phases: readonly ProviderPhase[]): AgentCompositionV1 {
  const byKey = new Map(composition.providerUsageRefs.map((ref) => [`${ref.attemptId}:${ref.phase}`, ref]));
  for (const phase of phases) {
    const key = `${phase.attemptId}:${phase.phase}`;
    const previous = byKey.get(key);
    byKey.set(key, previous?.state === 'SENT' || phase.state === 'SENT'
      ? { ...phase, state: 'SENT' } : phase);
  }
  const providerUsageRefs = [...byKey.values()].slice(0, 48);
  return compositionWithProviderUsage(composition, { providerUsageRefs, providerUsageReconciled: true,
    revision: composition.revision + 1 });
}

export function reserveCompositionToolCall(composition: AgentCompositionV1, callId: string,
  isOwnerRead: boolean): AgentCompositionV1 | undefined {
  if (composition.toolCallIds.includes(callId)) return composition;
  if (composition.toolCallIds.length >= 12 || composition.budget.toolsUsed >= 12 || compositionActiveBudgetRemaining(composition) <= 0) return undefined;
  if (isOwnerRead && (composition.readCallIds.length >= 8 || composition.budget.readsUsed >= 8)) return undefined;
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
    toolCallIds: [...composition.toolCallIds, callId],
    ...(isOwnerRead ? { readCallIds: [...composition.readCallIds, callId] } : {}),
    budget: { ...composition.budget, toolsUsed: composition.budget.toolsUsed + 1,
      ...(isOwnerRead ? { readsUsed: composition.budget.readsUsed + 1 } : {}) } });
}

export function reserveCompositionReadInitiation(composition: AgentCompositionV1, readId: string): AgentCompositionV1 | undefined {
  if (composition.readCallIds.includes(readId)) return composition;
  if (composition.readCallIds.length >= 8 || composition.budget.readsUsed >= 8 || compositionActiveBudgetRemaining(composition) <= 0) return undefined;
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
    readCallIds: [...composition.readCallIds, readId],
    budget: { ...composition.budget, readsUsed: composition.budget.readsUsed + 1 } });
}

export function updateCompositionStep(composition: AgentCompositionV1, stepId: string,
  update: { state: AgentCompositionV1['steps'][number]['state']; observationRefs?: string[];
    selectedRefs?: AgentCompositionV1['steps'][number]['selectedRefs']; actionRef?: AgentCompositionV1['steps'][number]['actionRef'] }): AgentCompositionV1 {
  if (!composition.steps.some((step) => step.id === stepId)) return composition;
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
    steps: composition.steps.map((step) => step.id !== stepId ? step : { ...step, ...update }) });
}

export function updateComposition(composition: AgentCompositionV1,
  update: Partial<Pick<AgentCompositionV1, 'status' | 'displayedSetFingerprint' | 'selection'>>): AgentCompositionV1 {
  return agentCompositionV1Schema.parse({ ...composition, ...update, revision: composition.revision + 1 });
}

export function consumeCompositionActiveTime(composition: AgentCompositionV1, activeMs: number): AgentCompositionV1 | undefined {
  if (!Number.isSafeInteger(activeMs) || activeMs < 0) return undefined;
  if (composition.budget.activeUsedMs + activeMs > 120_000) return undefined;
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
    budget: { ...composition.budget, activeUsedMs: composition.budget.activeUsedMs + activeMs } });
}

export function compositionActiveBudgetRemaining(composition: AgentCompositionV1, now = Date.now()): number {
  const elapsed = composition.activeStartedAt === undefined ? 0 : Math.max(0, now - composition.activeStartedAt);
  return Math.max(0, 120_000 - composition.budget.activeUsedMs - elapsed);
}

export function startCompositionActiveSegment(composition: AgentCompositionV1, now = Date.now()): AgentCompositionV1 {
  return composition.activeStartedAt === undefined ? agentCompositionV1Schema.parse({ ...composition,
    revision: composition.revision + 1, activeStartedAt: now }) : composition;
}

export function settleCompositionActiveSegment(composition: AgentCompositionV1, now = Date.now()): AgentCompositionV1 | undefined {
  if (composition.activeStartedAt === undefined) return composition;
  const elapsed = Math.max(0, now - composition.activeStartedAt);
  if (!Number.isSafeInteger(elapsed) || composition.budget.activeUsedMs + elapsed > 120_000) return undefined;
  const settled = consumeCompositionActiveTime({ ...composition, activeStartedAt: undefined }, elapsed);
  return settled;
}

export function resolveCompositionSelection(composition: AgentCompositionV1, readView: CompanionReadViewV1,
  selection: SelectComposedActionV1['selection']): { ref: SelectComposedActionV1['selection']['ref']; candidate: CompanionReadViewV1['candidates'][number] } | undefined {
  const parsedView = companionReadViewV1Schema.safeParse(readView);
  if (!parsedView.success || composition.id !== selection.originTurnId || composition.revision !== selection.compositionRevision
    || composition.displayedSetFingerprint !== selection.displayedSetFingerprint
    || displayedCompositionFingerprint(parsedView.data) !== selection.displayedSetFingerprint) return undefined;
  const candidate = parsedView.data.candidates.find((entry) => entry.id === selection.ref.id
    && (entry.type === 'MY_ROADMAP' ? selection.ref.kind === 'MY_ROADMAP'
      : entry.kind === 'SKILL_BASED' ? selection.ref.kind === 'SKILL_ROADMAP'
        : selection.ref.kind === 'PUBLIC_ROADMAP'));
  return candidate ? { ref: selection.ref, candidate } : undefined;
}

/** Resume only a request whose read reservation already advanced the composition revision. */
export function resolveReservedCompositionSelection(composition: AgentCompositionV1, readView: CompanionReadViewV1,
  selection: SelectComposedActionV1['selection']): { ref: SelectComposedActionV1['selection']['ref']; candidate: CompanionReadViewV1['candidates'][number] } | undefined {
  if (!['REVALIDATING', 'VALIDATED'].includes(composition.selectionReceipt?.phase ?? '') || composition.id !== selection.originTurnId
    || composition.displayedSetFingerprint !== selection.displayedSetFingerprint
    || displayedCompositionFingerprint(readView) !== selection.displayedSetFingerprint) return undefined;
  return resolveCompositionSelection({ ...composition, revision: selection.compositionRevision }, readView, selection);
}

export type CompositionChildUsageSnapshot = {
  taskId: string;
  used: { generationSlots: number; readSlots: number; toolSlots: number; activeMs: number };
  attempts: Array<{ attemptId: string; phase: string; dispatchState: string }>;
};

/** Merge the single trusted child by monotonic counters and unique physical attempt identity. */
export function reconcileCompositionChildUsage(composition: AgentCompositionV1,
  usage: CompositionChildUsageSnapshot): AgentCompositionV1 | undefined {
  const priorUsage = composition.childUsage;
  if (priorUsage && priorUsage.taskId !== usage.taskId) return undefined;
  const prior = priorUsage?.used ?? { generationSlots: 0, readSlots: 0, toolSlots: 0, activeMs: 0 };
  const used = {
    generationSlots: Math.max(prior.generationSlots, usage.used.generationSlots),
    readSlots: Math.max(prior.readSlots, usage.used.readSlots),
    toolSlots: Math.max(prior.toolSlots, usage.used.toolSlots),
    activeMs: Math.max(prior.activeMs, usage.used.activeMs),
  };
  const refs = new Map(composition.childUsageRefs.map((ref) => [`${ref.taskId}:${ref.attemptId}:${ref.phase}`, ref]));
  for (const attempt of usage.attempts) {
    const dispatchState: 'SENT' | 'UNKNOWN' | undefined = attempt.dispatchState === 'SENT' || attempt.dispatchState === 'SETTLED' ? 'SENT'
      : attempt.dispatchState === 'UNKNOWN' || attempt.dispatchState === 'DISPATCHING' ? 'UNKNOWN' : undefined;
    if (!UUID_PATTERN.test(attempt.attemptId) || !['GENERATE', 'COUNT_TOKENS'].includes(attempt.phase) || !dispatchState) continue;
    const ref = { taskId: usage.taskId, attemptId: attempt.attemptId, phase: attempt.phase,
      dispatchState };
    const key = `${ref.taskId}:${ref.attemptId}:${ref.phase}`;
    const existing = refs.get(key);
    refs.set(key, existing?.dispatchState === 'SENT' || ref.dispatchState === 'SENT'
      ? { ...ref, dispatchState: 'SENT' } : ref);
  }
  const childUsageRefs = [...refs.values()].slice(0, 24);
  const childGenerations = childUsageRefs.filter((ref) => ref.phase === 'GENERATE').length;
  const childUnknown = childUsageRefs.filter((ref) => ref.phase === 'GENERATE' && ref.dispatchState === 'UNKNOWN').length;
  const childCountTokens = childUsageRefs.filter((ref) => ref.phase === 'COUNT_TOKENS').length;
  if (priorUsage && priorUsage.used.generationSlots === used.generationSlots && priorUsage.used.readSlots === used.readSlots
    && priorUsage.used.toolSlots === used.toolSlots && priorUsage.used.activeMs === used.activeMs
    && serviceBodyHash(composition.childUsageRefs) === serviceBodyHash(childUsageRefs)) return composition;
  const parentDispatched = composition.providerUsageReconciled
    ? composition.providerUsageRefs.filter((ref) => ref.phase === 'GENERATE').length
    : composition.requestRefs.filter((ref) => ref.dispatchState !== 'NOT_SENT').length;
  const parentUnknown = composition.providerUsageReconciled
    ? composition.providerUsageRefs.filter((ref) => ref.phase === 'GENERATE' && ref.state === 'UNKNOWN').length
    : composition.requestRefs.filter((ref) => ref.dispatchState === 'UNKNOWN').length;
  const parentCountTokens = composition.providerUsageRefs.filter((ref) => ref.phase === 'COUNT_TOKENS').length;
  const parentActiveMs = Math.max(0, composition.budget.activeUsedMs - prior.activeMs);
  const next = agentCompositionV1Schema.safeParse({ ...composition, revision: composition.revision + 1,
    childUsage: { taskId: usage.taskId, used }, childUsageRefs,
    budget: { ...composition.budget,
      generationSlotsReserved: Math.max(composition.budget.generationSlotsReserved, composition.requestRefs.length + used.generationSlots),
      generationsUsed: parentDispatched + childGenerations,
      generationUnknown: parentUnknown + childUnknown,
      countTokensDispatched: parentCountTokens + childCountTokens,
      readsUsed: composition.readCallIds.length + used.readSlots,
      toolsUsed: composition.toolCallIds.length + used.toolSlots,
      activeUsedMs: parentActiveMs + used.activeMs,
    } });
  return next.success ? next.data : undefined;
}

export function terminalizeCompositionSelection(composition: AgentCompositionV1): AgentCompositionV1 {
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1, status: 'PARTIAL',
    selectionReceipt: undefined,
    steps: composition.steps.map((step) => step.id === 'choose' ? { ...step, state: 'FAILED' } : step) });
}

function compositionWithProviderUsage(composition: AgentCompositionV1,
  update: { requestRefs?: AgentCompositionV1['requestRefs']; providerUsageRefs?: AgentCompositionV1['providerUsageRefs'];
    providerUsageReconciled?: boolean; revision: number }): AgentCompositionV1 {
  const requestRefs = update.requestRefs ?? composition.requestRefs;
  const providerUsageRefs = update.providerUsageRefs ?? composition.providerUsageRefs;
  const dispatchedRequests = requestRefs.filter((ref) => ref.dispatchState !== 'NOT_SENT');
  const generationAttempts = providerUsageRefs.filter((ref) => ref.phase === 'GENERATE');
  const countTokenAttempts = providerUsageRefs.filter((ref) => ref.phase === 'COUNT_TOKENS');
  const providerUsageReconciled = update.providerUsageReconciled ?? composition.providerUsageReconciled;
  const childGenerations = composition.childUsageRefs.filter((ref) => ref.phase === 'GENERATE').length;
  const childUnknown = composition.childUsageRefs.filter((ref) => ref.phase === 'GENERATE' && ref.dispatchState === 'UNKNOWN').length;
  const childCountTokens = composition.childUsageRefs.filter((ref) => ref.phase === 'COUNT_TOKENS').length;
  const generationsUsed = (providerUsageReconciled ? generationAttempts.length : dispatchedRequests.length) + childGenerations;
  const generationUnknown = (providerUsageReconciled ? generationAttempts.filter((ref) => ref.state === 'UNKNOWN').length
    : dispatchedRequests.filter((ref) => ref.dispatchState === 'UNKNOWN').length) + childUnknown;
  return agentCompositionV1Schema.parse({ ...composition, ...update, requestRefs, providerUsageRefs,
    providerUsageReconciled,
    budget: { ...composition.budget, generationsUsed, generationUnknown,
      countTokensDispatched: (providerUsageReconciled ? countTokenAttempts.length : composition.budget.countTokensDispatched) + childCountTokens } });
}
