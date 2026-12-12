import { createHash } from 'node:crypto';
import { getCacheClient } from '@lms/cache';
import {
  researchCapacityPolicyV1Schema,
  type ResearchCapacityPolicyV1,
} from '@lms/types';

const KEY = 'nexedu:ai:background-worker-permits:v1:{global}';
const POLICY_KEY_PREFIX = 'nexedu:ai:background-worker-permits:v2';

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

// Versioned policy-aware scripts (§10.1 / WP3):
// KEYS: [1]=totalKey, [2]=laneKey, [3]=ownerLaneKey
// ARGV: [1]=member, [2]=totalCap, [3]=laneCap, [4]=ownerLaneCap, [5]=ttlMs
// Returns: { status (1=ok, 0=full, -1=corrupt), expiresMs }
const reservePolicyScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
for index = 1, 3 do redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', now) end
local s1 = redis.call('ZSCORE', KEYS[1], ARGV[1])
local s2 = redis.call('ZSCORE', KEYS[2], ARGV[1])
local s3 = redis.call('ZSCORE', KEYS[3], ARGV[1])
if s1 or s2 or s3 then
  if s1 and s2 and s3 then return {1, tonumber(s1)} end
  return {-1, 0}
end
local totalCap = tonumber(ARGV[2])
local laneCap = tonumber(ARGV[3])
local ownerCap = tonumber(ARGV[4])
local ttlMs = tonumber(ARGV[5])
if redis.call('ZCARD', KEYS[1]) >= totalCap
   or redis.call('ZCARD', KEYS[2]) >= laneCap
   or redis.call('ZCARD', KEYS[3]) >= ownerCap then
  return {0, 0}
end
local expires = now + ttlMs
for index = 1, 3 do
  redis.call('ZADD', KEYS[index], expires, ARGV[1])
  redis.call('PEXPIRE', KEYS[index], ttlMs * 2)
end
return {1, expires}
`;

// KEYS: [1]=totalKey, [2]=laneKey, [3]=ownerLaneKey
// ARGV: [1]=member, [2]=ttlMs
const renewPolicyScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
for index = 1, 3 do redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', now) end
if not redis.call('ZSCORE', KEYS[1], ARGV[1])
   or not redis.call('ZSCORE', KEYS[2], ARGV[1])
   or not redis.call('ZSCORE', KEYS[3], ARGV[1]) then
  return {0, 0}
end
local ttlMs = tonumber(ARGV[2])
local expires = now + ttlMs
for index = 1, 3 do
  redis.call('ZADD', KEYS[index], expires, ARGV[1])
  redis.call('PEXPIRE', KEYS[index], ttlMs * 2)
end
return {1, expires}
`;

