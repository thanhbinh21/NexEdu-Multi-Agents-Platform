import { describe, expect, it } from 'vitest';
import { Prisma, PrismaClient } from '../../generated/prisma/index.js';
import { createLearningPrismaAdapter } from '../../infrastructure/runtime/prisma-adapter.js';
import { DashboardTrendsController } from './dashboard-trends.controller.js';

// Read-only CTEs shadow the owner tables: no fixture rows are persisted. The
// service test command verifies the Development database before this connects.
const fixture = Prisma.sql`
  WITH enrollments(enrolled_at) AS (VALUES
    (TIMESTAMP '2026-10-24 16:59:59.999'),
    (TIMESTAMP '2026-10-24 17:00:00'),
    (TIMESTAMP '2026-10-25 16:59:59.999'),
    (TIMESTAMP '2026-10-25 17:00:00'),
    (TIMESTAMP '2026-10-26 18:00:00'),
    (TIMESTAMP '2026-11-01 17:00:00'),
    (TIMESTAMP '2026-11-08 17:00:00'),
    (TIMESTAMP '2026-11-09 17:00:00')
  ), learning_journey_events(user_id, occurred_at, event_type) AS (VALUES
    ('outside-start', TIMESTAMP '2026-10-24 16:59:59.999', 'LEARNING_DAY_ACTIVE'),
    ('a', TIMESTAMP '2026-10-24 18:00:00', 'LEARNING_DAY_ACTIVE'),
    ('a', TIMESTAMP '2026-10-25 16:00:00', 'PRACTICE_STARTED'),
    ('a', TIMESTAMP '2026-10-25 17:00:00', 'LEARNING_DAY_ACTIVE'),
    ('a', TIMESTAMP '2026-10-26 18:00:00', 'LEARNING_DAY_ACTIVE'),
    ('b', TIMESTAMP '2026-10-28 18:00:00', 'PRACTICE_STARTED'),
    ('b', TIMESTAMP '2026-11-01 16:59:59.999', 'COURSE_COMPLETED'),
    ('b', TIMESTAMP '2026-11-01 17:00:00', 'LEARNING_DAY_ACTIVE'),
    ('b', TIMESTAMP '2026-11-02 18:00:00', 'PRACTICE_SUBMITTED'),
    ('c', TIMESTAMP '2026-11-08 17:00:00', 'LEARNING_DAY_ACTIVE'),
    ('outside-end', TIMESTAMP '2026-11-09 17:00:00', 'LEARNING_DAY_ACTIVE'),
    ('enrollment-only', TIMESTAMP '2026-10-30 12:00:00', 'ENROLLMENT_ACTIVATED')
  )
`;

async function queryFixture(interval?: 'day' | 'week') {
  const db = new PrismaClient({ adapter: createLearningPrismaAdapter() });
  let body: { data: { interval: string; series: Array<{ bucketKey: string; enrollments: number; activeAccounts: number }> } };
  const response = {
    status(code: number) { expect(code).toBe(200); return this; },
    json(value: typeof body) { body = value; },
  };
  const controller = new DashboardTrendsController({
    $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) => db.$queryRaw(Prisma.sql`${fixture} ${Prisma.sql(strings, ...values)}`),
  } as never);
  try {
    await controller.getTrends({ headers: {}, query: {
      from: '2026-10-24T17:00:00.000Z', to: '2026-11-09T17:00:00.000Z', ...(interval ? { interval } : {}),
    } } as never, response as never);
    return body!.data;
  } finally { await db.$disconnect(); }
}

describe('Weekly dashboard aggregation against PostgreSQL', () => {
  it('deduplicates people across days, counts enrollments, and clips partial weeks in Vietnam time', async () => {
    const result = await queryFixture('week');
    expect(result.series).toEqual([
      { bucketKey: '2026-10-19', enrollments: 2, activeAccounts: 1 },
      { bucketKey: '2026-10-26', enrollments: 2, activeAccounts: 2 },
      { bucketKey: '2026-11-02', enrollments: 1, activeAccounts: 1 },
      { bucketKey: '2026-11-09', enrollments: 1, activeAccounts: 1 },
    ]);
    expect(result.interval).toBe('week');
  }, 20000);

  it('preserves daily aggregation when interval is omitted', async () => {
    const result = await queryFixture();
    expect(result.interval).toBe('day');
    expect(result.series.reduce((sum, row) => sum + row.enrollments, 0)).toBe(6);
    expect(result.series.reduce((sum, row) => sum + row.activeAccounts, 0)).toBe(8);
  }, 20000);
});
