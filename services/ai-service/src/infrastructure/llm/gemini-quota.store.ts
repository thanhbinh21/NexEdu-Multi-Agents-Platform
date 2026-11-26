import { createHash } from 'node:crypto';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { cachePing, closeCache, getCacheClient, initCache } from '@lms/cache';
import type { GeminiModel, GeminiModelLimits } from '../../agent-core/policies/ai-policy.js';

const MAX_COOLDOWN_MS = 5 * 60_000;
const KEY_PREFIX = 'nexedu:learning-operator:gemini-quota:v1';
const ROUTE_ASSIGNMENT_TTL_MS = 86_400_000;
const ROUTE_CURSOR_TTL_MS = 30 * ROUTE_ASSIGNMENT_TTL_MS;

const selectProjectScript = `
local prior = redis.call('GET', KEYS[2])
local count = tonumber(ARGV[1])
if prior then
  local index = tonumber(prior)
  if not index or index < 0 or index >= count then return -1 end
  return index
end
local next = redis.call('INCR', KEYS[1])
local index = (next - 1) % count
redis.call('PSETEX', KEYS[2], ARGV[2], tostring(index))
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return index
`;

const reserveScript = `
local now = tonumber(ARGV[1])
local rpd = tonumber(ARGV[2])
local rpm = tonumber(ARGV[3])
local tpm = tonumber(ARGV[4])
local reservedTokens = tonumber(ARGV[5])
local minuteTtl = tonumber(ARGV[6])
local dayTtl = tonumber(ARGV[7])
local admissionTtl = tonumber(ARGV[8])
if redis.call('EXISTS', KEYS[1]) == 0 or redis.call('EXISTS', KEYS[2]) == 0 or redis.call('EXISTS', KEYS[3]) == 0 then return -99 end
local cooldownUntil = tonumber(redis.call('GET', KEYS[4]) or '0')
if cooldownUntil > now then return -1 end
if redis.call('EXISTS', KEYS[5]) == 1 then return 2 end
local dayRequests = tonumber(redis.call('GET', KEYS[3]) or '0')
local minuteRequests = tonumber(redis.call('GET', KEYS[1]) or '0')
local minuteTokens = tonumber(redis.call('GET', KEYS[2]) or '0')
if not dayRequests or not minuteRequests or not minuteTokens then return -99 end
if dayRequests + 1 > rpd then return -2 end
if minuteRequests + 1 > rpm then return -3 end
if minuteTokens + reservedTokens > tpm then return -4 end
redis.call('INCRBY', KEYS[1], 1)
redis.call('INCRBY', KEYS[2], reservedTokens)
redis.call('INCRBY', KEYS[3], 1)
redis.call('PEXPIRE', KEYS[1], minuteTtl)
redis.call('PEXPIRE', KEYS[2], minuteTtl)
redis.call('PEXPIRE', KEYS[3], dayTtl)
redis.call('PSETEX', KEYS[5], admissionTtl, '1')
return 1
`;

const inspectScript = `
-- inspect read-only pool state
local minuteRequests = tonumber(redis.call('GET', KEYS[1]))
local minuteTokens = tonumber(redis.call('GET', KEYS[2]))
local dayRequests = tonumber(redis.call('GET', KEYS[3]))
local cooldownUntil = tonumber(redis.call('GET', KEYS[4]) or '0')
return cjson.encode({ minuteRequests = minuteRequests, minuteTokens = minuteTokens, dayRequests = dayRequests, cooldownUntil = cooldownUntil })
`;

const restoreScript = `
local now = tonumber(ARGV[1])
local minuteTtl = tonumber(ARGV[2])
local dayTtl = tonumber(ARGV[3])
local minuteRequests = tonumber(ARGV[4])
local minuteTokens = tonumber(ARGV[5])
local dayRequests = tonumber(ARGV[6])
local cooldownUntil = tonumber(ARGV[7])
local function restoreFloor(key, floor, ttl)
  local current = tonumber(redis.call('GET', key) or '-1')
  if current < floor then
    redis.call('SET', key, floor, 'PX', ttl)
  else
    redis.call('PEXPIRE', key, ttl)
  end
end
restoreFloor(KEYS[1], minuteRequests, minuteTtl)
restoreFloor(KEYS[2], minuteTokens, minuteTtl)
restoreFloor(KEYS[3], dayRequests, dayTtl)
if cooldownUntil > now and cooldownUntil > tonumber(redis.call('GET', KEYS[4]) or '0') then
  redis.call('PSETEX', KEYS[4], 86400000, cooldownUntil)
end
for index = 5, #KEYS do
  if redis.call('EXISTS', KEYS[index]) == 0 then redis.call('PSETEX', KEYS[index], math.max(dayTtl, 86400000), '1') end
end
return 1
`;

