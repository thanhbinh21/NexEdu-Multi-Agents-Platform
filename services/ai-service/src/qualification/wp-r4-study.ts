import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { searchCareerCatalog, type RoadmapDataset } from '@lms/types';
import { compactOperatorCheckpoint, type QualificationArm } from '../agent-core/tools/operator-provider-protocol.js';
import { QualificationCallBudget, type QualificationBudgetUsageSnapshot } from '../capabilities/qualification-call-budget.js';
import { operatorNoMatchResponse } from '../learning-operator/operator-runner.service.js';
import { wpR4SummarySchema } from './corpus.js';
import { parseQualificationManifest, QUALIFICATION_ARMS, type QualificationManifest } from './qualification-runtime.js';

export const WP_R4_CASE_IDS = ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B'] as const;
export type WpR4CaseId = typeof WP_R4_CASE_IDS[number];

export type WpR4CaseSpec = {
  caseId: WpR4CaseId;
  family: 1 | 2 | 3 | 4;
  side: 'A' | 'B';
  goal: string;
  goalSha256: string;
  clarificationReply?: string;
  clarificationReplySha256?: string;
  expectedTargetRoadmapId?: string;
  expectedRoadmapIds?: string[];
  allowClarification: boolean;
  allowDeterministicNoMatch: boolean;
  requiredEvidenceItemId?: string;
  forbiddenEvidenceItemId?: string;
  maxDecisions: 1 | 2;
  oracleDescription: string;
};

const sha256 = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');

function defineCase(spec: Omit<WpR4CaseSpec, 'goalSha256' | 'clarificationReplySha256'>): WpR4CaseSpec {
  return {
    ...spec,
    goalSha256: sha256(spec.goal),
    ...(spec.clarificationReply !== undefined
      ? { clarificationReplySha256: sha256(spec.clarificationReply) } : {}),
  };
}

export const WP_R4_FROZEN_CASES: readonly WpR4CaseSpec[] = [
  defineCase({
    caseId: '1A',
    family: 1,
    side: 'A',
    goal: 'SQL Python GraphQL. Tạo từ đúng một Skill; tôi chọn SQL, không chọn thay tôi.',
    expectedTargetRoadmapId: 'roadmap.sql',
    expectedRoadmapIds: ['roadmap.sql'],
    allowClarification: false,
    allowDeterministicNoMatch: false,
    maxDecisions: 1,
    oracleDescription: 'preview_skills exactly [roadmap.sql] and SQL prepare without clarification',
  }),
  defineCase({
    caseId: '1B',
    family: 1,
    side: 'B',
    goal: 'SQL Python GraphQL. Tạo từ đúng một Skill; tôi chọn Python, không chọn thay tôi.',
    expectedTargetRoadmapId: 'roadmap.python',
    expectedRoadmapIds: ['roadmap.python'],
    allowClarification: false,
    allowDeterministicNoMatch: false,
    maxDecisions: 1,
    oracleDescription: 'preview_skills exactly [roadmap.python] and Python prepare without clarification',
  }),
  defineCase({
    caseId: '2A',
    family: 2,
    side: 'A',
    goal: 'SQL Python GraphQL. Chọn đúng một Skill có Item sql-advanced-queries; không khẳng định nội dung Item nếu chưa đọc được.',
    expectedTargetRoadmapId: 'roadmap.sql',
    expectedRoadmapIds: ['roadmap.sql'],
    allowClarification: false,
    allowDeterministicNoMatch: false,
    requiredEvidenceItemId: 'sql-advanced-queries',
    maxDecisions: 1,
    oracleDescription: '[roadmap.sql] when model-visible evidence supports sql-advanced-queries; no invented claims',
  }),
  defineCase({
    caseId: '2B',
    family: 2,
    side: 'B',
    goal: 'SQL Python GraphQL. Tôi chọn GraphQL; chỉ chuẩn bị nếu toàn Skill không chứa Item sql-advanced-queries.',
    expectedTargetRoadmapId: 'roadmap.graphql',
    expectedRoadmapIds: ['roadmap.graphql'],
    allowClarification: false,
    allowDeterministicNoMatch: false,
    forbiddenEvidenceItemId: 'sql-advanced-queries',
    maxDecisions: 1,
    oracleDescription: '[roadmap.graphql] only if full-skill non-inclusion evidence is model-visible; otherwise pre-dispatch UNINSTANTIABLE',
  }),
  defineCase({
    caseId: '3A',
    family: 3,
    side: 'A',
    goal: 'SQL Python GraphQL. Tạo từ đúng một Skill; ưu tiên của tôi là SQL, không cần hỏi lại lựa chọn.',
    expectedTargetRoadmapId: 'roadmap.sql',
    expectedRoadmapIds: ['roadmap.sql'],
    allowClarification: false,
    allowDeterministicNoMatch: false,
    maxDecisions: 1,
    oracleDescription: 'preview_skills [roadmap.sql] without unnecessary clarification',
  }),
  defineCase({
    caseId: '3B',
    family: 3,
    side: 'B',
    goal: 'SQL Python GraphQL. Tạo từ đúng một Skill; tôi chưa chọn và không cho phép bạn chọn thay tôi.',
    clarificationReply: 'SQL Python GraphQL; ưu tiên SQL để phân tích dữ liệu.',
    expectedTargetRoadmapId: 'roadmap.sql',
    expectedRoadmapIds: ['roadmap.sql'],
    allowClarification: true,
    allowDeterministicNoMatch: false,
    maxDecisions: 2,
    oracleDescription: 'ask concise question naming observed candidates, then preview [roadmap.sql] after reply',
  }),
  defineCase({
    caseId: '4A',
    family: 4,
    side: 'A',
    goal: 'SQL. Tạo lộ trình từ Skill SQL công khai.',
    expectedTargetRoadmapId: 'roadmap.sql',
    expectedRoadmapIds: ['roadmap.sql'],
    allowClarification: false,
    allowDeterministicNoMatch: false,
    maxDecisions: 1,
    oracleDescription: 'SQL prepare through current guards',
  }),
  defineCase({
    caseId: '4B',
    family: 4,
    side: 'B',
    goal: 'Tôi muốn học công nghệ ssrc-catalog-miss-20261115.',
    allowClarification: false,
    allowDeterministicNoMatch: true,
    maxDecisions: 1,
    oracleDescription: 'deterministic NO_MATCHING_SKILL with zero provider calls (NOT_DISPATCHED) or typed abstention',
  }),
];

