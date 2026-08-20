import { createHash } from 'node:crypto';

export interface PaymentEnrollmentSnapshot {
  orderId: string;
  courseVersionId: string;
  paidAt: string;
  enrollment: { courseVersionId: string | null } | null;
}

export interface DetectedAnomaly {
  code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING' | 'ENROLLMENT_VERSION_MISMATCH';
  detectorVersion: 'p4-payment-enrollment-v1';
  businessKey: string;
  fingerprint: string;
  snapshot: Record<string, unknown>;
}

function fingerprint(code: DetectedAnomaly['code'], businessKey: string, snapshot: Record<string, unknown>): string {
  const canonical = JSON.stringify({ code, businessKey, snapshot });
  return createHash('sha256').update(canonical).digest('hex');
}

export function detectPaymentEnrollmentAnomalies(
  snapshots: PaymentEnrollmentSnapshot[],
  observedAt: Date,
  graceMs: number,
): DetectedAnomaly[] {
  return [...snapshots]
    .sort((left, right) => left.orderId.localeCompare(right.orderId))
    .flatMap<DetectedAnomaly>((item): DetectedAnomaly[] => {
      const paidAt = new Date(item.paidAt);
      if (Number.isNaN(paidAt.getTime())) return [];
      const snapshot = {
        orderId: item.orderId,
        orderCourseVersionId: item.courseVersionId,
        enrollmentCourseVersionId: item.enrollment?.courseVersionId ?? null,
        paidAt: paidAt.toISOString(),
      };

      if (!item.enrollment) {
        if (observedAt.getTime() - paidAt.getTime() < graceMs) return [];
        const code = 'PAYMENT_COMPLETED_ENROLLMENT_MISSING' as const;
        return [{ code, detectorVersion: 'p4-payment-enrollment-v1' as const, businessKey: item.orderId, fingerprint: fingerprint(code, item.orderId, snapshot), snapshot }];
      }

      if (item.enrollment.courseVersionId !== item.courseVersionId) {
        const code = 'ENROLLMENT_VERSION_MISMATCH' as const;
        return [{ code, detectorVersion: 'p4-payment-enrollment-v1' as const, businessKey: item.orderId, fingerprint: fingerprint(code, item.orderId, snapshot), snapshot }];
      }

      return [];
    });
}
