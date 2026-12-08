import { afterEach, expect, it, vi } from 'vitest';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';

const mocks = vi.hoisted(() => ({ create: vi.fn(), stop: vi.fn().mockResolvedValue(undefined), telemetry: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@nestjs/core', async (importOriginal) => ({ ...await importOriginal<object>(), NestFactory: { create: mocks.create } }));
vi.mock('../src/app.module.js', () => ({ AppModule: class {} }));
vi.mock('../src/infrastructure/runtime/load-env.js', () => ({}));
vi.mock('@lms/env-validator', () => ({ validateLearningServiceEnv: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }, shutdownTelemetry: mocks.telemetry }));
vi.mock('../src/infrastructure/messaging/outbox.js', () => ({ startLearningOutboxWorker: vi.fn(), stopLearningOutboxWorker: mocks.stop }));
vi.mock('../src/infrastructure/messaging/kafka-consumer.js', () => ({ startKafkaConsumers: vi.fn(), stopKafkaConsumers: mocks.stop }));
vi.mock('../src/infrastructure/messaging/dlq-processor.js', () => ({ startDlqProcessor: vi.fn(), stopDlqProcessor: mocks.stop }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

it('marks draining and waits for current HTTP work before closing the Learning owner', async () => {
  for (const key of ['DATABASE_URL', 'COURSE_SERVICE_URL', 'INTERNAL_SERVICE_SECRET']) vi.stubEnv(key, 'unit-placeholder');
  vi.stubEnv('KAFKA_BROKER', '');
  const drain = new DrainTracker();
  let release!: () => void;
  drain.track(new Promise<void>(resolve => { release = resolve; }));
  let terminate: (() => void) | undefined;
  vi.spyOn(process, 'once').mockImplementation(((signal: string, handler: () => void) => {
    if (signal === 'SIGTERM') terminate = handler;
    return process;
  }) as typeof process.once);
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  const close = vi.fn().mockResolvedValue(undefined);
  mocks.create.mockResolvedValue({
    get: (token: { name: string }) => token === DrainTracker ? drain : token === DrainInterceptor ? new DrainInterceptor(drain) : {},
    use: vi.fn(), enableCors: vi.fn(), useGlobalFilters: vi.fn(), useGlobalInterceptors: vi.fn(), listen: vi.fn(), close,
    getHttpServer: () => ({ close: (done: () => void) => done() }),
  });
  await import('../src/main.js');
  await vi.waitFor(() => expect(terminate).toBeTypeOf('function'));
  try {
    terminate!();
    await Promise.resolve();
    expect(drain.isDraining()).toBe(true);
    expect(close).not.toHaveBeenCalled();
  } finally { release(); }
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mocks.telemetry).toHaveBeenCalledOnce();
});