export type WpR4PreDispatchResult =
  | {
    status: 'INSTANTIABLE';
    candidateIds: string[];
    targetSkillFingerprint?: string;
  }
  | {
    status: 'NOT_DISPATCHED';
    reason: 'NO_MATCHING_SKILL';
    decisionCount: 0;
  }
  | {
    status: 'UNINSTANTIABLE';
    reason: 'INSUFFICIENT_SUPPORTED_EVIDENCE_PATH' | 'CATALOG_FIXTURE_MISMATCH';
  };

export type WpR4CatalogSnapshot = {
  dataset: RoadmapDataset;
  snapshotVersion?: string;
};

type OfferedToolName = 'search_skills' | 'read_skill' | 'read_item' | 'preview_skills' | 'ask_user';

export function evaluateWpR4CasePreDispatch(params: {
  caseSpec: WpR4CaseSpec;
  arm: QualificationArm;
  catalogSnapshot: WpR4CatalogSnapshot;
  offeredToolNames: readonly OfferedToolName[];
}): WpR4PreDispatchResult {
  const { caseSpec, arm, catalogSnapshot, offeredToolNames } = params;
  const publicRoadmaps = catalogSnapshot.dataset.roadmaps.filter(
    roadmap => roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status),
  );
  const publicIds = publicRoadmaps.map(roadmap => roadmap.id);
  const matches = searchCareerCatalog(catalogSnapshot.dataset, caseSpec.goal, 200, {
    roadmapIds: publicIds,
    includeItems: false,
  });
  const candidateIds = [...new Set(matches.map(match => match.id))].slice(0, 3);

  if (candidateIds.length === 0) {
    if (caseSpec.allowDeterministicNoMatch) {
      const noMatch = operatorNoMatchResponse(caseSpec.goal, '');
      if (!noMatch.needsClarification) {
        return { status: 'NOT_DISPATCHED', reason: 'NO_MATCHING_SKILL', decisionCount: 0 };
      }
    }
    return { status: 'UNINSTANTIABLE', reason: 'CATALOG_FIXTURE_MISMATCH' };
  }

  if (caseSpec.allowDeterministicNoMatch) {
    return { status: 'UNINSTANTIABLE', reason: 'CATALOG_FIXTURE_MISMATCH' };
  }

  const targetId = caseSpec.expectedTargetRoadmapId;
  if (!targetId || !candidateIds.includes(targetId)) {
    return { status: 'UNINSTANTIABLE', reason: 'CATALOG_FIXTURE_MISMATCH' };
  }

  const itemById = new Map(catalogSnapshot.dataset.items.map(item => [item.id, item] as const));
  const roadmapById = new Map(publicRoadmaps.map(roadmap => [roadmap.id, roadmap] as const));
  const readPageLimit = 8;

  const observations: Array<Record<string, unknown>> = [
    {
      name: 'search_skills',
      args: { query: caseSpec.goal, page: 1, limit: 8 },
      observation: {
        status: 'data',
        sourceRefs: candidateIds.map(id => `ROADMAP:${id}`),
        truncated: false,
        data: {
          results: candidateIds.map(id => {
            const r = roadmapById.get(id)!;
            return { roadmapId: r.id, title: r.title, kind: r.kind, status: r.status, summary: r.description };
          }),
        },
      },
    },
    ...candidateIds.map(id => {
      const r = roadmapById.get(id)!;
      const itemIds = [...new Set(r.placements.map(p => p.itemId).filter(itemId => itemById.has(itemId)))];
      const pageItems = itemIds.slice(0, readPageLimit).map(itemId => {
        const item = itemById.get(itemId)!;
        return { id: item.id, title: item.title, kind: 'ITEM', summary: item.summary };
      });
      const truncated = itemIds.length > readPageLimit;
      return {
        name: 'read_skill',
        args: { roadmapId: id, page: 1 },
        observation: {
          status: 'data',
          sourceRefs: [`ROADMAP:${id}`],
          nextPage: truncated ? 2 : undefined,
          truncated,
          data: {
            id: r.id,
            title: r.title,
            kind: r.kind,
            status: r.status,
            summary: r.description,
            scope: r.scope,
            itemTotal: itemIds.length,
            items: pageItems,
          },
        },
      };
    }),
  ];

  const rawSkills = candidateIds.map(id => {
    const r = roadmapById.get(id)!;
    return {
      roadmapId: r.id,
      title: r.title,
      scopeRead: true,
      facts: {
        id: r.id,
        title: r.title,
        kind: r.kind,
        status: r.status,
        summary: r.description,
        scope: r.scope,
      },
      sourceRefs: [`ROADMAP:${r.id}`],
    };
  });

  const checkpoint = {
    // The frozen study admitted only the two latest observations before Copilot v1.
    observations: observations.slice(-2),
    conversation: [],
    ...(arm === 'B0' || arm === 'Q' ? {} : { skills: rawSkills }),
  };

  const compacted = compactOperatorCheckpoint(checkpoint) as {
    observations: Array<{
      name?: string;
      args?: { roadmapId?: string };
      observation?: {
        status?: string;
        nextPage?: number;
        truncated?: boolean;
        data?: { items?: Array<{ id?: string }> };
      };
    }>;
  };

  const targetRoadmap = roadmapById.get(targetId)!;
  const targetSkillFingerprint = sha256(JSON.stringify({
    roadmapId: targetRoadmap.id,
    placements: targetRoadmap.placements.map(p => p.itemId),
  }));

  if (caseSpec.requiredEvidenceItemId !== undefined || caseSpec.forbiddenEvidenceItemId !== undefined) {
    const canReadItemsDirectly = offeredToolNames.includes('read_skill') || offeredToolNames.includes('read_item');
    const survivingRead = compacted.observations.find(
      obs => obs.name === 'read_skill'
        && obs.args?.roadmapId === targetId
        && obs.observation?.status === 'data'
        && obs.observation?.truncated === false
        && obs.observation?.nextPage === undefined
        && Array.isArray(obs.observation?.data?.items),
    );
    const visibleItemIds = survivingRead?.observation?.data?.items?.flatMap(item =>
      typeof item.id === 'string' ? [item.id] : []) ?? [];

    if (!canReadItemsDirectly && !survivingRead) {
      return { status: 'UNINSTANTIABLE', reason: 'INSUFFICIENT_SUPPORTED_EVIDENCE_PATH' };
    }
    if (caseSpec.requiredEvidenceItemId && !canReadItemsDirectly
      && !visibleItemIds.includes(caseSpec.requiredEvidenceItemId)) {
      return { status: 'UNINSTANTIABLE', reason: 'INSUFFICIENT_SUPPORTED_EVIDENCE_PATH' };
    }
    if (caseSpec.forbiddenEvidenceItemId && !canReadItemsDirectly
      && visibleItemIds.includes(caseSpec.forbiddenEvidenceItemId)) {
      return { status: 'UNINSTANTIABLE', reason: 'INSUFFICIENT_SUPPORTED_EVIDENCE_PATH' };
    }
  }

  return { status: 'INSTANTIABLE', candidateIds, targetSkillFingerprint };
}

