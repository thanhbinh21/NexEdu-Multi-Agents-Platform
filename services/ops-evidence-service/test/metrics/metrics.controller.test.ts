import { describe, expect, it, vi } from 'vitest';
import { MetricsController } from '../../src/metrics/metrics.controller.js';

describe('MetricsController', () => {
  it('returns a traceable internal-only metrics snapshot', async () => {
    const snapshot = vi.fn().mockReturnValue([{ name: 'evidence_ingested_total', value: 2 }]);
    const controller = new MetricsController({ snapshot } as never, {
      anomaly: { count: vi.fn().mockResolvedValue(3), findFirst: vi.fn().mockResolvedValue({ firstSeenAt: new Date('2026-08-20T10:00:00.000Z') }) },
      kafkaQuarantine: { count: vi.fn().mockResolvedValue(2) },
    } as never);

    await expect(controller.snapshot({ headers: { 'x-trace-id': 'trace-metrics-1' } } as never, new Date('2026-08-20T10:01:30.000Z'))).resolves.toEqual({
      success: true, code: 200, message: 'Metrics snapshot',
      data: [{ name: 'anomaly_oldest_age_seconds', value: 90 }, { name: 'anomaly_open_total', value: 3 }, { name: 'evidence_ingested_total', value: 2 }, { name: 'evidence_quarantine_active_total', value: 2 }], trace_id: 'trace-metrics-1',
    });
  });
});
