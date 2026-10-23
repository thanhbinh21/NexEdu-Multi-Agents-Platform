import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/auth/auth.service';

const authMocks = vi.hoisted(() => ({
  compare: vi.fn(),
  hash: vi.fn(),
  generateTokenPair: vi.fn(),
  verifyToken: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
  writeAuditLog: vi.fn(),
  axiosPost: vi.fn(),
  loggerInfo: vi.fn(),
  loggerWarn: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('bcryptjs', () => ({ default: { compare: authMocks.compare, hash: authMocks.hash } }));
vi.mock('../../src/lib/jwt', () => ({
  generateTokenPair: authMocks.generateTokenPair,
  verifyToken: authMocks.verifyToken,
}));
vi.mock('../../src/lib/redis', () => ({
  setSession: authMocks.setSession,
  deleteSession: authMocks.deleteSession,
}));
vi.mock('../../src/lib/env', () => ({
  getEnv: () => ({
    JWT_SECRET: 'test-secret',
    INTERNAL_SERVICE_SECRET: 'internal-test-secret',
    NOTIFICATION_SERVICE_URL: 'http://localhost:3005',
  }),
}));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: authMocks.writeAuditLog }));
vi.mock('axios', () => ({ default: { post: authMocks.axiosPost } }));
vi.mock('@lms/logger', () => ({ logger: {
  info: authMocks.loggerInfo,
  warn: authMocks.loggerWarn,
  error: authMocks.loggerError,
} }));
vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));

