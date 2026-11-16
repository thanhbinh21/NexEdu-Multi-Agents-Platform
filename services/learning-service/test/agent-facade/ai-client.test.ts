import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInternalToken } from '@lms/nestjs-common';
import { DEFAULT_AGENT_ERROR_MESSAGE } from '@lms/types';
import { AgentAiClient } from '../../src/modules/agent-owner/clients/ai-service-client.js';

describe('AgentAiClient internal authentication', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('sends scoped service authorization and the required internal caller proof', async () => {
    const serviceKey = 'unit-service-auth-key-for-signature-tests-only';
    const internalSecret = 'unit-internal-secret-for-scoped-header-test';
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ keyId: 'test-key', issuer: 'learning-service', audience: 'ai-service',
      secret: serviceKey, scopes: ['ai:operator:use'], purposes: ['ai:operator:use'] }]));
    vi.stubEnv('INTERNAL_SERVICE_SECRET', internalSecret);
    const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, data: { available: true } }), {
      status: 200, headers: { 'content-type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetch);

    const client = new AgentAiClient('http://ai.test');
    await client.request({ method: 'POST', path: '/internal/learning-operator/tasks/admission',
      requestId: '33333333-3333-4333-8333-333333333333', purpose: 'ai:operator:use', scope: 'ai:operator:use',
      body: { input: {} }, actor: { userId: '11111111-1111-4111-8111-111111111111', userRole: 'learner', traceId: 'trace-test' } });

    const headers = new Headers(fetch.mock.calls[0]?.[1]?.headers);
    expect(headers.get('x-internal-call')).toBe('learning-service');
    expect(headers.get('x-internal-secret')).toBe(internalSecret);
    expect(headers.get('x-internal-token')).toBe(createInternalToken('learning-service', internalSecret));
  });

  it.each([
    ['CONSENT_STALE', 409, 'Database connection failed to ep-red-resonance', 'CONSENT_STALE', 'Thông tin đồng ý AI đã thay đổi. Vui lòng tải lại trước khi tiếp tục.'],
    ['INTERNAL_DB_ERROR', 503, 'Database connection failed to ep-red-resonance', 'UNAVAILABLE', 'Trợ lý đang tạm bận. Bạn có thể thử lại sau hoặc tiếp tục học trên lộ trình.'],
    [{ toString: null }, 503, 'Database connection failed to ep-red-resonance', 'UNAVAILABLE', DEFAULT_AGENT_ERROR_MESSAGE],
  ])('keeps only an allowlisted reason and its approved message for upstream %s', async (reason, status, message, expectedReason, expectedMessage) => {
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ keyId: 'test-key', issuer: 'learning-service', audience: 'ai-service',
      secret: 'unit-service-auth-key-for-signature-tests-only', scopes: ['ai:operator:use'], purposes: ['ai:operator:use'] }]));
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'unit-internal-secret-for-scoped-header-test');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: false, code: status, message, data: { reason }, trace_id: 'trace-upstream',
    }), { status, headers: { 'content-type': 'application/json' } })));

    const client = new AgentAiClient('http://ai.test');
    await expect(client.request({ method: 'GET', path: '/internal/learning-operator/capabilities',
      requestId: '33333333-3333-4333-8333-333333333333', purpose: 'ai:operator:use', scope: 'ai:operator:use',
      actor: { userId: '11111111-1111-4111-8111-111111111111', userRole: 'learner', traceId: 'trace-test' } }))
      .rejects.toMatchObject({ code: expectedReason, statusCode: status, message: expectedMessage });
  });
});
