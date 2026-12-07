import { describe, expect, it, vi } from 'vitest';
import { createOwnerOutboxMetricRecorder, createOwnerOutboxPublishFailureCounter, createServiceReadinessRecorder } from '../../src/observability/owner-outbox-metrics';

describe('owner outbox metric recorder', () => {
  it('records the measured status counts, oldest age, and snapshot freshness', () => {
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
    expect(records.get('nexedu.telemetry.snapshot.last_success')!).toHaveBeenCalledWith(expect.any(Number), { capability: 'outbox' });
    for (const record of records.values()) expect(record).toHaveBeenCalledOnce();
  });

  it('records service readiness gauge and snapshot freshness without duplicating checks', () => {
    const records = new Map<string, ReturnType<typeof vi.fn>>();
    const meter = { createGauge: vi.fn((name: string) => {
      const record = vi.fn();
      records.set(name, record);
      return { record };
    }) };
    const recordReady = createServiceReadinessRecorder(meter as never);

    recordReady(true, 'readiness');
    recordReady(false, 'media');

    expect(records.get('nexedu.service.ready')!).toHaveBeenNthCalledWith(1, 1, { capability: 'readiness' });
    expect(records.get('nexedu.service.ready')!).toHaveBeenNthCalledWith(2, 0, { capability: 'media' });
    expect(records.get('nexedu.telemetry.snapshot.last_success')!).toHaveBeenNthCalledWith(1, expect.any(Number), { capability: 'readiness' });
    expect(records.get('nexedu.telemetry.snapshot.last_success')!).toHaveBeenNthCalledWith(2, expect.any(Number), { capability: 'media' });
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
