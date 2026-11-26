import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_GRAPH_BOUNDS,
  type ResearchEvidenceV1,
  type ResearchResultV1,
} from '@lms/types';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import type { Prisma } from '../../src/generated/prisma/index.js';
import { ResearchGraphService } from '../../src/learning-research/research-graph.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { createInitialLangGraphJournal } from '../../src/learning-research/research-task.service.js';
import { parseResearchStudyGrant } from '../../src/qualification/research-study-grant.js';
import { canonicalHash } from '../../src/qualification/research-study-capture.js';
import {
  materializeStudyOutputs,
  scoreStudyOutputs,
} from '../../src/qualification/research-study-replay.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';

const BASE_TIME = '2026-11-24T10:00:00Z';
const ROUTE = {
  model: 'gemini-3.5-flash-lite' as const,
  projectId: 'nexedu-dev-test',
  profileVersion: 'study-profile-v1',
  termsVersion: 'study-terms-v1',
};

function makeInMemoryDb(taskRow: any) {
  const requests: any[] = [];
  const attempts: any[] = [];
  const usage: any[] = [];

  const db: any = {
    $transaction: async (work: (tx: any) => Promise<unknown>) => work(db),
    $queryRaw: vi.fn(async () => [{ ok: 1 }]),
    $executeRaw: vi.fn(async () => 1),
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => ({
        generation: 1,
        state: 'ACTIVE',
        backgroundTransportLane: 'KAFKA',
        quotaCheckpoint: JSON.stringify({ version: 1, pools: {} }),
      })),
    },
    aiProviderRequest: {
      findFirst: vi.fn(async ({ where }: any) => requests.find((r) => where?.status?.in?.includes(r.status)) ?? null),
      findUnique: vi.fn(async ({ where }: any) => {
        const found = requests.find(
          (r) =>
            (where?.id && r.id === where.id) ||
            (where?.callerService_requestId &&
              r.callerService === where.callerService_requestId.callerService &&
              r.requestId === where.callerService_requestId.requestId),
        );
        return found ? { ...found, attempts: attempts.filter((a) => a.requestRowId === found.id) } : null;
      }),
      findMany: vi.fn(async () =>
        requests.map((r) => ({ ...r, attempts: attempts.filter((a) => a.requestRowId === r.id) })),
      ),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: randomUUID(), result: null, resultExpiresAt: null, ...data };
        requests.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = requests.find((r) => r.id === where.id);
        if (!row) throw new Error('missing request');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const r of requests) {
          if (r.id === where.id && (where.dispatchGeneration === undefined || r.dispatchGeneration === where.dispatchGeneration)) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      }),
    },
    aiProviderAttempt: {
      findFirst: vi.fn(async ({ where }: any) => attempts.find((a) => a.dispatchState === where?.dispatchState) ?? null),
      count: vi.fn(async ({ where }: any) => attempts.filter((a) => a.requestRowId === where.requestRowId).length),
      findMany: vi.fn(async ({ where }: any) =>
        attempts
          .filter((a) => !where?.requestRowId || a.requestRowId === where.requestRowId)
          .map((a) => ({ ...a, request: requests.find((r) => r.id === a.requestRowId) })),
      ),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: randomUUID(), ...data };
        attempts.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find((a) => a.id === where.id);
        if (!row) throw new Error('missing attempt');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find((a) => a.id === where.id);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderDailyUsage: {
      findUnique: vi.fn(async ({ where }: any) =>
        usage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey && u.day.getTime() === where.scopeKey_day.day.getTime()) ?? null,
      ),
      upsert: vi.fn(async ({ where, create }: any) => {
        let row = usage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey && u.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) {
          row = { reservedUsdMicros: 0n, actualUsdMicros: 0n, ...create };
          usage.push(row);
        }
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = usage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey && u.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) throw new Error('missing daily usage');
        for (const [key, value] of Object.entries(data)) {
          const change = value as { increment?: bigint; decrement?: bigint };
          if (change?.increment !== undefined) row[key] += change.increment;
          else if (change?.decrement !== undefined) row[key] -= change.decrement;
          else row[key] = value;
        }
        return row;
      }),
    },
    researchTask: {
      findMany: vi.fn(async ({ where }: any) =>
        where.ownerId === taskRow.ownerId && where.requestId.in.includes(taskRow.requestId)
          ? [{ id: taskRow.id }] : []),
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id && where.id === taskRow.id) return taskRow;
        if (
          where?.ownerId_requestId &&
          where.ownerId_requestId.ownerId === taskRow.ownerId &&
          where.ownerId_requestId.requestId === taskRow.requestId
        ) {
          return taskRow;
        }
        return null;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (where.id !== taskRow.id) return { count: 0 };
        if (where.workflowEpoch !== undefined && taskRow.workflowEpoch !== where.workflowEpoch) return { count: 0 };
        if (where.leaseToken !== undefined && taskRow.leaseToken !== where.leaseToken) return { count: 0 };
        Object.assign(taskRow, data);
        return { count: 1 };
      }),
    },
    learningCompanionTurn: { findUnique: vi.fn(async () => null) },
  };
  return { db, requests, attempts };
}

