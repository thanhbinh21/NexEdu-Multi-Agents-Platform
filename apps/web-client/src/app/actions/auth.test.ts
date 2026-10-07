import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  get: vi.fn(() => ({ value: 'development-test-token' })),
  set: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => session }));
vi.mock('@/lib/schemas/auth.schema', () => ({ loginSchema: {}, registerSchema: {} }));
vi.mock('@/lib/api-client', () => ({ callApi: vi.fn() }));
vi.mock('@/lib/return-intent', () => ({ normalizeReturnIntent: vi.fn() }));

import { logoutAction } from './auth';

describe('logout recovery', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

  it('clears the browser session when the Auth owner cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('owner unavailable')));
    expect(await logoutAction()).toEqual({ success: true });
    for (const name of ['accessToken', 'refreshToken', 'userName', 'userUsername', 'userAvatar', 'authPersistence']) {
      expect(session.set).toHaveBeenCalledWith(name, '', expect.objectContaining({ maxAge: 0 }));
    }
  });
});
