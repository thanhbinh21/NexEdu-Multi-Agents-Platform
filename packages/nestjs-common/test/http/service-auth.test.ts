import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { propagation, SpanKind, SpanStatusCode, trace, type Span } from '@opentelemetry/api';
import { callDependency, DependencyCallError } from '../../src/http/dependency-policy';
import {
  BoundedHttpError,
  createServiceAuthHeaders,
  createUserIntentProof,
  fetchBounded,
  resolveDependencyDeadline,
  childDeadlineAt,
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
  it('signs v2 deadlines, rejects expiry and tampering, and keeps v1 service and intent compatibility', () => {
    const bounded = { ...request, deadlineAtMs: now + 5_000 };
    const token = createServiceAuthHeaders(serviceKey, bounded, now)['x-service-auth']!;
    const [payload, signature] = token.split('.');
    const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString());
    expect(claims.v).toBe(2);
    expect(verifyServiceAuthToken(token, [serviceKey], request, now)?.deadlineAtMs).toBe(now + 5_000);
    expect(verifyServiceAuthToken(token, [serviceKey], request, now + 5_000)).toBeNull();
    const changed = Buffer.from(JSON.stringify({ ...claims, deadlineAtMs: now + 50_000 })).toString('base64url');
    expect(verifyServiceAuthToken(`${changed}.${signature}`, [serviceKey], request, now)).toBeNull();
    expect(verifyServiceAuthToken(createServiceAuthHeaders(serviceKey, request, now)['x-service-auth']!, [serviceKey], request, now)?.deadlineAtMs).toBeUndefined();
    const intent = createUserIntentProof(intentKey, { ...bounded, actorId: requestId, taskId: requestId }, now);
    expect(JSON.parse(Buffer.from(intent.split('.')[0]!, 'base64url').toString()).v).toBe(1);
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '1798000005000', null, undefined])('rejects malformed signed v2 deadline %s', (deadlineAtMs) => {
    const token = createServiceAuthHeaders(serviceKey, request, now)['x-service-auth']!;
    const claims = JSON.parse(Buffer.from(token.split('.')[0]!, 'base64url').toString());
    const payload = Buffer.from(JSON.stringify({ ...claims, v: 2, deadlineAtMs })).toString('base64url');
    const signature = createHmac('sha256', serviceKey.secret).update(payload).digest('base64url');
    expect(verifyServiceAuthToken(`${payload}.${signature}`, [serviceKey], request, now)).toBeNull();
  });

  it('never accepts deadline extensions, ignores malformed advisory, and reserves each child budget', () => {
    expect(resolveDependencyDeadline({ serverDeadlineAt: now + 10_000, verifiedDeadlineAtMs: now + 5_000, advisoryDeadline: new Date(now + 20_000).toISOString() })).toBe(now + 5_000);
    expect(resolveDependencyDeadline({ serverDeadlineAt: now + 10_000, advisoryDeadline: 'invalid' })).toBe(now + 10_000);
    expect(resolveDependencyDeadline({ serverDeadlineAt: now + 10_000, advisoryDeadline: '2026' })).toBe(now + 10_000);
    expect(resolveDependencyDeadline({ serverDeadlineAt: now + 10_000, advisoryDeadline: new Date(now + 1_000).toISOString() })).toBe(now + 1_000);
    const child = childDeadlineAt(now + 5_000, now + 10_000);
    expect(child).toBe(now + 4_750);
    expect(childDeadlineAt(child, now + 10_000)).toBe(now + 4_500);
  });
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

  it('classifies failed dispatch and body failure separately so only pre-result reads retry', async () => {
    let attempts = 0;
    vi.stubGlobal('fetch', async () => { if (++attempts === 1) throw new TypeError('private host and token'); return new Response('ok'); });
    const result = await callDependency({
      dependency: 'unit-transport-owner', capability: 'snapshot', operation: 'READ', deadlineAt: now + 5_000, now: () => now, random: () => 0,
      execute: () => fetchBounded('https://service.test/secret-path?token=private', {}, { deadlineAt: now + 5_000, maxResponseBytes: 10, now: () => now }),
    });
    expect(await result.text()).toBe('ok');
    expect(attempts).toBe(2);
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start(controller) { controller.error(new Error('private body failure')); } })));
    await expect(fetchBounded('https://service.test/read', {}, { deadlineAt: now + 5_000, maxResponseBytes: 10, now: () => now }))
      .rejects.toMatchObject({ code: 'TRANSPORT_ERROR', responseStarted: true, effect: 'UNKNOWN', message: 'TRANSPORT_ERROR' });
  });

  it('marks local rejection NOT_SENT but body deadline UNKNOWN', async () => {
    await expect(fetchBounded('https://service.test/read', {}, { deadlineAt: now, maxResponseBytes: 10, now: () => now }))
      .rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED', effect: 'NOT_SENT' });
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ pull() { return new Promise<void>(() => {}); } })));
    await expect(fetchBounded('https://service.test/read', {}, { deadlineAt: Date.now() + 10, maxResponseBytes: 10 }))
      .rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED', effect: 'UNKNOWN' });
  });

  it('preserves only allowlisted network codes without retaining raw transport exceptions', async () => {
    vi.stubGlobal('fetch', async () => { throw Object.assign(new Error('private connection details'), { cause: { code: 'ECONNRESET', token: 'private' } }); });
    const allowed = await fetchBounded('https://service.test/read', {}, { deadlineAt: now + 5_000, maxResponseBytes: 10, now: () => now }).catch((error) => error);
    expect(allowed).toMatchObject({ code: 'TRANSPORT_ERROR', cause: { code: 'ECONNRESET' } });
    expect(JSON.stringify(allowed)).not.toMatch(/private|token|details/u);
    vi.stubGlobal('fetch', async () => { throw Object.assign(new Error('private'), { cause: { code: 'private-host' } }); });
    const unknown = await fetchBounded('https://service.test/read', {}, { deadlineAt: now + 5_000, maxResponseBytes: 10, now: () => now }).catch((error) => error);
    expect(unknown.cause).toBeUndefined();
  });

  it('keeps the client span through body consumption and injects trace context without sensitive fields', async () => {
    const span = { setAttribute: vi.fn(), setStatus: vi.fn(), end: vi.fn(), recordException: vi.fn() };
    const start = vi.fn((_name, _options, callback) => callback(span as unknown as Span));
    vi.spyOn(trace, 'getTracer').mockReturnValue({ startActiveSpan: start } as never);
    vi.spyOn(propagation, 'inject').mockImplementation((_context, carrier, setter) => {
      setter!.set(carrier, 'traceparent', '00-11111111111111111111111111111111-2222222222222222-01');
      setter!.set(carrier, 'baggage', 'private-user=secret');
    });
    let finish!: () => void;
    let sentHeaders!: Headers;
    vi.stubGlobal('fetch', async (_input: string, init: RequestInit) => {
      sentHeaders = new Headers(init.headers);
      return new Response(new ReadableStream({ start(controller) { finish = () => { controller.enqueue(new TextEncoder().encode('ok')); controller.close(); }; } }));
    });
    const pending = fetchBounded('https://service.test/private-path?token=private', { method: 'POST', body: 'private body' }, {
      deadlineAt: now + 5_000, maxResponseBytes: 10, now: () => now, dependency: 'learning-service', capability: 'receipt',
    });
    await Promise.resolve();
    expect(span.end).not.toHaveBeenCalled();
    finish();
    expect(await (await pending).text()).toBe('ok');
    expect(start.mock.calls[0]![1]).toMatchObject({ kind: SpanKind.CLIENT, attributes: { 'http.request.method': 'POST', 'dependency.name': 'learning-service', 'dependency.capability': 'receipt' } });
    expect(sentHeaders.get('traceparent')).toBe('00-11111111111111111111111111111111-2222222222222222-01');
    expect(sentHeaders.get('baggage')).toBeNull();
    expect(span.end).toHaveBeenCalledOnce();
    expect(span.setAttribute).toHaveBeenCalledWith('http.response.status_code', 200);
    expect(JSON.stringify([start.mock.calls[0]?.slice(0, 2), span.setAttribute.mock.calls])).not.toMatch(/private|secret|token|service\.test/u);
    expect(span.recordException).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', async () => { throw new Error('private provider exception'); });
    await expect(fetchBounded('https://service.test/private', {}, { deadlineAt: now + 5_000, maxResponseBytes: 10, now: () => now }))
      .rejects.toBeInstanceOf(DependencyCallError);
    expect(span.setStatus).toHaveBeenLastCalledWith({ code: SpanStatusCode.ERROR });
    expect(span.setAttribute).toHaveBeenCalledWith('error.type', 'TRANSPORT_ERROR');
    expect(span.recordException).not.toHaveBeenCalled();
  });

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
