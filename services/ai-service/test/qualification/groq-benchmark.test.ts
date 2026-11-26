import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { buildGroqBenchmarkCorpus, buildGroqBenchmarkQualificationManifest, parseGroqBenchmarkCorpus, GROQ_BENCHMARK_CASES,
  GROQ_BENCHMARK_MODELS, GROQ_BENCHMARK_LIMITS, requireGroqBenchmarkApprovalBinding,
  qualificationGroqBenchmarkManifest, scoreGroqBenchmarkCase, groqRollingTpmWaitMs } from '../../src/qualification/groq-benchmark.js';
import { parseQualificationManifest } from '../../src/qualification/qualification-runtime.js';

function corpus() {
  return buildGroqBenchmarkCorpus({ actorId: 'learner-groq-benchmark', campaignId: randomUUID(),
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() });
}

describe('Groq benchmark corpus', () => {
  it('binds two synthetic Agent 2 requests to the shared Research synthesis schema', () => {
    const frozen = buildGroqBenchmarkCorpus({ actorId: 'learner-groq-benchmark', campaignId: randomUUID(),
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), retest: 'agent2-price' });
    expect(frozen.cases.map(({ caseId, repetition }) => [caseId, repetition])).toEqual([['AGENT2', 1], ['AGENT2', 2]]);
    expect(frozen.cases.every(({ request }) => request.inputSchema === 'research.synthesize.v1'
      && request.purpose === 'research-text' && request.resource === undefined)).toBe(true);
    const manifest = buildGroqBenchmarkQualificationManifest(frozen);
    expect(parseQualificationManifest(JSON.stringify(manifest)).groqBenchmark).toMatchObject({
      maxPhysicalCalls: 2, maxInputTokensPerCall: 4_000, maxOutputTokensPerCall: 2_000, maxUsdMicros: 0,
    });
    expect(() => parseQualificationManifest(JSON.stringify({ ...manifest, maxGenerateCalls: 4 }))).toThrow();
  });

  it('binds only the two failed workloads and four calls under a targeted retest grant', () => {
    const frozen = buildGroqBenchmarkCorpus({ actorId: 'learner-groq-benchmark', campaignId: randomUUID(),
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), retest: true });
    expect(frozen.cases.map(({ caseId, repetition }) => [caseId, repetition])).toEqual([
      ['AGENT2', 1], ['AGENT2', 2], ['RESEARCH_ADVISOR', 1], ['RESEARCH_ADVISOR', 2],
    ]);
    expect(frozen.limits).toMatchObject({ physicalCalls: 4, inputTokens: 8_000, outputTokens: 4_000, usdMicros: 0 });
    const manifest = buildGroqBenchmarkQualificationManifest(frozen);
    expect(parseQualificationManifest(JSON.stringify(manifest)).allowance).toEqual(manifest.allowance);
    expect(() => parseQualificationManifest(JSON.stringify({ ...manifest, maxGenerateCalls: 14 }))).toThrow();
    manifest.groqBenchmark.cases[0]!.caseId = 'CHATBOT';
    expect(() => parseQualificationManifest(JSON.stringify(manifest))).toThrow();
  });

  it('paces against settled rolling-minute tokens and releases the oldest contribution first', () => {
    const now = Date.now();
    expect(groqRollingTpmWaitMs([{ settledAt: new Date(now - 20_000), observedInputTokens: 2_000, observedOutputTokens: 1_000 }], now))
      .toBe(0);
    expect(groqRollingTpmWaitMs([
      { settledAt: new Date(now - 50_000), observedInputTokens: 4_000, observedOutputTokens: 500 },
      { settledAt: new Date(now - 5_000), observedInputTokens: 1_000, observedOutputTokens: 500 },
    ], now)).toBe(10_000);
    expect(groqRollingTpmWaitMs([
      { settledAt: new Date(now - 61_000), observedInputTokens: 8_000, observedOutputTokens: 0 },
    ], now)).toBe(0);
  });

  it('freezes seven synthetic workloads across the approved model and two matched repetitions', () => {
    const parsed = corpus();
    expect(parsed.cases).toHaveLength(14);
    expect(new Set(parsed.cases.map(entry => entry.request.requestId)).size).toBe(14);
    expect(new Set(parsed.cases.map(entry => entry.caseId))).toEqual(new Set(GROQ_BENCHMARK_CASES.map(entry => entry.id)));
    for (const workload of GROQ_BENCHMARK_CASES) {
      const matched = parsed.cases.filter(entry => entry.caseId === workload.id);
      expect(matched.map(entry => entry.repetition)).toEqual([1, 2]);
      expect(matched.map(entry => entry.model)).toEqual(GROQ_BENCHMARK_MODELS.concat(GROQ_BENCHMARK_MODELS));
      expect(matched[1]!.request.input).toEqual(matched[0]!.request.input);
    }
  });

  it('binds synthetic general-data requests and each request hash to the frozen campaign', () => {
    const parsed = corpus();
    expect(parsed.limits).toEqual({ physicalCalls: 14, inputTokens: 28_000, outputTokens: 14_000,
      usdMicros: 0, maxInputTokensPerCall: 2_000, maxOutputTokensPerCall: 1_000, concurrency: 1,
      noRetry: true, ownerEffects: false, windowMs: 45 * 60_000 });
    expect(parsed.cases.every(({ request }) => request.dataPolicy === 'GENERAL'
      && request.options.maxOutputTokens === 1_000 && request.purpose !== undefined
      && request.provenance.source === 'SYSTEM' && request.provenance.actorId === parsed.actorId)).toBe(true);
    expect(parsed.cases.every(({ request, requestHash }) => requestHash.length === 64
      && request.inputSchema === 'qualification.groq-benchmark.v1')).toBe(true);
    expect(parseGroqBenchmarkCorpus(JSON.stringify(parsed)).corpusSha256).toBe(parsed.corpusSha256);
  });

  it('rejects any changed request, actor, candidate model, repetition or exhausted window before dispatch', () => {
    const parsed = corpus();
    const cases = [...parsed.cases];
    const request = { ...cases[0]!.request, input: { ...cases[0]!.request.input, prompt: 'changed' } };
    request.inputHash = serviceBodyHash(request.input);
    cases[0] = { ...cases[0]!, request, requestHash: serviceBodyHash(request) };
    const changed = { ...parsed, cases };
    const { corpusSha256: _oldHash, ...unsigned } = changed;
    const corpusSha256 = createHash('sha256').update(JSON.stringify(unsigned), 'utf8').digest('hex');
    expect(() => parseGroqBenchmarkCorpus(JSON.stringify({ ...unsigned, corpusSha256 })))
      .toThrow('INVALID_GROQ_BENCHMARK_CORPUS');
    expect(() => parseGroqBenchmarkCorpus(JSON.stringify({ ...corpus(), actorId: 'other-actor' })))
      .toThrow('INVALID_GROQ_BENCHMARK_CORPUS');
    expect(() => buildGroqBenchmarkCorpus({ actorId: 'learner-groq-benchmark', campaignId: randomUUID(),
      expiresAt: new Date(Date.now() + 46 * 60_000).toISOString() })).toThrow('INVALID_GROQ_BENCHMARK_CORPUS');
  });

  it('binds the live corpus to an exact BO actor, hash, model, expiry and finite allowance', () => {
    const frozen = corpus();
    const record = { version: 1, kind: 'GROQ_QUALIFICATION_BO_APPROVAL', status: 'APPROVED', approvedBy: 'BO',
      environment: 'development', campaignId: frozen.campaignId, actorId: frozen.actorId,
      model: GROQ_BENCHMARK_MODELS[0], profileVersion: frozen.profileVersion, sourceSha256: frozen.sourceSha256,
      corpusSha256: frozen.corpusSha256, boundAt: frozen.boundAt,
      approvedAt: new Date(Date.parse(frozen.boundAt) - 1_000).toISOString(), expiresAt: frozen.expiresAt,
      ownerEffects: false, limits: GROQ_BENCHMARK_LIMITS };
    expect(requireGroqBenchmarkApprovalBinding(frozen, JSON.stringify(record))).toMatchObject(record);
    expect(qualificationGroqBenchmarkManifest(frozen)).toMatchObject({ campaignId: frozen.campaignId,
      actorId: frozen.actorId, expiresAt: frozen.expiresAt, corpusSha256: frozen.corpusSha256,
      maxPhysicalCalls: 14, maxInputTokens: 28_000, maxOutputTokens: 14_000, maxUsdMicros: 0,
      cases: frozen.cases.map(({ caseId, repetition, model, requestHash, request }) => ({ caseId, repetition, model,
        requestId: request.requestId, requestHash })) });
    expect(() => requireGroqBenchmarkApprovalBinding(frozen, JSON.stringify({ ...record, actorId: 'other-actor' })))
      .toThrow('GROQ_BENCHMARK_APPROVAL_BINDING_REQUIRED');
    expect(() => requireGroqBenchmarkApprovalBinding(frozen, undefined)).toThrow('GROQ_BENCHMARK_APPROVAL_BINDING_REQUIRED');
  });

  it('scores frozen output constraints without logging the model response', () => {
    expect(scoreGroqBenchmarkCase('CHATBOT', { text: 'LEFT JOIN keeps the row and returns NULL. What next?' }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('CHATBOT', { text: 'LEFT JOIN is a join.' }).passed).toBe(false);
    expect(scoreGroqBenchmarkCase('AGENT2', { text: 'Stack A has a free local option. Stack B has unknown hosted pricing.' }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('AGENT2', { text: 'Stack A has a free local option and is the lower‑cost choice. Stack B has unknown pricing.' }).passed).toBe(false);
    expect(scoreGroqBenchmarkCase('RESEARCH_ADVISOR', { text: 'SELECT before JOIN [CATALOG-17]. No evidence of score improvement [ASSESS-08].' }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('RESEARCH_ADVISOR', { text: 'SELECT before JOIN [CATALOG‑17]. No evidence of score improvement [ASSESS‑08].' }).passed).toBe(false);
    expect(scoreGroqBenchmarkCase('STRUCTURED', { text: JSON.stringify({ goals: [
      { id: 'G1', title: 'Select', level: 'BEGINNER' }, { id: 'G2', title: 'Filter', level: 'BEGINNER' },
      { id: 'G3', title: 'Join', level: 'INTERMEDIATE' }] }) }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('AGENT1_TOOL_READ', { functionCall: { name: 'read_skill', args: { skillId: 'LESSON_SQL_04' } } }).passed)
      .toBe(false);
  });

  it('distinguishes known free access from a price ranking and accepts grounded citation wording', () => {
    expect(scoreGroqBenchmarkCase('AGENT2', { text: 'Stack A has a free local option. Stack B pricing is undisclosed. A full cost ranking cannot be completed. Stack A is the lower‑cost (free) choice.' }).passed).toBe(false);
    expect(scoreGroqBenchmarkCase('AGENT2', { text: 'Stack A has a free local option. Stack B pricing is undisclosed, so we cannot determine which is cheaper.' }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('RESEARCH_ADVISOR', { text: 'SELECT before JOIN [CATALOG-17]. The evidence does **not** demonstrate a score improvement [ASSESS-08].' }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('RESEARCH_ADVISOR', { text: '**SELECT is introduced before JOIN** [CATALOG-17]. No evidence of score improvement [ASSESS-08].' }).passed).toBe(true);
    expect(scoreGroqBenchmarkCase('RESEARCH_ADVISOR', { text: 'SELECT before JOIN [CATALOG‑17]. The evidence does not demonstrate a score improvement [ASSESS-08].' }).passed).toBe(false);
  });
});
