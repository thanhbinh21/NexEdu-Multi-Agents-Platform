import { describe, expect, it } from 'vitest';
import { detectPaymentEnrollmentAnomalies } from './payment-enrollment-detector.js';

describe('detectPaymentEnrollmentAnomalies', () => {
  const now = new Date('2026-08-20T10:10:00.000Z');

  it('reports one deterministic missing-enrollment anomaly after its grace window', () => {
    const input = [{ orderId: 'order-1', courseVersionId: 'version-1', paidAt: '2026-08-20T10:00:00.000Z', enrollment: null }];
    const first = detectPaymentEnrollmentAnomalies(input, now, 5 * 60_000);
    const second = detectPaymentEnrollmentAnomalies([...input].reverse(), now, 5 * 60_000);

    expect(first).toEqual(second);
    expect(first[0]).toMatchObject({ code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', businessKey: 'order-1' });
  });

  it('does not emit before grace expiry or when the version converges', () => {
    expect(detectPaymentEnrollmentAnomalies([
      { orderId: 'recent', courseVersionId: 'v1', paidAt: '2026-08-20T10:08:00.000Z', enrollment: null },
      { orderId: 'matched', courseVersionId: 'v2', paidAt: '2026-08-20T10:00:00.000Z', enrollment: { courseVersionId: 'v2' } },
    ], now, 5 * 60_000)).toEqual([]);
  });
});
