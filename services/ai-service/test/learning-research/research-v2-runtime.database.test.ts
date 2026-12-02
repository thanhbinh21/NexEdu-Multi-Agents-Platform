import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getEncoding } from 'js-tiktoken';
import { initCache, getCacheClient } from '@lms/cache';
import {
  RESEARCH_QUALITY_BOUNDS_V3,
  AI_REQUEST_MAX_BYTES,
  type AiBackgroundJobV3,
  type AiCapabilityRequest,
  type ResearchEvidenceV1,
  type ResearchPlanV2,
  type ResearchResultV1,
} from '@lms/types';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../src/agent-core/policies/ai-policy.js';
import { OpenAiCompatibleProviderAdapter } from '../../src/infrastructure/llm/openai-compatible-provider.js';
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
const researchTextTokenizer = getEncoding('o200k_base');
const deepSeekTextProfile = loadDeepSeekServingProfile({ capability: 'research-text', configured: true,
  maxPromptBytes: 256_000, maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile, true,
{ NODE_ENV: 'development', DEEPSEEK_API_KEY: 'synthetic-key', DEEPSEEK_BASE_URL: 'https://gateway.example.net/v1',
  DEEPSEEK_MODEL: 'deepseek-v4-flash' })!;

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

  it.each([false, true])('persists WAIT_CAPACITY and readback with quality=%s, Redis permits and cancel-wins', async quality => {
    const ownerId = `wp5-runtime-${randomUUID()}`;
    const prevV2 = process.env.NEXEDU_RESEARCH_V2_ENABLED;
    const prevGraph = process.env.NEXEDU_RESEARCH_GRAPH_ENABLED;
    const prevQuality = process.env.NEXEDU_RESEARCH_QUALITY_ENABLED;
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NEXEDU_RESEARCH_V2_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_QUALITY_ENABLED = String(quality);
    process.env.NODE_ENV = 'development';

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
    if (quality) {
      plan.outputProfile = { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false };
      plan.brief = { version: 1, objective: 'Verify PostgreSQL transaction and failover behavior', audience: 'An engineer', language: 'en', scope: 'PostgreSQL 16.4', exclusions: [], assumptions: [],
        deliverables: [{ deliverableId: 'report', title: 'Verified report' }],
        goals: plan.subQuestions.map(question => ({ goalId: question.questionId, question: question.question, priority: 'CORE', answerCriteria: ['Explain the documented behavior'], evidenceNeeds: ['Official manual'], deliverableIds: ['report'] })),
        queryPlan: [{ queryId: 'query-1', goalIds: ['q1', 'q2'], query: plan.queries[0]!, publisherFamilies: ['postgresql-docs'], purpose: 'capability' }] };
    }
    const longReportBody = 'The log is safe, and data can be read. '.repeat(543);
    const longReportText = `# Verified PostgreSQL behavior\n\n## [q1] ACID durability\n${longReportBody}[ev-rt-1]\n\n## [q2] Replication failover\n${longReportBody}[ev-rt-2]`;
    const longReportTokenCount = researchTextTokenizer.encode(longReportText).length;
    if (quality) {
      expect(longReportText.length).toBeLessThanOrEqual(48_000);
      expect(longReportTokenCount).toBe(11_985);
      expect(longReportTokenCount).toBeLessThanOrEqual(RESEARCH_QUALITY_BOUNDS_V3.synthOutputTokens);
    }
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
          optionName: 'PostgreSQL 16.4 failover replication',
          criteria: [{ criterion: 'Failover replication', assessment: 'Verified PostgreSQL 16.4 logical replication slots and failover state', rating: 'STRONG' }],
          bestFor: 'PostgreSQL logical replication failover',
          limitations: 'Validate the failover drill before deployment',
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
    const reviewDraftTexts: string[] = [];
    const groqAdapter = new OpenAiCompatibleProviderAdapter();
    let planExtraction: ReturnType<OpenAiCompatibleProviderAdapter['extract']> | undefined;
    const capabilityStub: any = {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        authorityActive: true,
        anyAvailable: true,
        routes: [{ provider: 'deepseek', capacityState: 'AVAILABLE', reason: 'READY', profile: { enabled: true, configured: true,
          provider: 'deepseek', logicalModelId: 'deepseek-v4-flash', profileVersion: 'research-deepseek-runtime-fixture-v1',
          termsVersion: 'research-runtime-fixture-terms-v1' } }],
      })),
      submitResearchV2Step: vi.fn(async (_caller: string, req: Record<string, any>) => {
        let synthExtraction: ReturnType<OpenAiCompatibleProviderAdapter['extract']> | undefined;
        if (quality && req.inputSchema === 'research.review.v1') {
          reviewDraftTexts.push(req.input?.draftText);
          const prepared = groqAdapter.prepare(req as AiCapabilityRequest, deepSeekTextProfile);
          const reviewPayload = JSON.parse(prepared.canonicalStep!.userPayloadText) as { draftText?: string };
          expect(reviewPayload.draftText).toBe(longReportText);
          expect(Buffer.byteLength(prepared.countTokensBody, 'utf8')).toBeLessThanOrEqual(deepSeekTextProfile.maxPromptBytes);
          expect(Buffer.byteLength(prepared.generationBody, 'utf8')).toBeLessThanOrEqual(AI_REQUEST_MAX_BYTES);
        }
        if (triggerWait && req.inputSchema === 'research.synthesize.v2') {
          triggerWait = false;
          return {
            kind: 'WAIT_CAPACITY' as const,
            retryAtMs: Date.now() + 31_000,
            dimension: 'PROVIDER_RPM',
            intentConsumed: false,
          };
        }
        if (quality && req.inputSchema === 'research.synthesize.v2') {
          const request = req as AiCapabilityRequest;
          const prepared = groqAdapter.prepare(request, deepSeekTextProfile);
          expect(prepared.maxOutputTokens).toBe(RESEARCH_QUALITY_BOUNDS_V3.synthOutputTokens);
          synthExtraction = groqAdapter.extract(request, deepSeekTextProfile, prepared, {
            id: req.requestId,
            model: deepSeekTextProfile.model,
            choices: [{ finish_reason: 'stop', message: { content: longReportText } }],
            usage: { prompt_tokens: 700, completion_tokens: longReportTokenCount, prompt_tokens_details: { cached_tokens: 200 } },
          });
          expect((synthExtraction.result as { reportText?: string }).reportText).toBe(longReportText);
        }
        return {
          kind: 'SETTLED' as const,
          provider: 'deepseek' as const,
          model: 'deepseek-v4-flash',
          view: {
            requestId: req.requestId,
            purpose: 'research-text',
            status: 'SETTLED',
            usage: synthExtraction
              ? { ...synthExtraction.usage, cachedTokens: synthExtraction.tokenDetails?.cachedTokens ?? 0 }
              : { inputTokens: 700, outputTokens: 250, cachedTokens: 200 },
            result: req.inputSchema === 'research.plan.v2' ? plan
              : quality && req.inputSchema === 'research.review.v1' ? { review: { version: 1, action: 'ACCEPT', issues: [], unsupportedAssertionIds: [], safeAssertionIds: ['section-q1', 'section-q2'], researchGaps: [],
                criteria: evidence.map((_, index) => ({ goalId: `q${index + 1}`, criterionId: `q${index + 1}:criterion-1`, verdict: 'ANSWERED', assertionIds: [`section-q${index + 1}`] })) } }
              : synthExtraction ? synthExtraction.result
              : req.inputSchema === 'research.analyze.v2' ? {
                stepId: req.input.stepId, phase: 'ANALYZE', basisHash: req.input.basisHash, questionIds: ['q1', 'q2'],
                claims: evidence.map((item, index) => ({ claimId: `runtime-claim-${index}`, questionId: `q${index + 1}`,
                  statement: item.excerpt, status: 'SUPPORTED', evidenceIds: [item.evidenceId], locators: [item.locator],
                  scopeOrVersion: '16.4', contradictions: [], limitations: [] })), coverage: { q1: 'COVERED', q2: 'COVERED' },
                limitations: [], validatedAt: new Date().toISOString(), provider: 'deepseek', model: 'deepseek-v4-flash', effort: 'LOW',
                ...(quality ? { goalAssessments: evidence.map((item, index) => ({ goalId: `q${index + 1}`, criteria: [{ criterionId: `q${index + 1}:criterion-1`, state: 'ANSWERED', evidenceIds: [item.evidenceId], claimIds: [`runtime-claim-${index}`] }], anchors: [], contradictions: [] })) } : {}),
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
      const admitted = await prisma.researchTask.findUniqueOrThrow({ where: { id: createdView.id } });
      expect((admitted.usageJournal as any).qualityVersion).toBe(quality ? 1 : undefined);
      if (quality) expect((admitted.usageJournal as any).boundsVersion).toBe('research-quality-bounds-v4');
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
        expect(pgFinal?.status, JSON.stringify({reason:pgFinal?.reason, coverage:(pgFinal?.usageJournal as any)?.quality?.goalCoverage, candidateStatus:(pgFinal?.usageJournal as any)?.resultCandidate?.status})).toBe('COMPLETED');
        let viewFinal = toResearchView(pgFinal!);
        if (quality) {
          expect((pgFinal?.usageJournal as any).quality.contentVersion).toBe(1);
          const persistedReportText = longReportText.replace('[ev-rt-1]', '[1]').replace('[ev-rt-2]', '[2]');
          const serializedJournal = JSON.stringify(pgFinal?.usageJournal);
          expect(reviewDraftTexts).toEqual([]);
          expect((pgFinal?.usageJournal as any).quality.finalizationVersion).toBe(1);
          expect(capabilityStub.submitResearchV2Step.mock.calls.filter(([, req]: any[]) => req.inputSchema === 'research.synthesize.v2')).toHaveLength(2);
          expect((pgFinal?.usageJournal as any).quality.drafts).toContainEqual(expect.objectContaining({ reportText: longReportText }));
          expect((pgFinal?.result as ResearchResultV1).reportText).toBe(persistedReportText);
          expect(viewFinal.result?.reportText).toBe(persistedReportText);
          expect(viewFinal.result).not.toHaveProperty('reportDocument');
          expect(serializedJournal).toBeDefined();
          expect(() => JSON.parse(serializedJournal!)).not.toThrow();
          expect(Buffer.byteLength(serializedJournal!, 'utf8')).toBeLessThanOrEqual(RESEARCH_QUALITY_BOUNDS_V3.maxJournalBytes);
        }
        expect(viewFinal.result?.status).toBe('COMPLETE');
        expect(viewFinal.executionState).toBe('TERMINAL');
        if (!quality) {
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
        }
        expect(getCacheClient()).toBeTruthy();
      } finally {
        if (activePermit) await permitStore.release(activePermit, 'RESEARCH').catch(() => undefined);
      }
    } finally {
      if (prevV2 === undefined) delete process.env.NEXEDU_RESEARCH_V2_ENABLED;
      else process.env.NEXEDU_RESEARCH_V2_ENABLED = prevV2;
      if (prevGraph === undefined) delete process.env.NEXEDU_RESEARCH_GRAPH_ENABLED;
      else process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = prevGraph;
      if (prevQuality === undefined) delete process.env.NEXEDU_RESEARCH_QUALITY_ENABLED;
      else process.env.NEXEDU_RESEARCH_QUALITY_ENABLED = prevQuality;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
    }
  }, 30_000);
});
