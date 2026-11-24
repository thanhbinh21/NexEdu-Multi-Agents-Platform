import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cachePing, closeCache, getCacheClient, initCache } from '@lms/cache';
import { RedisBackgroundWorkerPermitStore, type BackgroundWorkerPermit } from '../../../src/learning-operator/jobs/background-worker-permit.store.js';

const enabled = process.env.RUN_REDIS_TESTS === 'true' && Boolean(process.env.CACHE_REDIS_URL?.trim());
const GLOBAL_KEY = 'nexedu:ai:background-worker-permits:v1:{global}';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe.skipIf(!enabled)('AI background worker permits against Development Redis', () => {
  const store = new RedisBackgroundWorkerPermitStore();
  const created: Array<{ permit: BackgroundWorkerPermit; category?: 'DEFAULT' | 'RESEARCH' }> = [];

  beforeAll(async () => {
    await initCache(process.env.CACHE_REDIS_URL!);
    if (!await cachePing()) throw new Error('REDIS_DEVELOPMENT_PING_FAILED');
    const client = getCacheClient();
    if (!client) throw new Error('REDIS_DEVELOPMENT_CLIENT_UNAVAILABLE');
    if (await client.zCard(GLOBAL_KEY) !== 0) throw new Error('BACKGROUND_PERMITS_ALREADY_ACTIVE');
  });

  afterEach(async () => {
    for (const item of created) await store.release(item.permit, item.category).catch(() => undefined);
    created.length = 0;
  });

  afterAll(async () => {
    await closeCache();
  });

  it('atomically enforces global and owner caps with hashed namespaced keys and TTL', async () => {
    const ttlMs = 5_000;
    const first: BackgroundWorkerPermit = { ownerId: randomUUID(), targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 };
    expect(await store.reserve(first, 2, ttlMs)).toBe(true);
    created.push({ permit: first });
    expect(await store.reserve(first, 2, ttlMs)).toBe(true);
    expect(await store.reserve({ ...first, targetId: randomUUID(), leaseToken: 2 }, 2, ttlMs)).toBe(false);

    const contenders = Array.from({ length: 3 }, () => ({ ownerId: randomUUID(), targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 }));
    const results = await Promise.all(contenders.map(permit => store.reserve(permit, 2, ttlMs)));
    expect(results.filter(Boolean)).toHaveLength(1);
    created.push(...contenders.filter((_, index) => results[index]).map(permit => ({ permit })));
    expect(await store.reserve({ ownerId: randomUUID(), targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 }, 2, ttlMs)).toBe(false);

    const client = getCacheClient();
    if (!client) throw new Error('REDIS_DEVELOPMENT_CLIENT_UNAVAILABLE');
    const ownerKey = `${GLOBAL_KEY}:owner:${hash(first.ownerId)}`;
    const member = hash(`${first.ownerId}\0${first.targetId}\0${first.leaseToken}\0${first.writerGeneration}`);
    expect(ownerKey).not.toContain(first.ownerId);
    expect(await client.zScore(ownerKey, member)).not.toBeNull();
    const remainingTtl = await client.pTTL(ownerKey);
    expect(remainingTtl).toBeGreaterThan(0);
    expect(remainingTtl).toBeLessThanOrEqual(ttlMs * 2);
  });

  it('expires permits and prevents stale-token release from clearing a renewed lease', async () => {
    const oldPermit: BackgroundWorkerPermit = { ownerId: randomUUID(), targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 };
    expect(await store.reserve(oldPermit, 2, 1_200)).toBe(true);
    created.push({ permit: oldPermit });
    await wait(1_500);

    const currentPermit = { ...oldPermit, leaseToken: 2 };
    expect(await store.reserve(currentPermit, 2, 5_000)).toBe(true);
    created.push({ permit: currentPermit });
    expect(await store.renew(oldPermit, 5_000)).toBe(false);
    await store.release(oldPermit);
    expect(await store.renew(currentPermit, 5_000)).toBe(true);
  }, 15_000);

  it('accepts stable development owner IDs and still enforces the owner cap', async () => {
    const first: BackgroundWorkerPermit = { ownerId: 'nexedu-canonical-student-free', targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 };
    expect(await store.reserve(first, 2, 5_000)).toBe(true);
    created.push({ permit: first });
    expect(await store.reserve({ ...first, targetId: randomUUID(), leaseToken: 2 }, 2, 5_000)).toBe(false);
  });

  it('enforces RESEARCH subclass cap min(1, maxSlots - 1), allows concurrent Agent 1 + Research same owner, and isolates renew/release', async () => {
    const ownerId = randomUUID();
    const research1: BackgroundWorkerPermit = { ownerId, targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 };
    // maxSlots = 1 => researchCap = 0 (reserves headroom for Agent 1)
    expect(await store.reserve(research1, 1, 5_000, 'RESEARCH')).toBe(false);

    // Same owner holds DEFAULT (Agent 1) AND RESEARCH simultaneously when maxSlots = 2
    const companion: BackgroundWorkerPermit = { ownerId, targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 };
    expect(await store.reserve(companion, 2, 5_000, 'DEFAULT')).toBe(true);
    created.push({ permit: companion, category: 'DEFAULT' });
    expect(await store.reserve(research1, 2, 5_000, 'RESEARCH')).toBe(true);
    created.push({ permit: research1, category: 'RESEARCH' });

    // Second Research task from another owner is denied because global research cap is 1
    const research2: BackgroundWorkerPermit = { ownerId: randomUUID(), targetId: randomUUID(), leaseToken: 1, writerGeneration: 1 };
    expect(await store.reserve(research2, 2, 5_000, 'RESEARCH')).toBe(false);

    const client = getCacheClient();
    if (!client) throw new Error('REDIS_DEVELOPMENT_CLIENT_UNAVAILABLE');
    const researchOwnerKey = `${GLOBAL_KEY}:owner:research:${hash(ownerId)}`;
    const member = hash(`${research1.ownerId}\0${research1.targetId}\0${research1.leaseToken}\0${research1.writerGeneration}`);
    expect(await client.zScore(researchOwnerKey, member)).not.toBeNull();
    expect(await store.renew(research1, 5_000, 'RESEARCH')).toBe(true);
    await store.release({ ...research1, leaseToken: 99 }, 'RESEARCH');
    expect(await store.renew(research1, 5_000, 'RESEARCH')).toBe(true);
  });
});
