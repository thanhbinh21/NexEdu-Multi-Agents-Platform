import { describe, expect, it, vi } from 'vitest';
import { createOwnerOutboxMetricRecorder, createOwnerOutboxPublishFailureCounter } from '../../src/observability/owner-outbox-metrics';

describe('owner outbox metric recorder', () => {
  it('records the measured status counts and oldest age without attributes', () => {
    const records = new Map<string, ReturnType<typeof vi.fn>>();
    const meter = { createGauge: vi.fn((name: string) => {
      const record = vi.fn();
      records.set(name, record);
      return { record };
    }) };
    const recorder = createOwnerOutboxMetricRecorder(meter as never);

    recorder({ pending: 2, processing: 3, failed: 5, oldestAgeSeconds: 17 });

    expect(records.get('nexedu.owner.outbox.open')!).toHaveBeenCalledWith(10);
    expect(records.get('nexedu.owner.outbox.pending')!).toHaveBeenCalledWith(2);
    expect(records.get('nexedu.owner.outbox.processing')!).toHaveBeenCalledWith(3);
    expect(records.get('nexedu.owner.outbox.failed')!).toHaveBeenCalledWith(5);
    expect(records.get('nexedu.owner.outbox.oldest_age')!).toHaveBeenCalledWith(17);
    for (const record of records.values()) expect(record).toHaveBeenCalledOnce();
  });

  it('increments one counter for each failed owner publish without attributes', () => {
    const add = vi.fn();
    const meter = { createCounter: vi.fn(() => ({ add })) };
    const recordFailure = createOwnerOutboxPublishFailureCounter(meter as never);

    recordFailure();
    recordFailure();

    expect(meter.createCounter).toHaveBeenCalledWith('nexedu.owner.outbox.publish_failed', { unit: '{event}' });
    expect(add).toHaveBeenCalledTimes(2);
    expect(add).toHaveBeenCalledWith(1);
  });
});
