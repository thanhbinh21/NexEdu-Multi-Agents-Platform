import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createConsumer: vi.fn(),
  prisma: { failedEvent: { upsert: vi.fn() } },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@lms/logger', () => ({ logger: mocks.logger }));

vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createConsumer: mocks.createConsumer,
}));

async function loadProcessor() {
  vi.resetAllMocks();
  vi.resetModules();
  return import('../../src/infrastructure/messaging/dlq-processor.js');
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('Learning DLQ processor lifecycle', () => {
  it('waits for event persistence and offset commit before shutdown completes', async () => {
    const { startDlqProcessor, stopDlqProcessor } = await loadProcessor();
    const upsertStarted = deferred<void>();
    const releaseUpsert = deferred<void>();
    const actions: string[] = [];
    let eachMessage!: (payload: unknown) => Promise<void>;
    const consumer = {
      subscribe: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(async (options: { eachMessage: (payload: unknown) => Promise<void> }) => {
        eachMessage = options.eachMessage;
        void eachMessage({
          topic: 'system.dead-letter',
          partition: 0,
          message: {
            value: Buffer.from(JSON.stringify({ event_id: 'event-1', trace_id: 'trace-1', event_type: 'payment.order.completed' })),
            headers: {},
            offset: '2',
          },
        });
      }),
      commitOffsets: vi.fn(async () => { actions.push('commit'); }),
      disconnect: vi.fn(async () => { actions.push('disconnect'); }),
    };
    mocks.createConsumer.mockResolvedValue(consumer);
    mocks.prisma.failedEvent.upsert.mockImplementation(async () => {
      upsertStarted.resolve();
      await releaseUpsert.promise;
      return { payload: { event_id: 'event-1', trace_id: 'trace-1', event_type: 'payment.order.completed' }, retryCount: 0 };
    });

    await startDlqProcessor(mocks.prisma as never);
    await upsertStarted.promise;
    const stopping = stopDlqProcessor();
    await Promise.resolve();

    expect(actions).toEqual(['disconnect']);
    releaseUpsert.resolve();
    await stopping;
    expect(actions).toEqual(['disconnect', 'commit']);
  });

  it('preserves the first DLQ evidence across claimed, replayed, and differently-owned duplicates', async () => {
    const { startDlqProcessor, stopDlqProcessor } = await loadProcessor();
    let eachMessage!: (payload: unknown) => Promise<void>;
    const consumer = {
      subscribe: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(async (options: { eachMessage: (payload: unknown) => Promise<void> }) => { eachMessage = options.eachMessage; }),
      commitOffsets: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    mocks.createConsumer.mockResolvedValue(consumer);

    const originalPayload = { event_id: 'event-duplicate', event_type: 'payment.order.completed', data: { order_id: 'order-first' } };
    mocks.prisma.failedEvent.upsert
      .mockResolvedValueOnce({ retryCount: 2, payload: originalPayload, status: 'PENDING' })
      .mockResolvedValueOnce({ retryCount: 3, payload: originalPayload, status: 'CLAIMED' })
      .mockResolvedValueOnce({ retryCount: 4, payload: originalPayload, status: 'REPLAYED' })
      .mockResolvedValueOnce({ retryCount: 7, payload: originalPayload, status: 'PENDING' });

    const delivery = (consumerId: string, retryCount: number, payload: unknown, offset: string) => ({
      topic: 'system.dead-letter',
      partition: 0,
      message: {
        value: Buffer.from(JSON.stringify(payload)),
        headers: {
          'x-original-topic': Buffer.from('payment.order.completed'),
          'x-consumer-id': Buffer.from(consumerId),
          'x-event-id': Buffer.from('event-duplicate'),
          'x-retry-count': Buffer.from(String(retryCount)),
        },
        offset,
      },
    });

    await startDlqProcessor(mocks.prisma as never);
    await eachMessage(delivery('consumer-a', 2, originalPayload, '1'));
    await eachMessage(delivery('consumer-a', 99, { ...originalPayload, data: { order_id: 'conflicting-order' } }, '2'));
    await eachMessage(delivery('consumer-a', 0, originalPayload, '3'));
    await eachMessage(delivery('consumer-b', 7, originalPayload, '4'));
    await stopDlqProcessor();

    const calls = mocks.prisma.failedEvent.upsert.mock.calls;
    expect(calls[0][0]).toMatchObject({
      where: { topic_consumerId_eventId: { topic: 'payment.order.completed', consumerId: 'consumer-a', eventId: 'event-duplicate' } },
      create: { retryCount: 2, payload: originalPayload },
    });
    expect(calls[1][0].update).toEqual({});
    expect(calls[2][0].update).toEqual({});
    expect(calls[3][0]).toMatchObject({
      where: { topic_consumerId_eventId: { topic: 'payment.order.completed', consumerId: 'consumer-b', eventId: 'event-duplicate' } },
      create: { retryCount: 7 },
    });
    expect(mocks.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'DLQ_EVENT_CONTENT_MISMATCH' }),
      expect.any(String),
    );
    expect(JSON.stringify(mocks.logger.error.mock.calls)).not.toContain('conflicting-order');
  });
});
