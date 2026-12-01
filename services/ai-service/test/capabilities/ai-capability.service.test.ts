import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL, RESEARCH_GRAPH_BOUNDS, RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1, RESEARCH_QUALITY_BOUNDS_V2, RESEARCH_QUALITY_BOUNDS_V3, researchExecutionJournalV1Schema, researchExecutionJournalV2Schema, type AiCapabilityRequest } from '@lms/types';
import { serviceBodyHash, type fetchBounded } from '@lms/nestjs-common';
import { AiCapabilityService, requestPayloadHash } from '../../src/capabilities/ai-capability.service.js';
import { AGENT_ROUTING_POLICY_VERSION, AI_POLICY, deriveAgentRoutingRequirements, loadAiPolicy, loadDeepSeekServingProfile, type ProviderProfile } from '../../src/agent-core/policies/ai-policy.js';
import * as developmentSessionMod from '../../src/agent-core/policies/development-session.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import { assessResearchGoalCoverage, selectResearchContextForGoals } from '../../src/learning-research/research-quality.js';
import {
  RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  resetResearchExecutionSessionForTest,
  resolveCurrentResearchExecutionSessionId,
  setResearchExecutionSessionIdForTest,
} from '../../src/learning-research/research-execution-session.js';
import { GeminiQuotaStoreUnavailableError, geminiQuotaPoolKey, geminiQuotaWindow } from '../../src/infrastructure/llm/gemini-quota.store.js';
import { GeminiProviderError, GeminiProviderTransport } from '../../src/infrastructure/llm/gemini-transport.js';
import { AiDecisionProvider, deriveOperatorCapabilityRequestId } from '../../src/learning-operator/providers/ai-decision.provider.js';
import { QualificationCallBudget } from '../../src/capabilities/qualification-call-budget.js';
import { GroqProviderAdapter, GroqProviderError } from '../../src/infrastructure/llm/groq-provider.js';
import { classifyInferenceFallback } from '../../src/infrastructure/llm/inference-fallback.js';
import { deriveCompanionCapabilityRequestId } from '../../src/learning-companion/providers/ai-companion.provider.js';
import type { AiQualificationRuntimeConfig } from '../../src/qualification/qualification-runtime.js';

function memoryPrisma() {
  const requests: Array<Record<string, any>> = [];
  const attempts: Array<Record<string, any>> = [];
  const usage: Array<Record<string, any>> = [];
  const findRequest = (where: any) => requests.find(row => row.id === where.id
    || row.callerService === where.callerService_requestId?.callerService && row.requestId === where.callerService_requestId?.requestId);
  const prisma: any = {
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    learningOperatorTask: { findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, ownerId: 'operator-owner-1' })) },
    learningOperatorUsageAttempt: { count: vi.fn(async () => 0) },
    learningCompanionTurn: { findUnique: vi.fn(async () => ({ ownerId: 'operator-owner-1', conversationId: 'conversation-1',
      conversation: { ownerId: 'operator-owner-1' } })) },
    aiProviderRequest: {
      create: vi.fn(async ({ data }: any) => {
        if (requests.some(row => row.callerService === data.callerService && row.requestId === data.requestId)) throw { code: 'P2002' };
        const row = { id: randomUUID(), status: 'ADMITTED', dispatchGeneration: 1, attempts: [], ...data };
        requests.push(row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const row = findRequest(where);
        return row ? { ...row, attempts: attempts.filter(attempt => attempt.requestRowId === row.id) } : null;
      }),
      findFirst: vi.fn(async ({ where }: any) => requests.find(row => where.status?.in?.includes(row.status)) ?? null),
      findMany: vi.fn(async ({ where, take }: any) => requests.filter((row) => row.resultExpiresAt && row.resultExpiresAt <= where.resultExpiresAt.lte
        && row.result !== null && row.result !== undefined).sort((a, b) => a.resultExpiresAt.getTime() - b.resultExpiresAt.getTime())
        .slice(0, take).map(({ id }) => ({ id }))),
      update: vi.fn(async ({ where, data }: any) => {
        const row = requests.find(candidate => candidate.id === where.id);
        if (!row) throw new Error('missing request');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const matching = requests.filter((row) => (!where.id || typeof where.id === 'string' && row.id === where.id
          || Array.isArray(where.id?.in) && where.id.in.includes(row.id))
          && (where.dispatchGeneration === undefined || row.dispatchGeneration === where.dispatchGeneration)
          && (!where.resultExpiresAt?.lte || row.resultExpiresAt && row.resultExpiresAt <= where.resultExpiresAt.lte)
          && (where.result?.not === undefined || row.result !== null && row.result !== undefined));
        for (const row of matching) Object.assign(row, { ...data, ...(data.resultRef === null ? { result: null } : {}) });
        return { count: matching.length };
      }),
    },
    aiProviderAttempt: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: randomUUID(), ...data };
        attempts.push(row);
        return row;
      }),
      count: vi.fn(async ({ where }: any) => attempts.filter(row => row.requestRowId === where.requestRowId).length),
      findFirst: vi.fn(async ({ where }: any) => attempts.find(row => row.dispatchState === where.dispatchState) ?? null),
      findMany: vi.fn(async ({ where }: any) => attempts.filter((row) => {
        if (where.requestRowId && row.requestRowId !== where.requestRowId) return false;
        if (where.quotaPool && row.quotaPool !== where.quotaPool) return false;
        if (where.quotaPacificDay && row.quotaPacificDay !== where.quotaPacificDay) return false;
        if (where.dispatchState?.in && !where.dispatchState.in.includes(row.dispatchState)) return false;
        if (where.OR && !where.OR.some((condition: any) => Object.entries(condition).every(([key, value]) => key === 'dispatchState'
          ? typeof value === 'object' ? value.in.includes(row.dispatchState) : row.dispatchState === value
          : row[key] === value))) return false;
        return true;
      })),
      update: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find(candidate => candidate.id === where.id);
        if (!row) throw new Error('missing attempt');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find(candidate => candidate.id === where.id);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderDailyUsage: {
      findUnique: vi.fn(async ({ where }: any) => usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey
        && candidate.day.getTime() === where.scopeKey_day.day.getTime()) ?? null),
      upsert: vi.fn(async ({ where, create }: any) => {
        let row = usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey && candidate.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) { row = { reservedUsdMicros: 0n, actualUsdMicros: 0n, ...create }; usage.push(row); }
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey && candidate.day.getTime() === where.scopeKey_day.day.getTime());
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
    $transaction: vi.fn(async (operation: (tx: any) => unknown) => operation(prisma)),
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 1),
  };
  return { prisma, requests, attempts, usage };
}

const input = { prompt: 'Write a title', schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } };
function request(requestId = randomUUID()): AiCapabilityRequest {
  return {
    requestId,
    purpose: 'creator-metadata',
    resource: { kind: 'COURSE', id: randomUUID() },
    provenance: { source: 'COURSE_FACADE', requestId },
    inputHash: serviceBodyHash(input),
    inputSchema: 'gemini.text.v1',
    dataPolicy: 'GENERAL',
    consent: { accepted: true, termsVersion: 'creator-metadata-gemini-free-v1', profileVersion: 'creator-metadata-gemini-free-v1' },
    input,
    options: { maxOutputTokens: 128 },
    deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
}

describe('Vibi qualification dispatch', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('refuses a serving request even when a Vibi key exists', async () => {
    vi.stubEnv('VIBI_API_KEY', 'fixture-only');
    const { prisma } = memoryPrisma();
    const service = new AiCapabilityService(prisma, new AiProviderRegistry(), {} as never);
    await expect(service.submitVibiQualificationCase(request(), 'deepseek-v4-flash')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
  });

  it('reserves paid capacity and journals estimated usage for the bound synthetic request', async () => {
    const now = Date.now();
    const model = 'deepseek-v4-flash';
    const termsVersion = 'vibi-synthetic-v1';
    const caseInput = { prompt: input.prompt, schema: { type: 'object', properties: { title: { type: 'string' } },
      required: ['title'], additionalProperties: false } };
    const body: AiCapabilityRequest = { ...request(), resource: undefined,
      provenance: { source: 'SYSTEM', actorId: 'vibi-test' },
      consent: { accepted: true, profileVersion: 'vibi-qualification-v1', termsVersion },
      input: caseInput, inputHash: serviceBodyHash(caseInput),
      deadlineAt: new Date(now + 40_000).toISOString() };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_QUALIFICATION_MODE', 'VIBI');
    vi.stubEnv('AI_PROCESS_ROLE', 'api');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'true');
    vi.stubEnv('VIBI_API_KEY', 'fixture-only');
    vi.stubEnv('NEXEDU_VIBI_PROFILE_JSON', JSON.stringify({ accountAlias: 'vibi-dev', termsVersion,
      rpm: 5, tpm: 5000, rpd: 10, tpd: 50_000,
      models: { [model]: { contextTokens: 8192, maxOutputTokens: 2048,
        inputMicrosPerMillion: 1_000_000, outputMicrosPerMillion: 2_000_000, cachedInputMicrosPerMillion: 100_000 } },
    }));
    vi.stubEnv('NEXEDU_VIBI_QUALIFICATION_JSON', JSON.stringify({ version: 1, grantId: randomUUID(), actorId: 'vibi-test',
      accountAlias: 'vibi-dev', startsAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
      termsVersion, dataClass: 'SYNTHETIC_PUBLIC',
      maxInputTokensPerCall: 4000, maxOutputTokensPerCall: 256, maxUsdMicros: 10_000, maxPhysicalCalls: 1,
      cases: [{ requestId: body.requestId, requestHash: serviceBodyHash(body), model }],
    }));
    const { prisma, attempts, usage } = memoryPrisma();
    const priorUsage = { scopeKey: 'global:vibi-credit-v1', day: new Date(new Date(now).toISOString().slice(0, 10)),
      reservedUsdMicros: 12_000n, actualUsdMicros: 400n };
    usage.push(priorUsage);
    const generate = vi.fn(async (_profile, _body, _deadline, _signal, beforeFetch) => {
      await beforeFetch();
      expect(usage.some(row => row !== priorUsage && row.reservedUsdMicros > 100n)).toBe(true);
      return { body: { id: 'vibi-case-1', model, choices: [{ finish_reason: 'stop', message: { content: '{"title":"SQL joins"}' } }],
        usage: { prompt_tokens: 100, completion_tokens: 35, prompt_tokens_details: { cached_tokens: 20 },
          completion_tokens_details: { reasoning_tokens: 5 } } }, responseHash: 'a'.repeat(64) };
    });
    const service = new AiCapabilityService(prisma, new AiProviderRegistry(), { isAvailable: async () => true } as never,
      undefined, () => now, undefined, undefined, undefined, { generate } as never);
    await expect(service.submitVibiQualificationCase(body, model)).resolves.toMatchObject({ status: 'SETTLED',
      usage: { inputTokens: 100, outputTokens: 35, cachedTokens: 20, reasoningTokens: 5 } });
    expect(attempts[0]).toMatchObject({ dispatchState: 'SETTLED', observedUsdMicros: 152n });
    expect(priorUsage).toMatchObject({ reservedUsdMicros: 12_000n, actualUsdMicros: 400n });
    await expect(service.getUsageProjection('ai-vibi-qualification', body.requestId)).resolves.toMatchObject({
      reservedUsdMicros: '0', actualUsdMicros: '152', costBasis: 'ESTIMATED', cachedTokens: 20, reasoningTokens: 5,
    });
    await expect(service.submitVibiQualificationCase(body, model)).rejects.toBeDefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

function companionReadRequest(): AiCapabilityRequest {
  const requestId = randomUUID();
  const turnId = randomUUID();
  const conversationId = randomUUID();
  const actorId = 'learner-1';
  const input = {
    version: 1 as const,
    phase: 'REFINE' as const,
    generation: { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'Which roadmap has Docker?',
      messages: [], passages: [], retrievalReason: 'NO_MATCH' as const },
    displayedRefs: [], allowedTools: ['search_owned_roadmaps' as const],
    observations: [{ callId: randomUUID(), capability: 'search_owned_roadmaps' as const, version: 1 as const,
      argsHash: 'a'.repeat(64), page: { version: 1 as const, status: 'NO_MATCH' as const, data: [], omissions: [], complete: true as const,
        provenance: { owner: 'LEARNING' as const, entityRefs: [], revisionOrFingerprint: 1,
          fetchedAt: new Date().toISOString(), exportDisposition: 'OWNER_SCOPED_READ' as const } } }],
  };
  return {
    requestId, purpose: 'companion-text',
    resource: { kind: 'COMPANION_TURN', id: turnId, revision: 1 },
    provenance: { source: 'SYSTEM', actorId, requestId, conversationId, turnId },
    inputHash: serviceBodyHash(input), inputSchema: 'companion.read.v1', dataPolicy: 'OWNER_SCOPED_READ',
    consent: { accepted: true, termsVersion: 'creator-metadata-gemini-free-v1', profileVersion: 'creator-metadata-gemini-free-v1' },
    input, options: { maxOutputTokens: 128 }, deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
}

function operatorOwnedEditRequest(): AiCapabilityRequest {
  const requestId = randomUUID();
  const taskId = randomUUID();
  const planId = randomUUID();
  const ownerRef = `MY_ROADMAP:${planId}`;
  const input = { reviewedGoal: 'Remove the Docker placement', policyVersion: 'policy-v1', sourceRefs: [ownerRef],
    toolSchemas: [{ name: 'prepare_remove_placements' }, { name: 'ask_user' },
      { name: 'reply_to_user' }, { name: 'stop_operator' }],
    checkpoint: { skills: [], observations: [{ name: 'read_owned_roadmap', args: { planId, expectedRevision: 7 },
      observation: { status: 'data', sourceRefs: [ownerRef], truncated: false, data: { kind: 'OWNED_ROADMAP_EDIT_TARGET',
        planId, revision: 7, complete: true, omissions: 0, placements: [{ placementId: randomUUID(), itemId: randomUUID(),
          itemTitle: 'Docker', groupId: randomUUID(), groupTitle: 'Containers', order: 2 }] } } }] } };
  return { requestId, purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
    provenance: { source: 'SYSTEM', actorId: 'learner-1', requestId, taskId }, inputHash: serviceBodyHash(input),
    inputSchema: 'operator.decision.v1', dataPolicy: 'OWNER_SCOPED_READ',
    consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' }, input,
    options: { maxOutputTokens: 128 }, deadlineAt: new Date(Date.now() + 30_000).toISOString() };
}

function profile(projectId: string) {
  return { capability: 'creator-metadata', enabled: true, configured: true, provider: 'gemini',
    model: 'gemini-3.5-flash-lite', projectId, apiKey: `not-a-real-key-${projectId}`, routeVersion: 'route-test',
    profileVersion: 'creator-metadata-gemini-free-v1', termsVersion: 'creator-metadata-gemini-free-v1',
    policyVersion: 'creator-metadata-gemini-free-v1', requiredScope: 'ai:metadata:generate', timeoutMs: 30_000,
    maxPromptBytes: 24_000, maxSchemaBytes: 16_000, maxInputTokens: 8_000, maxOutputTokens: 2_000,
    limits: { rpm: 15, tpm: 250_000, rpd: 500 }, pricing: { version: 'gemini-free-tier-v1', inputMicrosPerMillion: 1_000n,
      outputMicrosPerMillion: 1_000n, requestMicros: 0n, actorDailyUsdMicros: 1_000_000n,
      projectDailyUsdMicros: 15_000_000n, globalDailyUsdMicros: 20_000_000n } };
}


function groqFixtureProfile() {
  return { ...profile('approved-alias'), capability: 'operator-decision', provider: 'groq',
    accountAlias: 'approved-alias', model: 'openai/gpt-oss-120b', endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    profileVersion: 'groq-free-v1@' + 'b'.repeat(32), termsVersion: 'groq-zdr-general-v1', disclosure: 'Groq disclosure.',
    pricing: { ...profile('approved-alias').pricing, version: 'groq-free-v1', requestMicros: 0n,
      inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n } };
}

async function dispatchGroqFixture(service: AiCapabilityService, body: AiCapabilityRequest, profile: ProviderProfile, signal?: AbortSignal) {
  const authority = { generation: 1, state: 'ACTIVE' };
  const now = new Date();
  const created = await (service as any).createRequest('ai-service', body, serviceBodyHash(body), profile, authority, now, 'e'.repeat(64));
  return (service as any).dispatchGroq(created.request, body, profile,
    { kind: 'OPERATOR', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 16 },
    authority, now.getTime() + 30_000, signal);
}

function routingCheckpoint(candidates: Array<{ projectId: string; quotaBucketId: string }>) {
  const now = Date.now();
  return { version: 1, pools: Object.fromEntries(candidates.map(candidate => [geminiQuotaPoolKey(candidate.projectId, candidate.quotaBucketId), {
    ...geminiQuotaWindow(now), dayRequests: 0, minuteRequests: 0, minuteTokens: 0, source: 'CUTOVER', generation: 1,
    capturedAt: new Date(now).toISOString(),
  }])) };
}

describe('DeepSeek gateway snapshot portability', () => {
  const binding = { NODE_ENV: 'development', DEEPSEEK_API_KEY: 'gateway-a-test-key',
    DEEPSEEK_BASE_URL: 'https://gateway-a.example.net/v1', DEEPSEEK_MODEL: 'vendor-a/flash' };

  it('persists the logical model and gateway binding without credential material', async () => {
    const { service } = setup();
    const route = loadDeepSeekServingProfile(profile('account'), true, binding)!;
    const body = request();
    const created = await (service as any).createRequest('course-service', body, requestPayloadHash(body), route,
      { generation: 1, state: 'ACTIVE' }, new Date());
    expect(created.request.routingSnapshot).toMatchObject({ provider: 'deepseek', logicalModelId: 'deepseek-v4-flash',
      gatewayId: route.gatewayId, model: route.model, routeVersion: route.routeVersion });
    expect(JSON.stringify(created.request.routingSnapshot)).not.toContain(binding.DEEPSEEK_API_KEY);
  });

  it.each(['DEEPSEEK_BASE_URL', 'DEEPSEEK_API_KEY', 'DEEPSEEK_MODEL'] as const)(
    'rejects a reserved request rebound after changing %s without mutating its snapshot', async (key) => {
      const { service, prisma } = setup();
      const routeA = loadDeepSeekServingProfile(profile('account'), true, binding)!;
      const replacement = key === 'DEEPSEEK_BASE_URL' ? 'https://gateway-b.example.net/compatible/v1'
        : key === 'DEEPSEEK_MODEL' ? 'vendor-b/flash' : 'gateway-b-test-key';
      const routeB = loadDeepSeekServingProfile(profile('account'), true, { ...binding, [key]: replacement })!;
      const body = request();
      const created = await (service as any).createRequest('course-service', body, requestPayloadHash(body), routeA,
        { generation: 1, state: 'ACTIVE' }, new Date());
      const original = JSON.stringify(created.request.routingSnapshot);
      const attempt = await prisma.aiProviderAttempt.create({ data: { requestRowId: created.request.id,
        phase: 'GENERATE', dispatchState: 'RESERVED' } } as any);
      vi.spyOn(service as any, 'assertGroqQuota').mockResolvedValue(undefined);
      await expect((service as any).markDispatched(created.request, attempt, 1, undefined, body, 128,
        { profile: routeB, pool: 'deepseek:account', reservedTokens: 128 })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(attempt.dispatchState).toBe('RESERVED');
      expect(JSON.stringify(created.request.routingSnapshot)).toBe(original);
    });

  it('dispatches an unchanged binding while retaining compatibility with legacy snapshots', async () => {
    for (const legacy of [false, true]) {
      const { service, prisma } = setup();
      const route = loadDeepSeekServingProfile(profile('account'), true, binding)!;
      const body = request();
      const created = await (service as any).createRequest('course-service', body, requestPayloadHash(body), route,
        { generation: 1, state: 'ACTIVE' }, new Date());
      if (legacy) created.request.routingSnapshot = { provider: 'deepseek', model: route.model };
      const attempt = await prisma.aiProviderAttempt.create({ data: { requestRowId: created.request.id,
        phase: 'GENERATE', dispatchState: 'RESERVED' } } as any);
      vi.spyOn(service as any, 'assertGroqQuota').mockResolvedValue(undefined);
      await expect((service as any).markDispatched(created.request, attempt, 1, undefined, body, 128,
        { profile: route, pool: 'deepseek:account', reservedTokens: 128 })).resolves.toBeUndefined();
      expect(attempt.dispatchState).toBe('DISPATCHING');
    }
  });

  it.each(['RUNNING', 'UNKNOWN'])('returns the original %s Research request before evaluating a replacement gateway', async (status) => {
    const { service, requests, attempts } = setup();
    const now = Date.now();
    const input = { topic: 'transaction atomicity' };
    const taskId = randomUUID();
    const requestId = randomUUID();
    const body = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: 'owner', taskId, requestId },
      inputHash: serviceBodyHash(input), inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: 'old-gateway-profile', termsVersion: 'old-terms' }, input,
      options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const original = { id: randomUUID(), callerService: 'ai-service', requestId: body.requestId, status,
      createdAt: new Date(now), deadlineAt: new Date(now + 60_000),
      inputHash: requestPayloadHash(body as any), provider: 'deepseek', model: 'old-upstream',
      routingSnapshot: { gatewayId: 'original-gateway' } };
    requests.push(original);
    attempts.push({ id: randomUUID(), requestRowId: original.id, dispatchState: 'UNKNOWN', reservationId: 'original-reservation' });
    const snapshot = JSON.stringify({ requests, attempts });
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({ ownerId: 'owner', acceptedAt: new Date(now) });
    const evaluate = vi.spyOn(service, 'evaluateCapabilityRoutes').mockRejectedValue(new Error('Replacement gateway must not be evaluated'));
    await expect(service.submitResearchV2Step('ai-service', body, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 })).resolves.toMatchObject({ kind: 'BLOCKED_UNKNOWN', requestId: body.requestId });
    expect(evaluate).not.toHaveBeenCalled();
    expect(JSON.stringify({ requests, attempts })).toBe(snapshot);
  });
});

function setup(overrides: { countTokens?: () => Promise<number>; generate?: () => Promise<any>; reserve?: () => Promise<any> } = {},
  qualificationBudget?: QualificationCallBudget, qualificationRuntime?: AiQualificationRuntimeConfig) {
  const store = memoryPrisma();
  const quota = { isAvailable: vi.fn(async () => true), selectProjectIndex: vi.fn(async () => 0),
    inspectCapacity: vi.fn(async () => ({ available: true as const })),
    reserveCall: vi.fn(overrides.reserve ?? (async () => ({ reserved: true }))), recordCooldown: vi.fn(async () => {}) };
  const wire = { countTokens: vi.fn(), generate: vi.fn() };
  const transport = {
    assertReady: vi.fn(),
    countTokens: vi.fn(async (...args: any[]) => {
      transport.assertReady(args[0], args[1], 'COUNT_TOKENS', args[2], args[3]);
      await args[4]?.();
      wire.countTokens();
      return overrides.countTokens ? overrides.countTokens() : 5;
    }),
    generate: vi.fn(async (...args: any[]) => {
      transport.assertReady(args[0], args[1], 'GENERATE', args[2], args[3]);
      await args[4]?.();
      wire.generate();
      return overrides.generate ? overrides.generate() : { body: { text: '{"title":"Intro"}' }, responseHash: 'a'.repeat(64) };
    }),
  };
  const profiles = {
    getCapabilityCandidates: vi.fn(() => [profile('project-test')]),
    getAgentRoutingProfiles: vi.fn(() => []),
    getCapabilityProfile: vi.fn(() => profile('project-test')),
    prepare: vi.fn(() => ({ generationBody: '{}', countTokensBody: '{}', maxOutputTokens: 128 })),
    extract: vi.fn(() => ({ result: { text: '{"title":"Intro"}', providerCalls: 1 }, usage: { inputTokens: 5, outputTokens: 3 }, responseHash: 'a'.repeat(64) })),
  };
  const service = new AiCapabilityService(store.prisma, profiles as any, quota as any, transport as any, () => Date.now(),
    qualificationBudget, qualificationRuntime);
  return { service, ...store, quota, transport, wire, profiles };
}

function researchMarkerHarness(opts: {
  phase?: 'PLAN' | 'DECIDE' | 'SYNTH';
  provider?: 'gemini' | 'deepseek';
  maxOutputTokens?: number;
  inputHashMismatch?: boolean;
  sourcePolicyMismatch?: boolean;
  omitActiveInferenceEpoch?: boolean;
  journalCursorMismatch?: boolean;
  journalOrdinalMismatch?: boolean;
  omitJournalCursor?: boolean;
  omitJournalOrdinal?: boolean;
  omitJournalWorkflowEpoch?: boolean;
  intentDeadlineMismatch?: boolean;
  currentAttemptPhase?: 'COUNT_TOKENS' | 'GENERATE';
  currentReservedInputTokens?: number;
  priorSteps?: Array<{ phase: 'PLAN' | 'DECIDE'; stepOrdinal: number; inputTokens: number; outputTokens: number }>;
} = {}) {
  const nowMs = Date.now();
  const taskId = randomUUID();
  const ownerId = 'research-owner-1';
  const workflowEpoch = 1;
  const inferenceWorkflowEpoch = 1;
  const leaseToken = 4;
  const revision = 2;
  const sourcePolicyVersion = 'publisher-index-v1';
  const effectiveDeadlineAt = new Date(nowMs + 60_000).toISOString();
  const ownerHash = createHash('sha256').update(ownerId).digest('hex');
  const resourcePrefix = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}`;
  const ownerResourceRef = `${resourcePrefix}:${revision}:actor-${ownerHash}`;
  const stepIntents: Record<string, any> = {};
  const attempts: Array<Record<string, any>> = [];
  const requestRows = new Map<string, Record<string, any>>();

  const addPriorStep = (step: NonNullable<typeof opts.priorSteps>[number]) => {
    const requestId = randomUUID();
    const inputHash = createHash('sha256').update(`prior:${step.phase}:${step.stepOrdinal}`).digest('hex');
    const intent = { requestId, phase: step.phase, providerKind: 'PRIMARY', taskWorkflowEpoch: workflowEpoch,
      inferenceWorkflowEpoch, stepOrdinal: step.stepOrdinal, resourceRevision: revision, asOf: effectiveDeadlineAt,
      effectiveDeadlineAt, inputHash, sourcePolicyVersion };
    stepIntents[`${step.phase}:${workflowEpoch}:${inferenceWorkflowEpoch}:${step.stepOrdinal}:PRIMARY`] = intent;
    const requestRowId = randomUUID();
    const priorRequestRow = { id: requestRowId, callerService: 'ai-service', requestId, capability: 'research-text',
      provider: 'gemini', ownerResourceRef, inputHash, deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1,
      status: 'SETTLED' };
    requestRows.set(requestRowId, priorRequestRow);
    attempts.push(
      { id: randomUUID(), attemptId: randomUUID(), requestRowId, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
        reservedInputTokens: null, observedInputTokens: step.inputTokens, reservedOutputTokens: null, observedOutputTokens: 0,
        request: priorRequestRow },
      { id: randomUUID(), attemptId: randomUUID(), requestRowId, phase: 'GENERATE', dispatchState: 'SETTLED',
        reservedInputTokens: step.inputTokens, observedInputTokens: step.inputTokens,
        reservedOutputTokens: step.outputTokens, observedOutputTokens: step.outputTokens, request: priorRequestRow },
    );
  };
  for (const step of opts.priorSteps ?? []) addPriorStep(step);

  const phase = opts.phase ?? 'PLAN';
  const provider = opts.provider ?? 'gemini';
  const maxOutputTokens = opts.maxOutputTokens ?? (phase === 'PLAN' ? RESEARCH_GRAPH_BOUNDS.planOutputTokens
    : phase === 'DECIDE' ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens : RESEARCH_GRAPH_BOUNDS.synthOutputTokens);
  const stepOrdinal = phase === 'PLAN' ? 0 : phase === 'DECIDE' ? 1 : 2;
  const requestId = randomUUID();
  const inputHash = 'a'.repeat(64);
  const intent = { requestId, phase, providerKind: 'PRIMARY', taskWorkflowEpoch: workflowEpoch, inferenceWorkflowEpoch,
    stepOrdinal, resourceRevision: revision, asOf: effectiveDeadlineAt,
    effectiveDeadlineAt: opts.intentDeadlineMismatch ? new Date(nowMs + 50_000).toISOString() : effectiveDeadlineAt,
    inputHash: opts.inputHashMismatch ? 'f'.repeat(64) : inputHash,
    sourcePolicyVersion: opts.sourcePolicyMismatch ? 'publisher-index-v0' : sourcePolicyVersion };
  stepIntents[`${phase}:${workflowEpoch}:${inferenceWorkflowEpoch}:${stepOrdinal}:PRIMARY`] = intent;
  const journal = researchExecutionJournalV1Schema.parse({ version: 1, engine: 'LANGGRAPH_V1',
    executionSessionId: resolveCurrentResearchExecutionSessionId(1),
    boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
    cursor: opts.journalCursorMismatch ? phase === 'PLAN' ? 'DECIDE' : 'PLAN'
      : phase === 'SYNTH' ? 'SYNTHESIZE' : phase,
    logicalStepOrdinal: opts.journalOrdinalMismatch ? stepOrdinal + 1 : stepOrdinal,
    taskWorkflowEpoch: workflowEpoch,
    activeInferenceEpoch: inferenceWorkflowEpoch, stepIntents });
  const rawJournal: Record<string, any> = { ...journal };
  if (opts.omitActiveInferenceEpoch) delete rawJournal.activeInferenceEpoch;
  if (opts.omitJournalCursor) delete rawJournal.cursor;
  if (opts.omitJournalOrdinal) delete rawJournal.logicalStepOrdinal;
  if (opts.omitJournalWorkflowEpoch) delete rawJournal.taskWorkflowEpoch;
  const inputSchema = phase === 'PLAN' ? 'research.plan.v2' : phase === 'DECIDE' ? 'research.next-action.v1' : 'research.synthesize.v1';
  const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision },
    provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash, inputSchema, dataPolicy: 'GENERAL',
    consent: { accepted: true, termsVersion: 'research-v1', profileVersion: 'research-v1' }, input: { goal: 'research' },
    options: { maxOutputTokens }, deadlineAt: effectiveDeadlineAt };
  const persistedInputHash = serviceBodyHash({ purpose: request.purpose, resource: request.resource, provenance: request.provenance,
    inputHash: request.inputHash, inputSchema: request.inputSchema, dataPolicy: request.dataPolicy, consent: request.consent,
    input: request.input, options: request.options });
  const currentRequestRowId = randomUUID();
  const requestRow = { id: currentRequestRowId, callerService: 'ai-service', requestId, capability: 'research-text',
    provider, ownerResourceRef, inputHash: persistedInputHash, deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1,
    status: 'ADMITTED' };
  requestRows.set(currentRequestRowId, requestRow);
  const currentAttempt: Record<string, any> = { id: randomUUID(), attemptId: randomUUID(), requestRowId: currentRequestRowId,
    phase: opts.currentAttemptPhase ?? 'COUNT_TOKENS', dispatchState: 'RESERVED',
    reservedInputTokens: opts.currentReservedInputTokens ?? (opts.currentAttemptPhase === 'GENERATE' ? 100 : null),
    observedInputTokens: null, reservedOutputTokens: opts.currentAttemptPhase === 'GENERATE' ? maxOutputTokens : null,
    observedOutputTokens: null, request: requestRow };
  attempts.push(currentAttempt);
  if (opts.currentAttemptPhase === 'GENERATE') {
    attempts.push({ id: randomUUID(), attemptId: randomUUID(), requestRowId: currentRequestRowId,
      phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, observedInputTokens: 100,
      reservedOutputTokens: null, observedOutputTokens: 0, request: requestRow });
  }
  const task = { id: taskId, ownerId, status: 'PLANNING', writerGeneration: 1, workflowEpoch,
    acceptedAt: new Date(nowMs - 1_000),
    leaseToken, leaseUntil: new Date(nowMs + 30_000), deadlineAt: new Date(nowMs + 120_000), sourcePolicyVersion,
    usageJournal: rawJournal };
  const prisma: any = {
    $transaction: vi.fn(async (operation: (tx: any) => unknown) => operation(prisma)),
    $queryRaw: vi.fn(async () => []),
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
    researchTask: { findUnique: vi.fn(async ({ where }: any) => where.id === taskId ? task : null) },
    aiProviderRequest: {
      findUnique: vi.fn(async ({ where }: any) => requestRows.get(where.id) ?? null),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = requestRows.get(where.id);
        if (!row || where.dispatchGeneration !== row.dispatchGeneration) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderAttempt: {
      findMany: vi.fn(async () => attempts),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find((candidate) => candidate.id === where.id && candidate.dispatchState === where.dispatchState);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
  };
  const fence = { taskId, workflowEpoch, leaseToken, inferenceWorkflowEpoch };
  const service = new AiCapabilityService(prisma as never, undefined, undefined, undefined, () => nowMs);
  const markDispatched = () => (service as any).markDispatched(requestRow, currentAttempt, 1,
    fence, request, maxOutputTokens);
  return { service, prisma, task, requestRow, currentAttempt, attempts, markDispatched };
}

function makeBudgetResearchReportDocument() {
  const assertion = { assertionId: 'a1', text: 'The claim is an assumption.', goalIds: ['g1'],
    kind: 'ASSUMPTION', assumptionId: 'assumption-1', basis: 'INFERRED' };
  return { version: 1, language: 'en', title: 'Research', summary: 'An assumption.', summaryAssertionIds: ['a1'],
    disposition: 'REPORT', sections: [{ sectionId: 's1', title: 'Overview', goalIds: ['g1'], blocks: [
      { kind: 'PARAGRAPH', text: 'This is an assumption.', assertionIds: ['a1'] },
    ] }], assertions: [assertion], assumptions: ['assumption-1'], materialLimitations: [] };
}

function makeBudgetResearchBrief() {
  return { version: 1, objective: 'Research the application', audience: 'A product team', language: 'en',
    scope: 'Design and delivery options', exclusions: [], assumptions: [],
    deliverables: [{ deliverableId: 'd1', title: 'Research report' }],
    goals: [{ goalId: 'g1', question: 'How should the application be designed?', priority: 'CORE',
      answerCriteria: ['Describe a suitable design'], evidenceNeeds: [], deliverableIds: ['d1'] }],
    queryPlan: [{ queryId: 'q1', goalIds: ['g1'], query: 'application design', publisherFamilies: ['postgresql-docs'], purpose: 'implementation' }],
  };
}

function makeBudgetResearchGoalContext(brief = makeBudgetResearchBrief(), artifacts: any[] = [], evidence: any[] = [], draft?: any) {
  return selectResearchContextForGoals({
    brief,
    coverage: assessResearchGoalCoverage(brief as any, artifacts as any, evidence as any, draft),
    artifacts,
    evidence,
    maxInputTokens: 32_000,
  });
}

function researchV2BudgetHarness(opts: { phase?: 'PLAN' | 'DECIDE' | 'ANALYZE' | 'SYNTH'; stepCount?: number; maxOutputTokens?: number;
  inputSchema?: string; qualityBounds?: typeof RESEARCH_QUALITY_BOUNDS_V1 | typeof RESEARCH_QUALITY_BOUNDS_V2 | typeof RESEARCH_QUALITY_BOUNDS_V3;
  deadlineOffsetMs?: number } = {}) {
  const now = new Date();
  const deadlineAt = new Date(now.getTime() + (opts.deadlineOffsetMs ?? 1_200_000));
  const taskId = randomUUID();
  const requestId = randomUUID();
  const ownerId = 'research-quality-bounds-owner';
  const ownerHash = createHash('sha256').update(ownerId).digest('hex');
  const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${ownerHash}`;
  const phase = opts.phase ?? 'SYNTH';
  const qualityBounds = opts.qualityBounds ?? RESEARCH_QUALITY_BOUNDS_V1;
  const stepId = opts.inputSchema === 'research.review.v1' ? 'report-review' : `quality-${phase.toLowerCase()}-1`;
  const qualityBrief = makeBudgetResearchBrief();
  const reviewDocument = makeBudgetResearchReportDocument();
  const goalContext = makeBudgetResearchGoalContext(structuredClone(qualityBrief), [], [],
    opts.inputSchema === 'research.review.v1' ? reviewDocument : undefined);
  const reviewDocumentHash = serviceBodyHash(reviewDocument);
  const inputHash = 'a'.repeat(64);
  const intent = { requestId, stepId, phase, logicalRevision: 1, attemptOrdinal: 1, basisHash: 'b'.repeat(64),
    taskWorkflowEpoch: 1, resourceRevision: 2, asOf: now.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
    inputHash, sourcePolicyVersion: 'publisher-index-v1', qualityVersion: 1 as const };
  const steps = Object.fromEntries(Array.from({ length: opts.stepCount ?? 1 }, (_, index) => {
    const id = index === 0 ? stepId : `settled-step-${index}`;
    return [id, { stepId: id, phase: index === 0 ? phase : 'ANALYZE', status: index === 0 ? 'CLAIMED' : 'SETTLED',
      basisHash: 'b'.repeat(64), ...(index === 0 ? { currentIntent: intent } : {}) }];
  }));
  const usageJournal = researchExecutionJournalV2Schema.parse({ version: 2, engine: 'LANGGRAPH_V2',
    boundsVersion: qualityBounds.boundsVersion, qualityVersion: 1, quality: { bounds: qualityBounds },
    taskWorkflowEpoch: 1, cursor: phase === 'SYNTH' ? 'SYNTHESIZE' : phase, logicalStepOrdinal: 0, asOf: now.toISOString(), steps });
  usageJournal.quality!.brief = structuredClone(qualityBrief) as any;
  if (opts.inputSchema === 'research.review.v1') usageJournal.quality!.drafts = [
    { stepId: 'report-synth', hash: reviewDocumentHash, score: 10, document: reviewDocument as any },
  ];
  const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
    provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
    inputSchema: opts.inputSchema ?? (phase === 'PLAN' ? 'research.plan.v2' : phase === 'DECIDE' ? 'research.next-action.v1'
      : phase === 'ANALYZE' ? 'research.analyze.v2' : 'research.synthesize.v2'),
    dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'deepseek-terms' },
    input: { goal: 'Research the application', qualityVersion: 1, brief: structuredClone(qualityBrief), goalContext, artifacts: [], selectedExcerpts: [],
      ...(opts.inputSchema === 'research.review.v1' ? { draft: reviewDocument } : {}) },
    options: { maxOutputTokens: opts.maxOutputTokens ?? (opts.inputSchema === 'research.review.v1' ? qualityBounds.reviewOutputTokens
      : phase === 'SYNTH' ? 12_000 : phase === 'PLAN' ? qualityBounds.planOutputTokens : 3_000) },
    deadlineAt: deadlineAt.toISOString() } as AiCapabilityRequest;
  const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
    ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
  requestRow.inputHash = requestPayloadHash(request);
  const currentAttempt = { id: randomUUID(), requestRowId: requestRow.id, phase: 'GENERATE', dispatchState: 'RESERVED',
    reservedInputTokens: 1_000, observedInputTokens: null, reservedOutputTokens: request.options.maxOutputTokens, observedOutputTokens: null };
  const tx = { aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, request: requestRow }]) } };
  const task = { ownerId, sourcePolicyVersion: 'publisher-index-v1', workflowEpoch: 1, deadlineAt, usageJournal };
  const service = new AiCapabilityService({} as any);
  const providerProfile = { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
  return { service, tx, task, requestRow, currentAttempt, request, providerProfile, taskId };
}

