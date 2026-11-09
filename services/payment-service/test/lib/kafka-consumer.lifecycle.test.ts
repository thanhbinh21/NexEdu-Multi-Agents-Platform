import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createConsumer: vi.fn(),
  createProducer: vi.fn(),
  consumeTopicRoutes: vi.fn(),
  createInstructorEarning: vi.fn(),
}));

vi.mock('../../src/lib/earnings-service.js', () => ({ createInstructorEarning: mocks.createInstructorEarning }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createConsumer: mocks.createConsumer,
  createProducer: mocks.createProducer,
  consumeTopicRoutes: mocks.consumeTopicRoutes,
}));

async function loadKafkaConsumer() {
  vi.resetModules();
  return import('../../src/lib/kafka-consumer.js');
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('Payment Kafka consumer lifecycle', () => {
  it('drains an in-flight earning handler before disconnecting the retry producer', async () => {
    vi.clearAllMocks();
    const { startKafkaConsumers, stopKafkaConsumers } = await loadKafkaConsumer();
    const handlerStarted = deferred();
    const releaseHandler = deferred();
    const consumerDisconnected = deferred();
    const disconnectOrder: string[] = [];
    const consumer = { disconnect: vi.fn(async () => { disconnectOrder.push('consumer'); consumerDisconnected.resolve(); }) };
    const producer = { disconnect: vi.fn(async () => { disconnectOrder.push('producer'); }) };
    let routeHandler!: (event: unknown) => Promise<void>;

    mocks.createConsumer.mockResolvedValue(consumer);
    mocks.createProducer.mockResolvedValue(producer);
    mocks.consumeTopicRoutes.mockImplementation((_consumer, _producer, options) => {
      routeHandler = options.routes.find((route: { topic: string }) => route.topic === 'payment.order.completed').handler;
      return Promise.resolve();
    });
    mocks.createInstructorEarning.mockImplementation(async () => {
      handlerStarted.resolve();
      await releaseHandler.promise;
    });

    await startKafkaConsumers({} as never);
    const handler = routeHandler({
      trace_id: 'trace-payment-drain',
      data: {
        order_id: '11111111-1111-4111-8111-111111111111',
        user_id: 'learner-1',
        course_id: '22222222-2222-4222-8222-222222222222',
        course_version_id: '33333333-3333-4333-8333-333333333333',
        instructor_id: 'creator-1',
        amount: 250_000,
        currency: 'VND',
        payment_method: 'sepay',
        payment_reference: 'NEXEDU-ORDER-1',
        provider_transaction_id: 'sepay-transaction-1',
        paid_at: '2026-01-01T00:00:00.000Z',
      },
    });
    await handlerStarted.promise;

    const stopping = stopKafkaConsumers();
    await consumerDisconnected.promise;
    await new Promise((resolve) => setImmediate(resolve));
    try {
      expect(disconnectOrder).toEqual(['consumer']);
    } finally {
      releaseHandler.resolve();
    }

    await handler;
    await stopping;
    expect(disconnectOrder).toEqual(['consumer', 'producer']);
  });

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

    await expect(startKafkaConsumers({} as never)).rejects.toThrow('PAYMENT_KAFKA_START_CLEANUP_FAILED');
    expect(disconnectOrder).toEqual(['consumer-start-failed']);
    expect(producer.disconnect).not.toHaveBeenCalled();
    await expect(startKafkaConsumers({} as never)).rejects.toThrow('PAYMENT_KAFKA_CLEANUP_PENDING');
    expect(mocks.createProducer).toHaveBeenCalledOnce();

    await expect(stopKafkaConsumers()).resolves.toBeUndefined();
    expect(disconnectOrder).toEqual(['consumer-start-failed', 'consumer-stop', 'producer']);
  });
});
