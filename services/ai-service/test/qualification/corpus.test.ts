import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { assertDeepSeekOperatorFixtures, assertQualificationAiDatabaseIdentity, assertQualificationAiRuntimeTarget, parseQualificationCaseSummary,
  parseQualificationCorpus, qualificationCaseExitCode,
  requireQualificationCorpusApprovalBinding, type QualificationCorpus,
  runQualificationChildProcess, runQualificationCorpus } from '../../src/qualification/corpus.js';
import {
  WP_R4_CASE_IDS,
  WP_R4_FROZEN_CASES,
  buildWpR4StudySchedule,
  evaluateWpR4CasePreDispatch,
  parseWpR4StudySchedule,
  requireWpR4ApprovalBinding,
  resolveWpR4AccessToken,
  runWpR4QualificationStudy,
  wpR4FrozenCasesHash,
  wpR4MinutePacingWaitMs,
} from '../../src/qualification/wp-r4-study.js';

const actorId = 'learner-cp0';
const authorizationRef = 'approved-corpus-1';
const consent = { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' };

function createCorpus(overrides: Record<string, unknown> = {}) {
  let sequence = 0;
  const usdAccountingBasis = overrides.usdAccountingBasis ?? 'GENERATION_LEDGER';
  const makeManifest = (scope: 'COMPANION_ONLY' | 'OPERATOR_ONLY') => {
    const runId = randomUUID();
    const requestIds = { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] as [string, string], operator: randomUUID() };
    const manifest: Record<string, any> = { version: 1, runId, authorizationRef, actorId, mode: 'LIVE', scope, requestIds,
      usdAccountingBasis,
      limits: { maxPhysicalCalls: 12, maxOperatorCalls: 6, maxOperatorTools: 8,
        maxCompanionGenerationsPerTurn: scope === 'COMPANION_ONLY' ? 3 : 1 },
      allowance: { id: `child-${++sequence}`, maxPhysicalCalls: 12 } };
    if (scope === 'COMPANION_ONLY') {
      manifest.admissions = { conversation: { requestId: requestIds.conversationCreate, consent }, companion: [
        { requestId: requestIds.companion[0], expectedRevision: 1, text: 'Learn SQL' },
        { requestId: requestIds.companion[1], expectedRevision: 2, text: 'Explain that part' },
      ] };
    } else {
      manifest.operatorDialogue = { replies: [] };
      manifest.resources = { taskId: deriveAgentTaskId(actorId, requestIds.operator) };
      manifest.admissions = { operator: { requestId: requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent } };
    }
    return manifest;
  };
  const cases = [
    ...Array.from({ length: 5 }, (_, index) => ({ caseIds: [`C${index * 2 + 1}`, `C${index * 2 + 2}`], manifest: makeManifest('COMPANION_ONLY') })),
    ...Array.from({ length: 10 }, (_, index) => ({ caseIds: [`O${index + 1}`], manifest: makeManifest('OPERATOR_ONLY') })),
  ];
  return parseQualificationCorpus(JSON.stringify({ campaignId: randomUUID(), authorizationRef, actorId,
    expiresAt: new Date(Date.now() + 60_000).toISOString(), maxPhysicalCalls: 180,
    maxInputTokens: 100_000, maxOutputTokens: 20_000, maxUsdMicros: 1_000_000, usdAccountingBasis,
    cases, ...overrides }));
}

function summaryFor(manifest: any, outcome = 'SUCCESS', settlement = 'SETTLED', physicalCalls = 2) {
  return { runId: manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
    attemptIds: Array.from({ length: physicalCalls }, randomUUID), settlement, physicalCalls,
    inputTokens: physicalCalls ? 10 : 0, outputTokens: physicalCalls ? 2 : 0, usdMicros: physicalCalls ? 3 : 0,
    usdAccountingBasis: manifest.usdAccountingBasis, countCostUnreported: physicalCalls > 0,
    pendingOwnerOutcome: false, ownerEffectObserved: false, caseOutcome: outcome };
}

