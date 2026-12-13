export interface CreatorPayoutIntent {
  idempotencyKey: string;
  amount: number;
  profileVersion: string;
  payoutId?: string;
}

export const CREATOR_PAYOUT_INTENT_STORAGE_KEY = 'nexedu:creator-payout-intent:v1';

export function creatorPayoutIntentStorageKey(ownerId: string): string | null {
  return ownerId.trim() ? `${CREATOR_PAYOUT_INTENT_STORAGE_KEY}:${ownerId}` : null;
}

export function serializeCreatorPayoutIntent(intent: CreatorPayoutIntent): string {
  return JSON.stringify({
    idempotencyKey: intent.idempotencyKey,
    amount: intent.amount,
    profileVersion: intent.profileVersion,
    ...(intent.payoutId ? { payoutId: intent.payoutId } : {}),
  });
}

export function parseCreatorPayoutIntent(value: string | null): CreatorPayoutIntent | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const intent = parsed as Record<string, unknown>;
    if (
      typeof intent.idempotencyKey !== 'string'
      || !/^[A-Za-z0-9._:-]{8,200}$/.test(intent.idempotencyKey)
      || typeof intent.amount !== 'number'
      || !Number.isSafeInteger(intent.amount)
      || intent.amount <= 0
      || typeof intent.profileVersion !== 'string'
      || intent.profileVersion.length === 0
      || (intent.payoutId !== undefined && typeof intent.payoutId !== 'string')
    ) return null;
    return {
      idempotencyKey: intent.idempotencyKey,
      amount: intent.amount,
      profileVersion: intent.profileVersion,
      ...(typeof intent.payoutId === 'string' ? { payoutId: intent.payoutId } : {}),
    };
  } catch {
    return null;
  }
}
