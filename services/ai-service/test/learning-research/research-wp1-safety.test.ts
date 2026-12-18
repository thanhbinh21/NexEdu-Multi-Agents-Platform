import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { AiBackgroundJobV3 } from '@lms/types';
import { ResearchTaskService, toResearchView } from '../../src/learning-research/research-task.service.js';
import { ResearchHandoffService } from '../../src/learning-research/research-handoff.service.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { RedisBackgroundWorkerPermitStore } from '../../src/learning-operator/jobs/background-worker-permit.store.js';
import { BackgroundJobWorkerService } from '../../src/learning-operator/jobs/background-job-worker.service.js';
import { BackgroundJobRecoveryService } from '../../src/learning-operator/jobs/background-job-recovery.service.js';
import { BackgroundJobDispatcherService } from '../../src/learning-operator/jobs/background-job-dispatcher.service.js';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { hasUnresolvedResearchProviderDispatch, reconcileResearchRunOutbox } from '../../src/learning-research/research-recovery.js';
import {
  RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  evaluateResearchExecutionSessionAndWindow,
  resetResearchExecutionSessionForTest,
  resolveCurrentResearchExecutionSessionId,
  setResearchExecutionSessionIdForTest,
} from '../../src/learning-research/research-execution-session.js';
import { createInitialLangGraphQualityJournalV2 } from '../../src/learning-research/research-task.service.js';

beforeEach(() => vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'true'));
afterEach(() => vi.unstubAllEnvs());

