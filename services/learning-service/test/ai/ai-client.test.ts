import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken, serviceBodyHash, type ServiceAuthKey } from '@lms/nestjs-common';
import { AiProviderClient } from '../../src/modules/agent-owner/clients/ai-client.js';

const key: ServiceAuthKey = {
  keyId: 'learning-ai-test', issuer: 'learning-service', audience: 'ai-service', secret: 'test-service-auth-secret-0123456789abcdef',
  scopes: ['ai:capability:read', 'ai:capability:submit', 'ai:career:generate'],
  purposes: ['ai:capability:get', 'ai:capability:profile', 'ai:capability:submit'],
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('AiProviderClient', () => {
  it('looks up the same accepted request after a lost submit response without resubmitting', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const settled = {
      success: true, code: 200,
      data: { requestId: '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0', status: 'SETTLED', usage: { inputTokens: 3, outputTokens: 2 }, result: { text: '{"mentions":[]}', model: 'gemini-3.5-flash-lite', providerCalls: 1 }, expiresAt: new Date(Date.now() + 60_000).toISOString() },
      trace_id: 'trace-fixture',
    };
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error('connection reset after acceptance'))
      .mockResolvedValueOnce(new Response(JSON.stringify(settled), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const client = new AiProviderClient('learning-service');
    const input = { prompt: 'Redacted career source', schema: { type: 'object' } };
    const request = {
      requestId: '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0', purpose: 'career-intelligence' as const,
      resource: { kind: 'CAREER_PROFILE' as const, id: 'learner-1' },
      provenance: { source: 'LEARNING_FACADE' as const, requestId: '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0' },
      inputHash: serviceBodyHash(input), inputSchema: 'career-intelligence-v1', dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: 'career-gemini-free-reviewed-v1:route', profileVersion: 'career-intelligence-v1', accepted: true as const },
      input,
      options: { maxOutputTokens: 2000 }, deadlineAt: new Date(Date.now() + 15_000).toISOString(),
    };

    await expect(client.generateCapability(request, 'trace-fixture')).resolves.toMatchObject({ status: 'SETTLED', result: { model: 'gemini-3.5-flash-lite' } });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0]?.[0]).toBe('http://ai-service.test/internal/ai/capabilities/career-intelligence/requests');
    const [url, init] = fetcher.mock.calls[1]!;
    const path = '/internal/ai/capabilities/career-intelligence/requests/96d73db1-1c8d-4e91-8d77-b8f77a11c9d0';
    expect(url).toBe(`http://ai-service.test${path}`);
    const headers = new Headers(init?.headers);
    expect(headers.get('x-request-id')).toBe(request.requestId);
    expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [key], {
      method: 'GET', path, body: null, requestId: request.requestId, purpose: 'ai:capability:get',
    })).toMatchObject({ issuer: 'learning-service', requestId: request.requestId });
  });
});
