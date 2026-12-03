import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  RESEARCH_QUALITY_BOUNDS_V3,
  researchExecutionJournalV2Schema,
  type AiBackgroundJobV3,
  type ResearchEvidenceV1,
  type ResearchModeV1,
  type ResearchPlanV2,
  type ResearchResultV1,
  type ResearchStepArtifactV2,
} from '@lms/types';
import {
  ResearchRunnerService,
  type ResearchRunnerDeps,
} from '../../src/learning-research/research-runner.service.js';
import {
  createInitialLangGraphJournalV2,
  createInitialLangGraphQualityJournalV2,
  toResearchView,
  type ResearchLease,
} from '../../src/learning-research/research-task.service.js';
import { parkResearchRunForCapacity } from '../../src/learning-research/research-recovery.js';
import { PUBLISHER_INDEX_POLICY_VERSION, PUBLISHER_INDEX_POLICY_VERSION_V2 } from '../../src/learning-research/publisher-manifest.js';
import { validateResearchResult, validateResearchStepArtifactV2 } from '../../src/learning-research/research-validator.js';
import { formatReplySummary } from '../../src/learning-research/research-handoff.service.js';
import { ResearchPdfRendererService } from '../../src/learning-research/report/research-pdf-renderer.service.js';
import { AI_POLICY } from '../../src/agent-core/policies/ai-policy.js';
import type { ResearchV2StepSubmissionResult } from '../../src/capabilities/ai-capability.service.js';

function makeEvidence(count: number, topic = 'PostgreSQL'): ResearchEvidenceV1[] {
  return Array.from({ length: count }, (_, idx) => ({
    evidenceId: `ev-v2-${idx + 1}`,
    sourceKind: 'EXTERNAL' as const,
    publisherKey: 'postgresql-docs',
    normalizedUrl: `https://www.postgresql.org/docs/16/chapter-${idx + 1}.html`,
    title: `${topic} Reference Section ${idx + 1}`,
    locator: `section:16.${idx + 1}`,
    retrievedAt: new Date().toISOString(),
    publishedAtOrVersion: '16.4',
    contentHash: String(idx + 1).repeat(64).slice(0, 64),
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    excerpt: `${topic} release 16.4 provides transactional ACID guarantees, JSONB indexing, and replication failover control for scenario ${idx + 1}.`,
    stale: false,
  }));
}

function makePlanV2(mode: ResearchModeV1, questionCount = 2): ResearchPlanV2 {
  return {
    version: 2,
    researchMode: mode,
    subQuestions: Array.from({ length: questionCount }, (_, idx) => ({
      questionId: `q${idx + 1}`,
      question: `Analyze PostgreSQL requirement ${idx + 1}`,
      desiredEvidenceKind: 'MANUAL' as const,
    })),
    queries: ['postgresql 16 indexing replication'],
    publisherFamilies: ['postgresql-docs'],
    initialActions: [],
    clarificationNeeded: false,
  };
}

function makeValidResultV1(
  mode: ResearchModeV1,
  evidence: readonly ResearchEvidenceV1[],
  questionIds: readonly string[],
): ResearchResultV1 {
  const ev1 = evidence[0]!;
  const ev2 = evidence[1] ?? evidence[0]!;
  return {
    version: 1,
    status: 'COMPLETE',
    summary: 'PostgreSQL 16.4 satisfies ACID transactional integrity and indexing requirements based on verified docs.',
    findings: questionIds.map((qId, idx) => ({
      findingId: `finding-${idx + 1}`,
      questionId: qId,
      claim: `PostgreSQL Reference Section ${idx + 1} verifies transactional ACID and JSONB indexing behavior.`,
      status: 'SUPPORTED' as const,
      evidenceIds: [idx % 2 === 0 ? ev1.evidenceId : ev2.evidenceId],
      scopeOrVersion: '16.4',
    })),
    ...(mode === 'APP_BLUEPRINT'
      ? {
          blueprint: {
            researchMode: 'APP_BLUEPRINT' as const,
            projectFrame: {
              appGoal: 'Build a transactional SaaS platform on PostgreSQL 16',
              functionalRequirements: ['ACID transactions', 'JSONB document queries'],
              nonFunctionalPriorities: ['Durability', 'Predictable latency'],
              assumptionsAndConstraints: ['Single-region MVP'],
            },
            architectureOverview: {
              patternName: 'Modular Monolith',
              patternRationale: 'Simple operations and strict transactional boundaries',
              componentFlow: ['Web UI -> API Service -> PostgreSQL 16'],
            },
            stackRecommendations: [
              {
                layer: 'DATABASE' as const,
                recommendedChoice: 'PostgreSQL 16',
                recommendedVersionOrTier: '16.4',
                alternativeChoice: 'MySQL 8',
                fitRationale: 'Strong ACID guarantees and native JSONB support.',
                tradeoffs: 'Vertical scaling limits on write-heavy masters.',
                evidenceIds: [ev1.evidenceId],
              },
            ],
            skillLinks: [],
          },
        }
      : {}),
    ...(mode === 'TECH_DECISION'
      ? {
          comparisonMatrix: [
            {
              optionName: 'PostgreSQL 16',
              criteria: [{ criterion: 'Durability & JSONB', assessment: 'Verified native JSONB and ACID', rating: 'STRONG' as const }],
              bestFor: 'Relational transactional workloads',
              limitations: 'Vertical write scaling ceiling',
              evidenceIds: [ev1.evidenceId],
            },
            {
              optionName: 'PostgreSQL 16 JSONB workload',
              criteria: [{ criterion: 'Durability & JSONB', assessment: 'Verified transactional ACID and JSONB indexing', rating: 'MODERATE' as const }],
              bestFor: 'Transactional document workloads',
              limitations: 'Benchmark the workload before deployment',
              evidenceIds: [ev2.evidenceId],
            },
          ],
        }
      : {}),
    sources: evidence.slice(0, RESEARCH_GRAPH_V2_BOUNDS.maxSources).map((ev) => ({
      evidenceId: ev.evidenceId,
      publisherKey: ev.publisherKey,
      title: ev.title,
      ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
      retrievedAt: ev.retrievedAt,
      publishedAtOrVersion: ev.publishedAtOrVersion,
      rightsRef: ev.rightsRef,
    })),
    conflicts: [],
    limitations: [],
    nextCheck: 'Benchmark target write throughput before production cutover.',
    asOf: '2026-11-26T00:00:00.000Z',
    reportMeta: {
      researchMode: mode,
      generatedAt: '2026-11-26T00:00:00.000Z',
    },
  };
}

function makeArtifactV2(
  stepId: string,
  basisHash: string,
  questionIds: string[],
  evidence: ResearchEvidenceV1[],
  provider: 'gemini' | 'groq' | 'deepseek' | 'vibi',
): ResearchStepArtifactV2 {
  return {
    stepId,
    phase: 'ANALYZE',
    basisHash,
    questionIds,
    claims: evidence.map((ev, idx) => ({
      claimId: `${stepId}-c-${idx + 1}`,
      questionId: questionIds[idx % questionIds.length]!,
      statement: `PostgreSQL Reference Section ${idx + 1} verifies transactional ACID indexing in 16.4.`,
      status: 'SUPPORTED' as const,
      evidenceIds: [ev.evidenceId],
      locators: [ev.locator],
      scopeOrVersion: '16.4',
      contradictions: [],
      limitations: [],
    })),
    coverage: Object.fromEntries(questionIds.map((q) => [q, 'COVERED' as const])),
    limitations: [],
    validatedAt: '2026-11-26T00:00:00.000Z',
    provider,
    model: provider === 'groq' ? 'openai/gpt-oss-120b' : provider === 'vibi' ? 'deepseek-v4-flash' : 'gemini-2.5-flash',
    effort: 'LOW',
  };
}

function createLegacyQualityJournal() {
  const journal = createInitialLangGraphQualityJournalV2(1, new Date().toISOString(), 'deepseek');
  journal.boundsVersion = RESEARCH_QUALITY_BOUNDS_V3.boundsVersion;
  if (journal.quality) {
    journal.quality.bounds = { ...RESEARCH_QUALITY_BOUNDS_V3 };
    delete journal.quality.contentVersion;
    delete journal.quality.finalizationVersion;
  }
  return journal;
}

function createV2EngineHarness(params: {
  mode?: ResearchModeV1;
  evidenceCount?: number;
  nowMs?: number;
  stepHandler: (
    request: Record<string, any>,
    attemptCount: number,
  ) => Promise<ResearchV2StepSubmissionResult>;
  routes?: Array<{ provider: 'gemini' | 'groq' | 'deepseek' | 'vibi'; capacityState: 'AVAILABLE' | 'WAIT_CAPACITY' | 'UNAVAILABLE' }>;
}) {
  let nowMs = params.nowMs ?? Date.now();
  const taskId = randomUUID();
  const ownerId = 'owner-v2-1';
  const mode = params.mode ?? 'TECH_DECISION';
  const evidence = makeEvidence(params.evidenceCount ?? 2);
  const jobId = randomUUID();
  let callCounter = 0;

  const journalInit = createInitialLangGraphJournalV2(1, new Date(nowMs).toISOString());
  const taskRow: Record<string, any> = {
    id: taskId,
    ownerId,
    requestId: randomUUID(),
    conversationId: null,
    parentRequestId: null,
    status: 'QUEUED',
    phase: 'QUEUED',
    writerGeneration: 1,
    revision: 1,
    backgroundRevision: 1,
    workflowEpoch: 1,
    leaseToken: 1,
    leaseUntil: new Date(nowMs + 60_000),
    deadlineAt: new Date(nowMs + RESEARCH_GRAPH_V2_BOUNDS.hardDeadlineMs),
    workerSlot: 'worker-1',
    acceptedAt: new Date(nowMs),
    updatedAt: new Date(nowMs),
    policyVersion: AI_POLICY.research.policyVersion,
    profileVersion: AI_POLICY.research.profileVersion,
    termsVersion: AI_POLICY.research.termsVersion,
    sourcePolicyVersion: 'publisher-index-v1',
    handoffStatus: 'NONE',
    handoffRevision: 0,
    plan: null,
    evidence: [],
    result: null,
    resultHash: null,
    reason: null,
    handoff: null,
    input: {
      requestId: randomUUID(),
      goal: `Evaluate PostgreSQL 16 indexing for ${mode}`,
      language: 'en' as const,
      researchMode: mode,
      seeds: [],
      consent: {
        accepted: true as const,
        termsVersion: AI_POLICY.research.termsVersion,
        profileVersion: AI_POLICY.research.profileVersion,
      },
    },
    usageJournal: journalInit,
  };

  const initialJob: AiBackgroundJobV3 = {
    schemaVersion: 3,
    jobId,
    kind: 'RUN_RESEARCH',
    targetId: taskId,
    targetRevision: 1,
    writerGeneration: 1,
    workflowEpoch: 1,
    deliveryRevision: 1,
    profileVersion: taskRow.profileVersion,
    expiresAt: taskRow.deadlineAt.toISOString(),
  };

  const outboxRow: Record<string, any> = {
    id: jobId,
    schemaVersion: 3,
    status: 'V3',
    kind: 'RUN_RESEARCH',
    targetId: taskId,
    targetRevision: 1,
    writerGeneration: 1,
    deliveryState: 'CLAIMED',
    deliveryRevision: 1,
    executionAttempts: 0,
    retryCount: 0,
    boundLeaseToken: 1,
    boundWriterGeneration: 1,
    claimToken: 'claim-1',
    lockedUntil: new Date(nowMs + 60_000),
    nextAttemptAt: new Date(nowMs),
    lastErrorCode: null,
    job: initialJob,
  };

  const prisma: any = {
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })),
    },
    researchTask: {
      findUnique: vi.fn(async ({ where }: any) => (where.id === taskId ? { ...taskRow } : null)),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (where.id !== taskId) return { count: 0 };
        if (where.workflowEpoch !== undefined && where.workflowEpoch !== taskRow.workflowEpoch) return { count: 0 };
        if (where.leaseToken !== undefined && where.leaseToken !== taskRow.leaseToken) return { count: 0 };
        if (where.writerGeneration !== undefined && where.writerGeneration !== taskRow.writerGeneration) return { count: 0 };
        if (where.revision !== undefined && where.revision !== taskRow.revision) return { count: 0 };
        if (where.backgroundRevision !== undefined && where.backgroundRevision !== taskRow.backgroundRevision) return { count: 0 };
        if (where.status?.in && !where.status.in.includes(taskRow.status)) return { count: 0 };

        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && 'increment' in v) {
            taskRow[k] = (taskRow[k] ?? 0) + (v as { increment: number }).increment;
          } else {
            taskRow[k] = v;
          }
        }
        taskRow.updatedAt = new Date(nowMs);
        return { count: 1 };
      }),
    },
    aiAgentJobOutbox: {
      findUnique: vi.fn(async ({ where }: any) => (where.id === outboxRow.id ? { ...outboxRow } : null)),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (where.id !== outboxRow.id) return { count: 0 };
        if (where.deliveryRevision !== undefined && where.deliveryRevision !== outboxRow.deliveryRevision) return { count: 0 };
        if (where.deliveryState !== undefined && where.deliveryState !== outboxRow.deliveryState) return { count: 0 };
        if (where.boundLeaseToken !== undefined && where.boundLeaseToken !== outboxRow.boundLeaseToken) return { count: 0 };
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && 'increment' in v) {
            outboxRow[k] = (outboxRow[k] ?? 0) + (v as { increment: number }).increment;
          } else {
            outboxRow[k] = v;
          }
        }
        return { count: 1 };
      }),
    },
    $queryRaw: vi.fn(async () => [{ id: taskId }]),
    $transaction: vi.fn(async (op: (tx: any) => unknown) => op(prisma)),
  };

  const capabilityService: any = {
    evaluateCapabilityRoutes: vi.fn(async () => ({
      authorityActive: true,
      anyAvailable: (params.routes ?? [{ provider: 'gemini', capacityState: 'AVAILABLE' }]).some((r) => r.capacityState === 'AVAILABLE'),
      routes: (params.routes ?? [{ provider: 'gemini', capacityState: 'AVAILABLE' }]).map((r) => ({
        provider: r.provider,
        capacityState: r.capacityState,
        reason: r.capacityState,
        profile: { enabled: true, configured: true },
      })),
    })),
    submitResearchV2Step: vi.fn(async (_caller: string, request: Record<string, any>) => {
      callCounter += 1;
      return params.stepHandler(request, callCounter);
    }),
  };

  const runner = new ResearchRunnerService(prisma, capabilityService);
  const lease: ResearchLease = {
    taskId,
    ownerId,
    requestId: taskRow.requestId,
    conversationId: null,
    parentRequestId: null,
    leaseToken: taskRow.leaseToken,
    writerGeneration: 1,
    workflowEpoch: 1,
    revision: 1,
    deadlineAt: taskRow.deadlineAt,
    input: taskRow.input,
    policyVersion: taskRow.policyVersion,
    profileVersion: taskRow.profileVersion,
    termsVersion: taskRow.termsVersion,
    sourcePolicyVersion: taskRow.sourcePolicyVersion,
  };

  const deps: ResearchRunnerDeps = {
    searchIndex: vi.fn(async () =>
      evidence.map((ev, idx) => ({
        evidenceId: ev.evidenceId,
        sourceKind: 'EXTERNAL' as const,
        publisherKey: ev.publisherKey,
        normalizedUrl: ev.normalizedUrl!,
        title: ev.title,
        rightsRef: ev.rightsRef,
        score: 100 - idx,
      })),
    ),
    collectExternal: vi.fn(async () => ({
      evidence,
      failedUrls: [],
      sourceGets: evidence.length,
    })),
    collectCatalog: vi.fn(async () => []),
  };

  const makeJob = (): AiBackgroundJobV3 => ({
    ...initialJob,
    targetRevision: outboxRow.targetRevision,
    deliveryRevision: outboxRow.deliveryRevision,
  });

  const reacquireLease = () => {
    taskRow.leaseToken += 1;
    taskRow.leaseUntil = new Date(nowMs + 60_000);
    taskRow.workerSlot = 'worker-2';
    outboxRow.deliveryState = 'CLAIMED';
    outboxRow.boundLeaseToken = taskRow.leaseToken;
    outboxRow.boundWriterGeneration = 1;
    lease.leaseToken = taskRow.leaseToken;
  };

  return {
    runner,
    prisma,
    capabilityService,
    taskRow,
    outboxRow,
    evidence,
    lease,
    deps,
    makeJob,
    reacquireLease,
    getCallCount: () => callCounter,
    advanceTime: (ms: number) => {
      nowMs += ms;
    },
  };
}

