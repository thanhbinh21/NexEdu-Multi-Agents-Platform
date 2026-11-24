import { afterEach, describe, expect, it, vi } from 'vitest';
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
import { GeminiProviderTransport } from '../../src/infrastructure/llm/gemini-transport.js';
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

describe('WP4 T4.1 · Readers-first compatibility, flag gating & pinned admission', () => {
  it('defaults NEXEDU_RESEARCH_GRAPH_ENABLED off and intersects with availability and pilot actor allowlist', () => {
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
        NEXEDU_RESEARCH_GRAPH_ACTORS: 'pilot-user-1,pilot-user-2',
      } as NodeJS.ProcessEnv),
    ).toBe(true);
    expect(
      isResearchGraphEnabled('other-user', {
        NEXEDU_RESEARCH_GRAPH_ENABLED: 'true',
        NEXEDU_RESEARCH_GRAPH_ACTORS: 'pilot-user-1,pilot-user-2',
      } as NodeJS.ProcessEnv),
    ).toBe(false);
  });

  it('pins initial LANGGRAPH_V1 journal on startResearch only for admitted pilot actors and leaves baseline untouched when flag off', async () => {
    const createdRows: any[] = [];
    const outboxRows: any[] = [];
    const makePrisma = () => {
      const tx: any = {
        $executeRaw: vi.fn(async () => 1),
        researchTask: {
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

    const taskSvc = new ResearchTaskService(makePrisma());

    // 1. Default OFF -> baseline row (no usageJournal pin)
    await taskSvc.startResearch('pilot-user-1', baseStartInput(), { traceId: 'trace-wp4-1' });
    expect(createdRows[0]?.usageJournal).toBeUndefined();

    // 2. Scoped Pilot ON -> pilot-user-1 pins LANGGRAPH_V1, non-pilot stays baseline
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ACTORS', 'pilot-user-1');

    await taskSvc.startResearch('pilot-user-1', baseStartInput(), { traceId: 'trace-wp4-2' });
    const pilotJournal = researchExecutionJournalV1Schema.parse(createdRows[1]?.usageJournal);
    expect(pilotJournal.engine).toBe('LANGGRAPH_V1');
    expect(pilotJournal.boundsVersion).toBe(RESEARCH_GRAPH_BOUNDS.boundsVersion);
    expect(pilotJournal.cursor).toBe('PLAN');
    expect(pilotJournal.taskWorkflowEpoch).toBe(1);

    await taskSvc.startResearch('non-pilot-user', baseStartInput(), { traceId: 'trace-wp4-3' });
    expect(createdRows[2]?.usageJournal).toBeUndefined();

    const initialHelper = createInitialLangGraphJournal(3);
    expect(initialHelper.engine).toBe('LANGGRAPH_V1');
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
            { requestId: reqLegacy, status: 'DISPATCHING', resultRef: null },
            { requestId: reqGraph, status: 'DISPATCHING', resultRef: null },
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
      { enabled: true, mode: 'GEMINI', reason: 'READY', policyVersion: 'p', profileVersion: 'p', termsVersion: 't', maxSlots: 1, leaseMs: 60_000, turnTimeoutMs: 10_000, retrievalTimeoutMs: 2_000 } as any,
      {} as any,
      {} as any,
    );
    const caps = await comp.capabilities({ userId: 'pilot-user-1', userRole: 'learner', traceId: '' });
    expect(caps.enabled).toBe(true);
    expect(caps.features.history).toBe(true);
  });

  it('closes CP2 tracked items: wires ResearchRunnerService -> real AiCapabilityService for COUNT_TOKENS + GENERATE + OpenRouter Backup CAS + negative budgetReady', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('GEMINI_API_KEY', 'fake-gemini-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');
    vi.stubEnv('OPENROUTER_API_KEY', 'fake-or-key');
    vi.stubEnv('OPENROUTER_RESEARCH_BACKUP_ENABLED', 'true');
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_DEVELOPMENT_AUTHORIZATION_ID', 'dev-auth-wp4');

    const taskId = randomUUID();
    const requestId = randomUUID();
    const ownerId = 'pilot-wp4';
    const taskRow: any = {
      id: taskId,
      ownerId,
      requestId,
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
      sourcePolicyVersion: 'publisher-index-v1',
      input: {
        ...baseStartInput(requestId),
        backupConsent: {
          termsVersion: 'or-research-terms-v1',
          profileVersion: `research-openrouter-free-backup-v1@${'a'.repeat(32)}`,
          accepted: true,
        },
      },
      plan: null,
      evidence: [],
      usageJournal: createInitialLangGraphJournal(1),
    };

    const requests: any[] = [];
    const attempts: any[] = [];
    const dailyUsage: any[] = [];

    const prisma: any = {
      $transaction: vi.fn(async (fn: (t: any) => Promise<unknown>) => fn(prisma)),
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => []),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      researchTask: {
        findUnique: vi.fn(async ({ where }: any) => (where.id === taskId ? taskRow : null)),
        updateMany: vi.fn(async ({ where, data }: any) => {
          if (where.id !== taskId) return { count: 0 };
          if (where.leaseToken !== undefined && taskRow.leaseToken !== where.leaseToken) return { count: 0 };
          for (const [k, v] of Object.entries(data)) {
            if (v && typeof v === 'object' && 'increment' in (v as any)) {
              taskRow[k] = (Number(taskRow[k]) || 0) + Number((v as any).increment);
            } else {
              taskRow[k] = v;
            }
          }
          return { count: 1 };
        }),
      },
      aiProviderRequest: {
        create: vi.fn(async ({ data }: any) => {
          const row = { id: randomUUID(), dispatchGeneration: 1, attempts: [], ...data };
          requests.push(row);
          return row;
        }),
        findUnique: vi.fn(async ({ where }: any) => {
          const row = requests.find(
            (r) => r.id === where.id || (r.callerService === where.callerService_requestId?.callerService && r.requestId === where.callerService_requestId?.requestId),
          );
          return row ? { ...row, attempts: attempts.filter((a) => a.requestRowId === row.id) } : null;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const row = requests.find((r) => r.id === where.id);
          Object.assign(row, data);
          return row;
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const matching = requests.filter((r) => r.id === where.id);
          matching.forEach((r) => Object.assign(r, data));
          return { count: matching.length };
        }),
      },
      aiProviderAttempt: {
        create: vi.fn(async ({ data }: any) => {
          const a = { id: randomUUID(), ...data };
          attempts.push(a);
          return a;
        }),
        count: vi.fn(async ({ where }: any) => attempts.filter((a) => a.requestRowId === where.requestRowId).length),
        findFirst: vi.fn(async ({ where }: any) => attempts.find((a) => where?.dispatchState === a.dispatchState) ?? null),
        findMany: vi.fn(async ({ where }: any) =>
          attempts.filter((a) => {
            if (where?.requestRowId && a.requestRowId !== where.requestRowId) return false;
            return true;
          }).map((a) => ({ ...a, request: requests.find((r) => r.id === a.requestRowId) })),
        ),
        update: vi.fn(async ({ where, data }: any) => {
          const a = attempts.find((x) => x.id === where.id);
          Object.assign(a, data);
          return a;
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const a = attempts.find((x) => x.id === where.id);
          if (!a) return { count: 0 };
          Object.assign(a, data);
          return { count: 1 };
        }),
      },
      aiProviderDailyUsage: {
        findUnique: vi.fn(async ({ where }: any) => dailyUsage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey) ?? null),
        upsert: vi.fn(async ({ where, create }: any) => {
          let row = dailyUsage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey);
          if (!row) {
            row = { reservedUsdMicros: 0n, actualUsdMicros: 0n, ...create };
            dailyUsage.push(row);
          }
          return row;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const row = dailyUsage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey);
          for (const [k, v] of Object.entries(data)) {
            if (v && typeof v === 'object' && 'increment' in (v as any)) row[k] += (v as any).increment;
            else if (v && typeof v === 'object' && 'decrement' in (v as any)) row[k] -= (v as any).decrement;
            else row[k] = v;
          }
          return row;
        }),
      },
    };

    const transport: Partial<GeminiProviderTransport> = {
      countTokens: vi.fn(async (_profile, _body, _deadline, _signal, beforeDispatch) => {
        await beforeDispatch?.();
        return 200;
      }),
      generate: vi.fn(async (_profile, _body, _deadline, _signal, beforeDispatch) => {
        await beforeDispatch?.();
        return {
          status: 200,
          responseHash: 'f'.repeat(64),
          body: {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        version: 2,
                        researchMode: 'APP_BLUEPRINT',
                        subQuestions: [{ questionId: 'q1', question: 'Auth & PG', desiredEvidenceKind: 'MANUAL' }],
                        queries: ['postgresql 17'],
                        publisherFamilies: ['postgresql-docs'],
                        initialActions: [],
                        clarificationNeeded: false,
                      }),
                    },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 90, totalTokenCount: 290 },
          },
        };
      }),
    };
    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const schemaStr = JSON.stringify(body.response_format ?? {});
      if (schemaStr.includes('"kind"') && schemaStr.includes('READ_ACTION')) {
        return new Response(
          JSON.stringify({
            id: 'or-decide-1',
            model: 'google/gemini-2.0-flash-exp:free',
            provider: 'google-ai-studio',
            choices: [{ message: { content: JSON.stringify({ kind: 'FINISH', reason: 'SUFFICIENT_FOR_TEST' }) } }],
            usage: { prompt_tokens: 120, completion_tokens: 40, total_tokens: 160, cost: 0 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          id: 'or-synth-1',
          model: 'google/gemini-2.0-flash-exp:free',
          provider: 'google-ai-studio',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  version: 1,
                  status: 'PARTIAL',
                  summary: 'OpenRouter Backup Decide+Synth succeeded after Gemini pre-dispatch HOLD.',
                  findings: [],
                  sources: [],
                  conflicts: [],
                  limitations: ['Synthetic test evidence empty.'],
                  asOf: '2026-11-22T00:00:00Z',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 200, completion_tokens: 120, total_tokens: 320, cost: 0 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchSpy);

    const registry = new AiProviderRegistry();
    const geminiProfile = {
      capability: 'research-text',
      enabled: true,
      configured: true,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      projectId: 'proj-1',
      apiKey: 'fake-gemini-key',
      freeTier: true,
      routeVersion: 'v1',
      profileVersion: 'research-gemini-free-v1',
      termsVersion: 'research-free-20261122-v1',
      policyVersion: AI_POLICY.research.policyVersion,
      requiredScope: 'ai:research:use',
      timeoutMs: 60_000,
      maxPromptBytes: 64_000,
      maxSchemaBytes: 16_000,
      maxInputTokens: 24_000,
      maxOutputTokens: 6_000,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 },
      pricing: {
        version: 'gemini-free-tier-v1',
        inputMicrosPerMillion: 1_000n,
        outputMicrosPerMillion: 1_000n,
        requestMicros: 0n,
        actorDailyUsdMicros: 1_000_000n,
        projectDailyUsdMicros: 15_000_000n,
        globalDailyUsdMicros: 20_000_000n,
      },
    } as any;
    const orProfile = {
      capability: 'research-text',
      enabled: true,
      configured: true,
      provider: 'openrouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      endpointTag: 'google-ai-studio',
      accountAlias: 'dev-free-backup',
      model: 'google/gemini-2.0-flash-exp:free',
      projectId: null,
      apiKey: 'fake-or-key',
      routeVersion: 'a'.repeat(64),
      profileVersion: 'research-openrouter-free-backup-v1',
      termsVersion: 'or-research-terms-v1',
      policyVersion: 'research-openrouter-development-v1',
      requiredScope: 'ai:research:use',
      timeoutMs: 60_000,
      maxPromptBytes: 64_000,
      maxSchemaBytes: 16_000,
      maxInputTokens: 24_000,
      maxOutputTokens: 6_000,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 },
      pricing: geminiProfile.pricing,
      openRouterLimits: {
        windowVersion: 'v1',
        rpm: 15,
        rpd: 500,
        dailyWindow: {
          id: 'or-win-1',
          basis: 'PROVIDER_SNAPSHOT',
          startMs: Date.now() - 60_000,
          endMs: Date.now() + 86_400_000,
          snapshotAtMs: Date.now(),
          baselineRequests: 0,
          remainingRequests: 100,
          limit: 100,
        },
      },
      operationalOpenRouter: { rpm: 15, rpd: 500 },
    } as any;
    vi.spyOn(registry, 'getCapabilityCandidates').mockReturnValue([geminiProfile]);
    vi.spyOn(registry, 'getOpenRouterProfile').mockReturnValue(orProfile);

    const nowMs = Date.now();
    taskRow.acceptedAt = new Date(nowMs);
    vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: nowMs - 60_000,
      allows: () => true,
      definition: {
        id: 'dev-auth-wp4',
        operational: {
          companion: { model: 'gemini-2.5-flash', projectId: 'proj-1', profileVersion: 'p', termsVersion: 't' },
          operator: { model: 'gemini-2.5-flash', projectId: 'proj-1', profileVersion: 'p', termsVersion: 't' },
        },
        expiresAt: nowMs + 300_000,
      },
      isStopped: () => false,
      withinWindow: () => true,
      isActive: () => true,
      hasRemainingBudget: () => true,
    } as any);

    let probeCalls = 0;
    const quota: any = {
      isAvailable: vi.fn(async () => true),
      selectProjectIndex: vi.fn(async () => 0),
      inspectCapacity: vi.fn(async () => ({ available: true })),
      claimRecoveryProbe: vi.fn(async () => {
        probeCalls += 1;
        // 1st probe (PLAN) allows primary Gemini; 2nd probe (SYNTH) returns HOLD -> GEMINI_PRE_DISPATCH_PROVIDER_HOLD!
        return probeCalls === 1 ? 'ALLOW' : 'HOLD';
      }),
      finishRecoveryProbe: vi.fn(async () => undefined),
      reserveCall: vi.fn(async () => ({ reserved: true })),
      recordCooldown: vi.fn(async () => undefined),
    };
    const openRouterTransport: any = {
      inspectOperationalQuota: vi.fn(async () => 100),
      generate: vi.fn(async (_profile: any, body: string, _deadline: number, _signal: AbortSignal, beforeDispatch?: () => Promise<void>) => {
        await beforeDispatch?.();
        return {
          status: 200,
          responseHash: 'e'.repeat(64),
          body: await (await fetchSpy('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', body })).json(),
        };
      }),
    };
    const openRouterQuota: any = {
      reserveCall: vi.fn(async () => ({
        reserved: true,
        minuteWindow: Math.floor(Date.now() / 60_000),
        windowId: 'or-win-1',
      })),
    };

    const capabilitySvc = new AiCapabilityService(
      prisma,
      registry,
      quota,
      transport as GeminiProviderTransport,
      () => Date.now(),
      undefined,
      undefined,
      undefined,
      openRouterTransport,
      openRouterQuota,
    );
    vi.spyOn(capabilitySvc, 'assertCapabilityAvailable').mockResolvedValue(undefined as any);
    // This fixture exercises the separately gated Backup implementation with scripted transport.
    vi.spyOn(capabilitySvc as any, 'authorizeResearchDemo').mockResolvedValue(undefined);
    vi.spyOn(capabilitySvc, 'getCapabilityProfile').mockImplementation(async (_cap: any, _scopes: any, backupConsent?: any) => {
      if (backupConsent) return orProfile;
      return { ...geminiProfile, developmentAuthorizationId: 'dev-auth-wp4' } as any;
    });
    vi.spyOn(capabilitySvc as any, 'resolveCapabilityProfile').mockResolvedValue({
      profile: geminiProfile,
      state: 'AVAILABLE',
      candidates: [],
    });

    const runner = new ResearchRunnerService(prisma, capabilitySvc, undefined, new ResearchGraphService());
    const lease: ResearchLease = {
      taskId,
      ownerId,
      requestId,
      conversationId: null,
      parentRequestId: null,
      leaseToken: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      revision: 2,
      deadlineAt: new Date(Date.now() + 120_000),
      input: {
        ...baseStartInput(requestId),
        backupConsent: {
          termsVersion: 'or-research-terms-v1',
          profileVersion: `research-openrouter-free-backup-v1@${'a'.repeat(32)}`,
          accepted: true,
        },
      },
      policyVersion: AI_POLICY.research.policyVersion,
      profileVersion: 'research-gemini-free-v1',
      termsVersion: 'research-free-20261122-v1',
      sourcePolicyVersion: 'publisher-index-v1',
    };

    const runResult = await runner.runClaimed(lease, new AbortController().signal, {
      allowResearchTextBackup: true,
      searchIndex: vi.fn(async () => []),
      collectExternal: vi.fn(async () => ({ evidence: [], failedUrls: [], sourceGets: 0 })),
      collectCatalog: vi.fn(async () => []),
    });
    expect(runResult).toBe('COMPLETED');
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(taskRow.usageJournal.activeInferenceEpoch).toBe(2);
    expect(taskRow.usageJournal.backupClaims['1->2']?.state).toBe('SETTLED');

    // Negative budgetReady check: too few remaining output tokens blocks 1->2 Backup CAS even on eligible failure!
    const lowBudgetTaskRow: any = {
      ...taskRow,
      id: randomUUID(),
      status: 'PLANNING',
      phase: 'PLANNING',
      acceptedAt: new Date(),
      leaseUntil: new Date(Date.now() + 120_000),
      usageJournal: {
        ...createInitialLangGraphJournal(1),
        cursor: 'SYNTHESIZE',
        plan: {
          version: 2,
          researchMode: 'GENERAL_RESEARCH',
          subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
          queries: ['postgresql 17'],
          publisherFamilies: ['postgresql-docs'],
          initialActions: [],
          clarificationNeeded: false,
        },
        budget: {
          remainingPhysicalCalls: 4,
          remainingModelTurns: 2,
          remainingInputTokens: 20_000,
          remainingOutputTokens: 2_000, // Less than synthOutputTokens (4,500) -> budgetReady=false!
          remainingIndexGets: 4,
          remainingSourceGets: 8,
          remainingCatalogCalls: 2,
        },
        readDebits: [],
        stepIntents: {},
      },
    };
    const lowBudgetCap: any = {
      assertCapabilityAvailable: vi.fn(async () => undefined),
      submitCapability: vi.fn(async () => ({
        status: 'FAILED',
        reason: 'PROVIDER_UNAVAILABLE',
        dispatchState: 'SENT',
        provider: 'gemini',
        usage: { inputTokens: 100, outputTokens: 5_000 }, // Leaves only 1000 output tokens (< 1200+300+4500!)
        requestId: randomUUID(),
      })),
      getUsageProjection: vi.fn(async () => ({
        attemptIds: ['att-low-1'],
        reservedUsdMicros: '0',
        actualUsdMicros: '0',
        dispatchCertainty: 'NOT_SENT',
        providerFailure: {
          provider: 'gemini',
          phase: 'GENERATE',
          errorOrigin: 'PROVIDER',
          category: 'TRANSIENT_SERVER_ERROR',
          providerStatus: 503,
        },
      })),
      submitOpenRouterCapability: vi.fn(),
    };
    const lowBudgetPrisma: any = {
      $transaction: vi.fn(async (fn: (tx: any) => Promise<unknown>) => fn(lowBudgetPrisma)),
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      aiAgentJobOutbox: { createMany: vi.fn(async () => ({ count: 1 })), findUnique: vi.fn(async () => null) },
      researchTask: {
        findUnique: vi.fn(async () => lowBudgetTaskRow),
        updateMany: vi.fn(async ({ data }: any) => {
          Object.assign(lowBudgetTaskRow, data);
          return { count: 1 };
        }),
      },
    };
    const lowRunner = new ResearchRunnerService(lowBudgetPrisma, lowBudgetCap, undefined, new ResearchGraphService());
    const lowLease = { ...lease, taskId: lowBudgetTaskRow.id };
    const lowOut = await lowRunner.runClaimed(lowLease, new AbortController().signal, { allowResearchTextBackup: true });
    expect(lowOut).toBe('COMPLETED');
    expect(lowBudgetTaskRow.status).toBe('PARTIAL');
    expect(lowBudgetCap.submitOpenRouterCapability).not.toHaveBeenCalled();
    expect(lowBudgetTaskRow.usageJournal.activeInferenceEpoch).toBe(1);
  });
});
