import 'reflect-metadata';
import { performance } from 'node:perf_hooks';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  RESEARCH_GRAPH_BOUNDS,
  researchResultV1Schema,
  type ResearchEvidenceV1,
  type ResearchResultV1,
} from '@lms/types';
import {
  ResearchGraphService,
  researchDecisionV1Schema,
  researchGraphInputSchema,
  researchObservationV1Schema,
  researchPlanV2Schema,
  type ResearchGraphExecutionContext,
  type ResearchToolActionV1,
} from '../../src/learning-research/research-graph.js';

function makeEvidence(overrides: Partial<ResearchEvidenceV1> = {}): ResearchEvidenceV1 {
  return {
    evidenceId: 'ev-pg18-json',
    sourceKind: 'EXTERNAL',
    publisherKey: 'postgresql-docs',
    normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
    title: 'PostgreSQL 18 JSON Functions',
    locator: 'section:9.16.3',
    retrievedAt: '2026-11-22T00:00:00Z',
    publishedAtOrVersion: '18',
    contentHash: 'a'.repeat(64),
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    excerpt: 'JSON_TABLE converts JSON data into a relational table in PostgreSQL 18.',
    stale: false,
    ...overrides,
  };
}

function makeBaseInput(overrides: Record<string, unknown> = {}) {
  return {
    taskId: '11111111-1111-4111-8111-111111111111',
    engineVersion: 'LANGGRAPH_V1' as const,
    workflowEpoch: 1,
    inferenceWorkflowEpoch: 1,
    cursor: 'PLAN' as const,
    logicalStepOrdinal: 0,
    adaptationUsed: false,
    goal: 'Compare PostgreSQL 16 and PostgreSQL 18 JSON_TABLE for analytics',
    language: 'en' as const,
    researchMode: 'TECH_DECISION' as const,
    budgetProjection: {
      remainingPhysicalCalls: RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls,
      remainingModelTurns: RESEARCH_GRAPH_BOUNDS.maxModelTurnsPerEpoch,
      remainingIndexGets: RESEARCH_GRAPH_BOUNDS.maxIndexGets,
      remainingSourceGets: RESEARCH_GRAPH_BOUNDS.maxSourceGets,
      remainingCatalogCalls: RESEARCH_GRAPH_BOUNDS.maxCatalogCalls,
      remainingInputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens,
      remainingOutputTokens: RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
    },
    ...overrides,
  };
}

function makePgInitialPlan() {
  return researchPlanV2Schema.parse({
    version: 2,
    researchMode: 'TECH_DECISION',
    subQuestions: [
      { questionId: 'q1', question: 'Does PostgreSQL 16 support JSON_TABLE?', desiredEvidenceKind: 'MANUAL' },
      { questionId: 'q2', question: 'Does PostgreSQL 18 support JSON_TABLE?', desiredEvidenceKind: 'MANUAL' },
    ],
    queries: ['PostgreSQL 16 JSON_TABLE', 'PostgreSQL 18 JSON_TABLE'],
    publisherFamilies: ['postgresql-docs'],
    initialActions: [
      {
        kind: 'SEARCH_INDEX',
        query: 'PostgreSQL 16 18 JSON_TABLE',
        publisherFamilies: ['postgresql-docs'],
        questionIds: ['q1', 'q2'],
      },
    ],
    clarificationNeeded: false,
  });
}

const decidePostgresComparison: ResearchGraphExecutionContext['decideStep'] = async (observation) => {
  if (observation.missingQuestionIds.length === 0) return { kind: 'FINISH', reason: 'BOTH_VERSIONS_COVERED' };
  if (observation.availableCandidateIds.includes('cand-pg16')) {
    return { kind: 'READ_ACTION', action: { kind: 'READ_SOURCE', candidateIds: ['cand-pg16'], questionIds: ['q1'] } };
  }
  return { kind: 'INSUFFICIENT', reason: 'No approved candidate for the requested version.' };
};

