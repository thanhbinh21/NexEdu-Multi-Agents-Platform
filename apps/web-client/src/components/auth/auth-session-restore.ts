import type { AppStore } from '@/lib/redux/store';
import { logout, setLoading, setUser } from '@/lib/redux/authSlice';

type SessionUser = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar?: string | null;
  role: 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT';
};

type SessionRestoreResult = {
  success: boolean;
  code?: number;
  user?: SessionUser;
  sessionRevision?: string;
};

const RESTORE_RETRY_DELAY_MS = 2_000;

function waitForRetry() {
  return new Promise<void>((resolve) => setTimeout(resolve, RESTORE_RETRY_DELAY_MS));
}

function isRestoreStillCurrent(store: AppStore, generation: number) {
  const auth = store.getState().auth;
  return auth.authGeneration === generation && !auth.isAuthenticated;
}

/** Keeps unknown sessions in restoration until the owner confirms a session or its absence. */
export async function restoreSessionIfCurrent(
  store: AppStore,
  restore: () => Promise<SessionRestoreResult>,
  retryDelay: () => Promise<void> = waitForRetry,
) {
  const generation = store.getState().auth.authGeneration;
  store.dispatch(setLoading(true));

  while (isRestoreStillCurrent(store, generation)) {
    let result: SessionRestoreResult;
    try {
      result = await restore();
    } catch {
      // A rejected Server Action is an unavailable owner response, not proof that the session ended.
      result = { success: false, code: 503 };
    }

    if (!isRestoreStillCurrent(store, generation)) return;

    if (result.success && result.user && result.sessionRevision) {
      store.dispatch(setUser({ user: result.user, sessionRevision: result.sessionRevision }));
      return;
    }

    if (result.code === 401 || result.code === 403) {
      store.dispatch(logout());
      return;
    }

    if (result.code === 409 || result.code === 429 || result.code === 408
      || result.code === undefined || result.code >= 500) {
      await retryDelay();
      continue;
    }

    // Unexpected non-transient failures cannot authorize a user or hold page guards indefinitely.
    store.dispatch(logout());
    return;
  }
}
