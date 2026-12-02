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
    provider: 'deepseek' as const,
    logicalModelId: ROUTE.model,
    gatewayId: 'study-rehearsal',
    accountAlias: ROUTE.projectId,
    endpoint: 'https://api.deepseek.com/chat/completions',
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
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'false');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_ALLOW_APPLY', 'false');
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'false');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON', JSON.stringify(grant));
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH', allowPath);
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT', root);
    vi.stubEnv('NEXEDU_RESEARCH_STUDY_CAPTURE_DIR', capturesDir);
  }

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
    const capSvc = new AiCapabilityService(db, registry, () => Date.now(), undefined, undefined, undefined, transport as any);
    vi.spyOn(capSvc as any, 'isCacheAvailable').mockReturnValue(true);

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
