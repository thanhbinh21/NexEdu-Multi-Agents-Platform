import { describe, expect, it, vi } from 'vitest';
import { BoundedHttpError, type fetchBounded } from '@lms/nestjs-common';
import { GeminiProviderTransport } from '../../../src/infrastructure/llm/gemini-transport.js';
import type { ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';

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

  it('retains only safe structured field paths from provider validation errors', async () => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({ error: {
      status: 'INVALID_ARGUMENT', message: 'private provider message', details: [{ fieldViolations: [
        { field: 'tools[0].functionDeclarations[0].parameters.properties.calls', description: 'private value' },
        { field: 'tools[0].parameters.value=private', description: 'private value' },
      ] }],
    } }), { status: 400 })) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.countTokens(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ safeFieldPaths: ['tools[0].functionDeclarations[0].parameters.properties.calls'] });
    expect((failure as Error).message).not.toContain('private');
    expect(JSON.stringify(failure)).not.toContain('private');
  });

  it('keeps local deadline and caller abort separate from transport failures', async () => {
    const deadlineTransport = new GeminiProviderTransport(vi.fn(async () => {
      throw new BoundedHttpError('DEADLINE_EXCEEDED');
    }) as unknown as typeof fetchBounded);
    await expect(deadlineTransport.generate(profile, '{}', Date.now() + 1_000))
      .rejects.toMatchObject({ phase: 'GENERATE', category: 'LOCAL_DEADLINE_EXCEEDED' });

    const controller = new AbortController();
    controller.abort();
    const abortTransport = new GeminiProviderTransport(vi.fn(async () => {
      throw new BoundedHttpError('REQUEST_ABORTED');
    }) as unknown as typeof fetchBounded);
    await expect(abortTransport.generate(profile, '{}', Date.now() + 1_000, controller.signal))
      .rejects.toMatchObject({ phase: 'GENERATE', category: 'CALLER_ABORTED' });
  });

  it.each([
    ['task lease', 'TASK_LEASE_RENEWAL_FAILED'],
    ['Owner writer', 'OWNER_WRITER_RENEWAL_FAILED'],
  ] as const)('attributes an Operator %s abort without retaining transport error text', async (_source, reason) => {
    const controller = new AbortController();
    controller.abort(reason);
    const transport = new GeminiProviderTransport(vi.fn(async () => {
      throw new BoundedHttpError('REQUEST_ABORTED');
    }) as unknown as typeof fetchBounded);

    await expect(transport.generate(profile, '{}', Date.now() + 1_000, controller.signal))
      .rejects.toMatchObject({ category: reason });
  });

  it('records network failure category without exposing its raw error', async () => {
    const fetcher = vi.fn(async () => { throw new TypeError('private socket detail'); }) as unknown as typeof fetchBounded;
    const transport = new GeminiProviderTransport(fetcher);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ category: 'TRANSPORT_FAILURE' });
    expect((failure as Error).message).not.toContain('private socket detail');
  });

  it('classifies malformed provider response bodies without returning their content', async () => {
    const fetcher = vi.fn(async () => new Response('private malformed provider content', { status: 200 })) as unknown as typeof fetchBounded;
    const transport = new GeminiProviderTransport(fetcher);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ phase: 'GENERATE', category: 'MALFORMED_RESPONSE' });
    expect((failure as Error).message).not.toContain('private malformed provider content');
  });
});
