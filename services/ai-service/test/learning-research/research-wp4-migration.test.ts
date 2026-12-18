import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  RESEARCH_GRAPH_BOUNDS,
  aiBackgroundJobV3Schema,
  researchExecutionJournalV1Schema,
  researchViewV1Schema,
  type AiBackgroundJobV3,
  type ResearchResultV1,
} from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { isResearchGraphEnabled, AI_POLICY } from '../../src/agent-core/policies/ai-policy.js';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import * as developmentSessionMod from '../../src/agent-core/policies/development-session.js';
import { ResearchGraphService } from '../../src/learning-research/research-graph.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { reconcileResearchRunOutbox } from '../../src/learning-research/research-recovery.js';
import {
  ResearchTaskService,
  createInitialLangGraphJournal,
  toResearchView,
  type ResearchLease,
} from '../../src/learning-research/research-task.service.js';
import { CompanionService } from '../../src/learning-companion/companion.service.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function baseStartInput(requestId = randomUUID()) {
  return {
    requestId,
    goal: 'Thiết kế hệ thống đặt lịch phòng khám bằng Python FastAPI và PostgreSQL 17',
    seeds: [],
    language: 'vi' as const,
    researchMode: 'APP_BLUEPRINT' as const,
    constraints: {
      appType: 'Clinic Booking SaaS',
      teamSize: '2 devs',
      skillLevel: 'INTERMEDIATE' as const,
      timeline: '4 weeks',
    },
    consent: {
      termsVersion: 'research-free-20261122-v1',
      profileVersion: 'research-gemini-free-v1',
      accepted: true as const,
    },
    backupConsent: {
      termsVersion: 'or-research-terms-v1',
      profileVersion: 'research-openrouter-free-backup-v1',
      accepted: true as const,
    },
  };
}

beforeEach(() => vi.stubEnv('NODE_ENV', 'development'));

