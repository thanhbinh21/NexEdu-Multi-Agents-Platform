import { describe, expect, it, vi } from 'vitest';
import { OperationsMetricsController } from '../../src/infrastructure/observability/operations-metrics.controller.js';

describe('OperationsMetricsController', () => {
  it('returns only bounded owner-local outbox backlog metrics with traceability', async () => {
    const controller = new OperationsMetricsController({
      outboxEvent: {
        count: vi.fn().mockResolvedValue(3),
        findFirst: vi.fn().mockResolvedValue({ createdAt: new Date('2026-08-20T10:00:00.000Z') }),
        groupBy: vi.fn().mockResolvedValue([
          { status: 'PENDING', _count: { id: 3 } },
          { status: 'PROCESSING', _count: { id: 0 } },
          { status: 'FAILED', _count: { id: 0 } },
        ]),
      },
    } as never);

    await expect(controller.outbox({ headers: { 'x-trace-id': 'trace-outbox-1' } } as never, new Date('2026-08-20T10:01:30.000Z')))
      .resolves.toEqual({
        success: true,
        code: 200,
        message: 'Owner outbox metrics',
        data: [
          { name: 'outbox_open_total', value: 3 },
          { name: 'outbox_pending_total', value: 3 },
          { name: 'outbox_processing_total', value: 0 },
          { name: 'outbox_failed_total', value: 0 },
          { name: 'outbox_oldest_age_seconds', value: 90 },
        ],
        trace_id: 'trace-outbox-1',
      });
  });
});
