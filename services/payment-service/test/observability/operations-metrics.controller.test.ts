import { describe, expect, it, vi } from 'vitest';
import { OperationsMetricsController } from '../../src/observability/operations-metrics.controller.js';

describe('OperationsMetricsController', () => {
  it('returns only bounded owner-local payment outbox metrics with traceability', async () => {
    const controller = new OperationsMetricsController({
      outboxEvent: {
        count: vi.fn().mockResolvedValue(2),
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date('2026-08-20T10:00:00.000Z') }),
        groupBy: vi.fn().mockResolvedValue([
          { status: 'PENDING', _count: { id: 2 } },
          { status: 'PROCESSING', _count: { id: 0 } },
          { status: 'FAILED', _count: { id: 0 } },
        ]),
      },
    } as never);

    await expect(controller.outbox({ headers: { 'x-trace-id': 'trace-payment-outbox-1' } } as never, new Date('2026-08-20T10:02:00.000Z')))
      .resolves.toEqual({
        success: true,
        code: 200,
        message: 'Owner outbox metrics',
        data: [
          { name: 'outbox_open_total', value: 2 },
          { name: 'outbox_pending_total', value: 2 },
          { name: 'outbox_processing_total', value: 0 },
          { name: 'outbox_failed_total', value: 0 },
          { name: 'outbox_oldest_age_seconds', value: 120 },
        ],
        trace_id: 'trace-payment-outbox-1',
      });
  });
});