function makeProfile(capability: 'research-text') {
  return {
    capability,
    configured: true,
    enabled: true,
    provider: 'gemini' as const,
    model: ROUTE.model,
    apiKey: 'synthetic-only',
    projectId: ROUTE.projectId,
    routeVersion: 'v1',
    profileVersion: ROUTE.profileVersion,
    termsVersion: ROUTE.termsVersion,
    disclosure: 'test',
    maxInputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens,
    maxOutputTokens: RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
    maxPromptBytes: 120_000,
    timeoutMs: 60_000,
    freeTier: true,
    pricing: {
      version: 'free',
      requestMicros: 0n,
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      actorDailyUsdMicros: 1_000_000n,
      projectDailyUsdMicros: 15_000_000n,
      globalDailyUsdMicros: 20_000_000n,
    },
    limits: { tpm: 1_000_000, rpm: 60, rpd: 1_000 },
    policyVersion: 'ai-policy-v1',
  };
}

describe('WP5 Provider-Off End-to-End LangGraph Rehearsal (synthetic transport)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  function configureStudyProcess(grant: object, allowPath: string, root: string, capturesDir: string) {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'true');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'false');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_ALLOW_APPLY', 'false');
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'false');
    vi.stubEnv('NEXEDU_OPENROUTER_QUALIFIED', 'false');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON', JSON.stringify(grant));
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH', allowPath);
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT', root);
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_DIR', capturesDir);
  }

  const testTargets = process.env.RUN_DATABASE_TESTS === 'true'
    ? ['in-memory fixture', 'guarded Development DB'] as const : ['in-memory fixture'] as const;

  it.each(testTargets)('rehearses paired TECH_DECISION through LangGraph, CPM, capture and replay on %s', async (testTarget) => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-e2e-rehearsal-'));
    tempDirs.push(rootDir);
    const capturesDir = path.join(rootDir, 'captures');
    const outDir = path.join(rootDir, 'out');
    const allowPath = path.join(rootDir, 'allow.json');
    const manifestPath = path.join(rootDir, 'manifest.json');
    const goldPath = path.join(rootDir, 'gold.json');

    const actorId = 'study-actor-e2e';
    const convNative = randomUUID();
    const convAssess = randomUUID();
    const reqNative = randomUUID();
    const reqAssess = randomUUID();
    const taskNativeId = randomUUID();
    const taskAssessId = randomUUID();

    const logicalInput = {
      goal: 'Compare PostgreSQL 18 and PostgreSQL 16 for JSON_TABLE() support.',
      seeds: [],
      language: 'en' as const,
      researchMode: 'TECH_DECISION' as const,
      asOf: BASE_TIME.slice(0, 10),
      consent: { accepted: true as const, profileVersion: ROUTE.profileVersion, termsVersion: ROUTE.termsVersion },
    };
    const storedInput = { ...logicalInput, requestId: reqNative };
    const storedInputAssess = { ...logicalInput, requestId: reqAssess };
    const logicalInputHash = serviceBodyHash(logicalInput);
    const hashNative = serviceBodyHash(storedInput);
    const hashAssess = serviceBodyHash(storedInputAssess);

    const options = [
      { optionId: 'pg18', label: 'PostgreSQL 18' },
      { optionId: 'pg16', label: 'PostgreSQL 16' },
    ];
    const criteria = [
      {
        criterionId: 'c-json-table',
        statement: 'Supports SQL/JSON JSON_TABLE() natively',
        inputAnchor: 'JSON_TABLE() support',
        role: 'MANDATORY' as const,
        requiredVersion: '18',
      },
    ];

    const nowMs = Date.now();
    const studyCases = [
      {
        caseId: 'e2e-native-01',
        familyId: 'fam-e2e-1',
        variant: 'NATIVE' as const,
        cohort: 'NATURAL' as const,
        pairId: 'pair-rehearsal-1',
        logicalInputHash,
        researchRequestId: reqNative,
        conversationId: convNative,
        researchInputHash: hashNative,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1' as const,
        options,
        criteria,
      },
      {
        caseId: 'e2e-assess-01',
        familyId: 'fam-e2e-1',
        variant: 'ASSESS' as const,
        cohort: 'NATURAL' as const,
        pairId: 'pair-rehearsal-1',
        logicalInputHash,
        researchRequestId: reqAssess,
        conversationId: convAssess,
        researchInputHash: hashAssess,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1' as const,
        options,
        criteria,
      },
    ];

    const grantDef = {
      grantId: randomUUID(),
      kind: 'TECH_DECISION_SSRC' as const,
      approvalRef: 'PO-E2E-REHEARSAL',
      actorId,
      startsAt: new Date(nowMs - 5 * 60_000).toISOString(),
      expiresAt: new Date(nowMs + 40 * 60_000).toISOString(),
      freeTierEvidence: {
        ref: 'billing-free',
        projectId: ROUTE.projectId,
        checkedAt: new Date(nowMs - 6 * 60_000).toISOString(),
        billingDisabled: true as const,
      },
      sourcePolicyVersion: 'publisher-index-v1' as const,
      mode: 'TECH_DECISION' as const,
      phaseAllowlist: ['PLAN', 'DECIDE', 'SYNTH'] as const,
      route: ROUTE,
      concurrency: 1 as const,
      maxUsdMicros: 0 as const,
      capture: {
        rightsRef: 'SYNTHETIC_FIXTURE_ONLY',
        expiresAt: new Date(nowMs + 60 * 60_000).toISOString(),
        sources: [{ publisherKey: 'postgresql-docs', rightsRef: 'POSTGRESQL_DOC_LICENSE' }],
        snapshots: [
          { normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html', contentHash: 'a'.repeat(64) },
          { normalizedUrl: 'https://www.postgresql.org/docs/18/datatype-json.html', contentHash: 'c'.repeat(64) },
        ],
      },
      perCaseCaps: { calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      aggregateCaps: { calls: 12, inputTokens: 48_000, outputTokens: 12_000 },
      cases: studyCases,
    };

    const parsedGrant = parseResearchStudyGrant(JSON.stringify(grantDef));
    await writeFile(allowPath, JSON.stringify({
      approvalRef: grantDef.approvalRef,
      manifestHash: parsedGrant.grantHash,
      expiresAt: grantDef.expiresAt,
    }));

    configureStudyProcess(grantDef, allowPath, rootDir, capturesDir);

    const evidenceItem: ResearchEvidenceV1 = {
      evidenceId: 'ev-pg18-json',
      sourceKind: 'EXTERNAL',
      publisherKey: 'postgresql-docs',
      normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
      title: 'PostgreSQL 18 JSON Functions',
      locator: 'section-9.16',
      retrievedAt: BASE_TIME,
      publishedAtOrVersion: '18',
      contentHash: 'a'.repeat(64),
      rightsRef: 'POSTGRESQL_DOC_LICENSE',
      excerpt: 'PostgreSQL 18 supports SQL/JSON JSON_TABLE() queries natively.',
      stale: false,
    };

    const reportPayload: ResearchResultV1 = {
      version: 1,
      status: 'COMPLETE',
      summary: 'Recommend pg18 (PostgreSQL 18) because it supports JSON_TABLE().',
      findings: [
        {
          findingId: 'f1',
          questionId: 'q1',
          candidateId: 'pg18',
          claim: 'PostgreSQL 18 supports JSON_TABLE().',
          status: 'SUPPORTED',
          evidenceIds: ['ev-pg18-json'],
          scopeOrVersion: '18',
        },
      ],
      sources: [
        {
          evidenceId: 'ev-pg18-json',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 18 JSON Functions',
          url: 'https://www.postgresql.org/docs/18/functions-json.html',
          retrievedAt: BASE_TIME,
          publishedAtOrVersion: '18',
          rightsRef: 'POSTGRESQL_DOC_LICENSE',
        },
      ],
      conflicts: [],
      limitations: [],
      asOf: BASE_TIME,
    };

    const runSingleTask = async (
      taskId: string, requestId: string, conversationId: string, input: typeof storedInput, tx?: Prisma.TransactionClient,
      priorUnboundCheckpoint = false,
    ) => {
      const deadlineAt = new Date(nowMs + 120_000);
      const authority = tx && await tx.aiRuntimeAuthority.findUniqueOrThrow({ where: { id: 'ai' } });
      if (authority) expect(authority.state).toBe('ACTIVE');
      const taskRow = {
        id: taskId,
        ownerId: actorId,
        requestId,
        conversationId,
        revision: 1,
        workflowEpoch: 1,
        writerGeneration: authority?.generation ?? 1,
        leaseToken: 1,
        leaseUntil: deadlineAt,
        deadlineAt,
        workingExpiresAt: deadlineAt,
        metadataExpiresAt: deadlineAt,
        status: 'QUEUED',
        phase: 'QUEUED',
        sourcePolicyVersion: 'publisher-index-v1',
        profileVersion: ROUTE.profileVersion,
        termsVersion: ROUTE.termsVersion,
        acceptedAt: new Date(nowMs),
        input,
        result: null,
        resultHash: null,
        evidence: [],
        usageJournal: { ...createInitialLangGraphJournal(1), ...(priorUnboundCheckpoint ? { cursor: 'DECIDE' as const } : {}) },
      };

      const db: PrismaService = tx ? new Proxy(tx as PrismaService, {
        get(target, key, receiver) {
          if (key === '$transaction') return (work: (client: Prisma.TransactionClient) => Promise<unknown>) => work(tx);
          return Reflect.get(target, key, receiver);
        },
      }) : makeInMemoryDb(taskRow).db;
      if (tx) {
        await tx.researchTask.create({ data: {
          ...taskRow,
          policyVersion: 'study-rehearsal',
          requestHash: serviceBodyHash(input),
          result: undefined,
          input,
          usageJournal: taskRow.usageJournal as Prisma.InputJsonValue,
        } });
      }
      const registry = new AiProviderRegistry();
      const profile = makeProfile('research-text');
      vi.spyOn(registry, 'getCapabilityCandidates').mockReturnValue([profile]);
      vi.spyOn(registry, 'getCapabilityProfile').mockReturnValue(profile);

      const quota = {
        isAvailable: vi.fn(async () => true),
        selectProjectIndex: vi.fn(async () => 0),
        inspectCapacity: vi.fn(async () => ({ available: true as const })),
        reserveCall: vi.fn(async () => ({ reserved: true })),
        recordCooldown: vi.fn(async () => {}),
        claimRecoveryProbe: vi.fn(async () => 'GO'),
        finishRecoveryProbe: vi.fn(async () => {}),
      };

      const synthGenerationBodies: string[] = [];
      const countBodies: string[] = [];
      const transport = {
        countTokens: vi.fn(async (_p: any, body: string, _d: number, _s: any, beforeFetch: () => Promise<void>) => {
          await beforeFetch();
          countBodies.push(body);
          return 400;
        }),
        generate: vi.fn(async (_p: any, body: string, _d: number, _s: any, beforeFetch: () => Promise<void>) => {
          await beforeFetch();
          const parsed = JSON.parse(body);
          const promptText: string = parsed.contents[0].parts[0].text;
          let responseObj: unknown;
          if (promptText.includes('Research Planner')) {
            responseObj = {
              version: 2,
              researchMode: 'TECH_DECISION',
              subQuestions: [{ questionId: 'q1', question: 'Does PostgreSQL 18 support JSON_TABLE?', desiredEvidenceKind: 'MANUAL' }],
              queries: ['PostgreSQL 18 JSON_TABLE'],
              publisherFamilies: ['postgresql-docs'],
              initialActions: [{ kind: 'SEARCH_INDEX', query: 'PostgreSQL 18 JSON_TABLE', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] }],
              clarificationNeeded: false,
            };
          } else if (promptText.includes('Research Router')) {
            responseObj = { kind: 'FINISH', reason: 'Evidence gathered.' };
          } else {
            synthGenerationBodies.push(body);
            const isAssess = promptText.includes('criterionStudy');
            responseObj = isAssess
              ? {
                report: reportPayload,
                proposedOptionId: 'pg18',
                assessment: [
                  {
                    optionId: 'pg18',
                    criterionId: 'c-json-table',
                    verdict: 'SUPPORTED',
                    anchors: [{ evidenceId: 'ev-pg18-json', quote: 'PostgreSQL 18 supports SQL/JSON JSON_TABLE() queries natively.', relation: 'SUPPORTS' }],
                  },
                  {
                    optionId: 'pg16',
                    criterionId: 'c-json-table',
                    verdict: 'CONTRADICTED',
                    anchors: [{ evidenceId: 'ev-pg18-json', quote: 'PostgreSQL 18 supports SQL/JSON JSON_TABLE() queries natively.', relation: 'CONTRADICTS' }],
                  },
                ],
              }
              : reportPayload;
          }
          const bodyObj = {
            candidates: [{ content: { parts: [{ text: JSON.stringify(responseObj) }] } }],
            usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 300 },
          };
          return { body: bodyObj, responseHash: createHash('sha256').update(JSON.stringify(bodyObj)).digest('hex') };
        }),
      };

      const capService = new AiCapabilityService(db, registry, quota as any, transport as any, () => Date.now());
      const outcomes: string[] = [];
      const submit = capService.submitCapability.bind(capService);
      vi.spyOn(capService, 'submitCapability').mockImplementation(async (...args) => {
        try {
          const view = await submit(...args);
          outcomes.push(`${args[1].inputSchema}:${view.status}:${view.reason ?? ''}`);
          return view;
        } catch (error) {
          outcomes.push(`${args[1].inputSchema}:${error instanceof Error ? error.message : 'UNKNOWN'}`);
          throw error;
        }
      });
      const runner = new ResearchRunnerService(db, capService);
      const graphSvc = new ResearchGraphService();

      const status = await runner.runClaimed(
        {
          taskId,
          ownerId: actorId,
          requestId,
          conversationId,
          revision: 1,
          workflowEpoch: 1,
          writerGeneration: taskRow.writerGeneration,
          leaseToken: 1,
          deadlineAt,
          sourcePolicyVersion: 'publisher-index-v1',
          profileVersion: ROUTE.profileVersion,
          termsVersion: ROUTE.termsVersion,
          input,
        },
        new AbortController().signal,
        {
          graphService: graphSvc,
          searchIndex: async () => [
            {
              evidenceId: 'ev-outside-study',
              sourceKind: 'EXTERNAL',
              publisherKey: 'w3c-standards',
              normalizedUrl: 'https://www.w3.org/TR/WCAG22/',
              title: 'Outside the study source grant',
              rightsRef: 'W3C_DOC_LICENSE_2023',
              score: 200,
            },
            {
              evidenceId: 'ev-outside-snapshot',
              sourceKind: 'EXTERNAL',
              publisherKey: evidenceItem.publisherKey,
              normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
              title: 'Unapproved snapshot from the approved publisher',
              rightsRef: evidenceItem.rightsRef,
              score: 150,
            },
            {
              evidenceId: evidenceItem.evidenceId,
              sourceKind: 'EXTERNAL',
              publisherKey: evidenceItem.publisherKey,
              normalizedUrl: evidenceItem.normalizedUrl!,
              title: evidenceItem.title,
              rightsRef: evidenceItem.rightsRef,
              score: 100,
            },
            {
              evidenceId: 'ev-unread-snapshot',
              sourceKind: 'EXTERNAL',
              publisherKey: evidenceItem.publisherKey,
              normalizedUrl: 'https://www.postgresql.org/docs/18/datatype-json.html',
              title: 'UNVERIFIED_INDEX_TITLE',
              rightsRef: evidenceItem.rightsRef,
              score: 50,
            },
          ],
          collectExternal: async (targets) => {
            expect(targets.map(target => target.normalizedUrl)).toEqual([evidenceItem.normalizedUrl]);
            const changedSnapshot = { ...evidenceItem, evidenceId: 'ev-changed-snapshot',
              contentHash: 'b'.repeat(64), excerpt: 'UNAPPROVED_SNAPSHOT_TEXT' };
            return { evidence: [changedSnapshot, evidenceItem], failedUrls: [], sourceGets: 1 };
          },
          collectCatalog: async () => [],
        },
      );

      if (priorUnboundCheckpoint) {
        expect(status).toBe('UNCERTAIN');
        expect(transport.countTokens).not.toHaveBeenCalled();
        expect(transport.generate).not.toHaveBeenCalled();
        return { taskRow, synthGenerationBodies, countBodies };
      }
      expect(status).toBe('COMPLETED');
      const persistedTask = tx ? await tx.researchTask.findUniqueOrThrow({ where: { id: taskId } }) : taskRow;
      expect(persistedTask.status, outcomes.join(', ')).toBe('COMPLETED');
      expect(persistedTask.usageJournal).toMatchObject({ researchStudyGrantHash: parsedGrant.grantHash });
      // Public result never contains study/gold fields
      const publicJson = JSON.stringify(persistedTask.result);
      expect(publicJson).not.toContain('criterionStudy');
      expect(publicJson).not.toContain('acceptableDecisions');
      expect(transport.countTokens).toHaveBeenCalledTimes(3);
      expect(transport.generate).toHaveBeenCalledTimes(3);
      return { taskRow: persistedTask, synthGenerationBodies, countBodies };
    };

    const runPair = async (tx?: Prisma.TransactionClient) => ({
      nativeRun: await runSingleTask(taskNativeId, reqNative, convNative, storedInput, tx),
      assessRun: await runSingleTask(taskAssessId, reqAssess, convAssess, storedInputAssess, tx),
    });
    let pair: Awaited<ReturnType<typeof runPair>> | undefined;
    if (testTarget === 'guarded Development DB') {
      const target = resolveDevelopmentTarget('ai');
      await verifyDevelopmentTarget(target);
      expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
      const prisma = new PrismaService();
      const rollback = new Error('ROLLBACK_SSRC_SCRIPTED_PAIR');
      try {
        await expect(prisma.$transaction(async (tx) => {
          pair = await runPair(tx);
          const attempts = await tx.aiProviderAttempt.findMany({
            where: { request: { routingSnapshot: { path: ['researchStudyGrantHash'], equals: parsedGrant.grantHash } } },
            select: { phase: true, dispatchState: true, observedInputTokens: true, observedOutputTokens: true },
            take: 13,
          });
          expect(attempts.filter((attempt) => attempt.phase === 'COUNT_TOKENS')).toHaveLength(6);
          const generations = attempts.filter((attempt) => attempt.phase === 'GENERATE');
          expect(generations).toHaveLength(6);
          expect(attempts.every((attempt) => attempt.dispatchState === 'SETTLED')).toBe(true);
          expect(generations.every((attempt) => attempt.observedInputTokens === 400 && attempt.observedOutputTokens === 300)).toBe(true);
          throw rollback;
        }, { timeout: 90_000 })).rejects.toBe(rollback);
        expect(await prisma.researchTask.count({ where: { ownerId: actorId, id: { in: [taskNativeId, taskAssessId] } } })).toBe(0);
      } finally {
        await prisma.$disconnect();
      }
    } else {
      await runSingleTask(taskNativeId, reqNative, convNative, storedInput, undefined, true);
      pair = await runPair();
    }
    const { nativeRun, assessRun } = pair!;

    expect(nativeRun.synthGenerationBodies).toHaveLength(1);
    expect(assessRun.synthGenerationBodies).toHaveLength(1);
    expect(nativeRun.synthGenerationBodies[0]).not.toContain('criterionStudy');
    expect(assessRun.synthGenerationBodies[0]).toContain('criterionStudy');
    expect([...nativeRun.countBodies, ...assessRun.countBodies].join('\n')).not.toContain('UNAPPROVED_SNAPSHOT_TEXT');
    expect([...nativeRun.countBodies, ...assessRun.countBodies].join('\n')).not.toContain('UNVERIFIED_INDEX_TITLE');

    // Verify captured files exist and packetHash matches serialized GENERATE body
    const assessFiles = await readdir(path.join(capturesDir, 'e2e-assess-01'));
    expect(assessFiles.length).toBeGreaterThan(0);
    const runSubdir = path.join(capturesDir, 'e2e-assess-01', assessFiles[0]!);
    const runEntries = await readdir(runSubdir);
    expect(runEntries.some((f) => f.startsWith('SYNTH_'))).toBe(true);
    expect(runEntries.some((f) => f.startsWith('TERMINAL_'))).toBe(true);

    const synthCapFile = runEntries.find((f) => f.startsWith('SYNTH_'))!;
    const synthCap = JSON.parse(await readFile(path.join(runSubdir, synthCapFile), 'utf8'));
    expect(synthCap.replayable).toBe(true);
    expect(synthCap.packetHash).toBe(canonicalHash([evidenceItem]));
    expect(synthCap).toMatchObject({
      researchRequestId: reqAssess,
      researchInputHash: hashAssess,
      runId: taskAssessId,
      grantHash: parsedGrant.grantHash,
      providerPhase: 'GENERATE',
      providerUsage: { inputTokens: 400, outputTokens: 300 },
    });
    expect(synthCap.countAttemptId).toBeTruthy();
    expect(synthCap.countAttemptId).not.toBe(synthCap.attemptId);
    expect(synthCap.assessmentHash).toBe(canonicalHash(synthCap.assessment));
    expect(synthCap.generatePreparedHash).toBe(createHash('sha256').update(assessRun.synthGenerationBodies[0]!).digest('hex'));
    expect(synthCap.countPreparedHash).toBe(createHash('sha256').update(assessRun.countBodies.at(-1)!).digest('hex'));
    const terminal = JSON.parse(await readFile(path.join(runSubdir, `TERMINAL_${reqAssess}.json`), 'utf8'));
    expect(terminal.normalizedFinal).toEqual(assessRun.taskRow.result);
    expect(terminal.normalizedFinalHash).toBe(assessRun.taskRow.resultHash);

    // Now replay directly through WP4 materializeStudyOutputs + scoreStudyOutputs
    await writeFile(manifestPath, JSON.stringify({
      version: 'ssrc-study-manifest-v1',
      frozenAt: BASE_TIME,
      sourcePolicyVersion: 'publisher-index-v1',
      cases: studyCases,
    }));
    await writeFile(goldPath, JSON.stringify({
      version: 'ssrc-study-gold-v1',
      cases: [
        {
          caseId: 'e2e-assess-01',
          familyId: 'fam-e2e-1',
          cohort: 'NATURAL',
          packetHash: canonicalHash([evidenceItem]),
          b0PacketHash: canonicalHash([evidenceItem]),
          b0AcceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'pg18' }],
          b0ObservedDecision: { decision: 'RECOMMEND', optionId: 'pg18' },
          b0FinalHash: nativeRun.taskRow.resultHash,
          acceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'pg18' }],
          cellGold: [
            { optionId: 'pg18', criterionId: 'c-json-table', packetSupport: 'SUPPORTED', authoritativeTruth: 'SUPPORTED' },
            { optionId: 'pg16', criterionId: 'c-json-table', packetSupport: 'CONTRADICTED', authoritativeTruth: 'CONTRADICTED' },
          ],
        },
      ],
    }));

    const outManifest = await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    expect(outManifest.eligibleCases, await readFile(path.join(outDir, 'outputs.csv'), 'utf8')).toBe(1);
    const summary = await scoreStudyOutputs({ outDir, goldPath });
    const rehearsal = summary.byCohort.NATURAL!;
    expect(rehearsal.denominators.pairedB0Families).toBe(1);
    expect(rehearsal.arms.B0.correctGroundedCount).toBe(1);
    expect(rehearsal.arms.S.correctGroundedCount).toBe(1);
    expect(rehearsal.h1.S.supportedRecall).toBe(1);
    expect(rehearsal.h1.S.falseSupportRate).toBe(0);
  }, 110_000);

  it('stops pre-transport when capture is disabled or unauthorized and respects a cancelled lease', async () => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-e2e-guards-'));
    tempDirs.push(rootDir);
    const allowPath = path.join(rootDir, 'allow.json');
    const actorId = 'study-actor-guards';
    const convId = randomUUID();
    const reqId = randomUUID();
    const taskId = randomUUID();
    const nowMs = Date.now();
    const input = {
      requestId: reqId,
      goal: 'Compare PostgreSQL 18 and PostgreSQL 16 for JSON_TABLE() support.',
      seeds: [],
      language: 'en' as const,
      researchMode: 'TECH_DECISION' as const,
      consent: { accepted: true as const, profileVersion: ROUTE.profileVersion, termsVersion: ROUTE.termsVersion },
    };
    const grantDef = {
      grantId: randomUUID(),
      kind: 'TECH_DECISION_SSRC' as const,
      approvalRef: 'PO-E2E-GUARDS',
      freeTierEvidence: { ref: 'free', projectId: ROUTE.projectId, checkedAt: new Date(nowMs - 6 * 60_000).toISOString(), billingDisabled: true as const },
      actorId,
      startsAt: new Date(nowMs - 5 * 60_000).toISOString(),
      expiresAt: new Date(nowMs + 40 * 60_000).toISOString(),
      sourcePolicyVersion: 'publisher-index-v1' as const,
      mode: 'TECH_DECISION' as const,
      phaseAllowlist: ['PLAN', 'DECIDE', 'SYNTH'] as const,
      route: ROUTE,
      concurrency: 1 as const,
      maxUsdMicros: 0 as const,
      capture: {
        rightsRef: 'SYNTHETIC_FIXTURE_ONLY',
        expiresAt: new Date(nowMs + 60 * 60_000).toISOString(),
        sources: [{ publisherKey: 'postgresql-docs', rightsRef: 'POSTGRESQL_DOC_LICENSE' }],
      },
      perCaseCaps: { calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      aggregateCaps: { calls: 12, inputTokens: 48_000, outputTokens: 12_000 },
      cases: [{
        caseId: 'guard-case-1',
        familyId: 'fam-guard-1',
        variant: 'ASSESS' as const,
        cohort: 'CONTROLLED' as const,
        researchRequestId: reqId,
        conversationId: convId,
        researchInputHash: serviceBodyHash(input),
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1' as const,
        options: [{ optionId: 'pg18', label: 'PG 18' }, { optionId: 'pg16', label: 'PG 16' }],
        criteria: [{ criterionId: 'c1', statement: 'JSON_TABLE', inputAnchor: 'JSON_TABLE', role: 'MANDATORY' as const }],
      }],
    };
    const parsedGrant = parseResearchStudyGrant(JSON.stringify(grantDef));
    await writeFile(allowPath, JSON.stringify({ approvalRef: grantDef.approvalRef, manifestHash: parsedGrant.grantHash, expiresAt: grantDef.expiresAt }));

    // 1. Pre-transport unauthorized capture sink (traversal outside root) -> zero transport calls
    configureStudyProcess(grantDef, allowPath, rootDir, path.resolve(rootDir, '../unauthorized-outside'));

    const deadlineAt = new Date(nowMs + 120_000);
    const taskRow: any = {
      id: taskId, ownerId: actorId, requestId: reqId, conversationId: convId, revision: 1, workflowEpoch: 1, writerGeneration: 1,
      leaseToken: 1, leaseUntil: deadlineAt, deadlineAt, workingExpiresAt: deadlineAt, metadataExpiresAt: deadlineAt,
      status: 'PLANNING', phase: 'PLANNING', sourcePolicyVersion: 'publisher-index-v1',
      profileVersion: ROUTE.profileVersion, termsVersion: ROUTE.termsVersion, acceptedAt: new Date(nowMs),
      input, result: null, resultHash: null, evidence: [], usageJournal: createInitialLangGraphJournal(1),
    };
    const { db } = makeInMemoryDb(taskRow);
    const registry = new AiProviderRegistry();
    const profile = makeProfile('research-text');
    vi.spyOn(registry, 'getCapabilityCandidates').mockReturnValue([profile]);
    vi.spyOn(registry, 'getCapabilityProfile').mockReturnValue(profile);
    const quota = { isAvailable: vi.fn(async () => true), selectProjectIndex: vi.fn(async () => 0), inspectCapacity: vi.fn(async () => ({ available: true as const })), reserveCall: vi.fn(async () => ({ reserved: true })), recordCooldown: vi.fn(async () => {}) };
    const transport = { countTokens: vi.fn(), generate: vi.fn() };
    const capSvc = new AiCapabilityService(db, registry, quota as any, transport as any, () => Date.now());

    const planReqId = randomUUID();
    const planInput = { goal: input.goal, language: 'en', researchMode: 'TECH_DECISION', allowedPublishers: ['postgresql-docs'] };
    const submitPlan = (requestId: string) => capSvc.submitCapability('ai-service', {
      requestId,
      purpose: 'research-text',
      resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM', actorId, taskId, conversationId: convId },
      inputHash: serviceBodyHash(planInput),
      inputSchema: 'research.plan.v2',
      dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: ROUTE.profileVersion, termsVersion: ROUTE.termsVersion },
      input: planInput,
      options: { maxOutputTokens: 1200 },
      deadlineAt: new Date(nowMs + 45_000).toISOString(),
    }, ['ai:research:use'], undefined, { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1 });

    expect(await submitPlan(planReqId)).toMatchObject({ status: 'FAILED', reason: 'POLICY_DENIED' });
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED', 'false');
    expect(await submitPlan(randomUUID())).toMatchObject({ status: 'FAILED', reason: 'POLICY_DENIED' });
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();

    // 2. Cancel/epoch fencing: aborted signal returns FENCED without calling provider
    const runner = new ResearchRunnerService(db, capSvc);
    const abortCtrl = new AbortController();
    abortCtrl.abort();
    const fencedStatus = await runner.runClaimed({
      taskId, ownerId: actorId, requestId: reqId, conversationId: convId, revision: 1, workflowEpoch: 1, writerGeneration: 1,
      leaseToken: 1, deadlineAt, sourcePolicyVersion: 'publisher-index-v1', profileVersion: ROUTE.profileVersion, termsVersion: ROUTE.termsVersion, input,
    }, abortCtrl.signal, { graphService: new ResearchGraphService() });
    expect(fencedStatus).toBe('FENCED');
  });
});
