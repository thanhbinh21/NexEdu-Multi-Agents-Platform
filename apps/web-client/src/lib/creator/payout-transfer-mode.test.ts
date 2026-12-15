import { describe, expect, it } from 'vitest';
import { getNextPayoutAttemptNumber, getPayoutTransferMode } from './payout-transfer-mode';

describe('payout transfer mode', () => {
  it('fails closed without an explicit mode, disables QR for every source, and binds simulation mode', async () => {
    expect(getPayoutTransferMode('test')).toEqual({
      actionsEnabled: true,
      canShowQr: false,
      isSimulation: true,
      payload: { simulation: true },
    });
    expect(getPayoutTransferMode('live')).toEqual({
      actionsEnabled: true,
      canShowQr: false,
      isSimulation: false,
      payload: {},
    });
    expect(getPayoutTransferMode(null)).toEqual({
      actionsEnabled: false,
      canShowQr: false,
      isSimulation: false,
      payload: {},
    });
    expect(getPayoutTransferMode(undefined)).toEqual({
      actionsEnabled: false,
      canShowQr: false,
      isSimulation: false,
      payload: {},
    });
  });
});

describe('next payout attempt', () => {
  it('allows a new attempt only when there is no attempt or all prior attempts failed', () => {
    expect(getNextPayoutAttemptNumber([])).toBe(1);
    expect(getNextPayoutAttemptNumber([
      { attemptNumber: 1, status: 'FAILED' },
      { attemptNumber: 3, status: 'FAILED' },
    ])).toBe(4);
    for (const status of ['IN_PROGRESS', 'UNKNOWN', 'VERIFIED_SENT', 'SETTLED', 'other']) {
      expect(getNextPayoutAttemptNumber([{ attemptNumber: 1, status }])).toBeNull();
    }
  });
});
