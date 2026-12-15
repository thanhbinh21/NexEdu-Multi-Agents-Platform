export type PayoutSettlementMode = 'test' | 'live' | null;

export type PayoutQrMode = 'test' | 'live' | null;

export function getNextPayoutAttemptNumber(attempts: Array<{ attemptNumber: number; status: string }>): number | null {
  if (attempts.some(attempt => attempt.status !== 'FAILED' || !Number.isSafeInteger(attempt.attemptNumber) || attempt.attemptNumber < 1)) return null;
  const previous = attempts.reduce((highest, attempt) => Math.max(highest, attempt.attemptNumber), 0);
  return Number.isSafeInteger(previous + 1) ? previous + 1 : null;
}

export function getPayoutTransferMode(
  mode: unknown,
  buildMode: unknown = process.env.NEXT_PUBLIC_SEPAY_MODE,
) {
  const isSimulation = mode === 'test';
  const actionsEnabled = isSimulation || mode === 'live';
  const qrMode: PayoutQrMode = !actionsEnabled
    ? null
    : isSimulation || buildMode === 'test'
      ? 'test'
      : buildMode === undefined || buildMode === null || buildMode === '' || buildMode === 'live'
        ? 'live'
        : null;
  return {
    actionsEnabled,
    canShowQr: qrMode !== null,
    isSimulation,
    payload: isSimulation ? { simulation: true as const } : {},
    qrMode,
  };
}
