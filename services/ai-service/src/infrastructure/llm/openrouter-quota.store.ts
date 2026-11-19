import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { closeCache, getCacheClient, initCache } from '@lms/cache';

const PREFIX = 'nexedu:openrouter-quota:v1';
const reserveScript = `
local now = tonumber(ARGV[1])
local rpm = tonumber(ARGV[2])
local rpd = tonumber(ARGV[3])
if redis.call('EXISTS', KEYS[1]) == 0 or redis.call('EXISTS', KEYS[2]) == 0 then return -99 end
if redis.call('EXISTS', KEYS[3]) == 1 then return 2 end
local minute = tonumber(redis.call('GET', KEYS[1]) or '-1')
local day = tonumber(redis.call('GET', KEYS[2]) or '-1')
if minute < 0 or day < 0 then return -99 end
if minute + 1 > rpm then return -1 end
if day + 1 > rpd then return -2 end
redis.call('INCR', KEYS[1]); redis.call('INCR', KEYS[2])
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[4])); redis.call('PEXPIRE', KEYS[2], tonumber(ARGV[5]))
redis.call('PSETEX', KEYS[3], tonumber(ARGV[6]), '1')
return 1
`;
const restoreScript = `
local minute = tonumber(redis.call('GET', KEYS[1]) or '-1')
local day = tonumber(redis.call('GET', KEYS[2]) or '-1')
if minute < 0 then redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[3]) end
if day < 0 then redis.call('SET', KEYS[2], ARGV[2], 'PX', ARGV[4]) end
for i = 3, #KEYS do if redis.call('EXISTS', KEYS[i]) == 0 then redis.call('PSETEX', KEYS[i], ARGV[5], '1') end end
return 1
`;

type RedisQuotaClient = { eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown> };
export type OpenRouterQuotaRecovery = { minuteRequests: number; dayRequests: number; attemptIds: string[] };
export type OpenRouterQuotaResult = { reserved: true; minuteWindow: number; windowId: string }
  | { reserved: false; reason: 'RPM_EXCEEDED' | 'RPD_EXCEEDED' | 'UNAVAILABLE' };

function validCount(value: number): boolean { return Number.isSafeInteger(value) && value >= 0; }
function keys(accountAlias: string, windowId: string, nowMs: number, attemptId: string): { minute: number; windowId: string; rows: string[] } {
  if (!/^[a-z0-9][a-z0-9._:-]{0,63}$/iu.test(accountAlias) || !/^[0-9a-f-]{36}$/iu.test(attemptId)
    || !/^[a-zA-Z0-9._:-]{1,120}$/u.test(windowId) || !Number.isSafeInteger(nowMs) || nowMs < 0) throw new OpenRouterQuotaStoreUnavailableError();
  const accountHash = createHash('sha256').update(accountAlias.toLowerCase()).digest('hex');
  const base = `${PREFIX}:{${accountHash}}`;
  const minute = Math.floor(nowMs / 60_000);
  const windowHash = createHash('sha256').update(windowId).digest('hex');
  return { minute, windowId, rows: [`${base}:minute:${minute}`, `${base}:bind-window:${windowHash}`,
    `${base}:attempt:${attemptId}`] };
}

export class OpenRouterQuotaStoreUnavailableError extends Error {
  constructor() { super('OpenRouter quota store unavailable'); this.name = 'OpenRouterQuotaStoreUnavailableError'; }
}

@Injectable()
export class RedisOpenRouterQuotaStore {
  constructor(private readonly getClient: () => RedisQuotaClient | null = () => getCacheClient() as RedisQuotaClient | null) {}

  async initialize(redisUrl = process.env.CACHE_REDIS_URL?.trim()): Promise<void> {
    if (!redisUrl) throw new OpenRouterQuotaStoreUnavailableError();
    await initCache(redisUrl);
    if (!this.getClient()) throw new OpenRouterQuotaStoreUnavailableError();
  }

  async onModuleDestroy(): Promise<void> { await closeCache(); }

  async reserveCall(input: { attemptId: string; accountAlias: string; rpm: number; rpd: number; nowMs: number;
    window: { id: string; startMs: number; endMs: number; baselineRequests: number; remainingRequests: number; limit: number };
    recover: () => Promise<OpenRouterQuotaRecovery | null> }): Promise<OpenRouterQuotaResult> {
    if (!validCount(input.rpm) || input.rpm < 1 || input.rpm > 20 || !validCount(input.rpd) || input.rpd < 1 || input.rpd > 50) {
      return { reserved: false, reason: 'UNAVAILABLE' };
    }
    const client = this.getClient();
    if (!client) return { reserved: false, reason: 'UNAVAILABLE' };
    if (input.nowMs < input.window.startMs || input.nowMs >= input.window.endMs
      || input.window.endMs - input.window.startMs > 45 * 60_000
      || input.window.baselineRequests + input.window.remainingRequests !== input.window.limit
      || input.window.limit !== input.rpd) return { reserved: false, reason: 'UNAVAILABLE' };
    let identity: ReturnType<typeof keys>;
    try { identity = keys(input.accountAlias, input.window.id, input.nowMs, input.attemptId); }
    catch { return { reserved: false, reason: 'UNAVAILABLE' }; }
    const nextMinuteMs = (identity.minute + 1) * 60_000;
    const minuteTtl = Math.max(1, nextMinuteMs - input.nowMs + 1_000);
    const dayTtl = Math.max(1, input.window.endMs - input.nowMs + 1_000);
    const args = [String(input.nowMs), String(input.rpm), String(input.rpd), String(minuteTtl), String(dayTtl), String(Math.max(dayTtl, 86_400_000))];
    let result: unknown;
    try {
      result = await client.eval(reserveScript, { keys: identity.rows, arguments: args });
      if (Number(result) === -99) {
        const recovered = await input.recover();
        if (!recovered || !validCount(recovered.minuteRequests) || !validCount(recovered.dayRequests)
          || !Array.isArray(recovered.attemptIds) || recovered.attemptIds.some(id => !/^[0-9a-f-]{36}$/iu.test(id))) {
          return { reserved: false, reason: 'UNAVAILABLE' };
        }
        const restore = await client.eval(restoreScript, { keys: [...identity.rows.slice(0, 2),
          ...recovered.attemptIds.map(id => identity.rows[0]!.replace(/:minute:\d+$/u, `:attempt:${id}`))],
          arguments: [String(recovered.minuteRequests), String(recovered.dayRequests), String(minuteTtl), String(dayTtl), String(Math.max(dayTtl, 86_400_000))] });
        if (Number(restore) !== 1) return { reserved: false, reason: 'UNAVAILABLE' };
        result = await client.eval(reserveScript, { keys: identity.rows, arguments: args });
      }
    } catch { return { reserved: false, reason: 'UNAVAILABLE' }; }
    switch (Number(result)) {
      case 1: case 2: return { reserved: true, minuteWindow: identity.minute, windowId: identity.windowId };
      case -1: return { reserved: false, reason: 'RPM_EXCEEDED' };
      case -2: return { reserved: false, reason: 'RPD_EXCEEDED' };
      default: return { reserved: false, reason: 'UNAVAILABLE' };
    }
  }
}

export function openRouterQuotaKeysForTest(accountAlias: string, windowId: string, nowMs: number, attemptId: string) {
  return keys(accountAlias, windowId, nowMs, attemptId);
}
