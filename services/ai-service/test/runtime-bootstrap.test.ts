import { afterEach, describe, expect, it, vi } from 'vitest';

const cache = vi.hoisted(() => ({ initCache: vi.fn(), closeCache: vi.fn() }));
vi.mock('@lms/cache', () => cache);

import { configureAiRuntimeEnvironment, initializeAiRuntimeCache } from '../src/runtime-bootstrap.js';

describe('AI runtime cache bootstrap', () => {
  const originalCacheUrl = process.env.CACHE_REDIS_URL;

  afterEach(() => {
    vi.unstubAllEnvs();
    cache.initCache.mockReset();
    if (originalCacheUrl === undefined) delete process.env.CACHE_REDIS_URL;
    else process.env.CACHE_REDIS_URL = originalCacheUrl;
  });

  it('removes retired and current provider credentials from dispatcher processes', () => {
    vi.stubEnv('AI_PROCESS_ROLE', 'dispatcher');
    const keys = ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'NEXEDU_GEMINI_PROJECTS_JSON', 'GROQ_API_KEY',
      'DEEPSEEK_API_KEY', 'NEXEDU_AI_COMPANION_API_KEY', 'AI_TRANSCRIPTION_API_KEY', 'AI_CREATOR_PATH_THUMBNAIL_GEMINI_API_KEY', 'CLOUDFLARE_WORKERS_AI_API_TOKEN'];
    for (const key of keys) vi.stubEnv(key, 'fixture-only');
    configureAiRuntimeEnvironment();
    for (const key of keys) expect(process.env[key]).toBeUndefined();
    expect(process.env.AI_PROVIDER_DISPATCH_ENABLED).toBe('false');
  });

  it('initializes shared cache before the AI runtime when Redis is configured', async () => {
    process.env.CACHE_REDIS_URL = '  redis://development-cache  ';

    await initializeAiRuntimeCache();

    expect(cache.initCache).toHaveBeenCalledOnce();
    expect(cache.initCache).toHaveBeenCalledWith('redis://development-cache');
  });

  it('leaves cache unavailable when Redis is not configured', async () => {
    delete process.env.CACHE_REDIS_URL;

    await initializeAiRuntimeCache();

    expect(cache.initCache).not.toHaveBeenCalled();
  });
});
