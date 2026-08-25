import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildPaymentEnrollmentProjection, type PaymentEnrollmentFact } from './payment-enrollment-projection.js';
import { JourneyProjectionService } from './journey-projection.service.js';

const SUPPORTED_EVIDENCE_TYPES = ['payment.order.completed', 'learning.enrollment.created'];
const DEFAULT_FRESHNESS_MS = 5 * 60_000;

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Projection evidence payload must be an object');
  return value as Record<string, unknown>;
}

function requiredString(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  if (typeof value !== 'string' || value.length === 0) throw new Error(`Projection evidence is missing ${key}`);
  return value;
}

function toFact(evidence: { eventId: string; evidenceType: string; occurredAt: Date; payload: unknown }): PaymentEnrollmentFact {
  const data = asRecord(evidence.payload);
  const common = {
    eventId: evidence.eventId,
    orderId: requiredString(data, 'order_id'),
    courseVersionId: requiredString(data, 'course_version_id'),
    occurredAt: evidence.occurredAt.toISOString(),
  };
  if (evidence.evidenceType === 'payment.order.completed') return { kind: 'PAYMENT_COMPLETED', ...common };
  if (evidence.evidenceType === 'learning.enrollment.created') {
    return { kind: 'ENROLLMENT_CREATED', ...common, enrollmentId: requiredString(data, 'enrollment_id') };
  }
  throw new Error(`Unsupported projection evidence type: ${evidence.evidenceType}`);
}

@Injectable()
export class PaymentEnrollmentProjectionUpdater {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projections: JourneyProjectionService,
  ) {}

  async refresh(correlationId: string, observedAt: Date): Promise<{ id: string; quality: string; checksum: string }> {
    const evidence = await this.prisma.evidenceItem.findMany({
      where: { correlationId, evidenceType: { in: SUPPORTED_EVIDENCE_TYPES } },
      select: { eventId: true, evidenceType: true, occurredAt: true, payload: true },
    });
    const projection = buildPaymentEnrollmentProjection(evidence.map(toFact), observedAt, DEFAULT_FRESHNESS_MS);
    return this.projections.upsertPaymentEnrollment(projection, correlationId);
  }
}
