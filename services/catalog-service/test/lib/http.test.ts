import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { defer, firstValueFrom } from 'rxjs';
import { fetchWithTimeout } from '../../src/lib/http.js';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Catalog bounded owner HTTP', () => {
  it('retains its body deadline and cancels a stalled reader', async () => {
    vi.useFakeTimers();
    let cancelled = false;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({ cancel() { cancelled = true; } }))));
    const outcome = fetchWithTimeout('http://auth.test/internal/admins', {}, 40).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(40);
    expect(await outcome).toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    expect(cancelled).toBe(true);
  });

  it('honors a short parent and does not dispatch an expired child', async () => {
    const request = Object.assign(new EventEmitter(), { method: 'GET', headers: {}, serviceAuth: { deadlineAtMs: Date.now() + 100 } });
    const response = Object.assign(new EventEmitter(), { writableFinished: false });
    const dispatch = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', dispatch);
    const result = firstValueFrom(new DrainInterceptor(new DrainTracker()).intercept({ switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as any,
      { handle: () => defer(() => fetchWithTimeout('http://auth.test/internal/admins')) }));
    await expect(result).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('does not dispatch after caller cancellation', async () => {
    const controller = new AbortController(); controller.abort();
    const dispatch = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', dispatch);
    await expect(fetchWithTimeout('http://auth.test/internal/admins', { signal: controller.signal })).rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('retries explicit POST reads but never replays an unsafe mutation', async () => {
    const dispatch = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 503 })).mockResolvedValueOnce(new Response('{}', { status: 403 }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', dispatch);
    const read = await fetchWithTimeout('http://auth.test/internal/users/batch', { method: 'POST', body: '{}' }, 5000,
      { dependency: 'auth', capability: 'users', operation: 'READ' });
    expect(read.status).toBe(403);
    const write = await fetchWithTimeout('http://auth.test/internal/audit-logs', { method: 'POST', body: '{}' });
    expect(write.status).toBe(503);
    expect(dispatch).toHaveBeenCalledTimes(3);
  });
});
