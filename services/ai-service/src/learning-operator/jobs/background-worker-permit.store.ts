import { createHash } from 'node:crypto';
import { getCacheClient } from '@lms/cache';

const KEY = 'nexedu:ai:background-worker-permits:v1:{global}';
const reserveScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
for index = 1, 2 do redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', now) end
local global = redis.call('ZSCORE', KEYS[1], ARGV[1])
local owner = redis.call('ZSCORE', KEYS[2], ARGV[1])
if global or owner then
  if global and owner then return 1 end
  return -1
end
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) or redis.call('ZCARD', KEYS[2]) >= 1 then return 0 end
local expires = now + tonumber(ARGV[3])
redis.call('ZADD', KEYS[1], expires, ARGV[1])
redis.call('ZADD', KEYS[2], expires, ARGV[1])
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[3]) * 2)
redis.call('PEXPIRE', KEYS[2], tonumber(ARGV[3]) * 2)
return 1
`;
const reserveResearchScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
for index = 1, 3 do redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', now) end
local global = redis.call('ZSCORE', KEYS[1], ARGV[1])
local owner = redis.call('ZSCORE', KEYS[2], ARGV[1])
local category = redis.call('ZSCORE', KEYS[3], ARGV[1])
if global or owner or category then
  if global and owner and category then return 1 end
  return -1
end
local maxSlots = tonumber(ARGV[2])
local researchCap = math.min(1, maxSlots - 1)
if researchCap < 1 then return 0 end
if redis.call('ZCARD', KEYS[1]) >= maxSlots or redis.call('ZCARD', KEYS[2]) >= 1 or redis.call('ZCARD', KEYS[3]) >= researchCap then return 0 end
local expires = now + tonumber(ARGV[3])
for index = 1, 3 do
  redis.call('ZADD', KEYS[index], expires, ARGV[1])
  redis.call('PEXPIRE', KEYS[index], tonumber(ARGV[3]) * 2)
end
return 1
`;
const renewScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
for index = 1, 2 do redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', now) end
if not redis.call('ZSCORE', KEYS[1], ARGV[1]) or not redis.call('ZSCORE', KEYS[2], ARGV[1]) then return 0 end
local expires = now + tonumber(ARGV[2])
for index = 1, 2 do
  redis.call('ZADD', KEYS[index], expires, ARGV[1])
  redis.call('PEXPIRE', KEYS[index], tonumber(ARGV[2]) * 2)
end
return 1
`;
const renewResearchScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
for index = 1, 3 do redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', now) end
if not redis.call('ZSCORE', KEYS[1], ARGV[1]) or not redis.call('ZSCORE', KEYS[2], ARGV[1]) or not redis.call('ZSCORE', KEYS[3], ARGV[1]) then return 0 end
local expires = now + tonumber(ARGV[2])
for index = 1, 3 do
  redis.call('ZADD', KEYS[index], expires, ARGV[1])
  redis.call('PEXPIRE', KEYS[index], tonumber(ARGV[2]) * 2)
end
return 1
`;
const releaseScript = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREM', KEYS[2], ARGV[1])
return 1
`;
const releaseResearchScript = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREM', KEYS[2], ARGV[1])
redis.call('ZREM', KEYS[3], ARGV[1])
return 1
`;

type PermitClient = { eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown> };
export type BackgroundWorkerPermit = { ownerId: string; targetId: string; leaseToken: number; writerGeneration: number };
export type BackgroundWorkerPermitCategory = 'DEFAULT' | 'RESEARCH';

export class BackgroundWorkerPermitUnavailableError extends Error {
  readonly code = 'BACKGROUND_PERMIT_UNAVAILABLE';
}

function permitKeys(permit: BackgroundWorkerPermit, category: BackgroundWorkerPermitCategory = 'DEFAULT'): string[] {
  const owner = createHash('sha256').update(permit.ownerId).digest('hex');
  if (category === 'RESEARCH') {
    return [KEY, `${KEY}:owner:research:${owner}`, `${KEY}:research`];
  }
  return [KEY, `${KEY}:owner:${owner}`];
}

function permitMember(permit: BackgroundWorkerPermit): string {
  return createHash('sha256').update(`${permit.ownerId}\0${permit.targetId}\0${permit.leaseToken}\0${permit.writerGeneration}`).digest('hex');
}

function valid(permit: BackgroundWorkerPermit, ttlMs?: number, maxSlots?: number): boolean {
  return typeof permit.ownerId === 'string' && permit.ownerId.length > 0 && permit.ownerId.length <= 255
    && permit.ownerId.trim() === permit.ownerId && !/[\u0000-\u001f\u007f-\u009f]/u.test(permit.ownerId)
    && /^[0-9a-f-]{36}$/iu.test(permit.targetId)
    && Number.isSafeInteger(permit.leaseToken) && permit.leaseToken > 0
    && Number.isSafeInteger(permit.writerGeneration) && permit.writerGeneration > 0
    && (ttlMs === undefined || Number.isSafeInteger(ttlMs) && ttlMs > 0 && ttlMs <= 120_000)
    && (maxSlots === undefined || Number.isSafeInteger(maxSlots) && maxSlots > 0 && maxSlots <= 2);
}

export class RedisBackgroundWorkerPermitStore {
  constructor(private readonly getClient: () => PermitClient | null = () => getCacheClient() as PermitClient | null) {}

  async reserve(
    permit: BackgroundWorkerPermit,
    maxSlots: number,
    ttlMs: number,
    category: BackgroundWorkerPermitCategory = 'DEFAULT',
  ): Promise<boolean> {
    const script = category === 'RESEARCH' ? reserveResearchScript : reserveScript;
    return this.run(script, permit, [String(maxSlots), String(ttlMs)], category, ttlMs, maxSlots);
  }

  async renew(
    permit: BackgroundWorkerPermit,
    ttlMs: number,
    category: BackgroundWorkerPermitCategory = 'DEFAULT',
  ): Promise<boolean> {
    const script = category === 'RESEARCH' ? renewResearchScript : renewScript;
    return this.run(script, permit, [String(ttlMs)], category, ttlMs);
  }

  async release(
    permit: BackgroundWorkerPermit,
    category: BackgroundWorkerPermitCategory = 'DEFAULT',
  ): Promise<void> {
    const script = category === 'RESEARCH' ? releaseResearchScript : releaseScript;
    const result = await this.run(script, permit, [], category);
    if (!result) throw new BackgroundWorkerPermitUnavailableError();
  }

  private async run(
    script: string,
    permit: BackgroundWorkerPermit,
    args: string[],
    category: BackgroundWorkerPermitCategory,
    ttlMs?: number,
    maxSlots?: number,
  ): Promise<boolean> {
    if (!valid(permit, ttlMs, maxSlots)) throw new BackgroundWorkerPermitUnavailableError();
    const client = this.getClient();
    if (!client) throw new BackgroundWorkerPermitUnavailableError();
    try {
      const result = Number(await client.eval(script, {
        keys: permitKeys(permit, category),
        arguments: [permitMember(permit), ...args],
      }));
      if (result === 1) return true;
      if (result === 0) return false;
      throw new BackgroundWorkerPermitUnavailableError();
    } catch { throw new BackgroundWorkerPermitUnavailableError(); }
  }
}
