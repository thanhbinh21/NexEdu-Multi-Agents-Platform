import { createHash } from 'node:crypto';
import type { EvidenceQuality } from '../evidence/evidence-normalizer.js';

export type CompletionCertificateFact =
  | {
    kind: 'COMPLETION_DECIDED';
    eventId: string;
    enrollmentId: string;
    courseVersionId: string;
    outcome: 'COMPLETED' | 'INELIGIBLE';
    occurredAt: string;
  }
  | {
    kind: 'CERTIFICATE_ISSUED';
    eventId: string;
    enrollmentId: string;
    courseVersionId: string;
    certificateNumber: string;
    occurredAt: string;
  };

export type CompletionCertificateProjection = {
  enrollmentId: string | null;
  completion: Extract<CompletionCertificateFact, { kind: 'COMPLETION_DECIDED' }> | null;
  certificate: Extract<CompletionCertificateFact, { kind: 'CERTIFICATE_ISSUED' }> | null;
  latestOccurredAt: string | null;
  freshUntil: string | null;
  quality: EvidenceQuality;
  checksum: string;
};

function parseOccurredAt(fact: CompletionCertificateFact): number {
  const timestamp = new Date(fact.occurredAt).getTime();
  if (Number.isNaN(timestamp)) throw new Error(`Invalid occurredAt for evidence event ${fact.eventId}`);
  return timestamp;
}

function canonicalFacts(facts: CompletionCertificateFact[]): CompletionCertificateFact[] {
  return [...facts].sort((left, right) => {
    const timeDifference = parseOccurredAt(left) - parseOccurredAt(right);
    if (timeDifference !== 0) return timeDifference;
    return left.eventId.localeCompare(right.eventId);
  });
}

export function buildCompletionCertificateProjection(
  facts: CompletionCertificateFact[],
  observedAt: Date,
  freshnessMs: number,
): CompletionCertificateProjection {
  const ordered = canonicalFacts(facts);
  const enrollmentIds = new Set(ordered.map((fact) => fact.enrollmentId));
  if (enrollmentIds.size > 1) throw new Error('A completion certificate projection must contain one enrollment');
  if (Number.isNaN(observedAt.getTime()) || !Number.isFinite(freshnessMs) || freshnessMs < 0) throw new Error('Invalid projection freshness boundary');

  const completion = ordered.filter((fact): fact is Extract<CompletionCertificateFact, { kind: 'COMPLETION_DECIDED' }> => fact.kind === 'COMPLETION_DECIDED').at(-1) ?? null;
  const certificate = ordered.filter((fact): fact is Extract<CompletionCertificateFact, { kind: 'CERTIFICATE_ISSUED' }> => fact.kind === 'CERTIFICATE_ISSUED').at(-1) ?? null;
  const latest = ordered.at(-1) ?? null;
  const isSatisfied = completion?.outcome === 'INELIGIBLE' || (completion?.outcome === 'COMPLETED' && Boolean(certificate));
  const quality: EvidenceQuality = !latest
    ? 'UNKNOWN'
    : !isSatisfied
      ? 'PARTIAL'
      : observedAt.getTime() - parseOccurredAt(latest) > freshnessMs
        ? 'STALE'
        : 'FRESH';
  const checksum = createHash('sha256').update(JSON.stringify(ordered)).digest('hex');

  return {
    enrollmentId: latest?.enrollmentId ?? null,
    completion,
    certificate,
    latestOccurredAt: latest ? new Date(latest.occurredAt).toISOString() : null,
    freshUntil: latest ? new Date(parseOccurredAt(latest) + freshnessMs).toISOString() : null,
    quality,
    checksum,
  };
}