describe('WP1 Safety, Admission, G3 Delivery, Fencing & JOIN (F1–F4, F6)', () => {
  it('serializes Research terminal commits with authority changes before taking the task lock', async () => {
    const locks: string[] = [];
    const runner = new ResearchRunnerService({
      $transaction: async (work: (port: unknown) => Promise<unknown>) => work({
        $queryRaw: async (query: TemplateStringsArray) => locks.push(query.join('?')),
        aiRuntimeAuthority: { findUnique: async () => ({ generation: 2, state: 'FROZEN' }) },
        researchTask: { findUnique: async () => null },
      }),
    } as never, {} as never);
    const taskId = randomUUID();
    await expect((runner as any).commitTerminal(
      { taskId, writerGeneration: 2 }, 'PARTIAL', 'INSUFFICIENT_EVIDENCE', {}, [], 'terminal-fence',
    )).resolves.toBe('FENCED');
    expect(locks).toEqual([
      expect.stringContaining('FROM ai_runtime_authorities'),
      expect.stringContaining('FROM research_tasks'),
    ]);
  });

  describe('T1.1: Atomic Research admission & shared Redis permit headroom', () => {
    it('does not extend a Research database lease when Redis loses the permit', async () => {
      vi.useFakeTimers();
      const renewLease = vi.fn(async () => true);
      const renew = vi.fn(async () => false);
      const controller = new AbortController();
      const worker = BackgroundJobWorkerService.prototype as unknown as {
        renewResearchLease(...args: unknown[]): () => Promise<void>;
      };
      const stop = worker.renewResearchLease.call({
        researchTasks: { renewLease },
        permits: { renew },
      }, {}, {}, 30_000, undefined, controller);
      try {
        await vi.advanceTimersByTimeAsync(5_000);
        expect(renew).toHaveBeenCalledTimes(1);
        expect(renewLease).not.toHaveBeenCalled();
        expect(controller.signal.aborted).toBe(true);
      } finally {
        await stop();
        vi.useRealTimers();
      }
    });

    it('uses Research owner advisory lock, atomically expires stale overdue task, and projects EXPIRED on overdue readback', async () => {
      const ownerId = 'user-wp1-1';
      const oldTaskId = randomUUID();
      const newReqId = randomUUID();
      const executedSql: string[] = [];
      const expiredUpdates: Array<Record<string, unknown>> = [];

      const txMock = {
        $executeRaw: vi.fn(async (strings: TemplateStringsArray) => {
          executedSql.push(strings.join('?'));
          return 1;
        }),
        researchTask: {
          count: vi.fn(async () => 0),
          findUnique: vi.fn(async () => null),
          findFirst: vi.fn(async () => ({
            id: oldTaskId,
            ownerId,
            status: 'PLANNING',
            deadlineAt: new Date(Date.now() - 10_000),
            leaseUntil: null,
            revision: 2,
            handoffStatus: 'PENDING',
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            expiredUpdates.push(args.data);
            return { count: 1 };
          }),
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
            id: randomUUID(),
            ...data,
            acceptedAt: new Date(),
            updatedAt: new Date(),
          })),
        },
        aiRuntimeAuthority: {
          findUnique: vi.fn(async () => ({ generation: 3, state: 'ACTIVE' })),
        },
        aiAgentJobOutbox: (() => {
          let storedRow: { id: string; dedupeKey: string; deliveryRevision: number; job: unknown } | null = null;
          return {
            createMany: vi.fn(async ({ data }: { data: { id: string; dedupeKey: string; job: unknown } }) => {
              storedRow = { id: data.id, dedupeKey: data.dedupeKey, deliveryRevision: 1, job: data.job };
              return { count: 1 };
            }),
            findUnique: vi.fn(async ({ where }: { where: { dedupeKey: string } }) =>
              storedRow && storedRow.dedupeKey === where.dedupeKey ? storedRow : null,
            ),
          };
        })(),
      };

      const prismaMock = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(txMock)),
      };

      vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
      const svc = new ResearchTaskService(prismaMock as never, undefined, {
        evaluateCapabilityRoutes: vi.fn(async () => ({ routes: [{ profile: { enabled: true, provider: 'deepseek',
          logicalModelId: 'deepseek-v4-flash', profileVersion: 'research-deepseek-v1', termsVersion: 'v1' } }] })),
      } as never);
      const view = await svc.startResearch(
        ownerId,
        {
          requestId: newReqId,
          goal: 'Compare PostgreSQL 16 and 18 JSON_TABLE support',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'research-deepseek-v1', accepted: true },
        },
        { traceId: 'trace-t11' },
      );

      const operatorLockIdx = executedSql.findIndex((s) => s.includes('learning-operator:admission:v1'));
      const researchLockIdx = executedSql.findIndex((s) => s.includes('learning-research:admission:v1'));
      expect(operatorLockIdx).toBeGreaterThanOrEqual(0);
      expect(researchLockIdx).toBeGreaterThan(operatorLockIdx);
      expect(expiredUpdates[0]?.status).toBe('EXPIRED');
      expect(expiredUpdates[0]?.handoffStatus).toBe('REJECTED');
      expect(view.status).toBe('QUEUED');

      // Derived readback projection immediately shows EXPIRED after deadline
      const overdueView = toResearchView({
        id: oldTaskId,
        requestId: randomUUID(),
        conversationId: null,
        status: 'COLLECTING',
        phase: 'COLLECTING',
        revision: 2,
        workflowEpoch: 1,
        handoffStatus: 'NONE',
        handoffRevision: 0,
        input: {
          requestId: newReqId,
          goal: 'Compare PostgreSQL 16 and 18',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        result: null,
        handoff: null,
        reason: null,
        acceptedAt: new Date(Date.now() - 200_000),
        updatedAt: new Date(Date.now() - 190_000),
        deadlineAt: new Date(Date.now() - 5_000),
      });
      expect(overdueView.status).toBe('EXPIRED');
      expect(overdueView.phase).toBe('TERMINAL');
      expect(overdueView.canCancel).toBe(false);
      expect(overdueView.stale).toBe(true);
    });

    it('enforces Research subclass cap min(1, maxSlots - 1) and category-scoped owner keys in Redis permit store', async () => {
      const capturedCalls: Array<{ script: string; keys: string[]; args: string[] }> = [];
      const clientMock = {
        eval: vi.fn(async (script: string, opts: { keys: string[]; arguments: string[] }) => {
          capturedCalls.push({ script, keys: opts.keys, args: opts.arguments });
          const maxSlots = Number(opts.args?.[1] ?? opts.arguments[1]);
          if (opts.keys.length === 3 && maxSlots <= 1) return 0;
          return 1;
        }),
      };

      const store = new RedisBackgroundWorkerPermitStore(() => clientMock as never);
      const permit = {
        ownerId: 'learner-1',
        targetId: randomUUID(),
        leaseToken: 1,
        writerGeneration: 1,
      };

      // maxSlots=1 must deny Research (returns 0 / false) to preserve headroom
      const deniedWhenOneSlot = await store.reserve(permit, 1, 30_000, 'RESEARCH');
      expect(deniedWhenOneSlot).toBe(false);
      expect(capturedCalls[0]?.keys).toHaveLength(3);
      expect(capturedCalls[0]?.keys[0]).toBe('nexedu:ai:background-worker-permits:v1:{global}');
      expect(capturedCalls[0]?.keys[1]).toContain(':owner:research:');
      expect(capturedCalls[0]?.keys[2]).toBe('nexedu:ai:background-worker-permits:v1:{global}:research');

      // maxSlots=2 allows Research and keeps default Companion permit separate per owner
      const allowedWhenTwoSlots = await store.reserve(permit, 2, 30_000, 'RESEARCH');
      expect(allowedWhenTwoSlots).toBe(true);

      const defaultGranted = await store.reserve(
        { ownerId: 'learner-1', targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 },
        2,
        30_000,
      );
      expect(defaultGranted).toBe(true);
      expect(capturedCalls[2]?.keys).toHaveLength(2);
      expect(capturedCalls[2]?.keys[1]).not.toContain(':owner:research:');
    });
  });

  describe('T1.2: V3 claim discriminated union, rollback CAS, and no premature COMPLETE', () => {
    it('returns typed CLAIMED/BUSY_LEASE/STALE_TERMINAL/RECOVERY_REQUIRED and rolls back outbox bind on task CAS loss', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 2,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };

      // 1. Authority generation mismatch -> RECOVERY_REQUIRED
      const genMismatchPrisma = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 3, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => ({
                id: taskId,
                ownerId: 'u1',
                status: 'QUEUED',
                backgroundRevision: 1,
                writerGeneration: 2,
                workflowEpoch: 1,
                leaseToken: 0,
                leaseUntil: null,
                deadlineAt: new Date(Date.now() + 60_000),
              })),
            },
          }),
        ),
      };
      const svcGen = new ResearchTaskService(genMismatchPrisma as never);
      expect(await svcGen.claim(taskId, job)).toEqual({
        kind: 'RECOVERY_REQUIRED',
        reason: 'GENERATION_RECOVERY_REQUIRED',
      });

      // 2. Live lease -> BUSY_LEASE (never null -> premature COMPLETE)
      const busyPrisma = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 2, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => ({
                id: taskId,
                ownerId: 'u1',
                status: 'PLANNING',
                backgroundRevision: 1,
                writerGeneration: 2,
                workflowEpoch: 1,
                leaseToken: 1,
                leaseUntil: new Date(Date.now() + 20_000),
                acceptedAt: new Date(),
                deadlineAt: new Date(Date.now() + 60_000),
              })),
            },
          }),
        ),
      };
      const svcBusy = new ResearchTaskService(busyPrisma as never);
      expect(await svcBusy.claim(taskId, job)).toEqual({ kind: 'BUSY_LEASE' });

      // 3. Failed task CAS throws inside transaction to roll back outbox bind and returns BUSY_LEASE
      let txThrew = false;
      const casFailPrisma = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
          try {
            return await cb({
              $queryRaw: vi.fn(async () => []),
              aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 2, state: 'ACTIVE' })) },
              researchTask: {
                findUnique: vi.fn(async () => ({
                  id: taskId,
                  ownerId: 'u1',
                  status: 'QUEUED',
                  phase: 'QUEUED',
                  revision: 1,
                  backgroundRevision: 1,
                  writerGeneration: 2,
                  workflowEpoch: 1,
                  leaseToken: 0,
                  leaseUntil: null,
                  acceptedAt: new Date(),
                  deadlineAt: new Date(Date.now() + 60_000),
                })),
                updateMany: vi.fn(async () => ({ count: 0 })),
              },
              aiAgentJobOutbox: {
                findUnique: vi.fn(async () => ({
                  id: job.jobId,
                  schemaVersion: 3,
                  status: 'V3',
                  deliveryRevision: 1,
                  deliveryState: 'PENDING',
                  job,
                })),
                updateMany: vi.fn(async () => ({ count: 1 })),
              },
            });
          } catch (err) {
            txThrew = true;
            throw err;
          }
        }),
      };
      const svcCas = new ResearchTaskService(casFailPrisma as never);
      const casResult = await svcCas.claim(taskId, job);
      expect(txThrew).toBe(true);
      expect(casResult).toEqual({ kind: 'BUSY_LEASE' });
    });

    it('locks current AI runtime authority before the task and delivery rows when claiming', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };
      const sqlOrder: string[] = [];
      const input = {
        requestId: randomUUID(),
        goal: 'Compare PostgreSQL 16 and 18 JSON functions',
        seeds: [],
        language: 'vi',
        consent: { termsVersion: 'v1', profileVersion: 'research-gemini-free-v1', accepted: true },
      };
      const tx = {
        $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
          sqlOrder.push(strings.join('?'));
          return [];
        }),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            ownerId: 'research-owner',
            requestId: input.requestId,
            status: 'QUEUED',
            phase: 'QUEUED',
            revision: 1,
            backgroundRevision: 1,
            writerGeneration: 1,
            workflowEpoch: 1,
            leaseToken: 0,
            leaseUntil: null,
            acceptedAt: new Date(),
            deadlineAt: new Date(Date.now() + 60_000),
            input,
            policyVersion: 'policy-v1',
            profileVersion: 'research-gemini-free-v1',
            termsVersion: 'v1',
            sourcePolicyVersion: 'publisher-index-v1',
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => ({
            id: job.jobId,
            schemaVersion: 3,
            status: 'V3',
            deliveryRevision: 1,
            deliveryState: 'PENDING',
            job,
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
      };
      const prisma = { $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => run(tx)) };
      const service = new ResearchTaskService(prisma as never);

      const result = await service.claim(taskId, job);

      expect(result.kind).toBe('CLAIMED');
      const authorityLock = sqlOrder.findIndex((sql) => sql.includes('ai_runtime_authorities'));
      const taskLock = sqlOrder.findIndex((sql) => sql.includes('research_tasks'));
      const outboxLock = sqlOrder.findIndex((sql) => sql.includes('ai_agent_job_outbox'));
      expect(authorityLock).toBeGreaterThanOrEqual(0);
      expect(taskLock).toBeGreaterThan(authorityLock);
      expect(outboxLock).toBeGreaterThan(taskLock);
    });

    it('never marks RUN_RESEARCH outbox COMPLETE on BUSY_LEASE, permit denial, or runner exception', async () => {
      const taskId = randomUUID();
      const jobId = randomUUID();
      const outboxUpdates: Array<Record<string, unknown>> = [];
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId,
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };
      const outboxRow = {
        id: jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 1,
        deliveryState: 'DELIVERED',
        executionAttempts: 0,
        nextAttemptAt: new Date(Date.now() - 1000),
        boundLeaseToken: null,
        boundWriterGeneration: null,
        job,
      };
      const prismaMock = {
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => outboxRow),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            outboxUpdates.push(args.data);
            return { count: 1 };
          }),
          update: vi.fn(async (args: { data: Record<string, unknown> }) => {
            outboxUpdates.push(args.data);
            return outboxRow;
          }),
        },
        aiRuntimeAuthority: {
          findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })),
        },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            ownerId: 'u1',
            status: 'PLANNING',
            backgroundRevision: 1,
            writerGeneration: 1,
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 20_000),
            deadlineAt: new Date(Date.now() + 60_000),
            usageJournal: null,
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        aiProviderRequest: {
          findUnique: vi.fn(async () => null),
        },
        $queryRaw: vi.fn(async () => []),
        $executeRaw: vi.fn(async () => 1),
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const permitDeny = {
        reserve: vi.fn(async () => false),
        renew: vi.fn(async () => true),
        release: vi.fn(async () => undefined),
      };
      const researchTasksMock = {
        leaseMs: 30_000,
        claim: vi.fn(async () => ({ kind: 'BUSY_LEASE' as const })),
        releaseLease: vi.fn(async () => undefined),
        renewLease: vi.fn(async () => true),
      };
      const runnerThrow = {
        runClaimed: vi.fn(async () => {
          throw new Error('CRASH_AFTER_CLAIM');
        }),
      };

      const workerBusy = new BackgroundJobWorkerService(
        prismaMock as never,
        { policy: { maxSlots: 2 } } as never,
        { config: { maxSlots: 2 } } as never,
        {} as never,
        permitDeny as never,
        undefined,
        'worker',
        undefined,
        undefined,
        researchTasksMock as never,
        runnerThrow as never,
        undefined,
      );

      const envelope = JSON.stringify({
        event_id: `${jobId}:1`,
        event_type: 'ai.background.jobs.v2',
        timestamp: new Date().toISOString(),
        trace_id: 'trace-t12',
        data: job,
      });

      await workerBusy.handle(envelope, { topic: 'ai.background.jobs.v2', partition: 0, offset: '1' });
      expect(outboxUpdates.some((u) => u.deliveryState === 'COMPLETE')).toBe(false);

      // Now test CLAIMED -> runner throws -> NEVER COMPLETE in finally, must RETRY_WAIT
      outboxUpdates.length = 0;
      researchTasksMock.claim.mockResolvedValueOnce({
        kind: 'CLAIMED',
        lease: {
          taskId,
          ownerId: 'u1',
          requestId: randomUUID(),
          conversationId: null,
          parentRequestId: null,
          leaseToken: 1,
          writerGeneration: 1,
          workflowEpoch: 1,
          revision: 2,
          deadlineAt: new Date(Date.now() + 60_000),
          input: {
            requestId: randomUUID(),
            goal: 'Compare PostgreSQL 16 and 18',
            seeds: [],
            language: 'vi',
            consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
          },
          policyVersion: 'p1',
          profileVersion: 'research-gemini-free-v1',
          termsVersion: 'v1',
          sourcePolicyVersion: 'publisher-index-v1',
        },
      } as never);
      permitDeny.reserve.mockResolvedValueOnce(true);

      await workerBusy.handle(envelope, { topic: 'ai.background.jobs.v2', partition: 0, offset: '2' });
      expect(outboxUpdates.some((u) => u.deliveryState === 'COMPLETE')).toBe(false);
      expect(outboxUpdates.some((u) => u.deliveryState === 'RETRY_WAIT')).toBe(true);
    });

    it('does not clear a newer Research lease when an older claim is being deferred', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };
      const lease = {
        taskId,
        ownerId: 'research-owner',
        leaseToken: 7,
        writerGeneration: 1,
        workflowEpoch: 1,
      };
      const outbox = {
        id: job.jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 1,
        deliveryState: 'CLAIMED',
        boundLeaseToken: 8,
        boundWriterGeneration: 1,
        job,
      };
      const taskUpdate = vi.fn(async () => ({ count: 0 }));
      const outboxUpdate = vi.fn(async () => outbox);
      const tx = {
        $queryRaw: vi.fn(async () => []),
        researchTask: { updateMany: taskUpdate },
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => outbox),
          update: outboxUpdate,
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
      };
      const prisma = { $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => run(tx)) };
      const worker = new BackgroundJobWorkerService(
        prisma as never,
        {} as never,
        {} as never,
        {} as never,
      );

      await (worker as any).deferResearchClaim(lease, job, 'WORKER_CAPACITY_BUSY');

      expect(taskUpdate).not.toHaveBeenCalled();
      expect(outboxUpdate).not.toHaveBeenCalled();
      expect(outbox.boundLeaseToken).toBe(8);
    });

    it('increments the workflow epoch when bounded worker retries terminalize a Research task', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 5,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };
      const row = {
        id: job.jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 1,
        deliveryState: 'DELIVERED',
        executionAttempts: 2,
        job,
      };
      const taskUpdate = vi.fn(async () => ({ count: 1 }));
      const tx = {
        $queryRaw: vi.fn(async () => []),
        researchTask: { updateMany: taskUpdate },
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => row),
          update: vi.fn(async () => row),
        },
      };
      const prisma = { $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => run(tx)) };
      const worker = new BackgroundJobWorkerService(prisma as never, {} as never, {} as never, {} as never);

      await (worker as any).deferResearchUnclaimed(job, 'CLAIM_NOT_AVAILABLE');

      expect(taskUpdate).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'PARTIAL', workflowEpoch: { increment: 1 } }),
      }));
    });

    it('does not ACK a JOIN_RESEARCH result when the outbox finalization CAS loses', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'JOIN_RESEARCH',
        targetId: taskId,
        targetRevision: 4,
        deliveryRevision: 1,
        writerGeneration: 2,
        workflowEpoch: 3,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };
      const row = {
        id: job.jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 1,
        deliveryState: 'DELIVERED',
        boundLeaseToken: null,
        boundWriterGeneration: null,
        nextAttemptAt: new Date(0),
        job,
      };
      const finalize = vi.fn(async () => ({ count: 0 }));
      const tx = {
        $queryRaw: vi.fn(async () => []),
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            revision: 4,
            status: 'COMPLETED',
            writerGeneration: 2,
            workflowEpoch: 3,
            handoffStatus: 'JOINED',
            resultHash: 'a'.repeat(64),
            handoff: { childTaskId: taskId, sourceRevision: 4, workflowEpoch: 3, resultHash: 'a'.repeat(64) },
          })),
        },
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => row),
          updateMany: finalize,
        },
      };
      const prisma = {
        aiAgentJobOutbox: { findUnique: vi.fn(async () => row), updateMany: vi.fn(async () => ({ count: 0 })) },
        $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => run(tx)),
      };
      const worker = new BackgroundJobWorkerService(
        prisma as never,
        {} as never,
        {} as never,
        {} as never,
        undefined,
        undefined,
        'worker',
        undefined,
        undefined,
        undefined,
        undefined,
        { joinResearch: vi.fn(async () => 'JOINED') } as never,
      );
      const envelope = JSON.stringify({
        event_id: `${job.jobId}:1`,
        event_type: 'ai.background.jobs.v2',
        timestamp: new Date().toISOString(),
        trace_id: 'trace-join-finalize',
        data: job,
      });

      await expect(worker.handle(envelope, { topic: 'ai.background.jobs.v2', partition: 0, offset: '1' }))
        .rejects.toThrow('RESEARCH_JOIN_FINALIZE_FAILED');
      expect(finalize).toHaveBeenCalledOnce();
      expect(row.deliveryState).toBe('DELIVERED');
      finalize.mockResolvedValueOnce({ count: 1 });
      await expect(worker.handle(envelope, { topic: 'ai.background.jobs.v2', partition: 0, offset: '2' }))
        .resolves.toBe('ACK');
    });
  });

  describe('T1.3: Lease renewal abort, pinned revision/asOf stability, and markDispatched fence', () => {
    it('reuses pinned resourceRevision and asOf across reclaim without REQUEST_MISMATCH', async () => {
      const taskId = randomUUID();
      const requestId = randomUUID();
      const pinnedAsOf = '2026-11-22T01:02:03.000Z';
      const submittedRevisions: number[] = [];
      const submittedAsOfs: string[] = [];
      let persistedJournal: Record<string, unknown> | null = null;
      let activeLeaseToken = 2;

      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'SYNTHESIZING',
            workflowEpoch: 1,
            leaseToken: activeLeaseToken, // Reclaimed lease!
            leaseUntil: new Date(Date.now() + 60_000),
            revision: 5, // Bumped revision after reclaim!
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: {
              version: 1,
              subQuestions: [{ questionId: 'q1', question: 'PG 16 JSON', desiredEvidenceKind: 'MANUAL' }],
              queries: ['PG 16 JSON'],
              publisherFamilies: ['postgresql-docs'],
              clarificationNeeded: false,
            },
            evidence: [
              {
                evidenceId: 'ev-1',
                sourceKind: 'EXTERNAL',
                publisherKey: 'postgresql-docs',
                normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
                title: 'PG 16 JSON',
                locator: 'section:9.16',
                retrievedAt: pinnedAsOf,
                contentHash: 'a'.repeat(64),
                rightsRef: 'POSTGRESQL_DOC_LICENSE',
                excerpt: 'JSON functions in PG 16',
                stale: false,
              },
            ],
            usageJournal: persistedJournal,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) {
              persistedJournal = args.data.usageJournal as Record<string, unknown>;
            }
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const capabilityMock = {
        submitCapability: vi.fn(async (_caller: string, req: { resource: { revision: number }; input: { asOf?: string } }) => {
          submittedRevisions.push(req.resource.revision);
          if (req.input.asOf) submittedAsOfs.push(req.input.asOf);
          return { status: 'FAILED', reason: 'UNAVAILABLE' };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never);
      const lease = {
        taskId,
        ownerId: 'u1',
        requestId,
        conversationId: null,
        parentRequestId: null,
        leaseToken: 2,
        writerGeneration: 1,
        workflowEpoch: 1,
        revision: 3, // Initial claim revision = 3
        deadlineAt: new Date(Date.now() + 120_000),
        input: {
          requestId,
          goal: 'Compare PG 16 JSON functions',
          seeds: [],
          language: 'vi' as const,
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true as const },
        },
        policyVersion: 'p1',
        profileVersion: 'research-gemini-free-v1',
        termsVersion: 'v1',
        sourcePolicyVersion: 'publisher-index-v1',
      };

      await runner.runClaimed(lease, new AbortController().signal);
      // Reclaim with higher lease.revision = 6 must still send pinned resourceRevision = 3 and same asOf!
      activeLeaseToken = 3;
      await runner.runClaimed({ ...lease, leaseToken: 3, revision: 6 }, new AbortController().signal);

      expect(submittedRevisions).toEqual([3, 3]);
      expect(submittedAsOfs).toHaveLength(2);
      expect(submittedAsOfs[0]).toBe(submittedAsOfs[1]);
    });

    it('blocks markDispatched inside transaction if ResearchTask was cancelled or lease/epoch fenced', async () => {
      const taskId = randomUUID();
      const rowId = randomUUID();
      const attemptId = randomUUID();
      const attemptUpdateSpy = vi.fn(async () => ({ count: 1 }));

      const txMock = {
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        aiProviderRequest: {
          findUnique: vi.fn(async () => ({
            dispatchGeneration: 1,
            capability: 'research-text',
            ownerResourceRef: `RESEARCH_TASK:${taskId}:actor-hash`,
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'CANCELLED',
            writerGeneration: 1,
            workflowEpoch: 2,
            leaseToken: 1,
            leaseUntil: null,
            deadlineAt: new Date(Date.now() + 60_000),
            usageJournal: null,
          })),
        },
        aiProviderAttempt: { updateMany: attemptUpdateSpy },
      };

      const prismaMock = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(txMock)),
      };

      const svc = new AiCapabilityService(prismaMock as never, {} as never, {} as never, {} as never);
      await expect(
        (svc as unknown as {
          markDispatched: (
            row: { id: string; capability: string },
            attempt: { id: string },
            generation: number,
            researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number },
          ) => Promise<void>;
        }).markDispatched(
          { id: rowId, capability: 'research-text' },
          { id: attemptId },
          1,
          { taskId, workflowEpoch: 1, leaseToken: 1 },
        ),
      ).rejects.toThrow();
      expect(attemptUpdateSpy).not.toHaveBeenCalled();
    });
  });

  describe('T1.4: Atomic G5 JOIN correctness (F4)', () => {
    it('rejects inactive parent conversation WITHOUT committing JOINED, and rejects turn collision', async () => {
      const taskId = randomUUID();
      const convId = randomUUID();
      const parentRequestId = randomUUID();
      const taskUpdates: Array<Record<string, unknown>> = [];

      const txMock = {
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            ownerId: 'user-1',
            conversationId: convId,
            parentRequestId,
            status: 'COMPLETED',
            handoffStatus: 'PENDING',
            workflowEpoch: 1,
            revision: 2,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            handoffRevision: 0,
            requestHash: 'b'.repeat(64),
            resultHash: 'c'.repeat(64),
            input: {
              requestId: parentRequestId,
              goal: 'Check PostgreSQL 16',
              seeds: [],
              language: 'vi',
              consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
            },
            result: {
              version: 1,
              status: 'COMPLETE',
              summary: 'PG 16 summary',
              findings: [],
              sources: [],
              conflicts: [],
              limitations: [],
              asOf: '2026-11-22T00:00:00Z',
            },
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            return { count: 1 };
          }),
        },
        learningCompanionConversation: {
          findUnique: vi.fn(async () => ({
            id: convId,
            ownerId: 'user-1',
            status: 'DELETED', // Inactive parent!
            revision: 1,
            nextSequence: 1,
            payloadExpiresAt: new Date(Date.now() + 60_000),
            metadataExpiresAt: new Date(Date.now() + 60_000),
          })),
        },
      };

      const prismaMock = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(txMock)),
      };

      const handoff = new ResearchHandoffService(prismaMock as never);
      const outcome = await handoff.joinResearch({
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'JOIN_RESEARCH',
        targetId: taskId,
        targetRevision: 2,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

      expect(outcome).toBe('REJECTED');
      expect(taskUpdates.some((u) => u.handoffStatus === 'JOINED')).toBe(false);
      expect(taskUpdates.some((u) => u.handoffStatus === 'REJECTED')).toBe(true);
    });

    it('rejects turn requestId collision (existing turn owned by another task), expired conversation, and checks AiRuntimeAuthority', async () => {
      const taskId = randomUUID();
      const convId = randomUUID();
      const parentRequestId = randomUUID();
      const baseTask = {
        id: taskId,
        ownerId: 'user-1',
        conversationId: convId,
        parentRequestId,
        status: 'COMPLETED',
        handoffStatus: 'PENDING',
        workflowEpoch: 1,
        revision: 2,
        writerGeneration: 1,
        profileVersion: 'research-gemini-free-v1',
        handoffRevision: 0,
        requestHash: 'b'.repeat(64),
        resultHash: 'c'.repeat(64),
        input: {
          requestId: parentRequestId,
          goal: 'Check PostgreSQL 16',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        result: {
          version: 1,
          status: 'COMPLETE',
          summary: 'PG 16 summary',
          findings: [],
          sources: [],
          conflicts: [],
          limitations: [],
          asOf: '2026-11-22T00:00:00Z',
        },
      };
      const baseJob: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'JOIN_RESEARCH',
        targetId: taskId,
        targetRevision: 2,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      };

      // 1. Existing turn collision -> REJECTED without overwriting existing turn
      const turnUpdates: unknown[] = [];
      const collisionHandoff = new ResearchHandoffService({
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => baseTask),
              updateMany: vi.fn(async () => ({ count: 1 })),
            },
            learningCompanionConversation: {
              findUnique: vi.fn(async () => ({
                id: convId,
                ownerId: 'user-1',
                status: 'ACTIVE',
                revision: 1,
                nextSequence: 2,
                payloadExpiresAt: new Date(Date.now() + 60_000),
                metadataExpiresAt: new Date(Date.now() + 60_000),
              })),
            },
            learningCompanionTurn: {
              findUnique: vi.fn(async () => ({
                id: randomUUID(),
                conversationId: convId,
                input: { researchTaskId: randomUUID() },
                result: {},
              })),
              create: vi.fn(async (arg: unknown) => {
                turnUpdates.push(arg);
                return {};
              }),
            },
          }),
        ),
      } as never);
      expect(await collisionHandoff.joinResearch(baseJob)).toBe('REJECTED');
      expect(turnUpdates).toHaveLength(0);

      // 2. Expired conversation payloadExpiresAt -> REJECTED
      const expiredConvHandoff = new ResearchHandoffService({
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => baseTask),
              updateMany: vi.fn(async () => ({ count: 1 })),
            },
            learningCompanionConversation: {
              findUnique: vi.fn(async () => ({
                id: convId,
                ownerId: 'user-1',
                status: 'ACTIVE',
                revision: 1,
                nextSequence: 1,
                payloadExpiresAt: new Date(Date.now() - 5_000),
                metadataExpiresAt: new Date(Date.now() + 60_000),
              })),
            },
          }),
        ),
      } as never);
      expect(await expiredConvHandoff.joinResearch(baseJob)).toBe('REJECTED');

      // 3. Frozen authority -> RETRY_REQUIRED; generation mismatch -> HOLD_GENERATION
      const frozenHandoff = new ResearchHandoffService({
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'FROZEN' })) },
            researchTask: { findUnique: vi.fn(async () => baseTask) },
          }),
        ),
      } as never);
      expect(await frozenHandoff.joinResearch(baseJob)).toBe('RETRY_REQUIRED');

      const genMismatchHandoff = new ResearchHandoffService({
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 2, state: 'ACTIVE' })) },
            researchTask: { findUnique: vi.fn(async () => baseTask) },
          }),
        ),
      } as never);
      expect(await genMismatchHandoff.joinResearch(baseJob)).toBe('HOLD_GENERATION');
    });
  });

  describe('CP1 Fixes (F1-F4): Canonical lock order, UNCERTAIN propagation, sweep recovery, and lease/FROZEN handling', () => {
    it('increments workflowEpoch when recovery terminalizes an expired Research task', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 2,
        writerGeneration: 1,
        workflowEpoch: 4,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const row = {
        id: job.jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 2,
        deliveryState: 'CLAIMED',
        boundLeaseToken: 9,
        boundWriterGeneration: 1,
        job,
      };
      const taskUpdate = vi.fn(async () => ({ count: 1 }));
      const tx = {
        $queryRaw: vi.fn(async () => []),
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => row),
          update: vi.fn(async () => row),
        },
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            writerGeneration: 1,
            backgroundRevision: 1,
            workflowEpoch: 4,
            revision: 5,
            leaseToken: 9,
            leaseUntil: null,
            deadlineAt: new Date(Date.now() - 1_000),
            handoffStatus: 'PENDING',
            usageJournal: null,
          })),
          updateMany: taskUpdate,
        },
      };

      await reconcileResearchRunOutbox(tx as never, {
        job,
        now: new Date(),
        mode: 'SWEEP',
        expectedDeliveryState: 'CLAIMED',
        expectedBoundLeaseToken: 9,
      });

      expect(taskUpdate).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'EXPIRED', workflowEpoch: { increment: 1 } }),
      }));
    });

    it('increments workflowEpoch when recovery dead-letters an exhausted Research task', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 2,
        writerGeneration: 1,
        workflowEpoch: 4,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const row = {
        id: job.jobId,
        schemaVersion: 3,
        status: 'V3',
        deliveryRevision: 2,
        deliveryState: 'CLAIMED',
        executionAttempts: 2,
        boundLeaseToken: 9,
        boundWriterGeneration: 1,
        job,
      };
      const taskUpdate = vi.fn(async () => ({ count: 1 }));
      const tx = {
        $queryRaw: vi.fn(async () => []),
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => row),
          update: vi.fn(async () => row),
        },
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            writerGeneration: 1,
            backgroundRevision: 1,
            workflowEpoch: 4,
            revision: 5,
            leaseToken: 9,
            leaseUntil: null,
            deadlineAt: new Date(Date.now() + 60_000),
            handoffStatus: 'NONE',
            usageJournal: null,
          })),
          updateMany: taskUpdate,
        },
      };

      await reconcileResearchRunOutbox(tx as never, {
        job,
        now: new Date(),
        mode: 'SWEEP',
        expectedDeliveryState: 'CLAIMED',
        expectedBoundLeaseToken: 9,
      });

      expect(taskUpdate).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'PARTIAL', workflowEpoch: { increment: 1 } }),
      }));
    });

    it('enforces research_tasks -> ai_agent_job_outbox lock order and holds UNKNOWN dispatch during stale sweep', async () => {
      const taskId = randomUUID();
      const jobId = randomUUID();
      const reqId = randomUUID();
      const sqlOrder: string[] = [];
      const outboxUpdates: Array<Record<string, unknown>> = [];
      const taskUpdates: Array<Record<string, unknown>> = [];
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId,
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 2,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };

      const txMock = {
        $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
          sqlOrder.push(strings.join('?'));
          return [];
        }),
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => ({
            id: jobId,
            schemaVersion: 3,
            status: 'V3',
            deliveryState: 'CLAIMED',
            deliveryRevision: 2,
            executionAttempts: 1,
            boundLeaseToken: 1,
            boundWriterGeneration: 1,
            job,
          })),
          update: vi.fn(async (args: { data: Record<string, unknown> }) => {
            outboxUpdates.push(args.data);
            return {};
          }),
        },
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            ownerId: 'u1',
            status: 'SYNTHESIZING',
            writerGeneration: 1,
            backgroundRevision: 1,
            workflowEpoch: 1,
            revision: 3,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() - 5_000),
            deadlineAt: new Date(Date.now() + 120_000),
            handoffStatus: 'NONE',
            usageJournal: {
              phaseIntents: {
                'SYNTH:1': { requestId: reqId },
              },
            },
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            return { count: 1 };
          }),
        },
        aiProviderRequest: {
          findUnique: vi.fn(async () => ({
            status: 'UNKNOWN',
            attempts: [{ dispatchState: 'SENT' }],
          })),
        },
      };

      const recovery = new BackgroundJobRecoveryService(
        {
          aiAgentJobOutbox: {
            findMany: vi.fn(async () => [
              {
                id: jobId,
                schemaVersion: 3,
                status: 'V3',
                deliveryState: 'CLAIMED',
                deliveryRevision: 2,
                executionAttempts: 1,
                boundLeaseToken: 1,
                boundWriterGeneration: 1,
                job,
              },
            ]),
          },
          $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(txMock)),
        } as never,
        {} as never,
      );

      const res = await recovery.sweepStaleResearchBindings(new Date(), 10);
      expect(res.held).toBe(1);
      expect(res.requeued).toBe(0);
      const taskLockIdx = sqlOrder.findIndex((s) => s.includes('research_tasks'));
      const outboxLockIdx = sqlOrder.findIndex((s) => s.includes('ai_agent_job_outbox'));
      expect(taskLockIdx).toBeGreaterThanOrEqual(0);
      expect(outboxLockIdx).toBeGreaterThan(taskLockIdx);
      expect(outboxUpdates[0]?.lastErrorCode).toBe('HOLD_UNRESOLVED');
      expect(taskUpdates.some((d) => d.status === 'PARTIAL')).toBe(false);
    });

    it('stops ResearchRunnerService with UNCERTAIN on PLAN or SYNTH UNKNOWN/RUNNING without fallback execution', async () => {
      const taskId = randomUUID();
      const requestId = randomUUID();
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            workflowEpoch: 1,
            leaseToken: 1,
            revision: 1,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            leaseUntil: new Date(Date.now() + 30_000),
            deadlineAt: new Date(Date.now() + 120_000),
            plan: null,
            evidence: null,
            usageJournal: null,
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const capabilityMock = {
        submitCapability: vi.fn(async () => ({ status: 'UNKNOWN' })),
      };
      const collectExternalSpy = vi.fn();

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never);
      const disposition = await runner.runClaimed(
        {
          taskId,
          ownerId: 'u1',
          requestId,
          conversationId: null,
          parentRequestId: null,
          leaseToken: 1,
          writerGeneration: 1,
          workflowEpoch: 1,
          revision: 1,
          deadlineAt: new Date(Date.now() + 120_000),
          input: {
            requestId,
            goal: 'Compare PG 16 and 18',
            seeds: [],
            language: 'vi',
            consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
          },
          policyVersion: 'p1',
          profileVersion: 'research-gemini-free-v1',
          termsVersion: 'v1',
          sourcePolicyVersion: 'publisher-index-v1',
        },
        new AbortController().signal,
        { collectExternal: collectExternalSpy as never },
      );

      expect(disposition).toBe('UNCERTAIN');
      expect(collectExternalSpy).not.toHaveBeenCalled();
      expect(capabilityMock.submitCapability).toHaveBeenCalledTimes(1);
    });

    it('treats FROZEN authority pause differently from generation mismatch and blocks expired renewLease', async () => {
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 2,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      };
      const frozenPrisma = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 2, state: 'FROZEN' })) },
            researchTask: {
              findUnique: vi.fn(async () => ({
                id: taskId,
                ownerId: 'u1',
                status: 'QUEUED',
                backgroundRevision: 1,
                writerGeneration: 2,
                workflowEpoch: 1,
                leaseToken: 0,
                leaseUntil: null,
                deadlineAt: new Date(Date.now() + 60_000),
              })),
            },
          }),
        ),
      };
      const svc = new ResearchTaskService(frozenPrisma as never);
      expect(await svc.claim(taskId, job)).toEqual({
        kind: 'RECOVERY_REQUIRED',
        reason: 'AUTHORITY_PAUSED',
      });

      const renewWheres: Array<Record<string, unknown>> = [];
      const renewalDates: Date[] = [];
      const permitValidUntil = Date.now() + 15_000;
      const renewSvc = new ResearchTaskService({
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 2, state: 'ACTIVE' })) },
            researchTask: {
              updateMany: vi.fn(async (arg: { where: Record<string, unknown>; data: { leaseUntil: Date } }) => {
                renewWheres.push(arg.where);
                renewalDates.push(arg.data.leaseUntil);
                return { count: 0 };
              }),
            },
          }),
        ),
      } as never);
      const renewed = await renewSvc.renewLease({
        taskId,
        ownerId: 'u1',
        requestId: randomUUID(),
        conversationId: null,
        parentRequestId: null,
        leaseToken: 1,
        writerGeneration: 2,
        workflowEpoch: 1,
        revision: 2,
        deadlineAt: new Date(Date.now() + 60_000),
        input: {
          requestId: randomUUID(),
          goal: 'Check PG',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        policyVersion: 'p1',
        profileVersion: 'p1',
        termsVersion: 'v1',
        sourcePolicyVersion: 'publisher-index-v1',
      }, permitValidUntil);
      expect(renewed).toBe(false);
      expect(renewalDates).toEqual([new Date(permitValidUntil)]);
      expect(renewWheres[0]?.leaseUntil).toBeDefined();
    });
  });

  describe('Agent 2 V1 Final Stabilization — Execution Session & 30-Minute Dispatch Window', () => {
    afterEach(() => {
      resetResearchExecutionSessionForTest();
    });

    it('resolves per-boot session in Development, shared explicit session across processes, and generation session in distributed non-dev roles', () => {
      resetResearchExecutionSessionForTest({ sessionId: 'boot:session-a' });
      expect(resolveCurrentResearchExecutionSessionId(3, { NODE_ENV: 'development', AI_PROCESS_ROLE: 'combined' })).toBe('boot:session-a');
      expect(resolveCurrentResearchExecutionSessionId(3, {
        NODE_ENV: 'development',
        AI_PROCESS_ROLE: 'combined',
        NEXEDU_RESEARCH_EXECUTION_SESSION_ID: 'shared-release-2026-12-01',
      })).toBe('shared-release-2026-12-01');
      expect(resolveCurrentResearchExecutionSessionId(7, { NODE_ENV: 'production', AI_PROCESS_ROLE: 'worker' })).toBe('gen:7');
      expect(resolveCurrentResearchExecutionSessionId(7, { NODE_ENV: 'production', AI_PROCESS_ROLE: 'api' })).toBe('gen:7');
    });

    it('allows retry within same execution session and <=30m, but rejects restarted session, missing V2 session, and >30m from admission', () => {
      const nowMs = Date.now();
      const activeSession = 'boot:session-current';
      const activeJournal = createInitialLangGraphQualityJournalV2(1, new Date(nowMs).toISOString(), 'deepseek', activeSession);

      expect(evaluateResearchExecutionSessionAndWindow({
        acceptedAt: new Date(nowMs - 10 * 60_000),
        nowMs,
        usageJournal: activeJournal,
        currentExecutionSessionId: activeSession,
      })).toEqual({ allowed: true });

      expect(evaluateResearchExecutionSessionAndWindow({
        acceptedAt: new Date(nowMs - 5 * 60_000),
        nowMs,
        usageJournal: activeJournal,
        currentExecutionSessionId: 'boot:session-after-restart',
      })).toEqual({ allowed: false, reason: 'RESEARCH_EXECUTION_SESSION_STALE' });

      const historicalJournalWithoutSession = { ...activeJournal } as Record<string, unknown>;
      delete historicalJournalWithoutSession.executionSessionId;
      expect(evaluateResearchExecutionSessionAndWindow({
        acceptedAt: new Date(nowMs - 5 * 60_000),
        nowMs,
        usageJournal: historicalJournalWithoutSession,
        currentExecutionSessionId: activeSession,
      })).toEqual({ allowed: false, reason: 'RESEARCH_EXECUTION_SESSION_STALE' });

      expect(evaluateResearchExecutionSessionAndWindow({
        acceptedAt: new Date(nowMs - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 1_000),
        nowMs,
        usageJournal: activeJournal,
        currentExecutionSessionId: activeSession,
      })).toEqual({ allowed: false, reason: 'RESEARCH_DISPATCH_WINDOW_EXPIRED' });
    });

    it('blocks stale-session and >30m Research tasks in claim() and reconcileResearchRunOutbox() while holding unresolved UNKNOWN/RESERVED dispatches', async () => {
      setResearchExecutionSessionIdForTest('boot:restarted-session');
      const now = new Date();
      const taskId = randomUUID();
      const job: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: taskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-deepseek-v1',
        expiresAt: new Date(now.getTime() + 20 * 60_000).toISOString(),
      };
      const staleJournal = createInitialLangGraphQualityJournalV2(1, now.toISOString(), 'deepseek', 'boot:prior-session');

      // 1) claim() expires stale-session task cleanly with zero unresolved dispatch
      const taskUpdates: Array<Record<string, unknown>> = [];
      const claimPrisma = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => ({
                id: taskId,
                ownerId: 'owner-1',
                requestId: randomUUID(),
                status: 'QUEUED',
                phase: 'QUEUED',
                revision: 1,
                backgroundRevision: 1,
                writerGeneration: 1,
                workflowEpoch: 1,
                leaseToken: 0,
                leaseUntil: null,
                acceptedAt: new Date(now.getTime() - 2 * 60_000),
                deadlineAt: new Date(now.getTime() + 20 * 60_000),
                handoffStatus: 'NONE',
                usageJournal: staleJournal,
              })),
              updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
                taskUpdates.push(args.data);
                return { count: 1 };
              }),
            },
            aiProviderRequest: { findMany: vi.fn(async () => []) },
          }),
        ),
      };
      const taskSvc = new ResearchTaskService(claimPrisma as never);
      const claimRes = await taskSvc.claim(taskId, job);
      expect(claimRes).toEqual({ kind: 'STALE_TERMINAL', reason: 'RESEARCH_EXECUTION_SESSION_STALE' });
      expect(taskUpdates[0]).toMatchObject({ status: 'EXPIRED', reason: 'EXECUTION_SESSION_EXPIRED' });

      // 2) claim() holds HOLD_UNRESOLVED (does NOT overwrite task) when stale-session task has RESERVED/UNKNOWN provider dispatch
      const reqId = randomUUID();
      const unresolvedJournal = {
        ...staleJournal,
        steps: {
          'plan-1': {
            stepId: 'plan-1',
            phase: 'PLAN',
            status: 'BLOCKED_UNKNOWN',
            basisHash: 'a'.repeat(64),
            attemptIds: [reqId],
          },
        },
      };
      const findManySpy = vi.fn(async () => [{ requestId: reqId, status: 'ADMITTED', attempts: [{ dispatchState: 'RESERVED' }] }]);
      expect(await hasUnresolvedResearchProviderDispatch({ aiProviderRequest: { findMany: findManySpy } }, unresolvedJournal)).toBe(true);
      expect(findManySpy).toHaveBeenCalledTimes(1);

      const holdUpdates: Array<Record<string, unknown>> = [];
      const holdClaimPrisma = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $queryRaw: vi.fn(async () => []),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => ({
                id: taskId,
                ownerId: 'owner-1',
                requestId: randomUUID(),
                status: 'PLANNING',
                phase: 'PLANNING',
                revision: 2,
                backgroundRevision: 1,
                writerGeneration: 1,
                workflowEpoch: 1,
                leaseToken: 1,
                leaseUntil: null,
                acceptedAt: new Date(now.getTime() - 2 * 60_000),
                deadlineAt: new Date(now.getTime() + 20 * 60_000),
                handoffStatus: 'NONE',
                usageJournal: unresolvedJournal,
              })),
              updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
                holdUpdates.push(args.data);
                return { count: 1 };
              }),
            },
            aiProviderRequest: { findMany: findManySpy },
          }),
        ),
      };
      const holdTaskSvc = new ResearchTaskService(holdClaimPrisma as never);
      expect(await holdTaskSvc.claim(taskId, job)).toEqual({ kind: 'RECOVERY_REQUIRED', reason: 'HOLD_UNRESOLVED' });
      expect(holdUpdates).toHaveLength(0);

      // 3) reconcileResearchRunOutbox marks >30m task EXPIRED/COMPLETE even if deadlineAt/expiresAt are in the future
      const outboxUpdates: Array<Record<string, unknown>> = [];
      const sameSessionJournal = createInitialLangGraphQualityJournalV2(1, now.toISOString(), 'deepseek', 'boot:restarted-session');
      const reconcileOutcome = await reconcileResearchRunOutbox({
        $queryRaw: vi.fn(async () => []),
        aiAgentJobOutbox: {
          findUnique: vi.fn(async () => ({
            id: job.jobId,
            schemaVersion: 3,
            status: 'V3',
            deliveryRevision: 1,
            deliveryState: 'CLAIMED',
            boundLeaseToken: 1,
            executionAttempts: 0,
            job,
          })),
          update: vi.fn(async (args: { data: Record<string, unknown> }) => {
            outboxUpdates.push(args.data);
            return {};
          }),
        },
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            acceptedAt: new Date(now.getTime() - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 5_000),
            writerGeneration: 1,
            backgroundRevision: 1,
            workflowEpoch: 1,
            revision: 2,
            leaseToken: 1,
            leaseUntil: null,
            deadlineAt: new Date(now.getTime() + 10 * 60_000),
            handoffStatus: 'NONE',
            usageJournal: sameSessionJournal,
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        aiProviderRequest: { findMany: vi.fn(async () => []) },
      }, { job, now, mode: 'AFTER_RUN', expectedLeaseToken: 1 });
      expect(reconcileOutcome).toBe('COMPLETED');
      expect(outboxUpdates[0]).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'RESEARCH_DISPATCH_WINDOW_EXPIRED' });
    });

    it('sweeps stale CLAIMED Research outbox rows scoped to Development operational session and skips publishing stale-session tasks in dispatcher', async () => {
      setResearchExecutionSessionIdForTest('boot:after-restart');
      const now = new Date();
      const inScopeTaskId = randomUUID();
      const outOfScopeTaskId = randomUUID();
      const inScopeJob: AiBackgroundJobV3 = {
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'RUN_RESEARCH',
        targetId: inScopeTaskId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-deepseek-v1',
        expiresAt: new Date(now.getTime() + 15 * 60_000).toISOString(),
      };
      const outOfScopeJob: AiBackgroundJobV3 = {
        ...inScopeJob,
        jobId: randomUUID(),
        targetId: outOfScopeTaskId,
      };
      const staleJournal = createInitialLangGraphQualityJournalV2(1, now.toISOString(), 'deepseek', 'boot:before-restart');
      const sweptOutboxIds: string[] = [];
      const recoveryPrisma: any = {
        aiAgentJobOutbox: {
          findMany: vi.fn(async () => [
            { id: inScopeJob.jobId, schemaVersion: 3, status: 'V3', deliveryRevision: 1, deliveryState: 'CLAIMED', boundLeaseToken: 1, job: inScopeJob },
            { id: outOfScopeJob.jobId, schemaVersion: 3, status: 'V3', deliveryRevision: 1, deliveryState: 'CLAIMED', boundLeaseToken: 1, job: outOfScopeJob },
          ]),
          findUnique: vi.fn(async ({ where }: any) => (
            where.id === inScopeJob.jobId
              ? { id: inScopeJob.jobId, schemaVersion: 3, status: 'V3', deliveryRevision: 1, deliveryState: 'CLAIMED', boundLeaseToken: 1, executionAttempts: 0, job: inScopeJob }
              : null
          )),
          update: vi.fn(async ({ where }: any) => {
            sweptOutboxIds.push(where.id);
            return {};
          }),
        },
        researchTask: {
          findUnique: vi.fn(async ({ where }: any) => (
            where.id === inScopeTaskId
              ? {
                  id: inScopeTaskId,
                  ownerId: 'dev-owner',
                  status: 'PLANNING',
                  acceptedAt: new Date(now.getTime() - 60_000),
                  writerGeneration: 1,
                  backgroundRevision: 1,
                  workflowEpoch: 1,
                  revision: 2,
                  leaseToken: 1,
                  leaseUntil: new Date(now.getTime() - 5_000),
                  deadlineAt: new Date(now.getTime() + 15 * 60_000),
                  handoffStatus: 'NONE',
                  usageJournal: staleJournal,
                }
              : { id: outOfScopeTaskId, ownerId: 'other-owner', acceptedAt: new Date(now.getTime() - 60_000) }
          )),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        aiProviderRequest: { findMany: vi.fn(async () => []) },
        $queryRaw: vi.fn(async () => []),
        $transaction: vi.fn(async (cb: (tx: any) => Promise<unknown>) => cb(recoveryPrisma)),
      };
      const recovery = new BackgroundJobRecoveryService(recoveryPrisma, {} as never, {} as never, {} as never, {} as never);
      const session = {
        startsAt: now.getTime() - 10 * 60_000,
        allows: (actorId: string) => actorId === 'dev-owner',
      };
      const counts = await recovery.sweepStaleResearchBindings(now, 100, session);
      expect(counts.completed).toBe(1);
      expect(sweptOutboxIds).toEqual([inScopeJob.jobId]);

      // Dispatcher targetDisposition returns RESEARCH_EXECUTION_SESSION_STALE without publishing to Kafka
      const publisher = vi.fn(async () => undefined);
      const dispatcher = new BackgroundJobDispatcherService(recoveryPrisma, publisher, undefined, 'combined', recovery);
      const disposition = await (dispatcher as any).targetDisposition(inScopeJob);
      expect(disposition).toBe('RESEARCH_EXECUTION_SESSION_STALE');
      expect(publisher).not.toHaveBeenCalled();
    });
  });
});
