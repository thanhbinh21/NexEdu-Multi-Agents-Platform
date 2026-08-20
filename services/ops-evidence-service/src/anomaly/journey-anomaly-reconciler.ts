import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  detectCompletionCertificateAnomalies,
  detectEnrollmentDuplicateAnomalies,
  detectPaymentEnrollmentAnomalies,
  type DetectedAnomaly,
  type CompletionCertificateSnapshot,
  type PaymentEnrollmentSnapshot,
} from './payment-enrollment-detector.js';
import { AnomalyService } from './anomaly.service.js';

const PAYMENT_ENROLLMENT_TYPES = ['payment.order.completed', 'learning.enrollment.created'];
const COMPLETION_CERTIFICATE_TYPES = ['learning.completion.decided.v1', 'learning.certificate.issued.v1'];

type LocalEvidence = {
  sourceService: string;
  eventId: string;
  evidenceType: string;
  occurredAt: Date;
  payload: unknown;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function stringAt(payload: unknown, key: string): string | null {
  const value = asRecord(payload)?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isCompletionOutcome(value: string | null): value is 'COMPLETED' | 'INELIGIBLE' {
  return value === 'COMPLETED' || value === 'INELIGIBLE';
}

function latest(events: LocalEvidence[], evidenceType: string): LocalEvidence | null {
  return events.filter((item) => item.evidenceType === evidenceType).at(-1) ?? null;
}

function withEvidence(detected: DetectedAnomaly[], evidence: LocalEvidence[], observedAt: Date, freshnessMs: number): DetectedAnomaly[] {
  const latestOccurredAt = evidence.at(-1)?.occurredAt;
  const freshUntil = latestOccurredAt ? new Date(latestOccurredAt.getTime() + freshnessMs).toISOString() : undefined;
  return detected.map((item) => ({
    ...item,
    evidence: {
      quality: item.code.includes('MISSING') ? 'PARTIAL' : 'FRESH',
      observedAt: observedAt.toISOString(),
      freshUntil,
      provenance: evidence.map((item) => ({ sourceService: item.sourceService, eventId: item.eventId })),
    },
  }));
}

@Injectable()
export class JourneyAnomalyReconciler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly anomalies: AnomalyService,
  ) {}

  async reconcilePaymentEnrollment(orderId: string, observedAt: Date, graceMs: number): Promise<void> {
    const evidence = await this.findEvidence(orderId, PAYMENT_ENROLLMENT_TYPES);
    const payment = latest(evidence, 'payment.order.completed');
    const enrollment = latest(evidence, 'learning.enrollment.created');
    const courseVersionId = payment ? stringAt(payment.payload, 'course_version_id') : null;
    const paymentOrderId = payment ? stringAt(payment.payload, 'order_id') : null;
    if (!payment || !courseVersionId || paymentOrderId !== orderId) return;

    const snapshots: PaymentEnrollmentSnapshot[] = [{
      orderId,
      courseVersionId,
      paidAt: payment.occurredAt.toISOString(),
      enrollment: enrollment ? { courseVersionId: stringAt(enrollment.payload, 'course_version_id') } : null,
    }];
    const enrollmentIds = evidence
      .filter((item) => item.evidenceType === 'learning.enrollment.created')
      .flatMap((item) => {
        const enrollmentId = stringAt(item.payload, 'enrollment_id');
        return enrollmentId ? [enrollmentId] : [];
      });
    const detected = [
      ...detectPaymentEnrollmentAnomalies(snapshots, observedAt, graceMs),
      ...detectEnrollmentDuplicateAnomalies([{ orderId, enrollmentIds }]),
    ];
    await Promise.all(withEvidence(detected, evidence, observedAt, graceMs).map((item) => this.anomalies.record(item)));
  }

  async reconcileCompletionCertificate(enrollmentId: string, observedAt: Date, graceMs: number): Promise<void> {
    const evidence = await this.findEvidence(enrollmentId, COMPLETION_CERTIFICATE_TYPES);
    const completion = latest(evidence, 'learning.completion.decided.v1');
    const certificate = latest(evidence, 'learning.certificate.issued.v1');
    const courseVersionId = stringAt(completion?.payload, 'course_version_id') ?? stringAt(certificate?.payload, 'course_version_id');
    if (!courseVersionId) return;

    const outcome = stringAt(completion?.payload, 'outcome');
    const snapshots: CompletionCertificateSnapshot[] = [{
      enrollmentId,
      courseVersionId,
      completion: completion && isCompletionOutcome(outcome)
        ? { outcome, decidedAt: completion.occurredAt.toISOString() }
        : null,
      certificate: certificate
        ? (() => {
          const certificateNumber = stringAt(certificate.payload, 'certificate_number');
          const certificateCourseVersionId = stringAt(certificate.payload, 'course_version_id');
          return certificateNumber && certificateCourseVersionId
            ? { certificateNumber, courseVersionId: certificateCourseVersionId, issuedAt: certificate.occurredAt.toISOString() }
            : null;
        })()
        : null,
    }];
    const detected = detectCompletionCertificateAnomalies(snapshots, observedAt, graceMs);
    await Promise.all(withEvidence(detected, evidence, observedAt, graceMs).map((item) => this.anomalies.record(item)));
  }

  private async findEvidence(correlationId: string, evidenceTypes: string[]): Promise<LocalEvidence[]> {
    return this.prisma.evidenceItem.findMany({
      where: { correlationId, evidenceType: { in: evidenceTypes } },
      select: { sourceService: true, eventId: true, evidenceType: true, occurredAt: true, payload: true },
      orderBy: { occurredAt: 'asc' },
    });
  }
}