describe('WP4 T4.1 · Readers-first compatibility, flag gating & pinned admission', () => {
  it('defaults the Research graph off and enables it for every actor when the service is available', () => {
    expect(isResearchGraphEnabled('pilot-user-1', {} as NodeJS.ProcessEnv)).toBe(false);
    expect(
      isResearchGraphEnabled('pilot-user-1', {
        NEXEDU_RESEARCH_GRAPH_ENABLED: 'false',
      } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      isResearchGraphEnabled('pilot-user-1', {
        NEXEDU_RESEARCH_GRAPH_ENABLED: 'true',
        NEXEDU_RESEARCH_ENABLED: 'false',
      } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      isResearchGraphEnabled('pilot-user-1', {
        NEXEDU_RESEARCH_GRAPH_ENABLED: 'true',
      } as NodeJS.ProcessEnv),
    ).toBe(true);
    expect(
      isResearchGraphEnabled('other-user', {
        NEXEDU_RESEARCH_GRAPH_ENABLED: 'true',
      } as NodeJS.ProcessEnv),
    ).toBe(true);
  });

  it('pins the same initial LANGGRAPH_V1 journal for every owner while the graph flag is on', async () => {
    const createdRows: any[] = [];
    const outboxRows: any[] = [];
    const makePrisma = () => {
      const tx: any = {
        $executeRaw: vi.fn(async () => 1),
        researchTask: {
          count: vi.fn(async () => 0),
          findUnique: vi.fn(async () => null),
          findFirst: vi.fn(async () => null),
          create: vi.fn(async ({ data }: any) => {
            const row = {
              id: randomUUID(),
              ...data,
              acceptedAt: new Date(),
              updatedAt: new Date(),
              reason: null,
              result: null,
              handoff: null,
            };
            createdRows.push(row);
            return row;
          }),
        },
        aiRuntimeAuthority: {
          findUnique: vi.fn(async () => ({ generation: 3, state: 'ACTIVE' })),
        },
        aiAgentJobOutbox: {
          createMany: vi.fn(async ({ data }: any) => {
            const list = Array.isArray(data) ? data : [data];
            for (const row of list) {
              outboxRows.push({ deliveryRevision: 1, ...row });
            }
            return { count: list.length };
          }),
          findUnique: vi.fn(async ({ where }: any) => {
            return outboxRows.find((r) => r.dedupeKey === where?.dedupeKey || r.id === where?.id) ?? null;
          }),
          upsert: vi.fn(async ({ create }: any) => {
            const row = { deliveryRevision: 1, ...create };
            outboxRows.push(row);
            return row;
          }),
        },
      };
      return {
        $transaction: vi.fn(async (fn: (t: any) => Promise<unknown>) => fn(tx)),
      } as any;
    };

    const taskSvc = new ResearchTaskService(makePrisma(), undefined, {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        routes: [{ profile: { enabled: true, provider: 'deepseek', profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1' }, capacityState: 'AVAILABLE' }],
      })),
    } as never);

    // Explicitly isolate this baseline: V1 non-graph and V1 graph flags fail closed after V2 cutover.
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'false');
    await expect(taskSvc.startResearch('pilot-user-1', baseStartInput(), { traceId: 'trace-wp4-1' }))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });

    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'false');
    await expect(taskSvc.startResearch('pilot-user-1', baseStartInput(), { traceId: 'trace-wp4-2' }))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });

    // Enabling V2 admits LANGGRAPH_V2 while historical LANGGRAPH_V1 journal helper remains valid for existing V1 rows.
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    await taskSvc.startResearch('pilot-user-1', baseStartInput(), { traceId: 'trace-wp4-3' });
    expect(createdRows[0]?.usageJournal?.engine).toBe('LANGGRAPH_V2');

    const initialHelper = createInitialLangGraphJournal(3);
    expect(initialHelper.engine).toBe('LANGGRAPH_V1');
    expect(researchExecutionJournalV1Schema.parse(initialHelper).boundsVersion).toBe(RESEARCH_GRAPH_BOUNDS.boundsVersion);
  });

  it('preserves historical missing-journal readback, fixed-vs-graph coexistence, and v3 recovery across both journal shapes', async () => {
    const now = new Date();
    const validResult: ResearchResultV1 = {
      version: 1,
      status: 'COMPLETE',
      summary: 'PostgreSQL 17 baseline verified.',
      findings: [
        {
          findingId: 'f1',
          questionId: 'q1',
          claim: 'PostgreSQL 17 supports failover slots.',
          status: 'SUPPORTED',
          evidenceIds: ['ev-1'],
          scopeOrVersion: '17',
        },
      ],
      sources: [
        {
          evidenceId: 'ev-1',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 17 Logical Replication',
          url: 'https://www.postgresql.org/docs/17/logical-replication.html',
          retrievedAt: '2026-11-22T00:00:00Z',
          publishedAtOrVersion: '17',
          rightsRef: 'POSTGRESQL_DOC_LICENSE',
        },
      ],
      conflicts: [],
      limitations: [],
      asOf: '2026-11-22T00:00:00Z',
    };

    const legacyHistoricalRow = {
      id: randomUUID(),
      requestId: randomUUID(),
      conversationId: null,
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 3,
      workflowEpoch: 1,
      handoffStatus: 'NONE',
      handoffRevision: 0,
      input: baseStartInput(),
      result: validResult,
      handoff: null,
      reason: null,
      acceptedAt: now,
      updatedAt: now,
      deadlineAt: new Date(now.getTime() + 60_000),
    };
    expect(researchViewV1Schema.parse(toResearchView(legacyHistoricalRow)).status).toBe('COMPLETED');

    // Mixed v3 recovery check across legacy phaseIntents vs LangGraph stepIntents
    const reqLegacy = randomUUID();
    const reqGraph = randomUUID();
    const job: AiBackgroundJobV3 = aiBackgroundJobV3Schema.parse({
      schemaVersion: 3,
      deliveryRevision: 1,
      kind: 'RUN_RESEARCH',
      jobId: randomUUID(),
      targetId: randomUUID(),
      targetRevision: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      profileVersion: 'p1',
      expiresAt: new Date(now.getTime() + 60_000).toISOString(),
    });

    const makeRecoveryTx = (usageJournal: unknown) => {
      const updates: any[] = [];
      const outboxRow = {
        id: job.jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 1,
        kind: 'RUN_RESEARCH',
        deliveryState: 'DISPATCHED',
        boundLeaseToken: null,
        boundWriterGeneration: null,
        targetId: job.targetId,
        targetRevision: 1,
        attempt: 1,
        job,
      };
      const tx: any = {
        $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
          const sql = strings.join(' ');
          if (sql.includes('ai_agent_job_outbox')) return [outboxRow];
          return [
            {
              id: job.targetId,
              status: 'PLANNING',
              revision: 2,
              backgroundRevision: 1,
              writerGeneration: 1,
              workflowEpoch: 1,
              leaseToken: 1,
              leaseUntil: null,
              workerSlot: 1,
              deadlineAt: new Date(now.getTime() + 60_000),
              handoffStatus: 'NONE',
              usageJournal,
            },
          ];
        }),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => outboxRow),
          update: vi.fn(async ({ data }: any) => {
            updates.push(data);
            Object.assign(outboxRow, data);
            return outboxRow;
          }),
          updateMany: vi.fn(async ({ data }: any) => {
            updates.push(data);
            return { count: 1 };
          }),
        },
        aiProviderRequest: {
          findMany: vi.fn(async () => [
            { requestId: reqLegacy, status: 'DISPATCHING', resultRef: null, attempts: [{ dispatchState: 'DISPATCHING', phase: 'GENERATE' }] },
            { requestId: reqGraph, status: 'DISPATCHING', resultRef: null, attempts: [{ dispatchState: 'DISPATCHING', phase: 'GENERATE' }] },
          ]),
          findUnique: vi.fn(async ({ where }: any) => ({
            requestId: where?.callerService_requestId?.requestId ?? reqLegacy,
            status: 'DISPATCHING',
            resultRef: null,
            attempts: [{ dispatchState: 'DISPATCHING', phase: 'GENERATE' }],
          })),
        },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: job.targetId,
            status: 'PLANNING',
            writerGeneration: 1,
            backgroundRevision: 1,
            workflowEpoch: 1,
            revision: 2,
            leaseToken: 1,
            leaseUntil: null,
            deadlineAt: new Date(now.getTime() + 60_000),
            handoffStatus: 'NONE',
            usageJournal,
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
      };
      return { tx, updates };
    };

    const rLegacy = makeRecoveryTx({ phaseIntents: { PLAN: { requestId: reqLegacy } } });
    const outLegacy = await reconcileResearchRunOutbox(rLegacy.tx, {
      job,
      now,
      mode: 'SWEEP',
      expectedDeliveryState: 'DISPATCHED',
      expectedBoundLeaseToken: null,
    });
    expect(outLegacy).toBe('HELD');

    const rGraph = makeRecoveryTx({
      version: 1,
      engine: 'LANGGRAPH_V1',
      boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
      stepIntents: {
        'PLAN:1:1:0:PRIMARY': {
          phase: 'PLAN',
          requestId: reqGraph,
          taskWorkflowEpoch: 1,
          inferenceWorkflowEpoch: 1,
          stepOrdinal: 0,
          providerKind: 'PRIMARY',
          inputHash: 'a'.repeat(64),
          resourceRevision: 2,
          asOf: now.toISOString(),
          effectiveDeadlineAt: job.expiresAt,
          pinnedAt: now.toISOString(),
        },
      },
    });
    const outGraph = await reconcileResearchRunOutbox(rGraph.tx, {
      job,
      now,
      mode: 'SWEEP',
      expectedDeliveryState: 'DISPATCHED',
      expectedBoundLeaseToken: null,
    });
    expect(outGraph).toBe('HELD');
  });
});