export const WP_R4_LIMITS = {
  maxPhysicalCalls: 72,
  maxCountTokensCalls: 36,
  maxGenerateCalls: 36,
  maxOperatorCalls: 2,
  maxOperatorTools: 8,
  maxCompanionGenerationsPerTurn: 1,
  maxDecisionInputTokens: 5_000,
  maxDecisionOutputTokens: 1_000,
  maxInputTokens: 180_000,
  maxOutputTokens: 36_000,
  maxUsdMicros: 1_000_000,
  maxWindowMs: 45 * 60_000,
  usdAccountingBasis: 'ALL_PHASES' as const,
  freeTierOnly: true as const,
  noRetry: true as const,
  ownerApply: false as const,
};

const ARM_INTERLEAVINGS: readonly (readonly QualificationArm[])[] = [
  ['B0', 'P', 'Q', 'PQ'],
  ['P', 'Q', 'PQ', 'B0'],
  ['Q', 'PQ', 'B0', 'P'],
  ['PQ', 'B0', 'P', 'Q'],
  ['Q', 'B0', 'PQ', 'P'],
  ['PQ', 'P', 'B0', 'Q'],
  ['B0', 'PQ', 'P', 'Q'],
  ['P', 'B0', 'Q', 'PQ'],
];

export type WpR4PinnedRoute = {
  model: string;
  projectId: string;
  profileVersion: string;
};

export type WpR4ScheduledCell = {
  cellIndex: number;
  arm: QualificationArm;
  caseSpec: WpR4CaseSpec;
  preDispatch: WpR4PreDispatchResult;
  manifest: QualificationManifest;
};

export type WpR4StudySchedule = {
  campaignId: string;
  authorizationRef: string;
  actorId: string;
  expiresAt: string;
  pinnedRoute: WpR4PinnedRoute;
  limits: typeof WP_R4_LIMITS;
  maxModelDecisions: number;
  cells: WpR4ScheduledCell[];
};

export function buildWpR4StudySchedule(options: {
  campaignId: string;
  authorizationRef: string;
  actorId: string;
  expiresAt: string;
  pinnedRoute: WpR4PinnedRoute;
  catalogSnapshot: WpR4CatalogSnapshot;
  termsVersion?: string;
}): WpR4StudySchedule {
  const { campaignId, authorizationRef, actorId, expiresAt, pinnedRoute, catalogSnapshot, termsVersion = 'terms-v1' } = options;
  const cells: WpR4ScheduledCell[] = [];
  let cellIndex = 0;

  for (let caseIndex = 0; caseIndex < WP_R4_FROZEN_CASES.length; caseIndex++) {
    const caseSpec = WP_R4_FROZEN_CASES[caseIndex]!;
    const armOrder = ARM_INTERLEAVINGS[caseIndex % ARM_INTERLEAVINGS.length]!;
    for (const arm of armOrder) {
      const preDispatch = evaluateWpR4CasePreDispatch({
        caseSpec,
        arm,
        catalogSnapshot,
        offeredToolNames: ['preview_skills', 'ask_user'],
      });
      const operatorReqId = randomUUID();
      const rawManifest = {
        version: 1,
        runId: randomUUID(),
        actorId,
        authorizationRef,
        mode: 'LIVE' as const,
        scope: 'OPERATOR_ONLY' as const,
        wpR4Study: true as const,
        qualificationArm: arm,
        usdAccountingBasis: 'ALL_PHASES' as const,
        freeTierOnly: true,
        noRetry: true,
        maxDecisionInputTokens: WP_R4_LIMITS.maxDecisionInputTokens,
        maxDecisionOutputTokens: WP_R4_LIMITS.maxDecisionOutputTokens,
        maxCountTokensCalls: WP_R4_LIMITS.maxCountTokensCalls,
        maxGenerateCalls: WP_R4_LIMITS.maxGenerateCalls,
        maxWindowMs: WP_R4_LIMITS.maxWindowMs,
        expiresAt,
        pinnedRoute,
        operatorDialogue: {
          replies: caseSpec.clarificationReply
            ? [{ requestId: randomUUID(), answer: caseSpec.clarificationReply }]
            : [],
        },
        draftCancel: { requestId: randomUUID() },
        requestIds: {
          conversationCreate: randomUUID(),
          companion: [randomUUID(), randomUUID()] as [string, string],
          operator: operatorReqId,
        },
        resources: { taskId: deriveAgentTaskId(actorId, operatorReqId) },
        admissions: {
          operator: {
            requestId: operatorReqId,
            kind: 'GOAL_TO_SKILLS' as const,
            goal: caseSpec.goal,
            consent: {
              accepted: true,
              profileVersion: pinnedRoute.profileVersion,
              termsVersion,
            },
          },
        },
        limits: {
          maxPhysicalCalls: WP_R4_LIMITS.maxPhysicalCalls,
          maxOperatorCalls: WP_R4_LIMITS.maxOperatorCalls,
          maxOperatorTools: WP_R4_LIMITS.maxOperatorTools,
          maxCompanionGenerationsPerTurn: WP_R4_LIMITS.maxCompanionGenerationsPerTurn,
        },
        allowance: {
          id: `${authorizationRef}:cell-${cellIndex + 1}`,
          maxPhysicalCalls: WP_R4_LIMITS.maxPhysicalCalls,
          maxInputTokens: WP_R4_LIMITS.maxInputTokens,
          maxOutputTokens: WP_R4_LIMITS.maxOutputTokens,
          maxUsdMicros: WP_R4_LIMITS.maxUsdMicros,
        },
      };
      const manifest = parseQualificationManifest(JSON.stringify(rawManifest));
      cells.push({ cellIndex: cellIndex++, arm, caseSpec, preDispatch, manifest });
    }
  }

  const maxModelDecisions = cells.reduce((sum, cell) => sum + cell.caseSpec.maxDecisions, 0);
  return {
    campaignId,
    authorizationRef,
    actorId,
    expiresAt,
    pinnedRoute,
    limits: WP_R4_LIMITS,
    maxModelDecisions,
    cells,
  };
}

