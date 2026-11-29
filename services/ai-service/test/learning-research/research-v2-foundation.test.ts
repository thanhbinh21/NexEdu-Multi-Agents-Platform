import { createHash, randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash, type fetchBounded } from '@lms/nestjs-common';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  researchExecutionJournalV2Schema,
  researchPlanV2Schema,
  researchResultV1Schema,
  researchStepArtifactV2Schema,
  type AiCapabilityRequest,
  type ResearchEvidenceV1,
  type ResearchModeV1,
} from '@lms/types';
import { GroqProviderAdapter, GroqProviderError, GroqProviderTransport } from '../../src/infrastructure/llm/groq-provider.js';
import { GeminiProviderError, GeminiProviderTransport } from '../../src/infrastructure/llm/gemini-transport.js';
import {
  AiProviderRegistry,
  normalizeResearchPlanV2ProviderOutput,
  normalizeResearchStepArtifactV2ProviderOutput,
  normalizeResearchSynthesisProviderOutput,
  selectRelevantEvidenceForQuestions,
} from '../../src/infrastructure/llm/provider-registry.js';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import {
  AI_POLICY,
  GROQ_COMPLETIONS_URL,
  GROQ_MODEL,
  HYDROGEN_MODEL,
  VIBI_COMPLETIONS_URL,
  type ProviderProfile,
} from '../../src/agent-core/policies/ai-policy.js';

beforeEach(() => vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'true'));
afterEach(() => vi.unstubAllEnvs());

function makeGroqResearchProfile(overrides: Partial<ProviderProfile> = {}): ProviderProfile {
  return {
    capability: 'research-text',
    enabled: true,
    configured: true,
    provider: 'groq',
    endpoint: GROQ_COMPLETIONS_URL,
    accountAlias: 'nexedu-dev-groq',
    model: GROQ_MODEL,
    projectId: 'nexedu-dev-groq',
    apiKey: 'gsk_synthetic_test_key',
    routeVersion: 'groq-route-v1',
    profileVersion: 'groq-free-v1@test',
    termsVersion: 'groq-zdr-general-v1',
    policyVersion: 'research-gemini-development-v1',
    requiredScope: 'ai:research:use',
    timeoutMs: 20_000,
    maxPromptBytes: 96_000,
    maxSchemaBytes: 16_000,
    maxInputTokens: 8_000,
    maxOutputTokens: 6_000,
    limits: { rpm: 30, tpm: 8_000, rpd: 1_000 },
    freeTier: true,
    pricing: {
      version: 'groq-free-v1',
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      requestMicros: 0n,
      actorDailyUsdMicros: 0n,
      projectDailyUsdMicros: 0n,
      globalDailyUsdMicros: 0n,
    },
    disclosure: 'Groq ZDR disclosure',
    ...overrides,
  };
}

function makeEvidenceList(count: number): ResearchEvidenceV1[] {
  return Array.from({ length: count }, (_, idx) => ({
    evidenceId: `ev-src-${idx + 1}`,
    sourceKind: 'EXTERNAL' as const,
    publisherKey: idx % 2 === 0 ? 'postgresql-docs' : 'ietf-rfc',
    normalizedUrl: `https://www.postgresql.org/docs/16/section-${idx + 1}.html`,
    title: `PostgreSQL 16 Technical Reference Section ${idx + 1}`,
    locator: `section:9.${idx + 1}`,
    retrievedAt: '2026-11-26T00:00:00Z',
    publishedAtOrVersion: '16',
    contentHash: String(idx + 1).repeat(64).slice(0, 64),
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    excerpt:
      `PostgreSQL 16 provides deterministic JSON path evaluation, standby logical replication slot failover, and strict transactional durability guarantees for workload segment ${idx + 1}. `.repeat(6),
    stale: false,
  }));
}

function makeResearchRequest(
  inputSchema: string,
  input: Record<string, unknown>,
  maxOutputTokens: number,
): AiCapabilityRequest {
  const requestId = randomUUID();
  return {
    requestId,
    purpose: 'research-text',
    resource: { kind: 'RESEARCH_TASK', id: randomUUID(), revision: 1 },
    provenance: { source: 'SYSTEM', actorId: 'user-wp0', taskId: randomUUID() },
    inputHash: serviceBodyHash(input),
    inputSchema,
    dataPolicy: 'GENERAL',
    consent: { termsVersion: 'groq-zdr-general-v1', profileVersion: 'groq-free-v1@test', accepted: true },
    input,
    options: { maxOutputTokens },
    deadlineAt: '2026-11-26T01:00:00Z',
  };
}

describe('WP0 Baseline Wire-Sizing Matrix (4 Modes x 1/8 Evidence)', () => {
  const registry = new AiProviderRegistry();
  const groq = new GroqProviderAdapter(registry);
  const profile = makeGroqResearchProfile();
  const modes: ResearchModeV1[] = ['APP_BLUEPRINT', 'TECH_DECISION', 'PROJECT_TO_SKILL', 'GENERAL_RESEARCH'];

  it('reproduces V1 multi-step >8,000 TPM aggregate and 8-evidence >8,000 TPM single-request overflow on Groq', () => {
    const matrix: Array<{
      mode: ResearchModeV1;
      planTokens: number;
      decideTokens: number;
      synth1Tokens: number;
      synth8Tokens: number;
      synth8Bytes: number;
    }> = [];

    for (const mode of modes) {
      const planPrep = groq.prepare(
        makeResearchRequest(
          'research.plan.v2',
          {
            goal: 'Thiet ke kien truc he thong quan ly hoc tap va so sanh PostgreSQL 16 vs SQLite voi ngan sach 0d.',
            language: 'vi',
            researchMode: mode,
            allowedPublishers: ['postgresql-docs', 'ietf-rfc', 'owasp-cheatsheets'],
          },
          1_200,
        ),
        profile,
      );

      const decidePrep = groq.prepare(
        makeResearchRequest(
          'research.next-action.v1',
          {
            goal: 'Thiet ke kien truc he thong quan ly hoc tap',
            language: 'vi',
            researchMode: mode,
            observation: {
              evidenceIds: ['ev-src-1'],
              supportedQuestionIds: ['q1'],
              missingQuestionIds: ['q2'],
              conflicts: [],
              catalogStatus: 'NOT_REQUESTED',
              availableCandidateIds: ['cand-2'],
              remainingCalls: 4,
              remainingIndexGets: 2,
              remainingSourceGets: 4,
            },
            allowedPublishers: ['postgresql-docs', 'ietf-rfc'],
          },
          300,
        ),
        profile,
      );

      const synthInputBase = {
        goal: 'Thiet ke kien truc he thong quan ly hoc tap va so sanh PostgreSQL 16 vs SQLite',
        language: 'vi',
        researchMode: mode,
        asOf: '2026-11-26T00:00:00Z',
        subQuestions: [
          { questionId: 'q1', question: 'Database replication and durability tradeoffs', desiredEvidenceKind: 'MANUAL' },
          { questionId: 'q2', question: 'Security and RFC compliance baseline', desiredEvidenceKind: 'NORMATIVE_SPEC' },
        ],
      };

      const synth1Prep = groq.prepare(
        makeResearchRequest('research.synthesize.v1', { ...synthInputBase, evidencePacket: makeEvidenceList(1) }, 4_500),
        profile,
      );
      const synth8Prep = groq.prepare(
        makeResearchRequest('research.synthesize.v1', { ...synthInputBase, evidencePacket: makeEvidenceList(8) }, 4_500),
        profile,
      );

      const planTokens = (planPrep.inputEstimateTokens ?? 0) + planPrep.maxOutputTokens;
      const decideTokens = (decidePrep.inputEstimateTokens ?? 0) + decidePrep.maxOutputTokens;
      const synth1Tokens = (synth1Prep.inputEstimateTokens ?? 0) + synth1Prep.maxOutputTokens;
      const synth8Tokens = (synth8Prep.inputEstimateTokens ?? 0) + synth8Prep.maxOutputTokens;

      matrix.push({
        mode,
        planTokens,
        decideTokens,
        synth1Tokens,
        synth8Tokens,
        synth8Bytes: Buffer.byteLength(synth8Prep.generationBody, 'utf8'),
      });

      // Aggregate of PLAN + DECIDE + SYNTH(1) exceeds Groq 8,000 TPM in a single 60s window
      expect(planTokens + decideTokens + synth1Tokens).toBeGreaterThan(8_000);
      // Single 8-evidence V1 SYNTH request exceeds Groq 8,000 TPM even in an empty window
      expect(synth8Tokens).toBeGreaterThan(8_000);
    }

    expect(matrix).toHaveLength(4);
  });
});

