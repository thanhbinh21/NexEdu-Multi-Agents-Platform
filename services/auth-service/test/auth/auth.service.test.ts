import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/auth/auth.service';
import { EmailVerificationService } from '../../src/auth/email-verification.service';

const authMocks = vi.hoisted(() => ({
  compare: vi.fn(),
  hash: vi.fn(),
  generateTokenPair: vi.fn(),
  verifyToken: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
  writeAuditLog: vi.fn(),
  axiosPost: vi.fn(),
  redisEval: vi.fn(),
  redisGet: vi.fn(),
  redisTtl: vi.fn(),
  redisSet: vi.fn(),
  redisDel: vi.fn(),
  redisPing: vi.fn(),
  redisMarkRotation: vi.fn(),
  redisWasRotated: vi.fn(),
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
  getRedisClient: () => ({
    isReady: true,
    eval: authMocks.redisEval,
    get: authMocks.redisGet,
    ttl: authMocks.redisTtl,
    set: authMocks.redisSet,
    del: authMocks.redisDel,
    ping: authMocks.redisPing,
  }),
  markRefreshTokenRotated: authMocks.redisMarkRotation,
  wasRefreshTokenRotated: authMocks.redisWasRotated,
}));
vi.mock('../../src/lib/env', () => ({
  getEnv: () => ({
    JWT_SECRET: 'test-secret',
    INTERNAL_SERVICE_SECRET: 'internal-test-secret',
    NOTIFICATION_SERVICE_URL: 'http://localhost:3005',
    AUTH_OTP_SECRET: 'development-test-secret-at-least-32-bytes',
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
    authChallenge: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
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
    googleOAuthState: { updateMany: vi.fn() },
    googleOAuthHandoff: { updateMany: vi.fn() },
    googleOAuthIdentity: { findUnique: vi.fn() },
    $transaction: vi.fn(),
    $executeRawUnsafe: vi.fn(),
    $queryRaw: vi.fn(),
  };
}

describe('AuthService containment policy', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new AuthService(prisma as any, new EmailVerificationService(prisma as any));
    authMocks.compare.mockResolvedValue(true);
    authMocks.hash.mockResolvedValue('hashed-new-password');
    authMocks.generateTokenPair.mockReturnValue({ accessToken: 'access', refreshToken: 'refresh' });
    authMocks.axiosPost.mockResolvedValue({ status: 202 });
    authMocks.redisEval.mockResolvedValue([1, 1, 900, 86400]);
    authMocks.redisGet.mockResolvedValue('0');
    authMocks.redisTtl.mockResolvedValue(300);
    authMocks.redisSet.mockResolvedValue('OK');
    authMocks.redisDel.mockResolvedValue(1);
    authMocks.redisPing.mockResolvedValue('PONG');
    authMocks.redisMarkRotation.mockResolvedValue(true);
    authMocks.redisWasRotated.mockResolvedValue(false);
    prisma.$transaction.mockImplementation(async (arg: any) => {
      if (typeof arg === 'function') return arg(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('stores the chosen Creator role in a pending challenge without creating a user', async () => {
    const result = await service.register({
      email: 'creator@example.test', password: 'a-long-password-for-registration', name: 'Creator', accountType: 'CREATOR',
    }, 'trace-register');

    expect(result.success).toBe(true);
    expect(result.code).toBe(202);
    expect(result.data.verificationRequired).toBe(true);
    expect(prisma.authChallenge.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ purpose: 'REGISTER', payload: expect.objectContaining({ accountType: 'CREATOR' }) }),
    }));
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it('returns a pending registration challenge without creating an account or session', async () => {
    const result = await service.register({
      email: 'learner@example.test', password: 'a-long-password-for-registration', name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register-pending');

    expect(result.code).toBe(202);
    expect(result.data).toMatchObject({
      verificationRequired: true,
      challengeTicket: expect.any(String),
      expiresAt: expect.any(String),
      resendAvailableAt: expect.any(String),
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it.each(['SUSPENDED', 'BANNED'])('does not mint tokens for a %s account during login', async (status) => {
    const user = {
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status,
    };
    prisma.user.findMany.mockResolvedValue([user]);

    await expect(service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'INVALID_CREDENTIALS' } } });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('runs bcrypt for an unknown email before returning the generic credential error', async () => {
    prisma.user.findMany.mockResolvedValue([]);

    await expect(service.login({ email: 'unknown@example.test', password: 'wrong-password' }, 'trace-login-unknown'))
      .rejects.toMatchObject({ status: 401 });

    expect(authMocks.compare).toHaveBeenCalledWith('wrong-password', expect.any(String));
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

  it('defaults to a session-only login with authoritative persistence and expiry metadata', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'LEARNER', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    const result = await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-session');

    expect(result.data.session).toMatchObject({ persistence: 'session', expiresAt: expect.any(String) });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ persistence: 'SESSION', expiresAt: expect.any(Date) }),
    });
    expect(authMocks.redisDel).toHaveBeenCalledWith(expect.stringMatching(/^auth:login-failures:15m:[a-f0-9]{64}$/));
    expect(authMocks.redisDel.mock.invocationCallOrder[0]).toBeLessThan(authMocks.generateTokenPair.mock.invocationCallOrder[0]);
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1' }), 'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
    );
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

  it('verifies access token type and current account before returning a session projection', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    const result = await (service as any).getSession({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    }, 'trace-session');

    expect(result.data.user).toMatchObject({ id: 'user-1', role: 'LEARNER' });
    expect(result.data.sessionRevision).toMatch(/^[a-f0-9]{64}$/);
  });

  it('does not project a refresh token as a current browser session', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'refresh' });

    await expect((service as any).getSession({
      headers: { authorization: 'Bearer refresh-token', 'x-user-id': 'user-1' },
    }, 'trace-session-refresh'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'SESSION_INVALID' } } });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('reports hasPassword from Auth metadata and Google link from the owner identity row', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'google@example.test', status: 'ACTIVE', emailVerifiedAt: null, legacyAuthAllowed: true, passwordSetAt: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ id: 'google-id' });

    const result = await (service as any).getSecurityState('user-1', 'trace-security');

    expect(result.data).toEqual({ emailVerifiedAt: null, legacyAuthAllowed: true, hasPassword: false, googleLinked: true });
  });

  it('creates a private PASSWORD_SETUP link only for an active account without a password', async () => {
    vi.useFakeTimers();
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'google@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 2,
      password: 'placeholder', passwordSetAt: null, emailVerifiedAt: null,
    });
    prisma.passwordResetToken.create.mockResolvedValue({ id: 'reset-1' });

    const result = await service.setupPassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, 'trace-setup');

    expect(result.code).toBe(200);
    expect(result.data).toEqual({ requested: true });
    expect(prisma.passwordResetToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'user-1', purpose: 'PASSWORD_SETUP', tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/), expiresAt: expect.any(Date),
    }), select: { id: true } });
    expect(authMocks.axiosPost).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('rejects password setup for an account that already has a password', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 0,
      password: 'existing-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });

    await expect(service.setupPassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, 'trace-setup-already-set'))
      .rejects.toMatchObject({ status: 409, response: { data: { reason: 'PASSWORD_ALREADY_SET' } } });
    expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
  });

  it('requires the current password and shared invalidation path when changing a password', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'old-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });
    authMocks.compare.mockResolvedValueOnce(false);

    await expect(service.changePassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, {
      currentPassword: 'wrong', newPassword: 'new-password-is-at-least-15',
    }, 'trace-change-wrong'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'CURRENT_PASSWORD_INVALID' } } });
    expect(prisma.user.update).not.toHaveBeenCalled();

    authMocks.compare.mockResolvedValueOnce(true);
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'old-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    }).mockResolvedValueOnce({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'old-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    }).mockResolvedValueOnce({ id: 'user-1', role: 'LEARNER', status: 'ACTIVE' });
    const result = await service.changePassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, {
      currentPassword: 'correct-current', newPassword: 'new-password-is-at-least-15',
    }, 'trace-change-good');

    expect(result.success).toBe(true);
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: {
      password: 'hashed-new-password', passwordSetAt: expect.any(Date), authVersion: { increment: 1 },
    } });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(prisma.googleOAuthHandoff.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(authMocks.deleteSession).toHaveBeenCalledWith('user-1');
  });

  it('issues a five-minute reauthentication ticket bound to the current session', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 3,
      password: 'password-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });

    const result = await service.reauthenticate({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    } as any, { currentPassword: 'current-password' }, 'trace-reauth-password');

    expect(result.code).toBe(200);
    expect(result.data.reauthTicket).toHaveLength(43);
    expect(prisma.authChallenge.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      purpose: 'REAUTH', userId: 'user-1', email: 'learner@example.test', authVersion: 3,
      sessionRevision: expect.stringMatching(/^[a-f0-9]{64}$/), ticketHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      expiresAt: expect.any(Date),
    }) });
    const stored = prisma.authChallenge.create.mock.calls[0]?.[0]?.data;
    expect(stored.ticketHash).not.toBe(result.data.reauthTicket);
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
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
      { userId: 'user-1', email: 'learner@example.test', role: 'LEARNER' }, 'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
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

    const result = await service.refresh({ refreshToken: 'refresh' }, 'trace-refresh');

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ expiresAt }) });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ persistence: 'SESSION' }) });
    expect(result.data.session).toEqual({ persistence: 'session', expiresAt: expiresAt.toISOString() });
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
      { userId: 'user-1', email: 'learner@example.test', role: 'LEARNER' }, 'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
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

    const result = await service.confirmPasswordReset({ token: 'raw-token', newPassword: 'new-password-is-at-least-15' }, 'trace-public-reset');

    expect(result.success).toBe(true);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' }, data: {
        password: 'hashed-new-password', passwordSetAt: expect.any(Date), authVersion: { increment: 1 }, emailVerifiedAt: expect.any(Date),
      },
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

  it('increments authVersion and invalidates outstanding proofs when logging out', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });

    const result = await service.logout({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, 'trace-logout');

    expect(result.success).toBe(true);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { authVersion: { increment: 1 } } });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(prisma.googleOAuthHandoff.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(authMocks.deleteSession).toHaveBeenCalledWith('user-1');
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
      vi.useFakeTimers();
      prisma.user.findMany.mockResolvedValue([{
        id: 'user-1', email: 'user@example.test', status: 'ACTIVE',
      }]);
      prisma.passwordResetToken.create.mockResolvedValue({ id: 'pr-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue({ usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'user@example.test', role: 'LEARNER', status: 'ACTIVE', passwordSetAt: new Date() });

      const res = await service.requestPasswordReset({ email: 'user@example.test' }, 'trace-reset');
      expect(res.success).toBe(true);
      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.create).toHaveBeenCalled();
      expect(authMocks.axiosPost).not.toHaveBeenCalled();
      await vi.runAllTimersAsync();
      expect(authMocks.axiosPost).toHaveBeenCalledWith(
        'http://localhost:3005/internal/password-reset-email',
        expect.objectContaining({ email: 'user@example.test', token: expect.stringMatching(/^[a-f0-9]{64}$/), expiresInMinutes: 15, purpose: 'PASSWORD_RESET' }),
        expect.objectContaining({ timeout: 20_000, headers: expect.objectContaining({
          'x-internal-secret': 'internal-test-secret',
          'Idempotency-Key': 'auth-password-reset/pr-1',
        }) }),
      );
      vi.useRealTimers();
    });

    it('returns the same generic response even if email does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await service.requestPasswordReset({ email: 'unknown@example.test' }, 'trace-reset');
      expect(res.success).toBe(true);
      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(authMocks.axiosPost).not.toHaveBeenCalled();
    });

    it('retains the reset token when delivery status is uncertain', async () => {
      vi.useFakeTimers();
      prisma.user.findMany.mockResolvedValue([{ id: 'user-1', email: 'user@example.test', status: 'ACTIVE' }]);
      prisma.passwordResetToken.create.mockResolvedValue({ id: 'pr-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue({ usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'user@example.test', role: 'LEARNER', status: 'ACTIVE', passwordSetAt: new Date() });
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
      await vi.runAllTimersAsync();

      expect(res.code).toBe(200);
      expect(res.message).toBe('If the account is eligible, password instructions will be sent.');
      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', usedAt: null }, data: { usedAt: expect.any(Date) },
      });
      expect(prisma.passwordResetToken.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'pr-1', usedAt: null } }));
      vi.useRealTimers();
      expect(authMocks.loggerWarn).toHaveBeenCalledWith({
        resetRecordId: 'pr-1', responseStatus: 502, reason: undefined, errorCode: 'ERR_BAD_RESPONSE', traceId: 'trace-reset',
      }, 'Auth password email delivery failed');
      const serializedLogs = JSON.stringify(authMocks.loggerError.mock.calls);
      expect(serializedLogs).not.toContain('user@example.test');
      expect(serializedLogs).not.toMatch(/[a-f0-9]{64}/);
    });

    it('skips a reset email when its token was consumed before asynchronous dispatch', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        usedAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
      });

      await (service as any).sendPasswordResetEmail({
        recordId: 'pr-stale', email: 'user@example.test', token: 'private-reset-token',
        purpose: 'PASSWORD_RESET', traceId: 'trace-stale-reset',
      });

      expect(authMocks.axiosPost).not.toHaveBeenCalled();
    });

    it('invalidates the exact reset record after a permanent mail rejection', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        usedAt: null, expiresAt: new Date(Date.now() + 60_000),
      });
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
      authMocks.axiosPost.mockRejectedValueOnce({
        response: { status: 503, data: { data: { reason: 'AUTH_EMAIL_REJECTED' } } },
      });

      await (service as any).sendPasswordResetEmail({
        recordId: 'pr-rejected', email: 'user@example.test', token: 'private-reset-token',
        purpose: 'PASSWORD_RESET', traceId: 'trace-rejected-reset',
      });

      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'pr-rejected', usedAt: null }, data: { usedAt: expect.any(Date) },
      });
    });
  });
});
