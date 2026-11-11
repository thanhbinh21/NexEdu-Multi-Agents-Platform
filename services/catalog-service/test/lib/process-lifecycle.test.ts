import { afterEach, describe, expect, it, vi } from 'vitest';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';

const runtime = vi.hoisted(() => ({ app: null as any, order: [] as string[], hooks: new Map<string, (...args: any[]) => void>(),
  stopKafka: vi.fn(), drainKafka: vi.fn(), stopOutbox: vi.fn(), stopClaims: vi.fn() }));
vi.mock('../../src/lib/load-env.js', () => ({}));
vi.mock('../../src/app.module.js', () => ({ AppModule: class AppModule {} }));
vi.mock('../../src/infrastructure/database/prisma.module.js', () => ({ PrismaModule: class PrismaModule {} }));
vi.mock('../../src/modules/transcription/transcription.module.js', () => ({ TranscriptionModule: class TranscriptionModule {} }));
vi.mock('../../src/infrastructure/database/prisma.service.js', () => ({ PrismaService: class PrismaService {} }));
vi.mock('@nestjs/core', async (original) => ({ ...await original<any>(), NestFactory: {
  create: async () => runtime.app, createApplicationContext: async () => runtime.app,
} }));
vi.mock('@lms/env-validator', () => ({ validateCourseServiceEnv() {} }));
vi.mock('@lms/logger', () => ({ logger: { info() {}, warn() {}, error() {}, fatal() {} } }));
vi.mock('@lms/logger/telemetry', () => ({ shutdownTelemetry: async () => { runtime.order.push('telemetry'); } }));
vi.mock('@lms/cache', () => ({ initCache: async () => {}, closeCache: async () => { runtime.order.push('cache'); } }));
vi.mock('../../src/lib/process-mode.js', () => ({ isCourseEmbeddedWorkersEnabled: () => false }));
vi.mock('../../src/lib/kafka-consumer.js', () => ({ startKafkaConsumers: async () => {}, stopKafkaConsumers: runtime.stopKafka,
  stopAcceptingKafkaWork: runtime.stopClaims, drainKafkaConsumers: runtime.drainKafka }));
vi.mock('../../src/infrastructure/messaging/notification-outbox/notification-outbox.js', () => ({
  startCourseNotificationOutboxWorker() {}, stopCourseNotificationOutboxWorker: runtime.stopOutbox,
}));

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllEnvs(); vi.resetModules(); runtime.order = []; runtime.hooks.clear(); vi.clearAllMocks(); });

describe('Catalog process lifecycle', () => {
  it.each(['api', 'enrollment', 'transcription'])('drains %s with a single coordinator before telemetry and owner close', async (role) => {
    vi.stubEnv('KAFKA_BROKER', 'test-broker');
    const tracker = new DrainTracker();
    let complete!: () => void;
    const active = new Promise<void>((resolve) => { complete = resolve; });
    const transcription = { stopAcceptingWork: vi.fn(), drain: () => active };
    const background = { onModuleDestroy: async () => {} };
    const prisma = { $connect: async () => {} };
    runtime.drainKafka.mockReturnValue(active);
    runtime.stopKafka.mockImplementation(async () => { runtime.order.push('kafka-close'); });
    runtime.stopOutbox.mockResolvedValue(undefined);
    runtime.app = { get: (token: any) => token.name === 'DrainTracker' ? tracker : token.name === 'DrainInterceptor' ? new DrainInterceptor(tracker)
      : token.name === 'TranscriptionWorker' ? transcription : token.name === 'PrismaService' ? prisma : background,
      use() {}, enableCors() {}, useGlobalFilters() {}, useGlobalInterceptors: vi.fn(), listen: async () => {},
      close: vi.fn(async () => { runtime.order.push('app-close'); }), enableShutdownHooks: vi.fn(),
    };
    vi.spyOn(process, 'once').mockImplementation(((signal: string, fn: (...args: any[]) => void) => { runtime.hooks.set(signal, fn); return process; }) as any);
    vi.spyOn(process, 'on').mockImplementation(((signal: string, fn: (...args: any[]) => void) => { runtime.hooks.set(signal, fn); return process; }) as any);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as any);
    if (role === 'api') await import('../../src/main.js');
    else if (role === 'enrollment') await import('../../src/infrastructure/jobs/enrollment.worker.js');
    else await import('../../src/infrastructure/jobs/transcription.worker.js');
    await vi.waitFor(() => expect(runtime.hooks.has('SIGTERM')).toBe(true));
    runtime.hooks.get('SIGTERM')!(); runtime.hooks.get('SIGINT')!();
    await Promise.resolve();
    const draining = tracker.isDraining();
    const closedEarly = runtime.app.close.mock.calls.length;
    complete();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(draining).toBe(true);
    expect(closedEarly).toBe(0);
    expect(runtime.app.enableShutdownHooks).not.toHaveBeenCalled();
    expect(runtime.app.close).toHaveBeenCalledOnce();
    expect(runtime.order.indexOf('telemetry')).toBeGreaterThanOrEqual(0);
    expect(runtime.order.indexOf('app-close')).toBeGreaterThan(runtime.order.indexOf('telemetry'));
  });

  it.each(['api', 'enrollment', 'transcription'])('does not report successful %s shutdown for unfinished work', async (role) => {
    vi.stubEnv('KAFKA_BROKER', 'test-broker');
    const tracker = new DrainTracker();
    const active = new Promise<void>(() => {});
    runtime.drainKafka.mockReturnValue(active);
    runtime.stopOutbox.mockResolvedValue(undefined);
    const worker = { stopAcceptingWork() {}, drain: () => active, onModuleDestroy: async () => {} };
    runtime.app = { get: (token: any) => token.name === 'DrainTracker' ? tracker : token.name === 'DrainInterceptor' ? new DrainInterceptor(tracker)
      : token.name === 'PrismaService' ? { $connect: async () => {} } : worker,
      use() {}, enableCors() {}, useGlobalFilters() {}, useGlobalInterceptors() {}, listen: async () => {}, close: vi.fn(),
    };
    vi.spyOn(process, 'once').mockImplementation(((signal: string, fn: (...args: any[]) => void) => { runtime.hooks.set(signal, fn); return process; }) as any);
    vi.spyOn(process, 'on').mockImplementation(((signal: string, fn: (...args: any[]) => void) => { runtime.hooks.set(signal, fn); return process; }) as any);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as any);
    if (role === 'api') await import('../../src/main.js');
    else if (role === 'enrollment') await import('../../src/infrastructure/jobs/enrollment.worker.js');
    else await import('../../src/infrastructure/jobs/transcription.worker.js');
    await vi.waitFor(() => expect(runtime.hooks.has('SIGTERM')).toBe(true));
    vi.useFakeTimers();
    runtime.hooks.get('SIGTERM')!();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(exit).toHaveBeenCalledWith(1);
    expect(runtime.app.close).not.toHaveBeenCalled();
    expect(runtime.order).toEqual([]);
  });
});
