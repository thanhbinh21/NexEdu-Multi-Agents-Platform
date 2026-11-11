import { afterEach, describe, expect, it, vi } from 'vitest';
import { callDependency, DependencyCallError, parseRetryAfter, type DependencyCall } from '../../src/http/dependency-policy';
import { BoundedHttpError } from '../../src/http/service-auth';

let sequence = 0;
const now = 1_798_000_000_000;
function call<T>(execute: DependencyCall<T>['execute'], extra: Partial<DependencyCall<T>> = {}): DependencyCall<T> {
  return { dependency: `owner-${sequence++}`, capability: 'snapshot', operation: 'READ', deadlineAt: now + 5_000, now: () => now, random: () => 0, execute, ...extra };
}
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('dependency retry policy (unit)', () => {
  it.each([502, 503, 504])('retries read status %s at most once and preserves the last response', async (status) => {
    let attempts = 0;
    const result = await callDependency(call(async () => { attempts++; return new Response('last', { status }); }));
    expect(attempts).toBe(2);
    expect(result.status).toBe(status);
    expect(await result.text()).toBe('last');
  });

  it('retries a pre-result transport failure but preserves a body failure without replay', async () => {
    let attempts = 0;
    const result = await callDependency(call(async () => {
      if (++attempts === 1) throw new DependencyCallError('TRANSPORT_ERROR', { effect: 'UNKNOWN' });
      return 'ok';
    }));
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
    const bodyError = new DependencyCallError('TRANSPORT_ERROR', { effect: 'UNKNOWN', responseStarted: true });
    attempts = 0;
    await expect(callDependency(call(async () => { attempts++; throw bodyError; }))).rejects.toBe(bodyError);
    expect(attempts).toBe(1);
  });

  it.each(['UNSAFE_WRITE', 'IDEMPOTENT_WRITE'] as const)('never retries %s without an explicit durable payload contract', async (operation) => {
    let attempts = 0;
    await expect(callDependency(call(async () => {
      attempts++;
      throw new DependencyCallError('TRANSPORT_ERROR', { effect: 'UNKNOWN' });
    }, { operation, idempotencyKey: 'original-command' }))).rejects.toMatchObject({ code: 'TRANSPORT_ERROR', effect: 'UNKNOWN' });
    expect(attempts).toBe(1);
  });

  it('permits only one retry for a declared durable same-key and payload contract', async () => {
    let attempts = 0;
    expect(await callDependency(call(async () => { if (++attempts === 1) throw new DependencyCallError('TRANSPORT_ERROR'); return 'receipt'; }, {
      operation: 'IDEMPOTENT_WRITE', idempotencyKey: 'original-command', idempotency: { durable: true, payloadHash: 'a'.repeat(64) },
    }))).toBe('receipt');
    expect(attempts).toBe(2);
  });

  it.each([400, 401, 403, 404, 409, 422])('does not retry business/auth status %s', async (status) => {
    let attempts = 0;
    expect((await callDependency(call(async () => { attempts++; return new Response(null, { status }); }))).status).toBe(status);
    expect(attempts).toBe(1);
  });

  it('does not treat an explicit auth status or caller cancellation as a transient transport failure', async () => {
    let attempts = 0;
    const input = call(async () => { attempts++; throw new DependencyCallError('TRANSPORT_ERROR', { httpStatus: 403 }); });
    for (let i = 0; i < 6; i++) await expect(callDependency(input)).rejects.toMatchObject({ code: 'TRANSPORT_ERROR', httpStatus: 403 });
    expect(attempts).toBe(6);
    attempts = 0;
    await expect(callDependency({ ...input, execute: async () => { attempts++; throw new DependencyCallError('REQUEST_ABORTED', { httpStatus: 503 }); } }))
      .rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
    expect(attempts).toBe(1);
  });

  it('aborts backoff from the caller and never dispatches a retry', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let attempts = 0;
    const pending = callDependency(call(async () => { attempts++; return new Response(null, { status: 503 }); }, { signal: controller.signal, random: () => 1 }));
    const outcome = pending.catch((error) => error);
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    expect(await outcome).toMatchObject({ code: 'REQUEST_ABORTED', effect: 'UNKNOWN' });
    await vi.advanceTimersByTimeAsync(500);
    expect(attempts).toBe(1);
  });

  it('parses Retry-After seconds/date strictly and bounds them by remaining budget', () => {
    expect(parseRetryAfter('2', now, 5_000)).toBe(2_000);
    expect(parseRetryAfter(new Date(now + 2_000).toUTCString(), now, 5_000)).toBe(2_000);
    expect(parseRetryAfter('20', now, 5_000)).toBeNull();
    for (const malformed of ['-1', '1.5', 'forever', '2 seconds', '9999999999999999999999999', '2026']) {
      expect(parseRetryAfter(malformed, now, 5_000)).toBeNull();
    }
  });

  it('waits for Retry-After only when another attempt fits the budget', async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const pending = callDependency(call(async () => { attempts++; return new Response(null, { status: attempts === 1 ? 429 : 200, headers: { 'retry-after': '1' } }); }));
    await vi.advanceTimersByTimeAsync(999);
    expect(attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending).status).toBe(200);
    attempts = 0;
    const result = await callDependency(call(async () => { attempts++; return new Response(null, { status: 429, headers: { 'retry-after': '60' } }); }));
    expect(result.status).toBe(429);
    expect(attempts).toBe(1);
  });

  it('stops deadline exhausted mid-backoff without a second dispatch', async () => {
    vi.useFakeTimers();
    let clock = now;
    let attempts = 0;
    const pending = callDependency(call(async () => { attempts++; return new Response(null, { status: 503 }); }, {
      now: () => clock, random: () => 1,
    }));
    const assertion = expect(pending).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    await vi.advanceTimersByTimeAsync(100);
    clock = now + 5_000;
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(attempts).toBe(1);
  });

  it('rejects expired and caller-aborted calls as NOT_SENT before executing', async () => {
    let attempts = 0;
    const execute = async () => { attempts++; return 'bad'; };
    await expect(callDependency(call(execute, { deadlineAt: now }))).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED', effect: 'NOT_SENT' });
    await expect(callDependency(call(execute, { signal: AbortSignal.abort() }))).rejects.toMatchObject({ code: 'REQUEST_ABORTED', effect: 'NOT_SENT' });
    expect(attempts).toBe(0);
  });
});

