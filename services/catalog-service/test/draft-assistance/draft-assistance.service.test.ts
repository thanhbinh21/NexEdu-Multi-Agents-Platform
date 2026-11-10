import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { DraftAssistanceService } from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.service.js';

// Full-field generation was superseded by the accepted M5 dispositions.
// Selected-field rewrite invariants remain in s2-service.test.ts.
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('historical full-field draft assistance disposition', () => {
  it.each(['true', 'false'])('never reserves or contacts a provider for draft generation when the feature flag is %s', async (enabled) => {
    vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', enabled);
    const provider = vi.fn();
    vi.stubGlobal('fetch', provider);
    const db = { $transaction: vi.fn(), draftAssistanceProposal: { findUnique: vi.fn() } };
    const service = new DraftAssistanceService(db as unknown as PrismaService);
    await expect(service.createProposal({
      packVersionId: 'version-1', unitId: 'unit-1',
      expectedUpdatedAt: '2026-09-20T10:00:00.000Z',
      claim: 'Explain an HTTP request boundary', learnerLevel: 'BEGINNER',
      unitOutline: 'Request and response', sourceBundle: [{
        title: 'HTTP Semantics', uri: 'https://www.rfc-editor.org/rfc/rfc9110',
        version: 'RFC 9110', locator: 'Section 9', excerpt: 'HTTP methods describe request semantics.',
      }],
    }, { userId: 'creator-a', role: 'CREATOR', requestId: 'historical-draft' }))
      .rejects.toMatchObject({ status: 409, code: 'S2_OPERATION_UNAVAILABLE' });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.draftAssistanceProposal.findUnique).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it('rejects full-field historical proposals before modifying a draft', async () => {
    const db = {
      draftAssistanceProposal: { findUnique: vi.fn(async () => ({
        id: 'old-proposal', ownerId: 'creator-a', status: 'PROPOSED', usage: { operation: 'draft' },
      })) },
      $transaction: vi.fn(),
    };
    const service = new DraftAssistanceService(db as unknown as PrismaService);
    await expect(service.applyProposal('old-proposal', { expectedUpdatedAt: '2026-09-20T10:00:00.000Z' }, { userId: 'creator-a', role: 'CREATOR' }))
      .rejects.toMatchObject({ status: 409, code: 'S2_OPERATION_UNAVAILABLE' });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('preserves compare-and-set rejection of historical owned proposals', async () => {
    const tx = { $queryRaw: vi.fn(async () => [{ id: 'pack-1' }]), draftAssistanceProposal: {
      updateMany: vi.fn(async () => ({ count: 0 })), findUniqueOrThrow: vi.fn(),
    } };
    const db = {
      draftAssistanceProposal: { findUnique: vi.fn(async () => ({ id: 'old-proposal', ownerId: 'creator-a', status: 'PROPOSED' })) },
      $transaction: vi.fn(async (callback: (value: typeof tx) => unknown) => callback(tx)),
    };
    const service = new DraftAssistanceService(db as unknown as PrismaService);
    await expect(service.rejectProposal('old-proposal', { userId: 'creator-a', role: 'CREATOR' }))
      .rejects.toMatchObject({ status: 409, code: 'PROPOSAL_NOT_REJECTABLE' });
    expect(tx.draftAssistanceProposal.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'old-proposal', ownerId: 'creator-a', status: 'PROPOSED' } }));
    expect(tx.draftAssistanceProposal.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});
