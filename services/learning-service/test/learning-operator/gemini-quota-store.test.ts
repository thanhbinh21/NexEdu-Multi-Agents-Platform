import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { closeCache, getCacheClient, initCache } from '@lms/cache';
import { RedisGeminiQuotaStore } from '../../src/modules/agent-owner/operator/gemini-quota-store.js';

if (process.env.NEXEDU_RUN_REDIS_QUOTA_PROBE === 'true') await import('../../src/infrastructure/runtime/load-env.js');

const now = Date.parse('2026-10-23T06:59:58.000Z');
const quota = {
  projectId: 'project-safe-01',
  model: 'gemini-3.5-flash-lite' as const,
  limits: { rpm: 4, tpm: 1_000, rpd: 20 },
  countedInputTokens: 25,
  maxOutputTokens: 200,
  nowMs: now,
};

describe('RedisGeminiQuotaStore', () => {
  it('atomically reserves one generate request and counted input plus maximum output tokens', async () => {
    const evalRedis = vi.fn().mockResolvedValue(1);
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalRedis } as never));

    await expect(store.reserve(quota)).resolves.toEqual({ reserved: true });

    expect(evalRedis).toHaveBeenCalledOnce();
    const [script, options] = evalRedis.mock.calls[0] as unknown as [string, { keys: string[]; arguments: string[] }];
    expect(script).toContain('INCRBY');
    expect(script).toContain('PEXPIRE');
    expect(options.keys).toHaveLength(4);
    expect(options.keys.join(':')).not.toContain(quota.projectId);
    expect(options.arguments).toEqual(expect.arrayContaining([
      String(now), '20', '4', '1000', '225', '3000', '3000',
    ]));
    expect(options.keys.some(key => key.includes(':minute:'))).toBe(true);
    expect(options.keys.some(key => key.includes(':pacific-day:2026-10-22:'))).toBe(true);
  });

  it('returns the exact quota denial reason without reserving a second generate hop', async () => {
    const evalRedis = vi.fn().mockResolvedValue(-3);
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalRedis } as never));

    await expect(store.reserve(quota)).resolves.toEqual({ reserved: false, reason: 'RPM_EXCEEDED' });
    expect(evalRedis).toHaveBeenCalledOnce();
  });

  it('fails closed when Redis is absent or the reservation command fails', async () => {
    const absent = new RedisGeminiQuotaStore(() => null);
    await expect(absent.reserve(quota)).rejects.toMatchObject({ code: 'QUOTA_STORE_UNAVAILABLE' });

    const broken = new RedisGeminiQuotaStore(() => ({ eval: vi.fn().mockRejectedValue(new Error('offline')) } as never));
    await expect(broken.reserve(quota)).rejects.toMatchObject({ code: 'QUOTA_STORE_UNAVAILABLE' });
  });

  it('persists a cooldown bounded to five minutes', async () => {
    const evalRedis = vi.fn().mockResolvedValue(now + 300_000);
    const store = new RedisGeminiQuotaStore(() => ({ eval: evalRedis } as never));

    await store.recordCooldown(quota.projectId, quota.model, now, 10 * 60_000);

    const [script, options] = evalRedis.mock.calls[0] as unknown as [string, { keys: string[]; arguments: string[] }];
    expect(script).toContain('PSETEX');
    expect(options.keys).toHaveLength(1);
    expect(options.arguments).toEqual([String(now), '300000']);
  });

  it.skipIf(process.env.NEXEDU_RUN_REDIS_QUOTA_PROBE !== 'true' || !process.env.CACHE_REDIS_URL)(
    'retains a project/model reservation across separate provider Node processes', async () => {
    const redisUrl = process.env.CACHE_REDIS_URL;
    if (!redisUrl) throw new Error('CACHE_REDIS_URL is required for the Redis restart probe');
    const projectId = `quota-restart-${randomUUID()}`;
    const model = 'gemini-3.5-flash-lite';
    const probeNow = Math.floor((Date.now() + 5 * 60_000) / 60_000) * 60_000 + 10_000;
    const identityHash = createHash('sha256').update(`${projectId}\0${model}`).digest('hex');
    const base = `nexedu:learning-operator:gemini-quota:v1:{${identityHash}}`;
    const pacificDay = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date(probeNow));
    const keys = [
      `${base}:minute:${Math.floor(probeNow / 60_000)}:requests`,
      `${base}:minute:${Math.floor(probeNow / 60_000)}:tokens`,
      `${base}:pacific-day:${pacificDay}:requests`,
      `${base}:cooldown`,
    ];
    const childSource = `(async () => {
      await import('./src/infrastructure/runtime/load-env.js');
      const { closeCache, getCacheClient, initCache } = await import('@lms/cache');
      const { GeminiOperatorProvider } = await import('./src/modules/agent-owner/operator/gemini-operator-provider.js');
      const { RedisGeminiQuotaStore } = await import('./src/modules/agent-owner/operator/gemini-quota-store.js');
      const projectId = process.env.QUOTA_PROBE_PROJECT;
      const model = 'gemini-3.5-flash-lite';
      const fixedNow = Number(process.env.QUOTA_PROBE_NOW);
      Date.now = () => fixedNow;
      const policy = {
        providerEnabled: true, version: 'policy-v1',
        provider: { id: 'gemini', model, apiKey: 'fixture-key', maxInputTokens: 100, maxProtocolBytes: 48000, maxOutputTokens: 10 },
        geminiRoute: { enabled: true, chain: [model], projects: [{
          projectId, apiKeyEnv: 'GEMINI_TEST_KEY', keyFingerprint: 'fixture', enabled: true, verified: true,
          authorized: true, freeTier: true, modelLimits: { [model]: { rpm: 1, tpm: 1000, rpd: 10 } },
        }] },
      };
      let generateCalls = 0;
      const fetcher = async (url) => url.includes(':countTokens')
        ? new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 })
        : (generateCalls++, new Response(JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'ask_user', args: { question: 'Which topic?' } } }] } }],
          usageMetadata: { promptTokenCount: 25, candidatesTokenCount: 5, totalTokenCount: 30 },
        }), { status: 200 }));
      let result;
      try {
        await initCache(process.env.CACHE_REDIS_URL);
        const provider = new GeminiOperatorProvider(policy, fetcher, () => 'fixture-key', undefined,
          new RedisGeminiQuotaStore(() => getCacheClient()));
        try {
          await provider.decide({ reviewedGoal: 'Learn SQL.', checkpoint: { observations: [] }, toolSchemas: [], sourceRefs: [], policyVersion: 'policy-v1' }, new AbortController().signal);
          result = { status: 'OK' };
        } catch (error) {
          result = { status: 'DENIED', code: error.code ?? 'ERROR', notDispatched: error.notDispatched ?? false };
        }
      } catch {
        process.exitCode = 2;
      } finally {
        await closeCache();
      }
      if (result) process.stdout.write('QUOTA_PROBE_RESULT:' + JSON.stringify({ ...result, generateCalls }));
    })().catch(() => { process.exitCode = 2; });`;

    const runChild = (role: 'first' | 'recreated') => spawnSync(process.execPath,
      ['--import', 'tsx/esm', '-e', childSource], {
        cwd: process.cwd(), encoding: 'utf8', timeout: 30_000, maxBuffer: 1024 * 1024,
        env: { ...process.env, CACHE_REDIS_URL: redisUrl, QUOTA_PROBE_PROJECT: projectId,
          QUOTA_PROBE_NOW: String(probeNow), QUOTA_PROBE_ROLE: role },
      });
    const childDiagnostic = (child: ReturnType<typeof runChild>) =>
      `${child.error?.message ?? ''}\n${child.stderr}\n${child.stdout}`.replaceAll(redisUrl, '[Redis URL redacted]').slice(-1_000);

    let client: ReturnType<typeof getCacheClient> = null;
    try {
      await initCache(redisUrl);
      client = getCacheClient();
      if (!client) throw new Error('Redis cache did not become ready for the restart probe');
      await client.del(keys);

      const first = runChild('first');
      expect(first.status, `first provider process should exit cleanly: ${childDiagnostic(first)}`).toBe(0);
      const firstMatch = /QUOTA_PROBE_RESULT:(\{[^\r\n]*\})/u.exec(first.stdout);
      expect(firstMatch && JSON.parse(firstMatch[1]!)).toEqual({ status: 'OK', generateCalls: 1 });

      const recreated = runChild('recreated');
      expect(recreated.status, `recreated provider process should exit cleanly: ${childDiagnostic(recreated)}`).toBe(0);
      const recreatedMatch = /QUOTA_PROBE_RESULT:(\{[^\r\n]*\})/u.exec(recreated.stdout);
      expect(recreatedMatch && JSON.parse(recreatedMatch[1]!)).toEqual({
        status: 'DENIED', code: 'LOCAL_QUOTA_DENIED', notDispatched: true, generateCalls: 0,
      });
    } finally {
      if (client) await client.del(keys);
      await closeCache();
    }
  }, 60_000);
});
