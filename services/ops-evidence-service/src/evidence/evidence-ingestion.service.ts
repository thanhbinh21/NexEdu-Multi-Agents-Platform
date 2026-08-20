import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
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

@Injectable()
export class EvidenceIngestionService {
  constructor(private readonly prisma: PrismaService) {}

  async ingest(input: EvidenceEnvelopeInput, sourceService: string): Promise<EvidenceIngestionResult> {
    if (!ALLOWED_SOURCE_SERVICES.has(sourceService)) {
      throw new Error(`Evidence source service is not allowed: ${sourceService}`);
    }

    const evidence = normalizeEvidenceEnvelope(input, sourceService);
    const where = { sourceService_eventId: { sourceService, eventId: evidence.eventId } };
    const existing = await this.prisma.evidenceItem.findUnique({ where, select: { id: true } });
    if (existing) return { id: existing.id, created: false };

    try {
      const created = await this.prisma.evidenceItem.create({
        data: {
          ...evidence,
          payload: evidence.payload as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      return { id: created.id, created: true };
    } catch (error) {
      // A concurrent consumer can win the same unique key after the pre-read.
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'P2002') throw error;
      const concurrent = await this.prisma.evidenceItem.findUnique({ where, select: { id: true } });
      if (!concurrent) throw error;
      return { id: concurrent.id, created: false };
    }
  }
}