describe('WP1 Canonical Research V2 Steps, Adapters & Token/Cache Optimization', () => {
  it('accepts the expanded publisher inventory when deciding a follow-up', () => {
    const prepared = new AiProviderRegistry().prepare(makeResearchRequest('research.next-action.v1', {
      goal: 'Find official technology documentation', language: 'en',
      allowedPublishers: Array.from({ length: 14 }, (_, i) => `publisher-${i}`),
      observation: { evidenceIds: [], supportedQuestionIds: [], missingQuestionIds: ['q1'], conflicts: [], catalogStatus: 'NOT_REQUESTED',
        availableCandidateIds: [], remainingCalls: 5, remainingIndexGets: 2, remainingSourceGets: 3 },
    }, 800), makeGroqResearchProfile());
    expect(JSON.parse(prepared.canonicalStep!.userPayloadText).allowedPublishers).toHaveLength(14);
  });
  it('keeps mixed report sections and natural context in canonical synthesis', () => {
    const registry = new AiProviderRegistry();
    const profile = makeGroqResearchProfile();
    const prepared = registry.prepare(makeResearchRequest('research.synthesize.v2', {
      goal: 'Compare databases and design an application', additionalContext: 'Two developers', language: 'en',
      researchMode: 'GENERAL_RESEARCH', outputProfile: { includeArchitectureBlueprint: true, includeComparisonMatrix: true, includeSkillLinks: true },
      asOf: '2026-11-29T00:00:00Z', subQuestions: [{ questionId: 'q1', question: 'Which database?', desiredEvidenceKind: 'COMPARISON' }],
      artifacts: [], selectedExcerpts: [], repairFeedback: ['Verify citations'],
    }, 3600), profile);
    const payload = JSON.parse(prepared.canonicalStep!.userPayloadText);
    expect(payload.additionalContext).toBe('Two developers');
    expect(payload.outputProfile.includeSkillLinks).toBe(true);
    expect(payload.repairFeedback).toEqual(['Verify citations']);
    expect(prepared.canonicalStep!.jsonSchema.properties).toHaveProperty('blueprint');
    expect(prepared.canonicalStep!.jsonSchema.properties).toHaveProperty('comparisonMatrix');
    expect(prepared.canonicalStep!.jsonSchema.required).toEqual(expect.arrayContaining(['blueprint', 'comparisonMatrix']));
    expect(prepared.canonicalStep!.jsonSchema.properties!.comparisonMatrix).toHaveProperty('minItems', 2);
  });
  const registry = new AiProviderRegistry();
  const groq = new GroqProviderAdapter(registry);
  const groqProfile = makeGroqResearchProfile();
  const geminiProfile: ProviderProfile = {
    ...groqProfile,
    provider: 'gemini',
    endpoint: undefined,
    accountAlias: undefined,
    model: 'gemini-4-hydrogen',
    projectId: '1070931697961',
    apiKey: 'fake-gemini-key',
    profileVersion: 'research-gemini-free-v1',
    termsVersion: 'research-free-20261122-v1',
    maxPromptBytes: 96_000,
    maxInputTokens: 24_000,
    limits: { rpm: 5, tpm: 250_000, rpd: 20 },
  };

  it('fits chunked RESEARCH_ANALYZE_V2 and artifact-backed RESEARCH_SYNTH_V2 comfortably under Groq 8,000 TPM', () => {
    const ev8 = makeEvidenceList(8);
    const subQuestions = [
      { questionId: 'q1', question: 'PostgreSQL 16 logical replication slot failover', desiredEvidenceKind: 'MANUAL' as const },
      { questionId: 'q2', question: 'Security and RFC compliance baseline', desiredEvidenceKind: 'NORMATIVE_SPEC' as const },
    ];
    const selected = selectRelevantEvidenceForQuestions(ev8, [subQuestions[0]!], 3, 850);
    expect(selected.length).toBeLessThanOrEqual(3);

    const analyzeInput = {
      stepId: 'analyze-q1-r1',
      basisHash: 'b'.repeat(64),
      goal: 'So sanh PostgreSQL 16 va SQLite cho he thong quan ly hoc tap',
      language: 'vi',
      researchMode: 'TECH_DECISION',
      asOf: '2026-11-26T00:00:00Z',
      questionIds: ['q1'],
      subQuestions: [subQuestions[0]!],
      evidenceRefs: selected,
    };
    const analyzeGroq = groq.prepare(makeResearchRequest('research.analyze.v2', analyzeInput, 1_800), groqProfile);
    const analyzeGemini = registry.prepare(makeResearchRequest('research.analyze.v2', analyzeInput, 1_800), geminiProfile);
    const analyzeVibi = groq.prepare(makeResearchRequest('research.analyze.v2', analyzeInput, 1_800), {
      ...groqProfile, provider: 'vibi', endpoint: VIBI_COMPLETIONS_URL, model: 'deepseek-v4-flash',
    });
    const vibiBody = JSON.parse(analyzeVibi.generationBody);
    expect(vibiBody.messages[0].content).toContain('Use at most one claim per question.');
    expect(vibiBody).toMatchObject({ max_tokens: 1_800, response_format: { type: 'json_object' } });

    expect((analyzeGroq.inputEstimateTokens ?? 0) + analyzeGroq.maxOutputTokens).toBeLessThan(8_000);
    const groqBody = JSON.parse(analyzeGroq.generationBody);
    expect(groqBody.tools).toBeUndefined();
    expect(groqBody.response_format?.type).toBe('json_schema');
    expect(groqBody.reasoning_effort).toBe('medium');

    const geminiBody = JSON.parse(analyzeGemini.generationBody);
    expect(geminiBody.systemInstruction?.parts?.[0]?.text).toBe(groqBody.messages[0].content);
    expect(geminiBody.generationConfig?.thinkingConfig?.thinkingLevel).toBe('MEDIUM');

    const sampleArtifact = {
      stepId: 'analyze-q1-r1',
      phase: 'ANALYZE' as const,
      basisHash: 'b'.repeat(64),
      questionIds: ['q1'],
      claims: [
        {
          claimId: 'c1',
          questionId: 'q1',
          statement: 'PostgreSQL 16 supports logical replication slot failover constraints.',
          status: 'SUPPORTED' as const,
          evidenceIds: [selected[0]!.evidenceId],
          locators: [selected[0]!.locator],
          scopeOrVersion: '16',
          contradictions: [],
          limitations: [],
        },
      ],
      coverage: { q1: 'COVERED' as const },
      limitations: [],
      validatedAt: '2026-11-26T00:00:00Z',
    };

    const synthV2Input = {
      goal: 'So sanh PostgreSQL 16 va SQLite cho he thong quan ly hoc tap',
      language: 'vi',
      researchMode: 'TECH_DECISION',
      asOf: '2026-11-26T00:00:00Z',
      subQuestions,
      artifacts: [sampleArtifact],
      selectedExcerpts: ev8.slice(0, 4),
    };
    const synthV2Groq = groq.prepare(makeResearchRequest('research.synthesize.v2', synthV2Input, 3_600), groqProfile);
    expect((synthV2Groq.inputEstimateTokens ?? 0) + synthV2Groq.maxOutputTokens).toBeLessThan(8_000);
  });

  it('decodes canonical ANALYZE_V2 and SYNTH_V2 identically on Gemini and Groq, filters thought parts, and tracks cached/reasoning tokens without double counting', () => {
    const ev = makeEvidenceList(2);
    const analyzeReq = makeResearchRequest(
      'research.analyze.v2',
      {
        stepId: 'analyze-q1-r1',
        basisHash: 'c'.repeat(64),
        goal: 'So sanh PostgreSQL 16 va SQLite',
        language: 'vi',
        researchMode: 'TECH_DECISION',
        asOf: '2026-11-26T00:00:00Z',
        questionIds: ['q1'],
        subQuestions: [{ questionId: 'q1', question: 'Replication support', desiredEvidenceKind: 'MANUAL' }],
        evidenceRefs: ev,
      },
      1_800,
    );
    const analyzeJson = {
      questionIds: ['q1'],
      claims: [
        {
          claimId: 'c1',
          questionId: 'q1',
          statement: 'PostgreSQL 16 documents logical replication.',
          status: 'SUPPORTED',
          evidenceIds: [ev[0]!.evidenceId],
          locators: [ev[0]!.locator],
          scopeOrVersion: '16',
          contradictions: [],
          limitations: [],
        },
      ],
      coverage: [{ questionId: 'q1', status: 'COVERED' }],
      limitations: [],
    };

    const geminiPrep = registry.prepare(analyzeReq, geminiProfile);
    const geminiExtracted = registry.extract(analyzeReq, geminiProfile, geminiPrep, {
      responseId: 'gem-resp-1',
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [
              { thought: true, text: 'INTERNAL_RAW_THOUGHT_LEAK' },
              { text: JSON.stringify(analyzeJson) },
            ],
          },
        },
      ],
      usageMetadata: {
        promptTokenCount: 1200,
        candidatesTokenCount: 200,
        thoughtsTokenCount: 150,
        cachedContentTokenCount: 600,
      },
    });
    expect(geminiExtracted.usage).toEqual({
      inputTokens: 1200,
      outputTokens: 350,
    });
    expect(geminiExtracted.tokenDetails).toEqual({
      cachedTokens: 600,
      reasoningTokens: 150,
    });
    expect(JSON.stringify(geminiExtracted.result)).not.toContain('INTERNAL_RAW_THOUGHT_LEAK');

    const groqPrep = groq.prepare(analyzeReq, groqProfile);
    const groqExtracted = groq.extract(analyzeReq, groqProfile, groqPrep, {
      id: 'groq-resp-1',
      model: GROQ_MODEL,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(analyzeJson) } }],
      usage: {
        prompt_tokens: 1150,
        completion_tokens: 320,
        prompt_tokens_details: { cached_tokens: 512 },
        completion_tokens_details: { reasoning_tokens: 110 },
      },
    });
    expect(groqExtracted.usage).toEqual({
      inputTokens: 1150,
      outputTokens: 320,
    });
    expect(groqExtracted.tokenDetails).toEqual({
      cachedTokens: 512,
      reasoningTokens: 110,
    });
    expect((groqExtracted.result as any).artifact.claims).toEqual((geminiExtracted.result as any).artifact.claims);

    // Rejects MAX_TOKENS truncation on Gemini
    expect(() =>
      registry.extract(analyzeReq, geminiProfile, geminiPrep, {
        candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: JSON.stringify(analyzeJson) }] } }],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 100 },
      }),
    ).toThrow();
  });

  it('classifies Groq HTTP 413 TPM_REQUEST_TOO_LARGE as NOT_SENT and Gemini 503 overload cleanly', async () => {
    const groqTransport = new GroqProviderTransport(
      vi.fn(async () =>
        Response.json(
          { error: { code: 'rate_limit_exceeded', message: 'Request too large for model: tokens per minute (TPM) limit 8000' } },
          { status: 413 },
        ),
      ) as unknown as typeof fetchBounded,
    );
    await expect(groqTransport.generate(groqProfile, '{}', Date.now() + 5_000)).rejects.toMatchObject({
      category: 'REQUEST_LIMIT_EXCEEDED',
      providerStatus: 413,
      dispatchCertainty: 'NOT_SENT',
      malformedDetail: 'TPM_REQUEST_TOO_LARGE',
    });

    const gemTransport = new GeminiProviderTransport(
      vi.fn(async () =>
        Response.json(
          { error: { code: 503, status: 'UNAVAILABLE', message: 'This model is currently experiencing high demand.' } },
          { status: 503 },
        ),
      ) as unknown as typeof fetchBounded,
    );
    await expect(gemTransport.generate(geminiProfile, '{}', Date.now() + 5_000)).rejects.toMatchObject({
      category: 'TRANSIENT_SERVER_ERROR',
      providerStatus: 503,
      diagnosticCode: 'PROVIDER_OVERLOADED',
    });
  });
});

