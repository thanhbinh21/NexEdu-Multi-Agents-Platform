import { describe, expect, it } from 'vitest';
import { buildAnomalyFingerprint, detectCompletionCertificateAnomalies, detectEnrollmentDuplicateAnomalies, detectPaymentEnrollmentAnomalies } from '../../src/anomaly/payment-enrollment-detector.js';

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

  it('includes detector version in the anomaly fingerprint boundary', () => {
    const snapshot = { orderId: 'order-1', enrollmentCourseVersionId: null };
    expect(buildAnomalyFingerprint('p4-payment-enrollment-v1', 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', 'order-1', snapshot))
      .not.toBe(buildAnomalyFingerprint('p4-payment-enrollment-v2', 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', 'order-1', snapshot));
  });

  it('reports duplicate non-idempotent enrollment outcomes deterministically', () => {
    const duplicate = { orderId: 'order-1', enrollmentIds: ['enrollment-b', 'enrollment-a'] };
    expect(detectEnrollmentDuplicateAnomalies([duplicate])).toEqual(detectEnrollmentDuplicateAnomalies([{ ...duplicate, enrollmentIds: [...duplicate.enrollmentIds].reverse() }]));
    expect(detectEnrollmentDuplicateAnomalies([duplicate])[0]).toMatchObject({ code: 'ENROLLMENT_EVENT_DUPLICATE', businessKey: 'order-1' });
  });
});

describe('detectCompletionCertificateAnomalies', () => {
  const now = new Date('2026-08-20T10:10:00.000Z');

  it('reports an eligible completion without a certificate only after its grace window', () => {
    const input = [{
      enrollmentId: 'enrollment-1', courseVersionId: 'version-1',
      completion: { outcome: 'COMPLETED' as const, decidedAt: '2026-08-20T10:00:00.000Z' },
      certificate: null,
    }];

    expect(detectCompletionCertificateAnomalies(input, now, 5 * 60_000)[0]).toMatchObject({
      code: 'COMPLETION_ELIGIBLE_CERTIFICATE_MISSING', businessKey: 'enrollment-1', detectorVersion: 'p4-completion-certificate-v1',
    });
    expect(detectCompletionCertificateAnomalies(input, new Date('2026-08-20T10:04:59.000Z'), 5 * 60_000)).toEqual([]);
  });

  it('reports a certificate with no completion decision deterministically', () => {
    const input = [{
      enrollmentId: 'enrollment-2', courseVersionId: 'version-1', completion: null,
      certificate: { certificateNumber: 'CERT-001', courseVersionId: 'version-1', issuedAt: '2026-08-20T10:00:00.000Z' },
    }];
    expect(detectCompletionCertificateAnomalies(input, now, 5 * 60_000)[0]).toMatchObject({
      code: 'CERTIFICATE_ISSUED_COMPLETION_MISSING', businessKey: 'enrollment-2',
    });
  });
});
