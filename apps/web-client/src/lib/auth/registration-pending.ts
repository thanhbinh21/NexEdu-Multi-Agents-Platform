import { normalizeReturnIntent } from '@/lib/return-intent';

const STORAGE_KEY = 'nexedu.auth.registration-pending.v1';

export type RegistrationPending = {
  maskedEmail: string;
  accountType: 'LEARNER' | 'CREATOR';
  returnTo: string | null;
  expiresAt?: string;
  resendAvailableAt?: string;
};

type PendingStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function sanitize(value: unknown): RegistrationPending | null {
  if (!value || typeof value !== 'object') return null;
  const draft = value as Record<string, unknown>;
  if (typeof draft.maskedEmail !== 'string' || !/^[^\s@]+\*+@[^\s@]+$/.test(draft.maskedEmail)) return null;
  if (draft.accountType !== 'LEARNER' && draft.accountType !== 'CREATOR') return null;
  return {
    maskedEmail: draft.maskedEmail,
    accountType: draft.accountType,
    returnTo: normalizeReturnIntent(typeof draft.returnTo === 'string' ? draft.returnTo : null),
    ...(typeof draft.expiresAt === 'string' ? { expiresAt: draft.expiresAt } : {}),
    ...(typeof draft.resendAvailableAt === 'string' ? { resendAvailableAt: draft.resendAvailableAt } : {}),
  };
}

export function saveRegistrationPending(storage: PendingStorage, value: unknown): boolean {
  const pending = sanitize(value);
  if (!pending) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(pending));
    return true;
  } catch {
    return false;
  }
}

export function readRegistrationPending(storage: PendingStorage): RegistrationPending | null {
  try {
    const value = storage.getItem(STORAGE_KEY);
    if (!value) return null;
    const pending = sanitize(JSON.parse(value));
    if (!pending) storage.removeItem(STORAGE_KEY);
    return pending;
  } catch {
    try { storage.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
    return null;
  }
}

export function clearRegistrationPending(storage: PendingStorage): void {
  try { storage.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
}
