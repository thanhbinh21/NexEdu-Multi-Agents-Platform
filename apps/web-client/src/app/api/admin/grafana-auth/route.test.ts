import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const session = vi.hoisted(() => vi.fn());
const cookie = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/admin-server-session', () => ({ getServerAdminSession: session }));
vi.mock('@/lib/auth/server-session', () => ({ readAuthCookie: cookie }));

describe('Grafana forward authentication', () => {
  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it.each([
    ['unauthenticated', 401], ['needs_refresh', 401], ['forbidden', 403], ['unavailable', 503],
  ])('blocks %s without passing an identity', async (status, code) => {
    vi.stubEnv('MONITORING_MODE', 'full');
    cookie.mockResolvedValue('student');
    session.mockResolvedValue({ status });
    const response = await GET();
    expect(response.status).toBe(code);
    expect(response.headers.has('X-Webauth-User')).toBe(false);
  });

  it('checks concurrent requests once per token and rechecks after completion', async () => {
    vi.stubEnv('MONITORING_MODE', 'full');
    cookie.mockResolvedValueOnce('a').mockResolvedValueOnce('a').mockResolvedValue('b');
    session.mockResolvedValueOnce({ status: 'authenticated', user: { id: 'admin-1' } })
      .mockResolvedValue({ status: 'forbidden' });
    const [a, asset, b] = await Promise.all([GET(), GET(), GET()]);
    expect(a.status).toBe(204);
    expect(a.headers.get('X-Webauth-User')).toBe('nexedu-admin-1');
    expect(a.headers.get('Cache-Control')).toContain('no-store');
    expect(asset.status).toBe(204);
    expect(b.status).toBe(403);
    cookie.mockResolvedValue('a');
    expect((await GET()).status).toBe(403);
    expect(session).toHaveBeenCalledTimes(3);
  });

  it('denies missing cookies or disabled monitoring', async () => {
    vi.stubEnv('MONITORING_MODE', 'full');
    expect((await GET()).status).toBe(401);
    vi.stubEnv('MONITORING_MODE', 'off');
    expect((await GET()).status).toBe(404);
    expect(session).not.toHaveBeenCalled();
  });
});
