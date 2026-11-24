import { describe, expect, it, vi } from 'vitest';
import { AdminController } from '../../src/modules/admin/admin.controller.js';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));

async function stats(rows: Array<{ status: string; count: bigint }>) {
  const prisma = {
    course: {
      count: vi.fn().mockResolvedValue(3),
      groupBy: vi.fn().mockResolvedValue([{ status: 'PUBLISHED', _count: { id: 3 } }]),
    },
    enrollmentSignal: { count: vi.fn().mockResolvedValue(Number(rows.reduce((sum, row) => sum + row.count, 0n))) },
    review: { count: vi.fn().mockResolvedValue(0) },
    $queryRaw: vi.fn().mockResolvedValue(rows),
  };
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  await new AdminController(prisma as never).getAdminStats({ headers: {} } as never, res as never);
  expect(res.status).toHaveBeenCalledWith(200);
  return res.json.mock.calls[0][0].data;
}

describe('Admin dashboard enrollment distribution', () => {
  it('reports the synced enrollment total and course-status distribution from the same aggregate', async () => {
    const data = await stats([{ status: 'PUBLISHED', count: 5n }, { status: 'ARCHIVED', count: 2n }]);
    expect(data.enrollmentsByCourseStatus).toEqual({ PUBLISHED: 5, DRAFT: 0, ARCHIVED: 2 });
    expect(Object.values(data.enrollmentsByCourseStatus).reduce<number>((sum, count) => sum + Number(count), 0)).toBe(data.totalEnrollments);
    expect(data.totalEnrollments).toBe(7);
    expect(data.totalCourses).toBe(3);
  });

  it('returns an explicit empty distribution when no enrollment signals exist', async () => {
    const data = await stats([]);
    expect(data.enrollmentsByCourseStatus).toEqual({ PUBLISHED: 0, DRAFT: 0, ARCHIVED: 0 });
    expect(data.totalEnrollments).toBe(0);
  });
});
