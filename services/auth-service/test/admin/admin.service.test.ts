import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashEvidence } from '@lms/nestjs-common';
import { AdminService } from '../../src/admin/admin.service';
import { SupportService } from '../../src/support/support.service';

const auditMock = vi.hoisted(() => ({ writeAuditLog: vi.fn(), deleteSession: vi.fn() }));
vi.mock('../../src/lib/audit', () => auditMock);
vi.mock('../../src/lib/redis', () => ({ deleteSession: auditMock.deleteSession }));

function adminService(prisma: any) {
  return new AdminService(prisma, new SupportService(prisma));
}

describe('retired Auth AI settings', () => {
  it.each(['ai_features_enabled', 'ai_monthly_quota_per_user'])('rejects writes to %s without modifying historical settings', async (key) => {
    const prisma = { systemConfig: { findUnique: vi.fn(), upsert: vi.fn() } };
    await expect(adminService(prisma).upsertSystemConfig({ key, value: true }, 'admin', 'trace-ai')).rejects.toMatchObject({ status: 409 });
    expect(prisma.systemConfig.upsert).not.toHaveBeenCalled();
  });
});

describe('AdminService Creator role policy', () => {
  const prisma = {
    user: { findUnique: vi.fn(), update: vi.fn() },
  };
  const service = adminService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT' });
    prisma.user.update.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'CREATOR' });
    auditMock.writeAuditLog.mockResolvedValue({ id: 'audit-admin-reset' });
  });

  afterEach(() => vi.unstubAllEnvs());

  it('rejects direct learner-to-Creator role changes and directs the Admin to a separate account', async () => {
    await expect(service.updateUserRole(
      'user-1',
      { role: 'CREATOR', reason: 'Manual approval after identity verification' },
      'admin-1',
      'trace-role',
    )).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({ message: 'Account roles cannot be changed through this action. To become a Creator, register a separate Creator account with an unused email.' }),
    });

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
  });

  it('does not rewrite a legacy Instructor role to Creator through the role endpoint', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'creator@example.test', role: 'INSTRUCTOR' });

    await expect(service.updateUserRole(
      'user-1', { role: 'CREATOR', reason: 'Normalize a legacy role' }, 'admin-1', 'trace-legacy-role',
    )).rejects.toMatchObject({ status: 409 });

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
  });

  it('rejects any Admin promotion via role endpoint even when the target email is in the allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'allowed@example.test', role: 'LEARNER', status: 'ACTIVE' });

    await expect(service.updateUserRole(
      'user-1', { role: 'ADMIN', reason: 'Development admin access' }, 'admin-1', 'trace-admin-promotion',
    )).rejects.toMatchObject({ status: 403 });

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
  });
});

