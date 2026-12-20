import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Prisma } from '../../src/generated/prisma/index.js';
const replayPaymentOrderCompletedEvent = vi.hoisted(() => vi.fn());
const replayCreatorPathOrderCompletedEvent = vi.hoisted(() => vi.fn());
const verifyAdminCapability = vi.hoisted(() => vi.fn(async () => ({ allowed: true, code: 200, message: 'OK' })));
const requeuePaymentOutboxCommand = vi.hoisted(() => vi.fn());
const prisma: Record<string, any> = {};

vi.mock('@lms/nestjs-common', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/nestjs-common')>(),
  verifyAdminCapability,
}));
vi.mock('../../src/lib/kafka-consumer.js', () => ({ replayPaymentOrderCompletedEvent, replayCreatorPathOrderCompletedEvent }));
vi.mock('../../src/lib/outbox.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/lib/outbox.js')>(),
  requeuePaymentOutboxCommand,
}));

const { DlqReplayController } = await import('../../src/dlq-replay/dlq-replay.controller.js');

describe('Payment DLQ owner replay', () => {
  let controller: InstanceType<typeof DlqReplayController>;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new DlqReplayController(prisma as never);
  });

  it('dispatches only the Payment earnings owner to the real event handler', async () => {
    replayPaymentOrderCompletedEvent.mockResolvedValue(undefined);
    const event = { event_type: 'payment.order.completed', data: { order_id: 'order-1' } };

    const result = await controller.replay({ headers: { 'x-trace-id': 'trace-replay' } } as never, {
      consumerId: 'payment-service.earnings-writer',
      topic: 'payment.order.completed',
      event,
    });

    expect(result).toMatchObject({ success: true, code: 200, data: { replayed: true }, trace_id: 'trace-replay' });
    expect(replayPaymentOrderCompletedEvent).toHaveBeenCalledWith(prisma, event);
    expect(replayCreatorPathOrderCompletedEvent).not.toHaveBeenCalled();
  });

  it('dispatches Creator Path completion to its Payment earnings handler', async () => {
    replayCreatorPathOrderCompletedEvent.mockResolvedValue(undefined);
    const event = { event_type: 'payment.creator-path.order.completed.v1', data: { order_id: 'path-order-1' } };

    const result = await controller.replay({ headers: { 'x-trace-id': 'trace-path-replay' } } as never, {
      consumerId: 'payment-service.earnings-writer',
      topic: 'payment.creator-path.order.completed.v1',
      event,
    });

    expect(result).toMatchObject({ success: true, code: 200, data: { replayed: true }, trace_id: 'trace-path-replay' });
    expect(replayCreatorPathOrderCompletedEvent).toHaveBeenCalledWith(prisma, event);
    expect(replayPaymentOrderCompletedEvent).not.toHaveBeenCalled();
  });

  it('rejects a different owner or topic without running a handler', async () => {
    const result = await controller.replay({ headers: {} } as never, {
      consumerId: 'learning-service.enrollment-creator',
      topic: 'payment.order.completed',
      event: {},
    });

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(replayPaymentOrderCompletedEvent).not.toHaveBeenCalled();
    expect(replayCreatorPathOrderCompletedEvent).not.toHaveBeenCalled();
  });

  it('rejects unsupported topics for the Payment earnings owner without running a handler', async () => {
    const result = await controller.replay({ headers: {} } as never, {
      consumerId: 'payment-service.earnings-writer',
      topic: 'payment.order.refunded.v1',
      event: {},
    });

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(replayPaymentOrderCompletedEvent).not.toHaveBeenCalled();
    expect(replayCreatorPathOrderCompletedEvent).not.toHaveBeenCalled();
  });

  it('reports handler failure so Learning can restore the failed event to pending', async () => {
    const internalFailure = 'P2002 duplicate order id at payment-db.internal:5432';
    replayPaymentOrderCompletedEvent.mockRejectedValue(new Error(internalFailure));

    const result = await controller.replay({ headers: {} } as never, {
      consumerId: 'payment-service.earnings-writer',
      topic: 'payment.order.completed',
      event: {},
    });

    expect(result).toMatchObject({
      success: false,
      code: 500,
      message: 'Chưa khôi phục được sự kiện. Hãy kiểm tra trạng thái rồi thử lại.',
      data: null,
    });
    expect(JSON.stringify(result)).not.toContain(internalFailure);
  });

  it('R2: supports locked asOf cursor search without exposing raw payloads', async () => {
    const row = {
      id: '44444444-4444-4444-8444-444444444444',
      topic: 'payment.order.completed',
      eventKey: 'order-1',
      status: 'FAILED',
      retryCount: 3,
      failureVersion: 1,
      nextAttemptAt: new Date('9999-12-31T00:00:00.000Z'),
      lastError: 'OUTBOX_PUBLISH_FAILED',
      traceId: 'trace-1',
      publishedAt: null,
      payloadPrunedAt: null,
      createdAt: new Date('2026-12-20T00:00:00.000Z'),
      updatedAt: new Date('2026-12-20T00:05:00.000Z'),
    };
    const row2 = { ...row, id: '55555555-5555-4555-8555-555555555555' };
    prisma.outboxEvent = {
      findMany: vi.fn().mockResolvedValue([row, row2]),
      count: vi.fn().mockResolvedValue(2),
    };
    const json = vi.fn();
    const res = { locals: { userId: 'admin-1' }, status: vi.fn(() => ({ json })) };

    await controller.searchPaymentOutbox({
      headers: { 'x-trace-id': 'trace-search' },
      query: { status: 'FAILED', limit: '1', asOf: '2026-12-20T01:00:00.000Z' },
    } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    const body = json.mock.calls[0]![0];
    expect(body.data.total).toBe(2);
    expect(body.data.hasMore).toBe(true);
    expect(body.data.nextCursor).toEqual(expect.any(String));
    expect(body.data.items).toHaveLength(1);
    expect(body.data.items[0].isTerminal).toBe(true);
    expect(body.data.items[0]).not.toHaveProperty('payload');
  });

  it('R2: gates finance reference lookup behind finance.reconcile (403 for ops-only admin)', async () => {
    verifyAdminCapability.mockResolvedValueOnce({ allowed: false, code: 403, message: 'Forbidden' });
    const json = vi.fn();
    const res = { locals: { userId: 'ops-admin' }, status: vi.fn(() => ({ json })) };

    await controller.financeLookupPaymentOutbox({
      headers: { 'x-trace-id': 'trace-lookup' },
      body: { paymentCode: 'NEX123456' },
    } as never, res as never);

    expect(verifyAdminCapability).toHaveBeenCalledWith(expect.objectContaining({ capability: 'finance.reconcile' }));
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('keeps the original receipt lookup restricted to the issuing actor', async () => {
    prisma.outboxRecoveryCommand = { findUnique: vi.fn().mockResolvedValue({ actorId: 'admin-2', reason: 'private' }) };
    const json = vi.fn();
    const res = { locals: { userId: 'admin-1' }, status: vi.fn(() => ({ json })) };
    await controller.getRecoveryCommandReceipt({
      headers: {}, params: { commandId: '66666666-6666-4666-8666-666666666666' },
    } as never, res as never);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(JSON.stringify(json.mock.calls)).not.toContain('private');
  });

  it('requires the original command and failure version for internal requeue too', async () => {
    const result = await controller.requeueOutbox({
      headers: { 'x-internal-call': 'learning-service' }, params: { id: '44444444-4444-4444-8444-444444444444' },
    } as never, { reason: 'Retry without failure version' });
    expect(result.code).toBe(400);
    expect(requeuePaymentOutboxCommand).not.toHaveBeenCalled();
  });

  it('R2: returns 404 when command receipt is missing after lost HTTP response', async () => {
    prisma.outboxRecoveryCommand = { findUnique: vi.fn().mockResolvedValue(null) };
    const json = vi.fn();
    const res = { locals: { userId: 'admin-1' }, status: vi.fn(() => ({ json })) };

    await controller.getRecoveryCommandReceipt({
      headers: { 'x-trace-id': 'trace-cmd' },
      params: { commandId: '66666666-6666-4666-8666-666666666666' },
    } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('R3: rejects legacy admin requeue payloads missing commandId or expectedFailureVersion', async () => {
    const json = vi.fn();
    const res = { locals: { userId: 'admin-1' }, status: vi.fn(() => ({ json })) };

    await controller.adminRequeueOutbox({
      headers: { 'x-trace-id': 'trace-legacy-requeue' },
      params: { id: '44444444-4444-4444-8444-444444444444' },
      body: { reason: 'Old client payload without commandId or version' },
    } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(requeuePaymentOutboxCommand).not.toHaveBeenCalled();
  });

  it('R3: returns minimized detail without exposing raw event payload or bank details', async () => {
    const orderId = '11111111-1111-4111-8111-111111111111';
    const event = {
      id: '44444444-4444-4444-8444-444444444444',
      topic: 'payment.order.completed',
      eventKey: orderId,
      dedupeKey: `payment.order.completed:${orderId}`,
      payload: {
        order_id: orderId,
        user_id: 'user-1',
        course_id: '22222222-2222-4222-8222-222222222222',
        course_version_id: '33333333-3333-4333-8333-333333333333',
        instructor_id: 'inst-1',
        amount: 250000,
        currency: 'VND',
        payment_method: 'sepay',
        payment_reference: 'SECRET-MEMO-999',
        provider_transaction_id: 'SECRET-TX-999',
        paid_at: '2026-12-20T00:00:00.000Z',
      },
      traceId: 'trace-detail',
      status: 'FAILED',
      retryCount: 3,
      failureVersion: 1,
      nextAttemptAt: new Date('9999-12-31T00:00:00.000Z'),
      lastError: 'OUTBOX_PUBLISH_FAILED',
      publishedAt: null,
      payloadPrunedAt: null,
      createdAt: new Date('2026-12-20T00:00:00.000Z'),
      updatedAt: new Date('2026-12-20T00:05:00.000Z'),
    };
    prisma.outboxEvent = { findUnique: vi.fn().mockResolvedValue(event) };
    prisma.order = { findUnique: vi.fn().mockResolvedValue({ id: orderId, productType: 'COURSE', status: 'COMPLETED',
      courseId: event.payload.course_id, courseVersionId: event.payload.course_version_id,
      userId: event.payload.user_id, instructorId: event.payload.instructor_id, paymentCode: event.payload.payment_reference,
      revenueSharePct: new Prisma.Decimal('0.7'), platformFeePct: new Prisma.Decimal('0.3'), amount: new Prisma.Decimal(250000), currency: 'VND', paidAt: new Date('2026-12-20T00:00:00.000Z'), providerTransactionId: 'SECRET-TX-999', createdAt: new Date('2026-12-20T00:00:00.000Z'), updatedAt: new Date('2026-12-20T00:00:00.000Z') }) };
    prisma.paymentProviderTransaction = { count: vi.fn().mockResolvedValue(1) };
    prisma.paymentReconciliationItem = { count: vi.fn().mockResolvedValue(0) };
    prisma.instructorEarning = { findUnique: vi.fn().mockResolvedValue({ id: 'earning-1', orderId, status: 'AVAILABLE', netAmount: 175000, createdAt: new Date('2026-12-20T00:00:00.000Z') }) };
    prisma.outboxRecoveryCommand = { findMany: vi.fn().mockResolvedValue([]) };
    const json = vi.fn();
    const res = { locals: { userId: 'admin-1' }, status: vi.fn(() => ({ json })) };

    await controller.getPaymentOutboxDetail({
      headers: { 'x-trace-id': 'trace-detail' },
      params: { id: event.id },
    } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    const serialized = JSON.stringify(json.mock.calls[0]![0]);
    expect(serialized).not.toContain('SECRET-MEMO-999');
    expect(serialized).not.toContain('SECRET-TX-999');
    expect(json.mock.calls[0]![0].data.outbox).toMatchObject({
      failureVersion: 1,
      payloadValid: true,
      identityValid: true,
      eligibleForRequeue: true,
    });
  });
});
