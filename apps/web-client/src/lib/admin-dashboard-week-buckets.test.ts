import { describe, expect, it } from 'vitest';
import { adminDashboardWeekBuckets } from './admin-dashboard-week-buckets';

describe('admin dashboard weekly buckets', () => {
  it('uses local Monday keys and includes a complete Monday-to-Sunday week', () => {
    expect(adminDashboardWeekBuckets('2026-11-15T17:00:00.000Z', '2026-11-22T17:00:00.000Z')).toEqual([{
      key: '2026-11-16', label: '16/11–22/11',
      start: '2026-11-15T17:00:00.000Z', end: '2026-11-22T17:00:00.000Z',
    }]);
  });

  it('clips a Tuesday-to-Sunday selection without expanding its first partial week', () => {
    expect(adminDashboardWeekBuckets('2026-11-16T17:00:00.000Z', '2026-11-22T17:00:00.000Z')).toEqual([{
      key: '2026-11-16', label: '17/11–22/11*',
      start: '2026-11-16T17:00:00.000Z', end: '2026-11-22T17:00:00.000Z',
    }]);
  });

  it('splits Sunday and Monday at Vietnam midnight rather than UTC midnight', () => {
    expect(adminDashboardWeekBuckets('2026-11-22T16:30:00.000Z', '2026-11-22T17:30:00.000Z')).toEqual([
      { key: '2026-11-16', label: '22/11–22/11*', start: '2026-11-22T16:30:00.000Z', end: '2026-11-22T17:00:00.000Z' },
      { key: '2026-11-23', label: '23/11–23/11*', start: '2026-11-22T17:00:00.000Z', end: '2026-11-22T17:30:00.000Z' },
    ]);
  });

  it('preserves clipped first and last weeks across month and calendar-year boundaries', () => {
    expect(adminDashboardWeekBuckets('2026-12-30T17:00:00.000Z', '2027-01-05T17:00:00.000Z')).toEqual([
      { key: '2026-12-28', label: '31/12–03/01*', start: '2026-12-30T17:00:00.000Z', end: '2027-01-03T17:00:00.000Z' },
      { key: '2027-01-04', label: '04/01–05/01*', start: '2027-01-03T17:00:00.000Z', end: '2027-01-05T17:00:00.000Z' },
    ]);
  });

  it('includes every week in a 92-day quarter with contiguous bounds and no extra days', () => {
    const buckets = adminDashboardWeekBuckets('2026-09-30T17:00:00.000Z', '2026-12-31T17:00:00.000Z');
    expect(buckets).toHaveLength(14);
    expect(buckets[0]).toMatchObject({ key: '2026-09-28', start: '2026-09-30T17:00:00.000Z', label: '01/10–04/10*' });
    expect(buckets.at(-1)).toMatchObject({ key: '2026-12-28', end: '2026-12-31T17:00:00.000Z', label: '28/12–31/12*' });
    expect(buckets.slice(1).every((bucket, index) => bucket.start === buckets[index].end)).toBe(true);
  });

  it('returns no buckets for an empty window and rejects invalid or reversed dates', () => {
    expect(adminDashboardWeekBuckets('2026-11-22T17:00:00Z', '2026-11-22T17:00:00Z')).toEqual([]);
    expect(() => adminDashboardWeekBuckets('invalid', '2026-11-22T17:00:00Z')).toThrow(RangeError);
    expect(() => adminDashboardWeekBuckets('2026-11-23T17:00:00Z', '2026-11-22T17:00:00Z')).toThrow(RangeError);
  });
});
