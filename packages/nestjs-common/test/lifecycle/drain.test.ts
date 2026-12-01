import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defer, firstValueFrom, from } from 'rxjs';
import { createDrainMiddleware, DrainTracker } from '../../src/lifecycle/drain';
import * as lifecycle from '../../src/lifecycle/drain';

afterEach(() => vi.restoreAllMocks());

describe('DrainTracker', () => {
  it('stops admission immediately and waits for tracked work, including work spawned during drain', async () => {
    const drain = new DrainTracker();
    let finishFirst!: () => void;
    let finishSecond!: () => void;
    const first = drain.track(new Promise<void>((resolve) => { finishFirst = resolve; }));

    await drain.beginDrain();
    expect(drain.isDraining()).toBe(true);
    const waiting = drain.waitForDrain();
    drain.track(new Promise<void>((resolve) => { finishSecond = resolve; }));
    finishFirst();
    await Promise.resolve();
    finishSecond();

    await expect(first).resolves.toBeUndefined();
    await expect(waiting).resolves.toBe(true);
  });

  it('returns false at the bounded drain deadline without changing active work', async () => {
    const drain = new DrainTracker();
    const unfinished = drain.track(new Promise<void>(() => undefined));

    await drain.beginDrain();
    await expect(drain.waitForDrain(1)).resolves.toBe(false);
    expect(drain.isDraining()).toBe(true);
    void unfinished;
  });

  it('returns the original promise and keeps its rejection semantics', async () => {
    const drain = new DrainTracker();
    const failure = Promise.reject(new Error('expected'));

    expect(drain.track(failure)).toBe(failure);
    await expect(failure).rejects.toThrow('expected');
    await expect(drain.waitForDrain()).resolves.toBe(true);
  });
});

