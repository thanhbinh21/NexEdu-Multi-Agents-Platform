import { createHash, randomUUID } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  AGENT_COLLABORATION_BOUNDS,
  RESEARCH_BOUNDS,
  RESEARCH_GRAPH_BOUNDS,
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V6,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchCancelInputV1Schema,
  researchCapabilityViewV1Schema,
  researchExecutionJournalV1Schema,
  researchExecutionJournalV2Schema,
  researchHandoffV1Schema,
  researchResultV1Schema,
  researchTaskStatusSchema,
  researchTaskSummaryV1Schema,
  researchViewV1Schema,
  startResearchInputV1Schema,
  type AiBackgroundJobV3,
  type ResearchCancelInputV1,
  type ResearchCapabilityViewV1,
  type ResearchCriterionEvidenceV2Request,
  type ResearchDisplayState,
  type ResearchExecutionJournalV1,
  type ResearchExecutionJournalV2,
  type ResearchInputSnapshotV1,
  type ResearchLiteAcceptedBriefV1,
  type ResearchListViewV1,
  type ResearchRouteCapabilityV2,
  type ResearchTaskSummaryV1,
  type ResearchViewV1,
  type StartResearchInputV1,
} from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { recordAiTaskTerminal } from '../observability/ai-runtime-metrics.service.js';
import {
  AI_POLICY,
  GROQ_MODEL,
  isResearchBackupEnabled,
  isResearchGraphEnabled,
  isResearchV2Enabled,
  loadAiPolicy,
  loadGroqProfile,
} from '../agent-core/policies/ai-policy.js';
import { developmentSession } from '../agent-core/policies/development-session.js';
import { browserLiveSession } from '../qualification/browser-live-session.js';
import { loadVibiResearchTaskAuthorization } from '../qualification/vibi-research-authorization.js';
import { AgentRuntimeError } from '../agent-core/agent-runtime.error.js';
import { allocateExecutionSlot, bindBackgroundJob } from '../learning-operator/jobs/background-job-claim.js';
import { enqueueBackgroundJobV3 } from '../learning-operator/jobs/background-job-outbox.js';
import { operatorAdmissionLock } from '../learning-operator/operator-task.service.js';
import { loadAuthorityCapacityPolicy } from './research-scheduling.js';
import { AiRequestOptimizerService } from '../capabilities/ai-request-optimizer.service.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { lockAiGovernanceRevision } from '../capabilities/ai-governance.service.js';
import {
  APPROVED_PUBLISHERS,
  APPROVED_PUBLISHER_SCOPE_V2,
  isResearchEvidenceProviderExportable,
  PUBLISHER_INDEX_POLICY_VERSION,
  PUBLISHER_INDEX_POLICY_VERSION_V2,
} from './publisher-manifest.js';
import {
  evaluateResearchExecutionSessionAndWindow,
  resolveCurrentResearchExecutionSessionId,
} from './research-execution-session.js';
import { hasUnresolvedResearchProviderDispatch } from './research-recovery.js';
import { classifyResearchPublicationIntegrity } from './research-finalization-integrity.js';
import {
  buildStandaloneResearchLiteBrief,
  projectStructuredResearchReportForLearner,
  resolveDevelopmentSsrcDemoBinding,
  SSRC_DEMO_DEFER_GOAL,
  SSRC_DEMO_POSITIVE_GOAL,
} from './research-quality.js';

export { buildStandaloneResearchLiteBrief, SSRC_DEMO_DEFER_GOAL, SSRC_DEMO_POSITIVE_GOAL };

export const RESEARCH_ACTIVE_STATUSES = ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'] as const;
const TERMINAL_STATUSES = new Set(['COMPLETED', 'PARTIAL', 'CANCELLED', 'EXPIRED', 'FAILED']);
const LEASE_MS = 30_000;

export function isResearchQualityEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'development' && env.NEXEDU_RESEARCH_QUALITY_ENABLED === 'true' && isResearchV2Enabled(undefined, env);
}

class RollbackResearchClaimError extends Error {
  constructor(readonly result: ResearchClaimResult) {
    super('ROLLBACK_RESEARCH_CLAIM');
  }
}

export type ResearchLease = {
  taskId: string;
  ownerId: string;
  requestId: string;
  conversationId: string | null;
  parentRequestId: string | null;
  leaseToken: number;
  workerSlot?: number;
  capacityRevision?: number;
  permitValidUntil?: number;
  writerGeneration: number;
  workflowEpoch: number;
  revision: number;
  deadlineAt: Date;
  input: StartResearchInputV1;
  policyVersion: string;
  profileVersion: string;
  termsVersion: string;
  sourcePolicyVersion: string;
};

export type ValidatedResearchAdmission = {
  ownerId: string;
  requestId: string;
  requestHash: string;
  conversationId: string | null;
  parentRequestId: string | null;
  delegationId: string | null;
  input: StartResearchInputV1;
  packetHash?: string;
  researchLiteBrief?: ResearchLiteAcceptedBriefV1;
  writerGeneration: number;
  deadlineAt: Date;
  deliveryUntil: Date | null;
  workingExpiresAt: Date;
  metadataExpiresAt: Date;
  policyVersion: string;
  profileVersion: string;
  termsVersion: string;
  sourcePolicyVersion: string;
  useV2: boolean;
  researchProviderPin?: 'deepseek' | 'vibi' | 'groq' | 'openai-compatible';
  executionSessionId: string;
  now: Date;
  traceId: string;
  causationId: string;
};

export function deriveResearchDisplayState(
  status: ResearchViewV1['status'],
  executionState: ResearchViewV1['executionState'],
  hasLease: boolean,
): ResearchDisplayState {
  if (status === 'COMPLETED') return 'COMPLETED';
  if (status === 'PARTIAL') return 'PARTIAL';
  if (status === 'CANCELLED') return 'CANCELLED';
  if (status === 'EXPIRED') return 'EXPIRED';
  if (status === 'FAILED') return 'FAILED';
  if (executionState === 'RECOVERING') return 'CHECKING_OUTCOME';
  if (executionState === 'WAIT_CAPACITY') return 'WAIT_CAPACITY';
  if (status === 'QUEUED' && !hasLease) return 'QUEUED';
  return 'RUNNING';
}

export function deriveResearchSafeMessageCode(displayState: ResearchDisplayState, deliveryState: string): string {
  switch (displayState) {
    case 'QUEUED':
      return 'RESEARCH_QUEUED';
    case 'WAIT_CAPACITY':
      return 'CAPACITY_WAIT';
    case 'RUNNING':
      return 'RESEARCH_RUNNING';
    case 'CHECKING_OUTCOME':
      return 'OUTCOME_CHECKING';
    case 'COMPLETED':
      return deliveryState === 'JOINED' ? 'RESEARCH_DELIVERED' : 'RESEARCH_COMPLETED';
    case 'PARTIAL':
      return deliveryState === 'JOINED' ? 'RESEARCH_PARTIAL_DELIVERED' : 'RESEARCH_PARTIAL';
    case 'CANCELLED':
      return 'RESEARCH_CANCELLED';
    case 'EXPIRED':
      return 'TASK_EXPIRED';
    case 'FAILED':
      return 'RESEARCH_FAILED';
  }
}

