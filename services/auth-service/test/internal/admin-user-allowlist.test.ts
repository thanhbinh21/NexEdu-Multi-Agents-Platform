import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { InternalService } from '../../src/internal/internal.service';

describe('InternalService Admin identity projection', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('projects email verification from the Auth owner without account secrets', async () => {
    const account = { id: 'learner-new', email: 'new@nexedu.test', role: 'LEARNER', status: 'ACTIVE',
      emailVerifiedAt: new Date('2026-10-27T00:00:00.000Z'), password: 'not-for-projection' };
    const prisma = { user: { findUnique: vi.fn(async ({ select }) =>
      Object.fromEntries(Object.keys(select).map(key => [key, account[key]]))) } };
    const response = await new InternalService(prisma as never).getUser(account.id, 'agent-eligibility');
    expect(response.data.emailVerifiedAt).toEqual(account.emailVerifiedAt);
    expect(response.data).not.toHaveProperty('password');
  });

  it('projects the legacy Student role using the canonical Learner role', async () => {
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue({
      id: 'learner-legacy', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      role: 'STUDENT', status: 'ACTIVE', emailVerifiedAt: null,
    }) } };

    const response = await new InternalService(prisma as never).getUser('learner-legacy', 'canonical-role');

    expect(response.data.role).toBe('LEARNER');
  });

  it('returns only allowlisted active Admin recipients', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test, reviewer@example.test');
    const admins = [
      { id: 'admin-1', name: 'Allowed', email: 'allowed@example.test', username: 'allowed', role: 'ADMIN' },
      { id: 'admin-2', name: 'Blocked', email: 'blocked@example.test', username: 'blocked', role: 'ADMIN' },
      { id: 'admin-3', name: 'Reviewer', email: 'reviewer@example.test', username: 'reviewer', role: 'ADMIN' },
    ];
    const prisma = { user: { findMany: vi.fn().mockResolvedValue(admins) } };
    const service = new InternalService(prisma as never);

    const response = await service.getAdmins('trace-admin-recipients');

    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: 'ADMIN', status: 'ACTIVE' },
    }));
    expect(response.data.users).toEqual([admins[0], admins[2]]);
  });

  it('denies a current Admin outside the configured allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'admin-1', email: 'blocked@example.test', name: 'Admin', username: 'admin',
          avatar: null, role: 'ADMIN', status: 'ACTIVE',
        }),
      },
    };
    const service = new InternalService(prisma as never);

    await expect(service.getUser('admin-1', 'trace-admin-denied')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
  });
});
