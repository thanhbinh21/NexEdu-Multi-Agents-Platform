import { describe, expect, it, vi } from 'vitest';
import { INTERNAL_SCOPES_METADATA_KEY } from '@lms/nestjs-common';
import { OperationsMetricsController } from '../../src/observability/operations-metrics.controller.js';

describe('Payment operations metrics controller', () => {
  it('requires the dedicated internal metrics scope', () => {
    expect(Reflect.getMetadata(INTERNAL_SCOPES_METADATA_KEY, OperationsMetricsController.prototype.outbox))
      .toEqual(['payment:ops-metrics:read']);
  });

  it('returns owner outbox counts and oldest age without exposing row data', async () => {
    const prisma = {
      outboxEvent: {
        count: vi.fn().mockResolvedValue(4),
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date('2026-11-11T00:00:00Z') }),
        groupBy: vi.fn().mockResolvedValue([
          { status: 'PENDING', _count: { id: 1 } },
          { status: 'PROCESSING', _count: { id: 1 } },
          { status: 'FAILED', _count: { id: 2 } },
        ]),
      },
    };
    const controller = new OperationsMetricsController(prisma as never);
    const response = await controller.outbox({ headers: { 'x-trace-id': 'trace-owner-metrics' } } as never,
      new Date('2026-11-11T00:02:00Z'));

    expect(response.data).toEqual([
      { name: 'outbox_open_total', value: 4 },
      { name: 'outbox_pending_total', value: 1 },
      { name: 'outbox_processing_total', value: 1 },
      { name: 'outbox_failed_total', value: 2 },
      { name: 'outbox_oldest_age_seconds', value: 120 },
    ]);
    expect(prisma.outboxEvent.groupBy).toHaveBeenCalledWith({
      by: ['status'], where: { status: { in: ['PENDING', 'PROCESSING', 'FAILED'] } }, _count: { id: true },
    });
    expect(JSON.stringify(response)).not.toMatch(/eventId|payload|secret/i);
  });
});