const cooldownScript = `
local now = tonumber(ARGV[1])
local delay = tonumber(ARGV[2])
local requestedUntil = now + delay
local currentUntil = tonumber(redis.call('GET', KEYS[1]) or '0')
if currentUntil >= requestedUntil then return currentUntil end
redis.call('PSETEX', KEYS[1], 86400000, requestedUntil)
return requestedUntil
`;

const claimProbeScript = `
local untilAt = redis.call('GET', KEYS[1])
if not untilAt then return 0 end
if tonumber(untilAt) > tonumber(ARGV[1]) then return -1 end
if redis.call('SET', KEYS[2], ARGV[2] .. ':' .. untilAt, 'PX', ARGV[3], 'NX') then return 1 end
return -1
`;

const finishProbeScript = `
local lease = redis.call('GET', KEYS[2])
local prefix = ARGV[1] .. ':'
if not lease or string.sub(lease, 1, string.len(prefix)) ~= prefix then return 0 end
if ARGV[2] == '1' and redis.call('GET', KEYS[1]) == string.sub(lease, string.len(prefix) + 1) then
  redis.call('DEL', KEYS[1])
end
return redis.call('DEL', KEYS[2])
`;

const recordModelOverloadScript = `
local now = tonumber(ARGV[1])
local delay = tonumber(ARGV[2])
local projectId = ARGV[3]
local windowMs = tonumber(ARGV[4])
redis.call('PSETEX', KEYS[1], windowMs, projectId)
local first = redis.call('GET', KEYS[2])
if first and first ~= projectId then
  local requestedUntil = now + delay
  local currentUntil = tonumber(redis.call('GET', KEYS[3]) or '0')
  if currentUntil < requestedUntil then
    redis.call('PSETEX', KEYS[3], delay, tostring(requestedUntil))
  end
  return 1
end
redis.call('PSETEX', KEYS[2], windowMs, projectId)
return 0
`;

const readModelDegradedScript = `
local now = tonumber(ARGV[1])
local untilAt = tonumber(redis.call('GET', KEYS[1]) or '0')
if untilAt > now then return untilAt end
return 0
`;

const clearModelDegradedScript = `
redis.call('DEL', KEYS[1])
redis.call('DEL', KEYS[2])
return 1
`;

type RedisQuotaClient = {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
};

export type GeminiQuotaAdmission = {
  attemptId: string;
  projectId: string;
  model: GeminiModel;
  quotaBucketId?: string;
  limits: GeminiModelLimits;
  reservedTokens: number;
  nowMs: number;
  recover: () => Promise<GeminiQuotaRecovery | null>;
};
export type GeminiQuotaRecovery = { minuteRequests: number; minuteTokens: number; dayRequests: number; cooldownUntil: number; attemptIds: string[] };
export type GeminiQuotaAdmissionResult = { reserved: true } | { reserved: false; reason: 'COOLDOWN' | 'RPD_EXCEEDED' | 'RPM_EXCEEDED' | 'TPM_EXCEEDED' };
export type GeminiQuotaCapacityResult = { available: true } | { available: false; reason: 'COOLDOWN' | 'RPD_EXCEEDED' | 'RPM_EXCEEDED' | 'TPM_EXCEEDED' | 'UNAVAILABLE' };
export type GeminiQuotaCapacityWithRetryResult =
  | { available: true }
  | { available: false; reason: 'COOLDOWN' | 'RPD_EXCEEDED' | 'RPM_EXCEEDED' | 'TPM_EXCEEDED' | 'UNAVAILABLE'; retryAtMs?: number };
export type GeminiQuotaCapacityInspection = {
  projectId: string;
  model: GeminiModel;
  quotaBucketId?: string;
  limits: GeminiModelLimits;
  nowMs: number;
  recover: () => Promise<GeminiQuotaRecovery | null>;
};

