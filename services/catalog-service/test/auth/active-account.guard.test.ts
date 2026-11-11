import { HttpException, type ExecutionContext } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { EventEmitter } from 'node:events';

function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function accountResponse(status: string, id = 'creator-1', code = 200): Response {
  return new Response(JSON.stringify({ success: true, code, data: { id, role: 'CREATOR', status } }), { status: 200 });
}

describe('Course ActiveAccountGuard', () => {
  let guard: ActiveAccountGuard;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    guard = new ActiveAccountGuard();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('rejects an expired child budget before the guard dispatches to Auth', async () => {
    fetchMock.mockResolvedValue(accountResponse('ACTIVE'));
    await expect(guard.canActivate(makeContext({ user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {},
      serviceAuth: { deadlineAtMs: Date.now() + 100 } }))).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cancels a guard lookup body when the client disconnects before interceptors run', async () => {
    vi.useFakeTimers();
    let cancelled = false;
    fetchMock.mockResolvedValue(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
    const request = Object.assign(new EventEmitter(), { method: 'GET', user: { userId: 'creator-1', userRole: 'CREATOR' }, headers: {} });
    const response = Object.assign(new EventEmitter(), { writableFinished: false });
    const execution = { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as unknown as ExecutionContext;
    let settled = false;
    const outcome = guard.canActivate(execution).catch((error: unknown) => { settled = true; return error; });
    await vi.advanceTimersByTimeAsync(0);
    response.emit('close');
    await vi.advanceTimersByTimeAsync(0);
    const cancelledImmediately = settled;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await outcome).toMatchObject({ status: 503 });
    expect(cancelledImmediately).toBe(true);
    expect(cancelled).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('checks the current Auth account and allows ACTIVE Creator identity without requiring an active credential', async () => {
    fetchMock.mockResolvedValueOnce(accountResponse('ACTIVE'));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-user-id': 'creator-1', 'x-trace-id': 'trace-active-account' },
    }))).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('http://auth.test/internal/users/creator-1');
    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.get('x-internal-call')).toBe('course-service');
    expect(headers.get('x-trace-id')).toBe('trace-active-account');
  });

  it('rejects a stale gateway Creator role after Auth changes the current account role', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      success: true, code: 200, data: { id: 'creator-1', role: 'LEARNER', status: 'ACTIVE' },
    }), { status: 200 }));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      headers: { 'x-user-id': 'creator-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-stale-role' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it('denies a missing Auth identity without making a request', async () => {
    await expect(guard.canActivate(makeContext({ headers: { 'x-trace-id': 'trace-no-identity' } })))
      .rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats a missing Auth owner as restricted', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));

    await expect(guard.canActivate(makeContext({ user: { userId: 'creator-1' }, headers: { 'x-trace-id': 'trace-missing' } })))
      .rejects.toMatchObject({ status: 403 });
  });

  it.each(['BANNED', 'SUSPENDED'])('denies a current %s account', async (status) => {
    fetchMock.mockResolvedValueOnce(accountResponse(status));

    await expect(guard.canActivate(makeContext({ user: { userId: 'creator-1' }, headers: {} })))
      .rejects.toMatchObject({ status: 403 });
  });

  it.each([
    ['Auth server error', () => new Response('', { status: 503 })],
    ['Auth transport failure', () => Promise.reject(new Error('connection failed'))],
    ['Auth response has the wrong user ID', () => accountResponse('ACTIVE', 'another-user')],
    ['Auth response omits its user ID', () => new Response(JSON.stringify({ success: true, code: 200, data: { status: 'ACTIVE' } }), { status: 200 })],
    ['Auth response omits its status', () => new Response(JSON.stringify({ success: true, code: 200, data: { id: 'creator-1' } }), { status: 200 })],
    ['Auth response has an unknown status', () => accountResponse('PAUSED')],
    ['Auth envelope is unsuccessful', () => new Response(JSON.stringify({ success: false, code: 200, data: { id: 'creator-1', status: 'ACTIVE' } }), { status: 200 })],
    ['Auth envelope code disagrees with HTTP status', () => accountResponse('ACTIVE', 'creator-1', 201)],
  ])('fails closed with 503 when %s', async (_scenario, responseFactory) => {
    fetchMock.mockImplementation(() => responseFactory());

    let thrown: unknown;
    try {
      await guard.canActivate(makeContext({ user: { userId: 'creator-1' }, headers: { 'x-trace-id': 'trace-account-unavailable' } }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(503);
    expect((thrown as HttpException).getResponse()).toMatchObject({
      success: false, code: 503, data: null, trace_id: 'trace-account-unavailable',
    });
  });
});
