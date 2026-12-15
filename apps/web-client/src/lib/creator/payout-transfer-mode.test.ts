import { describe, expect, it } from 'vitest';
import { getNextPayoutAttemptNumber, getPayoutTransferMode } from './payout-transfer-mode';

describe('payout transfer mode', () => {
  it('keeps settlement mode from the owner while restricting a test build to a demo QR', () => {
    expect(getPayoutTransferMode('live', 'test')).toEqual({
      actionsEnabled: true,
      canShowQr: true,
      isSimulation: false,
      payload: {},
      qrMode: 'test',
    });
    expect(getPayoutTransferMode('test', 'live')).toEqual({
      actionsEnabled: true,
      canShowQr: true,
      isSimulation: true,
      payload: { simulation: true },
      qrMode: 'test',
    });
  });

  it('shows a live QR only when the source is explicitly live', () => {
    expect(getPayoutTransferMode('live', 'live')).toEqual({
      actionsEnabled: true,
      canShowQr: true,
      isSimulation: false,
      payload: {},
      qrMode: 'live',
    });
  });

  it('disables QR for an unknown build mode without changing owner settlement actions', () => {
    expect(getPayoutTransferMode('live', 'other')).toEqual({
      actionsEnabled: true,
      canShowQr: false,
      isSimulation: false,
      payload: {},
      qrMode: null,
    });
  });

  it('fails closed for unknown owner modes even when the build requests demo QR', () => {
    expect(getPayoutTransferMode(null, 'test')).toEqual({
      actionsEnabled: false,
      canShowQr: false,
      isSimulation: false,
      payload: {},
      qrMode: null,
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
