import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoundedHttpError, type fetchBounded } from '@lms/nestjs-common';
import { GeminiProviderTransport } from '../../../src/infrastructure/llm/gemini-transport.js';
import type { ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';

const profile = { model: 'gemini-3.5-flash-lite', apiKey: 'not-a-real-key' } as ProviderProfile;

describe('central Gemini transport', () => {
  beforeEach(() => vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'true'));
  afterEach(() => vi.unstubAllEnvs());

  it('blocks counting and generation at the wire while Gemini routing is disabled', async () => {
    vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'false');
    const fetcher = vi.fn();
    const beforeFetch = vi.fn();
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);
    const deadline = Date.now() + 5_000;
    await expect(transport.countTokens(profile, '{}', deadline, undefined, beforeFetch))
      .rejects.toMatchObject({ dispatchCertainty: 'NOT_SENT' });
    await expect(transport.generate(profile, '{}', deadline, undefined, beforeFetch))
      .rejects.toMatchObject({ dispatchCertainty: 'NOT_SENT' });
    expect(beforeFetch).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('awaits the reservation and dispatch gate after deterministic checks and before fetch', async () => {
    const order: string[] = [];
    const fetcher = vi.fn(async () => { order.push('fetch'); return Response.json({ totalTokens: 12 }); });
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await transport.countTokens(profile, '{}', Date.now() + 1_000, undefined, async () => {
      await Promise.resolve();
      order.push('reservation-and-dispatch');
    });

    expect(order).toEqual(['reservation-and-dispatch', 'fetch']);
  });

  it('does not enter the reservation and dispatch gate when request readiness fails', async () => {
    const beforeFetch = vi.fn();
    const fetcher = vi.fn(async () => Response.json({ totalTokens: 12 }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await expect(transport.countTokens({ ...profile, apiKey: '' }, '{}', Date.now() + 1_000, undefined, beforeFetch))
      .rejects.toMatchObject({ category: 'REQUEST_LIMIT_EXCEEDED', dispatchCertainty: 'NOT_SENT' });

    expect(beforeFetch).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER, 1.5])('keeps an invalid deadline before dispatch (%s)', async (deadlineAt) => {
    const beforeFetch = vi.fn();
    const fetcher = vi.fn(async () => Response.json({ totalTokens: 12 }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await expect(transport.countTokens(profile, '{}', deadlineAt, undefined, beforeFetch))
      .rejects.toMatchObject({ category: 'LOCAL_DEADLINE_EXCEEDED', dispatchCertainty: 'NOT_SENT' });

    expect(beforeFetch).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('keeps an API key that cannot form a Fetch header before dispatch', async () => {
    const beforeFetch = vi.fn();
    const fetcher = vi.fn(async () => Response.json({ totalTokens: 12 }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await expect(transport.countTokens({ ...profile, apiKey: 'invalid\r\nheader' }, '{}', Date.now() + 1_000, undefined, beforeFetch))
      .rejects.toMatchObject({ category: 'REQUEST_LIMIT_EXCEEDED', dispatchCertainty: 'NOT_SENT' });

    expect(beforeFetch).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('runs the qualification cap at the physical fetch boundary', async () => {
    const fetcher = vi.fn(async () => Response.json({ totalTokens: 12 }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);
    const guard = vi.fn(() => { throw new Error('QUALIFICATION_CALL_LIMIT'); });

    await expect(transport.countTokens(profile, '{}', Date.now() + 1_000, undefined, guard))
      .rejects.toThrow('QUALIFICATION_CALL_LIMIT');

    expect(guard).toHaveBeenCalledOnce();
    expect(fetcher).not.toHaveBeenCalled();
  });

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
    await expect(transport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({ category: 'PRECONDITION_FAILED',
      googleStatus, structuredReason: 'FAILED_PRECONDITION' });
  });

  it('drops provider status values outside the Google RPC enum allowlist', async () => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({
      error: { status: 'PRIVATE_PROVIDER_VALUE', message: 'provider-only diagnostic' },
    }), { status: 400 })) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ providerStatus: 400, category: 'BAD_REQUEST' });
    expect((failure as any).googleStatus).toBeUndefined();
    expect(JSON.stringify(failure)).not.toContain('PRIVATE_PROVIDER_VALUE');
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

  it.each([
    [400, '{}', 'BAD_REQUEST'],
    [400, 'null', 'BAD_REQUEST'],
    [400, '[]', 'BAD_REQUEST'],
    [400, '{"message":"private provider detail"}', 'BAD_REQUEST'],
    [503, '{}', 'TRANSIENT_SERVER_ERROR'],
    [503, 'null', 'TRANSIENT_SERVER_ERROR'],
    [503, '[]', 'TRANSIENT_SERVER_ERROR'],
    [503, '{"message":"private provider detail"}', 'TRANSIENT_SERVER_ERROR'],
  ] as const)('keeps HTTP %s classification when the JSON body has no Google error envelope', async (status, body, category) => {
    const fetcher = vi.fn(async () => new Response(body, { status }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await expect(transport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({
      providerStatus: status, category, dispatchCertainty: 'SENT',
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('retains only safe structured field paths from provider validation errors', async () => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({ error: {
      status: 'INVALID_ARGUMENT', message: 'private provider message', details: [{ fieldViolations: [
        { field: 'tools[0].functionDeclarations[0].parameters.properties.calls', description: 'private value' },
        { field: 'generationConfig.thinkingConfig.thinkingBudget', description: 'private value' },
        { field: 'tools[0].parameters.value=private', description: 'private value' },
      ] }],
    } }), { status: 400 })) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.countTokens(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ safeFieldPaths: ['tools[0].functionDeclarations[0].parameters.properties.calls',
      'generationConfig.thinkingConfig.thinkingBudget'] });
    expect(failure).toMatchObject({ diagnosticCode: 'OTHER_REDACTED' });
    expect((failure as Error).message).not.toContain('private');
    expect(JSON.stringify(failure)).not.toContain('private');
  });

  it('normalizes known request prefixes while rejecting unsafe or oversized diagnostic paths', async () => {
    const field = 'tools[0].function_declarations[0].parameters.properties.query';
    const fetcher = vi.fn(async () => Response.json({ error: {
      status: 'INVALID_ARGUMENT', message: 'private diagnostic', details: [{ fieldViolations: [
        { field: `GenerateContentRequest.${field}` }, { field },
        { field: 'GenerateContentRequest.generation_config.thinking_config.thinking_level' },
        { field: `GenerateContentRequest.${field}=customer-secret` },
        { field: `OtherRequest.${field}` },
        { field: `GenerateContentRequest.${field}.${'a'.repeat(241)}` },
      ] }],
    } }, { status: 400 }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }
    expect(failure).toMatchObject({ providerStatus: 400, dispatchCertainty: 'SENT',
      safeFieldPaths: [field, 'generation_config.thinking_config.thinking_level'] });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(failure)).not.toMatch(/private diagnostic|customer-secret|OtherRequest/);
  });

  it('retains allowlisted Google status and serialized request-shape metadata without provider content', async () => {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: 'synthetic-private-prompt' }] },
      contents: [{ role: 'user', parts: [{ text: 'synthetic-private-prompt' }] }],
      tools: [{ functionDeclarations: [{ name: 'search_skills', parameters: { type: 'object', properties: { query: { type: 'string' } } } }] }],
      toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['search_skills'] } },
      generationConfig: { maxOutputTokens: 2000, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
    });
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({ error: {
      status: 'INVALID_ARGUMENT', message: 'private provider response detail', details: [{ fieldViolations: [
        { field: 'tools[0].functionDeclarations[0].parameters.properties.query', description: 'private user content' },
      ] }],
    } }), { status: 400 })) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.generate(profile, body, Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({
      providerStatus: 400, googleStatus: 'INVALID_ARGUMENT', category: 'BAD_REQUEST', structuredReason: 'INVALID_ARGUMENT',
      safeFieldPaths: ['tools[0].functionDeclarations[0].parameters.properties.query'],
      requestShape: { bodyBytes: Buffer.byteLength(body), toolCount: 1, functionDeclarationCount: 1,
        duplicateFunctionNames: false, allowedFunctionNamesMatch: true, allowedFunctionNameCount: 1,
        functionCallingMode: 'ANY', maxOutputTokens: 2000, thinkingLevel: 'MINIMAL', thinkingConfigConflict: false },
    });
    expect(JSON.stringify(failure)).not.toContain('synthetic-private-prompt');
    expect(JSON.stringify(failure)).not.toContain('private provider response detail');
    expect(JSON.stringify(failure)).not.toContain('private user content');
    expect(JSON.stringify(failure)).not.toContain('not-a-real-key');
  });

  it.each([
    ['Thinking is not enabled for this model.', 'MODEL_THINKING_UNSUPPORTED'],
    ['The input token count (200001) exceeds the maximum number of tokens allowed (200000).', 'TOKEN_LIMIT_EXCEEDED'],
    ['The specified schema produces a constraint that has too many states for serving.', 'SCHEMA_TOO_COMPLEX'],
    ['Schema exceeds the maximum nesting depth allowed. customer-secret', 'SCHEMA_TOO_COMPLEX'],
    ['The schema has too many levels of nesting. customer-secret', 'SCHEMA_TOO_COMPLEX'],
    ['Thinking level is not supported for this model. customer-secret', 'MODEL_THINKING_UNSUPPORTED'],
    ['Thinking budget is not supported for this model. customer-secret', 'MODEL_THINKING_UNSUPPORTED'],
    ['Invalid JSON payload received. Unknown name "maxLength" at tools[0].function_declarations[0].parameters.properties.title: Cannot find field.', 'SCHEMA_KEYWORD_UNSUPPORTED'],
    ['Unknown name "pattern" at tools[0].function_declarations[0].parameters.properties.title: Cannot find field.', 'SCHEMA_KEYWORD_UNSUPPORTED'],
    ['Unknown name "exclusiveMinimum" at tools[0].function_declarations[0].parameters.properties.score: Cannot find field.', 'SCHEMA_KEYWORD_UNSUPPORTED'],
    ['Invalid JSON payload received. Unknown name "multipleOf" at tools[0].function_declarations[0].parametersJsonSchema.properties.score: Cannot find field.', 'SCHEMA_KEYWORD_UNSUPPORTED'],
    ['tools[0].function_declarations[0].parameters.properties.args.properties: should be non-empty for OBJECT type', 'SCHEMA_FIELD_SEMANTICS'],
    ['private provider diagnostic customer-secret-7f1b', 'OTHER_REDACTED'],
  ] as const)('stores only a bounded provider diagnostic code for known wording', async (message, diagnosticCode) => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({ error: {
      status: 'INVALID_ARGUMENT', message,
    } }), { status: 400 })) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ diagnosticCode });
    expect((failure as Error).message).not.toContain(message);
    expect(JSON.stringify(failure)).not.toContain(message);
    expect(JSON.stringify(failure)).not.toContain('not-a-real-key');
  });

  it('classifies a safe function-calling config field path without retaining provider text', async () => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response(JSON.stringify({ error: {
      status: 'INVALID_ARGUMENT', message: 'private config detail', details: [{ fieldViolations: [
        { field: 'GenerateContentRequest.toolConfig.functionCallingConfig.mode', description: 'private config detail' },
      ] }],
    } }), { status: 400 })) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ diagnosticCode: 'FUNCTION_CALLING_CONFIG_INVALID',
      safeFieldPaths: ['toolConfig.functionCallingConfig.mode'] });
    expect(JSON.stringify(failure)).not.toContain('private config detail');
  });

  it('keeps local deadline and caller abort separate from transport failures', async () => {
    const deadlineTransport = new GeminiProviderTransport(vi.fn(async () => {
      throw new BoundedHttpError('DEADLINE_EXCEEDED');
    }) as unknown as typeof fetchBounded);
    await expect(deadlineTransport.generate(profile, '{}', Date.now() + 1_000))
      .rejects.toMatchObject({ phase: 'GENERATE', category: 'LOCAL_DEADLINE_EXCEEDED', dispatchCertainty: 'UNKNOWN' });

    const controller = new AbortController();
    controller.abort();
    const abortTransport = new GeminiProviderTransport(vi.fn(async () => {
      throw new BoundedHttpError('REQUEST_ABORTED');
    }) as unknown as typeof fetchBounded);
    await expect(abortTransport.generate(profile, '{}', Date.now() + 1_000, controller.signal))
      .rejects.toMatchObject({ phase: 'GENERATE', category: 'CALLER_ABORTED', dispatchCertainty: 'NOT_SENT' });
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

  it('retains only allowlisted network error codes for diagnostics', async () => {
    const allowed = Object.assign(new TypeError('private socket detail'), { cause: { code: 'ECONNRESET' } });
    const transport = new GeminiProviderTransport(vi.fn(async () => { throw allowed; }) as unknown as typeof fetchBounded);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ category: 'TRANSPORT_FAILURE', networkCode: 'ECONNRESET' });
    expect(JSON.stringify(failure)).not.toContain('private socket detail');

    const unknown = Object.assign(new TypeError('private socket detail'), { cause: { code: 'CUSTOM_SECRET_CODE' } });
    const unknownTransport = new GeminiProviderTransport(vi.fn(async () => { throw unknown; }) as unknown as typeof fetchBounded);
    try { await unknownTransport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }
    expect(failure).toMatchObject({ category: 'TRANSPORT_FAILURE', networkCode: undefined });
    expect(JSON.stringify(failure)).not.toContain('CUSTOM_SECRET_CODE');
  });

  it('classifies malformed provider response bodies without returning their content', async () => {
    const fetcher = vi.fn(async () => new Response('private malformed provider content', { status: 200 })) as unknown as typeof fetchBounded;
    const transport = new GeminiProviderTransport(fetcher);
    let failure: unknown;
    try { await transport.generate(profile, '{}', Date.now() + 1_000); } catch (error) { failure = error; }

    expect(failure).toMatchObject({ phase: 'GENERATE', providerStatus: 200, category: 'MALFORMED_RESPONSE', dispatchCertainty: 'SENT' });
    expect((failure as Error).message).not.toContain('private malformed provider content');
  });

  it('preserves provider HTTP status and sent certainty for malformed COUNT_TOKENS responses', async () => {
    const transport = new GeminiProviderTransport(vi.fn(async () => new Response('{', { status: 200 })) as unknown as typeof fetchBounded);

    await expect(transport.countTokens(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({
      providerStatus: 200, category: 'MALFORMED_RESPONSE', dispatchCertainty: 'SENT',
    });
  });

  it('distinguishes a provider response exceeding the local byte cap from malformed JSON', async () => {
    const oversized = new BoundedHttpError('RESPONSE_TOO_LARGE', 200);
    const transport = new GeminiProviderTransport(vi.fn(async () => { throw oversized; }) as unknown as typeof fetchBounded);

    await expect(transport.generate(profile, '{}', Date.now() + 1_000)).rejects.toMatchObject({
      providerStatus: 200, category: 'RESPONSE_TOO_LARGE', dispatchCertainty: 'SENT',
    });
  });

  it('proves an already-expired provider deadline was not sent', async () => {
    const fetcher = vi.fn(async () => Response.json({ text: 'unexpected' }));
    const transport = new GeminiProviderTransport(fetcher as unknown as typeof fetchBounded);

    await expect(transport.generate(profile, '{}', Date.now() - 1)).rejects.toMatchObject({
      category: 'LOCAL_DEADLINE_EXCEEDED', dispatchCertainty: 'NOT_SENT',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
