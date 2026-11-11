import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOPICS, type Consumer, type Producer } from '@lms/kafka-client';

const mocks = vi.hoisted(() => ({
  createConsumer: vi.fn(),
  createProducer: vi.fn(),
  createInstructorEarning: vi.fn(),
}));

vi.mock('../../src/lib/earnings-service.js', () => ({ createInstructorEarning: mocks.createInstructorEarning }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createConsumer: mocks.createConsumer,
  createProducer: mocks.createProducer,
}));

import { startKafkaConsumers, stopKafkaConsumers } from '../../src/lib/kafka-consumer.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('Payment Kafka retry shutdown', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs an admitted retry after backoff begins before consumer shutdown', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T00:00:00.000Z'));
    const activeDispatches = new Set<Promise<void>>();
    let eachMessage!: (payload: unknown) => Promise<void>;
    const consumer = {
      events: { END_BATCH_PROCESS: 'END_BATCH_PROCESS', GROUP_JOIN: 'GROUP_JOIN', DISCONNECT: 'DISCONNECT', CRASH: 'CRASH', STOP: 'STOP' },
      on: vi.fn(),
      subscribe: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(async (options: { eachMessage: (payload: unknown) => Promise<void> }) => {
        eachMessage = options.eachMessage;
      }),
      commitOffsets: vi.fn().mockResolvedValue(undefined),
      dispatch: (payload: unknown) => {
        const active = eachMessage(payload).finally(() => activeDispatches.delete(active));
        activeDispatches.add(active);
        return active;
      },
      disconnect: vi.fn(async () => {
        await Promise.allSettled([...activeDispatches]);
      }),
    };
    const producer = { send: vi.fn().mockResolvedValue(undefined), disconnect: vi.fn().mockResolvedValue(undefined) };
    const heartbeatStarted = deferred();
    const heartbeat = vi.fn(async () => heartbeatStarted.resolve());
    const eventId = '11111111-1111-4111-8111-111111111111';
    const orderId = '22222222-2222-4222-8222-222222222222';
    const retryMessage = {
      topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2,
      partition: 0,
      message: {
        offset: '7',
        key: Buffer.from(orderId),
        value: Buffer.from(JSON.stringify({
          event_id: eventId,
          event_type: TOPICS.PAYMENT_ORDER_COMPLETED,
          timestamp: new Date().toISOString(),
          trace_id: 'trace-payment-shutdown-retry',
          data: {
            order_id: orderId,
            user_id: 'learner-1',
            course_id: '33333333-3333-4333-8333-333333333333',
            course_version_id: '44444444-4444-4444-8444-444444444444',
            instructor_id: 'creator-1',
            amount: 250_000,
            currency: 'VND',
            payment_method: 'sepay',
            payment_reference: 'NEXEDU-ORDER-1',
            provider_transaction_id: 'sepay-transaction-1',
            paid_at: '2026-01-01T00:00:00.000Z',
          },
        })),
        headers: {
          'x-consumer-id': 'payment-service.earnings-writer',
          'x-retry-count': '2',
          'x-due-at': new Date(Date.now() + 5_000).toISOString(),
        },
      },
      heartbeat,
      pause: vi.fn(),
    };

    mocks.createConsumer.mockResolvedValue(consumer as unknown as Consumer);
    mocks.createProducer.mockResolvedValue(producer as unknown as Producer);
    mocks.createInstructorEarning.mockResolvedValue(undefined);
    await startKafkaConsumers({} as never);
    const delivery = consumer.dispatch(retryMessage);
    await heartbeatStarted.promise;
    await vi.advanceTimersByTimeAsync(0);

    const stopping = stopKafkaConsumers();
    await vi.advanceTimersByTimeAsync(5_000);
    await delivery;
    await stopping;

    expect(mocks.createInstructorEarning).toHaveBeenCalledOnce();
    expect(producer.send).not.toHaveBeenCalled();
    expect(consumer.commitOffsets).toHaveBeenCalledOnce();
    expect(consumer.disconnect).toHaveBeenCalledOnce();
    expect(consumer.run).toHaveBeenCalledOnce();
  });
});
