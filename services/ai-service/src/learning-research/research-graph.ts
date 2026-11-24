import { Injectable } from '@nestjs/common';
import {
  Annotation,
  END,
  START,
  StateGraph,
  type LangGraphRunnableConfig,
} from '@langchain/langgraph';
import { z } from 'zod';
import {
  RESEARCH_GRAPH_BOUNDS,
  RESEARCH_GRAPH_CURSORS,
  projectConstraintsV1Schema,
  researchBudgetProjectionSchema,
  researchCandidateRefSchema,
  researchDecisionV1Schema,
  researchEvidenceV1Schema,
  researchModeSchema,
  researchObservationV1Schema,
  researchPlanV2Schema,
  researchResultV1Schema,
  researchToolActionV1Schema,
  type ProjectConstraintsV1,
  type ResearchBudgetProjection,
  type ResearchCandidateRef,
  type ResearchDecisionV1,
  type ResearchEvidenceV1,
  type ResearchModeV1,
  type ResearchObservationV1,
  type ResearchPlanV2,
  type ResearchResultV1,
  type ResearchToolActionV1,
} from '@lms/types';
import { isResearchEvidenceProviderExportable } from './publisher-manifest.js';
import { validateResearchResult } from './research-validator.js';

export {
  researchToolActionV1Schema,
  researchPlanV2Schema,
  researchDecisionV1Schema,
  researchCandidateRefSchema,
  researchObservationV1Schema,
  researchBudgetProjectionSchema,
};
export type {
  ResearchToolActionV1,
  ResearchPlanV2,
  ResearchDecisionV1,
  ResearchCandidateRef,
  ResearchObservationV1,
  ResearchBudgetProjection,
};

const safeRef = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u);

export const GRAPH_CURSORS = RESEARCH_GRAPH_CURSORS;

export const researchGraphInputSchema = z
  .object({
    taskId: z.string().uuid(),
    engineVersion: z.literal('LANGGRAPH_V1'),
    workflowEpoch: z.number().int().positive(),
    inferenceWorkflowEpoch: z.number().int().positive(),
    cursor: z.enum(GRAPH_CURSORS),
    logicalStepOrdinal: z.number().int().nonnegative(),
    adaptationUsed: z.boolean().default(false),
    goal: z.string().trim().min(5).max(2_000),
    language: z.enum(['vi', 'en']),
    researchMode: researchModeSchema,
    constraints: projectConstraintsV1Schema.optional(),
    versionConstraint: z.string().trim().max(120).optional(),
    researchPlan: researchPlanV2Schema.nullable().default(null),
    pendingActions: z.array(researchToolActionV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxInitialActions).default([]),
    actionHistory: z.array(z.string()).max(16).default([]),
    candidateRefs: z.array(researchCandidateRefSchema).max(48).default([]),
    evidenceRefs: z.array(researchEvidenceV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxSources).default([]),
    observation: researchObservationV1Schema.nullable().default(null),
    lastDecision: researchDecisionV1Schema.nullable().default(null),
    budgetProjection: researchBudgetProjectionSchema,
    pendingIntentRef: z.string().trim().max(160).optional(),
    stopReason: z.string().trim().max(120).optional(),
    terminalStatus: z.enum(['COMPLETED', 'PARTIAL', 'FENCED', 'EXPIRED']).nullable().default(null),
    resultCandidate: researchResultV1Schema.nullable().default(null),
  })
  .strict();
export type ResearchGraphInput = z.input<typeof researchGraphInputSchema>;

const nodeTraceEntrySchema = z.object({
  node: z.string(),
  cursor: z.string(),
  stepOrdinal: z.number().int().nonnegative(),
  toolKind: z.string().optional(),
});
export type ResearchNodeTraceEntry = z.infer<typeof nodeTraceEntrySchema>;

const ResearchGraphState = Annotation.Root({
  taskId: Annotation<string>(),
  engineVersion: Annotation<string>(),
  workflowEpoch: Annotation<number>(),
  inferenceWorkflowEpoch: Annotation<number>(),
  cursor: Annotation<string>(),
  logicalStepOrdinal: Annotation<number>(),
  adaptationUsed: Annotation<boolean>({ reducer: (_l, r) => r, default: () => false }),
  goal: Annotation<string>(),
  language: Annotation<'vi' | 'en'>(),
  researchMode: Annotation<ResearchModeV1>(),
  constraints: Annotation<ProjectConstraintsV1 | undefined>({ reducer: (_l, r) => r, default: () => undefined }),
  versionConstraint: Annotation<string | undefined>({ reducer: (_l, r) => r, default: () => undefined }),
  researchPlan: Annotation<ResearchPlanV2 | null>({ reducer: (_l, r) => r, default: () => null }),
  pendingActions: Annotation<ResearchToolActionV1[]>({ reducer: (_l, r) => r, default: () => [] }),
  actionHistory: Annotation<string[]>({ reducer: (_l, r) => r, default: () => [] }),
  candidateRefs: Annotation<ResearchCandidateRef[]>({ reducer: (_l, r) => r, default: () => [] }),
  evidenceRefs: Annotation<ResearchEvidenceV1[]>({ reducer: (_l, r) => r, default: () => [] }),
  observation: Annotation<ResearchObservationV1 | null>({ reducer: (_l, r) => r, default: () => null }),
  lastDecision: Annotation<ResearchDecisionV1 | null>({ reducer: (_l, r) => r, default: () => null }),
  budgetProjection: Annotation<ResearchBudgetProjection>(),
  pendingIntentRef: Annotation<string | undefined>({ reducer: (_l, r) => r, default: () => undefined }),
  stopReason: Annotation<string | undefined>({ reducer: (_l, r) => r, default: () => undefined }),
  terminalStatus: Annotation<'COMPLETED' | 'PARTIAL' | 'FENCED' | 'EXPIRED' | null>({
    reducer: (_l, r) => r,
    default: () => null,
  }),
  resultCandidate: Annotation<ResearchResultV1 | null>({ reducer: (_l, r) => r, default: () => null }),
  lastCatalogToolStatus: Annotation<'UNAVAILABLE' | 'DENIED' | 'FOUND' | 'NO_MATCH' | 'STALE' | undefined>({
    reducer: (_l, r) => r,
    default: () => undefined,
  }),
  lastFailureReason: Annotation<string | undefined>({ reducer: (_l, r) => r, default: () => undefined }),
  nodeTrace: Annotation<ResearchNodeTraceEntry[]>({ reducer: (_l, r) => r, default: () => [] }),
});

