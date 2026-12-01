import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_GRAPH_BOUNDS,
  researchExecutionJournalV1Schema,
  researchResultV1Schema,
  type ResearchEvidenceV1,
  type ResearchExecutionJournalV1,
  type ResearchResultV1,
} from '@lms/types';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import { GroqProviderAdapter } from '../../src/infrastructure/llm/groq-provider.js';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { isResearchBackupEnabled, type ProviderProfile } from '../../src/agent-core/policies/ai-policy.js';
import {
  ResearchGraphService,
  type ResearchGraphExecutionContext,
} from '../../src/learning-research/research-graph.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { validateResearchResult } from '../../src/learning-research/research-validator.js';
import {
  deriveResearchCapabilityRequestIdV2,
  type ResearchLease,
} from '../../src/learning-research/research-task.service.js';

function makeEvidence(overrides: Partial<ResearchEvidenceV1> = {}): ResearchEvidenceV1 {
  return {
    evidenceId: 'ev-pg16-1',
    sourceKind: 'EXTERNAL',
    publisherKey: 'postgresql-docs',
    normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
    title: 'PostgreSQL 16 JSON Functions',
    locator: 'section:9.16',
    retrievedAt: '2026-11-22T00:00:00Z',
    publishedAtOrVersion: '16',
    contentHash: 'a'.repeat(64),
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    excerpt: 'PostgreSQL 16 JSON path functions.',
    stale: false,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<ProviderProfile> = {}): ProviderProfile {
  return {
    capability: 'research-text',
    enabled: true,
    configured: true,
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    projectId: 'proj-research-1',
    apiKey: 'fake-gemini-key',
    routeVersion: 'v1',
    profileVersion: 'research-gemini-free-v1',
    termsVersion: 'research-free-20261122-v1',
    policyVersion: 'research-gemini-development-v1',
    requiredScope: 'ai:research:use',
    timeoutMs: 60_000,
    maxPromptBytes: 64_000,
    maxSchemaBytes: 16_000,
    maxInputTokens: 24_000,
    maxOutputTokens: 6_000,
    limits: { rpm: 15, tpm: 250_000, rpd: 500 },
    ...overrides,
  };
}

function makeGroqProfile(): ProviderProfile {
  return makeProfile({
    provider: 'groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',

    accountAlias: 'dev-groq-backup',
    model: 'openai/gpt-oss-120b',
    projectId: null,
    apiKey: 'fake-or-key',
    profileVersion: 'research-groq-free-backup-v1',
  });
}

function makeBackupConsentProfile(provider: 'groq' | 'deepseek' = 'groq') {
  return provider === 'deepseek'
    ? { provider, model: 'deepseek-v4-flash', profileVersion: `deepseek-v1@${'e'.repeat(32)}`,
        termsVersion: 'deepseek-authorized-processing-v1', disclosure: 'Research provider.' }
    : { provider, model: 'openai/gpt-oss-120b', profileVersion: `research-groq-backup-v1@${'f'.repeat(32)}`,
        termsVersion: 'groq-zdr-general-v1', disclosure: 'Research provider.' };
}

function makeSynthResult(evidence: readonly ResearchEvidenceV1[]): ResearchResultV1 {
  return researchResultV1Schema.parse({
    version: 1,
    status: 'COMPLETE',
    summary: 'Verified synthesis backed by allowed evidence.',
    findings: evidence.map((ev, i) => ({
      findingId: `f${i + 1}`,
      questionId: 'q1',
      claim: `Claim supported by ${ev.title}.`,
      status: 'SUPPORTED' as const,
      evidenceIds: [ev.evidenceId],
      scopeOrVersion: ev.publishedAtOrVersion ?? '16',
    })),
    sources: evidence.map((ev) => ({
      evidenceId: ev.evidenceId,
      publisherKey: ev.publisherKey,
      title: ev.title,
      ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
      ...(ev.entityId ? { entityId: ev.entityId } : {}),
      retrievedAt: ev.retrievedAt,
      ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
      rightsRef: ev.rightsRef,
    })),
    conflicts: [],
    limitations: [],
    asOf: '2026-11-22T00:00:00Z',
  });
}

function makeLease(taskId: string, overrides: Partial<ResearchLease> = {}): ResearchLease {
  const requestId = randomUUID();
  return {
    taskId,
    ownerId: 'user-wp2-1',
    requestId,
    conversationId: null,
    parentRequestId: null,
    leaseToken: 1,
    writerGeneration: 1,
    workflowEpoch: 1,
    revision: 2,
    deadlineAt: new Date(Date.now() + 180_000),
    input: {
      requestId,
      goal: 'Compare PostgreSQL 16 and PostgreSQL 18 JSON_TABLE',
      seeds: [],
      language: 'vi',
      researchMode: 'TECH_DECISION',
      consent: { termsVersion: 'v1', profileVersion: 'research-gemini-free-v1', accepted: true },
    },
    policyVersion: 'research-gemini-development-v1',
    profileVersion: 'research-gemini-free-v1',
    termsVersion: 'research-free-20261122-v1',
    sourcePolicyVersion: 'publisher-index-v1',
    ...overrides,
  };
}

describe('WP2 Agentic Research Runtime, Checkpoint Durability & Task-Level Backup (T2.1–T2.3)', () => {
  describe('T2.1: CP0 graph hardening + ProviderRegistry v2/next-action + Groq extract', () => {
    it('re-checks runtime fence before each tool in act loop, propagates UNAVAILABLE catalogStatus, and preserves VALIDATE resume with 0 remaining calls', async () => {
      const graphSvc = new ResearchGraphService();
      const ev = makeEvidence();

      // 1. Mid-batch fence stop before 2nd tool inside act
      let fenceChecks = 0;
      const executedTools: string[] = [];
      const fencedOut = await graphSvc.run(
        {
          taskId: randomUUID(),
          engineVersion: 'LANGGRAPH_V1',
          workflowEpoch: 1,
          inferenceWorkflowEpoch: 1,
          cursor: 'PLAN',
          logicalStepOrdinal: 0,
          adaptationUsed: false,
          goal: 'Check catalog and PostgreSQL 16 docs',
          language: 'en',
          researchMode: 'APP_BLUEPRINT',
          budgetProjection: {
            remainingPhysicalCalls: RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls,
            remainingModelTurns: RESEARCH_GRAPH_BOUNDS.maxModelTurnsPerEpoch,
            remainingIndexGets: RESEARCH_GRAPH_BOUNDS.maxIndexGets,
            remainingSourceGets: RESEARCH_GRAPH_BOUNDS.maxSourceGets,
            remainingCatalogCalls: RESEARCH_GRAPH_BOUNDS.maxCatalogCalls,
            remainingInputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens,
            remainingOutputTokens: RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
          },
        },
        {
          signal: new AbortController().signal,
          checkFence: async () => {
            fenceChecks += 1;
            // Passes load (1), plan (2), act-start (3), tool-1 (4); fences right before tool-2 (5)!
            if (fenceChecks >= 5) {
              return { ok: false, status: 'FENCED', reason: 'CANCELLED_MID_ACT' };
            }
            return { ok: true };
          },
          planStep: async () => ({
            ok: true,
            plan: {
              version: 2,
              researchMode: 'APP_BLUEPRINT',
              subQuestions: [{ questionId: 'q1', question: 'Check SQL', desiredEvidenceKind: 'MANUAL' }],
              queries: ['postgresql 16', 'sql'],
              publisherFamilies: ['postgresql-docs'],
              initialActions: [
                { kind: 'SEARCH_INDEX', query: 'postgresql 16', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
                { kind: 'READ_CATALOG', query: 'sql', questionIds: ['q1'] },
              ],
              clarificationNeeded: false,
            },
          }),
          executeToolAction: async (action) => {
            executedTools.push(action.kind);
            return {
              status: 'FOUND',
              evidence: [ev],
              candidates: [],
              indexGetsUsed: action.kind === 'SEARCH_INDEX' ? 1 : 0,
              sourceGetsUsed: 0,
              catalogCallsUsed: action.kind === 'READ_CATALOG' ? 1 : 0,
            };
          },
          decideStep: vi.fn(),
          synthStep: vi.fn(),
        },
      );
      expect(executedTools).toEqual(['SEARCH_INDEX']);
      expect(fencedOut.terminalStatus).toBe('FENCED');
      expect(fencedOut.stopReason).toBe('CANCELLED_MID_ACT');

      // 2. UNAVAILABLE catalogStatus & failureReason propagation + VALIDATE resume with 0 remaining calls
      let observedCatalogStatus: string | undefined;
      let observedFailureReason: string | undefined;
      const unavailOut = await graphSvc.run(
        {
          taskId: randomUUID(),
          engineVersion: 'LANGGRAPH_V1',
          workflowEpoch: 1,
          inferenceWorkflowEpoch: 1,
          cursor: 'PLAN',
          logicalStepOrdinal: 0,
          adaptationUsed: false,
          goal: 'Check unavailable catalog handling',
          language: 'en',
          researchMode: 'PROJECT_TO_SKILL',
          budgetProjection: {
            remainingPhysicalCalls: 6,
            remainingModelTurns: 3,
            remainingIndexGets: 4,
            remainingSourceGets: 8,
            remainingCatalogCalls: 2,
            remainingInputTokens: 24_000,
            remainingOutputTokens: 6_000,
          },
        },
        {
          signal: new AbortController().signal,
          planStep: async () => ({
            ok: true,
            callsUsed: 2,
            plan: {
              version: 2,
              researchMode: 'PROJECT_TO_SKILL',
              subQuestions: [{ questionId: 'q1', question: 'PG 16 JSON', desiredEvidenceKind: 'MANUAL' }],
              queries: ['pg 16 json'],
              publisherFamilies: ['postgresql-docs'],
              initialActions: [
                { kind: 'SEARCH_INDEX', query: 'pg 16 json', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
                { kind: 'READ_CATALOG', query: 'sql roadmap', questionIds: ['q1'] },
              ],
              clarificationNeeded: false,
            },
          }),
          executeToolAction: async (action) => {
            if (action.kind === 'READ_CATALOG') {
              return {
                status: 'UNAVAILABLE',
                evidence: [],
                candidates: [],
                indexGetsUsed: 0,
                sourceGetsUsed: 0,
                catalogCallsUsed: 1,
                reason: 'CATALOG_TIMEOUT',
              };
            }
            return {
              status: 'FOUND',
              evidence: [ev],
              candidates: [
                {
                  candidateId: 'cand-old-epoch',
                  publisherKey: 'postgresql-docs',
                  normalizedUrl: 'https://www.postgresql.org/docs/15/index.html',
                  title: 'Old epoch candidate',
                  epoch: 99,
                },
                {
                  candidateId: 'cand-current-epoch',
                  publisherKey: 'postgresql-docs',
                  normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
                  title: 'Current epoch candidate',
                  epoch: 1,
                },
              ],
              indexGetsUsed: 1,
              sourceGetsUsed: 1,
              catalogCallsUsed: 0,
            };
          },
          decideStep: async (obs) => {
            observedCatalogStatus = obs.catalogStatus;
            observedFailureReason = obs.failureReason;
            expect(obs.availableCandidateIds).toEqual(['cand-current-epoch']);
            return { ok: true, decision: { kind: 'FINISH', reason: 'SUFFICIENT' }, callsUsed: 2, inputTokens: 120, outputTokens: 40 };
          },
          synthStep: async ({ evidence }) => ({
            ok: true,
            callsUsed: 2,
            inputTokens: 300,
            outputTokens: 200,
            result: makeSynthResult(evidence),
          }),
        },
      );
      expect(observedCatalogStatus).toBe('UNAVAILABLE');
      expect(observedFailureReason).toBe('CATALOG_TIMEOUT');
      expect(unavailOut.budgetProjection.remainingPhysicalCalls).toBe(0);
      expect(unavailOut.terminalStatus).toBe('COMPLETED');

      // Resuming directly at VALIDATE with 0 remaining calls validates resultCandidate cleanly!
      const validateResume = await graphSvc.run(
        {
          taskId: randomUUID(),
          engineVersion: 'LANGGRAPH_V1',
          workflowEpoch: 1,
          inferenceWorkflowEpoch: 1,
          cursor: 'VALIDATE',
          logicalStepOrdinal: 4,
          adaptationUsed: false,
          goal: 'Resume validate with zero remaining calls',
          language: 'en',
          researchMode: 'GENERAL_RESEARCH',
          researchPlan: {
            version: 2,
            researchMode: 'GENERAL_RESEARCH',
            subQuestions: [{ questionId: 'q1', question: 'PG 16 JSON', desiredEvidenceKind: 'MANUAL' }],
            queries: ['pg 16 json'],
            publisherFamilies: ['postgresql-docs'],
            initialActions: [],
            clarificationNeeded: false,
          },
          evidenceRefs: [ev],
          resultCandidate: makeSynthResult([ev]),
          budgetProjection: {
            remainingPhysicalCalls: 0,
            remainingModelTurns: 0,
            remainingIndexGets: 3,
            remainingSourceGets: 7,
            remainingCatalogCalls: 2,
            remainingInputTokens: 20_000,
            remainingOutputTokens: 5_000,
          },
        },
        {
          signal: new AbortController().signal,
          planStep: vi.fn(),
          executeToolAction: vi.fn(),
          decideStep: vi.fn(),
          synthStep: vi.fn(),
        },
      );
      expect(validateResume.terminalStatus).toBe('COMPLETED');
    });

    it('reserves synthesis budget so DECIDE never starves SYNTH when remainingPhysicalCalls < 4', async () => {
      const graphSvc = new ResearchGraphService();
      const decideSpy = vi.fn();
      const synthSpy = vi.fn(async ({ evidence }) => ({
        ok: true,
        callsUsed: 2,
        result: makeSynthResult(evidence),
      }));

      const out = await graphSvc.run(
        {
          taskId: randomUUID(),
          engineVersion: 'LANGGRAPH_V1',
          workflowEpoch: 1,
          inferenceWorkflowEpoch: 1,
          cursor: 'OBSERVE',
          logicalStepOrdinal: 2,
          adaptationUsed: false,
          goal: 'Budget reserve guard check',
          language: 'en',
          researchMode: 'GENERAL_RESEARCH',
          researchPlan: {
            version: 2,
            researchMode: 'GENERAL_RESEARCH',
            subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
            queries: ['pg 16'],
            publisherFamilies: ['postgresql-docs'],
            initialActions: [],
            clarificationNeeded: false,
          },
          evidenceRefs: [makeEvidence()],
          budgetProjection: {
            remainingPhysicalCalls: 2, // Only enough for 1 Gemini turn (SYNTH), must skip DECIDE!
            remainingModelTurns: 2,
            remainingIndexGets: 3,
            remainingSourceGets: 7,
            remainingCatalogCalls: 2,
            remainingInputTokens: 10_000,
            remainingOutputTokens: 4_500,
          },
        },
        {
          signal: new AbortController().signal,
          planStep: vi.fn(),
          executeToolAction: vi.fn(),
          decideStep: decideSpy,
          synthStep: synthSpy,
        },
      );

      expect(decideSpy).not.toHaveBeenCalled();
      expect(synthSpy).toHaveBeenCalledTimes(1);
      expect(out.terminalStatus).toBe('COMPLETED');
    });

    it('supports research.plan.v2 and research.next-action.v1 in ProviderRegistry and GroqProviderAdapter', () => {
      const registry = new AiProviderRegistry();
      const groqAdapter = new GroqProviderAdapter(registry);
      const profile = makeProfile();
      const groqProfile = makeGroqProfile();
      const consent = { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true };

      const planReq = {
        callerService: 'ai-service' as const,
        requestId: randomUUID(),
        purpose: 'research-text' as const,
        resource: { kind: 'RESEARCH_TASK' as const, id: randomUUID(), revision: 1 },
        provenance: { source: 'SYSTEM' as const, actorId: 'u1', taskId: randomUUID(), traceId: 't1' },
        inputHash: 'a'.repeat(64),
        inputSchema: 'research.plan.v2' as const,
        dataPolicy: 'GENERAL' as const,
        consent,
        input: {
          goal: 'Build a dental booking web app',
          language: 'vi',
          researchMode: 'APP_BLUEPRINT',
          constraints: { teamSize: '2 devs' },
          allowedPublishers: ['postgresql-docs', 'react-docs'],
        },
        options: { maxOutputTokens: 1_200 },
        deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const preparedPlan = registry.prepare(planReq as never, profile);
      expect(preparedPlan.kind).toBe('RESEARCH_PLAN_V2');

      const validPlanPayload = {
        version: 2,
        researchMode: 'APP_BLUEPRINT',
        subQuestions: [{ questionId: 'q1', question: 'Compare DB', desiredEvidenceKind: 'MANUAL' }],
        queries: ['PostgreSQL booking ACID'],
        publisherFamilies: ['postgresql-docs'],
        initialActions: [
          { kind: 'SEARCH_INDEX', query: 'PostgreSQL booking ACID', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
        ],
        clarificationNeeded: false,
      };
      const extractedPlan = registry.extract(planReq as never, profile, preparedPlan, {
        candidates: [{ content: { parts: [{ text: JSON.stringify(validPlanPayload) }] } }],
        usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 90 },
      });
      expect((extractedPlan.result as { plan: { version: number }; providerCalls: number }).plan.version).toBe(2);
      expect((extractedPlan.result as { providerCalls: number }).providerCalls).toBe(2);

      // Groq requests use a lowercase JSON schema rather than Gemini's uppercase schema types.
      const groqPreparedPlan = groqAdapter.prepare(
        {
          ...planReq,
          consent: { termsVersion: 'groq-terms', profileVersion: 'or-prof', accepted: true },
        } as never,
        groqProfile,
      );
      const groqGenBody = JSON.parse(groqPreparedPlan.generationBody) as {
        response_format?: { json_schema?: { strict?: boolean; schema?: Record<string, unknown> } };
      };
      expect(groqGenBody.response_format?.json_schema?.schema?.type).toBe('object');
      expect(groqGenBody.response_format?.json_schema?.schema?.additionalProperties).toBe(false);

      const groqExtractedPlan = groqAdapter.extract(planReq as never, groqProfile, groqPreparedPlan, {
        id: 'gen-1',
        model: groqProfile.model,
        usage: { prompt_tokens: 150, completion_tokens: 90, cost: '0' },
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(validPlanPayload) } }],
      });
      expect((groqExtractedPlan.result as { plan: { version: number }; providerCalls: number }).plan.version).toBe(2);
      expect((groqExtractedPlan.result as { providerCalls: number }).providerCalls).toBe(1);

      const decideReq = {
        ...planReq,
        requestId: randomUUID(),
        inputSchema: 'research.next-action.v1' as const,
        input: {
          goal: 'Build a dental booking web app',
          language: 'vi',
          researchMode: 'APP_BLUEPRINT',
          observation: {
            evidenceIds: ['ev-1'],
            supportedQuestionIds: [],
            missingQuestionIds: ['q1'],
            conflicts: [],
            catalogStatus: 'MISS',
            availableCandidateIds: ['cand-pg16'],
            remainingCalls: 4,
            remainingIndexGets: 3,
            remainingSourceGets: 5,
          },
          allowedPublishers: ['postgresql-docs'],
        },
        options: { maxOutputTokens: 300 },
      };
      const preparedDecide = registry.prepare(decideReq as never, profile);
      expect(preparedDecide.kind).toBe('RESEARCH_DECIDE');

      const validDecidePayload = {
        kind: 'READ_ACTION',
        action: { kind: 'READ_SOURCE', candidateIds: ['cand-pg16'], questionIds: ['q1'] },
        rationale: 'Read PostgreSQL 16 candidate to cover missing q1',
      };
      const extractedDecide = registry.extract(decideReq as never, profile, preparedDecide, {
        candidates: [{ content: { parts: [{ text: JSON.stringify(validDecidePayload) }] } }],
        usageMetadata: { promptTokenCount: 110, candidatesTokenCount: 40 },
      });
      expect((extractedDecide.result as { decision: { kind: string } }).decision.kind).toBe('READ_ACTION');
    });

    it('normalizes flat-schema discriminated action/decide/catalog-url noise without weakening security checks', () => {
      const registry = new AiProviderRegistry();
      const groqAdapter = new GroqProviderAdapter(registry);
      const profile = {
        capability: 'research-text' as const, enabled: true, configured: true, provider: 'gemini' as const,
        model: 'gemini-3.5-flash-lite', projectId: 'project-a', apiKey: 'test-key',
        routeVersion: 'r1', profileVersion: 'p1', termsVersion: 't1', policyVersion: 'pol1',
        requiredScope: 'ai:research:use', timeoutMs: 60_000, maxPromptBytes: 96_000, maxSchemaBytes: 32_000,
        maxInputTokens: 24_000, maxOutputTokens: 6_000, limits: null, freeTier: true,
        pricing: { version: 'free', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
          actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n },
        disclosure: 'd',
      };
      const groqProfile = {
        ...profile, provider: 'groq' as const, model: 'openai/gpt-oss-120b',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        accountAlias: 'nexedu-dev-groq', maxOutputTokens: 3_000,
      };
      const consent = { termsVersion: 't1', profileVersion: 'p1', accepted: true as const };

      // 1) A1_PLAN: SEARCH_INDEX missing publisherFamilies + READ_CATALOG carrying stray publisherFamilies & missing query
      const planReq = {
        callerService: 'ai-service' as const,
        requestId: randomUUID(),
        purpose: 'research-text' as const,
        resource: { kind: 'RESEARCH_TASK' as const, id: randomUUID(), revision: 1 },
        provenance: { source: 'SYSTEM' as const, actorId: 'u1', taskId: randomUUID(), traceId: 't1' },
        inputHash: 'a'.repeat(64),
        inputSchema: 'research.plan.v2' as const,
        dataPolicy: 'GENERAL' as const,
        consent,
        input: {
          goal: 'Website đặt lịch khám nha khoa PostgreSQL 16',
          language: 'vi' as const,
          researchMode: 'APP_BLUEPRINT' as const,
          allowedPublishers: ['postgresql-docs', 'owasp-cheatsheets'],
        },
        options: { maxOutputTokens: 1_200 },
        deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const prepPlan = registry.prepare(planReq as never, profile);
      const planSchema = JSON.parse(prepPlan.generationBody).generationConfig.responseFormat.text.schema;
      expect(planSchema.properties.initialActions.items.anyOf).toHaveLength(3);
      expect(planSchema.properties.initialActions.items.anyOf.map((variant: any) => variant.required)).toEqual([
        ['kind', 'query', 'publisherFamilies', 'questionIds'],
        ['kind', 'candidateIds', 'questionIds'],
        ['kind', 'query', 'questionIds'],
      ]);
      const orPlanPrepared = groqAdapter.prepare(planReq as never, groqProfile);
      const orPlanSchema = JSON.parse(orPlanPrepared.generationBody).response_format.json_schema.schema;
      expect(orPlanSchema.properties.initialActions.items.anyOf).toHaveLength(3);
      expect(orPlanSchema.properties.initialActions.items.anyOf.every((variant: any) => variant.additionalProperties === false)).toBe(true);
      const noisyPlan = {
        version: 2,
        researchMode: 'APP_BLUEPRINT',
        subQuestions: [
          { questionId: 'q1', question: 'PostgreSQL 16 appointment locking', desiredEvidenceKind: 'MANUAL' },
          { questionId: 'q2', question: 'NexEdu public backend skills', desiredEvidenceKind: 'CATALOG_PUBLIC' },
        ],
        queries: ['postgresql 16 exclude constraint booking'],
        publisherFamilies: ['postgresql-docs', 'owasp-cheatsheets'],
        initialActions: [
          { kind: 'SEARCH_INDEX', query: 'postgresql 16 exclude constraint', candidateIds: [], questionIds: ['q1'] },
          { kind: 'READ_CATALOG', publisherFamilies: ['postgresql-docs'], questionIds: ['q2'] },
        ],
        clarificationNeeded: false,
      };
      const gemPlan = registry.extract(planReq as never, profile, prepPlan, {
        candidates: [{ content: { parts: [{ text: JSON.stringify(noisyPlan) }] } }],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 80 },
      });
      expect((gemPlan.result as any).plan.initialActions).toEqual([
        { kind: 'SEARCH_INDEX', query: 'postgresql 16 exclude constraint', publisherFamilies: ['postgresql-docs', 'owasp-cheatsheets'], questionIds: ['q1'] },
        { kind: 'READ_CATALOG', query: 'NexEdu public backend skills', questionIds: ['q2'] },
      ]);
      const orPlan = groqAdapter.extract(planReq as never, groqProfile, prepPlan, {
        id: 'gen-plan', model: groqProfile.model, usage: { prompt_tokens: 100, completion_tokens: 80, cost: '0' },
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(noisyPlan) } }],
      });
      expect((orPlan.result as any).plan.initialActions).toHaveLength(2);

      // Genuine invalid plan still throws
      expect(() => registry.extract(planReq as never, profile, prepPlan, {
        candidates: [{ content: { parts: [{ text: JSON.stringify({ ...noisyPlan, initialActions: [{ kind: 'READ_SOURCE', candidateIds: [], questionIds: ['q1'] }] }) }] } }],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 40 },
      })).toThrow();

      // 2) D_BOUNDED_DECIDE: READ_ACTION emitting stray `reason` alongside/instead of `rationale`
      const decideReq = {
        ...planReq,
        requestId: randomUUID(),
        inputSchema: 'research.next-action.v1' as const,
        input: {
          goal: 'Dental booking app',
          language: 'vi' as const,
          researchMode: 'APP_BLUEPRINT' as const,
          observation: {
            evidenceIds: [], supportedQuestionIds: [], missingQuestionIds: ['q1'],
            conflicts: [], catalogStatus: 'MISS' as const, availableCandidateIds: ['cand-1'],
            remainingCalls: 4, remainingIndexGets: 3, remainingSourceGets: 5,
          },
          allowedPublishers: ['postgresql-docs'],
        },
        options: { maxOutputTokens: 300 },
      };
      const prepDecide = registry.prepare(decideReq as never, profile);
      const decideSchema = JSON.parse(prepDecide.generationBody).generationConfig.responseFormat.text.schema;
      expect(decideSchema.anyOf).toHaveLength(4);
      expect(decideSchema.anyOf.map((variant: any) => variant.required)).toEqual([
        ['kind', 'action', 'rationale'],
        ['kind', 'reason'],
        ['kind', 'question'],
        ['kind', 'reason'],
      ]);
      const noisyDecide = {
        kind: 'READ_ACTION',
        action: { kind: 'READ_SOURCE', query: '', publisherFamilies: [], candidateIds: ['cand-1'], questionIds: ['q1'] },
        rationale: 'Read cand-1',
        reason: 'Proceeding to read cand-1',
      };
      const gemDecide = registry.extract(decideReq as never, profile, prepDecide, {
        candidates: [{ content: { parts: [{ text: JSON.stringify(noisyDecide) }] } }],
        usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 30 },
      });
      expect((gemDecide.result as any).decision).toEqual({
        kind: 'READ_ACTION',
        action: { kind: 'READ_SOURCE', candidateIds: ['cand-1'], questionIds: ['q1'] },
        rationale: 'Read cand-1',
      });
      const reasonOnlyDecide = registry.extract(decideReq as never, profile, prepDecide, {
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          ...noisyDecide, rationale: undefined,
        }) }] } }],
        usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 30 },
      });
      expect((reasonOnlyDecide.result as any).decision.rationale).toBe('Proceeding to read cand-1');

      // 3) A2_BLUEPRINT_SYNTH: strips url ONLY when it equals NEXEDU_PUBLIC locator (never strips spoofed https URLs)
      const catEv = {
        evidenceId: 'ev-cat-1',
        sourceKind: 'NEXEDU_PUBLIC' as const,
        publisherKey: 'nexedu-catalog',
        entityId: 'roadmap.backend-ts',
        title: 'Backend TS',
        locator: 'catalog:roadmap:roadmap.backend-ts',
        normalizedUrl: '/roadmaps/roadmap.backend-ts',
        retrievedAt: '2026-11-23T05:45:00.000Z',
        contentHash: 'a'.repeat(64),
        rightsRef: 'NEXEDU_PUBLIC_CATALOG',
        stale: false,
      };
      const synthReq = {
        ...planReq,
        requestId: randomUUID(),
        inputSchema: 'research.synthesize.v1' as const,
        input: {
          goal: 'Dental booking app',
          language: 'vi' as const,
          researchMode: 'APP_BLUEPRINT' as const,
          asOf: '2026-11-23T05:45:00.000Z',
          subQuestions: [{ questionId: 'q1', question: 'Catalog skills', desiredEvidenceKind: 'CATALOG_PUBLIC' }],
          evidencePacket: [catEv],
        },
        options: { maxOutputTokens: 3_000 },
      };
      const prepSynth = registry.prepare(synthReq as never, profile);
      expect(JSON.parse(prepSynth.generationBody).contents[0].parts[0].text).toMatch(/OMIT url|never copy locator/i);
      const baseResult = {
        version: 1, status: 'COMPLETE', summary: 'Ok', findings: [],
        sources: [{
          evidenceId: 'ev-cat-1', publisherKey: 'nexedu-catalog', title: 'Backend TS',
          url: '/roadmaps/roadmap.backend-ts', entityId: 'roadmap.backend-ts',
          retrievedAt: '2026-11-23T05:45:00.000Z', rightsRef: 'NEXEDU_PUBLIC_CATALOG',
        }],
        conflicts: [], limitations: [], asOf: '2026-11-23T05:45:00.000Z',
      };
      const gemSynth = registry.extract(synthReq as never, profile, prepSynth, {
        candidates: [{ content: { parts: [{ text: JSON.stringify(baseResult) }] } }],
        usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 120 },
      });
      expect((gemSynth.result as any).result.sources[0].url).toBeUndefined();
      const orSynth = groqAdapter.extract(synthReq as never, groqProfile, prepSynth, {
        id: 'gen-catalog', model: groqProfile.model, usage: { prompt_tokens: 150, completion_tokens: 120, cost: '0' },
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(baseResult) } }],
      });
      expect((orSynth.result as any).result.sources[0].url).toBeUndefined();

      const spoofedSynth = registry.extract(synthReq as never, profile, prepSynth, {
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          ...baseResult,
          sources: [{ ...baseResult.sources[0], url: 'https://evil.example.com/spoofed' }],
        }) }] } }],
        usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 120 },
      });
      expect((spoofedSynth.result as any).result.sources[0].url).toBe('https://evil.example.com/spoofed');
      expect(validateResearchResult((spoofedSynth.result as any).result, [catEv], {
        allowedQuestionIds: ['q1'],
      }).errors).toContain('Source URL mismatch for ev-cat-1');
      const spoofedGroq = groqAdapter.extract(synthReq as never, groqProfile, prepSynth, {
        id: 'gen-spoofed-catalog', model: groqProfile.model,
        usage: { prompt_tokens: 150, completion_tokens: 120, cost: '0' },
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({
          ...baseResult, sources: [{ ...baseResult.sources[0], url: 'https://evil.example.com/spoofed' }],
        }) } }],
      });
      expect(validateResearchResult((spoofedGroq.result as any).result, [catEv], {
        allowedQuestionIds: ['q1'],
      }).errors).toContain('Source URL mismatch for ev-cat-1');
    });
  });

  describe('T2.2: Durable ResearchExecutionJournalV1, V2 Request IDs, Read Debits & No-Replay on UNKNOWN', () => {
    it('holds legacy Research when an unexpected CPM exception has no readable dispatch proof', async () => {
      const runner = new ResearchRunnerService({} as never, {
        submitCapability: vi.fn(async () => { throw new Error('Interrupted after submission'); }),
        getUsageProjection: vi.fn(async () => { throw new Error('Ledger read unavailable'); }),
      } as never);
      const input = { goal: 'Read PostgreSQL 16 documentation' };
      const lease = makeLease(randomUUID());
      await expect((runner as any).invokeResearchModel(
        lease, 'PLAN', 'research.plan.v1', input, 1_200,
        { requestId: randomUUID(), resourceRevision: 2, effectiveDeadlineAt: lease.deadlineAt.toISOString() },
        'legacy-fence', new AbortController().signal,
      )).resolves.toEqual({ kind: 'UNCERTAIN', status: 'UNKNOWN' });
    });
    it.each([
      { engine: 'LANGGRAPH_V1', version: 999 },
      { engine: 'FUTURE_ENGINE', version: 1 },
    ])('holds an unsupported checkpoint without running either engine', async (usageJournal) => {
      const lease = makeLease(randomUUID());
      const read = vi.fn(async () => ({ status: 'PLANNING', workflowEpoch: lease.workflowEpoch,
        leaseToken: lease.leaseToken, deadlineAt: lease.deadlineAt, usageJournal }));
      const updateMany = vi.fn(async () => { throw new Error('UNEXPECTED_CHECKPOINT_MUTATION'); });
      const submitCapability = vi.fn();
      const graph = { run: vi.fn() };
      const runner = new ResearchRunnerService({ researchTask: { findUnique: read, updateMany } } as never,
        { submitCapability } as never, undefined, graph as never);
      await expect(runner.runClaimed(lease, new AbortController().signal)).resolves.toBe('UNCERTAIN');
      expect(updateMany).not.toHaveBeenCalled();
      expect(submitCapability).not.toHaveBeenCalled();
      expect(graph.run).not.toHaveBeenCalled();
    });

    it('routes LANGGRAPH_V1 tasks through ResearchGraphService, persists stepIntents + readDebits across crash resume, and holds UNKNOWN without replay', async () => {
      const taskId = randomUUID();
      const ev1 = makeEvidence({ evidenceId: 'ev-pg-17', publishedAtOrVersion: '17',
        title: 'PostgreSQL 17 JSON Functions', excerpt: 'PostgreSQL 17 JSON path functions.',
        normalizedUrl: 'https://www.postgresql.org/docs/17/functions-json.html' });
      const ev2 = makeEvidence({
        evidenceId: 'ev-pg-16',
        normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
        publishedAtOrVersion: '16',
        contentHash: 'b'.repeat(64),
      });

      let persistedJournal: Record<string, unknown> = {
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN',
        logicalStepOrdinal: 0,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
      };
      let taskStatus = 'PLANNING';
      let savedResult: Record<string, unknown> | undefined;

      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: taskStatus,
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 2,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: null,
            evidence: null,
            usageJournal: persistedJournal,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) {
              persistedJournal = args.data.usageJournal as Record<string, unknown>;
            }
            if (typeof args.data.status === 'string') {
              taskStatus = args.data.status;
            }
            if (args.data.result) {
              savedResult = args.data.result as Record<string, unknown>;
            }
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const capabilityCalls: Array<{ requestId: string; inputSchema: string }> = [];
      let synthShouldReturnUnknown = true;
      const capabilityMock = {
        submitCapability: vi.fn(async (_caller: string, req: { requestId: string; inputSchema: string }) => {
          capabilityCalls.push({ requestId: req.requestId, inputSchema: req.inputSchema });
          if (req.inputSchema === 'research.plan.v2') {
            return {
              status: 'SETTLED',
              result: {
                plan: {
                  version: 2,
                  researchMode: 'TECH_DECISION',
                  subQuestions: [{ questionId: 'q1', question: 'Check PostgreSQL 16 JSON_TABLE', desiredEvidenceKind: 'MANUAL' }],
                  queries: ['PostgreSQL 16 JSON_TABLE'],
                  publisherFamilies: ['postgresql-docs'],
                  initialActions: [
                    { kind: 'SEARCH_INDEX', query: 'PostgreSQL 16 JSON_TABLE', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
                  ],
                  clarificationNeeded: false,
                },
                providerCalls: 2,
              },
              usage: { inputTokens: 100, outputTokens: 80 },
            };
          }
          if (req.inputSchema === 'research.next-action.v1') {
            return {
              status: 'SETTLED',
              result: {
                decision: {
                  kind: 'READ_ACTION',
                  action: { kind: 'READ_SOURCE', candidateIds: ['cand-pg16'], questionIds: ['q1'] },
                  rationale: 'Need PG 16 version doc',
                },
                providerCalls: 2,
              },
              usage: { inputTokens: 90, outputTokens: 40 },
            };
          }
          if (synthShouldReturnUnknown) {
            return { status: 'UNKNOWN' };
          }
          return {
            status: 'SETTLED',
            result: {
              result: makeSynthResult([ev1, ev2]),
              providerCalls: 2,
            },
            usage: { inputTokens: 200, outputTokens: 150 },
          };
        }),
      };

      const graphService = new ResearchGraphService();
      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, graphService);
      const lease = makeLease(taskId);
      const indexCalls: string[] = [];
      const sourceReads: string[] = [];

      // Attempt 1: PLAN -> SEARCH_INDEX -> DECIDE(READ_SOURCE) -> SYNTH hits UNKNOWN -> returns 'UNCERTAIN' & persists stepIntents!
      const attempt1 = await runner.runClaimed(lease, new AbortController().signal, {
        searchIndex: async (plan) => {
          indexCalls.push(plan.queries[0] ?? '');
          return [
            {
              evidenceId: 'cand-pg17',
              sourceKind: 'EXTERNAL',
              publisherKey: 'postgresql-docs',
              normalizedUrl: ev1.normalizedUrl!,
              title: ev1.title,
              rightsRef: 'POSTGRESQL_DOC_LICENSE',
              score: 95,
            },
            {
              evidenceId: 'cand-pg16',
              sourceKind: 'EXTERNAL',
              publisherKey: 'postgresql-docs',
              normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
              title: 'PG 16 JSON',
              rightsRef: 'POSTGRESQL_DOC_LICENSE',
              score: 70,
            },
          ];
        },
        collectExternal: async (candidates) => {
          for (const c of candidates) sourceReads.push(c.normalizedUrl);
          return {
            evidence: candidates.map((c) =>
              c.normalizedUrl.includes('/16/') ? ev2 : ev1,
            ),
            failedUrls: [],
            sourceGets: candidates.length,
          };
        },
        collectCatalog: async () => [],
      });

      expect(attempt1).toBe('UNCERTAIN');
      expect(savedResult).toBeUndefined();
      expect(capabilityMock.submitCapability).toHaveBeenCalledWith('ai-service', expect.objectContaining({
        inputSchema: 'research.next-action.v1',
        input: expect.objectContaining({
          candidates: expect.arrayContaining([
            { candidateId: 'cand-pg16', publisherKey: 'postgresql-docs', title: 'PG 16 JSON', path: '/docs/16/functions-json.html' },
          ]),
          evidence: [expect.objectContaining({ evidenceId: ev1.evidenceId, excerpt: ev1.excerpt, version: ev1.publishedAtOrVersion })],
          subQuestions: [expect.objectContaining({ questionId: 'q1', question: 'Check PostgreSQL 16 JSON_TABLE' })],
        }),
      }), ['ai:research:use'], expect.anything(), expect.anything());
      const parsedJournal = researchExecutionJournalV1Schema.parse(persistedJournal);
      expect(parsedJournal.engine).toBe('LANGGRAPH_V1');
      expect(parsedJournal.adaptationUsed).toBe(true);
      expect(parsedJournal.readDebits.length).toBeGreaterThanOrEqual(2);
      expect(Object.keys(parsedJournal.stepIntents).some((k) => k.startsWith('SYNTH:'))).toBe(true);
      expect(capabilityCalls.map((c) => c.requestId)).toEqual([
        deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 1, 0, 'PRIMARY'),
        deriveResearchCapabilityRequestIdV2(taskId, 'DECIDE', 1, 1, 2, 'PRIMARY'),
        deriveResearchCapabilityRequestIdV2(taskId, 'SYNTH', 1, 1, 4, 'PRIMARY'),
      ]);

      // Attempt 2 (resuming from persisted journal once UNKNOWN resolves to SETTLED): MUST NOT replay PLAN/SEARCH_INDEX/DECIDE/READ_SOURCE!
      synthShouldReturnUnknown = false;
      indexCalls.length = 0;
      sourceReads.length = 0;
      const synthRequestIdFromAttempt1 = capabilityCalls[2]!.requestId;
      capabilityCalls.length = 0;

      const attempt2 = await runner.runClaimed(lease, new AbortController().signal, {
        searchIndex: async () => [],
        collectExternal: async () => ({ evidence: [], failedUrls: [], sourceGets: 0 }),
        collectCatalog: async () => [],
      });
      expect(attempt2).toBe('COMPLETED');
      expect(indexCalls).toHaveLength(0);
      expect(sourceReads).toHaveLength(0);
      expect(capabilityCalls).toEqual([{ requestId: synthRequestIdFromAttempt1, inputSchema: 'research.synthesize.v1' }]);
    });
  });

  describe('T2.3: Task-level CPM Backup Policy (HOLD by default, single inferenceEpoch switch when explicitly allowed)', () => {
    it.each([false, true])('keeps research-text Backup from switching when enabled=%s but the complete model suffix cannot fit', async (enabled) => {
      const taskId = randomUUID();
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 2,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: null,
            evidence: null,
            usageJournal: {
              version: 1,
              engine: 'LANGGRAPH_V1',
              boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'PLAN',
              logicalStepOrdinal: 0,
              taskWorkflowEpoch: 1,
              activeInferenceEpoch: 1,
              ...(enabled ? { budget: {
                remainingPhysicalCalls: 6, remainingModelTurns: 3, remainingIndexGets: 4,
                remainingSourceGets: 8, remainingCatalogCalls: 2, remainingInputTokens: 24_000,
                remainingOutputTokens: 3_599,
              } } : {}),
            },
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const groqSpy = vi.fn();
      const backupProfile = makeBackupConsentProfile();
      const capabilityMock = {
        submitCapability: vi.fn(async () => ({ status: 'FAILED', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({
          dispatchCertainty: 'NOT_SENT',
          providerFailure: {
            provider: 'gemini',
            phase: 'GENERATE',
            errorOrigin: 'PROVIDER',
            category: 'TRANSIENT_SERVER_ERROR',
            providerStatus: 503,
          },
        })),
        getBackupConsentProfile: vi.fn(async () => backupProfile),
        submitBackupCapability: groqSpy,
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const lease = makeLease(taskId, {
        input: {
          ...makeLease(taskId).input,
          backupConsent: { termsVersion: backupProfile.termsVersion, profileVersion: backupProfile.profileVersion, accepted: true },
        },
      });
      await runner.runClaimed(lease, new AbortController().signal, {
        allowResearchTextBackup: enabled,
        searchIndex: async () => [],
        collectExternal: async () => ({ evidence: [], failedUrls: [], sourceGets: 0 }),
        collectCatalog: async () => [],
      });

      expect(groqSpy).not.toHaveBeenCalled();
    });

    it('performs one-shot activeInferenceEpoch 1 -> 2 switch when explicitly enabled and blocks 2nd switch or switch after UNKNOWN', async () => {
      const taskId = randomUUID();
      let activeEpoch = 1;
      let journalState: ResearchExecutionJournalV1 = researchExecutionJournalV1Schema.parse({
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN',
        logicalStepOrdinal: 0,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
      });

      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 2,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: null,
            evidence: null,
            usageJournal: journalState,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) {
              journalState = researchExecutionJournalV1Schema.parse(args.data.usageJournal);
              activeEpoch = journalState.activeInferenceEpoch;
            }
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const groqCalls: string[] = [];
      const primaryCalls: string[] = [];
      const deepseekProfileVersion = `deepseek-v1@${'e'.repeat(32)}`;
      const deepseekTermsVersion = 'deepseek-authorized-processing-v1';
      const capabilityMock = {
        submitCapability: vi.fn(async (_c: string, req: { requestId: string; inputSchema: string }) => {
          primaryCalls.push(req.requestId);
          return { status: 'FAILED', reason: 'UNAVAILABLE' };
        }),
        getUsageProjection: vi.fn(async () => ({
          dispatchCertainty: 'NOT_SENT',
          providerFailure: {
            provider: 'gemini',
            phase: 'GENERATE',
            errorOrigin: 'PROVIDER',
            category: 'TRANSIENT_SERVER_ERROR',
            providerStatus: 503,
          },
        })),
        getBackupConsentProfile: vi.fn(async () => ({ provider: 'deepseek', model: 'deepseek-v4-flash',
          profileVersion: deepseekProfileVersion, termsVersion: deepseekTermsVersion, disclosure: 'Research provider.' })),
        submitBackupCapability: vi.fn(async (_c: string, req: { requestId: string; inputSchema: string }) => {
          groqCalls.push(req.requestId);
          if (req.inputSchema === 'research.plan.v2') {
            return {
              status: 'SETTLED',
              result: {
                plan: {
                  version: 2,
                  researchMode: 'TECH_DECISION',
                  subQuestions: [{ questionId: 'q1', question: 'Check PG 16', desiredEvidenceKind: 'MANUAL' }],
                  queries: ['pg 16'],
                  publisherFamilies: ['postgresql-docs'],
                  initialActions: [
                    { kind: 'SEARCH_INDEX', query: 'pg 16', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
                  ],
                  clarificationNeeded: false,
                },
                providerCalls: 1,
              },
              usage: { inputTokens: 100, outputTokens: 80 },
            };
          }
          if (req.inputSchema === 'research.next-action.v1') {
            return {
              status: 'SETTLED',
              result: { decision: { kind: 'FINISH', reason: 'DONE' }, providerCalls: 1 },
              usage: { inputTokens: 80, outputTokens: 30 },
            };
          }
          return {
            status: 'SETTLED',
            result: { result: makeSynthResult([makeEvidence()]), providerCalls: 1 },
            usage: { inputTokens: 180, outputTokens: 120 },
          };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const lease = makeLease(taskId, {
        input: {
          ...makeLease(taskId).input,
          backupConsent: { termsVersion: deepseekTermsVersion, profileVersion: deepseekProfileVersion, accepted: true },
        },
      });
      const out = await runner.runClaimed(lease, new AbortController().signal, {
        allowResearchTextBackup: true,
        searchIndex: async () => [
          {
            evidenceId: 'ev-pg16-1',
            sourceKind: 'EXTERNAL',
            publisherKey: 'postgresql-docs',
            normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
            title: 'PostgreSQL 16 JSON Functions',
            rightsRef: 'POSTGRESQL_DOC_LICENSE',
            score: 95,
          },
        ],
        collectExternal: async () => ({ evidence: [makeEvidence()], failedUrls: [], sourceGets: 1 }),
        collectCatalog: async () => [],
      });

      expect(out).toBe('COMPLETED');
      expect(activeEpoch).toBe(2);
      expect(primaryCalls).toHaveLength(1);
      expect(groqCalls).toEqual([
        deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 2, 0, 'BACKUP'),
        deriveResearchCapabilityRequestIdV2(taskId, 'DECIDE', 1, 2, 2, 'BACKUP'),
        deriveResearchCapabilityRequestIdV2(taskId, 'SYNTH', 1, 2, 3, 'BACKUP'),
      ]);
      expect(Object.keys(journalState.backupClaims)).toHaveLength(1);
      expect(journalState.backupClaims['1->2']?.state).toBe('SETTLED');
      expect(journalState.backupClaims['1->2']?.provider).toBe('deepseek');

      // Must block Backup when primary returned UNKNOWN (!restartSafe), even with allowResearchTextBackup=true
      const unknownTaskId = randomUUID();
      const orAfterUnknown = vi.fn();
      const runnerUnknown = new ResearchRunnerService(
        {
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            findUnique: vi.fn(async () => ({
              id: unknownTaskId,
              status: 'PLANNING',
              workflowEpoch: 1,
              leaseToken: 1,
              leaseUntil: new Date(Date.now() + 120_000),
              revision: 2,
              handoffStatus: 'NONE',
              conversationId: null,
              parentRequestId: null,
              writerGeneration: 1,
              profileVersion: 'research-gemini-free-v1',
              deadlineAt: new Date(Date.now() + 120_000),
              plan: null,
              evidence: null,
              usageJournal: {
                version: 1,
                engine: 'LANGGRAPH_V1',
                boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
                cursor: 'PLAN',
                logicalStepOrdinal: 0,
                taskWorkflowEpoch: 1,
                activeInferenceEpoch: 1,
              },
            })),
            updateMany: vi.fn(async () => ({ count: 1 })),
          },
          $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
        } as never,
        {
          submitCapability: vi.fn(async () => ({ status: 'UNKNOWN' })),
          submitBackupCapability: orAfterUnknown,
        } as never,
        undefined,
        new ResearchGraphService(),
      );
      const unknownOutcome = await runnerUnknown.runClaimed(
        makeLease(unknownTaskId, {
          input: {
            ...makeLease(unknownTaskId).input,
            backupConsent: { termsVersion: 'or-v1', profileVersion: 'or-p1', accepted: true },
          },
        }),
        new AbortController().signal,
        { allowResearchTextBackup: true },
      );
      expect(unknownOutcome).toBe('UNCERTAIN');
      expect(orAfterUnknown).not.toHaveBeenCalled();
    });
  });

  describe('CP2 Fixes & Loss/Backup Matrix (P1 #1-#5, P2 #1-#2, P3)', () => {
    it('preserves identical asOf and inputHash on crash resume in SYNTH when lease.input.asOf is omitted', async () => {
      const taskId = randomUUID();
      const ev = makeEvidence();
      let journal: Record<string, unknown> = {
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'SYNTHESIZE',
        logicalStepOrdinal: 3,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
        plan: {
          version: 2,
          researchMode: 'TECH_DECISION',
          subQuestions: [{ questionId: 'q1', question: 'Check PG 16', desiredEvidenceKind: 'MANUAL' }],
          queries: ['pg 16'],
          publisherFamilies: ['postgresql-docs'],
          initialActions: [],
          clarificationNeeded: false,
        },
        evidenceRefs: [ev],
        budget: {
          remainingPhysicalCalls: 2,
          remainingModelTurns: 1,
          remainingIndexGets: 3,
          remainingSourceGets: 7,
          remainingCatalogCalls: 2,
          remainingInputTokens: 20_000,
          remainingOutputTokens: 5_000,
        },
      };
      const submittedSynthInputs: Array<{ requestId: string; inputHash: string; asOf: string }> = [];
      let shouldReturnUnknown = true;

      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'SYNTHESIZING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 3,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: journal.plan,
            evidence: [ev],
            usageJournal: journal,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) journal = args.data.usageJournal as Record<string, unknown>;
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const capabilityMock = {
        submitCapability: vi.fn(async (_c: string, req: { requestId: string; inputHash: string; input: { asOf: string } }) => {
          submittedSynthInputs.push({ requestId: req.requestId, inputHash: req.inputHash, asOf: req.input.asOf });
          expect(serviceBodyHash(req.input)).toBe(req.inputHash);
          if (shouldReturnUnknown) return { status: 'UNKNOWN' };
          return { status: 'SETTLED', result: { result: makeSynthResult([ev]), providerCalls: 2 }, usage: { inputTokens: 100, outputTokens: 80 } };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const lease = makeLease(taskId); // Note: lease.input.asOf is undefined!

      expect(await runner.runClaimed(lease, new AbortController().signal)).toBe('UNCERTAIN');
      await new Promise((r) => setTimeout(r, 15));
      shouldReturnUnknown = false;
      expect(await runner.runClaimed(lease, new AbortController().signal)).toBe('COMPLETED');

      expect(submittedSynthInputs).toHaveLength(2);
      expect(submittedSynthInputs[1]!.asOf).toBe(submittedSynthInputs[0]!.asOf);
      expect(submittedSynthInputs[1]!.inputHash).toBe(submittedSynthInputs[0]!.inputHash);
    });

    it('aborts cleanly without calling provider or tools if persistJournal loses lease CAS (count=0)', async () => {
      const taskId = randomUUID();
      const submitSpy = vi.fn();
      const searchSpy = vi.fn();
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 2,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: null,
            evidence: null,
            usageJournal: {
              version: 1,
              engine: 'LANGGRAPH_V1',
              boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'PLAN',
              logicalStepOrdinal: 0,
              taskWorkflowEpoch: 1,
              activeInferenceEpoch: 1,
            },
          })),
          updateMany: vi.fn(async () => ({ count: 0 })), // Lease lost right before persistJournal!
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const runner = new ResearchRunnerService(
        prismaMock as never,
        { submitCapability: submitSpy } as never,
        undefined,
        new ResearchGraphService(),
      );
      const outcome = await runner.runClaimed(makeLease(taskId), new AbortController().signal, {
        searchIndex: searchSpy as never,
      });
      expect(outcome).toBe('FENCED');
      expect(submitSpy).not.toHaveBeenCalled();
      expect(searchSpy).not.toHaveBeenCalled();
    });

    it('accounts exact indexGets per fetched publisher and persists readDebits even when SEARCH_INDEX throws', async () => {
      const taskId = randomUUID();
      let persistedJournal: Record<string, unknown> = {
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN',
        logicalStepOrdinal: 0,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
      };
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 2,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: null,
            evidence: null,
            usageJournal: persistedJournal,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) persistedJournal = args.data.usageJournal as Record<string, unknown>;
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const capabilityMock = {
        submitCapability: vi.fn(async (_c: string, req: { inputSchema: string }) => {
          if (req.inputSchema === 'research.plan.v2') {
            return {
              status: 'SETTLED',
              result: {
                plan: {
                  version: 2,
                  researchMode: 'APP_BLUEPRINT',
                  subQuestions: [{ questionId: 'q1', question: 'Check multi-publisher docs', desiredEvidenceKind: 'MANUAL' }],
                  queries: ['pg and node'],
                  publisherFamilies: ['postgresql-docs', 'nodejs-docs', 'react-docs', 'w3c-standards'],
                  initialActions: [
                    {
                      kind: 'SEARCH_INDEX',
                      query: 'pg and node',
                      publisherFamilies: ['postgresql-docs', 'nodejs-docs', 'react-docs', 'w3c-standards'],
                      questionIds: ['q1'],
                    },
                  ],
                  clarificationNeeded: false,
                },
                providerCalls: 2,
              },
              usage: { inputTokens: 80, outputTokens: 60 },
            };
          }
          if (req.inputSchema === 'research.next-action.v1') {
            return { status: 'SETTLED', result: { decision: { kind: 'INSUFFICIENT', reason: 'INDEX_TIMEOUT' }, providerCalls: 2 }, usage: { inputTokens: 40, outputTokens: 20 } };
          }
          return { status: 'FAILED' };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const debitsBeforeReads: number[] = [];
      const out = await runner.runClaimed(makeLease(taskId), new AbortController().signal, {
        searchIndex: async (_plan, policy) => {
          expect(policy.maxIndexGets).toBe(RESEARCH_GRAPH_BOUNDS.initialExternalIndexReserve);
          debitsBeforeReads.push(...researchExecutionJournalV1Schema.parse(persistedJournal).readDebits.map(debit => debit.indexGetsUsed));
          throw new Error('INDEX_NETWORK_TIMEOUT');
        },
      });
      expect(out).toBe('COMPLETED');
      const parsed = researchExecutionJournalV1Schema.parse(persistedJournal);
      // Initial index requests preserve one GET for the adaptive follow-up.
      expect(parsed.readDebits[0]?.indexGetsUsed).toBe(3);
      expect(debitsBeforeReads).toEqual([3]);
    });

    it('passes backupConsent as consent for Groq Backup, checkpoints decide(FINISH) before SYNTH crash, and enforces pre-CAS budgetReady', async () => {
      const taskId = randomUUID();
      let journal: ResearchExecutionJournalV1 = researchExecutionJournalV1Schema.parse({
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN',
        logicalStepOrdinal: 0,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
      });
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'SYNTHESIZING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 3,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 120_000),
            plan: journal.plan,
            evidence: journal.evidenceRefs,
            usageJournal: journal,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) journal = researchExecutionJournalV1Schema.parse(args.data.usageJournal);
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const decideCountBeforeCrash = { count: 0 };
      const groqReqs: Array<{ consent: unknown; backupConsent: unknown; inputSchema: string }> = [];
      let crashOnSynth = true;
      const groqProfileVersion = `research-groq-backup-v1@${'f'.repeat(32)}`;
      const groqTermsVersion = 'groq-zdr-general-v1';
      const capabilityMock = {
        submitCapability: vi.fn(async (_c: string, req: { inputSchema: string }) => {
          if (req.inputSchema === 'research.plan.v2') {
            return {
              status: 'SETTLED',
              result: {
                plan: {
                  version: 2,
                  researchMode: 'TECH_DECISION',
                  subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
                  queries: ['pg'],
                  publisherFamilies: ['postgresql-docs'],
                  initialActions: [{ kind: 'SEARCH_INDEX', query: 'pg', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] }],
                  clarificationNeeded: false,
                },
                providerCalls: 2,
              },
              usage: { inputTokens: 100, outputTokens: 60 },
            };
          }
          if (req.inputSchema === 'research.next-action.v1') {
            decideCountBeforeCrash.count += 1;
            return {
              status: 'SETTLED',
              result: { decision: { kind: 'FINISH', reason: 'SUFFICIENT' }, providerCalls: 2 },
              usage: { inputTokens: 80, outputTokens: 40 },
            };
          }
          return { status: 'FAILED', reason: 'UNAVAILABLE' };
        }),
        getUsageProjection: vi.fn(async () => ({
          dispatchCertainty: 'NOT_SENT',
          providerFailure: {
            provider: 'gemini',
            phase: 'GENERATE',
            errorOrigin: 'PROVIDER',
            category: 'TRANSIENT_SERVER_ERROR',
            providerStatus: 503,
          },
        })),
        getBackupConsentProfile: vi.fn(async () => ({ provider: 'groq', model: 'openai/gpt-oss-120b',
          profileVersion: groqProfileVersion, termsVersion: groqTermsVersion, disclosure: 'Research provider.' })),
        submitBackupCapability: vi.fn(async (_c: string, req: { consent: unknown; backupConsent: unknown; inputSchema: string }) => {
          groqReqs.push({ consent: req.consent, backupConsent: req.backupConsent, inputSchema: req.inputSchema });
          if (crashOnSynth) return { status: 'UNKNOWN' };
          return {
            status: 'SETTLED',
            result: { result: makeSynthResult([makeEvidence()]), providerCalls: 1 },
            usage: { inputTokens: 150, outputTokens: 120 },
          };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const lease = makeLease(taskId, {
        input: {
          ...makeLease(taskId).input,
          backupConsent: { termsVersion: groqTermsVersion, profileVersion: groqProfileVersion, accepted: true },
        },
      });
      const deps = {
        allowResearchTextBackup: true,
        searchIndex: async () => [
          {
            evidenceId: 'ev-pg16-1',
            sourceKind: 'EXTERNAL' as const,
            publisherKey: 'postgresql-docs',
            normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
            title: 'PG 16',
            rightsRef: 'POSTGRESQL_DOC_LICENSE',
            score: 95,
          },
        ],
        collectExternal: async () => ({ evidence: [makeEvidence()], failedUrls: [], sourceGets: 1 }),
        collectCatalog: async () => [],
      };

      // Epoch 1 settles PLAN + DECIDE(FINISH), checkpoints cursor='SYNTHESIZE', switches to Backup at SYNTH, hits UNKNOWN!
      expect(await runner.runClaimed(lease, new AbortController().signal, deps)).toBe('UNCERTAIN');
      expect(journal.cursor).toBe('SYNTHESIZE');
      expect(groqReqs).toHaveLength(1);
      // Backup call must send Groq backupConsent profile/terms as request.consent too (CPM consent check)
      expect(groqReqs[0]!.consent).toEqual({
        termsVersion: groqTermsVersion,
        profileVersion: groqProfileVersion,
        accepted: true,
      });

      // Resume in Epoch 2: MUST resume directly at SYNTHESIZE without re-calling DECIDE on Groq!
      crashOnSynth = false;
      expect(await runner.runClaimed(lease, new AbortController().signal, deps)).toBe('COMPLETED');
      expect(decideCountBeforeCrash.count).toBe(1);
      expect(groqReqs.map((r) => r.inputSchema)).toEqual(['research.synthesize.v1', 'research.synthesize.v1']);
    });

    it('AiCapabilityService.assertOperationalBackup allows Epoch 2 steps when backupClaims["1->2"].state is SETTLED and blocks FAILED', async () => {
      const taskId = randomUUID();
      const sourceReqId = randomUUID();
      const planBackupReqId = deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 2, 0, 'BACKUP');
      const synthBackupReqId = deriveResearchCapabilityRequestIdV2(taskId, 'SYNTH', 1, 2, 3, 'BACKUP');
      const actorId = 'user-wp2-1';
      const { createHash } = await import('node:crypto');
      const actorHash = createHash('sha256').update(actorId).digest('hex');

      const makeSvc = (claimState: 'CLAIMED' | 'SETTLED' | 'FAILED') => {
        const svc = new AiCapabilityService(
          {
            aiProviderRequest: {
              findUnique: vi.fn(async () => ({
                callerService: 'ai-service',
                requestId: sourceReqId,
                provider: 'gemini',
                status: 'FAILED',
                capability: 'research-text',
                ownerResourceRef: `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:actor-${actorHash}`,
                routingSnapshot: { developmentAuthorizationId: 'dev-auth-1' },
                result: null,
                attempts: [],
              })),
            },
          } as never,
          { getCapabilityCandidates: vi.fn(() => [
            { capability: 'research-text', provider: 'gemini', enabled: true, configured: true,
              model: 'gemini-4-hydrogen', projectId: 'gemini-project', profileVersion: 'research-gemini-v1',
              termsVersion: 'research-gemini-terms-v1', routeVersion: 'gemini-route', disclosure: 'Gemini.' },
            { capability: 'research-text', provider: 'groq', enabled: true, configured: true,
              model: 'openai/gpt-oss-120b', projectId: 'groq-project', profileVersion: 'or-profile@abc',
              termsVersion: 'groq-terms-v1', routeVersion: 'groq-route', disclosure: 'Groq.' },
          ]) } as never,
          {} as never,
          {} as never,
        );
        vi.spyOn(svc, 'getUsageProjection').mockResolvedValue({
          attemptIds: ['att-1'],
          reservedUsdMicros: '0',
          actualUsdMicros: '0',
          generateDispatchState: 'NOT_SENT',
          dispatchCertainty: 'NOT_SENT',
          providerFailure: {
            provider: 'gemini',
            phase: 'GENERATE',
            errorOrigin: 'PROVIDER',
            category: 'TRANSIENT_SERVER_ERROR',
            providerStatus: 503,
          },
        });
        return { svc, claimState };
      };

      const buildOwner = (claimState: 'CLAIMED' | 'SETTLED' | 'FAILED') => ({
        ownerId: actorId,
        requestId: randomUUID(),
        revision: 2,
        acceptedAt: new Date(),
        status: 'SYNTHESIZING',
        input: {
          backupConsent: { termsVersion: 'groq-terms-v1', profileVersion: 'or-profile@abc', accepted: true },
        },
        usageJournal: {
          version: 1,
          engine: 'LANGGRAPH_V1',
          boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'SYNTHESIZE',
          logicalStepOrdinal: 3,
          taskWorkflowEpoch: 1,
          activeInferenceEpoch: 2,
          stepIntents: {
            [`SYNTH:1:2:3:BACKUP`]: {
              requestId: synthBackupReqId,
              phase: 'SYNTH',
              providerKind: 'BACKUP',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 2,
              stepOrdinal: 3,
              resourceRevision: 2,
              asOf: '2026-11-22T00:00:00Z',
              effectiveDeadlineAt: new Date(Date.now() + 60_000).toISOString(),
              inputHash: 'a'.repeat(64),
              sourcePolicyVersion: 'publisher-index-v1',
            },
          },
          backupClaims: {
            '1->2': {
              version: 1,
              fromInferenceEpoch: 1,
              toInferenceEpoch: 2,
              sourceRequestId: sourceReqId,
              backupRootRequestId: planBackupReqId,
              provider: 'groq',
              reasonCode: 'PROVIDER_UNAVAILABLE',
              state: claimState,
              claimedAt: '2026-11-22T00:00:00Z',
            },
          },
        },
      });

      const baseReq = {
        callerService: 'ai-service',
        requestId: synthBackupReqId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, traceId: 't-op' },
        backupConsent: { termsVersion: 'groq-terms-v1', profileVersion: 'or-profile@abc', accepted: true },
      };

      const settledCase = makeSvc('SETTLED');
      await expect(
        (settledCase.svc as unknown as {
          assertOperationalBackup: (c: string, r: unknown, o: unknown, a: string) => Promise<void>;
        }).assertOperationalBackup('ai-service', baseReq, buildOwner('SETTLED'), 'dev-auth-1'),
      ).resolves.toBeUndefined();

      const failedCase = makeSvc('FAILED');
      await expect(
        (failedCase.svc as unknown as {
          assertOperationalBackup: (c: string, r: unknown, o: unknown, a: string) => Promise<void>;
        }).assertOperationalBackup('ai-service', baseReq, buildOwner('FAILED'), 'dev-auth-1'),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('WP-F1: Task-Level Backup Switch on SENT/UNKNOWN, Adaptive Suffix Budget & Immediate Terminal State', () => {
    it('test_backup_switch_blocks_cross_provider_retry_after_primary_503_was_sent', async () => {
      const taskId = randomUUID();
      let journalState: ResearchExecutionJournalV1 = researchExecutionJournalV1Schema.parse({
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN',
        logicalStepOrdinal: 0,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
      });

      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId,
            status: 'PLANNING',
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000),
            revision: 2,
            handoffStatus: 'NONE',
            conversationId: null,
            parentRequestId: null,
            writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1',
            deadlineAt: new Date(Date.now() + 180_000),
            plan: null,
            evidence: null,
            usageJournal: journalState,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) {
              journalState = researchExecutionJournalV1Schema.parse(args.data.usageJournal);
            }
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const groqReqs: Array<{ requestId: string; inputSchema: string; maxOutputTokens: number }> = [];
      const backupProfile = makeBackupConsentProfile('deepseek');
      const primaryReqId = deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 1, 0, 'PRIMARY');
      const capabilityMock = {
        submitCapability: vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({
          attemptIds: ['att-ct', 'att-gen'],
          physicalPhases: [
            { attemptId: 'att-ct', phase: 'COUNT_TOKENS', state: 'SENT' as const },
            { attemptId: 'att-gen', phase: 'GENERATE', state: 'SENT' as const },
          ],
          inputTokens: 150,
          outputTokens: 1_200,
          dispatchCertainty: 'SENT',
          providerFailure: {
            provider: 'gemini',
            phase: 'GENERATE',
            errorOrigin: 'PROVIDER',
            category: 'TRANSIENT_SERVER_ERROR',
            providerStatus: 503,
          },
        })),
        getBackupConsentProfile: vi.fn(async () => backupProfile),
        submitBackupCapability: vi.fn(async (_c: string, req: { requestId: string; inputSchema: string; options: { maxOutputTokens: number } }) => {
          groqReqs.push({ requestId: req.requestId, inputSchema: req.inputSchema, maxOutputTokens: req.options.maxOutputTokens });
          if (req.inputSchema === 'research.plan.v2') {
            return {
              status: 'SETTLED',
              result: {
                plan: {
                  version: 2,
                  researchMode: 'TECH_DECISION',
                  subQuestions: [{ questionId: 'q1', question: 'Check PG 16', desiredEvidenceKind: 'MANUAL' }],
                  queries: ['pg 16'],
                  publisherFamilies: ['postgresql-docs'],
                  initialActions: [
                    { kind: 'SEARCH_INDEX', query: 'pg 16', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] },
                  ],
                  clarificationNeeded: false,
                },
                providerCalls: 1,
              },
              usage: { inputTokens: 120, outputTokens: 100 },
            };
          }
          if (req.inputSchema === 'research.next-action.v1') {
            return {
              status: 'SETTLED',
              result: { decision: { kind: 'FINISH', reason: 'DONE' }, providerCalls: 1 },
              usage: { inputTokens: 80, outputTokens: 30 },
            };
          }
          return {
            status: 'SETTLED',
            result: { result: makeSynthResult([makeEvidence()]), providerCalls: 1 },
            usage: { inputTokens: 200, outputTokens: 150 },
          };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const lease = makeLease(taskId, {
        input: {
          ...makeLease(taskId).input,
          backupConsent: { termsVersion: backupProfile.termsVersion, profileVersion: backupProfile.profileVersion, accepted: true },
        },
      });
      const out = await runner.runClaimed(lease, new AbortController().signal, {
        allowResearchTextBackup: true,
        searchIndex: async () => [
          {
            evidenceId: 'ev-pg16-1',
            sourceKind: 'EXTERNAL',
            publisherKey: 'postgresql-docs',
            normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
            title: 'PostgreSQL 16 JSON Functions',
            rightsRef: 'POSTGRESQL_DOC_LICENSE',
            score: 95,
          },
        ],
        collectExternal: async () => ({ evidence: [makeEvidence()], failedUrls: [], sourceGets: 1 }),
        collectCatalog: async () => [],
      });

      expect(out).toBe('COMPLETED');
      expect(prismaMock.researchTask.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED', phase: 'TERMINAL', reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE' }),
      }));
      expect(journalState.activeInferenceEpoch).toBe(1);
      expect(journalState.backupClaims).toEqual({});
      expect(groqReqs).toEqual([]);
    });

    it('test_backup_switch_is_blocked_after_unknown_network_transport_failure', async () => {
      const taskId = randomUUID();
      const actorId = 'user-wp2-1';
      const { createHash } = await import('node:crypto');
      const actorHash = createHash('sha256').update(actorId).digest('hex');
      const sourceReqId = deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 1, 0, 'PRIMARY');
      const backupPlanReqId = deriveResearchCapabilityRequestIdV2(taskId, 'PLAN', 1, 2, 0, 'BACKUP');

      // A cross-provider Research backup must remain blocked while the original outcome is UNKNOWN.
      const capSvc = new AiCapabilityService(
        {
          aiProviderRequest: {
            findUnique: vi.fn(async () => ({
              callerService: 'ai-service',
              requestId: sourceReqId,
              provider: 'gemini',
              status: 'UNKNOWN',
              capability: 'research-text',
              ownerResourceRef: `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:actor-${actorHash}`,
              routingSnapshot: { developmentAuthorizationId: 'dev-auth-1' },
              result: null,
              attempts: [],
            })),
          },
        } as never,
        { getCapabilityCandidates: vi.fn(() => []) } as never,
        {} as never,
        {} as never,
      );
      vi.spyOn(capSvc, 'getUsageProjection').mockResolvedValue({
        attemptIds: ['att-1'],
        reservedUsdMicros: '0',
        actualUsdMicros: '0',
        generateDispatchState: 'UNKNOWN',
        dispatchCertainty: 'UNKNOWN',
        providerFailure: {
          provider: 'gemini',
          phase: 'GENERATE',
          errorOrigin: 'NETWORK',
          category: 'TRANSPORT_FAILURE',
        },
      });
      await expect(
        (capSvc as any).assertOperationalBackup(
          'ai-service',
          {
            callerService: 'ai-service',
            requestId: backupPlanReqId,
            purpose: 'research-text',
            resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
            provenance: { source: 'SYSTEM', actorId, taskId, traceId: 't-op' },
            backupConsent: { termsVersion: 'or-v1', profileVersion: 'or-p1', accepted: true },
          },
          {
            ownerId: actorId,
            requestId: randomUUID(),
            revision: 2,
            acceptedAt: new Date(),
            status: 'PLANNING',
            input: { backupConsent: { termsVersion: 'or-v1', profileVersion: 'or-p1', accepted: true } },
            usageJournal: {
              version: 1,
              engine: 'LANGGRAPH_V1',
              boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'PLAN',
              logicalStepOrdinal: 0,
              taskWorkflowEpoch: 1,
              activeInferenceEpoch: 2,
              stepIntents: {
                'PLAN:1:2:0:BACKUP': {
                  requestId: backupPlanReqId,
                  phase: 'PLAN',
                  providerKind: 'BACKUP',
                  taskWorkflowEpoch: 1,
                  inferenceWorkflowEpoch: 2,
                  stepOrdinal: 0,
                  resourceRevision: 2,
                  asOf: '2026-11-22T00:00:00Z',
                  effectiveDeadlineAt: new Date(Date.now() + 60_000).toISOString(),
                  inputHash: 'a'.repeat(64),
                  sourcePolicyVersion: 'publisher-index-v1',
                },
              },
              backupClaims: {
                '1->2': {
                  version: 1,
                  fromInferenceEpoch: 1,
                  toInferenceEpoch: 2,
                  sourceRequestId: sourceReqId,
                  backupRootRequestId: backupPlanReqId,
                  provider: 'groq',
                  reasonCode: 'PROVIDER_TRANSPORT_UNCERTAIN',
                  state: 'CLAIMED',
                  claimedAt: '2026-11-22T00:00:00Z',
                },
              },
            },
          },
          'dev-auth-1',
        ),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });

      // 2. Preserve the uncertain primary outcome; an accepted backup consent cannot authorize replay.
      let journalState = researchExecutionJournalV1Schema.parse({
        version: 1,
        engine: 'LANGGRAPH_V1',
        boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN',
        logicalStepOrdinal: 0,
        taskWorkflowEpoch: 1,
        activeInferenceEpoch: 1,
      });
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'PLANNING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'NONE',
            conversationId: null, parentRequestId: null, writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: null, usageJournal: journalState,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) journalState = researchExecutionJournalV1Schema.parse(args.data.usageJournal);
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const orMock = vi.fn(async (_c: string, req: { inputSchema: string }) => {
        if (req.inputSchema === 'research.plan.v2') {
          return {
            status: 'SETTLED',
            result: {
              plan: {
                version: 2, researchMode: 'TECH_DECISION',
                subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
                queries: ['pg'], publisherFamilies: ['postgresql-docs'],
                initialActions: [{ kind: 'SEARCH_INDEX', query: 'pg', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] }],
                clarificationNeeded: false,
              },
              providerCalls: 1,
            },
            usage: { inputTokens: 100, outputTokens: 80 },
          };
        }
        if (req.inputSchema === 'research.next-action.v1') {
          return { status: 'SETTLED', result: { decision: { kind: 'FINISH', reason: 'DONE' }, providerCalls: 1 }, usage: { inputTokens: 60, outputTokens: 20 } };
        }
        return { status: 'SETTLED', result: { result: makeSynthResult([makeEvidence()]), providerCalls: 1 }, usage: { inputTokens: 150, outputTokens: 100 } };
      });
      const runner = new ResearchRunnerService(prismaMock as never, {
        submitCapability: vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' })),
        getBackupConsentProfile: vi.fn(async () => makeBackupConsentProfile()),
        getUsageProjection: vi.fn(async () => ({
          attemptIds: ['att-1'],
          physicalPhases: [{ attemptId: 'att-1', phase: 'GENERATE', state: 'UNKNOWN' as const }],
          inputTokens: 100,
          outputTokens: 1_200,
          dispatchCertainty: 'UNKNOWN',
          providerFailure: { provider: 'gemini', phase: 'GENERATE', errorOrigin: 'NETWORK', category: 'TRANSPORT_FAILURE' },
        })),
        submitBackupCapability: orMock,
      } as never, undefined, new ResearchGraphService());
      const backupProfile = makeBackupConsentProfile();
      const lease = makeLease(taskId, {
        input: { ...makeLease(taskId).input, backupConsent: { termsVersion: backupProfile.termsVersion,
          profileVersion: backupProfile.profileVersion, accepted: true } },
      });
      const out = await runner.runClaimed(lease, new AbortController().signal, {
        allowResearchTextBackup: true,
        searchIndex: async () => [{
          evidenceId: 'ev-pg16-1', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs',
          normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html', title: 'PG 16', rightsRef: 'POSTGRESQL_DOC_LICENSE', score: 90,
        }],
        collectExternal: async () => ({ evidence: [makeEvidence()], failedUrls: [], sourceGets: 1 }),
        collectCatalog: async () => [],
      });
      expect(out).toBe('UNCERTAIN');
      expect(orMock).not.toHaveBeenCalled();
      expect(journalState.backupClaims).toEqual({});
    });

    it('test_backup_switch_blocked_when_policy_disabled_or_missing_backup_consent', async () => {
      expect(isResearchBackupEnabled({} as NodeJS.ProcessEnv)).toBe(false);
      expect(isResearchBackupEnabled({ NODE_ENV: 'development', NEXEDU_RESEARCH_BACKUP_ENABLED: 'true' } as NodeJS.ProcessEnv)).toBe(false);
      expect(isResearchBackupEnabled({
        NODE_ENV: 'production',
        NEXEDU_RESEARCH_BACKUP_ENABLED: 'true',
        NEXEDU_INFERENCE_FALLBACK_ENABLED: 'true',
      } as NodeJS.ProcessEnv)).toBe(false);

      const taskId = randomUUID();
      const orSpy = vi.fn();
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'PLANNING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'NONE',
            conversationId: null, parentRequestId: null, writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: null,
            usageJournal: {
              version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
            },
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const runner = new ResearchRunnerService(prismaMock as never, {
        submitCapability: vi.fn(async () => ({ status: 'FAILED', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({
          dispatchCertainty: 'NOT_SENT',
          providerFailure: { provider: 'gemini', phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 },
        })),
        submitBackupCapability: orSpy,
      } as never, undefined, new ResearchGraphService());

      // Missing backupConsent even when allowResearchTextBackup=true
      await runner.runClaimed(makeLease(taskId), new AbortController().signal, { allowResearchTextBackup: true });
      expect(orSpy).not.toHaveBeenCalled();

      // Policy OFF even when backupConsent is present
      const leaseWithConsent = makeLease(taskId, {
        input: { ...makeLease(taskId).input, backupConsent: { termsVersion: 'or-v1', profileVersion: 'or-p1', accepted: true } },
      });
      await runner.runClaimed(leaseWithConsent, new AbortController().signal, { allowResearchTextBackup: false });
      expect(orSpy).not.toHaveBeenCalled();
    });

    it('test_backup_switch_blocked_when_remaining_output_below_minimum_viable_suffix', async () => {
      const taskId = randomUUID();
      const orSpy = vi.fn();
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'PLANNING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'NONE',
            conversationId: null, parentRequestId: null, writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: null,
            usageJournal: {
              version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
              budget: {
                remainingPhysicalCalls: 6, remainingModelTurns: 3, remainingIndexGets: 4,
                remainingSourceGets: 8, remainingCatalogCalls: 2, remainingInputTokens: 24_000,
                remainingOutputTokens: 4_799, // minus 1,200 Gemini PLAN UNKNOWN = 3,599 (< 3,600 min suffix!)
              },
            },
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const runner = new ResearchRunnerService(prismaMock as never, {
        submitCapability: vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({
          attemptIds: ['a1', 'a2'],
          physicalPhases: [
            { attemptId: 'a1', phase: 'COUNT_TOKENS', state: 'SENT' as const },
            { attemptId: 'a2', phase: 'GENERATE', state: 'UNKNOWN' as const },
          ],
          inputTokens: 150,
          outputTokens: 1_200,
          dispatchCertainty: 'SENT',
          providerFailure: { provider: 'gemini', phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 },
        })),
        submitBackupCapability: orSpy,
      } as never, undefined, new ResearchGraphService());
      const lease = makeLease(taskId, {
        input: { ...makeLease(taskId).input, backupConsent: { termsVersion: 'or-v1', profileVersion: 'or-p1', accepted: true } },
      });
      await runner.runClaimed(lease, new AbortController().signal, { allowResearchTextBackup: true });
      expect(orSpy).not.toHaveBeenCalled();
    });

    it('test_plan_provider_503_with_backup_off_commits_terminal_failed_immediately', async () => {
      const taskId = randomUUID();
      const taskUpdates: Array<{ where: Record<string, unknown>; data: Record<string, unknown> }> = [];
      const outboxCreates = vi.fn();
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'PLANNING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'PENDING',
            conversationId: randomUUID(), parentRequestId: randomUUID(), writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: null,
            usageJournal: {
              version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
            },
          })),
          updateMany: vi.fn(async (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
            taskUpdates.push(args);
            return { count: 1 };
          }),
        },
        aiAgentJobOutbox: { createMany: outboxCreates },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const runner = new ResearchRunnerService(prismaMock as never, {
        submitCapability: vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({
          attemptIds: ['a1', 'a2'],
          physicalPhases: [
            { attemptId: 'a1', phase: 'COUNT_TOKENS', state: 'SENT' as const },
            { attemptId: 'a2', phase: 'GENERATE', state: 'UNKNOWN' as const },
          ],
          inputTokens: 150,
          outputTokens: 1_200,
          dispatchCertainty: 'SENT',
          providerFailure: { provider: 'gemini', phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 },
        })),
      } as never, undefined, new ResearchGraphService());

      const out = await runner.runClaimed(makeLease(taskId), new AbortController().signal, { allowResearchTextBackup: false });
      expect(out).toBe('COMPLETED');
      expect(outboxCreates).not.toHaveBeenCalled();
      const terminalUpdate = taskUpdates.at(-1)?.data;
      expect(terminalUpdate).toMatchObject({
        status: 'FAILED',
        phase: 'TERMINAL',
        reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE',
        resultHash: null,
        workflowEpoch: { increment: 1 },
        handoffStatus: 'REJECTED',
      });
    });

    it('test_synth_provider_503_with_evidence_commits_partial_immediately', async () => {
      const taskId = randomUUID();
      const ev = makeEvidence();
      const taskUpdates: Array<Record<string, unknown>> = [];
      const outboxCreates = vi.fn();
      let storedJoinJob: unknown = null;
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'SYNTHESIZING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 3, handoffStatus: 'PENDING',
            conversationId: randomUUID(), parentRequestId: randomUUID(), writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: [ev],
            usageJournal: {
              version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'SYNTHESIZE', logicalStepOrdinal: 3, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
              plan: {
                version: 2, researchMode: 'TECH_DECISION',
                subQuestions: [{ questionId: 'q1', question: 'Check PG 16', desiredEvidenceKind: 'MANUAL' }],
                queries: ['pg 16'], publisherFamilies: ['postgresql-docs'], initialActions: [], clarificationNeeded: false,
              },
              evidenceRefs: [ev],
              budget: {
                remainingPhysicalCalls: 2, remainingModelTurns: 1, remainingIndexGets: 3,
                remainingSourceGets: 7, remainingCatalogCalls: 2, remainingInputTokens: 20_000, remainingOutputTokens: 4_800,
              },
            },
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            return { count: 1 };
          }),
        },
        aiAgentJobOutbox: {
          createMany: vi.fn(async (args: { data: { id: string; job: unknown } }) => {
            outboxCreates(args);
            storedJoinJob = { id: args.data.id, job: args.data.job };
            return { count: 1 };
          }),
          findUnique: vi.fn(async () => storedJoinJob),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const runner = new ResearchRunnerService(prismaMock as never, {
        submitCapability: vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({
          attemptIds: ['a1', 'a2'],
          physicalPhases: [
            { attemptId: 'a1', phase: 'COUNT_TOKENS', state: 'SENT' as const },
            { attemptId: 'a2', phase: 'GENERATE', state: 'UNKNOWN' as const },
          ],
          inputTokens: 200,
          outputTokens: 4_500,
          dispatchCertainty: 'SENT',
          providerFailure: { provider: 'gemini', phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 },
        })),
      } as never, undefined, new ResearchGraphService());

      const out = await runner.runClaimed(makeLease(taskId), new AbortController().signal, { allowResearchTextBackup: false });
      expect(out).toBe('COMPLETED');
      const terminalUpdate = taskUpdates.at(-1);
      expect(terminalUpdate?.status).toBe('PARTIAL');
      expect(terminalUpdate?.reason).toBe('PROVIDER_TEMPORARILY_UNAVAILABLE');
      expect((terminalUpdate?.result as ResearchResultV1)?.sources).toHaveLength(1);
    });

    it('test_observe_and_decide_cursors_persist_verifying_phase', async () => {
      const taskId = randomUUID();
      const persistedPhases: string[] = [];
      let journalState = researchExecutionJournalV1Schema.parse({
        version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
        cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
      });
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'PLANNING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'NONE',
            conversationId: null, parentRequestId: null, writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: null, usageJournal: journalState,
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            if (args.data.usageJournal) journalState = researchExecutionJournalV1Schema.parse(args.data.usageJournal);
            if (typeof args.data.phase === 'string') persistedPhases.push(args.data.phase);
            return { count: 1 };
          }),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const capabilityMock = {
        submitCapability: vi.fn(async (_c: string, req: { inputSchema: string }) => {
          if (req.inputSchema === 'research.plan.v2') {
            return {
              status: 'SETTLED',
              result: {
                plan: {
                  version: 2, researchMode: 'TECH_DECISION',
                  subQuestions: [{ questionId: 'q1', question: 'Check PG 16', desiredEvidenceKind: 'MANUAL' }],
                  queries: ['pg 16'], publisherFamilies: ['postgresql-docs'],
                  initialActions: [{ kind: 'SEARCH_INDEX', query: 'pg 16', publisherFamilies: ['postgresql-docs'], questionIds: ['q1'] }],
                  clarificationNeeded: false,
                },
                providerCalls: 2,
              },
              usage: { inputTokens: 100, outputTokens: 80 },
            };
          }
          if (req.inputSchema === 'research.next-action.v1') {
            return { status: 'SETTLED', result: { decision: { kind: 'FINISH', reason: 'DONE' }, providerCalls: 2 }, usage: { inputTokens: 80, outputTokens: 40 } };
          }
          return { status: 'SETTLED', result: { result: makeSynthResult([makeEvidence()]), providerCalls: 2 }, usage: { inputTokens: 200, outputTokens: 150 } };
        }),
      };

      const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never, undefined, new ResearchGraphService());
      const out = await runner.runClaimed(makeLease(taskId), new AbortController().signal, {
        searchIndex: async () => [{
          evidenceId: 'ev-pg16-1', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs',
          normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html', title: 'PG 16', rightsRef: 'POSTGRESQL_DOC_LICENSE', score: 90,
        }],
        collectExternal: async () => ({ evidence: [makeEvidence()], failedUrls: [], sourceGets: 1 }),
        collectCatalog: async () => [],
      });
      expect(out).toBe('COMPLETED');
      expect(persistedPhases).toContain('VERIFYING');
      expect(persistedPhases.indexOf('VERIFYING')).toBeGreaterThan(persistedPhases.indexOf('COLLECTING'));
      expect(persistedPhases.indexOf('SYNTHESIZING')).toBeGreaterThan(persistedPhases.indexOf('VERIFYING'));
    });

    it('commits PARTIAL (SYNTHESIS_FALLBACK) with zero raw enum strings in result.limitations when SYNTH returns FAILED (UNAVAILABLE) with evidence', async () => {
      const taskId = randomUUID();
      const ev = makeEvidence();
      const taskUpdates: Array<Record<string, unknown>> = [];
      let storedJoinJob: unknown = null;
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, status: 'SYNTHESIZING', workflowEpoch: 1, leaseToken: 1,
            leaseUntil: new Date(Date.now() + 120_000), revision: 3, handoffStatus: 'PENDING',
            conversationId: randomUUID(), parentRequestId: randomUUID(), writerGeneration: 1,
            profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
            plan: null, evidence: [ev],
            usageJournal: {
              version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
              cursor: 'SYNTHESIZE', logicalStepOrdinal: 3, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
              plan: {
                version: 2, researchMode: 'TECH_DECISION',
                subQuestions: [{ questionId: 'q1', question: 'Check PG 16', desiredEvidenceKind: 'MANUAL' }],
                queries: ['pg 16'], publisherFamilies: ['postgresql-docs'], initialActions: [], clarificationNeeded: false,
              },
              evidenceRefs: [ev],
              budget: {
                remainingPhysicalCalls: 2, remainingModelTurns: 1, remainingIndexGets: 3,
                remainingSourceGets: 7, remainingCatalogCalls: 2, remainingInputTokens: 20_000, remainingOutputTokens: 4_800,
              },
            },
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            return { count: 1 };
          }),
        },
        aiAgentJobOutbox: {
          createMany: vi.fn(async (args: { data: { id: string; job: unknown } }) => {
            storedJoinJob = { id: args.data.id, job: args.data.job };
            return { count: 1 };
          }),
          findUnique: vi.fn(async () => storedJoinJob),
        },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };
      const runner = new ResearchRunnerService(prismaMock as never, {
        submitCapability: vi.fn(async () => ({ status: 'FAILED', reason: 'UNAVAILABLE' })),
        getUsageProjection: vi.fn(async () => ({ dispatchCertainty: 'NOT_SENT' })),
      } as never, undefined, new ResearchGraphService());

      const out = await runner.runClaimed(makeLease(taskId), new AbortController().signal, { allowResearchTextBackup: false });
      expect(out).toBe('COMPLETED');
      const terminalUpdate = taskUpdates.at(-1);
      expect(terminalUpdate?.status).toBe('PARTIAL');
      expect(terminalUpdate?.reason).toBe('PROVIDER_TEMPORARILY_UNAVAILABLE');
      const result = terminalUpdate?.result as ResearchResultV1;
      expect(result.sources).toHaveLength(1);
      expect(result.limitations.join(' ')).not.toMatch(/PROVIDER_UNAVAILABLE|SYNTHESIS_FALLBACK|PROVIDER_TEMPORARILY_UNAVAILABLE|UNAVAILABLE/u);
    });

    it('supports Gemini 4 Hydrogen thinkingConfig (LOW across COMPANION/PLAN/DECIDE/SYNTH) while keeping MINIMAL on gemini-3.5-flash-lite and structured output', async () => {
      const { AiProviderRegistry } = await import('../../src/infrastructure/llm/provider-registry.js');
      const registry = new AiProviderRegistry();
      const g4Profile: any = {
        capability: 'research-text', enabled: true, configured: true, provider: 'gemini',
        model: 'gemini-4-hydrogen', projectId: 'proj-a', apiKey: 'fake-key',
        maxPromptBytes: 100_000, maxInputTokens: 32_000, maxOutputTokens: 4_000,
        timeoutMs: 30_000, freeTier: true, thinkingLevel: 'LOW',
        profileVersion: 'p-v1', termsVersion: 't-v1',
        pricing: { version: 'free', freeTierOnly: true, inputMicrosPerMillion: '0', outputMicrosPerMillion: '0' },
        limits: { rpm: 5, tpm: 250_000, rpd: 20 },
      };
      const flashLiteProfile: any = {
        ...g4Profile, model: 'gemini-3.5-flash-lite', thinkingLevel: 'MINIMAL',
      };

      // Gemini 4 Hydrogen rejects MINIMAL (HTTP 400 MODEL_THINKING_UNSUPPORTED) and requires LOW; Flash Lite uses MINIMAL
      const companionReq: any = {
        requestId: randomUUID(), purpose: 'companion-text', inputSchema: 'companion.generation.v1',
        dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'p-v1', termsVersion: 't-v1' },
        input: { approvedProfile: { id: 'companion.default', version: 'v1' }, query: 'Hello', messages: [], passages: [], retrievalReason: 'NO_MATCH' },
        options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const prepCompanion = registry.prepare(companionReq, { ...g4Profile, capability: 'companion-text' });
      const companionBody = JSON.parse(prepCompanion.generationBody);
      expect(companionBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
      const prepCompanionFlashLite = registry.prepare(companionReq, { ...flashLiteProfile, capability: 'companion-text' });
      expect(JSON.parse(prepCompanionFlashLite.generationBody).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });

      // RESEARCH_PLAN_V2 uses LOW
      const planReq: any = {
        requestId: randomUUID(), purpose: 'research-text', inputSchema: 'research.plan.v2',
        dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'p-v1', termsVersion: 't-v1' },
        input: { goal: 'Build a dental booking app', language: 'vi', researchMode: 'APP_BLUEPRINT', allowedPublishers: ['postgresql-docs'] },
        options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      };
      const prepPlan = registry.prepare(planReq, g4Profile);
      const planBody = JSON.parse(prepPlan.generationBody);
      expect(planBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
      expect(planBody.generationConfig.responseFormat.text.mimeType).toBe('APPLICATION_JSON');

      // RESEARCH_DECIDE uses LOW on gemini-4-hydrogen (since MINIMAL triggers HTTP 400) and MINIMAL on gemini-3.5-flash-lite
      const decideReq: any = {
        ...planReq, requestId: randomUUID(), inputSchema: 'research.next-action.v1',
        input: {
          goal: 'Build a dental booking app', language: 'vi', researchMode: 'APP_BLUEPRINT',
          observation: { evidenceIds: [], supportedQuestionIds: [], missingQuestionIds: ['q1'], conflicts: [],
            catalogStatus: 'MISS', availableCandidateIds: [], remainingCalls: 4, remainingIndexGets: 3, remainingSourceGets: 5 },
          allowedPublishers: ['postgresql-docs'],
        },
        options: { maxOutputTokens: 300 },
      };
      const prepDecide = registry.prepare(decideReq, g4Profile);
      const decideBody = JSON.parse(prepDecide.generationBody);
      expect(decideBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
      expect(decideBody.generationConfig.responseFormat.text.mimeType).toBe('APPLICATION_JSON');
      const prepDecideFlashLite = registry.prepare(decideReq, flashLiteProfile);
      expect(JSON.parse(prepDecideFlashLite.generationBody).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });

      // RESEARCH_SYNTH uses LOW
      const synthReq: any = {
        ...planReq, requestId: randomUUID(), inputSchema: 'research.synthesize.v1',
        input: {
          goal: 'Build a dental booking app', language: 'vi', researchMode: 'APP_BLUEPRINT',
          asOf: '2026-11-23T05:45:00.000Z',
          subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
          evidencePacket: [],
        },
        options: { maxOutputTokens: 3_000 },
      };
      const prepSynth = registry.prepare(synthReq, g4Profile);
      const synthBody = JSON.parse(prepSynth.generationBody);
      expect(synthBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
    });

    it('normalizes A1_PLAN READ_CATALOG long fallbackQuestion, A2_BLUEPRINT_SYNTH empty optional strings, and D_BOUNDED_DECIDE bounds', async () => {
      const {
        normalizeResearchPlanV2ProviderOutput,
        normalizeResearchDecisionProviderOutput,
        normalizeResearchSynthesisProviderOutput,
      } = await import('../../src/infrastructure/llm/provider-registry.js');
      const { researchPlanV2Schema, researchDecisionV1Schema, researchResultV1Schema } = await import('@lms/types');

      // A1_PLAN: READ_CATALOG fallback from 250-char question must be clamped to <= 160
      const longQuestion = 'How should we design PostgreSQL multi-tenant schema isolation and connection pooling for a high-throughput dental clinic booking SaaS application with strict HIPAA compliance?';
      expect(longQuestion.length).toBeGreaterThan(160);
      const normalizedPlan = normalizeResearchPlanV2ProviderOutput({
        version: 2,
        researchMode: 'APP_BLUEPRINT',
        subQuestions: [{ questionId: 'q1', question: longQuestion, desiredEvidenceKind: 'CATALOG_PUBLIC' }],
        queries: ['postgresql multi tenant schema'],
        publisherFamilies: ['postgresql-docs'],
        initialActions: [{ kind: 'READ_CATALOG', query: '', questionIds: ['q1'] }],
        clarificationNeeded: false,
        clarificationPrompt: '',
        insufficientReason: '',
      });
      const parsedPlan = researchPlanV2Schema.safeParse(normalizedPlan);
      expect(parsedPlan.success).toBe(true);
      if (parsedPlan.success && parsedPlan.data.initialActions[0]?.kind === 'READ_CATALOG') {
        expect(parsedPlan.data.initialActions[0].query.length).toBeLessThanOrEqual(160);
      }

      // A2_BLUEPRINT_SYNTH: empty optional strings ("") stripped to undefined
      const catEv = {
        evidenceId: 'ev-cat-1', sourceKind: 'NEXEDU_PUBLIC', publisherKey: 'nexedu-catalog',
        entityId: 'roadmap.backend-ts', title: 'Backend TS', locator: '/roadmaps/roadmap.backend-ts',
        retrievedAt: '2026-11-23T05:45:00.000Z', contentHash: 'a'.repeat(64), rightsRef: 'NEXEDU_PUBLIC_CATALOG',
      };
      const normalizedSynth = normalizeResearchSynthesisProviderOutput({
        version: 1,
        status: 'COMPLETE',
        summary: 'Use PostgreSQL 16.',
        blueprint: {
          researchMode: 'APP_BLUEPRINT',
          projectFrame: { appGoal: 'Dental app', functionalRequirements: ['Booking'], nonFunctionalPriorities: ['Reliability'], assumptionsAndConstraints: ['Solo'] },
          architectureOverview: { patternName: 'Modular Monolith', patternRationale: 'Simple', componentFlow: ['Web -> API -> DB'] },
          stackRecommendations: [{
            layer: 'DATABASE', recommendedChoice: 'PostgreSQL 16',
            recommendedVersionOrTier: '', alternativeChoice: '',
            fitRationale: 'Strong relational guarantees', tradeoffs: 'Managed hosting cost', evidenceIds: ['ev-cat-1'],
          }],
          skillLinks: [{
            skillName: 'SQL Modeling', priority: 'CORE', whyNeeded: 'Core DB design',
            catalogStatus: 'EXTERNAL_ONLY', roadmapOrItemId: '', roadmapOrItemTitle: '', evidenceId: '',
          }],
        },
        findings: [{
          findingId: 'f1', questionId: 'q1', candidateId: '', claim: 'PG 16 fits.', status: 'SUPPORTED',
          evidenceIds: ['ev-cat-1'], scopeOrVersion: 'PG 16',
        }],
        sources: [{
          evidenceId: 'ev-cat-1', publisherKey: 'nexedu-catalog', title: 'Backend TS',
          url: '/roadmaps/roadmap.backend-ts', entityId: '', retrievedAt: '2026-11-23T05:45:00.000Z',
          publishedAtOrVersion: '', rightsRef: 'NEXEDU_PUBLIC_CATALOG',
        }],
        conflicts: [],
        limitations: [],
        nextCheck: '',
        asOf: '2026-11-23T05:45:00.000Z',
      }, [catEv]);
      expect(researchResultV1Schema.safeParse(normalizedSynth).success).toBe(true);

      // D_BOUNDED_DECIDE: empty FINISH reason gets default, overlong reason clamped to 160, READ_ACTION empty rationale stripped & query clamped
      const finishEmpty = normalizeResearchDecisionProviderOutput({ kind: 'FINISH', reason: '' });
      expect(researchDecisionV1Schema.safeParse(finishEmpty).success).toBe(true);
      const finishLong = normalizeResearchDecisionProviderOutput({ kind: 'FINISH', reason: 'x'.repeat(220) });
      expect(researchDecisionV1Schema.safeParse(finishLong).success).toBe(true);
      const readAction = normalizeResearchDecisionProviderOutput({
        kind: 'READ_ACTION',
        action: { kind: 'READ_CATALOG', query: 'q'.repeat(200), questionIds: ['q1'] },
        rationale: '',
      });
      expect(researchDecisionV1Schema.safeParse(readAction).success).toBe(true);
    });

    it('does not issue a second Gemini model request after a definitive upstream failure', async () => {
      const taskId = randomUUID();
      const taskUpdates: Array<Record<string, unknown>> = [];
      let currentRow: Record<string, unknown> = {
        id: taskId, ownerId: 'user-1', requestId: randomUUID(), status: 'PLANNING', phase: 'PLANNING',
        workflowEpoch: 1, leaseToken: 1,
        acceptedAt: new Date(), leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'PENDING',
        conversationId: null, parentRequestId: null, writerGeneration: 1,
        profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
        plan: null, evidence: [],
        usageJournal: {
          version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
          evidenceRefs: [],
          budget: {
            remainingPhysicalCalls: 8, remainingModelTurns: 5, remainingIndexGets: 4,
            remainingSourceGets: 8, remainingCatalogCalls: 2, remainingInputTokens: 40_000, remainingOutputTokens: 8_000,
          },
        },
      };
      const prismaMock = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => currentRow),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            currentRow = { ...currentRow, ...args.data };
            return { count: 1 };
          }),
        },
        aiAgentJobOutbox: { createMany: vi.fn(async () => ({ count: 1 })), findUnique: vi.fn(async () => null) },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      };

      const submittedRequests: Array<{ requestId: string; inputSchema: string; preferredModel?: string }> = [];
      const submitCapability = vi.fn(async (_caller: string, req: { requestId: string; inputSchema: string; options: { preferredModel?: string } }) => {
        submittedRequests.push({ requestId: req.requestId, inputSchema: req.inputSchema, preferredModel: req.options.preferredModel });
        if (req.inputSchema === 'research.plan.v2') {
          return { status: 'FAILED', reason: 'UNAVAILABLE' };
        }
        if (req.inputSchema === 'research.next-action.v1') {
          return {
            status: 'SETTLED', usage: { inputTokens: 60, outputTokens: 30 },
            result: { decision: { kind: 'FINISH', reason: 'Done' }, providerCalls: 1 },
          };
        }
        return {
          status: 'SETTLED',
          usage: { inputTokens: 120, outputTokens: 100 },
          result: {
            result: {
              version: 1, status: 'INSUFFICIENT_EVIDENCE', summary: 'No external docs fetched in unit fixture.',
              findings: [], sources: [], conflicts: [], limitations: ['Unit fixture'], asOf: '2026-11-23T05:45:00.000Z',
            },
            providerCalls: 1,
          },
        };
      });
      const getUsageProjection = vi.fn(async ( _caller: string, requestId: string) => ({
        dispatchCertainty: 'SENT',
        providerFailure: requestId === submittedRequests[0]?.requestId
          ? { provider: 'gemini', category: 'TRANSIENT_SERVER_ERROR', errorOrigin: 'PROVIDER', providerStatus: 503 }
          : undefined,
      }));

      const runner = new ResearchRunnerService(prismaMock as never, { submitCapability, getUsageProjection } as never, undefined, new ResearchGraphService());
      const out = await runner.runClaimed(makeLease(taskId), new AbortController().signal, {
        allowResearchTextBackup: false,
        searchIndex: vi.fn(async () => []),
        collectExternal: vi.fn(async () => ({ evidence: [], failedUrls: [], sourceGets: 0 })),
        collectCatalog: vi.fn(async () => []),
      });
      expect(out).toBe('COMPLETED');
      expect(submittedRequests.every(({ preferredModel }) => preferredModel === undefined)).toBe(true);
      expect(submittedRequests.filter(({ inputSchema }) => inputSchema === 'research.plan.v2')).toHaveLength(1);

      // Must NOT failover when SENT/UNKNOWN without definitive failure
      submittedRequests.length = 0;
      const unknownTaskId = randomUUID();
      const unknownUpdates: Array<Record<string, unknown>> = [];
      let unknownRow = { id: unknownTaskId, ownerId: 'user-1', requestId: randomUUID(), status: 'PLANNING', phase: 'PLANNING',
        workflowEpoch: 1, leaseToken: 1, acceptedAt: new Date(), leaseUntil: new Date(Date.now() + 120_000), revision: 2,
        handoffStatus: 'PENDING', conversationId: null, parentRequestId: null, writerGeneration: 1,
        profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000), plan: null, evidence: [],
        usageJournal: {
          version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1, evidenceRefs: [],
          budget: { remainingPhysicalCalls: 8, remainingModelTurns: 5, remainingIndexGets: 4, remainingSourceGets: 8, remainingCatalogCalls: 2, remainingInputTokens: 40_000, remainingOutputTokens: 8_000 },
        },
      };
      const unknownPrisma = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => unknownRow),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => { unknownUpdates.push(args.data); unknownRow = { ...unknownRow, ...args.data }; return { count: 1 }; }),
        },
        aiAgentJobOutbox: { createMany: vi.fn(async () => ({ count: 1 })), findUnique: vi.fn(async () => null) },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(unknownPrisma)),
      };
      const unknownRunner = new ResearchRunnerService(unknownPrisma as never, {
        submitCapability: vi.fn(async (_c: string, req: { requestId: string }) => {
          submittedRequests.push({ requestId: req.requestId });
          return { status: 'UNKNOWN', reason: 'PROVIDER_TIMEOUT' };
        }),
        getUsageProjection: vi.fn(async () => ({ dispatchCertainty: 'UNKNOWN' })),
      } as never, undefined, new ResearchGraphService());
      const unknownOut = await unknownRunner.runClaimed(makeLease(unknownTaskId), new AbortController().signal, { allowResearchTextBackup: false });
      expect(unknownOut).toBe('UNCERTAIN');
      expect(submittedRequests).toHaveLength(1);
      expect(unknownRow.status).toBe('PLANNING');

      // A definitive Gemini failure does not spend another generation on a model switch.
      submittedRequests.length = 0;
      const bothFailTaskId = randomUUID();
      const bothFailUpdates: Array<Record<string, unknown>> = [];
      let bothFailRow: Record<string, unknown> = {
        id: bothFailTaskId, ownerId: 'user-1', requestId: randomUUID(), status: 'PLANNING', phase: 'PLANNING',
        workflowEpoch: 1, leaseToken: 1,
        acceptedAt: new Date(), leaseUntil: new Date(Date.now() + 120_000), revision: 2, handoffStatus: 'PENDING',
        conversationId: null, parentRequestId: null, writerGeneration: 1,
        profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(Date.now() + 180_000),
        plan: null, evidence: [],
        usageJournal: {
          version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1, evidenceRefs: [],
          budget: { remainingPhysicalCalls: 8, remainingModelTurns: 5, remainingIndexGets: 4, remainingSourceGets: 8, remainingCatalogCalls: 2, remainingInputTokens: 40_000, remainingOutputTokens: 8_000 },
        },
      };
      const bothFailPrisma = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => bothFailRow),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => { bothFailUpdates.push(args.data); bothFailRow = { ...bothFailRow, ...args.data }; return { count: 1 }; }),
        },
        aiAgentJobOutbox: { createMany: vi.fn(async () => ({ count: 1 })), findUnique: vi.fn(async () => null) },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(bothFailPrisma)),
      };
      const bothFailRunner = new ResearchRunnerService(bothFailPrisma as never, {
        submitCapability: vi.fn(async (_c: string, req: { requestId: string; options: { preferredModel?: string } }) => {
          submittedRequests.push({ requestId: req.requestId, preferredModel: req.options.preferredModel });
          return { status: 'FAILED', reason: 'UNAVAILABLE' };
        }),
        getUsageProjection: vi.fn(async () => ({
          dispatchCertainty: 'SENT',
          inputTokens: 120,
          outputTokens: 45,
          physicalPhases: ['COUNT_TOKENS', 'GENERATE'],
          providerFailure: { provider: 'gemini', category: 'TRANSIENT_SERVER_ERROR', errorOrigin: 'PROVIDER', providerStatus: 503 },
        })),
      } as never, undefined, new ResearchGraphService());
      const bothFailOut = await bothFailRunner.runClaimed(makeLease(bothFailTaskId), new AbortController().signal, { allowResearchTextBackup: false });
      expect(bothFailOut).toBe('COMPLETED');
      expect(submittedRequests).toHaveLength(1);
      expect(bothFailUpdates.at(-1)?.status).toBe('FAILED');
      const finalJournal = (bothFailRow.usageJournal as { budget?: { remainingPhysicalCalls: number; remainingInputTokens: number; remainingOutputTokens: number } });
      // The original Gemini request still accounts for its physical calls and usage.
      expect(finalJournal.budget?.remainingPhysicalCalls).toBe(6);
      expect(finalJournal.budget?.remainingInputTokens).toBe(40_000 - 120);
      expect(finalJournal.budget?.remainingOutputTokens).toBe(8_000 - 45);

      // Must NOT failover when dispatchCertainty === 'UNKNOWN' even with TRANSPORT_FAILURE / errorOrigin: 'PROVIDER'
      submittedRequests.length = 0;
      const transportUnknownTaskId = randomUUID();
      let transportUnknownRow = { ...unknownRow, id: transportUnknownTaskId, requestId: randomUUID(), status: 'PLANNING', phase: 'PLANNING',
        usageJournal: {
          version: 1, engine: 'LANGGRAPH_V1', boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN', logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 1, evidenceRefs: [],
          budget: { remainingPhysicalCalls: 8, remainingModelTurns: 5, remainingIndexGets: 4, remainingSourceGets: 8, remainingCatalogCalls: 2, remainingInputTokens: 40_000, remainingOutputTokens: 8_000 },
        },
      };
      const transportUnknownPrisma = {
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => transportUnknownRow),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => { transportUnknownRow = { ...transportUnknownRow, ...args.data }; return { count: 1 }; }),
        },
        aiAgentJobOutbox: { createMany: vi.fn(async () => ({ count: 1 })), findUnique: vi.fn(async () => null) },
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(transportUnknownPrisma)),
      };
      const transportUnknownRunner = new ResearchRunnerService(transportUnknownPrisma as never, {
        submitCapability: vi.fn(async (_c: string, req: { requestId: string; options: { preferredModel?: string } }) => {
          submittedRequests.push({ requestId: req.requestId, preferredModel: req.options.preferredModel });
          return { status: 'UNKNOWN', reason: 'PROVIDER_TIMEOUT' };
        }),
        getUsageProjection: vi.fn(async () => ({
          dispatchCertainty: 'UNKNOWN',
          providerFailure: { provider: 'gemini', category: 'TRANSPORT_FAILURE', errorOrigin: 'PROVIDER' },
        })),
      } as never, undefined, new ResearchGraphService());
      const transportUnknownOut = await transportUnknownRunner.runClaimed(makeLease(transportUnknownTaskId), new AbortController().signal, { allowResearchTextBackup: false });
      expect(transportUnknownOut).toBe('UNCERTAIN');
      expect(submittedRequests).toHaveLength(1);
    });
  });
});