describe('AdminService password reset session revocation', () => {
  const tx = {
    $executeRawUnsafe: vi.fn(),
    user: { findUnique: vi.fn(), update: vi.fn() },
    refreshToken: { deleteMany: vi.fn() },
    authSession: { updateMany: vi.fn() },
    notificationOutbox: { upsert: vi.fn() },
    passwordResetToken: { updateMany: vi.fn() },
    authChallenge: { updateMany: vi.fn() },
    googleOAuthState: { updateMany: vi.fn() },
    googleOAuthHandoff: { updateMany: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = adminService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    tx.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR', status: 'ACTIVE' });
    tx.user.update.mockResolvedValue({ id: 'creator-1' });
    tx.refreshToken.deleteMany.mockResolvedValue({ count: 2 });
    tx.authSession.updateMany.mockResolvedValue({ count: 1 });
    tx.notificationOutbox.upsert.mockResolvedValue({ id: 'outbox-admin-reset' });
    auditMock.writeAuditLog.mockResolvedValue({ id: 'audit-admin-reset' });
  });

  it('updates the password, revokes refresh tokens, and audits under the shared user lock', async () => {
    const result = await service.updateUserPassword(
      'creator-1', { password: 'New-password-123!' }, 'admin-1', 'trace-password-reset',
    );

    expect(result.data).toEqual({ id: 'creator-1' });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:creator-1',
    );
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'creator-1' }, data: { password: expect.any(String), passwordSetAt: expect.any(Date), authVersion: { increment: 1 } },
    });
    expect(tx.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', sessionId: null } });
    expect(tx.authSession.updateMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', revokedAt: null }, data: { revokedAt: expect.any(Date) } });
    expect(tx.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'creator-1', usedAt: null }, data: { usedAt: expect.any(Date) },
    });
    expect(tx.authChallenge.updateMany).toHaveBeenCalledWith({
      where: { userId: 'creator-1', consumedAt: null }, data: { consumedAt: expect.any(Date) },
    });
    expect(tx.googleOAuthState.updateMany).toHaveBeenCalledWith({
      where: { userId: 'creator-1', consumedAt: null }, data: { consumedAt: expect.any(Date) },
    });
    expect(tx.googleOAuthHandoff.updateMany).toHaveBeenCalledWith({
      where: { userId: 'creator-1', consumedAt: null }, data: { consumedAt: expect.any(Date) },
    });
    expect(auditMock.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'admin-1', actorRole: 'ADMIN', action: 'USER_PASSWORD_RESET', resourceId: 'creator-1',
      payload: { passwordReset: true, method: 'ADMIN_RESET', authSecurityEventVersion: 1 }, traceId: 'trace-password-reset',
    }), tx);
    expect(tx.notificationOutbox.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: 'audit-admin-reset' },
      create: expect.objectContaining({
        recipientUserId: 'creator-1', sourceResourceType: 'USER', sourceResourceId: 'creator-1',
        metadata: { securityEventType: 'PASSWORD_RESET', recipientEmailSnapshot: 'creator@example.test' },
      }),
    }));
    expect(auditMock.deleteSession).toHaveBeenCalledWith('creator-1');
  });

  it('rejects a common compromised password before starting the reset transaction', async () => {
    await expect(service.updateUserPassword(
      'creator-1', { password: 'passwordpassword' }, 'admin-1', 'trace-password-reset-compromised',
    )).rejects.toMatchObject({ status: 400, response: { data: { reason: 'PASSWORD_POLICY_VIOLATION' } } });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('rechecks target role under the lock and preserves Admin credentials', async () => {
    tx.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'ADMIN', status: 'ACTIVE' });

    await expect(service.updateUserPassword(
      'creator-1', { password: 'New-password-123!' }, 'admin-1', 'trace-password-reset-admin',
    )).rejects.toMatchObject({ status: 403 });

    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.refreshToken.deleteMany).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
  });
});

