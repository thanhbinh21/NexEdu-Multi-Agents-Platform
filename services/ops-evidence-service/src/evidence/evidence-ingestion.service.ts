import { Injectable } from '@nestjs/common';
import type { KafkaEventEnvelope } from '@lms/kafka-client';
import type { Prisma } from '../generated/prisma/index.js';
import { MetricsRegistry } from '../metrics/metrics-registry.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeEvidenceEnvelope, type EvidenceEnvelopeInput } from './evidence-normalizer.js';

const ALLOWED_SOURCE_SERVICES = new Set([
  'payment-service',
  'learning-service',
  'notification-service',
  'course-service',
]);

export interface EvidenceIngestionResult {
  id: string;
  created: boolean;
}

function journeyCorrelation(eventType: string, data: unknown): string | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const payload = data as Record<string, unknown>;
  const value = eventType === 'payment.order.completed' || eventType === 'learning.enrollment.created'
    ? payload.order_id
    : eventType === 'learning.completion.decided.v1' || eventType === 'learning.certificate.issued.v1'
      ? payload.enrollment_id
      : null;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

@Injectable()
export class EvidenceIngestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsRegistry = new MetricsRegistry(),
  ) {}

  async ingestKafkaEnvelope(
    envelope: KafkaEventEnvelope<unknown>,
    sourceService: string,
  ): Promise<EvidenceIngestionResult> {
    const projectionCorrelation = journeyCorrelation(envelope.event_type, envelope.data);
    return this.ingest({
      event_id: envelope.event_id,
      event_type: envelope.event_type,
      schema_version: envelope.schema_version,
      timestamp: envelope.timestamp,
      trace_id: envelope.trace_id,
      // Evidence correlation is the explicit reconciliation key for supported journeys.
      // Trace and causation remain available for the transport lineage.
      correlation_id: projectionCorrelation || envelope.correlation_id,
      causation_id: envelope.causation_id,
      data: envelope.data,
    }, sourceService);
  }

  async ingest(input: EvidenceEnvelopeInput, sourceService: string): Promise<EvidenceIngestionResult> {
    if (!ALLOWED_SOURCE_SERVICES.has(sourceService)) {
      this.metrics.increment('evidence_rejected_total');
      throw new Error(`Evidence source service is not allowed: ${sourceService}`);
    }

    let evidence: ReturnType<typeof normalizeEvidenceEnvelope>;
    try {
      evidence = normalizeEvidenceEnvelope(input, sourceService);
    } catch (error) {
      this.metrics.increment('evidence_rejected_total');
      throw error;
    }
    const where = { sourceService_eventId: { sourceService, eventId: evidence.eventId } };
    const existing = await this.prisma.evidenceItem.findUnique({ where, select: { id: true } });
    if (existing) {
      this.metrics.increment('evidence_duplicate_total');
      return { id: existing.id, created: false };
    }

    try {
      const created = await this.prisma.evidenceItem.create({
        data: {
          ...evidence,
          payload: evidence.payload as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      this.metrics.increment('evidence_ingested_total');
      return { id: created.id, created: true };
    } catch (error) {
      // A concurrent consumer can win the same unique key after the pre-read.
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'P2002') throw error;
      const concurrent = await this.prisma.evidenceItem.findUnique({ where, select: { id: true } });
      if (!concurrent) throw error;
      this.metrics.increment('evidence_duplicate_total');
      return { id: concurrent.id, created: false };
    }
  }
}
