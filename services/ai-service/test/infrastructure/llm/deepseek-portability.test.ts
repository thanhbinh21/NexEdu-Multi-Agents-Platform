import { createServer } from 'node:http';
import { once } from 'node:events';
import { describe, expect, it } from 'vitest';
import { fetchBounded } from '@lms/nestjs-common';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
import { GroqProviderAdapter, GroqProviderTransport } from '../../../src/infrastructure/llm/groq-provider.js';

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
    const cases = [
      { schema: 'research.plan.v2', input: { goal: common.goal, language: 'en', allowedPublishers: ['postgresql-docs'] },
        output: { version: 2, researchMode: 'GENERAL_RESEARCH', subQuestions, queries: ['transaction atomicity'],
          publisherFamilies: ['postgresql-docs'], initialActions: [] }, field: 'plan' },
      { schema: 'research.analyze.v2', input: { ...common, stepId: artifact.stepId, basisHash: artifact.basisHash,
        questionIds: ['q1'], evidenceRefs: [evidence] }, output: artifact, field: 'artifact' },
      { schema: 'research.synthesize.v2', input: { ...common, artifacts: [artifact], selectedExcerpts: [evidence] },
        output: { version: 1, status: 'INSUFFICIENT_EVIDENCE', summary: 'More evidence is needed.', findings: [],
          sources: [], limitations: ['Synthetic contract fixture only'], asOf }, field: 'result' },
    ];
    const received: Array<{ path?: string; authorization?: string; model: string }> = [];
    const server = createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      received.push({ path: req.url, authorization: req.headers.authorization, model: body.model });
      expect(body.response_format).toEqual({ type: 'json_object' });
      expect(body.max_tokens).toBe(2_000);
      const fixture = cases.find(item => `/${item.schema}` === req.url)!;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'synthetic-contract', model: body.model,
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fixture.output) } }],
        usage: { prompt_tokens: 120, completion_tokens: 80 } }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address() as { port: number };
      const base = { capability: 'research-text', configured: true, maxPromptBytes: 256_000,
        maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
      const adapter = new GroqProviderAdapter();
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
          const transport = new GroqProviderTransport(async (url, init, bounds) => {
            expect(url).toBe(`${env.DEEPSEEK_BASE_URL.replace(/\/$/u, '')}/chat/completions`);
            expect(bounds.pinnedPublicHttps).toBe(true);
            // Only this injected test dependency maps the public endpoint to a local synthetic server.
            return fetchBounded(`http://127.0.0.1:${address.port}/${fixture.schema}`, init, { ...bounds, pinnedPublicHttps: false });
          });
          const response = await transport.generate(route, prepared.generationBody, Date.now() + 5_000);
          const extracted = adapter.extract(request, route, prepared, response.body);
          expect(extracted.result).toHaveProperty(fixture.field);
          expect(extracted.usage).toEqual({ inputTokens: 120, outputTokens: 80 });
        }
      }
      expect(received).toHaveLength(6);
      expect(received.slice(0, 3).every(row => row.authorization === 'Bearer test-key-a' && row.model === 'vendor-a/flash')).toBe(true);
      expect(received.slice(3).every(row => row.authorization === 'Bearer test-key-b' && row.model === 'vendor-b/flash')).toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });
});
