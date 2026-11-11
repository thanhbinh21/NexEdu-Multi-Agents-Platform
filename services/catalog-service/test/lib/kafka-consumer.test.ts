import { describe, it, expect, vi } from 'vitest';
import { EnrollmentCreatedSchema, validateKafkaEvent } from '@lms/kafka-client';

const kafkaMocks = vi.hoisted(() => ({
  createConsumer: vi.fn(),
  createProducer: vi.fn(),
  consumeTopicRoutes: vi.fn(),
}));

vi.mock('@lms/kafka-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/kafka-client')>();
  return {
    ...actual,
    createConsumer: kafkaMocks.createConsumer,
    createProducer: kafkaMocks.createProducer,
    consumeTopicRoutes: kafkaMocks.consumeTopicRoutes,
  };
});

vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

describe('Course Service Kafka Consumer DLQ & Event Handling (IMP-030)', () => {
  it('pauses fetches and drains active handlers without closing producer resources early', async () => {
    vi.resetModules(); vi.clearAllMocks();
    let finish!: () => void;
    const consumer = { pause: vi.fn(), stop: vi.fn(() => new Promise<void>((resolve) => { finish = resolve; })), disconnect: vi.fn() };
    const producer = { disconnect: vi.fn() };
    kafkaMocks.createConsumer.mockResolvedValue(consumer); kafkaMocks.createProducer.mockResolvedValue(producer);
    kafkaMocks.consumeTopicRoutes.mockResolvedValue(undefined);
    const worker = await import('../../src/lib/kafka-consumer.js');
    await worker.startKafkaConsumers({} as never);
    worker.stopAcceptingKafkaWork();
    expect(consumer.pause.mock.calls[0][0]).toHaveLength(5);
    let done = false;
    const draining = worker.drainKafkaConsumers().then(() => { done = true; });
    await vi.waitFor(() => expect(consumer.stop).toHaveBeenCalled());
    expect(done).toBe(false); expect(producer.disconnect).not.toHaveBeenCalled();
    finish(); await draining;
    expect(consumer.disconnect).not.toHaveBeenCalled();
  });
  it('should validate valid learning.enrollment.created event data', () => {
    const validData = {
      order_id: 'order-123',
      user_id: 'user-456',
      course_id: '22222222-2222-4222-8222-222222222222',
      course_version_id: '33333333-3333-4333-8333-333333333333',
      enrolled_at: '2026-05-23T00:00:05.000Z',
    };

    const validated = validateKafkaEvent(
      EnrollmentCreatedSchema,
      validData,
      'learning.enrollment.created',
      { error: vi.fn(), warn: vi.fn(), info: vi.fn() } as any,
    );

    expect(validated).toBeDefined();
    expect(validated?.order_id).toBe('order-123');
    expect(validated?.user_id).toBe('user-456');
    expect(validated?.course_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(validated?.enrolled_at).toBe('2026-05-23T00:00:05.000Z');
  });

  it('should reject malformed learning.enrollment.created event data', () => {
    const invalidData = {
      order_id: 'order-123',
      // missing user_id and course_id
    };

    const validated = validateKafkaEvent(
      EnrollmentCreatedSchema,
      invalidData,
      'learning.enrollment.created',
      { error: vi.fn(), warn: vi.fn(), info: vi.fn() } as any,
    );

    expect(validated).toBeNull();
  });

  it('uses the injected owner client for consumption and replay, preserving duplicate idempotency', async () => {
    vi.clearAllMocks();
    vi.resetModules();
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    const consumer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    kafkaMocks.createProducer.mockResolvedValue(producer);
    kafkaMocks.createConsumer.mockResolvedValue(consumer);
    kafkaMocks.consumeTopicRoutes.mockResolvedValue(undefined);

    const enrollmentSignalCreate = vi.fn().mockResolvedValue({});
    const courseUpdate = vi.fn().mockResolvedValue({});
    const prisma = {
      $transaction: vi.fn()
        .mockImplementationOnce(async (operations: Promise<unknown>[]) => Promise.all(operations))
        .mockRejectedValueOnce({ code: 'P2002' })
        .mockRejectedValueOnce({ code: 'P2002' }),
      enrollmentSignal: { create: enrollmentSignalCreate },
      course: { update: courseUpdate },
    };
    const { replayEnrollmentCreatedEvent, startKafkaConsumers, stopKafkaConsumers } = await import('../../src/lib/kafka-consumer.js');
    const data = {
      order_id: 'order-owner-prisma',
      user_id: 'user-456',
      course_id: '22222222-2222-4222-8222-222222222222',
      course_version_id: '33333333-3333-4333-8333-333333333333',
      enrolled_at: '2026-05-23T00:00:05.000Z',
    };

    await startKafkaConsumers(prisma as never);
    const route = kafkaMocks.consumeTopicRoutes.mock.calls[0][2].routes[0];
    await route.handler({ data, trace_id: 'trace-consumer' });
    await expect(replayEnrollmentCreatedEvent(prisma as never, {
      event_id: 'event-owner-prisma',
      event_type: 'learning.enrollment.created',
      timestamp: '2026-05-23T00:00:05.000Z',
      trace_id: 'trace-replay',
      data,
    })).resolves.toBeUndefined();

    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(enrollmentSignalCreate).toHaveBeenCalledTimes(2);
    expect(courseUpdate).toHaveBeenCalledTimes(2);
    await stopKafkaConsumers();
  });

  it('waits for in-flight Kafka startup and disconnects resources before stop resolves', async () => {
    vi.clearAllMocks();
    vi.resetModules();
    let resolveProducer!: (producer: { disconnect: ReturnType<typeof vi.fn> }) => void;
    const producerStartup = new Promise<{ disconnect: ReturnType<typeof vi.fn> }>((resolve) => { resolveProducer = resolve; });
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    const consumer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    kafkaMocks.createProducer.mockReturnValue(producerStartup);
    kafkaMocks.createConsumer.mockResolvedValue(consumer);
    kafkaMocks.consumeTopicRoutes.mockResolvedValue(undefined);
    const { startKafkaConsumers, stopKafkaConsumers } = await import('../../src/lib/kafka-consumer.js');

    const start = startKafkaConsumers({} as never);
    let stopped = false;
    const stop = stopKafkaConsumers().then(() => { stopped = true; });
    await Promise.resolve();
    expect(stopped).toBe(false);

    resolveProducer(producer);
    await Promise.all([start, stop]);

    expect(kafkaMocks.createConsumer).not.toHaveBeenCalled();
    expect(producer.disconnect).toHaveBeenCalledOnce();
    expect(consumer.disconnect).not.toHaveBeenCalled();
  });

  it('keeps the producer connected until the consumer finishes disconnecting', async () => {
    vi.clearAllMocks();
    vi.resetModules();
    let finishConsumerDisconnect!: () => void;
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    const consumer = {
      disconnect: vi.fn(() => new Promise<void>((resolve) => { finishConsumerDisconnect = resolve; })),
    };
    kafkaMocks.createProducer.mockResolvedValue(producer);
    kafkaMocks.createConsumer.mockResolvedValue(consumer);
    kafkaMocks.consumeTopicRoutes.mockResolvedValue(undefined);
    const { startKafkaConsumers, stopKafkaConsumers } = await import('../../src/lib/kafka-consumer.js');

    await startKafkaConsumers({} as never);
    const stop = stopKafkaConsumers();
    await vi.waitFor(() => expect(consumer.disconnect).toHaveBeenCalledOnce());

    const producerStayedConnected = producer.disconnect.mock.calls.length === 0;
    finishConsumerDisconnect();
    await stop;

    expect(producerStayedConnected).toBe(true);
    expect(producer.disconnect).toHaveBeenCalledOnce();
  });

  it('disconnects the producer even when consumer shutdown fails', async () => {
    vi.clearAllMocks();
    vi.resetModules();
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    const consumer = { disconnect: vi.fn().mockRejectedValue(new Error('consumer disconnect failed')) };
    kafkaMocks.createProducer.mockResolvedValue(producer);
    kafkaMocks.createConsumer.mockResolvedValue(consumer);
    kafkaMocks.consumeTopicRoutes.mockResolvedValue(undefined);
    const { startKafkaConsumers, stopKafkaConsumers } = await import('../../src/lib/kafka-consumer.js');

    await startKafkaConsumers({} as never);

    await expect(stopKafkaConsumers()).rejects.toThrow('KAFKA_CONSUMER_SHUTDOWN_FAILED');
    expect(producer.disconnect).toHaveBeenCalledOnce();
  });

  it('does not create replacement clients after startup cleanup fails', async () => {
    vi.clearAllMocks();
    vi.resetModules();
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    const consumer = {
      disconnect: vi.fn()
        .mockRejectedValueOnce(new Error('consumer disconnect failed'))
        .mockResolvedValue(undefined),
    };
    kafkaMocks.createProducer.mockResolvedValue(producer);
    kafkaMocks.createConsumer.mockResolvedValue(consumer);
    kafkaMocks.consumeTopicRoutes.mockRejectedValueOnce(new Error('consumer startup failed'));
    const { startKafkaConsumers, stopKafkaConsumers } = await import('../../src/lib/kafka-consumer.js');

    await expect(startKafkaConsumers({} as never)).rejects.toThrow('KAFKA_START_CLEANUP_FAILED');
    await expect(startKafkaConsumers({} as never)).rejects.toThrow('KAFKA_CONSUMER_STOPPING');
    expect(kafkaMocks.createProducer).toHaveBeenCalledOnce();
    expect(consumer.disconnect).toHaveBeenCalledOnce();
    expect(producer.disconnect).toHaveBeenCalledOnce();

    await expect(stopKafkaConsumers()).rejects.toThrow('KAFKA_CONSUMER_SHUTDOWN_FAILED');
    expect(consumer.disconnect).toHaveBeenCalledTimes(2);
    expect(producer.disconnect).toHaveBeenCalledOnce();
  });
});
