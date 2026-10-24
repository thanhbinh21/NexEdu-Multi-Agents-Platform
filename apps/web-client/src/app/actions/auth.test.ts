import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  values: new Map<string, string>(),
  get: vi.fn((name: string) => {
    const value = session.values.get(name);
    return value === undefined ? undefined : { value };
  }),
  set: vi.fn((name: string, value: string) => {
    if (name === 'accessToken' || name === 'refreshToken' || name === 'userName' || name === 'userUsername' || name === 'userAvatar' || name === 'userAvatarOwnerId' || name === 'authPersistence') {
      if (value) session.values.set(name, value);
      else session.values.delete(name);
    }
  }),
}));
vi.mock('next/headers', () => ({ cookies: async () => session }));
vi.mock('@/lib/schemas/auth.schema', () => ({ loginSchema: {}, registerSchema: {} }));
vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
vi.mock('@/lib/return-intent', () => ({ normalizeReturnIntent: vi.fn() }));

import { logoutAction, restoreSessionAction } from './auth';

describe('logout recovery', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    session.values.clear();
  });

  it('clears the browser session when the Auth owner cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('owner unavailable')));
    session.values.set('accessToken', 'development-test-token');
    session.values.set('userAvatar', 'https://images.example.test/old-account.png');
    expect(await logoutAction()).toEqual({ success: true });
    for (const name of ['accessToken', 'refreshToken', 'userName', 'userUsername', 'userAvatar', 'userAvatarOwnerId', 'authPersistence']) {
      expect(session.set).toHaveBeenCalledWith(name, '', expect.objectContaining({ maxAge: 0 }));
    }
  });

  it('does not restore a cached avatar owned by another account', async () => {
    const payload = Buffer.from(JSON.stringify({
      userId: 'current-account', email: 'current@example.test', role: 'LEARNER', exp: Math.floor(Date.now() / 1000) + 600,
    })).toString('base64url');
    session.values.set('accessToken', `header.${payload}.signature`);
    session.values.set('userName', 'Current Account');
    session.values.set('userAvatar', 'https://images.example.test/previous-account.png');
    session.values.set('userAvatarOwnerId', 'previous-account');

    const result = await restoreSessionAction();

    expect(result.success).toBe(true);
    expect(result.user).toMatchObject({ id: 'current-account', avatar: null });
  });

  it('restores a cached avatar when the owner matches the current account', async () => {
    const payload = Buffer.from(JSON.stringify({
      userId: 'current-account', email: 'current@example.test', role: 'LEARNER', exp: Math.floor(Date.now() / 1000) + 600,
    })).toString('base64url');
    session.values.set('accessToken', `header.${payload}.signature`);
    session.values.set('userAvatar', 'https://images.example.test/current-account.png');
    session.values.set('userAvatarOwnerId', 'current-account');

    const result = await restoreSessionAction();

    expect(result.user).toMatchObject({ id: 'current-account', avatar: 'https://images.example.test/current-account.png' });
  });

  it('normalizes a still-valid legacy Instructor token to the Creator role', async () => {
    const payload = Buffer.from(JSON.stringify({
      userId: 'creator-account', email: 'creator@example.test', role: 'INSTRUCTOR', exp: Math.floor(Date.now() / 1000) + 600,
    })).toString('base64url');
    session.values.set('accessToken', `header.${payload}.signature`);

    const result = await restoreSessionAction();

    expect(result).toMatchObject({ success: true, user: { id: 'creator-account', role: 'CREATOR' } });
  });
});
