import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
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
  toResearchView,
  type ResearchLease,
} from '../../src/learning-research/research-task.service.js';
import { parkResearchRunForCapacity } from '../../src/learning-research/research-recovery.js';
import { PUBLISHER_INDEX_POLICY_VERSION } from '../../src/learning-research/publisher-manifest.js';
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

describe('WP3 Deep Research V2 Engine (H1/H2, G1/G2, M1, T1, Q1)', () => {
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
          result: req.inputSchema === 'research.plan.v2' ? plan : makeValidResultV1(mode, evidence, ['q1', 'q2']) } as any,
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
            result: req.inputSchema === 'research.plan.v2' ? plan : expectedResult,
          } as any,
          tokenDetails: { cachedTokens: 300, reasoningTokens: 80 },
        }),
      });

      const disposition = await h.runner.runClaimed(h.lease, new AbortController().signal, h.deps);
      expect(disposition).toBe('COMPLETED');
      expect(h.taskRow.status).toBe('COMPLETED');
      expect(h.taskRow.result?.status).toBe('COMPLETE');
      expect(h.taskRow.usageJournal.metrics.cachedTokens).toBe(600);
      expect(h.taskRow.usageJournal.metrics.reasoningTokens).toBe(160);
      expect(h.getCallCount()).toBe(2); // fast path: PLAN + SYNTH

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
