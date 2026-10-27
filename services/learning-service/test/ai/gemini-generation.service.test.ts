import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiGenerationService } from '../../src/ai/gemini-generation.service.js';

const project = (projectId: string, apiKeyEnv: string) => ({ projectId, apiKeyEnv, enabled: true,
  verified: true, authorized: true, freeTier: true, modelLimits: {
    'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
    'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
    'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
  } });
const env = (projects = [project('project-a', 'GEMINI_API_KEY')]) => ({
  NODE_ENV: 'development',
  CACHE_REDIS_URL: 'redis://fixture.invalid',
  NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify(projects),
  GEMINI_API_KEY: 'fixture-key-one', GEMINI_API_KEY_2: 'fixture-key-two',
});
const schema = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'], additionalProperties: false };
const input = { purpose: 'creator-metadata' as const, prompt: 'Write a factual title.', schema, maxOutputTokens: 100 };
const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllEnvs());

describe('GeminiGenerationService', () => {
  it('selects title normalization on lightweight and never rotates projects to escape local quota', async () => {
    const reserve = vi.fn().mockResolvedValue({ reserved: false, reason: 'RPD_EXCEEDED' });
    const fetcher = vi.fn(async () => response({ totalTokens: 8 }));
    const service = new GeminiGenerationService({ reserve, recordCooldown: vi.fn() }, fetcher as typeof fetch);
    const two = env([project('project-a', 'GEMINI_API_KEY'), project('project-b', 'GEMINI_API_KEY_2')]);
    expect(service.capabilities('creator-metadata-titles', two).models).toEqual(['gemini-3.1-flash-lite']);
    await expect(service.generate({ ...input, purpose: 'creator-metadata-titles' }, two)).rejects.toThrow();
    expect(reserve).toHaveBeenCalledOnce();
    expect(reserve).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'project-a', model: 'gemini-3.1-flash-lite' }));
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('does not switch project after a countTokens quota error', async () => {
    const fetcher = vi.fn(async () => new Response('{"error":{}}', { status: 429 }));
    const reserve = vi.fn();
    const service = new GeminiGenerationService({ reserve, recordCooldown: vi.fn() }, fetcher as typeof fetch);
    await expect(service.generate(input, env([project('project-a', 'GEMINI_API_KEY'), project('project-b', 'GEMINI_API_KEY_2')]))).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(reserve).not.toHaveBeenCalled();
  });

  it('does not retry another project for a non-retryable countTokens failure', async () => {
    const fetcher = vi.fn(async () => new Response('{"error":{}}', { status: 400 }));
    const reserve = vi.fn();
    const service = new GeminiGenerationService({ reserve, recordCooldown: vi.fn() }, fetcher as typeof fetch);

    await expect(service.generate(input, env([
      project('project-a', 'GEMINI_API_KEY'), project('project-b', 'GEMINI_API_KEY_2'),
    ]))).rejects.toThrow('Gemini generation is unavailable');

    expect(fetcher).toHaveBeenCalledOnce();
    expect(reserve).not.toHaveBeenCalled();
  });

  it('uses the shared multi-project registry and quota before a single Gemini generation', async () => {
    const requests: RequestInit[] = [];
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      requests.push(init ?? {});
      return String(_url).endsWith(':countTokens') ? response({ totalTokens: 8 })
        : response({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"answer":"Fact based"}' }] } }], usageMetadata: { promptTokenCount: 8, candidatesTokenCount: 4, totalTokenCount: 12 } });
    });
    const reserve = vi.fn().mockResolvedValue({ reserved: true });
    const service = new GeminiGenerationService({ reserve, recordCooldown: vi.fn() }, fetcher as typeof fetch);

    const result = await service.generate(input, env([
      project('project-a', 'GEMINI_API_KEY'), project('project-b', 'GEMINI_API_KEY_2'),
    ]));

    expect(result).toMatchObject({ model: 'gemini-3.5-flash-lite', text: '{"answer":"Fact based"}', providerCalls: 1, usage: { inputTokens: 8, outputTokens: 4 } });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(requests.map((request) => new Headers(request.headers).get('x-goog-api-key'))).toEqual(['fixture-key-one', 'fixture-key-one']);
    expect(JSON.parse(String(requests[0]?.body))).toMatchObject({ generateContentRequest: { model: 'models/gemini-3.5-flash-lite', generationConfig: { responseFormat: { text: { schema } } } } });
    expect(reserve).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'project-a', model: 'gemini-3.5-flash-lite', countedInputTokens: 8, maxOutputTokens: 100 }));
    expect(JSON.stringify(result)).not.toContain('fixture-key');
  });

  it('fails closed when the shared Gemini registry or quota store is unavailable', async () => {
    const fetcher = vi.fn(async () => response({ totalTokens: 8 }));
    const service = new GeminiGenerationService({ reserve: vi.fn().mockRejectedValue(new Error('unavailable')), recordCooldown: vi.fn() }, fetcher as typeof fetch);
    await expect(service.generate(input, {})).rejects.toThrow('Gemini generation is unavailable');
    await expect(service.generate(input, env())).rejects.toThrow('Gemini quota service is unavailable');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toContain(':countTokens');
  });

  it('does not retry another project after a provider request has been dispatched', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => String(url).endsWith(':countTokens')
      ? response({ totalTokens: 8 }) : new Response('{"error":{"message":"rate limited"}}', { status: 429 }));
    const reserve = vi.fn().mockResolvedValue({ reserved: true });
    const recordCooldown = vi.fn();
    const service = new GeminiGenerationService({ reserve, recordCooldown }, fetcher as typeof fetch);

    await expect(service.generate(input, env([
      project('project-a', 'GEMINI_API_KEY'), project('project-b', 'GEMINI_API_KEY_2'),
    ]))).rejects.toThrow('Gemini generation is unavailable');

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(reserve).toHaveBeenCalledTimes(1);
    expect(recordCooldown).toHaveBeenCalledWith('project-a', 'gemini-3.5-flash-lite', expect.any(Number), 60_000);
  });

  it('bounds a stalled countTokens response body by the shared request deadline', async () => {
    const fetcher = vi.fn(async () => new Response(new ReadableStream({ start() {} }), { status: 200 }));
    const reserve = vi.fn();
    const service = new GeminiGenerationService({ reserve, recordCooldown: vi.fn() }, fetcher as typeof fetch);

    await expect(service.generate({ ...input, timeoutMs: 10 }, env())).rejects.toThrow('Gemini generation is unavailable');
    expect(reserve).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('bounds a stalled Redis quota reservation by the same request deadline', async () => {
    const fetcher = vi.fn(async () => response({ totalTokens: 8 }));
    const reserve = vi.fn(() => new Promise<never>(() => {}));
    const service = new GeminiGenerationService({ reserve, recordCooldown: vi.fn() }, fetcher as typeof fetch);

    await expect(service.generate({ ...input, timeoutMs: 10 }, env()))
      .rejects.toThrow('Gemini quota service is unavailable');

    expect(reserve).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toContain(':countTokens');
  });

  it('bounds Redis cooldown recording by the same request deadline after a provider 429', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => String(url).endsWith(':countTokens')
      ? response({ totalTokens: 8 }) : new Response('{"error":{}}', { status: 429 }));
    const recordCooldown = vi.fn(() => new Promise<void>(() => {}));
    const service = new GeminiGenerationService({ reserve: vi.fn().mockResolvedValue({ reserved: true }), recordCooldown }, fetcher as typeof fetch);

    await expect(service.generate({ ...input, timeoutMs: 50 }, env()))
      .rejects.toThrow('Gemini quota service is unavailable');

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(recordCooldown).toHaveBeenCalledOnce();
  });

  it('rejects unsupported models and oversized or malformed requests before provider calls', async () => {
    const fetcher = vi.fn();
    const service = new GeminiGenerationService({ reserve: vi.fn(), recordCooldown: vi.fn() }, fetcher as typeof fetch);
    await expect(service.generate({ ...input, model: 'gemini-paid-model' }, env())).rejects.toThrow('Gemini model is not approved');
    await expect(service.generate({ ...input, model: 'gemini-3.8-flash' }, env())).rejects.toThrow('Gemini model is not approved');
    await expect(service.generate({ ...input, prompt: 'x'.repeat(25_000) }, env())).rejects.toThrow('Gemini prompt is too large');
    await expect(service.generate({ ...input, timeoutMs: 31_000 }, env())).rejects.toThrow('Gemini timeout is invalid');
    await expect(service.generate({ ...input, schema: { type: 'object', properties: {}, required: [], additionalProperties: true } }, env()))
      .rejects.toThrow('Gemini schema is invalid');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
