import { describe, expect, it } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
import { OpenAiCompatibleProviderAdapter } from '../../../src/infrastructure/llm/openai-compatible-provider.js';
import { normalizeResearchStepArtifactV2ProviderOutput } from '../../../src/infrastructure/llm/provider-registry.js';

const route = loadDeepSeekServingProfile({ capability: 'research-text', configured: true, maxPromptBytes: 256_000,
  maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile, true,
{ NODE_ENV: 'development', DEEPSEEK_API_KEY: 'synthetic', DEEPSEEK_BASE_URL: 'https://gateway.example.net/v1', DEEPSEEK_MODEL: 'deepseek-v4-flash' })!;
const goal = { goalId: 'goal-1', question: 'Compare Node.js and Spring Boot for an LMS service', priority: 'CORE',
  answerCriteria: ['Compare authorization tradeoffs'], evidenceNeeds: [], deliverableIds: ['deliverable-1'] };
const request: any = { purpose: 'research-text', inputSchema: 'research.synthesize.v2', dataPolicy: 'GENERAL',
  consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
  input: { goal: goal.question, language: 'vi', qualityVersion: 1, contentVersion: 1, finalizationVersion: 2,
    brief: { version: 1, objective: goal.question, audience: 'Engineering team', language: 'vi', scope: 'Authorization tradeoffs',
      targets: [{ targetId: 'node', name: 'Node.js' }, { targetId: 'spring', name: 'Spring Boot' }], exclusions: [], assumptions: [],
      deliverables: [{ deliverableId: 'deliverable-1', title: 'Comparison' }], goals: [goal], queryPlan: [
        { queryId: 'query-node', goalIds: ['goal-1'], targetId: 'node', query: 'Node.js authorization', publisherFamilies: ['nodejs-docs'], purpose: 'tradeoff' },
        { queryId: 'query-spring', goalIds: ['goal-1'], targetId: 'spring', query: 'Spring Boot authorization', publisherFamilies: ['spring-boot-docs'], purpose: 'tradeoff' },
      ] },
    asOf: '2026-12-01T00:00:00.000Z',
    subQuestions: [{ questionId: 'goal-1', question: goal.question, desiredEvidenceKind: 'MANUAL' }], artifacts: [], selectedExcerpts: [],
  }, options: { maxOutputTokens: 4_000 } };
const planRequest: any = { purpose: 'research-text', inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL',
  consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
  input: { goal: goal.question, language: 'vi', qualityVersion: 1, contentVersion: 1, finalizationVersion: 2,
    asOf: '2026-12-01T00:00:00.000Z', allowedPublishers: ['nodejs-docs', 'spring-boot-docs'] },
  options: { maxOutputTokens: 2_000 } };

describe('V2 structured research synthesis provider boundary', () => {
  it('prepares and parses one direct evidence advisory without model-generated identifiers', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const input = { ...request.input, finalizationVersion: 3,
      researchLiteBrief: { version: 1, packetHash: 'a'.repeat(64), goal: goal.question, language: 'vi', focusQuestions: [], constraints: [] } };
    const liteRequest = { ...request, input };
    const prepared = adapter.prepare(liteRequest, route);
    expect(prepared.canonicalStep?.schemaName).toBe('research_advisor_lite_v1');
    expect(prepared.canonicalStep?.systemPrompt).toContain('pilot');
    const reply = { facts: [{ claim: 'Một dữ kiện.', quote: 'Exact source quote.', evidence: 1 }],
      advice: [{ choice: 'Thử phương án', when: 'Trong pilot', tradeoff: 'Đo độ trễ',
        nextStep: 'Đối chiếu cùng tải', evidence: [1] }] };
    const result = adapter.extract(liteRequest, route, prepared, { model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }],
      usage: { prompt_tokens: 100, completion_tokens: 200 } });
    expect(result.result).toEqual({ researchLite: reply });

    const invalidEnvelope = adapter.extract(liteRequest, route, prepared, { model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ facts: 'SECRET_RAW_LEAK', advice: [] }) } }],
      usage: { prompt_tokens: 100, completion_tokens: 200 } });
    expect(invalidEnvelope.result).toMatchObject({
      failure: { stage: 'SYNTHESIS', code: 'SCHEMA_MISMATCH' },
    });
    expect((invalidEnvelope.result as any).failure.issues).toEqual(
      expect.arrayContaining([{ path: 'facts', code: 'invalid_type' }]),
    );
    expect(JSON.stringify(invalidEnvelope.result)).not.toContain('SECRET_RAW_LEAK');
  });
  it('uses the same synthesis slot for an explicitly hash-bound criterion-evidence-v2 matrix', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const evidence = { evidenceId: 'ev-node', sourceKind: 'EXTERNAL', publisherKey: 'nodejs-docs',
      normalizedUrl: 'https://nodejs.org/api/async_context.html', title: 'Node.js async context', locator: 'section:asynclocalstorage',
      retrievedAt: request.input.asOf, contentHash: 'a'.repeat(64), rightsRef: 'test-doc-rights',
      excerpt: 'AsyncLocalStorage preserves a store through asynchronous operations.' };
    const criterionEvidenceV2Base = { methodVersion: 'criterion-evidence-v2',
      options: [{ id: 'node', productId: 'nodejs' }, { id: 'spring', productId: 'spring-boot' }],
      criteria: [{ id: 'async-context', text: 'The platform preserves async context.' }],
      evidenceMetadata: [{ url: evidence.normalizedUrl, productId: 'nodejs', metadataBasis: 'PINNED_URL' }] };
    const criterionEvidenceV2 = { ...criterionEvidenceV2Base, inputHash: serviceBodyHash(criterionEvidenceV2Base) };
    const input = { ...request.input, finalizationVersion: 3, selectedExcerpts: [evidence],
      criterionEvidenceV2PacketHash: 'b'.repeat(64),
      researchLiteBrief: { version: 1, packetHash: 'a'.repeat(64), goal: goal.question, language: 'vi', focusQuestions: [],
        constraints: [], criterionEvidenceV2 } };
    const optedInRequest = { ...request, input };
    const prepared = adapter.prepare(optedInRequest, route);
    expect(prepared.canonicalStep?.schemaName).toBe('criterion_evidence_v2');
    expect(prepared.canonicalStep?.finalizationVersion).toBe(3);
    expect(prepared.canonicalStep?.systemPrompt).toContain('every option/criterion pair');
    expect(prepared.canonicalStep?.systemPrompt).toContain('provisionally select');
    expect(prepared.canonicalStep?.systemPrompt).toContain('omit draftTopOptionId');
    const wire = JSON.parse(prepared.generationBody) as any;
    const schema = prepared.canonicalStep?.jsonSchema as any;
    expect(wire.response_format).toEqual({ type: 'json_object' });
    expect(wire.messages[0].content).toContain(JSON.stringify(schema));
    expect(schema.properties.cells.items.properties.rawVerdict.enum)
      .toEqual(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']);
    expect(schema.properties.cells.items.properties.anchors.items.properties.quote.maxLength).toBe(120);
    expect(JSON.parse(prepared.canonicalStep!.userPayloadText!)).toMatchObject({
      goal: goal.question,
      packetId: 'b'.repeat(64), options: criterionEvidenceV2.options, criteria: criterionEvidenceV2.criteria,
      sources: [{ id: 'ev-node', excerpt: evidence.excerpt }],
    });

    const response = { packetId: 'b'.repeat(64), draftTopOptionId: 'spring', cells: [
      { optionId: 'node', criterionId: 'async-context', rawVerdict: 'SUPPORTED', anchors: [
        { evidenceId: 'ev-node', quote: 'AsyncLocalStorage preserves a store', relation: 'SUPPORTS' },
      ] },
      { optionId: 'spring', criterionId: 'async-context', rawVerdict: 'INSUFFICIENT', anchors: [] },
    ] };
    const result = adapter.extract(optedInRequest, route, prepared, { model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(response) } }],
      usage: { prompt_tokens: 100, completion_tokens: 200 } });
    expect(result.result).toEqual({ criterionEvidenceV2: response });

    const malformed = adapter.extract(optedInRequest, route, prepared, { model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ ...response,
        draftTopOptionId: { privateMarker: 'do-not-retain' } }) } }],
      usage: { prompt_tokens: 100, completion_tokens: 200 } });
    expect(malformed.result).toMatchObject({ failure: { stage: 'SYNTHESIS', code: 'SCHEMA_MISMATCH',
      issues: [{ path: 'draftTopOptionId', code: 'invalid_type' }] } });
    expect(JSON.stringify(malformed.result)).not.toContain('do-not-retain');
  });
  it('accepts finalization v2 and asks for bounded, claim-linked sections', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const prepared = adapter.prepare(request, route);
    expect(prepared.canonicalStep).toMatchObject({ schemaName: 'research_report_structured_v2', outputMode: 'JSON',
      qualityVersion: 1, contentVersion: 1, finalizationVersion: 2 });
    expect(prepared.canonicalStep?.jsonSchema?.properties?.sections).toMatchObject({ maxItems: 2 });
    expect(prepared.canonicalStep?.systemPrompt).toMatch(/every target/u);
    expect(prepared.canonicalStep?.systemPrompt).toMatch(/criterionId/u);
  });

  it('extracts only the bounded reportSections payload from structured output', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const prepared = adapter.prepare(request, route);
    const sections = [{ goalId: 'goal-1', claimIds: ['claim-node', 'claim-spring'], analyses: [
      { criterionId: 'goal-1:criterion-1', claimIds: ['claim-node', 'claim-spring'], text: 'So sánh hai lựa chọn.' },
    ] }];
    const extracted = adapter.extract(request, route, prepared, { model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ sections }) } }],
      usage: { prompt_tokens: 100, completion_tokens: 200 } });

    expect(extracted.result).toEqual({ reportSections: sections });
  });

  it('binds an ANALYZE claim target from source evidence instead of trusting the model echo', () => {
    const raw = { questionIds: ['goal-1'], claims: [{ claimId: 'claim-1', questionId: 'goal-1', targetId: 'node',
      statement: 'The source describes the Node.js authorization behavior.', status: 'SUPPORTED', evidenceIds: ['ev-node'] }],
      coverage: { 'goal-1': 'COVERED' } };
    const shared = { stepId: 'analyze-1', basisHash: 'a'.repeat(64), questionIds: ['goal-1'], qualityVersion: 1 as const,
      sourceTargets: { 'ev-node': ['node', 'spring'] } };

    expect(normalizeResearchStepArtifactV2ProviderOutput(raw, shared)).toMatchObject({
      claims: [{ targetId: 'node', evidenceIds: ['ev-node'] }],
    });
    expect(normalizeResearchStepArtifactV2ProviderOutput(raw, { ...shared, sourceTargets: { 'ev-node': ['spring'] } }))
      .toMatchObject({ claims: [{ targetId: 'spring', evidenceIds: ['ev-node'] }] });
  });

  it('supplies external locators and source targets to the demo evidence analyst', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const evidence = { evidenceId: 'ev-node', sourceKind: 'EXTERNAL', publisherKey: 'nodejs-docs',
      normalizedUrl: 'https://nodejs.org/api/async_context.html', title: 'Node.js async context',
      locator: 'section:asynclocalstorage', retrievedAt: request.input.asOf, contentHash: 'a'.repeat(64),
      rightsRef: 'test-doc-rights', excerpt: 'AsyncLocalStorage preserves a store through asynchronous operations.' };
    const prepared = adapter.prepare({ ...request, inputSchema: 'research.analyze.v2',
      input: { goal: request.input.goal, language: 'vi', asOf: request.input.asOf, qualityVersion: 1, contentVersion: 1,
        finalizationVersion: 2, brief: request.input.brief, questionIds: ['goal-1'],
        subQuestions: request.input.subQuestions, stepId: 'analyze-1', basisHash: 'a'.repeat(64),
        evidenceRefs: [evidence], sourceTargets: { 'ev-node': ['node'] } } }, route);
    expect(JSON.parse(prepared.canonicalStep!.userPayloadText!)).toMatchObject({
      evidenceRefs: [{ evidenceId: 'ev-node', locator: evidence.locator }], sourceTargets: { 'ev-node': ['node'] },
    });
  });

  it('requires a v2 plan query for each target and criterion', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const prepared = adapter.prepare(planRequest, route);
    const plan = { targets: [{ name: 'Node.js', publishers: ['nodejs-docs'] },
      { name: 'Spring Boot', publishers: ['spring-boot-docs'] }],
      criteria: [{ criterion: 'So sánh cách cấu hình phân quyền', queries: ['Node.js authorization', 'Spring Boot authorization'] }] };
    const extracted = adapter.extract(planRequest, route, prepared, { model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(plan) } }],
      usage: { prompt_tokens: 100, completion_tokens: 200 } });

    expect(prepared.canonicalStep?.schemaName).toBe('research_plan_v2_demo');
    expect((extracted.result as any).plan.brief).toMatchObject({
      objective: goal.question, language: 'vi',
      targets: [{ targetId: 'target-1', name: 'Node.js' }, { targetId: 'target-2', name: 'Spring Boot' }],
      queryPlan: [
        { targetId: 'target-1', goalIds: ['goal-1'], query: 'Node.js authorization', publisherFamilies: ['nodejs-docs'] },
        { targetId: 'target-2', goalIds: ['goal-1'], query: 'Spring Boot authorization', publisherFamilies: ['spring-boot-docs'] },
      ],
    });
    expect(prepared.canonicalStep?.systemPrompt).toMatch(/one official-doc query per target/u);

    for (const invalid of [
      { ...plan, criteria: [{ criterion: 'Missing target', queries: ['Node.js authorization'] }] },
      { ...plan, targets: [plan.targets[0], { name: 'Spring Boot', publishers: ['unapproved'] }] },
      (extracted.result as any).plan,
    ]) {
      const rejected = adapter.extract(planRequest, route, prepared, { model: route.model,
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(invalid) } }],
        usage: { prompt_tokens: 100, completion_tokens: 200 } });
      expect(rejected.result).toMatchObject({ failure: { stage: 'PLAN', code: 'VALIDATION_FAILURE' } });
    }
  });

  it('prepares and parses research_plan_v2_adaptive with unmatched targets and candidateUrls', () => {
    const adapter = new OpenAiCompatibleProviderAdapter();
    const adaptivePlanRequest = {
      ...planRequest,
      input: {
        ...planRequest.input,
        finalizationVersion: 3,
        goal: 'So sánh DuckDB và TanStack Query cho phân tích Parquet lớn',
        allowedPublishers: ['duckdb-docs', 'postgresql-docs'],
      },
    };
    const prepared = adapter.prepare(adaptivePlanRequest, route);
    expect(prepared.canonicalStep?.schemaName).toBe('research_plan_v2_adaptive');
    expect(prepared.canonicalStep?.finalizationVersion).toBe(3);

    const payload = {
      targets: [
        { name: 'DuckDB', publishers: ['duckdb-docs'] },
        { name: 'TanStack Query', publishers: [] },
      ],
      queries: [
        { targetIndex: 0, query: 'DuckDB Parquet memory_limit temp_directory spill' },
        { targetIndex: 1, query: 'TanStack Query caching' },
      ],
      candidateUrls: [
        'https://duckdb.org/docs/1.4/guides/performance/how_to_tune_workloads.html',
        'https://tanstack.com/query/latest',
      ],
    };
    const extracted = adapter.extract(adaptivePlanRequest, route, prepared, {
      model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(payload) } }],
      usage: { prompt_tokens: 120, completion_tokens: 180 },
    });
    expect(extracted.result).toMatchObject({
      candidateUrls: payload.candidateUrls,
      unmatchedTargetIds: ['advisor-target-2'],
      plan: {
        brief: {
          objective: adaptivePlanRequest.input.goal,
          targets: [
            { targetId: 'advisor-target-1', name: 'DuckDB' },
            { targetId: 'advisor-target-2', name: 'TanStack Query' },
          ],
        },
      },
    });
  });
});
