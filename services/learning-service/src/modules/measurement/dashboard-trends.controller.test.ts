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
    { ...range, interval: 'month' },
  ])('rejects missing, invalid, reversed or unbounded ranges before reading data: %j', async (query) => {
    const result = await requestTrends(query);
    expect(result.status).toBe(400);
    expect(result.queryRaw).not.toHaveBeenCalled();
  });
});
