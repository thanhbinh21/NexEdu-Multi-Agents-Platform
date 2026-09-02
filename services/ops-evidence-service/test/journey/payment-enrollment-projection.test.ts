import { describe, expect, it } from 'vitest';
import { buildPaymentEnrollmentProjection } from '../../src/journey/payment-enrollment-projection.js';

describe('buildPaymentEnrollmentProjection', () => {
  const payment = {
    kind: 'PAYMENT_COMPLETED' as const,
    eventId: 'payment-event-1',
    orderId: 'order-1',
    courseVersionId: 'version-1',
    occurredAt: '2026-08-20T10:00:00.000Z',
  };
  const enrollment = {
    kind: 'ENROLLMENT_CREATED' as const,
    eventId: 'enrollment-event-1',
    orderId: 'order-1',
    enrollmentId: 'enrollment-1',
    courseVersionId: 'version-1',
    occurredAt: '2026-08-20T10:00:30.000Z',
  };
  const observedAt = new Date('2026-08-20T10:01:00.000Z');

  it('produces the same checksum for the same facts in any valid input order', () => {
    const first = buildPaymentEnrollmentProjection([payment, enrollment], observedAt, 5 * 60_000);
    const reordered = buildPaymentEnrollmentProjection([enrollment, payment], observedAt, 5 * 60_000);

    expect(first).toEqual(reordered);
    expect(first).toMatchObject({
      orderId: 'order-1', quality: 'FRESH',
      payment: { eventId: 'payment-event-1', courseVersionId: 'version-1' },
      enrollment: { enrollmentId: 'enrollment-1', courseVersionId: 'version-1' },
    });
    expect(first.checksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('surfaces missing facts as PARTIAL and a complete old projection as STALE', () => {
    expect(buildPaymentEnrollmentProjection([payment], observedAt, 5 * 60_000).quality).toBe('PARTIAL');
    expect(buildPaymentEnrollmentProjection([payment, enrollment], new Date('2026-08-20T10:10:00.000Z'), 5 * 60_000).quality).toBe('STALE');
  });

  it('rejects a non-finite freshness boundary deterministically', () => {
    expect(() => buildPaymentEnrollmentProjection([payment], observedAt, Number.NaN)).toThrow('Invalid projection freshness boundary');
  });
});
