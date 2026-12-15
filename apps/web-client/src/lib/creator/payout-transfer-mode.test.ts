import { describe, expect, it } from 'vitest';
import { getPayoutTransferMode } from './payout-transfer-mode';

describe('payout transfer mode', () => {
  it('fails closed without an explicit mode, limits QR to live, and binds simulation mode', async () => {
    expect(getPayoutTransferMode('test')).toEqual({
      actionsEnabled: true,
      canShowQr: false,
      isSimulation: true,
      payload: { simulation: true },
    });
    expect(getPayoutTransferMode('live')).toEqual({
      actionsEnabled: true,
      canShowQr: true,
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
