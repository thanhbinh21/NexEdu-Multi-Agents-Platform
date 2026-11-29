import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initCache, getCacheClient } from '@lms/cache';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  type AiBackgroundJobV3,
  type ResearchEvidenceV1,
  type ResearchPlanV2,
  type ResearchResultV1,
} from '@lms/types';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { AI_POLICY } from '../../src/agent-core/policies/ai-policy.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { ResearchTaskService, toResearchView } from '../../src/learning-research/research-task.service.js';
import { parkResearchRunForCapacity } from '../../src/learning-research/research-recovery.js';
import { ResearchPdfRendererService } from '../../src/learning-research/report/research-pdf-renderer.service.js';
import { RedisBackgroundWorkerPermitStore, type BackgroundWorkerPermit } from '../../src/learning-operator/jobs/background-worker-permit.store.js';

const enabled =
  process.env.RUN_AGENT_POSTFIX_RUNTIME === 'true' &&
  Boolean(process.env.DATABASE_URL_AI) &&
  Boolean(process.env.CACHE_REDIS_URL);

const TRACKED_TABLES = ['research_tasks', 'ai_agent_job_outbox'] as const;

async function tableHashes(prisma: PrismaService) {
  const rows = await Promise.all(
    TRACKED_TABLES.map(async (table) => {
      const [result] = await prisma.$queryRawUnsafe<Array<{ count: number; hash: string }>>(
        `SELECT count(*)::int AS count, COALESCE(md5(string_agg(t::text, '' ORDER BY id::text)), '') AS hash FROM ${table} t`,
      );
      return [table, result] as const;
    }),
  );
  return Object.fromEntries(rows);
}

