import { describe, expect, it } from 'vitest';
import { AiProviderRegistry } from '../../../src/infrastructure/llm/provider-registry.js';
import { OpenRouterProviderAdapter } from '../../../src/infrastructure/llm/openrouter-provider.js';
import { openRouterAccountBinding, OpenRouterProviderTransport } from '../../../src/infrastructure/llm/openrouter-provider.js';
import { type fetchBounded } from '@lms/nestjs-common';
import { vi } from 'vitest';
import type { ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';

const profile = {
  capability: 'operator-decision', enabled: true, configured: true, provider: 'openrouter', model: 'inclusionai/ling-3.2-flash:free',
  endpoint: 'https://openrouter.ai/api/v1/chat/completions', endpointTag: 'antdigital/fp8', accountAlias: 'approved-account',
  projectId: null, apiKey: 'not-a-real-key', routeVersion: 'explicit-route', profileVersion: 'openrouter-test-v1',
  termsVersion: 'openrouter-terms-v1', policyVersion: 'operator-policy-v1', requiredScope: 'ai:operator:use', timeoutMs: 30_000,
  maxPromptBytes: 24_000, maxSchemaBytes: 16_000, maxInputTokens: 8_000, maxOutputTokens: 512, limits: null,
  pricing: { version: 'openrouter-zero-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
    actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 1_000_000n, globalDailyUsdMicros: 1_000_000n },
} as ProviderProfile;

const request: any = {
  purpose: 'operator-decision', inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL',
  consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
  input: { reviewedGoal: 'Giải thích đoạn SQL: SELECT 1; ✅', checkpoint: { observations: [] },
    toolSchemas: [{ name: 'reply_to_user' }, { name: 'ask_user' }, { name: 'stop_operator' }], sourceRefs: [], policyVersion: profile.policyVersion },
  options: { maxOutputTokens: 256 },
};
const adapter = new OpenRouterProviderAdapter(new AiProviderRegistry());
const prepared = adapter.prepare(request, profile);
const completion = (calls: unknown[] = [{ id: 'call-1', type: 'function', function: { name: 'reply_to_user', arguments: '{"text":"Use SELECT 1 for a constant result."}' } }]) => ({
  id: 'gen_01', model: profile.model, choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: calls } }],
  usage: { prompt_tokens: 12, completion_tokens: 8, completion_tokens_details: { reasoning_tokens: 2 }, cost: '0.0000031' },
});

