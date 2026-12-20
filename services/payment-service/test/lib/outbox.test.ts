import { Prisma } from '../../src/generated/prisma/index.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({
  recordPublishFailure: vi.fn(),
  refreshOutboxMetrics: vi.fn(),
  writeAuditLog: vi.fn(async () => true),
  fetchWithTimeout: vi.fn(),
  outboxEvent: {
    updateMany: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@lms/nestjs-common', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/nestjs-common')>(),
  recordOwnerOutboxPublishFailure: database.recordPublishFailure,
}));
vi.mock('../../src/lib/audit.js', () => ({ writeAuditLog: database.writeAuditLog }));
vi.mock('../../src/lib/http.js', () => ({ fetchWithTimeout: database.fetchWithTimeout }));
vi.mock('../../src/observability/outbox-metrics.js', () => ({ refreshPaymentOutboxMetrics: database.refreshOutboxMetrics }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createProducer: vi.fn(),
  publishEvent: vi.fn(),
}));

import { createProducer, publishEvent } from '@lms/kafka-client';
import { logger } from '@lms/logger';
import {
  enqueueFinanceNotificationOutbox,
  enqueuePaymentCompletedOutbox,
  OutboxRecoveryError,
  prunePublishedPaymentOutboxPayloads,
  requeuePaymentOutboxCommand,
  startPaymentOutboxWorker,
  stopPaymentOutboxWorker,
} from '../../src/lib/outbox.js';

const event = {
  order_id: '11111111-1111-4111-8111-111111111111',
  user_id: 'user-1',
  course_id: '22222222-2222-4222-8222-222222222222',
  course_version_id: '33333333-3333-4333-8333-333333333333',
  instructor_id: 'instructor-1',
  amount: 250_000,
  currency: 'VND',
  payment_method: 'sepay' as const,
  payment_reference: 'NEXEDU-ORDER-1',
  provider_transaction_id: 'sepay-transaction-1',
  paid_at: '2026-01-01T00:00:00.000Z',
};