export type ResearchGraphStateValue = typeof ResearchGraphState.State;

export type ResearchToolExecutionResult = {
  status: 'FOUND' | 'NO_MATCH' | 'UNAVAILABLE' | 'STALE' | 'DENIED';
  evidence: ResearchEvidenceV1[];
  candidates: Array<Omit<ResearchCandidateRef, 'epoch'> & { epoch?: number }>;
  indexGetsUsed: number;
  sourceGetsUsed: number;
  catalogCallsUsed: number;
  reason?: string;
};

export type ResearchStepDecisionOutput =
  | ResearchDecisionV1
  | {
      ok: boolean;
      decision?: ResearchDecisionV1;
      callsUsed?: number;
      inputTokens?: number;
      outputTokens?: number;
      inferenceWorkflowEpoch?: number;
      uncertain?: boolean;
      reason?: string;
    };

export type ResearchGraphExecutionContext = {
  signal: AbortSignal;
  physicalCallsPerTurn?: 1 | 2 | ((state: ResearchGraphStateValue) => 1 | 2);
  deadlineAt?: number;
  checkFence?: () => Promise<{ ok: true } | { ok: false; status: 'FENCED' | 'EXPIRED'; reason: string }>;
  onCheckpoint?: (snapshot: ResearchGraphStateValue) => Promise<void>;
  planStep: (args: {
    goal: string;
    language: 'vi' | 'en';
    researchMode: ResearchPlanV2['researchMode'];
    constraints?: ResearchGraphInput['constraints'];
    budget: ResearchBudgetProjection;
    stepOrdinal?: number;
  }) => Promise<{
    ok: boolean;
    plan?: ResearchPlanV2;
    callsUsed?: number;
    inputTokens?: number;
    outputTokens?: number;
    inferenceWorkflowEpoch?: number;
    uncertain?: boolean;
    reason?: string;
  }>;
  executeToolAction: (
    action: ResearchToolActionV1,
    state: ResearchGraphStateValue,
    stepOrdinal?: number,
  ) => Promise<ResearchToolExecutionResult>;
  decideStep: (
    observation: ResearchObservationV1,
    state: ResearchGraphStateValue,
    stepOrdinal?: number,
  ) => Promise<ResearchStepDecisionOutput>;
  synthStep: (args: {
    plan: ResearchPlanV2;
    evidence: ResearchEvidenceV1[];
    observation: ResearchObservationV1 | null;
    constraints?: ResearchGraphInput['constraints'];
    stepOrdinal?: number;
  }) => Promise<{
    ok: boolean;
    result?: ResearchResultV1;
    callsUsed?: number;
    inputTokens?: number;
    outputTokens?: number;
    inferenceWorkflowEpoch?: number;
    uncertain?: boolean;
    reason?: string;
  }>;
};

export function normalizeActionFingerprint(action: ResearchToolActionV1): string {
  if (action.kind === 'SEARCH_INDEX') {
    return `SEARCH_INDEX:${action.query.trim().toLowerCase()}:${[...action.publisherFamilies].sort().join(',')}`;
  }
  if (action.kind === 'READ_SOURCE') {
    return `READ_SOURCE:${[...action.candidateIds].sort().join(',')}`;
  }
  return `READ_CATALOG:${action.query.trim().toLowerCase()}`;
}

function resolveCallsPerTurn(
  ctx: ResearchGraphExecutionContext,
  state: ResearchGraphStateValue,
  fallbackWhenUnset: 1 | 2,
): 1 | 2 {
  if (typeof ctx.physicalCallsPerTurn === 'function') {
    return ctx.physicalCallsPerTurn(state);
  }
  return ctx.physicalCallsPerTurn ?? fallbackWhenUnset;
}

function canDecideAndSynthesize(state: ResearchGraphStateValue, ctx: ResearchGraphExecutionContext): boolean {
  const budget = state.budgetProjection;
  const callsPerTurn = resolveCallsPerTurn(ctx, state, state.inferenceWorkflowEpoch >= 2 ? 1 : 2);
  const minOutput =
    state.inferenceWorkflowEpoch >= 2
      ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens + 2_500
      : RESEARCH_GRAPH_BOUNDS.decideOutputTokens + RESEARCH_GRAPH_BOUNDS.synthOutputTokens;
  return !state.adaptationUsed
    && hasSynthesisHeadroom(ctx, RESEARCH_GRAPH_BOUNDS.decideTimeoutMs)
    && budget.remainingPhysicalCalls >= 2 * callsPerTurn
    && budget.remainingModelTurns >= 2
    && budget.remainingInputTokens > 0
    && budget.remainingOutputTokens >= minOutput;
}

function hasSynthesisHeadroom(ctx: ResearchGraphExecutionContext, extraMs: number): boolean {
  const settlementReserveMs = 5_000;
  return ctx.deadlineAt === undefined
    || ctx.deadlineAt - Date.now() >= extraMs + RESEARCH_GRAPH_BOUNDS.synthTimeoutMs + settlementReserveMs;
}

function dedupeEvidence(items: readonly ResearchEvidenceV1[]): ResearchEvidenceV1[] {
  const seenIdentity = new Set<string>();
  const out: ResearchEvidenceV1[] = [];
  for (const ev of items) {
    const canonicalKey = `${ev.sourceKind}:${ev.normalizedUrl ?? ev.entityId ?? ev.locator}:${ev.contentHash}`;
    if (seenIdentity.has(canonicalKey)) continue;
    seenIdentity.add(canonicalKey);
    out.push(ev);
    if (out.length >= RESEARCH_GRAPH_BOUNDS.maxSources) break;
  }
  return out;
}