function createWp2Harness(options: { nowMs?: number } = {}) {
  let nowMs = options.nowMs ?? Date.parse('2026-11-26T00:00:00Z');
  const taskId = randomUUID();
  const ownerId = 'user-wp2';
  const requests: Array<Record<string, any>> = [];
  const attempts: Array<Record<string, any>> = [];
  const usage: Array<Record<string, any>> = [];
  const degradedProjects = new Set<string>();
  let degradedUntil = 0;

  const geminiP1: ProviderProfile = {
    capability: 'research-text',
    enabled: true,
    configured: true,
    provider: 'gemini',
    model: HYDROGEN_MODEL,
    projectId: 'project-p1',
    quotaBucketId: 'hydrogen-bucket',
    apiKey: 'gem_key_p1',
    routeVersion: 'gemini-p1-v1',
    profileVersion: AI_POLICY.research.profileVersion,
    termsVersion: AI_POLICY.research.termsVersion,
    policyVersion: AI_POLICY.research.policyVersion,
    requiredScope: 'ai:research:use',
    timeoutMs: 25_000,
    maxPromptBytes: 96_000,
    maxSchemaBytes: 16_000,
    maxInputTokens: 24_000,
    maxOutputTokens: 4_000,
    limits: { rpm: 15, tpm: 250_000, rpd: 500 },
    freeTier: true,
    pricing: {
      version: 'gemini-free-tier-v1',
      inputMicrosPerMillion: 0n,
      outputMicrosPerMillion: 0n,
      requestMicros: 0n,
      actorDailyUsdMicros: 0n,
      projectDailyUsdMicros: 0n,
      globalDailyUsdMicros: 0n,
    },
    disclosure: 'Gemini disclosure',
  };
  const geminiP2: ProviderProfile = { ...geminiP1, projectId: 'project-p2', apiKey: 'gem_key_p2', routeVersion: 'gemini-p2-v1' };
  const groqProfile = makeGroqResearchProfile({
    termsVersion: 'groq-zdr-general-v1',
    profileVersion: `groq-free-v1@${'a'.repeat(32)}`,
  });

  const findReq = (where: any) =>
    requests.find(
      (r) =>
        r.id === where.id ||
        (where.callerService_requestId &&
          r.callerService === where.callerService_requestId.callerService &&
          r.requestId === where.callerService_requestId.requestId),
    );

  const taskRow: Record<string, any> = {
    id: taskId,
    ownerId,
    requestId: randomUUID(),
    revision: 2,
    writerGeneration: 1,
    acceptedAt: new Date(nowMs - 60_000),
    status: 'PLANNING',
    workflowEpoch: 1,
    leaseToken: 1,
    leaseUntil: new Date(nowMs + 60_000),
    deadlineAt: new Date(nowMs + 15 * 60_000),
    sourcePolicyVersion: 'publisher-index-v1',
    profileVersion: geminiP1.profileVersion,
    termsVersion: geminiP1.termsVersion,
    conversationId: null,
    input: { topic: 'Test WP2' },
    usageJournal: researchExecutionJournalV2Schema.parse({
      version: 2,
      engine: 'LANGGRAPH_V2',
      boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
      cursor: 'PLAN',
      taskWorkflowEpoch: 1,
      asOf: new Date(nowMs).toISOString(),
      steps: {},
      artifacts: {},
      metrics: {},
    }),
  };

  const prisma: any = {
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE', quotaCheckpoint: { version: 1, pools: {} } })),
    },
    researchTask: {
      findUnique: vi.fn(async ({ where }: any) => (where.id === taskId ? taskRow : null)),
    },
    aiProviderRequest: {
      create: vi.fn(async ({ data }: any) => {
        if (requests.some((r) => r.callerService === data.callerService && r.requestId === data.requestId)) {
          throw { code: 'P2002' };
        }
        const row = { id: randomUUID(), status: 'ADMITTED', dispatchGeneration: 1, attempts: [], ...data };
        requests.push(row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const row = findReq(where);
        return row ? { ...row, attempts: attempts.filter((a) => a.requestRowId === row.id) } : null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        if (where?.routingSnapshot) return [];
        return requests.filter((r) => !where?.requestId || r.requestId === where.requestId);
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = requests.find((r) => r.id === where.id);
        if (!row) throw new Error('missing request');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const matching = requests.filter(
          (r) => (!where.id || r.id === where.id) && (where.dispatchGeneration === undefined || r.dispatchGeneration === where.dispatchGeneration),
        );
        for (const r of matching) Object.assign(r, data);
        return { count: matching.length };
      }),
    },
    aiProviderAttempt: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: randomUUID(), createdAt: new Date(nowMs), settledAt: null, ...data };
        attempts.push(row);
        return row;
      }),
      count: vi.fn(async ({ where }: any) => attempts.filter((a) => a.requestRowId === where.requestRowId).length),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async ({ where }: any) =>
        attempts
          .filter((a) => {
            const req = requests.find((r) => r.id === a.requestRowId);
            if (where.requestRowId && a.requestRowId !== where.requestRowId) return false;
            if (where.quotaPool && a.quotaPool !== where.quotaPool) return false;
            if (where.request?.provider && req?.provider !== where.request.provider) return false;
            if (where.phase && a.phase !== where.phase) return false;
            if (where.dispatchState?.in && !where.dispatchState.in.includes(a.dispatchState)) return false;
            if (where.request?.ownerResourceRef?.startsWith && !req?.ownerResourceRef?.startsWith(where.request.ownerResourceRef.startsWith)) {
              return false;
            }
            return true;
          })
          .map((a) => ({ ...a, request: requests.find((r) => r.id === a.requestRowId) })),
      ),
      update: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find((a) => a.id === where.id);
        if (!row) throw new Error('missing attempt');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find((a) => a.id === where.id && (!where.dispatchState?.in || where.dispatchState.in.includes(a.dispatchState)));
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderDailyUsage: {
      findUnique: vi.fn(async ({ where }: any) => usage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey && u.day.getTime() === where.scopeKey_day.day.getTime()) ?? null),
      upsert: vi.fn(async ({ where, create }: any) => {
        let row = usage.find((u) => u.scopeKey === where.scopeKey_day.scopeKey && u.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) {
          row = { reservedUsdMicros: 0n, actualUsdMicros: 0n, ...create };
          usage.push(row);
        }
        return row;
      }),
      update: vi.fn(async () => ({})),
    },
    $transaction: vi.fn(async (op: (tx: any) => unknown) => op(prisma)),
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 1),
  };

  const quota: any = {
    isAvailable: vi.fn(async () => true),
    inspectCapacityWithRetry: vi.fn(async () => ({ available: true as const })),
    inspectCapacity: vi.fn(async () => ({ available: true as const })),
    reserveCall: vi.fn(async () => ({ reserved: true as const })),
    recordCooldown: vi.fn(async () => {}),
    claimRecoveryProbe: vi.fn(async () => 'NORMAL' as const),
    finishRecoveryProbe: vi.fn(async () => {}),
    recordModelDegradedHint: vi.fn(async (_model: string, projectId: string, tMs: number, windowMs: number) => {
      degradedProjects.add(projectId);
      if (degradedProjects.size >= 2) {
        degradedUntil = Math.max(degradedUntil, tMs + windowMs);
        return degradedUntil;
      }
      return 0;
    }),
    getModelDegradedUntil: vi.fn(async (_model: string, tMs: number) => (degradedUntil > tMs ? degradedUntil : 0)),
    clearModelDegradedHint: vi.fn(async () => {
      degradedProjects.clear();
      degradedUntil = 0;
    }),
  };

  const registry = new AiProviderRegistry({
    ...AI_POLICY,
    capabilityCandidates: {
      ...AI_POLICY.capabilityCandidates,
      'research-text': [geminiP1, geminiP2],
    },
  });
  vi.spyOn(registry, 'getCapabilityCandidates').mockImplementation((cap) =>
    cap === 'research-text' ? [geminiP1, geminiP2] : [],
  );

  const samplePlanJson = {
    version: 2,
    researchMode: 'TECH_DECISION',
    subQuestions: [{ questionId: 'q1', question: 'Compare Postgres vs MySQL?', desiredEvidenceKind: 'MANUAL' }],
    queries: ['postgresql vs mysql'],
    publisherFamilies: ['postgresql-docs'],
    initialActions: [],
    clarificationNeeded: false,
  };
  const gemTransport = {
    assertReady: vi.fn(),
    countTokens: vi.fn(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      return 400;
    }),
    generate: vi.fn(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      return {
        body: {
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(samplePlanJson) }] } }],
          usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 120 },
        },
        responseHash: 'a'.repeat(64),
      };
    }),
  };
  const groqTransport = {
    generate: vi.fn(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      return {
        body: {
          model: GROQ_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(samplePlanJson) } }],
          usage: { prompt_tokens: 80, completion_tokens: 130, prompt_tokens_details: { cached_tokens: 40 } },
        },
        responseHash: 'b'.repeat(64),
        rateLimit: { remainingRequests: 29, remainingTokens: 7000 },
      };
    }),
  };

  const service = new AiCapabilityService(
    prisma,
    registry,
    quota,
    gemTransport as any,
    () => nowMs,
    undefined,
    undefined,
    new GroqProviderAdapter(registry),
    groqTransport as any,
  );
  vi.spyOn(service as any, 'groqServingProfile').mockImplementation((cap: string) =>
    cap === 'research-text' ? groqProfile : undefined,
  );

  const registerStepIntent = (requestId: string, stepInput: Record<string, unknown>, providerPin?: 'gemini' | 'groq') => {
    const inputHash = serviceBodyHash(stepInput);
    const stepKey = `step-${Object.keys(taskRow.usageJournal.steps).length + 1}`;
    const basisHash = 'c'.repeat(64);
    taskRow.usageJournal.steps[stepKey] = {
      stepId: stepKey,
      phase: 'PLAN',
      dependencyIds: [],
      status: 'CLAIMED',
      logicalRevision: 1,
      basisHash,
      attemptIds: [],
      currentIntent: {
        requestId,
        stepId: stepKey,
        phase: 'PLAN',
        logicalRevision: 1,
        attemptOrdinal: 1,
        basisHash,
        taskWorkflowEpoch: 1,
        resourceRevision: taskRow.revision,
        asOf: new Date(nowMs).toISOString(),
        effectiveDeadlineAt: taskRow.deadlineAt.toISOString(),
        inputHash,
        sourcePolicyVersion: taskRow.sourcePolicyVersion,
        ...(providerPin ? { providerPin } : {}),
      },
    };
  };

  const makeStepReq = (inputSchema: string, stepInput: Record<string, unknown>, requestId = randomUUID()): AiCapabilityRequest => ({
    requestId,
    purpose: 'research-text',
    resource: { kind: 'RESEARCH_TASK', id: taskId, revision: taskRow.revision },
    provenance: { source: 'SYSTEM', actorId: ownerId, taskId },
    inputHash: serviceBodyHash(stepInput),
    inputSchema,
    dataPolicy: 'GENERAL',
    consent: { accepted: true, termsVersion: geminiP1.termsVersion, profileVersion: geminiP1.profileVersion },
    backupConsent: { accepted: true, termsVersion: groqProfile.termsVersion, profileVersion: groqProfile.profileVersion },
    input: stepInput,
    options: { maxOutputTokens: 800 },
    deadlineAt: taskRow.deadlineAt.toISOString(),
  });

  return {
    service,
    prisma,
    requests,
    attempts,
    quota,
    gemTransport,
    groqTransport,
    taskRow,
    geminiP1,
    geminiP2,
    groqProfile,
    registerStepIntent,
    makeStepReq,
    advanceTime: (ms: number) => {
      nowMs += ms;
    },
    getNow: () => nowMs,
  };
}

