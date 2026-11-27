import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshAuthSessionIfCurrent, restoreSessionIfCurrent, withAuthSessionLock, withVerifiedAuthSession } from './auth-session-restore';
import { logout, setUser } from '@/lib/redux/authSlice';
import { makeStore } from '@/lib/redux/store';
import CreatorLayout from '@/app/(creator)/creator/(workspace)/layout';

const mockAuthState = vi.hoisted(() => ({ current: { auth: {} as unknown } }));

vi.mock('@/lib/redux/hooks', () => ({
  useAppSelector: (selector: (state: typeof mockAuthState.current) => unknown) => selector(mockAuthState.current),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/creator/studio',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/hooks/use-hydrated', () => ({ useHydrated: () => true }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

function createSerialWebLocks() {
  let queue = Promise.resolve();

  return {
    request: (_name: string, callback: () => Promise<unknown>) => {
      const previous = queue;
      const release = deferred<void>();
      queue = previous.then(() => release.promise);

      return previous.then(async () => {
        try {
          return await callback();
        } finally {
          release.resolve();
        }
      });
    },
  };
}

const learner = (id: string, avatar: string | null = null) => ({
  id,
  email: `${id}@example.test`,
  name: id,
  username: null,
  avatar,
  role: 'LEARNER' as const,
});

const restored = {
  success: true,
  user: learner('restore-account'),
  sessionRevision: 'stale-revision',
};

beforeEach(() => vi.stubGlobal('navigator', { locks: createSerialWebLocks() }));
afterEach(() => vi.unstubAllGlobals());

describe('auth session bootstrap restore races', () => {
  it('does not keep the Creator Studio bootstrap spinner after logout has settled', () => {
    const store = makeStore();
    store.dispatch(setUser({ user: { ...learner('creator-account'), role: 'CREATOR' }, sessionRevision: 'creator-revision' }));
    store.dispatch(logout());
    mockAuthState.current = { auth: store.getState().auth };

    const markup = renderToStaticMarkup(createElement(CreatorLayout, null, null));
    mockAuthState.current = { auth: {} };

    expect(markup).not.toContain('Đang tải Creator Studio...');
  });

  it('shows only a generic accessible spinner while Creator access is verified', () => {
    const store = makeStore();
    store.dispatch(setUser({ user: { ...learner('creator-account'), role: 'CREATOR' }, sessionRevision: 'creator-revision' }));
    mockAuthState.current = { auth: store.getState().auth };

    const markup = renderToStaticMarkup(createElement(CreatorLayout, null, null));
    mockAuthState.current = { auth: {} };

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-label="Đang tải"');
    expect(markup).not.toMatch(/Creator|credential|Role|workspace/);
  });

  it('keeps a login cookie write after an in-flight restore response', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    const restoreStarted = deferred<void>();
    const finishRestore = deferred<void>();
    let cookie = 'old';
    let loginCookieSeen = '';

    const runningRestore = restoreSessionIfCurrent(store, async () => {
      restoreStarted.resolve();
      await finishRestore.promise;
      cookie = 'restore-cookie';
      return restored;
    });
    await restoreStarted.promise;

    const runningLogin = withAuthSessionLock(async () => {
      loginCookieSeen = cookie;
      cookie = 'login-cookie';
    });
    finishRestore.resolve();
    await Promise.all([runningRestore, runningLogin]);

    expect(loginCookieSeen).toBe('restore-cookie');
    expect(cookie).toBe('login-cookie');
  });

  it('keeps logout cookie clearing after an in-flight restore response', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    const restoreStarted = deferred<void>();
    const finishRestore = deferred<void>();
    let cookie = 'old';

    const runningRestore = restoreSessionIfCurrent(store, async () => {
      restoreStarted.resolve();
      await finishRestore.promise;
      cookie = 'restore-cookie';
      return restored;
    });
    await restoreStarted.promise;

    const runningLogout = withAuthSessionLock(async () => {
      cookie = 'cleared';
      store.dispatch(logout());
    });
    finishRestore.resolve();
    await Promise.all([runningRestore, runningLogout]);

    expect(cookie).toBe('cleared');
    expect(store.getState().auth).toMatchObject({ isAuthenticated: false, isLoading: false });
  });

  it('serializes tab restores until the first response rotates their shared cookie', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const firstStore = makeStore();
    const secondStore = makeStore();
    const firstStarted = deferred<void>();
    const finishFirst = deferred<void>();
    const credentials: string[] = [];
    let sharedCookie = 'old';
    const restore = async () => {
      const credential = sharedCookie;
      credentials.push(credential);

      if (credential === 'old') {
        if (credentials.length > 1) return { success: false, code: 401 };
        firstStarted.resolve();
        await finishFirst.promise;
        sharedCookie = 'rotated';
      }

      return restored;
    };

    const firstRestore = restoreSessionIfCurrent(firstStore, restore);
    await firstStarted.promise;
    const secondRestore = restoreSessionIfCurrent(secondStore, restore);
    finishFirst.resolve();
    await Promise.all([firstRestore, secondRestore]);

    expect(credentials).toEqual(['old', 'rotated']);
    expect(firstStore.getState().auth.isAuthenticated).toBe(true);
    expect(secondStore.getState().auth.isAuthenticated).toBe(true);
  });

  it('skips a queued restore when its auth generation changes before lock acquisition', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const firstStore = makeStore();
    const secondStore = makeStore();
    const firstStarted = deferred<void>();
    const finishFirst = deferred<void>();
    let secondRestoreCalls = 0;

    const firstRestore = restoreSessionIfCurrent(firstStore, async () => {
      firstStarted.resolve();
      await finishFirst.promise;
      return restored;
    });
    await firstStarted.promise;
    const queuedRestore = restoreSessionIfCurrent(secondStore, async () => {
      secondRestoreCalls += 1;
      return restored;
    });

    secondStore.dispatch(setUser({ user: learner('login-account'), sessionRevision: 'login-revision' }));
    finishFirst.resolve();
    await Promise.all([firstRestore, queuedRestore]);

    expect(secondRestoreCalls).toBe(0);
    expect(secondStore.getState().auth.user?.id).toBe('login-account');
  });

  it('fails closed when the browser lock request throws before callback', async () => {
    vi.stubGlobal('navigator', {
      locks: { request: () => { throw new Error('Web Locks unavailable'); } },
    });
    const store = makeStore();
    let attempts = 0;

    await restoreSessionIfCurrent(store, async () => {
      attempts += 1;
      return restored;
    }, async () => {});

    expect(attempts).toBe(0);
    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().auth.isLoading).toBe(false);
  });

  it('fails closed when Web Locks are not supported', async () => {
    vi.stubGlobal('navigator', {});
    const store = makeStore();
    let attempts = 0;

    await restoreSessionIfCurrent(store, async () => {
      attempts += 1;
      return restored;
    }, async () => {});

    expect(attempts).toBe(0);
    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().auth.isLoading).toBe(false);
  });

  it('does not re-run an operation when it rejects after acquiring the browser lock', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    let attempts = 0;

    await expect(withAuthSessionLock(async () => {
      attempts += 1;
      throw new Error('operation failed');
    })).rejects.toThrow('operation failed');

    expect(attempts).toBe(1);
  });

  it.each([
    ['a different account signs in', () => setUser({ user: learner('login-account'), sessionRevision: 'login-revision' }), 'login-account', 'login-revision'],
    ['the same account gets a newer session revision', () => setUser({ user: learner('restore-account'), sessionRevision: 'rotated-revision' }), 'restore-account', 'rotated-revision'],
    ['the user logs out', () => logout(), null, null],
  ])('does not apply a delayed restore after %s', async (_description, changeAuth, expectedUserId, expectedRevision) => {
    const store = makeStore();
    const response = deferred<typeof restored>();
    const runningRestore = restoreSessionIfCurrent(store, () => response.promise);

    store.dispatch(changeAuth());
    response.resolve(restored);
    await runningRestore;

    expect(store.getState().auth.user?.id ?? null).toBe(expectedUserId);
    expect(store.getState().auth.sessionRevision).toBe(expectedRevision);
  });

  it('keeps a same-account token rotation while the initial restore is pending', async () => {
    const store = makeStore();
    const response = deferred<typeof restored>();
    const runningRestore = restoreSessionIfCurrent(store, () => response.promise);
    const currentUser = learner('restore-account');

    store.dispatch(setUser({ user: currentUser, sessionRevision: 'before-rotation' }));
    const generation = store.getState().auth.authGeneration;
    store.dispatch(setUser({ user: currentUser, sessionRevision: 'after-rotation' }));
    response.resolve(restored);
    await runningRestore;

    expect(store.getState().auth.authGeneration).toBe(generation);
    expect(store.getState().auth.sessionRevision).toBe('after-rotation');
  });

  it('refreshes an authenticated session through the browser lock and stores its new deadline', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    const initialDeadline = Date.now() + 10_000;
    const nextDeadline = Date.now() + 60 * 60_000;
    store.dispatch(setUser({ user: learner('active-account'), sessionRevision: 'before', accessTokenExpiresAt: initialDeadline }));
    let observedRevision: string | null = null;

    await refreshAuthSessionIfCurrent(store, async () => {
      observedRevision = store.getState().auth.sessionRevision;
      return {
        success: true,
        user: learner('active-account'),
        sessionRevision: 'after',
        accessTokenExpiresAt: nextDeadline,
      };
    }, async () => {});

    expect(observedRevision).toBe('before');
    expect(store.getState().auth.sessionRevision).toBe('after');
    expect(store.getState().auth.accessTokenExpiresAt).toBe(nextDeadline);
  });

  it('does not apply a delayed refresh after logout', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    store.dispatch(setUser({ user: learner('active-account'), sessionRevision: 'before', accessTokenExpiresAt: Date.now() + 10_000 }));
    const result = deferred<typeof restored & { accessTokenExpiresAt: number }>();
    const runningRefresh = refreshAuthSessionIfCurrent(store, () => result.promise);

    store.dispatch(logout());
    result.resolve({ ...restored, user: learner('active-account'), accessTokenExpiresAt: Date.now() + 60 * 60_000 });
    await runningRefresh;

    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().auth.accessTokenExpiresAt).toBeNull();
  });

  it('does not start a protected flow after the cookie account changed', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    store.dispatch(setUser({ user: learner('original-account'), sessionRevision: 'original-revision' }));
    let operationCalls = 0;

    await expect(withVerifiedAuthSession(store, async () => ({
      success: true,
      user: learner('other-account'),
      sessionRevision: 'other-revision',
    }), async () => {
      operationCalls += 1;
    })).rejects.toThrow('account changed');

    expect(operationCalls).toBe(0);
    expect(store.getState().auth.isAuthenticated).toBe(false);
  });

  it('serializes a protected request running concurrently with session restore', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    const restoreStarted = deferred<void>();
    const finishRestore = deferred<void>();
    let operationExecuted = false;
    let userAtOperationStart: string | undefined;

    const runningRestore = restoreSessionIfCurrent(store, async () => {
      restoreStarted.resolve();
      await finishRestore.promise;
      return restored;
    });
    await restoreStarted.promise;

    const runningProtectedRequest = withVerifiedAuthSession(
      store,
      async () => ({
        success: true,
        user: learner('restore-account'),
        sessionRevision: 'stale-revision',
      }),
      async () => {
        operationExecuted = true;
        userAtOperationStart = store.getState().auth.user?.id;
        return 'protected-result';
      },
    );

    finishRestore.resolve();
    const result = await runningProtectedRequest;
    await runningRestore;

    expect(operationExecuted).toBe(true);
    expect(userAtOperationStart).toBe('restore-account');
    expect(result).toBe('protected-result');
  });

  it('serializes a protected request running concurrently with background session refresh', async () => {
    vi.stubGlobal('navigator', { locks: createSerialWebLocks() });
    const store = makeStore();
    store.dispatch(setUser({
      user: learner('active-account'),
      sessionRevision: 'old-rev',
      accessTokenExpiresAt: Date.now() + 5_000,
    }));
    const refreshStarted = deferred<void>();
    const finishRefresh = deferred<void>();
    let operationExecuted = false;
    let revisionAtOperation: string | null = null;

    const runningRefresh = refreshAuthSessionIfCurrent(store, async () => {
      refreshStarted.resolve();
      await finishRefresh.promise;
      return {
        success: true,
        user: learner('active-account'),
        sessionRevision: 'new-rev',
        accessTokenExpiresAt: Date.now() + 60 * 60_000,
      };
    }, async () => {});
    await refreshStarted.promise;

    const runningProtected = withVerifiedAuthSession(
      store,
      async () => ({
        success: true,
        user: learner('active-account'),
        sessionRevision: 'new-rev',
      }),
      async () => {
        operationExecuted = true;
        revisionAtOperation = store.getState().auth.sessionRevision;
        return 'protected-ok';
      },
    );

    finishRefresh.resolve();
    const result = await runningProtected;
    await runningRefresh;

    expect(operationExecuted).toBe(true);
    expect(revisionAtOperation).toBe('new-rev');
    expect(result).toBe('protected-ok');
  });

  it.each([409, 503])('keeps restoration pending and retries owner response %i', async (code) => {
    const store = makeStore();
    let attempts = 0;

    await restoreSessionIfCurrent(store, async () => {
      attempts += 1;
      if (attempts === 1) return { success: false, code };
      expect(store.getState().auth.isLoading).toBe(true);
      return restored;
    }, async () => {});

    expect(attempts).toBe(2);
    expect(store.getState().auth.user?.id).toBe('restore-account');
  });

  it('retries a rejected restore request without exposing an unauthenticated redirect state', async () => {
    const store = makeStore();
    let attempts = 0;

    await restoreSessionIfCurrent(store, async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary action failure');
      expect(store.getState().auth.isLoading).toBe(true);
      return restored;
    }, async () => {});

    expect(attempts).toBe(2);
    expect(store.getState().auth.user?.id).toBe('restore-account');
  });

  it('ends restoration for a definitive owner rejection', async () => {
    const store = makeStore();
    let attempts = 0;

    await restoreSessionIfCurrent(store, async () => {
      attempts += 1;
      return { success: false, code: 401 };
    }, async () => {});

    expect(attempts).toBe(1);
    expect(store.getState().auth).toMatchObject({ isAuthenticated: false, isLoading: false });
  });

  it('stops retrying after reaching maximum retry attempts during backend outage', async () => {
    const store = makeStore();
    let attempts = 0;

    await restoreSessionIfCurrent(store, async () => {
      attempts += 1;
      return { success: false, code: 503 };
    }, async () => {});

    expect(attempts).toBe(5);
    expect(store.getState().auth).toMatchObject({ isAuthenticated: false, isLoading: false });
  });
});
