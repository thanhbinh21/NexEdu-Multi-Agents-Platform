import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSyncService, parseConfiguredAdminAccounts } from '../../src/auth/admin-sync.service';

const auditMock = vi.hoisted(() => ({ writeAuditLog: vi.fn() }));
vi.mock('../../src/lib/audit', () => auditMock);

describe('AdminSyncService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auditMock.writeAuditLog.mockResolvedValue({ id: 'audit-sync-1' });
  });

  const validAdminEnv = {
    NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'admin-one@gmail.com,admin-two@gmail.com',
    NEXEDU_ADMIN_1_EMAIL: 'admin-one@gmail.com',
    NEXEDU_ADMIN_1_NAME: 'Admin One',
    NEXEDU_ADMIN_1_PASSWORD: 'LocalFixturePassword1',
    NEXEDU_ADMIN_2_EMAIL: 'admin-two@gmail.com',
    NEXEDU_ADMIN_2_NAME: 'Admin Two',
    NEXEDU_ADMIN_2_PASSWORD: 'LocalFixturePassword2',
  };

  it.each([
    { NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'admin-one@gmail.com,admin-two@gmail.com,other@gmail.com' },
    { NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'admin-one@gmail.com,admin-one@gmail.com' },
    { NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'admin-one@gmail.com,invalid' },
    { NEXEDU_ADMIN_2_EMAIL: undefined },
    { NEXEDU_ADMIN_3_NAME: 'Unexpected slot' },
  ])('rejects conflicting configuration before touching Auth data (%j)', async (override) => {
    const transaction = vi.fn();
    const service = new AdminSyncService({ $transaction: transaction } as never);
    await expect(service.syncFromEnv({ ...validAdminEnv, ...override })).rejects.toThrow();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('leaves stored security state alone when the allowlist is blank', async () => {
    const transaction = vi.fn();
    const service = new AdminSyncService({ $transaction: transaction } as never);
    await expect(service.syncFromEnv({ ...validAdminEnv, NEXEDU_ADMIN_EMAIL_ALLOWLIST: '' }))
      .resolves.toEqual({ syncedCount: 0, revokedCount: 0 });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a malformed nonblank allowlist with zero slots before touching Auth data', async () => {
    const transaction = vi.fn();
    const service = new AdminSyncService({ $transaction: transaction } as never);
    await expect(service.syncFromEnv({ NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'only-one@gmail.com' }))
      .rejects.toThrow('NEXEDU_ADMIN_EMAIL_ALLOWLIST');
    await expect(service.syncFromEnv({ NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'not-an-email,also-invalid' }))
      .rejects.toThrow('NEXEDU_ADMIN_EMAIL_ALLOWLIST');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('preserves revoked and expired grants across restart for existing allowlisted Admins', async () => {
    const existingPasswordHash = await bcrypt.hash('LocalFixturePassword1', 4);
    const secondPasswordHash = await bcrypt.hash('LocalFixturePassword2', 4);
    const grantCreateMany = vi.fn();
    const tx: any = {
      user: {
        findFirst: vi.fn(async ({ where }: any) => {
          if (where.email.equals === 'admin-one@gmail.com') {
            return { id: 'nexedu-canonical-admin', email: 'admin-one@gmail.com', name: 'Admin One', role: 'ADMIN', status: 'ACTIVE', password: existingPasswordHash, emailVerifiedAt: null };
          }
          return { id: 'nexedu-knowledge-reviewer', email: 'admin-two@gmail.com', name: 'Admin Two', role: 'ADMIN', status: 'ACTIVE', password: secondPasswordHash, emailVerifiedAt: null };
        }),
        findUnique: vi.fn(async () => null),
        update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
        findMany: vi.fn().mockResolvedValue([]),
      },
      adminCapabilityGrant: { createMany: grantCreateMany, updateMany: vi.fn() },
      authSession: { updateMany: vi.fn() },
      refreshToken: { deleteMany: vi.fn(), updateMany: vi.fn() },
    };
    const service = new AdminSyncService({ $transaction: vi.fn(async (fn: any) => fn(tx)) } as never);
    await expect(service.syncFromEnv(validAdminEnv)).resolves.toEqual({ syncedCount: 2, revokedCount: 0 });
    expect(grantCreateMany).not.toHaveBeenCalled();
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'nexedu-canonical-admin' }, data: expect.objectContaining({ emailVerifiedAt: expect.any(Date) }),
    }));
  });

  it('parses configured Gmail Admin accounts and validates allowlist membership', () => {
    const accounts = parseConfiguredAdminAccounts({
      NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'nexedu.fixture.admin1@gmail.com, nexedu.fixture.admin2@gmail.com',
      NEXEDU_ADMIN_1_EMAIL: 'NEXEDU.FIXTURE.ADMIN1@GMAIL.COM ',
      NEXEDU_ADMIN_1_NAME: 'Nguyễn Thanh Bình',
      NEXEDU_ADMIN_1_PASSWORD: 'StrongDevPassword#1',
      NEXEDU_ADMIN_2_EMAIL: 'nexedu.fixture.admin2@gmail.com',
      NEXEDU_ADMIN_2_NAME: 'Nguyễn Minh Du',
      NEXEDU_ADMIN_2_PASSWORD: 'StrongDevPassword#2',
    } as any);

    expect(accounts).toHaveLength(2);
    expect(accounts[0]).toMatchObject({
      slot: 1,
      stableId: 'nexedu-canonical-admin',
      email: 'nexedu.fixture.admin1@gmail.com',
      name: 'Nguyễn Thanh Bình',
    });
    expect(accounts[1]).toMatchObject({
      slot: 2,
      stableId: 'nexedu-knowledge-reviewer',
      email: 'nexedu.fixture.admin2@gmail.com',
      name: 'Nguyễn Minh Du',
    });

    expect(() =>
      parseConfiguredAdminAccounts({
      NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'nexedu.fixture.admin1@gmail.com,nexedu.fixture.admin2@gmail.com',
        NEXEDU_ADMIN_1_EMAIL: 'outside@gmail.com',
        NEXEDU_ADMIN_1_NAME: 'Outside',
        NEXEDU_ADMIN_1_PASSWORD: 'StrongDevPassword#1',
      } as any),
    ).toThrow('NEXEDU_ADMIN_EMAIL_ALLOWLIST');
  });

  it('upserts allowlisted Admins idempotently, hashes passwords, and revokes non-allowlisted Admins without deleting audit history', async () => {
    const existingPasswordHash = await bcrypt.hash('StrongDevPassword#1', 4);
    const users: Record<string, any> = {
      'nexedu-canonical-admin': {
        id: 'nexedu-canonical-admin',
        email: 'nexedu.fixture.admin1@gmail.com',
        name: 'Nguyễn Thanh Bình',
        username: null,
        role: 'ADMIN',
        status: 'ACTIVE',
        password: existingPasswordHash,
        passwordSetAt: new Date('2026-11-01T00:00:00.000Z'),
      },
      'obsolete-admin': {
        id: 'obsolete-admin',
        email: 'old@nexedu.test',
        name: 'Legacy Admin',
        username: 'nexedu_admin_old',
        role: 'ADMIN',
        status: 'ACTIVE',
        password: 'hash',
      },
    };

    const tx = {
      user: {
        findFirst: vi.fn(async ({ where }: any) => {
          const targetEmail = where?.email?.equals?.toLowerCase();
          return Object.values(users).find((u) => u.email.toLowerCase() === targetEmail) ?? null;
        }),
        findUnique: vi.fn(async ({ where }: any) => users[where.id] ?? null),
        findMany: vi.fn(async ({ where }: any) =>
          Object.values(users).filter((u) => !where?.role || u.role === where.role),
        ),
        update: vi.fn(async ({ where, data }: any) => {
          users[where.id] = { ...users[where.id], ...data };
          return users[where.id];
        }),
        create: vi.fn(async ({ data }: any) => {
          users[data.id] = { ...data };
          return users[data.id];
        }),
      },
      refreshToken: { deleteMany: vi.fn(async () => ({ count: 1 })) },
      authSession: { updateMany: vi.fn(async () => ({ count: 1 })) },
      adminCapabilityGrant: {
        findMany: vi.fn(async () => []),
        createMany: vi.fn(async () => ({ count: 28 })),
        updateMany: vi.fn(async () => ({ count: 2 })),
      },
    };

    const prisma = {
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    };

    const service = new AdminSyncService(prisma as never);
    const res = await service.syncFromEnv({
      NEXEDU_ADMIN_EMAIL_ALLOWLIST: 'nexedu.fixture.admin1@gmail.com,nexedu.fixture.admin2@gmail.com',
      NEXEDU_ADMIN_1_EMAIL: 'nexedu.fixture.admin1@gmail.com',
      NEXEDU_ADMIN_1_NAME: 'Nguyễn Thanh Bình',
      NEXEDU_ADMIN_1_PASSWORD: 'StrongDevPassword#1',
      NEXEDU_ADMIN_2_EMAIL: 'nexedu.fixture.admin2@gmail.com',
      NEXEDU_ADMIN_2_NAME: 'Nguyễn Minh Du',
      NEXEDU_ADMIN_2_PASSWORD: 'StrongDevPassword#2',
    } as any);

    expect(res).toEqual({ syncedCount: 2, revokedCount: 1 });
    expect(users['nexedu-canonical-admin'].password).toBe(existingPasswordHash);
    expect(users['nexedu-knowledge-reviewer'].email).toBe('nexedu.fixture.admin2@gmail.com');
    expect(users['nexedu-knowledge-reviewer'].password).not.toBe('StrongDevPassword#2');
    expect(await bcrypt.compare('StrongDevPassword#2', users['nexedu-knowledge-reviewer'].password)).toBe(true);
    expect(tx.adminCapabilityGrant.createMany).toHaveBeenCalledTimes(1);
    expect(tx.adminCapabilityGrant.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([expect.objectContaining({
        granteeId: 'nexedu-knowledge-reviewer',
        grantedBy: 'system:env-admin-sync',
      })]),
    });
    expect(users['obsolete-admin'].role).toBe('LEARNER');
    expect(users['obsolete-admin'].status).toBe('SUSPENDED');
    expect(tx.adminCapabilityGrant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { granteeId: 'obsolete-admin', revokedAt: null },
    }));
    expect(auditMock.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_ALLOWLIST_REVOKED', resourceId: 'obsolete-admin' }),
      tx,
    );
  });
});