describe('admitted handler tracking and request context', () => {
  function requestContext(headers: Record<string, string> = {}, verifiedDeadline?: number) {
    const request = Object.assign(new EventEmitter(), { path: '/api/items', method: 'GET', headers,
      serviceAuth: verifiedDeadline === undefined ? undefined : { deadlineAtMs: verifiedDeadline }, aborted: false });
    const response = Object.assign(new EventEmitter(), { writableFinished: false });
    return { request, response, execution: { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as any };
  }

  it('keeps the actual handler tracked after response close and downstream unsubscription', async () => {
    expect(lifecycle).toHaveProperty('DrainInterceptor');
    const tracker = new DrainTracker();
    const { request, response, execution } = requestContext();
    let finish!: () => void;
    let runs = 0;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const interceptor = new lifecycle.DrainInterceptor(tracker);
    let subscription: { unsubscribe(): void } | undefined;
    createDrainMiddleware(tracker)(request as any, response as any, () => {
      subscription = interceptor.intercept(execution, { handle: () => defer(() => { runs++; return from(pending); }) }).subscribe();
    });
    response.emit('close');
    subscription!.unsubscribe();
    await tracker.beginDrain();
    expect(await tracker.waitForDrain(0)).toBe(false);
    finish();
    expect(await tracker.waitForDrain(50)).toBe(true);
    expect(runs).toBe(1);
  });

  it('caps child context at the signed parent, propagates disconnect, and keeps handler errors', async () => {
    expect(lifecycle).toHaveProperty('DrainInterceptor');
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const tracker = new DrainTracker();
    const { response, execution } = requestContext({ 'x-request-deadline': new Date(1_009_000).toISOString() }, 1_002_000);
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    let current: ReturnType<typeof lifecycle.getDependencyRequestContext>;
    const failure = new Error('original-handler-error');
    const result = firstValueFrom(new lifecycle.DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(async () => { current = lifecycle.getDependencyRequestContext(); await pending; throw failure; }),
    })).catch((error: unknown) => error);
    expect(current?.deadlineAt).toBe(1_002_000);
    response.emit('close');
    expect(current?.signal.aborted).toBe(true);
    finish();
    expect(await result).toBe(failure);
    expect(lifecycle.getDependencyRequestContext()).toBeUndefined();
  });

  it('preserves the explicit media upload completion budget', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const tracker = new DrainTracker();
    const { request, response, execution } = requestContext();
    request.path = '/api/upload/complete';
    request.method = 'POST';
    createDrainMiddleware(tracker)(request as any, response as any, vi.fn());
    const current = await firstValueFrom(new lifecycle.DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(async () => lifecycle.getDependencyRequestContext()),
    }));
    expect(current?.deadlineAt).toBe(1_400_000);
    response.emit('finish');
  });

  it.each([
    '/api/creator/courses/123e4567-e89b-12d3-a456-426614174000/metadata-assistance/proposals',
    '/api/creator/goal-pack-versions/123e4567-e89b-12d3-a456-426614174000/units/123e4567-e89b-12d3-a456-426614174001/draft-assistance',
  ])('retains the explicit Creator assistance budget for %s', async (path) => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const tracker = new DrainTracker();
    const { request, response, execution } = requestContext();
    request.path = path;
    request.method = 'POST';
    createDrainMiddleware(tracker)(request as any, response as any, vi.fn());
    const current = await firstValueFrom(new lifecycle.DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(async () => lifecycle.getDependencyRequestContext()),
    }));
    expect(current?.deadlineAt).toBe(1_120_000);
    response.emit('finish');
  });

  it.each([
    '/api/roadmap-intelligence/analyze',
    '/api/roadmap-intelligence/generate-roadmap',
    '/learning/api/roadmap-intelligence/generate-roadmap',
  ])('gives POST %s a 45s dependency budget instead of clamping at 10s', async (path) => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const tracker = new DrainTracker();
    const { request, response, execution } = requestContext();
    request.path = path;
    request.method = 'POST';
    createDrainMiddleware(tracker)(request as any, response as any, vi.fn());
    const current = await firstValueFrom(new lifecycle.DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(async () => lifecycle.getDependencyRequestContext()),
    }));
    expect(current?.deadlineAt).toBe(1_045_000);
    response.emit('finish');
  });

  it.each([[1_001_000, 1_001_000], [1_060_000, 1_005_000]])('only allows an unsigned deadline to shorten the ingress budget (%s)', async (advisory, expected) => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const tracker = new DrainTracker();
    const { request, response, execution } = requestContext({ 'x-request-deadline': new Date(advisory).toISOString(), 'x-service-auth': 'unverified-header' });
    createDrainMiddleware(tracker)(request as any, response as any, vi.fn());
    vi.mocked(Date.now).mockReturnValue(1_003_000);
    const current = await firstValueFrom(new lifecycle.DrainInterceptor(tracker).intercept(execution, {
      handle: () => defer(async () => lifecycle.getDependencyRequestContext()),
    }));
    expect(current).toMatchObject({ deadlineAt: expected, verifiedDeadlineAtMs: undefined });
    response.emit('finish');
  });
});

describe('createDrainMiddleware', () => {
  function response() {
    const events = new EventEmitter();
    const res = Object.assign(events, {
      statusCode: 200,
      writableFinished: false,
      status: vi.fn(function (this: any, code: number) { this.statusCode = code; return this; }),
      json: vi.fn(function (this: any, body: unknown) { this.body = body; return this; }),
    });
    return res;
  }

  it('returns a safe ApiResponse for new requests during drain, but preserves liveness', async () => {
    const drain = new DrainTracker();
    await drain.beginDrain();
    const middleware = createDrainMiddleware(drain);
    const next = vi.fn();
    const ready = response();

    middleware({ path: '/readyz' } as any, ready as any, next);

    expect(next).not.toHaveBeenCalled();
    expect(ready.status).toHaveBeenCalledWith(503);
    expect(ready.body).toMatchObject({
      success: false,
      code: 503,
      message: expect.stringMatching(/thử lại sau/i),
      data: null,
      trace_id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
    });

    const live = response();
    middleware({ path: '/livez' } as any, live as any, next);
    expect(next).toHaveBeenCalledOnce();
    expect(live.status).not.toHaveBeenCalled();
  });

  it('tracks an admitted request through response close', async () => {
    const drain = new DrainTracker();
    const middleware = createDrainMiddleware(drain);
    const res = response();

    middleware({ path: '/api/items' } as any, res as any, vi.fn());
    await drain.beginDrain();
    const waiting = drain.waitForDrain(5);
    res.emit('close');

    await expect(waiting).resolves.toBe(true);
  });
});