function makeSynthResult(evidence: readonly ResearchEvidenceV1[], summary: string): ResearchResultV1 {
  return researchResultV1Schema.parse({
    version: 1,
    status: 'COMPLETE',
    summary,
    findings: evidence.map((ev, idx) => ({
      findingId: `f${idx + 1}`,
      questionId: idx === 0 ? 'q1' : 'q2',
      candidateId: ev.publishedAtOrVersion ?? 'pg',
      claim: `${ev.title}: verified support from ${ev.normalizedUrl ?? ev.locator}.`,
      status: 'SUPPORTED' as const,
      evidenceIds: [ev.evidenceId],
      scopeOrVersion: `PostgreSQL ${ev.publishedAtOrVersion ?? '16/18'}`,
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

describe('ResearchGraphService (WP0 T0.1 & T0.2)', () => {
  it('rechecks evidence rights before exporting a reclaimed SYNTH checkpoint', async () => {
    const evidence = makeEvidence({ rightsExpiry: '2000-01-01T00:00:00Z' });
    const synthStep = vi.fn(async () => ({ ok: true, result: makeSynthResult([evidence], 'Verified result') }));
    const output = await new ResearchGraphService().run(makeBaseInput({
      cursor: 'SYNTHESIZE', researchPlan: makePgInitialPlan(), evidenceRefs: [evidence],
    }), {
      signal: new AbortController().signal,
      planStep: async () => ({ ok: false }),
      executeToolAction: async () => { throw new Error('Unexpected read'); },
      decideStep: async () => { throw new Error('Unexpected decision'); },
      synthStep,
    });
    expect(synthStep).not.toHaveBeenCalled();
    expect(output.resultCandidate).toMatchObject({ status: 'INSUFFICIENT_EVIDENCE', sources: [] });
    expect(output.evidenceRefs).toEqual([]);
  });

  it('ends with a deterministic partial when a fresh SYNTH cannot reserve its output', async () => {
    const base = makeBaseInput();
    const synthStep = vi.fn(async () => ({ ok: true, result: makeSynthResult([makeEvidence()], 'Verified result') }));
    const output = await new ResearchGraphService().run({
      ...base, cursor: 'SYNTHESIZE', researchPlan: makePgInitialPlan(), evidenceRefs: [makeEvidence()],
      budgetProjection: { ...base.budgetProjection, remainingOutputTokens: RESEARCH_GRAPH_BOUNDS.synthOutputTokens - 1 },
    }, {
      signal: new AbortController().signal,
      planStep: vi.fn(),
      executeToolAction: vi.fn(),
      decideStep: vi.fn(),
      synthStep,
    });
    expect(synthStep).not.toHaveBeenCalled();
    expect(output.terminalStatus).toBe('PARTIAL');
    expect(output.stopReason).toBe('BUDGET_EXHAUSTED');
  });

  it.each([
    ['OBSERVE', 'output'],
    ['DECIDE', 'output'],
    ['OBSERVE', 'deadline'],
    ['DECIDE', 'deadline'],
  ])('protects SYNTH at %s when %s headroom is insufficient', async (cursor, dimension) => {
    const graph = new ResearchGraphService();
    const evidence = [makeEvidence()];
    const observation = researchObservationV1Schema.parse({
      evidenceIds: ['ev-pg18-json'], supportedQuestionIds: ['q2'], missingQuestionIds: ['q1'],
      conflicts: [], catalogStatus: 'NOT_REQUESTED', availableCandidateIds: [], remainingCalls: 4,
      remainingIndexGets: 1, remainingSourceGets: 1,
    });
    const decideStep = vi.fn(async () => ({ kind: 'FINISH' as const }));
    let cursorAtDispatch: string | undefined;
    const synthStep = vi.fn(async () => ({ ok: true, result: makeSynthResult(evidence, 'Verified result'), callsUsed: 2 }));
    const base = makeBaseInput();
    await graph.run({ ...base, cursor, observation, researchPlan: makePgInitialPlan(), evidenceRefs: evidence,
      budgetProjection: { ...base.budgetProjection, remainingPhysicalCalls: 4, remainingModelTurns: 2,
        remainingOutputTokens: dimension === 'output' ? RESEARCH_GRAPH_BOUNDS.synthOutputTokens + RESEARCH_GRAPH_BOUNDS.decideOutputTokens - 1 : base.budgetProjection.remainingOutputTokens },
    }, { signal: new AbortController().signal, physicalCallsPerTurn: 2,
      ...(dimension === 'deadline' ? { deadlineAt: Date.now() + 70_000 } : {}),
      planStep: vi.fn(), executeToolAction: vi.fn(), decideStep,
      onCheckpoint: async (snapshot) => { cursorAtDispatch = snapshot.cursor; },
      synthStep: async () => {
        expect(cursorAtDispatch).toBe('SYNTHESIZE');
        return synthStep();
      },
    });
    expect(decideStep).not.toHaveBeenCalled();
    expect(synthStep).toHaveBeenCalledTimes(1);
  });

  it('T0.1: boots minimal NestJS module with pinned LangGraph, single Zod, checkpointer=false, and zero tracing', async () => {
    @Module({
      providers: [ResearchGraphService],
    })
    class MinimalResearchGraphModule {}

    const app = await NestFactory.createApplicationContext(MinimalResearchGraphModule, {
      logger: false,
      abortOnError: false,
    });
    try {
      const graphService = app.get(ResearchGraphService);
      expect(graphService).toBeInstanceOf(ResearchGraphService);
      expect(graphService.isCompiledWithoutCheckpointer()).toBe(true);
      expect(process.env.LANGCHAIN_TRACING_V2).not.toBe('true');
      expect(process.env.LANGSMITH_TRACING).not.toBe('true');
      expect(RESEARCH_GRAPH_BOUNDS.maxIndexGets).toBe(4);
      expect(RESEARCH_GRAPH_BOUNDS.maxSourceGets).toBe(8);
      expect(RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls).toBe(6);
      expect(RESEARCH_GRAPH_BOUNDS.recursionLimit).toBe(24);
      expect(() => z.object({ ok: z.literal(true) }).parse({ ok: true })).not.toThrow();
    } finally {
      await app.close();
    }
  });

  it('T0.2 Pair 1: complete 2 manual versions in initial observation -> decide chooses FINISH without follow-up read', async () => {
    const svc = new ResearchGraphService();
    const ev16 = makeEvidence({
      evidenceId: 'ev-pg16-json',
      normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
      title: 'PostgreSQL 16 JSON Functions',
      publishedAtOrVersion: '16',
      contentHash: '1'.repeat(64),
      excerpt: 'PostgreSQL 16 documents JSON path functions without JSON_TABLE.',
    });
    const ev18 = makeEvidence({
      evidenceId: 'ev-pg18-json',
      normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
      title: 'PostgreSQL 18 JSON Functions',
      publishedAtOrVersion: '18',
      contentHash: '2'.repeat(64),
      excerpt: 'PostgreSQL 18 adds SQL/JSON JSON_TABLE support.',
    });

    const toolCalls: ResearchToolActionV1[] = [];
    const decideSpy = vi.fn(decidePostgresComparison);

    const ctx: ResearchGraphExecutionContext = {
      signal: new AbortController().signal,
      planStep: async () => ({ ok: true, plan: makePgInitialPlan(), inputTokens: 200, outputTokens: 150 }),
      executeToolAction: async (action) => {
        toolCalls.push(action);
        return {
          status: 'FOUND',
          evidence: [ev16, ev18],
          candidates: [],
          indexGetsUsed: 1,
          sourceGetsUsed: 2,
          catalogCallsUsed: 0,
        };
      },
      decideStep: decideSpy,
      synthStep: async ({ evidence }) => ({
        ok: true,
        result: makeSynthResult(evidence, 'PG 18 supports JSON_TABLE while PG 16 does not.'),
        inputTokens: 800,
        outputTokens: 500,
      }),
    };

    const output = await svc.run(makeBaseInput(), ctx);
    expect(output.terminalStatus).toBe('COMPLETED');
    expect(output.adaptationUsed).toBe(false);
    expect(toolCalls).toHaveLength(1);
    expect(decideSpy).toHaveBeenCalledTimes(1);
    expect(output.lastDecision?.kind).toBe('FINISH');
    expect(output.nodeTrace.map((t) => t.node)).toEqual(['load', 'plan', 'act', 'observe', 'decide', 'synthesize', 'validate']);
    expect(output.resultCandidate?.sources).toHaveLength(2);
  });

  it('T0.2 Pair 2: different-version extract + /docs/16/ candidate -> exactly 1 READ_SOURCE follow-up', async () => {
    const svc = new ResearchGraphService();
    const ev17 = makeEvidence({
      evidenceId: 'ev-pg17-json',
      normalizedUrl: 'https://www.postgresql.org/docs/17/functions-json.html',
      title: 'PostgreSQL 17 JSON Functions',
      publishedAtOrVersion: '17',
      excerpt: 'See also PostgreSQL 16 and PostgreSQL 18 documentation for JSON_TABLE differences.',
      contentHash: '3'.repeat(64),
    });
    const ev16 = makeEvidence({
      evidenceId: 'ev-pg16-json',
      normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
      title: 'PostgreSQL 16 JSON Functions',
      publishedAtOrVersion: '16',
      contentHash: '4'.repeat(64),
    });

    const toolCalls: ResearchToolActionV1[] = [];
    const decideSpy = vi.fn(decidePostgresComparison);

    const ctx: ResearchGraphExecutionContext = {
      signal: new AbortController().signal,
      planStep: async () => ({ ok: true, plan: makePgInitialPlan(), inputTokens: 200, outputTokens: 150 }),
      executeToolAction: async (action) => {
        toolCalls.push(action);
        if (action.kind === 'SEARCH_INDEX') {
          return {
            status: 'FOUND',
            evidence: [ev17],
            candidates: [
              {
                candidateId: 'cand-pg16',
                publisherKey: 'postgresql-docs',
                normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
                title: 'PostgreSQL 16 JSON Functions',
                versionTag: '16',
              },
            ],
            indexGetsUsed: 1,
            sourceGetsUsed: 1,
            catalogCallsUsed: 0,
          };
        }
        return {
          status: 'FOUND',
          evidence: [ev16],
          candidates: [],
          indexGetsUsed: 0,
          sourceGetsUsed: 1,
          catalogCallsUsed: 0,
        };
      },
      decideStep: decideSpy,
      synthStep: async ({ evidence }) => ({
        ok: true,
        result: makeSynthResult(evidence, 'Added PG 16 manual via follow-up READ_SOURCE.'),
        inputTokens: 900,
        outputTokens: 600,
      }),
    };

    const output = await svc.run(makeBaseInput(), ctx);
    expect(output.terminalStatus).toBe('PARTIAL');
    expect(output.stopReason).toBe('VERSION_EVIDENCE_GAP');
    expect(output.adaptationUsed).toBe(true);
    expect(decideSpy).toHaveBeenCalledTimes(1);
    expect(decideSpy.mock.calls[0]?.[0]).toMatchObject({ missingQuestionIds: ['q1', 'q2'] });
    expect(toolCalls.map((c) => c.kind)).toEqual(['SEARCH_INDEX', 'READ_SOURCE']);
    expect(output.nodeTrace.map((t) => t.node)).toEqual([
      'load',
      'plan',
      'act',
      'observe',
      'decide',
      'act',
      'observe',
      'synthesize',
      'validate',
    ]);
    expect(output.evidenceRefs.some((e) => e.evidenceId === 'ev-pg16-json')).toBe(true);
  });

  it('T0.2 Pair 3: mirror upstream refs + missing version -> decide chooses SEARCH_INDEX and dedupes mirror by canonical identity', async () => {
    const svc = new ResearchGraphService();
    const ev18a = makeEvidence({
      evidenceId: 'ev-pg18-a',
      normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
      publishedAtOrVersion: '18',
      contentHash: '5'.repeat(64),
    });
    const ev18Mirror = makeEvidence({
      evidenceId: 'ev-pg18-mirror',
      normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
      publishedAtOrVersion: '18',
      contentHash: '5'.repeat(64),
    });
    const ev16 = makeEvidence({
      evidenceId: 'ev-pg16-found',
      normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
      publishedAtOrVersion: '16',
      contentHash: '6'.repeat(64),
    });

    const toolCalls: ResearchToolActionV1[] = [];
    const ctx: ResearchGraphExecutionContext = {
      signal: new AbortController().signal,
      planStep: async () => ({ ok: true, plan: makePgInitialPlan(), inputTokens: 200, outputTokens: 150 }),
      executeToolAction: async (action) => {
        toolCalls.push(action);
        if (toolCalls.length === 1) {
          return {
            status: 'FOUND',
            evidence: [ev18a, ev18Mirror],
            candidates: [],
            indexGetsUsed: 1,
            sourceGetsUsed: 2,
            catalogCallsUsed: 0,
          };
        }
        return {
          status: 'FOUND',
          evidence: [ev16],
          candidates: [],
          indexGetsUsed: 1,
          sourceGetsUsed: 1,
          catalogCallsUsed: 0,
        };
      },
      decideStep: async (obs) => {
        expect(obs.missingQuestionIds).toContain('q1');
        return {
          kind: 'READ_ACTION',
          action: {
            kind: 'SEARCH_INDEX',
            query: 'docs/16/functions-json',
            publisherFamilies: ['postgresql-docs'],
            questionIds: ['q1'],
          },
        };
      },
      synthStep: async ({ evidence }) => ({
        ok: true,
        result: makeSynthResult(evidence, 'Deduped mirror and fetched PG 16 via SEARCH_INDEX.'),
        inputTokens: 800,
        outputTokens: 500,
      }),
    };

    const output = await svc.run(makeBaseInput(), ctx);
    expect(output.terminalStatus).toBe('COMPLETED');
    expect(toolCalls.map((c) => c.kind)).toEqual(['SEARCH_INDEX', 'SEARCH_INDEX']);
    expect(output.evidenceRefs).toHaveLength(2);
    expect(output.evidenceRefs.map((e) => e.evidenceId)).toEqual(['ev-pg18-a', 'ev-pg16-found']);
  });

  it('T0.2 Pair 4: exhausted GET budget or ambiguous target after observation skips next I/O and stops with PARTIAL/CLARIFY', async () => {
    const svc = new ResearchGraphService();
    const ev18 = makeEvidence({ evidenceId: 'ev-pg18-only', publishedAtOrVersion: '18' });
    const decideSpy = vi.fn(async () => ({
      kind: 'CLARIFY' as const,
      question: 'Which deployment target and PostgreSQL minor constraints apply?',
    }));
    const toolCalls: ResearchToolActionV1[] = [];

    const ctx: ResearchGraphExecutionContext = {
      signal: new AbortController().signal,
      planStep: async () => ({ ok: true, plan: makePgInitialPlan(), inputTokens: 200, outputTokens: 150 }),
      executeToolAction: async (action) => {
        toolCalls.push(action);
        return {
          status: 'FOUND',
          evidence: [ev18],
          candidates: [],
          indexGetsUsed: 4,
          sourceGetsUsed: 8,
          catalogCallsUsed: 0,
        };
      },
      decideStep: decideSpy,
      synthStep: async () => {
        throw new Error('SYNTH_MUST_NOT_RUN_ON_CLARIFY');
      },
    };

    const output = await svc.run(makeBaseInput(), ctx);
    expect(toolCalls).toHaveLength(1);
    expect(output.terminalStatus).toBe('PARTIAL');
    expect(output.stopReason).toBe('CLARIFICATION_NEEDED');
    expect(output.resultCandidate?.nextCheck).toContain('deployment target');

    // Also verify: when budget is exhausted after act, decide is skipped and no extra I/O happens even if model wasn't asked
    const exhaustedInput = makeBaseInput({
      budgetProjection: {
        remainingPhysicalCalls: 2, // 1 used for plan -> 1 left for synth, 0 left for decide
        remainingModelTurns: 1,
        remainingIndexGets: 1,
        remainingSourceGets: 1,
        remainingCatalogCalls: 0,
        remainingInputTokens: 5_000,
        remainingOutputTokens: 5_000,
      },
    });
    const noDecideSpy = vi.fn();
    const outExhausted = await svc.run(exhaustedInput, {
      ...ctx,
      decideStep: noDecideSpy,
      synthStep: async ({ evidence }) => ({
        ok: true,
        result: { ...makeSynthResult(evidence, 'Synthesized from initial evidence only.'), status: 'PARTIAL' },
        inputTokens: 500,
        outputTokens: 300,
      }),
    });
    expect(noDecideSpy).not.toHaveBeenCalled();
    expect(outExhausted.terminalStatus).toBe('PARTIAL');
  });

  it('T0.2 Pair 5: PROJECT_TO_SKILL with Catalog miss + alias candidates -> decide triggers READ_CATALOG then preserves EXTERNAL_ONLY', async () => {
    const svc = new ResearchGraphService();
    const evPython = makeEvidence({
      evidenceId: 'ev-node-api',
      publisherKey: 'nodejs-docs',
      normalizedUrl: 'https://nodejs.org/api/http.html',
      title: 'Node.js HTTP API',
      publishedAtOrVersion: 'v22',
      rightsRef: 'NODEJS_MIT_DOC_LICENSE',
    });

    const toolCalls: ResearchToolActionV1[] = [];
    const ctx: ResearchGraphExecutionContext = {
      signal: new AbortController().signal,
      planStep: async () => ({
        ok: true,
        plan: researchPlanV2Schema.parse({
          version: 2,
          researchMode: 'PROJECT_TO_SKILL',
          subQuestions: [
            { questionId: 'q1', question: 'Backend architecture docs', desiredEvidenceKind: 'MANUAL' },
            { questionId: 'q2', question: 'NexEdu Catalog skill match for Python backend', desiredEvidenceKind: 'CATALOG_PUBLIC' },
          ],
          queries: ['python backend api', 'backend roadmap'],
          publisherFamilies: ['nodejs-docs'],
          initialActions: [
            { kind: 'READ_CATALOG', query: 'Python FastAPI backend', questionIds: ['q2'] },
            { kind: 'SEARCH_INDEX', query: 'HTTP API design', publisherFamilies: ['nodejs-docs'], questionIds: ['q1'] },
          ],
          clarificationNeeded: false,
        }),
        inputTokens: 250,
        outputTokens: 180,
      }),
      executeToolAction: async (action) => {
        toolCalls.push(action);
        if (action.kind === 'READ_CATALOG') {
          return {
            status: 'NO_MATCH',
            evidence: [],
            candidates: [],
            indexGetsUsed: 0,
            sourceGetsUsed: 0,
            catalogCallsUsed: 1,
          };
        }
        return {
          status: 'FOUND',
          evidence: [evPython],
          candidates: [],
          indexGetsUsed: 1,
          sourceGetsUsed: 1,
          catalogCallsUsed: 0,
        };
      },
      decideStep: async (obs) => {
        expect(obs.catalogStatus).toBe('MISS');
        return {
          kind: 'READ_ACTION',
          action: { kind: 'READ_CATALOG', query: 'Backend API SQL', questionIds: ['q2'] },
        };
      },
      synthStep: async ({ evidence }) => ({
        ok: true,
        result: {
          ...makeSynthResult(evidence, 'Catalog miss after alias lookup; marked skill EXTERNAL_ONLY.'),
          blueprint: {
            researchMode: 'PROJECT_TO_SKILL',
            projectFrame: {
              appGoal: 'Python backend project',
              functionalRequirements: ['REST API'],
              nonFunctionalPriorities: ['Security'],
              assumptionsAndConstraints: ['Python team'],
            },
            architectureOverview: {
              patternName: 'Modular Monolith',
              patternRationale: 'Simple deployment',
              componentFlow: ['Client -> API -> DB'],
            },
            stackRecommendations: [],
            skillLinks: [
              {
                skillName: 'Python Backend API',
                priority: 'CORE',
                whyNeeded: 'Core backend service implementation',
                catalogStatus: 'SUPPORTED', // Validator must downgrade to EXTERNAL_ONLY since no ev-cat-* exists!
                roadmapOrItemId: 'fake-id',
              },
            ],
          },
        },
        inputTokens: 700,
        outputTokens: 450,
      }),
    };

    const output = await svc.run(
      makeBaseInput({
        goal: 'Map Python backend project to NexEdu skills',
        researchMode: 'PROJECT_TO_SKILL',
      }),
      ctx,
    );
    expect(output.terminalStatus).toBe('COMPLETED');
    expect(toolCalls.map((c) => c.kind)).toEqual(['READ_CATALOG', 'SEARCH_INDEX', 'READ_CATALOG']);
    expect(output.resultCandidate?.blueprint?.skillLinks[0]?.catalogStatus).toBe('EXTERNAL_ONLY');
    expect(output.resultCandidate?.blueprint?.skillLinks[0]?.roadmapOrItemId).toBeUndefined();
  });

  it('T0.2 safety: rejects malformed decide action, invalid START checkpoint, aborted AbortSignal, zero budget, and never retries node errors', async () => {
    const svc = new ResearchGraphService();
    const executeToolSpy = vi.fn();

    // 1. Invalid START checkpoint
    const badCheckpoint = await svc.run(makeBaseInput({ engineVersion: 'UNKNOWN_ENGINE' as never }), {
      signal: new AbortController().signal,
      planStep: vi.fn(),
      executeToolAction: executeToolSpy,
      decideStep: vi.fn(),
      synthStep: vi.fn(),
    });
    expect(badCheckpoint.terminalStatus).toBe('FENCED');
    expect(badCheckpoint.stopReason).toBe('INVALID_CHECKPOINT');
    expect(executeToolSpy).not.toHaveBeenCalled();

    // 2. AbortSignal before I/O
    const aborted = new AbortController();
    aborted.abort();
    const planSpy = vi.fn();
    const abortedOut = await svc.run(makeBaseInput(), {
      signal: aborted.signal,
      planStep: planSpy,
      executeToolAction: executeToolSpy,
      decideStep: vi.fn(),
      synthStep: vi.fn(),
    });
    expect(abortedOut.terminalStatus).toBe('FENCED');
    expect(abortedOut.stopReason).toBe('ABORTED');
    expect(planSpy).not.toHaveBeenCalled();

    // 3. Budget 0
    const zeroBudgetOut = await svc.run(
      makeBaseInput({
        budgetProjection: {
          remainingPhysicalCalls: 0,
          remainingModelTurns: 0,
          remainingIndexGets: 0,
          remainingSourceGets: 0,
          remainingCatalogCalls: 0,
          remainingInputTokens: 0,
          remainingOutputTokens: 0,
        },
      }),
      {
        signal: new AbortController().signal,
        planStep: planSpy,
        executeToolAction: executeToolSpy,
        decideStep: vi.fn(),
        synthStep: vi.fn(),
      },
    );
    expect(zeroBudgetOut.terminalStatus).toBe('PARTIAL');
    expect(zeroBudgetOut.stopReason).toBe('BUDGET_EXHAUSTED');
    expect(planSpy).not.toHaveBeenCalled();

    // 4. Malformed action from decide (unknown candidateId / over-cap) -> 0 follow-up tool calls
    const ev = makeEvidence();
    const malformedToolSpy = vi.fn(async () => ({
      status: 'FOUND' as const,
      evidence: [ev],
      candidates: [],
      indexGetsUsed: 1,
      sourceGetsUsed: 1,
      catalogCallsUsed: 0,
    }));
    const malformedOut = await svc.run(makeBaseInput(), {
      signal: new AbortController().signal,
      planStep: async () => ({ ok: true, plan: makePgInitialPlan(), inputTokens: 100, outputTokens: 100 }),
      executeToolAction: malformedToolSpy,
      decideStep: async () => ({
        kind: 'READ_ACTION',
        action: {
          kind: 'READ_SOURCE',
          candidateIds: ['unissued-candidate-id'],
          questionIds: ['q1'],
        },
      }),
      synthStep: async ({ evidence: evList }) => ({
        ok: true,
        result: makeSynthResult(evList, 'Synthesized safely after rejecting invalid READ_SOURCE candidate.'),
        inputTokens: 400,
        outputTokens: 300,
      }),
    });
    expect(malformedToolSpy).toHaveBeenCalledTimes(1);
    expect(malformedOut.stopReason).toBe('INVALID_ACTION_REJECTED');
    expect(malformedOut.terminalStatus).toBe('PARTIAL');

    // 5. Zero framework retry on transient error
    const throwPlanSpy = vi.fn(async () => {
      throw new Error('TRANSIENT_MODEL_THROW');
    });
    await expect(
      svc.run(makeBaseInput(), {
        signal: new AbortController().signal,
        planStep: throwPlanSpy,
        executeToolAction: executeToolSpy,
        decideStep: vi.fn(),
        synthStep: vi.fn(),
      }),
    ).rejects.toThrow('TRANSIENT_MODEL_THROW');
    expect(throwPlanSpy).toHaveBeenCalledTimes(1);
  });

  it('T0.2 benchmark: measures cold/warm LangGraph overhead vs test-only minimal comparator with parity', async () => {
    const ev16 = makeEvidence({ evidenceId: 'ev-16', publishedAtOrVersion: '16', contentHash: '1'.repeat(64) });
    const ev18 = makeEvidence({ evidenceId: 'ev-18', publishedAtOrVersion: '18', contentHash: '2'.repeat(64) });
    const plan = makePgInitialPlan();
    const synthResult = makeSynthResult([ev16, ev18], 'Benchmark parity summary.');

    const makeCtx = (): ResearchGraphExecutionContext => ({
      signal: new AbortController().signal,
      planStep: async () => ({ ok: true, plan, inputTokens: 100, outputTokens: 100 }),
      executeToolAction: async () => ({
        status: 'FOUND',
        evidence: [ev16, ev18],
        candidates: [],
        indexGetsUsed: 1,
        sourceGetsUsed: 2,
        catalogCallsUsed: 0,
      }),
      decideStep: async () => ({ kind: 'FINISH', reason: 'SUFFICIENT' }),
      synthStep: async () => ({ ok: true, result: synthResult, inputTokens: 400, outputTokens: 300 }),
    });

    // Test-only minimal comparator (same typed actions, no LangGraph)
    async function runMinimalComparator(ctx: ResearchGraphExecutionContext) {
      const planOut = await ctx.planStep({ goal: 'g', language: 'en', researchMode: 'TECH_DECISION', budget: makeBaseInput().budgetProjection });
      if (!planOut.ok || !planOut.plan) return null;
      const toolOut = await ctx.executeToolAction(planOut.plan.initialActions[0]!);
      const obs = researchObservationV1Schema.parse({
        evidenceIds: toolOut.evidence.map((e) => e.evidenceId),
        supportedQuestionIds: ['q1', 'q2'],
        missingQuestionIds: [],
        conflicts: [],
        catalogStatus: 'NOT_REQUESTED',
        availableCandidateIds: [],
        remainingCalls: 4,
        remainingIndexGets: 3,
        remainingSourceGets: 6,
      });
      const decision = researchDecisionV1Schema.parse(await ctx.decideStep(obs));
      expect(decision.kind).toBe('FINISH');
      return ctx.synthStep({ plan: planOut.plan, evidence: toolOut.evidence, observation: obs });
    }

    const coldStart = performance.now();
    const svc = new ResearchGraphService();
    const coldOut = await svc.run(makeBaseInput(), makeCtx());
    const coldMs = performance.now() - coldStart;

    const iterations = 20;
    const warmStart = performance.now();
    for (let i = 0; i < iterations; i++) {
      await svc.run(makeBaseInput(), makeCtx());
    }
    const warmAvgMs = (performance.now() - warmStart) / iterations;

    const compStart = performance.now();
    for (let i = 0; i < iterations; i++) {
      await runMinimalComparator(makeCtx());
    }
    const compAvgMs = (performance.now() - compStart) / iterations;

    expect(coldOut.terminalStatus).toBe('COMPLETED');
    expect(coldOut.resultCandidate?.summary).toBe(synthResult.summary);
    // LangGraph warm invocation overhead should remain small (< 100ms in Node) and bounded
    expect(coldMs).toBeLessThan(500);
    expect(warmAvgMs).toBeLessThan(100);
    expect(compAvgMs).toBeLessThan(25);
    expect(researchGraphInputSchema.safeParse(makeBaseInput()).success).toBe(true);
  });
});
