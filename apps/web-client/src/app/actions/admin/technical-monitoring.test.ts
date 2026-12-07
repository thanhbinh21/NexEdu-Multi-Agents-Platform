import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sessionMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/admin-server-session', () => ({
  getServerAdminSession: sessionMock,
}));

import {
  clearTechnicalMonitoringCache,
  getAdminTechnicalMonitoringAction,
} from './technical-monitoring';

describe('getAdminTechnicalMonitoringAction', () => {
  beforeEach(async () => {
    await clearTechnicalMonitoringCache();
    vi.clearAllMocks();
    sessionMock.mockResolvedValue({
      status: 'authenticated',
      sessionRevision: 'rev-1',
      user: {
        id: 'admin-1',
        email: 'admin@nexedu.local',
        name: 'Admin',
        username: 'admin',
        avatar: null,
        role: 'ADMIN',
      },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('enforces current ADMIN authorization before reading cache or probing', async () => {
    vi.stubEnv('NEXEDU_MONITORING_MODE', 'observability');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    sessionMock.mockResolvedValueOnce({ status: 'forbidden' });
    const forbidden = await getAdminTechnicalMonitoringAction();
    expect(forbidden).toMatchObject({ success: false, code: 403, data: null });
    expect(fetchSpy).not.toHaveBeenCalled();

    sessionMock.mockResolvedValueOnce({ status: 'unauthenticated' });
    const unauth = await getAdminTechnicalMonitoringAction();
    expect(unauth).toMatchObject({ success: false, code: 401, data: null });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns Disabled with zero network probes in development mode', async () => {
    vi.stubEnv('NEXEDU_MONITORING_MODE', 'development');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await getAdminTechnicalMonitoringAction();

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      mode: 'development',
      status: 'DISABLED',
      statusLabel: 'Disabled',
      requestsPerMinute: null,
      p95LatencyMs: null,
      errorRatePct: null,
      grafanaHref: null,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fails safe to Unknown with zero probes when launch intent env is missing', async () => {
    vi.stubEnv('NEXEDU_MONITORING_MODE', '');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await getAdminTechnicalMonitoringAction();

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      mode: 'unknown',
      status: 'UNKNOWN',
      statusLabel: 'Chưa xác định',
      grafanaHref: null,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('blocks non-loopback SSRF overrides and rejects redirects or oversized payloads', async () => {
    vi.stubEnv('NEXEDU_MONITORING_MODE', 'observability');
    vi.stubEnv('NEXEDU_PROMETHEUS_URL', 'http://169.254.169.254/latest/meta-data');
    vi.stubEnv('NEXEDU_GRAFANA_URL', 'https://evil.example.com');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      expect(url).toMatch(/^http:\/\/127\.0\.0\.1:(3031|9090)\//);
      expect(init?.redirect).toBe('error');
      if (url.includes(':3031/api/health')) {
        return new Response(JSON.stringify({ database: 'ok' }), { status: 200 });
      }
      if (url.includes('up%7Bjob%3D%22nexedu-otel%22%7D')) {
        return new Response(JSON.stringify({
          status: 'success',
          data: { resultType: 'vector', result: [{ value: [1733480000, '1'] }] },
        }), { status: 200 });
      }
      // Oversized payload > 64 KiB must be rejected safely
      if (url.includes('http_server_active_requests') || url.includes('nexedu_service_process_heartbeat')) {
        return new Response('x'.repeat(70 * 1024), { status: 200 });
      }
      return new Response(JSON.stringify({
        status: 'success',
        data: { resultType: 'vector', result: [{ value: [1733480000, '12.34'] }] },
      }), { status: 200 });
    });

    const res = await getAdminTechnicalMonitoringAction();

    expect(fetchSpy).toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      mode: 'observability',
      status: 'OPERATIONAL',
      statusLabel: 'Hoạt động',
      activeServices: null,
      grafanaHref: 'http://127.0.0.1:3031/d/nexedu-foundation/nexedu-technical-monitoring',
    });
    expect(JSON.stringify(res.data)).not.toContain('169.254.169.254');
    expect(JSON.stringify(res.data)).not.toContain('evil.example.com');
  });

  it('re-verifies admin session even when sanitized snapshot cache is warm', async () => {
    vi.stubEnv('NEXEDU_MONITORING_MODE', 'observability');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 'success', data: { resultType: 'vector', result: [{ value: [1733480000, '1'] }] } }), { status: 200 }),
    );

    const first = await getAdminTechnicalMonitoringAction();
    expect(first.success).toBe(true);
    expect(fetchSpy).toHaveBeenCalled();

    fetchSpy.mockClear();
    const second = await getAdminTechnicalMonitoringAction();
    expect(second.success).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Role downgrade must block even with warm cache
    sessionMock.mockResolvedValueOnce({ status: 'forbidden' });
    const blocked = await getAdminTechnicalMonitoringAction();
    expect(blocked).toMatchObject({ success: false, code: 403, data: null });
  });
});
