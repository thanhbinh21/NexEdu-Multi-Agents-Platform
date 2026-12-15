import { describe, expect, it, vi } from 'vitest';
import { CompanionService, type CompanionRuntimeConfig } from '../../src/learning-companion/companion.service.js';

describe('Companion account-level consent', () => {
  const baseConfig = {
    enabled: false,
    mode: 'OFF',
    reason: 'OFF',
    maxSlots: 2,
    maxLiveJobs: 4,
    payloadRetentionMs: 86400000,
    metadataRetentionMs: 86400000,
    leaseMs: 10000,
    turnTimeoutMs: 60000,
    retrievalTimeoutMs: 8000,
  } as CompanionRuntimeConfig;

  const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'consent-test' };

  function makeService(store?: Map<string, {
    ownerId: string;
    termsVersion: string | null;
    profileVersion: string | null;
    consentScope: string;
    acceptedAt: Date | null;
    revokedAt: Date | null;
  }>, fallbackConversations: Array<{
    termsVersion: string;
    profileVersion: string;
    acceptedAt: Date;
  }> = []) {
    const consents = store ?? new Map();
    const accountConsent = {
        findUnique: vi.fn(async ({ where }: { where: { ownerId: string } }) => consents.get(where.ownerId) ?? null),
        upsert: vi.fn(async ({ where, create, update }: {
          where: { ownerId: string };
          create: { ownerId: string; termsVersion: string; profileVersion: string; consentScope: string; acceptedAt: Date; revokedAt: Date | null };
          update: { termsVersion: string; profileVersion: string; consentScope: string; acceptedAt: Date; revokedAt: Date | null };
        }) => {
          const next = consents.has(where.ownerId) ? { ownerId: where.ownerId, ...update } : create;
          consents.set(where.ownerId, next);
          return next;
        }),
        create: vi.fn(async ({ data }: { data: { ownerId: string; termsVersion: string | null; profileVersion: string | null;
          consentScope: string; acceptedAt: Date | null; revokedAt: Date | null } }) => {
          consents.set(data.ownerId, data);
          return data;
        }),
        update: vi.fn(async ({ where, data }: { where: { ownerId: string }; data: { revokedAt: Date } }) => {
          const current = consents.get(where.ownerId);
          const next = { ...current, ...data };
          consents.set(where.ownerId, next);
          return next;
        }),
    };
    const prisma: any = {
      aiAccountConsent: accountConsent,
      learningCompanionConversation: {
        findFirst: vi.fn(async () => fallbackConversations[0] ?? null),
      },
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => undefined),
    };
    prisma.$transaction = vi.fn(async (callback: (tx: unknown) => unknown) => callback(prisma));
    const runtime = vi.fn().mockResolvedValue({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1' });
    const service = new CompanionService(
      prisma,
      baseConfig,
      {} as never,
      {} as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      runtime,
    );
    return { service, runtime, consents, accountConsent };
  }

  it('persists acceptance once per account and requires re-acceptance only on version change or revocation', async () => {
    const { service, runtime } = makeService();

    const initial = await service.capabilities(actor);
    expect(initial.accountConsent).toEqual({
      accepted: false,
      termsVersion: null,
      profileVersion: null,
      acceptedAt: null,
      revokedAt: null,
    });

    const accepted = await service.acceptAccountConsent(actor, {
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      accepted: true,
    });
    expect(accepted.accepted).toBe(true);
    expect(accepted.termsVersion).toBe('terms-v1');
    expect(accepted.profileVersion).toBe('profile-v1');

    // Simulates reload / re-login / creating new conversation
    const afterReload = await service.capabilities(actor);
    expect(afterReload.accountConsent?.accepted).toBe(true);

    // Version bump requires re-consent
    runtime.mockResolvedValue({ enabled: true, profileVersion: 'profile-v2', termsVersion: 'terms-v1' });
    const afterBump = await service.capabilities(actor);
    expect(afterBump.accountConsent?.accepted).toBe(false);

    // Rejects stale version
    await expect(service.acceptAccountConsent(actor, {
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      accepted: true,
    })).rejects.toMatchObject({ code: 'CONSENT_STALE' });

    // Re-accept new version then revoke
    await service.acceptAccountConsent(actor, {
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v2',
      accepted: true,
    });
    const revoked = await service.revokeAccountConsent(actor);
    expect(revoked.accepted).toBe(false);
    expect(revoked.revokedAt).toBeTruthy();

    const afterRevoke = await service.capabilities(actor);
    expect(afterRevoke.accountConsent?.accepted).toBe(false);
    expect(afterRevoke.accountConsent?.revokedAt).toBeTruthy();
  });

  it('recognizes existing active conversation consent with matching policy versions', async () => {
    const { service } = makeService(undefined, [{
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      acceptedAt: new Date('2026-12-10T00:00:00.000Z'),
    }]);
    const caps = await service.capabilities(actor);
    expect(caps.accountConsent?.accepted).toBe(true);
  });

  it('persists revocation for an account whose consent only came from a legacy conversation', async () => {
    const { service, consents } = makeService(undefined, [{
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      acceptedAt: new Date('2026-12-10T00:00:00.000Z'),
    }]);

    const revoked = await service.revokeAccountConsent(actor);

    expect(revoked.accepted).toBe(false);
    expect(consents.get(actor.userId)?.revokedAt).toBeInstanceOf(Date);
    expect((await service.capabilities(actor)).accountConsent).toMatchObject({ accepted: false });
  });
});
