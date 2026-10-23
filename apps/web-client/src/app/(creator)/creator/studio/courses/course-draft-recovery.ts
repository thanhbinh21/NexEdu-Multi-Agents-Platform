export type LocalDraftRecoveryDecision = 'DISCARD' | 'RECOVER' | 'CONFLICT' | 'DEFER';

export function classifyLocalDraftRecovery(input: {
  localDraft: { baseRevision: number } | null;
  serverRevision: number;
  localFingerprint: string;
  serverFingerprint: string;
  workflowStatus: string | null;
}): LocalDraftRecoveryDecision {
  if (!input.workflowStatus) return 'DEFER';
  if (!input.localDraft || input.localFingerprint === input.serverFingerprint) return 'DISCARD';
  if (['SUBMITTED', 'APPROVED'].includes(input.workflowStatus)) return 'DEFER';
  return input.localDraft.baseRevision === input.serverRevision ? 'RECOVER' : 'CONFLICT';
}