describe('dependency breaker and bulkhead (unit)', () => {
  it('opens after five transient failures, isolates receipt capability, and dispatches exactly one half-open probe', async () => {
    let clock = now;
    let attempts = 0;
    const failed = call(async () => { attempts++; return new Response(null, { status: 503 }); }, { operation: 'UNSAFE_WRITE', now: () => clock });
    for (let i = 0; i < 5; i++) expect((await callDependency(failed)).status).toBe(503);
    await expect(callDependency(failed)).rejects.toMatchObject({ code: 'CIRCUIT_OPEN', effect: 'NOT_SENT' });
    expect(attempts).toBe(5);
    expect(await callDependency({ ...failed, capability: 'receipt', execute: async () => 'receipt' })).toBe('receipt');
    clock += 15_000;
    let release!: (value: string) => void;
    const probe = { ...failed, deadlineAt: clock + 5_000, execute: () => { attempts++; return new Promise<string>((resolve) => { release = resolve; }); } };
    const accepted = callDependency(probe);
    const blocked = await Promise.allSettled(Array.from({ length: 19 }, () => callDependency(probe)));
    expect(blocked.every((entry) => entry.status === 'rejected' && entry.reason.code === 'CIRCUIT_OPEN' && entry.reason.effect === 'NOT_SENT')).toBe(true);
    expect(attempts).toBe(6);
    release('recovered');
    expect(await accepted).toBe('recovered');
    expect(await callDependency({ ...probe, execute: async () => 'closed' })).toBe('closed');
  });

  it('expires old failures and excludes business rejection and caller cancellation', async () => {
    let clock = now;
    const input = call(async () => new Response(null, { status: 503 }), { operation: 'UNSAFE_WRITE', now: () => clock });
    for (let i = 0; i < 4; i++) await callDependency(input);
    clock += 30_001;
    const current = { ...input, deadlineAt: clock + 5_000 };
    for (let i = 0; i < 6; i++) {
      await callDependency({ ...current, execute: async () => new Response(null, { status: 403 }) });
      await expect(callDependency({ ...current, execute: async () => { throw new DependencyCallError('REQUEST_ABORTED'); } })).rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
    }
    expect((await callDependency(current)).status).toBe(503);
  });

  it('reopens immediately after a failed half-open probe without replaying the probe', async () => {
    let clock = now;
    let attempts = 0;
    const input = call(async () => { attempts++; return new Response(null, { status: 503 }); }, { operation: 'UNSAFE_WRITE', now: () => clock });
    for (let i = 0; i < 5; i++) await callDependency(input);
    clock += 15_000;
    const probe = { ...input, operation: 'READ' as const, deadlineAt: clock + 5_000 };
    expect((await callDependency(probe)).status).toBe(503);
    await expect(callDependency(probe)).rejects.toMatchObject({ code: 'CIRCUIT_OPEN', effect: 'NOT_SENT' });
    expect(attempts).toBe(6);
  });

  it('counts body transport failures toward the breaker without retrying them', async () => {
    let attempts = 0;
    const input = call(async () => { attempts++; throw new DependencyCallError('TRANSPORT_ERROR', { responseStarted: true, httpStatus: 200 }); });
    for (let i = 0; i < 5; i++) await expect(callDependency(input)).rejects.toMatchObject({ code: 'TRANSPORT_ERROR' });
    await expect(callDependency(input)).rejects.toMatchObject({ code: 'CIRCUIT_OPEN', effect: 'NOT_SENT' });
    expect(attempts).toBe(5);
  });

  it('counts dispatched deadline failures, excluding requests whose local deadline expired before dispatch', async () => {
    let clock = now;
    let attempts = 0;
    const input = call(async () => { attempts++; clock += 1_000; throw new BoundedHttpError('DEADLINE_EXCEEDED', undefined, 'UNKNOWN', true); }, {
      operation: 'UNSAFE_WRITE', now: () => clock,
    });
    for (let i = 0; i < 5; i++) {
      await expect(callDependency({ ...input, deadlineAt: clock + 1_000 })).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED', effect: 'UNKNOWN' });
    }
    await expect(callDependency({ ...input, deadlineAt: clock + 1_000 })).rejects.toMatchObject({ code: 'CIRCUIT_OPEN', effect: 'NOT_SENT' });
    expect(attempts).toBe(5);
  });

  it('counts a shorter bounded transport deadline exactly once per failed call', async () => {
    let attempts = 0;
    const input = call(async () => { attempts++; throw new BoundedHttpError('DEADLINE_EXCEEDED', 200, 'UNKNOWN', true); });
    for (let i = 0; i < 5; i++) await expect(callDependency(input)).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED' });
    await expect(callDependency(input)).rejects.toMatchObject({ code: 'CIRCUIT_OPEN' });
    expect(attempts).toBe(5);
  });

  it.each([['READ', 8], ['UNSAFE_WRITE', 4]] as const)('bounds %s concurrency at %s without a wait queue', async (operation, limit) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let attempts = 0;
    const input = call(async () => { attempts++; await gate; return 'done'; }, { operation });
    const inFlight = Array.from({ length: limit }, () => callDependency(input));
    await expect(callDependency(input)).rejects.toMatchObject({ code: 'CONCURRENCY_LIMIT', effect: 'NOT_SENT' });
    expect(attempts).toBe(limit);
    expect(await callDependency({ ...input, capability: 'receipt', execute: async () => 'receipt' })).toBe('receipt');
    release();
    expect(await Promise.all(inFlight)).toEqual(Array(limit).fill('done'));
    expect(await callDependency({ ...input, execute: async () => 'released' })).toBe('released');
  });
});