export class GeminiQuotaStoreUnavailableError extends Error {
  constructor() { super('Gemini quota service is unavailable'); this.name = 'GeminiQuotaStoreUnavailableError'; }
}

function pacificDateParts(nowMs: number): { year: number; month: number; day: number; key: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const year = Number(values.year); const month = Number(values.month); const day = Number(values.day);
  if (![year, month, day].every(Number.isSafeInteger)) throw new GeminiQuotaStoreUnavailableError();
  return { year, month, day, key: `${values.year}-${values.month}-${values.day}` };
}

function pacificOffsetMs(atMs: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(atMs));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const localAsUtc = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
  return localAsUtc - Math.floor(atMs / 1000) * 1000;
}

function nextPacificMidnightMs(nowMs: number, date: { year: number; month: number; day: number }): number {
  const nextLocalDateAsUtc = Date.UTC(date.year, date.month - 1, date.day + 1);
  const offset = pacificOffsetMs(nextLocalDateAsUtc + 8 * 60 * 60_000);
  return Math.max(nowMs + 1, nextLocalDateAsUtc - offset);
}

function keyBase(projectId: string, modelOrBucketId: string): string {
  const identityHash = createHash('sha256').update(`${projectId}\0${modelOrBucketId}`).digest('hex');
  return `${KEY_PREFIX}:{${identityHash}}`;
}

export function geminiProjectSelectionRedisKeys(routeIdentity: string, callerService: string, requestId: string): string[] {
  const routeHash = createHash('sha256').update(routeIdentity).digest('hex');
  const requestHash = createHash('sha256').update(`${callerService}\0${requestId}`).digest('hex');
  const base = `${KEY_PREFIX}:route:v1:{${routeHash}}`;
  return [`${base}:cursor`, `${base}:request:${requestHash}`];
}

function positiveSafeInteger(value: number): boolean { return Number.isSafeInteger(value) && value > 0; }

export function geminiQuotaWindow(nowMs: number): { minuteWindow: number; pacificDay: string } {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new GeminiQuotaStoreUnavailableError();
  return { minuteWindow: Math.floor(nowMs / 60_000), pacificDay: pacificDateParts(nowMs).key };
}

export function geminiQuotaPoolKey(projectId: string, modelOrBucketId: string): string {
  return createHash('sha256').update(`${projectId}\0${modelOrBucketId}`).digest('hex');
}

function validBucketId(value: string | undefined): boolean {
  return value === undefined || /^[a-z0-9][a-z0-9._:-]{0,63}$/u.test(value);
}

@Injectable()
export class RedisGeminiQuotaStore implements OnModuleDestroy {
  constructor(private readonly getClient: () => RedisQuotaClient | null = () => getCacheClient() as RedisQuotaClient | null) {}

  async onModuleDestroy(): Promise<void> { await closeCache(); }

  async selectProjectIndex(routeIdentity: string, callerService: string, requestId: string, candidateCount: number): Promise<number> {
    if (!routeIdentity.trim() || !callerService.trim() || !requestId.trim() || !Number.isSafeInteger(candidateCount) || candidateCount < 1) {
      throw new GeminiQuotaStoreUnavailableError();
    }
    if (candidateCount === 1) return 0;
    const client = this.getClient();
    if (!client) throw new GeminiQuotaStoreUnavailableError();
    const keys = geminiProjectSelectionRedisKeys(routeIdentity, callerService, requestId);
    try {
      const result = await client.eval(selectProjectScript, { keys, arguments: [String(candidateCount),
        String(ROUTE_ASSIGNMENT_TTL_MS), String(ROUTE_CURSOR_TTL_MS)] });
      const index = Number(result);
      if (!Number.isSafeInteger(index) || index < 0 || index >= candidateCount) throw new GeminiQuotaStoreUnavailableError();
      return index;
    } catch { throw new GeminiQuotaStoreUnavailableError(); }
  }

  async initialize(redisUrl = process.env.CACHE_REDIS_URL?.trim()): Promise<void> {
    if (!redisUrl) throw new GeminiQuotaStoreUnavailableError();
    await initCache(redisUrl);
    if (!this.getClient()) throw new GeminiQuotaStoreUnavailableError();
  }

