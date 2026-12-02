import { beforeEach, describe, expect, it, vi } from 'vitest';

const replayPaymentOrderCompletedEvent = vi.hoisted(() => vi.fn());
const replayCreatorPathOrderCompletedEvent = vi.hoisted(() => vi.fn());
const prisma = {};

vi.mock('../../src/lib/kafka-consumer.js', () => ({ replayPaymentOrderCompletedEvent, replayCreatorPathOrderCompletedEvent }));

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
});
