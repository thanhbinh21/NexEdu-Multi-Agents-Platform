import { createHash } from 'node:crypto';
import type { GeminiModelQuota, GeminiRouteModel } from '../policies/operator-policy.js';

export type GeminiQuotaDenialReason = 'COOLDOWN' | 'RPM_EXCEEDED' | 'TPM_EXCEEDED' | 'RPD_EXCEEDED';

export type GeminiQuotaReservation = {
  projectId: string;
  model: GeminiRouteModel;
  limits: GeminiModelQuota;
  countedInputTokens: number;
  maxOutputTokens: number;
  nowMs: number;
};

export type GeminiQuotaReservationResult =
  | { reserved: true }
  | { reserved: false; reason: GeminiQuotaDenialReason };

export interface GeminiQuotaStore {
  reserve(reservation: GeminiQuotaReservation): Promise<GeminiQuotaReservationResult>;
  recordCooldown(projectId: string, model: GeminiRouteModel, nowMs: number, delayMs: number): Promise<void>;
}

export class GeminiQuotaStoreUnavailableError extends Error {
  readonly code = 'QUOTA_STORE_UNAVAILABLE';

  constructor() {
    super('Gemini quota store is unavailable');
    this.name = 'GeminiQuotaStoreUnavailableError';
  }
}

const MAX_COOLDOWN_MS = 5 * 60_000;
const KEY_PREFIX = 'nexedu:learning-operator:gemini-quota:v1';

const reserveScript = `
local now = tonumber(ARGV[1])
local rpd = tonumber(ARGV[2])
local rpm = tonumber(ARGV[3])
local tpm = tonumber(ARGV[4])
local reservedTokens = tonumber(ARGV[5])
local minuteTtl = tonumber(ARGV[6])
local dayTtl = tonumber(ARGV[7])
local cooldownUntil = tonumber(redis.call('GET', KEYS[4]) or '0')
if cooldownUntil > now then return -1 end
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
return 1
`;

const cooldownScript = `
local now = tonumber(ARGV[1])
local delay = tonumber(ARGV[2])
local requestedUntil = now + delay
local currentUntil = tonumber(redis.call('GET', KEYS[1]) or '0')
if currentUntil >= requestedUntil then return currentUntil end
redis.call('PSETEX', KEYS[1], delay, requestedUntil)
return requestedUntil
`;

type RedisQuotaClient = {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
};

function pacificDateParts(nowMs: number): { year: number; month: number; day: number; key: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const year = Number(values.year);
  const month = Number(values.month);
  const day = Number(values.day);
  if (![year, month, day].every(Number.isSafeInteger)) throw new GeminiQuotaStoreUnavailableError();
  return { year, month, day, key: `${values.year}-${values.month}-${values.day}` };
}

function pacificOffsetMs(atMs: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(atMs));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const localAsUtc = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day),
    Number(values.hour), Number(values.minute), Number(values.second));
  return localAsUtc - Math.floor(atMs / 1000) * 1000;
}

function nextPacificMidnightMs(nowMs: number, date: { year: number; month: number; day: number }): number {
  const nextLocalDateAsUtc = Date.UTC(date.year, date.month - 1, date.day + 1);
  // Sampling at 08:00 UTC lands at 00:00 or 01:00 Pacific, before any DST transition that day.
  const offset = pacificOffsetMs(nextLocalDateAsUtc + 8 * 60 * 60_000);
  return Math.max(nowMs + 1, nextLocalDateAsUtc - offset);
}

function keyBase(projectId: string, model: GeminiRouteModel): string {
  const identityHash = createHash('sha256').update(`${projectId}\0${model}`).digest('hex');
  return `${KEY_PREFIX}:{${identityHash}}`;
}

function positiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

export class RedisGeminiQuotaStore implements GeminiQuotaStore {
  constructor(private readonly getClient: () => RedisQuotaClient | null) {}

  async reserve(reservation: GeminiQuotaReservation): Promise<GeminiQuotaReservationResult> {
    const { projectId, model, limits, countedInputTokens, maxOutputTokens, nowMs } = reservation;
    if (!projectId || !positiveSafeInteger(limits.rpm) || !positiveSafeInteger(limits.tpm)
      || !positiveSafeInteger(limits.rpd) || !Number.isSafeInteger(countedInputTokens) || countedInputTokens < 0
      || !positiveSafeInteger(maxOutputTokens) || !Number.isSafeInteger(countedInputTokens + maxOutputTokens)
      || !Number.isSafeInteger(nowMs) || nowMs < 0) {
      throw new GeminiQuotaStoreUnavailableError();
    }
    const client = this.getClient();
    if (!client) throw new GeminiQuotaStoreUnavailableError();

    const minuteWindow = Math.floor(nowMs / 60_000);
    const date = pacificDateParts(nowMs);
    const nextMinute = (minuteWindow + 1) * 60_000;
    const minuteTtl = Math.max(1, nextMinute - nowMs + 1_000);
    const dayTtl = Math.max(1, nextPacificMidnightMs(nowMs, date) - nowMs + 1_000);
    const base = keyBase(projectId, model);
    let result: unknown;
    try {
      result = await client.eval(reserveScript, {
        keys: [
          `${base}:minute:${minuteWindow}:requests`,
          `${base}:minute:${minuteWindow}:tokens`,
          `${base}:pacific-day:${date.key}:requests`,
          `${base}:cooldown`,
        ],
        arguments: [String(nowMs), String(limits.rpd), String(limits.rpm), String(limits.tpm),
          String(countedInputTokens + maxOutputTokens), String(minuteTtl), String(dayTtl)],
      });
    } catch {
      throw new GeminiQuotaStoreUnavailableError();
    }

    switch (Number(result)) {
      case 1: return { reserved: true };
      case -1: return { reserved: false, reason: 'COOLDOWN' };
      case -2: return { reserved: false, reason: 'RPD_EXCEEDED' };
      case -3: return { reserved: false, reason: 'RPM_EXCEEDED' };
      case -4: return { reserved: false, reason: 'TPM_EXCEEDED' };
      default: throw new GeminiQuotaStoreUnavailableError();
    }
  }

  async recordCooldown(projectId: string, model: GeminiRouteModel, nowMs: number, delayMs: number): Promise<void> {
    if (!projectId || !Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isFinite(delayMs) || delayMs < 0) {
      throw new GeminiQuotaStoreUnavailableError();
    }
    const boundedDelay = Math.min(MAX_COOLDOWN_MS, Math.floor(delayMs));
    if (boundedDelay === 0) return;
    const client = this.getClient();
    if (!client) throw new GeminiQuotaStoreUnavailableError();
    try {
      const result = await client.eval(cooldownScript, {
        keys: [`${keyBase(projectId, model)}:cooldown`],
        arguments: [String(nowMs), String(boundedDelay)],
      });
      if (!Number.isSafeInteger(Number(result)) || Number(result) < nowMs) {
        throw new GeminiQuotaStoreUnavailableError();
      }
    } catch {
      throw new GeminiQuotaStoreUnavailableError();
    }
  }
}
