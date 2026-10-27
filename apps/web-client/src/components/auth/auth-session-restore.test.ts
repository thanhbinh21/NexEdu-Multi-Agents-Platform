import { describe, expect, it } from 'vitest';
import { restoreSessionIfCurrent } from './auth-session-restore';
import { logout, setUser } from '@/lib/redux/authSlice';
import { makeStore } from '@/lib/redux/store';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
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

describe('auth session bootstrap restore races', () => {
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
});