describe('payment completed outbox dedupe', () => {
  let tx: {
    outboxEvent: {
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    tx = {
      outboxEvent: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
    };
  });

  afterEach(async () => {
    await stopPaymentOutboxWorker();
    vi.useRealTimers();
  });

  it('returns the existing event without creating a duplicate', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue({ id: 'outbox-existing' });

    await expect(enqueuePaymentCompletedOutbox(tx as never, event, 'trace-1')).resolves.toEqual({
      id: 'outbox-existing',
      created: false,
    });
    expect(tx.outboxEvent.findUnique).toHaveBeenCalledWith({
      where: { dedupeKey: `payment.order.completed:${event.order_id}` },
      select: { id: true },
    });
    expect(tx.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('creates one pending event with an order-scoped dedupe key', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue(null);
    tx.outboxEvent.upsert.mockResolvedValue({ id: 'outbox-new' });

    await expect(enqueuePaymentCompletedOutbox(tx as never, event, 'trace-2')).resolves.toEqual({
      id: 'outbox-new',
      created: true,
    });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith({
      where: { dedupeKey: `payment.order.completed:${event.order_id}` },
      create: expect.objectContaining({
        topic: 'payment.order.completed',
        eventKey: event.order_id,
        dedupeKey: `payment.order.completed:${event.order_id}`,
        traceId: 'trace-2',
      }),
      update: {},
      select: { id: true },
    });
  });

  it('rejects malformed wire payload before writing outbox state', async () => {
    await expect(enqueuePaymentCompletedOutbox(tx as never, { ...event, course_version_id: '' }, 'trace-invalid'))
      .rejects.toThrow('Invalid payment.order.completed payload');
    expect(tx.outboxEvent.findUnique).not.toHaveBeenCalled();
    expect(tx.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('writes only allowlisted payout notification data to the transactional outbox', async () => {
    tx.outboxEvent.findUnique.mockResolvedValue(null);
    tx.outboxEvent.upsert.mockResolvedValue({ id: 'outbox-payout' });
    const payload = {
      payout_id: '55555555-5555-4555-8555-555555555555',
      creator_id: 'creator-1',
      amount_vnd: 50_000,
      requested_at: '2026-10-22T00:00:00.000Z',
    };

    await expect(enqueueFinanceNotificationOutbox(tx as never, 'payment.payout.requested.v1', payload, 'trace-payout'))
      .resolves.toEqual({ id: 'outbox-payout', created: true });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: `payment.payout.requested.v1:${payload.payout_id}` },
      create: expect.objectContaining({
        topic: 'payment.payout.requested.v1',
        eventKey: payload.payout_id,
        traceId: 'trace-payout',
        payload,
      }),
    }));
    await expect(enqueueFinanceNotificationOutbox(tx as never, 'payment.payout.requested.v1', {
      ...payload,
      bank_account: '1234567890',
    } as never)).rejects.toThrow('INVALID_EVENT_PAYLOAD');
  });

  it('binds final publication to the exact processing claim', async () => {
    const updatedAt = new Date(Date.now() - 1000);
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.findMany.mockResolvedValueOnce([{
      id: '44444444-4444-4444-8444-444444444444', topic: 'payment.order.completed',
      eventKey: event.order_id, dedupeKey: 'payment.order.completed:' + event.order_id,
      payload: event, status: 'PENDING', retryCount: 0, updatedAt,
    }]);
    vi.mocked(createProducer).mockResolvedValue({ disconnect: vi.fn() } as never);
    vi.mocked(publishEvent).mockResolvedValue(undefined as never);
    database.outboxEvent.update.mockResolvedValue({});
    await startPaymentOutboxWorker(database as never);
    await stopPaymentOutboxWorker();
    const claim = database.outboxEvent.updateMany.mock.calls.find(([request]) => request.where.id)?.[0];
    expect(claim.data.updatedAt.getTime()).toBeGreaterThan(updatedAt.getTime());
    expect(database.outboxEvent.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: '44444444-4444-4444-8444-444444444444', status: 'PROCESSING', updatedAt: claim.data.updatedAt },
    }));
  });

  it('does not schedule a retry when publication completes after its claim was replaced', async () => {
    const row = {
      id: '44444444-4444-4444-8444-444444444444', topic: 'payment.order.completed',
      eventKey: event.order_id, dedupeKey: 'payment.order.completed:' + event.order_id,
      payload: event, status: 'PENDING', retryCount: 0, updatedAt: new Date(Date.now() - 1000),
    };
    database.outboxEvent.findMany.mockResolvedValueOnce([row]);
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.update.mockRejectedValue({ code: 'P2025' });
    vi.mocked(createProducer).mockResolvedValue({ disconnect: vi.fn() } as never);
    vi.mocked(publishEvent).mockResolvedValue(undefined as never);
    await startPaymentOutboxWorker(database as never);
    await stopPaymentOutboxWorker();
    expect(database.outboxEvent.update).toHaveBeenCalledOnce();
    expect(database.outboxEvent.update.mock.calls[0][0].data.status).toBe('PUBLISHED');
    expect(database.recordPublishFailure).not.toHaveBeenCalled();
  });

  it('retries a failed Kafka publish and marks the same outbox event published once delivery succeeds', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-22T00:00:00.000Z'));
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    vi.mocked(createProducer).mockResolvedValue(producer as never);
    vi.mocked(publishEvent)
      .mockRejectedValueOnce(new Error('Kafka temporarily unavailable'))
      .mockResolvedValueOnce(undefined as never);
    const eventId = '44444444-4444-4444-8444-444444444444';
    const pending = {
      id: eventId,
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: event,
      traceId: 'trace-outbox-retry',
      retryCount: 0,
      status: 'PENDING',
      updatedAt: new Date('2026-10-21T23:59:00.000Z'),
    };
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.findMany
      .mockResolvedValueOnce([pending])
      .mockResolvedValueOnce([{
        ...pending,
        retryCount: 1,
        nextAttemptAt: new Date('2026-10-22T00:00:10.001Z'),
        updatedAt: new Date('2026-10-22T00:00:00.000Z'),
      }]);
    database.outboxEvent.update.mockResolvedValue({});

    await startPaymentOutboxWorker(database as never);
    await stopPaymentOutboxWorker();
    expect(database.recordPublishFailure).toHaveBeenCalledOnce();
    expect(database.refreshOutboxMetrics).toHaveBeenCalledOnce();

    expect(database.outboxEvent.update).toHaveBeenNthCalledWith(1, {
      where: { id: eventId, status: 'PROCESSING', updatedAt: expect.any(Date) },
      data: expect.objectContaining({
        status: 'PENDING',
        retryCount: 1,
        nextAttemptAt: expect.any(Date),
        lastError: 'OUTBOX_PUBLISH_FAILED',
      }),
    });
    const scheduledRetry = database.outboxEvent.update.mock.calls[0]![0].data.nextAttemptAt as Date;
    expect(scheduledRetry.getTime()).toBe(new Date('2026-10-22T00:00:00.000Z').getTime() + 30_000);
    vi.setSystemTime(new Date(scheduledRetry.getTime() + 1));

    await startPaymentOutboxWorker(database as never);
    await stopPaymentOutboxWorker();

    expect(publishEvent).toHaveBeenCalledTimes(2);
    expect(database.outboxEvent.update).toHaveBeenNthCalledWith(2, {
      where: { id: eventId, status: 'PROCESSING', updatedAt: expect.any(Date) },
      data: expect.objectContaining({ status: 'PUBLISHED', lastError: null, publishedAt: expect.any(Date) }),
    });
    expect(database.outboxEvent.update).toHaveBeenCalledTimes(2);
  });

  it('persists a terminal failure after three publishes and keeps the identity across durable 30-second retries', async () => {
    vi.useFakeTimers();
    const firstAttemptAt = new Date('2026-10-22T00:00:00.000Z');
    const attemptTimes = [
      firstAttemptAt,
      new Date(firstAttemptAt.getTime() + 30_001),
      new Date(firstAttemptAt.getTime() + 60_002),
      new Date(firstAttemptAt.getTime() + 90_003),
    ];
    const eventId = '44444444-4444-4444-8444-444444444444';
    let currentRow = {
      id: eventId,
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: event,
      traceId: 'trace-outbox-terminal-retry',
      retryCount: 0,
      status: 'PENDING',
      nextAttemptAt: firstAttemptAt,
      updatedAt: new Date(firstAttemptAt.getTime() - 1),
    };
    database.outboxEvent.updateMany.mockImplementation(async (request: any) => {
      const { where, data } = request;
      if (where.id !== eventId || where.status !== currentRow.status) return { count: 0 };
      if (where.updatedAt instanceof Date && where.updatedAt.getTime() !== currentRow.updatedAt.getTime()) return { count: 0 };
      currentRow = { ...currentRow, ...data, updatedAt: new Date() };
      return { count: 1 };
    });
    database.outboxEvent.findMany.mockImplementation(async (request: any) => {
      const eligibleStatus = currentRow.status === 'PENDING'
        || (currentRow.status === 'FAILED' && currentRow.retryCount < 3);
      const due = currentRow.nextAttemptAt.getTime() <= request.where.nextAttemptAt.lte.getTime();
      return eligibleStatus && due ? [{ ...currentRow }] : [];
    });
    database.outboxEvent.update.mockImplementation(async (request: any) => {
      currentRow = { ...currentRow, ...request.data, updatedAt: new Date() };
      return {};
    });
    vi.mocked(createProducer).mockImplementation(async () => ({
      disconnect: vi.fn().mockResolvedValue(undefined),
    }) as never);
    vi.mocked(publishEvent).mockRejectedValue(new Error('private broker detail'));

    for (const attemptAt of attemptTimes) {
      vi.setSystemTime(attemptAt);
      await startPaymentOutboxWorker(database as never);
      await stopPaymentOutboxWorker();
    }

    const writes = database.outboxEvent.update.mock.calls.map(([request]) => request.data);
    expect(writes.map(({ status, retryCount, lastError }) => ({ status, retryCount, lastError }))).toEqual([
      { status: 'PENDING', retryCount: 1, lastError: 'OUTBOX_PUBLISH_FAILED' },
      { status: 'PENDING', retryCount: 2, lastError: 'OUTBOX_PUBLISH_FAILED' },
      { status: 'FAILED', retryCount: 3, lastError: 'OUTBOX_PUBLISH_FAILED' },
    ]);
    expect(writes.map(({ nextAttemptAt }) => nextAttemptAt)).toEqual([
      new Date(attemptTimes[0]!.getTime() + 30_000),
      new Date(attemptTimes[1]!.getTime() + 30_000),
      new Date('9999-12-31T00:00:00.000Z'),
    ]);
    expect(publishEvent).toHaveBeenCalledTimes(3);
    expect(currentRow).toMatchObject({ status: 'FAILED', retryCount: 3 });
    expect(database.outboxEvent.findMany).toHaveBeenCalledTimes(4);
    expect(database.outboxEvent.findMany.mock.calls[3]?.[0]).toMatchObject({
      where: { OR: [{ status: 'PENDING' }, { status: 'FAILED', retryCount: { lt: 3 } }] },
    });
    expect(vi.mocked(publishEvent).mock.calls.map(([, , , metadata]) => metadata)).toEqual(
      Array.from({ length: 3 }, () => ({
        traceId: 'trace-outbox-terminal-retry',
        key: event.order_id,
        eventId,
      })),
    );
  });

  it('marks a persisted invalid payload terminally without creating a producer or publishing it', async () => {
    const eventId = '44444444-4444-4444-8444-444444444444';
    const invalidPending = {
      id: eventId,
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: { ...event, course_version_id: '' },
      traceId: 'trace-outbox-invalid-payload',
      retryCount: 0,
      status: 'PENDING',
      updatedAt: new Date('2026-10-21T23:59:00.000Z'),
    };
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.findMany.mockResolvedValue([invalidPending]);
    database.outboxEvent.update.mockResolvedValue({});

    await startPaymentOutboxWorker(database as never);
    await stopPaymentOutboxWorker();

    expect(createProducer).not.toHaveBeenCalled();
    expect(publishEvent).not.toHaveBeenCalled();
    expect(database.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: eventId, status: 'PROCESSING', updatedAt: expect.any(Date) },
      data: {
        updatedAt: expect.any(Date),
        status: 'FAILED',
        retryCount: 3,
        failureVersion: { increment: 1 },
        nextAttemptAt: new Date('9999-12-31T00:00:00.000Z'),
        lastError: 'INVALID_EVENT_PAYLOAD',
      },
    });
  });

  it('drains an active publish and preserves the producer after a failed disconnect for retry', async () => {
    const publishStarted = vi.fn();
    let finishPublish!: () => void;
    const publishGate = new Promise<void>((resolve) => { finishPublish = resolve; });
    const producer = {
      disconnect: vi.fn()
        .mockRejectedValueOnce(new Error('temporary disconnect failure'))
        .mockResolvedValueOnce(undefined),
    };
    const pending = {
      id: '44444444-4444-4444-8444-444444444444',
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: event,
      traceId: 'trace-outbox-shutdown',
      retryCount: 0,
      status: 'PENDING',
      updatedAt: new Date('2026-10-21T23:59:00.000Z'),
    };
    vi.mocked(createProducer).mockResolvedValue(producer as never);
    vi.mocked(publishEvent).mockImplementation(async () => {
      publishStarted();
      await publishGate;
    });
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.findMany.mockResolvedValue([pending]);
    database.outboxEvent.update.mockResolvedValue({});

    const starting = startPaymentOutboxWorker(database as never);
    await vi.waitFor(() => expect(publishStarted).toHaveBeenCalledOnce());
    const stopping = stopPaymentOutboxWorker();

    expect(producer.disconnect).not.toHaveBeenCalled();
    finishPublish();
    await starting;
    await expect(stopping).rejects.toThrow('PAYMENT_OUTBOX_SHUTDOWN_FAILED');
    await expect(stopPaymentOutboxWorker()).resolves.toBeUndefined();

    expect(database.outboxEvent.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: pending.id, status: 'PROCESSING', updatedAt: expect.any(Date) },
      data: expect.objectContaining({ status: 'PUBLISHED' }),
    }));
    expect(producer.disconnect).toHaveBeenCalledTimes(2);
  });

  it('retries producer cleanup after publish recovery cannot disconnect it', async () => {
    const producer = {
      disconnect: vi.fn()
        .mockRejectedValueOnce(new Error('temporary disconnect failure'))
        .mockResolvedValueOnce(undefined),
    };
    const pending = {
      id: '44444444-4444-4444-8444-444444444444',
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: event,
      traceId: 'trace-outbox-reconnect-cleanup',
      retryCount: 0,
      status: 'PENDING',
      updatedAt: new Date('2026-10-21T23:59:00.000Z'),
    };
    vi.mocked(createProducer).mockResolvedValue(producer as never);
    vi.mocked(publishEvent).mockRejectedValue(new Error('Kafka temporarily unavailable'));
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.findMany.mockResolvedValue([pending]);
    database.outboxEvent.update.mockResolvedValue({});

    await startPaymentOutboxWorker(database as never);
    await vi.waitFor(() => expect(producer.disconnect).toHaveBeenCalledOnce());
    await expect(stopPaymentOutboxWorker()).resolves.toBeUndefined();

    expect(producer.disconnect).toHaveBeenCalledTimes(2);
  });
});

