import { describe, expect, it, vi } from 'vitest';
import { INTERNAL_SCOPES_METADATA_KEY } from '@lms/nestjs-common';
import { OperationsMetricsController } from '../../src/observability/operations-metrics.controller.js';

describe('Payment operations metrics controller', () => {
  it('requires the dedicated internal metrics scope', () => {
    expect(Reflect.getMetadata(INTERNAL_SCOPES_METADATA_KEY, OperationsMetricsController.prototype.outbox))
      .toEqual(['payment:ops-metrics:read']);
  });

  it('returns owner outbox counts and separates actionable vs failed oldest ages without exposing row data', async () => {
    const prisma = {
      outboxEvent: {
        count: vi.fn().mockResolvedValue(4),
        findFirst: vi.fn()
          .mockResolvedValueOnce({ createdAt: new Date('2026-11-11T00:00:00Z') }) // overall oldest (FAILED)
          .mockResolvedValueOnce({ createdAt: new Date('2026-11-11T00:01:30Z') }) // actionable oldest (PENDING/PROCESSING)
          .mockResolvedValueOnce({ createdAt: new Date('2026-11-11T00:00:00Z') }), // failed oldest
        groupBy: vi.fn().mockResolvedValue([
          { status: 'PENDING', _count: { id: 1 } },
          { status: 'PROCESSING', _count: { id: 1 } },
          { status: 'FAILED', _count: { id: 2 } },
        ]),
      },
    };
    const controller = new OperationsMetricsController(prisma as never);
    const now = new Date('2026-11-11T00:02:00Z');
    const response = await controller.outbox({ headers: { 'x-trace-id': 'trace-owner-metrics' } } as never, now);

    expect(response.data).toEqual([
      { name: 'outbox_open_total', value: 4 },
      { name: 'outbox_pending_total', value: 1 },
      { name: 'outbox_processing_total', value: 1 },
      { name: 'outbox_failed_total', value: 2 },
      { name: 'outbox_oldest_age_seconds', value: 120 },
      { name: 'outbox_actionable_oldest_age_seconds', value: 30 },
      { name: 'outbox_failed_oldest_age_seconds', value: 120 },
      { name: 'outbox_sampled_at_epoch_seconds', value: Math.floor(now.getTime() / 1_000) },
    ]);
    expect(prisma.outboxEvent.groupBy).toHaveBeenCalledWith({
      by: ['status'], where: { status: { in: ['PENDING', 'PROCESSING', 'FAILED'] } }, _count: { id: true },
    });
    expect(JSON.stringify(response)).not.toMatch(/eventId|payload|secret/i);
  });
});