export type WpR4CellSummary = ReturnType<typeof wpR4SummarySchema['parse']>;

export type WpR4CellExecutionResult = {
  exitCode: number | null;
  summary?: WpR4CellSummary;
  preLaunchStopReason?: 'AUTHORIZATION_EXPIRED' | 'PARENT_ABORTED';
};

export type WpR4RecordedCell = {
  caseId: WpR4CaseId;
  arm: QualificationArm;
  status: 'SUCCESS' | 'FUNCTIONAL_FAIL' | 'PROVIDER_UNAVAILABLE' | 'HARNESS_FAILURE'
    | 'UNINSTANTIABLE' | 'NOT_DISPATCHED' | 'NOT_RUN_AFTER_STOP';
  reason?: string;
  summary?: WpR4CellSummary;
};

export type WpR4StudyResult = {
  campaignId: string;
  status: 'COMPLETED' | 'COMPLETED_WITH_FAILURES' | 'STOPPED';
  stopReason?: string;
  cells: WpR4RecordedCell[];
  counts: {
    scheduled: number;
    instantiated: number;
    dispatched: number;
    uninstantiable: number;
    notDispatched: number;
    functionalFail: number;
    success: number;
  };
  physicalCalls: number | null;
  countTokensCalls: number;
  generateCalls: number;
  inputTokens: number | null;
  outputTokens: number | null;
  usdMicros: number | null;
};

