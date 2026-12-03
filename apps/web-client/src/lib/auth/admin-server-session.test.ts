import { afterEach, describe, expect, it, vi } from 'vitest';

const mockCallApi = vi.hoisted(() => vi.fn());

vi.mock('@/lib/server/api-client', () => ({
  callApi: mockCallApi,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, set: vi.fn() }),
}));

import { getAdminLoginRedirect, getServerAdminSession } from './admin-server-session';

afterEach(() => {
  vi.clearAllMocks();
});

describe('getServerAdminSession', () => {
  it('returns unauthenticated when auth session returns 401', async () => {
    mockCallApi.mockResolvedValue({
      success: false,
      code: 401,
      message: 'Unauthorized',
      data: null,
      trace_id: 't-1',
    });

    await expect(getServerAdminSession()).resolves.toEqual({ status: 'unauthenticated' });
  });

  it('returns forbidden when auth session returns 403', async () => {
    mockCallApi.mockResolvedValue({
      success: false,
      code: 403,
      message: 'Forbidden',
      data: null,
      trace_id: 't-2',
    });

    await expect(getServerAdminSession()).resolves.toEqual({ status: 'forbidden' });
  });

  it('returns forbidden when authenticated user is LEARNER or CREATOR', async () => {
    mockCallApi.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      data: {
        sessionRevision: 'rev-1',
        user: {
          id: 'user-1',
          email: 'learner@example.com',
          name: 'Learner',
          role: 'LEARNER',
        },
      },
      trace_id: 't-3',
    });

    await expect(getServerAdminSession()).resolves.toEqual({ status: 'forbidden' });
  });

  it('returns unavailable when auth service fails with 503', async () => {
    mockCallApi.mockResolvedValue({
      success: false,
      code: 503,
      message: 'Unavailable',
      data: null,
      trace_id: 't-4',
    });

    await expect(getServerAdminSession()).resolves.toEqual({ status: 'unavailable' });
  });

  it('returns authenticated for an active ADMIN session', async () => {
    mockCallApi.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      data: {
        sessionRevision: 'rev-admin-1',
        user: {
          id: 'admin-1',
          email: 'admin@nexedu.local',
          name: 'NexEdu Admin',
          username: 'admin',
          avatar: null,
          role: 'admin',
        },
      },
      trace_id: 't-5',
    });

    await expect(getServerAdminSession()).resolves.toEqual({
      status: 'authenticated',
      sessionRevision: 'rev-admin-1',
      user: {
        id: 'admin-1',
        email: 'admin@nexedu.local',
        name: 'NexEdu Admin',
        username: 'admin',
        avatar: null,
        role: 'ADMIN',
      },
    });
  });
});

describe('getAdminLoginRedirect', () => {
  it('preserves valid internal /admin paths', () => {
    expect(getAdminLoginRedirect('/admin/orders?status=PENDING')).toBe(
      '/login?returnTo=%2Fadmin%2Forders%3Fstatus%3DPENDING',
    );
  });

  it('rejects external or non-admin redirect targets and falls back to /admin', () => {
    expect(getAdminLoginRedirect('https://evil.example/phish')).toBe('/login?returnTo=%2Fadmin');
    expect(getAdminLoginRedirect('//evil.example')).toBe('/login?returnTo=%2Fadmin');
    expect(getAdminLoginRedirect('/dashboard')).toBe('/login?returnTo=%2Fadmin');
  });
});
