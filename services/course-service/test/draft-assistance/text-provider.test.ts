import { describe, expect, it, vi } from 'vitest';
import {
  DraftTextProviderAdapter,
  ProviderAdapterError,
  type ProviderCandidate,
} from '../../src/draft-assistance/text-provider.js';

const schema = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    citations: {
      type: 'array',
      items: {
        type: 'object',
        properties: { sourceId: { type: 'string' } },
        required: ['sourceId'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'citations'],
  additionalProperties: false,
};

const primary: ProviderCandidate = { provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'gemini-test-key' };
const control: ProviderCandidate = { provider: 'gemini', model: 'gemini-3.6-flash', apiKey: 'gemini-test-key' };
const fallback: ProviderCandidate = { provider: 'groq', model: 'openai/gpt-oss-120b', apiKey: 'groq-test-key' };

function request(overrides: Record<string, unknown> = {}) {
  return {
    dataClassification: 'SYNTHETIC' as const,
    prompt: 'Draft a concise, source-grounded summary.',
    schema,
    candidates: [primary],
    fetcher: vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"summary":"raw draft","citations":[]}' }] } }],
      usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 8, totalTokenCount: 20, privateCounter: 99 },
    }), {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'x-ratelimit-limit-requests': '30',
        'x-ratelimit-remaining-tokens': '7999',
        'x-ratelimit-reset-requests': '6s',
        'x-private-header': 'must-not-escape',
      },
    })),
    ...overrides,
  };
}

