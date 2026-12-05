import { describe, expect, it, vi } from 'vitest';
import { CompanionService } from '../../src/learning-companion/companion.service.js';

const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'test' };
const id = '00000000-0000-4000-8000-000000000001';
function fixture() {
  const runtime = { createConversation: vi.fn(async () => ({ conversationId: id, revision: 1 })),
    createTurn: vi.fn(async () => ({ conversationId: id, turnId: id, revision: 2 })),
    runTurn: vi.fn(async () => ({ status: 'COMPLETED', dispatchState: 'SENT', answer: { blocks: [] }, bundle: {} })) };
  const prisma = { learningCompanionConversation: { findFirst: vi.fn(async () => ({ id, engineVersion: 'UNIFIED_V1' })) } };
  const service = new CompanionService(prisma as any, { turnTimeoutMs: 60_000 } as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    runtime as any);
  return { service, runtime };
}
describe('Companion unified engine integration', () => {
  it('routes explicitly unified conversation creation to canonical admission', async () => {
    const { service, runtime } = fixture();
    const input = { requestId: id, engineVersion: 'UNIFIED_V1', consent: { accepted: true, profileVersion: 'p1', termsVersion: 't1' } } as any;
    await expect(service.createConversation(actor, input)).resolves.toEqual({ conversationId: id, revision: 1 });
    expect(runtime.createConversation).toHaveBeenCalledWith(actor, expect.objectContaining({ engineVersion: 'UNIFIED_V1' }));
  });
  it('routes an owned unified conversation turn before legacy provider policy', async () => {
    const { service, runtime } = fixture();
    const input = { requestId: id, expectedRevision: 1, text: 'Explain authentication' } as any;
    await expect(service.createTurn(actor, id, input)).resolves.toMatchObject({ revision: 2 });
    expect(runtime.createTurn).toHaveBeenCalledWith(actor, id, expect.objectContaining({ text: input.text }));
  });
  it('finishes a unified invocation through the existing lease and turn projection', async () => {
    const { service, runtime } = fixture();
    vi.spyOn(service as any, 'refreshRuntimeConfig').mockResolvedValue(undefined);
    const finish = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
    const lease = { ownerId: actor.userId, conversationId: id, turnId: id };
    const signal = new AbortController().signal;
    const row = { status: 'RUNNING', conversation: { status: 'ACTIVE', engineVersion: 'UNIFIED_V1', payloadExpiresAt: new Date(Date.now() + 60_000) }, input: { text: 'Explain authentication' } };
    await (service as any).processTurn(lease, signal, undefined, row);
    expect(runtime.runTurn).toHaveBeenCalledWith(lease, row, signal);
    expect(finish).toHaveBeenCalledWith(lease, 'COMPLETED', undefined, 'SENT', { blocks: [] }, undefined, {}, false, undefined, undefined, undefined, undefined, undefined, undefined);
  });

  it('claims queued UNIFIED_V1 turns using unified consent profile versions without requiring legacy profile match', async () => {
    const unifiedProfile = {
      profileVersion: 'processing-v1.37091ba7e7d0030e358520d0b2cd7e84',
      termsVersion: 'unified-terms-v1.92b9e2079aa0d3c0ac669fc7fb924656',
    };
    const runtime = {
      consentProfile: vi.fn(async () => unifiedProfile),
    };
    const capturedWhere: Array<Record<string, unknown>> = [];
    const tx = {
      $executeRaw: vi.fn(async () => 0),
      $queryRaw: vi.fn(async () => [{ state: 'ACTIVE', generation: 5, lane: 'DATABASE' }]),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ id: 'ai', state: 'ACTIVE', generation: 5, capacityPolicy: null, capacityRevision: 1 })) },
      aiRuntimeAuthorityCap: { findUnique: vi.fn(async () => null) },
      learningCompanionConversation: { findMany: vi.fn(async () => []) },
      learningOperatorTask: { findMany: vi.fn(async () => []) },
      learningCompanionTurn: {
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async (args: any) => {
          capturedWhere.push(args.where);
          return null;
        }),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    };
    const service = new CompanionService(
      prisma as any,
      { enabled: true, mode: 'CANONICAL', profileVersion: 'legacy-p1', termsVersion: 'legacy-t1', maxSlots: 2, turnTimeoutMs: 60_000 } as any,
      {} as any,
      {} as any,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      runtime as any,
    );
    vi.spyOn(service as any, 'refreshRuntimeConfig').mockResolvedValue(undefined);
    await expect(service.claim()).resolves.toBeNull();
    expect(capturedWhere[0]?.conversation).toEqual({
      status: 'ACTIVE',
      OR: [
        { engineVersion: { not: 'UNIFIED_V1' }, profileVersion: 'legacy-p1', termsVersion: 'legacy-t1' },
        { engineVersion: 'UNIFIED_V1', profileVersion: unifiedProfile.profileVersion, termsVersion: unifiedProfile.termsVersion },
      ],
    });
  });
});
