import { afterEach, expect, it, vi } from 'vitest';
import { DrainInterceptor, DrainTracker } from '@lms/nestjs-common';

const mocks = vi.hoisted(() => ({ create: vi.fn(), stop: vi.fn().mockResolvedValue(undefined), telemetry: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@nestjs/core', () => ({ NestFactory: { create: mocks.create } }));
vi.mock('../src/app.module.js', () => ({ AppModule: class {} }));
vi.mock('../src/lib/load-env.js', () => ({}));
vi.mock('@lms/env-validator', () => ({ validatePaymentServiceEnv: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }, shutdownTelemetry: mocks.telemetry }));
vi.mock('../src/lib/sepay.js', () => ({ loadSePayConfig: vi.fn() }));
vi.mock('../src/lib/outbox.js', () => ({ startPaymentOutboxWorker: vi.fn(), stopPaymentOutboxWorker: mocks.stop }));
vi.mock('../src/lib/notification-outbox.js', () => ({ startPaymentNotificationOutboxWorker: vi.fn(), stopPaymentNotificationOutboxWorker: mocks.stop }));
vi.mock('../src/lib/kafka-consumer.js', () => ({ startKafkaConsumers: vi.fn(), stopKafkaConsumers: mocks.stop }));
vi.mock('../src/lib/earnings-service.js', () => ({ startEarningReleaseWorker: vi.fn(), stopEarningReleaseWorker: mocks.stop }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

it('marks draining and waits for current HTTP work before closing the Payment owner', async () => {
  vi.stubEnv('PAYMENT_EMBEDDED_WORKERS', 'false');
  vi.stubEnv('KAFKA_BROKER', '');
  const drain = new DrainTracker();
  let release!: () => void;
  drain.track(new Promise<void>(resolve => { release = resolve; }));
  let terminate: (() => void) | undefined;
  vi.spyOn(process, 'on').mockImplementation(((signal: string, handler: () => void) => {
    if (signal === 'SIGTERM') terminate = handler;
    return process;
  }) as typeof process.on);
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
