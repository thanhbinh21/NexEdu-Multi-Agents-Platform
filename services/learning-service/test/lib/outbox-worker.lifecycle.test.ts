import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createProducer: vi.fn(), publishEvent: vi.fn(), recordPublishFailure: vi.fn(), refreshOutboxMetrics: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createProducer: mocks.createProducer,
  publishEvent: mocks.publishEvent,
}));
vi.mock('@lms/nestjs-common', () => ({
  currentTraceParent: vi.fn(() => '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01'),
  recordOwnerOutboxPublishFailure: mocks.recordPublishFailure,
}));
vi.mock('../../src/infrastructure/observability/outbox-metrics.js', () => ({ refreshLearningOutboxMetrics: mocks.refreshOutboxMetrics }));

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
  it('persists the active W3C parent context with a newly enqueued event', async () => {
    vi.clearAllMocks();
    const { enqueueQaQuestionCreatedOutbox } = await loadOutbox();
    const tx = { outboxEvent: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({ id: 'outbox-1' }),
    } };
    await enqueueQaQuestionCreatedOutbox(tx as never, {
      question_id: 'question-1', actor_user_id: 'student-1', recipient_user_id: 'instructor-1',
      course_id: '22222222-2222-4222-8222-222222222222', title: 'A question', created_at: '2026-11-11T10:00:00.000Z',
    });

    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ traceparent: '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01' }),
    }));
  });

  it('records an actual publish failure once', async () => {
    vi.clearAllMocks();
    const { startLearningOutboxWorker, stopLearningOutboxWorker } = await loadOutbox();
    const event = {
      id: '77777777-7777-4777-8777-777777777777', topic: 'learning.enrollment.created', eventKey: 'learner-1',
      dedupeKey: 'learning.enrollment.created:order-1:22222222-2222-4222-8222-222222222222',
      payload: { user_id: 'learner-1', course_id: '22222222-2222-4222-8222-222222222222',
        course_version_id: '33333333-3333-4333-8333-333333333333', order_id: 'order-1', enrolled_at: '2026-11-09T00:00:00.000Z' },
      status: 'PENDING', retryCount: 0, updatedAt: new Date('2026-11-09T00:00:00.000Z'),
      createdAt: new Date('2026-11-09T00:00:00.000Z'), traceId: null,
      traceparent: '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01', causationId: null,
    };
    const client = { outboxEvent: { updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([event]), update: vi.fn().mockResolvedValue({}) } };
    mocks.createProducer.mockResolvedValue({ disconnect: vi.fn().mockResolvedValue(undefined) });
    mocks.publishEvent.mockRejectedValue(new Error('broker unavailable'));

    await startLearningOutboxWorker(client as never);
    await stopLearningOutboxWorker();

    expect(mocks.recordPublishFailure).toHaveBeenCalledOnce();
    expect(mocks.refreshOutboxMetrics).toHaveBeenCalledOnce();
    expect(mocks.publishEvent).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(),
      expect.objectContaining({ traceParent: '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01' }));
    const claim = client.outboxEvent.updateMany.mock.calls.find(([args]) => args.data.status === 'PROCESSING');
    expect(client.outboxEvent.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: event.id, status: 'PROCESSING', updatedAt: claim![0].data.updatedAt },
      data: expect.objectContaining({ status: 'PENDING', lastError: 'OUTBOX_PUBLISH_FAILED' }) }));
  });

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
    releaseBatch.resolve([{ id: 'not-claimed-after-drain', status: 'PENDING', updatedAt: new Date() }]);
    await Promise.all([starting, stopping]);
    expect(stopped).toBe(true);
    expect(client.outboxEvent.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'not-claimed-after-drain' }) }));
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