describe('published payment outbox payload TTL', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await stopPaymentOutboxWorker();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('prunes published payloads at the seven-day boundary and rechecks eligibility atomically', async () => {
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '2026-10-01T00:00:00.000Z');
    const now = new Date('2026-11-08T00:00:00.000Z');
    database.outboxEvent.findMany.mockResolvedValue([{ id: 'outbox-oldest' }]);
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });

    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(1);

    const eligibility = {
      status: 'PUBLISHED',
      payloadPrunedAt: null,
      publishedAt: {
        gte: new Date('2026-10-01T00:00:00.000Z'),
        lte: new Date('2026-11-01T00:00:00.000Z'),
      },
    };
    expect(database.outboxEvent.findMany).toHaveBeenCalledWith({
      where: eligibility,
      orderBy: { publishedAt: 'asc' },
      take: 500,
      select: { id: true },
    });
    expect(database.outboxEvent.updateMany).toHaveBeenCalledWith({
      where: { ...eligibility, id: { in: ['outbox-oldest'] } },
      data: { payload: expect.anything(), payloadPrunedAt: now },
    });
  });

  it('does not query or prune when the activation timestamp is missing or invalid', async () => {
    const now = new Date('2026-11-08T00:00:00.000Z');
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', 'not-a-utc-timestamp');
    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(0);
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '2026-02-31T00:00:00.000Z');
    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(0);
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '');
    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(0);

    expect(database.outboxEvent.findMany).not.toHaveBeenCalled();
    expect(database.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('uses a capped oldest-first batch and leaves ineligible states and pre-activation events untouched', async () => {
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '2026-10-01T00:00:00Z');
    const now = new Date('2026-11-08T00:00:00.000Z');
    const ids = Array.from({ length: 500 }, (_, index) => `outbox-${index}`);
    database.outboxEvent.findMany.mockResolvedValue(ids.map((id) => ({ id })));
    database.outboxEvent.updateMany.mockResolvedValue({ count: 500 });

    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(500);

    expect(database.outboxEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'PUBLISHED',
        payloadPrunedAt: null,
        publishedAt: {
          gte: new Date('2026-10-01T00:00:00.000Z'),
          lte: new Date('2026-11-01T00:00:00.000Z'),
        },
      }),
      orderBy: { publishedAt: 'asc' },
      take: 500,
    }));
    const update = database.outboxEvent.updateMany.mock.calls[0]![0];
    expect(update.where.id).toEqual({ in: ids });
    expect(update.where.status).toBe('PUBLISHED');
    expect(update.where.payloadPrunedAt).toBeNull();
  });

  it('is safe to run again after the first pass has removed eligible payloads', async () => {
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '2026-10-01T00:00:00Z');
    database.outboxEvent.findMany
      .mockResolvedValueOnce([{ id: 'outbox-pruned' }])
      .mockResolvedValueOnce([]);
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    const now = new Date('2026-11-08T00:00:00.000Z');

    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(1);
    await expect(prunePublishedPaymentOutboxPayloads(database as never, now)).resolves.toBe(0);

    expect(database.outboxEvent.updateMany).toHaveBeenCalledTimes(1);
  });

  it('runs once when the worker starts and schedules the next cleanup one hour later', async () => {
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '2026-10-01T00:00:00Z');
    database.outboxEvent.findMany.mockResolvedValue([]);
    database.outboxEvent.updateMany.mockResolvedValue({ count: 0 });
    const setInterval = vi.spyOn(globalThis, 'setInterval');

    await startPaymentOutboxWorker(database as never);

    expect(database.outboxEvent.findMany).toHaveBeenCalled();
    expect(setInterval).toHaveBeenCalledWith(expect.any(Function), 60 * 60 * 1_000);
    await stopPaymentOutboxWorker();
    setInterval.mockRestore();
  });

  it('logs a stable error code when pruning fails and still publishes the outbox batch', async () => {
    vi.stubEnv('PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT', '2026-10-01T00:00:00Z');
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    vi.mocked(createProducer).mockResolvedValue(producer as never);
    vi.mocked(publishEvent).mockResolvedValue(undefined as never);
    const pending = {
      id: '44444444-4444-4444-8444-444444444444',
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: event,
      traceId: 'trace-ttl-isolation',
      retryCount: 0,
      status: 'PENDING',
      updatedAt: new Date('2026-11-08T00:00:00.000Z'),
    };
    database.outboxEvent.findMany
      .mockResolvedValueOnce([pending])
      .mockRejectedValueOnce(new Error('private database detail'));
    database.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    database.outboxEvent.update.mockResolvedValue({});

    await startPaymentOutboxWorker(database as never);
    await stopPaymentOutboxWorker();

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'OUTBOX_PAYLOAD_TTL_FAILED' }),
      expect.any(String),
    );
    expect(publishEvent).toHaveBeenCalledTimes(1);
  });
});