describe('AdminService Creator credential lifecycle', () => {
  const tx = {
    $executeRawUnsafe: vi.fn(),
    user: { findUnique: vi.fn(), update: vi.fn() },
    instructorRequest: { findFirst: vi.fn() },
    creatorCredential: { findUnique: vi.fn(), upsert: vi.fn(), updateMany: vi.fn() },
    creatorCredentialDecision: { findFirst: vi.fn(), create: vi.fn() },
  };
  const prisma = {
    user: { findUnique: vi.fn() },
    creatorCredential: { findUnique: vi.fn() },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = adminService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    tx.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' });
    tx.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    tx.creatorCredential.findUnique.mockImplementation(async ({ where }: any) => where.id
      ? { id: 'credential-1', userId: 'creator-1', status: 'REVOKED', version: 2 }
      : null);
    tx.creatorCredential.upsert.mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'ACTIVE', version: 1 });
    tx.creatorCredential.updateMany.mockResolvedValue({ count: 1 });
    tx.creatorCredentialDecision.findFirst.mockResolvedValue(null);
    tx.creatorCredentialDecision.create.mockResolvedValue({ id: 'decision-1' });
  });

  it('revokes only the Creator credential and retains the active learner account', async () => {
    const result = await service.updateCreatorCredential(
      'creator-1',
      { status: 'REVOKED', reason: 'S7 contribution access check', idempotencyKey: 'credential-revoke-creator-1' },
      'admin-1',
      'trace-credential-revoke',
    );

    expect(result.data).toMatchObject({
      userId: 'creator-1',
      credentialStatus: 'REVOKED',
      accountStatus: 'ACTIVE',
      eligible: false,
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(3);
    expect(tx.$executeRawUnsafe.mock.calls.every(([statement]) => statement.includes('pg_advisory_xact_lock'))).toBe(true);
    expect(tx.creatorCredential.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'creator-1' },
      create: expect.objectContaining({ userId: 'creator-1', status: 'ACTIVE' }),
    }));
    expect(tx.creatorCredential.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'credential-1', status: 'ACTIVE', version: 1 }),
      data: expect.objectContaining({ status: 'REVOKED', version: { increment: 1 } }),
    }));
    expect(tx.creatorCredentialDecision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ fromStatus: 'ACTIVE', toStatus: 'REVOKED', action: 'REVOKE', actorId: 'admin-1' }),
    }));
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).toHaveBeenCalled();
  });

  it('supports an explicit credential reactivation without changing account status', async () => {
    tx.creatorCredential.upsert.mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'REVOKED', version: 2 });
    tx.creatorCredential.findUnique.mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'ACTIVE', version: 3 });

    const result = await service.updateCreatorCredential(
      'creator-1',
      { status: 'ACTIVE', reason: 'Approved credential reactivation', idempotencyKey: 'credential-reactivate-creator-1', expectedVersion: 2 },
      'admin-1',
      'trace-credential-reactivate',
    );

    expect(result.data).toMatchObject({ credentialStatus: 'ACTIVE', accountStatus: 'ACTIVE', eligible: true, credentialVersion: 3 });
    expect(tx.creatorCredential.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'REVOKED', version: 2 }),
      data: expect.objectContaining({ status: 'ACTIVE', version: { increment: 1 } }),
    }));
    expect(tx.creatorCredentialDecision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'REACTIVATE', fromStatus: 'REVOKED', toStatus: 'ACTIVE' }),
    }));
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('records a no-op command so an idempotent replay cannot undo a later transition', async () => {
    const command = { status: 'ACTIVE', reason: 'Confirm approved Creator access', idempotencyKey: 'credential-confirm-creator-1' };
    tx.creatorCredential.upsert.mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'ACTIVE', version: 4 });
    tx.creatorCredentialDecision.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        credentialId: 'credential-1',
        commandId: command.idempotencyKey,
        idempotencyKey: command.idempotencyKey,
        fromStatus: 'ACTIVE',
        toStatus: 'ACTIVE',
        reason: command.reason,
        evidenceHash: hashEvidence({ userId: 'creator-1', credentialId: 'credential-1', fromStatus: 'ACTIVE', toStatus: 'ACTIVE', reason: command.reason, expectedVersion: null }),
        credential: { id: 'credential-1', userId: 'creator-1' },
      });

    const first = await service.updateCreatorCredential('creator-1', command, 'admin-1', 'trace-confirm-first');
    expect(first.data).toMatchObject({ credentialStatus: 'ACTIVE', credentialVersion: 4, eligible: true });
    expect(tx.creatorCredential.updateMany).not.toHaveBeenCalled();
    expect(tx.creatorCredentialDecision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'CONFIRM', fromStatus: 'ACTIVE', toStatus: 'ACTIVE' }),
    }));

    tx.creatorCredential.findUnique.mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'REVOKED', version: 5 });
    const replay = await service.updateCreatorCredential('creator-1', command, 'admin-1', 'trace-confirm-replay');

    expect(replay.message).toBe('Credential command already applied');
    expect(replay.data).toMatchObject({ appliedStatus: 'ACTIVE', credentialStatus: 'REVOKED', credentialVersion: 5, eligible: false });
    expect(tx.creatorCredential.updateMany).not.toHaveBeenCalled();
    expect(tx.creatorCredentialDecision.create).toHaveBeenCalledTimes(1);
  });

  it('rejects an idempotency key already owned by another user', async () => {
    tx.creatorCredentialDecision.findFirst.mockResolvedValue({
      credentialId: 'credential-other',
      commandId: 'credential-revoke-creator-1',
      reason: 'S7 contribution access check',
      toStatus: 'REVOKED',
      credential: { id: 'credential-other', userId: 'other-creator' },
    });

    await expect(service.updateCreatorCredential(
      'creator-1',
      { status: 'REVOKED', reason: 'S7 contribution access check', idempotencyKey: 'credential-revoke-creator-1' },
      'admin-1',
      'trace-credential-owner',
    )).rejects.toMatchObject({ status: 409 });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.creatorCredential.upsert).not.toHaveBeenCalled();
  });
});