describe('qualification corpus', () => {
  it('binds the ordered DeepSeek cohort and stops on missing workflow or accounting proof', async () => {
    const now = Date.now();
    const original = createCorpus();
    const frozen = readFileSync(new URL('../../../learning-service/test/learning-operator/eval/v2/cases.json', import.meta.url));
    const fixtures = JSON.parse(frozen.toString()).cases as Array<{ id: string; prompt: string; learnerScript: Array<{ answer: string }> }>;
    const pinnedRoute = { model: 'deepseek-v4-flash', projectId: 'unit-account', profileVersion: `deepseek-v1@${'a'.repeat(32)}` };
    const pricing = { inputMicrosPerMillion: 1_250_000, outputMicrosPerMillion: 2_250_000 };
    const cases = ['G-001', 'G-004', 'G-008', 'G-012', 'G-039', 'G-042', 'T-004', 'T-009', 'T-011', 'T-012', 'T-019', 'T-020'].map(caseId => {
      const sample = createCorpus().cases[5].manifest;
      const fixture = fixtures.find(item => item.id === caseId)!;
      const refinement = caseId === 'T-004' ? 'Keep the grouping and aggregation foundations for a two-week beginner plan.'
        : caseId === 'T-011' ? 'Keep reusable Python modules and error handling for a two-week beginner plan.' : undefined;
      return { caseIds: [caseId], manifest: { ...sample, expiresAt: original.expiresAt, qualificationProvider: 'DEEPSEEK',
        noRetry: true, pinnedRoute, deepseekOperatorPricing: pricing, maxGenerateCalls: 4, maxDecisionInputTokens: 4_000,
        maxDecisionOutputTokens: 512, publicRoadmapIds: ['roadmap.sql'], allowance: { ...sample.allowance,
          maxInputTokens: 16_000, maxOutputTokens: 2_048, maxUsdMicros: 25_000 },
        operatorDialogue: { replies: fixture.learnerScript.map(({ answer }) => ({ requestId: randomUUID(), answer })),
          ...(refinement ? { changedGoal: { requestId: randomUUID(), text: refinement } } : {}) },
        admissions: { operator: { ...sample.admissions!.operator, goal: fixture.prompt, consent: { accepted: true,
          termsVersion: 'deepseek-authorized-processing-v1', profileVersion: pinnedRoute.profileVersion } } } } };
    });
    const corpus = parseQualificationCorpus(JSON.stringify({ ...original, cases }));
    const record = { version: 1, kind: 'DEEPSEEK_OPERATOR_PO_APPROVAL', status: 'APPROVED', approvedBy: 'PO',
      environment: 'development', ownerApply: false, authorizationRef, actorId, campaignId: corpus.campaignId,
      boundAt: new Date(now).toISOString(), expiresAt: corpus.expiresAt, pinnedRoute,
      corpusSha256: createHash('sha256').update(JSON.stringify(corpus)).digest('hex'),
      limits: { maxPhysicalCalls: corpus.maxPhysicalCalls, maxInputTokens: corpus.maxInputTokens,
        maxOutputTokens: corpus.maxOutputTokens, maxUsdMicros: corpus.maxUsdMicros, concurrency: 1 } };
    expect(requireQualificationCorpusApprovalBinding(corpus, JSON.stringify(record), now)).toMatchObject(record);
    expect(() => assertDeepSeekOperatorFixtures(corpus, frozen)).not.toThrow();
    const changedGoal = { ...cases[0], manifest: { ...cases[0].manifest, admissions: { operator: {
      ...cases[0].manifest.admissions.operator, goal: 'An unapproved goal',
    } } } };
    const tampered = parseQualificationCorpus(JSON.stringify({ ...original, cases: [changedGoal, ...cases.slice(1)] }));
    expect(() => assertDeepSeekOperatorFixtures(tampered, frozen)).toThrow('DEEPSEEK_OPERATOR_FIXTURE_MISMATCH');
    expect(() => requireQualificationCorpusApprovalBinding(corpus, JSON.stringify({ ...record, pinnedRoute: { ...pinnedRoute,
      projectId: 'other' } }), now)).toThrow('DEEPSEEK_OPERATOR_APPROVAL_BINDING_REQUIRED');
    expect(() => parseQualificationCorpus(JSON.stringify({ ...original, cases: [...cases].reverse() })))
      .toThrow('INVALID_AI_QUALIFICATION_CORPUS');
    const missingEvidence = vi.fn(async (manifest: QualificationCorpus['cases'][number]['manifest']) => ({ exitCode: 0,
      summary: { ...summaryFor(manifest, 'SUCCESS', 'SETTLED', 1), caseOutcome: 'SUCCESS' as const,
        settlement: 'SETTLED' as const, countCostUnreported: false } }));
    const stopped = await runQualificationCorpus(corpus, missingEvidence);
    expect(stopped).toMatchObject({ status: 'STOPPED', stopReason: 'DEEPSEEK_OPERATOR_EVIDENCE_INCOMPLETE' });
    expect(stopped.cases).toHaveLength(12);
    expect(stopped.cases.slice(1).every(result => result.status === 'NOT_RUN_AFTER_STOP')).toBe(true);
    expect(missingEvidence).toHaveBeenCalledExactlyOnceWith(corpus.cases[0].manifest, expect.any(AbortSignal), undefined);
  });

  it('rejects an AI child database URL mismatch before any corpus child can launch', () => {
    const target = { service: 'ai', connectionString: 'postgresql://verified-target/neondb' };
    const launched: string[] = [];
    expect(() => {
      assertQualificationAiRuntimeTarget(target, { DATABASE_URL_AI: 'postgresql://different-target/neondb' });
      launched.push('child');
    }).toThrow('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
    expect(launched).toEqual([]);
    expect(() => assertQualificationAiRuntimeTarget(target, { DATABASE_URL_AI: target.connectionString })).not.toThrow();
  });

  it('rejects a live Prisma database identity that differs from the verified Development target', () => {
    const target = { service: 'ai', connectionString: 'postgresql://verified-target/neondb', database: 'neondb', schema: 'public' };
    expect(() => assertQualificationAiDatabaseIdentity(target, { database: 'neondb', schema: 'public' })).not.toThrow();
    expect(() => assertQualificationAiDatabaseIdentity(target, { database: 'other', schema: 'public' }))
      .toThrow('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
    expect(() => assertQualificationAiDatabaseIdentity(target, undefined)).toThrow('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
  });

  it('fails closed for --corpus until an approved G-L record can be bound to its locator', () => {
    expect(requireQualificationCorpusApprovalBinding).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
  });

  it('binds a complete corpus only to its exact finite MP-hotfix approval record', () => {
    const now = Date.now();
    const corpus = createCorpus({ usdAccountingBasis: 'ALL_PHASES', expiresAt: new Date(now + 45 * 60_000).toISOString(),
      maxPhysicalCalls: 48, maxInputTokens: 1_008_000, maxOutputTokens: 126_000, maxUsdMicros: 750 });
    const boundAt = new Date(now).toISOString();
    const route = { model: 'inclusionai/ling-3.2-flash:free', profileVersion: 'ling-zdr-v1',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'approved-account',
      quotaWindow: { id: 'mp-hotfix-window', basis: 'LOCAL_ALLOWANCE', startAt: boundAt, endAt: corpus.expiresAt,
        snapshotAt: boundAt, requestsUsed: 0, requestsRemaining: 36, limit: 36 },
      providerCallLimits: { geminiCountTokensCalls: 6, geminiGenerateCalls: 6, openRouterGenerateCalls: 36 } };
    const boundCorpus = { ...corpus, cases: corpus.cases.map((entry, index) => ({ ...entry, manifest: { ...entry.manifest,
      openRouterRoute: route, expiresAt: corpus.expiresAt,
      ...(index === 0 ? { qualificationProvider: 'GEMINI' as const,
        pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'approved-project', profileVersion: 'gemini-profile-v1' } } : {}),
      ...(index === 1 ? { qualificationProvider: 'OPENROUTER' as const } : {}),
    } })) } as unknown as QualificationCorpus;
    const record = { version: 1, kind: 'MULTI_PROVIDER_HOTFIX_PO_APPROVAL', status: 'APPROVED', approvedBy: 'PO',
      authorizationRef: boundCorpus.authorizationRef, campaignId: boundCorpus.campaignId, actorId: boundCorpus.actorId,
      environment: 'development', ownerApply: false, model: 'inclusionai/ling-3.2-flash:free', endpointTag: 'antdigital/fp8',
      accountAlias: 'approved-account', profileVersion: 'ling-zdr-v1', dataCollection: 'deny', zeroDataRetention: true,
      approvedAt: new Date(now - 1000).toISOString(), boundAt, expiresAt: boundCorpus.expiresAt,
      corpusSha256: createHash('sha256').update(JSON.stringify(boundCorpus), 'utf8').digest('hex'),
      limits: { maxPhysicalCalls: 48, maxInputTokens: 1_008_000, maxOutputTokens: 126_000, maxGeminiUsdMicros: 750,
        maxOpenRouterUsdMicros: 0, maxGeminiCountTokensCalls: 6, maxGeminiGenerateCalls: 6, maxOpenRouterGenerateCalls: 36,
        maxDecisionInputTokens: 24_000, maxDecisionOutputTokens: 3_000, maxWindowMs: 45 * 60_000, concurrency: 1 },
    };
    expect(requireQualificationCorpusApprovalBinding(boundCorpus, JSON.stringify(record), now)).toMatchObject(record);
    expect(() => requireQualificationCorpusApprovalBinding(boundCorpus, JSON.stringify({ ...record, corpusSha256: '0'.repeat(64) }), now))
      .toThrow('G_L_APPROVAL_BINDING_REQUIRED');
    expect(() => requireQualificationCorpusApprovalBinding(boundCorpus, JSON.stringify({ ...record,
      limits: { ...record.limits, maxOpenRouterGenerateCalls: 37 } }), now)).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
    expect(() => requireQualificationCorpusApprovalBinding(boundCorpus, JSON.stringify(record), Date.parse(boundCorpus.expiresAt)))
      .toThrow('G_L_APPROVAL_BINDING_REQUIRED');
    expect(() => requireQualificationCorpusApprovalBinding(corpus, JSON.stringify(record), now))
      .toThrow('G_L_APPROVAL_BINDING_REQUIRED');
    const routeLessCorpus = { ...boundCorpus, cases: boundCorpus.cases.map((entry, index) => index === 9
      ? { ...entry, manifest: { ...entry.manifest, openRouterRoute: undefined } } : entry) } as unknown as QualificationCorpus;
    expect(() => requireQualificationCorpusApprovalBinding(routeLessCorpus, JSON.stringify({ ...record,
      corpusSha256: createHash('sha256').update(JSON.stringify(routeLessCorpus), 'utf8').digest('hex') }), now))
      .toThrow('G_L_APPROVAL_BINDING_REQUIRED');
  });

  it('returns exit zero for conclusively settled functional failures without relabeling them successful', () => {
    const manifest = createCorpus().cases[0].manifest;
    const functionalFailure = summaryFor(manifest, 'FUNCTIONAL_FAIL');
    expect(qualificationCaseExitCode(1, functionalFailure)).toBe(0);
    expect(functionalFailure.caseOutcome).toBe('FUNCTIONAL_FAIL');
    expect(qualificationCaseExitCode(1, { ...functionalFailure, settlement: 'UNRESOLVED' })).toBe(1);
    expect(qualificationCaseExitCode(1, { ...functionalFailure, pendingOwnerOutcome: true })).toBe(1);
    expect(qualificationCaseExitCode(1, { ...functionalFailure, usdMicros: null })).toBe(1);
    expect(qualificationCaseExitCode(1, summaryFor(manifest, 'SUCCESS'))).toBe(1);
  });

  it('fails qualification exit when bounded admission shutdown does not drain', () => {
    const manifest = createCorpus().cases[0].manifest;
    expect(qualificationCaseExitCode(0, summaryFor(manifest, 'SUCCESS'), false, true)).toBe(1);
    expect(qualificationCaseExitCode(0, summaryFor(manifest, 'FUNCTIONAL_FAIL'), false, true)).toBe(1);
  });

  it('keeps a successful backup result functional while leaving retained source accounting unresolved', () => {
    const manifest = createCorpus().cases[0].manifest;
    const sourceRequestId = randomUUID();
    const activeBackupRequestId = randomUUID();
    const summary = { ...summaryFor(manifest, 'SUCCESS', 'UNRESOLVED', 3),
      requestIds: [sourceRequestId, activeBackupRequestId], inputTokens: null, outputTokens: null, usdMicros: null,
      countCostUnreported: true, retainedUnknownRequestIds: [sourceRequestId], activeBackupRequestId };

    expect(parseQualificationCaseSummary(summary)).toMatchObject({ caseOutcome: 'SUCCESS', settlement: 'UNRESOLVED',
      retainedUnknownRequestIds: [sourceRequestId], activeBackupRequestId });
    expect(qualificationCaseExitCode(0, summary)).toBe(1);
    expect(() => parseQualificationCaseSummary({ ...summary, retainedUnknownRequestIds: [randomUUID()] }))
      .toThrow('INVALID_AI_QUALIFICATION_CASE_SUMMARY');
    expect(() => parseQualificationCaseSummary({ ...summary, activeBackupRequestId: sourceRequestId }))
      .toThrow('INVALID_AI_QUALIFICATION_CASE_SUMMARY');
  });

  it('validates the frozen five Companion pairs and ten Operator dialogues before execution', () => {
    const corpus = createCorpus();
    expect(createCorpus({ maxPhysicalCalls: 1_000 }).maxPhysicalCalls).toBe(1_000);
    expect(corpus.cases.map(entry => entry.caseIds)).toEqual([
      ['C1', 'C2'], ['C3', 'C4'], ['C5', 'C6'], ['C7', 'C8'], ['C9', 'C10'],
      ['O1'], ['O2'], ['O3'], ['O4'], ['O5'], ['O6'], ['O7'], ['O8'], ['O9'], ['O10'],
    ]);
    const invalid = createCorpus();
    const cases = [...invalid.cases];
    [cases[0], cases[1]] = [cases[1], cases[0]];
    expect(() => parseQualificationCorpus(JSON.stringify({ ...invalid, cases }))).toThrow('INVALID_AI_QUALIFICATION_CORPUS');
  });

  it('defaults USD accounting to ALL_PHASES and requires every child to carry the same basis', () => {
    const normalized = createCorpus();
    const raw = { ...normalized, usdAccountingBasis: undefined, cases: normalized.cases.map(entry => ({ ...entry,
      manifest: { ...entry.manifest, usdAccountingBasis: 'ALL_PHASES' } })) };
    expect(parseQualificationCorpus(JSON.stringify(raw)).usdAccountingBasis).toBe('ALL_PHASES');
  });

  it('binds corpus, child and summary to one explicit USD accounting basis', async () => {
    const invalid = createCorpus();
    const cases = invalid.cases.map((entry, index) => index === 4
      ? { ...entry, manifest: { ...entry.manifest, usdAccountingBasis: 'ALL_PHASES' } } : entry);
    expect(() => parseQualificationCorpus(JSON.stringify({ ...invalid, cases })))
      .toThrow('INVALID_AI_QUALIFICATION_CORPUS');

    const corpus = createCorpus({ usdAccountingBasis: 'ALL_PHASES' });
    const missingCountCost = await runQualificationCorpus(corpus, async manifest => ({ exitCode: 0,
      summary: { ...summaryFor(manifest), usdAccountingBasis: 'ALL_PHASES', usdMicros: null, countCostUnreported: true } }));
    expect(missingCountCost).toMatchObject({ status: 'STOPPED', stopReason: 'ACCOUNTING_SNAPSHOT_INCOMPLETE', usdMicros: null });
  });

  it('runs a settled successful case before launching the next one and aggregates exact IDs once', async () => {
    const corpus = createCorpus();
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest) };
    });
    expect(launched).toHaveLength(15);
    expect(result).toMatchObject({ status: 'COMPLETED' });
    expect(result).toMatchObject({ physicalCalls: 30, inputTokens: 150, outputTokens: 30, usdMicros: 45 });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS' });
  });

  it('carries each child shared-budget snapshot into the next case without resetting provider usage', async () => {
    const corpus = createCorpus({ usdAccountingBasis: 'ALL_PHASES' });
    const first = { calls: 2, countTokensCalls: 1, generateCalls: 1, inputTokens: 10, outputTokens: 2, usdMicros: 3,
      reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, seenRequestPhases: ['first:COUNT_TOKENS', 'first:GENERATE'],
      windowDeadlineMs: Date.parse(corpus.expiresAt),
      providerPhaseCalls: { geminiCountTokensCalls: 1, geminiGenerateCalls: 1, openRouterGenerateCalls: 0 }, openRouterCostAnomaly: false };
    const second = { ...first, calls: 4, countTokensCalls: 2, generateCalls: 2, inputTokens: 20, outputTokens: 4, usdMicros: 6,
      seenRequestPhases: [...first.seenRequestPhases, 'second:COUNT_TOKENS', 'second:GENERATE'],
      providerPhaseCalls: { geminiCountTokensCalls: 2, geminiGenerateCalls: 2, openRouterGenerateCalls: 0 } };
    const observed: unknown[] = [];
    const result = await runQualificationCorpus(corpus, async (_manifest, _signal, previousSnapshot) => {
      observed.push(previousSnapshot);
      const snapshot = observed.length === 1 ? first : second;
      return { exitCode: 0, summary: { ...summaryFor(_manifest), countCostUnreported: false }, budgetSnapshot: snapshot };
    });
    expect(result, JSON.stringify(result)).toMatchObject({ status: 'COMPLETED' });
    expect(observed[0]).toBeUndefined();
    expect(observed).toHaveLength(15);
    expect(observed[1]).toEqual(first);
  });

  it('keeps later child absolute limits above cumulative usage while enforcing the corpus ceiling', async () => {
    const corpus = createCorpus({ usdAccountingBasis: 'ALL_PHASES', maxPhysicalCalls: 48 });
    let calls = 0;
    let phaseCount = 0;
    let phaseGenerate = 0;
    let cumulativeInput = 0;
    let cumulativeOutput = 0;
    let cumulativeUsd = 0;
    const seenRequestPhases: string[] = [];
    const childLimits: number[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      childLimits.push(manifest.allowance!.maxPhysicalCalls);
      calls += 4;
      phaseCount += 2;
      phaseGenerate += 2;
      cumulativeInput += 10;
      cumulativeOutput += 2;
      cumulativeUsd += 3;
      seenRequestPhases.push(`r${calls}:COUNT_TOKENS`, `r${calls}:GENERATE`);
      return { exitCode: 0, summary: { ...summaryFor(manifest, 'SUCCESS', 'SETTLED', 4), countCostUnreported: false },
        budgetSnapshot: { calls, countTokensCalls: phaseCount, generateCalls: phaseGenerate, inputTokens: cumulativeInput,
          outputTokens: cumulativeOutput, usdMicros: cumulativeUsd, reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 },
          seenRequestPhases: [...seenRequestPhases], providerPhaseCalls: { geminiCountTokensCalls: phaseCount,
            geminiGenerateCalls: phaseGenerate, openRouterGenerateCalls: 0 }, openRouterCostAnomaly: false } };
    });
    expect(childLimits[0]).toBe(12);
    expect(childLimits[9]).toBe(48);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'CAMPAIGN_CAP_INSUFFICIENT', physicalCalls: 48 });
  });

  it('continues only an explicitly allowed settled functional failure and reports it separately', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, launched.length === 1 ? 'FUNCTIONAL_FAIL' : 'SUCCESS') };
    });
    expect(launched).toHaveLength(15);
    expect(result.status).toBe('COMPLETED_WITH_FAILURES');
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'FUNCTIONAL_FAIL' });
  });

  it('stops after a NOT_SENT functional failure even when settled failures may continue', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, 'FUNCTIONAL_FAIL', 'NOT_SENT', 0) };
    });
    expect(launched).toHaveLength(1);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'FUNCTIONAL_FAILURE_NOT_SETTLED' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'FUNCTIONAL_FAIL' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('continues a settled provider-unavailable case only under its explicit corpus policy', async () => {
    const corpus = createCorpus({ continueOnProviderUnavailable: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, launched.length === 1 ? 'PROVIDER_UNAVAILABLE' : 'SUCCESS') };
    });
    expect(launched).toHaveLength(15);
    expect(result.status).toBe('COMPLETED_WITH_FAILURES');
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'PROVIDER_UNAVAILABLE' });
  });

  it('stops after a settled functional failure unless the corpus explicitly allows continuation', async () => {
    const corpus = createCorpus();
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, 'FUNCTIONAL_FAIL') };
    });
    expect(launched).toHaveLength(1);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'SETTLED_FUNCTIONAL_FAILURE' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'FUNCTIONAL_FAIL' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('never continues an unresolved central request even when both attempts were settled and failures may continue', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      const unresolvedC4 = launched.length === 2;
      return { exitCode: unresolvedC4 ? 1 : 0, summary: summaryFor(manifest,
        unresolvedC4 ? 'HARNESS_FAILURE' : 'SUCCESS', unresolvedC4 ? 'UNRESOLVED' : 'SETTLED') };
    });
    expect(launched).toHaveLength(2);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'ACCOUNTING_UNRESOLVED' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'HARNESS_FAILURE' });
    expect(result.cases[2]).toMatchObject({ caseIds: ['C5', 'C6'], status: 'NOT_RUN_AFTER_STOP' });
    expect(result.cases[5]).toMatchObject({ caseIds: ['O1'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('bounds each child by campaign remainder and stops before a case cannot run its minimum stages', async () => {
    const corpus = createCorpus({ maxPhysicalCalls: 4 });
    const launched: any[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest);
      return { exitCode: 0, summary: summaryFor(manifest, 'SUCCESS', 'SETTLED', 4) };
    });
    expect(launched).toHaveLength(1);
    expect(launched[0].limits.maxPhysicalCalls).toBe(4);
    expect(launched[0].allowance).toMatchObject({ maxPhysicalCalls: 4, maxInputTokens: 100_000,
      maxOutputTokens: 20_000, maxUsdMicros: 1_000_000 });
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'CAMPAIGN_CAP_INSUFFICIENT' });
  });

  it('stops on child process loss or a summary whose run identity does not match', async () => {
    const corpus = createCorpus();
    const lost = await runQualificationCorpus(corpus, async () => ({ exitCode: null }));
    expect(lost).toMatchObject({ status: 'STOPPED', stopReason: 'CHILD_PROCESS_LOST', physicalCalls: null,
      inputTokens: null, outputTokens: null, usdMicros: null });
    const mismatched = await runQualificationCorpus(corpus, async manifest => ({ exitCode: 0,
      summary: summaryFor({ ...manifest, runId: randomUUID() }) }));
    expect(mismatched).toMatchObject({ status: 'STOPPED', stopReason: 'SUMMARY_IDENTITY_MISMATCH' });
  });

  it('stops on a parent abort between children without restarting or launching another case', async () => {
    const corpus = createCorpus();
    const controller = new AbortController();
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      controller.abort();
      return { exitCode: 0, summary: summaryFor(manifest) };
    }, controller.signal);
    expect(launched).toHaveLength(1);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'PARENT_ABORTED' });
    expect(result.cases.filter(entry => entry.caseIds.join(',') === 'C1,C2')).toHaveLength(1);
  });

  it('lets an active child complete its graceful summary drain after abort', async () => {
    const corpus = createCorpus();
    const controller = new AbortController();
    const result = await runQualificationCorpus(corpus, async (manifest, signal) => {
      const summary = summaryFor(manifest);
      const line = JSON.stringify({ event: 'CASE_SUMMARY', ...summary });
      const helperUrl = new URL('../../src/qualification/stage-protocol.ts', import.meta.url).href;
      const readyDir = await mkdtemp(path.join(tmpdir(), 'nexedu-qualification-ready-'));
      const readyPath = path.join(readyDir, 'ready');
      const script = `import { writeFileSync } from 'node:fs';
        import { onQualificationParentDisconnect } from ${JSON.stringify(helperUrl)}; let finishing = false;
        const finish = () => { if (finishing) return; finishing = true; setTimeout(() => { process.stdout.write(${JSON.stringify(`${line}\n`)}); process.exit(0); }, 100); };
        process.on('SIGTERM', finish); onQualificationParentDisconnect(finish);
        writeFileSync(${JSON.stringify(readyPath)}, 'ready');
        setInterval(() => {}, 1000);`;
      const child = runQualificationChildProcess(process.execPath, ['-e', script], manifest, signal, process.env, 2_000);
      try {
        await vi.waitFor(async () => expect(await readFile(readyPath, 'utf8')).toBe('ready'), { timeout: 5_000 });
        controller.abort();
        return await child;
      } finally {
        controller.abort();
        await child;
        await rm(readyDir, { recursive: true, force: true });
      }
    }, controller.signal);

    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'PARENT_ABORTED' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS', summary: { runId: corpus.cases[0].manifest.runId } });
    expect(result.cases.filter(entry => entry.caseIds.join(',') === 'C1,C2')).toHaveLength(1);
  }, 10_000);

  it('parses a typed shared budget snapshot emitted after the case summary', async () => {
    const manifest: any = createCorpus().cases[0].manifest;
    manifest.openRouterRoute = {};
    const summary = summaryFor(manifest);
    const budgetSnapshot = { calls: 2, countTokensCalls: 1, generateCalls: 1, inputTokens: 25, outputTokens: 5, usdMicros: 0,
      reserved: { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, seenRequestPhases: ['req:GENERATE'],
      windowDeadlineMs: Date.now() + 60_000,
      providerPhaseCalls: { geminiCountTokensCalls: 1, geminiGenerateCalls: 1, openRouterGenerateCalls: 0 },
      openRouterCostAnomaly: false };
    const events = [JSON.stringify({ event: 'CASE_SUMMARY', ...summary }),
      JSON.stringify({ event: 'BUDGET_SNAPSHOT', snapshot: budgetSnapshot })].join('\n');
    const script = `process.stdout.write(${JSON.stringify(`${events}\n`)})`;

    await expect(runQualificationChildProcess(process.execPath, ['-e', script], manifest))
      .resolves.toMatchObject({ summary, budgetSnapshot });
  });

  it('does not append an already summarized case twice when expiry occurs before the next launch', async () => {
    const corpus = createCorpus({ expiresAt: new Date(Date.now() + 120).toISOString() });
    const result = await runQualificationCorpus(corpus, async manifest => {
      await new Promise(resolve => setTimeout(resolve, 160));
      return { exitCode: 0, summary: summaryFor(manifest) };
    });
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'AUTHORIZATION_EXPIRED' });
    expect(result.cases.filter(entry => entry.caseIds.join(',') === 'C1,C2')).toHaveLength(1);
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('aborts an active child at campaign expiry and records the interrupted case as unresolved', async () => {
    const corpus = createCorpus({ expiresAt: new Date(Date.now() + 150).toISOString() });
    let sawAbort = false;
    const result = await runQualificationCorpus(corpus, (_manifest, signal) => new Promise(resolve => {
      const fallback = setTimeout(() => resolve({ exitCode: null }), 1_000);
      signal?.addEventListener('abort', () => { clearTimeout(fallback); sawAbort = true; resolve({ exitCode: null }); }, { once: true });
    }));
    expect(sawAbort).toBe(true);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'AUTHORIZATION_EXPIRED', physicalCalls: null });
    expect(result.cases[0].status).toBe('HARNESS_FAILURE');
    expect(result.cases[1].status).toBe('NOT_RUN_AFTER_STOP');
  });

  it('uses a real local child process and never launches C5 or O1 after the settled-attempt C4 UNKNOWN summary', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      const index = corpus.cases.findIndex(entry => entry.manifest.runId === manifest.runId);
      launched.push(corpus.cases[index].caseIds[0]);
      const stoppedAtC4 = index === 1;
      const summary = summaryFor(manifest, stoppedAtC4 ? 'HARNESS_FAILURE' : 'SUCCESS',
        stoppedAtC4 ? 'UNRESOLVED' : 'SETTLED');
      const line = JSON.stringify({ event: 'CASE_SUMMARY', ...summary });
      const script = `process.stdout.write(${JSON.stringify(`${line}\n`)}); process.exitCode = ${stoppedAtC4 ? 1 : 0};`;
      return runQualificationChildProcess(process.execPath, ['-e', script], manifest);
    });
    expect(launched).toEqual(['C1', 'C3']);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'ACCOUNTING_UNRESOLVED' });
    expect(result.cases.find(entry => entry.caseIds[0] === 'C5')?.status).toBe('NOT_RUN_AFTER_STOP');
    expect(result.cases.find(entry => entry.caseIds[0] === 'O1')?.status).toBe('NOT_RUN_AFTER_STOP');
  });

  it('stops an active child when only its supervisor process is terminated', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'ai-qualification-parent-loss-'));
    const counterPath = path.join(directory, 'decisions.txt');
    const stoppedPath = path.join(directory, 'stopped.txt');
    const exitedPath = path.join(directory, 'exited.txt');
    const connectedPath = path.join(directory, 'connected.txt');
    const heartbeatPath = path.join(directory, 'parent.heartbeat');
    const pidPath = path.join(directory, 'child-pid.txt');
    const helperUrl = new URL('../../src/qualification/stage-protocol.ts', import.meta.url).href;
    const childCode = `import { onQualificationParentDisconnect } from ${JSON.stringify(helperUrl)};
      import { writeFileSync } from 'node:fs';
      writeFileSync(${JSON.stringify(connectedPath)}, String(Boolean(process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE)));
      let decisions = 0;
      const timer = setInterval(() => { decisions++; writeFileSync(${JSON.stringify(counterPath)}, String(decisions)); }, 25);
      onQualificationParentDisconnect(() => { clearInterval(timer); writeFileSync(${JSON.stringify(stoppedPath)}, String(decisions)); process.exit(0); });
      process.on('exit', () => writeFileSync(${JSON.stringify(exitedPath)}, String(decisions)));`;
    const supervisorCode = `import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
      let heartbeatSequence = 0;
      writeFileSync(${JSON.stringify(heartbeatPath)}, '0'.repeat(16));
      const child = spawn(process.execPath, ['--input-type=module', '-e', ${JSON.stringify(childCode)}],
        { detached: true, stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true,
          env: { ...process.env, NEXEDU_AI_QUALIFICATION_PARENT_PID: String(process.pid),
            NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE: ${JSON.stringify(heartbeatPath)} } });
      writeFileSync(${JSON.stringify(pidPath)}, String(child.pid));
      setInterval(() => writeFileSync(${JSON.stringify(heartbeatPath)}, String(++heartbeatSequence).padStart(16, '0'), { flag: 'r+' }), 250);
      setInterval(() => {}, 1000);`;
    const supervisor = spawn(process.execPath, ['--input-type=module', '-e', supervisorCode],
      { stdio: 'inherit', windowsHide: true });
    const supervisorExit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(resolve =>
      supervisor.once('exit', (code, signal) => resolve({ code, signal })));
    const waitUntil = async (predicate: () => Promise<boolean>, timeoutMs = 5_000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await predicate()) return true;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      return false;
    };
    try {
      expect(await waitUntil(async () => Number(await readFile(counterPath, 'utf8').catch(() => '0')) >= 1)).toBe(true);
      expect(await readFile(connectedPath, 'utf8')).toBe('true');
      await new Promise(resolve => setTimeout(resolve, 2_250));
      expect(await readFile(stoppedPath, 'utf8').catch(() => '')).toBe('');
      supervisor.kill('SIGKILL');
      const exit = await Promise.race([supervisorExit, new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 5_000))]);
      expect(exit).toBeDefined();
      const exited = await waitUntil(async () => Boolean(await readFile(exitedPath, 'utf8').catch(() => '')), 5_000);
      expect(exited, JSON.stringify(exit)).toBe(true);
      const countAtStop = await readFile(stoppedPath, 'utf8');
      await new Promise(resolve => setTimeout(resolve, 100));
      expect(await readFile(counterPath, 'utf8')).toBe(countAtStop);
      expect(await readFile(exitedPath, 'utf8')).toBe(countAtStop);
    } finally {
      supervisor.kill('SIGTERM');
      const childPid = Number(await readFile(pidPath, 'utf8').catch(() => '0'));
      if (childPid > 0 && !await readFile(exitedPath, 'utf8').catch(() => '')) {
        try { process.kill(childPid, 'SIGTERM'); } catch { /* The child already exited. */ }
      }
      await rm(directory, { recursive: true, force: true });
    }
  }, 15_000);

  describe('WP-R4 frozen 8 cases, 32 interleaved cells, pre-dispatch UNINSTANTIABLE, and stop vs episode-failure', () => {
    const loadCanonicalSnapshot = () => {
      const corpusPath = path.resolve(process.cwd(), '../../data/generated/CANONICAL-CORPUS.json');
      const dataset = JSON.parse(readFileSync(corpusPath, 'utf8'));
      return { dataset, snapshotVersion: 'canonical-20261023' };
    };

    const sha = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

    it('freezes exact 8 Vietnamese cases, SHA256 hashes, oracle actions, canonical fixture identities, and precommitted 32-cell schedule', () => {
      expect(WP_R4_CASE_IDS).toEqual(['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B']);
      expect(WP_R4_FROZEN_CASES.map(entry => entry.caseId)).toEqual(WP_R4_CASE_IDS);
      for (const entry of WP_R4_FROZEN_CASES) {
        expect(entry.goalSha256).toBe(sha(entry.goal));
        if (entry.clarificationReply !== undefined) {
          expect(entry.clarificationReplySha256).toBe(sha(entry.clarificationReply));
        }
      }

      const snapshot = loadCanonicalSnapshot();
      const preDispatch = WP_R4_FROZEN_CASES.flatMap(caseSpec =>
        (['B0', 'P', 'Q', 'PQ'] as const).map(arm => ({
          caseId: caseSpec.caseId,
          arm,
          evalResult: evaluateWpR4CasePreDispatch({
            caseSpec,
            arm,
            catalogSnapshot: snapshot,
            offeredToolNames: ['preview_skills', 'ask_user'],
          }),
        })),
      );

      // Pair 2B cannot expose model-visible full Skill item evidence in any arm -> UNINSTANTIABLE before dispatch.
      const cells2B = preDispatch.filter(row => row.caseId === '2B');
      expect(cells2B.every(row =>
        row.evalResult.status === 'UNINSTANTIABLE'
        && row.evalResult.reason === 'INSUFFICIENT_SUPPORTED_EVIDENCE_PATH')).toBe(true);

      // Pair 2A keeps roadmap.sql read_skill inside compactOperatorCheckpoint.observations.slice(-2) -> INSTANTIABLE.
      const cells2A = preDispatch.filter(row => row.caseId === '2A');
      expect(cells2A.every(row => row.evalResult.status === 'INSTANTIABLE')).toBe(true);

      // Pair 4B hits deterministic catalog miss -> NOT_DISPATCHED (0 calls, NO_MATCHING_SKILL).
      const cells4B = preDispatch.filter(row => row.caseId === '4B');
      expect(cells4B.every(row =>
        row.evalResult.status === 'NOT_DISPATCHED' && row.evalResult.reason === 'NO_MATCHING_SKILL')).toBe(true);

      // Interleaved 32-cell schedule (8 per arm, 36 max decisions, fresh manifest + unique requestIds per cell).
      const schedule = buildWpR4StudySchedule({
        campaignId: randomUUID(),
        authorizationRef: 'wp-r4-pilot-pending',
        actorId: 'nexedu-canonical-student-free',
        expiresAt: new Date(Date.now() + 45 * 60_000).toISOString(),
        pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' },
        catalogSnapshot: snapshot,
      });

      expect(schedule.cells).toHaveLength(32);
      expect(schedule.maxModelDecisions).toBe(36);
      expect(schedule.limits).toMatchObject({
        maxPhysicalCalls: 72,
        maxCountTokensCalls: 36,
        maxGenerateCalls: 36,
        maxOperatorCalls: 2,
        maxOperatorTools: 8,
        maxDecisionInputTokens: 5_000,
        maxDecisionOutputTokens: 1_000,
        maxInputTokens: 180_000,
        maxOutputTokens: 36_000,
        maxUsdMicros: 1_000_000,
        maxWindowMs: 45 * 60_000,
        usdAccountingBasis: 'ALL_PHASES',
        freeTierOnly: true,
        noRetry: true,
        ownerApply: false,
      });
      for (const arm of ['B0', 'P', 'Q', 'PQ'] as const) {
        expect(schedule.cells.filter(cell => cell.arm === arm)).toHaveLength(8);
      }
      const uniqueRunIds = new Set(schedule.cells.map(cell => cell.manifest.runId));
      const uniqueOperatorRequestIds = new Set(schedule.cells.map(cell => cell.manifest.requestIds.operator));
      expect(uniqueRunIds.size).toBe(32);
      expect(uniqueOperatorRequestIds.size).toBe(32);
      // Deterministically interleaved: not trivially grouped into 8 consecutive identical-arm blocks.
      const armSequence = schedule.cells.map(cell => cell.arm);
      expect(new Set(armSequence.slice(0, 4)).size).toBe(4);
    });

    it('keeps UNINSTANTIABLE (2B) & NOT_DISPATCHED (4B) in 32-cell denominator, continues settled episode failures, and stops on UNKNOWN/drift/reuse', async () => {
      const snapshot = loadCanonicalSnapshot();
      const baseSchedule = buildWpR4StudySchedule({
        campaignId: randomUUID(),
        authorizationRef: 'wp-r4-pilot-pending',
        actorId: 'nexedu-canonical-student-free',
        expiresAt: new Date(Date.now() + 45 * 60_000).toISOString(),
        pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' },
        catalogSnapshot: snapshot,
      });

      const dispatchedCells: string[] = [];
      let failedOne = false;
      const completed = await runWpR4QualificationStudy(baseSchedule, async (cell, budgetSnapshot) => {
        dispatchedCells.push(`${cell.caseSpec.caseId}:${cell.arm}`);
        expect(budgetSnapshot.calls).toBeLessThanOrEqual(72);
        const failThis = !failedOne;
        failedOne = true;
        const maxDec = cell.caseSpec.maxDecisions;
        const physical = maxDec * 2;
        return {
          exitCode: 0,
          summary: {
            runId: cell.manifest.runId,
            jobIds: [randomUUID()],
            requestIds: Array.from({ length: maxDec }, () => randomUUID()),
            attemptIds: Array.from({ length: physical }, () => randomUUID()),
            settlement: 'SETTLED',
            physicalCalls: physical,
            countTokensCalls: maxDec,
            generateCalls: maxDec,
            inputTokens: maxDec * 400,
            outputTokens: maxDec * 90,
            usdMicros: 0,
            usdAccountingBasis: 'ALL_PHASES',
            countCostUnreported: false,
            pendingOwnerOutcome: false,
            ownerEffectObserved: false,
            pinnedRoute: baseSchedule.pinnedRoute,
            guardBreach: false,
            caseOutcome: failThis ? 'FUNCTIONAL_FAIL' : 'SUCCESS',
            draftCancelled: failThis,
          },
        };
      });

      // 32 scheduled: 4 UNINSTANTIABLE (2B) + 4 NOT_DISPATCHED (4B) = 24 dispatched.
      expect(dispatchedCells).toHaveLength(24);
      expect(completed.status).toBe('COMPLETED_WITH_FAILURES');
      expect(completed.cells).toHaveLength(32);
      expect(completed.counts).toEqual({
        scheduled: 32,
        instantiated: 28,
        dispatched: 24,
        uninstantiable: 4,
        notDispatched: 4,
        functionalFail: 1,
        success: 23,
      });
      expect(completed.physicalCalls).toBeLessThanOrEqual(72);

      // Immediate hard stop on UNKNOWN / route drift / reused request ID.
      const reusedReqId = randomUUID();
      const stoppedUnknown = await runWpR4QualificationStudy(baseSchedule, async cell => ({
        exitCode: 1,
        summary: {
          runId: cell.manifest.runId,
          jobIds: [randomUUID()],
          requestIds: [reusedReqId],
          attemptIds: [randomUUID(), randomUUID()],
          settlement: 'UNRESOLVED',
          physicalCalls: 2,
          countTokensCalls: 1,
          generateCalls: 1,
          inputTokens: 300,
          outputTokens: 50,
          usdMicros: 0,
          usdAccountingBasis: 'ALL_PHASES',
          countCostUnreported: false,
          pendingOwnerOutcome: false,
          ownerEffectObserved: false,
          pinnedRoute: baseSchedule.pinnedRoute,
          guardBreach: false,
          caseOutcome: 'HARNESS_FAILURE',
        },
      }));
      expect(stoppedUnknown.status).toBe('STOPPED');
      expect(stoppedUnknown.stopReason).toBe('ACCOUNTING_UNRESOLVED');
      expect(stoppedUnknown.cells.some(row => row.status === 'NOT_RUN_AFTER_STOP')).toBe(true);

      const stoppedDrift = await runWpR4QualificationStudy(baseSchedule, async cell => ({
        exitCode: 0,
        summary: {
          runId: cell.manifest.runId,
          jobIds: [randomUUID()],
          requestIds: [randomUUID()],
          attemptIds: [randomUUID(), randomUUID()],
          settlement: 'SETTLED',
          physicalCalls: 2,
          countTokensCalls: 1,
          generateCalls: 1,
          inputTokens: 300,
          outputTokens: 50,
          usdMicros: 0,
          usdAccountingBasis: 'ALL_PHASES',
          countCostUnreported: false,
          pendingOwnerOutcome: false,
          ownerEffectObserved: false,
          pinnedRoute: { ...baseSchedule.pinnedRoute, model: 'gemini-3.8-flash' },
          guardBreach: false,
          caseOutcome: 'SUCCESS',
        },
      }));
      expect(stoppedDrift.status).toBe('STOPPED');
      expect(stoppedDrift.stopReason).toBe('ROUTE_DRIFT');

      // Reused request ID, guard breach, owner effect, and 45-minute window expiry each trigger immediate STOP.
      const reusedSeen = randomUUID();
      let reuseTurn = 0;
      const stoppedReuse = await runWpR4QualificationStudy(baseSchedule, async cell => ({
        exitCode: 0,
        summary: {
          runId: cell.manifest.runId,
          jobIds: [randomUUID()],
          requestIds: [++reuseTurn <= 2 ? reusedSeen : randomUUID()],
          attemptIds: [randomUUID(), randomUUID()],
          settlement: 'SETTLED',
          physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
          inputTokens: 300, outputTokens: 50, usdMicros: 0,
          usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
          pendingOwnerOutcome: false, ownerEffectObserved: false,
          pinnedRoute: baseSchedule.pinnedRoute, guardBreach: false,
          caseOutcome: 'SUCCESS',
        },
      }));
      expect(stoppedReuse).toMatchObject({ status: 'STOPPED', stopReason: 'SUMMARY_IDENTITY_MISMATCH' });

      const stoppedGuard = await runWpR4QualificationStudy(baseSchedule, async cell => ({
        exitCode: 0,
        summary: {
          runId: cell.manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
          attemptIds: [randomUUID(), randomUUID()], settlement: 'SETTLED',
          physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
          inputTokens: 300, outputTokens: 50, usdMicros: 0,
          usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
          pendingOwnerOutcome: false, ownerEffectObserved: false,
          pinnedRoute: baseSchedule.pinnedRoute, guardBreach: true, caseOutcome: 'SUCCESS',
        },
      }));
      expect(stoppedGuard).toMatchObject({ status: 'STOPPED', stopReason: 'GUARD_BREACH' });

      let clockMs = Date.now();
      const stoppedWindow = await runWpR4QualificationStudy(
        { ...baseSchedule, expiresAt: new Date(clockMs + 120 * 60_000).toISOString() },
        async cell => {
          clockMs += 45 * 60_000 + 1;
          return {
            exitCode: 0,
            summary: {
              runId: cell.manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
              attemptIds: [randomUUID(), randomUUID()], settlement: 'SETTLED',
              physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
              inputTokens: 300, outputTokens: 50, usdMicros: 0,
              usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
              pendingOwnerOutcome: false, ownerEffectObserved: false,
              pinnedRoute: baseSchedule.pinnedRoute, guardBreach: false, caseOutcome: 'SUCCESS',
            },
          };
        },
        () => clockMs,
      );
      expect(stoppedWindow).toMatchObject({ status: 'STOPPED', stopReason: 'AUTHORIZATION_EXPIRED' });

      // Missing baseline / corrupted catalog marks affected cases UNINSTANTIABLE before dispatch.
      const missingSqlSnapshot = {
        ...snapshot,
        dataset: {
          ...snapshot.dataset,
          roadmaps: snapshot.dataset.roadmaps.filter((row: any) => row.id !== 'roadmap.sql'),
        },
      };
      const broken2A = evaluateWpR4CasePreDispatch({
        caseSpec: WP_R4_FROZEN_CASES.find(c => c.caseId === '2A')!,
        arm: 'PQ',
        catalogSnapshot: missingSqlSnapshot,
        offeredToolNames: ['preview_skills', 'ask_user'],
      });
      expect(broken2A).toEqual({ status: 'UNINSTANTIABLE', reason: 'CATALOG_FIXTURE_MISMATCH' });

      // Exhaustion of aggregate COUNT_TOKENS / GENERATE / token / USD caps stops campaign cleanly before launching overflow cells.
      let exhaustedCount = 0;
      const stoppedCap = await runWpR4QualificationStudy(baseSchedule, async cell => {
        exhaustedCount++;
        return {
          exitCode: 0,
          summary: {
            runId: cell.manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
            attemptIds: [randomUUID(), randomUUID()], settlement: 'SETTLED',
            physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
            inputTokens: 180_000, outputTokens: 100, usdMicros: 0,
            usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
            pendingOwnerOutcome: false, ownerEffectObserved: false,
            pinnedRoute: baseSchedule.pinnedRoute, guardBreach: false, caseOutcome: 'SUCCESS',
          },
        };
      });
      expect(exhaustedCount).toBe(1);
      expect(stoppedCap).toMatchObject({ status: 'STOPPED', stopReason: 'CAMPAIGN_CAP_INSUFFICIENT' });

      // WP-R4 CASE_SUMMARY parses via parseQualificationCaseSummary(..., true) and allows 72 physicalCalls + deterministic NOT_DISPATCHED,
      // while strict non-WP-R4 parsing continues rejecting WP-R4 fields and >12 physicalCalls.
      const wpR4ChildSummary = {
        runId: randomUUID(), jobIds: [randomUUID()], requestIds: [randomUUID()],
        attemptIds: Array.from({ length: 72 }, () => randomUUID()), settlement: 'SETTLED' as const,
        physicalCalls: 72, countTokensCalls: 36, generateCalls: 36,
        inputTokens: 1_000, outputTokens: 200, usdMicros: 10,
        usdAccountingBasis: 'ALL_PHASES' as const, countCostUnreported: false,
        pendingOwnerOutcome: false, ownerEffectObserved: false,
        pinnedRoute: baseSchedule.pinnedRoute, guardBreach: false,
        draftCancelled: true, caseOutcome: 'SUCCESS' as const,
      };
      expect((parseQualificationCaseSummary as any)(wpR4ChildSummary, true)).toMatchObject({
        physicalCalls: 72, countTokensCalls: 36, generateCalls: 36, draftCancelled: true,
      });
      expect((qualificationCaseExitCode as any)(0, wpR4ChildSummary, true)).toBe(0);
      expect(() => parseQualificationCaseSummary(wpR4ChildSummary)).toThrow('INVALID_AI_QUALIFICATION_CASE_SUMMARY');

      // Window deadline computed on first dispatch is propagated into child budgetSnapshot and capped manifest.expiresAt.
      let propagatedWindowDeadline: number | undefined;
      let propagatedManifestExpiresMs: number | undefined;
      let windowClock = Date.now();
      const longSchedule = buildWpR4StudySchedule({
        campaignId: randomUUID(),
        authorizationRef: 'wp-r4-pilot-pending',
        actorId: 'learner-wp-r4',
        expiresAt: new Date(windowClock + 120 * 60_000).toISOString(),
        pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'part2-gemini-free-v1' },
        termsVersion: 'terms-v1',
        catalogSnapshot: snapshot,
      });
      await runWpR4QualificationStudy(longSchedule, async (cell, budgetSnapshot) => {
        propagatedWindowDeadline ??= (budgetSnapshot as any).windowDeadlineMs;
        propagatedManifestExpiresMs ??= Date.parse(cell.manifest.expiresAt!);
        return {
          exitCode: 0,
          summary: {
            runId: cell.manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
            attemptIds: [randomUUID(), randomUUID()], settlement: 'SETTLED',
            physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
            inputTokens: 300, outputTokens: 50, usdMicros: 0,
            usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
            pendingOwnerOutcome: false, ownerEffectObserved: false,
            pinnedRoute: longSchedule.pinnedRoute, guardBreach: false, caseOutcome: 'SUCCESS',
          },
        };
      }, () => windowClock);
      expect(propagatedWindowDeadline).toBe(windowClock + 45 * 60_000);
      expect(propagatedManifestExpiresMs).toBe(windowClock + 45 * 60_000);

      // Deterministic 0-call NOT_DISPATCHED summary (Case 4B) settles cleanly in parseQualificationCaseSummary(..., true).
      const notDispatchedSummary = {
        runId: randomUUID(), jobIds: [randomUUID()], requestIds: [], attemptIds: [],
        settlement: 'NOT_SENT' as const, physicalCalls: 0, countTokensCalls: 0, generateCalls: 0,
        inputTokens: 0, outputTokens: 0, usdMicros: 0,
        usdAccountingBasis: 'ALL_PHASES' as const, countCostUnreported: false,
        pendingOwnerOutcome: false, ownerEffectObserved: false,
        pinnedRoute: baseSchedule.pinnedRoute, guardBreach: false, caseOutcome: 'NOT_DISPATCHED' as const,
      };
      expect((parseQualificationCaseSummary as any)(notDispatchedSummary, true)).toMatchObject({ caseOutcome: 'NOT_DISPATCHED' });
      expect((qualificationCaseExitCode as any)(0, notDispatchedSummary, true)).toBe(0);
    });

    it('fails closed on missing, mismatched, pending, or expired WP-R4 PO approval binding and computes minute pacing waits', () => {
      const snapshot = loadCanonicalSnapshot();
      const nowMs = Date.UTC(2026, 10, 15, 8, 30, 0);
      const approvedAt = new Date(nowMs - 60_000).toISOString();
      const expiresAt = new Date(nowMs + 45 * 60_000).toISOString();
      const pinnedRoute = { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: 'part2-gemini-free-v1' };
      const schedule = buildWpR4StudySchedule({
        campaignId: randomUUID(),
        authorizationRef: 'po-wp-r4-live-2026-11-15',
        actorId: 'nexedu-canonical-student-free',
        expiresAt,
        pinnedRoute,
        termsVersion: 'gemini-operator-v1',
        catalogSnapshot: snapshot,
      });
      const validRecord = {
        version: 1,
        kind: 'WP_R4_PO_APPROVAL',
        status: 'APPROVED',
        approvedBy: 'PO',
        authorizationRef: schedule.authorizationRef,
        campaignId: schedule.campaignId,
        actorId: schedule.actorId,
        environment: 'development',
        ownerApply: false,
        freeTierOnly: true,
        noRetry: true,
        concurrency: 1,
        usdAccountingBasis: 'ALL_PHASES',
        approvedAt,
        expiresAt,
        pinnedRoute,
        frozenCasesHash: wpR4FrozenCasesHash(),
        limits: {
          maxCells: 32,
          maxModelDecisions: 36,
          maxPhysicalCalls: 72,
          maxCountTokensCalls: 36,
          maxGenerateCalls: 36,
          maxInputTokens: 180_000,
          maxOutputTokens: 36_000,
          maxUsdMicros: 1_000_000,
          maxDecisionInputTokens: 5_000,
          maxDecisionOutputTokens: 1_000,
          maxWindowMs: 2_700_000,
        },
      };

      expect(() => requireWpR4ApprovalBinding(schedule, JSON.stringify(validRecord), nowMs)).not.toThrow();
      expect(() => requireWpR4ApprovalBinding(schedule, undefined, nowMs)).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
      expect(() => requireWpR4ApprovalBinding(schedule, '{bad-json', nowMs)).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
      for (const bad of [
        { ...validRecord, status: 'PENDING' },
        { ...validRecord, authorizationRef: 'wp-r4-pending-test' },
        { ...validRecord, campaignId: randomUUID() },
        { ...validRecord, actorId: 'other-user' },
        { ...validRecord, environment: 'production' },
        { ...validRecord, ownerApply: true },
        { ...validRecord, freeTierOnly: false },
        { ...validRecord, noRetry: false },
        { ...validRecord, concurrency: 2 },
        { ...validRecord, pinnedRoute: { ...pinnedRoute, projectId: 'other-project' } },
        { ...validRecord, frozenCasesHash: '0'.repeat(64) },
        { ...validRecord, limits: { ...validRecord.limits, maxPhysicalCalls: 74 } },
        { ...validRecord, limits: { ...validRecord.limits, maxModelDecisions: 37 } },
        { ...validRecord, limits: { ...validRecord.limits, maxDecisionInputTokens: 5_001 } },
        { ...validRecord, limits: { ...validRecord.limits, maxDecisionOutputTokens: 1_001 } },
        { ...validRecord, limits: { ...validRecord.limits, maxInputTokens: 180_001 } },
        { ...validRecord, limits: { ...validRecord.limits, maxOutputTokens: 36_001 } },
        { ...validRecord, limits: { ...validRecord.limits, maxUsdMicros: 1_000_001 } },
      ]) {
        expect(() => requireWpR4ApprovalBinding(schedule, JSON.stringify(bad), nowMs)).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
      }
      expect(() => requireWpR4ApprovalBinding(
        { ...schedule, limits: undefined as any }, JSON.stringify(validRecord), nowMs,
      )).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
      expect(() => requireWpR4ApprovalBinding(
        {
          ...schedule,
          cells: schedule.cells.map((c, idx) => idx === 0
            ? { ...c, manifest: { ...c.manifest, ownerApply: true } as any } : c),
        },
        JSON.stringify(validRecord), nowMs,
      )).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
      expect(() => requireWpR4ApprovalBinding(schedule, JSON.stringify(validRecord), Date.parse(expiresAt))).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
      expect(() => requireWpR4ApprovalBinding(schedule, JSON.stringify(validRecord), Date.parse(approvedAt) - 1)).toThrow('G_L_APPROVAL_BINDING_REQUIRED');

      expect(() => parseWpR4StudySchedule(JSON.stringify(schedule))).not.toThrow();
      expect(() => parseWpR4StudySchedule(JSON.stringify({
        ...schedule,
        limits: { ...schedule.limits, maxOperatorCalls: 5 },
      }))).toThrow('INVALID_WP_R4_STUDY_SCHEDULE');
      expect(() => parseWpR4StudySchedule(JSON.stringify({
        ...schedule,
        cells: schedule.cells.map((c, idx) => idx === 0
          ? { ...c, caseSpec: { ...c.caseSpec, goal: 'Tampered goal' } } : c),
      }))).toThrow('INVALID_WP_R4_STUDY_SCHEDULE');
      expect(() => parseWpR4StudySchedule(JSON.stringify({
        ...schedule,
        cells: schedule.cells.map((c, idx) => idx === 1
          ? { ...c, manifest: { ...c.manifest, runId: schedule.cells[0]!.manifest.runId } } : c),
      }))).toThrow('INVALID_WP_R4_STUDY_SCHEDULE');
      expect(() => parseWpR4StudySchedule(JSON.stringify({
        ...schedule,
        cells: schedule.cells.map((c, idx) => idx === 0
          ? { ...c, manifest: { ...c.manifest, operatorDialogue: { replies: [], changedGoal: { requestId: randomUUID(), text: 'Extra goal' } } } } : c),
      }))).toThrow('INVALID_WP_R4_STUDY_SCHEDULE');

      const minuteStart = Math.floor(nowMs / 60_000) * 60_000;
      const minuteWindow = Math.floor(minuteStart / 60_000);
      expect(wpR4MinutePacingWaitMs({
        minuteWindow,
        callsInMinute: 10,
        expectedNextCalls: 4,
        nowMs: minuteStart + 20_000,
        rpmCap: 14,
        windowDeadlineMs: minuteStart + 120_000,
      })).toBe(0);
      expect(wpR4MinutePacingWaitMs({
        minuteWindow,
        callsInMinute: 12,
        expectedNextCalls: 4,
        nowMs: minuteStart + 20_000,
        rpmCap: 14,
        windowDeadlineMs: minuteStart + 120_000,
      })).toBe(40_300);
      expect(wpR4MinutePacingWaitMs({
        minuteWindow: minuteWindow - 1,
        callsInMinute: 14,
        expectedNextCalls: 4,
        nowMs: minuteStart + 100,
        rpmCap: 14,
        windowDeadlineMs: minuteStart + 120_000,
      })).toBe(0);
      expect(wpR4MinutePacingWaitMs({
        minuteWindow,
        callsInMinute: 12,
        expectedNextCalls: 4,
        nowMs: minuteStart + 20_000,
        rpmCap: 14,
        windowDeadlineMs: minuteStart + 50_000,
      })).toBeNull();
    });

    it('preserves cumulative accounting when pre-launch pacing/abort stops or when parent AbortSignal fires between cells', async () => {
      const snapshot = loadCanonicalSnapshot();
      const schedule = buildWpR4StudySchedule({
        campaignId: randomUUID(),
        authorizationRef: 'po-wp-r4-live-2026-11-15',
        actorId: 'learner-wp-r4',
        expiresAt: new Date(Date.now() + 45 * 60_000).toISOString(),
        pinnedRoute: { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: 'part2-gemini-free-v1' },
        catalogSnapshot: snapshot,
      });

      let runCount = 0;
      const stoppedPreLaunchExpiry = await runWpR4QualificationStudy(schedule, async cell => {
        runCount++;
        if (runCount === 2) return { exitCode: null, preLaunchStopReason: 'AUTHORIZATION_EXPIRED' };
        return {
          exitCode: 0,
          summary: {
            runId: cell.manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
            attemptIds: [randomUUID(), randomUUID()], settlement: 'SETTLED',
            physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
            inputTokens: 300, outputTokens: 50, usdMicros: 5,
            usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
            pendingOwnerOutcome: false, ownerEffectObserved: false,
            pinnedRoute: schedule.pinnedRoute, guardBreach: false, caseOutcome: 'SUCCESS',
          },
        };
      });
      expect(stoppedPreLaunchExpiry).toMatchObject({
        status: 'STOPPED', stopReason: 'AUTHORIZATION_EXPIRED',
        physicalCalls: 2, inputTokens: 300, outputTokens: 50, usdMicros: 5,
      });

      const controller = new AbortController();
      let seenAbortSignal: boolean | undefined;
      const stoppedAbort = await runWpR4QualificationStudy(schedule, async (cell, _budget, cellSignal) => {
        seenAbortSignal = Boolean(cellSignal);
        controller.abort();
        return {
          exitCode: 0,
          summary: {
            runId: cell.manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
            attemptIds: [randomUUID(), randomUUID()], settlement: 'SETTLED',
            physicalCalls: 2, countTokensCalls: 1, generateCalls: 1,
            inputTokens: 250, outputTokens: 40, usdMicros: 4,
            usdAccountingBasis: 'ALL_PHASES', countCostUnreported: false,
            pendingOwnerOutcome: false, ownerEffectObserved: false,
            pinnedRoute: schedule.pinnedRoute, guardBreach: false, caseOutcome: 'SUCCESS',
          },
        };
      }, () => Date.now(), controller.signal);
      expect(seenAbortSignal).toBe(true);
      expect(stoppedAbort).toMatchObject({
        status: 'STOPPED', stopReason: 'PARENT_ABORTED',
        physicalCalls: 2, inputTokens: 250, outputTokens: 40, usdMicros: 4,
      });
    });

    it('resolves access token from token file when set and rejects empty token files', () => {
      expect(resolveWpR4AccessToken({ NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN: 'inline-jwt' }, () => 'ignored'))
        .toBe('inline-jwt');
      expect(resolveWpR4AccessToken(
        {
          NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN: 'stale-jwt',
          NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN_FILE: '/tmp/wp-r4-token.txt',
        },
        filePath => (filePath === '/tmp/wp-r4-token.txt' ? '  fresh-jwt\n' : ''),
      )).toBe('fresh-jwt');
      expect(() => resolveWpR4AccessToken(
        { NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN_FILE: '/tmp/empty.txt' },
        () => '   \n',
      )).toThrow('QUALIFICATION_ACCESS_TOKEN_FILE_EMPTY');
    });
  });
});