describe('OpenRouter provider adapter', () => {
  it('uses the real account allowance and fails closed when account binding or quota proof drifts', async () => {
    const owner = { creator_user_id: 'fixture-user', organization_id: null, workspace_id: null };
    const data = { ...owner, is_free_tier: true, is_management_key: false, is_provisioning_key: false,
      free_model_daily_requests: { used: 49, limit: 50, remaining: 1 } };
    const bound = { ...profile, operationalOpenRouter: { rpm: 20, accountBinding: openRouterAccountBinding(profile.apiKey!, owner)! } };
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe('https://openrouter.ai/api/v1/key');
      expect(init?.method).toBe('GET');
      expect(init?.body).toBeUndefined();
      return Response.json({ data });
    });
    const transport = new OpenRouterProviderTransport(fetcher as unknown as typeof fetchBounded);
    await expect(transport.inspectOperationalQuota(bound, Date.now() + 2_000)).resolves.toBe(1);
    data.free_model_daily_requests = { used: 51, limit: 50, remaining: 0 };
    await expect(transport.inspectOperationalQuota(bound, Date.now() + 2_000)).resolves.toBe(0);
    data.free_model_daily_requests.remaining = 50;
    await expect(transport.inspectOperationalQuota(bound, Date.now() + 2_000)).rejects.toMatchObject({ category: 'PRECONDITION_FAILED' });
    data.free_model_daily_requests.remaining = 0;
    data.creator_user_id = 'other-user';
    await expect(transport.inspectOperationalQuota(bound, Date.now() + 2_000)).rejects.toMatchObject({ category: 'PRECONDITION_FAILED' });
  });

  it('projects canonical operator prompt and tools into one zero-price, no-fallback completion request', () => {
    const body = JSON.parse(prepared.generationBody);
    expect(body.messages[0]).toMatchObject({ role: 'system' });
    expect(body.messages[1]).toMatchObject({ role: 'user' });
    expect(body.messages[1].content).toContain('Giải thích đoạn SQL: SELECT 1; ✅');
    expect(body.tools.map((tool: any) => tool.function.name)).toEqual(['ask_user', 'reply_to_user', 'stop_operator']);
    expect(body.tool_choice).toBe('required');
    expect(body.parallel_tool_calls).toBeUndefined();
    expect(body.provider).toEqual({ allow_fallbacks: false, only: ['antdigital/fp8'], require_parameters: true,
      max_price: { prompt: 0, completion: 0, request: 0 }, data_collection: 'deny', zdr: true });
    expect(body.models).toBeUndefined();
    expect(prepared.inputEstimateTokens).toBe(Buffer.byteLength(prepared.countTokensBody, 'utf8') + 1_024);
  });

  it('accepts exactly one allowed canonical tool call and retains usage and response identity', () => {
    const result = adapter.extract(request, profile, prepared, completion());
    expect(result.result.decision).toEqual({ kind: 'reply', text: 'Use SELECT 1 for a constant result.' });
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 8 });
    expect(result.providerRequestId).toBe('gen_01');
    expect(result.actualUsdMicros).toBe(4n);
  });

  it('rejects multiple tool calls while carrying known usage forward for accounting', () => {
    const two = completion([...(completion() as any).choices[0].message.tool_calls,
      { id: 'call-2', type: 'function', function: { name: 'stop_operator', arguments: '{"reason":"OUTSIDE_SCOPE"}' } }]);
    expect(() => adapter.extract(request, profile, prepared, two)).toThrowError(expect.objectContaining({
      name: 'OpenRouterProviderError', usage: { inputTokens: 12, outputTokens: 8 },
    }));
  });

  it('rejects unexpected response models without losing valid usage', () => {
    expect(() => adapter.extract(request, profile, prepared, { ...completion(), model: 'different/model' }))
      .toThrowError(expect.objectContaining({ name: 'OpenRouterProviderError', usage: { inputTokens: 12, outputTokens: 8 } }));
  });

  it('journals before one bounded POST and never retries a failed transport', async () => {
    const order: string[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      order.push(`fetch:${String(url)}`);
      expect(init?.method).toBe('POST');
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer not-a-real-key');
      return Response.json(completion());
    });
    const transport = new OpenRouterProviderTransport(fetcher as unknown as typeof fetchBounded);
    const result = await transport.generate(profile, prepared.generationBody, Date.now() + 2_000, undefined, () => { order.push('journal'); });
    expect(order).toEqual(['journal', 'fetch:https://openrouter.ai/api/v1/chat/completions']);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(result.body).toEqual(completion());
  });

  it('returns an HTTP200 error envelope for adapter parsing so known usage and cost can be settled centrally', async () => {
    const fetcher = vi.fn(async () => Response.json({ id: 'or-err-1', error: { message: 'sensitive provider detail' },
      usage: { prompt_tokens: 2, completion_tokens: 1, cost: '0.000025' } }));
    const transport = new OpenRouterProviderTransport(fetcher as unknown as typeof fetchBounded);
    const result = await transport.generate(profile, prepared.generationBody, Date.now() + 2_000);
    expect(() => new OpenRouterProviderAdapter().extract(request, profile, prepared, result.body)).toThrowError(expect.objectContaining({
      name: 'OpenRouterProviderError', category: 'MALFORMED_RESPONSE', dispatchCertainty: 'SENT',
      usage: { inputTokens: 2, outputTokens: 1 }, actualUsdMicros: 25n, reportedCostStatus: 'REPORTED',
    }));
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('marks cost metadata as malformed separately from omitted free-tier cost', () => {
    const adapter = new OpenRouterProviderAdapter();
    const invalid = completion(); (invalid.usage as any).cost = 'not-a-number';
    const extracted = adapter.extract(request, profile, prepared, invalid);
    expect(extracted).toMatchObject({ reportedCostStatus: 'MALFORMED' });
    expect(extracted.actualUsdMicros).toBeUndefined();
    const omitted = completion(); delete (omitted.usage as any).cost;
    expect(adapter.extract(request, profile, prepared, omitted)).toMatchObject({ reportedCostStatus: 'MISSING' });
  });

  it('retains malformed cost status when semantic output validation also fails', () => {
    const invalidOutput = completion();
    (invalidOutput.usage as any).cost = 'not-a-number';
    (invalidOutput.choices as any[])[0].message.tool_calls = [{ type: 'function', function: { name: 'bad_tool', arguments: '{}' } }];
    try {
      new OpenRouterProviderAdapter().extract(request, profile, prepared, invalidOutput);
      throw new Error('expected malformed output');
    } catch (error) {
      expect(error).toMatchObject({ name: 'OpenRouterProviderError', category: 'MALFORMED_RESPONSE',
        usage: { inputTokens: expect.any(Number), outputTokens: expect.any(Number) }, reportedCostStatus: 'MALFORMED' });
    }
  });

  it('keeps bounded-connect failure certainty as unknown and does not retry', async () => {
    const fetcher = vi.fn(async () => { throw new Error('provider raw detail'); });
    const transport = new OpenRouterProviderTransport(fetcher as unknown as typeof fetchBounded);
    await expect(transport.generate(profile, prepared.generationBody, Date.now() + 2_000)).rejects.toMatchObject({
      name: 'OpenRouterProviderError', category: 'TRANSPORT_FAILURE', dispatchCertainty: 'UNKNOWN',
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('tolerates empty or whitespace-only message.content when one valid tool call is returned while rejecting non-empty text', () => {
    for (const emptyContent of ['', '   \n\t  ']) {
      const res = completion();
      (res.choices[0]!.message as any).content = emptyContent;
      expect(adapter.extract(request, profile, prepared, res).result.decision)
        .toEqual({ kind: 'reply', text: 'Use SELECT 1 for a constant result.' });
    }
    const nonEmpty = completion();
    (nonEmpty.choices[0]!.message as any).content = 'unexpected narration';
    expect(() => adapter.extract(request, profile, prepared, nonEmpty)).toThrowError(expect.objectContaining({
      name: 'OpenRouterProviderError', category: 'MALFORMED_RESPONSE', malformedDetail: 'NON_EMPTY_CONTENT',
    }));
  });

  it('escapes raw literal newlines/tabs only inside JSON string literals when finish_reason is not length, failing closed otherwise', () => {
    const rawNewlineArgs = '{"text":"Line 1\nLine 2\r\n\tIndented"}';
    const withRawNewline = completion([{ id: 'call-1', type: 'function',
      function: { name: 'reply_to_user', arguments: rawNewlineArgs } }]);
    expect(adapter.extract(request, profile, prepared, withRawNewline).result.decision).toEqual({
      kind: 'reply', text: 'Line 1\nLine 2\r\n\tIndented',
    });

    const truncated = completion([{ id: 'call-1', type: 'function',
      function: { name: 'reply_to_user', arguments: rawNewlineArgs } }]);
    (truncated.choices[0] as any).finish_reason = 'length';
    expect(() => adapter.extract(request, profile, prepared, truncated)).toThrowError(expect.objectContaining({
      category: 'MALFORMED_RESPONSE', malformedDetail: 'FINISH_LENGTH',
    }));

    const brokenJson = completion([{ id: 'call-1', type: 'function',
      function: { name: 'reply_to_user', arguments: '{"text":"unclosed' } }]);
    expect(() => adapter.extract(request, profile, prepared, brokenJson)).toThrowError(expect.objectContaining({
      category: 'MALFORMED_RESPONSE', malformedDetail: 'ARGS_JSON_INVALID',
    }));
  });

  it('cleans leaked tool-argument suffix and validates strict Companion schema on OpenRouter COMPANION extraction', () => {
    const companionReq: any = {
      purpose: 'companion-text',
      inputSchema: 'companion.generation.v1',
      dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
      input: {
        approvedProfile: { id: 'companion.default', version: 'profile-v1' },
        query: 'Giải thích SQL JOIN',
        messages: [],
        passages: [],
        retrievalReason: 'NO_MATCH',
      },
      options: { maxOutputTokens: 256 },
    };
    const preparedCompanion = adapter.prepare(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' });
    const cleaned = adapter.extract(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' },
      preparedCompanion, completion([{
        id: 'call-1', type: 'function',
        function: {
          name: 'answer_learning',
          arguments: JSON.stringify({
            groundingStatus: 'GENERAL',
            blocks: [{ text: 'SQL JOIN kết hợp hai bảng. "}],groundingStatus:', evidence: 'GENERAL', citationRefs: [] }],
          }),
        },
      }]));
    expect((cleaned.result as any).functionCall.args.blocks[0].text).toBe('SQL JOIN kết hợp hai bảng.');

    expect(() => adapter.extract(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' },
      preparedCompanion, completion([{
        id: 'call-1', type: 'function',
        function: { name: 'answer_learning', arguments: JSON.stringify({ groundingStatus: 'GENERAL', blocks: [] }) },
      }]))).toThrowError(expect.objectContaining({
      category: 'MALFORMED_RESPONSE', malformedDetail: expect.stringMatching(/^COMPANION_SCHEMA_INVALID/u),
    }));

    const generalWithRef = adapter.extract(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' },
      preparedCompanion, completion([{
        id: 'call-1', type: 'function',
        function: {
          name: 'answer_learning',
          arguments: JSON.stringify({
            groundingStatus: 'GENERAL',
            blocks: [{ text: 'if x > 0:\n    print("positive")', evidence: 'GENERAL', citationRefs: ['c6169f5a-30cc-405c-a1a8-974f76759dc1'] }],
          }),
        },
      }]));
    expect((generalWithRef.result as any).functionCall.args.blocks[0].citationRefs).toEqual([]);
  });

  it('preserves a structured ResearchUse proposal only for a supplied researchContext', () => {
    const childTaskId = '44444444-4444-4444-8444-444444444444';
    const resultHash = 'c'.repeat(64);
    const selection = { childTaskId, resultHash, usedFindingIds: ['f-pg16'], decisionEffect: 'DECISION' };
    const companionReq: any = {
      ...request,
      purpose: 'companion-text',
      inputSchema: 'companion.generation.v1',
      dataPolicy: 'GENERAL',
      input: {
        approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Use the prior research result',
        messages: [], passages: [], retrievalReason: 'NO_MATCH',
        researchContext: [{ childTaskId, resultHash, workflowEpoch: 1, disposition: 'ANSWER',
          summary: 'PostgreSQL WAL replication result.',
          findings: [{ findingId: 'f-pg16', claim: 'wal_level=logical supports PostgreSQL 16 replication.',
            status: 'SUPPORTED', scopeOrVersion: 'PostgreSQL 16' }] }],
      },
    };
    const preparedCompanion = adapter.prepare(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' });
    const extracted = adapter.extract(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' },
      preparedCompanion, completion([{
        id: 'call-1', type: 'function', function: { name: 'answer_learning', arguments: JSON.stringify({
          groundingStatus: 'GENERAL', blocks: [{ text: 'Use wal_level=logical.', evidence: 'GENERAL', citationRefs: [] }],
          researchUseSelection: selection,
        }) },
      }]));
    expect((extracted.result as any).functionCall.args.researchUseSelection).toEqual(selection);

    const withoutContext = { ...companionReq, input: { ...companionReq.input, researchContext: undefined } };
    const preparedWithoutContext = adapter.prepare(withoutContext, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' });
    const ignored = adapter.extract(withoutContext, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' },
      preparedWithoutContext, completion([{
        id: 'call-1', type: 'function', function: { name: 'answer_learning', arguments: JSON.stringify({
          groundingStatus: 'GENERAL', blocks: [{ text: 'Use wal_level=logical.', evidence: 'GENERAL', citationRefs: [] }],
          researchUseSelection: selection,
        }) },
      }]));
    expect((ignored.result as any).functionCall.args).not.toHaveProperty('researchUseSelection');
  });

  it('safely demotes leakedResearchFindingIds in OpenRouter COMPANION extraction to GENERAL without failing', () => {
    const childTaskId = '44444444-4444-4444-8444-444444444444';
    const resultHash = 'c'.repeat(64);
    const selection = { childTaskId, resultHash, usedFindingIds: ['f-pg16'], decisionEffect: 'DECISION' };
    const companionReq: any = {
      ...request,
      purpose: 'companion-text',
      inputSchema: 'companion.generation.v1',
      dataPolicy: 'GENERAL',
      input: {
        approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Use the prior research result',
        messages: [], passages: [], retrievalReason: 'NO_MATCH',
        researchContext: [{ childTaskId, resultHash, workflowEpoch: 1, disposition: 'ANSWER',
          summary: 'PostgreSQL WAL replication result.',
          findings: [{ findingId: 'f-pg16', claim: 'wal_level=logical supports PostgreSQL 16 replication.',
            status: 'SUPPORTED', scopeOrVersion: 'PostgreSQL 16' }] }],
      },
    };
    const preparedCompanion = adapter.prepare(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' });
    const extracted = adapter.extract(companionReq, { ...profile, capability: 'companion-text', requiredScope: 'ai:companion:use' },
      preparedCompanion, completion([{
        id: 'call-1', type: 'function', function: { name: 'answer_learning', arguments: JSON.stringify({
          groundingStatus: 'GROUNDED',
          blocks: [{ text: 'Use wal_level=logical.', evidence: 'GROUNDED', citationRefs: ['f-pg16'] }],
          researchUseSelection: selection,
        }) },
      }]));
    const args = (extracted.result as any).functionCall.args;
    expect(args.groundingStatus).toBe('GENERAL');
    expect(args.blocks[0]).toEqual({ text: 'Use wal_level=logical.', evidence: 'GENERAL', citationRefs: [] });
    expect(args.researchUseSelection).toEqual(selection);
  });
});
