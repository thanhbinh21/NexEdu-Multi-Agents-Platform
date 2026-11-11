import { describe, expect, it, vi } from 'vitest';
import { OperationsMetricsController } from '../../src/infrastructure/observability/operations-metrics.controller.js';

describe('Learning operations metrics controller', () => {
  it('returns owner outbox counts and oldest age from bounded status aggregates', async () => {
    const prisma = {
      outboxEvent: {
        count: vi.fn().mockResolvedValue(10),
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date('2026-11-11T00:00:00Z') }),
        groupBy: vi.fn().mockResolvedValue([
          { status: 'PENDING', _count: { id: 2 } },
          { status: 'PROCESSING', _count: { id: 3 } },
          { status: 'FAILED', _count: { id: 5 } },
          { status: 'PUBLISHED', _count: { id: 999 } },
        ]),
      },
    };
    const controller = new OperationsMetricsController(prisma as never);
    const response = await controller.outbox({ headers: { 'x-trace-id': 'trace-owner-metrics' } } as never,
      new Date('2026-11-11T00:01:00Z'));

    expect(response.data).toEqual([
      { name: 'outbox_open_total', value: 10 },
      { name: 'outbox_pending_total', value: 2 },
      { name: 'outbox_processing_total', value: 3 },
      { name: 'outbox_failed_total', value: 5 },
      { name: 'outbox_oldest_age_seconds', value: 60 },
    ]);
    const where = { status: { in: ['PENDING', 'PROCESSING', 'FAILED'] } };
    expect(prisma.outboxEvent.groupBy).toHaveBeenCalledWith({ by: ['status'], where, _count: { id: true } });
    expect(prisma.outboxEvent.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }));
  });
});
