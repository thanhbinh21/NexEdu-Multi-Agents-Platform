import { afterEach, describe, expect, it, vi } from 'vitest';
import { isOwnerMetricsCollectorEnabled, OwnerMetricsCollector } from '../../src/metrics/owner-metrics-collector.js';

afterEach(() => vi.unstubAllGlobals());

describe('isOwnerMetricsCollectorEnabled', () => {
  it('is safe-off until flag, both owner URLs, and internal secret exist', () => {
    expect(isOwnerMetricsCollectorEnabled({ ENABLE_OWNER_METRICS_COLLECTOR: 'true' })).toBe(false);
    expect(isOwnerMetricsCollectorEnabled({ ENABLE_OWNER_METRICS_COLLECTOR: 'true', PAYMENT_SERVICE_URL: 'http://payment', LEARNING_SERVICE_URL: 'http://learning', INTERNAL_SERVICE_SECRET: 'test' })).toBe(true);
  });
});

describe('OwnerMetricsCollector', () => {
  it('collects only allowlisted owner outbox gauges through the internal boundary', async () => {
    process.env.PAYMENT_SERVICE_URL = 'http://payment.test';
    process.env.LEARNING_SERVICE_URL = 'http://learning.test';
    process.env.INTERNAL_SERVICE_SECRET = 'internal-test-secret';
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ success: true, data: [
      { name: 'outbox_open_total', value: 2 }, { name: 'outbox_oldest_age_seconds', value: 90 }, { name: 'ignored', value: 1 },
    ] }), { status: 200 })));
    vi.stubGlobal('fetch', fetch);
    const increment = vi.fn();
    const setGauge = vi.fn();

    await new OwnerMetricsCollector({ increment, setGauge } as never).runOnce();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledWith('http://payment.test/internal/ops-metrics/outbox', expect.objectContaining({ headers: { 'x-internal-secret': 'internal-test-secret' } }));
    expect(setGauge).toHaveBeenCalledWith('payment_outbox_open_total', 2);
    expect(setGauge).toHaveBeenCalledWith('learning_outbox_oldest_age_seconds', 90);
    expect(increment).toHaveBeenCalledWith('owner_metrics_collection_completed_total');
  });
});
