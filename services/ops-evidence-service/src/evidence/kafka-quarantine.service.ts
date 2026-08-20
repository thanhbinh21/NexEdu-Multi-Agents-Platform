import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { MetricsRegistry } from '../metrics/metrics-registry.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const QUARANTINE_TTL_MS = 7 * 24 * 60 * 60 * 1_000;

@Injectable()
export class KafkaQuarantineService {
  constructor(private readonly prisma: PrismaService, private readonly metrics: MetricsRegistry) {}

  async quarantine(input: { topic: string; sourceService: string; rawValue: string; reason: string; traceId: string | null }, now = new Date()): Promise<{ id: string; created: boolean }> {
    const rawPayloadHash = createHash('sha256').update(input.rawValue).digest('hex');
    const where = { sourceService_topic_rawPayloadHash: { sourceService: input.sourceService, topic: input.topic, rawPayloadHash } };
    const existing = await this.prisma.kafkaQuarantine.findUnique({ where, select: { id: true } });
    if (existing) {
      await this.prisma.kafkaQuarantine.update({
        where,
        data: { lastSeenAt: now, deliveryCount: { increment: 1 }, reason: input.reason, traceId: input.traceId, state: 'ACTIVE', expiresAt: new Date(now.getTime() + QUARANTINE_TTL_MS) },
      });
      this.metrics.increment('evidence_quarantined_total');
      return { id: existing.id, created: false };
    }
    const created = await this.prisma.kafkaQuarantine.create({
      data: {
        topic: input.topic, sourceService: input.sourceService, reason: input.reason, traceId: input.traceId,
        rawPayloadHash, lastSeenAt: now, expiresAt: new Date(now.getTime() + QUARANTINE_TTL_MS),
      },
      select: { id: true },
    });
    this.metrics.increment('evidence_quarantined_total');
    return { id: created.id, created: true };
  }

  async expireDue(now = new Date()): Promise<number> {
    const due = await this.prisma.kafkaQuarantine.findMany({
      where: { state: 'ACTIVE', expiresAt: { lt: now } },
      select: { id: true },
      orderBy: { expiresAt: 'asc' },
      take: 100,
    });
    if (due.length === 0) return 0;
    const result = await this.prisma.kafkaQuarantine.updateMany({
      where: { id: { in: due.map((item) => item.id) }, state: 'ACTIVE' },
      data: { state: 'EXPIRED' },
    });
    if (result.count > 0) this.metrics.incrementBy('evidence_quarantine_expired_total', result.count);
    return result.count;
  }
}
