import { describe, expect, it, vi } from 'vitest';
// Warm the module graph before timed lifecycle tests; each case still resets module state below.
import '../../src/infrastructure/messaging/kafka-consumer.js';

const mocks = vi.hoisted(() => ({
  createConsumer: vi.fn(),
  createProducer: vi.fn(),
  consumeTopicRoutes: vi.fn(),
  enqueueEnrollmentCreatedOutbox: vi.fn(),
  getCourseVersionById: vi.fn(),
  validateKafkaEvent: vi.fn((_schema: unknown, data: unknown) => data),
  prisma: { enrollment: { findFirst: vi.fn() }, $transaction: vi.fn() },
}));

vi.mock('../../src/infrastructure/messaging/outbox.js', () => ({ enqueueEnrollmentCreatedOutbox: mocks.enqueueEnrollmentCreatedOutbox }));
vi.mock('../../src/infrastructure/clients/course-client.js', () => ({ getCourseVersionById: mocks.getCourseVersionById }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createConsumer: mocks.createConsumer,
  createProducer: mocks.createProducer,
  consumeTopicRoutes: mocks.consumeTopicRoutes,
  validateKafkaEvent: mocks.validateKafkaEvent,
}));

async function loadKafkaConsumer() {
  vi.resetModules();
  return import('../../src/infrastructure/messaging/kafka-consumer.js');
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('Learning Kafka consumer lifecycle', () => {
  it('drains in-flight handlers before disconnecting the retry producer', async () => {
    vi.clearAllMocks();
    const { startKafkaConsumers, stopKafkaConsumers } = await loadKafkaConsumer();
    const transactionStarted = deferred<void>();
    const releaseTransaction = deferred<void>();
    const consumerDisconnected = deferred<void>();
    const disconnectOrder: string[] = [];
    const consumer = { disconnect: vi.fn(async () => { disconnectOrder.push('consumer'); consumerDisconnected.resolve(); }) };
    const producer = { disconnect: vi.fn(async () => { disconnectOrder.push('producer'); }) };
    mocks.createConsumer.mockResolvedValue(consumer);
    mocks.createProducer.mockResolvedValue(producer);
    mocks.enqueueEnrollmentCreatedOutbox.mockResolvedValue({ id: 'outbox-1', created: true });
    let handling: Promise<void> | undefined;
    mocks.consumeTopicRoutes.mockImplementation((_consumer, _producer, options) => {
      const route = options.routes[0] as { handler: (event: unknown) => Promise<void> };
      handling = route.handler({
        event_id: 'payment-event-1',
        trace_id: 'trace-1',
        data: { order_id: 'order-1', user_id: 'learner-1', course_id: 'course-1', course_version_id: 'version-1' },
      });
      return Promise.resolve();
    });
    mocks.prisma.enrollment.findFirst.mockResolvedValue(null);
    mocks.prisma.$transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
        transactionStarted.resolve();
        await releaseTransaction.promise;
        return callback({
          enrollment: { create: vi.fn().mockResolvedValue({ id: 'enrollment-1', enrolledAt: new Date() }) },
          enrollmentEntitlementSource: { upsert: vi.fn().mockResolvedValue({ enrollmentId: 'enrollment-1', courseVersionId: 'version-1' }) },
        });
      });

    await startKafkaConsumers(mocks.prisma as never);
    await transactionStarted.promise;
    expect(mocks.createProducer).toHaveBeenCalledOnce();
    expect(mocks.createConsumer).toHaveBeenCalledOnce();
    expect(mocks.consumeTopicRoutes).toHaveBeenCalledOnce();
    let shutdownFinished = false;
    const stopping = stopKafkaConsumers().finally(() => { shutdownFinished = true; });
    await consumerDisconnected.promise;
    await new Promise((resolve) => setImmediate(resolve));

    expect(shutdownFinished).toBe(false);
    expect(disconnectOrder).toEqual(['consumer']);
    expect(producer.disconnect).not.toHaveBeenCalled();
    releaseTransaction.resolve();
    await expect(handling).resolves.toBeUndefined();
    await stopping;
    expect(disconnectOrder).toEqual(['consumer', 'producer']);
  }, 15_000);

  it('retains the retry producer when startup cannot confirm consumer cleanup', async () => {
    vi.clearAllMocks();
    const { startKafkaConsumers, stopKafkaConsumers } = await loadKafkaConsumer();
    const disconnectOrder: string[] = [];
    const consumer = {
      disconnect: vi.fn()
        .mockImplementationOnce(async () => { disconnectOrder.push('consumer-start-failed'); throw new Error('disconnect failed'); })
        .mockImplementationOnce(async () => { disconnectOrder.push('consumer-stop'); }),
    };
    const producer = { disconnect: vi.fn(async () => { disconnectOrder.push('producer'); }) };
    mocks.createConsumer.mockResolvedValue(consumer);
    mocks.createProducer.mockResolvedValue(producer);
    mocks.consumeTopicRoutes.mockRejectedValue(new Error('consumer run failed'));

    await expect(startKafkaConsumers(mocks.prisma as never)).rejects.toThrow('KAFKA_START_CLEANUP_FAILED');
    expect(disconnectOrder).toEqual(['consumer-start-failed']);
    expect(producer.disconnect).not.toHaveBeenCalled();
    await expect(startKafkaConsumers(mocks.prisma as never)).rejects.toThrow('LEARNING_KAFKA_CONSUMER_STOPPING');
    expect(mocks.createProducer).toHaveBeenCalledOnce();

    await expect(stopKafkaConsumers()).rejects.toThrow('KAFKA_CONSUMER_SHUTDOWN_FAILED');
    expect(disconnectOrder).toEqual(['consumer-start-failed', 'consumer-stop', 'producer']);
  }, 15_000);
});