function buildPartialResult(
  language: 'vi' | 'en',
  summary: string,
  limitation: string,
  evidence: readonly ResearchEvidenceV1[],
  status: 'PARTIAL' | 'INSUFFICIENT_EVIDENCE' = 'PARTIAL',
  nextCheck?: string,
): ResearchResultV1 {
  return {
    version: 1,
    status,
    summary,
    findings: [],
    sources: evidence.slice(0, RESEARCH_GRAPH_BOUNDS.maxSources).map((ev) => ({
      evidenceId: ev.evidenceId,
      publisherKey: ev.publisherKey,
      title: ev.title,
      ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
      ...(ev.entityId ? { entityId: ev.entityId } : {}),
      retrievedAt: ev.retrievedAt,
      ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
      rightsRef: ev.rightsRef,
    })),
    conflicts: [],
    limitations: [limitation],
    ...(nextCheck ? { nextCheck } : {}),
    asOf: new Date().toISOString(),
  };
}

function validateToolActionAgainstState(
  rawAction: unknown,
  state: ResearchGraphStateValue,
): { ok: true; action: ResearchToolActionV1; fingerprint: string } | { ok: false; reason: string } {
  const parsed = researchToolActionV1Schema.safeParse(rawAction);
  if (!parsed.success) {
    return { ok: false, reason: 'INVALID_ACTION_REJECTED' };
  }
  const action = parsed.data;
  const allowedQuestions = new Set((state.researchPlan?.subQuestions ?? []).map((q) => q.questionId));
  if (allowedQuestions.size > 0 && action.questionIds.some((id) => !allowedQuestions.has(id))) {
    return { ok: false, reason: 'INVALID_ACTION_REJECTED' };
  }
  const fingerprint = normalizeActionFingerprint(action);
  if (state.actionHistory.includes(fingerprint)) {
    return { ok: false, reason: 'DUPLICATE_ACTION_REJECTED' };
  }
  if (action.kind === 'SEARCH_INDEX') {
    if (state.budgetProjection.remainingIndexGets <= 0) {
      return { ok: false, reason: 'BUDGET_EXHAUSTED' };
    }
    const allowedPublishers = new Set(state.researchPlan?.publisherFamilies ?? []);
    if (allowedPublishers.size > 0 && action.publisherFamilies.some((fam) => !allowedPublishers.has(fam))) {
      return { ok: false, reason: 'INVALID_ACTION_REJECTED' };
    }
  } else if (action.kind === 'READ_SOURCE') {
    if (state.budgetProjection.remainingSourceGets < action.candidateIds.length) {
      return { ok: false, reason: 'BUDGET_EXHAUSTED' };
    }
    const issued = new Map(state.candidateRefs.map((c) => [c.candidateId, c]));
    for (const cid of action.candidateIds) {
      const ref = issued.get(cid);
      if (!ref || ref.epoch !== state.workflowEpoch) {
        return { ok: false, reason: 'INVALID_ACTION_REJECTED' };
      }
    }
  } else if (action.kind === 'READ_CATALOG') {
    if (state.budgetProjection.remainingCatalogCalls <= 0) {
      return { ok: false, reason: 'BUDGET_EXHAUSTED' };
    }
  }
  return { ok: true, action, fingerprint };
}

function missingRequestedVersion(question: string, evidence: readonly ResearchEvidenceV1[]): boolean | undefined {
  const requested = [...question.toLowerCase().matchAll(
    /\b(?:(postgres(?:ql)?|pg|wcag)\s+|version\s+|v)(\d{1,2}(?:\.\d{1,2})?)\b/gu,
  )];
  if (requested.length === 0) return undefined;
  return requested.some(([, subject, version]) => {
    const publisher = subject === 'wcag' ? 'w3c-standards' : subject ? 'postgresql-docs' : undefined;
    return !evidence.some(item => (!publisher || item.publisherKey === publisher)
      && item.publishedAtOrVersion?.toLowerCase().replace(/^v/u, '') === version);
  });
}

function deriveObservation(
  state: ResearchGraphStateValue,
  catalogStatus: ResearchObservationV1['catalogStatus'],
  failureReason?: string,
): ResearchObservationV1 {
  const plan = state.researchPlan;
  const subQuestions = plan?.subQuestions ?? [];
  const evidence = state.evidenceRefs;
  const supported = new Set<string>();
  const conflicts: string[] = [];

  for (const sq of subQuestions) {
    if (sq.desiredEvidenceKind === 'CATALOG_PUBLIC') {
      if (evidence.some((e) => e.sourceKind === 'NEXEDU_PUBLIC')) supported.add(sq.questionId);
      continue;
    }
    const sqTokens = sq.question
      .toLowerCase()
      .split(/[^a-z0-9_]+/u)
      .filter((t) => t.length >= 2);
    const versionGap = missingRequestedVersion(sq.question, evidence);
    const matched = versionGap !== undefined
      ? !versionGap
      : evidence.some((ev) => {
      const hay = `${ev.title} ${ev.normalizedUrl ?? ''} ${ev.publishedAtOrVersion ?? ''} ${ev.excerpt ?? ''}`.toLowerCase();
      return sqTokens.some((t) => hay.includes(t));
    });
    if (matched) supported.add(sq.questionId);
  }

  const missingQuestionIds = subQuestions.filter((sq) => !supported.has(sq.questionId)).map((sq) => sq.questionId);
  const evidenceIds = evidence.map((e) => e.evidenceId);
  const unconsumedCandidates = state.candidateRefs
    .filter((c) => c.epoch === state.workflowEpoch && !evidence.some((e) => e.normalizedUrl === c.normalizedUrl))
    .map((c) => c.candidateId)
    .slice(0, 24);

  return researchObservationV1Schema.parse({
    evidenceIds,
    supportedQuestionIds: [...supported].slice(0, RESEARCH_GRAPH_BOUNDS.maxActionQuestionIds),
    missingQuestionIds: missingQuestionIds.slice(0, RESEARCH_GRAPH_BOUNDS.maxActionQuestionIds),
    conflicts: conflicts.slice(0, 6),
    catalogStatus,
    availableCandidateIds: unconsumedCandidates,
    remainingCalls: state.budgetProjection.remainingPhysicalCalls,
    remainingIndexGets: state.budgetProjection.remainingIndexGets,
    remainingSourceGets: state.budgetProjection.remainingSourceGets,
    ...(failureReason ? { failureReason } : {}),
  });
}

@Injectable()
export class ResearchGraphService {
  private readonly compiledGraph;
  private readonly compiledWithCheckpointer = false;