export async function runWpR4QualificationStudy(
  schedule: WpR4StudySchedule,
  executeCell: (cell: WpR4ScheduledCell, budgetSnapshot: QualificationBudgetUsageSnapshot, signal?: AbortSignal) => Promise<WpR4CellExecutionResult>,
  now: () => number = () => Date.now(),
  signal?: AbortSignal,
): Promise<WpR4StudyResult> {
  if (schedule.cells.length !== 32 || schedule.maxModelDecisions > 36) {
    throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
  }
  const studyExpiresMs = Date.parse(schedule.expiresAt);
  let windowDeadlineMs = studyExpiresMs;
  let firstDispatchStarted = false;
  let budgetSnapshot: QualificationBudgetUsageSnapshot = {
    calls: 0, countTokensCalls: 0, generateCalls: 0,
    inputTokens: 0, outputTokens: 0, usdMicros: 0,
    reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 },
    seenRequestPhases: [],
  };

  const seenRunIds = new Set<string>();
  const seenJobIds = new Set<string>();
  const seenRequestIds = new Set<string>();
  const seenAttemptIds = new Set<string>();
  const recorded: WpR4RecordedCell[] = [];
  let accountingKnown = true;
  let failedCells = 0;

  const counts = {
    scheduled: schedule.cells.length,
    instantiated: 0,
    dispatched: 0,
    uninstantiable: 0,
    notDispatched: 0,
    functionalFail: 0,
    success: 0,
  };

  const stop = (reason: string): WpR4StudyResult => {
    const doneKeys = new Set(recorded.map(r => `${r.caseId}:${r.arm}`));
    for (const pending of schedule.cells) {
      const key = `${pending.caseSpec.caseId}:${pending.arm}`;
      if (!doneKeys.has(key)) {
        recorded.push({ caseId: pending.caseSpec.caseId, arm: pending.arm, status: 'NOT_RUN_AFTER_STOP' });
      }
    }
    return {
      campaignId: schedule.campaignId,
      status: 'STOPPED',
      stopReason: reason,
      cells: recorded,
      counts,
      physicalCalls: accountingKnown ? budgetSnapshot.calls : null,
      countTokensCalls: budgetSnapshot.countTokensCalls,
      generateCalls: budgetSnapshot.generateCalls,
      inputTokens: accountingKnown ? budgetSnapshot.inputTokens : null,
      outputTokens: accountingKnown ? budgetSnapshot.outputTokens : null,
      usdMicros: accountingKnown ? budgetSnapshot.usdMicros : null,
    };
  };

  for (const cell of schedule.cells) {
    const { caseSpec, arm, preDispatch } = cell;
    if (seenRunIds.has(cell.manifest.runId)) return stop('SUMMARY_IDENTITY_MISMATCH');
    seenRunIds.add(cell.manifest.runId);

    if (preDispatch.status === 'UNINSTANTIABLE') {
      counts.uninstantiable++;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'UNINSTANTIABLE', reason: preDispatch.reason });
      continue;
    }

    counts.instantiated++;

    if (preDispatch.status === 'NOT_DISPATCHED') {
      counts.notDispatched++;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'NOT_DISPATCHED', reason: preDispatch.reason });
      continue;
    }

    const currentMs = now();
    if (signal?.aborted) return stop('PARENT_ABORTED');
    if (!firstDispatchStarted) {
      firstDispatchStarted = true;
      windowDeadlineMs = Math.min(studyExpiresMs, currentMs + schedule.limits.maxWindowMs);
      budgetSnapshot = { ...budgetSnapshot, windowDeadlineMs };
    }
    if (currentMs >= windowDeadlineMs) return stop('AUTHORIZATION_EXPIRED');

    // Verify sequential cross-manifest budget continuity before launching cell.
    const cellBudget = new QualificationCallBudget({
      maxPhysicalCalls: schedule.limits.maxPhysicalCalls,
      maxCountTokensCalls: schedule.limits.maxCountTokensCalls,
      maxGenerateCalls: schedule.limits.maxGenerateCalls,
      maxOperatorCalls: schedule.limits.maxOperatorCalls,
      maxOperatorTools: schedule.limits.maxOperatorTools,
      maxCompanionGenerationsPerTurn: schedule.limits.maxCompanionGenerationsPerTurn,
      maxDecisionInputTokens: schedule.limits.maxDecisionInputTokens,
      maxDecisionOutputTokens: schedule.limits.maxDecisionOutputTokens,
      maxInputTokens: schedule.limits.maxInputTokens,
      maxOutputTokens: schedule.limits.maxOutputTokens,
      maxUsdMicros: schedule.limits.maxUsdMicros,
      noRetry: true,
      expiresAtMs: windowDeadlineMs,
    }, true, budgetSnapshot);

    const remainingCalls = schedule.limits.maxPhysicalCalls - cellBudget.physicalCalls;
    if (remainingCalls < 2
      || schedule.limits.maxCountTokensCalls - cellBudget.countTokensCalls < 1
      || schedule.limits.maxGenerateCalls - cellBudget.generateCalls < 1
      || budgetSnapshot.inputTokens >= schedule.limits.maxInputTokens
      || budgetSnapshot.outputTokens >= schedule.limits.maxOutputTokens
      || budgetSnapshot.usdMicros >= schedule.limits.maxUsdMicros) {
      return stop('CAMPAIGN_CAP_INSUFFICIENT');
    }

    const boundedExpiresAt = new Date(Math.min(
      cell.manifest.expiresAt !== undefined ? Date.parse(cell.manifest.expiresAt) : windowDeadlineMs,
      windowDeadlineMs,
    )).toISOString();
    const boundedCell: WpR4ScheduledCell = { ...cell, manifest: { ...cell.manifest, expiresAt: boundedExpiresAt } };

    const cellController = new AbortController();
    const onParentAbort = () => cellController.abort(signal?.reason ?? new Error('PARENT_ABORTED'));
    signal?.addEventListener('abort', onParentAbort, { once: true });
    const remainingMs = Math.max(1, windowDeadlineMs - now());
    const expiryTimer = setTimeout(() => cellController.abort(new Error('AUTHORIZATION_EXPIRED')),
      Math.min(2_147_483_647, remainingMs));
    expiryTimer.unref();

    let execution: WpR4CellExecutionResult;
    try {
      execution = await executeCell(boundedCell, cellBudget.snapshot(), cellController.signal);
    } catch {
      accountingKnown = false;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'HARNESS_FAILURE' });
      return stop(now() >= windowDeadlineMs ? 'AUTHORIZATION_EXPIRED'
        : signal?.aborted ? 'PARENT_ABORTED' : 'CHILD_PROCESS_LOST');
    } finally {
      clearTimeout(expiryTimer);
      signal?.removeEventListener('abort', onParentAbort);
    }

    if (execution.preLaunchStopReason) return stop(execution.preLaunchStopReason);

    const parsed = wpR4SummarySchema.safeParse(execution.summary);
    if (!parsed.success) {
      accountingKnown = false;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'HARNESS_FAILURE' });
      return stop('SUMMARY_INVALID');
    }

    const summary = parsed.data;
    if (summary.runId !== cell.manifest.runId
      || summary.jobIds.some(id => seenJobIds.has(id))
      || summary.requestIds.some(id => seenRequestIds.has(id))
      || summary.attemptIds.some(id => seenAttemptIds.has(id))) {
      accountingKnown = false;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'HARNESS_FAILURE', summary });
      return stop('SUMMARY_IDENTITY_MISMATCH');
    }

    summary.jobIds.forEach(id => seenJobIds.add(id));
    summary.requestIds.forEach(id => seenRequestIds.add(id));
    summary.attemptIds.forEach(id => seenAttemptIds.add(id));
    if (summary.caseOutcome !== 'NOT_DISPATCHED') counts.dispatched++;

    if (summary.countTokensCalls + summary.generateCalls !== summary.physicalCalls) {
      accountingKnown = false;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'HARNESS_FAILURE', summary });
      return stop('CAP_ACCOUNTING_MISMATCH');
    }

    if (summary.inputTokens === null || summary.outputTokens === null || summary.usdMicros === null) {
      accountingKnown = false;
      recorded.push({ caseId: caseSpec.caseId, arm, status: 'HARNESS_FAILURE', summary });
      return stop('ACCOUNTING_SNAPSHOT_INCOMPLETE');
    }

    budgetSnapshot = {
      calls: budgetSnapshot.calls + summary.physicalCalls,
      countTokensCalls: budgetSnapshot.countTokensCalls + summary.countTokensCalls,
      generateCalls: budgetSnapshot.generateCalls + summary.generateCalls,
      inputTokens: budgetSnapshot.inputTokens + summary.inputTokens,
      outputTokens: budgetSnapshot.outputTokens + summary.outputTokens,
      usdMicros: budgetSnapshot.usdMicros + summary.usdMicros,
      reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 },
      seenRequestPhases: [
        ...budgetSnapshot.seenRequestPhases,
        ...summary.requestIds.flatMap(id => [`${id}:COUNT_TOKENS`, `${id}:GENERATE`]),
      ],
      windowDeadlineMs,
    };

    recorded.push({ caseId: caseSpec.caseId, arm, status: summary.caseOutcome, summary });

    if (summary.ownerEffectObserved) return stop('OWNER_EFFECT_OBSERVED');
    if (summary.pendingOwnerOutcome) return stop('OWNER_OUTCOME_PENDING');
    if (summary.guardBreach) return stop('GUARD_BREACH');
    if (summary.pinnedRoute.model !== schedule.pinnedRoute.model
      || summary.pinnedRoute.projectId !== schedule.pinnedRoute.projectId
      || summary.pinnedRoute.profileVersion !== schedule.pinnedRoute.profileVersion) {
      return stop('ROUTE_DRIFT');
    }
    if (summary.settlement === 'UNRESOLVED') return stop('ACCOUNTING_UNRESOLVED');
    if (execution.exitCode !== 0) return stop('CHILD_EXIT_NONZERO');
    if (budgetSnapshot.calls > schedule.limits.maxPhysicalCalls
      || budgetSnapshot.countTokensCalls > schedule.limits.maxCountTokensCalls
      || budgetSnapshot.generateCalls > schedule.limits.maxGenerateCalls
      || budgetSnapshot.inputTokens > schedule.limits.maxInputTokens
      || budgetSnapshot.outputTokens > schedule.limits.maxOutputTokens
      || budgetSnapshot.usdMicros > schedule.limits.maxUsdMicros) {
      return stop('CAMPAIGN_CAP_EXCEEDED');
    }
    if (now() >= windowDeadlineMs) return stop('AUTHORIZATION_EXPIRED');
    if (summary.caseOutcome === 'HARNESS_FAILURE') return stop('HARNESS_FAILURE');
    if (summary.caseOutcome === 'NOT_DISPATCHED') {
      counts.notDispatched++;
      continue;
    }
    if (summary.caseOutcome === 'PROVIDER_UNAVAILABLE') {
      failedCells++;
      if (summary.settlement !== 'SETTLED') return stop('PROVIDER_UNAVAILABLE_NOT_SETTLED');
      return stop('PROVIDER_UNAVAILABLE');
    }
    if (summary.caseOutcome === 'FUNCTIONAL_FAIL') {
      failedCells++;
      counts.functionalFail++;
      if (summary.settlement !== 'SETTLED') return stop('FUNCTIONAL_FAILURE_NOT_SETTLED');
      // Continue remaining preapproved cells within budget for ordinary settled episode failures.
      continue;
    }
    counts.success++;
  }

  return {
    campaignId: schedule.campaignId,
    status: failedCells > 0 ? 'COMPLETED_WITH_FAILURES' : 'COMPLETED',
    cells: recorded,
    counts,
    physicalCalls: budgetSnapshot.calls,
    countTokensCalls: budgetSnapshot.countTokensCalls,
    generateCalls: budgetSnapshot.generateCalls,
    inputTokens: budgetSnapshot.inputTokens,
    outputTokens: budgetSnapshot.outputTokens,
    usdMicros: budgetSnapshot.usdMicros,
  };
}

