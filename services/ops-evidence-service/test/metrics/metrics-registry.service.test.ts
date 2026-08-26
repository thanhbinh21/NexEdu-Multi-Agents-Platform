import { describe, expect, it } from 'vitest';
import { MetricsRegistry } from '../../src/metrics/metrics-registry.service.js';

describe('MetricsRegistry', () => {
  it('aggregates only fixed low-cardinality metric names', () => {
    const registry = new MetricsRegistry();
    registry.increment('evidence_ingested_total');
    registry.increment('evidence_ingested_total');
    registry.increment('evidence_duplicate_total');

    expect(registry.snapshot()).toEqual([
      { name: 'evidence_duplicate_total', value: 1 },
      { name: 'evidence_ingested_total', value: 2 },
    ]);
  });

  it('exposes a fixed-name gauge alongside counters', () => {
    const registry = new MetricsRegistry();

    registry.setGauge('anomaly_sweep_last_success_unixtime', 1_786_492_800);

    expect(registry.snapshot()).toEqual([
      { name: 'anomaly_sweep_last_success_unixtime', value: 1_786_492_800 },
    ]);
  });
});
