import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildCompletionCertificateProjection, type CompletionCertificateFact } from './completion-certificate-projection.js';
import { JourneyProjectionService } from './journey-projection.service.js';

const SUPPORTED_EVIDENCE_TYPES = ['learning.completion.decided.v1', 'learning.certificate.issued.v1'];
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

function optionalString(data: Record<string, unknown>, key: string, fallback = 'unknown_version'): string {
  const value = data[key];
  if (typeof value === 'string' && value.length > 0) return value;
  return fallback;
}

function toFact(evidence: { eventId: string; evidenceType: string; occurredAt: Date; payload: unknown }): CompletionCertificateFact {
  const data = asRecord(evidence.payload);
  const common = {
    eventId: evidence.eventId,
    enrollmentId: requiredString(data, 'enrollment_id'),
    courseVersionId: optionalString(data, 'course_version_id'),
    occurredAt: evidence.occurredAt.toISOString(),
  };
  if (evidence.evidenceType === 'learning.completion.decided.v1') {
    const outcome = requiredString(data, 'outcome');
    if (outcome !== 'COMPLETED' && outcome !== 'INELIGIBLE') throw new Error('Completion outcome is unsupported');
    return { kind: 'COMPLETION_DECIDED', ...common, outcome };
  }
  if (evidence.evidenceType === 'learning.certificate.issued.v1') {
    return { kind: 'CERTIFICATE_ISSUED', ...common, certificateNumber: requiredString(data, 'certificate_number') };
  }
  throw new Error(`Unsupported projection evidence type: ${evidence.evidenceType}`);
}

@Injectable()
export class CompletionCertificateProjectionUpdater {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projections: JourneyProjectionService,
  ) {}

  async refresh(correlationId: string, observedAt: Date): Promise<{ id: string; quality: string; checksum: string }> {
    const evidence = await this.prisma.evidenceItem.findMany({
      where: { correlationId, evidenceType: { in: SUPPORTED_EVIDENCE_TYPES } },
      select: { eventId: true, evidenceType: true, occurredAt: true, payload: true },
    });
    const projection = buildCompletionCertificateProjection(evidence.map(toFact), observedAt, DEFAULT_FRESHNESS_MS);
    return this.projections.upsertCompletionCertificate(projection, correlationId);
  }
}