  async isAvailable(): Promise<boolean> { return cachePing(); }

  async inspectCapacity(input: GeminiQuotaCapacityInspection): Promise<GeminiQuotaCapacityResult> {
    const detailed = await this.inspectCapacityWithRetry(input);
    return detailed.available ? { available: true } : { available: false, reason: detailed.reason };
  }

  async inspectCapacityWithRetry(input: GeminiQuotaCapacityInspection): Promise<GeminiQuotaCapacityWithRetryResult> {
    if (!input.projectId || !validBucketId(input.quotaBucketId) || !positiveSafeInteger(input.limits.rpm) || !positiveSafeInteger(input.limits.tpm)
      || !positiveSafeInteger(input.limits.rpd) || !Number.isSafeInteger(input.nowMs) || input.nowMs < 0) {
      return { available: false, reason: 'UNAVAILABLE' };
    }
    const client = this.getClient();
    if (!client) return { available: false, reason: 'UNAVAILABLE' };

    const { minuteWindow } = geminiQuotaWindow(input.nowMs);
    const date = pacificDateParts(input.nowMs);
    const base = keyBase(input.projectId, input.quotaBucketId ?? input.model);
    let snapshot: { minuteRequests?: number | null; minuteTokens?: number | null; dayRequests?: number | null; cooldownUntil?: number };
    try {
      const raw = await client.eval(inspectScript, { keys: [
        `${base}:minute:${minuteWindow}:requests`, `${base}:minute:${minuteWindow}:tokens`,
        `${base}:pacific-day:${date.key}:requests`, `${base}:cooldown`,
      ], arguments: [String(input.nowMs)] });
      const decoded: unknown = typeof raw === 'string' ? JSON.parse(raw) : undefined;
      if (typeof decoded !== 'object' || decoded === null || Array.isArray(decoded)) return { available: false, reason: 'UNAVAILABLE' };
      snapshot = decoded as typeof snapshot;
    } catch { return { available: false, reason: 'UNAVAILABLE' }; }

    const cooldownUntil = snapshot.cooldownUntil;
    if (!Number.isSafeInteger(cooldownUntil) || (cooldownUntil as number) < 0) return { available: false, reason: 'UNAVAILABLE' };
    const values = [snapshot.minuteRequests, snapshot.minuteTokens, snapshot.dayRequests];
    const counters = values.map((value) => Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined);
    let effectiveCooldownUntil = cooldownUntil as number;
    if (counters.some((value) => value === undefined)) {
      let recovery: GeminiQuotaRecovery | null;
      try { recovery = await input.recover(); } catch { return { available: false, reason: 'UNAVAILABLE' }; }
      if (!recovery || ![recovery.minuteRequests, recovery.minuteTokens, recovery.dayRequests, recovery.cooldownUntil]
        .every((value) => Number.isSafeInteger(value) && value >= 0)
        || !Array.isArray(recovery.attemptIds) || recovery.attemptIds.some((id) => !/^[0-9a-f-]{36}$/iu.test(id))) {
        return { available: false, reason: 'UNAVAILABLE' };
      }
      for (let index = 0; index < counters.length; index++) {
        counters[index] = Math.max(counters[index] ?? 0,
          index === 0 ? recovery.minuteRequests : index === 1 ? recovery.minuteTokens : recovery.dayRequests);
      }
      effectiveCooldownUntil = Math.max(effectiveCooldownUntil, recovery.cooldownUntil);
      if (effectiveCooldownUntil > input.nowMs) {
        return { available: false, reason: 'COOLDOWN', retryAtMs: effectiveCooldownUntil };
      }
    } else if (effectiveCooldownUntil > input.nowMs) {
      return { available: false, reason: 'COOLDOWN', retryAtMs: effectiveCooldownUntil };
    }

    const [minuteRequests, minuteTokens, dayRequests] = counters as [number, number, number];
    if (dayRequests + 1 > input.limits.rpd) {
      return { available: false, reason: 'RPD_EXCEEDED', retryAtMs: nextPacificMidnightMs(input.nowMs, date) };
    }
    const nextMinuteMs = (minuteWindow + 1) * 60_000 + 1_000;
    if (minuteRequests + 1 > input.limits.rpm) {
      return { available: false, reason: 'RPM_EXCEEDED', retryAtMs: nextMinuteMs };
    }
    if (minuteTokens >= input.limits.tpm) {
      return { available: false, reason: 'TPM_EXCEEDED', retryAtMs: nextMinuteMs };
    }
    return { available: true };
  }

