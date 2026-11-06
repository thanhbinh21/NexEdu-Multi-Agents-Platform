import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  BoundedHttpError,
  createServiceAuthHeaders,
  createUserIntentProof,
  fetchBounded,
  parseServiceAuthKeys,
  parseUserIntentKeys,
  selectServiceAuthKey,
  serviceBodyHash,
  verifyServiceAuthToken,
  verifyUserIntentProof,
  type ServiceAuthKey,
  type ServiceAuthRequest,
  type UserIntentKey,
} from '../../src/http/service-auth';

const now = 1_798_000_000_000;
const requestId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';
const request: ServiceAuthRequest = {
  method: 'POST',
  path: '/internal/agent-owner/tasks',
  body: { requestId, taskId: '528253b1-4717-4ff3-b460-bf21c3f58a22', requestHash: 'a'.repeat(64) },
  requestId,
  purpose: 'agent-owner-admit',
};
const serviceKey: ServiceAuthKey = {
  keyId: 'learning-to-owner-v1', issuer: 'learning-service', audience: 'learning-service',
  secret: 'test-only-service-auth-secret-with-at-least-32-bytes',
};
const intentKey: UserIntentKey = {
  keyId: 'learning-user-intent-v1', issuer: 'learning-service', audience: 'learning-service',
  secret: 'test-only-user-intent-secret-with-at-least-32-bytes',
};

describe('service authentication signatures', () => {
  it('hashes the JSON wire shape with the same canonical rules as personalFingerprint', () => {
    const expected = createHash('sha256').update('{"a":1}').digest('hex');
    expect(serviceBodyHash({ a: 1, optional: undefined })).toBe(expected);
    expect(serviceBodyHash({ optional: undefined, a: 1 })).toBe(expected);
  });

  it('binds the caller token to method, path, canonical body, request id, purpose, audience, and expiry', () => {
    const headers = createServiceAuthHeaders(serviceKey, request, now);
    const reordered = { ...request, body: { requestHash: 'a'.repeat(64), taskId: request.body.taskId, requestId } };

    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], reordered, now)).toMatchObject({
      issuer: 'learning-service', audience: 'learning-service', requestId, purpose: 'agent-owner-admit',
    });
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], { ...request, method: 'GET' }, now)).toBeNull();
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], { ...request, path: '/other' }, now)).toBeNull();
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], { ...request, body: { taskId: 'forged' } }, now)).toBeNull();
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], { ...request, requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a22' }, now)).toBeNull();
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], { ...request, purpose: 'agent-owner-confirm' }, now)).toBeNull();
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [{ ...serviceKey, audience: 'course-service' }], request, now)).toBeNull();
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [serviceKey], request, now + 61_000)).toBeNull();
    const [payload, signature] = headers['x-service-auth']!.split('.');
    const tampered = `${payload}.${signature![0] === 'A' ? 'B' : 'A'}${signature!.slice(1)}`;
    expect(verifyServiceAuthToken(tampered, [serviceKey], request, now)).toBeNull();
  });

  it('accepts an overlapping configured key during rotation and rejects unconfigured keys', () => {
    const oldKey = { ...serviceKey, keyId: 'learning-to-owner-old' };
    const token = createServiceAuthHeaders(oldKey, request, now)['x-service-auth']!;

    expect(verifyServiceAuthToken(token, [serviceKey, oldKey], request, now)).not.toBeNull();
    expect(verifyServiceAuthToken(token, [serviceKey], request, now)).toBeNull();
  });

  it('loads only strict, uniquely keyed service and user-intent configuration', () => {
    const configured = { ...serviceKey, scopes: ['course:agent-public:read'], purposes: ['course-agent-snapshot'] };
    expect(parseServiceAuthKeys(JSON.stringify([configured]))).toEqual([configured]);
    expect(parseServiceAuthKeys(JSON.stringify([{ ...configured, scope: 'caller-selected' }]))).toEqual([]);
    expect(parseServiceAuthKeys(JSON.stringify([configured, configured]))).toEqual([]);
    expect(parseUserIntentKeys(JSON.stringify([intentKey]))).toEqual([intentKey]);
    expect(parseUserIntentKeys(JSON.stringify([{ ...intentKey, scope: 'caller-selected' }]))).toEqual([]);
  });

  it('selects only the configured outbound caller key with the required audience, scope, and purpose', () => {
    const matching = { ...serviceKey, keyId: 'ai-service', issuer: 'ai-service', audience: 'learning-service',
      scopes: ['agent-owner:readback'], purposes: ['agent-owner:readback'] };
    const course = { ...matching, keyId: 'course-service', issuer: 'course-service' };
    const raw = JSON.stringify([matching, course]);

    expect(selectServiceAuthKey(raw, 'ai-service', 'learning-service', 'agent-owner:readback', 'agent-owner:readback')).toEqual(matching);
    expect(selectServiceAuthKey(raw, 'course-service', 'learning-service', 'agent-owner:readback', 'agent-owner:readback')).toEqual(course);
    expect(selectServiceAuthKey(raw, 'ai-service', 'course-service', 'agent-owner:readback', 'agent-owner:readback')).toBeNull();
    expect(selectServiceAuthKey(raw, 'ai-service', 'learning-service', 'agent-owner:execute', 'agent-owner:readback')).toBeNull();
  });

  it('keeps explicit user intent signatures separate from the executor service credential', () => {
    const userIntent = { ...request, actorId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', taskId: '528253b1-4717-4ff3-b460-bf21c3f58a22' };
    const proof = createUserIntentProof(intentKey, userIntent, now);

    expect(verifyUserIntentProof(proof, [intentKey], userIntent, now)).toMatchObject({
      actorId: userIntent.actorId, taskId: userIntent.taskId, requestId, issuer: 'learning-service',
    });
    expect(verifyUserIntentProof(proof, [serviceKey], userIntent, now)).toBeNull();
    expect(verifyUserIntentProof(proof, [intentKey], { ...userIntent, taskId: requestId }, now)).toBeNull();
  });
});

