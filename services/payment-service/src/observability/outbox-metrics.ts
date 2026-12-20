import { recordOwnerOutboxMetrics } from '@lms/nestjs-common';
import type { PrismaService } from '../prisma/prisma.service.js';

const OPEN_OUTBOX_STATUSES = ['PENDING', 'PROCESSING', 'FAILED'] as const;
const ACTIONABLE_OUTBOX_STATUSES = ['PENDING', 'PROCESSING'] as const;

export async function refreshPaymentOutboxMetrics(prisma: PrismaService, now = new Date()) {
  const where = { status: { in: [...OPEN_OUTBOX_STATUSES] } };
  const [oldest, oldestActionable, oldestFailed, byStatus] = await Promise.all([
    prisma.outboxEvent.findFirst({ where, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.outboxEvent.findFirst({
      where: { status: { in: [...ACTIONABLE_OUTBOX_STATUSES] } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
    prisma.outboxEvent.findFirst({
      where: { status: 'FAILED' },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
    prisma.outboxEvent.groupBy({ by: ['status'], where, _count: { id: true } }),
  ]);
  const count = (status: string) => byStatus.find((item) => item.status === status)?._count.id || 0;
  const ageSeconds = (row: { createdAt: Date } | null | undefined) =>
    row ? Math.max(0, Math.floor((now.getTime() - row.createdAt.getTime()) / 1_000)) : 0;
  const snapshot = {
    pending: count('PENDING'),
    processing: count('PROCESSING'),
    failed: count('FAILED'),
    oldestAgeSeconds: ageSeconds(oldest),
    oldestActionableAgeSeconds: ageSeconds(oldestActionable),
    oldestFailedAgeSeconds: ageSeconds(oldestFailed),
    sampledAtEpochSeconds: Math.floor(now.getTime() / 1_000),
  };
  recordOwnerOutboxMetrics(snapshot);
  return snapshot;
}
