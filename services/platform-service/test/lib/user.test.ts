import { beforeEach, describe, expect, it, vi } from 'vitest';

const httpMocks = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => httpMocks);

import { getUserStatus } from '../../src/lib/user.js';

describe('getUserStatus', () => {
  const response = {
    ok: true,
    status: 200,
    json: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_SERVICE_URL = 'http://auth.test/';
    httpMocks.fetchWithTimeout.mockResolvedValue(response);
    response.json.mockResolvedValue({
      success: true,
      code: 200,
      data: { id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' },
    });
  });

  it('returns current identity details from a valid Auth response', async () => {
    await expect(getUserStatus('admin-123', 'trace-admin')).resolves.toEqual({
      ok: true,
      id: 'admin-123',
      role: 'ADMIN',
      status: 'ACTIVE',
    });
    expect(httpMocks.fetchWithTimeout).toHaveBeenCalledWith(
      'http://auth.test/internal/users/admin-123',
      expect.objectContaining({ headers: expect.any(Object) }),
      2000,
      'READ',
    );
  });

  it.each([
    ['mismatched ID', { id: 'different-user', role: 'ADMIN', status: 'ACTIVE' }],
    ['unknown role', { id: 'admin-123', role: 'OWNER', status: 'ACTIVE' }],
    ['unknown status', { id: 'admin-123', role: 'ADMIN', status: 'DELETED' }],
  ])('fails closed for a %s in Auth identity data', async (_caseName, data) => {
    response.json.mockResolvedValue({ success: true, code: 200, data });

    await expect(getUserStatus('admin-123')).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('fails closed when the response envelope code does not match HTTP status', async () => {
    response.json.mockResolvedValue({
      success: true,
      code: 201,
      data: { id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' },
    });

    await expect(getUserStatus('admin-123')).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('distinguishes a missing Auth account from an unavailable response', async () => {
    httpMocks.fetchWithTimeout.mockResolvedValue({ ok: false, status: 404 });

    await expect(getUserStatus('missing-user')).resolves.toEqual({ ok: false, reason: 'not-found' });
  });

  it('preserves an Auth permission denial as restricted account access', async () => {
    httpMocks.fetchWithTimeout.mockResolvedValue({ ok: false, status: 403 });

    await expect(getUserStatus('admin-123')).resolves.toEqual({ ok: false, reason: 'forbidden' });
  });
});