it.each([false, true])('discovers from a topic query and uses one gap round only when needed (%s)', async (needsGap) => {
  const plan = makePlanV2('TECH_DECISION', 1);
  plan.outputProfile = { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false };
  plan.brief = {
    version: 1, objective: 'Explain a PostgreSQL transaction choice', audience: 'Learner', scope: 'Transactional behavior',
    language: 'en', exclusions: [], assumptions: [], targets: [{ targetId: 'postgres', name: 'PostgreSQL' }],
    deliverables: [{ deliverableId: 'report', title: 'Compare transaction choices' }],
    goals: [{ goalId: 'q1', question: plan.subQuestions[0]!.question, priority: 'CORE',
      answerCriteria: ['Explain transactional durability'], evidenceNeeds: [], deliverableIds: ['report'] }],
    queryPlan: [{ queryId: 'query-1', goalIds: ['q1'], targetId: 'postgres',
      query: plan.queries[0]!, publisherFamilies: ['postgresql-docs'], purpose: 'capability' }],
  };
  const h = createV2EngineHarness({ evidenceCount: needsGap ? 7 : 1, stepHandler: async (request, attempt) => {
    const ref = request.input.evidenceRefs?.[0] as ResearchEvidenceV1 | undefined;
    const supported = Boolean(ref && (!needsGap || attempt > 2));
    const claim = { claimId: 'claim-transaction', questionId: 'q1', targetId: 'postgres', status: 'SUPPORTED',
      statement: 'PostgreSQL provides transactional ACID guarantees.', locators: [ref?.locator], evidenceIds: [ref?.evidenceId],
      scopeOrVersion: '16.4' };
    const result = request.inputSchema === 'research.plan.v2' ? plan : request.inputSchema === 'research.analyze.v2' ? {
      artifact: { questionIds: ['q1'], validatedAt: request.input.asOf, claims: supported ? [claim] : [],
        coverage: { q1: supported ? 'COVERED' : 'INSUFFICIENT' }, goalAssessments: [{ goalId: 'q1',
          anchors: supported ? [{ evidenceId: ref!.evidenceId, locator: ref!.locator }] : [], contradictions: [],
          criteria: [{ criterionId: 'q1:criterion-1', state: supported ? 'ANSWERED' : 'MISSING',
            claimIds: supported ? [claim.claimId] : [], evidenceIds: supported ? [ref!.evidenceId] : [] }] }] },
    } : { reportSections: [{ goalId: 'q1', claimIds: [claim.claimId], analyses: [{ criterionId: 'q1:criterion-1',
      claimIds: [claim.claimId], text: 'A transaction is a useful boundary when updates must stay consistent.' }],
    recommendation: { claimIds: [claim.claimId], when: 'Related updates must stay consistent.', choice: 'Use a transaction.',
      tradeoff: 'The boundary couples the related updates.', nextStep: 'Test a forced rollback.' } }] };
    return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash',
      view: { requestId: request.requestId, status: 'SETTLED', usage: { inputTokens: 200, outputTokens: 120 }, result } as any };
  } });
  h.lease.sourcePolicyVersion = h.taskRow.sourcePolicyVersion = PUBLISHER_INDEX_POLICY_VERSION_V2;
  h.lease.deadlineAt = h.taskRow.deadlineAt = new Date(Date.now() + 240_000);
  h.taskRow.usageJournal = createInitialLangGraphQualityJournalV2(1, h.taskRow.acceptedAt.toISOString(), 'deepseek', undefined, true);
  let searchCount = 0;
  h.deps.searchIndex = vi.fn(async (_plan, options) => {
    expect(options.seeds).toEqual([]);
    const refs = searchCount++ === 0 ? h.evidence.slice(0, needsGap ? 6 : 1) : h.evidence.slice(6);
    options.onIndexGet?.();
    return refs.map(ref => ({ ...ref, sourceKind: 'EXTERNAL', normalizedUrl: ref.normalizedUrl!, score: 100 }));
  });
  h.deps.collectExternal = vi.fn(async candidates => ({
    evidence: h.evidence.filter(ref => candidates.some(candidate => candidate.evidenceId === ref.evidenceId)),
    failedUrls: [], sourceGets: 1,
  }));
  expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('COMPLETED');
  expect(h.getCallCount()).toBe(needsGap ? 4 : 3);
  expect(searchCount).toBe(needsGap ? 2 : 1);
  expect(h.deps.collectExternal).toHaveBeenCalledTimes(needsGap ? 7 : 1);
  expect(h.taskRow.result?.reportMeta?.finalizationVersion).toBe(2);
  expect(h.taskRow.result?.sources.map((source: { evidenceId: string }) => source.evidenceId))
    .toEqual([h.evidence[needsGap ? 6 : 0]!.evidenceId]);
});

function addUnknownStepAndNearLimitPadding(journal: Record<string, any>): { requestId: string; padding: string } {
  const stepId = 'prior-unknown-step';
  const requestId = randomUUID();
  const basisHash = 'a'.repeat(64);
  const asOf = new Date().toISOString();
  journal.steps[stepId] = {
    stepId,
    phase: 'PLAN',
    dependencyIds: [],
    status: 'BLOCKED_UNKNOWN',
    logicalRevision: 1,
    basisHash,
    attemptIds: [requestId],
    currentIntent: {
      requestId,
      stepId,
      phase: 'PLAN',
      logicalRevision: 1,
      attemptOrdinal: 1,
      basisHash,
      taskWorkflowEpoch: 1,
      resourceRevision: 1,
      asOf,
      effectiveDeadlineAt: new Date(Date.now() + 60_000).toISOString(),
      inputHash: 'b'.repeat(64),
      sourcePolicyVersion: 'publisher-index-v1',
      qualityVersion: 1,
    },
  };

  // Fill rebuildable coverage so the real compactor has safe material to shed.
  journal.quality.goalCoverage = Array.from({ length: 8 }, (_, goalIndex) => ({
    goalId: `padding-goal-${goalIndex}`,
    evidenceState: 'PARTIAL',
    answerState: 'PARTIAL',
    missingCriteria: Array.from({ length: 8 }, (_, index) => `criterion-${goalIndex}-${index}-${'m'.repeat(92)}`),
    evidenceIds: Array.from({ length: 24 }, (_, index) => `evidence-${goalIndex}-${index}-${'e'.repeat(92)}`),
    searchedQueryIds: Array.from({ length: 12 }, (_, index) => `query-${goalIndex}-${index}-${'q'.repeat(92)}`),
  }));

  const targetBytes = RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes - 32;
  const baseBytes = Buffer.byteLength(JSON.stringify(journal), 'utf8');
  const paddingLength = targetBytes - baseBytes - 2;
  if (paddingLength <= 0) throw new Error('Test journal fixture exceeds its target size');
  const padding = 'p'.repeat(paddingLength);
  journal.actionHistory = [padding];
  expect(Buffer.byteLength(JSON.stringify(journal), 'utf8')).toBe(targetBytes);
  return { requestId, padding };
}

function padActionHistoryToJournalBytes(journal: Record<string, any>, targetBytes: number): void {
  journal.actionHistory = [];
  const baseBytes = Buffer.byteLength(JSON.stringify(journal), 'utf8');
  journal.actionHistory = ['x'.repeat(targetBytes - baseBytes - 2)];
  expect(Buffer.byteLength(JSON.stringify(journal), 'utf8')).toBe(targetBytes);
}

function seedQualityTextFinalization(h: ReturnType<typeof createV2EngineHarness>, profile: 'V3' | 'V4' = 'V3') {
  const plan = makePlanV2('GENERAL_RESEARCH', 2);
  plan.outputProfile = { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false };
  plan.brief = {
    version: 1,
    objective: 'Evaluate a PostgreSQL implementation requirement',
    audience: 'An engineering team',
    language: h.taskRow.input.language,
    scope: 'Implementation guidance',
    exclusions: [],
    assumptions: [],
    deliverables: [{ deliverableId: 'report', title: 'Implementation report' }],
    goals: plan.subQuestions.map(question => ({ goalId: question.questionId, question: question.question,
      priority: 'CORE' as const, answerCriteria: ['Explain the implementation direction'], evidenceNeeds: [], deliverableIds: ['report'] })),
    queryPlan: [{ queryId: 'query-q1', goalIds: plan.subQuestions.map(question => question.questionId),
      query: plan.queries[0]!, publisherFamilies: ['postgresql-docs'], purpose: 'implementation' as const }],
  };
  const journal = createInitialLangGraphQualityJournalV2(1, new Date().toISOString(), 'deepseek');
  if (profile === 'V3') {
    journal.boundsVersion = RESEARCH_QUALITY_BOUNDS_V3.boundsVersion;
    journal.quality!.bounds = { ...RESEARCH_QUALITY_BOUNDS_V3 };
    delete journal.quality!.finalizationVersion;
  }
  journal.cursor = 'SYNTHESIZE';
  journal.plan = plan;
  journal.evidenceRefs = h.evidence;
  journal.quality!.brief = plan.brief;
  journal.artifacts['analyze-1'] = makeArtifactV2('analyze-1', 'a'.repeat(64),
    plan.subQuestions.map(question => question.questionId), h.evidence, 'deepseek');
  journal.steps['report-synth'] = { stepId: 'report-synth', phase: 'SYNTH', dependencyIds: [], status: 'PENDING',
    logicalRevision: 1, basisHash: '0'.repeat(64), attemptIds: [] };
  h.taskRow.plan = plan;
  h.taskRow.evidence = h.evidence;
  h.taskRow.usageJournal = journal;
  h.taskRow.deadlineAt = h.lease.deadlineAt = new Date(Date.parse(journal.asOf) + journal.quality!.bounds.hardDeadlineMs);
  return plan;
}

