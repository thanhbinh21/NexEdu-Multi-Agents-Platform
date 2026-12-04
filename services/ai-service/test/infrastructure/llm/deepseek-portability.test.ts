import { createServer } from 'node:http';
import { once } from 'node:events';
import { describe, expect, it } from 'vitest';
import { fetchBounded } from '@lms/nestjs-common';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
import { OpenAiCompatibleProviderAdapter, OpenAiCompatibleProviderError, OpenAiCompatibleProviderTransport } from '../../../src/infrastructure/llm/openai-compatible-provider.js';

describe('DeepSeek Research compatible HTTP contract (synthetic provider)', () => {
  it('round-trips PLAN, ANALYZE and SYNTH through two configured gateways without a serving loopback exemption', async () => {
    const asOf = new Date().toISOString();
    const subQuestions = [{ questionId: 'q1', question: 'How do transactions work?', desiredEvidenceKind: 'MANUAL' }];
    const evidence = { evidenceId: 'ev1', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs', title: 'Transactions',
      locator: 'https://www.postgresql.org/docs/current/tutorial-transactions.html', retrievedAt: asOf,
      contentHash: 'a'.repeat(64), rightsRef: 'PostgreSQL-License', excerpt: 'Transactions are atomic.', stale: false };
    const artifact = { stepId: 'analyze-1', phase: 'ANALYZE', basisHash: 'b'.repeat(64), questionIds: ['q1'], claims: [],
      coverage: { q1: 'INSUFFICIENT' }, limitations: [], validatedAt: asOf };
    const common = { goal: 'Explain transaction atomicity', language: 'en', asOf, subQuestions };
    const qualityBrief = {
      version: 1,
      objective: 'Explain database transactions for an engineering team',
      audience: 'Software engineers',
      language: 'en',
      scope: 'Transaction guarantees and implementation',
      exclusions: [],
      assumptions: [],
      deliverables: Array.from({ length: 8 }, (_, index) => ({ deliverableId: `d${index + 1}`, title: `Goal ${index + 1} answer` })),
      goals: Array.from({ length: 8 }, (_, index) => ({
        goalId: `q${index + 1}`, question: `Research question ${index + 1}`, priority: index < 4 ? 'CORE' : 'SUPPORTING',
        answerCriteria: [`Answer question ${index + 1}`], evidenceNeeds: ['Official documentation'], deliverableIds: [`d${index + 1}`],
      })),
      queryPlan: Array.from({ length: 12 }, (_, index) => ({
        queryId: `search${index + 1}`, goalIds: [`q${(index % 8) + 1}`], query: `official transaction query ${index + 1}`,
        publisherFamilies: ['postgresql-docs'], purpose: 'implementation',
      })),
    };
    const qualitySubQuestions = qualityBrief.goals.map(goal => ({ questionId: goal.goalId, question: goal.question, desiredEvidenceKind: 'MANUAL' }));
    const qualityAnalyzeInput = { ...common, subQuestions: [qualitySubQuestions[0]!], stepId: 'analyze-r1-goals-1-1',
      basisHash: 'b'.repeat(64), questionIds: ['q1'], evidenceRefs: [evidence], qualityVersion: 1, brief: qualityBrief };
    const qualityAnalyzeArtifact = {
      questionIds: ['q1'],
      claims: [{ claimId: 'c1', questionId: 'q1', candidateId: 'candidate-q1', statement: 'Transactions are atomic.',
        status: 'SUPPORTED', evidenceIds: ['ev1'], locators: [evidence.locator], scopeOrVersion: 'Current manual',
        contradictions: [], limitations: [] }],
      goalAssessments: [{ goalId: 'q1', criteria: [{ criterionId: 'q1:criterion-1', state: 'ANSWERED', evidenceIds: ['ev1'], claimIds: ['c1'] }],
        anchors: [], contradictions: [] }],
      coverage: { q1: 'COVERED' }, limitations: [],
    };
    const qualityPlan = { version: 2, researchMode: 'GENERAL_RESEARCH',
      outputProfile: { includeArchitectureBlueprint: true, includeComparisonMatrix: false, includeSkillLinks: false },
      brief: qualityBrief, subQuestions: qualitySubQuestions,
      queries: qualityBrief.queryPlan.map(query => query.query), publisherFamilies: ['postgresql-docs'], initialActions: [],
      clarificationNeeded: false };
    const document = { version: 1, language: 'en', title: 'Transaction guidance', summary: 'Transactions are atomic.', summaryAssertionIds: ['fact-1'],
      disposition: 'REPORT', assumptions: [], materialLimitations: [], assertions: [{ assertionId: 'fact-1', kind: 'VERIFIED_FACT', text: 'Transactions are atomic.',
        goalIds: ['q1'], evidenceAnchors: [{ evidenceId: 'ev1', locator: evidence.locator, quote: evidence.excerpt }], scopeOrVersion: 'Current manual' }],
      sections: [{ sectionId: 'transactions', title: 'Transactions', goalIds: ['q1'], blocks: [{ kind: 'PARAGRAPH', text: 'Transactions are atomic.', assertionIds: ['fact-1'] }] }] };
    const review = { version: 1, action: 'ACCEPT', criteria: [{ goalId: 'q1', criterionId: 'q1:criterion-1', verdict: 'ANSWERED', assertionIds: ['fact-1'] }],
      unsupportedAssertionIds: [], safeAssertionIds: ['fact-1'], issues: [], researchGaps: [] };
    const qualityInput = { ...common, subQuestions: qualitySubQuestions, qualityVersion: 1, brief: qualityBrief, artifacts: [], selectedExcerpts: [evidence] };
    const cases = [
      { schema: 'research.synthesize.v2', localPath: 'quality-report', input: qualityInput, output: document, field: 'document' },
      { schema: 'research.synthesize.v2', localPath: 'quality-report-malformed', input: qualityInput, output: { ...document, assertions: [] }, failureField: 'reportValidationFailure' },
      { schema: 'research.synthesize.v2', localPath: 'quality-report-truncated', input: qualityInput, output: document, finishReason: 'length', failureField: 'reportValidationFailure' },
      { schema: 'research.review.v1', localPath: 'quality-review', input: { ...qualityInput, draft: document }, output: review, field: 'review' },
      { schema: 'research.review.v1', localPath: 'quality-review-malformed', input: { ...qualityInput, draft: document }, output: { ...review, criteria: [] }, failureField: 'reviewValidationFailure' },
      { schema: 'research.review.v1', localPath: 'quality-review-truncated', input: { ...qualityInput, draft: document }, output: review, finishReason: 'length', failureField: 'reviewValidationFailure' },
      { schema: 'research.plan.v2', input: { goal: common.goal, language: 'en', allowedPublishers: ['postgresql-docs'] },
        output: { version: 2, researchMode: 'GENERAL_RESEARCH', subQuestions, queries: ['transaction atomicity'],
          publisherFamilies: ['postgresql-docs'], initialActions: [] }, field: 'plan' },
      { schema: 'research.plan.v2', localPath: 'quality-plan-valid', input: { goal: common.goal, language: 'en', allowedPublishers: ['postgresql-docs'],
        qualityVersion: 1 }, output: qualityPlan, field: 'plan' },
      { schema: 'research.plan.v2', localPath: 'quality-plan-malformed', input: { goal: common.goal, language: 'en', allowedPublishers: ['postgresql-docs'],
        qualityVersion: 1 }, output: { ...qualityPlan, brief: undefined }, expectPlanValidationFailure: true },
      { schema: 'research.plan.v2', localPath: 'quality-plan-truncated', input: { goal: common.goal, language: 'en', allowedPublishers: ['postgresql-docs'],
        qualityVersion: 1 }, output: qualityPlan, finishReason: 'length', expectPlanValidationFailure: true },
      { schema: 'research.plan.v2', localPath: 'legacy-plan-truncated', input: { goal: common.goal, language: 'en', allowedPublishers: ['postgresql-docs'] },
        output: { version: 2, researchMode: 'GENERAL_RESEARCH', subQuestions, queries: ['transaction atomicity'],
          publisherFamilies: ['postgresql-docs'], initialActions: [] }, finishReason: 'length', expectLegacyPlanFailure: true },
      { schema: 'research.analyze.v2', input: { ...common, stepId: artifact.stepId, basisHash: artifact.basisHash,
        questionIds: ['q1'], evidenceRefs: [evidence] }, output: artifact, field: 'artifact' },
      { schema: 'research.analyze.v2', localPath: 'quality-analyze', input: qualityAnalyzeInput,
        output: qualityAnalyzeArtifact, field: 'artifact' },
      { schema: 'research.synthesize.v2', input: { ...common, artifacts: [artifact], selectedExcerpts: [evidence] },
        output: { version: 1, status: 'INSUFFICIENT_EVIDENCE', summary: 'More evidence is needed.', findings: [],
          sources: [], limitations: ['Synthetic contract fixture only'], asOf }, field: 'result' },
    ];
    const received: Array<{ path?: string; authorization?: string; model: string }> = [];
    const scopedClaimIds: string[] = [];
    const server = createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      received.push({ path: req.url, authorization: req.headers.authorization, model: body.model });
      expect(body.response_format).toEqual({ type: 'json_object' });
      expect(body.max_tokens).toBe(2_000);
      const fixture = cases.find(item => `/${item.localPath ?? item.schema}` === req.url)!;
      const completion = { id: 'synthetic-contract', model: body.model,
        choices: [{ finish_reason: 'finishReason' in fixture ? fixture.finishReason : 'stop', message: { content: JSON.stringify(fixture.output) } }],
        usage: { prompt_tokens: 120, completion_tokens: 80 } };
      if (body.stream) {
        expect(body.stream_options).toEqual({ include_usage: true });
        res.setHeader('content-type', 'text/event-stream');
        res.write(`data: ${JSON.stringify({ id: completion.id, model: body.model, choices: [{ index: 0,
          delta: { content: JSON.stringify(fixture.output) }, finish_reason: completion.choices[0]!.finish_reason }] })}\n\n`);
        res.end(`data: ${JSON.stringify({ id: completion.id, model: body.model, choices: [], usage: completion.usage })}\n\ndata: [DONE]\n\n`);
      } else {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(completion));
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address() as { port: number };
      const base = { capability: 'research-text', configured: true, maxPromptBytes: 256_000,
        maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
      const adapter = new OpenAiCompatibleProviderAdapter();
      for (const gateway of ['a', 'b']) {
        const env = { NODE_ENV: 'development', DEEPSEEK_API_KEY: `test-key-${gateway}`,
          DEEPSEEK_BASE_URL: `https://gateway-${gateway}.example.net/compatible/v1/`, DEEPSEEK_MODEL: `vendor-${gateway}/flash` };
        const route = loadDeepSeekServingProfile(base, true, env)!;
        expect(route.logicalModelId).toBe('deepseek-v4-flash');
        expect(loadDeepSeekServingProfile(base, true, { ...env, DEEPSEEK_BASE_URL: `http://127.0.0.1:${address.port}` })).toBeUndefined();
        for (const fixture of cases) {
          const request: any = { purpose: 'research-text', inputSchema: fixture.schema, dataPolicy: 'GENERAL',
            consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
            input: fixture.input, options: { maxOutputTokens: 2_000 } };
          const prepared = adapter.prepare(request, route);
          const transport = new OpenAiCompatibleProviderTransport(async (url, init, bounds) => {
            expect(url).toBe(`${env.DEEPSEEK_BASE_URL.replace(/\/$/u, '')}/chat/completions`);
            expect(bounds.pinnedPublicHttps).toBe(true);
            // Only this injected test dependency maps the public endpoint to a local synthetic server.
            return fetchBounded(`http://127.0.0.1:${address.port}/${fixture.localPath ?? fixture.schema}`, init, { ...bounds, pinnedPublicHttps: false });
          });
          const response = await transport.generate(route, prepared.generationBody, Date.now() + 5_000);
          if ('expectLegacyPlanFailure' in fixture) {
            expect(() => adapter.extract(request, route, prepared, response.body)).toThrow(OpenAiCompatibleProviderError);
            continue;
          }
          const extracted = adapter.extract(request, route, prepared, response.body);
          expect(extracted.usage).toEqual({ inputTokens: 120, outputTokens: 80 });
          if (fixture.expectPlanValidationFailure || fixture.failureField) {
            expect(extracted.result).toEqual(fixture.expectPlanValidationFailure
              ? { planValidationFailure: true, planValidation: { version: 1,
                reason: fixture.finishReason === 'length' ? 'TRUNCATED' : 'INVALID_SCHEMA',
                issues: fixture.finishReason === 'length' ? [] : [{ path: 'brief', code: 'custom' }] } }
              : { [fixture.failureField!]: true });
            expect(extracted.responseHash).toMatch(/^[a-f0-9]{64}$/u);
            const missingUsage = { ...(response.body as Record<string, unknown>) };
            delete missingUsage.usage;
            expect(() => adapter.extract(request, route, prepared, missingUsage)).toThrow(OpenAiCompatibleProviderError);
          } else {
            expect(extracted.result).toHaveProperty(fixture.field!);
            if (fixture.localPath === 'quality-analyze') {
              const normalized = (extracted.result as any).artifact;
              const claim = normalized.claims[0];
              expect(claim.claimId).not.toBe('c1');
              expect(claim.candidateId).toBe('candidate-q1');
              expect(claim.evidenceIds).toEqual(['ev1']);
              expect(normalized.goalAssessments[0].criteria[0].claimIds).toEqual([claim.claimId]);
              scopedClaimIds.push(claim.claimId);
            }
            if (fixture.localPath === 'quality-plan-valid') {
              const plan = (extracted.result as any).plan;
              expect(plan.subQuestions).toHaveLength(8);
              expect(plan.queries).toHaveLength(12);
              expect(plan.brief.goals.map((goal: { goalId: string }) => goal.goalId)).toEqual(plan.subQuestions.map((question: { questionId: string }) => question.questionId));
            }
          }
        }
      }
      expect(scopedClaimIds).toHaveLength(2);
      expect(scopedClaimIds[0]).toBe(scopedClaimIds[1]);
      expect(received).toHaveLength(cases.length * 2);
      expect(received.slice(0, cases.length).every(row => row.authorization === 'Bearer test-key-a' && row.model === 'vendor-a/flash')).toBe(true);
      expect(received.slice(cases.length).every(row => row.authorization === 'Bearer test-key-b' && row.model === 'vendor-b/flash')).toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });

  it('uses a text-only quality synthesis wire profile and safe stage diagnostics', () => {
    const base = { capability: 'research-text', configured: true, maxPromptBytes: 256_000,
      maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
    const env = { NODE_ENV: 'development', DEEPSEEK_API_KEY: 'test-key',
      DEEPSEEK_BASE_URL: 'https://gateway.example.net/compatible/v1/', DEEPSEEK_MODEL: 'vendor/flash' };
    const route = loadDeepSeekServingProfile(base, true, env)!;
    const asOf = new Date().toISOString();
    const brief = { version: 1, objective: 'Build a clear report', audience: 'Engineering team', language: 'en', scope: 'MVP plan',
      exclusions: [], assumptions: [], deliverables: [{ deliverableId: 'deliverable-1', title: 'Plan' }],
      goals: [{ goalId: 'goal-1', question: 'How should the MVP be delivered?', priority: 'CORE', answerCriteria: ['Give a feasible sequence'],
        evidenceNeeds: ['Official guidance'], deliverableIds: ['deliverable-1'] }],
      queryPlan: [{ queryId: 'query-1', goalIds: ['goal-1'], query: 'MVP delivery sequence', publisherFamilies: ['postgresql-docs'], purpose: 'implementation' }] };
    const commonInput = { goal: brief.objective, language: 'en', asOf, qualityVersion: 1, contentVersion: 1, brief,
      subQuestions: [{ questionId: 'goal-1', question: brief.goals[0]!.question, desiredEvidenceKind: 'MANUAL' }],
      artifacts: [], selectedExcerpts: [] };
    const makeRequest = (inputSchema: string, input: unknown) => ({ purpose: 'research-text' as const, inputSchema: inputSchema as any,
      dataPolicy: 'GENERAL' as const, consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
      input, options: { maxOutputTokens: 12_000 } });
    const adapter = new OpenAiCompatibleProviderAdapter();
    const reportText = '# Delivery plan\n\n## [goal-1] MVP\nStart with a modular MVP and validate scoring assumptions. [ev-1]';
    const request = makeRequest('research.synthesize.v2', commonInput);
    const prepared = adapter.prepare(request as any, route);
    expect(JSON.parse(prepared.generationBody)).not.toHaveProperty('response_format');
    expect(prepared.canonicalStep?.outputMode).toBe('TEXT');
    expect(prepared.canonicalStep?.schemaName).toBe('research_report_text_v1');
    const response = { id: 'synthetic', model: route.model, choices: [{ finish_reason: 'stop', message: {
      content: reportText, reasoning_content: 'private reasoning must never be stored',
    } }], usage: { prompt_tokens: 101, completion_tokens: 203 } };
    const extracted = adapter.extract(request as any, route, prepared, response);
    expect(extracted.result).toEqual({ reportText });
    expect(JSON.stringify(extracted.result)).not.toContain('private reasoning');
    expect(extracted.usage).toEqual({ inputTokens: 101, outputTokens: 203 });

    for (const [content, finishReason, code] of [
      ['', 'stop', 'EMPTY_CONTENT'], ['partial report', 'length', 'TRUNCATED'],
    ] as const) {
      const failed = adapter.extract(request as any, route, prepared, { ...response, choices: [{ finish_reason: finishReason,
        message: { content, reasoning_content: 'reasoning-only body' } }] });
      expect(failed.result).toEqual({ failure: { version: 1, stage: 'SYNTHESIS', code, ...(code === 'TRUNCATED' ? { finishReason: 'LENGTH' } : {}) } });
      expect(JSON.stringify(failed.result)).not.toContain('reasoning-only');
      expect(failed.usage).toEqual({ inputTokens: 101, outputTokens: 203 });
    }

    const planRequest = makeRequest('research.plan.v2', { goal: brief.objective, language: 'en', qualityVersion: 1, contentVersion: 1,
      allowedPublishers: Array.from({ length: 9 }, (_, index) => `publisher-${index + 1}`) });
    const planPrepared = adapter.prepare(planRequest as any, route);
    const writerBrief = { objective: brief.objective, audience: 'Engineering team', scope: 'MVP plan', exclusions: [], assumptions: [],
      publisherFamilies: Array.from({ length: 9 }, (_, index) => `publisher-${index + 1}`), deliverables: ['Plan'],
      goals: [{ question: brief.goals[0]!.question, priority: 'CORE', answerCriteria: ['Give a feasible sequence'], evidenceNeeds: ['Official guidance'], queries: ['MVP delivery sequence'] }] };
    const planOutput = { version: 2, researchMode: 'GENERAL_RESEARCH', outputProfile: { includeArchitectureBlueprint: false,
      includeComparisonMatrix: false, includeSkillLinks: false }, brief: writerBrief, clarificationNeeded: false };
    const planResult = adapter.extract(planRequest as any, route, planPrepared, { ...response,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(planOutput) } }] });
    expect((planResult.result.plan as any).subQuestions).toEqual([{ questionId: 'goal-1', question: brief.goals[0]!.question, desiredEvidenceKind: 'MANUAL' }]);
    expect((planResult.result.plan as any).publisherFamilies).toHaveLength(8);
    expect((planResult.result.plan as any).brief.queryPlan[0].queryId).toBe('query-1');

    const reviewInput = { ...commonInput, draftText: reportText };
    const reviewRequest = makeRequest('research.review.v1', reviewInput);
    const reviewPrepared = adapter.prepare(reviewRequest as any, route);
    const invalidJson = adapter.extract(reviewRequest as any, route, reviewPrepared, { ...response,
      choices: [{ finish_reason: 'stop', message: { content: 'not JSON' } }] });
    expect(invalidJson.result).toEqual({ failure: { version: 1, stage: 'REVIEW', code: 'INVALID_JSON' } });
    const schemaMismatch = adapter.extract(reviewRequest as any, route, reviewPrepared, { ...response,
      choices: [{ finish_reason: 'stop', message: { content: '{}' } }] });
    expect(schemaMismatch.result).toEqual({ failure: { version: 1, stage: 'REVIEW', code: 'SCHEMA_MISMATCH' } });

    const analyzeInput = { goal: brief.objective, language: 'en', researchMode: 'GENERAL_RESEARCH', asOf, qualityVersion: 1, contentVersion: 1,
      brief, stepId: 'analyze-1', basisHash: 'a'.repeat(64), questionIds: ['goal-1'],
      subQuestions: [{ questionId: 'goal-1', question: brief.goals[0]!.question, desiredEvidenceKind: 'MANUAL' }],
      evidenceRefs: [{ evidenceId: 'ev-1', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs', title: 'Manual', locator: 'section:1',
        retrievedAt: asOf, contentHash: 'b'.repeat(64), rightsRef: 'POSTGRESQL_DOC_LICENSE', excerpt: 'Documented evidence.', stale: false }] };
    const analyzeRequest = makeRequest('research.analyze.v2', analyzeInput);
    const analyzePrepared = adapter.prepare(analyzeRequest as any, route);
    for (const [content, finishReason, code] of [
      ['', 'stop', 'EMPTY_CONTENT'], ['{', 'stop', 'INVALID_JSON'], ['null', 'stop', 'SCHEMA_MISMATCH'],
      ['{}', 'length', 'TRUNCATED'],
    ] as const) {
      const failed = adapter.extract(analyzeRequest as any, route, analyzePrepared, { ...response,
        choices: [{ finish_reason: finishReason, message: { content } }] });
      expect(failed.result).toEqual({ failure: { version: 1, stage: 'ANALYZE', code,
        ...(code === 'TRUNCATED' ? { finishReason: 'LENGTH' } : {}) } });
      expect(failed.usage).toEqual({ inputTokens: 101, outputTokens: 203 });
    }
  });
});