export function toResearchTaskSummary(
  row: {
    id: string;
    conversationId: string | null;
    delegationId?: string | null;
    delegation?: { originTurnId: string } | null;
    status: string;
    reason?: string | null;
    revision: number;
    workflowEpoch: number;
    handoffStatus: string;
    input: unknown;
    result: unknown;
    resultHash?: string | null;
    usageJournal: unknown;
    leaseUntil?: Date | null;
    workingExpiresAt: Date;
    acceptedAt: Date;
    updatedAt: Date;
  },
  now = new Date(),
): ResearchTaskSummaryV1 {
  const parsedStatus = researchTaskStatusSchema.safeParse(row.status);
  const rawStatus = parsedStatus.success ? parsedStatus.data : 'FAILED';
  const publicationIntegrity = rawStatus === 'COMPLETED' || rawStatus === 'PARTIAL'
    ? classifyResearchPublicationIntegrity({
        taskStatus: rawStatus,
        taskReason: row.reason,
        result: row.result,
        resultHash: row.resultHash,
        journal: row.usageJournal,
      })
    : 'LEGACY';
  const publicationInvalid = publicationIntegrity === 'INVALID';
  const publicationRejected = publicationInvalid && (rawStatus === 'COMPLETED' || rawStatus === 'PARTIAL');
  const status = publicationRejected ? 'FAILED' : rawStatus;
  const isTerminal = TERMINAL_STATUSES.has(status);
  const parsedV2Journal = researchExecutionJournalV2Schema.safeParse(row.usageJournal);
  const hasBlockedUnknown = parsedV2Journal.success
    && Object.values(parsedV2Journal.data.steps).some((s) => s.status === 'BLOCKED_UNKNOWN');
  const executionState: ResearchTaskSummaryV1['executionState'] = hasBlockedUnknown
    ? 'RECOVERING'
    : isTerminal
      ? 'TERMINAL'
      : parsedV2Journal.success && parsedV2Journal.data.waitState
        ? 'WAIT_CAPACITY'
        : 'ACTIVE';
  const hasActiveLease = Boolean(row.leaseUntil && row.leaseUntil.getTime() > now.getTime());
  const displayState = deriveResearchDisplayState(status, executionState, hasActiveLease);
  const handoffStatus = publicationInvalid ? 'REJECTED' : row.handoffStatus;
  const deliveryState = (['NONE', 'PENDING', 'JOINED', 'REJECTED'].includes(handoffStatus)
    ? handoffStatus
    : 'NONE') as ResearchTaskSummaryV1['deliveryState'];
  const payloadExpired = row.workingExpiresAt.getTime() <= now.getTime();
  const parsedInput = startResearchInputV1Schema.safeParse(row.input);
  const rawTitle = !payloadExpired && parsedInput.success
    ? parsedInput.data.goal
    : 'Nghiên cứu công nghệ';
  const displayTitle = rawTitle.trim().slice(0, AGENT_COLLABORATION_BOUNDS.maxDisplayTitleChars) || 'Nghiên cứu công nghệ';
  const parsedResult = !payloadExpired ? researchResultV1Schema.safeParse(row.result) : { success: false as const };
  const reportAvailable = !publicationRejected && !payloadExpired
    && (status === 'COMPLETED' || status === 'PARTIAL')
    && parsedResult.success
    && publicationIntegrity !== 'INVALID'
    && publicationIntegrity !== 'NO_PUBLICATION';

  return researchTaskSummaryV1Schema.parse({
    id: row.id,
    conversationId: row.conversationId,
    originTurnId: row.delegation?.originTurnId ?? null,
    displayTitle,
    delegationId: row.delegationId ?? null,
    revision: row.revision,
    workflowEpoch: row.workflowEpoch,
    status,
    executionState,
    displayState,
    deliveryState,
    payloadExpiresAt: row.workingExpiresAt.toISOString(),
    reportAvailable,
    acceptedAt: row.acceptedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canCancel: !isTerminal,
    safeMessageCode: deriveResearchSafeMessageCode(displayState, deliveryState),
  });
}

export type ResearchClaimResult =
  | { kind: 'CLAIMED'; lease: ResearchLease }
  | { kind: 'BUSY_LEASE' }
  | { kind: 'STALE_TERMINAL'; reason: string }
  | { kind: 'RECOVERY_REQUIRED'; reason: 'GENERATION_RECOVERY_REQUIRED' | 'AUTHORITY_PAUSED' | 'HOLD_UNRESOLVED' };

export async function researchAdmissionLock(tx: Prisma.TransactionClient, ownerId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-research:admission:v1'), hashtext(${ownerId}))`;
}

export function createInitialLangGraphJournal(
  writerGeneration = 1,
  executionSessionId = resolveCurrentResearchExecutionSessionId(writerGeneration),
): ResearchExecutionJournalV1 {
  return researchExecutionJournalV1Schema.parse({
    version: 1,
    engine: 'LANGGRAPH_V1',
    executionSessionId,
    boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
    cursor: 'PLAN',
    logicalStepOrdinal: 0,
    taskWorkflowEpoch: 1,
    activeInferenceEpoch: 1,
    adaptationUsed: false,
    plan: null,
    pendingActions: [],
    actionHistory: [],
    candidateRefs: [],
    evidenceRefs: [],
    observation: null,
    lastDecision: null,
    readDebits: [],
    stepIntents: {},
    backupClaims: {},
    phaseIntents: {},
    resultCandidate: null,
  });
}

export function createInitialLangGraphJournalV2(
  workflowEpoch = 1,
  asOf = new Date().toISOString(),
  providerPin?: 'deepseek' | 'vibi' | 'groq' | 'openai-compatible',
  executionSessionId = resolveCurrentResearchExecutionSessionId(),
): ResearchExecutionJournalV2 {
  return researchExecutionJournalV2Schema.parse({
    version: 2,
    engine: 'LANGGRAPH_V2',
    executionSessionId,
    ...(providerPin ? { providerPin } : {}),
    boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
    taskWorkflowEpoch: workflowEpoch,
    cursor: 'PLAN',
    asOf,
    steps: {},
    artifacts: {},
    metrics: {},
  });
}

/** Initializes new quality tasks with the current immutable bounds snapshot. */
export function createInitialLangGraphQualityJournalV2(
  workflowEpoch = 1,
  asOf = new Date().toISOString(),
  providerPin?: 'deepseek' | 'vibi' | 'groq' | 'openai-compatible',
  executionSessionId = resolveCurrentResearchExecutionSessionId(),
  demo = false,
  researchLiteBrief?: ResearchLiteAcceptedBriefV1,
): ResearchExecutionJournalV2 {
  const bounds = researchLiteBrief
    ? (researchLiteBrief.criterionEvidenceV2 ? RESEARCH_QUALITY_BOUNDS_V6 : RESEARCH_QUALITY_BOUNDS_V7)
    : demo ? RESEARCH_QUALITY_BOUNDS_V5 : RESEARCH_QUALITY_BOUNDS_V4;
  return researchExecutionJournalV2Schema.parse({
    ...createInitialLangGraphJournalV2(workflowEpoch, asOf, providerPin, executionSessionId),
    boundsVersion: bounds.boundsVersion,
    qualityVersion: 1,
    quality: { bounds, contentVersion: 1, finalizationVersion: researchLiteBrief ? 3 : demo ? 2 : 1,
      ...(researchLiteBrief ? { researchLiteBrief } : {}),
      ...(researchLiteBrief?.criterionEvidenceV2 ? { methodVersion: 'criterion-evidence-v2' as const,
        criterionEvidenceV2: researchLiteBrief.criterionEvidenceV2 } : {}) },
  });
}

