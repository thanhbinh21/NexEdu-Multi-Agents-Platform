import { createHash } from 'node:crypto';

export interface PaymentEnrollmentSnapshot {
  orderId: string;
  courseVersionId: string;
  paidAt: string;
  enrollment: { courseVersionId: string | null } | null;
}

export interface DetectedAnomaly {
  code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING' | 'ENROLLMENT_VERSION_MISMATCH' | 'ENROLLMENT_EVENT_DUPLICATE' | 'COMPLETION_ELIGIBLE_CERTIFICATE_MISSING' | 'CERTIFICATE_ISSUED_COMPLETION_MISSING' | 'CERTIFICATE_ISSUED_FOR_INELIGIBLE_COMPLETION' | 'CERTIFICATE_VERSION_MISMATCH';
  detectorVersion: 'p4-payment-enrollment-v1' | 'p4-completion-certificate-v1';
  businessKey: string;
  fingerprint: string;
  snapshot: Record<string, unknown>;
  evidence?: {
    quality: 'FRESH' | 'STALE' | 'PARTIAL' | 'UNKNOWN';
    observedAt?: string;
    freshUntil?: string;
    provenance?: Array<{ sourceService: string; eventId: string }>;
  };
}

export interface EnrollmentDuplicateSnapshot {
  orderId: string;
  enrollmentIds: string[];
}

export interface CompletionCertificateSnapshot {
  enrollmentId: string;
  courseVersionId: string;
  completion: { outcome: 'COMPLETED' | 'INELIGIBLE'; decidedAt: string } | null;
  certificate: { certificateNumber: string; courseVersionId: string; issuedAt: string } | null;
}

export function buildAnomalyFingerprint(
  detectorVersion: string,
  code: DetectedAnomaly['code'],
  businessKey: string,
  snapshot: Record<string, unknown>,
): string {
  const canonical = JSON.stringify({ detectorVersion, code, businessKey, snapshot });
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
        const detectorVersion = 'p4-payment-enrollment-v1' as const;
        return [{ code, detectorVersion, businessKey: item.orderId, fingerprint: buildAnomalyFingerprint(detectorVersion, code, item.orderId, snapshot), snapshot }];
      }

      if (item.enrollment.courseVersionId !== item.courseVersionId) {
        const code = 'ENROLLMENT_VERSION_MISMATCH' as const;
        const detectorVersion = 'p4-payment-enrollment-v1' as const;
        return [{ code, detectorVersion, businessKey: item.orderId, fingerprint: buildAnomalyFingerprint(detectorVersion, code, item.orderId, snapshot), snapshot }];
      }

      return [];
    });
}

export function detectEnrollmentDuplicateAnomalies(snapshots: EnrollmentDuplicateSnapshot[]): DetectedAnomaly[] {
  const detectorVersion = 'p4-payment-enrollment-v1' as const;
  return [...snapshots]
    .sort((left, right) => left.orderId.localeCompare(right.orderId))
    .flatMap<DetectedAnomaly>((item): DetectedAnomaly[] => {
      const enrollmentIds = [...new Set(item.enrollmentIds)].sort();
      if (enrollmentIds.length < 2) return [];
      const code = 'ENROLLMENT_EVENT_DUPLICATE' as const;
      const snapshot = { orderId: item.orderId, enrollmentIds };
      return [{
        code,
        detectorVersion,
        businessKey: item.orderId,
        fingerprint: buildAnomalyFingerprint(detectorVersion, code, item.orderId, snapshot),
        snapshot,
      }];
    });
}

export function detectCompletionCertificateAnomalies(
  snapshots: CompletionCertificateSnapshot[],
  observedAt: Date,
  graceMs: number,
): DetectedAnomaly[] {
  const detectorVersion = 'p4-completion-certificate-v1' as const;
  return [...snapshots]
    .sort((left, right) => left.enrollmentId.localeCompare(right.enrollmentId))
    .flatMap<DetectedAnomaly>((item): DetectedAnomaly[] => {
      const snapshot = {
        enrollmentId: item.enrollmentId,
        courseVersionId: item.courseVersionId,
        completionOutcome: item.completion?.outcome ?? null,
        completionDecidedAt: item.completion?.decidedAt ?? null,
        certificateNumber: item.certificate?.certificateNumber ?? null,
        certificateCourseVersionId: item.certificate?.courseVersionId ?? null,
        certificateIssuedAt: item.certificate?.issuedAt ?? null,
      };
      const detected = (code: DetectedAnomaly['code']): DetectedAnomaly => ({
        code,
        detectorVersion,
        businessKey: item.enrollmentId,
        fingerprint: buildAnomalyFingerprint(detectorVersion, code, item.enrollmentId, snapshot),
        snapshot,
      });

      if (!item.completion && item.certificate) return [detected('CERTIFICATE_ISSUED_COMPLETION_MISSING')];
      if (!item.completion) return [];

      const decidedAt = new Date(item.completion.decidedAt);
      if (Number.isNaN(decidedAt.getTime())) return [];
      if (item.completion.outcome === 'COMPLETED' && !item.certificate) {
        return observedAt.getTime() - decidedAt.getTime() >= graceMs
          ? [detected('COMPLETION_ELIGIBLE_CERTIFICATE_MISSING')]
          : [];
      }
      if (item.completion.outcome === 'INELIGIBLE' && item.certificate) return [detected('CERTIFICATE_ISSUED_FOR_INELIGIBLE_COMPLETION')];
      if (item.certificate && item.certificate.courseVersionId !== item.courseVersionId) return [detected('CERTIFICATE_VERSION_MISMATCH')];
      return [];
    });
}