  async reserveCall(input: GeminiQuotaAdmission): Promise<GeminiQuotaAdmissionResult> {
    if (!/^[0-9a-f-]{36}$/iu.test(input.attemptId) || !input.projectId || !validBucketId(input.quotaBucketId) || !positiveSafeInteger(input.limits.rpm)
      || !positiveSafeInteger(input.limits.tpm) || !positiveSafeInteger(input.limits.rpd)
      || !Number.isSafeInteger(input.reservedTokens) || input.reservedTokens < 0 || input.reservedTokens > input.limits.tpm
      || !Number.isSafeInteger(input.nowMs) || input.nowMs < 0) throw new GeminiQuotaStoreUnavailableError();
    const client = this.getClient();
    if (!client) throw new GeminiQuotaStoreUnavailableError();

    const { minuteWindow, pacificDay } = geminiQuotaWindow(input.nowMs);
    const date = pacificDateParts(input.nowMs);
    const nextMinute = (minuteWindow + 1) * 60_000;
    const minuteTtl = Math.max(1, nextMinute - input.nowMs + 1_000);
    const dayTtl = Math.max(1, nextPacificMidnightMs(input.nowMs, date) - input.nowMs + 1_000);
    const base = keyBase(input.projectId, input.quotaBucketId ?? input.model);
    const keys = [
      `${base}:minute:${minuteWindow}:requests`, `${base}:minute:${minuteWindow}:tokens`,
      `${base}:pacific-day:${date.key}:requests`, `${base}:cooldown`, `${base}:attempt:${input.attemptId}`,
    ];
    const arguments_ = [String(input.nowMs), String(input.limits.rpd), String(input.limits.rpm), String(input.limits.tpm),
      String(input.reservedTokens), String(minuteTtl), String(dayTtl), String(Math.max(dayTtl, 86_400_000))];
    let result: unknown;
    try {
      result = await client.eval(reserveScript, { keys, arguments: arguments_ });
      if (Number(result) === -99) {
        const recovery = await input.recover();
        if (!recovery || ![recovery.minuteRequests, recovery.minuteTokens, recovery.dayRequests, recovery.cooldownUntil]
          .every((value) => Number.isSafeInteger(value) && value >= 0)
          || !Array.isArray(recovery.attemptIds) || recovery.attemptIds.some((id) => !/^[0-9a-f-]{36}$/iu.test(id))) {
          throw new GeminiQuotaStoreUnavailableError();
        }
        const recoveredKeys = [...keys.slice(0, 4), ...recovery.attemptIds.map((id) => `${base}:attempt:${id}`)];
        const recoveredArgs = [String(input.nowMs), String(minuteTtl), String(dayTtl), String(recovery.minuteRequests),
          String(recovery.minuteTokens), String(recovery.dayRequests), String(recovery.cooldownUntil)];
        const recovered = await client.eval(restoreScript, { keys: recoveredKeys, arguments: recoveredArgs });
        if (Number(recovered) !== 1) throw new GeminiQuotaStoreUnavailableError();
        result = await client.eval(reserveScript, { keys, arguments: arguments_ });
      }
    } catch { throw new GeminiQuotaStoreUnavailableError(); }
    switch (Number(result)) {
      case 1: case 2: return { reserved: true };
      case -1: return { reserved: false, reason: 'COOLDOWN' };
      case -2: return { reserved: false, reason: 'RPD_EXCEEDED' };
      case -3: return { reserved: false, reason: 'RPM_EXCEEDED' };
      case -4: return { reserved: false, reason: 'TPM_EXCEEDED' };
      default: throw new GeminiQuotaStoreUnavailableError();
    }
  }

