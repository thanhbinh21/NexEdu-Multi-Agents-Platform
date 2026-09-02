import { describe, expect, it, vi } from 'vitest';
import { JourneyAnomalyReconciler } from '../../src/anomaly/journey-anomaly-reconciler.js';

describe('JourneyAnomalyReconciler', () => {
  it('records a missing enrollment anomaly from local evidence with bounded provenance', async () => {
    const findMany = vi.fn().mockResolvedValue([{
      sourceService: 'payment-service', eventId: 'payment-event-1', evidenceType: 'payment.order.completed',
      occurredAt: new Date('2026-08-20T10:00:00.000Z'), payload: { order_id: 'order-1', course_version_id: 'version-1' },
    }]);
    const record = vi.fn().mockResolvedValue({ id: 'anomaly-1', state: 'OPEN' });
    const reconciler = new JourneyAnomalyReconciler({ evidenceItem: { findMany } } as never, { record } as never);

    await reconciler.reconcilePaymentEnrollment('order-1', new Date('2026-08-20T10:10:00.000Z'), 5 * 60_000);

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { correlationId: 'order-1', evidenceType: { in: ['payment.order.completed', 'learning.enrollment.created'] } },
    }));
    expect(record).toHaveBeenCalledWith(expect.objectContaining({
      code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', businessKey: 'order-1',
      evidence: expect.objectContaining({ quality: 'PARTIAL', provenance: [{ sourceService: 'payment-service', eventId: 'payment-event-1' }] }),
    }));
  });

  it('records an orphan certificate from local evidence only', async () => {
    const findMany = vi.fn().mockResolvedValue([{
      sourceService: 'learning-service', eventId: 'certificate-event-1', evidenceType: 'learning.certificate.issued.v1',
      occurredAt: new Date('2026-08-20T10:00:00.000Z'), payload: { enrollment_id: 'enrollment-1', course_version_id: 'version-1', certificate_number: 'CERT-001' },
    }]);
    const record = vi.fn().mockResolvedValue({ id: 'anomaly-1', state: 'OPEN' });
    const reconciler = new JourneyAnomalyReconciler({ evidenceItem: { findMany } } as never, { record } as never);

    await reconciler.reconcileCompletionCertificate('enrollment-1', new Date('2026-08-20T10:10:00.000Z'), 5 * 60_000);

    expect(record).toHaveBeenCalledWith(expect.objectContaining({
      code: 'CERTIFICATE_ISSUED_COMPLETION_MISSING', businessKey: 'enrollment-1',
      evidence: expect.objectContaining({ provenance: [{ sourceService: 'learning-service', eventId: 'certificate-event-1' }] }),
    }));
  });
});
