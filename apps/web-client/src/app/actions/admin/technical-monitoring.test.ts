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
    vi.stubEnv('MONITORING_MODE', 'off');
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

  it('reports configured off mode without probing or returning synthetic metrics', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(
      JSON.stringify({ status: 'success', data: { resultType: 'vector', result: [{ value: [1733480000, '1'] }] } }),
      { status: 200 },
    ));
    const enabled = await getAdminTechnicalMonitoringAction();
    expect(enabled.success).toBe(true);
    expect(fetchSpy).toHaveBeenCalled();

    fetchSpy.mockClear();
    vi.stubEnv('MONITORING_MODE', 'off');

    const res = await getAdminTechnicalMonitoringAction();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res).toMatchObject({
      success: true,
      code: 200,
      data: {
        mode: 'disabled',
        status: 'DISABLED',
        statusLabel: 'Đã tắt',
        summary: 'Giám sát kỹ thuật đang tắt theo cấu hình.',
        requestsPerMinute: null,
        p95LatencyMs: null,
        errorRatePct: null,
        activeServices: null,
        freshnessAt: null,
        staleSeconds: null,
        grafanaHref: null,
        grafanaReachable: null,
        prometheusReachable: null,
      },
    });
  });

  it('probes observability endpoints by default without requiring NEXEDU_MONITORING_MODE and reports UNKNOWN when unreachable', async () => {
    vi.stubEnv('NEXEDU_MONITORING_MODE', '');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));

    const res = await getAdminTechnicalMonitoringAction();

    expect(fetchSpy).toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      mode: 'observability',
      status: 'UNKNOWN',
      statusLabel: 'Chưa xác định',
      grafanaReachable: false,
      prometheusReachable: false,
      grafanaHref: 'http://127.0.0.1:3031/d/nexedu-foundation/nexedu-technical-monitoring',
    });
  });

  it('links to the same origin in production while probing the private Grafana service', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('MONITORING_MODE', 'full');
    vi.stubEnv('NEXEDU_GRAFANA_URL', 'http://grafana:3000');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error());
    const result = await getAdminTechnicalMonitoringAction();
    expect(result.data?.grafanaHref).toBe('/grafana/d/nexedu-foundation/nexedu-technical-monitoring');
    expect(fetchSpy).toHaveBeenCalledWith('http://grafana:3000/api/health', expect.anything());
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
