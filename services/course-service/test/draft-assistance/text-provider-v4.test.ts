import { describe, expect, it, vi } from 'vitest';
import { ProviderAdapterError, type ProviderCandidate } from '../../src/draft-assistance/text-provider.js';
import {
  DraftTextProviderAdapterV4,
  type DraftTextProviderRequestV4,
} from '../../src/draft-assistance/text-provider-v4.js';

const schema = {
  type: 'object',
  properties: { summary: { type: 'string' } },
  required: ['summary'],
  additionalProperties: false,
};

const gemini: ProviderCandidate = { provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'gemini-fake-key' };
const geminiControl: ProviderCandidate = { provider: 'gemini', model: 'gemini-3.6-flash', apiKey: 'gemini-fake-key' };
const groq: ProviderCandidate = { provider: 'groq', model: 'openai/gpt-oss-120b', apiKey: 'groq-fake-key' };

function request(overrides: Partial<DraftTextProviderRequestV4> = {}): DraftTextProviderRequestV4 {
  return {
    dataClassification: 'SYNTHETIC',
    prompt: 'Return a compact JSON object with a summary string.',
    schema,
    responseMode: 'JSON_OBJECT',
    candidates: [gemini],
    ...overrides,
  };
}

it('retains allowlisted quota headers on failed attempts without provider error body', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response('{"error":{"message":"private quota detail"}}', {
    status: 429, headers: { 'retry-after': '30', 'x-ratelimit-remaining-tokens': '0' },
  }));
  const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);
  try {
    await adapter.generate(request({ candidates: [groq] }));
    throw new Error('Expected quota rejection');
  } catch (error) {
    expect(error).toMatchObject({ code: 'PROVIDER_RATE_LIMIT', attempts: [{ rateLimits: { retryAfterSeconds: 30, tokenRemaining: 0 } }] });
    expect(JSON.stringify(error)).not.toContain('private quota detail');
    expect(fetcher).toHaveBeenCalledTimes(1);
  }
});

