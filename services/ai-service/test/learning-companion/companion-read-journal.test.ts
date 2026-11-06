import { describe, expect, it, vi } from 'vitest';
import { attachCompanionRecoveryLocator, readCompanionRecoveryLocator, reconcileCompanionReadJournal, type CompanionReadBudgetJournalV2 } from '../../src/learning-companion/companion-read-journal.js';

const phaseRequests: CompanionReadBudgetJournalV2['requests'] = [
  { phase: 'DECIDE', requestId: '11111111-1111-4111-8111-111111111111', inputHash: 'a'.repeat(64),
    dispatchCertainty: 'SENT', attemptIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'], reservedUsdMicros: '10', actualUsdMicros: '7', inputTokens: 10, outputTokens: 4 },
  { phase: 'REFINE', requestId: '22222222-2222-4222-8222-222222222222', inputHash: 'b'.repeat(64),
    dispatchCertainty: 'UNKNOWN', attemptIds: [], reservedUsdMicros: '0', actualUsdMicros: '0', inputTokens: 11, outputTokens: 5 },
  { phase: 'SYNTHESIZE', requestId: '33333333-3333-4333-8333-333333333333', inputHash: 'c'.repeat(64),
    dispatchCertainty: 'UNKNOWN', attemptIds: [], reservedUsdMicros: '0', actualUsdMicros: '0', inputTokens: 9, outputTokens: 6 },
];

function journal(requests = phaseRequests): CompanionReadBudgetJournalV2 {
  return {
    version: 2, requestId: requests.at(-1)!.requestId, phase: 'UNKNOWN', activePhase: requests.at(-1)!.phase,
    providerMode: 'GEMINI', requests,
    totals: { attemptIds: [], reservedUsdMicros: '0', actualUsdMicros: '0', inputTokens: 30, outputTokens: 15 },
  };
}

describe('Companion v2 READ journal reconciliation', () => {
  it('retains only authoritative locator fields through reconciliation and rejects retargeting', async () => {
    const locator = { version: 1 as const, originTurnId: '11111111-1111-4111-8111-111111111111',
      childTaskId: '22222222-2222-4222-8222-222222222222' };
    const attached = attachCompanionRecoveryLocator(journal(), locator);
    const result = await reconcileCompanionReadJournal(attached, async () => { throw new Error('unavailable'); }, () => false);
    expect(readCompanionRecoveryLocator(result)).toEqual(locator);
    expect(readCompanionRecoveryLocator({ recoveryLocator: { ...locator, goal: 'private payload' } })).toBeUndefined();
    expect(() => attachCompanionRecoveryLocator(attached, { ...locator,
      childTaskId: '33333333-3333-4333-8333-333333333333' })).toThrow();
    expect(readCompanionRecoveryLocator({})).toBeUndefined();
  });
  it('looks up every exact phase request and recomputes certainty and usage without replacing token counts', async () => {
    const source = journal();
    const getProjection = vi.fn(async (requestId: string) => {
      if (requestId === source.requests[0]!.requestId) return {
        attemptIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'],
        reservedUsdMicros: '12', actualUsdMicros: '9', generateDispatchState: 'SENT' as const, dispatchCertainty: 'SENT' as const,
      };
      if (requestId === source.requests[1]!.requestId) throw { code: 'NOT_FOUND' };
      throw new Error('lookup unavailable');
    });

    const reconciled = await reconcileCompanionReadJournal(source, getProjection, (error) =>
      typeof error === 'object' && error !== null && 'code' in error && error.code === 'NOT_FOUND');

    expect(getProjection.mock.calls.map(([requestId]) => requestId)).toEqual(source.requests.map(({ requestId }) => requestId));
    expect(reconciled.requests.map(({ dispatchCertainty }) => dispatchCertainty)).toEqual(['SENT', 'NOT_SENT', 'UNKNOWN']);
    expect(reconciled.phase).toBe('UNKNOWN');
    expect(reconciled.requests[0]).toMatchObject({ attemptIds: [
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    ], reservedUsdMicros: '12', actualUsdMicros: '9', inputTokens: 10, outputTokens: 4 });
    expect(reconciled.totals).toEqual({
      attemptIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'],
      reservedUsdMicros: '12', actualUsdMicros: '9', inputTokens: 30, outputTokens: 15,
    });
  });

  it('uses structured NOT_FOUND as NOT_SENT only when the local request has no attempt or cost evidence', async () => {
    const noEvidence = journal([phaseRequests[1]!]);
    const reconciled = await reconcileCompanionReadJournal(noEvidence,
      async () => { throw { code: 'NOT_FOUND' }; },
      (error) => typeof error === 'object' && error !== null && 'code' in error && error.code === 'NOT_FOUND');

    expect(reconciled.requests[0]?.dispatchCertainty).toBe('NOT_SENT');
    expect(reconciled.phase).toBe('NOT_SENT');

    const withEvidence = journal([{ ...phaseRequests[1]!, attemptIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'] }]);
    const retained = await reconcileCompanionReadJournal(withEvidence,
      async () => { throw { code: 'NOT_FOUND' }; },
      (error) => typeof error === 'object' && error !== null && 'code' in error && error.code === 'NOT_FOUND');

    expect(retained.requests[0]?.dispatchCertainty).toBe('UNKNOWN');

    const withCost = journal([{ ...phaseRequests[1]!, reservedUsdMicros: '1' }]);
    const retainedCost = await reconcileCompanionReadJournal(withCost,
      async () => { throw { code: 'NOT_FOUND' }; },
      (error) => typeof error === 'object' && error !== null && 'code' in error && error.code === 'NOT_FOUND');
    expect(retainedCost.requests[0]?.dispatchCertainty).toBe('UNKNOWN');
  });

  it('does not downgrade locally settled SENT when a projection conflicts', async () => {
    const source = journal([phaseRequests[0]!]);
    const reconciled = await reconcileCompanionReadJournal(source, async () => ({ attemptIds: [], reservedUsdMicros: '0',
      actualUsdMicros: '0', generateDispatchState: 'NOT_SENT', dispatchCertainty: 'NOT_SENT' }), () => false);

    expect(reconciled.requests[0]?.dispatchCertainty).toBe('SENT');
    expect(reconciled.phase).toBe('SENT');
    expect(reconciled.requests[0]).toMatchObject({ reservedUsdMicros: '10', actualUsdMicros: '7' });
  });

  it('rejects an invalid oversized or duplicate-request journal before doing projection lookups', async () => {
    const getProjection = vi.fn();
    const oversized = journal([...phaseRequests, phaseRequests[0]!]);

    await expect(reconcileCompanionReadJournal(oversized, getProjection, () => false))
      .rejects.toThrow('Invalid Companion READ journal');
    expect(getProjection).not.toHaveBeenCalled();
  });
});
