import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const replayTopics = [
  'payment.order.completed',
  'learning.enrollment.created',
  'learning.completion.decided.v1',
  'learning.certificate.issued.v1',
] as const;

export type ReplayTopic = typeof replayTopics[number];

export type ReplayPreviewInput = {
  topic: ReplayTopic;
  correlationId: string | null;
  fromOccurredAt: Date;
  toOccurredAt: Date;
  limit: number;
  reason: string;
  idempotencyKey: string;
};

type ReplayPreview = {
  status: 'READY' | 'BLOCKED';
  executionEnabled: false;
  topic: ReplayTopic;
  candidateCount: number;
  truncated: boolean;
  candidates: Array<{ eventId: string; correlationId: string | null; occurredAt: string }>;
  blockedReasons: string[];
};

function restorePreview(audit: {
  status: string;
  topic: string;
  candidateCount: number;
  truncated: boolean;
  candidateEventIds: unknown;
  candidateCorrelations: unknown;
  candidateOccurredAt: unknown;
  blockedReasons: unknown;
}): ReplayPreview {
  const eventIds = Array.isArray(audit.candidateEventIds) ? audit.candidateEventIds : [];
  const correlations = Array.isArray(audit.candidateCorrelations) ? audit.candidateCorrelations : [];
  const occurredAt = Array.isArray(audit.candidateOccurredAt) ? audit.candidateOccurredAt : [];
  const blockedReasons = Array.isArray(audit.blockedReasons)
    ? audit.blockedReasons.filter((reason): reason is string => typeof reason === 'string')
    : [];
  const candidates = eventIds.flatMap((eventId, index) => (
    typeof eventId === 'string' && typeof occurredAt[index] === 'string'
      ? [{ eventId, correlationId: typeof correlations[index] === 'string' ? correlations[index] : null, occurredAt: occurredAt[index] }]
      : []
  ));
  return {
    status: audit.status === 'READY' ? 'READY' : 'BLOCKED',
    executionEnabled: false,
    topic: audit.topic as ReplayTopic,
    candidateCount: audit.candidateCount,
    truncated: audit.truncated,
    candidates,
    blockedReasons,
  };
}

@Injectable()
export class ReplayPreviewService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(input: ReplayPreviewInput, actorUserId: string, traceId: string | null): Promise<ReplayPreview> {
    const existing = await this.prisma.replayPreviewAudit.findUnique({
      where: { actorUserId_idempotencyKey: { actorUserId, idempotencyKey: input.idempotencyKey } },
      select: {
        status: true, topic: true, candidateCount: true, truncated: true,
        candidateEventIds: true, candidateCorrelations: true, candidateOccurredAt: true, blockedReasons: true,
      },
    });
    if (existing) return restorePreview(existing);

    const evidence = await this.prisma.evidenceItem.findMany({
      where: {
        evidenceType: input.topic,
        ...(input.correlationId ? { correlationId: input.correlationId } : {}),
        occurredAt: { gte: input.fromOccurredAt, lte: input.toOccurredAt },
      },
      take: input.limit + 1,
      orderBy: [{ occurredAt: 'asc' }, { eventId: 'asc' }],
      select: { eventId: true, correlationId: true, occurredAt: true },
    });
    const truncated = evidence.length > input.limit;
    const candidates = evidence.slice(0, input.limit).map((item) => ({
      eventId: item.eventId,
      correlationId: item.correlationId,
      occurredAt: item.occurredAt.toISOString(),
    }));
    const preview: ReplayPreview = {
      status: candidates.length > 0 ? 'READY' : 'BLOCKED',
      executionEnabled: false,
      topic: input.topic,
      candidateCount: candidates.length,
      truncated,
      candidates,
      blockedReasons: candidates.length > 0 ? [] : ['NO_LOCAL_EVIDENCE'],
    };
    const auditData = {
      actorUserId,
      traceId,
      idempotencyKey: input.idempotencyKey,
      topic: input.topic,
      correlationId: input.correlationId,
      fromOccurredAt: input.fromOccurredAt,
      toOccurredAt: input.toOccurredAt,
      requestedLimit: input.limit,
      reason: input.reason,
      status: preview.status,
      candidateCount: preview.candidateCount,
      truncated,
      candidateEventIds: candidates.map((candidate) => candidate.eventId) as Prisma.InputJsonValue,
      candidateCorrelations: candidates.map((candidate) => candidate.correlationId) as Prisma.InputJsonValue,
      candidateOccurredAt: candidates.map((candidate) => candidate.occurredAt) as Prisma.InputJsonValue,
      blockedReasons: preview.blockedReasons as Prisma.InputJsonValue,
    };
    try {
      await this.prisma.replayPreviewAudit.create({ data: auditData });
      return preview;
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'P2002') throw error;
      const concurrent = await this.prisma.replayPreviewAudit.findUnique({
        where: { actorUserId_idempotencyKey: { actorUserId, idempotencyKey: input.idempotencyKey } },
        select: {
          status: true, topic: true, candidateCount: true, truncated: true,
          candidateEventIds: true, candidateCorrelations: true, candidateOccurredAt: true, blockedReasons: true,
        },
      });
      if (!concurrent) throw error;
      return restorePreview(concurrent);
    }
  }
}