describe('WP2 Capacity Inspection, Adaptive Routing & Bounded Step Dispatch', () => {
  it('inspectGroqCapacity enforces RPM/TPM/COOLDOWN WAIT_CAPACITY with retryAtMs and REQUEST_TOO_LARGE >8000 TPM', async () => {
    const h = createWp2Harness();
    // 1) Over 8,000 TPM returns REQUEST_TOO_LARGE rather than WAIT_CAPACITY
    const tooLarge = await h.service.evaluateCapabilityRoutes('research-text', { groqReservedTokens: 8_001 });
    const groqRouteLarge = tooLarge.routes.find((r) => r.provider === 'groq');
    expect(groqRouteLarge).toMatchObject({ capacityState: 'UNAVAILABLE', reason: 'REQUEST_TOO_LARGE' });

    // 2) Record minute token consumption near 8,000 TPM -> WAIT_CAPACITY with retryAtMs
    const reqRow = await h.prisma.aiProviderRequest.create({
      data: {
        callerService: 'ai-service',
        requestId: randomUUID(),
        capability: 'research-text',
        provider: 'groq',
        inputHash: 'd'.repeat(64),
        dataPolicy: 'GENERAL',
        deadlineAt: new Date(h.getNow() + 60_000),
      },
    });
    const groqPoolHash = createHash('sha256').update(`groq:${h.groqProfile.accountAlias}:${h.groqProfile.model}`).digest('hex');
    await h.prisma.aiProviderAttempt.create({
      data: {
        requestRowId: reqRow.id,
        attemptNumber: 1,
        attemptId: randomUUID(),
        phase: 'GENERATE',
        dispatchState: 'SETTLED',
        quotaPool: groqPoolHash,
        observedInputTokens: 6_800,
        observedOutputTokens: 800,
        reservedInputTokens: 6_800,
        reservedOutputTokens: 800,
        deadlineAt: new Date(h.getNow() + 60_000),
        settledAt: new Date(h.getNow()),
        outcome: 'SETTLED',
      },
    });

    const tpmWait = await h.service.evaluateCapabilityRoutes('research-text', { groqReservedTokens: 600 });
    const groqRouteWait = tpmWait.routes.find((r) => r.provider === 'groq');
    expect(groqRouteWait).toMatchObject({
      capacityState: 'WAIT_CAPACITY',
      reason: 'GROQ_TPM',
      waitDimension: 'TPM',
    });
    expect(groqRouteWait?.retryAtMs).toBe(h.getNow() + 61_000);

    // 3) Advance fake clock past minute window -> Groq recovers cleanly
    h.advanceTime(62_000);
    const recovered = await h.service.evaluateCapabilityRoutes('research-text', { groqReservedTokens: 600 });
    expect(recovered.routes.find((r) => r.provider === 'groq')?.capacityState).toBe('AVAILABLE');
  });

  it('orders P1->P2 when healthy, flips Groq first on 2-project Gemini 503 hint, and restores Gemini on recovery', async () => {
    const h = createWp2Harness();
    const initial = await h.service.evaluateCapabilityRoutes('research-text');
    expect(initial.routes.map((r) => `${r.provider}:${r.profile.projectId}`)).toEqual([
      'gemini:project-p1',
      'gemini:project-p2',
      'groq:nexedu-dev-groq',
    ]);
    expect(initial.anyAvailable).toBe(true);

    // 1-project hint does NOT mark whole Gemini model degraded
    await h.quota.recordModelDegradedHint(HYDROGEN_MODEL, 'project-p1', h.getNow(), 45_000);
    const singleDegraded = await h.service.evaluateCapabilityRoutes('research-text');
    expect(singleDegraded.routes[0]?.capacityState).toBe('AVAILABLE');

    // 2nd distinct project 503 triggers model-wide degraded hint -> Gemini routes marked WAIT_CAPACITY (enabled stays true!)
    await h.quota.recordModelDegradedHint(HYDROGEN_MODEL, 'project-p2', h.getNow(), 45_000);
    const modelDegraded = await h.service.evaluateCapabilityRoutes('research-text');
    expect(modelDegraded.routes.filter((r) => r.provider === 'gemini').every((r) => r.capacityState === 'WAIT_CAPACITY' && r.profile.enabled)).toBe(true);
    expect(modelDegraded.routes.find((r) => r.provider === 'groq')?.capacityState).toBe('AVAILABLE');

    // Dispatch under degraded hint automatically puts Groq first!
    const inputPayload = {
      goal: 'Compare PostgreSQL vs MySQL indexing and replication tradeoffs',
      language: 'en',
      researchMode: 'TECH_DECISION',
      allowedPublishers: ['postgresql-docs'],
    };
    const reqId = randomUUID();
    h.registerStepIntent(reqId, inputPayload);
    const res = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', inputPayload, reqId),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
    );
    expect(res).toMatchObject({ kind: 'SETTLED', provider: 'groq', tokenDetails: { cachedTokens: 40 } });
    expect(h.groqTransport.generate).toHaveBeenCalledTimes(1);
    expect(h.gemTransport.generate).not.toHaveBeenCalled();

    // Clear hint -> Gemini returns to READY
    await h.quota.clearModelDegradedHint(HYDROGEN_MODEL);
    const restored = await h.service.evaluateCapabilityRoutes('research-text');
    expect(restored.routes[0]?.provider).toBe('gemini');
    expect(restored.routes[0]?.capacityState).toBe('AVAILABLE');
  });

  it('parks definitive COUNT_TOKENS 429 on its provider, classifies Groq 413, and blocks GENERATE UNKNOWN without replay', async () => {
    const h = createWp2Harness();
    const inputPayload = {
      goal: 'Evaluate adaptive provider routing and UNKNOWN isolation guarantees',
      language: 'en',
      researchMode: 'TECH_DECISION',
      allowedPublishers: ['postgresql-docs'],
    };

    // A) A definitive 429 preserves current provider affinity; no cross-provider replacement of the step.
    h.gemTransport.countTokens.mockImplementation(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      throw new GeminiProviderError('COUNT_TOKENS', 429, 30_000, 'RATE_LIMIT_EXCEEDED');
    });
    const req1 = randomUUID();
    h.registerStepIntent(req1, inputPayload);
    const altRes = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', inputPayload, req1),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
    );
    expect(altRes).toMatchObject({ kind: 'WAIT_CAPACITY', dimension: 'GEMINI_TRANSIENT', intentConsumed: true });
    expect(h.groqTransport.generate).not.toHaveBeenCalled();

    // B) Groq HTTP 413 TPM_REQUEST_TOO_LARGE -> returns REQUEST_TOO_LARGE
    h.groqTransport.generate.mockImplementationOnce(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      throw new GroqProviderError(
        'GENERATE',
        'REQUEST_LIMIT_EXCEEDED',
        413,
        'NOT_SENT',
        undefined,
        undefined,
        undefined,
        'PROVIDER',
        'MISSING',
        'TPM_REQUEST_TOO_LARGE',
      );
    });
    const req413 = randomUUID();
    h.registerStepIntent(req413, inputPayload, 'groq');
    const largeRes = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', inputPayload, req413),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
      { providerPin: 'groq' },
    );
    expect(largeRes).toMatchObject({ kind: 'REQUEST_TOO_LARGE', maxFitTokens: 8_000, reason: 'TPM_REQUEST_TOO_LARGE' });

    // C) Gemini GENERATE UNKNOWN -> BLOCKED_UNKNOWN, ZERO fallback to Groq, ZERO second dispatch on replay
    h.gemTransport.countTokens.mockImplementation(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      return 400;
    });
    h.gemTransport.generate.mockImplementationOnce(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      throw new GeminiProviderError('GENERATE', 503, 20_000, 'TRANSIENT_SERVER_ERROR', undefined, [], 'PROVIDER_OVERLOADED');
    });
    const groqCallsBefore = h.groqTransport.generate.mock.calls.length;
    const reqUnknown = randomUUID();
    h.registerStepIntent(reqUnknown, inputPayload);
    const blocked = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', inputPayload, reqUnknown),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
    );
    expect(blocked).toMatchObject({ kind: 'BLOCKED_UNKNOWN', reason: 'PROVIDER_OUTCOME_UNCERTAIN' });
    expect(h.groqTransport.generate.mock.calls.length).toBe(groqCallsBefore);
    // Replaying same step returns BLOCKED_UNKNOWN without calling Gemini again
    const gemCallsBefore = h.gemTransport.generate.mock.calls.length;
    const replayBlocked = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', inputPayload, reqUnknown),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
    );
    expect(replayBlocked).toMatchObject({ kind: 'BLOCKED_UNKNOWN' });
    expect(h.gemTransport.generate.mock.calls.length).toBe(gemCallsBefore);
  });

  it('enforces RESEARCH_GRAPH_V2_BOUNDS call caps in assertResearchV2DispatchBudget', async () => {
    const h = createWp2Harness();
    // Seed maxGenerateCalls prior GENERATE attempts for the same task
    const priorReq = await h.prisma.aiProviderRequest.create({
      data: {
        callerService: 'ai-service',
        requestId: randomUUID(),
        capability: 'research-text',
        provider: 'groq',
        ownerResourceRef: `RESEARCH_TASK:${createHash('sha256').update(h.taskRow.id).digest('hex')}:2:actor-${createHash('sha256').update(h.taskRow.ownerId).digest('hex')}`,
        inputHash: 'e'.repeat(64),
        dataPolicy: 'GENERAL',
        deadlineAt: h.taskRow.deadlineAt,
      },
    });
    for (let i = 0; i < RESEARCH_GRAPH_V2_BOUNDS.maxGenerateCalls; i += 1) {
      await h.prisma.aiProviderAttempt.create({
        data: {
          requestRowId: priorReq.id,
          attemptNumber: i + 1,
          attemptId: randomUUID(),
          phase: 'GENERATE',
          dispatchState: 'SETTLED',
          observedInputTokens: 100,
          observedOutputTokens: 50,
          deadlineAt: h.taskRow.deadlineAt,
        },
      });
    }
    const inputPayload = {
      goal: 'Verify RESEARCH_GRAPH_V2_BOUNDS call cap enforcement across attempts',
      language: 'en',
      researchMode: 'TECH_DECISION',
      allowedPublishers: ['postgresql-docs'],
    };
    const reqOverCap = randomUUID();
    h.registerStepIntent(reqOverCap, inputPayload, 'groq');
    const overRes = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', inputPayload, reqOverCap),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
      { providerPin: 'groq' },
    );
    expect(overRes).toMatchObject({ kind: 'FAILED', reason: 'UNAVAILABLE' });
  });

  it('clamps interactiveReserveTokens on clean 8,000 TPM Groq window so ~7,200-token SYNTH V2 dispatches instead of deadlocking', async () => {
    const h = createWp2Harness();
    const synthPayload = {
      goal: 'Compare OAuth 2.0 and token introspection for a solo 6-week MVP architecture.',
      language: 'en',
      researchMode: 'TECH_DECISION',
      asOf: '2026-11-26T00:00:00Z',
      subQuestions: [
        { questionId: 'q1', question: 'How does OAuth 2.0 introspection work?', desiredEvidenceKind: 'NORMATIVE_SPEC' },
      ],
      artifacts: [
        {
          stepId: 'analyze-1',
          phase: 'ANALYZE',
          basisHash: 'c'.repeat(64),
          questionIds: ['q1'],
          coverage: { q1: 'COVERED' },
          claims: [
            {
              claimId: 'c1',
              questionId: 'q1',
              statement: 'RFC 7662 defines token introspection endpoint and active boolean response.',
              status: 'SUPPORTED',
              evidenceIds: ['ev-1'],
              locators: ['section:2.2'],
              scopeOrVersion: 'RFC 7662',
              contradictions: [],
              limitations: [],
            },
          ],
          limitations: [],
          validatedAt: '2026-11-26T00:00:00Z',
        },
      ],
      selectedExcerpts: [
        {
          evidenceId: 'ev-1',
          sourceKind: 'EXTERNAL',
          publisherKey: 'ietf-rfc',
          normalizedUrl: 'https://www.rfc-editor.org/rfc/rfc7662.html',
          title: 'RFC 7662 OAuth 2.0 Token Introspection',
          locator: 'section:2.2',
          retrievedAt: '2026-11-26T00:00:00Z',
          publishedAtOrVersion: 'RFC 7662',
          contentHash: 'f'.repeat(64),
          rightsRef: 'IETF_TRUST_LEGAL_PROVISIONS',
          excerpt: 'The response JSON contains active boolean and optional scope/client_id fields.',
          stale: false,
        },
      ],
    };

    const reqId = randomUUID();
    // Use large maxOutputTokens (5_500) so estimatedInput (~1,500) + 5_500 = ~7,000 <= 8_000,
    // which previously deadlocked on +1_500 interactiveReserveTokens (= ~8_500 > 8_000)!
    h.registerStepIntent(reqId, synthPayload, 'groq');
    h.groqTransport.generate.mockImplementationOnce(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      return {
        body: {
          id: 'groq-large-synth',
          model: GROQ_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  version: 1,
                  status: 'COMPLETE',
                  summary: 'RFC 7662 token introspection provides authoritative token state verification.',
                  findings: [
                    {
                      findingId: 'f1',
                      questionId: 'q1',
                      claim: 'RFC 7662 defines active boolean response at the introspection endpoint.',
                      status: 'SUPPORTED',
                      evidenceIds: ['ev-1'],
                      scopeOrVersion: 'RFC 7662',
                    },
                  ],
                  sources: [
                    {
                      evidenceId: 'ev-1',
                      publisherKey: 'ietf-rfc',
                      title: 'RFC 7662 OAuth 2.0 Token Introspection',
                      url: 'https://www.rfc-editor.org/rfc/rfc7662.html',
                      retrievedAt: '2026-11-26T00:00:00Z',
                      publishedAtOrVersion: 'RFC 7662',
                      rightsRef: 'IETF_TRUST_LEGAL_PROVISIONS',
                    },
                  ],
                  conflicts: [],
                  limitations: [],
                  asOf: '2026-11-26T00:00:00Z',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 1_500, completion_tokens: 600, total_tokens: 2_100 },
        },
        responseHash: 'd'.repeat(64),
        rateLimit: { remainingRequests: 29, remainingTokens: 5_000 },
      };
    });

    const reqObj = h.makeStepReq('research.synthesize.v2', synthPayload, reqId);
    reqObj.options = { maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.groqSynthOutputTokens };
    const res = await h.service.submitResearchV2Step(
      'ai-service',
      reqObj,
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
      { providerPin: 'groq', interactiveReserveTokens: 1_500 },
    );
    expect(res.kind).toBe('SETTLED');
  });

  it('normalizes overlong APP_BLUEPRINT fields and maps settled HTTP 200 PROVIDER_RESPONSE_INVALID to FAILED instead of BLOCKED_UNKNOWN', async () => {
    const { normalizeResearchSynthesisProviderOutput } = await import('../../src/infrastructure/llm/provider-registry.js');
    const ev = makeEvidenceList(2);
    const messyBlueprintOut = {
      version: 1,
      status: 'COMPLETE',
      summary: 'Solo accessible MVP architecture using React, Node.js, and WCAG 2.2 AA guidelines.',
      extraModelNote: 'should be stripped for strict schema',
      blueprint: {
        researchMode: 'APP_BLUEPRINT',
        projectFrame: {
          appGoal: 'Accessible solo web app MVP.',
          functionalRequirements: Array.from({ length: 8 }, (_, idx) => `Req ${idx + 1}: ${'x'.repeat(260)}`),
          nonFunctionalPriorities: ['WCAG 2.2 AA focus visibility'],
          assumptionsAndConstraints: ['$0 free tier, 6-week solo timeline'],
        },
        architectureOverview: {
          patternName: 'Modular monolith architecture',
          patternRationale: 'r'.repeat(550),
          componentFlow: ['React UI -> Node API'],
        },
        stackRecommendations: [
          {
            layer: 'frontend',
            recommendedChoice: 'React 19',
            recommendedVersionOrTier: null,
            alternativeChoice: '',
            fitRationale: 'f'.repeat(540),
            tradeoffs: 't'.repeat(540),
            evidenceIds: [ev[0]!.evidenceId],
          },
        ],
        skillLinks: [],
      },
      findings: [
        {
          findingId: 'f1',
          questionId: 'q1',
          claim: 'WCAG 2.2 requires focus appearance.',
          status: 'SUPPORTED',
          evidenceIds: [ev[0]!.evidenceId],
          scopeOrVersion: 'WCAG 2.2',
          extraKey: 'ignored',
        },
      ],
      conflicts: [],
      limitations: [],
    };
    const normalized = normalizeResearchSynthesisProviderOutput(messyBlueprintOut, ev, '2026-11-26T00:00:00Z');
    const parsed = researchResultV1Schema.safeParse(normalized);
    expect(parsed.success).toBe(true);

    // Settled HTTP 200 malformed schema should return FAILED (not BLOCKED_UNKNOWN)
    const h = createWp2Harness();
    const reqId = randomUUID();
    const payload = {
      goal: 'Evaluate PostgreSQL 16 replication',
      language: 'en',
      researchMode: 'GENERAL_RESEARCH',
      allowedPublishers: ['postgresql-docs'],
    };
    h.registerStepIntent(reqId, payload, 'groq');
    h.groqTransport.generate.mockImplementationOnce(async (_p: any, _b: any, _d: any, _s: any, onBefore?: () => Promise<void>) => {
      await onBefore?.();
      return {
        body: {
          id: 'groq-invalid-json',
          model: GROQ_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: 'not valid json {' } }],
          usage: { prompt_tokens: 400, completion_tokens: 50, total_tokens: 450 },
        },
        responseHash: 'e'.repeat(64),
      };
    });
    const badRes = await h.service.submitResearchV2Step(
      'ai-service',
      h.makeStepReq('research.plan.v2', payload, reqId),
      ['ai:research:use'],
      undefined,
      { taskId: h.taskRow.id, workflowEpoch: 1, leaseToken: 1 },
      { providerPin: 'groq' },
    );
    expect(badRes).toMatchObject({ kind: 'FAILED', reason: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('normalizes messy RESEARCH_ANALYZE_V2 payloads (>16 claims, extra keys, empty/overlong locators) into strict schema', () => {
    const rawMessy = {
      questionIds: ['q1', 'q2'],
      coverage: [
        { questionId: 'q1', status: 'COVERED' },
        { questionId: 'invalid id!', status: 'COVERED' },
      ],
      claims: Array.from({ length: 19 }, (_, idx) => ({
        claimId: idx === 0 ? 'bad claim id' : `c-${idx + 1}`,
        questionId: 'q1',
        claim: `Statement ${idx + 1}: ${'x'.repeat(1600)}`,
        status: 'SUPPORTED',
        evidenceIds: ['ev-1', 'ev-1', 'ev-2', 'bad ev!'],
        locators: ['', 'L'.repeat(280), 'sec-1', 'sec-2', 'sec-3', 'sec-4', 'sec-5', 'sec-6'],
        scopeOrVersion: '',
        contradictions: [''],
        limitations: ['limit-a', 'limit-b', 'limit-c', 'limit-d', 'limit-e'],
        confidence: 'HIGH',
        notes: 'extra strict key should be stripped',
      })),
      limitations: ['', 'L'.repeat(450), 'lim-2'],
    };

    const normalized = normalizeResearchStepArtifactV2ProviderOutput(rawMessy, {
      stepId: 'analyze-1',
      basisHash: 'a'.repeat(64),
      questionIds: ['q1', 'q2'],
      model: 'deepseek-v4-flash',
      effort: 'LOW',
      validatedAt: '2026-11-26T14:00:00Z',
    });
    const parsed = researchStepArtifactV2Schema.safeParse({
      ...(normalized as Record<string, unknown>),
      provider: 'vibi',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.claims).toHaveLength(16);
      expect(parsed.data.claims[0]?.claimId).toBe('c1');
      expect(parsed.data.claims[0]?.statement).toHaveLength(1500);
      expect(parsed.data.claims[0]?.evidenceIds).toEqual(['ev-1', 'ev-2']);
      expect(parsed.data.claims[0]?.locators).toHaveLength(6);
      expect(parsed.data.claims[0]?.locators[0]).toHaveLength(240);
      expect(parsed.data.claims[0]?.scopeOrVersion).toBe('Verified documentation');
      expect(parsed.data.coverage.q2).toBe('INSUFFICIENT');
    }
  });

  it.each(['https://evil.example.com/spoofed', 'https://www.postgresql.org/docs/16/queries-1.html'])
  ('preserves an explicit synthesis URL for evidence validation: %s', (url) => {
    const normalized = normalizeResearchSynthesisProviderOutput({
      status: 'PARTIAL', summary: 'Source validation', findings: [],
      sources: [{ evidenceId: 'ev-1', url }],
    }, [{ evidenceId: 'ev-1', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs',
      title: 'PostgreSQL', normalizedUrl: 'https://www.postgresql.org/docs/16/queries-1.html',
      retrievedAt: '2026-11-26T14:00:00Z', rightsRef: 'POSTGRESQL_DOC_LICENSE' }]);
    expect((normalized as any).sources[0].url).toBe(url);
  });

  it('normalizes messy RESEARCH_SYNTH payloads with raw sources extra keys and invalid findingId into strict schema', () => {
    const packet: ResearchEvidenceV1[] = Array.from({ length: 10 }, (_, idx) => ({
      evidenceId: `ev-${idx + 1}`,
      sourceKind: 'EXTERNAL',
      publisherKey: 'postgresql-docs',
      normalizedUrl: `https://www.postgresql.org/docs/16/queries-${idx + 1}.html`,
      title: `PG 16 Section ${idx + 1}`,
      locator: 'heading:Section',
      retrievedAt: '2026-11-26T14:00:00Z',
      publishedAtOrVersion: '16',
      contentHash: 'a'.repeat(64),
      rightsRef: 'POSTGRESQL_DOC_LICENSE',
      excerpt: 'UNION removes duplicate rows unless UNION ALL is used.',
      stale: false,
    }));
    const rawSynth = {
      version: 1,
      status: 'COMPLETE',
      summary: 'Comprehensive PostgreSQL 16 UNION comparison.',
      findings: [
        {
          findingId: 'bad finding id!',
          questionId: 'bad question!',
          claim: 'UNION deduplicates while UNION ALL keeps all rows.',
          status: 'SUPPORTED',
          evidenceIds: ['ev-1', 'bad ref!', 'ev-1'],
          scopeOrVersion: 'PostgreSQL 16',
          extraField: 'should-strip',
        },
      ],
      sources: packet.map((ev) => ({
        evidenceId: ev.evidenceId,
        publisherKey: ev.publisherKey,
        title: ev.title,
        url: ev.normalizedUrl,
        locator: ev.locator,
        excerpt: ev.excerpt,
        stale: false,
      })),
      conflicts: [''],
      limitations: [''],
    };

    const normalized = normalizeResearchSynthesisProviderOutput(rawSynth, packet, '2026-11-26T14:00:00Z');
    const parsed = researchResultV1Schema.safeParse(normalized);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.sources).toHaveLength(10);
      expect(parsed.data.findings[0]?.findingId).toBe('f1');
      expect(parsed.data.findings[0]?.evidenceIds).toEqual(['ev-1']);
    }
  });

  it('normalizes messy RESEARCH_PLAN_V2 payloads (>2 initialActions, >6 queries, extra strict keys) into strict schema', () => {
    const rawPlan = {
      researchMode: 'TECH_DECISION',
      reasoning: 'extra key from model',
      subQuestions: Array.from({ length: 6 }, (_, i) => ({
        questionId: i === 0 ? 'bad q id' : `q${i + 1}`,
        question: `Sub-question ${i + 1} about UNION vs UNION ALL`,
        desiredEvidenceKind: i === 0 ? 'UNKNOWN_KIND' : 'NORMATIVE_SPEC',
      })),
      queries: Array.from({ length: 8 }, (_, i) => `PostgreSQL 16 UNION query ${i + 1}`),
      publisherFamilies: ['postgresql-docs', 'bad ref!'],
      initialActions: [
        { kind: 'SEARCH_INDEX', query: 'PostgreSQL 16 UNION', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
        { kind: 'READ_CATALOG', query: 'PostgreSQL UNION', questionIds: ['q1'] },
        { kind: 'SEARCH_INDEX', query: 'Extra 3rd action', publisherFamilies: ['postgresql-docs'], questionIds: ['q2'] },
      ],
      clarificationNeeded: false,
      clarificationPrompt: '',
    };
    const parsed = researchPlanV2Schema.safeParse(normalizeResearchPlanV2ProviderOutput(rawPlan));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.version).toBe(2);
      expect(parsed.data.subQuestions).toHaveLength(4);
      expect(parsed.data.queries).toHaveLength(6);
      expect(parsed.data.initialActions).toHaveLength(2);
      expect(parsed.data.publisherFamilies).toEqual(['postgresql-docs']);
    }
  });
});