describe('R3 requeuePaymentOutboxCommand durability, CAS and idempotency', () => {
  const outboxId = '44444444-4444-4444-8444-444444444444';
  const commandId = '66666666-6666-4666-8666-666666666666';

  const command = {
    outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
    reasonCode: 'BROKER_RECOVERED' as const, reason: 'Restore confirmed order event',
  };
  const order = {
    id: event.order_id, productType: 'COURSE', status: 'COMPLETED', userId: event.user_id,
    instructorId: event.instructor_id, courseId: event.course_id, courseVersionId: event.course_version_id,
    amount: new Prisma.Decimal(250000), currency: 'VND', paymentCode: event.payment_reference,
    providerTransactionId: event.provider_transaction_id, paidAt: new Date(event.paid_at),
    revenueSharePct: new Prisma.Decimal('0.7'), platformFeePct: new Prisma.Decimal('0.3'),
  };

  it.each([
    ['wrong learner', { userId: 'other' }],
    ['wrong pin', { courseVersionId: 'another-version' }],
    ['wrong amount', { amount: new Prisma.Decimal(500) }],
    ['wrong transaction', { providerTransactionId: 'other' }],
    ['not completed', { status: 'PENDING' }],
  ])('rejects an otherwise valid completion with %s', async (_, override) => {
    const prisma = makePrisma({ order: { ...order, ...override } });
    await expect(requeuePaymentOutboxCommand(prisma as never, command)).rejects.toMatchObject({ statusCode: 409 });
    expect(prisma.tx.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('refuses to infer missing access from a response for another order', async () => {
    database.fetchWithTimeout.mockResolvedValueOnce(Response.json({
      success: true, data: { items: [], orderId: 'another', eventId: outboxId, state: 'MISSING' },
    }));
    await expect(requeuePaymentOutboxCommand(makePrisma() as never, command))
      .rejects.toMatchObject({ code: 'LEARNING_OWNER_UNAVAILABLE' });
  });

  it('routes consumer failures to Learning rather than requeueing the entire order', async () => {
    database.fetchWithTimeout.mockResolvedValueOnce(Response.json({
      success: true, data: { orderId: event.order_id, eventId: outboxId, state: 'DLQ' },
    }));
    const prisma = makePrisma();
    await expect(requeuePaymentOutboxCommand(prisma as never, command)).rejects.toMatchObject({ code: 'LEARNING_DLQ_PRESENT' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires the matching provider receipt, even if order has a reference', async () => {
    const prisma = makePrisma({ receipts: 0 });
    await expect(requeuePaymentOutboxCommand(prisma as never, command)).rejects.toMatchObject({ statusCode: 409 });
    expect(prisma.tx.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('respects automatic retry ownership below the terminal threshold', async () => {
    const prisma = makePrisma({ row: baseOutbox({ retryCount: 1 }) });
    await expect(requeuePaymentOutboxCommand(prisma as never, command)).rejects.toMatchObject({ statusCode: 409 });
    expect(prisma.tx.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('rejects CAS loss without issuing a receipt', async () => {
    const prisma = makePrisma({ updateCount: 0 });
    await expect(requeuePaymentOutboxCommand(prisma as never, command)).rejects.toMatchObject({ code: 'OUTBOX_CAS_CONFLICT' });
    expect(prisma.tx.outboxRecoveryCommand.create).not.toHaveBeenCalled();
  });

  function baseOutbox(overrides: Record<string, unknown> = {}) {
    return {
      id: outboxId,
      topic: 'payment.order.completed',
      eventKey: event.order_id,
      dedupeKey: `payment.order.completed:${event.order_id}`,
      payload: event,
      traceId: 'trace-r3',
      status: 'FAILED',
      retryCount: 3,
      failureVersion: 1,
      payloadPrunedAt: null,
      nextAttemptAt: new Date('9999-12-31T00:00:00.000Z'),
      lastError: 'OUTBOX_PUBLISH_FAILED',
      createdAt: new Date('2026-12-20T00:00:00.000Z'),
      updatedAt: new Date('2026-12-20T00:05:00.000Z'),
      ...overrides,
    };
  }

  function makePrisma(overrides: {
    row?: Record<string, unknown> | null;
    prior?: Record<string, unknown> | null;
    order?: Record<string, unknown> | null;
    receipts?: number;
    pendingRecon?: number;
    unknownAttempts?: number;
    updateCount?: number;
    createError?: unknown;
  } = {}) {
    let currentRow = overrides.row === undefined ? baseOutbox() : overrides.row;
    let savedReceipt: Record<string, unknown> | null = overrides.prior ?? null;
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      outboxEvent: {
        findUnique: vi.fn(async () => currentRow),
        updateMany: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const count = overrides.updateCount ?? 1;
          if (count === 1 && currentRow) currentRow = { ...currentRow, ...data };
          return { count };
        }),
      },
      outboxRecoveryCommand: {
        findUnique: vi.fn(async () => savedReceipt),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          if (overrides.createError) throw overrides.createError;
          savedReceipt = { id: 'receipt-1', createdAt: new Date('2026-12-20T00:06:00.000Z'), ...data };
          return savedReceipt;
        }),
      },
      order: {
        findUnique: vi.fn(async () => overrides.order === undefined ? order : overrides.order),
      },
      paymentProviderTransaction: { count: vi.fn(async () => overrides.receipts ?? 1) },
      paymentReconciliationItem: {
        count: vi.fn(async () => overrides.pendingRecon ?? 0),
      },
      instructorEarning: {
        findUnique: vi.fn(async () => ({ id: 'earning-1' })),
      },
      payout: {
        findUnique: vi.fn(async () => ({ id: 'payout-1' })),
      },
      payoutAttempt: {
        count: vi.fn(async () => overrides.unknownAttempts ?? 0),
      },
    };
    return {
      tx,
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
      outboxEvent: tx.outboxEvent,
      outboxRecoveryCommand: {
        findUnique: vi.fn(async () => savedReceipt),
        create: tx.outboxRecoveryCommand.create,
        update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          if (savedReceipt) savedReceipt = { ...savedReceipt, ...data };
          return savedReceipt;
        }),
      },
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-internal-secret');
    database.writeAuditLog.mockResolvedValue(true);
    database.fetchWithTimeout.mockImplementation(async () => Response.json({ success: true, data: { orderId: event.order_id, eventId: outboxId, state: 'MISSING' } }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('resets retryCount to 0, writes durable receipt in same TX, and returns prior receipt on idempotent retry', async () => {
    const prisma = makePrisma();
    const input = {
      outboxId,
      actorId: 'admin-1',
      commandId,
      expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED' as const,
      reason: 'Kafka broker recovered and verified healthy',
      traceId: 'trace-r3-1',
    };

    const first = await requeuePaymentOutboxCommand(prisma as never, input);
    expect(first).toMatchObject({ id: outboxId, status: 'PENDING', failureVersion: 1, duplicate: false });
    expect(prisma.tx.outboxEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: outboxId, status: 'FAILED', failureVersion: 1 },
      data: expect.objectContaining({ status: 'PENDING', retryCount: 0, lastError: 'MANUAL_REQUEUE' }),
    }));
    expect(prisma.tx.outboxRecoveryCommand.create).toHaveBeenCalledOnce();
    expect(first.receipt.auditDelivered).toBe(true);

    const second = await requeuePaymentOutboxCommand(prisma as never, input);
    expect(second.duplicate).toBe(true);
    expect(second.receipt.commandId).toBe(commandId);
    expect(prisma.tx.outboxEvent.updateMany).toHaveBeenCalledOnce();
    expect(database.writeAuditLog).toHaveBeenCalledOnce();
  });

  it('rejects reusing the same commandId with different reason or version', async () => {
    const prisma = makePrisma();
    const input = {
      outboxId,
      actorId: 'admin-1',
      commandId,
      expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED' as const,
      reason: 'Original recovery reason text',
    };
    await requeuePaymentOutboxCommand(prisma as never, input);
    await expect(requeuePaymentOutboxCommand(prisma as never, {
      ...input,
      reason: 'Modified recovery reason text',
    })).rejects.toMatchObject({ statusCode: 409, code: 'COMMAND_ID_CONFLICT' });
  });

  it('preserves the committed Payment receipt even when Auth audit delivery returns false', async () => {
    database.writeAuditLog.mockResolvedValueOnce(false);
    const prisma = makePrisma();
    const result = await requeuePaymentOutboxCommand(prisma as never, {
      outboxId,
      actorId: 'admin-1',
      commandId,
      expectedFailureVersion: 1,
      reasonCode: 'WORKER_RECOVERED',
      reason: 'Auth audit temporarily down during requeue',
    });
    expect(result.status).toBe('PENDING');
    expect(result.receipt.auditDelivered).toBe(false);
    expect(prisma.outboxRecoveryCommand.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { auditDelivered: false },
    }));
  });

  it('rejects stale failureVersion, pruned payload, P2002 race, and pending reconciliation', async () => {
    await expect(requeuePaymentOutboxCommand(makePrisma({ row: baseOutbox({ failureVersion: 2 }) }) as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Stale admin view attempt',
    })).rejects.toMatchObject({ statusCode: 409, code: 'STALE_FAILURE_VERSION' });

    await expect(requeuePaymentOutboxCommand(makePrisma({ row: baseOutbox({ payloadPrunedAt: new Date() }) }) as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Pruned payload attempt',
    })).rejects.toMatchObject({ statusCode: 409, code: 'OUTBOX_PAYLOAD_PRUNED' });

    await expect(requeuePaymentOutboxCommand(makePrisma({ createError: { code: 'P2002' } }) as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Concurrent admin P2002 race',
    })).rejects.toBeInstanceOf(OutboxRecoveryError);

    await expect(requeuePaymentOutboxCommand(makePrisma({ pendingRecon: 1 }) as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Pending recon exception blocks requeue',
    })).rejects.toMatchObject({ statusCode: 409, code: 'PENDING_RECONCILIATION_CONFLICT' });
  });

  it('fails closed on Learning owner state (ACTIVE, REVOKED, UNAVAILABLE) before opening Payment TX', async () => {
    database.fetchWithTimeout.mockResolvedValueOnce(Response.json({
      success: true, data: { orderId: event.order_id, eventId: outboxId, state: 'RECORDED' },
    }));
    const prismaActive = makePrisma();
    await expect(requeuePaymentOutboxCommand(prismaActive as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Already enrolled learner',
    })).rejects.toMatchObject({ statusCode: 409, code: 'POSTCONDITION_ALREADY_SATISFIED' });
    expect(prismaActive.$transaction).not.toHaveBeenCalled();

    database.fetchWithTimeout.mockResolvedValueOnce(Response.json({
      success: true, data: { orderId: event.order_id, eventId: outboxId, state: 'REVOKED' },
    }));
    const prismaRevoked = makePrisma();
    await expect(requeuePaymentOutboxCommand(prismaRevoked as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Revoked learner entitlement',
    })).rejects.toMatchObject({ statusCode: 409, code: 'ENTITLEMENT_REVOKED' });
    expect(prismaRevoked.$transaction).not.toHaveBeenCalled();

    database.fetchWithTimeout.mockRejectedValueOnce(new Error('network error'));
    const prismaDown = makePrisma();
    await expect(requeuePaymentOutboxCommand(prismaDown as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Learning unreachable check',
    })).rejects.toMatchObject({ statusCode: 503, code: 'LEARNING_OWNER_UNAVAILABLE' });
    expect(prismaDown.$transaction).not.toHaveBeenCalled();
  });

  it('blocks requeueing payout notification while payout has an UNKNOWN attempt', async () => {
    const payoutId = '77777777-7777-4777-8777-777777777777';
    const payoutPayload = {
      payout_id: payoutId,
      creator_id: 'creator-1',
      amount_vnd: 100_000,
      requested_at: '2026-12-20T00:00:00.000Z',
    };
    const prisma = makePrisma({
      row: baseOutbox({
        topic: 'payment.payout.requested.v1',
        eventKey: payoutId,
        dedupeKey: `payment.payout.requested.v1:${payoutId}`,
        payload: payoutPayload,
      }),
      unknownAttempts: 1,
    });
    await expect(requeuePaymentOutboxCommand(prisma as never, {
      outboxId, actorId: 'admin-1', commandId, expectedFailureVersion: 1,
      reasonCode: 'BROKER_RECOVERED', reason: 'Payout has unknown debit attempt',
    })).rejects.toMatchObject({ statusCode: 409, code: 'PAYOUT_UNKNOWN_ATTEMPT_BLOCKED' });
  });
});
