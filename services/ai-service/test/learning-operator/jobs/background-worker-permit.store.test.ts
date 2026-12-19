import { describe, expect, it, vi } from 'vitest';
import { BackgroundWorkerReadiness } from '../../../src/learning-operator/jobs/background-worker-readiness.js';
import { permitMember, policyPermitKeys, RedisBackgroundWorkerPermitStore } from '../../../src/learning-operator/jobs/background-worker-permit.store.js';

const identity = { ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', targetId: '11111111-1111-4111-8111-111111111111', leaseToken: 8, writerGeneration: 3 };

describe('AI background worker permits', () => {
  it('atomically reserves a global and owner-scoped permit without exposing owner IDs in Redis keys', async () => {
    const evalScript = vi.fn(async () => 1);
    const store = new RedisBackgroundWorkerPermitStore(() => ({ eval: evalScript }));
    await expect(store.reserve(identity, 2, 30_000)).resolves.toBe(true);
    const [, { keys, arguments: args }] = evalScript.mock.calls[0]!;
    expect(keys).toHaveLength(2);
    expect(keys.every(key => key.startsWith('nexedu:ai:background-worker-permits:v1:{global}'))).toBe(true);
    expect(keys.join(':')).not.toContain(identity.ownerId);
    expect(args).toHaveLength(3);
    expect(args[1]).toBe('2');
    expect(args[2]).toBe('30000');
  });

  it('fails closed on full capacity and unavailable Redis', async () => {
    const denied = new RedisBackgroundWorkerPermitStore(() => ({ eval: vi.fn(async () => 0) }));
    await expect(denied.reserve(identity, 2, 30_000)).resolves.toBe(false);
    const missing = new RedisBackgroundWorkerPermitStore(() => null);
    await expect(missing.reserve(identity, 2, 30_000)).rejects.toMatchObject({ code: 'BACKGROUND_PERMIT_UNAVAILABLE' });
    const broken = new RedisBackgroundWorkerPermitStore(() => ({ eval: vi.fn(async () => { throw new Error('private Redis response'); }) }));
    await expect(broken.reserve(identity, 2, 30_000)).rejects.toMatchObject({ code: 'BACKGROUND_PERMIT_UNAVAILABLE' });
  });

  it('renews and releases only the same lease token and writer generation', async () => {
    const evalScript = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    const store = new RedisBackgroundWorkerPermitStore(() => ({ eval: evalScript }));
    await expect(store.renew(identity, 30_000)).resolves.toBe(true);
    await expect(store.renew({ ...identity, leaseToken: 7 }, 30_000)).resolves.toBe(false);
    await expect(store.release(identity)).resolves.toBeUndefined();
    expect(evalScript).toHaveBeenCalledTimes(3);
    expect(evalScript.mock.calls[0]?.[1].arguments[0]).not.toBe(evalScript.mock.calls[1]?.[1].arguments[0]);
    expect(evalScript.mock.calls[2]?.[1].arguments[0]).toBe(evalScript.mock.calls[0]?.[1].arguments[0]);
  });

  it('supports versioned policy-aware lane isolation (R2 + I2 = 4) and returns Redis TIME permitValidUntil', async () => {
    const expiresMs = Date.now() + 30_000;
    const evalScript = vi.fn()
      .mockResolvedValueOnce([1, expiresMs])
      .mockResolvedValueOnce([0, 0])
      .mockResolvedValueOnce([1, expiresMs + 10_000])
      .mockResolvedValueOnce(1);
    const store = new RedisBackgroundWorkerPermitStore(() => ({ eval: evalScript }));
    const policy = {
      revision: 2,
      researchSlots: 2,
      interactiveReservedSlots: 2,
      maxOutstandingResearch: 20,
      maxOutstandingResearchPerActor: 8,
      researchExecutionsPerActor: 1,
      leaseMs: 30_000,
    };

    const res = await store.reserveWithPolicy(identity, policy, 'RESEARCH');
    expect(res.acquired).toBe(true);
    expect(res.permitValidUntil?.getTime()).toBe(expiresMs);
    const [, { keys, arguments: args }] = evalScript.mock.calls[0]!;
    expect(keys[0]).toContain('{gen:3:cap:2}:total');
    expect(keys[1]).toContain(':lane:research');
    expect(args[1]).toBe('4'); // totalCap
    expect(args[2]).toBe('2'); // laneCap (researchSlots)
    expect(args[3]).toBe('1'); // ownerCap (researchExecutionsPerActor)

    const denied = await store.reserveWithPolicy(identity, policy, 'INTERACTIVE');
    expect(denied.acquired).toBe(false);

    const renewed = await store.renewWithPolicy(identity, policy, 'RESEARCH');
    expect(renewed.renewed).toBe(true);
    expect(renewed.permitValidUntil?.getTime()).toBe(expiresMs + 10_000);

    await expect(store.releaseWithPolicy(identity, policy, 'RESEARCH')).resolves.toBeUndefined();
  });

  it('enforces 20 background permits across users, five per user, while retaining two interactive permits', async () => {
    const memberships = new Map<string, Map<string, number>>();
    const evaluate = vi.fn(async (_script: string, { keys, arguments: args }: { keys: string[]; arguments: string[] }) => {
      const now = 1_000;
      for (const key of keys) {
        const members = memberships.get(key);
        if (!members) continue;
        for (const [member, expiresAt] of members) if (expiresAt <= now) members.delete(member);
      }
      const member = args[0]!;
      const existing = keys.map(key => memberships.get(key)?.has(member) ?? false);
      if (existing.some(Boolean)) return existing.every(Boolean) ? [1, now + Number(args[4])] : [-1, 0];
      const [totalCap, laneCap, ownerCap, ttl] = args.slice(1).map(Number);
      if (keys.some((key, index) => (memberships.get(key)?.size ?? 0) >= [totalCap!, laneCap!, ownerCap!][index]!)) return [0, 0];
      const expiresAt = now + ttl!;
      for (const key of keys) {
        const members = memberships.get(key) ?? new Map<string, number>();
        members.set(member, expiresAt);
        memberships.set(key, members);
      }
      return [1, expiresAt];
    });
    const store = new RedisBackgroundWorkerPermitStore(() => ({ eval: evaluate }));
    const policy = { revision: 3, researchSlots: 20, interactiveReservedSlots: 2, maxOutstandingResearch: 100,
      maxOutstandingResearchPerActor: 8, researchExecutionsPerActor: 5, leaseMs: 30_000 };
    const background = Array.from({ length: 20 }, (_, index) => store.reserveWithPolicy({
      ...identity,
      ownerId: `actor-${Math.floor(index / 5)}`,
      targetId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    }, policy, 'RESEARCH'));
    const backgroundResults = await Promise.all(background);
    expect(backgroundResults.every(result => result.acquired)).toBe(true);
    await expect(store.reserveWithPolicy({ ...identity, targetId: '00000000-0000-4000-8000-000000000021' }, policy, 'RESEARCH'))
      .resolves.toMatchObject({ acquired: false });
    await expect(store.reserveWithPolicy({ ...identity, ownerId: 'actor-0', targetId: '00000000-0000-4000-8000-000000000022' }, policy, 'RESEARCH'))
      .resolves.toMatchObject({ acquired: false });

    const interactive = await Promise.all([1, 2, 3].map(index => store.reserveWithPolicy({
      ...identity,
      ownerId: `chat-actor-${index}`,
      targetId: `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      conversationId: `20000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    }, policy, 'INTERACTIVE')));
    expect(interactive.map(result => result.acquired)).toEqual([true, true, false]);
  });

  it('scopes only eligible interactive owner keys to a conversation and keeps research/native owner keys actor-wide', () => {
    const policy = { revision: 2, researchSlots: 2, interactiveReservedSlots: 2,
      maxOutstandingResearch: 20, maxOutstandingResearchPerActor: 8, researchExecutionsPerActor: 1, leaseMs: 30_000 };
    const scoped = { ...identity, conversationId: '44444444-4444-4444-8444-444444444444' };

    expect(policyPermitKeys(scoped, policy, 'INTERACTIVE')[2]).not.toBe(policyPermitKeys(identity, policy, 'INTERACTIVE')[2]);
    expect(policyPermitKeys(scoped, policy, 'INTERACTIVE')[2]).not.toContain(scoped.conversationId);
    expect(policyPermitKeys(scoped, policy, 'RESEARCH')[2]).toBe(policyPermitKeys(identity, policy, 'RESEARCH')[2]);
    expect(policyPermitKeys(identity, policy, 'INTERACTIVE')[2]).toBe(policyPermitKeys({ ...identity, targetId: '55555555-5555-4555-8555-555555555555' }, policy, 'INTERACTIVE')[2]);
    expect(permitMember(scoped, policy.revision, 'INTERACTIVE')).not.toBe(permitMember({ ...scoped, conversationId: '77777777-7777-4777-8777-777777777777' }, policy.revision, 'INTERACTIVE'));
    expect(permitMember(scoped, policy.revision, 'RESEARCH')).toBe(permitMember(identity, policy.revision, 'RESEARCH'));
  });

  it('rejects a malformed conversation scope before calling Redis', async () => {
    const evaluate = vi.fn();
    const store = new RedisBackgroundWorkerPermitStore(() => ({ eval: evaluate }));
    await expect(store.reserveWithPolicy({ ...identity, conversationId: 'owner-controlled' }, {
      revision: 2, researchSlots: 2, interactiveReservedSlots: 2, maxOutstandingResearch: 20,
      maxOutstandingResearchPerActor: 8, researchExecutionsPerActor: 1, leaseMs: 30_000,
    }, 'INTERACTIVE')).rejects.toMatchObject({ code: 'BACKGROUND_PERMIT_UNAVAILABLE' });
    expect(evaluate).not.toHaveBeenCalled();
  });
});

describe('AI background worker readiness', () => {
  it('heartbeats and checks readiness in a generation-scoped Redis lease', async () => {
    const evaluate = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    const readiness = new BackgroundWorkerReadiness(() => ({ eval: evaluate }));

    await expect(readiness.heartbeat('worker-a', 7)).resolves.toBe(true);
    await expect(readiness.hasHealthyWorker(7)).resolves.toBe(true);
    await expect(readiness.remove('worker-a', 7)).resolves.toBe(true);
    expect(evaluate.mock.calls.map(([, options]) => options.keys[0])).toEqual([
      'nexedu:ai:background-worker-readiness:v1:{global}:generation:7',
      'nexedu:ai:background-worker-readiness:v1:{global}:generation:7',
      'nexedu:ai:background-worker-readiness:v1:{global}:generation:7',
    ]);
  });

  it('fails closed for absent, expired, invalid-generation, or unavailable Redis evidence', async () => {
    const unavailable = new BackgroundWorkerReadiness(() => null);
    await expect(unavailable.hasHealthyWorker(7)).resolves.toBe(false);
    await expect(unavailable.heartbeat('worker-a', 7)).resolves.toBe(false);
    const expired = new BackgroundWorkerReadiness(() => ({ eval: vi.fn(async () => 0) }));
    await expect(expired.hasHealthyWorker(7)).resolves.toBe(false);
    await expect(expired.hasHealthyWorker(8)).resolves.toBe(false);
    const invalid = new BackgroundWorkerReadiness(() => ({ eval: vi.fn(async () => 1) }));
    await expect(invalid.hasHealthyWorker(0)).resolves.toBe(false);
  });
});
