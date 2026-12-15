export type PayoutSettlementMode = 'test' | 'live' | null;

export function getNextPayoutAttemptNumber(attempts: Array<{ attemptNumber: number; status: string }>): number | null {
  if (attempts.some(attempt => attempt.status !== 'FAILED' || !Number.isSafeInteger(attempt.attemptNumber) || attempt.attemptNumber < 1)) return null;
  const previous = attempts.reduce((highest, attempt) => Math.max(highest, attempt.attemptNumber), 0);
  return Number.isSafeInteger(previous + 1) ? previous + 1 : null;
}

export function getPayoutTransferMode(mode: unknown) {
  const isSimulation = mode === 'test';
  const canShowQr = false;
  return {
    actionsEnabled: isSimulation || mode === 'live',
    canShowQr,
    isSimulation,
    payload: isSimulation ? { simulation: true as const } : {},
  };
}
