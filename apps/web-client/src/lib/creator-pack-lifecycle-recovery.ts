export interface CreatorPackLifecycleRecoveryIntent {
  action: 'WITHDRAW' | 'RESTORE';
  versionId: string;
  sourceVersion: number;
  userId: string;
}

export interface CreatorPackLifecycleRecoverySource {
  id: string;
  version: number;
  ownerId: string;
  status: string;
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
  return intent.action === 'WITHDRAW'
    ? ['PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(source.status)
    : ['WITHDRAWN', 'RETIRED'].includes(source.status);
}
