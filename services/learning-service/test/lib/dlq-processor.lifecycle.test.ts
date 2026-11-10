import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createConsumer: vi.fn(),
  prisma: { failedEvent: { upsert: vi.fn() } },
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createConsumer: mocks.createConsumer,
}));

const { startDlqProcessor, stopDlqProcessor } = await import('../../src/infrastructure/messaging/dlq-processor.js');

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('Learning DLQ processor lifecycle', () => {
  it('waits for event persistence and offset commit before shutdown completes', async () => {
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
});
