import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { defer, firstValueFrom } from 'rxjs';
import { verifyServiceAuthToken, serviceBodyHash, type ServiceAuthKey } from '../../src/http/service-auth';
import { AiProviderClient } from '../../src/http/ai-provider-client';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '../../src/lifecycle/drain';

const key: ServiceAuthKey = {
  keyId: 'learning-ai-test', issuer: 'learning-service', audience: 'ai-service', secret: 'test-service-auth-secret-0123456789abcdef',
  scopes: ['ai:capability:read', 'ai:capability:submit', 'ai:career:generate'],
  purposes: ['ai:capability:get', 'ai:capability:profile', 'ai:capability:submit'],
};
const request = {
  requestId: '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0', purpose: 'career-intelligence' as const,
  resource: { kind: 'CAREER_PROFILE' as const, id: 'learner-1' },
  provenance: { source: 'LEARNING_FACADE' as const, requestId: '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0' },
  inputSchema: 'career-intelligence-v1', dataPolicy: 'GENERAL' as const,
  consent: { termsVersion: 'career-gemini-free-reviewed-v1:route', profileVersion: 'career-intelligence-v1', accepted: true as const },
  input: { prompt: 'Redacted career source', schema: { type: 'object' } },
  options: { maxOutputTokens: 2000 }, deadlineAt: new Date(Date.now() + 15_000).toISOString(),
  inputHash: serviceBodyHash({ prompt: 'Redacted career source', schema: { type: 'object' } }),
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('AiProviderClient', () => {
  it('signs the trusted parent deadline and shortens the accepted request body', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    const courseKey = { ...key, keyId: 'course-ai-test', issuer: 'course-service' };
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([courseKey]));
    const bodyRequest = { ...request, deadlineAt: new Date(1_180_000).toISOString() };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      success: true, code: 200,
      data: { requestId: bodyRequest.requestId, status: 'SETTLED', usage: { inputTokens: 3, outputTokens: 2 },
        result: { text: '{"mentions":[]}', model: 'gemini-3.5-flash-lite', providerCalls: 1 },
        expiresAt: new Date(1_200_000).toISOString() }, trace_id: 'trace-fixture',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const tracker = new DrainTracker();
    const req = Object.assign(new EventEmitter(), { path: '/api/creator/courses/course-1/metadata-assistance/proposals', method: 'POST', headers: {}, aborted: false });
    const res = Object.assign(new EventEmitter(), { writableFinished: false });
    const execution = { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) } as any;
    createDrainMiddleware(tracker)(req as any, res as any, vi.fn());
    const result = await firstValueFrom(new DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(() => new AiProviderClient('course-service').generateCapability(bodyRequest, 'trace-fixture')),
    }));
    expect(result).toMatchObject({ status: 'SETTLED' });
    const [url, init] = fetcher.mock.calls[0]!;
    const postPath = '/internal/ai/capabilities/career-intelligence/requests';
    expect(url).toBe(`http://ai-service.test${postPath}`);
    const submitted = JSON.parse(String(init?.body));
    const deadlineAtMs = 1_119_750;
    expect(submitted.deadlineAt).toBe(new Date(deadlineAtMs).toISOString());
    expect(new Headers(init?.headers).get('x-request-deadline')).toBe(new Date(deadlineAtMs).toISOString());
    expect(verifyServiceAuthToken(new Headers(init?.headers).get('x-service-auth') ?? '', [courseKey], {
      method: 'POST', path: postPath, body: submitted, requestId: bodyRequest.requestId,
      purpose: 'ai:capability:submit', nowMs: 1_000_000,
    })).toMatchObject({ deadlineAtMs });
    res.emit('finish');
  });

  it('propagates caller disconnect to the signed AI write without a follow-up status request', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    let signal: AbortSignal | undefined;
    const fetcher = vi.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      signal = init?.signal as AbortSignal;
      signal.addEventListener('abort', () => reject(new Error('socket closed')), { once: true });
    }));
    vi.stubGlobal('fetch', fetcher);
    const tracker = new DrainTracker();
    const req = Object.assign(new EventEmitter(), { path: '/api/creator/courses/course-1/metadata-assistance/proposals', method: 'POST', headers: {}, aborted: false });
    const res = Object.assign(new EventEmitter(), { writableFinished: false });
    const execution = { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) } as any;
    createDrainMiddleware(tracker)(req as any, res as any, vi.fn());
    const result = firstValueFrom(new DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(() => new AiProviderClient('learning-service').generateCapability(request, 'trace-fixture')),
    })).catch((error: unknown) => error);
    while (!signal) await Promise.resolve();
    res.emit('close');
    await expect(result).resolves.toMatchObject({ code: 'AI_SERVICE_UNAVAILABLE' });
    expect(signal?.aborted).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('looks up the same accepted request after a lost submit response without resubmitting', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const settled = {
      success: true, code: 200,
      data: { requestId: request.requestId, status: 'SETTLED', usage: { inputTokens: 3, outputTokens: 2 }, result: { text: '{"mentions":[]}', model: 'gemini-3.5-flash-lite', providerCalls: 1 }, expiresAt: new Date(Date.now() + 60_000).toISOString() },
      trace_id: 'trace-fixture',
    };
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error('connection reset after acceptance'))
      .mockResolvedValueOnce(new Response(JSON.stringify(settled), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const client = new AiProviderClient('learning-service');

    await expect(client.generateCapability(request, 'trace-fixture')).resolves.toMatchObject({ status: 'SETTLED', result: { model: 'gemini-3.5-flash-lite' } });

    expect(fetcher).toHaveBeenCalledTimes(2);
    const [postUrl, postInit] = fetcher.mock.calls[0]!;
    const postPath = '/internal/ai/capabilities/career-intelligence/requests';
    expect(postUrl).toBe(`http://ai-service.test${postPath}`);
    const submitted = JSON.parse(String(postInit?.body));
    expect(submitted).toMatchObject({ requestId: request.requestId, purpose: 'career-intelligence', inputHash: request.inputHash });
    const postHeaders = new Headers(postInit?.headers);
    expect(verifyServiceAuthToken(postHeaders.get('x-service-auth') ?? '', [key], {
      method: 'POST', path: postPath, body: submitted, requestId: request.requestId, purpose: 'ai:capability:submit',
    })).toMatchObject({ issuer: 'learning-service', requestId: request.requestId });

    const [getUrl, getInit] = fetcher.mock.calls[1]!;
    const getPath = `/internal/ai/capabilities/career-intelligence/requests/${request.requestId}`;
    expect(getUrl).toBe(`http://ai-service.test${getPath}`);
    const getHeaders = new Headers(getInit?.headers);
    expect(getHeaders.get('x-request-id')).toBe(request.requestId);
    expect(verifyServiceAuthToken(getHeaders.get('x-service-auth') ?? '', [key], {
      method: 'GET', path: getPath, body: null, requestId: request.requestId, purpose: 'ai:capability:get',
    })).toMatchObject({ issuer: 'learning-service', requestId: request.requestId });
  });

  it.each([undefined, false, true])('reads the signed capability profile with routing flag %s and exposes no credentials', async (agentRoutingEnabled) => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      success: true, code: 200,
      data: { capability: 'career-intelligence', configured: true, enabled: true, featureEnabled: false, provider: 'gemini', model: 'gemini-3.5-flash-lite', routeVersion: 'route-v1', profileVersion: 'career-intelligence-v1', termsVersion: 'career-gemini-free-reviewed-v1:route-v1', disclosure: 'Review the source before sharing.', maxOutputTokens: 2000, agentRoutingEnabled },
      trace_id: 'trace-fixture',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const client = new AiProviderClient('learning-service');

    await expect(client.getCapabilityProfile('career-intelligence', 'trace-fixture')).resolves.toMatchObject({
      configured: true, enabled: true, featureEnabled: false, model: 'gemini-3.5-flash-lite', profileVersion: 'career-intelligence-v1',
    });

    const [url, init] = fetcher.mock.calls[0]!;
    const path = '/internal/ai/capability-profiles/career-intelligence';
    expect(url).toBe(`http://ai-service.test${path}`);
    const requestId = new Headers(init?.headers).get('x-request-id')!;
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(verifyServiceAuthToken(new Headers(init?.headers).get('x-service-auth') ?? '', [key], {
      method: 'GET', path, body: null, requestId, purpose: 'ai:capability:profile',
    })).toMatchObject({ issuer: 'learning-service', requestId });
    expect(JSON.stringify(await new Response(JSON.stringify({ success: true, data: { model: 'gemini-3.5-flash-lite' } })).json())).not.toMatch(/key|secret|api.?url/iu);
  });

  it('parses only the numeric HTTP code and allowlisted business reason from error envelopes', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: false, code: 409, message: 'Internal service details are not forwarded.',
      data: { reason: 'INTEGRITY_FAILURE' }, trace_id: 'trace-fixture',
    }), { status: 409, headers: { 'content-type': 'application/json' } })));
    const client = new AiProviderClient('learning-service');

    await expect(client.generateCapability(request)).rejects.toMatchObject({
      code: 'AI_REQUEST_REJECTED', httpStatus: 409, reason: 'INTEGRITY_FAILURE',
    });
  });

  it('accepts an explicitly disabled profile with a zero output budget', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([{ ...key, scopes: [...key.scopes, 'ai:draft-assistance:generate'] }]));
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      success: true, code: 200,
      data: { capability: 'draft-assistance', configured: false, enabled: false, provider: 'disabled', model: null, routeVersion: null, profileVersion: 'draft-assistance-off-v1', termsVersion: null, disclosure: 'Draft assistance is disabled.', maxOutputTokens: 0 },
      trace_id: 'trace-fixture',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const client = new AiProviderClient('learning-service');

    await expect(client.getCapabilityProfile('draft-assistance')).resolves.toMatchObject({
      capability: 'draft-assistance', enabled: false, configured: false, maxOutputTokens: 0,
    });
  });

  it('rejects an input hash mismatch before sending a capability request', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const client = new AiProviderClient('learning-service');

    await expect(client.generateCapability({ ...request, inputHash: 'b'.repeat(64) })).rejects.toMatchObject({ code: 'AI_REQUEST_INVALID' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not hide a central request-ID conflict by reading and returning an older result', async () => {
    vi.stubEnv('AI_SERVICE_URL', 'http://ai-service.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      success: false,
      code: 409,
      message: 'Request identity conflict',
      data: null,
      trace_id: 'trace-fixture',
    }), { status: 409, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const client = new AiProviderClient('learning-service');

    await expect(client.generateCapability(request)).rejects.toMatchObject({ code: 'AI_REQUEST_REJECTED', httpStatus: 409 });
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