function createPrismaMock() {
  return {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
      create: vi.fn(),
    },
    refreshToken: {
      findUnique: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    passwordResetToken: {
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
    $executeRawUnsafe: vi.fn(),
  };
}

describe('AuthService containment policy', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new AuthService(prisma as any);
    authMocks.compare.mockResolvedValue(true);
    authMocks.hash.mockResolvedValue('hashed-new-password');
    authMocks.generateTokenPair.mockReturnValue({ accessToken: 'access', refreshToken: 'refresh' });
    authMocks.axiosPost.mockResolvedValue({ status: 202 });
    prisma.$transaction.mockImplementation(async (arg: any) => {
      if (typeof arg === 'function') return arg(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it('registers a new Creator identity with the Creator role when accountType is Creator', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'creator-1', email: 'creator@example.test', password: 'hashed-new-password', name: 'Creator', username: 'creator', avatar: null,
      role: 'CREATOR', status: 'ACTIVE',
    });
    prisma.user.create.mockResolvedValue({
      id: 'creator-1', email: 'creator@example.test', name: 'Creator', username: 'creator', role: 'CREATOR', createdAt: new Date(),
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'refresh-1' });

    const result = await service.register({
      email: 'creator@example.test', password: 'password123', name: 'Creator', accountType: 'CREATOR',
    }, 'trace-register');

    expect(result.success).toBe(true);
    expect(result.data.user.role).toBe('CREATOR');
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ role: 'CREATOR' }),
    }));
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(expect.objectContaining({ userId: 'creator-1', role: 'CREATOR' }), 'test-secret');
  });

  it('does not mint a registration refresh session if the new account is suspended before issuance', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'learner-1', email: 'learner@example.test', password: 'hashed-new-password', name: 'Learner', username: 'learner',
      avatar: null, role: 'LEARNER', status: 'SUSPENDED',
    });
    prisma.user.create.mockResolvedValue({
      id: 'learner-1', email: 'learner@example.test', name: 'Learner', username: 'learner', role: 'LEARNER', createdAt: new Date(),
    });

    await expect(service.register({ email: 'learner@example.test', password: 'password123', name: 'Learner' }, 'trace-register-suspended-race'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'LEARNER' }) }));
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:learner-1',
    );
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it.each(['SUSPENDED', 'BANNED'])('does not mint tokens for a %s account during login', async (status) => {
    const user = {
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status,
    };
    prisma.user.findMany.mockResolvedValue([user]);

    await expect(service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login'))
      .rejects.toMatchObject({ status: 403 });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('does not mint login tokens for an active Admin outside the configured allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.user.findMany.mockResolvedValue([{
      id: 'admin-1', email: 'blocked@example.test', password: 'hash', name: 'Admin', username: 'admin', role: 'ADMIN', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', password: 'hash', name: 'Admin', username: 'admin', avatar: null, role: 'ADMIN', status: 'ACTIVE',
    });

    await expect(service.login({ email: 'blocked@example.test', password: 'password123' }, 'trace-login-admin-denied'))
      .rejects.toMatchObject({ status: 403 });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it.each(['SUSPENDED', 'BANNED'])('revokes and rejects a refresh token for a %s account', async (status) => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status },
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status });

    await expect(service.refresh({ refreshToken: 'refresh' }, 'trace-refresh'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('does not rotate refresh tokens for an active Admin outside the configured allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'admin-1', email: 'blocked@example.test', role: 'ADMIN', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', role: 'ADMIN', status: 'ACTIVE',
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'admin-1' });

    await expect(service.refresh({ refreshToken: 'refresh' }, 'trace-refresh-admin-denied'))
      .rejects.toMatchObject({ status: 403 });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it('hashes the refresh token before storing it in the database on login and refresh', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'STUDENT', status: 'ACTIVE',
    });

    await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login');

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        token: expect.stringMatching(/^[a-f0-9]{64}$/), // SHA-256 hex hash
        userId: 'user-1',
      }),
    });
  });

  it('uses a short-lived refresh session when remember-me is disabled', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    await service.login({ email: 'learner@example.test', password: 'password123', rememberMe: false }, 'trace-login');

    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), 24 * 60 * 60);
    const expiry = prisma.refreshToken.create.mock.calls[0]?.[0]?.data?.expiresAt as Date;
    expect(expiry.getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);
    expect(expiry.getTime()).toBeLessThan(Date.now() + 25 * 60 * 60 * 1000);
  });

  it('does not issue a login session when the password changes after password verification', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'old-hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'new-hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    await expect(service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-reset-race'))
      .rejects.toMatchObject({ status: 401 });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it('issues tokens from current account identity inside the session lock', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    const result = await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-current-identity');

    expect(result.data.user.role).toBe('LEARNER');
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(
      { userId: 'user-1', email: 'learner@example.test', role: 'LEARNER' }, 'test-secret',
    );
    expect(prisma.$executeRawUnsafe.mock.invocationCallOrder[0])
      .toBeLessThan(authMocks.generateTokenPair.mock.invocationCallOrder[0]);
  });

  it('does not extend a session-only refresh token during rotation', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'session-refresh', token: 'refresh', expiresAt,
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.refresh({ refreshToken: 'refresh' }, 'trace-refresh');

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ expiresAt }) });
    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), expect.any(Number));
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
  });

  it('mints refreshed tokens from the current role after acquiring the per-user session lock', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'CREATOR', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.refresh({ refreshToken: 'refresh' }, 'trace-refresh-current-role');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(
      { userId: 'user-1', email: 'learner@example.test', role: 'LEARNER' }, 'test-secret',
    );
    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.objectContaining({ role: 'LEARNER' }), expect.any(Number));
  });

  it('uses the shared lock, password update, refresh revocation, and audit for public reset', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: 'reset-1', userId: 'user-1', usedAt: null, expiresAt,
    });
    prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'LEARNER', status: 'ACTIVE' });

    const result = await service.confirmPasswordReset({ token: 'raw-token', newPassword: 'password123' }, 'trace-public-reset');

    expect(result.success).toBe(true);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' }, data: { password: 'hashed-new-password' },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(authMocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'user-1', actorRole: 'LEARNER', action: 'USER_PASSWORD_RESET', resourceId: 'user-1',
      payload: { passwordReset: true, method: 'PUBLIC_RESET' }, traceId: 'trace-public-reset',
    }), prisma);
    expect(authMocks.deleteSession).toHaveBeenCalledWith('user-1');
  });

  it('accepts a legacy plaintext refresh token once and rotates it to a hash', async () => {
    prisma.refreshToken.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'legacy-refresh', token: 'legacy-token', expiresAt: new Date(Date.now() + 60_000),
        user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' },
      });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });

    const result = await service.refresh({ refreshToken: 'legacy-token' }, 'trace-refresh');

    expect(result.success).toBe(true);
    expect(prisma.refreshToken.findUnique).toHaveBeenNthCalledWith(2, {
      where: { token: 'legacy-token' }, include: { user: true },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { id: 'legacy-refresh', token: 'legacy-token' } });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ token: expect.stringMatching(/^[a-f0-9]{64}$/) }),
    });
  });

  it('keeps the legacy become-educator endpoint as a non-mutating forbidden response', async () => {
    await expect(service.becomeEducator({ headers: { 'x-user-id': 'user-1' } } as any, 'trace-role'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  describe('Password Recovery flow', () => {
    it('returns a generic non-enumerating message on forgotPassword request', async () => {
      prisma.user.findMany.mockResolvedValue([{
        id: 'user-1', email: 'user@example.test', status: 'ACTIVE',
      }]);
      prisma.passwordResetToken.create.mockResolvedValue({ id: 'pr-1' });

      const res = await service.requestPasswordReset({ email: 'user@example.test' }, 'trace-reset');
      expect(res.success).toBe(true);
      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.create).toHaveBeenCalled();
      expect(authMocks.axiosPost).toHaveBeenCalledWith(
        'http://localhost:3005/internal/password-reset-email',
        expect.objectContaining({ email: 'user@example.test', token: expect.stringMatching(/^[a-f0-9]{64}$/), expiresInMinutes: 15 }),
        expect.objectContaining({ headers: expect.objectContaining({ 'x-internal-secret': 'internal-test-secret' }) }),
      );
    });

    it('returns the same generic response even if email does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await service.requestPasswordReset({ email: 'unknown@example.test' }, 'trace-reset');
      expect(res.success).toBe(true);
      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(authMocks.axiosPost).not.toHaveBeenCalled();
    });

    it('invalidates the reset token when email delivery fails without enumerating the account', async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 'user-1', email: 'user@example.test', status: 'ACTIVE' }]);
      prisma.passwordResetToken.create.mockResolvedValue({ id: 'pr-1' });
      authMocks.axiosPost.mockImplementationOnce((_url: string, payload: Record<string, unknown>) => {
        const error = new Error('notification unavailable');
        Object.assign(error, {
          code: 'ERR_BAD_RESPONSE',
          config: { data: JSON.stringify(payload) },
          response: { status: 502 },
        });
        return Promise.reject(error);
      });

      const res = await service.requestPasswordReset({ email: 'user@example.test' }, 'trace-reset');

      expect(res.code).toBe(200);
      expect(res.message).toBe('Yêu cầu đặt lại mật khẩu đã được tiếp nhận. Kiểm tra email; nếu chưa nhận được hướng dẫn, thử lại sau.');
      expect(prisma.passwordResetToken.updateMany).toHaveBeenLastCalledWith({
        where: { tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/), usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(authMocks.loggerError).toHaveBeenCalledWith({
        httpStatus: 502, errorCode: 'ERR_BAD_RESPONSE', userId: 'user-1', traceId: 'trace-reset',
      }, 'Password reset email delivery failed');
      const serializedLogs = JSON.stringify(authMocks.loggerError.mock.calls);
      expect(serializedLogs).not.toContain('user@example.test');
      expect(serializedLogs).not.toMatch(/[a-f0-9]{64}/);
    });
  });
});
