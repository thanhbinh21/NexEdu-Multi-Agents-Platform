import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '../../src/lib/http.js';
import { EventEmitter } from 'node:events';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { defer, firstValueFrom } from 'rxjs';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Notification owner HTTP boundary', () => {
  function admitted<T>(work: () => Promise<T>, verifiedDeadline: number) {
    const request = Object.assign(new EventEmitter(), { method: 'GET', headers: {
      'x-request-deadline': new Date(Date.now() + 60_000).toISOString(),
    }, serviceAuth: { deadlineAtMs: verifiedDeadline }, aborted: false });
    const response = Object.assign(new EventEmitter(), { writableFinished: false });
    const execution = { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as any;
    const result = firstValueFrom(new DrainInterceptor(new DrainTracker()).intercept(execution, { handle: () => defer(work) }));
    return { response, result };
  }

  it('does not dispatch an Auth read when the trusted parent has no child budget left', async () => {
    const dispatch = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', dispatch);
    const { result } = admitted(() => fetchWithTimeout('http://auth.test/internal/admins', {}, 5000, 'READ'), Date.now() + 200);
    await expect(result).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('propagates the parent child deadline and cancels a stalled Auth body on caller disconnect', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    let cancelled = false;
    const dispatch = vi.fn().mockResolvedValue(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
    vi.stubGlobal('fetch', dispatch);
    const { response, result } = admitted(() => fetchWithTimeout('http://auth.test/internal/admins', {}, 5000, 'READ'), 1_001_000);
    const outcome = result.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(0);
    const headers = new Headers(dispatch.mock.calls[0][1].headers);
    expect(headers.get('x-request-deadline')).toBe(new Date(1_000_750).toISOString());
    expect(headers.has('x-service-auth')).toBe(false);
    response.emit('close');
    expect(await outcome).toMatchObject({ code: 'REQUEST_ABORTED' });
    expect(cancelled).toBe(true);
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('keeps the deadline active through a stalled response body', async () => {
    vi.useFakeTimers();
    let cancelled = false;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({ cancel() { cancelled = true; } }))));
    const pending = fetchWithTimeout('http://auth.test/internal/admins', {}, 40);
    const outcome = pending.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(40);
    expect(await outcome).toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    expect(cancelled).toBe(true);
  });

  it('honors caller cancellation before dispatch', async () => {
    const controller = new AbortController();
    controller.abort();
    const dispatch = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', dispatch);
    await expect(fetchWithTimeout('http://auth.test/internal/admins', { signal: controller.signal })).rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('retries the read-only batch lookup while preserving headers, body, and final HTTP response', async () => {
    const dispatch = vi.fn().mockResolvedValueOnce(new Response('temporary', { status: 503 }))
      .mockResolvedValueOnce(new Response('{"success":false}', { status: 403 }));
    vi.stubGlobal('fetch', dispatch);
    const response = await fetchWithTimeout('http://auth.test/internal/users/batch', {
      method: 'POST', headers: { 'x-internal-secret': 'test-only-proof', 'x-trace-id': 'business-trace' }, body: '{"userIds":["admin"]}',
    }, 5000, 'READ');
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(dispatch.mock.calls[1][1].body).toBe('{"userIds":["admin"]}');
    expect(new Headers(dispatch.mock.calls[1][1].headers).get('x-internal-secret')).toBe('test-only-proof');
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ success: false });
  });
});
