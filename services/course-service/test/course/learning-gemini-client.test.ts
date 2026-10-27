import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchInternalGeminiMetadata } from '../../src/lib/learning-client.js';

afterEach(() => vi.unstubAllGlobals());

describe('Course Learning Gemini client', () => {
  it('sends approved metadata generation through the scoped Learning service call', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      data: { model: 'gemini-3.5-flash-lite', text: '{"courseTitle":"React"}', usage: { inputTokens: 10 }, providerCalls: 1 },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);

    const result = await fetchInternalGeminiMetadata({
      prompt: 'Reviewed course source', schema: { type: 'object' },
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 200,
    }, 'trace-fixture');

    expect(result).toMatchObject({ model: 'gemini-3.5-flash-lite', providerCalls: 1 });
    const [url, request] = fetch.mock.calls[0]!;
    expect(url).toContain('/internal/ai/metadata/generate');
    expect(new Headers(request.headers).get('x-internal-call')).toBe('course-service');
    expect(new Headers(request.headers).get('x-trace-id')).toBe('trace-fixture');
    expect(String(request.body)).not.toContain('apiKey');
  });

  it('fails closed when Learning cannot generate with its owned Gemini credentials', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    await expect(fetchInternalGeminiMetadata({
      prompt: 'Reviewed course source', schema: { type: 'object' },
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 200,
    })).rejects.toThrow('Learning Gemini metadata generation failed');
  });
});