describe('AdminService account status lifecycle', () => {
  const credential = {
    upsert: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  };
  const tx = {
    $executeRawUnsafe: vi.fn(),
    user: { update: vi.fn() },
    refreshToken: { deleteMany: vi.fn() },
    authSession: { updateMany: vi.fn() },
    passwordResetToken: { updateMany: vi.fn() },
    authChallenge: { updateMany: vi.fn() },
    googleOAuthState: { updateMany: vi.fn() },
    googleOAuthHandoff: { updateMany: vi.fn() },
    creatorCredential: credential,
    creatorCredentialDecision: { create: vi.fn() },
  };
  const prisma = {
    user: { findUnique: vi.fn() },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = adminService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR', status: 'ACTIVE' });
    tx.user.update.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR', status: 'SUSPENDED' });
    tx.refreshToken.deleteMany.mockResolvedValue({ count: 1 });
    tx.authSession.updateMany.mockResolvedValue({ count: 1 });
    tx.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    tx.authChallenge.updateMany.mockResolvedValue({ count: 1 });
    tx.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    tx.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
  });

  it('suspends account sessions without overwriting the independent Creator credential', async () => {
    const result = await service.updateUserStatus(
      'creator-1',
      { status: 'SUSPENDED', reason: 'S7 stale-token access check', idempotencyKey: 'account-suspend-creator-1' },
      'admin-1',
      'trace-account-suspend',
    );

    expect(result.data.status).toBe('SUSPENDED');
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'creator-1' }, data: { status: 'SUSPENDED', authVersion: { increment: 1 } },
    }));
    expect(tx.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', sessionId: null } });
    expect(tx.authSession.updateMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', revokedAt: null }, data: { revokedAt: expect.any(Date) } });
    expect(tx.passwordResetToken.updateMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', usedAt: null }, data: { usedAt: expect.any(Date) } });
    expect(tx.authChallenge.updateMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', consumedAt: null }, data: { consumedAt: expect.any(Date) } });
    expect(tx.googleOAuthState.updateMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', consumedAt: null }, data: { consumedAt: expect.any(Date) } });
    expect(tx.googleOAuthHandoff.updateMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', consumedAt: null }, data: { consumedAt: expect.any(Date) } });
    expect(auditMock.deleteSession).toHaveBeenCalledWith('creator-1');
    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), 'creator-credential:user:creator-1');
    expect(credential.upsert).not.toHaveBeenCalled();
    expect(credential.update).not.toHaveBeenCalled();
    expect(credential.updateMany).not.toHaveBeenCalled();
    expect(tx.creatorCredentialDecision.create).not.toHaveBeenCalled();
  });

  it('takes the shared session lock before revoking refresh tokens for a suspended account', async () => {
    await service.updateUserStatus(
      'creator-1',
      { status: 'SUSPENDED', reason: 'Serialize account session revocation', idempotencyKey: 'suspend-session-lock-creator' },
      'admin-1',
      'trace-account-session-lock',
    );

    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:creator-1',
    );
    expect(tx.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'creator-1', sessionId: null } });
  });
});

