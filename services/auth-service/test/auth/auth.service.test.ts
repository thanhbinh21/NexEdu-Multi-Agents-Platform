import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/auth/auth.service';

const authMocks = vi.hoisted(() => ({
  compare: vi.fn(),
  generateTokenPair: vi.fn(),
  verifyToken: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
  writeAuditLog: vi.fn(),
  axiosPost: vi.fn(),
}));

vi.mock('bcryptjs', () => ({ default: { compare: authMocks.compare, hash: vi.fn() } }));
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
    authMocks.generateTokenPair.mockReturnValue({ accessToken: 'access', refreshToken: 'refresh' });
    authMocks.axiosPost.mockResolvedValue({ status: 202 });
    prisma.$transaction.mockImplementation(async (arg: any) => {
      if (typeof arg === 'function') return arg(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    });
  });

  it('registers a Creator account from explicit account intent without creating a learner role', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'creator-1', email: 'creator@example.test', name: 'Creator', username: 'creator', role: 'CREATOR', createdAt: new Date(),
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'refresh-1' });

    const result = await service.register({
      email: 'creator@example.test', password: 'password123', name: 'Creator', accountType: 'CREATOR',
    }, 'trace-register');

    expect(result.success).toBe(true);
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ role: 'CREATOR' }),
    }));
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

  it.each(['SUSPENDED', 'BANNED'])('revokes and rejects a refresh token for a %s account', async (status) => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status },
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });

    await expect(service.refresh({ refreshToken: 'refresh' }, 'trace-refresh'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('hashes the refresh token before storing it in the database on login and refresh', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);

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

    await service.login({ email: 'learner@example.test', password: 'password123', rememberMe: false }, 'trace-login');

    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), 24 * 60 * 60);
    const expiry = prisma.refreshToken.create.mock.calls[0]?.[0]?.data?.expiresAt as Date;
    expect(expiry.getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);
    expect(expiry.getTime()).toBeLessThan(Date.now() + 25 * 60 * 60 * 1000);
  });

  it('does not extend a session-only refresh token during rotation', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'session-refresh', token: 'refresh', expiresAt,
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' },
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.refresh({ refreshToken: 'refresh' }, 'trace-refresh');

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ expiresAt }) });
    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), expect.any(Number));
  });

  it('accepts a legacy plaintext refresh token once and rotates it to a hash', async () => {
    prisma.refreshToken.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'legacy-refresh', token: 'legacy-token', expiresAt: new Date(Date.now() + 60_000),
        user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' },
      });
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
      authMocks.axiosPost.mockRejectedValue(new Error('notification unavailable'));

      const res = await service.requestPasswordReset({ email: 'user@example.test' }, 'trace-reset');

      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.updateMany).toHaveBeenLastCalledWith({
        where: { tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/), usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
    });
  });
});
