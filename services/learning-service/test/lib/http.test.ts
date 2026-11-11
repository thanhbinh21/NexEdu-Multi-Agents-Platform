import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '../../src/infrastructure/clients/http.js';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Learning bounded JSON transport', () => {
  it('bounds a stalled response body through completion', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start() {} })));
    const result = fetchWithTimeout('http://learning-body.test/internal/status', {}, 20).catch(error => error);
    await vi.advanceTimersByTimeAsync(21);
    expect(await result).toMatchObject({ code: 'DEADLINE_EXCEEDED' });
  });

  it('retains caller cancellation while reading the body', async () => {
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start() {} })));
    const caller = new AbortController();
    const result = fetchWithTimeout('http://learning-cancel.test/internal/status', { signal: caller.signal }).catch(error => error);
    await Promise.resolve();
    caller.abort();
    expect(await result).toMatchObject({ code: 'REQUEST_ABORTED' });
  });
});
