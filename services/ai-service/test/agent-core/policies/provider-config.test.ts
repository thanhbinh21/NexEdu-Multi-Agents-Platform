import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { loadAiPolicy } from '../../../src/agent-core/policies/ai-policy.js';
import {
  buildSafeProviderDiagnostics,
  resolveConfiguredProviderForCapability,
  validateProviderConfiguration,
} from '../../../src/agent-core/policies/provider-config.js';

function groqFreeTierBinding(key: string, accountAlias: string, model: string) {
  const keyFingerprint = createHash('sha256').update(key).digest('hex');
  return createHash('sha256').update(JSON.stringify([accountAlias, model, keyFingerprint])).digest('hex');
}

describe('Provider-Agnostic ENV Configuration (NEXEDU_AI_<SCOPE>_*)', () => {
  it('resolves independent provider, model, endpoint, reasoningEffort, and limits per Agent/capability scope', () => {
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      COMPANION_KEY: 'secret-companion-key',
      RESEARCH_KEY: 'secret-research-key',
      NEXEDU_AI_COMPANION_PROVIDER: 'openai-compatible',
      NEXEDU_AI_COMPANION_MODEL: 'qwen-3-72b',
      NEXEDU_AI_COMPANION_BASE_URL: 'https://gateway.companion.example/v1',
      NEXEDU_AI_COMPANION_API_KEY_ENV: 'COMPANION_KEY',
      NEXEDU_AI_COMPANION_REASONING_EFFORT: 'high',
      NEXEDU_AI_COMPANION_TIMEOUT_MS: '45000',
      NEXEDU_AI_RESEARCH_PROVIDER: 'deepseek',
      NEXEDU_AI_RESEARCH_MODEL: 'deepseek-reasoner',
      NEXEDU_AI_RESEARCH_BASE_URL: 'https://api.deepseek.example/v1/',
      NEXEDU_AI_RESEARCH_API_KEY_ENV: 'RESEARCH_KEY',
      NEXEDU_AI_RESEARCH_MAX_INPUT_TOKENS: '128000',
      NEXEDU_AI_RESEARCH_MAX_OUTPUT_TOKENS: '8192',
    };

    const validation = validateProviderConfiguration(env);
    expect(validation).toEqual({ valid: true, errors: [] });

    const companion = resolveConfiguredProviderForCapability('companion-text', {
      maxPromptBytes: 64_000, maxInputTokens: 32_000, maxOutputTokens: 2_000,
    }, env);
    expect(companion.overrideActive).toBe(true);
    expect(companion.errors).toEqual([]);
    expect(companion.config).toMatchObject({
      provider: 'openai-compatible',
      protocol: 'openai-chat-completions',
      model: 'qwen-3-72b',
      endpoint: 'https://gateway.companion.example/v1/chat/completions',
      reasoningEffort: 'high',
      timeoutMs: 45_000,
    });

    const research = resolveConfiguredProviderForCapability('research-text', {
      maxPromptBytes: 256_000, maxInputTokens: 96_000, maxOutputTokens: 4_000,
    }, env);
    expect(research.overrideActive).toBe(true);
    expect(research.config).toMatchObject({
      provider: 'deepseek',
      protocol: 'openai-chat-completions',
      model: 'deepseek-reasoner',
      endpoint: 'https://api.deepseek.example/v1/chat/completions',
      maxInputTokens: 128_000,
      maxOutputTokens: 8_192,
    });

    const policy = loadAiPolicy(env, true);
    const diagnostics = buildSafeProviderDiagnostics(policy.profiles);
    const serialized = JSON.stringify(diagnostics);
    expect(serialized).not.toContain('secret-companion-key');
    expect(serialized).not.toContain('secret-research-key');
    const compDiag = diagnostics.find((d) => d.scopeKey === 'COMPANION')!;
    expect(compDiag).toMatchObject({
      configured: false,
      provider: 'disabled',
      model: null,
      source: 'DISABLED',
    });
    expect(policy.capabilityCandidates['research-text'][0]?.provider).toBe('disabled');
  });

  it('activates a scoped Groq route only through the current ZDR/free-tier binding and caps daily tokens', () => {
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      GROQ_API_KEY: 'groq-test-key',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'approved-groq',
      NEXEDU_GROQ_QUALIFIED_MODEL: 'openai/gpt-oss-120b',
      NEXEDU_GROQ_ZDR_VERIFIED: 'false',
      NEXEDU_GROQ_FREE_TIER_VERIFIED: 'false',
      NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: groqFreeTierBinding('groq-test-key', 'approved-groq', 'openai/gpt-oss-120b'),
      NEXEDU_AI_COMPANION_PROVIDER: 'groq',
      NEXEDU_AI_COMPANION_MODEL: 'openai/gpt-oss-120b',
      NEXEDU_AI_COMPANION_BASE_URL: 'https://api.groq.com/openai/v1',
      NEXEDU_AI_COMPANION_API_KEY_ENV: 'GROQ_API_KEY',
      NEXEDU_AI_COMPANION_TPD: '500000',
    };

    expect(loadAiPolicy(env, true).capabilityCandidates['companion-text'][0]?.provider).toBe('disabled');

    env.NEXEDU_GROQ_ZDR_VERIFIED = 'true';
    expect(loadAiPolicy(env, true).capabilityCandidates['companion-text'][0]?.provider).toBe('disabled');

    env.NEXEDU_GROQ_FREE_TIER_VERIFIED = 'true';
    expect(loadAiPolicy(env, true).capabilityCandidates['companion-text'][0]).toMatchObject({
      provider: 'groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      accountAlias: 'approved-groq',
      termsVersion: 'groq-zdr-general-v1',
      freeTier: true,
      tokensPerDay: 200_000,
      configSource: 'GROQ_DEFAULT',
    });

    env.NEXEDU_AI_COMPANION_RPD = '25';
    env.NEXEDU_AI_COMPANION_TPD = '100000';
    expect(loadAiPolicy(env, true).capabilityCandidates['companion-text'][0]).toMatchObject({
      limits: { rpm: 30, tpm: 8_000, rpd: 25 },
      tokensPerDay: 100_000,
    });

    env.NEXEDU_AI_COMPANION_BASE_URL = 'https://unapproved-gateway.example/v1';
    expect(loadAiPolicy(env, true).capabilityCandidates['companion-text'][0]?.provider).toBe('disabled');
  });

  it('keeps configured DeepSeek request and token day caps on the approved serving binding', () => {
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      DEEPSEEK_API_KEY: 'ds-secret-key',
      DEEPSEEK_BASE_URL: 'https://api.deepseek.example/v1',
      DEEPSEEK_MODEL: 'deepseek-v4-flash',
      DEEPSEEK_ACCOUNT_ALIAS: 'nexedu-deepseek-test',
      NEXEDU_AI_RESEARCH_PROVIDER: 'deepseek',
      NEXEDU_AI_RESEARCH_MODEL: 'deepseek-v4-flash',
      NEXEDU_AI_RESEARCH_BASE_URL: 'https://api.deepseek.example/v1',
      NEXEDU_AI_RESEARCH_API_KEY_ENV: 'DEEPSEEK_API_KEY',
      NEXEDU_AI_RESEARCH_ACCOUNT_ALIAS: 'nexedu-deepseek-test',
      NEXEDU_AI_RESEARCH_RPM: '17',
      NEXEDU_AI_RESEARCH_TPM: '9000',
      NEXEDU_AI_RESEARCH_RPD: '13',
      NEXEDU_AI_RESEARCH_TPD: '40000',
    };

    const policy = loadAiPolicy(env, true);
    expect(policy.capabilityCandidates['research-text'][0]).toMatchObject({
      provider: 'deepseek',
      limits: { rpm: 17, tpm: 9000, rpd: 13 },
      tokensPerDay: 40000,
    });
    expect(policy.capabilityCandidates['companion-text'].find((candidate) => candidate.provider === 'deepseek')).toMatchObject({
      accountAlias: 'nexedu-deepseek-test',
      limits: { rpm: 17, tpm: 9000, rpd: 13 },
      tokensPerDay: 40000,
    });

    const multipleScopes = loadAiPolicy({
      ...env,
      NEXEDU_AI_COMPANION_PROVIDER: 'deepseek',
      NEXEDU_AI_COMPANION_MODEL: 'deepseek-v4-flash',
      NEXEDU_AI_COMPANION_BASE_URL: 'https://api.deepseek.example/v1',
      NEXEDU_AI_COMPANION_API_KEY_ENV: 'DEEPSEEK_API_KEY',
      NEXEDU_AI_COMPANION_ACCOUNT_ALIAS: 'nexedu-deepseek-test',
      NEXEDU_AI_COMPANION_RPM: '20',
      NEXEDU_AI_COMPANION_TPM: '12000',
      NEXEDU_AI_COMPANION_RPD: '25',
      NEXEDU_AI_COMPANION_TPD: '60000',
    }, true);
    expect(multipleScopes.capabilityCandidates['companion-text'][0]).toMatchObject({
      provider: 'deepseek',
      limits: { rpm: 17, tpm: 9000, rpd: 13 },
      tokensPerDay: 40000,
    });
  });

  it('preserves DeepSeek portability tuple while failing closed on decommissioned Gemini or invalid URLs/protocols', () => {
    const portableEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      DEEPSEEK_API_KEY: 'ds-secret-key',
      DEEPSEEK_BASE_URL: 'https://gateway.deepseek.example/v1',
      DEEPSEEK_MODEL: 'deepseek-v4-flash',
    };
    expect(validateProviderConfiguration(portableEnv)).toEqual({ valid: true, errors: [] });
    const policy = loadAiPolicy(portableEnv, true);
    const research = policy.capabilityCandidates['research-text'].find((c) => c.provider === 'deepseek');
    expect(research).toMatchObject({
      configured: true,
      provider: 'deepseek',
      endpoint: 'https://gateway.deepseek.example/v1/chat/completions',
      model: 'deepseek-v4-flash',
    });

    // Reject Gemini explicitly even if supplied via NEXEDU_AI_*_PROVIDER
    const geminiValidation = validateProviderConfiguration({
      NEXEDU_AI_COMPANION_PROVIDER: 'gemini',
      NEXEDU_AI_COMPANION_MODEL: 'gemini-3.5-flash',
      NEXEDU_AI_COMPANION_BASE_URL: 'https://generativelanguage.googleapis.com/v1beta',
    });
    expect(geminiValidation.valid).toBe(false);
    expect(geminiValidation.errors.join(',')).toContain('UNSUPPORTED_DECOMMISSIONED_PROVIDER(gemini)');

    // Reject non-HTTPS remote URLs outside loopback & unsupported protocols
    const badProtocol = validateProviderConfiguration({
      NEXEDU_AI_OPERATOR_PROVIDER: 'openai-compatible',
      NEXEDU_AI_OPERATOR_MODEL: 'llama-4',
      NEXEDU_AI_OPERATOR_BASE_URL: 'https://remote.secure.example/v1',
      NEXEDU_AI_OPERATOR_PROTOCOL: 'anthropic-messages',
      NEXEDU_AI_OPERATOR_API_KEY: 'op-key',
    });
    expect(badProtocol.valid).toBe(false);
    expect(badProtocol.errors[0]).toContain('UNSUPPORTED_PROTOCOL(anthropic-messages)');

    const badUrl = validateProviderConfiguration({
      NEXEDU_AI_OPERATOR_PROVIDER: 'openai-compatible',
      NEXEDU_AI_OPERATOR_MODEL: 'llama-4',
      NEXEDU_AI_OPERATOR_BASE_URL: 'http://remote.insecure.example/v1',
      NEXEDU_AI_OPERATOR_API_KEY: 'op-key',
    });
    expect(badUrl.valid).toBe(false);
    expect(badUrl.errors[0]).toContain('BASE_URL:MISSING_OR_INVALID_PUBLIC_HTTPS');
  });

  it('permits high reasoningEffort on deepseek scope and rejects unsupported efforts', () => {
    const dsHighEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://127.0.0.1:6379',
      RESEARCH_KEY: 'secret-research-key',
      NEXEDU_AI_RESEARCH_PROVIDER: 'deepseek',
      NEXEDU_AI_RESEARCH_MODEL: 'deepseek-v4.1-flash',
      NEXEDU_AI_RESEARCH_BASE_URL: 'https://api.deepseek.example/v1',
      NEXEDU_AI_RESEARCH_API_KEY_ENV: 'RESEARCH_KEY',
      NEXEDU_AI_RESEARCH_REASONING_EFFORT: 'high',
    };
    expect(validateProviderConfiguration(dsHighEnv)).toEqual({ valid: true, errors: [] });
    const resolved = resolveConfiguredProviderForCapability('research-text', {
      maxPromptBytes: 256_000, maxInputTokens: 96_000, maxOutputTokens: 8_000,
    }, dsHighEnv);
    expect(resolved.errors).toEqual([]);
    expect(resolved.config?.reasoningEffort).toBe('high');

    const invalidEffort = validateProviderConfiguration({
      ...dsHighEnv,
      NEXEDU_AI_RESEARCH_REASONING_EFFORT: 'max',
    });
    expect(invalidEffort.valid).toBe(false);
    expect(invalidEffort.errors.join(',')).toContain('NEXEDU_AI_RESEARCH_REASONING_EFFORT');
  });
});
