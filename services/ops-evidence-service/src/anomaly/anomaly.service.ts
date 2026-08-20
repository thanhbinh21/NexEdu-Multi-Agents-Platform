import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DetectedAnomaly } from './payment-enrollment-detector.js';

type AnomalyListInput = {
  state?: 'OPEN' | 'RESOLVED';
  page: number;
  limit: number;
};

type AnomalyQueueItem = {
  id: string;
  code: string;
  detectorVersion: string;
  businessKey: string;
  state: 'OPEN' | 'RESOLVED';
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  evidenceQuality: 'FRESH' | 'STALE' | 'PARTIAL' | 'UNKNOWN';
  evidenceObservedAt: string | null;
  evidenceFreshUntil: string | null;
  evidenceProvenance: Array<{ sourceService: string; eventId: string }>;
  assignedToUserId: string | null;
  assignedAt: string | null;
};

type RepairOperation = 'LEARNING_RECONCILE_ENROLLMENT' | 'LEARNING_RECONCILE_COMPLETION';

function operationForAnomaly(code: string): RepairOperation | null {
  if (code === 'PAYMENT_COMPLETED_ENROLLMENT_MISSING') return 'LEARNING_RECONCILE_ENROLLMENT';
  if (code === 'COMPLETION_ELIGIBLE_CERTIFICATE_MISSING') return 'LEARNING_RECONCILE_COMPLETION';
  return null;
}

function sanitizeEvidenceProvenance(value: unknown): Array<{ sourceService: string; eventId: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const record = item as Record<string, unknown>;
    return typeof record.sourceService === 'string' && typeof record.eventId === 'string'
      ? [{ sourceService: record.sourceService, eventId: record.eventId }]
      : [];
  });
}

@Injectable()
export class AnomalyService {
  constructor(private readonly prisma: PrismaService) {}

  async record(detected: DetectedAnomaly): Promise<{ id: string; state: 'OPEN' }> {
    const existing = await this.prisma.anomaly.findUnique({ where: { fingerprint: detected.fingerprint }, select: { id: true, state: true } });
    const snapshot = detected.snapshot as Prisma.InputJsonValue;
    const evidence = detected.evidence;
    const evidenceData = {
      evidenceQuality: evidence?.quality ?? 'UNKNOWN',
      evidenceObservedAt: evidence?.observedAt ? new Date(evidence.observedAt) : null,
      evidenceFreshUntil: evidence?.freshUntil ? new Date(evidence.freshUntil) : null,
      evidenceProvenance: evidence?.provenance as Prisma.InputJsonValue | undefined,
    };
    const anomaly = existing
      ? await this.prisma.anomaly.update({
        where: { id: existing.id },
        data: { state: 'OPEN', lastSeenAt: new Date(), resolvedAt: null, snapshot, ...evidenceData },
        select: { id: true, state: true },
      })
      : await this.prisma.anomaly.create({
        data: { code: detected.code, detectorVersion: detected.detectorVersion, businessKey: detected.businessKey, fingerprint: detected.fingerprint, snapshot, ...evidenceData },
        select: { id: true, state: true },
      });

    await this.prisma.anomalyOccurrence.create({ data: { anomalyId: anomaly.id, snapshot } });
    return { id: anomaly.id, state: 'OPEN' };
  }

  async resolve(anomalyId: string): Promise<{ id: string; state: 'RESOLVED' }> {
    const anomaly = await this.prisma.anomaly.update({
      where: { id: anomalyId },
      data: { state: 'RESOLVED', resolvedAt: new Date() },
      select: { id: true, state: true },
    });
    return { id: anomaly.id, state: 'RESOLVED' };
  }

  async assign(anomalyId: string, assigneeUserId: string | null, assignedByUserId: string): Promise<{ id: string; assignedToUserId: string | null }> {
    return this.prisma.$transaction(async (tx) => {
      const anomaly = await tx.anomaly.update({
        where: { id: anomalyId },
        data: { assignedToUserId: assigneeUserId, assignedAt: new Date() },
        select: { id: true, assignedToUserId: true },
      });
      await tx.anomalyAssignment.create({ data: { anomalyId, assigneeUserId, assignedByUserId } });
      return anomaly;
    });
  }

  async timeline(anomalyId: string): Promise<{
    anomalyId: string;
    businessKey: string;
    evidence: Array<{
      id: string;
      sourceService: string;
      evidenceType: string;
      eventId: string;
      occurredAt: string;
      observedAt: string;
      quality: 'FRESH' | 'STALE' | 'PARTIAL' | 'UNKNOWN';
      freshUntil: string | null;
    }>;
  } | null> {
    const anomaly = await this.prisma.anomaly.findUnique({ where: { id: anomalyId }, select: { id: true, businessKey: true } });
    if (!anomaly) return null;
    const evidence = await this.prisma.evidenceItem.findMany({
      where: { correlationId: anomaly.businessKey },
      orderBy: { occurredAt: 'asc' },
      select: {
        id: true,
        sourceService: true,
        evidenceType: true,
        eventId: true,
        occurredAt: true,
        observedAt: true,
        quality: true,
        freshUntil: true,
      },
    });
    return {
      anomalyId: anomaly.id,
      businessKey: anomaly.businessKey,
      evidence: evidence.map((item) => ({
        id: item.id,
        sourceService: item.sourceService,
        evidenceType: item.evidenceType,
        eventId: item.eventId,
        occurredAt: item.occurredAt.toISOString(),
        observedAt: item.observedAt.toISOString(),
        quality: item.quality as 'FRESH' | 'STALE' | 'PARTIAL' | 'UNKNOWN',
        freshUntil: item.freshUntil?.toISOString() ?? null,
      })),
    };
  }

