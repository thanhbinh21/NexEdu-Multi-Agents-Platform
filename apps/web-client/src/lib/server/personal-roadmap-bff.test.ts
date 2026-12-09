import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { callApi } from '@/lib/server/api-client';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from './personal-roadmap-bff';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
const origin = 'http://localhost:3000';
const request = (headers: Record<string, string>, body = '{}') => new NextRequest(`${origin}/api/my-roadmaps`, { method: 'POST', headers, body });
const validHeaders = { Origin: origin, 'Content-Type': 'application/json' };

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllEnvs());

describe('My Roadmap browser mutation boundary', () => {
  it('checks the configured public origin behind HTTPS termination without trusting client forwarded headers', () => {
    vi.stubEnv('APP_ORIGIN', 'https://nexedu.click');
    const proxyRequest = (origin?: string, site = 'same-origin') => new NextRequest('https://0.0.0.0:3000/api/my-roadmaps', {
      method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}),
        'sec-fetch-site': site, 'x-forwarded-host': 'foreign.example', 'x-forwarded-proto': 'http' }, body: '{}',
    });
    expect(validatePersonalMutation(proxyRequest('https://nexedu.click'))).toBeNull();
    for (const value of [undefined, 'http://nexedu.click', 'https://foreign.example', 'https://0.0.0.0:3000']) {
      expect(validatePersonalMutation(proxyRequest(value))?.status).toBe(403);
    }
    expect(validatePersonalMutation(proxyRequest('https://nexedu.click', 'cross-site'))?.status).toBe(403);
  });
  it('rejects missing, foreign and cross-site origins before proxying any mutation', () => {
    for (const headers of [
      { 'Content-Type': 'application/json' },
      { ...validHeaders, Origin: 'https://foreign.example' },
      { ...validHeaders, 'Sec-Fetch-Site': 'cross-site' },
    ]) expect(validatePersonalMutation(request(headers))?.status).toBe(403);
    expect(callApi).not.toHaveBeenCalled();
    const forbidden = validatePersonalMutation(request({ ...validHeaders, Origin: 'https://foreign.example' }));
    expect(forbidden?.headers.get('cache-control')).toBe('no-store, private');
    expect(validatePersonalMutation(request(validHeaders))).toBeNull();
    expect(validatePersonalMutation(request({ ...validHeaders, 'Content-Type': 'text/plain' }))?.status).toBe(400);
  });

  it('enforces actual streamed bytes even when Content-Length is absent or understated', async () => {
    const body = JSON.stringify({ title: 'á'.repeat(270_000) });
    for (const headers of [validHeaders, { ...validHeaders, 'Content-Length': '2' }]) {
      const result = await readPersonalJson(request(headers, body));
      expect('response' in result && result.response.status).toBe(413);
    }
    expect(callApi).not.toHaveBeenCalled();
    const small = await readPersonalJson<{ title: string }>(request(validHeaders, '{"title":"Lộ trình"}'));
    expect(small).toEqual({ data: { title: 'Lộ trình' } });
    const invalid = await readPersonalJson(request(validHeaders, '{'));
    expect('response' in invalid && invalid.response.status).toBe(400);
  });

  it('supports the smaller career-intelligence JSON body cap', async () => {
    const result = await readPersonalJson(request(validHeaders, JSON.stringify({ text: 'x'.repeat(140_000) })), 128 * 1024);
    expect('response' in result && result.response.status).toBe(413);
  });

  it.each([undefined, 45_000])('forwards the expected actor and timeout %s while preserving the private envelope/status', async (timeoutMs) => {
    const response = { success: false, code: 503, message: 'Dependency unavailable', data: null, trace_id: 'development-trace' };
    vi.mocked(callApi).mockResolvedValue(response);
    const result = await proxyPersonalApi(request({ ...validHeaders, 'x-expected-user-id': 'actor-a' }), '/learning/api/my-roadmaps', 'POST', { mode: 'BLANK' }, timeoutMs);
    expect(callApi).toHaveBeenCalledWith('/learning/api/my-roadmaps', { method: 'POST', body: '{"mode":"BLANK"}' }, true, undefined, 'actor-a', timeoutMs);
    expect(result.status).toBe(503);
    expect(result.headers.get('cache-control')).toBe('no-store, private');
    expect(result.headers.get('vary')).toContain('Cookie');
    expect(await result.json()).toEqual(response);
  });
});
