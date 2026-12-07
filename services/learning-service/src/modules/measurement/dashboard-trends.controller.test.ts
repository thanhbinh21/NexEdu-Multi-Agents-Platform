import { describe, expect, it, vi } from 'vitest';
import { DashboardTrendsController } from './dashboard-trends.controller.js';

async function requestTrends(query: Record<string, unknown>, rows: unknown[] = [], fail = false) {
  const queryRaw = fail ? vi.fn().mockRejectedValue(new Error('private database detail')) : vi.fn().mockResolvedValue(rows);
  const controller = new DashboardTrendsController({ $queryRaw: queryRaw } as never);
  const response = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  await controller.getTrends({ query, headers: { 'x-trace-id': 'trends-test' } } as never, response as never);
  return { status: response.status.mock.calls[0][0], body: response.json.mock.calls[0][0], queryRaw };
}

const range = { from: '2026-10-24T17:00:00.000Z', to: '2026-11-23T17:00:00.000Z' };

describe('Admin learning and enrollment dashboard trends', () => {
  it('returns distinct daily active accounts and new enrollments without using account status', async () => {
    const result = await requestTrends(range, [{ bucketKey: '2026-11-01', activeAccounts: 3n, enrollments: 7n }]);
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({
      ...range, timeZone: 'Asia/Ho_Chi_Minh',
      series: [{ bucketKey: '2026-11-01', activeAccounts: 3, enrollments: 7 }],
    });
  });

  it.each([
    { interval: 'hour', bucketKey: '2026-11-01T08' },
    { interval: 'week', bucketKey: '2026-10-26' },
    { interval: 'month', bucketKey: '2026-11' },
  ])('supports $interval interval bucketing and ranges up to 366 days', async ({ interval, bucketKey }) => {
    const yearRange = { from: '2025-12-31T17:00:00.000Z', to: '2027-01-01T17:00:00.000Z', interval };
    const result = await requestTrends(yearRange, [{ bucketKey, activeAccounts: 2n, enrollments: 5n }]);
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({
      from: yearRange.from,
      to: yearRange.to,
      interval,
      timeZone: 'Asia/Ho_Chi_Minh',
      series: [{ bucketKey, activeAccounts: 2, enrollments: 5 }],
    });
  });

  it('keeps a successful empty range distinct from a failed data source', async () => {
    const empty = await requestTrends(range);
    expect(empty.body).toMatchObject({ success: true, data: { series: [] } });
    const failed = await requestTrends(range, [], true);
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ success: false, data: null });
    expect(JSON.stringify(failed.body)).not.toContain('private database detail');
  });

  it.each([
    {},
    { ...range, from: 'not-a-date' },
    { ...range, from: range.to },
    { ...range, to: '2027-11-23T17:00:00.000Z' },
    { ...range, interval: 'year' },
  ])('rejects missing, invalid, reversed or over-366d ranges before reading data: %j', async (query) => {
    const result = await requestTrends(query);
    expect(result.status).toBe(400);
    expect(result.queryRaw).not.toHaveBeenCalled();
  });
});