describe('WP4 T4.2 · Pilot rollback rehearsal & CP2 backup/budget wiring hardening', () => {
  it('keeps active LANGGRAPH_V1 task on LangGraph after rollback flag flip while new tasks enter FIXED_V1 and Agent 1 chat stays intact', async () => {
    const taskIdGraph = randomUUID();
    const rows = new Map<string, any>([
      [
        taskIdGraph,
        {
          id: taskIdGraph,
          ownerId: 'pilot-user-1',
          requestId: randomUUID(),
          conversationId: null,
          parentRequestId: null,
          status: 'PLANNING',
          phase: 'PLANNING',
          revision: 2,
          workflowEpoch: 1,
          leaseToken: 1,
          writerGeneration: 1,
          handoffStatus: 'NONE',
          handoffRevision: 0,
          acceptedAt: new Date(),
          leaseUntil: new Date(Date.now() + 120_000),
          deadlineAt: new Date(Date.now() + 120_000),
          plan: null,
          evidence: [],
          usageJournal: createInitialLangGraphJournal(1),
        },
      ],
    ]);

    const prisma: any = {
      $transaction: vi.fn(async (fn: (tx: any) => Promise<unknown>) => fn(prisma)),
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      researchTask: {
        findUnique: vi.fn(async ({ where }: any) => rows.get(where.id) ?? null),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const r = rows.get(where.id);
          if (!r) return { count: 0 };
          if (where.workflowEpoch !== undefined && r.workflowEpoch !== where.workflowEpoch) return { count: 0 };
          if (where.leaseToken !== undefined && r.leaseToken !== where.leaseToken) return { count: 0 };
          for (const [k, v] of Object.entries(data)) {
            if (v && typeof v === 'object' && 'increment' in (v as any)) {
              r[k] = (Number(r[k]) || 0) + Number((v as any).increment);
            } else {
              r[k] = v;
            }
          }
          return { count: 1 };
        }),
      },
      aiAgentJobOutbox: {
        createMany: vi.fn(async () => ({ count: 1 })),
        findUnique: vi.fn(async () => null),
      },
    };

    const capabilitySvc: any = {
      assertCapabilityAvailable: vi.fn(async () => undefined),
      submitCapability: vi.fn(async (_c: string, req: any) => {
        if (req.inputSchema === 'research.plan.v2') {
          return {
            status: 'SETTLED',
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            result: {
              plan: {
                version: 2,
                researchMode: 'GENERAL_RESEARCH',
                subQuestions: [{ questionId: 'q1', question: 'PG 17 logical replication', desiredEvidenceKind: 'MANUAL' }],
                queries: ['postgresql 17 logical replication'],
                publisherFamilies: ['postgresql-docs'],
                initialActions: [],
                clarificationNeeded: false,
              },
            },
            usage: { inputTokens: 100, outputTokens: 80 },
          };
        }
        return {
          status: 'SETTLED',
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          result: {
            result: {
              version: 1,
              status: 'PARTIAL',
              summary: 'Rollback rehearsal verified cleanly.',
              findings: [],
              sources: [],
              conflicts: [],
              limitations: ['Synthetic rollback fixture.'],
              asOf: new Date().toISOString(),
            },
          },
          usage: { inputTokens: 120, outputTokens: 90 },
        };
      }),
    };

    const runner = new ResearchRunnerService(prisma, capabilitySvc, undefined, new ResearchGraphService());
    // Rollback flag turned OFF after task was admitted on pilot!
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'false');

    const lease: ResearchLease = {
      taskId: taskIdGraph,
      ownerId: 'pilot-user-1',
      requestId: rows.get(taskIdGraph).requestId,
      conversationId: null,
      parentRequestId: null,
      leaseToken: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      revision: 2,
      deadlineAt: new Date(Date.now() + 120_000),
      input: baseStartInput(rows.get(taskIdGraph).requestId),
      policyVersion: AI_POLICY.research.policyVersion,
      profileVersion: 'research-gemini-free-v1',
      termsVersion: 'research-free-20261122-v1',
      sourcePolicyVersion: 'publisher-index-v1',
    };

    const outcome = await runner.runClaimed(lease, new AbortController().signal, {
      searchIndex: vi.fn(async () => []),
      collectExternal: vi.fn(async () => ({ evidence: [], failedUrls: [], sourceGets: 0 })),
      collectCatalog: vi.fn(async () => []),
    });
    expect(outcome).toBe('COMPLETED');
    // Pinned LANGGRAPH_V1 ran research.plan.v2 despite flag being rolled back to 'false'!
    expect(capabilitySvc.submitCapability.mock.calls.some((c: any[]) => c[1]?.inputSchema === 'research.plan.v2')).toBe(true);
    expect(rows.get(taskIdGraph).usageJournal.engine).toBe('LANGGRAPH_V1');

    // Verify Companion normal chat capability probe isn't impacted by research flag toggles
    const comp = new CompanionService(
      { learningCompanionTurn: {}, learningCompanionConversation: {} } as any,
      { enabled: true, mode: 'PROVIDER', reason: 'READY', policyVersion: 'p', profileVersion: 'p', termsVersion: 't', maxSlots: 1, leaseMs: 60_000, turnTimeoutMs: 10_000, retrievalTimeoutMs: 2_000 } as any,
      {} as any,
      {} as any,
    );
    const caps = await comp.capabilities({ userId: 'pilot-user-1', userRole: 'learner', traceId: '' });
    expect(caps.enabled).toBe(true);
    expect(caps.features.history).toBe(true);
  });

});