  async previewRepair(anomalyId: string, actorUserId: string, traceId: string | null, now = new Date()): Promise<{
    anomalyId: string;
    businessKey: string;
    expectedFingerprint: string;
    status: 'READY' | 'BLOCKED';
    operation: RepairOperation | null;
    executionEnabled: false;
    blockedReasons: string[];
  } | null> {
    const anomaly = await this.prisma.anomaly.findUnique({
      where: { id: anomalyId },
      select: { id: true, code: true, fingerprint: true, businessKey: true, state: true, evidenceQuality: true, evidenceFreshUntil: true },
    });
    if (!anomaly) return null;

    const operation = operationForAnomaly(anomaly.code);
    const isFresh = anomaly.evidenceQuality === 'FRESH'
      && (!anomaly.evidenceFreshUntil || anomaly.evidenceFreshUntil.getTime() >= now.getTime());
    const blockedReasons = [
      ...(anomaly.state === 'OPEN' ? [] : ['ANOMALY_NOT_OPEN']),
      ...(isFresh ? [] : ['EVIDENCE_NOT_FRESH']),
      ...(operation ? [] : ['OPERATION_NOT_ALLOWLISTED']),
    ];
    const preview: {
      anomalyId: string;
      businessKey: string;
      expectedFingerprint: string;
      status: 'READY' | 'BLOCKED';
      operation: RepairOperation | null;
      executionEnabled: false;
      blockedReasons: string[];
    } = {
      anomalyId: anomaly.id,
      businessKey: anomaly.businessKey,
      expectedFingerprint: anomaly.fingerprint,
      status: blockedReasons.length === 0 ? 'READY' : 'BLOCKED',
      operation,
      // This API deliberately never invokes an owner command. Execution needs a separate approved slice.
      executionEnabled: false,
      blockedReasons,
    };
    await this.prisma.repairPreviewAudit.create({
      data: {
        anomalyId: anomaly.id,
        actorUserId,
        traceId,
        status: preview.status,
        operation: preview.operation,
        expectedFingerprint: anomaly.fingerprint,
        blockedReasons: blockedReasons as Prisma.InputJsonValue,
      },
    });
    return preview;
  }

  async list(input: AnomalyListInput, now = new Date()): Promise<{
    anomalies: AnomalyQueueItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = Math.min(1_000, Math.max(1, input.page));
    const limit = Math.min(100, Math.max(1, input.limit));
    const where = input.state ? { state: input.state } : {};
    const [anomalies, total] = await Promise.all([
      this.prisma.anomaly.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { lastSeenAt: 'desc' },
        select: {
          id: true,
          code: true,
          detectorVersion: true,
          businessKey: true,
          state: true,
          firstSeenAt: true,
          lastSeenAt: true,
          resolvedAt: true,
          evidenceQuality: true,
          evidenceObservedAt: true,
          evidenceFreshUntil: true,
          evidenceProvenance: true,
          assignedToUserId: true,
          assignedAt: true,
        },
      }),
      this.prisma.anomaly.count({ where }),
    ]);

    return {
      anomalies: anomalies.map((anomaly) => ({
        id: anomaly.id,
        code: anomaly.code,
        detectorVersion: anomaly.detectorVersion,
        businessKey: anomaly.businessKey,
        state: anomaly.state as 'OPEN' | 'RESOLVED',
        firstSeenAt: anomaly.firstSeenAt.toISOString(),
        lastSeenAt: anomaly.lastSeenAt.toISOString(),
        resolvedAt: anomaly.resolvedAt?.toISOString() ?? null,
        evidenceQuality: (anomaly.evidenceQuality ?? 'UNKNOWN') === 'FRESH' && anomaly.evidenceFreshUntil && anomaly.evidenceFreshUntil.getTime() < now.getTime()
          ? 'STALE'
          : (anomaly.evidenceQuality ?? 'UNKNOWN') as AnomalyQueueItem['evidenceQuality'],
        evidenceObservedAt: anomaly.evidenceObservedAt?.toISOString() ?? null,
        evidenceFreshUntil: anomaly.evidenceFreshUntil?.toISOString() ?? null,
        evidenceProvenance: sanitizeEvidenceProvenance(anomaly.evidenceProvenance),
        assignedToUserId: anomaly.assignedToUserId ?? null,
        assignedAt: anomaly.assignedAt?.toISOString() ?? null,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
