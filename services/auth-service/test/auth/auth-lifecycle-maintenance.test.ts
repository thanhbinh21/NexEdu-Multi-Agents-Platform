import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../src/health/health.controller';
import { CleanupService } from '../../src/cleanup/cleanup.service';

const limiter = vi.hoisted(() => ({ ready: vi.fn() }));
vi.mock('../../src/auth/auth-rate-limit', () => ({ isAuthRateLimiterReady: limiter.ready }));
const cleanupMocks = vi.hoisted(() => ({
  fetchWithTimeout: vi.fn(),
  internalHeaders: vi.fn(() => ({ 'x-internal-service': 'auth-service', authorization: 'Bearer test-internal-secret' })),
  loggerError: vi.fn(),
}));
vi.mock('../../src/lib/http', () => ({ fetchWithTimeout: cleanupMocks.fetchWithTimeout }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({ PLATFORM_SERVICE_URL: 'http://localhost:3004', INTERNAL_SERVICE_SECRET: 'test-internal-secret' }) }));
vi.mock('@lms/nestjs-common', async (importOriginal) => ({ ...await importOriginal<object>(), internalHeaders: cleanupMocks.internalHeaders }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: cleanupMocks.loggerError } }));

describe('Auth lifecycle maintenance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanupMocks.fetchWithTimeout.mockResolvedValue(new Response(null, { status: 200 }));
  });

  it('reports unready when the abuse limiter is unavailable even with a healthy database', async () => {
    limiter.ready.mockResolvedValue(false);
    const status = vi.fn();
    const controller = new HealthController({ $queryRaw: vi.fn().mockResolvedValue([1]) } as any);
    const result = await controller.ready({ headers: {} } as any, { status } as any);
    expect(result.success).toBe(false);
    expect(status).toHaveBeenCalledWith(503);
    expect(result.data.ready).toBe(false);
  });

  it('requires both database and limiter before returning ready', async () => {
    limiter.ready.mockResolvedValue(true);
    const status = vi.fn();
    const query = vi.fn().mockResolvedValue([1]);
    const controller = new HealthController({ $queryRaw: query } as any);
    expect((await controller.ready({ headers: {} } as any, { status } as any)).success).toBe(true);
    query.mockRejectedValueOnce(new Error('Database unavailable'));
    expect((await controller.ready({ headers: {} } as any, { status } as any)).success).toBe(false);
    expect(status).toHaveBeenLastCalledWith(503);
  });

  it('does not start scheduled owner cleanup after process draining begins', async () => {
    const db = { refreshToken: { deleteMany: vi.fn() } };
    await new CleanupService(db as never, { isDraining: () => true } as never).cleanupExpiredRefreshTokens();
    expect(db.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('bounds proof retention and never schedules removal of accounts or live proofs', async () => {
    const models = ['refreshToken', 'passwordResetToken', 'authChallenge', 'googleOAuthState', 'googleOAuthHandoff'];
    const db: any = Object.fromEntries([...models, 'auditLog', 'authSession', 'notificationOutbox'].map(name => [name, { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) }]));
    const before = Date.now();
    await new CleanupService(db).cleanupExpiredRefreshTokens();
    for (const name of models) {
      expect(db[name].deleteMany).toHaveBeenCalledOnce();
      const expiry = db[name].deleteMany.mock.calls[0][0].where.expiresAt.lt;
      expect(expiry).toBeInstanceOf(Date);
      expect(expiry.getTime()).toBeLessThanOrEqual(Date.now());
      expect(expiry.getTime()).toBeGreaterThanOrEqual(before - 86400_000 - 1000);
    }
    expect(db.authSession.deleteMany).toHaveBeenCalledOnce();
    expect(db.auditLog.deleteMany).toHaveBeenCalledTimes(2);
    expect(db.notificationOutbox.deleteMany).toHaveBeenCalledTimes(5);
  });

  it('retains only bounded Auth security evidence and delegates matching Notification receipts', async () => {
    const db: any = {
      refreshToken: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      passwordResetToken: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      authChallenge: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      googleOAuthState: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      googleOAuthHandoff: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      auditLog: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      authSession: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      notificationOutbox: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    };
    const before = Date.now();

    await new CleanupService(db).cleanupExpiredRefreshTokens();

    const authAudit = db.auditLog.deleteMany.mock.calls.find(([arg]: any[]) => arg.where.resourceType === 'USER');
    expect(authAudit?.[0].where.action.in).toContain('USER_LOGIN');
    expect(authAudit?.[0].where.payload).toEqual({ path: ['authSecurityEventVersion'], equals: 1 });
    expect(authAudit?.[0].where.createdAt.lt.getTime()).toBeLessThanOrEqual(before - 90 * 86_400_000 + 1_000);
    const diagnostics = db.auditLog.deleteMany.mock.calls.find(([arg]: any[]) => arg.where.resourceType === 'AUTH_DIAGNOSTIC');
    expect(diagnostics?.[0].where.action.in).toEqual(['AUTH_LOGIN_FAILURE', 'AUTH_GOOGLE_CALLBACK_FAILURE']);
    expect(diagnostics?.[0].where.createdAt.lt.getTime()).toBeLessThanOrEqual(before - 30 * 86_400_000 + 1_000);
    const sessionRetention = db.authSession.deleteMany.mock.calls[0][0].where.OR;
    const sessionCutoff = sessionRetention[0].revokedAt.lt as Date;
    const matchesSessionRetention = (row: { revokedAt: Date | null; expiresAt: Date }) => sessionRetention.some((condition: any) =>
      Object.entries(condition).every(([field, filter]) => {
        if (field === 'revokedAt' && filter === null) return row.revokedAt === null;
        const cutoff = (filter as { lt: Date }).lt;
        const value = field === 'revokedAt' ? row.revokedAt : row.expiresAt;
        return value !== null && value < cutoff;
      }),
    );
    expect(matchesSessionRetention({ expiresAt: new Date(sessionCutoff.getTime() - 1_000), revokedAt: new Date() })).toBe(true);
    expect(matchesSessionRetention({ expiresAt: new Date(sessionCutoff.getTime() + 1_000), revokedAt: new Date(sessionCutoff.getTime() - 1_000) })).toBe(true);
    expect(matchesSessionRetention({ expiresAt: new Date(sessionCutoff.getTime() + 1_000), revokedAt: new Date(sessionCutoff.getTime() + 1_000) })).toBe(false);
    expect(db.notificationOutbox.deleteMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ sourceService: 'auth-service', type: 'SYSTEM', createdAt: { lt: expect.any(Date) } }),
    }));
    expect(cleanupMocks.fetchWithTimeout).toHaveBeenCalledWith(
      'http://localhost:3004/internal/notification/auth-security/cleanup',
      expect.objectContaining({ method: 'POST', body: '{}', headers: expect.objectContaining({ 'x-internal-service': 'auth-service' }) }), 5_000,
    );
  });

  it('does not serialize Axios headers or internal credentials when Notification cleanup fails', async () => {
    const db: any = Object.fromEntries(
      ['refreshToken', 'passwordResetToken', 'authChallenge', 'googleOAuthState', 'googleOAuthHandoff', 'auditLog', 'authSession', 'notificationOutbox']
        .map(name => [name, { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) }]),
    );
    cleanupMocks.fetchWithTimeout.mockRejectedValueOnce({
      code: 'ERR_BAD_REQUEST', response: { status: 401 },
      config: { headers: { authorization: 'Bearer leaked-token', 'x-internal-secret': 'leaked-secret' } },
    });

    await new CleanupService(db).cleanupExpiredRefreshTokens();

    expect(cleanupMocks.loggerError).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'ERR_BAD_REQUEST', responseStatus: 401 }),
      '[CLEANUP] Failed to clean up expired Auth proofs',
    );
    expect(JSON.stringify(cleanupMocks.loggerError.mock.calls)).not.toContain('leaked-token');
    expect(JSON.stringify(cleanupMocks.loggerError.mock.calls)).not.toContain('leaked-secret');
  });
});
