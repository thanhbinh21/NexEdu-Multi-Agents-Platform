import { describe, expect, it } from 'vitest';
import { loadDeepSeekBinding } from '../../../src/agent-core/policies/deepseek-binding.js';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
describe('portable DeepSeek deployment binding', () => {
  const env = { DEEPSEEK_API_KEY: 'test-key', DEEPSEEK_BASE_URL: 'https://gateway.example.net/compatible/v1/', DEEPSEEK_MODEL: 'vendor/model-alias' };
  it('keeps Research bounds without inventing a gateway daily quota or an 8000-token window', () => {
    const profile = loadDeepSeekServingProfile({ capability: 'research-text', configured: true } as ProviderProfile,
      true, { ...env, NODE_ENV: 'development' });
    expect(profile).toMatchObject({ provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 });
    expect(profile?.limits).toBeNull();
    expect(profile?.timeoutMs).toBe(180_000);
    expect(loadDeepSeekServingProfile({ capability: 'companion-text', configured: true } as ProviderProfile,
      true, { ...env, NODE_ENV: 'development' })?.timeoutMs).toBe(30_000);
  });
  it('keeps logical identity independent from endpoint and upstream identifier', () => {
    expect(loadDeepSeekBinding(env)).toMatchObject({ logicalModelId: 'deepseek-v4-flash', model: 'vendor/model-alias',
      endpoint: 'https://gateway.example.net/compatible/v1/chat/completions' });
    expect(loadDeepSeekBinding({ ...env, DEEPSEEK_BASE_URL: 'https://second.example.net/v1' })?.gatewayId).not.toBe(loadDeepSeekBinding(env)?.gatewayId);
  });
  it('fails closed for incomplete/conflicting tuples and unsafe endpoints', () => {
    expect(loadDeepSeekBinding({ DEEPSEEK_API_KEY: 'key' })).toBeUndefined();
    expect(loadDeepSeekBinding({ ...env, VIBI_API_KEY: 'different', VIBI_BASE_URL: 'https://another.example.net/v1', VIBI_MODEL: 'other' })).toBeUndefined();
    for (const url of ['http://example.net', 'https://localhost/v1', 'https://127.0.0.1/v1', 'https://key@example.net/v1', 'https://example.net/v1?key=x', 'https://example.net/#x']) {
      expect(loadDeepSeekBinding({ ...env, DEEPSEEK_BASE_URL: url })).toBeUndefined();
    }
  });
  it('reads a complete legacy tuple for one compatibility release with the same logical account alias', () => {
    expect(loadDeepSeekBinding({ VIBI_API_KEY: 'legacy', VIBI_BASE_URL: 'https://vibi.top/v1', VIBI_MODEL: 'deepseek-v4-flash' }))
      .toMatchObject({ logicalModelId: 'deepseek-v4-flash', model: 'deepseek-v4-flash', legacy: true,
        accountAlias: loadDeepSeekBinding(env)?.accountAlias });
  });
  it('does not put API key material into gateway identity or reset it after key rotation', () => {
    const first = loadDeepSeekBinding(env)!;
    const second = loadDeepSeekBinding({ ...env, DEEPSEEK_API_KEY: 'replacement-test-key' })!;
    expect(first.gatewayId).toBe(second.gatewayId);
    expect(first.accountAlias).toBe(second.accountAlias);
  });
});