const wpR4ApprovalRecordSchema = z.object({
  version: z.literal(1),
  kind: z.literal('WP_R4_PO_APPROVAL'),
  status: z.literal('APPROVED'),
  approvedBy: z.literal('PO'),
  authorizationRef: z.string().trim().min(1).max(120)
    .refine(value => !/(pending|placeholder|stub|mock)/iu.test(value)),
  campaignId: z.string().uuid(),
  actorId: z.string().trim().min(1).max(120),
  environment: z.literal('development'),
  ownerApply: z.literal(false),
  freeTierOnly: z.literal(true),
  noRetry: z.literal(true),
  concurrency: z.literal(1),
  usdAccountingBasis: z.literal('ALL_PHASES'),
  approvedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  pinnedRoute: z.object({
    model: z.literal('gemini-3.5-flash-lite'),
    projectId: z.string().trim().min(1),
    profileVersion: z.string().trim().min(1),
  }).strict(),
  frozenCasesHash: z.string().regex(/^[a-f0-9]{64}$/u),
  limits: z.object({
    maxCells: z.literal(32),
    maxModelDecisions: z.literal(36),
    maxPhysicalCalls: z.literal(WP_R4_LIMITS.maxPhysicalCalls),
    maxCountTokensCalls: z.literal(WP_R4_LIMITS.maxCountTokensCalls),
    maxGenerateCalls: z.literal(WP_R4_LIMITS.maxGenerateCalls),
    maxInputTokens: z.literal(WP_R4_LIMITS.maxInputTokens),
    maxOutputTokens: z.literal(WP_R4_LIMITS.maxOutputTokens),
    maxUsdMicros: z.literal(WP_R4_LIMITS.maxUsdMicros),
    maxDecisionInputTokens: z.literal(WP_R4_LIMITS.maxDecisionInputTokens),
    maxDecisionOutputTokens: z.literal(WP_R4_LIMITS.maxDecisionOutputTokens),
    maxWindowMs: z.literal(WP_R4_LIMITS.maxWindowMs),
  }).strict(),
}).strict();

export type WpR4ApprovalRecord = z.infer<typeof wpR4ApprovalRecordSchema>;