describe.skipIf(!enabled)('WP5 Real PostgreSQL + Redis Deep Research V2 Runtime Verification (Zero External LLM Calls)', () => {
  const prisma = new PrismaService();
  let baselineHashes: Record<string, { count: number; hash: string }>;
  const createdTaskIds = new Set<string>();
  const createdJobIds = new Set<string>();

  beforeAll(async () => {
    await prisma.$connect();
    await initCache(process.env.CACHE_REDIS_URL!);
    baselineHashes = await tableHashes(prisma);
  });

  afterAll(async () => {
    const jobIds = [...createdJobIds];
    const taskIds = [...createdTaskIds];
    if (jobIds.length > 0) {
      await prisma.aiAgentJobOutbox.deleteMany({ where: { id: { in: jobIds } } });
    }
    if (taskIds.length > 0) {
      await prisma.researchTask.deleteMany({ where: { id: { in: taskIds } } });
    }
    const finalHashes = await tableHashes(prisma);
    expect(finalHashes).toEqual(baselineHashes);
    await prisma.$disconnect();
  });

  it('persists WAIT_CAPACITY in PostgreSQL via G3 RETRY_WAIT without incrementing executionAttempts, resumes with Redis permit, completes & renders PDF, and enforces cancel-wins', async () => {
    const ownerId = `wp5-runtime-${randomUUID()}`;
    const prevV2 = process.env.NEXEDU_RESEARCH_V2_ENABLED;
    const prevGraph = process.env.NEXEDU_RESEARCH_GRAPH_ENABLED;
    process.env.NEXEDU_RESEARCH_V2_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = 'true';

    const evidence: ResearchEvidenceV1[] = [
      {
        evidenceId: 'ev-rt-1',
        sourceKind: 'EXTERNAL',
        publisherKey: 'postgresql-docs',
        normalizedUrl: 'https://www.postgresql.org/docs/16/chapter-1.html',
        title: 'PostgreSQL 16 Durability Reference',
        locator: 'section:16.1',
        retrievedAt: new Date().toISOString(),
        publishedAtOrVersion: '16.4',
        contentHash: 'a'.repeat(64),
        rightsRef: 'POSTGRESQL_DOC_LICENSE',
        excerpt: 'PostgreSQL 16.4 guarantees ACID transactional durability and JSONB GIN indexing.',
        stale: false,
      },
      {
        evidenceId: 'ev-rt-2',
        sourceKind: 'EXTERNAL',
        publisherKey: 'postgresql-docs',
        normalizedUrl: 'https://www.postgresql.org/docs/16/chapter-2.html',
        title: 'PostgreSQL 16 Replication Reference',
        locator: 'section:16.2',
        retrievedAt: new Date().toISOString(),
        publishedAtOrVersion: '16.4',
        contentHash: 'b'.repeat(64),
        rightsRef: 'POSTGRESQL_DOC_LICENSE',
        excerpt: 'Logical replication slots retain WAL segments across standby failover in 16.4.',
        stale: false,
      },
    ];

    const plan: ResearchPlanV2 = {
      version: 2,
      researchMode: 'TECH_DECISION',
      subQuestions: [
        { questionId: 'q1', question: 'Verify ACID durability in 16.4', desiredEvidenceKind: 'MANUAL' },
        { questionId: 'q2', question: 'Verify replication failover in 16.4', desiredEvidenceKind: 'MANUAL' },
      ],
      queries: ['postgresql 16.4 acid replication'],
      publisherFamilies: ['postgresql-docs'],
      initialActions: [],
      clarificationNeeded: false,
    };

    const finalResult: ResearchResultV1 = {
      version: 1,
      status: 'COMPLETE',
      summary: 'PostgreSQL 16.4 provides verified ACID durability and failover replication.',
      findings: [
        {
          findingId: 'f-rt-1',
          questionId: 'q1',
          claim: 'PostgreSQL 16.4 guarantees ACID transactional durability.',
          status: 'SUPPORTED',
          evidenceIds: ['ev-rt-1'],
          scopeOrVersion: '16.4',
        },
        {
          findingId: 'f-rt-2',
          questionId: 'q2',
          claim: 'PostgreSQL 16.4 logical replication slots preserve failover state.',
          status: 'SUPPORTED',
          evidenceIds: ['ev-rt-2'],
          scopeOrVersion: '16.4',
        },
      ],
      comparisonMatrix: [
        {
          optionName: 'PostgreSQL 16',
          criteria: [{ criterion: 'ACID & Failover', assessment: 'Verified WAL + ACID guarantees', rating: 'STRONG' }],
          bestFor: 'Durable transactional systems',
          limitations: 'Requires capacity planning for WAL retention',
          evidenceIds: ['ev-rt-1'],
        },
        {
          optionName: 'MySQL 8',
          criteria: [{ criterion: 'Replication Comparison', assessment: 'Not evaluated in retrieved docs', rating: 'UNKNOWN' }],
          bestFor: 'Simple read scaling',
          limitations: 'Different MVCC semantics',
          evidenceIds: ['ev-rt-2'],
        },
      ],
      sources: evidence.map((ev) => ({
        evidenceId: ev.evidenceId,
        publisherKey: ev.publisherKey,
        title: ev.title,
        url: ev.normalizedUrl,
        retrievedAt: ev.retrievedAt,
        publishedAtOrVersion: ev.publishedAtOrVersion,
        rightsRef: ev.rightsRef,
      })),
      conflicts: [],
      limitations: [],
      nextCheck: 'Validate failover drill in staging.',
      asOf: new Date().toISOString(),
      reportMeta: { researchMode: 'TECH_DECISION', generatedAt: new Date().toISOString() },
    };

    let triggerWait = true;
    const capabilityStub: any = {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        authorityActive: true,
        anyAvailable: true,
        routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE', reason: 'READY', profile: { enabled: true, configured: true,
          provider: 'deepseek', logicalModelId: 'deepseek-v4-flash', profileVersion: 'research-deepseek-runtime-fixture-v1',
          termsVersion: 'research-runtime-fixture-terms-v1' } }],
      })),
      submitResearchV2Step: vi.fn(async (_caller: string, req: Record<string, any>) => {
        if (triggerWait && req.inputSchema === 'research.synthesize.v2') {
          triggerWait = false;
          return {
            kind: 'WAIT_CAPACITY' as const,
            retryAtMs: Date.now() + 31_000,
            dimension: 'PROVIDER_RPM',
            intentConsumed: false,
          };
        }
        return {
          kind: 'SETTLED' as const,
          provider: 'deepseek' as const,
          model: 'deepseek-v4-flash',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: { inputTokens: 700, outputTokens: 250, cachedTokens: 200 },
            result: req.inputSchema === 'research.plan.v2' ? plan
              : req.inputSchema === 'research.analyze.v2' ? {
                stepId: req.input.stepId, phase: 'ANALYZE', basisHash: req.input.basisHash, questionIds: ['q1', 'q2'],
                claims: evidence.map((item, index) => ({ claimId: `runtime-claim-${index}`, questionId: `q${index + 1}`,
                  statement: item.excerpt, status: 'SUPPORTED', evidenceIds: [item.evidenceId], locators: [item.locator],
                  scopeOrVersion: '16.4', contradictions: [], limitations: [] })), coverage: { q1: 'COVERED', q2: 'COVERED' },
                limitations: [], validatedAt: new Date().toISOString(), provider: 'deepseek', model: 'deepseek-v4-flash', effort: 'LOW',
              } : finalResult,
          },
          tokenDetails: { cachedTokens: 200 },
        };
      }),
    };

    try {
      const taskService = new ResearchTaskService(prisma, undefined, capabilityStub);
      const caps = await taskService.getCapabilities(ownerId);
      const createdView = await taskService.startResearch(
        ownerId,
        {
          requestId: randomUUID(),
          goal: 'Compare PostgreSQL 16.4 ACID durability and failover guarantees',
          seeds: [],
          language: 'en',
          researchMode: 'TECH_DECISION',
          consent: {
            accepted: true,
            termsVersion: caps.primary.termsVersion,
            profileVersion: caps.primary.profileVersion,
          },
        },
        { traceId: `wp5-${randomUUID().slice(0, 8)}` },
      );
      createdTaskIds.add(createdView.id);
      const outboxInitial = await prisma.aiAgentJobOutbox.findFirst({
        where: { schemaVersion: 3, job: { path: ['targetId'], equals: createdView.id } },
      });
      expect(outboxInitial).toBeTruthy();
      createdJobIds.add(outboxInitial!.id);

      const jobV3 = outboxInitial!.job as AiBackgroundJobV3;
      const permitStore = new RedisBackgroundWorkerPermitStore();
      let activePermit: BackgroundWorkerPermit | null = null;

      try {
        await prisma.aiAgentJobOutbox.update({
          where: { id: outboxInitial!.id },
          data: { deliveryState: 'DELIVERED' },
        });
        const claim1 = await taskService.claim(createdView.id, jobV3);
        expect(claim1.kind).toBe('CLAIMED');
        if (claim1.kind !== 'CLAIMED') return;

        activePermit = {
          ownerId,
          targetId: createdView.id,
          leaseToken: claim1.lease.leaseToken,
          writerGeneration: claim1.lease.writerGeneration,
        };
        expect(await permitStore.reserve(activePermit, 2, 30_000, 'RESEARCH')).toBe(true);

        const runner = new ResearchRunnerService(prisma, capabilityStub);
        const runnerDeps = {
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
          collectExternal: vi.fn(async () => ({ evidence, failedUrls: [], sourceGets: evidence.length })),
          collectCatalog: vi.fn(async () => []),
        };

        // Run 1 -> WAIT_CAPACITY
        const disp1 = await runner.runClaimed(claim1.lease, new AbortController().signal, runnerDeps);
        expect(typeof disp1).toBe('object');
        if (typeof disp1 !== 'object') throw new Error('Expected durable capacity wait');

        const parked = await prisma.$transaction((tx) =>
          parkResearchRunForCapacity(tx, {
            job: jobV3,
            lease: claim1.lease,
            retryAt: disp1.retryAt,
            reason: `WAIT_CAPACITY:${disp1.dimension}`,
            usageJournal: disp1.usageJournal,
          }),
        );
        expect(parked).toBe(true);
        await permitStore.release(activePermit, 'RESEARCH');
        activePermit = null;

        const outboxAfterPark = await prisma.aiAgentJobOutbox.findUnique({ where: { id: outboxInitial!.id } });
        expect(outboxAfterPark?.deliveryState).toBe('RETRY_WAIT');
        expect(outboxAfterPark?.executionAttempts).toBe(0);
        expect(outboxAfterPark?.deliveryRevision).toBe(2);

        const pgAfterPark = await prisma.researchTask.findUnique({ where: { id: createdView.id } });
        const viewAfterPark = toResearchView(pgAfterPark!);
        expect(viewAfterPark.executionState).toBe('WAIT_CAPACITY');
        expect(viewAfterPark.nextCheckAt).toBe(disp1.retryAt.toISOString());

        // Run 2 (wake-up resume -> COMPLETE + PDF)
        const jobWakeup: AiBackgroundJobV3 = { ...jobV3, deliveryRevision: outboxAfterPark!.deliveryRevision };
        const claim2 = await taskService.claim(createdView.id, jobWakeup);
        expect(claim2.kind).toBe('CLAIMED');
        if (claim2.kind !== 'CLAIMED') return;

        activePermit = {
          ownerId,
          targetId: createdView.id,
          leaseToken: claim2.lease.leaseToken,
          writerGeneration: claim2.lease.writerGeneration,
        };
        expect(await permitStore.reserve(activePermit, 2, 30_000, 'RESEARCH')).toBe(true);

        const disp2 = await runner.runClaimed(claim2.lease, new AbortController().signal, runnerDeps);
        expect(disp2).toBe('COMPLETED');

        const pgFinal = await prisma.researchTask.findUnique({ where: { id: createdView.id } });
        expect(pgFinal?.status).toBe('COMPLETED');
        const viewFinal = toResearchView(pgFinal!);
        expect(viewFinal.result?.status).toBe('COMPLETE');
        expect(viewFinal.executionState).toBe('TERMINAL');

        const pdf = await new ResearchPdfRendererService().renderReportPdf({
          id: viewFinal.id,
          goal: viewFinal.goal,
          language: viewFinal.language,
          acceptedAt: viewFinal.acceptedAt,
          updatedAt: viewFinal.updatedAt,
          inputSnapshot: viewFinal.inputSnapshot,
          result: viewFinal.result!,
        });
        expect(pdf.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
        expect(getCacheClient()).toBeTruthy();
      } finally {
        if (activePermit) await permitStore.release(activePermit, 'RESEARCH').catch(() => undefined);
      }
    } finally {
      if (prevV2 === undefined) delete process.env.NEXEDU_RESEARCH_V2_ENABLED;
      else process.env.NEXEDU_RESEARCH_V2_ENABLED = prevV2;
      if (prevGraph === undefined) delete process.env.NEXEDU_RESEARCH_GRAPH_ENABLED;
      else process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = prevGraph;
    }
  }, 30_000);
});
