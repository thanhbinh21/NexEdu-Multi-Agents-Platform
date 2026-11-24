import { describe, expect, it } from 'vitest';
import { openRouterQuotaKeysForTest, RedisOpenRouterQuotaStore } from '../../../src/infrastructure/llm/openrouter-quota.store.js';

const attemptId = '01234567-89ab-4cde-8fab-0123456789ab';
const window = { id: 'bind-run-1', startMs: 1_800_000_000_000, endMs: 1_800_002_700_000,
  baselineRequests: 7, remainingRequests: 43, limit: 50 };

describe('OpenRouter shared quota admission', () => {
  it('hashes account/window identity and never places the alias in Redis keys', () => {
    const first = openRouterQuotaKeysForTest('NexEdu-Approved-Account', window.id, window.startMs, attemptId);
    const second = openRouterQuotaKeysForTest('nexedu-approved-account', window.id, window.startMs, attemptId);
    expect(first).toEqual(second);
    expect(first.rows.join(' ')).not.toContain('nexedu-approved-account');
    expect(first.rows[1]).toContain('bind-window');
  });

  it('reconstructs missing shared counters from attested baseline plus durable local attempts', async () => {
    const calls: Array<{ script: string; keys: string[] }> = [];
    const client = { eval: async (script: string, options: { keys: string[] }) => {
      calls.push({ script, keys: options.keys });
      if (calls.length === 1) return -99;
      return 1;
    } };
    const store = new RedisOpenRouterQuotaStore(() => client);
    const recover = async () => ({ minuteRequests: 1, dayRequests: 8, attemptIds: [attemptId] });
    const result = await store.reserveCall({ attemptId: '11234567-89ab-4cde-8fab-0123456789ab', accountAlias: 'approved-alias',
      rpm: 20, rpd: 50, nowMs: window.startMs + 1_000, window, recover });
    expect(calls).toHaveLength(3);
    expect(result).toEqual({ reserved: true, minuteWindow: Math.floor((window.startMs + 1_000) / 60_000), windowId: window.id });
    expect(calls[1]?.script).toContain("redis.call('SET'");
    expect(calls[1]?.keys[1]).toContain('bind-window');
  });

  it('fails closed when the shared store is absent or the bound window expired', async () => {
    const absent = new RedisOpenRouterQuotaStore(() => null);
    const validInput = { attemptId, accountAlias: 'approved-alias', rpm: 20, rpd: 50,
      nowMs: window.startMs + 1_000, window, recover: async () => ({ minuteRequests: 0, dayRequests: 7, attemptIds: [] }) };
    await expect(absent.reserveCall(validInput)).resolves.toEqual({ reserved: false, reason: 'UNAVAILABLE' });
    const store = new RedisOpenRouterQuotaStore(() => ({ eval: async () => 1 }));
    await expect(store.reserveCall({ ...validInput, nowMs: window.endMs })).resolves.toEqual({ reserved: false, reason: 'UNAVAILABLE' });
  });
});
