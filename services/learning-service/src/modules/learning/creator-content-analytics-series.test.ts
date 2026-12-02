import { describe, expect, it, vi } from 'vitest';
import { getCreatorContentDailySeries } from './creator-content-analytics-series.js';

describe('Creator Content daily analytics series (unit)', () => {
  it('uses ICT calendar-day bounds, zero-fills dates, and counts only owned valid starts', async () => {
    const enrollmentFindMany = vi.fn().mockResolvedValue([
      { courseId: 'content-a', enrolledAt: new Date('2026-11-25T17:00:00.000Z') },
      { courseId: 'content-b', enrolledAt: new Date('2026-11-26T16:30:00.000Z') },
      { courseId: 'not-owned', enrolledAt: new Date('2026-11-26T16:40:00.000Z') },
      { courseId: 'content-a', enrolledAt: new Date('2026-11-25T16:59:59.999Z') },
      { courseId: 'content-a', enrolledAt: new Date('2026-12-02T16:00:00.000Z') },
      { courseId: 'content-a', enrolledAt: new Date('2026-12-02T16:00:00.001Z') },
    ]);
    const eventFindMany = vi.fn().mockResolvedValue([
      { userId: 'learner-1', entityId: 'content-a', metadata: { courseVersionId: 'version-1' }, occurredAt: new Date('2026-11-26T16:59:59.999Z') },
      { userId: 'learner-1', entityId: 'content-a', metadata: { courseVersionId: 'version-1' }, occurredAt: new Date('2026-11-26T16:15:00.000Z') },
      { userId: 'learner-1', entityId: 'content-b', metadata: { courseVersionId: 'version-2' }, occurredAt: new Date('2026-11-26T16:20:00.000Z') },
      { userId: 'learner-1', entityId: 'content-a', metadata: { courseVersionId: null }, occurredAt: new Date('2026-11-27T17:00:00.000Z') },
      { userId: 'learner-2', entityId: 'not-owned', metadata: { courseVersionId: 'version-3' }, occurredAt: new Date('2026-11-27T18:00:00.000Z') },
      { userId: 'learner-2', entityId: 'content-a', metadata: { courseVersionId: 'version-1' }, occurredAt: new Date('2026-12-02T16:00:00.000Z') },
      { userId: 'learner-3', entityId: 'content-a', metadata: { courseVersionId: 'version-1' }, occurredAt: new Date('2026-12-02T16:00:00.001Z') },
    ]);
    const prisma = {
      enrollment: { findMany: enrollmentFindMany },
      learningJourneyEvent: { findMany: eventFindMany },
    };
    const now = new Date('2026-12-02T16:00:00.000Z');

    const result = await getCreatorContentDailySeries(prisma, ['content-a', 'content-b'], 7, now);

    expect(result).toEqual({
      timeZone: 'Asia/Bangkok',
      dailySeries: [
        { date: '2026-11-26', enrollments: 2, contentStarts: 2 },
        { date: '2026-11-27', enrollments: 0, contentStarts: 0 },
        { date: '2026-11-28', enrollments: 0, contentStarts: 0 },
        { date: '2026-11-29', enrollments: 0, contentStarts: 0 },
        { date: '2026-11-30', enrollments: 0, contentStarts: 0 },
        { date: '2026-12-01', enrollments: 0, contentStarts: 0 },
        { date: '2026-12-02', enrollments: 1, contentStarts: 1 },
      ],
    });
    expect(enrollmentFindMany).toHaveBeenCalledWith({
      where: {
        courseId: { in: ['content-a', 'content-b'] },
        enrolledAt: { gte: new Date('2026-11-25T17:00:00.000Z'), lte: now },
      },
      select: { courseId: true, enrolledAt: true },
    });
    expect(eventFindMany).toHaveBeenCalledWith({
      where: {
        entityType: 'CREATOR_CONTENT',
        entityId: { in: ['content-a', 'content-b'] },
        eventType: 'CREATOR_CONTENT_STARTED',
        occurredAt: { gte: new Date('2026-11-25T17:00:00.000Z'), lte: now },
      },
      select: { userId: true, entityId: true, metadata: true, occurredAt: true },
    });
  });

  it('returns zero-filled ICT buckets without querying when the Creator owns no Content', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const result = await getCreatorContentDailySeries({
      enrollment: { findMany },
      learningJourneyEvent: { findMany },
    }, [], 7, new Date('2026-12-02T16:59:59.999Z'));

    expect(result.dailySeries).toHaveLength(7);
    expect(result.dailySeries[0]).toEqual({ date: '2026-11-26', enrollments: 0, contentStarts: 0 });
    expect(result.dailySeries[6]).toEqual({ date: '2026-12-02', enrollments: 0, contentStarts: 0 });
    expect(findMany).not.toHaveBeenCalled();
  });

  it.each([
    { days: 30 as const, firstDate: '2026-12-03', from: '2026-12-02T17:00:00.000Z' },
    { days: 90 as const, firstDate: '2026-10-04', from: '2026-10-03T17:00:00.000Z' },
  ])('builds $days ICT buckets across month and year boundaries', async ({ days, firstDate, from }) => {
    const enrollmentFindMany = vi.fn().mockResolvedValue([]);
    const eventFindMany = vi.fn().mockResolvedValue([]);
    const now = new Date('2027-01-01T16:59:59.999Z');

    const result = await getCreatorContentDailySeries({
      enrollment: { findMany: enrollmentFindMany },
      learningJourneyEvent: { findMany: eventFindMany },
    }, ['content-a'], days, now);

    expect(result.dailySeries).toHaveLength(days);
    expect(result.dailySeries[0]).toEqual({ date: firstDate, enrollments: 0, contentStarts: 0 });
    expect(result.dailySeries.at(-1)).toEqual({ date: '2027-01-01', enrollments: 0, contentStarts: 0 });
    expect(enrollmentFindMany.mock.calls[0]?.[0].where.enrolledAt).toEqual({ gte: new Date(from), lte: now });
    expect(eventFindMany.mock.calls[0]?.[0].where.occurredAt).toEqual({ gte: new Date(from), lte: now });
  });
});
