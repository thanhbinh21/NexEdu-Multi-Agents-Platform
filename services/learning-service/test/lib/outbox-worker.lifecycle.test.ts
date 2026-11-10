import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createProducer: vi.fn(), publishEvent: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createProducer: mocks.createProducer,
  publishEvent: mocks.publishEvent,
}));

async function loadOutbox() {
  vi.resetModules();
  return import('../../src/infrastructure/messaging/outbox.js');
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

describe('Learning outbox worker lifecycle', () => {
  it('waits for an active batch before shutdown completes', async () => {
    vi.clearAllMocks();
    const { startLearningOutboxWorker, stopLearningOutboxWorker } = await loadOutbox();
    const batchStarted = deferred<void>();
    const releaseBatch = deferred<unknown[]>();
    const client = { outboxEvent: { updateMany: vi.fn().mockResolvedValue({ count: 0 }), findMany: vi.fn() } };
    client.outboxEvent.findMany.mockImplementation(() => {
      batchStarted.resolve();
      return releaseBatch.promise;
    });
    let stopped = false;

    const starting = startLearningOutboxWorker(client as never);
    await batchStarted.promise;
    const stopping = stopLearningOutboxWorker().then(() => { stopped = true; });
    await Promise.resolve();

    expect(stopped).toBe(false);
    releaseBatch.resolve([]);
    await Promise.all([starting, stopping]);
    expect(stopped).toBe(true);
  });

  it('disconnects the producer after a rejected batch settles during shutdown', async () => {
    vi.useFakeTimers();
    try {
      vi.clearAllMocks();
      const { startLearningOutboxWorker, stopLearningOutboxWorker } = await loadOutbox();
      const batchStarted = deferred<void>();
      const releaseBatch = deferred<unknown[]>();
      const event = {
        id: '77777777-7777-4777-8777-777777777777',
        topic: 'learning.enrollment.created',
        eventKey: 'learner-1',
        dedupeKey: 'learning.enrollment.created:order-1:22222222-2222-4222-8222-222222222222',
        payload: {
          user_id: 'learner-1',
          course_id: '22222222-2222-4222-8222-222222222222',
          course_version_id: '33333333-3333-4333-8333-333333333333',
          order_id: 'order-1',
          enrolled_at: '2026-11-09T00:00:00.000Z',
        },
        status: 'PENDING',
        retryCount: 0,
        updatedAt: new Date('2026-11-09T00:00:00.000Z'),
        createdAt: new Date('2026-11-09T00:00:00.000Z'),
        traceId: null,
        causationId: null,
      };
      const findMany = vi.fn()
        .mockResolvedValueOnce([event])
        .mockImplementationOnce(() => {
          batchStarted.resolve();
          return releaseBatch.promise;
        });
      const disconnectOrder: string[] = [];
      const producer = { disconnect: vi.fn(async () => { disconnectOrder.push('producer'); }) };
      mocks.createProducer.mockResolvedValue(producer);
      mocks.publishEvent.mockResolvedValue(undefined);
      const client = {
        outboxEvent: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          findMany,
          update: vi.fn().mockResolvedValue({}),
        },
      };

      await startLearningOutboxWorker(client as never);
      await vi.advanceTimersByTimeAsync(5_000);
      await batchStarted.promise;
      const stopping = stopLearningOutboxWorker();
      await Promise.resolve();
      expect(producer.disconnect).not.toHaveBeenCalled();

      releaseBatch.reject(new Error('development query failed'));
      await expect(stopping).rejects.toThrow('LEARNING_OUTBOX_SHUTDOWN_FAILED');
      expect(producer.disconnect).toHaveBeenCalledOnce();
      expect(disconnectOrder).toEqual(['producer']);
    } finally {
      vi.useRealTimers();
    }
  });
});