  constructor() {
    this.compiledGraph = this.buildGraph();
  }

  isCompiledWithoutCheckpointer(): boolean {
    return !this.compiledWithCheckpointer;
  }

  private getContext(config?: LangGraphRunnableConfig): ResearchGraphExecutionContext {
    const ctx = (config as { context?: ResearchGraphExecutionContext } | undefined)?.context;
    if (!ctx) {
      throw new Error('RESEARCH_GRAPH_CONTEXT_REQUIRED');
    }
    return ctx;
  }

  private async checkRuntimeFence(ctx: ResearchGraphExecutionContext): Promise<{ ok: true } | { terminalStatus: 'FENCED' | 'EXPIRED'; stopReason: string }> {
    if (ctx.signal.aborted) {
      return { terminalStatus: 'FENCED', stopReason: 'ABORTED' };
    }
    if (ctx.checkFence) {
      const fence = await ctx.checkFence();
      if (!fence.ok) {
        return { terminalStatus: fence.status, stopReason: fence.reason };
      }
    }
    return { ok: true };
  }

  private buildGraph() {
    const graph = new StateGraph(ResearchGraphState)
      .addNode('load', async (state, config) => {
        const ctx = this.getContext(config);
        const parsed = researchGraphInputSchema.safeParse({
          taskId: state.taskId,
          engineVersion: state.engineVersion,
          workflowEpoch: state.workflowEpoch,
          inferenceWorkflowEpoch: state.inferenceWorkflowEpoch,
          cursor: state.cursor,
          logicalStepOrdinal: state.logicalStepOrdinal,
          adaptationUsed: state.adaptationUsed,
          goal: state.goal,
          language: state.language,
          researchMode: state.researchMode,
          ...(state.constraints !== undefined ? { constraints: state.constraints } : {}),
          ...(state.versionConstraint !== undefined ? { versionConstraint: state.versionConstraint } : {}),
          researchPlan: state.researchPlan,
          pendingActions: state.pendingActions,
          actionHistory: state.actionHistory,
          candidateRefs: state.candidateRefs,
          evidenceRefs: state.evidenceRefs,
          observation: state.observation,
          lastDecision: state.lastDecision,
          budgetProjection: state.budgetProjection,
          ...(state.pendingIntentRef !== undefined ? { pendingIntentRef: state.pendingIntentRef } : {}),
          ...(state.stopReason !== undefined ? { stopReason: state.stopReason } : {}),
          terminalStatus: state.terminalStatus,
          resultCandidate: state.resultCandidate,
        });

        const traceEntry = { node: 'load', cursor: state.cursor, stepOrdinal: state.logicalStepOrdinal };
        if (!parsed.success) {
          return {
            terminalStatus: 'FENCED' as const,
            stopReason: 'INVALID_CHECKPOINT',
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const fence = await this.checkRuntimeFence(ctx);
        if (!('ok' in fence)) {
          return {
            terminalStatus: fence.terminalStatus,
            stopReason: fence.stopReason,
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const evidenceRefs = state.evidenceRefs.filter(item => isResearchEvidenceProviderExportable(item));
        if (
          state.cursor !== 'VALIDATE' &&
          state.cursor !== 'TERMINAL' &&
          (state.budgetProjection.remainingPhysicalCalls <= 0 || state.budgetProjection.remainingModelTurns <= 0)
        ) {
          return {
            terminalStatus: 'PARTIAL' as const,
            evidenceRefs,
            stopReason: 'BUDGET_EXHAUSTED',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              state.language === 'vi'
                ? 'Ngân sách xử lý cho lượt nghiên cứu này đã hết.'
                : 'Execution budget for this research run is exhausted.',
              'Ngân sách mô hình hoặc lượt gọi đã đạt giới hạn cho phép.',
              evidenceRefs,
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        return {
          evidenceRefs,
          nodeTrace: [...state.nodeTrace, traceEntry],
        };
      })
      .addNode('plan', async (state, config) => {
        const ctx = this.getContext(config);
        const fence = await this.checkRuntimeFence(ctx);
        const traceEntry = { node: 'plan', cursor: 'PLAN', stepOrdinal: state.logicalStepOrdinal + 1 };
        if (!('ok' in fence)) {
          return {
            terminalStatus: fence.terminalStatus,
            stopReason: fence.stopReason,
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const planRes = await ctx.planStep({
          goal: state.goal,
          language: state.language,
          researchMode: state.researchMode,
          ...(state.constraints !== undefined ? { constraints: state.constraints } : {}),
          ...(state.versionConstraint !== undefined ? { versionConstraint: state.versionConstraint } : {}),
          budget: state.budgetProjection,
          stepOrdinal: state.logicalStepOrdinal,
        });

        if (planRes.uncertain) {
          return {
            logicalStepOrdinal: state.logicalStepOrdinal,
            terminalStatus: 'FENCED' as const,
            stopReason: 'PROVIDER_OUTCOME_UNCERTAIN',
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const callsUsed = Math.max(1, planRes.callsUsed ?? 1);
        const nextEpoch = planRes.inferenceWorkflowEpoch !== undefined
          ? Math.max(state.inferenceWorkflowEpoch, planRes.inferenceWorkflowEpoch)
          : state.inferenceWorkflowEpoch;
        const nextBudget: ResearchBudgetProjection = {
          ...state.budgetProjection,
          remainingPhysicalCalls: Math.max(0, state.budgetProjection.remainingPhysicalCalls - callsUsed),
          remainingModelTurns: Math.max(0, state.budgetProjection.remainingModelTurns - 1),
          remainingInputTokens: Math.max(0, state.budgetProjection.remainingInputTokens - (planRes.inputTokens ?? 0)),
          remainingOutputTokens: Math.max(0, state.budgetProjection.remainingOutputTokens - (planRes.outputTokens ?? 0)),
        };

        const parsedPlan = planRes.ok ? researchPlanV2Schema.safeParse(planRes.plan) : null;
        if (!parsedPlan || !parsedPlan.success) {
          const isProviderFailure = !planRes.ok
            && ['PROVIDER_UNAVAILABLE', 'PROVIDER_QUOTA', 'UNAVAILABLE', 'QUOTA_EXCEEDED'].includes(planRes.reason ?? '');
          const normalizedStopReason = planRes.reason === 'QUOTA_EXCEEDED'
            ? 'PROVIDER_QUOTA'
            : planRes.reason === 'UNAVAILABLE'
              ? 'PROVIDER_UNAVAILABLE'
              : (planRes.reason ?? 'PLAN_FAILED');
          return {
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            budgetProjection: nextBudget,
            terminalStatus: 'PARTIAL' as const,
            stopReason: normalizedStopReason,
            cursor: 'TERMINAL',
            resultCandidate: isProviderFailure && state.evidenceRefs.length === 0
              ? null
              : buildPartialResult(
                  state.language,
                  state.language === 'vi'
                    ? 'Không thể lập kế hoạch nghiên cứu hợp lệ trong giới hạn hiện tại.'
                    : 'Unable to produce a valid research plan within current bounds.',
                  'Bước lập kế hoạch nghiên cứu không đạt schema hợp lệ.',
                  state.evidenceRefs,
                ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const plan = parsedPlan.data;
        if (plan.clarificationNeeded && plan.clarificationPrompt) {
          return {
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            researchPlan: plan,
            budgetProjection: nextBudget,
            terminalStatus: 'PARTIAL' as const,
            stopReason: 'CLARIFICATION_NEEDED',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              plan.clarificationPrompt,
              'Cần làm rõ thêm ràng buộc trước khi thu thập nguồn.',
              [],
              'PARTIAL',
              plan.clarificationPrompt,
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        if (plan.insufficientReason) {
          return {
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            researchPlan: plan,
            budgetProjection: nextBudget,
            terminalStatus: 'PARTIAL' as const,
            stopReason: 'INSUFFICIENT_EVIDENCE',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              plan.insufficientReason,
              'Mục tiêu nằm ngoài phạm vi nguồn công khai được phê duyệt.',
              [],
              'INSUFFICIENT_EVIDENCE',
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const nextPatch = {
          logicalStepOrdinal: state.logicalStepOrdinal + 1,
          inferenceWorkflowEpoch: nextEpoch,
          researchPlan: plan,
          pendingActions: plan.initialActions.slice(0, RESEARCH_GRAPH_BOUNDS.maxInitialActions),
          budgetProjection: nextBudget,
          cursor: 'ACT',
          nodeTrace: [...state.nodeTrace, traceEntry],
        };
        await ctx.onCheckpoint?.({ ...state, ...nextPatch });
        return nextPatch;
      })
      .addNode('act', async (state, config) => {
        const ctx = this.getContext(config);
        const fence = await this.checkRuntimeFence(ctx);
        if (!('ok' in fence)) {
          return {
            terminalStatus: fence.terminalStatus,
            stopReason: fence.stopReason,
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, { node: 'act', cursor: 'ACT', stepOrdinal: state.logicalStepOrdinal + 1 }],
          };
        }

        let currentState = { ...state };
        let stepOrdinal = state.logicalStepOrdinal;
        let nextEvidence = [...state.evidenceRefs];
        let nextCandidates = [...state.candidateRefs];
        let nextHistory = [...state.actionHistory];
        let nextBudget = { ...state.budgetProjection };
        let lastToolKind: string | undefined;
        let lastStopReason: string | undefined = state.stopReason;
        let lastCatalogToolStatus = state.lastCatalogToolStatus;
        let lastFailureReason = state.lastFailureReason;

        for (let idx = 0; idx < state.pendingActions.length; idx += 1) {
          const itemFence = await this.checkRuntimeFence(ctx);
          if (!('ok' in itemFence)) {
            return {
              logicalStepOrdinal: stepOrdinal,
              pendingActions: state.pendingActions.slice(idx),
              actionHistory: nextHistory,
              candidateRefs: nextCandidates,
              evidenceRefs: nextEvidence,
              budgetProjection: nextBudget,
              terminalStatus: itemFence.terminalStatus,
              stopReason: itemFence.stopReason,
              lastCatalogToolStatus,
              lastFailureReason,
              cursor: 'TERMINAL',
              nodeTrace: [
                ...state.nodeTrace,
                { node: 'act', cursor: 'ACT', stepOrdinal, ...(lastToolKind ? { toolKind: lastToolKind } : {}) },
              ],
            };
          }

          const rawAction = state.pendingActions[idx]!;
          const check = validateToolActionAgainstState(rawAction, {
            ...currentState,
            evidenceRefs: nextEvidence,
            candidateRefs: nextCandidates,
            actionHistory: nextHistory,
            budgetProjection: nextBudget,
          });
          if (!check.ok) {
            lastStopReason = check.reason;
            continue;
          }
          if (state.adaptationUsed && !hasSynthesisHeadroom(ctx, 3 * RESEARCH_GRAPH_BOUNDS.readTimeoutMs)) {
            lastStopReason = 'SYNTHESIS_DEADLINE_RESERVE';
            break;
          }
          const action = check.action;
          lastToolKind = action.kind;
          stepOrdinal += 1;
          nextHistory = [...nextHistory, check.fingerprint];

          const toolRes = await ctx.executeToolAction(action, currentState, stepOrdinal);
          nextBudget = {
            ...nextBudget,
            remainingIndexGets: Math.max(0, nextBudget.remainingIndexGets - toolRes.indexGetsUsed),
            remainingSourceGets: Math.max(0, nextBudget.remainingSourceGets - toolRes.sourceGetsUsed),
            remainingCatalogCalls: Math.max(0, nextBudget.remainingCatalogCalls - toolRes.catalogCallsUsed),
          };
          if (action.kind === 'READ_CATALOG') {
            lastCatalogToolStatus = toolRes.status;
          }
          if (toolRes.status === 'UNAVAILABLE' || toolRes.status === 'DENIED' || toolRes.status === 'STALE') {
            lastFailureReason = toolRes.reason ?? toolRes.status;
          }
          nextEvidence = dedupeEvidence([...nextEvidence, ...toolRes.evidence].filter(item => isResearchEvidenceProviderExportable(item)));
          const seenCand = new Set(nextCandidates.map((c) => c.candidateId));
          for (const c of toolRes.candidates) {
            if (!seenCand.has(c.candidateId)) {
              seenCand.add(c.candidateId);
              nextCandidates.push({
                ...c,
                epoch: c.epoch ?? state.workflowEpoch,
              });
            }
          }
          currentState = {
            ...currentState,
            logicalStepOrdinal: stepOrdinal,
            pendingActions: state.pendingActions.slice(idx + 1),
            evidenceRefs: nextEvidence,
            candidateRefs: nextCandidates,
            actionHistory: nextHistory,
            budgetProjection: nextBudget,
            lastCatalogToolStatus,
            lastFailureReason,
          };
          await ctx.onCheckpoint?.(currentState);
        }

        const actPatch = {
          logicalStepOrdinal: stepOrdinal,
          pendingActions: [],
          actionHistory: nextHistory,
          candidateRefs: nextCandidates,
          evidenceRefs: nextEvidence,
          budgetProjection: nextBudget,
          lastCatalogToolStatus,
          lastFailureReason,
          cursor: 'OBSERVE',
          ...(lastStopReason ? { stopReason: lastStopReason } : {}),
          nodeTrace: [
            ...state.nodeTrace,
            { node: 'act', cursor: 'ACT', stepOrdinal, ...(lastToolKind ? { toolKind: lastToolKind } : {}) },
          ],
        };
        await ctx.onCheckpoint?.({ ...state, ...actPatch });
        return actPatch;
      })
      .addNode('observe', async (state, config) => {
        const ctx = this.getContext(config);
        const hadCatalog =
          state.actionHistory.some((h) => h.startsWith('READ_CATALOG:')) ||
          state.evidenceRefs.some((e) => e.sourceKind === 'NEXEDU_PUBLIC') ||
          state.lastCatalogToolStatus !== undefined;
        const catalogStatus: ResearchObservationV1['catalogStatus'] = !hadCatalog
          ? 'NOT_REQUESTED'
          : state.lastCatalogToolStatus === 'UNAVAILABLE' || state.lastCatalogToolStatus === 'DENIED'
            ? 'UNAVAILABLE'
            : state.evidenceRefs.some((e) => e.sourceKind === 'NEXEDU_PUBLIC')
              ? 'FOUND'
              : 'MISS';
        const failureReason = state.lastFailureReason ?? state.stopReason;
        const observation = deriveObservation(state, catalogStatus, failureReason);
        const nextPatch = {
          observation,
          cursor: canDecideAndSynthesize(state, ctx) ? 'DECIDE' : 'SYNTHESIZE',
          nodeTrace: [...state.nodeTrace, { node: 'observe', cursor: 'OBSERVE', stepOrdinal: state.logicalStepOrdinal }],
        };
        await ctx.onCheckpoint?.({ ...state, ...nextPatch });
        return nextPatch;
      })
      .addNode('decide', async (state, config) => {
        const ctx = this.getContext(config);
        const fence = await this.checkRuntimeFence(ctx);
        const traceEntry = { node: 'decide', cursor: 'DECIDE', stepOrdinal: state.logicalStepOrdinal + 1 };
        if (!('ok' in fence)) {
          return {
            terminalStatus: fence.terminalStatus,
            stopReason: fence.stopReason,
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const checkpointForSynthesis = async (patch: Partial<ResearchGraphStateValue>) => {
          const nextPatch = {
            ...patch,
            cursor: 'SYNTHESIZE' as const,
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
          await ctx.onCheckpoint?.({ ...state, ...nextPatch });
          return nextPatch;
        };

        if (!state.observation || !canDecideAndSynthesize(state, ctx)) {
          return checkpointForSynthesis({
            stopReason: state.observation ? 'SYNTH_BUDGET_RESERVED' : 'MISSING_OBSERVATION',
          });
        }

        const rawOut = await ctx.decideStep(state.observation, state, state.logicalStepOrdinal);
        const isEnvelope =
          rawOut !== null &&
          typeof rawOut === 'object' &&
          !Array.isArray(rawOut) &&
          'ok' in (rawOut as Record<string, unknown>);
        const envelope = isEnvelope
          ? (rawOut as Exclude<ResearchStepDecisionOutput, ResearchDecisionV1>)
          : { ok: true, decision: rawOut as ResearchDecisionV1, callsUsed: 1 };

        if (envelope.uncertain) {
          return {
            logicalStepOrdinal: state.logicalStepOrdinal,
            terminalStatus: 'FENCED' as const,
            stopReason: 'PROVIDER_OUTCOME_UNCERTAIN',
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const callsUsed = Math.max(1, envelope.callsUsed ?? 1);
        const nextEpoch = envelope.inferenceWorkflowEpoch !== undefined
          ? Math.max(state.inferenceWorkflowEpoch, envelope.inferenceWorkflowEpoch)
          : state.inferenceWorkflowEpoch;
        const nextBudget: ResearchBudgetProjection = {
          ...state.budgetProjection,
          remainingPhysicalCalls: Math.max(0, state.budgetProjection.remainingPhysicalCalls - callsUsed),
          remainingModelTurns: Math.max(0, state.budgetProjection.remainingModelTurns - 1),
          remainingInputTokens: Math.max(0, state.budgetProjection.remainingInputTokens - (envelope.inputTokens ?? 0)),
          remainingOutputTokens: Math.max(0, state.budgetProjection.remainingOutputTokens - (envelope.outputTokens ?? 0)),
        };
        const parsed = envelope.ok ? researchDecisionV1Schema.safeParse(envelope.decision) : null;
        if (!parsed || !parsed.success) {
          return checkpointForSynthesis({
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            budgetProjection: nextBudget,
            stopReason: envelope.reason ?? 'INVALID_DECISION_STOP',
          });
        }

        const decision = parsed.data;
        if (decision.kind === 'CLARIFY') {
          return {
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            lastDecision: decision,
            budgetProjection: nextBudget,
            terminalStatus: 'PARTIAL' as const,
            stopReason: 'CLARIFICATION_NEEDED',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              decision.question,
              'Cần người dùng làm rõ thêm thông tin trước khi chốt kết luận.',
              state.evidenceRefs,
              'PARTIAL',
              decision.question,
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }
        if (decision.kind === 'INSUFFICIENT') {
          return {
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            lastDecision: decision,
            budgetProjection: nextBudget,
            terminalStatus: 'PARTIAL' as const,
            stopReason: 'INSUFFICIENT_EVIDENCE',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              decision.reason,
              'Bằng chứng thu thập được chưa đủ để đưa ra khuyến nghị tin cậy.',
              state.evidenceRefs,
              'INSUFFICIENT_EVIDENCE',
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }
        if (decision.kind === 'FINISH') {
          return checkpointForSynthesis({
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            lastDecision: decision,
            budgetProjection: nextBudget,
          });
        }

        // READ_ACTION: block 2nd adaptation, verify action is valid, distinct, and within remaining read caps before routing to act
        if (state.adaptationUsed) {
          return checkpointForSynthesis({
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            lastDecision: decision,
            budgetProjection: nextBudget,
            stopReason: 'ADAPTATION_BUDGET_EXHAUSTED',
          });
        }
        const actionCheck = validateToolActionAgainstState(decision.action, state);
        if (!actionCheck.ok) {
          return checkpointForSynthesis({
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            inferenceWorkflowEpoch: nextEpoch,
            lastDecision: decision,
            budgetProjection: nextBudget,
            stopReason: actionCheck.reason,
          });
        }

        const nextPatch = {
          logicalStepOrdinal: state.logicalStepOrdinal + 1,
          inferenceWorkflowEpoch: nextEpoch,
          lastDecision: decision,
          adaptationUsed: true,
          pendingActions: [actionCheck.action],
          budgetProjection: nextBudget,
          cursor: 'ACT',
          nodeTrace: [...state.nodeTrace, traceEntry],
        };
        await ctx.onCheckpoint?.({ ...state, ...nextPatch });
        return nextPatch;
      })
      .addNode('synthesize', async (state, config) => {
        const ctx = this.getContext(config);
        const fence = await this.checkRuntimeFence(ctx);
        const traceEntry = { node: 'synthesize', cursor: 'SYNTHESIZE', stepOrdinal: state.logicalStepOrdinal + 1 };
        if (!('ok' in fence)) {
          return {
            terminalStatus: fence.terminalStatus,
            stopReason: fence.stopReason,
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const evidenceRefs = state.evidenceRefs.filter(item => isResearchEvidenceProviderExportable(item));
        if (evidenceRefs.length === 0) {
          return {
            evidenceRefs,
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            stopReason: 'INSUFFICIENT_EVIDENCE',
            resultCandidate: buildPartialResult(
              state.language,
              state.language === 'vi'
                ? 'Chưa tìm thấy nguồn công khai được phê duyệt đủ bằng chứng cho yêu cầu này.'
                : 'No approved public sources yielded sufficient verified evidence.',
              'Không có bằng chứng hợp lệ từ nguồn được phép.',
              [],
              'INSUFFICIENT_EVIDENCE',
            ),
            cursor: 'VALIDATE',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const synthCallsPerTurn = resolveCallsPerTurn(ctx, state, 1);
        const minSynthOutput = state.inferenceWorkflowEpoch >= 2 ? 2_500 : RESEARCH_GRAPH_BOUNDS.synthOutputTokens;
        if (!state.researchPlan
          || state.budgetProjection.remainingPhysicalCalls < synthCallsPerTurn
          || state.budgetProjection.remainingModelTurns <= 0
          || state.budgetProjection.remainingInputTokens <= 0
          || state.budgetProjection.remainingOutputTokens < minSynthOutput) {
          return {
            evidenceRefs,
            logicalStepOrdinal: state.logicalStepOrdinal + 1,
            stopReason: 'BUDGET_EXHAUSTED',
            resultCandidate: buildPartialResult(
              state.language,
              state.language === 'vi'
                ? `Đã thu thập ${evidenceRefs.length} nguồn xác minh nhưng hết ngân sách tổng hợp.`
                : `Collected ${evidenceRefs.length} verified sources, but synthesis budget exhausted.`,
              'Hết ngân sách cho lượt tổng hợp cuối.',
              evidenceRefs,
            ),
            cursor: 'VALIDATE',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const synthRes = await ctx.synthStep({
          plan: state.researchPlan,
          evidence: evidenceRefs,
          observation: state.observation,
          ...(state.constraints !== undefined ? { constraints: state.constraints } : {}),
          stepOrdinal: state.logicalStepOrdinal,
        });
        if (synthRes.uncertain) {
          return {
            evidenceRefs,
            logicalStepOrdinal: state.logicalStepOrdinal,
            terminalStatus: 'FENCED' as const,
            stopReason: 'PROVIDER_OUTCOME_UNCERTAIN',
            cursor: 'TERMINAL',
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }
        const callsUsed = Math.max(1, synthRes.callsUsed ?? 1);
        const nextEpoch = synthRes.inferenceWorkflowEpoch !== undefined
          ? Math.max(state.inferenceWorkflowEpoch, synthRes.inferenceWorkflowEpoch)
          : state.inferenceWorkflowEpoch;
        const nextBudget: ResearchBudgetProjection = {
          ...state.budgetProjection,
          remainingPhysicalCalls: Math.max(0, state.budgetProjection.remainingPhysicalCalls - callsUsed),
          remainingModelTurns: Math.max(0, state.budgetProjection.remainingModelTurns - 1),
          remainingInputTokens: Math.max(0, state.budgetProjection.remainingInputTokens - (synthRes.inputTokens ?? 0)),
          remainingOutputTokens: Math.max(0, state.budgetProjection.remainingOutputTokens - (synthRes.outputTokens ?? 0)),
        };

        const safeSynthesisLimitation = state.language === 'vi'
          ? 'Không thể hoàn tất bước tổng hợp tự động do nhà cung cấp AI tạm thời gián đoạn; chỉ hiển thị các nguồn đã xác minh.'
          : 'Automated synthesis could not complete because the AI provider was temporarily unavailable; only verified sources are shown.';
        const nextPatch = {
          evidenceRefs,
          logicalStepOrdinal: state.logicalStepOrdinal + 1,
          inferenceWorkflowEpoch: nextEpoch,
          budgetProjection: nextBudget,
          resultCandidate: synthRes.ok && synthRes.result
            ? synthRes.result
            : buildPartialResult(
                state.language,
                state.language === 'vi'
                  ? `Đã thu thập ${evidenceRefs.length} nguồn công khai đã xác minh, nhưng bước tổng hợp chưa hoàn tất.`
                  : `Collected ${evidenceRefs.length} verified public sources, but synthesis did not complete.`,
                safeSynthesisLimitation,
                evidenceRefs,
              ),
          ...(!synthRes.ok ? { stopReason: synthRes.reason ?? 'SYNTHESIS_FALLBACK' } : {}),
          cursor: 'VALIDATE',
          nodeTrace: [...state.nodeTrace, traceEntry],
        };
        await ctx.onCheckpoint?.({ ...state, ...nextPatch });
        return nextPatch;
      })
      .addNode('validate', async (state) => {
        const traceEntry = { node: 'validate', cursor: 'VALIDATE', stepOrdinal: state.logicalStepOrdinal };
        const evidenceRefs = state.evidenceRefs.filter(item => isResearchEvidenceProviderExportable(item));
        const candidate = state.resultCandidate;
        if (!candidate) {
          return {
            terminalStatus: 'PARTIAL' as const,
            evidenceRefs,
            stopReason: state.stopReason ?? 'SYNTHESIS_FALLBACK',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              'Không có kết quả hợp lệ.',
              'Kết quả tổng hợp trống.',
              evidenceRefs,
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const allowedQuestionIds = (state.researchPlan?.subQuestions ?? []).map((q) => q.questionId);
        const validation = validateResearchResult(candidate, evidenceRefs, {
          allowedQuestionIds: allowedQuestionIds.length > 0 ? allowedQuestionIds : ['q1'],
          allowEmptyEvidence: evidenceRefs.length === 0 && candidate.status !== 'COMPLETE',
          ...(state.versionConstraint ? { versionConstraint: state.versionConstraint } : {}),
          researchMode: state.researchMode,
        });

        if (!validation.valid || !validation.normalizedResult) {
          return {
            terminalStatus: 'PARTIAL' as const,
            evidenceRefs,
            stopReason: 'SYNTHESIS_FALLBACK',
            cursor: 'TERMINAL',
            resultCandidate: buildPartialResult(
              state.language,
              state.language === 'vi'
                ? `Đã thu thập ${evidenceRefs.length} nguồn công khai đã xác minh, nhưng kết quả tổng hợp không qua bước kiểm chứng.`
                : `Collected ${evidenceRefs.length} verified sources, but synthesis output failed deterministic validation.`,
              'Kết quả không đạt kiểm chứng tham chiếu bằng chứng.',
              evidenceRefs,
            ),
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }

        const normalized = validation.normalizedResult;
        const hasVersionGap = normalized.status === 'COMPLETE' && state.researchMode === 'TECH_DECISION'
          && state.researchPlan?.subQuestions.some(question => missingRequestedVersion(question.question, evidenceRefs));
        if (hasVersionGap) {
          return {
            terminalStatus: 'PARTIAL' as const,
            stopReason: state.stopReason ?? 'VERSION_EVIDENCE_GAP',
            cursor: 'TERMINAL',
            evidenceRefs,
            resultCandidate: {
              ...normalized,
              status: 'PARTIAL' as const,
              limitations: [
                ...normalized.limitations.slice(0, 7),
                state.language === 'vi'
                  ? 'Bằng chứng từ các nguồn được duyệt chưa bao phủ tất cả phiên bản được hỏi.'
                  : 'The approved evidence does not cover every requested version.',
              ],
            },
            nodeTrace: [...state.nodeTrace, traceEntry],
          };
        }
        const finalStatus = normalized.status === 'COMPLETE' ? ('COMPLETED' as const) : ('PARTIAL' as const);
        return {
          terminalStatus: finalStatus,
          evidenceRefs,
          cursor: 'TERMINAL',
          resultCandidate: normalized,
          nodeTrace: [...state.nodeTrace, traceEntry],
        };
      })
      .addEdge(START, 'load')
      .addConditionalEdges('load', (state) => {
        if (state.terminalStatus || state.cursor === 'TERMINAL') return END;
        switch (state.cursor) {
          case 'PLAN':
            return 'plan';
          case 'ACT':
            return 'act';
          case 'OBSERVE':
            return 'observe';
          case 'DECIDE':
            return 'decide';
          case 'SYNTHESIZE':
            return 'synthesize';
          case 'VALIDATE':
            return 'validate';
          default:
            return END;
        }
      })
      .addConditionalEdges('plan', (state) => {
        if (state.terminalStatus || state.cursor === 'TERMINAL') return END;
        return state.pendingActions.length > 0 ? 'act' : 'observe';
      })
      .addEdge('act', 'observe')
      .addConditionalEdges('observe', (state) => {
        if (state.terminalStatus || state.cursor === 'TERMINAL') return END;
        return state.cursor === 'DECIDE' ? 'decide' : 'synthesize';
      })
      .addConditionalEdges('decide', (state) => {
        if (state.terminalStatus || state.cursor === 'TERMINAL') return END;
        if (state.cursor === 'ACT' && state.pendingActions.length > 0) return 'act';
        return 'synthesize';
      })
      .addConditionalEdges('synthesize', (state) => {
        if (state.terminalStatus || state.cursor === 'TERMINAL') return END;
        return 'validate';
      })
      .addEdge('validate', END);

    return graph.compile({ checkpointer: false });
  }

  async run(
    initialState: Record<string, unknown>,
    context: ResearchGraphExecutionContext,
  ): Promise<ResearchGraphStateValue> {
    if (context.signal.aborted) {
      return {
        ...(initialState as Partial<ResearchGraphStateValue>),
        terminalStatus: 'FENCED',
        stopReason: 'ABORTED',
        cursor: 'TERMINAL',
        nodeTrace: [],
      } as ResearchGraphStateValue;
    }
    try {
      const result = await this.compiledGraph.invoke(initialState as never, {
        signal: context.signal,
        recursionLimit: RESEARCH_GRAPH_BOUNDS.recursionLimit,
        context: context as unknown as Record<string, unknown>,
      });
      return result as ResearchGraphStateValue;
    } catch (error) {
      if (context.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        return {
          ...(initialState as Partial<ResearchGraphStateValue>),
          terminalStatus: 'FENCED',
          stopReason: 'ABORTED',
          cursor: 'TERMINAL',
          nodeTrace: [],
        } as ResearchGraphStateValue;
      }
      throw error;
    }
  }
}
