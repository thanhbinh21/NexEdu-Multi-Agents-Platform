export interface CreatorPackLifecycleRecoveryIntent {
  action: 'WITHDRAW' | 'RESTORE';
  versionId: string;
  sourceVersion: number;
  userId: string;
  expectedUpdatedAt: string;
}

export interface CreatorPackLifecycleRecoverySource {
  id: string;
  version: number;
  ownerId: string;
  status: string;
  updatedAt: string;
}

/**
 * A read confirms the exact owner/source boundary for a retry. Keep the
 * original command payload intact; the owner service decides whether its
 * command ID is a replay or a conflict, even when the source timestamp moved.
 */
export function isCreatorPackLifecycleRecoverySource(
  intent: CreatorPackLifecycleRecoveryIntent,
  source: CreatorPackLifecycleRecoverySource,
) {
  if (source.id !== intent.versionId || source.version !== intent.sourceVersion || source.ownerId !== intent.userId) return false;
  if (intent.action === 'RESTORE') return ['WITHDRAWN', 'RETIRED'].includes(source.status);

  // A withdrawn source may mean this exact command already committed. Let the
  // owner service confirm that by replaying the persisted command ID/payload.
  return ['PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(source.status);
}

export interface CreatorPackLifecycleMutationOutcome {
  success: boolean;
  code: number;
  data: unknown;
}

export function isCreatorPackLifecycleMutationOutcomeUncertain(
  outcome: CreatorPackLifecycleMutationOutcome,
) {
  if (outcome.code < 200 || outcome.code >= 500) return true;
  if (outcome.code >= 400) return false;

  // Lifecycle success returns the exact affected version. A bodyless or
  // contradictory 2xx must keep the command intent for same-ID recovery.
  return !outcome.success || outcome.data == null;
}