describe('central AI capability requests', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('blocks both Career operations during Career maintenance', async () => {
    const { prisma } = setup();
    const governance = { assertEnabled: vi.fn(async () => { throw { code: 'AI_FEATURE_DISABLED' }; }) };
    const service = new AiCapabilityService(prisma as any, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, governance as any);
    for (const operation of ['ANALYSIS', 'ROADMAP_GENERATION']) {
      await expect((service as any).assertGovernanceEnabled('career-intelligence', operation))
        .rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED' });
    }
    expect(governance.assertEnabled.mock.calls).toEqual([['career-intelligence'], ['career-intelligence']]);
  });

  it('never links a cross-provider fallback after a SENT or UNKNOWN attempt', async () => {
    const prisma = { aiProviderAttempt: { findMany: vi.fn(async () => [{ attemptNumber: 1, phase: 'GENERATE',
      dispatchState: 'UNKNOWN', outcome: 'GENERATE_GROQ_TRANSIENT_SERVER_ERROR_HTTP_503|CERTAINTY=UNKNOWN' }]) } };
    const service = new AiCapabilityService(prisma as any) as any;
    await expect(service.isLinkedFailoverEligible('row', { status: 'UNKNOWN' })).resolves.toBe(false);
    await expect(service.isLinkedFailoverEligible('row', { status: 'FAILED' })).resolves.toBe(false);
    expect(prisma.aiProviderAttempt.findMany).toHaveBeenCalledTimes(1);
  });

  it('checks active account state for the persisted Research owner', async () => {
    const { service } = setup();
    const agentAccounts = { assertActive: vi.fn(async () => undefined) };
    (service as any).agentAccounts = agentAccounts;
    const request = { requestId: randomUUID(), purpose: 'research-text',
      provenance: { source: 'SYSTEM', actorId: 'submitted-actor', traceId: 'trace-1' } };
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({ ownerId: 'persisted-owner' });

    await expect((service as any).assertActorAccess(request, { provider: 'deepseek' })).resolves.toBeUndefined();
    expect(agentAccounts.assertActive).toHaveBeenCalledExactlyOnceWith({
      userId: 'persisted-owner', userRole: '', traceId: 'trace-1',
    });

    agentAccounts.assertActive.mockRejectedValueOnce(new Error('Inactive account'));
    await expect((service as any).assertActorAccess(request, { provider: 'deepseek' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('admits finite developmentSession for career-intelligence only for matching actor and facade provenance', async () => {
    const now = Date.now();
    const actorId = 'career-eval-actor';
    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: now - 60_000,
      expiresAt: now + 300_000,
      allows: vi.fn((id: string) => id === actorId),
      isStopped: () => false,
      withinWindow: () => true,
      isActive: () => true,
      hasRemainingBudget: () => true,
      definition: { id: randomUUID(), operational: undefined, expiresAt: new Date(now + 300_000).toISOString() },
    } as any);
    try {
      const { service, profiles } = setup();
      const groqCareer = { ...groqFixtureProfile(), capability: 'career-intelligence', requiredScope: 'ai:career:generate' };
      profiles.getCapabilityCandidates.mockReturnValue([groqCareer]);
      const body = {
        ...request(),
        purpose: 'career-intelligence' as const,
        resource: { kind: 'CAREER_PROFILE' as const, id: actorId },
        provenance: { source: 'LEARNING_FACADE' as const, actorId },
        consent: { accepted: true as const, profileVersion: groqCareer.profileVersion, termsVersion: groqCareer.termsVersion },
      };
      body.provenance = { ...body.provenance, requestId: body.requestId } as any;
      const prepared = await (service as any).prepareCapabilityPipeline('learning-service', body, ['ai:career:generate'], false);
      expect(prepared.profile?.provider).toBe('groq');

      const mismatchBody = {
        ...body,
        requestId: randomUUID(),
        resource: { kind: 'CAREER_PROFILE' as const, id: 'other-actor' },
        provenance: { source: 'LEARNING_FACADE' as const, actorId: 'other-actor' },
      };
      await expect((service as any).prepareCapabilityPipeline('learning-service', mismatchBody, ['ai:career:generate'], false))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
    } finally {
      devSpy.mockRestore();
    }
  });

  it.each([
    { scenario: 'valid response', state: 'SETTLED', expected: { kind: 'SETTLED', provider: 'deepseek' } },
    { scenario: 'invalid response with settled accounting', state: 'FAILED',
      expected: { kind: 'FAILED', reason: 'PROVIDER_RESPONSE_INVALID' } },
    { scenario: 'invalid response with uncertain accounting', state: 'UNKNOWN',
      expected: { kind: 'BLOCKED_UNKNOWN', reason: 'PROVIDER_OUTCOME_UNCERTAIN' } },
  ])('uses the consented DeepSeek primary before the Groq Research backup for $scenario', async ({ state, expected }) => {
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'false');
    const { service, attempts } = setup();
    const now = Date.now();
    const actorId = 'research-owner-route';
    const taskId = randomUUID();
    const requestId = randomUUID();
    const input = { topic: 'Research a versioned feature' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-research-v1', termsVersion: 'deepseek-terms-v1',
      maxOutputTokens: 4_000, timeoutMs: 60_000, limits: { rpm: 30, tpm: 8_000, rpd: 1_000 } };
    const groq = { ...groqFixtureProfile(), capability: 'research-text', profileVersion: 'groq-research-v1',
      termsVersion: 'groq-research-terms-v1' };
    const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId, taskId, requestId }, inputHash: serviceBodyHash(input), inputSchema: 'research.plan.v2',
      dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: deepseek.profileVersion, termsVersion: deepseek.termsVersion },
      backupConsent: { accepted: true, profileVersion: groq.profileVersion, termsVersion: groq.termsVersion }, input,
      options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const row = { id: randomUUID(), requestId, result: null };
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
      ownerId: actorId,
      acceptedAt: new Date(now - 60_000),
      usageJournal: { version: 2, executionSessionId: resolveCurrentResearchExecutionSessionId(1) },
    });
    vi.spyOn(service as any, 'findRequest').mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    vi.spyOn(service as any, 'evaluateCapabilityRoutes').mockResolvedValue({ anyAvailable: true, routes: [
      { provider: 'deepseek', profile: deepseek, capacityState: 'AVAILABLE', reason: 'READY' },
      { provider: 'groq', profile: groq, capacityState: 'AVAILABLE', reason: 'READY' },
    ] });
    (service as any).groqAdapter = { prepare: vi.fn(() => ({ maxOutputTokens: 1_000, inputEstimateTokens: 100, generationBody: '{}' })) };
    (service as any).createRequest = vi.fn(async (...args: any[]) => ({ created: true, request: { ...row, provider: args[3].provider } }));
    const dispatch = vi.fn(async () => ({ status: state, requestId,
      ...(state !== 'SETTLED' ? { reason: 'PROVIDER_RESPONSE_INVALID' } : {}) }));
    (service as any).dispatch = dispatch;
    if (state !== 'SETTLED') {
      attempts.push({ requestRowId: row.id, phase: 'GENERATE',
        dispatchState: state === 'FAILED' ? 'SETTLED' : 'UNKNOWN', reservedUsdMicros: 0n, observedUsdMicros: null });
    }

    const result = await service.submitResearchV2Step('ai-service', request, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 });

    expect(result).toMatchObject(expected);
    expect((service as any).createRequest.mock.calls[0]?.[3].provider).toBe('deepseek');
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('accepts a DeepSeek Research request that fits the model context window without an inherited TPM limit', async () => {
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'false');
    const { service } = setup();
    const now = Date.now();
    const actorId = 'research-owner-context';
    const taskId = randomUUID();
    const requestId = randomUUID();
    const input = { topic: 'Research a bounded technical question' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-research-v1', termsVersion: 'deepseek-terms-v1',
      maxInputTokens: 10_000, maxOutputTokens: 8_000, timeoutMs: 60_000, limits: null };
    const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId, taskId, requestId }, inputHash: serviceBodyHash(input), inputSchema: 'research.synthesize.v2',
      dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: deepseek.profileVersion, termsVersion: deepseek.termsVersion },
      input, options: { maxOutputTokens: 8_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const row = { id: randomUUID(), requestId, result: null };
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
      ownerId: actorId,
      acceptedAt: new Date(now - 60_000),
      usageJournal: { version: 2, executionSessionId: resolveCurrentResearchExecutionSessionId(1) },
    });
    vi.spyOn(service as any, 'findRequest').mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    vi.spyOn(service as any, 'evaluateCapabilityRoutes').mockResolvedValue({ anyAvailable: true, routes: [
      { provider: 'deepseek', profile: deepseek, capacityState: 'AVAILABLE', reason: 'READY' },
    ] });
    (service as any).groqAdapter = { prepare: vi.fn(() => ({ maxOutputTokens: 8_000, inputEstimateTokens: 6_000, generationBody: '{}' })) };
    const createRequest = vi.fn(async (...args: any[]) => ({ created: true,
      request: { ...row, provider: args[3].provider } }));
    const dispatch = vi.fn(async () => ({ status: 'SETTLED', requestId }));
    (service as any).createRequest = createRequest;
    (service as any).dispatch = dispatch;

    await expect(service.submitResearchV2Step('ai-service', request, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 })).resolves.toMatchObject({ kind: 'SETTLED', provider: 'deepseek' });
    expect(createRequest).toHaveBeenCalledOnce();
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it.each([
    { kind: 'request-count', limits: { rpm: 30, tpm: 8_000, rpd: 1 }, tokensPerDay: 100_000 },
    { kind: 'token-count', limits: { rpm: 30, tpm: 8_000, rpd: 100 }, tokensPerDay: 1 },
  ])('does not impose serving Groq daily $kind limits', async ({ limits, tokensPerDay }) => {
    const { service, prisma, attempts } = setup();
    const profile = { ...groqFixtureProfile(), limits, tokensPerDay };
    const pool = (service as any).groqAccountPool(profile);
    attempts.push({ requestRowId: randomUUID(), quotaPool: pool, phase: 'GENERATE', dispatchState: 'SETTLED',
      createdAt: new Date(Date.now() - 1_000), settledAt: new Date(Date.now() - 500), deadlineAt: new Date(Date.now() + 60_000),
      observedInputTokens: 20, observedOutputTokens: 20, reservedInputTokens: 10, reservedOutputTokens: 10,
      outcome: 'SETTLED' });

    await expect((service as any).inspectGroqCapacity(prisma, profile, pool, 100)).resolves.toMatchObject({
      ok: true, remainingDayTokens: Infinity, remainingDayRequests: Infinity,
    });
  });

  it('retains serving Groq RPM and TPM backpressure when daily caps are absent', async () => {
    const { service, prisma, attempts } = setup();
    const profile = { ...groqFixtureProfile(), limits: { rpm: 1, tpm: 100, rpd: 1 }, tokensPerDay: 1 };
    const pool = (service as any).groqAccountPool(profile);
    attempts.push({ requestRowId: randomUUID(), quotaPool: pool, phase: 'GENERATE', dispatchState: 'SETTLED',
      createdAt: new Date(Date.now() - 1_000), settledAt: new Date(Date.now() - 500), deadlineAt: new Date(Date.now() + 60_000),
      observedInputTokens: 20, observedOutputTokens: 20, reservedInputTokens: 10, reservedOutputTokens: 10,
      outcome: 'SETTLED' });

    await expect((service as any).inspectGroqCapacity(prisma, profile, pool, 10)).resolves.toMatchObject({
      ok: false, kind: 'WAIT_CAPACITY', dimension: 'RPM',
    });
    await expect((service as any).inspectGroqCapacity(prisma, profile, pool, 101)).resolves.toMatchObject({
      ok: false, kind: 'REQUEST_TOO_LARGE', maxWindowTokens: 100,
    });
  });

  it.each([
    { certainty: 'SENT' as const, status: 503, origin: 'PROVIDER' as const },
    { certainty: 'UNKNOWN' as const, status: undefined, origin: 'NETWORK' as const },
  ])('does not route DeepSeek Research to Groq after a $certainty outcome', async ({ certainty, status, origin }) => {
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'false');
    const { service } = setup();
    const now = Date.now();
    const actorId = 'research-owner-no-replay';
    const taskId = randomUUID();
    const requestId = randomUUID();
    const input = { topic: 'Research a versioned feature' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-research-v1', termsVersion: 'deepseek-terms-v1',
      maxOutputTokens: 4_000, timeoutMs: 60_000, limits: { rpm: 30, tpm: 8_000, rpd: 1_000 } };
    const groq = { ...groqFixtureProfile(), capability: 'research-text', profileVersion: 'groq-research-v1',
      termsVersion: 'groq-research-terms-v1' };
    const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId, taskId, requestId }, inputHash: serviceBodyHash(input), inputSchema: 'research.plan.v2',
      dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: deepseek.profileVersion, termsVersion: deepseek.termsVersion },
      backupConsent: { accepted: true, profileVersion: groq.profileVersion, termsVersion: groq.termsVersion }, input,
      options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const row = { id: randomUUID(), requestId, result: null };
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
      ownerId: actorId,
      acceptedAt: new Date(now - 60_000),
      usageJournal: { version: 2, executionSessionId: resolveCurrentResearchExecutionSessionId(1) },
    });
    vi.spyOn(service as any, 'findRequest').mockResolvedValue(null);
    vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    vi.spyOn(service as any, 'evaluateCapabilityRoutes').mockResolvedValue({ anyAvailable: true, routes: [
      { provider: 'deepseek', profile: deepseek, capacityState: 'AVAILABLE', reason: 'READY' },
      { provider: 'groq', profile: groq, capacityState: 'AVAILABLE', reason: 'READY' },
    ] });
    (service as any).groqAdapter = { prepare: vi.fn(() => ({ maxOutputTokens: 1_000, inputEstimateTokens: 100, generationBody: '{}' })) };
    const createRequest = vi.fn(async (...args: any[]) => ({ created: true,
      request: { ...row, provider: args[3].provider } }));
    const dispatch = vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' }));
    (service as any).createRequest = createRequest;
    (service as any).dispatch = dispatch;
    vi.spyOn(service as any, 'getUsageProjection').mockResolvedValue({
      attemptIds: ['attempt-1'], reservedUsdMicros: '0', actualUsdMicros: '0',
      generateDispatchState: certainty, dispatchCertainty: certainty,
      providerFailure: { provider: 'deepseek', phase: 'GENERATE', errorOrigin: origin,
        category: 'TRANSIENT_SERVER_ERROR', ...(status ? { providerStatus: status } : {}) },
    });

    await expect(service.submitResearchV2Step('ai-service', request, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 })).resolves.toMatchObject({ kind: 'BLOCKED_UNKNOWN' });
    expect(createRequest).toHaveBeenCalledTimes(1);
    expect(createRequest.mock.calls[0]?.[3].provider).toBe('deepseek');
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('accepts a persisted DeepSeek Research V2 primary intent within the existing task bounds', async () => {
    const now = new Date();
    const deadlineAt = new Date(now.getTime() + 60_000);
    const taskId = randomUUID();
    const requestId = randomUUID();
    const ownerId = 'research-owner-v2';
    const actorHash = createHash('sha256').update(ownerId).digest('hex');
    const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
    const inputHash = 'a'.repeat(64);
    const request = {
      requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
      inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'deepseek-terms' },
      input: { topic: 'Research' }, options: { maxOutputTokens: 1_000 }, deadlineAt: deadlineAt.toISOString(),
    } as AiCapabilityRequest;
    const intent = { requestId, stepId: 'plan', phase: 'PLAN', logicalRevision: 1, attemptOrdinal: 1,
      basisHash: 'b'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 2, asOf: now.toISOString(),
      effectiveDeadlineAt: deadlineAt.toISOString(), inputHash, sourcePolicyVersion: 'publisher-index-v1' };
    const usageJournal = researchExecutionJournalV2Schema.parse({
      version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
      taskWorkflowEpoch: 1, cursor: 'PLAN', logicalStepOrdinal: 0, asOf: now.toISOString(),
      steps: { plan: { stepId: 'plan', phase: 'PLAN', status: 'CLAIMED', basisHash: intent.basisHash, currentIntent: intent } },
    });
    const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
      ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
    requestRow.inputHash = requestPayloadHash(request);
    const currentAttempt = { id: randomUUID(), requestRowId: requestRow.id, phase: 'COUNT_TOKENS', dispatchState: 'RESERVED' };
    const tx = { aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, reservedInputTokens: null,
      observedInputTokens: null, reservedOutputTokens: null, observedOutputTokens: null, request: requestRow }]) } };
    const task = { ownerId, sourcePolicyVersion: 'publisher-index-v1', workflowEpoch: 1, deadlineAt: new Date(now.getTime() + 120_000), usageJournal };
    const service = new AiCapabilityService({} as any);

    await expect((service as any).assertResearchV2DispatchBudget(tx, task, requestRow, currentAttempt,
      { taskId, workflowEpoch: 1, leaseToken: 1 }, request, 1_000, undefined, 1_000,
      { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile)).resolves.toBeUndefined();
  });

  it('rejects mismatched quality versions across the Research V2 journal, intent, and request input', async () => {
    const now = new Date();
    const deadlineAt = new Date(now.getTime() + 60_000);
    const taskId = randomUUID();
    const requestId = randomUUID();
    const ownerId = 'research-owner-quality-v2';
    const actorHash = createHash('sha256').update(ownerId).digest('hex');
    const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
    const inputHash = 'c'.repeat(64);
    const baseRequest = {
      requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
      inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'deepseek-terms' },
      options: { maxOutputTokens: 1_000 }, deadlineAt: deadlineAt.toISOString(),
    } as AiCapabilityRequest;
    const baseIntent = { requestId, stepId: 'plan', phase: 'PLAN', logicalRevision: 1, attemptOrdinal: 1,
      basisHash: 'd'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 2, asOf: now.toISOString(),
      effectiveDeadlineAt: deadlineAt.toISOString(), inputHash, sourcePolicyVersion: 'publisher-index-v1' };
    const currentAttempt = { id: randomUUID(), requestRowId: '', phase: 'COUNT_TOKENS', dispatchState: 'RESERVED' };
    const service = new AiCapabilityService({} as any);
    const check = async (journalQuality: boolean, intentQuality: boolean, requestQuality: boolean, requestBrief = false) => {
      const request = { ...baseRequest, input: {
        goal: 'Research the application', language: 'en', allowedPublishers: ['postgresql-docs'],
        ...(requestQuality ? { qualityVersion: 1 } : {}),
        ...(requestBrief ? { brief: { version: 1 } } : {}),
      } };
      const currentIntent = { ...baseIntent, ...(intentQuality ? { qualityVersion: 1 as const } : {}) };
      const legacyJournal = {
        version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
        taskWorkflowEpoch: 1, cursor: 'PLAN', logicalStepOrdinal: 0, asOf: now.toISOString(),
        steps: { plan: { stepId: 'plan', phase: 'PLAN', status: 'CLAIMED', basisHash: baseIntent.basisHash, currentIntent } },
      };
      const usageJournal = researchExecutionJournalV2Schema.parse(journalQuality ? {
        ...legacyJournal, boundsVersion: RESEARCH_QUALITY_BOUNDS_V1.boundsVersion, qualityVersion: 1,
        quality: { bounds: RESEARCH_QUALITY_BOUNDS_V1 },
      } : legacyJournal);
      const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
        ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
      requestRow.inputHash = requestPayloadHash(request);
      currentAttempt.requestRowId = requestRow.id;
      const tx = { aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, reservedInputTokens: null,
        observedInputTokens: null, reservedOutputTokens: null, observedOutputTokens: null, request: requestRow }]) } };
      const task = { ownerId, sourcePolicyVersion: 'publisher-index-v1', workflowEpoch: 1,
        deadlineAt: new Date(now.getTime() + 1_200_000), usageJournal };
      return (service as any).assertResearchV2DispatchBudget(tx, task, requestRow, currentAttempt,
        { taskId, workflowEpoch: 1, leaseToken: 1 }, request, 1_000, undefined, 1_000,
        { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile);
    };

    await expect(check(true, true, true)).resolves.toBeUndefined();
    await expect(check(false, true, true)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(check(true, false, true)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(check(true, true, false)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(check(false, false, false, true)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('accepts a quality SYNTH reservation at its pinned 12k per-call output cap', async () => {
    const harness = researchV2BudgetHarness();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('uses the pinned 2k quality review cap within the SYNTH phase', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
    const currentDraft = (harness.request.input as any).draft;
    const olderDraft = { ...currentDraft, title: 'Earlier research draft' };
    harness.task.usageJournal.quality!.drafts = [
      { stepId: 'report-synth', hash: serviceBodyHash(olderDraft), score: 10, document: olderDraft } as any,
      { stepId: 'report-synth-revision-1', hash: serviceBodyHash(currentDraft), score: 10, document: currentDraft } as any,
    ];
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
    (harness.request.input as any).draft = olderDraft;
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    (harness.request.input as any).draft = currentDraft;
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    (harness.request.input as any).draft = { ...(harness.request.input as any).draft, summary: 'A changed draft.' };
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('uses the pinned V2 plan and review output ceilings without widening V1 tasks', async () => {
    const v2Plan = researchV2BudgetHarness({ phase: 'PLAN', maxOutputTokens: 8_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V2 });
    await expect((v2Plan.service as any).assertResearchV2DispatchBudget(v2Plan.tx, v2Plan.task, v2Plan.requestRow,
      v2Plan.currentAttempt, { taskId: v2Plan.taskId, workflowEpoch: 1, leaseToken: 1 }, v2Plan.request,
      8_000, undefined, 1_000, v2Plan.providerProfile)).resolves.toBeUndefined();
    const v1Plan = researchV2BudgetHarness({ phase: 'PLAN', maxOutputTokens: 8_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V1 });
    await expect((v1Plan.service as any).assertResearchV2DispatchBudget(v1Plan.tx, v1Plan.task, v1Plan.requestRow,
      v1Plan.currentAttempt, { taskId: v1Plan.taskId, workflowEpoch: 1, leaseToken: 1 }, v1Plan.request,
      8_000, undefined, 1_000, v1Plan.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const v2Review = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V2 });
    await expect((v2Review.service as any).assertResearchV2DispatchBudget(v2Review.tx, v2Review.task, v2Review.requestRow,
      v2Review.currentAttempt, { taskId: v2Review.taskId, workflowEpoch: 1, leaseToken: 1 }, v2Review.request,
      6_000, undefined, 1_000, v2Review.providerProfile)).resolves.toBeUndefined();
    const overV2Review = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_001, qualityBounds: RESEARCH_QUALITY_BOUNDS_V2 });
    await expect((overV2Review.service as any).assertResearchV2DispatchBudget(overV2Review.tx, overV2Review.task, overV2Review.requestRow,
      overV2Review.currentAttempt, { taskId: overV2Review.taskId, workflowEpoch: 1, leaseToken: 1 }, overV2Review.request,
      6_001, undefined, 1_000, overV2Review.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    const v1Review = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V1 });
    await expect((v1Review.service as any).assertResearchV2DispatchBudget(v1Review.tx, v1Review.task, v1Review.requestRow,
      v1Review.currentAttempt, { taskId: v1Review.taskId, workflowEpoch: 1, leaseToken: 1 }, v1Review.request,
      6_000, undefined, 1_000, v1Review.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const v1ReviewDeadline = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000,
      qualityBounds: RESEARCH_QUALITY_BOUNDS_V1, deadlineOffsetMs: 620_000 });
    await expect((v1ReviewDeadline.service as any).assertResearchV2DispatchBudget(v1ReviewDeadline.tx, v1ReviewDeadline.task,
      v1ReviewDeadline.requestRow, v1ReviewDeadline.currentAttempt,
      { taskId: v1ReviewDeadline.taskId, workflowEpoch: 1, leaseToken: 1 }, v1ReviewDeadline.request,
      2_000, undefined, 1_000, v1ReviewDeadline.providerProfile)).resolves.toBeUndefined();
    const v2ReviewDeadline = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_000,
      qualityBounds: RESEARCH_QUALITY_BOUNDS_V2, deadlineOffsetMs: 620_000 });
    await expect((v2ReviewDeadline.service as any).assertResearchV2DispatchBudget(v2ReviewDeadline.tx, v2ReviewDeadline.task,
      v2ReviewDeadline.requestRow, v2ReviewDeadline.currentAttempt,
      { taskId: v2ReviewDeadline.taskId, workflowEpoch: 1, leaseToken: 1 }, v2ReviewDeadline.request,
      6_000, undefined, 1_000, v2ReviewDeadline.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('debits follow-up review slots using their stable journal step IDs', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
    harness.task.usageJournal.quality!.refinementsUsed = 1;
    const initial = harness.task.usageJournal.steps['report-review']!;
    delete harness.task.usageJournal.steps['report-review'];
    initial.stepId = 'report-review-1';
    initial.currentIntent!.stepId = 'report-review-1';
    harness.task.usageJournal.steps['report-review-1'] = initial;
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('rejects a follow-up review ID without the matching persisted refinement', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
    const initial = harness.task.usageJournal.steps['report-review']!;
    delete harness.task.usageJournal.steps['report-review'];
    initial.stepId = 'report-review-1';
    initial.currentIntent!.stepId = 'report-review-1';
    harness.task.usageJournal.steps['report-review-1'] = initial;
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('binds quality goal context, anchors, analysis claims, and seeds to persisted research', async () => {
    const harness = researchV2BudgetHarness();
    const evidence = { evidenceId: 'ev-1', sourceKind: 'NEXEDU_PUBLIC', publisherKey: 'nexedu-public-catalog',
      normalizedUrl: '/roadmaps/application-design', entityId: 'roadmap-1', title: 'Application design roadmap',
      locator: 'section 1', retrievedAt: new Date().toISOString(), contentHash: 'f'.repeat(64),
      rightsRef: 'NEXEDU_PUBLIC_CATALOG', excerpt: 'The roadmap structures work into milestones with clear ownership.' };
    const claim = { claimId: 'claim-1', questionId: 'g1', statement: 'The roadmap structures work into milestones.',
      status: 'SUPPORTED', evidenceIds: ['ev-1'], locators: ['section 1'], scopeOrVersion: 'Current roadmap',
      contradictions: [], limitations: [] };
    const seed = { goalId: 'g1', label: 'INFERENCE', statement: 'Keep project milestones independently reviewable.' };
    const artifact = { stepId: 'analyze-1', phase: 'ANALYZE', basisHash: 'b'.repeat(64), questionIds: ['g1'],
      claims: [claim], recommendationSeeds: [seed], coverage: { g1: 'COVERED' }, limitations: [], validatedAt: new Date().toISOString() };
    harness.task.usageJournal.evidenceRefs = [evidence as any];
    harness.task.usageJournal.artifacts['analyze-1'] = artifact as any;
    const input = harness.request.input as any;
    input.goalContext = makeBudgetResearchGoalContext(input.brief, [artifact], [evidence]);
    const expectedAnchor = input.goalContext.goalPackets[0].anchors[0];
    expect(expectedAnchor?.evidenceId).toBe('ev-1');
    input.selectedExcerpts = [{ ...structuredClone(evidence), excerpt: expectedAnchor.excerpt }];
    const goalPacket = input.goalContext.goalPackets[0];
    const assertBudget = async () => (harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task,
      harness.requestRow, harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile);
    const refreshPayloadHash = () => { harness.requestRow.inputHash = requestPayloadHash(harness.request); };

    refreshPayloadHash();
    await expect(assertBudget()).resolves.toBeUndefined();
    const originalPacket = structuredClone(goalPacket);
    const originalOmissions = structuredClone(input.goalContext.omissions);
    input.goalContext.goalPackets.push(structuredClone(goalPacket));
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    input.goalContext.goalPackets.pop();
    goalPacket.criteria[0].evidenceState = 'SUPPORTED';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.criteria[0].evidenceState = originalPacket.criteria[0].evidenceState;
    goalPacket.contradictions = [{ evidenceIds: ['ev-1', 'ev-fabricated'], summary: 'Unbound contradiction.' }];
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.contradictions = originalPacket.contradictions;
    input.goalContext.omissions.push({ goalId: 'g1', evidenceIds: ['ev-fabricated'], claimIds: [], reason: 'TOKEN_BUDGET' });
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    input.goalContext.omissions = originalOmissions;
    goalPacket.anchors[0].excerpt = 'An excerpt absent from authorized evidence.';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.anchors[0].excerpt = originalPacket.anchors[0].excerpt;
    goalPacket.analyzedAssertions[0].statement = 'A fabricated assertion.';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.analyzedAssertions[0] = structuredClone(claim);
    goalPacket.recommendationSeeds[0].statement = 'A fabricated recommendation.';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.recommendationSeeds[0] = structuredClone(seed);
    input.selectedExcerpts[0].rightsRef = 'UNAUTHORIZED_RIGHTS';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves COUNT capacity for an unpinned task that may auto-route through Gemini', async () => {
    const harness = researchV2BudgetHarness();
    const priorCountAttempts = Array.from({ length: 3 }, () => ({ id: randomUUID(), requestRowId: randomUUID(),
      phase: 'COUNT_TOKENS', dispatchState: 'SETTLED' }));
    harness.tx.aiProviderAttempt.findMany.mockResolvedValue([
      ...(await harness.tx.aiProviderAttempt.findMany()), ...priorCountAttempts,
    ]);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const currentIntent = harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!;
    currentIntent.providerPin = 'deepseek';
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('admits a full refinement-sized input only under its pinned V3 bound and still rejects overflow', async () => {
    for (const bounds of [RESEARCH_QUALITY_BOUNDS_V2, RESEARCH_QUALITY_BOUNDS_V3]) {
      const h = researchV2BudgetHarness({ qualityBounds: bounds, deadlineOffsetMs: bounds.hardDeadlineMs });
      h.task.usageJournal.providerPin = 'deepseek';
      h.task.usageJournal.steps['quality-synth-1']!.currentIntent!.providerPin = 'deepseek';
      const check = (tokens: number) => (h.service as any).assertResearchV2DispatchBudget(h.tx, h.task, h.requestRow,
        h.currentAttempt, { taskId: h.taskId, workflowEpoch: 1, leaseToken: 1 }, h.request, 12_000, undefined, tokens, h.providerProfile);
      if (bounds.boundsVersion === 'research-quality-bounds-v3') {
        await expect(check(64_000)).resolves.toBeUndefined();
        await expect(check(72_001)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      } else await expect(check(64_000)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    }
  });

  it('rejects a quality request whose persisted phase disagrees with its input schema', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.plan.v2', maxOutputTokens: 1_000 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      1_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves the remaining finalization logical steps before dispatch', async () => {
    const harness = researchV2BudgetHarness({ stepCount: 21 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves time for the remaining synthesis finalization suffix', async () => {
    const harness = researchV2BudgetHarness();
    const deadlineAt = new Date(Date.now() + 440_000);
    harness.task.deadlineAt = deadlineAt;
    harness.requestRow.deadlineAt = deadlineAt;
    harness.request.deadlineAt = deadlineAt.toISOString();
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    const currentIntent = harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!;
    currentIntent.effectiveDeadlineAt = deadlineAt.toISOString();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('debits persisted refinement and repair use from the remaining suffix', async () => {
    const harness = researchV2BudgetHarness();
    harness.task.usageJournal.quality!.refinementsUsed = 1;
    harness.task.usageJournal.quality!.repairsUsed = 1;
    const deadlineAt = new Date(Date.now() + 400_000);
    harness.task.deadlineAt = deadlineAt;
    harness.requestRow.deadlineAt = deadlineAt;
    harness.request.deadlineAt = deadlineAt.toISOString();
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!.effectiveDeadlineAt = deadlineAt.toISOString();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('does not reserve an unplanned second review after one is already persisted', async () => {
    const harness = researchV2BudgetHarness();
    const document = makeBudgetResearchReportDocument();
    harness.task.usageJournal.quality!.drafts = [{ stepId: 'report-synth', hash: 'a'.repeat(64), score: 10, document } as any];
    harness.task.usageJournal.quality!.review = { stepId: 'report-review-2', reportHash: 'b'.repeat(64), result: {
      version: 1, action: 'ACCEPT', criteria: [{ goalId: 'g1', criterionId: 'criterion-1', verdict: 'ANSWERED', assertionIds: ['a1'] }],
      unsupportedAssertionIds: [], issues: [], researchGaps: [],
    } } as any;
    harness.task.usageJournal.quality!.refinementsUsed = 2;
    harness.task.usageJournal.quality!.repairsUsed = 1;
    for (const stepId of ['report-review-1', 'report-review-2']) {
      harness.task.usageJournal.steps[stepId] = { stepId, phase: 'SYNTH', dependencyIds: [], status: 'SETTLED',
        logicalRevision: 1, basisHash: 'c'.repeat(64), attemptIds: [] };
    }
    const deadlineAt = new Date(Date.now() + 150_000);
    harness.task.deadlineAt = deadlineAt;
    harness.requestRow.deadlineAt = deadlineAt;
    harness.request.deadlineAt = deadlineAt.toISOString();
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!.effectiveDeadlineAt = deadlineAt.toISOString();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('reserves packed-input capacity for the remaining finalization suffix', async () => {
    const harness = researchV2BudgetHarness();
    const prior = Array.from({ length: 7 }, () => ({ id: randomUUID(), requestRowId: randomUUID(), phase: 'GENERATE',
      dispatchState: 'SETTLED', reservedInputTokens: 47_000, observedInputTokens: 47_000,
      reservedOutputTokens: 0, observedOutputTokens: 0 }));
    harness.tx.aiProviderAttempt.findMany.mockResolvedValue([
      ...(await harness.tx.aiProviderAttempt.findMany()), ...prior,
    ]);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves total output capacity for the remaining finalization suffix', async () => {
    const harness = researchV2BudgetHarness();
    const prior = Array.from({ length: 8 }, () => ({ id: randomUUID(), requestRowId: randomUUID(), phase: 'GENERATE',
      dispatchState: 'SETTLED', reservedInputTokens: 1_000, observedInputTokens: 1_000,
      reservedOutputTokens: 12_000, observedOutputTokens: 12_000 }));
    harness.tx.aiProviderAttempt.findMany.mockResolvedValue([
      ...(await harness.tx.aiProviderAttempt.findMany()), ...prior,
    ]);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('rejects more unique stable logical steps than the quality snapshot permits', async () => {
    const harness = researchV2BudgetHarness({ phase: 'PLAN', stepCount: 25 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      3_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('dispatches the exact granted Companion follow-up once through the scripted transport', async () => {
    const { service, prisma, profiles, wire, requests, attempts } = setup();
    const actorId = 'student-demo', conversationId = randomUUID(), turnId = randomUUID(), taskId = randomUUID();
    const researchRequestId = randomUUID(), followUpRequestId = randomUUID();
    const now = Date.now(), expiresAt = new Date(now + 60_000);
    const pinned = { ...profile('project-test'), capability: 'companion-text', freeTier: true };
    const route = { projectId: pinned.projectId, model: pinned.model, profileVersion: pinned.profileVersion, termsVersion: pinned.termsVersion };
    const storedInput = { goal: 'Dental booking MVP', researchMode: 'APP_BLUEPRINT' };
    const followUpText = 'Use the research above to cut the MVP to two weeks.';
    const resultHash = 'b'.repeat(64);
    const grant = { id: randomUUID(), actorId, conversationId, researchRequestId, followUpRequestId, followUpText,
      researchInputHash: serviceBodyHash(storedInput), sourcePolicyVersion: 'publisher-index-v1', approvalRef: 'fixture-only',
      freeTierEvidence: { ref: 'fixture', projectId: route.projectId, checkedAt: new Date(now - 2000).toISOString(), billingDisabled: true },
      startsAt: new Date(now - 1000).toISOString(), expiresAt: expiresAt.toISOString(),
      research: { ...route, calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { ...route, calls: 2, inputTokens: 8000, outputTokens: 3000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9000 }, maxUsdMicros: 0, concurrency: 1 };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      profiles.getCapabilityCandidates.mockReturnValue([pinned]);
      prisma.learningCompanionTurn.findUnique.mockResolvedValue({ id: turnId, requestId: followUpRequestId, ownerId: actorId,
        acceptedAt: new Date(now), input: { text: followUpText }, revision: 1, writerGeneration: 1, status: 'RUNNING',
        leaseUntil: expiresAt, conversationId, conversation: { ownerId: actorId, status: 'ACTIVE', ...route } });
      prisma.researchTask = { findUnique: vi.fn().mockResolvedValue({ id: taskId, resultHash, workflowEpoch: 1,
        conversationId, status: 'COMPLETED', handoffStatus: 'JOINED', evidence: [], workingExpiresAt: expiresAt,
        sourcePolicyVersion: grant.sourcePolicyVersion, usageJournal: { engine: 'LANGGRAPH_V1' }, input: storedInput }) };
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map(row => ({
        ...row, attempts: attempts.filter(attempt => attempt.requestRowId === row.id),
      })));
      const body = { requestId: randomUUID(), purpose: 'companion-text', resource: { kind: 'COMPANION_TURN', id: turnId, revision: 1 },
        provenance: { source: 'SYSTEM', conversationId, turnId }, inputSchema: 'companion.generation.v1', dataPolicy: 'GENERAL',
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
        options: { maxOutputTokens: 128 }, deadlineAt: expiresAt.toISOString(), input: {
          approvedProfile: { id: 'companion.default', version: 'fixture-v1' }, query: followUpText,
          messages: [], passages: [], retrievalReason: 'NO_MATCH',
          researchContext: [{ childTaskId: taskId, resultHash, workflowEpoch: 1, disposition: 'ANSWER', summary: 'Booking MVP', findings: [] }],
        } };
      const request = { ...body, inputHash: serviceBodyHash(body.input) };
      const first = await service.submitCapability('ai-service', request, ['ai:companion:use']);
      expect(first.status).toBe('SETTLED');
      expect(await service.submitCapability('ai-service', request, ['ai:companion:use'])).toEqual(first);
      expect(wire.countTokens).toHaveBeenCalledTimes(1);
      expect(wire.generate).toHaveBeenCalledTimes(1);
      expect(requests[0]?.routingSnapshot).toMatchObject({ researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) });
    } finally { vi.unstubAllEnvs(); }
  });

  describe('LangGraph research dispatch budget and reservations', () => {
    it('fails closed when the persisted active inference epoch is missing', async () => {
      const harness = researchMarkerHarness({ omitActiveInferenceEpoch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('binds the provider request to the persisted research step input hash', async () => {
      const harness = researchMarkerHarness({ inputHashMismatch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('binds the provider request to the persisted research cursor and step ordinal', async () => {
      const cursorHarness = researchMarkerHarness({ journalCursorMismatch: true });
      const ordinalHarness = researchMarkerHarness({ journalOrdinalMismatch: true });

      await expect(cursorHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(ordinalHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(cursorHarness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(ordinalHarness.currentAttempt.dispatchState).toBe('RESERVED');
    });

    it('requires persisted cursor, step ordinal, and task epoch instead of journal schema defaults', async () => {
      const cursorHarness = researchMarkerHarness({ omitJournalCursor: true });
      const ordinalHarness = researchMarkerHarness({ omitJournalOrdinal: true });
      const taskEpochHarness = researchMarkerHarness({ omitJournalWorkflowEpoch: true });

      await expect(cursorHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(ordinalHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(taskEpochHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    });

    it('binds the provider request deadline to the persisted research step intent', async () => {
      const harness = researchMarkerHarness({ intentDeadlineMismatch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
    });

    it('binds the provider request to the task source policy version', async () => {
      const harness = researchMarkerHarness({ sourcePolicyMismatch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
    });

    it('accepts DeepSeek as the Research primary while keeping the persisted primary intent', async () => {
      const harness = researchMarkerHarness({ provider: 'deepseek' });

      await expect(harness.markDispatched()).resolves.toBeUndefined();
      expect(harness.requestRow.provider).toBe('deepseek');
      expect(harness.currentAttempt.dispatchState).toBe('DISPATCHING');
    });

    it('keeps the full SYNTH allocation available when DECIDE is at its output limit', async () => {
      const harness = researchMarkerHarness({ phase: 'DECIDE', maxOutputTokens: RESEARCH_GRAPH_BOUNDS.decideOutputTokens,
        priorSteps: [{ phase: 'PLAN', stepOrdinal: 0, inputTokens: 1_000, outputTokens: RESEARCH_GRAPH_BOUNDS.planOutputTokens }] });

      await expect(harness.markDispatched()).resolves.toBeUndefined();
      expect(harness.currentAttempt.dispatchState).toBe('DISPATCHING');
    });

    it('rejects a DECIDE reservation that would consume the protected SYNTH output allocation', async () => {
      const harness = researchMarkerHarness({ phase: 'DECIDE', maxOutputTokens: RESEARCH_GRAPH_BOUNDS.decideOutputTokens + 1,
        priorSteps: [{ phase: 'PLAN', stepOrdinal: 0, inputTokens: 1_000, outputTokens: RESEARCH_GRAPH_BOUNDS.planOutputTokens }] });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('enforces the task-wide input-token cap across settled usage and a new reservation', async () => {
      const harness = researchMarkerHarness({ phase: 'SYNTH', currentAttemptPhase: 'GENERATE', currentReservedInputTokens: 17_000,
        priorSteps: [{ phase: 'PLAN', stepOrdinal: 0, inputTokens: 8_000, outputTokens: 1_000 }] });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('uses adaptive Backup suffix budget (PLAN=2800, DECIDE=2500) and caps BACKUP SYNTH maxOutputTokens <= 3000', async () => {
      const taskId = randomUUID();
      const ownerId = 'research-owner-1';
      const ownerHash = createHash('sha256').update(ownerId).digest('hex');
      const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${ownerHash}`;
      const effectiveDeadlineAt = new Date(Date.now() + 60_000).toISOString();
      const sourceReqId = randomUUID();
      const backupPlanReqId = randomUUID();
      const backupPlanInputHash = 'a'.repeat(64);
      const stepIntents: Record<string, any> = {
        'PLAN:1:1:0:PRIMARY': {
          requestId: sourceReqId, phase: 'PLAN', providerKind: 'PRIMARY', taskWorkflowEpoch: 1,
          inferenceWorkflowEpoch: 1, stepOrdinal: 0, resourceRevision: 2, asOf: effectiveDeadlineAt,
          effectiveDeadlineAt, inputHash: 'b'.repeat(64), sourcePolicyVersion: 'publisher-index-v1',
        },
        'PLAN:1:2:0:BACKUP': {
          requestId: backupPlanReqId, phase: 'PLAN', providerKind: 'BACKUP', taskWorkflowEpoch: 1,
          inferenceWorkflowEpoch: 2, stepOrdinal: 0, resourceRevision: 2, asOf: effectiveDeadlineAt,
          effectiveDeadlineAt, inputHash: backupPlanInputHash, sourcePolicyVersion: 'publisher-index-v1',
        },
      };
      const primaryReqRow = { id: randomUUID(), callerService: 'ai-service', requestId: sourceReqId, capability: 'research-text',
        provider: 'gemini', ownerResourceRef, inputHash: 'b'.repeat(64), deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1, status: 'UNKNOWN' };
      const backupRequest = {
        requestId: backupPlanReqId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId: backupPlanReqId }, inputHash: backupPlanInputHash,
        inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent: { accepted: true, termsVersion: 'or-v1', profileVersion: 'or-p1' },
        input: { goal: 'research' }, options: { maxOutputTokens: 1_000 }, deadlineAt: effectiveDeadlineAt,
      };
      const backupReqRow = {
        id: randomUUID(), callerService: 'ai-service', requestId: backupPlanReqId, capability: 'research-text',
        provider: 'openrouter', ownerResourceRef,
        inputHash: serviceBodyHash({ purpose: backupRequest.purpose, resource: backupRequest.resource, provenance: backupRequest.provenance,
          inputHash: backupRequest.inputHash, inputSchema: backupRequest.inputSchema, dataPolicy: backupRequest.dataPolicy,
          consent: backupRequest.consent, input: backupRequest.input, options: backupRequest.options }),
        deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1, status: 'ADMITTED',
      };
      const currentAttempt = {
        id: randomUUID(), attemptId: randomUUID(), requestRowId: backupReqRow.id, phase: 'GENERATE', dispatchState: 'RESERVED',
        reservedInputTokens: 200, observedInputTokens: null, reservedOutputTokens: 1_000, observedOutputTokens: null, request: backupReqRow,
      };
      const attempts = [
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: primaryReqRow.id, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          reservedInputTokens: null, observedInputTokens: 150, reservedOutputTokens: null, observedOutputTokens: 0, request: primaryReqRow },
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: primaryReqRow.id, phase: 'GENERATE', dispatchState: 'UNKNOWN',
          reservedInputTokens: 150, observedInputTokens: null, reservedOutputTokens: 1_200, observedOutputTokens: null, request: primaryReqRow },
        currentAttempt,
      ];
      const task = {
        id: taskId, ownerId, status: 'PLANNING', writerGeneration: 1, workflowEpoch: 1, leaseToken: 4,
        acceptedAt: new Date(Date.now() - 1_000),
        leaseUntil: new Date(Date.now() + 30_000), deadlineAt: new Date(Date.now() + 120_000),
        sourcePolicyVersion: 'publisher-index-v1',
        usageJournal: {
          version: 1, engine: 'LANGGRAPH_V1', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
          boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion, cursor: 'PLAN',
          logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 2, stepIntents,
        },
      };
      const prismaMock: any = {
        $transaction: vi.fn(async (op: (tx: any) => unknown) => op(prismaMock)),
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: { findUnique: vi.fn(async () => task) },
        aiProviderRequest: {
          findUnique: vi.fn(async ({ where }: any) => where.id === backupReqRow.id ? backupReqRow : null),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        aiProviderAttempt: {
          findMany: vi.fn(async () => attempts),
          updateMany: vi.fn(async () => { currentAttempt.dispatchState = 'DISPATCHING'; return { count: 1 }; }),
        },
      };
      const svc = new AiCapabilityService(prismaMock, undefined, undefined, undefined, () => Date.now());
      await expect((svc as any).markDispatched(backupReqRow, currentAttempt, 1,
        { taskId, workflowEpoch: 1, leaseToken: 4, inferenceWorkflowEpoch: 2 }, backupRequest, 1_000)).resolves.toBeUndefined();
      expect(currentAttempt.dispatchState).toBe('DISPATCHING');

      // BACKUP SYNTH must reject preparedMaxOutputTokens > 3_000 (OpenRouter profile ceiling)
      const synthReqId = randomUUID();
      const synthReq = { ...backupRequest, requestId: synthReqId, inputSchema: 'research.synthesize.v1', options: { maxOutputTokens: 3_001 } };
      const synthRow = {
        ...backupReqRow, id: randomUUID(), requestId: synthReqId,
        inputHash: serviceBodyHash({ purpose: synthReq.purpose, resource: synthReq.resource, provenance: synthReq.provenance,
          inputHash: synthReq.inputHash, inputSchema: synthReq.inputSchema, dataPolicy: synthReq.dataPolicy,
          consent: synthReq.consent, input: synthReq.input, options: synthReq.options }),
      };
      const synthAttempt = {
        ...currentAttempt, id: randomUUID(), requestRowId: synthRow.id, dispatchState: 'RESERVED', reservedOutputTokens: 3_001, request: synthRow,
      };
      stepIntents['SYNTH:1:2:2:BACKUP'] = {
        requestId: synthReqId, phase: 'SYNTH', providerKind: 'BACKUP', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 2,
        stepOrdinal: 2, resourceRevision: 2, asOf: effectiveDeadlineAt, effectiveDeadlineAt, inputHash: backupPlanInputHash,
        sourcePolicyVersion: 'publisher-index-v1',
      };
      task.usageJournal.cursor = 'SYNTHESIZE';
      task.usageJournal.logicalStepOrdinal = 2;
      attempts.push(synthAttempt);
      prismaMock.aiProviderRequest.findUnique.mockResolvedValueOnce(synthRow);
      await expect((svc as any).markDispatched(synthRow, synthAttempt, 1,
        { taskId, workflowEpoch: 1, leaseToken: 4, inferenceWorkflowEpoch: 2 }, synthReq, 3_001)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    });
  });

  it('returns a scope-checked Groq consent snapshot with no credentials', async () => {
    const { service, profiles } = setup();
    const groq = groqFixtureProfile();
    profiles.getCapabilityCandidates.mockReturnValue([
      { ...profile('project-test'), provider: 'gemini', capability: 'operator-decision', enabled: true, configured: true },
      groq,
    ] as never);
    await expect(service.getBackupConsentProfile('operator-decision', ['ai:operator:use'])).resolves.toEqual({
      provider: 'groq', model: groq.model, profileVersion: groq.profileVersion,
      termsVersion: groq.termsVersion, disclosure: groq.disclosure,
    });
    await expect(service.getBackupConsentProfile('operator-decision', ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('selects DeepSeek as the current backup when Groq is the configured Research primary', async () => {
    const { service, profiles } = setup();
    const groq = { ...groqFixtureProfile(), capability: 'research-text' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      profileVersion: 'deepseek-research-v1@' + 'd'.repeat(32), termsVersion: 'deepseek-authorized-processing-v1',
      disclosure: 'DeepSeek disclosure.', eligibilityState: 'ENABLED' };
    profiles.getCapabilityCandidates.mockReturnValue([groq, deepseek] as never);

    await expect(service.getBackupConsentProfile('research-text', ['ai:research:use']))
      .resolves.toMatchObject({ provider: 'deepseek', model: 'deepseek-v4-flash', termsVersion: deepseek.termsVersion });
  });

  it('rejects a retired backup consent before dispatch when the Groq lane is unconfigured', async () => {
    const { service, prisma, transport } = setup();
    const taskId = randomUUID();
    const body = { ...request(), purpose: 'operator-decision' as const,
      resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, taskId, actorId: 'operator-owner-1' },
      inputSchema: 'operator.decision.v1',
      backupConsent: { accepted: true as const, profileVersion: 'historic-backup-v1', termsVersion: 'historic-terms-v1' },
    };
    await expect(service.submitBackupCapability('ai-service', body, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('gives the settled provider-result write a 15-second transaction window', async () => {
    const tx = { aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      aiProviderRequest: { updateMany: vi.fn(async () => ({ count: 1 })) } };
    const transaction = vi.fn(async (work: (value: unknown) => unknown) => work(tx));
    const service = new AiCapabilityService({ $transaction: transaction } as never, {} as never, {} as never, {} as never);

    await (service as any).writeRequestResult('request-row', 1, 'SETTLED', {
      payload: { functionCall: { name: 'answer_learning', args: {} } }, usage: { inputTokens: 2, outputTokens: 1 },
    }, new Date(Date.now() + 60_000));

    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 15_000 });
    expect(tx.aiProviderRequest.updateMany).toHaveBeenCalledOnce();
  });

  it('denies new Agent inference during a CREATE-only grant before journaling or calling the provider', async () => {
    const { service, requests } = setup();
    vi.stubEnv('NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON', '{}');
    try {
      await expect(service.assertCapabilityAvailable('operator-decision', ['ai:operator:use']))
        .rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(service.submitCapability('ai-service', request(randomUUID()), ['ai:operator:use']))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(requests).toHaveLength(0);
    } finally { vi.unstubAllEnvs(); }
  });

  it('keeps all dialogue decisions on the first dispatched project/model/key without changing normal pool rotation', async () => {
    const taskId = randomUUID(); const original = randomUUID();
    const manifest: any = { version: 1, runId: randomUUID(), mode: 'LIVE', scope: 'OPERATOR_ONLY', actorId: 'learner-1',
      operatorDialogue: { replies: [] }, requestIds: { operator: original, conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] },
      limits: { maxPhysicalCalls: 12, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 } };
    const runtime: any = { mode: 'LIVE', manifest, budget: new QualificationCallBudget(manifest.limits) };
    const { service, profiles, quota, prisma, requests } = setup({}, runtime.budget, runtime);
    profiles.getCapabilityCandidates.mockReturnValue([profile('project-a'), profile('project-b')] as any);
    let cursor = 0; quota.selectProjectIndex.mockImplementation(async () => cursor++ % 2);
    for (let decision = 1; decision <= 2; decision++) {
      const id = deriveOperatorCapabilityRequestId(taskId, decision);
      prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: 'learner-1', requestId: original, taskRevision: 1,
        decisionCount: decision - 1, checkpoint: null });
      prisma.learningOperatorUsageAttempt.count.mockResolvedValue(decision - 1);
      const body = { ...request(id), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM', requestId: id, taskId, actorId: 'learner-1' } };
      await service.submitCapability('ai-service', body, ['ai:operator:use']);
    }
    expect(requests.map(row => row.projectId)).toEqual(['project-a', 'project-a']);
    expect(quota.selectProjectIndex).toHaveBeenCalledOnce();
    profiles.getCapabilityCandidates.mockReturnValue([{ ...profile('project-a'), apiKey: 'changed-fixture-key' }, profile('project-b')] as any);
    const nextId = deriveOperatorCapabilityRequestId(taskId, 3);
    prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: 'learner-1', requestId: original, taskRevision: 1, decisionCount: 2, checkpoint: null });
    prisma.learningOperatorUsageAttempt.count.mockResolvedValue(2);
    await expect(service.submitCapability('ai-service', { ...request(nextId), purpose: 'operator-decision',
      resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 }, provenance: { source: 'SYSTEM', requestId: nextId, taskId, actorId: 'learner-1' } },
      ['ai:operator:use'])).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(requests).toHaveLength(2);
  });
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'true');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('keeps Course-owned metadata eligible during the Groq operational cutover', async () => {
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'false');
    const session = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      definition: { operational: true }, allows: () => false,
    } as any);
    const { service, profiles, wire } = setup();
    (service as any).groqAdapter = new GroqProviderAdapter(new AiProviderRegistry());
    const candidate = { ...groqFixtureProfile(), capability: 'creator-metadata' };
    profiles.getCapabilityCandidates.mockReturnValue([candidate]);
    const metadataInput = { ...input, schema: { ...input.schema, additionalProperties: false } };
    const body = { ...request(), input: metadataInput, inputHash: serviceBodyHash(metadataInput),
      consent: { accepted: true as const, profileVersion: candidate.profileVersion, termsVersion: candidate.termsVersion } };
    try {
      const prepared = await service.prepareCapability('course-service', body, ['ai:metadata:generate']);
      expect(prepared, JSON.stringify(prepared)).toMatchObject({ status: 'PREPARED', model: candidate.model, dispatchCertainty: 'NOT_SENT' });
      expect(wire.generate).not.toHaveBeenCalled();
    } finally { session.mockRestore(); }
  });

  it('prepares a capability without persisting a request, attempt, or usage reservation', async () => {
    const { service, prisma, transport, usage } = setup();
    const body = request();

    await expect(service.prepareCapability('course-service', body, ['ai:metadata:generate'])).resolves.toMatchObject({
      status: 'PREPARED', dispatchCertainty: 'NOT_SENT', requestId: body.requestId, purpose: body.purpose,
      resource: body.resource, profileVersion: body.consent.profileVersion, model: 'gemini-3.5-flash-lite',
      requestBytes: { countTokens: 2, generation: 2 },
    });

    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderDailyUsage.upsert).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
    expect(usage).toHaveLength(0);
  });

  it('holds Groq dispatch after malformed cost metadata without treating price as eligibility', async () => {
    const { service, prisma } = setup();
    const profile = groqFixtureProfile();
    const pool = (service as any).groqAccountPool(profile);
    prisma.aiProviderAttempt.findFirst.mockResolvedValueOnce({ id: 'durable-anomaly' });
    await expect((service as any).assertGroqQuota(prisma, profile, pool, 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.aiProviderAttempt.findFirst).toHaveBeenCalledWith({ where: expect.objectContaining({
      quotaPool: pool, request: { provider: 'groq' },
      phase: 'GENERATE', OR: expect.arrayContaining([{ outcome: 'GROQ_COST_MALFORMED_UNRECONCILED' }]),
    }), select: { id: true } });
    await expect((service as any).assertGroqQuota(prisma, profile, pool, 100)).resolves.toBeUndefined();
  });

  it.each([
    { cost: 'REPORTED', amount: 25n, observed: 25n },
    { cost: 'MISSING', amount: 0n, observed: null },
    { cost: 'MALFORMED', amount: 0n, observed: null },
  ])('persists DeepSeek settlement with $cost cost provenance', async ({ cost, amount, observed }) => {
    const { service, attempts, requests } = setup();
    const requestId = randomUUID();
    const row = { id: randomUUID(), callerService: 'ai-service', requestId, status: 'SETTLED', provider: 'deepseek' };
    requests.push(row);
    const attempt = { id: randomUUID(), attemptId: randomUUID(), requestRowId: row.id, phase: 'GENERATE',
      dispatchState: 'DISPATCHING', reservedUsdMicros: 0n };
    attempts.push(attempt);

    await (service as any).settleBudget(row, attempt, 1, { scopes: [] }, amount, {
      usage: { inputTokens: 10, outputTokens: 5 }, reportedCostStatus: cost, tokenDetails: { cachedTokens: 3, reasoningTokens: 2 },
    }, 'b'.repeat(64));

    expect(attempt).toMatchObject({ dispatchState: 'SETTLED', observedUsdMicros: observed,
      observedInputTokens: 10, observedOutputTokens: 5, outcome: `SETTLED|DEEPSEEK|COST=${cost}|CACHED=3|REASONING=2` });
    await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({
      costBasis: cost === 'REPORTED' ? 'REPORTED' : 'MISSING', cachedTokens: 3, reasoningTokens: 2,
    });
  });

  it.each([false, true])('waits for Groq read capacity only when it fits the request deadline (too late: %s)', async tooLate => {
    const { service, attempts } = setup();
    const capacity = vi.spyOn(service as any, 'inspectGroqCapacity')
      .mockResolvedValueOnce({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'TPM', retryAtMs: Date.now() + (tooLate ? 60_000 : 10) })
      .mockResolvedValue({ ok: true });
    const fetched = vi.fn();
    (service as any).groqTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    (service as any).groqAdapter = { extract: () => ({ result: { text: 'SQL' }, usage: { inputTokens: 10, outputTokens: 5 } }) };
    const body = { ...request(), purpose: 'companion-text', inputSchema: 'companion.read.v1' } as AiCapabilityRequest;
    const result = await dispatchGroqFixture(service, body, groqFixtureProfile());
    expect(result.status).toBe(tooLate ? 'FAILED' : 'SETTLED');
    expect(fetched).toHaveBeenCalledTimes(tooLate ? 0 : 1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].dispatchState).toBe(tooLate ? 'NOT_SENT' : 'SETTLED');
    if (!tooLate) expect(capacity.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('waits for Groq TPM capacity on operator-decision requests when within deadline', async () => {
    const { service, attempts } = setup();
    const capacity = vi.spyOn(service as any, 'inspectGroqCapacity')
      .mockResolvedValueOnce({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'TPM', retryAtMs: Date.now() + 10 })
      .mockResolvedValue({ ok: true });
    const fetched = vi.fn();
    (service as any).groqTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    (service as any).groqAdapter = { extract: () => ({ result: { decision: { kind: 'ask', question: 'Bạn muốn học phần nào?' } }, usage: { inputTokens: 10, outputTokens: 5 } }) };
    const body = { ...request(), purpose: 'operator-decision', inputSchema: 'operator.decision.v1' } as AiCapabilityRequest;
    const result = await dispatchGroqFixture(service, body, { ...groqFixtureProfile(), capability: 'operator-decision' });
    expect(result.status).toBe('SETTLED');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].dispatchState).toBe('SETTLED');
    expect(capacity.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('cancels a Groq read capacity wait before any physical dispatch', async () => {
    const { service, attempts } = setup();
    vi.spyOn(service as any, 'inspectGroqCapacity').mockResolvedValue({ ok: false, kind: 'WAIT_CAPACITY',
      dimension: 'TPM', retryAtMs: Date.now() + 10_000 });
    const fetched = vi.fn();
    (service as any).groqTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10);
    try {
      await expect(dispatchGroqFixture(service, { ...request(), purpose: 'companion-text', inputSchema: 'companion.read.v1' },
        groqFixtureProfile(), controller.signal)).resolves.toMatchObject({ status: 'FAILED' });
      expect(fetched).not.toHaveBeenCalled();
      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({ dispatchState: 'NOT_SENT' });
    } finally { clearTimeout(timer); }
  });

  it('journals known DeepSeek usage beyond its qualification reservation and stops further dispatch', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 2, maxOperatorCalls: 2, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxDecisionInputTokens: 16, maxDecisionOutputTokens: 128, maxUsdMicros: 1_000 });
    const runtime = { mode: 'LIVE', budget, manifest: { qualificationProvider: 'DEEPSEEK' } } as AiQualificationRuntimeConfig;
    const { service, attempts } = setup({}, budget, runtime);
    const base = groqFixtureProfile();
    const deepseek: ProviderProfile = { ...base, provider: 'deepseek', eligibilityState: 'ENABLED', limits: null,
      pricing: { ...base.pricing, inputMicrosPerMillion: 1_000_000n, outputMicrosPerMillion: 1_000_000n } };
    (service as any).groqAdapter = { extract: () => { throw new GroqProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT',
      { inputTokens: 17, outputTokens: 5 }, 'gen-overrun', 200n, undefined, 'REPORTED'); } };
    (service as any).groqTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    const body = { ...request(), purpose: 'operator-decision' } as AiCapabilityRequest;
    await expect(dispatchGroqFixture(service, body, deepseek)).resolves.toMatchObject({ status: 'FAILED', reason: 'POLICY_DENIED' });
    expect(budget.snapshot()).toMatchObject({ calls: 1, usdMicros: 200, freeProviderCostAnomaly: true,
      providerPhaseCalls: { groqGenerateCalls: 0, deepseekGenerateCalls: 1 } });
    expect(() => budget.reserve({ ...body, requestId: randomUUID() }, 'GENERATE', undefined, Date.now(), 'deepseek'))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(attempts[0]).toMatchObject({ dispatchState: 'SETTLED', observedUsdMicros: 200n,
      outcome: expect.stringContaining('|LIMIT_EXCEEDED') });
  });

  it.each([
    { scenario: 'reported positive cost', actual: 25n, costStatus: 'REPORTED' as const, expected: 'SETTLED', anomaly: false,
      outcome: 'SETTLED' },
    { scenario: 'malformed cost metadata', actual: 0n, costStatus: 'MALFORMED' as const, expected: 'FAILED', anomaly: true,
      outcome: 'GROQ_COST_MALFORMED_UNRECONCILED' },
    { scenario: 'HTTP200 error envelope with usage and cost', actual: 25n, costStatus: 'REPORTED' as const, expected: 'FAILED', anomaly: false,
      outcome: 'SETTLED', errorEnvelope: true },
    { scenario: 'invalid semantic output with malformed cost', actual: 0n, costStatus: 'MALFORMED' as const, expected: 'FAILED', anomaly: true,
      outcome: 'GROQ_COST_MALFORMED_UNRECONCILED', semanticFailure: true },
    { scenario: 'invalid semantic output with missing free cost', actual: 0n, costStatus: 'MISSING' as const, expected: 'FAILED', anomaly: false,
      outcome: 'SETTLED', semanticFailure: true },
    { scenario: 'omitted cost metadata', actual: 0n, costStatus: 'MISSING' as const, expected: 'SETTLED', anomaly: false,
      outcome: 'SETTLED' },
    { scenario: 'cost settlement database failure', actual: 25n, costStatus: 'REPORTED' as const, expected: 'UNKNOWN', anomaly: false,
      outcome: 'GENERATE_GROQ_UNKNOWN_HTTP_NONE|ORIGIN=UNKNOWN|CERTAINTY=UNKNOWN', failedSettlement: true },
  ])('settles $scenario without claiming provider billing reconciliation', async ({ actual, costStatus, errorEnvelope, semanticFailure, expected, anomaly, outcome, failedSettlement }) => {
    const qualificationBudget = new QualificationCallBudget({ maxPhysicalCalls: 48, maxOperatorCalls: 6, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxGenerateCalls: 42, maxCountTokensCalls: 6, maxGroqGenerateCalls: 36 });
    const { service, profiles, transport, prisma, attempts, usage } = setup({}, qualificationBudget);
    const profile = groqFixtureProfile();
    prisma.aiProviderAttempt.findFirst = vi.fn(async () => attempts.find(item =>
      item.dispatchState === 'UNKNOWN' || item.outcome === 'GROQ_COST_MALFORMED_UNRECONCILED'
      || item.outcome?.includes('|COST=MALFORMED') || item.outcome?.includes('|COST_ANOMALY=UNRECONCILED')) ?? null) as any;
    if (failedSettlement) vi.spyOn(service as any, 'settleBudget').mockRejectedValueOnce(new Error('settlement unavailable'));
    (service as any).groqAdapter = {
      prepare: vi.fn(() => ({ kind: 'OPERATOR', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 16 })),
      extract: vi.fn(() => {
        if (errorEnvelope || semanticFailure) throw new GroqProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT',
          { inputTokens: 10, outputTokens: 5 }, 'gen-1', actual > 0n ? actual : undefined, undefined, costStatus);
        return { result: { decision: { kind: 'reply', text: 'Done' } }, usage: { inputTokens: 10, outputTokens: 5 },
          responseHash: 'b'.repeat(64), providerRequestId: 'gen-1', ...(costStatus === 'REPORTED' ? { actualUsdMicros: actual } : {}),
          reportedCostStatus: costStatus };
      }),
    };
    const generate = vi.fn(async (_profile: unknown, _body: string, _deadline: number, _signal: unknown, beforeFetch?: () => Promise<void>) => {
      await beforeFetch?.();
      return { body: errorEnvelope ? { id: 'gen-1', error: { message: 'private detail' } } : { id: 'gen-1' }, responseHash: 'b'.repeat(64) };
    });
    (service as any).groqTransport = { generate };
    const requestId = randomUUID(); const taskId = randomUUID();
    const input = { reviewedGoal: 'Explain SELECT 1', checkpoint: { observations: [] },
      toolSchemas: [{ name: 'reply_to_user' }, { name: 'ask_user' }, { name: 'stop_operator' }], sourceRefs: [], policyVersion: 'or-policy-v1' };
    const body = { ...request(requestId), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM', requestId, taskId, actorId: 'operator-owner-1' }, inputHash: serviceBodyHash(input),
      inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL', input,
      consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
      backupConsent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion } } as any;

    const result = await dispatchGroqFixture(service, body, profile);

    expect(result.status).toBe(expected);
    if ((errorEnvelope || semanticFailure) && expected === 'FAILED' && costStatus !== 'REPORTED' && costStatus !== 'MALFORMED') {
      expect(result.reason).toBe('PROVIDER_RESPONSE_INVALID');
    }
    if (expected === 'FAILED' && (errorEnvelope || semanticFailure)) {
      expect(attempts[0]?.dispatchState).toBe('SETTLED');
      expect(result.usage).toMatchObject({ inputTokens: 10, outputTokens: 5 });
      await expect(service.getCapabilityRequest('ai-service', 'operator-decision', requestId, ['ai:operator:use']))
        .resolves.toMatchObject({ status: 'FAILED', usage: { inputTokens: 10, outputTokens: 5 } });
    }
    expect(usage.some(row => row.actualUsdMicros === (failedSettlement ? 0n : actual) && row.reservedUsdMicros === 0n)).toBe(true);
    expect(qualificationBudget.snapshot().freeProviderCostAnomaly).toBe(anomaly);
    expect(attempts[0]?.outcome).toContain(outcome);
    if (failedSettlement) {
      const nextWorker = new AiCapabilityService(prisma as never, {} as never, {} as never, {} as never);
      await expect((nextWorker as any).assertGroqQuota(prisma, profile, (service as any).groqAccountPool(profile), 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(attempts[0]?.dispatchState).toBe('UNKNOWN');
    }
    if (anomaly) expect(() => qualificationBudget.reserve({ ...body, requestId: randomUUID() }, 'GENERATE', undefined, Date.now(), 'groq'))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledOnce();
    expect(attempts.map(({ phase }) => phase)).toEqual(['GENERATE']);
    expect(prisma.aiProviderRequest.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      provider: 'groq', model: 'openai/gpt-oss-120b', projectId: 'approved-alias',
    }) }));
  });

  it.each([
    { scenario: 'HTTP 429 rate limit', error: () => new GroqProviderError('GENERATE', 'RATE_LIMIT_EXCEEDED', 429, 'SENT'),
      expectedReason: 'QUOTA_EXCEEDED', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'RATE_LIMIT_EXCEEDED', expectedStatus: 429 },
    { scenario: 'HTTP 404 endpoint unavailable', error: () => new GroqProviderError('GENERATE', 'UNKNOWN', 404, 'SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'UNKNOWN', expectedStatus: 404 },
    { scenario: 'HTTP 408 request timeout', error: () => new GroqProviderError('GENERATE', 'UNKNOWN', 408, 'SENT'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'UNKNOWN', expectedStatus: 408 },
    { scenario: 'HTTP 499 client closed', error: () => new GroqProviderError('GENERATE', 'UNKNOWN', 499, 'SENT'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'UNKNOWN', expectedStatus: 499 },
    { scenario: 'HTTP 503 transient error', error: () => new GroqProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 503, 'SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'TRANSIENT_SERVER_ERROR', expectedStatus: 503 },
    { scenario: 'HTTP 504 gateway timeout', error: () => new GroqProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 504, 'SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'TRANSIENT_SERVER_ERROR', expectedStatus: 504 },
    { scenario: 'mid-stream timeout after HTTP 200 headers', error: () => new GroqProviderError('GENERATE', 'LOCAL_DEADLINE_EXCEEDED', 200, 'UNKNOWN'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'LOCAL_DEADLINE_EXCEEDED', expectedStatus: 200 },
    { scenario: 'mid-stream abort after HTTP 200 headers', error: () => new GroqProviderError('GENERATE', 'CALLER_ABORTED', 200, 'UNKNOWN'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'CALLER_ABORTED', expectedStatus: 200 },
    { scenario: 'HTTP 200 MISSING_USAGE', error: () => new GroqProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT', undefined,
      'gen-missing-usage', undefined, undefined, 'MISSING', 'MISSING_USAGE'), expectedReason: 'PROVIDER_RESPONSE_INVALID',
      expected: 'UNKNOWN' as const, costAnomaly: false, providerRequestId: 'gen-missing-usage', responseHash: 'c'.repeat(64),
      expectedCategory: 'MALFORMED_RESPONSE' },
    { scenario: 'HTTP 200 missing usage with positive cost', error: () => new GroqProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined,
      'SENT', undefined, 'gen-positive-cost', 25n, 'VALIDATION', 'REPORTED'), expectedReason: 'PROVIDER_RESPONSE_INVALID', expected: 'UNKNOWN' as const,
      costAnomaly: false, observedUsdMicros: 25n, providerRequestId: 'gen-positive-cost', responseHash: 'c'.repeat(64),
      expectedCategory: 'MALFORMED_RESPONSE' },
    { scenario: 'HTTP 200 missing usage with malformed cost', error: () => new GroqProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined,
      'SENT', undefined, 'gen-malformed-cost', undefined, 'VALIDATION', 'MALFORMED', 'COST_MALFORMED'), expectedReason: 'POLICY_DENIED',
      expected: 'UNKNOWN' as const, costAnomaly: true, providerRequestId: 'gen-malformed-cost', responseHash: 'c'.repeat(64),
      expectedCategory: 'MALFORMED_RESPONSE' },
    { scenario: 'local pre-dispatch error P2028', error: () => Object.assign(new Error('private database details'), {code:'P2028',providerStatus:undefined}),
      expectedReason:'UNAVAILABLE',expected:'FAILED' as const,costAnomaly:false,starts:false,expectedLocalCode:'P2028' },
    { scenario: 'local pre-dispatch error untrusted code', error: () => Object.assign(new Error('private database details'), {code:'private-code-value',providerStatus:undefined}),
      expectedReason:'UNAVAILABLE',expected:'FAILED' as const,costAnomaly:false,starts:false,expectedLocalCode:'UNCLASSIFIED' },
    { scenario: 'pre-dispatch NOT_SENT', error: () => new GroqProviderError('GENERATE', 'TRANSPORT_FAILURE', undefined, 'NOT_SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'FAILED' as const, costAnomaly: false, starts: false },
  ])('preserves Groq $scenario usage certainty and reservation', async ({ error, expectedReason, expected, costAnomaly, observedUsdMicros,
    providerRequestId, responseHash, expectedCategory, expectedStatus, starts = true, expectedLocalCode }) => {
    const expiresAtMs = Date.now() + 60_000;
    const budgetLimits = { maxPhysicalCalls: 48, maxOperatorCalls: 6, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxGenerateCalls: 42, maxCountTokensCalls: 6, maxGroqGenerateCalls: 36,
      maxInputTokens: 16, maxOutputTokens: 128, expiresAtMs };
    const qualificationBudget = new QualificationCallBudget(budgetLimits);
    const { service, profiles, prisma, attempts, usage } = setup({}, qualificationBudget);
    const profile = groqFixtureProfile();
    prisma.aiProviderAttempt.findFirst = vi.fn(async () => attempts.find(item =>
      item.observedUsdMicros > 0n || item.outcome === 'GROQ_COST_MALFORMED_UNRECONCILED'
      || item.outcome?.includes('|COST=MALFORMED') || item.outcome?.includes('|COST_ANOMALY=UNRECONCILED')) ?? null) as any;
    (service as any).groqAdapter = {
      prepare: vi.fn(() => ({ kind: 'OPERATOR', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 16 })),
      extract: vi.fn(() => { throw error(); }),
    };
    const generate = vi.fn(async (_profile: unknown, _body: string, _deadline: number, _signal: unknown, beforeFetch?: () => Promise<void>) => {
      if (starts) await beforeFetch?.();
      const err = error();
      if (err.providerStatus || !starts) throw err;
      return { body: { id: 'gen-missing-usage' }, responseHash: 'c'.repeat(64) };
    });
    (service as any).groqTransport = {
      generate,
    };
    const requestId = randomUUID(); const taskId = randomUUID();
    const input = { reviewedGoal: 'Explain SELECT 1', checkpoint: { observations: [] }, toolSchemas: [{ name: 'reply_to_user' }], sourceRefs: [], policyVersion: 'or-policy-v1' };
    const body = { ...request(requestId), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM', requestId, taskId, actorId: 'operator-owner-1' }, inputHash: serviceBodyHash(input),
      inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL', input,
      consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
      backupConsent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion } } as any;

    const result = await dispatchGroqFixture(service, body, profile);

    expect(result.status).toBe(expected);
    expect(result.reason).toBe(expectedReason);
    if(expectedLocalCode){
      expect(attempts[0]?.outcome).toBe(`GROQ_LOCAL_FAILURE|LOCAL_CODE=${expectedLocalCode}`);
      expect(JSON.stringify({result,attempts},(_key,value)=>typeof value==='bigint'?value.toString():value)).not.toMatch(/private database details|private-code-value/);
    }

    expect(attempts[0]?.dispatchState).toBe(expected === 'UNKNOWN' ? 'UNKNOWN' : 'NOT_SENT');
    expect(attempts[0]?.observedInputTokens).toBeNull();
    expect(attempts[0]?.observedOutputTokens).toBeNull();
    expect(attempts[0]?.observedUsdMicros ?? null).toBe(observedUsdMicros ?? null);
    expect(attempts[0]?.providerRequestId ?? null).toBe(providerRequestId ?? null);
    expect(attempts[0]?.responseHash ?? null).toBe(responseHash ?? null);
    if (observedUsdMicros !== undefined) expect(usage.every(row => row.actualUsdMicros === observedUsdMicros && row.reservedUsdMicros === 0n)).toBe(true);
    if (expected === 'UNKNOWN') {
      await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({
        providerFailure: {
          provider: 'groq',
          phase: 'GENERATE',
          category: expectedCategory,
          ...(expectedStatus !== undefined ? { providerStatus: expectedStatus } : {}),
        },
      });
    }
    if (expected === 'UNKNOWN' && observedUsdMicros !== undefined) {
      await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({ dispatchCertainty: 'SENT',
        actualUsdMicros: observedUsdMicros.toString(), reservedUsdMicros: '0' });
    }
    expect(qualificationBudget.snapshot().freeProviderCostAnomaly).toBe(costAnomaly);
    if (expected === 'UNKNOWN') {
      const snapshot = qualificationBudget.snapshot();
      expect(snapshot).toMatchObject({ calls: 1, generateCalls: 1, providerPhaseCalls: { groqGenerateCalls: 1 },
        reserved: { inputTokens: 16, outputTokens: 128 }, windowDeadlineMs: expiresAtMs });
      const carried = new QualificationCallBudget(budgetLimits, true, snapshot);
      expect(carried.snapshot()).toMatchObject({ calls: 1, generateCalls: 1, providerPhaseCalls: { groqGenerateCalls: 1 },
        reserved: { inputTokens: 16, outputTokens: 128 }, windowDeadlineMs: expiresAtMs });
      expect(() => carried.reserve({ ...body, requestId: randomUUID(), resource: { kind: 'OPERATOR_TASK', id: randomUUID(), revision: 1 } },
        'GENERATE', { inputTokens: 1, outputTokens: 1, usdMicros: 0 }, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
      if (costAnomaly) await expect((service as any).assertGroqQuota(prisma, profile, (service as any).groqAccountPool(profile), 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(service.getCapabilityRequest('ai-service', 'operator-decision', body.requestId, ['ai:operator:use'])).resolves.toMatchObject({ status: 'UNKNOWN' });
      expect(generate).toHaveBeenCalledOnce();
    } else {
      expect(qualificationBudget.snapshot()).toMatchObject({ calls: 0, generateCalls: 0, providerPhaseCalls: { groqGenerateCalls: 0 },
        reserved: { inputTokens: 0, outputTokens: 0 } });
      await expect((service as any).assertGroqQuota(prisma, profile, (service as any).groqAccountPool(profile), 100)).resolves.toBeUndefined();
    }
    expect(generate).toHaveBeenCalledOnce();
  });

  it('returns a safe NOT_SENT diagnostic for invalid capability input without persistence', async () => {
    const { service, prisma, transport } = setup();

    await expect(service.prepareCapability('course-service', {}, ['ai:metadata:generate'])).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'INVALID_INPUT',
    });

    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('does not assign fresh dispatch certainty when the request identity already exists', async () => {
    const { service, requests, transport } = setup();
    const body = request();
    const provenance = { ...body.provenance };
    delete (provenance as Record<string, unknown>).traceId;
    const payloadHash = serviceBodyHash({ purpose: body.purpose, resource: body.resource ?? null, provenance,
      inputHash: body.inputHash, inputSchema: body.inputSchema, dataPolicy: body.dataPolicy, consent: body.consent,
      input: body.input, options: body.options });
    requests.push({ id: randomUUID(), callerService: 'course-service', requestId: body.requestId, inputHash: payloadHash,
      capability: body.purpose, status: 'UNKNOWN', attempts: [] });

    await expect(service.prepareCapability('course-service', body, ['ai:metadata:generate'])).resolves.toEqual({
      status: 'REJECTED', code: 'REQUEST_EXISTS',
    });
    const changedInput = { ...(body.input as Record<string, unknown>), prompt: 'different prompt' };
    await expect(service.prepareCapability('course-service', { ...body, input: changedInput,
      inputHash: serviceBodyHash(changedInput) }, ['ai:metadata:generate'], { runId: randomUUID(), actorId: 'foreign',
      resource: { kind: 'COURSE', id: body.resource!.id }, requestId: body.requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'REJECTED', code: 'REQUEST_EXISTS',
    });
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('prepares actorless GENERAL Companion only after matching persisted turn ownership', async () => {
    const { service, prisma, transport } = setup();
    const requestId = randomUUID();
    const turnId = randomUUID();
    const conversationId = randomUUID();
    const input = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain this topic',
      messages: [], passages: [], retrievalReason: 'NO_MATCH' as const };
    const body = { ...request(requestId), purpose: 'companion-text' as const, resource: { kind: 'COMPANION_TURN' as const, id: turnId },
      provenance: { source: 'SYSTEM' as const, requestId, conversationId, turnId }, inputSchema: 'companion.generation.v1',
      input, inputHash: serviceBodyHash(input) };
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });

    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'])).resolves.toMatchObject({
      status: 'PREPARED', dispatchCertainty: 'NOT_SENT', requestId, purpose: 'companion-text', resource: body.resource,
    });

    expect(prisma.learningCompanionTurn.findUnique).toHaveBeenCalledOnce();
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('binds a derived Companion capability request to the manifest turn owner and admission identity', async () => {
    const actorId = 'learner-1';
    const conversationId = randomUUID();
    const conversationRequestId = randomUUID();
    const turnId = randomUUID();
    const turnRequestId = randomUUID();
    const capabilityRequestId = deriveCompanionCapabilityRequestId(actorId, turnId);
    const manifest = { version: 1 as const, runId: randomUUID(), actorId, mode: 'CHECK' as const,
      requestIds: { conversationCreate: conversationRequestId, companion: [turnRequestId, randomUUID()] as [string, string], operator: randomUUID() },
      resources: { conversationId },
      limits: { maxPhysicalCalls: 6, maxOperatorCalls: 1 as const, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 as const } };
    const runtime: AiQualificationRuntimeConfig = { manifest, mode: 'CHECK',
      budget: new QualificationCallBudget(manifest.limits) };
    const { service, prisma, transport } = setup({}, runtime.budget, runtime);
    const input = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain this topic',
      messages: [], passages: [], retrievalReason: 'NO_MATCH' as const };
    const body = { ...request(capabilityRequestId), purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: capabilityRequestId, conversationId, turnId },
      inputSchema: 'companion.generation.v1', input, inputHash: serviceBodyHash(input) };
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: actorId, requestId: turnRequestId, revision: 1, conversationId,
      conversation: { ownerId: actorId, requestId: conversationRequestId } });

    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toMatchObject({
      status: 'PREPARED', requestId: capabilityRequestId,
    });
    runtime.manifest.resources = { conversationId, turnIds: [randomUUID(), randomUUID()] };
    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    runtime.manifest.resources = { conversationId };
    runtime.manifest.scope = 'OPERATOR_ONLY';
    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    delete runtime.manifest.scope;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: actorId, requestId: turnRequestId, revision: 2, conversationId,
      conversation: { ownerId: actorId, requestId: conversationRequestId } });
    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    await expect(service.submitCapability('ai-service', body, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('rejects stale Operator revision before qualification preparation writes', async () => {
    const actorId = 'learner-1';
    const taskId = randomUUID();
    const admissionRequestId = randomUUID();
    const requestId = deriveOperatorCapabilityRequestId(taskId, 1);
    const manifest = { version: 1 as const, runId: randomUUID(), actorId, mode: 'CHECK' as const,
      requestIds: { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] as [string, string], operator: admissionRequestId },
      resources: { conversationId: randomUUID(), turnIds: [randomUUID(), randomUUID()] },
      limits: { maxPhysicalCalls: 6, maxOperatorCalls: 1 as const, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 as const } };
    const runtime: AiQualificationRuntimeConfig = { manifest, mode: 'CHECK', budget: new QualificationCallBudget(manifest.limits) };
    const { service, prisma, transport } = setup({}, runtime.budget, runtime);
    const base = request(requestId);
    const body = { ...base, purpose: 'operator-decision' as const, resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId, taskId, actorId } };
    prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: actorId, requestId: admissionRequestId, taskRevision: 2,
      decisionCount: 0, checkpoint: null });

    await expect(service.prepareCapability('ai-service', body, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: actorId, requestId: admissionRequestId, taskRevision: 1,
      decisionCount: 0, checkpoint: null });
    const actorless = { ...body, provenance: { ...body.provenance, actorId: undefined } };
    await expect(service.prepareCapability('ai-service', actorless, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    await expect(service.prepareCapability('ai-service', body, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toMatchObject({ status: 'PREPARED', requestId });
    runtime.manifest.resources = { ...manifest.resources, taskId: randomUUID() };
    await expect(service.prepareCapability('ai-service', body, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('checks transport readiness and the reserved phase before each dispatch marker', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 1,
      maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    const { service, transport, prisma } = setup({}, budget);
    const body = companionReadRequest();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId: body.provenance.conversationId,
      conversation: { ownerId: 'learner-1' } });
    const order: string[] = [];
    const readiness = vi.spyOn(transport, 'assertReady').mockImplementation((_profile, _body, phase) => { order.push(`ready:${phase}`); });
    const assertReserved = budget.assertReserved.bind(budget);
    const reserved = vi.spyOn(budget, 'assertReserved').mockImplementation((request, phase) => {
      order.push(`reserved:${phase}`); assertReserved(request, phase);
    });
    const markDispatched = (service as any).markDispatched.bind(service);
    const mark = vi.spyOn(service as any, 'markDispatched').mockImplementation(async (...args: any[]) => {
      order.push(`mark:${args[1].phase}`); await markDispatched(...args);
    });

    await service.submitCapability('ai-service', body, ['ai:companion:use']);

    expect(order).toEqual(['ready:COUNT_TOKENS', 'reserved:COUNT_TOKENS', 'mark:COUNT_TOKENS',
      'ready:GENERATE', 'reserved:GENERATE', 'mark:GENERATE']);
    expect(readiness).toHaveBeenCalledTimes(2);
    expect(reserved).toHaveBeenCalledTimes(2);
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('blocks another provider decision on a Tranche A resource before count dispatch', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 1,
      maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    const { service, transport, prisma } = setup({}, budget);
    const first = companionReadRequest();
    const turnId = first.resource!.id;
    const conversationId = first.provenance.conversationId!;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });
    const nextRead = companionReadRequest();
    const second = { ...nextRead, resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 2 },
      provenance: { ...nextRead.provenance, conversationId, turnId } };

    await expect(service.submitCapability('ai-service', first, ['ai:companion:use']))
      .resolves.toMatchObject({ status: 'SETTLED' });
    await expect(service.submitCapability('ai-service', second, ['ai:companion:use']))
      .resolves.toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });

    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(budget.physicalCalls).toBe(2);
  });

  it('releases a prewire count reservation when attempt creation fails', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 6,
      maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 3 });
    const { service, transport, prisma } = setup({}, budget);
    const failed = companionReadRequest();
    const conversationId = failed.provenance.conversationId!;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });
    prisma.aiProviderAttempt.create.mockRejectedValueOnce(new Error('synthetic attempt write failure'));

    await expect(service.submitCapability('ai-service', failed, ['ai:companion:use'])).rejects.toThrow();
    const next = companionReadRequest();
    const nextRequest = { ...next, resource: { ...next.resource!, id: failed.resource!.id },
      provenance: { ...next.provenance, conversationId, turnId: failed.resource!.id } };
    await expect(service.submitCapability('ai-service', nextRequest, ['ai:companion:use']))
      .resolves.toMatchObject({ status: 'SETTLED' });

    expect(transport.countTokens).toHaveBeenCalledOnce();
    expect(transport.generate).toHaveBeenCalledOnce();
    expect(budget.physicalCalls).toBe(2);
  });

  it('pins a routing snapshot and rejects changed routing requirements before replay or dispatch', async () => {
    const { service, profiles, requests, transport, prisma, quota } = setup();
    const body = { ...companionReadRequest(), routingRequirements: { version: 1, mode: 'SINGLE_STEP', sourceCount: 0,
      requiresSynthesis: false, unresolvedReferent: false, reasoning: 'STANDARD' } };
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId: body.provenance.conversationId,
      conversation: { ownerId: 'learner-1' } });
    profiles.getCapabilityCandidates.mockReturnValue([{ ...profile('project-a'), routingGroup: 'LIGHTWEIGHT',
      routingReason: 'SINGLE_STEP', routingPolicyVersion: AGENT_ROUTING_POLICY_VERSION, quotaBucketId: 'verified-lite',
      qualificationVersion: 'fixture-v1' }] as any);
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 9, state: 'ACTIVE',
      quotaCheckpoint: routingCheckpoint([{ projectId: 'project-a', quotaBucketId: 'verified-lite' }]) });
    const first = await service.submitCapability('ai-service', body, ['ai:companion:use']);
    expect(requests[0]?.routingSnapshot).toMatchObject({ version: 1, group: 'LIGHTWEIGHT', bucketId: 'verified-lite', bucketGeneration: 1 });
    await expect(service.submitCapability('ai-service', body, ['ai:companion:use'])).resolves.toEqual(first);
    await expect(service.submitCapability('ai-service', { ...body, routingRequirements: { ...body.routingRequirements,
      reasoning: 'COMPLEX' } }, ['ai:companion:use'])).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(quota.selectProjectIndex).not.toHaveBeenCalled();
  });

  it('checks Main on both projects before Secondary and advances a two-project cursor only once', async () => {
    const { service, profiles, requests, quota, prisma } = setup();
    const body = { ...companionReadRequest(), routingRequirements: { version: 1, mode: 'SINGLE_STEP', sourceCount: 0,
      requiresSynthesis: false, unresolvedReferent: false, reasoning: 'STANDARD' } };
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId: body.provenance.conversationId,
      conversation: { ownerId: 'learner-1' } });
    const candidates = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].flatMap(model => ['project-a', 'project-b'].map(project => ({
      ...profile(project), model, routingGroup: 'LIGHTWEIGHT', routingReason: 'SINGLE_STEP',
      routingPolicyVersion: AGENT_ROUTING_POLICY_VERSION, quotaBucketId: `verified-${model}`, qualificationVersion: 'fixture-v1',
    })));
    profiles.getCapabilityCandidates.mockReturnValue(candidates as any);
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: routingCheckpoint(candidates) });
    quota.inspectCapacity.mockImplementation(async ({ projectId }: any) => projectId === 'project-a'
      ? { available: false, reason: 'RPD_EXCEEDED' } as any : { available: true });
    await service.submitCapability('ai-service', body, ['ai:companion:use']);
    await service.submitCapability('ai-service', body, ['ai:companion:use']);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ projectId: 'project-b', model: 'gemini-3.5-flash-lite' });
    expect(quota.selectProjectIndex).toHaveBeenCalledExactlyOnceWith('route-test', 'ai-service', body.requestId, 2);
    expect(quota.inspectCapacity.mock.calls.map(([value]) => value.model)).toEqual([
      'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite',
    ]);
  });

  it('rejects routing metadata that does not match the bounded input before selecting or dispatching', async () => {
    const { service, requests, quota, transport } = setup();
    await expect(service.submitCapability('ai-service', { ...companionReadRequest(), routingRequirements: {
      version: 1, mode: 'COMPOSED', sourceCount: 2, requiresSynthesis: true, unresolvedReferent: false, reasoning: 'STANDARD',
    } }, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(requests).toHaveLength(0);
    expect(quota.selectProjectIndex).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it('fails closed on a v1 bucket without a same-day journal baseline even when Redis is ready', async () => {
    const { service, quota, prisma } = setup();
    const candidate = { ...profile('project-a'), routingGroup: 'LIGHTWEIGHT', quotaBucketId: 'unanchored' };
    expect(await (service as any).capacityAvailability(candidate)).toBe('PROJECT_UNAVAILABLE');
    expect(quota.inspectCapacity).not.toHaveBeenCalled();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: routingCheckpoint([candidate]) });
    expect(await (service as any).capacityAvailability(candidate)).toBe('AVAILABLE');
    expect(quota.inspectCapacity).toHaveBeenCalledOnce();
    quota.inspectCapacity.mockClear();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    expect(await (service as any).capacityAvailability(profile('project-a'))).toBe('AVAILABLE');
    expect(quota.inspectCapacity).toHaveBeenCalledOnce();
  });

  it('never dispatches aggregate preflight candidates when a v1 Agent request omits routing metadata', async () => {
    const { service, profiles, quota, transport, prisma } = setup();
    const body = companionReadRequest();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId: body.provenance.conversationId,
      conversation: { ownerId: 'learner-1' } });
    profiles.getCapabilityCandidates.mockReturnValue([{ ...profile('project-a'), agentRoutingEnabled: true }] as any);
    await expect(service.submitCapability('ai-service', body, ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(quota.selectProjectIndex).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it('rejects an unconfigured qualification run before selection or provider dispatch', async () => {
    const { service, quota, transport } = setup();
    await expect(service.submitCapability('ai-service', { ...companionReadRequest(), routingRequirements: {
      version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false, unresolvedReferent: false, reasoning: 'STANDARD',
    }, routingQualificationV1: { version: 1, runId: randomUUID() } }, ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(quota.selectProjectIndex).not.toHaveBeenCalled();
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it('binds an approved qualification run to the actual owner and one exact model/project', async () => {
    const { service, prisma, profiles, requests, transport } = setup();
    const runId = randomUUID();
    const values = { NODE_ENV: 'development', NEXEDU_AGENT_ROUTING_QUALIFICATION_RUN_ID: runId,
      NEXEDU_AGENT_ROUTING_QUALIFICATION_VERSION: 'fixture-v1', NEXEDU_AGENT_ROUTING_QUALIFICATION_ACTORS: 'learner-1',
      NEXEDU_AGENT_ROUTING_QUALIFICATION_EXPIRES_AT: new Date(Date.now() + 60_000).toISOString(),
      NEXEDU_AGENT_ROUTING_QUALIFICATION_MODEL: 'gemini-3.5-flash-lite', NEXEDU_AGENT_ROUTING_QUALIFICATION_PROJECT_ID: 'project-a' };
    for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
    try {
      const body = { ...companionReadRequest(), routingRequirements: { version: 1, mode: 'SINGLE_STEP', sourceCount: 0,
        requiresSynthesis: false, unresolvedReferent: false, reasoning: 'STANDARD' }, routingQualificationV1: { version: 1, runId } };
      prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', revision: body.resource?.revision,
        conversationId: body.provenance.conversationId,
        conversation: { ownerId: 'learner-1' } });
      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint:
        routingCheckpoint([{ projectId: 'project-a', quotaBucketId: 'verified-lite' }]) });
      profiles.getCapabilityCandidates.mockReturnValue([{ ...profile('project-a'), routingGroup: 'LIGHTWEIGHT',
        routingReason: 'SINGLE_STEP', routingPolicyVersion: AGENT_ROUTING_POLICY_VERSION, quotaBucketId: 'verified-lite',
        eligibilityState: 'QUALIFICATION_ONLY', qualificationVersion: 'fixture-v1' }] as any);
      await service.submitCapability('ai-service', body, ['ai:companion:use']);
      expect(requests[0]?.routingSnapshot).toMatchObject({ qualificationRunId: runId });
      expect(profiles.getCapabilityCandidates).toHaveBeenCalledWith('companion-text', true, expect.objectContaining({
        qualificationRunId: runId, qualificationActorId: 'learner-1',
      }), undefined);
      prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'other-actor', conversationId: body.provenance.conversationId,
        conversation: { ownerId: 'other-actor' } });
      await expect(service.submitCapability('ai-service', { ...body, requestId: randomUUID(), provenance: {
        ...body.provenance, requestId: undefined,
      } }, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(transport.generate).toHaveBeenCalledOnce();
    } finally { vi.unstubAllEnvs(); }
  });

  it('keeps the approved Owner consent profile available while inference capacity is unavailable', async () => {
    const { service, quota } = setup();
    quota.inspectCapacity.mockResolvedValue({ available: false, reason: 'UNAVAILABLE' } as any);
    await expect(service.getCapabilityProfile('operator-decision', ['ai:operator:use']))
      .resolves.toMatchObject({ enabled: true, configured: true });
    await expect(service.assertCapabilityAvailable('operator-decision', ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('exposes only the pinned DeepSeek consent in a supervised Operator qualification', async () => {
    const env = { NODE_ENV: 'development', DEEPSEEK_API_KEY: 'unit-only', DEEPSEEK_BASE_URL: 'https://example.com/v1',
      DEEPSEEK_MODEL: 'deepseek-v4-flash', DEEPSEEK_ACCOUNT_ALIAS: 'qualification-account' };
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    for (const key of ['VIBI_API_KEY', 'VIBI_BASE_URL', 'VIBI_MODEL', 'AI_PROVIDER_DISPATCH_ENABLED']) vi.stubEnv(key, undefined);
    vi.stubEnv('AI_QUALIFICATION_MODE', 'LIVE');
    const base = { ...profile('project-test'), capability: 'operator-decision' as const, requiredScope: 'ai:operator:use' };
    const binding = loadDeepSeekServingProfile(base, true, env)!;
    const pinnedRoute = { model: binding.model, projectId: binding.projectId, profileVersion: binding.profileVersion };
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 2, maxOperatorCalls: 2, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1 });
    const runtime = { mode: 'LIVE', budget, manifest: { qualificationProvider: 'DEEPSEEK', pinnedRoute,
      deepseekOperatorPricing: { inputMicrosPerMillion: 1_250_000, outputMicrosPerMillion: 2_250_000 },
      admissions: { operator: { consent: { termsVersion: binding.termsVersion } } },
    } } as AiQualificationRuntimeConfig;
    const { service, profiles, wire } = setup({}, budget, runtime);
    profiles.getCapabilityCandidates.mockReturnValue([base]);
    await expect(service.getCapabilityProfile('operator-decision', ['ai:operator:use']))
      .resolves.toMatchObject({ provider: 'deepseek', profileVersion: binding.profileVersion, termsVersion: binding.termsVersion });
    await expect(service.getBackupConsentProfile('operator-decision', ['ai:operator:use'])).resolves.toBeUndefined();
    await expect(service.getCapabilityProfile('companion-text', ['ai:companion:use'])).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    vi.stubEnv('DEEPSEEK_ACCOUNT_ALIAS', 'different-account');
    await expect(service.getCapabilityProfile('operator-decision', ['ai:operator:use'])).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(wire.generate).not.toHaveBeenCalled();
  });

  it('allows an explicitly consented new Operator admission on a proven project-local HOLD only', async () => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    try {
      const { service, quota, prisma, profiles } = setup();
      const now = Date.now();
      const project = { ...profile('project-test'), capability: 'operator-decision', requiredScope: 'ai:operator:use' };
      const quotaWindow = geminiQuotaWindow(now);
      const pool = geminiQuotaPoolKey('project-test', 'gemini-3.5-flash-lite');
      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: { version: 1,
        pools: { [pool]: { ...quotaWindow, dayRequests: 0, minuteRequests: 0, minuteTokens: 0, source: 'HOLD', generation: 1,
          capturedAt: new Date(now).toISOString() } } } });
      profiles.getCapabilityCandidates.mockReturnValue([project] as any);
      const routeVersion = 'd'.repeat(64);
      const currentGrant = { accepted: true as const, profileVersion: `or-profile-v1@${routeVersion.slice(0, 32)}`,
        termsVersion: 'or-terms-v1' };
      vi.spyOn(service as any, 'groqServingProfile').mockReturnValue({ ...groqFixtureProfile(), ...currentGrant });
      await expect((service.assertCapabilityAvailable as any)('operator-decision', ['ai:operator:use'], currentGrant))
        .resolves.toBeUndefined();
      await expect((service.assertCapabilityAvailable as any)('operator-decision', ['ai:operator:use']))
        .rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect((service.assertCapabilityAvailable as any)('operator-decision', ['ai:operator:use'], {
        ...currentGrant, profileVersion: `stale-profile@${routeVersion.slice(0, 32)}`,
      })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(quota.isAvailable).toHaveBeenCalled();
      expect(quota.inspectCapacity).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it('does not use historical global spend ceilings for either routed pricing group', async () => {
    const { service, usage } = setup();
    const base = profile('project-a');
    usage.push({ scopeKey: `global:${base.pricing.version}`, day: new Date(new Date().toISOString().slice(0, 10)),
      actualUsdMicros: base.pricing.globalDailyUsdMicros, reservedUsdMicros: 0n });
    for (const group of ['LIGHTWEIGHT', 'ADVANCED']) {
      const candidate = { ...base, routingGroup: group, pricing: { ...base.pricing, version: `routed-${group.toLowerCase()}` } };
      expect(await (service as any).capacityAvailability(candidate)).not.toBe('GLOBAL_SPEND_SAFETY');
      const scopes = (service as any).scopeLimits({ capability: 'companion-text', ownerResourceRef: `COMPANION_TURN:turn:actor-${'a'.repeat(64)}` }, candidate);
      expect(scopes.map(({ scopeKey }: { scopeKey: string }) => scopeKey)).toEqual([
        `global:${AI_POLICY.operator.budget.pricingVersion}`,
        `project:${candidate.projectId}:${candidate.model}:${AI_POLICY.operator.budget.pricingVersion}`,
      ]);
      expect(scopes.every(({ limit }: { limit: bigint | null }) => limit === null)).toBe(true);
    }
  });

  it('dispatches one counted request and one generation, then replays the durable result without dispatching again', async () => {
    const { service, prisma, profiles, transport, attempts } = setup();
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const authorityReads = prisma.aiRuntimeAuthority.findUnique.mock.calls.length;
    const profileReads = profiles.getCapabilityCandidates.mock.calls.length;
    prisma.aiRuntimeAuthority.findUnique.mockImplementationOnce(async () => { throw new Error('current authority unavailable'); });
    profiles.getCapabilityCandidates.mockImplementationOnce(() => { throw new Error('current registry unavailable'); });
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ requestId: body.requestId, status: 'SETTLED', usage: { inputTokens: 5, outputTokens: 3 }, result: { text: '{"title":"Intro"}', providerCalls: 1 } });
    expect(first.harness).toMatchObject({ runId: expect.any(String), requestId: body.requestId, phase: 'PROVIDER',
      state: 'COMPLETED', availability: 'AVAILABLE', dispatchCertainty: 'SENT', resultStatus: 'ANSWER' });
    expect(replay).toEqual(first);
    expect(prisma.aiRuntimeAuthority.findUnique).toHaveBeenCalledTimes(authorityReads);
    expect(profiles.getCapabilityCandidates).toHaveBeenCalledTimes(profileReads);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'SETTLED'], ['GENERATE', 'SETTLED']]);
  });

  it('rejects known exhausted capacity before creating a provider request while preserving exact replay', async () => {
    const { service, quota, transport, requests } = setup();
    const body = request();
    const settled = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    quota.inspectCapacity.mockResolvedValue({ available: false, reason: 'RPD_EXCEEDED' });

    await expect(service.submitCapability('course-service', body, ['ai:metadata:generate'])).resolves.toEqual(settled);
    const before = requests.length;
    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'QUOTA_EXCEEDED', statusCode: 429 });

    expect(requests).toHaveLength(before);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it.each(['QUOTA', 'HOLD'] as const)('journals an authorized project-local pre-dispatch %s as Gemini provider proof', async (failure) => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    try {
      const { service, quota, transport, attempts, prisma } = setup();
      vi.spyOn(service as any, 'groqServingProfile').mockReturnValue(groqFixtureProfile());
      quota.inspectCapacity.mockResolvedValue({ available: false, reason: 'RPD_EXCEEDED' });
      if (failure === 'HOLD') {
        const window = geminiQuotaWindow(Date.now());
        const pool = geminiQuotaPoolKey('project-test', 'gemini-3.5-flash-lite');
        prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: { version: 1,
          pools: { [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0,
            minuteRequests: 0, minuteTokens: 0, source: 'HOLD', generation: 1, capturedAt: new Date().toISOString() } } } });
      }
      const id = randomUUID(); const taskId = randomUUID();
      const body = { ...request(id), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM', requestId: id, taskId, actorId: 'operator-owner-1' },
        backupConsent: { accepted: true, profileVersion: 'approved-backup', termsVersion: 'approved-terms' } };
      await expect(service.submitCapability('ai-service', body, ['ai:operator:use'])).resolves.toMatchObject({ status: 'FAILED' });
      await expect(service.getUsageProjection('ai-service', id)).resolves.toMatchObject({ dispatchCertainty: 'NOT_SENT',
        reservedUsdMicros: '0', actualUsdMicros: '0', physicalPhases: [], providerFailure: {
          provider: 'gemini', errorOrigin: 'PROVIDER', category: failure === 'QUOTA' ? 'DAILY_QUOTA_EXCEEDED' : 'PROVIDER_HOLD', phase: 'GENERATE',
        } });
      expect(attempts).toHaveLength(1);
      expect(transport.generate).not.toHaveBeenCalled();
      expect(transport.countTokens).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it.each(['QUOTA', 'HOLD'] as const)('journals an authorized project-local pre-dispatch %s as Gemini provider proof for research-text', async (failure) => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    try {
      const { service, quota, transport, attempts, prisma } = setup();
      vi.spyOn(service as any, 'groqServingProfile').mockReturnValue(groqFixtureProfile());
      const id = randomUUID(); const taskId = randomUUID();
      prisma.researchTask = {
        findUnique: vi.fn(async () => ({
          id: taskId, ownerId: 'research-owner-1', requestId: id, revision: 1, acceptedAt: new Date(),
          status: 'PLANNING', input: { backupConsent: { accepted: true, profileVersion: 'approved-backup', termsVersion: 'approved-terms' } },
          usageJournal: null,
        })),
      };
      quota.inspectCapacity.mockResolvedValue({ available: false, reason: 'RPD_EXCEEDED' });
      if (failure === 'HOLD') {
        const window = geminiQuotaWindow(Date.now());
        const pool = geminiQuotaPoolKey('project-test', 'gemini-3.5-flash-lite');
        prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: { version: 1,
          pools: { [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0,
            minuteRequests: 0, minuteTokens: 0, source: 'HOLD', generation: 1, capturedAt: new Date().toISOString() } } } });
      }
      const researchInput = { goal: 'Check PostgreSQL 16', language: 'vi', researchMode: 'TECH_DECISION', allowedPublishers: ['postgresql-docs'] };
      const body = { ...request(id), purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM', requestId: id, taskId, actorId: 'research-owner-1' },
        inputHash: serviceBodyHash(researchInput), inputSchema: 'research.plan.v1', input: researchInput,
        backupConsent: { accepted: true, profileVersion: 'approved-backup', termsVersion: 'approved-terms' } };
      await expect(service.submitCapability('ai-service', body, ['ai:research:use'])).resolves.toMatchObject({ status: 'FAILED' });
      await expect(service.getUsageProjection('ai-service', id)).resolves.toMatchObject({ dispatchCertainty: 'NOT_SENT',
        reservedUsdMicros: '0', actualUsdMicros: '0', physicalPhases: [], providerFailure: {
          provider: 'gemini', errorOrigin: 'PROVIDER', category: failure === 'QUOTA' ? 'DAILY_QUOTA_EXCEEDED' : 'PROVIDER_HOLD', phase: 'GENERATE',
        } });
      expect(attempts).toHaveLength(1);
      expect(transport.generate).not.toHaveBeenCalled();
      expect(transport.countTokens).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it('passes prepareCapabilityPipeline for research-text Groq Backup when operational developmentSession is active', async () => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    const now = Date.now();
    const routeVersion = 'b'.repeat(64);
    const orProfileVersion = `groq-free-v1@${routeVersion.slice(0, 32)}`;
    const orTermsVersion = 'groq-zdr-general-v1';
    const taskId = randomUUID();
    const sourceReqId = randomUUID();
    const backupReqId = randomUUID();
    const actorId = 'research-owner-1';
    const actorHash = createHash('sha256').update(actorId).digest('hex');
    const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: now - 60_000,
      expiresAt: now + 300_000,
      allows: () => true,
      isStopped: () => false,
      withinWindow: () => true,
      isActive: () => true,
      hasRemainingBudget: () => true,
      definition: {
        id: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id,
        operational: {
          companion: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'companion-v1', termsVersion: 'companion-terms-v1' },
          operator: { model: 'gemini-3.8-flash', projectId: 'project-test', profileVersion: 'op-v1', termsVersion: 'op-terms-v1' },
        },
      },
    } as any);
    try {
      const { service, profiles, prisma, quota, requests } = setup();
      vi.spyOn(service as any, 'authorizeResearchDemo').mockResolvedValue(undefined);
      const geminiResearchProfile = {
        ...profile('project-test'),
        capability: 'research-text',
        requiredScope: 'ai:research:use',
        profileVersion: 'research-gemini-free-v1',
        termsVersion: 'research-free-20261122-v1',
        policyVersion: 'research-gemini-development-v1',
        freeTier: true,
      };
      const groqProfile = { ...groqFixtureProfile(), capability: 'research-text', requiredScope: 'ai:research:use',
        profileVersion: orProfileVersion, termsVersion: orTermsVersion, maxOutputTokens: 3_000 };
      (profiles as any).getCapabilityCandidates = vi.fn(() => [geminiResearchProfile, groqProfile]);
      vi.spyOn(service as any, 'groqServingProfile').mockReturnValue(groqProfile);
      const researchInput = {
        goal: 'Check PostgreSQL 16',
        language: 'vi',
        researchMode: 'TECH_DECISION',
        allowedPublishers: ['postgresql-docs'],
      };
      const effectiveDeadlineAt = new Date(now + 60_000).toISOString();
      const taskRow = {
        id: taskId,
        ownerId: actorId,
        requestId: randomUUID(),
        revision: 2,
        writerGeneration: 1,
        workflowEpoch: 1,
        leaseToken: 1,
        leaseUntil: new Date(now + 30_000),
        deadlineAt: new Date(now + 120_000),
        sourcePolicyVersion: 'publisher-index-v1',
        acceptedAt: new Date(now),
        status: 'PLANNING',
        input: { backupConsent: { accepted: true, profileVersion: orProfileVersion, termsVersion: orTermsVersion } },
        usageJournal: {
          version: 1,
          engine: 'LANGGRAPH_V1',
          executionSessionId: resolveCurrentResearchExecutionSessionId(1),
          boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN',
          logicalStepOrdinal: 0,
          taskWorkflowEpoch: 1,
          activeInferenceEpoch: 2,
          stepIntents: {
            'PLAN:1:1:0:PRIMARY': {
              requestId: sourceReqId,
              phase: 'PLAN',
              providerKind: 'PRIMARY',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 1,
              stepOrdinal: 0,
              resourceRevision: 2,
              asOf: effectiveDeadlineAt,
              effectiveDeadlineAt,
              inputHash: serviceBodyHash(researchInput),
              sourcePolicyVersion: 'publisher-index-v1',
            },
            'PLAN:1:2:0:BACKUP': {
              requestId: backupReqId,
              phase: 'PLAN',
              providerKind: 'BACKUP',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 2,
              stepOrdinal: 0,
              resourceRevision: 2,
              asOf: effectiveDeadlineAt,
              effectiveDeadlineAt,
              inputHash: serviceBodyHash(researchInput),
              sourcePolicyVersion: 'publisher-index-v1',
            },
          },
          backupClaims: {
            '1->2': {
              version: 1,
              fromInferenceEpoch: 1,
              toInferenceEpoch: 2,
              sourceRequestId: sourceReqId,
              backupRootRequestId: backupReqId,
              provider: 'groq',
              reasonCode: 'PROVIDER_UNAVAILABLE',
              state: 'CLAIMED',
              claimedAt: new Date(now).toISOString(),
            },
          },
        },
      };
      prisma.researchTask = { findUnique: vi.fn(async () => taskRow) };
      requests.push({
        id: randomUUID(),
        callerService: 'ai-service',
        requestId: sourceReqId,
        provider: 'gemini',
        status: 'UNKNOWN',
        capability: 'research-text',
        ownerResourceRef,
        inputHash: serviceBodyHash(researchInput),
        deadlineAt: new Date(effectiveDeadlineAt),
        routingSnapshot: { developmentAuthorizationId: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id },
        result: null,
      });
      const sourceAttempt = {
        id: randomUUID(),
        attemptId: randomUUID(),
        requestRowId: requests[0]!.id,
        phase: 'GENERATE',
        dispatchState: 'NOT_SENT',
        outcome: 'GEMINI_PRE_DISPATCH_PROVIDER_HOLD',
        reservedUsdMicros: 0n,
        observedUsdMicros: null,
        reservedInputTokens: 150,
        reservedOutputTokens: 1_200,
        observedInputTokens: null,
        observedOutputTokens: null,
      };
      const origAttemptFindMany = prisma.aiProviderAttempt.findMany;
      prisma.aiProviderAttempt.findMany = vi.fn(async (args: any) => {
        if (args?.where?.requestRowId === requests[0]!.id) return [sourceAttempt];
        if (args?.where?.request?.capability === 'research-text') {
          const base = await origAttemptFindMany(args);
          return [
            { ...sourceAttempt, request: requests[0] },
            ...base.map((item: any) => ({
              ...item,
              request: item.request ?? requests.find((r: any) => r.id === item.requestRowId),
            })),
          ];
        }
        return origAttemptFindMany(args);
      });
      (service as any).groqAdapter = {
        prepare: vi.fn(() => ({ kind: 'RESEARCH_PLAN_V2', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 1_000, inputEstimateTokens: 120 })),
        extract: vi.fn(() => ({
          result: {
            plan: {
              version: 2,
              researchMode: 'TECH_DECISION',
              subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
              queries: ['pg'],
              publisherFamilies: ['postgresql-docs'],
              initialActions: [],
              clarificationNeeded: false,
            },
            providerCalls: 1,
          },
          usage: { inputTokens: 120, outputTokens: 90 },
          responseHash: 'd'.repeat(64),
          providerRequestId: 'or-plan-1',
          reportedCostStatus: 'REPORTED',
          actualUsdMicros: 0n,
        })),
      };
      (service as any).groqTransport = {
        generate: vi.fn(async (_p: unknown, _b: string, _d: number, _s: unknown, beforeFetch?: () => Promise<void>) => {
          await beforeFetch?.();
          return { body: { id: 'or-plan-1' }, responseHash: 'd'.repeat(64) };
        }),
      };
      quota.inspectCapacity.mockResolvedValue({ available: true });

      const body = {
        requestId: backupReqId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, traceId: 't-op-research' },
        inputHash: serviceBodyHash(researchInput),
        inputSchema: 'research.plan.v2',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, profileVersion: orProfileVersion, termsVersion: orTermsVersion },
        backupConsent: { accepted: true, profileVersion: orProfileVersion, termsVersion: orTermsVersion },
        input: researchInput,
        options: { maxOutputTokens: 1_000 },
        deadlineAt: effectiveDeadlineAt,
      };
      const result = await service.submitBackupCapability(
        'ai-service',
        body,
        ['ai:research:use'],
        undefined,
        { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 2 },
      );
      expect(result.status).toBe('SETTLED');

      sourceAttempt.dispatchState = 'UNKNOWN';
      sourceAttempt.outcome = 'GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|CERTAINTY=SENT';
      await expect(service.submitBackupCapability(
        'ai-service',
        { ...body, requestId: randomUUID() },
        ['ai:research:use'],
        undefined,
        { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 2 },
      )).rejects.toMatchObject({ code: 'FORBIDDEN' });
    } finally {
      devSpy.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it.each(['COMMON_UNAVAILABLE', 'GLOBAL_SPEND_SAFETY', 'REDIS_UNAVAILABLE', 'PROJECT_UNAVAILABLE'] as const)('never labels %s as provider outage', async (state) => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    try {
      const { service, quota, requests, attempts } = setup();
      vi.spyOn(service as any, 'capacityAvailability').mockResolvedValue(state === 'REDIS_UNAVAILABLE' ? 'PROJECT_UNAVAILABLE' : state);
      if (state === 'REDIS_UNAVAILABLE') quota.isAvailable.mockResolvedValue(false);
      const id = randomUUID(); const taskId = randomUUID();
      await expect(service.submitCapability('ai-service', { ...request(id), purpose: 'operator-decision',
        resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM', requestId: id, taskId, actorId: 'operator-owner-1' } }, ['ai:operator:use'])).rejects.toMatchObject({
          code: state === 'GLOBAL_SPEND_SAFETY' ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE',
        });
      expect(requests).toEqual([]);
      expect(attempts).toEqual([]);
    } finally { vi.unstubAllEnvs(); }
  });

  it('recovers a transient Gemini cooldown from the retained attempt journal', async () => {
    const { service, prisma } = setup();
    const now = Date.now();
    const window = geminiQuotaWindow(now);
    prisma.aiProviderAttempt.findMany.mockResolvedValue([{ attemptId: randomUUID(), phase: 'GENERATE',
      dispatchState: 'UNKNOWN', quotaMinuteWindow: BigInt(window.minuteWindow), reservedInputTokens: 4,
      reservedOutputTokens: 8, outcome: `GENERATE_TRANSIENT_SERVER_ERROR_503|COOLDOWN_UNTIL=${now + 30_000}|CERTAINTY=SENT`,
      settledAt: new Date(now), request: { dispatchGeneration: 1 } }]);
    const recovery = await (service as any).quotaRecoveryFromAttempts(prisma, 'fixture-pool', window, {
      source: 'JOURNAL', generation: 1, pacificDay: window.pacificDay, minuteWindow: window.minuteWindow,
      dayRequests: 0, minuteRequests: 0, minuteTokens: 0,
    });
    expect(recovery.cooldownUntil).toBe(now + 30_000);
  });

  it('fails closed on a same-day HOLD checkpoint before creating a provider request', async () => {
    const { service, prisma, quota, requests, transport } = setup();
    const window = geminiQuotaWindow(Date.now());
    const pool = geminiQuotaPoolKey('project-test', 'gemini-3.5-flash-lite');
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: {
      version: 1, pools: { [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow,
        dayRequests: 0, minuteRequests: 0, minuteTokens: 0, source: 'HOLD', generation: 1, capturedAt: new Date().toISOString() } },
    } });

    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });

    expect(quota.inspectCapacity).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('records routed HOLD proof without permitting ordinary admission or missing bucket evidence', async () => {
    const { service, prisma, requests } = setup();
    const window = geminiQuotaWindow(Date.now());
    const candidate = { ...profile('project-test'), routingGroup: 'LIGHTWEIGHT', quotaBucketId: 'held-bucket' };
    const pool = geminiQuotaPoolKey('project-test', 'held-bucket');
    const authority = { generation: 1, state: 'ACTIVE' };
    const checkpoint = { version: 1, pools: { [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow,
      dayRequests: 0, minuteRequests: 0, minuteTokens: 0, source: 'HOLD', generation: 1, capturedAt: new Date().toISOString() } } };
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ ...authority, quotaCheckpoint: checkpoint });
    const body = { ...request(), routingRequirements: { version: 1 } };
    await expect((service as any).createRequest('ai-service', body, 'hash', candidate, authority, new Date(), undefined, []))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect((service as any).createRequest('ai-service', body, 'hash', candidate, authority, new Date(), undefined, [], 'PROVIDER_HOLD'))
      .resolves.toMatchObject({ created: true });
    expect(requests).toHaveLength(1);
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue(authority);
    await expect((service as any).createRequest('ai-service', { ...body, requestId: randomUUID() }, 'hash', candidate, authority,
      new Date(), undefined, [], 'PROVIDER_HOLD')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('skips a project-local HOLD and pins the new request and both provider phases to the next project', async () => {
    const { service, prisma, quota, requests, attempts } = setup();
    const candidates = [profile('project-a'), profile('project-b')];
    const holdPool = geminiQuotaPoolKey('project-a', 'gemini-3.5-flash-lite');
    const window = geminiQuotaWindow(Date.now());
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: {
      version: 1, pools: { [holdPool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow,
        dayRequests: 0, minuteRequests: 0, minuteTokens: 0, source: 'HOLD', generation: 1, capturedAt: new Date().toISOString() } },
    } });
    (service as any).registry.getCapabilityCandidates = vi.fn(() => candidates);

    const result = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);

    expect(result.status).toBe('SETTLED');
    expect(requests[0]!.projectId).toBe('project-b');
    expect(quota.inspectCapacity).toHaveBeenCalledTimes(1);
    expect(quota.reserveCall.mock.calls.map(([admission]) => admission.projectId)).toEqual(['project-b', 'project-b']);
    expect(attempts.filter(attempt => attempt.phase === 'COUNT_TOKENS' || attempt.phase === 'GENERATE')
      .every(attempt => attempt.quotaPool === geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite'))).toBe(true);
  });

  it('balances healthy independent requests and keeps each request pinned through both phases and replay', async () => {
    const { service, quota, requests, attempts } = setup();
    const candidates = [profile('project-a'), profile('project-b')];
    (service as any).registry.getCapabilityCandidates = vi.fn(() => candidates);
    let cursor = 0;
    quota.selectProjectIndex.mockImplementation(async () => cursor++ % 2);
    const bodies = [request(), request(), request(), request()];

    for (const body of bodies) await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    await service.submitCapability('course-service', bodies[0]!, ['ai:metadata:generate']);

    expect(requests.map(row => row.projectId)).toEqual(['project-a', 'project-b', 'project-a', 'project-b']);
    expect(attempts.map(attempt => attempt.quotaPool)).toEqual([
      geminiQuotaPoolKey('project-a', 'gemini-3.5-flash-lite'), geminiQuotaPoolKey('project-a', 'gemini-3.5-flash-lite'),
      geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite'), geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite'),
      geminiQuotaPoolKey('project-a', 'gemini-3.5-flash-lite'), geminiQuotaPoolKey('project-a', 'gemini-3.5-flash-lite'),
      geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite'), geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite'),
    ]);
    expect(quota.selectProjectIndex).toHaveBeenCalledTimes(4);
  });

  it('prefers Hydrogen project one, skips its quota, and recovers without changing configuration or using the cursor', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_AI_HYDROGEN_ROUTING', 'true');
    try {
      const { service, profiles, quota, requests, attempts } = setup();
      const candidate = (id: string) => {
        const base = profile(id);
        return { ...base, model: 'gemini-4-hydrogen', pricing: { ...base.pricing, version: 'gemini-hydrogen-free-v1',
          inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n } };
      };
      profiles.getCapabilityCandidates.mockReturnValue([candidate('project-z'), candidate('project-a')]);
      const scopes = ['ai:metadata:generate'];
      quota.selectProjectIndex.mockRejectedValue(new Error('cursor unavailable'));
      await service.submitCapability('course-service', request(), scopes);
      quota.inspectCapacity.mockResolvedValueOnce({ available: false, reason: 'RPD_EXCEEDED' } as never);
      await service.submitCapability('course-service', request(), scopes);
      await service.submitCapability('course-service', request(), scopes);
      expect(requests.map(row => row.projectId)).toEqual(['project-z', 'project-a', 'project-z']);
      expect(quota.selectProjectIndex).not.toHaveBeenCalled();
      expect(quota.reserveCall).toHaveBeenCalledTimes(3);
      expect(attempts.filter(attempt => attempt.phase === 'COUNT_TOKENS').every(attempt => attempt.quotaPool === null)).toBe(true);
      expect(requests.every(row => row.status === 'SETTLED')).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([
    ['503', new GeminiProviderError('GENERATE', 503, 30_000, 'TRANSIENT_SERVER_ERROR',
      'UNAVAILABLE', [], undefined, undefined, 'SENT'), [['gemini', 'UNKNOWN']], 'UNKNOWN'],
    ['provider deadline', new GeminiProviderError('GENERATE', undefined, undefined, 'LOCAL_DEADLINE_EXCEEDED',
      undefined, [], undefined, undefined, 'UNKNOWN'), [['gemini', 'UNKNOWN']], 'UNKNOWN'],
    ['quota rejection from both projects', new GeminiProviderError('GENERATE', 429, 30_000, 'RATE_LIMIT_EXCEEDED',
      'RESOURCE_EXHAUSTED', [], undefined, undefined, 'SENT'), [['gemini', 'FAILED'], ['gemini', 'FAILED']], 'FAILED'],
  ])('preserves Gemini %s without cross-provider replay after SENT or UNKNOWN', async (_cause, failure, geminiStatuses, finalStatus) => {
    const flags = { NODE_ENV: 'development', NEXEDU_AI_HYDROGEN_ROUTING: 'true', GROQ_API_KEY: 'fixture-key',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'fixture-account', NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_ZDR_VERIFIED: 'true', NEXEDU_GROQ_QUALIFIED_MODEL: 'openai/gpt-oss-120b' };
    for (const [name, value] of Object.entries(flags)) vi.stubEnv(name, value);
    try {
      const { service, profiles, transport, requests } = setup({ generate: async () => { throw failure; } });
      const primary = { ...profile('project-a'), model: 'gemini-4-hydrogen',
        backupModel: 'openai/gpt-oss-120b', termsVersion: 'gemini-groq-zdr-v1' };
      profiles.getCapabilityCandidates.mockReturnValue([primary, { ...primary, projectId: 'project-b' }]);
      profiles.prepare.mockReturnValue({
        kind: 'TEXT', countTokensBody: '{}', maxOutputTokens: 128,
        generationBody: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Write a title' }] }] }),
      } as never);
      const groqGenerate = vi.fn();
      (service as any).groqTransport = { generate: groqGenerate };
      const body = request();
      const scopes = ['ai:metadata:generate'];
      await expect(service.submitCapability('course-service', body, scopes)).rejects.toMatchObject({ code: 'CONSENT_STALE' });
      body.consent.termsVersion = primary.termsVersion;
      await expect(service.submitCapability('course-service', body, scopes)).resolves.toMatchObject({
        requestId: body.requestId, status: finalStatus,
      });
      expect(requests.map(({ provider, status }) => [provider, status])).toEqual(geminiStatuses);
      expect(groqGenerate).not.toHaveBeenCalled();
      expect(transport.generate).toHaveBeenCalledTimes(geminiStatuses.length);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps configured lanes enabled across authority and capacity changes and returns safe unavailability', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_AI_HYDROGEN_ROUTING', 'true');
    try {
      const { service, profiles, quota, prisma, transport } = setup();
      const primary = { ...profile('project-a'), model: 'gemini-4-hydrogen' };
      profiles.getCapabilityCandidates.mockImplementation((_capability, active) => [
        { ...primary, enabled: Boolean(active) },
      ] as never);
      (profiles as any).getAllCapabilityProfiles = () => [primary];
      prisma.aiRuntimeAuthority.findUnique.mockResolvedValueOnce({ generation: 1, state: 'FROZEN' });
      await expect(service.getRuntimeCapabilities()).resolves.toMatchObject({
        providerDispatchEnabled: false,
        capabilities: [{ configured: true, enabled: true, health: 'UNAVAILABLE' }],
        backup: { enabled: true, health: 'UNAVAILABLE' },
      });
      quota.inspectCapacity.mockResolvedValue({ available: false, reason: 'RPD_EXCEEDED' } as never);
      await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
        .rejects.toMatchObject({ statusCode: 503, messageVi: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.' });
      await expect(service.getRuntimeCapabilities()).resolves.toMatchObject({
        providerDispatchEnabled: true, capabilities: [{ configured: true, enabled: true, capacity: 'DEGRADED' }],
      });
      expect(transport.generate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('fails closed without persisting a request when the shared route cursor is unavailable', async () => {
    const { service, quota, requests, transport } = setup();
    (service as any).registry.getCapabilityCandidates = vi.fn(() => [profile('project-a'), profile('project-b')]);
    quota.selectProjectIndex.mockRejectedValue(new Error('redis unavailable'));

    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });

    expect(requests).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('reports an active request and an expired request as available when neither indicates provider failure', async () => {
    const { service, requests } = setup();
    const runningBody = request();
    await service.submitCapability('course-service', runningBody, ['ai:metadata:generate']);
    requests[0]!.status = 'RUNNING';
    await expect(service.getCapabilityRequest('course-service', 'creator-metadata', runningBody.requestId, ['ai:metadata:generate']))
      .resolves.toMatchObject({ status: 'RUNNING', harness: { availability: 'AVAILABLE' } });

    const expiredBody = { ...request(), deadlineAt: new Date(Date.now() - 1).toISOString() };
    expiredBody.provenance.requestId = expiredBody.requestId;
    const expired = await service.submitCapability('course-service', expiredBody, ['ai:metadata:generate']);
    expect(expired).toMatchObject({ status: 'FAILED', reason: 'EXPIRED', harness: { availability: 'AVAILABLE' } });
  });

  it.each([
    ['transport failure', undefined, 'TRANSPORT_FAILURE', 'GENERATE_TRANSPORT_FAILURE_UNKNOWN', 'NETWORK'],
    ['HTTP 503', 503, 'TRANSIENT_SERVER_ERROR', 'GENERATE_TRANSIENT_SERVER_ERROR_503', 'GEMINI'],
  ] as const)('keeps an UNKNOWN request pinned to its original project on replay after %s', async (_cause, providerStatus, category, outcome, origin) => {
    const { service, prisma, quota, requests, transport, attempts, usage } = setup({
      generate: async () => { throw new GeminiProviderError('GENERATE', providerStatus, undefined, category); },
    });
    (service as any).registry.getCapabilityCandidates = vi.fn(() => [profile('project-a'), profile('project-b')]);
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first.status).toBe('UNKNOWN');
    expect(first.reason).toBe(providerStatus === 503 ? 'UNAVAILABLE' : 'UNKNOWN_OUTCOME');
    const certainty = providerStatus === undefined ? 'UNKNOWN' : 'SENT';
    expect(first.harness).toMatchObject({ state: 'UNKNOWN', availability: 'UNKNOWN', dispatchCertainty: certainty, resultStatus: 'UNKNOWN' });
    expect(JSON.stringify(first)).not.toContain('TRANSIENT_SERVER_ERROR');
    expect(replay).toEqual(first);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.projectId).toBe('project-a');
    expect(quota.reserveCall.mock.calls.map(([admission]) => admission.projectId)).toEqual(['project-a', 'project-a']);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(prisma.aiProviderRequest.create).toHaveBeenCalledTimes(1);
    const failedGenerate = attempts.find(attempt => attempt.phase === 'GENERATE');
    expect(failedGenerate?.dispatchState).toBe('UNKNOWN');
    const diagnostics = providerStatus === undefined
      ? new RegExp(`^${outcome}\\|ORIGIN=${origin}\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=NONE\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${failedGenerate?.attemptId}\\|CERTAINTY=UNKNOWN$`, 'u')
      : new RegExp(`^GENERATE_TRANSIENT_SERVER_ERROR_503\\|COOLDOWN_UNTIL=\\d+\\|ORIGIN=${origin}\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=503\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${failedGenerate?.attemptId}\\|CERTAINTY=SENT$`, 'u');
    expect(failedGenerate?.outcome).toMatch(diagnostics);
    const projection = await service.getUsageProjection('course-service', body.requestId);
    expect(projection).toMatchObject({ generateDispatchState: certainty, dispatchCertainty: certainty, generateOutcomeUnknown: true,
      providerFailure: { phase: 'GENERATE', category, ...(providerStatus ? { providerStatus } : {}) } });
    expect(usage.some(row => row.reservedUsdMicros > 0n)).toBe(true);
    expect(usage.every(row => row.actualUsdMicros === 0n)).toBe(true);
  });

  it('reports dispatch certainty only from the durable GENERATE attempt journal', async () => {
    const { service, attempts, requests } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const settled = await service.getUsageProjection('course-service', body.requestId);
    expect(settled.generateDispatchState).toBe('SENT');
    expect(settled.generateOutcomeUnknown).toBeUndefined();
    expect(settled.physicalPhases).toEqual(expect.arrayContaining([
      expect.objectContaining({ phase: 'COUNT_TOKENS', state: 'SENT' }),
      expect.objectContaining({ phase: 'GENERATE', state: 'SENT' }),
    ]));

    const generate = attempts.find(attempt => attempt.phase === 'GENERATE')!;
    generate.dispatchState = 'UNKNOWN';
    expect((await service.getUsageProjection('course-service', body.requestId)).generateDispatchState).toBe('UNKNOWN');
    expect((await service.getUsageProjection('course-service', body.requestId)).physicalPhases)
      .toContainEqual({ attemptId: generate.attemptId, phase: 'GENERATE', state: 'UNKNOWN' });

    generate.dispatchState = 'NOT_SENT';
    expect((await service.getUsageProjection('course-service', body.requestId)).generateDispatchState).toBe('NOT_SENT');

    generate.dispatchState = 'RESERVED';
    expect((await service.getUsageProjection('course-service', body.requestId)).generateDispatchState).toBe('NOT_SENT');
    expect((await service.getUsageProjection('course-service', body.requestId)).physicalPhases)
      .not.toEqual(expect.arrayContaining([expect.objectContaining({ phase: 'GENERATE' })]));
    expect(requests).toHaveLength(1);
  });

  it('reserves only input TPM while retaining output tokens for spending safety', async () => {
    const { service, quota, attempts, usage } = setup();
    await service.submitCapability('course-service', request(), ['ai:metadata:generate']);
    expect(quota.reserveCall.mock.calls.map(([admission]) => admission.reservedTokens)).toEqual([0, 5]);
    expect(attempts.find(attempt => attempt.phase === 'GENERATE')).toMatchObject({ reservedInputTokens: 5, reservedOutputTokens: 128 });
    expect(usage.every(row => row.actualUsdMicros > 0n && row.reservedUsdMicros === 0n)).toBe(true);
  });

  it('rejects the same caller request ID with a changed input hash without a second provider call', async () => {
    const { service, transport } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const changedInput = { ...input, prompt: 'Write another title' };

    await expect(service.submitCapability('course-service', { ...body, input: changedInput, inputHash: serviceBodyHash(changedInput) }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('replays a settled result after its original deadline without extending the request', async () => {
    const { service, transport } = setup();
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', { ...body, deadlineAt: new Date(0).toISOString() }, ['ai:metadata:generate']);

    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('purges expired result payloads while preserving provider attempts and uncertain records', async () => {
    const { service, prisma, requests, attempts, usage } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const settled = requests[0]!;
    const unknown = { id: randomUUID(), callerService: 'course-service', requestId: randomUUID(), status: 'UNKNOWN',
      result: { reason: 'UNKNOWN_OUTCOME' }, resultExpiresAt: null, dispatchGeneration: 1 };
    requests.push(unknown);
    attempts.push({ id: randomUUID(), requestRowId: unknown.id, phase: 'GENERATE', dispatchState: 'UNKNOWN', reservedUsdMicros: 42n });
    const originalAttemptCount = attempts.length;
    const originalUsage = usage.map((row) => ({ reservedUsdMicros: row.reservedUsdMicros, actualUsdMicros: row.actualUsdMicros }));

    const purged = await service.purgeExpiredResults(new Date(settled.resultExpiresAt.getTime() + 1));

    expect(purged).toBe(1);
    expect(settled.status).toBe('SETTLED');
    expect(settled.result).toBeNull();
    expect(unknown.result).toEqual({ reason: 'UNKNOWN_OUTCOME' });
    expect(attempts).toHaveLength(originalAttemptCount);
    expect(usage.map((row) => ({ reservedUsdMicros: row.reservedUsdMicros, actualUsdMicros: row.actualUsdMicros }))).toEqual(originalUsage);
    expect(prisma.aiProviderRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });

  it('includes only ambiguous pre-dispatch quota reservations when rebuilding lost Redis counters', async () => {
    const { service, prisma, attempts } = setup();
    const projectId = 'quota-recovery-fixture';
    const model = 'gemini-3.5-flash-lite';
    const pool = geminiQuotaPoolKey(projectId, model);
    const window = geminiQuotaWindow(Date.now());
    const requestRowId = randomUUID();
    const pendingId = randomUUID();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: {
      version: 1, pools: { [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0,
        minuteRequests: 0, minuteTokens: 0, source: 'FRESH_DAY', generation: 0, capturedAt: new Date().toISOString() } },
    } });
    attempts.push({ id: pendingId, attemptId: pendingId, requestRowId, phase: 'GENERATE', dispatchState: 'NOT_SENT',
      outcome: 'QUOTA_PENDING', quotaPool: pool, quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay,
      reservedInputTokens: 9, reservedOutputTokens: 11, request: { dispatchGeneration: 1 } });
    attempts.push({ id: randomUUID(), attemptId: randomUUID(), requestRowId, phase: 'GENERATE', dispatchState: 'NOT_SENT',
      outcome: 'BUDGET_PENDING', quotaPool: pool, quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay,
      reservedInputTokens: 9, reservedOutputTokens: 11, request: { dispatchGeneration: 1 } });

    const recovered = await (service as any).recoverQuota(pool, window);

    expect(prisma.aiProviderAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      OR: expect.arrayContaining([expect.objectContaining({ dispatchState: 'NOT_SENT', outcome: 'QUOTA_PENDING' })]),
    }) }));
    expect(recovered).toMatchObject({ dayRequests: 1, minuteRequests: 1, minuteTokens: 9, attemptIds: [pendingId] });
  });

  it('rebuilds a cutover baseline without double-counting old settled attempts or dropping old unknown debt', async () => {
    const { service, prisma, attempts } = setup();
    const pool = geminiQuotaPoolKey('quota-cutover-fixture', 'gemini-3.5-flash-lite');
    const window = geminiQuotaWindow(Date.now());
    const checkpoint = { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 10,
      minuteRequests: 2, minuteTokens: 500, source: 'CUTOVER', generation: 2, capturedAt: new Date().toISOString() };
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 2, state: 'FROZEN', quotaCheckpoint: { version: 1, pools: { [pool]: checkpoint } } });
    const oldSettledId = randomUUID();
    const oldUnknownId = randomUUID();
    const oldPendingId = randomUUID();
    const newSettledId = randomUUID();
    const request = (dispatchGeneration: number) => ({ dispatchGeneration });
    const attempt = (attemptId: string, dispatchGeneration: number, phase: string, dispatchState: string, outcome: string | null,
      reservedInputTokens: number | null) => ({ attemptId, request: request(dispatchGeneration), quotaPool: pool,
      quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay, phase, dispatchState, outcome, reservedInputTokens });
    attempts.push(
      attempt(oldSettledId, 1, 'GENERATE', 'SETTLED', 'SETTLED', 40),
      attempt(oldUnknownId, 1, 'GENERATE', 'UNKNOWN', 'GENERATE_UNKNOWN', 9),
      attempt(oldPendingId, 1, 'GENERATE', 'NOT_SENT', 'QUOTA_PENDING', 3),
      attempt(newSettledId, 2, 'COUNT_TOKENS', 'SETTLED', 'COUNTED', null),
    );

    const recovered = await (service as any).recoverQuota(pool, window);

    expect(recovered).toMatchObject({ dayRequests: 13, minuteRequests: 5, minuteTokens: 512,
      attemptIds: [oldUnknownId, oldPendingId, newSettledId] });
  });

  it('allows normal operator and companion use without an artificial actor or turn spending cap', async () => {
    const { service, profiles, transport, prisma } = setup();
    const profile = profiles.getCapabilityProfile();
    profiles.getCapabilityProfile.mockReturnValue({ ...profile, pricing: { ...profile.pricing, actorDailyUsdMicros: 2n } });
    const firstTaskId = randomUUID();
    const makeOperatorRequest = (taskId: string) => {
      const body = request();
      return { ...body, purpose: 'operator-decision' as const,
        resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, requestId: body.requestId, taskId } };
    };
    const turnId = randomUUID();
    const companionRequestId = randomUUID();
    const conversationId = randomUUID();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'operator-owner-1', conversationId,
      conversation: { ownerId: 'operator-owner-1' } });
    const companionBody = { ...request(companionRequestId), purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: companionRequestId, conversationId, turnId } };

    const first = await service.submitCapability('ai-service', makeOperatorRequest(firstTaskId), ['ai:operator:use']);
    const second = await service.submitCapability('ai-service', companionBody, ['ai:companion:use']);

    const actorHash = createHash('sha256').update('operator-owner-1').digest('hex');
    expect(first.status).toBe('SETTLED');
    expect(second.status).toBe('SETTLED');
    expect(transport.generate).toHaveBeenCalledTimes(2);
    expect(prisma.learningOperatorTask.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.learningCompanionTurn.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.aiProviderDailyUsage.upsert).not.toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ scopeKey_day: expect.objectContaining({ scopeKey: `actor:${actorHash}:gemini-free-tier-v1` }) }),
    }));
    const taskHash = createHash('sha256').update(firstTaskId).digest('hex');
    const scopeKeys = prisma.aiProviderDailyUsage.upsert.mock.calls.map(([args]: any) => args.where.scopeKey_day.scopeKey);
    expect(scopeKeys).not.toContain(`task:${taskHash}:gemini-free-tier-v1`);
    expect(scopeKeys.filter((key: string) => key === 'global:gemini-free-tier-v1')).toHaveLength(2);
    expect(scopeKeys.filter((key: string) => key === 'project:project-test:gemini-3.5-flash-lite:gemini-free-tier-v1')).toHaveLength(2);
    const turnHash = createHash('sha256').update(turnId).digest('hex');
    expect(prisma.aiProviderDailyUsage.upsert).not.toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ scopeKey_day: expect.objectContaining({ scopeKey: `turn:${turnHash}:gemini-free-tier-v1` }) }),
    }));
  });

  it('admits pricing-agnostic serving without an artificial global daily spend cap while journaling usage', async () => {
    const { service, profiles, transport, requests } = setup();
    const profile = profiles.getCapabilityProfile();
    const guardedProfile = { ...profile, pricing: { ...profile.pricing, globalDailyUsdMicros: 2n } };
    profiles.getCapabilityProfile.mockReturnValue(guardedProfile);
    profiles.getCapabilityCandidates.mockReturnValue([guardedProfile]);
    expect((await service.submitCapability('course-service', request(), ['ai:metadata:generate'])).status).toBe('SETTLED');
    expect((await service.submitCapability('course-service', request(), ['ai:metadata:generate'])).status).toBe('SETTLED');
    expect(requests).toHaveLength(2);
    expect(transport.generate).toHaveBeenCalledTimes(2);
  });

  it('does not accept a new request while the central writer authority is not active', async () => {
    const { service, prisma, requests, transport } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'FROZEN' });

    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(requests).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('does not retry a generation whose external outcome is unknown', async () => {
    const { service, transport, attempts } = setup({ generate: async () => { throw new Error('timeout'); } });
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' });
    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'SETTLED'], ['GENERATE', 'UNKNOWN']]);
  });

  it('retries a closed result-write transaction after provider settlement without redispatching', async () => {
    const { service, prisma, requests, attempts, usage, transport } = setup();
    const persistRequestUpdate = prisma.aiProviderRequest.updateMany.getMockImplementation()!;
    let resultWriteAttempts = 0;
    prisma.aiProviderRequest.updateMany.mockImplementation(async (args: any) => {
      if (args.data.status === 'SETTLED' && ++resultWriteAttempts === 1) {
        throw Object.assign(new Error('Transaction already closed'), { code: 'P2028' });
      }
      return persistRequestUpdate(args);
    });
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const generation = attempts.find(attempt => attempt.phase === 'GENERATE')!;

    expect(first).toMatchObject({ status: 'SETTLED', result: { text: '{"title":"Intro"}' },
      harness: { dispatchCertainty: 'SENT', resultStatus: 'ANSWER' } });
    expect(replay).toEqual(first);
    expect(requests[0]).toMatchObject({ status: 'SETTLED', result: { payload: { text: '{"title":"Intro"}', providerCalls: 1 } } });
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState]))
      .toEqual([['COUNT_TOKENS', 'SETTLED'], ['GENERATE', 'SETTLED']]);
    expect(usage.length).toBeGreaterThan(0);
    expect(usage.every(row => row.reservedUsdMicros === 0n && row.actualUsdMicros === generation.observedUsdMicros)).toBe(true);
    expect(transport.countTokens).toHaveBeenCalledOnce();
    expect(transport.generate).toHaveBeenCalledOnce();
    expect(resultWriteAttempts).toBe(2);
  });

  it('shares one provider deadline and reserves settlement time inside the caller deadline', async () => {
    const { service, transport } = setup();
    const now = Date.now();
    vi.spyOn(service as any, 'now').mockReturnValue(now);
    const body = { ...request(), deadlineAt: new Date(now + 60_000).toISOString() };

    await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    const countDeadline = transport.countTokens.mock.calls[0]?.[2] as number;
    const generateDeadline = transport.generate.mock.calls[0]?.[2] as number;
    expect(countDeadline).toBe(generateDeadline);
    expect(countDeadline).toBe(now + 28_000);
  });

  it('keeps trace correlation out of idempotency while preserving the settled request', async () => {
    const { service, transport } = setup();
    const base = request();
    const body = { ...base, provenance: { ...base.provenance, traceId: 'trace-first' } } as any;
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', { ...body,
      provenance: { ...body.provenance, traceId: 'trace-replay' } }, ['ai:metadata:generate']);

    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledOnce();
    expect(transport.generate).toHaveBeenCalledOnce();
  });

  it('persists only allowlisted origin diagnostics and request correlation after an unknown transport outcome', async () => {
    const { service, attempts } = setup({ generate: async () => {
      throw new GeminiProviderError('GENERATE', undefined, undefined, 'TRANSPORT_FAILURE', undefined, [], undefined, 'ECONNRESET');
    } });
    const base = request();
    const body = { ...base, provenance: { ...base.provenance, traceId: 'trace-safe-1' } } as any;
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === 'GENERATE')!;

    expect(attempt.outcome).toMatch(/^GENERATE_TRANSPORT_FAILURE_UNKNOWN\|ORIGIN=NETWORK\|HOP=AI_GEMINI_TRANSPORT\|HTTP=NONE\|NETWORK=ECONNRESET\|ABORT=NONE\|ELAPSED_MS=\d+\|REMAINING_MS=\d+\|REQUEST_ID=[0-9a-f-]+\|ATTEMPT_ID=[0-9a-f-]+\|TRACE_ID=trace-safe-1\|CERTAINTY=UNKNOWN$/u);
    expect(attempt.outcome).not.toContain('raw');
    expect((await service.getUsageProjection('course-service', body.requestId)).dispatchCertainty).toBe('UNKNOWN');
  });

  it('keeps terminal request uncertainty separate from a confirmed pre-send deadline', async () => {
    const { service, attempts, transport } = setup({ countTokens: async () => {
      throw new GeminiProviderError('COUNT_TOKENS', undefined, undefined, 'LOCAL_DEADLINE_EXCEEDED', undefined, [], undefined, undefined, 'NOT_SENT');
    } });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === 'COUNT_TOKENS')!;

    expect(result.status).toBe('UNKNOWN');
    expect(result.harness?.dispatchCertainty).toBe('NOT_SENT');
    expect(attempt.dispatchState).toBe('UNKNOWN');
    expect(attempt.outcome).toMatch(new RegExp(`^COUNT_TOKENS_LOCAL_DEADLINE_EXCEEDED_UNKNOWN\\|ORIGIN=LOCAL_RUNTIME\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=NONE\\|NETWORK=NONE\\|ABORT=LOCAL_DEADLINE_EXCEEDED\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${attempt.attemptId}\\|CERTAINTY=NOT_SENT$`, 'u'));
    expect(await service.getUsageProjection('course-service', body.requestId)).toMatchObject({ dispatchCertainty: 'NOT_SENT', generateDispatchState: 'NOT_SENT', physicalPhases: [] });
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it.each([
    ['malformed response', 'MALFORMED_RESPONSE', 'GEMINI'],
    ['local response byte cap', 'RESPONSE_TOO_LARGE', 'LOCAL_RUNTIME'],
  ] as const)('preserves HTTP-200 origin and SENT certainty for %s', async (_label, category, origin) => {
    const { service, attempts } = setup({ generate: async () => {
      throw new GeminiProviderError('GENERATE', 200, undefined, category, undefined, [], undefined, undefined, 'SENT');
    } });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const projection = await service.getUsageProjection('course-service', body.requestId);
    const attempt = attempts.find(value => value.phase === 'GENERATE')!;

    expect(result).toMatchObject({ status: 'UNKNOWN', harness: { state: 'UNKNOWN', resultStatus: 'UNKNOWN', dispatchCertainty: 'SENT' } });
    expect(attempt.dispatchState).toBe('UNKNOWN');
    expect(attempt.outcome).toMatch(new RegExp(`^GENERATE_${category}_200\\|ORIGIN=${origin}\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=200\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${attempt.attemptId}\\|CERTAINTY=SENT$`, 'u'));
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT', generateDispatchState: 'SENT',
      providerFailure: { phase: 'GENERATE', category, providerStatus: 200 } });
  });

  it('records SENT certainty when COUNT_TOKENS returns before its durable settlement fails', async () => {
    const { service, attempts, prisma, transport } = setup();
    const updateMany = prisma.aiProviderAttempt.updateMany.getMockImplementation()!;
    prisma.aiProviderAttempt.updateMany.mockImplementation(async (args: any) => {
      const attempt = attempts.find((value: any) => value.id === args.where.id);
      if (attempt?.phase === 'COUNT_TOKENS' && args.data.dispatchState === 'SETTLED') throw new Error('local persistence failure');
      return updateMany(args);
    });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === 'COUNT_TOKENS')!;

    expect(result.status).toBe('UNKNOWN');
    expect(result.harness?.dispatchCertainty).toBe('SENT');
    expect(attempt.dispatchState).toBe('UNKNOWN');
    expect(attempt.outcome).toMatch(new RegExp(`^COUNT_TOKENS_UNKNOWN\\|ORIGIN=AI_SERVICE\\|HOP=AI_CAPABILITY_SERVICE\\|HTTP=NONE\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${attempt.attemptId}\\|CERTAINTY=SENT$`, 'u'));
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('keeps a received GENERATE response SENT when actual usage exceeds its reservation', async () => {
    const { service, profiles, attempts, transport } = setup();
    profiles.extract.mockReturnValue({ result: { text: 'bounded result' }, usage: { inputTokens: 5, outputTokens: 1_000_000 },
      responseHash: 'b'.repeat(64) } as any);
    const base = request();
    const body = { ...base, provenance: { ...base.provenance, traceId: 'trace-over-reservation' } } as any;

    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === 'GENERATE')!;
    const projection = await service.getUsageProjection('course-service', body.requestId);

    expect(result).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME',
      harness: { state: 'UNKNOWN', resultStatus: 'UNKNOWN', dispatchCertainty: 'SENT' } });
    expect(replay).toEqual(result);
    expect(attempt.dispatchState).toBe('UNKNOWN');
    expect(attempt.outcome).toMatch(new RegExp(`^OVER_RESERVATION\\|ORIGIN=LOCAL_RUNTIME\\|HOP=AI_CAPABILITY_SERVICE\\|HTTP=NONE\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${attempt.attemptId}\\|TRACE_ID=trace-over-reservation\\|CERTAINTY=SENT$`, 'u'));
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT', generateDispatchState: 'SENT' });
    expect(transport.countTokens).toHaveBeenCalledOnce();
    expect(transport.generate).toHaveBeenCalledOnce();
  });

  it.each(['COUNT_TOKENS', 'GENERATE'] as const)('records NOT_SENT if the %s dispatch marker fails before wire dispatch', async phase => {
    const { service, attempts, prisma, transport, usage, wire } = setup();
    const updateMany = prisma.aiProviderAttempt.updateMany.getMockImplementation()!;
    prisma.aiProviderAttempt.updateMany.mockImplementation(async (args: any) => {
      const attempt = attempts.find((value: any) => value.id === args.where.id);
      if (attempt?.phase === phase && args.data.dispatchState === 'DISPATCHING') throw new Error('dispatch marker failed');
      return updateMany(args);
    });
    const body = request();

    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === phase)!;
    const projection = await service.getUsageProjection('course-service', body.requestId);

    expect(result).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE' });
    expect(replay).toEqual(result);
    expect(attempt.dispatchState).toBe('NOT_SENT');
    expect(attempt.outcome).toMatch(new RegExp(`^${phase}_DISPATCH_MARKER_FAILED\\|ORIGIN=AI_SERVICE\\|HOP=AI_CAPABILITY_SERVICE\\|HTTP=NONE\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${attempt.attemptId}\\|CERTAINTY=NOT_SENT$`, 'u'));
    expect(projection.generateDispatchState).toBe(phase === 'GENERATE' ? 'NOT_SENT' : 'NOT_SENT');
    if (phase === 'COUNT_TOKENS') {
      expect(result.harness?.dispatchCertainty).toBe('NOT_SENT');
      expect(wire.countTokens).not.toHaveBeenCalled();
      expect(wire.generate).not.toHaveBeenCalled();
    } else {
      expect(projection.dispatchCertainty).toBe('SENT');
      expect(wire.countTokens).toHaveBeenCalledOnce();
      expect(wire.generate).not.toHaveBeenCalled();
      expect(usage.every(row => row.reservedUsdMicros === 0n)).toBe(true);
    }
  });

  it('keeps count UNKNOWN distinct from a generation attempt that was NOT_SENT', async () => {
    const { service, transport, attempts } = setup({ countTokens: async () => { throw new Error('network'); } });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(result).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' });
    expect(result.harness?.dispatchCertainty).toBe('UNKNOWN');
    expect((await service.getUsageProjection('course-service', body.requestId)).dispatchCertainty).toBe('UNKNOWN');
    expect(transport.generate).not.toHaveBeenCalled();
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'UNKNOWN'], ['GENERATE', 'NOT_SENT']]);
  });

  it.each(['COUNT_TOKENS', 'GENERATE'] as const)('keeps safe provider schema paths in internal diagnostics only (%s)', async phase => {
    const safePath = 'tools[0].functionDeclarations[0].parameters.properties.calls';
    const failure = async () => { throw new GeminiProviderError(phase, 400, undefined, 'BAD_REQUEST', 'INVALID_ARGUMENT', [safePath], 'SCHEMA_FIELD_SEMANTICS'); };
    const { service, attempts, transport, requests, usage } = setup(phase === 'COUNT_TOKENS' ? { countTokens: failure } : { generate: failure });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const projection = await service.getUsageProjection('course-service', body.requestId);

    expect(await service.submitCapability('course-service', body, ['ai:metadata:generate'])).toEqual(result);
    expect(requests).toHaveLength(1);
    expect(transport.countTokens).toHaveBeenCalledOnce();
    if (phase === 'GENERATE') expect(usage.some(row => row.reservedUsdMicros > 0n)).toBe(true);
    expect(usage.every(row => row.actualUsdMicros === 0n)).toBe(true);

    expect(result.status).toBe('FAILED');
    expect(result.harness?.dispatchCertainty).toBe('SENT');
    if (phase === 'COUNT_TOKENS') expect(transport.generate).not.toHaveBeenCalled();
    else expect(transport.generate).toHaveBeenCalledOnce();
    const failedAttempt = attempts.find(attempt => attempt.phase === phase);
    expect(failedAttempt?.dispatchState).toBe('UNKNOWN');
    const escapedPath = safePath.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    expect(failedAttempt?.outcome).toMatch(new RegExp(`^${phase}_BAD_REQUEST_400\\|FIELDS=${escapedPath}\\|DIAG=SCHEMA_FIELD_SEMANTICS\\|ORIGIN=GEMINI\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=400\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${failedAttempt?.attemptId}\\|CERTAINTY=SENT$`, 'u'));
    expect(projection.providerFailure).toMatchObject({ phase, category: 'BAD_REQUEST', providerStatus: 400 });
    expect(projection.dispatchCertainty).toBe('SENT');
    expect(JSON.stringify(projection)).not.toContain('functionDeclarations');
    expect(JSON.stringify(projection)).not.toContain('SCHEMA_FIELD_SEMANTICS');
    expect(JSON.stringify(result)).not.toContain('functionDeclarations');
    expect(JSON.stringify(result)).not.toContain('SCHEMA_FIELD_SEMANTICS');
  });

  it('builds a consistent serialized Operator GenerateContent request for Gemini 3', () => {
    const prepared = new AiProviderRegistry().prepare(operatorOwnedEditRequest(), {
      ...profile('synthetic-project'), policyVersion: 'policy-v1', thinkingLevel: 'MINIMAL',
    } as any);
    const body = JSON.parse(prepared.generationBody) as any;
    const declarations = body.tools.flatMap((tool: any) => tool.functionDeclarations);
    const names = declarations.map((declaration: any) => declaration.name);
    const allowed = body.toolConfig.functionCallingConfig.allowedFunctionNames;

    expect(body.tools).toHaveLength(1);
    expect(names).toEqual(['prepare_remove_placements', 'ask_user', 'reply_to_user', 'stop_operator']);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(names)).toEqual(new Set(allowed));
    expect(body.toolConfig.functionCallingConfig.mode).toBe('ANY');
    expect(body.generationConfig).toEqual({ maxOutputTokens: 128, thinkingConfig: { thinkingLevel: 'MINIMAL' } });
    expect(body.generationConfig.thinkingConfig).not.toHaveProperty('thinkingBudget');
    expect(declarations.every((declaration: any) => declaration.parameters && !declaration.parametersJsonSchema)).toBe(true);
    expect(Buffer.byteLength(prepared.generationBody)).toBeLessThanOrEqual(profile('synthetic-project').maxPromptBytes);
  });

  it.each([
    { name: 'ask_user', args: { question: 'Ban muon hoc SQL cho cong viec nao?' },
      decision: { kind: 'ask', question: 'Ban muon hoc SQL cho cong viec nao?' } },
    { name: 'present_candidate', args: { candidateId: 'fresh-candidate', reasonClaims: [{ text: 'Fits SQL', sourceRefs: ['ref-sql'] }] },
      decision: { kind: 'present', candidateId: 'fresh-candidate', reasonClaims: [{ text: 'Fits SQL', sourceRefs: ['ref-sql'] }] } },
  ])('composes Operator $name through the registry, capability journal and decision adapter offline', async ({ name, args, decision }) => {
    const { profiles, prisma, quota, requests, attempts } = setup();
    const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith(':countTokens') ? { totalTokens: 5 } : {
      candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name, args } }] } }],
      usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3, totalTokenCount: 8 },
    }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);
    const service = new AiCapabilityService(prisma, profiles as any, quota as any, transport);
    const registry = new AiProviderRegistry();
    profiles.prepare.mockImplementation(registry.prepare.bind(registry));
    profiles.extract.mockImplementation(registry.extract.bind(registry));
    const taskId = randomUUID();
    const requestId = randomUUID();
    const selected = profile('project-test');
    const result = await new AiDecisionProvider(service).decide({ actorId: 'operator-owner-1', reviewedGoal: 'Learn SQL',
      checkpoint: { currentProposal: { candidateId: 'fresh-candidate' } }, toolSchemas: [{ name }], sourceRefs: [],
      policyVersion: selected.policyVersion, requestId, taskId, taskRevision: 1,
      profileVersion: selected.profileVersion, termsVersion: selected.termsVersion });

    expect(result.decision).toEqual(decision);
    expect((await service.getCapabilityRequest('ai-service', 'operator-decision', requestId, ['ai:operator:use'])).result?.decision)
      .toEqual(decision);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ requestId, status: 'SETTLED', projectId: 'project-test' });
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([
      ['COUNT_TOKENS', 'SETTLED'], ['GENERATE', 'SETTLED'],
    ]);
    expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname.split(':')[1])).toEqual(['countTokens', 'generateContent']);
    expect(JSON.parse(profiles.prepare.mock.results[0].value.generationBody).tools[0].functionDeclarations)
      .toEqual([expect.objectContaining({ name, parameters: expect.any(Object) })]);
  });

  it('persists only allowlisted Google status and serialized request-shape metadata for provider failures', async () => {
    const shape = { bodyBytes: 1_024, toolCount: 1, functionDeclarationCount: 8, duplicateFunctionNames: false,
      allowedFunctionNamesMatch: true, allowedFunctionNameCount: 8, functionCallingMode: 'ANY' as const,
      schemaBytes: 768, anyOfCount: 0, parameterSchemaConflictCount: 0, thinkingConfigConflict: false,
      maxOutputTokens: 2_000, thinkingLevel: 'MINIMAL' as const };
    const { service, attempts } = setup({ generate: async () => {
      throw new GeminiProviderError('GENERATE', 400, undefined, 'BAD_REQUEST', 'INVALID_ARGUMENT', [], 'OTHER_REDACTED',
        undefined, 'SENT', 'INVALID_ARGUMENT', shape);
    } });

    const result = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);
    const outcome = attempts.find(({ phase }) => phase === 'GENERATE')?.outcome as string;

    expect(result.harness?.dispatchCertainty).toBe('SENT');
    expect(outcome).toContain('|DIAG=OTHER_REDACTED|GOOGLE_STATUS=INVALID_ARGUMENT');
    expect(outcome).toContain('|SHAPE_BYTES=1024|SHAPE_TOOLS=1|SHAPE_DECLARATIONS=8|SHAPE_DUPLICATE_NAMES=false');
    expect(outcome).toContain('|SHAPE_ALLOWED_MATCH=true|SHAPE_ALLOWED_NAMES=8|SHAPE_CALLING_MODE=ANY');
    expect(outcome).toContain('|SHAPE_PARAMETER_CONFLICTS=0|SHAPE_THINKING_CONFLICT=false|SHAPE_MAX_OUTPUT_TOKENS=2000|SHAPE_THINKING_LEVEL=MINIMAL');
    expect(outcome).not.toContain('search_skills');
    expect(outcome).not.toContain('private');
  });

  it('classifies a received COUNT_TOKENS quota rejection without retrying or refunding its reservation', async () => {
    const { service, transport, attempts, quota, requests } = setup({
      countTokens: async () => { throw new GeminiProviderError('COUNT_TOKENS', 429, 30_000, 'DAILY_QUOTA_EXCEEDED', 'RESOURCE_EXHAUSTED'); },
    });
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });
    expect(first.harness?.availability).toBe('QUOTA_EXCEEDED');
    expect(replay).toEqual(first);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).not.toHaveBeenCalled();
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['COUNT_TOKENS', 'UNKNOWN'], ['GENERATE', 'NOT_SENT']]);
    expect(attempts[0]).toMatchObject({ outcome: expect.stringMatching(/^COUNT_TOKENS_DAILY_QUOTA_EXCEEDED_429\|COOLDOWN_UNTIL_\d+\|ORIGIN=GEMINI\|/u), reservationId: attempts[0].attemptId });
    expect(quota.recordCooldown).toHaveBeenCalledTimes(1);
    expect(requests[0]).toMatchObject({ status: 'FAILED', result: { reason: 'QUOTA_EXCEEDED' } });
  });

  it.each([500, 503])('applies passive pair cooldown after HTTP %s without retrying the original request', async status => {
    const { service, transport, attempts, quota, requests } = setup({ generate: async () => {
      throw new GeminiProviderError('GENERATE', status, undefined, 'TRANSIENT_SERVER_ERROR');
    } });
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ status: 'UNKNOWN', reason: 'UNAVAILABLE',
      harness: { state: 'UNKNOWN', dispatchCertainty: 'SENT', resultStatus: 'UNKNOWN' } });
    expect(replay).toEqual(first);
    expect(transport.generate).toHaveBeenCalledOnce();
    expect(requests).toHaveLength(1);
    expect(quota.reserveCall).toHaveBeenCalledTimes(2);
    expect(quota.recordCooldown).toHaveBeenCalledWith('project-test', 'gemini-3.5-flash-lite', expect.any(Number), 30_000, undefined);
    const outcome = attempts.find(attempt => attempt.phase === 'GENERATE')?.outcome as string;
    expect(outcome).toMatch(new RegExp(`^GENERATE_TRANSIENT_SERVER_ERROR_${status}\\|COOLDOWN_UNTIL=\\d+\\|ORIGIN=GEMINI\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=${status}\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${body.requestId}\\|ATTEMPT_ID=${attempts.find(attempt => attempt.phase === 'GENERATE')?.attemptId}\\|CERTAINTY=SENT$`, 'u'));
    const projection = await service.getUsageProjection('course-service', body.requestId);
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT', generateDispatchState: 'SENT' });
  });

  it('retries one quota-store dependency failure only before provider dispatch with the same attempt and pin', async () => {
    const { service, quota, attempts, transport } = setup({ reserve: vi.fn()
      .mockRejectedValueOnce(new GeminiQuotaStoreUnavailableError())
      .mockResolvedValueOnce({ reserved: true }).mockResolvedValue({ reserved: true }) });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const body = request();
      const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

      expect(result.status).toBe('SETTLED');
      expect(quota.reserveCall).toHaveBeenCalledTimes(3);
      const admissions = quota.reserveCall.mock.calls.map(([admission]) => admission);
      expect(admissions[0]?.attemptId).toBe(admissions[1]?.attemptId);
      expect(admissions[2]?.attemptId).not.toBe(admissions[0]?.attemptId);
      expect(admissions.map(admission => [admission.projectId, admission.model])).toEqual([
        ['project-test', 'gemini-3.5-flash-lite'], ['project-test', 'gemini-3.5-flash-lite'], ['project-test', 'gemini-3.5-flash-lite'],
      ]);
      expect(attempts.filter(attempt => attempt.phase === 'COUNT_TOKENS')).toHaveLength(1);
      expect(transport.countTokens).toHaveBeenCalledOnce();
      expect(transport.generate).toHaveBeenCalledOnce();
    } finally {
      random.mockRestore();
    }
  });

  it.each([
    [404, 'UNKNOWN', 'UNAVAILABLE'],
    [402, 'PRECONDITION_FAILED', 'POLICY_DENIED'],
    [400, 'BAD_REQUEST', 'INVALID_INPUT'],
    [403, 'AUTH_FAILED', 'FORBIDDEN'],
  ] as const)('records a received generation HTTP %s rejection as failed without redispatch or refund', async (status, category, reason) => {
    const { service, transport, attempts } = setup({ generate: async () => {
      throw new GeminiProviderError('GENERATE', status, undefined, category);
    } });
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    expect(first).toMatchObject({ status: 'FAILED', reason, harness: {
      availability: reason === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE',
      dispatchCertainty: 'SENT',
    } });
    expect(await service.submitCapability('course-service', body, ['ai:metadata:generate'])).toEqual(first);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts[1]).toMatchObject({ dispatchState: 'UNKNOWN', reservationId: attempts[1].attemptId });
  });

  it('denies quota before countTokens or generation reaches the provider', async () => {
    const { service, transport, quota } = setup({ reserve: async () => ({ reserved: false, reason: 'RPD_EXCEEDED' }) });
    const result = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);

    expect(result).toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });
    expect(quota.reserveCall).toHaveBeenCalledTimes(1);
    expect(transport.countTokens).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('rejects an invalid body hash before persisting a request', async () => {
    const { service, requests, transport } = setup();
    const body = request();

    await expect(service.submitCapability('course-service', { ...body, inputHash: 'b'.repeat(64) }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    expect(requests).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it('rejects missing capability scopes and non-general data before any attempt exists', async () => {
    const { service, requests, attempts, transport } = setup();
    const body = request();

    await expect(service.submitCapability('course-service', body, [])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(service.submitCapability('course-service', { ...body, dataPolicy: 'LOCAL_ONLY' }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(requests).toHaveLength(0);
    expect(attempts).toHaveLength(0);
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it.each(['companion.generation.v1', 'companion.read.v1'] as const)(
    'rejects a MY_ROADMAP-derived passage under GENERAL before provider dispatch (%s)', async (inputSchema) => {
      const { service } = setup();
      const ref = { kind: 'MY_ROADMAP', id: randomUUID() };
      const passage = { refId: randomUUID(), target: { kind: 'CONTEXT', ref, fingerprint: 'a'.repeat(64) },
        locator: 'my_roadmap.summary', text: 'Private roadmap details', contentHash: 'b'.repeat(64),
        retrievedAt: new Date().toISOString(), access: 'PUBLIC', providerUseEligible: true };
      let body: AiCapabilityRequest;
      if (inputSchema === 'companion.read.v1') {
        const read = companionReadRequest();
        const input = structuredClone(read.input) as any;
        input.generation.passages = [passage];
        input.generation.retrievalReason = 'MATCH';
        input.observations = [];
        body = { ...read, resource: { kind: 'COMPANION_TURN', id: 'turn-1' },
          provenance: { ...read.provenance, actorId: 'operator-owner-1', conversationId: 'conversation-1', turnId: 'turn-1' },
          dataPolicy: 'GENERAL', input, inputHash: serviceBodyHash(input) };
      } else {
        const input = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain my roadmap',
          messages: [], passages: [passage], retrievalReason: 'MATCH' as const };
        const requestId = randomUUID();
        body = { ...request(), requestId, purpose: 'companion-text', resource: { kind: 'COMPANION_TURN', id: 'turn-1' },
          provenance: { source: 'SYSTEM', requestId, actorId: 'operator-owner-1', conversationId: 'conversation-1', turnId: 'turn-1' }, inputSchema, dataPolicy: 'GENERAL', input,
          inputHash: serviceBodyHash(input) };
      }

      expect(() => (service as any).assertDataPolicy('ai-service', body))
        .toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    });

  it('admits owner-scoped READ only for the actor-bound Companion projection and schema', async () => {
    const { service, prisma, requests, attempts, transport } = setup();
    const valid = companionReadRequest();
    const conversationId = valid.provenance.conversationId!;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });

    await expect(service.submitCapability('ai-service', valid, ['ai:companion:use'])).resolves.toMatchObject({ status: 'SETTLED' });

    const invalidRequests = [
      { ...companionReadRequest(), purpose: 'creator-metadata' as const },
      { ...companionReadRequest(), inputSchema: 'companion.generation.v1' },
      { ...companionReadRequest(), dataPolicy: 'GENERAL' as const },
      { ...companionReadRequest(), input: { ...valid.input, observations: [] }, inputHash: serviceBodyHash({ ...valid.input, observations: [] }) },
      (() => {
        const body = companionReadRequest();
        const input = structuredClone(body.input) as any;
        input.observations[0].page = { ...input.observations[0].page, status: 'OK', complete: true,
          data: [{ id: randomUUID(), type: 'MY_ROADMAP', scope: 'OWNED', title: 'Backend', status: 'ACTIVE', revisionOrFingerprint: 1,
            matchedItems: [], privateNote: 'must not reach the provider' }],
          provenance: { ...input.observations[0].page.provenance, entityRefs: [{ kind: 'MY_ROADMAP', id: randomUUID() }] } };
        return { ...body, input, inputHash: serviceBodyHash(input) };
      })(),
      (() => {
        const body = companionReadRequest();
        const input = structuredClone(body.input) as any;
        input.observations[0].page.provenance.exportDisposition = 'LOCAL_ONLY';
        return { ...body, input, inputHash: serviceBodyHash(input) };
      })(),
    ];
    for (const [index, body] of invalidRequests.entries()) {
      try {
        await service.submitCapability('ai-service', body as AiCapabilityRequest, ['ai:companion:use']);
        throw new Error(`invalid owner-read case ${index} unexpectedly passed`);
      } catch (error) {
        if (!(error instanceof Error) || !('code' in error) || error.code !== 'FORBIDDEN') {
          throw new Error(`invalid owner-read case ${index} returned ${String((error as any)?.code ?? 'no-code')}`);
        }
      }
    }
    const wrongActor = companionReadRequest();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1',
      conversationId: wrongActor.provenance.conversationId, conversation: { ownerId: 'learner-1' } });
    wrongActor.provenance.actorId = 'another-learner';
    await expect(service.submitCapability('ai-service', wrongActor, ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(service.submitCapability('learning-service', companionReadRequest(), ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(requests).toHaveLength(1);
    expect(attempts).toHaveLength(2);
    expect(transport.countTokens).toHaveBeenCalledTimes(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('admits only the exact actor-bound Operator edit projection and rejects incomplete placement writes', () => {
    const service = setup().service as any;
    const valid = operatorOwnedEditRequest();
    expect(() => service.assertDataPolicy('ai-service', valid)).not.toThrow();

    const unexecutablePresentation = structuredClone(valid) as any;
    unexecutablePresentation.input.toolSchemas.splice(1, 0, { name: 'present_candidate' });
    unexecutablePresentation.inputHash = serviceBodyHash(unexecutablePresentation.input);
    expect(() => service.assertDataPolicy('ai-service', unexecutablePresentation)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));

    expect(() => service.assertDataPolicy('ai-service', { ...valid, dataPolicy: 'GENERAL' }))
      .toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const privatePlacement = structuredClone(valid) as any;
    privatePlacement.input.checkpoint.observations[0].observation.data.placements[0].privateNote = 'must not reach the provider';
    privatePlacement.inputHash = serviceBodyHash(privatePlacement.input);
    expect(() => service.assertDataPolicy('ai-service', privatePlacement)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));

    const incomplete = structuredClone(valid) as any;
    incomplete.input.checkpoint.observations[0].observation.truncated = true;
    incomplete.input.checkpoint.observations[0].observation.data.complete = false;
    incomplete.input.checkpoint.observations[0].observation.data.omissions = 1;
    incomplete.inputHash = serviceBodyHash(incomplete.input);
    expect(() => service.assertDataPolicy('ai-service', incomplete)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('R01: initializes a verified cutover pool baseline in the durable authority checkpoint', async () => {
    const { service, prisma } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'FROZEN', quotaCheckpoint: { version: 1, pools: {} } });
    const result = await service.initializePoolBaseline('project-test', 'gemini-3.5-flash-lite', 'CUTOVER', {
      dayRequests: 10,
      minuteRequests: 2,
      minuteTokens: 500,
    });

    expect(result).toMatchObject({
      source: 'CUTOVER',
      generation: 2,
    });
    expect(prisma.aiRuntimeAuthority.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'ai' },
      data: expect.objectContaining({
        generation: 2,
        quotaCheckpoint: expect.objectContaining({
          pools: expect.objectContaining({
            [result.pool]: expect.objectContaining({
              source: 'CUTOVER',
              dayRequests: 10,
              minuteRequests: 2,
              minuteTokens: 500,
            }),
          }),
        }),
      }),
    }));
  });

  it('initializes a configured shared bucket only through the existing frozen cutover fence', async () => {
    const { prisma, quota, transport } = setup();
    const modelPolicy = { 'gemini-3.5-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 } };
    const eligibility = { 'gemini-3.5-flash-lite': { capabilities: ['COMPANION_READ'], state: 'QUALIFICATION_ONLY',
      qualificationVersion: 'fixture-v1', bucketId: 'shared-flash' } };
    const route = JSON.stringify([
      { projectId: 'project-test', apiKeyEnv: 'GEMINI_API_KEY', verified: true, authorized: true,
        freeTier: true, enabled: true, modelLimits: modelPolicy, agentModelEligibility: eligibility },
      { projectId: 'project-secondary', apiKeyEnv: 'GEMINI_API_KEY_2', verified: true, authorized: true,
        freeTier: true, enabled: true, modelLimits: modelPolicy, agentModelEligibility: eligibility },
    ]);
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_AI_HYDROGEN_ROUTING', 'false');
    vi.stubEnv('NEXEDU_GEMINI_PROJECTS_JSON', route);
    vi.stubEnv('GEMINI_API_KEY', 'not-a-real-key');
    vi.stubEnv('GEMINI_API_KEY_2', 'not-a-real-key-2');
    vi.stubEnv('CACHE_REDIS_URL', 'redis://localhost:6379');
    vi.stubEnv('NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED', 'true');
    try {
      const registry = new AiProviderRegistry();
      const routingProfiles = registry.getAgentRoutingProfiles(true);
      expect(routingProfiles).toContainEqual(expect.objectContaining({ configured: true, projectId: 'project-test', model: 'gemini-3.5-flash-lite',
        eligibilityState: 'QUALIFICATION_ONLY', qualificationVersion: 'fixture-v1', quotaBucketId: 'shared-flash', agentRoutingEnabled: true }));
      const service = new AiCapabilityService(prisma, registry, quota as any, transport as any, () => Date.now());
      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'FROZEN', quotaCheckpoint: { version: 1, pools: {} } });
      const result = await service.initializePoolBaseline('project-test', 'gemini-3.5-flash-lite', 'CUTOVER',
        { dayRequests: 10, minuteRequests: 2, minuteTokens: 500 }, 'shared-flash');
      expect(result.pool).toBe(geminiQuotaPoolKey('project-test', 'shared-flash'));
      await expect(service.initializePoolBaseline('project-test', 'gemini-3.5-flash-lite', 'CUTOVER',
        { dayRequests: 10, minuteRequests: 2, minuteTokens: 500 }, 'not-configured')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    } finally { vi.unstubAllEnvs(); }
  });

  it('refuses to initialize a cutover baseline without verified counters instead of defaulting them to zero', async () => {
    const { service, prisma } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'FROZEN', quotaCheckpoint: { version: 1, pools: {} } });

    await expect(service.initializePoolBaseline('project-test', 'gemini-3.5-flash-lite', 'CUTOVER' as any))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });

    expect(prisma.aiRuntimeAuthority.update).not.toHaveBeenCalled();
  });

  it('derives a journal baseline from current-day attempts only with the exclusive-use attestation', async () => {
    const { service, prisma, attempts } = setup();
    const candidates = [profile('project-a'), profile('project-b')];
    (service as any).registry.getCapabilityCandidates = vi.fn(() => candidates);
    const window = geminiQuotaWindow(Date.now());
    const pool = geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite');
    attempts.push(
      { quotaPool: pool, quotaPacificDay: window.pacificDay, quotaMinuteWindow: BigInt(window.minuteWindow), phase: 'COUNT_TOKENS',
        dispatchState: 'SETTLED', outcome: 'COUNTED', reservedInputTokens: null },
      { quotaPool: pool, quotaPacificDay: window.pacificDay, quotaMinuteWindow: BigInt(window.minuteWindow), phase: 'GENERATE',
        dispatchState: 'UNKNOWN', outcome: 'GENERATE_UNKNOWN', reservedInputTokens: 17 },
      { quotaPool: pool, quotaPacificDay: window.pacificDay, quotaMinuteWindow: BigInt(window.minuteWindow - 1), phase: 'GENERATE',
        dispatchState: 'SETTLED', outcome: 'SETTLED', reservedInputTokens: 25 },
    );

    const result = await service.initializePoolBaselineFromJournal('project-b', 'gemini-3.5-flash-lite', 'PO_EXCLUSIVE_NEXEDU_USAGE');

    expect(result).toMatchObject({ source: 'JOURNAL', dayRequests: 3, minuteRequests: 2, minuteTokens: 17, generation: 2 });
    expect(prisma.aiRuntimeAuthority.updateMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: 'ai', generation: 1, state: 'ACTIVE' }, data: { state: 'FROZEN' },
    }));
    expect(prisma.aiRuntimeAuthority.updateMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { id: 'ai', generation: 1, state: 'FROZEN' }, data: expect.objectContaining({ state: 'ACTIVE', generation: 2,
        quotaCheckpoint: expect.objectContaining({ pools: expect.objectContaining({ [pool]: expect.objectContaining({
          source: 'JOURNAL', exclusiveUseAttestation: 'PO_EXCLUSIVE_NEXEDU_USAGE', dayRequests: 3,
          minuteRequests: 2, minuteTokens: 17,
        }) }) }) }),
    }));
  });

  it('does not cut over a journal baseline while any provider request is still active', async () => {
    const { service, prisma } = setup();
    (service as any).registry.getCapabilityCandidates = vi.fn(() => [profile('project-a'), profile('project-b')]);
    prisma.aiProviderRequest.findFirst.mockResolvedValue({ id: 'active-request' });

    await expect(service.initializePoolBaselineFromJournal('project-b', 'gemini-3.5-flash-lite', 'PO_EXCLUSIVE_NEXEDU_USAGE'))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    expect(prisma.aiRuntimeAuthority.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.aiProviderAttempt.findMany).not.toHaveBeenCalled();
  });

  it('does not overwrite an existing same-day HOLD during journal onboarding', async () => {
    const { service, prisma } = setup();
    (service as any).registry.getCapabilityCandidates = vi.fn(() => [profile('project-a'), profile('project-b')]);
    const window = geminiQuotaWindow(Date.now());
    const pool = geminiQuotaPoolKey('project-b', 'gemini-3.5-flash-lite');
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: { version: 1, pools: {
      [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0, minuteRequests: 0,
        minuteTokens: 0, source: 'HOLD', generation: 1, capturedAt: new Date().toISOString() },
    } } });

    await expect(service.initializePoolBaselineFromJournal('project-b', 'gemini-3.5-flash-lite', 'PO_EXCLUSIVE_NEXEDU_USAGE'))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    expect(prisma.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.findMany).not.toHaveBeenCalled();
  });

  it('requires the central writer to be frozen before cutting over provider quota baselines', async () => {
    const { service, prisma } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: { version: 1, pools: {} } });

    await expect(service.initializePoolBaseline('project-test', 'gemini-3.5-flash-lite', 'CUTOVER', {
      dayRequests: 10, minuteRequests: 2, minuteTokens: 500,
    })).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    expect(prisma.aiRuntimeAuthority.update).not.toHaveBeenCalled();
  });

  it('does not replace a current-day cutover checkpoint with a second baseline', async () => {
    const { service, prisma } = setup();
    const pool = geminiQuotaPoolKey('project-test', 'gemini-3.5-flash-lite');
    const window = geminiQuotaWindow(Date.now());
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 2, state: 'FROZEN', quotaCheckpoint: { version: 1, pools: {
      [pool]: { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 10, minuteRequests: 2,
        minuteTokens: 500, source: 'CUTOVER', generation: 2, capturedAt: new Date().toISOString() },
    } } });

    await expect(service.initializePoolBaseline('project-test', 'gemini-3.5-flash-lite', 'CUTOVER', {
      dayRequests: 20, minuteRequests: 4, minuteTokens: 1_000,
    })).rejects.toMatchObject({ code: 'INVALID_INPUT' });

    expect(prisma.aiRuntimeAuthority.update).not.toHaveBeenCalled();
  });

  it('R06: maps Redis store failures to UNAVAILABLE instead of QUOTA_EXCEEDED', async () => {
    const { service, quota, transport } = setup({
      reserve: async () => { throw new GeminiQuotaStoreUnavailableError(); },
    });

    const result = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);
    expect(result).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE' });
    expect(transport.countTokens).not.toHaveBeenCalled();
  });

  it('produces exact arm-isolated countTokensBody and generationBody hashes for B0, P, Q, and PQ and remains inert without qualification runtime', async () => {
    const registry = new AiProviderRegistry();
    const actorId = 'nexedu-canonical-student-free';
    const taskId = randomUUID();
    const baseProfile = {
      capability: 'operator-decision' as const, enabled: true, configured: true, provider: 'gemini' as const,
      model: 'gemini-3.5-flash-lite', projectId: 'project-test', apiKey: 'test-key', routeVersion: 'route-v1',
      profileVersion: 'part2-gemini-free-v1', termsVersion: 'terms-v1', policyVersion: 'policy-v1',
      requiredScope: 'ai:operator:use', timeoutMs: 30_000, maxPromptBytes: 48_000, maxSchemaBytes: 16_000,
      maxInputTokens: 1_000_000, maxOutputTokens: 2_000, freeTier: true,
      limits: { rpm: 10, tpm: 100_000, rpd: 100 },
      pricing: { version: 'gemini-free-tier-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
        actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 1_000_000n, globalDailyUsdMicros: 1_000_000n },
      disclosure: 'Public catalog disclosure',
    };
    const observations = [
      { name: 'read_skill', args: { roadmapId: 'roadmap.python', page: 1 }, observation: { status: 'data', data: { id: 'roadmap.python', title: 'Python' }, sourceRefs: ['ROADMAP:roadmap.python'] } },
      { name: 'read_skill', args: { roadmapId: 'roadmap.sql', page: 1 }, observation: { status: 'data', data: { id: 'roadmap.sql', title: 'SQL' }, sourceRefs: ['ROADMAP:roadmap.sql'] } },
    ];
    const skills = [
      { roadmapId: 'roadmap.graphql', title: 'GraphQL', scopeRead: true, facts: { id: 'roadmap.graphql', title: 'GraphQL' }, sourceRefs: ['ROADMAP:roadmap.graphql'] },
      { roadmapId: 'roadmap.python', title: 'Python', scopeRead: true, facts: { id: 'roadmap.python', title: 'Python' }, sourceRefs: ['ROADMAP:roadmap.python'] },
      { roadmapId: 'roadmap.sql', title: 'SQL', scopeRead: true, facts: { id: 'roadmap.sql', title: 'SQL' }, sourceRefs: ['ROADMAP:roadmap.sql'] },
    ];

    const runPrepare = async (arm?: 'B0' | 'P' | 'Q' | 'PQ') => {
      const store = memoryPrisma();
      const operatorReqId = randomUUID();
      store.prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: null });
      store.prisma.learningOperatorUsageAttempt = { count: vi.fn(async () => 0) };
      store.prisma.learningOperatorTask.findUnique.mockResolvedValue({
        id: taskId, ownerId: actorId, kind: 'GOAL_TO_SKILLS', taskRevision: 1, decisionCount: 0, status: 'RUNNING',
        requestId: operatorReqId, checkpoint: {},
      });
      const includeSkills = arm === undefined || arm === 'P' || arm === 'PQ';
      const reqId = deriveOperatorCapabilityRequestId(taskId, 1);
      const input = {
        reviewedGoal: 'SQL Python GraphQL. Tạo từ đúng một Skill; tôi chọn SQL, không chọn thay tôi.',
        checkpoint: { observations, conversation: [], ...(includeSkills ? { skills } : {}) },
        toolSchemas: [{ name: 'preview_skills', args: { roadmapIds: 'observed Skill IDs only' } }, { name: 'ask_user' }],
        sourceRefs: ['ROADMAP:roadmap.graphql', 'ROADMAP:roadmap.python', 'ROADMAP:roadmap.sql'],
        policyVersion: 'policy-v1',
      };
      const rawRequest = {
        requestId: reqId, purpose: 'operator-decision' as const,
        resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, requestId: reqId, actorId, taskId, traceId: `trace-${arm ?? 'prod'}` },
        inputHash: serviceBodyHash(input), inputSchema: 'operator.decision.v1' as const,
        dataPolicy: 'GENERAL' as const,
        consent: { accepted: true, profileVersion: 'part2-gemini-free-v1', termsVersion: 'terms-v1' },
        input,
        options: { maxOutputTokens: 2_000 },
        deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const preparedBodies: Array<{ countTokensBody: string; generationBody: string; maxOutputTokens: number }> = [];
      const profiles = {
        getCapabilityProfile: vi.fn(() => baseProfile),
        getCapabilityCandidates: vi.fn(() => [baseProfile]),
        prepare: vi.fn((req: AiCapabilityRequest, prof: any, opts?: any) => {
          const out = registry.prepare(req, prof, opts);
          preparedBodies.push(out);
          return out;
        }),
      };
      const quota = { isAvailable: vi.fn(async () => true), selectProjectIndex: vi.fn(async () => 0),
        inspectCapacity: vi.fn(async () => ({ available: true as const })) };
      const transport = { assertReady: vi.fn() };
      const runtime = arm ? {
        mode: 'CHECK' as const,
        manifest: {
          version: 1 as const, runId: randomUUID(), actorId, mode: 'CHECK' as const, scope: 'OPERATOR_ONLY' as const,
          qualificationArm: arm, maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000,
          usdAccountingBasis: 'ALL_PHASES' as const, freeTierOnly: true, noRetry: true, wpR4Study: true,
          expiresAt: new Date(Date.now() + 45 * 60_000).toISOString(),
          requestIds: { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] as [string, string], operator: operatorReqId },
          limits: { maxPhysicalCalls: 4, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
        } as any,
        budget: new QualificationCallBudget({ maxPhysicalCalls: 4, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1,
          maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000 }, false),
      } : undefined;
      const service = new AiCapabilityService(store.prisma, profiles as any, quota as any, transport as any, () => Date.now(),
        runtime?.budget, runtime);
      const prep = await service.prepareCapability('ai-service', rawRequest, ['ai:operator:use'], runtime ? {
        runId: runtime.manifest.runId, actorId, resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 }, requestId: reqId, mode: 'CHECK',
      } : undefined);
      return { prep, body: preparedBodies[0]!, inputHash: rawRequest.inputHash };
    };

    const prod = await runPrepare(undefined);
    const b0 = await runPrepare('B0');
    const p = await runPrepare('P');
    const q = await runPrepare('Q');
    const pq = await runPrepare('PQ');

    const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
    for (const entry of [b0, p, q, pq]) {
      expect(entry.prep).toMatchObject({ status: 'PREPARED' });
      expect((entry.prep as any).requestHashes).toEqual({
        countTokens: sha(entry.body.countTokensBody),
        generation: sha(entry.body.generationBody),
      });
      expect(entry.body.maxOutputTokens).toBe(1_000);
      expect(JSON.parse(entry.body.generationBody).generationConfig.maxOutputTokens).toBe(1_000);
      expect(JSON.parse(entry.body.countTokensBody).generateContentRequest.generationConfig.maxOutputTokens).toBe(1_000);
    }

    // Outside qualification runtime, full policy output cap (2000) and default B0 (pre-Q) prompt are active.
    expect(prod.prep.status).toBe('PREPARED');
    expect(prod.body.maxOutputTokens).toBe(2_000);
    expect(JSON.parse(prod.body.generationBody).systemInstruction.parts[0].text)
      .toBe(JSON.parse(b0.body.generationBody).systemInstruction.parts[0].text);
    expect(JSON.parse(prod.body.generationBody).systemInstruction.parts[0].text)
      .not.toBe(JSON.parse(pq.body.generationBody).systemInstruction.parts[0].text);

    // Payload inputHash matches declared P treatment boundary cleanly.
    expect(b0.inputHash).toBe(q.inputHash);
    expect(p.inputHash).toBe(pq.inputHash);
    expect(b0.inputHash).not.toBe(p.inputHash);

    // Every arm pair differs in both countTokensBody and generationBody hashes.
    const hashes = new Set([b0, p, q, pq].map(x => `${sha(x.body.countTokensBody)}:${sha(x.body.generationBody)}`));
    expect(hashes.size).toBe(4);

    // Compare serialized fields: B0 vs Q differ ONLY by systemInstruction; B0 vs P differ ONLY by checkpoint.skills.
    const parseBodies = (x: typeof b0) => ({
      ct: JSON.parse(x.body.countTokensBody).generateContentRequest,
      gen: JSON.parse(x.body.generationBody),
    });
    const [b0p, pp, qp, pqp] = [b0, p, q, pq].map(parseBodies);
    expect(b0p.gen.contents).toEqual(qp.gen.contents);
    expect(b0p.ct.contents).toEqual(qp.ct.contents);
    expect(b0p.gen.systemInstruction).not.toEqual(qp.gen.systemInstruction);
    expect(pp.gen.contents).toEqual(pqp.gen.contents);
    expect(pp.ct.contents).toEqual(pqp.ct.contents);
    expect(b0p.gen.systemInstruction).toEqual(pp.gen.systemInstruction);
    expect(qp.gen.systemInstruction).toEqual(pqp.gen.systemInstruction);
    expect(JSON.parse(b0p.gen.contents[0].parts[0].text).checkpoint.skills).toBeUndefined();
    expect(JSON.parse(pp.gen.contents[0].parts[0].text).checkpoint.skills).toHaveLength(3);
  });

  it('enforces WP-R4 per-decision 5k/1k caps, free-tier zero paid fallback, route pinning, expiry, and COUNT_TOKENS/GENERATE accounting', async () => {
    const registry = new AiProviderRegistry();
    const actorId = 'nexedu-canonical-student-free';
    const taskId = randomUUID();
    const operatorReqId = randomUUID();

    const makeHarness = (opts: { counted?: number; freeTier?: boolean | 'missing'; requestMicros?: bigint;
      tokenMicros?: bigint; model?: string; projectId?: string; expired?: boolean } = {}) => {
      const store = memoryPrisma();
      store.prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: null });
      store.prisma.learningOperatorTask.findUnique.mockResolvedValue({
        id: taskId, ownerId: actorId, kind: 'GOAL_TO_SKILLS', taskRevision: 1, decisionCount: 0, status: 'RUNNING',
        requestId: operatorReqId, checkpoint: {},
      });
      const tokenMicros = opts.tokenMicros ?? 0n;
      const baseProfile = {
        capability: 'operator-decision' as const, enabled: true, configured: true, provider: 'gemini' as const,
        model: opts.model ?? 'gemini-3.5-flash-lite', projectId: opts.projectId ?? 'project-test', apiKey: 'test-key', routeVersion: 'route-v1',
        profileVersion: 'part2-gemini-free-v1', termsVersion: 'terms-v1', policyVersion: 'policy-v1',
        requiredScope: 'ai:operator:use', timeoutMs: 30_000, maxPromptBytes: 48_000, maxSchemaBytes: 16_000,
        maxInputTokens: 1_000_000, maxOutputTokens: 2_000,
        ...(opts.freeTier === 'missing' ? {} : { freeTier: opts.freeTier ?? true }),
        limits: { rpm: 10, tpm: 100_000, rpd: 100 },
        pricing: { version: 'gemini-free-tier-v1', inputMicrosPerMillion: tokenMicros, outputMicrosPerMillion: tokenMicros,
          requestMicros: opts.requestMicros ?? 0n, actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 1_000_000n,
          globalDailyUsdMicros: 1_000_000n },
        disclosure: 'Public catalog disclosure',
      };
      const reqId = deriveOperatorCapabilityRequestId(taskId, 1);
      const input = {
        reviewedGoal: 'SQL Python GraphQL. Tạo từ đúng một Skill; tôi chọn SQL, không chọn thay tôi.',
        checkpoint: { observations: [], conversation: [] },
        toolSchemas: [{ name: 'preview_skills', args: { roadmapIds: 'observed Skill IDs only' } }, { name: 'ask_user' }],
        sourceRefs: ['ROADMAP:roadmap.sql'], policyVersion: 'policy-v1',
      };
      const rawRequest = {
        requestId: reqId, purpose: 'operator-decision' as const,
        resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, requestId: reqId, actorId, taskId, traceId: 'trace-r4-live' },
        inputHash: serviceBodyHash(input), inputSchema: 'operator.decision.v1' as const,
        dataPolicy: 'GENERAL' as const,
        consent: { accepted: true, profileVersion: 'part2-gemini-free-v1', termsVersion: 'terms-v1' },
        input, options: { maxOutputTokens: 2_000 }, deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const budget = new QualificationCallBudget({
        maxPhysicalCalls: 72, maxCountTokensCalls: 36, maxGenerateCalls: 36,
        maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1,
        maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000,
        maxInputTokens: 180_000, maxOutputTokens: 36_000, maxUsdMicros: 1_000_000,
        noRetry: true, expiresAtMs: Date.now() + (opts.expired ? -1_000 : 45 * 60_000),
      }, !opts.expired);
      const runtime: any = {
        mode: 'LIVE',
        manifest: {
          version: 1, runId: randomUUID(), actorId, mode: 'LIVE', scope: 'OPERATOR_ONLY', wpR4Study: true,
          qualificationArm: 'Q', usdAccountingBasis: 'ALL_PHASES', freeTierOnly: true, noRetry: true,
          maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000, maxCountTokensCalls: 36, maxGenerateCalls: 36,
          maxWindowMs: 45 * 60_000, expiresAt: new Date(Date.now() + (opts.expired ? -1_000 : 45 * 60_000)).toISOString(),
          pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' },
          requestIds: { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()], operator: operatorReqId },
          limits: { maxPhysicalCalls: 72, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
          allowance: { id: 'wp-r4-live', maxPhysicalCalls: 72, maxInputTokens: 180_000, maxOutputTokens: 36_000, maxUsdMicros: 1_000_000 },
        },
        budget,
      };
      const quota = { isAvailable: vi.fn(async () => true), selectProjectIndex: vi.fn(async () => 0),
        inspectCapacity: vi.fn(async () => ({ available: true as const })),
        reserveCall: vi.fn(async () => ({ reserved: true })), recordCooldown: vi.fn(async () => {}) };
      const transport = {
        assertReady: vi.fn(),
        countTokens: vi.fn(async () => opts.counted ?? 950),
        generate: vi.fn(async () => ({ body: { ok: true }, responseHash: 'f'.repeat(64) })),
      };
      const profiles = {
        getCapabilityProfile: vi.fn(() => baseProfile),
        getCapabilityCandidates: vi.fn(() => [baseProfile]),
        prepare: vi.fn((req: AiCapabilityRequest, prof: any, qOpts?: any) => registry.prepare(req, prof, qOpts)),
        extract: vi.fn(() => ({ result: { decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'] } } },
          usage: { inputTokens: 820, outputTokens: 140 }, responseHash: 'f'.repeat(64) })),
      };
      const service = new AiCapabilityService(store.prisma, profiles as any, quota as any, transport as any, () => Date.now(), budget, runtime);
      return { service, rawRequest, transport, budget, profiles, store };
    };

    // 1. Fails closed BEFORE GENERATE when countedTokens (5001) > maxDecisionInputTokens (5000).
    const overIn = makeHarness({ counted: 5_001 });
    const overInView = await overIn.service.submitCapability('ai-service', overIn.rawRequest, ['ai:operator:use']);
    expect(overInView).toMatchObject({ status: 'FAILED', reason: 'POLICY_DENIED' });
    expect(overIn.transport.countTokens).toHaveBeenCalledOnce();
    expect(overIn.transport.generate).not.toHaveBeenCalled();
    expect(overIn.budget.physicalCalls).toBe(1);
    expect((overIn.budget as any).usage.inputTokens).toBe(0);

    // 2. Rejects paid fallback / non-free-tier route and model drift before any physical call.
    const paidFallback = makeHarness({ freeTier: false });
    await expect(paidFallback.service.submitCapability('ai-service', paidFallback.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(paidFallback.transport.countTokens).not.toHaveBeenCalled();

    const paidMicros = makeHarness({ requestMicros: 100n });
    await expect(paidMicros.service.submitCapability('ai-service', paidMicros.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(paidMicros.transport.countTokens).not.toHaveBeenCalled();

    const drifted = makeHarness({ model: 'gemini-3.8-flash' });
    await expect(drifted.service.submitCapability('ai-service', drifted.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(drifted.transport.countTokens).not.toHaveBeenCalled();

    const projectDrifted = makeHarness({ projectId: 'project-other' });
    await expect(projectDrifted.service.submitCapability('ai-service', projectDrifted.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(projectDrifted.transport.countTokens).not.toHaveBeenCalled();

    const missingFreeTier = makeHarness({ freeTier: 'missing' });
    await expect(missingFreeTier.service.submitCapability('ai-service', missingFreeTier.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(missingFreeTier.transport.countTokens).not.toHaveBeenCalled();

    const paidTokenRate = makeHarness({ tokenMicros: 75_000n });
    await expect(paidTokenRate.service.submitCapability('ai-service', paidTokenRate.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(paidTokenRate.transport.countTokens).not.toHaveBeenCalled();

    // 3. Real AI_POLICY.operator.budget free-tier accounting rate (1000 micros/1M) passes freeTierOnly and enforces 1000 maxOutputTokens.
    const realPolicyFree = makeHarness({ counted: 950, tokenMicros: 1_000n });
    const okView = await realPolicyFree.service.submitCapability('ai-service', realPolicyFree.rawRequest, ['ai:operator:use']);
    expect(okView.status).toBe('SETTLED');
    expect(JSON.parse(realPolicyFree.transport.generate.mock.calls[0]![1]).generationConfig.maxOutputTokens).toBe(1_000);
    expect(realPolicyFree.budget.physicalCalls).toBe(2);
    expect((realPolicyFree.budget as any).countTokensCalls).toBe(1);
    expect((realPolicyFree.budget as any).generateCalls).toBe(1);
    expect((realPolicyFree.budget as any).usage.inputTokens).toBe(820);
    expect((realPolicyFree.budget as any).usage.outputTokens).toBe(140);
    expect(realPolicyFree.store.attempts.find(a => a.phase === 'COUNT_TOKENS')?.observedUsdMicros).toBe(0n);

    // 4. Multi-project candidate pool filters to pinnedRoute BEFORE consent/round-robin selection.
    const multiProject = makeHarness({ counted: 950, tokenMicros: 1_000n });
    const unpinnedProfile = {
      ...(multiProject.profiles.getCapabilityProfile() as any),
      projectId: 'project-other',
      profileVersion: 'other-profile-v9',
      termsVersion: 'terms-other',
    };
    const pinnedProfile = multiProject.profiles.getCapabilityProfile();
    multiProject.profiles.getCapabilityCandidates.mockReturnValue([unpinnedProfile, pinnedProfile]);
    const pinnedView = await multiProject.service.submitCapability('ai-service', multiProject.rawRequest, ['ai:operator:use']);
    expect(pinnedView.status).toBe('SETTLED');

    // 5. Enforces child budget windowDeadlineMs (expiresAtMs) even when manifest.expiresAt is still in the future.
    const expiredWindow = makeHarness({ counted: 950, tokenMicros: 1_000n });
    (expiredWindow.budget as any).limits.expiresAtMs = Date.now() - 100;
    await expect(expiredWindow.service.submitCapability('ai-service', expiredWindow.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(expiredWindow.transport.countTokens).not.toHaveBeenCalled();
  });

  it('enforces finite non-study LIVE bounds (pinnedRoute, freeTierOnly, expiry, per-generation token caps, ALL_PHASES accounting) without wpR4Study or qualificationArm', async () => {
    const registry = new AiProviderRegistry();
    const actorId = 'nexedu-canonical-student-free';
    const taskId = randomUUID();
    const operatorReqId = randomUUID();

    const makeNormalHarness = (opts: { freeTier?: boolean; model?: string; projectId?: string;
      profileVersion?: string; expired?: boolean; counted?: number } = {}) => {
      const store = memoryPrisma();
      store.prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: null });
      store.prisma.learningOperatorTask.findUnique.mockResolvedValue({
        id: taskId, ownerId: actorId, kind: 'GOAL_TO_SKILLS', taskRevision: 1, decisionCount: 0, status: 'RUNNING',
        requestId: operatorReqId, checkpoint: {},
      });
      const baseProfile = {
        capability: 'operator-decision' as const, enabled: true, configured: true, provider: 'gemini' as const,
        model: opts.model ?? 'gemini-3.5-flash-lite', projectId: opts.projectId ?? 'project-test', apiKey: 'test-key', routeVersion: 'route-v1',
        profileVersion: opts.profileVersion ?? 'part2-gemini-free-v1', termsVersion: 'terms-v1', policyVersion: 'policy-v1',
        requiredScope: 'ai:operator:use', timeoutMs: 30_000, maxPromptBytes: 48_000, maxSchemaBytes: 16_000,
        maxInputTokens: 1_000_000, maxOutputTokens: 2_000,
        freeTier: opts.freeTier ?? true,
        limits: { rpm: 10, tpm: 100_000, rpd: 100 },
        pricing: { version: 'gemini-free-tier-v1', inputMicrosPerMillion: 1_000n, outputMicrosPerMillion: 1_000n,
          requestMicros: 0n, actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 1_000_000n, globalDailyUsdMicros: 1_000_000n },
        disclosure: 'Public catalog disclosure',
      };
      const reqId = deriveOperatorCapabilityRequestId(taskId, 1);
      const input = {
        reviewedGoal: 'Learn SQL basics', checkpoint: { observations: [], conversation: [] },
        toolSchemas: [{ name: 'preview_skills', args: { roadmapIds: 'observed Skill IDs only' } }, { name: 'ask_user' }],
        sourceRefs: ['ROADMAP:roadmap.sql'], policyVersion: 'policy-v1',
      };
      const rawRequest = {
        requestId: reqId, purpose: 'operator-decision' as const,
        resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, requestId: reqId, actorId, taskId, traceId: 'trace-normal-live' },
        inputHash: serviceBodyHash(input), inputSchema: 'operator.decision.v1' as const, dataPolicy: 'GENERAL' as const,
        consent: { accepted: true, profileVersion: baseProfile.profileVersion, termsVersion: 'terms-v1' },
        input, options: { maxOutputTokens: 2_000 }, deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const expiresAt = new Date(Date.now() + (opts.expired ? -1_000 : 45 * 60_000)).toISOString();
      const budget = new QualificationCallBudget({
        maxPhysicalCalls: 4, maxCountTokensCalls: 2, maxGenerateCalls: 2,
        maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1,
        maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000,
        maxInputTokens: 10_000, maxOutputTokens: 2_000, maxUsdMicros: 1_000,
        noRetry: true, expiresAtMs: Date.parse(expiresAt),
      }, !opts.expired);
      const runtime: any = {
        mode: 'LIVE',
        manifest: {
          version: 1, runId: randomUUID(), actorId, mode: 'LIVE', scope: 'OPERATOR_ONLY',
          usdAccountingBasis: 'ALL_PHASES', freeTierOnly: true, noRetry: true,
          maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000, maxCountTokensCalls: 2, maxGenerateCalls: 2,
          maxWindowMs: 45 * 60_000, expiresAt,
          pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' },
          requestIds: { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()], operator: operatorReqId },
          limits: { maxPhysicalCalls: 4, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
          allowance: { id: 'fc-w1-normal', maxPhysicalCalls: 4, maxInputTokens: 10_000, maxOutputTokens: 2_000, maxUsdMicros: 1_000 },
        },
        budget,
      };
      const quota = { isAvailable: vi.fn(async () => true), selectProjectIndex: vi.fn(async () => 0),
        inspectCapacity: vi.fn(async () => ({ available: true as const })),
        reserveCall: vi.fn(async () => ({ reserved: true })), recordCooldown: vi.fn(async () => {}) };
      const transport = {
        assertReady: vi.fn(),
        countTokens: vi.fn(async () => opts.counted ?? 600),
        generate: vi.fn(async () => ({ body: { ok: true }, responseHash: 'f'.repeat(64) })),
      };
      const profiles = {
        getCapabilityProfile: vi.fn(() => baseProfile),
        getCapabilityCandidates: vi.fn(() => [baseProfile]),
        prepare: vi.fn((req: AiCapabilityRequest, prof: any, qOpts?: any) => registry.prepare(req, prof, qOpts)),
        extract: vi.fn(() => ({ result: { decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'] } } },
          usage: { inputTokens: 600, outputTokens: 120 }, responseHash: 'f'.repeat(64) })),
      };
      const service = new AiCapabilityService(store.prisma, profiles as any, quota as any, transport as any, () => Date.now(), budget, runtime);
      return { service, rawRequest, transport, budget, profiles, store };
    };

    // Pinned route filtering and mismatch rejection work without wpR4Study
    const wrongProject = makeNormalHarness({ projectId: 'other-project' });
    await expect(wrongProject.service.submitCapability('ai-service', wrongProject.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(wrongProject.transport.countTokens).not.toHaveBeenCalled();

    const paid = makeNormalHarness({ freeTier: false });
    await expect(paid.service.submitCapability('ai-service', paid.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    const expired = makeNormalHarness({ expired: true });
    await expect(expired.service.submitCapability('ai-service', expired.rawRequest, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    const multi = makeNormalHarness();
    const unpinnedProfile = { ...(multi.profiles.getCapabilityProfile() as any), projectId: 'other-project',
      profileVersion: 'other-v1', termsVersion: 'other-terms' };
    const pinnedProfile = multi.profiles.getCapabilityProfile();
    multi.profiles.getCapabilityCandidates.mockReturnValue([unpinnedProfile, pinnedProfile]);
    const okView = await multi.service.submitCapability('ai-service', multi.rawRequest, ['ai:operator:use']);
    expect(okView.status).toBe('SETTLED');
    expect(JSON.parse(multi.transport.generate.mock.calls[0]![1]).generationConfig.maxOutputTokens).toBe(1_000);
    expect(JSON.parse(multi.transport.generate.mock.calls[0]![1]).systemInstruction.parts[0].text)
      .not.toContain('reuse answered preferences');
    expect(multi.budget.physicalCalls).toBe(2);
    expect(multi.budget.countTokensCalls).toBe(1);
    expect(multi.budget.generateCalls).toBe(1);
  });

  it.each([
    { phase: 'COUNT_TOKENS' as const, category: 'DAILY_QUOTA_EXCEEDED' as const },
    { phase: 'GENERATE' as const, category: 'RATE_LIMIT_EXCEEDED' as const },
  ])('projects Gemini HTTP 429 ($phase / $category) for cooldown and OpenRouter fallback eligibility', async ({ phase, category }) => {
    const { service, attempts, quota } = setup({
      ...(phase === 'COUNT_TOKENS'
        ? { countTokens: async () => { throw new GeminiProviderError('COUNT_TOKENS', 429, 30_000, category, 'RESOURCE_EXHAUSTED'); } }
        : { generate: async () => { throw new GeminiProviderError('GENERATE', 429, 30_000, category, 'RESOURCE_EXHAUSTED'); } }),
    });
    const body = request();

    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(result).toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });
    const attempt = attempts.find((entry) => entry.phase === phase)!;
    expect(attempt.dispatchState).toBe('UNKNOWN');
    expect(attempt.outcome).toMatch(new RegExp(`^${phase}_${category}_429\\|COOLDOWN_UNTIL_\\d+\\|ORIGIN=GEMINI\\|`, 'u'));
    expect(quota.recordCooldown).toHaveBeenCalledOnce();

    const projection = await service.getUsageProjection('course-service', body.requestId);
    expect(projection.providerFailure).toEqual({
      provider: 'gemini',
      phase,
      errorOrigin: 'PROVIDER',
      category,
      providerStatus: 429,
    });
    expect(classifyInferenceFallback({
      switchConsumed: false,
      restartSafe: true,
      routeAuthorized: true,
      budgetReady: true,
      sourceHasResult: false,
      failure: {
        provider: projection.providerFailure!.provider,
        origin: projection.providerFailure!.errorOrigin,
        category: projection.providerFailure!.category,
        httpStatus: projection.providerFailure!.providerStatus,
        dispatchCertainty: 'UNKNOWN',
      },
    })).toBe('BLOCKED');
    expect(classifyInferenceFallback({
      switchConsumed: false,
      restartSafe: true,
      routeAuthorized: true,
      budgetReady: true,
      sourceHasResult: false,
      failure: {
        provider: projection.providerFailure!.provider,
        origin: projection.providerFailure!.errorOrigin,
        category: projection.providerFailure!.category,
        httpStatus: projection.providerFailure!.providerStatus,
        dispatchCertainty: 'NOT_SENT',
      },
    })).toBe('ELIGIBLE');
  });

  it.each(['COUNT_TOKENS', 'GENERATE'] as const)('preserves explicit UNKNOWN on Gemini 429 during %s without replay', async (phase) => {
    const failure = async () => { throw new GeminiProviderError(phase, 429, 30_000, 'RATE_LIMIT_EXCEEDED',
      'RESOURCE_EXHAUSTED', [], undefined, undefined, 'UNKNOWN', 'RESOURCE_EXHAUSTED'); };
    const { service, requests, attempts, transport, quota } = setup(phase === 'COUNT_TOKENS'
      ? { countTokens: failure } : { generate: failure });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    expect(result).toMatchObject({ status: 'UNKNOWN', reason: 'QUOTA_EXCEEDED' });
    expect(requests[0].status).toBe('UNKNOWN');
    const attempt = attempts.find(row => row.phase === phase)!;
    expect(attempt).toMatchObject({ dispatchState: 'UNKNOWN', observedInputTokens: null,
      observedOutputTokens: null, reservationId: attempt.attemptId });
    expect(attempt.outcome).toMatch(/COOLDOWN_UNTIL_\d+.*CERTAINTY=UNKNOWN/u);
    expect(quota.recordCooldown).toHaveBeenCalledOnce();
    const before = { count: transport.countTokens.mock.calls.length, generate: transport.generate.mock.calls.length };
    await expect(service.submitCapability('course-service', body, ['ai:metadata:generate'])).resolves.toMatchObject({ status: 'UNKNOWN' });
    expect(transport.countTokens).toHaveBeenCalledTimes(before.count);
    expect(transport.generate).toHaveBeenCalledTimes(before.generate);
  });

  it.each(['COMPANION_ONLY', 'OPERATOR_ONLY'] as const)('denies the other lane before request lookup in a %s browser LIVE session', async (scope) => {
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
    const route = { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'profile-v1', termsVersion: 'terms-v1' };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_ALLOW_APPLY', 'false');
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'false');
    vi.stubEnv('NEXEDU_OPENROUTER_QUALIFIED', 'false');
    vi.stubEnv('NEXEDU_AGENT_BROWSER_LIVE_JSON', JSON.stringify({
      id: randomUUID(),
      actorId: 'learner-1',
      startsAt,
      expiresAt,
      scope,
      companion: route,
      operator: route,
      publicRoadmapIds: ['roadmap.sql'],
      maxCount: 4,
      maxGenerate: 4,
      maxInputTokens: 48_000,
      maxOutputTokens: 12_000,
      maxUsdMicros: 100,
    }));
    try {
      const { service, prisma, transport } = setup();
      const operatorReq = {
        ...operatorOwnedEditRequest(),
        dataPolicy: 'GENERAL' as const,
        input: {
          reviewedGoal: 'Learn SQL',
          policyVersion: 'policy-v1',
          sourceRefs: [],
          toolSchemas: [{ name: 'search_skills' }, { name: 'ask_user' }, { name: 'reply_to_user' }, { name: 'stop_operator' }],
          checkpoint: { skills: [], observations: [] },
        },
      };
      operatorReq.inputHash = serviceBodyHash(operatorReq.input);
      const companionInput = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain SQL',
        messages: [], passages: [], retrievalReason: 'NO_MATCH' as const };
      const companionReq: AiCapabilityRequest = { ...companionReadRequest(), dataPolicy: 'GENERAL',
        inputSchema: 'companion.generation.v1', input: companionInput, inputHash: serviceBodyHash(companionInput) };
      const body = scope === 'OPERATOR_ONLY' ? companionReq : operatorReq;
      const scopeName = scope === 'OPERATOR_ONLY' ? 'ai:companion:use' : 'ai:operator:use';
      await expect(service.submitCapability('ai-service', body, [scopeName])).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(prisma.aiProviderRequest.findUnique).not.toHaveBeenCalled();
      expect(transport.countTokens).not.toHaveBeenCalled();
      expect(transport.generate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('requires active KAFKA lane, ready dispatcher/worker probe, and full token/count budget for INFERENCE_READY', async () => {
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
    const devSession = {
      version: 1 as const,
      id: randomUUID(),
      mode: 'INFERENCE_READY' as const,
      allowedActors: ['learner-1'],
      startsAt,
      expiresAt,
      allowCompanion: true,
      allowOperator: true,
      allowApply: false,
      caps: {
        maxPhysicalCalls: 10,
        maxCountTokens: 1,
        maxGenerate: 5,
        maxInputTokens: 100,
        maxOutputTokens: 100,
        maxUsdMicros: 5_000,
      },
    };
    const { serviceBodyHash: hashFn } = await import('@lms/nestjs-common');
    const approvalHash = createHash('sha256')
      .update(`nexedu.agent-development-session.v1\0${JSON.stringify(devSession)}`)
      .digest('hex');

    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON', JSON.stringify({ ...devSession, approvalHash }));

    try {
      const { prisma, service } = setup();
      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'IN_MEMORY' });
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'DEGRADED_CAPACITY',
        availabilityReason: 'TRANSPORT_LANE_INACTIVE',
      });

      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'KAFKA' });
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'DEGRADED_CAPACITY',
        availabilityReason: 'WORKER_UNAVAILABLE',
      });
      const unsubFalse = (service as any).registerBackgroundReadinessProbe?.(() => false);
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'DEGRADED_CAPACITY',
        availabilityReason: 'WORKER_UNAVAILABLE',
      });
      unsubFalse?.();

      const unsubTrue = (service as any).registerBackgroundReadinessProbe?.(() => true);
      prisma.aiRuntimeAuthority.findUnique.mockClear();
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'INFERENCE_READY',
        availabilityReason: 'READY',
      });
      expect(prisma.aiRuntimeAuthority.findUnique).toHaveBeenCalledTimes(1);
      unsubTrue?.();

      const budget = new QualificationCallBudget({
        maxPhysicalCalls: 10,
        maxOperatorCalls: 6,
        maxOperatorTools: 8,
        maxCompanionGenerationsPerTurn: 3,
        maxCountTokensCalls: 1,
        maxGenerateCalls: 5,
        maxInputTokens: 100,
        maxOutputTokens: 100,
        maxUsdMicros: 5_000,
        expiresAtMs: Date.parse(expiresAt),
      }, true);
      budget.reserve({ ...request(), purpose: 'companion-text' }, 'COUNT_TOKENS', { inputTokens: 10, outputTokens: 0, usdMicros: 0 });
      expect(budget.hasRemainingBudget()).toBe(false);

      const { canRunAiInlinePumps } = await import('../../src/process-role.js');
      expect(canRunAiInlinePumps('combined')).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps API-only readiness degraded when an external worker flag has no health evidence', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'api');
    vi.stubEnv('AI_EXTERNAL_WORKER_CONFIGURED', 'true');
    const { prisma, service } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({
      generation: 1, state: 'ACTIVE', backgroundTransportLane: 'KAFKA',
    });

    await expect(service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).resolves.toEqual({
      availabilityState: 'DEGRADED_CAPACITY',
      availabilityReason: 'WORKER_UNAVAILABLE',
    });
  });

  it('reports resolved DeepSeek routes as worker-unavailable for the queued Agent lanes on API-only runtime', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'api');
    vi.stubEnv('AI_EXTERNAL_WORKER_CONFIGURED', 'true');
    const { prisma, service, profiles } = setup();
    const capabilities = ['companion-text', 'operator-decision', 'research-text'] as const;
    const baseProfiles = capabilities.map(capability => ({ ...profile('base'), capability, provider: 'gemini' }));
    const deepseekProfiles = capabilities.map(capability => ({ ...profile('deepseek-account'), capability, provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-v1@' + 'c'.repeat(32),
      termsVersion: 'deepseek-authorized-processing-v1', pricing: { ...profile('deepseek-account').pricing,
        version: 'deepseek-reported-usage-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n },
    }));
    (profiles as any).getAllCapabilityProfiles = vi.fn(() => baseProfiles);
    vi.spyOn(service as any, 'resolveCapabilityProfile').mockImplementation(async (capability: string) => ({
      profile: deepseekProfiles.find(candidate => candidate.capability === capability), state: 'AVAILABLE',
    }));
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE' });

    const runtime = await service.getRuntimeCapabilities();

    expect(runtime.capabilities).toEqual(expect.arrayContaining(capabilities.map(capability => expect.objectContaining({
      capability,
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      health: 'UNAVAILABLE',
      capacity: 'UNAVAILABLE',
      availabilityReason: 'WORKER_UNAVAILABLE',
    }))));
  });

  it('skips runtime authority DB read in getBackupConsentProfile when Groq is not configured', async () => {
    const { prisma, profiles, service } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockClear();
    await expect(service.getBackupConsentProfile('companion-text', ['ai:companion:use'])).resolves.toBeUndefined();
    expect(prisma.aiRuntimeAuthority.findUnique).not.toHaveBeenCalled();
  });

  it('runs usage and quota inspection concurrently and reuses authority snapshot during read-only quota recovery', async () => {
    const nowMs = Date.now();
    const window = geminiQuotaWindow(nowMs);
    const pool = geminiQuotaPoolKey('project-test', 'gemini-3.5-flash-lite');
    const { prisma, quota, service } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({
      generation: 5,
      state: 'ACTIVE',
      backgroundTransportLane: 'KAFKA',
      quotaCheckpoint: {
        version: 1,
        pools: {
          [pool]: {
            pacificDay: window.pacificDay,
            minuteWindow: window.minuteWindow,
            dayRequests: 0,
            minuteRequests: 0,
            minuteTokens: 0,
            source: 'FRESH_DAY',
            generation: 5,
            capturedAt: new Date(nowMs).toISOString(),
          },
        },
      },
    });
    let inFlight = 0;
    let maxInFlight = 0;
    const origFindUnique = prisma.aiProviderDailyUsage.findUnique;
    prisma.aiProviderDailyUsage.findUnique = vi.fn(async (args: any) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 15));
      inFlight -= 1;
      return origFindUnique(args);
    });
    quota.inspectCapacity.mockImplementation(async (input: any) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 15));
      inFlight -= 1;
      const recovered = await input.recover();
      expect(recovered).toMatchObject({ dayRequests: 0, minuteRequests: 0, minuteTokens: 0 });
      return { available: true };
    });

    prisma.aiRuntimeAuthority.findUnique.mockClear();
    prisma.$transaction.mockClear();
    const unregisterProbe = service.registerBackgroundReadinessProbe(() => true);
    expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
      availabilityState: 'INFERENCE_READY',
      availabilityReason: 'READY',
    });
    expect(maxInFlight).toBeGreaterThanOrEqual(1);
    expect(prisma.aiRuntimeAuthority.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    unregisterProbe();
  });

  it('orders PO-locked model chains tier-first across projects and preserves legacy companion fingerprint', () => {
    const env = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://localhost:6379',
      GEMINI_API_KEY_1: 'key-a',
      GEMINI_API_KEY_2: 'key-b',
      NEXEDU_COMPANION_ENABLED: 'true',
      NEXEDU_COMPANION_PROVIDER: 'gemini',
      NEXEDU_COMPANION_APPROVED_POLICY: AI_POLICY.companion.approvalVersion,
      NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED: 'true',
      NEXEDU_OPERATOR_ENABLED: 'true',
      NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion,
      NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([
        { projectId: 'project-a', apiKeyEnv: 'GEMINI_API_KEY_1', enabled: true, verified: true, authorized: true, freeTier: true },
        { projectId: 'project-b', apiKeyEnv: 'GEMINI_API_KEY_2', enabled: true, verified: true, authorized: true, freeTier: true },
      ]),
    };
    const policy = loadAiPolicy(env, true);
    expect(policy.capabilityCandidates['research-text'].map((c) => `${c.model}@${c.projectId}`)).toEqual([
      'gemini-4-hydrogen@project-a',
      'gemini-4-hydrogen@project-b',
      'gemini-3.5-flash-lite@project-a',
      'gemini-3.5-flash-lite@project-b',
    ]);
    expect(policy.capabilityCandidates['companion-text'].map((c) => `${c.model}@${c.projectId}`)).toEqual([
      'gemini-3.5-flash-lite@project-a',
      'gemini-3.5-flash-lite@project-b',
      'gemini-4-hydrogen@project-a',
      'gemini-4-hydrogen@project-b',
    ]);
    expect(policy.capabilityCandidates['operator-decision'].map((c) => `${c.model}@${c.projectId}`)).toEqual([
      'gemini-3.5-flash-lite@project-a',
      'gemini-3.5-flash-lite@project-b',
      'gemini-4-hydrogen@project-a',
      'gemini-4-hydrogen@project-b',
    ]);
    const legacyOnlyFingerprint = createHash('sha256').update(JSON.stringify({
      chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
      projects: [
        {
          projectId: 'project-a',
          apiKeyEnv: 'GEMINI_API_KEY_1',
          apiKey: 'key-a',
          keyFingerprint: createHash('sha256').update('key-a').digest('hex'),
          modelLimits: {
            'gemini-3.5-flash-lite': AI_POLICY.geminiModelLimits['gemini-3.5-flash-lite'],
            'gemini-3.1-flash-lite': AI_POLICY.geminiModelLimits['gemini-3.1-flash-lite'],
            'gemini-3.8-flash': AI_POLICY.geminiModelLimits['gemini-3.8-flash'],
          },
        },
        {
          projectId: 'project-b',
          apiKeyEnv: 'GEMINI_API_KEY_2',
          apiKey: 'key-b',
          keyFingerprint: createHash('sha256').update('key-b').digest('hex'),
          modelLimits: {
            'gemini-3.5-flash-lite': AI_POLICY.geminiModelLimits['gemini-3.5-flash-lite'],
            'gemini-3.1-flash-lite': AI_POLICY.geminiModelLimits['gemini-3.1-flash-lite'],
            'gemini-3.8-flash': AI_POLICY.geminiModelLimits['gemini-3.8-flash'],
          },
        },
      ],
    })).digest('hex');
    expect(policy.capabilityCandidates['companion-text'][0]!.routeVersion).toBe(legacyOnlyFingerprint);
    expect(policy.companion.profileVersion).toBe(`${AI_POLICY.companion.profileVersion}@${legacyOnlyFingerprint.slice(0, 32)}`);
  });

  it('rotates projects within Primary model tier before falling back to Secondary model tier', async () => {
    const { service, profiles, quota } = setup();
    const candidates = [
      { ...profile('project-a'), capability: 'research-text', model: 'gemini-4-hydrogen', requiredScope: 'ai:research:use' },
      { ...profile('project-b'), capability: 'research-text', model: 'gemini-4-hydrogen', requiredScope: 'ai:research:use' },
      { ...profile('project-a'), capability: 'research-text', model: 'gemini-3.5-flash-lite', requiredScope: 'ai:research:use' },
      { ...profile('project-b'), capability: 'research-text', model: 'gemini-3.5-flash-lite', requiredScope: 'ai:research:use' },
    ];
    (profiles as any).getCapabilityCandidates = vi.fn(() => candidates);

    // startIndex = 1 starts at project-b (Primary). When project-b Primary is exhausted, it MUST rotate to project-a Primary (NOT project-a Secondary).
    quota.inspectCapacity.mockImplementation(async ({ projectId, model }: any) => {
      if (model === 'gemini-4-hydrogen' && projectId === 'project-b') {
        return { available: false, reason: 'QUOTA_EXCEEDED' };
      }
      return { available: true };
    });

    const first = await (service as any).resolveCapabilityProfile('research-text', true, candidates, 1);
    expect(first.state).toBe('AVAILABLE');
    expect(first.profile.model).toBe('gemini-4-hydrogen');
    expect(first.profile.projectId).toBe('project-a');

    // Only when ALL Primary tier projects are exhausted should it fall back to Secondary tier (project-b first since startIndex = 1).
    quota.inspectCapacity.mockImplementation(async ({ model }: any) => {
      if (model === 'gemini-4-hydrogen') {
        return { available: false, reason: 'QUOTA_EXCEEDED' };
      }
      return { available: true };
    });

    const fallback = await (service as any).resolveCapabilityProfile('research-text', true, candidates, 1);
    expect(fallback.state).toBe('AVAILABLE');
    expect(fallback.profile.model).toBe('gemini-3.5-flash-lite');
    expect(fallback.profile.projectId).toBe('project-b');
  });

  it('decouples research-text from companion pinning in operationalCandidates when developmentSession is active', () => {
    const now = Date.now();
    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: now - 60_000,
      expiresAt: now + 300_000,
      definition: {
        id: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id,
        operational: {
          companion: { model: 'gemini-3.5-flash-lite', projectId: 'project-a', profileVersion: 'companion-v1', termsVersion: 'companion-terms-v1' },
          operator: { model: 'gemini-3.8-flash', projectId: 'project-a', profileVersion: 'op-v1', termsVersion: 'op-terms-v1' },
        },
      },
    } as any);
    try {
      const { service } = setup();
      const pool = [
        { ...profile('project-a'), capability: 'research-text', model: 'gemini-4-hydrogen', freeTier: true },
        { ...profile('project-b'), capability: 'research-text', model: 'gemini-4-hydrogen', freeTier: true },
        { ...profile('project-a'), capability: 'research-text', model: 'gemini-3.5-flash-lite', freeTier: true },
        { ...profile('project-b'), capability: 'research-text', model: 'gemini-3.5-flash-lite', freeTier: true },
      ];
      const filtered = (service as any).operationalCandidates('research-text', pool);
      expect(filtered.map((c: any) => `${c.model}@${c.projectId}`)).toEqual([
        'gemini-4-hydrogen@project-a',
        'gemini-4-hydrogen@project-b',
        'gemini-3.5-flash-lite@project-a',
        'gemini-3.5-flash-lite@project-b',
      ]);
    } finally {
      devSpy.mockRestore();
    }
  });

  it('prevents preferredModel from bypassing task chain, demo project/route, or routing constraints', async () => {
    const now = Date.now();
    // 1. task chain constraint: preferredModel outside AI_POLICY.geminiTaskChains is rejected
    const { service, prisma, profiles } = setup();
    const baseProfile = profiles.getCapabilityProfile() as any;
    const turnId = randomUUID();
    const reqId = randomUUID();
    const conversationId = randomUUID();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({
      ownerId: 'operator-owner-1',
      conversationId,
      acceptedAt: new Date(now),
      conversation: { ownerId: 'operator-owner-1', createdAt: new Date(now) },
    });
    const companionInput = { approvedProfile: { id: 'companion', version: baseProfile.profileVersion }, query: 'Hi', messages: [], passages: [], retrievalReason: 'NO_MATCH' };
    const companionReq = {
      requestId: reqId,
      purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: reqId, conversationId, turnId },
      inputHash: serviceBodyHash(companionInput),
      inputSchema: 'companion.generation.v1' as const,
      dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: baseProfile.termsVersion, profileVersion: baseProfile.profileVersion, accepted: true },
      input: companionInput,
      options: { maxOutputTokens: 1000, preferredModel: 'gemini-3.8-flash' },
      deadlineAt: new Date(now + 60_000).toISOString(),
    };
    (profiles as any).getCapabilityCandidates = vi.fn(() => [
      { ...profile('project-a'), capability: 'companion-text', model: 'gemini-3.8-flash', requiredScope: 'ai:companion:use' },
    ]);
    await expect(service.submitCapability('ai-service', companionReq, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // 2. routing constraint: preferredModel cannot bypass routing by falling back to unrouted getCapabilityCandidates
    const { service: routedSvc, prisma: routedPrisma, profiles: routedProfiles } = setup();
    const routedBaseProfile = routedProfiles.getCapabilityProfile() as any;
    const routedTurnId = randomUUID();
    const routedReqId = randomUUID();
    const routedConvId = randomUUID();
    const routedInput = { approvedProfile: { id: 'companion', version: routedBaseProfile.profileVersion }, query: 'Hi', messages: [], passages: [], retrievalReason: 'NO_MATCH' };
    routedPrisma.learningCompanionTurn.findUnique.mockResolvedValue({
      ownerId: 'operator-owner-1',
      conversationId: routedConvId,
      acceptedAt: new Date(now),
      conversation: { ownerId: 'operator-owner-1', createdAt: new Date(now) },
    });
    const routingRequirements = deriveAgentRoutingRequirements('COMPANION_INITIAL', 'companion.generation.v1', routedInput, false);
    const routedReq = {
      requestId: routedReqId,
      purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: routedTurnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: routedReqId, conversationId: routedConvId, turnId: routedTurnId },
      inputHash: serviceBodyHash(routedInput),
      inputSchema: 'companion.generation.v1' as const,
      dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: routedBaseProfile.termsVersion, profileVersion: routedBaseProfile.profileVersion, accepted: true },
      routingRequirements,
      input: routedInput,
      options: { maxOutputTokens: 1000, preferredModel: 'gemini-4-hydrogen' },
      deadlineAt: new Date(now + 60_000).toISOString(),
    };
    (routedProfiles as any).getCapabilityCandidates = vi.fn((_purpose: string, _enabledOnly: boolean, routing?: unknown) => {
      if (routing) {
        return [{ ...profile('project-a'), capability: 'companion-text', model: 'gemini-3.5-flash-lite', freeTier: true, requiredScope: 'ai:companion:use' }];
      }
      return [{ ...profile('project-a'), capability: 'companion-text', model: 'gemini-4-hydrogen', freeTier: true, requiredScope: 'ai:companion:use' }];
    });
    await expect(routedSvc.submitCapability('ai-service', routedReq, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // 3. demo constraint: preferredModel cannot select a candidate from another projectId or paid tier
    const { service: demoSvc, prisma: demoPrisma, profiles: demoProfiles } = setup();
    const demoBaseProfile = demoProfiles.getCapabilityProfile() as any;
    const demoTurnId = randomUUID();
    const demoReqId = randomUUID();
    const demoConvId = randomUUID();
    const demoInput = { approvedProfile: { id: 'companion', version: demoBaseProfile.profileVersion }, query: 'Hi', messages: [], passages: [], retrievalReason: 'NO_MATCH' };
    demoPrisma.learningCompanionTurn.findUnique.mockResolvedValue({
      ownerId: 'operator-owner-1',
      conversationId: demoConvId,
      acceptedAt: new Date(now),
      conversation: { ownerId: 'operator-owner-1', createdAt: new Date(now) },
    });
    vi.spyOn(demoSvc as any, 'authorizeResearchDemo').mockResolvedValue({
      definition: {
        companion: { projectId: 'project-a', model: 'gemini-3.5-flash-lite', profileVersion: demoBaseProfile.profileVersion, termsVersion: demoBaseProfile.termsVersion },
        research: { projectId: 'project-a', model: 'gemini-4-hydrogen', profileVersion: demoBaseProfile.profileVersion, termsVersion: demoBaseProfile.termsVersion },
      },
    });
    const demoReq = {
      requestId: demoReqId,
      purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: demoTurnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: demoReqId, conversationId: demoConvId, turnId: demoTurnId },
      inputHash: serviceBodyHash(demoInput),
      inputSchema: 'companion.generation.v1' as const,
      dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: demoBaseProfile.termsVersion, profileVersion: demoBaseProfile.profileVersion, accepted: true },
      input: demoInput,
      options: { maxOutputTokens: 1000, preferredModel: 'gemini-4-hydrogen' },
      deadlineAt: new Date(now + 60_000).toISOString(),
    };
    (demoProfiles as any).getCapabilityCandidates = vi.fn(() => [
      { ...profile('project-a'), capability: 'companion-text', model: 'gemini-4-hydrogen', freeTier: false, requiredScope: 'ai:companion:use' },
      { ...profile('project-b'), capability: 'companion-text', model: 'gemini-4-hydrogen', freeTier: true, requiredScope: 'ai:companion:use' },
    ]);
    await expect(demoSvc.submitCapability('ai-service', demoReq, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('permits Secondary preferredModel during assertDispatch when researchDemoGrant pins Primary on the same projectId and profileVersion', async () => {
    const now = Date.now();
    const { service, prisma, profiles, wire, requests, attempts } = setup();
    const actorId = 'demo-actor-fallback';
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const taskId = randomUUID();
    const route = {
      model: 'gemini-4-hydrogen' as const,
      projectId: 'project-a',
      profileVersion: AI_POLICY.research.profileVersion,
      termsVersion: AI_POLICY.research.termsVersion,
    };
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic blueprint',
      seeds: [],
      language: 'vi' as const,
      researchMode: 'APP_BLUEPRINT' as const,
      consent: { termsVersion: route.termsVersion, profileVersion: route.profileVersion, accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'PO-DEMO-FALLBACK-TEST',
      freeTierEvidence: { ref: 'ai-studio-free', projectId: route.projectId, checkedAt: new Date(now - 60_000).toISOString(), billingDisabled: true as const },
      actorId,
      startsAt: new Date(now - 60_000).toISOString(),
      expiresAt: new Date(now + 15 * 60_000).toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Shorten MVP',
      sourcePolicyVersion: 'publisher-index-v1' as const,
      research: { ...route, calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: {
        model: 'gemini-3.5-flash-lite' as const,
        projectId: route.projectId,
        profileVersion: AI_POLICY.companion.profileVersion,
        termsVersion: AI_POLICY.companion.termsVersion,
        calls: 2,
        inputTokens: 8_000,
        outputTokens: 3_000,
      },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0 as const,
      concurrency: 1 as const,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const secondaryProfile = {
        ...profile('project-a'),
        capability: 'research-text' as const,
        model: 'gemini-3.5-flash-lite',
        profileVersion: route.profileVersion,
        termsVersion: route.termsVersion,
        freeTier: true,
        requiredScope: 'ai:research:use',
      };
      profiles.getCapabilityCandidates.mockReturnValue([
        { ...secondaryProfile, model: 'gemini-4-hydrogen' },
        secondaryProfile,
      ]);
      const planRequestId = randomUUID();
      const input = {
        goal: storedInput.goal,
        researchMode: 'APP_BLUEPRINT' as const,
        language: 'vi' as const,
        seeds: [],
      };
      const reqInputHash = serviceBodyHash(input);
      const deadlineAt = new Date(now + 60_000).toISOString();
      const ownerRecord = {
        id: taskId,
        ownerId: actorId,
        requestId: researchRequestId,
        revision: 1,
        status: 'PLANNING',
        writerGeneration: 1,
        workflowEpoch: 1,
        leaseToken: 1,
        leaseUntil: new Date(now + 60_000),
        deadlineAt: new Date(now + 60_000),
        sourcePolicyVersion: 'publisher-index-v1',
        profileVersion: route.profileVersion,
        termsVersion: route.termsVersion,
        acceptedAt: new Date(now),
        conversationId,
        input: storedInput,
        usageJournal: {
          version: 1,
          engine: 'LANGGRAPH_V1',
          executionSessionId: resolveCurrentResearchExecutionSessionId(1),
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
          backupClaims: {},
          phaseIntents: {},
          stepIntents: {
            'PLAN:1:1:0:PRIMARY': {
              requestId: planRequestId,
              phase: 'PLAN',
              providerKind: 'PRIMARY',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 1,
              stepOrdinal: 0,
              resourceRevision: 1,
              asOf: deadlineAt,
              effectiveDeadlineAt: deadlineAt,
              inputHash: reqInputHash,
              sourcePolicyVersion: 'publisher-index-v1',
            },
          },
          resultCandidate: null,
        },
      };
      prisma.researchTask = {
        findUnique: vi.fn().mockResolvedValue(ownerRecord),
      };
      prisma.learningCompanionTurn = {
        findUnique: vi.fn().mockResolvedValue(null),
      };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map(row => ({
        ...row, attempts: attempts.filter(attempt => attempt.requestRowId === row.id),
      })));
      const capReq = {
        requestId: planRequestId,
        purpose: 'research-text' as const,
        resource: { kind: 'RESEARCH_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, actorId, taskId, conversationId, requestId: planRequestId },
        inputHash: reqInputHash,
        inputSchema: 'research.plan.v2' as const,
        dataPolicy: 'GENERAL' as const,
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
        input,
        options: { maxOutputTokens: 1_200, preferredModel: 'gemini-3.5-flash-lite' },
        deadlineAt,
      };
      const result = await service.submitCapability('ai-service', capReq, ['ai:research:use'], undefined, {
        taskId,
        workflowEpoch: 1,
        leaseToken: 1,
        inferenceWorkflowEpoch: 1,
      });
      expect(result.status).toBe('SETTLED');
      expect(wire.generate).toHaveBeenCalledTimes(1);

      // Now verify Secondary preferredModel is ALSO allowed after Primary (gemini-4-hydrogen) failed with definitive HTTP 503 CERTAINTY=SENT!
      const priorPrimaryReqId = randomUUID();
      const fallbackPlanReqId = randomUUID();
      const priorPrimaryReqRowId = randomUUID();
      const priorPrimaryRow = {
        id: priorPrimaryReqRowId,
        callerService: 'ai-service',
        requestId: priorPrimaryReqId,
        capability: 'research-text',
        purpose: 'research-text',
        provider: 'gemini',
        model: 'gemini-4-hydrogen',
        projectId: 'project-a',
        ownerResourceRef: requests[0]!.ownerResourceRef,
        inputHash: reqInputHash,
        deadlineAt: new Date(deadlineAt),
        dispatchGeneration: 1,
        status: 'UNKNOWN',
        routingSnapshot: { researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) },
      };
      requests.length = 0;
      attempts.length = 0;
      requests.push(priorPrimaryRow);
      attempts.push(
        {
          id: randomUUID(),
          attemptId: randomUUID(),
          requestRowId: priorPrimaryReqRowId,
          phase: 'COUNT_TOKENS',
          dispatchState: 'SETTLED',
          outcome: 'COUNTED',
          reservedInputTokens: null,
          observedInputTokens: 600,
          reservedOutputTokens: null,
          observedOutputTokens: 0,
          deadlineAt: new Date(deadlineAt),
          request: priorPrimaryRow,
        },
        {
          id: randomUUID(),
          attemptId: randomUUID(),
          requestRowId: priorPrimaryReqRowId,
          phase: 'GENERATE',
          dispatchState: 'UNKNOWN',
          outcome: 'GENERATE_TRANSIENT_SERVER_ERROR_503|HTTP=503|CERTAINTY=SENT',
          reservedInputTokens: 600,
          observedInputTokens: null,
          reservedOutputTokens: RESEARCH_GRAPH_BOUNDS.planOutputTokens,
          observedOutputTokens: null,
          deadlineAt: new Date(deadlineAt),
          request: priorPrimaryRow,
        },
      );
      ownerRecord.usageJournal.stepIntents['PLAN:1:1:0:PRIMARY'] = {
        requestId: priorPrimaryReqId,
        phase: 'PLAN',
        providerKind: 'PRIMARY',
        taskWorkflowEpoch: 1,
        inferenceWorkflowEpoch: 1,
        stepOrdinal: 0,
        resourceRevision: 1,
        asOf: deadlineAt,
        effectiveDeadlineAt: deadlineAt,
        inputHash: reqInputHash,
        sourcePolicyVersion: 'publisher-index-v1',
      };
      ownerRecord.usageJournal.stepIntents['PLAN:1:1:0:PRIMARY:FB:1'] = {
        requestId: fallbackPlanReqId,
        phase: 'PLAN',
        providerKind: 'PRIMARY',
        taskWorkflowEpoch: 1,
        inferenceWorkflowEpoch: 1,
        stepOrdinal: 0,
        resourceRevision: 1,
        asOf: deadlineAt,
        effectiveDeadlineAt: deadlineAt,
        inputHash: reqInputHash,
        sourcePolicyVersion: 'publisher-index-v1',
      };
      const fbResult = await service.submitCapability('ai-service', { ...capReq, requestId: fallbackPlanReqId, provenance: { ...capReq.provenance, requestId: fallbackPlanReqId } }, ['ai:research:use'], undefined, {
        taskId,
        workflowEpoch: 1,
        leaseToken: 1,
        inferenceWorkflowEpoch: 1,
      });
      expect(fbResult.status).toBe('SETTLED');
      expect(wire.generate).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('reserves structured input headroom on gemini-4-hydrogen research requests so countTokens schema omission does not trip OVER_RESERVATION', async () => {
    const { service, prisma, profiles, requests, attempts, usage } = setup({ countTokens: async () => 622 });
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const planReqId = randomUUID();
    const actorId = 'nexedu-canonical-student-free';
    const now = Date.now();
    const deadlineAt = new Date(now + 60_000);
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic app',
      researchMode: 'APP_BLUEPRINT' as const,
      language: 'vi' as const,
      seeds: [] as string[],
      consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'TEST-GRANT-HEADROOM',
      freeTierEvidence: { ref: 'FREE-TIER-1070931697961', projectId: '1070931697961', checkedAt: new Date(now - 20_000).toISOString(), billingDisabled: true },
      actorId,
      startsAt: new Date(now - 10_000).toISOString(),
      expiresAt: deadlineAt.toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Narrow MVP',
      sourcePolicyVersion: 'publisher-index-v1',
      research: { model: 'gemini-4-hydrogen', projectId: '1070931697961', profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1', calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1', calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0,
      concurrency: 1,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const reqInput = {
        goal: storedInput.goal,
        researchMode: 'APP_BLUEPRINT' as const,
        language: 'vi' as const,
        seeds: [] as string[],
      };
      const reqInputHash = serviceBodyHash(reqInput);
      (prisma as any).researchTask = {
        findUnique: vi.fn(async () => ({
          id: taskId, ownerId: actorId, requestId: researchRequestId, revision: 1, status: 'PLANNING',
          writerGeneration: 1, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1,
          leaseUntil: deadlineAt, deadlineAt, sourcePolicyVersion: 'publisher-index-v1',
          profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1',
          acceptedAt: new Date(now), conversationId, input: storedInput,
          usageJournal: {
            version: 1, engine: 'LANGGRAPH_V1', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
            boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
            cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
            adaptationUsed: false, plan: null, pendingActions: [], actionHistory: [],
            candidateRefs: [], evidenceRefs: [], observation: null, lastDecision: null,
            readDebits: [], backupClaims: {}, phaseIntents: {},
            stepIntents: {
              'PLAN:1:1:0:PRIMARY': {
                requestId: planReqId, phase: 'PLAN', providerKind: 'PRIMARY', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 1,
                stepOrdinal: 0, resourceRevision: 1, asOf: deadlineAt.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
                inputHash: reqInputHash, sourcePolicyVersion: 'publisher-index-v1',
              },
            },
            resultCandidate: null,
          },
        })),
      };
      prisma.learningCompanionTurn = { findUnique: vi.fn(async () => null) };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map((row) => ({
        ...row, attempts: attempts.filter((attempt) => attempt.requestRowId === row.id),
      })));
      const primaryProfile = {
        ...profile('1070931697961'),
        capability: 'research-text' as const, model: 'gemini-4-hydrogen',
        profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1',
        freeTier: true, requiredScope: 'ai:research:use', maxOutputTokens: 6_000,
      };
      profiles.getCapabilityProfile.mockReturnValue(primaryProfile as any);
      profiles.getCapabilityCandidates.mockReturnValue([primaryProfile] as any);
      profiles.prepare.mockReturnValue({
        kind: 'RESEARCH_PLAN',
        countTokensBody: '{"generateContentRequest":{"model":"models/gemini-4-hydrogen"}}',
        generationBody: JSON.stringify({ contents: [{ parts: [{ text: 'Dental' }] }] }),
        maxOutputTokens: 1_200,
      } as any);
      profiles.extract.mockReturnValue({
        result: { version: 1, subQuestions: [], queries: [], publisherFamilies: [], clarificationNeeded: false },
        usage: { inputTokens: 1_503, outputTokens: 1_047 },
        responseHash: 'e'.repeat(64),
      } as any);

      const res = await service.submitCapability('ai-service', {
        requestId: planReqId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM', actorId, taskId, conversationId, requestId: planReqId },
        inputHash: reqInputHash,
        inputSchema: 'research.plan.v2',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1' },
        input: reqInput,
        options: { maxOutputTokens: 1_200 },
        deadlineAt: deadlineAt.toISOString(),
      }, ['ai:research:use'], undefined, { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1 });

      expect(res.status).toBe('SETTLED');
      const genAttempt = attempts.find((a) => a.phase === 'GENERATE')!;
      expect(genAttempt.dispatchState).toBe('SETTLED');
      expect(genAttempt.reservedInputTokens).toBeGreaterThanOrEqual(622 + 1_500);
      expect(genAttempt.observedInputTokens).toBe(1_503);
      expect(usage.every((u) => u.reservedUsdMicros === 0n)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('allows subsequent SYNTH dispatch under researchDemoGrant when a prior DECIDE step terminated FAILED with definitive HTTP=400 CERTAINTY=SENT', async () => {
    const { service, prisma, profiles, requests, attempts } = setup({ countTokens: async () => 800 });
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const decideReqId = randomUUID();
    const synthReqId = randomUUID();
    const actorId = 'nexedu-canonical-student-free';
    const now = Date.now();
    const deadlineAt = new Date(now + 60_000);
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic app',
      researchMode: 'APP_BLUEPRINT' as const,
      language: 'vi' as const,
      seeds: [] as string[],
      consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'TEST-GRANT-SYNTH-AFTER-DECIDE-FAIL',
      freeTierEvidence: { ref: 'FREE-TIER-1070931697961', projectId: '1070931697961', checkedAt: new Date(now - 20_000).toISOString(), billingDisabled: true },
      actorId,
      startsAt: new Date(now - 10_000).toISOString(),
      expiresAt: deadlineAt.toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Narrow MVP',
      sourcePolicyVersion: 'publisher-index-v1',
      research: { model: 'gemini-4-hydrogen', projectId: '1070931697961', profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1', calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1', calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0,
      concurrency: 1,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const synthInput = { goal: storedInput.goal, researchMode: 'APP_BLUEPRINT' as const, language: 'vi' as const, seeds: [] as string[], evidencePacket: [] };
      const synthInputHash = serviceBodyHash(synthInput);
      const actorHash = createHash('sha256').update(actorId).digest('hex');
      const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
      const priorDecideRowId = randomUUID();
      requests.push({
        id: priorDecideRowId, callerService: 'ai-service', requestId: decideReqId, capability: 'research-text', purpose: 'research-text',
        provider: 'gemini', model: 'gemini-4-hydrogen', projectId: '1070931697961', ownerResourceRef,
        inputHash: 'c'.repeat(64), deadlineAt, dispatchGeneration: 1, status: 'FAILED',
        routingSnapshot: { researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) },
      });
      attempts.push(
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorDecideRowId, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          outcome: 'COUNTED', reservedInputTokens: null, observedInputTokens: 1_900, reservedOutputTokens: null, observedOutputTokens: null, deadlineAt },
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorDecideRowId, phase: 'GENERATE', dispatchState: 'UNKNOWN',
          outcome: `GENERATE_BAD_REQUEST_400|ORIGIN=GEMINI|HOP=AI_GEMINI_TRANSPORT|HTTP=400|NETWORK=NONE|ABORT=NONE|ELAPSED_MS=300|REMAINING_MS=10000|REQUEST_ID=${decideReqId}|ATTEMPT_ID=${randomUUID()}|CERTAINTY=SENT`,
          reservedInputTokens: 4_000, observedInputTokens: null, reservedOutputTokens: 300, observedOutputTokens: null, deadlineAt },
      );
      (prisma as any).researchTask = {
        findUnique: vi.fn(async () => ({
          id: taskId, ownerId: actorId, requestId: researchRequestId, revision: 2, status: 'SYNTHESIZING',
          writerGeneration: 1, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1,
          leaseUntil: deadlineAt, deadlineAt, sourcePolicyVersion: 'publisher-index-v1',
          profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1',
          acceptedAt: new Date(now), conversationId, input: storedInput,
          usageJournal: {
            version: 1, engine: 'LANGGRAPH_V1', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
            boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
            cursor: 'SYNTHESIZE', logicalStepOrdinal: 2, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
            adaptationUsed: false, plan: null, pendingActions: [], actionHistory: [],
            candidateRefs: [], evidenceRefs: [], observation: null, lastDecision: null,
            readDebits: [], backupClaims: {}, phaseIntents: {},
            stepIntents: {
              'DECIDE:1:1:1:PRIMARY': {
                requestId: decideReqId, phase: 'DECIDE', providerKind: 'PRIMARY', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 1,
                stepOrdinal: 1, resourceRevision: 2, asOf: deadlineAt.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
                inputHash: 'c'.repeat(64), sourcePolicyVersion: 'publisher-index-v1',
              },
              'SYNTH:1:1:2:PRIMARY': {
                requestId: synthReqId, phase: 'SYNTH', providerKind: 'PRIMARY', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 1,
                stepOrdinal: 2, resourceRevision: 2, asOf: deadlineAt.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
                inputHash: synthInputHash, sourcePolicyVersion: 'publisher-index-v1',
              },
            },
            resultCandidate: null,
          },
        })),
      };
      prisma.learningCompanionTurn = { findUnique: vi.fn(async () => null) };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map((row) => ({
        ...row, attempts: attempts.filter((attempt) => attempt.requestRowId === row.id),
      })));
      const primaryProfile = {
        ...profile('1070931697961'),
        capability: 'research-text' as const, model: 'gemini-4-hydrogen',
        profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1',
        freeTier: true, requiredScope: 'ai:research:use', maxOutputTokens: 6_000,
      };
      profiles.getCapabilityProfile.mockReturnValue(primaryProfile as any);
      profiles.getCapabilityCandidates.mockReturnValue([primaryProfile] as any);
      profiles.prepare.mockReturnValue({
        kind: 'RESEARCH_SYNTH',
        countTokensBody: '{"generateContentRequest":{"model":"models/gemini-4-hydrogen"}}',
        generationBody: JSON.stringify({ contents: [{ parts: [{ text: 'Dental synth' }] }] }),
        maxOutputTokens: 4_500,
      } as any);
      profiles.extract.mockReturnValue({
        result: { result: { version: 1, status: 'COMPLETE', summary: 'ok', findings: [], sources: [], conflicts: [], limitations: [], asOf: deadlineAt.toISOString() }, providerCalls: 2 },
        usage: { inputTokens: 2_000, outputTokens: 1_500 },
        responseHash: 'f'.repeat(64),
      } as any);

      const res = await service.submitCapability('ai-service', {
        requestId: synthReqId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, conversationId, requestId: synthReqId },
        inputHash: synthInputHash,
        inputSchema: 'research.synthesize.v1',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1' },
        input: synthInput,
        options: { maxOutputTokens: 4_500 },
        deadlineAt: deadlineAt.toISOString(),
      }, ['ai:research:use'], undefined, { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1 });

      expect(res.status).toBe('SETTLED');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('allows Agent 1 companion-text follow-up under researchDemoGrant when prior research-text task had terminal 503/NOT_SENT fallback rows', async () => {
    const { service, prisma, profiles, requests, attempts } = setup({ countTokens: async () => 500 });
    const taskId = randomUUID();
    const turnId = randomUUID();
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const failedPlanReqId = randomUUID();
    const turnCapReqId = randomUUID();
    const actorId = 'nexedu-canonical-student-free';
    const now = Date.now();
    const deadlineAt = new Date(now + 60_000);
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic app',
      researchMode: 'APP_BLUEPRINT' as const,
      language: 'vi' as const,
      seeds: [] as string[],
      consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'TEST-GRANT-COMPANION-AFTER-FALLBACK',
      freeTierEvidence: { ref: 'FREE-TIER-1070931697961', projectId: '1070931697961', checkedAt: new Date(now - 20_000).toISOString(), billingDisabled: true },
      actorId,
      startsAt: new Date(now - 10_000).toISOString(),
      expiresAt: deadlineAt.toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Narrow MVP',
      sourcePolicyVersion: 'publisher-index-v1',
      research: { model: 'gemini-4-hydrogen', projectId: '1070931697961', profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1', calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1', calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0,
      concurrency: 1,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const actorHash = createHash('sha256').update(actorId).digest('hex');
      const taskResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
      const priorResearchRowId = randomUUID();
      requests.push({
        id: priorResearchRowId, callerService: 'ai-service', requestId: failedPlanReqId, capability: 'research-text', purpose: 'research-text',
        provider: 'gemini', model: 'gemini-4-hydrogen', projectId: '1070931697961', ownerResourceRef: taskResourceRef,
        inputHash: 'd'.repeat(64), deadlineAt, dispatchGeneration: 1, status: 'UNKNOWN',
        routingSnapshot: { researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) },
      });
      attempts.push(
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorResearchRowId, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          outcome: 'COUNTED', reservedInputTokens: null, observedInputTokens: 622, reservedOutputTokens: null, observedOutputTokens: null, deadlineAt },
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorResearchRowId, phase: 'GENERATE', dispatchState: 'UNKNOWN',
          outcome: `GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|HOP=AI_GEMINI_TRANSPORT|HTTP=503|NETWORK=NONE|ABORT=NONE|ELAPSED_MS=2000|REMAINING_MS=30000|REQUEST_ID=${failedPlanReqId}|ATTEMPT_ID=${randomUUID()}|CERTAINTY=SENT`,
          reservedInputTokens: 2122, observedInputTokens: null, reservedOutputTokens: 1200, observedOutputTokens: null, deadlineAt },
      );
      (prisma as any).researchTask = {
        findUnique: vi.fn(async () => ({
          id: taskId, resultHash: 'a'.repeat(64), workflowEpoch: 1, conversationId,
          status: 'COMPLETED', handoffStatus: 'JOINED', evidence: [], workingExpiresAt: deadlineAt,
          sourcePolicyVersion: grant.sourcePolicyVersion, usageJournal: { engine: 'LANGGRAPH_V1' }, input: storedInput,
        })),
        findMany: vi.fn(async () => [{ id: taskId, usageJournal: { engine: 'LANGGRAPH_V1' } }]),
      };
      prisma.learningCompanionTurn = {
        findUnique: vi.fn(async () => ({
          id: turnId, ownerId: actorId, conversationId, requestId: followUpRequestId, revision: 1, writerGeneration: 1,
          status: 'RUNNING', leaseUntil: deadlineAt, acceptedAt: new Date(now), input: { text: grant.followUpText },
          conversation: {
            ownerId: actorId, status: 'ACTIVE', projectId: '1070931697961', model: 'gemini-3.5-flash-lite',
            profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1',
          },
        })),
      };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map((row) => ({
        ...row, attempts: attempts.filter((attempt) => attempt.requestRowId === row.id),
      })));
      const companionProfile = {
        ...profile('1070931697961'),
        capability: 'companion-text' as const, model: 'gemini-3.5-flash-lite',
        profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1',
        freeTier: true, requiredScope: 'ai:companion:use', maxOutputTokens: 3_000,
      };
      profiles.getCapabilityProfile.mockReturnValue(companionProfile as any);
      profiles.getCapabilityCandidates.mockReturnValue([companionProfile] as any);
      profiles.prepare.mockReturnValue({
        kind: 'COMPANION',
        countTokensBody: '{"generateContentRequest":{"model":"models/gemini-3.5-flash-lite"}}',
        generationBody: JSON.stringify({ contents: [{ parts: [{ text: 'Narrow MVP' }] }] }),
        maxOutputTokens: 2_000,
      } as any);
      profiles.extract.mockReturnValue({
        result: { kind: 'FINAL', blocks: [{ text: 'Keep core booking', citationRefs: [] }], groundingStatus: 'GENERAL',
          researchUseSelection: { version: 1, childTaskId: taskId, resultHash: 'a'.repeat(64), usedFindingIds: ['f1'], decisionEffect: 'DECISION' } },
        usage: { inputTokens: 800, outputTokens: 200 },
        responseHash: 'b'.repeat(64),
      } as any);
      const compInput = {
        approvedProfile: { id: 'companion.default', version: 'v1' }, query: grant.followUpText, messages: [], passages: [], retrievalReason: 'NO_MATCH',
        researchContext: [{ childTaskId: taskId, resultHash: 'a'.repeat(64), workflowEpoch: 1, disposition: 'ANSWER', summary: 'summary', findings: [] }],
      };
      const res = await service.submitCapability('ai-service', {
        requestId: turnCapReqId,
        purpose: 'companion-text',
        resource: { kind: 'COMPANION_TURN', id: turnId, revision: 1 },
        provenance: { source: 'SYSTEM', actorId, conversationId, turnId, requestId: turnCapReqId },
        inputHash: serviceBodyHash(compInput),
        inputSchema: 'companion.generation.v1',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, termsVersion: 'companion-free-general-20261024-v1', profileVersion: AI_POLICY.companion.profileVersion },
        input: compInput,
        options: { maxOutputTokens: 2_000 },
        deadlineAt: deadlineAt.toISOString(),
      }, ['ai:companion:use']);

      expect(res.status).toBe('SETTLED');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps approved capability enabled: true while reporting DEGRADED/UNAVAILABLE health (Always-Enabled Provider Policy)', async () => {
    const { service, quota, profiles } = setup();
    const careerProfile = {
      ...profile('1070931697961'),
      capability: 'career-intelligence' as const,
      requiredScope: 'ai:career:generate',
    };
    (profiles as any).getCapabilityCandidates = vi.fn(() => [careerProfile]);
    (profiles as any).getAllCapabilityProfiles = vi.fn(() => [careerProfile]);
    quota.inspectCapacity.mockResolvedValue({ available: false, reason: 'COOLDOWN' } as any);

    const single = await service.getCapabilityProfile('career-intelligence', ['ai:career:generate']);
    expect(single).toMatchObject({ enabled: true, configured: true, health: 'DEGRADED', availabilityReason: 'PROJECT_QUOTA_EXCEEDED' });

    const runtime = await service.getRuntimeCapabilities();
    expect(runtime.providerDispatchEnabled).toBe(true);
    expect(runtime.capabilities[0]).toMatchObject({ capability: 'career-intelligence', enabled: true, health: 'DEGRADED' });
  });

  it('initializes FRESH_DAY instead of self-locking into HOLD when quotaCheckpoint lacks a pool entry', async () => {
    const { service, prisma } = setup();
    const pool = geminiQuotaPoolKey('415316540602', 'gemini-4-hydrogen');
    const window = geminiQuotaWindow(Date.now());
    const checkpointData: any = { version: 1, pools: {} };
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', quotaCheckpoint: checkpointData });

    const recovered = await (service as any).recoverQuota(pool, window);
    expect(recovered).toMatchObject({ dayRequests: 0, minuteRequests: 0, minuteTokens: 0, attemptIds: [] });
    expect(prisma.aiRuntimeAuthority.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        quotaCheckpoint: expect.objectContaining({
          pools: expect.objectContaining({
            [pool]: expect.objectContaining({ source: 'FRESH_DAY', pacificDay: window.pacificDay }),
          }),
        }),
      }),
    }));
  });

  it('keeps a definitively rejected Gemini project pinned and records the next project as a linked request', async () => {
    const primary = { ...profile('1070931697961'), capability: 'career-intelligence' as const, model: 'gemini-3.5-flash-lite', requiredScope: 'ai:career:generate' };
    const secondary = { ...profile('415316540602'), capability: 'career-intelligence' as const, model: 'gemini-3.5-flash-lite', requiredScope: 'ai:career:generate' };
    const { service, profiles, transport, requests, attempts } = setup();
    (profiles as any).getCapabilityCandidates = vi.fn(() => [primary, secondary]);
    let call = 0;
    transport.generate.mockImplementation(async (...args: any[]) => {
      await args[4]?.();
      call += 1;
      if (call === 1) throw new GeminiProviderError('GENERATE', 429, 30_000, 'RATE_LIMIT_EXCEEDED', 'RESOURCE_EXHAUSTED', [], undefined, undefined, 'SENT');
      return { body: { text: '{"mentions":[]}' }, responseHash: 'b'.repeat(64) };
    });

    const body: AiCapabilityRequest = {
      ...request(),
      purpose: 'career-intelligence',
      resource: { kind: 'CAREER_PROFILE', id: 'actor-1' },
      provenance: { source: 'LEARNING_FACADE', requestId: '' },
    };
    body.provenance.requestId = body.requestId;

    const settled = await service.submitCapability('learning-service', body, ['ai:career:generate']);
    expect(settled.status).toBe('SETTLED');
    expect(call).toBe(2);
    expect(requests[0]!).toMatchObject({ projectId: '1070931697961', status: 'FAILED' });
    expect(requests[1]!).toMatchObject({ projectId: '415316540602', status: 'SETTLED',
      routingSnapshot: { fallbackRootRequestId: body.requestId, fallbackParentRowId: requests[0]!.id } });
    expect(attempts.filter((a) => a.phase === 'GENERATE')).toHaveLength(2);
    await expect(service.submitCapability('learning-service', body, ['ai:career:generate']))
      .resolves.toMatchObject({ requestId: body.requestId, status: 'SETTLED' });
    expect(call).toBe(2);

    // An uncertain generation cannot move to another Gemini project.
    const { service: unknownSvc, profiles: unknownProfiles, transport: unknownTransport } = setup();
    (unknownProfiles as any).getCapabilityCandidates = vi.fn(() => [primary, secondary]);
    let unknownCalls = 0;
    unknownTransport.generate.mockImplementation(async (...args: any[]) => {
      await args[4]?.();
      unknownCalls += 1;
      throw new GeminiProviderError('GENERATE', undefined, undefined, 'TRANSPORT_FAILURE', undefined, [], undefined, 'ECONNRESET', 'UNKNOWN');
    });
    const body2: AiCapabilityRequest = {
      ...request(),
      purpose: 'career-intelligence',
      resource: { kind: 'CAREER_PROFILE', id: 'actor-1' },
      provenance: { source: 'LEARNING_FACADE', requestId: '' },
    };
    body2.provenance.requestId = body2.requestId;
    const unknownRes = await unknownSvc.submitCapability('learning-service', body2, ['ai:career:generate']);
    expect(unknownRes.status).toBe('UNKNOWN');
    expect(unknownCalls).toBe(1);
  });

  describe('Agent 2 CPM execution session and 30-minute dispatch window boundary', () => {
    afterEach(() => {
      resetResearchExecutionSessionForTest();
    });

    it('rejects stale-session and >30m Research dispatches in submitResearchV2Step without creating provider requests, while preserving prior UNKNOWN readback', async () => {
      setResearchExecutionSessionIdForTest('boot:current-session');
      const { service } = setup();
      const now = Date.now();
      const actorId = 'research-owner-session';
      const taskId = randomUUID();
      const requestId = randomUUID();
      const input = { topic: 'Check session boundary' };
      const req = {
        requestId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, requestId },
        inputHash: serviceBodyHash(input),
        inputSchema: 'research.plan.v2',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'terms-v1' },
        input,
        options: { maxOutputTokens: 1_000 },
        deadlineAt: new Date(now + 60_000).toISOString(),
      };
      vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
      vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
      vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
      vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
      const evalSpy = vi.spyOn(service as any, 'evaluateCapabilityRoutes');
      const createSpy = vi.fn();
      (service as any).createRequest = createSpy;

      // 1) Stale execution session -> fails closed before route evaluation / request creation
      vi.spyOn(service as any, 'findRequest').mockResolvedValue(null);
      vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
        ownerId: actorId,
        acceptedAt: new Date(now - 60_000),
        usageJournal: { version: 2, executionSessionId: 'boot:prior-session' },
      });
      await expect(service.submitResearchV2Step('ai-service', req, ['ai:research:use'], undefined, {
        taskId, workflowEpoch: 1, leaseToken: 1,
      })).resolves.toEqual({ kind: 'FAILED', reason: 'RESEARCH_EXECUTION_SESSION_STALE' });
      expect(evalSpy).not.toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();

      // 2) >30 minutes after admission -> fails closed before route evaluation / request creation
      vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
        ownerId: actorId,
        acceptedAt: new Date(now - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 1_000),
        usageJournal: { version: 2, executionSessionId: 'boot:current-session' },
      });
      await expect(service.submitResearchV2Step('ai-service', req, ['ai:research:use'], undefined, {
        taskId, workflowEpoch: 1, leaseToken: 1,
      })).resolves.toEqual({ kind: 'FAILED', reason: 'RESEARCH_DISPATCH_WINDOW_EXPIRED' });
      expect(evalSpy).not.toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();

      // 3) Prior UNKNOWN request readback is still preserved as BLOCKED_UNKNOWN even after session rotation
      vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
        ownerId: actorId,
        acceptedAt: new Date(now - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 60_000),
        usageJournal: { version: 2, executionSessionId: 'boot:prior-session' },
      });
      vi.spyOn(service as any, 'findRequest').mockResolvedValue({
        id: randomUUID(),
        requestId,
        capability: 'research-text',
        status: 'UNKNOWN',
        inputHash: requestPayloadHash(req as any),
        provider: 'deepseek',
        model: 'deepseek-v4-flash',
        deadlineAt: new Date(now + 60_000),
        createdAt: new Date(now - 10_000),
        updatedAt: new Date(now - 5_000),
        result: null,
        attempts: [],
      });
      vi.spyOn(service as any, 'linkedRequests').mockImplementation(async (row: unknown) => [row]);
      await expect(service.submitResearchV2Step('ai-service', req, ['ai:research:use'], undefined, {
        taskId, workflowEpoch: 1, leaseToken: 1,
      })).resolves.toMatchObject({ kind: 'BLOCKED_UNKNOWN', requestId });
    });

    it('fails closed in markDispatched when execution session is rotated or acceptedAt exceeds 30 minutes', async () => {
      setResearchExecutionSessionIdForTest('boot:session-1');
      const staleHarness = researchMarkerHarness({ provider: 'deepseek' });
      setResearchExecutionSessionIdForTest('boot:session-2');
      await expect(staleHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(staleHarness.currentAttempt.dispatchState).toBe('RESERVED');

      const expiredHarness = researchMarkerHarness({ provider: 'deepseek' });
      expiredHarness.task.acceptedAt = new Date(Date.now() - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 1_000);
      await expect(expiredHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(expiredHarness.currentAttempt.dispatchState).toBe('RESERVED');
    });
  });
});
