import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '../../src/lib/http';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Auth bounded internal HTTP', () => {
  it('retains the deadline until the response body finishes', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({ start() {} }))));
    const pending = fetchWithTimeout('http://notification.test/internal/notification/notifications', { method: 'POST' }, 20);
    const assertion = expect(pending).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    await vi.advanceTimersByTimeAsync(21);
    await assertion;
  });

  it('propagates caller cancellation during body consumption', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({ start() {} }))));
    const caller = new AbortController();
    const pending = fetchWithTimeout('http://notification.test/internal/notification/notifications', { method: 'POST', signal: caller.signal });
    await Promise.resolve();
    caller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
  });
});
