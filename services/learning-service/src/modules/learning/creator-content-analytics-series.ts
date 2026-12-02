const ICT_OFFSET_MS = 7 * 60 * 60 * 1_000;

type DailyAnalyticsPrisma = {
  enrollment: {
    findMany(args: {
      where: { courseId: { in: string[] }; enrolledAt: { gte: Date; lte: Date } };
      select: { courseId: true; enrolledAt: true };
    }): Promise<Array<{ courseId: string; enrolledAt: Date }>>;
  };
  learningJourneyEvent: {
    findMany(args: {
      where: {
        entityType: 'CREATOR_CONTENT';
        entityId: { in: string[] };
        eventType: 'CREATOR_CONTENT_STARTED';
        occurredAt: { gte: Date; lte: Date };
      };
      select: { userId: true; entityId: true; metadata: true; occurredAt: true };
    }): Promise<Array<{ userId: string; entityId: string | null; metadata: unknown; occurredAt: Date }>>;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ictDateKey(date: Date): string {
  const localDate = new Date(date.getTime() + ICT_OFFSET_MS);
  const year = localDate.getUTCFullYear();
  const month = String(localDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(localDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getIctWindow(days: 7 | 30 | 90, now: Date): { from: Date; dateKeys: string[] } {
  const localNow = new Date(now.getTime() + ICT_OFFSET_MS);
  const todayStartUtc = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
  const firstDayStartUtc = todayStartUtc - (days - 1) * 24 * 60 * 60 * 1_000;
  const from = new Date(firstDayStartUtc - ICT_OFFSET_MS);
  const dateKeys = Array.from({ length: days }, (_, index) => {
    const date = new Date(firstDayStartUtc + index * 24 * 60 * 60 * 1_000);
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  return { from, dateKeys };
}

export async function getCreatorContentDailySeries(
  prisma: DailyAnalyticsPrisma,
  contentIds: string[],
  days: 7 | 30 | 90,
  now: Date,
): Promise<{
  timeZone: 'Asia/Bangkok';
  dailySeries: Array<{ date: string; enrollments: number; contentStarts: number }>;
}> {
  const { from, dateKeys } = getIctWindow(days, now);
  const buckets = new Map(dateKeys.map((date) => [date, { date, enrollments: 0, contentStarts: 0 }]));
  if (contentIds.length === 0) return { timeZone: 'Asia/Bangkok', dailySeries: [...buckets.values()] };

  const [enrollments, events] = await Promise.all([
    prisma.enrollment.findMany({
      where: { courseId: { in: contentIds }, enrolledAt: { gte: from, lte: now } },
      select: { courseId: true, enrolledAt: true },
    }),
    prisma.learningJourneyEvent.findMany({
      where: {
        entityType: 'CREATOR_CONTENT',
        entityId: { in: contentIds },
        eventType: 'CREATOR_CONTENT_STARTED',
        occurredAt: { gte: from, lte: now },
      },
      select: { userId: true, entityId: true, metadata: true, occurredAt: true },
    }),
  ]);

  const ownedContentIds = new Set(contentIds);
  for (const enrollment of enrollments) {
    const bucket = buckets.get(ictDateKey(enrollment.enrolledAt));
    if (ownedContentIds.has(enrollment.courseId)
      && enrollment.enrolledAt >= from
      && enrollment.enrolledAt <= now
      && bucket) {
      bucket.enrollments += 1;
    }
  }

  const startsByDay = new Map<string, Set<string>>();
  for (const event of events) {
    if (!event.entityId || !ownedContentIds.has(event.entityId) || !isRecord(event.metadata)
      || typeof event.metadata.courseVersionId !== 'string'
      || event.occurredAt < from
      || event.occurredAt > now) continue;
    const date = ictDateKey(event.occurredAt);
    if (!buckets.has(date)) continue;
    const starts = startsByDay.get(date) ?? new Set<string>();
    starts.add(JSON.stringify([event.userId, event.entityId]));
    startsByDay.set(date, starts);
  }
  for (const [date, starts] of startsByDay) {
    buckets.get(date)!.contentStarts = starts.size;
  }

  return { timeZone: 'Asia/Bangkok', dailySeries: [...buckets.values()] };
}
