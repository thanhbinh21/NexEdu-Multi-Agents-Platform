import { afterEach, describe, expect, it, vi } from 'vitest';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { EventEmitter } from 'node:events';
import { from } from 'rxjs';

const harness = vi.hoisted(() => ({ app: null as any, signals: new Map<string, (...args: any[]) => void>(), order: [] as string[], create: vi.fn(), validateEnv: vi.fn() }));
vi.mock('../src/lib/load-env.js', () => ({}));
vi.mock('../src/generated/prisma/index.js', () => ({ Prisma: {}, PrismaClient: class {} }));
vi.mock('../src/prisma/prisma.service.js', () => ({ PrismaService: class {} }));
vi.mock('node:fs/promises', () => ({ default: { mkdir: async () => {} }, mkdir: async () => {} }));
vi.mock('../src/app.module.js', () => ({ AppModule: class AppModule {} }));
vi.mock('@lms/env-validator', () => ({ validatePlatformServiceEnv: harness.validateEnv }));
vi.mock('@nestjs/core', () => ({ NestFactory: { create: harness.create } }));
vi.mock('@lms/logger', () => ({ logger: { info() {}, error() {}, fatal() {} } }));
vi.mock('@lms/logger/telemetry', () => ({ shutdownTelemetry: async () => { harness.order.push('telemetry'); } }));

const priorRuntimeEnabled = process.env.PLATFORM_RUNTIME_ENABLED;
afterEach(() => {
  if (priorRuntimeEnabled === undefined) delete process.env.PLATFORM_RUNTIME_ENABLED;
  else process.env.PLATFORM_RUNTIME_ENABLED = priorRuntimeEnabled;
  vi.restoreAllMocks(); vi.useRealTimers(); vi.resetModules(); harness.signals.clear(); harness.order = [];
  harness.create.mockReset(); harness.validateEnv.mockReset();
});

function enableRuntime(): void { process.env.PLATFORM_RUNTIME_ENABLED = 'true'; }

function disconnectedHandler(interceptor: DrainInterceptor, pending: Promise<void>): void {
  const request = Object.assign(new EventEmitter(), { method: 'GET', headers: {}, aborted: false });
  const response = Object.assign(new EventEmitter(), { writableFinished: false });
  const execution = { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as any;
  const subscription = interceptor.intercept(execution, { handle: () => from(pending) }).subscribe();
  response.emit('close');
  subscription.unsubscribe();
}

describe('Platform process startup and shutdown', () => {
  it('requires the runtime flag before validation or Nest startup', async () => {
    delete process.env.PLATFORM_RUNTIME_ENABLED;
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as any);
    await import('../src/main.js');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
    expect(harness.validateEnv).not.toHaveBeenCalled();
    expect(harness.create).not.toHaveBeenCalled();
  }, 15_000);

  it('stops worker claims once and waits for active work before telemetry and resource close', async () => {
    enableRuntime();
    const tracker = new DrainTracker();
    let completeHttp!: () => void;
    let completeWorker!: () => void;
    const http = new Promise<void>((resolve) => { completeHttp = resolve; });
    const workers = new Promise<void>((resolve) => { completeWorker = resolve; });
    const events = { stopAcceptingWork: vi.fn(), drain: () => workers };
    const broadcast = { stopAcceptingWork: vi.fn(), drain: async () => {} };
    const mediaCleanup = { stopAcceptingWork: vi.fn(), drain: async () => {} };
    harness.app = {
      get: (token: any) => token.name === 'DrainTracker' ? tracker : token.name === 'NotificationEventsService' ? events
        : token.name === 'NotificationBroadcastService' ? broadcast : token.name === 'CompanionAttachmentService' ? mediaCleanup
          : token.name === 'DrainInterceptor' ? new DrainInterceptor(tracker) : { close: () => harness.order.push('mail') },
      getHttpServer: () => ({ close: (callback: (error?: Error) => void) => callback() }),
      use: vi.fn(), useGlobalInterceptors: vi.fn(), enableCors() {}, useGlobalFilters() {}, listen: async () => {}, close: async () => { harness.order.push('app'); },
    };
    harness.create.mockResolvedValue(harness.app);
    vi.spyOn(process, 'on').mockImplementation(((signal: string, callback: (...args: any[]) => void) => {
      harness.signals.set(signal, callback); return process;
    }) as any);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as any);
    await import('../src/main.js');
    await vi.waitFor(() => expect(harness.signals.has('SIGTERM')).toBe(true));
    expect(harness.app.useGlobalInterceptors).toHaveBeenCalledWith(expect.any(DrainInterceptor));
    disconnectedHandler(harness.app.useGlobalInterceptors.mock.calls[0][0], http);
    harness.signals.get('SIGTERM')!();
    harness.signals.get('SIGINT')!();
    await Promise.resolve();
    expect(tracker.isDraining()).toBe(true);
    expect(events.stopAcceptingWork).toHaveBeenCalledOnce();
    expect(broadcast.stopAcceptingWork).toHaveBeenCalledOnce();
    expect(mediaCleanup.stopAcceptingWork).toHaveBeenCalledOnce();
    expect(harness.order).toEqual([]);
    completeWorker(); completeHttp();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(harness.order).toEqual(['telemetry', 'app', 'mail']);
  });

  it('exits unsuccessfully when a disconnected handler cannot drain within its budget', async () => {
    enableRuntime();
    const tracker = new DrainTracker();
    const worker = { stopAcceptingWork() {}, drain: async () => {}, close() {} };
    harness.app = {
      get: (token: any) => token.name === 'DrainTracker' ? tracker : token.name === 'DrainInterceptor' ? new DrainInterceptor(tracker) : worker,
      getHttpServer: () => ({ close: (callback: (error?: Error) => void) => callback() }),
      use() {}, useGlobalInterceptors: vi.fn(), enableCors() {}, useGlobalFilters() {}, listen: async () => {}, close: vi.fn(),
    };
    harness.create.mockResolvedValue(harness.app);
    vi.spyOn(process, 'on').mockImplementation(((signal: string, callback: (...args: any[]) => void) => {
      harness.signals.set(signal, callback); return process;
    }) as any);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as any);
    await import('../src/main.js');
    await vi.waitFor(() => expect(harness.signals.has('SIGTERM')).toBe(true));
    disconnectedHandler(harness.app.useGlobalInterceptors.mock.calls[0][0], new Promise<void>(() => {}));
    vi.useFakeTimers();
    harness.signals.get('SIGTERM')!();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(exit).toHaveBeenCalledWith(1);
    expect(harness.app.close).not.toHaveBeenCalled();
    expect(harness.order).toEqual([]);
  });
});
