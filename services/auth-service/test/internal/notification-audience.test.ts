import { describe, expect, it, vi } from 'vitest';
import { InternalService } from '../../src/internal/internal.service';

describe('Notification broadcast audience in Auth', () => {
  it('returns only active learner and creator IDs for the all-users audience', async () => {
    const prisma = { user: { findMany: vi.fn().mockResolvedValue([{ id: 'learner-1' }, { id: 'creator-1' }]) } };
    const service = new InternalService(prisma as any);

    const response = await service.getNotificationAudience('ALL_USERS', 'trace-audience');

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { status: 'ACTIVE', role: { in: ['LEARNER', 'STUDENT', 'CREATOR'] } },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    expect(response.data.userIds).toEqual(['learner-1', 'creator-1']);
  });

  it('selects only Creator accounts for the Creator audience', async () => {
    const prisma = { user: { findMany: vi.fn().mockResolvedValue([{ id: 'creator-1' }]) } };
    const service = new InternalService(prisma as any);

    await service.getNotificationAudience('CREATORS', 'trace-creators');

    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'ACTIVE', role: { in: ['CREATOR'] } },
    }));
  });

  it('rejects an unsupported audience instead of widening the recipient set', async () => {
    const prisma = { user: { findMany: vi.fn() } };
    const service = new InternalService(prisma as any);

    await expect(service.getNotificationAudience('ADMINS', 'trace-invalid-audience')).rejects.toMatchObject({ status: 400 });
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});
