import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../../src/admin/admin.service';

const auditMock = vi.hoisted(() => ({ writeAuditLog: vi.fn() }));
vi.mock('../../src/lib/audit', () => auditMock);
vi.mock('../../src/lib/redis', () => ({ deleteSession: vi.fn() }));

describe('AdminService instructor override', () => {
  const prisma = {
    user: { findUnique: vi.fn(), update: vi.fn() },
  };
  const service = new AdminService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT' });
    prisma.user.update.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'INSTRUCTOR' });
  });

  it('requires a reason before an admin grants the instructor role', async () => {
    await expect(service.updateUserRole('user-1', { role: 'INSTRUCTOR' }, 'admin-1', 'trace-role'))
      .rejects.toMatchObject({ status: 400 });

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('records the reason in the audit event for an instructor override', async () => {
    await service.updateUserRole(
      'user-1',
      { role: 'INSTRUCTOR', reason: 'Manual approval after identity verification' },
      'admin-1',
      'trace-role',
    );

    expect(auditMock.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ reason: 'Manual approval after identity verification' }) }),
      prisma,
    );
  });
});