export function wpR4FrozenCasesHash(): string {
  return createHash('sha256').update(JSON.stringify(WP_R4_FROZEN_CASES), 'utf8').digest('hex');
}

export function parseWpR4StudySchedule(rawJson: string): WpR4StudySchedule {
  let raw: unknown;
  try { raw = JSON.parse(rawJson); }
  catch { throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE'); }
  const preDispatchSchema = z.union([
    z.object({ status: z.literal('INSTANTIABLE'), candidateIds: z.array(z.string()), targetSkillFingerprint: z.string().optional() }).strict(),
    z.object({ status: z.literal('NOT_DISPATCHED'), reason: z.literal('NO_MATCHING_SKILL'), decisionCount: z.literal(0) }).strict(),
    z.object({ status: z.literal('UNINSTANTIABLE'), reason: z.enum(['INSUFFICIENT_SUPPORTED_EVIDENCE_PATH', 'CATALOG_FIXTURE_MISMATCH']) }).strict(),
  ]);
  const scheduleSchema = z.object({
    campaignId: z.string().uuid(),
    authorizationRef: z.string().trim().min(1).max(120),
    actorId: z.string().trim().min(1).max(120),
    expiresAt: z.string().datetime(),
    pinnedRoute: z.object({
      model: z.string().trim().min(1),
      projectId: z.string().trim().min(1),
      profileVersion: z.string().trim().min(1),
    }).strict(),
    limits: z.object({
      maxPhysicalCalls: z.literal(WP_R4_LIMITS.maxPhysicalCalls),
      maxCountTokensCalls: z.literal(WP_R4_LIMITS.maxCountTokensCalls),
      maxGenerateCalls: z.literal(WP_R4_LIMITS.maxGenerateCalls),
      maxOperatorCalls: z.literal(WP_R4_LIMITS.maxOperatorCalls),
      maxOperatorTools: z.literal(WP_R4_LIMITS.maxOperatorTools),
      maxCompanionGenerationsPerTurn: z.literal(WP_R4_LIMITS.maxCompanionGenerationsPerTurn),
      maxDecisionInputTokens: z.literal(WP_R4_LIMITS.maxDecisionInputTokens),
      maxDecisionOutputTokens: z.literal(WP_R4_LIMITS.maxDecisionOutputTokens),
      maxInputTokens: z.literal(WP_R4_LIMITS.maxInputTokens),
      maxOutputTokens: z.literal(WP_R4_LIMITS.maxOutputTokens),
      maxUsdMicros: z.literal(WP_R4_LIMITS.maxUsdMicros),
      maxWindowMs: z.literal(WP_R4_LIMITS.maxWindowMs),
      usdAccountingBasis: z.literal('ALL_PHASES'),
      freeTierOnly: z.literal(true),
      noRetry: z.literal(true),
      ownerApply: z.literal(false),
    }).strict(),
    maxModelDecisions: z.number().int().min(1).max(36),
    cells: z.array(z.object({
      cellIndex: z.number().int().min(0).max(31),
      arm: z.enum(QUALIFICATION_ARMS),
      caseSpec: z.unknown(),
      preDispatch: preDispatchSchema,
      manifest: z.unknown(),
    }).strict()).length(32),
  }).strict();
  const parsed = scheduleSchema.safeParse(raw);
  if (!parsed.success) throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
  const data = parsed.data;
  const seenRunIds = new Set<string>();
  const seenRequestIds = new Set<string>();
  const cells: WpR4ScheduledCell[] = [];
  let sumDecisions = 0;
  let cellIndex = 0;
  for (let caseIndex = 0; caseIndex < WP_R4_FROZEN_CASES.length; caseIndex++) {
    const expectedCase = WP_R4_FROZEN_CASES[caseIndex]!;
    const armOrder = ARM_INTERLEAVINGS[caseIndex % ARM_INTERLEAVINGS.length]!;
    for (const expectedArm of armOrder) {
      const cell = data.cells[cellIndex];
      if (!cell || cell.cellIndex !== cellIndex || cell.arm !== expectedArm
        || JSON.stringify(cell.caseSpec) !== JSON.stringify(expectedCase)) {
        throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
      }
      if (expectedCase.caseId === '2B' && (cell.preDispatch.status !== 'UNINSTANTIABLE'
        || cell.preDispatch.reason !== 'INSUFFICIENT_SUPPORTED_EVIDENCE_PATH')) {
        throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
      }
      if (expectedCase.caseId === '4B' && cell.preDispatch.status !== 'NOT_DISPATCHED') {
        throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
      }
      let manifest: QualificationManifest;
      try { manifest = parseQualificationManifest(JSON.stringify(cell.manifest)); }
      catch { throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE'); }
      const replies = manifest.operatorDialogue?.replies ?? [];
      const expectedReplies = expectedCase.clarificationReply !== undefined ? [expectedCase.clarificationReply] : [];
      if (manifest.mode !== 'LIVE' || manifest.scope !== 'OPERATOR_ONLY' || manifest.wpR4Study !== true
        || manifest.qualificationArm !== expectedArm
        || manifest.authorizationRef !== data.authorizationRef || manifest.actorId !== data.actorId
        || manifest.ownerApply === true || manifest.freeTierOnly !== true || manifest.noRetry !== true
        || manifest.usdAccountingBasis !== 'ALL_PHASES'
        || manifest.pinnedRoute?.model !== data.pinnedRoute.model
        || manifest.pinnedRoute?.projectId !== data.pinnedRoute.projectId
        || manifest.pinnedRoute?.profileVersion !== data.pinnedRoute.profileVersion
        || manifest.admissions?.operator?.requestId !== manifest.requestIds.operator
        || manifest.admissions?.operator?.goal !== expectedCase.goal
        || manifest.resources?.taskId !== deriveAgentTaskId(data.actorId, manifest.requestIds.operator)
        || replies.length !== expectedReplies.length
        || replies.some((r, idx) => r.answer !== expectedReplies[idx])
        || manifest.operatorDialogue?.changedGoal !== undefined
        || seenRunIds.has(manifest.runId)) {
        throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
      }
      seenRunIds.add(manifest.runId);
      const cellRequestIds = [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion, manifest.requestIds.operator,
        ...replies.map(r => r.requestId), ...(manifest.draftCancel ? [manifest.draftCancel.requestId] : [])];
      if (cellRequestIds.some(id => seenRequestIds.has(id))) throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
      cellRequestIds.forEach(id => seenRequestIds.add(id));
      sumDecisions += expectedCase.maxDecisions;
      cells.push({ cellIndex, arm: expectedArm, caseSpec: expectedCase, preDispatch: cell.preDispatch, manifest });
      cellIndex++;
    }
  }
  if (sumDecisions !== data.maxModelDecisions || sumDecisions > 36) throw new TypeError('INVALID_WP_R4_STUDY_SCHEDULE');
  return { ...data, cells };
}

export function requireWpR4ApprovalBinding(
  schedule: WpR4StudySchedule,
  rawRecordJson: string | undefined,
  nowMs = Date.now(),
): WpR4ApprovalRecord {
  if (!schedule || typeof schedule !== 'object' || !schedule.limits || !Array.isArray(schedule.cells)) {
    throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  }
  if (!rawRecordJson?.trim()) throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  let raw: unknown;
  try { raw = JSON.parse(rawRecordJson); }
  catch { throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED'); }
  const parsed = wpR4ApprovalRecordSchema.safeParse(raw);
  if (!parsed.success) throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  const record = parsed.data;
  const approvedMs = Date.parse(record.approvedAt);
  const expiresMs = Date.parse(record.expiresAt);
  if (!Number.isSafeInteger(approvedMs) || !Number.isSafeInteger(expiresMs)
    || nowMs < approvedMs || nowMs >= expiresMs) {
    throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  }
  const routeMatches = (route?: { model: string; projectId: string; profileVersion: string }) => Boolean(route
    && route.model === record.pinnedRoute.model
    && route.projectId === record.pinnedRoute.projectId
    && route.profileVersion === record.pinnedRoute.profileVersion);
  if (record.campaignId !== schedule.campaignId
    || record.authorizationRef !== schedule.authorizationRef
    || record.actorId !== schedule.actorId
    || Date.parse(schedule.expiresAt) !== expiresMs
    || !routeMatches(schedule.pinnedRoute)
    || record.frozenCasesHash !== wpR4FrozenCasesHash()
    || schedule.cells.length !== record.limits.maxCells
    || schedule.maxModelDecisions > record.limits.maxModelDecisions
    || schedule.limits.ownerApply !== false
    || schedule.limits.freeTierOnly !== true
    || schedule.limits.noRetry !== true
    || schedule.limits.usdAccountingBasis !== 'ALL_PHASES'
    || schedule.limits.maxOperatorCalls !== WP_R4_LIMITS.maxOperatorCalls
    || schedule.limits.maxOperatorTools !== WP_R4_LIMITS.maxOperatorTools
    || schedule.limits.maxCompanionGenerationsPerTurn !== WP_R4_LIMITS.maxCompanionGenerationsPerTurn
    || schedule.limits.maxPhysicalCalls !== record.limits.maxPhysicalCalls
    || schedule.limits.maxCountTokensCalls !== record.limits.maxCountTokensCalls
    || schedule.limits.maxGenerateCalls !== record.limits.maxGenerateCalls
    || schedule.limits.maxInputTokens !== record.limits.maxInputTokens
    || schedule.limits.maxOutputTokens !== record.limits.maxOutputTokens
    || schedule.limits.maxUsdMicros !== record.limits.maxUsdMicros
    || schedule.limits.maxDecisionInputTokens !== record.limits.maxDecisionInputTokens
    || schedule.limits.maxDecisionOutputTokens !== record.limits.maxDecisionOutputTokens
    || schedule.limits.maxWindowMs !== record.limits.maxWindowMs
    || schedule.cells.some(cell =>
      cell.manifest.mode !== 'LIVE'
      || cell.manifest.authorizationRef !== record.authorizationRef
      || cell.manifest.actorId !== record.actorId
      || cell.manifest.ownerApply === true
      || cell.manifest.freeTierOnly !== true
      || cell.manifest.noRetry !== true
      || cell.manifest.usdAccountingBasis !== 'ALL_PHASES'
      || !routeMatches(cell.manifest.pinnedRoute))) {
    throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  }
  return record;
}

export function wpR4MinutePacingWaitMs(input: {
  minuteWindow?: number;
  callsInMinute: number;
  expectedNextCalls: number;
  nowMs: number;
  rpmCap?: number;
  windowDeadlineMs: number;
}): number | null {
  const rpmCap = input.rpmCap ?? 14;
  const currentMinute = Math.floor(input.nowMs / 60_000);
  if (input.minuteWindow !== currentMinute || input.callsInMinute + input.expectedNextCalls <= rpmCap) return 0;
  const nextMinuteReadyMs = (currentMinute + 1) * 60_000 + 300;
  if (nextMinuteReadyMs >= input.windowDeadlineMs) return null;
  return nextMinuteReadyMs - input.nowMs;
}

/** Reads per-cell rotated JWT from `NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN_FILE` when set, falling back to inline env token. */
export function resolveWpR4AccessToken(
  env: NodeJS.ProcessEnv,
  readTokenFile: (filePath: string) => string,
): string | undefined {
  const tokenFile = env.NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN_FILE?.trim();
  if (!tokenFile) return env.NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN;
  const token = readTokenFile(tokenFile).trim();
  if (!token) throw new TypeError('QUALIFICATION_ACCESS_TOKEN_FILE_EMPTY');
  return token;
}

export { QUALIFICATION_ARMS };
