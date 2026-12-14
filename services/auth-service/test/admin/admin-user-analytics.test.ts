import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../../src/admin/admin.service';
import { SupportService } from '../../src/support/support.service';

vi.mock('../../src/lib/audit', () => ({ writeAuditLog: vi.fn() }));
vi.mock('../../src/lib/redis', () => ({ deleteSession: vi.fn() }));

describe('AdminService user list analytics', () => {
  const prisma = {
    user: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    $queryRaw: vi.fn(),
  };
  const service = new AdminService(prisma as any, new SupportService(prisma as any));

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findMany.mockResolvedValue(Array.from({ length: 10 }, (_, index) => ({ id: `user-${index}` })));
    prisma.user.count.mockResolvedValue(22);
    prisma.$queryRaw.mockResolvedValue([
      {
        bucketKey: '2026-11-01',
        students: 3n,
        creators: 1n,
        admins: 0n,
        activeUsers: 3n,
        bannedUsers: 1n,
      },
      {
        bucketKey: '2026-11-02',
        students: 4n,
        creators: 1n,
        admins: 1n,
        activeUsers: 4n,
        bannedUsers: 0n,
      },
    ]);
  });

  it('returns all-match summaries and role buckets while the table remains paginated', async () => {
    const result = await service.listUsers({
      page: '2',
      limit: '10',
      search: 'Ada_%',
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-11-03T00:00:00.000Z',
      interval: 'day',
    }, 'trace-users');

    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 10,
      take: 10,
      where: expect.objectContaining({
        OR: expect.any(Array),
      }),
    }));
    expect(prisma.user.findMany.mock.calls[0][0].where.createdAt).toBeUndefined();
    expect(prisma.user.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.any(Object) }));
    expect(prisma.user.findMany.mock.calls[0][0].where.OR).toContainEqual({
      name: { contains: 'Ada\\_\\%', mode: 'insensitive' },
    });
    expect(prisma.user.findMany.mock.calls[0][0].where.OR).toContainEqual({
      email: { contains: 'Ada\\_\\%', mode: 'insensitive' },
    });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);

    const [sqlStrings, ...sqlValues] = prisma.$queryRaw.mock.calls[0];
    const sql = (sqlStrings as TemplateStringsArray).join('?');
    expect(sql).toContain("created_at AT TIME ZONE 'UTC'");
    expect(sql).toContain("AT TIME ZONE 'Asia/Ho_Chi_Minh'");
    expect(sql).toContain("role::text IN ('LEARNER', 'STUDENT')");
    expect(sql).toContain('ILIKE');
    expect(sqlValues).toContain('%Ada\\_\\%%');

    expect(result).toMatchObject({
      success: true,
      code: 200,
      trace_id: 'trace-users',
      data: {
        users: Array.from({ length: 10 }, (_, index) => ({ id: `user-${index}` })),
        pagination: { page: 2, limit: 10, total: 22, totalPages: 3 },
        analytics: {
          activeUsers: 7,
          creators: 2,
          bannedUsers: 1,
          registrations: [
            { bucketKey: '2026-11-01', students: 3, creators: 1, admins: 0 },
            { bucketKey: '2026-11-02', students: 4, creators: 1, admins: 1 },
          ],
        },
      },
    });
  });

  it.each(['7D2642F7-73E7-40F6-8ED5-5B3480BC7BDA', 'ada-lovelace'])('finds users by UUID or username %s outside the selected date range', async (search) => {
    await service.listUsers({
      search,
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-12-01T00:00:00.000Z',
      interval: 'day',
    }, 'trace-users-search');

    const where = prisma.user.findMany.mock.calls[0][0].where;
    expect(where.createdAt).toBeUndefined();
    expect(where.OR).toContainEqual({ id: { equals: search, mode: 'insensitive' } });
    expect(where.OR).toContainEqual({ username: { contains: search, mode: 'insensitive' } });

    const [sqlStrings, ...sqlValues] = prisma.$queryRaw.mock.calls[0];
    const sql = (sqlStrings as TemplateStringsArray).join('?');
    expect(sql).toContain('lower(id) = lower(');
    expect(sql).toContain('username ILIKE');
    expect(sqlValues).toContain(`%${search}%`);
  });

  it('normalizes the student filter to both current and legacy stored roles', async () => {
    prisma.$queryRaw.mockResolvedValue([]);

    await service.listUsers({
      role: 'STUDENT',
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-11-03T00:00:00.000Z',
      interval: 'day',
    }, 'trace-student-role');

    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ role: { in: ['LEARNER', 'STUDENT'] } }),
    }));
    expect(prisma.$queryRaw.mock.calls[0].slice(1)).toContain(true);
  });

  it('rejects an invalid range before querying users', async () => {
    await expect(service.listUsers({
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-11-03T00:00:00.000Z',
      interval: 'hour',
    }, 'trace-invalid-time')).rejects.toMatchObject({
      status: 400,
      response: expect.objectContaining({
        success: false,
        code: 400,
        trace_id: 'trace-invalid-time',
      }),
    });

    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.user.count).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('keeps the existing list response when callers omit the optional analytics range', async () => {
    const result = await service.listUsers({ page: '1', limit: '10' }, 'trace-legacy-list');

    expect(result).toMatchObject({
      success: true,
      code: 200,
      data: { pagination: { page: 1, limit: 10, total: 22 } },
    });
    expect(result.data.analytics).toBeUndefined();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
