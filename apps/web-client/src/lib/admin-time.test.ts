import { describe, expect, it } from 'vitest';
import {
  createAdminTimeQuickFilter,
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
} from './admin-time';

describe('admin time filters', () => {
  it('defaults to the current month in the configured Vietnam timezone', () => {
    expect(getDefaultAdminTimeFilter(new Date('2026-11-30T18:00:00.000Z'))).toEqual({
      preset: 'month',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
  });

  it('resolves a local day to inclusive UTC start and exclusive next-day end', () => {
    const range = resolveAdminTimeRange({
      preset: 'day',
      startDate: '2024-02-29',
      endDate: '2024-02-29',
    });

    expect(range.from).toBe('2024-02-28T17:00:00.000Z');
    expect(range.to).toBe('2024-02-29T17:00:00.000Z');
    expect(range.interval).toBe('hour');
    expect(range.buckets).toHaveLength(24);
    expect(range.buckets[0]).toMatchObject({ key: '2024-02-29T00', start: range.from });
    expect(range.buckets.at(-1)?.end).toBe(range.to);
  });

  it('builds leap-February daily buckets and calendar-year monthly buckets', () => {
    const february = resolveAdminTimeRange({
      preset: 'month',
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });
    const year = resolveAdminTimeRange({
      preset: 'year',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
    });

    expect(february.buckets).toHaveLength(29);
    expect(february.buckets[0].key).toBe('2024-02-01');
    expect(february.buckets.at(-1)?.key).toBe('2024-02-29');
    expect(year.buckets).toHaveLength(12);
    expect(year.buckets[0].key).toBe('2025-01');
    expect(year.buckets.at(-1)?.key).toBe('2025-12');
  });

  it('round-trips a custom range while preserving unrelated URL parameters', () => {
    const value = { preset: 'custom' as const, startDate: '2026-11-01', endDate: '2026-11-17' };
    const serialized = serializeAdminTimeFilter(value, 'search=alex&page=3');

    expect(serialized.get('search')).toBe('alex');
    expect(serialized.get('page')).toBe('3');
    expect(parseAdminTimeFilter(serialized)).toEqual(value);
  });

  it('falls back to the current month for an invalid custom URL range', () => {
    const parsed = parseAdminTimeFilter(
      new URLSearchParams('period=custom&start=2026-02-31&end=2026-03-01'),
      new Date('2026-11-17T12:00:00.000Z'),
    );

    expect(parsed).toEqual({ preset: 'month', startDate: '2026-11-01', endDate: '2026-11-30' });
  });

  it('uses daily buckets through 90 days and monthly buckets after that', () => {
    const ninetyDays = resolveAdminTimeRange({
      preset: 'custom',
      startDate: '2025-01-01',
      endDate: '2025-03-31',
    });
    const ninetyOneDays = resolveAdminTimeRange({
      preset: 'custom',
      startDate: '2025-01-01',
      endDate: '2025-04-01',
    });

    expect(ninetyDays.interval).toBe('day');
    expect(ninetyDays.buckets).toHaveLength(90);
    expect(ninetyOneDays.interval).toBe('month');
    expect(ninetyOneDays.buckets.map((bucket) => bucket.key)).toEqual(['2025-01', '2025-02', '2025-03', '2025-04']);
  });

  it('makes the seven-day quick selection inclusive in Vietnam local dates', () => {
    expect(createAdminTimeQuickFilter('last7Days', new Date('2026-11-17T12:00:00.000Z'))).toEqual({
      preset: 'custom',
      startDate: '2026-11-11',
      endDate: '2026-11-17',
    });
  });
});
