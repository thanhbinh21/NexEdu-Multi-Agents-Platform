import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();

const { DlqController } = await import('../../src/dlq/dlq.controller.js');

function request() {
  return {
    headers: { 'x-trace-id': 'trace-owner-replay' },
    params: { id: 'failed-event-1' },
    query: {},
    method: 'POST',
    url: '/api/admin/dlq/failed-event-1/retry',
  } as any;
}

describe('Learning DLQ owner replay', () => {
  let controller: InstanceType<typeof DlqController>;
  let prisma: any;
  const event = {
    id: 'failed-event-1',
    consumerId: 'payment-service.earnings-writer',
    topic: 'payment.order.completed',
    payload: { event_type: 'payment.order.completed', data: { order_id: 'order-1' } },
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
    };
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
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith({
      where: { id: event.id, status: 'PENDING' }, data: { status: 'RETRIED' },
    });
    expect(prisma.failedEvent.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: event.id } }));
  });

  it('restores PENDING when consumer owner is unavailable', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connection refused'));
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-owner-replay' });
    expect(prisma.failedEvent.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: event.id, status: 'PENDING' }, data: { status: 'RETRIED' },
    });
    expect(prisma.failedEvent.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: event.id, status: 'RETRIED' }, data: { status: 'PENDING' },
    });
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
    expect(prisma.failedEvent.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: event.id, status: 'PENDING' }, data: { status: 'RETRIED' },
    });
    expect(prisma.failedEvent.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: event.id, status: 'RETRIED' }, data: { status: 'PENDING' },
    });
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
});