describe('fetchBounded', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stops while streaming a response once the byte budget is exceeded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('123')); controller.enqueue(new TextEncoder().encode('45')); controller.close(); },
    }), { status: 200 })));

    await expect(fetchBounded('https://service.test/read', {}, { deadlineAt: now + 1_000, maxResponseBytes: 4, now: () => now }))
      .rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE', httpStatus: 200 });
  });

  it('does not send a request after its remaining deadline is exhausted', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(fetchBounded('https://service.test/read', {}, { deadlineAt: now, maxResponseBytes: 10, now: () => now }))
      .rejects.toBeInstanceOf(BoundedHttpError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('aborts a response stream when the remaining deadline expires', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({ pull() { return new Promise<void>(() => {}); } }))));

    await expect(fetchBounded('https://service.test/read', {}, { deadlineAt: Date.now() + 20, maxResponseBytes: 10 }))
      .rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED' });
  });

  it('does not send a body whose byte budget is exceeded', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(fetchBounded('https://service.test/write', { method: 'POST', body: '12345' }, {
      deadlineAt: Date.now() + 1_000, maxRequestBytes: 4, maxResponseBytes: 10,
    })).rejects.toMatchObject({ code: 'REQUEST_TOO_LARGE' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects Request inputs whose prebuilt body would bypass the request byte budget', async () => {
    const fetch = vi.fn(async () => new Response('ok'));
    vi.stubGlobal('fetch', fetch);
    const input = new Request('https://service.test/write', { method: 'POST', body: 'unmeasured body' });

    await expect(fetchBounded(input as unknown as URL, {}, {
      deadlineAt: Date.now() + 1_000, maxRequestBytes: 1, maxResponseBytes: 10,
    })).rejects.toThrow('REQUEST_INPUT_UNSUPPORTED');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('forces redirect errors even when the caller requests following redirects', async () => {
    let forwardedInit: RequestInit | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_input, init: RequestInit) => {
      forwardedInit = init;
      return new Response('ok');
    }));

    await fetchBounded('https://service.test/read', {
      headers: { 'x-service-auth': 'signed-token', 'x-service-intent': 'signed-intent' }, redirect: 'follow',
    }, { deadlineAt: now + 1_000, maxResponseBytes: 10, now: () => now });

    expect(forwardedInit?.redirect).toBe('error');
    expect(new Headers(forwardedInit?.headers).get('x-service-auth')).toBe('signed-token');
    expect(new Headers(forwardedInit?.headers).get('x-service-intent')).toBe('signed-intent');
  });

  it('forwards the remaining absolute deadline to the next service', async () => {
    let forwarded = '';
    vi.stubGlobal('fetch', vi.fn(async (_input, init: RequestInit) => {
      forwarded = new Headers(init.headers).get('x-request-deadline') || '';
      return new Response('ok');
    }));
    const deadlineAt = now + 90_000;

    await fetchBounded('https://service.test/read', {}, { deadlineAt, maxResponseBytes: 10, now: () => now });

    expect(forwarded).toBe(new Date(deadlineAt).toISOString());
  });

  it('propagates caller abort while consuming a streamed response body', async () => {
    const caller = new AbortController();
    let bodyStarted!: () => void;
    const started = new Promise<void>((resolve) => { bodyStarted = resolve; });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({
      pull(controller) {
        bodyStarted();
        return new Promise<void>(() => {});
      },
      cancel() {},
    }))));

    const pending = fetchBounded('https://service.test/read', { signal: caller.signal }, {
      deadlineAt: now + 10_000, maxResponseBytes: 10, now: () => now,
    });
    await started;
    caller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
  });
});
