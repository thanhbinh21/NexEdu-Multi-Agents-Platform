import { createHash } from 'node:crypto';
import type { EvidenceQuality } from '../evidence/evidence-normalizer.js';

export type PaymentEnrollmentFact =
  | {
    kind: 'PAYMENT_COMPLETED';
    eventId: string;
    orderId: string;
    courseVersionId: string;
    occurredAt: string;
  }
  | {
    kind: 'ENROLLMENT_CREATED';
    eventId: string;
    orderId: string;
    enrollmentId: string;
    courseVersionId: string;
    occurredAt: string;
  };

export type PaymentEnrollmentProjection = {
  orderId: string | null;
  payment: Extract<PaymentEnrollmentFact, { kind: 'PAYMENT_COMPLETED' }> | null;
  enrollment: Extract<PaymentEnrollmentFact, { kind: 'ENROLLMENT_CREATED' }> | null;
  latestOccurredAt: string | null;
  freshUntil: string | null;
  quality: EvidenceQuality;
  checksum: string;
};

function parseOccurredAt(fact: PaymentEnrollmentFact): number {
  const timestamp = new Date(fact.occurredAt).getTime();
  if (Number.isNaN(timestamp)) throw new Error(`Invalid occurredAt for evidence event ${fact.eventId}`);
  return timestamp;
}

function canonicalFacts(facts: PaymentEnrollmentFact[]): PaymentEnrollmentFact[] {
  return [...facts].sort((left, right) => {
    const timeDifference = parseOccurredAt(left) - parseOccurredAt(right);
    if (timeDifference !== 0) return timeDifference;
    return left.eventId.localeCompare(right.eventId);
  });
}

export function buildPaymentEnrollmentProjection(
  facts: PaymentEnrollmentFact[],
  observedAt: Date,
  freshnessMs: number,
): PaymentEnrollmentProjection {
  const ordered = canonicalFacts(facts);
  const orderIds = new Set(ordered.map((fact) => fact.orderId));
  if (orderIds.size > 1) throw new Error('A payment enrollment projection must contain one order');
  if (Number.isNaN(observedAt.getTime()) || !Number.isFinite(freshnessMs) || freshnessMs < 0) throw new Error('Invalid projection freshness boundary');

  const payment = ordered.filter((fact): fact is Extract<PaymentEnrollmentFact, { kind: 'PAYMENT_COMPLETED' }> => fact.kind === 'PAYMENT_COMPLETED').at(-1) ?? null;
  const enrollment = ordered.filter((fact): fact is Extract<PaymentEnrollmentFact, { kind: 'ENROLLMENT_CREATED' }> => fact.kind === 'ENROLLMENT_CREATED').at(-1) ?? null;
  const latest = ordered.at(-1) ?? null;
  const isComplete = Boolean(payment && enrollment);
  const quality: EvidenceQuality = !latest
    ? 'UNKNOWN'
    : !isComplete
      ? 'PARTIAL'
      : observedAt.getTime() - parseOccurredAt(latest) > freshnessMs
        ? 'STALE'
        : 'FRESH';
  const checksum = createHash('sha256').update(JSON.stringify(ordered)).digest('hex');

  return {
    orderId: latest?.orderId ?? null,
    payment,
    enrollment,
    latestOccurredAt: latest ? new Date(latest.occurredAt).toISOString() : null,
    freshUntil: latest ? new Date(parseOccurredAt(latest) + freshnessMs).toISOString() : null,
    quality,
    checksum,
  };
}