function toPhase(status: string, phase: string): ResearchViewV1['phase'] {
  if (TERMINAL_STATUSES.has(status)) return 'TERMINAL';
  if (['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(phase)) {
    return phase as ResearchViewV1['phase'];
  }
  return 'QUEUED';
}

export function toResearchView(row: {
  id: string;
  requestId: string;
  conversationId: string | null;
  status: string;
  phase: string;
  revision: number;
  workflowEpoch: number;
  handoffStatus: string;
  handoffRevision: number;
  input: unknown;
  result: unknown;
  resultHash?: string | null;
  handoff: unknown;
  usageJournal?: unknown;
  reason: string | null;
  delegationId?: string | null;
  delegation?: { originTurnId: string } | null;
  deliveryReason?: string | null;
  leaseUntil?: Date | null;
  workingExpiresAt?: Date;
  acceptedAt: Date;
  updatedAt: Date;
  deadlineAt: Date;
}, now = new Date()): ResearchViewV1 {
  const parsedInput = startResearchInputV1Schema.safeParse(row.input);
  const parsedResult = researchResultV1Schema.safeParse(row.result);
  const parsedHandoff = researchHandoffV1Schema.safeParse(row.handoff);
  const parsedV2Journal = researchExecutionJournalV2Schema.safeParse(row.usageJournal);
  const rawStatus = researchTaskStatusSchema.safeParse(row.status).success
    ? (row.status as ResearchViewV1['status'])
    : 'FAILED';
  const publicationIntegrity = rawStatus === 'COMPLETED' || rawStatus === 'PARTIAL'
    ? classifyResearchPublicationIntegrity({
        taskStatus: rawStatus,
        taskReason: row.reason,
        result: row.result,
        resultHash: row.resultHash,
        journal: row.usageJournal,
      })
    : 'LEGACY';
  const nowMs = now.getTime();
  const overdueActive = !TERMINAL_STATUSES.has(rawStatus) && nowMs >= row.deadlineAt.getTime();
  const publicationInvalid = publicationIntegrity === 'INVALID';
  const publicationRejected = publicationInvalid && (rawStatus === 'COMPLETED' || rawStatus === 'PARTIAL');
  const status: ResearchViewV1['status'] = overdueActive ? 'EXPIRED' : publicationRejected ? 'FAILED' : rawStatus;
  const isTerminal = TERMINAL_STATUSES.has(status);
  const ageMs = nowMs - row.updatedAt.getTime();
  const stale =
    overdueActive ||
    (isTerminal && ageMs > RESEARCH_BOUNDS.freshnessTtlMs);
  const reason = publicationRejected ? 'RESEARCH_OUTPUT_INVALID' : overdueActive ? (row.reason ?? 'EXPIRED') : row.reason;
  const handoffStatus = publicationInvalid || overdueActive && row.handoffStatus === 'PENDING' ? 'REJECTED' : row.handoffStatus;

  let v2Extras: Pick<ResearchViewV1, 'executionState' | 'nextCheckAt' | 'progress'> = {};
  if (parsedV2Journal.success) {
    const jv2 = parsedV2Journal.data;
    const stepRecords = Object.values(jv2.steps);
    const hasBlockedUnknown = stepRecords.some((s) => s.status === 'BLOCKED_UNKNOWN');
    const executionState: ResearchViewV1['executionState'] = hasBlockedUnknown
      ? 'RECOVERING'
      : isTerminal
        ? 'TERMINAL'
        : jv2.waitState
        ? 'WAIT_CAPACITY'
        : 'ACTIVE';
    const completedSteps = stepRecords.filter((s) => s.status === 'SETTLED').length;
    const totalSteps = Math.max(stepRecords.length, jv2.plan ? 3 : 2);
    v2Extras = {
      executionState,
      nextCheckAt: !isTerminal && jv2.waitState ? jv2.waitState.resumeAt : null,
      progress: {
        completedSteps,
        totalSteps,
        verifiedSources: jv2.evidenceRefs.length,
        verifiedSections: Object.keys(jv2.artifacts).length,
      },
    };
  }

  const payloadExpired = Boolean(row.workingExpiresAt && row.workingExpiresAt.getTime() <= Date.now());
  const summaryMeta = row.workingExpiresAt ? toResearchTaskSummary({
    id: row.id,
    conversationId: row.conversationId,
    delegationId: (row as { delegationId?: string | null }).delegationId ?? null,
    delegation: (row as { delegation?: { originTurnId: string } | null }).delegation ?? null,
    status,
    reason,
    revision: row.revision,
    workflowEpoch: row.workflowEpoch,
    handoffStatus,
    input: row.input,
    result: row.result,
    resultHash: row.resultHash,
    usageJournal: row.usageJournal,
    leaseUntil: (row as { leaseUntil?: Date | null }).leaseUntil ?? null,
    workingExpiresAt: row.workingExpiresAt,
    acceptedAt: row.acceptedAt,
    updatedAt: row.updatedAt,
  }) : undefined;

  const quality = parsedV2Journal.success ? parsedV2Journal.data.quality : undefined;
  const result = !publicationInvalid && !payloadExpired && parsedResult.success
    ? projectStructuredResearchReportForLearner(parsedResult.data, quality?.brief, quality?.goalCoverage)
    : null;
  const view: ResearchViewV1 = {
    id: row.id,
    requestId: row.requestId,
    conversationId: row.conversationId,
    status,
    phase: toPhase(status, row.phase),
    revision: row.revision,
    workflowEpoch: row.workflowEpoch,
    handoffStatus: (['NONE', 'PENDING', 'JOINED', 'REJECTED'].includes(handoffStatus)
      ? handoffStatus
      : 'NONE') as ResearchViewV1['handoffStatus'],
    handoffRevision: row.handoffRevision,
    goal: !payloadExpired && parsedInput.success ? parsedInput.data.goal : 'Nghiên cứu tài liệu công khai',
    language: parsedInput.success ? parsedInput.data.language : 'vi',
    ...(!payloadExpired && parsedInput.success
      ? {
          inputSnapshot: {
            ...(parsedInput.data.additionalContext ? { additionalContext: parsedInput.data.additionalContext } : {}),
            ...(parsedInput.data.researchMode ? { researchMode: parsedInput.data.researchMode } : {}),
            ...(parsedInput.data.constraints ? { constraints: parsedInput.data.constraints } : {}),
            ...(parsedInput.data.seeds.length > 0 ? { seeds: parsedInput.data.seeds } : {}),
            ...(parsedInput.data.versionConstraint ? { versionConstraint: parsedInput.data.versionConstraint } : {}),
          },
        }
      : {}),
    canCancel: !isTerminal,
    stale,
    ...(reason ? { reason } : {}),
    ...v2Extras,
    limitations: result?.limitations ?? [],
    result,
    handoff: !publicationInvalid && !payloadExpired && parsedHandoff.success ? parsedHandoff.data : null,
    ...(summaryMeta ? {
      delegationId: summaryMeta.delegationId,
      originTurnId: summaryMeta.originTurnId,
      displayTitle: summaryMeta.displayTitle,
      displayState: summaryMeta.displayState,
      payloadExpiresAt: summaryMeta.payloadExpiresAt,
      reportAvailable: summaryMeta.reportAvailable,
    } : {}),
    ...((row as { deliveryReason?: string | null }).deliveryReason !== undefined
      ? { deliveryReason: (row as { deliveryReason?: string | null }).deliveryReason ?? null }
      : {}),
    acceptedAt: row.acceptedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deadlineAt: row.deadlineAt.toISOString(),
  };

  return researchViewV1Schema.parse(view);
}

@Injectable()
export class ResearchTaskService {
  readonly leaseMs = LEASE_MS;
  private readonly jobEnqueuedListeners = new Set<() => void>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly optimizer: AiRequestOptimizerService = new AiRequestOptimizerService(),
    @Optional() private readonly capabilityService?: AiCapabilityService,
  ) {}

  onJobEnqueued(listener: () => void): () => void {
    this.jobEnqueuedListeners.add(listener);
    return () => { this.jobEnqueuedListeners.delete(listener); };
  }

  notifyJobEnqueued(): void {
    for (const listener of this.jobEnqueuedListeners) {
      listener();
    }
  }

  async getCapabilities(
    actorId?: string,
    env: NodeJS.ProcessEnv = process.env,
  ): Promise<ResearchCapabilityViewV1> {
    const authority = await this.prisma.aiRuntimeAuthority?.findUnique?.({
      where: { id: 'ai' },
      select: { state: true },
    });
    const authorityActive = authority ? authority.state === 'ACTIVE' : true;
    const researchDisabled = env.NEXEDU_RESEARCH_ENABLED === 'false';
    const browserActive = Boolean(browserLiveSession());
    const devSession = developmentSession();
    const devAllowed =
      !devSession ||
      (!devSession.isStopped() &&
        devSession.withinWindow() &&
        (!actorId || devSession.allows(actorId, undefined, 'COMPANION')));
    const runtimePolicy = loadAiPolicy(env, authorityActive);
    const useV2 = isResearchV2Enabled(actorId, env);
    const researchCandidates = runtimePolicy.capabilityCandidates['research-text'] ?? [];
    const primaryCandidate = researchCandidates[0];
    const primaryProfileEnabled = Boolean(
      researchCandidates.some((profile) => profile.enabled && profile.configured && profile.provider !== 'disabled'),
    );
    const primaryAvailable = Boolean(
      authorityActive && !researchDisabled && !browserActive && devAllowed
        && primaryCandidate?.enabled && primaryProfileEnabled,
    );

    const backupEnabled = authorityActive && !researchDisabled && !browserActive && devAllowed
      && (!devSession || Boolean(devSession.definition.operational)) && isResearchBackupEnabled(env);
    const backupCandidate = researchCandidates.find(
      (profile) => profile.enabled && profile.configured && profile.provider !== primaryCandidate?.provider,
    );
    const backupAvailable = Boolean(
      backupEnabled &&
        backupCandidate?.enabled &&
        backupCandidate.configured &&
        backupCandidate.routeVersion &&
        backupCandidate.termsVersion &&
        backupCandidate.disclosure,
    );

    let evaluatedRoutes: ResearchRouteCapabilityV2[] | undefined;
    let availabilityState: ResearchCapabilityViewV1['availabilityState'];
    let availabilityReason: string | undefined;

    if (!authorityActive || researchDisabled || browserActive || !devAllowed || !useV2) {
      availabilityState = 'BLOCKED';
      availabilityReason = !authorityActive
        ? 'RUNTIME_AUTHORITY_INACTIVE'
        : researchDisabled
          ? 'RESEARCH_DISABLED'
          : browserActive
            ? 'BROWSER_SESSION_LOCKED'
            : 'DEV_SESSION_BLOCKED';
      evaluatedRoutes = [];
    } else if (this.capabilityService) {
      try {
        const evalResult = await this.capabilityService.evaluateCapabilityRoutes('research-text');
        const dedupedByProvider = new Map<ResearchRouteCapabilityV2['provider'], ResearchRouteCapabilityV2>();
        for (const r of evalResult.routes) {
          const existing = dedupedByProvider.get(r.provider);
          const isBetter =
            !existing
            || (r.capacityState === 'AVAILABLE' && existing.capacityState !== 'AVAILABLE')
            || (r.capacityState === 'WAIT_CAPACITY' && existing.capacityState === 'UNAVAILABLE');
          if (isBetter) {
            dedupedByProvider.set(r.provider, {
              provider: r.provider,
              available: r.capacityState === 'AVAILABLE',
              capacityState: r.capacityState,
              profileVersion: r.profile.profileVersion,
              termsVersion: r.profile.termsVersion,
              disclosure: r.profile.disclosure ?? AI_POLICY.research.disclosure,
            });
          }
        }
        evaluatedRoutes = [...dedupedByProvider.values()];
        if (evaluatedRoutes.some((r) => r.capacityState === 'AVAILABLE')) {
          availabilityState = 'READY';
          availabilityReason = 'READY';
        } else if (evaluatedRoutes.some((r) => r.capacityState === 'WAIT_CAPACITY')) {
          availabilityState = 'WAIT_CAPACITY';
          availabilityReason = evalResult.earliestWaitDimension ?? 'CAPACITY_WAITING';
        } else {
          availabilityState = 'BLOCKED';
          availabilityReason = 'ALL_ROUTES_UNAVAILABLE';
        }
      } catch {
        // Keep fail-safe projection if capability probe throws unexpectedly.
      }
    }

    const primaryEvaluated = evaluatedRoutes?.[0];
    const backupEvaluated = primaryEvaluated
      ? evaluatedRoutes?.find((r) => r.provider !== primaryEvaluated.provider)
      : undefined;
    const primaryProvider = primaryEvaluated?.provider ?? primaryCandidate?.provider;

    return researchCapabilityViewV1Schema.parse({
      primary: primaryEvaluated
        ? {
            available: primaryAvailable && primaryEvaluated.available,
            profileVersion: primaryEvaluated.profileVersion,
            termsVersion: primaryEvaluated.termsVersion,
            disclosure: primaryEvaluated.disclosure,
          }
        : {
            available: primaryAvailable,
            profileVersion: primaryCandidate?.profileVersion ?? AI_POLICY.research.profileVersion,
            termsVersion: primaryCandidate?.termsVersion ?? AI_POLICY.research.termsVersion,
            disclosure: primaryCandidate?.disclosure ?? AI_POLICY.research.disclosure,
          },
      backup: backupEvaluated
        ? {
            available: backupAvailable && backupEvaluated.available,
            profileVersion: backupEvaluated.profileVersion,
            termsVersion: backupEvaluated.termsVersion,
            disclosure: backupEvaluated.disclosure,
          }
        : backupAvailable && backupCandidate
          ? {
              available: true,
              profileVersion: backupCandidate.profileVersion,
              termsVersion: backupCandidate.termsVersion,
              disclosure: backupCandidate.disclosure,
            }
          : {
              available: false,
              profileVersion: null,
              termsVersion: null,
              disclosure: null,
            },
      ...(availabilityState ? { availabilityState } : {}),
      ...(availabilityReason ? { availabilityReason } : {}),
      ...(evaluatedRoutes ? { routes: evaluatedRoutes } : {}),
      limits: {
        maxGoalLength: RESEARCH_BOUNDS.maxGoalLength,
        maxSeeds: RESEARCH_BOUNDS.maxSeeds,
        maxCustomFields: RESEARCH_BOUNDS.maxCustomFields,
        hardDeadlineMs: useV2
          ? (isResearchQualityEnabled()
              ? (primaryProvider === 'deepseek' ? RESEARCH_QUALITY_BOUNDS_V7 : RESEARCH_QUALITY_BOUNDS_V4)
              : RESEARCH_GRAPH_V2_BOUNDS).hardDeadlineMs
          : RESEARCH_BOUNDS.hardDeadlineMs,
      },
      approvedPublishers: APPROVED_PUBLISHERS.map((publisher) => ({
        publisherKey: publisher.publisherKey,
        label: publisher.label,
        host: publisher.host,
      })),
    });
  }

  async startResearch(
    ownerId: string,
    rawInput: unknown,
    options: {
      conversationId?: string;
      parentRequestId?: string;
      traceId: string;
      internalCriterionEvidenceV2?: ResearchCriterionEvidenceV2Request;
    },
  ): Promise<ResearchViewV1> {
    const parsed = startResearchInputV1Schema.safeParse(rawInput);
    if (!parsed.success) {
      throw new AgentRuntimeError('INVALID_INPUT', 400);
    }
    const input = parsed.data;
    const resolvedCriterionEvidenceV2 = options.internalCriterionEvidenceV2 ?? resolveDevelopmentSsrcDemoBinding(input);
    const conversationId = options.conversationId ?? null;
    const parentRequestId = options.parentRequestId ?? (conversationId ? randomUUID() : null);

    const requestHash = serviceBodyHash({
      goal: input.goal,
      ...(input.additionalContext ? { additionalContext: input.additionalContext } : {}),
      seeds: input.seeds,
      language: input.language,
      ...(input.researchMode ? { researchMode: input.researchMode } : {}),
      ...(input.constraints ? { constraints: input.constraints } : {}),
      ...(resolvedCriterionEvidenceV2 ? { criterionEvidenceV2: resolvedCriterionEvidenceV2 } : {}),
      asOf: input.asOf ?? null,
      versionConstraint: input.versionConstraint ?? null,
      consent: input.consent,
      backupConsent: input.backupConsent ?? null,
      conversationId,
    });

    const useV2 = isResearchV2Enabled(ownerId);
    const routeEvaluation = useV2 && this.capabilityService
      ? await this.capabilityService.evaluateCapabilityRoutes('research-text')
      : undefined;
    const preEvaluatedRoutes = useV2
      ? (routeEvaluation
          ? routeEvaluation.routes.map((r) => r.profile)
          : loadAiPolicy(process.env, true).capabilityCandidates['research-text'])
      : undefined;

    const outcome = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      await researchAdmissionLock(tx, ownerId);

      if (conversationId) {
        const conv = await tx.learningCompanionConversation.findFirst({
          where: { id: conversationId, ownerId, status: 'ACTIVE' },
          select: { id: true },
        });
        if (!conv) {
          throw new AgentRuntimeError('NOT_FOUND', 404);
        }
      }

      const existing = await tx.researchTask.findUnique({
        where: { ownerId_requestId: { ownerId, requestId: input.requestId } },
      });
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new AgentRuntimeError('REQUEST_MISMATCH', 409);
        }
        return { created: false, view: toResearchView(existing) };
      }

      const now = new Date();

      if (routeEvaluation?.governanceRevision !== undefined) {
        await lockAiGovernanceRevision(tx);
        const currentGovernance = await tx.aiGovernanceConfig.findUnique({
          where: { id: 'ai' },
          select: { revision: true },
        });
        if ((currentGovernance?.revision ?? 0) !== routeEvaluation.governanceRevision) {
          throw new AgentRuntimeError('CONSENT_STALE', 409);
        }
      }

      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityPolicy: true, capacityRevision: true },
      });
      if (!authority || authority.state !== 'ACTIVE') {
        throw new AgentRuntimeError('UNAVAILABLE', 503);
      }
      const capacityPolicy = loadAuthorityCapacityPolicy(authority);

      // Expire any overdue unleased task for this actor before counting outstanding capacity
      const overdueCandidates = typeof tx.researchTask.findMany === 'function'
        ? await tx.researchTask.findMany({
            where: {
              ownerId,
              status: { in: [...RESEARCH_ACTIVE_STATUSES] },
              deadlineAt: { lte: now },
              OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
            },
            select: { id: true, revision: true, handoffStatus: true, deadlineAt: true, leaseUntil: true },
          })
        : typeof tx.researchTask.findFirst === 'function'
          ? await tx.researchTask.findFirst({
              where: { ownerId, status: { in: [...RESEARCH_ACTIVE_STATUSES] } },
              select: { id: true, revision: true, handoffStatus: true, deadlineAt: true, leaseUntil: true },
            }).then((row) => (
              row && row.deadlineAt.getTime() <= now.getTime()
                && (!row.leaseUntil || row.leaseUntil.getTime() <= now.getTime())
                ? [row]
                : []
            ))
          : [];
      for (const staleTask of overdueCandidates) {
        await tx.researchTask.updateMany({
          where: {
            id: staleTask.id,
            ownerId,
            revision: staleTask.revision,
            status: { in: [...RESEARCH_ACTIVE_STATUSES] },
          },
          data: {
            status: 'EXPIRED',
            phase: 'TERMINAL',
            reason: 'EXPIRED',
            revision: { increment: 1 },
            workflowEpoch: { increment: 1 },
            leaseUntil: null,
            workerSlot: null,
            handoffStatus: staleTask.handoffStatus === 'PENDING' ? 'REJECTED' : staleTask.handoffStatus,
          },
        });
      }

      if (typeof tx.researchTask.count === 'function') {
        const [globalOutstanding, actorOutstanding] = await Promise.all([
          tx.researchTask.count({ where: { status: { in: [...RESEARCH_ACTIVE_STATUSES] } } }),
          tx.researchTask.count({ where: { ownerId, status: { in: [...RESEARCH_ACTIVE_STATUSES] } } }),
        ]);
        if (
          globalOutstanding >= capacityPolicy.maxOutstandingResearch ||
          actorOutstanding >= capacityPolicy.maxOutstandingResearchPerActor
        ) {
          throw new AgentRuntimeError('CAPACITY_WAIT', 429);
        }
      }

      if (!useV2) throw new AgentRuntimeError('UNAVAILABLE', 503);
      const routes = preEvaluatedRoutes ?? [];
      const primary = routes.find(profile => profile.enabled
        && ['deepseek', 'vibi', 'openai-compatible', 'groq'].includes(profile.provider)
        && profile.profileVersion === input.consent.profileVersion
        && profile.termsVersion === input.consent.termsVersion);
      if (!primary) throw new AgentRuntimeError('CONSENT_STALE', 409);
      const researchProviderPin = primary.provider as 'deepseek' | 'vibi' | 'groq' | 'openai-compatible';
      const useResearchLite = useV2 && isResearchQualityEnabled() && researchProviderPin === 'deepseek';
      if (resolvedCriterionEvidenceV2 && !useResearchLite) throw new AgentRuntimeError('UNAVAILABLE', 503);
      const deadlineAt = new Date(now.getTime() + (useResearchLite
        ? (resolvedCriterionEvidenceV2 ? RESEARCH_QUALITY_BOUNDS_V6 : RESEARCH_QUALITY_BOUNDS_V7)
        : isResearchQualityEnabled() ? RESEARCH_QUALITY_BOUNDS_V4 : RESEARCH_GRAPH_V2_BOUNDS).hardDeadlineMs);
      if (primary.provider === 'vibi' && process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON && !loadVibiResearchTaskAuthorization({
        id: input.requestId, requestId: input.requestId, ownerId, input, sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
        acceptedAt: now, deadlineAt, conversationId, parentRequestId, status: 'QUEUED',
      }, process.env, now.getTime())) throw new AgentRuntimeError('FORBIDDEN', 403);
      const workingExpiresAt = new Date(now.getTime() + RESEARCH_BOUNDS.payloadRetentionDays * 86_400_000);
      const metadataExpiresAt = new Date(now.getTime() + RESEARCH_BOUNDS.metadataRetentionDays * 86_400_000);

      const writerGeneration = authority?.generation ?? 1;

      const deterministicMatch =
        !resolvedCriterionEvidenceV2 && input.seeds.length === 0 && !input.versionConstraint && !input.constraints && !input.additionalContext
          ? this.optimizer.matchDeterministicIntent({
              agent: 'AGENT_2_RESEARCH',
              text: input.goal,
              actorContext: { authenticated: true, role: 'LEARNER' },
            })
          : undefined;
      if (deterministicMatch) {
        const nowIso = now.toISOString();
        const deterministicResult = researchResultV1Schema.parse({
          version: 1,
          status: 'COMPLETE',
          summary: deterministicMatch.text,
          findings: [],
          sources: [],
          conflicts: [],
          limitations: [],
          ...(deterministicMatch.nextCheck ? { nextCheck: deterministicMatch.nextCheck } : {}),
          asOf: nowIso,
          reportMeta: {
            researchMode: input.researchMode ?? 'GENERAL_RESEARCH',
            generatedAt: nowIso,
          },
        });
        const task = await tx.researchTask.create({
          data: {
            ownerId,
            requestId: input.requestId,
            requestHash,
            parentRequestId,
            conversationId,
            status: 'COMPLETED',
            phase: 'TERMINAL',
            writerGeneration,
            revision: 1,
            backgroundRevision: 1,
            workflowEpoch: 1,
            deadlineAt,
            workingExpiresAt,
            metadataExpiresAt,
            policyVersion: AI_POLICY.research.policyVersion,
            profileVersion: input.consent.profileVersion,
            termsVersion: input.consent.termsVersion,
            sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
            input: input as unknown as Prisma.InputJsonValue,
            result: deterministicResult as unknown as Prisma.InputJsonValue,
            resultHash: serviceBodyHash(deterministicResult),
            handoffStatus: 'NONE',
            handoffRevision: 0,
          },
        });
        recordAiTaskTerminal('completed');
        return { created: false, view: toResearchView(task) };
      }

      const executionSessionId = resolveCurrentResearchExecutionSessionId(writerGeneration);
      const task = await this.admitResearch(tx, {
        ownerId,
        requestId: input.requestId,
        requestHash,
        conversationId,
        parentRequestId,
        delegationId: null,
        input,
        ...(useResearchLite ? { researchLiteBrief: buildStandaloneResearchLiteBrief(input, resolvedCriterionEvidenceV2) } : {}),
        writerGeneration,
        deadlineAt,
        deliveryUntil: conversationId ? workingExpiresAt : null,
        workingExpiresAt,
        metadataExpiresAt,
        policyVersion: AI_POLICY.research.policyVersion,
        profileVersion: input.consent.profileVersion,
        termsVersion: input.consent.termsVersion,
        sourcePolicyVersion: useResearchLite ? PUBLISHER_INDEX_POLICY_VERSION_V2 : PUBLISHER_INDEX_POLICY_VERSION,
        useV2,
        researchProviderPin,
        executionSessionId,
        now,
        traceId: options.traceId,
        causationId: input.requestId,
      });

      return { created: true, view: toResearchView(task) };
    });

    if (outcome.created) {
      this.notifyJobEnqueued();
    }
    return outcome.view;
  }

  /**
   * Shared transactional admission helper used by both standalone startResearch
   * and delegated accept (T1). Caller must already hold authority + admission locks.
   */
  async admitResearch(
    tx: Prisma.TransactionClient,
    validated: ValidatedResearchAdmission,
  ) {
    // Keep task.input strictly compliant with startResearchInputV1Schema;
    // packetHash is authoritatively stored on the linked ResearchDelegation row via delegationId.
    const task = await tx.researchTask.create({
      data: {
        ownerId: validated.ownerId,
        requestId: validated.requestId,
        requestHash: validated.requestHash,
        parentRequestId: validated.parentRequestId,
        conversationId: validated.conversationId,
        ...(validated.delegationId ? { delegationId: validated.delegationId } : {}),
        status: 'QUEUED',
        phase: 'QUEUED',
        writerGeneration: validated.writerGeneration,
        revision: 1,
        backgroundRevision: 1,
        workflowEpoch: 1,
        deadlineAt: validated.deadlineAt,
        ...(validated.deliveryUntil ? { deliveryUntil: validated.deliveryUntil } : {}),
        workingExpiresAt: validated.workingExpiresAt,
        metadataExpiresAt: validated.metadataExpiresAt,
        policyVersion: validated.policyVersion,
        profileVersion: validated.profileVersion,
        termsVersion: validated.termsVersion,
        sourcePolicyVersion: validated.sourcePolicyVersion,
        input: validated.input as unknown as Prisma.InputJsonValue,
        ...(validated.useV2
          ? {
              usageJournal: (isResearchQualityEnabled()
                ? createInitialLangGraphQualityJournalV2(1, validated.now.toISOString(), validated.researchProviderPin,
                  validated.executionSessionId, validated.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2,
                  validated.researchLiteBrief)
                : createInitialLangGraphJournalV2(1, validated.now.toISOString(), validated.researchProviderPin,
                  validated.executionSessionId)) as unknown as Prisma.InputJsonValue,
            }
          : isResearchGraphEnabled(validated.ownerId)
            ? {
                usageJournal: createInitialLangGraphJournal(
                  validated.writerGeneration,
                  validated.executionSessionId,
                ) as unknown as Prisma.InputJsonValue,
              }
            : {}),
        handoffStatus: validated.conversationId ? 'PENDING' : 'NONE',
        handoffRevision: 0,
      },
    });

    await enqueueBackgroundJobV3(tx, {
      kind: 'RUN_RESEARCH',
      targetId: task.id,
      targetRevision: task.backgroundRevision,
      writerGeneration: task.writerGeneration,
      workflowEpoch: task.workflowEpoch,
      profileVersion: task.profileVersion,
      expiresAt: validated.deadlineAt.toISOString(),
      traceId: validated.traceId,
      causationId: validated.causationId,
    });

    return task;
  }

  async getResearchTask(
    ownerId: string,
    researchTaskId: string,
    conversationId?: string,
  ): Promise<ResearchViewV1> {
    const row = await this.prisma.researchTask.findFirst({
      where: {
        id: researchTaskId,
        ownerId,
        ...(conversationId ? { conversationId } : {}),
      },
      include: { delegation: { select: { originTurnId: true } } },
    });
    if (!row) {
      throw new AgentRuntimeError('NOT_FOUND', 404);
    }
    return toResearchView(row);
  }

  async getResearchTaskForPdf(
    ownerId: string,
    researchTaskId: string,
    conversationId?: string,
  ): Promise<{
    id: string;
    goal: string;
    language: 'vi' | 'en';
    acceptedAt: Date;
    updatedAt: Date;
    inputSnapshot?: ResearchInputSnapshotV1;
    result: NonNullable<ResearchViewV1['result']>;
  }> {
    const row = await this.prisma.researchTask.findFirst({
      where: {
        id: researchTaskId,
        ownerId,
        ...(conversationId ? { conversationId } : {}),
      },
    });
    if (!row) {
      throw new AgentRuntimeError('NOT_FOUND', 404);
    }
    if (row.workingExpiresAt.getTime() <= Date.now()) {
      throw new AgentRuntimeError('REPORT_EXPIRED', 410);
    }
    const parsedResult = researchResultV1Schema.safeParse(row.result);
    if (!['COMPLETED', 'PARTIAL'].includes(row.status) || !parsedResult.success) {
      throw new AgentRuntimeError('REPORT_NOT_READY', 409);
    }
    const publicationIntegrity = classifyResearchPublicationIntegrity({
      taskStatus: row.status,
      taskReason: row.reason,
      result: row.result,
      resultHash: row.resultHash,
      journal: row.usageJournal,
    });
    if (publicationIntegrity === 'INVALID' || publicationIntegrity === 'NO_PUBLICATION') {
      throw new AgentRuntimeError('REPORT_NOT_READY', 409);
    }

    const journal = researchExecutionJournalV2Schema.safeParse(row.usageJournal);
    if (journal.success && parsedResult.data.sources.length > 0) {
      const evidenceById = new Map(journal.data.evidenceRefs.map(item => [item.evidenceId, item]));
      const nowMs = Date.now();
      const allowedScope = row.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2 ? APPROVED_PUBLISHER_SCOPE_V2 : undefined;
      for (const source of parsedResult.data.sources) {
        const ref = evidenceById.get(source.evidenceId);
        if (ref && !isResearchEvidenceProviderExportable(ref, nowMs, allowedScope)) {
          throw new AgentRuntimeError('REPORT_NOT_READY', 409);
        }
      }
    }

    const rawInput =
      typeof row.input === 'object' && row.input !== null && !Array.isArray(row.input)
        ? (row.input as Record<string, unknown>)
        : {};
    const parsedInput = startResearchInputV1Schema.safeParse(row.input);
    const goal = parsedInput.success
      ? parsedInput.data.goal
      : typeof rawInput.goal === 'string' && rawInput.goal.trim()
        ? rawInput.goal.trim().slice(0, RESEARCH_BOUNDS.maxGoalLength)
        : 'Nghiên cứu công nghệ';
    const language = parsedInput.success
      ? parsedInput.data.language
      : rawInput.language === 'en'
        ? 'en'
        : 'vi';
    const inputSnapshot: ResearchInputSnapshotV1 | undefined = parsedInput.success
      ? {
          ...(parsedInput.data.additionalContext ? { additionalContext: parsedInput.data.additionalContext } : {}),
            ...(parsedInput.data.researchMode ? { researchMode: parsedInput.data.researchMode } : {}),
          ...(parsedInput.data.constraints ? { constraints: parsedInput.data.constraints } : {}),
          ...(parsedInput.data.seeds.length > 0 ? { seeds: parsedInput.data.seeds } : {}),
          ...(parsedInput.data.versionConstraint ? { versionConstraint: parsedInput.data.versionConstraint } : {}),
        }
      : undefined;

    const quality = journal.success ? journal.data.quality : undefined;
    return {
      id: row.id,
      goal,
      language,
      acceptedAt: row.acceptedAt,
      updatedAt: row.updatedAt,
      ...(inputSnapshot && Object.keys(inputSnapshot).length > 0 ? { inputSnapshot } : {}),
      result: projectStructuredResearchReportForLearner(parsedResult.data, quality?.brief, quality?.goalCoverage),
    };
  }

  async listResearchTasks(
    ownerId: string,
    conversationId?: string,
    cursor?: string,
    scope: 'all' | 'active' = 'all',
    limit?: number,
  ): Promise<ResearchListViewV1> {
    if (conversationId) {
      const conversation = await this.prisma.learningCompanionConversation.findFirst({
        where: { id: conversationId, ownerId },
        select: { id: true },
      });
      if (!conversation) {
        throw new AgentRuntimeError('NOT_FOUND', 404);
      }
    }

    const pageSize =
      typeof limit === 'number' && Number.isFinite(limit)
        ? Math.min(20, Math.max(1, Math.trunc(limit)))
        : 20;
    let cursorFilter: Prisma.ResearchTaskWhereInput = {};
    if (cursor) {
      const [ts, id] = cursor.split('|');
      const parsedDate = ts ? new Date(ts) : null;
      if (parsedDate && !Number.isNaN(parsedDate.getTime()) && id) {
        cursorFilter = {
          OR: [
            { acceptedAt: { lt: parsedDate } },
            { acceptedAt: parsedDate, id: { lt: id } },
          ],
        };
      }
    }

    const rows = await this.prisma.researchTask.findMany({
      where: {
        ownerId,
        ...(conversationId ? { conversationId } : {}),
        ...(scope === 'active' ? { status: { in: [...RESEARCH_ACTIVE_STATUSES] } } : {}),
        ...cursorFilter,
      },
      include: { delegation: { select: { originTurnId: true } } },
      orderBy: [{ acceptedAt: 'desc' }, { id: 'desc' }],
      take: pageSize + 1,
    });

    const hasMore = rows.length > pageSize;
    const pageRows = rows.slice(0, pageSize);
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last ? `${last.acceptedAt.toISOString()}|${last.id}` : null;

    return {
      items: pageRows.map((row) => toResearchView(row)),
      nextCursor,
    };
  }

  async cancelResearchTask(
    ownerId: string,
    researchTaskId: string,
    rawInput: unknown,
    conversationId?: string,
  ): Promise<ResearchViewV1> {
    const parsed = researchCancelInputV1Schema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new AgentRuntimeError('INVALID_INPUT', 400);
    }
    const input: ResearchCancelInputV1 = parsed.data;

    const existing = await this.prisma.researchTask.findFirst({
      where: {
        id: researchTaskId,
        ownerId,
        ...(conversationId ? { conversationId } : {}),
      },
      include: { delegation: { select: { originTurnId: true } } },
    });
    if (!existing) {
      throw new AgentRuntimeError('NOT_FOUND', 404);
    }
    if (TERMINAL_STATUSES.has(existing.status)) {
      return toResearchView(existing);
    }
    if (input.expectedRevision !== undefined && existing.revision !== input.expectedRevision) {
      throw new AgentRuntimeError('CONFLICT', 409);
    }

    let current = existing;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const updated = await this.prisma.researchTask.updateMany({
        where: {
          id: current.id,
          ownerId,
          revision: current.revision,
          workflowEpoch: current.workflowEpoch,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status: 'CANCELLED',
          phase: 'TERMINAL',
          reason: 'CANCELLED',
          revision: { increment: 1 },
          workflowEpoch: { increment: 1 },
          leaseUntil: null,
          workerSlot: null,
          handoffStatus: current.handoffStatus === 'PENDING' ? 'REJECTED' : current.handoffStatus,
        },
      });
      if (updated.count === 1) {
        recordAiTaskTerminal('cancelled');
        const latest = await this.prisma.researchTask.findUnique({
          where: { id: existing.id },
          include: { delegation: { select: { originTurnId: true } } },
        });
        if (!latest) throw new AgentRuntimeError('NOT_FOUND', 404);
        return toResearchView(latest);
      }

      const latest = await this.prisma.researchTask.findFirst({
        where: { id: existing.id, ownerId, ...(conversationId ? { conversationId } : {}) },
        include: { delegation: { select: { originTurnId: true } } },
      });
      if (!latest) throw new AgentRuntimeError('NOT_FOUND', 404);
      if (TERMINAL_STATUSES.has(latest.status)) return toResearchView(latest);
      if (input.expectedRevision !== undefined || attempt === 1) {
        throw new AgentRuntimeError('CONFLICT', 409);
      }
      current = latest;
    }
    throw new AgentRuntimeError('CONFLICT', 409);
  }

  async claim(targetId: string, job: AiBackgroundJobV3): Promise<ResearchClaimResult> {
    const now = new Date();

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = ${'ai'} FOR UPDATE`;
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-operator:admission:v1'))`;
        }
        const authority = await tx.aiRuntimeAuthority.findUnique({
          where: { id: 'ai' },
          select: { generation: true, state: true, capacityPolicy: true, capacityRevision: true },
        });
        const capacityPolicy = loadAuthorityCapacityPolicy(authority);
        const leaseUntil = new Date(now.getTime() + capacityPolicy.leaseMs);
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${targetId} FOR UPDATE`;
        const task = await tx.researchTask.findUnique({ where: { id: targetId } });
        if (!task) {
          return { kind: 'STALE_TERMINAL', reason: 'TARGET_MISSING' };
        }
        if (
          !authority ||
          authority.generation !== job.writerGeneration ||
          task.writerGeneration !== job.writerGeneration
        ) {
          return { kind: 'RECOVERY_REQUIRED', reason: 'GENERATION_RECOVERY_REQUIRED' };
        }
        if (authority.state !== 'ACTIVE') {
          return { kind: 'RECOVERY_REQUIRED', reason: 'AUTHORITY_PAUSED' };
        }
        if (task.backgroundRevision !== job.targetRevision || task.workflowEpoch !== job.workflowEpoch) {
          return { kind: 'STALE_TERMINAL', reason: 'TARGET_SUPERSEDED' };
        }
        if (!RESEARCH_ACTIVE_STATUSES.includes(task.status as (typeof RESEARCH_ACTIVE_STATUSES)[number])) {
          return { kind: 'STALE_TERMINAL', reason: `TASK_${task.status}` };
        }
        const sessionCheck = evaluateResearchExecutionSessionAndWindow({
          acceptedAt: task.acceptedAt,
          nowMs: now.getTime(),
          usageJournal: task.usageJournal,
          currentExecutionSessionId: resolveCurrentResearchExecutionSessionId(authority.generation),
        });
        const deadlineExpired = task.deadlineAt <= now || Date.parse(job.expiresAt) <= now.getTime();
        const windowExpired = !sessionCheck.allowed && sessionCheck.reason === 'RESEARCH_DISPATCH_WINDOW_EXPIRED';
        if (deadlineExpired || windowExpired) {
          await tx.researchTask.updateMany({
            where: { id: task.id, revision: task.revision, workflowEpoch: task.workflowEpoch },
            data: {
              status: 'EXPIRED',
              phase: 'TERMINAL',
              reason: 'EXPIRED',
              revision: { increment: 1 },
              workflowEpoch: { increment: 1 },
              leaseUntil: null,
              workerSlot: null,
              handoffStatus: task.handoffStatus === 'PENDING' ? 'REJECTED' : task.handoffStatus,
            },
          });
          return { kind: 'STALE_TERMINAL', reason: deadlineExpired ? 'TARGET_EXPIRED' : 'RESEARCH_DISPATCH_WINDOW_EXPIRED' };
        }
        if (!sessionCheck.allowed) {
          if (await hasUnresolvedResearchProviderDispatch(tx, task.usageJournal)) {
            return { kind: 'RECOVERY_REQUIRED', reason: 'HOLD_UNRESOLVED' };
          }
          await tx.researchTask.updateMany({
            where: { id: task.id, revision: task.revision, workflowEpoch: task.workflowEpoch },
            data: {
              status: 'EXPIRED',
              phase: 'TERMINAL',
              reason: 'EXECUTION_SESSION_EXPIRED',
              revision: { increment: 1 },
              workflowEpoch: { increment: 1 },
              leaseUntil: null,
              workerSlot: null,
              handoffStatus: task.handoffStatus === 'PENDING' ? 'REJECTED' : task.handoffStatus,
            },
          });
          return { kind: 'STALE_TERMINAL', reason: sessionCheck.reason };
        }
        if (task.leaseUntil && task.leaseUntil > now) {
          return { kind: 'BUSY_LEASE' };
        }

        // Shared DB slot allocation under authority + advisory lock (§10.1 / WP3)
        let workerSlot: number | null = 0;
        if (typeof tx.researchTask.findMany === 'function') {
          workerSlot = await allocateExecutionSlot(tx, {
            lane: 'RESEARCH',
            ownerId: task.ownerId,
            targetId: task.id,
            policy: capacityPolicy,
            now,
          });
          if (workerSlot === null) {
            return { kind: 'BUSY_LEASE' };
          }
        }

        const nextLeaseToken = task.leaseToken + 1;
        const bound = await bindBackgroundJob(tx, job, nextLeaseToken);
        if (!bound) {
          return { kind: 'BUSY_LEASE' };
        }

        const updated = await tx.researchTask.updateMany({
          where: {
            id: task.id,
            revision: task.revision,
            workflowEpoch: task.workflowEpoch,
            leaseToken: task.leaseToken,
            status: { in: [...RESEARCH_ACTIVE_STATUSES] },
          },
          data: {
            leaseToken: nextLeaseToken,
            leaseUntil,
            heartbeatAt: now,
            workerSlot,
            lastScheduledAt: now,
            status: task.status === 'QUEUED' ? 'PLANNING' : task.status,
            phase: task.phase === 'QUEUED' ? 'PLANNING' : task.phase,
            revision: { increment: 1 },
          },
        });
        if (updated.count !== 1) {
          throw new RollbackResearchClaimError({ kind: 'BUSY_LEASE' });
        }

        const parsedInput = startResearchInputV1Schema.safeParse(task.input);
        if (!parsedInput.success) {
          throw new RollbackResearchClaimError({ kind: 'STALE_TERMINAL', reason: 'INVALID_TASK_INPUT' });
        }

        return {
          kind: 'CLAIMED',
          lease: {
            taskId: task.id,
            ownerId: task.ownerId,
            requestId: task.requestId,
            conversationId: task.conversationId,
            parentRequestId: task.parentRequestId,
            leaseToken: nextLeaseToken,
            workerSlot,
            capacityRevision: capacityPolicy.revision,
            writerGeneration: task.writerGeneration,
            workflowEpoch: task.workflowEpoch,
            revision: task.revision + 1,
            deadlineAt: task.deadlineAt,
            input: parsedInput.data,
            policyVersion: task.policyVersion,
            profileVersion: task.profileVersion,
            termsVersion: task.termsVersion,
            sourcePolicyVersion: task.sourcePolicyVersion,
          },
        };
      });
    } catch (error) {
      if (error instanceof RollbackResearchClaimError) {
        return error.result;
      }
      throw error;
    }
  }

  async renewLease(lease: ResearchLease, permitValidUntil: number): Promise<boolean> {
    const now = new Date();
    const renewalUntil = Math.min(now.getTime() + LEASE_MS, permitValidUntil, lease.deadlineAt.getTime());
    if (!Number.isSafeInteger(renewalUntil) || renewalUntil <= now.getTime()) return false;
    return this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true },
      });
      if (!authority || authority.state !== 'ACTIVE' || authority.generation !== lease.writerGeneration) {
        return false;
      }
      const res = await tx.researchTask.updateMany({
        where: {
          id: lease.taskId,
          leaseToken: lease.leaseToken,
          workflowEpoch: lease.workflowEpoch,
          writerGeneration: lease.writerGeneration,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
          leaseUntil: { gt: now },
          deadlineAt: { gt: now },
        },
        data: {
          leaseUntil: new Date(renewalUntil),
          heartbeatAt: now,
        },
      });
      return res.count === 1;
    });
  }

  async releaseLease(lease: ResearchLease): Promise<void> {
    await this.prisma.researchTask.updateMany({
      where: {
        id: lease.taskId,
        leaseToken: lease.leaseToken,
        workflowEpoch: lease.workflowEpoch,
      },
      data: {
        leaseUntil: null,
        workerSlot: null,
      },
    });
  }
}

export function deriveResearchCapabilityRequestId(
  taskId: string,
  phase: 'PLAN' | 'SYNTH',
  workflowEpoch: number,
  providerKind: 'PRIMARY' | 'BACKUP',
): string {
  const hex = createHash('sha256')
    .update(`research:${taskId}:${phase}:${workflowEpoch}:${providerKind}`)
    .digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function deriveResearchCapabilityRequestIdV2(
  taskId: string,
  phase: 'PLAN' | 'DECIDE' | 'SYNTH',
  taskWorkflowEpoch: number,
  inferenceWorkflowEpoch: number,
  ordinal: number,
  providerKind: 'PRIMARY' | 'BACKUP',
  fallbackAttempt = 0,
): string {
  const suffix = fallbackAttempt > 0 ? `:fallback:${fallbackAttempt}` : '';
  const hex = createHash('sha256')
    .update(`research:v2:${taskId}:${taskWorkflowEpoch}:${inferenceWorkflowEpoch}:${ordinal}:${phase}:${providerKind}${suffix}`)
    .digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
