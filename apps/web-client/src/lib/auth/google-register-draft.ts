import { sanitizeGoogleSignupDraft, type GoogleSignupDraft } from '@lms/types';
import { AUTH_SIGNUP_DRAFT_STORAGE_KEY } from '../return-intent';

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function saveGoogleRegisterDraft(storage: DraftStorage, value: unknown): boolean {
  const draft = sanitizeGoogleSignupDraft(value);
  if (!draft) return false;
  try {
    storage.setItem(AUTH_SIGNUP_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function readGoogleRegisterDraft(storage: DraftStorage): GoogleSignupDraft | null {
  try {
    const raw = storage.getItem(AUTH_SIGNUP_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const draft = sanitizeGoogleSignupDraft(JSON.parse(raw));
    if (!draft) storage.removeItem(AUTH_SIGNUP_DRAFT_STORAGE_KEY);
    return draft;
  } catch {
    try { storage.removeItem(AUTH_SIGNUP_DRAFT_STORAGE_KEY); } catch { /* storage can be unavailable */ }
    return null;
  }
}

export function clearGoogleRegisterDraft(storage: DraftStorage): void {
  try { storage.removeItem(AUTH_SIGNUP_DRAFT_STORAGE_KEY); } catch { /* storage can be unavailable */ }
}