  async recordCooldown(projectId: string, model: GeminiModel, nowMs: number, delayMs: number, quotaBucketId?: string): Promise<void> {
    if (!projectId || !validBucketId(quotaBucketId) || !Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isFinite(delayMs) || delayMs < 0) throw new GeminiQuotaStoreUnavailableError();
    const boundedDelay = Math.min(MAX_COOLDOWN_MS, Math.floor(delayMs));
    if (boundedDelay === 0) return;
    const client = this.getClient();
    if (!client) throw new GeminiQuotaStoreUnavailableError();
    try {
      const result = await client.eval(cooldownScript, { keys: [`${keyBase(projectId, quotaBucketId ?? model)}:cooldown`], arguments: [String(nowMs), String(boundedDelay)] });
      if (!Number.isSafeInteger(Number(result)) || Number(result) < nowMs) throw new GeminiQuotaStoreUnavailableError();
    } catch { throw new GeminiQuotaStoreUnavailableError(); }
  }

  async claimRecoveryProbe(pool: string, requestId: string, nowMs: number, deadlineAt: number): Promise<'NORMAL' | 'PROBE' | 'HOLD'> {
    const client = this.getClient();
    if (!client || deadlineAt <= nowMs) throw new GeminiQuotaStoreUnavailableError();
    try {
      const result = Number(await client.eval(claimProbeScript, {
        keys: [`${KEY_PREFIX}:{${pool}}:cooldown`, `${KEY_PREFIX}:{${pool}}:recovery-probe`],
        arguments: [String(nowMs), requestId, String(deadlineAt - nowMs)],
      }));
      if (result === 0) return 'NORMAL';
      if (result === 1) return 'PROBE';
      if (result === -1) return 'HOLD';
    } catch { /* Uncertain shared admission fails closed. */ }
    throw new GeminiQuotaStoreUnavailableError();
  }

  async finishRecoveryProbe(pool: string, requestId: string, recovered: boolean): Promise<void> {
    const client = this.getClient();
    if (!client) throw new GeminiQuotaStoreUnavailableError();
    await client.eval(finishProbeScript, {
      keys: [`${KEY_PREFIX}:{${pool}}:cooldown`, `${KEY_PREFIX}:{${pool}}:recovery-probe`],
      arguments: [requestId, recovered ? '1' : '0'],
    });
  }

  /**
   * Records a scoped upstream 503/overload observation for a Gemini project.
   * Sets a bounded model-wide degraded hint (30s–90s) only when >=2 distinct projects
   * experience upstream overload inside the observation window. Never mutates BO ENABLED config.
   */
  async recordModelDegradedHint(model: GeminiModel, projectId: string, nowMs: number, delayMs = 45_000): Promise<boolean> {
    if (!projectId || !Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isFinite(delayMs) || delayMs <= 0) return false;
    const client = this.getClient();
    if (!client) return false;
    const boundedDelay = Math.min(90_000, Math.max(30_000, Math.floor(delayMs)));
    const modelTag = createHash('sha256').update(model).digest('hex').slice(0, 16);
    const base = `${KEY_PREFIX}:{model-hint:${modelTag}}`;
    try {
      const triggered = Number(await client.eval(recordModelOverloadScript, {
        keys: [`${base}:last:${projectId}`, `${base}:first-project`, `${base}:degraded-until`],
        arguments: [String(nowMs), String(boundedDelay), projectId, '90000'],
      }));
      return triggered === 1;
    } catch {
      return false;
    }
  }

  async getModelDegradedUntil(model: GeminiModel, nowMs: number): Promise<number> {
    if (!Number.isSafeInteger(nowMs) || nowMs < 0) return 0;
    const client = this.getClient();
    if (!client) return 0;
    const modelTag = createHash('sha256').update(model).digest('hex').slice(0, 16);
    const base = `${KEY_PREFIX}:{model-hint:${modelTag}}`;
    try {
      const untilAt = Number(await client.eval(readModelDegradedScript, {
        keys: [`${base}:degraded-until`],
        arguments: [String(nowMs)],
      }));
      return Number.isSafeInteger(untilAt) && untilAt > nowMs ? untilAt : 0;
    } catch {
      return 0;
    }
  }

  async clearModelDegradedHint(model: GeminiModel): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    const modelTag = createHash('sha256').update(model).digest('hex').slice(0, 16);
    const base = `${KEY_PREFIX}:{model-hint:${modelTag}}`;
    try {
      await client.eval(clearModelDegradedScript, {
        keys: [`${base}:degraded-until`, `${base}:first-project`],
        arguments: [],
      });
    } catch {
      /* Hint expires automatically by TTL. */
    }
  }
}
