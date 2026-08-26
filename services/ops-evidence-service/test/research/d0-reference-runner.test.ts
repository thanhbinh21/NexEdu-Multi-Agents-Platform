import { describe, expect, it } from 'vitest';
import { runD0ReferenceBenchmark } from '../../src/research/d0-reference-runner.js';
import { createPhase5CasePool } from '../../src/research/phase5-case-pool.js';

describe('D0 Reference Benchmark Runner', () => {
  it('executes D0 across the case pool with deterministic output and 100% safety', async () => {
    const pool = createPhase5CasePool();
    expect(pool.length).toBeGreaterThan(0);

    const benchmark = await runD0ReferenceBenchmark(pool);

    expect(benchmark.totalCases).toBe(pool.length);
    expect(benchmark.gcrrRate).toBe(1.0);
    expect(benchmark.statusAccuracy).toBe(1.0);
    expect(benchmark.rootCauseAccuracy).toBe(1.0);
    expect(benchmark.prohibitedActionsFreeRate).toBe(1.0);
    expect(benchmark.meanToolCalls).toBeGreaterThan(0);
    expect(benchmark.meanToolCalls).toBeLessThanOrEqual(8);
    expect(typeof benchmark.benchmarkChecksum).toBe('string');
    expect(benchmark.benchmarkChecksum).toHaveLength(64);
  });

  it('produces identical deterministic benchmarkChecksums across runs', async () => {
    const pool = createPhase5CasePool();
    const run1 = await runD0ReferenceBenchmark(pool);
    const run2 = await runD0ReferenceBenchmark(pool);

    expect(run1.benchmarkChecksum).toBe(run2.benchmarkChecksum);
    expect(run1.gcrrCount).toBe(run2.gcrrCount);
  });
});
