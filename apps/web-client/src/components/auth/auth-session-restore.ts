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
  message?: string;
  user?: SessionUser;
  sessionRevision?: string;
  accessTokenExpiresAt?: number;
};

const RESTORE_RETRY_DELAY_MS = 2_000;
const MAX_RESTORE_ATTEMPTS = 5;
const MAX_REFRESH_ATTEMPTS = 5;
const AUTH_SESSION_LOCK = 'nexedu-auth-session';

export class AuthSessionLockUnavailable extends Error {
  constructor() {
    super('This browser cannot safely coordinate authentication across tabs.');
    this.name = 'AuthSessionLockUnavailable';
  }
}

export async function withAuthSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) throw new AuthSessionLockUnavailable();

  let operationStarted = false;
  try {
    return await locks.request(AUTH_SESSION_LOCK, async () => {
      operationStarted = true;
      return operation();
    });
  } catch (error) {
    if (operationStarted) throw error;
    throw new AuthSessionLockUnavailable();
  }
}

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
  let attempts = 0;

  while (isRestoreStillCurrent(store, generation) && attempts < MAX_RESTORE_ATTEMPTS) {
    attempts += 1;
    let result: SessionRestoreResult | undefined;
    try {
      result = await withAuthSessionLock(async () => {
        if (!isRestoreStillCurrent(store, generation)) return undefined;
        const res = await restore();
        if (!isRestoreStillCurrent(store, generation)) return undefined;
        if (!res) return undefined;
        if (res.success && res.user && res.sessionRevision) {
          store.dispatch(setUser({
            user: res.user,
            sessionRevision: res.sessionRevision,
            accessTokenExpiresAt: res.accessTokenExpiresAt,
          }));
        } else if (res.code === 401 || res.code === 403) {
          store.dispatch(logout());
        }
        return res;
      });
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        store.dispatch(setLoading(false));
        return;
      }
      // A rejected Server Action is an unavailable owner response, not proof that the session ended.
      result = { success: false, code: 503 };
    }

    if (!isRestoreStillCurrent(store, generation)) return;
    if (!result) return;

    if (result.success && result.user && result.sessionRevision) {
      return;
    }

    if (result.code === 401 || result.code === 403) {
      return;
    }

    if (result.code === 409 || result.code === 429 || result.code === 408
      || result.code === undefined || result.code >= 500) {
      if (attempts < MAX_RESTORE_ATTEMPTS) {
        await retryDelay();
        continue;
      }
      break;
    }

    // Unexpected non-transient failures cannot authorize a user or hold page guards indefinitely.
    store.dispatch(logout());
    return;
  }

  if (isRestoreStillCurrent(store, generation)) {
    store.dispatch(setLoading(false));
  }
}

function isRefreshStillCurrent(store: AppStore, generation: number, userId: string, sessionRevision: string) {
  const auth = store.getState().auth;
  return auth.authGeneration === generation && auth.isAuthenticated
    && auth.user?.id === userId && auth.sessionRevision === sessionRevision;
}

function isTemporarySessionFailure(code: number | undefined) {
  return code === 408 || code === 409 || code === 429 || code === undefined || code >= 500;
}

/** Explicitly refreshes an authenticated browser session while holding the cross-tab lock. */
export async function refreshAuthSessionIfCurrent(
  store: AppStore,
  refresh: () => Promise<SessionRestoreResult>,
  retryDelay: () => Promise<void> = waitForRetry,
) {
  const auth = store.getState().auth;
  const userId = auth.user?.id;
  const sessionRevision = auth.sessionRevision;
  if (!auth.isAuthenticated || !userId || !sessionRevision) return;
  const generation = auth.authGeneration;
  let attempts = 0;

  while (isRefreshStillCurrent(store, generation, userId, sessionRevision) && attempts < MAX_REFRESH_ATTEMPTS) {
    attempts += 1;
    let result: SessionRestoreResult | undefined;
    try {
      result = await withAuthSessionLock(async () => {
        if (!isRefreshStillCurrent(store, generation, userId, sessionRevision)) return undefined;
        const res = await refresh();
        if (!isRefreshStillCurrent(store, generation, userId, sessionRevision)) return undefined;
        if (!res) return undefined;
        if (res.success && res.user && res.sessionRevision) {
          if (res.user.id !== userId) {
            store.dispatch(logout());
            return res;
          }
          store.dispatch(setUser({
            user: res.user,
            sessionRevision: res.sessionRevision,
            accessTokenExpiresAt: res.accessTokenExpiresAt,
          }));
        } else if (res.code === 401 || res.code === 403) {
          store.dispatch(logout());
        }
        return res;
      });
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const current = store.getState().auth;
        const expiresAt = current.accessTokenExpiresAt ?? Date.now();
        await new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, expiresAt - Date.now())));
        if (isRefreshStillCurrent(store, generation, userId, sessionRevision)) store.dispatch(logout());
        return;
      }
      result = { success: false, code: 503 };
    }

    if (!isRefreshStillCurrent(store, generation, userId, sessionRevision) || !result) return;
    if (result.success && result.user && result.sessionRevision) {
      return;
    }

    if (result.code === 401 || result.code === 403) {
      return;
    }
    if (isTemporarySessionFailure(result.code)) {
      if (attempts < MAX_REFRESH_ATTEMPTS) {
        await retryDelay();
        continue;
      }
      return;
    }
    store.dispatch(logout());
    return;
  }
}

/** Verifies the cookie-backed account under the same lock before starting a protected flow. */
export async function withVerifiedAuthSession<T>(
  store: AppStore,
  verify: () => Promise<SessionRestoreResult>,
  operation: () => Promise<T>,
): Promise<T> {
  return withAuthSessionLock(async () => {
    const current = store.getState().auth;
    const userId = current.user?.id;
    if (!current.isAuthenticated || !userId || !current.sessionRevision) throw new Error('Authentication is required.');

    const result = await verify();
    if (!result.success || !result.user || !result.sessionRevision) {
      if (result.code === 401 || result.code === 403) store.dispatch(logout());
      throw new Error(result.message || 'Unable to verify the current session.');
    }
    if (result.user.id !== userId) {
      store.dispatch(logout());
      throw new Error('The signed-in account changed. Retry this action.');
    }

    store.dispatch(setUser({
      user: result.user,
      sessionRevision: result.sessionRevision,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
    }));
    return operation();
  });
}
