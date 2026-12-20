import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));

import { getAdminPaymentOutboxCaseAction } from './dlq';

describe('admin payment outbox actions', () => {
  beforeEach(() => callApiMock.mockReset());

  it('reads the exact topic and entitlement under the same expected actor', async () => {
    const actorId = 'admin-1';
    const detail = {
      observedAt: '2026-12-20T12:00:00.000Z',
      outbox: { id: 'outbox-1', topic: 'payment.order.completed', eventKey: 'order-1' },
      order: { id: 'order-1' },
      recoveryCommands: [],
    };
    callApiMock
      .mockResolvedValueOnce({ success: true, code: 200, message: 'ok', data: detail, trace_id: '' })
      .mockResolvedValueOnce({ success: true, code: 200, message: 'ok', data: { events: [], pagination: {} }, trace_id: '' })
      .mockResolvedValueOnce({ success: true, code: 200, message: 'ok', data: { orderId: 'order-1' }, trace_id: '' });

    await getAdminPaymentOutboxCaseAction('outbox-1', actorId);

    expect(callApiMock.mock.calls).toEqual([
      ['/payment/api/admin/payment-outbox/outbox-1/detail', { method: 'GET' }, true, undefined, actorId],
      ['/learning/api/admin/dlq?eventId=outbox-1&topic=payment.order.completed&limit=20', { method: 'GET' }, true, undefined, actorId],
      ['/learning/api/admin/dlq/order-entitlement/order-1', { method: 'GET' }, true, undefined, actorId],
    ]);
  });

  it('does not return a raw owner error to the UI', async () => {
    callApiMock.mockResolvedValueOnce({
      success: false,
      code: 400,
      message: 'SQL error: private payment-service.internal detail',
      data: null,
      trace_id: '',
    });

    const result = await getAdminPaymentOutboxCaseAction('outbox-1', 'admin-1');

    expect(result.detailError).toBe('Chưa tải được chi tiết Payment Outbox.');
    expect(result.detailError).not.toContain('SQL');
  });
});
