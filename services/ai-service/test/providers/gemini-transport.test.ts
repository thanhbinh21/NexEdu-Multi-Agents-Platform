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
});
