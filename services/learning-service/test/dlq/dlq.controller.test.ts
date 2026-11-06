import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();
const outboxMock = vi.hoisted(() => ({ requeueLearningOutbox: vi.fn() }));

vi.mock('../../src/lib/outbox.js', () => outboxMock);

const { DlqController } = await import('../../src/dlq/dlq.controller.js');

function request() {
  return {
    headers: { 'x-trace-id': 'trace-owner-replay', 'x-user-id': 'admin-1' },
    params: { id: 'failed-event-1' },
    query: {},
    method: 'POST',
    url: '/api/admin/dlq/failed-event-1/retry',
    body: { reason: 'Verify one failed event after owner outage' },
  } as any;
}

describe('Learning DLQ owner replay', () => {
  let controller: InstanceType<typeof DlqController>;
  let prisma: any;
  const event = {
    id: 'failed-event-1',
    consumerId: 'payment-service.earnings-writer',
    topic: 'payment.order.completed',
    eventId: 'event-1',
    retryCount: 0,
    payload: {
      event_id: 'event-1',
      event_type: 'payment.order.completed',
      timestamp: '2026-09-28T00:00:00.000Z',
      trace_id: 'trace-owner-replay',
      data: { order_id: 'order-1' },
    },
    status: 'PENDING',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    prisma = {
      failedEvent: {
        findUnique: vi.fn().mockResolvedValue(event),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ ...event, status: 'RETRIED', retryCount: 1 }),
      },
      supportActionAudit: { create: vi.fn().mockResolvedValue({}) },
    };
    outboxMock.requeueLearningOutbox.mockResolvedValue({ id: 'outbox-1', topic: 'learning.enrollment.created.v1', status: 'PENDING' });
    prisma.$transaction = vi.fn(async (callback: (tx: any) => unknown) => callback(prisma));
    controller = new DlqController(prisma);
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, code: 200, data: { replayed: true } }),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('dispatches replay to the consumer owner and records successful retry', async () => {
    const req = request();
    const result = await controller.retryFailedEvent(req);
    const paymentUrl = (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');

    expect(result).toMatchObject({ success: true, code: 200, data: { result: { replayed: true } }, trace_id: 'trace-owner-replay' });
    expect(fetchMock).toHaveBeenCalledWith(`${paymentUrl}/internal/dlq/replay`, expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'x-internal-call': 'learning-service', 'x-trace-id': 'trace-owner-replay' }),
      body: JSON.stringify({ consumerId: event.consumerId, topic: event.topic, event: event.payload }),
    }));
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: event.id, status: { in: ['PENDING', 'FAILED_AGAIN'] } },
      data: expect.objectContaining({ status: 'CLAIMED' }),
    }));
    expect(prisma.failedEvent.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: event.id } }));
  });

  it('restores PENDING when consumer owner is unavailable', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connection refused'));
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-owner-replay' });
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED_AGAIN' }) }));
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
  });

  it('restores PENDING when owner returns an error ApiResponse over a successful HTTP status', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ success: false, code: 500, message: 'Payment Service DLQ replay failed', data: null }),
    });
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 500, data: null, trace_id: 'trace-owner-replay' });
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED_AGAIN' }) }));
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
  });

  it('does not dispatch when another retry already claimed the event', async () => {
    prisma.failedEvent.updateMany.mockResolvedValueOnce({ count: 0 });
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 409, data: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
  });

  it('returns a Vietnamese confirmation when a Learning outbox event is requeued', async () => {
    const req = {
      ...request(),
      params: { id: 'outbox-1' },
      url: '/api/admin/dlq/outbox/outbox-1/requeue',
      body: { reason: 'Đã xác minh nguyên nhân và điều kiện xử lý.' },
    };

    const result = await controller.requeueOutbox(req);

    expect(result).toMatchObject({
      success: true,
      message: 'Đã đưa sự kiện trở lại hàng đợi xử lý.',
      trace_id: 'trace-owner-replay',
    });
  });

  it('does not expose internal outbox errors when requeue fails', async () => {
    outboxMock.requeueLearningOutbox.mockRejectedValueOnce(new Error('provider token hidden at internal/outbox.ts:9'));
    const req = {
      ...request(),
      params: { id: 'outbox-1' },
      url: '/api/admin/dlq/outbox/outbox-1/requeue',
      body: { reason: 'Đã xác minh nguyên nhân và điều kiện xử lý.' },
    };

    const result = await controller.requeueOutbox(req);

    expect(result).toMatchObject({
      success: false,
      message: 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái rồi thử lại.',
    });
    expect(JSON.stringify(result)).not.toContain('provider token hidden');
    expect(JSON.stringify(result)).not.toContain('internal/outbox.ts');
  });
});