function geminiInteraction(text: string): Response {
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
    usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('DraftTextProviderAdapterV4', () => {
  it('sends Gemini JSON_OBJECT through the Interactions API without a schema and parses its output step', async () => {
    const fetcher = vi.fn(async () => geminiInteraction('{"summary":"draft"}'));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    const result = await adapter.generate(request());

    expect(result.text).toBe('{"summary":"draft"}');
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 8, totalTokens: 20 });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('gemini-fake-key');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      model: 'gemini-3.8-flash',
      input: 'Return a compact JSON object with a summary string.',
      store: false,
      response_format: { type: 'text', mime_type: 'application/json' },
      generation_config: { max_output_tokens: 2000, thinking_level: 'low' },
    });
    expect(body.response_format).not.toHaveProperty('schema');
    expect(body).not.toHaveProperty('previous_interaction_id');
  });

  it('freezes Groq JSON_OBJECT mode for the request and does not send strict schema controls', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: '{"summary":"draft"}' } }],
      usage: { prompt_tokens: 3, completion_tokens: 5, total_tokens: 8 },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    const result = await adapter.generate(request({ candidates: [groq] }));

    expect(result.text).toBe('{"summary":"draft"}');
    expect(result.provider).toBe('groq');
    expect(result.usage).toEqual({ inputTokens: 3, outputTokens: 5, totalTokens: 8 });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer groq-fake-key');
    const body = JSON.parse(String(init.body));
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body).not.toHaveProperty('schema');
    expect(body.response_format).not.toHaveProperty('json_schema');
    expect(body).toMatchObject({ max_completion_tokens: 2000, include_reasoning: false, stream: false });
  });

  it.each(['gemini', 'groq'] as const)('keeps explicit JSON_SCHEMA mode for %s requests', async (provider) => {
    const candidate = provider === 'gemini' ? gemini : groq;
    const fetcher = vi.fn(async () => provider === 'gemini'
      ? geminiInteraction('{"summary":"draft"}')
      : new Response(JSON.stringify({ choices: [{ message: { content: '{"summary":"draft"}' } }] }), { status: 200 }));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    await adapter.generate(request({ candidates: [candidate], responseMode: 'JSON_SCHEMA' }));

    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(provider === 'gemini' ? body.response_format.schema : body.response_format.json_schema.schema).toEqual(schema);
    expect(provider === 'gemini' ? body.response_format.mime_type : body.response_format.type).toEqual(
      provider === 'gemini' ? 'application/json' : 'json_schema',
    );
  });

  it('permits optional owner-schema fields in JSON_OBJECT mode while strict native mode rejects them', async () => {
    const optionalSchema = { type: 'object', additionalProperties: false, properties: { summary: { type: 'string' }, locator: { type: 'string' } }, required: ['summary'] };
    const fetcher = vi.fn(async () => geminiInteraction('{"summary":"draft"}'));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);
    await expect(adapter.generate(request({ schema: optionalSchema }))).resolves.toMatchObject({ text: '{"summary":"draft"}' });
    await expect(adapter.generate(request({ schema: optionalSchema, responseMode: 'JSON_SCHEMA' }))).rejects.toMatchObject({ code: 'SCHEMA_INVALID', attemptCount: 0 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects an unsupported response mode before making a provider request', async () => {
    const fetcher = vi.fn(async () => geminiInteraction('{"summary":"draft"}'));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    await expect(adapter.generate(request({ responseMode: 'TEXT' as never }))).rejects.toMatchObject<Partial<ProviderAdapterError>>({
      code: 'PROVIDER_CONFIGURATION_INVALID',
      attemptCount: 0,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('keeps the selected response mode fixed when caller state changes during a retry', async () => {
    let input: DraftTextProviderRequestV4;
    const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (fetcher.mock.calls.length === 1) {
        (input as { responseMode: 'JSON_SCHEMA' | 'JSON_OBJECT' }).responseMode = 'JSON_SCHEMA';
        return new Response('{}', { status: 503, headers: { 'retry-after': '0' } });
      }
      return geminiInteraction('{"summary":"draft"}');
    });
    input = request({ candidates: [gemini], retry503: true });
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    await adapter.generate(input);

    const sentBodies = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(sentBodies.map((body) => body.response_format)).toEqual([
      { type: 'text', mime_type: 'application/json' },
      { type: 'text', mime_type: 'application/json' },
    ]);
  });

  it('allows at most one request-wide 503 retry while advancing only through the three listed candidates', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"summary":"fallback"}' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    const result = await adapter.generate(request({ candidates: [gemini, geminiControl, groq] }));

    expect(result.text).toBe('{"summary":"fallback"}');
    expect(result.attemptCount).toBe(4);
    expect(result.attempts.map(({ provider, model, code, status }) => ({ provider, model, code, status }))).toEqual([
      { provider: 'gemini', model: 'gemini-3.8-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 },
      { provider: 'gemini', model: 'gemini-3.8-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 },
      { provider: 'gemini', model: 'gemini-3.6-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 },
      { provider: 'groq', model: 'openai/gpt-oss-120b', code: 'OK', status: 200 },
    ]);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(result.attempts)).not.toContain('fake-key');
  });

  it('disables both retry and fallback for a pinned verifier request', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}', { status: 503 }));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    await expect(adapter.generate(request({ candidates: [gemini], retry503: false }))).rejects.toMatchObject<Partial<ProviderAdapterError>>({
      code: 'PROVIDER_UNAVAILABLE',
      attemptCount: 1,
      attempts: [{ provider: 'gemini', model: 'gemini-3.8-flash', code: 'PROVIDER_UNAVAILABLE', status: 503 }],
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back to the next approved candidate after a timeout inside the shared deadline', async () => {
    const fetcher = vi.fn()
      .mockImplementationOnce((_url: RequestInfo | URL, init?: RequestInit) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('private timeout detail', 'AbortError')), { once: true });
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"summary":"fallback"}' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    const result = await adapter.generate(request({ candidates: [gemini, groq], timeoutMs: 240 }));

    expect(result.text).toBe('{"summary":"fallback"}');
    expect(result.attemptCount).toBe(2);
    expect(result.attempts.map(({ provider, code }) => ({ provider, code }))).toEqual([
      { provider: 'gemini', code: 'PROVIDER_TIMEOUT' },
      { provider: 'groq', code: 'OK' },
    ]);
    expect(JSON.stringify(result.attempts)).not.toContain('private timeout detail');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('does not switch candidates after a request rejection and sanitizes the provider body', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      error: { type: 'invalid_request_error', message: 'provider-private-detail groq-fake-key' },
    }), { status: 400, headers: { 'content-type': 'application/json' } }));
    const adapter = new DraftTextProviderAdapterV4(fetcher as unknown as typeof fetch);

    try {
      await adapter.generate(request({ candidates: [gemini, groq] }));
      throw new Error('expected provider request rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(ProviderAdapterError);
      expect(error).toMatchObject<Partial<ProviderAdapterError>>({ code: 'PROVIDER_REQUEST_REJECTED', attemptCount: 1 });
      expect((error as Error).message).not.toContain('provider-private-detail');
      expect(JSON.stringify(error)).not.toContain('groq-fake-key');
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
