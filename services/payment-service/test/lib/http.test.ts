import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCourseWithCircuitBreaker, fetchWithTimeout } from '../../src/lib/http.js';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Payment bounded JSON transport', () => {
  it('bounds response body time for a command without replaying it', async () => {
    vi.useFakeTimers();
    let sends = 0;
    vi.stubGlobal('fetch', async () => { sends++; return new Response(new ReadableStream({ start() {} })); });
    const result = fetchWithTimeout('http://payment-write.test/internal/reconcile', { method: 'POST' }, 20).catch(error => error);
    await vi.advanceTimersByTimeAsync(21);
    expect(await result).toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    expect(sends).toBe(1);
  });

  it('preserves the caller abort during body consumption', async () => {
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start() {} })));
    const caller = new AbortController();
    const result = fetchWithTimeout('http://payment-cancel.test/internal/status', { signal: caller.signal }).catch(error => error);
    await Promise.resolve();
    caller.abort();
    expect(await result).toMatchObject({ code: 'REQUEST_ABORTED' });
  });

  it('allows one half-open probe and preserves business rejection responses', async () => {
    vi.useFakeTimers();
    const url = 'http://payment-course-probe.test/internal/courses/course-1';
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    for (let index = 0; index < 5; index++) {
      const result = fetchCourseWithCircuitBreaker(url).catch(error => error);
      await vi.advanceTimersByTimeAsync(250);
      await result;
    }
    await vi.advanceTimersByTimeAsync(15_001);
    let release!: (response: Response) => void;
    let probes = 0;
    vi.stubGlobal('fetch', () => { probes++; return new Promise<Response>(resolve => { release = resolve; }); });
    const first = fetchCourseWithCircuitBreaker(url);
    await Promise.resolve();
    const second = fetchCourseWithCircuitBreaker(url).catch(error => error);
    expect(probes).toBe(1);
    expect(await second).toMatchObject({ code: 'CIRCUIT_OPEN', effect: 'NOT_SENT' });
    expect(probes).toBe(1);
    release(new Response(null, { status: 404 }));
    expect((await first).status).toBe(404);
  });
});
