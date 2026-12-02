import { afterEach, describe, expect, it, vi } from 'vitest';
import { DraftTextProviderAdapter, type DraftTextProviderRequest, type ProviderCandidate } from '../../src/ai/text-provider.js';

afterEach(() => vi.unstubAllGlobals());

describe('draft text provider adapter', () => {
  it('rejects legacy Gemini candidates before a network request', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    vi.stubGlobal('fetch', fetch);
    const request: DraftTextProviderRequest = {
      dataClassification: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED', prompt: 'Extract a title.',
      schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'], additionalProperties: false },
      candidates: [{ provider: 'gemini', model: 'legacy-model', apiKey: 'fixture' } as unknown as ProviderCandidate],
      maxOutputTokens: 128,
    };

    await expect(new DraftTextProviderAdapter().generate(request)).rejects.toMatchObject({ code: 'PROVIDER_CONFIGURATION_INVALID' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