describe('DraftTextProviderAdapter', () => {
  it('uses the bounded total deadline for an explicit single attempt without retrying 503', async () => {
    const input = request({ singleAttempt: true, fetcher: vi.fn(async () => new Response('{}', { status: 503 })) });
    await expect(new DraftTextProviderAdapter(input.fetcher as typeof fetch).generate(input as never)).rejects.toMatchObject({ attemptCount: 1, code: 'PROVIDER_UNAVAILABLE' });
    expect(input.fetcher).toHaveBeenCalledTimes(1);
  });

  it('allows a single bounded generation to finish after ten seconds', async () => {
    vi.useFakeTimers();
    try {
      const input = request({ singleAttempt: true, fetcher: vi.fn(async () => {
        await new Promise(resolve => setTimeout(resolve, 12_000));
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"summary":"complete","citations":[]}' }] } }] }), { status: 200 });
      }) });
      const pending = new DraftTextProviderAdapter(input.fetcher as typeof fetch).generate(input as never);
      await vi.advanceTimersByTimeAsync(12_000);
      expect(await pending).toMatchObject({ text: '{"summary":"complete","citations":[]}', attemptCount: 1 });
    } finally { vi.useRealTimers(); }
  });
  it.each(['UNKNOWN', 'PRIVATE_LEARNER'])('rejects %s data before any provider call', async (dataClassification) => {
    const input = request({ dataClassification, candidates: [primary, fallback] });
    const adapter = new DraftTextProviderAdapter(input.fetcher as unknown as typeof fetch);

    await expect(adapter.generate(input as never)).rejects.toMatchObject<Partial<ProviderAdapterError>>({
      code: 'DATA_CLASSIFICATION_NOT_ALLOWED', attemptCount: 0,
    });
    expect(input.fetcher).not.toHaveBeenCalled();
  });

  it('sends Gemini JSON format and LOW thinking with clamped output and sanitized metadata', async () => {
    const input = request({ maxOutputTokens: 99_000 });
    const adapter = new DraftTextProviderAdapter(input.fetcher as unknown as typeof fetch);

    const result = await adapter.generate(input as never);

    expect(result.text).toBe('{"summary":"raw draft","citations":[]}');
    expect(result.attemptCount).toBe(1);
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 8, totalTokens: 20 });
    expect(result.rateLimits).toEqual({ requestLimit: 30, tokenRemaining: 7999 });
    const [url, init] = input.fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(url).toContain('/v1beta/models/gemini-3.8-flash:generateContent');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('gemini-test-key');
    expect(body.generationConfig).toMatchObject({
      maxOutputTokens: 2000,
      responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } },
      thinkingConfig: { thinkingLevel: 'LOW' },
    });
  });

  it('uses Groq strict JSON schema and disables GPT-OSS reasoning output', async () => {
    const input = request({
      candidates: [fallback],
      fetcher: vi.fn(async () => new Response(JSON.stringify({
        choices: [{ message: { content: '{"summary":"raw draft","citations":[]}' } }],
        usage: { prompt_tokens: 3, completion_tokens: 5, total_tokens: 8, ignored: 100 },
      }), { status: 200, headers: { 'content-type': 'application/json' } })),
    });
    const adapter = new DraftTextProviderAdapter(input.fetcher as unknown as typeof fetch);

    const result = await adapter.generate(input as never);

    expect(result.provider).toBe('groq');
    expect(result.model).toBe('openai/gpt-oss-120b');
    expect(result.usage).toEqual({ inputTokens: 3, outputTokens: 5, totalTokens: 8 });
    const [url, init] = input.fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer groq-test-key');
    expect(body).toMatchObject({
      model: 'openai/gpt-oss-120b',
      max_completion_tokens: 2000,
      reasoning_effort: 'low',
      include_reasoning: false,
      response_format: { type: 'json_schema', json_schema: { strict: true, schema } },
    });
  });

  it('uses one request-wide 503 retry, then advances only through explicit candidates', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: 'fallback text' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const input = request({ candidates: [primary, control, fallback], fetcher });
    const adapter = new DraftTextProviderAdapter(input.fetcher as unknown as typeof fetch);

    const result = await adapter.generate(input as never);

    expect(result.text).toBe('fallback text');
    expect(result.provider).toBe('groq');
    expect(result.attemptCount).toBe(4);
    expect(result.attempts.map(({ provider, model, code, status }) => ({ provider, model, code, status }))).toEqual([
      { provider: 'gemini', model: 'gemini-3.8-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 },
      { provider: 'gemini', model: 'gemini-3.8-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 },
      { provider: 'gemini', model: 'gemini-3.6-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 },
      { provider: 'groq', model: 'openai/gpt-oss-120b', code: 'OK', status: 200 },
    ]);
    expect(result.attempts.every(({ latencyMs }) => Number.isSafeInteger(latencyMs) && latencyMs >= 0)).toBe(true);
    expect(JSON.stringify(result.attempts)).not.toContain('gemini-test-key');
    expect(JSON.stringify(result.attempts)).not.toContain('groq-test-key');
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('gemini-3.8-flash');
    expect(String(fetcher.mock.calls[1]?.[0])).toContain('gemini-3.8-flash');
    expect(String(fetcher.mock.calls[2]?.[0])).toContain('gemini-3.6-flash');
    expect(String(fetcher.mock.calls[3]?.[0])).toBe('https://api.groq.com/openai/v1/chat/completions');
  });

  it('uses an explicitly listed fallback after a timed out attempt while the total deadline remains', async () => {
    const fetcher = vi.fn()
      .mockImplementationOnce((_url: RequestInfo | URL, init?: RequestInit) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('private timeout detail', 'AbortError')), { once: true });
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: 'fallback text' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const input = request({ candidates: [primary, fallback], timeoutMs: 240, fetcher });
    const adapter = new DraftTextProviderAdapter(fetcher as unknown as typeof fetch);

    const result = await adapter.generate(input as never);

    expect(result.text).toBe('fallback text');
    expect(result.attemptCount).toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('does not fallback for a non-timeout network error', async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError('private network diagnostic'));
    const adapter = new DraftTextProviderAdapter(fetcher as unknown as typeof fetch);

    try {
      await adapter.generate(request({ candidates: [primary, fallback] }) as never);
      throw new Error('expected the adapter to reject the network error');
    } catch (error) {
      expect(error).toMatchObject<Partial<ProviderAdapterError>>({
        code: 'PROVIDER_NETWORK_ERROR',
        attemptCount: 1,
        attempts: [{ provider: 'gemini', model: 'gemini-3.8-flash', code: 'PROVIDER_NETWORK_ERROR', status: null }],
      });
      expect(JSON.stringify(error)).not.toContain('private network diagnostic');
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('returns successful raw text for owner validation and never switches after invalid JSON output', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'not json from the model' }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const adapter = new DraftTextProviderAdapter(fetcher as unknown as typeof fetch);

    const result = await adapter.generate(request({ candidates: [primary, fallback] }) as never);

    expect(result.text).toBe('not json from the model');
    expect(result.attemptCount).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('classifies sanitized 400 schema errors and never falls back or exposes provider text', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      error: {
        type: 'invalid_request_error',
        code: 'json_validate_failed',
        message: 'sensitive provider body and secret marker',
      },
    }), { status: 400, headers: { 'content-type': 'application/json' } }));
    const input = request({ candidates: [primary, control, fallback], fetcher });
    const adapter = new DraftTextProviderAdapter(fetcher as unknown as typeof fetch);

    try {
      await adapter.generate(input as never);
      throw new Error('expected the adapter to reject the provider schema error');
    } catch (error) {
      expect(error).toMatchObject<Partial<ProviderAdapterError>>({
        code: 'MODEL_OUTPUT_INVALID', providerCode: 'json_validate_failed', attemptCount: 1,
        attempts: [{ provider: 'gemini', model: 'gemini-3.8-flash', code: 'MODEL_OUTPUT_INVALID', status: 400 }],
      });
      expect((error as Error).message).not.toContain('sensitive provider body');
      expect((error as Error).message).not.toContain('secret marker');
      expect(JSON.stringify(error)).not.toContain('secret marker');
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, 'PROVIDER_ACCESS_DENIED'],
    [403, 'PROVIDER_ACCESS_DENIED'],
    [404, 'PROVIDER_MODEL_NOT_FOUND'],
    [429, 'PROVIDER_RATE_LIMIT'],
    [500, 'PROVIDER_ERROR'],
  ])('does not retry or fall back after provider status %i', async (status, code) => {
    const fetcher = vi.fn(async () => new Response('{"secret":"must not escape"}', { status }));
    const adapter = new DraftTextProviderAdapter(fetcher as unknown as typeof fetch);

    await expect(adapter.generate(request({ candidates: [primary, control, fallback] }) as never))
      .rejects.toMatchObject<Partial<ProviderAdapterError>>({
        code,
        attemptCount: 1,
        attempts: [{ provider: 'gemini', model: 'gemini-3.8-flash', code, status }],
      });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects a prompt over the input byte cap and schemas with optional fields before calling a provider', async () => {
    const fetcher = vi.fn();
    const adapter = new DraftTextProviderAdapter(fetcher as unknown as typeof fetch);

    await expect(adapter.generate(request({ prompt: 'é'.repeat(12_001), fetcher }) as never))
      .rejects.toMatchObject<Partial<ProviderAdapterError>>({ code: 'INPUT_TOO_LARGE', attemptCount: 0 });
    await expect(adapter.generate(request({
      schema: { type: 'object', properties: { summary: { type: 'string' }, optional: { type: 'string' } }, required: ['summary'], additionalProperties: false },
      fetcher,
    }) as never)).rejects.toMatchObject<Partial<ProviderAdapterError>>({ code: 'SCHEMA_INVALID', attemptCount: 0 });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
