import { describe, expect, it, vi } from 'vitest';
import { PaymentEnrollmentProjectionUpdater } from '../../src/journey/payment-enrollment-projection-updater.js';

describe('PaymentEnrollmentProjectionUpdater', () => {
  it('reads only local normalized evidence and upserts the resulting journey projection', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { eventId: 'enrollment-1', evidenceType: 'learning.enrollment.created', occurredAt: new Date('2026-08-20T10:00:30.000Z'), payload: { order_id: 'order-1', enrollment_id: 'enrollment-1', course_version_id: 'version-1' } },
      { eventId: 'payment-1', evidenceType: 'payment.order.completed', occurredAt: new Date('2026-08-20T10:00:00.000Z'), payload: { order_id: 'order-1', course_version_id: 'version-1' } },
    ]);
    const upsertPaymentEnrollment = vi.fn().mockResolvedValue({ id: 'projection-1' });
    const updater = new PaymentEnrollmentProjectionUpdater(
      { evidenceItem: { findMany } } as never,
      { upsertPaymentEnrollment } as never,
    );

    await expect(updater.refresh('order-1', new Date('2026-08-20T10:01:00.000Z'))).resolves.toEqual({ id: 'projection-1' });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { correlationId: 'order-1', evidenceType: { in: ['payment.order.completed', 'learning.enrollment.created'] } },
    }));
    expect(upsertPaymentEnrollment).toHaveBeenCalledWith(expect.objectContaining({
      orderId: 'order-1', quality: 'FRESH',
    }), 'order-1');
  });
});