describe('AdminService audit log filtering and mapping', () => {
  const prisma = {
    auditLog: { findMany: vi.fn(), count: vi.fn() },
    user: { findMany: vi.fn() },
  };
  const service = adminService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findMany.mockResolvedValue([
      { id: 'admin-1', name: 'Admin One', email: 'admin@example.test', role: 'ADMIN' },
    ]);
  });

  it('filters by actorRole, date range, and outcome, and safely exposes reason and outcome', async () => {
    prisma.auditLog.findMany.mockResolvedValueOnce([
      {
        id: 'log-1',
        actorId: 'admin-1',
        actorRole: 'ADMIN',
        action: 'USER_STATUS_UPDATED',
        resourceType: 'USER',
        resourceId: 'user-2',
        targetLabel: 'user2@example.test',
        payload: { reason: 'Vi phạm quy định', outcome: 'SUCCESS' },
        traceId: 'trace-audit-1',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: 'log-2',
        actorId: 'admin-1',
        actorRole: 'ADMIN',
        action: 'PAYOUT_APPROVAL_FAILED',
        resourceType: 'PAYOUT',
        resourceId: 'payout-2',
        targetLabel: 'payout-2',
        payload: { nested: true },
        traceId: 'trace-audit-2',
        createdAt: new Date('2026-12-01T11:00:00.000Z'),
      },
    ]);
    prisma.auditLog.count.mockResolvedValueOnce(2);

    const result = await service.listAuditLogs(
      {
        actorRole: 'ADMIN',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-02T00:00:00.000Z',
        outcome: 'FAILED',
      },
      'trace-list-audit',
    );

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          actorRole: 'ADMIN',
          createdAt: {
            gte: new Date('2026-12-01T00:00:00.000Z'),
            lte: new Date('2026-12-02T00:00:00.000Z'),
          },
        }),
      }),
    );
    expect(result.data.items[0]).toMatchObject({
      id: 'log-1',
      actorRole: 'ADMIN',
      reason: 'Vi phạm quy định',
      outcome: 'SUCCESS',
    });
    expect(result.data.items[1]).toMatchObject({
      id: 'log-2',
      actorRole: 'ADMIN',
      reason: null,
      outcome: 'FAILED',
    });
  });

  it('filters audit logs by the reason stored in the payload', async () => {
    prisma.auditLog.findMany.mockResolvedValueOnce([]);
    prisma.auditLog.count.mockResolvedValueOnce(0);

    await service.listAuditLogs({ actorRole: 'ADMIN', reason: 'policy breach' }, 'trace-reason-filter');

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        actorRole: 'ADMIN',
        AND: [{ payload: { path: ['reason'], string_contains: 'policy breach', mode: 'insensitive' } }],
      }),
    }));
  });

  it('keeps rejected action suffixes out of the SUCCESS outcome filter', async () => {
    prisma.auditLog.findMany.mockResolvedValueOnce([]);
    prisma.auditLog.count.mockResolvedValueOnce(0);

    await service.listAuditLogs({ actorRole: 'ADMIN', outcome: 'SUCCESS' }, 'trace-success-filter');

    const where = prisma.auditLog.findMany.mock.calls.at(-1)?.[0].where;
    expect(JSON.stringify(where)).toContain('"endsWith":"_REJECTED"');
  });

  it('omits actorRole constraint when actorRole=ALL and rejects invalid dates', async () => {
    prisma.auditLog.findMany.mockResolvedValueOnce([]);
    prisma.auditLog.count.mockResolvedValueOnce(0);

    await service.listAuditLogs({ actorRole: 'ALL' }, 'trace-all-roles');
    expect(prisma.auditLog.findMany.mock.calls[0][0].where.actorRole).toBeUndefined();

    await expect(service.listAuditLogs({ from: 'not-a-date' }, 'trace-bad-date')).rejects.toMatchObject({ status: 400 });
  });
});
