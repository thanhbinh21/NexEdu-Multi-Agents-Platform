import { describe, expect, it } from 'vitest';
import { admitCandidate, dueSourceAt, isSourceDue, selectPublicFeed } from '../../src/modules/technology/feed-policy.js';

describe('technology feed policy', () => {
  const now = new Date('2026-10-07T12:00:00.000Z');

  it('admits recent items and rejects invalid, future, and over-age event dates', () => {
    expect(admitCandidate({ itemType: 'ARTICLE', publishedAt: new Date('2026-10-01T00:00:00.000Z') }, now)).toEqual({ admitted: true });
    expect(admitCandidate({ itemType: 'ARTICLE', publishedAt: new Date('2026-09-01T00:00:00.000Z') }, now)).toMatchObject({ admitted: false, reason: 'TOO_OLD' });
    expect(admitCandidate({ itemType: 'ARTICLE', publishedAt: new Date('2026-10-08T00:00:00.000Z') }, now)).toMatchObject({ admitted: false, reason: 'FUTURE_DATE' });
    expect(admitCandidate({ itemType: 'PAPER', publishedAt: new Date(Number.NaN) }, now)).toMatchObject({ admitted: false, reason: 'INVALID_DATE' });
  });

  it('treats repositories as resources and uses last-seen time for public recency', () => {
    expect(admitCandidate({ itemType: 'REPOSITORY', publishedAt: new Date('2020-01-01T00:00:00.000Z') }, now)).toEqual({ admitted: true });
    const rows = [
      { id: 'recent', itemType: 'REPOSITORY', vendor: 'Acme', technologyKeys: ['GitHub'], publishedAt: new Date('2020-01-01T00:00:00.000Z'), lastSeenAt: new Date('2026-10-01T00:00:00.000Z') },
      { id: 'stale', itemType: 'REPOSITORY', vendor: 'Other', technologyKeys: ['GitHub'], publishedAt: new Date('2020-01-01T00:00:00.000Z'), lastSeenAt: new Date('2026-09-22T00:00:00.000Z') },
    ];
    expect(selectPublicFeed(rows, { now, tab: 'latest' }).map((row) => row.id)).toEqual(['recent']);
  });

  it('limits the public feed to recent, vendor/topic-balanced top ten items', () => {
    const rows = Array.from({ length: 15 }, (_, index) => ({
      id: `item-${index}`,
      vendor: index < 3 ? 'Acme' : `Vendor ${index}`,
      technologyKeys: index < 3 ? ['AI'] : index < 6 ? ['Backend'] : index < 9 ? ['Database'] : ['Frontend'],
      publishedAt: new Date(now.getTime() - index * 60_000),
      rankScore: 100 - index,
    }));
    rows.push({ id: 'old', vendor: 'Other', technologyKeys: ['AI'], publishedAt: new Date('2026-09-29T11:59:59.999Z'), rankScore: 200 });

    const result = selectPublicFeed(rows, { now, tab: 'latest' });

    expect(result).toHaveLength(10);
    expect(result.filter((row) => row.vendor === 'Acme')).toHaveLength(3);
    expect(result.filter((row) => row.technologyKeys.includes('AI'))).toHaveLength(3);
    expect(result.some((row) => row.id === 'old')).toBe(false);
  });

  it('filters topic aliases without case-sensitive database matching', () => {
    const rows = [
      { id: 'ai', vendor: 'A', technologyKeys: ['Artificial Intelligence'], publishedAt: new Date('2026-10-06T00:00:00.000Z'), rankScore: 2 },
      { id: 'web', vendor: 'B', technologyKeys: ['Frontend'], publishedAt: new Date('2026-10-06T00:00:00.000Z'), rankScore: 1 },
    ];
    expect(selectPublicFeed(rows, { now, tab: 'latest', topic: 'ai' }).map((row) => row.id)).toEqual(['ai']);
  });

  it('schedules by configured cadence and increases failure backoff to a 24-hour ceiling', () => {
    const lastFetchedAt = new Date('2026-10-07T00:00:00.000Z');
    expect(dueSourceAt({ now, lastFetchedAt, refreshIntervalMinutes: 120, consecutiveFailures: 0 })).toEqual(new Date('2026-10-07T02:00:00.000Z'));
    expect(dueSourceAt({ now, lastFetchedAt, refreshIntervalMinutes: 120, consecutiveFailures: 2 })).toEqual(new Date('2026-10-07T08:00:00.000Z'));
    expect(isSourceDue({ now, lastFetchedAt, refreshIntervalMinutes: 120, consecutiveFailures: 0 })).toBe(true);
  });
});
