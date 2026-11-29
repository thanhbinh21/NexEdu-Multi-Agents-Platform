import { describe, expect, it } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { bindApprovedDeepSeekOperatorChild, parseQualificationManifest, qualificationContextMatches, resolveAiQualificationRuntime, resolveQualificationCommand } from '../../src/qualification/qualification-runtime.js';
import { buildGroqBenchmarkCorpus, buildGroqBenchmarkQualificationManifest } from '../../src/qualification/groq-benchmark.js';

const manifest = {
  version: 1,
  runId: 'b3a09166-ae65-4ea3-9278-768e0ca091e4',
  actorId: 'learner-1',
  mode: 'CHECK',
  requestIds: {
    conversationCreate: '8d53da02-ccea-4da6-b31b-8a9bd0a1dc9d',
    companion: ['adbc0b6e-b185-4a73-9cfe-d50f55e58238', 'a06e21f9-99a2-4c6d-a514-80b8e498d699'],
    operator: '31701444-c204-4403-8392-c9f2d46519c8',
  },
  limits: { maxPhysicalCalls: 6, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
};
const liveResources = { conversationId: '6434fb8c-80b5-46a5-841f-bf93aa4681fa',
  turnIds: ['e7cfbf4f-c5a6-4b67-8297-07b5d5aa06ef', '34b0bef8-b003-4cc5-a7df-7d62c21ed2de'],
  taskId: '7941cbfd-797a-4f56-8d14-364ad2b52689' };

describe('qualification runtime manifest', () => {
  it('binds paid DeepSeek qualification to an exact public Operator dialogue and finite metering', () => {
    const profileVersion = 'deepseek-v1@' + 'a'.repeat(32);
    const input = { ...manifest, mode: 'LIVE', scope: 'OPERATOR_ONLY', authorizationRef: 'unit-only',
      qualificationProvider: 'DEEPSEEK', expiresAt: new Date(Date.now() + 60_000).toISOString(), noRetry: true,
      usdAccountingBasis: 'GENERATION_LEDGER',
      maxGenerateCalls: 4, maxDecisionInputTokens: 4_000, maxDecisionOutputTokens: 512,
      pinnedRoute: { model: 'deepseek-v4-flash', projectId: 'unit-account', profileVersion },
      deepseekOperatorPricing: { inputMicrosPerMillion: 1_250_000, outputMicrosPerMillion: 2_250_000 },
      publicRoadmapIds: ['roadmap.sql'],
      operatorDialogue: { replies: [] },
      resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      admissions: { operator: { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, termsVersion: 'deepseek-authorized-processing-v1', profileVersion } } },
      allowance: { id: 'unit-only', maxPhysicalCalls: 4, maxInputTokens: 16_000, maxOutputTokens: 2_048, maxUsdMicros: 25_000 } };
    expect(parseQualificationManifest(JSON.stringify(input))).toMatchObject(input);
    const env = { NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(input) };
    expect(() => resolveAiQualificationRuntime(env)).toThrow('DEEPSEEK_OPERATOR_SUPERVISOR_REQUIRED');
    const childEnv = { ...env, NEXEDU_AI_DEEPSEEK_OPERATOR_CHILD: input.runId,
      NEXEDU_AI_QUALIFICATION_PARENT_PIPE: '3', NEXEDU_AI_QUALIFICATION_PARENT_PID: String(process.ppid),
      NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE: 'unit-only' };
    expect(() => resolveAiQualificationRuntime(childEnv)).toThrow('DEEPSEEK_OPERATOR_SUPERVISOR_REQUIRED');
    bindApprovedDeepSeekOperatorChild(parseQualificationManifest(JSON.stringify(input)));
    expect(resolveAiQualificationRuntime(childEnv)?.budget.limits.maxUsdMicros).toBe(25_000);
    for (const invalid of [{ noRetry: undefined }, { usdAccountingBasis: undefined }, { publicRoadmapIds: undefined }, { deepseekOperatorPricing: undefined },
      { ownerApply: true }, { resources: { taskId: manifest.runId } }, { allowance: { ...input.allowance, maxUsdMicros: undefined } }]) {
      expect(() => parseQualificationManifest(JSON.stringify({ ...input, ...invalid }))).toThrow();
    }
  });
  it('admits only the bounded Groq qualification corpus and creates a zero-cost generation budget', () => {
    const boundAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    const corpus = buildGroqBenchmarkCorpus({ actorId: 'learner-groq-benchmark', campaignId: '1b324d36-7d37-43a7-8655-63e186fd2451',
      boundAt, expiresAt });
    const manifest = buildGroqBenchmarkQualificationManifest(corpus);
    expect(parseQualificationManifest(JSON.stringify(manifest)).groqBenchmark?.cases).toHaveLength(14);
    const runtime = resolveAiQualificationRuntime({ NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(manifest) } as NodeJS.ProcessEnv)!;
    expect(runtime.budget.limits).toMatchObject({ maxPhysicalCalls: 14, maxGenerateCalls: 14,
      maxGroqGenerateCalls: 14, maxInputTokens: 28_000, maxOutputTokens: 14_000, maxUsdMicros: 0 });
    expect(runtime.budget.hasRemainingBudget()).toBe(true);
    expect(() => parseQualificationManifest(JSON.stringify({ ...manifest,
      allowance: { ...manifest.allowance, maxUsdMicros: 1 } }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('compares admitted context canonically while preserving array order', () => {
    expect(qualificationContextMatches({ ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.sql' }, hash: 'a'.repeat(64) },
      { hash: 'a'.repeat(64), ref: { id: 'roadmap.sql', kind: 'PUBLIC_ROADMAP' } })).toBe(true);
    expect(qualificationContextMatches([{ id: 'first' }, { id: 'second' }], [{ id: 'second' }, { id: 'first' }])).toBe(false);
  });

  it('supports a Companion-only pair with immutable public context snapshots', () => {
    const refs = [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.sql' }];
    const companionOnly = { ...manifest, scope: 'COMPANION_ONLY', admissions: {
      conversation: { requestId: manifest.requestIds.conversationCreate, consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      companion: [
      { requestId: manifest.requestIds.companion[0], expectedRevision: 1, text: 'Explain this roadmap', contextRefs: refs,
        contextSnapshot: [{ ref: refs[0], contentHash: 'a'.repeat(64) }] },
      { requestId: manifest.requestIds.companion[1], expectedRevision: 2, text: 'Explain that part' },
    ] } };
    expect(parseQualificationManifest(JSON.stringify(companionOnly))).toMatchObject(companionOnly);
    expect(() => parseQualificationManifest(JSON.stringify({ ...companionOnly, admissions: { ...companionOnly.admissions,
      companion: [{ ...companionOnly.admissions.companion[0], contextRefs: [{ kind: 'MY_ROADMAP', id: manifest.runId }] }, companionOnly.admissions.companion[1]] } }))).toThrow();
  });

  it('binds draft-only cancellation and one changed-goal message without enabling Apply', () => {
    const input = { ...manifest, mode: 'LIVE', scope: 'OPERATOR_ONLY',
      operatorDialogue: { replies: [], changedGoal: { requestId: '5d18f11f-9e16-4dd3-b510-11e812d1c7bb', text: 'Use PostgreSQL instead' } },
      draftCancel: { requestId: 'cba984bf-2877-4c41-9820-7ce33e878aa9' },
      resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      allowance: { id: 'draft-cancel-only', maxPhysicalCalls: 12 },
      limits: { ...manifest.limits, maxPhysicalCalls: 12, maxOperatorCalls: 6 },
      admissions: { operator: { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } } } };
    expect(parseQualificationManifest(JSON.stringify(input))).toMatchObject(input);
    expect(() => parseQualificationManifest(JSON.stringify({ ...input, draftCancel: undefined }))).not.toThrow();
  });
  it('accepts draft-only integration only for an exact CHECK Operator draft-and-cancel scope', () => {
    const input = { ...manifest, scope: 'OPERATOR_ONLY', draftOnlyIntegration: true,
      authorizationRef: 'cp4-draft-only', operatorDialogue: { replies: [] },
      draftCancel: { requestId: 'cba984bf-2877-4c41-9820-7ce33e878aa9' },
      resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      admissions: { operator: { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } } } };
    expect(parseQualificationManifest(JSON.stringify(input))).toMatchObject(input);
    const runtime = resolveAiQualificationRuntime({ NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'CHECK',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(input) } as NodeJS.ProcessEnv);
    expect(runtime?.budget.providerDispatchAllowed).toBe(false);
    expect(() => runtime?.budget.reserve({ requestId: manifest.requestIds.operator, purpose: 'operator-decision' } as any, 'COUNT_TOKENS'))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    for (const mismatch of [
      { mode: 'LIVE', allowance: { id: 'no-live', maxPhysicalCalls: 6 } },
      { scope: 'COMPANION_ONLY' },
      { resources: { taskId: manifest.runId } },
      { operatorDialogue: undefined },
      { draftCancel: undefined },
      { ownerApply: true },
      { allowance: { id: 'no-live', maxPhysicalCalls: 6 } },
    ]) expect(() => parseQualificationManifest(JSON.stringify({ ...input, ...mismatch }))).toThrow();
  });

  it('accepts real Apply only for a bound LIVE Operator dialogue', () => {
    const input = { ...manifest, mode: 'LIVE', scope: 'OPERATOR_ONLY', ownerApply: true,
      operatorDialogue: { replies: [] }, resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      allowance: { id: 'real-owner-unit', maxPhysicalCalls: 6 } };
    expect(parseQualificationManifest(JSON.stringify(input))).toMatchObject(input);
    for (const mismatch of [{ mode: 'CHECK' }, { scope: undefined }, { operatorDialogue: undefined }, { resources: undefined }, { resources: liveResources }]) {
      expect(() => parseQualificationManifest(JSON.stringify({ ...input, ...mismatch }))).toThrow();
    }
  });
  it('allows a bounded Operator dialogue with immutable clarification identities only in Operator-only scope', () => {
    const dialogue = { ...manifest, scope: 'OPERATOR_ONLY', operatorDialogue: { replies: [{ requestId: manifest.runId,
      answer: 'Tôi mới bắt đầu, học SQL với PostgreSQL bốn giờ mỗi tuần.' }] },
      limits: { ...manifest.limits, maxPhysicalCalls: 12, maxOperatorCalls: 6 } };
    expect(parseQualificationManifest(JSON.stringify(dialogue))).toMatchObject(dialogue);
    expect(() => parseQualificationManifest(JSON.stringify({ ...dialogue, scope: undefined }))).toThrow();
    expect(() => parseQualificationManifest(JSON.stringify({ ...dialogue, limits: { ...dialogue.limits, maxOperatorCalls: 7 } }))).toThrow();
    expect(() => parseQualificationManifest(JSON.stringify({ ...dialogue, operatorDialogue: { replies: [
      { requestId: manifest.requestIds.operator, answer: 'different' }] } }))).toThrow();
  });
  it('fails closed before COUNT when a corpus requires ALL_PHASES USD accounting without a COUNT cost bound', () => {
    const corpusChild = { ...manifest, mode: 'LIVE', usdAccountingBasis: 'ALL_PHASES', resources: liveResources,
      allowance: { id: 'corpus-child', maxPhysicalCalls: 6, maxUsdMicros: 1_000 } };
    const runtime = resolveAiQualificationRuntime({ NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(corpusChild) } as NodeJS.ProcessEnv);
    expect(runtime?.budget.providerDispatchAllowed).toBe(false);
    expect(() => runtime?.budget.reserve({ requestId: manifest.requestIds.operator, purpose: 'operator-decision' } as any, 'COUNT_TOKENS'))
      .toThrow('QUALIFICATION_CALL_LIMIT');

    const legacy = { ...manifest, mode: 'LIVE', resources: liveResources, allowance: { id: 'legacy-live', maxPhysicalCalls: 6 } };
    const legacyRuntime = resolveAiQualificationRuntime({ NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(legacy) } as NodeJS.ProcessEnv);
    expect(legacyRuntime?.budget.providerDispatchAllowed).toBe(true);
  });

  it('accepts an Operator-only run and binds its reviewed goal and consent to the original request', () => {
    const operator = { kind: 'GOAL_TO_SKILLS', requestId: manifest.requestIds.operator, goal: 'Tôi muốn học SQL',
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } };
    const input = { ...manifest, scope: 'OPERATOR_ONLY', admissions: { operator } };
    expect(parseQualificationManifest(JSON.stringify(input))).toMatchObject(input);
    expect(() => parseQualificationManifest(JSON.stringify({ ...input, admissions: { operator: { ...operator, requestId: manifest.runId } } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...input, admissions: { operator: { ...operator, goal: 'SQL\uFFFD' } } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...input, admissions: { operator: { ...operator, goal: 'SQL\ud800' } } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });
  it('accepts only the bounded check manifest shape', () => {
    expect(parseQualificationManifest(JSON.stringify(manifest))).toEqual(manifest);
    expect(() => parseQualificationManifest(JSON.stringify({ ...manifest, extra: true }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('admits direct OpenRouter qualification only for exact LIVE scoped admission with backup consent', () => {
    const now = Date.now();
    const route = { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'ling-free-v1',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'ling-free',
      quotaWindow: { id: 'qualification-local-window', basis: 'LOCAL_ALLOWANCE', startAt: new Date(now - 1).toISOString(),
        endAt: new Date(now + 20 * 60_000).toISOString(), snapshotAt: new Date(now - 1).toISOString(),
        requestsUsed: 0, requestsRemaining: 36, limit: 36 },
      providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } };
    const operator = { ...manifest, mode: 'LIVE', scope: 'OPERATOR_ONLY', authorizationRef: 'mp3-approved',
      qualificationProvider: 'OPENROUTER', openRouterRoute: route, pinnedRoute: { model: 'gemini-3.5-flash-lite',
      projectId: 'dev-project', profileVersion: 'gemini-profile-v1' }, maxCountTokensCalls: 6, maxGenerateCalls: 42,
      maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000,
      operatorDialogue: { replies: [{ requestId: '11111111-1111-4111-8111-111111111112', answer: 'My goal is to become a database analyst.' }] },
      resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      allowance: { id: 'mp3-finite', maxPhysicalCalls: 48, maxInputTokens: 1_008_000, maxOutputTokens: 126_000 }, limits: { maxPhysicalCalls: 48, maxOperatorCalls: 1,
        maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      admissions: { operator: { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, termsVersion: 'gemini-terms-v1', profileVersion: 'gemini-profile-v1' },
        backupConsent: { accepted: true, termsVersion: 'or-terms-v1', profileVersion: 'or-profile-v1' } } } };
    expect(parseQualificationManifest(JSON.stringify({ ...operator, limits: { ...operator.limits, maxOperatorCalls: 3 } }))
      .qualificationProvider).toBe('OPENROUTER');
    expect(() => parseQualificationManifest(JSON.stringify({ ...operator, admissions: { operator: { ...operator.admissions.operator,
      backupConsent: undefined } } }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...operator, ownerApply: true }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    for (const quotaWindow of [
      { ...route.quotaWindow, requestsUsed: 1, requestsRemaining: 35 },
      { ...route.quotaWindow, requestsRemaining: 37, limit: 37 },
      { ...route.quotaWindow, snapshotAt: new Date(now).toISOString() },
    ]) expect(() => parseQualificationManifest(JSON.stringify({ ...operator, openRouterRoute: { ...route, quotaWindow } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...operator, operatorDialogue: { replies: [], changedGoal: {
      requestId: '11111111-1111-4111-8111-111111111113', text: 'Change the goal' } },
      limits: { ...operator.limits, maxOperatorCalls: 3 } }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('admits direct OpenRouter Companion qualification only for the two exact admitted turns', () => {
    const now = Date.now();
    const route = { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'ling-free-v1',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'ling-free',
      quotaWindow: { id: 'qualification-local-window-companion', basis: 'LOCAL_ALLOWANCE', startAt: new Date(now - 1).toISOString(),
        endAt: new Date(now + 20 * 60_000).toISOString(), snapshotAt: new Date(now - 1).toISOString(),
        requestsUsed: 0, requestsRemaining: 36, limit: 36 },
      providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } };
    const grant = { accepted: true, termsVersion: 'or-terms-v1', profileVersion: 'or-profile-v1' };
    const companion = { ...manifest, mode: 'LIVE', scope: 'COMPANION_ONLY', authorizationRef: 'mp3-approved',
      qualificationProvider: 'OPENROUTER', openRouterRoute: route,
      resources: { conversationId: '2d6f8346-8d67-4195-9d2f-592875449f8f',
        turnIds: ['4a6f25df-aa9a-432c-9ea8-84b9eec13956', 'e75e2c02-8624-4827-966a-0534354b6dd2'] },
      maxCountTokensCalls: 6, maxGenerateCalls: 42, maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000,
      allowance: { id: 'mp3-companion-finite', maxPhysicalCalls: 48, maxInputTokens: 1_008_000, maxOutputTokens: 126_000 },
      limits: { maxPhysicalCalls: 48, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 3 },
      admissions: { conversation: { requestId: manifest.requestIds.conversationCreate,
        consent: { accepted: true, termsVersion: 'gemini-terms-v1', profileVersion: 'gemini-profile-v1' } },
        companion: manifest.requestIds.companion.map((requestId, index) => ({ requestId, expectedRevision: index + 1,
          text: index ? 'Explain that part' : 'Learn SQL', backupConsent: grant })) } };

    expect(parseQualificationManifest(JSON.stringify(companion)).qualificationProvider).toBe('OPENROUTER');
    expect(() => parseQualificationManifest(JSON.stringify({ ...companion, admissions: { ...companion.admissions,
      companion: [{ ...companion.admissions.companion[0], backupConsent: undefined }, companion.admissions.companion[1]] } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...companion, resources: { ...companion.resources,
      turnIds: [companion.resources.turnIds[0]] } }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('binds the typed Gemini fault to one original request and exact lane stage', () => {
    const now = Date.now();
    const route = { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'ling-free-v1',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'ling-free',
      quotaWindow: { id: 'quota-window', startAt: new Date(now - 60_000).toISOString(), endAt: new Date(now + 20 * 60_000).toISOString(),
        snapshotAt: new Date(now).toISOString(), requestsUsed: 1, requestsRemaining: 49, limit: 50 },
      providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } };
    const fault = { caseId: 'GEMINI_503_SENT_UNKNOWN', lane: 'OPERATOR', stage: 'operator',
      requestId: manifest.requestIds.operator };
    const operator = { ...manifest, mode: 'LIVE', scope: 'OPERATOR_ONLY', authorizationRef: 'mp3-approved',
      qualificationFault: fault, openRouterRoute: route, pinnedRoute: { model: 'gemini-3.5-flash-lite',
      projectId: 'dev-project', profileVersion: 'gemini-profile-v1' }, maxCountTokensCalls: 6, maxGenerateCalls: 42,
      maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000,
      operatorDialogue: { replies: [{ requestId: '11111111-1111-4111-8111-111111111112', answer: 'My goal is to become a database analyst.' }] },
      resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      allowance: { id: 'mp3-finite', maxPhysicalCalls: 48, maxInputTokens: 1_008_000, maxOutputTokens: 126_000 }, limits: { maxPhysicalCalls: 48, maxOperatorCalls: 2,
        maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      admissions: { operator: { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, termsVersion: 'gemini-terms-v1', profileVersion: 'gemini-profile-v1' },
        backupConsent: { accepted: true, termsVersion: 'or-terms-v1', profileVersion: 'or-profile-v1' } } } };
    expect(parseQualificationManifest(JSON.stringify({ ...operator, limits: { ...operator.limits, maxOperatorCalls: 4 } }))
      .qualificationFault).toEqual(fault);
    expect(() => parseQualificationManifest(JSON.stringify({ ...operator, qualificationProvider: 'OPENROUTER' })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...operator, qualificationFault: { ...fault, stage: 'companion:0' } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    expect(() => parseQualificationManifest(JSON.stringify({ ...operator, qualificationFault: { ...fault,
      requestId: '44444444-4444-4444-8444-444444444444' } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');

    const companion429 = {
      ...manifest,
      mode: 'LIVE',
      scope: 'COMPANION_ONLY',
      authorizationRef: 'mp3-approved-429',
      qualificationFault: { caseId: 'GEMINI_429_SENT_UNKNOWN', lane: 'COMPANION', stage: 'companion:1', requestId: manifest.requestIds.companion[1] },
      openRouterRoute: route,
      pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'dev-project', profileVersion: 'gemini-profile-v1' },
      maxCountTokensCalls: 4,
      maxGenerateCalls: 4,
      maxDecisionInputTokens: 24_000,
      maxDecisionOutputTokens: 3_000,
      resources: { conversationId: '2d6f8346-8d67-4195-9d2f-592875449f8f',
        turnIds: ['4a6f25df-aa9a-432c-9ea8-84b9eec13956', 'e75e2c02-8624-4827-966a-0534354b6dd2'] },
      allowance: { id: 'mp3-429-finite', maxPhysicalCalls: 8, maxInputTokens: 48_000, maxOutputTokens: 12_000, maxUsdMicros: 100 },
      limits: { maxPhysicalCalls: 8, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 2 },
      admissions: {
        conversation: { requestId: manifest.requestIds.conversationCreate,
          consent: { accepted: true, termsVersion: 'gemini-terms-v1', profileVersion: 'gemini-profile-v1' } },
        companion: manifest.requestIds.companion.map((requestId, index) => ({
          requestId, expectedRevision: index + 1, text: index ? 'Explain that part' : 'Learn SQL',
          backupConsent: { accepted: true, termsVersion: 'or-terms-v1', profileVersion: 'or-profile-v1' },
        })),
      },
    };
    expect(parseQualificationManifest(JSON.stringify(companion429)).qualificationFault?.caseId).toBe('GEMINI_429_SENT_UNKNOWN');
  });

  it('requires explicit bounded allowance for live mode', () => {
    expect(() => parseQualificationManifest(JSON.stringify({ ...manifest, mode: 'LIVE', resources: liveResources })))
      .toThrow('AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED');
    expect(parseQualificationManifest(JSON.stringify({ ...manifest, mode: 'LIVE', resources: liveResources,
      allowance: { id: 'approved-run-1', maxPhysicalCalls: 6 } })).mode)
      .toBe('LIVE');
    expect(() => parseQualificationManifest(JSON.stringify({ ...manifest, mode: 'LIVE', resources: liveResources,
      allowance: { id: 'approved-run-1', maxPhysicalCalls: 7 } })))
      .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('clamps the shared physical-call budget to the approved allowance', () => {
    const live = { ...manifest, mode: 'LIVE', resources: liveResources, allowance: { id: 'approved-run-1', maxPhysicalCalls: 2 } };
    expect(parseQualificationManifest(JSON.stringify(live)).allowance?.maxPhysicalCalls).toBe(2);
    const config = resolveAiQualificationRuntime({ NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(live) } as NodeJS.ProcessEnv);
    expect(config?.budget.limits.maxPhysicalCalls).toBe(2);
  });

  it('fails closed when a manifest is present without the runtime mode', () => {
    expect(() => resolveAiQualificationRuntime({ NODE_ENV: 'development',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(manifest) } as NodeJS.ProcessEnv))
      .toThrow('INVALID_AI_QUALIFICATION_RUNTIME');
  });

  it('requires the CLI mode to match the manifest and prevents accidental live starts', () => {
    expect(resolveQualificationCommand(['--check'], manifest)).toEqual({ mode: 'CHECK' });
    expect(() => resolveQualificationCommand(['--live'], manifest)).toThrow('AI_QUALIFICATION_MODE_MISMATCH');
    expect(() => resolveQualificationCommand(['--check', '--live'], manifest)).toThrow('INVALID_AI_QUALIFICATION_COMMAND');
    expect(() => resolveQualificationCommand([], manifest)).toThrow('INVALID_AI_QUALIFICATION_COMMAND');
  });

  it('accepts staged resource binding for live mode without predeclaring future admissions', () => {
    const partial = { ...manifest, resources: { conversationId: manifest.runId, turnIds: [manifest.requestIds.companion[0]] } };
    expect(parseQualificationManifest(JSON.stringify(partial)).resources?.turnIds).toHaveLength(1);
    const live = { ...partial, mode: 'LIVE', allowance: { id: 'approved-run-1', maxPhysicalCalls: 2 } };
    expect(parseQualificationManifest(JSON.stringify(live)).resources?.turnIds).toHaveLength(1);
  });

  it('validates WP-R4 pilot envelope, arm selector, free-tier / no-retry / 45m expiry, and fail-closed Owner Apply OFF', () => {
    const expiresAt = new Date(Date.now() + 45 * 60_000).toISOString();
    const wpR4 = {
      version: 1 as const,
      runId: '11111111-1111-4111-8111-111111111111',
      actorId: 'nexedu-canonical-student-free',
      authorizationRef: 'wp-r4-pilot-pending',
      mode: 'LIVE' as const,
      scope: 'OPERATOR_ONLY' as const,
      wpR4Study: true,
      qualificationArm: 'PQ' as const,
      usdAccountingBasis: 'ALL_PHASES' as const,
      freeTierOnly: true,
      noRetry: true,
      maxDecisionInputTokens: 5_000,
      maxDecisionOutputTokens: 1_000,
      maxCountTokensCalls: 36,
      maxGenerateCalls: 36,
      maxWindowMs: 45 * 60_000,
      expiresAt,
      pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' },
      operatorDialogue: { replies: [{ requestId: '22222222-2222-4222-8222-222222222222', answer: 'SQL' }] },
      requestIds: {
        conversationCreate: '33333333-3333-4333-8333-333333333333',
        companion: ['44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555'] as [string, string],
        operator: '66666666-6666-4666-8666-666666666666',
      },
      resources: { taskId: deriveAgentTaskId('nexedu-canonical-student-free', '66666666-6666-4666-8666-666666666666') },
      limits: { maxPhysicalCalls: 72, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      allowance: { id: 'wp-r4-pilot', maxPhysicalCalls: 72, maxInputTokens: 180_000, maxOutputTokens: 36_000, maxUsdMicros: 1_000_000 },
    };

    const parsed = parseQualificationManifest(JSON.stringify(wpR4));
    expect((parsed as any).qualificationArm).toBe('PQ');

    const runtime = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(wpR4),
    });
    expect(runtime?.budget.providerDispatchAllowed).toBe(true);
    expect((runtime?.budget.limits as any).maxDecisionInputTokens).toBe(5_000);
    expect((runtime?.budget.limits as any).maxDecisionOutputTokens).toBe(1_000);

    // Owner Apply, paid fallback, retries, expired window, or >5k/1k/72/180k/36k/$1 fail closed.
    for (const invalidPatch of [
      { ownerApply: true },
      { freeTierOnly: false },
      { noRetry: false },
      { maxDecisionInputTokens: 5_001 },
      { maxDecisionOutputTokens: 1_001 },
      { maxWindowMs: 45 * 60_000 + 1 },
      { allowance: { ...wpR4.allowance, maxInputTokens: 180_001 } },
      { allowance: { ...wpR4.allowance, maxOutputTokens: 36_001 } },
      { allowance: { ...wpR4.allowance, maxUsdMicros: 1_000_001 } },
    ]) {
      expect(() => parseQualificationManifest(JSON.stringify({ ...wpR4, ...invalidPatch })))
        .toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    }

    const expiredRuntime = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify({ ...wpR4, expiresAt: new Date(Date.now() - 1_000).toISOString() }),
    });
    expect(expiredRuntime?.budget.providerDispatchAllowed).toBe(false);

    // Cross-manifest snapshot continuity carries usage and seen phases into child runtimes when wpR4Study is enabled.
    const carried = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(wpR4),
      NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON: JSON.stringify({
        calls: 70,
        countTokensCalls: 35,
        generateCalls: 35,
        inputTokens: 179_500,
        outputTokens: 35_000,
        usdMicros: 900_000,
        reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 },
        seenRequestPhases: ['prior-req:COUNT_TOKENS', 'prior-req:GENERATE'],
      }),
    });
    expect(carried?.budget.physicalCalls).toBe(70);
    expect(carried?.budget.countTokensCalls).toBe(35);
    expect(carried?.budget.generateCalls).toBe(35);
    expect(() => carried?.budget.reserve({ requestId: 'prior-req', purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: 'task-x' } } as any, 'COUNT_TOKENS'))
      .toThrow('QUALIFICATION_CALL_LIMIT');

    // Ordinary Gemini-only corpus cases also continue the shared budget, while unscoped CHECK remains rejected.
    const geminiCorpusManifest = { ...manifest, mode: 'LIVE', scope: 'OPERATOR_ONLY', authorizationRef: 'mp-hotfix-corpus',
      usdAccountingBasis: 'ALL_PHASES', freeTierOnly: true, noRetry: true,
      pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'gemini-profile-v1' },
      expiresAt: new Date(Date.now() + 40 * 60_000).toISOString(),
      maxCountTokensCalls: 6, maxGenerateCalls: 42, maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000,
      operatorDialogue: { replies: [] }, resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
      limits: { ...manifest.limits, maxPhysicalCalls: 12, maxOperatorCalls: 6, maxCompanionGenerationsPerTurn: 1 },
      allowance: { id: 'mp-hotfix-case', maxPhysicalCalls: 12, maxInputTokens: 24_000, maxOutputTokens: 3_000, maxUsdMicros: 750 },
      admissions: { operator: { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } } },
    };
    const carriedGemini = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(geminiCorpusManifest),
      NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON: JSON.stringify({
        calls: 3, countTokensCalls: 1, generateCalls: 2, inputTokens: 300, outputTokens: 80, usdMicros: 12,
        reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, seenRequestPhases: ['prior:COUNT_TOKENS', 'prior:GENERATE'],
        providerPhaseCalls: { geminiCountTokensCalls: 1, geminiGenerateCalls: 2, openRouterGenerateCalls: 0 }, openRouterCostAnomaly: false,
      }),
    });
    expect(carriedGemini?.budget.snapshot()).toMatchObject({ calls: 3, generateCalls: 2, inputTokens: 300 });

    // Rejects snapshot outside a bounded LIVE corpus/study or malformed snapshot JSON.
    expect(() => resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'CHECK',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(manifest),
      NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON: JSON.stringify({
        calls: 0, countTokensCalls: 0, generateCalls: 0, inputTokens: 0, outputTokens: 0, usdMicros: 0,
        reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, seenRequestPhases: [],
      }),
    })).toThrow('INVALID_AI_QUALIFICATION_RUNTIME');

    // Enforces windowDeadlineMs carried inside wpR4BudgetSnapshotSchema even if study manifest.expiresAt is further in the future.
    const pastWindowMs = Date.now() - 500;
    const windowExpiredRuntime = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify({
        ...wpR4,
        expiresAt: new Date(Date.now() + 90 * 60_000).toISOString(),
      }),
      NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON: JSON.stringify({
        calls: 2, countTokensCalls: 1, generateCalls: 1, inputTokens: 100, outputTokens: 20, usdMicros: 0,
        reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, seenRequestPhases: [],
        windowDeadlineMs: pastWindowMs,
      }),
    });
    expect(windowExpiredRuntime?.budget.limits.expiresAtMs).toBe(pastWindowMs);
    expect(windowExpiredRuntime?.budget.providerDispatchAllowed).toBe(false);
  });

  it('keeps OpenRouter manifests parseable for historical records but refuses executable runtime activation', () => {
    const now = Date.now();
    const requestIds = { conversationCreate: manifest.requestIds.conversationCreate, companion: manifest.requestIds.companion,
      operator: manifest.requestIds.operator };
    const openRouter = { ...manifest, mode: 'LIVE' as const, scope: 'OPERATOR_ONLY' as const,
      actorId: 'learner-or-test', authorizationRef: 'approved-test-envelope', freeTierOnly: true, noRetry: true,
      usdAccountingBasis: 'ALL_PHASES' as const, maxCountTokensCalls: 6, maxGenerateCalls: 42,
      maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000, maxWindowMs: 45 * 60_000,
      expiresAt: new Date(now + 40 * 60_000).toISOString(),
      openRouterRoute: { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'or-profile-v1',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'or-test-account',
        quotaWindow: { id: 'bind-test-window', startAt: new Date(now - 1_000).toISOString(), endAt: new Date(now + 44 * 60_000).toISOString(),
          snapshotAt: new Date(now - 500).toISOString(), requestsUsed: 0, requestsRemaining: 50, limit: 50 },
        providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } },
      operatorDialogue: { replies: [] }, resources: { taskId: deriveAgentTaskId('learner-or-test', requestIds.operator) },
      admissions: { operator: { requestId: requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
        consent: { accepted: true, profileVersion: 'or-profile-v1', termsVersion: 'or-terms-v1' } } },
      limits: { maxPhysicalCalls: 48, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      allowance: { id: 'or-finite-allowance', maxPhysicalCalls: 48, maxInputTokens: 1_008_000,
        maxOutputTokens: 126_000, maxUsdMicros: 1_000_000 } };
    const raw = JSON.stringify(openRouter);
    expect(() => resolveAiQualificationRuntime({ NODE_ENV: 'development', AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: raw } as NodeJS.ProcessEnv)).toThrow('OPENROUTER_QUALIFICATION_RETIRED');
    for (const wrongLimits of [
      { geminiCountTokensCalls: 7, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 },
      { geminiCountTokensCalls: 6, geminiGenerateCalls: 7, openRouterGenerateCalls: 36 },
      { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 37 },
    ]) expect(() => parseQualificationManifest(JSON.stringify({ ...openRouter,
      openRouterRoute: { ...openRouter.openRouterRoute, providerCallLimits: wrongLimits } }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('validates finite non-study Companion and Operator LIVE manifests without wpR4Study or qualificationArm', () => {
    const expiresAt = new Date(Date.now() + 45 * 60_000).toISOString();
    const pinnedRoute = { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'companion-general-live-dev-v1@abc' };
    const companionLive = {
      ...manifest,
      mode: 'LIVE' as const,
      scope: 'COMPANION_ONLY' as const,
      usdAccountingBasis: 'ALL_PHASES' as const,
      freeTierOnly: true,
      noRetry: true,
      maxDecisionInputTokens: 12_000,
      maxDecisionOutputTokens: 3_000,
      maxCountTokensCalls: 2,
      maxGenerateCalls: 2,
      maxWindowMs: 45 * 60_000,
      expiresAt,
      pinnedRoute,
      limits: { maxPhysicalCalls: 4, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      allowance: { id: 'fc-w2-companion', maxPhysicalCalls: 4, maxInputTokens: 24_000, maxOutputTokens: 6_000, maxUsdMicros: 500 },
    };
    const parsedCompanion = parseQualificationManifest(JSON.stringify(companionLive));
    expect(parsedCompanion.wpR4Study).toBeUndefined();
    expect(parsedCompanion.qualificationArm).toBeUndefined();

    const companionRuntime = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(companionLive),
    });
    expect(companionRuntime?.budget.providerDispatchAllowed).toBe(true);
    expect(companionRuntime?.budget.limits.maxDecisionInputTokens).toBe(12_000);
    expect(companionRuntime?.budget.limits.maxDecisionOutputTokens).toBe(3_000);
    expect(companionRuntime?.budget.limits.expiresAtMs).toBe(Date.parse(expiresAt));

    const operatorLive = {
      ...companionLive,
      scope: 'OPERATOR_ONLY' as const,
      maxDecisionInputTokens: 5_000,
      maxDecisionOutputTokens: 1_000,
      pinnedRoute: { ...pinnedRoute, profileVersion: 'part2-gemini-free-v1' },
      operatorDialogue: { replies: [] },
      resources: { taskId: deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator) },
    };
    const operatorRuntime = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(operatorLive),
    });
    expect(operatorRuntime?.budget.providerDispatchAllowed).toBe(true);

    // Rejects over-cap non-study bounds, >12 physical calls, paid fallback, retries, or invalid window.
    for (const bad of [
      { ...companionLive, limits: { ...companionLive.limits, maxPhysicalCalls: 13 }, allowance: { ...companionLive.allowance, maxPhysicalCalls: 13 } },
      { ...companionLive, maxDecisionInputTokens: 12_001 },
      { ...companionLive, maxDecisionOutputTokens: 3_001 },
      { ...operatorLive, maxDecisionInputTokens: 5_001 },
      { ...operatorLive, maxDecisionOutputTokens: 1_001 },
      { ...companionLive, maxCountTokensCalls: 13 },
      { ...companionLive, maxGenerateCalls: 13 },
      { ...companionLive, maxWindowMs: 45 * 60_000 + 1 },
      { ...companionLive, freeTierOnly: false },
      { ...companionLive, noRetry: false },
    ]) {
      expect(() => parseQualificationManifest(JSON.stringify(bad))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
    }

    // Expired or incomplete ALL_PHASES bounds fail closed before dispatch.
    const expired = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify({ ...companionLive, expiresAt: new Date(Date.now() - 1_000).toISOString() }),
    });
    expect(expired?.budget.providerDispatchAllowed).toBe(false);

    const missingPin = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify((({ pinnedRoute: _p, ...rest }) => rest)(companionLive)),
    });
    expect(missingPin?.budget.providerDispatchAllowed).toBe(false);

    const missingTokenCap = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify({ ...companionLive, allowance: { id: 'no-usd-caps', maxPhysicalCalls: 4, maxUsdMicros: 500 } }),
    });
    expect(missingTokenCap?.budget.providerDispatchAllowed).toBe(false);

    const missingUsdCapAllPhases = resolveAiQualificationRuntime({
      NODE_ENV: 'development',
      AI_QUALIFICATION_MODE: 'LIVE',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify({
        ...companionLive,
        allowance: { id: 'no-usd-cap', maxPhysicalCalls: 4, maxInputTokens: 20_000, maxOutputTokens: 6_000 },
      }),
    });
    expect(missingUsdCapAllPhases?.budget.providerDispatchAllowed).toBe(false);
  });

  it('binds the injected Gemini 503 fault to the original admitted turn request identity', () => {
    const requestId = manifest.requestIds.companion[0];
    const boundAt = new Date().toISOString();
    const expiresAt = new Date(Date.parse(boundAt) + 30 * 60_000).toISOString();
    const consent = { accepted: true as const, profileVersion: 'backup-profile-v1', termsVersion: 'backup-terms-v1' };
    const input = { ...manifest, mode: 'LIVE' as const, scope: 'COMPANION_ONLY' as const,
      authorizationRef: 'fault-injection-approved', usdAccountingBasis: 'ALL_PHASES' as const,
      freeTierOnly: true, noRetry: true, maxCountTokensCalls: 6, maxGenerateCalls: 42,
      maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000, maxWindowMs: 45 * 60_000, expiresAt,
      pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'companion-gemini-v1' },
      openRouterRoute: { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'backup-profile-v1',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'approved-test-account',
        quotaWindow: { id: 'fault-window', basis: 'LOCAL_ALLOWANCE', startAt: boundAt,
          endAt: expiresAt, snapshotAt: boundAt,
          requestsUsed: 0, requestsRemaining: 36, limit: 36 },
        providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } },
      qualificationFault: { caseId: 'GEMINI_503_SENT_UNKNOWN' as const, lane: 'COMPANION' as const, stage: 'companion:0' as const, requestId },
      resources: { conversationId: liveResources.conversationId, turnIds: liveResources.turnIds },
      admissions: { conversation: { requestId: manifest.requestIds.conversationCreate,
        consent: { accepted: true as const, profileVersion: 'companion-profile-v1', termsVersion: 'companion-terms-v1' } },
        companion: [
          { requestId, expectedRevision: 1, text: 'Explain public SQL roadmap', backupConsent: consent },
          { requestId: manifest.requestIds.companion[1], expectedRevision: 2, text: 'Continue', backupConsent: consent },
        ] },
      limits: { maxPhysicalCalls: 6, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      allowance: { id: 'fault-injection-finite', maxPhysicalCalls: 6, maxInputTokens: 24_000, maxOutputTokens: 3_000, maxUsdMicros: 750 } };
    expect(parseQualificationManifest(JSON.stringify(input)).qualificationFault?.requestId).toBe(requestId);
    expect(() => parseQualificationManifest(JSON.stringify({ ...input,
      qualificationFault: { ...input.qualificationFault, requestId: 'cba984bf-2877-4c41-9820-7ce33e878aa9' },
    }))).toThrow('INVALID_AI_QUALIFICATION_MANIFEST');
  });

  it('allows direct OpenRouter Companion resources to bind to server-generated IDs after admission', () => {
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    const consent = { accepted: true as const, profileVersion: 'backup-profile-v1', termsVersion: 'backup-terms-v1' };
    const input = { ...manifest, mode: 'LIVE' as const, scope: 'COMPANION_ONLY' as const, authorizationRef: 'direct-openrouter-companion',
      usdAccountingBasis: 'ALL_PHASES' as const, qualificationProvider: 'OPENROUTER' as const, freeTierOnly: true, noRetry: true,
      maxCountTokensCalls: 6, maxGenerateCalls: 42, maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000,
      maxWindowMs: 45 * 60_000, expiresAt,
      openRouterRoute: { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'backup-profile-v1',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'approved-test-account',
        quotaWindow: { id: 'direct-companion-window', basis: 'LOCAL_ALLOWANCE', startAt: now, endAt: expiresAt, snapshotAt: now,
          requestsUsed: 0, requestsRemaining: 36, limit: 36 },
        providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } },
      admissions: { conversation: { requestId: manifest.requestIds.conversationCreate,
        consent: { accepted: true as const, profileVersion: 'companion-profile-v1', termsVersion: 'companion-terms-v1' } },
        companion: [
          { requestId: manifest.requestIds.companion[0], expectedRevision: 1, text: 'Read public SQL', backupConsent: consent },
          { requestId: manifest.requestIds.companion[1], expectedRevision: 2, text: 'Continue', backupConsent: consent },
        ] },
      limits: { maxPhysicalCalls: 4, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
      allowance: { id: 'direct-companion-finite', maxPhysicalCalls: 4, maxInputTokens: 24_000, maxOutputTokens: 3_000, maxUsdMicros: 750 },
    };
    expect(input.resources).toBeUndefined();
    expect(() => parseQualificationManifest(JSON.stringify(input))).not.toThrow();
  });
});
