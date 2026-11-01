import { describe, expect, it, vi } from 'vitest';
import type { fetchBounded } from '@lms/nestjs-common';
import { GeminiProviderTransport } from '../../src/providers/gemini-transport.js';
import type { ProviderProfile } from '../../src/ai/ai-policy.js';

const profile = { model: 'gemini-3.5-flash-lite', apiKey: 'not-a-real-key' } as ProviderProfile;

describe('central Gemini transport', () => {
  it('uses only the fixed Gemini endpoint and server-selected API key header', async () => {
    const fetcher = vi.fn(async (_url: unknown, _init: unknown) => Response.json({ totalTokens: 12 }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await expect(transport.countTokens(profile, '{}', Date.now() + 1_000)).resolves.toBe(12);

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:countTokens');
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('not-a-real-key');
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
    expect(init?.redirect).toBe('error');
  });

  it('rejects malformed token counts without returning provider response content', async () => {
    const transport = new GeminiProviderTransport(vi.fn(async () => Response.json({ totalTokens: -1 })) as unknown as typeof fetchBounded);

    await expect(transport.countTokens(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({ phase: 'COUNT_TOKENS' });
  });

  it('classifies 429 rate limit and daily quota errors with retry-after header', async () => {
    const rateLimitResponse = new Response(JSON.stringify({ error: { code: 429, message: 'Resource rate limit reached for minute window', status: 'RESOURCE_EXHAUSTED' } }), {
      status: 429, headers: { 'retry-after': '30' },
    });
    const transport = new GeminiProviderTransport(vi.fn(async () => rateLimitResponse) as unknown as typeof fetchBounded);

    await expect(transport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({
      phase: 'GENERATE',
      providerStatus: 429,
      category: 'RATE_LIMIT_EXCEEDED',
      retryAfterMs: 30_000,
      structuredReason: 'RESOURCE_EXHAUSTED',
    });
  });

  it.each([[402, 'RESOURCE_EXHAUSTED'], [400, 'FAILED_PRECONDITION']])('keeps provider precondition HTTP %s separate from user input and quota', async (status, googleStatus) => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({
      error: { status: googleStatus, message: 'provider-only diagnostic' },
    }), { status: Number(status) })) as unknown as typeof fetchBounded);
    await expect(transport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({ category: 'PRECONDITION_FAILED' });
  });

  it('classifies 400 bad request and 503 transient server errors', async () => {
    const badRequestResponse = new Response(JSON.stringify({ error: { code: 400, message: 'Invalid argument', status: 'INVALID_ARGUMENT' } }), {
      status: 400,
    });
    const badTransport = new GeminiProviderTransport(vi.fn(async () => badRequestResponse) as unknown as typeof fetchBounded);
    await expect(badTransport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({
      phase: 'GENERATE',
      providerStatus: 400,
      category: 'BAD_REQUEST',
    });

    const serverResponse = new Response(JSON.stringify({ error: { code: 503, message: 'Service unavailable', status: 'UNAVAILABLE' } }), {
      status: 503,
    });
    const serverTransport = new GeminiProviderTransport(vi.fn(async () => serverResponse) as unknown as typeof fetchBounded);
    await expect(serverTransport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({
      phase: 'GENERATE',
      providerStatus: 503,
      category: 'TRANSIENT_SERVER_ERROR',
    });
  });
});