const releasePolicyScript = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREM', KEYS[2], ARGV[1])
redis.call('ZREM', KEYS[3], ARGV[1])
return 1
`;

type PermitClient = { eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown> };
export type BackgroundWorkerPermit = {
  ownerId: string;
  conversationId?: string;
  targetId: string;
  leaseToken: number;
  writerGeneration: number;
  capacityRevision?: number;
};
export type BackgroundWorkerPermitCategory = 'DEFAULT' | 'RESEARCH';
export type BackgroundWorkerPermitLane = 'INTERACTIVE' | 'RESEARCH';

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

export function policyPermitKeys(
  permit: BackgroundWorkerPermit,
  policy: ResearchCapacityPolicyV1,
  lane: BackgroundWorkerPermitLane,
): string[] {
  const ns = `${POLICY_KEY_PREFIX}:{gen:${permit.writerGeneration}:cap:${policy.revision}}`;
  const owner = createHash('sha256').update(permit.ownerId)
    .update(lane === 'INTERACTIVE' && permit.conversationId ? `\0${permit.conversationId}` : '').digest('hex');
  const laneTag = lane === 'RESEARCH' ? 'research' : 'interactive';
  return [
    `${ns}:total`,
    `${ns}:lane:${laneTag}`,
    `${ns}:lane:${laneTag}:owner:${owner}`,
  ];
}

export function permitMember(permit: BackgroundWorkerPermit, capacityRevision?: number, lane?: BackgroundWorkerPermitLane): string {
  const base = `${permit.ownerId}\0${permit.targetId}\0${permit.leaseToken}\0${permit.writerGeneration}`;
  const scope = lane === 'INTERACTIVE' && permit.conversationId ? `\0${permit.conversationId}` : '';
  const full = `${base}${scope}${capacityRevision !== undefined ? `\0${capacityRevision}` : ''}`;
  return createHash('sha256').update(full).digest('hex');
}

function valid(permit: BackgroundWorkerPermit, ttlMs?: number, maxSlots?: number): boolean {
  return typeof permit.ownerId === 'string' && permit.ownerId.length > 0 && permit.ownerId.length <= 255
    && permit.ownerId.trim() === permit.ownerId && !/[\u0000-\u001f\u007f-\u009f]/u.test(permit.ownerId)
    && /^[0-9a-f-]{36}$/iu.test(permit.targetId)
    && (permit.conversationId === undefined || /^[0-9a-f-]{36}$/iu.test(permit.conversationId))
    && Number.isSafeInteger(permit.leaseToken) && permit.leaseToken > 0
    && Number.isSafeInteger(permit.writerGeneration) && permit.writerGeneration > 0
    && (ttlMs === undefined || Number.isSafeInteger(ttlMs) && ttlMs > 0 && ttlMs <= 120_000)
    && (maxSlots === undefined || Number.isSafeInteger(maxSlots) && maxSlots > 0 && maxSlots <= 32);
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

  /**
   * Versioned policy-aware reservation (§10.1 / WP3):
   * Separate lane pools (INTERACTIVE vs RESEARCH), total cap = researchSlots + interactiveReservedSlots,
   * returns Redis server TIME permitValidUntil for trusted CPM ResearchFence binding.
   */
  async reserveWithPolicy(
    permit: BackgroundWorkerPermit,
    policyInput: ResearchCapacityPolicyV1,
    lane: BackgroundWorkerPermitLane,
    ttlMsOverride?: number,
  ): Promise<{ acquired: boolean; permitValidUntil?: Date }> {
    const parsedPolicy = researchCapacityPolicyV1Schema.safeParse(policyInput);
    if (!parsedPolicy.success) throw new BackgroundWorkerPermitUnavailableError();
    const policy = parsedPolicy.data;
    const ttlMs = ttlMsOverride ?? policy.leaseMs;
    const totalCap = policy.researchSlots + policy.interactiveReservedSlots;
    const laneCap = lane === 'RESEARCH' ? policy.researchSlots : policy.interactiveReservedSlots;
    const ownerCap = lane === 'RESEARCH' ? policy.researchExecutionsPerActor : 1;

    if (!valid(permit, ttlMs, totalCap)) throw new BackgroundWorkerPermitUnavailableError();
    const client = this.getClient();
    if (!client) throw new BackgroundWorkerPermitUnavailableError();

    try {
      const raw = await client.eval(reservePolicyScript, {
        keys: policyPermitKeys(permit, policy, lane),
        arguments: [
          permitMember(permit, policy.revision, lane),
          String(totalCap),
          String(laneCap),
          String(ownerCap),
          String(ttlMs),
        ],
      });
      if (!Array.isArray(raw) || raw.length < 2) throw new BackgroundWorkerPermitUnavailableError();
      const status = Number(raw[0]);
      const expiresMs = Number(raw[1]);
      if (status === 1 && Number.isFinite(expiresMs) && expiresMs > 0) {
        return { acquired: true, permitValidUntil: new Date(expiresMs) };
      }
      if (status === 0) return { acquired: false };
      throw new BackgroundWorkerPermitUnavailableError();
    } catch {
      throw new BackgroundWorkerPermitUnavailableError();
    }
  }

  async renewWithPolicy(
    permit: BackgroundWorkerPermit,
    policyInput: ResearchCapacityPolicyV1,
    lane: BackgroundWorkerPermitLane,
    ttlMsOverride?: number,
  ): Promise<{ renewed: boolean; permitValidUntil?: Date }> {
    const parsedPolicy = researchCapacityPolicyV1Schema.safeParse(policyInput);
    if (!parsedPolicy.success) throw new BackgroundWorkerPermitUnavailableError();
    const policy = parsedPolicy.data;
    const ttlMs = ttlMsOverride ?? policy.leaseMs;
    if (!valid(permit, ttlMs)) throw new BackgroundWorkerPermitUnavailableError();
    const client = this.getClient();
    if (!client) throw new BackgroundWorkerPermitUnavailableError();

    try {
      const raw = await client.eval(renewPolicyScript, {
        keys: policyPermitKeys(permit, policy, lane),
        arguments: [permitMember(permit, policy.revision, lane), String(ttlMs)],
      });
      if (!Array.isArray(raw) || raw.length < 2) throw new BackgroundWorkerPermitUnavailableError();
      const status = Number(raw[0]);
      const expiresMs = Number(raw[1]);
      if (status === 1 && Number.isFinite(expiresMs) && expiresMs > 0) {
        return { renewed: true, permitValidUntil: new Date(expiresMs) };
      }
      if (status === 0) return { renewed: false };
      throw new BackgroundWorkerPermitUnavailableError();
    } catch {
      throw new BackgroundWorkerPermitUnavailableError();
    }
  }

  async releaseWithPolicy(
    permit: BackgroundWorkerPermit,
    policyInput: ResearchCapacityPolicyV1,
    lane: BackgroundWorkerPermitLane,
  ): Promise<void> {
    const parsedPolicy = researchCapacityPolicyV1Schema.safeParse(policyInput);
    if (!parsedPolicy.success) throw new BackgroundWorkerPermitUnavailableError();
    const policy = parsedPolicy.data;
    if (!valid(permit)) throw new BackgroundWorkerPermitUnavailableError();
    const client = this.getClient();
    if (!client) throw new BackgroundWorkerPermitUnavailableError();

    try {
      const result = Number(await client.eval(releasePolicyScript, {
        keys: policyPermitKeys(permit, policy, lane),
        arguments: [permitMember(permit, policy.revision, lane)],
      }));
      if (result !== 1) throw new BackgroundWorkerPermitUnavailableError();
    } catch {
      throw new BackgroundWorkerPermitUnavailableError();
    }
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
