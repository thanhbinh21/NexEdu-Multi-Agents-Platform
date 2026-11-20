export type BackgroundDispatchProof = 'NOT_SENT' | 'SENT' | 'UNKNOWN' | 'UNAVAILABLE';

export type BackgroundRecoveryInput = {
  executionAttempts: number;
  checkpointSafe: boolean;
  providerDispatchState: BackgroundDispatchProof;
  ownerDispatchState: BackgroundDispatchProof;
  targetExpired: boolean;
  generationMatches: boolean;
};

export type BackgroundRecoveryAction = 'RETRY' | 'DEAD_LETTER' | 'COMPLETE_UNKNOWN' | 'COMPLETE_EXPIRED'
  | 'HOLD_GENERATION' | 'HOLD_UNRESOLVED';

/** Never infers NOT_SENT from timeouts or absent evidence. The caller must supply journal-backed proof. */
export function classifyBackgroundRecovery(input: BackgroundRecoveryInput): { action: BackgroundRecoveryAction } {
  if (!Number.isSafeInteger(input.executionAttempts) || input.executionAttempts < 0
    || input.providerDispatchState === 'UNAVAILABLE' || input.ownerDispatchState === 'UNAVAILABLE') return { action: 'HOLD_UNRESOLVED' };
  if (input.ownerDispatchState === 'NOT_SENT'
    && (input.providerDispatchState === 'UNKNOWN' || input.providerDispatchState === 'SENT')) return { action: 'COMPLETE_UNKNOWN' };
  if (!input.checkpointSafe) return { action: 'HOLD_UNRESOLVED' };
  if (input.providerDispatchState === 'UNKNOWN' || input.providerDispatchState === 'SENT'
    || input.ownerDispatchState === 'UNKNOWN' || input.ownerDispatchState === 'SENT') return { action: 'COMPLETE_UNKNOWN' };
  if (input.targetExpired) return { action: 'COMPLETE_EXPIRED' };
  if (!input.generationMatches) return { action: 'HOLD_GENERATION' };
  if (input.providerDispatchState !== 'NOT_SENT' || input.ownerDispatchState !== 'NOT_SENT') return { action: 'HOLD_UNRESOLVED' };
  return { action: input.executionAttempts >= 3 ? 'DEAD_LETTER' : 'RETRY' };
}
