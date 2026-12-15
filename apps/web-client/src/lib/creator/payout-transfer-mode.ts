export type PayoutSettlementMode = 'test' | 'live' | null;

export function getPayoutTransferMode(mode: unknown) {
  const isSimulation = mode === 'test';
  const canShowQr = mode === 'live';
  return {
    actionsEnabled: isSimulation || canShowQr,
    canShowQr,
    isSimulation,
    payload: isSimulation ? { simulation: true as const } : {},
  };
}