describe('WP3 Deep Research V2 Engine (H1/H2, G1/G2, M1, T1, Q1)', () => {
  it.each(['empty', 'reserved', 'linked'] as const)('rebinds a reclaimed research step only when there is no provider dispatch obligation (%s)', async (state) => {
    const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async (request, count) => {
      if (count === 1) throw new Error('lease lost after admission');
      return state !== 'empty'
        ? { kind: 'BLOCKED_UNKNOWN', requestId: request.requestId, reason: 'PROVIDER_OUTCOME_UNCERTAIN' }
        : { kind: 'FAILED', reason: 'UNAVAILABLE' };
    } });
    h.taskRow.sourcePolicyVersion = h.lease.sourcePolicyVersion = 'publisher-index-v2';
    h.taskRow.usageJournal = createInitialLangGraphQualityJournalV2(1, h.taskRow.updatedAt.toISOString(), 'deepseek', undefined, true);
    await expect(h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).rejects.toThrow('lease lost after admission');
    const before = h.taskRow.usageJournal.steps['plan-1'].currentIntent;
    h.reacquireLease();
    h.lease.revision = h.taskRow.revision = 2;
    h.prisma.aiProviderRequest = {
      findUnique: vi.fn(async () => ({ status: 'ADMITTED', attempts: state === 'reserved' ? [{ id: randomUUID() }] : [],
        routingSnapshot: state === 'linked' ? { fallbackChildRequestId: randomUUID() } : null })),
    };

    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    const second = h.capabilityService.submitResearchV2Step.mock.calls[1]![1];
    expect(second.inputHash).toBe(before.inputHash);
    if (state !== 'empty') {
      expect(second).toMatchObject({ requestId: before.requestId, resource: { revision: before.resourceRevision } });
      expect(h.taskRow.usageJournal.steps['plan-1'].status).toBe('BLOCKED_UNKNOWN');
    } else {
      expect(second.requestId).not.toBe(before.requestId);
      expect(second.resource.revision).toBe(2);
      expect(h.taskRow.usageJournal.steps['plan-1'].attemptIds).toEqual([before.requestId, second.requestId]);
    }
  });
  it('researches and analyzes after empty initial retrieval before V4 synthesis', async () => {
    const stages: string[] = [];
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      stages.push(request.inputSchema);
      const result = request.inputSchema === 'research.analyze.v2'
        ? makeArtifactV2('analysis', 'a'.repeat(64), ['q1', 'q2'], h.evidence, 'deepseek')
        : request.inputSchema === 'research.next-action.v1'
          ? { decision: { kind: 'FINALIZE' } }
          : { reportText: '# Report\n\n## [q1] First\nDocumented behavior [ev-v2-1].\n\n## [q2] Second\nDocumented behavior [ev-v2-2].' };
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result,
      } as any };
    } });
    seedQualityTextFinalization(h, 'V4');
    h.taskRow.usageJournal.steps = {};
    h.taskRow.usageJournal.artifacts = {};
    h.taskRow.usageJournal.evidenceRefs = [];
    h.taskRow.usageJournal.cursor = 'ACT';
    vi.mocked(h.deps.collectExternal).mockResolvedValueOnce({ evidence: [], failedUrls: [], sourceGets: 0 });
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.deps.collectExternal).toHaveBeenCalledTimes(2);
    expect(stages.indexOf('research.analyze.v2')).toBeGreaterThanOrEqual(0);
    expect(stages.indexOf('research.analyze.v2')).toBeLessThan(stages.indexOf('research.synthesize.v2'));
    expect(stages).not.toContain('research.review.v1');
  });

  it('D4: does not starve V4 primary publisher retrieval budget unless an explicit GitHub seed is present', async () => {
    const runWithSeeds = async (seeds: string[]) => {
      let seenMaxIndexGets: number | undefined;
      let seenMaxSourceGets: number | undefined;
      let githubLimits: { index: number; source: number } | undefined;
      const h = createV2EngineHarness({
        evidenceCount: 2,
        stepHandler: async (request) => {
          const result = request.inputSchema === 'research.analyze.v2'
            ? makeArtifactV2('analysis', 'a'.repeat(64), ['q1', 'q2'], h.evidence, 'deepseek')
            : request.inputSchema === 'research.next-action.v1'
              ? { decision: { kind: 'FINALIZE' } }
              : { reportText: '# Report\n\n## [q1] First\nDocumented behavior [ev-v2-1].\n\n## [q2] Second\nDocumented behavior [ev-v2-2].' };
          return {
            kind: 'SETTLED',
            provider: 'deepseek',
            model: 'deepseek-v4-flash',
            view: { requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result } as any,
          };
        },
      });
      seedQualityTextFinalization(h, 'V4');
      h.lease.input = { ...h.lease.input, seeds };
      h.taskRow.input = { ...h.taskRow.input, seeds };
      h.taskRow.usageJournal.steps = {};
      h.taskRow.usageJournal.artifacts = {};
      h.taskRow.usageJournal.evidenceRefs = [];
      h.taskRow.usageJournal.cursor = 'ACT';
      const depsWithGithub: ResearchRunnerDeps = {
        ...h.deps,
        searchIndex: vi.fn(async (_plan, opts) => {
          if (seenMaxIndexGets === undefined) seenMaxIndexGets = opts.maxIndexGets;
          for (let index = 0; index < opts.maxIndexGets; index += 1) opts.onIndexGet?.();
          return [];
        }),
        collectExternal: vi.fn(async (candidates, opts) => {
          if (seenMaxSourceGets === undefined) seenMaxSourceGets = opts.maxSourceGets;
          return { evidence: h.evidence, failedUrls: [], sourceGets: opts.maxSourceGets! };
        }),
        discoverGitHub: vi.fn(async (_query, policy) => {
          githubLimits = { index: policy.maxIndexGets, source: policy.maxSourceGets };
          for (let index = 0; index < policy.maxIndexGets; index += 1) policy.onIndexGet();
          for (let source = 0; source < policy.maxSourceGets; source += 1) policy.onSourceGet();
          return [];
        }),
      };
      await h.runner.runClaimed(h.lease, new AbortController().signal, depsWithGithub);
      const readDebit = h.taskRow.usageJournal.readDebits.reduce((total: { index: number; source: number }, debit: any) => ({
        index: total.index + debit.indexGetsUsed,
        source: total.source + debit.sourceGetsUsed,
      }), { index: 0, source: 0 });
      return { seenMaxIndexGets, seenMaxSourceGets, githubLimits, readDebit };
    };

    const withoutSeed = await runWithSeeds([]);
    expect(withoutSeed.seenMaxIndexGets).toBe(4);
    expect(withoutSeed.seenMaxSourceGets).toBe(8);
    expect(withoutSeed.githubLimits).toBeUndefined();
    expect(withoutSeed.readDebit).toEqual({ index: 4, source: 8 });

    const withGithubSeed = await runWithSeeds(['https://github.com/postgres/postgres']);
    expect(withGithubSeed.seenMaxIndexGets).toBe(2);
    expect(withGithubSeed.seenMaxSourceGets).toBe(6);
    expect(withGithubSeed.githubLimits).toEqual({ index: 2, source: 2 });
    expect(withGithubSeed.readDebit).toEqual({ index: 4, source: 8 });
  });

  it('D5: ignores fake headings and citations inside fenced and inline Markdown code', async () => {
    const fencedReport = [
      '# PostgreSQL Guide',
      '',
      '## [q1] First',
      'Use explicit transactions [ev-v2-1].',
      '',
      '> ```markdown',
      '> ## [q2] Fake heading inside a blockquote fence',
      '> [ev-fake-quote]',
      '> ```',
      '',
      '1. Parent list item',
      '   - Nested list example',
      '     ~~~markdown',
      '     ## [q2] Fake heading inside a nested list fence',
      '     [ev-fake-list]',
      '     ~~~',
      '',
      '    ## [q2] Fake heading inside an indented code block',
      '    [ev-fake-indented]',
      '',
      '    > [ev-fake-indented-quote]',
      '',
      '```markdown',
      '## [q2] Fake heading inside code fence',
      'Example snippet only.',
      '```',
      '',
      '~~~markdown',
      '## [q2] Fake heading inside tilde code fence',
      'Example snippet only.',
      '~~~',
      '',
      '````markdown',
      '```',
      '## [q2] Fake heading inside a shorter nested fence',
      '```',
      '````',
      '',
      'A stray unmatched marker in q1 stays local: `',
      '',
      '## [q2] Second',
      'Verify query plans [ev-v2-2]. A separate unmatched marker in q2: `',
      '',
      '``Double-backtick inline code may span lines and include a ` single tick.',
      '[ev-fake-inline]',
      'It ends only at a matching double-backtick run.``',
    ].join('\n');
    const h = createV2EngineHarness({
      evidenceCount: 2,
      routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (request) => ({
        kind: 'SETTLED',
        provider: 'deepseek',
        model: 'deepseek-v4-flash',
        view: {
          requestId: request.requestId,
          purpose: 'research-text',
          status: 'SETTLED',
          usage: { inputTokens: 300, outputTokens: 150 },
          result: request.inputSchema === 'research.review.v1'
            ? {
                review: {
                  version: 1,
                  action: 'ACCEPT',
                  criteria: ['q1', 'q2'].map((goalId) => ({
                    goalId,
                    criterionId: `${goalId}:criterion-1`,
                    verdict: 'ANSWERED',
                    assertionIds: [`section-${goalId}`],
                  })),
                  unsupportedAssertionIds: [],
                  safeAssertionIds: ['section-q1', 'section-q2'],
                  issues: [],
                  researchGaps: [],
                },
              }
            : { reportText: fencedReport },
        } as any,
      }),
    });
    seedQualityTextFinalization(h, 'V4');

    const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(disposition).toBe('COMPLETED');
    expect(h.taskRow.status, `Research finalization reason: ${h.taskRow.reason}`).toBe('PARTIAL');
    expect(h.taskRow.reason).toBe('INSUFFICIENT_EVIDENCE');
    expect(h.taskRow.result?.reportMeta?.finalizationVersion).toBe(1);
    expect(h.taskRow.result?.reportText).toContain('## [q1] First');
    expect(h.taskRow.result?.reportText).toContain('## [q2] Second');
    expect(h.taskRow.result?.reportText).toContain('[ev-fake-quote]');
    expect(h.taskRow.result?.reportText).toContain('[ev-fake-list]');
    expect(h.taskRow.result?.reportText).toContain('[ev-fake-indented]');
    expect(h.taskRow.result?.reportText).toContain('[ev-fake-indented-quote]');
    expect(h.taskRow.result?.reportText).toContain('[ev-fake-inline]');
    expect(h.taskRow.result?.sources.map((source: any) => source.evidenceId)).toEqual(['ev-v2-1', 'ev-v2-2']);
  });

  it('A3: returns FENCED cleanly instead of throwing RESEARCH_LEASE_LOST when persistJournal loses lease in V4 modelInput', async () => {
    const h = createV2EngineHarness({
      evidenceCount: 2,
      stepHandler: async () => {
        throw new Error('must not dispatch synthesis after lease is lost in modelInput');
      },
    });
    seedQualityTextFinalization(h, 'V4');
    h.prisma.researchTask.updateMany = vi.fn(async () => ({ count: 0 }));

    await expect(h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).resolves.toBe('FENCED');
    expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
  });

  it('A3b: returns FENCED without provider dispatch when contentVersion modelInput loses its lease', async () => {
    const h = createV2EngineHarness({
      evidenceCount: 2,
      stepHandler: async () => {
        throw new Error('must not dispatch synthesis after lease is lost in modelInput');
      },
    });
    seedQualityTextFinalization(h, 'V3');
    h.prisma.researchTask.updateMany = vi.fn(async () => ({ count: 0 }));

    await expect(h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).resolves.toBe('FENCED');
    expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
  });

  it('A3c: returns FENCED without provider dispatch when the compatibility finalizer loses its lease', async () => {
    const h = createV2EngineHarness({
      evidenceCount: 2,
      stepHandler: async () => {
        throw new Error('must not dispatch synthesis after lease is lost in modelInput');
      },
    });
    seedQualityTextFinalization(h, 'V3');
    delete h.taskRow.usageJournal.quality.contentVersion;
    h.prisma.researchTask.updateMany = vi.fn(async () => ({ count: 0 }));

    await expect(h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).resolves.toBe('FENCED');
    expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
  });

  it('A4: V4 JOURNAL_SIZE fallback stamps V4-compatible metadata that passes publication integrity without turning into FAILED/RESEARCH_OUTPUT_INVALID', async () => {
    const h = createV2EngineHarness({
      evidenceCount: 1,
      stepHandler: async () => {
        throw new Error('mandatory journal overflow must stop before provider dispatch');
      },
    });
    seedQualityTextFinalization(h, 'V4');
    const journal = h.taskRow.usageJournal;
    const maxBytes = journal.quality.bounds.maxJournalBytes;
    // Pad mandatory non-compactable V4 step records right up to maxJournalBytes so V4 compaction throws ResearchQualityJournalSizeError
    const padAttemptIds = Array.from({ length: 10 }, () => randomUUID());
    const baseBytes = Buffer.byteLength(JSON.stringify(journal), 'utf8');
    const sampleStep = {
      stepId: 'pad-step-0001',
      phase: 'ANALYZE' as const,
      dependencyIds: [] as string[],
      status: 'SETTLED' as const,
      logicalRevision: 1,
      basisHash: 'a'.repeat(64),
      attemptIds: padAttemptIds,
    };
    const perStepBytes = Buffer.byteLength(`,"pad-step-0001":${JSON.stringify(sampleStep)}`, 'utf8');
    const padCount = Math.ceil((maxBytes - 50 - baseBytes) / perStepBytes);
    for (let padIdx = 1; padIdx <= padCount; padIdx += 1) {
      const stepId = `pad-step-${String(padIdx).padStart(4, '0')}`;
      journal.steps[stepId] = { ...sampleStep, stepId };
    }
    h.taskRow.usageJournal = journal;

    const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(disposition).toBe('COMPLETED');
    expect({ status: h.taskRow.status, reason: h.taskRow.reason }).toEqual({ status: 'PARTIAL', reason: 'SYNTHESIS_FALLBACK' });
    expect(h.taskRow.result?.reportMeta?.finalizationVersion).toBe(1);
    expect(h.taskRow.result?.reportMeta?.provenanceMode).toBe('MODEL_ONLY_ADVISORY');
    const projected = toResearchView(h.taskRow);
    expect(projected.status).toBe('PARTIAL');
    expect(projected.reason).toBe('SYNTHESIS_FALLBACK');
  });

  it('A3/A5: preserves the same V4 terminal status, result, and hash after lease loss at terminal CAS', async () => {
    const partialReport = '# Research report\n\n## [q1] Durable design\nUse transactions and verify indexes against the workload. [ev-v2-1]';
    const h = createV2EngineHarness({
      evidenceCount: 2,
      stepHandler: async (request) => ({
        kind: 'SETTLED',
        provider: 'deepseek',
        model: 'deepseek-v4-flash',
        view: {
          requestId: request.requestId,
          purpose: 'research-text',
          status: 'SETTLED',
          usage: { inputTokens: 400, outputTokens: 150 },
          result: { reportText: partialReport },
        } as any,
      }),
    });
    seedQualityTextFinalization(h, 'V4');
    const attemptedTerminal: Record<string, unknown>[] = [];
    const updateMany = h.prisma.researchTask.updateMany;
    const updateManyImpl = updateMany.getMockImplementation()!;
    updateMany.mockImplementation(async (args: any) => {
      if (args.data?.status === 'PARTIAL' && attemptedTerminal.length === 0) {
        attemptedTerminal.push(structuredClone(args.data));
        return { count: 0 };
      }
      return updateManyImpl(args);
    });

    expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('FENCED');
    expect(attemptedTerminal).toHaveLength(1);
    expect(h.taskRow.result).toBeNull();
    expect(h.outboxRow.deliveryState).toBe('CLAIMED');

    const callsBeforeResume = h.getCallCount();
    h.reacquireLease();
    expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('COMPLETED');

    expect(h.getCallCount()).toBe(callsBeforeResume);
    expect(attemptedTerminal[0]).toMatchObject({ status: 'PARTIAL', reason: 'INSUFFICIENT_EVIDENCE' });
    expect({ status: h.taskRow.status, reason: h.taskRow.reason, result: h.taskRow.result,
      resultHash: h.taskRow.resultHash }).toEqual({
      status: attemptedTerminal[0]!.status,
      reason: attemptedTerminal[0]!.reason,
      result: attemptedTerminal[0]!.result,
      resultHash: attemptedTerminal[0]!.resultHash,
    });
  });

  it('finalizes a V4 valid subset without REVIEW/REFINE and checkpoints the result candidate', async () => {
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      expect(request.inputSchema).toBe('research.synthesize.v2');
      expect(request.input.finalizationVersion).toBe(1);
      expect(request.input.contentVersion).toBe(1);
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 150 },
        result: { reportText: '# Research report\n\n## [q1] Durable design\nUse transactions and verify indexes against the workload. [ev-v2-1]' },
      } as any };
    } });
    seedQualityTextFinalization(h, 'V4');
    vi.spyOn(h.runner as any, 'commitTerminal').mockResolvedValue('COMPLETED');

    const result = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(result).toBe('COMPLETED');
    expect(h.getCallCount()).toBe(1);
    expect(h.taskRow.usageJournal.quality.refinementsUsed).toBe(0);
    expect(h.taskRow.usageJournal.quality.review).toBeUndefined();
    expect(h.taskRow.usageJournal.steps['report-review']).toBeUndefined();
    expect(h.taskRow.usageJournal.steps['report-repair']).toBeUndefined();
    expect(h.taskRow.usageJournal.quality.goalCoverage.map((goal: any) => goal.answerState)).toEqual(['PARTIAL', 'MISSING']);
    expect(h.taskRow.usageJournal.resultCandidate).toMatchObject({
      status: 'PARTIAL', reportMeta: { finalizationVersion: 1, provenanceMode: 'MODEL_ONLY_ADVISORY' },
    });
    expect(h.taskRow.usageJournal.resultCandidate.reportText).toContain('Use transactions');
  });

  it('revalidates a settled V4 candidate on checkpoint re-entry without another provider call', async () => {
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => ({
      kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 150 },
        result: { reportText: '# Research report\n\n## [q1] Durable design\nKeep the transaction boundary explicit. [ev-v2-1]\n\n## [q2] Index plan\nMeasure query plans before adding an index. [ev-v2-2]' },
      } as any,
    }) });
    seedQualityTextFinalization(h, 'V4');
    vi.spyOn(h.runner as any, 'commitTerminal').mockResolvedValue('COMPLETED');

    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    const callsAfterFirstCheckpoint = h.getCallCount();
    h.reacquireLease();
    const resumed = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(resumed).toBe('COMPLETED');
    expect(h.getCallCount()).toBe(callsAfterFirstCheckpoint);
    expect(h.taskRow.usageJournal.resultCandidate.reportMeta.finalizationVersion).toBe(1);
  });

  it('retains a finalized V4 candidate through oversized-history compaction on resume', async () => {
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => ({
      kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 150 },
        result: { reportText: '# Report\n\n## [q1] First\nUse explicit transaction boundaries [ev-v2-1].\n\n## [q2] Second\nMeasure indexes [ev-v2-2].' },
      } as any,
    }) });
    seedQualityTextFinalization(h, 'V4');
    const commit = vi.spyOn(h.runner as any, 'commitTerminal').mockResolvedValue('COMPLETED');
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    const candidate = structuredClone(h.taskRow.usageJournal.resultCandidate);
    const calls = h.getCallCount();
    h.taskRow.usageJournal.actionHistory = ['x'.repeat(1_048_576)];
    h.reacquireLease();
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.getCallCount()).toBe(calls);
    expect(commit).toHaveBeenCalledTimes(2);
    expect(h.taskRow.usageJournal.resultCandidate).toEqual(candidate);
  });

  it('uses one technical repair only after a settled V4 draft fails deterministic validation', async () => {
    const stepIds: string[] = [];
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      const stepId = request.input.repairFeedback ? 'report-repair' : 'report-synth';
      stepIds.push(stepId);
      const reportText = stepId === 'report-synth'
        ? 'This output has no goal section.'
        : '# Research report\n\n## [q1] Durable design\nUse explicit transactions and constraints. [ev-v2-1]\n\n## [q2] Index plan\nUse query plans to validate index choices. [ev-v2-2]';
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 150 },
        result: { reportText },
      } as any };
    } });
    seedQualityTextFinalization(h, 'V4');

    const result = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(result).toBe('COMPLETED');
    expect(stepIds).toEqual(['report-synth', 'report-repair']);
    expect(h.taskRow.usageJournal.quality.repairsUsed).toBe(1);
    expect(h.taskRow.usageJournal.quality.review).toBeUndefined();
    expect(h.taskRow.usageJournal.quality.lastFailure).toMatchObject({ stage: 'SYNTHESIS', code: 'VALIDATION_FAILURE' });
    expect(h.taskRow.usageJournal.quality.repairAuthorization).toMatchObject({ rejectedStepId: 'report-synth', code: 'VALIDATION_FAILURE' });
    expect(h.taskRow.usageJournal.resultCandidate.reportMeta.finalizationVersion).toBe(1);
  });

  it('resumes a V4 synthesis capacity wait without repeating or adding a review call', async () => {
    let synthAttempts = 0;
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      if (request.inputSchema !== 'research.synthesize.v2' || request.input.repairFeedback) throw new Error('Unexpected V4 stage');
      synthAttempts += 1;
      if (synthAttempts === 1) return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 30_000,
        dimension: 'PROVIDER_CAPACITY', intentConsumed: false } as any;
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 150 },
        result: { reportText: '# Research report\n\n## [q1] Durable design\nUse explicit transactions. [ev-v2-1]\n\n## [q2] Index plan\nMeasure query plans. [ev-v2-2]' },
      } as any };
    } });
    seedQualityTextFinalization(h, 'V4');

    const first = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(first).toMatchObject({ kind: 'WAIT_CAPACITY', stepId: 'report-synth' });
    h.reacquireLease();
    const resumed = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(resumed).toBe('COMPLETED');
    expect(synthAttempts).toBe(2);
    expect(h.taskRow.usageJournal.steps['report-review']).toBeUndefined();
    expect(h.taskRow.usageJournal.steps['report-refine-1']).toBeUndefined();
    expect(h.taskRow.usageJournal.resultCandidate).toBeTruthy();
  });

  it.each([false,true])('prioritizes specific brief publishers while preserving selected families for generic goals=%s', async generic => {
    const plan = makePlanV2('GENERAL_RESEARCH', 2);
    plan.outputProfile={includeArchitectureBlueprint:false,includeComparisonMatrix:false,includeSkillLinks:false};
    plan.queries = generic ? ['Research approaches', 'Compare options'] : ['Next.js rendering', 'NestJS modules'];
    plan.publisherFamilies = generic ? ['nextjs-docs','nestjs-docs'] : ['postgresql-docs', 'w3c-standards'];
    plan.brief = { version:1, objective:'Choose an application stack', audience:'Small team', language:'en', scope:'An MVP',
      exclusions:[], assumptions:[], deliverables:[{deliverableId:'report',title:'Implementation report'}],
      goals:plan.subQuestions.map(q=>({goalId:q.questionId,question:q.question,priority:'CORE',answerCriteria:['Explain choices'],evidenceNeeds:[],deliverableIds:['report']})),
      queryPlan:plan.queries.map((query,i)=>({queryId:`query-${i+1}`,goalIds:[plan.subQuestions[i]!.questionId],query,publisherFamilies:plan.publisherFamilies,purpose:'implementation'})) };
    const h=createV2EngineHarness({evidenceCount:0,stepHandler:async req=>req.inputSchema==='research.plan.v2'
      ? {kind:'SETTLED',provider:'deepseek',model:'deepseek-v4-flash',view:{requestId:req.requestId,purpose:'research-text',status:'SETTLED',usage:{inputTokens:100,outputTokens:100},result:plan}} as any
      : {kind:'WAIT_CAPACITY',retryAtMs:Date.now()+30000,dimension:'PROVIDER_CAPACITY',intentConsumed:false} as any});
    h.taskRow.usageJournal=createLegacyQualityJournal();
    if(generic) h.taskRow.input.goal=h.lease.input.goal='Investigate an emerging topic';
    await h.runner.runClaimed(h.lease,new AbortController().signal,h.deps);
    expect(h.deps.searchIndex, JSON.stringify({reason:h.taskRow.reason,steps:h.taskRow.usageJournal.steps})).toHaveBeenCalled();
    const families=(h.deps.searchIndex as ReturnType<typeof vi.fn>).mock.calls[0]![0].publisherFamilies;
    expect(families).toContain('nextjs-docs');expect(families).toContain('nestjs-docs');
    if(generic) expect(families).toEqual(['nextjs-docs','nestjs-docs']);
    else expect(families.indexOf('nextjs-docs')).toBeLessThan(families.indexOf('w3c-standards'));
  });

  it.each(['canonical','local','cross-goal','full-refinement'])('keeps natural Markdown and enforces review criterion ownership, IDs=%s', async variant => {
    const plainIds = variant === 'local';
    let synthesisCount = 0;
    let reviewCount = 0;
    let refinementInput = '';
    let reviewedRefinement = '';
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      const input = request.input as Record<string, any>;
      if (request.inputSchema === 'research.synthesize.v2') {
        synthesisCount += 1;
        expect(input.contentVersion).toBe(1);
        if (synthesisCount === 1) return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 300 },
          result: { reportText: `# Research report\n\n## ${plainIds ? 'q1' : '[q1]'} Durable design\nKeep this accepted section unchanged. [ev-v2-1]\n\n## Practical summary\nKeep this useful commentary.\n\n## ${plainIds ? 'q2' : '[q2]'} Replication plan\nReplace this provisional section. [ev-v2-2]` },
        } as any };
        refinementInput = input.draftText;
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 500, outputTokens: 120 },
          result: { reportText: (variant === 'full-refinement' ? '# Repeated title\n\n## [q1] Durable design\nUnrequested rewrite must be ignored.\n\n' : '')
            + '## [q2] Replication plan\nUse a staged replication rollout with rollback checks. [ev-v2-1]' },
        } as any };
      }
      if (request.inputSchema === 'research.review.v1') {
        reviewCount += 1;
        if (reviewCount === 2) reviewedRefinement = input.draftText;
        const accepting = reviewCount === 2;
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 300, outputTokens: 120 },
          result: { review: { version: 1, action: accepting ? 'ACCEPT' : 'REFINE',
            criteria: ['q1', 'q2'].map(goalId => ({ goalId, criterionId: variant === 'cross-goal' ? `${goalId === 'q1' ? 'q2' : 'q1'}:criterion-1` : plainIds ? 'criterion-1' : `${goalId}:criterion-1`,
              verdict: accepting || goalId === 'q1' ? 'ANSWERED' : 'PARTIAL', assertionIds: [`section-${goalId}`] })),
            unsupportedAssertionIds: accepting ? [] : ['section-q2'], safeAssertionIds: accepting ? ['section-q1', 'section-q2'] : ['section-q1'],
            issues: accepting ? [] : [{ issueId: 'replication-gap', goalId: 'q2', criterionId: plainIds ? 'criterion-1' : 'q2:criterion-1', code: 'COVERAGE',
              severity: 'MAJOR', message: 'The rollout needs an operational sequence.', repairAction: 'Add a staged rollout and rollback checks.' }],
            researchGaps: [] } },
        } as any };
      }
      throw new Error(`Unexpected step ${request.inputSchema}`);
    } });
    seedQualityTextFinalization(h);

    const result = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(result).toBe('COMPLETED');
    if (variant === 'cross-goal') {
      expect(h.taskRow.result.status).toBe('PARTIAL');
      expect(h.taskRow.result.reportText).toBeUndefined();
      return;
    }
    expect(h.taskRow.result.status).toBe('COMPLETE');
    expect(h.taskRow.result).not.toHaveProperty('reportDocument');
    expect(h.taskRow.result.reportText).toContain('Keep this accepted section unchanged. [1]');
    expect(h.taskRow.result.reportText).toContain('Keep this useful commentary.');
    expect(h.taskRow.result.reportText).toContain('Use a staged replication rollout with rollback checks. [1]');
    expect(h.taskRow.result.reportText).not.toContain('Replace this provisional section');
    expect(h.taskRow.result.reportText).not.toContain('Unrequested rewrite must be ignored.');
    expect(refinementInput).toContain('Keep this accepted section unchanged. [ev-v2-1]');
    expect(reviewedRefinement).toContain('Use a staged replication rollout with rollback checks. [ev-v2-1]');
    expect(h.taskRow.usageJournal.quality.refinementsUsed).toBe(1);
    expect(h.taskRow.usageJournal.quality.drafts.at(-1).reportText).toContain('Keep this accepted section unchanged. [ev-v2-1]');
  });

  it.each([false, true])('preserves safe sections when targeted refinement review fails, including resume=%s', async resumeAfterWait => {
    let reviewCalls = 0;
    let synthesisCalls = 0;
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      if (request.inputSchema === 'research.synthesize.v2') {
        synthesisCalls += 1;
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 250 },
          result: { reportText: synthesisCalls === 1
            ? '# Research report\n\n## [q1] Durable design\nPreviously reviewed and still valid. [ev-v2-1]\n\n## [q2] Rollout\nPrevious rollout guidance. [ev-v2-2]'
            : '## [q2] Rollout\nNew replacement is not reviewed yet. [ev-v2-2]' },
        } as any };
      }
      if (request.inputSchema === 'research.review.v1') {
        reviewCalls += 1;
        if (resumeAfterWait && reviewCalls === 2) return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 30_000,
          dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
        if (reviewCalls === (resumeAfterWait ? 3 : 2)) return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 150, outputTokens: 0 },
          result: { failure: { version: 1, stage: 'REVIEW', code: 'EMPTY_CONTENT' } },
        } as any };
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 300, outputTokens: 120 },
          result: { review: { version: 1, action: 'REFINE',
            criteria: [{ goalId: 'q1', criterionId: 'q1:criterion-1', verdict: 'ANSWERED', assertionIds: ['section-q1'] },
              { goalId: 'q2', criterionId: 'q2:criterion-1', verdict: 'PARTIAL', assertionIds: ['section-q2'] }],
            unsupportedAssertionIds: [], safeAssertionIds: ['section-q1', 'section-q2'], issues: [], researchGaps: [] } },
        } as any };
      }
      throw new Error(`Unexpected step ${request.inputSchema}`);
    } });
    seedQualityTextFinalization(h);

    const first = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    if (resumeAfterWait) {
      expect(first).toMatchObject({ kind: 'WAIT_CAPACITY', stepId: 'report-review-1' });
      h.reacquireLease();
    }
    const resumed = resumeAfterWait ? await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps) : first;

    expect(resumed).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('PARTIAL');
    expect(h.taskRow.result.reportText).toContain('Previously reviewed and still valid. [1]');
    expect(h.taskRow.result.reportText).not.toContain('New replacement is not reviewed yet');
    expect(h.taskRow.usageJournal.quality.lastFailure).toMatchObject({ stage: 'REVIEW', code: 'EMPTY_CONTENT' });
    expect(synthesisCalls).toBe(2);
  });

  it('does not publish a draft when REVIEW returns a safe empty-content diagnostic', async () => {
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async request => {
      if (request.inputSchema === 'research.synthesize.v2') return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 400, outputTokens: 250 },
        result: { reportText: '# Unreviewed\n\n## [q1] First goal\nDo not publish this unreviewed text. [ev-v2-1]\n\n## [q2] Second goal\nUnreviewed text. [ev-v2-2]' },
      } as any };
      if (request.inputSchema === 'research.review.v1') return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 200, outputTokens: 0 },
        result: { failure: { version: 1, stage: 'REVIEW', code: 'EMPTY_CONTENT' } },
      } as any };
      throw new Error(`Unexpected step ${request.inputSchema}`);
    } });
    seedQualityTextFinalization(h);

    const result = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(result).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('PARTIAL');
    expect(h.taskRow.result.reportText).toBeUndefined();
    expect(h.taskRow.result.summary).not.toContain('Do not publish this unreviewed text');
    expect(h.taskRow.usageJournal.quality.lastFailure).toMatchObject({ stage: 'REVIEW', code: 'EMPTY_CONTENT', usage: { outputTokens: 0 } });
  });

  it('keeps a settled invalid PLAN distinct from provider unavailability at terminal status', async () => {
    const seen: any[] = [];
    const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async request => { seen.push(request); return ({
      kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 200, outputTokens: 80 },
        result: { failure: { version: 1, stage: 'PLAN', code: !request.input.repairFeedback ? 'SCHEMA_MISMATCH' : 'VALIDATION_FAILURE',
          issues: [{ path: 'brief.goals[].answerCriteria', code: 'too_small' }] } },
      } as any,
    }); } });
    const journal = createInitialLangGraphQualityJournalV2(1, new Date().toISOString(), 'deepseek');
    h.taskRow.usageJournal = journal;
    h.taskRow.deadlineAt = h.lease.deadlineAt = new Date(Date.parse(journal.asOf) + journal.quality!.bounds.hardDeadlineMs);

    const result = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(result).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('FAILED');
    expect(h.taskRow.reason).toBe('RESEARCH_OUTPUT_INVALID');
    expect(h.taskRow.usageJournal.quality.lastFailure).toMatchObject({ stage: 'PLAN', code: 'VALIDATION_FAILURE' });
    expect(seen.find(call => call.input.repairFeedback)?.input.repairFeedback)
      .toEqual(['SCHEMA_MISMATCH: brief.goals[].answerCriteria: too_small']);
    expect(h.taskRow.usageJournal.quality.lastFailure.issues).toEqual([{ path: 'brief.goals[].answerCriteria', code: 'too_small' }]);
    expect(h.taskRow.reason).not.toBe('PROVIDER_TEMPORARILY_UNAVAILABLE');
  });

  it.each(['DIRECT_QUOTE', 'TRANSLATED', 'SUMMARIZED', 'FAILED_ANALYSIS', 'INVALID_ANALYSIS', 'REPAIR_WAIT', 'REPAIR_UNKNOWN'] as const)(
    'uses deterministic review only for a single-goal full-source quote (%s)',
    async variant => {
      const language: 'en' | 'vi' = variant === 'TRANSLATED' ? 'vi' : 'en';
      const plan = makePlanV2('GENERAL_RESEARCH', 1);
      plan.queries = ['PostgreSQL 16 transactions JSONB indexing'];
      plan.publisherFamilies = ['postgresql-docs'];
      plan.outputProfile = { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false };
      plan.brief = {
        version: 1,
        objective: 'Answer one implementation question',
        audience: 'An engineering team',
        language,
        scope: 'One documented PostgreSQL capability',
        exclusions: [],
        assumptions: [],
        deliverables: [{ deliverableId: 'answer', title: 'Research answer' }],
        goals: [{ goalId: 'q1', question: plan.subQuestions[0]!.question, priority: 'CORE',
          answerCriteria: [language === 'vi' ? 'Nêu nội dung được tài liệu xác nhận' : 'State the documented behavior'],
          evidenceNeeds: ['Official documentation'], deliverableIds: ['answer'] }],
        queryPlan: [{ queryId: 'query-q1', goalIds: ['q1'], query: plan.queries[0]!,
          publisherFamilies: ['postgresql-docs'], purpose: 'capability' }],
      };

      const evidence = makeEvidence(1)[0]!;
      const answer = variant === 'DIRECT_QUOTE' ? evidence.excerpt!
        : variant === 'TRANSLATED'
          ? 'PostgreSQL 16.4 cung cấp giao dịch ACID, lập chỉ mục JSONB và khả năng chuyển đổi dự phòng sao chép.'
          : 'PostgreSQL 16.4 documents ACID transactions, JSONB indexing, and replication failover.';
      const document = {
        version: 1,
        language,
        title: language === 'vi' ? 'Câu trả lời nghiên cứu' : 'Research answer',
        summary: answer,
        summaryAssertionIds: ['fact-q1'],
        disposition: 'QUICK_SUMMARY',
        sections: [{ sectionId: 'answer-section', title: language === 'vi' ? 'Trả lời' : 'Answer',
          goalIds: ['q1'], blocks: [{ kind: 'PARAGRAPH', text: answer, assertionIds: ['fact-q1'] }] }],
        assertions: [{ kind: 'VERIFIED_FACT', assertionId: 'fact-q1', text: answer, goalIds: ['q1'],
          evidenceAnchors: [{ evidenceId: evidence.evidenceId, locator: evidence.locator, quote: evidence.excerpt! }],
          scopeOrVersion: 'PostgreSQL 16.4' }],
        goalCoverage: [{ goalId: 'q1', criteria: [{ criterionId: 'q1:criterion-1', state: 'ANSWERED', assertionIds: ['fact-q1'] }] }],
        assumptions: [],
        materialLimitations: [],
      };
      const submittedSchemas: string[] = [];
      const analysisSteps: string[] = [];
      let reviewWaited = false;
      let repairWaited = false;
      const interruptedAnalysis = variant === 'FAILED_ANALYSIS' || variant === 'INVALID_ANALYSIS';
      const h = createV2EngineHarness({ evidenceCount: 1, routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
        stepHandler: async request => {
          submittedSchemas.push(request.inputSchema as string);
          if (request.inputSchema === 'research.plan.v2') {
            return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
              requestId: request.requestId, purpose: 'research-text', status: 'SETTLED',
              usage: { inputTokens: 100, outputTokens: 100 }, result: plan,
            } as any };
          }
          if (request.inputSchema === 'research.analyze.v2') {
            const input = request.input as Record<string, any>;
            analysisSteps.push(input.stepId);
            if (variant === 'FAILED_ANALYSIS') return { kind: 'FAILED', reason: 'PROVIDER_RESPONSE_INVALID' };
            if (variant === 'INVALID_ANALYSIS') return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
              requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result: { artifact: { claims: 'invalid' } },
            } as any };
            return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
              requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 },
              result: { artifact: {
                stepId: input.stepId,
                phase: 'ANALYZE',
                basisHash: input.basisHash,
                questionIds: ['q1'],
                searchedQueryIds: ['query-q1'],
                claims: [{ claimId: 'claim-q1', questionId: 'q1', statement: evidence.excerpt!, status: 'SUPPORTED',
                  evidenceIds: [evidence.evidenceId], locators: [evidence.locator], scopeOrVersion: '16.4', contradictions: [], limitations: [] }],
                goalAssessments: [{ goalId: 'q1',
                  criteria: [{ criterionId: 'q1:criterion-1', state: 'ANSWERED', evidenceIds: [evidence.evidenceId], claimIds: ['claim-q1'] }],
                  anchors: [{ evidenceId: evidence.evidenceId, locator: evidence.locator, scopeOrVersion: '16.4' }], contradictions: [] }],
                coverage: { q1: 'COVERED' }, limitations: [], validatedAt: new Date().toISOString(),
              } },
            } as any };
          }
          if (request.inputSchema === 'research.review.v1') {
            if (interruptedAnalysis && !reviewWaited) {
              reviewWaited = true;
              return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 30_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
            }
            return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
              requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 },
              result: { review: { version: 1, action: 'ACCEPT',
                criteria: [{ goalId: 'q1', criterionId: 'q1:criterion-1', verdict: 'ANSWERED', assertionIds: ['fact-q1'] }],
                unsupportedAssertionIds: [], safeAssertionIds: ['fact-q1'], issues: [], researchGaps: [] } },
            } as any };
          }
          if ((variant === 'REPAIR_WAIT' || variant === 'REPAIR_UNKNOWN') && request.inputSchema === 'research.synthesize.v2') {
            if (!(request.input as any).repairFeedback) return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
              requestId: request.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result: { reportValidationFailure: true },
            } as any };
            if (variant === 'REPAIR_UNKNOWN') return { kind: 'BLOCKED_UNKNOWN', requestId: request.requestId, reason: 'UNKNOWN_OUTCOME' };
            if (!repairWaited) {
              repairWaited = true;
              return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 30_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
            }
          }
          return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
            requestId: request.requestId, purpose: 'research-text', status: 'SETTLED',
            usage: { inputTokens: 200, outputTokens: 150 }, result: { document },
          } as any };
        },
      });
      h.taskRow.input.language = language;
      h.taskRow.usageJournal = createLegacyQualityJournal();
      h.taskRow.deadlineAt = h.lease.deadlineAt = new Date(Date.parse(h.taskRow.usageJournal.asOf) + h.taskRow.usageJournal.quality.bounds.hardDeadlineMs);

      const first = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
      if (variant === 'REPAIR_UNKNOWN') {
        expect(first).toBe('UNCERTAIN');
        h.reacquireLease();
        expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('UNCERTAIN');
        expect(h.taskRow.usageJournal.steps['report-repair'].status).toBe('BLOCKED_UNKNOWN');
        expect(submittedSchemas.filter(schema => schema === 'research.synthesize.v2')).toHaveLength(2);
        expect(h.taskRow.result).toBeNull();
        return;
      }
      if (interruptedAnalysis) {
        expect(first).toMatchObject({ kind: 'WAIT_CAPACITY' });
        h.reacquireLease();
        await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
        expect(analysisSteps.filter(step => step === analysisSteps[0])).toHaveLength(1);
        expect(h.taskRow.status).toBe('PARTIAL');
      }
      if (variant === 'REPAIR_WAIT') {
        expect(first).toMatchObject({ kind: 'WAIT_CAPACITY', stepId: 'report-repair' });
        h.reacquireLease();
        await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
        expect(h.taskRow.usageJournal.steps['report-repair'].status).toBe('SETTLED');
        expect(submittedSchemas.filter(schema => schema === 'research.synthesize.v2')).toHaveLength(3);
      }

      expect(h.taskRow.result.reportDocument.disposition).toBe(variant === 'DIRECT_QUOTE' ? 'QUICK_SUMMARY' : 'REPORT');
      expect(h.taskRow.result.sources).toHaveLength(1);
      if (variant === 'DIRECT_QUOTE') {
        expect(submittedSchemas).not.toContain('research.review.v1');
        expect(h.taskRow.usageJournal.quality.review).toMatchObject({
          stepId: 'direct-quote-check',
          validationKind: 'DIRECT_QUOTE',
        });
      } else {
        expect(submittedSchemas).toContain('research.review.v1');
        expect(h.taskRow.usageJournal.quality.review?.stepId).toBe('report-review');
      }
    },
  );

  it.each(['CLAIMED_STEP', 'READ_DEBIT'] as const)(
    'halts provider and retrieval I/O when journal compaction sets JOURNAL_SIZE at %s and preserves settled accounting',
    async boundary => {
      const plan = makePlanV2('GENERAL_RESEARCH', 1);
      plan.outputProfile = { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false };
      plan.brief = {
        version: 1,
        objective: 'Research a PostgreSQL implementation requirement',
        audience: 'A small engineering team',
        language: 'en',
        scope: 'Implementation guidance',
        exclusions: [],
        assumptions: [],
        deliverables: [{ deliverableId: 'report', title: 'Implementation report' }],
        goals: [{ goalId: 'q1', question: plan.subQuestions[0]!.question, priority: 'CORE',
          answerCriteria: ['Describe a safe implementation path'], evidenceNeeds: [], deliverableIds: ['report'] }],
        queryPlan: [{ queryId: 'query-q1', goalIds: ['q1'], query: plan.queries[0]!,
          publisherFamilies: ['postgresql-docs'], purpose: 'implementation' }],
      };
      const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async () => {
        throw new Error('JOURNAL_SIZE must stop before model dispatch');
      } });
      const journal = createLegacyQualityJournal();
      if (boundary === 'READ_DEBIT') {
        journal.cursor = 'ACT';
        journal.plan = plan;
        journal.quality = { ...journal.quality!, brief: plan.brief };
      }
      const { requestId: unknownRequestId, padding } = addUnknownStepAndNearLimitPadding(journal);
      journal.steps['prior-unknown-step'].status = 'SETTLED';
      h.taskRow.usageJournal = journal;

      await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

      const persistedJournals = h.prisma.researchTask.updateMany.mock.calls
        .map(([args]: any[]) => args.data.usageJournal)
        .filter((value: any) => value?.quality?.executionStopReason === 'JOURNAL_SIZE');
      const checkpoint = persistedJournals.find((value: any) => boundary === 'CLAIMED_STEP'
        ? value.steps['plan-1']?.status === 'CLAIMED'
        : value.readDebits.length === 1);
      expect(checkpoint).toBeDefined();
      expect(createHash('sha256').update(checkpoint.actionHistory[0]).digest('hex'))
        .toBe(createHash('sha256').update(padding).digest('hex'));
      expect(checkpoint.quality.goalCoverage).toEqual([]);
      expect(checkpoint.steps['prior-unknown-step']).toMatchObject({
        status: 'SETTLED',
        attemptIds: [unknownRequestId],
        currentIntent: { requestId: unknownRequestId },
      });
      if (boundary === 'READ_DEBIT') expect(checkpoint.readDebits).toHaveLength(1);

      expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
      expect(h.deps.searchIndex).not.toHaveBeenCalled();
      expect(h.deps.collectExternal).not.toHaveBeenCalled();
      expect(h.deps.collectCatalog).not.toHaveBeenCalled();
    },
  );

  it('pauses a quality workflow with an unresolved prior step before any other provider or retrieval work', async () => {
    const h = createV2EngineHarness({ evidenceCount: 2, stepHandler: async () => { throw new Error('UNKNOWN must pause all workflow model calls'); } });
    const journal = createLegacyQualityJournal();
    addUnknownStepAndNearLimitPadding(journal);
    journal.actionHistory = [];
    journal.quality!.goalCoverage = [];
    h.taskRow.usageJournal = journal;
    expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('UNCERTAIN');
    expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
    expect(h.deps.searchIndex).not.toHaveBeenCalled();
    expect(h.deps.collectExternal).not.toHaveBeenCalled();
    expect(h.prisma.researchTask.updateMany).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'stops safely when mandatory journal state cannot fit and preserves an existing unknown operation (%s)',
    async withBlockedUnknown => {
      const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async () => {
        throw new Error('mandatory journal overflow must stop before provider dispatch');
      } });
      const journal = createLegacyQualityJournal();
      journal.evidenceRefs = makeEvidence(1);
      let unknownRequestId: string | undefined;
      if (withBlockedUnknown) {
        unknownRequestId = addUnknownStepAndNearLimitPadding(journal).requestId;
        journal.quality!.goalCoverage = [];
      }
      journal.waitState = {
        stepId: 'plan-1',
        resumeAt: new Date(Date.now() + 30_000).toISOString(),
        dimension: 'PROVIDER_CAPACITY',
        recordedAt: new Date().toISOString(),
      };
      const targetBytes = RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes - 32;
      padActionHistoryToJournalBytes(journal, targetBytes);
      h.taskRow.usageJournal = journal;

      const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

      expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
      expect(h.deps.searchIndex).not.toHaveBeenCalled();
      expect(h.deps.collectExternal).not.toHaveBeenCalled();
      expect(h.deps.collectCatalog).not.toHaveBeenCalled();
      if (withBlockedUnknown) {
        expect(disposition).toBe('UNCERTAIN');
        expect(h.taskRow.status).toBe('QUEUED');
        expect(h.taskRow.usageJournal.steps['prior-unknown-step']).toMatchObject({
          status: 'BLOCKED_UNKNOWN',
          attemptIds: [unknownRequestId],
          currentIntent: { requestId: unknownRequestId },
        });
        expect(h.prisma.researchTask.updateMany).not.toHaveBeenCalled();
      } else {
        expect(disposition).toBe('COMPLETED');
        expect(h.taskRow.status).toBe('PARTIAL');
        expect(h.taskRow.reason).toBe('JOURNAL_SIZE');
        expect(h.taskRow.result.reportMeta.disposition).toBe('REPORT');
        expect(h.taskRow.result.sources.map((source: any) => source.evidenceId)).toEqual([journal.evidenceRefs[0]!.evidenceId]);
        expect(h.taskRow.evidence.map((source: any) => source.evidenceId)).toEqual([journal.evidenceRefs[0]!.evidenceId]);
        expect(h.taskRow.usageJournal.actionHistory[0]).toHaveLength(targetBytes
          - Buffer.byteLength(JSON.stringify({ ...journal, actionHistory: [] }), 'utf8') - 2);
        expect(h.taskRow.usageJournal.waitState).toEqual(journal.waitState);
        expect(h.taskRow.usageJournal.steps['plan-1']).toBeUndefined();
        expect(h.prisma.researchTask.updateMany).toHaveBeenCalledTimes(1);
      }
    },
  );

  it('uses CPM terminal status to finish safely when a persisted claim is already SETTLED', async () => {
    const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async () => {
      throw new Error('overflow must stop before replaying the already-settled request');
    } });
    const journal = createLegacyQualityJournal();
    const requestId = randomUUID();
    const basisHash = 'a'.repeat(64);
    journal.steps['plan-1'] = {
      stepId: 'plan-1',
      phase: 'PLAN',
      dependencyIds: [],
      status: 'CLAIMED',
      logicalRevision: 1,
      basisHash,
      attemptIds: [requestId],
      currentIntent: {
        requestId,
        stepId: 'plan-1',
        phase: 'PLAN',
        logicalRevision: 1,
        attemptOrdinal: 1,
        basisHash,
        taskWorkflowEpoch: 1,
        resourceRevision: 1,
        asOf: new Date().toISOString(),
        effectiveDeadlineAt: new Date(Date.now() + 60_000).toISOString(),
        inputHash: 'b'.repeat(64),
        sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
        providerPin: 'deepseek',
        qualityVersion: 1,
      },
    };
    padActionHistoryToJournalBytes(journal, RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes - 1);
    h.taskRow.usageJournal = journal;
    h.capabilityService.getCapabilityRequest = vi.fn(async () => ({ status: 'SETTLED' }));

    const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(disposition).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('PARTIAL');
    expect(h.taskRow.reason).toBe('JOURNAL_SIZE');
    expect(h.taskRow.usageJournal.steps['plan-1']).toMatchObject({
      status: 'CLAIMED',
      attemptIds: [requestId],
      currentIntent: { requestId },
    });
    expect(h.capabilityService.getCapabilityRequest).toHaveBeenCalledWith(
      'ai-service', 'research-text', requestId, ['ai:research:use'],
    );
    expect(h.capabilityService.submitResearchV2Step).not.toHaveBeenCalled();
  });

  it('keeps a candidate-only BLOCKED_UNKNOWN obligation UNCERTAIN when that journal cannot fit', async () => {
    const stepHandler = async (request: Record<string, any>): Promise<ResearchV2StepSubmissionResult> => ({
      kind: 'BLOCKED_UNKNOWN',
      requestId: request.requestId,
      reason: 'PROVIDER_OUTCOME_UNCERTAIN',
    });
    const calibration = createV2EngineHarness({ evidenceCount: 0, stepHandler });
    const baselineJournal = createLegacyQualityJournal();
    calibration.taskRow.usageJournal = baselineJournal;
    await calibration.runner.runClaimed(calibration.lease, new AbortController().signal, calibration.deps);
    const calibrationJournals = calibration.prisma.researchTask.updateMany.mock.calls
      .map(([args]: any[]) => args.data.usageJournal);
    const claimedJournal = calibrationJournals.find((journal: any) => journal.steps['plan-1']?.status === 'CLAIMED');
    const unknownJournal = calibrationJournals.find((journal: any) => journal.steps['plan-1']?.status === 'BLOCKED_UNKNOWN');
    expect(claimedJournal).toBeDefined();
    expect(unknownJournal).toBeDefined();
    const baselineBytes = Buffer.byteLength(JSON.stringify(baselineJournal), 'utf8');
    const claimGrowth = Buffer.byteLength(JSON.stringify(claimedJournal), 'utf8') - baselineBytes;
    const unknownGrowth = Buffer.byteLength(JSON.stringify(unknownJournal), 'utf8') - baselineBytes;
    expect(unknownGrowth).toBeGreaterThan(claimGrowth + 1);

    const h = createV2EngineHarness({ evidenceCount: 0, stepHandler });
    const journal = createLegacyQualityJournal();
    padActionHistoryToJournalBytes(
      journal,
      RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes - claimGrowth - 1,
    );
    h.taskRow.usageJournal = journal;
    h.capabilityService.getCapabilityRequest = vi.fn(async () => ({ status: 'SETTLED' }));

    const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    expect(disposition).toBe('UNCERTAIN');
    expect(h.taskRow.status).toBe('PLANNING');
    expect(h.taskRow.usageJournal.steps['plan-1']).toMatchObject({ status: 'CLAIMED' });
    expect(h.prisma.researchTask.updateMany).toHaveBeenCalledTimes(1);
    expect(h.capabilityService.submitResearchV2Step).toHaveBeenCalledTimes(1);
    expect(h.capabilityService.getCapabilityRequest).not.toHaveBeenCalled();
    expect(h.deps.searchIndex).not.toHaveBeenCalled();
    expect(h.deps.collectExternal).not.toHaveBeenCalled();
    expect(h.deps.collectCatalog).not.toHaveBeenCalled();
  });

  it.each(['ACCEPT', 'FINALIZATION_RESUME', 'REFINE', 'REFINE_UNKNOWN', 'CANCEL_LATE_REVIEW', 'CANCEL_LATE_REFINE', 'UNSUPPORTED', 'INVALID_REVIEW', 'RESEARCH_GAP', 'NEW_ASSERTIONS', 'UNASSESSED', 'ACCEPT_UNASSESSED', 'SIZE_STOP'])('checkpoints a canonical draft and resumes safely with %s review', async scenario => {
    const plan = makePlanV2('GENERAL_RESEARCH', 2);
    plan.outputProfile = { includeArchitectureBlueprint: true, includeComparisonMatrix: false, includeSkillLinks: false };
    plan.brief = { version: 1, objective: 'Build a small application', audience: 'A small team', language: 'en', scope: 'An MVP', exclusions: [], assumptions: [],
      deliverables: [{ deliverableId: 'report', title: 'Implementation guidance' }],
      goals: plan.subQuestions.map(question => ({ goalId: question.questionId, question: question.question, priority: 'CORE',
        answerCriteria: ['Give an implementation direction'], evidenceNeeds: [], deliverableIds: ['report'] })),
      queryPlan: [{ queryId: 'query-1', goalIds: plan.subQuestions.map(question => question.questionId), query: plan.queries[0]!,
        publisherFamilies: ['postgresql-docs'], purpose: 'implementation' }],
    };
    const assertions = plan.brief.goals.map(goal => ({ kind: 'INFORMED_RECOMMENDATION', assertionId: `r-${goal.goalId}`, text: 'Start with a small modular implementation.',
      goalIds: [goal.goalId], basisType: 'MODEL_KNOWLEDGE', rationale: 'Keep responsibilities clear while developing the MVP.', basisAssertionIds: [], assumptionIds: [], tradeoffs: ['Reassess when the workload is measured.'] }));
    const document = { version: 1, language: 'en', title: 'MVP implementation guidance', summary: 'Build and validate the MVP in small increments.',
      summaryAssertionIds: assertions.map(assertion => assertion.assertionId), disposition: 'REPORT', assumptions: [], materialLimitations: [], assertions,
      sections: assertions.map(assertion => ({ sectionId: assertion.assertionId, title: 'Implementation direction', goalIds: assertion.goalIds,
        blocks: [{ kind: 'PARAGRAPH', text: assertion.text, assertionIds: [assertion.assertionId] }] })),
      goalCoverage: assertions.map(assertion => ({ goalId: assertion.goalIds[0], criteria: [{ criterionId: `${assertion.goalIds[0]}:criterion-1`, state: 'ANSWERED', assertionIds: [assertion.assertionId] }] })),
    };
    let synthesisCalls = 0;
    let reviewWaited = false;
    let refinementWaited = false;
    let journalAtCancellation: string | undefined;
    const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async req => {
      if (scenario === 'FINALIZATION_RESUME' && req.inputSchema === 'research.analyze.v2') throw new Error('A finalization checkpoint must not restart analysis');
      if (req.inputSchema === 'research.review.v1' && !reviewWaited) {
        reviewWaited = true;
        return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 30_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
      }
      if (scenario === 'REFINE' && req.input?.draft && req.inputSchema === 'research.synthesize.v2' && !refinementWaited) {
        refinementWaited = true;
        return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 30_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
      }
      if (scenario === 'REFINE_UNKNOWN' && req.input?.draft && req.inputSchema === 'research.synthesize.v2') {
        return { kind: 'BLOCKED_UNKNOWN', requestId: req.requestId, reason: 'UNKNOWN_OUTCOME' };
      }
      if (scenario === 'CANCEL_LATE_REVIEW' && req.inputSchema === 'research.review.v1'
        || scenario === 'CANCEL_LATE_REFINE' && req.input?.draft && req.inputSchema === 'research.synthesize.v2') {
        h.taskRow.status = 'CANCELLED';
        h.taskRow.phase = 'TERMINAL';
        journalAtCancellation = JSON.stringify(h.taskRow.usageJournal);
      }
      if (req.inputSchema === 'research.synthesize.v2') synthesisCalls++;
      const result = req.inputSchema === 'research.plan.v2' ? { plan }
        : req.inputSchema === 'research.review.v1' ? scenario === 'INVALID_REVIEW' ? { reviewValidationFailure: true } : { review: { version: 1, action: scenario === 'ACCEPT' || scenario === 'FINALIZATION_RESUME' || scenario === 'ACCEPT_UNASSESSED' ? 'ACCEPT' : scenario === 'RESEARCH_GAP' ? 'RESEARCH_GAP' : 'REFINE',
          issues: scenario === 'ACCEPT' || scenario === 'FINALIZATION_RESUME' || scenario === 'ACCEPT_UNASSESSED' ? [] : [{ issueId: 'improve', code: 'ACTIONABILITY', severity: 'MAJOR', message: 'Explain steps.', repairAction: 'Add implementation sequence.' }],
          unsupportedAssertionIds: scenario === 'UNSUPPORTED' ? [assertions[0]!.assertionId] : [], researchGaps: scenario === 'RESEARCH_GAP'
            ? [{ goalId: 'q1', criterionIds: ['q1:criterion-1'], queries: ['postgresql transaction guidance'] }] : [],
          safeAssertionIds: scenario === 'UNSUPPORTED' || scenario === 'UNASSESSED' || scenario === 'ACCEPT_UNASSESSED' ? [] : assertions.map(assertion => assertion.assertionId),
          criteria: assertions.map(assertion => ({ goalId: assertion.goalIds[0], criterionId: `${assertion.goalIds[0]}:criterion-1`, verdict: 'ANSWERED', assertionIds: [assertion.assertionId] })) } }
          : { document: scenario === 'NEW_ASSERTIONS' && req.input?.draft ? { ...document, summary: 'A revised implementation proposal requiring its own review.' } : document };
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: { requestId: req.requestId,
        purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result } as any };
    } });
    h.taskRow.usageJournal = createLegacyQualityJournal();
    if (scenario === 'FINALIZATION_RESUME') {
      const journal = h.taskRow.usageJournal;
      journal.plan = plan;
      journal.quality.brief = plan.brief;
      journal.evidenceRefs = makeEvidence(5);
      journal.cursor = 'SYNTHESIZE';
      journal.steps['report-synth'] = { stepId: 'report-synth', phase: 'SYNTH', status: 'PENDING',
        dependencyIds: [], logicalRevision: 1, basisHash: 'a'.repeat(64), attemptIds: [] };
      h.taskRow.deadlineAt = h.lease.deadlineAt = new Date(Date.parse(journal.asOf) + journal.quality.bounds.hardDeadlineMs);
    }
    const first = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(first).toMatchObject({ kind: 'WAIT_CAPACITY' });
    expect(h.taskRow.usageJournal.quality.drafts).toHaveLength(1);
    if (scenario === 'SIZE_STOP') h.taskRow.usageJournal.quality.executionStopReason = 'JOURNAL_SIZE';
    h.reacquireLease();
    const second = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    if (scenario === 'CANCEL_LATE_REVIEW' || scenario === 'CANCEL_LATE_REFINE') {
      expect(second).toBe('FENCED');
      expect(h.taskRow.status).toBe('CANCELLED');
      expect(h.taskRow.result).toBeNull();
      expect(h.taskRow.usageJournal.quality.drafts).toHaveLength(1);
      expect(JSON.stringify(h.taskRow.usageJournal)).toBe(journalAtCancellation);
      return;
    }
    if (scenario === 'REFINE_UNKNOWN') {
      expect(second).toBe('UNCERTAIN');
      h.reacquireLease();
      expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('UNCERTAIN');
      expect(h.taskRow.usageJournal.steps['report-refine-1'].status).toBe('BLOCKED_UNKNOWN');
      expect(h.taskRow.usageJournal.steps['report-refine-2']).toBeUndefined();
      expect(h.taskRow.result).toBeNull();
      return;
    }
    if (scenario === 'REFINE') {
      expect(second).toMatchObject({ kind: 'WAIT_CAPACITY' });
      h.reacquireLease();
      await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
      expect(Object.keys(h.taskRow.usageJournal.steps)).toContain('report-refine-1');
      expect(Object.keys(h.taskRow.usageJournal.steps)).not.toContain('report-refine-2');
    }
    if (scenario === 'UNSUPPORTED' || scenario === 'INVALID_REVIEW' || scenario === 'UNASSESSED' || scenario === 'ACCEPT_UNASSESSED' || scenario === 'SIZE_STOP') {
      expect(h.taskRow.result.reportDocument).toBeUndefined();
      expect(h.taskRow.result.reportMeta.disposition).toBe('REPORT');
      expect(h.taskRow.status).toBe('PARTIAL');
      if (scenario === 'SIZE_STOP') expect(synthesisCalls).toBe(1);
      return;
    }
    if (scenario === 'RESEARCH_GAP') expect(h.taskRow.usageJournal.quality.gapResearchUsed).toBe(true);
    if (scenario === 'NEW_ASSERTIONS') expect(Object.keys(h.taskRow.usageJournal.steps)).toContain('report-review-1');
    expect(synthesisCalls).toBe(scenario === 'REFINE' || scenario === 'RESEARCH_GAP' ? 2 : scenario === 'NEW_ASSERTIONS' ? 3 : 1);
    expect(h.taskRow.result.reportDocument.title).toBe(document.title);
    expect(formatReplySummary(h.taskRow.result, 'en')).toContain('Keep responsibilities clear');
    expect(formatReplySummary(h.taskRow.result, 'en').length).toBeLessThanOrEqual(4_000);
    expect(h.taskRow.result.reportMeta.provenanceMode).toBe('MODEL_ONLY_ADVISORY');
    expect(h.taskRow.result.status).toBe('INSUFFICIENT_EVIDENCE');
  });
  it.each([false, 'schema', 'diagnostic', 'language', 'capacity', 'fastpath'])('retains the internal quality marker and brief goals after bounded PLAN repair=%s', async repair => {
    const plan = makePlanV2('GENERAL_RESEARCH', 8);
    plan.outputProfile = { includeArchitectureBlueprint: true, includeComparisonMatrix: false, includeSkillLinks: false };
    plan.brief = {
      version: 1, objective: 'Research an application', audience: 'A small team', language: 'en', scope: 'An MVP',
      exclusions: [], assumptions: [], deliverables: [{ deliverableId: 'report', title: 'Implementation report' }],
      goals: plan.subQuestions.map(q => ({ goalId: q.questionId, question: q.question, priority: 'CORE',
        answerCriteria: ['Explain implementation choices'], evidenceNeeds: ['Official manual'], deliverableIds: ['report'] })),
      queryPlan: [{ queryId: 'query-1', goalIds: plan.subQuestions.map(q => q.questionId), query: plan.queries[0]!,
        publisherFamilies: ['postgresql-docs'], purpose: 'implementation' }],
    };
    const seen: any[] = [];
    const h = createV2EngineHarness({ evidenceCount: repair === 'fastpath' ? 2 : 0,
      routes: repair === 'fastpath' ? [{ provider: 'gemini', capacityState: 'AVAILABLE' }] : undefined,
      stepHandler: async req => {
      seen.push(req);
      if (repair === 'capacity' && req.input.repairFeedback) return { kind: 'WAIT_CAPACITY',
        retryAtMs: Date.now() + 2_000_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
      if (repair && repair !== 'fastpath' && req.inputSchema === 'research.plan.v2' && !req.input.repairFeedback) {
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
          usage: { inputTokens: 100, outputTokens: 100 }, result: repair === 'diagnostic'
            ? { planValidationFailure: true, planValidation: { version: 1, reason: 'INVALID_SCHEMA',
              issues: [{ path: 'brief.queryPlan[].query', code: 'too_big' }] } }
            : { ...plan, brief: repair === 'language' ? { ...plan.brief, language: 'vi' } : undefined },
        } as any };
      }
      if (req.inputSchema !== 'research.plan.v2') return { kind: 'WAIT_CAPACITY',
        retryAtMs: Date.now() + 30_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false } as any;
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
        usage: { inputTokens: 100, outputTokens: 100 }, result: plan,
      } as any };
    } });
    h.taskRow.usageJournal = createLegacyQualityJournal();
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.taskRow.usageJournal.steps['plan-1'].currentIntent.qualityVersion).toBe(1);
    if (repair === 'capacity') {
      expect(h.taskRow.reason).toBe('PROVIDER_QUOTA_EXHAUSTED');
      expect(seen).toHaveLength(2);
      return;
    }
    expect(seen).toHaveLength(repair && repair !== 'fastpath' ? 3 : 2);
    expect(seen.at(-1).inputSchema).not.toBe('research.synthesize.v1');
    expect(seen[0].input.qualityVersion).toBe(1);
    expect(seen[0].options.maxOutputTokens).toBe(8_000);
    expect(seen[1].input.qualityVersion).toBe(1);
    if (repair === 'diagnostic') {
      expect(seen[1].input.repairFeedback.join(' ')).toContain('brief.queryPlan[].query');
      expect(seen[1].input.repairFeedback.join(' ')).toContain('too_big');
      expect(seen[1].input.repairFeedback.join(' ')).not.toContain('version: invalid_type');
    }
    expect(seen.at(-1).input.brief.goals.map((g: any) => g.goalId)).toEqual(plan.subQuestions.map(q => q.questionId));
    expect(h.taskRow.usageJournal.quality.brief).toEqual(plan.brief);
    expect(h.taskRow.usageJournal.plan.brief).toEqual(plan.brief);
  });

  it('analyzes and reports all eight quality goals with per-goal query lineage across resume', async () => {
    const plan = makePlanV2('GENERAL_RESEARCH', 8);
    const queryPlan = plan.subQuestions.map((question, index) => ({
      queryId: `query-${question.questionId}`,
      goalIds: [question.questionId],
      query: `PostgreSQL 16 requirement ${index + 1}`,
      publisherFamilies: ['postgresql-docs'],
      purpose: 'implementation' as const,
    }));
    plan.queries = queryPlan.map((query) => query.query);
    plan.outputProfile = { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false };
    plan.brief = {
      version: 1,
      objective: 'Review eight implementation requirements',
      audience: 'A small product team',
      language: 'en',
      scope: 'Evidence and implementation direction for each requirement',
      exclusions: [],
      assumptions: [],
      deliverables: [{ deliverableId: 'report', title: 'Research report' }],
      goals: plan.subQuestions.map((question, index) => ({
        goalId: question.questionId,
        question: question.question,
        priority: 'CORE' as const,
        answerCriteria: [`Explain requirement ${index + 1}`],
        evidenceNeeds: ['Official documentation'],
        deliverableIds: ['report'],
      })),
      queryPlan,
    };
    const evidence = makeEvidence(8);
    const assertionIds = plan.brief.goals.map((goal) => `fact-${goal.goalId}`);
    const document = {
      version: 1 as const,
      language: 'en' as const,
      title: 'Eight requirement report',
      summary: 'The report answers each requirement using its linked PostgreSQL documentation excerpt.',
      summaryAssertionIds: assertionIds,
      disposition: 'REPORT' as const,
      sections: plan.brief.goals.map((goal, index) => ({
        sectionId: `section-${goal.goalId}`,
        title: `Requirement ${index + 1}`,
        goalIds: [goal.goalId],
        blocks: [{ kind: 'PARAGRAPH' as const, text: evidence[index]!.excerpt!, assertionIds: [assertionIds[index]!] }],
      })),
      assertions: plan.brief.goals.map((goal, index) => ({
        kind: 'VERIFIED_FACT' as const,
        assertionId: assertionIds[index]!,
        text: evidence[index]!.excerpt!,
        goalIds: [goal.goalId],
        evidenceAnchors: [{ evidenceId: evidence[index]!.evidenceId, locator: evidence[index]!.locator, quote: evidence[index]!.excerpt! }],
        scopeOrVersion: 'PostgreSQL 16.4',
      })),
      goalCoverage: plan.brief.goals.map((goal, index) => ({
        goalId: goal.goalId,
        criteria: [{ criterionId: `${goal.goalId}:criterion-1`, state: 'ANSWERED' as const, assertionIds: [assertionIds[index]!] }],
      })),
      assumptions: [],
      materialLimitations: [],
    };
    const analysisRequests: Array<{ stepId: string; questionIds: string[] }> = [];
    const attemptsByStep = new Map<string, number>();
    let waitForSecondBatch = true;
    const h = createV2EngineHarness({ evidenceCount: 8, routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        if (req.inputSchema === 'research.plan.v2') return {
          kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash',
          view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
            usage: { inputTokens: 100, outputTokens: 100 }, result: plan } as any,
        };
        if (req.inputSchema === 'research.analyze.v2') {
          const input = req.input as Record<string, any>;
          const stepId = String(input.stepId);
          const questionIds = input.questionIds as string[];
          analysisRequests.push({ stepId, questionIds: [...questionIds] });
          attemptsByStep.set(stepId, (attemptsByStep.get(stepId) ?? 0) + 1);
          if (stepId === 'analyze-goals-2-1' && waitForSecondBatch) {
            waitForSecondBatch = false;
            return { kind: 'WAIT_CAPACITY', retryAtMs: Date.now() + 2_000, dimension: 'PROVIDER_CAPACITY', intentConsumed: false };
          }
          const evidenceByQuestion = new Map(plan.subQuestions.map((question, index) => [question.questionId, evidence[index]!]));
          const refs = input.evidenceRefs as ResearchEvidenceV1[];
          const matched = questionIds.flatMap((questionId) => {
            const source = evidenceByQuestion.get(questionId);
            return source && refs.some((item) => item.evidenceId === source.evidenceId) ? [{ questionId, source }] : [];
          });
          const claims = matched.map(({ questionId, source }) => ({
            claimId: `claim-${questionId}`,
            questionId,
            statement: source.excerpt!,
            status: 'SUPPORTED' as const,
            evidenceIds: [source.evidenceId],
            locators: [source.locator],
            scopeOrVersion: '16.4',
            contradictions: [],
            limitations: [],
          }));
          const artifact: ResearchStepArtifactV2 = {
            stepId,
            phase: 'ANALYZE',
            basisHash: input.basisHash,
            questionIds,
            claims,
            goalAssessments: matched.map(({ questionId, source }) => ({
              goalId: questionId,
              criteria: [{ criterionId: `${questionId}:criterion-1`, state: 'ANSWERED' as const,
                evidenceIds: [source.evidenceId], claimIds: [`claim-${questionId}`] }],
              anchors: [{ evidenceId: source.evidenceId, locator: source.locator, scopeOrVersion: '16.4' }],
              contradictions: [],
            })),
            coverage: Object.fromEntries(matched.map(({ questionId }) => [questionId, 'COVERED' as const])),
            limitations: [],
            validatedAt: '2026-11-30T00:00:00.000Z',
            provider: 'deepseek',
            model: 'deepseek-v4-flash',
            effort: 'LOW',
          };
          return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash',
            view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
              usage: { inputTokens: 200, outputTokens: 100 }, result: { artifact } } as any };
        }
        if (req.inputSchema === 'research.review.v1') {
          return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash',
            view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
              usage: { inputTokens: 200, outputTokens: 100 }, result: { review: {
                version: 1,
                action: 'ACCEPT',
                criteria: plan.brief!.goals.map((goal, index) => ({ goalId: goal.goalId,
                  criterionId: `${goal.goalId}:criterion-1`, verdict: 'ANSWERED', assertionIds: [assertionIds[index]!] })),
                unsupportedAssertionIds: [],
                safeAssertionIds: assertionIds,
                issues: [],
                researchGaps: [],
              } } } as any };
        }
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash',
          view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
            usage: { inputTokens: 400, outputTokens: 300 }, result: { document } } as any };
      },
    });
    h.taskRow.usageJournal = createLegacyQualityJournal();

    h.taskRow.deadlineAt = h.lease.deadlineAt = new Date(Date.parse(h.taskRow.usageJournal.asOf) + h.taskRow.usageJournal.quality.bounds.hardDeadlineMs);
    const first = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(first).toMatchObject({ kind: 'WAIT_CAPACITY', stepId: 'analyze-goals-2-1' });
    const completedBeforeResume = Object.values(h.taskRow.usageJournal.artifacts)
      .flatMap((artifact: any) => artifact.claims.map((claim: any) => claim.questionId));
    expect(new Set(completedBeforeResume)).toEqual(new Set(['q1', 'q2', 'q3', 'q4']));

    h.reacquireLease();
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);

    const expectedGoals = plan.brief.goals.map((goal) => goal.goalId);
    const batches = analysisRequests.map((request) => request.questionIds);
    expect(new Set(batches.flat())).toEqual(new Set(expectedGoals));
    expect(batches.every((questionIds) => questionIds.length > 0 && questionIds.length <= 4)).toBe(true);
    const searchedQueries = (h.deps.searchIndex as ReturnType<typeof vi.fn>).mock.calls
      .flatMap(([searchPlan]: [Record<string, any>]) => searchPlan.queries as string[]);
    expect(searchedQueries).toEqual(plan.queries);
    for (const stepId of new Set(analysisRequests.map((request) => request.stepId))) {
      expect(attemptsByStep.get(stepId)).toBe(stepId === 'analyze-goals-2-1' ? 2 : 1);
    }
    for (let index = 0; index < expectedGoals.length; index += 1) {
      const goalId = expectedGoals[index]!;
      const queryId = queryPlan[index]!.queryId;
      const artifacts = Object.values(h.taskRow.usageJournal.artifacts) as ResearchStepArtifactV2[];
      expect(artifacts.some((artifact) => artifact.questionIds.includes(goalId)
        && artifact.claims.some((claim) => claim.questionId === goalId))).toBe(true);
      expect(artifacts.some((artifact) => artifact.questionIds.includes(goalId)
        && artifact.searchedQueryIds?.includes(queryId))).toBe(true);
      expect(h.taskRow.usageJournal.quality.goalCoverage.find((coverage: any) => coverage.goalId === goalId)?.searchedQueryIds)
        .toContain(queryId);
    }
    expect(h.taskRow.status).toBe('COMPLETED');
    expect(h.taskRow.result.reportDocument.assertions.flatMap((assertion: any) => assertion.goalIds))
      .toEqual(expectedGoals);
    expect(h.taskRow.result.reportDocument.sections.flatMap((section: any) => section.goalIds))
      .toEqual(expectedGoals);
  });

  it('keeps internal validation fields out of the fallback report after an unsuccessful repair', async () => {
    const evidence = makeEvidence(2);
    const h = createV2EngineHarness({ stepHandler: async (req) => {
      const plan = { ...makePlanV2('GENERAL_RESEARCH'), outputProfile: {
        includeComparisonMatrix: true, includeArchitectureBlueprint: false, includeSkillLinks: false } };
      const result = req.inputSchema === 'research.plan.v2' ? plan
        : req.inputSchema === 'research.analyze.v2'
          ? makeArtifactV2(req.input.stepId, req.input.basisHash, ['q1', 'q2'], req.input.evidenceRefs, 'deepseek')
          : makeValidResultV1('GENERAL_RESEARCH', evidence, ['q1', 'q2']);
      return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result,
      } as any };
    } });
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.taskRow.status).toBe('PARTIAL');
    expect(h.taskRow.usageJournal.steps['synth-repair'].status).toBe('SETTLED');
    expect(JSON.stringify(h.taskRow.result)).not.toContain('comparisonMatrix');
    expect(h.taskRow.result.summary).not.toMatch(/strict|schema|validation|\bCOMPLETE\b/iu);
  });

  it('persists PARTIAL when a requested comparison still has an UNKNOWN criterion', async () => {
    const evidence = makeEvidence(2);
    const h = createV2EngineHarness({ routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        let result: unknown;
        if (req.inputSchema === 'research.plan.v2') result = makePlanV2('TECH_DECISION');
        else if (req.inputSchema === 'research.analyze.v2') result = makeArtifactV2(req.input.stepId, req.input.basisHash,
          ['q1', 'q2'], req.input.evidenceRefs, 'deepseek');
        else {
          const report = makeValidResultV1('TECH_DECISION', evidence, ['q1', 'q2']);
          report.comparisonMatrix![1]!.criteria[0]!.rating = 'UNKNOWN';
          report.comparisonMatrix![1]!.criteria[0]!.assessment = 'No verified comparison evidence';
          result = report;
        }
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result,
        } as any };
      } });
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.taskRow.status).toBe('PARTIAL');
    expect(h.taskRow.result?.status).toBe('PARTIAL');
    expect(h.taskRow.result?.reportMeta.provenanceMode).toBe('PARTIAL_EVIDENCE');
  });

  it('reads fresh candidates before spending a DECIDE call on a new pinned task', async () => {
    const evidence = makeEvidence(2);
    const seenSchemas: string[] = [];
    const h = createV2EngineHarness({ routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        seenSchemas.push(req.inputSchema);
        const result = req.inputSchema === 'research.plan.v2' ? makePlanV2('GENERAL_RESEARCH')
          : req.inputSchema === 'research.analyze.v2'
            ? makeArtifactV2(req.input.stepId, req.input.basisHash,
              [req.input.stepId === 'analyze-1' ? 'q1' : 'q2'], req.input.evidenceRefs, 'deepseek')
            : makeValidResultV1('GENERAL_RESEARCH', evidence, ['q1', 'q2']);
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result,
        } as any };
      } });
    h.taskRow.usageJournal.providerPin = 'deepseek';
    let reads = 0;
    h.deps.collectExternal = async () => ({ evidence: [evidence[reads++]!], failedUrls: [], sourceGets: 1 });
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.taskRow.status).toBe('COMPLETED');
    expect(reads).toBe(2);
    expect(seenSchemas).not.toContain('research.next-action.v1');
  });
  it('returns explicitly unverified advice when approved sources cannot substantiate a valid request', async () => {
    const h = createV2EngineHarness({ evidenceCount: 0, routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => ({ kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 },
        result: req.inputSchema === 'research.plan.v2' ? makePlanV2('GENERAL_RESEARCH') : {
          version: 1, status: 'INSUFFICIENT_EVIDENCE', summary: 'Start by clarifying durability requirements; this is unverified model advice.',
          findings: [], sources: [], limitations: ['No verified source could be retrieved.'], conflicts: [], asOf: new Date().toISOString(),
        },
      } as any }) });
    h.taskRow.usageJournal.providerPin = 'deepseek';
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(h.taskRow.result.summary).toContain('durability requirements');
    expect(h.taskRow.result.reportMeta.provenanceMode).toBe('MODEL_ONLY_ADVISORY');
    expect(h.taskRow.status).toBe('PARTIAL');
    expect(h.taskRow.result.sources).toEqual([]);
  });
  it('tries an unread approved candidate after the first source fails, before model-only advice', async () => {
    const evidence = makeEvidence(2);
    const h = createV2EngineHarness({ routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => ({ kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
        requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 },
        result: req.inputSchema === 'research.plan.v2' ? makePlanV2('GENERAL_RESEARCH', 1)
          : req.inputSchema === 'research.analyze.v2' ? makeArtifactV2(req.input.stepId, req.input.basisHash, ['q1'], req.input.evidenceRefs, 'deepseek')
            : makeValidResultV1('GENERAL_RESEARCH', [evidence[1]!], ['q1']),
      } as any }) });
    h.taskRow.usageJournal.providerPin = 'deepseek';
    let reads = 0;
    h.deps.collectExternal = async (_candidates, policy) => {
      if (reads++ === 0) return { evidence: [], failedUrls: [evidence[0]!.normalizedUrl!], sourceGets: 1 };
      expect(policy.excludeUrls?.has(evidence[0]!.normalizedUrl!)).toBe(true);
      return { evidence: [evidence[1]!], failedUrls: [], sourceGets: 1 };
    };
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(reads).toBe(2);
    expect(h.taskRow.status).toBe('COMPLETED');
    expect(h.taskRow.result.reportMeta.provenanceMode).toBe('EVIDENCE_BACKED');
  });
  it('rejects citations that only share the technology name and validates versions on partial reports', () => {
    const evidence = makeEvidence(1);
    const result = makeValidResultV1('GENERAL_RESEARCH', evidence, ['q1']);
    result.status = 'PARTIAL';
    result.findings[0]!.claim = 'PostgreSQL supports magical teleportation';
    expect(validateResearchResult(result, evidence, { allowedQuestionIds: ['q1'], strictV2: true }).valid).toBe(false);
    result.findings[0]!.claim = 'PostgreSQL transactional ACID guarantees';
    expect(validateResearchResult(result, evidence, { allowedQuestionIds: ['q1'], versionConstraint: 'PostgreSQL 17', strictV2: true }).valid).toBe(false);
  });
  it('validates comparison predicates and blueprint versions on partial reports', () => {
    const evidence = makeEvidence(1);
    const comparison = makeValidResultV1('TECH_DECISION', evidence, ['q1']);
    comparison.status = 'PARTIAL';
    comparison.comparisonMatrix![0]!.criteria[0]!.assessment = 'PostgreSQL enables magical teleportation';
    expect(validateResearchResult(comparison, evidence, { allowedQuestionIds: ['q1'], strictV2: true }).valid).toBe(false);
    const blueprint = makeValidResultV1('APP_BLUEPRINT', evidence, ['q1']);
    blueprint.status = 'PARTIAL';
    blueprint.blueprint!.stackRecommendations[0]!.recommendedVersionOrTier = '17';
    expect(validateResearchResult(blueprint, evidence, { allowedQuestionIds: ['q1'], strictV2: true,
      versionConstraint: 'PostgreSQL 17' }).valid).toBe(false);
  });
  it('requires the requested comparison section before marking a mixed report COMPLETE', () => {
    const evidence = makeEvidence(2);
    const report = makeValidResultV1('GENERAL_RESEARCH', evidence, ['q1', 'q2']);
    expect(validateResearchResult(report, evidence, { allowedQuestionIds: ['q1', 'q2'], strictV2: true,
      outputProfile: { includeComparisonMatrix: true, includeArchitectureBlueprint: false, includeSkillLinks: false },
    }).valid).toBe(false);
  });
  it('charges attempted index reads and respects reads already debited before resume', async () => {
    const h = createV2EngineHarness({ evidenceCount: 0, stepHandler: async (req) => ({
      kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: { requestId: req.requestId,
        purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result: makePlanV2('TECH_DECISION') } as any,
    }) });
    h.taskRow.usageJournal.readDebits.push({ stepOrdinal: 0, actionFingerprint: 'interrupted', indexGetsUsed: 6,
      sourceGetsUsed: 12, catalogCallsUsed: 0, recordedAt: new Date().toISOString() });
    let suppliedIndexBudget = -1;
    let suppliedSourceBudget = -1;
    h.deps.searchIndex = async (_plan, policy) => {
      suppliedIndexBudget = policy.maxIndexGets;
      (policy as any).onIndexGet?.();
      (policy as any).onIndexGet?.();
      return [];
    };
    h.deps.collectExternal = async (_candidates, policy) => {
      suppliedSourceBudget = policy.maxSourceGets!;
      return { evidence: [], failedUrls: [], sourceGets: 2 };
    };
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(suppliedIndexBudget).toBe(2);
    expect(suppliedSourceBudget).toBe(2);
    const debits = h.taskRow.usageJournal.readDebits;
    expect(debits.reduce((n: number, d: any) => n + d.indexGetsUsed, 0)).toBe(8);
    expect(debits.reduce((n: number, d: any) => n + d.sourceGetsUsed, 0)).toBe(14);
  });
  it('retains verbatim evidence after adaptation and passes verified coverage to synthesis', async () => {
    const plan = makePlanV2('TECH_DECISION');
    let synthesis: any;
    const h = createV2EngineHarness({ routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        let result: unknown = plan;
        if (req.inputSchema === 'research.analyze.v2') {
          result = makeArtifactV2(req.input.stepId, req.input.basisHash, req.input.questionIds, req.input.evidenceRefs, 'deepseek');
        } else if (req.inputSchema === 'research.synthesize.v2') {
          synthesis = req.input;
          result = makeValidResultV1('TECH_DECISION', makeEvidence(2), ['q1', 'q2']);
        }
        return { kind: 'SETTLED', provider: 'deepseek', model: 'deepseek-v4-flash', view: {
          requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 100, outputTokens: 100 }, result,
        } as any };
      } });
    h.taskRow.usageJournal.adaptationUsed = true;
    h.taskRow.usageJournal.providerPin = 'deepseek';
    await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(synthesis.selectedExcerpts).toHaveLength(2);
    expect(synthesis.selectedExcerpts[0].excerpt).toContain('transactional ACID');
    expect(synthesis.observation.supportedQuestionIds).toEqual(['q1']);
    expect(synthesis.observation.missingQuestionIds).toEqual(['q2']);
    expect(h.capabilityService.submitResearchV2Step.mock.calls.every((call: any[]) => call[5]?.providerPin === 'deepseek')).toBe(true);
  });
  it('rejects placeholder prose in cited research output', () => {
    const evidence = makeEvidence(2);
    const result = makeValidResultV1('GENERAL_RESEARCH', evidence, ['q1', 'q2']);
    expect(validateResearchResult(result, evidence, { allowedQuestionIds: ['q1', 'q2'], strictV2: true }).valid).toBe(true);
    const placeholderReport = {
      ...result,
      status: 'PARTIAL',
      findings: [{ ...result.findings[0], claim: '...' }, ...result.findings.slice(1)],
      limitations: ['…'],
    };
    expect(validateResearchResult(placeholderReport, evidence, {
      allowedQuestionIds: ['q1', 'q2'], strictV2: true,
    })).toMatchObject({ valid: false, errors: expect.arrayContaining([expect.stringMatching(/placeholder/iu)]) });
    const artifact = makeArtifactV2('analyze-1', 'a'.repeat(64), ['q1', 'q2'], evidence, 'deepseek');
    artifact.claims[0]!.statement = '...';
    expect(validateResearchStepArtifactV2(artifact, new Set(evidence.map((source) => source.evidenceId)),
      new Set(['q1', 'q2']))).toMatchObject({ valid: false, errors: expect.arrayContaining([expect.stringMatching(/placeholder/iu)]) });
  });

  it('keeps a source reading window after index discovery times out', async () => {
    const mode = 'TECH_DECISION';
    const plan = makePlanV2(mode, 2);
    const evidence = makeEvidence(2);
    const h = createV2EngineHarness({
      mode,
      evidenceCount: 2,
      stepHandler: async (req) => ({
        kind: 'SETTLED',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED',
          result: req.inputSchema === 'research.plan.v2' ? plan : req.inputSchema === 'research.analyze.v2' ? { artifact: makeArtifactV2(req.input.stepId, req.input.basisHash, req.input.questionIds, req.input.evidenceRefs, 'deepseek') } : makeValidResultV1(mode, evidence, ['q1', 'q2']) } as any,
      }),
    });
    const discoveryBudget = new AbortController();
    const timeout = AbortSignal.timeout;
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) =>
      ms === 6_000 ? discoveryBudget.signal : timeout(ms));
    try {
      const candidates = await h.deps.searchIndex!({ ...plan, version: 1 },
        { policyVersion: PUBLISHER_INDEX_POLICY_VERSION, maxIndexGets: 1 }, new AbortController().signal);
      let discoveryAborted: boolean | undefined;
      let readingAborted: boolean | undefined;
      h.deps.searchIndex = vi.fn(async (_plan, _policy, signal) => {
        discoveryBudget.abort();
        discoveryAborted = signal.aborted;
        return candidates;
      });
      const collectExternal = h.deps.collectExternal!;
      h.deps.collectExternal = vi.fn(async (sources, policy, signal) => {
        readingAborted = signal.aborted;
        return collectExternal(sources, policy, signal);
      });

      expect(await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps)).toBe('COMPLETED');
      expect(discoveryAborted).toBe(true);
      expect(readingAborted).toBe(false);
      expect(h.taskRow.status).toBe('COMPLETED');
      expect(h.taskRow.result?.sources).toHaveLength(2);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it('H1/H2: completes TECH_DECISION and APP_BLUEPRINT fast-path on Gemini with COMPLETED & COMPLETE', async () => {
    for (const mode of ['TECH_DECISION', 'APP_BLUEPRINT'] as const) {
      const plan = makePlanV2(mode, 2);
      const evidence = makeEvidence(2);
      const expectedResult = makeValidResultV1(mode, evidence, ['q1', 'q2']);
      const h = createV2EngineHarness({
        mode,
        evidenceCount: 2,
        stepHandler: async (req) => ({
          kind: 'SETTLED',
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: { inputTokens: 900, outputTokens: 350, cachedTokens: 300, reasoningTokens: 80 },
            result: req.inputSchema === 'research.plan.v2' ? plan : req.inputSchema === 'research.analyze.v2' ? { artifact: makeArtifactV2(req.input.stepId, req.input.basisHash, req.input.questionIds, req.input.evidenceRefs, 'deepseek') } : expectedResult,
          } as any,
          tokenDetails: { cachedTokens: 300, reasoningTokens: 80 },
        }),
      });

      const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
      expect(disposition).toBe('COMPLETED');
      expect(h.taskRow.status).toBe('COMPLETED');
      expect(h.taskRow.result?.status).toBe('COMPLETE');
      expect(h.taskRow.usageJournal.metrics.cachedTokens).toBe(900);
      expect(h.taskRow.usageJournal.metrics.reasoningTokens).toBe(240);
      expect(h.getCallCount()).toBe(3); // iterative V2: PLAN + ANALYZE + SYNTH

      const view = toResearchView(h.taskRow as any);
      expect(view.executionState).toBe('TERMINAL');
      expect(view.progress?.verifiedSources).toBe(2);
    }
  });

  it('G1/G2: splits 8-evidence Groq workload into chunked ANALYZE + SYNTH V2 and parks WAIT_CAPACITY without incrementing executionAttempts', async () => {
    const mode: ResearchModeV1 = 'TECH_DECISION';
    const plan = makePlanV2(mode, 2);
    const evidence = makeEvidence(8);
    const finalResult = makeValidResultV1(mode, evidence, ['q1', 'q2']);
    let triggerWaitOnce = true;
    let triggerSynthCompactOnce = true;

    const h = createV2EngineHarness({
      mode,
      evidenceCount: 8,
      routes: [{ provider: 'groq', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        if (req.inputSchema === 'research.plan.v2') {
          return {
            kind: 'SETTLED',
            provider: 'groq',
            model: 'openai/gpt-oss-120b',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 600, outputTokens: 250, cachedTokens: 120, reasoningTokens: 50 },
              result: plan,
            } as any,
            tokenDetails: { cachedTokens: 120, reasoningTokens: 50 },
          };
        }
        if (req.inputSchema === 'research.analyze.v2') {
          if (triggerWaitOnce && req.input.stepId === 'analyze-2') {
            triggerWaitOnce = false;
            return {
              kind: 'WAIT_CAPACITY',
              retryAtMs: Date.now() + 62_000,
              dimension: 'GROQ_TPM',
              intentConsumed: false,
            };
          }
          const chunkEv = req.input.evidenceRefs as ResearchEvidenceV1[];
          return {
            kind: 'SETTLED',
            provider: 'groq',
            model: 'openai/gpt-oss-120b',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 1_200, outputTokens: 320, cachedTokens: 512, reasoningTokens: 90 },
              result: {
                artifact: makeArtifactV2(req.input.stepId, req.input.basisHash, req.input.questionIds, chunkEv, 'groq'),
              },
            } as any,
            tokenDetails: { cachedTokens: 512, reasoningTokens: 90 },
          };
        }
        // First synth-v2 (with selectedExcerpts > 0) simulates HTTP 413 TPM_REQUEST_TOO_LARGE -> runner splits/compacts automatically!
        if (req.inputSchema === 'research.synthesize.v2' && triggerSynthCompactOnce) {
          triggerSynthCompactOnce = false;
          return { kind: 'REQUEST_TOO_LARGE', maxFitTokens: 8_000, reason: 'TPM_REQUEST_TOO_LARGE' };
        }
        return {
          kind: 'SETTLED',
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: { inputTokens: 2_100, outputTokens: 900, cachedTokens: 800, reasoningTokens: 140 },
            result: finalResult,
          } as any,
          tokenDetails: { cachedTokens: 800, reasoningTokens: 140 },
        };
      },
    });

    // Run 1: executes PLAN + ANALYZE-1, hits WAIT_CAPACITY on ANALYZE-2
    const disp1 = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(typeof disp1).toBe('object');
    if (typeof disp1 === 'object') {
      expect(disp1.kind).toBe('WAIT_CAPACITY');
      const parked = await parkResearchRunForCapacity(h.prisma, {
        job: h.makeJob(),
        lease: h.lease,
        retryAt: disp1.retryAt,
        reason: `WAIT_CAPACITY:${disp1.dimension}`,
        usageJournal: disp1.usageJournal,
      });
      expect(parked).toBe(true);
      expect(h.outboxRow.deliveryState).toBe('RETRY_WAIT');
      expect(h.outboxRow.executionAttempts).toBe(0); // Never incremented on planned wait!
      expect(h.outboxRow.deliveryRevision).toBe(2);

      const waitingView = toResearchView(h.taskRow as any);
      expect(waitingView.executionState).toBe('WAIT_CAPACITY');
      expect(waitingView.nextCheckAt).toBe(disp1.retryAt.toISOString());
    }

    // Run 2 (resume after cooldown window): skips settled PLAN & ANALYZE-1, completes remaining ANALYZE + compact SYNTH_V2!
    h.reacquireLease();
    const callsBeforeResume = h.getCallCount();
    const disp2 = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(disp2).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('COMPLETED');
    expect(h.taskRow.result?.status).toBe('COMPLETE');
    expect(h.taskRow.usageJournal.metrics.waitCount).toBe(1);
    expect(h.taskRow.usageJournal.metrics.cachedTokens).toBeGreaterThan(1_000);
    // PLAN + ANALYZE-1 were NOT re-run after resume!
    expect(h.getCallCount() - callsBeforeResume).toBe(5); // 3 remaining analyze (chunkSize=2 for 8 items) + synth-v2(413) + synth-v2-compact
  });

  it('M1: switches cleanly Gemini -> Groq -> Gemini in same task and halts with UNCERTAIN on BLOCKED_UNKNOWN', async () => {
    const mode: ResearchModeV1 = 'TECH_DECISION';
    const plan = makePlanV2(mode, 2);
    const evidence = makeEvidence(4); // 4 evidence -> chunked analyze + synth
    const finalResult = makeValidResultV1(mode, evidence, ['q1', 'q2']);

    const h = createV2EngineHarness({
      mode,
      evidenceCount: 4,
      stepHandler: async (req) => {
        if (req.inputSchema === 'research.plan.v2') {
          return {
            kind: 'SETTLED',
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 500, outputTokens: 200 }, result: plan } as any,
          };
        }
        if (req.inputSchema === 'research.analyze.v2') {
          return {
            kind: 'SETTLED',
            provider: 'groq',
            model: 'openai/gpt-oss-120b',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 700, outputTokens: 250 },
              result: { artifact: makeArtifactV2(req.input.stepId, req.input.basisHash, req.input.questionIds, req.input.evidenceRefs, 'groq') },
            } as any,
          };
        }
        return {
          kind: 'SETTLED',
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          view: { requestId: req.requestId, purpose: 'research-text', status: 'SETTLED', usage: { inputTokens: 1_100, outputTokens: 600 }, result: finalResult } as any,
        };
      },
    });

    const disp = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
    expect(disp).toBe('COMPLETED');
    expect(h.taskRow.usageJournal.metrics.providerSwitches).toBeGreaterThanOrEqual(2); // Gemini -> Groq -> Gemini!

    // Separate test: BLOCKED_UNKNOWN -> UNCERTAIN without replay/provider switch
    const hUnknown = createV2EngineHarness({
      mode,
      evidenceCount: 2,
      stepHandler: async (req) => ({
        kind: 'BLOCKED_UNKNOWN',
        requestId: req.requestId,
        reason: 'PROVIDER_OUTCOME_UNCERTAIN',
      }),
    });
    const unknownDisp = await hUnknown.runner.runClaimed(hUnknown.lease, new AbortController().signal, hUnknown.deps);
    expect(unknownDisp).toBe('UNCERTAIN');
    expect(hUnknown.getCallCount()).toBe(1);
    expect(hUnknown.taskRow.usageJournal.steps['plan-1']?.status).toBe('BLOCKED_UNKNOWN');
    const expiredUnknown = toResearchView({ ...hUnknown.taskRow, status: 'EXPIRED', reason: 'EXPIRED',
      deadlineAt: new Date(Date.now() - 1) });
    expect(expiredUnknown.status).toBe('EXPIRED');
    expect(expiredUnknown.executionState).toBe('RECOVERING');
  });

  it('T1: handles lost-ACK replay, concurrent cancellation over WAIT_CAPACITY, and duplicate delivery rejection', async () => {
    // 1) Concurrent cancellation wins over parkResearchRunForCapacity & stale deliveryRevision ignored
    const hCancel = createV2EngineHarness({
      evidenceCount: 2,
      stepHandler: async () => ({
        kind: 'WAIT_CAPACITY',
        retryAtMs: Date.now() + 45_000,
        dimension: 'GEMINI_RPM',
        intentConsumed: true,
      }),
    });
    const waitDisp = await hCancel.runner.runClaimed(hCancel.lease, new AbortController().signal, hCancel.deps);
    expect(typeof waitDisp).toBe('object');

    // Simulate concurrent user cancellation
    hCancel.taskRow.status = 'CANCELLED';
    if (typeof waitDisp === 'object') {
      const parkedAfterCancel = await parkResearchRunForCapacity(hCancel.prisma, {
        job: hCancel.makeJob(),
        lease: hCancel.lease,
        retryAt: waitDisp.retryAt,
        reason: 'WAIT_CAPACITY:GEMINI_RPM',
        usageJournal: waitDisp.usageJournal,
      });
      expect(parkedAfterCancel).toBe(false);
      expect(hCancel.outboxRow.deliveryState).toBe('CLAIMED'); // Not moved to RETRY_WAIT over cancelled task

      // Restore active task, test stale duplicate deliveryRevision rejection
      hCancel.taskRow.status = 'PLANNING';
      const staleJob = { ...hCancel.makeJob(), deliveryRevision: hCancel.outboxRow.deliveryRevision + 99 };
      const parkedStale = await parkResearchRunForCapacity(hCancel.prisma, {
        job: staleJob,
        lease: hCancel.lease,
        retryAt: waitDisp.retryAt,
        reason: 'WAIT_CAPACITY:GEMINI_RPM',
        usageJournal: waitDisp.usageJournal,
      });
      expect(parkedStale).toBe(false);
    }

    // 2) Lost-ACK hydration reuses recorded requestId cleanly without allocating a new step requestId
    const plan = makePlanV2('GENERAL_RESEARCH', 1);
    const seenRequestIds: string[] = [];
    const hAck = createV2EngineHarness({
      mode: 'GENERAL_RESEARCH',
      evidenceCount: 1,
      stepHandler: async (req) => {
        seenRequestIds.push(req.requestId);
        if (seenRequestIds.length === 1) {
          throw new Error('SIMULATED_PROCESS_CRASH_AFTER_PROVIDER_SETTLE');
        }
        return {
          kind: 'SETTLED',
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: { inputTokens: 300, outputTokens: 150 },
            result: req.inputSchema === 'research.plan.v2'
              ? plan
              : makeValidResultV1('GENERAL_RESEARCH', makeEvidence(1), ['q1']),
          } as any,
        };
      },
    });
    await expect(hAck.runner.runClaimed(hAck.lease, new AbortController().signal, hAck.deps)).rejects.toThrow(
      'SIMULATED_PROCESS_CRASH_AFTER_PROVIDER_SETTLE',
    );
    const crashedPlanReqId = hAck.taskRow.usageJournal.steps['plan-1']?.currentIntent?.requestId;
    expect(crashedPlanReqId).toBeTruthy();

    hAck.reacquireLease();
    const resAck = await hAck.runner.runClaimed(hAck.lease, new AbortController().signal, hAck.deps);
    expect(resAck).toBe('COMPLETED');
    // Second call for plan-1 reused exact crashedPlanReqId!
    expect(seenRequestIds[1]).toBe(crashedPlanReqId);
  });

  it('Q1: strictV2 blocks uncited COMPLETE, stays honest on 0 evidence, renders matching PDF, and preserves long handoff sources', async () => {
    const evidence = makeEvidence(2);
    const uncitedComplete = {
      ...makeValidResultV1('TECH_DECISION', evidence, ['q1', 'q2']),
      findings: [
        { findingId: 'f1', questionId: 'q1', claim: 'Uncited assertion', status: 'SUPPORTED' as const, evidenceIds: [], scopeOrVersion: '16.4' },
        { findingId: 'f2', questionId: 'q2', claim: 'PostgreSQL 16.4 verified', status: 'SUPPORTED' as const, evidenceIds: ['ev-v2-1'], scopeOrVersion: '16.4' },
      ],
    };

    // V1 allows demotion, V2 strict blocks COMPLETE!
    const v1Check = validateResearchResult(uncitedComplete, evidence, {
      allowedQuestionIds: ['q1', 'q2'],
      researchMode: 'TECH_DECISION',
      strictV2: false,
    });
    expect(v1Check.valid, JSON.stringify(v1Check.errors)).toBe(true);
    const strictCheck = validateResearchResult(uncitedComplete, evidence, {
      allowedQuestionIds: ['q1', 'q2'],
      requiredQuestionIds: ['q1', 'q2'],
      researchMode: 'TECH_DECISION',
      strictV2: true,
    });
    expect(strictCheck.valid).toBe(false);
    expect(strictCheck.errors.some((e) => e.includes('strictV2'))).toBe(true);

    // Zero-evidence run commits honest PARTIAL / INSUFFICIENT_EVIDENCE with 0 fabricated citations
    const hEmpty = createV2EngineHarness({
      mode: 'GENERAL_RESEARCH',
      evidenceCount: 0,
      stepHandler: async (req) => ({
        kind: 'SETTLED',
        provider: 'groq',
        model: 'openai/gpt-oss-120b',
        view: {
          requestId: req.requestId,
          purpose: 'research-text',
          status: 'SETTLED',
          usage: { inputTokens: 300, outputTokens: 120 },
          result: makePlanV2('GENERAL_RESEARCH', 1),
        } as any,
      }),
    });
    const emptyDisp = await hEmpty.runner.runClaimed(hEmpty.lease, new AbortController().signal, {
      searchIndex: vi.fn(async () => []),
      collectExternal: vi.fn(async () => ({ evidence: [], failedUrls: [], sourceGets: 0 })),
      collectCatalog: vi.fn(async () => []),
    });
    expect(emptyDisp).toBe('COMPLETED');
    expect(hEmpty.taskRow.status).toBe('PARTIAL');
    expect(hEmpty.taskRow.result?.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(hEmpty.taskRow.result?.sources).toEqual([]);

    // Step artifact validator catches fabricated evidenceIds
    const badArt = makeArtifactV2('analyze-1', 'a'.repeat(64), ['q1'], evidence, 'groq');
    badArt.claims[0]!.evidenceIds = ['ev-fabricated'];
    expect(validateResearchStepArtifactV2(badArt, new Set(['ev-v2-1']), new Set(['q1'])).valid).toBe(false);

    // PDF rendering parity
    const pdfService = new ResearchPdfRendererService();
    const validResult = makeValidResultV1('TECH_DECISION', evidence, ['q1', 'q2']);
    const rendered = await pdfService.renderReportPdf({
      id: randomUUID(),
      goal: 'Evaluate PostgreSQL 16 indexing',
      language: 'en',
      acceptedAt: '2026-11-26T00:00:00.000Z',
      updatedAt: '2026-11-26T00:01:00.000Z',
      inputSnapshot: { researchMode: 'TECH_DECISION' },
      result: validResult,
    });
    expect(rendered.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(rendered.buffer.byteLength).toBeGreaterThan(1_000);

    // Handoff formatReplySummary preserves Verified Sources even when body > 4,000 chars!
    const longResult: ResearchResultV1 = {
      ...validResult,
      summary: 'Detailed architecture analysis point. '.repeat(250),
    };
    const replySummary = formatReplySummary(longResult, 'en');
    expect(replySummary.length).toBeLessThanOrEqual(4_000);
    expect(replySummary).toContain('**Verified Sources:**');
    expect(replySummary).toContain('PostgreSQL Reference Section 1');
  });

  it('unwraps { plan } and { result } provider envelopes, hydrates sources from full evidence, and bounds 8-evidence Groq calls <= 6', async () => {
    const mode: ResearchModeV1 = 'TECH_DECISION';
    const plan = makePlanV2(mode, 2);
    const evidence = makeEvidence(8);
    const modelResultWithoutSources = {
      ...makeValidResultV1(mode, evidence, ['q1', 'q2']),
      sources: [],
    };
    const seenSchemas: string[] = [];
    const seenPins: Array<string | undefined> = [];

    const h = createV2EngineHarness({
      mode,
      evidenceCount: 8,
      routes: [{ provider: 'groq', capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        seenSchemas.push(req.inputSchema);
        if (req.inputSchema === 'research.plan.v2') {
          return {
            kind: 'SETTLED',
            provider: 'groq',
            model: 'openai/gpt-oss-120b',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 500, outputTokens: 200 },
              result: { plan, model: 'openai/gpt-oss-120b', providerCalls: 1 },
            } as any,
          };
        }
        if (req.inputSchema === 'research.analyze.v2') {
          const stepId = String((req.input as Record<string, unknown>).stepId ?? 'analyze-1');
          const basisHash = String((req.input as Record<string, unknown>).basisHash ?? '0'.repeat(64));
          const evRefs = ((req.input as Record<string, unknown>).evidenceRefs as ResearchEvidenceV1[]) ?? [];
          return {
            kind: 'SETTLED',
            provider: 'groq',
            model: 'openai/gpt-oss-120b',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 900, outputTokens: 250 },
              result: {
                artifact: makeArtifactV2(stepId, basisHash, ['q1', 'q2'], evRefs, 'groq'),
                model: 'openai/gpt-oss-120b',
                providerCalls: 1,
              },
            } as any,
          };
        }
        return {
          kind: 'SETTLED',
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: { inputTokens: 1200, outputTokens: 500 },
            result: { result: modelResultWithoutSources, model: 'openai/gpt-oss-120b', providerCalls: 1 },
          } as any,
        };
      },
    });

    const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, {
      ...h.deps,
      resolveProviderPin: () => 'groq',
    });
    expect(disposition).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('COMPLETED');
    expect(h.taskRow.result?.status).toBe('COMPLETE');
    expect(h.taskRow.result?.sources.length).toBeGreaterThan(0);
    // 1 PLAN + 4 ANALYZE (2 evidence/chunk for 8 items) + 1 SYNTH = 6 <= maxGenerateCalls (6)
    expect(h.getCallCount()).toBeLessThanOrEqual(RESEARCH_GRAPH_V2_BOUNDS.maxGenerateCalls);
    expect(seenSchemas).toContain('research.synthesize.v2');
    const mockCalls = (h.capabilityService.submitResearchV2Step as ReturnType<typeof vi.fn>).mock.calls;
    expect(mockCalls.length).toBe(6);
    expect(mockCalls.every((args: any[]) => args[5]?.providerPin === 'groq')).toBe(true);
    void seenPins;
  });

  it.each(['vibi', 'deepseek'] as const)('%s gap-driven discovery: detects uncovered subQuestion after ANALYZE, runs DECIDE READ_ACTION with excludeUrls, analyzes new evidence, and commits COMPLETE', async (provider) => {
    const mode: ResearchModeV1 = 'TECH_DECISION';
    const plan = makePlanV2(mode, 2); // q1 and q2
    const allEvidence = makeEvidence(2);
    const ev1 = allEvidence[0]!;
    const ev2 = allEvidence[1]!;
    const finalResult = makeValidResultV1(mode, allEvidence, ['q1', 'q2']);
    const seenSchemas: string[] = [];
    const seenSearchExcludes: string[][] = [];
    let searchRound = 0;

    const h = createV2EngineHarness({
      mode,
      evidenceCount: 2,
      routes: [{ provider, capacityState: 'AVAILABLE' }],
      stepHandler: async (req) => {
        seenSchemas.push(req.inputSchema);
        if (req.inputSchema === 'research.plan.v2') {
          return {
            kind: 'SETTLED',
            provider,
            model: 'deepseek-v4-flash',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 700, outputTokens: 300 },
              result: { plan },
            } as any,
          };
        }
        if (req.inputSchema === 'research.analyze.v2') {
          const stepId = String((req.input as Record<string, unknown>).stepId ?? 'analyze-1');
          const basisHash = String((req.input as Record<string, unknown>).basisHash ?? '0'.repeat(64));
          const evRefs = (req.input as Record<string, unknown>).evidenceRefs as ResearchEvidenceV1[];
          const coveringQ2 = stepId.startsWith('analyze-r1');
          const targetQ = coveringQ2 ? 'q2' : 'q1';
          const ev = evRefs[0]!;
          const artifact: ResearchStepArtifactV2 = {
            stepId,
            phase: 'ANALYZE',
            basisHash,
            questionIds: [targetQ],
            claims: [
              {
                claimId: `${stepId}-c1`,
                questionId: targetQ,
                statement: `PostgreSQL transactional ACID guarantees for ${targetQ}.`,
                status: 'SUPPORTED',
                evidenceIds: [ev.evidenceId],
                locators: [ev.locator],
                scopeOrVersion: '16.4',
                contradictions: [],
                limitations: [],
              },
            ],
            coverage: coveringQ2 ? { q2: 'COVERED' } : { q1: 'COVERED', q2: 'INSUFFICIENT' },
            limitations: [],
            validatedAt: '2026-11-26T00:00:00.000Z',
            provider,
            model: 'deepseek-v4-flash',
            effort: 'LOW',
          };
          return {
            kind: 'SETTLED',
            provider,
            model: 'deepseek-v4-flash',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 900, outputTokens: 320 },
              result: { artifact },
            } as any,
          };
        }
        if (req.inputSchema === 'research.next-action.v1') {
          const obs = (req.input as Record<string, any>).observation;
          expect(obs.missingQuestionIds).toEqual(['q2']);
          return {
            kind: 'SETTLED',
            provider,
            model: 'deepseek-v4-flash',
            view: {
              requestId: req.requestId,
              purpose: 'research-text',
              status: 'SETTLED',
              usage: { inputTokens: 600, outputTokens: 180 },
              result: {
                decision: {
                  kind: 'READ_ACTION',
                  action: {
                    kind: 'SEARCH_INDEX',
                    query: 'PostgreSQL 16 replication failover q2',
                    publisherFamilies: ['postgresql-docs'],
                    questionIds: ['q2'],
                  },
                  rationale: 'Gather replication evidence to answer q2.',
                },
              },
            } as any,
          };
        }
        // SYNTH V2 receives both round-1 and round-2 evidence + artifacts
        const excerpts = ((req.input as Record<string, any>).selectedExcerpts ?? []) as ResearchEvidenceV1[];
        const artifacts = ((req.input as Record<string, any>).artifacts ?? []) as ResearchStepArtifactV2[];
        expect(excerpts.map((e) => e.evidenceId).sort()).toEqual(['ev-v2-1', 'ev-v2-2']);
        expect(artifacts.map((a) => a.stepId)).toEqual(['analyze-1', 'analyze-r1-1']);
        return {
          kind: 'SETTLED',
          provider,
          model: 'deepseek-v4-flash',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: { inputTokens: 1400, outputTokens: 700 },
            result: finalResult,
          } as any,
        };
      },
    });

    const gapDeps: ResearchRunnerDeps = {
      searchIndex: vi.fn(async (_plan, opts) => {
        searchRound += 1;
        seenSearchExcludes.push([...(opts.excludeUrls ?? [])]);
        const target = searchRound === 1 ? ev1 : ev2;
        if (opts.excludeUrls?.has(target.normalizedUrl!)) return [];
        return [
          {
            evidenceId: target.evidenceId,
            sourceKind: 'EXTERNAL',
            publisherKey: target.publisherKey,
            normalizedUrl: target.normalizedUrl!,
            title: target.title,
            rightsRef: target.rightsRef,
            score: 95,
          },
        ];
      }),
      collectExternal: vi.fn(async (candidates, opts) => {
        const filtered = candidates
          .filter((c) => !opts.excludeUrls?.has(c.normalizedUrl))
          .map((c) => allEvidence.find((ev) => ev.normalizedUrl === c.normalizedUrl)!)
          .filter(Boolean);
        return {
          evidence: filtered,
          failedUrls: [],
          sourceGets: filtered.length,
        };
      }),
      collectCatalog: vi.fn(async () => []),
    };

    const disp = await h.runner.runClaimed(h.lease, new AbortController().signal, gapDeps);
    expect(disp).toBe('COMPLETED');
    expect(h.taskRow.status).toBe('COMPLETED');
    expect(h.taskRow.result?.status).toBe('COMPLETE');
    expect(h.taskRow.result?.findings.map((f: any) => f.questionId)).toEqual(['q1', 'q2']);
    expect(h.taskRow.usageJournal.discoveryRound).toBe(1);
    expect(seenSchemas).toEqual([
      'research.plan.v2',
      'research.analyze.v2',
      'research.next-action.v1',
      'research.analyze.v2',
      'research.synthesize.v2',
    ]);
    const analyzeCalls = (h.capabilityService.submitResearchV2Step as ReturnType<typeof vi.fn>).mock.calls.filter(args => args[1].inputSchema === 'research.analyze.v2');
    expect(analyzeCalls[0][1].options.maxOutputTokens).toBe(RESEARCH_GRAPH_V2_BOUNDS.analyzeOutputTokens);
    expect(seenSearchExcludes[0]).toEqual([]);
    expect(seenSearchExcludes[1]).toContain(ev1.normalizedUrl!);
  });
});
