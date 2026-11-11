import { recordOwnerOutboxMetrics } from '@lms/nestjs-common';
import type { PrismaService } from '../../prisma/prisma.service.js';

const OPEN_OUTBOX_STATUSES = ['PENDING', 'PROCESSING', 'FAILED'] as const;

export async function refreshLearningOutboxMetrics(prisma: PrismaService, now = new Date()) {
  const where = { status: { in: [...OPEN_OUTBOX_STATUSES] } };
  const [oldest, byStatus] = await Promise.all([
    prisma.outboxEvent.findFirst({ where, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.outboxEvent.groupBy({ by: ['status'], where, _count: { id: true } }),
  ]);
  const count = (status: string) => byStatus.find((item) => item.status === status)?._count.id || 0;
  const snapshot = {
    pending: count('PENDING'),
    processing: count('PROCESSING'),
    failed: count('FAILED'),
    oldestAgeSeconds: oldest ? Math.max(0, Math.floor((now.getTime() - oldest.createdAt.getTime()) / 1_000)) : 0,
  };
  recordOwnerOutboxMetrics(snapshot);
  return snapshot;
}
